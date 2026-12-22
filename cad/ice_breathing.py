"""Gas path of the 2.0 L inline-4: intake manifold, throttle, port injection, headers and turbocharger."""
from __future__ import annotations

import math

from cad_helpers import *  # noqa: F403
from export_utils import FaceRule, MaterialPart, NodeSpec, section_rules
from ice_castings import EXHAUST_PORT_Y, INTAKE_PORT_Y, section_box, section_twin
from ice_params import *  # noqa: F403

X = (1.0, 0.0, 0.0)
Y = (0.0, 1.0, 0.0)
Z = (0.0, 0.0, 1.0)

PLENUM_Y, PLENUM_Z = TB_CENTER_MM[1], TB_CENTER_MM[2]
TB_X = TB_CENTER_MM[0]
INJ_TIP = (269.0, 108.0)
INJ_RAIL = (338.0, 137.0)
# Where the vehicle exhaust starts, in engine coordinates (chassis X1040 Y680 Z-500 at display scale)
EXHAUST_OUT = (-262.0, 8.0, -188.7)
EXHAUST_OUT_DIR = (-0.514, -0.857, 0.0)


# --------------------------------------------------------------------------- intake
def _runner(c: float, grow: float) -> Part:
    """Oval-to-round intake runner from the head flange into the plenum."""
    stations = [
        ((262.0, 88.0 if grow < 0 else 92.0), (0.10, 0.995), 62.0, 30.0),
        ((264.5, 106.0), (0.20, 0.98), 60.0, 32.0),
        ((270.0, 128.0), (0.16, 0.987), 53.0, 39.0),
        ((270.5, 150.0), (-0.16, 0.987), 47.0, 43.0),
        ((262.0, 172.0), (-0.50, 0.866), 44.0, 44.0),
    ]
    faces = []
    for (y, z), (ny, nz), w, h in stations:
        w, h = w + 2 * grow, h + 2 * grow
        pl = Plane(origin=(c, y, z), z_dir=(0, ny, nz), x_dir=X)
        faces.append(pl * RectangleRounded(w, h, min(w, h) / 2 - 0.4))
    return loft(faces)


def intake_nodes() -> list[NodeSpec]:
    """Cast intake manifold with bellmouthed runners, drive-by-wire throttle body, sensors and port injection."""
    px0, px1 = -184.0, 178.0

    def plenum(off: float) -> Part:
        prof = [(PLENUM_Y - 42 + off, PLENUM_Z - 40 + off), (PLENUM_Y + 42 - off, PLENUM_Z - 40 + off),
                (PLENUM_Y + 42 - off, PLENUM_Z + 40 - off), (PLENUM_Y - 42 + off, PLENUM_Z + 40 - off)]
        body = poly_x(prof, px0 + off, px1 - off, 33.0 - off)
        ends = [e for e in body.edges() if abs(abs(e.center().X - (px0 + px1) / 2) - (px1 - px0) / 2 + off) < 0.01]
        return try_fillet(body, ends, (14.0 - off, 8.0, 4.0))

    shell = [plenum(0.0)]
    for x in (-96.0, 0.0, 96.0):
        shell.append(poly_x([(PLENUM_Y - 45, PLENUM_Z - 43), (PLENUM_Y + 45, PLENUM_Z - 43),
                             (PLENUM_Y + 45, PLENUM_Z + 43), (PLENUM_Y - 45, PLENUM_Z + 43)], x - 2.5, x + 2.5, 35.0))
    for c in CYL_X_MM:
        shell.append(_runner(c, 3.6))
        shell.append(poly_z([(c - 38, 242), (c + 38, 242), (c + 38, 282), (c - 38, 282)], 88.3, 98.0, 16.0))
        for ox, oy in ((-44.0, 10.0), (44.0, -8.0)):
            shell.append(rod((c + ox, INTAKE_PORT_Y + oy, 88.3), (c + ox, INTAKE_PORT_Y + oy, 98.0), 9.0))
        boss_top = tuple(a + 15.0 * b for a, b in zip((c, *INJ_TIP), INJ_DIR))
        shell.append(rod((c, INJ_TIP[0] - 4, INJ_TIP[1] - 2), boss_top, 12.0))
    shell.append(box(-150.0, 150.0, 257.0, 264.0, 88.3, 95.5))
    shell.append(poly_x([(PLENUM_Y - 46, PLENUM_Z - 46), (PLENUM_Y + 46, PLENUM_Z - 46), (PLENUM_Y + 46, PLENUM_Z + 46),
                         (PLENUM_Y - 46, PLENUM_Z + 46)], px1 - 4.0, px1 + 10.0, 14.0))
    shell.append(rod((-150.0, PLENUM_Y + 30, PLENUM_Z), (-150.0, PLENUM_Y + 47.0, PLENUM_Z), 13.0))  # MAP boss
    shell.append(rod((0.0, PLENUM_Y - 40, PLENUM_Z - 18), (0.0, PLENUM_Y - 52, PLENUM_Z - 18), 12.0))  # brace foot
    body = fuse(shell)
    cuts = [plenum(4.0), cx(32.5, px1 - 10, px1 + 12, PLENUM_Y, PLENUM_Z)]
    for c in CYL_X_MM:
        cuts.append(_runner(c, 0.0))
        cuts.append(rod((c, *INJ_TIP), tuple(a + 40.0 * b for a, b in zip((c, *INJ_TIP), INJ_DIR)), 7.6))
    body = cut(body, cuts)
    # Radiused velocity stacks inside the plenum
    trumpets = []
    d = Vector(0, -0.50, 0.866)
    for c in CYL_X_MM:
        pl = Plane(origin=(c, 262.0, 172.0), z_dir=d, x_dir=X)
        horn = revolve(Plane.XZ * Polygon((21.8, -3.0), (25.4, -3.0), (25.4, 5.0), (28.5, 10.0), (33.0, 11.5), (33.0, 13.0),
                                          (27.0, 12.2), (23.0, 8.0), (21.8, 3.0), align=None), axis=Axis.Z)
        trumpets.append(pl * horn)
    trumpets = [t - body for t in trumpets]
    trumpets = [split_solids(t)[0] for t in trumpets]
    flange_pts = [(c + ox, INTAKE_PORT_Y + oy, 98.0) for c in CYL_X_MM for ox, oy in ((-44.0, 10.0), (44.0, -8.0))]
    brace = poly_x([(PLENUM_Y - 53, PLENUM_Z - 28), (158.0, 70.2), (132.0, 70.2), (132.0, 82.0), (140.0, 84.0),
                    (PLENUM_Y - 53, PLENUM_Z - 6)], -2.25, 2.25, 1.5)
    rules = [FaceRule("machinedAluminum", "plane", (0, 0, 88.3), Z), FaceRule("machinedAluminum", "plane", (0, 0, 98.0), Z),
             FaceRule("machinedAluminum", "plane", (px1 + 10, 0, 0), X)]

    # Drive-by-wire throttle body
    y, z = PLENUM_Y, PLENUM_Z
    tb0, tb1 = px1 + 10.2, 238.0
    tb = fuse([
        poly_x([(y - 44, z - 44), (y + 44, z - 44), (y + 44, z + 44), (y - 44, z + 44)], tb0, tb0 + 9.0, 13.0),
        cx(38.5, tb0, tb1, y, z), cx(37.0, tb1 - 0.1, tb1 + 10.0, y, z), cx(39.0, tb1 + 7.0, tb1 + 10.0, y, z),
        rod((TB_X, y - 50, z), (TB_X, y + 48, z), 10.0),
        poly_y([(tb0 + 3, z - 34), (tb1 - 3, z - 34), (tb1 - 3, z + 22), (tb0 + 3, z + 22)], y + 40.0, y + 52.0, 9.0),
    ])
    tb = cut(tb, [cx(32.0, tb0 - 1, tb1 + 12, y, z), rod((TB_X, y - 45, z), (TB_X, y + 60, z), 4.6)])
    gear_cover = poly_y([(tb0 + 2, z - 35), (tb1 - 2, z - 35), (tb1 - 2, z + 23), (tb0 + 2, z + 23)], y + 52.1, y + 64.0, 10.0)
    gear_cover = try_fillet(gear_cover, gear_cover.edges().group_by(Axis.Y)[-1], (4.0, 2.0))
    motor = rod((TB_X, y + 10.0, z - 58.0), (TB_X, y + 52.0, z - 58.0), 17.0)
    motor = fuse([motor, box(TB_X - 14, TB_X + 14, y + 52.1, y + 60, z - 72, z - 30)]) - gear_cover
    motor = split_solids(motor)[0]
    tb_plug = [box(tb1 - 2.0, tb1 + 12.0, y + 54, y + 63, z - 20, z + 6)]
    tb_bolts = bolts([(tb0 + 9.0, y + a * 36, z + b * 36) for a in (-1, 1) for b in (-1, 1)], X, 6)
    hose = cx(43.0, tb1 + 10.4, tb1 + 46.0, y, z, r_in=39.1)
    clamps = [cx(44.2, tb1 + a, tb1 + a + 9.0, y, z, r_in=43.05) for a in (14.0, 34.0)]
    clamps += [box(tb1 + a + 0.5, tb1 + a + 8.5, y + 43.5, y + 50.0, z - 9, z + 9) for a in (14.0, 34.0)]
    manifold = NodeSpec("IntakeManifold", deflection_mm=0.3, angular_deflection_rad=0.25, parts=[
        MaterialPart("castAluminum", split_solids(body)[:1], rules),
        MaterialPart("machinedAluminum", trumpets),
        MaterialPart("dieCastAluminum", [tb], [FaceRule("machinedAluminum", "cyl", radius=32.0, normal=X)]),
        MaterialPart("glassNylon", [gear_cover]),
        MaterialPart("satinBlack", [motor]),
        MaterialPart("connectorGrey", tb_plug),
        MaterialPart("matteCarbonRubber", [hose]),
        MaterialPart("zincPlated", bolts(flange_pts, Z, 8) + tb_bolts + clamps + [brace]),
    ])
    twin = section_twin(manifold)

    plate = rod((TB_X, y, z), (TB_X + 0.001, y, z), 31.85)
    plate = cx(31.85, TB_X - 1.1, TB_X + 1.1, y, z)
    shaft = rod((TB_X, y - 44.0, z), (TB_X, y + 51.0, z), 4.5) - box(TB_X - 1.12, TB_X + 1.12, y - 31.9, y + 31.9, z - 5, z + 5)
    screws = [s for s in bolts([(TB_X + 4.4, y + o, z) for o in (-14.0, 14.0)], X, 3, "socket")]
    throttle = NodeSpec("ThrottlePlate", pivot_mm=(TB_X, y, z), deflection_mm=0.1, angular_deflection_rad=0.15, parts=[
        MaterialPart("brightMagnet", [plate]), MaterialPart("groundSteel", [shaft] + screws)])

    map_y = PLENUM_Y + 47.05
    sensors = NodeSpec("IntakeSensors", parent_name="IntakeManifold", deflection_mm=0.2, parts=[
        MaterialPart("glassNylon", [
            fuse([rod((-150, map_y, z), (-150, map_y + 7, z), 11.0), box(-168, -132, map_y + 7, map_y + 22, z - 13, z + 13)])]),
        MaterialPart("connectorGrey", [box(-131.9, -118, map_y + 8, map_y + 20, z - 8, z + 8)]),
        MaterialPart("zincPlated", bolts([(-161.0, map_y + 22, z - 8)], Y, 5)),
    ])
    return [manifold, twin, throttle, sensors] + _fuel_nodes()


_L = math.dist(INJ_TIP, INJ_RAIL)
INJ_DIR = (0.0, (INJ_RAIL[0] - INJ_TIP[0]) / _L, (INJ_RAIL[1] - INJ_TIP[1]) / _L)


def _fuel_nodes() -> list[NodeSpec]:
    """Billet port-fuel rail, four EV14-style injectors and their connectors."""
    def on_axis(c: float, l: float, r0: float, l1: float, r1: float | None = None) -> Part:
        a = tuple(p + l * q for p, q in zip((c, *INJ_TIP), INJ_DIR))
        b = tuple(p + l1 * q for p, q in zip((c, *INJ_TIP), INJ_DIR))
        return rod(a, b, r0) if r1 is None else taper(a, b, r0, r1)

    ry, rz = INJ_RAIL
    rail = fuse([cx(11.0, -168.0, 176.0, ry, rz), box(-162, 170, ry - 8, ry + 8, rz - 10.8, rz + 10.8)]
                + [on_axis(c, _L - 24.0, 11.5, _L) for c in CYL_X_MM])
    rail = cut(rail, [cx(6.0, -160, 170, ry, rz)] + [on_axis(c, _L - 25.0, 8.05, _L - 8.0) for c in CYL_X_MM])
    brackets = []
    for x in (-96.0, 0.0, 96.0):
        brackets.append(poly_x([(ry - 8.1, rz - 9), (ry - 8.1, rz + 6), (300.0, 116.0), (274.0, 107.0), (274.0, 98.1), (264.1, 98.1),
                                (264.1, 95.6), (286.0, 95.6), (303.0, 106.0)], x - 7.0, x + 7.0))
    inj_steel, inj_body, rings, plugs = [], [], [], []
    for c in CYL_X_MM:
        inj_steel += [on_axis(c, 2.0, 4.2, 15.2), on_axis(c, 46.1, 6.6, _L - 17.0)]
        inj_body += [fuse([on_axis(c, 15.3, 9.6, 34.0), on_axis(c, 34.0, 9.6, 38.0, 6.8), on_axis(c, 38.0, 6.8, 46.0)])]
        rings += [on_axis(c, 5.0, 7.5, 9.0) - on_axis(c, 4.0, 4.25, 10.0), on_axis(c, _L - 16.9, 7.9, _L - 12.0)]
        pl = Plane(origin=tuple(p + 26.0 * q for p, q in zip((c, *INJ_TIP), INJ_DIR)), z_dir=INJ_DIR, x_dir=X)
        plugs.append(pl * Pos(22.9, 0, 6.0) * Box(26.0, 12.0, 10.0))  # connector points to the engine front
    fuel = NodeSpec("FuelSystem", deflection_mm=0.15, angular_deflection_rad=0.25, parts=[
        MaterialPart("anodizedRed", [rail]),
        MaterialPart("zincPlated", [b - rail for b in brackets] + bolts([(x, ry + 8.0, rz) for x in (-96.0, 0.0, 96.0)], Y, 6)),
        MaterialPart("groundSteel", inj_steel),
        MaterialPart("glassNylon", inj_body),
        MaterialPart("matteCarbonRubber", rings),
        MaterialPart("blackOxide", [
            fuse([cx(8.0, 176.05, 186.0, ry, rz), extrude(Plane.YZ.offset(178) * Pos(ry, rz) * RegularPolygon(10.0, 6), amount=6.0)]),
            tube([(186.05, ry, rz), (206.0, ry + 2, rz), (224.0, ry - 12, rz + 12), (228.0, ry - 60, rz + 6)], 5.0, 3.6),
        ]),
        MaterialPart("machinedAluminum", [cx(12.0, -192.0, -168.05, ry, rz)]),
    ])
    plug_node = NodeSpec("FuelInjectorPlugs", parent_name="FuelSystem", deflection_mm=0.2, parts=[
        MaterialPart("connectorGrey", plugs)])
    return [fuel, plug_node]


# --------------------------------------------------------------------------- naturally aspirated header
def _port_flange(c: float) -> Part:
    pad = poly_z([(c - 34, 231), (c + 34, 231), (c + 34, 269), (c - 34, 269)], -97.5, -88.3, 16.0)
    ears = [rod((c + ox, EXHAUST_PORT_Y + oy, -97.5), (c + ox, EXHAUST_PORT_Y + oy, -88.3), 9.0) for ox, oy in ((-44.0, 10.0), (44.0, -8.0))]
    slot = poly_z([(c - 25, 238), (c + 25, 238), (c + 25, 262), (c - 25, 262)], -99, -87, 11.9)
    return cut(fuse([pad] + ears), [slot])


def _port_transition(c: float, r: float, z1: float, grow: float) -> Part:
    """Oval port to round tube, lofted from the flange face to ``z1``."""
    pl0 = Plane(origin=(c, EXHAUST_PORT_Y, -97.45), z_dir=(0, 0, -1), x_dir=X)
    pl1 = Plane(origin=(c, EXHAUST_PORT_Y, z1), z_dir=(0, 0, -1), x_dir=X)
    d = 2 * (r + grow)
    return loft([pl0 * RectangleRounded(50 + 2 * grow, 24 + 2 * grow, 11.8 + grow), pl1 * RectangleRounded(d, d, d / 2 - 0.15)])


def _port_studs() -> list[Shape]:
    return bolts([(c + ox, EXHAUST_PORT_Y + oy, -97.5) for c in CYL_X_MM for ox, oy in ((-44.0, 10.0), (44.0, -8.0))], (0, 0, -1), 8, "stud")


def ex_(x: float, down: Vector, rise: float) -> float:
    """X of a point ``rise`` mm above the collector entry, back along the collector axis."""
    return x - down.X / down.Y * -rise if down.Y else x


def header_nodes() -> list[NodeSpec]:
    """Equal-ish length 4-into-1 tubular stainless header with merge collector and O2 sensor."""
    r, wall = 20.0, 1.6
    cxm, cym, czm = -85.0, 158.0, -190.0
    o = 21.0
    down = Vector(-0.18, -0.984, 0).normalized()
    entry = {0: (cxm - o, czm - o), 1: (cxm + o, czm - o), 2: (cxm + o, czm + o), 3: (cxm - o, czm + o)}
    top = cym + 34.0
    mids = {
        0: [(144.0, 250.0, -150.0), (80.0, 250.0, czm - o - 2), (ex_(cxm - o, down, 86.0), cym + 88.0, czm - o)],
        1: [(48.0, 250.0, -152.0), (12.0, top + 8.0, czm - o + 4), (ex_(cxm + o, down, 38.0), top + 4.0, czm - o)],
        2: [(-48.0, 250.0, -136.0), (ex_(cxm + o, down, 46.0), cym + 46.0, czm + o)],
        3: [(-144.0, 250.0, -134.0), (ex_(cxm - o, down, 40.0), cym + 40.0, czm + o)],
    }
    bend = {0: 36.0, 1: 34.0, 2: 23.0, 3: 21.5}
    tubes, collars = [], []
    for i, c in enumerate(CYL_X_MM):
        ex, ez = entry[i]
        pts = [(c, EXHAUST_PORT_Y, -112.1)] + mids[i] + [(ex, cym, ez)]
        tubes.append(bent_tube(pts, bend[i], r, r - wall))
        collars.append(_port_transition(c, r - wall, -112.0, wall) - _port_transition(c, r - wall, -112.0, 0.0))
    # Merge collector: four-lobe entry lofted into a single 54 mm outlet
    base = Vector(cxm, cym - 0.1, czm)
    pl0 = Plane(origin=base, z_dir=(0, -1, 0), x_dir=X)
    outlet_c = base + down * 62.0
    pl1 = Plane(origin=outlet_c, z_dir=down, x_dir=Vector(0.984, -0.18, 0))
    outer = loft([pl0 * RectangleRounded(2 * (o + r) + 2, 2 * (o + r) + 2, r), pl1 * RectangleRounded(57.0, 57.0, 28.3)])
    inner = loft([pl0 * RectangleRounded(2 * (o + r) - 2, 2 * (o + r) - 2, r - 2), pl1 * RectangleRounded(53.0, 53.0, 26.3)])
    collector = outer - inner
    end = Vector(*EXHAUST_OUT)
    lead_in = end - Vector(*EXHAUST_OUT_DIR) * 52.0
    p1 = outlet_c + down * 44.0
    out = bent_tube([tuple(outlet_c + down * 0.1), tuple(p1), tuple(lead_in), tuple(end)], 48.0, 28.0, 26.3)
    vb = end + Vector(*EXHAUST_OUT_DIR) * -8.0
    band = rod(tuple(vb), tuple(end), 33.5, 28.05)
    o2 = [rod((-93.0, 118.0, -219.0), (-91.0, 121.0, -231.0), 8.0),
          rod((-91.0, 121.0, -231.05), (-86.0, 128.0, -258.0), 6.0)]
    hexa = Plane(origin=(-91.0, 121.0, -231.05), z_dir=(0.18, 0.25, -0.95)) * extrude(RegularPolygon(11.0, 6), amount=7.0)
    o2 = [o2[0] - collector, o2[1] - hexa, hexa]
    o2 = [split_solids(s)[0] for s in o2]
    lead = tube([(-85.9, 128.2, -258.4), (-78.0, 140.0, -276.0), (-60.0, 160.0, -270.0), (-40.0, 190.0, -240.0)], 2.6)
    return [NodeSpec("ExhaustHeader", deflection_mm=0.2, angular_deflection_rad=0.16, parts=[
        MaterialPart("stainlessHeader", [_port_flange(c) for c in CYL_X_MM] + collars + tubes + [collector, out]),
        MaterialPart("groundSteel", [band] + o2),
        MaterialPart("brushedCopper", _port_studs()),
        MaterialPart("matteCarbonRubber", [lead]),
    ])]


# --------------------------------------------------------------------------- turbocharger
COMP_R_IN, COMP_R_OUT = 21.5, 28.0  # 43/56 mm compressor
TURB_R_IN, TURB_R_OUT = 22.5, 25.0  # 50/45 mm turbine
COMP_X, TURB_X = 28.0, -29.0  # wheel back faces, relative to the pivot


def _compressor_wheel() -> Part:
    """6 full + 6 splitter blades, 38 deg backsweep, bored and nutted hub."""
    length = 25.0

    def hub(t: float) -> V2:
        a = t * math.pi / 2
        return COMP_X + 1.2 + length * (1 - math.sin(a)) ** 1.15, 7.2 + (COMP_R_OUT - 7.2) * (1 - math.cos(a)) ** 1.25

    def shroud(t: float) -> V2:
        a = t * math.pi / 2
        return COMP_X + 4.6 + (length - 4.0) * (1 - math.sin(a)) ** 0.95, COMP_R_IN + (COMP_R_OUT - COMP_R_IN) * (1 - math.cos(a)) ** 1.4

    def theta(t: float, h: float) -> float:
        inducer = -math.radians(48.0 + 14.0 * h) * (1 - (1 - t) ** 2.0) * 0.72
        sweep_back = -math.radians(34.0) * max(0.0, t - 0.42) ** 1.6 / 0.58**1.6
        return inducer + sweep_back

    def thick(t: float, h: float) -> float:
        return (1.5 - 0.8 * h) * (1.0 if 0.03 < t < 0.97 else 0.75)

    pts = [hub(i / 14) for i in range(15)]
    prof = [(COMP_X, 4.0), (COMP_X, COMP_R_OUT)] + [(x, r) for x, r in reversed(pts)] + [(pts[0][0] + 2.0, 6.6), (pts[0][0] + 2.0, 4.0)]
    body = [revolve_x(prof)]
    for i in range(6):
        for start, off in ((0.0, 0.0), (0.34, math.pi / 6)):
            ph = i * math.pi / 3 + off
            bl = blade(lambda t: (hub(t)[0] - 0.25, hub(t)[1] - 0.6), shroud, lambda t, h, ph=ph: ph + theta(t, h), thick, start, 1.0, 8)
            body.append((Part() + bl) & cx(COMP_R_OUT - 0.04, COMP_X - 1, COMP_X + 40))
    return fuse(body)


def _turbine_wheel() -> Part:
    """11-blade Inconel radial turbine with scalloped back-disc and cast hex nose."""
    length = 23.0

    def hub(t: float) -> V2:  # t = 0 inlet tip, 1 = exducer
        a = t * math.pi / 2
        return TURB_X - 1.6 - length * (1 - math.cos(a)) ** 1.05, 8.0 + (TURB_R_OUT - 8.0) * (1 - math.sin(a)) ** 1.25

    def shroud(t: float) -> V2:
        a = t * math.pi / 2
        return TURB_X - 7.6 - (length - 6.5) * (1 - math.cos(a)) ** 0.9, TURB_R_IN + (TURB_R_OUT - TURB_R_IN) * (1 - math.sin(a)) ** 1.4

    def theta(t: float, h: float) -> float:
        return -math.radians(46.0 + 12.0 * h) * max(0.0, t - 0.25) ** 1.9 / 0.75**1.9

    def thick(t: float, h: float) -> float:
        return 2.2 - 1.1 * h

    pts = [hub(i / 14) for i in range(15)]
    prof = [(TURB_X, 0.0), (TURB_X, TURB_R_OUT)] + pts + [(pts[-1][0] - 5.0, 6.0), (pts[-1][0] - 5.0, 0.0)]
    body = [revolve_x(prof)]
    n = 11
    for i in range(n):
        ph = 2 * math.pi * i / n
        bl = blade(lambda t: (hub(t)[0] + 0.3, hub(t)[1] - 0.7), shroud, lambda t, h, ph=ph: ph + theta(t, h), thick, 0.0, 1.0, 8)
        body.append((Part() + bl) & cx(TURB_R_OUT - 0.04, TURB_X - 40, TURB_X + 1))
    wheel = fuse(body)
    scallops = []
    for i in range(n):
        a = 2 * math.pi * (i + 0.5) / n
        scallops.append(cx(5.2, TURB_X - 3.4, TURB_X + 1, (TURB_R_OUT + 2.2) * math.cos(a), (TURB_R_OUT + 2.2) * math.sin(a)))
    return cut(wheel, scallops)


def _scroll(x_wall: float, side: float, r0: float, radii: tuple[float, float], start_deg: float, sweep_deg: float, grow: float) -> Part:
    """Overhung volute: circular sections tangent to the diffuser wall whose radius varies around the wheel."""
    n = 12
    st = []
    for i in range(n + 1):
        u = i / n
        a = math.radians(start_deg + sweep_deg * u)
        r = radii[0] + (radii[1] - radii[0]) * u
        rc, xc = r0 + r, x_wall + side * r
        st.append(((xc, rc * math.cos(a), rc * math.sin(a)), (0.0, -math.sin(a), math.cos(a)), r + grow))
    return loft_circles(st)


def turbo_nodes() -> list[NodeSpec]:
    """Journal-bearing turbocharger, cast log manifold, downpipe, charge pipe, wastegate and oil lines."""
    at = Pos(*TURBO_PIVOT_MM)
    px, py, pz = TURBO_PIVOT_MM

    # --- rotating assembly
    shaft = fuse([cx(4.0, TURB_X + 0.1, 53.5), cx(8.0, TURB_X + 0.05, TURB_X + 9.0)])
    nut = extrude(Plane.YZ.offset(56.3) * RegularPolygon(5.2, 6), amount=6.0) - cx(3.98, 50, 60)
    thread = cx(3.95, 53.5, 63.5)
    wheel = _compressor_wheel() - cx(4.02, 0, 80)
    wheel_node = NodeSpec("TurboWheel", pivot_mm=TURBO_PIVOT_MM, deflection_mm=0.06, angular_deflection_rad=0.2, parts=[
        MaterialPart("cncBillet", [at * wheel]),
        MaterialPart("turbineInconel", [at * _turbine_wheel()]),
        MaterialPart("mirrorSteel", [at * shaft, at * thread]),
        MaterialPart("blackOxide", [at * nut]),
    ])

    # --- centre housing
    chra = revolve_x([(-27.0, 9.0), (-27.0, 34.0), (-20.0, 34.0), (-17.0, 22.0), (9.0, 22.0), (14.0, 30.0), (21.6, 30.0), (21.6, 9.0)], radius=1.6)
    chra = fuse([chra, box(-13, 7, 16, 31.0, -13, 13), box(-14, 8, -33.0, -16, -15, 15)]) - cx(9.0, -30, 30)
    chra = cut(chra, [rod((-3, 40, 0), (-3, 10, 0), 2.6), rod((-3, -40, 0), (-3, -10, 0), 7.5)])
    backplate = cx(50.0, 21.7, 26.9, r_in=9.0)

    # --- compressor cover: scroll grows with rotation (+X), discharge points straight down on the block side
    c_wall, c_r0 = 28.4, 40.0
    c_x = c_wall + 14.5
    outer = _scroll(c_wall, 1.0, c_r0, (4.0, 14.5), 90 - 335, 335, 3.4)
    inner = _scroll(c_wall, 1.0, c_r0, (4.0, 14.5), 90 - 335, 335, 0.0)
    rc_end = c_r0 + 14.5
    snout_y = -46.0
    disch_o = rod((c_x, 0.2, rc_end), (c_x, snout_y, rc_end), 17.9)
    disch_i = rod((c_x, 0.3, rc_end), (c_x, snout_y - 1, rc_end), 14.5)
    bead = rod((c_x, snout_y, rc_end), (c_x, snout_y + 4, rc_end), 19.4)
    cover = fuse([
        outer, disch_o, bead, cx(50.0, 27.0, 35.0),
        revolve_x([(30, 10), (30, 44), (40, 42), (56, 31), (88, 31), (88, 33.5), (93, 33.5), (93, 10)], radius=1.0),
    ])
    contour = [(26.9, 0.0), (26.9, 46.8), (31.6, 46.8), (33.0, 28.3), (33.35, 26.95), (34.2, 25.7), (35.6, 24.65), (39.4, 23.05), (44.6, 22.15), (54.0, 21.85), (70.0, 24.5),
               (93.5, 28.0), (93.5, 0.0)]
    cover = cut(cover, [inner, disch_i, revolve_x(contour)])

    # --- turbine housing: scroll shrinks with rotation, inlet flange faces up toward the manifold
    t_wall, t_r0 = -29.0, 32.0
    t_x = t_wall - 14.0
    t_outer = _scroll(t_wall, -1.0, t_r0, (14.0, 4.0), 90, 330, 4.5)
    t_inner = _scroll(t_wall, -1.0, t_r0, (14.0, 4.0), 90, 330, 0.0)
    t_rc = t_r0 + 14.0
    fl_y = 42.0
    inlet_o = rod((t_x, -0.2, t_rc), (t_x, fl_y - 9, t_rc), 18.5)
    inlet_i = rod((t_x, -0.3, t_rc), (t_x, fl_y + 1, t_rc), 14.0)
    t25 = [(-34, -23), (34, -23), (34, 24), (-34, 24)]
    flange = poly_y([(t_x + a, t_rc + b) for a, b in t25], fl_y - 10, fl_y, 9.0)
    turbine = fuse([
        t_outer, inlet_o, flange, cx(37.0, -44.0, -27.2),
        revolve_x([(-34, 10), (-34, 36), (-46, 35), (-58, 30.5), (-66, 30.5), (-66, 36.0), (-71, 36.0), (-71, 10)], radius=1.0),
        rod((-52.0, 14, -30), (-52.0, 36, -30), 9.0), cx(6.5, -58.5, -48.0, 40.0, -34.0),
    ])
    t_contour = [(-27.1, 0.0), (-27.1, 25.8), (-30.2, 25.8), (-30.2, 37.0), (-36.6, 37.0), (-36.8, 25.7), (-39.5, 24.3), (-46.0, 22.95), (-56.0, 22.9), (-71.5, 27.5), (-71.5, 0.0)]
    turbine = cut(turbine, [t_inner, inlet_i, revolve_x(t_contour)])
    clamp = [cx(40.5, -29.5, -21.5, r_in=34.3), cx(53.5, 21.0, 30.0, r_in=50.05)]
    clamp += [box(-30.0, -21.0, 40.0, 48.0, -7.0, 7.0), box(20.5, 30.5, 53.0, 60.0, -7.0, 7.0)]
    clamp = [clamp[0], clamp[1], clamp[2] - clamp[0], clamp[3] - clamp[1]]
    # cut the V-band away where the scroll discharge leaves the housing
    clamp[1] = split_solids(clamp[1] - cover)[0]
    clamp[0] = split_solids(clamp[0] - turbine)[0]

    # --- wastegate actuator, rod and flapper lever
    wy, wz = 58.0, -44.0
    can = revolve_x([(46, 0), (46, 19), (49, 22), (58, 22), (59, 24), (61.5, 24), (62.5, 22), (72, 20.5), (76, 14), (76, 0)], wy, wz, 0.8)
    act_rod = cx(3.0, -58.5, 45.9, wy, wz)
    lever = capsule_like((wy, wz), (40.0, -34.0), -63.0, -58.6)
    bracket = poly_x([(wy - 10, wz - 10), (wy + 10, wz - 10), (wy + 10, wz + 10), (24.0, -26.0), (24.0, -38.0)], 41.0, 45.9) - act_rod
    bracket = split_solids(bracket - cover)[0]
    nipple = rod((68.0, wy + 18, wz), (68.0, wy + 34, wz), 3.0)

    # --- cast log manifold and flange stack
    fx, fy, fz = px + t_x, py + fl_y, pz + t_rc
    m_flange = poly_y([(fx + a, fz + b) for a, b in t25], fy + 1.6, fy + 11.0, 9.0)
    gasket = poly_y([(fx + a, fz + b) for a, b in t25], fy + 0.1, fy + 1.5, 9.0) - rod((fx, fy - 5, fz), (fx, fy + 5, fz), 14.5)
    log_y = EXHAUST_PORT_Y

    def log_core(r: float, r_stub: float, z_port: float, y_low: float) -> list[Part]:
        """Outer runners and plenum log as one bend, two T-stubs and the drop to the turbine flange."""
        return [
            bent_tube([(144.0, log_y, z_port), (144.0, log_y, fz), (-144.0, log_y, fz), (-144.0, log_y, z_port)], 24.0, r),
            rod((48.0, log_y, z_port), (48.0, log_y, fz), r_stub), rod((-48.0, log_y, z_port), (-48.0, log_y, fz), r_stub),
            taper((fx, log_y, fz), (fx, y_low, fz), r + 0.6, r_stub + 0.3),
        ]

    m_out = log_core(18.5, 17.8, -112.0, fy + 9.0) + [_port_flange(c) for c in CYL_X_MM] + [m_flange]
    m_out += [_port_transition(c, 14.0, -114.0, 4.4) for c in CYL_X_MM]
    m_in = log_core(14.2, 13.6, -112.0, fy + 1.0) + [_port_transition(c, 14.0, -114.0, 0.0) for c in CYL_X_MM]
    m_body = fuse(m_out)
    m_body = cut(m_body, m_in)
    fl_bolts = bolts([(fx + a, fy + 11.0, fz + b) for a in (-26.5, 26.5) for b in (-15.5, 16.5)], Y, 9, "stud")
    manifold = NodeSpec("TurboManifold", deflection_mm=0.25, angular_deflection_rad=0.25, parts=[
        MaterialPart("nodularIron", split_solids(m_body)[:1], [
            FaceRule("machinedAluminum", "plane", (0, 0, -88.3), Z)]),
        MaterialPart("mlsGasket", [gasket]),
        MaterialPart("brushedCopper", _port_studs() + fl_bolts),
    ])

    # --- downpipe to the vehicle exhaust
    d0 = (px - 71.2, py, pz)
    out_lead = Vector(*EXHAUST_OUT) - Vector(*EXHAUST_OUT_DIR) * 60.0
    down = bent_tube([d0, (px - 128.0, py, pz), tuple(out_lead), EXHAUST_OUT], 60.0, 30.0, 28.0)
    vb = [cx(38.5, px - 74.5, px - 67.0, py, pz, r_in=36.05), box(px - 75.5, px - 66.0, py - 46.5, py - 37.0, pz - 7, pz + 7)]
    vb[1] = vb[1] - vb[0]
    vb[0] = vb[0] - down
    vb = [split_solids(v)[0] for v in vb]

    housing = NodeSpec("TurboHousing", deflection_mm=0.2, angular_deflection_rad=0.2, parts=[
        MaterialPart("nodularIron", [at * chra, at * split_solids(turbine)[0]], [
            FaceRule("machinedAluminum", "plane", (0, py + fl_y, 0), Y)]),
        MaterialPart("stainlessHeader", [down]),
        MaterialPart("groundSteel", [at * c for c in clamp] + vb),
    ])
    compressor = NodeSpec("TurboCompressor", parent_name="TurboHousing", deflection_mm=0.15, angular_deflection_rad=0.18, parts=[
        MaterialPart("castAluminum", [at * split_solids(cover)[0]], [
            FaceRule("machinedAluminum", "plane", (px + 93.0, 0, 0), X)]),
        MaterialPart("machinedAluminum", [at * backplate]),
    ])
    wastegate = NodeSpec("TurboWastegate", parent_name="TurboHousing", deflection_mm=0.15, angular_deflection_rad=0.2, parts=[
        MaterialPart("zincYellow", [at * can]),
        MaterialPart("groundSteel", [at * act_rod, at * lever, at * bracket]),
        MaterialPart("brushedCopper", [at * nipple]),
    ])
    # --- oil feed (braided), drain and charge pipe
    feed = tube([(px - 3, py + 33.0, pz), (px - 3, py + 52.0, pz + 2), (px + 14.0, py + 58.0, pz + 36), (px + 30.0, py + 10.0, pz + 88.0),
                 (px + 34.0, 60.0, -100.0)], 3.4)
    drain = tube([(px - 3, py - 35.0, pz), (px - 3, py - 62.0, pz + 2), (px - 8, 74.0, -146.0), (px - 10.0, 44.0, -100.5)], 9.5, 7.6)
    charge = bent_tube([(px + c_x, py + snout_y - 1.0, pz + rc_end), (px + c_x, 20.0, pz + rc_end), (-38.0, -56.0, -158.0),
                        (-102.0, -75.0, -164.0)], 42.0, 19.0, 17.0)
    hose_c = [rod((px + c_x, py + snout_y - 0.9, pz + rc_end), (px + c_x, py + snout_y + 14.0, pz + rc_end), 22.0, 19.5)]
    fittings = [box(px - 14, px + 8, py + 31.1, py + 36.0, pz - 12, pz + 12) - feed, box(px - 15, px + 9, py - 38.0, py - 33.1, pz - 14, pz + 14) - drain]
    oil = NodeSpec("TurboOilFeed", parent_name="TurboHousing", deflection_mm=0.2, angular_deflection_rad=0.25, parts=[
        MaterialPart("brightMagnet", [feed]),
        MaterialPart("groundSteel", [drain] + [split_solids(f)[0] for f in fittings]),
        MaterialPart("machinedAluminum", [charge]),
        MaterialPart("rossoCaliper", hose_c),
    ])
    nodes = [manifold, housing, compressor, wastegate, oil, wheel_node]
    # Quarter section through both scrolls (outboard, above the shaft) for the museum cutaway
    tool = box(px - 72.0, px + 95.0, py, py + 120.0, pz - 120.0, pz)
    rules = section_rules(((0, py, 0), Y), ((0, 0, pz), Z))
    for full in (housing, compressor):
        parts = []
        for p in full.parts:
            kept = []
            for sh in p.shapes:
                res = sh - tool
                kept += [s for s in res.solids() if s.volume > 1.0]
            if kept:
                parts.append(MaterialPart(p.role, kept, p.face_rules))
        nodes.append(NodeSpec(f"{full.name}_Section", deflection_mm=full.deflection_mm, angular_deflection_rad=full.angular_deflection_rad,
                              parts=parts, section_rules=rules, in_step=False))
    return nodes


def capsule_like(p0: V2, p1: V2, x0: float, x1: float, r: float = 6.0) -> Part:
    """Flat lever between two (y, z) pivots."""
    d = math.dist(p0, p1)
    ny, nz = -(p1[1] - p0[1]) / d * r, (p1[0] - p0[0]) / d * r
    web = poly_x([(p0[0] + ny, p0[1] + nz), (p1[0] + ny, p1[1] + nz), (p1[0] - ny, p1[1] - nz), (p0[0] - ny, p0[1] - nz)], x0, x1)
    return fuse([cx(r, x0, x1, *p0), cx(r, x0, x1, *p1), web])
