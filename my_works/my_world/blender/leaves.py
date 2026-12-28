"""Models a leafy bough and a spruce bough and takes the picture of each that the page lays on the sprays of the trees.

    blender -b --factory-startup --python blender/leaves.py
    node scripts/bake-leaves.mjs          -> assets/textures/bough_leaf.webp, bough_needle.webp

A bough grows from the middle of the lower edge upwards. The pictures hold no colour of their own (the page tints them by tree and season):
red: how light this leaf is; green: light and shade; blue: green matter (1) or wood (0); all multiplied by alpha.
"""
import bpy, math, os, random, traceback
from mathutils import Vector
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); LOG = os.path.join(HERE, "leaves.log"); W, H = 0.96, 1.13; V = lambda x, y, z=0.0: Vector((x, y, z))


class Shape:
    def __init__(s): s.v, s.f, s.c = [], [], []
    def add(s, pts, faces, tone, green):
        k = len(s.v); s.v += [tuple(p) for p in pts]; s.f += [tuple(i + k for i in f) for f in faces]; s.c += [(tone, 0.72, green, 1)] * len(pts)
    def build(s, name):
        me = bpy.data.meshes.new(name); me.from_pydata(s.v, [], s.f); col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        for i, c in enumerate(s.c): col.data[i].color = c
        for p in me.polygons: p.use_smooth = True
        m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value = 0.75; b.inputs["Specular IOR Level"].default_value = 0.25
        a = m.node_tree.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Col"; m.node_tree.links.new(a.outputs[0], b.inputs["Base Color"]); me.materials.append(m)
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def stick(s, pts, r0, r1):
    ring, faces, n = [], [], 6
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); u = d.cross(V(0, 0, 1)).normalized(); w = u.cross(d); r = r0 + (r1 - r0) * i / (len(pts) - 1)
        ring += [p + (u * math.cos(t) + w * math.sin(t)) * r for t in (k * math.tau / n for k in range(n))]
        if i: faces += [((i - 1) * n + k, (i - 1) * n + (k + 1) % n, i * n + (k + 1) % n, i * n + k) for k in range(n)]
    s.add(ring, faces, 0.55, 0.0)


def leaf(s, p, d, up, L, wide, fold, curl, tone):
    """A pointed oval leaf, folded along its rib and bent down towards the tip."""
    d = d.normalized(); side = d.cross(up).normalized(); up = side.cross(d); pts, faces, N = [], [], 7
    for i in range(N + 1):
        t = i / N; w = wide * L * math.sin(math.pi * min(1, 0.04 + 0.96 * t) ** 0.78) ** 0.85 * (1 - 0.25 * t); c = p + d * L * t - up * curl * L * t * t
        pts += [c - side * w + up * w * fold, c, c + side * w + up * w * fold]
        if i: k = i * 3; faces += [(k - 3, k - 2, k + 1, k), (k - 2, k - 1, k + 2, k + 1)]
    s.add(pts, faces, tone, 1.0)


def curve(p, d, L, bend, rnd, n=8, wob=0.02):
    pts = [p]; a = math.atan2(d.y, d.x)
    for i in range(n): a += bend / n + rnd.uniform(-wob, wob) * 3; pts.append(pts[-1] + V(math.cos(a), math.sin(a), rnd.uniform(-wob, wob)) * L / n)
    return pts
def along(pts, t): f = t * (len(pts) - 1); i = min(len(pts) - 2, int(f)); return pts[i].lerp(pts[i + 1], f - i), (pts[i + 1] - pts[i]).normalized()
turn = lambda d, a: V(d.x * math.cos(a) - d.y * math.sin(a), d.x * math.sin(a) + d.y * math.cos(a), d.z)


def leafy():
    rnd = random.Random(12); s = Shape(); main = curve(V(0, -0.02), V(0.04, 1), 0.98, 0.10, rnd); stick(s, main, 0.011, 0.003)
    def twig(tw, step, a0=0.0):
        n = max(3, int(sum((b - a).length for a, b in zip(tw, tw[1:])) / step))
        for i in range(n + 1):
            t = a0 + (1 - a0) * i / n; p, d = along(tw, t); e = 1 if i % 2 else -1
            for q in ((0,) if i == n else (e, -e) if rnd.random() < 0.45 else (e,)):
                a = q * rnd.uniform(0.55, 1.15) + (rnd.uniform(-0.2, 0.2) if q == 0 else 0); a *= rnd.uniform(0.8, 1.25); L = rnd.uniform(0.044, 0.070) * (0.85 + 0.3 * (1 - abs(t - 0.5)))
                leaf(s, p + V(0, 0, rnd.uniform(0, 0.035)), turn(d, a) + V(0, 0, rnd.uniform(-0.30, 0.25)), V(rnd.uniform(-0.55, 0.55), rnd.uniform(-0.55, 0.55), 1).normalized(), L, rnd.uniform(0.25, 0.33), rnd.uniform(0.10, 0.45), rnd.uniform(0.05, 0.40), rnd.uniform(0.48, 1.0))
    for i in range(17):
        t = 0.05 + 0.84 * i / 16; p, d = along(main, t); e = 1 if i % 2 else -1; L = 0.43 * math.sin(math.pi * (0.20 + 0.72 * t)) ** 0.8 * rnd.uniform(0.62, 1.22)
        tw = curve(p, turn(d, e * rnd.uniform(0.85, 1.15)), L, -e * rnd.uniform(0.1, 0.5), rnd); stick(s, tw, 0.0055, 0.0018); twig(tw, 0.036, 0.12)
        if L > 0.27:
            q, dq = along(tw, 0.45); sub = curve(q, turn(dq, -e * 0.8), L * 0.45, e * 0.2, rnd); stick(s, sub, 0.0035, 0.0015); twig(sub, 0.036, 0.15)
    twig(main, 0.045, 0.10); return s


def needled():
    rnd = random.Random(5); s = Shape(); main = curve(V(0, -0.02), V(0.02, 1), 1.03, 0.05, rnd, wob=0.01); stick(s, main, 0.010, 0.004)
    def fur(tw, a0, size):
        n = int(sum((b - a).length for a, b in zip(tw, tw[1:])) / 0.0042)
        for i in range(n):
            t = a0 + (1 - a0) * i / n; p, d = along(tw, t); L = size * rnd.uniform(0.75, 1.15) * (1 - 0.35 * t ** 4)
            for e in (-1, 1) if i % 3 else (-1, 0, 1):
                a = e * rnd.uniform(0.60, 1.0) * (1 - 0.45 * t ** 3) + rnd.uniform(-0.1, 0.1); f = turn(d, a) + V(0, 0, rnd.uniform(-0.15, 0.4)); f.normalize(); r = f.cross(V(0, 0, 1)).normalized() * 0.0031
                b = p + V(0, 0, rnd.uniform(0, 0.012)); m = b + f * L * 0.6; s.add([b - r * 0.8, b + r * 0.8, m + r + V(0, 0, 0.002), b + f * L, m - r + V(0, 0, 0.002)], [(0, 1, 2, 4), (4, 2, 3)], rnd.uniform(0.55, 0.9) + 0.12 * t, 1.0)
    for i in range(30):
        t = 0.03 + 0.90 * i / 29; p, d = along(main, t); e = 1 if i % 2 else -1; L = 0.50 * math.sin(math.pi * (0.17 + 0.77 * t)) ** 0.9 * rnd.uniform(0.80, 1.12)
        tw = curve(p, turn(d, e * rnd.uniform(0.78, 1.0)), L, -e * rnd.uniform(0.0, 0.35), rnd, wob=0.012)
        for q in tw: q.z -= 0.02 * (i % 3)
        stick(s, tw, 0.0045, 0.0015); fur(tw, 0.04, 0.046)
        if L > 0.24:
            for k in (0.35, 0.62): q, dq = along(tw, k); sub = curve(q, turn(dq, (1 if k < 0.5 else -1) * e * -0.75), L * 0.34, 0, rnd, 5, 0.01); stick(s, sub, 0.003, 0.0013); fur(sub, 0.05, 0.038)
    fur(main, 0.1, 0.048); return s


def picture(shape, name):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; shape.build(name)
    cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; cam.ortho_scale = H; co = bpy.data.objects.new("c", cam); co.location = (0, H / 2, 3); sc.collection.objects.link(co); sc.camera = co
    su = bpy.data.lights.new("s", "SUN"); su.energy = 2.2; su.angle = 0.35; so = bpy.data.objects.new("s", su); so.rotation_euler = (-0.55, 0.45, 0); sc.collection.objects.link(so)
    w = bpy.data.worlds.new("w"); w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.55; sc.world = w
    sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 40; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 3; sc.render.film_transparent = True; sc.render.threads_mode = "FIXED"; sc.render.threads = 4
    sc.render.resolution_y = 1024; sc.render.resolution_x = round(1024 * W / H); sc.view_settings.view_transform = "Raw"; sc.render.image_settings.file_format = "OPEN_EXR"; sc.render.image_settings.color_mode = "RGBA"
    tmp = os.path.join(HERE, f"_{name}.exr"); sc.render.filepath = tmp; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(tmp); im.colorspace_settings.name = "Non-Color"; x, y = im.size; a = np.array(im.pixels[:], dtype=np.float32).reshape(y, x, 4)      # premultiplied
    al = a[..., 3]; shade = a[..., 1] / 0.72; safe = np.maximum(shade, 1e-3)
    out = np.stack([np.clip(a[..., 0] / safe, 0, 1) * al, np.clip(shade * 0.72, 0, 1), np.clip(a[..., 2] / safe, 0, 1) * al, al], -1)
    o = bpy.data.images.new("o", x, y, alpha=True); o.alpha_mode = "CHANNEL_PACKED"; o.colorspace_settings.name = "Non-Color"; o.pixels = out.ravel().tolist(); o.filepath_raw = os.path.join(HERE, f"{name}.png"); o.file_format = "PNG"; o.save(); os.remove(tmp)
    cover = al > 0.5; return f"{name}: {len(shape.f)} faces, covers {cover.mean():.2f}, light {(shade[cover] / al[cover]).mean():.2f}, tone {(a[..., 0] / safe)[cover].mean():.2f}\n"


try: t = picture(leafy(), "bough_leaf") + picture(needled(), "bough_needle") + "done\n"
except Exception: t = traceback.format_exc()
open(LOG, "w").write(t)
