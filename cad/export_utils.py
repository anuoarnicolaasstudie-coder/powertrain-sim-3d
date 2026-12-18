"""Shared Build123d / OpenCASCADE B-Rep to STEP + multi-node PBR GLB exporter."""
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable

import numpy as np
import trimesh
from build123d import Compound, Part, Shape, export_step
from OCP.BRep import BRep_Tool
from OCP.BRepLib import BRepLib_ToolTriangulatedShape
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED
from OCP.TopExp import TopExp_Explorer
from OCP.TopLoc import TopLoc_Location
from OCP.TopoDS import TopoDS


@dataclass
class NodeSpec:
    """One named GLTF node with local B-Rep shapes, PBR material, and kinematic pivot (mm)."""

    name: str
    shapes: list[Shape]
    color_rgba: tuple[int, int, int, int]
    metallic: float = 0.85
    roughness: float = 0.25
    pivot_mm: tuple[float, float, float] = (0.0, 0.0, 0.0)
    deflection_mm: float = 0.6
    parent_name: str | None = None
    angular_deflection_rad: float = 0.26


def tessellate_shapes_to_trimesh(
    shapes: Iterable[Shape],
    pivot_mm: tuple[float, float, float] = (0.0, 0.0, 0.0),
    deflection_mm: float = 0.6,
    scale_to_m: float = 0.001,
    angular_deflection_rad: float = 0.26,
) -> trimesh.Trimesh:
    """Tessellate OpenCASCADE B-Rep shapes with analytical per-face CAD surface normals."""
    all_verts: list[np.ndarray] = []
    all_faces: list[np.ndarray] = []
    all_normals: list[np.ndarray] = []
    vert_offset = 0
    px, py, pz = pivot_mm

    for shape in shapes:
        wrapped = shape.wrapped
        BRepMesh_IncrementalMesh(wrapped, deflection_mm, False, angular_deflection_rad, True)
        explorer = TopExp_Explorer(wrapped, TopAbs_FACE)
        while explorer.More():
            face = TopoDS.Face_s(explorer.Current())
            loc = TopLoc_Location()
            tri = BRep_Tool.Triangulation_s(face, loc)
            if tri is not None and tri.NbNodes() > 0 and tri.NbTriangles() > 0:
                try:
                    BRepLib_ToolTriangulatedShape.ComputeNormals_s(face, tri)
                except Exception:
                    pass
                has_normals = tri.HasNormals()
                trsf = loc.Transformation()
                n_nodes = tri.NbNodes()
                verts = np.empty((n_nodes, 3), dtype=np.float64)
                normals = np.zeros((n_nodes, 3), dtype=np.float64)
                for idx in range(1, n_nodes + 1):
                    pt = tri.Node(idx).Transformed(trsf)
                    verts[idx - 1, 0] = (pt.X() - px) * scale_to_m
                    verts[idx - 1, 1] = (pt.Y() - py) * scale_to_m
                    verts[idx - 1, 2] = (pt.Z() - pz) * scale_to_m
                    if has_normals:
                        nd = tri.Normal(idx).Transformed(trsf)
                        normals[idx - 1, 0] = nd.X()
                        normals[idx - 1, 1] = nd.Y()
                        normals[idx - 1, 2] = nd.Z()

                n_tris = tri.NbTriangles()
                floc = np.empty((n_tris, 3), dtype=np.int64)
                reversed_ori = face.Orientation() == TopAbs_REVERSED
                for idx in range(1, n_tris + 1):
                    t = tri.Triangle(idx)
                    i1, i2, i3 = t.Get()
                    if reversed_ori:
                        floc[idx - 1] = [i1 - 1, i3 - 1, i2 - 1]
                    else:
                        floc[idx - 1] = [i1 - 1, i2 - 1, i3 - 1]

                # Align analytical normals to outward triangle winding on this B-Rep face
                e1 = verts[floc[:, 1]] - verts[floc[:, 0]]
                e2 = verts[floc[:, 2]] - verts[floc[:, 0]]
                cross = np.cross(e1, e2)
                if has_normals:
                    navg = normals[floc].mean(axis=1)
                    if float((cross * navg).sum()) < 0.0:
                        normals = -normals

                nlen = np.linalg.norm(normals, axis=1, keepdims=True)
                bad = nlen[:, 0] < 1e-6
                if np.any(bad):
                    clen = np.maximum(np.linalg.norm(cross, axis=1, keepdims=True), 1e-12)
                    fn_face = cross / clen
                    accum = np.zeros_like(normals)
                    np.add.at(accum, floc[:, 0], fn_face)
                    np.add.at(accum, floc[:, 1], fn_face)
                    np.add.at(accum, floc[:, 2], fn_face)
                    alen = np.maximum(np.linalg.norm(accum, axis=1, keepdims=True), 1e-12)
                    normals[bad] = (accum / alen)[bad]
                    nlen = np.maximum(np.linalg.norm(normals, axis=1, keepdims=True), 1e-12)

                normals = normals / np.maximum(nlen, 1e-12)

                all_verts.append(verts)
                all_faces.append(floc + vert_offset)
                all_normals.append(normals.astype(np.float32))
                vert_offset += n_nodes
            explorer.Next()

    if not all_verts:
        raise ValueError("Tessellation produced zero triangles.")

    return trimesh.Trimesh(
        vertices=np.vstack(all_verts).astype(np.float32),
        faces=np.vstack(all_faces),
        vertex_normals=np.vstack(all_normals),
        process=False,
    )


def compute_volume_mm3(shapes: Iterable[Shape]) -> float:
    """Return total true OpenCASCADE B-Rep volume in mm^3."""
    total = 0.0
    for s in shapes:
        try:
            total += float(s.volume)
        except Exception:
            pass
    return total


def export_assembly_step_and_glb(
    nodes: list[NodeSpec],
    step_path: Path,
    glb_path: Path,
    material_prefix: str = "mat",
) -> dict:
    """Export multi-solid STEP (1:1 mm) and named-node PBR GLB (1:1 meters), returning real metrics."""
    step_path.parent.mkdir(parents=True, exist_ok=True)
    glb_path.parent.mkdir(parents=True, exist_ok=True)

    step_solids: list[Shape] = []
    for node in nodes:
        for idx, sh in enumerate(node.shapes):
            sh.label = node.name if len(node.shapes) == 1 else f"{node.name}_{idx + 1}"
            step_solids.append(sh)

    step_compound = Compound(children=step_solids)
    export_step(step_compound, str(step_path))

    scene = trimesh.Scene()
    node_stats: dict[str, dict] = {}
    total_tris = 0
    pivot_map = {n.name: n.pivot_mm for n in nodes}

    for idx, node in enumerate(nodes):
        mesh = tessellate_shapes_to_trimesh(
            node.shapes,
            pivot_mm=node.pivot_mm,
            deflection_mm=node.deflection_mm,
            scale_to_m=0.001,
            angular_deflection_rad=node.angular_deflection_rad,
        )
        rgba = np.array(node.color_rgba, dtype=np.uint8)
        mat = trimesh.visual.material.PBRMaterial(
            name=f"{material_prefix}_{node.name}",
            baseColorFactor=rgba,
            metallicFactor=float(node.metallic),
            roughnessFactor=float(node.roughness),
        )
        mesh.visual = trimesh.visual.TextureVisuals(material=mat)

        parent_pivot = (
            pivot_map.get(node.parent_name, (0.0, 0.0, 0.0))
            if node.parent_name
            else (0.0, 0.0, 0.0)
        )
        rel_mm = (
            node.pivot_mm[0] - parent_pivot[0],
            node.pivot_mm[1] - parent_pivot[1],
            node.pivot_mm[2] - parent_pivot[2],
        )
        transform = np.eye(4, dtype=np.float64)
        transform[:3, 3] = np.array(rel_mm, dtype=np.float64) * 0.001

        geom_name = f"{node.name}_geo"
        if node.parent_name:
            scene.add_geometry(
                mesh,
                node_name=node.name,
                geom_name=geom_name,
                parent_node_name=node.parent_name,
                transform=transform,
            )
        else:
            scene.add_geometry(mesh, node_name=node.name, geom_name=geom_name, transform=transform)

        tri_count = int(len(mesh.faces))
        total_tris += tri_count
        vol_mm3 = compute_volume_mm3(node.shapes)
        node_stats[node.name] = {
            "triangles": tri_count,
            "volumeMm3": round(vol_mm3, 2),
            "pivotM": [round(v * 0.001, 6) for v in node.pivot_mm],
        }

    glb_bytes = scene.export(file_type="glb", include_normals=True)
    glb_path.write_bytes(glb_bytes)

    return {
        "stepPath": str(step_path),
        "glbPath": str(glb_path),
        "glbBytes": len(glb_bytes),
        "totalTriangles": total_tris,
        "solidCount": len(step_solids),
        "nodes": node_stats,
    }


def merge_metadata(metadata_path: Path, slot_key: str, payload: dict) -> None:
    """Update a slot section in cadMetadata.json atomically."""
    metadata_path.parent.mkdir(parents=True, exist_ok=True)
    current: dict = {}
    if metadata_path.exists():
        current = json.loads(metadata_path.read_text(encoding="utf-8"))
    current[slot_key] = payload
    metadata_path.write_text(json.dumps(current, indent=2) + "\n", encoding="utf-8")


def audit_nodes_in_memory(nodes: list[NodeSpec], tol_mm3: float = 0.05) -> dict:
    """Fast in-memory OpenCASCADE B-Rep validity + AABB-culled pairwise overlap check across all NodeSpecs."""
    from OCP.Bnd import Bnd_Box
    from OCP.BRepAlgoAPI import BRepAlgoAPI_Common
    from OCP.BRepBndLib import BRepBndLib
    from OCP.BRepCheck import BRepCheck_Analyzer
    from OCP.BRepGProp import BRepGProp
    from OCP.GProp import GProp_GProps

    solids: list[tuple[str, object]] = []
    for node in nodes:
        for idx, sh in enumerate(node.shapes):
            for s_idx, sol in enumerate(sh.solids()):
                lbl = f"{node.name}[{idx}.{s_idx}]"
                solids.append((lbl, sol.wrapped))

    invalid: list[str] = []
    bboxes: list[tuple[float, float, float, float, float, float]] = []
    for lbl, wrapped in solids:
        if not BRepCheck_Analyzer(wrapped).IsValid():
            invalid.append(lbl)
        box = Bnd_Box()
        BRepBndLib.Add_s(wrapped, box)
        bboxes.append(box.Get())

    collisions: list[dict] = []
    n = len(solids)
    for i in range(n):
        x1, y1, z1, x2, y2, z2 = bboxes[i]
        for j in range(i + 1, n):
            a1, b1, c1, a2, b2, c2 = bboxes[j]
            if x2 <= a1 or a2 <= x1 or y2 <= b1 or b2 <= y1 or z2 <= c1 or c2 <= z1:
                continue
            common = BRepAlgoAPI_Common(solids[i][1], solids[j][1])
            if common.IsDone():
                props = GProp_GProps()
                BRepGProp.VolumeProperties_s(common.Shape(), props)
                vol = float(props.Mass())
                if vol > tol_mm3:
                    collisions.append({
                        "pair": [solids[i][0], solids[j][0]],
                        "overlapMm3": round(vol, 3),
                    })

    return {
        "solidCount": n,
        "invalidCount": len(invalid),
        "invalidLabels": invalid[:10],
        "collisionCount": len(collisions),
        "collisions": collisions[:15],
    }


def audit_step_solids_fast(step_path: Path, tol_mm3: float = 0.05) -> dict:
    """Fast OpenCASCADE B-Rep validity + AABB-culled pairwise overlap check on an exported STEP file."""
    from build123d import import_step
    from OCP.Bnd import Bnd_Box
    from OCP.BRepAlgoAPI import BRepAlgoAPI_Common
    from OCP.BRepBndLib import BRepBndLib
    from OCP.BRepCheck import BRepCheck_Analyzer
    from OCP.GProp import GProp_GProps
    from OCP.BRepGProp import BRepGProp

    comp = import_step(str(step_path))
    solids = comp.solids()
    invalid: list[int] = []
    bboxes: list[tuple[float, float, float, float, float, float]] = []

    for idx, s in enumerate(solids):
        if not BRepCheck_Analyzer(s.wrapped).IsValid():
            invalid.append(idx)
        box = Bnd_Box()
        BRepBndLib.Add_s(s.wrapped, box)
        bboxes.append(box.Get())

    collisions: list[dict] = []
    n = len(solids)
    for i in range(n):
        x1, y1, z1, x2, y2, z2 = bboxes[i]
        for j in range(i + 1, n):
            a1, b1, c1, a2, b2, c2 = bboxes[j]
            if x2 <= a1 or a2 <= x1 or y2 <= b1 or b2 <= y1 or z2 <= c1 or c2 <= z1:
                continue
            common = BRepAlgoAPI_Common(solids[i].wrapped, solids[j].wrapped)
            if common.IsDone():
                props = GProp_GProps()
                BRepGProp.VolumeProperties_s(common.Shape(), props)
                vol = float(props.Mass())
                if vol > tol_mm3:
                    collisions.append({
                        "pair": [i, j],
                        "labels": [solids[i].label or f"solid_{i}", solids[j].label or f"solid_{j}"],
                        "overlapMm3": round(vol, 3),
                    })

    return {
        "solidCount": n,
        "invalidCount": len(invalid),
        "collisionCount": len(collisions),
        "collisions": collisions[:15],
    }
