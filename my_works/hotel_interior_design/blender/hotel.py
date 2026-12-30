"""The hotel from outside, after the picture: the balcony tower (its storeys come from floor.py), a dark glass tower turned towards it, a third one behind,
the podium with the arrival canopy, the drive, gardens and the road."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from furniture import *
from floor import slab, W, D, HF, OUT_
P0, N = 6.9, 13; TOP = P0 + N * HF
def tower(w, d, floors, z0, hf, lit=.34, seed=3, bw=1.5, frame="panel"):
    """A curtain wall on all sides, corner at 0,0: panes, thin mullions, a darker band at every floor, rooms alight behind some panes."""
    q = random.Random(seed); g = []; H = z0 + floors * hf; g += b2("black", .5, .5, z0, w - .5, d - .5, H)
    for side, (L, at) in enumerate(((w, lambda u, o: (u, o)), (d, lambda u, o: (o, d - u)), (w, lambda u, o: (w - u, d - o)), (d, lambda u, o: (w - o, u)))):
        n = round(L / bw); s = L / n
        def quad(m, u0, u1, a, b, o, uv=None): p = [(*at(u0, o), a), (*at(u1, o), a), (*at(u1, o), b), (*at(u0, o), b)]; pt = Part(m, p, [(0, 1, 2, 3)]); return [project(pt) if uv is None else Part(m, p, [(0, 1, 2, 3)], [uv])]
        g += quad("glass_dark", 0, L, z0, H, 0)
        for i in range(n + 1): u = i * s; x, y = at(min(L - .02, max(.02, u)), 0); g += b2(frame if i % 2 == 0 else "black", x - .035, y - .035, z0, x + .035, y + .035, H)
        for f in range(floors):
            z = z0 + f * hf; (xa, ya), (xb, yb) = at(0, 0), at(L, 0); g += b2("black", min(xa, xb) - .03, min(ya, yb) - .03, z - .06, max(xa, xb) + .03, max(ya, yb) + .03, z + .06); (xa, ya), (xb, yb) = at(0, .02), at(L, .02); g += quad("stone_dark", 0, L, z, z + .55, .06) + quad("stone_dark", 0, L, z + hf - .28, z + hf, .06)
            i = 0
            while i < n:
                m = 2 if q.random() < .55 and i + 1 < n else 1
                if q.random() < lit + .10: k = q.randrange(8); u0, v0 = (k % 4) / 4, (0 if k > 3 else .5); e = .004; g += quad("window_lit" if q.random() < .72 else "window_dim", i * s + .05, (i + m) * s - .05, z + .55, z + hf - .28, .16, [(u0 + e, v0 + e), (u0 + .25 - e, v0 + e), (u0 + .25 - e, v0 + .5 - e), (u0 + e, v0 + .5 - e)])
                i += m
    return g
def roof(x0, y0, x1, y1, z, t=.85):
    """A thin plate that reaches far out, light in its edge, wood underneath."""
    return b2("panel", x0, y0, z, x1, y1, z + t, .05) + b2("walnut", x0 + .3, y0 + .3, z - .05, x1 - .3, y1 - .3, z) + sum((b2("led", *a) for a in ((x0 - .03, y0 - .03, z + .06, x1 + .03, y0, z + .16), (x0 - .03, y1, z + .06, x1 + .03, y1 + .03, z + .16), (x0 - .03, y0, z + .06, x0, y1, z + .16), (x1, y0, z + .06, x1 + .03, y1, z + .16))), [])
def build(r):
    r.sky(1.7, math.radians(200)); A = r.add; rot = Matrix.Translation((41, -5, 0)) @ Matrix.Rotation(math.radians(27), 4, "Z")
    # ---- balcony tower: its core, the last slab, the crown
    A(slab("panel", 0, P0 - .5, P0 - .03), b2("black", 5.2, 5.2, P0, W - .2, D - .2, TOP + 3.6), slab("paving", .02, TOP - .03, TOP + .02)); A(move(glazing(1.2, W, 0, 3.4, 13, (), "black", .06, .1, "glass_dark"), (0, 1.6, TOP)), move(glazing(-D, -1.6, 0, 3.4, 11, (), "black", .06, .1, "glass_dark"), (1.2, 0, TOP), -math.pi / 2)); A(b2("roomback", 5.0, 5.0, TOP, W, 5.15, TOP + 3.4), b2("roomback", 5.0, 5.0, TOP, 5.15, D, TOP + 3.4)); r.area((12, 3.3, TOP + 3.3), (20, 1), 500); r.area((3.1, 12, TOP + 3.3), (1, 14), 380)
    A(roof(-3.6, -3.6, W + 2.2, D + 1.4, TOP + 3.6)); r.area((W / 2, -1.2, TOP + 2.9), (24, .3), 420, (0, -.4, 1)); r.area((-1.2, D / 2, TOP + 2.9), (.3, 20), 360, (-.4, 0, 1))
    # the tall wooden blade at its back corner, edged with light
    A(b2("walnut", -3.9, D + .3, 0, 1.6, D + 1.1, TOP + 1.8, .03), b2("led", -3.96, D + .26, .3, -3.90, D + .32, TOP + 1.8), b2("panel", W, 3, P0, W + 1.2, D, TOP + 3.6), b2("led", W + .55, 2.93, P0, W + .65, 2.99, TOP + 3.5)); r.area((-3.4, D + .1, 30), (.1, 46), 700, (.5, -1, 0))
    # ---- the third tower, behind on the left
    A(move(tower(15, 18, 13, 5, 3.5, .20, 8), (-8.5, D + 1.4, 0)), move(b2("panel", -.4, -.4, 50.5, 15.4, 18.4, 51.6, .04), (-8.5, D + 1.4, 0)))
    # it stands on stone columns with deep beams across them, round a lit core with the garden entrance
    gx0, gx1, gy0, gy1 = -8.5, 6.5, D + 1.4, D + 19.4; xs, ys = (gx0 + .55, -1.0, gx1 - .55), (gy0 + .55, 26.6, 32.6, gy1 - .55)
    for x in xs:
        for y in ys:
            if x < -6.6 or y > 24.6: A(b2("travertine", x - .45, y - .45, 0, x + .45, y + .45, 4.25, .03), b2("stone_dark", x - .52, y - .52, 0, x + .52, y + .52, .22, .02)); r.spot((x + (.8 if x < 5 else -.8), y - .1, .12), 150, (-.12 if x < 5 else .12, 0, 1), 60)
    for x in xs: A(b2("travertine", x - .40, (gy0 if x < -6.6 else 24.3), 4.2, x + .40, gy1 - .1, 5.02, .02))
    for y in ys[1:]: A(b2("travertine", gx0 + .1, y - .40, 4.2, gx1 - .1, y + .40, 5.02, .02))
    A(b2("plaster_warm", gx0 + .1, 24.3, 4.86, gx1 - .1, gy1 - .1, 5.0), b2("walnut", -4.6, 28.4, 0, 2.6, 36.8, 4.25, .02), b2("onyx", -4.66, 30.4, .1, -4.61, 34.6, 3.3, fit=True), b2("bronze", -4.72, 30.2, 0, -4.60, 30.4, 3.5), b2("bronze", -4.72, 34.6, 0, -4.60, 34.8, 3.5), b2("bronze", -4.72, 30.2, 3.3, -4.60, 34.8, 3.5))
    for x0_, x1_, y0_, y1_ in ((-4.9, 2.9, 28.1, 28.15), (-4.9, 2.9, 37.05, 37.1), (-4.95, -4.9, 28.1, 37.1), (2.9, 2.95, 28.1, 37.1)): A(b2("led", x0_, y0_, 4.80, x1_, y1_, 4.85))
    for x, y in ((-6.6, 29.6), (-6.6, 35.8), (-1, 26.0), (-1, 38.4), (4.6, 29.6), (4.6, 35.8)): r.area((x, y, 4.7), (1.6, 3.2) if abs(x) > 2 else (4, 1.2), 260)
    A(b2("paving", -14, 26, -.15, 50, 42, -.006))
    # ---- the glass tower, turned, with its fan of balconies on the far corner
    zt = 5.6 + 14 * 3.45; A(move(tower(15.5, 27, 14, 5.6, 3.45, .36, 21), m=rot), move(roof(-2.6, -2.6, 18.6, 28.5, zt + 1.1), m=rot), move(b2("glass_dark", .6, .6, zt, 15, 26, zt + 1.1) + b2("black", .8, .8, zt, 14.8, 25.8, zt + 1.1), m=rot))
    for f in range(2, 15): z = 5.6 + f * 3.45; A(move([project(Part("panel", [(13.2, 0, z - .2), (15.5, -1.1, z - .2), (18.3, 1.4, z - .2), (18.3, 11, z - .2), (15.5, 11, z - .2), (15.5, 0, z - .2), (13.2, 0, z + .12), (15.5, -1.1, z + .12), (18.3, 1.4, z + .12), (18.3, 11, z + .12), (15.5, 11, z + .12), (15.5, 0, z + .12)], [(0, 5, 1), (1, 5, 2), (2, 5, 4, 3), (6, 7, 11), (7, 8, 11), (8, 9, 10, 11), (0, 1, 7, 6), (1, 2, 8, 7), (2, 3, 9, 8), (3, 4, 10, 9)]))] + [project(Part("glass", [(15.5, -1.05, z + .12), (18.24, 1.42, z + .12), (18.24, 11, z + .12), (15.5, -1.05, z + 1.15), (18.24, 1.42, z + 1.15), (18.24, 11, z + 1.15)], [(0, 1, 4, 3), (1, 2, 5, 4)]))], m=rot))
    for k in range(3): z = 14 + 16 * k; o = r.area((0, 0, 0), (.4, 16), 500); o.matrix_world = rot @ Matrix.Translation((7, -2.0, zt + .6)) @ Matrix.Rotation(math.radians(160), 4, "X") if k == 0 else rot @ Matrix.Translation((-2.0, 13, zt + .5)) @ Matrix.Rotation(math.radians(180), 4, "X") if k == 1 else rot @ Matrix.Translation((17.4, 12, zt + .5)) @ Matrix.Rotation(math.radians(180), 4, "X")
    # ---- podium: a wide wooden band over a glass ground floor
    x0, y0, x1, y1 = -6.2, -6.0, 27.5, D + 4
    A(b2("walnut", x0, y0, 4.5, x1, y1, 6.1, .02), b2("travertine", x0 - .15, y0 - .15, 6.1, x1 + .15, y1 + .15, 6.42, .03), b2("bronze", x0 - .08, y0 - .08, 4.36, x1 + .08, y1 + .08, 4.5, .02), b2("led", x0 - .09, y0 - .10, 4.40, x1 + .1, y0 - .07, 4.45), b2("led", x0 - .10, y0 - .1, 4.40, x0 - .07, y1, 4.45), b2("paving", x0, y0, 6.40, x1, y1, 6.44))
    for i in range(6): z = 4.75 + .22 * i; A(b2("bronze", x0 - .02, y0 - .02, z, x1 + .02, y1, z + .015))
    A(b2("hedge", x0 + .4, y0 + .35, 6.44, x1 - .5, y0 + 1.1, 7.15, .08, 2), b2("hedge", x0 + .4, y0 + 1.1, 6.44, x0 + 1.15, y1 - 1, 7.15, .08, 2)); gx, gy = x0 + 2.6, y0 + 2.6
    A(move(glazing(gx, x1, 0, 4.36, 15, (3.2,), "bronze", .07, .16), (0, gy, 0)), move(glazing(-y1, -gy, 0, 4.36, 11, (3.2,), "bronze", .07, .16), (gx, 0, 0), -math.pi / 2), b2("oak", gx, gy, -.02, x1, y1, .02), b2("plaster", gx, gy, 4.3, x1, y1, 4.36), b2("walnut", 6, 5.6, 0, x1, 5.8, 4.36), b2("onyx", 9, 5.55, .9, 17, 5.59, 3.7, fit=True), b2("walnut", 5.8, 5.6, 0, 6.0, y1, 4.36), b2("travertine", 19, 5.52, 0, 26, 5.6, 4.36))
    for i in range(8):
        x = gx + .2 + (x1 - gx - .6) * i / 7; A(b2("travertine", x - .22, y0 + .6, 0, x + .22, y0 + 1.1, 4.4, .02), b2("led", x + .26, y0 + .82, .15, x + .285, y0 + .87, 4.3)); r.spot((x + .5, y0 + .45, .1), 160, (-.12, .1, 1), 60)
    for i in range(6): y = gy + .4 + (y1 - gy - 1) * i / 5; A(b2("travertine", x0 + .6, y - .22, 0, x0 + 1.1, y + .22, 4.4, .02)); r.spot((x0 + .4, y + .5, .1), 140, (.1, -.12, 1), 60)
    for x in (0, 6, 12, 18, 24): r.area((x, 1.2, 4.25), (4, 1.2), 420); r.area((x + 1, y0 + 1.3, 4.3), (5, .3), 190)
    for y in (6, 11, 16, 21): r.area((1.0, y, 4.25), (1.2, 4), 380)
    for x, y in ((-1.6, -1.6), (1.8, -.6), (5.2, -1.4), (8.6, -.4), (12.2, -1.4), (15.8, -.6), (-1.4, 3.2), (-1.0, 7.2), (-1.4, 11.4)): A(move(round_table("walnut", "bronze", .5, .74), (x, y, 0))); [A(move(dining_chair("rust"), (x + math.cos(a) * .82, y + math.sin(a) * .82, 0), a - math.pi / 2)) for a in (.4, 2.0, 3.6, 5.2)]; A(lathe("bronze", [(.26, 2.3), (.2, 2.42), (.03, 2.5), (0, 2.5)], 20, (x, y, 0)), lathe("lamp", [(0, 2.34), (.10, 2.34)], 16, (x, y, 0)), cyl("black", x, y, 2.5, 4.3, .012, 5)); r.bulb((x, y, 2.2), 60, .1)
    # ---- arrival: a long canopy on slim fins, glowing underneath; the entrance behind it
    cx0, cy0, cx1, cy1 = 24.0, -15.5, 45.5, -4.5; A(b2("panel", cx0, cy0, 5.0, cx1, cy1, 5.75, .05), b2("walnut", cx0 + .25, cy0 + .25, 4.93, cx1 - .25, cy1 - .25, 5.0)); A(*(b2("led", *a) for a in ((cx0 - .03, cy0 - .04, 5.05, cx1 + .03, cy0, 5.17), (cx0 - .04, cy0, 5.05, cx0, cy1, 5.17), (cx1, cy0, 5.05, cx1 + .04, cy1, 5.17))))
    for i in range(5): y = cy0 + 1.4 + i * 2.05; A(b2("led", cx0 + 1, y, 4.915, cx1 - 1, y + .07, 4.93))
    for x in (28, 33, 38, 43): r.area((x, -10, 4.88), (4.4, 8), 700)
    for x in (24.8, 34.6, 44.6): A(b2("travertine", x - .35, cy0 + .5, 0, x + .35, cy0 + 1.2, 5, .03)); r.spot((x, cy0 + .2, .08), 170, (0, .1, 1), 55)
    A(b2("travertine", 27.5, -3.6, 0, 46.5, -3.2, 5.0), b2("travertine", 27.5, -4.5, 5.0, 47.5, 4, 6.3, .03)); 
    for i in range(15): x = 28 + 1.3 * i; (A(b2("walnut", x - .16, -4.3, 0, x + .16, -3.6, 5.0, .02), b2("led", x + .19, -3.66, .1, x + .22, -3.60, 4.9)) if not 32.2 < x < 38.6 else None)
    A(move(glazing(32.4, 38.4, 0, 4.4, 4, (2.8,), "brass", .08, .2), (0, -3.75, 0)), b2("onyx", 32.4, -3.65, 0, 38.4, -3.62, 4.4, fit=True), b2("sign", 33.2, -4.32, 4.62, 37.6, -4.28, 4.68)); r.area((35.4, -5.0, 4.8), (6, 1), 500); r.area((41, -4.6, 2.5), (9, 4.6), 260, (0, -1, 0)); r.area((29.8, -4.6, 2.5), (4, 4.6), 130, (0, -1, 0))
    A(move(b2("travertine", -1.5, -1.5, 0, 17, 26, 5.6), m=rot))
    # ---- ground: forecourt, drive, lawns, road
    A(b2("paving", -14, -13.5, -.15, 50, 26, -.005), b2("asphalt", -75, -26.5, -.16, 110, -18, -.012), b2("asphalt", 20, -18, -.16, 50, -5, 0.0), b2("grass", -75, -18, -.2, -14, 60, -.01), b2("grass", 50, -18, -.2, 110, 60, -.01), b2("grass", -14, -18, -.2, 20, -13.5, .01), b2("grass", -75, -33, -.2, 110, -26.5, .01), b2("asphalt", -110, -46, -.2, 150, -33, -.015), b2("paving", -110, -49.5, -.2, 150, -46, .10), b2("grass", -110, -90, -.2, 150, -49.5, .06))
    for y in (-26.5, -18.0, -33.0, -46.0): A(b2("stone_dark", -110 if y < -30 else -75, y - .12, -.2, 150 if y < -30 else (20 if y > -20 else 110), y + .12, .10, .02))
    for i in range(44): x = -108 + 6 * i; A(b2("white", x, -39.6, -.05, x + 3, -39.45, -.008))
    for a in ((-70, -31.2, 108, -29.8), (-13.5, -17.2, 19.6, -16.2), (-13.5, -13.2, -12.7, 24), (51, -17, 100, -16)): A(b2("hedge", a[0], a[1], 0, a[2], a[3], .85, .12, 2))
    A(b2("stone_dark", -10, -61, 0, 34, -51.2, .22, .03), b2("water", -9.6, -60.6, .20, 33.6, -51.6, .235))
    for i in range(24): x = -72 + 7.6 * i; A(cyl("black", x, -28.4, 0, .75, .06, 10), cyl("lamp", x, -28.4, .62, .72, .064, 10)); r.bulb((x, -28.4, 1.0), 22, .1)
    for i in range(12): x = -12 + 2.75 * i; A(cyl("black", x, -14.3, 0, .6, .05, 10), cyl("lamp", x, -14.3, .5, .58, .054, 10)); r.bulb((x, -14.3, .85), 16, .1)
    for x in (-40, -12, 16, 44, 72): A(tube("black", [(x, -31.8, 0), (x, -31.8, 7.6), (x, -32.4, 8.1), (x, -34.6, 8.25)], [.09, .06, .05, .05], 8), b2("lamp", x - .12, -35.1, 8.18, x + .12, -34.2, 8.22)); r.spot((x, -34.6, 8.1), 900, (0, -.15, -1), 120)
    # ---- the pool garden in the west: water, stone deck, loungers under parasols, a pergola; paths through the lawns
    A(b2("paving", -58, -8, -.1, -20, 26, .03)); 
    for a in ((-52, 0, -30, 1), (-52, 17, -30, 18), (-53, 0, -52, 18), (-30, 0, -29, 18)): A(b2("travertine", a[0], a[1], 0, a[2], a[3], .16, .03))
    A(b2("ceramic", -52, 1, -.05, -30, 17, .035), b2("water", -52, 1, .10, -30, 17, .13)); A(*(b2("led", *a) for a in ((-52, 1.0, .05, -30, 1.04, .09), (-52, 16.96, .05, -30, 17, .09), (-52, 1, .05, -51.96, 17, .09), (-30.04, 1, .05, -30, 17, .09)))); r.area((-41, 9, .6), (20, 14), 260, (0, 0, -1), (.35, .85, .95))
    def lounger(): return b2("walnut", -.34, -1.0, .24, .34, 1.0, .30, .01) + sum((b2("walnut", sx * .30 - .03, sy * .85 - .03, 0, sx * .30 + .03, sy * .85 + .03, .25) for sx in (-1, 1) for sy in (-1, 1)), []) + cushion("linen", (0, -.35, .36), (.64, 1.28, .11), .45, 5, .004) + tilt(cushion("linen", (0, .68, .36), (.64, .82, .11), .45, 5, .004), "X", .6, (0, .3, .34)) + tilt(cushion("rust", (0, .86, .50), (.44, .22, .09), .5, 4, .004), "X", .6, (0, .3, .34))
    def parasol(): return cyl("bronze", 0, 0, 0, .08, .32, 24) + cyl("walnut", 0, 0, 0, 2.75, .028, 10) + lathe("linen", [(1.55, 2.18), (1.5, 2.26), (.8, 2.52), (0, 2.78)], 8) + lathe("linen", [(0, 2.74), (.8, 2.49), (1.55, 2.17)], 8)
    for i in range(6): x = -50 + 3.6 * i; A(move(lounger(), (x - .75, 20.2, .03), math.pi), move(lounger(), (x + .75, 20.2, .03), math.pi)); A(move(parasol(), (x, 20.9, .03)), move(round_table("walnut", "bronze", .2, .4, .03, .08), (x, 19.7, .03))); r.bulb((x, 20.9, 1.9), 30, .1)
    for i in range(6): x = -50 + 3.6 * i; A(move(lounger(), (x - .75, -3.0, .03)), move(lounger(), (x + .75, -3.0, .03))); A(move(parasol(), (x, -3.8, .03))); r.bulb((x, -3.8, 1.9), 30, .1)
    for x in (-27, -21.5):
        for y in (2, 6.5, 11, 15.5): A(b2("walnut", x - .12, y - .12, 0, x + .12, y + .12, 2.9, .01))
    for i in range(22): y = 1.2 + 15.1 * i / 21; A(b2("walnut", -28, y - .04, 3.02, -20.5, y + .04, 3.18, .005))
    for x in (-27, -21.5): A(b2("walnut", x - .10, 1.2, 2.86, x + .10, 16.4, 3.03, .01))
    A(b2("led", -24.3, 1.4, 3.0, -24.2, 16.2, 3.015)); r.area((-24.2, 8.8, 2.9), (.3, 14), 330); A(move(sofa(2.4, .95, "cream", 3), (-24.2, 12.6, .03)), move(barrel("rust"), (-25.6, 9.8, .03), -1.8), move(barrel("rust"), (-22.8, 9.8, .03), 1.8), move(round_table("travertine", "travertine", .6, .36, .05, .4), (-24.2, 10.6, .03)), move(sofa(2.4, .95, "cream", 3), (-24.2, 3.4, .03), math.pi), move(round_table("travertine", "travertine", .6, .36, .05, .4), (-24.2, 5.4, .03)))
    for a in ((-20, 6, -13.8, 8.4), (-46, -18, -43.6, -8), (56, -14, 59, 40), (59, 8, 92, 10.6), (-46, 26, -43.6, 52), (-43.6, 40, -14, 42.4)): A(b2("paving", a[0], a[1], -.1, a[2], a[3], .03))
    for x, y in ((-47, -16), (-42.8, -11), (-18, 5.2), (-15, 9.2), (55, -8), (60, 0), (55, 14), (60, 22), (66, 7), (76, 11.6), (86, 7), (-47, 32), (-42.8, 46), (-34, 39), (-22, 43.4)): A(cyl("black", x, y, 0, .7, .055, 10), cyl("lamp", x, y, .58, .67, .06, 10)); r.bulb((x, y, .95), 30, .1)
    # a fountain where the paths of the east garden meet
    A(b2("paving", 60, -13, -.1, 76, 3, .04)); c = (68, -5, .04); A(lathe("travertine", [(4.2, 0), (4.2, .5), (4.1, .56), (3.8, .56), (3.75, .2), (0, .2)], 64, c), lathe("water", [(3.75, .44), (0, .44)], 64, c), lathe("travertine", [(0, .2), (.5, .2), (.35, .5), (.3, 1.3), (.5, 1.45), (1.7, 1.75), (1.75, 1.85), (1.6, 1.83), (.4, 1.62), (.22, 1.7), (.2, 2.4), (.8, 2.62), (.83, 2.7), (.7, 2.68), (0, 2.55)], 48, c), lathe("crystal", [(1.74, 1.84), (1.82, 1.6), (1.88, .44)], 48, c), lathe("crystal", [(.82, 2.69), (.90, 2.4), (.95, 1.7)], 40, c), lathe("crystal", [(.05, 2.6), (.03, 3.3), (0, 3.4)], 10, c))
    for k in range(8): a = TAU * k / 8; r.spot((68 + math.cos(a) * 2.8, -5 + math.sin(a) * 2.8, .5), 130, (-math.cos(a) * .5, -math.sin(a) * .5, 1), 60); A(move(b2("walnut", -.8, -.2, .40, .8, .2, .46, .01) + b2("travertine", -.7, -.18, 0, -.5, .18, .40) + b2("travertine", .5, -.18, 0, .7, .18, .40), (68 + math.cos(a) * 6.4, -5 + math.sin(a) * 6.4, .04), a + math.pi / 2)) if k % 2 else None
    # beds of dark earth for the flowers
    for a in ((-13.4, -16.1, 19.4, -14.6), (-19.8, -7.5, -14.2, 5.4), (-19.8, 9, -14.2, 24), (52, -14, 55.4, 30), (-62, -8, -58.4, 26), (-58, 26.3, -20, 29), (60, 3.6, 76, 7)): A(b2("soil", a[0], a[1], -.1, a[2], a[3], .045))
    for s in range(60): x, y = R.uniform(-70, 104), R.choice((R.uniform(-32, -27.5), R.uniform(-17.6, -14.5))); (A(move(cushion("hedge", (0, 0, .3), (R.uniform(.7, 1.5), R.uniform(.7, 1.4), .75), .5, 4, .10), (x, y, 0))) if not 18 < x < 52 or y < -20 else None)
    r.bake(3072, 64, 5)
if __name__ == "__main__": run(build, "hotel")
