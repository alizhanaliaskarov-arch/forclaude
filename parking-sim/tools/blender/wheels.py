"""Wheels: one tyre with its brake disc, a set of rims to choose from, one caliper.

Everything is modelled for a radius of 0.335 m, axle along X, outer face towards +X. The game
scales it to the wheel of each car, so every rim fits every car.
"""
import bmesh
import math
from mathutils import Matrix
from carlib import beveled, box, join, lathe, loft, new_object, smooth  # noqa: F401
from player_car import emblem

R = 0.335
TURN = 2 * math.pi


def tyre():
    """Rubber, the barrel of the rim and the brake disc: the same behind every rim."""
    W = 0.113
    side = [(0.1045, 0.322), (0.110, 0.313), (W, 0.299), (W - 0.0015, 0.288), (W, 0.276), (0.109, 0.254), (0.098, 0.240)]
    side = [(x, r) for x, r in side]
    parts = [
        lathe("sidewall", side, "tire", 72),
        lathe("sidewall", [(-x, r) for x, r in side], "tire", 72),
    ]
    tread = [(-0.1045, 0.322), (-0.098, 0.3300), (-0.088, 0.3340)]
    for c in (-0.052, 0.0, 0.052):  # three grooves around
        tread += [(c - 0.0055, 0.335), (c - 0.0045, 0.3275), (c + 0.0045, 0.3275), (c + 0.0055, 0.335)]
    tread += [(0.088, 0.3340), (0.098, 0.3300), (0.1045, 0.322)]
    parts.append(lathe("tread", [(x, r) for x, r in tread], "tread", 72, angle=30))
    parts.append(lathe("barrel", [(0.092, 0.238), (0.080, 0.226), (-0.085, 0.222), (-0.095, 0.238)], "rim_dark", 64))
    parts.append(lathe("disc", [(-0.016, 0.075), (-0.016, 0.168), (-0.004, 0.168), (-0.004, 0.090), (0.030, 0.086), (0.034, 0.070), (0.034, 0.0)], "brake_disc", 56))
    for i in range(12):  # drilled in curved rows
        for k in range(3):
            a, r = i * TURN / 12 + k * 0.11, 0.108 + k * 0.021
            hole = lathe("hole", [(-0.0036, 0.0036), (-0.0036, 0.0)], "wheelwell", 6, outwards=True)
            hole.data.transform(Matrix.Translation((0, math.sin(a) * r, math.cos(a) * r)))
            parts.append(hole)
    parts.append(lathe("valve", [(0.0, 0.004), (0.022, 0.003), (0.022, 0.0)], "trim", 8, Matrix.Translation((0.094, math.sin(0.3) * 0.209, math.cos(0.3) * 0.209))))
    return join(parts, "tyre")


# ---------------------------------------------------------------- rims
LIP = [(0.078, 0.217), (0.094, 0.221), (0.1005, 0.229), (0.1005, 0.237), (0.095, 0.242)]
# radius, half width, front face, back face of one arm of the first rim
ARM = ((0.040, 0.0150, 0.072, 0.040), (0.095, 0.0115, 0.079, 0.045), (0.160, 0.0100, 0.087, 0.053), (0.208, 0.0110, 0.0925, 0.058), (0.224, 0.0155, 0.0930, 0.058))


def arm(angle, rows=ARM, wide=1.0, sweep=0.0, dark=False):
    """One arm: bright machined face, dark sides, dished towards the hub. `sweep` bends it (radians)."""
    bm = bmesh.new()
    out = []
    for r, w, front, back in rows:
        w *= wide
        t = sweep * (r / 0.224) ** 1.4
        section = ((back, -w * 0.8), (front - 0.006, -w), (front, -w + 0.0028), (front, w - 0.0028), (front - 0.006, w), (back, w * 0.8))
        out.append([bm.verts.new((x, y * math.cos(t) + r * math.sin(t), r * math.cos(t) - y * math.sin(t))) for x, y in section])
    for a, b in zip(out, out[1:]):
        for i in range(6):
            f = bm.faces.new((a[i], a[(i + 1) % 6], b[(i + 1) % 6], b[i]))
            f.material_index = 0 if i == 2 and not dark else 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = new_object("arm", bm, ["rim", "rim_dark"])
    ob.data.transform(Matrix.Rotation(angle, 4, "X"))
    return smooth(ob, 35)


def centre(count=5, hub="rim_dark"):
    parts = [
        lathe("lip", LIP, "rim", 72),
        lathe("hub", [(0.050, 0.064), (0.074, 0.062), (0.079, 0.052), (0.079, 0.036), (0.084, 0.034), (0.086, 0.028), (0.086, 0.0)], hub, 40),
    ]
    for i in range(count):
        a = i * TURN / count + 0.63
        nut = lathe("nut", [(0.070, 0.0105), (0.086, 0.0095), (0.088, 0.007), (0.088, 0.0)], "chrome", 12)
        nut.data.transform(Matrix.Translation((0, math.sin(a) * 0.048, math.cos(a) * 0.048)))
        parts.append(nut)
    cap = emblem(0.024)
    cap.data.transform(Matrix.Translation((0.085, 0, 0)) @ Matrix.Rotation(math.radians(90), 4, "Y"))
    return parts + [cap]


def twin():
    """Five pairs of thin arms."""
    return centre() + [arm(i * TURN / 5 + off) for i in range(5) for off in (-0.135, 0.135)]


def star():
    """Five broad arms with a dark channel along each."""
    parts = centre()
    for i in range(5):
        a = i * TURN / 5
        parts.append(arm(a, wide=2.35))
        g = box("channel", 0.0, 0.0012, -0.006, 0.006, 0.0, 0.110, "rim_dark")
        g.data.transform(Matrix.Rotation(a, 4, "X") @ Matrix.Translation((0.0815, 0, 0.088)) @ Matrix.Rotation(0.105, 4, "Y"))
        parts.append(g)
    return parts


def multi():
    """Fifteen slim arms."""
    return centre() + [arm(i * TURN / 15, wide=0.55) for i in range(15)]


def mesh():
    """Crossed arms, like on classic racing wheels."""
    parts = centre(hub="rim")
    for i in range(10):
        parts.append(arm(i * TURN / 10, wide=0.5, sweep=0.42))
        parts.append(arm(i * TURN / 10, wide=0.5, sweep=-0.42))
    return parts


def turbine():
    """Ten curved blades. They are not mirrored on the other side of the car, as on real cars."""
    rows = tuple((r, w * k, f, b) for (r, w, f, b), k in zip(ARM, (0.75, 1.0, 1.55, 2.0, 1.7)))
    return centre() + [arm(i * TURN / 10, rows, sweep=0.55) for i in range(10)]


def aero():
    """A nearly closed disc with slots: good for economy, easy to clean."""
    parts = centre()
    parts.append(lathe("backing", [(0.056, 0.224), (0.052, 0.060)], "rim_dark", 64))
    rows = tuple((r, r * 0.235, f, b) for r, f, b in ((0.070, 0.078, 0.060), (0.120, 0.084, 0.064), (0.170, 0.0885, 0.066), (0.222, 0.093, 0.066)))
    for i in range(10):
        parts.append(arm(i * TURN / 10, rows))
    return parts


def eight():
    """Eight straight arms, a common cast wheel."""
    return centre() + [arm(i * TURN / 8, wide=1.25) for i in range(8)]


def steel():
    """Pressed steel: a ring of slots around a raised crown, a small bright cap."""
    dish = [(0.093, 0.224), (0.070, 0.214), (0.052, 0.196), (0.050, 0.178), (0.064, 0.140), (0.072, 0.118), (0.070, 0.092), (0.058, 0.074), (0.058, 0.0)]
    parts = [lathe("lip", LIP, "rim", 72), lathe("dish", dish, "rim", 72, angle=60, outwards=True)]
    for i in range(16):
        slot = beveled(box("slot", 0.0, 0.0016, -0.0095, 0.0095, -0.0155, 0.0155, "wheelwell"), 0.0007, 1)
        slot.data.transform(Matrix.Rotation(i * TURN / 16, 4, "X") @ Matrix.Translation((0.0585, 0, 0.158)) @ Matrix.Rotation(-0.353, 4, "Y"))
        parts.append(slot)
    for i in range(4):
        a = i * TURN / 4 + 0.4
        nut = lathe("nut", [(0.066, 0.011), (0.081, 0.010), (0.083, 0.007), (0.083, 0.0)], "chrome", 6)
        nut.data.transform(Matrix.Translation((0, math.sin(a) * 0.082, math.cos(a) * 0.082)))
        parts.append(nut)
    parts.append(lathe("cap", [(0.056, 0.056), (0.078, 0.053), (0.088, 0.038), (0.092, 0.0)], "chrome", 48, angle=70))
    return parts


RIMS = (twin, star, multi, mesh, turbine, aero, eight, steel)


def caliper():
    """A curved block over the rear top of the disc, outside face towards +X."""
    bm = bmesh.new()
    rows = []
    for i in range(11):
        a = math.radians(22 + 56 * i / 10)
        swell = 0.004 * math.sin(math.pi * i / 10)
        rows.append([bm.verts.new((x, math.sin(a) * r, math.cos(a) * r)) for x, r in ((-0.030, 0.118), (0.034 + swell, 0.118), (0.040 + swell, 0.128), (0.040 + swell, 0.178), (0.032 + swell, 0.189), (-0.030, 0.189))])
    for p, q in zip(rows, rows[1:]):
        for i in range(6):
            bm.faces.new((p[i], p[(i + 1) % 6], q[(i + 1) % 6], q[i]))
    bm.faces.new(rows[0])
    bm.faces.new(list(reversed(rows[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = smooth(new_object("caliper", bm, ["caliper"]), 40)
    parts = [ob]
    for a in (34, 66):
        a = math.radians(a)
        b = lathe("bolt", [(0.038, 0.009), (0.047, 0.008), (0.048, 0.0)], "chrome", 14)
        b.data.transform(Matrix.Translation((0, math.sin(a) * 0.153, math.cos(a) * 0.153)))
        parts.append(b)
    return join(parts, "caliper")


def build():
    objects = [tyre(), caliper()]
    for make in RIMS:
        objects.append(join(make(), "rim_" + make.__name__))
    return objects
