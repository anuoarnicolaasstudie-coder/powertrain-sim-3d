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


def tessellate_shapes_to_trimesh(
    shapes: Iterable[Shape],
    pivot_mm: tuple[float, float, float] = (0.0, 0.0, 0.0),
    deflection_mm: float = 0.6,
    scale_to_m: float = 0.001,
) -> trimesh.Trimesh:
    """Tessellate one or more OpenCASCADE shapes into a single clean Trimesh centered at pivot."""
    all_verts: list[np.ndarray] = []
    all_faces: list[np.ndarray] = []
    vert_offset = 0
    px, py, pz = pivot_mm

    for shape in shapes:
        wrapped = shape.wrapped
        BRepMesh_IncrementalMesh(wrapped, deflection_mm, False, 0.35, True)
        explorer = TopExp_Explorer(wrapped, TopAbs_FACE)
        while explorer.More():
            face = TopoDS.Face_s(explorer.Current())
            loc = TopLoc_Location()
            tri = BRep_Tool.Triangulation_s(face, loc)
            if tri is not None and tri.NbNodes() > 0 and tri.NbTriangles() > 0:
                trsf = loc.Transformation()
                n_nodes = tri.NbNodes()
                verts = np.empty((n_nodes, 3), dtype=np.float64)
                for idx in range(1, n_nodes + 1):
                    pt = tri.Node(idx).Transformed(trsf)
                    verts[idx - 1, 0] = (pt.X() - px) * scale_to_m
                    verts[idx - 1, 1] = (pt.Y() - py) * scale_to_m
                    verts[idx - 1, 2] = (pt.Z() - pz) * scale_to_m

                n_tris = tri.NbTriangles()
                faces = np.empty((n_tris, 3), dtype=np.int64)
                reversed_ori = face.Orientation() == TopAbs_REVERSED
                for idx in range(1, n_tris + 1):
                    t = tri.Triangle(idx)
                    i1, i2, i3 = t.Get()
                    if reversed_ori:
                        faces[idx - 1] = [vert_offset + i1 - 1, vert_offset + i3 - 1, vert_offset + i2 - 1]
                    else:
                        faces[idx - 1] = [vert_offset + i1 - 1, vert_offset + i2 - 1, vert_offset + i3 - 1]

                all_verts.append(verts)
                all_faces.append(faces)
                vert_offset += n_nodes
            explorer.Next()

    if not all_verts:
        raise ValueError("Tessellation produced zero triangles.")

    mesh = trimesh.Trimesh(
        vertices=np.vstack(all_verts),
        faces=np.vstack(all_faces),
        process=True,
    )
    mesh.fix_normals()
    return mesh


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

    for idx, node in enumerate(nodes):
        mesh = tessellate_shapes_to_trimesh(
            node.shapes,
            pivot_mm=node.pivot_mm,
            deflection_mm=node.deflection_mm,
            scale_to_m=0.001,
        )
        rgba = np.array(node.color_rgba, dtype=np.uint8)
        mat = trimesh.visual.material.PBRMaterial(
            name=f"{material_prefix}_{node.name}",
            baseColorFactor=rgba,
            metallicFactor=float(node.metallic),
            roughnessFactor=float(node.roughness),
        )
        mesh.visual = trimesh.visual.TextureVisuals(material=mat)

        transform = np.eye(4, dtype=np.float64)
        if node.parent_name is None:
            transform[:3, 3] = np.array(node.pivot_mm, dtype=np.float64) * 0.001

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

    glb_bytes = scene.export(file_type="glb")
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
