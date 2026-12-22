"""Gearbox internals: splined shafts, meshing helical gears, synchronizers, forks, rails and rolling bearings."""
from __future__ import annotations

from build123d import Axis, Plane, Polygon, Pos, Rot, Sphere, extrude

from export_utils import FaceRule, MaterialPart, NodeSpec
from gear_params import *  # noqa: F401,F403


# --------------------------------------------------------------------------- shared elements
def ball_bearing(x: float, r_in: float, r_out: float, width: float, y: float = 0.0, balls: int = 9) -> list[MaterialPart]:
    """Deep-groove ball bearing: grooved races, balls and a riveted steel cage."""
    mid, ball = (r_in + r_out) / 2, (r_out - r_in) * 0.29
    races = [cx(r_in + (r_out - r_in) * 0.27, x - width / 2, x + width / 2, y, r_in=r_in),
             cx(r_out, x - width / 2, x + width / 2, y, r_in=r_out - (r_out - r_in) * 0.27)]
    from build123d import Torus

    groove = Pos(x, y, 0) * Rot(0, 90, 0) * Torus(mid, ball * 1.02)
    races = [r - groove for r in races]
    spheres = [Pos(*p) * Sphere(ball) for p in ring_points(balls, mid, x, 0.2, y)]
    cage = cx(mid + 1.1, x - ball * 0.8, x + ball * 0.8, y, r_in=mid - 1.1) - fuse(
        [Pos(*p) * Sphere(ball + 0.06) for p in ring_points(balls, mid, x, 0.2, y)])
    return [MaterialPart("groundSteel", races), MaterialPart("mirrorSteel", spheres), MaterialPart("warmBrass", [s for s in split_solids(cage) if s.volume > 1.0 and s.is_valid])]


def spline(teeth: int, r_root: float, r_tip: float, x0: float, x1: float, frac: float = 0.5, y: float = 0.0) -> Part:
    """External splined cylinder with slightly tapered flanks."""
    pts = []
    pitch = 2 * math.pi / teeth
    for i in range(teeth):
        c = i * pitch
        for r, a in ((r_root, -frac * 0.56), (r_tip, -frac * 0.42), (r_tip, frac * 0.42), (r_root, frac * 0.56)):
            pts.append((r * math.cos(c + a * pitch), r * math.sin(c + a * pitch)))
    return Pos(0, y, 0) * extrude(Plane.YZ.offset(x0) * Polygon(*pts, align=None), amount=x1 - x0)


def machined_gear(teeth: int, module: float, helix: float, phase: float, x: float, bore: float, web: bool, width: float = GEAR_W) -> Part:
    """Helical gear with tip-chamfered teeth, a recessed web and lightening holes."""
    r_tip, r_root = module * (teeth / 2 + 1.0), module * (teeth / 2 - 1.25)
    gear = helical_gear(teeth, module, width, helix, phase, x_mid=x)
    h = width / 2
    chamfer = revolve_x([(x - h - 1, 0), (x - h - 1, r_tip - 2.6), (x - h + 1.6, r_tip + 0.6), (x + h - 1.6, r_tip + 0.6),
                         (x + h + 1, r_tip - 2.6), (x + h + 1, 0)])
    gear = gear & chamfer
    cuts = [cx(bore, x - h - 1, x + h + 1)]
    lo, hi = bore + 17.0, r_root - 6.5
    if web and hi - lo > 6.0:
        for s in (-1, 1):
            a, b = sorted((x + s * (h - 4.5), x + s * (h + 1)))
            cuts.append(cx(hi, a, b, r_in=lo))
        if hi - lo > 13.0:
            hole = min(7.5, (hi - lo) * 0.36)
            cuts += [cx(hole, x - h - 1, x + h + 1, p[1], p[2]) for p in ring_points(6, (hi + lo) / 2, x, phase)]
    return cut(gear, cuts)


def gear_rules(x: float, width: float = GEAR_W) -> list[FaceRule]:
    """Ground side faces of a gear body."""
    return [FaceRule("groundSteel", "plane", (x + s * width / 2, 0, 0), X) for s in (-1, 1)]


# --------------------------------------------------------------------------- shafts
def shaft_nodes() -> list[NodeSpec]:
    """Input shaft with pinion, countershaft cluster and mainshaft with free-running synchronized gears."""
    m_in = module_of(*PRIMARY)
    pinion = machined_gear(PRIMARY[0], m_in, -HELIX_DEG, math.pi, X_INPUT_MESH, 10.0, False)
    shaft = fuse([
        cx(8.0, 303.0, 318.0), taper((299.0, 0, 0), (303.0, 0, 0), 11.5, 8.0), cx(13.0, 290.0, 299.0),
        cx(13.4, 246.0, 292.0), cx(17.0, 222.0, 246.5), cx(19.2, 190.0, 222.2),
    ])
    shaft = fuse([shaft, spline(22, 13.2, 15.4, 268.0, 293.0)])
    pocket = cx(12.5, 160.0, 186.0)  # needle-bearing pocket for the mainshaft pilot
    snap = cx(22.0, 222.4, 224.2, r_in=17.1)
    nodes = [NodeSpec("InputShaft", deflection_mm=0.15, angular_deflection_rad=0.22, parts=[
        MaterialPart("carburizedGear", [pinion - pocket], gear_rules(X_INPUT_MESH)),
        MaterialPart("groundSteel", [shaft - pocket]),
        MaterialPart("blackOxide", [snap]),
        *ball_bearing(X_FRONT_BEARING, 19.25, 38.0, 15.0),
    ])]

    y = -CENTER_DIST
    at = Pos(0, y, 0)
    driven = machined_gear(PRIMARY[1], m_in, HELIX_DEG, math.pi / PRIMARY[1], X_INPUT_MESH, 16.0, True)
    core = fuse([cx(15.9, -154.0, 206.2), cx(14.0, -170.0, 222.0)]
                + [spline(24, 15.8, 17.4, a, b) for a, b in ((148.0, 168.0), (80.0, 124.0), (46.0, 56.0), (-22.0, 22.0), (-56.0, -46.0), (-124.0, -80.0))])
    nodes.append(NodeSpec("CounterShaft", pivot_mm=(0.0, y, 0.0), deflection_mm=0.15, angular_deflection_rad=0.22, parts=[
        MaterialPart("groundSteel", [at * core]),
        MaterialPart("carburizedGear", [at * driven], gear_rules(X_INPUT_MESH)),
        MaterialPart("blackOxide", [at * cx(19.0, 222.0, 223.6, r_in=9.0)]),
        *ball_bearing(X_FRONT_BEARING, 14.05, 33.0, 15.0, y, 8),
        *ball_bearing(X_REAR_BEARING, 14.05, 33.0, 15.0, y, 8),
    ]))
    for spec in GEAR_SPECS:
        zm, zc = spec["zMain"], spec["zCounter"]
        gear = machined_gear(zc, module_of(zm, zc), HELIX_DEG, math.pi / zc, spec["x"], 16.0, True)
        nodes.append(NodeSpec(f"CounterGear_{spec['gear']}", pivot_mm=(0.0, y, 0.0), parent_name="CounterShaft",
                              deflection_mm=0.15, angular_deflection_rad=0.22,
                              parts=[MaterialPart("carburizedGear", [at * gear], gear_rules(spec["x"]))]))

    main = [cx(17.8, -262.0, 158.0), cx(9.0, 157.0, 176.0)]
    hubs = []
    for sx in SYNCHRO_X.values():
        hub = spline(36, 32.8, 35.0, sx - 8.5, sx + 8.5)
        recess = [cx(32.0, *sorted((sx + s * 5.6, sx + s * 9)), r_in=22.0) for s in (-1, 1)]
        keyways = [Rot(120.0 * i + 5.0, 0, 0) * box(sx - 9, sx + 9, 29.5, 36, -4.0, 4.0) for i in range(3)]
        hubs.append(cut(hub, recess + keyways + [cx(17.8, sx - 10, sx + 10)]))
    keys = [Rot(120.0 * i + 5.0, 0, 0) * box(sx - 7.5, sx + 7.5, 30.0, 32.7, -3.6, 3.6) for sx in SYNCHRO_X.values() for i in range(3)]
    flange = cut(fuse([cx(26.0, -263.0, -250.0, r_in=17.8), cx(38.0, -272.0, -263.0, r_in=10.0)]),
                 [cx(4.2, -280, -260, p[1], p[2]) for p in ring_points(4, 29.0, 0)])
    needles = [cx(1.6, 161.0, 174.0, p[1], p[2]) for p in ring_points(14, 10.72, 0)]
    nodes.append(NodeSpec("OutputShaft", deflection_mm=0.15, angular_deflection_rad=0.22, parts=[
        MaterialPart("groundSteel", [fuse(main)] + hubs),
        MaterialPart("springSteel", keys),
        MaterialPart("forgedSteel", [flange], [FaceRule("groundSteel", "plane", (-272.0, 0, 0), X)]),
        MaterialPart("mirrorSteel", needles),
        MaterialPart("blackOxide", [cx(16.0, -276.5, -272.0, r_in=8.0)]),
        *ball_bearing(X_REAR_BEARING, 17.85, 40.0, 16.0),
        *ball_bearing(-238.0, 17.85, 34.0, 12.0),
    ]))
    for spec in GEAR_SPECS:
        zm, zc, x = spec["zMain"], spec["zCounter"], spec["x"]
        side = -1.0 if spec["gear"] % 2 else 1.0  # synchro side of the gear
        gear = machined_gear(zm, module_of(zm, zc), -HELIX_DEG, math.pi, x, 18.2, True)
        f = x + side * GEAR_W / 2

        def span(a: float, b: float) -> tuple[float, float]:
            return tuple(sorted((f + side * a, f + side * b)))  # type: ignore[return-value]

        dog = spline(36, 32.8, 35.0, *span(6.6, 9.8), frac=0.46)
        dog = dog & revolve_x([(f + side * 5, 0), (f + side * 5, 36), (f + side * 7.6, 36), (f + side * 10.0, 32.4), (f + side * 10.0, 0)])
        cone = taper((f + side * 9.6, 0, 0), (f + side * 17.0, 0, 0), 28.4, 26.9)
        clutch = cut(fuse([cx(31.0, *span(0.0, 6.8)), dog, cone]), [cx(18.2, x - 40, x + 40), cx(22.4, *span(15.2, 20.0))])
        nodes.append(NodeSpec(f"MainGear_{spec['gear']}", parent_name="OutputShaft", deflection_mm=0.15,
                              angular_deflection_rad=0.22, parts=[
                                  MaterialPart("carburizedGear", [gear], gear_rules(x)), MaterialPart("groundSteel", [clutch])]))
    return nodes


# --------------------------------------------------------------------------- synchronizers and selectors
def synchro_nodes() -> list[NodeSpec]:
    """Brass blocker rings, sliding sleeves, shift forks and the detented selector rails."""
    nodes = []
    for tag, sx in SYNCHRO_X.items():
        rings = []
        for s in (-1.0, 1.0):
            a, b = sorted((sx + s * 6.4, sx + s * 13.4))
            c, d = sorted((sx + s * 10.4, sx + s * 13.4))
            ring = fuse([cx(31.4, a, b), spline(36, 32.6, 35.0, c, d, frac=0.44)])
            bore = taper((sx + s * 5.8, 0, 0), (sx + s * 14.6, 0, 0), 26.75, 28.55)
            slots = [Rot(120.0 * i + 5.0, 0, 0) * box(a - 1, b + 1, 29.4, 36, -4.4, 4.4) for i in range(3)]
            rings.append(cut(ring, [bore] + slots))
        nodes.append(NodeSpec(f"BlockerRings_{tag}", parent_name="OutputShaft", deflection_mm=0.12,
                              angular_deflection_rad=0.22, parts=[MaterialPart("warmBrass", rings)]))

        outer = revolve_x([(sx - 9.5, 34), (sx - 9.5, 46.5), (sx - 8.0, 48), (sx - 4.2, 48), (sx - 4.2, 41.5), (sx + 4.2, 41.5),
                           (sx + 4.2, 48), (sx + 8.0, 48), (sx + 9.5, 46.5), (sx + 9.5, 34)])
        # Internal splines = external spline negative with 0.15 mm flank clearance
        sleeve = outer - spline(36, 33.0, 35.25, sx - 12, sx + 12, frac=0.56)
        nodes.append(NodeSpec(f"Synchro_{tag}", parent_name="OutputShaft", deflection_mm=0.12, angular_deflection_rad=0.2,
                              parts=[MaterialPart("groundSteel", [sleeve])]))

        rz = RAIL_Z[tag]
        arch = cx(53.5, sx - 3.6, sx + 3.6, r_in=42.2) - box(sx - 9, sx + 9, -60, -14, -60, 60)
        web = poly_x([(42.5, -30.0), (42.5, 30.0), (74.0, rz * 0.45 + 13.0), (104.0, rz + 8.5), (112.0, rz + 8.0),
                      (112.0, rz - 8.0), (104.0, rz - 8.5), (74.0, rz * 0.45 - 13.0)], sx - 3.6, sx + 3.6, 3.0)
        web = web - cx(48.0, sx - 9, sx + 9)
        stiff = [cx(56.5, sx - 5.6, sx + 5.6, r_in=49.6) - box(sx - 9, sx + 9, -60, 6, -60, 60)]
        boss = cx(10.5, sx - 13.0, sx + 13.0, RAIL_Y, rz)
        fork = fuse([arch, web, boss] + stiff) - cx(6.1, sx - 20, sx + 20, RAIL_Y, rz)
        fork = cut(fork, [cx(9.0, sx - 9, sx + 9, 74.0, rz * 0.45)])
        pads = [box(sx - 4.0, sx + 4.0, -13.0, 6.0, *sorted((s * 41.8, s * 49.0))) - cx(41.7, sx - 9, sx + 9) for s in (-1, 1)]
        fork = cut(fork, pads)
        nodes.append(NodeSpec(f"ShiftFork_{tag}", deflection_mm=0.15, angular_deflection_rad=0.22, parts=[
            MaterialPart("dieCastAluminum", [fork], [FaceRule("machinedAluminum", "plane", (sx + s * 13.0, 0, 0), X) for s in (-1, 1)]),
            MaterialPart("bronzeGuide", pads),
            MaterialPart("blackOxide", [rod((sx + 8.5, RAIL_Y + 9.0, rz), (sx + 8.5, RAIL_Y + 13.5, rz), 2.6)]),
        ]))

    rails = []
    for tag, rz in RAIL_Z.items():
        rail = cx(5.98, -156.0, 208.0, RAIL_Y, rz)
        detents = [Pos(-134.0 + d, RAIL_Y + 6.4, rz) * Sphere(2.6) for d in (-SYNCHRO_SLIDE, 0.0, SYNCHRO_SLIDE)]
        rails.append(cut(rail, detents))
    # Gate lugs clamped on each rail around the selector finger
    lugs = []
    for i, (tag, rz) in enumerate(RAIL_Z.items()):
        lug = fuse([cx(10.0, 40.0, 62.0, RAIL_Y, rz), box(41.0, 61.0, RAIL_Y, 137.0, rz - 8.5, rz + 8.5)])
        lugs.append(cut(lug, [cx(6.0, 30, 70, RAIL_Y, rz), box(46.5, 55.5, 128.0, 140.0, rz - 10, rz + 10)]))
    finger = fuse([rod((51.0, 131.0, 0), (51.0, 155.0, 0), 4.2)])
    nodes.append(NodeSpec("SelectorRails", deflection_mm=0.12, angular_deflection_rad=0.22, parts=[
        MaterialPart("groundSteel", rails + [finger]), MaterialPart("forgedSteel", lugs)]))
    return nodes
