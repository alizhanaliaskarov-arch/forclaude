"""
Builds the 3D cars for Realistic Car Parking Simulator and exports them as glTF binary.

Run (Blender 4.x, no window needed):  npm run model
or  blender -b --factory-startup --python tools/blender/make_cars.py -- public/models [sedan|parked]

Everything comes from the numbers below, so the models can be rebuilt or tweaked without any
binary source files. The brand is invented.

sedan.glb: the player's car. The game looks its nodes up by name:
    body            all fixed parts, several materials
    steering_wheel  turns around its column (custom property "axis")
    wheel           one wheel, outer face towards +X; the game makes four of it
    caliper         brake caliper, steers with the wheel but does not spin
parked.glb: cars that stand in the car park, each in three levels of detail (NAME, NAME_far, NAME_low).
Material names (see carlib.py) are the contract with the game, which swaps in its own materials.
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Matrix
from mathutils.geometry import convex_hull_2d

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from carlib import (  # noqa: E402
    MATS, UP, Shell, activate, apply_modifiers, beveled, box, cylinder_x, facing, interp, join, lathe, lettering,
    line, loft, new_object, path, reset_scene, smooth,
)

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["."]
OUT = ARGS[0]
ONLY = ARGS[1] if len(ARGS) > 1 else None
BRAND = "KORVA"
TO_FRONT = Matrix.Rotation(math.radians(-90), 4, "Z")  # turns lathe's X axis towards the front (-Y)
TO_Z = Matrix.Rotation(math.radians(-90), 4, "Y")  # ... and towards +Z, for parts placed with stick()

# (s, bottom z, belt z, top z, half width at the belt, half width at the top, crown, tag)
SEDAN = dict(
    length=4.70, wheelbase=2.80, front_axle=0.95, wheel_r=0.335, track=0.79, cladding=0.262, glass_roof=True,
    frit=[(1.36, 1.51), (2.17, 2.30), (3.36, 3.475), (4.035, 4.2)],
    stations=[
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
    ],
)
HATCH = dict(
    length=4.15, wheelbase=2.60, front_axle=0.84, wheel_r=0.315, track=0.765, cladding=0.275,
    stations=[
        (0.00, 0.30, 0.67, 0.75, 0.68, 0.60, 0.010, "nose"),
        (0.045, 0.22, 0.71, 0.80, 0.81, 0.73, 0.015, "hood"),
        (0.18, 0.18, 0.77, 0.855, 0.875, 0.775, 0.025, "hood"),
        (0.50, 0.17, 0.84, 0.925, 0.895, 0.80, 0.035, "hood"),
        (0.92, 0.17, 0.90, 0.99, 0.90, 0.81, 0.040, "hood"),
        (1.20, 0.17, 0.93, 1.035, 0.90, 0.80, 0.035, "windshield"),
        (1.90, 0.17, 0.965, 1.45, 0.90, 0.655, 0.045, "front_window"),
        (2.45, 0.17, 0.985, 1.495, 0.90, 0.665, 0.050, "b_pillar"),
        (2.54, 0.17, 0.988, 1.495, 0.90, 0.665, 0.050, "rear_window_side"),
        (3.16, 0.18, 1.010, 1.465, 0.895, 0.655, 0.045, "c_pillar"),
        (3.60, 0.20, 1.030, 1.420, 0.88, 0.64, 0.040, "rear_glass"),
        (3.96, 0.23, 1.030, 1.110, 0.85, 0.70, 0.020, "tail"),
        (4.10, 0.28, 0.960, 1.035, 0.79, 0.66, 0.015, "tail"),
        (4.15, 0.36, 0.880, 0.955, 0.66, 0.57, 0.010, "end"),
    ],
    head=([(0.40, 0.70), (0.80, 0.765)], [(0.44, 0.60), (0.80, 0.65)]),
    tail=([(0.50, 0.965), (0.80, 0.985)], [(0.52, 0.80), (0.80, 0.80)]),
    grille=([(-0.40, 0.60), (0.40, 0.60)], [(-0.36, 0.52), (0.36, 0.52)]),
    intake=([(-0.50, 0.42), (0.50, 0.42)], [(-0.58, 0.30), (0.58, 0.30)]),
    plate_f=(0.43, 0.54), plate_r=(0.62, 0.73),
)
SUV = dict(
    length=4.60, wheelbase=2.72, front_axle=0.90, wheel_r=0.365, track=0.80, cladding=0.40, black_arches=True,
    stations=[
        (0.00, 0.40, 0.85, 0.94, 0.74, 0.66, 0.010, "nose"),
        (0.045, 0.30, 0.90, 0.99, 0.86, 0.78, 0.015, "hood"),
        (0.20, 0.26, 0.96, 1.04, 0.92, 0.82, 0.025, "hood"),
        (0.55, 0.25, 1.01, 1.09, 0.94, 0.845, 0.035, "hood"),
        (1.02, 0.25, 1.05, 1.14, 0.945, 0.85, 0.040, "hood"),
        (1.34, 0.25, 1.07, 1.18, 0.945, 0.84, 0.035, "windshield"),
        (2.02, 0.25, 1.10, 1.62, 0.945, 0.69, 0.045, "front_window"),
        (2.62, 0.25, 1.115, 1.665, 0.945, 0.70, 0.050, "b_pillar"),
        (2.72, 0.25, 1.118, 1.665, 0.945, 0.70, 0.050, "rear_window_side"),
        (3.34, 0.26, 1.130, 1.650, 0.94, 0.695, 0.045, "c_pillar"),
        (3.44, 0.26, 1.132, 1.645, 0.94, 0.695, 0.045, "quarter"),
        (3.92, 0.27, 1.138, 1.615, 0.93, 0.685, 0.042, "c_pillar"),
        (4.12, 0.28, 1.140, 1.600, 0.925, 0.68, 0.040, "rear_glass"),
        (4.40, 0.30, 1.120, 1.200, 0.895, 0.76, 0.020, "tail"),
        (4.55, 0.34, 1.050, 1.120, 0.84, 0.72, 0.015, "tail"),
        (4.60, 0.42, 0.960, 1.030, 0.72, 0.62, 0.010, "end"),
    ],
    head=([(0.44, 0.880), (0.86, 0.930)], [(0.46, 0.800), (0.86, 0.825)]),
    tail=([(0.56, 1.080), (0.86, 1.095)], [(0.58, 0.880), (0.86, 0.870)]),
    grille=([(-0.42, 0.880), (0.42, 0.880)], [(-0.36, 0.640), (0.36, 0.640)]),
    intake=([(-0.52, 0.560), (0.52, 0.560)], [(-0.60, 0.430), (0.60, 0.430)]),
    plate_f=(0.50, 0.61), plate_r=(0.72, 0.83),
)
SEDAN2 = dict(
    SEDAN, glass_roof=False, frit=[],
    head=([(0.42, 0.655), (0.86, 0.715)], [(0.46, 0.565), (0.86, 0.615)]),
    tail=([(0.40, 0.880), (0.87, 0.905)], [(0.44, 0.775), (0.87, 0.765)]),
    grille=([(-0.36, 0.610), (0.36, 0.610)], [(-0.32, 0.500), (0.32, 0.500)]),
    intake=([(-0.52, 0.390), (0.52, 0.390)], [(-0.60, 0.285), (0.60, 0.285)]),
    plate_f=(0.39, 0.50), plate_r=(0.60, 0.71),
)


def shift(poly, dz):
    return [(x, z + dz) for x, z in poly]


def between(top, bottom, f0, f1, u0=None, u1=None):
    """Part of the area between two polylines: height shares f0..f1 from the top, cut to u0..u1."""
    a, b = top[0][0], top[-1][0]
    u0 = a if u0 is None else u0
    u1 = b if u1 is None else u1
    res = []
    for f in (f0, f1):
        row = []
        for u in (u0, (u0 + u1) / 2, u1):
            t = (u - a) / (b - a)
            zt, zb = interp(top, min(1, max(0, t)))[1], interp(bottom, min(1, max(0, t)))[1]
            row.append((u, zt + (zb - zt) * f))
        res.append(row)
    return res


def emblem(radius):
    """A round badge facing +Z: dark disc, bright ring and a chevron."""
    r = radius
    disc = lathe("disc", [(0.0, r * 0.9), (0.003, r * 0.9), (0.004, 0.0)], "trim", 36, TO_Z)
    ring = lathe("ring", [(-0.004, r), (0.006, r), (0.008, r * 0.94), (0.006, r * 0.86), (-0.004, r * 0.86)], "chrome", 48, TO_Z)
    arms = []
    for sgn in (1, -1):
        a = box("arm", -r * 0.10, r * 0.10, -r * 0.62, r * 0.42, 0.001, 0.008, "chrome")
        a.data.transform(Matrix.Translation((sgn * r * 0.30, 0, 0)) @ Matrix.Rotation(sgn * math.radians(28), 4, "Z"))
        arms.append(beveled(a, 0.0015, 2))
    return join([disc, ring] + arms, "emblem")


# ================================================================ the player's sedan
def mirrored(h):
    """The same surface point on the other side of the car."""
    return Vector((-h[0].x, h[0].y, h[0].z)), Vector((-h[1].x, h[1].y, h[1].z))


def bonnet_line(sh, step=0.05, width=0.0045):
    ws = next(st[0] for st in sh.spec["stations"] if st[7] == "windshield")
    ks, kx = (ws - 0.045) / 1.415, max(st[4] for st in sh.spec["stations"]) / 0.93
    half = [(0, 0.115), (0.40, 0.130), (0.62, 0.175), (0.725, 0.27), (0.765, 0.60), (0.775, 1.00), (0.755, 1.32), (0.69, 1.375), (0.38, 1.405), (0, 1.415)]
    half = path([(x * kx, s * ks) for x, s in half], step)
    sh.groove([sh.top(x, s) for x, s in half[:-1] + [(-x, s) for x, s in reversed(half[1:])]], closed=True, width=width)


def rear_bumper_line(sh, z, step=0.05, width=0.0045):
    """From wheel arch to wheel arch around the back."""
    sp = sh.spec
    axle, r = sp["front_axle"] + sp["wheelbase"], sp["wheel_r"] + 0.065
    start = axle + math.sqrt(max(0, r * r - (z - sp["wheel_r"] - 0.005) ** 2)) + 0.012
    corner = sh.L - 0.40
    right = [sh.side(s, z) for s, _ in path([(start, 0), (corner, 0)], step)]
    right += [sh.aim(0.55, corner, z, (-math.cos(a), -math.sin(a), 0)) for a in (math.radians(9 * i) for i in range(1, 10))]
    right += [sh.back(x, z) for x, _ in path([(0.55, 0), (0.0, 0)], step)]
    sh.groove(right + [mirrored(h) for h in reversed(right[:-1])], width=width)


def cut_lines(sh):
    """Shut lines of the doors, bonnet, boot lid, bumpers and fuel flap."""
    for sgn in (1, -1):
        side = lambda pts, **k: sh.groove([sh.side(s, z, sgn) for s, z in path(pts)], **k)
        side([(1.50, 0.900), (1.50, 0.37), (1.512, 0.325), (1.555, 0.302), (3.340, 0.302)])
        side([(2.825, 0.945), (2.825, 0.309)])
        side([(3.47, 0.960), (3.47, 0.640)])
        side([(0.630, 0.607), (0.17, 0.607)])  # front bumper to wing
    bonnet_line(sh)
    rear_bumper_line(sh, 0.578)
    # boot lid: up the back, over the edge, along the rear window
    lid = [sh.back(0.60, zz) for zz, _ in path([(0.586, 0), (0.915, 0)], 0.03)]
    lid += [sh.aim(0.60 + 0.09 * i / 8, 4.47, 0.92, (0, -math.cos(a), -math.sin(a))) for i, a in enumerate(math.radians(11 * k) for k in range(1, 9))]
    lid += [sh.top(x, s) for x, s in path([(0.695, 4.45), (0.70, 4.20), (0.66, 4.135), (0.60, 4.125), (0, 4.135)])]
    sh.groove(lid + [mirrored(h) for h in reversed(lid[:-1])])
    # fuel flap on the right rear wing
    ring = [(4.30 + 0.062 * math.cos(a), 0.800 + 0.062 * math.sin(a)) for a in (2 * math.pi * i / 28 for i in range(28))]
    sh.groove([sh.side(s, z, -1) for s, z in ring], closed=True, width=0.0035)


HEAD = ([(0.42, 0.655), (0.86, 0.715)], [(0.46, 0.565), (0.86, 0.615)])
TAIL = ([(0.40, 0.880), (0.87, 0.905)], [(0.44, 0.775), (0.87, 0.765)])
GRILLE = ([(-0.375, 0.623), (0.375, 0.623)], [(-0.31, 0.417), (0.31, 0.417)])
INTAKE = ([(-0.56, 0.372), (0.56, 0.372)], [(-0.61, 0.274), (0.61, 0.274)])
CURTAIN = ([(0.67, 0.505), (0.775, 0.525)], [(0.70, 0.318), (0.765, 0.318)])
LIGHTBAR = ([(-0.39, 0.871), (0.39, 0.871)], [(-0.39, 0.850), (0.39, 0.850)])
PLATE_AREA = ([(-0.285, 0.719), (0.285, 0.719)], [(-0.275, 0.596), (0.275, 0.596)])
HANDLES = (2.60, 3.28)


def cut_recesses(sh):
    for m in (False, True):
        sh.recess(*HEAD, "front", 0.055, nu=30, mirror=m)
        sh.recess(*CURTAIN, "front", 0.05, nu=8, nv=10, mirror=m)
        sh.recess(*TAIL, "back", 0.038, nu=30, mirror=m)
        for s in HANDLES:
            n = 14
            oval = lambda k: [(s - 0.10 + 0.17 * i / n, 0.866 + k * 0.026 * max(0.25, math.sqrt(max(0, 1 - (2 * i / n - 1) ** 2)))) for i in range(n + 1)]
            sh.recess(oval(1), oval(-1), "side", 0.014, "paint", nu=n, nv=2, mirror=m)
    sh.recess(*GRILLE, "front", 0.045, nu=24)
    sh.recess(*INTAKE, "front", 0.05, nu=30, nv=4)
    sh.recess(*LIGHTBAR, "back", 0.010, nu=24, nv=2)
    sh.recess(*PLATE_AREA, "back", 0.012, "paint", nu=14, nv=3)


def head_lamps(sh):
    for m in (False, True):
        sgn = -1 if m else 1
        for x in (0.530, 0.640):
            t = (x - 0.42) / 0.44
            z = (interp(HEAD[0], t)[1] + interp(HEAD[1], (x - 0.46) / 0.40)[1]) / 2
            p, _ = sh.front(sgn * x, z)
            at = Matrix.Translation(p + Vector((0, 0.034, 0)))
            sh.add(lathe("bezel", [(-0.02, 0.043), (0.010, 0.043), (0.013, 0.040), (0.006, 0.036), (-0.012, 0.034)], "chrome", 40, at @ TO_FRONT))
            sh.add(lathe("lens", [(0.018, 0.0), (0.0165, 0.012), (0.0115, 0.022), (0.004, 0.030), (-0.006, 0.0345)], "headlight", 36, at @ TO_FRONT))
        K = dict(plane="front", mirror=m)
        sh.patch("matrix", *between(*HEAD, 0.30, 0.80, 0.715, 0.835), mat="headlight", inset=0.036, nu=10, nv=3, **K)
        for k in range(4):  # ribs of the outer reflector
            u = 0.735 + 0.028 * k
            sh.patch("rib", *between(*HEAD, 0.26, 0.84, u, u + 0.004), mat="trim", inset=0.030, nu=1, nv=3, **K)
        sh.patch("drl", *between(*HEAD, 0.05, 0.17, 0.434, 0.852), mat="drl", inset=0.010, nu=30, nv=1, **K)
        sh.patch("drl", *between(*HEAD, 0.05, 0.80, 0.434, 0.446), mat="drl", inset=0.010, nu=1, nv=8, **K)
        sh.patch("blinker", *between(*HEAD, 0.86, 0.95, 0.50, 0.852), mat="amber", inset=0.014, nu=24, nv=1, **K)
        sh.patch("cover", *HEAD, mat="lamp_glass", offset=0.0006, nu=30, nv=6, **K)


def tail_lamps(sh):
    for m in (False, True):
        K = dict(plane="back", mirror=m)
        sh.patch("led", *between(*TAIL, 0.08, 0.27, 0.428, 0.862), mat="taillight", inset=0.012, nu=30, nv=2, **K)
        sh.patch("led", *between(*TAIL, 0.74, 0.92, 0.47, 0.862), mat="taillight", inset=0.012, nu=30, nv=2, **K)
        sh.patch("led", *between(*TAIL, 0.27, 0.74, 0.838, 0.862), mat="taillight", inset=0.012, nu=2, nv=5, **K)
        sh.patch("stop", *between(*TAIL, 0.38, 0.64, 0.70, 0.822), mat="brake_light", inset=0.024, nu=10, nv=3, **K)
        sh.patch("reverse", *between(*TAIL, 0.38, 0.64, 0.47, 0.575), mat="reverse_light", inset=0.024, nu=10, nv=3, **K)
        sh.patch("blinker", *between(*TAIL, 0.38, 0.64, 0.587, 0.688), mat="amber", inset=0.024, nu=10, nv=3, **K)
        sh.patch("cover", *TAIL, mat="tail_glass", offset=0.0006, nu=30, nv=6, **K)
        sh.patch("reflector", [(0.55, 0.462), (0.78, 0.468)], [(0.55, 0.440), (0.78, 0.444)], mat="reflector", offset=0.004, nu=20, nv=2, **K)
    sh.patch("lightbar", *LIGHTBAR, plane="back", mat="taillight", inset=0.006, nu=40, nv=1)
    sh.strip("stop3", [sh.top(x, 3.470) for x, _ in line((-0.15, 0), (0.15, 0), 12)], 0.014, 0.003, "brake_light")


def window_lines(sh, s0, s1):
    """The exact edges between side glass and paint on the left: (lower, upper) surface points."""
    me = sh.body.data
    names = [m.name for m in me.materials]
    owner = {}
    for p in me.polygons:
        for e in p.edge_keys:
            owner.setdefault(e, []).append(p)
    found = {}
    for (a, b), ps in owner.items():
        if len(ps) != 2:
            continue
        kinds = {names[p.material_index] for p in ps}
        pane = next((p for p in ps if names[p.material_index] in ("glass", "frit")), None)
        if "paint" in kinds and pane is not None and pane.normal.x > 0.6 and pane.center.z > 0.8:
            for v in (a, b):
                co = me.vertices[v].co
                found[round(co.y, 3)] = found.get(round(co.y, 3), []) + [co.z]
    lower, upper = [], []
    for y in sorted(found):
        s = y + sh.L / 2
        if s0 < s < s1 and max(found[y]) - min(found[y]) > 0.01:
            lower.append((s, min(found[y])))
            upper.append((s, max(found[y])))
    return lower, upper


def front_and_rear(sh):
    Y = sh.Y
    # grille with its frame and badge, lower intake, air curtains, sensors
    sh.patch("mesh", *GRILLE, plane="front", mat="grille", inset=0.040, nu=24, nv=6)
    sh.frame(*GRILLE, "front", 0.011, "chrome")
    for z in (0.572, 0.468):
        sh.patch("slat", [(-0.355, z + 0.005), (0.355, z + 0.005)], [(-0.355 + 0.003, z - 0.005), (0.352, z - 0.005)], "front", "chrome", inset=0.028, nu=24, nv=1)
    sh.stick(emblem(0.050), sh.front(0, 0.520), lift=-0.020)
    sh.patch("mesh", *INTAKE, plane="front", mat="grille", inset=0.045, nu=30, nv=3)
    for m in (False, True):
        sh.patch("curtain_edge", [(0.655, 0.505), (0.667, 0.508)], [(0.685, 0.318), (0.697, 0.318)], "front", "chrome", 0.004, nu=2, nv=12, mirror=m)
    sensor = lambda: lathe("sensor", [(0.0, 0.011), (0.002, 0.0105), (0.003, 0.0)], "trim", 18, TO_Z)
    for x, z in ((0.47, 0.447), (0.60, 0.400), (-0.47, 0.447), (-0.60, 0.400)):
        sh.stick(sensor(), sh.front(x, z))
    for x, z in ((0.27, 0.512), (0.66, 0.512), (-0.27, 0.512), (-0.66, 0.512)):
        sh.stick(sensor(), sh.back(x, z))
    # number plates
    y = sh.front(0, 0.34)[0].y
    sh.add(beveled(box("holder", -0.272, 0.272, y - 0.022, y + 0.03, 0.279, 0.401, "trim"), 0.004, 2))
    sh.add(box("plate_f", -0.26, 0.26, y - 0.0235, y - 0.021, 0.285, 0.395, "plate"))
    sh.patch("plate_r", [(-0.26, 0.713), (0.26, 0.713)], [(-0.26, 0.603), (0.26, 0.603)], "back", "plate", inset=0.007, nu=14, nv=3)
    # brand on the boot lid, engine badge
    for i, ch in enumerate(BRAND):
        sh.stick(lettering(ch, ch, 0.062, 0.0022, "chrome"), sh.back(0.19 - 0.095 * i, 0.790), lift=0.001)
    sh.stick(lettering("badge", "2.0 T", 0.040, 0.0018, "chrome"), sh.back(-0.485, 0.690), lift=0.001)
    # rear diffuser with fins and two exhausts
    sh.patch("diffuser", [(-0.66, 0.405), (0.66, 0.405)], [(-0.74, 0.285), (0.74, 0.285)], "back", "trim", 0.004, nu=60, nv=10)
    sh.patch("diffuser_edge", [(-0.66, 0.414), (0.66, 0.414)], [(-0.665, 0.405), (0.665, 0.405)], "back", "chrome", 0.005, nu=60, nv=2)
    for x in (0.10, -0.10, 0.27, -0.27):
        y = sh.back(x, 0.33)[0].y
        sh.add(beveled(box("fin", x - 0.005, x + 0.005, y - 0.05, y + 0.022, 0.268, 0.382, "trim"), 0.002, 2))
    for x in (0.50, -0.50):
        y = sh.back(x, 0.318)[0].y
        sh.add(beveled(box("exhaust", x - 0.080, x + 0.080, y - 0.09, y + 0.020, 0.290, 0.346, "chrome"), 0.014, 4))
        sh.add(beveled(box("exhaust_in", x - 0.071, x + 0.071, y - 0.05, y + 0.0205, 0.298, 0.338, "wheelwell"), 0.010, 3))


def sides_and_roof(sh):
    lower, upper = window_lines(sh, 1.50, 3.405)
    for sgn in (1, -1):
        for edge, w in ((lower, 0.012), (upper, 0.008)):
            sh.strip("window_line", [sh.side(s, z, sgn) for s, z in edge], w, 0.003, "chrome", lift=0.0005)
        for s in HANDLES:
            x = abs(sh.side(s, 0.866)[0].x)
            at = lambda a, b: tuple(sorted((sgn * (x + a), sgn * (x + b))))
            sh.add(beveled(box("handle", *at(0.012, 0.026), sh.Y(s) - 0.115, sh.Y(s) + 0.085, 0.856, 0.877, "chrome"), 0.006, 3))
            for ds in (-0.100, 0.070):
                sh.add(box("post", *at(-0.012, 0.016), sh.Y(s) + ds - 0.010, sh.Y(s) + ds + 0.010, 0.859, 0.874, "trim"))
        # lips around the wheel arches
        r1, zc = sh.spec["wheel_r"] + 0.0655, sh.spec["wheel_r"] + 0.005
        for sc in (sh.spec["front_axle"], sh.spec["front_axle"] + sh.spec["wheelbase"]):
            cols = []
            for i in range(41):
                a = math.radians(-10 + 200 * i / 40)
                row = []
                for r, h in ((r1, -0.006), (r1, 0.007), (r1 + 0.011, 0.007), (r1 + 0.024, 0.0004)):
                    p, n = sh.side(sc + math.cos(a) * r, zc + math.sin(a) * r, sgn)
                    row.append(p + Vector((sgn, 0, 0)) * h)
                cols.append(row)
            lip = loft("lip", cols, "paint", 60, face_up=False)
            if sum((p.normal.x * sgn for p in lip.data.polygons)) < 0:
                lip.data.flip_normals()
            sh.add(lip)
        door_mirror(sh, sgn)
    # wipers, heated rear window, shark fin
    for pts in ([(0.70, 1.518), (0.10, 1.605)], [(0.02, 1.518), (-0.56, 1.605)]):
        sh.strip("wiper", [sh.top(x, s) for x, s in path(pts)], 0.018, 0.012, "trim", lift=0.004)
        sh.strip("wiper_arm", [sh.top(x, s) for x, s in path([(pts[0][0] - 0.02, 1.445), ((pts[0][0] + pts[1][0]) / 2, 1.555)])], 0.012, 0.010, "trim", lift=0.012)
    for i in range(10):
        s = 3.555 + 0.045 * i
        w = 0.47 + 0.07 * i / 9
        sh.strip("heater", [sh.top(x, s) for x, _ in line((-w, 0), (w, 0), 12)], 0.0035, 0.0006, "defroster", lift=0.0008)
    zr = sh.top(0, 3.33)[0].z
    bm = bmesh.new()
    pts = [(3.24, 0.0), (3.40, 0.0), (3.39, 0.042), (3.35, 0.05)]
    sides = [[bm.verts.new((k * (0.017 if z == 0 else 0.007), sh.Y(s), zr + z - 0.012)) for s, z in pts] for k in (1, -1)]
    bm.faces.new(sides[0])
    bm.faces.new(list(reversed(sides[1])))
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((sides[0][i], sides[1][i], sides[1][j], sides[0][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    sh.add(beveled(new_object("fin", bm, ["paint"]), 0.004, 3))


def door_mirror(sh, sgn):
    s, z = 1.72, 1.025
    xa = abs(sh.side(s, 0.97, sgn)[0].x)
    y0 = sh.Y(s)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        out, back, top = v.co.x > 0, v.co.y > 0, v.co.z > 0
        x = xa + (0.275 if out else 0.035)
        y = y0 + (0.072 if back else (-0.045 if out else -0.085))
        h = 0.052 if out else 0.070
        v.co = Vector((sgn * x, y, z + (h if top else -h)))
    crease = bm.edges.layers.float.new("crease_edge")
    for e in bm.edges:
        if all(v.co.y > y0 + 0.05 for v in e.verts):
            e[crease] = 0.75  # keeps the opening around the glass crisp
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    shell = new_object("mirror", bm, ["paint", "trim"])
    sub = shell.modifiers.new("subsurf", "SUBSURF")
    sub.levels = sub.render_levels = 3
    apply_modifiers(shell)
    for p in shell.data.polygons:
        if p.center.z < z - 0.030 or p.normal.y > 0.85:
            p.material_index = 1  # black underneath and around the glass
    sh.add(smooth(shell, 60))
    X = lambda a, b: tuple(sorted((sgn * (xa + a), sgn * (xa + b))))
    # the glass has the outline of the housing's open side, a little smaller
    yb = max(v.co.y for v in shell.data.vertices)
    rim = [shell.data.vertices[v].co.xz for p in shell.data.polygons if p.normal.y > 0.85 for v in p.vertices]
    outline = [rim[i] for i in convex_hull_2d(rim)]
    mid = sum(outline, Vector((0, 0))) / len(outline)
    bm = bmesh.new()
    pane = bm.faces.new([bm.verts.new((q.x, yb + 0.0015, q.y)) for q in (mid + (p - mid) * 0.93 for p in outline)])
    bm.normal_update()
    if pane.normal.y < 0:
        pane.normal_flip()
    sh.add(new_object("glass", bm, ["mirror_l" if sgn > 0 else "mirror_r"]))
    sh.add(beveled(box("stalk", *X(-0.03, 0.09), y0 - 0.035, y0 + 0.035, z - 0.085, z - 0.045, "trim"), 0.010, 3))
    # indicator strip on the front of the housing
    tree_pts = []
    for i in range(9):
        x = sgn * (xa + 0.09 + 0.15 * i / 8)
        ok, loc, nrm, _ = shell.ray_cast(Vector((x, y0 - 1, z + 0.004)), Vector((0, 1, 0)))
        if ok:
            tree_pts.append((loc, nrm))
    if len(tree_pts) > 2:
        sh.strip("blinker", tree_pts, 0.007, 0.002, "amber", lift=0.0)


# ---------------------------------------------------------------- cabin
DRV = 0.37  # the driver sits on the left
GAUGES = (DRV - 0.165, DRV + 0.165, 0.905, 1.018)  # x0, x1, z0, z1: the game projects its textures here
SCREEN = (-0.135, 0.135, 0.915, 1.055)


def cabin(sh):
    Y = sh.Y

    def rounded(name, x0, x1, s0, s1, z0, z1, mat, bevel=0.03, tilt=0.0, pivot=None):
        ob = beveled(box(name, x0, x1, Y(s0), Y(s1), z0, z1, mat), bevel, 3, 60)
        if tilt:
            piv = Vector((0, Y(pivot[0]), pivot[1]))
            ob.data.transform(Matrix.Translation(piv) @ Matrix.Rotation(math.radians(tilt), 4, "X") @ Matrix.Translation(-piv))
        return sh.add(ob)

    def panel(name, x0, x1, s_top, s_bot, z0, z1, mat):
        bm = bmesh.new()
        q = [(x0, s_bot, z0), (x1, s_bot, z0), (x1, s_top, z1), (x0, s_top, z1)]
        f = bm.faces.new([bm.verts.new((x, Y(s), z)) for (x, s, z) in q])
        bm.normal_update()
        if f.normal.y < 0:
            f.normal_flip()
        return sh.add(new_object(name, bm, [mat]))

    # dashboard: its front edge follows the bottom of the windscreen
    dash = [(1.64, 0.985), (1.82, 0.968), (1.99, 0.948), (2.065, 0.925), (2.09, 0.890), (2.085, 0.83), (2.045, 0.795), (2.05, 0.70), (2.02, 0.58), (1.90, 0.50)]
    cols = []
    for i in range(33):
        x = -0.81 + 1.62 * i / 32
        z = sh.top(x, 1.485)[0].z - 0.012
        cols.append([(x, Y(1.485), z)] + [(x, Y(s), min(zz, z)) for (s, zz) in dash])
    sh.add(loft("dash", cols, "interior"))
    rounded("firewall", -0.82, 0.82, 1.62, 1.68, 0.25, 0.93, "interior", 0.01)
    rounded("dash_strip", -0.80, 0.80, 2.070, 2.092, 0.838, 0.850, "rim", 0.004)
    for x in (0.70, 0.19, -0.19, -0.70):
        rounded("vent_frame", x - 0.085, x + 0.085, 2.060, 2.094, 0.856, 0.906, "rim", 0.010)
        rounded("vent", x - 0.078, x + 0.078, 2.070, 2.096, 0.862, 0.900, "wheelwell", 0.006)
        for k in range(4):
            rounded("slat", x - 0.076, x + 0.076, 2.085, 2.0985, 0.8655 + k * 0.0095, 0.8685 + k * 0.0095, "trim", 0.001)
        rounded("tab", x - 0.006, x + 0.006, 2.09, 2.102, 0.872, 0.890, "rim", 0.002)
    # switches and two knobs under the screen
    for k in range(6):
        rounded("switch", -0.105 + k * 0.036, -0.077 + k * 0.036, 2.080, 2.094, 0.806, 0.826, "trim", 0.003)
    for x in (0.115, -0.150):
        knob = lathe("knob", [(0.0, 0.021), (0.016, 0.0195), (0.018, 0.017), (0.018, 0.0)], "rim", 28, Matrix.Rotation(math.radians(90), 4, "Z"))
        knob.data.transform(Matrix.Translation((x + 0.018, Y(2.076), 0.768)))
        sh.add(knob)
    panel("glovebox_line", -0.74, -0.24, 2.0535, 2.0535, 0.742, 0.745, "wheelwell")
    # instrument binnacle
    hood = []
    for i in range(25):
        a = math.pi * i / 24
        x = DRV + math.cos(a) * 0.208
        z = 0.925 + math.sin(a) ** 0.4 * 0.118
        hood.append([(x, Y(s), z + dz) for s, dz in ((1.95, -0.03), (2.05, 0), (2.145, 0.004), (2.150, -0.004), (2.10, -0.014))])
    sh.add(loft("binnacle", hood, "interior"))
    panel("gauges", GAUGES[0], GAUGES[1], 2.078, 2.098, GAUGES[2], GAUGES[3], "gauges")
    rounded("screen_back", SCREEN[0] - 0.008, SCREEN[1] + 0.008, 2.040, 2.0685, SCREEN[2] - 0.008, SCREEN[3] + 0.008, "trim", 0.006)
    panel("screen", SCREEN[0], SCREEN[1], 2.0700, 2.0700, SCREEN[2], SCREEN[3], "screen")
    # floor, pedals, centre console with gear selector and cup holders
    rounded("floor", -0.87, 0.87, 1.60, 3.30, 0.24, 0.30, "interior", 0.01)
    rounded("floor_rear", -0.64, 0.64, 3.28, 3.90, 0.24, 0.30, "interior", 0.01)
    for x, w in ((0.46, 0.035), (0.30, 0.025)):
        rounded("pedal", x - w, x + w, 1.83, 1.845, 0.40, 0.50, "rim", 0.006, tilt=-28, pivot=(1.84, 0.45))
    rounded("console", -0.125, 0.125, 2.02, 2.70, 0.30, 0.610, "interior", 0.03)
    rounded("console_top", -0.100, 0.100, 2.10, 2.66, 0.600, 0.6165, "trim", 0.006)
    rounded("armrest_box", -0.115, 0.115, 2.70, 3.06, 0.30, 0.665, "seat", 0.03)
    rounded("gate", -0.040, 0.050, 2.22, 2.36, 0.612, 0.6205, "rim", 0.004)
    rounded("lever", -0.010, 0.020, 2.275, 2.305, 0.615, 0.690, "chrome", 0.006)
    rounded("lever_knob", -0.023, 0.033, 2.262, 2.322, 0.680, 0.742, "seat", 0.018)
    for s in (2.46, 2.56):
        cup = lathe("cup", [(0.0, 0.0), (0.0005, 0.036)], "wheelwell", 28, TO_Z)
        cup.data.transform(Matrix.Translation((0.0, Y(s), 0.617)))
        ring = lathe("cup_ring", [(0.0, 0.036), (0.004, 0.037), (0.004, 0.041), (0.0, 0.042)], "rim", 28, TO_Z)
        ring.data.transform(Matrix.Translation((0.0, Y(s), 0.617)))
        sh.add(cup)
        sh.add(ring)
    # seats with side bolsters, belts and head restraints
    for x in (DRV, -DRV):
        rounded("seat_base", x - 0.18, x + 0.18, 2.62, 3.12, 0.37, 0.505, "seat_insert", 0.04)
        rounded("seat_back", x - 0.16, x + 0.16, 3.03, 3.14, 0.50, 1.10, "seat_insert", 0.04, tilt=-14, pivot=(3.1, 0.5))
        for k in (1, -1):
            a, b = sorted((x + k * 0.165, x + k * 0.255))
            rounded("bolster", a, b, 2.60, 3.12, 0.36, 0.545, "seat", 0.035)
            a, b = sorted((x + k * 0.145, x + k * 0.245))
            rounded("bolster", a, b, 2.985, 3.14, 0.50, 0.98, "seat", 0.040, tilt=-14, pivot=(3.1, 0.5))
            rounded("post", x + k * 0.055 - 0.006, x + k * 0.055 + 0.006, 3.20, 3.212, 1.06, 1.16, "chrome", 0.003, tilt=-14, pivot=(3.1, 0.5))
        rounded("headrest", x - 0.13, x + 0.13, 3.150, 3.235, 1.125, 1.275, "seat", 0.04, tilt=-14, pivot=(3.1, 0.5))
        rounded("buckle", x - math.copysign(0.272, x) - 0.012, x - math.copysign(0.272, x) + 0.012, 3.00, 3.03, 0.48, 0.56, "caliper", 0.004)
    rounded("rear_base", -0.645, 0.645, 3.40, 3.86, 0.38, 0.52, "seat_insert", 0.06)
    rounded("rear_back", -0.645, 0.645, 3.80, 3.92, 0.50, 1.02, "seat_insert", 0.05, tilt=-22, pivot=(3.9, 0.5))
    for x in (0.40, 0, -0.40):
        rounded("rear_headrest", x - 0.11, x + 0.11, 3.975, 4.030, 0.985, 1.085, "seat", 0.03, tilt=-22, pivot=(4.0, 1.0))
    rounded("parcel_shelf", -0.75, 0.75, 3.92, 4.20, 0.955, 0.985, "interior", 0.01)
    # doors from the inside; their top closes the gap up to the window
    lower, _ = window_lines(sh, 1.50, 3.405)
    sills = [(s, interp(lower, (s - lower[0][0]) / (lower[-1][0] - lower[0][0]))[1]) for s in [1.56 + 0.10 * i for i in range(19)]]
    for sgn in (1, -1):
        cols = []
        for s, z in sills:
            x = abs(sh.side(s, z - 0.006)[0].x)
            cols.append([(sgn * a, Y(s), b) for a, b in ((0.808, 0.880), (0.812, 0.905), (x - 0.030, z - 0.001), (x - 0.004, z - 0.006))])
        sh.add(loft("door_top", cols, "interior"))
        X = lambda a, b: tuple(sorted((sgn * a, sgn * b)))
        rounded("door_card", *X(0.805, 0.855), 1.56, 3.30, 0.27, 0.905, "interior", 0.02)
        rounded("door_insert", *X(0.792, 0.81), 1.75, 2.78, 0.68, 0.80, "seat", 0.012)
        rounded("armrest", *X(0.725, 0.82), 2.30, 2.86, 0.615, 0.665, "seat", 0.018)
        rounded("inner_handle", *X(0.776, 0.796), 2.16, 2.28, 0.745, 0.765, "chrome", 0.005)
        for k in range(2 if sgn < 0 else 4):
            rounded("window_switch", *X(0.748 + 0.0 * k, 0.772), 2.36 + 0.034 * k, 2.386 + 0.034 * k, 0.660, 0.671, "trim", 0.003)
        spk = lathe("speaker", [(0.0, 0.0), (0.004, 0.066), (0.006, 0.070), (0.0, 0.075)], "trim", 32)
        spk.data.transform(Matrix.Translation((sgn * 0.806, Y(1.98), 0.42)) @ (Matrix.Rotation(math.pi, 4, "Z") if sgn > 0 else Matrix()))
        sh.add(spk)
    # headliner under the glass roof; the painted roof rails have their own lining in the game
    cols = []
    for i in range(17):
        x = -0.56 + 1.12 * i / 16
        cols.append([(x, Y(s), sh.top(x, s)[0].z - 0.012) for s in (2.235, 2.32, 2.5, 2.75, 3.0, 3.25, 3.41)])
    ceiling = loft("headliner", cols, "headliner")
    ceiling.data.flip_normals()
    sh.add(ceiling)
    # rear-view mirror, sun visors, roof console
    rounded("mirror_shell", -0.125, 0.125, 2.035, 2.062, 1.262, 1.328, "trim", 0.012)
    panel("mirror_face", -0.117, 0.117, 2.0630, 2.0630, 1.269, 1.321, "mirror_c")
    rounded("mirror_stem", -0.014, 0.014, 2.00, 2.04, 1.300, sh.top(0, 2.00)[0].z - 0.004, "trim", 0.004)
    zc = sh.top(0, 2.19)[0].z
    rounded("roof_console", -0.10, 0.10, 2.17, 2.31, zc - 0.045, zc - 0.012, "interior", 0.012)
    for x in (DRV, -DRV):
        zv = min(sh.top(x + dx, 2.27)[0].z for dx in (-0.17, 0.17))  # its lowest corner decides
        rounded("visor", x - 0.17, x + 0.17, 2.27, 2.405, zv - 0.036, zv - 0.020, "headliner", 0.008)


def steering_wheel(sh):
    col_n = Vector((0, math.sin(math.radians(62)), math.cos(math.radians(62))))
    at = Vector((DRV, sh.Y(2.34), 0.925))
    column = cylinder_x("column", 0, 0, 0, 0.042, -0.30, -0.02, "trim", 28)
    column.data.transform(Matrix.Translation(at) @ Vector((1, 0, 0)).rotation_difference(col_n).to_matrix().to_4x4())
    sh.add(smooth(column, 50))
    for sgn in (1, -1):
        st = beveled(box("stalk", *sorted((sgn * 0.03, sgn * 0.165)), -0.008, 0.008, -0.006, 0.006, "trim"), 0.003, 2)
        st.data.transform(Matrix.Translation(at - col_n * 0.075) @ Matrix.Rotation(math.radians(-6 * sgn), 4, "Y"))
        sh.add(st)

    # modelled flat, facing +Z; local -Y is twelve o'clock once the wheel is tilted
    rim = lathe("rim", [(0.0165 * math.sin(a), 0.180 + 0.0165 * math.cos(a)) for a in (2 * math.pi * i / 16 for i in range(17))], "seat", 72, TO_Z, angle=80)
    parts = [rim]
    for ang, w in ((90, 0.022), (-90, 0.022), (0, 0.018)):
        rot = Matrix.Rotation(math.radians(ang), 4, "Z")
        sp = beveled(box("spoke", -w, w, 0.03, 0.176, -0.010, 0.004, "interior"), 0.005)
        ins = beveled(box("insert", -w * 0.92, -w * 0.62, 0.060, 0.165, 0.000, 0.0060, "rim"), 0.0015, 2)
        ins2 = beveled(box("insert", w * 0.62, w * 0.92, 0.060, 0.165, 0.000, 0.0060, "rim"), 0.0015, 2)
        parts += [sp, ins, ins2]
        for o in (sp, ins, ins2):
            o.data.transform(rot)
        if abs(ang) == 90:
            for k in range(3):  # switches on the spokes
                b = beveled(box("switch", -0.010, 0.010, 0.078 + 0.024 * k, 0.096 + 0.024 * k, 0.002, 0.0075, "trim"), 0.003, 2)
                b.data.transform(rot)
                parts.append(b)
    parts.append(beveled(box("pad", -0.066, 0.066, -0.052, 0.060, -0.030, 0.016, "interior"), 0.022, 4))
    e = emblem(0.021)
    e.data.transform(Matrix.Translation((0, 0.004, 0.0155)) @ Matrix.Rotation(math.pi, 4, "Z"))
    parts.append(e)
    parts.append(beveled(box("mark", -0.011, 0.011, -0.1978, -0.1625, -0.0172, 0.0172, "caliper"), 0.006, 2))
    sw = join(parts, "steering_wheel")
    sw.rotation_euler = (math.radians(-62), 0, 0)
    sw.location = at
    bpy.context.view_layer.update()  # matrix_world is stale until the scene is evaluated
    axis = sw.matrix_world.to_3x3() @ Vector((0, 0, 1))
    sw["axis"] = [axis.x, axis.z, -axis.y]  # in three.js axes


# ---------------------------------------------------------------- wheel, axle along X, outer face +X
def wheel(R):
    W = 0.113
    k = R / 0.335
    side = [(0.1045, 0.322), (0.110, 0.313), (W, 0.299), (W - 0.0015, 0.288), (W, 0.276), (0.109, 0.254), (0.098, 0.240)]
    side = [(x, r * k) for x, r in side]
    parts = [
        lathe("sidewall", side, "tire", 72),
        lathe("sidewall", [(-x, r) for x, r in side], "tire", 72),
    ]
    tread = [(-0.1045, 0.322), (-0.098, 0.3300), (-0.088, 0.3340)]
    for c in (-0.052, 0.0, 0.052):  # three grooves around
        tread += [(c - 0.0055, 0.335), (c - 0.0045, 0.3275), (c + 0.0045, 0.3275), (c + 0.0055, 0.335)]
    tread += [(0.088, 0.3340), (0.098, 0.3300), (0.1045, 0.322)]
    parts.append(lathe("tread", [(x, r * k) for x, r in tread], "tread", 72, angle=30))
    parts.append(lathe("barrel", [(0.092, 0.238), (0.080, 0.226), (-0.085, 0.222), (-0.095, 0.238)], "rim_dark", 64))
    parts.append(lathe("lip", [(0.078, 0.217), (0.094, 0.221), (0.1005, 0.229), (0.1005, 0.237), (0.095, 0.242)], "rim", 72))
    parts.append(lathe("disc", [(-0.016, 0.075), (-0.016, 0.168), (-0.004, 0.168), (-0.004, 0.090), (0.030, 0.086), (0.034, 0.070), (0.034, 0.0)], "brake_disc", 56))
    parts.append(lathe("hub", [(0.050, 0.064), (0.074, 0.062), (0.079, 0.052), (0.079, 0.036), (0.084, 0.034), (0.086, 0.028), (0.086, 0.0)], "rim_dark", 40))
    for i in range(5):
        a = i * 2 * math.pi / 5
        for off in (-0.135, 0.135):
            parts.append(spoke(a + off, off))
        nut = lathe("nut", [(0.070, 0.0105), (0.086, 0.0095), (0.088, 0.007), (0.088, 0.0)], "chrome", 12)
        nut.data.transform(Matrix.Translation((0, math.sin(a + 0.63) * 0.048, math.cos(a + 0.63) * 0.048)))
        parts.append(nut)
    cap = emblem(0.024)
    cap.data.transform(Matrix.Translation((0.085, 0, 0)) @ Matrix.Rotation(math.radians(90), 4, "Y"))
    parts.append(cap)
    parts.append(lathe("valve", [(0.0, 0.004), (0.022, 0.003), (0.022, 0.0)], "trim", 8, Matrix.Translation((0.094, math.sin(0.3) * 0.209, math.cos(0.3) * 0.209))))
    ob = join(parts, "wheel")
    ob["radius"] = R
    return ob


def spoke(angle, lean):
    """One arm of the rim: bright machined face, dark sides, dished towards the hub."""
    bm = bmesh.new()
    rows = []
    for r, w, front, back in ((0.040, 0.0150, 0.072, 0.040), (0.095, 0.0115, 0.079, 0.045), (0.160, 0.0100, 0.087, 0.053), (0.208, 0.0110, 0.0925, 0.058), (0.224, 0.0155, 0.0930, 0.058)):
        rows.append([bm.verts.new((x, y, r)) for x, y in ((back, -w * 0.8), (front - 0.006, -w), (front, -w + 0.0028), (front, w - 0.0028), (front - 0.006, w), (back, w * 0.8))])
    for a, b in zip(rows, rows[1:]):
        for i in range(6):
            f = bm.faces.new((a[i], a[(i + 1) % 6], b[(i + 1) % 6], b[i]))
            f.material_index = 0 if i == 2 else 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = new_object("spoke", bm, ["rim", "rim_dark"])
    ob.data.transform(Matrix.Rotation(angle, 4, "X"))
    return smooth(ob, 35)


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


# ================================================================ cars standing in the car park
def parked(name, spec, near):
    sh = Shell(spec, 2 if near else 1)
    st = spec["stations"]
    R, zb = spec["wheel_r"], spec["cladding"]
    axles = (spec["front_axle"], spec["front_axle"] + spec["wheelbase"])
    at = lambda tag: next(x for x in st if x[7] == tag)
    ws, bp = at("windshield"), at("b_pillar")
    window_end = max(st[i + 1][0] for i in range(len(st) - 1) if st[i][7] in ("rear_window_side", "quarter"))
    handles = []
    sh.wheel_arches(72 if near else 18)
    if near:
        lower, upper = window_lines(sh, ws[0] + 0.03, window_end - 0.01)
        W = 0.006
        s_a, s_b = axles[0] + 0.56, bp[0] + 0.045
        s_c = next(x for x in st if x[7] in ("c_pillar", "rear_glass") and x[0] > bp[0])[0] + 0.05
        arch = lambda s, ax: R + 0.005 + math.sqrt(max(0, (R + 0.068) ** 2 - (s - ax) ** 2))
        z0 = zb + 0.03
        for sgn in (1, -1):
            line3 = [[(s_a, ws[2] - 0.03), (s_a, z0), (s_c - 0.10, z0)], [(s_b, bp[2] - 0.012), (s_b, z0 + 0.008)], [(s_c, bp[2] + 0.005), (s_c, arch(s_c, axles[1]) + 0.012)]]
            for pts in line3:
                sh.groove([sh.side(s, z, sgn) for s, z in path(pts, 0.12)], width=W)
            z = zb + 0.30
            sh.groove([sh.side(s, z, sgn) for s, _ in path([(axles[0] - math.sqrt((R + 0.065) ** 2 - (z - R) ** 2) - 0.012, 0), (0.17, 0)], 0.09)], width=W)
        bonnet_line(sh, 0.12, W)
        zr = spec["plate_r"][0] - 0.055
        rear_bumper_line(sh, zr, 0.12, W)
        x1 = (spec["tail"][0][0][0] + spec["tail"][0][1][0]) / 2
        top = spec["tail"][0][1][1] + 0.02
        for sgn in (1, -1):  # sides of the boot lid or tailgate, through the lamps
            sh.groove([sh.back(sgn * x1, z) for z, _ in path([(zr + 0.01, 0), (top, 0)], 0.06)], width=W)
        handles = [s_b - 0.21, s_c - 0.21]
    smooth(sh.body, 40)
    nu, nv = (16, 4) if near else (6, 2)
    lift = 0.0 if near else 0.012  # the light model has flatter facets
    P = lambda n, area, plane, mat, off, m=False: sh.patch(n, *area, plane=plane, mat=mat, offset=off + lift, nu=nu, nv=nv, mirror=m)
    head, tail = spec["head"], spec["tail"]
    h0, h1, t0, t1 = head[0][0][0], head[0][1][0], tail[0][0][0], tail[0][1][0]
    for m in (False, True):
        P("head", head, "front", "trim", 0.006, m)
        P("tail", tail, "back", "taillight", 0.007, m)
        if near:
            w = (h1 - h0 - 0.09) / 3
            for i in range(3):  # three light modules
                P("lens", between(*head, 0.28, 0.80, h0 + 0.045 + i * w, h0 + 0.032 + (i + 1) * w), "front", "headlight", 0.010, m)
            P("drl", between(*head, 0.05, 0.17, h0 + 0.02, h1 - 0.01), "front", "drl", 0.0105, m)
            P("tail_dark", between(*tail, 0.34, 0.68, t0 + 0.02, t1 - 0.05), "back", "trim", 0.010, m)
            P("reverse", between(*tail, 0.40, 0.62, t0 + 0.03, t0 + 0.13), "back", "reverse_light", 0.013, m)
            P("stop", between(*tail, 0.40, 0.62, t0 + 0.15, t1 - 0.07), "back", "taillight", 0.013, m)
            P("curtain", ([(0.655, zb + 0.22), (0.755, zb + 0.235)], [(0.685, zb + 0.07), (0.745, zb + 0.07)]), "front", "trim", 0.005, m)
            P("reflector", ([(0.54, zr - 0.07), (0.74, zr - 0.065)], [(0.54, zr - 0.09), (0.74, zr - 0.085)]), "back", "taillight", 0.006, m)
        else:
            P("lens", between(*head, 0.24, 0.80, h0 + 0.05, h1 - 0.03), "front", "headlight", 0.010, m)
    P("grille", spec["grille"], "front", "grille", 0.005)
    P("intake", spec["intake"], "front", "trim", 0.005)
    if near:
        sh.frame(*spec["grille"], "front", 0.010, "chrome", offset=0.007, nu=12)
        g0, g1 = spec["grille"]
        for f in ((0.33, 0.66) if g0[0][1] - g1[0][1] > 0.15 else ()):
            P("slat", between(g0, g1, f - 0.025, f + 0.025), "front", "chrome", 0.009)
        zg = (g0[0][1] + g1[0][1]) / 2
        sh.stick(emblem(0.045), sh.front(0, zg), lift=0.008)
        sh.stick(emblem(0.038), sh.back(0, spec["plate_r"][1] + 0.075), lift=0.002)
        P("bumper", ([(-0.55, zb + 0.13), (0.55, zb + 0.13)], [(-0.62, zb + 0.02), (0.62, zb + 0.02)]), "back", "trim", 0.006)
        for sgn in (1, -1):
            for edge, w in ((lower, 0.016), (upper, 0.012)):
                sh.strip("window_line", [sh.side(s, z, sgn) for s, z in edge], w, 0.003, "trim" if spec.get("black_arches") else "chrome", lift=0.0005)
            for s in handles:
                z = bp[2] - 0.095
                x = abs(sh.side(s, z)[0].x)
                sh.add(beveled(box("handle", *sorted((sgn * (x - 0.004), sgn * (x + 0.020))), sh.Y(s) - 0.095, sh.Y(s) + 0.085, z - 0.011, z + 0.011, "paint"), 0.007, 2))
        for pts in ([(0.62, ws[0] + 0.055), (0.08, ws[0] + 0.13)], [(0.02, ws[0] + 0.055), (-0.50, ws[0] + 0.13)]):
            sh.strip("wiper", [sh.top(x, s) for x, s in path(pts, 0.1)], 0.018, 0.012, "trim", lift=0.004)
    for key, plane in (("plate_f", "front"), ("plate_r", "back")):
        z0, z1 = spec[key]
        sh.patch(key, [(-0.26, z1), (0.26, z1)], [(-0.26, z0), (0.26, z0)], plane, "plate", 0.012 + lift, nu=6, nv=1)
    # door mirrors
    s, z = ws[0] + 0.27, ws[2] + 0.115
    for sgn in (1, -1):
        xa = abs(sh.side(s, z - 0.05, sgn)[0].x)
        X = lambda a, b: tuple(sorted((sgn * (xa + a), sgn * (xa + b))))
        b = box("mirror", *X(0.0, 0.22), sh.Y(s) - 0.06, sh.Y(s) + 0.06, z - 0.06, z + 0.06, "paint")
        sh.add(beveled(b, 0.035, 3 if near else 1))
        if near:
            sh.add(box("mirror_glass", *X(0.045, 0.200), sh.Y(s) + 0.058, sh.Y(s) + 0.0625, z - 0.042, z + 0.042, "mirror_c"))
    seg = 28 if near else 16
    if spec.get("black_arches") and near:
        for sgn in (1, -1):
            for sc in axles:
                cols = []
                for i in range(19):
                    a = math.radians(-6 + 192 * i / 18)
                    cols.append([sh.side(sc + math.cos(a) * r, R + 0.005 + math.sin(a) * r, sgn)[0] + Vector((sgn * h, 0, 0)) for r, h in ((R + 0.066, -0.004), (R + 0.066, 0.012), (R + 0.110, 0.010), (R + 0.115, 0.0))])
                lip = loft("arch_trim", cols, "underbody", 60, face_up=False)
                if sum(p.normal.x * sgn for p in lip.data.polygons) < 0:
                    lip.data.flip_normals()
                sh.add(lip)
    for sc in axles:
        for sgn in (1, -1):
            ws_ = []
            k = R / 0.335
            prof = [(-0.105, 0.240), (-0.112, 0.300), (-0.095, 0.332), (0.095, 0.332), (0.112, 0.300), (0.100, 0.240)] if near else [(-0.10, 0.25), (-0.10, 0.33), (0.10, 0.33), (0.10, 0.24)]
            ws_.append(lathe("tire", [(x, r * k) for x, r in prof], "tire", seg))
            ws_.append(lathe("lip", [(0.090, 0.222 * k), (0.101, 0.232 * k), (0.098, 0.243 * k)], "rim", seg))
            ws_.append(lathe("back", [(0.040, 0.235 * k), (0.045, 0.0)], "wheelwell", seg))
            for i in range(5):
                sp = box("spoke", 0.055, 0.086, -0.024, 0.024, 0.0, 0.230 * k, "rim")
                sp.data.transform(Matrix.Rotation(i * 2 * math.pi / 5, 4, "X"))
                ws_.append(sp)
            w = join(ws_, "w")
            if sgn < 0:
                w.data.transform(Matrix.Rotation(math.pi, 4, "Z"))
            w.data.transform(Matrix.Translation((sgn * spec["track"], sh.Y(sc), R)))
            sh.add(w)
    ob = join([sh.body] + sh.parts, name)
    if near:
        for key in ("length", "wheel_r"):
            ob[key] = spec[key]
        ob["plate_f"] = list(spec["plate_f"])
        ob["plate_r"] = list(spec["plate_r"])
        ob["height"] = max(st[3] + st[6] for st in spec["stations"])
        ob["half_width"] = max(st[4] for st in spec["stations"])
    return ob


def parked_low(name, spec):
    """About a thousand triangles: casts the shadows of all parked cars and stands in for distant ones."""
    sh = Shell(spec, 0)
    sh.wheel_arches(10)
    # slightly smaller than the finer models, so that its shadow never falls on their surface
    me = sh.body.data
    inner = [v.co - v.normal * 0.02 for v in me.vertices]
    for v, co in zip(me.vertices, inner):
        v.co = co
    smooth(sh.body, 40)
    for m in (False, True):
        sh.patch("head", *spec["head"], plane="front", mat="headlight", offset=0.02, nu=5, nv=1, mirror=m)
        sh.patch("tail", *spec["tail"], plane="back", mat="taillight", offset=0.02, nu=5, nv=1, mirror=m)
    sh.patch("grille", *spec["grille"], plane="front", mat="grille", offset=0.012, nu=2, nv=1)
    R = spec["wheel_r"]
    k = R / 0.335
    for sc in (spec["front_axle"], spec["front_axle"] + spec["wheelbase"]):
        for sgn in (1, -1):
            w = join([
                lathe("tire", [(-0.09, 0.0), (-0.09, 0.325 * k), (0.09, 0.325 * k), (0.09, 0.225 * k)], "tire", 10),
                lathe("rim", [(0.085, 0.225 * k), (0.06, 0.0)], "rim", 10),
            ], "w")
            if sgn < 0:
                w.data.transform(Matrix.Rotation(math.pi, 4, "Z"))
            w.data.transform(Matrix.Translation((sgn * spec["track"], sh.Y(sc), R)))
            sh.add(w)
    return join([sh.body] + sh.parts, name)


# ================================================================ run
def export(filename):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, filename), export_format="GLB", export_apply=True, export_extras=True, export_yup=True, use_selection=False)
    for o in bpy.data.objects:
        if o.type == "MESH":
            print("EXPORTED", filename, o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), "triangles")


if ONLY in (None, "sedan"):
    reset_scene()
    sh = Shell(SEDAN, 3)
    sh.wheel_arches()
    cut_lines(sh)
    cut_recesses(sh)
    head_lamps(sh)
    tail_lamps(sh)
    front_and_rear(sh)
    sides_and_roof(sh)
    smooth(sh.body, 40)
    cabin(sh)
    steering_wheel(sh)
    body = join([sh.body] + sh.parts, "body")
    body["wheelbase"] = SEDAN["wheelbase"]
    body["front_axle"] = SEDAN["front_axle"]
    body["length"] = SEDAN["length"]
    body["track_half"] = SEDAN["track"]
    body["wheel_radius"] = SEDAN["wheel_r"]
    body["gauges"] = list(GAUGES)
    body["screen"] = list(SCREEN)
    body["plate_f"] = [0.285, 0.395]
    body["plate_r"] = [0.603, 0.713]
    wheel(SEDAN["wheel_r"])
    caliper()
    export("sedan.glb")

if ONLY in (None, "parked"):
    reset_scene()
    for name, spec in (("hatch", HATCH), ("suv", SUV), ("sedan2", SEDAN2)):
        parked(name, spec, True)
        parked(name + "_far", spec, False)
        parked_low(name + "_low", spec)
    export("parked.glb")
