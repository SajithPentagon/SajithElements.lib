"""Models the palms and ferns of the lake -> assets/models/plants.glb.

    blender -b --factory-startup --python blender/plants.py -- [preview.png]
    node scripts/compress-models.mjs plants

  palm0-1   one unit high: ringed stem (_stem), feathered fronds (_leaves), coconuts (_nuts)
  fern      one unit across half its spread: arched fronds with paired leaflets
  grass     a clump of thin blades, one unit high;  flower_stems, flower_heads  a handful of daisies;  litter  a few fallen leaves
Vertex colour as in trees.py. Red: soft shade; green: one tone per frond.
"""
import bpy, math, os, random, sys, traceback
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "..", "assets", "models", "plants.glb")
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
LOG = open(os.path.join(HERE, "plants.log"), "w"); TAU = math.tau; UP = Vector((0, 0, 1))
V3 = lambda x, y, z: Vector((x, y, z))


class Mesh:
    def __init__(s): s.v, s.n, s.c, s.f = [], [], [], []
    def vert(s, p, n, shade, tone): s.v.append(p); s.n.append(n.normalized()); s.c.append((shade, tone, 0, 1)); return len(s.v) - 1
    def object(s, name, rgb):
        me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in s.v], [], s.f); me.update()
        col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        for i, c in enumerate(s.c): col.data[i].color = c
        me.color_attributes.active_color = col
        for p in me.polygons: p.use_smooth = True
        me.normals_split_custom_set_from_vertices([tuple(n) for n in s.n])
        m = bpy.data.materials.new(name); m.use_nodes = True; m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*rgb, 1); me.materials.append(m)
        ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); LOG.write(f"{name}: {len(s.f)} faces\n"); return ob


def frond(m, root, yaw, length, rise, drop, leaf, pairs, width, tone, droop=0.35, rib=0.004, first=0.14, roll=0.0, single=False, low=0.45):
    """A rib that arches out and down, with a leaflet to either side at every step."""
    out = V3(math.cos(yaw), math.sin(yaw), 0); side0 = V3(-out.y, out.x, 0); side0 = side0 * math.cos(roll) + UP * math.sin(roll)
    at = lambda t: root + out * (length * (t - 0.12 * t * t * t)) + UP * (length * (rise * t - drop * t * t))
    tan = lambda t: (at(min(1, t + 0.02)) - at(max(0, t - 0.02))).normalized()
    shade = lambda t: low + (1 - low) * min(1, t * 1.7)
    prev = None                                                                       # the rib: a thin roof
    for i in range(0 if single else 7):
        t = i / 6; p, T = at(t), tan(t); S = side0; N = S.cross(T) if S.cross(T).z > 0 else T.cross(S); w = rib * (1.15 - t)
        row = [m.vert(p - S * w - N * w, N - S, shade(t) * 0.8, tone), m.vert(p + N * w * 0.6, N, shade(t) * 0.95, tone), m.vert(p + S * w - N * w, N + S, shade(t) * 0.8, tone)]
        if prev: m.f += [(prev[0], prev[1], row[1], row[0]), (prev[1], prev[2], row[2], row[1])]
        prev = row
    for i in range(pairs):
        t = first + (0.985 - first) * i / (pairs - 1); p, T = at(t), tan(t)
        N = side0.cross(T); N = N if N.z > 0 else -N; size = leaf * (math.sin(math.pi * min(1, (0.16 + 0.80 * t))) ** 0.75) * rnd.uniform(0.90, 1.08)
        for e in (-1, 1):
            ang = math.radians(62 - 34 * t + rnd.uniform(-5, 5)); d = (side0 * e * math.sin(ang) + T * math.cos(ang) + N * 0.18).normalized(); q = d.cross(N).normalized()
            tip = p + d * size - UP * size * droop * rnd.uniform(0.7, 1.3); mid = p + d * size * 0.45 + N * size * 0.05 - UP * size * droop * 0.12; w = width * (0.55 + 0.45 * math.sin(math.pi * t))
            n = (N * 0.8 + UP * 0.7 + d * 0.25).normalized(); s = shade(t)
            if single: m.f.append((m.vert(p - q * w, n, s * 0.82, tone), m.vert(p + q * w, n, s * 0.82, tone), m.vert(tip, n + d * 0.3, min(1, s * 1.1), tone)))
            else: m.f.append((m.vert(p, n, s * 0.74, tone), m.vert(mid - q * w, n - q * 0.35, s, tone), m.vert(tip, n + d * 0.4, min(1, s * 1.12), tone), m.vert(mid + q * w, n + q * 0.35, s * 0.93, tone)))


def palm(kind):
    global rnd
    rnd = random.Random(12 + kind * 5); bend = 0.17 + 0.07 * kind; TOP = 0.80; mid = lambda t: V3(bend * t * t, 0.012 * math.sin(t * 5), TOP * t)
    stem, rows, rings, sides = Mesh(), [], 26, 10
    for i in range(rings * 2 + 1):                                                    # old leaf scars: every ring flares and steps back
        t = i / (rings * 2); r = (0.0195 + 0.006 * (1 - t) + 0.016 * (1 - t) ** 9) * (1.09 if i % 2 else 0.95); T = (mid(min(1, t + 0.01)) - mid(max(0, t - 0.01))).normalized(); q = UP.rotation_difference(T)
        rows.append([stem.vert(mid(t) + q @ (V3(math.cos(TAU * k / sides), math.sin(TAU * k / sides), 0) * r * (1 + rnd.uniform(-0.05, 0.05))), q @ V3(math.cos(TAU * k / sides), math.sin(TAU * k / sides), 0.5 if i % 2 else -0.4), 0.95 if i % 2 else 0.52, 0.5) for k in range(sides)])
    for a, b in zip(rows, rows[1:]): stem.f += [(a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]) for k in range(sides)]
    crown = mid(1); leaves = Mesh()
    for n, rise, drop, ln in ((5, 1.25, 0.95, 0.30), (7, 0.72, 0.98, 0.375), (7, 0.24, 0.88, 0.375), (4, -0.25, 0.75, 0.31)):       # from the young upright ones to the old hanging ones
        turn = rnd.random() * TAU
        for i in range(n): frond(leaves, crown, turn + TAU * i / n + rnd.uniform(-0.22, 0.22), ln * rnd.uniform(0.92, 1.08), rise * rnd.uniform(0.85, 1.15), drop * rnd.uniform(0.9, 1.1), 0.135, 24, 0.0062, rnd.random(), 0.42, 0.0042, 0.13, rnd.uniform(-0.25, 0.25), low=0.42)
    nuts = Mesh(); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1); s = bpy.context.object; sv = [v.co.copy() for v in s.data.vertices]; sf = [tuple(p.vertices) for p in s.data.polygons]; bpy.data.objects.remove(s)
    for i in range(6):
        a = i * 2.4 + rnd.uniform(-0.3, 0.3); c = crown + V3(math.cos(a) * 0.032, math.sin(a) * 0.032, -0.030 - 0.012 * (i % 3)); r = 0.0165 * rnd.uniform(0.88, 1.1); k = len(nuts.v)
        for v in sv: nuts.vert(c + V3(v.x * r, v.y * r, v.z * r * 1.18), v, 0.72 + 0.28 * v.z, i / 6)
        nuts.f += [tuple(j + k for j in f) for f in sf]
    return [stem.object(f"palm{kind}_stem", (0.24, 0.17, 0.11)), leaves.object(f"palm{kind}_leaves", (0.06, 0.15, 0.04)), nuts.object(f"palm{kind}_nuts", (0.20, 0.12, 0.05))]


def fern():
    global rnd
    rnd = random.Random(3); m = Mesh()
    for i in range(9): frond(m, V3(0, 0, 0.02), i * 2.39996, rnd.uniform(0.78, 1.0) * (0.72 if i > 5 else 1), 1.15 if i > 5 else 0.85, 1.0 if i > 5 else 0.85, 0.25, 9, 0.030, rnd.random(), 0.16, 0.008, 0.16, rnd.uniform(-0.2, 0.2), True, 0.40)
    return [m.object("fern", (0.06, 0.16, 0.05))]


def ground():
    global rnd
    rnd = random.Random(8); g, stems, heads, litter = Mesh(), Mesh(), Mesh(), Mesh()
    for i in range(18):                                                               # blades: a base, a bend, a tip
        a = i * 2.39996; r = 0.13 * math.sqrt(i / 18); b = V3(math.cos(a) * r, math.sin(a) * r, 0); d = V3(math.cos(a + rnd.uniform(-0.7, 0.7)), math.sin(a + rnd.uniform(-0.7, 0.7)), 0); q = V3(-d.y, d.x, 0); h = rnd.uniform(0.55, 1.0); w = 0.020; bend = rnd.uniform(0.10, 0.34); t = rnd.random(); n = UP + d * 0.35
        m = b + d * bend * 0.32 + UP * h * 0.60; k = [g.vert(b - q * w, n, 0.42, t), g.vert(b + q * w, n, 0.42, t), g.vert(m + q * w * 0.8, n, 0.85, t), g.vert(m - q * w * 0.8, n, 0.85, t), g.vert(b + d * bend + UP * h, n, 1.0, t)]
        g.f += [(k[0], k[1], k[2], k[3]), (k[3], k[2], k[4])]
    for i in range(6):
        a = i * 2.39996 + 0.4; r = 0.05 + 0.22 * math.sqrt(i / 6); b = V3(math.cos(a) * r, math.sin(a) * r, 0); h = rnd.uniform(0.6, 1.0); top = b + V3(math.cos(a) * 0.08, math.sin(a) * 0.08, h); q = V3(-math.sin(a), math.cos(a), 0) * 0.010; N = V3(math.cos(a) * 0.5, math.sin(a) * 0.5, 1).normalized()
        stems.f.append(tuple(stems.vert(p, UP, c, 0.4) for p, c in ((b - q, 0.5), (b + q, 0.5), (top + q * 0.7, 0.9), (top - q * 0.7, 0.9))))
        for e in (-1, 1): p = b + UP * h * 0.12; d = q.normalized() * e; stems.f.append(tuple(stems.vert(z, UP, c, 0.7) for z, c in ((p, 0.5), (p + d * 0.10 + UP * 0.16 + V3(0.02, 0.02, 0), 0.9), (p + d * 0.17 + UP * 0.22, 1.0))))
        u = N.cross(V3(1, 0, 0)).normalized(); v = N.cross(u); c = heads.vert(top + N * 0.012, N, 0.62, 1.0)
        ring = [heads.vert(top + (u * math.cos(TAU * j / 16) + v * math.sin(TAU * j / 16)) * (0.080 if j % 2 == 0 else 0.044) + N * (0.022 if j % 2 == 0 else 0.0), N, 1.0 if j % 2 == 0 else 0.8, 0.0) for j in range(16)]
        heads.f += [(c, ring[j], ring[(j + 1) % 16]) for j in range(16)]
    for i in range(11):
        a = rnd.random() * TAU; r = 0.75 * math.sqrt(rnd.random()); c = V3(math.cos(a) * r, math.sin(a) * r, 0.012 + 0.012 * rnd.random()); t = rnd.random() * TAU; d = V3(math.cos(t), math.sin(t), rnd.uniform(-0.1, 0.25)).normalized(); q = d.cross(UP).normalized(); s = rnd.uniform(0.055, 0.095); tone = rnd.random(); curl = UP * s * rnd.uniform(0.1, 0.5)
        k = [litter.vert(c - d * s, UP, 0.8, tone), litter.vert(c + q * s * 0.62 + curl, UP + q * 0.4, 1.0, tone), litter.vert(c + d * s * 1.15 + curl * 0.6, UP, 0.95, tone), litter.vert(c - q * s * 0.62 + curl, UP - q * 0.4, 0.9, tone)]
        litter.f += [(k[0], k[1], k[2]), (k[0], k[2], k[3])]
    return [g.object("grass", (0.10, 0.2, 0.05)), stems.object("flower_stems", (0.08, 0.18, 0.05)), heads.object("flower_heads", (0.8, 0.8, 0.75)), litter.object("litter", (0.4, 0.2, 0.05))]


try:
    bpy.ops.wm.read_factory_settings(use_empty=True); obs = palm(0) + palm(1) + fern() + ground()
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=OUT, use_selection=True, export_normals=True, export_texcoords=False, export_materials="NONE", export_vertex_color="ACTIVE")
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "plants.blend"), compress=True)
    LOG.write("done\n")
except Exception: LOG.write(traceback.format_exc())
LOG.close()
