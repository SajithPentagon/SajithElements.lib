"""Plants of the garden, each drawn many times by the page: a leafy tree (7 m), a flowering shrub, ornamental grass."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from furniture import *
def leafy(P, d, L, w):
    s = d.cross(Vector((0, 0, 1))); s = s.normalized() if s.length > .05 else Vector((1, 0, 0)); u = s.cross(d) * w * .5; m = P + d * L * .5; return Part("leaf", [P, m - s * w + u, P + d * L - Vector((0, 0, L * .25)), m + s * w + u], [(0, 1, 2, 3)], [[(0, 0)] * 4])
def tree7():
    g, tips = [], []
    def limb(p, d, L, rad, lvl):
        nonlocal g; path, rs, q = [p], [rad], p
        for i in range(4): d = (d + Vector((R.gauss(0, .10), R.gauss(0, .10), .05))).normalized(); q = q + d * L / 4; path.append(q); rs.append(rad * (1 - .11 * (i + 1)))
        g += tube("bark", path, rs, 9 if lvl == 0 else 5)
        if lvl >= 2: tips.append(path)
        if lvl == 3: return
        for k in range(4 if lvl == 0 else 3): a = TAU * k / (4 if lvl == 0 else 3) + R.uniform(-.4, .4); limb(q if k else path[3], (d * .55 + Vector((math.cos(a), math.sin(a), .35)) * .8).normalized(), L * R.uniform(.50, .66), rad * .55, lvl + 1)
    limb(Vector((0, 0, 0)), Vector((0, 0, 1)), 2.5, .13, 0)
    puffs = [Vector((math.cos(k * 2.39996) * math.sqrt(1 - u * u) * 1.55, math.sin(k * 2.39996) * math.sqrt(1 - u * u) * 1.55, 4.7 + u * 1.55)) for k in range(17) for u in [1 - 2 * (k + .5) / 17]]
    for i in range(4600): c = puffs[i % 17]; n = Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(.15, 1))).normalized(); p = c + n * R.uniform(.55, 1.0) * 1.02; d = Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(.1, .5))).normalized(); g.append(leafy(p, d, R.uniform(.17, .28), R.uniform(.06, .095)))
    return g
def shrub():
    g = []
    for i in range(620):
        a = i * 2.39996; v = R.random(); s = math.sqrt(1 - (v * .95) ** 2); n = Vector((math.cos(a) * s, math.sin(a) * s, v)); k = R.uniform(.72, 1.0); p = Vector((n.x * .62 * k, n.y * .62 * k, .05 + n.z * .72 * k)); g.append(leafy(p, (n + Vector((R.gauss(0, .5), R.gauss(0, .5), R.gauss(.2, .4)))).normalized(), R.uniform(.11, .19), R.uniform(.035, .055)))
        if i % 9 == 0: q = p + n * .10; g += sum((leafblade(q, (math.cos(b), math.sin(b), .8), (0, 0, 1), .06, .026, -.1, "flower", 1) for b in [TAU * j / 5 for j in range(5)]), [])
    return g
def reed():
    g = []
    for i in range(70): a = i * 2.39996; o = Vector((math.cos(a), math.sin(a), 0)); g += leafblade(o * R.uniform(0, .12), o * R.uniform(.15, .75) + Vector((0, 0, 1)), o.cross(Vector((0, 0, 1))), R.uniform(.7, 1.25), .016, .28, n=3)
    for i in range(12): a = i * 2.4; o = Vector((math.cos(a), math.sin(a), 0)) * .28; q = o + Vector((0, 0, 1.25 + .3 * R.random())); g += tube("leaf", [o * .1, q], .004, 3) + lathe("flower", [(0, -.02), (.028, .06), (.02, .20), (0, .30)], 6, tuple(q))
    return g
def build(r):
    for n, f in (("tree", tree7), ("shrub", shrub), ("reed", reed)): ob = r.mesh(n, f()); bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, n + ".glb"), use_selection=True, export_normals=True, export_materials="EXPORT", export_vertex_color="NONE"); r.say(n, len(ob.data.polygons))
    r.say("done")
run(build, "plants")
