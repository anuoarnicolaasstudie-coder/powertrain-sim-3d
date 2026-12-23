"""Moving parts of the 2.0 L inline-4: crank train, camshafts, valvetrain, flywheel and clutch."""
from __future__ import annotations

import math

from cad_helpers import *  # noqa: F403
from export_utils import FaceRule, MaterialPart, NodeSpec, swept_mesh
from ice_params import *  # noqa: F403

X = (1.0, 0.0, 0.0)


def ring_pts(n: int, r: float, x: float, phase: float = 0.0, y: float = 0.0, z: float = 0.0) -> list[V3]:
    """n points on a circle in the plane x = const."""
    return [
        (x, y + r * math.cos(phase + 2 * math.pi * i / n), z + r * math.sin(phase + 2 * math.pi * i / n))
        for i in range(n)
    ]


def sprocket(teeth: int, pitch_r: float, width: float, x: float, phase: float) -> Part:
    """Bush-chain sprocket with roller seats of radius ~0.53 x roller diameter centred on the pitch circle."""
    roller_r = 3.35
    tip_r = pitch_r + 3.3
    disc = cx(tip_r, x - width / 2, x + width / 2)
    gaps = []
    for i in range(teeth):
        a = phase + 2 * math.pi * i / teeth
        c, s = math.cos(a), math.sin(a)
        half = roller_r + 1.9
        pts = []
        for r, t in ((pitch_r - 0.2, -roller_r), (tip_r + 1.0, -half), (tip_r + 1.0, half), (pitch_r - 0.2, roller_r)):
            pts.append((r * c - t * s, r * s + t * c))
        gaps.append(poly_x(pts, x - width, x + width))
        gaps.append(cx(roller_r, x - width, x + width, pitch_r * c, pitch_r * s))
    return cut(disc, gaps)


def chain_phase(center: int) -> float:
    """Angle (from +Y toward +Z) of a roller seat on pulley ``center`` so the static chain drops in mesh."""
    path = timing_path()
    dist = 0.0
    k = 0
    for seg in path.segments:
        length = path.seg_len(seg)
        if seg[0] == "arc":
            if k == center:
                j = math.ceil((dist + length * 0.5) / CHAIN_PITCH)
                y, z, _ = path.at(j * CHAIN_PITCH)
                cy, cz, _ = path.pulleys[center]
                return math.atan2(z - cz, y - cy)
            k += 1
        dist += length
    raise IndexError(center)


# --------------------------------------------------------------------------- crankshaft
def _crank_web(x0: float, x1: float, pin_deg: float, main_side: float) -> Part:
    """Forged web: pin lobe, waist and a fan counterweight with machined bevels."""
    lobe = Circle(33.0)
    waist = round_polygon([(46.0, -31.0), (46.0, 31.0), (-14.0, 47.0), (-14.0, -47.0)], 6.0)
    fan = Circle(CW_R) & round_polygon([(-9.0, -66.0), (-9.0, 66.0), (-90.0, 62.0), (-90.0, -62.0)], {0: 9.0, 1: 9.0})
    profile = Pos(CRANK_R_MM, 0) * lobe + waist + fan
    web = extrude(Plane.YZ.offset(x0) * profile, amount=x1 - x0)
    # Turned cone relieving the pin-lobe crown on the main-journal side
    inner, outer = (x1, x0) if main_side < (x0 + x1) / 2 else (x0, x1)
    lo, hi = min(inner, outer), max(inner, outer)
    r_lo, r_hi = (64.0, 80.0) if outer == lo else (80.0, 64.0)
    envelope = taper((lo, 0, 0), (hi, 0, 0), r_lo, r_hi) + (
        cx(CW_R + 1.0, lo, hi) & box(lo, hi, -100, 0, -100, 100)
    )
    web = web & envelope
    web = try_fillet(web, web.edges().filter_by(lambda e: e.length > 40), (2.2, 1.4, 0.8))
    # Twin balance drillings in the fan
    drills = [rod((x0 - 1, -52.0, sz * 20.0), (x1 + 1, -52.0, sz * 20.0), 6.0) for sz in (-1, 1)]
    web = cut(web, drills)
    return Rot(pin_deg, 0, 0) * web


def crank_nodes() -> list[NodeSpec]:
    """Forged five-main crankshaft with 8 counterweights, chain sprocket and rubber-isolated damper."""
    solids: list[Shape] = []
    for mx in MAIN_X_MM:
        solids.append(cx(MAIN_R, mx - MAIN_HALF_W, mx + MAIN_HALF_W))
    for cyl, (cxl, pin) in enumerate(zip(CYL_X_MM, CYL_PHASES_DEG)):
        py = CRANK_R_MM * math.cos(math.radians(pin))
        solids.append(cx(PIN_R, cxl - PIN_HALF_W, cxl + PIN_HALF_W, py))
        for side in (-1.0, 1.0):
            a, b = cxl + side * PIN_HALF_W, cxl + side * (BORE_PITCH_MM / 2 - MAIN_HALF_W)
            solids.append(_crank_web(min(a, b), max(a, b), pin, b))
            # Ground thrust shoulders either side of pin and main journals
            solids.append(cx(29.5, *sorted((a - side * 1.2, a + side)), y=py))
            solids.append(cx(33.0, *sorted((b + side * 1.2, b - side))))
    solids += [
        cx(42.0, -219.6, -205.0),  # flywheel flange
        cx(SNOUT_R, 205.0, 262.0),  # snout
        cx(26.0, 205.5, 208.5),
    ]
    crank = fuse(solids)
    oil = []
    for mx in MAIN_X_MM:
        oil.append(rod((mx, 0, -40), (mx, 0, 40), 2.6))
    for cxl, pin in zip(CYL_X_MM, CYL_PHASES_DEG):
        py = CRANK_R_MM * math.cos(math.radians(pin))
        oil.append(rod((cxl, py, -40), (cxl, py, 40), 2.6))
    oil += [rod(p, (p[0] + 30, p[1], p[2]), 4.2) for p in ring_pts(8, 32.0, -224.0)]
    oil.append(rod((-230, 0, 0), (-196, 0, 0), 13.0))
    crank = cut(crank, oil)

    sprk = fuse([sprocket(CRANK_TEETH, CRANK_SPROCKET_R, 6.0, TIMING_X_MM, chain_phase(0)), cx(18.6, 208.6, 223.1)])
    sprk = sprk - cx(SNOUT_R, 200, 230)
    nose = cx(DAMPER_NOSE_R, 223.2, 237.9, r_in=SNOUT_R)  # oil-seal running surface

    # Torsional damper: steel hub, elastomer band, grooved inertia ring
    hub = revolve_x([(238, SNOUT_R), (262, SNOUT_R), (262, 30), (252, 32), (252, 58), (261, 58), (261, 62.5), (239, 62.5),
                     (239, 58), (246, 58), (246, 34), (238, 30)], radius=0.8)
    hub = cut(hub, [cx(9.0, 235, 265, p[1], p[2]) for p in ring_pts(5, 45.5, 0)])
    rubber = cx(66.0, 239.5, 260.5, r_in=62.5)
    ring = cx(76.0, 238.5, 261.5, r_in=66.0)
    grooves = []
    for i in range(6):
        gx = BELT_X_MM + (i - 2.5) * 3.56
        grooves.append(revolve_x([(gx - 1.75, 76.5), (gx - 0.35, 72.9), (gx + 0.35, 72.9), (gx + 1.75, 76.5)]))
    ring = cut(ring, grooves + [box(258, 263, 74, 80, -1, 1)])
    ring = try_fillet(ring, ring.edges().filter_by(lambda e: abs(e.length - 2 * math.pi * 76) < 1), (0.8,))
    centre_bolt = bolts([(262.0, 0, 0)], X, 16, "hexflange")
    machined = [
        FaceRule("mirrorSteel", "cyl", radius=MAIN_R, normal=X),
        FaceRule("mirrorSteel", "cyl", radius=PIN_R, normal=X),
        FaceRule("groundSteel", "cyl", radius=42.0, normal=X),
        FaceRule("groundSteel", "cyl", radius=33.0, normal=X),
        FaceRule("groundSteel", "cyl", radius=29.5, normal=X),
        FaceRule("groundSteel", "cyl", radius=SNOUT_R, normal=X),
        FaceRule("groundSteel", "plane", (-219.6, 0, 0), X),
        FaceRule("groundSteel", "cyl", radius=6.0, normal=X),
    ]
    return [NodeSpec("Crankshaft", deflection_mm=0.18, angular_deflection_rad=0.2, parts=[
        MaterialPart("forgedSteel", [crank], machined),
        MaterialPart("groundSteel", [sprk, nose]),
        MaterialPart("groundSteel", [hub]),
        MaterialPart("bronzeGuide", [cx(13.0, -217.0, -206.0, r_in=6.2)]),  # gearbox input-shaft pilot bearing
        MaterialPart("matteCarbonRubber", [rubber]),
        MaterialPart("satinBlack", [ring]),
        MaterialPart("blackOxide", centre_bolt),
    ])]


# --------------------------------------------------------------------------- flywheel & clutch
def flywheel_nodes() -> list[NodeSpec]:
    """Flywheel with 132T ring gear, sprung friction disc and diaphragm pressure-plate cover."""
    fx = FLYWHEEL_X_MM
    body = revolve_x([(fx + 7, 21), (fx + 7, 50), (fx + 3, 54), (fx + 3, 96), (fx + 7, 102), (fx + 7, 132),
                      (fx - 7, 132), (fx - 7, 50), (fx - 1, 48), (fx - 1, 21)], radius=1.2)
    body = cut(body, [cx(4.2, fx - 10, fx + 10, p[1], p[2]) for p in ring_pts(8, 32.0, 0)]
               + [cx(5.0, fx - 3, fx + 10, p[1], p[2]) for p in ring_pts(9, 116.0, 0, 0.2)])
    module = 2 * 137.0 / 132
    gear = helical_gear(132, module, 11.0, 0.0, x_mid=fx + 1.0, addendum=0.8, dedendum=1.0) - cx(132.0, fx - 9, fx + 9)
    fw_bolts = bolts(ring_pts(8, 32.0, fx - 1.0), (-1, 0, 0), 9, "twelve")

    # Friction disc: organic facings, marcel steel, 6 torsion springs in windows, splined hub
    dx = fx - 11.0
    facings = cut(cx(108.0, dx - 4.0, dx + 3.9, r_in=74.0), [
        box(dx + 3.0, dx + 5, 70, 112, -0.9, 0.9).rotate(Axis.X, 15.0 * i) for i in range(24)
    ] + [box(dx - 5, dx - 3.1, 70, 112, -0.9, 0.9).rotate(Axis.X, 15.0 * i) for i in range(24)])
    windows = [Rot(60.0 * i, 0, 0) * box(dx - 9, dx + 9, 37, 53, -14, 14) for i in range(6)]
    plate = cut(cx(74.0, dx - 2.6, dx + 2.6, r_in=12.0), windows)
    plate = plate + cut(cx(21.0, dx - 11, dx + 5.5), [cx(12.0, dx - 20, dx + 20)])
    springs = [Rot(60.0 * i, 0, 0) * rod((dx, 45, -13.2), (dx, 45, 13.2), 6.4, 3.6) for i in range(6)]

    # Pressure plate casting + stamped cover + 18-finger diaphragm
    pp = cx(110.0, dx - 13.0, dx - 4.1, r_in=72.0)
    cover_o = revolve_x([(dx + 4.0, 131), (dx + 4.0, 113), (dx - 14, 111), (dx - 17, 106), (dx - 17, 76), (dx - 19.5, 76),
                         (dx - 19.5, 108), (dx - 16, 114), (dx + 1.2, 116.2), (dx + 1.2, 131)], radius=1.0)
    cover = cut(cover_o, [Rot(120.0 * i + 30, 0, 0) * box(dx - 30, dx - 2, 98, 125, -20, 20) for i in range(3)])
    diaphragm = taper((dx - 13.2, 0, 0), (dx - 18.1, 0, 0), 98.0, 34.0)
    inner = taper((dx - 15.2, 0, 0), (dx - 20.1, 0, 0), 98.0, 34.0)
    slots = []
    for i in range(18):
        slots.append(Rot(20.0 * i, 0, 0) * box(dx - 40, dx, 20, 72, -1.5, 1.5))
        slots.append(Rot(20.0 * i, 0, 0) * cx(3.6, dx - 40, dx, 72.0))
    diaphragm = cut(diaphragm - inner, [cx(24.0, dx - 40, dx)] + slots)
    cover_bolts = bolts(ring_pts(9, 123.5, dx + 1.2, 0.2), (-1, 0, 0), 7, "hexflange")
    rivets = [cx(3.0, dx - 20.6, dx - 19.4, p[1], p[2]) for p in ring_pts(9, 88.0, 0, 0.17)]
    return [NodeSpec("Flywheel", deflection_mm=0.25, angular_deflection_rad=0.22, parts=[
        MaterialPart("castIron", [body], [
            FaceRule("groundSteel", "plane", (fx + 7, 0, 0), X), FaceRule("groundSteel", "plane", (fx - 7, 0, 0), X)]),
        MaterialPart("groundSteel", [gear, plate]),
        MaterialPart("blackOxide", fw_bolts + rivets),
        MaterialPart("skirtCoating", [facings]),
        MaterialPart("springSteel", springs + [diaphragm]),
        MaterialPart("castIron", [pp]),
        MaterialPart("zincYellow", [cover]),
        MaterialPart("zincPlated", cover_bolts),
    ])]


# --------------------------------------------------------------------------- piston & rod
def _piston() -> tuple[Part, Part, list[Part], Part, list[Part]]:
    """Slipper-skirt piston at the wrist-pin origin: body, coated skirts, rings, pin, circlips."""
    top = COMP_HEIGHT_MM
    r = BORE_MM / 2 - 0.35
    grooves = [(top - 6.0, 1.2), (top - 11.5, 1.2), (top - 16.5, 2.0)]
    prof = [(0.0, top)]
    prof += [(r - 0.9, top), (r - 0.4, top - 0.7)]
    for y, h in grooves:
        prof += [(r - 0.25, y + h / 2), (r - 3.6, y + h / 2), (r - 3.6, y - h / 2), (r - 0.25, y - h / 2)]
    prof += [(r - 0.2, top - 21.0), (r - 5.5, top - 22.5), (r - 9.0, top - 10.0), (r - 16.0, top - 7.2), (0.0, top - 7.2)]
    head = revolve(Plane.XY * Polygon(*prof, align=None), axis=Axis.Y)

    # Skirt panels on the thrust (+/-Z) faces, waisted toward the pin bosses
    shell = rod((0, -24.0, 0), (0, top - 19.0, 0), r - 0.05, r - 4.0)
    window = extrude(
        Plane.XY.offset(-60) * round_polygon([(-27, -24.5), (27, -24.5), (29, -10), (24, 14), (-24, 14), (-29, -10)], 7.0),
        amount=120,
    )
    skirt = shell & window
    # Pin bosses hung from the crown by struts, plus the box walls tying skirts to bosses
    boss = fuse([
        cx(16.0, 13.0, 31.5), cx(16.0, -31.5, -13.0),
        box(13.0, 30.0, 0.0, top - 7.0, -13.0, 13.0), box(-30.0, -13.0, 0.0, top - 7.0, -13.0, 13.0),
    ])
    walls = []
    for sx in (-1, 1):
        for sz in (-1, 1):
            walls.append(poly_y([(sx * 24.0, sz * 8.0), (sx * 28.5, sz * 8.0), (sx * 27.0, sz * 34.5), (sx * 22.5, sz * 35.5)],
                                -16.0, top - 9.0))
    body = fuse([head, skirt, boss] + walls)
    body = body & rod((0, -40, 0), (0, 60, 0), r - 0.05 + 0.02)
    cuts = [cx(WRIST_PIN_R + 0.02, -50, 50)]
    cuts += [cx(12.0, sx * 30.2 - 0.7, sx * 30.2 + 0.7) for sx in (-1, 1)]
    # Shallow dish + paired valve reliefs: crescents parallel to the valve heads that break out at the crown edge
    cuts.append(rod((0, top - 1.2, 0), (0, top + 5, 0), 24.0))
    slope = math.tan(math.radians(VALVE_ANGLE_DEG))
    for intake in (True, False):
        s = 1.0 if intake else -1.0
        hr = (INTAKE_HEAD_R if intake else EXHAUST_HEAD_R) + 1.2
        # Relief floor is 3.4 mm below the crown at the bore wall and rises toward the piston centre
        y0 = top - 3.4 + slope * 42.0
        floor = poly_x([(y0 - slope * 60, s * 60.0), (y0, 0.0), (top + 12, 0.0), (top + 12, s * 60.0)], -40, 40)
        lobes = [rod((vx, 0, s * VALVE_SEAT_Z_MM), (vx, 60, s * VALVE_SEAT_Z_MM), hr) for vx in (-VALVE_DX, VALVE_DX)]
        slot = box(-VALVE_DX - hr + 0.2, VALVE_DX + hr - 0.2, 0, 60, *sorted((s * VALVE_SEAT_Z_MM, s * 60.0)))
        cuts.append(fuse(lobes + [slot]) & floor)
    # Oil-drain drillings behind the oil ring
    for i in range(10):
        a = math.radians(36 * i + 18)
        cuts.append(rod((0, grooves[2][0], 0), (60 * math.cos(a), grooves[2][0], 60 * math.sin(a)), 1.0))
    body = cut(body, cuts)

    skirt_faces = [
        (rod((0, -23.0, 0), (0, 9.0, 0), r - 0.02, r - 0.5) & extrude(
            Plane.XY.offset(s * 20) * round_polygon([(-22, -21), (22, -21), (24, -9), (20, 8), (-20, 8), (-24, -9)], 6.0),
            amount=s * 40))
        for s in (-1, 1)
    ]
    body = cut(body, skirt_faces)  # the graphite print sits in its own 0.5 mm pocket, flush with the skirt
    rings = []
    for k, (y, h) in enumerate(grooves):
        ring = rod((0, y - h / 2 + 0.05, 0), (0, y + h / 2 - 0.05, 0), BORE_MM / 2 - 0.02, r - 3.4)
        rings.append(ring - box(0, 60, y - 3, y + 3, -0.4, 0.4).rotate(Axis.Y, 120.0 * k + 40))
    pin = cx(WRIST_PIN_R, -29.0, 29.0, r_in=6.5)
    clips = [cx(11.9, sx * 30.2 - 0.6, sx * 30.2 + 0.6, r_in=10.2) - box(-60, 60, -20, 0, -4, 4) for sx in (-1, 1)]
    return body, skirt_faces, rings, pin, clips


def _conrod() -> tuple[Part, Part, list[Part], list[Shape]]:
    """Forged I-beam rod about its midpoint: rod, cap, bearing shells/bush, bolts."""
    b, t = -CONROD_L_MM / 2, CONROD_L_MM / 2
    # Outline in (y, z): big-end barrel, bolt shoulders, waisted beam, small-end eye
    big = Pos(b, 0) * Circle(33.0)
    shoulders = round_polygon([(b - 23, -41), (b + 21, -41), (b + 27, -34), (b + 27, 34), (b + 21, 41), (b - 23, 41)], 4.0)
    beam = round_polygon([(b + 20, -30.0), (b + 46, -15.5), (t - 26, -10.5), (t - 8, -13.5),
                          (t - 8, 13.5), (t - 26, 10.5), (b + 46, 15.5), (b + 20, 30.0)],
                         {1: 34.0, 2: 40.0, 5: 40.0, 6: 34.0})
    small = Pos(t, 0) * Circle(16.5)
    thick = extrude(Plane.YZ.offset(-11.0) * (big + shoulders), amount=22.0)
    beam_s = extrude(Plane.YZ.offset(-8.5) * beam, amount=17.0)
    small_s = extrude(Plane.YZ.offset(-10.5) * small, amount=21.0)
    pocket = round_polygon([(b + 40, -10.2), (t - 23, -6.2), (t - 23, 6.2), (b + 40, 10.2)], 5.0)
    body = fuse([thick, beam_s, small_s])
    body = cut(body, [extrude(Plane.YZ.offset(sx * 2.6) * pocket, amount=sx * 12.0) for sx in (-1, 1)])
    body = try_fillet(body, body.edges().filter_by(lambda e: abs(e.center().X) > 8.4 and b + 38 < e.center().Y < t - 20), (0.9, 0.5))
    body = cut(body, [
        cx(PIN_R + 1.8, -20, 20, b), cx(WRIST_PIN_R + 1.5, -20, 20, t),
        rod((0, t + 10, 0), (0, t + 24, 0), 2.0),
    ])
    # Bolt seats on the shoulder and the fracture-split cap line
    seats = [rod((0, b - 21.0, sz * 34.0), (0, b - 40.0, sz * 34.0), 7.6) for sz in (-1, 1)]
    body = cut(body, seats)
    rod_half = body & box(-30, 30, b + 0.04, t + 40, -60, 60)
    cap = body & box(-30, 30, b - 60, b - 0.04, -60, 60)
    shells = [cx(PIN_R + 1.8, -9.8, 9.8, b, r_in=PIN_R + 0.03) & box(-30, 30, *lim, -60, 60)
              for lim in ((b + 0.04, b + 40), (b - 40, b - 0.04))]
    bush = cx(WRIST_PIN_R + 1.5, -10.4, 10.4, t, r_in=WRIST_PIN_R + 0.02)
    cap_bolts = bolts([(0, b - 21.0, sz * 34.0) for sz in (-1, 1)], (0, -1, 0), 8.5, "twelve")
    return rod_half, cap, shells + [bush], cap_bolts


def piston_rod_nodes() -> list[NodeSpec]:
    """Four instanced pistons and connecting rods at theta = 0."""
    body, skirts, rings, pin, clips = _piston()
    rod_half, cap, bearings, cap_bolts = _conrod()
    nodes: list[NodeSpec] = []
    for i, (cxl, ph) in enumerate(zip(CYL_X_MM, CYL_PHASES_DEG)):
        pin_y = CRANK_R_MM * math.cos(math.radians(ph))
        wrist_y = pin_y + CONROD_L_MM
        mid = (cxl, (pin_y + wrist_y) / 2, 0.0)
        at = Pos(cxl, wrist_y, 0)
        nodes.append(NodeSpec(
            f"Piston_{i + 1}", pivot_mm=(cxl, wrist_y, 0.0), mesh_key="Piston", deflection_mm=0.08,
            angular_deflection_rad=0.14, parts=[
                MaterialPart("machinedAluminum", [body.moved(at)]),
                MaterialPart("skirtCoating", [s.moved(at) for s in skirts]),
                MaterialPart("groundSteel", [s.moved(at) for s in rings]),
                MaterialPart("mirrorSteel", [pin.moved(at)]),
                MaterialPart("springSteel", [c.moved(at) for c in clips]),
            ]))
        at = Pos(*mid)
        nodes.append(NodeSpec(
            f"ConRod_{i + 1}", pivot_mm=mid, mesh_key="ConRod", deflection_mm=0.12, angular_deflection_rad=0.18, parts=[
                MaterialPart("forgedSteel", [rod_half.moved(at), cap.moved(at)], [
                    FaceRule("groundSteel", "plane", (mid[0] + s, 0, 0), X) for s in (-11.0, 11.0, -10.5, 10.5)]),
                MaterialPart("bearingOverlay", [s.moved(at) for s in bearings]),
                MaterialPart("blackOxide", [s.moved(at) for s in cap_bolts]),
            ]))
    return nodes


# --------------------------------------------------------------------------- camshafts & valves
def cam_lobe(x0: float, x1: float, nose_deg: float) -> Part:
    """Flat-tappet lobe generated as the envelope of the follower face for the shared lift law."""
    pts = []
    for i in range(0, 360, 4):
        phi = i - 180.0
        s, ds, _ = cam_lift(phi)
        a = math.radians(phi)
        r = CAM_BASE_R + s
        pts.append((r * math.cos(a) - ds * math.sin(a), r * math.sin(a) + ds * math.cos(a)))
    profile = make_face_from_spline(pts)
    lobe = extrude(Plane.YZ.offset(x0) * profile, amount=x1 - x0)
    return Rot(nose_deg, 0, 0) * lobe


def make_face_from_spline(pts):
    """Closed periodic spline face."""
    from build123d import make_face

    return make_face(Spline(*pts, periodic=True).edges())


def camshaft_nodes() -> list[NodeSpec]:
    """Two camshafts with true lift-law lobes, thrust collars, sprockets, cam phaser and trigger wheels."""
    nodes = []
    for intake in (True, False):
        z = CAM_Z_MM * (1 if intake else -1)
        solids = [cx(11.0, -204.0, 208.0)]
        for mx in MAIN_X_MM:
            solids.append(cx(CAM_JOURNAL_R, mx - 8.5, mx + 8.5))
        solids += [cx(16.5, 181.0, 183.0), cx(16.5, 201.0, 203.0)]  # thrust collars around journal 1
        solids.append(extrude(Plane.YZ.offset(-6.0 + 24.0) * RegularPolygon(14.0, 6), amount=11.0))
        for cyl, cxl in enumerate(CYL_X_MM):
            for vx in (-VALVE_DX, VALVE_DX):
                solids.append(cam_lobe(cxl + vx - 6.0, cxl + vx + 6.0, lobe_nose_deg(cyl, intake)))
        shaft = cut(fuse(solids), [cx(5.0, -210.0, 180.0)])
        lobes_rule = [FaceRule("mirrorSteel", "cyl", radius=CAM_JOURNAL_R, normal=X)]

        phase = chain_phase(2 if intake else 1)
        rim = sprocket(CAM_TEETH, CAM_SPROCKET_R, 6.0, TIMING_X_MM, phase)
        parts = []
        if intake:
            rim = cut(rim, [cx(38.52, 200, 230)])
            # Vane-type cam phaser: housing drum, front plate with 5 Torx bolts, oil-control bolt
            drum = cx(38.5, 208.2, 229.0) - cx(9.0, 200, 231)
            drum = try_fillet(drum, drum.edges().filter_by(lambda e: abs(e.length - 2 * math.pi * 38.5) < 0.5), (1.6, 0.8))
            vane = [Rot(72 * i + 36, 0, 0) * box(226.0, 231, 27.5, 41, -6, 6) for i in range(5)]
            drum = cut(drum, vane)
            parts += [
                MaterialPart("groundSteel", [rim]),
                MaterialPart("dieCastAluminum", [drum], [FaceRule("machinedAluminum", "plane", (229.0, 0, 0), X)]),
                MaterialPart("blackOxide", bolts(ring_pts(5, 29.0, 229.0), X, 5, "socket")
                             + bolts([(229.0, 0, 0)], X, 10, "hexflange")),
            ]
        else:
            web = cut(cx(42.0, TIMING_X_MM - 3.0, TIMING_X_MM + 3.0), [
                cx(7.0, 200, 230, p[1], p[2]) for p in ring_pts(5, 28.0, 0, 0.3)])
            rim = cut(rim, [cx(41.8, 200, 230)])
            wheel = cut(fuse([rim, web, cx(18.0, 208.2, 222.0)]), [cx(5.2, 200, 230)])
            parts += [
                MaterialPart("groundSteel", [wheel]),
                MaterialPart("blackOxide", bolts([(222.0, 0, 0)], X, 11, "hexflange")),
            ]
        # Cam-position trigger wheel at the rear
        trig = cx(20.0, -206.5, -204.0) + [
            cx(24.0, -206.5, -204.0) & poly_x(
                [(0, 0), (40 * math.cos(a), 40 * math.sin(a)), (40 * math.cos(a + w), 40 * math.sin(a + w))], -210, -200)
            for a, w in ((0.0, 0.9), (1.6, 0.4), (2.7, 0.9), (4.4, 0.4))
        ]
        at = Pos(0, CAM_Y_MM, z)
        parts = [
            MaterialPart("groundSteel", [shaft], lobes_rule),
            MaterialPart("blackOxide", [trig]),
        ] + parts
        for p in parts:
            p.shapes = [s.moved(at) for s in p.shapes]
        nodes.append(NodeSpec(
            "IntakeCam" if intake else "ExhaustCam", pivot_mm=(0, CAM_Y_MM, z), deflection_mm=0.1,
            angular_deflection_rad=0.24, parts=parts))
    return nodes


def _valve(intake: bool) -> dict[str, list[Part]]:
    """Valve built along +Y from the seat plane: tulip head, stem, keepers, retainer and bucket."""
    hr = INTAKE_HEAD_R if intake else EXHAUST_HEAD_R
    prof = [(0.0, -1.6), (hr - 1.2, -1.6), (hr, -1.3), (hr, 0.0), (hr - 1.5, 1.5), (hr - 3.4, 2.6)]
    # Tulip underhead: smooth decaying curve into the 5.5 mm stem
    tulip = [(STEM_R + (hr - 3.4 - STEM_R) * (1 - k / 7) ** 2.6, 2.6 + 19.0 * (k / 7) ** 1.15) for k in range(8)]
    stem = [(STEM_R, VALVE_LEN - 7.4), (STEM_R - 0.5, VALVE_LEN - 6.6), (STEM_R - 0.5, VALVE_LEN - 5.4),
            (STEM_R, VALVE_LEN - 4.6), (STEM_R, VALVE_LEN - 0.4), (STEM_R - 0.4, VALVE_LEN), (0.0, VALVE_LEN)]
    head = revolve_y_mixed(prof, tulip, stem)
    top = VALVE_LEN - 9.4
    retainer = revolve(Plane.XY * Polygon(
        (3.6, top - 3.4), (7.2, top - 3.4), (7.2, top), (11.6, top), (12.2, top + 0.6), (12.2, top + 2.4),
        (6.4, top + 3.8), (4.6, top + 3.8), align=None), axis=Axis.Y)
    keepers = revolve(Plane.XY * Polygon(
        (STEM_R + 0.02, top - 3.0), (3.58, top - 3.0), (4.5, top + 4.4), (STEM_R + 0.02, top + 4.4), align=None), axis=Axis.Y)
    keepers = keepers - box(-10, 10, top - 5, top + 6, -0.35, 0.35)
    # Direct-acting bucket: 1.6 mm wall, crown, stem pad, oil hole
    bt = BUCKET_TOP_L
    bucket = revolve(Plane.XY * Polygon(
        (0, bt), (BUCKET_R - 0.8, bt), (BUCKET_R, bt - 0.8), (BUCKET_R, bt - 22), (BUCKET_R - 1.6, bt - 22),
        (BUCKET_R - 1.6, bt - 3.4), (BUCKET_R - 2.4, bt - 2.6), (4.2, bt - 2.6), (4.2, VALVE_LEN + 0.02),
        (0, VALVE_LEN + 0.02), align=None), axis=Axis.Y)
    bucket = cut(bucket, [rod((0, bt - 14, 0), (0, bt - 14, 30), 1.4)])
    return {"valve": [head], "retainer": [retainer, keepers], "bucket": [bucket]}


SPRING_L0, SPRING_L1 = 46.0, VALVE_LEN - 9.4
SPRING_R, SPRING_WIRE = 9.6, 1.6


def valve_spring(height: float = SPRING_L1 - SPRING_L0, as_mesh: bool = False):
    """Closed-and-ground valve spring from its fixed seat (y = 0) to the retainer at ``height``."""
    turns, dead = 7.6, 1.15
    n = 150
    pts = []
    pitch_dead = 2 * SPRING_WIRE * 1.02
    free = height - 2 * SPRING_WIRE - 2 * dead * pitch_dead
    for i in range(n + 1):
        t = turns * i / n
        if t < dead:
            y = t * pitch_dead
        elif t > turns - dead:
            y = height - 2 * SPRING_WIRE - (turns - t) * pitch_dead
        else:
            u = (t - dead) / (turns - 2 * dead)
            y = dead * pitch_dead + free * u
        a = 2 * math.pi * t
        pts.append((SPRING_R * math.cos(a), SPRING_WIRE + y, SPRING_R * math.sin(a)))
    if as_mesh:
        return swept_mesh(pts, SPRING_WIRE)
    path = Spline(*pts)
    wire = sweep(Plane(origin=path @ 0, z_dir=path % 0) * Circle(SPRING_WIRE), path=path)
    return wire & box(-20, 20, 0.35, height - 0.35, -20, 20)


def valvetrain_nodes() -> list[NodeSpec]:
    """16 instanced valves (with bucket + retainer) and 16 springs anchored on their head-side seats."""
    nodes = []
    springs = {0.0: valve_spring()}
    for intake in (True, False):
        proto = _valve(intake)
        tilt = Rot(VALVE_ANGLE_DEG if intake else -VALVE_ANGLE_DEG, 0, 0)
        tag = "I" if intake else "E"
        for cyl, cxl in enumerate(CYL_X_MM):
            # The STEP is posed at crank angle 0; the instanced GLB mesh comes from cylinder 1 (valves shut)
            lift = pose_lift(cyl, intake)
            if lift not in springs:
                springs[lift] = valve_spring(SPRING_L1 - SPRING_L0 - lift)
            spring = springs[lift]
            for k, vx in enumerate((-VALVE_DX, VALVE_DX)):
                seat = valve_axis_point(0.0, intake, cxl + vx)
                at = Pos(*valve_axis_point(-lift, intake, cxl + vx)) * tilt
                num = cyl * 2 + k + 1
                nodes.append(NodeSpec(
                    f"Valve_{tag}{num}", pivot_mm=seat, mesh_key=f"Valve_{tag}", deflection_mm=0.06,
                    angular_deflection_rad=0.2, parts=[
                        MaterialPart("groundSteel" if intake else "exhaustValve", [s.moved(at) for s in proto["valve"]]),
                        MaterialPart("springSteel", [s.moved(at) for s in proto["retainer"]]),
                        MaterialPart("dlcBlack", [s.moved(at) for s in proto["bucket"]]),
                    ]))
                base = valve_axis_point(SPRING_L0, intake, cxl + vx)
                nodes.append(NodeSpec(
                    f"ValveSpring_{tag}{num}", pivot_mm=base, mesh_key=f"ValveSpring_{tag}", deflection_mm=0.12,
                    angular_deflection_rad=0.5, parts=[
                        MaterialPart("springSteel", [spring.moved(Pos(*base) * tilt)],
                                     mesh=lambda b=base, t=tilt: valve_spring(as_mesh=True).moved(Pos(*b) * t))]))
    return nodes


