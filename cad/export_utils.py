"""Shared Build123d / OpenCASCADE B-Rep to STEP + multi-node, multi-material PBR GLB exporter.

Every GLB material is named after a *role* in ``src/scene/materials/pbrRoles.json`` so the runtime and
the CAD pipeline share one finish palette. Nodes may carry several material parts (one glTF primitive per
role), may share tessellation through ``mesh_key`` (glTF mesh instancing), and may be true B-Rep sections
whose cut faces are split into the ``sectionPaint`` role.
"""
from __future__ import annotations

import json
import struct
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Iterable

import numpy as np
from build123d import Color, Compound, Shape, export_step
from OCP.BRep import BRep_Tool
from OCP.BRepAdaptor import BRepAdaptor_Surface
from OCP.BRepLib import BRepLib_ToolTriangulatedShape
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.BRepTools import BRepTools
from OCP.GeomAbs import GeomAbs_Cone, GeomAbs_Cylinder, GeomAbs_Plane, GeomAbs_Sphere, GeomAbs_Torus
from OCP.gp import gp_Pnt, gp_Vec
from OCP.IMeshTools import IMeshTools_Parameters
from OCP.Message import Message_ProgressRange
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED
from OCP.TopExp import TopExp_Explorer
from OCP.TopLoc import TopLoc_Location
from OCP.TopoDS import TopoDS

ROOT = Path(__file__).resolve().parents[1]
ROLES: dict[str, dict] = json.loads(
    (ROOT / "src" / "scene" / "materials" / "pbrRoles.json").read_text(encoding="utf-8")
)
SECTION_ROLE = "sectionPaint"
# Roles smooth enough to show 8-bit normal quantisation in reflections keep 16-bit normals.
GLOSS_LIMIT = 0.32
# Solids smaller than this (bounding diagonal, mm) get a progressively coarser angular deflection, so
# hundreds of fasteners do not cost more triangles than the castings they hold together.
SMALL_SOLID_MM = 55.0
MAX_ANGULAR_RAD = 0.56


@dataclass
class FaceRule:
    """Assign ``role`` to analytic faces of a solid (machined pads on castings, honed bores, cut faces).

    kind ``plane``: planar faces through ``point`` with ``normal`` (sign-insensitive).
    kind ``cyl``: cylindrical faces of ``radius`` whose axis is parallel to ``normal`` (any axis if None).
    """

    role: str
    kind: str
    point: tuple[float, float, float] = (0.0, 0.0, 0.0)
    normal: tuple[float, float, float] | None = None
    radius: float = 0.0
    tol: float = 2e-3

    def matches(self, surf: BRepAdaptor_Surface) -> bool:
        stype = surf.GetType()
        if self.kind == "plane" and stype == GeomAbs_Plane and self.normal:
            ax = surf.Plane().Axis().Direction()
            loc = surf.Plane().Location()
            nx, ny, nz = self.normal
            if abs(ax.X() * nx + ax.Y() * ny + ax.Z() * nz) < 0.9999:
                return False
            ox, oy, oz = self.point
            return abs((loc.X() - ox) * nx + (loc.Y() - oy) * ny + (loc.Z() - oz) * nz) < self.tol
        if self.kind == "cyl" and stype == GeomAbs_Cylinder:
            cyl = surf.Cylinder()
            if abs(cyl.Radius() - self.radius) > self.tol:
                return False
            if self.normal is None:
                return True
            ax = cyl.Axis().Direction()
            nx, ny, nz = self.normal
            return abs(ax.X() * nx + ax.Y() * ny + ax.Z() * nz) > 0.9999
        return False


def section_rules(*planes: tuple[tuple[float, float, float], tuple[float, float, float]]) -> list[FaceRule]:
    """Face rules painting every face lying on a section plane with the display-red cut finish."""
    return [FaceRule(SECTION_ROLE, "plane", point, normal) for point, normal in planes]


@dataclass
class MaterialPart:
    """One material role inside a node."""

    role: str
    shapes: list[Shape]
    face_rules: list[FaceRule] = field(default_factory=list)
    deflection_mm: float | None = None
    angular_deflection_rad: float | None = None
    mesh: Callable[[], "MeshData"] | None = None  # analytic GLB mesh (assembly mm) replacing the tessellation


@dataclass
class NodeSpec:
    """One named glTF node with local B-Rep shapes, PBR material, and kinematic pivot (mm)."""

    name: str
    shapes: list[Shape] = field(default_factory=list)
    color_rgba: tuple[int, int, int, int] = (180, 186, 194, 255)
    metallic: float = 0.85
    roughness: float = 0.25
    pivot_mm: tuple[float, float, float] = (0.0, 0.0, 0.0)
    deflection_mm: float = 0.6
    parent_name: str | None = None
    angular_deflection_rad: float = 0.26
    parts: list[MaterialPart] = field(default_factory=list)
    mesh_key: str | None = None
    section_rules: list[FaceRule] = field(default_factory=list)
    in_step: bool = True
    in_glb: bool = True

    def all_shapes(self) -> list[Shape]:
        return list(self.shapes) + [s for p in self.parts for s in p.shapes]


@dataclass
class MeshData:
    """Triangle mesh: metres relative to the node pivot in the GLB, assembly millimetres while building."""

    vertices: np.ndarray
    normals: np.ndarray
    faces: np.ndarray

    def moved(self, location) -> "MeshData":
        """Copy transformed by a build123d Location."""
        trsf = location.wrapped.Transformation()
        mat = np.array([[trsf.Value(r, c) for c in range(1, 5)] for r in range(1, 4)])
        return MeshData(self.vertices @ mat[:, :3].T + mat[:, 3], self.normals @ mat[:, :3].T, self.faces)


def swept_mesh(points: list[tuple[float, float, float]], radius: float, around: int = 8, step: int = 1) -> MeshData:
    """Round-wire mesh along a dense polyline (coil springs, lock wire) with parallel-transported frames."""
    p = np.array(points, dtype=float)[::step]
    tan = np.gradient(p, axis=0)
    tan /= np.linalg.norm(tan, axis=1)[:, None]
    n = np.cross(tan[0], (0.3, 0.9, 0.2))
    verts, norms = [], []
    for pt, t in zip(p, tan):
        n = n - t * np.dot(n, t)
        n /= np.linalg.norm(n)
        b = np.cross(t, n)
        a = np.linspace(0, 2 * np.pi, around, endpoint=False)
        ring = np.outer(np.cos(a), n) + np.outer(np.sin(a), b)
        norms.append(ring)
        verts.append(pt + radius * ring)
    faces = []
    for i in range(len(p) - 1):
        for j in range(around):
            a0, a1 = i * around + j, i * around + (j + 1) % around
            faces += [(a0, a1, a1 + around), (a0, a1 + around, a0 + around)]
    # Flat end caps with their own normals
    v, m = np.vstack(verts), np.vstack(norms)
    for ring, sign in ((0, -1.0), (len(p) - 1, 1.0)):
        base = len(v)
        v = np.vstack([v, verts[ring]])
        m = np.vstack([m, np.tile(tan[ring] * sign, (around, 1))])
        for j in range(1, around - 1):
            faces.append((base, base + j, base + j + 1) if sign > 0 else (base, base + j + 1, base + j))
    return MeshData(v, m, np.array(faces))


def _strip(lower: list[int], upper: list[int], u_lo: np.ndarray, u_up: np.ndarray) -> list[tuple[int, int, int]]:
    """Triangulate between two node rows, zipping by parameter when their sampling differs."""
    out: list[tuple[int, int, int]] = []
    i = j = 0
    while i < len(lower) - 1 or j < len(upper) - 1:
        step_lower = j == len(upper) - 1 or (i < len(lower) - 1 and u_lo[i + 1] <= u_up[j + 1])
        if step_lower:
            out.append((lower[i], lower[i + 1], upper[j]))
            i += 1
        else:
            out.append((lower[i], upper[j + 1], upper[j]))
            j += 1
    return out


def _structured_patch(
    surf: BRepAdaptor_Surface, uv: np.ndarray, tris: np.ndarray, max_dev: float
) -> tuple[np.ndarray, np.ndarray] | None:
    """Regular grid for a face whose boundary is a parameter rectangle, or None.

    OpenCASCADE over-refines the interior of tori, extrusions and spline patches. The original boundary nodes
    are kept, so neighbouring faces stay watertight. Returns the extra (u, v) nodes and the new triangles.
    """
    edges = np.sort(np.vstack([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]]), axis=1)
    unique, counts = np.unique(edges, axis=0, return_counts=True)
    rim = np.unique(unique[counts == 1])
    lo, hi = uv.min(axis=0), uv.max(axis=0)
    tol = 1e-5 * np.maximum(hi - lo, 1e-9)
    at_lo, at_hi = np.abs(uv - lo) < tol, np.abs(uv - hi) < tol
    if not np.all((at_lo | at_hi)[rim].any(axis=1)):
        return None

    def row(mask: np.ndarray, axis: int) -> np.ndarray:
        ids = rim[mask[rim]]
        return ids[np.argsort(uv[ids, axis])]

    for along in (0, 1):  # rows run along parameter ``along``
        across = 1 - along
        bottom, top = row(at_lo[:, across], along), row(at_hi[:, across], along)
        left, right = row(at_lo[:, along], across), row(at_hi[:, along], across)
        if min(len(bottom), len(top), len(left), len(right)) < 2 or len(left) != len(right):
            continue
        levels = uv[left, across]
        if np.abs(levels - uv[right, across]).max() > 50 * tol[across] or np.any(np.diff(levels) <= 0):
            continue
        inner = uv[max(bottom, top, key=len)][1:-1, along]
        if len(rim) != len(bottom) + len(top) + len(left) + len(right) - 4:
            continue
        rows, params, extra = [list(bottom)], [uv[bottom, along]], []
        for k in range(1, len(levels) - 1):
            ids = [int(left[k])]
            for value in inner:
                ids.append(len(uv) + len(extra))
                extra.append((value, levels[k]) if along == 0 else (levels[k], value))
            rows.append(ids + [int(right[k])])
            params.append(np.concatenate([[lo[along]], inner, [hi[along]]]))
        rows.append(list(top))
        params.append(uv[top, along])
        faces = [t for k in range(len(rows) - 1) for t in _strip(rows[k], rows[k + 1], params[k], params[k + 1])]
        if len(faces) >= len(tris):
            return None
        grid = np.array(faces)
        if along == 1:
            grid = grid[:, [0, 2, 1]]
        new_uv = np.array(extra).reshape(-1, 2)
        if surf.GetType() not in (GeomAbs_Torus, GeomAbs_Cylinder, GeomAbs_Cone, GeomAbs_Sphere):
            nodes = np.vstack([uv, new_uv])
            for tri in grid[:: max(1, len(grid) // 60)]:
                u, v = nodes[tri].mean(axis=0)
                corner = np.mean([_point(surf, *nodes[n]) for n in tri], axis=0)
                if np.linalg.norm(corner - _point(surf, u, v)) > max_dev:
                    return None
        return new_uv, grid
    return None


def _point(surf: BRepAdaptor_Surface, u: float, v: float) -> np.ndarray:
    pt = surf.Value(float(u), float(v))
    return np.array((pt.X(), pt.Y(), pt.Z()))


def _face_mesh(face, max_dev: float) -> tuple[np.ndarray, np.ndarray, np.ndarray] | None:
    """(vertices, normals, triangles) of a meshed face in assembly millimetres."""
    loc = TopLoc_Location()
    tri = BRep_Tool.Triangulation_s(face, loc)
    if tri is None or tri.NbNodes() == 0 or tri.NbTriangles() == 0:
        return None
    try:
        BRepLib_ToolTriangulatedShape.ComputeNormals_s(face, tri)
    except Exception:
        pass
    trsf = loc.Transformation()
    ids = range(1, tri.NbNodes() + 1)
    verts = np.array([(p.X(), p.Y(), p.Z()) for p in (tri.Node(i).Transformed(trsf) for i in ids)])
    normals = np.zeros_like(verts)
    if tri.HasNormals():
        normals = np.array([(n.X(), n.Y(), n.Z()) for n in (tri.Normal(i).Transformed(trsf) for i in ids)])
    tris = np.array([tri.Triangle(i).Get() for i in range(1, tri.NbTriangles() + 1)]) - 1

    surf = BRepAdaptor_Surface(face)
    if len(tris) > 24 and tri.HasUVNodes() and surf.GetType() != GeomAbs_Plane:
        uv = np.array([(p.X(), p.Y()) for p in (tri.UVNode(i) for i in ids)])
        patch = _structured_patch(surf, uv, tris, max_dev)
        if patch is not None:
            new_uv, tris = patch
            pnt, du, dv = gp_Pnt(), gp_Vec(), gp_Vec()
            extra_v, extra_n = [], []
            for u, v in new_uv:
                surf.D1(float(u), float(v), pnt, du, dv)
                n = du.Crossed(dv)
                extra_v.append((pnt.X(), pnt.Y(), pnt.Z()))
                extra_n.append((n.X(), n.Y(), n.Z()))
            if extra_v:
                extra = np.array(extra_n)
                extra /= np.maximum(np.linalg.norm(extra, axis=1), 1e-12)[:, None]
                # OCC normals may be flipped against du x dv; follow the first boundary node
                surf.D1(float(uv[tris[0, 0], 0]), float(uv[tris[0, 0], 1]), pnt, du, dv)
                ref = du.Crossed(dv)
                if np.dot(normals[tris[0, 0]], (ref.X(), ref.Y(), ref.Z())) < 0:
                    extra = -extra
                verts, normals = np.vstack([verts, extra_v]), np.vstack([normals, extra])
            used, inverse = np.unique(tris, return_inverse=True)
            verts, normals, tris = verts[used], normals[used], inverse.reshape(-1, 3)
    if face.Orientation() == TopAbs_REVERSED:
        tris = tris[:, [0, 2, 1]]
    return verts, normals, tris


def tessellate(
    shapes: Iterable[Shape],
    pivot_mm: tuple[float, float, float] = (0.0, 0.0, 0.0),
    deflection_mm: float = 0.6,
    angular_deflection_rad: float = 0.26,
    default_role: str = "legacy",
    rules: list[FaceRule] | None = None,
    scale_to_m: float = 0.001,
) -> dict[str, MeshData]:
    """Tessellate B-Rep shapes with analytical normals; returns {material role: MeshData}."""
    buckets: dict[str, list[tuple[np.ndarray, np.ndarray, np.ndarray]]] = {}
    pivot = np.array(pivot_mm, dtype=np.float64)

    for solid in (solid for shape in shapes for solid in (shape.solids() or [shape])):
        wrapped = solid.wrapped
        BRepTools.Clean_s(wrapped)
        ratio = SMALL_SOLID_MM / max(solid.bounding_box().diagonal, 1.0)
        params = IMeshTools_Parameters()
        params.Deflection = deflection_mm
        # BRepMesh samples edges at half the requested angle
        params.Angle = 1.8 * min(MAX_ANGULAR_RAD, max(1.0, ratio**0.75) * angular_deflection_rad)
        params.DeflectionInterior = 4 * deflection_mm
        params.AngleInterior = 0.5
        params.InParallel = True
        BRepMesh_IncrementalMesh(wrapped, params, Message_ProgressRange())
        explorer = TopExp_Explorer(wrapped, TopAbs_FACE)
        while explorer.More():
            face = TopoDS.Face_s(explorer.Current())
            explorer.Next()
            mesh = _face_mesh(face, 3 * deflection_mm)
            if mesh is None:
                continue
            verts, normals, tris = mesh
            cross = np.cross(verts[tris[:, 1]] - verts[tris[:, 0]], verts[tris[:, 2]] - verts[tris[:, 0]])
            if float((cross * normals[tris].mean(axis=1)).sum()) < 0.0:
                normals = -normals
            nlen = np.linalg.norm(normals, axis=1)
            bad = nlen < 1e-6
            if np.any(bad):
                accum = np.zeros_like(normals)
                for k in range(3):
                    np.add.at(accum, tris[:, k], cross)
                normals[bad] = accum[bad]
                nlen = np.linalg.norm(normals, axis=1)
            normals = normals / np.maximum(nlen, 1e-12)[:, None]

            role = default_role
            if rules:
                surf = BRepAdaptor_Surface(face)
                role = next((r.role for r in rules if r.matches(surf)), default_role)
            buckets.setdefault(role, []).append(((verts - pivot) * scale_to_m, normals, tris))

    if not buckets:
        raise ValueError("Tessellation produced zero triangles.")
    return {role: _stack(chunks) for role, chunks in buckets.items()}


def _stack(chunks: list[tuple[np.ndarray, np.ndarray, np.ndarray]]) -> MeshData:
    offsets = np.cumsum([0] + [len(c[0]) for c in chunks[:-1]])
    return MeshData(
        np.vstack([c[0] for c in chunks]).astype(np.float32),
        np.vstack([c[1] for c in chunks]).astype(np.float32),
        np.vstack([c[2] + o for c, o in zip(chunks, offsets)]).astype(np.uint32),
    )


def compute_volume_mm3(shapes: Iterable[Shape]) -> float:
    """Return total true OpenCASCADE B-Rep volume in mm^3."""
    return float(sum(abs(float(s.volume)) for s in shapes))


def hex_rgb(role: str) -> tuple[float, float, float]:
    """sRGB 0..1 tuple of a role's hex colour."""
    h = ROLES[role]["color"].lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))  # type: ignore[return-value]


def _srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


class GlbWriter:
    """Minimal GLB 2.0 writer with quantised normals, mesh sharing and hierarchical nodes."""

    def __init__(self) -> None:
        self.bin = bytearray()
        self.views: list[dict] = []
        self.accessors: list[dict] = []
        self.materials: list[dict] = []
        self.meshes: list[dict] = []
        self.nodes: list[dict] = []
        self._mat_idx: dict[str, int] = {}
        self._quantised = False

    def _view(self, data: bytes, target: int, stride: int | None = None) -> int:
        while len(self.bin) % 4:
            self.bin.append(0)
        view = {"buffer": 0, "byteOffset": len(self.bin), "byteLength": len(data), "target": target}
        if stride:
            view["byteStride"] = stride
        self.bin.extend(data)
        self.views.append(view)
        return len(self.views) - 1

    def material(self, name: str, rgb_srgb: tuple[float, float, float], metallic: float, roughness: float) -> int:
        if name not in self._mat_idx:
            self._mat_idx[name] = len(self.materials)
            self.materials.append({
                "name": name,
                "pbrMetallicRoughness": {
                    "baseColorFactor": [round(_srgb_to_linear(c), 5) for c in rgb_srgb] + [1.0],
                    "metallicFactor": metallic,
                    "roughnessFactor": roughness,
                },
            })
        return self._mat_idx[name]

    def primitive(self, mesh: MeshData, material: int, gloss: bool) -> dict:
        v = mesh.vertices
        pos = self._view(v.tobytes(), 34962)
        self.accessors.append({
            "bufferView": pos, "componentType": 5126, "count": len(v), "type": "VEC3",
            "min": [float(x) for x in v.min(axis=0)], "max": [float(x) for x in v.max(axis=0)],
        })
        a_pos = len(self.accessors) - 1

        self._quantised = True
        dtype, ctype, stride, peak = (np.int16, 5122, 8, 32767.0) if gloss else (np.int8, 5120, 4, 127.0)
        q = np.zeros((len(v), 4), dtype=dtype)
        q[:, :3] = np.round(np.clip(mesh.normals, -1.0, 1.0) * peak)
        nrm = self._view(q.tobytes(), 34962, stride)
        self.accessors.append({
            "bufferView": nrm, "componentType": ctype, "normalized": True, "count": len(v), "type": "VEC3",
        })
        a_nrm = len(self.accessors) - 1

        small = len(v) < 65535
        idx = mesh.faces.astype(np.uint16 if small else np.uint32)
        iv = self._view(idx.tobytes(), 34963)
        self.accessors.append({
            "bufferView": iv, "componentType": 5123 if small else 5125, "count": int(idx.size), "type": "SCALAR",
        })
        return {
            "attributes": {"POSITION": a_pos, "NORMAL": a_nrm},
            "indices": len(self.accessors) - 1,
            "material": material,
        }

    def write(self, path: Path, roots: list[int]) -> int:
        gltf = {
            "asset": {"version": "2.0", "generator": "powertrain-sim-3d build123d exporter"},
            "scene": 0,
            "scenes": [{"nodes": roots}],
            "nodes": self.nodes,
            "meshes": self.meshes,
            "materials": self.materials,
            "accessors": self.accessors,
            "bufferViews": self.views,
            "buffers": [{"byteLength": len(self.bin) + (-len(self.bin) % 4)}],
        }
        if self._quantised:
            gltf["extensionsUsed"] = ["KHR_mesh_quantization"]
            gltf["extensionsRequired"] = ["KHR_mesh_quantization"]
        js = json.dumps(gltf, separators=(",", ":")).encode()
        js += b" " * (-len(js) % 4)
        body = bytes(self.bin) + b"\0" * (-len(self.bin) % 4)
        total = 12 + 8 + len(js) + 8 + len(body)
        path.write_bytes(
            struct.pack("<III", 0x46546C67, 2, total)
            + struct.pack("<II", len(js), 0x4E4F534A) + js
            + struct.pack("<II", len(body), 0x004E4942) + body
        )
        return total


def tessellate_node(node: NodeSpec) -> list[tuple[str, MeshData]]:
    """Return [(material role, MeshData)] for a node (role 'legacy' = plain NodeSpec colours)."""
    merged: dict[str, list[tuple[np.ndarray, np.ndarray, np.ndarray]]] = {}
    groups = [MaterialPart("legacy", node.shapes)] if node.shapes else []
    for part in groups + node.parts:
        if part.mesh is not None:
            mesh = part.mesh()
            merged.setdefault(part.role, []).append(((mesh.vertices - node.pivot_mm) * 1e-3, mesh.normals, mesh.faces))
            continue
        meshes = tessellate(
            part.shapes,
            node.pivot_mm,
            part.deflection_mm or node.deflection_mm,
            part.angular_deflection_rad or node.angular_deflection_rad,
            part.role,
            node.section_rules + part.face_rules,
        )
        for role, mesh in meshes.items():
            merged.setdefault(role, []).append((mesh.vertices, mesh.normals, mesh.faces))
    return [(role, _stack(chunks)) for role, chunks in merged.items()]


def export_glb(
    nodes: list[NodeSpec],
    glb_path: Path,
    material_prefix: str = "mat",
    meshes: dict[str, list[tuple[str, MeshData]]] | None = None,
) -> dict:
    """Write the named-node GLB (1:1 metres). ``meshes`` optionally supplies pre-tessellated nodes."""
    glb_path.parent.mkdir(parents=True, exist_ok=True)
    writer = GlbWriter()
    nodes = [n for n in nodes if n.in_glb]
    pivots = {n.name: n.pivot_mm for n in nodes}
    index = {n.name: i for i, n in enumerate(nodes)}
    mesh_ids: dict[str, int] = {}
    tris_by_mesh: dict[str, int] = {}
    node_stats: dict[str, dict] = {}
    rendered = 0

    for node in nodes:
        key = node.mesh_key or node.name
        if key not in mesh_ids:
            prims = []
            count = 0
            data = (meshes or {}).get(node.name) or tessellate_node(node)
            for role, mesh in data:
                if role == "legacy":
                    rgb = tuple(c / 255.0 for c in node.color_rgba[:3])
                    mat = writer.material(f"{material_prefix}_{node.name}", rgb, node.metallic, node.roughness)
                    gloss = True
                else:
                    spec = ROLES[role]
                    mat = writer.material(role, hex_rgb(role), spec["metalness"], spec["roughness"])
                    gloss = spec["roughness"] < GLOSS_LIMIT
                prims.append(writer.primitive(mesh, mat, gloss))
                count += len(mesh.faces)
            mesh_ids[key] = len(writer.meshes)
            tris_by_mesh[key] = count
            writer.meshes.append({"name": f"{key}_geo", "primitives": prims})
        base = pivots.get(node.parent_name, (0.0, 0.0, 0.0)) if node.parent_name else (0.0, 0.0, 0.0)
        writer.nodes.append({
            "name": node.name,
            "mesh": mesh_ids[key],
            "translation": [round((a - b) * 0.001, 7) for a, b in zip(node.pivot_mm, base)],
        })
        rendered += tris_by_mesh[key]
        node_stats[node.name] = {
            "triangles": tris_by_mesh[key],
            "pivotM": [round(v * 0.001, 6) for v in node.pivot_mm],
        }

    roots: list[int] = []
    for i, node in enumerate(nodes):
        if node.parent_name:
            writer.nodes[index[node.parent_name]].setdefault("children", []).append(i)
        else:
            roots.append(i)
    size = writer.write(glb_path, roots)
    return {
        "glbPath": str(glb_path), "glbBytes": size, "totalTriangles": rendered,
        "storedTriangles": sum(tris_by_mesh.values()), "nodes": node_stats,
    }


def export_step_assembly(nodes: list[NodeSpec], step_path: Path) -> int:
    """Write the 1:1 mm coloured STEP assembly; returns the solid count (section copies are excluded)."""
    step_path.parent.mkdir(parents=True, exist_ok=True)
    solids: list[Shape] = []
    for node in nodes:
        if not node.in_step:
            continue
        groups = ([("legacy", node.shapes)] if node.shapes else []) + [(p.role, p.shapes) for p in node.parts]
        n_total = sum(len(s) for _, s in groups)
        k = 0
        for role, shapes in groups:
            for sh in shapes:
                k += 1
                sh.label = node.name if n_total == 1 else f"{node.name}_{k}"
                rgb = tuple(c / 255.0 for c in node.color_rgba[:3]) if role == "legacy" else hex_rgb(role)
                sh.color = Color(*rgb)
                solids.append(sh)
    export_step(Compound(children=solids), str(step_path), write_pcurves=False)
    return len(solids)


def export_assembly_step_and_glb(
    nodes: list[NodeSpec],
    step_path: Path,
    glb_path: Path,
    material_prefix: str = "mat",
) -> dict:
    """Export multi-solid STEP (1:1 mm) and named-node PBR GLB (1:1 metres), returning real metrics."""
    solid_count = export_step_assembly(nodes, step_path)
    stats = export_glb(nodes, glb_path, material_prefix)
    stats["stepPath"] = str(step_path)
    stats["solidCount"] = solid_count
    for node in (n for n in nodes if n.in_glb):
        stats["nodes"][node.name]["volumeMm3"] = round(compute_volume_mm3(node.all_shapes()), 2)
    return stats


def merge_metadata(metadata_path: Path, slot_key: str, payload: dict) -> None:
    """Update a slot section in cadMetadata.json atomically."""
    metadata_path.parent.mkdir(parents=True, exist_ok=True)
    current: dict = {}
    if metadata_path.exists():
        current = json.loads(metadata_path.read_text(encoding="utf-8"))
    current[slot_key] = payload
    metadata_path.write_text(json.dumps(current, indent=2) + "\n", encoding="utf-8")


_AUDIT_SOLIDS: list = []


def _audit_init(blob: bytes) -> None:
    """Load the serialised assembly once per audit worker."""
    from build123d.persistence import deserialize_shape

    global _AUDIT_SOLIDS
    _AUDIT_SOLIDS = [s.wrapped for s in Compound(deserialize_shape(blob)).solids()]


def _common_volume(pair: tuple[int, int]) -> float:
    """Boolean-common volume (mm^3) of two assembly solids; -1 when the kernel cannot decide."""
    from OCP.BRepAlgoAPI import BRepAlgoAPI_Common
    from OCP.BRepGProp import BRepGProp
    from OCP.GProp import GProp_GProps

    common = BRepAlgoAPI_Common(_AUDIT_SOLIDS[pair[0]], _AUDIT_SOLIDS[pair[1]])
    if not common.IsDone():
        return -1.0
    props = GProp_GProps()
    BRepGProp.VolumeProperties_s(common.Shape(), props)
    return abs(float(props.Mass()))


def _triangle_soup(wrapped, tol: float) -> np.ndarray:
    """(n, 3, 3) triangle corners of a shape meshed to ``tol`` (the triangulation is discarded again)."""
    from OCP.BRep import BRep_Tool
    from OCP.BRepMesh import BRepMesh_IncrementalMesh
    from OCP.BRepTools import BRepTools
    from OCP.TopAbs import TopAbs_FACE
    from OCP.TopExp import TopExp_Explorer
    from OCP.TopLoc import TopLoc_Location
    from OCP.TopoDS import TopoDS

    BRepMesh_IncrementalMesh(wrapped, tol, False, 0.5, False)
    chunks = []
    faces = TopExp_Explorer(wrapped, TopAbs_FACE)
    while faces.More():
        loc = TopLoc_Location()
        mesh = BRep_Tool.Triangulation_s(TopoDS.Face_s(faces.Current()), loc)
        if mesh is None:
            return np.empty((0, 3, 3))  # unmeshable: treated as unbounded
        trsf = loc.Transformation()
        points = np.array([mesh.Node(k).Transformed(trsf).Coord() for k in range(1, mesh.NbNodes() + 1)])
        corners = np.array([mesh.Triangle(k).Get() for k in range(1, mesh.NbTriangles() + 1)]) - 1
        chunks.append(points[corners])
        faces.Next()
    BRepTools.Clean_s(wrapped)
    return np.concatenate(chunks) if chunks else np.empty((0, 3, 3))


class AssemblySolids:
    """Flat view of every STEP solid with write-back access to its node (labels, bounds, pair culling)."""

    def __init__(self, nodes: list[NodeSpec]) -> None:
        self.labels: list[str] = []
        self.owners: list[str] = []
        self.roles: list[str] = []
        self.slots: list[tuple[list, int]] = []
        self.wrapped: list = []
        for node in nodes:
            if not node.in_step:
                continue
            k = 0
            for role, shapes in [("legacy", node.shapes)] + [(p.role, p.shapes) for p in node.parts]:
                flat = [solid for sh in shapes for solid in sh.solids()]
                shapes[:] = flat
                for i, solid in enumerate(flat):
                    self.labels.append(f"{node.name}[{k}:{role}]")
                    self.owners.append(node.name)
                    self.roles.append(role)
                    self.slots.append((shapes, i))
                    self.wrapped.append(solid.wrapped)
                    k += 1

    def replace(self, index: int, solid) -> None:
        shapes, i = self.slots[index]
        shapes[i] = solid
        self.wrapped[index] = solid.wrapped

    def candidate_pairs(self, focus: set[str] | None = None) -> list[tuple[int, int]]:
        """Index pairs whose optimal bounding boxes and radial ranges about the X axis both intersect."""
        from OCP.Bnd import Bnd_Box
        from OCP.BRepBndLib import BRepBndLib

        bounds = np.empty((len(self.wrapped), 6))
        for i, w in enumerate(self.wrapped):
            bb = Bnd_Box()
            BRepBndLib.AddOptimal_s(w, bb, False, False)
            bounds[i] = bb.Get()
        radial = self._radial_ranges()
        pairs: list[tuple[int, int]] = []
        for i in range(len(self.wrapped) - 1):
            lo, hi = bounds[i, :3], bounds[i, 3:]
            hit = np.all((bounds[i + 1 :, :3] < hi) & (bounds[i + 1 :, 3:] > lo), axis=1)
            hit &= (radial[i + 1 :, 0] < radial[i, 1]) & (radial[i + 1 :, 1] > radial[i, 0])
            for j in np.nonzero(hit)[0] + i + 1:
                if focus is None or self.owners[i] in focus or self.owners[j] in focus:
                    pairs.append((i, int(j)))
        return pairs

    def _radial_ranges(self, tol: float = 0.1) -> np.ndarray:
        """Conservative (min, max) distance of every solid from the X axis.

        Shafts, windings and housings are concentric, so nested parts share bounding boxes without ever coming
        close. A mesh within ``tol`` of the surface bounds the true range once it is widened by ``tol``.
        """
        from OCP.TopLoc import TopLoc_Location

        cache: dict[int, np.ndarray] = {}
        out = np.empty((len(self.wrapped), 2))
        for i, w in enumerate(self.wrapped):
            local = w.Located(TopLoc_Location())
            key = hash(local)
            if key not in cache:
                cache[key] = _triangle_soup(local, tol)
            trsf = w.Location().Transformation()
            m = np.array([[trsf.Value(r, c) for c in (1, 2, 3, 4)] for r in (2, 3)])
            tri = cache[key] @ m[:, :3].T + m[:, 3]
            if not len(tri):
                out[i] = 0.0, np.inf
                continue
            a, b = tri, np.roll(tri, -1, axis=1)
            edge = b - a
            t = np.clip(-np.sum(a * edge, axis=2) / np.maximum(np.sum(edge * edge, axis=2), 1e-12), 0.0, 1.0)
            near = np.linalg.norm(a + t[..., None] * edge, axis=2).min()
            side = a[..., 0] * b[..., 1] - a[..., 1] * b[..., 0]
            on_axis = np.any(np.all(side >= 0, axis=1) | np.all(side <= 0, axis=1))
            out[i] = 0.0 if on_axis else max(0.0, near - tol), np.linalg.norm(tri, axis=2).max() + tol
        return out

    def overlaps(self, pairs: list[tuple[int, int]], tol_mm3: float, workers: int) -> list[tuple[int, int, float]]:
        """Pairs whose boolean common exceeds ``tol_mm3`` (or is undecidable: -1).

        Pairs of the same two shapes in the same relative pose (hairpins one slot further, bolts of a circle…)
        have the same common volume by congruence, so only one representative of each class is computed.
        """
        classes: dict[tuple, int] = {}
        members = [classes.setdefault(self._pair_class(i, j), len(classes)) for i, j in pairs]
        first: dict[int, tuple[int, int]] = {}
        for pair, cls in zip(pairs, members):
            first.setdefault(cls, pair)
        volumes = self._common_volumes([first[c] for c in range(len(classes))], workers)
        return [(i, j, volumes[c]) for (i, j), c in zip(pairs, members) if volumes[c] < 0 or volumes[c] > tol_mm3]

    def _pair_class(self, i: int, j: int) -> tuple:
        """Shape identities plus the relative placement of the pair, rounded to 0.1 µm / 1e-7."""
        from OCP.TopLoc import TopLoc_Location

        a, b = self.wrapped[i], self.wrapped[j]
        rel = a.Location().Transformation().Inverted().Multiplied(b.Location().Transformation())
        pose = tuple(round(rel.Value(r, c), 4 if c == 4 else 7) + 0.0 for r in (1, 2, 3) for c in (1, 2, 3, 4))
        return hash(a.Located(TopLoc_Location())), hash(b.Located(TopLoc_Location())), pose

    def _common_volumes(self, pairs: list[tuple[int, int]], workers: int) -> list[float]:
        if workers > 1 and len(pairs) > 40:
            import multiprocessing
            from concurrent.futures import ProcessPoolExecutor

            from build123d.persistence import serialize_shape
            from OCP.BRep import BRep_Builder
            from OCP.TopoDS import TopoDS_Compound

            builder, blob = BRep_Builder(), TopoDS_Compound()
            builder.MakeCompound(blob)
            for w in self.wrapped:
                builder.Add(blob, w)
            ctx = multiprocessing.get_context("spawn")
            with ProcessPoolExecutor(workers, ctx, _audit_init, (serialize_shape(blob),)) as pool:
                return list(pool.map(_common_volume, pairs, chunksize=4))
        global _AUDIT_SOLIDS
        _AUDIT_SOLIDS = self.wrapped
        return [_common_volume(p) for p in pairs]


def _boolean_cut(base, cutters: list) -> list[Shape]:
    """Solids of ``base`` minus all ``cutters``, largest first (empty when the kernel fails)."""
    from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut
    from OCP.TopTools import TopTools_ListOfShape

    args, tools = TopTools_ListOfShape(), TopTools_ListOfShape()
    args.Append(base)
    for cutter in cutters:
        tools.Append(cutter)
    op = BRepAlgoAPI_Cut()
    op.SetArguments(args)
    op.SetTools(tools)
    op.Build()
    return sorted(Compound(op.Shape()).solids(), key=lambda s: -abs(s.volume)) if op.IsDone() else []


def relieve_fits(
    asm: AssemblySolids, hits: list[tuple[int, int, float]], hardware: set[str], moving: tuple[str, ...]
) -> tuple[set[int], list[str]]:
    """Resolve nominal zero-clearance fits between parts that do not move against each other.

    Fasteners, pins, seals and sensors (``hardware`` roles) cut their seat out of the host; any other static
    pair is a mating casting whose smaller partner is trimmed on the larger one. Pairs with a ``moving`` node
    are never touched. Returns the modified indices and the castings that lost more than 15 % of their volume.
    """
    from collections import defaultdict

    volume: dict[int, float] = {}
    seats: dict[int, list[int]] = defaultdict(list)
    trims: dict[int, list[int]] = defaultdict(list)
    lost: dict[int, float] = defaultdict(float)
    for i, j, overlap in hits:
        crossing = asm.owners[i] != asm.owners[j]
        if overlap <= 0 or (crossing and (asm.owners[i].startswith(moving) or asm.owners[j].startswith(moving))):
            continue
        for k in (i, j):
            if k not in volume:
                volume[k] = abs(float(asm.slots[k][0][asm.slots[k][1]].volume))
        small, large = (i, j) if volume[i] < volume[j] else (j, i)
        if asm.roles[small] in hardware:
            seats[large].append(small)
        else:
            trims[small].append(large)
            lost[small] += overlap
    changed: set[int] = set()
    for group in (trims, seats):
        # Smallest first, so a relieved bush is already final when it becomes a cutter itself
        for k in sorted(group, key=lambda n: volume[n]):
            solids = _boolean_cut(asm.wrapped[k], [asm.wrapped[t] for t in group[k]])
            if solids:
                asm.replace(k, solids[0])
                changed.add(k)
    return changed, [f"{asm.labels[k]} {v / volume[k]:.0%}" for k, v in lost.items() if v > 0.15 * volume[k]]


def audit_nodes_in_memory(
    nodes: list[NodeSpec],
    tol_mm3: float = 0.05,
    focus: set[str] | None = None,
    workers: int = 0,
    hardware: set[str] | None = None,
    moving: tuple[str, ...] = (),
) -> dict:
    """In-memory B-Rep validity + AABB-culled pairwise overlap check across all NodeSpecs.

    ``focus`` restricts the pair test to pairs that involve at least one of the named nodes; ``workers`` > 1
    spreads the boolean tests over processes. With ``hardware`` roles given, static fits are first resolved by
    :func:`relieve_fits` (the nodes are updated in place) and the affected pairs are tested again.
    """
    from OCP.BRepCheck import BRepCheck_Analyzer

    asm = AssemblySolids(nodes)
    pairs = asm.candidate_pairs(focus)
    hits = asm.overlaps(pairs, tol_mm3, workers)
    changed: set[int] = set()
    deep: list[str] = []
    if hardware:
        changed, deep = relieve_fits(asm, hits, hardware, moving)
        again = [(i, j) for i, j, _ in hits if i in changed or j in changed]
        kept = [h for h in hits if h[0] not in changed and h[1] not in changed]
        hits = kept + asm.overlaps(again, tol_mm3, workers)
    invalid = [lbl for lbl, w in zip(asm.labels, asm.wrapped) if not BRepCheck_Analyzer(w).IsValid()]
    collisions = [{"pair": [asm.labels[i], asm.labels[j]], "overlapMm3": round(v, 3)} for i, j, v in hits]
    return {
        "solidCount": len(asm.wrapped),
        "testedPairs": len(pairs),
        "seatedFits": len(changed),
        "deepTrims": deep,
        "invalidCount": len(invalid),
        "invalidLabels": invalid[:10],
        "collisionCount": len(collisions),
        "collisions": sorted(collisions, key=lambda c: -c["overlapMm3"]),
    }
