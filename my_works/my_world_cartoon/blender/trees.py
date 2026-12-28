"""Models the trees of the world in Blender and exports them to assets/models/trees.glb (and blender/trees.blend to look at).

    blender -b --factory-startup --python blender/trees.py -- [preview.png]
    node scripts/compress-models.mjs trees

Every tree is one unit high, stands on the origin and comes twice: ..._0 for close by, ..._1 for the far woods.
  spruce0-2     dark, pointed crowns of drooping sprays on a short bare trunk
  broadleaf0-2  the same, broader and fuller, lighter in colour (2 is the pale-barked one)
  bush          the same sprays over a low dome
Vertex colour, red: soft shade (dark between the boughs and at the root of every spray); green: one random tone per spray.
"""
import bpy, math, os, random, sys, traceback
from mathutils import Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "assets", "models", "trees.glb")
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
LOG = open(os.path.join(HERE, "trees.log"), "w")
TAU = math.tau


def log(*a):
    LOG.write(" ".join(map(str, a)) + "\n"); LOG.flush()


def mesh_object(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate(); me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def apply_all(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear(); old = ob.data; ob.data = me; bpy.data.meshes.remove(old)
    return ob


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


# ------------------------------------------------------------------ stems
def tube(path, sides, V, F):
    """A round limb along [(point, radius)]; its end is closed to a point."""
    base = len(V)
    for i, (p, r) in enumerate(path):
        a, b = path[max(0, i - 1)][0], path[min(len(path) - 1, i + 1)][0]
        q = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
        for s in range(sides): V.append(p + q @ Vector((math.cos(TAU * s / sides) * r, math.sin(TAU * s / sides) * r, 0)))
    for i in range(len(path) - 1):
        for s in range(sides):
            a, b = base + i * sides + s, base + i * sides + (s + 1) % sides
            F.append((a, b, b + sides, a + sides))
    V.append(path[-1][0]); k = len(V) - 1; e = base + (len(path) - 1) * sides
    for s in range(sides): F.append((e + s, e + (s + 1) % sides, k))


def limb(a, b, r0, r1, bend, steps, rnd, flare=False):
    side = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * bend
    return [(a.lerp(b, t) + side * math.sin(math.pi * t), (r0 + (r1 - r0) * t) * (1 + (0.75 * (1 - t) ** 7 if flare else 0))) for t in [i / steps for i in range(steps + 1)]]


# ------------------------------------------------------------------ crowns of sprays
def crown(name, seed, radius, foot, belly, taper, sprays, size, core, droop=0.55, lobes=0.20, top=1.0, fine=True):
    """A pointed crown: a dark, uneven core under many small three-pointed sprays that hang outwards like shingles.
    radius: at the widest, `belly` of the way up from `foot`; taper: 1 a straight cone above it, less = fuller; core: (sides, rows)."""
    rnd = random.Random(seed); off = Vector((seed * 7.13, seed * 3.31, seed * 1.7)); H = top - foot
    def profile(t):                                                                   # half width at t from the foot (0) to the tip (1)
        if t < belly: q = t / belly; return radius * (0.52 + 0.48 * math.sin(q * math.pi / 2))
        return radius * max(0.0, 1 - (t - belly) / (1 - belly)) ** taper
    def lobe(a, t):                                                                   # boughs: where they reach out, and the dark between them
        d = Vector((math.cos(a) * 1.5, math.sin(a) * 1.5, t * 5.2)); return max(-1.0, min(1.0, noise.noise(d * 1.25 + off) * 1.7 + noise.noise(d * 2.9 + off) * 0.7))
    def at(a, t, k=1.0): r = profile(t) * (1 + lobes * lobe(a, t) * (1 - 0.5 * t)) * k; return Vector((math.cos(a) * r, math.sin(a) * r, foot + H * t))
    def out(a, t):
        u = at(a + 0.12, t) - at(a - 0.12, t); v = at(a, min(0.995, t + 0.03)) - at(a, max(0.0, t - 0.03)); n = u.cross(v)
        if n.length < 1e-9: return Vector((0, 0, 1))
        n.normalize(); smooth = Vector((math.cos(a), math.sin(a), 0.45)).normalized(); return (n * 0.45 + smooth * 0.55).normalized()
    V, F, N, C, U = [], [], [], [], []
    def put(p, n, shade, tone, uv=(0.5, 0.0)): U.append(uv); V.append(p); N.append(n); C.append((max(0.30, min(1.0, shade)), tone)); return len(V) - 1
    sides, rows = core
    for i in range(rows + 1):
        t = 0.02 + 0.93 * i / rows
        for j in range(sides): a = TAU * (j + 0.5 * (i % 2)) / sides; put(at(a, t, 0.80), out(a, t), 0.40 + 0.18 * t, 0.5)
    for i in range(rows):
        for j in range(sides):
            q, w = i * sides, (j + 1) % sides
            if i % 2: F += [(q + j, q + w, q + sides + w), (q + j, q + sides + w, q + sides + j)]
            else: F += [(q + j, q + w, q + sides + j), (q + w, q + sides + w, q + sides + j)]
    lo, hi = put(Vector((0, 0, foot + H * 0.03)), Vector((0, 0, -1)), 0.32, 0.5), put(Vector((0, 0, foot + H * 0.99)), Vector((0, 0, 1)), 0.8, 0.5)
    for j in range(sides): w = (j + 1) % sides; F += [(w, j, lo), (rows * sides + j, rows * sides + w, hi)]
    # evenly spread over the surface: heights by area, turned by the golden angle
    acc = [0.0]
    for i in range(200): acc.append(acc[-1] + profile((i + 0.5) / 200) + radius * 0.07)
    for i in range(sprays):
        want = (i + 0.5) / sprays * acc[-1]; k = next(q for q in range(200) if acc[q + 1] >= want); t = min(0.985, (k + (want - acc[k]) / (acc[k + 1] - acc[k])) / 200); a = i * 2.39996 + rnd.uniform(-0.22, 0.22)
        L = lobe(a, t); n = out(a, t); p = at(a, t, 0.90 + rnd.uniform(-0.05, 0.05)); big = size * rnd.uniform(0.66, 1.34) * (0.62 + 0.38 * min(1.0, profile(t) / radius * 1.35))
        d = Vector((math.cos(a), math.sin(a), 0)); down = droop * rnd.uniform(0.55, 1.35) - 1.5 * max(0.0, t - 0.86) * 7 * droop
        d = (d + Vector((-math.sin(a), math.cos(a), 0)) * rnd.uniform(-0.85, 0.85) - Vector((0, 0, down))).normalized(); side = d.cross(n).normalized(); lift = side.cross(d).normalized()
        if lift.dot(n) < 0: lift = -lift
        base = p - d * big * 0.55; tone = rnd.random(); light = 0.60 + 0.24 * L + 0.20 * t + 0.07 * (tone - 0.5); face = (n * 0.72 + lift * 0.28 + Vector((0, 0, 0.12))).normalized(); W = big * 0.50
        # a flat piece on which the page lays the picture of a bough along its uv (blender/leaves.py). Four corners each: there are millions of them
        ids = []
        for u, w, z, f in ((0.02, -0.96, -0.09, 0.70), (0.02, 0.96, -0.09, 0.70), (1.15, 0.96, -0.09, 1.12), (1.15, -0.96, -0.09, 1.12)):
            ids.append(put(base + d * big * u + side * W * w + lift * big * z, (face + side * w * 0.16).normalized(), light * f, tone, (0.5 + 0.5 * w, 0.1 + 0.75 * u)))
        for tri in ((ids[0], ids[1], ids[2]), (ids[0], ids[2], ids[3])):
            g = (V[tri[1]] - V[tri[0]]).cross(V[tri[2]] - V[tri[0]]); F.append(tri if g.dot(n) >= 0 else tri[::-1])
    ob = mesh_object(name, V, F); me = ob.data
    for p in me.polygons: p.use_smooth = True
    col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    for i, (sh, to) in enumerate(C): col.data[i].color = (sh, to, 0, 1)
    uvs = me.uv_layers.new(name="UVMap")
    for l in me.loops: uvs.data[l.index].uv = U[l.vertex_index]
    me.color_attributes.active_color = col; me.normals_split_custom_set_from_vertices([tuple(n) for n in N])
    return ob


def stem(name, seed, thick, fork, reach_, lod):
    rnd = random.Random(seed); V, F = [], []; sides = 5 if lod else 9
    tube(limb(Vector((0, 0, -0.01)), Vector((0, 0, reach_)), thick, thick * 0.35, 0.006, 2 if lod else 6, rnd, True), sides, V, F)
    ob = mesh_object(name, V, F); me = ob.data
    for p in me.polygons: p.use_smooth = True
    col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    for v in me.vertices: col.data[v.index].color = ((0.45 if v.co.z > fork else 0.95 - 0.35 * max(0.0, v.co.z / fork) ** 3), 0.5, 0, 1)      # dark where the crown begins
    me.color_attributes.active_color = col
    return ob


#               radius foot  belly taper droop stem
KINDS = {"spruce0": (0.250, 0.115, 0.17, 0.86, 0.62, 0.0200), "spruce1": (0.285, 0.105, 0.20, 0.80, 0.55, 0.0215), "spruce2": (0.215, 0.130, 0.15, 0.92, 0.70, 0.0185),
         "broadleaf0": (0.340, 0.170, 0.26, 0.66, 0.45, 0.0270), "broadleaf1": (0.305, 0.160, 0.24, 0.72, 0.48, 0.0250), "broadleaf2": (0.225, 0.220, 0.30, 0.66, 0.60, 0.0170)}


def tree(kind, i):
    R, foot, belly, taper, droop, thick = KINDS[kind]; k = (R / 0.28) ** 0.5; obs = []
    for lod, (sprays, size, core) in enumerate(((300, 0.149, (8, 5)), (76, 0.225, (6, 3)))):
        obs += [crown(f"{kind}_{lod}", 11 + i * 13, R, foot, belly, taper, sprays, size * k, core, droop, fine=lod == 0), stem(f"{kind}_{lod}_stem", 40 + i, thick, foot + 0.02, 0.55, lod)]
    return obs


def bush(): return [crown("bush_0", 77, 0.50, 0.0, 0.30, 0.50, 96, 0.40, (9, 4), 0.30, 0.22, 0.80)]


def material(name, rgb):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = 0.9
    a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Col"; sep = nt.nodes.new("ShaderNodeSeparateColor"); mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
    nt.links.new(a.outputs[0], sep.inputs[0]); nt.links.new(sep.outputs[0], mix.inputs[0])
    mix.inputs[6].default_value = (*[c * 0.12 for c in rgb], 1); mix.inputs[7].default_value = (*rgb, 1); nt.links.new(mix.outputs[2], b.inputs["Base Color"])
    return m


def preview(path, obs):
    s = bpy.context.scene; x = {}
    for ob in obs:
        base, lod = ob.name.replace("_stem", "").rsplit("_", 1); x.setdefault(base, len(x)); ob.location = (x[base] * 0.72, 1.35 * int(lod), 0)
        if lod == "1": ob.location.x += 0.0
    bpy.ops.mesh.primitive_plane_add(size=60); g = bpy.context.object; m = bpy.data.materials.new("g"); m.use_nodes = True; m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.26, 0.32, 0.17, 1); g.data.materials.append(m)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); s.collection.objects.link(cam); s.camera = cam
    mid = Vector(((len(x) - 1) * 0.36, 0.5, 0.45)); cam.location = mid + Vector((0, -6.2, 1.9)); cam.rotation_euler = (mid - cam.location).to_track_quat("-Z", "Y").to_euler(); cam.data.lens = 46
    l = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); l.data.energy = 3.2; l.data.angle = 0.15; l.rotation_euler = (math.radians(48), 0, math.radians(35)); s.collection.objects.link(l)
    w = bpy.data.worlds.new("w"); w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.72, 0.8, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.8; s.world = w
    s.render.engine = "BLENDER_EEVEE"; s.render.resolution_x, s.render.resolution_y = 1600, 760; s.render.filepath = path; s.view_settings.view_transform = "Standard"
    bpy.ops.render.render(write_still=True)


try:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    leaf, bark, birch = material("leaf", (0.10, 0.20, 0.07)), material("bark", (0.21, 0.13, 0.08)), material("birch", (0.62, 0.58, 0.50))
    obs = [o for i, k in enumerate(KINDS) for o in tree(k, i)] + bush()
    for o in obs:
        o.data.materials.clear(); o.data.materials.append(birch if o.name.startswith("broadleaf2") and "stem" in o.name else bark if "stem" in o.name else leaf)
        zs = [v.co.z for v in o.data.vertices]; log(o.name, tris(o), "tris, height", round(min(zs), 3), round(max(zs), 3))
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs: o.select_set(True)
    kw = dict(filepath=OUT, use_selection=True, export_normals=True, export_texcoords=True, export_materials="NONE")
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    if "export_vertex_color" in props: kw["export_vertex_color"] = "ACTIVE"
    bpy.ops.export_scene.gltf(**kw)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "trees.blend"), compress=True)
    if ARGS: preview(ARGS[0], obs)
    log("done")
except Exception:
    log(traceback.format_exc())
