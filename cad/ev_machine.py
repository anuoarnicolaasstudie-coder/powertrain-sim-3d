"""Active parts of the 48-slot / 8-pole interior-PM machine: stator stack, hairpin winding, skewed rotor, bearings."""
from __future__ import annotations

from functools import lru_cache

import numpy as np
from build123d import Edge, Pos, Rot, Solid, Vector, Wire

from ev_params import *  # noqa: F401,F403
from export_utils import FaceRule, MaterialPart, MeshData, NodeSpec, section_rules
from gear_train import ball_bearing, spline


# --------------------------------------------------------------------------- stator stack
def _slot_tool() -> Part:
    """Semi-closed slot along X centred on +Y: parallel body, tapered lips and a 1.6 mm opening."""
    w, r0, r1 = SLOT_W / 2, SLOT_R0, SLOT_R1
    pts = [(STATOR_BORE_R - 2, -0.8), (STATOR_BORE_R + 1.0, -0.8), (r0, -w), (r1, -w), (r1, w), (r0, w),
           (STATOR_BORE_R + 1.0, 0.8), (STATOR_BORE_R - 2, 0.8)]
    return poly_x(pts, -STACK_HALF - 1, STACK_HALF + 1, {3: 0.8, 4: 0.8})


def stator_nodes() -> list[NodeSpec]:
    """Laminated 48-slot core with weld grooves and slot liners, plus the quarter-section twin."""
    ring = cx(STATOR_OD_R, -STACK_HALF, STACK_HALF, r_in=STATOR_BORE_R)
    tool = _slot_tool()
    cuts = [Rot(SLOT_DEG * i, 0, 0) * tool for i in range(SLOTS)]
    cuts += [Rot(45.0 * i + 22.5, 0, 0) * box(-STACK_HALF - 1, STACK_HALF + 1, STATOR_OD_R - 1.4, STATOR_OD_R + 2, -2.2, 2.2) for i in range(8)]
    core = cut(ring, cuts)
    beads = [Rot(45.0 * i + 22.5, 0, 0) * box(-STACK_HALF, STACK_HALF, STATOR_OD_R - 1.38, STATOR_OD_R - 0.5, -1.4, 1.4) for i in range(8)]
    x1, w = STACK_HALF + 3.0, SLOT_W / 2 - 0.02
    def paper(r0: float, r1: float, half: float, x: float, radius: float) -> Part:
        return poly_x([(r0, -half), (r1, -half), (r1, half), (r0, half)], -x, x, {1: radius, 2: radius})

    liner = paper(SLOT_R0 + 0.15, SLOT_R1 - 0.02, w, x1, 0.82) - paper(SLOT_R0 + 0.4, SLOT_R1 - 0.3, w - 0.24, x1 + 1, 0.3)
    liners = [liner.moved(Rot(SLOT_DEG * i, 0, 0)) for i in range(SLOTS)]
    wedge = box(-STACK_HALF, STACK_HALF, STATOR_BORE_R + 0.35, STATOR_BORE_R + 0.95, -0.76, 0.76)
    wedges = [wedge.moved(Rot(SLOT_DEG * i, 0, 0)) for i in range(SLOTS)]
    quarter = box(-300, 300, CUT, 300, CUT, 300)
    keep = []
    for s in liners + wedges:
        rest = s - quarter
        keep += [k for k in split_solids(rest) if k.volume > 1.0] if rest else []
    return [
        NodeSpec("StatorCore", deflection_mm=0.12, angular_deflection_rad=0.16, parts=[
            MaterialPart("siliconSteel", [core]), MaterialPart("groundSteel", beads), MaterialPart("slotInsulation", liners + wedges)]),
        NodeSpec("StatorCore_Section", deflection_mm=0.12, angular_deflection_rad=0.16, in_step=False,
                 section_rules=section_rules(((0, CUT, 0), Y), ((0, 0, CUT), Z)),
                 parts=[MaterialPart("siliconSteel", split_solids(core - quarter)), MaterialPart("slotInsulation", keep)]),
    ]


# --------------------------------------------------------------------------- hairpin winding
def _frames(layer: int, crown: bool, phi0: float) -> list[tuple[float, float, float]]:
    """Centre-line stations (x, r, phi) of one hairpin: leg in ``layer`` at slot 0, return leg in ``layer + 1`` six slots on."""
    ra, rb = layer_radius(layer), layer_radius(layer + 1)
    half = math.radians(SLOT_DEG * 3)
    x_top, x_rise = STACK_HALF + 5.0, 17.5
    up: list[tuple[float, float, float]] = [(STACK_HALF + 3.4, ra, phi0)]  # square to the slot until clear of the liner
    # Crown on +X: straight exit, corner, slant over half a pole pitch, radius to the apex
    for u in (0.0, 0.06, 0.16, 0.3, 0.5, 0.7, 0.86):
        rise = x_rise * (0.5 * u * 0.0 + u) + 3.2 * (1 - (1 - min(u, 0.3) / 0.3) ** 2)
        up.append((x_top + rise, ra, phi0 + half * u))
    apex = x_top + x_rise + 5.4
    mid = [(apex, ra, phi0 + half * 0.955), (apex + 0.9, (ra + rb) / 2, phi0 + half), (apex, rb, phi0 + half * 1.045)]
    down = [(x, rb, phi0 + 2 * half - (p - phi0)) for x, _, p in reversed(up)]
    # Weld side on -X: legs spread three slots apart, then a straight stripped tip
    def tail(r: float, phi: float, s: float) -> list[tuple[float, float, float]]:
        xs = -STACK_HALF - 5.0
        out = [(-STACK_HALF - 3.4, r, phi), (xs, r, phi)]
        for u in (0.06, 0.2, 0.5, 0.8, 0.95):
            out.append((xs - 17.5 * u - 1.6 * min(1.0, u / 0.2), r, phi + s * half * u))
        out.append((xs - 20.6, r, phi + s * half))
        out.append((xs - 24.0, r, phi + s * half))
        return out

    leg_a = list(reversed(tail(ra, phi0, -1.0)))
    leg_b = tail(rb, phi0 + 2 * half, 1.0)
    return leg_a + up + mid + down + leg_b


def _stations(layer: int, phi0: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Cartesian centre points with (radial, width) unit vectors."""
    st = _frames(layer, True, phi0)
    p = np.array([(x, r * math.cos(a), r * math.sin(a)) for x, r, a in st])
    radial = np.array([(0.0, math.cos(a), math.sin(a)) for _, _, a in st])
    tan = np.gradient(p, axis=0)
    tan /= np.linalg.norm(tan, axis=1)[:, None]
    radial -= tan * np.sum(radial * tan, axis=1)[:, None]
    radial /= np.linalg.norm(radial, axis=1)[:, None]
    return p, radial, np.cross(tan, radial)


def _mitre(p: np.ndarray, width: np.ndarray) -> np.ndarray:
    """Width scale that keeps the wire section constant through mitred corners."""
    seg = np.diff(p, axis=0)
    seg /= np.linalg.norm(seg, axis=1)[:, None]
    scale = np.ones(len(p))
    for i in range(1, len(p) - 1):
        scale[i] = 1.0 / max(0.8, math.sqrt((1 + float(np.dot(seg[i - 1], seg[i]))) / 2))
    return scale


def hairpin_mesh(layer: int, phi0: float, start: int, stop: int) -> MeshData:
    """Flat-shaded rectangular wire between two station indices (bare tips are meshed separately)."""
    p, n, w = _stations(layer, phi0)
    k = _mitre(p, w)
    a, b = WIRE_T / 2, WIRE_W / 2
    corners = [(-a, -b), (a, -b), (a, b), (-a, b)]
    ring = [np.array([p[i] + n[i] * u + w[i] * v * k[i] for u, v in corners]) for i in range(start, stop + 1)]
    verts, norms, faces = [], [], []
    for side in range(4):
        base = len(verts)
        for j, i in enumerate(range(start, stop + 1)):
            normal = (-w[i], n[i], w[i], -n[i])[side]
            for c in (side, (side + 1) % 4):
                verts.append(ring[j][c])
                norms.append(normal)
        for j in range(stop - start):
            q = base + 2 * j
            faces += [(q, q + 1, q + 3), (q, q + 3, q + 2)]
    for j, sign in ((0, -1.0), (stop - start, 1.0)):
        base, t = len(verts), p[min(start + j + 1, len(p) - 1)] - p[max(start + j - 1, 0)]
        for c in range(4):
            verts.append(ring[j][c])
            norms.append(t / np.linalg.norm(t) * sign)
        faces += [(base, base + 1, base + 2), (base, base + 2, base + 3)] if sign > 0 else [(base, base + 2, base + 1), (base, base + 3, base + 2)]
    v, m, f = np.array(verts), np.array(norms), np.array(faces)
    # Make the winding agree with the normals whatever the frame handedness
    face_n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    flip = np.sum(face_n * m[f[:, 0]], axis=1) < 0
    f[flip] = f[flip][:, [0, 2, 1]]
    return MeshData(v, m, f)


@lru_cache(maxsize=None)
def hairpin_solid(layer: int) -> Solid:
    """B-Rep hairpin (ruled rectangular sweep) in slot 0 for the STEP model."""
    p, n, w = _stations(layer, 0.0)
    k = _mitre(p, w)
    a, b = WIRE_T / 2, WIRE_W / 2
    wires = []
    for i in range(len(p)):
        pts = [Vector(*(p[i] + n[i] * u + w[i] * v * k[i])) for u, v in ((-a, -b), (a, -b), (a, b), (-a, b))]
        wires.append(Wire([Edge.make_line(pts[c], pts[(c + 1) % 4]) for c in range(4)]))
    solid = Solid.make_loft(wires, ruled=True)
    return solid if solid.volume > 0 else Solid(solid.wrapped.Reversed())


def _stack_mesh(meshes: list[MeshData]) -> MeshData:
    offset, v, n, f = 0, [], [], []
    for m in meshes:
        v.append(m.vertices)
        n.append(m.normals)
        f.append(m.faces + offset)
        offset += len(m.vertices)
    return MeshData(np.vstack(v), np.vstack(n), np.vstack(f))


def _in_cut(layer: int, slot: int) -> bool:
    """True when any part of a hairpin enters the quarter removed from the sectioned stator."""
    p, _, _ = _stations(layer, math.radians(SLOT_DEG * slot))
    return bool(np.any((p[:, 1] > CUT - 3.2) & (p[:, 2] > CUT - 3.2)))


def hairpin_nodes() -> list[NodeSpec]:
    """192 formed hairpins in four concentric pairs, laser-weld beads, star ring and phase leads."""
    pins = [(layer, slot) for layer in range(0, LAYERS, 2) for slot in range(SLOTS)]
    last = len(_frames(0, True, 0.0)) - 1

    def body(items: list[tuple[int, int]]) -> MeshData:
        return _stack_mesh([hairpin_mesh(la, math.radians(SLOT_DEG * s), 1, last - 1) for la, s in items])

    def tips(items: list[tuple[int, int]]) -> MeshData:
        return _stack_mesh([hairpin_mesh(la, math.radians(SLOT_DEG * s), a, a + 1) for la, s in items for a in (0, last - 1)])

    def beads(items: list[tuple[int, int]]) -> list:
        x = -STACK_HALF - 5.0 - 24.0
        r = lambda la: (layer_radius(la) + layer_radius(la + 1)) / 2  # noqa: E731
        proto = {la: Pos(x - 0.82, r(la), 0) * cx(1.95, -0.8, 0.8) for la in range(0, LAYERS, 2)}
        return [proto[la].moved(Rot(SLOT_DEG * (s - 3), 0, 0)) for la, s in items]

    kept = [pin for pin in pins if not _in_cut(*pin)]
    cut_pins = [pin for pin in pins if _in_cut(*pin)]
    quarter = box(-300, 300, CUT, 300, CUT, 300)
    stubs = []
    for la, s in cut_pins:
        rest = hairpin_solid(la).moved(Rot(SLOT_DEG * s, 0, 0)) - quarter
        stubs += [k for k in (rest.solids() if rest else []) if k.volume > 4.0]
    solids = [hairpin_solid(la).moved(Rot(SLOT_DEG * s, 0, 0)) for la, s in pins]
    leads = phase_leads()
    lead_cut = [k for s in leads for k in split_solids(s - quarter) if k.volume > 2.0]
    far = lambda items: [b for b in beads(items) if not (b.center().Y > CUT - 2 and b.center().Z > CUT - 2)]  # noqa: E731
    # Insulated wire and stripped tips are one solid in STEP, two finishes in the GLB
    full = NodeSpec("CopperHairpins", deflection_mm=0.15, parts=[
        MaterialPart("enamelCopper", solids, mesh=lambda: body(pins)), MaterialPart("brushedCopper", [], mesh=lambda: tips(pins)),
        MaterialPart("brushedCopper", beads(pins) + leads)])
    twin = NodeSpec("CopperHairpins_Section", deflection_mm=0.15, in_step=False,
                    section_rules=section_rules(((0, CUT, 0), Y), ((0, 0, CUT), Z)), parts=[
                        MaterialPart("enamelCopper", [], mesh=lambda: body(kept)), MaterialPart("brushedCopper", [], mesh=lambda: tips(kept)),
                        MaterialPart("brushedCopper", stubs, [FaceRule("brushedCopper", "plane", (0, CUT, 0), Y), FaceRule("brushedCopper", "plane", (0, 0, CUT), Z)]),
                        MaterialPart("brushedCopper", far(pins) + lead_cut)])
    twin.section_rules = []
    return [full, twin]


def phase_leads() -> list:
    """Neutral ring and three phase straps from the outer weld ring up into the inverter bay."""
    x = LEAD_X
    r = layer_radius(LAYERS - 1) + 2.6
    ring = cx(r + 5.0, x + 7.5, x + 10.0, r_in=r)
    parts = [ring - poly_x([(0, 0), (200, -75), (200, 75)], x, x + 20)]
    for i, z in enumerate(PHASE_Z):
        y0 = math.sqrt((r + 2.0) ** 2 - z * z)
        strap = box(x - 1.5, x + 1.5, y0 - 8.0, INVERTER_FLOOR + 22.0, z - 6.5, z + 6.5)
        foot = box(x - 1.5, x + 9.0, y0 - 8.0, y0 - 5.0, z - 6.5, z + 6.5)
        parts.append(fuse([strap, foot]))
    return parts


# --------------------------------------------------------------------------- rotor
def _pocket(p0: V2, p1: V2, w: float, mag: float) -> tuple[Part, Part]:
    """Magnet pocket with rounded flux barriers from p0 to p1 (y, z) and the magnet centred inside."""
    d = math.dist(p0, p1)
    ang = math.degrees(math.atan2(p1[1] - p0[1], p1[0] - p0[0]))
    mid = ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
    h = ROTOR_SEG / 2
    at = Pos(0, *mid) * Rot(ang, 0, 0)
    cavity = fuse([box(-h - 1, h + 1, -d / 2, d / 2, -w / 2, w / 2), cx(w / 2, -h - 1, h + 1, -d / 2), cx(w / 2, -h - 1, h + 1, d / 2)])
    magnet = box(-h + 0.2, h - 0.2, -mag / 2, mag / 2, -w / 2 + 0.12, w / 2 - 0.12)
    return at * cavity, at * magnet


def rotor_nodes() -> list[NodeSpec]:
    """Hollow splined shaft, three skewed lamination packs with double-V magnets, bearings and resolver wheel."""
    pockets, magnets = [], []
    for sign in (-1, 1):
        for p0, p1, w, m in (((49.5, 3.2), (71.0, 21.6), 5.6, 21.0), ((61.5, 2.6), (73.4, 13.6), 4.6, 10.5)):
            c, g = _pocket((p0[0], sign * p0[1]), (p1[0], sign * p1[1]), w, m)
            pockets.append(c)
            magnets.append(g)
    h = ROTOR_SEG / 2
    disc = cx(ROTOR_R, -h, h, r_in=30.0)
    tools = [Rot(45.0 * i, 0, 0) * t for i in range(8) for t in pockets]
    tools += [Rot(45.0 * i + 22.5, 0, 0) * poly_x([(35.0, -6.5), (35.0, 6.5), (44.5, 9.5), (47.0, 0.0), (44.5, -9.5)], -h - 1, h + 1, 2.0) for i in range(8)]
    tools += [Rot(45.0 * i + 22.5, 0, 0) * cx(2.6, -h - 1, h + 1, ROTOR_R + 1.6) for i in range(8)]
    lam = cut(disc, tools)
    packs, mags = [], []
    for k in (-1, 0, 1):
        turn = Pos(k * (ROTOR_SEG + 0.6), 0, 0) * Rot(k * SKEW_DEG, 0, 0)
        packs.append(lam.moved(turn))
        mags += [m.moved(turn * Rot(45.0 * i, 0, 0)) for i in range(8) for m in magnets]
    end = 1.5 * ROTOR_SEG + 0.9
    shaft = fuse([
        cx(29.95, -end - 10.0, end + 10.0), cx(24.0, -166.0, 160.0), cx(21.0, -195.0, 182.0), cx(33.0, -end - 14.0, -end - 10.0),
        cx(19.0, -242.0, -194.0),
    ])
    bore = [cx(15.0, -196.0, 190.0), cx(12.4, -243.0, -195.0)]
    female = Rot(8.0, 0, 0) * spline(22, 10.1, 11.9, -243.0, -224.0)
    shaft = cut(shaft, bore + [female, cx(3.0, -20.0, 20.0, 27.0, 0.0)])
    plates = [cut(cx(48.0, *sorted((s * end, s * (end + 7.0))), r_in=30.0),
                  [cx(2.6, *sorted((s * (end + 2.0), s * (end + 9.0))), p[1], p[2]) for p in ring_points(16, 43.0, 0, 0.1)]) for s in (-1, 1)]
    resolver = []
    for i in range(4):
        resolver.append(Rot(90.0 * i, 0, 0) * loft_circles([((143.0, 7.5, 0), X, 27.5), ((153.0, 7.5, 0), X, 27.5)]))
    wheel = fuse(resolver + [cx(31.0, 143.0, 153.0)]) - cx(21.02, 140.0, 160.0)
    nut = cx(27.0, 153.2, 160.0, r_in=21.02) - fuse([Rot(90.0 * i, 0, 0) * box(150, 162, 24.5, 30, -2.5, 2.5) for i in range(4)])
    return [
        NodeSpec("Rotor", deflection_mm=0.12, angular_deflection_rad=0.18, parts=[
            MaterialPart("siliconSteel", packs),
            MaterialPart("groundSteel", [shaft - cx(60, 142.9, 160.1, r_in=21.0)]),
            MaterialPart("machinedAluminum", plates),
            MaterialPart("siliconSteel", [wheel]), MaterialPart("blackOxide", [nut]),
            *ball_bearing(-178.5, 21.02, 40.0, 16.0, 0.0, 9), *ball_bearing(172.0, 21.02, 40.0, 16.0, 0.0, 9),
        ]),
        NodeSpec("RotorMagnets", parent_name="Rotor", deflection_mm=0.2, parts=[MaterialPart("brightMagnet", mags)]),
        resolver_stator(),
    ]


def resolver_stator() -> NodeSpec:
    """Variable-reluctance resolver: 14 wound teeth around the four-lobe wheel."""
    x0, x1 = 143.5, 152.5
    ring = cx(56.0, x0, x1, r_in=49.0)
    n = 14
    teeth = [Rot(360.0 / n * i, 0, 0) * fuse([box(x0, x1, 38.6, 50.0, -2.2, 2.2), box(x0, x1, 37.0, 39.2, -5.0, 5.0)]) for i in range(n)]
    coil = box(x0 - 1.8, x1 + 1.8, 40.0, 47.8, -4.4, 4.4) - box(x0 - 0.05, x1 + 0.05, 38.0, 50.0, -2.25, 2.25)
    coils = [coil.moved(Rot(360.0 / n * i, 0, 0)) for i in range(n)]
    ears = [Rot(120.0 * i, 0, 0) * box(x0, x1, 54.0, 63.0, -7.0, 7.0) for i in range(3)]
    return NodeSpec("ResolverStator", parent_name="EvMotor", deflection_mm=0.12, angular_deflection_rad=0.22, parts=[
        MaterialPart("siliconSteel", [fuse([ring] + teeth + ears)]), MaterialPart("enamelCopper", coils),
        MaterialPart("blackOxide", bolts([(x1, 59.0 * math.cos(a), 59.0 * math.sin(a)) for a in (0.0, 2 * math.pi / 3, 4 * math.pi / 3)], X, 5, "socket"))])
