"""Modelling and light-baking kit shared by every scene (metres, z up).

A Room collects parts by material. bake() joins them, unwraps them into one light map, lets Cycles work out all light that falls on every surface
(hidden LEDs, lamps, dusk from the windows, everything bounced between coloured walls) and writes
    out/<name>.glb        the geometry; the page paints it by material name (src/materials.js)
    out/<name>_light.png  the light, sRGB coded, 1 = the "scale" written to out/<name>.json
Units: 1 u and 1 v of the first uv map = 1 metre, the grain of wood along u."""
import bpy, bmesh, json, math, os, random, sys, time
import numpy as np
from mathutils import Matrix, Vector, noise
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "out"); TEX = os.path.join(HERE, "..", "assets", "textures"); TAU = math.tau
os.makedirs(OUT, exist_ok=True)

#            mean colour (for the colour the light picks up), roughness, metal
MATS = {
    "marble": ((.80, .74, .66), .15, 0), "marble_dark": ((.022, .018, .016), .12, 0), "travertine": ((.63, .52, .39), .5, 0), "plaster": ((.80, .75, .68), .9, 0), "plaster_warm": ((.56, .47, .37), .9, 0),
    "walnut": ((.115, .053, .025), .45, 0), "oak": ((.30, .17, .085), .4, 0), "bronze": ((.28, .20, .13), .35, 1), "brass": ((.70, .52, .31), .25, 1), "black": ((.02, .019, .018), .5, 0), "steel": ((.5, .5, .5), .3, 1),
    "cream": ((.68, .60, .49), .95, 0), "boucle": ((.72, .66, .57), .95, 0), "taupe": ((.30, .235, .18), .95, 0), "rust": ((.32, .115, .045), .95, 0), "leather": ((.20, .085, .035), .5, 0), "navy": ((.035, .045, .065), .95, 0), "linen": ((.82, .79, .74), .95, 0),
    "curtain": ((.42, .34, .26), .95, 0), "sheer": ((.85, .82, .77), 1, 0), "rug_lobby": ((.52, .42, .31), 1, 0), "rug_suite": ((.60, .53, .45), 1, 0), "art1": ((.4, .32, .24), .8, 0), "art2": ((.6, .5, .4), .8, 0),
    "leaf": ((.045, .085, .025), .6, 0), "soil": ((.03, .02, .014), 1, 0), "bark": ((.11, .075, .05), .9, 0), "ceramic": ((.82, .80, .76), .2, 0), "clay": ((.30, .17, .10), .8, 0), "flower": ((.78, .70, .62), .8, 0), "book": ((.45, .38, .30), .8, 0), "screen": ((.01, .01, .012), .1, 0),
    "asphalt": ((.045, .046, .05), .8, 0), "paving": ((.40, .35, .29), .6, 0), "grass": ((.03, .05, .015), 1, 0), "hedge": ((.02, .035, .012), 1, 0), "white": ((.75, .75, .74), .6, 0), "stone_dark": ((.09, .08, .075), .5, 0), "panel": ((.24, .20, .17), .5, .3), "roomback": ((.45, .33, .22), .9, 0),
}
# light of their own (colour, strength in the bake) and glass: they get no light map
WARM = (1.0, .76, .50)
GLOW = {"led": (WARM, 9.0), "lamp": ((1, .74, .46), 7.0), "onyx": ((1, .62, .28), 2.6), "downlight": ((1, .78, .52), 14.0), "candle": ((1, .55, .2), 12), "sign": ((1, .8, .55), 5), "window_lit": ((1, .68, .38), 2.2), "window_dim": ((1, .6, .3), .35)}
CLEAR = {"glass", "glass_dark", "glass_object", "water", "mirror", "wine", "bottle", "crystal"}


# ------------------------------------------------------------------ parts: [material, points, faces, uv per face corner]
class Part:
    __slots__ = ("mat", "V", "F", "U")
    def __init__(s, mat, V, F, U=None): s.mat, s.V, s.F, s.U = mat, [Vector(v) for v in V], F, U
def project(p, along=None):
    """Box projection in metres. along: the axis (0..2) the grain runs along."""
    ou, ov = random.random() * 3, random.random() * 3; p.U = []
    for f in p.F:
        a, b, c = p.V[f[0]], p.V[f[1]], p.V[f[2]]; n = (b - a).cross(c - a)
        if len(f) > 3: n = n + (c - a).cross(p.V[f[3]] - a)
        k = max(range(3), key=lambda i: abs(n[i])); i, j = [(1, 2), (0, 2), (0, 1)][k]
        if along == j: i, j = j, i
        p.U.append([(p.V[q][i] + ou, p.V[q][j] + ov) for q in f])
    return p
def from_bm(mat, bm, along=None):
    bm.verts.index_update(); p = Part(mat, [v.co.copy() for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces]); bm.free(); return project(p, along)
def box(mat, c, s, bevel=0.0, seg=1, fit=False):
    """A box by its centre and size; the grain follows its longest side. fit: every face carries the whole picture once."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
    b = min(bevel, min(s) * 0.49)
    if b > 0: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=b, segments=seg, profile=0.5, affect="EDGES")
    p = from_bm(mat, bm, max(range(3), key=lambda i: s[i]))
    if fit:
        k = min(range(3), key=lambda i: s[i]); i, j = [(1, 2), (0, 2), (0, 1)][k]; p.U = [[(p.V[q][i] / s[i] + .5, p.V[q][j] / s[j] + .5) for q in f] for f in p.F]
    return [Part(p.mat, [v + Vector(c) for v in p.V], p.F, p.U)]
def b2(mat, x0, y0, z0, x1, y1, z1, bevel=0.0, seg=1, fit=False): return box(mat, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (abs(x1 - x0), abs(y1 - y0), abs(z1 - z0)), bevel, seg, fit)
def lathe(mat, prof, n=24, c=(0, 0, 0)):
    """Turned round z: prof is [(radius, height)] from the bottom up (outside), closed where the radius is 0."""
    V, F, U = [], [], []; run = 0; R = max(r for r, _ in prof); L = []
    for i, (r, z) in enumerate(prof):
        if i: run += math.hypot(r - prof[i - 1][0], z - prof[i - 1][1])
        L.append(run)
        for k in range(n): V.append((c[0] + math.cos(TAU * k / n) * r, c[1] + math.sin(TAU * k / n) * r, c[2] + z))
    for i in range(len(prof) - 1):
        for k in range(n):
            q = (k + 1) % n; f = (i * n + k, i * n + q, (i + 1) * n + q, (i + 1) * n + k); u0, u1 = TAU * R * k / n, TAU * R * (k + 1) / n; uv = [(L[i], u0), (L[i], u1), (L[i + 1], u1), (L[i + 1], u0)]
            if prof[i][0] < 1e-6: f, uv = (f[0], f[2], f[3]), [uv[0], uv[2], uv[3]]
            elif prof[i + 1][0] < 1e-6: f, uv = (f[0], f[1], f[2]), uv[:3]
            F.append(f); U.append(uv)
    return [Part(mat, V, F, U)]
def cyl(mat, x, y, z0, z1, r, n=24, r1=None, bevel=0.004):
    r1 = r if r1 is None else r1; b = min(bevel, r * .4, abs(z1 - z0) * .4); return lathe(mat, [(0, z0), (r - b, z0), (r, z0 + b), (r1, z1 - b), (r1 - b, z1), (0, z1)], n, (x, y, 0))
def tube(mat, path, r, n=8, closed=False):
    P = [Vector(p) for p in path]; V, F, U = [], [], []; m = len(P); up = None; run = 0; L = []
    for i, p in enumerate(P):
        a, b = P[i - 1] if (i or closed) else p, P[(i + 1) % m] if (i < m - 1 or closed) else p; d = (b - a).normalized()
        if up is None: up = d.orthogonal().normalized()
        up = (up - d * up.dot(d)).normalized(); s = d.cross(up); rr = r[i] if isinstance(r, (list, tuple)) else r; run += (p - P[i - 1]).length if i else 0; L.append(run)
        for k in range(n): a_ = TAU * k / n; V.append(p + (up * math.cos(a_) + s * math.sin(a_)) * rr)
    for i in range(m if closed else m - 1):
        for k in range(n):
            j, q = (i + 1) % m, (k + 1) % n; F.append((i * n + k, i * n + q, j * n + q, j * n + k)); U.append([(L[i], k * .02), (L[i], k * .02 + .02), (L[j], k * .02 + .02), (L[j], k * .02)])
    if not closed:
        F += [tuple(range(n - 1, -1, -1)), tuple((m - 1) * n + k for k in range(n))]; U += [[(0, 0)] * n] * 2
    return [Part(mat, V, F, U)]
def cushion(mat, c, s, puff=0.25, n=7, wob=0.006, crown=0.0, seam=False):
    """A soft block: edges rounded by `puff` of the thickness, faces a little swollen (crown) and never quite even."""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2); bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=n, use_grid_fill=True)
    h = Vector(s) / 2; t = min(h); r = max(0.004, t * 2 * puff); r = min(r, t); off = Vector((random.random() * 50, random.random() * 50, 0))
    for v in bm.verts:
        # denser towards the edges, so the rounding has points to live on
        q = Vector([math.copysign(abs(a) ** 0.55, a) if abs(a) > 1e-6 else 0 for a in v.co]); p = Vector([q[i] * h[i] for i in range(3)])
        core = Vector([max(-(h[i] - r), min(h[i] - r, p[i])) for i in range(3)]); d = p - core
        if d.length > 1e-6: p = core + d.normalized() * r
        k = [1 - q[i] ** 2 for i in range(3)]; axis = min(range(3), key=lambda i: h[i]); sw = k[(axis + 1) % 3] * k[(axis + 2) % 3]
        if abs(q[axis]) > .3: p[axis] += math.copysign(crown * sw, q[axis])
        p += (d.normalized() if d.length > 1e-6 else Vector()) * wob * (noise.noise(p * 5 + off) * 1.6)
        v.co = p
    p = from_bm(mat, bm, 0); g = [Part(mat, [v + Vector(c) for v in p.V], p.F, p.U)]
    if seam:
        ax = min(range(3), key=lambda i: h[i]); i, j = [(1, 2), (0, 2), (0, 1)][ax]; path = []
        for k in range(40):
            a = TAU * k / 40; e = Vector((0, 0, 0)); ca, sa = math.cos(a), math.sin(a); e[i] = math.copysign(abs(ca) ** .22, ca) * h[i] * .99; e[j] = math.copysign(abs(sa) ** .22, sa) * h[j] * .99; path.append(e + Vector(c))
        g += tube(mat, path, 0.006, 5, True)
    return g
def pillow(mat, c, w, h, t=0.16, n=12):
    """A scatter cushion standing in the xz plane: pinched corners, full middle."""
    V, F = [], []; off = Vector((random.random() * 40, 3, 7))
    for side in (1, -1):
        for i in range(n + 1):
            for j in range(n + 1):
                u, v = i / n * 2 - 1, j / n * 2 - 1; e = max(0, (1 - u ** 4) * (1 - v ** 4)); pin = 1 - .07 * (u * u * (1 - v * v) + v * v * (1 - u * u))
                V.append((u * w / 2 * pin, side * t / 2 * e ** .55 * (1 + .25 * noise.noise(Vector((u * 2, v * 2, side)) + off)), v * h / 2 * pin))
    m = (n + 1) ** 2
    for i in range(n):
        for j in range(n):
            a = i * (n + 1) + j; F += [(a, a + 1, a + n + 2, a + n + 1), (m + a, m + a + n + 1, m + a + n + 2, m + a + 1)]
    p = project(Part(mat, V, F), 0); return move([p], c)
def drape(mat, x0, x1, z0, z1, y=0.0, amp=0.05, pitch=0.16, steps=8, rows=5):
    """A hanging curtain along x with soft uneven folds."""
    n = max(8, int(abs(x1 - x0) / pitch * steps)); V, F, U = [], [], []; s = random.random() * 90; run = 0; L = []; last = None
    for j in range(rows + 1):
        t = j / rows; z = z0 + (z1 - z0) * t
        for i in range(n + 1):
            x = x0 + (x1 - x0) * i / n; ph = TAU * x / pitch + 2.2 * noise.noise(Vector((x * 1.7, s, 0))); a = amp * (1.12 - .35 * t) * (.8 + .5 * noise.noise(Vector((x * 2.3, s + 9, t))))
            V.append((x + math.sin(ph * 2) * a * .18, y + math.sin(ph) * a, z))
            if j == 0:
                if last is not None: run += (Vector(V[-1]) - last).length
                last = Vector(V[-1]); L.append(run)
    for j in range(rows):
        for i in range(n): a = j * (n + 1) + i; F.append((a, a + 1, a + n + 2, a + n + 1)); z = [z0 + (z1 - z0) * q / rows for q in (j, j + 1)]; U.append([(L[i], z[0]), (L[i + 1], z[0]), (L[i + 1], z[1]), (L[i], z[1])])
    return [Part(mat, V, F, U)]
def sheet(mat, fn, nu, nv, size=(1, 1)):
    """A surface fn(u, v) -> point, u and v from 0 to 1."""
    V = [fn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]; F, U = [], []
    for j in range(nv):
        for i in range(nu): a = j * (nu + 1) + i; F.append((a, a + 1, a + nu + 2, a + nu + 1)); U.append([((i + p) / nu * size[0], (j + q) / nv * size[1]) for p, q in ((0, 0), (1, 0), (1, 1), (0, 1))])
    return [Part(mat, V, F, U)]
def move(g, by=(0, 0, 0), turn=0.0, scale=1.0, m=None):
    m = m or Matrix.Translation(Vector(by)) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Diagonal((scale, scale, scale, 1) if not isinstance(scale, tuple) else (*scale, 1)); return [Part(p.mat, [m @ v for v in p.V], p.F, p.U) for p in g]
def tilt(g, axis, angle, at=(0, 0, 0)): t = Matrix.Translation(Vector(at)); return move(g, m=t @ Matrix.Rotation(angle, 4, axis) @ t.inverted())
def leafblade(p, d, up, long, wide, bend=0.4, mat="leaf", n=3):
    d = Vector(d).normalized(); s = d.cross(Vector(up)); s = s.normalized() if s.length > 1e-4 else Vector((1, 0, 0)); u = s.cross(d); V, F, U = [], [], []; p = Vector(p)
    for i in range(n + 1):
        t = i / n; q = p + d * long * t - Vector((0, 0, 1)) * bend * long * t * t; w = wide * math.sin(math.pi * min(1, .12 + t * .88)) ** .8 * (1 if t < 1 else 0)
        V += [q - s * w + u * w * .25, q, q + s * w + u * w * .25]
        if i: a = (i - 1) * 3; F += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]; U += [[(0, t), (.5, t), (.5, t), (0, t)], [(.5, t), (1, t), (1, t), (.5, t)]]
    return [Part(mat, V, F, U)]


# ------------------------------------------------------------------ a room: parts, lights, baking
class Room:
    def __init__(s, name): s.name, s.parts, s.lights = name, [], 0; bpy.ops.wm.read_factory_settings(use_empty=True); s.log = open(os.path.join(OUT, name + ".log"), "w"); s.t0 = time.time()
    def say(s, *a): s.log.write(f"{time.time() - s.t0:6.1f} " + " ".join(map(str, a)) + "\n"); s.log.flush()
    def add(s, *gs):
        for g in gs: s.parts += g
    def _light(s, kind, at, power, colour, **k):
        l = bpy.data.lights.new("l", kind); l.energy = power; l.color = colour; ob = bpy.data.objects.new("l", l); ob.location = at; bpy.context.scene.collection.objects.link(ob); s.lights += 1
        for a, v in k.items(): setattr(l, a, v)
        return ob
    def area(s, at, size, power, to=(0, 0, -1), colour=WARM, spread=180):
        """A soft light of size (x, y) that shines towards `to`."""
        o = s._light("AREA", at, power, colour, shape="RECTANGLE", size=size[0], size_y=size[1], spread=math.radians(spread)); o.rotation_euler = Vector(to).to_track_quat("-Z", "Y").to_euler(); return o
    def spot(s, at, power, to=(0, 0, -1), angle=70, blend=.8, r=.03, colour=(1, .84, .65)):
        o = s._light("SPOT", at, power, colour, spot_size=math.radians(angle), spot_blend=blend, shadow_soft_size=r); o.rotation_euler = Vector(to).to_track_quat("-Z", "Y").to_euler(); return o
    def bulb(s, at, power, r=.08, colour=(1, .80, .57)): return s._light("POINT", at, power, colour, shadow_soft_size=r)
    def down(s, x, y, z, power=60, angle=62, r=.045):
        """A recessed downlight: a dark ring, a bright disc and its beam."""
        s.add(lathe("black", [(r + .012, z - .004), (r + .012, z - .001), (r, z - .001)], 16, (x, y, 0)), lathe("downlight", [(r, z - .0015), (0, z - .0015)], 16, (x, y, 0))); s.spot((x, y, z - .02), power, angle=angle)
    def sky(s, strength=1.0, turn=0.0):
        """The painted dusk sky is the light of the world outside. turn: which way the sunset lies."""
        w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree; bg = t.nodes["Background"]; e = t.nodes.new("ShaderNodeTexEnvironment"); e.image = bpy.data.images.load(os.path.join(TEX, "sky.webp")); m = t.nodes.new("ShaderNodeMapping"); c = t.nodes.new("ShaderNodeTexCoord")
        m.inputs["Rotation"].default_value = (0, 0, turn); t.links.new(c.outputs["Generated"], m.inputs[0]); t.links.new(m.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = strength
    def material(s, name):
        m = bpy.data.materials.get(name)
        if m: return m
        m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = False; t = m.node_tree; b = t.nodes["Principled BSDF"]
        if name in GLOW: c, k = GLOW[name]; b.inputs["Base Color"].default_value = (0, 0, 0, 1); b.inputs["Emission Color"].default_value = (*c, 1); b.inputs["Emission Strength"].default_value = k
        elif name in MATS: c, r, me = MATS[name]; b.inputs["Base Color"].default_value = (*c, 1); b.inputs["Roughness"].default_value = max(r, .3); b.inputs["Metallic"].default_value = me * .5
        return m
    def mesh(s, name, parts, uv2=False):
        order = sorted({p.mat for p in parts}); V, F, M, U = [], [], [], []
        for p in parts:
            o = len(V); V += [tuple(v) for v in p.V]; k = order.index(p.mat)
            for f, u in zip(p.F, p.U): F.append(tuple(i + o for i in f)); M.append(k); U += u
        me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); me.polygons.foreach_set("material_index", M); uv = me.uv_layers.new(name="UVMap"); uv.data.foreach_set("uv", np.array(U, "f").ravel()); me.polygons.foreach_set("use_smooth", [True] * len(F))
        for k in order: me.materials.append(s.material(k))
        ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
        if hasattr(me, "set_sharp_from_angle"): me.set_sharp_from_angle(angle=math.radians(40))
        w = ob.modifiers.new("w", "WEIGHTED_NORMAL"); w.keep_sharp = True; bpy.ops.object.modifier_apply(modifier="w"); return ob
    def unwrap(s, ob, margin):
        """One square for all of it; every part keeps its true size, so the light is equally sharp everywhere."""
        me = ob.data; l2 = me.uv_layers.new(name="Light"); me.uv_layers.active = l2; bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0, area_weight=0, correct_aspect=False, scale_to_bounds=False); bpy.ops.uv.select_all(action="SELECT"); bpy.ops.uv.average_islands_scale(); s.finer(ob); bpy.ops.uv.select_all(action="SELECT"); bpy.ops.uv.pack_islands(rotate=True, rotate_method="CARDINAL", margin_method="FRACTION", margin=margin, shape_method="AABB"); bpy.ops.object.mode_set(mode="OBJECT")
    def finer(s, ob, k=1.7):
        """Furniture is looked at from close by: its light is drawn finer than that of walls and floors."""
        bpy.ops.object.mode_set(mode="OBJECT"); me = ob.data; n = len(me.loops); uv = np.empty(n * 2, "f"); d = me.uv_layers["Light"].data; d.foreach_get("uv", uv); uv = uv.reshape(-1, 2); mi = np.empty(len(me.polygons), "i"); me.polygons.foreach_get("material_index", mi); ct = np.empty(len(me.polygons), "i"); me.polygons.foreach_get("loop_total", ct)
        soft = {"boucle", "cream", "taupe", "rust", "navy", "linen", "leather", "ceramic"}; fine = np.array([m.name in soft for m in me.materials]); leaf = np.array([m.name in ("leaf", "flower", "bark", "soil", "black", "screen") for m in me.materials]); f = np.where(fine[mi], k, np.where(leaf[mi], .5, 1.0)); land = {"asphalt": .22, "grass": .16, "hedge": .45, "soil": .3, "paving": .4 if s.name == "hotel" else 1}; f = f * np.array([land.get(m.name, 1.0) for m in me.materials])[mi]; uv *= np.repeat(f, ct)[:, None]; d.foreach_set("uv", uv.ravel()); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    def bake(s, res=2048, spp=96, bounces=6, group=None, exposure=None):
        sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; quick = "--fast" in sys.argv
        if quick: res, spp = res // 2, max(12, spp // 5)
        lit = [p for p in s.parts if p.mat in MATS]; own = [p for p in s.parts if p.mat not in MATS]; ob = s.mesh(s.name, lit); s.say("parts", len(s.parts), "faces", len(ob.data.polygons), "lights", s.lights)
        if s.name in ("floor", "hotel"):                                           # outside, against the blue evening, lamps look more amber
            for l in bpy.data.lights: l.color = (l.color[0], l.color[1] * .84, l.color[2] * .66); l.energy *= .6 if s.name == "floor" else .8
        s.unwrap(ob, 1.6 / res); s.say("unwrapped"); extra = [s.mesh(s.name + "_own", own)] if own else []
        clear = [s.mesh("x", [p for p in own if p.mat not in CLEAR])] if own else []
        for e in extra: e.hide_render = True                                       # glass lets the light pass: only what glows takes part
        img = bpy.data.images.new("light", res, res, float_buffer=True, alpha=False); img.colorspace_settings.name = "Non-Color"
        for m in ob.data.materials: n = m.node_tree.nodes.new("ShaderNodeTexImage"); n.image = img; m.node_tree.nodes.active = n
        c = sc.cycles; c.samples = spp; c.max_bounces = bounces; c.diffuse_bounces = bounces; c.glossy_bounces = 2; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 6; c.sample_clamp_direct = 0; c.use_light_tree = True; c.use_adaptive_sampling = False
        b = sc.render.bake; b.use_pass_direct = b.use_pass_indirect = True; b.use_pass_color = False; b.margin = 6; b.margin_type = "EXTEND"; b.use_clear = True
        bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); bpy.context.view_layer.objects.active = ob; ob.data.uv_layers.active = ob.data.uv_layers["Light"]; bpy.ops.object.bake(type="DIFFUSE"); s.say("baked", res, spp)
        a = np.empty(res * res * 4, "f"); img.pixels.foreach_get(a); a = a.reshape(res, res, 4)[..., :3]; np.save(os.path.join(OUT, s.name + "_raw.npy"), a.astype("f2")); a = s.denoise(a, res); s.say("denoised")
        k = float(np.percentile(a.max(-1), 99.7)) if exposure is None else exposure; a = np.clip(a / k, 0, 1); a = np.where(a <= .0031308, a * 12.92, 1.055 * np.power(np.maximum(a, 1e-8), 1 / 2.4) - .055); a = a + (np.random.default_rng(1).random(a.shape) - .5) / 255
        o = bpy.data.images.new("o", res, res, alpha=False); o.colorspace_settings.name = "Non-Color"; o.pixels.foreach_set(np.concatenate([np.clip(a, 0, 1), np.ones((res, res, 1))], -1).astype("f").ravel()); o.filepath_raw = os.path.join(OUT, s.name + "_light.png"); o.file_format = "PNG"; o.save()
        for e in clear: bpy.data.objects.remove(e)
        bpy.ops.object.select_all(action="DESELECT")
        for e in [ob] + extra: e.hide_render = False; e.select_set(True)
        for m in bpy.data.materials:
            for n in [n for n in m.node_tree.nodes if n.type == "TEX_IMAGE"]: m.node_tree.nodes.remove(n)
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, s.name + ".glb"), use_selection=True, export_normals=True, export_texcoords=True, export_materials="EXPORT", export_vertex_color="NONE"); json.dump({"scale": k}, open(os.path.join(OUT, s.name + ".json"), "w")); s.say("scale", k); s.say("done")
    def denoise(s, a, res):
        """Open Image Denoise through the compositor."""
        try:
            sc = bpy.data.scenes.new("dn"); src = bpy.data.images.new("src", res, res, float_buffer=True, alpha=False); src.colorspace_settings.name = "Non-Color"; src.pixels.foreach_set(np.concatenate([a, np.ones((res, res, 1), "f")], -1).astype("f").ravel()); p = os.path.join(OUT, s.name + "_src.exr"); src.filepath_raw = p; src.file_format = "OPEN_EXR"; src.save(); src = bpy.data.images.load(p); src.colorspace_settings.name = "Non-Color"
            g = bpy.data.node_groups.new("dn", "CompositorNodeTree"); g.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor"); i, d, o = g.nodes.new("CompositorNodeImage"), g.nodes.new("CompositorNodeDenoise"), g.nodes.new("NodeGroupOutput"); i.image = src; g.links.new(i.outputs[0], d.inputs[0]); g.links.new(d.outputs[0], o.inputs[0]); sc.compositing_node_group = g
            cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam; sc.render.resolution_x = sc.render.resolution_y = res; sc.render.engine = "BLENDER_WORKBENCH"; sc.render.image_settings.file_format = "OPEN_EXR"; sc.render.image_settings.color_depth = "32"; sc.view_settings.view_transform = "Raw"; sc.render.use_compositing = True; q = os.path.join(OUT, s.name + "_dn.exr"); sc.render.filepath = q
            bpy.ops.render.render(write_still=True, scene="dn"); r = bpy.data.images.load(q); r.colorspace_settings.name = "Non-Color"; b = np.empty(res * res * r.channels, "f"); r.pixels.foreach_get(b); b = b.reshape(res, res, r.channels)[..., :3]; s.say("denoise mean", a.mean(), b.mean())
            for f in (p, q): os.remove(f)
            if abs(b.mean() - a.mean()) < .15 * a.mean() + 1e-4: return np.maximum(b, 0)
            s.say("denoised picture does not match, kept the raw one")
        except Exception as e: s.say("denoise failed", repr(e))
        return a
def run(fn, name):
    import traceback
    random.seed(5); r = Room(name)
    try: fn(r)
    except Exception: r.say(traceback.format_exc()); r.say("Error")
