"""Models a piece of meadow and a piece of forest floor, blade by blade and leaf by leaf, and photographs them from above as tiles that repeat.

    blender -b --factory-startup --python blender/ground.py -- meadow     (or: floor)
    node scripts/bake-ground.mjs          -> assets/textures/ground_meadow.webp, ground_floor.webp (colour) and ..._h.webp (height, roughness)

A tile is 4 m wide. Whatever reaches over its edge comes in again on the other side. The light is an even white sky, so the pictures hold
the colour of things and the shade between them, but no sun.
"""
import bpy, math, os, sys, traceback
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); WHAT = sys.argv[sys.argv.index("--") + 1]; S = 4.0; TOP = 0.13
rng = np.random.default_rng(7 if WHAT == "meadow" else 11); U = lambda a, b, n: rng.uniform(a, b, n)
lin = lambda c: np.where(np.asarray(c) <= 0.04045, np.asarray(c) / 12.92, ((np.asarray(c) + 0.055) / 1.055) ** 2.4)
V, F, C, base = [], [], [], 0


def waves(x, y, seed, lo=1, hi=4, n=10):
    """Soft patches that repeat with the tile, about 0 … 1."""
    q = np.random.default_rng(seed); s = np.zeros_like(x)
    for _ in range(n): a, b = q.integers(-hi, hi + 1, 2); s += np.sin(2 * np.pi * (a * x + b * y) / S + q.uniform(0, 6.28)) / math.sqrt(max(1, abs(a) + abs(b)))
    return 0.5 + 0.5 * np.tanh(s * 0.45)


def put(P, faces, col):
    """n copies of a small shape: P (n, k, 3), faces over k, col (n, 3) linear. Copies near an edge are repeated beyond the opposite one."""
    global base
    n, k, _ = P.shape; root = P[:, 0, :2]
    for ox in (-S, 0, S):
        for oy in (-S, 0, S):
            r = root + (ox, oy); on = (r[:, 0] > -0.35) & (r[:, 0] < S + 0.35) & (r[:, 1] > -0.35) & (r[:, 1] < S + 0.35)
            if not on.any(): continue
            Q = P[on] + (ox, oy, 0); m = len(Q); V.append(Q.reshape(-1, 3)); C.append(np.repeat(col[on], k, 0))
            for f in faces:
                t = np.asarray(f); F.append((base + np.arange(m)[:, None] * k + t[None, :]))
            base += m * k


def blades(n, long, wide, flat, colour, z=0.0, where=None):
    """Grass: narrow, bent over, in tufts. flat: how far it leans (0 upright, 1 lying)."""
    tx, ty = U(0, S, n // 14 + 1), U(0, S, n // 14 + 1); k = rng.integers(0, len(tx), n); loose = rng.random(n) < 0.45
    x = np.where(loose, U(0, S, n), tx[k] + rng.normal(0, 0.028, n)) % S; y = np.where(loose, U(0, S, n), ty[k] + rng.normal(0, 0.028, n)) % S
    if where is not None: on = rng.random(n) < where(x, y); x, y = x[on], y[on]; n = len(x)
    a = U(0, 2 * np.pi, n); L = U(*long, n); w = U(*wide, n); h = U(*flat, n); d = np.stack([np.cos(a), np.sin(a)], -1); s = np.stack([-d[:, 1], d[:, 0]], -1); o = np.stack([x, y], -1); P = np.zeros((n, 7, 3)); up = np.sqrt(np.maximum(0.02, 1 - h * h))
    for i, (t, ww) in enumerate(((0, 0.8), (0.42, 1.0), (0.78, 0.65))):
        c = o + d * (L * h * t ** 1.4)[:, None]; zz = z + L * up * (t - 0.42 * t * t)
        for e, j in ((-1, 0), (1, 1)): P[:, i * 2 + j, :2] = c + s * (e * w * ww / 2)[:, None]; P[:, i * 2 + j, 2] = zz + (0.0006 if e > 0 else 0)
    P[:, 6, :2] = o + d * (L * h)[:, None]; P[:, 6, 2] = z + L * up * 0.55; put(P, [(0, 1, 3, 2), (2, 3, 5, 4), (4, 5, 6)], colour(x, y, n))


def mixed(stops, spread=0.12):
    """A colour for each, drawn from a list of (weight, sRGB)."""
    W = np.array([w for w, _ in stops], float); K = lin([c for _, c in stops])
    def f(x, y, n): return np.clip(K[rng.choice(len(K), n, p=W / W.sum())] * (1 + rng.normal(0, spread, (n, 1))), 0.004, 0.9)
    return f


def ovals(n, long, wide, curl, colour, z, lobes=False, where=None):
    """Leaves lying about, a little curled, some on their side."""
    x, y = U(0, S, n), U(0, S, n)
    if where is not None: on = rng.random(n) < where(x, y); x, y = x[on], y[on]; n = len(x)
    N = 9; a = U(0, 2 * np.pi, n); L = U(*long, n); W = L * U(*wide, n); cu = U(*curl, n); tilt = rng.normal(0, 0.22, (n, 2)); zz = U(*z, n); P = np.zeros((n, 1 + 2 * N, 3)); T = np.linspace(-0.5, 0.5, N)
    prof = np.sin(np.pi * np.clip(np.linspace(0.02, 0.985, N), 0, 1) ** 0.8) ** 0.8
    if lobes: prof = prof * np.array([1, 0.75, 1.15, 0.7, 1.2, 0.72, 1.1, 0.8, 1])
    pts = np.zeros((n, 1 + 2 * N, 3))
    for i in range(N):
        for e, j in ((-1, 0), (1, 1)):
            q = 1 + i * 2 + j; u = T[i] * L; v = e * prof[i] * W / 2; pts[:, q, 0] = u; pts[:, q, 1] = v; pts[:, q, 2] = cu * (v * v / (W * 0.5) * 0.9 + u * u / L * 0.7) + (rng.normal(0, 0.0015, n))
    c, s = np.cos(a)[:, None], np.sin(a)[:, None]; P[:, :, 0] = x[:, None] + pts[:, :, 0] * c - pts[:, :, 1] * s; P[:, :, 1] = y[:, None] + pts[:, :, 0] * s + pts[:, :, 1] * c
    P[:, :, 2] = np.maximum(0.001, zz[:, None] + pts[:, :, 2] + pts[:, :, 0] * tilt[:, :1] + pts[:, :, 1] * tilt[:, 1:]); put(P, [(1 + i * 2, 2 + i * 2, 4 + i * 2, 3 + i * 2) for i in range(N - 1)], colour(x, y, n))


def sticks(n, long, thick, colour, z, bend=0.12):
    """Needles and twigs: three-sided, a little crooked."""
    x, y, a, L, t, zz = U(0, S, n), U(0, S, n), U(0, 2 * np.pi, n), U(*long, n), U(*thick, n), U(*z, n); P = np.zeros((n, 9, 3)); d = np.stack([np.cos(a), np.sin(a)], -1); s = np.stack([-d[:, 1], d[:, 0]], -1); b = rng.normal(0, bend, n) * L; rise = rng.normal(0, 0.10, n) * np.minimum(L, 0.05)
    for i, u in enumerate((-0.5, 0.0, 0.5)):
        c = np.stack([x, y], -1) + d * (L * u)[:, None] + s * (b * (u == 0))[:, None]; q = zz + rise * u
        P[:, i * 3, :2] = c - s * (t / 2)[:, None]; P[:, i * 3, 2] = q; P[:, i * 3 + 1, :2] = c; P[:, i * 3 + 1, 2] = q + t * 0.75; P[:, i * 3 + 2, :2] = c + s * (t / 2)[:, None]; P[:, i * 3 + 2, 2] = q
    put(P, [(0, 1, 4, 3), (1, 2, 5, 4), (3, 4, 7, 6), (4, 5, 8, 7)], colour(x, y, n))


def soil(lo, hi, bumps, height):
    """The ground itself: crumbs of earth."""
    N = 620; g = np.linspace(-0.05, S + 0.05, N); X, Y = np.meshgrid(g, g); q = np.random.default_rng(3); tile = lambda m: (lambda R: R[np.floor(Y / S * m).astype(int) % m, np.floor(X / S * m).astype(int) % m])(q.random((m, m)))
    f = waves(X, Y, 1, 1, 5) * 0.5 + waves(X, Y, 2, 6, 22, 40) * 0.5; crumb = tile(400) * 0.6 + tile(190) * 0.4; Z = (f * 0.7 + crumb * 0.3) * height
    k = np.clip(0.45 * f + 0.55 * crumb, 0, 1)[..., None]; col = lin(lo) * (1 - k) + lin(hi) * k; global base
    V.append(np.stack([X, Y, Z], -1).reshape(-1, 3)); C.append(col.reshape(-1, 3)); i = (np.arange(N - 1)[:, None] * N + np.arange(N - 1)[None, :]).ravel(); F.append(base + np.stack([i, i + 1, i + N + 1, i + N], -1)); base += N * N


def meadow():
    soil((0.17, 0.13, 0.08), (0.34, 0.27, 0.17), 0, 0.010); patch = lambda x, y: waves(x, y, 21, 1, 3)
    greens = [(5, (0.33, 0.42, 0.17)), (5, (0.28, 0.38, 0.15)), (4, (0.38, 0.46, 0.20)), (2, (0.44, 0.49, 0.23)), (1.6, (0.55, 0.50, 0.29)), (1.0, (0.62, 0.55, 0.36))]
    blades(52000, (0.03, 0.06), (0.003, 0.005), (0.5, 0.97), mixed([(3, (0.42, 0.36, 0.22)), (3, (0.50, 0.44, 0.27)), (2, (0.30, 0.32, 0.15))]))             # last year's, at the bottom
    blades(150000, (0.045, 0.095), (0.0026, 0.0046), (0.35, 0.92), mixed(greens), 0.004, lambda x, y: 0.72 + 0.28 * patch(x, y))
    blades(60000, (0.07, 0.125), (0.0028, 0.005), (0.40, 0.90), mixed(greens[:4], 0.16), 0.006, lambda x, y: np.clip(patch(x, y) * 1.5 - 0.45, 0, 1))
    clover = lambda x, y: np.clip(waves(x, y, 33, 2, 5) * 3 - 1.85, 0, 1)
    for _ in range(3): ovals(9000, (0.012, 0.020), (0.75, 0.95), (-0.1, 0.3), mixed([(2, (0.27, 0.40, 0.18)), (2, (0.33, 0.46, 0.22))]), (0.03, 0.055), False, clover)
    ovals(260, (0.025, 0.055), (0.28, 0.45), (0.0, 0.4), mixed([(3, (0.30, 0.41, 0.19)), (1, (0.40, 0.47, 0.22))]), (0.02, 0.05))


def floor():
    soil((0.10, 0.075, 0.05), (0.27, 0.20, 0.135), 0, 0.016); damp = lambda x, y: waves(x, y, 44, 1, 3)
    sticks(62000, (0.012, 0.024), (0.0011, 0.0018), mixed([(4, (0.40, 0.27, 0.16)), (4, (0.33, 0.22, 0.14)), (2, (0.48, 0.35, 0.22)), (1, (0.24, 0.18, 0.12))]), (0.006, 0.024))
    dead = [(4, (0.42, 0.29, 0.17)), (4, (0.34, 0.23, 0.14)), (2.4, (0.47, 0.34, 0.21)), (0.5, (0.54, 0.43, 0.29)), (0.5, (0.42, 0.24, 0.14)), (3, (0.23, 0.17, 0.12))]
    ovals(3600, (0.040, 0.085), (0.42, 0.62), (-0.2, 0.5), mixed([(1, (0.21, 0.155, 0.11)), (1, (0.29, 0.21, 0.14))]), (0.010, 0.018))                      # last year's, half rotted
    ovals(1500, (0.045, 0.095), (0.40, 0.62), (-0.4, 1.0), mixed(dead, 0.2), (0.018, 0.034), False, lambda x, y: 0.35 + 0.65 * waves(x, y, 51, 1, 4))
    ovals(520, (0.065, 0.120), (0.62, 0.90), (-0.3, 0.9), mixed(dead, 0.2), (0.020, 0.040), True, lambda x, y: 0.35 + 0.65 * waves(x, y, 52, 1, 4))
    blades(60000, (0.007, 0.018), (0.0016, 0.003), (0.2, 0.9), mixed([(3, (0.27, 0.33, 0.13)), (2, (0.34, 0.39, 0.16)), (1, (0.21, 0.27, 0.11))]), 0.014, lambda x, y: np.clip(damp(x, y) * 4 - 2.7, 0, 1))      # moss
    sticks(330, (0.05, 0.22), (0.0025, 0.007), mixed([(2, (0.30, 0.24, 0.19)), (1, (0.42, 0.36, 0.29))]), (0.018, 0.032), 0.05); sticks(26, (0.25, 0.55), (0.009, 0.017), mixed([(1, (0.28, 0.23, 0.19))]), (0.018, 0.026), 0.04)
    blades(1500, (0.05, 0.12), (0.003, 0.005), (0.4, 0.9), mixed([(2, (0.30, 0.38, 0.16)), (1, (0.52, 0.46, 0.28))]), 0.012, lambda x, y: np.clip(damp(x, y) * 3 - 1.6, 0, 1))


def photograph():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; v = np.concatenate(V).astype(np.float32); c = np.concatenate(C).astype(np.float32); quad = [f for f in F if f.shape[1] == 4]; tri = [f for f in F if f.shape[1] == 3]
    loops = np.concatenate([f.ravel() for f in quad] + [f.ravel() for f in tri]).astype(np.int32); sizes = np.concatenate([np.full(sum(map(len, quad)), 4), np.full(sum(map(len, tri)), 3)]).astype(np.int32); start = np.concatenate([[0], np.cumsum(sizes)[:-1]]).astype(np.int32)
    me = bpy.data.meshes.new(WHAT); me.vertices.add(len(v)); me.vertices.foreach_set("co", v.ravel()); me.loops.add(len(loops)); me.loops.foreach_set("vertex_index", loops); me.polygons.add(len(sizes)); me.polygons.foreach_set("loop_start", start); me.update(calc_edges=True)
    col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT"); col.data.foreach_set("color", np.concatenate([c, np.ones((len(c), 1), np.float32)], 1).ravel()); ob = bpy.data.objects.new(WHAT, me); sc.collection.objects.link(ob)
    m = bpy.data.materials.new("m"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = 1; b.inputs["Specular IOR Level"].default_value = 0; a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Col"; nt.links.new(a.outputs[0], b.inputs["Base Color"]); me.materials.append(m)
    hi = bpy.data.materials.new("h"); hi.use_nodes = True; nt = hi.node_tree; nt.nodes.clear(); g = nt.nodes.new("ShaderNodeNewGeometry"); sp = nt.nodes.new("ShaderNodeSeparateXYZ"); mu = nt.nodes.new("ShaderNodeMath"); mu.operation = "DIVIDE"; mu.inputs[1].default_value = TOP if WHAT == "meadow" else TOP * 0.45; em = nt.nodes.new("ShaderNodeEmission"); out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(g.outputs["Position"], sp.inputs[0]); nt.links.new(sp.outputs[2], mu.inputs[0]); nt.links.new(mu.outputs[0], em.inputs[0]); nt.links.new(em.outputs[0], out.inputs[0])
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; cam.ortho_scale = S; co = bpy.data.objects.new("c", cam); co.location = (S / 2, S / 2, 3); sc.collection.objects.link(co); sc.camera = co
    w = bpy.data.worlds.new("w"); w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1); sc.world = w
    sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 2; sc.cycles.diffuse_bounces = 2; sc.render.threads_mode = "FIXED"; sc.render.threads = 5; sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.color_mode = "RGB"
    sc.view_settings.view_transform = "Standard"; sc.cycles.samples = 20; sc.render.resolution_x = sc.render.resolution_y = 2048; sc.render.filepath = os.path.join(HERE, f"ground_{WHAT}.png"); bpy.ops.render.render(write_still=True)
    ob.data.materials[0] = hi; sc.view_settings.view_transform = "Raw"; sc.cycles.samples = 6; sc.render.resolution_x = sc.render.resolution_y = 1024; sc.render.filepath = os.path.join(HERE, f"ground_{WHAT}_h.png"); bpy.ops.render.render(write_still=True)
    return f"{WHAT}: {len(sizes)} faces\ndone\n"


try: (meadow if WHAT == "meadow" else floor)(); t = photograph()
except Exception: t = traceback.format_exc() + "Error"
open(os.path.join(HERE, f"ground_{WHAT}.log"), "w").write(t)
