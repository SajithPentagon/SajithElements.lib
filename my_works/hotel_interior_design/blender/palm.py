"""A date palm, 8 m to the crown, for the forecourt."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from furniture import *
def build(r):
    H = 7.4; n, m = 96, 28; V, F, U = [], [], []
    for j in range(n + 1):                                                          # the stem wears the stumps of old fronds, in spirals
        t = j / n; z = H * t; rad = .27 + .06 * max(0, 1 - t * 9) + .09 * max(0, (t - .88) / .12)
        for k in range(m): a = TAU * k / m; ph = abs(math.sin(math.pi * (k * 7 / m + j * .2)) * math.sin(math.pi * (k * 7 / m - j * .2))); q = rad * (1 + .26 * ph); V.append((math.cos(a) * q, math.sin(a) * q, z))
    for j in range(n):
        for k in range(m): i = (k + 1) % m; F.append((j * m + k, j * m + i, j * m + m + i, j * m + m + k)); U.append([(0, 0)] * 4)
    r.add([Part("bark", V, F, U)])
    for i in range(46):
        a = i * 2.39996; t = i / 45; el = 1.42 - 1.75 * t; L = R.uniform(3.0, 3.6); h = Vector((math.cos(a), math.sin(a), 0)); d = h * math.cos(el) + UP_ * math.sin(el); q = Vector((0, 0, H - .05)) + h * .18; path = [q.copy()]
        for k in range(10): u = k / 9; d = (d - UP_ * (.17 + .05 * u)).normalized(); q = q + d * L / 10; path.append(q.copy())
        r.add(tube("leaf", path, [.032 * (1 - .85 * k / 10) for k in range(11)], 4))
        for k in range(5, 46):
            u = k / 46 * 10; j = min(9, int(u)); p = path[j].lerp(path[j + 1], u - j); dd = (path[j + 1] - path[j]).normalized(); s = dd.cross(UP_); s = s.normalized() if s.length > .05 else Vector((1, 0, 0)); w = math.sin(math.pi * (k - 2) / 47) ** .5
            for g in (-1, 1): r.add(leafblade(p, dd * .75 + s * g + UP_ * R.uniform(.1, .45), UP_, .66 * w + .05, .036, .22, n=1))
    ob = r.mesh("palm", r.parts); bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "palm.glb"), use_selection=True, export_normals=True, export_materials="EXPORT", export_vertex_color="NONE"); r.say(len(ob.data.polygons), "faces"); r.say("done")
UP_ = Vector((0, 0, 1)); run(build, "palm")
