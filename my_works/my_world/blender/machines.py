"""Finer parts for the glass furnace, the bottle forming machine and the robots -> assets/models/machine_details.glb.

    blender -b --factory-startup --python blender/machines.py
    node scripts/compress-models.mjs machine_details

The machines themselves still come from forma/*.sculta. src/assets.js melts these parts into them: `furnace__painted_blue` joins the
painted_blue of the furnace. Everything is in the machine's own coordinates; robot parts sit on the link they turn with.
"""
import os, sys, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *


def flange(mat, c, n, r, t=0.03, count=8): cyl(mat, c - n * t / 2, c + n * t / 2, r, 18); bolts("bolt_steel", c + n * t / 2, n, r * 0.78, count, 0.011)
def wheel(mat, c, n, r):                                                         # a hand wheel
    a, u, v = frame(n); q = [c + u * math.cos(math.tau * i / 12) * r + v * math.sin(math.tau * i / 12) * r for i in range(13)]; tube(mat, q, r * 0.13, 6, smooth=False)
    for d in (u, v): beam(mat, c - d * r, c + d * r, r * 0.16, r * 0.16, a, bevel=0.002)
    cyl(mat, c - n * r * 0.5, c + n * r * 0.2, r * 0.2, 8)


def furnace():
    into("furnace"); F, S, P = "refractory", "burner_steel", "painted_blue"
    ports = [-2.5 + i for i in range(6)]
    for z in (1, -1):                                                            # brickwork between the buckstays
        n = Z * z; face = 2.5
        for i, px in enumerate(ports):
            for r in range(11 if z > 0 else 0):                                 # nobody gets behind it
                y = 0.62 + r * 0.235; edges = [-0.38, -0.13, 0.13, 0.38] if r % 2 else [-0.38, -0.25, 0.0, 0.25, 0.38]
                for a, b in zip(edges, edges[1:]):
                    if z > 0 and abs(y - 1.7) < 0.26 and b > -0.3 and a < 0.3: continue
                    if abs(y - 2.45) < 0.2 and b > -0.17 and a < 0.17: continue
                    plate(F, V(px + (a + b) / 2, y, z * face), n, b - a - 0.014, 0.221, 0.024 + R(0.004), bevel=0.012)
            plate(F, V(px, 2.45, z * face), n, 0.32, 0.36, 0.09, bevel=0.02); flange(S, V(px, 2.45, z * 2.62), n, 0.135)      # burner block and flange
            cyl(S, V(px, 2.45, z * 2.72), V(px, 2.45, z * 2.84), 0.105, 18)
            cyl(P, V(px, 2.95, z * 2.95), V(px, 2.95, z * 2.95) - Y * 0.12, 0.06, 12); tube(S, [V(px, 2.86, z * 2.95), V(px, 2.70, z * 2.93), V(px, 2.58, z * 2.84), V(px, 2.50, z * 2.76)], 0.042, 10)      # air
            box("machine_blue", px, 2.30, z * 2.98, 0.10, 0.12, 0.10, bevel=0.012); wheel("plate_yellow", V(px, 2.24, z * 3.07), n, 0.05)
            cyl(S, V(px, 2.24, z * 2.98), V(px, 2.05, z * 2.98), 0.018, 8)
        cyl(P, V(-3.25, 2.95, z * 2.95), V(3.25, 2.95, z * 2.95), 0.085, 16)
        for e in (-1, 1): flange(S, V(e * 3.25, 2.95, z * 2.95), X * e, 0.125, 0.035); flange(S, V(e * 3.31, 2.45, z * 2.98), X * e, 0.10, 0.03, 6)
        for px in (-1.5, 0.5, 2.5 - 0.0): cyl(S, V(px + 0.25, 2.95, z * 2.95), V(px + 0.29, 2.95, z * 2.95), 0.105, 16)
    for px in ports:                                                             # port frames with a hinged peep cover
        for s in (-1, 1): plate(S, V(px + s * 0.285, 1.7, 2.5), Z, 0.07, 0.48, 0.06, bevel=0.01); plate(S, V(px, 1.7 + s * 0.205, 2.5), Z, 0.50, 0.07, 0.06, bevel=0.01)
        corners("bolt_steel", V(px, 1.7, 2.56), Z, 0.57, 0.41, 0.014)
        plate(P, V(px + 0.36, 1.7, 2.53), X * 0.35 + Z, 0.04, 0.32, 0.20, bevel=0.01)
    for i in range(7):                                                           # buckstays: flanges, feet, spring-loaded ties
        x = -3.0 + i
        for z in (1, -1):
            plate(P, V(x, 2.45, z * 2.80), Z * z, 0.30, 3.86, 0.03, bevel=0.006); box(P, x, 0.53, z * 2.72, 0.40, 0.05, 0.34, bevel=0.01)
            for s in (-1, 1): bolt("bolt_steel", V(x + s * 0.16, 0.555, z * 2.80), Y, 0.022, 0.025)
            cyl(S, V(x, 4.42, z * 2.80), V(x, 4.42, z * 3.06), 0.028, 8); lathe(S, V(x, 4.42, z * 2.83), Z * z, [(0, 0), (0.075, 0), (0.075, 0.02), (0.05, 0.03), (0.055, 0.05), (0.045, 0.06), (0.055, 0.075), (0.045, 0.09), (0.055, 0.105), (0.045, 0.12), (0.075, 0.13), (0.075, 0.15), (0, 0.15)], 12)
            lathe("bolt_steel", V(x, 4.42, z * 2.98), Z * z, [(0.05, 0), (0.05, 0.035), (0, 0.035)], 6)
    for z in (1, -1):
        for y in (1.06, 3.36): beam(P, V(-3.15, y, z * 2.86), V(3.15, y, z * 2.86), 0.13, 0.05, bevel=0.008)
    top = lambda z, k=0.0: V(0, 3.2 + (1.05 + k) * math.sqrt(max(0, 1 - (z / (2.5 + k)) ** 2)), z)      # the crown: rows of arch blocks
    ang = [math.pi * (0.09 + 0.82 * i / 13) for i in range(14)]
    for row in range(14):
        x = -3.25 + row * 0.5
        for a, b in zip(ang, ang[1:]):
            p, q = (V(x, 3.2 + 1.05 * math.sin(t), 2.5 * math.cos(t)) for t in (a, b)); d = q - p; n = d.cross(X).normalized(); n = n if n.y > 0 else -n
            board(F, (p + q) / 2 + n * 0.012, X, d, 0.484, d.length - 0.012, 0.045, bevel=0.012, omit="b" if X.cross(d).dot(n) > 0 else "f")
    for r in range(15):                                                          # the east end wall, round the forehearth
        y = 0.62 + r * 0.235
        if y > 3.2: half = 2.5 * math.sqrt(max(0, 1 - ((y + 0.12 - 3.2) / 1.05) ** 2)) - 0.05
        else: half = 2.40
        z = -half
        while z < half - 0.05:
            w = 0.36 if (r % 2 or z > -half) else 0.18; e = min(z + w, half)
            if not (y > 2.85 and y < 3.75 and e > -0.52 and z < 0.52): plate(F, V(3.5, y, (z + e) / 2), X, e - z - 0.014, 0.221, 0.024 + R(0.004), bevel=0.012)
            z = e
    for z in (-1.75, 1.75): box(P, 3.60, 2.0, z, 0.12, 3.0, 0.16, bevel=0.012)
    for y in (1.35, 2.62): box(P, 3.68, y, 0, 0.07, 0.14, 4.2, bevel=0.01)
    plate("panel_soft", V(3.72, 1.98, 1.1), X, 0.62, 0.78, 0.18, bevel=0.03, omit=""); plate("hmi_dark", V(3.90, 2.12, 1.1), X, 0.40, 0.22, 0.01); [bolt(m, V(3.90, 1.84, 1.1 + dz), X, 0.026, 0.02) for m, dz in (("bin_yellow", -0.14), ("plate_yellow", 0), ("bolt_steel", 0.14))]
    tube("robot_dark", [V(3.80, 1.60, 1.1), V(3.80, 1.2, 1.1), V(3.80, 0.75, 1.3), V(3.74, 0.52, 1.6)], 0.022)
    for i in range(6):                                                           # thermocouples on the crown and their conduit
        x = -2.5 + i; cyl(S, V(x, 4.2, 0.3), V(x, 4.62, 0.3), 0.022, 8); cyl("machine_blue", V(x, 4.60, 0.3), V(x, 4.70, 0.3), 0.055, 12); tube("robot_dark", [V(x, 4.66, 0.3), V(x + 0.06, 4.70, 0.12), V(x + 0.08, 4.58, 0.0)], 0.012, 6)
    beam(S, V(-3.1, 4.55, 0), V(3.3, 4.55, 0), 0.05, 0.12, bevel=0.008)
    # ---- forehearth: blocks, clamps, a row of small burners; braced legs
    for z in (1, -1):
        for i in range(8): plate(F, V(3.70 + i * 0.36, 3.12, z * 0.5), Z * z, 0.346, 0.19, 0.02, bevel=0.01); plate(F, V(3.70 + i * 0.36, 3.42, z * 0.5), Z * z, 0.346, 0.17, 0.02, bevel=0.01)
        for i in range(9): x = 3.72 + i * 0.32; cyl(S, V(x, 3.45, z * 0.5), V(x, 3.45, z * 0.60), 0.030, 10); cyl(S, V(x, 3.45, z * 0.62), V(x, 3.38, z * 0.68), 0.012, 6)
        beam(P, V(4.1, 0.35, z * 0.38), V(5.9, 2.7, z * 0.38), 0.07, 0.04, bevel=0.006); beam(P, V(4.1, 2.7, z * 0.38), V(5.9, 0.35, z * 0.38), 0.07, 0.04, bevel=0.006); cyl("bolt_steel", V(5.0, 1.525, z * 0.34), V(5.0, 1.525, z * 0.42), 0.06, 12)
        for x, zz in ((4.1, 0.38), (5.9, 0.38), (7.15, 0.4)):
            box(P, x, 0.02, z * zz, 0.34, 0.04, 0.34, bevel=0.008)
            for a in (-1, 1):
                for b in (-1, 1): bolt("bolt_steel", V(x + a * 0.13, 0.04, z * zz + b * 0.13), Y, 0.016, 0.02)
    for x in (4.1, 5.9): box(P, x, 1.55, 0, 0.08, 0.08, 0.70, bevel=0.008); box(P, x, 2.94, 0, 0.22, 0.10, 1.10, bevel=0.01)
    # ---- feeder: shell bands, plunger drive, shear arms
    c = V(6.75, 0, 0)
    for y in (2.98, 3.30, 3.62): lathe(S, c + Y * (y - 0.025), Y, [(0.41, 0), (0.45, 0), (0.45, 0.05), (0.41, 0.05)], 28)
    for i in range(8): t = math.tau * (i + 0.5) / 8; beam(S, c + V(math.cos(t) * 0.445, 2.95, math.sin(t) * 0.445), c + V(math.cos(t) * 0.445, 3.66, math.sin(t) * 0.445), 0.04, 0.03, V(math.cos(t), 0, math.sin(t)), bevel=0.006)
    for n in (Z, X): plate("panel_inset", c + Y * 4.12 + n * 0.35, n, 0.52, 0.62, 0.02); corners("bolt_steel", c + Y * 4.12 + n * 0.37, n, 0.46, 0.56, 0.012)
    for i in range(5): plate("robot_dark", c + V(0, 3.94 + i * 0.05, 0.37), Z, 0.34, 0.018, 0.012, bevel=0.003)
    for s in (-1, 1): cyl("cylinder_steel", c + V(s * 0.24, 4.6, 0.18), c + V(s * 0.24, 5.06, 0.18), 0.035, 12); cyl("robot_dark", c + V(s * 0.24, 4.60, 0.18), c + V(s * 0.24, 4.66, 0.18), 0.05, 12)
    box(P, 6.75, 5.08, 0.09, 0.64, 0.07, 0.34, bevel=0.012); cyl("robot_dark", c + V(0.36, 4.35, 0), c + V(0.72, 4.35, 0), 0.13, 20)
    for i in range(7): cyl("robot_dark", c + V(0.44 + i * 0.036, 4.35, 0), c + V(0.452 + i * 0.036, 4.35, 0), 0.15, 20, 0.002)
    box("machine_blue", 7.28, 4.53, 0, 0.15, 0.09, 0.13, bevel=0.012); tube("robot_dark", [V(7.28, 4.56, -0.06), V(7.30, 4.6, -0.3), V(7.0, 4.4, -0.46), V(6.9, 3.8, -0.48), V(7.12, 3.1, -0.46), V(7.17, 2.2, -0.50)], 0.022)
    for s in (-1, 1): beam("cylinder_steel", c + V(s * 0.30, 2.74, 0.26), c + V(s * 0.12, 2.74, 0.10), 0.02, 0.07, bevel=0.004)
    cyl("cylinder_steel", c + V(0.34, 2.80, 0.26), c + V(0.62, 2.80, 0.26), 0.045, 14); cyl("robot_dark", c + V(0.60, 2.80, 0.26), c + V(0.66, 2.80, 0.26), 0.055, 14)
    # ---- batch charger
    x = -5.05
    for z in (1, -1):
        for i in range(4): plate(P, V(x - 0.45 + i * 0.3, 1.0, z * 1.0), Z * z, 0.05, 0.86, 0.04, bevel=0.008)
    cyl("robot_dark", V(x + 0.1, 0.98, 1.06), V(x + 0.1, 0.98, 1.40), 0.15, 20); [cyl("robot_dark", V(x + 0.1, 0.98, 1.12 + i * 0.045), V(x + 0.1, 0.98, 1.135 + i * 0.045), 0.17, 20, 0.002) for i in range(5)]; box("machine_blue", x + 0.1, 1.18, 1.22, 0.16, 0.10, 0.13, bevel=0.012)
    lathe(S, V(x, 2.78, 0), Y, [(0.74, 0), (0.79, 0), (0.79, 0.05), (0.74, 0.05)], 32); bolts("bolt_steel", V(x, 2.83, 0), Y, 0.765, 16, 0.014, 0.012); lathe(S, V(x, 2.10, 0), Y, [(0.25, 0), (0.33, 0), (0.33, 0.04), (0.28, 0.04)], 24)


def forming():
    into("forming_machine"); M, C, G, K = "machine_blue", "cylinder_steel", "section_grey", "robot_dark"
    for j in range(6):
        x = -2.5 + j
        # blank side tower: framed cover, screws, twin cylinders, cooling louvres
        plate(G, V(x, 2.22, -0.525), Z, 0.56, 0.74, 0.016, bevel=0.006); plate("panel_inset", V(x, 2.22, -0.509), Z, 0.44, 0.60, 0.010, bevel=0.004); corners("bolt_steel", V(x, 2.22, -0.509), Z, 0.51, 0.69, 0.011)
        for s in (-1, 1):
            cyl(C, V(x + s * 0.2, 1.20, -0.47), V(x + s * 0.2, 1.62, -0.47), 0.036, 14); cyl(K, V(x + s * 0.2, 1.19, -0.47), V(x + s * 0.2, 1.25, -0.47), 0.050, 14); cyl(K, V(x + s * 0.2, 1.58, -0.47), V(x + s * 0.2, 1.64, -0.47), 0.050, 14); cyl("bolt_steel", V(x + s * 0.2, 1.64, -0.47), V(x + s * 0.2, 1.74, -0.47), 0.014, 8)
            for i in range(9): plate(K, V(x + s * 0.35, 1.45 + i * 0.075, -0.75), X * s, 0.30, 0.022, 0.012, bevel=0.003)
            corners("bolt_steel", V(x + s * 0.35, 1.75, -0.75), X * s, 0.36, 0.86, 0.011)
        box(G, x, 1.25, -0.40, 0.26, 0.20, 0.13, bevel=0.015)                     # wind stack that cools the mould
        for i in range(4): plate(K, V(x - 0.075 + i * 0.05, 1.27, -0.335), Z, 0.018, 0.11, 0.006, bevel=0.002)
        # blow head cylinder: end caps, tie rods, air fittings
        for y in (2.15, 2.52): box(K, x, y + 0.02, 0, 0.145, 0.045, 0.145, bevel=0.010)
        for a in (-1, 1):
            for b in (-1, 1): cyl("bolt_steel", V(x + a * 0.058, 2.17, b * 0.058), V(x + a * 0.058, 2.575, b * 0.058), 0.008, 6)
        cyl(C, V(x + 0.07, 2.21, 0), V(x + 0.11, 2.21, 0), 0.014, 8)
        # section box: cover, gauge, lubrication block
        plate("panel_inset", V(x - 0.02, 0.92, 0.40), Z, 0.50, 0.28, 0.014, bevel=0.005); corners("bolt_steel", V(x - 0.02, 0.92, 0.414), Z, 0.44, 0.22, 0.010)
        cyl(C, V(x - 0.17, 1.0 - 0.05, 0.41), V(x - 0.17, 0.95, 0.445), 0.050, 18); cyl("robot_white", V(x - 0.17, 0.95, 0.44), V(x - 0.17, 0.95, 0.449), 0.040, 18); beam(K, V(x - 0.17, 0.95, 0.451), V(x - 0.145, 0.975, 0.451), 0.006, 0.003, Z, bevel=0.001)
        for i in range(3): cyl("bolt_steel", V(x + 0.02 + i * 0.05, 0.93, 0.414), V(x + 0.02 + i * 0.05, 0.93, 0.440), 0.014, 8)
        # take-out column: clamp rings and its little motor
        for y in (0.98, 1.55): box(K, x + 0.32, y, 0.55, 0.155, 0.045, 0.155, bevel=0.010)
        cyl(K, V(x + 0.32, 1.96, 0.55), V(x + 0.32, 2.12, 0.55), 0.062, 16); cyl("plate_yellow", V(x + 0.32, 2.12, 0.55), V(x + 0.32, 2.135, 0.55), 0.045, 16)
        corners("bolt_steel", V(x + 0.32, 1.85, 0.70), Z, 0.13, 0.15, 0.009)
        # valve block on the gantry, with hoses to the blow head and the tower
        bx = x + 0.5 if j < 5 else x - 0.5 + 0.0
        if j < 5 or True:
            bx = min(bx, 2.95) if j < 5 else 3.0
            plate("robot_white", V(bx, 2.85, -0.60), Z, 0.46 if j < 5 else 0.36, 0.17, 0.05, bevel=0.010); m = 6 if j < 5 else 5
            for i in range(m): q = bx + (i - (m - 1) / 2) * 0.068; plate("valve_blue", V(q, 2.86, -0.55), Z, 0.050, 0.11, 0.045, bevel=0.007); bolt("plate_yellow", V(q, 2.89, -0.505), Z, 0.009, 0.008); cyl(C, V(q, 2.785, -0.575), V(q, 2.755, -0.575), 0.010, 6)
            for i in range(3): q = bx - 0.12 + i * 0.068; e = V(x + 0.09, 2.60 - i * 0.02, -0.05 + i * 0.03); tube(K, [V(q, 2.755, -0.575), V(q - 0.01, 2.62, -0.54), (V(q, 2.64, -0.4) + e) / 2 - Y * 0.10, e, V(x + 0.055, 2.55, -0.03 + i * 0.02)], 0.0095, 6)
        for s in (-1, 1): beam(M, V(x, 2.70, -0.60) + X * s * 0.0, V(x, 2.56, -0.42), 0.05, 0.10, bevel=0.008)
        corners("bolt_steel", V(x, 2.62, 0.0), Z, 0.12, 0.08, 0.009)
        # bed door: hinges, louvres
        for s in (-1, 1): cyl(C, V(x - 0.41, 0.36 + s * 0.15 - 0.03, 0.625), V(x - 0.41, 0.36 + s * 0.15 + 0.03, 0.625), 0.013, 8)
        for i in range(5): plate(K, V(x, 0.20 + i * 0.035, 0.62), Z, 0.40, 0.014, 0.008, bevel=0.002)
    # gantry: cable tray, end plates, gussets, lamps
    beam(C, V(-3.3, 3.04, -0.75), V(3.3, 3.04, -0.75), 0.02, 0.26, bevel=0.004)
    for s in (-1, 1):
        beam(C, V(-3.3, 3.065, -0.75 + s * 0.13), V(3.3, 3.065, -0.75 + s * 0.13), 0.07, 0.012, bevel=0.003)
        plate(M, V(s * 3.35, 2.85, -0.60), Z, 0.30, 0.36, 0.025); corners("bolt_steel", V(s * 3.35, 2.85, -0.575), Z, 0.22, 0.28, 0.018)
        beam(M, V(s * 3.27, 2.35, -0.75), V(s * 2.9, 2.74, -0.75), 0.10, 0.10, bevel=0.012); box(M, s * 3.35, 0.725, -0.75, 0.38, 0.05, 0.38, bevel=0.01); [bolt("bolt_steel", V(s * 3.35 + a * 0.15, 0.75, -0.75 + b * 0.15), Y, 0.018, 0.02) for a in (-1, 1) for b in (-1, 1)]
    for i, (z, r) in enumerate(((-0.83, 0.024), (-0.77, 0.018), (-0.72, 0.022), (-0.67, 0.016))): tube(K if i % 2 else "valve_blue", [V(-3.25, 3.05 + r, z)] + [V(-2.4 + k * 1.1, 3.05 + r + R(0.004), z + R(0.012)) for k in range(5)] + [V(3.25, 3.05 + r, z)], r, 7, 4)
    tube(K, [V(3.25, 3.07, -0.77), V(3.55, 3.05, -0.75), V(3.72, 2.7, -0.70), V(3.74, 2.2, -0.62), V(3.75, 1.9, -0.6)], 0.035, 8)
    # bed: kick plate, levelling feet, lubrication line, end panel
    plate(K, V(0, 0.06, 0.60), Z, 6.2, 0.09, 0.016, bevel=0.004); cyl(C, V(-3.05, 0.655, 0.625), V(3.05, 0.655, 0.625), 0.014, 8)
    for i in range(7): box(K, -3 + i, 0.655, 0.615, 0.04, 0.045, 0.045, bevel=0.005)
    for s in (-1, 1): plate("panel_inset", V(s * 3.2, 0.38, -0.3), X * s, 1.3, 0.42, 0.02); corners("bolt_steel", V(s * 3.22, 0.38, -0.3), X * s, 1.2, 0.34, 0.014)
    # control cabinet: doors, handles, buttons, vents, signal light
    x, z = 3.75, -0.35
    for s in (-1, 1): plate("robot_white", V(x + s * 0.19, 0.62, z), Z, 0.365, 1.05, 0.016, bevel=0.006); plate(K, V(x + s * 0.035, 0.72, z + 0.016), Z, 0.022, 0.16, 0.02, bevel=0.005)
    for i in range(6): plate(K, V(x, 0.18 + i * 0.028, z + 0.016), Z, 0.56, 0.010, 0.006, bevel=0.002)
    for i, m in enumerate(("bin_yellow", "plate_yellow", "bolt_steel", "valve_blue")): cyl(K, V(x - 0.18 + i * 0.12, 1.21, z), V(x - 0.18 + i * 0.12, 1.21, z + 0.012), 0.028, 14); cyl(m, V(x - 0.18 + i * 0.12, 1.21, z + 0.012), V(x - 0.18 + i * 0.12, 1.21, z + 0.028), 0.020, 14)
    for a, b, w, h in ((0, 0.185, 0.58, 0.025), (0, -0.185, 0.58, 0.025), (0.28, 0, 0.025, 0.38), (-0.28, 0, 0.025, 0.38)): plate(K, V(x + a, 1.45 + b, z), Z, w, h, 0.03, bevel=0.006)
    cyl(C, V(4.05, 1.88, -0.75), V(4.05, 2.10, -0.75), 0.016, 10)
    for i, m in enumerate(("bin_yellow", "plate_yellow", "valve_blue")): cyl(m, V(4.05, 2.10 + i * 0.065, -0.75), V(4.05, 2.16 + i * 0.065, -0.75), 0.036, 16)
    into("mould_half")
    for i in range(6): plate("mould_iron", V(0.118, 0.07 + i * 0.052, 0), X, 0.20, 0.022, 0.018, bevel=0.004)
    plate("mould_steel", V(0.118, 0.375, 0), X, 0.09, 0.035, 0.03, bevel=0.005); [bolt("mould_steel", V(0.03 + 0.05, 0.40, s * 0.085), Y, 0.010, 0.010) for s in (-1, 1)]


def fins(c, n, r, count, gap, mat="robot_dark"):                                 # cooling ribs of a motor
    for i in range(count): p = c + n * i * gap; cyl(mat, p, p + n * gap * 0.45, r, 24, 0.002)
def cap(mat, c, n, r, t=0.014, screws=6): cyl(mat, c - n * 0.004, c + n * t, r, 26, 0.005); bolts("bolt_steel", c + n * t, n, r * 0.74, screws, 0.0075, 0.006)


def robots():
    W, K, S = "robot_white", "robot_dark", "bolt_steel"
    into("robot_base")
    for n in (X, -X, Z, -Z): plate("pedestal_blue", V(0, 0.27, 0) + n * 0.31, n, 0.44, 0.32, 0.014, bevel=0.006); corners(S, V(0, 0.27, 0) + n * 0.324, n, 0.38, 0.26, 0.010)
    for a in (-1, 1):
        for b in (-1, 1): cyl(K, V(a * 0.35, 0.036, b * 0.35), V(a * 0.35, 0.044, b * 0.35), 0.034, 14)
    cyl(K, V(0, 0.495, 0), V(0, 0.525, 0), 0.325, 36); bolts(S, V(0, 0.525, 0), Y, 0.312, 16, 0.009, 0.010)
    lathe(W, V(0, 0.60, 0), Y, [(0.298, 0), (0.308, 0.008), (0.308, 0.030), (0.298, 0.038)], 40)
    plate(K, V(-0.27, 0.62, 0), -X, 0.24, 0.15, 0.06, bevel=0.010); [cyl(S, V(-0.33, 0.62, z), V(-0.365, 0.62, z), 0.026, 14) for z in (-0.06, 0.06)]
    for z in (-0.06, 0.06): tube(K, [V(-0.36, 0.62, z), V(-0.45, 0.60, z), V(-0.49, 0.45, z * 1.2), V(-0.48, 0.15, z * 1.4), V(-0.52, 0.03, z * 1.6), V(-0.75, 0.025, z * 1.7)], 0.019, 8)
    plate("robot_accent", V(0.0, 0.645, 0.302), Z, 0.12, 0.045, 0.005, bevel=0.002)
    into("robot_turret")
    lathe(K, V(0, 0.0, 0), Y, [(0.268, 0.012), (0.276, 0.012), (0.276, 0.030), (0.268, 0.030)], 40); bolts(S, V(0, 0.219, 0), Y, 0.245, 14, 0.009, 0.009)
    fins(V(0.18, 0.40, -0.245), -Z, 0.138, 5, 0.020); cap(K, V(0.18, 0.40, -0.35), -Z, 0.105); fins(V(0.18, 0.40, 0.245), Z, 0.118, 6, 0.022); cap(W, V(0.18, 0.40, 0.39), Z, 0.088)
    plate(W, V(-0.05, 0.36, 0), -X, 0.30, 0.22, 0.016, bevel=0.008); corners(S, V(-0.066, 0.36, 0), -X, 0.25, 0.17, 0.008)
    box(K, 0.02, 0.555, 0.10, 0.10, 0.035, 0.09, bevel=0.008); tube(K, [V(-0.20, 0.20, 0.10), V(-0.24, 0.34, 0.11), V(-0.17, 0.50, 0.11), V(0.0, 0.57, 0.10)], 0.018, 8); cyl(S, V(0.10, 0.535, -0.10), V(0.10, 0.565, -0.10), 0.012, 8)
    lathe(S, V(0.10, 0.585, -0.108), Z, [(0.016, 0), (0.028, 0), (0.028, 0.016), (0.016, 0.016), (0.016, 0)], 14)
    into("robot_upper")
    for s in (-1, 1):
        n = Z * s
        plate(W, V(0.53, 0.0, s * 0.10), n, 0.50, 0.13, 0.010, bevel=0.005, up=Y) if s < 0 else plate(W, V(0.53, 0.055, s * 0.10), n, 0.50, 0.035, 0.010, bevel=0.005)
        corners(S, V(0.53, 0.0, s * 0.108), n, 0.46, 0.09, 0.0075)
        cap(K, V(0, 0, s * 0.134), n, 0.095, 0.016, 8); cap(W, V(0, 0, s * 0.150), n, 0.045, 0.010, 0 or 3)
        lathe(K, V(0, 0, s * 0.10), n, [(0.158, 0), (0.166, 0), (0.166, 0.010), (0.158, 0.010)], 36); lathe(K, V(1.05, 0, s * 0.095), n, [(0.128, 0), (0.136, 0), (0.136, 0.010), (0.128, 0.010)], 36)
        for x in (0.215, 0.845): board(W, V(x, 0, s * 0.10), Y, X, 0.17, 0.022, 0.016, bevel=0.005)
    cyl(K, V(1.05, 0, -0.12), V(1.05, 0, -0.27), 0.080, 26); fins(V(1.05, 0, -0.145), -Z, 0.089, 5, 0.020); cap(K, V(1.05, 0, -0.27), -Z, 0.066, 0.012, 4); box(K, 1.05, 0.085, -0.205, 0.075, 0.045, 0.07, bevel=0.007)
    cap(K, V(1.05, 0, 0.124), Z, 0.078, 0.014, 6)
    tube(K, [V(1.02, 0.10, -0.20), V(0.93, 0.155, -0.16), V(0.80, 0.150, -0.06), V(0.55, 0.142, -0.04), V(0.28, 0.142, -0.04), V(0.08, 0.17, -0.05)], 0.013, 8)
    for x in (0.38, 0.68): box(S, x, 0.128, 0.01, 0.022, 0.018, 0.15, bevel=0.004)
    into("robot_fore")
    fins(V(-0.225, 0, 0), X, 0.119, 8, 0.024); cap(K, V(-0.27, 0, 0), -X, 0.086, 0.014, 6); box(K, -0.13, 0.13, 0, 0.11, 0.045, 0.09, bevel=0.008); cyl(S, V(-0.075, 0.13, 0), V(-0.045, 0.13, 0), 0.020, 12)
    tube(K, [V(-0.05, 0.13, 0), V(0.08, 0.145, 0.01), V(0.25, 0.112, 0.025), V(0.60, 0.108, 0.025), V(0.84, 0.112, 0.02), V(0.95, 0.10, 0.06)], 0.015, 8)
    for x in (0.27, 0.62): box(S, x, 0.095, 0.025, 0.020, 0.030, 0.065, bevel=0.004)
    for s in (-1, 1):
        n = Z * s; plate(W, V(0.50, 0, s * 0.08), n, 0.52, 0.10, 0.009, bevel=0.005); corners(S, V(0.50, 0, s * 0.089), n, 0.48, 0.065, 0.0068); plate("robot_accent", V(0.50, 0, s * 0.089), n, 0.16, 0.026, 0.003, bevel=0.001)
        cap(K, V(1.05, 0, s * 0.108), n, 0.062, 0.012, 6); lathe(K, V(1.05, 0, s * 0.082), n, [(0.088, 0), (0.095, 0), (0.095, 0.009), (0.088, 0.009)], 30)
    bolts(S, V(0.095, 0, 0), X, 0.092, 10, 0.0065, 0.007)
    into("robot_wrist")
    lathe(K, V(0, -0.045, 0), -Y, [(0.068, 0), (0.077, 0), (0.077, 0.012), (0.068, 0.012)], 28); lathe(S, V(0, -0.150, 0), -Y, [(0.068, 0), (0.080, 0), (0.080, 0.006), (0.068, 0.006)], 28); bolts(S, V(0, -0.150, 0), Y, 0.073, 8, 0.0055, 0.006)
    for s in (-1, 1): cap(W, V(0, 0, s * 0.080), Z * s, 0.058, 0.010, 6)
    box(K, 0.082, -0.095, 0, 0.026, 0.05, 0.05, bevel=0.006)
    into("gripper_bottles")
    for s in (-1, 1): cyl(S, V(s * 0.09, -0.012, 0.045), V(s * 0.09, 0.012, 0.045), 0.010, 8); tube(K, [V(s * 0.09, 0.01, 0.045), V(s * 0.10, 0.045, 0.06), V(s * 0.17, 0.03, 0.065), V(s * 0.20, -0.03, 0.045)], 0.007, 6); plate("gripper_alu", V(0, -0.055, s * 0.055), Z * s, 0.34, 0.028, 0.010, bevel=0.003)
    for i in range(6): cyl(S, V(-0.15 + i * 0.06, -0.103, 0), V(-0.15 + i * 0.06, -0.116, 0), 0.026, 14, 0.003)
    into("gripper_carton")
    for a in (-1, 1): tube(K, [V(a * 0.05, -0.02, 0.10), V(a * 0.09, 0.03, 0.12), V(a * 0.15, -0.02, 0.12), V(a * 0.15, -0.10, 0.10)], 0.008, 6); [cyl(S, V(a * 0.14, -0.112, b * 0.09), V(a * 0.14, -0.092, b * 0.09), 0.013, 10) for b in (-1, 1)]
    box("valve_blue", 0, -0.035, 0.135, 0.13, 0.05, 0.035, bevel=0.006)


try:
    bpy.ops.wm.read_factory_settings(use_empty=True); furnace(); forming(); robots()
    write({"machine_details": sorted({o for o, _ in sets})}, "machines.blend", {"refractory": (0.38, 0.27, 0.19), "machine_blue": (0.07, 0.14, 0.24), "robot_dark": (0.06, 0.07, 0.08), "plate_yellow": (0.7, 0.45, 0.1)}, log="machines.log")
except Exception: open(os.path.join(HERE, "machines.log"), "w").write(traceback.format_exc())
