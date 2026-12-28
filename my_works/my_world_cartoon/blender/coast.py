"""Models the coast of the island: broken cliff rocks (close by and far off), the round stone landing at the end of each road, and the
surface of the open sea (Blender's Ocean modifier, taken as a tiling map of slopes and heights).

    blender -b --factory-startup --python blender/coast.py
    node scripts/bake-ocean.mjs                  -> assets/textures/ocean.webp
    node scripts/compress-models.mjs coast       -> assets/models/coast.glb
"""
import bpy, bmesh, math, os, random, struct, sys, traceback, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from mathutils import Euler, noise
import numpy as np

LOG = "coast.log"


def block(r, c, s, turn):
    """One piece of rock: a box broken along random planes."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2)
    for _ in range(15):
        n = Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 0.8))).normalized(); d = r.uniform(0.80, 1.08)
        g = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=n * d, plane_no=n, clear_outer=True)
        bmesh.ops.contextual_create(bm, geom=[e for e in g["geom_cut"] if isinstance(e, bmesh.types.BMEdge)])
    m = Euler(turn).to_matrix()
    for v in bm.verts: v.co = m @ Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2])) + Vector(c)
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); return bm


def crag(k):
    """Some pieces wedged together, weathered, about 2 m across; the top is near z = 1."""
    r = random.Random(100 + k); pieces = [((0, 0, -0.1), (0.72, 0.62, 0.95))] + [((r.uniform(-0.75, 0.75), r.uniform(-0.6, 0.6), r.uniform(-0.75, 0.05)), (r.uniform(0.32, 0.6), r.uniform(0.32, 0.55), r.uniform(0.4, 0.8))) for _ in range(5 if k % 2 else 4)]
    if k == 4: pieces = [((0, 0, -0.1), (0.95, 0.75, 0.55)), ((0.4, 0.2, 0.1), (0.4, 0.4, 0.4))]                      # a low boulder
    all_ = bpy.data.meshes.new(f"crag{k}"); out = bmesh.new()
    for c, s in pieces:
        b = block(r, c, s, (r.uniform(-0.3, 0.3), r.uniform(-0.3, 0.3), r.uniform(0, 6.28))); t = bpy.data.meshes.new("t"); b.to_mesh(t); out.from_mesh(t); b.free()
    out.to_mesh(all_); out.free(); ob = bpy.data.objects.new(f"crag{k}", all_); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new("weld", "REMESH"); m.mode = "VOXEL"; m.voxel_size = 0.045
    bpy.ops.object.modifier_apply(modifier="weld")
    for v in ob.data.vertices:                                                       # beds, cracks and wear
        p = v.co; n = v.normal; w = noise.noise(p * 2.3 + Vector((k * 7, 0, 0))) * 0.07 + noise.noise(p * 6.1) * 0.03 - 0.035 * max(0, math.sin((p.z + 0.12 * noise.noise(p * 1.7)) * 17)) ** 6
        v.co = p + n * w
    for suffix, tris in (("", 760), ("_far", 110)):
        o = ob.copy(); o.data = ob.data.copy(); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o
        d = o.modifiers.new("fewer", "DECIMATE"); d.ratio = tris / sum(len(p.vertices) - 2 for p in o.data.polygons); bpy.ops.object.modifier_apply(modifier="fewer")
        me = o.data; me.shade_smooth()
        if not suffix: me.set_sharp_from_angle(angle=math.radians(38))
        into(f"crag{k}{suffix}"); s = get("rock"); ids = {}; Q = lambda v: V(v.x, v.z, -v.y)
        for f in me.polygons:
            idx = []
            for l in f.loop_indices:
                vi = me.loops[l].vertex_index; n = me.corner_normals[l].vector; key = (vi, round(n.x, 2), round(n.y, 2), round(n.z, 2))
                if key not in ids: ids[key] = s.vert(Q(me.vertices[vi].co), Q(n))
                idx.append(ids[key])
            s.f.append(tuple(idx))
        bpy.data.objects.remove(o)
    bpy.data.objects.remove(ob)


def landing():
    """A round paved platform, 24 m across, y = 0 at its paving, with steps down to the sea on the +z side and the road coming in from -z."""
    into("landing"); r = random.Random(9); P = lambda a, d, y=0.0: V(math.sin(a) * d, y, math.cos(a) * d)
    lathe("coast_mortar", V(0, -0.3, 0), Y, [(12.0, 0), (12.0, 0.27), (0, 0.27)], 64)
    d = 0.75; cyl("coast_border", V(0, -0.1, 0), V(0, 0.0, 0), 0.72, 24, bevel=0.02)
    while d < 10.3:                                                                   # rings of setts
        w = 1.18; n = max(6, round(math.tau * (d + w / 2) / 1.75)); off = r.uniform(0, 1)
        for i in range(n):
            a0, a1 = ((i + off + e) / n * math.tau for e in (0, 1)); g = 0.018; t = 1 + r.uniform(-0.09, 0.09); s = get("coast_pave"); y = r.uniform(-0.008, 0.004); pts = []
            for q in range(4): pts.append((a0 + g / (d + 0.1) + (a1 - a0 - 2 * g / (d + 0.1)) * q / 3))
            for u, v in zip(pts, pts[1:]): s.face(*[s.vert(p, Y, t) for p in (P(u, d + g, y), P(v, d + g, y), P(v, d + w - g, y), P(u, d + w - g, y))])
        d += w
    n = 44
    for i in range(n):                                                                # the broad pale border and the low wall on it
        a = (i + 0.5) / n * math.tau; L = V(math.cos(a), 0, -math.sin(a)); board("coast_border", P(a, 11.2, 0.0), L, Y, math.tau * 11.2 / n - 0.03, 0.16, 1.6, bevel=0.025, tone=0.06, omit="d")
        p = P(a, 11.6)
        if (p.z > 0 and abs(p.x) < 3.2) or (p.z < 0 and abs(p.x) < 6.9): continue
        board("coast_wall", p + Y * 0.33, L, Y, math.tau * 11.6 / n - 0.02, 0.5, 0.5, bevel=0.03, tone=0.10, omit="d"); board("coast_border", p + Y * 0.64, L, Y, math.tau * 11.65 / n - 0.02, 0.13, 0.66, bevel=0.03, tone=0.05)
    for j in range(12):                                                               # the wall that holds it, in rough courses
        y, h, m = -0.35 - j * 0.5, 0.48, 40
        for i in range(m):
            a = (i + 0.5 * (j % 2)) / m * math.tau; board("coast_wall", P(a, 11.75 + j * 0.03 + r.uniform(0, 0.06), y), V(math.cos(a), 0, -math.sin(a)), Y, math.tau * 11.9 / m - 0.03, h - 0.03, 0.5, bevel=0.035, tone=0.13, omit="b")
    N, rise, go = 30, 0.185, 0.36
    for i in range(N):
        for k in range(3): board("coast_step", V((k - 1) * 1.72, -rise * (i + 0.5) - 0.02, 11.7 + go * i + 0.2), X, Y, 1.70, rise + 0.02, go + 0.12, bevel=0.018, tone=0.07, omit="db")
    for e in (-1, 1):
        for i in range(8):                                                            # the cheeks step down in blocks
            y = -rise * (i * 4) + 0.35; z = 11.9 + go * (i * 4 + 1.5); board("coast_wall", V(e * 2.95, y - 1.0, z), X, Y, 0.72, 2.2, go * 4 - 0.02, bevel=0.04, tone=0.10, omit="d"); board("coast_border", V(e * 2.95, y + 0.16, z), X, Y, 0.86, 0.14, go * 4 + 0.02, bevel=0.03, tone=0.05)
        for z, y in ((11.6, 0.55),): board("coast_wall", V(e * 2.95, y, z), X, Y, 1.0, 1.1, 1.0, bevel=0.05); board("coast_border", V(e * 2.95, y + 0.62, z), X, Y, 1.2, 0.16, 1.2, bevel=0.04)


def png(path, a):
    h, w, c = a.shape; raw = b"".join(b"\0" + a[y].tobytes() for y in range(h)); k = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    open(path, "wb").write(b"\x89PNG\r\n\x1a\n" + k(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + k(b"IDAT", zlib.compress(raw, 9)) + k(b"IEND", b""))


def ocean():
    """Red, green: slope along x and z; blue: height. 48 m, tiling."""
    me = bpy.data.meshes.new("ocean"); me.from_pydata([(0, 0, 0), (1, 0, 0), (1, 1, 0)], [], [(0, 1, 2)]); ob = bpy.data.objects.new("ocean", me); bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new("ocean", "OCEAN"); m.geometry_mode = "GENERATE"; m.resolution = m.viewport_resolution = 16; m.spatial_size = 48; m.size = 1; m.wind_velocity = 9; m.wave_scale = 1.6; m.wave_scale_min = 0.05; m.choppiness = 1.1; m.wave_alignment = 0.25; m.random_seed = 4; m.time = 3
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); n = round(math.sqrt(len(e.vertices))); co = np.empty(len(e.vertices) * 3, np.float32); e.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
    size = 48.0; N = n - 1; i = np.arange(len(co)); gx, gy = (i % n), (i // n); base = np.stack([gx, gy], 1) * size / N; flat = co[:, :2] - base; flat -= np.median(flat, 0)
    D = np.zeros((N, N, 3), np.float32); ok = (gx < N) & (gy < N); D[gy[ok], gx[ok], :2] = flat[ok] * N / size; D[gy[ok], gx[ok], 2] = co[ok, 2]
    M = 512; yy, xx = np.mgrid[0:M, 0:M].astype(np.float32) * N / M
    def at(x, y):
        x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = (x - x0)[..., None], (y - y0)[..., None]; g = lambda a, b: D[b % N, a % N]
        return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy
    u, v = xx.copy(), yy.copy()
    for _ in range(14): d = at(u, v); u, v = 0.5 * u + 0.5 * (xx - d[..., 0]), 0.5 * v + 0.5 * (yy - d[..., 1])       # the waves lean: which point of the still water ended up here
    h = at(u, v)[..., 2]; h -= h.mean(); px = size / M; sx, sy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px), (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px)
    k = np.percentile(np.abs(np.stack([sx, sy])), 99.5); q = np.percentile(np.abs(h), 99.8); b = lambda a: np.clip(a * 127 + 128, 0, 255).astype(np.uint8)
    png(os.path.join(HERE, "ocean.png"), np.ascontiguousarray(np.stack([b(sx / k), b(sy / k), b(h / q)], 2))); return f"ocean grid {n}, height {q:.2f} m, slope {k:.2f}\n"


try:
    bpy.ops.wm.read_factory_settings(use_empty=True); note = ocean(); bpy.ops.wm.read_factory_settings(use_empty=True)
    for k in range(5): crag(k)
    landing(); shade("landing", 0.9, 0.62, 14, skip=("coast_mortar",))
    look = {"rock": (0.35, 0.32, 0.28), "coast_pave": (0.5, 0.42, 0.33), "coast_border": (0.62, 0.56, 0.46), "coast_wall": (0.36, 0.33, 0.29), "coast_step": (0.55, 0.45, 0.32), "coast_mortar": (0.3, 0.27, 0.23)}
    write({"coast": [f"crag{k}{s}" for k in range(5) for s in ("", "_far")] + ["landing"]}, "coast.blend", look, {}, LOG, True)
    open(os.path.join(HERE, LOG), "a").write(note)
except Exception: open(os.path.join(HERE, LOG), "w").write(traceback.format_exc())
