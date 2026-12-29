"""Models the trees of the world in Blender and exports them to assets/models/trees.glb (and blender/trees.blend to look at).

    blender -b --factory-startup --python blender/trees.py -- [preview.png]
    node scripts/compress-models.mjs trees

Every tree is one unit high, stands on the origin and comes twice: ..._0 for close by, ..._1 for the far woods.
  spruce0-2     whorls of branches round a straight stem, hanging below and reaching up at the top, round a closed dark inside
  broadleaf0-2  a stem that forks into limbs, each with a mass of leaves of its own (2 is the birch, narrow and hanging)
  bush          masses of leaves from the ground up
Vertex colour, red: soft shade (dark inside the crown and at the root of every spray); green: one random tone per spray.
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


# ------------------------------------------------------------------ crowns: sprays on real branches
class Crown:
    """Flat pieces on which the page lays the picture of a bough (blender/leaves.py): four or six corners each, there are millions of them."""
    def __init__(s, rnd): s.V, s.F, s.N, s.C, s.U, s.rnd = [], [], [], [], [], rnd
    def spray(s, p, d, up, long, wide, normal, shade, sag=0.0, steps=1):
        """From p along d, its face towards up; sag: how far the tip hangs below the straight line; shade: (at the root, at the tip)."""
        d = d.normalized(); side = d.cross(up)
        if side.length < 1e-6: side = d.cross(Vector((1, 0.3, 0)))
        side.normalize(); up = side.cross(d).normalized(); tone = s.rnd.random(); ids = []
        for i in range(steps + 1):
            u = i / steps; q = p + d * long * u - Vector((0, 0, 1)) * sag * long * u * u; f = shade[0] + (shade[1] - shade[0]) * u
            for w in (-1, 1):
                s.V.append(q + side * w * wide - up * abs(w) * wide * 0.10); s.N.append((normal + side * w * 0.22 + d * 0.15 * u).normalized())
                s.C.append((max(0.24, min(1.0, f)), tone)); s.U.append((0.5 + 0.48 * w, 0.115 + 0.8475 * u)); ids.append(len(s.V) - 1)
        for i in range(steps):
            a, b, c, e = ids[i * 2], ids[i * 2 + 1], ids[i * 2 + 3], ids[i * 2 + 2]
            for t in ((a, b, c), (a, c, e)):
                g = (s.V[t[1]] - s.V[t[0]]).cross(s.V[t[2]] - s.V[t[0]]); s.F.append(t if g.dot(normal) >= 0 else t[::-1])
    def core(s, rings, sides, wob, shade, mid=None):
        """The closed, dark inside of a crown, so no sky shows through it: rings of (centre, radius) from the foot up. v = 0 tells the page it is no spray."""
        base = len(s.V); a0 = s.rnd.uniform(0, TAU); mid = mid or (rings[0][0] + rings[-1][0]) / 2
        def put(p, n, sh): s.V.append(p); s.N.append(n.normalized()); s.C.append((sh, 0.5)); s.U.append((0.5, 0.0))
        for i, (p, r) in enumerate(rings):
            for k in range(sides):
                a = a0 + TAU * (k + 0.5 * (i % 2)) / sides; h = Vector((math.cos(a), math.sin(a), 0)); put(p + h * r * (1 + s.rnd.uniform(-wob, wob)), h + UP * 0.45, shade(i / (len(rings) - 1)))
        for i in range(len(rings) - 1):
            for k in range(sides):
                q, w = base + i * sides, (k + 1) % sides
                if i % 2: s.F += [(q + k, q + w, q + sides + w), (q + k, q + sides + w, q + sides + k)]
                else: s.F += [(q + k, q + w, q + sides + k), (q + w, q + sides + w, q + sides + k)]
        lo, hi = len(s.V), len(s.V) + 1; put(rings[0][0], -UP, shade(0)); put(rings[-1][0] + UP * rings[-1][1] * 0.5, UP, shade(1)); top = base + (len(rings) - 1) * sides
        for k in range(sides): w = (k + 1) % sides; s.F += [(base + w, base + k, lo), (top + k, top + w, hi)]
    def build(s, name):
        ob = mesh_object(name, s.V, s.F); me = ob.data
        for p in me.polygons: p.use_smooth = True
        col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        for i, (sh, to) in enumerate(s.C): col.data[i].color = (sh, to, 0, 1)
        uvs = me.uv_layers.new(name="UVMap")
        for l in me.loops: uvs.data[l.index].uv = s.U[l.vertex_index]
        me.color_attributes.active_color = col; me.normals_split_custom_set_from_vertices([tuple(n) for n in s.N])
        return ob


class Wood:
    """Trunk and limbs; u runs round the limb, v along it (1 = a sixteenth of the tree)."""
    def __init__(s): s.V, s.F, s.C, s.U = [], [], [], []
    def limb(s, path, sides, shade, turns=2):
        base, run = len(s.V), 0.0
        for i, (p, r) in enumerate(path):
            a, b = path[max(0, i - 1)][0], path[min(len(path) - 1, i + 1)][0]; q = Vector((0, 0, 1)).rotation_difference((b - a).normalized())
            if i: run += (p - path[i - 1][0]).length
            for k in range(sides + 1):
                s.V.append(p + q @ Vector((math.cos(TAU * k / sides) * r, math.sin(TAU * k / sides) * r, 0))); s.U.append((turns * k / sides, run * 16)); s.C.append(shade(p))
        n = sides + 1
        for i in range(len(path) - 1):
            for k in range(sides): a = base + i * n + k; s.F.append((a, a + 1, a + 1 + n, a + n))
    def build(s, name):
        ob = mesh_object(name, s.V, s.F); me = ob.data
        for p in me.polygons: p.use_smooth = True
        col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        for i, c in enumerate(s.C): col.data[i].color = (c, 0.5, 0, 1)
        uvs = me.uv_layers.new(name="UVMap")
        for l in me.loops: uvs.data[l.index].uv = s.U[l.vertex_index]
        me.color_attributes.active_color = col; return ob


UP = Vector((0, 0, 1))
def conifer(kind, seed, radius, foot, taper, droop, thick):
    """A spruce: whorls of branches round a straight stem, the low ones hanging, the high ones reaching up; each branch carries its flat sprays."""
    out = []
    for lod, (whorls, per) in enumerate(((36, 7), (17, 7))):
        if lod: radius *= 1.12                                                                              # far off the thin tips are lost: a little wider keeps the woods as full
        rnd = random.Random(seed); c, w = Crown(rnd), Wood(); lean = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * 0.006
        at = lambda t: lean * math.sin(t * 5.0) + UP * t
        dark = lambda p: 0.9 - 0.30 * min(1.0, max(0.0, p.z - foot * 0.6) / 0.12)
        w.limb([(at(t), max(0.0012, thick * (1 - t) ** 1.35) * (1 + 0.8 * max(0.0, 1 - t / 0.06) ** 2)) for t in ((0, 0.02, 0.06, 0.2, 0.45, 0.7, 0.97) if not lod else (0, 0.06, 0.5, 0.97))], 5 if lod else 9, dark)
        thin = [rnd.uniform(0.80, 1.14) for _ in range(9)]                                                  # one side of a tree is always a little poorer
        n = 6 if lod else 11                                                                                # needles right up to the stem: a slim, uneven cone well inside the branches
        c.core([(at(foot + 0.012 + (0.86 - foot) * i / n), radius * (1 - i / n * 0.90) ** taper * (0.40 if i == 0 else 0.60 if i % 2 else 0.50)) for i in range(n + 1)], 6 if lod else 9, 0.14, lambda t: 0.40 + 0.20 * t)
        for i in range(whorls):
            t = (i + 0.25) / whorls; z = foot + (0.965 - foot) * t ** 0.86; off = i * 2.39996
            for k in range(per if t < 0.85 else per - 1):
                a = off + TAU * k / per + rnd.uniform(-0.3, 0.3); reach = radius * (1 - t) ** taper * (0.55 + 0.45 * min(1.0, t / 0.10)) * rnd.uniform(0.72, 1.16) * thin[int((a % TAU) / TAU * 9)] + 0.020
                if not lod and rnd.random() < 0.05: continue                                               # a branch that broke off
                pitch = -droop * (1 - t) ** 0.7 * rnd.uniform(0.7, 1.2) + 0.55 * t ** 2.4; h = Vector((math.cos(a), math.sin(a), 0)); d = h * math.cos(pitch) + UP * math.sin(pitch)
                p = at(z + rnd.uniform(-0.012, 0.012)); n = (h * 0.62 + UP * 0.78).normalized(); face = (UP + h * 0.25 + h.cross(UP) * rnd.uniform(-0.55, 0.55)).normalized(); lit = 0.62 + 0.24 * t
                if not lod and k % 2 == 0 and t < 0.93:                                                     # short twigs close to the stem, so it hardly shows
                    q = (h * 0.9 + h.cross(UP) * rnd.uniform(-0.9, 0.9) - UP * rnd.uniform(0.0, 0.5)).normalized(); c.spray(at(z + 0.012), q, (UP + h * 0.9).normalized(), min(0.085, reach * 0.8), min(0.040, reach * 0.38), n, (0.30, 0.52), 0.15)
                if lod: c.spray(p + d * reach * 0.10, d, face, reach * 1.02, reach * 0.52 + 0.012, n, (0.36, lit + 0.14), 0.10 + 0.20 * (1 - t)); continue
                if reach > 0.10:
                    c.spray(p + d * reach * 0.06, d, face, reach * 0.66, reach * 0.33, n, (0.28, lit * 0.80), 0.08)
                    c.spray(p + d * reach * 0.40 - UP * reach * 0.02, (d + h.cross(UP) * rnd.uniform(-0.25, 0.25)).normalized(), face, reach * 0.66, reach * 0.34, n, (lit * 0.74, lit + 0.18), 0.24 + 0.22 * (1 - t), 2)
                else: c.spray(p, d, face, reach * 1.05, reach * 0.46 + 0.006, n, (0.42, lit + 0.16), 0.16)
        for k in range(2): c.spray(at(0.90), UP, Vector((math.cos(k * 1.57), math.sin(k * 1.57), 0)), 0.11, 0.030, (UP + Vector((math.cos(k * 1.57), math.sin(k * 1.57), 0)) * 0.6).normalized(), (0.7, 1.0))
        out += [c.build(f"{kind}_{lod}"), w.build(f"{kind}_{lod}_stem")]
    return out


def broadleaf(kind, seed, radius, foot, masses, thick, hang, fork):
    """A broadleaf tree: the stem forks into limbs, every limb carries a mass of leaves of its own, with sky and shadow between them."""
    rnd = random.Random(seed); mid = Vector((0, 0, (foot + 1) / 2)); half = Vector((radius, radius, (1 - foot) / 2)); L = []
    for i in range(masses):                                                                                     # spread over the crown, larger below, none in another's place
        u = 1 - 2 * (i + 0.5) / masses; a = i * 2.39996 + rnd.uniform(-0.35, 0.35); q = math.sqrt(1 - u * u); k = rnd.uniform(0.56, 0.72)
        size = radius * rnd.uniform(0.40, 0.56) * (1.05 - 0.22 * u); p = mid + Vector((math.cos(a) * q * half.x * k, math.sin(a) * q * half.y * k, u * half.z * 0.70)); p.z = min(p.z, 1 - size * 0.72); L.append((p, size))
    L.append((mid + Vector((0, 0, half.z * 0.10)), radius * 0.50)); out = []
    twigs = []
    for p, size in L: twigs.append([p + Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0.25, 0.8))).normalized() * size * 0.72 for _ in range(4)])
    crook = [Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * 0.05 for _ in L]
    for lod, per in enumerate((46, 23)):
        rr = random.Random(seed + 5); c, w = Crown(rr), Wood(); sway = Vector((rr.uniform(-1, 1), rr.uniform(-1, 1), 0)) * 0.022
        trunk = lambda t: sway * math.sin(t * 4) + UP * t; top = fork + 0.30
        shade = lambda p: 0.95 - 0.40 * min(1.0, max(0.0, p.z - foot * 0.8) / 0.18)
        w.limb([(trunk(t * top), thick * (1 - 0.62 * t) * (1 + 0.9 * max(0.0, 1 - t * top / 0.055) ** 2)) for t in ((0, 0.04, 0.10, 0.3, 0.55, 0.8, 1) if not lod else (0, 0.12, 0.6, 1))], 5 if lod else 10, shade)
        for i, (p, size) in enumerate(L):
            z = fork + (top - fork) * min(1.0, max(0.0, (p.z - foot) / (1 - foot)) * 0.9 + 0.05); a = trunk(z); r0 = thick * 0.42 * (1 - 0.4 * z)
            path = [(a.lerp(p, t) + crook[i] * math.sin(math.pi * t) + UP * 0.035 * math.sin(math.pi * t), r0 * (1 - 0.72 * t)) for t in ((0, 0.3, 0.65, 1) if not lod else (0, 0.5, 1))]
            w.limb(path, 3 if lod else 5, shade, 1)
            if not lod:
                for q in twigs[i]: b = path[2][0].lerp(p, 0.4); w.limb([(b, r0 * 0.30), (b.lerp(q, 0.55) + crook[i] * 0.3, r0 * 0.18), (q, r0 * 0.05)], 3, shade, 1)
            c.core([(p + UP * size * 0.80 * z, size * g) for z, g in (((-0.46, 0.28), (-0.05, 0.52), (0.36, 0.32)) if lod else ((-0.48, 0.24), (-0.22, 0.48), (0.10, 0.52), (0.40, 0.28)))], 5 if lod else 7, 0.18, lambda t: 0.58 + 0.22 * t)
            for k in range(per):
                v = 1 - 2 * (k + 0.5) / per; b = k * 2.39996 + i + rr.uniform(-0.4, 0.4); g = math.sqrt(1 - v * v); n = Vector((math.cos(b) * g, math.sin(b) * g, v)); s = p + Vector((n.x, n.y, n.z * 0.80)) * size * rr.uniform(0.55, 1.0)
                far = min(1.15, Vector(((s.x - mid.x) / half.x, (s.y - mid.y) / half.y, (s.z - mid.z) / half.z)).length); out_ = Vector((s.x, s.y, (s.z - mid.z) * 0.7 + 0.04)).normalized()
                d = (n * 0.60 + Vector((-n.y, n.x, 0)) * rr.uniform(-0.9, 0.9) - UP * (hang + 0.22) * rr.uniform(0.5, 1.3) + UP * 0.12 * max(0.0, v)).normalized(); face = (n * 0.8 + UP * 0.35 + Vector((rr.uniform(-1, 1), rr.uniform(-1, 1), rr.uniform(-1, 1))) * 0.42).normalized()
                long = (0.104 if not lod else 0.150) * (radius / 0.30) ** 0.6 * rr.uniform(0.72, 1.28); lit = 0.16 + 0.42 * far + 0.18 * (n.z * 0.5 + 0.5) + 0.22 * (s.z - foot) / (1 - foot)
                c.spray(s - d * long * 0.5, d, face, long, long * 0.46, (n * 0.45 + out_ * 0.45 + UP * 0.28).normalized(), (lit * 0.82, lit * 1.10), 0.30 + hang * 0.25, 1 if lod else 2)
        out += [c.build(f"{kind}_{lod}"), w.build(f"{kind}_{lod}_stem")]
    return out


#                 radius foot taper droop stem
CONIFERS = {"spruce0": (0.270, 0.075, 0.80, 0.46, 0.0150), "spruce1": (0.305, 0.055, 0.74, 0.38, 0.0165), "spruce2": (0.235, 0.100, 0.84, 0.58, 0.0140)}
#                 radius foot masses stem hang fork
LEAFY = {"broadleaf0": (0.370, 0.200, 15, 0.0215, 0.30, 0.20), "broadleaf1": (0.310, 0.170, 14, 0.0195, 0.36, 0.22), "broadleaf2": (0.225, 0.215, 13, 0.0125, 0.78, 0.36)}


def bush():
    rnd = random.Random(77); c = Crown(rnd)
    for i in range(7):
        a = i * 2.39996; k = 0 if i == 0 else 0.30; p = Vector((math.cos(a) * k, math.sin(a) * k, 0.40 - 0.13 * (i > 0) + rnd.uniform(-0.06, 0.06))); size = rnd.uniform(0.26, 0.36)
        for j in range(23):
            v = 1 - 1.5 * (j + 0.5) / 23; b = j * 2.39996 + i; g = math.sqrt(1 - v * v); n = Vector((math.cos(b) * g, math.sin(b) * g, v)); s = p + n * size * rnd.uniform(0.6, 1.0); d = (n * 0.7 + UP * rnd.uniform(-0.1, 0.8) + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * 0.6).normalized(); l = rnd.uniform(0.22, 0.34); lit = 0.30 + 0.55 * min(1.0, max(0.0, s.z) / 0.62) + 0.14 * Vector((s.x, s.y, 0)).length
            c.spray(s - d * l * 0.5, d, (n + UP * 0.3 + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * 0.4).normalized(), l, l * 0.46, (n * 0.6 + UP * 0.5).normalized(), (lit * 0.8, lit * 1.1), 0.34, 2)
    return [c.build("bush_0")]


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
    obs = [o for i, (k, v) in enumerate(CONIFERS.items()) for o in conifer(k, 11 + i * 13, *v)] + [o for i, (k, v) in enumerate(LEAFY.items()) for o in broadleaf(k, 41 + i * 13, *v)] + bush()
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
