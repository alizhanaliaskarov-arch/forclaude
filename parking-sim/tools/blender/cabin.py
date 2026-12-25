"""The cabin of the detailed cars: dashboard, seats, doors from the inside, steering wheel.

Everything is modelled once in the coordinates of the sedan and moved to where the other cars need it
(spec["cabin"]); spec["old"] and spec["sport"] choose between three characters. Colours, wood, carbon and
the pictures on the displays are chosen in the game: src/vehicle/cabins.js.
"""
import bmesh
import math
from mathutils import Vector, Matrix
from carlib import beveled, box, cylinder_x, interp, join, lathe, line, loft, new_object, path, rounded_path, smooth
from panels import door_marks, station, tag, tube

DRV = 0.37  # the driver sits on the left
TO_Z = Matrix.Rotation(math.radians(-90), 4, "Y")  # turns lathe's X axis upwards
TO_BACK = Matrix.Rotation(math.radians(90), 4, "Z")  # ... and towards the driver
GAUGES = (DRV - 0.165, DRV + 0.165, 0.905, 1.018)
SCREEN = (-0.135, 0.135, 0.932, 1.072)
PHONE = (-0.072, 0.072, 0.975, 1.050)  # older cars have one in a holder instead
CLIMATE = (-0.112, 0.112, 0.776, 0.838)
SHIFTER = (0.040, 0.068, 2.205, 2.365)  # x and s


def displays(sp):
    """Where the game projects its pictures: x0, x1, z0, z1 (the gear letters lie flat: x0, x1, s0, s1)."""
    C = sp["cabin"]
    up = lambda r: [r[0], r[1], r[2] + C["dz"], r[3] + C["dz"]]
    y = lambda s: s + C["ds"] - sp["length"] / 2
    return dict(gauges=up(GAUGES), screen=up(PHONE if sp.get("old") else SCREEN), climate=up(CLIMATE), shifter=[SHIFTER[0], SHIFTER[1], -y(SHIFTER[3]), -y(SHIFTER[2])])


class Frame:
    """The body seen from the cabin's own coordinates."""

    def __init__(self, sh, ds, dz):
        self.sh, self.ds, self.dz = sh, ds, dz

    def Y(self, s):
        return self.sh.Y(s + self.ds)

    def add(self, ob):
        ob.data.transform(Matrix.Translation((0, 0, self.dz)))
        return self.sh.add(ob)

    def top_z(self, x, s):
        return self.sh.top(x, s + self.ds)[0].z - self.dz

    # ---- parts
    def rounded(self, name, x0, x1, s0, s1, z0, z1, mat, bevel=0.03, tilt=0.0, pivot=None, seg=2):
        ob = beveled(box(name, *sorted((x0, x1)), self.Y(s0), self.Y(s1), z0, z1, mat), bevel, seg, 60)
        return self.add(self.tilted(ob, tilt, pivot))

    def tilted(self, ob, tilt, pivot):
        if tilt:
            at = Vector((0, self.Y(pivot[0]), pivot[1]))
            ob.data.transform(Matrix.Translation(at) @ Matrix.Rotation(math.radians(tilt), 4, "X") @ Matrix.Translation(-at))
        return ob

    def panel(self, name, x0, x1, s_top, s_bot, z0, z1, mat):
        """A flat picture that faces the driver."""
        bm = bmesh.new()
        f = bm.faces.new([bm.verts.new((x, self.Y(s), z)) for x, s, z in ((x0, s_bot, z0), (x1, s_bot, z0), (x1, s_top, z1), (x0, s_top, z1))])
        bm.normal_update()
        if f.normal.y < 0:
            f.normal_flip()
        return self.add(new_object(name, bm, [mat]))

    def seam(self, pts, normal, tilt=0.0, pivot=None):
        """Stitches along a line of (x, s, z)."""
        pts = [Vector((x, self.Y(s), z)) for x, s, z in pts]
        n = Vector(normal).normalized()
        bm = bmesh.new()
        rest = 0.0
        for a, b in zip(pts, pts[1:]):
            d = b - a
            size = d.length
            if size < 1e-6:
                continue
            d /= size
            w = d.cross(n).normalized() * 0.0010
            at = rest
            while at < size:
                p, q = a + d * at + n * 0.0012, a + d * min(size, at + 0.0065) + n * 0.0012
                f = bm.faces.new([bm.verts.new(v) for v in (p - w, q - w, q + w, p + w)])
                f.normal_update()
                if f.normal.dot(n) < 0:
                    f.normal_flip()
                at += 0.0105
            rest = at - size
        return self.add(self.tilted(new_object("seam", bm, ["stitch"]), tilt, pivot))

    def knob(self, x, s, z, r, depth, mat, turn=TO_BACK, ring=None):
        ob = lathe("knob", [(0.0, r * 1.08), (depth * 0.15, r * 1.02), (depth * 0.85, r * 0.96), (depth, r * 0.86), (depth, 0.0)], mat, 28, turn)
        ob.data.transform(Matrix.Translation((x, self.Y(s), z)))
        self.add(ob)
        if ring:
            ob = lathe("knob_ring", [(depth * 0.99, r * 0.70), (depth + 0.0008, r * 0.68), (depth + 0.0008, r * 0.56), (depth * 0.99, r * 0.54)], ring, 28, turn)
            ob.data.transform(Matrix.Translation((x, self.Y(s), z)))
            self.add(ob)


# ---------------------------------------------------------------- upholstery
def plate(name, outline, z0, z1, mat, bevel=0.004, seg=2):
    """A flat shape with a thickness; the outline runs around it as (x, y)."""
    bm = bmesh.new()
    a, b = ([bm.verts.new((x, y, z)) for x, y in outline] for z in (z0, z1))
    n = len(outline)
    for i in range(n):
        bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(a)
    bm.faces.new(b)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return beveled(new_object(name, bm, [mat]), bevel, seg, 45)


FRONT = [-1, -0.975, -0.93, -0.86, -0.78, -0.70, -0.62, -0.555, -0.54, -0.36, -0.18]
FRONT = FRONT + [0] + [-u for u in reversed(FRONT)]
BACK = [0.96, 0.80, -0.80, -0.96]


def cushion(name, rows, place, channels=True, plain=False):
    """Upholstery with side bolsters around a softer middle.

    rows: (c, half width, front, back, bolster, sunk 0..1) along the cushion; place(a, b, c) -> point."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")  # in metres, so that the weave follows the folds
    where = {}
    rings = []
    for c, w, front, back, bolster, sunk in rows:
        ring = []
        mid = (front + back) / 2
        for u in FRONT:
            k = abs(u)
            t = min(1, max(0, (k - 0.54) / 0.22))
            out = front + bolster * t * t * (3 - 2 * t)
            if k < 0.55:
                out += 0.010 * math.cos(k / 0.55 * math.pi / 2) - (0.011 * sunk if channels and k < 0.53 else 0)
            if k > 0.80:
                out = mid + (out - mid) * math.sqrt(max(0, 1 - ((k - 0.80) / 0.20) ** 2))
            ring.append(bm.verts.new(place(u * w, out, c)))
            where[ring[-1]] = (u * w, c)
        for u in BACK:
            ring.append(bm.verts.new(place(u * w, back if abs(u) < 0.9 else back + (mid - back) * 0.35, c)))
        rings.append(ring)
    n = len(rings[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            f = bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
            if i < len(FRONT) - 1 and not plain:
                k = abs(FRONT[i] + FRONT[i + 1]) / 2
                f.material_index = 1 if k < 0.54 else 2 if k < 0.555 else 0
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        for loop in f.loops:
            loop[uv].uv = where.get(loop.vert, (0, 0))
    return smooth(new_object(name, bm, ["seat", "seat_insert", "stitch"]), 60)


def quilted(c0, c1, shape, step=0.062, end=0.03):
    """Rows for cushion(): rounded at both ends, with a groove at every step. shape(t) -> w, front, back, bolster"""
    marks = {}
    size = c1 - c0
    for t in (0, 0.15, 0.5, 1):
        marks[c0 + end * t] = marks[c1 - end * t] = 0
    n = max(2, round((size - 2 * end) / step))
    for i in range(1, n):
        c = c0 + end + (size - 2 * end) * i / n
        for d, v in ((-0.009, 0), (0, 1), (0.009, 0)):
            marks[c + d] = v
    rows = []
    for c in sorted(marks):
        w, front, back, bolster = shape((c - c0) / size)
        e = min(c - c0, c1 - c)
        r = math.sqrt(max(0.0, 1 - (1 - e / end) ** 2)) if e < end else 1
        mid = (front + back) / 2
        rows.append((c, w - 0.02 * (1 - r), mid + (front - mid) * (0.35 + 0.65 * r), mid + (back - mid) * (0.35 + 0.65 * r), bolster * r, marks[c]))
    return rows


def seats(fr, sp):
    old, sport = sp.get("old"), sp.get("sport")
    side = 0.018 if old else 0.075 if sport else 0.050
    for x in (DRV, -DRV):
        lying = lambda a, b, c: Vector((x + a, fr.Y(c), b))
        width = lambda t: 0.245 - 0.012 * t
        fr.add(cushion("seat_base", quilted(2.60, 3.12, lambda t: (width(t), 0.505 - 0.035 * t, 0.36, side * (0.65 + 0.35 * t))), lying))
        up = lambda a, b, c: Vector((x + a, fr.Y(3.14 - b), c))
        lean = dict(tilt=-14, pivot=(3.1, 0.5))
        top = 1.285 if sport else 1.02 if old else 1.105

        def back(t):
            if sport:  # shell seats: shoulders that run into the head restraint
                k = min(1, max(0, (t - 0.68) / 0.17))
                k = k * k * (3 - 2 * k)
                return 0.255 - 0.125 * k, 0.105 - 0.02 * k, 0.0, side * (1 - k)
            k = max(0, (t - 0.72) / 0.28)
            return 0.245 - 0.045 * k * k, 0.105 - 0.025 * k, 0.0, side * (1 - 0.8 * k)

        fr.add(fr.tilted(cushion("seat_back", quilted(0.48, top, back), up), **lean))
        # the hard back of the seat, with a pocket
        fr.rounded("seat_shell", x - 0.19, x + 0.19, 3.132, 3.152, 0.52, top - 0.12, "lower", 0.012, **lean)
        if not sport:
            if not old:
                fr.rounded("pocket", x - 0.16, x + 0.16, 3.148, 3.166, 0.56, 0.80, "seat", 0.008, **lean)
            h0 = top + 0.022
            fr.add(fr.tilted(cushion("headrest", quilted(h0, h0 + (0.13 if old else 0.165), lambda t: (0.125, 0.045, -0.040, 0.0 if old else 0.012), step=1), lambda a, b, c: Vector((x + a, fr.Y(3.175 - b), c)), plain=bool(old)), **lean))
            for k in (1, -1):
                fr.rounded("post", x + k * 0.055 - 0.006, x + k * 0.055 + 0.006, 3.10, 3.112, top - 0.04, h0 + 0.03, "chrome", 0.003, seg=1, **lean)
        # runners, height lever, buckle
        for k in (1, -1):
            fr.rounded("runner", x + k * 0.17 - 0.016, x + k * 0.17 + 0.016, 2.66, 3.14, 0.31, 0.37, "trim", 0.004, seg=1)
        inner = x - math.copysign(0.275, x)
        fr.rounded("buckle_stalk", inner - 0.010, inner + 0.010, 3.00, 3.022, 0.38, 0.50, "trim", 0.004, seg=1)
        fr.rounded("buckle", inner - 0.013, inner + 0.013, 2.995, 3.028, 0.49, 0.560, "trim", 0.005)
        fr.rounded("buckle_button", inner - 0.009, inner + 0.009, 3.002, 3.021, 0.555, 0.5635, "caliper", 0.002, seg=1)
        outer = x + math.copysign(0.262, x)
        fr.rounded("seat_lever", outer - 0.008, outer + 0.008, 2.74, 2.90, 0.385, 0.410, "trim", 0.006)
        fr.rounded("seat_side", outer - 0.012, outer + 0.004, 2.68, 3.10, 0.340, 0.440, "lower", 0.008)

    C = sp["cabin"]
    if C["rear"] is None:
        return
    kx = max(st[4] for st in sp["stations"]) / 0.93
    q = C["rear"] - C["ds"]
    w = 0.3225 * kx
    boot = sp["lid"] == "boot"
    lean = dict(tilt=-22 if boot else -14, pivot=(3.9 + q, 0.5))
    for x in (w, -w):
        fr.add(cushion("rear_base", quilted(3.40 + q, 3.88 + q, lambda t: (w, 0.515 - 0.03 * t, 0.37, 0.012), step=0.1), lambda a, b, c: Vector((x + a, fr.Y(c), b))))
        fr.add(fr.tilted(cushion("rear_back", quilted(0.49, 1.02, lambda t: (w, 0.115 - 0.02 * t, 0.0, 0.016), step=0.1), lambda a, b, c: Vector((x + a, fr.Y(3.92 + q - b), c))), **lean))
        fr.rounded("buckle", x * 0.35 - 0.012, x * 0.35 + 0.012, 3.80 + q, 3.826 + q, 0.48, 0.535, "trim", 0.004, seg=1)
    if not old:
        fr.rounded("rear_armrest", -0.085, 0.085, 3.795 + q, 3.84 + q, 0.58, 0.93, "seat", 0.018, **lean)
        for x in (0.40, 0, -0.40):
            z0, s0 = (1.035, 3.85) if boot else (1.035, 3.875)
            small = 0.085 if boot else 0.12
            fr.add(fr.tilted(cushion("rear_headrest", quilted(z0, z0 + small, lambda t: (0.115, 0.035, -0.030, 0.0), step=1, end=0.025), lambda a, b, c: Vector((x * kx + a, fr.Y(s0 + q - b), c)), plain=True), **lean))


# ---------------------------------------------------------------- dashboard
def dashboard(fr, sp, kx, floor):
    old, sport = sp.get("old"), sp.get("sport")
    Y, rounded, seam = fr.Y, fr.rounded, fr.seam
    s_glass = station(fr.sh, "windshield")[0] + 0.025 - fr.ds  # where the glass meets the bonnet
    # the pad follows the bottom of the windscreen at its front edge
    pad = [(1.64, 0.985), (1.82, 0.970), (1.99, 0.952), (2.055, 0.938), (2.082, 0.926), (2.094, 0.910), (2.090, 0.898)]
    knee = [(2.078, 0.858), (2.066, 0.838), (2.050, 0.79), (2.05, 0.70), (2.02, 0.58), (1.90, 0.50)]
    cols, under = [], []
    for i in range(41):
        x = (-0.81 + 1.62 * i / 40) * kx
        z = fr.top_z(x, s_glass) - 0.012
        cols.append([(x, Y(s_glass), z)] + [(x, Y(s), min(zz, max(z, 0.905))) for s, zz in pad if s > s_glass + 0.03])
        under.append([(x, Y(s), zz) for s, zz in knee])
    fr.add(loft("dash", cols, "interior"))
    fr.add(loft("dash_low", under, "lower"))
    rounded("firewall", -0.82 * kx, 0.82 * kx, 1.62, 1.68, floor, 0.90, "carpet", 0.01)
    # a band across the whole width: wood, carbon or metal, with the vents in it
    rounded("band", -0.80 * kx, 0.80 * kx, 2.060, 2.092, 0.855, 0.905, "decor", 0.007, seg=3)
    for z in (0.8525, 0.9065):
        rounded("band_edge", -0.80 * kx, 0.80 * kx, 2.060, 2.0945, z - 0.0016, z + 0.0016, "chrome" if old else "rim", 0.001, seg=1)
    if not old:
        rounded("glow", -0.80 * kx, 0.80 * kx, 2.050, 2.0925, 0.8450, 0.8485, "ambient", 0.001, seg=1)
    seam([(x * kx, 2.0868, 0.9215) for x, in line((-0.79,), (0.07,), 8)], (0, 0.75, 0.65))
    for x in (0.70 * kx, 0.205, -0.205, -0.70 * kx):
        if old:  # round nozzles
            fr.knob(x, 2.080, 0.880, 0.0285, 0.020, "chrome")
            fr.knob(x, 2.0815, 0.880, 0.0245, 0.0195, "wheelwell")
            for k in range(-2, 3):
                h = math.sqrt(0.021 ** 2 - (k * 0.0085) ** 2)
                rounded("slat", x - h, x + h, 2.095, 2.1025, 0.880 + k * 0.0085 - 0.0012, 0.880 + k * 0.0085 + 0.0012, "trim", 0.001, seg=1)
            continue
        rounded("vent_frame", x - 0.068, x + 0.068, 2.070, 2.100, 0.857, 0.903, "rim", 0.010)
        rounded("vent", x - 0.0635, x + 0.0635, 2.080, 2.1008, 0.8615, 0.8985, "wheelwell", 0.007)
        for k in range(4):
            rounded("slat", x - 0.062, x + 0.062, 2.090, 2.1040, 0.8658 + k * 0.0090, 0.8680 + k * 0.0090, "trim", 0.001, seg=1)
        rounded("tab", x - 0.005, x + 0.005, 2.095, 2.108, 0.8715, 0.8885, "rim", 0.002, seg=1)

    # centre stack: climate panel (a radio in older cars) between two knobs, and what is below
    rounded("stack", -0.178, 0.178, 1.96, 2.076, 0.585, 0.848, "trim", 0.016)
    for x in (0.178, -0.178):
        rounded("stack_edge", x - 0.0025, x + 0.0025, 2.00, 2.0785, 0.60, 0.842, "chrome" if old else "rim", 0.001, seg=1)
    fr.panel("climate", CLIMATE[0], CLIMATE[1], 2.0772, 2.0772, CLIMATE[2], CLIMATE[3], "climate")
    for x in (0.143, -0.143):
        fr.knob(x, 2.075, 0.807, 0.0225, 0.020, "trim" if old else "rim", ring="chrome" if old else "trim")
    for k in range(7):  # a row of keys, the hazard switch in the middle
        rounded("key", -0.119 + k * 0.034, -0.0885 + k * 0.034, 2.066, 2.0815, 0.745, 0.763, "caliper" if k == 3 else "interior", 0.003, seg=2)
    rounded("shelf", -0.125, 0.125, 2.055, 2.0772, 0.655, 0.728, "wheelwell", 0.010)
    rounded("shelf_lip", -0.125, 0.125, 2.070, 2.083, 0.652, 0.660, "chrome" if old else "rim", 0.002, seg=1)
    if old:  # an ashtray, for coins now
        rounded("tray", -0.070, 0.070, 2.060, 2.082, 0.610, 0.640, "interior", 0.006)
        rounded("tray_grip", -0.020, 0.020, 2.075, 2.087, 0.629, 0.634, "chrome", 0.002, seg=1)
    else:
        for x in (0.040, -0.040):
            rounded("socket", x - 0.007, x + 0.007, 2.068, 2.0785, 0.668, 0.674, "chrome", 0.001, seg=1)

    # glove box and the panel above the driver's knees
    lean = dict(tilt=-4, pivot=(2.055, 0.79))
    g0, g1 = -0.755 * kx, -0.215
    rounded("glovebox", g0, g1, 2.02, 2.066, 0.610, 0.785, "lower", 0.014, **lean)
    mid = (g0 + g1) / 2
    rounded("latch", mid - 0.045, mid + 0.045, 2.055, 2.073, 0.748, 0.764, "chrome" if old else "rim", 0.005, **lean)
    seam([(g0 + 0.03, 2.0665, 0.775), (g1 - 0.03, 2.0665, 0.775)], (0, 1, 0), **lean)
    rounded("knee_panel", 0.215, 0.755 * kx, 2.02, 2.062, 0.610, 0.785, "lower", 0.014, **lean)
    rounded("light_switch", 0.655 * kx, 0.735 * kx, 2.050, 2.068, 0.735, 0.775, "trim", 0.004, **lean)
    fr.knob(0.695 * kx, 2.066, 0.757, 0.013, 0.012, "rim")

    # instruments under a hood
    hood = []
    for i in range(29):
        a = math.pi * i / 28
        x, z = DRV + math.cos(a) * 0.208, 0.925 + math.sin(a) ** 0.4 * 0.118
        hood.append([(x, Y(s), z + dz) for s, dz in ((1.95, -0.03), (2.05, 0), (2.140, 0.005), (2.149, 0.001), (2.149, -0.006), (2.10, -0.016))])
    fr.add(loft("binnacle", hood, "interior"))
    seam([(DRV + math.cos(a) * 0.206, 2.128, 0.9265 + math.sin(a) ** 0.4 * 0.1215) for a in (math.pi * (0.16 + 0.68 * i / 24) for i in range(25))], (0, 0.1, 1))
    fr.panel("gauges", GAUGES[0], GAUGES[1], 2.078, 2.098, GAUGES[2], GAUGES[3], "gauges")
    if old:  # a telephone in a holder shows the way
        x0, x1, z0, z1 = PHONE
        rounded("phone", x0 - 0.007, x1 + 0.007, 2.050, 2.0585, z0 - 0.004, z1 + 0.004, "trim", 0.0035)
        fr.panel("screen", x0, x1, 2.0592, 2.0592, z0, z1, "screen")
        rounded("holder", -0.016, 0.016, 2.036, 2.052, 0.94, 1.02, "trim", 0.005)
        rounded("holder_foot", -0.032, 0.032, 2.005, 2.060, 0.938, 0.956, "trim", 0.008)
        for x in (x0 - 0.010, x1 + 0.010):
            rounded("clamp", x - 0.005, x + 0.005, 2.040, 2.064, 0.995, 1.030, "trim", 0.003, seg=1)
    else:
        rounded("screen_back", SCREEN[0] - 0.010, SCREEN[1] + 0.010, 2.044, 2.0690, SCREEN[2] - 0.010, SCREEN[3] + 0.010, "trim", 0.006)
        rounded("screen_edge", SCREEN[0] - 0.012, SCREEN[1] + 0.012, 2.040, 2.0600, SCREEN[2] - 0.012, SCREEN[3] + 0.012, "rim", 0.006)
        fr.panel("screen", SCREEN[0], SCREEN[1], 2.0700, 2.0700, SCREEN[2], SCREEN[3], "screen")


def console(fr, sp, floor):
    """Between the front seats: selector, drinks, armrest; pedals and mats, too."""
    old, sport = sp.get("old"), sp.get("sport")
    rounded, Y = fr.rounded, fr.Y
    rounded("console", -0.125, 0.125, 2.00, 2.72, floor + 0.02, 0.606, "lower", 0.022)
    rounded("console_top", -0.104, 0.104, 2.085, 2.69, 0.598, 0.6165, "trim" if old else "decor", 0.007)
    for x in (0.108, -0.108):
        rounded("console_edge", x - 0.003, x + 0.003, 2.09, 2.70, 0.600, 0.6125, "chrome" if old else "rim", 0.0015, seg=1)
    if old:  # a long lever in a leather boot, and a handbrake
        boot = [(0.0, 0.052), (0.010, 0.050), (0.018, 0.038), (0.028, 0.036), (0.036, 0.026), (0.046, 0.024), (0.058, 0.013), (0.064, 0.008)]
        ob = lathe("gaiter", boot, "seat", 20, TO_Z, angle=80)
        ob.data.transform(Matrix.Translation((0.005, Y(2.29), 0.615)))
        fr.add(ob)
        fr.add(tube("lever", [(0.005, Y(2.29), 0.66), (0.007, Y(2.30), 0.71), (0.009, Y(2.315), 0.765)], 0.0055, "chrome"))
        ob = lathe("lever_knob", [(-0.018, 0.0), (-0.017, 0.010), (-0.006, 0.0185), (0.006, 0.0205), (0.016, 0.017), (0.021, 0.0)], "trim", 24, TO_Z, angle=80)
        ob.data.transform(Matrix.Translation((0.009, Y(2.317), 0.776)))
        fr.add(ob)
        fr.add(tube("handbrake", [(-0.045, Y(2.47), 0.615), (-0.045, Y(2.55), 0.637), (-0.045, Y(2.68), 0.668)], 0.0085, "chrome"))
        fr.add(tube("handbrake_grip", [(-0.045, Y(2.565), 0.641), (-0.045, Y(2.62), 0.6545), (-0.045, Y(2.695), 0.672)], 0.0135, "trim"))
        cups = [(0.045, 2.50)]
    else:
        rounded("gate", -0.040, 0.074, 2.185, 2.385, 0.608, 0.6195, "trim", 0.005)
        bm = bmesh.new()
        x0, x1, s0, s1 = SHIFTER
        f = bm.faces.new([bm.verts.new((x, Y(s), 0.6200)) for x, s in ((x0, s0), (x1, s0), (x1, s1), (x0, s1))])
        bm.normal_update()
        if f.normal.z < 0:
            f.normal_flip()
        fr.add(new_object("letters", bm, ["shifter"]))
        lever = [(0.016, 0.020), (0.018, 0.022), (0.030, 0.024), (0.055, 0.022), (0.078, 0.025), (0.090, 0.022), (0.096, 0.012)]
        rows = []
        for h, r in lever:  # a stubby selector, leather in front, metal behind
            rows.append([(-0.005 + math.cos(a) * r * 0.85, Y(2.285 + h * 0.18) + math.sin(a) * r * 1.35, 0.604 + h) for a in (2 * math.pi * k / 16 for k in range(17))])
        ob = loft("selector", rows, "seat", 60, face_up=False)
        fix(ob)
        fr.add(ob)
        rounded("selector_top", -0.021, 0.011, 2.266, 2.336, 0.6955, 0.7035, "rim", 0.0035)
        rounded("park_button", -0.075, -0.050, 2.245, 2.275, 0.612, 0.6215, "interior", 0.003, seg=2)
        rounded("brake_button", -0.075, -0.050, 2.295, 2.330, 0.612, 0.6235, "rim", 0.003, seg=2)
        cups = [(0.0, 2.465), (0.0, 2.565)]
    for x, s in cups:
        ob = lathe("cup", [(0.0, 0.0), (0.0005, 0.036)], "wheelwell", 28, TO_Z)
        ob.data.transform(Matrix.Translation((x, Y(s), 0.6172)))
        fr.add(ob)
        ob = lathe("cup_ring", [(0.0, 0.036), (0.004, 0.037), (0.004, 0.041), (0.0, 0.042)], "chrome" if old else "rim", 28, TO_Z)
        ob.data.transform(Matrix.Translation((x, Y(s), 0.6170)))
        fr.add(ob)
    x, s = cups[-1]  # coffee to go
    for name, profile, mat in (("coffee", [(0.0, 0.0), (0.0, 0.028), (0.088, 0.036)], "headliner"), ("sleeve", [(0.026, 0.0312), (0.027, 0.0322), (0.062, 0.0352), (0.063, 0.0342)], "decor"), ("coffee_lid", [(0.084, 0.0375), (0.092, 0.0378), (0.095, 0.034), (0.102, 0.032), (0.102, 0.028), (0.098, 0.0265), (0.098, 0.0)], "trim")):
        ob = lathe(name, profile, mat, 24, TO_Z)
        ob.data.transform(Matrix.Translation((x, Y(s), 0.606)))
        fr.add(ob)
    # armrest with a seam around the lid
    if not old:
        rounded("armrest_box", -0.108, 0.108, 2.70, 3.05, floor + 0.02, 0.625, "lower", 0.015)
        rounded("armrest_lid", -0.113, 0.113, 2.685, 3.06, 0.628, 0.674, "seat", 0.018)
        ring = [(x, s, 0.6742) for x, s in ((-0.086, 2.712), (0.086, 2.712), (0.086, 3.033), (-0.086, 3.033), (-0.086, 2.712))]
        fr.seam(ring, (0, 0, 1))
        rounded("rear_vent", -0.070, 0.070, 3.045, 3.056, 0.52, 0.585, "wheelwell", 0.004, seg=1)
        for k in range(4):
            rounded("slat", -0.066, 0.066, 3.050, 3.0595, 0.530 + k * 0.014, 0.533 + k * 0.014, "trim", 0.001, seg=1)

    # pedals: rubber on metal; older cars have three
    metal = "rim" if sport else "trim"
    pads = [(0.455, 0.036, 0.385, 0.450)] + ([(0.545, 0.028, 0.385, 0.450)] if old else [])
    for x, w, z0, z1 in pads:
        lean = dict(tilt=-28, pivot=(1.90, (z0 + z1) / 2))
        rounded("pedal", x - w, x + w, 1.892, 1.904, z0, z1, metal, 0.005, **lean)
        for k in range(4):
            z = z0 + 0.012 + k * (z1 - z0 - 0.024) / 3
            rounded("rib", x - w * 0.82, x + w * 0.82, 1.900, 1.9075, z - 0.003, z + 0.003, "trim" if sport else "interior", 0.001, seg=1, **lean)
        fr.add(tube("pedal_arm", [(x, Y(1.890), (z0 + z1) / 2 + 0.01), (x, Y(1.85), 0.52), (x, Y(1.80), 0.66)], 0.008, "trim"))
    lean = dict(tilt=-34, pivot=(1.90, 0.40))
    rounded("throttle", 0.315, 0.362, 1.892, 1.904, 0.315, 0.485, metal, 0.006, **lean)
    for k in range(7):
        z = 0.332 + k * 0.0225
        rounded("rib", 0.321, 0.356, 1.900, 1.9070, z - 0.003, z + 0.003, "trim" if sport else "interior", 0.001, seg=1, **lean)
    if max(st[4] for st in sp["stations"]) > 0.80:  # a narrow car has the wheel arch there
        rounded("foot_rest", 0.630, 0.700, 1.86, 1.885, floor + 0.05, floor + 0.24, "trim", 0.008, tilt=-35, pivot=(1.87, floor + 0.12))
    for x in (0.40, -0.40):  # mats with a sewn edge
        z = floor + 0.060
        rounded("mat", x - 0.215, x + 0.215, 1.93, 2.60, z - 0.004, z + 0.007, "carpet", 0.004, seg=1)
        fr.seam([(x + a, s, z + 0.0072) for a, s in ((-0.203, 1.942), (0.203, 1.942), (0.203, 2.588), (-0.203, 2.588), (-0.203, 1.942))], (0, 0, 1))


def fix(ob):
    """Turns a closed or tube-like surface outwards."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    c = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
    bm.normal_update()
    if sum((f.calc_center_median() - c).dot(f.normal) * f.calc_area() for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.to_mesh(ob.data)
    bm.free()


# ---------------------------------------------------------------- doors
def doors(fr, sp, kx, floor, rear0, front, back):
    body, C, old = fr.sh, sp["cabin"], sp.get("old")
    from player_car import window_lines
    lower, _ = window_lines(body, front + 0.04, back - 0.015)
    door0, door1 = max(front + 0.10, lower[0][0]), min(back - 0.06, lower[-1][0])
    marks = door_marks(sp)
    cuts = sorted({door0, door1, *(s for m in marks for s in m if door0 < s < door1)})
    names = ("door_fl", "door_fr", "door_rl", "door_rr")
    for sgn in (1, -1):
        # their top closes the gap up to the window
        for a, b in zip(cuts, cuts[1:]):
            cols = []
            for s, _ in line((a, 0), (b, 0), max(2, int((b - a) / 0.09))):
                z = interp(lower, (s - lower[0][0]) / (lower[-1][0] - lower[0][0]))[1]
                x = abs(body.side(s, z - 0.006)[0].x)
                z -= C["dz"]
                cols.append([(sgn * p, body.Y(s), q) for p, q in ((0.808 * kx, 0.880), (0.812 * kx, 0.905), (x - 0.030, z - 0.001), (x - 0.004, z - 0.006))])
            k = next((i for i, m in enumerate(marks) if m[0] <= (a + b) / 2 <= m[1]), None)
            tag(fr.add(loft("door_top", cols, "interior")), None if k is None else names[k * 2 + (sgn < 0)])
        for i, (a, b) in enumerate(marks):
            door = names[i * 2 + (sgn < 0)]
            X = lambda v: sgn * v * kx
            part = lambda name, x0, x1, *args, **k: tag(fr.rounded(name, X(x0), X(x1), *args, **k), door)
            sew = lambda pts, n=(-1, 0, 0): tag(fr.seam([(X(x), s, z) for x, s, z in pts], (sgn * n[0], n[1], n[2])), door)
            shut0, shut1 = a - C["ds"], b - C["ds"]
            a, b = shut0 + (0.05 if i == 0 else 0.035), shut1 - 0.035
            if i == 0 and a > 1.66:
                a -= 0.05  # nothing hides the front edge here
            low = min(floor + 0.075, sp["side_lines"][0][-1 if len(marks) > 1 else 4][1] + 0.010 - C["dz"])
            if i:
                b = min(b, rear0 - 0.03)
            m = (a + b) / 2
            # three layers: a soft shoulder, upholstery, a hard lower part with a pocket
            part("door_card", 0.805, 0.850, a, b, low, 0.905, "lower", 0.02)
            part("door_shoulder", 0.791, 0.815, a + 0.012, b - 0.012, 0.842, 0.902, "interior", 0.011)
            sew([(0.7903, a + 0.04, 0.852), (0.7903, b - 0.04, 0.852)])
            part("door_decor", 0.788, 0.81, a + 0.05, b - 0.03, 0.806, 0.834, "decor", 0.004)
            part("door_line", 0.7865, 0.80, a + 0.05, b - 0.03, 0.8035, 0.8065, "chrome" if old else "rim", 0.001, seg=1)
            if not old:
                part("door_glow", 0.789, 0.80, a + 0.05, b - 0.03, 0.7985, 0.8015, "ambient", 0.001, seg=1)
            ob = part("door_insert", 0.791, 0.812, a + 0.10, b - 0.04, 0.665, 0.792, "seat_insert", 0.010)
            uv = ob.data.uv_layers.new(name="UVMap")
            for loop in ob.data.loops:
                v = ob.data.vertices[loop.vertex_index].co
                uv.data[loop.index].uv = (v.y, v.z)
            sew([(0.7903, a + 0.13, 0.782), (0.7903, b - 0.07, 0.782)])
            r0, r1 = max(m - 0.10, b - 0.60), b - 0.05
            part("armrest", 0.722, 0.815, r0, r1, 0.612, 0.664, "seat", 0.019)
            sew([(0.739, r0 + 0.17, 0.6643), (0.739, r1 - 0.03, 0.6643)], (0, 0, 1))
            part("switch_panel", 0.735, 0.785, r0 + 0.020, r0 + 0.160, 0.655, 0.6665, "trim", 0.004, seg=2)
            # handle in a hollow
            h = a + 0.50 if i == 0 else a + 0.14
            if h + 0.14 > b:
                h = m - 0.06
            part("handle_cup", 0.7885, 0.800, h - 0.012, h + 0.142, 0.722, 0.778, "wheelwell", 0.004)
            part("inner_handle", 0.773, 0.7835, h, h + 0.118, 0.742, 0.760, "chrome", 0.0045)
            part("handle_root", 0.775, 0.795, h + 0.112, h + 0.130, 0.740, 0.762, "chrome", 0.004, seg=2)
            if old:  # cranks and a pull strap
                c = r0 + 0.02
                tag(fr.add(tube("winder", [(X(0.782), fr.Y(c), 0.700), (X(0.772), fr.Y(c + 0.05), 0.694), (X(0.768), fr.Y(c + 0.108), 0.700)], 0.0055, "chrome")), door)
                part("winder_hub", 0.775, 0.795, c - 0.014, c + 0.014, 0.686, 0.714, "chrome", 0.006, seg=2)
                part("winder_knob", 0.738, 0.770, c + 0.096, c + 0.120, 0.688, 0.712, "trim", 0.009)
                part("lock_pin", 0.818, 0.824, b - 0.10, b - 0.094, 0.90, 0.945, "chrome", 0.002, seg=1)
            else:
                for k in range(4 if sgn > 0 and i == 0 else 1):
                    w, x = r0 + 0.066 + 0.040 * (k // 2), 0.748 if k % 2 else 0.767
                    part("window_switch", x - 0.0075, x + 0.0075, w, w + 0.030, 0.664, 0.6735, "interior", 0.003, seg=2)
                    part("switch_tip", x - 0.0072, x + 0.0072, w + 0.0255, w + 0.030, 0.6695, 0.6745, "rim", 0.001, seg=1)
                if i == 0 and sgn > 0:
                    fr_knob = lathe("mirror_knob", [(0.0, 0.010), (0.008, 0.009), (0.009, 0.0)], "rim", 20, TO_Z)
                    fr_knob.data.transform(Matrix.Translation((X(0.760), fr.Y(r0 + 0.042), 0.6665)))
                    tag(fr.add(fr_knob), door)
            # pocket and loudspeaker
            p0, p1 = (a + 0.40, b - 0.06) if i == 0 else (a + 0.30, b - 0.05)
            if p1 - p0 > 0.15:
                part("door_pocket", 0.760, 0.815, p0, p1, low + 0.03, 0.485, "lower", 0.016)
                part("pocket_hole", 0.7655, 0.803, p0 + 0.012, p1 - 0.012, 0.478, 0.4862, "wheelwell", 0.002, seg=1)
                part("pocket_edge", 0.7575, 0.7625, p0 + 0.015, p1 - 0.015, 0.474, 0.479, "chrome" if old else "rim", 0.001, seg=1)
            at = Matrix.Translation((X(0.804), fr.Y(a + (0.245 if i == 0 else 0.17)), 0.47)) @ (Matrix.Rotation(math.pi, 4, "Z") if sgn > 0 else Matrix())
            rings = [(0.0, 0.0)] + [(h2, r2) for k in range(4) for h2, r2 in ((0.0030, 0.014 + k * 0.0135), (0.0012, 0.0205 + k * 0.0135))] + [(0.004, 0.066)]
            for name, profile, mat in (("speaker", rings, "trim"), ("speaker_ring", [(0.0, 0.065), (0.006, 0.066), (0.007, 0.069), (0.006, 0.072), (0.0, 0.074)], "chrome" if old else "rim")):
                spk = lathe(name, profile, mat, 22, angle=80, outwards=True)
                spk.data.transform(at)
                tag(fr.add(spk), door)
            # a sill that stays when the door opens
            s1 = shut1 - 0.02 if i == 0 or shut1 < rear0 else rear0
            fr.rounded("sill", X(0.735), X(0.803), shut0 - 0.02, s1, floor + 0.02, low + 0.016, "lower", 0.008)
            fr.rounded("scuff_plate", X(0.747), X(0.792), shut0 + 0.16, s1 - 0.10, low + 0.010, low + 0.0175, "rim", 0.002, seg=1)
        # panelling behind the last door, up to the rear seats
        last = marks[-1][1] - C["ds"]
        if last < rear0 - 0.05:
            fr.rounded("side_panel", sgn * 0.79 * kx, sgn * 0.84 * kx, last - 0.032, rear0 + 0.02, floor + 0.03, 0.905, "interior", 0.02)


def belts(fr, sp, kx, floor):
    """The front belts hang from the pillar behind the front door."""
    body, C = fr.sh, sp["cabin"]
    marks = door_marks(sp)
    s = marks[0][1] + (0.0 if len(marks) > 1 else 0.055)
    zs = 1.02 + C["dz"], min(1.24 + C["dz"], body.top(0, s)[0].z - 0.17)
    for sgn in (1, -1):
        wall = lambda z: abs(body.side(s, z)[0].x) - (0.082 if len(marks) > 1 else 0.055)
        x0, x1 = wall(zs[0]), wall(zs[1])
        # webbing: over the ring at the top, down to the sill
        pts = [(x1, zs[1]), (x0, zs[0]), (0.735 * kx, 0.80 + C["dz"]), (0.725 * kx, floor + C["dz"] + 0.10)]
        rows = [[(sgn * (x + d), body.Y(s) + w, z) for d, w in ((0, -0.023), (0, 0.023), (0.0025, 0.023), (0.0025, -0.023), (0, -0.023))] for x, z in path(pts, 0.08)]
        web = loft("belt", rows, "carpet", 40, face_up=False)
        fix(web)
        body.add(web)
        body.add(beveled(box("belt_ring", *sorted((sgn * (x1 - 0.010), sgn * (x1 + 0.014))), body.Y(s) - 0.032, body.Y(s) + 0.032, zs[1] - 0.012, zs[1] + 0.030, "trim"), 0.007, 2))
        z = 0.74 + C["dz"]
        body.add(beveled(box("belt_tongue", *sorted((sgn * (0.720 * kx), sgn * (0.733 * kx))), body.Y(s) - 0.026, body.Y(s) + 0.026, z - 0.045, z, "chrome"), 0.003, 1))


# ---------------------------------------------------------------- everything
def cabin(body):
    """@returns height of the inside mirror and its place along the car"""
    sp = body.spec
    C = sp["cabin"]
    old = sp.get("old")
    fr = Frame(body, C["ds"], C["dz"])
    rounded = fr.rounded
    kx = max(st[4] for st in sp["stations"]) / 0.93
    ws, fw, rg = (station(body, t) for t in ("windshield", "front_window", "rear_glass"))
    floor = max(0.24, sp["stations"][5][1] + 0.02 - C["dz"])
    rear0 = min(3.30, sp["front_axle"] + sp["wheelbase"] - sp["wheel_r"] - 0.10 - C["ds"])
    rounded("floor", -0.85 * kx, 0.85 * kx, 1.60, rear0, floor, floor + 0.06, "carpet", 0.01)
    rounded("floor_rear", -0.60, 0.60, rear0 - 0.02, body.L - 0.45 - C["ds"], floor, floor + 0.06, "carpet", 0.01)
    dashboard(fr, sp, kx, floor)
    console(fr, sp, floor)
    seats(fr, sp)
    doors(fr, sp, kx, floor, rear0, ws[0], rg[0])
    belts(fr, sp, kx, floor)
    s0, s1, z1, w = C["shelf"]  # what covers the luggage, in the car's own coordinates
    if sp["lid"] == "boot" and C["rear"] is None:  # two seats and a carpeted deck behind them
        rounded("deck", -w, w, s0 - C["ds"], s1 - C["ds"], 0.35, z1 - C["dz"], "carpet", 0.03)
        rounded("bulkhead", -0.72, 0.72, s0 - 0.06 - C["ds"], s0 + 0.02 - C["ds"], 0.35, z1 + 0.10 - C["dz"], "seat", 0.03)
    else:
        rounded("parcel_shelf", -w, w, s0 - C["ds"], s1 - C["ds"], z1 - C["dz"], z1 + 0.03 - C["dz"], "carpet", 0.01)
    # covers over the wheel arches
    for sc in (sp["front_axle"], sp["front_axle"] + sp["wheelbase"]):
        r, zc = sp["wheel_r"] + 0.085, sp["wheel_r"] + 0.005
        for sgn in (1, -1):
            x0, x1 = sgn * (sp["track"] - 0.150), sgn * (max(st[4] for st in sp["stations"]) - 0.035)
            cols = []
            for i in range(21):
                a = math.radians(180 * i / 20)
                y, z = body.Y(sc) - math.cos(a) * r, zc + math.sin(a) * r
                cols.append([(x0, y, zc - 0.10), (x0, y, z), (x1, y, z)])
            body.add(loft("arch_cover", cols, "carpet", 50))

    # headliner under the glass roof; the painted roof rails have their own lining in the game
    cols = []
    hw = fw[5] * 0.855
    for i in range(17):
        x = -hw + 2 * hw * i / 16
        cols.append([(x, body.Y(s), body.top(x, s)[0].z - 0.012 - C["dz"]) for s, _ in line((fw[0] - 0.005, 0), (rg[0] - 0.01, 0), 8)])
    ceiling = loft("headliner", cols, "headliner")
    ceiling.data.flip_normals()
    fr.add(ceiling)
    # grab handles over the doors, none for the driver
    marks = door_marks(sp)
    for i, (a, b) in enumerate(marks):
        s = (max(a, fw[0]) + min(b, rg[0])) / 2 + 0.03
        for sgn in (-1,) if i == 0 else (1, -1):
            x = hw - 0.012
            p = [Vector((sgn * (x - dx), body.Y(s + ds), body.top(x, s + ds)[0].z - dz)) for ds, dx, dz in ((-0.095, 0, 0.016), (-0.080, 0.012, 0.038), (-0.055, 0.018, 0.046), (0.055, 0.018, 0.046), (0.080, 0.012, 0.038), (0.095, 0, 0.016))]
            body.add(tube("grab_handle", p, 0.0075, "headliner"))

    # rear-view mirror, sun visors, roof console: they hang from the top of the windscreen
    fr = Frame(body, fw[0] - 2.24, body.top(0, fw[0])[0].z - 1.46)
    zm = 1.295 if fr.dz < 0.2 else 1.255
    if old or sp.get("upright"):  # behind an upright windscreen everything hangs further back
        at = next(s for s in (2.0 + 0.01 * i for i in range(80)) if fr.top_z(0, s) - 0.045 > zm + 0.033)
        fr = Frame(body, fr.ds + at - 2.0, fr.dz)
    fr.rounded("mirror_shell", -0.125, 0.125, 2.035, 2.062, zm - 0.033, zm + 0.033, "trim", 0.012)
    fr.panel("mirror_face", -0.117, 0.117, 2.0630, 2.0630, zm - 0.026, zm + 0.026, "mirror_c")
    fr.rounded("mirror_stem", -0.014, 0.014, 2.00, 2.04, zm + 0.005, fr.top_z(0, 2.00) - 0.004, "trim", 0.004)
    zc = fr.top_z(0, 2.19)
    if old:
        fr.rounded("roof_lamp", -0.045, 0.045, 2.24, 2.31, zc - 0.026, zc - 0.010, "chrome", 0.005)
        fr.rounded("roof_lens", -0.038, 0.038, 2.247, 2.303, zc - 0.031, zc - 0.020, "headliner", 0.004)
    else:
        fr.rounded("roof_console", -0.10, 0.10, 2.17, 2.33, zc - 0.045, zc - 0.012, "headliner", 0.012)
        for x in (0.052, -0.052):
            fr.rounded("map_lamp", x - 0.026, x + 0.026, 2.200, 2.245, zc - 0.0475, zc - 0.040, "lamp_glass", 0.003, seg=1)
            fr.rounded("lamp_key", x - 0.018, x + 0.018, 2.258, 2.276, zc - 0.0480, zc - 0.040, "trim", 0.002, seg=1)
        fr.rounded("glasses_case", -0.078, 0.078, 2.288, 2.322, zc - 0.0475, zc - 0.040, "trim", 0.003, seg=1)
    for x in (DRV, -DRV):
        zv = min(fr.top_z(x + dx, 2.27) for dx in (-0.17, 0.17))  # its lowest corner decides
        fr.rounded("visor", x - 0.17, x + 0.17, 2.27, 2.405, zv - 0.036, zv - 0.020, "headliner", 0.008)
        fr.rounded("visor_mirror", x - 0.062, x + 0.062, 2.300, 2.372, zv - 0.0385, zv - 0.030, "interior", 0.003, seg=1)
        fr.rounded("visor_rod", x - 0.178, x + 0.178, 2.268, 2.277, zv - 0.029, zv - 0.021, "trim", 0.003, seg=1)
    return zm + fr.dz, fr.Y(2.15)


# ---------------------------------------------------------------- steering wheel
def steering_wheel(sh):
    import bpy
    sp = sh.spec
    old, sport = sp.get("old"), sp.get("sport")
    from player_car import emblem
    axis = Vector((0, math.sin(math.radians(62)), math.cos(math.radians(62))))
    C = sp["cabin"]
    at = Vector((DRV, sh.Y(2.34 + C["ds"]), 0.925 + C["dz"]))
    turn = Vector((1, 0, 0)).rotation_difference(axis).to_matrix().to_4x4()
    for r, x0, x1, mat in ((0.044, -0.30, -0.045, "trim"), (0.052, -0.115, -0.050, "interior")):
        column = cylinder_x("column", 0, 0, 0, r, x0, x1, mat, 28)
        column.data.transform(Matrix.Translation(at) @ turn)
        sh.add(smooth(column, 50))
    for sgn in (1, -1):  # stalks get thicker towards their tips
        root = at - axis * 0.082
        ends = [root + Vector((sgn * x, y, z)) for x, y, z in ((0.03, 0, 0), (0.09, 0.004, 0.008), (0.135, 0.010, 0.014))]
        sh.add(tube("stalk", ends, 0.0045, "trim"))
        sh.add(tube("stalk_tip", [ends[-1], ends[-1] + Vector((sgn * 0.022, 0.003, 0.0025)), ends[-1] + Vector((sgn * 0.044, 0.006, 0.005))], 0.0078, "trim"))
        sh.add(tube("stalk_ring", [ends[-1] + Vector((sgn * 0.012, 0.0016, 0.0014)), ends[-1] + Vector((sgn * 0.016, 0.0022, 0.0018))], 0.0083, "chrome" if old else "rim"))

    # modelled flat, facing +Z; local -Y is twelve o'clock once the wheel is tilted
    R, thick = 0.180, 0.0115 if old else 0.0160

    def radius(t):  # t = 0 at the top
        p = math.pi - abs(t)
        if not sport or p > 1.1:
            return R
        flat = 0.152 / math.cos(p)
        return R - math.log(1 + math.exp((R - flat) / 0.004)) * 0.004  # rounded corners

    def rim(tk, mat, half=None):
        rows = []
        n = 96
        for i in range(n + 1):
            t = -math.pi + 2 * math.pi * i / n
            k = 1 if old else 1 + 0.16 * math.exp(-(((abs(t) - 0.98) / 0.20) ** 2)) + 0.10 * math.exp(-(((abs(t) - 2.0) / 0.22) ** 2))
            c = Vector((math.sin(t), -math.cos(t), 0))
            a0, a1 = half or (0, 2 * math.pi)
            m = 14 if half is None else 3
            rows.append([c * (radius(t) + math.cos(a) * tk * k) + Vector((0, 0, math.sin(a) * tk * k * 1.08)) for a in (a0 + (a1 - a0) * j / m for j in range(m + 1))])
        ob = loft("rim", rows, mat, 80, face_up=half is not None)
        if half is None:
            f = ob.data.polygons[0]
            c = f.center.copy()
            c = c.normalized() * R
            if (f.center - c).dot(f.normal) < 0:
                ob.data.flip_normals()
        return ob

    parts = [rim(thick, "trim" if old else "seat")]
    if not old:  # the seam on the inner side of the leather
        parts.append(rim(thick + 0.0005, "stitch", (math.pi - 0.42, math.pi - 0.30)))
    mirrored = lambda pts: pts + [(-x, y) for x, y in reversed(pts) if abs(x) > 1e-6]
    if old:
        for ang in (72, -72):
            turned = Matrix.Rotation(math.radians(ang), 4, "Z")
            blade = plate("spoke", [(-0.017, 0.03), (0.017, 0.03), (0.012, 0.176), (-0.012, 0.176)], -0.008, -0.001, "chrome", 0.002)
            slot = plate("spoke_slot", [(-0.006, 0.075), (0.006, 0.075), (0.0045, 0.155), (-0.0045, 0.155)], -0.002, 0.0002, "trim", 0.001, 1)
            for o in (blade, slot):
                o.data.transform(turned)
                parts.append(o)
        parts.append(lathe("horn_ring", [(-0.002, 0.098), (0.002, 0.100), (0.002, 0.104), (-0.002, 0.106)], "chrome", 56, TO_Z))
        parts.append(lathe("pad", [(-0.03, 0.050), (0.006, 0.052), (0.013, 0.046), (0.016, 0.034), (0.0165, 0.0)], "interior", 48, TO_Z, angle=60))
        parts.append(lathe("pad_ring", [(0.0125, 0.0475), (0.0155, 0.0445), (0.0165, 0.0405), (0.0150, 0.039)], "chrome", 48, TO_Z))
        lift = 0.0165
    else:
        for sgn in (1, -1):
            f = lambda pts: [(sgn * x, y) for x, y in pts]
            parts.append(plate("spoke", f([(0.045, -0.034), (0.120, -0.024), (0.168, -0.020), (0.168, 0.018), (0.120, 0.022), (0.045, 0.036)]), -0.012, 0.004, "trim", 0.004))
            parts.append(plate("spoke_edge", f([(0.060, 0.024), (0.120, 0.0165), (0.170, 0.013), (0.170, 0.019), (0.120, 0.023), (0.060, 0.032)]), 0.000, 0.0062, "rim", 0.0015, 1))
            # a round key pad and a rocker
            ring = lathe("keys", [(0.003, 0.0165), (0.0075, 0.0160), (0.0080, 0.0085), (0.0066, 0.0075), (0.0082, 0.0065), (0.0082, 0.0)], "interior", 24, TO_Z, angle=30)
            ring.data.transform(Matrix.Translation((sgn * 0.092, -0.004, 0)))
            parts.append(ring)
            for k in (0, 1):
                parts.append(plate("rocker", f([(0.120 + k * 0.018, -0.016), (0.135 + k * 0.018, -0.0145), (0.135 + k * 0.018, 0.010), (0.120 + k * 0.018, 0.0115)]), 0.003, 0.0078, "interior", 0.002, 1))
        if sport:
            for sgn in (1, -1):  # two slim blades, paddles behind the wheel
                f = lambda pts: [(sgn * x, y) for x, y in pts]
                parts.append(plate("spoke", f([(0.012, 0.035), (0.032, 0.035), (0.046, 0.155), (0.030, 0.155)]), -0.010, 0.003, "rim_dark", 0.003))
                parts.append(plate("paddle", f([(0.085, -0.055), (0.150, -0.085), (0.158, -0.070), (0.150, -0.005), (0.085, -0.010)]), -0.034, -0.030, "rim_dark", 0.0015, 1))
        else:
            parts.append(plate("spoke", mirrored([(0.024, 0.04), (0.017, 0.10), (0.021, 0.172)]), -0.010, 0.002, "trim", 0.003))
            parts.append(plate("spoke_edge", mirrored([(0.0145, 0.06), (0.0095, 0.10), (0.0135, 0.169)]), 0.000, 0.0050, "rim", 0.0015, 1))
        pad = rounded_path([(0.0, -0.050), (0.040, -0.049), (0.064, -0.037), (0.066, -0.005), (0.055, 0.030), (0.034, 0.055), (0.0, 0.060)], 0.012)
        parts.append(plate("pad", mirrored(pad), -0.030, 0.0165, "interior", 0.011, 4))
        lift = 0.0165
    e = emblem(0.021, sp.get("emblem", "chevron"))
    e.data.transform(Matrix.Translation((0, 0.002, lift)) @ Matrix.Rotation(math.pi, 4, "Z"))
    parts.append(e)
    if not old:
        parts.append(beveled(box("mark", -0.009, 0.009, -0.1972, -0.1628, -0.0182, 0.0182, "caliper"), 0.006, 2))
    sw = join(parts, "steering_wheel")
    sw.rotation_euler = (math.radians(-62), 0, 0)
    sw.location = at
    bpy.context.view_layer.update()  # matrix_world is stale until the scene is evaluated
    a = sw.matrix_world.to_3x3() @ Vector((0, 0, 1))
    sw["axis"] = [a.x, a.z, -a.y]  # in three.js axes
