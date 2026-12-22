"""
Builds the player's sedan for Realistic Car Parking Simulator and exports it as glTF binary.

Run (Blender 4.x, no window needed):
    blender -b --factory-startup --python tools/blender/make_sedan.py -- public/models/sedan.glb

Everything is generated from numbers in this file, so the model can be rebuilt or tweaked
without any binary source files. Units are metres. Blender axes: X = left(+)/right(-),
Y = back(+)/front(-), Z = up. The glTF exporter turns that into three.js axes:
X = left, Y = up, Z = forward.

Exported nodes (the game looks them up by name):
    body            the whole car body with every fixed detail, several materials
    steering_wheel  rotates around its own column axis (custom property "axis")
    wheel           one wheel (tyre, rim, disc), outer face towards +X; the game clones it
    caliper         brake caliper, steers with the wheel but does not spin
Material names are the contract with the game, which replaces them with tuned three.js
materials: paint, glass, trim, chrome, underbody, wheelwell, grille, plate, headlight,
drl, taillight, reverse_light, interior, seat, gauges, screen, mirror_c, mirror_l, mirror_r,
tire, rim, rim_dark, brake_disc, caliper.
"""
import bpy
import bmesh
import math
import sys
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

DEBUG = "--debug" in sys.argv
OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "sedan.glb"

L = 4.70  # length
WHEELBASE = 2.80
FRONT_AXLE = 0.95  # distance from the front bumper
WHEEL_R = 0.335
TRACK_HALF = 0.79
REAR_AXLE = FRONT_AXLE + WHEELBASE


def Y(s):
    """Blender Y for a distance s measured from the front bumper backwards."""
    return s - L / 2


# ---------------------------------------------------------------- scene and materials
bpy.ops.wm.read_factory_settings(use_empty=True)
MATS = {}


def mat(name, color, metal=0.0, rough=0.5, emit=None, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = 1.0
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
        m.blend_method = "BLEND"
    MATS[name] = m
    return m


mat("paint", (0.55, 0.02, 0.03), 0.5, 0.3)
mat("glass", (0.02, 0.03, 0.04), 0.0, 0.05, alpha=0.85)
mat("trim", (0.02, 0.02, 0.022), 0.0, 0.35)
mat("chrome", (0.9, 0.9, 0.9), 1.0, 0.12)
mat("underbody", (0.03, 0.03, 0.03), 0.0, 0.9)
mat("wheelwell", (0.015, 0.015, 0.015), 0.0, 0.95)
mat("grille", (0.015, 0.015, 0.018), 0.3, 0.4)
mat("plate", (0.95, 0.95, 0.95), 0.0, 0.4)
mat("headlight", (0.75, 0.78, 0.8), 0.6, 0.08)
mat("drl", (1, 1, 1), 0.0, 0.3, emit=(1, 1, 1))
mat("taillight", (0.5, 0.02, 0.02), 0.0, 0.15, emit=(0.6, 0.0, 0.0))
mat("reverse_light", (0.8, 0.8, 0.8), 0.0, 0.15)
mat("interior", (0.05, 0.05, 0.055), 0.0, 0.7)
mat("seat", (0.08, 0.075, 0.07), 0.0, 0.9)
mat("gauges", (0.02, 0.02, 0.02), 0.0, 0.3)
mat("screen", (0.02, 0.02, 0.02), 0.0, 0.2)
for k in "clr":
    mat("mirror_" + k, (0.9, 0.9, 0.9), 1.0, 0.02)
mat("tire", (0.03, 0.03, 0.03), 0.0, 0.85)
mat("rim", (0.75, 0.76, 0.78), 1.0, 0.25)
mat("rim_dark", (0.12, 0.12, 0.13), 0.8, 0.4)
mat("brake_disc", (0.4, 0.4, 0.4), 1.0, 0.45)
mat("caliper", (0.7, 0.08, 0.05), 0.2, 0.4)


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
    """Smooth shading with hard edges above `angle` (split so glTF keeps them)."""
    for p in ob.data.polygons:
        p.use_smooth = True
    es = ob.modifiers.new("split", "EDGE_SPLIT")
    es.split_angle = math.radians(angle)
    apply_modifiers(ob)


# ---------------------------------------------------------------- body shell
# Each station is a cross-section of the body, s metres behind the front bumper:
# (s, bottom z, belt z, top z, half width at the belt, half width at the top, crown, tag)
# The tag names the segment that starts at this station; it decides glass and pillars.
STATIONS = [
    (0.00, 0.30, 0.66, 0.735, 0.70, 0.62, 0.010, "nose"),
    (0.045, 0.22, 0.70, 0.785, 0.835, 0.75, 0.015, "hood"),
    (0.20, 0.18, 0.755, 0.835, 0.905, 0.80, 0.025, "hood"),
    (0.60, 0.17, 0.82, 0.90, 0.925, 0.82, 0.035, "hood"),
    (1.10, 0.17, 0.875, 0.965, 0.93, 0.83, 0.040, "hood"),
    (1.46, 0.17, 0.905, 1.005, 0.93, 0.82, 0.035, "windshield"),
    (2.24, 0.17, 0.945, 1.415, 0.93, 0.655, 0.045, "front_window"),
    (2.78, 0.17, 0.955, 1.450, 0.93, 0.665, 0.050, "b_pillar"),
    (2.87, 0.17, 0.957, 1.450, 0.93, 0.665, 0.050, "rear_window_side"),
    (3.42, 0.17, 0.970, 1.405, 0.93, 0.645, 0.045, "rear_glass"),
    (4.08, 0.19, 0.985, 1.095, 0.92, 0.76, 0.025, "trunk"),
    (4.48, 0.22, 0.985, 1.085, 0.89, 0.75, 0.020, "trunk"),
    (4.655, 0.27, 0.945, 1.035, 0.825, 0.70, 0.015, "tail"),
    (4.70, 0.36, 0.86, 0.95, 0.70, 0.60, 0.010, "end"),
]

# ring indices on one side: 0 bottom centre .. 8 top centre
HALF = 9


def ring(st):
    s, zb, zs, zt, hw, hwt, cr, _ = st
    edge = min(0.05, (zt - zs) * 0.3)
    pillar = 1 - (edge + min(0.055, (zt - zs) * 0.3)) / (zt - zs)  # height share where the roof rail starts
    half = [
        (0.0, zb),
        (hw * 0.88, zb),
        (hw * 0.965, zb + 0.09),
        (hw, zb + (zs - zb) * 0.62),  # widest just above the wheel centres
        (hw * 0.975, zs),
        (hw * 0.975 + (hwt - hw * 0.975) * (pillar - 0.03), zs + (zt - zs) * pillar),
        (hwt, zt - edge),
        (hwt * 0.55, zt + cr * 0.75),
        (0.0, zt + cr),
    ]
    pts = half + [(-x, z) for (x, z) in reversed(half[1:-1])]
    return [Vector((x, Y(s), z)) for (x, z) in pts]


def segment_kind(i):
    """Ring segment i (between ring points i and i+1) -> side segment number 0..7."""
    return i if i < HALF - 1 else 2 * HALF - 3 - i


def face_material(tag, k):
    if k == 0:
        return "underbody"
    glass_top = tag in ("windshield", "rear_glass")
    if k >= 6:
        if glass_top:
            return "glass"
        return "paint"
    # k == 5 is one painted band: A pillar, roof rail over the doors, C pillar
    if k == 4:
        if tag in ("windshield", "front_window", "rear_window_side"):
            return "glass"
        if tag == "b_pillar":
            return "trim"
    return "paint"


BODY_MATS = ["paint", "glass", "trim", "underbody", "wheelwell"]


def build_shell():
    bm = bmesh.new()
    rings = []
    for st in STATIONS:
        rings.append([bm.verts.new(p) for p in ring(st)])
    n = len(rings[0])
    crease = bm.edges.layers.float.new("crease_edge")
    for j in range(len(rings) - 1):
        tag = STATIONS[j][7]
        for i in range(n):
            a, b = rings[j][i], rings[j][(i + 1) % n]
            c, d = rings[j + 1][(i + 1) % n], rings[j + 1][i]
            f = bm.faces.new((a, d, c, b))
            f.material_index = BODY_MATS.index(face_material(tag, segment_kind(i)))
    # caps (front and back), subdivision rounds them off
    f = bm.faces.new(list(reversed(rings[0])))
    f.material_index = BODY_MATS.index("paint")
    f = bm.faces.new(rings[-1])
    f.material_index = BODY_MATS.index("paint")
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # a crisp shoulder line along the belt and a firm sill
    bm.edges.ensure_lookup_table()
    for j in range(1, len(rings) - 2):
        for idx, val in ((4, 0.7), (n - 4, 0.7), (6, 0.45), (n - 6, 0.45), (2, 0.5), (n - 2, 0.5)):
            e = bm.edges.get((rings[j][idx], rings[j + 1][idx]))
            if e:
                e[crease] = val
    ob = new_object("body", bm, BODY_MATS)
    sub = ob.modifiers.new("subsurf", "SUBSURF")
    sub.levels = 3
    sub.render_levels = 3
    apply_modifiers(ob)
    return ob


CLADDING = 0.262  # everything below this height is black plastic, in one straight line


def clad(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=(0, 0, CLADDING), plane_no=(0, 0, 1))
    paint, trim, under = (BODY_MATS.index(n) for n in ("paint", "trim", "underbody"))
    bm.normal_update()
    for f in bm.faces:
        low = f.calc_center_median().z < CLADDING
        if f.material_index == under and f.normal.z > -0.8:
            f.material_index = paint  # the rounded edge up to the bumper is not the floor
        if f.material_index == paint and low:
            f.material_index = trim
    bm.to_mesh(ob.data)
    bm.free()


body = build_shell()
clad(body)


def bvh(ob):
    bpy.context.view_layer.update()
    verts = [ob.matrix_world @ v.co for v in ob.data.vertices]
    polys = [list(p.vertices) for p in ob.data.polygons]
    return BVHTree.FromPolygons(verts, polys)


def surface_x(tree, s, z, side=1):
    """x of the body's outer surface at (s, z), shooting a ray inwards from outside."""
    hit = tree.ray_cast(Vector((side * 2.0, Y(s), z)), Vector((-side, 0, 0)), 3)
    return hit[0].x if hit[0] else None


def surface_z(tree, s, x):
    hit = tree.ray_cast(Vector((x, Y(s), 3.0)), Vector((0, 0, -1)), 4)
    return hit[0].z if hit[0] else None


def surface_y(tree, x, z, front=True):
    d = 1 if front else -1
    hit = tree.ray_cast(Vector((x, -d * 4.0, z)), Vector((0, d, 0)), 8)
    return hit[0].y if hit[0] else None


def boolean_cut(target, cutter, transfer=True):
    m = target.modifiers.new("cut", "BOOLEAN")
    m.operation = "DIFFERENCE"
    m.solver = "EXACT"
    m.object = cutter
    if hasattr(m, "material_mode"):
        m.material_mode = "TRANSFER" if transfer else "INDEX"
    before = len(target.data.polygons)
    if DEBUG:
        vs = [v.co for v in cutter.data.vertices]
        print("CUTTER", cutter.name, [round(min(c[k] for c in vs), 3) for k in range(3)], [round(max(c[k] for c in vs), 3) for k in range(3)], len(vs))
    apply_modifiers(target)
    if DEBUG:
        print("CUT", cutter.name, before, "->", len(target.data.polygons))
    bpy.data.objects.remove(cutter, do_unlink=True)


def box(name, x0, x1, y0, y1, z0, z1, material):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector(
            (
                x0 if v.co.x < 0 else x1,
                y0 if v.co.y < 0 else y1,
                z0 if v.co.z < 0 else z1,
            )
        )
    return new_object(name, bm, [material])


def cylinder_x(name, cx, cy, cz, radius, x0, x1, material, segments=72):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segments, radius1=radius, radius2=radius, depth=1.0)
    for v in bm.verts:
        z = v.co.z
        # minus keeps this a rotation, not a mirror: an inside-out cutter cuts nothing
        v.co = Vector((x0 if z < 0 else x1, cy + v.co.y, cz - v.co.x))
    return new_object(name, bm, [material])


# wheel arches: a cylinder bitten out of each side at every axle
for s in (FRONT_AXLE, REAR_AXLE):
    for side in (1, -1):
        x0, x1 = (0.66, 1.3) if side > 0 else (-1.3, -0.66)
        c = cylinder_x("arch", 0, Y(s), WHEEL_R + 0.005, WHEEL_R + 0.065, x0, x1, "wheelwell")
        boolean_cut(body, c)

tree = bvh(body)
if DEBUG:
    for s_ in (FRONT_AXLE, REAR_AXLE):
        for side in (1, -1):
            print("ARCHCHECK", s_, side, surface_x(tree, s_, 0.55, side), surface_x(tree, s_, 0.25, side))

# shut lines: thin slots in the paint around the doors, bonnet and boot lid
GAP = 0.0045
DEPTH = 0.007
for s in (1.50, 2.825, 3.47):
    for side in (1, -1):
        z0, z1 = 0.28, 0.955
        xs = [surface_x(tree, s, z0 + (z1 - z0) * t / 8, side) for t in range(9)]
        xs = [abs(x) for x in xs if x is not None]
        inner = min(xs) - DEPTH
        x0, x1 = (inner, 1.4) if side > 0 else (-1.4, -inner)
        # the rear edge of the rear door ends at the wheel arch
        if s > 3.4:
            z0 = 0.635
        boolean_cut(body, box("seam", x0, x1, Y(s) - GAP / 2, Y(s) + GAP / 2, z0, z1, "trim"))
for side in (1, -1):
    # door bottoms, along the sill
    z = 0.30
    xs = [surface_x(tree, 1.50 + (3.70 - 1.50) * t / 10, z, side) for t in range(11)]
    inner = min(abs(x) for x in xs if x is not None) - DEPTH
    x0, x1 = (inner, 1.4) if side > 0 else (-1.4, -inner)
    boolean_cut(body, box("sill", x0, x1, Y(1.50), Y(3.34), z - GAP / 2, z + GAP / 2, "trim"))
for s, w in ((1.40, 0.84), (4.10, 0.78)):
    zs = [surface_z(tree, s, x) for x in (-w, -w / 2, 0, w / 2, w)]
    inner = min(zs) - DEPTH
    boolean_cut(body, box("lid", -w, w, Y(s) - GAP / 2, Y(s) + GAP / 2, inner, 2.0, "trim"))

smooth(body, 40)
tree = bvh(body)

# ---------------------------------------------------------------- details glued to the body
parts = [body]


def interp(line, t):
    """Point at parameter t (0..1, by x) on a polyline sorted by its first coordinate."""
    x = line[0][0] + (line[-1][0] - line[0][0]) * t
    for (xa, za), (xb, zb) in zip(line, line[1:]):
        if x <= xb + 1e-9:
            f = (x - xa) / (xb - xa)
            return x, za + (zb - za) * f
    return line[-1]


def conform(name, top, bottom, plane, material, offset=0.003, nu=40, nv=8, mirror=False):
    """A patch between two polylines, projected straight onto the body.

    plane = 'front' / 'back': points are (x, z). 'side': points are (s, z), +x side.
    A regular grid plus a straight projection keeps the outline clean on curved corners.
    """
    bm = bmesh.new()
    grid = []
    sgn = -1 if mirror else 1
    for a in range(nu + 1):
        col = []
        (ut, zt), (ub, zb) = interp(top, a / nu), interp(bottom, a / nu)
        for b in range(nv + 1):
            f = b / nv
            u, z = ut + (ub - ut) * f, zt + (zb - zt) * f
            if plane == "side":
                hit = tree.ray_cast(Vector((sgn * 2, Y(u), z)), Vector((-sgn, 0, 0)), 4)
            else:
                d = 1 if plane == "front" else -1
                hit = tree.ray_cast(Vector((sgn * u, -d * 4, z)), Vector((0, d, 0)), 8)
            if hit[0] is None:
                raise RuntimeError("patch %s misses the body at %.3f %.3f" % (name, u, z))
            n = hit[1]
            out = Vector((sgn, 0, 0)) if plane == "side" else Vector((0, -d, 0))
            if n.dot(out) < 0:
                n = -n
            col.append(bm.verts.new(hit[0] + n * offset))
        grid.append(col)
    for a in range(nu):
        for b in range(nv):
            q = (grid[a][b], grid[a][b + 1], grid[a + 1][b + 1], grid[a + 1][b])
            bm.faces.new(q)
    bm.normal_update()
    mean = sum((f.normal for f in bm.faces), Vector())
    if mean.dot(out) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    for f in bm.faces:
        f.smooth = True
    ob = new_object(name, bm, [material])
    parts.append(ob)
    return ob


for m in (False, True):
    # headlamps wrap around the front corners: dark housing, two lenses, LED strip on top
    conform("lamp_housing", [(0.42, 0.655), (0.86, 0.715)], [(0.46, 0.565), (0.86, 0.615)], "front", "trim", 0.002, mirror=m)
    conform("lens_in", [(0.50, 0.650), (0.64, 0.669)], [(0.51, 0.590), (0.64, 0.606)], "front", "headlight", 0.005, 12, 6, mirror=m)
    conform("lens_out", [(0.665, 0.672), (0.80, 0.690)], [(0.665, 0.610), (0.80, 0.625)], "front", "headlight", 0.005, 12, 6, mirror=m)
    conform("drl", [(0.43, 0.652), (0.86, 0.711)], [(0.43, 0.640), (0.86, 0.697)], "front", "drl", 0.006, 40, 2, mirror=m)
    # tail lamps with a reversing lamp in the inner end
    conform("lamp_housing", [(0.40, 0.880), (0.87, 0.905)], [(0.44, 0.775), (0.87, 0.765)], "back", "trim", 0.002, mirror=m)
    conform("tail", [(0.42, 0.872), (0.865, 0.896)], [(0.42, 0.835), (0.865, 0.835)], "back", "taillight", 0.005, 40, 4, mirror=m)
    conform("tail_low", [(0.64, 0.825), (0.865, 0.825)], [(0.64, 0.785), (0.865, 0.778)], "back", "taillight", 0.005, 24, 4, mirror=m)
    conform("reverse", [(0.47, 0.825), (0.62, 0.825)], [(0.48, 0.790), (0.62, 0.787)], "back", "reverse_light", 0.005, 12, 4, mirror=m)

# grille in a chrome frame, lower intake, plates, rear diffuser
conform("grille_frame", [(-0.39, 0.635), (0.39, 0.635)], [(-0.32, 0.405), (0.32, 0.405)], "front", "chrome", 0.002)
conform("grille", [(-0.375, 0.623), (0.375, 0.623)], [(-0.31, 0.417), (0.31, 0.417)], "front", "grille", 0.005)
conform("intake", [(-0.56, 0.372), (0.56, 0.372)], [(-0.62, 0.264), (0.62, 0.264)], "front", "grille", 0.003)
for m in (False, True):
    # air curtains at the corners of the front bumper, reflectors in the rear one
    conform("curtain", [(0.67, 0.505), (0.775, 0.525)], [(0.70, 0.315), (0.765, 0.315)], "front", "trim", 0.003, 14, 10, mirror=m)
    conform("curtain_edge", [(0.655, 0.505), (0.668, 0.508)], [(0.685, 0.315), (0.698, 0.315)], "front", "chrome", 0.004, 2, 12, mirror=m)
    conform("reflector", [(0.55, 0.462), (0.78, 0.468)], [(0.55, 0.440), (0.78, 0.444)], "back", "taillight", 0.004, 20, 2, mirror=m)
conform("plate_f", [(-0.26, 0.395), (0.26, 0.395)], [(-0.26, 0.285), (0.26, 0.285)], "front", "plate", 0.012, 16, 3)
conform("lightbar", [(-0.41, 0.868), (0.41, 0.868)], [(-0.41, 0.852), (0.41, 0.852)], "back", "taillight", 0.004, 40, 2)
conform("plate_r", [(-0.26, 0.70), (0.26, 0.70)], [(-0.26, 0.59), (0.26, 0.59)], "back", "plate", 0.012, 16, 3)
conform("diffuser", [(-0.66, 0.405), (0.66, 0.405)], [(-0.74, 0.285), (0.74, 0.285)], "back", "trim", 0.004, 60, 10)
conform("diffuser_edge", [(-0.66, 0.416), (0.66, 0.416)], [(-0.665, 0.405), (0.665, 0.405)], "back", "chrome", 0.005, 60, 2)

# chrome strip along the bottom of the side windows, door handles
for side in (1, -1):
    conform("belt", [(1.55, 0.915), (2.24, 0.947), (3.40, 0.974)], [(1.55, 0.903), (2.24, 0.935), (3.40, 0.962)],
            "side", "chrome", 0.003, 60, 2, mirror=side < 0)
    for s in (2.62, 3.30):
        x = surface_x(tree, s, 0.86, side)
        if x is None:
            continue
        x0, x1 = (x - 0.004, x + 0.022) if side > 0 else (x - 0.022, x + 0.004)
        h = box("handle", x0, x1, Y(s) - 0.15, Y(s) + 0.02, 0.848, 0.872, "chrome")
        bev = h.modifiers.new("bev", "BEVEL")
        bev.width = 0.008
        bev.segments = 3
        apply_modifiers(h)
        smooth(h, 60)
        parts.append(h)


# side mirrors
for side in (1, -1):
    s, z = 1.72, 1.02
    x = surface_x(tree, s, 0.97, side)
    xa = abs(x) if x else 0.88
    sx = side
    cap = box("mirror", sx * (xa + 0.02), sx * (xa + 0.24), Y(s) - 0.06, Y(s) + 0.07, z - 0.065, z + 0.065, "paint")
    if side < 0:
        cap.data.flip_normals()
    bev = cap.modifiers.new("bev", "BEVEL")
    bev.width = 0.035
    bev.segments = 4
    apply_modifiers(cap)
    smooth(cap, 70)
    glass = box("mirror_glass", sx * (xa + 0.04), sx * (xa + 0.225), Y(s) + 0.071, Y(s) + 0.073, z - 0.05, z + 0.05, "mirror_l" if side > 0 else "mirror_r")
    stalk = box("stalk", sx * (xa - 0.02), sx * (xa + 0.06), Y(s) - 0.03, Y(s) + 0.04, z - 0.07, z - 0.03, "trim")
    for o in (glass, stalk):
        if side < 0:
            o.data.flip_normals()
    parts += [cap, glass, stalk]

# exhaust tips and a roof antenna fin
for x in (0.5, -0.5):
    y = surface_y(tree, x, 0.33, front=False)
    e = cylinder_x("exhaust", 0, 0, 0, 0.04, -0.07, 0.07, "chrome", 24)
    e.rotation_euler = (0, 0, math.radians(90))
    e.location = (x, (y or Y(L)) - 0.045, 0.33)
    parts.append(e)
zr = surface_z(tree, 3.15, 0.0) or 1.42
bm = bmesh.new()
pts = [(3.04, 0.0), (3.20, 0.0), (3.19, 0.042), (3.15, 0.05)]
fin_l = [bm.verts.new((0.017 if z == 0 else 0.007, Y(s), zr + z - 0.005)) for (s, z) in pts]
fin_r = [bm.verts.new((-0.017 if z == 0 else -0.007, Y(s), zr + z - 0.005)) for (s, z) in pts]
bm.faces.new(fin_l)
bm.faces.new(list(reversed(fin_r)))
for i in range(4):
    j = (i + 1) % 4
    bm.faces.new((fin_l[i], fin_r[i], fin_r[j], fin_l[j]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
parts.append(new_object("fin", bm, ["paint"]))


def strip(name, points, width, height, material):
    """A thin bar that lies on top of the body along a polyline of (x, s) points."""
    bm = bmesh.new()
    rows = []
    n = 24
    for i in range(n + 1):
        t = i / n * (len(points) - 1)
        k = min(int(t), len(points) - 2)
        f = t - k
        (xa, sa), (xb, sb) = points[k], points[k + 1]
        x, s = xa + (xb - xa) * f, sa + (sb - sa) * f
        d = Vector((xb - xa, sb - sa, 0)).normalized()
        side = Vector((-d.y, d.x, 0)) * width / 2
        z = surface_z(tree, s, x) + 0.004
        a, b = Vector((x, Y(s), z)) + side, Vector((x, Y(s), z)) - side
        up = Vector((0, 0, height))
        rows.append([bm.verts.new(v) for v in (a, a + up, b + up, b)])
    for r0, r1 in zip(rows, rows[1:]):
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    bm.faces.new(rows[0])
    bm.faces.new(list(reversed(rows[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = new_object(name, bm, [material])
    parts.append(ob)
    return ob


# windscreen wipers at rest
strip("wiper", [(0.70, 1.515), (0.10, 1.600)], 0.016, 0.014, "trim")
strip("wiper", [(0.02, 1.515), (-0.56, 1.600)], 0.016, 0.014, "trim")

# ---------------------------------------------------------------- interior (seen through the glass and from the cockpit)
def rounded(name, x0, x1, s0, s1, z0, z1, material, bevel=0.03, tilt=0.0, pivot=None):
    ob = box(name, x0, x1, Y(s0), Y(s1), z0, z1, material)
    b = ob.modifiers.new("bev", "BEVEL")
    b.width = bevel
    b.segments = 3
    apply_modifiers(ob)
    if tilt:
        piv = Vector(pivot)
        rot = Matrix.Translation(piv) @ Matrix.Rotation(tilt, 4, "X") @ Matrix.Translation(-piv)
        ob.data.transform(rot)
    smooth(ob, 60)
    parts.append(ob)
    return ob


def loft(name, columns, material):
    """Quads between columns of (x, s, z) points, smooth shaded."""
    bm = bmesh.new()
    vs = [[bm.verts.new((x, Y(s), z)) for (x, s, z) in c] for c in columns]
    for a, b in zip(vs, vs[1:]):
        for i in range(len(a) - 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    bm.normal_update()
    # the top of the dash has to face up
    if sum(f.normal.z * f.calc_area() for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    ob = new_object(name, bm, [material])
    smooth(ob, 50)
    parts.append(ob)
    return ob


# the dashboard: its front edge follows the bottom of the windscreen
DASH = [(1.64, 0.985), (1.82, 0.968), (1.99, 0.948), (2.065, 0.925), (2.09, 0.890)]
LOWER = [(2.085, 0.83), (2.045, 0.795), (2.05, 0.70), (2.02, 0.58), (1.90, 0.50)]
cols = []
for i in range(33):
    x = -0.81 + 1.62 * i / 32
    z = surface_z(tree, 1.485, x) - 0.012
    cols.append([(x, 1.485, z)] + [(x, s, min(zz, z)) for (s, zz) in DASH + LOWER])
loft("dash", cols, "interior")
rounded("firewall", -0.82, 0.82, 1.62, 1.68, 0.25, 0.93, "interior", 0.01)
# metal strip and air vents
rounded("dash_strip", -0.80, 0.80, 2.070, 2.092, 0.838, 0.850, "rim", 0.004)
for x in (0.70, 0.19, -0.19, -0.70):
    rounded("vent_frame", x - 0.085, x + 0.085, 2.060, 2.094, 0.856, 0.906, "rim", 0.010)
    rounded("vent", x - 0.078, x + 0.078, 2.070, 2.097, 0.862, 0.900, "trim", 0.006)
# instrument binnacle: a hood over two gauges
DRV = 0.37
hood = []
for i in range(25):
    a = math.pi * i / 24
    x = DRV + math.cos(a) * 0.190
    z = 0.925 + math.sin(a) ** 0.55 * 0.112
    hood.append([(x, 1.95, z - 0.03), (x, 2.05, z), (x, 2.145, z + 0.004), (x, 2.150, z - 0.004), (x, 2.10, z - 0.014)])
loft("binnacle", hood, "interior")


def panel(name, x0, x1, s_top, s_bot, z0, z1, material):
    """A flat face looking back at the seats, leaning by s_top..s_bot."""
    bm = bmesh.new()
    q = [(x0, s_bot, z0), (x1, s_bot, z0), (x1, s_top, z1), (x0, s_top, z1)]
    f = bm.faces.new([bm.verts.new((x, Y(s), z)) for (x, s, z) in q])
    bm.normal_update()
    if f.normal.y < 0:
        f.normal_flip()
    ob = new_object(name, bm, [material])
    parts.append(ob)
    return ob


GAUGES = (DRV - 0.165, DRV + 0.165, 0.905, 1.018)  # x0, x1, z0, z1: the game projects its texture here
panel("gauges", GAUGES[0], GAUGES[1], 2.078, 2.098, GAUGES[2], GAUGES[3], "gauges")
# centre touch screen
SCREEN = (-0.135, 0.135, 0.915, 1.055)
rounded("screen_back", SCREEN[0] - 0.008, SCREEN[1] + 0.008, 2.040, 2.0685, SCREEN[2] - 0.008, SCREEN[3] + 0.008, "trim", 0.006)
panel("screen", SCREEN[0], SCREEN[1], 2.0700, 2.0700, SCREEN[2], SCREEN[3], "screen")
# steering column with stalks
col_n = Vector((0, math.sin(math.radians(62)), math.cos(math.radians(62))))
WHEEL_AT = Vector((DRV, Y(2.34), 0.925))
column = cylinder_x("column", 0, 0, 0, 0.042, -0.30, -0.02, "trim", 28)
column.data.transform(Matrix.Translation(WHEEL_AT) @ Vector((1, 0, 0)).rotation_difference(col_n).to_matrix().to_4x4())
smooth(column, 50)
parts.append(column)
for side in (1, -1):
    st = box("stalk", 0.03 if side > 0 else -0.16, 0.16 if side > 0 else -0.03, -0.007, 0.007, -0.006, 0.006, "trim")
    st.data.transform(Matrix.Translation(WHEEL_AT - col_n * 0.075) @ Matrix.Rotation(math.radians(-6 * side), 4, "Y"))
    parts.append(st)
# doors from the inside: card, armrest, handle
for side in (1, -1):
    def dx(a, b):
        return (a, b) if side > 0 else (-b, -a)

    rounded("door_card", *dx(0.805, 0.865), 1.56, 3.30, 0.27, 0.925, "interior", 0.02)
    rounded("armrest", *dx(0.725, 0.82), 2.30, 2.86, 0.615, 0.665, "seat", 0.018)
    rounded("inner_handle", *dx(0.790, 0.806), 2.20, 2.32, 0.775, 0.795, "rim", 0.005)
# rear-view mirror
rounded("mirror_shell", -0.125, 0.125, 2.035, 2.062, 1.262, 1.328, "trim", 0.012)
panel("mirror_face", -0.117, 0.117, 2.0630, 2.0630, 1.269, 1.321, "mirror_c")
rounded("mirror_stem", -0.012, 0.012, 1.99, 2.04, 1.300, 1.360, "trim", 0.004)
rounded("console", -0.12, 0.12, 2.05, 3.00, 0.30, 0.62, "interior", 0.03)
rounded("floor", -0.87, 0.87, 1.60, 3.30, 0.24, 0.30, "interior", 0.01)
rounded("floor_rear", -0.64, 0.64, 3.28, 3.90, 0.24, 0.30, "interior", 0.01)
for x in (0.37, -0.37):
    rounded("seat_base", x - 0.25, x + 0.25, 2.62, 3.12, 0.36, 0.52, "seat", 0.06)
    rounded("seat_back", x - 0.25, x + 0.25, 3.02, 3.14, 0.50, 1.10, "seat", 0.05, tilt=math.radians(-14), pivot=(0, Y(3.1), 0.5))
    rounded("headrest", x - 0.13, x + 0.13, 3.17, 3.25, 1.12, 1.26, "seat", 0.04, tilt=math.radians(-14), pivot=(0, Y(3.1), 0.5))
rounded("rear_base", -0.645, 0.645, 3.40, 3.86, 0.38, 0.52, "seat", 0.06)
rounded("rear_back", -0.645, 0.645, 3.80, 3.92, 0.50, 1.02, "seat", 0.05, tilt=math.radians(-22), pivot=(0, Y(3.9), 0.5))
rounded("parcel_shelf", -0.75, 0.75, 3.92, 4.20, 0.96, 0.99, "interior", 0.01)

# ---------------------------------------------------------------- join the body
activate(body)
for p in parts:
    p.select_set(True)
bpy.ops.object.join()
body = bpy.context.view_layer.objects.active
body.name = "body"

# ---------------------------------------------------------------- steering wheel
bpy.ops.mesh.primitive_torus_add(major_radius=0.180, minor_radius=0.0165, major_segments=72, minor_segments=14)
sw = bpy.context.active_object
sw.name = "steering_wheel"
sw.data.materials.append(MATS["seat"])
for p in sw.data.polygons:
    p.use_smooth = True
spoke_parts = [sw]


def beveled(ob, width, segments=3):
    b = ob.modifiers.new("bev", "BEVEL")
    b.width = width
    b.segments = segments
    apply_modifiers(ob)
    smooth(ob, 50)
    return ob


# three flat spokes with a metal insert, an airbag pad and a badge
# (local -Y is twelve o'clock once the wheel is tilted)
for ang, w in ((90, 0.021), (-90, 0.021), (0, 0.017)):
    rot = Matrix.Rotation(math.radians(ang), 4, "Z")
    sp = box("spoke", -w, w, 0.03, 0.176, -0.010, 0.004, "interior")
    sp.data.transform(rot)
    ins = box("insert", -w * 0.45, w * 0.45, 0.072, 0.160, 0.000, 0.0065, "rim")
    ins.data.transform(rot)
    spoke_parts += [beveled(sp, 0.005), beveled(ins, 0.002, 2)]
pad = box("pad", -0.066, 0.066, -0.052, 0.060, -0.030, 0.016, "interior")
spoke_parts.append(beveled(pad, 0.022, 4))
badge = cylinder_x("badge", 0, 0, 0, 0.015, 0.012, 0.0185, "chrome", 28)
badge.data.transform(Matrix.Rotation(math.radians(-90), 4, "Y"))
spoke_parts.append(badge)
# a mark at twelve o'clock, so the driver sees which way the wheels point
spoke_parts.append(beveled(box("mark", -0.012, 0.012, -0.1978, -0.1625, -0.0172, 0.0172, "caliper"), 0.006, 2))
activate(sw)
for p in spoke_parts:
    p.select_set(True)
bpy.ops.object.join()
sw = bpy.context.view_layer.objects.active
sw.name = "steering_wheel"
# column tilt: the wheel faces the driver, top leaning towards the windscreen
sw.rotation_euler = (math.radians(-62), 0, 0)
sw.location = WHEEL_AT
bpy.context.view_layer.update()  # matrix_world is stale until the scene is evaluated
axis = sw.matrix_world.to_3x3() @ Vector((0, 0, 1))
sw["axis"] = [axis.x, axis.z, -axis.y]  # in three.js axes

# ---------------------------------------------------------------- wheel (tyre + rim + disc), centred, axle along X
def lathe(name, profile, material, segments=64):
    """profile: list of (x, r) points; spun around the X axis."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, 0, r)) for (x, r) in profile]
    edges = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + edges, cent=(0, 0, 0), axis=(1, 0, 0), angle=math.radians(360), steps=segments)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = new_object(name, bm, [material])
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


W = 0.113
tire = lathe(
    "tire",
    [(-0.098, 0.240), (-W, 0.262), (-W, 0.30), (-0.104, 0.326), (-0.085, WHEEL_R), (0.085, WHEEL_R), (0.104, 0.326), (W, 0.30), (W, 0.262), (0.098, 0.240)],
    "tire",
    72,
)
barrel = lathe("barrel", [(0.09, 0.235), (-0.09, 0.235), (-0.09, 0.222), (0.06, 0.222)], "rim_dark", 64)
lip = lathe("lip", [(0.080, 0.219), (0.097, 0.226), (0.100, 0.236), (0.093, 0.242)], "rim", 64)
disc = lathe("disc", [(-0.012, 0.06), (-0.012, 0.165), (0.012, 0.165), (0.012, 0.06)], "brake_disc", 48)
hubcap = lathe("hubcap", [(0.07, 0.0), (0.085, 0.0), (0.085, 0.045), (0.07, 0.065), (0.05, 0.07)], "rim", 32)
wheel_parts = [tire, barrel, lip, disc, hubcap]
for k in range(5):
    a = k * 2 * math.pi / 5
    for off in (-0.13, 0.13):
        sp = box("spoke", 0.055, 0.082, -0.011, 0.011, 0.055, 0.226, "rim")
        # twin spokes, slightly splayed and dished towards the hub
        sp.data.transform(Matrix.Rotation(a + off, 4, "X"))
        b = sp.modifiers.new("bev", "BEVEL")
        b.width = 0.004
        b.segments = 2
        apply_modifiers(sp)
        wheel_parts.append(sp)
    nut = cylinder_x("nut", 0, 0, 0, 0.011, 0.075, 0.09, "chrome", 12)
    nut.data.transform(Matrix.Translation((0, math.sin(a + 0.63) * 0.05, math.cos(a + 0.63) * 0.05)))
    wheel_parts.append(nut)
activate(tire)
for p in wheel_parts:
    p.select_set(True)
bpy.ops.object.join()
wheel = bpy.context.view_layer.objects.active
wheel.name = "wheel"
wheel["radius"] = WHEEL_R
wheel["width"] = 2 * W

# caliper: a curved block over the rear top of the disc, outside face towards +X
bm = bmesh.new()
inner, outer = 0.12, 0.185
a0, a1 = math.radians(25), math.radians(75)
steps = 8
verts = []
for i in range(steps + 1):
    a = a0 + (a1 - a0) * i / steps
    for r in (inner, outer):
        for x in (0.014, 0.05):
            verts.append(bm.verts.new((x, math.sin(a) * r, math.cos(a) * r)))
for i in range(steps):
    q = [verts[i * 4 + k] for k in range(4)]
    n = [verts[(i + 1) * 4 + k] for k in range(4)]
    for (u, v) in ((0, 1), (1, 3), (3, 2), (2, 0)):
        bm.faces.new((q[u], q[v], n[v], n[u]))
bm.faces.new([verts[0], verts[1], verts[3], verts[2]])
last = steps * 4
bm.faces.new([verts[last], verts[last + 2], verts[last + 3], verts[last + 1]])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
caliper = new_object("caliper", bm, ["caliper"])
b = caliper.modifiers.new("bev", "BEVEL")
b.width = 0.006
b.segments = 2
apply_modifiers(caliper)
smooth(caliper, 50)

# ---------------------------------------------------------------- export
body["wheelbase"] = WHEELBASE
body["front_axle"] = FRONT_AXLE
body["length"] = L
body["track_half"] = TRACK_HALF
body["wheel_radius"] = WHEEL_R
body["gauges"] = list(GAUGES)
body["screen"] = list(SCREEN)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(
    filepath=OUT,
    export_format="GLB",
    export_apply=True,
    export_extras=True,
    export_yup=True,
    use_selection=False,
)
tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons)
print("EXPORTED", OUT, "objects", [o.name for o in bpy.data.objects], "triangles", tris)
