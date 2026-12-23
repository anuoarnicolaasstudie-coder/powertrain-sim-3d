"""Bolt-on systems of the 2.0 L inline-4: chain drive, accessory belt drive, starter, oil filter, ignition."""
from __future__ import annotations

import math

from cad_helpers import *  # noqa: F403
from export_utils import FaceRule, MaterialPart, NodeSpec
from ice_params import *  # noqa: F403

X = (1.0, 0.0, 0.0)
Y = (0.0, 1.0, 0.0)
Z = (0.0, 0.0, 1.0)


# --------------------------------------------------------------------------- chain drive
def chain_link(outer: bool) -> list[tuple[str, list[Shape]]]:
    """One bush-chain link centred on the origin with its pins at y = +/- pitch / 2."""
    h = CHAIN_PITCH / 2
    xs = (5.15, 6.35) if outer else (3.7, 4.9)
    plates = []
    for sx in (-1, 1):
        a, b = sorted((sx * xs[0], sx * xs[1]))
        plate = fuse([cx(4.1, a, b, -h), cx(4.1, a, b, h), box(a, b, -h, h, -2.9, 2.9)])
        plates.append(cut(plate, [cx(1.66 if outer else 2.36, a - 1, b + 1, sy * h) for sy in (-1, 1)]))
    if outer:
        return [("chainSteel", plates), ("groundSteel", [cx(1.65, -7.0, 7.0, sy * h) for sy in (-1, 1)])]
    return [("chainSteel", plates), ("groundSteel", [cx(3.0, -3.6, 3.6, sy * h, r_in=1.78) for sy in (-1, 1)])]


def static_chain() -> list[Shape]:
    """All 108 links in the assembled position (used for the STEP model only)."""
    path = timing_path()
    protos = [[s for _, g in chain_link(o) for s in g] for o in (False, True)]
    out = []
    for k in range(CHAIN_LINKS):
        a, b = path.at(k * CHAIN_PITCH), path.at((k + 1) * CHAIN_PITCH)
        head = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
        at = Pos(TIMING_X_MM, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) * Rot(head, 0, 0)
        out += [s.moved(at) for s in protos[k % 2]]
    return out


def timing_nodes() -> list[NodeSpec]:
    """Chain guides, tensioner arm + hydraulic plunger, link templates and the static STEP chain."""
    path = timing_path()
    x0, x1 = TIMING_X_MM - 6.0, TIMING_X_MM + 6.0
    # Slack-side arm hugging the bowed strand
    _, gy, gz, gr, a_in, sweep_a = [s for s in path.segments if s[0] == "arc"][3]
    r_face = abs(gr) - 4.9

    def arm_pt(r: float, a: float) -> V2:
        return gy - r * math.sin(a), gz + r * math.cos(a)

    # `at` uses (y + R sin a, z - R cos a) with negative R, i.e. (y - |R| sin a, z + |R| cos a)
    lo, hi = min(a_in, a_in + sweep_a) - 0.33, max(a_in, a_in + sweep_a) + 0.30
    n = 16
    angs = [lo + (hi - lo) * i / n for i in range(n + 1)]

    def band(r_a: float, r_b: float, w0: float, w1: float, taper_ends: float = 0.0) -> Part:
        inner = [arm_pt(r_a, a) for a in angs]
        outer = []
        for i, a in enumerate(angs):
            u = abs(2 * i / n - 1) ** 3
            outer.append(arm_pt(r_b + taper_ends * u, a))
        edges = Spline(*inner).edges() + Spline(*reversed(outer)).edges()
        edges += Edge.make_line(Vector(*inner[-1], 0), Vector(*outer[-1], 0))
        edges += Edge.make_line(Vector(*outer[0], 0), Vector(*inner[0], 0))
        from build123d import make_face

        return extrude(Plane.YZ.offset(w0) * make_face(edges), amount=w1 - w0)

    shoe = band(r_face, r_face - 3.0, x0, x1)
    arm = band(r_face - 3.02, r_face - 10.0, x0 + 1.5, x1 - 1.5, 4.0)
    py, pz = arm_pt(r_face - 9.0, hi if arm_pt(r_face, hi)[0] > arm_pt(r_face, lo)[0] else lo)
    pivot = cx(8.0, x0 + 1.5, x1 - 1.5, py, pz)
    arm = cut(fuse([arm, pivot]), [cx(4.05, 200, 230, py, pz), shoe])
    pivot_pin = cx(4.0, 202.1, x1 + 3.0, py, pz)

    # Hydraulic tensioner pushing on the lower third of the arm
    a_t = lo + (hi - lo) * (0.30 if arm_pt(r_face, lo)[0] < arm_pt(r_face, hi)[0] else 0.70)
    ty, tz = arm_pt(r_face - 10.4, a_t)
    ny, nz = arm_pt(r_face - 11.4, a_t)
    ny, nz = ny - ty, nz - tz
    plunger = rod((TIMING_X_MM - 3, ty + ny * 0.2, tz + nz * 0.2), (TIMING_X_MM - 3, ty + ny * 9, tz + nz * 9), 4.2)
    ang = math.degrees(math.atan2(nz, ny))
    body = Pos(TIMING_X_MM - 5.4, ty + ny * 9.2, tz + nz * 9.2) * Rot(ang, 0, 0) * box(-8.4, 8.4, 0, 11.0, -19.0, 19.0)
    # Everything stays inside the front-cover cavity
    inside = poly_x([(-50.0, 66.0), (66.0, 66.6), (300.0, 100.6), (345.0, 100.6), (345.0, -100.6), (300.0, -100.6), (66.0, -66.6),
                     (-50.0, -66.0)], 200, 240)
    arm, body = arm & inside, split_solids(body & inside)[0]

    # Fixed guide on the tight strand between crank and exhaust sprocket
    _, p0, p1, head = [s for s in path.segments if s[0] == "line"][0]
    length = math.dist(p0, p1)
    frame = Pos(0, p0[0], p0[1]) * Rot(math.degrees(head), 0, 0)
    # Outside of the loop is -z in the strand frame
    rail = frame * box(x0, x1, length * 0.12, length * 0.86, -7.9, -4.9)
    back = frame * poly_x([(length * 0.12, -7.92), (length * 0.86, -7.92), (length * 0.80, -14.0), (length * 0.18, -14.0)],
                          x0 + 1.5, x1 - 1.5)
    eyes, eye_pts = [], []
    for u in (0.24, 0.72):
        c = frame * Pos(0, length * u, -14.0)
        pos = c.position
        eyes.append(cx(7.0, x0 + 1.5, x1 - 1.5, pos.Y, pos.Z))
        eye_pts.append((x1 - 1.5, pos.Y, pos.Z))
    back = fuse([back] + eyes) - frame * box(x0 - 1, x1 + 1, 0, length, -7.91, 0)

    chain_oil = tube([(204.8, 46.0, 6.0), (211.0, 44.0, 4.0), (215.5, 36.0, -4.0)], 2.2, 1.3)
    nodes = [NodeSpec("TimingDrive", deflection_mm=0.15, angular_deflection_rad=0.25, parts=[
        MaterialPart("guideNylon", [shoe, rail]),
        MaterialPart("dieCastAluminum", [arm, back, body]),
        MaterialPart("groundSteel", [pivot_pin, plunger, chain_oil]),
        MaterialPart("zincPlated", bolts(eye_pts, X, 6)),
    ])]
    for name, outer in (("ChainLinkInner", False), ("ChainLinkOuter", True)):
        at = Pos(TIMING_X_MM, 0, 0)
        nodes.append(NodeSpec(
            name, pivot_mm=(TIMING_X_MM, 0, 0), deflection_mm=0.08, angular_deflection_rad=0.5, in_step=False,
            parts=[MaterialPart(role, [s.moved(at) for s in shapes]) for role, shapes in chain_link(outer)]))
    nodes.append(NodeSpec("TimingChain", parts=[MaterialPart("chainSteel", static_chain())], in_glb=False))
    return nodes


# --------------------------------------------------------------------------- accessory drive
def ribbed_rim(r: float, r_in: float) -> Part:
    """Six-rib poly-V pulley rim with peak radius ``r``."""
    rim = cx(r, BELT_X_MM - 11.5, BELT_X_MM + 11.5, r_in=r_in)
    grooves = []
    for i in range(6):
        gx = BELT_X_MM + (i - 2.5) * 3.56
        grooves.append(revolve_x([(gx - 1.75, r + 0.5), (gx - 0.35, r - 3.1), (gx + 0.35, r - 3.1), (gx + 1.75, r + 0.5)]))
    return cut(rim, grooves)


def _pulley(name: str, spec: tuple[float, float, float], parts: list[MaterialPart]) -> NodeSpec:
    """Rotating pulley node: ``parts`` are modelled on the X axis and moved to the pulley centre."""
    at = Pos(0, spec[0], spec[1])
    for p in parts:
        p.shapes = [s.moved(at) for s in p.shapes]
    return NodeSpec(name, pivot_mm=(BELT_X_MM, spec[0], spec[1]), parent_name="Accessories", deflection_mm=0.12,
                    angular_deflection_rad=0.2, parts=parts)


def _smooth_pulley(name: str, spec: tuple[float, float, float], role: str) -> NodeSpec:
    r = abs(spec[2]) - BELT_OUT
    rim = cx(r, BELT_X_MM - 12.0, BELT_X_MM + 12.0, r_in=r - 3.0)
    lips = [cx(r + 1.5, BELT_X_MM + s * 12.6 - 0.6, BELT_X_MM + s * 12.6 + 0.6, r_in=r - 3.0) for s in (-1, 1)]
    web = cut(cx(r - 2.9, BELT_X_MM - 4, BELT_X_MM + 4, r_in=17.5),
              [cx(3.2, 240, 260, p[0], p[1]) for p in ((( r - 7.5) * math.cos(i * math.pi / 4), (r - 7.5) * math.sin(i * math.pi / 4)) for i in range(8))])
    bearing = [cx(17.5, BELT_X_MM - 6, BELT_X_MM + 6, r_in=14.6), cx(9.6, BELT_X_MM - 6, BELT_X_MM + 6, r_in=6.2)]
    shield = cx(14.5, BELT_X_MM - 5, BELT_X_MM + 5, r_in=9.7)
    return _pulley(name, spec, [
        MaterialPart(role, [fuse([rim, web] + lips)]), MaterialPart("groundSteel", bearing), MaterialPart("satinBlack", [shield])])


def _alternator() -> list[MaterialPart]:
    """Air-cooled claw-pole alternator: vented die-cast end frames, lamination ring, windings, rectifier cap."""
    y, z, _ = ALTERNATOR
    at = Pos(0, y, z)
    r = 59.0

    def frame(x0: float, x1: float, face_front: bool) -> Part:
        bell = cx(r, x0, x1)
        shell_in = (x0 + 5.0, x1 + 1) if face_front is False else (x0 - 1, x1 - 5.0)
        bell = bell - cx(r - 4.5, *shell_in)
        edge_x = x1 if face_front else x0
        bell = try_fillet(bell, [e for e in bell.edges() if abs(e.center().X - edge_x) < 0.01 and abs(e.length - 2 * math.pi * r) < 1], (5.0, 3.0))
        vents = []
        for i in range(18):
            a = 20.0 * i
            vents.append(Rot(a, 0, 0) * poly_x([(27.0, -2.6), (27.0, 2.6), (49.0, 5.2), (49.0, -5.2)], edge_x - 8, edge_x + 8, 2.0))
            vents.append(Rot(a + 10, 0, 0) * box(min(x0, x1) + 8, max(x0, x1) - 7, r - 8, r + 3, -4.4, 4.4))
        hub = cx(20.0, *(sorted((edge_x, edge_x - 14.0)) if face_front else sorted((edge_x, edge_x + 14.0))))
        return cut(fuse([bell, hub]), vents[:] + [cx(8.6, 90, 260)])

    front, rear = frame(192.0, 232.0, True), frame(132.0, 172.0, False)
    ears = []
    for ang in (75.0, -105.0):
        ear = Rot(ang, 0, 0) * (fuse([box(196, 228, r - 6, r + 12, -9, 9), cx(9.0, 196, 228, r + 12, 0)]) - cx(4.6, 190, 235, r + 12, 0))
        ears.append(ear)
    front = fuse([front] + ears) - cx(r - 4.6, 190, 226.5)
    front = fuse([front, cx(20.0, 218, 227) - cx(8.6, 200, 240)])
    lam = cx(r - 1.0, 172.1, 191.9, r_in=r - 14.0)
    coils = [cx(r - 6.0, 192.5, 206.0, r_in=r - 13.0), cx(r - 6.0, 158.0, 171.5, r_in=r - 13.0)]
    rotor = []
    for i in range(12):
        a = 30.0 * i
        tip = poly_x([(18, -9), (r - 15.0, -9.5), (r - 15.0, 9.5), (18, 9)], 176.0, 188.0) & cx(r - 15.4, 170, 195)
        rotor.append(Rot(a, 0, 0) * tip)
    rotor = [fuse([cx(24.0, 174.0, 190.0)] + rotor) - cx(8.6, 90, 260)]
    shaft = [cx(8.5, 134.0, 239.0)]
    cap = cut(fuse([cx(52.0, 112.0, 131.9), cx(44.0, 106.0, 113.0)]), [cx(48.5, 116.0, 133)] + [
        Rot(30.0 * i, 0, 0) * box(104, 111, 18, 38, -2.4, 2.4) for i in range(12)])
    stud = [Pos(0, 0, 0) * rod((112, 0, -40), (94, 0, -40), 4.0), rod((106, 0, -40), (101, 0, -40), 7.5)]
    plug = [box(92, 106, 26, 40, -10, 10)]
    through = bolts([(132.0, 52.5 * math.cos(a), 52.5 * math.sin(a)) for a in (0.7, 2.27, 3.84, 5.41)], (-1, 0, 0), 5)
    parts = [
        MaterialPart("dieCastAluminum", [front, rear]),
        MaterialPart("siliconSteel", [lam]),
        MaterialPart("enamelCopper", coils),
        MaterialPart("castIron", rotor),
        MaterialPart("groundSteel", shaft),
        MaterialPart("glassNylon", [cap]),
        MaterialPart("brushedCopper", stud),
        MaterialPart("connectorGrey", plug),
        MaterialPart("zincPlated", through),
    ]
    for p in parts:
        p.shapes = [s.moved(at) for s in p.shapes]
    return parts


def _ac_compressor() -> list[MaterialPart]:
    """Swash-plate A/C compressor with split barrel, through bolts, port block and clutch coil."""
    y, z, _ = AC_COMP
    at = Pos(0, y, z)
    barrel = revolve_x([(118, 0), (118, 38), (124, 46), (150, 48), (151, 51), (161, 51), (162, 48), (206, 48),
                        (214, 40), (222, 30), (226, 24), (226, 0)], radius=2.0)
    lugs = []
    for a in (35.0, 145.0, 215.0, 325.0):
        lugs.append(Rot(a, 0, 0) * box(136.0, 196.0, 42.0, 54.0, -7.0, 7.0))
    ears = [fuse([box(sx - 9, sx + 9, sy * 50 - 9, sy * 50 + 9, -58, 0), rod((sx, sy * 50, -64), (sx, sy * 50, -40), 10)]) for sx in (140.0, 192.0) for sy in (-1, 1)]
    ports = box(128, 172, 40, 62, -16, 16)
    body = fuse([barrel, ports] + lugs + ears) - cx(8.2, 215, 240)
    coil = cx(44.0, 227.0, 237.5, r_in=26.0)
    fittings = [rod((140, 62, 0), (140, 78, 0), 9.0, 6.0), rod((160, 62, 0), (160, 74, 0), 7.0, 4.5)]
    parts = [
        MaterialPart("dieCastAluminum", [body]),
        MaterialPart("enamelCopper", [coil]),
        MaterialPart("machinedAluminum", fittings),
        MaterialPart("groundSteel", [cx(8.0, 218.0, 239.0)]),
        MaterialPart("blackOxide", bolts([(118.0, 32 * math.cos(a), 32 * math.sin(a)) for a in (i * math.pi / 3 for i in range(6))], (-1, 0, 0), 6, "socket")),
    ]
    for p in parts:
        p.shapes = [s.moved(at) for s in p.shapes]
    return parts


def accessory_nodes() -> list[NodeSpec]:
    """Poly-V belt drive with alternator, water pump, A/C compressor, tensioner, idlers, starter and dipstick."""
    path = LoopPath(BELT_LOOP)
    bx0, bx1 = BELT_X_MM - 10.7, BELT_X_MM + 10.7
    belt = loop_belt(path, BELT_IN, BELT_OUT, bx0, bx1)
    ribs = [loop_belt(path, BELT_IN - 1.7, BELT_IN + 0.01, BELT_X_MM + (i - 2.5) * 3.56 - 0.55, BELT_X_MM + (i - 2.5) * 3.56 + 0.55)
            for i in range(6)]
    belt = fuse([belt] + ribs)
    py, pz, _ = WATER_PUMP
    pump = cut(fuse([
        cx(37.0, 237.75, 239.6, py, pz),
        cx(22.0, 239.6, 241.0, py, pz),
    ]), [cx(9.0, 230, 245, py, pz)])
    pump_bolts = bolts([(239.6, py + 31.5 * math.cos(a), pz + 31.5 * math.sin(a)) for a in (i * math.pi / 3 + 0.5 for i in range(6))], X, 5)
    # Idler and tensioner carriers bolted to the timing-cover edge
    carriers = []
    for spec, foot in ((IDLER_IN, (64.0, 72.0)), (IDLER_EX, (66.0, -72.0)), (TENSIONER, (-46.0, 80.0))):
        c = (spec[0], spec[1])
        arm = capsule_x(c, 13.0, foot, 15.0, 227.95, 234.9) & box(200, 240, -200, 200, -300, 300)
        carriers.append((arm, c))
    arm_solids = []
    for arm, c in carriers:
        arm_solids.append(fuse([arm, cx(9.4, 234.8, 243.9, *c)]))
    drum = cx(25.0, 204.0, 227.9, TENSIONER[0], TENSIONER[1])
    drum = try_fillet(drum, drum.edges().filter_by(lambda e: abs(e.length - 2 * math.pi * 25) < 0.5), (3.0,))
    front_bolts = bolts([(256.1, c[0], c[1]) for _, c in carriers], X, 10)
    collars = [cx(6.1, 244.0, 256.0, *c) for _, c in carriers]

    # Alternator bracket and long pivot bolts
    ay, az, _ = ALTERNATOR
    alt_bolts = []
    for ang in (75.0, -105.0):
        a = math.radians(ang)
        ey, ez = ay + 71.0 * math.cos(a), az + 71.0 * math.sin(a)
        alt_bolts += [cx(4.5, 190.0, 232.0, ey, ez)] + bolts([(228.2, ey, ez)], X, 9)

    dip = tube([(92.0, -22.0, -100.0), (92.0, 60.0, -110.0), (94.0, 170.0, -103.5), (96.0, 300.0, -103.5), (98.0, 388.0, -108.0)], 3.6, 2.4)
    nodes = [NodeSpec("Accessories", deflection_mm=0.2, angular_deflection_rad=0.25, parts=[
        MaterialPart("matteCarbonRubber", [belt]),
        *_alternator(),
        *_ac_compressor(),
        MaterialPart("dieCastAluminum", [pump] + arm_solids),
        MaterialPart("satinBlack", [drum]),
        MaterialPart("zincPlated", pump_bolts + front_bolts + alt_bolts + collars),
    ])]

    # --- rotating pulleys
    r_alt = ALTERNATOR[2] + BELT_IN
    alt_hub = fuse([cx(r_alt - 5, 240.0, 243.5), cx(14.0, 239.05, 262.0)]) - cx(8.55, 230, 270)
    nodes.append(_pulley("PulleyAlternator", ALTERNATOR, [
        MaterialPart("satinBlack", [fuse([ribbed_rim(r_alt, r_alt - 5.2), alt_hub])]),
        MaterialPart("zincPlated", [cx(8.5, 239.05, 262.0)] + bolts([(262.05, 0, 0)], X, 12)),
    ]))
    r_wp = WATER_PUMP[2] + BELT_IN
    wp = fuse([ribbed_rim(r_wp, r_wp - 5.0), cx(r_wp - 4.9, 252.0, 255.0), cx(17.0, 245.0, 252.1)])
    wp = cut(wp, [cx(6.0, 240, 260, 28 * math.cos(a), 28 * math.sin(a)) for a in (i * math.pi / 2 + math.pi / 4 for i in range(4))])
    nodes.append(_pulley("PulleyWaterPump", WATER_PUMP, [
        MaterialPart("satinBlack", [wp]),
        MaterialPart("groundSteel", [cx(8.0, 237.9, 244.9)]),
        MaterialPart("zincPlated", bolts([(255.0, 11 * math.cos(a), 11 * math.sin(a)) for a in (i * math.pi / 2 for i in range(4))], X, 5)),
    ]))
    r_ac = AC_COMP[2] + BELT_IN
    ac_rotor = fuse([ribbed_rim(r_ac, r_ac - 5.5), cx(r_ac - 5.4, 252.0, 256.0, r_in=22.0), cx(24.9, 239.2, 256.0, r_in=19.0)])
    plate = cut(cx(r_ac - 6.0, 256.6, 259.4), [Rot(120 * i, 0, 0) * poly_x([(17, -3), (20, -14), (40, -22), (40, -3)], 250, 262, 2.0) for i in range(3)])
    spring_arms = [Rot(120 * i + 60, 0, 0) * box(259.4, 261.0, 6, 38, -6, 6) for i in range(3)]
    nodes.append(_pulley("PulleyAcCompressor", AC_COMP, [
        MaterialPart("satinBlack", [ac_rotor]),
        MaterialPart("groundSteel", [fuse([plate, cx(13.0, 256.6, 263.0)] + spring_arms)]),
        MaterialPart("zincPlated", bolts([(263.0, 0, 0)], X, 8)),
    ]))
    nodes += [
        _smooth_pulley("PulleyTensioner", TENSIONER, "machinedAluminum"),
        _smooth_pulley("PulleyIdlerIntake", IDLER_IN, "glassNylon"),
        _smooth_pulley("PulleyIdlerExhaust", IDLER_EX, "glassNylon"),
    ]
    nodes += _starter_filter_dipstick(dip)
    return nodes


def _starter_filter_dipstick(dip: Part) -> list[NodeSpec]:
    """Pre-engaged gear-reduction starter, spin-on oil filter and dipstick (children of Accessories)."""
    sy, sz = STARTER_YZ
    motor = revolve_x([(-160.0, 0), (-160.0, 35.0), (-98.0, 35.0), (-94.0, 32.0), (-84.0, 30.0), (-80.0, 24.0), (-80.0, 0)], sy, sz, 1.5)
    nose = fuse([
        cx(20.0, -207.0, -166.0, sy, sz), cx(38.0, -178.0, -160.1, sy, sz),
        capsule_x((sy, sz), 24.0, (sy + 57.0, sz - 14.0), 21.0, -180.0, -160.1),
        capsule_x((46.35, 142.66), 10.0, (-46.35, 142.66), 10.0, -189.8, -176.0),
    ])
    nose = cut(nose, [cx(15.0, -210, -170, sy, sz), cx(4.7, -200, -160, 46.35, 142.66), cx(4.7, -200, -160, -46.35, 142.66)])
    pinion = helical_gear(10, 2 * 137.0 / 132, 9.0, 0.0, x_mid=-201.0, addendum=0.9, dedendum=1.0)
    pinion = Pos(0, sy, sz) * (fuse([pinion, cx(6.0, -206.4, -171.0)]))
    sol = revolve_x([(-160.0, 0), (-160.0, 20.5), (-104.0, 20.5), (-102.0, 18.0), (-92.0, 17.0), (-90.0, 14.0), (-90.0, 0)], sy + 57.0, sz - 14.0, 1.0)
    studs = [cx(3.5, -90.0, -78.0, sy + 57.0 + o, sz - 14.0) for o in (-8.0, 8.0)]
    nuts = bolts([(-88.5, sy + 57.0 + o, sz - 14.0) for o in (-8.0, 8.0)], X, 6)
    strap = [tube([(-84.0, sy + 49.0, sz - 14.0), (-80.0, sy + 43.0, sz - 12.0), (-88.0, sy + 37.5, sz - 9.0)], 2.2)]
    starter = NodeSpec("StarterMotorUnit", parent_name="Accessories", deflection_mm=0.2, angular_deflection_rad=0.25, parts=[
        MaterialPart("satinBlack", [motor]),
        MaterialPart("dieCastAluminum", [nose]),
        MaterialPart("groundSteel", [pinion]),
        MaterialPart("zincYellow", [sol]),
        MaterialPart("brushedCopper", studs + strap),
        MaterialPart("zincPlated", nuts + bolts([(-176.0, 46.35, 142.66), (-176.0, -46.35, 142.66)], X, 9)),
    ])
    fx, fy = -44.0, 12.0
    can = revolve(Plane.XY * round_polygon([(0, 0), (34.0, 0), (36.5, 4.0), (36.5, 70.0), (30.0, 80.0), (0, 80.0)], {2: 0, 3: 3.0, 4: 9.0}), axis=Axis.Y)
    flutes = [Rot(0, 24.0 * i, 0) * rod((38.2, 58.0, 0), (38.2, 90.0, 0), 3.2) for i in range(15)]
    can = Pos(fx, fy, 105.6) * Rot(90, 0, 0) * cut(can, flutes)
    seal = rod((fx, fy, 103.05), (fx, fy, 105.6), 32.0, 27.0)
    band = Pos(fx, fy, 105.6) * Rot(90, 0, 0) * (rod((0, 16, 0), (0, 44, 0), 36.75, 36.52))
    oil_filter = NodeSpec("OilFilter", parent_name="Accessories", deflection_mm=0.2, angular_deflection_rad=0.2, parts=[
        MaterialPart("filterWhite", [can]), MaterialPart("labelBlue", [band]), MaterialPart("matteCarbonRubber", [seal])])
    grip = [cut(rod((98.0, 390.0, -108.0), (99.0, 412.0, -109.0), 8.0), [rod((90, 402, -108.5), (108, 402, -108.5), 3.6)])]
    dipstick = NodeSpec("OilDipstick", parent_name="Accessories", deflection_mm=0.15, parts=[
        MaterialPart("groundSteel", [dip]), MaterialPart("signalYellow", grip)])
    return [starter, oil_filter, dipstick]


# --------------------------------------------------------------------------- ignition
def ignition_nodes() -> list[NodeSpec]:
    """Four coil-on-plug units with harness, and four resistor spark plugs."""
    top = 361.0
    bodies, boots, ears, plugs_c, tapes = [], [], [], [], []
    for c in CYL_X_MM:
        head = poly_y([(c - 15, -13), (c + 15, -13), (c + 15, 13), (c - 15, 13)], top + 0.05, top + 22.0, 5.0)
        head = try_fillet(head, head.edges().group_by(Axis.Y)[-1], (2.5, 1.5))
        ribs = [box(c - 11, c + 11, top + 21.0, top + 23.4, z - 1.2, z + 1.2) for z in (-8, -3, 2, 7)]
        ear = poly_y([(c + 13, -6), (c + 34, -6), (c + 38, 0), (c + 34, 6), (c + 13, 6)], top + 0.05, top + 7.0)
        bodies.append(fuse([head, ear] + ribs))
        ears.append((c + 31.0, top + 7.0, 0.0))
        stem = rod((c, 300.0, 0), (c, top, 0), 10.8)
        sleeve = rod((c, 268.0, 0), (c, 306.0, 0), 11.4, 6.2)
        boots += [stem - rod((c, 295, 0), (c, 306.02, 0), 11.5), sleeve]
        plugs_c.append(box(c - 25.0, c - 15.05, top + 8.0, top + 20.0, -8.0, 8.0))
    loom_y = top + 14.0
    loom = [tube([(-188.0, loom_y - 4, 20.0), (-100.0, loom_y + 3, 22.0), (0.0, loom_y, 21.0), (100.0, loom_y + 2, 22.0), (190.0, loom_y + 4, 20.0)], 4.6)]
    for c in CYL_X_MM:
        loom.append(tube([(c - 25.1, loom_y, 0.0), (c - 31.0, loom_y + 0.5, 6.0), (c - 32.0, loom_y + 2.0, 17.2)], 2.6))
    coils = NodeSpec("IgnitionCoils", deflection_mm=0.18, angular_deflection_rad=0.28, parts=[
        MaterialPart("glassNylon", bodies),
        MaterialPart("matteCarbonRubber", boots),
        MaterialPart("connectorGrey", plugs_c),
        MaterialPart("satinBlack", loom),
        MaterialPart("zincPlated", bolts(ears, Y, 6)),
    ])
    shell, ceramic, elec = [], [], []
    for c in CYL_X_MM:
        at = Pos(c, 0, 0)
        # M12 long-reach shell with crimped collar and 14 mm hex on a crush washer
        thread = revolve(Plane.XY * Polygon(*(
            [(2.6, 234.0)] + [(5.9 - (0.55 if k % 2 else 0.0), 234.4 + 0.62 * k) for k in range(33)] + [(5.2, 254.95), (2.6, 254.95)]),
            align=None), axis=Axis.Y)
        seat = rod((0, 255.05, 0), (0, 258.0, 0), 9.2, 2.6)
        hexa = extrude(Plane(origin=(0, 258.0, 0), z_dir=Y) * RegularPolygon(7.0, 6, major_radius=False), amount=9.0) - rod((0, 250, 0), (0, 270, 0), 2.6)
        crimp = rod((0, 267.0, 0), (0, 267.9, 0), 6.6, 2.6)
        strap = fuse([box(-1.25, 1.25, 229.2, 230.3, -1.0, 4.9), box(-1.25, 1.25, 229.2, 234.2, 3.7, 4.9)])
        ins = revolve(Plane.XY * Polygon(
            (0.0, 268.0), (5.6, 268.0), (5.6, 274.0), (5.0, 275.0), (5.4, 276.2), (4.8, 277.4), (5.2, 278.6), (4.6, 279.8),
            (4.9, 281.0), (4.4, 282.2), (4.4, 292.0), (0.0, 292.0), align=None), axis=Axis.Y)
        nose = taper((0, 232.0, 0), (0, 240.0, 0), 1.7, 2.55)
        tip = rod((0, 230.95, 0), (0, 232.0, 0), 0.7)
        term = fuse([rod((0, 292.0, 0), (0, 294.0, 0), 3.2), rod((0, 294.0, 0), (0, 297.0, 0), 2.6), rod((0, 297.0, 0), (0, 299.0, 0), 3.1)])
        shell += [at * s for s in (thread, seat, hexa, crimp, strap)]
        ceramic += [at * s for s in (ins, nose)]
        elec += [at * s for s in (tip, term)]
    plugs = NodeSpec("SparkPlugs", deflection_mm=0.06, angular_deflection_rad=0.25, parts=[
        MaterialPart("zincPlated", shell), MaterialPart("aluminaCeramic", ceramic), MaterialPart("mirrorSteel", elec)])
    return [coils, plugs]
