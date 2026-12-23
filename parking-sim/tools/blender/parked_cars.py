"""Lighter cars that stand in the car park, each in three levels of detail."""
import math
from mathutils import Vector, Matrix
from carlib import Shell, beveled, box, join, lathe, line, loft, path, smooth  # noqa: F401
from car_specs import HATCH, SEDAN2, SUV
from player_car import between, bonnet_line, emblem, rear_bumper_line, window_lines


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


def build():
    for name, spec in (("hatch", HATCH), ("suv", SUV), ("sedan2", SEDAN2)):
        parked(name, spec, True)
        parked(name + "_far", spec, False)
        parked_low(name + "_low", spec)
