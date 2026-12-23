"""Traction-motor housing with spiral water jacket and end shields, SiC inverter, control boards and HV harness."""
from __future__ import annotations

from build123d import Plane, Pos, Rot

from ev_params import *  # noqa: F401,F403
from export_utils import FaceRule, MaterialPart, NodeSpec, section_rules

R_SLEEVE, R_JACKET, R_HOUSING = 125.55, 131.5, 144.0
X_DE, X_NDE = -193.0, 193.0  # end-shield joint faces; the drive end carries the gearbox flange
BELL_X = -205.0
BELL_R, BELL_BOLT_R, BELL_BOLTS = 158.0, 150.0, 10
INV = (-168.0, 122.0, 92.0)  # x0, x1, half width of the inverter bay
INV_RIM = 176.0  # parting plane between tray and cover
SIDE_BOSS = (39.6, 48.0)  # HV terminals, directly above the ends of the chassis battery feeders
BOSS_Z = 170.0
FEEDER_Z = 190.6  # plane of the battery feeders (chassis z = 505 at display scale)
PORT_X = (-130.0, 116.0)
CABLE_CUT_Z = 66.0
HOUSING_CUT_Y = -62.0


def _polar(r: float, count: int, phase: float = 0.0) -> list[tuple[float, float]]:
    return [(r * math.cos(phase + 2 * math.pi * i / count), r * math.sin(phase + 2 * math.pi * i / count)) for i in range(count)]


# --------------------------------------------------------------------------- housing castings
def _barrel() -> tuple[Part, Part]:
    """Outer casting (ribs, feet, inverter tray) and the pressed-in jacket sleeve with spiral coolant grooves."""
    x0, x1 = X_DE + 12.0, X_NDE - 12.0
    shell = cx(R_HOUSING, x0, x1)
    rings = [cx(R_HOUSING + 5.0, a - 2.2, a + 2.2) for a in (-140.0, -93.0, -46.0, 1.0, 48.0, 95.0, 142.0)]
    axial = [Rot(a, 0, 0) * box(x0, x1, R_HOUSING - 3, R_HOUSING + 5.0, -2.2, 2.2) for a in (68, 96, 124, 152, 208, 236, 264, 292)]
    flanges = [cx(R_HOUSING + 9.0, x0, x0 + 11.0), cx(R_HOUSING + 9.0, x1 - 11.0, x1)]
    ix0, ix1, iz = INV
    tray = poly_y([(ix0, -iz), (ix1, -iz), (ix1, iz), (ix0, iz)], 96.0, INV_RIM, 10.0)
    feet = []
    for a in (-112.0, 112.0):
        for s in (-1, 1):
            feet.append(poly_x([(-183, s * 62), (-183, s * 116), (-168, s * 116), (-88, s * 121), (-100, s * 60), (-140, s * 40)], a - 20, a + 20))
    pads = [box(a - 24, a + 24, -183.0, -170.0, *sorted((s * 56.0, s * 122.0))) for a in (-112.0, 112.0) for s in (-1, 1)]
    boss = [rod((*SIDE_BOSS, s * 110.0), (*SIDE_BOSS, s * BOSS_Z), 24.0) for s in (-1, 1)]
    boss += [box(SIDE_BOSS[0] - 30, SIDE_BOSS[0] + 30, 26.0, 70.0, *sorted((s * 124.0, s * 158.0))) for s in (-1, 1)]
    ports = [rod((a, 52.0, -110.0), (a, 52.0, -152.0), 12.0) for a in PORT_X]
    lug = [cut(poly_x([(110, 78), (110, 112), (160, 112), (168, 100), (160, 88)], a - 7, a + 7), [cx(8.0, a - 9, a + 9, 152.0, 100.0)]) for a in (140.0,)]
    body = fuse([shell, tray] + rings + axial + flanges + feet + pads + boss + ports + lug)
    # Inverter bay floor doubles as the power-module cold plate; sleeve bore, end cavities, HV and phase passages
    bay = poly_y([(ix0 + 7, -iz + 7), (ix1 - 7, -iz + 7), (ix1 - 7, iz - 7), (ix0 + 7, iz - 7)], INVERTER_FLOOR, 200.0, 6.0)
    cuts = [bay, cx(R_JACKET, x0 - 1, x1 + 1)]
    cuts += [box(LEAD_X - 9.0, LEAD_X + 9.0, 100.0, 170.0, z - 11.0, z + 11.0) for z in PHASE_Z]
    cuts += [rod((*SIDE_BOSS, s * 100.0), (*SIDE_BOSS, s * (BOSS_Z + 6.0)), 15.0) for s in (-1, 1)]
    cuts += [rod((a, 52.0, -100.0), (a, 52.0, -160.0), 6.0) for a in PORT_X]
    cuts += [rod((a, -190.0, s * 104.0), (a, -166.0, s * 104.0), 6.0) for a in (-112.0, 112.0) for s in (-1, 1)]
    cuts += [cx(4.2, a, b, y, z) for a, b in ((x0 - 1, x0 + 20), (x1 - 10.6, x1 + 1)) for y, z in _polar(R_HOUSING + 1.5, 14, 0.12)]
    body = cut(body, cuts)
    sleeve = cx(R_JACKET - 0.02, x0 + 6.0, x1 - 6.0, r_in=R_SLEEVE)
    grooves = [cx(R_JACKET + 1, a, a + 13.0, r_in=R_SLEEVE + 1.6) for a in (-104.0 + 17.6 * i for i in range(12))]
    grooves += [box(LEAD_X - 9.0, LEAD_X + 9.0, 100.0, 170.0, z - 11.0, z + 11.0) for z in PHASE_Z]
    sleeve = cut(sleeve, grooves + [cx(R_JACKET + 1, s - 1.6, s + 1.6, r_in=R_JACKET - 2.4) for s in (-116.0, 116.0)])
    return body, sleeve


def _end_shields() -> tuple[Part, Part, Part]:
    """Drive-end shield with the gearbox flange, resolver-end shield and its cover."""
    x0, x1 = X_DE + 12.0, X_NDE - 12.0
    de = revolve_x([(BELL_X, 26), (BELL_X, 44), (-196, 50), (-196, 118), (BELL_X, 124), (BELL_X, BELL_R), (-195, BELL_R), (-192, 153),
                    (x0, 153), (x0, 122), (-188, 116), (-188, 50), (-168, 50), (-168, 40.02), (-187.9, 40.02), (-187.9, 26)], radius=1.2)
    ribs = [Rot(a + 9.0, 0, 0) * poly_z([(-190, 44), (BELL_X, 44), (BELL_X, 124), (-190, 124)], -2.4, 2.4) for a in range(0, 360, 36)]
    de = cut(fuse([de] + ribs), [cx(4.8, BELL_X - 1, -190, y, z) for y, z in _polar(BELL_BOLT_R, BELL_BOLTS)] + [cx(26.0, BELL_X - 1, -186.0)])
    de = cut(de, [cx(9.0, -194.8, -180.0, y, z) for y, z in _polar(BELL_BOLT_R, BELL_BOLTS)])
    nde = revolve_x([(x1, 153), (x1 + 9, 153), (X_NDE, 146), (X_NDE + 2, 118), (X_NDE + 6, 70), (X_NDE + 6, 36.0), (181.6, 36.0), (181.6, 40.02),
                     (162.0, 40.02), (162.0, 52), (184, 62), (188, 110), (x1, 124)], radius=1.0)
    ribs = [Rot(a, 0, 0) * poly_z([(184, 66), (X_NDE + 11, 66), (X_NDE + 8.5, 118), (X_NDE + 4, 145), (184, 145)], -2.6, 2.6) for a in range(0, 360, 30)]
    nde = fuse([nde] + ribs)
    cover = revolve_x([(X_NDE + 8.2, 0), (X_NDE + 8.2, 62), (X_NDE + 11, 62), (X_NDE + 13, 58), (X_NDE + 13, 42), (X_NDE + 19, 36), (X_NDE + 19, 0)], radius=1.0)
    face = cx(63.0, X_NDE + 4.0, X_NDE + 8.2, r_in=36.0)
    return de, fuse([nde, face]), cover


def _section(name: str, parts: list[MaterialPart], loose: list[MaterialPart], removed: Part, planes) -> list[NodeSpec]:
    """Full node and its sectioned twin; loose hardware survives only when it lies wholly outside the cut."""
    twin = []
    for part in parts:
        solids = [s for shape in part.shapes for s in split_solids(shape - removed) if s.volume > 2.0]
        twin.append(MaterialPart(part.role, solids, part.face_rules))
    rb = removed.bounding_box()
    for part in loose:
        kept = []
        for s in part.shapes:
            b = s.bounding_box()
            if b.min.X >= rb.max.X or b.max.X <= rb.min.X or b.min.Y >= rb.max.Y or b.max.Y <= rb.min.Y or b.min.Z >= rb.max.Z or b.max.Z <= rb.min.Z:
                kept.append(s)
        if kept:
            twin.append(MaterialPart(part.role, kept))
    return [NodeSpec(name, deflection_mm=0.25, angular_deflection_rad=0.22, parts=parts + loose),
            NodeSpec(f"{name}_Section", deflection_mm=0.25, angular_deflection_rad=0.22, parts=twin,
                     section_rules=section_rules(*planes), in_step=False)]


def housing_nodes() -> list[NodeSpec]:
    """Complete stationary housing: castings, sleeve, seals, fasteners, coolant ports and mounts."""
    x0, x1 = X_DE + 12.0, X_NDE - 12.0
    body, sleeve = _barrel()
    de, nde, cover = _end_shields()
    skin = [FaceRule("machinedAluminum", "plane", (BELL_X, 0, 0), X), FaceRule("machinedAluminum", "plane", (x0, 0, 0), X),
            FaceRule("machinedAluminum", "plane", (x1, 0, 0), X), FaceRule("machinedAluminum", "plane", (0, INV_RIM, 0), Y),
            FaceRule("machinedAluminum", "plane", (0, INVERTER_FLOOR, 0), Y), FaceRule("machinedAluminum", "plane", (0, -183.0, 0), Y)]
    skin += [FaceRule("machinedAluminum", "plane", (0, 0, s * BOSS_Z), Z) for s in (-1, 1)]
    skin += [FaceRule("machinedAluminum", "plane", (0, 0, -152.0), Z), FaceRule("machinedAluminum", "cyl", radius=40.02, normal=X)]
    front = bolts([(x1 + 9.0, y, z) for y, z in _polar(R_HOUSING + 1.5, 14, 0.12)], X, 6)
    front += bolts([(X_NDE + 11.0, y, z) for y, z in _polar(52.5, 6, 0.4)], X, 5)
    rear = bolts([(x0 + 11.0, y, z) for y, z in _polar(R_HOUSING + 1.5, 14, 0.12) if not (y > 88 and abs(z) < 104)], X, 6)
    rear += bolts([(-195.0, y, z) for y, z in _polar(BELL_BOLT_R, BELL_BOLTS)], X, 7, "socket")
    ports = []
    for a in PORT_X:
        tip = Pos(a, 52.0, -152.0) * Rot(0, 180, 0)
        barb = revolve_x([(0, 4.6), (0, 11.0), (5, 11.0), (5, 7.0), (18, 7.0), (18, 9.0), (24, 7.2), (24, 8.8), (31, 6.6), (31, 4.6)])
        ports.append(tip * Rot(0, -90, 0) * barb)
    plug = [cx(9.5, X_NDE + 4.0, X_NDE + 20.0, 0.0, 92.0) - cx(7.4, X_NDE + 9.0, X_NDE + 21.0, 0.0, 92.0)]
    pins = [cx(0.9, X_NDE + 8.0, X_NDE + 17.0, y, 92.0 + z) for y, z in _polar(4.2, 6)]
    seal = [cx(26.0, -204.5, -196.5, r_in=19.1), cx(R_JACKET - 0.05, -117.4, -114.6, r_in=R_JACKET - 2.35), cx(R_JACKET - 0.05, 114.6, 117.4, r_in=R_JACKET - 2.35)]
    removed = box(-300.0, 300.0, HOUSING_CUT_Y, INVERTER_FLOOR - 14.0, CUT, 300.0)
    planes = [((0, HOUSING_CUT_Y, 0), Y), ((0, 0, CUT), Z), ((0, INVERTER_FLOOR - 14.0, 0), Y)]
    main = [MaterialPart("dieCastAluminum", [body, de], skin), MaterialPart("machinedAluminum", [sleeve]), MaterialPart("matteCarbonRubber", seal)]
    shield = [MaterialPart("dieCastAluminum", [nde], skin), MaterialPart("machinedAluminum", [cover])]
    return (_section("EvMotor", main, [MaterialPart("zincPlated", rear), MaterialPart("machinedAluminum", ports)], removed, planes)
            + _section("EvEndShield", shield, [MaterialPart("zincPlated", front), MaterialPart("glassNylon", plug), MaterialPart("warmBrass", pins)], removed, planes))


# --------------------------------------------------------------------------- inverter
def cover_nodes() -> list[NodeSpec]:
    """Ribbed die-cast inverter lid with rim bolts, breather and LV header, plus its opened twin."""
    x0, x1, iz = INV
    top = 236.0
    outer = poly_y([(x0, -iz), (x1, -iz), (x1, iz), (x0, iz)], INV_RIM + 0.6, top, 10.0)
    outer = try_fillet(outer, outer.edges().group_by(Axis.Y)[-1], (5.0, 3.0))
    rim = poly_y([(x0 - 9, -iz - 9), (x1 + 9, -iz - 9), (x1 + 9, iz + 9), (x0 - 9, iz + 9)], INV_RIM + 0.6, INV_RIM + 8.0, 14.0)
    ribs = [box(x0 + 14, x1 - 14, top - 1.0, top + 5.0, z - 1.8, z + 1.8) for z in range(-72, 73, 18)]
    ribs += [box(a - 1.8, a + 1.8, top - 1.0, top + 5.0, -iz + 14, iz - 14) for a in (-130.0, -76.0, -22.0, 32.0, 86.0)]
    pad = [box(-62.0, 18.0, top - 1.0, top + 5.6, -26.0, 26.0)]
    glands = [cx(15.0, x1 - 1.0, x1 + 5.0, 206.0, z) for z in (-48.0, 48.0)]
    lid = fuse([outer, rim] + ribs + pad + glands)
    lid = cut(lid, [poly_y([(x0 + 5, -iz + 5), (x1 - 5, -iz + 5), (x1 - 5, iz - 5), (x0 + 5, iz - 5)], INV_RIM - 1.0, top - 5.0, 6.0)]
              + [cx(10.5, x1 - 10, x1 + 8, 206.0, z) for z in (-48.0, 48.0)] + [box(-66.0, -22.0, 198.0, 220.0, -iz - 1, -iz + 8)])
    rim_pts = [(a, INV_RIM + 8.0, s * (iz + 1.5)) for a in (-150.0, -100.0, -50.0, 0.0, 50.0, 104.0) for s in (-1, 1)]
    rim_pts += [(a, INV_RIM + 8.0, z) for a in (x0 - 1.5, x1 + 1.5) for z in (-70.0, 0.0, 70.0)]
    gasket = poly_y([(x0 - 2, -iz - 2), (x1 + 2, -iz - 2), (x1 + 2, iz + 2), (x0 - 2, iz + 2)], INV_RIM, INV_RIM + 0.6, 10.0)
    gasket = gasket - poly_y([(x0 + 5, -iz + 5), (x1 - 5, -iz + 5), (x1 - 5, iz - 5), (x0 + 5, iz - 5)], INV_RIM - 1, INV_RIM + 2, 6.0)
    header = box(-66.0, -22.0, 198.0, 220.0, -iz - 13.0, -iz + 5.0) - box(-63.0, -25.0, 201.0, 217.0, -iz - 14.0, -iz - 2.0)
    pins = [box(-61.0 + 3.0 * i, -60.2 + 3.0 * i, 204.0 + 5.0 * r, 204.8 + 5.0 * r, -iz - 10.0, -iz - 1.9) for i in range(12) for r in range(3)]
    label = [box(-58.0, 14.0, top + 5.6, top + 5.9, -22.0, 22.0)]
    breather = [rod((96.0, top - 1.0, -62.0), (96.0, top + 6.0, -62.0), 6.5)]
    parts = [MaterialPart("dieCastAluminum", [lid], [FaceRule("machinedAluminum", "plane", (0, INV_RIM + 8.0, 0), Y)]),
             MaterialPart("matteCarbonRubber", [gasket])]
    loose = [MaterialPart("zincPlated", bolts(rim_pts, Y, 6)), MaterialPart("glassNylon", [header] + breather),
             MaterialPart("warmBrass", pins), MaterialPart("signalYellow", label)]
    removed = box(-300.0, 300.0, INV_RIM + 14.0, 300.0, -74.0, 300.0)
    nodes = _section("InverterCover", parts, loose, removed, [((0, INV_RIM + 14.0, 0), Y), ((0, 0, -74.0), Z)])
    return nodes


def signal_pins(z: float) -> list[V2]:
    """(x, z) of the press-fit gate and sense pins of the module centred at ``z``."""
    return [(a, z + s * 17.0) for a in (-120.0, -114.0, -100.0, -92.0, -78.0, -72.0) for s in (-1, 1)]


def inverter_nodes() -> list[NodeSpec]:
    """Three SiC half-bridge modules, laminated DC bus, film capacitor, current sensors, gate and control boards."""
    f = INVERTER_FLOOR
    mods, substrates, tabs = [], [], []
    for z in (-52.0, 0.0, 52.0):
        base = box(-128.0, -64.0, f + 0.1, f + 3.1, z - 22.0, z + 22.0)
        body_ = poly_y([(-126, z - 21), (-66, z - 21), (-66, z + 21), (-126, z + 21)], f + 3.1, f + 13.0, 2.0)
        ridges = [box(a - 1.0, a + 1.0, f + 13.0, f + 14.4, z - 20.0, z + 20.0) for a in (-116.0, -106.0, -86.0, -76.0)]
        mods.append(fuse([body_] + ridges))
        substrates.append(base)
        tabs += [box(-140.0, -126.0, f + 8.0, f + 10.0, z - 9.0, z + 9.0)]
        tabs += [box(-66.0, -50.0, f + 8.0, f + 9.6, z - 19.0, z - 3.0), box(-66.0, -50.0, f + 8.0, f + 9.6, z + 3.0, z + 19.0)]
        tabs += [box(a - 0.5, a + 0.5, f + 13.0, f + 27.2, b - 0.5, b + 0.5) for a, b in signal_pins(z)]
    # AC straps from the module tabs across to the machine phase leads, each through a Hall sensor
    straps, sensors = [], []
    for z, zp in zip((-52.0, 0.0, 52.0), PHASE_Z):
        lo, hi = sorted((z, zp))
        straps.append(fuse([box(-140.0, -137.0, f + 10.0, f + 20.0, lo - 7.0, hi + 7.0), box(-148.4, -138.0, f + 17.0, f + 20.0, zp - 6.4, zp + 6.4)]))
        sensors.append(box(-156.0, -144.0, f + 1.0, f + 14.0, zp - 13.0, zp + 13.0) - box(-153.0, -147.0, f, f + 15.0, zp - 8.0, zp + 8.0))
    cap = poly_y([(-38, -69), (76, -69), (76, 69), (-38, 69)], f + 0.2, f + 46.0, 5.0)
    cap = try_fillet(cap, cap.edges().group_by(Axis.Y)[-1], (3.0,))
    potting = box(-32.0, 70.0, f + 46.0, f + 46.6, -66.0, 66.0)
    bus = [poly_z([(-51.0, f + 9.7), (-51.0, f + 11.9), (-43.0, f + 11.9), (-43.0, f + 50.0), (92.0, f + 50.0), (92.0, f + 48.0), (-41.0, f + 48.0), (-41.0, f + 9.7)], -70.0, 70.0),
           poly_z([(-46.5, f + 13.0), (-46.5, f + 53.0), (100.0, f + 53.0), (100.0, f + 51.2), (-44.6, f + 51.2), (-44.6, f + 13.0)], -64.0, 64.0)]
    # Laminated DC bus: the lower (negative) plate feeds its terminal through a window in the upper one
    window = box(84.0, 102.0, f + 49.9, f + 54.0, -61.0, -35.0)
    film = box(-42.0, 88.0, f + 50.1, f + 51.1, -68.0, 68.0) - window
    bus = [fuse([bus[0], box(88.0, 92.0, f + 48.0, 213.0, -56.0, -40.0), cx(6.0, 91.0, 116.0, 206.0, -48.0)]),
           fuse([cut(bus[1], [window]), box(96.2, 100.0, f + 51.2, 213.0, 40.0, 56.0), cx(6.0, 99.0, 116.0, 206.0, 48.0)])]
    ferrite = [cx(15.0, 101.0, 112.0, 206.0, z, r_in=8.5) for z in (-48.0, 48.0)]
    nodes = [
        NodeSpec("InverterInternals", deflection_mm=0.15, angular_deflection_rad=0.25, parts=[
            MaterialPart("brushedCopper", tabs + straps + bus), MaterialPart("slotInsulation", [film])]),
        NodeSpec("InverterColdplate", parent_name="InverterInternals", parts=[MaterialPart("brushedCopper", substrates)]),
        NodeSpec("InverterSiCModules", parent_name="InverterInternals", parts=[MaterialPart("glassNylon", mods)]),
        NodeSpec("InverterCurrentSensors", parent_name="InverterInternals", parts=[MaterialPart("satinBlack", sensors + ferrite)]),
        NodeSpec("InverterCaps", parent_name="InverterInternals", parts=[MaterialPart("connectorGrey", [cap]), MaterialPart("glassNylon", [potting])]),
    ]
    return nodes + board_nodes()


def board_nodes() -> list[NodeSpec]:
    """Gate-driver board over the modules and control board over the capacitor, populated like production PCBs."""
    f = INVERTER_FLOOR
    y1, y2 = f + 24.0, f + 62.0
    holes1 = [(a, z) for a in (-122.0, -70.0) for z in (-26.0, 26.0)]
    gate = poly_y([(-132, -80), (-53, -80), (-53, 80), (-132, 80)], y1, y1 + 1.6, 3.0)
    gate = cut(gate, [rod((a, y1 - 1, z), (a, y1 + 3, z), 2.2) for a, z in holes1]
               + [rod((a, y1 - 1, b), (a, y1 + 3, b), 0.8) for z in (-52.0, 0.0, 52.0) for a, b in signal_pins(z)])
    holes2 = [(a, z) for a in (-28.0, 66.0) for z in (-74.0, 74.0)]
    control = poly_y([(-34, -80), (72, -80), (72, 80), (-34, 80)], y2, y2 + 1.6, 3.0)
    control = cut(control, [rod((a, y2 - 1, z), (a, y2 + 3, z), 2.2) for a, z in holes2])
    posts = [rod((a, f + 0.1, z), (a, y1 - 0.05, z), 3.2) for a, z in holes1] + [rod((a, f + 0.1, z), (a, y2 - 0.05, z), 3.6) for a, z in holes2]
    screws = bolts([(a, y1 + 1.6, z) for a, z in holes1] + [(a, y2 + 1.6, z) for a, z in holes2], Y, 4, "socket")
    chips, passives, magnets, gold, cans = [], [], [], [], []
    t = y1 + 1.6
    for z in (-52.0, 0.0, 52.0):
        for s in (-1, 1):
            chips.append(box(-108.0, -97.5, t, t + 2.4, z + s * 13.0 - 6.0, z + s * 13.0 + 6.0))  # isolated drivers
            gold += [box(-109.6 + k * 12.1, -108.0 + k * 12.1, t, t + 0.5, z + s * 13.0 - 5.4 + 1.55 * i, z + s * 13.0 - 4.9 + 1.55 * i) for k in (0, 1) for i in range(8)]
            magnets.append(box(-88.0, -76.0, t, t + 8.0, z + s * 12.0 - 7.0, z + s * 12.0 + 7.0))  # bias transformers
            passives += [box(-120.0 + 3.4 * i, -118.2 + 3.4 * i, t, t + 0.9, z + s * 8.0 - 0.6, z + s * 8.0 + 0.6) for i in range(3)]
            passives += [box(-71.0, -69.0, t, t + 1.6, z + s * 4.0 + 2.8 * i - 0.9, z + s * 4.0 + 2.8 * i + 0.9) for i in (0, s, 2 * s, 3 * s)]
    t = y2 + 1.6
    chips += [box(6.0, 30.0, t, t + 1.6, -12.0, 12.0), box(-24.0, -10.0, t, t + 1.4, -34.0, -20.0), box(40.0, 50.0, t, t + 1.2, 22.0, 32.0),
              box(-22.0, -14.0, t, t + 1.4, 24.0, 36.0), box(44.0, 54.0, t, t + 1.4, -46.0, -36.0)]
    for k in (0, 1):
        gold += [box(4.4 + k * 25.6, 6.0 + k * 25.6, t, t + 0.4, -10.8 + 1.4 * i, -10.2 + 1.4 * i) for i in range(16)]
        gold += [box(7.2 + 1.4 * i, 7.8 + 1.4 * i, t, t + 0.4, -13.6 + k * 25.6, -12.0 + k * 25.6) for i in range(16)]
    for i in range(10):
        passives.append(box(-4.0 + 4.6 * i, -2.0 + 4.6 * i, t, t + 0.9, 17.0, 18.2))
        passives.append(box(-4.0 + 4.6 * i, -2.0 + 4.6 * i, t, t + 0.9, -19.2, -18.0))
    cans += [rod((a, t, z), (a, t + 11.0, z), 4.8) for a, z in ((56.0, 4.0), (56.0, 15.0), (56.0, -7.0))]
    magnets += [box(-26.0, -12.0, t, t + 7.0, 46.0, 60.0), box(2.0, 14.0, t, t + 6.0, 46.0, 58.0)]
    headers = [box(-20.0, 24.0, t, t + 11.0, -76.0, -66.0) - box(-18.0, 22.0, t + 3, t + 12, -74.4, -67.6), box(28.0, 60.0, t, t + 7.0, 64.0, 72.0)]
    ribbon = [box(-52.0, -34.5, y2 - 0.8, y2 - 0.2, -20.0, 20.0), box(-53.0, -52.0, y1 + 2.0, y2 - 0.2, -20.0, 20.0)]
    return [
        NodeSpec("InverterGatePcb", parent_name="InverterInternals", parts=[
            MaterialPart("pcbGreen", [gate, control]), MaterialPart("warmBrass", posts), MaterialPart("zincPlated", screws),
            MaterialPart("connectorGrey", ribbon)]),
        NodeSpec("InverterPcbChips", parent_name="InverterGatePcb", parts=[
            MaterialPart("glassNylon", chips + headers), MaterialPart("machinedAluminum", gold + cans), MaterialPart("bronzeGuide", passives)]),
        NodeSpec("InverterPcbMagnetics", parent_name="InverterGatePcb", parts=[MaterialPart("signalYellow", magnets)]),
    ]


def cable_nodes() -> list[NodeSpec]:
    """Orange HV cables from the battery terminals on the motor flanks up into the inverter front wall."""
    x1 = INV[1] + 5.0
    cables, glands, rings = [], [], []
    for s in (-1, 1):
        elbow = (SIDE_BOSS[0], SIDE_BOSS[1], FEEDER_Z * s)
        run = bent_tube([(x1 + 14.0, 206.0, 48.0 * s), (x1 + 46.0, 206.0, 48.0 * s), (x1 + 46.0, 152.0, FEEDER_Z * s),
                         (elbow[0], 124.0, elbow[2]), (elbow[0], 70.0, elbow[2])], 26.0, 7.4)
        glands += [cx(11.6, x1 + 0.1, x1 + 14.0, 206.0, 48.0 * s, r_in=7.45), cx(13.5, x1 + 4.0, x1 + 9.0, 206.0, 48.0 * s, r_in=11.6)]
        rings.append(cx(10.4, x1 - 8.0, x1, 206.0, 48.0 * s, r_in=7.5))
        lugs = [rod((*SIDE_BOSS, s * (BOSS_Z + 0.1)), (*SIDE_BOSS, s * (BOSS_Z + 6.0)), 21.0), rod((*SIDE_BOSS, s * (BOSS_Z + 6.0)), (*SIDE_BOSS, s * 204.0), 15.5)]
        lugs += [rod((elbow[0], 24.0, elbow[2]), (elbow[0], 78.0, elbow[2]), 11.0), rod((elbow[0], 70.0, elbow[2]), (elbow[0], 84.0, elbow[2]), 9.0)]
        cables.append(fuse([run] + lugs))
    screws = bolts([(SIDE_BOSS[0] + 17.5 * math.cos(a), SIDE_BOSS[1] + 17.5 * math.sin(a), s * (BOSS_Z + 6.0)) for s in (-1, 1) for a in (0.8, 2.4, 3.9, 5.5)], Z, 4, "socket")
    fixed = []
    for i, b in enumerate(screws):
        fixed.append(b if i >= 4 else b.mirror(Plane.XY.offset(-BOSS_Z - 6.0)))
    # The cable on the opened side ends in a cut stub, otherwise its connector would float where the housing was
    parts = [MaterialPart("safetyOrangeHv", cables + rings), MaterialPart("machinedAluminum", glands)]
    removed = box(-300.0, 300.0, -300.0, 300.0, CABLE_CUT_Z, 300.0)
    nodes = _section("HvCables", parts, [MaterialPart("zincPlated", fixed)], removed, [])
    nodes[1].section_rules = [FaceRule("brushedCopper", "plane", (0, 0, CABLE_CUT_Z), Z)]
    return nodes
