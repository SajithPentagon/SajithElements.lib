"""The lobby: 26 x 18 m, 7.6 m high. The entrance is in the south (-y), the reception in the north, lifts in the west, the lounge by the windows in the east."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from furniture import *
X, Y, H = 13, 9, 7.6

def build(r):
    r.sky(.55, math.radians(200)); A = r.add
    # ---- floor: pale marble in big slabs, dark bands with a brass line
    A(b2("marble", -X, -Y, -.05, X, Y, 0))
    for x0, y0, x1, y1 in ((-5.2, -5.4, 5.2, -5.0), (-5.2, 4.2, 5.2, 4.6), (-5.2, -5.0, -4.8, 4.2), (4.8, -5.0, 5.2, 4.2)): A(b2("marble_dark", x0, y0, -.01, x1, y1, .002))
    for x0, y0, x1, y1 in ((-4.72, -4.92, 4.72, -4.90), (-4.72, 4.10, 4.72, 4.12), (-4.72, -4.92, -4.70, 4.12), (4.70, -4.92, 4.72, 4.12)): A(b2("brass", x0, y0, -.01, x1, y1, .0025))
    ring = [(math.cos(TAU * i / 72), math.sin(TAU * i / 72)) for i in range(72)]
    for r0, r1, m in ((1.75, 2.05, "marble_dark"), (2.09, 2.11, "brass"), (1.69, 1.71, "brass")):
        V = [(c * q, -.4 + s * q, .003) for q in (r0, r1) for c, s in ring]; A([project(Part(m, V, [(i, 72 + i, 72 + (i + 1) % 72, (i + 1) % 72) for i in range(72)]))])
    # ---- walls
    A(b2("plaster_warm", -X - .3, Y, 0, X + .3, Y + .3, H), b2("plaster_warm", -X - .3, -Y, 0, -X, Y, H))
    for x0, x1 in ((-X, -8.2), (8.2, X)): A(b2("travertine", x0, Y - .10, 0, x1, Y, H - .5))                       # stone left and right of the reception
    for z in (1.5, 3.0, 4.5, 6.0):
        for x0, x1 in ((-X, -8.2), (8.2, X)): A(b2("bronze", x0, Y - .104, z, x1, Y - .09, z + .012))
    # reception wall: glowing onyx between walnut battens, light all round it
    A(b2("onyx", -3.3, Y - .16, 1.25, 3.3, Y - .14, 5.6, fit=True), b2("black", -8.2, Y - .05, 0, 8.2, Y, H)); r.area((0, Y - .22, 3.4), (6.4, 4.2), 210, (0, -1, 0), (1, .62, .30))
    for i in range(1, 4): x = -3.3 + 6.6 * i / 4; A(b2("bronze", x - .012, Y - .185, 1.25, x + .012, Y - .155, 5.6))
    for z in (2.7, 4.15): A(b2("bronze", -3.3, Y - .185, z - .012, 3.3, Y - .155, z + .012))
    A(b2("bronze", -3.42, Y - .30, 1.13, 3.42, Y - .05, 1.25, .01), b2("bronze", -3.42, Y - .30, 5.6, 3.42, Y - .05, 5.72, .01), b2("bronze", -3.42, Y - .30, 1.2, -3.3, Y - .05, 5.65, .01), b2("bronze", 3.3, Y - .30, 1.2, 3.42, Y - .05, 5.65, .01))
    for s in (-1, 1): A(move(slats("walnut", -2.35, 2.35, .12, H - .62, .07, .05, .10), (s * 5.82, Y - .04, 0)), b2("led", s * 3.52 - .012, Y - .12, .12, s * 3.52 + .012, Y - .10, H - .62)); r.area((s * 3.55, Y - .2, 3.6), (.05, 6.6), 40, (s, -.6, 0))
    A(move(slats("walnut", -3.42, 3.42, .12, 1.10, .07, .05, .08), (0, Y - .04, 0)))
    # desk: a long marble block that floats on light, with a leather top and two lamps
    A(b2("marble_dark", -2.9, 5.75, .10, 2.9, 6.35, 1.02, .012, 2), b2("walnut", -3.0, 5.66, 1.02, 3.0, 6.45, 1.07, .008, 2), b2("black", -2.75, 5.85, 0, 2.75, 6.25, .10), b2("led", -2.88, 5.79, .088, 2.88, 5.81, .098), b2("led", -2.96, 5.70, 1.006, 2.96, 5.72, 1.018)); r.area((0, 5.70, .09), (5.6, .06), 26, (0, -.7, -1)); r.area((0, 5.68, 1.0), (5.8, .05), 16, (0, -.2, -1))
    for i in range(24): x = -2.76 + 5.52 * i / 23; A(b2("brass", x - .006, 5.735, .16, x + .006, 5.755, .98))
    for x in (-2.3, 2.3): table_lamp(r, x, 6.05, 1.07, 13, "marble_dark")
    for x in (-.95, .95): A(move(tilt(b2("screen", -.27, -.012, .06, .27, .012, .38, .006), "X", -.15), (x, 6.18, 1.07), math.pi), cyl("bronze", x, 6.2, 1.07, 1.2, .012, 10), cyl("bronze", x, 6.2, 1.07, 1.08, .10, 24))
    A(move(bouquet(.42, 22), (0, 6.05, 1.07)))
    # ---- ceiling: a coffer in the middle with light in its edge, bronze lines, downlights
    zc = H - .5; cx, cy = 6.2, 5.6
    for x0, y0, x1, y1 in ((-X, -Y, -cx, Y), (cx, -Y, X, Y), (-cx, -Y, cx, -cy), (-cx, cy - .6, cx, Y)): A(b2("plaster", x0, y0, zc, x1, y1, zc + .08))
    A(b2("plaster", -cx - .6, -cy - .6, H, cx + .6, cy, H + .1)); q = .02
    for x0, y0, x1, y1 in ((-cx - .02, -cy, -cx, cy - .6), (cx, -cy, cx + .02, cy - .6), (-cx, -cy - .02, cx, -cy), (-cx, cy - .6, cx, cy - .58)): A(b2("bronze", x0, y0, zc - .03, x1, y1, zc + .14))
    for at, sz in (((-cx - .22, -.3, zc + .16), (.12, 10.4)), ((cx + .22, -.3, zc + .16), (.12, 10.4)), ((0, -cy - .22, zc + .16), (12, .12)), ((0, cy - .38, zc + .16), (12, .12))): r.area(at, sz, 210, (0, 0, 1)); A(b2("led", at[0] - sz[0] / 2, at[1] - sz[1] / 2, zc + .10, at[0] + sz[0] / 2, at[1] + sz[1] / 2, zc + .12))
    for x in (-4.1, -2.05, 0, 2.05, 4.1): A(b2("walnut", x - .06, -cy, H - .16, x + .06, cy - .6, H - .001, .006))
    for y in (-7.2, 6.9):
        for x in range(-11, 12, 2): 
            if abs(x) != 99: r.down(x, y, zc, 95, 48)
    for x in (-11.4, -8.0, 8.0, 11.4):
        for y in (-4.8, -2.4, 0, 2.4, 4.8): r.down(x, y, zc, 95, 50)
    # ---- four fluted columns with a ring of light
    for x in (-6.9, 6.9):
        for y in (-5.6, 5.0):
            A(flute("travertine", .46, .22, zc - .35, 30, .06, (x, y)), cyl("bronze", x, y, 0, .22, .50, 48, bevel=.01), cyl("bronze", x, y, zc - .35, zc, .50, 48, bevel=.01), lathe("led", [(.505, zc - .30), (.505, zc - .285)], 48, (x, y, 0)))
            for k in range(6): a = TAU * k / 6; r.spot((x + math.cos(a) * .60, y + math.sin(a) * .60, .05), 26, (-.10 * math.cos(a), -.10 * math.sin(a), 1), 42); A(lathe("downlight", [(.03, .004), (0, .004)], 10, (x + math.cos(a) * .60, y + math.sin(a) * .60, 0)))
    # ---- chandelier: glass rods in a rising double spiral
    A(cyl("bronze", 0, -.4, H - .20, H - .165, 1.55, 64))
    for i in range(230):
        a = i * 2.39996; q = math.sqrt((i + .5) / 230) * 1.45; low = 3.75 + 1.5 * (q / 1.45) ** 1.5 + .35 * math.sin(a * 3 + q * 4); L = R.uniform(.30, .52); x, y = math.cos(a) * q, -.4 + math.sin(a) * q; A(cyl("brass", x, y, low + L, low + L + .03, .013, 6), cyl("brass", x, y, low + L + .03, H - .19, .0018, 3, bevel=0)); A(cyl("lamp" if i % 4 == 0 else "crystal", x, y, low, low + L, .012, 8, bevel=.003))
    for z, p in ((4.1, 150), (4.9, 190), (5.7, 150)): r.bulb((0, -.4, z), p, .35)
    # ---- entrance: glass front with bronze fins and a revolving door
    A(move(glazing(-X, -2.0, 0, H - .5, 8, (3.3,), fin=.15), (0, -Y, 0)), move(glazing(2.0, X, 0, H - .5, 8, (3.3,), fin=.15), (0, -Y, 0)), move(glazing(-2.0, 2.0, 3.3, H - .5, 3, fin=.15), (0, -Y, 0)), b2("bronze", -2.1, -Y - 1.2, 2.75, 2.1, -Y + 1.2, 3.3, .02), b2("led", -2.0, -Y + 1.205, 2.78, 2.0, -Y + 1.215, 2.80))
    A(b2("bronze", -2.0, -Y - .06, 2.70, 2.0, -Y + .06, 2.80)); q = 1.15
    for s in (-1, 1): A(sheet("glass", lambda u, v, s=s: (math.cos(math.radians(s * 0 + (180 if s < 0 else 0) - 42 + 84 * u)) * q, -Y + math.sin(math.radians((180 if s < 0 else 0) - 42 + 84 * u)) * q, 2.72 * v), 16, 1), b2("glass", s * 1.2, -Y - .006, 0, s * 2.0, -Y + .006, 2.7), b2("bronze", s * 1.17 - .03, -Y - .06, 0, s * 1.17 + .03, -Y + .06, 2.75))
    for k in range(3): A(move(b2("glass", .05, -.006, .10, 1.06, .006, 2.62) + b2("bronze", .03, -.02, 0, .06, .02, 2.7) + b2("bronze", 1.06, -.02, 0, 1.10, .02, 2.7) + b2("bronze", .03, -.018, 0, 1.1, .018, .10) + b2("bronze", .03, -.018, 2.6, 1.1, .018, 2.7) + tube("brass", [(.75, -.05, .9), (.75, -.05, 1.5)], .012, 8), (0, -Y, 0), .5 + TAU * k / 3))
    r.area((0, -Y + 1.4, 2.7), (3.6, .3), 40, (0, .3, -1))
    # ---- east: windows of the lounge, curtains between them
    A(move(glazing(-Y, Y, 0, H - .5, 9, (.9, 4.6), fin=.02), (X, 0, 0), -math.pi / 2))
    for y in (-Y + .5, -3.0, 3.0, Y - .5): A(move(drape("curtain", -.5, .5, .02, zc - .02, 0, .055, .15, 8, 6), (X - .28, y, 0), math.pi / 2))
    # ---- west: two lifts in walnut and bronze
    A(move(slats("walnut", -Y + .2, Y - .2, .12, zc, .07, .05, .06), (-X, 0, 0), math.pi / 2), b2("bronze", -X, -Y, 0, -X + .08, Y, .12, .005))
    for y in (-2.2, 2.2):
        A(b2("marble_dark", -X, y - 1.25, 0, -X + .16, y + 1.25, 3.15, .01), b2("black", -X + .10, y - .72, 0, -X + .165, y + .72, 2.45)); 
        for s in (-1, 1):
            A(b2("bronze", -X + .13, y + (.004 if s > 0 else -.70), .01, -X + .18, y + (.70 if s > 0 else -.004), 2.42, .004)); 
            for k in range(1, 6): A(b2("brass", -X + .178, y + s * (.70 * k / 6) - .004, .05, -X + .184, y + s * (.70 * k / 6) + .004, 2.38))
        A(b2("bronze", -X + .15, y - .82, 0, -X + .20, y - .70, 2.5, .006), b2("bronze", -X + .15, y + .70, 0, -X + .20, y + .82, 2.5, .006), b2("bronze", -X + .15, y - .82, 2.42, -X + .20, y + .82, 2.54, .006), b2("sign", -X + .165, y - .10, 2.70, -X + .172, y + .10, 2.76)); r.spot((-X + .7, y, zc - .05), 110, (-.12, 0, -1), 40)
    A(b2("bronze", -X + .16, -.06, 1.05, -X + .18, .06, 1.25, .004), b2("sign", -X + .18, -.012, 1.13, -X + .183, .012, 1.16))
    A(move(b2("marble_dark", -.75, -.2, .74, .75, .2, .78, .006) + b2("bronze", -.68, -.16, 0, -.63, .16, .74, .004) + b2("bronze", .63, -.16, 0, .68, .16, .74, .004), (-X + .42, 0, 0), math.pi / 2)); A(move(bouquet(.34, 16, "clay", .22), (-X + .42, 0, .78)))
    A(move(picture("art1", 2.6, 2.0), (-X + .09, -6.3, 2.3), math.pi / 2), move(picture("art2", 2.0, 2.0), (-X + .09, 6.3, 2.3), math.pi / 2)); r.spot((-X + 1.5, -6.3, zc - .05), 170, (-.32, 0, -1), 46); r.spot((-X + 1.5, 6.3, zc - .05), 170, (-.32, 0, -1), 46)
    for y in (-6.3, 6.3): A(move(b2("walnut", -.9, -.24, .36, .9, .24, .42, .01) + cushion("rust", (0, 0, .48), (1.76, .46, .12), .4, 7, .003, .01, True) + sum((tube("brass", [(sx * .8, sy * .18, 0), (sx * .76, sy * .16, .37)], .013, 8) for sx in (-1, 1) for sy in (-1, 1)), []), (-X + .55, y, 0), math.pi / 2))
    # ---- the round table under the chandelier
    A(move(round_table("marble_dark", "bronze", .85, .78, .04, .42), (0, -.4, 0)), move(bouquet(.85, 60, "ceramic", .62), (0, -.4, .78), 0, 1.35)); 
    for a in (.6, 2.8, 4.6): A(move(books(3), (math.cos(a) * .58, -.4 + math.sin(a) * .58, .78), a))
    # ---- lounge
    for cy_ in (-3.1, 3.0):
        A(b2("rug_lobby", 7.75, cy_ - 1.9, 0, 12.15, cy_ + 1.9, .014, fit=True)); m = "boucle" if cy_ < 0 else "cream"
        A(move(sofa(2.5, .98, m, 3, ("rust", "taupe", "rust")), (9.95, cy_ + 1.35, .012)), move(sofa(2.5, .98, m, 3, ("taupe", "rust")), (9.95, cy_ - 1.35, .012), math.pi), move(barrel("rust"), (7.95, cy_ + .42, .012), -math.pi / 2 - .15), move(barrel("rust"), (7.95, cy_ - .52, .012), -math.pi / 2 + .2))
        A(move(round_table("marble", "bronze", .52, .36, .03, .3), (9.75, cy_ + .08, .012)), move(round_table("marble_dark", "brass", .34, .44, .025, .16), (10.45, cy_ - .22, .012)), move(tray(.19) + move(bouquet(.2, 12, "clay", .14), (.03, .03, .006), 0, .8), (9.68, cy_ + .18, .372)), move(books(3), (9.98, cy_ - .12, .372), .5), move(candle(), (10.45, cy_ - .22, .452)))
        A(move(round_table("walnut", "brass", .24, .55, .02, .05), (8.35, cy_ + 1.45, 0))); table_lamp(r, 8.35, cy_ + 1.45, .55, 14); floor_lamp(r, 11.7, cy_ - 1.45, 1.7, 40)
    A(move(tree(3.6, "clay", .8, 1500, .36, .62), (12.0, 0, 0)), move(tree(3.3, "clay", .75, 1300, .36, .62), (7.4, -7.7, 0)), move(tree(3.5, "clay", .8, 1300, .36, .62), (-7.4, -7.7, 0)), move(palm_pot(2.3), (12.1, 7.6, 0)), move(palm_pot(2.3), (11.9, -7.9, 0)), move(palm_pot(2.4), (-11.8, -8.1, 0)), move(bigleaf(1.7), (-11.9, 8.1, 0)))
    for x in (7.4, -7.4): r.spot((x + .5, -7.4, .06), 40, (-.1, -.1, 1), 60)
    r.bake(3072, 80)
run(build, "lobby")
