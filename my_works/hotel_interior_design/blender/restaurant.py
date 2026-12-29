"""The restaurant: 20 x 14 m, 4.4 m high. Windows in the south (-y), the bar in the north, banquettes in the west, the wine wall in the east."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from furniture import *
X, Y, H = 10, 7, 4.4
def bottle(x, y, z, k=1.0): return lathe("bottle", [(0, z), (.037 * k, z), (.038 * k, z + .19), (.030 * k, z + .22), (.013, z + .26), (.013, z + .31), (0, z + .31)], 12, (x, y, 0))
def table(r, x, y, n, rad, top="walnut", chair="rust", turn=0.0, lamp=True):
    z = .75; r.add(move(round_table(top, "bronze", rad, z, .035, rad * .34), (x, y, 0)))
    for i in range(n): a = turn + TAU * i / n; f = a + math.pi / 2; r.add(move(dining_chair(chair), (x + math.cos(a) * (rad + .30), y + math.sin(a) * (rad + .30), 0), a - math.pi / 2), move(setting(0, -(rad - .20), 0), (x, y, z), a + math.pi / 2))
    r.add(move(candle(), (x + .09, y + .05, z)), move(bouquet(.17, 12, "clay", .12), (x - .06, y - .04, z), 0, .62))
    if lamp: dome_pendant(r, x, y, 1.78, H - .3, .25 if rad < .7 else .32, 22 if rad < .7 else 30)
def build(r):
    r.sky(.7, math.radians(200)); A = r.add
    A(b2("oak", -X, -Y, -.05, X, Y, 0)); A(b2("marble_dark", -5.6, 3.1, -.02, 6.2, Y, .004), b2("brass", -5.63, 3.07, -.02, 6.23, 3.1, .005))
    A(b2("plaster_warm", -X - .2, Y, 0, X + .2, Y + .2, H), b2("walnut", X, -Y, 0, X + .2, Y, H), b2("travertine", -X - .2, -Y, 0, -X, Y, H))
    # ---- ceiling: walnut battens with lines of light between them, pale above the bar
    A(b2("black", -X, -Y, H, X, Y, H + .05)); n = 84
    for i in range(n): y = -Y + 9.7 * (i + .5) / n; A(b2("walnut", -X, y - .022, H - .22, X, y + .022, H - .06, .003))
    A(b2("plaster", -X, 2.75, H - .24, X, Y, H - .20), b2("bronze", -X, 2.70, H - .26, X, 2.75, H - .04))
    for x in (-6.7, -.2, 6.3): A(b2("bronze", x - .05, -Y, H - .235, x + .05, 2.7, H - .20), b2("led", x - .018, -Y, H - .242, x + .018, 2.7, H - .236)); r.area((x, -2.15, H - .26), (.05, 9.5), 75)
    # ---- the bar: fluted marble front, brass rail, stools; shelves full of light behind it
    A(b2("marble_dark", -4.6, 3.95, 1.06, 5.2, 4.75, 1.12, .010, 2), b2("walnut", -4.5, 4.12, .06, 5.1, 4.7, 1.06)); 
    for i in range(96): x = -4.45 + 9.5 * i / 95; A(lathe("walnut", [(.044, .10), (.044, 1.04)], 10, (x, 4.12, 0)))
    A(b2("led", -4.55, 4.02, 1.046, 5.15, 4.035, 1.058), b2("bronze", -4.5, 4.05, .02, 5.1, 4.2, .10), tube("brass", [(-4.5, 3.90, .22), (5.1, 3.90, .22)], .020, 10)); r.area((.3, 4.02, 1.04), (9.6, .05), 46, (0, -.35, -1))
    for i in range(6): x = -4.0 + 9.5 * i / 6; A(tube("brass", [(x, 3.90, .22), (x, 4.1, .22)], .012, 8))
    for i in range(7): A(move(stool("leather"), (-3.7 + 1.33 * i, 3.45, 0), math.pi + R.uniform(-.25, .25)))
    A(b2("walnut", -5.6, Y - .42, 0, 6.2, Y, .95, .006), b2("marble_dark", -5.6, Y - .46, .95, 6.2, Y, 1.0, .004), b2("mirror", -5.4, Y - .03, 1.0, 6.0, Y - .02, 3.72))
    for i in range(6): x = -5.5 + 11.6 * i / 5; A(b2("bronze", x - .025, Y - .36, 1.0, x + .025, Y, 3.8, .004))
    A(b2("bronze", -5.55, Y - .38, 3.76, 6.15, Y, 3.82, .004))
    for z in (1.62, 2.26, 2.90):
        A(b2("bronze", -5.5, Y - .34, z, 6.1, Y - .02, z + .025, .003), b2("led", -5.45, Y - .05, z + .027, 6.05, Y - .035, z + .034)); r.area((.3, Y - .10, z - .02), (11.4, .05), 34, (0, -.25, -1))
    for z in (1.0, 1.645, 2.285, 2.925):
        x = -5.35
        while x < 5.95:
            if all(abs(x - (-5.5 + 11.6 * i / 5)) > .09 for i in range(6)):
                q = R.random()
                if q < .72: A(bottle(x, Y - .20 + R.uniform(-.05, .05), z, R.uniform(.9, 1.15)))
                elif q < .80: A(move(bowl("ceramic", .07), (x, Y - .2, z)))
            x += R.uniform(.085, .13)
    for i in range(5): globe_pendant(r, -3.6 + 1.95 * i, 4.3, 2.22, H - .24, .12, 20)
    for x in (-2.6, .9, 4.0): A(sum((glass(x + .1 * k, 4.4) for k in range(3)), [])) if False else A(move(sum((glass(.1 * k, 0) for k in range(3)), []), (x, 4.42, 1.12)))
    A(move(bouquet(.6, 40, "ceramic", .4), (4.8, 4.4, 1.12), 0, 1.0))
    # ---- windows
    A(move(glazing(-X, X, 0, H, 8, (3.3,), fin=.05), (0, -Y, 0)))
    for x in (-X + .45, X - .45): A(move(drape("curtain", -.42, .42, .015, H - .24, 0, .06, .14, 8, 6), (x, -Y + .26, 0)))
    for x in (-5, 0, 5): A(move(drape("curtain", -.2, .2, .015, H - .24, 0, .05, .12, 8, 6), (x, -Y + .24, 0)))
    A(b2("paving", -X - 1, -Y - 3.4, -.12, X + 1, -Y - .06, -.03), b2("hedge", -X - 1, -Y - 3.4, -.03, X + 1, -Y - 2.8, .75, .03)); r.area((0, -Y - 2.4, .2), (18, .1), 40, (0, -1, .3))
    # ---- west: a long banquette before travertine, three pictures of light
    for x0 in (0,): A(b2("walnut", -X, -6.2, 0, -X + .62, 2.3, .12), cushion("rust", (-X + .33, -1.95, .30), (.62, 8.5, .36), .22, 11, .002), b2("walnut", -X, -6.25, 0, -X + .66, -6.2, .95, .006), b2("walnut", -X, 2.3, 0, -X + .66, 2.35, .95, .006))
    for i in range(14): y = -6.2 + 8.5 * (i + .5) / 14; A(cushion("rust", (-X + .11, y, .74), (.16, .60, .56), .48, 7, .003, .02), cushion("rust", (-X + .36, y, .47), (.56, .60, .10), .48, 6, .003, .012))
    A(b2("bronze", -X, -6.2, 1.04, -X + .06, 2.3, 1.07, .003), b2("led", -X + .005, -6.2, 1.072, -X + .02, 2.3, 1.08)); r.area((-X + .06, -1.95, 1.10), (.05, 8.4), 42, (-.35, 0, 1))
    for y in (-4.6, -1.95, .7): A(move(lathe("bronze", [(.33, 0), (.33, .03), (.30, .035), (0, .035)], 48), m=Matrix.Translation((-X + .02, y, 2.55)) @ Matrix.Rotation(math.pi / 2, 4, "Y")), move(tube("led", [(math.cos(TAU * i / 48) * .36, math.sin(TAU * i / 48) * .36, 0) for i in range(48)], .008, 6, True), m=Matrix.Translation((-X + .025, y, 2.55)) @ Matrix.Rotation(math.pi / 2, 4, "Y"))); r.bulb((-X + .30, y, 2.55), 16, .2)
    for y in (-5.1, -3.0, -.9, 1.2):
        A(move(b2("walnut", -.38, -.36, .72, .38, .36, .75, .008, 2) + flute("bronze", .10, .02, .72, 16) + cyl("bronze", 0, 0, 0, .025, .22, 32), (-X + 1.15, y, 0)), move(dining_chair("cream"), (-X + 1.82, y, 0), -math.pi / 2)); 
        for a, dx in ((-math.pi / 2, -.17), (math.pi / 2, .17)): A(move(setting(0, 0, 0), (-X + 1.15 + dx, y, .75), a, .92))
        A(move(candle(), (-X + 1.15, y + .27, .75)))
    # ---- east: the wine wall in glass and bronze
    A(b2("black", X - .5, -5.6, 0, X, 2.0, H - .22), b2("bronze", X - .56, -5.66, 0, X - .5, -5.6, 3.6, .004), b2("bronze", X - .56, 2.0, 0, X - .5, 2.06, 3.6, .004), b2("bronze", X - .56, -5.66, 3.56, X - .5, 2.06, 3.64, .004), b2("glass", X - .545, -5.6, .06, X - .535, 2.0, 3.56), b2("bronze", X - .56, -5.66, 0, X - .5, 2.06, .08, .004))
    A([Part("roomback", *(lambda g: (g.V, g.F, g.U))(b2("roomback", X - .505, -5.6, .08, X - .50, 2.0, 3.56)[0]))])
    for i in range(6): y = -5.6 + 7.6 * i / 5; A(b2("bronze", X - .55, y - .012, .06, X - .50, y + .012, 3.6))
    for j in range(15):
        z = .26 + j * .215; A(b2("brass", X - .530, -5.58, z - .052, X - .522, 1.98, z - .046))
        for i in range(62):
            if R.random() < .86: y = -5.52 + 7.44 * i / 61; A(move(lathe("black", [(.037, 0), (.036, .03), (.014, .06)], 12) + lathe(R.choice(("brass", "brass", "rust", "black")), [(.0145, .058), (.0145, .105), (0, .107)], 8), m=Matrix.Translation((X - .505, y, z)) @ Matrix.Rotation(-math.pi / 2, 4, "Y")))
    for y in (-5.55, 1.95): r.area((X - .52, y, 1.8), (.03, 3.4), 9, (-.2, 1 if y < 0 else -1, 0))
    for y in (-4.6, -1.8, 1.0): r.down(X - 1.2, y, H - .24, 60, 50)
    # ---- tables on the floor
    for i, (x, y) in enumerate(((-4.6, -4.9), (-4.6, -1.6), (4.3, -4.9), (7.3, -3.0), (4.2, -.9))): table(r, x, y, 4, .58, "marble" if i % 2 else "walnut", "cream" if i % 2 else "rust", .785)
    table(r, -.15, -2.9, 6, .92, "marble", "taupe", .52); table(r, 7.4, .9, 2, .42, "walnut", "rust", 1.57)
    A(move(tree(3.3, "clay", .8, 1300, .34, .58), (1.9, -6.0, 0)), move(tree(3.2, "clay", .8, 1200, .34, .58), (-7.1, 5.6, 0)), move(palm_pot(2.1), (8.9, -6.1, 0)), move(palm_pot(2.0), (8.7, 4.9, 0)), move(bigleaf(1.5), (-2.4, -6.1, 0)))
    for x in range(-9, 10, 3): r.down(x, 3.1, H - .24, 42, 58)
    for x in (-8.6, 7.6, 9.2): r.down(x, 5.6, H - .24, 60, 60)
    r.bake(3072, 80)
run(build, "restaurant")
