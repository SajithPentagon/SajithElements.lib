"""Models the passenger terminal and the control tower -> assets/models/terminal.glb and control_tower.glb.

    blender -b --factory-startup --python blender/airport.py
    node scripts/compress-models.mjs terminal control_tower

Origin: ground, middle of the building; +z is the road side, -z the apron. Vertex colour: tone and soft shade, divided by 1.25.
The jet bridges meet the wall at z = -10.3 .. -11.9, y = 2.6 .. 5.7 (src/airport.js); cars stop at z = 14.5 under the canopy.
"""
import os, sys, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

CON, GL, LIT, MUL, ROOF, ST, BLUE, DARK, PAN = "terminal_concrete", "cab_glass", "lamp_lobby", "mullion_dark", "roof_white", "stainless", "canopy_steel", "frame_dark", "door_panel"


def glass(pts, n, lit=0.3):
    """One pane: some have a lamp on behind them, and no two reflect quite the same."""
    poly(LIT if rnd.random() < lit else GL, pts, (n + V(R(0.010), R(0.012), R(0.010))).normalized(), rnd.uniform(0.80, 1.22))


def terminal():
    into("terminal"); X0, X1, HX, ZW, bay = -32.0, 32.0, 20.0, 10.3, 64 / 24       # ends, end of the high hall, facade, bay
    E, TOP = 14.4, 14.5; arc = lambda z: 11.35 + (TOP - 11.35) * (1 - (z / E) ** 2); nrm = lambda z: V(0, 1, 2 * (TOP - 11.35) * z / E ** 2).normalized()      # roof line
    box("concrete_plinth", 0, -0.05, 0, 66, 0.36, 24.6, bevel=0.04, seg=12); box(CON, 0, 0.36, 0, 64.3, 0.5, 2 * ZW + 0.3, bevel=0.03, seg=24)
    box("concrete_plinth", 0, 0.03, 13.0, 60, 0.20, 2.2, bevel=0.03, seg=12)                                                                          # kerb of the drop-off
    # ---- curtain walls
    for s in (1, -1):
        n = Z * s; z = s * ZW
        for i in range(24):
            a, b = X0 + i * bay, X0 + (i + 1) * bay; hall = (a + b) / 2 < HX; rows = [(0.62, 2.2), (2.2, 4.45), (5.35, 7.6), (7.6, 9.85)]; top = 9.85
            for y0, y1 in rows:
                m = (a + b) / 2
                if s > 0 and any(abs(m - q) < 1.4 for q in (-18.67, 0.0, 18.67)):      # the porches: open to the hall behind
                    if y0 < 1: continue
                    if y0 < 3: y0 = 3.45
                for p, q in ((a, m), (m, b)): glass([V(p, y0, z), V(q, y0, z), V(q, y1, z), V(p, y1, z)], n, 0.36 if y0 > 5 else 0.24)
                box(MUL, m, (y0 + y1) / 2, z + s * 0.02, 0.05, y1 - y0, 0.06, bevel=0.01, omit="b" if s > 0 else "f")
            for k in (0, 1): plate(CON, V(a + bay * (0.25 + k * 0.5), 4.90, z - s * 0.02), n, bay / 2 - 0.03, 0.86, 0.10, bevel=0.015, tone=0.05)       # floor band
            if hall:                                                              # clerestory up to the roof
                y1 = arc(ZW) - 0.35; glass([V(a, 10.25, z), V(b, 10.25, z), V(b, y1, z), V(a, y1, z)], n, 0.5); plate(CON, V(m, 10.05, z - s * 0.02), n, bay - 0.03, 0.40, 0.10, bevel=0.015, tone=0.05)
            else: plate(CON, V(m, 10.42, z - s * 0.02), n, bay - 0.03, 1.12, 0.10, bevel=0.015, tone=0.05)
        for y in (0.64, 2.2, 4.43, 5.37, 7.6, 9.83):
            for u, v in (((-32, -21.33), (-16.0, -2.67), (2.67, 16.0), (21.33, 32)) if s > 0 and y < 3 else ((-32, 32),)): box(MUL, (u + v) / 2, y, z + s * 0.05, v - u, 0.07, 0.12, bevel=0.015, seg=max(4, round((v - u) / 2.67)))
        for i in range(25):                                                       # fins
            x = X0 + i * bay; y0 = 3.47 if s > 0 and i in (5, 12, 19) else 0.6; h = (arc(ZW) - 0.35 if x < HX + 0.1 else 10.9) - y0; box(ST, x, y0 + h / 2, z + s * 0.17, 0.09, h, 0.34, bevel=0.02, seg=6)
    # ---- end walls: panels of cast stone, a tall window, louvres
    for s in (1, -1):
        n = X * s; x = s * 32.0
        for r in range(6):
            y0 = 0.62 + r * 1.73
            for c in range(8):
                zc = -ZW + 0.10 + (c + 0.5) * (2 * ZW - 0.2) / 8
                if c in (3, 4) and 1 <= r <= 4:
                    glass([V(x, y0, zc - 1.27), V(x, y0, zc + 1.27), V(x, y0 + 1.73, zc + 1.27), V(x, y0 + 1.73, zc - 1.27)], n, 0.3); box(MUL, x + s * 0.03, y0, zc, 0.08, 0.07, 2.55, bevel=0.015); box(MUL, x + s * 0.03, y0 + 0.86, zc - 1.27, 0.10, 1.73, 0.07, bevel=0.015); continue
                plate(CON, V(x - s * 0.02, y0 + 0.865, zc), n, 2.52, 1.70, 0.12, bevel=0.02, tone=0.07)
                if r == 0 and c in (1, 6): [plate(MUL, V(x + s * 0.10, y0 + 0.35 + k * 0.14, zc), n + Y * 0.6, 1.8, 0.10, 0.02, bevel=0.004, up=Y - n * 0.6, omit="") for k in range(8)]
        for z in (-ZW, ZW): box(CON, x, 5.75, z, 0.55, 10.4, 0.55, bevel=0.05, seg=5)
        plate(CON, V(x - s * 0.02, 10.98 if s > 0 else 11.0, 0), n, 2 * ZW, 0.24, 0.2, bevel=0.03)
    # gables of the high hall
    for x, s in ((X0, -1), (HX, 1)):
        n = X * s; N = 16
        for i in range(N):
            a, b = (-ZW + 2 * ZW * (i + k) / N for k in (0, 1)); glass([V(x, 11.05, a), V(x, 11.05, b), V(x, arc(b) - 0.3, b), V(x, arc(a) - 0.3, a)], n, 0.5)
            box(MUL, x + s * 0.05, (11.05 + arc(a) - 0.3) / 2, a, 0.14, arc(a) - 11.35, 0.08, bevel=0.015)
        beam(ST, V(x + s * 0.05, 11.08, -ZW), V(x + s * 0.05, 11.08, ZW), 0.16, 0.2, bevel=0.02, seg=6)
    # ---- the big roof: one shallow curve, standing seams, skylights, deep eaves on tapered ribs
    A, C = X0 - 1.6, HX + 1.4; zs = [-E + 2 * E * i / 28 for i in range(29)]; sky = [A + 4.6 + i * 6.35 for i in range(8)]; SW, SZ = 1.5, 6.0; T = 0.38
    line = lambda x, off, r=zs: [V(x, arc(z), z) + nrm(z) * off for z in r]; ns = [nrm(z) for z in zs]
    cuts = sorted([A, C] + [v for c in sky for v in (c - SW / 2, c + SW / 2)])
    for a, b in zip(cuts, cuts[1:]):
        if any(abs((a + b) / 2 - c) < 0.01 for c in sky):
            for lo, hi in ((-E, -SZ), (SZ, E)):
                q = [z for z in zs if lo - 1e-6 <= z <= hi + 1e-6]; q = sorted(set(q + [lo, hi])); sheet(ROOF, line(a, 0, q), line(b, 0, q), [nrm(z) for z in q])
            q = [-SZ + 2 * SZ * i / 8 for i in range(9)]
            for u, v in zip(q, q[1:]):
                p = [V(a, arc(u), u), V(b, arc(u), u), V(b, arc(v), v), V(a, arc(v), v)]; m = nrm((u + v) / 2); glass([t + m * 0.17 for t in p], m, 0.55); beam(MUL, V(a, arc(u), u) + nrm(u) * 0.19, V(b, arc(u), u) + nrm(u) * 0.19, 0.06, 0.08, nrm(u), bevel=0.012)
                for x in (a, b): beam(ST, V(x, arc(u), u) + nrm(u) * 0.10, V(x, arc(v), v) + nrm(v) * 0.10, 0.24, 0.13, m, bevel=0.02)
            for z in (-SZ, SZ): beam(ST, V(a - 0.06, arc(z), z) + nrm(z) * 0.10, V(b + 0.06, arc(z), z) + nrm(z) * 0.10, 0.24, 0.13, nrm(z), bevel=0.02)
        else: sheet(ROOF, line(a, 0), line(b, 0), ns)
    sheet(CON, line(A, -T), line(C, -T), [-n for n in ns])
    seams = [A + 0.55 + i * 0.635 for i in range(int((C - A - 0.6) / 0.635))]
    for x in seams:
        for lo, hi in (((-E, -SZ), (SZ, E)) if any(abs(x - c) < SW / 2 + 0.12 for c in sky) else ((-E, E),)):
            q = [lo + (hi - lo) * i / (6 if hi - lo < 20 else 12) for i in range(7 if hi - lo < 20 else 13)]
            for u, v in zip(q, q[1:]): beam(ROOF, V(x, arc(u), u) + nrm(u) * 0.03, V(x, arc(v), v) + nrm(v) * 0.03, 0.075, 0.045, nrm((u + v) / 2), bevel=0.012, omit="lrd" if True else "", k=1.08)
    for z in (-E, E): c = V((A + C) / 2, arc(z), z) - nrm(z) * T / 2; board(ROOF, c + nrm(z) * 0.03, X, nrm(z), C - A + 0.1, T + 0.12, 0.12, bevel=0.03, seg=20); s = 1 if z > 0 else -1; beam(ST, V(A, arc(z) + 0.02, z + s * 0.17), V(C, arc(z) + 0.02, z + s * 0.17), 0.16, 0.20, bevel=0.03, seg=16)      # edge and gutter
    for x in (A, C):
        for u, v in zip(zs[::2], zs[2::2]): beam(ROOF, V(x, arc(u), u) - nrm(u) * T / 2, V(x, arc(v), v) - nrm(v) * T / 2, T + 0.10, 0.14, nrm((u + v) / 2), bevel=0.03)
    for i in range(11):
        x = X0 + i * bay * 2
        if x > HX + 0.2: break
        for s in (1, -1):
            q = [ZW + 0.1 + k * (E - ZW - 0.5) / 3 for k in range(4)]
            for k, (u, v) in enumerate(zip(q, q[1:])): h = 0.62 - k * 0.15; beam(ST, V(x, arc(u) - T - h / 2 + 0.05, s * u), V(x, arc(v) - T - h / 2 + 0.10, s * v), h, 0.14, bevel=0.025)
            beam(ST, V(x, 9.2, s * (ZW + 0.3)), V(x, arc(12.6) - T - 0.2, s * 12.6), 0.12, 0.12, bevel=0.03)
    for i in range(5): x = A + 7.8 + i * 9.5; lathe(ST, V(x, arc(9) - 0.05, -9.0), Y, [(0.42, 0), (0.42, 0.45), (0.62, 0.50), (0.62, 0.68), (0.30, 0.86), (0, 0.86)], 18)     # vents
    for z in (-7.6, 7.6): [box(ST, A + 1.4 + i * 4.1, arc(z) + 0.18, z, 0.05, 0.36, 0.05, bevel=0.01) for i in range(13)]; beam(ST, V(A + 1.4, arc(z) + 0.36, z), V(A + 1.4 + 12 * 4.1, arc(z) + 0.36, z), 0.03, 0.03, bevel=0.008)      # safety line
    # ---- flat roof of the service end, with its plant
    box(ROOF, 26.7, 11.02, 0, 11.6, 0.16, 21.6, bevel=0.02, seg=4)
    for z in (-10.75, 10.75): box(CON, 26.5, 11.42, z, 12.0, 0.95, 0.28, bevel=0.03, seg=5); box(ST, 26.5, 11.92, z, 12.1, 0.06, 0.40, bevel=0.015, seg=5)
    box(CON, 32.3, 11.42, 0, 0.28, 0.95, 21.8, bevel=0.03, seg=1); box(ST, 32.3, 11.92, 0, 0.40, 0.06, 21.9, bevel=0.015)
    for x, z, w, d in ((25.2, -5.6, 4.4, 2.6), (25.2, 5.2, 4.4, 2.6), (29.6, 0.0, 2.6, 4.0)):
        box(DARK, x, 11.2, z, w - 0.3, 0.24, d - 0.3, bevel=0.02); box(PAN, x, 12.1, z, w, 1.55, d, bevel=0.05); long = w > d
        for s in (1, -1):
            for k in range(8): plate(DARK, V(x, 11.55 + k * 0.15, z + s * d / 2), Z * s, w - 0.5, 0.05, 0.02, bevel=0.006)
        for k in (-1, 1):
            c = V(x + (k * w / 4 if long else 0), 12.87, z + (0 if long else k * d / 4)); lathe(DARK, c, Y, [(0.82, 0), (0.88, 0.05), (0.88, 0.26), (0.78, 0.26), (0.72, 0.10), (0, 0.10)], 24); [beam(ST, c + Y * 0.27 - V(math.cos(t), 0, math.sin(t)) * 0.84, c + Y * 0.27 + V(math.cos(t), 0, math.sin(t)) * 0.84, 0.02, 0.03, bevel=0.005) for t in (0, 0.785, 1.571, 2.356)]; cyl(DARK, c + Y * 0.1, c + Y * 0.24, 0.16, 12)
    for a, b in ((V(25.2, 11.5, -4.2), V(25.2, 11.5, 3.8)), (V(25.2, 11.5, 0), V(28.4, 11.5, 0))): beam(ST, a, b, 0.55, 0.7, bevel=0.03, seg=3)
    for k in range(4): box(ST, 25.2, 11.5, -3.2 + k * 2.1, 0.78, 0.63, 0.06, bevel=0.01)
    lathe(ST, V(21.9, 11.1, -8.6), Y, [(0.05, 0), (0.05, 3.4), (0, 3.4)], 10); lathe(PAN, V(21.9, 12.9, -8.35), V(0, 0.5, -1), [(0, 0), (0.35, 0.06), (0.62, 0.22), (0.66, 0.30), (0.6, 0.26), (0, 0.08)], 22)      # dish
    # ---- canopy over the drop-off
    y = 5.35; Zc = 14.6
    box(BLUE, 0, y, 18.0, 56.4, 0.62, 0.16, bevel=0.04, seg=20); box(BLUE, -28.1, y, Zc, 0.16, 0.62, 6.8, bevel=0.04, seg=3); box(BLUE, 28.1, y, Zc, 0.16, 0.62, 6.8, bevel=0.04, seg=3)
    for i in range(21):
        a = -28 + i * 2.8; beam(ST, V(a, y - 0.12, 11.0), V(a, y - 0.05, 17.9), 0.26, 0.11, bevel=0.02, seg=2)
        if i < 20:
            for k in range(3): u, v = 11.1 + k * 2.28, 11.1 + (k + 1) * 2.28 - 0.06; glassy = k == 1; poly(GL if glassy else ROOF, [V(a + 0.05, y + 0.10, v), V(a + 2.75, y + 0.10, v), V(a + 2.75, y + 0.10, u), V(a + 0.05, y + 0.10, u)], Y, rnd.uniform(0.95, 1.05)); poly(CON, [V(a + 0.05, y + 0.02, u), V(a + 2.75, y + 0.02, u), V(a + 2.75, y + 0.02, v), V(a + 0.05, y + 0.02, v)], -Y)
            if i % 2: box("lamp_led", a + 1.4, y - 0.02, 14.6, 1.2, 0.05, 0.16, bevel=0.01)
    for z in (12.6, 17.3): box(ST, 0, y - 0.26, z, 56, 0.14, 0.12, bevel=0.02, seg=20)
    for i in range(7):                                                            # columns that branch
        x = -25.2 + i * 8.4; b = V(x, 0, 17.3); lathe(CON, b, Y, [(0.42, 0), (0.42, 0.55), (0.36, 0.62), (0, 0.62)], 20); cyl(ST, b + Y * 0.6, b + Y * 3.3, 0.16, 18); lathe(DARK, b + Y * 3.2, Y, [(0.17, 0), (0.22, 0.06), (0.22, 0.20), (0.17, 0.26)], 18)
        for dx, dz in ((-2.3, 0), (2.3, 0), (0, -3.4)): tube(ST, [b + Y * 3.3, b + V(dx * 0.35, 4.1, dz * 0.35), b + V(dx, y - 0.30, dz)], 0.075, 10, 4)
    text("sign_blue", "LUMEN AIRPORT", 1.55, 0.22, V(0, 6.75, 18.0), Z)
    for x in (-8.2, -4.1, 0, 4.1, 8.2): box(DARK, x, 5.86, 18.0, 0.08, 0.5, 0.08, bevel=0.01)
    box(DARK, 0, 5.98, 17.96, 17.6, 0.08, 0.08, bevel=0.015, seg=4)
    # ---- entrances: glazed porches with sliding doors; kerb furniture
    for x in (-18.67, 0.0, 18.67):
        z = 11.7
        box(ST, x, 3.32, z - 0.65, 5.6, 0.30, 1.7, bevel=0.04, seg=2); [box(ST, x + a, 1.72, z + 0.10, 0.16, 3.05, 0.16, bevel=0.03) for a in (-2.7, -1.35, 1.35, 2.7)]
        for a, b in ((-2.62, -1.43), (1.43, 2.62)): poly("porch_glass", [V(x + a, 0.24, z + 0.08), V(x + b, 0.24, z + 0.08), V(x + b, 3.17, z + 0.08), V(x + a, 3.17, z + 0.08)], Z, 1.1); box(MUL, x + (a + b) / 2, 1.05, z + 0.10, b - a, 0.05, 0.05, bevel=0.01)
        for s in (-1, 1): poly("porch_glass", [V(x + s * 2.7, 0.24, 10.3), V(x + s * 2.7, 0.24, z + 0.1), V(x + s * 2.7, 3.2, z + 0.1), V(x + s * 2.7, 3.2, 10.3)], X * s)      # the leaves between them slide (blender/interiors.py)
        plate("sign_blue", V(x, 3.32, z + 0.20), Z, 2.0, 0.20, 0.03)
    for i in range(22):
        x = -27.3 + i * 2.6
        cyl(ST, V(x, 0.12, 13.85), V(x, 0.98, 13.85), 0.085, 14, 0.02); cyl("gse_yellow", V(x, 0.80, 13.85), V(x, 0.88, 13.85), 0.090, 14)
    for x in (-11, -7.5, 7.5, 11):
        for k in range(4): box("cabin_white", x, 0.60, 12.45 + k * 0.13, 2.0, 0.05, 0.11, bevel=0.012)
        for a in (-0.8, 0.8): box(DARK, x + a, 0.35, 12.65, 0.08, 0.46, 0.44, bevel=0.015)
    # ---- apron side: roller doors, lamps, gate signs, bumpers, stair door
    for i, x in enumerate((-26.67, -21.33, -5.33, 5.33, 21.33, 26.67)):
        z = -10.42; box(DARK, x, 2.15, z, 4.3, 3.5, 0.10, bevel=0.02)
        for k in range(12): plate(PAN, V(x, 0.62 + k * 0.265, z - 0.05), -Z, 3.9, 0.25, 0.05, bevel=0.02, tone=0.03)
        for s in (-1, 1): cyl("gse_yellow", V(x + s * 2.4, 0, -11.3), V(x + s * 2.4, 1.1, -11.3), 0.12, 14, 0.03); cyl(DARK, V(x + s * 2.4, 0.55, -11.3), V(x + s * 2.4, 0.75, -11.3), 0.124, 14)
        beam(DARK, V(x, 4.62, -10.45), V(x, 4.62, -11.05), 0.06, 0.06, bevel=0.01); box("lamp_led", x, 4.55, -11.1, 0.9, 0.08, 0.22, bevel=0.02); box(DARK, x, 4.62, -11.1, 1.0, 0.07, 0.30, bevel=0.02)
    for i, x in enumerate((-18, 0, 18)): box("gse_yellow", x, 8.72, -10.80, 2.3, 1.15, 0.16, bevel=0.03); text(DARK, f"A{i + 1}", 0.72, 0.05, V(x, 8.72, -10.90), -Z); [box(DARK, x + s * 0.8, 8.72, -10.62, 0.08, 0.08, 0.3, bevel=0.01) for s in (-1, 1)]
    for x in (-31.6, -10.67, 10.67, 31.6): tube(ST, [V(x + 0.35, 11.1, -10.62), V(x + 0.35, 6, -10.62), V(x + 0.35, 0.1, -10.62)], 0.07, 10, smooth=False)


def tower():
    into("control_tower"); T, G = "tower_concrete", "cab_glass"; oct_ = lambda r, y, i, turn=0.5: V(math.cos(math.tau * (i + turn) / 8) * r, y, math.sin(math.tau * (i + turn) / 8) * r)
    rad = lambda y: 2.25 + 0.85 * (1 - min(1, y / 13)) ** 2                          # shaft: cast in lifts, with a groove between them
    lifts = [0.0] + [3.9 + i * 1.95 for i in range(10)]
    for a, b in zip(lifts, lifts[1:]): lathe(T, V(0, a, 0), Y, [(rad(a) - 0.05, 0), (rad(a), 0.05)] + [(rad(a + (b - a) * k / 3), (b - a) * k / 3) for k in (1, 2)] + [(rad(b), b - a - 0.05), (rad(b) - 0.05, b - a)], 32, tone=0.04)
    for t in range(8):                                                            # ribs
        d = V(math.cos(math.tau * (t + 0.5) / 8), 0, math.sin(math.tau * (t + 0.5) / 8)); ys = [0.0, 3, 6, 9, 13, 17, 21.4]
        for a, b in zip(ys, ys[1:]): beam(T, d * (rad(a) + 0.04) + Y * a, d * (rad(b) + 0.04) + Y * b, 0.24, 0.42, d, bevel=0.05)
    for s, lit in ((1, 0.45), (-1, 0.35)):                                           # the stair window, front and back
        for i in range(17):
            y = 4.4 + i * 0.98; r0, r1 = rad(y) + 0.07, rad(y + 0.98) + 0.07; glass([V(-0.55, y, s * r0), V(0.55, y, s * r0), V(0.55, y + 0.98, s * r1), V(-0.55, y + 0.98, s * r1)], Z * s, lit); box(MUL, 0, y, s * (r0 + 0.02), 1.2, 0.07, 0.10, bevel=0.015)
        for x in (-0.6, 0.6): beam(T, V(x, 4.2, s * (rad(4.2) + 0.05)), V(x, 21.2, s * (rad(21.2) + 0.05)), 0.24, 0.16, Z, bevel=0.03, seg=8)
        box(T, 0, 21.25, s * (rad(21) + 0.05), 1.36, 0.22, 0.28, bevel=0.03); box(T, 0, 4.25, s * (rad(4.2) + 0.07), 1.36, 0.22, 0.30, bevel=0.03)
    # ---- equipment block at the foot
    for x in (-1, 1):
        box(T, x * 3.9, 1.75, 0, 4.6, 3.5, 6.4, bevel=0.05, seg=3); box(ST, x * 3.9, 3.56, 0, 4.8, 0.12, 6.6, bevel=0.03); box(T, x * 3.9, 3.72, 0, 4.4, 0.22, 6.2, bevel=0.03)
        for s in (-1, 1):
            n = Z * s
            for k in range(3): plate(T, V(x * 3.9 + (k - 1) * 1.45, 1.75, s * 3.2), n, 1.40, 3.1, 0.05, bevel=0.02, tone=0.05)
            for k in range(9): plate(DARK, V(x * 3.9 + 1.45 * x, 1.0 + k * 0.16, s * 3.26), n + Y * 0.5, 1.05, 0.11, 0.02, bevel=0.004, up=Y - n * 0.5, omit="")
        glass([V(x * 6.215, 1.2, -1.6), V(x * 6.215, 1.2, 1.6), V(x * 6.215, 2.4, 1.6), V(x * 6.215, 2.4, -1.6)], X * x, 1.0); [box(MUL, x * 6.23, y, 0, 0.08, 0.08, 3.3, bevel=0.015) for y in (1.2, 2.4)]; [box(MUL, x * 6.23, 1.8, z, 0.08, 1.2, 0.07, bevel=0.015) for z in (-1.6, -0.53, 0.53, 1.6)]
    box(PAN, 4.6, 4.35, -1.2, 2.0, 1.05, 1.5, bevel=0.04); lathe(DARK, V(4.6, 4.88, -1.2), Y, [(0.55, 0), (0.6, 0.04), (0.6, 0.18), (0.52, 0.18), (0.48, 0.06), (0, 0.06)], 20); [plate(DARK, V(4.6, 4.05 + k * 0.12, -0.45), Z, 1.6, 0.04, 0.015, bevel=0.005) for k in range(6)]
    box(DARK, 0, 1.25, 3.32, 1.7, 2.5, 0.16, bevel=0.03); [poly(LIT, [V(a, 0.15, 3.41), V(a + 0.72, 0.15, 3.41), V(a + 0.72, 2.35, 3.41), V(a, 2.35, 3.41)], Z) for a in (-0.76, 0.04)]; box(T, 0, 1.5, 2.95, 3.4, 3.0, 0.6, bevel=0.03); box(BLUE, 0, 2.75, 4.0, 2.8, 0.14, 1.5, bevel=0.03); box("lamp_led", 0, 2.66, 3.9, 0.8, 0.04, 0.2, bevel=0.01); box("concrete_plinth", 0, 0.07, 4.2, 2.8, 0.14, 1.8, bevel=0.03)
    # ---- head: brackets, equipment floor, gallery
    for i in range(16):
        t = math.tau * i / 16; d = V(math.cos(t), 0, math.sin(t))
        for a, b in (((2.25, 19.9), (2.65, 20.9)), ((2.65, 20.9), (3.55, 21.7))): beam(T, d * a[0] + Y * a[1], d * b[0] + Y * b[1], 0.35, 0.16, d, bevel=0.03)
    lathe(T, V(0, 21.45, 0), Y, [(2.2, 0), (3.70, 0.10), (3.80, 0.2), (3.80, 0.5), (3.70, 0.58)], 8, turn=math.tau / 16); lathe(T, V(0, 24.05, 0), Y, [(3.60, 0), (4.70, 0.05), (4.78, 0.13), (4.78, 0.42), (4.70, 0.5), (0, 0.5)], 8, turn=math.tau / 16)
    for i in range(8):
        a, b = oct_(3.55, 0, i), oct_(3.55, 0, i + 1); n = ((a + b) / 2).normalized(); L = (b - a).normalized(); m = (a + b) / 2; w = (b - a).length
        board(PAN, m + Y * 23.05, L, Y, w - 0.02, 2.1, 0.10, bevel=0.02, tone=0.03)
        for k in range(8): plate(DARK, m + Y * (22.45 + k * 0.16) + n * 0.05, n + Y * 0.5, w * 0.62, 0.11, 0.02, bevel=0.004, up=Y - n * 0.5, omit="")
        cyl(T, a + Y * 22.0, a + Y * 24.1, 0.13, 10)
        # gallery rail
        a, b = oct_(4.62, 24.55, i), oct_(4.62, 24.55, i + 1)
        for h, r in ((1.08, 0.035), (0.72, 0.018), (0.38, 0.018)): cyl(ST, a + Y * h, b + Y * h, r, 8)
        beam(ST, a + Y * 0.08, b + Y * 0.08, 0.16, 0.02, bevel=0.004)
        for k in range(4): p = a.lerp(b, k / 4); cyl(ST, p, p + Y * 1.08, 0.026, 8)
        # ---- cab: glass leaning out, so nothing mirrors in it
        lo, hi, y0, y1, ym = 3.45, 4.15, 25.25, 28.15, 27.35; at = lambda k, y: oct_(lo + (hi - lo) * (y - y0) / (y1 - y0), y, i).lerp(oct_(lo + (hi - lo) * (y - y0) / (y1 - y0), y, i + 1), k)
        board(PAN, (oct_(3.42, 24.9, i) + oct_(3.42, 24.9, i + 1)) / 2, L, Y, (oct_(3.42, 0, i) - oct_(3.42, 0, i + 1)).length, 0.75, 0.10, bevel=0.02)
        tilt = (n * (y1 - y0) - Y * (hi - lo) * math.cos(math.pi / 8)).normalized()
        for k in (0, 1):
            for p, q in ((y0, ym), (ym, y1)): poly(G, [at(k / 2, p), at((k + 1) / 2, p), at((k + 1) / 2, q), at(k / 2, q)], tilt, rnd.uniform(0.9, 1.25))
        beam(DARK, at(0, y0), at(0, y1), 0.17, 0.17, n, bevel=0.03); beam(DARK, at(0.5, y0) + tilt * 0.01, at(0.5, y1) + tilt * 0.01, 0.09, 0.07, tilt, bevel=0.015)
        for y, h in ((y0, 0.14), (ym, 0.06), (y1, 0.16)): beam(DARK if y != y0 else ST, at(0, y) + tilt * 0.02, at(1, y) + tilt * 0.02, h, 0.12, bevel=0.02)
        # roof edge, sun visor, lamp
        a, b = oct_(4.95, 28.42, i), oct_(4.95, 28.42, i + 1); beam(ROOF, a, b, 0.42, 0.12, bevel=0.04); a, b = oct_(4.45, 28.75, i), oct_(4.45, 28.75, i + 1); beam(ST, a + Y * 0.45, b + Y * 0.45, 0.05, 0.05, bevel=0.01); [cyl(ST, a.lerp(b, k / 2), a.lerp(b, k / 2) + Y * 0.46, 0.02, 6) for k in (0, 1)]
    lathe(CON, V(0, 28.22, 0), Y, [(3.9, 0), (4.95, 0)], 8, turn=math.tau / 16); lathe(ROOF, V(0, 28.6, 0), Y, [(4.98, 0), (4.6, 0.10), (1.3, 0.42), (0, 0.42)], 8, turn=math.tau / 16)
    # ---- on the roof: mast, whips, dish, box, red beacon (its place is used by the page's lights)
    lathe(ROOF, V(0, 29.0, 0), Y, [(1.15, 0), (1.15, 1.1), (1.0, 1.25), (0, 1.3)], 20)
    m = [V(math.cos(t) * 0.26, 0, math.sin(t) * 0.26) for t in (0, 2.094, 4.189)]
    for i in range(3):
        a, b = m[i], m[(i + 1) % 3]; cyl(ST, a + Y * 30.2, a * 0.5 + Y * 34.3, 0.032, 8)
        for k in range(7): u = lambda p, y: p * (1 - 0.5 * (y - 30.2) / 4.1) + Y * y; y = 30.4 + k * 0.56; cyl(ST, u(a, y), u(b, y + 0.5), 0.014, 6)
    cyl(ST, V(0, 34.2, 0), V(0, 34.72, 0), 0.05, 10); lathe("beacon_red", V(0, 34.70, 0), Y, [(0.16, 0), (0.20, 0.06), (0.20, 0.26), (0.13, 0.38), (0, 0.42)], 18); lathe(DARK, V(0, 34.66, 0), Y, [(0, 0), (0.23, 0), (0.23, 0.05), (0.16, 0.05)], 18)
    for a, h in ((0.6, 3.2), (2.1, 2.4), (3.6, 3.6), (5.2, 2.0)): p = V(math.cos(a) * 3.2, 28.75, math.sin(a) * 3.2); lathe(DARK, p, Y, [(0.09, 0), (0.09, 0.2), (0.03, 0.3), (0.018, h), (0, h)], 8)
    lathe(PAN, V(-2.2, 29.45, 1.6), V(-0.8, 0.55, 0.6), [(0, 0), (0.30, 0.05), (0.52, 0.18), (0.56, 0.25), (0.50, 0.21), (0, 0.07)], 22); cyl(ST, V(-2.1, 28.8, 1.5), V(-2.1, 29.5, 1.5), 0.05, 8); box(PAN, 1.7, 29.25, -1.9, 1.3, 0.75, 0.9, bevel=0.03); lathe(CON, V(2.2, 28.85, 1.5), Y, [(0.42, 0), (0.42, 0.35), (0.36, 0.62), (0.18, 0.78), (0, 0.82)], 20)


try:
    bpy.ops.wm.read_factory_settings(use_empty=True); terminal(); tower()
    shade("terminal", 3.0, 0.5, 20, (GL, LIT, "lamp_led", "sign_blue")); shade("control_tower", 2.0, 0.5, 20, (GL, LIT, "lamp_led", "beacon_red"))
    look = {CON: (0.72, 0.68, 0.60), "tower_concrete": (0.72, 0.68, 0.60), GL: (0.05, 0.09, 0.12), LIT: (0.065, 0.10, 0.12), MUL: (0.07, 0.09, 0.11), ROOF: (0.60, 0.65, 0.68), ST: (0.52, 0.58, 0.63), BLUE: (0.07, 0.15, 0.25), DARK: (0.08, 0.10, 0.12), PAN: (0.4, 0.47, 0.53), "sign_blue": (0.07, 0.15, 0.25), "gse_yellow": (0.65, 0.4, 0.09), "concrete_plinth": (0.55, 0.6, 0.63), "cabin_white": (0.8, 0.76, 0.68), "beacon_red": (0.9, 0.05, 0.04), "lamp_led": (0.9, 0.9, 0.85)}
    write({"terminal": ["terminal"], "control_tower": ["control_tower"]}, "airport.blend", look, {LIT: ((1.0, 0.72, 0.38), 0.045), "sign_blue": ((0.10, 0.25, 0.60), 0.4), "beacon_red": ((1, 0.05, 0.02), 1.5), "lamp_led": ((1.0, 0.93, 0.80), 1.0)}, "airport.log", True)
except Exception: open(os.path.join(HERE, "airport.log"), "w").write(traceback.format_exc())
