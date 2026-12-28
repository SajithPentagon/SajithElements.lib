"""Models the hangar, the jet bridge and the parts of the office tower -> hangar, jet_bridge, bridge_link, office_bay, office_roof, office_door (.glb).

    blender -b --factory-startup --python blender/buildings.py [-- hangar|bridge|office]      (one part only, quicker)
    node scripts/compress-models.mjs hangar jet_bridge bridge_link office_bay office_roof office_door

hangar       origin: middle of the floor; the open front faces -z; 24.8 m clear between the parked doors, 8.6 m under the beam
jet_bridge   origin: ground under the rotunda; the tunnel runs along +x to the cab at x = 20.1; the page stretches it to its stand
bridge_link  the corridor between the terminal and the rotunda, 3.2 m along z, floor at y = 0 of its middle - 1.55
office_bay   one window, 1.5 m wide, facing +z, z = 0 at the edge of the floor, y = 0 at the floor; office_roof: origin middle of the roof
office_door  the entrance, facing +z, z = 0 at the facade
"""
import os, sys, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

CLAD, FRAME, PAN, DARK, ST, GL, LIT, LED, YEL, CONC, WHITE, RUB = "hangar_cladding", "frame_blue_dark", "door_panel", "frame_dark", "stainless", "cab_glass", "lamp_lobby", "lamp_led", "gse_yellow", "concrete_plinth", "bridge_white", "rubber_dark"


def pane(pts, n, lit=0.25): poly(LIT if rnd.random() < lit else GL, pts, (n + V(R(0.010), R(0.012), R(0.010))).normalized(), rnd.uniform(0.80, 1.22))
def ribbed(mat, c, L, U, l, h, pitch=0.42, deep=0.045, tone=0.02):
    """Trapezoid sheet standing on c (middle), facing L x U."""
    N = L.cross(U).normalized(); n = max(1, round(l / pitch)); p = l / n; s = get(mat); prof = [(0, 0), (0.52, 0), (0.62, deep), (0.90, deep), (1.0, 0)]
    for i in range(n):
        k = 1 + R(tone)
        for (a, da), (b, db) in zip(prof, prof[1:]):
            q = (L * (b - a) * p + N * (db - da)).normalized(); nn = q.cross(U).normalized(); x0, x1 = -l / 2 + (i + a) * p, -l / 2 + (i + b) * p
            s.face(*[s.vert(c + L * x + U * y + N * d, nn, k) for x, y, d in ((x0, -h / 2, da), (x1, -h / 2, db), (x1, h / 2, db), (x0, h / 2, da))])


# ------------------------------------------------------------------ hangar
def hangar():
    into("hangar"); HW, WALL, RISE, ZF, ZB, N = 20.0, 7.0, 8.0, -17.0, 17.0, 20
    arc = [V(-HW * math.cos(math.pi * i / N), WALL + RISE * math.sin(math.pi * i / N), 0) for i in range(N + 1)]
    outn = [V(p.x / HW ** 2, (p.y - WALL) / RISE ** 2, 0).normalized() for p in arc]
    at = lambda i, z, d=0.0: arc[i] + outn[i] * d + Z * z
    # roof sheets with standing seams, a translucent strip now and then
    ribs = 38; p = (ZB - ZF) / ribs; s = get(CLAD)
    for r in range(ribs):
        z0 = ZF + r * p; k = 1 + R(0.025); sky = r % 6 == 3
        for a, da, b, db in ((0, 0, 0.80, 0), (0.80, 0, 0.85, 0.075), (0.85, 0.075, 0.95, 0.075), (0.95, 0.075, 1.0, 0)):
            tilt = Z * (-(db - da)) / ((b - a) * p)
            for i in range(N):
                mat = LIT if sky and a == 0 and i in (6, 7, 12, 13) else CLAD; q = get(mat)
                q.face(*[q.vert(at(j, z0 + f * p, d), (outn[j] + tilt).normalized(), k) for j, f, d in ((i, a, da), (i, b, db), (i + 1, b, db), (i + 1, a, da))])
    for i in range(N): s.face(*[s.vert(at(j, z, -0.30), -outn[j], 0.92) for j, z in ((i, ZF), (i, ZB), (i + 1, ZB), (i + 1, ZF))])                                                # lining
    for z in [ZF + 0.9 + k * 5.35 for k in range(7)]:                                                                    # arches of the frame, inside
        for i in range(N): a, b = at(i, z, -0.52), at(i + 1, z, -0.52); beam(FRAME, a, b, 0.40, 0.20, up=(outn[i] + outn[i + 1]).normalized(), bevel=0.02, omit="ulr")
        for x in (-1, 1): box(FRAME, x * (HW - 0.52), WALL / 2, z, 0.40, WALL, 0.24, bevel=0.02, omit="ud")
    for i in range(2, N - 1, 2): beam(FRAME, at(i, ZF + 0.8, -0.38), at(i, ZB - 0.3, -0.38), 0.14, 0.10, up=outn[i], bevel=0.01, omit="lru")
    # side walls: plinth, ribbed sheet, a band of windows, gutter, downpipes, a door
    for e in (-1, 1):
        x = e * HW; n = X * e; L = Y.cross(n)
        box(CONC, x, 0.40, 0, 0.55, 0.9, 34.2, bevel=0.04, seg=8); ribbed(CLAD, V(x, 2.45, 0), L, Y, 34, 3.2); ribbed(CLAD, V(x, 6.45, 0), L, Y, 34, 1.3)
        for i in range(20):
            z0, z1 = -17 + i * 1.7, -17 + (i + 1) * 1.7; pane([V(x + e * 0.02, 4.05, z0), V(x + e * 0.02, 4.05, z1), V(x + e * 0.02, 5.8, z1), V(x + e * 0.02, 5.8, z0)], n); box(DARK, x + e * 0.04, 4.92, z0, 0.10, 1.78, 0.07, bevel=0.012)
        for y in (4.05, 4.92, 5.8): box(DARK, x + e * 0.05, y, 0, 0.12, 0.08, 34, bevel=0.012, seg=8)
        box(ST, x + e * 0.16, 7.08, 0, 0.30, 0.22, 34.4, bevel=0.03, seg=8)
        for z in (-15, -4, 7, 16): cyl(ST, V(x + e * 0.16, 0.3, z), V(x + e * 0.16, 7.0, z), 0.075, 10)
        box(FRAME, x + e * 0.06, 1.95, 11.4, 0.14, 2.25, 1.25, bevel=0.02); box(PAN, x + e * 0.12, 1.92, 11.4, 0.08, 2.06, 1.0, bevel=0.02); box(ST, x + e * 0.19, 1.85, 11.05, 0.05, 0.05, 0.16, bevel=0.01); box(CONC, x + e * 0.75, 0.38, 11.4, 1.0, 0.76, 1.7, bevel=0.03); box(LED, x + e * 0.16, 3.35, 11.4, 0.12, 0.10, 0.5, bevel=0.02)
    x = HW + 1.5; box(CONC, x, 0.1, 2.0, 2.0, 0.2, 5.4, bevel=0.03)                                                     # air handling beside the wall
    for z in (0.7, 3.3):
        box(PAN, x, 1.15, z, 1.35, 1.9, 2.2, bevel=0.04); lathe(DARK, V(x, 2.10, z), Y, [(0.52, 0), (0.52, 0.10), (0.44, 0.10), (0.44, 0.02), (0, 0.02)], 18)
        for k in range(9): plate(DARK, V(x + 0.68, 0.55 + k * 0.15, z), X, 1.8, 0.09, 0.02, bevel=0.005)
        cyl(ST, V(HW, 2.6 + z * 0.1, z), V(x - 0.4, 2.6 + z * 0.1, z), 0.18, 12); cyl(ST, V(x - 0.4, 2.0, z), V(x - 0.4, 2.7 + z * 0.1, z), 0.18, 12)
    # gables: the back closed, the front glazed above the beam; both follow the arch
    top = lambda x: WALL + RISE * math.sqrt(max(0, 1 - (x / HW) ** 2))
    for i in range(24):
        a, b = -HW + i * 40 / 24, -HW + (i + 1) * 40 / 24; m = (a + b) / 2; ya, yb = top(a) - 0.12, top(b) - 0.12
        for f in (0.0, 0.5): x0, x1 = a + f * (b - a), a + (f + 0.5) * (b - a); t0, t1 = top(x0) - 0.1, top(x1) - 0.1; g = get(CLAD); k = 1 + R(0.03); [g.face(*[g.vert(q, n, k) for q in ((V(x0, 0.8, z), V(x1, 0.8, z), V(x1, t1, z), V(x0, t0, z)))]) for z, n in ((ZB, Z), (ZB - 0.25, -Z))]; box(CLAD, x0, (0.8 + t0) / 2, ZB + 0.03, 0.14, max(0.1, t0 - 0.8), 0.07, bevel=0.02, omit="bud")
        x0, x1 = max(a, -18.6), min(b, 18.6)                                                                             # front glazing
        if x1 > x0:
            f0, f1 = top(x0) - 0.9, top(x1) - 0.9
            for y0, y1 in ((9.9, 11.7), (11.7, 13.6), (13.6, 15.2)):
                q = [V(x0, y0, -16.7), V(x1, y0, -16.7), V(x1, max(y0, min(y1, f1)), -16.7), V(x0, max(y0, min(y1, f0)), -16.7)]
                if max(f0, f1) > y0 + 0.02:
                    if q[2] == q[1]: q.pop(1)
                    elif q[3] == q[0]: q.pop(3)
                    pane(q, -Z, 0.35)
            if f0 > 9.95: box(FRAME, x0, (9.9 + f0) / 2, -16.76, 0.09, f0 - 9.9, 0.16, bevel=0.015, omit="f")
    for y in (11.7, 13.6): w = HW * math.sqrt(1 - ((y + 0.9 - WALL) / RISE) ** 2); box(FRAME, 0, y, -16.76, 2 * w, 0.09, 0.14, bevel=0.015, seg=6)
    box(CONC, 0, 0.40, ZB, 40.2, 0.9, 0.55, bevel=0.04, seg=8)
    for x in (-9, 0, 9): pane([V(x - 2.4, 4.2, ZB + 0.12), V(x + 2.4, 4.2, ZB + 0.12), V(x + 2.4, 6.4, ZB + 0.12), V(x - 2.4, 6.4, ZB + 0.12)], Z, 0.6); [box(DARK, x + d, 5.3, ZB + 0.14, 0.09, 2.3, 0.10, bevel=0.015) for d in (-2.4, -0.8, 0.8, 2.4)]; [box(DARK, x, y, ZB + 0.14, 4.9, 0.09, 0.10, bevel=0.015) for y in (4.2, 6.4)]
    # portal: a deep blue arch round the front, legs, the beam that carries the doors
    F = [V(-20.25 * math.cos(math.pi * i / 28), WALL + 8.3 * math.sin(math.pi * i / 28), 0) for i in range(29)]; I = [V(-19.15 * math.cos(math.pi * i / 28), WALL - 0.2 + 7.3 * math.sin(math.pi * i / 28), 0) for i in range(29)]
    fn = [V(p.x / 410, (p.y - WALL) / 69, 0).normalized() for p in F]; g = get(FRAME)
    for i in range(28):
        g.face(*[g.vert(p, -Z) for p in (F[i] + Z * -17.55, F[i + 1] + Z * -17.55, I[i + 1] + Z * -17.55, I[i] + Z * -17.55)]); g.face(*[g.vert(F[j] + Z * z, fn[j]) for j, z in ((i, -17.55), (i, -16.6), (i + 1, -16.6), (i + 1, -17.55))]); g.face(*[g.vert(I[j] + Z * z, -fn[j]) for j, z in ((i, -17.55), (i, -16.6), (i + 1, -16.6), (i + 1, -17.55))])
    for e in (-1, 1): box(FRAME, e * 19.7, WALL / 2, -17.08, 1.10, WALL + 0.1, 0.95, bevel=0.04, seg=3); box(YEL, e * 19.7, 0.75, -17.58, 1.12, 1.4, 0.03, bevel=0.005); [box(DARK, e * 19.7, 0.28 + k * 0.46, -17.60, 1.12, 0.20, 0.02, bevel=0.004) for k in range(3)]
    box(FRAME, 0, 9.25, -16.85, 38.4, 1.3, 0.95, bevel=0.05, seg=10)
    for k in range(3): box(DARK, 0, 8.50, -17.45 - k * 0.42, 42.5, 0.20, 0.13, bevel=0.02, seg=8)                        # three tracks
    box(ST, 0, 8.70, -17.90, 42.7, 0.07, 1.35, bevel=0.02, seg=8); [box(DARK, x, 8.66, -17.85, 0.12, 0.35, 1.2, bevel=0.02) for x in range(-20, 21, 4)]
    # the sliding doors, run open: two leaves a side, windows in the upper part, rollers, warning stripes
    for e in (-1, 1):
        for k, (x, z) in enumerate(((17.2, -17.60), (15.0, -18.10))):
            c = V(e * x, 4.25, z); w, h = 5.2, 8.1
            for sx in (-1, 0, 1): box(DARK, c.x + sx * (w / 2 - 0.09), c.y, z, 0.18, h, 0.24, bevel=0.02)
            for y in (0.22, 3.0, 5.45, 7.35, 8.22): box(DARK, c.x, y, z, w, 0.18, 0.24, bevel=0.02)
            for sx in (-1, 1):
                m = c.x + sx * 1.27
                for y0, y1 in ((0.3, 2.92), (3.08, 5.37), (7.43, 8.15)):
                    for f in (-1, 1): ribbed(PAN, V(m, (y0 + y1) / 2, z + f * 0.05), X * f, Y, 2.36, y1 - y0, 0.30, 0.035)
                for q in (-0.6, 0.6):
                    for f in (-1, 1): pane([V(m + q - 0.57, 5.54, z + f * 0.03), V(m + q + 0.57, 5.54, z + f * 0.03), V(m + q + 0.57, 7.26, z + f * 0.03), V(m + q - 0.57, 7.26, z + f * 0.03)], Z * f, 0.3)
                box(DARK, m, 6.4, z, 0.07, 1.75, 0.14, bevel=0.01)
                cyl(ST, V(m, 0.10, z - 0.09), V(m, 0.10, z + 0.09), 0.11, 12)
            for j in range(9): box(YEL if j % 2 == 0 else DARK, e * (x - 2.6) - e * 0.012, 0.5 + j * 0.3, z, 0.03, 0.29, 0.25, bevel=0.004)
    for z in (-17.45, -17.87, -18.29): box(ST, 0, 0.055, z, 42.5, 0.012, 0.09, bevel=0.003, seg=6)
    # sign, floodlights, ridge vents, conductor
    for w, c in (("LUMEN AIR", V(0, 9.26, -17.36)),): text("sign_white", w, 1.0, 0.12, c, -Z)
    for x in (-15, -9, 9, 15): beam(DARK, V(x, 9.95, -17.2), V(x, 10.2, -18.1), 0.07, 0.07, bevel=0.01); box(DARK, x, 10.18, -18.2, 0.62, 0.13, 0.36, bevel=0.02); box(LED, x, 10.10, -18.2, 0.52, 0.05, 0.28, bevel=0.01)
    for z in (-11, -4, 3, 10): lathe(ST, V(0, 14.9, z), Y, [(0.42, 0), (0.42, 0.45), (0.62, 0.55), (0.66, 0.85), (0.50, 1.05), (0, 1.12)], 18)
    # inside: floor, lines, lamps, benches, racks, a work platform along the back
    box("hangar_floor", 0, -0.025, 0.1, 39.4, 0.15, 33.9, bevel=0.01, seg=6); box(YEL, 0, 0.056, 1, 0.2, 0.012, 30, bevel=0.003); box(YEL, 0, 0.056, 8.5, 10, 0.012, 0.2, bevel=0.003)
    for e in (-1, 1): box(YEL, e * 15.4, 0.056, 0, 0.14, 0.012, 31, bevel=0.003)
    for x in (-9.5, 0, 9.5):
        for z in (-12, -5, 2, 9): y = top(x) - 1.35; box(DARK, x, y + 0.10, z, 1.5, 0.10, 0.62, bevel=0.02); box(LED, x, y + 0.03, z, 1.3, 0.05, 0.50, bevel=0.01); [cyl(DARK, V(x + d, y + 0.12, z), V(x + d, y + 0.95, z), 0.015, 5) for d in (-0.6, 0.6)]
    for e in (-1, 1):
        for i in range(4):
            z = 2.5 + i * 3.4; x = e * 18.3; box(DARK, x, 0.92, z, 0.95, 0.06, 2.6, bevel=0.012); box("machine_blue", x, 0.46, z, 0.85, 0.80, 2.4, bevel=0.02)
            for k in range(3): [box(ST, x - e * 0.44, 0.22 + j * 0.25, z - 0.8 + k * 0.8, 0.02, 0.03, 0.45, bevel=0.004) for j in range(3)]
            box("machine_blue", x + e * 0.38, 1.6, z, 0.06, 1.1, 2.5, bevel=0.01); box(rnd.choice(["carton_print", "gse_yellow", "luggage_red"]), x, 1.10, z + R(0.8), 0.4, 0.3, 0.5, bevel=0.02)
    for x in (-10.5, 10.5):
        for y in (1.3, 2.6): box(ST, x, y, 15.9, 6.0, 0.08, 1.3, bevel=0.01)
        for a in (-3, 0, 3): [box("frame_blue", x + a, 1.65, z, 0.10, 3.2, 0.10, bevel=0.01) for z in (15.3, 16.5)]
        for j in range(6): box(rnd.choice(["kraft", "kraft", "cart_grey", "carton_print"]), x - 2.4 + j * 0.95, 1.34 + 0.32 + (1.3 if j % 2 else 0), 15.9, 0.7 + R(0.1), 0.6, 0.8, bevel=0.02)


# ------------------------------------------------------------------ jet bridge
def tunnel(x0, x1, w, y0, y1, name=WHITE):
    """One telescoping length: ribbed sides, a band of windows, a crowned roof, rails on top."""
    L = x1 - x0; m = (x0 + x1) / 2; box(name, m, y0 + 0.13, 0, L, 0.26, 2 * w, bevel=0.04, seg=5); box(name, m, y1 - 0.12, 0, L, 0.24, 2 * w + 0.06, bevel=0.05, seg=5)
    n = max(2, round(L / 1.45)); p = L / n
    for e in (-1, 1):
        N = Z * e; z = e * (w - 0.05); ribbed(name, V(m, y0 + 0.82, z), Y.cross(N), Y, L, 1.15, 0.36, 0.04, 0.015); ribbed(name, V(m, y1 - 0.42, z), Y.cross(N), Y, L, 0.40, 0.36, 0.04, 0.015)
        for i in range(n): a, b = x0 + i * p, x0 + (i + 1) * p; pane([V(a, y0 + 1.39, z), V(b, y0 + 1.39, z), V(b, y1 - 0.62, z), V(a, y1 - 0.62, z)], N, 0.3); box(DARK, a, (y0 + 1.39 + y1 - 0.62) / 2, z + e * 0.02, 0.07, y1 - y0 - 2.0, 0.07, bevel=0.012)
        for y in (y0 + 1.39, y1 - 0.62): box(DARK, m, y, z + e * 0.03, L, 0.06, 0.08, bevel=0.012, seg=4)
        cyl(ST, V(x0, y1 + 0.16, e * (w - 0.2)), V(x1, y1 + 0.16, e * (w - 0.2)), 0.025, 6); [cyl(ST, V(x0 + (i + 0.5) * L / 4, y1 - 0.02, e * (w - 0.2)), V(x0 + (i + 0.5) * L / 4, y1 + 0.16, e * (w - 0.2)), 0.02, 6) for i in range(4)]
    for x in (x0 + 0.09, x1 - 0.09): [box(FRAME, x, (y0 + y1) / 2, e * (w + 0.01), 0.18, y1 - y0 + 0.06, 0.14, bevel=0.02) for e in (-1, 1)]; box(FRAME, x, y1 + 0.02, 0, 0.18, 0.12, 2 * w + 0.16, bevel=0.02); box(FRAME, x, y0 - 0.02, 0, 0.18, 0.12, 2 * w + 0.16, bevel=0.02)


def bridge():
    into("jet_bridge")
    lathe(CONC, V(0, 0, 0), Y, [(1.35, 0), (1.35, 0.28), (1.25, 0.36), (0, 0.36)], 24); lathe(WHITE, V(0, 0.36, 0), Y, [(0.72, 0), (0.72, 0.08), (0.56, 0.14), (0.56, 1.75), (1.15, 2.0)], 24)
    lathe(FRAME, V(0, 2.32, 0), Y, [(0, 0), (1.80, 0), (1.92, 0.08), (1.92, 0.28), (1.86, 0.32)], 32)
    lathe(WHITE, V(0, 2.6, 0), Y, [(1.86, 0), (1.86, 1.15)], 32); lathe(WHITE, V(0, 5.35, 0), Y, [(1.86, 0), (1.86, 0.50), (2.0, 0.55), (2.0, 0.78), (1.90, 0.84), (0.4, 1.06), (0, 1.06)], 32)
    for i in range(16):
        a, b = math.tau * i / 16, math.tau * (i + 1) / 16; p = lambda t, y: V(math.cos(t) * 1.85, y, math.sin(t) * 1.85); n = p((a + b) / 2, 0).normalized(); pane([p(a, 3.75), p(b, 3.75), p(b, 5.35), p(a, 5.35)], n, 0.3); cyl(DARK, p(a, 3.75), p(a, 5.35), 0.035, 6)
    tunnel(1.75, 11.4, 1.36, 2.75, 5.62); tunnel(10.2, 17.0, 1.55, 2.60, 5.82)
    # cab: round-cornered, with the driver's window, a bellows canopy that meets the aircraft
    for y, h in ((2.50, 0.28), (5.86, 0.22)): box(WHITE, 18.1, y, 0, 2.5, h, 3.5, bevel=0.09)
    for e in (-1, 1):
        N = Z * e; box(WHITE, 18.1, 3.2, e * 1.68, 2.4, 1.25, 0.10, bevel=0.03); box(WHITE, 18.1, 5.5, e * 1.68, 2.4, 0.55, 0.10, bevel=0.03); pane([V(17.0, 3.8, e * 1.70), V(19.2, 3.8, e * 1.70), V(19.2, 5.25, e * 1.70), V(17.0, 5.25, e * 1.70)], N, 0.7)
        for x in (16.95, 18.1, 19.25): box(FRAME, x, 4.2, e * 1.70, 0.12, 3.2, 0.14, bevel=0.02)
        for k in range(9): box(YEL if k % 2 else DARK, 16.95 + (k + 0.5) * 0.27, 2.52, e * 1.765, 0.26, 0.22, 0.03, bevel=0.004)
    for i in range(6):
        x = 19.34 + i * 0.13; g = 1.62 - 0.05 * (i % 2)
        for e in (-1, 1): box(RUB, x, 4.15, e * g, 0.125, 3.1, 0.12, bevel=0.035)
        box(RUB, x, 5.72 - 0.05 * (i % 2), 0, 0.125, 0.12, 2 * g, bevel=0.035)
    box(RUB, 19.75, 2.62, 0, 0.75, 0.14, 3.0, bevel=0.03)
    # drive column: two legs with lifting screws, crossbeams, a steered bogie, lamps
    for e in (-1, 1): box(FRAME, 14.6, 2.0, e * 1.92, 0.46, 3.1, 0.34, bevel=0.04); cyl(ST, V(14.6, 3.5, e * 1.92), V(14.6, 5.0, e * 1.92), 0.11, 14); lathe(DARK, V(14.6, 4.95, e * 1.92), Y, [(0.17, 0), (0.17, 0.30), (0.10, 0.36), (0, 0.36)], 12); box(LED, 14.86, 3.2, e * 1.92, 0.06, 0.16, 0.24, bevel=0.01)
    for y in (0.95, 2.42): box(FRAME, 14.6, y, 0, 0.42, 0.34, 3.7, bevel=0.03)
    for a, b in ((-1, 1), (1, -1)): beam(FRAME, V(14.6, 1.1, a * 1.75), V(14.6, 2.3, b * 1.75), 0.10, 0.08, up=X, bevel=0.01)
    box(DARK, 14.6, 0.62, 0, 0.9, 0.36, 1.5, bevel=0.05)
    for e in (-1, 1): lathe("tyre", V(14.6, 0.46, e * 1.10 - 0.18), Z, [(0.20, 0.02), (0.40, 0), (0.46, 0.06), (0.46, 0.30), (0.40, 0.36), (0.20, 0.34)], 24); lathe(ST, V(14.6, 0.46, e * 1.10 - 0.13 if e < 0 else e * 1.10 + 0.13), Z * e, [(0.22, 0), (0.18, 0.02), (0.08, 0.05), (0, 0.05)], 14); bolts(DARK, V(14.6, 0.46, e * 1.10 + e * 0.15), Z * e, 0.14, 6, 0.018, 0.02)
    # service stair from the cab, cable loops, beacon, stand number
    for i in range(13): y = 2.45 - i * 0.185; x = 17.6 - i * 0.24; box(ST, x, y, 2.35, 0.27, 0.04, 0.85, bevel=0.006)
    box(ST, 18.25, 2.5, 2.35, 1.15, 0.06, 0.9, bevel=0.01)
    for z in (1.92, 2.78): beam(FRAME, V(17.75, 2.38, z), V(14.6, 0.0, z), 0.20, 0.05, bevel=0.01)
    for z in (2.80,):
        cyl(YEL, V(17.7, 3.5, z), V(14.7, 1.15, z), 0.025, 8); cyl(YEL, V(18.8, 3.5, z), V(17.7, 3.5, z), 0.025, 8); cyl(YEL, V(17.7, 3.0, z), V(14.7, 0.65, z), 0.018, 6)
        for k in range(5): p = V(17.7, 3.5, z).lerp(V(14.7, 1.15, z), k / 4); cyl(YEL, p, p - Y * 1.05, 0.022, 6)
        cyl(YEL, V(18.8, 3.5, z), V(18.8, 2.5, z), 0.022, 6)
    for i in range(6): a = 3.0 + i * 1.3; tube(RUB, [V(a, 2.70, 0.9), V(a + 0.35, 2.25, 0.9), V(a + 0.95, 2.25, 0.9), V(a + 1.3, 2.70, 0.9)], 0.035, 6, 3)
    lathe("beacon_red", V(18.1, 5.97, 0), Y, [(0.10, 0), (0.12, 0.03), (0.12, 0.16), (0.07, 0.22), (0, 0.24)], 14)
    into("bridge_link"); tz = 1.55
    for y, h in ((-1.42, 0.26), (1.45, 0.26)): box(WHITE, 0, y, 0, 3.0, h, 3.3, bevel=0.05)
    for e in (-1, 1):
        N = X * e; x = e * 1.42; ribbed(WHITE, V(x, -0.72, 0), Y.cross(N), Y, 3.2, 1.15, 0.36, 0.04, 0.015); ribbed(WHITE, V(x, 1.12, 0), Y.cross(N), Y, 3.2, 0.42, 0.36, 0.04, 0.015)
        for i in range(2): a, b = -1.6 + i * 1.6, i * 1.6; pane([V(x, -0.15, a), V(x, -0.15, b), V(x, 0.92, b), V(x, 0.92, a)], N, 0.4)
        for z in (-1.55, 0, 1.55): box(FRAME if z else DARK, x + e * 0.02, 0, z, 0.12, 3.05 if z else 1.1, 0.14 if z else 0.07, bevel=0.02) if z else box(DARK, x + e * 0.02, 0.38, 0, 0.10, 1.1, 0.07, bevel=0.012)


# ------------------------------------------------------------------ office
def office():
    ALU, SP, PL = "office_alu", "office_panel", "office_plant"; into("office_bay"); H = 3.8                            # glass stands at z = 0.10
    box(ALU, -0.75, 1.62, 0.27, 0.075, H, 0.40, bevel=0.012, omit="bud")                                               # fin
    for x in (-0.665, 0.70): box(ALU, x, 1.72, 0.14, 0.075, 3.30, 0.10, bevel=0.01, omit="budl" if x > 0 else "bud")
    for y, h in ((0.10, 0.10), (0.98, 0.055), (3.33, 0.10)): box(ALU, 0.02, y, 0.14, 1.34, h, 0.10, bevel=0.01, omit="blr")
    for y, h in ((-0.27, 0.46),): plate(SP, V(0.0, y, 0.25), Z, 1.42, h, 0.05, bevel=0.012, omit="b", tone=0.035)
    box(ALU, 0, -0.015, 0.30, 1.5, 0.05, 0.16, bevel=0.01, omit="lrb")
    into("office_shade"); [box(ALU, 0, 2.96 + k * 0.012, 0.34 + k * 0.13, 1.42, 0.030, 0.10, bevel=0.008, omit="lr") for k in range(4)]                    # sun blades
    # ---- roof
    into("office_roof"); W, D = 41.58, 31.02; hw, hd = W / 2, D / 2
    for e in (-1, 1):
        box(SP, 0, 0.50, e * (hd + 0.05), W + 0.6, 1.0, 0.32, bevel=0.03, seg=8); box(SP, e * (hw + 0.05), 0.50, 0, 0.32, 1.0, D + 0.2, bevel=0.03, seg=8)
        box(ALU, 0, 1.03, e * (hd + 0.05), W + 0.72, 0.07, 0.46, bevel=0.015, seg=8); box(ALU, e * (hw + 0.05), 1.03, 0, 0.46, 0.07, D + 0.3, bevel=0.015, seg=8)
    n = 9
    for i in range(n):
        for j in range(7): box("office_deck", -hw + 0.4 + (i + 0.5) * (W - 0.8) / n, 0.11, -hd + 0.4 + (j + 0.5) * (D - 0.8) / 7, (W - 0.8) / n - 0.05, 0.05, (D - 0.8) / 7 - 0.05, bevel=0.012, omit="b", tone=0.05)
    def louvres(c, n_, w, h):
        plate(DARK, c, n_, w, h, 0.03, bevel=0.005)
        for k in range(int(h / 0.17)): plate(PL, c + Y * (-h / 2 + 0.10 + k * 0.17) + n_ * 0.03, n_ + Y * 0.6, w - 0.08, 0.13, 0.02, bevel=0.004, up=Y - n_ * 0.6, omit="")
    # lift and plant house with louvres, door, ladder, roof edge
    x, z = 7.7, 0.55; box(SP, x, 2.0, z, 4.2, 3.8, 13.5, bevel=0.05, seg=4); box(ALU, x, 3.95, z, 4.6, 0.16, 13.9, bevel=0.04, seg=4)
    for zz in (-4.6, -1.2, 5.0): louvres(V(x - 2.11, 2.2, z + zz), -X, 2.4, 2.2); louvres(V(x + 2.11, 2.2, z + zz), X, 2.4, 2.2)
    box("mullion_dark", x - 2.13, 1.25, z + 2.0, 0.08, 2.2, 1.1, bevel=0.015); box(ALU, x - 2.18, 1.22, z + 2.4, 0.05, 0.05, 0.16, bevel=0.01); box(LED, x - 2.2, 2.6, z + 2.0, 0.14, 0.10, 0.5, bevel=0.02)
    for zz in (-6.95, -6.55): cyl(ALU, V(x + zz * 0 - 1.4, 0.1, z - 6.95), V(x - 1.4, 4.9, z - 6.95), 0.025, 6) if zz < -6.9 else cyl(ALU, V(x - 1.0, 0.1, z - 6.95), V(x - 1.0, 4.9, z - 6.95), 0.025, 6)
    for k in range(15): cyl(ALU, V(x - 1.4, 0.4 + k * 0.3, z - 6.95), V(x - 1.0, 0.4 + k * 0.3, z - 6.95), 0.014, 5)
    # chillers with fans
    for i in range(3):
        cx = -9.4 + i * 3.7; box(CONC, cx, 0.2, 0.55, 3.3, 0.18, 5.6, bevel=0.03); box(PL, cx, 1.25, 0.55, 2.9, 1.7, 5.2, bevel=0.05, tone=0.03)
        for e in (-1, 1): louvres(V(cx + e * 1.46, 1.25, 0.55), X * e, 4.6, 1.35)
        for k in range(3): p = V(cx, 2.10, 0.55 + (k - 1) * 1.65); lathe(DARK, p, Y, [(0.76, 0), (0.76, 0.20), (0.68, 0.20), (0.66, 0.03), (0, 0.03)], 22); [beam(PL, p + Y * 0.09, p + Y * 0.09 + V(math.cos(t), 0, math.sin(t)) * 0.62, 0.03, 0.20, bevel=0.005) for t in [j * math.tau / 5 + i for j in range(5)]]; lathe(ALU, p + Y * 0.20, Y, [(0.10, 0), (0.10, 0.05), (0, 0.06)], 10); [cyl(ALU, p + Y * 0.21 + V(math.cos(t), 0, math.sin(t)) * -0.74, p + Y * 0.21 + V(math.cos(t), 0, math.sin(t)) * 0.74, 0.010, 4) for t in (0, 1.047, 2.094)]
    # pipes and ducts between them
    for dz in (-2.7, -2.4): tube(ALU, [V(-11, 0.62, dz - 0.4), V(2.0, 0.62, dz - 0.4), V(5.6, 0.62, dz - 0.4)], 0.09, 8, 2, False)
    for xx in range(-10, 6, 3): box(DARK, xx, 0.34, -2.95, 0.10, 0.5, 0.75, bevel=0.01)
    for zz in (-9.2, 8.6):
        box(PL, 15.6, 0.95, zz, 5.0, 1.5, 2.6, bevel=0.05); louvres(V(18.12, 0.95, zz), X, 1.9, 1.1); [box(ALU, 13.4 + k * 1.1, 0.95, zz + 1.31, 0.9, 1.25, 0.03, bevel=0.01) for k in range(4)]; box(PL, 11.4, 1.0, zz, 3.6, 0.7, 0.9, bevel=0.03); box(PL, 9.4, 1.0, zz * 0.86, 0.9, 0.7, abs(zz) * 0.28 + 1.8, bevel=0.03)
        for k in range(3): box(ALU, 10.2 + k * 1.1, 1.0, zz, 0.05, 0.78, 0.98, bevel=0.01)
        lathe(ALU, V(16.4, 1.7, zz), Y, [(0.32, 0), (0.32, 0.5), (0.48, 0.62), (0.40, 0.80), (0, 0.84)], 16)
    # solar panels, tilted to the south
    for r in range(3):
        for i in range(7):
            c = V(-17.6 + i * 1.75 + 0.6, 0.72, 6.6 + r * 2.9); n_ = V(0, 0.90, 0.43).normalized(); u = V(0, 0.43, -0.90).normalized()
            board("solar_blue", c, X, u, 1.66, 2.05, 0.05, bevel=0.01, tone=0.05); board(ALU, c - n_ * 0.03, X, u, 1.72, 2.11, 0.03, bevel=0.01)
            for k in (-1, 1): cyl(ALU, V(c.x + k * 0.6, 0.12, c.z - 0.8), c + V(k * 0.6, 0, -0.8) + Y * 0.33, 0.02, 5)
        for f in (0,): box(ALU, -11.75, 0.20, 6.6 + r * 2.9 + 0.75, 12.2, 0.05, 0.05, bevel=0.01)
    # rail set back from the edge, dish, mast, access hatch, walkway
    q = [V(-hw + 1.3, 0, -hd + 1.3), V(hw - 1.3, 0, -hd + 1.3), V(hw - 1.3, 0, hd - 1.3), V(-hw + 1.3, 0, hd - 1.3)]
    for a, b in zip(q, q[1:] + q[:1]):
        for h, r in ((1.30, 0.026), (0.85, 0.018)): cyl(ALU, a + Y * h, b + Y * h, r, 6)
        m = round((b - a).length / 2.4); [cyl(ALU, a.lerp(b, k / m) + Y * 0.1, a.lerp(b, k / m) + Y * 1.30, 0.022, 6) for k in range(m)]
    lathe(SP, V(-15.5, 1.35, -9.5), V(-0.5, 0.65, -0.6), [(0, 0), (0.40, 0.05), (0.78, 0.20), (0.95, 0.34), (0.90, 0.30), (0, 0.06)], 24); cyl(ALU, V(-15.4, 0.1, -9.4), V(-15.4, 1.45, -9.4), 0.07, 10); cyl(DARK, V(-15.5, 1.4, -9.5), V(-15.95, 1.98, -10.05), 0.025, 6)
    lathe(ALU, V(7.7, 4.0, -4.6), Y, [(0.10, 0), (0.10, 0.2), (0.045, 0.3), (0.035, 3.0), (0.02, 3.1), (0.015, 5.2), (0, 5.2)], 10); lathe("beacon_red", V(7.7, 7.0, -4.45), Y, [(0.08, 0), (0.10, 0.03), (0.10, 0.18), (0, 0.24)], 12)
    box(SP, -12, 0.45, -9.5, 2.6, 0.7, 2.6, bevel=0.05); poly(GL, [V(-13.1, 0.82, -10.6), V(-13.1, 0.82, -8.4), V(-10.9, 0.82, -8.4), V(-10.9, 0.82, -10.6)], Y); box(SP, -7, 0.45, -9.5, 2.6, 0.7, 2.6, bevel=0.05); poly(GL, [V(-8.1, 0.82, -10.6), V(-8.1, 0.82, -8.4), V(-5.9, 0.82, -8.4), V(-5.9, 0.82, -10.6)], Y)
    for k in range(10): box("office_walk", -1.2 + 0.0 * k, 0.15, -hd + 2.4 + k * 1.02, 1.2, 0.04, 0.98, bevel=0.01, tone=0.06)
    # ---- entrance
    into("office_door"); EW, EH, VD = 10.0, 3.3, 2.2                                                                     # a glazed lobby under a canopy; its panes and what stands inside are in the page
    g = "mullion_dark"
    for i in range(6):
        px = -EW / 2 + i * 2.0
        if i in (2, 3): continue
        box(g, px, EH / 2, VD, 0.09, EH, 0.16, bevel=0.015)
    for y, h in ((0.05, 0.10), (2.62, 0.10), (EH - 0.05, 0.12)):
        for s_ in (-1, 1): box(g, s_ * 3.3, y, VD, 3.4, h, 0.14, bevel=0.015)
        for s_ in (-1, 1): box(g, s_ * EW / 2, y, VD / 2, 0.12, h, VD, bevel=0.015)
    # revolving door
    c = V(0, 0, VD); R0 = 1.42
    lathe(g, c + Y * 2.62, Y, [(0, 0), (R0 + 0.06, 0), (R0 + 0.10, 0.04), (R0 + 0.10, 0.62), (R0 + 0.04, 0.68), (0, 0.70)], 36); lathe(g, c, Y, [(R0 + 0.06, 0), (R0 + 0.06, 0.05), (0, 0.05)], 36); lathe("office_matt", c + Y * 0.052, Y, [(R0 - 0.08, 0), (0, 0.004)], 32); lathe(LED, c + Y * 2.60, Y, [(0, 0), (0.9, 0)], 24)
    for k in range(4): t = 0.45 + k * math.pi / 2; d = V(math.cos(t), 0, math.sin(t)); cyl(g, c + d * 1.32 + Y * 0.05, c + d * 1.32 + Y * 2.62, 0.03, 8); beam(g, c + Y * 0.12, c + d * 1.32 + Y * 0.12, 0.12, 0.05, bevel=0.01); beam(g, c + Y * 2.55, c + d * 1.32 + Y * 2.55, 0.10, 0.05, bevel=0.01); cyl(ALU, c + d * 0.95 + Y * 0.95 + d.cross(Y) * 0.06, c + d * 0.95 + Y * 1.55 + d.cross(Y) * 0.06, 0.018, 8)
    cyl(g, c + Y * 0.05, c + Y * 2.62, 0.045, 12)
    for s_ in (-1, 1):
        for a in (0.95, -0.95): cyl(g, c + V(s_ * R0 * math.cos(a), 0, R0 * math.sin(a)), c + V(s_ * R0 * math.cos(a), 2.62, R0 * math.sin(a)), 0.045, 10)
        # swing doors beside it, with long pulls
        x = s_ * 3.0; [box(g, x + d, 1.33, VD + 0.02, 0.07, 2.5, 0.09, bevel=0.012) for d in (-0.92, 0.92)]      # their leaves: blender/interiors.py
    # canopy: tapered blade on two raking pairs of columns, lit from below
    y = 3.62; box(SP, 0, y + 0.16, 2.4, 12.6, 0.20, 5.4, bevel=0.05, seg=6); box("mullion_dark", 0, y + 0.02, 2.4, 12.2, 0.10, 5.0, bevel=0.03, seg=6); box(ALU, 0, y + 0.17, 5.12, 12.7, 0.34, 0.08, bevel=0.02, seg=6); [box(ALU, s_ * 6.32, y + 0.17, 2.4, 0.08, 0.34, 5.45, bevel=0.02) for s_ in (-1, 1)]
    for i in range(5):
        for zz in (3.2, 4.4): lathe(LED, V(-4.8 + i * 2.4, y - 0.035, zz), Y, [(0, 0), (0.10, 0), (0.12, 0.02)], 14)
    for s_ in (-1, 1):
        lathe(ALU, V(s_ * 5.6, 0.02, 4.2), Y, [(0.24, 0), (0.24, 0.05), (0.13, 0.09), (0.13, 0.10)], 16)
        for d in (-0.55, 0.55): cyl(ALU, V(s_ * 5.6, 0.05, 4.2), V(s_ * 5.6 + d, y, 4.2 + d * 0.4), 0.085, 14)
        cyl(ALU, V(s_ * 4.6, y + 0.3, 4.3), V(s_ * 4.6, 6.3, 0.35), 0.028, 8); lathe(ALU, V(s_ * 4.6, 6.3, 0.22), Z, [(0.11, 0), (0.11, 0.08), (0, 0.12)], 12)
    text("office_sign", "LUMEN HOUSE", 0.62, 0.10, V(0, y + 0.72, 4.95), Z); box(ALU, 0, y + 0.37, 4.95, 6.2, 0.05, 0.12, bevel=0.01)
    box("office_walk", 0, 0.045, 3.9, 8.4, 0.05, 3.0, bevel=0.015); box("office_matt", 0, 0.075, 4.3, 3.6, 0.03, 1.5, bevel=0.008)
    for s_ in (-1, 1): [cyl(ALU, V(s_ * (3.2 + k * 1.1), 0, 6.0), V(s_ * (3.2 + k * 1.1), 0.95, 6.0), 0.07, 12) for k in range(3)]


try:
    bpy.ops.wm.read_factory_settings(use_empty=True); do = ARGS or ["hangar", "bridge", "office"]; [f() for n, f in (("hangar", hangar), ("bridge", bridge), ("office", office)) if n in do]; skip = (GL, LIT, LED, "beacon_red", "sign_white", "office_sign")
    [shade(o, *a, skip) for o, *a in (("hangar", 2.2, 0.55, 16), ("jet_bridge", 1.2, 0.5, 20), ("office_roof", 1.6, 0.5, 20), ("office_door", 1.4, 0.55, 20)) if any(k[0] == o for k in sets)]
    look = {CLAD: (0.42, 0.50, 0.56), PAN: (0.44, 0.50, 0.56), FRAME: (0.06, 0.12, 0.20), DARK: (0.08, 0.10, 0.12), ST: (0.52, 0.58, 0.63), GL: (0.05, 0.09, 0.12), LIT: (0.065, 0.10, 0.12), LED: (1, 0.95, 0.85), YEL: (0.62, 0.40, 0.08), CONC: (0.55, 0.57, 0.58), WHITE: (0.72, 0.68, 0.60), RUB: (0.03, 0.035, 0.04), "tyre": (0.03, 0.03, 0.035), "solar_blue": (0.03, 0.06, 0.14), "mullion_dark": (0.07, 0.09, 0.11), "sign_white": (0.9, 0.9, 0.9), "office_sign": (0.9, 0.9, 0.9), "beacon_red": (0.6, 0.05, 0.03)}
    glow = {LIT: ((1.0, 0.72, 0.38), 0.045), LED: ((1.0, 0.93, 0.80), 0.6), "sign_white": ((0.9, 0.92, 0.95), 0.25), "office_sign": ((0.10, 0.22, 0.45), 0.2), "beacon_red": ((1, 0.05, 0.02), 1.5)}
    files = {"hangar": ["hangar"], "jet_bridge": ["jet_bridge"], "bridge_link": ["bridge_link"], "office_bay": ["office_bay", "office_shade"], "office_roof": ["office_roof"], "office_door": ["office_door"]}
    write({n: o for n, o in files.items() if any(k[0] in o for k in sets)}, "buildings.blend" if len(do) == 3 else "part.blend1", look, glow, "buildings.log", True)
except Exception: open(os.path.join(HERE, "buildings.log"), "w").write(traceback.format_exc())
