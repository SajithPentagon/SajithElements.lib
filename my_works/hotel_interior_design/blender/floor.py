"""One storey of the balcony tower, from its floor to the underside of the slab above. The page stacks thirteen of them: they share one light map.
The tower stands on x 0..24, y 0..20; the slabs reach 2.6 m out over the west and the south, their corner is cut off."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from furniture import *
W, D, HF, OUT_ = 24, 20, 3.5, 2.6
def slab(mat, inset, z0, z1, x1=W + .5, y1=D + .2, cut=2.3):
    """The outline of a floor with its cut corner in the south-west."""
    o = OUT_ - inset; P = [(-o + cut, -o), (x1 - inset, -o), (x1 - inset, y1 - inset), (-o, y1 - inset), (-o, -o + cut)]; n = len(P); V = [(x, y, z0) for x, y in P] + [(x, y, z1) for x, y in P]; return [project(Part(mat, V, [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]))]
def rail(z=0, h=1.08, x1=W + .4, y1=D):
    o = OUT_ - .07; P = [(-o, y1), (-o, -o + 2.33), (-o + 2.33, -o), (x1, -o)]; g = []
    for a, b in zip(P, P[1:]):
        a, b = Vector((*a, z)), Vector((*b, z)); up = Vector((0, 0, h)); g += [project(Part("glass", [a, b, b + up, a + up], [(0, 1, 2, 3)]))] + tube("steel", [a + up, b + up], .022, 6); L = (b - a).length
        for i in range(int(L / 1.6) + 1): p = a.lerp(b, i / max(1, int(L / 1.6))); g += tube("steel", [p, p + up], .014, 4)
    return g
def build(r):
    r.sky(1.7, math.radians(200)); A = r.add
    A(slab("paving", .02, -.02, 0), slab("panel", 0, HF - .52, HF - .05), slab("plaster", .16, HF - .56, HF - .51)); A(rail())
    # the glass wall, rooms behind it: warm back walls, partitions, curtains, a lamp in each
    hz = HF - .56
    A(move(glazing(-.1, W, 0, hz, 14, (), "black", .06, .10), (0, 0, 0)), move(glazing(-D, .1, 0, hz, 12, (), "black", .06, .10), (0, 0, 0), -math.pi / 2)); A(b2("oak", .1, .1, -.01, W, D, .02), b2("plaster", .1, .1, hz - .06, W, D, hz)); 
    A(b2("roomback", 5.0, 5.0, 0, W, 5.1, hz), b2("roomback", 5.0, 5.0, 0, 5.1, D, hz)); T = math.pi / 2
    for i, x in enumerate((5.0, 9.8, 14.6, 19.4)): A(b2("walnut", x - .08, -1.7, 0, x + .08, 5, hz))                                    # walls between the rooms, out to the balcony
    for y in (5.0, 10, 15): A(b2("walnut", -1.7, y - .08, 0, 5, y + .08, hz))
    for i, x in enumerate((7.4, 12.2, 17.0, 21.8)):
        A(move(drape("sheer", -2.2, -.9 + .3 * (i % 2), .03, hz - .07, 0, .06, .22, 6, 2), (x, .45, 0)), move(drape("sheer", 1.0 - .4 * (i % 2), 2.2, .03, hz - .07, 0, .06, .22, 6, 2), (x, .45, 0)), b2("taupe", x - 1, 3.0, .02, x + 1, 4.9, .62, .08, 2), b2("walnut", x - 1.4, 4.86, .02, x + 1.4, 4.98, 1.25), move(picture("art1" if i % 2 else "art2", .9, .7), (x, 4.98, 1.85)))
        A(lathe("lamp", [(.17, .9), (.13, 1.15)], 16, (x + 1.35, 4.5, 0))); r.bulb((x + 1.35, 4.3, 1.1), 38, .12); r.area((x, 2.4, hz - .08), (3.4, .5), 90)
    for i, y in enumerate((7.5, 12.5, 17.4)):
        A(move(drape("sheer", -2.2, -.8, .03, hz - .07, 0, .06, .22, 6, 2) + drape("sheer", .9, 2.2, .03, hz - .07, 0, .06, .22, 6, 2), (.45, y, 0), T), b2("taupe", 3.0, y - 1, .02, 4.9, y + 1, .62, .08, 2), b2("walnut", 4.86, y - 1.4, .02, 4.98, y + 1.4, 1.25)); r.bulb((4.3, y + 1.35, 1.1), 38, .12); r.area((2.4, y, hz - .08), (.5, 3.4), 90)
    A(move(drape("sheer", .3, 4.6, .03, hz - .07, 0, .07, .24, 6, 2), (0, .5, 0)), move(drape("sheer", .4, 4.6, .03, hz - .07, 0, .07, .24, 6, 2), (.5, 0, 0), T)); r.area((2.6, 2.6, hz - .08), (3.2, 3.2), 330); r.bulb((3.6, 3.6, 1.2), 60, .2)
    # the line of light under the slab, along the glass, and what it does to the soffit
    A(b2("led", -.42, -.40, hz - .035, W, -.36, hz - .015), b2("led", -.42, -.36, hz - .035, -.38, D, hz - .015), b2("bronze", -.46, -.46, hz - .05, W, -.42, hz, .004), b2("bronze", -.50, -.46, hz - .05, -.46, D, hz, .004)); r.area((W / 2, -.55, hz - .20), (W, .10), 250, (0, -.55, 1)); r.area((-.55, D / 2, hz - .20), (.10, D), 210, (-.55, 0, 1)); r.area((W / 2, -.34, hz - .04), (W, .06), 120, (0, .1, -1)); r.area((-.34, D / 2, hz - .04), (.06, D), 100, (.1, 0, -1))
    for x, y in ((1.2, -1.6), (11.6, -1.6), (20.6, -1.6), (-1.6, 8.2), (-1.6, 13.4)): A(move(barrel("taupe"), (x, y, 0), R.uniform(-.6, .6)))
    for x, y in ((9.3, -1.9), (19.0, -1.9), (-1.9, 6)): A(move(bigleaf(1.2, "stone_dark", 12), (x, y, 0)))
    r.bake(1536, 90)
if __name__ == "__main__": run(build, "floor")
