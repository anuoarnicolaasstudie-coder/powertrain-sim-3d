"""Propshaft with Cardan joints and the hypoid-style final drive: spiral bevel pair, open differential and case."""
from __future__ import annotations

from build123d import Edge, Face, Plane, Pos, Rot, Solid, Vector, Wire

from export_utils import FaceRule, MaterialPart, NodeSpec, section_rules
from gear_params import *  # noqa: F401,F403


# --------------------------------------------------------------------------- bevel gears
def bevel_gear(
    teeth: int, mate: int, r_out: float, r_in: float, back: list[tuple[float, float]], spiral_deg: float = 0.0,
    hand: float = 1.0, shift: float = 0.0, phase: float = 0.0, stations: int = 5, backlash: float = 0.10,
) -> Part:
    """Bevel gear about +X with its pitch apex at the origin (Tredgold back-cone involutes, apex-scaled).

    ``r_out``/``r_in`` = outer and inner cone distance; ``back`` closes the blank profile as (x, r) points
    running from the outer root to the inner root; positive ``shift`` lengthens the addendum.
    """
    alpha = math.radians(20.0)
    gamma = math.atan2(teeth, mate)
    sg, cg = math.sin(gamma), math.cos(gamma)
    add, ded = 0.95 + shift, 1.18 - shift

    def section(dist: float) -> Face:
        m = 2 * dist * sg / teeth
        rv = dist * math.tan(gamma)
        rb = rv * math.cos(alpha)
        half = (math.pi / 4 + shift * math.tan(alpha)) * m / rv - backlash * m / (2 * rv)
        inv = lambda a: math.tan(a) - a  # noqa: E731
        lo, hi = max(rv - ded * m, rb * 1.0004), rv + add * m
        flank = []
        for k in range(5):
            r = lo + (hi - lo) * k / 4
            ang = max(half + inv(alpha) - inv(math.acos(min(1.0, rb / r))), 0.12 * m / r)
            flank.append((r, ang))
        root = rv - ded * m - 0.6 * m  # buried in the blank
        phi = phase + hand * math.tan(math.radians(spiral_deg)) * math.log(dist / math.sqrt(r_out * r_in)) / sg
        g = Vector(cg, sg * math.cos(phi), sg * math.sin(phi))
        n = Vector(-sg, cg * math.cos(phi), cg * math.sin(phi))
        t = Vector(0, -math.sin(phi), math.cos(phi))

        def at(r: float, a: float) -> Vector:
            return g * dist + n * (r * math.cos(a) - rv) + t * (r * math.sin(a))

        left = [at(r, -a) for r, a in flank]
        right = [at(r, a) for r, a in flank]
        base_l, base_r = at(root, -flank[0][1] * lo / root), at(root, flank[0][1] * lo / root)
        return Face(Wire([
            Edge.make_line(base_l, left[0]), Edge.make_spline(left), Edge.make_line(left[-1], right[-1]),
            Edge.make_spline(right[::-1]), Edge.make_line(right[0], base_r), Edge.make_line(base_r, base_l),
        ]))

    dists = [r_in + (r_out - r_in) * i / (stations - 1) for i in range(stations)]
    tooth = Solid.make_loft([section(d).outer_wire() for d in dists], ruled=False)
    if tooth.volume < 0:
        tooth = Solid(tooth.wrapped.Reversed())
    m_o, m_i = 2 * r_out * sg / teeth, 2 * r_in * sg / teeth
    outer = (r_out * cg + sg * ded * m_o, r_out * sg - cg * ded * m_o)
    inner = (r_in * cg + sg * ded * m_i, r_in * sg - cg * ded * m_i)
    blank = revolve_x([inner, outer] + back)
    return fuse([blank] + [Rot(360.0 * i / teeth, 0, 0) * (Part() + tooth) for i in range(teeth)])


def taper_bearing(x_small: float, x_big: float, r_in: float, r_out: float) -> list[MaterialPart]:
    """Tapered roller bearing about X: cone, cup and rollers, large end toward ``x_big``."""
    s = 1.0 if x_big > x_small else -1.0
    mid, w = (r_in + r_out) / 2, abs(x_big - x_small)
    t = r_out - r_in
    cone = revolve_x([(x_small, r_in), (x_small, r_in + t * 0.2), (x_big - s * w * 0.12, r_in + t * 0.34), (x_big - s * w * 0.12, r_in + t * 0.46),
                      (x_big, r_in + t * 0.46), (x_big, r_in)])
    cup = revolve_x([(x_small, r_out), (x_small, r_out - t * 0.24), (x_big - s * w * 0.2, r_out - t * 0.12), (x_big - s * w * 0.2, r_out)])
    rollers = []
    slope = t * 0.13 / w
    for i in range(15):
        a = 24.0 * i
        rollers.append(Rot(a, 0, 0) * taper((x_small + s * w * 0.12, mid - t * 0.015 - slope * w * 0.38, 0), (x_big - s * w * 0.14, mid - t * 0.015 + slope * w * 0.38, 0), t * 0.185, t * 0.225))
    return [MaterialPart("groundSteel", [cone, cup]), MaterialPart("mirrorSteel", rollers)]


# --------------------------------------------------------------------------- propshaft
def _yoke(x_joint: float, side: float, axis_y: bool, x_root: float, r_root: float) -> Part:
    """Forged fork: two tapering ears with bored eyes rising from a round root."""
    lo, hi = sorted((x_root, x_joint))
    ears = []
    for s in (-1, 1):
        a, b = sorted((s * 17.0, s * 26.5))
        eye = rod((x_joint, a, 0), (x_joint, b, 0), 14.0)
        arm = poly_y([(x_root, -20.0), (x_root, 20.0), (x_joint, 13.6), (x_joint, -13.6)], a, b)
        ears.append(fuse([eye, arm]))
    root = cx(r_root, *sorted((x_root, x_root + side * -7.0)))
    body = fuse(ears + [root, cx(r_root - 2.0, *sorted((x_root - side * 2.0, x_root + side * 4.0)))])
    body = body - rod((x_joint, -40, 0), (x_joint, 40, 0), 9.05)
    return body if axis_y else Rot(90, 0, 0) * body


def driveshaft_nodes() -> list[NodeSpec]:
    """Two-joint propshaft: flanged yokes, needle-cup crosses, slip spline with gaiter and a balanced tube."""
    parts_forged, cups, clips, crosses, hexes = [], [], [], [], []
    for xj, side in ((-296.0, 1.0), (-804.0, -1.0)):
        plate_x = xj + side * 16.5  # companion flange bolted to the gearbox / pinion flange
        flange = cx(38.0, *sorted((plate_x, plate_x + side * 7.0)))
        fork = _yoke(xj, -side, True, plate_x, 27.0)
        parts_forged.append(cut(fuse([flange, fork]), [cx(4.2, *sorted((plate_x - 8, plate_x + 8)), p[1], p[2]) for p in ring_points(4, 31.5, 0, math.pi / 4)]
                                + [cx(20.0, *sorted((plate_x + side * 1.5, plate_x + side * 9.0)))]))
        parts_forged.append(_yoke(xj, side, False, xj - side * 25.0, 24.0))
        crosses.append(fuse([rod((xj, -22, 0), (xj, 22, 0), 6.0), rod((xj, 0, -22), (xj, 0, 22), 6.0), cx(10.5, xj - 8.0, xj + 8.0)]))
        for d in (Y, Z):
            for s in (-1, 1):
                p0, p1 = tuple(s * 16.0 * c for c in d), tuple(s * 25.2 * c for c in d)
                p2 = tuple(s * 26.2 * c for c in d)
                q0, q1, q2 = ((xj, p[1], p[2]) for p in (p0, p1, p2))
                cups.append(rod(q0, q1, 9.0) - rod((xj, *(s * 10.0 * c for c in d[1:])), (xj, *(s * 22.05 * c for c in d[1:])), 6.02))
                clips.append(rod(q1, q2, 9.0, 6.8))
        hexes += bolts([(plate_x - side * 0.0, p[1], p[2]) for p in ring_points(4, 31.5, 0, math.pi / 4)], (-side, 0, 0), 7, "twelve")
    tube_ = cx(24.0, -772.0, -418.0, r_in=21.6)
    ends = [taper((-418.0, 0, 0), (-406.0, 0, 0), 24.0, 17.0)]
    slip = spline(18, 14.2, 16.4, -406.0, -352.0)
    sleeve = cx(21.5, -366.0, -328.0, r_in=16.8)
    boot = revolve_x([(-394, 17.2), (-394, 21)] + [(-392 + 3.6 * i, 27.0 if i % 2 else 21.5) for i in range(8)] + [(-363, 23.5), (-355, 23.5), (-355, 21.6), (-366, 21.6), (-368, 17.2)])
    weights = [Rot(a, 0, 0) * (cx(26.0, x0, x0 + 26.0, r_in=24.0) & box(x0, x0 + 26.0, 0, 40, -9.0, 9.0)) for x0, a in ((-752.0, 0.0), (-452.0, 130.0))]
    rings = [cx(24.9, -773.5, -770.5, r_in=24.0), cx(24.9, -421.0, -418.2, r_in=24.0)]
    return [NodeSpec("Driveshaft", pivot_mm=(DRIVESHAFT_X, 0, 0), deflection_mm=0.2, angular_deflection_rad=0.22, parts=[
        MaterialPart("satinBlack", [tube_] + ends), MaterialPart("forgedSteel", parts_forged + rings),
        MaterialPart("groundSteel", crosses + [slip, sleeve]), MaterialPart("zincYellow", cups), MaterialPart("springSteel", clips),
        MaterialPart("matteCarbonRubber", [boot]), MaterialPart("zincPlated", weights + hexes),
    ])]


def spline(teeth: int, r_root: float, r_tip: float, x0: float, x1: float) -> Part:
    """Slip-joint spline."""
    from gear_train import spline as make

    return make(teeth, r_root, r_tip, x0, x1)


# --------------------------------------------------------------------------- final drive (built around the axle centre)
R_OUT, R_IN = 91.0, 65.0  # cone distances of the spiral bevel pair
CARRIER_BEARING = (58.0, 75.0, 24.0, 44.0)  # z small end, z big end, bore, OD


def final_drive_nodes() -> list[NodeSpec]:
    """10:41 spiral bevel pair, open carrier with straight-bevel side and spider gears, bearings and CV flanges."""
    at = Pos(DIFF_X, 0, 0)
    zp, zr = FINAL_DRIVE
    # Contact line runs along +X; the ring sits on the left (-Z) so the axle turns forward with a clockwise engine
    pinion = bevel_gear(zp, zr, R_OUT, R_IN, [(R_OUT + 9.0, 18.0), (R_OUT + 9.0, 0.0), (R_IN + 2.0, 0.0)], 34.0, 1.0, 0.34, -math.pi / 2, 6)
    shaft = fuse([cx(18.0, 99.0, 128.0), cx(14.5, 127.0, 292.0), cx(13.0, 291.0, 308.0)])
    collar = cx(20.0, 126.5, 246.0, r_in=14.6)  # preload spacer
    flange = cut(fuse([cx(21.0, 276.0, 313.0, r_in=14.6), cx(38.0, 311.5, 322.0, r_in=17.0)]),
                 [cx(17.0, 308.0, 330.0)] + [cx(4.2, 300, 330, p[1], p[2]) for p in ring_points(4, 31.5, 0, math.pi / 4)])
    nut = bolts([(308.0, 0, 0)], X, 12, "hexflange")
    bearings = taper_bearing(126.4, 104.0, 18.05, 43.0) + taper_bearing(246.5, 266.0, 14.55, 38.0)
    nodes = [NodeSpec("DiffPinion", pivot_mm=(DIFF_X + 85.0, 0, 0), deflection_mm=0.15, angular_deflection_rad=0.22, parts=[
        MaterialPart("carburizedGear", [at * pinion]), MaterialPart("groundSteel", [at * shaft, at * collar]),
        MaterialPart("forgedSteel", [at * flange], [FaceRule("groundSteel", "plane", (DIFF_X + 322.0, 0, 0), X)]),
        MaterialPart("blackOxide", [at * n for n in nut]),
        *[MaterialPart(p.role, [at * s for s in p.shapes]) for p in bearings],
    ])]

    to_z = Rot(0, 90, 0)  # local +X axis -> -Z (ring side)
    to_zp = Rot(0, -90, 0)  # local +X axis -> +Z
    ring = bevel_gear(zr, zp, R_OUT, R_IN, [(40.0, 88.5), (40.0, 57.0), (18.0, 57.0)], 34.0, -1.0, -0.34, math.pi / 2 + math.pi / zr, 5)
    ring = ring & cx(94.0, 0.0, 60.0)
    side_z, spider_z = 16, 10
    side = bevel_gear(side_z, spider_z, 33.0, 21.0, [(31.0, 25.0), (31.0, 17.0), (45.0, 17.0), (45.0, 12.0), (12.0, 12.0)], phase=math.pi / side_z, stations=2)
    spider = bevel_gear(spider_z, side_z, 33.0, 21.0, [(38.0, 14.0), (38.0, 6.6), (19.0, 6.6)], phase=math.pi / 2, stations=2)
    # Carrier drawn along X (ring flange at +X), then swung onto -Z
    shell = revolve_x([(-56.0, 0), (-56.0, 34), (-46, 47), (30, 47), (34, 50), (40.2, 50), (40.2, 84), (50, 84), (54, 78), (56, 40), (58.0, 34), (58, 0)], radius=1.5)
    shell = fuse([shell, cx(24.0, -76.0, -50.0), cx(24.0, -50.0 + 100, 76.0), cx(56.8, 33.5, 40.6, r_in=48.0)])
    cavity = revolve_x([(-47.0, 0), (-47.0, 18), (-33, 28), (-18, 38.5), (18, 38.5), (33, 28), (47.0, 18), (47.0, 0)], radius=1.0)
    windows = [poly_z([(-27, -21), (27, -21), (27, 21), (-27, 21)], *sorted((s * 20.0, s * 60.0)), 9.0) for s in (-1, 1)]
    ring_bolts = ring_points(10, 71.0, 50.0, 0.15)
    carrier = cut(shell, [cavity, cx(17.05, -90, 90), rod((0, -60, 0), (0, 60, 0), 6.55)] + windows)
    # The spider pin crosses along Y and both windows open toward the camera (+/-X of the car)
    cross_pin = rod((0, -46.5, 0), (0, 46.5, 0), 6.5)
    stub = []
    for s in (-1, 1):
        a, b = (lambda u, v: tuple(sorted((s * u, s * v))))(12.2, 152.0)
        shaft_ = fuse([cx(11.95, *sorted((s * 12.2, s * 46.0))), cx(16.8, *sorted((s * 45.5, s * 140.0)))])
        disc = cut(cx(48.0, *sorted((s * 139.0, s * 151.0))), [cx(24.0, *sorted((s * 146.0, s * 160.0)))]
                   + [cx(13.5, *sorted((s * 130.0, s * 160.0)), p[1], p[2]) for p in ring_points(6, 53.0, 0, math.pi / 6)])
        stub.append(fuse([shaft_, disc]))
    cv = bolts([p for p in ring_points(6, 37.0, 151.0)], X, 7, "socket")
    cv_l = bolts([p for p in ring_points(6, 37.0, -151.0)], (-1, 0, 0), 7, "socket")
    zs, zb, bi, bo = CARRIER_BEARING
    rolling = taper_bearing(zb, zs, bi + 0.05, bo) + taper_bearing(-zb, -zs, bi + 0.05, bo)
    place = at * to_z
    nodes.append(NodeSpec("DiffRingCarrier", pivot_mm=(DIFF_X, 0, 0), deflection_mm=0.18, angular_deflection_rad=0.22, parts=[
        MaterialPart("carburizedGear", [place * ring, place * side, at * to_zp * side,
                                        at * Rot(0, 0, 90) * spider, at * Rot(0, 0, -90) * spider]),
        MaterialPart("castIron", [place * carrier], [FaceRule("groundSteel", "cyl", radius=24.0, normal=Z)]),
        MaterialPart("groundSteel", [at * cross_pin] + [place * s for s in stub]),
        MaterialPart("blackOxide", [place * b for b in bolts(ring_bolts, X, 9)] + [place * b for b in cv + cv_l]),
        *[MaterialPart(p.role, [place * s for s in p.shapes]) for p in rolling],
    ]))
    return nodes


def diff_case_nodes() -> list[NodeSpec]:
    """Ribbed aluminium axle case, finned rear cover, seals and hardware plus the half-section twin."""
    def revolve_z(profile: list[tuple[float, float]]) -> Part:
        return Rot(0, -90, 0) * revolve_x(profile)

    outer = revolve_z([(-131, 0), (-131, 42), (-104, 46), (-88, 58), (-70, 103), (-50, 110), (34, 110), (56, 92), (76, 58), (104, 46), (131, 42), (131, 0)])
    nose = fuse([taper((40, 0, 0), (190, 0, 0), 76.0, 54.0), cx(54.0, 189.0, 262.0), cx(45.0, 260.0, 286.0)])
    ribs = [Rot(a, 0, 0) * poly_z([(70, 60), (70, 98), (112, 80), (240, 66), (262, 55), (262, 40)], -3.0, 3.0) for a in (30.0, 90.0, 150.0, 210.0, 270.0, 330.0)]
    fins = [box(-46.0, 80.0, -119.0, -80.0, z - 2.5, z + 2.5) for z in (-62.0, -44.0, -26.0, -8.0, 10.0, 28.0)]
    flange = cx(112.0, -74.0, -60.0)
    ears = [cx(17.0, -20.0, 20.0, y, 0.0) for y in (118.0,)]
    body = fuse([outer, nose, flange] + ribs + fins + ears) - box(-200.0, -74.0, -200, 200, -200, 200)
    cavity = revolve_z([(-64, 0), (-64, 86), (-56, 98), (-46, 100), (18, 100), (40, 80), (56, 50), (56, 0)])
    zs, zb, _, bo = CARRIER_BEARING
    cuts = [cavity, cx(98.0, -90.0, -30.0), rod((0, 0, -zb - 3), (0, 0, zb + 3), bo), rod((0, 0, -140), (0, 0, 140), 22.0),
            rod((0, 0, -140), (0, 0, -118), 32.0), rod((0, 0, 118), (0, 0, 140), 32.0),
            cx(43.0, 80.0, 126.8), cx(38.0, 246.0, 270.0), cx(28.0, 120.0, 250.0), taper((131.0, 0, 0), (241.0, 0, 0), 50.0, 41.0), cx(30.0, 268.0, 290.0), cx(7.5, -30.0, 30.0, 118.0, 0.0),
            taper((40, 0, 0), (100, 0, 0), 60.0, 43.0)]
    case = cut(body, cuts)
    cover = revolve_x([(-74.4, 0), (-74.4, 112), (-84, 112), (-87, 100), (-104, 88), (-112, 60), (-114, 0)], radius=2.0)
    cover = fuse([cover] + [box(-121.0, -84.0, y - 2.4, y + 2.4, -78, 78) for y in (-54.0, -36.0, -18.0, 0.0, 18.0, 36.0, 54.0)]
                 + [cx(13.0, -124.0, -100.0, -70.0, 0.0)])
    cover = cover - revolve_x([(-74, 0), (-74, 96), (-82, 94), (-97, 82), (-105, 56), (-107, 0)])
    # keep the ribs inside a domed envelope
    cover = cover & revolve_x([(-70, 0), (-70, 114), (-86, 114), (-96, 100), (-117, 84), (-122, 40), (-125, 0)])
    gasket = cx(112.0, -74.4, -74.0, r_in=98.0)
    bolt_pts = [(-84.0, p[1], p[2]) for p in ring_points(10, 104.5, 0, math.pi / 10)]
    seals = [rod((0, 0, s * 119.0), (0, 0, s * 127.0), 32.0, 17.2) for s in (-1, 1)] + [cx(30.0, 272.0, 280.0, r_in=21.3)]
    at = Pos(DIFF_X, 0, 0)
    castings = [
        MaterialPart("castAluminum", [at * case], [FaceRule("machinedAluminum", "plane", (0, 0, s * 131.0), Z) for s in (-1, 1)]
                     + [FaceRule("machinedAluminum", "plane", (DIFF_X + 286.0, 0, 0), X)]),
        MaterialPart("castAluminum", [at * cover]), MaterialPart("matteCarbonRubber", [at * gasket] + [at * s for s in seals]),
    ]
    hardware = [MaterialPart("zincPlated", [at * b for b in bolts(bolt_pts, (-1, 0, 0), 8)]),
                MaterialPart("blackOxide", [at * b for b in bolts([(-124.0, -70.0, 0.0)], (-1, 0, 0), 14, "socket")])]
    half = at * box(-300.0, 400.0, -300.0, 300.0, CUT_Z, 300.0)
    twin = []
    for part in castings:
        solids = [s for shape in part.shapes for s in split_solids(shape - half)]
        twin.append(MaterialPart(part.role, [s for s in solids if s.volume > 2.0], part.face_rules))
    for part in hardware:
        twin.append(MaterialPart(part.role, [s for s in part.shapes if s.bounding_box().max.Z < CUT_Z + 10.0]))
    pivot = (DIFF_X, 0, 0)
    return [
        NodeSpec("DiffHousing", pivot_mm=pivot, deflection_mm=0.3, angular_deflection_rad=0.24, parts=castings + hardware),
        NodeSpec("DiffHousing_Section", pivot_mm=pivot, deflection_mm=0.3, angular_deflection_rad=0.24, parts=[p for p in twin if p.shapes],
                 section_rules=section_rules(((0, 0, CUT_Z), Z)), in_step=False),
    ]
