"""Shared build pipeline: node groups are built and tessellated in worker processes, then merged into one assembly."""
from __future__ import annotations

import importlib
import json
import multiprocessing
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from build123d import Compound  # noqa: E402
from build123d.persistence import deserialize_shape, serialize_shape  # noqa: E402
from OCP.BRep import BRep_Builder  # noqa: E402
from OCP.BRepTools import BRepTools  # noqa: E402
from OCP.TopoDS import TopoDS_Compound  # noqa: E402

from export_utils import (  # noqa: E402
    ROOT,
    NodeSpec,
    compute_volume_mm3,
    export_glb,
    export_step_assembly,
    merge_metadata,
    tessellate_node,
)


def _run(job: tuple[str, str]) -> tuple[list[NodeSpec], dict, bytes]:
    """Build and tessellate one node group in a worker; geometry returns as one BRep blob (keeps shared TShapes)."""
    nodes = getattr(importlib.import_module(job[0]), job[1])()
    meshes, done = {}, set()
    for node in nodes:
        key = node.mesh_key or node.name
        if node.in_glb and key not in done:
            meshes[node.name] = tessellate_node(node)
            done.add(key)
    builder, blob = BRep_Builder(), TopoDS_Compound()
    builder.MakeCompound(blob)
    for node in nodes:
        for part in node.parts:
            solids = [s for sh in part.shapes for s in sh.solids()] if node.in_step else []
            for solid in solids:
                BRepTools.Clean_s(solid.wrapped)
                builder.Add(blob, solid.wrapped)
            part.shapes = [None] * len(solids)  # type: ignore[list-item]
            part.face_rules, part.mesh = [], None
        node.section_rules = []
    return nodes, meshes, serialize_shape(blob)


def restore_solids(name: str, group: list[NodeSpec], blob: bytes) -> None:
    """Put the solids of a worker's BRep blob back into its node parts."""
    solids = list(Compound(deserialize_shape(blob)).solids())
    parts = [part for node in group for part in node.parts]
    if len(solids) != sum(len(part.shapes) for part in parts):
        raise RuntimeError(f"{name}: solids lost in transfer")
    for part in parts:
        count = len(part.shapes)
        part.shapes, solids = solids[:count], solids[count:]


def build_nodes(builders: list[tuple[str, str]], workers: int = 3) -> tuple[list[NodeSpec], dict]:
    """Build every node group in parallel, parents before children."""
    nodes: list[NodeSpec] = []
    meshes: dict = {}
    start = time.time()
    # "spawn": OCC's worker threads do not survive a fork of an initialised kernel
    with ProcessPoolExecutor(workers, mp_context=multiprocessing.get_context("spawn")) as pool:
        for job, (group, group_meshes, blob) in zip(builders, pool.map(_run, builders)):
            print(f"[{time.time() - start:5.1f} s] {job[1]}: {len(group)} nodes", flush=True)
            restore_solids(job[1], group, blob)
            nodes += group
            meshes.update(group_meshes)
    return nodes, meshes


def report_audit(label: str, report: dict) -> None:
    """Print an interference report and every remaining collision."""
    print(label, {k: v for k, v in report.items() if k != "collisions"}, flush=True)
    for hit in report["collisions"]:
        print("   ", hit["overlapMm3"], *hit["pair"], flush=True)


def write_assembly(nodes: list[NodeSpec], meshes: dict, stem: str, meta_name: str, key: str, meta: dict) -> dict:
    """Write GLB, STEP, per-part volumes and the runtime metadata block of one assembly."""
    stats = export_glb(nodes, ROOT / "public" / "models" / f"{stem}.glb", key, meshes)
    solids = export_step_assembly(nodes, ROOT / "cad" / "exports" / f"{stem}.step")
    meta = meta | {"glbBytes": stats["glbBytes"], "totalTriangles": stats["totalTriangles"], "solidCount": solids}
    volumes = {n.name: round(compute_volume_mm3(n.all_shapes()), 1) for n in nodes if n.in_step}
    (ROOT / "cad" / "exports" / meta_name).write_text(
        json.dumps({**meta, "volumesMm3": volumes}, indent=2) + "\n", encoding="utf-8")
    merge_metadata(ROOT / "src" / "scene" / "assets" / "cadMetadata.json", key, meta)
    print(f"GLB {stats['glbBytes'] / 1e6:.2f} MB, {stats['totalTriangles']} triangles rendered, "
          f"{stats['storedTriangles']} stored, {solids} STEP solids")
    return stats
