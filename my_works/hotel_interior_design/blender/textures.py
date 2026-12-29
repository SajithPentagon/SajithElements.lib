"""Paints every tileable surface, the pictures and the dusk sky with numpy.   python blender/textures.py"""
import os, sys, numpy as np
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "textures"); N = 1024
rng = np.random.default_rng(7)

def noise(p=2.0, sx=1.0, sy=1.0, lo=1, hi=None, h=N, w=N):
    """Periodic noise with a 1/f^p spectrum; sx, sy > 1 stretch it along that axis. 0..1, mean 0.5."""
    fy, fx = np.fft.fftfreq(h) * h * sy, np.fft.fftfreq(w) * w * sx
    f = np.hypot(*np.meshgrid(fy, fx, indexing="ij")); a = np.where(f >= lo, np.maximum(f, 1e-6) ** (-p), 0)
    if hi: a *= np.exp(-(f / hi) ** 2)
    n = np.fft.ifft2(np.fft.fft2(rng.standard_normal((h, w))) * a).real
    return np.clip(n / (n.std() * 5) + 0.5, 0, 1)
def warp(a, dx, dy):
    h, w = a.shape; y, x = np.mgrid[0:h, 0:w]; X, Y = x + dx, y + dy; x0, y0 = np.floor(X).astype(int), np.floor(Y).astype(int); fx, fy = X - x0, Y - y0
    g = lambda j, i: a[j % h, i % w]
    return (g(y0, x0) * (1 - fx) + g(y0, x0 + 1) * fx) * (1 - fy) + (g(y0 + 1, x0) * (1 - fx) + g(y0 + 1, x0 + 1) * fx) * fy
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def ramp(t, *stops):
    p, c = [s[0] for s in stops], np.array([s[1] for s in stops], float); return np.stack([np.interp(t, p, c[:, k]) for k in range(3)], -1)
def mix(a, b, t): t = np.asarray(t); t = t[..., None] if t.ndim == 2 else t; return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t
def save(name, a, q=88, size=None):
    a = np.clip(a + (rng.random(a.shape[:2])[..., None] - 0.5 if a.ndim == 3 else 0), 0, 255).astype(np.uint8); im = Image.fromarray(a)
    if size: im = im.resize(size, Image.LANCZOS)
    im.save(os.path.join(OUT, name + ".webp"), quality=q, method=6); print(name)
def normal(name, h, k):
    dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    save(name, (n * 0.5 + 0.5) * 255, 90)
def veins(p, width, k=130, lo=1): n = warp(noise(p, lo=lo), (noise(2.2) - 0.5) * k, (noise(2.2) - 0.5) * k); return np.exp(-np.abs(n - 0.5) / width)

def marbles():
    c = mix((233, 226, 214), (214, 203, 187), noise(2.0)); v = veins(1.9, 0.006) * ss(0.42, 0.62, noise(1.8)); v2 = veins(1.6, 0.004, 90, 2) * ss(0.45, 0.65, noise(1.8))
    save("marble", mix(mix(c, (150, 126, 100), v * 0.62), (176, 158, 138), v2 * 0.45))
    c = mix((26, 23, 22), (46, 40, 36), noise(1.7)); v = veins(1.9, 0.005) * ss(0.40, 0.62, noise(1.8)); v2 = veins(1.6, 0.003, 90, 2) * ss(0.5, 0.66, noise(1.8))
    save("marble_dark", mix(mix(c, (196, 150, 96), v * 0.8), (150, 140, 130), v2 * 0.55))
    n = warp(noise(1.7, 0.25, 3.0), (noise(2) - .5) * 60, (noise(2) - .5) * 60); pit = ss(0.66, 0.74, noise(1.1, 0.5, 2.0, 6)) * ss(0.45, 0.6, n)
    save("travertine", mix(ramp(n, (0.2, (196, 172, 142)), (0.45, (218, 198, 170)), (0.6, (204, 181, 150)), (0.8, (229, 213, 190))), (150, 122, 92), pit * 0.6)); normal("travertine_n", noise(1.7, 0.4, 3) * 0.4 - pit * 0.8, 1.6)
    n = warp(noise(1.7), (noise(2) - .5) * 200, (noise(2) - .5) * 200); v = veins(1.8, 0.012, 160)
    save("onyx", mix(ramp(n, (0.25, (196, 120, 52)), (0.45, (238, 178, 102)), (0.6, (252, 214, 150)), (0.8, (255, 236, 196))), (150, 78, 30), v * 0.55))
def woods():
    def grain(s=1.0):
        r = warp(noise(2.6, 5.0, 0.9), 0, (noise(2.4, 3, 1) - 0.5) * 60); rings = 0.5 + 0.5 * np.sin(r * 2 * np.pi * 13); rings = rings ** 1.6; fine = noise(0.7, 1.0, 0.02, 4)      # the grain runs along u
        return np.clip(rings * 0.50 + fine * 0.75 - 0.12, 0, 1), fine
    g, f = grain(); pore = ss(0.60, 0.72, noise(0.45, 1.0, 0.03, 8))
    save("walnut", mix(ramp(g, (0, (62, 38, 24)), (0.45, (94, 60, 38)), (0.8, (122, 81, 52)), (1, (140, 96, 63))), (38, 23, 15), pore * 0.55)); normal("walnut_n", f * 0.5 - pore * 0.35, 1.5)
    # oak in herringbone: 8 x 8 cells, a plank is 1 wide and 4 long
    g, f = grain(1.4); n, c = 8, N // 8; tone, gx, joint = np.zeros((N, N)), np.zeros((N, N)), np.zeros((N, N)); y, x = np.mgrid[0:N, 0:N]; i, j = x // c, y // c; u, v = (x % c) / c, (y % c) / c
    k = (i - j) % 8; horiz = k < 4; along = np.where(horiz, k, k - 4); start_i, start_j = np.where(horiz, i - along, i), np.where(horiz, j, j - (7 - k)); pid = ((start_i % 8) * 8 + (start_j % 8) + horiz * 64).astype(int); R = rng.random((128, 3))
    L = np.where(horiz, along + u, (7 - k) + v); W = np.where(horiz, v, u); sx, sy = (L * c + R[pid, 0] * 900).astype(int) % N, (W * c + R[pid, 1] * 900).astype(int) % N; G, F = g[sy, sx], f[sy, sx]
    e = np.minimum(np.minimum(W, 1 - W), np.minimum(L, 4 - L)) * c; joint = 1 - ss(0.6, 2.6, e); col = ramp(G, (0, (118, 84, 55)), (0.5, (154, 115, 78)), (1, (182, 142, 101))) * (0.84 + 0.30 * R[pid, 2])[..., None]
    save("oak", mix(col, (48, 32, 22), joint * 0.8)); normal("oak_n", F * 0.25 - joint * 0.9, 1.6)
def cloths():
    y, x = np.mgrid[0:N, 0:N] / N; T = 2 * np.pi; k = 64; a, b = np.sin(T * k * x), np.sin(T * k * y); chk = np.where(a * b > 0, np.abs(np.sin(T * k * 2 * x)), np.abs(np.sin(T * k * 2 * y))); irr = noise(1.0, lo=6)
    h = 0.6 * chk + 0.5 * irr; save("fabric", np.repeat((206 + 40 * (h - 0.5) + 26 * (noise(1.6) - 0.5))[..., None], 3, -1), 82); normal("fabric_n", h, 1.8)
    p = noise(0.2, lo=20, hi=60); p2 = noise(0.0, lo=30, hi=90); h = np.clip(p * 0.7 + p2 * 0.6, 0, 1); save("boucle", np.repeat((198 + 90 * (h - 0.62))[..., None], 3, -1), 82); normal("boucle_n", h, 5.0)
    # rugs: soft abstract strokes, one picture each
    for name, cs in (("rug_lobby", ((201, 184, 160), (168, 143, 112), (112, 86, 62), (226, 214, 196))), ("rug_suite", ((214, 204, 190), (188, 172, 152), (150, 128, 104), (230, 223, 212)))):
        n = warp(noise(2.4), (noise(2.4) - .5) * 260, (noise(2.4) - .5) * 260); m = noise(2.2, 0.5, 2); c = ramp(n, (0.12, cs[2]), (0.36, cs[1]), (0.52, cs[0]), (0.80, cs[3])); c = mix(c, cs[2], np.exp(-np.abs(m - 0.5) / 0.012) * 0.5); c *= (0.86 + 0.28 * noise(0.1, lo=30))[..., None]
        e = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y)); save(name, mix(c, cs[2], (ss(0.018, 0.020, e) * (1 - ss(0.026, 0.028, e))) * 0.8))
def pictures():
    y, x = np.mgrid[0:N, 0:N] / N
    n = warp(noise(2.6), (noise(2.3) - .5) * 330, (noise(2.3) - .5) * 330); c = ramp(n + (y - 0.5) * 0.35, (0.2, (38, 44, 52)), (0.4, (112, 92, 76)), (0.5, (214, 178, 132)), (0.58, (236, 222, 200)), (0.75, (176, 128, 84))); g = np.exp(-np.abs(warp(noise(2.2), (noise(2) - .5) * 200, 0 * x) - 0.5) / 0.006)
    save("art1", mix(c, (222, 170, 88), g * 0.9))
    c = np.ones((N, N, 3)) * (228, 218, 202); 
    for cx, cy, r, col in ((0.42, 0.40, 0.27, (176, 122, 80)), (0.62, 0.58, 0.24, (58, 50, 46)), (0.35, 0.72, 0.15, (206, 172, 126))): d = np.hypot(x - cx, y - cy) + (noise(1.8) - .5) * 0.03; c = mix(c, np.array(col) * (0.88 + 0.24 * noise(1.2))[..., None], 1 - ss(r - 0.004, r, d))
    save("art2", c * (0.95 + 0.1 * noise(0.4, lo=20))[..., None])
def grounds():
    n = noise(0.3, lo=20); save("asphalt", np.repeat((58 + 46 * (n - 0.5) + 26 * (noise(1.8) - 0.5))[..., None], 3, -1) * (0.98, 1.0, 1.04), 80); normal("asphalt_n", n, 2.2)
    n = noise(0.6, 1.0, 1.0, 8); save("grass", ramp(n * 0.7 + noise(1.8) * 0.4, (0.25, (26, 38, 18)), (0.5, (48, 66, 30)), (0.75, (78, 96, 48))), 82)
    # leaves of a clipped hedge
    a = np.zeros((N, N)); 
    n = noise(0.0, lo=16, hi=48); save("hedge", ramp(n, (0.3, (10, 17, 9)), (0.5, (32, 50, 24)), (0.7, (74, 98, 50)))); normal("hedge_n", n, 7)
    # lit windows of the far city, 16 x 32 cells
    h, w = 1024, 512; img = np.ones((h, w, 3)) * (16, 20, 28); em = np.zeros((h, w, 3)); cw, ch = 32, 32
    for j in range(32):
        for i in range(16):
            r = rng.random(); y0, x0 = j * ch, i * cw; img[y0 + 5:y0 + 27, x0 + 3:x0 + 29] = (30, 38, 50)
            if r < 0.17: c = np.array([(255, 196, 120), (255, 214, 160), (236, 226, 210)][rng.integers(3)]) * rng.uniform(0.35, 1); em[y0 + 5:y0 + 27, x0 + 3:x0 + 29] = c * np.linspace(1.0, 0.55, 22)[:, None, None]
    save("city", img); save("city_e", em)
def rooms():
    """Eight hotel rooms seen from the street at night, 4 x 2: curtains, a lamp, a picture, light from above."""
    W, Hh = 256, 256; out = np.zeros((Hh * 2, W * 4, 3)); y, x = np.mgrid[0:Hh, 0:W]; x, y = x / W, y / Hh
    for i in range(8):
        w = np.array([(255, 176, 100), (255, 196, 132), (250, 164, 88), (255, 206, 152)][i % 4], float); c = w * ((0.62 - 0.34 * y) + 0.5 * np.exp(-y / 0.08))[..., None]
        px, py = rng.uniform(.3, .7), rng.uniform(.35, .45); pic = (np.abs(x - px) < .10) & (np.abs(y - py) < .09); c[pic] = c[pic] * (0.35 + 0.3 * rng.random(3)); lx = rng.uniform(.2, .8); c += (np.exp(-np.hypot((x - lx) * 1.1, y - .62) / .10) * 210)[..., None] * (1, .78, .5); c[(np.abs(x - lx) < .035) & (np.abs(y - .62) < .035)] = (255, 236, 200)
        c *= np.where(y > .80, .42, 1)[..., None]; q = rng.uniform(.12, .42, 2) * (1 if i % 3 else 1.6); cur = (x < q[0]) | (x > 1 - q[1]); fold = 0.72 + 0.28 * np.sin(x * 2 * np.pi * 26 + 2 * np.sin(x * 19)); c = np.where(cur[..., None], c * 0.35 + (w * (0.55 - 0.25 * y)[..., None]) * fold[..., None] * 0.8, c); out[(i // 4) * Hh:(i // 4 + 1) * Hh, (i % 4) * W:(i % 4 + 1) * W] = c
    save("rooms", out)
def sky():
    """Equirectangular, only the upper part and a little under the horizon matter. The sun has just gone down at u = 0.5."""
    global N; h, w = 1024, 4096; v, u = np.mgrid[0:h, 0:w]; u = u / w; el = (0.5 - (v + .5) / h) * np.pi; az = (u - 0.5) * 2 * np.pi; e = np.clip(np.sin(el), 0, 1); near = (0.5 + 0.5 * np.cos(az)) ** 2.2
    cool = ramp(e, (0, (126, 134, 152)), (0.08, (118, 134, 158)), (0.3, (92, 116, 150)), (0.7, (58, 82, 118)), (1, (44, 64, 98))); warm = ramp(e, (0, (255, 190, 120)), (0.05, (255, 206, 150)), (0.14, (236, 204, 176)), (0.32, (150, 162, 182)), (0.7, (66, 90, 126)), (1, (44, 64, 98)))
    c = mix(cool, warm, near); d = np.arccos(np.clip(np.cos(el - 0.035) * np.cos(az), -1, 1)); c = c + np.exp(-d / 0.16)[..., None] * (120, 70, 10)
    # clouds lie on a plane overhead: flat and long near the horizon; the noise is on a ring so the seam closes
    S = 2048; a = noise(1.75, h=S, w=S); b = noise(1.35, h=S, w=S); z = 1 / (np.clip(np.sin(el), 0.02, 1) + 0.16); X, Y = np.sin(az) * np.cos(el) * z * 235, np.cos(az) * np.cos(el) * z * 235; X += 9000; Y += 9000
    def at(t, X, Y): xi, yi = np.floor(X).astype(int), np.floor(Y).astype(int); fx, fy = X - xi, Y - yi; q = lambda j, i: t[j % S, i % S]; return (q(yi, xi) * (1 - fx) + q(yi, xi + 1) * fx) * (1 - fy) + (q(yi + 1, xi) * (1 - fx) + q(yi + 1, xi + 1) * fx) * fy
    den = lambda dx=0, dy=0: at(a, X + dx, Y + dy) * 0.84 + at(b, X * 1.9 + dx, Y * 1.9 + dy) * 0.16
    q = den(); cov = ss(0.66, 0.90, q) * ss(0.0, 0.10, np.sin(el)); lit = np.clip((q - den(0, 26)) * 7 + 0.45, 0, 1); body = mix(mix((92, 100, 120), (128, 124, 136), lit), mix((132, 112, 116), (255, 206, 160), lit), near)
    c = mix(c, body, cov * 0.7); c = mix(c, (74, 78, 88), ss(0.0, -0.05, el)); save("sky", c, 90)
if __name__ == "__main__":
    for f in (marbles, woods, cloths, pictures, grounds, rooms, sky):
        if len(sys.argv) < 2 or f.__name__ in sys.argv[1:]: f()
