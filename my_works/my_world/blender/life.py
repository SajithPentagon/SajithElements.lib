"""Models the small signs of life -> assets/models/life.glb: a rowing boat, the chimney of the cabin, and the parts of a person.

    blender -b --factory-startup --python blender/life.py
    node scripts/compress-models.mjs life

boat     lies along x, y = 0 at the waterline;  chimney  y = 0 where it comes out of the roof (the roof falls towards +x)
person   1.74 m, facing +z, feet at y = 0. head (skin), hair, hair_long, torso; upperarm hangs from the shoulder at its origin,
         forearm (sleeve, hand) from the elbow, thigh from the hip, shin from the knee, foot from the ankle (0.09 up); case (body, trim) a wheeled suitcase. src/life.js puts them together and lets them walk.
"""
import os, sys, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *


def loft(mat, rows, sides=14, k=1.0, cap=True):
    """A smooth skin over ellipses: rows [(centre, half width, half depth)] from the bottom up; ends run to a point."""
    s = get(mat); ring = lambda i, a: rows[i][0] + V(math.cos(a) * rows[i][1], 0, math.sin(a) * rows[i][2]); out = []
    for i in range(len(rows)):
        lo, hi = max(0, i - 1), min(len(rows) - 1, i + 1); r = []
        for j in range(sides):
            a = math.tau * j / sides; du = ring(i, a + 0.05) - ring(i, a - 0.05); dv = ring(hi, a) - ring(lo, a); n = dv.cross(du).normalized()
            if n.dot(V(math.cos(a), 0, math.sin(a))) < 0: n = -n
            r.append(s.vert(ring(i, a), n, k))
        out.append(r)
    for a, b in zip(out, out[1:]):
        for j in range(sides): q = (j + 1) % sides; s.face(a[j], a[q], b[q], b[j])
    if cap:
        for r, n, c in ((out[0], -Y, rows[0][0]), (out[-1], Y, rows[-1][0])):
            t = s.vert(c, n, k)
            for j in range(sides): s.face(r[j], r[(j + 1) % sides], t)


def ball(mat, c, rx, ry, rz, seg=14, k=1.0):
    loft(mat, [(c + Y * ry * math.sin(-math.pi / 2 + math.pi * (i + 0.35) / 8.7), rx * math.cos(-math.pi / 2 + math.pi * (i + 0.35) / 8.7), rz * math.cos(-math.pi / 2 + math.pi * (i + 0.35) / 8.7)) for i in range(9)], seg, k)


def person():
    into("head"); ball("skin", V(0, 1.625, 0.012), 0.076, 0.112, 0.092); loft("skin", [(V(0, 1.44, -0.012), 0.058, 0.056), (V(0, 1.50, -0.006), 0.052, 0.054), (V(0, 1.56, 0.0), 0.052, 0.056)], 12)
    loft("skin", [(V(0, 1.585, 0.098), 0.013, 0.012), (V(0, 1.60, 0.106), 0.014, 0.014), (V(0, 1.635, 0.097), 0.007, 0.008)], 6)
    for e in (-1, 1): ball("skin", V(e * 0.078, 1.62, 0.0), 0.010, 0.028, 0.017, 6)
    into("hair"); loft("hair", [(V(0, 1.60, -0.045), 0.072, 0.050), (V(0, 1.65, -0.022), 0.084, 0.079), (V(0, 1.69, -0.010), 0.084, 0.092), (V(0, 1.725, -0.004), 0.070, 0.082), (V(0, 1.745, -0.004), 0.040, 0.050)], 14)
    into("hairlong"); loft("hair", [(V(0, 1.42, -0.070), 0.070, 0.026), (V(0, 1.50, -0.062), 0.086, 0.040), (V(0, 1.60, -0.040), 0.090, 0.060), (V(0, 1.67, -0.014), 0.090, 0.086), (V(0, 1.725, -0.006), 0.074, 0.086), (V(0, 1.75, -0.004), 0.042, 0.052)], 14)
    into("torso"); loft("coat", [(V(0, 0.83, 0), 0.193, 0.158), (V(0, 0.92, 0), 0.178, 0.132), (V(0, 1.04, 0), 0.148, 0.106), (V(0, 1.20, 0.004), 0.166, 0.116), (V(0, 1.34, 0.004), 0.182, 0.116), (V(0, 1.41, -0.004), 0.178, 0.096), (V(0, 1.445, -0.007), 0.140, 0.082), (V(0, 1.475, -0.010), 0.088, 0.066), (V(0, 1.50, -0.010), 0.064, 0.060)], 16)
    box("coat", 0, 1.13, 0.112, 0.012, 0.54, 0.012, bevel=0.003, k=0.6)
    into("upperarm"); loft("coat", [(V(0, -0.305, 0), 0.030, 0.033), (V(0, -0.27, 0), 0.043, 0.046), (V(0, -0.12, 0), 0.050, 0.054), (V(0, -0.04, 0), 0.052, 0.058), (V(0, 0.0, 0), 0.044, 0.052), (V(0, 0.026, 0), 0.026, 0.034)], 10)
    into("forearm"); loft("coat", [(V(0, -0.235, 0.004), 0.033, 0.036), (V(0, -0.11, 0.002), 0.040, 0.042), (V(0, 0, 0), 0.043, 0.046), (V(0, 0.034, 0), 0.030, 0.033)], 10)
    loft("skin", [(V(0, -0.362, 0.030), 0.010, 0.018), (V(0, -0.335, 0.020), 0.015, 0.028), (V(0, -0.285, 0.008), 0.017, 0.036), (V(0, -0.225, 0.004), 0.021, 0.026)], 8); loft("skin", [(V(0, -0.318, 0.056), 0.007, 0.008), (V(0, -0.290, 0.046), 0.010, 0.011), (V(0, -0.255, 0.020), 0.010, 0.011)], 6)
    into("thigh"); loft("trouser", [(V(0, -0.495, 0.002), 0.034, 0.037), (V(0, -0.475, 0.002), 0.052, 0.055), (V(0, -0.44, 0.003), 0.060, 0.064), (V(0, -0.39, 0.004), 0.062, 0.067), (V(0, -0.22, 0.004), 0.076, 0.082), (V(0, -0.06, 0), 0.080, 0.092), (V(0, 0.02, 0), 0.066, 0.078), (V(0, 0.05, 0), 0.040, 0.050)], 12)
    into("shin"); loft("trouser", [(V(0, -0.385, -0.004), 0.050, 0.060), (V(0, -0.25, -0.010), 0.053, 0.062), (V(0, -0.12, -0.008), 0.057, 0.066), (V(0, -0.03, 0.001), 0.0585, 0.064), (V(0, 0, 0.002), 0.058, 0.062), (V(0, 0.03, 0.002), 0.051, 0.055), (V(0, 0.05, 0.002), 0.034, 0.037)], 12)
    into("foot"); loft("shoe", [(V(0, -0.09, 0.045), 0.044, 0.130), (V(0, -0.055, 0.045), 0.045, 0.128), (V(0, -0.025, 0.010), 0.040, 0.078), (V(0, 0.01, -0.006), 0.036, 0.046)], 12)
    into("case"); box("casebody", 0, 0.36, 0, 0.38, 0.54, 0.22, bevel=0.04); [box("casetrim", -0.12 + i * 0.08, 0.36, 0.112, 0.012, 0.46, 0.010, bevel=0.003) for i in range(4)]
    for e in (-1, 1): cyl("casetrim", V(e * 0.10, 0.62, -0.09), V(e * 0.10, 1.02, -0.09), 0.009, 6); [lathe("casetrim", V(e * 0.15 - 0.015, 0.045, z), X, [(0, 0), (0.045, 0), (0.045, 0.03), (0, 0.03)], 10) for z in (-0.08, 0.08)]
    cyl("casetrim", V(-0.11, 1.02, -0.09), V(0.11, 1.02, -0.09), 0.013, 8)


def boat():
    into("boat"); W_, T, DK = "boat_hull", "boat_trim", "boat_floor"; N = 18; L = 3.7
    def section(t):                                                                   # half width, sheer, keel at t from stern (0) to bow (1)
        w = 0.66 * (1 - max(0, (t - 0.42) / 0.58) ** 2.3) * (0.80 + 0.20 * min(1, t / 0.35)); return max(0.012, w), 0.42 + 0.26 * max(0, t - 0.35) ** 1.6 + 0.05 * (1 - t) ** 3, -0.16 + 0.34 * max(0, (t - 0.72) / 0.28) ** 2.2
    P = 6                                                                             # strakes: every plank overlaps the one below
    def at(t, u, out=0.0):
        w, top, keel = section(t); a = u * math.pi / 2; f = math.sin(a) ** 0.72; g = 1 - math.cos(a) ** 1.25; return V(-L / 2 + L * t, keel + (top - keel) * g, w * f + out)
    for e in (-1, 1):
        for q in range(P):
            u0, u1 = q / P + 0.01, (q + 1) / P + 0.03 if q < P - 1 else 1.0; tone = 1 + R(0.07)
            for face, off, inner in ((W_, 0.0, False), (DK, -0.022, True)):
                s = get(face)
                rows = []
                for i in range(N + 1):
                    t = i / N; a, b = at(t, u0, off + 0.014), at(t, u1, off); a.z *= e; b.z *= e; n = (at(min(1, t + 0.02), (u0 + u1) / 2) - at(max(0, t - 0.02), (u0 + u1) / 2)).cross(at(t, u1) - at(t, u0)).normalized()
                    if n.z < 0: n = -n
                    n = V(n.x, n.y, n.z * e); n = -n if inner else n; rows.append((s.vert(a, n, tone * (0.80 if not inner else 0.85)), s.vert(b, n, tone)))
                for a, b in zip(rows, rows[1:]): s.face(a[0], b[0], b[1], a[1])
        for i in range(N): a, b = at(i / N, 1.0), at((i + 1) / N, 1.0); a.z *= e; b.z *= e; beam(T, a + Y * 0.012, b + Y * 0.012, 0.045, 0.060, bevel=0.012, k=1.0)
        for x in (-0.25,): c = at(0.44, 1.0); c.z *= e; box(T, c.x, c.y + 0.05, c.z, 0.16, 0.06, 0.06, bevel=0.01); [cyl("boat_iron", V(c.x + d, c.y + 0.07, c.z), V(c.x + d, c.y + 0.17, c.z), 0.010, 6) for d in (-0.03, 0.03)]
    w, top, keel = section(0); poly(W_, [V(-L / 2, keel, 0)] + [V(-L / 2, at(0, u).y, at(0, u).z) for u in (0.2, 0.4, 0.6, 0.8, 1)] + [V(-L / 2, at(0, u).y, -at(0, u).z) for u in (1, 0.8, 0.6, 0.4, 0.2)], -X); poly(DK, [V(-L / 2 + 0.03, keel, 0)] + [V(-L / 2 + 0.03, at(0, u).y, at(0, u).z) for u in (0.2, 0.4, 0.6, 0.8, 1)] + [V(-L / 2 + 0.03, at(0, u).y, -at(0, u).z) for u in (1, 0.8, 0.6, 0.4, 0.2)], X); box(T, -L / 2 + 0.01, top + 0.01, 0, 0.06, 0.05, 2 * w, bevel=0.012)
    beam(T, V(L / 2 - 0.02, 0.14, 0), V(L / 2 + 0.02, 0.60, 0), 0.07, 0.07, X, bevel=0.015)
    for t in (0.16, 0.46, 0.74):                                                      # thwarts
        w, top, keel = section(t); [box(T, -L / 2 + L * t + d, 0.27, 0, 0.13, 0.030, 2 * w * 0.93, bevel=0.008, tone=0.06) for d in (-0.07, 0.07)]
    for i in range(5): box(DK, -0.15, -0.045, -0.24 + i * 0.12, 2.1, 0.02, 0.105, bevel=0.005, tone=0.07)
    for i in range(7): x = -1.35 + i * 0.42; w, top, keel = section((x + L / 2) / L); tube(T, [V(x, at((x + L / 2) / L, u).y + 0.012, z * (at((x + L / 2) / L, u).z - 0.035)) for u, z in ((0.97, 1), (0.6, 1), (0.25, 1), (0.25, -1), (0.6, -1), (0.97, -1))], 0.013, 6, 3)
    for e in (-1, 1):                                                                 # oars, shipped
        a, b = V(-1.25, 0.36, e * 0.16), V(1.05, 0.47, e * 0.30); cyl(T, a, b, 0.022, 8); d = (b - a).normalized(); beam(T, a - d * 0.55, a, 0.014, 0.13, bevel=0.006)
    tube("boat_rope", [V(L / 2 - 0.05, 0.56, 0), V(L / 2 - 0.25, 0.50, -0.45), V(L / 2 - 0.75, 0.42, -0.85), V(L / 2 - 1.1, 0.72, -1.02)], 0.014, 6, 6); lathe("boat_rope", V(1.15, 0.0, 0), Y, [(0.10, 0), (0.16, 0.02), (0.16, 0.06), (0.10, 0.08), (0.05, 0.05)], 16)


def chimney():
    into("chimney"); S, w = "chimney_stone", 0.62; r_ = random.Random(6)
    y = -0.55
    while y < 1.02:                                                                    # courses of rough stone, joints staggered
        h = r_.uniform(0.11, 0.16)
        for a, (n, l) in enumerate(((Z, X), (X, -Z), (-Z, -X), (-X, Z))):
            x = -w / 2
            while x < w / 2 - 0.02:
                q = min(w / 2 - x, r_.uniform(0.15, 0.30)); q = w / 2 - x if w / 2 - x - q < 0.08 else q; plate(S, V(0, y + h / 2, 0) + l * (x + q / 2) + n * (w / 2 - 0.03), n, q - 0.012, h - 0.012, 0.045 + r_.uniform(0, 0.025), bevel=0.014, omit="b", tone=0.16); x += q
        y += h
    box("chimney_mortar", 0, 0.22, 0, w - 0.05, 1.62, w - 0.05, bevel=0.01); box(S, 0, 1.07, 0, w + 0.14, 0.09, w + 0.14, bevel=0.02); box(S, 0, 1.14, 0, w + 0.02, 0.06, w + 0.02, bevel=0.02)
    lathe("chimney_pot", V(0, 1.16, 0), Y, [(0.17, 0), (0.15, 0.05), (0.125, 0.30), (0.15, 0.33), (0.15, 0.38), (0.105, 0.38), (0.10, 0.10), (0, 0.10)], 18)
    k = -1.75 / 2.2
    for e in (-1, 1): beam("chimney_lead", V(-w / 2 - 0.05, -k * -(-w / 2 - 0.05) + 0.03, e * (w / 2 + 0.03)), V(w / 2 + 0.05, k * (w / 2 + 0.05) + 0.03, e * (w / 2 + 0.03)), 0.12, 0.02, bevel=0.004)
    for e in (-1, 1): box("chimney_lead", e * (w / 2 + 0.03), k * e * (w / 2) + 0.05, 0, 0.02, 0.14, w + 0.1, bevel=0.004)


try:
    bpy.ops.wm.read_factory_settings(use_empty=True); person(); boat(); chimney(); shade("boat", 0.7, 0.5, 20); shade("chimney", 0.3, 0.6, 16); shade("torso", 0.3, 0.75, 12); shade("case", 0.3, 0.7, 12)
    look = {"skin": (0.6, 0.4, 0.3), "hair": (0.05, 0.03, 0.02), "coat": (0.1, 0.2, 0.3), "trouser": (0.05, 0.06, 0.09), "shoe": (0.03, 0.03, 0.03), "boat_hull": (0.55, 0.52, 0.45), "boat_trim": (0.3, 0.17, 0.08), "boat_floor": (0.36, 0.23, 0.12), "chimney_stone": (0.3, 0.27, 0.24)}
    write({"life": ["head", "hair", "hairlong", "torso", "upperarm", "forearm", "thigh", "shin", "foot", "case", "boat", "chimney"]}, "life.blend", look, {}, "life.log", True)
except Exception: open(os.path.join(HERE, "life.log"), "w").write(traceback.format_exc())
