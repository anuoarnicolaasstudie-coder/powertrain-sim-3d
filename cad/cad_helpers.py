"""Reusable Build123d geometry helpers: sweeps, fasteners, belts/chains, involute gears, turbo blades."""
from __future__ import annotations

import math
from functools import lru_cache
from typing import Callable, Iterable, Sequence

from build123d import (
    Align,
    Axis,
    Box,
    Circle,
    Cone,
    Cylinder,
    Edge,
    Face,
    Location,
    Part,
    Plane,
    Polygon,
    Pos,
    RectangleRounded,
    RegularPolygon,
    Rot,
    Shape,
    Sketch,
    Solid,
    Sphere,
    Spline,
    Vector,
    Wire,
    extrude,
    fillet,
    loft,
    revolve,
    sweep,
)

V3 = tuple[float, float, float]
V2 = tuple[float, float]


# --------------------------------------------------------------------------- primitives
def rod(p0: V3, p1: V3, r: float, r_in: float = 0.0) -> Part:
    """Cylinder (or tube) between two points."""
    a, b = Vector(*p0), Vector(*p1)
    pl = Plane(origin=a, z_dir=(b - a).normalized())
    sk = Circle(r) - Circle(r_in) if r_in > 0 else Circle(r)
    return extrude(pl * sk, amount=(b - a).length)


def taper(p0: V3, p1: V3, r0: float, r1: float) -> Part:
    """Cone frustum between two points."""
    a, b = Vector(*p0), Vector(*p1)
    pl = Plane(origin=a, z_dir=(b - a).normalized())
    if abs(r0 - r1) < 1e-6:
        return rod(p0, p1, r0)
    return pl * Cone(r0, r1, (b - a).length, align=(Align.CENTER, Align.CENTER, Align.MIN))


def cx(r: float, x0: float, x1: float, y: float = 0.0, z: float = 0.0, r_in: float = 0.0) -> Part:
    """Cylinder/tube along +X from x0 to x1."""
    return rod((x0, y, z), (x1, y, z), r, r_in)


def box(x0: float, x1: float, y0: float, y1: float, z0: float, z1: float) -> Part:
    """Axis-aligned box from bounds."""
    return Pos((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2) * Box(x1 - x0, y1 - y0, z1 - z0)


def poly_x(pts: Sequence[V2], x0: float, x1: float, radius: float | dict[int, float] = 0.0) -> Part:
    """Extrude a (y, z) polygon along X with optional corner radii (single value or {index: r})."""
    return extrude(Plane.YZ.offset(x0) * round_polygon(pts, radius), amount=x1 - x0)


def poly_z(pts: Sequence[V2], z0: float, z1: float, radius: float | dict[int, float] = 0.0) -> Part:
    """Extrude an (x, y) polygon along Z."""
    return extrude(Plane.XY.offset(z0) * round_polygon(pts, radius), amount=z1 - z0)


def poly_y(pts: Sequence[V2], y0: float, y1: float, radius: float | dict[int, float] = 0.0) -> Part:
    """Extrude an (x, z) polygon along +Y."""
    pl = Plane(origin=(0, y0, 0), x_dir=(1, 0, 0), z_dir=(0, 1, 0))
    return extrude(pl * round_polygon([(x, -z) for x, z in pts], radius), amount=y1 - y0)


def round_polygon(pts: Sequence[V2], radius: float | dict[int, float] = 0.0) -> Sketch:
    """Closed polygon with exact tangent-arc corners (no OCC fillet solver involved)."""
    from build123d import CenterArc, Line, make_face

    n = len(pts)
    area = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
    ring = list(pts) if area > 0 else list(reversed(pts))
    radii = [radius] * n if not isinstance(radius, dict) else [radius.get(i, 0.0) for i in range(n)]
    if area <= 0:
        radii = list(reversed(radii))

    corners: list[tuple[V2, V2, V2 | None, float, float, float]] = []
    for i in range(n):
        p, a, b = ring[i], ring[i - 1], ring[(i + 1) % n]
        r = radii[i]
        ua = (a[0] - p[0], a[1] - p[1])
        ub = (b[0] - p[0], b[1] - p[1])
        la, lb = math.hypot(*ua), math.hypot(*ub)
        ua, ub = (ua[0] / la, ua[1] / la), (ub[0] / lb, ub[1] / lb)
        ang = math.acos(max(-1.0, min(1.0, ua[0] * ub[0] + ua[1] * ub[1])))
        if r <= 1e-6 or ang > math.pi - 1e-3:
            corners.append((p, p, None, 0, 0, 0))
            continue
        t = r / math.tan(ang / 2)
        t = min(t, 0.49 * la, 0.49 * lb)
        r = t * math.tan(ang / 2)
        s = (p[0] + ua[0] * t, p[1] + ua[1] * t)
        e = (p[0] + ub[0] * t, p[1] + ub[1] * t)
        bis = (ua[0] + ub[0], ua[1] + ub[1])
        bl = math.hypot(*bis)
        c = (p[0] + bis[0] / bl * r / math.sin(ang / 2), p[1] + bis[1] / bl * r / math.sin(ang / 2))
        a0 = math.atan2(s[1] - c[1], s[0] - c[0])
        a1 = math.atan2(e[1] - c[1], e[0] - c[0])
        sweep_a = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        corners.append((s, e, c, r, a0, sweep_a))

    edges: list[Edge] = []
    for i in range(n):
        s, e, c, r, a0, sw = corners[i]
        if c is not None:
            edges += CenterArc(c, r, math.degrees(a0), math.degrees(sw)).edges()
        nxt = corners[(i + 1) % n][0]
        if math.hypot(nxt[0] - e[0], nxt[1] - e[1]) > 1e-5:
            edges += Line(e, nxt).edges()
    return make_face(edges)


def fuse(parts: Iterable[Shape]) -> Part:
    """Fuse many solids in one boolean."""
    items = [p for p in parts if p is not None]
    if len(items) == 1:
        return items[0]
    return items[0] + items[1:]


def cut(body: Shape, tools: Iterable[Shape]) -> Part:
    """Subtract many solids in one boolean."""
    tools = [t for t in tools if t is not None]
    return body - tools if tools else body


def try_fillet(part: Shape, edges, radii: Sequence[float]) -> Shape:
    """Fillet a group of edges, falling back to smaller radii then to the unfilleted body."""
    edges = list(edges)
    if not edges:
        return part
    for r in radii:
        try:
            out = fillet(edges, radius=r)
            if out.is_valid and out.volume > 0:
                return out
        except Exception:
            continue
    return part


# --------------------------------------------------------------------------- sweeps
def tube(pts: Sequence[V3], r: float, r_in: float = 0.0, tangents: Sequence[V3] | None = None) -> Part:
    """Sweep a circular (optionally hollow) section along a 3D spline."""
    path = Spline(*pts, tangents=tangents) if tangents else Spline(*pts)
    pl = Plane(origin=path @ 0, z_dir=path % 0)
    outer = sweep(pl * Circle(r), path=path)
    if r_in <= 0:
        return outer
    return outer - sweep(pl * Circle(r_in), path=path)


def bent_tube(pts: Sequence[V3], bend_r: float, r: float, r_in: float = 0.0) -> Part:
    """Mandrel-bent tube: straight runs joined by constant-radius arcs, like production headers and lines."""
    from build123d import FilletPolyline

    path = FilletPolyline(*pts, radius=bend_r)
    pl = Plane(origin=path @ 0, z_dir=path % 0)
    outer = sweep(pl * Circle(r), path=path)
    if r_in <= 0:
        return outer
    return outer - sweep(pl * Circle(r_in), path=path)


def loft_circles(stations: Sequence[tuple[V3, V3, float]], ruled: bool = False) -> Part:
    """Loft circles given (centre, normal, radius)."""
    faces = [Plane(origin=c, z_dir=n) * Circle(r) for c, n, r in stations]
    return loft(faces, ruled=ruled)


# --------------------------------------------------------------------------- fasteners
@lru_cache(maxsize=None)
def _bolt(size: float, style: str) -> Part:
    """Fastener head standing on z=0 pointing +Z. ``size`` = nominal thread diameter."""
    af = {5: 8, 6: 8, 7: 10, 8: 10, 9: 12, 10: 13, 11: 15, 12: 16, 14: 18}.get(int(round(size)), size * 1.35)
    if style == "hexflange":
        fl_r, fl_h, hd_h = af * 0.72, size * 0.18, size * 0.95
        skirt = Cone(fl_r, af * 0.56, fl_h * 1.6, align=(Align.CENTER, Align.CENTER, Align.MIN))
        base = Cylinder(fl_r, fl_h, align=(Align.CENTER, Align.CENTER, Align.MIN))
        hexa = extrude(RegularPolygon(af / 2, 6, major_radius=False), amount=hd_h)
        cap = Pos(0, 0, hd_h - size * 0.17) * Cone(
            af * 0.58, af * 0.44, size * 0.17, align=(Align.CENTER, Align.CENTER, Align.MIN)
        )
        body = Cylinder(af, hd_h - size * 0.17, align=(Align.CENTER, Align.CENTER, Align.MIN))
        head = hexa & (body + cap)
        return base + skirt + head
    if style == "socket":
        r, h = size * 0.75, size
        head = Cylinder(r, h, align=(Align.CENTER, Align.CENTER, Align.MIN))
        head = try_fillet(head, head.edges().group_by(Axis.Z)[-1], (size * 0.1,))
        key = Pos(0, 0, h * 0.45) * extrude(RegularPolygon(size * 0.42, 6, major_radius=False), amount=h)
        return head - key
    if style == "twelve":
        base = Cylinder(size * 0.95, size * 0.2, align=(Align.CENTER, Align.CENTER, Align.MIN))
        star = extrude(RegularPolygon(size * 0.68, 6), amount=size * 0.95)
        star += extrude(RegularPolygon(size * 0.68, 6, rotation=30), amount=size * 0.95)
        return base + star
    if style == "stud":
        washer = Cylinder(size * 1.05, size * 0.2, align=(Align.CENTER, Align.CENTER, Align.MIN))
        nut = extrude(RegularPolygon(af / 2, 6, major_radius=False), amount=size * 1.0)
        stud = Cylinder(size / 2, size * 1.6, align=(Align.CENTER, Align.CENTER, Align.MIN))
        return washer + nut + stud
    raise ValueError(style)


def bolts(points: Iterable[V3], direction: V3, size: float = 6.0, style: str = "hexflange") -> list[Shape]:
    """Instances of one fastener head at each point, axis along ``direction`` (TShape is shared)."""
    proto = _bolt(size, style)
    out = []
    for i, p in enumerate(points):
        loc = Plane(origin=p, z_dir=direction).location
        out.append(proto.moved(loc * Location((0, 0, 0), (0, 0, (i * 37) % 60))))
    return out


# --------------------------------------------------------------------------- belts & chains
class LoopPath:
    """Closed tangent path around signed circles in the (y, z) plane.

    ``pulleys`` = [(y, z, signed_radius)] in travel order; positive radius = counter-clockwise wrap in the
    (y, z) plane, negative = the path bends the other way (back-side idlers, tensioner blades).
    """

    def __init__(self, pulleys: Sequence[tuple[float, float, float]]) -> None:
        self.pulleys = list(pulleys)
        n = len(self.pulleys)
        phi = []
        for i in range(n):
            (yi, zi, ri), (yj, zj, rj) = self.pulleys[i], self.pulleys[(i + 1) % n]
            d = math.hypot(yj - yi, zj - zi)
            delta = math.atan2(zj - zi, yj - yi)
            phi.append(delta - math.asin((rj - ri) / d))
        self.segments: list[tuple] = []
        for i in range(n):
            y, z, r = self.pulleys[i]
            a_in, a_out = phi[i - 1], phi[i]
            sgn = 1.0 if r > 0 else -1.0
            turn = ((a_out - a_in) * sgn) % (2 * math.pi)
            # Left normal n = (-sin, cos); tangent point = c - r n
            self.segments.append(("arc", y, z, r, a_in, sgn * turn))
            p0 = (y + r * math.sin(a_out), z - r * math.cos(a_out))
            yj, zj, rj = self.pulleys[(i + 1) % n]
            p1 = (yj + rj * math.sin(a_out), zj - rj * math.cos(a_out))
            self.segments.append(("line", p0, p1, a_out))

    def seg_len(self, s: tuple) -> float:
        if s[0] == "arc":
            return abs(s[3] * s[5])
        return math.hypot(s[2][0] - s[1][0], s[2][1] - s[1][1])

    @property
    def length(self) -> float:
        return sum(self.seg_len(s) for s in self.segments)

    def at(self, dist: float) -> tuple[float, float, float]:
        """(y, z, heading) at arc length ``dist``; heading measured from +y toward +z."""
        dist %= self.length
        for s in self.segments:
            seg = self.seg_len(s)
            if dist <= seg:
                if s[0] == "arc":
                    _, y, z, r, a0, tot = s
                    a = a0 + tot * (dist / seg if seg > 1e-9 else 0.0)
                    return y + r * math.sin(a), z - r * math.cos(a), a
                _, p0, p1, a = s
                t = dist / seg
                return p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, a
            dist -= seg
        return self.at(0.0)

    def offset(self, d: float) -> "LoopPath":
        """Path offset by ``d`` toward the outside of a CCW loop."""
        return LoopPath([(y, z, r + d) for y, z, r in self.pulleys])

    def wire_face(self) -> Sketch:
        """Planar (y, z) face bounded by the loop, built from exact lines and arcs."""
        from build123d import CenterArc, Line, make_face

        edges = []
        for s in self.segments:
            if self.seg_len(s) < 1e-4:
                continue
            if s[0] == "line":
                edges += Line(s[1], s[2]).edges()
            else:
                _, y, z, r, a0, tot = s
                start = math.degrees(a0 - math.pi / 2) if r > 0 else math.degrees(a0 + math.pi / 2)
                edges += CenterArc((y, z), abs(r), start, math.degrees(tot)).edges()
        return make_face(edges)


def loop_belt(path: LoopPath, inner: float, outer: float, x0: float, x1: float) -> Part:
    """Belt solid between two offsets of a loop path."""
    pl = Plane.YZ.offset(x0)
    return extrude(pl * path.offset(outer).wire_face(), amount=x1 - x0) - extrude(
        pl * path.offset(inner).wire_face(), amount=x1 - x0
    )


# --------------------------------------------------------------------------- involute gears
def involute_gear_face(
    teeth: int, module_t: float, pressure_deg: float = 20.0, backlash: float = 0.05,
    addendum: float = 1.0, dedendum: float = 1.25, phase: float = 0.0, shift: float = 0.0,
) -> Sketch:
    """True involute transverse profile (y, z) with a tooth centred on +y rotated by ``phase`` rad."""
    from build123d import CenterArc, Line, make_face

    alpha = math.radians(pressure_deg)
    rp = teeth * module_t / 2
    rb = rp * math.cos(alpha)
    ra = rp + (addendum + shift) * module_t
    rr = max(rp - (dedendum - shift) * module_t, rp * 0.3)
    inv = lambda a: math.tan(a) - a  # noqa: E731
    half_pitch = math.pi / (2 * teeth) + 2 * shift * math.tan(alpha) / teeth - backlash * module_t / (2 * rp)

    def half_angle(r: float) -> float:
        a = math.acos(min(1.0, rb / r))
        return half_pitch + inv(alpha) - inv(a)

    r0 = max(rb * 1.0005, rr * 1.002)
    while half_angle(ra) < 0.12 * module_t / ra:
        ra -= 0.02 * module_t
    flank = [r0 + (ra - r0) * (k / 5) for k in range(6)]
    step = 2 * math.pi / teeth
    edges = []

    def pt(r: float, a: float) -> V2:
        return r * math.cos(a), r * math.sin(a)

    for i in range(teeth):
        c = phase + i * step
        left = [pt(r, c - half_angle(r)) for r in flank]
        right = [pt(r, c + half_angle(r)) for r in reversed(flank)]
        a_root0 = c - half_angle(r0)
        a_root1 = c + half_angle(r0)
        nxt = c + step - half_angle(r0)
        edges += Line(pt(rr, a_root0), left[0]).edges() if r0 - rr > 1e-3 else []
        edges += Spline(*left).edges()
        ah = half_angle(ra)
        edges += CenterArc((0, 0), ra, math.degrees(c - ah), math.degrees(2 * ah)).edges()
        edges += Spline(*right).edges()
        edges += Line(right[-1], pt(rr, a_root1)).edges() if r0 - rr > 1e-3 else []
        edges += CenterArc((0, 0), rr, math.degrees(a_root1), math.degrees(nxt - a_root1)).edges()
    return make_face(edges)


def helical_gear(
    teeth: int, module_t: float, width: float, helix_deg: float = 0.0, phase: float = 0.0,
    pressure_deg: float = 20.0, x_mid: float = 0.0, **kw,
) -> Part:
    """Involute gear solid along X centred on ``x_mid``; +helix = right-hand."""
    rp = teeth * module_t / 2
    total = width * math.tan(math.radians(helix_deg)) / rp
    face = Plane.YZ.offset(x_mid - width / 2) * involute_gear_face(
        teeth, module_t, pressure_deg, phase=phase - total / 2, **kw
    )
    if abs(helix_deg) < 1e-6:
        return extrude(face, amount=width)
    solid = Solid.extrude_linear_with_rotation(
        face.face(), center=(x_mid - width / 2, 0, 0), normal=(width, 0, 0), angle=math.degrees(total)
    )
    return Part() + solid


# --------------------------------------------------------------------------- turbomachinery
def blade(
    hub: Callable[[float], V2], shroud: Callable[[float], V2], theta: Callable[[float, float], float],
    thick: Callable[[float, float], float], t0: float, t1: float, stations: int = 7, spans: int = 2,
) -> Solid:
    """Loft a bladed-disc aerofoil from meridional curves.

    ``hub(t)``/``shroud(t)`` give (axial x, radius r) for meridional position t; ``theta(t, h)`` is the wrap
    angle at span h (0 hub .. 1 shroud); ``thick(t, h)`` is the full blade thickness in mm.
    """
    def build(flip: float) -> Solid:
        sections = []
        for i in range(stations):
            t = t0 + (t1 - t0) * i / (stations - 1)
            side_a, side_b = [], []
            # Offset hub and shroud along one shared tangent so every section stays planar (valid end caps)
            mean = sum(theta(t, k / (spans - 1)) for k in range(spans)) / spans
            ty, tz = -math.sin(mean), math.cos(mean)
            for k in range(spans):
                h = k / (spans - 1)
                (xh, rh), (xs, rs) = hub(t), shroud(t)
                x, r = xh + (xs - xh) * h, rh + (rs - rh) * h
                half = flip * 0.5 * thick(t, h)
                th = theta(t, h)
                y, z = r * math.cos(th), r * math.sin(th)
                side_a.append((x, y - ty * half, z - tz * half))
                side_b.append((x, y + ty * half, z + tz * half))
            e1 = Edge.make_spline([Vector(*p) for p in side_a])
            e2 = Edge.make_line(Vector(*side_a[-1]), Vector(*side_b[-1]))
            e3 = Edge.make_spline([Vector(*p) for p in reversed(side_b)])
            e4 = Edge.make_line(Vector(*side_b[0]), Vector(*side_a[0]))
            sections.append(Wire([e1, e2, e3, e4]))
        return Solid.make_loft(sections, ruled=False)

    solid = build(1.0)
    return solid if solid.volume > 0 else build(-1.0)


def revolve_x(profile: Sequence[V2], x_axis_y: float = 0.0, z: float = 0.0, radius: float = 0.0) -> Part:
    """Revolve a closed (x, r) polygon about the X axis (optionally offset to (y, z))."""
    face = Plane.XY * round_polygon(profile, radius)
    body = revolve(face, axis=Axis.X)
    return Pos(0, x_axis_y, z) * body if (x_axis_y or z) else body


def revolve_y_mixed(lead: Sequence[V2], curve: Sequence[V2], tail: Sequence[V2]) -> Part:
    """Revolve about +Y a closed (r, y) profile whose middle run is a smooth spline (lead/tail are polylines)."""
    from build123d import Line, make_face

    edges: list[Edge] = []
    for a, b in list(zip(lead, lead[1:])) + list(zip([curve[-1], *tail], tail)) + [(tail[-1], lead[0])]:
        if math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6:
            edges += Line(a, b).edges()
    edges += Spline(*curve).edges()
    return revolve(make_face(edges), axis=Axis.Y)


def text_solid(txt: str, size: float, plane: Plane, height: float, bold: bool = True) -> list[Solid]:
    """Raised cast/engraved lettering standing on ``plane``."""
    from build123d import FontStyle, Text

    sk = plane * Text(txt, font_size=size, font="Inter", font_style=FontStyle.BOLD if bold else FontStyle.REGULAR)
    return list(extrude(sk, amount=height).solids())


def polyline_points(pts: Sequence[V2], spacing: float, inset: float = 0.0) -> list[V2]:
    """Evenly spaced points along a closed polygon, optionally moved ``inset`` toward its centroid side."""
    n = len(pts)
    area = sum(pts[i][0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * pts[i][1] for i in range(n))
    sgn = 1.0 if area > 0 else -1.0
    segs = [(pts[i], pts[(i + 1) % n]) for i in range(n)]
    total = sum(math.dist(a, b) for a, b in segs)
    count = max(3, round(total / spacing))
    out, target, run = [], 0.0, 0.0
    for a, b in segs:
        d = math.dist(a, b)
        while target <= run + d - 1e-9 and len(out) < count:
            t = (target - run) / d
            nx, ny = -(b[1] - a[1]) / d * sgn, (b[0] - a[0]) / d * sgn
            out.append((a[0] + (b[0] - a[0]) * t + nx * inset, a[1] + (b[1] - a[1]) * t + ny * inset))
            target += total / count
        run += d
    return out


def capsule_x(p0: V2, r0: float, p1: V2, r1: float, x0: float, x1: float) -> Part:
    """Link-shaped plate (hull of two circles) in the (y, z) plane."""
    d = math.dist(p0, p1)
    ux, uz = (p1[0] - p0[0]) / d, (p1[1] - p0[1]) / d
    s = (r0 - r1) / d
    c = math.sqrt(max(0.0, 1 - s * s))
    pts = []
    for side in (1, -1):
        ny, nz = ux * s - uz * c * side, uz * s + ux * c * side
        pts.append(((p0[0] + ny * r0, p0[1] + nz * r0), (p1[0] + ny * r1, p1[1] + nz * r1)))
    web = poly_x([pts[0][0], pts[0][1], pts[1][1], pts[1][0]], x0, x1)
    return fuse([cx(r0, x0, x1, *p0), cx(r1, x0, x1, *p1), web])


def split_solids(shape: Shape) -> list[Shape]:
    """All solids of a shape, largest first."""
    return sorted(shape.solids(), key=lambda s: -s.volume)


__all__ = [n for n in dir() if not n.startswith("_")]
