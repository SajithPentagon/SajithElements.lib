"""Models the cabin by the lake in Blender and exports it to assets/models/cabin.glb (and blender/cabin.blend to look at).

    blender -b --factory-startup --python blender/cabin.py -- [preview.png]
    node scripts/compress-models.mjs cabin

Every plank, tile and bar is a timber of its own with bevelled edges. One mesh per material: wall, trim, deck, roof, door, iron, pane.
Vertex colour: the tone of the piece times soft shade (divided by 1.25, see src/cabin.js); uv: metres / 8, u along the grain (panes: 0 to 1).
Coordinates below are those of the page: x to the right, y up, z towards the porch. The sizes have to match src/cabin.js.
"""
import bpy, math, os, random, sys, traceback
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "..", "assets", "models", "cabin.glb")
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
LOG = open(os.path.join(HERE, "cabin.log"), "w")
W, D, H, RISE, FLOOR, PORCH = 4.4, 4.8, 2.5, 1.75, 0.5, 1.75      # width, depth, walls, gable, floor above the ground, porch
rnd = random.Random(2718); R = lambda a: rnd.uniform(-a, a)
V = lambda x, y, z: Vector((x, y, z)); X, Y, Z = V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)
sets = {}


def log(*a): LOG.write(" ".join(map(str, a)) + "\n"); LOG.flush()


class Set:
    def __init__(s): s.v, s.n, s.uv, s.c, s.f = [], [], [], [], []
    def vert(s, p, n, uv, c): s.v.append(p); s.n.append(n); s.uv.append(uv); s.c.append(c); return len(s.v) - 1
    def face(s, *i):
        a, b, c = (s.v[k] for k in i[:3]); g = (b - a).cross(c - a)
        s.f.append(tuple(i) if g.dot(sum((s.n[k] for k in i), Vector())) >= 0 else tuple(reversed(i)))


def tint(tone, warm=0.03):
    v, w = 1 + R(tone), 1 + R(warm); return (v * w, v, v / w)


def board(mat, c, L, U, l, h, d, bevel=0.008, tone=0.10, omit="", seg=None, col=None):
    """A timber of length l along L, height h along U, depth d along L x U, with bevelled edges. omit: hidden sides, of 'l r u d f b'."""
    s = sets.setdefault(mat, Set()); L = L.normalized(); N = L.cross(U).normalized(); U = N.cross(L); col = col or tint(tone)
    seg = seg or max(1, round(l / 0.7)); b = min(bevel, h * 0.4, d * 0.4); ou, ov = rnd.uniform(0, 2), rnd.uniform(0, 6)
    F, half, gone = [U, N, -U, -N], [h / 2, d / 2, h / 2, d / 2], ["u" in omit, "f" in omit, "d" in omit, "b" in omit]
    xs = [-(l / 2 - b) + (l - 2 * b) * i / seg for i in range(seg + 1)]; side, end = {}, {}
    for k in range(4):
        if gone[k]: continue
        j = (k + 1) % 4; run = sum(half[:k]) * 2
        for i, x in enumerate(xs):
            for e in (-1, 1):
                side[k, i, e] = s.vert(c + L * x + F[k] * half[k] + F[j] * e * (half[j] - b), F[k], ((x + l / 2 + ou) / 8, (ov + run + e * half[j]) / 8 % 1), col)
        for i in range(seg): s.face(side[k, i, -1], side[k, i + 1, -1], side[k, i + 1, 1], side[k, i, 1])
    for k in range(4):
        j = (k + 1) % 4
        if gone[k] or gone[j]: continue
        for i in range(seg): s.face(side[k, i, 1], side[k, i + 1, 1], side[j, i + 1, -1], side[j, i, -1])
    for e, i, name in ((-1, 0, "l"), (1, seg, "r")):
        if name in omit: continue
        for k in range(4):
            j = (k + 1) % 4; end[k] = s.vert(c + L * e * l / 2 + F[k] * (half[k] - b) + F[j] * (half[j] - b), L * e, (ou / 8, (ov + k * 0.05) / 8), tuple(q * 0.9 for q in col))
        s.face(*(end[k] for k in range(4)))
        for k in range(4):
            j = (k + 1) % 4
            if not gone[k]: s.face(side[k, i, -1], side[k, i, 1], end[k], end[k - 1 if k else 3])
            if not gone[k] and not gone[j]: s.face(side[k, i, 1], side[j, i, -1], end[k])


def rod(mat, a, b, r, sides=10, ends=None, tone=0.12):
    s = sets.setdefault(mat, Set()); L = (b - a).normalized(); q = Vector((0, 0, 1)).rotation_difference(L); col = tint(tone); ou = rnd.uniform(0, 7)
    ring = [q @ V(math.cos(math.tau * i / sides), math.sin(math.tau * i / sides), 0) for i in range(sides)]
    lo, hi = ([s.vert(p + n * r, n, (ou / 8 + u, i * r * 0.6 / 8), col) for i, n in enumerate(ring)] for p, u in ((a, 0), (b, (b - a).length / 8)))
    for i in range(sides): j = (i + 1) % sides; s.face(lo[i], lo[j], hi[j], hi[i])
    e = sets.setdefault(ends or mat, Set()); col = tint(tone)
    for p, n in ((a, -L), (b, L)): e.face(*[e.vert(p + d * r, n, (ou / 8, i * 0.01), col) for i, d in enumerate(ring)])


def quad(mat, c, L, U, w, h):
    s = sets.setdefault(mat, Set()); N = L.cross(U)
    s.face(*[s.vert(c + L * a * w / 2 + U * b * h / 2, N, ((a + 1) / 2, (b + 1) / 2), (0.8, 0.8, 0.8)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])


# ------------------------------------------------------------------ walls: lapped weatherboards
y0, step, slope = FLOOR, 0.2, RISE / (W / 2)
SIDE = {"front": (V(0, 0, D / 2), X), "back": (V(0, 0, -D / 2), -X), "left": (V(-W / 2, 0, 0), Z), "right": (V(W / 2, 0, 0), -Z)}      # middle of the wall, its direction seen from outside
holes = {"front": [(0, 0.98, 0, 2.05), (-1.42, 0.86, 0.85, 1.9), (1.42, 0.86, 0.85, 1.9)], **{k: [(0, 1.1, 0.85, 1.95)] for k in ("left", "right", "back")}}


def course(side, y, half, openings):
    O, L = SIDE[side]; N = L.cross(Y); at = [(-half, half)]
    for m, w, a, b in openings:
        if y + step * 0.5 > a and y - step * 0.5 < b: at = [q for p, e in at for q in ((p, min(e, m - w / 2)), (max(p, m + w / 2), e)) if q[1] - q[0] > 0.03]
    for p, e in at:
        cuts = [p, e]
        if e - p > 2.4: cuts.insert(1, p + (e - p) * rnd.uniform(0.3, 0.7))
        for a, b in zip(cuts, cuts[1:]):
            tilt = 0.115 + R(0.012)                                             # the lower edge stands out over the board below
            board("wall", O + L * (a + b) / 2 + Y * (y0 + y - 0.008) + N * (0.012 + R(0.002)), L, Y * math.cos(tilt) - N * math.sin(tilt), b - a - 0.006, step + 0.022, 0.032, 0.007, 0.13, "bu")


for side in SIDE:
    for i in range(round(H / step + 0.49)): course(side, step * (i + 0.5), (W if side in ("front", "back") else D) / 2, holes[side])
for side in ("front", "back"):
    y = H + step * 1.0
    while y < H + RISE - 0.12:
        half = (H + RISE - y - 0.02) / slope
        if half > 0.1: course(side, y, half, [(0, 0.5, H + 0.45, H + 0.95)] if side == "front" else [])
        y += step
    O, L = SIDE[side]; s = sets["wall"]; N = L.cross(Y)                         # behind the boards, up to the roof
    s.face(*[s.vert(O + L * a + Y * (y0 + b) - N * 0.05, N, (0, 0), (0.7, 0.7, 0.7)) for a, b in ((-W / 2, H), (W / 2, H), (0, H + RISE))])
    board("trim", O + Y * (y0 + H + 0.05) + N * 0.035, L, Y, W + 0.1, 0.15, 0.06)     # band under the gable
    for sx in (-1, 1):                                                          # boards along the slope, over the ends of the courses
        d = V(sx * W / 2, -RISE, 0).normalized(); ln = math.hypot(W / 2, RISE); board("trim", O + Y * (y0 + H + RISE) + d * ln / 2 + N * 0.04 - Y * 0.09, d, N.cross(d), ln, 0.15, 0.05)
for sx in (-1, 1):
    for sz in (-1, 1):                                                          # corner boards: two planks, one lapping the other
        board("trim", V(sx * (W / 2 + 0.055), y0 + H / 2, sz * (D / 2 - 0.02)), Y, Z, H + 0.06, 0.17, 0.03); board("trim", V(sx * (W / 2 - 0.02), y0 + H / 2, sz * (D / 2 + 0.055)), Y, X, H + 0.06, 0.18, 0.03)
    board("trim", V(sx * (W / 2 + 0.03), y0 + 0.02, 0), Z, Y, D + 0.1, 0.12, 0.07); board("trim", V(sx * (W / 2 + 0.03), y0 + H - 0.05, 0), Z, Y, D + 0.1, 0.13, 0.05)
board("trim", V(0, y0 + 0.02, -D / 2 - 0.03), X, Y, W + 0.1, 0.12, 0.07)


# ------------------------------------------------------------------ windows: casing, sill, sash, glazing bars
def window(side, m, w, a, b, bars=(1, 1), shutters=False):
    O, L = SIDE[side]; N = L.cross(Y); mid = O + L * m + Y * (y0 + (a + b) / 2); h = b - a
    at = lambda u, v, n: mid + L * u + Y * v + N * n
    quad("pane", at(0, 0, -0.022), L, Y, w, h)
    for s in (-1, 1):
        board("trim", at(s * (w / 2 + 0.045), 0, 0.03), Y, L, h + 0.02, 0.11, 0.09); board("trim", at(s * (w / 2 - 0.03), 0, 0.0), Y, L, h, 0.055, 0.045)      # casing, sash
        board("trim", at(0, s * (h / 2 - 0.03), 0.0), L, Y, w - 0.1, 0.06, 0.045)
    board("trim", at(0, h / 2 + 0.065, 0.04), L, Y, w + 0.26, 0.13, 0.10); board("trim", at(0, h / 2 + 0.145, 0.065), L, Y, w + 0.34, 0.035, 0.17)                  # head and its drip board
    board("trim", at(0, -h / 2 - 0.03, 0.075), L, Y - N * 0.12, w + 0.34, 0.05, 0.20); board("trim", at(0, -h / 2 - 0.10, 0.035), L, Y, w + 0.2, 0.09, 0.05)           # sill and apron
    for i in range(1, bars[0] + 1): board("trim", at(-w / 2 + w * i / (bars[0] + 1), 0, -0.004), Y, L, h - 0.1, 0.028, 0.032, 0.006)
    for i in range(1, bars[1] + 1): board("trim", at(0, -h / 2 + h * i / (bars[1] + 1), -0.002), L, Y, w - 0.1, 0.028, 0.032, 0.006)
    if shutters:
        sw = 0.44
        for s in (-1, 1):
            c = s * (w / 2 + 0.13 + sw / 2)
            for i in range(4): board("door", at(c + (i - 1.5) * sw / 4, 0, 0.055), Y, -L, h + 0.06, sw / 4 - 0.006, 0.028, 0.008, 0.12, "b")
            for v in (-0.33, 0.33): board("door", at(c, v * h, 0.08), L, Y, sw - 0.05, 0.085, 0.024, 0.006, 0.08, "b")
            d = L * s * (sw - 0.12) + Y * 0.58 * h; board("door", at(c, 0, 0.078), d, N.cross(d), d.length, 0.07, 0.02, 0.006, 0.08, "b")
            for v in (-0.33, 0.33): board("iron", at(s * (w / 2 + 0.16), v * h, 0.098), L, Y, 0.13, 0.028, 0.01, 0.003, 0.05, "b", 1)


window("front", -1.42, 0.86, 0.85, 1.9, (1, 2)); window("front", 1.42, 0.86, 0.85, 1.9, (1, 2)); window("front", 0, 0.5, H + 0.45, H + 0.95)
for k in ("left", "right", "back"): window(k, 0, 1.1, 0.85, 1.95, (2, 2), True)

# ------------------------------------------------------------------ door: planks, a small light, frame, hinges, ring
dz = D / 2
for i in range(6): board("door", V(-0.4 + i * 0.16, y0 + 0.66, dz + 0.005), Y, -X, 1.28, 0.1605, 0.05, 0.010, 0.10, "b")
for s in (-1, 1): board("door", V(s * 0.365, y0 + 1.66, dz + 0.005), Y, -X, 0.72, 0.235, 0.05, 0.010, 0.08, "b")
board("door", V(0, y0 + 1.95, dz + 0.005), X, Y, 0.5, 0.14, 0.05, 0.010, 0.08, "b"); board("door", V(0, y0 + 1.33, dz + 0.03), X, Y, 0.94, 0.10, 0.04, 0.010, 0.06, "b")
quad("pane", V(0, y0 + 1.63, dz - 0.015), X, Y, 0.5, 0.5); board("door", V(0, y0 + 1.63, dz), Y, X, 0.5, 0.03, 0.035, 0.006); board("door", V(0, y0 + 1.63, dz), X, Y, 0.5, 0.03, 0.035, 0.006)
board("door", V(0, y0 + 0.17, dz + 0.035), X, Y, 0.94, 0.15, 0.03, 0.010, 0.06, "b")
for y in (0.17, 1.33): board("iron", V(-0.27, y0 + y, dz + 0.056), X, Y, 0.40, 0.04, 0.012, 0.004, 0.05, "b")
board("iron", V(0.36, y0 + 1.0, dz + 0.034), Y, X, 0.2, 0.05, 0.012, 0.004); rod("iron", V(0.36, y0 + 1.02, dz + 0.03), V(0.36, y0 + 1.02, dz + 0.085), 0.012, 8); rod("iron", V(0.375, y0 + 1.02, dz + 0.085), V(0.25, y0 + 1.02, dz + 0.085), 0.013, 8)
for s in (-1, 1): board("trim", V(s * 0.55, y0 + 1.04, dz + 0.05), Y, X, 2.08, 0.13, 0.12)
board("trim", V(0, y0 + 2.14, dz + 0.055), X, Y, 1.30, 0.15, 0.13); board("trim", V(0, y0 + 2.23, dz + 0.08), X, Y, 1.40, 0.035, 0.19); board("deck", V(0, y0 + 0.02, dz + 0.08), X, Y, 1.0, 0.05, 0.16)

# ------------------------------------------------------------------ porch: deck, posts with brackets, rail, steps
pz, half, eave, gate = D / 2 + PORCH, W / 2, 2.14, 0.72
n = 15
for i in range(n): board("deck", V(0, FLOOR - 0.022 + R(0.002), dz + 0.05 + (PORCH + 0.02) * (i + 0.5) / n), X, Y, W + 0.10 + R(0.02), 0.045, (PORCH + 0.02) / n - 0.009, 0.007, 0.16, "d")
board("trim", V(0, FLOOR - 0.15, pz - 0.02), X, Y, W, 0.2, 0.06)
for s in (-1, 1): board("trim", V(s * (half - 0.02), FLOOR - 0.15, dz + PORCH / 2), Z, Y, PORCH, 0.2, 0.06)
for s in (-1, 1):
    px, pp = s * (half - 0.08), pz - 0.08
    board("trim", V(px, FLOOR + eave / 2, pp), Y, X, eave, 0.13, 0.13, 0.022); board("trim", V(px, FLOOR + 0.07, pp), Y, X, 0.14, 0.18, 0.18, 0.014); board("trim", V(px, FLOOR + eave - 0.03, pp), Y, X, 0.06, 0.19, 0.19, 0.012); board("trim", V(px, FLOOR + 0.99, pp), Y, X, 0.05, 0.16, 0.16, 0.01)
    board("trim", V(px, FLOOR + eave + 0.07, dz + PORCH / 2), Z, Y, PORCH, 0.15, 0.11)
    for dirn in (V(-s, 0, 0), V(0, 0, -1)):                                     # a curved brace on both sides of the post
        r, q = 0.40, [math.pi / 2 * i / 5 for i in range(6)]; c = V(px, FLOOR + eave - r, pp) + dirn * (r + 0.05)
        pts = [c - dirn * math.cos(a) * r + Y * math.sin(a) * r for a in q]
        for a, b in zip(pts, pts[1:]): e = b - a; board("trim", (a + b) / 2, e, dirn.cross(Y).cross(e), e.length + 0.022, 0.06, 0.055, 0.010, 0.04)
    board("trim", V(half * 0 + s * gate, FLOOR + 0.49, pp), Y, X, 0.98, 0.10, 0.10, 0.014); board("trim", V(s * gate, FLOOR + 0.995, pp), Y, X, 0.03, 0.14, 0.14, 0.01)
    l = half - 0.08 - gate; m = s * (gate + l / 2)
    for y, h, d in ((0.90, 0.045, 0.12), (0.845, 0.06, 0.05), (0.15, 0.07, 0.05)):
        board("trim", V(m, FLOOR + y, pp), X, Y, l - 0.08, h, d, 0.01); board("trim", V(px, FLOOR + y, dz + PORCH / 2 - 0.02), Z, Y, PORCH - 0.16, h, d, 0.01)
    for i in range(1, 10): board("trim", V(s * (gate + l * i / 10), FLOOR + 0.5, pp), Y, X, 0.66, 0.038, 0.038, 0.007, 0.05, "lr", 1)
    for i in range(1, 12): board("trim", V(px, FLOOR + 0.5, dz + (PORCH - 0.08) * i / 12), Y, X, 0.66, 0.038, 0.038, 0.007, 0.05, "lr", 1)
    # steps: stringer and hand rail
    d = V(0, -0.16, 0.29).normalized(); board("trim", V(s * 0.62, FLOOR - 0.38, pz + 0.42), d, X.cross(d) * -1, 1.12, 0.2, 0.055)
    foot = V(s * 0.72, 0, pz + 0.80); board("trim", foot + Y * 0.42, Y, X, 1.0, 0.09, 0.09, 0.014); board("trim", foot + Y * 0.935, Y, X, 0.03, 0.125, 0.125, 0.01)
    a, b = V(s * gate, FLOOR + 0.88, pz - 0.03), foot + Y * 0.80; board("trim", (a + b) / 2, b - a, Y, (b - a).length, 0.055, 0.07, 0.01)
board("trim", V(0, FLOOR + eave + 0.08, pz - 0.08), X, Y, W + 0.24, 0.17, 0.13, 0.012)
for i in range(3):
    top, z = FLOOR - 0.16 * (i + 1) + 0.02, pz + 0.16 + i * 0.29
    for k in (-1, 1): board("deck", V(0, top + R(0.002), z + k * 0.075), X, Y, 1.36 + R(0.015), 0.05, 0.142, 0.010, 0.16)
for i in range(6): board("trim", V(-half + 0.35 + i * (W - 0.7) / 5, FLOOR + eave + 0.2, pz + 0.02), V(0, -0.52, PORCH + 0.28), Y, 0.62, 0.10, 0.06, 0.008, 0.05)      # ends of the rafters
# a bench by the window, a mat, a stack of firewood
bx, bz = -1.40, dz + 0.36
for i in range(4): board("deck", V(bx, FLOOR + 0.42, bz - 0.155 + i * 0.104), X, Y, 1.10 + R(0.01), 0.032, 0.095, 0.008, 0.12)
for s in (-1, 1):
    for z in (-0.15, 0.15): board("deck", V(bx + s * 0.46, FLOOR + 0.20, bz + z), Y, X, 0.41, 0.06, 0.06, 0.008, 0.05)
    board("deck", V(bx + s * 0.46, FLOOR + 0.375, bz), Z, Y, 0.36, 0.06, 0.04, 0.008, 0.05); board("deck", V(bx + s * 0.46, FLOOR + 0.62, bz - 0.19), Y, X, 0.42, 0.06, 0.045, 0.008, 0.05)
    board("deck", V(bx + s * 0.50, FLOOR + 0.64, bz + 0.0), Z, Y, 0.40, 0.035, 0.07, 0.008, 0.05); board("deck", V(bx + s * 0.50, FLOOR + 0.53, bz + 0.16), Y, X, 0.21, 0.045, 0.045, 0.008, 0.05)
for y in (0.60, 0.74): board("deck", V(bx, FLOOR + y, bz - 0.165), X, Y, 1.04, 0.10, 0.026, 0.008, 0.10)
board("deck", V(0, FLOOR + 0.012, dz + 0.45), X, Y, 0.84, 0.022, 0.46, 0.008, col=(0.42, 0.40, 0.38))
for row in range(4):
    for i in range(6 - row): c = V(1.13 + (i + row / 2) * 0.118 + R(0.004), FLOOR + 0.06 + row * 0.101, dz + 0.30 + R(0.015)); rod("wall", c - Z * 0.19, c + Z * 0.19, 0.056 + R(0.004), 9, "deck")


# ------------------------------------------------------------------ roofs: thick tiles, every course lying on the one below
def roof(top, down, along, length, width, first=0.0):
    nrm = along.cross(down)
    if nrm.y < 0: along = -along; nrm = -nrm
    c, th = 0.235, 0.034; rows = math.ceil((length - 0.02) / c); c = (length - 0.02) / rows; tilt = math.atan(th / c)
    U = down * math.cos(tilt) + nrm * math.sin(tilt)
    for i in range(rows):
        z = -width / 2 - rnd.uniform(0, 0.2); ln = c + 0.09
        while z < width / 2:
            w = rnd.uniform(0.19, 0.29); a, b = max(z, -width / 2), min(z + w, width / 2); z += w
            if b - a < 0.05: continue
            dl = R(0.012); mid = top + along * (a + b) / 2 + down * ((i + 1) * c - ln / 2 + dl) + nrm * (0.025 + th * 0.5 + ln / 2 * math.sin(tilt) - 0.03 + R(0.002))
            board("roof", mid, along, U, b - a - 0.008, ln, th, 0.009, 0.22, "bd", 1)
    board("roof", top + down * length / 2 + nrm * 0.004, down, along.cross(down).cross(down) * -1, length - 0.05, width - 0.06, 0.012, 0.003, col=(0.45, 0.45, 0.45))      # dark felt, seen in the gaps
    board("wall", top + down * length / 2 - nrm * 0.02, down, along.cross(down).cross(down) * -1, length - 0.03, width - 0.05, 0.045, 0.006, 0.02, seg=5)     # the boarding below


top, L0 = y0 + H + RISE + 0.10, math.hypot(W / 2, RISE); run, RW = L0 + 0.42, D + 0.72
for s in (-1, 1):
    down = V(s * W / 2, -RISE, 0).normalized(); up = V(down.y * -s, down.x * s, 0); up = up if up.y > 0 else -up; ridge = V(0, top, 0)
    roof(ridge, down, Z, run, RW)
    for e in (-1, 1):                                                           # barge boards: a wide one and a thin one over it
        board("trim", ridge + down * (run / 2 - 0.0) - up * 0.075 + Z * e * (RW / 2 - 0.0), down, up, run + 0.03, 0.19, 0.045, 0.010, 0.04, seg=6); board("trim", ridge + down * run / 2 + up * 0.012 + Z * e * (RW / 2 + 0.012), down, up, run + 0.03, 0.05, 0.075, 0.008, 0.04)
    board("trim", ridge + down * (run - 0.03) - up * 0.075, Z, up, RW - 0.06, 0.09, 0.035, 0.008)      # fascia
    for i in range(10): board("trim", ridge + down * (L0 + 0.16) - up * 0.09 + Z * (-D / 2 + 0.06 + i * (D - 0.12) / 9), down, up, 0.44, 0.10, 0.055, 0.008, 0.05)
    n = 20                                                                      # ridge tiles
    for i in range(n):
        l = RW / n; board("roof", ridge + down * 0.085 + up * (0.075 + R(0.002)) + Z * (-RW / 2 + l * (i + 0.5)), Z * s * math.cos(0.07) + up * math.sin(0.07), down, l + 0.045, 0.19, 0.03, 0.009, 0.18, "b", 1)
for e in (-1, 1):                                                               # collar beam and post in the gable
    hy = 0.62; board("trim", V(0, top - hy, e * (RW / 2 - 0.0)), X, Y, 2 * hy / slope - 0.12, 0.09, 0.05, 0.010, 0.04); board("trim", V(0, top - hy / 2 - 0.02, e * (RW / 2 - 0.0)), Y, X, hy - 0.05, 0.09, 0.055, 0.010, 0.04)
pd = V(0, -0.52, PORCH + 0.28); pl = pd.length + 0.1; pd = pd.normalized(); pt = V(0, FLOOR + eave + 0.74, dz + 0.03); pn = V(0, pd.z, -pd.y)
roof(pt, pd, X, pl, W + 0.5)
board("trim", pt + pn * 0.08 + V(0, 0.03, 0.02), X, Y, 3.05, 0.09, 0.035, 0.008)
board("trim", pt + pd * (pl - 0.03) - pn * 0.07, X, pn, W + 0.44, 0.08, 0.035, 0.008)
for s in (-1, 1): board("trim", pt + pd * pl / 2 - pn * 0.045 + X * s * (W / 2 + 0.25), pd, pn, pl + 0.02, 0.13, 0.04, 0.009, 0.04)


# ------------------------------------------------------------------ shade, meshes, export
B = lambda p: Vector((p.x, -p.z, p.y))                                          # page to Blender axes


def shade():
    vs, fs = [], []
    for s in sets.values(): k = len(vs); vs += s.v; fs += [tuple(i + k for i in f) for f in s.f]
    for a, b, c, d in [((-9, 0, 9), (9, 0, 9), (9, 0, -9), (-9, 0, -9))]: k = len(vs); vs += [V(*a), V(*b), V(*c), V(*d)]; fs.append((k, k + 1, k + 2, k + 3))
    tree = BVHTree.FromPolygons(vs, fs); dirs = []
    for i in range(26): z = 1 - (i + 0.5) / 26; q = math.sqrt(1 - z * z); dirs.append(V(math.cos(i * 2.39996) * q, math.sin(i * 2.39996) * q, z))
    reach = 0.75
    for name, s in sets.items():
        if name == "pane": continue
        for i, (p, n) in enumerate(zip(s.v, s.n)):
            q = Vector((0, 0, 1)).rotation_difference(n); got = 0.0
            for d in dirs:
                hit = tree.ray_cast(p + n * 0.006, q @ d, reach)[3]; got += 1 if hit is None else 0.75 * hit / reach
            k = (0.50 + 0.50 * min(1, got / 26 * 1.15)) / 1.25; s.c[i] = tuple(min(1, c * k) for c in s.c[i])


LOOK = {"wall": (0.33, 0.18, 0.08), "trim": (0.87, 0.81, 0.72), "deck": (0.37, 0.23, 0.12), "roof": (0.08, 0.09, 0.10), "door": (0.03, 0.12, 0.14), "iron": (0.02, 0.02, 0.02), "pane": (0.9, 0.5, 0.15)}
try:
    bpy.ops.wm.read_factory_settings(use_empty=True); shade(); total = 0
    for name, s in sets.items():
        me = bpy.data.meshes.new(name); me.from_pydata([tuple(B(v)) for v in s.v], [], s.f); me.update()
        uv = me.uv_layers.new(name="UVMap"); col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        for lp in me.loops: uv.data[lp.index].uv = s.uv[lp.vertex_index]
        for i, c in enumerate(s.c): col.data[i].color = (*c, 1)
        for p in me.polygons: p.use_smooth = True
        me.normals_split_custom_set_from_vertices([tuple(B(n)) for n in s.n]); me.color_attributes.active_color = col
        m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = 0.7
        a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Col"; mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"; mx.inputs[0].default_value = 1; mx.inputs[7].default_value = (*[c * 1.25 for c in LOOK[name]], 1)
        nt.links.new(a.outputs[0], mx.inputs[6]); nt.links.new(mx.outputs[2], b.inputs["Base Color"])
        if name == "pane": b.inputs["Emission Color"].default_value = (1, 0.6, 0.2, 1); b.inputs["Emission Strength"].default_value = 0.9
        me.materials.append(m); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); ob.select_set(True)
        t = sum(len(f) - 2 for f in s.f); total += t; log(name, len(s.v), "verts", t, "tris")
    log("total", total)
    bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_normals=True, export_texcoords=True, export_materials="NONE", export_vertex_color="ACTIVE")
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "cabin.blend"), compress=True)
    if ARGS:
        s = bpy.context.scene; bpy.ops.mesh.primitive_plane_add(size=60); g = bpy.context.object; m = bpy.data.materials.new("g"); m.use_nodes = True; m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.2, 0.27, 0.12, 1); g.data.materials.append(m)
        l = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); l.data.energy = 3.4; l.data.angle = 0.03; l.rotation_euler = (math.radians(50), 0, math.radians(-38)); s.collection.objects.link(l)
        w = bpy.data.worlds.new("w"); w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.72, 0.8, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.7; s.world = w
        cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); s.collection.objects.link(cam); s.camera = cam; cam.data.lens = 42
        s.render.engine = "BLENDER_EEVEE"; s.render.resolution_x, s.render.resolution_y = 1200, 900; s.view_settings.view_transform = "Standard"
        for i, (p, t) in enumerate([((-6.5, 4.6, 10.5), (0, 2.1, 0.8)), ((1.6, 2.3, 8.6), (-0.1, 1.7, 2.2))]):
            cam.location = B(V(*p)); cam.rotation_euler = (B(V(*t)) - cam.location).to_track_quat("-Z", "Y").to_euler(); s.render.filepath = ARGS[0].replace(".png", f"{i}.png"); bpy.ops.render.render(write_still=True)
    log("done")
except Exception:
    log(traceback.format_exc())
