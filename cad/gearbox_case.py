"""Die-cast gearbox case: lofted bellhousing, ribbed main case, tail housing, shift tower and actuator."""
from __future__ import annotations

from build123d import Plane, Pos, Rot

from export_utils import FaceRule, MaterialPart, NodeSpec, section_rules
from gear_params import *  # noqa: F401,F403

R_TOP, R_BOT = 100.0, 93.0  # cavity radii around the mainshaft and countershaft
WALL = 7.0
LOW = (-CENTER_DIST, 0.0)


def hull_face(r_top: float, r_bot: float, x: float):
    """Egg-shaped case section around both shafts in the plane x = const."""
    return round_station(r_top, r_bot, x, 0.0)


def hull(grow: float, x0: float, x1: float) -> Part:
    """Prism of the case section offset outward from the gear cavity."""
    from build123d import extrude

    return extrude(hull_face(R_TOP + grow, R_BOT + grow, x0), amount=x1 - x0)


def hull_ring_points(grow: float, x: float, count: int) -> list[tuple]:
    """Points spaced evenly around the offset case section (joint bolts)."""
    wire = hull_face(R_TOP + grow, R_BOT + grow, x).faces()[0].outer_wire()
    return [tuple(wire.position_at((i + 0.5) / count)) for i in range(count)]


def hull_face(r_top: float, r_bot: float, x: float):
    """Egg-shaped case section around both shafts in the plane x = const."""
    from build123d import CenterArc, Line, make_face

    ny = (r_bot - r_top) / CENTER_DIST
    nz = math.sqrt(1 - ny * ny)
    a = math.degrees(math.atan2(nz, ny))
    top, bot = (r_top * ny, r_top * nz), (-CENTER_DIST + r_bot * ny, r_bot * nz)
    edges = [CenterArc((0, 0), r_top, -a, 2 * a), Line(top, bot), CenterArc(LOW, r_bot, a, 360 - 2 * a),
             Line((bot[0], -bot[1]), (top[0], -top[1]))]
    return Plane.YZ.offset(x) * make_face([e for part in edges for e in part.edges()])


def hull(grow: float, x0: float, x1: float) -> Part:
    """Prism of the case section offset outward from the gear cavity."""
    from build123d import extrude

    return extrude(hull_face(R_TOP + grow, R_BOT + grow, x0), amount=x1 - x0)


def hull_ring_points(grow: float, x: float, count: int) -> list[tuple]:
    """Points spaced evenly around the offset case section (joint bolts)."""
    wire = hull_face(R_TOP + grow, R_BOT + grow, x).faces()[0].outer_wire()
    return [tuple(wire.position_at((i + 0.5) / count)) for i in range(count)]


def round_station(r_top: float, r_bot: float, x: float, blend: float):
    """Section that morphs from the case hull (blend 0) toward one circle about the mainshaft (blend 1)."""
    from build123d import CenterArc, Line, make_face

    y = -CENTER_DIST * (1 - min(blend, 0.97))
    r_bot = max(r_top + 0.7 * y, min(r_top - 0.7 * y, r_bot))
    ny = (r_bot - r_top) / -y
    nz = math.sqrt(1 - ny * ny)
    a = math.degrees(math.atan2(nz, ny))
    top, bot = (r_top * ny, r_top * nz), (y + r_bot * ny, r_bot * nz)
    edges = [CenterArc((0, 0), r_top, -a, 2 * a), Line(top, bot), CenterArc((y, 0), r_bot, a, 360 - 2 * a),
             Line((bot[0], -bot[1]), (top[0], -top[1]))]
    return Plane.YZ.offset(x) * make_face([e for p in edges for e in p.edges()])


def bell_shell(inset: float) -> Part:
    """Clutch-bell volume: a cone about the input shaft merged with an oblique cone from the countershaft bearing."""
    x0, x1 = (222.0, 331.0) if inset else (204.0, 318.0)
    u = (x0 - 204.0) / 86.0
    main = revolve_x([(x0, 0), (x0, 122 - inset), (284, 200 - inset), (x1, 200 - inset), (x1, 0)])
    low = loft_circles([((x0, -128 + 117 * u, 0), X, 100 + 87 * u - inset), ((290, -11, 0), X, 187 - inset)], ruled=True)
    return fuse([main, low])


def tail_shell(inset: float) -> Part:
    """Tail volume: mainshaft cone merged with an oblique cone fading out the countershaft bulge."""
    x0, x1 = (-171.0, -228.0) if inset else (-184.0, -262.0)
    main = revolve_x([(x0, 0), (x0, 101 - inset), (-184, 100 - inset), (-228, 46 - inset), (x1, 44 - inset), (x1, 0)])
    low = loft_circles([((x0, -128, 0), X, 96 - inset), ((-230, -14, 0), X, 31 - inset * 0.8)], ruled=True)
    return fuse([main, low])


def bellhousing() -> tuple[Part, list, list[FaceRule]]:
    """Clutch housing: engine flange, tapering shell, internal webs, starter pocket and clutch-line window."""
    outer, inner = bell_shell(0.0), bell_shell(7.5)
    flange = cx(209.0, 316.0, BELL_X)
    pads = [cx(14.0, 306.0, BELL_X, p[1], p[2]) for p in ring_points(BELL_BOLTS, BELL_BOLT_R, 0)]
    joint = hull(18.0, 204.0, 216.0)
    ribs = []
    for i in range(12):
        a = 30.0 * i + 15.0
        ribs.append(Rot(a, 0, 0) * poly_z([(216, 120), (216, 143), (262, 187), (288, 208), (316, 208), (316, 192), (284, 192)], -2.6, 2.6))
    starter = cx(30.0, 296.0, BELL_X, 0.0, 193.0)
    slave = [box(238.0, 274.0, -20.0, 20.0, -196.0, -120.0)]
    body = fuse([outer, flange, joint, starter] + pads + ribs + slave)
    cuts = [inner, cx(40.0, 200.0, 232.0), cx(34.0, 200.0, 232.0, *LOW)]
    cuts += [cx(23.0, 290.0, 330.0, 0.0, 195.0)]
    cuts += [cx(4.7, 300.0, 330.0, p[1], p[2]) for p in ring_points(BELL_BOLTS, BELL_BOLT_R, 0)]
    cuts += [box(247.0, 265.0, -11.0, 11.0, -200.0, -100.0)]
    # Front bearing carrier wall is added back inside the cavity below
    wall = hull(1.0, 204.0, 222.0)
    bores = [cx(38.0, 200.0, 230.0), cx(33.0, 200.0, 230.0, *LOW)] + [cx(6.05, 200.0, 210.0, RAIL_Y, rz) for rz in RAIL_Z.values()]
    body = cut(fuse([cut(body, cuts), wall]), bores)
    hardware = bolts([(306.0, p[1], p[2]) for p in ring_points(BELL_BOLTS, BELL_BOLT_R, 0)], (-1, 0, 0), 9)
    rules = [FaceRule("machinedAluminum", "plane", (BELL_X, 0, 0), X), FaceRule("machinedAluminum", "plane", (204.0, 0, 0), X)]
    return body, hardware, rules


def main_case() -> tuple[Part, list, list[FaceRule]]:
    """Gear case with cast rib grid, shift-rail tower, drain and fill bosses and a gearbox mount pad."""
    x0, x1 = -172.0, 204.0
    shell = hull(WALL, x0, x1)
    tower = poly_x([(60, -56), (60, 56), (143, 56), (149, 50), (149, -50), (143, -56)], -170.0, 204.0, 4.0)
    grid = [hull(WALL + 6.0, a - 2.4, a + 2.4) for a in (-120.0, -68.0, -16.0, 36.0, 88.0, 140.0)]
    band = hull(WALL + 6.0, x0, x1)
    webs = [box(x0, x1, y - 2.2, y + 2.2, -130, 130) for y in (-172.0, -110.0, -46.0, 14.0)]
    for i, xc in enumerate((-94.0, -42.0, 10.0, 62.0, 114.0)):
        tilt = 38.0 if i % 2 else -38.0
        webs.append(Pos(xc, -78.0, 0) * Rot(0, 0, tilt) * box(-1.8, 1.8, -48.0, 48.0, -130, 130))
    lattice = fuse(webs) & band
    flanges = [hull(18.0, x1 - 11.0, x1), hull(18.0, x0, x0 + 11.0)]
    mount = [box(-60.0, 40.0, -243.0, -200.0, -44.0, 44.0)]
    bosses = [rod((-96.0, -128.0, 90.0), (-96.0, -128.0, 114.0), 15.0), rod((-128.0, -236.0, 24.0), (-128.0, -200.0, 24.0), 15.0),
              rod((112.0, 40.0, -90.0), (112.0, 40.0, -119.0), 13.0)]
    body = fuse([shell, tower, lattice] + grid + flanges + mount + bosses)
    cavity = [hull(0.0, x0 + 20.0, x1 + 1.0), poly_x([(40, -48), (40, 48), (150, 48), (150, -48)], -152.0, 146.0, 3.0)]
    cavity += [box(146.0, 190.0, 40.0, 104.0, -48.0, 48.0)]
    bores = [cx(40.0, -180.0, -150.0), cx(33.0, -180.0, -150.0, *LOW)]
    bores += [cx(6.05, -158.0, 206.0, RAIL_Y, rz) for rz in RAIL_Z.values()]
    bores += [rod((a, -244.0, s * 32.0), (a, -230.0, s * 32.0), 4.2) for a in (-48.0, 28.0) for s in (-1, 1)]
    body = cut(body, cavity + bores)
    hardware = bolts([(a, -128.0, 114.0) for a in (-96.0,)], Z, 14, "hexflange")
    hardware += bolts([(-128.0, -236.0, 24.0)], (0, -1, 0), 14, "hexflange")
    rules = [FaceRule("machinedAluminum", "plane", (0, 149.0, 0), Y), FaceRule("machinedAluminum", "plane", (x1, 0, 0), X),
             FaceRule("machinedAluminum", "plane", (x0, 0, 0), X), FaceRule("machinedAluminum", "plane", (0, -243.0, 0), Y),
             FaceRule("machinedAluminum", "plane", (0, 0, 114.0), Z), FaceRule("machinedAluminum", "plane", (0, -236.0, 0), Y)]
    return body, hardware, rules


def tail_housing() -> tuple[Part, list, list[FaceRule]]:
    """Extension housing with output bearing seat, lip-seal bore, speed-sensor boss and stiffening ribs."""
    flange = hull(18.0, -184.0, -172.0)
    outer, inner = tail_shell(0.0), tail_shell(6.5)
    ribs = [Rot(a, 0, 0) * poly_z([(-184, 60), (-184, 116), (-236, 48), (-250, 47), (-250, 30)], -2.4, 2.4) for a in (0.0, 45.0, 90.0, 270.0, 315.0)]
    ribs.append(poly_z([(-184, -218), (-184, -60), (-250, -30), (-250, -47), (-228, -60)], -2.4, 2.4))
    sensor = rod((-222.0, 20.0, 30.0), (-222.0, 44.0, 66.0), 11.0)
    body = fuse([flange, outer, sensor] + ribs)
    rail_caps = [cx(6.05, -190.0, -150.0, RAIL_Y, rz) for rz in RAIL_Z.values()]
    body = cut(body, [inner, cx(34.0, -245.0, -220.0), cx(27.5, -264.0, -240.0), cx(34.0, -262.5, -253.0)] + rail_caps)
    seats = hull_ring_points(12.0, -184.0, 14)
    hardware = bolts(seats, (-1, 0, 0), 7)
    return body, hardware, [FaceRule("machinedAluminum", "plane", (-172.0, 0, 0), X), FaceRule("machinedAluminum", "plane", (-262.0, 0, 0), X)]


def concentric_slave() -> list[MaterialPart]:
    """Hydraulic release bearing around the input shaft with its bleed line through the bell window."""
    body = cx(33.0, 222.2, 240.0, r_in=20.4) - cx(23.5, 220.0, 225.0)
    ears = [box(222.2, 228.0, -7, 7, *sorted((s * 28.0, s * 46.0))) for s in (-1, 1)]
    bearing = [cx(43.0, 246.0, 257.0, r_in=26.0), cx(32.0, 240.0, 246.0, r_in=20.6)]
    line = bent_tube([(231.0, 0.0, -32.0), (231.0, 0.0, -84.0), (256.0, 0.0, -120.0), (256.0, 0.0, -210.0)], 12.0, 3.2)
    return [MaterialPart("machinedAluminum", [fuse([body] + ears)]), MaterialPart("groundSteel", bearing),
            MaterialPart("blackOxide", [line] + bolts([(228.0, 0.0, s * 39.0) for s in (-1, 1)], X, 6, "socket"))]


def _sections(name: str, parts: list[MaterialPart], cut_away: list[MaterialPart]) -> list[NodeSpec]:
    """Full node plus its half-section twin (z > CUT_Z removed); loose hardware is kept only behind the plane."""
    half = box(-400.0, 400.0, -300.0, 300.0, CUT_Z, 300.0)
    twin = []
    for part in parts:
        solids = [s for shape in part.shapes for s in split_solids(shape - half)]
        twin.append(MaterialPart(part.role, [s for s in solids if s.volume > 2.0], part.face_rules))
    for part in cut_away:
        kept = [s for s in part.shapes if s.bounding_box().max.Z < CUT_Z + 0.01]
        if kept:
            twin.append(MaterialPart(part.role, kept))
    full = NodeSpec(name, deflection_mm=0.3, angular_deflection_rad=0.24, parts=parts + cut_away)
    return [full, NodeSpec(f"{name}_Section", deflection_mm=0.3, angular_deflection_rad=0.24, parts=twin,
                           section_rules=section_rules(((0, 0, CUT_Z), Z)), in_step=False)]


def case_nodes() -> list[NodeSpec]:
    """Three-piece gearbox case with its hardware, plus the sectioned twin."""
    bell, bell_bolts, bell_rules = bellhousing()
    case, case_bolts, case_rules = main_case()
    tail, tail_bolts, tail_rules = tail_housing()
    joint = bolts(hull_ring_points(12.0, 193.0, 14), (-1, 0, 0), 7)
    cover = poly_y([(-160, -52), (194, -52), (194, 52), (-160, 52)], 149.4, 155.4, 8.0) - rod((51, 140, 0), (51, 170, 0), 8.0)
    gasket = poly_y([(-160, -52), (194, -52), (194, 52), (-160, 52)], 149.0, 149.4, 8.0) - rod((51, 140, 0), (51, 170, 0), 8.0)
    cover_bolts = bolts([(a, 155.4, s * 44.0) for a in (-150.0, -82.0, -14.0, 54.0, 122.0, 184.0) for s in (-1, 1)], Y, 6)
    seal = [cx(34.0, -261.5, -254.0, r_in=26.2)]
    castings = [MaterialPart("dieCastAluminum", [bell], bell_rules), MaterialPart("dieCastAluminum", [case], case_rules),
                MaterialPart("dieCastAluminum", [tail], tail_rules), MaterialPart("machinedAluminum", [cover]),
                MaterialPart("mlsGasket", [gasket])]
    hardware = [MaterialPart("zincPlated", bell_bolts + case_bolts + tail_bolts + joint + cover_bolts),
                MaterialPart("matteCarbonRubber", seal + [rod((-222.0, 44.2, 66.3), (-222.0, 52.0, 78.0), 8.0)]),
                MaterialPart("glassNylon", [rod((112.0, 40.0, -119.0), (112.0, 40.0, -139.0), 8.5)])]
    nodes = _sections("GearboxHousing", castings, hardware)
    nodes[0].parts += concentric_slave()
    nodes[1].parts += concentric_slave()
    return nodes


def actuator_nodes() -> list[NodeSpec]:
    """Electro-hydraulic shift unit: manifold, four solenoid valves, accumulator, pump motor and harness plug."""
    y = 155.6
    block = poly_y([(-20, -34), (122, -34), (122, 34), (-20, 34)], y, y + 26.0, 5.0)
    block = cut(block, [rod((a, y + 12, -40), (a, y + 12, 40), 4.0) for a in (-10.0, 112.0)])
    coils, cores = [], []
    for i in range(4):
        a = 6.0 + 27.0 * i
        coils.append(box(a - 10.5, a + 10.5, y + 28.0, y + 48.0, -14.0, 10.0))
        coils.append(box(a - 6.0, a + 6.0, y + 32.0, y + 43.0, 10.0, 21.0))
        cores += [rod((a, y + 26.0, -2.0), (a, y + 28.0, -2.0), 11.0), rod((a, y + 48.0, -2.0), (a, y + 52.0, -2.0), 6.5)]
    motor = cx(21.0, -124.0, -44.0, y + 23.0, 4.0)
    motor_caps = [cx(22.5, -44.0, -20.0, y + 23.0, 4.0), cx(17.0, -129.0, -124.0, y + 23.0, 4.0)]
    accumulator = revolve_x([(130, 0), (130, 7), (136, 7), (138, 17), (146, 22), (160, 24), (174, 22), (182, 17), (185, 8), (185, 0)], y + 26.0, 0.0, 1.0)
    neck = cx(6.0, 122.0, 130.0, y + 26.0 - 6.0, 0.0)
    pipes = [bent_tube([(-32.0, y + 40.0, -10.0), (-32.0, y + 44.0, -28.0), (20.0, y + 44.0, -28.0), (20.0, y + 25.9, -28.0)], 4.0, 2.4)]
    feet = [box(-112.0, -100.0, y, y + 6.0, -22.0, 30.0), box(-66.0, -54.0, y, y + 6.0, -22.0, 30.0)]
    saddles = [cut(box(a - 6, a + 6, y + 6.0, y + 24.0, -20.0, 28.0), [cx(21.0, a - 9, a + 9, y + 23.0, 4.0)]) for a in (-106.0, -60.0)]
    return [NodeSpec("ShiftActuator", deflection_mm=0.2, angular_deflection_rad=0.24, parts=[
        MaterialPart("machinedAluminum", [block, neck]),
        MaterialPart("glassNylon", coils), MaterialPart("zincPlated", cores + pipes + feet + saddles
                                                       + bolts([(a, y + 26.0, s * 27.0) for a in (-12.0, 114.0) for s in (-1, 1)], Y, 6, "socket")),
        MaterialPart("satinBlack", [motor]), MaterialPart("dieCastAluminum", motor_caps), MaterialPart("satinBlack", [accumulator]),
    ])]
