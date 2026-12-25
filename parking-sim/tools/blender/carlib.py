"""
Geometry helpers for make_cars.py: materials, the lofted body shell, and tools that work on its
surface (patches, recesses, shut lines, trim strips). Units are metres.

Blender axes: X = left(+)/right(-), Y = back(+)/front(-), Z = up. The glTF exporter turns that
into three.js axes: X = left, Y = up, Z = forward. `s` is always the distance from the front
bumper, measured backwards.
"""
import bpy
import bmesh
import math
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

MATS = {}
UP = Vector((0, 0, 1))
CYRILLIC = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"  # comes with nearly every Linux


# ---------------------------------------------------------------- scene, objects, modifiers
def material(name, color, metal=0.0, rough=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    MATS[name] = m


def reset_scene():
    """The game swaps these for tuned three.js materials by name, so colours here are rough."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    for name, color, metal, rough in (
        ("paint", (0.55, 0.02, 0.03), 0.5, 0.3),
        ("glass", (0.02, 0.03, 0.04), 0.0, 0.05),
        ("frit", (0.01, 0.01, 0.012), 0.0, 0.15),
        ("trim", (0.02, 0.02, 0.022), 0.0, 0.35),
        ("chrome", (0.9, 0.9, 0.9), 1.0, 0.12),
        ("underbody", (0.03, 0.03, 0.03), 0.0, 0.9),
        ("wheelwell", (0.015, 0.015, 0.015), 0.0, 0.95),
        ("grille", (0.015, 0.015, 0.018), 0.3, 0.4),
        ("plate", (0.95, 0.95, 0.95), 0.0, 0.4),
        ("headlight", (0.75, 0.78, 0.8), 0.6, 0.08),
        ("lens", (0.3, 0.33, 0.36), 0.6, 0.05),
        ("lamp_glass", (0.8, 0.85, 0.9), 0.0, 0.02),
        ("drl", (1.0, 1.0, 1.0), 0.0, 0.3),
        ("amber", (0.7, 0.3, 0.02), 0.0, 0.2),
        ("taillight", (0.5, 0.02, 0.02), 0.0, 0.15),
        ("brake_light", (0.5, 0.02, 0.02), 0.0, 0.15),
        ("tail_glass", (0.3, 0.01, 0.01), 0.0, 0.03),
        ("reflector", (0.45, 0.01, 0.01), 0.0, 0.2),
        ("reverse_light", (0.8, 0.8, 0.8), 0.0, 0.15),
        ("defroster", (0.12, 0.05, 0.03), 0.0, 0.6),
        ("interior", (0.05, 0.05, 0.055), 0.0, 0.7),
        ("headliner", (0.2, 0.2, 0.2), 0.0, 1.0),
        ("seat", (0.08, 0.075, 0.07), 0.0, 0.9),
        ("seat_insert", (0.12, 0.11, 0.1), 0.0, 0.9),
        ("lower", (0.06, 0.06, 0.065), 0.0, 0.8),
        ("carpet", (0.03, 0.03, 0.032), 0.0, 1.0),
        ("decor", (0.3, 0.2, 0.1), 0.0, 0.4),
        ("stitch", (0.6, 0.6, 0.6), 0.0, 0.8),
        ("ambient", (0.5, 0.7, 1.0), 0.0, 0.5),
        ("climate", (0.02, 0.02, 0.02), 0.0, 0.2),
        ("shifter", (0.02, 0.02, 0.02), 0.0, 0.2),
        ("gauges", (0.02, 0.02, 0.02), 0.0, 0.3),
        ("screen", (0.02, 0.02, 0.02), 0.0, 0.2),
        ("mirror_c", (0.9, 0.9, 0.9), 1.0, 0.02),
        ("mirror_l", (0.9, 0.9, 0.9), 1.0, 0.02),
        ("mirror_r", (0.9, 0.9, 0.9), 1.0, 0.02),
        ("tire", (0.03, 0.03, 0.03), 0.0, 0.85),
        ("tread", (0.03, 0.03, 0.03), 0.0, 0.95),
        ("rim", (0.75, 0.76, 0.78), 1.0, 0.25),
        ("rim_dark", (0.12, 0.12, 0.13), 0.8, 0.4),
        ("brake_disc", (0.4, 0.4, 0.4), 1.0, 0.45),
        ("caliper", (0.7, 0.08, 0.05), 0.2, 0.4),
    ):
        material(name, color, metal, rough)


def new_object(name, bm, materials):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in materials:
        me.materials.append(MATS[m])
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def activate(ob):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def apply_modifiers(ob):
    activate(ob)
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def smooth(ob, angle=35):
    """Smooth shading with hard edges above `angle` (split, so glTF keeps them)."""
    for p in ob.data.polygons:
        p.use_smooth = True
    es = ob.modifiers.new("split", "EDGE_SPLIT")
    es.split_angle = math.radians(angle)
    apply_modifiers(ob)
    return ob


def beveled(ob, width, segments=3, angle=50):
    b = ob.modifiers.new("bev", "BEVEL")
    b.width = width
    b.segments = segments
    apply_modifiers(ob)
    return smooth(ob, angle)


def join(parts, name):
    activate(parts[0])
    for p in parts:
        p.select_set(True)
    if len(parts) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    return ob


def facing(n, up=UP):
    """Rotation whose local Z points along n and whose local Y is as upright as possible."""
    z = n.normalized()
    x = up.cross(z)
    x = x.normalized() if x.length > 1e-6 else Vector((1, 0, 0))
    y = z.cross(x)
    return Matrix((x, y, z)).transposed().to_4x4()


# ---------------------------------------------------------------- simple solids
def box(name, x0, x1, y0, y1, z0, z1, mat):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((x0 if v.co.x < 0 else x1, y0 if v.co.y < 0 else y1, z0 if v.co.z < 0 else z1))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)  # corners may come in any order
    return new_object(name, bm, [mat])


def cylinder_x(name, cx, cy, cz, radius, x0, x1, mat, segments=72):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=radius, radius2=radius, depth=1.0)
    for v in bm.verts:
        # minus keeps this a rotation, not a mirror: an inside-out cutter cuts nothing
        v.co = Vector((cx + (x0 if v.co.z < 0 else x1), cy + v.co.y, cz - v.co.x))
    return new_object(name, bm, [mat])


def lathe(name, profile, mat, segments=64, turn=None, u_repeat=1.0, angle=45, outwards=False):
    """Spins (offset along the axis, radius) points around X (or around `turn` applied to X).

    Writes uvs: u runs around, v along the profile. `outwards`: an open dish, seen from +X."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    rows = []
    for i in range(segments):
        a = 2 * math.pi * i / segments
        rows.append([bm.verts.new((x, math.sin(a) * r, math.cos(a) * r)) for (x, r) in profile])
    lens = [0.0]
    for (xa, ra), (xb, rb) in zip(profile, profile[1:]):
        lens.append(lens[-1] + math.hypot(xb - xa, rb - ra))
    for i in range(segments):
        a, b = rows[i], rows[(i + 1) % segments]
        for j in range(len(profile) - 1):
            if profile[j][1] < 1e-6 and profile[j + 1][1] < 1e-6:
                continue
            f = bm.faces.new((a[j], b[j], b[j + 1], a[j + 1]))
            for loop, (du, jj) in zip(f.loops, ((0, j), (1, j), (1, j + 1), (0, j + 1))):
                loop[uv].uv = ((i + du) / segments * u_repeat, lens[jj] / lens[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if outwards and sum(f.normal.x * f.calc_area() for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    ob = new_object(name, bm, [mat])
    if turn is not None:
        ob.data.transform(turn)
    return smooth(ob, angle)


def loft(name, columns, mat, angle=50, face_up=True):
    """Quads between columns of 3D points."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in c] for c in columns]
    for a, b in zip(vs, vs[1:]):
        for i in range(len(a) - 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    bm.normal_update()
    if face_up and sum(f.normal.z * f.calc_area() for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    return smooth(new_object(name, bm, [mat]), angle)


def lettering(name, body, size, extrude, mat):
    """Raised letters in the XY plane, centred on the origin, facing +Z."""
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = body
    cu.size = size
    cu.extrude = extrude
    if any("А" <= c <= "я" for c in body):  # Blender's own font has no Cyrillic
        cu.font = bpy.data.fonts.load(CYRILLIC, check_existing=True)
    cu.resolution_u = 2
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    ob = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(ob)
    activate(ob)
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.view_layer.objects.active
    ob.data.materials.clear()
    ob.data.materials.append(MATS[mat])
    return ob


def interp(line, t):
    """Point at parameter t (0..1, by first coordinate) on a polyline sorted by it."""
    x = line[0][0] + (line[-1][0] - line[0][0]) * t
    for (xa, za), (xb, zb) in zip(line, line[1:]):
        if x <= xb + 1e-9:
            f = (x - xa) / (xb - xa) if xb > xa else 0
            return x, za + (zb - za) * f
    return line[-1]


# ---------------------------------------------------------------- the body
BODY_MATS = ["paint", "glass", "frit", "trim", "underbody", "wheelwell"]
HALF = 13  # ring points on one side, 0 = bottom centre .. 12 = top centre
WINDOWS = ("windshield", "front_window", "rear_window_side", "quarter")
ROOF = ("front_window", "b_pillar", "rear_window_side", "quarter", "c_pillar")


class Shell:
    """A body lofted through cross-sections, plus everything that gets attached to it.

    spec["stations"]: (s, bottom z, belt z, top z, half width at the belt, half width at the
    top, crown, tag); the tag names the segment that starts there and decides glass and pillars.
    """

    def __init__(self, spec, levels):
        self.spec = spec
        self.L = spec["length"]
        self.parts = []
        self.body = self._loft(levels)
        self._clad()
        self.tree = self._bvh()  # of the uncut shell: every projection uses this one

    def Y(self, s):
        return s - self.L / 2

    def add(self, ob):
        self.parts.append(ob)
        return ob

    # ---- shape
    def _ring(self, st):
        s, zb, zs, zt, hw, hwt, cr, tag = st
        h = zs - zb
        g = zt - zs
        boxy = self.spec.get("boxy")
        edge = min(0.038 if boxy else 0.05, g * 0.3)
        a1, a2, a3, a4, a5, belt = (0.975, 0.992, 0.984, 1, 0.996, 0.972) if boxy else (0.965, 0.988, self.spec.get("hollow", 0.936), 1, 0.974, 0.948)
        rail = 1 - (edge + min(0.030 if boxy else 0.055, g * 0.3)) / g  # height share where the painted roof rail starts
        hood = tag in ("nose", "hood")
        half = [
            (0.0, zb),
            (hw * 0.88, zb),
            (hw * a1, zb + 0.075),  # sill
            (hw * a2, zb + h * 0.23),  # light catcher along the bottom of the doors
            (hw * a3, zb + h * 0.45),  # hollow above it
            (hw * a4, zb + h * 0.75),  # character line, the widest point
            (hw * a5, zb + h * 0.90),
            (hw * belt, zs),  # belt
            (hw * belt + (hwt - hw * belt) * (rail - 0.03), zs + g * rail),
            (hwt, zt - edge),
            (hwt * 0.67, zt + cr * 0.55),
            (hwt * 0.62, zt + cr * 0.96) if hood else (hwt * 0.36, zt + cr * 0.87),  # pressed line on the bonnet
            (0.0, zt + cr),
        ]
        pts = half + [(-x, z) for (x, z) in reversed(half[1:-1])]
        return [Vector((x, self.Y(s), z)) for (x, z) in pts]

    def _material(self, tag, i):
        k = i if i < HALF - 1 else 2 * HALF - 3 - i  # ring segment -> 0 (bottom) .. 11 (top centre)
        if k == 0:
            return "underbody"
        if k >= 9:
            if tag in ("windshield", "rear_glass"):
                return "glass"
            if k >= 10 and tag in ROOF and self.spec.get("glass_roof"):
                return "glass"
        if k == 7:
            if tag in WINDOWS:
                return "glass"
            if tag == "b_pillar":
                return "frit"
        return "paint"  # k == 8 is one band: A pillar, roof rail, C pillar

    def _loft(self, levels):
        st = self.spec["stations"]
        bm = bmesh.new()
        rings = [[bm.verts.new(p) for p in self._ring(x)] for x in st]
        n = len(rings[0])
        crease = bm.edges.layers.float.new("crease_edge")
        for j in range(len(rings) - 1):
            for i in range(n):
                q = (rings[j][i], rings[j + 1][i], rings[j + 1][(i + 1) % n], rings[j][(i + 1) % n])
                f = bm.faces.new(q)
                f.material_index = BODY_MATS.index(self._material(st[j][7], i))
        for f in (bm.faces.new(list(reversed(rings[0]))), bm.faces.new(rings[-1])):
            f.material_index = 0
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.edges.ensure_lookup_table()
        for j in range(1, len(rings) - 2):
            hood = st[j][7] == "hood"
            creases = ((2, 0.55), (3, 0.7), (5, 0.97), (7, 0.7), (9, 0.45), (10, 0.5 if hood else 0.0), (11, 0.85 if hood else 0.0))
            if self.spec.get("boxy"):  # crisp folds instead of soft swellings
                creases = ((2, 0.55), (5, 0.9), (7, 0.85), (9, 0.75 if hood else 0.6), (11, 0.6 if hood else 0.0))
            for idx, val in creases:
                for i in (idx, n - idx):
                    e = bm.edges.get((rings[j][i], rings[j + 1][i]))
                    if e:
                        e[crease] = val
        ob = new_object("body", bm, BODY_MATS)
        cage = ob.data.copy()
        sub = ob.modifiers.new("subsurf", "SUBSURF")
        sub.levels = sub.render_levels = max(1, levels)
        apply_modifiers(ob)
        if levels > 1 and not self.spec.get("boxy"):
            self._flares(ob)
        if levels == 0:  # the plain cage, with its corners moved onto the smooth surface
            for v, smoothed in zip(cage.vertices, ob.data.vertices):
                v.co = smoothed.co
            ob.data = cage
        return ob

    def _flares(self, ob):
        """Wings that swell over the wheels: around the arches the hollow in the sides fills up."""
        sp = self.spec
        st = sp["stations"]
        widest = [(x[0], x[4]) for x in st]
        r, zc = sp["wheel_r"], sp["wheel_r"] + 0.005
        for v in ob.data.vertices:
            s, z, x = v.co.y + self.L / 2, v.co.z, abs(v.co.x)
            if x < 0.55 or not 0 < s < self.L:
                continue
            hw = interp(widest, s / self.L)[1]
            row = interp([(q[0], q[1]) for q in st], s / self.L)[1]
            if z < row + 0.06 or x < hw * 0.88:
                continue
            for sc in (sp["front_axle"], sp["front_axle"] + sp["wheelbase"]):
                d = (math.hypot(s - sc, z - zc) - r - 0.07) / 0.20
                w = 1 if d < 0 else max(0, 1 - d)
                w = w * w * (3 - 2 * w) * min(1, (z - row - 0.06) / 0.10)
                x += max(0, hw * 0.996 - x) * w
            v.co.x = math.copysign(x, v.co.x)

    def _clad(self):
        """Black plastic below one straight line, and black borders on the glass."""
        z0 = self.spec["cladding"]
        bands = self.spec.get("frit", [])
        bm = bmesh.new()
        bm.from_mesh(self.body.data)
        cut = lambda co, no: bmesh.ops.bisect_plane(
            bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5, plane_co=co, plane_no=no)
        cut((0, 0, z0), (0, 0, 1))
        ends = self.spec.get("black_ends")  # plastic bumpers: (reach of the front one, its top, reach of the rear one, its top)
        if ends:
            for z in {ends[1], ends[3]}:
                cut((0, 0, z), (0, 0, 1))
            for s in (ends[0], self.L - ends[2]):
                cut((0, self.Y(s), 0), (0, 1, 0))
        for a, b in bands:
            cut((0, self.Y(a), 0), (0, 1, 0))
            cut((0, self.Y(b), 0), (0, 1, 0))
        paint, glass, frit, trim, under, _ = range(6)
        bm.normal_update()
        for f in bm.faces:
            c = f.calc_center_median()
            if f.material_index == under and f.normal.z > -0.8:
                f.material_index = paint  # the rounded edge up to the bumper is not the floor
            if f.material_index == paint and c.z < z0:
                f.material_index = trim
            if ends and f.material_index == paint:
                s = c.y + self.L / 2
                if (s < ends[0] and c.z < ends[1]) or (s > self.L - ends[2] and c.z < ends[3]):
                    f.material_index = trim
            if f.material_index == glass and f.normal.z > 0.3:
                s = c.y + self.L / 2
                if any(a < s < b for a, b in bands):
                    f.material_index = frit
        if bands:
            edge = [f for f in bm.faces if f.material_index == glass and f.normal.z > 0.3
                    and any(o.material_index == paint for e in f.edges for o in e.link_faces)]
            for f in edge:
                f.material_index = frit
        bm.to_mesh(self.body.data)
        bm.free()

    def _bvh(self):
        bpy.context.view_layer.update()
        me = self.body.data
        return BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [list(p.vertices) for p in me.polygons])

    # ---- points on the surface; each returns (position, outward normal)
    def cast(self, origin, d):
        d = d.normalized()
        p, n, _, _ = self.tree.ray_cast(origin, d, 12)
        if p is None:
            raise RuntimeError("ray misses the body: %s %s" % (tuple(round(v, 3) for v in origin), tuple(d)))
        return p, (-n if n.dot(d) > 0 else n)

    def side(self, s, z, sgn=1):
        return self.cast(Vector((sgn * 2, self.Y(s), z)), Vector((-sgn, 0, 0)))

    def top(self, x, s):
        return self.cast(Vector((x, self.Y(s), 4)), Vector((0, 0, -1)))

    def front(self, x, z):
        return self.cast(Vector((x, -5, z)), Vector((0, 1, 0)))

    def back(self, x, z):
        return self.cast(Vector((x, 5, z)), Vector((0, -1, 0)))

    def aim(self, x, s, z, d):
        """The surface point seen when looking along d at an inner point."""
        f = Vector((x, self.Y(s), z))
        d = Vector(d).normalized()
        return self.cast(f - d * 5, d)

    # ---- cuts
    def _torn(self):
        """How many edges do not join exactly two faces."""
        bm = bmesh.new()
        bm.from_mesh(self.body.data)
        n = sum(len(e.link_faces) != 2 for e in bm.edges)
        bm.free()
        return n

    def cut(self, cutter):
        """Exact cuts now and then trip and leave next to nothing, or a torn surface that spoils the
        cuts after it: then the cutter is nudged a little."""
        whole = self.body.data.copy()
        before, torn = len(whole.polygons), self._torn()
        best = None
        for nudge, careful in ((0, False), (0.00013, False), (0, True), (-0.00017, True), (0.0006, False), (-0.0009, False)):
            cutter.data.transform(Matrix.Translation((nudge, nudge * 0.7, nudge * 0.9)))
            m = self.body.modifiers.new("cut", "BOOLEAN")
            m.operation = "DIFFERENCE"
            m.solver = "EXACT"
            m.object = cutter
            m.use_self = careful
            if hasattr(m, "material_mode"):
                m.material_mode = "TRANSFER"
            apply_modifiers(self.body)
            if len(self.body.data.polygons) > before * 0.8:
                more = self._torn() - torn
                if best is None or more < best[0]:
                    best = more, self.body.data.copy()
                if more <= 0:
                    break
            self.body.data = whole.copy()
        if best:
            self.body.data = best[1]
            if best[0] > 0:
                print("TORN", cutter.name, best[0])
        else:
            raise RuntimeError("cutter %s breaks the body" % cutter.name)
        if len(self.body.data.polygons) == before:
            print("WARNING: cutter", cutter.name, "removed nothing")
        bpy.data.objects.remove(cutter, do_unlink=True)

    def groove(self, pts, closed=False, width=0.006, depth=0.008, mat="trim"):
        """A shut line along surface points."""
        width *= self.spec.get("groove", 1)  # some shapes only take a certain width without tearing
        bm = bmesh.new()
        n = len(pts)
        rings = []
        for i, (p, nrm) in enumerate(pts):
            a = pts[(i - 1) % n][0] if closed or i > 0 else p
            b = pts[(i + 1) % n][0] if closed or i < n - 1 else p
            t = (b - a).normalized()
            w = t.cross(nrm).normalized() * width / 2
            rings.append([bm.verts.new(q) for q in (p + w + nrm * 0.015, p - w + nrm * 0.015, p - w - nrm * depth, p + w - nrm * depth)])
        for i in range(n if closed else n - 1):
            a, b = rings[i], rings[(i + 1) % n]
            for k in range(4):
                bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
        if not closed:
            bm.faces.new(rings[0])
            bm.faces.new(list(reversed(rings[-1])))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self.cut(new_object("groove", bm, [mat]))

    def _grid(self, top, bottom, plane, nu, nv, mirror):
        """Regular grid between two polylines, projected straight onto the body."""
        sgn = -1 if mirror else 1
        grid = []
        for a in range(nu + 1):
            (ut, zt), (ub, zb) = interp(top, a / nu), interp(bottom, a / nu)
            col = []
            for b in range(nv + 1):
                f = b / nv
                u, z = ut + (ub - ut) * f, zt + (zb - zt) * f
                if plane == "side":
                    p, n = self.side(u, z, sgn)
                    d = Vector((-sgn, 0, 0))
                elif plane == "front":
                    p, n = self.front(sgn * u, z)
                    d = Vector((0, 1, 0))
                else:
                    p, n = self.back(sgn * u, z)
                    d = Vector((0, -1, 0))
                col.append((p, n, d))
            grid.append(col)
        return grid

    def recess(self, top, bottom, plane, depth, mat="trim", nu=24, nv=6, mirror=False):
        """Sinks the area between two polylines straight into the body."""
        grid = self._grid(top, bottom, plane, nu, nv, mirror)
        bm = bmesh.new()
        outer = [[bm.verts.new(p - d * 0.05) for (p, n, d) in c] for c in grid]
        inner = [[bm.verts.new(p + d * depth) for (p, n, d) in c] for c in grid]
        for g in (outer, inner):
            for a in range(nu):
                for b in range(nv):
                    bm.faces.new((g[a][b], g[a][b + 1], g[a + 1][b + 1], g[a + 1][b]))
        rim = [(a, 0) for a in range(nu)] + [(nu, b) for b in range(nv)] + [(a, nv) for a in range(nu, 0, -1)] + [(0, b) for b in range(nv, 0, -1)]
        for (a, b), (c, d) in zip(rim, rim[1:] + rim[:1]):
            bm.faces.new((outer[a][b], outer[c][d], inner[c][d], inner[a][b]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self.cut(new_object("recess", bm, [mat]))

    def round_recess(self, x, z, radius, depth, mat="trim", plane="front"):
        """A round pocket for a lamp, cut straight into the front or the rear."""
        d = 1 if plane == "front" else -1
        p, _ = (self.front if plane == "front" else self.back)(x, z)
        self.cut(lathe("pocket", [(-0.15, 0.0), (-0.15, radius), (depth, radius), (depth, 0.0)], mat, 48,  # no split edges: a cutter has to be closed
                       Matrix.Translation(p) @ Matrix.Rotation(math.radians(-90 * d), 4, "Z"), angle=181))

    def wheel_arches(self, seg=72):
        sp = self.spec
        r = sp["wheel_r"]
        for s in (sp["front_axle"], sp["front_axle"] + sp["wheelbase"]):
            for sgn in (1, -1):
                x0, x1 = sorted((sgn * (sp["track"] - 0.13), sgn * 1.3))
                self.cut(cylinder_x("arch", 0, self.Y(s), r + 0.005, r + 0.065, x0, x1, "wheelwell", seg))

    # ---- parts that follow the surface
    def patch(self, name, top, bottom, plane, mat, offset=0.003, inset=None, nu=30, nv=6, mirror=False):
        """A sheet between two polylines: `offset` lifts it off the paint, `inset` sinks it."""
        grid = self._grid(top, bottom, plane, nu, nv, mirror)
        bm = bmesh.new()
        vs = [[bm.verts.new(p + (d * inset if inset is not None else n * offset)) for (p, n, d) in c] for c in grid]
        for a in range(nu):
            for b in range(nv):
                bm.faces.new((vs[a][b], vs[a][b + 1], vs[a + 1][b + 1], vs[a + 1][b]))
        bm.normal_update()
        d = grid[0][0][2]
        if sum((f.normal for f in bm.faces), Vector()).dot(d) > 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        for f in bm.faces:
            f.smooth = True
        return self.add(new_object(name, bm, [mat]))

    def frame(self, top, bottom, plane, width, mat, offset=0.004, mirror=False, nu=30):
        """A thin border along the outline of a recess (outside of it)."""
        w = width
        (x0, _), (x1, _) = top[0], top[-1]
        (b0, _), (b1, _) = bottom[0], bottom[-1]
        up = [(x, z + w) for x, z in top]
        dn = [(x, z - w) for x, z in bottom]
        up[0], up[-1] = (x0 - w, up[0][1]), (x1 + w, up[-1][1])
        dn[0], dn[-1] = (b0 - w, dn[0][1]), (b1 + w, dn[-1][1])
        k = dict(plane=plane, mat=mat, offset=offset, mirror=mirror)
        self.patch("frame", up, top, nu=nu, nv=1, **k)
        self.patch("frame", bottom, dn, nu=nu, nv=1, **k)
        self.patch("frame", [(x0 - w, top[0][1]), top[0]], [(b0 - w, bottom[0][1]), bottom[0]], nu=1, nv=10, **k)
        self.patch("frame", [top[-1], (x1 + w, top[-1][1])], [bottom[-1], (b1 + w, bottom[-1][1])], nu=1, nv=10, **k)

    def strip(self, name, pts, width, height, mat, lift=0.003):
        """A thin bar lying on the body along surface points."""
        bm = bmesh.new()
        rows = []
        for i, (p, n) in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)][0] - pts[max(i - 1, 0)][0]).normalized()
            w = t.cross(n).normalized() * width / 2
            q = p + n * lift
            rows.append([bm.verts.new(v) for v in (q + w, q + w + n * height, q - w + n * height, q - w)])
        for a, b in zip(rows, rows[1:]):
            for i in range(4):
                bm.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]))
        bm.faces.new(rows[0])
        bm.faces.new(list(reversed(rows[-1])))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return self.add(new_object(name, bm, [mat]))

    def stick(self, ob, hit, lift=0.0, up=UP):
        """Places a part modelled around the origin (facing +Z) on a surface point."""
        p, n = hit
        ob.data.transform(Matrix.Translation(p + n * lift) @ facing(n, up))
        return self.add(ob)


def line(a, b, n):
    """n + 1 evenly spaced points from a to b (tuples of numbers)."""
    return [tuple(x + (y - x) * i / n for x, y in zip(a, b)) for i in range(n + 1)]


def path(points, step=0.05):
    """Evenly subdivides a polyline of number tuples."""
    out = [points[0]]
    for a, b in zip(points, points[1:]):
        n = max(1, int(math.dist(a, b) / step))
        out += line(a, b, n)[1:]
    return out


def rounded_path(points, step=0.05):
    """A curve through all the points (Catmull-Rom) instead of straight pieces with corners."""
    out = [points[0]]
    ends = [tuple(2 * a - b for a, b in zip(points[0], points[1]))] + list(points) + [tuple(2 * a - b for a, b in zip(points[-1], points[-2]))]
    for p0, p1, p2, p3 in zip(ends, ends[1:], ends[2:], ends[3:]):
        n = max(2, int(math.dist(p1, p2) / step))
        for i in range(1, n + 1):
            t = i / n
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(p0, p1, p2, p3)))
    return out
