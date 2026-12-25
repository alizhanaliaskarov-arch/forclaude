"""Doors, bonnet and boot: cuts them out of the finished shell, gives the openings and the panels
their edges, and builds what appears behind them (door cards, engine bay, luggage compartment).

Every vertex carries the number of its panel in the attribute `_panel` (0 = the body); the game
turns the panels around the hinges written into the property "panels" of the body.
"""
import bpy
import bmesh
import json
import math
from mathutils import Vector, Matrix
from mathutils.kdtree import KDTree
from carlib import MATS, box, beveled, cylinder_x, interp, lathe, lettering, line, loft, new_object, path, rounded_path, smooth

IDS = dict(door_fl=1, door_fr=2, door_rl=3, door_rr=4, hood=5, boot=6)
TO_Z = Matrix.Rotation(math.radians(-90), 4, "Y")


def tag(ob, panel):
    ob["panel"] = panel
    return ob


def station(sh, name):
    return next(x for x in sh.spec["stations"] if x[7] == name)


# ---------------------------------------------------------------- outlines
def door_marks(sp):
    """Where the doors begin and end along the car: [(s0, s1), ...] from front to back."""
    lines = sp["side_lines"]
    s0 = lines[0][0][0]
    if len(lines) > 1 and len(lines[1]) == 2 and lines[1][0][0] == lines[1][1][0]:
        b = lines[1][0][0]
        return [(s0, b), (b, lines[2][0][0])]
    return [(s0, lines[0][-1][0])]


def door_outlines(sh, upper):
    """Closed (s, z) outlines of the doors of one side; the window belongs to its door."""
    sp = sh.spec
    marks = door_marks(sp)
    first = sp["side_lines"][0]
    top = lambda s: interp(upper, min(1, max(0, (s - upper[0][0]) / (upper[-1][0] - upper[0][0]))))[1] + 0.006
    crown = lambda a, b: [(s, top(s)) for s, _ in path([(b, 0), (a, 0)], 0.04)]
    if len(marks) == 1:
        a, b = marks[0]
        return [path(first, 0.06) + crown(a, b)]
    (a, b), (_, c) = marks
    zb = first[-1][1]
    front = [p for p in path(first, 0.06) if p[0] < b - 0.01] + [(b, zb)] + path([(b, zb), (b, top(b))], 0.06)[1:] + crown(a, b)[1:]
    axle, zc = sp["front_axle"] + sp["wheelbase"], sp["wheel_r"] + 0.005
    if len(sp["side_lines"][2]) == 2 and sp["side_lines"][2][1][1] == zb:  # clear of the wheel: a plain door
        rear = path([(b, zb), (c, zb), (c, top(c))], 0.06) + crown(b, c)[1:] + path([(b, top(b)), (b, zb)], 0.06)[1:-1]
        return [front, rear]
    r = sp["wheel_r"] + (0.126 if sp.get("black_arches") else 0.0955)
    e0 = math.pi - math.asin((zb - zc) / r)
    e1 = math.acos((c - axle) / r)
    arch = [(axle + math.cos(e0 + (e1 - e0) * i / 10) * r, zc + math.sin(e0 + (e1 - e0) * i / 10) * r) for i in range(11)]
    belt = sp["side_lines"][2][0][1]
    end = min(upper[-1][0] + 0.012, c)
    back = [(c, belt)] if end > c - 0.02 else [(c, belt), (end, belt + 0.012)]
    rear = path([(b, zb), arch[0]], 0.06) + arch[1:] + path([arch[-1]] + back + [(end, top(end))], 0.06)[1:] + crown(b, end)[1:] + path([(b, top(b)), (b, zb)], 0.06)[1:-1]
    return [front, rear]


def bonnet_half(sh, step=None):
    ws = station(sh, "windshield")[0]
    step = step or sh.spec.get("hood_step", 0.05)  # another step helps where a cut fails
    ks, kx = (ws - 0.045) / 1.415, max(st[4] for st in sh.spec["stations"]) / 0.93
    half = [(0, 0.115), (0.40, 0.130), (0.60, 0.168), (0.705, 0.255), (0.752, 0.42), (0.770, 0.70), (0.775, 1.00), (0.762, 1.26), (0.725, 1.345), (0.60, 1.388), (0.38, 1.405), (0, 1.415)]
    if sh.spec.get("sharp_hood"):  # straight lines suit the squarest shape, and its boot can then be cut
        half = [(0, 0.115), (0.40, 0.130), (0.62, 0.175), (0.725, 0.27), (0.765, 0.60), (0.775, 1.00), (0.755, 1.32), (0.69, 1.375), (0.38, 1.405), (0, 1.415)]
    half = (path if sh.spec.get("sharp_hood") else rounded_path)([(x * kx, s * ks) for x, s in half], step)
    return half[:-1] + [(0.0, half[-1][1])]


def lid_half(sh):
    """Surface points around one half of the boot lid or tailgate, from the bumper to the hinge."""
    sp = sh.spec
    z0 = sp["rear_line"]
    if sp["lid"] == "boot":
        rg, tail = station(sh, "rear_glass")[0], station(sh, "trunk")
        x0 = sp.get("lid_x", 0.60)
        top, k, e, g = tail[2] - 0.07, tail[4] / 0.92, sh.L - 0.23, tail[0] + 0.055
        lid = [sh.back(x0, z) for z, _ in path([(z0, 0), (top, 0)], 0.03)]
        lid += [sh.aim(x0 + min(0.09, 0.69 * k - x0) * i / 8, e, tail[2] - 0.065, (0, -math.cos(a), -math.sin(a))) for i, a in enumerate(math.radians(11 * j) for j in range(1, 9))]
        return lid + [sh.top(x * k, s) for x, s in path([(0.695, e - 0.02), (0.70, g + 0.065), (0.66, g), (0.60, g - 0.010)])]
    rg = station(sh, "rear_glass")
    x1 = lamp_cut(sp)
    zl = max(sp["tail"][0][0][1], sp["tail"][0][1][1]) + 0.012
    hinge = rg[0] - 0.055
    w = rg[5] * 0.94
    zh = sh.top(w, hinge)[0].z
    zs = min(zl + 0.05, rg[2] + 0.06)
    wide = min(sh.spec["stations"][-3][4] * 0.89, x1 + 0.10)
    pts = path([(z0, x1), (zl, x1)], 0.03) + path([(zl, x1), (zs, wide), (zh - 0.07, w + 0.012)], 0.03)[1:]
    return [sh.back(x, z) for z, x in pts] + [sh.top(w, s) for s, _ in path([(hinge + 0.05, 0), (hinge, 0)], 0.025)]


def lamp_cut(sp):
    """The lid runs through the rear lamps here."""
    if sp["lid"] == "boot":
        return sp.get("lid_x", 0.60)
    (x0, _), (x1, _) = sp["tail"][0]
    return (x0 + x1) / 2 if sp["tail_style"] == "wide" else x0 - 0.035


def lid_groove(sh):
    half = lid_half(sh)
    p = half[-1][0]
    s = p.y + sh.L / 2
    across = [sh.top(x, s) for x, _ in line((p.x, 0), (0, 0), 14)][1:]
    full = half + across
    full[0] = sh.back(half[0][0].x, sh.spec["rear_line"] + 0.008)  # the rest is the bumper's line
    return full + [(Vector((-a.x, a.y, a.z)), Vector((-n.x, n.y, n.z))) for a, n in reversed(full[:-1])]


# ---------------------------------------------------------------- cutting
def out_of(n):
    d = Vector((0, n.y, n.z))
    return d.normalized()


def ribbon(rows, outer, inner):
    """A cutter between mirrored pairs of points; rows of (point, outward direction)."""
    bm = bmesh.new()
    vs = []
    for p, d in rows:
        a, b = p + d * outer, p - d * inner
        vs.append([bm.verts.new(v) for v in (a, Vector((-a.x, a.y, a.z)), Vector((-b.x, b.y, b.z)), b)])
    for a, b in zip(vs, vs[1:]):
        for k in range(4):
            bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
    bm.faces.new(vs[0])
    bm.faces.new(list(reversed(vs[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_object("cutter", bm, ["cut"])


def prism(sh, outline, sgn):
    bm = bmesh.new()
    a, b = ([bm.verts.new((sgn * x, sh.Y(s), z)) for s, z in outline] for x in (0.35, 1.5))
    n = len(outline)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(a)
    bm.faces.new(b)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_object("cutter", bm, ["cut"])


def boolean(ob, cutter, operation, tolerant=False, careful=False):
    m = ob.modifiers.new("cut", "BOOLEAN")
    m.operation, m.solver, m.object, m.material_mode = operation, "EXACT", cutter, "TRANSFER"
    m.use_hole_tolerant, m.use_self = tolerant, careful
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    return me


def without_cuts(me):
    """Leaves only what was there before the cutter came: an open sheet."""
    k = me.materials.find("cut")
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == k], context="FACES")
    bm.to_mesh(me)
    bm.free()
    return me


def rim(ob, depth):
    """Folds the open edges of a sheet inwards. depth(point, material) -> the inner point or None."""
    me = ob.data
    names = [m.name for m in me.materials]
    paint = names.index("paint")
    bm = bmesh.new()
    bm.from_mesh(me)
    for e in [e for e in bm.edges if len(e.link_faces) == 1 and e.calc_length() > 1e-5]:
        f = e.link_faces[0]
        loop = next(l for l in f.loops if l.edge == e)
        a, b = loop.vert, loop.link_loop_next.vert
        q = [depth(v.co, names[f.material_index]) for v in (a, b)]
        if None in q or (q[0] - a.co).length + (q[1] - b.co).length < 1e-4:
            continue
        w = bm.faces.new([bm.verts.new(c) for c in (b.co, a.co, q[0], q[1])])
        w.material_index = paint
        w.smooth = True
    bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if v.is_boundary], dist=0.00002)
    bm.to_mesh(me)
    bm.free()


# ---------------------------------------------------------------- what is behind the panels
def tube(name, pts, r, mat):
    rows = []
    pts = [Vector(p) for p in pts]
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        u = t.cross(Vector((0.13, 0.31, 0.94))).normalized()
        w = t.cross(u)
        rows.append([p + (u * math.cos(a) + w * math.sin(a)) * r for a in (2 * math.pi * k / 10 for k in range(11))])
    ob = loft(name, rows, mat, 80, face_up=False)
    c = pts[0]
    f = ob.data.polygons[0]
    if (f.center - c).dot(f.normal) < 0:
        ob.data.flip_normals()
    return ob


def arc3(a, b, lift, n=10):
    a, b = Vector(a), Vector(b)
    return [a.lerp(b, i / n) + Vector(lift) * math.sin(math.pi * i / n) for i in range(n + 1)]


def tub(sh, s0, s1, xo, zt, zf, axle, mat, back=None, n=30):
    """An open box following the car's shape, with room for the wheel arches."""
    sp = sh.spec
    r = sp["wheel_r"] + 0.10
    prof = []
    for s, _ in line((s0, 0), (s1, 0), n):
        t = zt(s)
        near = abs(s - axle) < r
        zl = min(t - 0.004, sp["wheel_r"] + r + 0.004) if near else zf
        xi = sp["track"] - 0.17 if near else xo
        prof.append([Vector((x, sh.Y(s), z)) for x, z in ((-xo, t), (-xo, zl), (-xi, zl), (-xi, zf), (xi, zf), (xi, zl), (xo, zl), (xo, t))])
    sh.add(loft("tub", prof, mat, 30))
    for row, d in ((prof[0], 1), (prof[-1], -1)):
        pts = row
        if d < 0 and back is not None:
            pts = [Vector((p.x, p.y, min(p.z, back))) for p in row]
        bm = bmesh.new()
        vs = []
        for p in pts:
            if not vs or (vs[-1].co - p).length > 1e-4:
                vs.append(bm.verts.new(p))
        f = bm.faces.new(vs)
        bm.normal_update()
        if f.normal.y * d < 0:
            f.normal_flip()
        sh.add(new_object("tub_end", bm, [mat]))


def front_trunk(sh):
    """A carpeted well under the bonnet of a car with its engine at the back."""
    sp = sh.spec
    kx = max(st[4] for st in sp["stations"]) / 0.93
    s1, xo, zf = bonnet_half(sh)[-1][1] + 0.012, 0.785 * kx, sp["cladding"] + 0.10
    under = lambda x, s: sh.top(x, s)[0].z
    tub(sh, 0.17, s1, xo, lambda s: under(xo - 0.02, max(s, 0.2)) - 0.042, zf + 0.06, sp["front_axle"], "underbody")
    y = lambda s: sh.Y(s)
    low = lambda s: min(under(0, s), under(0.5, s)) - 0.05
    sh.add(beveled(box("lock_beam", -0.55, 0.55, y(0.19), y(0.27), zf + 0.05, low(0.20) - 0.01, "trim"), 0.012, 3))
    sh.add(beveled(box("latch", -0.03, 0.03, y(0.21), y(0.26), zf + 0.05, low(0.20), "rim"), 0.005, 2))
    a, b = 0.34, s1 - 0.10
    sh.add(beveled(box("carpet", -0.50, 0.50, y(a), y(b), zf + 0.05, zf + 0.085, "interior"), 0.015, 3))
    top = zf + 0.085
    h = min(0.17, low(b - 0.30) - top)
    sh.add(beveled(box("bag", -0.40, 0.06, y(b - 0.36), y(b - 0.05), top, top + h, "seat"), 0.05, 5))
    sh.add(tube("strap", arc3((-0.27, y(b - 0.20), top + h - 0.01), (-0.07, y(b - 0.20), top + h - 0.01), (0, 0, 0.035)), 0.010, "trim"))
    sh.add(beveled(box("aid", 0.18, 0.42, y(b - 0.22), y(b - 0.06), top, top + 0.09, "headliner"), 0.014, 3))
    for x0, x1, k in ((0.265, 0.335, 0.012), (0.288, 0.312, 0.035)):
        sh.add(box("cross", x0, x1, y(b - 0.14) - k, y(b - 0.14) + k, top + 0.088, top + 0.092, "caliper"))


def rear_engine(sh, s0, s1, zf):
    """Ten cylinders behind the seats: two red covers, pipes between them, a brace across."""
    sp = sh.spec
    y = lambda s: sh.Y(s)
    hole = lid_half(sh)[-1][0].y + sh.L / 2
    a, b = hole + 0.03, s1 - 0.10
    z = min(sh.top(x, s)[0].z for x in (0, 0.45) for s in (a, b)) - 0.075
    sh.add(beveled(box("engine", -0.36, 0.36, y(s0 + 0.03), y(b), zf, z - 0.11, "rim_dark"), 0.03, 3))
    for sgn in (1, -1):
        sh.add(beveled(box("cam_cover", *sorted((sgn * 0.17, sgn * 0.33)), y(a), y(b - 0.03), z - 0.13, z - 0.035, "caliper"), 0.022, 4))
        for k in range(4):
            x = sgn * (0.195 + k * 0.030)
            sh.add(beveled(box("cover_rib", x, x + 0.010, y(a + 0.03), y(b - 0.06), z - 0.04, z - 0.029, "rim_dark"), 0.002, 2))
        for k in range(5):
            s = a + 0.04 + (b - a - 0.12) * k / 4
            sh.add(tube("runner", arc3((sgn * 0.19, y(s), z - 0.06), (-sgn * 0.02, y(s), z - 0.05), (0, 0, 0.035), 8), 0.015, "rim"))
        sh.add(beveled(box("airbox", *sorted((sgn * 0.42, sgn * 0.60)), y(a), y(a + 0.20), zf + 0.10, z - 0.05, "trim"), 0.02, 3))
        sh.add(tube("brace", [(sgn * 0.62, y(b - 0.02), z - 0.045), (sgn * 0.02, y(a + 0.01), z + 0.004)], 0.013, "rim"))
    sh.add(beveled(box("plenum", -0.075, 0.075, y(a + 0.01), y(b - 0.05), z - 0.075, z - 0.012, "trim"), 0.022, 4))


def service_bay(sh):
    """Behind the flap of a van without a nose: washer bottle, brake fluid, fuses. The engine is elsewhere."""
    sp = sh.spec
    kx = max(st[4] for st in sp["stations"]) / 0.93
    s0, s1, xo, zf = 0.055, bonnet_half(sh)[-1][1] + 0.010, 0.76 * kx, sp["round_head"][1] + sp["round_head"][2] + 0.045
    under = lambda x, s: sh.top(x, s)[0].z
    tub(sh, s0, s1, xo, lambda s: under(xo - 0.03, max(s, 0.07)) - 0.035, zf, sp["front_axle"] + 9, "underbody", n=8)
    y = lambda f: sh.Y(s0 + (s1 - s0) * f)
    top = min(under(0.4, s0 + 0.05), under(0, s0 + 0.05)) - 0.05
    for name, x0, x1, a, b, z, mat in (("tank", 0.14, 0.42, 0.25, 0.85, top, "headliner"), ("fuses", -0.42, -0.18, 0.35, 0.85, top - 0.01, "trim"), ("fluid", -0.10, 0.04, 0.4, 0.8, top - 0.005, "headliner"), ("latch", -0.03, 0.03, 0.08, 0.2, top, "rim")):
        sh.add(beveled(box(name, x0, x1, y(a), y(b), zf, max(z, zf + 0.03), mat), 0.010, 3))


def engine_bay(sh):
    sp = sh.spec
    half = bonnet_half(sh)
    kx = max(st[4] for st in sp["stations"]) / 0.93
    s1 = half[-1][1] + 0.012
    s0, xo, zf = 0.17, 0.785 * kx, sp["cladding"] + 0.17
    under = lambda x, s: sh.top(x, s)[0].z
    tub(sh, s0, s1, xo, lambda s: under(xo - 0.02, max(s, 0.2)) - 0.042, zf, sp["front_axle"], "underbody")
    S = lambda f: s0 + (s1 - s0) * f
    roof = lambda s: min(under(0.0, s), under(0.5, s)) - 0.055  # nothing may touch the bonnet

    def block(name, x0, x1, a, b, z1, mat, bevel=0.012, z0=None):
        return sh.add(beveled(box(name, x0, x1, sh.Y(S(a)), sh.Y(S(b)), zf if z0 is None else z0, z1, mat), bevel, 3, 50))

    block("lock_beam", -0.60, 0.60, 0.02, 0.075, min(under(0.3, S(0.05)), under(0.55, S(0.075))) - 0.045, "trim", z0=zf + 0.1)
    block("latch", -0.03, 0.03, 0.025, 0.07, under(0, S(0.05)) - 0.045, "rim", 0.005, z0=zf + 0.2)
    block("fan", -0.36, 0.36, 0.08, 0.14, roof(S(0.10)) - 0.05, "trim", 0.02)
    z = roof(S(0.24)) - 0.012
    block("engine", -0.30, 0.24, 0.22, 0.74, z - 0.10, "rim_dark", 0.03)
    block("cover", -0.27, 0.21, 0.24, 0.72, z, "trim", 0.022, z0=z - 0.07)
    for k in range(5):
        x = -0.235 + k * 0.026
        block("cover_rib", x, x + 0.010, 0.28, 0.68, z + 0.005, "rim_dark", 0.002, z0=z - 0.01)
    mid = sh.Y(S(0.46))
    word = lettering("word", sp.get("brand", "KORVA"), 0.075, 0.0025, "chrome")
    word.data.transform(Matrix.Translation((0.05, mid, z + 0.002)))  # read from in front of the car
    word.data.transform(Matrix.Translation((0.05, mid, 0)) @ Matrix.Rotation(0, 4, "Z") @ Matrix.Translation((-0.05, -mid, 0)))
    sh.add(word)

    def disc(x, f, z, r, h, mat):
        ob = lathe("cap", [(0.0, r), (h * 0.8, r), (h, r * 0.86), (h, 0.0)], mat, 28, TO_Z)
        ob.data.transform(Matrix.Translation((x, sh.Y(S(f)), z)))
        return sh.add(ob)

    disc(0.15, 0.32, z, 0.030, 0.022, "amber")  # oil filler
    # air filter on the left, its hose to the engine
    za = roof(S(0.20)) - 0.03
    block("airbox", 0.33, 0.56, 0.17, 0.36, za, "trim", 0.02)
    block("airbox_lid", 0.325, 0.565, 0.165, 0.365, za - 0.045, "rim_dark", 0.006, z0=za - 0.06)
    sh.add(tube("intake", arc3((0.42, sh.Y(S(0.36)), za - 0.10), (0.20, sh.Y(S(0.62)), z - 0.06), (0.10, 0, 0.01), 14), 0.036, "trim"))
    sh.add(tube("coolant", arc3((-0.34, sh.Y(S(0.12)), z - 0.10), (-0.24, sh.Y(S(0.34)), z - 0.08), (-0.10, 0, 0.03), 12), 0.022, "trim"))
    # battery and fuse box at the right, washer and coolant tanks at the left, near the windscreen
    zb = roof(S(0.80)) - 0.03
    xw = sp["track"] - 0.20
    block("battery", -xw + 0.02, -0.33, 0.74, 0.92, zb - 0.03, "trim", 0.008)
    block("battery_label", -xw + 0.05, -0.36, 0.77, 0.89, zb - 0.028, "headliner", 0.001, z0=zb - 0.04)
    disc(-0.36, 0.76, zb - 0.03, 0.013, 0.020, "caliper")
    disc(-xw + 0.05, 0.76, zb - 0.03, 0.013, 0.020, "rim")
    sh.add(tube("cable", arc3((-0.36, sh.Y(S(0.76)), zb - 0.012), (-0.26, sh.Y(S(0.60)), z - 0.06), (0, 0, 0.02)), 0.007, "caliper"))
    block("tank", 0.33, xw - 0.02, 0.76, 0.92, zb - 0.02, "headliner", 0.03)
    disc(0.40, 0.84, zb - 0.02, 0.026, 0.020, "trim")
    disc(0.49, 0.84, zb - 0.02, 0.018, 0.016, "caliper")
    block("fuses", -0.56, -0.34, 0.18, 0.34, za - 0.03, "trim", 0.012)
    for sgn in (1, -1):  # strut mounts on the wheel arches
        x, s = sgn * (sp["track"] - 0.10), sp["front_axle"]
        zs = min(under(x, s) - 0.075, sp["wheel_r"] * 2 + 0.115)
        for rad, h, mat in ((0.070, 0.012, "rim_dark"), (0.045, 0.020, "trim"), (0.014, 0.028, "chrome")):
            ob = lathe("strut", [(0.0, rad), (h, rad * 0.94), (h, 0.0)], mat, 28, TO_Z)
            ob.data.transform(Matrix.Translation((x, sh.Y(s), zs)))
            sh.add(ob)
    # felt under the bonnet
    cols = []
    a, b = S(0.10), s1 - 0.09
    for s, _ in line((a, 0), (b, 0), 16):
        w = (0.52 + 0.16 * min(1, (s - a) / 0.25)) * kx
        cols.append([sh.top(x, s)[0] - Vector((0, 0, 0.016)) for x, _ in line((-w, 0), (w, 0), 16)])
    felt = loft("felt", cols, "interior", 60)
    felt.data.flip_normals()
    tag(sh.add(felt), "hood")


def luggage(sh, half):
    sp = sh.spec
    boot = sp["lid"] == "boot"
    a, b, zs, w = sp["cabin"]["shelf"]
    seats = sp["cabin"]["rear"] is not None
    s0 = (a + 0.04 if boot else a - (0.02 if sh.L < 4.3 else 0.06)) if seats else b + 0.008
    s1 = sh.L - 0.10
    zf = sp["rear_line"] - 0.135
    limit = 0.95 if zs < 0.7 and not boot else zs - 0.01
    if not boot and zs < 0.7:
        zf = zs + 0.034
    xo = max(p.x for p, _ in half) + 0.035
    hole = half[-1][0].y + sh.L / 2
    xt = xo - 0.06

    def top(s):
        z = sh.top(xt, min(s, sh.L - 0.14))[0].z - 0.045
        return z if boot and s > hole - 0.03 else min(z, limit)

    tub(sh, s0, s1, xo, top, zf, sp["front_axle"] + sp["wheelbase"], "underbody" if sp.get("rear_engine") else "interior", back=sp["rear_line"] - 0.001)
    if sp.get("rear_engine"):
        rear_engine(sh, s0, s1, zf)
    # odds and ends: a first-aid box, a warning triangle in its case, a strap
    y = lambda s: sh.Y(s)
    e = s1 - 0.05
    if not sp.get("rear_engine"):
        sh.add(beveled(box("aid", 0.30, 0.54, y(e - 0.20), y(e - 0.04), zf, zf + 0.10, "headliner"), 0.014, 3))
        for x0, x1, k in ((0.385, 0.455, 0.012), (0.408, 0.432, 0.035)):
            sh.add(box("cross", x0, x1, y(e - 0.12) - k, y(e - 0.12) + k, zf + 0.098, zf + 0.102, "caliper"))
        sh.add(beveled(box("triangle", -0.56, -0.14, y(e - 0.09), y(e - 0.035), zf, zf + 0.06, "caliper"), 0.012, 3))
    rows = [(p, out_of(n)) for p, n in half]
    glass = 9
    if not boot:
        low = [x for x in sp["stations"] if x[0] > station(sh, "rear_glass")[0]][0]
        glass = low[3] - 0.03
    cols = []
    for p, d in rows[1:-2]:
        if p.z > glass:
            break
        k = max(0.1, p.x - 0.05)
        o = lambda x: sh.cast(Vector((x, p.y, p.z)) + d * 0.4, -d)[0] - d * 0.047
        cols.append([o(x) for x, _ in line((-k, 0), (k, 0), 16)])
    lining = loft("lid_lining", cols, "interior", 60, face_up=False)
    if sum(f.normal.dot(Vector((0, 1, 0.4))) for f in lining.data.polygons) > 0:
        lining.data.flip_normals()
    tag(sh.add(lining), "boot")


def pillars(sh, outlines):
    """What stands between the front and the rear door."""
    if len(outlines) < 2:
        return
    sp = sh.spec
    kx = max(st[4] for st in sp["stations"]) / 0.93
    s = door_marks(sp)[0][1]
    z0, z1 = sp["side_lines"][0][-1][1] - 0.02, max(z for a, z in outlines[0] if abs(a - s) < 0.01)
    belt = sp["side_lines"][1][0][1] - 0.02
    for sgn in (1, -1):
        for name, mat, t0, t1, w, m in (("pillar", "trim", 0.0, 0.012, 0.035, 4), ("pillar_cover", "headliner", 0.010, 0.052, 0.050, 16)):
            cols = []
            for z, _ in path([(z0, 0), (belt, 0), (z1, 0)], 0.09):
                x = 0.838 * kx if z < belt else sh.side(s, min(z, z1 - 0.02))[0].x - 0.022
                ring = [(math.copysign(abs(math.cos(a)) ** 0.45, math.cos(a)), math.copysign(abs(math.sin(a)) ** 0.45, math.sin(a))) for a in (2 * math.pi * (k + 0.5) / m for k in range(m + 1))]
                cols.append([(sgn * (x - (t0 + t1) / 2 + u * (t1 - t0) / 2), sh.Y(s) + v * w, z) for u, v in ring])
            ob = loft(name, cols, mat, 60, face_up=False)
            mid = sum((v.co for v in ob.data.vertices), Vector()) / len(ob.data.vertices)
            f = max(ob.data.polygons, key=lambda q: abs(q.normal.y) * q.area)
            if f.normal.y * (f.center.y - mid.y) < 0:
                ob.data.flip_normals()
            sh.add(ob)


# ---------------------------------------------------------------- all together
def inside(outline, s, z):
    hit = False
    for (a, b), (c, d) in zip(outline, outline[1:] + outline[:1]):
        if (b > z) != (d > z) and s < a + (z - b) / (d - b) * (c - a):
            hit = not hit
    return hit


def split(sh, exterior, upper):
    """@param exterior how many of sh.parts lie on the outside @param upper top edge of the side windows"""
    sp = sh.spec
    if "cut" not in MATS:
        MATS["cut"] = bpy.data.materials.new("cut")
    kx = max(st[4] for st in sp["stations"]) / 0.93
    doors = door_outlines(sh, upper)
    half = lid_half(sh)
    pillars(sh, doors)
    (front_trunk if sp.get("rear_engine") else service_bay if sp.get("short_nose") else engine_bay)(sh)
    luggage(sh, half)
    sheets = {}
    keys = [("door_fl", "door_fr"), ("door_rl", "door_rr")]
    cutters = []
    for outline, pair in zip(doors, keys):
        for name, sgn in zip(pair, (1, -1)):
            cutters.append((name, prism(sh, outline, sgn)))
    up = Vector((0, 0, 1))
    bonnet = bonnet_half(sh)
    rows = [(sh.top(x, s)[0], up) for x, s in bonnet]
    rows[0], rows[-1] = [(Vector((0.02, p.y, p.z)), d) for p, d in (rows[0], rows[-1])]
    cutters.append(("hood", ribbon(rows, 0.15, 0.030)))
    lid = [(p, out_of(n)) for p, n in half]
    cutters.append(("boot", ribbon(lid, 0.15, 0.052)))
    for name, cutter in reversed(cutters):
        # exact cuts now and then trip over the many shut lines: the result tells
        for tolerant, careful in ((False, False), (True, False), (False, True), (True, True)):
            whole = len(sh.body.data.polygons)
            a, b = (boolean(sh.body, cutter, op, tolerant, careful) for op in ("INTERSECT", "DIFFERENCE"))
            if len(a.polygons) > 400 and len(b.polygons) < whole + 300:
                break
            print("RETRY", name, whole, len(a.polygons), len(b.polygons))
        else:
            raise RuntimeError("panel %s could not be cut" % name)
        piece = bpy.data.objects.new(name, without_cuts(a))
        bpy.context.collection.objects.link(piece)
        sheets[name] = piece
        sh.body.data = b  # stays closed until the last cut
        bpy.data.objects.remove(cutter, do_unlink=True)
    without_cuts(sh.body.data)

    # edges: how far they reach into the car
    marks = door_marks(sp)
    belt = sp["side_lines"][0][0][1]
    clear = ("glass", "frit")
    back = sh.Y(sh.L - 0.10)

    def lid_edge(k, bottom):
        kd = KDTree(len(lid))
        for i, (p, _) in enumerate(lid):
            kd.insert(p, i)
        kd.balance()

        def f(p, mat):
            if mat in clear:
                return None
            d = lid[kd.find(Vector((abs(p.x), p.y, p.z)))[1]][1]
            if bottom and p.z < sp["rear_line"] + 0.004:
                return Vector((p.x, back, p.z))
            return p - d * k
        return f

    def door_edge(sgn, x, drop=0.0):
        def f(p, mat):
            if mat in clear:
                return None
            if p.z > belt + 0.02:
                return p - Vector((sgn * 0.022, 0, drop))
            return Vector((sgn * x, p.y, p.z))
        return f

    for name, ob in sheets.items():
        if name.startswith("door"):
            rim(ob, door_edge(1 if name[-1] == "l" else -1, 0.846 * kx, 0.005))
        elif name == "hood":
            rim(ob, lambda p, m: p - up * 0.022)
        else:
            rim(ob, lid_edge(0.045, False))
    hole = lid_edge(0.055, True)

    def around(p, mat):
        s = p.y + sh.L / 2
        if any(a - 0.02 < s < b + 0.02 for a, b in marks) and s > marks[0][0] - 0.02 and abs(p.x) > 0.5 and not (s > lid[-1][0].y + sh.L / 2 and p.x < 0.5):
            return door_edge(1 if p.x > 0 else -1, 0.800 * kx)(p, mat)
        if s < marks[0][0]:
            return p - up * 0.045
        return hole(p, mat)

    rim(sh.body, around)
    # the inner side of the doors, painted as well
    for outline, pair in zip(doors, keys):
        low = [(s, min(z, belt - 0.004)) for s, z in outline]
        flat = [p for i, p in enumerate(low) if i == 0 or math.dist(p, low[i - 1]) > 1e-4]
        flat = [p for i, p in enumerate(flat) if not (p[1] == belt - 0.004 and flat[i - 1][1] == p[1] and flat[(i + 1) % len(flat)][1] == p[1])]
        for name, sgn in zip(pair, (1, -1)):
            bm = bmesh.new()
            f = bm.faces.new([bm.verts.new((sgn * 0.846 * kx, sh.Y(s), z)) for s, z in flat])
            bm.normal_update()
            if f.normal.x * sgn > 0:
                f.normal_flip()
            bmesh.ops.triangulate(bm, faces=bm.faces[:])
            tag(sh.add(new_object("door_inner", bm, ["paint"])), name)

    # which panel do the lamps, handles and badges belong to?
    def panel_at(c):
        s = c.y + sh.L / 2
        if abs(c.x) > 0.5:
            for outline, pair in zip(doors, keys):
                if inside(outline, s, c.z):
                    return pair[0 if c.x > 0 else 1]
        if c.y > 0 and c.z > sp["rear_line"]:
            p, _ = min(lid, key=lambda r: (r[0].y - c.y) ** 2 + (r[0].z - c.z) ** 2)
            hinge = lid[-1][0]
            if abs(c.x) < p.x + 0.004 and c.y > hinge.y - 0.01 and (Vector((0, p.y - c.y, p.z - c.z)).length < 0.22):
                return "boot"
        return None

    x1 = lamp_cut(sp)
    cuts = [(Vector((k * x1, 0, 0)), Vector((1, 0, 0))) for k in (1, -1)]
    seams = [(Vector((0, sh.Y(s), 0)), Vector((0, 1, 0))) for s in sorted({s for m in marks for s in m})]
    done = []
    for ob in sh.parts[:exterior]:
        name = ob.name.split(".")[0]
        me = ob.data
        rear = name in ("led", "stop", "blinker", "reverse", "cover") and me.vertices[0].co.y > sh.L / 2 - 0.6
        side = name in ("window_line", "molding")
        if not rear and not side:
            c = sum((v.co for v in me.vertices), Vector()) / len(me.vertices)
            where = panel_at(c)
            if name in ("stalk", "glass", "mirror") or (name == "blinker" and abs(c.x) > 0.96 * sp["stations"][5][4] and c.y > -sh.L / 2 + 0.6):
                where = "door_fl" if c.x > 0 else "door_fr"
            if where and name != "lip":
                tag(ob, where)
            done.append(ob)
            continue
        groups = {}
        bm = bmesh.new()
        bm.from_mesh(me)
        for co, no in (cuts if rear else seams):
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5, plane_co=co, plane_no=no)
        if rear:
            zone = lambda f: "boot" if abs(f.calc_center_median().x) < x1 and sp["tail_style"] == "wide" else None
        else:
            def zone(f):
                c = f.calc_center_median()
                s = c.y + sh.L / 2
                k = next((i for i, (a, b) in enumerate(marks) if a < s < b), None)
                return None if k is None else keys[k][0 if c.x > 0 else 1]
        for f in bm.faces:
            groups.setdefault(zone(f), []).append(f.index)
        bm.to_mesh(me)
        bm.free()
        for where in groups:
            part = ob.copy()
            part.data = me.copy()
            bpy.context.collection.objects.link(part)
            bm = bmesh.new()
            bm.from_mesh(part.data)
            bm.normal_update()
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if zone(f) != where], context="FACES")
            bm.to_mesh(part.data)
            bm.free()
            if where:
                tag(part, where)
            done.append(part)
        bpy.data.objects.remove(ob, do_unlink=True)
    sh.parts[:exterior] = done
    for name, ob in sheets.items():
        tag(ob, name)
        smooth(ob, 40)
        sh.parts.append(ob)

    # hinges, in the axes of the game: x = left, y = up, z = forward
    game = lambda x, s, z: [round(v, 4) for v in (x, z, -sh.Y(s))]
    hinges = []
    slides = sp.get("sliding")
    for i, (a, b) in enumerate(marks):
        for name, sgn in zip(keys[i], (1, -1)):
            x = sh.side(a + 0.02, belt - 0.15)[0].x
            if i and slides:
                hinges.append(dict(id=IDS[name], name=name, slide=[sgn * 0.10, 0, -(b - a) * 0.86]))
            else:
                hinges.append(dict(id=IDS[name], name=name, pivot=game(sgn * (x - 0.02), a + 0.012, 0.5), axis=[0, 1, 0], angle=-sgn * math.radians(62 if i == 0 else 66), reach=round(b - a, 3)))
    p = sh.top(0, bonnet[-1][1])[0]
    hinges.append(dict(id=5, name="hood", pivot=game(0, bonnet[-1][1] - 0.02, p.z - 0.05), axis=[1, 0, 0], angle=-math.radians(46)))
    p = lid[-1][0]
    hinges.append(dict(id=6, name="boot", pivot=game(0, p.y + sh.L / 2 + 0.01, p.z - 0.03), axis=[1, 0, 0], angle=math.radians(sp.get("lid_angle", 72 if sp["lid"] == "boot" else 74))))
    return json.dumps(hinges)


def number(objects):
    """Writes the panel of every part into its vertices."""
    for ob in objects:
        a = ob.data.attributes.new("_panel", "FLOAT", "POINT")
        k = float(IDS.get(ob.get("panel"), 0))
        a.data.foreach_set("value", [k] * len(ob.data.vertices))
