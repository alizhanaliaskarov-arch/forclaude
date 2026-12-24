"""The detailed cars the player drives: bodywork, lamps, cabin. The numbers live in car_specs.py."""
import bpy
import bmesh
import math
from mathutils import Vector, Matrix
from mathutils.geometry import convex_hull_2d
from carlib import (
    UP, Shell, activate, apply_modifiers, beveled, box, cylinder_x, interp, join, lathe, lettering,
    line, loft, new_object, path, smooth,
)

import panels
from panels import door_marks, tag

BRAND = "KORVA"
TO_FRONT = Matrix.Rotation(math.radians(-90), 4, "Z")  # turns lathe's X axis towards the front (-Y)
TO_Z = Matrix.Rotation(math.radians(-90), 4, "Y")  # ... and towards +Z, for parts placed with stick()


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


def emblem(radius, style="chevron"):
    """A round badge facing +Z: dark disc, bright ring and a chevron, or three waves for the other brand."""
    r = radius
    disc = lathe("disc", [(0.0, r * 0.9), (0.003, r * 0.9), (0.004, 0.0)], "trim", 36, TO_Z)
    ring = lathe("ring", [(-0.004, r), (0.006, r), (0.008, r * 0.94), (0.006, r * 0.86), (-0.004, r * 0.86)], "chrome", 48, TO_Z)
    arms = []
    if style == "waves":
        for k in (-1, 0, 1):
            w = r * (0.62 if k == 0 else 0.46)
            rows = []
            for i in range(25):
                x = -w + 2 * w * i / 24
                y = k * r * 0.36 + math.sin(math.pi * 2 * x / (r * 0.92)) * r * 0.13
                rows.append([(x, y - r * 0.075, 0.001), (x, y + r * 0.075, 0.001), (x, y + r * 0.055, 0.0075), (x, y - r * 0.055, 0.0075)])
            arms.append(slab("wave", rows, "chrome", 0.0004))
        return join([disc, ring] + arms, "emblem")
    for sgn in (1, -1):
        a = box("arm", -r * 0.10, r * 0.10, -r * 0.62, r * 0.42, 0.001, 0.008, "chrome")
        a.data.transform(Matrix.Translation((sgn * r * 0.30, 0, 0)) @ Matrix.Rotation(sgn * math.radians(28), 4, "Z"))
        arms.append(beveled(a, 0.0015, 2))
    return join([disc, ring] + arms, "emblem")


def mirrored(h):
    """The same surface point on the other side of the car."""
    return Vector((-h[0].x, h[0].y, h[0].z)), Vector((-h[1].x, h[1].y, h[1].z))


def bonnet_line(sh, step=0.05, width=0.006):
    half = panels.bonnet_half(sh, step)
    sh.groove([sh.top(x, s) for x, s in half[:-1] + [(-x, s) for x, s in reversed(half[1:])]], closed=True, width=width)


def rear_bumper_line(sh, z, step=0.05, width=0.006):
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
    """Shut lines of the doors, bonnet, boot lid or tailgate, bumpers and fuel flap."""
    sp = sh.spec
    for sgn in (1, -1):
        for pts in sp["side_lines"]:
            sh.groove([sh.side(s, z, sgn) for s, z in path(pts)])
    bonnet_line(sh)
    rear_bumper_line(sh, sp["rear_line"])
    sh.groove(panels.lid_groove(sh))
    # fuel flap on the right rear wing
    fs, fz = sp["flap"]
    ring = [(fs + 0.062 * math.cos(a), fz + 0.062 * math.sin(a)) for a in (2 * math.pi * i / 28 for i in range(28))]
    sh.groove([sh.side(s, z, -1) for s, z in ring], closed=True, width=0.0045)


def station(sh, tag):
    return next(x for x in sh.spec["stations"] if x[7] == tag)


def plate_area(sp):
    z0, z1 = sp["plate_r"]
    return [(-0.285, z1 + 0.006), (0.285, z1 + 0.006)], [(-0.275, z0 - 0.007), (0.275, z0 - 0.007)]


def cut_recesses(sh):
    sp = sh.spec
    for m in (False, True):
        if sp.get("round_head"):
            x, z, r = sp["round_head"]
            sh.round_recess(-x if m else x, z, r, 0.055)
        else:
            sh.recess(*sp["head"], "front", 0.055, nu=30, mirror=m)
        if sp.get("fogs"):
            x, z, r = sp["fogs"]
            sh.round_recess(-x if m else x, z, r, 0.045)
        if sp["curtain"]:
            sh.recess(*sp["curtain"], "front", 0.05, nu=8, nv=10, mirror=m)
        sh.recess(*sp["tail"], "back", 0.038, nu=30, mirror=m)
        for s in sp["handles"]:
            n = 14
            oval = lambda k: [(s - 0.10 + 0.17 * i / n, sp["handle_z"] + k * 0.026 * max(0.25, math.sqrt(max(0, 1 - (2 * i / n - 1) ** 2)))) for i in range(n + 1)]
            sh.recess(oval(1), oval(-1), "side", 0.014, "paint", nu=n, nv=2, mirror=m)
        if sp.get("side_intake"):
            sh.recess(*sp["side_intake"], "side", 0.055, nu=12, nv=12, mirror=m)
    sh.recess(*sp["grille"], "front", 0.045, nu=24)
    if sp["intake"]:
        sh.recess(*sp["intake"], "front", 0.05, nu=30, nv=4)
    if sp["lightbar"]:
        sh.recess(*sp["lightbar"], "back", 0.010, nu=24, nv=2)
    sh.recess(*plate_area(sp), "back", 0.012, "paint", nu=14, nv=3)


def round_lamp(sh, x, z, r, sunk, mat="headlight", ring=False):
    """A lamp as cars used to have them: chrome ring, deep reflector, domed glass with flutes."""
    p, _ = sh.front(x, z)
    at = Matrix.Translation(p + Vector((0, sunk, 0))) @ TO_FRONT
    sh.add(lathe("bezel", [(-0.03, r * 0.99), (0.012, r * 1.06), (0.019, r * 1.03), (0.020, r * 0.97), (0.010, r * 0.92), (-0.01, r * 0.91)], "chrome", 56, at))
    sh.add(lathe("bowl", [(0.004, r * 0.92), (-0.012, r * 0.80), (-0.028, r * 0.50), (-0.034, 0.0)], mat, 48, at, outwards=True))
    sh.add(lathe("bulb", [(-0.034, r * 0.16), (-0.012, r * 0.15), (-0.008, r * 0.08), (-0.008, 0.0)], "chrome", 24, at))
    if ring:  # daytime running light around it
        sh.add(lathe("drl", [(-0.004, r * 0.915), (0.004, r * 0.90), (0.004, r * 0.80), (-0.008, r * 0.78)], "drl", 56, at))
    sh.add(lathe("cover", [(0.010, r * 0.93), (0.017, r * 0.70), (0.021, r * 0.35), (0.022, 0.0)], "lamp_glass", 48, at, outwards=True))


def head_lamps(sh):
    sp = sh.spec
    for m in (False, True):
        k = -1 if m else 1
        if sp.get("fogs"):
            x, z, r = sp["fogs"]
            round_lamp(sh, k * x, z, r, 0.012, "chrome")
        if sp.get("blinkers"):
            sh.patch("blinker", *sp["blinkers"], plane="front", mat="amber", offset=0.008, nu=10, nv=4, mirror=m)
            sh.frame(*sp["blinkers"], "front", 0.004, "trim", offset=0.005, mirror=m, nu=10)
        if sp.get("round_head"):
            x, z, r = sp["round_head"]
            round_lamp(sh, k * x, z, r, 0.004, ring=sp["drl"] == "ring")
        elif sp.get("fluted_head"):  # one wide reflector behind ribbed glass
            head = sp["head"]
            (a, _), (b, _) = head[0][0], head[0][-1]
            c, d = head[1][0][0], head[1][-1][0]
            sh.patch("matrix", *head, plane="front", mat="headlight", inset=0.034, nu=24, nv=4, mirror=m)
            for i in range(1, 13):
                f = i / 13
                u, v = a + (b - a) * f, c + (d - c) * f
                zt, zb = interp(head[0], f)[1] - 0.004, interp(head[1], f)[1] + 0.004
                sh.patch("rib", [(u - 0.0012, zt), (u + 0.0012, zt)], [(v - 0.0012, zb), (v + 0.0012, zb)], "front", "rim", inset=0.006, nu=1, nv=3, mirror=m)
            sh.patch("cover", *head, plane="front", mat="lamp_glass", offset=0.0006, nu=30, nv=6, mirror=m)
            sh.frame(*head, "front", 0.006, "trim", offset=0.003, mirror=m)
    if sp.get("round_head") or sp.get("fluted_head"):
        return
    head = sp["head"]
    (x0, _), (x1, _) = head[0][0], head[0][-1]
    b0 = head[1][0][0]
    w = x1 - x0
    X = lambda f: x0 + w * f
    inner = X(0.032)
    for m in (False, True):
        sgn = -1 if m else 1
        for f in sp["lenses"]:
            x = X(f)
            zt, zb = interp(head[0], f)[1], interp(head[1], max(0, (x - b0) / (x1 - b0)))[1]
            k = min(1.35, (zt - zb) / 0.093) * (0.80 if len(sp["lenses"]) > 2 else 1)
            p, _ = sh.front(sgn * x, (zt + zb) / 2)
            at = Matrix.Translation(p + Vector((0, 0.034, 0)))
            sc = lambda pts: [(a, r * k) for a, r in pts]
            sh.add(lathe("bezel", sc([(-0.02, 0.043), (0.010, 0.043), (0.013, 0.040), (0.006, 0.036), (-0.012, 0.034)]), "chrome", 40, at @ TO_FRONT))
            sh.add(lathe("lens", sc([(0.018, 0.0), (0.0165, 0.012), (0.0115, 0.022), (0.004, 0.030), (-0.006, 0.0345)]), "lens", 36, at @ TO_FRONT))
            if sp["drl"] == "ring":
                ring = lathe("drl", sc([(0.010, 0.052), (0.016, 0.051), (0.016, 0.045), (0.010, 0.044)]), "drl", 48, at @ TO_FRONT)
                sh.add(ring)
        K = dict(plane="front", mirror=m)
        u0, u1 = (0.67, 0.943) if sp["lenses"][-1] < 0.54 else (sp["lenses"][-1] + 0.13, 0.943)
        sh.patch("matrix", *between(*head, 0.30, 0.80, X(u0), X(u1)), mat="headlight", inset=0.036, nu=10, nv=3, **K)
        for k in range(4):  # ribs of the outer reflector
            u = X(u0 + 0.045 + (u1 - u0 - 0.06) * k / 3.4)
            sh.patch("rib", *between(*head, 0.26, 0.84, u, u + 0.004), mat="trim", inset=0.030, nu=1, nv=3, **K)
        if sp["drl"] == "corner":
            sh.patch("drl", *between(*head, 0.05, 0.17, inner, X(0.982)), mat="drl", inset=0.010, nu=30, nv=1, **K)
            sh.patch("drl", *between(*head, 0.05, 0.80, inner, inner + 0.012), mat="drl", inset=0.010, nu=1, nv=8, **K)
        elif sp["drl"] == "low":
            sh.patch("drl", *between(*head, 0.80, 0.95, X(0.10), X(0.982)), mat="drl", inset=0.008, nu=30, nv=1, **K)
        f = (0.06, 0.14) if sp["drl"] == "low" else (0.86, 0.95)
        sh.patch("blinker", *between(*head, *f, X(0.18), X(0.982)), mat="amber", inset=0.014, nu=24, nv=1, **K)
        sh.patch("cover", *head, mat="lamp_glass", offset=0.0006, nu=30, nv=6, **K)


def tail_lamps(sh):
    sp = sh.spec
    tail = sp["tail"]
    (x0, _), (x1, _) = tail[0]
    w = x1 - x0
    X = lambda f: x0 + w * f
    rx0, rx1, rz = sp["reflector"]
    for m in (False, True):
        K = dict(plane="back", mirror=m)
        part = lambda name, f0, f1, u0, u1, mat, inset, nu, nv: sh.patch(name, *between(*tail, f0, f1, X(u0), X(u1)), mat=mat, inset=inset, nu=nu, nv=nv, **K)
        if sp["tail_style"] == "wide":
            part("led", 0.08, 0.27, 0.06, 0.983, "taillight", 0.012, 30, 2)
            part("led", 0.74, 0.92, 0.149, 0.983, "taillight", 0.012, 30, 2)
            part("led", 0.27, 0.74, 0.932, 0.983, "taillight", 0.012, 2, 5)
            part("stop", 0.38, 0.64, 0.638, 0.898, "brake_light", 0.024, 10, 3)
            part("reverse", 0.38, 0.64, 0.149, 0.372, "reverse_light", 0.024, 10, 3)
            part("blinker", 0.38, 0.64, 0.398, 0.613, "amber", 0.024, 10, 3)
        else:  # one lamp above the other
            part("led", 0.02, 0.98, 0.80, 0.95, "taillight", 0.012, 2, 24)
            part("led", 0.02, 0.055, 0.08, 0.80, "taillight", 0.012, 8, 1)
            part("stop", 0.09, 0.40, 0.10, 0.70, "brake_light", 0.024, 8, 8)
            part("blinker", 0.44, 0.64, 0.10, 0.70, "amber", 0.024, 8, 6)
            part("reverse", 0.68, 0.86, 0.10, 0.70, "reverse_light", 0.024, 8, 6)
        sh.patch("cover", *tail, mat="tail_glass", offset=0.0006, nu=30, nv=6 if sp["tail_style"] == "wide" else 24, **K)
        if rz:
            sh.patch("reflector", [(rx0, rz + 0.011), (rx1, rz + 0.017)], [(rx0, rz - 0.011), (rx1, rz - 0.007)], mat="reflector", offset=0.004, nu=20, nv=2, **K)
    if sp["lightbar"]:
        sh.patch("lightbar", *sp["lightbar"], plane="back", mat="taillight", inset=0.006, nu=40, nv=1)
    if not sp.get("spoiler") and not sp.get("old"):
        s = station(sh, "rear_glass")[0] + 0.050
        sh.strip("stop3", [sh.top(x, s) for x, _ in line((-0.15, 0), (0.15, 0), 12)], 0.014, 0.003, "brake_light")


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
    sp = sh.spec
    # grille with its frame and badge, lower intake, air curtains, sensors
    g0, g1 = sp["grille"]
    sh.patch("mesh", *sp["grille"], plane="front", mat="grille", inset=0.040, nu=24, nv=6)
    sh.frame(*sp["grille"], "front", 0.011, sp.get("grille_frame") or ("trim" if sp["drl"] in ("low", "ring") else "chrome"))
    for z in sp["slats"]:
        f = (g0[0][1] - z) / (g0[0][1] - g1[0][1])
        w = g0[1][0] + (g1[1][0] - g0[1][0]) * f - 0.004
        sh.patch("slat", [(-w, z + 0.005), (w, z + 0.005)], [(-w + 0.002, z - 0.005), (w - 0.002, z - 0.005)], "front", sp.get("slat_mat", "chrome"), inset=sp.get("slat_in", 0.028), nu=24, nv=1)
    for i in range(sp.get("bars", 0)):  # or upright ones
        x = g0[0][0] + (g0[1][0] - g0[0][0]) * (i + 0.5) / sp["bars"]
        sh.patch("bar", [(x - 0.004, g0[0][1] - 0.003), (x + 0.004, g0[0][1] - 0.003)], [(x - 0.004, g1[0][1] + 0.003), (x + 0.004, g1[0][1] + 0.003)], "front", "chrome", inset=sp["slat_in"], nu=1, nv=8)
    for m in (False, True) if sp.get("side_intake") else ():
        sh.patch("side_mesh", *sp["side_intake"], plane="side", mat="grille", inset=0.050, nu=8, nv=8, mirror=m)
    sh.stick(emblem(sp.get("emblem_r", 0.050), sp.get("emblem", "chevron")), sh.front(0, sp["emblem_z"]), lift=-sp["emblem_sunk"] or 0.001)
    if sp["intake"]:
        sh.patch("mesh", *sp["intake"], plane="front", mat="grille", inset=0.045, nu=30, nv=3)
    for m in (False, True) if sp["curtain"] else ():
        (ax, az), _ = sp["curtain"][0]
        (bx, bz), _ = sp["curtain"][1]
        sh.patch("curtain_edge", [(ax - 0.015, az), (ax - 0.003, az + 0.003)], [(bx - 0.015, bz), (bx - 0.003, bz)], "front", "chrome", 0.004, nu=2, nv=12, mirror=m)
    sensor = lambda: lathe("sensor", [(0.0, 0.011), (0.002, 0.0105), (0.003, 0.0)], "trim", 18, TO_Z)
    for k in (1, -1):
        for x, z in sp["front_sensors"]:
            sh.stick(sensor(), sh.front(k * x, z))
        for x in (0.27, 0.66) if sp["rear_sensors"] else ():
            sh.stick(sensor(), sh.back(k * x, sp["rear_sensors"]))
    # number plates
    z0, z1 = sp["plate_f"]
    y = min(sh.front(x, z)[0].y for x in (0, 0.2) for z in (z0, (z0 + z1) / 2, z1))
    if sp.get("bumpers") and sp["bumpers"].get("plate"):
        y = -sh.L / 2 - sp["bumpers"]["out"] - 0.006
    sh.add(beveled(box("holder", -0.272, 0.272, y - 0.022, y + 0.055, z0 - 0.006, z1 + 0.006, "trim"), 0.004, 2))
    sh.add(box("plate_f", -0.26, 0.26, y - 0.0235, y - 0.021, z0, z1, "plate"))
    z0, z1 = sp["plate_r"]
    sh.patch("plate_r", [(-0.26, z1), (0.26, z1)], [(-0.26, z0), (0.26, z0)], "back", "plate", inset=0.007, nu=14, nv=3)
    if sp.get("lid_bar"):  # bright bar over the number plate
        w, z, h = sp["lid_bar"]
        sh.patch("lid_bar", [(-w, z + h), (w, z + h)], [(-w - 0.01, z), (w + 0.01, z)], "back", "chrome", 0.007, nu=30, nv=2)
    # brand on the lid, engine badge
    brand = sp.get("brand", BRAND)
    size, step, x0 = sp.get("brand_at", (0.062, 0.095, 0.19))
    for i, ch in enumerate(brand):
        sh.stick(lettering("letter", ch, size, 0.0022, "chrome"), sh.back(x0 - step * i, sp["brand_z"]), lift=0.001)
    text, bx, bz = sp["badge"]
    sh.stick(lettering("badge", text, 0.040, 0.0018, "chrome"), sh.back(-bx, bz), lift=0.001)
    # rear diffuser with fins and the exhausts
    if sp["diffuser"]:
        diffuser(sh, *sp["diffuser"])
    if sp.get("bumpers"):
        bumper_bars(sh)
    for x, w, z in sp["exhausts"]:
        for k in (x, -x) if not sp.get("one_pipe") else (x,):
            y = sh.back(k, max(z, sp["stations"][-1][1] + 0.05))[0].y
            if w > 0.06:
                sh.add(beveled(box("exhaust", k - w, k + w, y - 0.09, y + 0.020, z - 0.028, z + 0.028, "chrome"), 0.014, 4))
                sh.add(beveled(box("exhaust_in", k - w + 0.009, k + w - 0.009, y - 0.05, y + 0.0205, z - 0.020, z + 0.020, "wheelwell"), 0.010, 3))
            else:  # a round pipe
                back = Matrix.Translation(Vector((k, y, z))) @ Matrix.Rotation(math.radians(90), 4, "Z")
                sh.add(lathe("exhaust", [(-0.10, w), (0.050, w), (0.052, w * 0.95), (0.050, w * 0.88), (-0.01, w * 0.86)], "chrome", 40, back))
                sh.add(lathe("exhaust_in", [(-0.008, w * 0.87), (-0.008, 0.0)], "wheelwell", 32, back))


def bumper_bars(sh):
    """Bumpers of their own, front and rear: a bright bar around the corners with a rubber strip."""
    b = sh.spec["bumpers"]
    out, h, wrap = b["out"], b["height"] / 2, b.get("wrap", 0.30)
    hw = max(x[4] for x in sh.spec["stations"]) + 0.012
    r = 0.13
    plan = [(hw, wrap), (hw, r - out)]  # half of it from the side to the middle: x, distance behind the body's end
    plan += [(hw - r + r * math.cos(a), r - out - r * math.sin(a)) for a in (math.radians(15 * i) for i in range(1, 6))]
    plan += [(hw - r - (hw - r) * i / 8, -out + 0.018 * (1 - i / 8) ** 2) for i in range(9)]
    plan = plan + [(-x, s) for x, s in reversed(plan[:-1])]
    for sgn, z in ((-1, b["front"]), (1, b["rear"])):
        rows, strip = [], []
        for i, (x, s) in enumerate(plan):
            (xa, sa), (xb, sb) = plan[max(0, i - 1)], plan[min(len(plan) - 1, i + 1)]
            tx, ts = xb - xa, sb - sa
            n = Vector((-ts, tx)).normalized()  # outwards: x, s
            if n.y > 0 or (abs(n.y) < 1e-6 and n.x * x < 0):
                n = -n
            at = lambda d, dz: Vector((x + n.x * d, sgn * (sh.L / 2 - s - n.y * d), z + dz))
            rows.append([at(-0.030, -h), at(-0.006, -h), at(0, -h * 0.62), at(0, h * 0.62), at(-0.006, h), at(-0.030, h)])
            strip.append((at(0, 0), Vector((n.x, -sgn * n.y, 0))))
        sh.add(slab("bumper", rows, b.get("mat", "chrome"), 0.003))
        sh.strip("bumper_strip", strip[1:-1], b.get("strip", 0.026), 0.005, "trim", lift=0.0)
        if b.get("caps"):  # black ends
            for part in (rows[:4], rows[-4:]):
                sh.add(slab("bumper_cap", [[p + (p - sum(row, Vector()) / 6).normalized() * 0.006 for p in row] for row in part], "trim", 0.002))
        for x in (b["guards"], -b["guards"]) if b.get("guards") else ():
            y = sgn * (sh.L / 2 + out)
            sh.add(beveled(box("guard", x - 0.022, x + 0.022, *sorted((y - sgn * 0.03, y + sgn * 0.020)), z - h * 1.35, z + h * 1.35, b.get("mat", "chrome")), 0.010, 4))


def diffuser(sh, wt, zt, wb, zb):
    sh.patch("diffuser", [(-wt, zt), (wt, zt)], [(-wb, zb), (wb, zb)], "back", "trim", 0.004, nu=60, nv=10)
    sh.patch("diffuser_edge", [(-wt, zt + 0.009), (wt, zt + 0.009)], [(-wt - 0.005, zt), (wt + 0.005, zt)], "back", "chrome", 0.005, nu=60, nv=2)
    for x in (0.10, -0.10, 0.27, -0.27):
        y = sh.back(x, zb + 0.045)[0].y
        sh.add(beveled(box("fin", x - 0.005, x + 0.005, y - 0.05, y + 0.022, zb - 0.017, zt - 0.023, "trim"), 0.002, 2))


def sides_and_roof(sh):
    sp = sh.spec
    ws, fw, rg = (station(sh, t) for t in ("windshield", "front_window", "rear_glass"))
    lower, upper = window_lines(sh, ws[0] + 0.04, rg[0] - 0.015)
    for sgn in (1, -1):
        for edge, w in ((lower, 0.012), (upper, 0.008)):
            sh.strip("window_line", [sh.side(s, z, sgn) for s, z in edge], w, 0.003, sp.get("window_mat") or ("trim" if sp.get("black_arches") else "chrome"), lift=0.0005)
        if sp.get("molding"):  # rubbing strip along the doors
            z, w, mat = sp["molding"]
            a, b = panels.door_marks(sp)[0][0], panels.door_marks(sp)[-1][1]
            sh.strip("molding", [sh.side(s, z, sgn) for s, _ in path([(a + 0.012, 0), (b - 0.012, 0)])], w, 0.008, mat, lift=0.0)
        zh = sp["handle_z"]
        for s in sp["handles"]:
            x = abs(sh.side(s, zh)[0].x)
            at = lambda a, b: tuple(sorted((sgn * (x + a), sgn * (x + b))))
            sh.add(beveled(box("handle", *at(0.012, 0.026), sh.Y(s) - 0.115, sh.Y(s) + 0.085, zh - 0.010, zh + 0.011, sp.get("handle_mat", "chrome")), 0.006, 3))
            for ds in (-0.100, 0.070):
                sh.add(box("post", *at(-0.012, 0.016), sh.Y(s) + ds - 0.010, sh.Y(s) + ds + 0.010, zh - 0.007, zh + 0.008, "trim"))
        # lips around the wheel arches; wide black ones on the off-roader
        R = sp["wheel_r"]
        r1, zc = R + 0.0655, R + 0.005
        black = sp.get("black_arches")
        rows = ((r1, -0.006), (r1, 0.016), (r1 + 0.045, 0.014), (r1 + 0.052, 0.0004)) if black else ((r1, -0.006), (r1, 0.007), (r1 + 0.011, 0.007), (r1 + 0.024, 0.0004))
        for sc in (sp["front_axle"], sp["front_axle"] + sp["wheelbase"]):
            cols = []
            for i in range(41):
                a = math.radians(-10 + 200 * i / 40)
                row = []
                for r, h in rows:
                    p, n = sh.side(sc + math.cos(a) * r, max(sp["stations"][5][1] + 0.03, zc + math.sin(a) * r), sgn)
                    row.append(p + Vector((sgn, 0, 0)) * h)
                cols.append(row)
            lip = loft("lip", cols, "trim" if black else "paint", 60, face_up=False)
            if sum((p.normal.x * sgn for p in lip.data.polygons)) < 0:
                lip.data.flip_normals()
            sh.add(lip)
        door_mirror(sh, sgn)
    modern = not (sp.get("old") or sp.get("bumpers") or sp.get("black_ends") or sp.get("black_arches"))
    if modern:
        side_skirts(sh)
        front_lip(sh)
    cowl(sh, ws[0])
    window_ends(sh, lower, upper)
    # wipers, heated rear window, shark fin
    w0 = ws[0] - 1.46
    for pts in ([(0.70, 1.518 + w0), (0.10, 1.605 + w0)], [(0.02, 1.518 + w0), (-0.56, 1.605 + w0)]):
        sh.strip("wiper", [sh.top(x, s) for x, s in path(pts)], 0.011, 0.012, "trim", lift=0.004)
        sh.strip("wiper_arm", [sh.top(x, s) for x, s in path([(pts[0][0] - 0.02, 1.445 + w0), ((pts[0][0] + pts[1][0]) / 2, 1.555 + w0)])], 0.009, 0.008, "trim", lift=0.014)
    k0 = (next(x[0] for x in sp["stations"] if x[0] > rg[0]) - rg[0]) / 0.66
    for i in range(10):
        s = rg[0] + 0.135 * k0 + 0.045 * k0 * i
        w = 0.72 * rg[5] + 0.07 * i / 9
        sh.strip("heater", [sh.top(x, s) for x, _ in line((-w, 0), (w, 0), 12)], 0.0035, 0.0006, "defroster", lift=0.0008)
    if not sp.get("old"):
        shark_fin(sh, rg)
    if sp.get("spoiler"):
        spoiler(sh, rg, sp["spoiler"])
    if sp.get("ducktail"):
        ducktail(sh)
    if sp.get("roof_rails"):
        a, b = fw[0] + 0.12, rg[0] - 0.12
        for sgn in (1, -1):
            x = sgn * fw[5] * 0.90
            hits = [(sh.top(x, s)[0], UP) for s, _ in path([(a, 0), (b, 0)], 0.08)]
            sh.strip("rail", hits, 0.026, 0.024, "trim", lift=0.030)
            for s in (a + 0.02, (a + b) / 2, b - 0.02):
                z = sh.top(x, s)[0].z
                sh.add(beveled(box("rail_foot", x - 0.013, x + 0.013, sh.Y(s) - 0.05, sh.Y(s) + 0.05, z - 0.012, z + 0.040, "trim"), 0.008, 2))


def side_skirts(sh):
    """Black blades along the bottom between the wheels."""
    sp = sh.spec
    a, b = sp["front_axle"] + sp["wheel_r"] + 0.10, sp["front_axle"] + sp["wheelbase"] - sp["wheel_r"] - 0.10
    z = sp["cladding"] - 0.018
    for sgn in (1, -1):
        sh.strip("skirt", [(p, Vector((sgn, 0, 0))) for p, _ in (sh.side(s, z, sgn) for s, _ in path([(a, 0), (b, 0)], 0.08))], 0.040, 0.014, "trim", lift=-0.004)


def front_lip(sh):
    """A black lip under the front bumper, around both corners."""
    sp = sh.spec
    z = max(sp["cladding"] - 0.016, sp["stations"][1][1] + 0.022)
    corner = 0.34
    right = [sh.side(s, z) for s, _ in path([(max(corner, sp["front_axle"] - sp["wheel_r"] - 0.13), 0), (corner, 0)], 0.06)]
    right += [sh.aim(0.50, corner, z, (-math.cos(a), math.sin(a), 0)) for a in (math.radians(7.5 * i) for i in range(1, 12))]
    right += [sh.front(x, z) for x, _ in path([(0.45, 0), (0.0, 0)], 0.09)]
    hits = right + [mirrored(h) for h in reversed(right[:-1])]
    flat = [(p, Vector((n.x, n.y, 0)).normalized()) for p, n in hits]
    sh.strip("lip", flat, 0.020, 0.013, "trim", lift=-0.003)


def cowl(sh, ws):
    """The black tray between bonnet and windscreen, where the wipers live."""
    me = sh.body.data
    names = [m.name for m in me.materials]
    end = station(sh, "front_window")[0]
    glass = [me.vertices[v].co for p in me.polygons if names[p.material_index] in ("glass", "frit") and p.normal.z > 0.2 and p.center.y < sh.Y(end) for v in p.vertices]
    wide = max(abs(c.x) for c in glass if c.y < sh.Y(ws + 0.25)) - 0.01
    starts = lambda x: min(c.y for c in glass if abs(c.x - x) < 0.06) + sh.L / 2
    back = [p for p in panels.bonnet_half(sh, 0.04) if p[1] > ws - 0.16 and p[0] < wide]
    back = sorted(back, key=lambda p: p[0])
    back = [p for i, p in enumerate(back) if i == 0 or p[0] - back[i - 1][0] > 1e-4]
    cols = []
    for x, s in [(-x, s) for x, s in reversed(back[1:])] + back:
        a, b = s + 0.012, starts(x) + 0.006
        if b - a < 0.008:
            a = b - 0.008
        cols.append([sh.top(x, a + (b - a) * k / 8)[0] + UP * 0.0025 for k in range(9)])
    sh.add(loft("cowl", cols, "underbody"))


def window_ends(sh, lower, upper):
    """Rubber at the front and rear end of the side windows, and the black corner that carries the mirror."""
    sp = sh.spec
    for sgn in (1, -1):
        for i in (0, -1):
            (s, za), (_, zb) = lower[i], upper[i]
            k = 0.004 if i == 0 else -0.004
            if zb - za > 0.02:
                sh.strip("seal", [sh.side(s + k, z, sgn) for z, _ in path([(za, 0), (zb, 0)], 0.03)], 0.010, 0.003, "trim", lift=0.0005)
        if not sp.get("old"):
            a, b = lower[0][0] + 0.002, min(sp["mirror"][0] - 0.015, lower[0][0] + 0.20)
            top = [p for p in upper if a <= p[0] <= b]
            bottom = [p for p in lower if a <= p[0] <= b]
            if len(top) > 1 and b - a > 0.04:
                sh.patch("mirror_corner", top, bottom, "side", "trim", 0.0015, nu=8, nv=4, mirror=sgn < 0)


def shark_fin(sh, rg):
    sp = sh.spec
    fs = rg[0] - (0.30 if sp.get("spoiler") else 0.09)
    zr = sh.top(0, fs)[0].z
    bm = bmesh.new()
    pts = [(fs - 0.09, 0.0), (fs + 0.07, 0.0), (fs + 0.06, 0.042), (fs + 0.02, 0.05)]
    sides = [[bm.verts.new((k * (0.017 if z == 0 else 0.007), sh.Y(s), zr + z - 0.005)) for s, z in pts] for k in (1, -1)]
    bm.faces.new(sides[0])
    bm.faces.new(list(reversed(sides[1])))
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((sides[0][i], sides[1][i], sides[1][j], sides[0][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    sh.add(beveled(new_object("fin", bm, ["paint"]), 0.004, 3))


def slab(name, rows, mat, bevel):
    """A closed bar: rows of points around its section, one row per position along it."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in row] for row in rows]
    n = len(rows[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bm.faces.new(vs[0])
    bm.faces.new(list(reversed(vs[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return beveled(new_object(name, bm, [mat]), bevel, 2, 40)


def spoiler(sh, rg, reach):
    """The roof runs on over the rear window; the third stop light sits in its edge."""
    s0, w = rg[0] - 0.05, rg[5] * 0.91
    rows, edge = [], []
    for x, _ in line((-w, 0), (w, 0), 20):
        z = sh.top(x, s0)[0].z
        drop = 0.010 + 0.030 * (abs(x) / w) ** 4
        rows.append([(x, sh.Y(s0), z - 0.004), (x, sh.Y(s0) + 0.004, z + 0.003), (x, sh.Y(s0 + reach), z - drop), (x, sh.Y(s0 + reach) - 0.006, z - drop - 0.026), (x, sh.Y(s0 + 0.068), z - 0.030)])
        if abs(x) < 0.17:
            edge.append((Vector((x, sh.Y(s0 + reach) - 0.002, z - drop - 0.013)), Vector((0, 1, 0))))
    sh.add(slab("spoiler", rows, "paint", 0.004))
    sh.strip("stop3", edge, 0.010, 0.003, "brake_light", lift=0.0)


def ducktail(sh):
    """A small lip on the edge of the boot lid."""
    tail = [x for x in sh.spec["stations"] if x[7] == "trunk"][-1]
    s0, w = tail[0] - 0.07, tail[5] * 0.96
    rows = []
    for x, _ in line((-w, 0), (w, 0), 24):
        z, zb = sh.top(x, s0)[0].z, sh.top(x, s0 + 0.10)[0].z
        h = 0.030 * (1 - (abs(x) / w) ** 6)
        rows.append([(x, sh.Y(s0), z - 0.006), (x, sh.Y(s0) + 0.003, z + 0.002), (x, sh.Y(s0 + 0.115), zb + 0.006 + h), (x, sh.Y(s0 + 0.115), zb + h - 0.004), (x, sh.Y(s0 + 0.095), zb - 0.010)])
    sh.add(slab("ducktail", rows, "paint", 0.003))


def door_mirror(sh, sgn):
    s, z = sh.spec["mirror"]
    xa = abs(sh.side(s, z - 0.055, sgn)[0].x)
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
    size = sh.spec.get("mirror_k", 1)
    for v in bm.verts:  # older cars have smaller ones, on the same foot
        v.co = Vector((sgn * (xa + 0.035 + (abs(v.co.x) - xa - 0.035) * size), y0 + (v.co.y - y0) * size, z + (v.co.z - z) * size))
    shell = new_object("mirror", bm, [sh.spec.get("mirror_mat", "paint"), "trim"])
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
    if len(tree_pts) > 2 and not sh.spec.get("old"):
        sh.strip("blinker", tree_pts, 0.007, 0.002, "amber", lift=0.0)


# ---------------------------------------------------------------- cabin
DRV = 0.37  # the driver sits on the left


def gauges(sh):
    dz = sh.spec["cabin"]["dz"]
    return DRV - 0.165, DRV + 0.165, 0.905 + dz, 1.018 + dz  # x0, x1, z0, z1: the game projects its textures here


def screen(sh):
    dz = sh.spec["cabin"]["dz"]
    return -0.135, 0.135, 0.915 + dz, 1.055 + dz


class Frame:
    """The body seen from the cabin's own coordinates (those of the sedan)."""

    def __init__(self, sh, ds, dz):
        self.sh, self.ds, self.dz = sh, ds, dz

    def Y(self, s):
        return self.sh.Y(s + self.ds)

    def add(self, ob):
        ob.data.transform(Matrix.Translation((0, 0, self.dz)))
        return self.sh.add(ob)

    def top_z(self, x, s):
        return self.sh.top(x, s + self.ds)[0].z - self.dz


def cabin(body):
    sp = body.spec
    C = sp["cabin"]
    sh = Frame(body, C["ds"], C["dz"])
    kx = max(st[4] for st in sp["stations"]) / 0.93
    ws, fw, rg = (station(body, t) for t in ("windshield", "front_window", "rear_glass"))
    floor = max(0.24, sp["stations"][5][1] + 0.02 - C["dz"])
    GAUGES_, SCREEN_ = (0.205, 0.535, 0.905, 1.018), (-0.135, 0.135, 0.915, 1.055)
    Y = lambda s: sh.Y(s)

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

    s_glass = ws[0] + 0.025 - C["ds"]  # where the glass meets the bonnet
    # dashboard: its front edge follows the bottom of the windscreen
    dash = [(1.64, 0.985), (1.82, 0.968), (1.99, 0.948), (2.065, 0.925), (2.09, 0.890), (2.085, 0.83), (2.045, 0.795), (2.05, 0.70), (2.02, 0.58), (1.90, 0.50)]
    cols = []
    for i in range(33):
        x = (-0.81 + 1.62 * i / 32) * kx
        z = sh.top_z(x, s_glass) - 0.012
        cols.append([(x, Y(s_glass), z)] + [(x, Y(s), min(zz, max(z, 0.905))) for (s, zz) in dash if s > s_glass + 0.03])
    sh.add(loft("dash", cols, "interior"))
    rounded("firewall", -0.82 * kx, 0.82 * kx, 1.62, 1.68, floor, 0.90, "interior", 0.01)
    rounded("dash_strip", -0.80 * kx, 0.80 * kx, 2.070, 2.092, 0.838, 0.850, "rim", 0.004)
    for x in (0.70 * kx, 0.19, -0.19, -0.70 * kx):
        rounded("vent_frame", x - 0.085, x + 0.085, 2.060, 2.094, 0.856, 0.906, "rim", 0.010)
        rounded("vent", x - 0.078, x + 0.078, 2.070, 2.096, 0.862, 0.900, "wheelwell", 0.006)
        for k in range(4):
            rounded("slat", x - 0.076, x + 0.076, 2.085, 2.0985, 0.8655 + k * 0.0095, 0.8685 + k * 0.0095, "trim", 0.001)
        rounded("tab", x - 0.006, x + 0.006, 2.09, 2.102, 0.872, 0.890, "rim", 0.002)
    # switches and two knobs under the screen; a radio and a clock in older cars
    if sp.get("old"):
        rounded("radio", -0.095, 0.095, 2.040, 2.082, 0.795, 0.850, "trim", 0.004)
        rounded("radio_scale", -0.058, 0.058, 2.070, 2.0840, 0.818, 0.838, "headliner", 0.001)
        for k in range(5):
            rounded("radio_key", -0.055 + k * 0.023, -0.037 + k * 0.023, 2.070, 2.088, 0.802, 0.812, "chrome", 0.002)
        for x in (0.077, -0.077):
            knob = lathe("knob", [(0.0, 0.014), (0.016, 0.0125), (0.018, 0.010), (0.018, 0.0)], "chrome", 24, Matrix.Rotation(math.radians(90), 4, "Z"))
            knob.data.transform(Matrix.Translation((x, Y(2.082), 0.822)))
            sh.add(knob)
    for k in range(0 if sp.get("old") else 6):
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
    panel("gauges", GAUGES_[0], GAUGES_[1], 2.078, 2.098, GAUGES_[2], GAUGES_[3], "gauges")
    if not sp.get("old"):
        rounded("screen_back", SCREEN_[0] - 0.008, SCREEN_[1] + 0.008, 2.040, 2.0685, SCREEN_[2] - 0.008, SCREEN_[3] + 0.008, "trim", 0.006)
        panel("screen", SCREEN_[0], SCREEN_[1], 2.0700, 2.0700, SCREEN_[2], SCREEN_[3], "screen")
    # floor, pedals, centre console with gear selector and cup holders
    rear0 = min(3.30, sp["front_axle"] + sp["wheelbase"] - sp["wheel_r"] - 0.10 - C["ds"])
    rounded("floor", -0.85 * kx, 0.85 * kx, 1.60, rear0, floor, floor + 0.06, "interior", 0.01)
    rounded("floor_rear", -0.60, 0.60, rear0 - 0.02, body.L - 0.45 - C["ds"], floor, floor + 0.06, "interior", 0.01)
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
    if C["rear"] is not None:
        q = C["rear"] - C["ds"]
        rounded("rear_base", -0.645 * kx, 0.645 * kx, 3.40 + q, 3.86 + q, 0.38, 0.52, "seat_insert", 0.06)
        rounded("rear_back", -0.645 * kx, 0.645 * kx, 3.80 + q, 3.92 + q, 0.50, 1.02, "seat_insert", 0.05, tilt=-22 if sp["lid"] == "boot" else -14, pivot=(3.9 + q, 0.5))
        for x in (0.40, 0, -0.40) if not sp.get("old") else ():
            if sp["lid"] == "boot":
                rounded("rear_headrest", x - 0.11, x + 0.11, 3.975 + q, 4.030 + q, 0.985, 1.085, "seat", 0.03, tilt=-22, pivot=(4.0 + q, 1.0))
            else:
                rounded("rear_headrest", x - 0.11, x + 0.11, 3.905 + q, 3.970 + q, 1.02, 1.15, "seat", 0.03, tilt=-14, pivot=(3.95 + q, 1.0))
    s0, s1, z1, w = C["shelf"]  # what covers the luggage, in the car's own coordinates
    if sp["lid"] == "boot" and C["rear"] is None:  # two seats and a carpeted deck behind them
        rounded("deck", -w, w, s0 - C["ds"], s1 - C["ds"], 0.35, z1 - C["dz"], "interior", 0.03)
        rounded("bulkhead", -0.72, 0.72, s0 - 0.06 - C["ds"], s0 + 0.02 - C["ds"], 0.35, z1 + 0.10 - C["dz"], "seat", 0.03)
    else:
        rounded("parcel_shelf", -w, w, s0 - C["ds"], s1 - C["ds"], z1 - C["dz"], z1 + 0.03 - C["dz"], "interior", 0.01)
    # covers over the wheel arches
    for sc in (sp["front_axle"], sp["front_axle"] + sp["wheelbase"]):
        r, zc = sp["wheel_r"] + 0.085, sp["wheel_r"] + 0.005
        for sgn in (1, -1):
            x0, x1 = sgn * (sp["track"] - 0.150), sgn * (max(st[4] for st in sp["stations"]) - 0.035)
            cols = []
            for i in range(21):
                a = math.radians(180 * i / 20)
                y, z = body.Y(sc) - math.cos(a) * r, zc + math.sin(a) * r
                cols.append([(x0, body.Y(sc) - math.cos(a) * r, zc - 0.10), (x0, y, z), (x1, y, z)])
            body.add(loft("arch_cover", cols, "interior", 50))
    # doors from the inside; their top closes the gap up to the window
    lower, _ = window_lines(body, ws[0] + 0.04, rg[0] - 0.015)
    door0, door1 = max(ws[0] + 0.10, lower[0][0]), min(rg[0] - 0.06, lower[-1][0])
    marks = door_marks(sp)
    cuts = sorted({door0, door1, *(s for m in marks for s in m if door0 < s < door1)})
    for sgn in (1, -1):
        X = lambda a, b: tuple(sorted((sgn * a, sgn * b)))
        for a, b in zip(cuts, cuts[1:]):
            cols = []
            for s, _ in line((a, 0), (b, 0), max(2, int((b - a) / 0.09))):
                z = interp(lower, (s - lower[0][0]) / (lower[-1][0] - lower[0][0]))[1]
                x = abs(body.side(s, z - 0.006)[0].x)
                z -= C["dz"]
                cols.append([(sgn * p, body.Y(s), q) for p, q in ((0.808 * kx, 0.880), (0.812 * kx, 0.905), (x - 0.030, z - 0.001), (x - 0.004, z - 0.006))])
            k = next((i for i, m in enumerate(marks) if m[0] <= (a + b) / 2 <= m[1]), None)
            tag(sh.add(loft("door_top", cols, "interior")), None if k is None else ("door_fl", "door_fr", "door_rl", "door_rr")[k * 2 + (sgn < 0)])
        for i, (a, b) in enumerate(marks):
            door = ("door_fl", "door_fr", "door_rl", "door_rr")[i * 2 + (sgn < 0)]
            part = lambda *args: tag(rounded(*args), door)
            a, b = a - C["ds"] + (0.05 if i == 0 else 0.035), b - C["ds"] - 0.035
            if i == 0 and a > 1.66:
                a -= 0.05  # nothing hides the front edge here
            low = min(floor + 0.075, sp["side_lines"][0][-1 if len(marks) > 1 else 4][1] + 0.010 - C["dz"])
            if i:
                b = min(b, rear0 - 0.03)
            m = (a + b) / 2
            part("door_card", *X(0.805 * kx, 0.850 * kx), a, b, low, 0.905, "interior", 0.02)
            part("door_insert", *X(0.792 * kx, 0.81 * kx), a + 0.14, b - 0.04, 0.68, 0.80, "seat", 0.012)
            part("armrest", *X(0.725 * kx, 0.82 * kx), max(m - 0.05, b - 0.56), b - 0.05, 0.615, 0.665, "seat", 0.018)
            h = a + 0.55 if i == 0 else a + 0.16
            part("inner_handle", *X(0.776 * kx, 0.796 * kx), h, h + 0.12, 0.745, 0.765, "chrome", 0.005)
            if sp.get("old"):  # a crank for the window
                c = max(m - 0.05, b - 0.56) + 0.02
                part("winder", *X(0.772 * kx, 0.790 * kx), c, c + 0.115, 0.700, 0.718, "chrome", 0.005)
                part("winder_knob", *X(0.742 * kx, 0.785 * kx), c + 0.092, c + 0.118, 0.696, 0.722, "trim", 0.009)
            for k in range(0 if sp.get("old") else 4 if sgn > 0 and i == 0 else 1):
                w = max(m - 0.05, b - 0.56) + 0.06 + 0.034 * k
                part("window_switch", *X(0.748 * kx, 0.772 * kx), w, w + 0.026, 0.660, 0.671, "trim", 0.003)
            spk = lathe("speaker", [(0.0, 0.0), (0.004, 0.066), (0.006, 0.070), (0.0, 0.075)], "trim", 32)
            spk.data.transform(Matrix.Translation((sgn * 0.806 * kx, Y(a + (0.34 if i == 0 else 0.20)), 0.46)) @ (Matrix.Rotation(math.pi, 4, "Z") if sgn > 0 else Matrix()))
            tag(sh.add(spk), door)
        # panelling behind the last door, up to the rear seats
        last = marks[-1][1] - C["ds"]
        if last < rear0 - 0.05:
            rounded("side_panel", *X(0.79 * kx, 0.84 * kx), last - 0.02, rear0 + 0.02, floor + 0.03, 0.905, "interior", 0.02)
    # headliner under the glass roof; the painted roof rails have their own lining in the game
    cols = []
    hw = fw[5] * 0.855
    for i in range(17):
        x = -hw + 2 * hw * i / 16
        cols.append([(x, body.Y(s), body.top(x, s)[0].z - 0.012 - C["dz"]) for s, _ in line((fw[0] - 0.005, 0), (rg[0] - 0.01, 0), 8)])
    ceiling = loft("headliner", cols, "headliner")
    ceiling.data.flip_normals()
    sh.add(ceiling)
    # rear-view mirror, sun visors, roof console: they hang from the top of the windscreen
    sh = Frame(body, fw[0] - 2.24, body.top(0, fw[0])[0].z - 1.46)
    zm = 1.295 if sh.dz < 0.2 else 1.255
    if sp.get("old") or sp.get("upright"):  # behind an upright windscreen everything hangs further back
        at = next(s for s in (2.0 + 0.01 * i for i in range(80)) if sh.top_z(0, s) - 0.045 > zm + 0.033)
        sh = Frame(body, sh.ds + at - 2.0, sh.dz)
    rounded("mirror_shell", -0.125, 0.125, 2.035, 2.062, zm - 0.033, zm + 0.033, "trim", 0.012)
    panel("mirror_face", -0.117, 0.117, 2.0630, 2.0630, zm - 0.026, zm + 0.026, "mirror_c")
    rounded("mirror_stem", -0.014, 0.014, 2.00, 2.04, zm + 0.005, sh.top_z(0, 2.00) - 0.004, "trim", 0.004)
    zc = sh.top_z(0, 2.19)
    if not sp.get("old"):
        rounded("roof_console", -0.10, 0.10, 2.17, 2.31, zc - 0.045, zc - 0.012, "interior", 0.012)
    for x in (DRV, -DRV):
        zv = min(sh.top_z(x + dx, 2.27) for dx in (-0.17, 0.17))  # its lowest corner decides
        rounded("visor", x - 0.17, x + 0.17, 2.27, 2.405, zv - 0.036, zv - 0.020, "headliner", 0.008)
    return zm + sh.dz, sh.Y(2.15)


def steering_wheel(sh):
    col_n = Vector((0, math.sin(math.radians(62)), math.cos(math.radians(62))))
    C = sh.spec["cabin"]
    at = Vector((DRV, sh.Y(2.34 + C["ds"]), 0.925 + C["dz"]))
    column = cylinder_x("column", 0, 0, 0, 0.042, -0.30, -0.02, "trim", 28)
    column.data.transform(Matrix.Translation(at) @ Vector((1, 0, 0)).rotation_difference(col_n).to_matrix().to_4x4())
    sh.add(smooth(column, 50))
    for sgn in (1, -1):
        st = beveled(box("stalk", *sorted((sgn * 0.03, sgn * 0.165)), -0.008, 0.008, -0.006, 0.006, "trim"), 0.003, 2)
        st.data.transform(Matrix.Translation(at - col_n * 0.075) @ Matrix.Rotation(math.radians(-6 * sgn), 4, "Y"))
        sh.add(st)

    # modelled flat, facing +Z; local -Y is twelve o'clock once the wheel is tilted
    old = sh.spec.get("old")
    thick = 0.0115 if old else 0.0165
    rim = lathe("rim", [(thick * math.sin(a), 0.180 + thick * math.cos(a)) for a in (2 * math.pi * i / 16 for i in range(17))], "trim" if old else "seat", 72, TO_Z, angle=80)
    parts = [rim]
    for ang, w in ((72, 0.013), (-72, 0.013)) if old else ((90, 0.022), (-90, 0.022), (0, 0.018)):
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
    if old:
        parts.append(lathe("pad", [(-0.03, 0.050), (0.006, 0.052), (0.015, 0.044), (0.016, 0.0)], "interior", 48, TO_Z))
    else:
        parts.append(beveled(box("pad", -0.066, 0.066, -0.052, 0.060, -0.030, 0.016, "interior"), 0.022, 4))
    e = emblem(0.021, sh.spec.get("emblem", "chevron"))
    e.data.transform(Matrix.Translation((0, 0.004, 0.0155)) @ Matrix.Rotation(math.pi, 4, "Z"))
    parts.append(e)
    if not old:
        parts.append(beveled(box("mark", -0.011, 0.011, -0.1978, -0.1625, -0.0172, 0.0172, "caliper"), 0.006, 2))
    sw = join(parts, "steering_wheel")
    sw.rotation_euler = (math.radians(-62), 0, 0)
    sw.location = at
    bpy.context.view_layer.update()  # matrix_world is stale until the scene is evaluated
    axis = sw.matrix_world.to_3x3() @ Vector((0, 0, 1))
    sw["axis"] = [axis.x, axis.z, -axis.y]  # in three.js axes


# ================================================================ all of it
def build(spec):
    """Leaves two objects in the scene: body and steering_wheel."""
    spec = dict(spec)
    ws, fw, rg = (next(x[0] for x in spec["stations"] if x[7] == t) for t in ("windshield", "front_window", "rear_glass"))
    if spec["frit"] is None:
        low = next(x[0] for x in spec["stations"] if x[0] > rg)
        spec["frit"] = [(ws - 0.10, ws + 0.05), (fw - 0.07, fw + 0.06), (rg - 0.06, rg + 0.05), (low - 0.045, low + 0.12)]
    sh = Shell(spec, 3)
    sh.wheel_arches()
    cut_recesses(sh)
    cut_lines(sh)
    head_lamps(sh)
    tail_lamps(sh)
    front_and_rear(sh)
    sides_and_roof(sh)
    exterior = len(sh.parts)
    _, upper = window_lines(sh, station(sh, "windshield")[0] + 0.04, station(sh, "rear_glass")[0] - 0.015)
    zm, ym = cabin(sh)
    steering_wheel(sh)
    hinges = panels.split(sh, exterior, upper)
    smooth(sh.body, 40)
    panels.number([sh.body] + sh.parts)
    C = spec["cabin"]
    body = join([sh.body] + sh.parts, "body")
    for key, name in (("wheelbase", "wheelbase"), ("front_axle", "front_axle"), ("length", "length"), ("track_half", "track"), ("wheel_radius", "wheel_r")):
        body[key] = spec[name]
    out = spec["bumpers"]["out"] if spec.get("bumpers") else 0  # bars that stand off at both ends make the car longer
    body["length"] = spec["length"] + 2 * out
    body["front_axle"] = spec["front_axle"] + out
    body["tyre_width"] = spec.get("tyre_width", 1.0)
    body["panels"] = hinges
    body["gauges"] = list(gauges(sh))
    body["screen"] = list(screen(sh))
    body["plate_f"] = list(spec["plate_f"])
    body["plate_r"] = list(spec["plate_r"])
    # where the driver looks from, and where the mirrors do; x, y, z as the game counts them
    body["eye"] = [DRV, 1.18 + C["dz"], -sh.Y(2.91 + C["ds"])]
    body["mirror_c"] = [0.0, zm + 0.005, -ym]
    s, z = spec["mirror"]
    body["mirror_side"] = [max(x[4] for x in spec["stations"]) + 0.10, z + 0.005, -sh.Y(s + 0.13)]
