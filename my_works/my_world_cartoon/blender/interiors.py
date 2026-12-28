"""Models what is behind the doors -> assets/models/terminal_hall.glb and office_lobby.glb.

    blender -b --factory-startup --python blender/interiors.py
    node scripts/compress-models.mjs terminal_hall office_lobby

terminal_hall  same origin as the terminal (blender/airport.py); floor at y = 0.63. leaf: one sliding door leaf, hung from x = 0 to 1.24, z = 0
office_lobby   same origin as office_door (blender/buildings.py): z = 0 at the facade, the room goes to z = -10, floor at y = 0.22.
               swing: one glass door leaf, hinge at x = 0, closed along +x
"""
import os, sys, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

FLOOR, JOINT, WALL, WOOD, ST, DARK, BLUE, WHITE, LED, SEAT, SCR, GLA = "hall_floor", "hall_joint", "hall_wall", "hall_wood", "stainless", "frame_dark", "sign_blue", "panel_white", "lamp_led", "hall_seat", "hall_screen", "porch_glass"


def bench(x, y, z, n=4, turn=1):
    beam(ST, V(x - n * 0.31, y + 0.36, z), V(x + n * 0.31, y + 0.36, z), 0.06, 0.06, bevel=0.01)
    for e in (-1, 1): box(ST, x + e * n * 0.24, y + 0.18, z, 0.05, 0.36, 0.46, bevel=0.01)
    for i in range(n): c = x + (i - (n - 1) / 2) * 0.62; box(SEAT, c, y + 0.43, z + turn * 0.02, 0.56, 0.07, 0.50, bevel=0.025); board(SEAT, V(c, y + 0.70, z - turn * 0.27), X, (Y - Z * turn * 0.2).normalized(), 0.56, 0.50, 0.05, bevel=0.022)
    for i in range(n + 1): c = x + (i - n / 2) * 0.62; box(ST, c, y + 0.60, z, 0.035, 0.03, 0.38, bevel=0.008)


def hall():
    into("terminal_hall"); y = 0.63; X0, X1, ZW = -31.6, 22.0, 10.12
    poly(FLOOR, [V(X0, y, ZW), V(X1, y, ZW), V(X1, y, -ZW), V(X0, y, -ZW)], Y)
    for i in range(1, 20): a = X0 + i * 2.667; poly(JOINT, [V(a, y + 0.003, ZW), V(a + 0.03, y + 0.003, ZW), V(a + 0.03, y + 0.003, -ZW), V(a, y + 0.003, -ZW)], Y)
    for i in range(1, 8): b = -ZW + i * 2.53; poly(JOINT, [V(X0, y + 0.003, b + 0.03), V(X1, y + 0.003, b + 0.03), V(X1, y + 0.003, b), V(X0, y + 0.003, b)], Y)
    for x in (-18.67, 0.0, 18.67): poly("hall_mat", [V(x - 1.3, 0.24, 11.75), V(x + 1.3, 0.24, 11.75), V(x + 1.3, y + 0.006, 10.35), V(x - 1.3, y + 0.006, 10.35)], V(0, 1, 0.27).normalized()); poly("hall_mat", [V(x - 1.6, y + 0.006, 10.36), V(x + 1.6, y + 0.006, 10.36), V(x + 1.6, y + 0.006, 8.4), V(x - 1.6, y + 0.006, 8.4)], Y); poly("hall_mat", [V(x - 2.6, 0.21, 11.75), V(x + 2.6, 0.21, 11.75), V(x + 2.6, 0.61, 10.4), V(x - 2.6, 0.61, 10.4)], V(0, 1, 0.27).normalized())
    # end wall with wooden slats, a low wall on the apron side
    box(WALL, X1 + 0.1, 5.8, 0, 0.2, 10.4, 2 * ZW, bevel=0.02)
    for i in range(38): box(WOOD, X1 - 0.04, 3.1, -9.2 + i * 0.5, 0.08, 4.8, 0.30, bevel=0.012, tone=0.10)
    box(WALL, (X0 + X1) / 2, 2.3, -10.02, X1 - X0, 3.35, 0.16, bevel=0.02, seg=10); box(WOOD, (X0 + X1) / 2, 4.02, -9.98, X1 - X0, 0.10, 0.30, bevel=0.02, seg=10)
    # two islands of check-in desks
    for cx in (-9.3, 9.3):
        box(WHITE, cx, y + 1.35, -3.55, 11.4, 2.7, 0.30, bevel=0.03, seg=4); box(BLUE, cx, y + 2.95, -3.40, 11.8, 0.62, 0.72, bevel=0.04, seg=4); box(LED, cx, y + 2.62, -3.10, 11.2, 0.04, 0.10, bevel=0.01, seg=4)
        text("sign_white", "CHECK-IN", 0.34, 0.03, V(cx, y + 2.95, -3.02), Z)
        for i in range(5):
            x = cx - 4.5 + i * 2.25
            box(WHITE, x - 0.35, y + 0.52, -1.80, 1.25, 1.04, 0.62, bevel=0.04); box(WOOD, x - 0.35, y + 1.07, -1.76, 1.35, 0.06, 0.78, bevel=0.02); box(BLUE, x - 0.35, y + 0.50, -1.475, 1.00, 0.50, 0.03, bevel=0.01)
            box(DARK, x + 0.72, y + 0.16, -2.30, 0.72, 0.32, 2.0, bevel=0.03); box("belt_rubber", x + 0.72, y + 0.335, -2.30, 0.58, 0.03, 1.96, bevel=0.01)
            box(DARK, x - 0.10, y + 1.35, -1.95, 0.46, 0.30, 0.03, bevel=0.01); box(DARK, x - 0.10, y + 1.15, -1.97, 0.05, 0.14, 0.05, bevel=0.01)
            box(DARK, x - 0.35, y + 2.32, -3.36, 1.5, 0.46, 0.06, bevel=0.015); box(SCR, x - 0.35, y + 2.32, -3.32, 1.42, 0.38, 0.02, bevel=0.005)
            box(SEAT, x - 0.35, y + 0.62, -2.65, 0.46, 0.08, 0.44, bevel=0.03); cyl(ST, V(x - 0.35, y, -2.65), V(x - 0.35, y + 0.6, -2.65), 0.04, 8)
        for a in range(2):                                                            # queue lanes
            for i in range(5):
                p = V(cx - 4.4 + i * 2.2, y, 0.6 + a * 1.5); lathe(DARK, p, Y, [(0.17, 0), (0.17, 0.02), (0.03, 0.04), (0.03, 0.95), (0.045, 0.96), (0.045, 1.0), (0, 1.0)], 12)
                if i < 4: box(BLUE, p.x + 1.1, y + 0.92, p.z, 2.14, 0.05, 0.008, bevel=0.002)
    # waiting: benches back to back along the apron side
    for x in (-27.5, -22.5, -17.5, -3.0, 2.5, 16.0):
        bench(x, y, -8.55, 5); bench(x, y, -7.05, 5)
    # columns that open into the roof
    for x in (-24.0, -13.33, -2.67 - 2.0, 4.67, 13.33):
        for z in (-5.3, 5.6):
            b = V(x, y, z); lathe(DARK, b, Y, [(0.30, 0), (0.30, 0.10), (0.20, 0.14), (0, 0.14)], 18); cyl(ST, b, b + Y * 7.2, 0.17, 18)
            for dx, dz in ((-1.6, 0), (1.6, 0), (0, -1.3), (0, 1.3)): tube(ST, [b + Y * 7.1, b + V(dx * 0.4, 8.2, dz * 0.4), b + V(dx, 9.4 if abs(z + dz) > 6 else 9.9, dz)], 0.075, 8, 4)
    # a coffee bar at the far end
    c = V(-28.2, y, 3.2); box(WOOD, c.x, y + 0.55, c.z, 0.75, 1.10, 5.0, bevel=0.03, seg=4); box(WHITE, c.x + 0.02, y + 1.13, c.z, 0.95, 0.07, 5.2, bevel=0.02, seg=4); box(WALL, -31.3, y + 1.5, c.z, 0.3, 3.0, 5.4, bevel=0.03); box(DARK, -31.1, y + 2.2, c.z, 0.05, 0.9, 4.2, bevel=0.01); text("sign_white", "COFFEE", 0.42, 0.03, V(-31.05, y + 2.2, c.z), X)
    box(ST, -30.8, y + 0.5, c.z, 0.6, 1.0, 4.8, bevel=0.02); box(DARK, -30.7, y + 1.25, c.z + 1.2, 0.5, 0.45, 0.8, bevel=0.04); box("cabinet_white", -30.7, y + 1.2, c.z - 1.0, 0.45, 0.40, 1.1, bevel=0.04)
    for i in range(4): p = V(-27.2, y, 1.4 + i * 1.2); cyl(ST, p, p + Y * 0.72, 0.03, 8); lathe(DARK, p, Y, [(0.2, 0), (0.2, 0.02), (0, 0.03)], 12); lathe(WOOD, p + Y * 0.72, Y, [(0.0, 0), (0.18, 0), (0.19, 0.03), (0.17, 0.05), (0, 0.05)], 14)
    # self-service machines inside the doors
    for x in (-23.6, -22.6, -5.0, -4.0, 4.0, 5.0):
        box(WHITE, x, y + 0.55, 7.3, 0.50, 1.10, 0.34, bevel=0.05); board(DARK, V(x, y + 1.32, 7.38), X, (Y - Z * 0.35).normalized(), 0.52, 0.52, 0.06, bevel=0.015); board(SCR, V(x, y + 1.33, 7.42), X, (Y - Z * 0.35).normalized(), 0.44, 0.42, 0.02, bevel=0.004)
    # what hangs from the roof: lamps, signs, the frame of the departures board (the page writes on it)
    for z in (-6.6, 0.9, 7.2):
        for i in range(9): x = -28.5 + i * 5.9; box(DARK, x, 7.95, z, 4.2, 0.09, 0.16, bevel=0.02); box(LED, x, 7.895, z, 4.1, 0.03, 0.11, bevel=0.008); [cyl(DARK, V(x + e * 1.7, 7.98, z), V(x + e * 1.7, 11.0, z), 0.008, 5, ends=False) for e in (-1, 1)]
    box(DARK, 0, 5.35, 1.6, 6.3, 2.3, 0.22, bevel=0.03); [cyl(DARK, V(e * 2.6, 6.45, 1.6), V(e * 2.6, 11.0, 1.6), 0.025, 6, ends=False) for e in (-1, 1)]
    for x, w in ((-18.67, "GATES A1 - A3"), (18.67, "GATES A1 - A3")): box(BLUE, x, 4.55, 4.0, 4.2, 0.62, 0.12, bevel=0.02); text("sign_white", w, 0.32, 0.02, V(x, 4.55, 4.07), Z); [cyl(DARK, V(x + e * 1.8, 4.85, 4.0), V(x + e * 1.8, 11.0, 4.0), 0.012, 5, ends=False) for e in (-1, 1)]
    for i in range(3): x = -21.0 + i * 17.5; lathe(WALL, V(x, y, 8.8), Y, [(0.42, 0), (0.50, 0.55), (0.46, 0.55), (0.42, 0.48), (0, 0.48)], 20); [poly("hall_leaf", [V(x, y + 0.45, 8.8), V(x + math.cos(t) * 0.30 - math.sin(t) * 0.09, y + 1.05 + 0.25 * (k % 3), 8.8 + math.sin(t) * 0.30 + math.cos(t) * 0.09), V(x + math.cos(t) * 0.62, y + 1.15 + 0.35 * (k % 3), 8.8 + math.sin(t) * 0.62), V(x + math.cos(t) * 0.30 + math.sin(t) * 0.09, y + 1.05 + 0.25 * (k % 3), 8.8 + math.sin(t) * 0.30 - math.cos(t) * 0.09)], V(math.cos(t) * -0.3, 1, math.sin(t) * -0.3).normalized(), 0.8 + 0.1 * (k % 3)) for k in range(14) for t in [k * 2.39996]]
    into("leaf"); box(DARK, 0.62, 0.06, 0, 1.24, 0.09, 0.05, bevel=0.01); box(DARK, 0.62, 2.89, 0, 1.24, 0.08, 0.05, bevel=0.01); [box(DARK, x, 1.48, 0, 0.05, 2.9, 0.05, bevel=0.01) for x in (0.025, 1.215)]; poly(GLA, [V(0.05, 0.1, 0), V(1.19, 0.1, 0), V(1.19, 2.85, 0), V(0.05, 2.85, 0)], Z); box(ST, 0.14, 1.03, 0.05, 0.03, 0.6, 0.04, bevel=0.01); box(WHITE, 0.62, 1.05, 0.004, 1.1, 0.05, 0.006, bevel=0.001)


def lobby():
    into("office_lobby"); y, W, D, H = 0.22, 9.0, 10.0, 3.28
    poly(FLOOR, [V(-W, y, 0.1), V(W, y, 0.1), V(W, y, -D), V(-W, y, -D)], Y); poly(FLOOR, [V(-4.9, 0.075, 2.1), V(4.9, 0.075, 2.1), V(4.9, y, 0.1), V(-4.9, y, 0.1)], V(0, 1, 0.07).normalized())
    for i in range(1, 12): a = -W + i * 1.5; poly(JOINT, [V(a, y + 0.003, 0), V(a + 0.02, y + 0.003, 0), V(a + 0.02, y + 0.003, -D), V(a, y + 0.003, -D)], Y)
    for i in range(1, 7): b = -i * 1.5; poly(JOINT, [V(-W, y + 0.003, b + 0.02), V(W, y + 0.003, b + 0.02), V(W, y + 0.003, b), V(-W, y + 0.003, b)], Y)
    poly(WALL, [V(-W, H, 0.1), V(-W, H, -D), V(W, H, -D), V(W, H, 0.1)], -Y)
    for e in (-1, 1): box(WALL, e * (W + 0.06), H / 2, -D / 2, 0.12, H, D, bevel=0.01); box(WALL, e * (W + 4.98) / 2, H / 2, 0.0, W - 4.98, H, 0.14, bevel=0.01)
    box(WALL, 0, H / 2, -D - 0.06, 2 * W, H, 0.12, bevel=0.01, seg=6)
    for i in range(27): box(WOOD, -3.9 + i * 0.30, y + 1.5, -D + 0.05, 0.20, 3.0, 0.09, bevel=0.012, tone=0.10)                                                                    # slats behind the desk
    text("sign_white", "LUMEN HOUSE", 0.40, 0.04, V(0, 2.35, -D + 0.13), Z)
    box(WHITE, 0, y + 0.53, -7.0, 4.6, 1.06, 0.55, bevel=0.06, seg=4); box(WOOD, 0, y + 1.09, -6.96, 4.8, 0.06, 0.75, bevel=0.02, seg=4); box(BLUE, 0, y + 0.12, -6.70, 4.4, 0.16, 0.03, bevel=0.008); box(LED, 0, y + 0.99, -6.69, 4.3, 0.025, 0.02, bevel=0.005)
    for x in (-1.1, 1.1): box(DARK, x, y + 1.36, -7.05, 0.55, 0.34, 0.03, bevel=0.01); box(DARK, x, y + 1.15, -7.07, 0.05, 0.12, 0.05, bevel=0.01); box(SEAT, x, y + 0.50, -7.75, 0.5, 0.09, 0.48, bevel=0.03); board(SEAT, V(x, y + 0.85, -7.98), X, (Y - Z * 0.12).normalized(), 0.46, 0.55, 0.06, bevel=0.03); cyl(ST, V(x, y, -7.75), V(x, y + 0.46, -7.75), 0.035, 8); lathe(DARK, V(x, y, -7.75), Y, [(0.26, 0), (0.24, 0.03), (0.04, 0.07), (0, 0.07)], 12)
    for x in (-7.4, -5.6): box(DARK, x, y + 1.18, -D + 0.04, 1.36, 2.36, 0.10, bevel=0.02); [box(ST, x + e * 0.30, y + 1.10, -D + 0.10, 0.58, 2.18, 0.03, bevel=0.006) for e in (-1, 1)]; box(SCR, x, y + 2.55, -D + 0.05, 0.42, 0.18, 0.04, bevel=0.01)                             # lifts
    box(ST, -6.5, y + 1.15, -D + 0.05, 0.12, 0.30, 0.03, bevel=0.01)
    box(DARK, 6.4, y + 1.10, -D + 0.03, 1.10, 2.20, 0.06, bevel=0.01); box("door_panel", 6.4, y + 1.07, -D + 0.07, 0.98, 2.10, 0.04, bevel=0.01); cyl(ST, V(6.02, y + 1.0, -D + 0.13), V(6.02, y + 1.0, -D + 0.09), 0.03, 10)
    # waiting corner
    box("hall_rug", 6.3, y + 0.012, -4.2, 4.0, 0.02, 4.6, bevel=0.006)
    for x, z, t in ((8.1, -4.2, -1), (4.6, -4.2, 1)):
        box(SEAT, x, y + 0.26, z, 0.86, 0.34, 2.2, bevel=0.07); box(SEAT, x - t * 0.36, y + 0.56, z, 0.20, 0.52, 2.2, bevel=0.07); [box(SEAT, x, y + 0.42, z + e * 1.12, 0.86, 0.42, 0.18, bevel=0.06) for e in (-1, 1)]; [box("hall_cushion", x + t * 0.05, y + 0.47, z + e * 0.50, 0.68, 0.14, 0.94, bevel=0.05) for e in (-1, 1)]
    lathe(WOOD, V(6.35, y + 0.34, -4.2), Y, [(0, 0), (0.48, 0), (0.50, 0.025), (0.48, 0.05), (0, 0.05)], 28); cyl(DARK, V(6.35, y, -4.2), V(6.35, y + 0.34, -4.2), 0.05, 10); lathe(DARK, V(6.35, y, -4.2), Y, [(0.26, 0), (0.26, 0.02), (0, 0.03)], 18); box("carton_print", 6.25, y + 0.405, -4.1, 0.24, 0.02, 0.32, bevel=0.004)
    for x, z in ((8.3, -8.9), (-8.3, -1.0), (8.3, -1.0)): lathe(WALL, V(x, y, z), Y, [(0.30, 0), (0.36, 0.5), (0.33, 0.5), (0.30, 0.44), (0, 0.44)], 18); [poly("hall_leaf", [V(x, y + 0.42, z), V(x + math.cos(t) * 0.25 - math.sin(t) * 0.08, y + 0.95 + 0.25 * (k % 3), z + math.sin(t) * 0.25 + math.cos(t) * 0.08), V(x + math.cos(t) * 0.5, y + 1.0 + 0.35 * (k % 3), z + math.sin(t) * 0.5), V(x + math.cos(t) * 0.25 + math.sin(t) * 0.08, y + 0.95 + 0.25 * (k % 3), z + math.sin(t) * 0.25 - math.cos(t) * 0.08)], V(math.cos(t) * -0.3, 1, math.sin(t) * -0.3).normalized(), 0.8 + 0.1 * (k % 3)) for k in range(13) for t in [k * 2.39996]]
    # gates to the lifts, pictures, lamps
    for i in range(4): x = -8.2 + i * 1.15; box(ST, x, y + 0.48, -6.6, 0.20, 0.96, 1.2, bevel=0.05); i < 3 and box(GLA, x + 0.57, y + 0.62, -6.6, 0.86, 0.60, 0.015, bevel=0.003)
    for z in (-3.0, -5.4): box(DARK, -W + 0.03, 1.85, z, 0.05, 1.1, 1.6, bevel=0.012); box("hall_picture", -W + 0.06, 1.85, z, 0.02, 1.0, 1.5, bevel=0.004)
    for x in (-6.6, -3.3, 0, 3.3, 6.6):
        for z in (-1.4, -3.7, -8.4): lathe(LED, V(x, H - 0.02, z), Y, [(0, 0), (0.11, 0), (0.12, 0.02)], 14)
    box(DARK, 0, H - 0.05, -6.0, 9.0, 0.06, 0.10, bevel=0.01); box(LED, 0, H - 0.09, -6.0, 8.9, 0.02, 0.07, bevel=0.005)
    into("swing"); poly(GLA, [V(0.04, 0.12, 0), V(1.74, 0.12, 0), V(1.74, 2.55, 0), V(0.04, 2.55, 0)], Z); [box(DARK, x, 1.33, 0, 0.05, 2.46, 0.04, bevel=0.01) for x in (0.03, 1.75)]; [box(DARK, 0.89, yy, 0, 1.74, 0.08, 0.04, bevel=0.01) for yy in (0.12, 2.54)]
    for f in (-1, 1): cyl("office_alu", V(1.60, 0.65, f * 0.07), V(1.60, 1.95, f * 0.07), 0.02, 10); [cyl("office_alu", V(1.60, yy, 0), V(1.60, yy, f * 0.07), 0.012, 6) for yy in (0.8, 1.8)]


try:
    bpy.ops.wm.read_factory_settings(use_empty=True); hall(); lobby()
    skip = (LED, SCR, GLA, "sign_white"); shade("terminal_hall", 1.2, 0.60, 16, skip); shade("office_lobby", 0.9, 0.62, 16, skip)
    look = {FLOOR: (0.25, 0.26, 0.27), WALL: (0.72, 0.70, 0.65), WOOD: (0.40, 0.25, 0.13), SEAT: (0.10, 0.16, 0.22), SCR: (0.05, 0.12, 0.2)}
    write({"terminal_hall": ["terminal_hall", "leaf"], "office_lobby": ["office_lobby", "swing"]}, "interiors.blend", look, {LED: ((1.0, 0.94, 0.84), 0.9), SCR: ((0.25, 0.5, 0.8), 0.7), "sign_white": ((0.9, 0.92, 0.95), 0.25)}, "interiors.log", True)
except Exception: open(os.path.join(HERE, "interiors.log"), "w").write(traceback.format_exc())
