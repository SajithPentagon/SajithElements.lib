"""Shapes shared by machines.py and airport.py. Page coordinates: x right, y up, z towards the viewer; metres.
Shapes are collected per object and material in `sets` and written as one mesh each, named `object__material`."""
import bpy, math, os, random, sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__)); MODELS = os.path.join(HERE, "..", "assets", "models")
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
V = lambda x, y, z: Vector((x, y, z)); X, Y, Z = V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)
rnd = random.Random(4711); R = lambda a: rnd.uniform(-a, a)
sets, obj = {}, ["x"]


class Set:
    def __init__(s): s.v, s.n, s.c, s.f = [], [], [], []
    def vert(s, p, n, c=1.0): s.v.append(Vector(p)); s.n.append(n); s.c.append(c); return len(s.v) - 1
    def face(s, *i):
        a, b, c = (s.v[k] for k in i[:3]); g = (b - a).cross(c - a)
        s.f.append(tuple(i) if g.dot(sum((s.n[k] for k in i), Vector())) >= 0 else tuple(reversed(i)))


def into(name): obj[0] = name
def get(mat): return sets.setdefault((obj[0], mat), Set())


def board(mat, c, L, U, l, h, d, bevel=0.008, tone=0.0, omit="", seg=1, k=None):
    """A box of length l along L, height h along U, depth d along L x U with bevelled edges. omit: hidden sides, of 'l r u d f b'."""
    s = get(mat); L = L.normalized(); N = L.cross(U).normalized(); U = N.cross(L); col = k if k else 1 + R(tone); b = min(bevel, h * 0.4, d * 0.4, l * 0.4)
    F, half, gone = [U, N, -U, -N], [h / 2, d / 2, h / 2, d / 2], ["u" in omit, "f" in omit, "d" in omit, "b" in omit]
    xs = [-(l / 2 - b) + (l - 2 * b) * i / seg for i in range(seg + 1)]; side = {}
    for k in range(4):
        if gone[k]: continue
        j = (k + 1) % 4
        for i, x in enumerate(xs):
            for e in (-1, 1): side[k, i, e] = s.vert(c + L * x + F[k] * half[k] + F[j] * e * (half[j] - b), F[k], col)
        for i in range(seg): s.face(side[k, i, -1], side[k, i + 1, -1], side[k, i + 1, 1], side[k, i, 1])
    for k in range(4):
        j = (k + 1) % 4
        if gone[k] or gone[j]: continue
        for i in range(seg): s.face(side[k, i, 1], side[k, i + 1, 1], side[j, i + 1, -1], side[j, i, -1])
    for e, i, name in ((-1, 0, "l"), (1, seg, "r")):
        if name in omit: continue
        end = [s.vert(c + L * e * l / 2 + F[k] * (half[k] - b) + F[(k + 1) % 4] * (half[(k + 1) % 4] - b), L * e, col) for k in range(4)]
        s.face(*end)
        for k in range(4):
            j = (k + 1) % 4
            if not gone[k]: s.face(side[k, i, -1], side[k, i, 1], end[k], end[k - 1])
            if not gone[k] and not gone[j]: s.face(side[k, i, 1], side[j, i, -1], end[k])


def box(mat, x, y, z, w, h, d, **o): board(mat, V(x, y, z), X, Y, w, h, d, **o)
def plate(mat, c, n, w, h, t, up=Y, **o):
    """A flat piece lying on a surface at c, facing n."""
    o.setdefault("omit", "b"); board(mat, c + n * t / 2, up.cross(n), up, w, h, t, **o)
def beam(mat, a, b, w, d, up=Y, **o):
    """From a to b; w: its size along `up`, d: across."""
    L = b - a; n = L.cross(up)
    if n.length < 1e-6: n = L.cross(X)
    board(mat, (a + b) / 2, L, n.cross(L), L.length, w, d, **o)


def frame(axis):
    a = axis.normalized(); u = a.cross(Y if abs(a.y) < 0.9 else X).normalized(); return a, u, a.cross(u)
def lathe(mat, base, axis, prof, sides=20, turn=0.0, tone=0.0):
    """Turned shape: prof [(radius, height along the axis)]; every step of it is one band with its own normals."""
    s = get(mat); a, u, v = frame(axis); col = 1 + R(tone)
    d = [u * math.cos(math.tau * i / sides + turn) + v * math.sin(math.tau * i / sides + turn) for i in range(sides)]
    for (r0, h0), (r1, h1) in zip(prof, prof[1:]):
        t = math.hypot(r1 - r0, h1 - h0)
        if t < 1e-7: continue
        nr, na = (h1 - h0) / t, -(r1 - r0) / t
        if nr < -1e-6 or (abs(nr) < 1e-6 and r0 < 1e-6): pass
        lo = [s.vert(base + a * h0 + e * r0, e * nr + a * na, col) for e in d] if r0 > 1e-6 else None; hi = [s.vert(base + a * h1 + e * r1, e * nr + a * na, col) for e in d] if r1 > 1e-6 else None
        if abs(nr) < 1e-6 and (lo is None or hi is None): s.face(*(lo or hi)); continue
        tip = None if lo and hi else s.vert(base + a * (h0 if lo is None else h1), a * (na or 1), col)
        for i in range(sides):
            j = (i + 1) % sides
            if lo and hi: s.face(lo[i], lo[j], hi[j], hi[i])
            else: s.face(*((lo[i], lo[j], tip) if lo else (hi[i], hi[j], tip)))
def cyl(mat, a, b, r, sides=20, bevel=0.006, tone=0.0, ends=True):
    h = (b - a).length; e = min(bevel, r * 0.4, h * 0.4); p = [(r - e, 0), (r, e), (r, h - e), (r - e, h)]
    lathe(mat, a, b - a, [(0, 0)] + p + [(0, h)] if ends else [(r, 0), (r, h)], sides, tone=tone)
def bolt(mat, p, n, r=0.012, h=0.010): lathe(mat, p, n, [(r, 0), (r, h * 0.7), (r * 0.7, h), (0, h)], 6)
def bolts(mat, c, n, ring, count, r=0.010, h=0.009, turn=0.0):
    a, u, v = frame(n)
    for i in range(count): t = math.tau * i / count + turn; bolt(mat, c + u * math.cos(t) * ring + v * math.sin(t) * ring, a, r, h)
def corners(mat, c, n, w, h, r=0.010, up=Y):
    s = up.cross(n)
    for a in (-1, 1):
        for b in (-1, 1): bolt(mat, c + s * a * w / 2 + up * b * h / 2, n, r, r * 0.8)


def tube(mat, pts, r, sides=8, steps=5, smooth=True):
    """A bent pipe or cable through the points."""
    s = get(mat)
    if smooth and len(pts) > 2:
        P = [pts[0] * 2 - pts[1]] + list(pts) + [pts[-1] * 2 - pts[-2]]; out = []
        for i in range(1, len(P) - 2):
            for k in range(steps):
                t = k / steps; a, b, c, d = P[i - 1:i + 3]; out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        pts = out + [pts[-1]]
    _, u, _ = frame(pts[1] - pts[0]); rows = []
    for i, p in enumerate(pts):
        a = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); u = (u - a * u.dot(a)).normalized(); v = a.cross(u)
        rows.append([s.vert(p + (u * math.cos(math.tau * k / sides) + v * math.sin(math.tau * k / sides)) * r, u * math.cos(math.tau * k / sides) + v * math.sin(math.tau * k / sides)) for k in range(sides)])
    for q, w in zip(rows, rows[1:]):
        for k in range(sides): j = (k + 1) % sides; s.face(q[k], q[j], w[j], w[k])


def poly(mat, pts, n=None, k=1.0):
    pts = [Vector(p) for p in pts]; n = n or (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized(); s = get(mat); s.face(*[s.vert(p, n, k) for p in pts])
def sheet(mat, A, B, na, k=1.0):
    """A smooth band between two lines of points, with a normal for every pair."""
    s = get(mat); a = [s.vert(p, n, k) for p, n in zip(A, na)]; b = [s.vert(p, n, k) for p, n in zip(B, na)]
    for i in range(len(A) - 1): s.face(a[i], a[i + 1], b[i + 1], b[i])
def text(mat, words, height, depth, c, n, up=Y):
    cu = bpy.data.curves.new("t", "FONT"); cu.body = words; cu.size = height * 1.38; cu.extrude = depth / 2; cu.align_x = "CENTER"; cu.align_y = "CENTER"; cu.resolution_u = 3
    o = bpy.data.objects.new("t", cu); bpy.context.scene.collection.objects.link(o); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); s = get(mat); r = up.cross(n)
    for p in me.polygons:
        q = p.normal; m = r * q.x + up * q.y + n * q.z; s.face(*[s.vert(c + r * me.vertices[i].co.x + up * me.vertices[i].co.y + n * me.vertices[i].co.z, m) for i in p.vertices])
    bpy.data.objects.remove(o)


# ------------------------------------------------------------------ shade and export
B = lambda p: Vector((p.x, -p.z, p.y))


def shade(name, reach, low=0.5, rays=24, skip=()):
    """Soft shade into the tone of every vertex of one object."""
    vs, fs = [], []
    for (o, _), s in sets.items():
        if o == name: k = len(vs); vs += s.v; fs += [tuple(i + k for i in f) for f in s.f]
    k = len(vs); vs += [V(-90, 0, 90), V(90, 0, 90), V(90, 0, -90), V(-90, 0, -90)]; fs.append((k, k + 1, k + 2, k + 3)); tree = BVHTree.FromPolygons(vs, fs); dirs = []
    for i in range(rays): z = 1 - (i + 0.5) / rays; q = math.sqrt(1 - z * z); dirs.append(V(math.cos(i * 2.39996) * q, math.sin(i * 2.39996) * q, z))
    for (o, mat), s in sets.items():
        if o != name or mat in skip: continue
        for i, (p, n) in enumerate(zip(s.v, s.n)):
            q = Z.rotation_difference(n); got = 0.0
            for d in dirs: hit = tree.ray_cast(p + n * reach * 0.012, q @ d, reach)[3]; got += 1 if hit is None else 0.75 * hit / reach
            s.c[i] *= low + (1 - low) * min(1, got / rays * 1.15)


def write(files, blend, look, glow={}, log=None, colors=False):
    """files: {glb name: [objects]}; look: colours by material for Blender only; glow: {material: (colour, strength)}; tones are stored divided by 1.25."""
    lg = open(os.path.join(HERE, log), "w"); mats, obs = {}, {}
    for (o, mat), s in sets.items():
        me = bpy.data.meshes.new(f"{o}__{mat}"); me.from_pydata([tuple(B(v)) for v in s.v], [], s.f); me.update()
        if colors:
            col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
            for i, c in enumerate(s.c): c = min(1, c / 1.25); col.data[i].color = (c, c, c, 1)
            me.color_attributes.active_color = col
        for p in me.polygons: p.use_smooth = True
        me.normals_split_custom_set_from_vertices([tuple(B(n)) for n in s.n])
        if mat not in mats:
            m = mats[mat] = bpy.data.materials.new(mat); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (*look.get(mat, (0.6, 0.6, 0.6)), 1); b.inputs["Roughness"].default_value = 0.2 if "glass" in mat else 0.5
            if mat in glow: b.inputs["Emission Color"].default_value = (*glow[mat][0], 1); b.inputs["Emission Strength"].default_value = glow[mat][1]
        me.materials.append(mats[mat]); ob = bpy.data.objects.new(f"{o}__{mat}", me); bpy.context.scene.collection.objects.link(ob); obs.setdefault(o, []).append(ob)
        lg.write(f"{o} {mat}: {sum(len(f) - 2 for f in s.f)} tris\n")
    for name, which in files.items():
        bpy.ops.object.select_all(action="DESELECT")
        for o in which:
            for ob in obs[o]: ob.select_set(True)
        kw = dict(export_vertex_color="ACTIVE") if colors else dict(export_vertex_color="NONE")
        bpy.ops.export_scene.gltf(filepath=os.path.join(MODELS, name + ".glb"), use_selection=True, export_normals=True, export_texcoords=False, export_materials="EXPORT", **kw)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, blend), compress=True)
    lg.write("done\n"); lg.close()
