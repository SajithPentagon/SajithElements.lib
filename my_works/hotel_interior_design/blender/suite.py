"""The suite, on the twelfth floor: bedroom and sitting room 12 x 9 m, 3.1 m high, a glass wall to the city in the south (-y), the bathroom behind glass in the west."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from furniture import *
X0, X1, Y, H = -10, 6.4, 4.5, 3.1

def bed():
    w, L, z = 2.1, 2.15, .30; g = b2("walnut", -w / 2 - .06, -L + .02, .10, w / 2 + .06, 0, .22, .012, 2) + b2("black", -w / 2 + .15, -L + .2, 0, w / 2 - .15, -.1, .10) + cushion("taupe", (0, -L / 2 + .02, .27), (w + .06, L - .02, .20), .25, 8, .003) + cushion("linen", (0, -L / 2 + .02, .46), (w - .02, L - .06, .24), .30, 9, .004)
    n1 = Vector((3.1, 8.2, 0))
    def duvet(u, v):                                                                 # lies on the bed, hangs over three sides in soft folds
        W, D = w + .86, 1.78; x, y = (u - .5) * W, -L - .36 + v * D; hx, hy = w / 2 + .015, -L + .02; ox, oy = max(0, abs(x) - hx + .05), max(0, hy + .05 - y); drop = max(ox, oy); puff = .060 * noise.noise(Vector((x * 2.0, y * 2.4, 0)) + n1) + .024 * noise.noise(Vector((x * 5.2, y * 4.6, 2)) + n1); top = .625 + puff + .02 * math.sin(v * 3.1)
        f = min(1, drop / .10); bend = f * f * (3 - 2 * f); run = x if oy > ox else y; fold = math.sin(run * 17 + 3 * noise.noise(Vector((run * 2, 5, 1)))) * .022 * min(1, drop / .25)
        px = math.copysign(min(abs(x), hx + .035 * bend + (fold + .012 if ox >= oy else 0) * bend), x); py = max(y, hy - .035 * bend - (fold + .012 if oy > ox else 0) * bend); return (px, py, top - max(0, drop - .045) * bend * .98)
    g += sheet("linen", duvet, 84, 60, (2.9, 1.8))
    def throw(u, v): x, y, z_ = duvet(.02 + u * .96, 0.155 + v * .27); k = .016 + .008 * noise.noise(Vector((u * 9, v * 4, 9))); ed = 1 + (.02 if abs(u - .5) > .33 else 0); return (x * ed, y, z_ + k)
    g += sheet("rust", throw, 84, 18, (2.9, .6)); fold = cushion("linen", (0, -.79, .655), (w + .08, .30, .06), .5, 9, .010); g += fold
    for x in (-.52, .52): g += move(tilt(cushion("linen", (0, 0, 0), (.92, .24, .56), .5, 9, .012, .03), "X", -.38), (x, -.20, .86)) + move(tilt(cushion("linen", (0, 0, 0), (.86, .22, .50), .5, 9, .014, .03), "X", -.50), (x * .98, -.43, .82))
    for x, m, a in ((-.45, "taupe", .05), (.45, "taupe", -.05), (0, "rust", 0)): g += move(tilt(pillow(m, (0, 0, 0), .56 if x else .66, .52 if x else .36, .18), "X", -.52), (x, -.64 - (.13 if not x else 0), .845 - (.06 if not x else 0)), a)
    return g


def build(r):
    r.sky(.75, math.radians(200)); A = r.add
    A(b2("oak", -5.9, -Y, -.05, X1, Y, 0), b2("marble", X0, -Y, -.05, -5.9, Y, 0), b2("bronze", -5.93, -Y, -.01, -5.9, Y, .004))
    A(b2("plaster_warm", X0 - .2, Y, 0, X1 + .2, Y + .2, H + .3), b2("plaster_warm", X1, -Y, 0, X1 + .2, Y, H + .3), b2("marble", X0 - .2, -Y, 0, X0, Y, H + .3))
    # ---- ceiling with a raised field over the room and hidden light in its edge
    a0, a1, b0, b1 = -5.1, 5.6, -3.4, 3.5
    for x0, y0, x1, y1 in ((X0, -Y, a0, Y), (a1, -Y, X1, Y), (a0, -Y, a1, b0), (a0, b1, a1, Y)): A(b2("plaster", x0, y0, H, x1, y1, H + .05))
    A(b2("plaster", a0 - .3, b0 - .3, H + .26, a1 + .3, b1 + .3, H + .3))
    for at, sz in (((a0 - .14, .05, H + .09), (.08, 6.8)), ((a1 + .14, .05, H + .09), (.08, 6.8)), ((.25, b0 - .14, H + .09), (10.4, .08)), ((.25, b1 + .14, H + .09), (10.4, .08))): r.area(at, sz, 58, (0, 0, 1)); A(b2("led", at[0] - sz[0] / 2, at[1] - sz[1] / 2, H + .055, at[0] + sz[0] / 2, at[1] + sz[1] / 2, H + .07))
    # ---- head wall: padded panels in walnut, light behind them
    bx = -2.4; A(b2("walnut", -5.75, Y - .05, 0, 1.0, Y, H, .004))
    for i in range(6): x = bx - 1.8 + .6 * i; A(cushion("taupe", (x + .3, Y - .10, 1.02), (.592, .11, 1.36), .45, 9, .002, .012))
    for z in (.30, 1.74): A(b2("bronze", bx - 1.84, Y - .16, z - .035, bx + 1.84, Y - .04, z - .005, .004))
    for s in (-1, 1): A(b2("bronze", bx + s * 1.83 - .012, Y - .16, .28, bx + s * 1.83 + .012, Y - .04, 1.74, .003))
    A(b2("led", bx - 1.8, Y - .075, 1.745, bx + 1.8, Y - .06, 1.752)); r.area((bx, Y - .10, 1.77), (3.6, .05), 30, (0, .25, 1))
    for i in range(12): x = -5.75 + 6.75 * i / 11; A(b2("bronze", x - .006, Y - .056, 1.78, x + .006, Y - .05, H))
    A(move(bed(), (bx, Y - .16, 0)), b2("rug_suite", bx - 1.95, .1, 0, bx + 1.95, 3.0, .014, fit=True))
    for s in (-1, 1):
        x = bx + s * 1.50; A(b2("walnut", x - .29, Y - .56, .22, x + .29, Y - .08, .52, .012, 2), b2("brass", x - .27, Y - .572, .365, x + .27, Y - .56, .372), b2("marble_dark", x - .30, Y - .57, .52, x + .30, Y - .07, .54, .004)); globe_pendant(r, x, Y - .36, 1.22, H, .095, 13)
        A(move(books(2, .2, .15), (x - .06, Y - .30, .54), .3 * s))
    A(move(b2("walnut", -.72, -.22, .36, .72, .22, .40, .01) + cushion("boucle", (0, 0, .46), (1.46, .46, .13), .45, 8, .004, .012, True) + sum((tube("brass", [(sx * .62, sy * .16, 0), (sx * .60, sy * .15, .37)], .013, 8) for sx in (-1, 1) for sy in (-1, 1)), []), (bx, 1.62, .0)))
    # ---- windows, sheers and curtains, the balcony outside
    A(move(glazing(-5.9, X1, 0, H, 5, (), fin=.02, w=.06), (0, -Y, 0)), move(glazing(X0, -5.9, 0, H, 2, (), fin=.02, w=.06), (0, -Y, 0)))
    for x0, x1 in ((-5.8, -4.95), (5.4, 6.3)): A(move(drape("curtain", x0, x1, .015, H - .01, 0, .055, .13, 8, 6), (0, -Y + .20, 0)))
    for x0, x1 in ((-4.95, -3.7), (4.3, 5.4)): A(move(drape("sheer", x0, x1, .015, H - .01, 0, .04, .12, 8, 5), (0, -Y + .20, 0)))
    A(b2("paving", X0 - .5, -Y - 2.1, -.10, X1 + .5, -Y - .06, -.02), b2("glass", X0, -Y - 2.05, 0, X1, -Y - 2.035, 1.05), b2("bronze", X0, -Y - 2.075, 1.05, X1, -Y - 2.01, 1.09, .006), b2("led", X0, -Y - 2.02, -.018, X1, -Y - 2.0, -.008), b2("plaster", X0 - .5, -Y - 2.4, H, X1 + .5, -Y, H + .1)); r.area((-1.8, -Y - 1.0, H - .03), (15, .1), 70)
    A(move(barrel("cream"), (3.0, -Y - 1.05, -.02), 2.6), move(barrel("cream"), (4.6, -Y - 1.0, -.02), -2.7), move(round_table("stone_dark", "bronze", .25, .46, .02, .06), (3.8, -Y - 1.15, -.02)), move(bigleaf(1.35), (5.7, -Y - .7, -.02)))
    # ---- sitting room in the east
    A(b2("rug_suite", 1.75, -3.1, 0, 5.75, .5, .014, fit=True), move(sofa(2.5, .98, "boucle", 3, ("rust", "taupe", "taupe")), (5.2, -1.3, .012), -math.pi / 2), move(barrel("rust"), (2.5, -2.45, .012), math.pi * .78), move(barrel("rust"), (2.4, -.42, .012), math.pi * .32 ))
    A(move(round_table("marble", "bronze", .50, .34, .03, .28), (3.75, -1.55, .012)), move(round_table("walnut", "brass", .30, .43, .025, .14), (3.85, -.85, .012)), move(tray(.17) + move(candle(), (.05, 0, .006)) + move(candle(), (-.06, .05, .006)), (3.7, -1.65, .352)), move(bouquet(.24, 16, "clay", .17), (3.85, -.85, .442), 0, .75), move(books(3), (3.92, -1.35, .352), .6))
    floor_lamp(r, 5.75, -3.15, 1.6, 26); A(move(round_table("marble_dark", "brass", .22, .52, .02, .05), (5.65, .32, 0))); table_lamp(r, 5.65, .32, .52, 11)
    A(move(picture("art1", 1.9, 1.35), (X1 - .005, -1.3, 1.85), -math.pi / 2)); r.spot((X1 - 1.1, -1.3, H - .02), 55, (.42, 0, -1), 60)
    # ---- desk and mini bar on the north-east wall
    A(move(slats("walnut", 1.1, X1 - .02, 0, H, .045, .03, .045), (0, Y, 0)), b2("walnut", 1.6, Y - .72, .70, 3.6, Y - .06, .75, .008, 2), b2("bronze", 1.62, Y - .70, 0, 1.67, Y - .08, .70, .004), b2("bronze", 3.53, Y - .70, 0, 3.58, Y - .08, .70, .004), move(dining_chair("taupe"), (2.6, Y - .95, 0), math.pi)); table_lamp(r, 3.2, Y - .34, .75, 9, "marble_dark"); A(move(books(4), (1.95, Y - .32, .75), .1), move(tilt(b2("screen", -.17, -.006, 0, .17, .006, .22, .004), "X", -.3), (2.6, Y - .5, .752), math.pi))
    A(b2("walnut", 4.1, Y - .55, .0, 6.2, Y - .06, .92, .008), b2("marble_dark", 4.08, Y - .57, .92, 6.22, Y - .05, .95, .004), b2("mirror", 4.2, Y - .062, 1.10, 6.1, Y - .055, 2.1), b2("bronze", 4.17, Y - .075, 1.07, 6.13, Y - .058, 1.10), b2("bronze", 4.17, Y - .075, 2.1, 6.13, Y - .058, 2.13), b2("bronze", 4.17, Y - .075, 1.07, 4.20, Y - .058, 2.13), b2("bronze", 6.1, Y - .075, 1.07, 6.13, Y - .058, 2.13), b2("led", 4.2, Y - .10, 2.14, 6.1, Y - .09, 2.15)); r.area((5.15, Y - .14, 2.13), (1.9, .04), 16, (0, -.2, -1))
    for x in (4.8, 5.5): A(b2("brass", x - .004, Y - .562, .06, x + .004, Y - .552, .88))
    A(move(tray(.2) + glass(.06, .05) + glass(-.05, -.04) + glass(.02, -.10), (4.6, Y - .30, .95)), move(bouquet(.3, 18, "ceramic", .2), (5.8, Y - .3, .95)))
    for x in (5.0, 5.15, 5.27): A(lathe("bottle", [(0, .951), (.035, .951), (.037, 1.12), (.030, 1.16), (.012, 1.20), (.012, 1.26), (0, 1.26)], 16, (x, Y - .28, 0)))
    A(move(tree(2.55, "clay", .7, 900, .26, .48), (.95, -3.6, 0)), move(palm_pot(1.7), (-5.3, -3.35, 0)))
    # ---- bathroom: glass and bronze, a free-standing tub before the window, a long basin
    A(move(glazing(-Y + .1, Y, 0, H, 6, (2.35,), fin=0, w=.035, d=.05), (-5.92, 0, 0), math.pi / 2))
    prof = [(0, .02), (.42, .02), (.55, .05), (.68, .30), (.78, .57), (.795, .60), (.78, .61), (.755, .60), (.65, .30), (.52, .13), (.3, .11), (0, .11)]; A(move(lathe("ceramic", prof, 48), (-8.0, -2.75, 0), 0, (1.12, .58, 1)), move(lathe("water", [(.70, .44), (0, .44)], 40), (-8.0, -2.75, 0), 0, (1.12, .58, 1)))
    A(cyl("brass", -8.0, -2.05, 0, .92, .018, 12), tube("brass", [(-8.0, -2.05, .90), (-8.0, -2.10, .96), (-8.0, -2.2, .97), (-8.0, -2.30, .95), (-8.0, -2.32, .90)], .014, 10), cyl("brass", -8.12, -2.05, .55, .72, .012, 10))
    A(move(b2("marble_dark", -1.5, -.52, .78, 1.5, 0, .84, .006) + b2("walnut", -1.46, -.48, .38, 1.46, -.02, .78, .006) + b2("mirror", -1.4, -.03, 1.08, 1.4, -.02, 2.3) + b2("led", -1.42, -.022, 1.06, 1.42, -.012, 1.075) + b2("led", -1.42, -.022, 2.305, 1.42, -.012, 2.32), (X0, 1.9, 0), math.pi / 2)); r.area((X0 + .12, 1.9, 2.34), (.06, 2.8), 34, (.45, 0, -1)); r.area((X0 + .3, 1.9, .36), (.06, 2.8), 10)
    for y in (1.2, 2.6): A(move(lathe("ceramic", [(0, .84), (.12, .84), (.20, .96), (.19, .965), (.11, .86), (0, .86)], 32), (X0 + .27, y, 0)), tube("brass", [(X0 + .04, y, 1.10), (X0 + .16, y, 1.10), (X0 + .18, y, 1.07)], .010, 8))
    A(move(books(1, .5, .3), (X0 + .3, 3.2, .84)), move(cushion("linen", (0, 0, .06), (.42, .28, .12), .4, 5, .006), (X0 + .3, .62, .84), math.pi / 2), move(round_table("walnut", "walnut", .19, .45, .04, .1), (-6.65, -2.5, 0)), move(cushion("linen", (0, 0, .05), (.30, .22, .10), .4, 5, .006), (-6.65, -2.5, .45)), move(bigleaf(1.5, "ceramic"), (X0 + .6, -3.75, 0)))
    for x, y in ((-8.9, -2.75), (-7.1, -2.75), (-8.6, .6), (-8.6, 3.0), (-6.9, .6), (-6.9, 3.2)): r.down(x, y, H, 26, 62, .036)
    for x, y in ((-4.6, 4.0), (-.2, 4.0), (1.9, 3.95), (3.5, 3.95), (5.1, 3.95), (-4.4, -3.85), (-1.4, -3.85), (1.4, -3.85), (4.2, -3.85)): r.down(x, y, H, 24, 62, .036)
    r.bake(3072, 80)
run(build, "suite")
