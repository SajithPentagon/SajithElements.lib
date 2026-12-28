"""Models the trees of the world in Blender and exports them to assets/models/trees.glb (and blender/trees.blend to look at).

    blender -b --factory-startup --python blender/trees.py -- [preview.png]
    node scripts/compress-models.mjs trees

Every tree is one unit high, stands on the origin and comes twice: ..._0 for close by, ..._1 for the far woods.
  spruce0-2     tiers of drooping boughs round a straight stem
  broadleaf0-2  a forked stem under a crown of leafy clumps, melted into one skin (0 oak, 1 maple, 2 birch)
  bush          the same clumps, sitting on the ground
Vertex colour, red: soft shade (rays against the full-detail shape); green: one random tone per bough or clump.
"""
import bpy, math, os, random, sys, traceback
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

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


# ------------------------------------------------------------------ shade
def fib(n):
    return [Vector((math.sqrt(1 - z * z) * math.cos(i * 2.39996), math.sqrt(1 - z * z) * math.sin(i * 2.39996), z)) for i in range(n) for z in [1 - (i + 0.5) / n]]


HEMI = fib(48)


def bake(ob, solid, tone, reach=0.3, low=0.42, normals=None):
    """Shade and tone per vertex. solid: the shapes that stand in the light; normals: take them from this smoother mesh."""
    me = ob.data
    for p in me.polygons: p.use_smooth = True
    bvh = BVHTree.FromPolygons(*solid)
    if normals:
        src, tree = normals
        ns = []
        for v in me.vertices:
            loc, n, i, _ = tree.find_nearest(v.co)
            vs = src.polygons[i].vertices; w = [1 / ((src.vertices[k].co - loc).length + 1e-5) for k in vs]
            ns.append(sum((src.vertices[k].normal * q for k, q in zip(vs, w)), Vector()).normalized())
    else:
        ns = [v.normal.copy() for v in me.vertices]
    col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    for v, n in zip(me.vertices, ns):
        q = Vector((0, 0, 1)).rotation_difference(n); open_ = total = 0.0
        for d in HEMI:
            r = q @ d; w = 0.35 + 0.65 * max(0.0, r.z * 0.5 + 0.5)            # the sky counts for more than the ground
            hit = bvh.ray_cast(v.co + n * 0.006, r, reach); total += w
            open_ += w if hit[0] is None else w * 0.55 * (hit[3] / reach)
        s = low + (1 - low) * min(1.0, (open_ / total) * 1.12)
        col.data[v.index].color = (s, tone(v.co), 0, 1)
    me.color_attributes.active_color = col
    if normals: me.normals_split_custom_set_from_vertices([tuple(n) for n in ns])


def polys(*obs):
    V, F = [], []
    for ob in obs:
        k = len(V); V += [v.co.copy() for v in ob.data.vertices]; F += [[i + k for i in p.vertices] for p in ob.data.polygons]
    return V, F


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


# ------------------------------------------------------------------ spruce
def spruce(kind, lod):
    rnd = random.Random(31 + kind * 17)
    tiers = [10, 9, 11][kind]; width = [0.205, 0.235, 0.185][kind]; foot = [0.13, 0.10, 0.15][kind]
    plan = []
    for i in range(tiers):
        t = i / (tiers - 1)
        R = width * (1 - t) ** 0.82 * rnd.uniform(0.93, 1.07) + 0.020
        n = max(5, round(9 - 4 * t))
        plan.append(dict(t=t, z=foot + (0.925 - foot) * t ** 0.94, R=R, n=n, turn=rnd.random() * TAU, tone=rnd.random(),
                         len=[rnd.uniform(0.82, 1.14) for _ in range(n)], sag=[rnd.uniform(0.8, 1.25) for _ in range(n)], lean=(rnd.uniform(-1, 1) * 0.006, rnd.uniform(-1, 1) * 0.006)))
    if lod: plan = [p for i, p in enumerate(plan) if i % 2 == 0 or i == tiers - 1]
    V, F, per = [], [], 2 if lod else 3
    for k, p in enumerate(plan):
        seg, base = p["n"] * per, len(V)
        above = plan[k + 1]["z"] if k + 1 < len(plan) else 1.0
        top = min(1.0, above + (above - p["z"]) * 0.45) if k + 1 < len(plan) else 1.0
        R = p["R"] * (1.06 if lod else 1)
        # from the stem out along the boughs, round their tips and back underneath: [share of the length, share of the drop, spread]
        rows = [(0.06, 0, 0), (1.0, 1.0, 1), (0.30, 0.72, 0)] if lod else [(0.07, 0, 0), (0.56, 0.47, 0.55), (1.0, 1.0, 1), (0.42, 0.76, 0.25)]
        for f, d, w in rows:
            for s in range(seg):
                b, u = divmod(s, per); c = 0.5 + 0.5 * math.cos(TAU * u / per)      # 1 on the bough, less between two of them
                L = p["len"][b] * c + (1 - c) * 0.5 * (p["len"][b] + p["len"][(b + 1) % p["n"]])
                S = p["sag"][b]
                r = R * f * L * (1 - w * 0.30 * (1 - c))
                z = top + (p["z"] - R * 0.34 * S - top) * d + w * R * 0.24 * (1 - c)      # tips hang, the skin between them stays higher
                if f == 1.0: z += R * 0.05 * c                                        # and turn up a little at the very end
                a = p["turn"] + TAU * s / seg
                V.append(Vector((math.cos(a) * r + p["lean"][0] * f, math.sin(a) * r + p["lean"][1] * f, z)))
        for j in range(len(rows) - 1):
            for s in range(seg):
                a, b = base + j * seg + s, base + j * seg + (s + 1) % seg
                F.append((a, a + seg, b + seg, b))
        V.append(Vector((0, 0, top + (0.012 if k + 1 < len(plan) else 0)))); c0 = len(V) - 1
        for s in range(seg): F.append((base + s, base + (s + 1) % seg, c0))
    ob = mesh_object(f"spruce{kind}_{lod}", V, F)
    TV, TF = [], []
    tube(limb(Vector((0, 0, -0.01)), Vector((0, 0, 0.42)), 0.0235, 0.012, 0.004, 2 if lod else 5, rnd, True), 5 if lod else 9, TV, TF)
    stem = mesh_object(f"spruce{kind}_{lod}_stem", TV, TF)
    zs = [p["z"] for p in plan]; tones = [p["tone"] for p in plan]
    tone = lambda co: tones[min(range(len(zs)), key=lambda i: abs(zs[i] - co.z))]
    solid = polys(ob, stem)
    bake(ob, solid, tone, 0.16, 0.36); bake(stem, solid, lambda c: 0.5, 0.2, 0.4)
    return ob, stem


# ------------------------------------------------------------------ crowns
def crown(name, clumps, seed, targets, voxel, rough):
    """Melt [(centre, radius xyz)] into one skin with leafy unevenness; returns the full shape and one mesh per target count."""
    V, F = [], []
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1); s = bpy.context.object; sv = [v.co.copy() for v in s.data.vertices]; sf = [tuple(p.vertices) for p in s.data.polygons]
    bpy.data.objects.remove(s)
    for c, r in clumps:
        k = len(V); V += [Vector((c.x + v.x * r.x, c.y + v.y * r.y, c.z + v.z * r.z)) for v in sv]; F += [tuple(i + k for i in f) for f in sf]
    full = mesh_object(name + "_full", V, F)
    m = full.modifiers.new("melt", "REMESH"); m.mode = "VOXEL"; m.voxel_size = voxel; m.use_smooth_shade = True
    apply_all(full)
    m = full.modifiers.new("soft", "SMOOTH"); m.factor = 0.5; m.iterations = 9
    apply_all(full)
    me = full.data; me.update(); off = Vector((seed * 7.1, seed * 3.3, 0))
    move = [v.normal * (noise.noise(v.co * 15 + off) * rough + noise.noise(v.co * 34 + off) * rough * 0.4) for v in me.vertices]      # tufts of leaves
    for v, d in zip(me.vertices, move): v.co += d
    m = full.modifiers.new("soft", "SMOOTH"); m.factor = 0.5; m.iterations = 2
    apply_all(full); full.data.update()
    tree = BVHTree.FromPolygons(*polys(full))
    tone = lambda co: (min(range(len(clumps)), key=lambda i: (clumps[i][0] - co).length - clumps[i][1].x) * 0.381966) % 1.0
    low = []
    for i, want in enumerate(targets):
        ob = full.copy(); ob.data = full.data.copy(); ob.name = f"{name}_{i}"; bpy.context.scene.collection.objects.link(ob)
        m = ob.modifiers.new("less", "DECIMATE"); m.ratio = want / tris(full); m.use_collapse_triangulate = True
        apply_all(ob); low.append(ob)
    return full, tree, tone, low


def broadleaf(kind):
    rnd = random.Random(5 + kind * 29)
    # crown: middle, half sizes, how many clumps and how big; stem: height of the fork, thickness
    mid, half, count, size, fork, thick = [
        (0.655, (0.31, 0.31, 0.275), 44, (0.062, 0.105), 0.30, 0.034),
        (0.610, (0.235, 0.235, 0.345), 42, (0.055, 0.092), 0.24, 0.029),
        (0.640, (0.18, 0.18, 0.315), 34, (0.045, 0.074), 0.34, 0.019)][kind]
    clumps = []
    for i in range(count):
        z = 1 - 2 * (i + 0.5) / count; a = i * 2.39996 + rnd.uniform(-0.3, 0.3); q = math.sqrt(1 - z * z); k = rnd.uniform(0.66, 0.90)
        if z < -0.35: k *= 0.86                                                       # flatter underneath
        egg = 1 - 0.22 * z if kind == 1 else 1 - 0.30 * max(0, z) if kind == 2 else 1
        r = rnd.uniform(*size) * (1 - 0.18 * max(0, z))
        clumps.append((Vector((math.cos(a) * q * half[0] * k * egg, math.sin(a) * q * half[1] * k * egg, mid + z * half[2] * k)), Vector((r * 1.12, r * 1.12, r * 0.70))))
    for z in ([-0.1, 0.35] if kind == 0 else [-0.45, 0.0, 0.45]): clumps.append((Vector((0, 0, mid + z * half[2])), Vector((half[0] * 0.70, half[1] * 0.70, half[2] * 0.48))))
    full, tree, tone, low = crown(f"broadleaf{kind}", clumps, kind + 1, [1250, 280], 0.0105, 0.021)
    top = max(v.co.z for v in full.data.vertices)
    stems = []
    ends = sorted((c for c, r in clumps[:count] if c.z < mid + half[2] * 0.35), key=lambda c: c.z)[::max(1, count // 9)][:5]
    for lod in (0, 1):
        r2 = random.Random(90 + kind); TV, TF = [], []; f = Vector((r2.uniform(-1, 1) * 0.012, r2.uniform(-1, 1) * 0.012, fork)); sides = 5 if lod else 9
        tube(limb(Vector((0, 0, -0.01)), f, thick, thick * 0.72, 0.008, 2 if lod else 5, r2, True), sides, TV, TF)
        tube(limb(f - Vector((0, 0, 0.01)), Vector((0, 0, mid + 0.05)), thick * 0.72, thick * 0.3, 0.01, 1 if lod else 3, r2), sides, TV, TF)
        if not lod:
            for c in ends: tube(limb(f + Vector((0, 0, r2.uniform(-0.05, 0.06))), c, thick * 0.46, thick * 0.18, 0.016, 3, r2), 6, TV, TF)
        stems.append(mesh_object(f"broadleaf{kind}_{lod}_stem", TV, TF))
    solid = polys(full, stems[0])
    for ob in low: bake(ob, solid, tone, 0.22, 0.34, (full.data, tree))
    for ob in stems: bake(ob, solid, lambda c: 0.5, 0.25, 0.42)
    for ob in low + stems:                                                            # exactly one unit high
        for v in ob.data.vertices: v.co /= top
    bpy.data.objects.remove(full)
    return low + stems


def bush():
    rnd = random.Random(77); clumps = [(Vector((0, 0, 0.34)), Vector((0.34, 0.34, 0.33)))]
    for i in range(15):
        z = 0.95 - 1.0 * (i + 0.5) / 15; a = i * 2.39996; q = math.sqrt(max(0, 1 - z * z)); r = rnd.uniform(0.13, 0.20)
        clumps.append((Vector((math.cos(a) * q * 0.42, math.sin(a) * q * 0.42, 0.24 + z * 0.42)), Vector((r, r, r * 0.88))))
    full, tree, tone, low = crown("bush", clumps, 9, [460], 0.02, 0.03)
    bake(low[0], polys(full), tone, 0.4, 0.36, (full.data, tree))
    bpy.data.objects.remove(full)
    return low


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
    obs = [o for k in range(3) for lod in (0, 1) for o in spruce(k, lod)] + [o for k in range(3) for o in broadleaf(k)] + bush()
    for o in obs:
        o.data.materials.clear(); o.data.materials.append(birch if o.name.startswith("broadleaf2") and "stem" in o.name else bark if "stem" in o.name else leaf)
        zs = [v.co.z for v in o.data.vertices]; log(o.name, tris(o), "tris, height", round(min(zs), 3), round(max(zs), 3))
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs: o.select_set(True)
    kw = dict(filepath=OUT, use_selection=True, export_normals=True, export_texcoords=False, export_materials="NONE")
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    if "export_vertex_color" in props: kw["export_vertex_color"] = "ACTIVE"
    bpy.ops.export_scene.gltf(**kw)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "trees.blend"), compress=True)
    if ARGS: preview(ARGS[0], obs)
    log("done")
except Exception:
    log(traceback.format_exc())
