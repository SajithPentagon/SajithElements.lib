"""Furniture. Everything stands on z = 0 round the origin and faces -y."""
from kit import *
R = random


def sofa(w=2.4, d=0.95, mat="boucle", seats=3, pillows=("rust", "taupe"), arm=0.2):
    g = b2("walnut", -w / 2 + .05, -d / 2 + .06, .06, w / 2 - .05, d / 2 - .04, .13, .008); s = (w - 2 * arm) / seats
    for x in (-w / 2 + .16, w / 2 - .16):
        for y in (-d / 2 + .14, d / 2 - .12): g += cyl("brass", x, y, 0, .07, .018, 10)
    g += cushion(mat, (0, d / 2 - .13, .43), (w, .24, .60), .42, 9, .004) + cushion(mat, (0, -.02, .22), (w - .06, d - .1, .18), .3, 6, .002)
    for k in (-1, 1): g += cushion(mat, (k * (w / 2 - arm / 2), -.02, .37), (arm, d - .06, .46), .45, 8, .004)
    for i in range(seats):
        x = -w / 2 + arm + s * (i + .5); g += cushion(mat, (x, -.10, .385), (s - .012, d - .30, .19), .40, 8, .005, .018, True) + tilt(cushion(mat, (x, d / 2 - .30, .64), (s - .03, .17, .42), .48, 8, .007, .025), "X", -.18, (x, d / 2 - .3, .5))
    for i, m in enumerate(pillows): k = -1 if i % 2 == 0 else 1; g += move(tilt(pillow(m, (0, 0, .23), .48, .46, .17), "X", -.38), (k * (w / 2 - arm - .24 - .12 * (i // 2)), d / 2 - .47 - .1 * (i // 2), .47), k * -.35 + R.uniform(-.1, .1))
    return g


def barrel(mat="boucle", base="brass", w=.80):
    """A round lounge chair: one padded shell that wraps the seat."""
    r = w / 2; t = .10
    def shell(u, v):
        a = math.radians(-215 + 250 * u + 0) ; h = .66 - .20 * (abs(u - .5) * 2) ** 2.4; q = v * TAU; rr = r - t / 2 + math.cos(q) * t / 2; z = .10 + (h - .10) * (.5 + .5 * math.copysign(abs(math.sin(q)) ** .35, math.sin(q))); end = min(1, min(u, 1 - u) * 14); rr = r - t / 2 + math.cos(q) * t / 2 * math.sqrt(max(0, 1 - (1 - end) ** 2)); return (math.cos(a) * rr, math.sin(a) * rr, z)
    g = sheet(mat, shell, 40, 20, (2.2, 1.2)); g = [Part(p.mat, [Vector((v.x, -v.y if False else v.y, v.z)) for v in p.V], p.F, p.U) for p in g]; g = move(g, (0, 0, 0), math.radians(180))
    seat = lathe(mat, [(0, .14), (r - .13, .14), (r - .10, .18), (r - .095, .36), (r - .12, .41), (r - .2, .435), (0, .445)], 32); return g + move(seat, (0, -.03, 0)) + cyl(base, 0, 0, 0, .025, r * .72, 32) + cyl(base, 0, 0, .02, .15, .05, 16)


def flute(mat, r, z0, z1, n=28, k=.07, c=(0, 0)):
    """A fluted column or table foot."""
    m = n * 4; V = []; F, U = [], []
    for z in (z0, z1):
        for i in range(m): a = TAU * i / m; q = r * (1 - k * abs(math.cos(a * n / 2)) ** 2.2); V.append((c[0] + math.cos(a) * q, c[1] + math.sin(a) * q, z))
    for i in range(m): j = (i + 1) % m; F.append((i, j, m + j, m + i)); u = [TAU * r * q / m for q in (i, i + 1)]; U.append([(z0, u[0]), (z0, u[1]), (z1, u[1]), (z1, u[0])])
    return [Part(mat, V, F, U)]


def round_table(top="marble", foot="bronze", r=.45, h=.74, t=.03, fr=None):
    fr = fr or r * .42; return lathe(top, [(0, h - t), (r - .02, h - t), (r, h - t + .012), (r, h - .008), (r - .008, h), (0, h)], 48) + flute(foot, fr, .02, h - t, 24) + cyl(foot, 0, 0, 0, .025, fr * 1.12, 40)


def dining_chair(mat="rust", leg="walnut"):
    g = cushion(mat, (0, -.01, .455), (.50, .49, .10), .45, 7, .003, .012, True)
    def back(u, v):
        a = math.radians(-14 + 208 * u); q = v * TAU; t = .055; e = min(1, min(u, 1 - u) * 12); k = math.sqrt(max(0, 1 - (1 - e) ** 2)); rx, ry = .275 + math.cos(q) * t / 2 * k, .27 + math.cos(q) * t / 2 * k; top = .80 - .13 * (abs(u - .5) * 2) ** 2.2; bot = .50 + .06 * (abs(u - .5) * 2); z = bot + (top - bot) * (.5 + .5 * math.copysign(abs(math.sin(q)) ** .4, math.sin(q))); return (math.cos(a) * rx, math.sin(a) * ry * (1 + (z - .5) * .25) - .0, z)
    g += sheet(mat, back, 30, 14, (1.2, .8))
    for x in (-1, 1):
        for y in (-1, 1): g += tube(leg, [(x * .245, y * .24 + (.02 if y > 0 else 0), 0), (x * .215, y * .205, .43)], [.011, .019], 10)
    g += tube(leg, [(-.215, .205, .42), (.215, .205, .42)], .012, 8) + tube(leg, [(-.215, -.205, .42), (.215, -.205, .42)], .012, 8); return g


def stool(mat="leather"):
    g = lathe(mat, [(0, .69), (.17, .69), (.195, .71), (.20, .75), (.185, .775), (.1, .785), (0, .787)], 32) + tube(mat, [(math.cos(a) * .19, math.sin(a) * .18, .93) for a in [math.radians(-8 + 196 * i / 20) for i in range(21)]], .032, 10)
    for k in (.25, .5, .75): a = math.radians(-8 + 196 * k); g += tube("brass", [(math.cos(a) * .185, math.sin(a) * .175, .74), (math.cos(a) * .19, math.sin(a) * .18, .92)], .008, 8)
    return g + cyl("brass", 0, 0, 0, .015, .20, 32) + cyl("brass", 0, 0, .01, .70, .022, 16) + tube("brass", [(math.cos(TAU * i / 24) * .15, math.sin(TAU * i / 24) * .15, .26) for i in range(24)], .009, 8, True) + tube("brass", [(-.15, 0, .26), (.15, 0, .26)], .007, 6)


def floor_lamp(room, x, y, h=1.62, power=45):
    room.add(move(cyl("brass", 0, 0, 0, .02, .15, 32) + cyl("brass", 0, 0, .02, h - .25, .010, 10) + shade(.20, .17, h - .30, .32), (x, y, 0))); room.bulb((x, y, h - .14), power)
def shade(r0, r1, z, h): return lathe("lamp", [(r0, z), (r1, z + h)], 32) + lathe("linen", [(r0 + .004, z - .003), (r0 + .004, z + .008)], 32) + lathe("linen", [(r1 + .004, z + h - .008), (r1 + .004, z + h + .003)], 32)
def table_lamp(room, x, y, z, power=14, body="ceramic"):
    room.add(move(lathe(body, [(0, 0), (.07, 0), (.075, .01), (.11, .08), (.115, .14), (.08, .22), (.025, .26), (.02, .30), (0, .30)], 32) + shade(.17, .13, .29, .22), (x, y, z))); room.bulb((x, y, z + .41), power)
def globe_pendant(room, x, y, z, top, r=.13, power=22):
    room.add(cyl("brass", x, y, z + r * .92, z + r + .05, .028, 16), cyl("black", x, y, z + r + .04, top, .004, 6), lathe("lamp", [(max(0, math.sin(math.pi * i / 14)) * r if 0 < i < 14 else 0, -math.cos(math.pi * i / 14) * r) for i in range(15)], 28, (x, y, z)), tube("brass", [(x + math.cos(TAU * i / 32) * r * 1.02, y + math.sin(TAU * i / 32) * r * 1.02, z) for i in range(32)], .006, 6, True)); room.bulb((x, y, z - r - .03), power, .06)
def dome_pendant(room, x, y, z, top, r=.24, power=30):
    room.add(lathe("bronze", [(r, z), (r * .97, z + .05), (r * .75, z + .15), (r * .35, z + .22), (.03, z + .24), (.02, z + .3), (0, z + .3)], 40, (x, y, 0)), lathe("brass", [(.02, z + .235), (r * .33, z + .212), (r * .73, z + .142), (r * .95, z + .045), (r, z)], 40, (x, y, 0)), cyl("black", x, y, z + .29, top, .004, 6), lathe("lamp", [(0, z + .06), (.045, z + .075), (.06, z + .12), (.03, z + .17), (0, z + .18)], 16, (x, y, 0))); room.spot((x, y, z + .02), power * 3.2, angle=125, blend=.6, r=.06); room.bulb((x, y, z + .02), power * .18, .05)


def pot(mat, r, h): return lathe(mat, [(0, 0), (r * .70, 0), (r * .74, .01), (r * .98, h * .75), (r, h - .015), (r * .98, h), (r * .90, h), (r * .88, h - .05), (0, h - .05)], 36) + lathe("soil", [(r * .89, h - .055), (0, h - .045)], 24)
def tree(h=2.6, potmat="clay", spread=.75, leaves=900, r=.27, ph=.5):
    """An olive tree in a pot: a forked, slightly crooked stem and many small leaves."""
    g = pot(potmat, r, ph); tips = []
    def limb(p, d, L, rad, lvl):
        path, rs = [p], [rad]; q = p
        for i in range(4): d = (d + Vector((R.gauss(0, .13), R.gauss(0, .13), R.gauss(.03, .05)))).normalized(); q = q + d * L / 4; path.append(q); rs.append(rad * (1 - .12 * (i + 1)))
        nonlocal g; g += tube("bark", path, rs, 8 if lvl < 2 else 5)
        if lvl == 3: tips.append((path, d)); return
        for k in range(3 if lvl else 3): a = TAU * k / 3 + R.uniform(-.5, .5); o = Vector((math.cos(a), math.sin(a), 0)); limb(q if k else path[3], (d * .75 + o * .75 * spread + Vector((0, 0, .25))).normalized(), L * R.uniform(.55, .75), rad * .58, lvl + 1)
        if lvl == 2: tips.append((path, d))
    H = h - ph; limb(Vector((0, 0, ph - .06)), Vector((R.gauss(0, .05), R.gauss(0, .05), 1)), H * .42, .032, 0)
    for i in range(int(leaves * 1.9)):
        path, d = R.choice(tips); k = R.uniform(.5, 4); a = int(min(3, k)); p = path[a].lerp(path[a + 1], k - a); e = (d * .7 + Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(.1, .8)))).normalized(); g += leafblade(p, e, (0, 0, 1), R.uniform(.09, .15), R.uniform(.014, .022), .25, n=2)
    return g
def palm_pot(h=1.9, potmat="ceramic", fronds=13, r=.24, ph=.42):
    g = pot(potmat, r, ph)
    for i in range(fronds):
        a = i * 2.39996; el = R.uniform(.9, 1.42) - .035 * i * .6; L = (h - ph) * R.uniform(.85, 1.12); d = Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el))); path = []; q = Vector((math.cos(a) * .04, math.sin(a) * .04, ph - .06))
        for k in range(13): t = k / 12; path.append(q.copy()); q = q + (d - Vector((0, 0, 1)) * t * 1.05 + Vector((math.cos(a), math.sin(a), 0)) * t * .5).normalized() * L / 12
        g += tube("leaf", path, [.009 * (1 - .8 * k / 12) for k in range(13)], 5)
        for k in range(8, 48):
            t = k / 48 * 12; j = min(11, int(t)); p = path[j].lerp(path[j + 1], t - j); dd = (path[j + 1] - path[j]).normalized(); s = dd.cross(Vector((0, 0, 1))).normalized(); w = math.sin(math.pi * (k - 6) / 46) ** .6
            for sg in (-1, 1): g += leafblade(p, dd * .55 + s * sg + Vector((0, 0, .25)), (0, 0, 1), .30 * w + .04, .011, .45, n=2)
    return g
def bigleaf(h=1.6, potmat="clay", n=16, r=.24, ph=.42):
    g = pot(potmat, r, ph)
    for i in range(n):
        a = i * 2.39996; el = R.uniform(.75, 1.4); L = (h - ph) * R.uniform(.45, .8); d = Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el))); p = Vector((0, 0, ph - .05)); q = p + d * L; g += tube("leaf", [p, p.lerp(q, .5) + Vector((0, 0, .04)), q], .008, 5) + leafblade(q, Vector((d.x, d.y, .25)), (0, 0, 1), R.uniform(.38, .55), R.uniform(.10, .15), .55, n=6)
    return g
def bouquet(h=.5, n=26, vase="ceramic", spread=.32, stems="flower"):
    g = lathe(vase, [(0, 0), (.06, 0), (.10, .05), (.115, .12), (.09, .20), (.045, .25), (.05, .28), (.042, .28), (.036, .25), (0, .2)], 32)
    for i in range(n):
        a = i * 2.39996; k = math.sqrt((i + .5) / n); p = Vector((0, 0, .24)); q = Vector((math.cos(a) * k * spread, math.sin(a) * k * spread, .28 + h * (1.05 - .55 * k * k) * R.uniform(.85, 1.1))); g += tube("leaf", [p, p.lerp(q, .55) + Vector((0, 0, .05)), q], .003, 4)
        for j in range(9): b = TAU * j / 9; g += leafblade(q, (math.cos(b), math.sin(b), .55 + .5 * (j % 3)), (0, 0, 1), .07, .026, -.2, stems, 2)
        if i % 2: g += leafblade(p.lerp(q, .6), (math.cos(a + 1), math.sin(a + 1), .5), (0, 0, 1), .20, .034, .4)
    return g
def books(n=3, w=.28, d=.20):
    g, z = [], 0
    for i in range(n): t = R.uniform(.022, .04); m = ("book", "navy", "linen", "rust")[(i + n) % 4]; g += move(box(m, (0, 0, t / 2), (w - .02 * i, d - .012 * i, t), .003), (0, 0, z), R.uniform(-.18, .18)); z += t
    return g
def bowl(mat="ceramic", r=.14): return lathe(mat, [(0, 0), (r * .4, 0), (r * .45, .01), (r, r * .5), (r * .98, r * .52), (r * .42, .03), (0, .025)], 36)
def tray(r=.2): return lathe("brass", [(0, 0), (r, 0), (r, .018), (r - .006, .018), (r - .006, .006), (0, .006)], 40)
def setting(x, y, turn):
    """A place at a table: plate, bowl, napkin, cutlery, two glasses. The guest sits at -y."""
    g = lathe("ceramic", [(0, .002), (.09, .002), (.140, .016), (.138, .019), (.09, .007), (0, .007)], 32) + lathe("stone_dark", [(0, .007), (.055, .007), (.098, .018), (.096, .021), (.055, .011), (0, .011)], 28) + cushion("linen", (0, 0, .024), (.13, .05, .022), .45, 3, .003)
    for dx, t in ((-.175, .012), (-.20, .012), (.175, .010)): g += box("brass", (dx, 0, .004), (t, .20, .004), .0015)
    g += glass(.18, .16) + glass(.10, .20, .8); return move(g, (x, y, 0), turn)
def glass(x, y, k=1.0): return lathe("glass_object", [(0, .001), (.033 * k, .002), (.032 * k, .005), (.005, .010), (.004, .095 * k), (.022 * k, .112 * k), (.040 * k, .15 * k), (.038 * k, .185 * k), (.032 * k, .215 * k)], 18, (x, y, 0))
def candle(): return lathe("glass_object", [(.035, 0), (.04, .01), (.04, .085)], 20) + cyl("ceramic", 0, 0, .002, .045, .032, 16) + lathe("candle", [(0, .05), (.006, .056), (.004, .07), (0, .082)], 8)
def picture(art, w, h, frame="bronze"): return b2(frame, -w / 2 - .02, -.035, -h / 2 - .02, w / 2 + .02, 0, h / 2 + .02, .004) + b2(art, -w / 2, -.040, -h / 2, w / 2, -.034, h / 2, fit=True)
def slats(mat, x0, x1, z0, z1, w=.04, gap=.035, d=.05, back="black"):
    """Upright battens in front of a dark board, in the xz plane, facing -y."""
    g = b2(back, x0, -.01, z0, x1, 0, z1); n = int((x1 - x0) / (w + gap)); p = (x1 - x0) / n
    for i in range(n): x = x0 + p * (i + .5); g += b2(mat, x - w / 2, -d, z0, x + w / 2, -.008, z1, .003)
    return g
def glazing(x0, x1, z0, z1, bays, rows=(), mat="bronze", w=.05, d=.12, pane="glass", fin=0):
    """A glass wall in the xz plane: mullions, transoms, panes. fin: how far the mullions stand out to -y."""
    g = b2(mat, x0, -d / 2, z0, x1, d / 2, z0 + .06, .004) + b2(mat, x0, -d / 2, z1 - .06, x1, d / 2, z1, .004) + b2(pane, x0, -.006, z0 + .03, x1, .006, z1 - .03)
    for i in range(bays + 1): x = x0 + (x1 - x0) * i / bays; g += b2(mat, x - w / 2, -d / 2 - fin, z0, x + w / 2, d / 2, z1, .005)
    for z in rows: g += b2(mat, x0, -d / 2 + .02, z - w / 2, x1, d / 2 - .02, z + w / 2, .004)
    return g
