"""Writes the Forma/Sculta sources for the airport beside the plant: aircraft, helicopters, hangar,
terminal, control tower, radar, jet bridge, service vehicles, gate, runway furniture and fence posts.

    python scripts/gen-airport.py forma
    npm run models -- airliner airliner_gear bizjet ...

Conventions (same as the cars and trucks): Sculta is Z-up, metres, the vehicle front faces +X and the
origin is on the ground. GLB export maps a Forma point (x, y, z) to Three.js (x, z, -y).
"""
import math
import os
import sys

OUT = sys.argv[1] if len(sys.argv) > 1 else "forma"


def f(v):
    return f"{v:.4g}" if abs(v) >= 1e-4 else "0"


def P(pts):
    return "[" + ", ".join(f"({f(a)}, {f(b)})" for a, b in pts) + "]"


def P3(pts):
    return "[" + ", ".join(f"({f(a)}, {f(b)}, {f(c)})" for a, b, c in pts) + "]"


def at(pts):
    return "[" + ", ".join(f"({f(a)}, {f(b)}, {f(c)})" for a, b, c in pts) + "]"


def write(name, head, body):
    with open(os.path.join(OUT, f"{name}.sculta"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write("".join(f"# {l}\n" for l in head.strip().split("\n")))
        fh.write(body.strip() + "\n")
    print("wrote", name)


# ------------------------------------------------------------------ shared materials
M = {
    "white": 'mat("cab_white", color=(0.95, 0.955, 0.96), metallic=0.35, roughness=0.2)',
    "blue": 'mat("cab_blue", color=(0.07, 0.15, 0.31), metallic=0.45, roughness=0.3)',
    "belly": 'mat("plane_belly", color=(0.7, 0.72, 0.75), metallic=0.4, roughness=0.35)',
    "gold": 'mat("livery_gold", color=(0.78, 0.6, 0.28), metallic=0.8, roughness=0.3)',
    "engine": 'mat("engine_alu", color=(0.78, 0.8, 0.82), metallic=0.85, roughness=0.28)',
    "intake": 'mat("intake_dark", color=(0.08, 0.085, 0.09), metallic=0.7, roughness=0.4)',
    "glass": 'mat("cab_glass", color=(0.07, 0.10, 0.13), metallic=0.85, roughness=0.04)',
    "win": 'mat("cabin_window_dark", color=(0.06, 0.08, 0.1), metallic=0.6, roughness=0.15)',
    "seam": 'mat("seam_dark", color=(0.45, 0.47, 0.5), metallic=0.3, roughness=0.6)',
    "tyre": 'mat("tyre", color=(0.04, 0.04, 0.045), roughness=0.85)',
    "steel": 'mat("stainless", color=(0.7, 0.72, 0.74), metallic=0.9, roughness=0.35)',
    "chassis": 'mat("chassis_black", color=(0.06, 0.06, 0.065), metallic=0.5, roughness=0.5)',
    "red": 'mat("beacon_red", color=(0.9, 0.05, 0.04), emissive=(1.0, 0.05, 0.02), emissive_strength=1.5)',
    "green": 'mat("beacon_green", color=(0.05, 0.8, 0.2), emissive=(0.05, 1.0, 0.25), emissive_strength=1.5)',
    "strobe": 'mat("lamp_strobe", color=(1, 1, 1), emissive=(1, 1, 1), emissive_strength=1.2)',
    "concrete": 'mat("concrete_plinth", color=(0.62, 0.62, 0.6), roughness=0.9)',
    "dark": 'mat("frame_dark", color=(0.16, 0.17, 0.18), metallic=0.5, roughness=0.45)',
    "yellow": 'mat("gse_yellow", color=(0.95, 0.72, 0.08), metallic=0.3, roughness=0.4)',
    "led": 'mat("lamp_led", color=(1.0, 0.97, 0.9), emissive=(1.0, 0.96, 0.88), emissive_strength=1.2)',
}


# ------------------------------------------------------------------ fuselage loft
def fuselage(stations, n=28, grow=0.0):
    """Loft along +X. stations: (x, zc, half-height, half-width, squareness). Sculta lofts along Z, so the
    sections are written in (u, v) with u = -height and v = lateral, then rot(0, 90, 0) turns Z into +X."""
    secs = []
    for x, zc, rv, rh, sq in stations:
        pts = []
        for i in range(n):
            t = 2 * math.pi * i / n
            c, s = math.cos(t), math.sin(t)
            # superellipse: squareness 0 = ellipse, up to ~0.3 = boxier cabin
            e = 2 / (1 + sq * 2)
            cx = math.copysign(abs(c) ** e, c)
            sy = math.copysign(abs(s) ** e, s)
            v = (rh + grow) * cx
            h = zc + (rv + grow) * sy
            pts.append((-h, v))
        secs.append((x, pts))
    body = ", ".join(f"({f(z)}, {P(pts)})" for z, pts in secs)
    return f"loft([{body}], segs=32) | rot(0, 90, 0)"


def wing_planform(root_le, root_te, y0, span, sweep_deg, tip_chord, side=1):
    """Half-wing planform in XY (x forward). Returns polygon points."""
    tl = root_le - span * math.tan(math.radians(sweep_deg))
    pts = [(root_le, y0), (tl, y0 + span), (tl - tip_chord, y0 + span), (root_te, y0)]
    if side < 0:
        pts = [(x, -y) for x, y in reversed(pts)]
    return pts


def fin(pts, half_t):
    """Vertical surface: polygon in XZ, thickness along Y."""
    return f"extrude2d({P(pts)}, {f(-half_t)}, {f(half_t)}) | rot(90, 0, 0)"


# ================================================================== airliner (34 m narrow-body)
def airliner():
    L = [  # x, zc, rv, rh, squareness
        (-17.0, 4.15, 0.16, 0.13, 0.0),
        (-15.6, 3.95, 0.62, 0.5, 0.05),
        (-13.4, 3.6, 1.25, 1.05, 0.1),
        (-11.0, 3.22, 1.78, 1.68, 0.15),
        (-9.0, 3.08, 1.95, 1.9, 0.18),
        (11.5, 3.08, 1.95, 1.9, 0.18),
        (13.6, 3.04, 1.88, 1.84, 0.16),
        (15.0, 2.96, 1.62, 1.6, 0.12),
        (16.0, 2.86, 1.2, 1.2, 0.08),
        (16.7, 2.78, 0.68, 0.7, 0.04),
        (17.05, 2.74, 0.2, 0.22, 0.0),
    ]
    fus = fuselage(L)
    shell = fuselage(L, grow=0.025)
    wl = wing_planform(4.6, -2.6, 0.0, 15.6, 26, 1.55, 1)
    wr = wing_planform(4.6, -2.6, 0.0, 15.6, 26, 1.55, -1)
    tipx = 4.6 - 15.6 * math.tan(math.radians(26))
    stab_l = wing_planform(-12.4, -15.4, 0.0, 6.2, 32, 1.1, 1)
    stab_r = wing_planform(-12.4, -15.4, 0.0, 6.2, 32, 1.1, -1)
    fin_pts = [(-10.4, 4.2), (-14.9, 11.4), (-16.6, 11.4), (-17.2, 4.6)]
    win_x = [x * 0.62 - 7.6 for x in range(31)]
    wins = [(x, s * 1.905, 3.48) for x in win_x if not (-0.5 < x < 0.5) for s in (1, -1)]
    eng_y = 5.7
    eng_x = 4.6 - eng_y * math.tan(math.radians(26))  # wing leading edge at the engine
    body = f"""
_fus = {fus}
_shell = {shell}
fuselage = _fus | cut(box(40, 6, 3.0, z0=-1.0, at=(0, 0, 0)))
  | {M['white']}
belly = _fus | intersect(box(40, 6, 3.0, z0=-1.0, at=(0, 0, 0)))
  | {M['belly']}
cheatline = _shell | intersect(box(28.5, 6, 0.16, z0=2.36, at=(-1.4, 0, 0)))
  | add(_shell | intersect(box(21, 6, 0.06, z0=2.6, at=(-3.0, 0, 0))))
  | {M['blue']}
cockpit = _shell | intersect(box(0.95, 3.8, 0.42, z0=3.32, at=(15.55, 0, 0)))
  | cut(box(2, 0.12, 2, z0=3.0, at=(15.6, 0, 0)))
  | cut(box(2, 0.1, 2, z0=3.0, at=[(15.6, 0.62, 0), (15.6, -0.62, 0)]))
  | {M['glass']}
windows = box(0.22, 0.1, 0.32, at={at(wins)})
  | {M['win']}
doors = box(0.05, 0.1, 1.85, z0=2.45, at={at([(x, s * 1.93, 0) for x in (13.0, 14.0, -12.0, -11.2) for s in (1, -1)])})
  | add(box(1.0, 0.1, 0.05, z0=4.27, at={at([(x, s * 1.93, 0) for x in (13.5, -11.6) for s in (1, -1)])}))
  | {M['seam']}
wings = extrude2d({P(wl)}, 2.0, 2.36) | rot(5, 0, 0)
  | add(extrude2d({P(wr)}, 2.0, 2.36) | rot(-5, 0, 0))
  | add(box(6.4, 3.4, 0.9, z0=1.35, at=(1.0, 0, 0)) | bevel(vertical, 0.6, segs=3))
  | {M['white']}
winglets = {fin([(tipx + 0.1, 0), (tipx - 1.2, 2.0), (tipx - 1.75, 2.0), (tipx - 1.5, 0)], 0.07)} | move(0, 15.55, 3.55)
  | add({fin([(tipx + 0.1, 0), (tipx - 1.2, 2.0), (tipx - 1.75, 2.0), (tipx - 1.5, 0)], 0.07)} | move(0, -15.55, 3.55))
  | {M['blue']}
flaps = box(2.0, 9.0, 0.05, z0=2.37, at=[(-1.4, 5.6, 0.48), (-1.4, -5.6, 0.48)])
  | {M['seam']}
tailplane = extrude2d({P(stab_l)}, 3.98, 4.2) | rot(4, 0, 0)
  | add(extrude2d({P(stab_r)}, 3.98, 4.2) | rot(-4, 0, 0))
  | {M['white']}
fin = {fin(fin_pts, 0.2)}
  | {M['blue']}
fin_logo = text3d("LUMEN", height=0.62, depth=0.06) | rot(90, 0, 0) | move(-14.6, -0.24, 7.6)
  | add(text3d("LUMEN", height=0.62, depth=0.06) | rot(90, 0, 180) | move(-14.6, 0.24, 7.6))
  | {M['gold']}
nacelles = cyl(0.98, 4.2, axis=x, segs=32, at={at([(eng_x - 0.9, s * eng_y, 1.2) for s in (1, -1)])})
  | add(cone(0.98, 0.55, 1.1) | rot(0, -90, 0) | move({f(eng_x - 3.0)}, {f(eng_y)}, 1.2))
  | add(cone(0.98, 0.55, 1.1) | rot(0, -90, 0) | move({f(eng_x - 3.0)}, {f(-eng_y)}, 1.2))
  | cut(cyl(0.82, 1.2, axis=x, segs=32, at={at([(eng_x + 1.3, s * eng_y, 1.2) for s in (1, -1)])}))
  | add(box(3.2, 0.32, 0.9, z0=1.95, at={at([(eng_x - 0.6, s * (eng_y + 0.1), 0) for s in (1, -1)])}) | bevel(vertical, 0.12))
  | {M['engine']}
fans = cyl(0.84, 0.18, axis=x, segs=32, at={at([(eng_x + 0.62, s * eng_y, 1.2) for s in (1, -1)])})
  | add(cone(0.34, 0.02, 0.5) | rot(0, 90, 0) | move({f(eng_x + 0.7)}, {f(eng_y)}, 1.2))
  | add(cone(0.34, 0.02, 0.5) | rot(0, 90, 0) | move({f(eng_x + 0.7)}, {f(-eng_y)}, 1.2))
  | {M['intake']}
lights = box(0.12, 0.12, 0.1, at=[(-14.2, 0, 4.98), (1.0, 0, 1.05)])
  | {M['red']}
navlights = box(0.2, 0.08, 0.1, at=({f(tipx - 0.4)}, 15.62, 3.4))
  | {M['green']}
navred = box(0.2, 0.08, 0.1, at=({f(tipx - 0.4)}, -15.62, 3.4))
  | {M['red']}
"""
    write("airliner", """
Airport: twin-engine narrow-body airliner, 34 m long, 31 m span, white with a blue tail and cheatline.
Front faces +X, origin = ground under the main gear (main gear at x = 0, nose gear at x = 13.6).
Gear is a separate model (airliner_gear) so it can retract in flight. Generated by scripts/gen-airport.py.""", body)

    gear = f"""
struts = cyl(0.11, 2.3, segs=16, z0=0.45, at=[(0, 3.0, 0), (0, -3.0, 0)])
  | add(cyl(0.09, 1.65, segs=16, z0=0.4, at=(13.6, 0, 0)))
  | add(box(1.3, 0.16, 0.14, z0=0.5, at=[(0, 3.0, 0), (0, -3.0, 0)]))
  | add(tube([(0, 3.0, 1.9), (-0.9, 2.2, 2.6)], r=0.06) | add(tube([(0, -3.0, 1.9), (-0.9, -2.2, 2.6)], r=0.06)))
  | {M['steel']}
tyres = cyl(0.56, 0.36, axis=y, segs=24, at={at([(x, y, 0.56) for x in (0.55, -0.55) for y in (3.32, 2.68, -2.68, -3.32)])})
  | add(cyl(0.4, 0.26, axis=y, segs=20, at=[(13.6, 0.22, 0.4), (13.6, -0.22, 0.4)]))
  | {M['tyre']}
hubs = cyl(0.28, 0.38, axis=y, segs=16, at={at([(x, y, 0.56) for x in (0.55, -0.55) for y in (3.32, 2.68, -2.68, -3.32)])})
  | add(cyl(0.2, 0.28, axis=y, segs=16, at=[(13.6, 0.22, 0.4), (13.6, -0.22, 0.4)]))
  | mat("rim_alloy", color=(0.72, 0.73, 0.75), metallic=0.9, roughness=0.25)
doors = box(1.5, 0.05, 0.9, z0=1.15, at=[(13.0, 0.34, 0), (13.0, -0.34, 0)])
  | {M['white']}
landing_lights = box(0.1, 0.22, 0.14, at=[(13.75, 0.12, 1.75), (13.75, -0.12, 1.75)])
  | {M['strobe']}
"""
    write("airliner_gear", """
Airport: retractable landing gear for the airliner (4-wheel main bogies + twin nose wheels, gear doors, taxi lights).
Same origin as airliner.sculta. Generated by scripts/gen-airport.py.""", gear)


# ================================================================== business jet (16 m, rear engines, T-tail)
def bizjet():
    L = [
        (-8.6, 2.15, 0.12, 0.1, 0.0),
        (-7.6, 2.05, 0.42, 0.36, 0.05),
        (-6.0, 1.86, 0.82, 0.78, 0.1),
        (-4.4, 1.72, 0.98, 0.96, 0.12),
        (3.6, 1.72, 0.98, 0.96, 0.12),
        (5.2, 1.64, 0.86, 0.84, 0.1),
        (6.2, 1.54, 0.62, 0.62, 0.06),
        (6.9, 1.46, 0.32, 0.34, 0.02),
        (7.25, 1.42, 0.07, 0.08, 0.0),
    ]
    fus = fuselage(L, n=24)
    shell = fuselage(L, n=24, grow=0.02)
    wl = wing_planform(1.9, -1.4, 0.0, 7.2, 24, 0.95, 1)
    wr = wing_planform(1.9, -1.4, 0.0, 7.2, 24, 0.95, -1)
    tipx = 1.9 - 7.2 * math.tan(math.radians(24))
    stab_l = wing_planform(-6.9, -8.4, 0.0, 3.0, 30, 0.7, 1)
    stab_r = wing_planform(-6.9, -8.4, 0.0, 3.0, 30, 0.7, -1)
    wins = [(x, s * 0.955, 1.86) for x in (-2.6, -1.6, -0.6, 0.4, 1.4, 2.4) for s in (1, -1)]
    body = f"""
_fus = {fus}
_shell = {shell}
fuselage = _fus
  | {M['white']}
stripe = _shell | intersect(box(14.5, 3, 0.1, z0=1.25, at=(-0.6, 0, 0)))
  | add(_shell | intersect(box(10, 3, 0.04, z0=1.4, at=(-1.8, 0, 0))))
  | {M['gold']}
cockpit = _shell | intersect(box(0.7, 2.2, 0.28, z0=1.86, at=(5.25, 0, 0)))
  | cut(box(2, 0.08, 2, z0=1.6, at=(5.3, 0, 0)))
  | {M['glass']}
windows = cyl(0.17, 0.1, axis=y, segs=16, at={at(wins)})
  | {M['win']}
door = box(0.04, 0.08, 1.35, z0=1.0, at=[(4.1, 0.975, 0), (3.3, 0.975, 0)])
  | {M['seam']}
wings = extrude2d({P(wl)}, 1.0, 1.2) | rot(4, 0, 0)
  | add(extrude2d({P(wr)}, 1.0, 1.2) | rot(-4, 0, 0))
  | add(box(3.6, 1.6, 0.5, z0=0.85, at=(0.4, 0, 0)) | bevel(vertical, 0.4, segs=3))
  | {M['white']}
winglets = {fin([(tipx + 0.05, 0), (tipx - 0.75, 1.2), (tipx - 1.05, 1.2), (tipx - 0.9, 0)], 0.05)} | move(0, 7.22, 1.65)
  | add({fin([(tipx + 0.05, 0), (tipx - 0.75, 1.2), (tipx - 1.05, 1.2), (tipx - 0.9, 0)], 0.05)} | move(0, -7.22, 1.65))
  | {M['gold']}
fin = {fin([(-5.6, 2.4), (-7.6, 5.0), (-8.6, 5.0), (-8.8, 2.4)], 0.13)}
  | {M['white']}
tailplane = extrude2d({P(stab_l)}, 4.95, 5.08) | move(-0.9, 0, 0)
  | add(extrude2d({P(stab_r)}, 4.95, 5.08) | move(-0.9, 0, 0))
  | {M['white']}
fin_band = {fin([(-6.05, 3.2), (-7.0, 4.4), (-7.45, 4.4), (-6.55, 3.2)], 0.14)}
  | {M['gold']}
nacelles = cyl(0.42, 2.4, axis=x, segs=24, at=[(-4.9, 1.62, 2.12), (-4.9, -1.62, 2.12)])
  | cut(cyl(0.33, 0.6, axis=x, segs=24, at=[(-3.7, 1.62, 2.12), (-3.7, -1.62, 2.12)]))
  | add(box(1.2, 0.8, 0.18, at=[(-5.0, 1.05, 2.12), (-5.0, -1.05, 2.12)]))
  | {M['engine']}
fans = cyl(0.34, 0.1, axis=x, segs=24, at=[(-3.85, 1.62, 2.12), (-3.85, -1.62, 2.12)])
  | {M['intake']}
lights = box(0.1, 0.1, 0.08, at=(-8.1, 0, 5.12))
  | {M['red']}
"""
    write("bizjet", """
Airport: business jet, 16 m long, 15 m span, rear-mounted engines, T-tail, gold cheatline.
Front faces +X, origin = ground under the main gear (main gear x = 0, nose gear x = 5.6).
Gear is a separate model (bizjet_gear). Generated by scripts/gen-airport.py.""", body)

    gear = f"""
struts = cyl(0.06, 0.95, segs=12, z0=0.3, at=[(0, 1.55, 0), (0, -1.55, 0)])
  | add(cyl(0.05, 0.95, segs=12, z0=0.25, at=(5.6, 0, 0)))
  | {M['steel']}
tyres = cyl(0.32, 0.22, axis=y, segs=20, at=[(0, 1.55, 0.32), (0, -1.55, 0.32)])
  | add(cyl(0.24, 0.14, axis=y, segs=16, at=[(5.6, 0.1, 0.24), (5.6, -0.1, 0.24)]))
  | {M['tyre']}
hubs = cyl(0.16, 0.24, axis=y, segs=12, at=[(0, 1.55, 0.32), (0, -1.55, 0.32)])
  | mat("rim_alloy", color=(0.72, 0.73, 0.75), metallic=0.9, roughness=0.25)
"""
    write("bizjet_gear", """
Airport: landing gear for the business jet. Same origin as bizjet.sculta. Generated by scripts/gen-airport.py.""", gear)


# ================================================================== helicopter (12.5 m incl. rotor)
def helicopter():
    L = [
        (-7.0, 2.3, 0.16, 0.12, 0.0),
        (-5.2, 2.25, 0.24, 0.2, 0.0),
        (-2.6, 2.1, 0.42, 0.34, 0.05),
        (-1.4, 1.75, 0.82, 0.72, 0.15),
        (-0.6, 1.6, 0.95, 0.84, 0.25),
        (1.2, 1.55, 0.96, 0.86, 0.25),
        (2.2, 1.45, 0.86, 0.8, 0.18),
        (2.9, 1.3, 0.6, 0.62, 0.08),
        (3.3, 1.2, 0.25, 0.3, 0.0),
    ]
    fus = fuselage(L, n=24)
    shell = fuselage(L, n=24, grow=0.02)
    body = f"""
_fus = {fus}
_shell = {shell}
body = _fus
  | mat("heli_paint", color=(0.78, 0.1, 0.08), metallic=0.45, roughness=0.25)
canopy = _shell | intersect(box(3.6, 3, 1.1, z0=1.62, at=(1.75, 0, 0)))
  | cut(box(0.12, 3, 2, z0=1.2, at=(1.05, 0, 0)))
  | {M['glass']}
frames = _shell | intersect(box(0.12, 3, 1.1, z0=1.62, at=(1.05, 0, 0)))
  | add(box(1.6, 0.9, 0.5, z0=2.45, at=(-0.3, 0, 0)) | bevel(vertical, 0.25, segs=3))
  | add(cyl(0.16, 0.45, segs=16, z0=2.85, at=(0, 0, 0)))
  | {M['white']}
stripe = _shell | intersect(box(8.6, 3, 0.08, z0=1.1, at=(-1.6, 0, 0)))
  | {M['white']}
tail = {fin([(-6.2, 2.25), (-6.9, 3.5), (-7.4, 3.5), (-7.2, 2.2)], 0.06)}
  | add(box(0.7, 2.0, 0.06, z0=2.2, at=(-5.6, 0, 0)))
  | mat("heli_paint", color=(0.78, 0.1, 0.08), metallic=0.45, roughness=0.25)
skids = tube([(2.1, 1.05, 0.15), (-1.9, 1.05, 0.08), (-2.2, 1.05, 0.12)], r=0.05)
  | add(tube([(2.1, -1.05, 0.15), (-1.9, -1.05, 0.08), (-2.2, -1.05, 0.12)], r=0.05))
  | add(tube([(2.1, 1.05, 0.15), (2.4, 1.05, 0.35)], r=0.05) | add(tube([(2.1, -1.05, 0.15), (2.4, -1.05, 0.35)], r=0.05)))
  | add(tube([(0.9, 1.05, 0.12), (0.8, 0.7, 0.9), (0.8, -0.7, 0.9), (0.9, -1.05, 0.12)], r=0.045))
  | add(tube([(-1.1, 1.05, 0.1), (-1.0, 0.7, 0.9), (-1.0, -0.7, 0.9), (-1.1, -1.05, 0.1)], r=0.045))
  | mat("rail_alu", color=(0.78, 0.8, 0.82), metallic=0.9, roughness=0.3)
lights = box(0.08, 0.08, 0.08, at=[(-7.3, 0, 3.55), (0.2, 0, 0.62)])
  | {M['red']}
"""
    write("helicopter", """
Airport: light twin-engine helicopter body (skids, canopy, tail boom, fin). Rotors are separate models
(heli_rotor at (0, 0, 3.05), heli_tail_rotor at (-6.95, 0.12, 2.9)). Front faces +X, origin = ground at the
rotor mast. The body colour is tinted per helicopter. Generated by scripts/gen-airport.py.""", body)

    blades = " | add(".join([f"box(5.3, 0.3, 0.05, at=({f(2.75 * math.cos(a))}, {f(2.75 * math.sin(a))}, 0)) | rot(0, 0, 0)" for a in [0]])
    rotor = f"""
blades = box(5.4, 0.3, 0.05, at=(2.8, 0, 0)) | add(box(5.4, 0.3, 0.05, at=(-2.8, 0, 0)))
  | add(box(0.3, 5.4, 0.05, at=(0, 2.8, 0)) | add(box(0.3, 5.4, 0.05, at=(0, -2.8, 0))))
  | mat("rotor_dark", color=(0.12, 0.12, 0.13), metallic=0.3, roughness=0.5)
tips = box(0.25, 0.31, 0.06, at=[(5.38, 0, 0), (-5.38, 0, 0)])
  | add(box(0.31, 0.25, 0.06, at=[(0, 5.38, 0), (0, -5.38, 0)]))
  | {M['yellow']}
hub = cyl(0.32, 0.28, segs=20, at=(0, 0, 0.04)) | add(cyl(0.1, 0.5, segs=12, at=(0, 0, 0.2)))
  | {M['steel']}
"""
    write("heli_rotor", """
Airport: 4-blade main rotor for the helicopter, origin at the hub. Generated by scripts/gen-airport.py.""", rotor)
    trot = f"""
blades = box(0.16, 0.04, 1.6, at=(0, 0, 0)) | add(box(1.6, 0.04, 0.16, at=(0, 0, 0)))
  | mat("rotor_dark", color=(0.12, 0.12, 0.13), metallic=0.3, roughness=0.5)
hub = cyl(0.1, 0.14, axis=y, segs=12, at=(0, -0.04, 0))
  | {M['steel']}
"""
    write("heli_tail_rotor", """
Airport: tail rotor (spins about the Forma Y axis), origin at the hub. Generated by scripts/gen-airport.py.""", trot)


# ================================================================== hangar (40 x 34 m, arched roof, open +Y front)
def hangar():
    W, D, H0, H1 = 40.0, 34.0, 7.0, 15.0
    def arch(w, h0, h1, n=18):
        pts = [(-w / 2, 0)]
        for i in range(n + 1):
            t = math.pi * i / n
            pts.append((-w / 2 * math.cos(t), h0 + (h1 - h0) * math.sin(t)))
        pts.append((w / 2, 0))
        return pts
    outer = arch(W, H0, H1)
    inner = arch(W - 0.8, H0 - 0.2, H1 - 0.45)
    rib = [(x, -D / 2 + 0.0, z) for x, z in arch(W + 0.25, H0 + 0.05, H1 + 0.15)[1:-1]]
    ribs = " | add(".join(f"tube({P3([(x, y, z) for x, _, z in rib])}, r=0.16)" for y in [-D / 2 + 2 + 5 * i for i in range(7)])
    ribs = ribs + ")" * (ribs.count(" | add(")) if ribs.count(" | add(") else ribs
    body = f"""
shell = extrude2d({P(outer)}, {f(-D / 2)}, {f(D / 2)}) | rot(90, 0, 0)
  | cut(extrude2d({P(inner)}, {f(-D / 2 - 5)}, {f(D / 2 - 0.4)}) | rot(90, 0, 0))
  | mat("hangar_cladding", color=(0.78, 0.8, 0.82), metallic=0.55, roughness=0.42)
front_frame = extrude2d({P(arch(W + 0.4, H0 + 0.25, H1 + 0.3))}, {f(-D / 2 - 0.3)}, {f(-D / 2 + 0.6)}) | rot(90, 0, 0)
  | cut(extrude2d({P(arch(W - 1.6, H0 - 0.6, H1 - 1.0))}, {f(-D / 2 - 1)}, {f(-D / 2 + 1)}) | rot(90, 0, 0))
  | add(box({f(W - 1.0)}, 0.9, 1.3, z0={f(H0 + 1.6)}, at=(0, {f(D / 2 - 0.2)}, 0)))
  | mat("frame_blue_dark", color=(0.09, 0.17, 0.3), metallic=0.5, roughness=0.4)
doors = box(5.2, 0.35, {f(H0 + 1.2)}, z0=0, at=[(-17.2, 17.6, 0), (-15.0, 18.1, 0), (17.2, 17.6, 0), (15.0, 18.1, 0)])
  | mat("door_panel", color=(0.7, 0.72, 0.74), metallic=0.6, roughness=0.38)
door_track = box({f(W + 4)}, 0.4, 0.3, z0={f(H0 + 1.25)}, at=(0, 17.85, 0))
  | {M['dark']}
floor = box({f(W - 0.6)}, {f(D)}, 0.15, z0=-0.1, at=(0, 0.2, 0))
  | mat("hangar_floor", color=(0.6, 0.61, 0.6), roughness=0.55)
floor_line = box(0.2, {f(D - 4)}, 0.02, z0=0.05, at=(0, 1.0, 0))
  | add(box(10, 0.2, 0.02, z0=0.05, at=(0, -8.5, 0)))
  | {M['yellow']}
lamps = box(1.2, 0.5, 0.12, at={at([(x, y, H1 - 0.9 - abs(x) * 0.12) for x in (-9, 0, 9) for y in (-10, -2, 6, 13)])})
  | {M['led']}
sign = text3d("LUMEN AIR", height=1.35, depth=0.12) | rot(90, 0, 180) | move(0, 17.55, {f(H0 + 2.0)})
  | mat("sign_white", color=(0.96, 0.96, 0.95), emissive=(0.9, 0.92, 0.95), emissive_strength=0.25, roughness=0.4)
vents = cyl(0.45, 1.0, segs=16, z0={f(H1 - 0.4)}, at=[(0, -9, 0), (0, 3, 0)])
  | {M['steel']}
"""
    write("hangar", """
Airport: maintenance hangar, 40 m wide, 34 m deep, 15 m arched roof, open front (+Y) with the sliding doors
parked at the sides. Origin = floor centre. Front (+Y) maps to three.js -Z. Generated by scripts/gen-airport.py.""", body)


# ================================================================== terminal (64 x 22 m, glass curtain walls)
def terminal():
    W, D, H = 64.0, 22.0, 11.0
    mull_x = [-W / 2 + 0.6 + 2.4 * i for i in range(int((W - 1.2) / 2.4) + 1)]
    body = f"""
core = box({f(W)}, {f(D)}, {f(H)}, z0=0)
  | cut(box({f(W - 1.2)}, {f(D + 2)}, {f(H - 2.0)}, z0=0.6, at=(0, 0, 0)))
  | add(box({f(W - 1.2)}, {f(D - 1.6)}, {f(H - 2.0)}, z0=0.6, at=(0, 0, 0)))
  | add(box({f(W + 0.2)}, 0.3, 0.4, z0=4.9, at=[(0, {f(D / 2 - 0.4)}, 0), (0, {f(-D / 2 + 0.4)}, 0)]))
  | mat("terminal_concrete", color=(0.86, 0.85, 0.82), roughness=0.75)
glazing = box({f(W - 1.2)}, 0.06, {f(H - 2.0)}, z0=0.6, at=[(0, {f(D / 2 - 0.75)}, 0), (0, {f(-D / 2 + 0.75)}, 0)])
  | {M['glass']}
mullions = box(0.12, 0.2, {f(H - 2.0)}, z0=0.6, at={at([(x, s * (D / 2 - 0.68), 0) for x in mull_x for s in (1, -1)])})
  | mat("mullion_dark", color=(0.2, 0.22, 0.24), metallic=0.6, roughness=0.35)
roof = box({f(W + 3.0)}, {f(D + 4.0)}, 0.7, z0={f(H)}, at=(0, 0, 0)) | bevel(vertical, 0.3)
  | add(box({f(W - 10)}, {f(D - 8)}, 3.2, z0={f(H + 0.6)}, at=(-6, -1, 0)))
  | mat("roof_white", color=(0.93, 0.93, 0.92), metallic=0.2, roughness=0.5)
upper_glass = box({f(W - 10.4)}, {f(D - 8.4)}, 2.4, z0={f(H + 1.0)}, at=(-6, -1, 0))
  | {M['glass']}
hvac = box(3.2, 2.2, 1.4, z0={f(H + 0.6)}, at=[(22, 4, 0), (22, -4, 0), (27, 0, 0)])
  | add(cyl(0.7, 0.4, segs=20, z0={f(H + 2.0)}, at=[(22, 4, 0), (22, -4, 0), (27, 0, 0)]))
  | {M['steel']}
canopy = box({f(W - 8)}, 7.0, 0.45, z0=5.2, at=(0, {f(-D / 2 - 3.5)}, 0))
  | add(cyl(0.22, 5.2, segs=16, z0=0, at={at([(x, -D / 2 - 6.4, 0) for x in range(-26, 27, 8)])}))
  | mat("canopy_steel", color=(0.82, 0.84, 0.86), metallic=0.7, roughness=0.3)
sign = text3d("LUMEN AIRPORT", height=1.25, depth=0.12) | rot(90, 0, 0) | move(0, {f(-D / 2 - 2.1)}, {f(H + 0.05)})
  | mat("sign_blue", color=(0.07, 0.15, 0.31), emissive=(0.1, 0.25, 0.6), emissive_strength=0.4, metallic=0.4, roughness=0.3)
gate_signs = box(1.6, 0.12, 0.7, z0=8.4, at={at([(x, D / 2 - 0.55, 0) for x in (-18, 0, 18)])})
  | {M['yellow']}
plinth = box({f(W + 2)}, {f(D + 2)}, 0.3, z0=-0.2, at=(0, 0, 0))
  | {M['concrete']}
"""
    write("terminal", """
Airport: passenger terminal, 64 x 22 x 11 m, glass curtain walls on the airside (+Y) and landside (-Y),
a glazed upper concourse, a landside drop-off canopy and the LUMEN AIRPORT sign. Origin = ground centre.
Airside (+Y) maps to three.js -Z. Generated by scripts/gen-airport.py.""", body)


# ================================================================== jet bridge
def jet_bridge():
    body = f"""
rotunda = cyl(1.9, 4.2, segs=24, z0=2.2, at=(0, 0, 0)) | bevel(top_rim, 0.15)
  | add(cyl(0.6, 2.3, segs=20, z0=0, at=(0, 0, 0)))
  | mat("bridge_white", color=(0.9, 0.9, 0.88), metallic=0.35, roughness=0.4)
tunnel = box(15.0, 2.9, 3.1, z0=2.6, at=(9.4, 0, 0)) | bevel(vertical, 0.12)
  | add(box(3.0, 3.4, 3.4, z0=2.45, at=(17.9, 0, 0)) | bevel(vertical, 0.2))
  | mat("bridge_white", color=(0.9, 0.9, 0.88), metallic=0.35, roughness=0.4)
glass = box(13.6, 3.0, 0.9, z0=4.0, at=(9.4, 0, 0))
  | {M['glass']}
bellows = box(0.8, 3.0, 3.0, z0=2.6, at=(19.7, 0, 0))
  | mat("rubber_dark", color=(0.08, 0.08, 0.09), roughness=0.8)
leg = box(0.5, 0.5, 2.6, z0=0, at=[(14.6, 1.0, 0), (14.6, -1.0, 0)])
  | add(box(0.8, 3.2, 0.4, z0=0.5, at=(14.6, 0, 0)))
  | {M['dark']}
wheels = cyl(0.42, 0.35, axis=y, segs=20, at=[(14.6, 1.25, 0.42), (14.6, -1.25, 0.42)])
  | {M['tyre']}
"""
    write("jet_bridge", """
Airport: passenger boarding bridge: rotunda, glazed tunnel (+X), drive leg on wheels and the cab with bellows
at x = 19.7. Origin = ground at the rotunda. Generated by scripts/gen-airport.py.""", body)


# ================================================================== control tower + radar
def tower():
    prof = [(3.4, 0), (3.2, 2), (2.6, 10), (2.3, 22), (2.9, 24.5), (0.0, 24.5)]
    body = f"""
shaft = revolve({P(prof)}, segs=40)
  | mat("tower_concrete", color=(0.88, 0.87, 0.84), roughness=0.7)
balcony = cyl(4.6, 0.4, segs=8, z0=24.4, at=(0, 0, 0))
  | add(pipe(4.6, 4.45, 1.0) | move(0, 0, 24.8))
  | {M['steel']}
cab = cyl(4.2, 3.6, segs=8, z0=24.8, at=(0, 0, 0)) | rot(0, 0, 22.5)
  | {M['glass']}
cab_frame = cyl(4.25, 0.35, segs=8, z0=24.8, at=(0, 0, 0)) | rot(0, 0, 22.5)
  | add(box(0.22, 0.22, 3.6, z0=24.8, at={at([(4.22 * math.cos(math.radians(45 * i)), 4.22 * math.sin(math.radians(45 * i)), 0) for i in range(8)])}))
  | {M['dark']}
roof = cone(5.0, 3.6, 0.8) | move(0, 0, 28.4) | rot(0, 0, 22.5)
  | add(cyl(1.0, 1.6, segs=20, z0=29.2, at=(0, 0, 0)))
  | mat("roof_white", color=(0.93, 0.93, 0.92), metallic=0.2, roughness=0.5)
mast = cyl(0.12, 4.0, segs=12, z0=30.8, at=(0, 0, 0))
  | add(box(1.6, 0.08, 0.08, at=(0, 0, 33.4)))
  | {M['steel']}
beacon = sphere(0.22) | move(0, 0, 34.9)
  | {M['red']}
door = box(1.6, 0.2, 2.4, z0=0, at=(0, -3.3, 0))
  | {M['dark']}
windows = box(0.7, 0.2, 1.0, at={at([(0, -2.45 - 0.05 * (z / 10), z) for z in (6, 10, 14, 18)])})
  | {M['glass']}
"""
    write("control_tower", """
Airport: air traffic control tower: tapered concrete shaft, octagonal glazed cab with catwalk, roof, antenna
mast and red obstruction beacon. Origin = ground at the shaft axis. Generated by scripts/gen-airport.py.""", body)
    mast = f"""
lattice = box(0.12, 0.12, 14, z0=0, at=[(0.9, 0.9, 0), (-0.9, 0.9, 0), (0.9, -0.9, 0), (-0.9, -0.9, 0)])
  | add(box(1.9, 0.08, 0.08, at={at([(0, s, z) for z in range(1, 14, 2) for s in (0.9, -0.9)])}))
  | add(box(0.08, 1.9, 0.08, at={at([(s, 0, z) for z in range(2, 14, 2) for s in (0.9, -0.9)])}))
  | add(box(2.4, 2.4, 0.3, z0=14, at=(0, 0, 0)))
  | add(cyl(0.45, 1.0, segs=16, z0=14.3, at=(0, 0, 0)))
  | mat("mast_red_white", color=(0.85, 0.2, 0.15), metallic=0.3, roughness=0.5)
footing = box(2.8, 2.8, 0.4, z0=-0.2, at=(0, 0, 0))
  | {M['concrete']}
"""
    write("radar_mast", """
Airport: lattice mast carrying the surveillance radar (antenna sits at z = 15.3). Origin = ground centre.
Generated by scripts/gen-airport.py.""", mast)
    rad = f"""
reflector = extrude2d({P([(-3.2, 0.0), (-2.6, 0.25), (-1.4, 0.42), (0, 0.48), (1.4, 0.42), (2.6, 0.25), (3.2, 0.0), (3.2, 0.12), (2.6, 0.37), (1.4, 0.54), (0, 0.6), (-1.4, 0.54), (-2.6, 0.37), (-3.2, 0.12)])}, 0.0, 1.5)
  | move(0, 0, 0.5)
  | mat("radar_white", color=(0.92, 0.93, 0.94), metallic=0.4, roughness=0.35)
boom = box(0.18, 0.7, 0.18, at=(0, -0.05, 0.6)) | add(box(0.5, 0.25, 0.35, at=(0, -0.55, 0.9)))
  | add(cyl(0.3, 0.5, segs=16, z0=0, at=(0, 0, 0)))
  | {M['steel']}
"""
    write("radar_antenna", """
Airport: rotating surveillance radar antenna (curved reflector + feed horn), origin on its turning axis.
Generated by scripts/gen-airport.py.""", rad)


# ================================================================== ground support equipment
def gse():
    tug = f"""
chassis = box(2.9, 1.45, 0.55, z0=0.28, at=(0, 0, 0)) | bevel(vertical, 0.12)
  | add(box(1.0, 1.45, 0.55, z0=0.8, at=(0.85, 0, 0)) | bevel(vertical, 0.1))
  | {M['yellow']}
cab = box(0.06, 0.06, 1.0, z0=0.8, at={at([(x, y, 0) for x in (-0.9, 0.2) for y in (0.66, -0.66)])})
  | add(box(1.3, 1.5, 0.08, z0=1.8, at=(-0.35, 0, 0)))
  | {M['dark']}
seat = box(0.5, 0.6, 0.5, z0=0.83, at=(-0.55, 0, 0))
  | mat("seat_black", color=(0.05, 0.05, 0.05), roughness=0.7)
hitch = box(0.4, 0.2, 0.15, z0=0.35, at=(-1.6, 0, 0))
  | {M['steel']}
tyres = cyl(0.33, 0.28, axis=y, segs=20, at=[(0.95, 0.66, 0.33), (0.95, -0.66, 0.33), (-0.95, 0.66, 0.33), (-0.95, -0.66, 0.33)])
  | {M['tyre']}
beacon = cyl(0.08, 0.12, segs=12, z0=1.88, at=(-0.35, 0, 0))
  | mat("lamp_amber", color=(1.0, 0.55, 0.05), emissive=(1.0, 0.45, 0.02), emissive_strength=1.2)
"""
    write("tug", """
Airport: baggage tractor (tug), 3 m, yellow with an open cab, roof and amber beacon. Front faces +X,
origin = ground centre, tow hitch at x = -1.6. Generated by scripts/gen-airport.py.""", tug)
    cart = f"""
bed = box(2.5, 1.4, 0.12, z0=0.5, at=(0, 0, 0))
  | add(box(0.05, 1.4, 1.5, z0=0.6, at=[(1.22, 0, 0), (-1.22, 0, 0)]))
  | add(box(2.5, 0.05, 0.25, z0=0.62, at=[(0, 0.68, 0), (0, -0.68, 0)]))
  | add(box(2.6, 1.5, 0.06, z0=2.1, at=(0, 0, 0)))
  | add(box(0.06, 0.06, 1.5, z0=0.6, at=[(1.22, 0.68, 0), (1.22, -0.68, 0), (-1.22, 0.68, 0), (-1.22, -0.68, 0)]))
  | mat("cart_grey", color=(0.45, 0.48, 0.5), metallic=0.6, roughness=0.4)
drawbar = box(1.0, 0.08, 0.08, z0=0.38, at=(1.7, 0, 0))
  | {M['dark']}
tyres = cyl(0.22, 0.16, axis=y, segs=16, at=[(0.85, 0.6, 0.22), (0.85, -0.6, 0.22), (-0.85, 0.6, 0.22), (-0.85, -0.6, 0.22)])
  | {M['tyre']}
bags_a = box(0.7, 0.45, 0.5, z0=0.62, at=[(-0.75, 0.35, 0), (0.1, -0.35, 0), (0.75, 0.3, 0.45)]) | bevel(vertical, 0.05)
  | mat("luggage_blue", color=(0.12, 0.2, 0.42), roughness=0.5)
bags_b = box(0.65, 0.42, 0.55, z0=0.62, at=[(-0.75, -0.35, 0), (0.8, -0.3, 0), (-0.1, 0.32, 0.5)]) | bevel(vertical, 0.05)
  | mat("luggage_red", color=(0.6, 0.12, 0.1), roughness=0.5)
bags_c = box(0.6, 0.4, 0.45, z0=0.62, at=[(0.05, 0.35, 0), (-0.7, 0, 0.55), (0.78, -0.3, 0.6)]) | bevel(vertical, 0.05)
  | mat("luggage_dark", color=(0.1, 0.1, 0.11), roughness=0.55)
"""
    write("baggage_cart", """
Airport: covered baggage cart loaded with suitcases, 2.5 m bed, drawbar at +X. Origin = ground centre.
Generated by scripts/gen-airport.py.""", cart)
    fuel = f"""
cab = box(1.9, 2.3, 2.1, z0=0.7, at=(3.0, 0, 0)) | bevel(vertical, 0.25, segs=2)
  | {M['white']}
cab_glass = box(0.06, 2.0, 0.8, z0=1.85, at=(3.96, 0, 0))
  | add(box(1.0, 2.32, 0.7, z0=1.9, at=(3.15, 0, 0)))
  | {M['glass']}
chassis = box(7.4, 1.0, 0.3, z0=0.55, at=(0.4, 0, 0))
  | add(box(5.4, 2.3, 0.18, z0=0.85, at=(-0.6, 0, 0)))
  | {M['chassis']}
tank = cyl(1.05, 5.2, axis=x, segs=32, at=(-0.6, 0, 2.05))
  | add(sphere(1.05) | scale(0.25, 1, 1) | move(2.0, 0, 2.05))
  | add(sphere(1.05) | scale(0.25, 1, 1) | move(-3.2, 0, 2.05))
  | mat("tank_alu", color=(0.82, 0.83, 0.84), metallic=0.95, roughness=0.18)
band = cyl(1.07, 0.45, axis=x, segs=32, at=(-0.6, 0, 2.05))
  | mat("fuel_red", color=(0.75, 0.1, 0.08), metallic=0.3, roughness=0.35)
walkway = box(4.6, 0.6, 0.06, z0=3.12, at=(-0.6, 0, 0))
  | add(box(0.05, 0.05, 0.5, z0=3.12, at=[(-2.8, 0.3, 0), (1.6, 0.3, 0), (-2.8, -0.3, 0), (1.6, -0.3, 0)]))
  | {M['steel']}
tyres = cyl(0.48, 0.38, axis=y, segs=20, at=[(3.0, 1.0, 0.48), (3.0, -1.0, 0.48), (-1.3, 1.0, 0.48), (-1.3, -1.0, 0.48), (-2.4, 1.0, 0.48), (-2.4, -1.0, 0.48)])
  | {M['tyre']}
beacon = cyl(0.1, 0.14, segs=12, z0=2.8, at=(3.0, 0, 0))
  | mat("lamp_amber", color=(1.0, 0.55, 0.05), emissive=(1.0, 0.45, 0.02), emissive_strength=1.2)
"""
    write("fuel_truck", """
Airport: aviation fuel bowser, 8 m, white cab, polished tank with a red band, top walkway.
Front faces +X, origin = ground centre. Generated by scripts/gen-airport.py.""", fuel)
    bus = f"""
body = box(11.6, 2.6, 2.6, z0=0.4, at=(0, 0, 0)) | bevel(vertical, 0.35, segs=2)
  | mat("bus_white", color=(0.93, 0.94, 0.95), metallic=0.3, roughness=0.25)
windows = box(10.6, 2.62, 1.15, z0=1.55, at=(0.1, 0, 0))
  | add(box(0.06, 2.3, 1.6, z0=1.1, at=(5.82, 0, 0)))
  | {M['glass']}
skirt = box(11.62, 2.62, 0.5, z0=0.4, at=(0, 0, 0))
  | {M['blue']}
tyres = cyl(0.5, 0.36, axis=y, segs=20, at=[(3.8, 1.15, 0.5), (3.8, -1.15, 0.5), (-3.6, 1.15, 0.5), (-3.6, -1.15, 0.5)])
  | {M['tyre']}
"""
    write("apron_bus", """
Airport: low-floor apron / landside shuttle bus, 11.6 m. Front faces +X, origin = ground centre.
Generated by scripts/gen-airport.py.""", bus)


# ================================================================== gate, signs, lights, fence
def furniture():
    cabin = f"""
base = box(3.4, 2.8, 0.3, z0=0, at=(0, 0, 0))
  | {M['concrete']}
walls = box(3.0, 2.4, 1.0, z0=0.3, at=(0, 0, 0))
  | add(box(0.16, 0.16, 1.5, z0=1.3, at=[(1.42, 1.12, 0), (-1.42, 1.12, 0), (1.42, -1.12, 0), (-1.42, -1.12, 0)]))
  | mat("cabin_white", color=(0.9, 0.9, 0.88), roughness=0.55)
glass = box(2.7, 2.1, 1.45, z0=1.32, at=(0, 0, 0))
  | {M['glass']}
roof = box(3.8, 3.2, 0.3, z0=2.8, at=(0, 0, 0)) | bevel(vertical, 0.1)
  | {M['blue']}
sign = text3d("SECURITY", height=0.26, depth=0.04) | rot(90, 0, 0) | move(0, -1.62, 2.86)
  | mat("sign_white", color=(0.96, 0.96, 0.95), emissive=(0.9, 0.92, 0.95), emissive_strength=0.25, roughness=0.4)
"""
    write("guard_cabin", """
Airport: gatehouse / security cabin with all-round glazing and a blue roof. Origin = ground centre.
Generated by scripts/gen-airport.py.""", cabin)
    bb = f"""
housing = box(0.45, 0.45, 1.05, z0=0, at=(0, 0, 0)) | bevel(vertical, 0.06)
  | mat("boom_housing", color=(0.85, 0.12, 0.1), metallic=0.3, roughness=0.4)
plinth = box(0.7, 0.7, 0.12, z0=-0.06, at=(0, 0, 0))
  | {M['concrete']}
"""
    write("boom_base", "Airport: barrier housing; the arm (boom_arm) pivots at (0, 0, 0.9). Generated by scripts/gen-airport.py.", bb)
    stripes = [(0.3 + 0.6 * i, 0, 0) for i in range(9)]
    arm = f"""
arm_white = box(5.4, 0.08, 0.1, at=(2.95, 0, 0))
  | mat("boom_white", color=(0.95, 0.95, 0.94), roughness=0.4)
arm_red = box(0.3, 0.09, 0.11, at={at([(0.45 + 0.6 * i, 0, 0) for i in range(9)])})
  | mat("boom_red", color=(0.85, 0.08, 0.06), roughness=0.4)
pivot = cyl(0.1, 0.5, axis=y, segs=12, at=(0, 0, 0))
  | {M['steel']}
"""
    write("boom_arm", "Airport: red/white barrier arm, origin at the pivot, extends along +X. Generated by scripts/gen-airport.py.", arm)
    rl = f"""
base = cyl(0.09, 0.08, segs=12, z0=0, at=(0, 0, 0)) | add(cyl(0.025, 0.28, segs=8, z0=0.08, at=(0, 0, 0)))
  | mat("light_stand", color=(0.85, 0.7, 0.1), roughness=0.5)
lens = cyl(0.07, 0.09, segs=12, z0=0.34, at=(0, 0, 0))
  | mat("runway_lens", color=(1.0, 0.98, 0.9), emissive=(1.0, 0.95, 0.85), emissive_strength=1.0, roughness=0.2)
"""
    write("runway_light", "Airport: elevated runway / taxiway edge light (lens colour set per row in code). Generated by scripts/gen-airport.py.", rl)
    sg = f"""
frame = box(2.6, 0.3, 1.0, z0=0.35, at=(0, 0, 0)) | bevel(vertical, 0.04)
  | {M['dark']}
face = box(2.4, 0.32, 0.8, z0=0.45, at=(0, 0, 0))
  | mat("sign_yellow", color=(0.98, 0.78, 0.1), emissive=(0.5, 0.38, 0.03), emissive_strength=0.35, roughness=0.45)
text = text3d("A", height=0.5, depth=0.04) | rot(90, 0, 0) | move(-0.5, -0.17, 0.62)
  | add(text3d("A", height=0.5, depth=0.04) | rot(90, 0, 180) | move(-0.5, 0.17, 0.62))
  | add(extrude2d([(0.1, 0.78), (0.55, 0.78), (0.55, 0.66), (0.85, 0.85), (0.55, 1.04), (0.55, 0.92), (0.1, 0.92)], -0.2, 0.2) | rot(90, 0, 0))
  | mat("sign_black", color=(0.03, 0.03, 0.03), roughness=0.5)
legs = box(0.08, 0.08, 0.4, z0=0, at=[(-0.9, 0, 0), (0.9, 0, 0)])
  | {M['steel']}
"""
    write("taxi_sign", "Airport: illuminated taxiway direction sign on frangible legs. Generated by scripts/gen-airport.py.", sg)
    ws = f"""
pole = cyl(0.06, 6.0, segs=12, z0=0, at=(0, 0, 0)) | add(cyl(0.3, 0.3, segs=16, z0=0, at=(0, 0, 0)))
  | {M['steel']}
sock_orange = cone(0.45, 0.36, 0.8) | rot(0, 90, 0) | move(0.4, 0, 5.75)
  | add(cone(0.29, 0.22, 0.8) | rot(0, 90, 0) | move(2.0, 0, 5.75))
  | mat("sock_orange", color=(0.95, 0.38, 0.05), roughness=0.6)
sock_white = cone(0.37, 0.29, 0.8) | rot(0, 90, 0) | move(1.2, 0, 5.75)
  | add(cone(0.22, 0.16, 0.8) | rot(0, 90, 0) | move(2.8, 0, 5.75))
  | mat("sock_white", color=(0.95, 0.95, 0.94), roughness=0.6)
"""
    write("windsock", "Airport: windsock on a 6 m pole (cone opens along +X). Generated by scripts/gen-airport.py.", ws)
    fp = f"""
post = cyl(0.045, 2.5, segs=12, z0=0, at=(0, 0, 0))
  | add(tube([(0, 0, 2.45), (0, 0.32, 2.78)], r=0.03))
  | add(cyl(0.05, 0.05, segs=12, z0=2.5, at=(0, 0, 0)))
  | mat("fence_steel", color=(0.62, 0.65, 0.67), metallic=0.85, roughness=0.4)
footing = cyl(0.14, 0.2, segs=12, z0=-0.1, at=(0, 0, 0))
  | {M['concrete']}
"""
    write("fence_post", "Airport: galvanised security-fence post with a cranked barbed-wire arm (+Y = outside). Generated by scripts/gen-airport.py.", fp)
    fm = f"""
mast = cone(0.28, 0.16, 22) | move(0, 0, 11) | add(cyl(0.45, 0.6, segs=16, z0=0, at=(0, 0, 0)))
  | {M['steel']}
frame = box(0.18, 3.2, 1.3, z0=21.6, at=(0.25, 0, 0))
  | {M['dark']}
lamps = box(0.06, 0.9, 0.5, at=[(0.38, -1.0, 22.55), (0.38, 0, 22.55), (0.38, 1.0, 22.55), (0.38, -1.0, 21.95), (0.38, 0, 21.95), (0.38, 1.0, 21.95)])
  | {M['led']}
"""
    write("flood_mast", "Airport: 22 m apron floodlight mast with a 6-lamp head facing +X. Generated by scripts/gen-airport.py.", fm)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    airliner()
    bizjet()
    helicopter()
    hangar()
    terminal()
    jet_bridge()
    tower()
    gse()
    furniture()
