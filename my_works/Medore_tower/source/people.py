# Walking people for the tower scene, assembled in Blender from the CC0 MakeHuman base body, clothes, hair and skins; robes and head scarves are made here, the walk comes from gait.py.
#   blender -b --factory-startup --python people.py -- <folder with base.obj, targets t/, sys/> <output folder>
import bpy, sys, os, json, math, numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; SRC, OUT = A[0], A[1]; ONLY = A[2].split(',') if len(A) > 2 else None; [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]; os.makedirs(OUT, exist_ok=True); SY = os.path.join(SRC, 'sys'); rng = np.random.default_rng(4)
def obj(p):
    v, vt, f, g = [], [], [], None
    for l in open(p, encoding='utf8', errors='ignore'):
        t = l.split()
        if not t: continue
        if t[0] == 'v': v.append([float(x) for x in t[1:4]])
        elif t[0] == 'vt': vt.append([float(x) for x in t[1:3]])
        elif t[0] == 'g': g = t[1] if len(t) > 1 else None
        elif t[0] == 'f': q = [x.split('/') for x in t[1:]]; f.append((g, [int(x[0]) - 1 for x in q], [int(x[1]) - 1 if len(x) > 1 and x[1] else 0 for x in q]))
    return np.array(v), np.array(vt or [[0, 0]]), f
BV, BT, BF = obj(os.path.join(SRC, 'base.obj'))
SK = json.load(open(os.path.join(SRC, 'default.mhskel'))); WG = json.load(open(os.path.join(SRC, 'default_weights.mhw')))['weights']
BONES = ['root', 'spine', 'chest', 'neck', 'head'] + [b + s for s in 'LR' for b in ('clav', 'uarm', 'farm', 'hand', 'thigh', 'shin', 'foot', 'toe')]; BI = {b: i for i, b in enumerate(BONES)}; NB = len(BONES)
PAR = {'root': None, 'spine': 'root', 'chest': 'spine', 'neck': 'chest', 'head': 'neck'}
for s in 'LR': PAR.update({'clav' + s: 'chest', 'uarm' + s: 'clav' + s, 'farm' + s: 'uarm' + s, 'hand' + s: 'farm' + s, 'thigh' + s: 'root', 'shin' + s: 'thigh' + s, 'foot' + s: 'shin' + s, 'toe' + s: 'foot' + s})
MAP = {'root': 'root', 'spine05': 'root', 'spine04': 'spine', 'spine03': 'spine', 'spine02': 'chest', 'spine01': 'chest', 'neck01': 'neck', 'head': 'head'}
for s in 'LR': MAP.update({f'clavicle.{s}': 'clav' + s, f'upperarm01.{s}': 'uarm' + s, f'lowerarm01.{s}': 'farm' + s, f'wrist.{s}': 'hand' + s, f'upperleg01.{s}': 'thigh' + s, f'lowerleg01.{s}': 'shin' + s, f'foot.{s}': 'foot' + s, **{f'toe{i}-1.{s}': 'toe' + s for i in range(1, 6)}})
def short(b):
    while b not in MAP: b = SK['bones'][b]['parent']
    return MAP[b]
BW = np.zeros((len(BV), NB))
for b, l in WG.items():
    if b in SK['bones'] and l: a = np.array(l); np.add.at(BW, (a[:, 0].astype(int), BI[short(b)]), a[:, 1])
sm = BW.sum(1); print('unweighted vertices', int((sm < 1e-6).sum())); BW[sm < 1e-6, 0] = 1; BW /= BW.sum(1, keepdims=True)
JO = {'root': 'spine05', 'spine': 'spine04', 'chest': 'spine02', 'neck': 'neck01', 'head': 'head'}
for s in 'LR': JO.update({'clav' + s: f'clavicle.{s}', 'uarm' + s: f'upperarm01.{s}', 'farm' + s: f'lowerarm01.{s}', 'hand' + s: f'wrist.{s}', 'thigh' + s: f'upperleg01.{s}', 'shin' + s: f'lowerleg01.{s}', 'foot' + s: f'foot.{s}', 'toe' + s: f'toe2-1.{s}'})
joint = lambda V, n: V[SK['joints'][n]].mean(0)
def target(V, n, k=1.):
    for l in open(os.path.join(SRC, 't', n + '.target')):
        t = l.split()
        if len(t) == 4 and t[0][0] != '#': V[int(t[0])] += np.array([float(x) for x in t[1:]]) * k
def cloth(kind, name, V):
    d = os.path.join(SY, kind, name); v, vt, f = obj(next(os.path.join(d, x) for x in os.listdir(d) if x.endswith('.obj'))); L = open(next(os.path.join(d, x) for x in os.listdir(d) if x.endswith('.mhclo')), encoding='utf8').read().splitlines(); sc = np.ones(3); mode = None; P, W, dl = [], [], set()
    for l in L:
        t = l.split()
        if not t or t[0].startswith('#'): continue
        if t[0] in ('x_scale', 'y_scale', 'z_scale'): i = 'xyz'.index(t[0][0]); sc[i] = abs(V[int(t[1])][i] - V[int(t[2])][i]) / float(t[3])
        elif t[0] == 'verts': mode = 'v'
        elif t[0] == 'delete_verts': mode = 'd'
        elif mode == 'v' and t[0].isdigit() and len(t) in (1, 9):
            if len(t) == 1: P.append(V[int(t[0])]); W.append(BW[int(t[0])])
            else: i = [int(x) for x in t[:3]]; w = np.array([float(x) for x in t[3:6]]); P.append(w @ V[i] + np.array([float(x) for x in t[6:]]) * sc); w = np.abs(w); W.append(w @ BW[i] / w.sum())
        elif mode == 'd':
            q = ' '.join(t).replace(' - ', '-').split()
            for x in q:
                if '-' in x: a, b = x.split('-'); dl.update(range(int(a), int(b) + 1))
                elif x.isdigit(): dl.add(int(x))
        elif not t[0].isdigit(): mode = mode if mode == 'd' else None if t[0] in ('weights',) else mode
    tx = [x for x in os.listdir(d) if x.endswith('diffuse.png') or (kind == 'eyebrows' and x.endswith('.png'))]; ao = [x for x in os.listdir(d) if x.endswith('_ao.png')]
    return dict(v=np.array(P), w=np.array(W), f=[(a, b) for _, a, b in f], vt=vt, tex=os.path.join(d, tx[0]) if tx else None, ao=os.path.join(d, ao[0]) if ao else None, dl=dl)

# ── cast ── e: face, m: extra build targets, cell colours for plain cloth
CAST = [
 dict(n='man_shirt', g='male', e='caucasian', h=1.80, skin='young_caucasian_male', wear=['male_casualsuit01'], shoes='shoes01', hair='short04', eye='brown'),
 dict(n='man_suit', g='male', e='asian', h=1.76, skin='middleage_asian_male', wear=['male_elegantsuit01'], shoes='shoes03', hair='short02', eye='brown'),
 dict(n='man_casual', g='male', e='african', h=1.83, skin='young_african_male', wear=['male_casualsuit05'], shoes='shoes06', hair='short03', eye='brown', tone=(1.55, 1.42, 1.32)),
 dict(n='man_kandura', g='male', e='caucasian', h=1.77, skin='middleage_caucasian_male', robe='kandura', shoes='shoes01', hair=None, eye='brown', tone=(.90, .79, .69)),
 dict(n='woman_casual', g='female', e='caucasian', h=1.68, skin='young_caucasian_female', wear=['female_casualsuit01'], shirt=(.86, .83, .77), shoes='shoes05', hair='ponytail01', eye='brown'),
 dict(n='woman_dress', g='female', e='african', h=1.70, skin='young_african_female', wear=['female_elegantsuit01'], shoes='shoes03', hair='bob02', hairtone=(.20, .13, .10), eye='brown', tone=(1.55, 1.40, 1.28)),
 dict(n='woman_abaya', g='female', e='caucasian', h=1.66, skin='young_caucasian_female2', robe='abaya', shoes='shoes03', hair=None, eye='brown', tone=(.97, .90, .84)),
 dict(n='woman_top', g='female', e='asian', h=1.64, skin='young_asian_female', wear=['female_casualsuit01'], shirt=(.62, .30, .22), shoes='shoes01', hair='long01', eye='brown'),
]
GYM = os.environ.get('SET') == 'gym' # three people for the gym (gym.min.bin): bare arms and legs, so more skin; their moves come from gait.gym
# top / bottom: colour, how far the brightness of the cloth may differ, lower edge of the cloth (share of the way hip → knee; the crop top ends above the hip)
if GYM: CAST = [
 dict(n='gym_run', g='male', e='african', h=1.82, skin='young_african_male', wear=['male_casualsuit06'], top=((.36, .37, .39), .93, 1.05), low=((.30, .31, .33), .8, 1.12), hem=.80, crop=None, shoes='shoes06', hair='short04', hairtone=(.55, .5, .5), eye='brown', tone=(1.55, 1.42, 1.32)),
 dict(n='gym_walk', g='female', e='caucasian', h=1.70, skin='young_caucasian_female', wear=['female_sportsuit01'], top=((.30, .27, .31), .8, 1.15), low=((.88, .13, .05), .9, 1.08), hem=.30, crop=1.25, shoes='shoes05', hair='ponytail01', eye='brown', tone=(.98, .88, .78)),
 dict(n='gym_lunge', g='male', e='caucasian', h=1.79, skin='young_caucasian_male', wear=['male_casualsuit06'], top=((.80, .81, .82), .93, 1.05), low=((.09, .10, .12), .8, 1.12), hem=.72, crop=None, shoes='shoes05', hair='short04', eye='brown', sleeves=1, tone=(.97, .90, .82)),
]
ATW, ATH = (1536, 768) if GYM else (2048, 2048); atlas = np.zeros((ATH, ATW, 4), np.float32); atlas[..., :3] = .5
def image(p):
    im = bpy.data.images.load(p); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)
IMG = {}
def shirt(tex, col): # plain knit shirt in one colour: the logo panel comes from the same cut without print
    a = image(tex); b = image(os.path.join(SY, 'clothes', 'female_sportsuit01', 'female_sportsuit01_diffuse.png')); H, W = a.shape[:2]; b = b[(np.linspace(0, b.shape[0] - 1, H)).astype(int)][:, (np.linspace(0, b.shape[1] - 1, W)).astype(int)]; m = np.zeros((H, W), bool); m[int(H * .565):] = True; m[int(H * .14):, int(W * .725):] = True; a[int(H * .565):] = b[int(H * .565):]
    l = a[..., :3] @ np.array([.3, .4, .3]); o = a[..., 0] > a[..., 2] + .15; k = np.where(o, .92, np.clip(l / np.median(l[m & ~o & (l < .6)]), .5, 1.25)); a[m, :3] = np.clip(k[m][:, None] * np.array(col), 0, 1); k_ = tex + str(col); IMG[k_] = a; return k_
def shrink(a, w, h): # area average
    H, W = a.shape[:2]; ys = np.linspace(0, H, h + 1).astype(int); xs = np.linspace(0, W, w + 1).astype(int); ys[1:] = np.maximum(ys[1:], ys[:-1] + 1); xs[1:] = np.maximum(xs[1:], xs[:-1] + 1)
    p = a.copy(); p[..., :3] = p[..., :3] ** 2.2 * np.maximum(p[..., 3:], 1e-3); c = np.add.reduceat(np.add.reduceat(p, np.minimum(ys[:-1], H - 1), 0), np.minimum(xs[:-1], W - 1), 1); n = (np.diff(np.append(np.minimum(ys[:-1], H - 1), H))[:, None] * np.diff(np.append(np.minimum(xs[:-1], W - 1), W))[None])[..., None]; c = c / n; al = c[..., 3:]; c[..., :3] = (c[..., :3] / np.maximum(al, 1e-3)) ** (1 / 2.2); return np.clip(c, 0, 1)
def cell(uv, tex, box, ao=None, tone=None, opaque=True):
    x, y, w, h = box; lo, hi = np.clip(uv.min(0), 0, 1), np.clip(uv.max(0), 0, 1); m = (hi - lo) * .01 + .001; lo, hi = np.maximum(lo - m, 0), np.minimum(hi + m, 1); a = IMG.get(tex)
    if a is None: a = IMG[tex] = image(tex)
    H, W = a.shape[:2]; c = a[int(lo[1] * H):max(int(lo[1] * H) + 2, math.ceil(hi[1] * H)), int(lo[0] * W):max(int(lo[0] * W) + 2, math.ceil(hi[0] * W))]; c = shrink(c, w, h) if c.shape[0] >= h and c.shape[1] >= w else c[(np.linspace(0, c.shape[0] - 1, h)).astype(int)][:, (np.linspace(0, c.shape[1] - 1, w)).astype(int)].copy()
    if ao: b = image(ao); H, W = b.shape[:2]; b = b[int(lo[1] * H):math.ceil(hi[1] * H), int(lo[0] * W):math.ceil(hi[0] * W)]; b = shrink(b, w, h) if b.shape[0] >= h and b.shape[1] >= w else np.ones((h, w, 4)); c[..., :3] *= .35 + .65 * b[..., :3]
    if tone is not None: c[..., :3] = np.clip(c[..., :3] * np.array(tone), 0, 1)
    if opaque: c[..., 3] = 1
    atlas[y:y + h, x:x + w] = c; q = np.clip((uv - lo) / (hi - lo), 0, 1); return np.stack([(x + .5 + q[:, 0] * (w - 1)) / ATW, (y + .5 + q[:, 1] * (h - 1)) / ATH], 1)
def swatch(col, box):
    x, y, w, h = box; n = rng.normal(0, .012, (h, w, 1)); atlas[y:y + h, x:x + w, :3] = np.clip(np.array(col) + n, 0, 1); atlas[y:y + h, x:x + w, 3] = 1; return np.array([(x + w / 2) / ATW, (y + h / 2) / ATH]), np.array([(w - 4) / 2 / ATW, (h - 4) / 2 / ATH])

# ── robe and head cloth ──
def robe(V, kind):
    vs = {}; P, W, F = [], [], []
    hipy, kneey = joint(V, 'upperleg01.L____head')[1], joint(V, 'lowerleg01.L____head')[1]; floor = V[:13380, 1].min(); ank = joint(V, 'foot.L____head')[1]; armI = [BI[b + s] for b in ('uarm', 'farm', 'hand') for s in 'LR']; topw = joint(V, 'spine03____head')[1]
    arm = BW[:, armI].sum(1); legs = BW[:, [BI[b + s] for b in ('thigh', 'shin', 'foot', 'toe') for s in 'LR']].sum(1); hand = BW[:, [BI['handL'], BI['handR']]].sum(1)
    tf = [f for g, f, _ in BF if g == 'helper-tights' and all(V[i, 1] > hipy - .2 or arm[i] > .5 for i in f) and all(hand[i] < .75 for i in f) and all(BW[i, BI['head']] < .5 for i in f)]; sf = [f for g, f, _ in BF if g == 'helper-skirt']
    N = np.zeros_like(V)
    for f in tf + sf: a = np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]]); N[f] += a / (np.linalg.norm(a) + 1e-9)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    cx = joint(V, 'spine04____head'); sy = V[sorted({i for f in sf for i in f}), 1]; s0, s1 = sy.min(), sy.max(); hem = ank - (.25 if kind == 'kandura' else .45); wide = (1.72, 1.36) if kind == 'kandura' else (1.80, 1.52)
    for F0, sk in ((tf, 0), (sf, 1)):
        for f in F0:
            o = []
            for i in f:
                k = (i, sk)
                if k not in vs:
                    p = V[i].copy(); w = BW[i].copy(); a = arm[i]
                    p += N[i] * (.07 + .17 * a * (.45 + .55 * min(1, max(0, BW[i, BI['farmL']] + BW[i, BI['farmR']]))) if not sk else .1)
                    if sk: p[1] = hem + (p[1] - s0) / (s1 - s0) * (s1 - hem)
                    if a < .3 and p[1] < topw + 1.2: # hangs straight from the chest instead of following the waist
                        d = np.array([p[0] - cx[0], p[2] - cx[2]]); r = np.hypot(*d) + 1e-6; u = d / r; dn = max(0, min(1, (topw + 1.2 - p[1]) / (1.4 if kind == 'kandura' else 1.0))); dn = dn * dn * (3 - 2 * dn); t = max(0, min(1, (hipy - p[1]) / (hipy - hem))); e = 1 / math.hypot(u[0] / (wide[0] * (1 + (.16 if kind == 'kandura' else .34) * t)), u[1] / (wide[1] * (1 + (.50 if kind == 'kandura' else .62) * t))); th = math.atan2(u[1], u[0]); e *= 1 + .035 * t * (math.sin(th * 7 + 1) + .6 * math.sin(th * 11 + 2.2)); q = max(e, r + .03 if not sk else 0) * dn + r * (1 - dn); p[0] = cx[0] + u[0] * q; p[2] = cx[2] + u[1] * q
                    if sk:
                        t = max(0, min(1, (hipy + .6 - p[1]) / (hipy - kneey))); t = t * t * (3 - 2 * t); l = 1 / (1 + math.exp(-(p[0] - cx[0]) * 1.5)); b = max(0, min(1, (kneey + .6 - p[1]) / (kneey - hem))) * .55; w = np.zeros(NB); w[BI['root']] = 1 - .8 * t
                        for s, q in (('L', l), ('R', 1 - l)): w[BI['thigh' + s]] = .8 * t * q * (1 - b); w[BI['shin' + s]] = .8 * t * q * b
                    vs[k] = len(P); P.append(p); W.append(w)
                o.append(vs[k])
            F.append(o)
    # the cloth hangs straight down from the widest part of the chest and back, then widens evenly into the skirt
    P = np.array(P); sk_ = np.array([k[1] == 1 for k in vs]); body = np.array([arm[k[0]] for k in vs]) < .3; c0 = cx[[0, 2]]; d = P[:, [0, 2]] - c0; r = np.hypot(*d.T); th = np.arctan2(d[:, 1], d[:, 0]); y = P[:, 1]; T = ~sk_ & body; yc = topw + 1.5; ti = (T & (np.abs(y - yc) < 1.1)).nonzero()[0]; top = y[sk_].max(); near = lambda a, t: np.abs((a - t + math.pi) % (2 * math.pi) - math.pi)
    hang = np.array([(lambda n: np.sort(r[n])[-max(1, len(n) // 3):].mean() if len(n) else 0)(ti[near(th[ti], t) < .28]) for t in np.linspace(-math.pi, math.pi, 72, endpoint=False)]); hang = sum(np.roll(hang, k) for k in (-2, -1, 0, 1, 2)) / 5; R_ = lambda t: np.interp(t, np.linspace(-math.pi, math.pi, 73), np.append(hang, hang[0]))
    for i in np.nonzero(sk_ | body & (y < yc) & (y > hipy - .5))[0]:
        h = R_(th[i]); a = min(1, max(0, yc - y[i]) / .8); q = max(r[i], r[i] + (h - r[i]) * a * a * (3 - 2 * a))
        if sk_[i]: b = min(1, max(0, (top - y[i]) / 4.5)); b = b * b * (3 - 2 * b); q = min(r[i], h + .06) * (1 - b) + r[i] * b
        elif y[i] < top + .4: q = min(q, h + .02)
        P[i, [0, 2]] = c0 + d[i] / max(r[i], 1e-6) * q
    return P, np.array(W), F
def scarf(V, open_, brow, chin, hem, off, hv):
    # surface around the head: rows from the crown down, columns by angle from the face (0 = front)
    H = V[hv]; top = H[:, 1].max(); c = np.array([0, 0, (H[H[:, 1] > brow, 2].max() + H[H[:, 1] > brow, 2].min()) / 2]); nc = 40; th = np.linspace(-math.pi, math.pi, nc, endpoint=False); ang = np.arctan2(H[:, 0], H[:, 2] - c[2]); rad = np.hypot(H[:, 0], H[:, 2] - c[2])
    def ring(y):
        r = np.array([max([.05] + list(rad[(np.abs(H[:, 1] - y) < .16) & (np.abs((ang - t + math.pi) % (2 * math.pi) - math.pi) < .22)])) for t in th]); return (r + np.roll(r, 1) + np.roll(r, -1)) / 3
    ys = [top + off, top + off * .9 - .06, top - .22, top - .55, (top + brow) / 2 - .1, brow]; n = 7; low = list(np.linspace(brow, hem, n + 1)[1:]); P, W, F = [], [], []; R = []
    for k, y in enumerate(ys + low):
        if k == 0: r = np.full(nc, .02)
        elif k == 1: r = np.full(nc, .42)
        else: r = ring(min(y, top - .12)) + off
        if y < brow - .01: q = (brow - y) / (brow - hem); r = np.maximum(r, R[5] * (1 - .12 * math.sin(min(1, q * 1.6) * math.pi)) if y > chin else 0); r = np.minimum(r, 1.35 + 1.5 * q ** 2); r *= 1 + .02 * np.sin(th * 9 + 1) * q; g = max(0, (chin - y) / max(.1, chin - hem)); g = g * g * (3 - 2 * g); el = 1 / np.hypot(np.sin(th) / 1.95, np.cos(th) / 1.22); r = np.where(y < chin, .92 * (1 - g) + el * g, r) if y < chin else r
        R.append(r); dy = np.where(np.abs(th) > 2, -.5 * max(0, (chin - y)) * .8, 0)
        for j in range(nc): P.append([math.sin(th[j]) * r[j], y + dy[j], c[2] + math.cos(th[j]) * r[j]]); q = max(0, min(1, (chin - y) / 1.2)); w = np.zeros(NB); w[BI['head']] = 1 - q; w[BI['chest']] = q; W.append(w)
    for k in range(len(ys + low) - 1):
        for j in range(nc):
            m = th[j] + math.pi / nc; y = (ys + low)[k + 1]
            if y < brow - .01 and (abs(m) < open_[0] and y > chin - .02 or open_[1] and abs(m) < .45): continue
            a, b = k * nc + j, k * nc + (j + 1) % nc; F.append([a, a + nc, b + nc, b])
    P = np.array(P); return P, np.array(W), F, (R[5], brow, c, th)

# ── walk: see gait.py (motion capture put on these bodies) ──
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import gait; NF = gait.NF

def mono(tex, col, lo, hi, key): # one plain colour that keeps the folds of the cloth
    a = image(tex); l = a[..., :3] @ np.array([.3, .4, .3]); H, W = l.shape; m = slice(int(H * .60), H) if key == 'top' else slice(0, int(H * .55)); q = l[m]; o = a[m][..., 3] > .5; k = np.clip(l / max(.02, np.median(q[o & (q < .97) & (q > .03)])), lo, hi); a[..., :3] = np.clip(k[..., None] * np.array(col), 0, 1); a[..., 3] = 1; n = tex + key + str(col); IMG[n] = a; return n
def bmesh_(name, P, W, F, UV, tris, cards=False, cut=None, arm=None): # Blender mesh with bone groups, simplified to a triangle budget
    me = bpy.data.meshes.new(name); me.from_pydata([(p[0], -p[2], p[1]) for p in P], [], F); ul = me.uv_layers.new(name='uv'); ul.data.foreach_set('uv', np.concatenate([np.asarray(u, float).reshape(-1) for u in UV])); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    for b in range(NB):
        i = np.nonzero(W[:, b] > .004)[0]
        if len(i): g = o.vertex_groups.new(name=BONES[b]); [g.add([int(k)], float(W[k, b]), 'REPLACE') for k in i]
    if cut is not None or arm: # everything below this height is cut away in a straight line
        import bmesh; b = bmesh.new(); b.from_mesh(me); bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=(0, 0, cut), plane_no=(0, 0, 1), clear_inner=True) if cut else None
        for sg in ((1, -1) if arm else ()): # no sleeves: a clean cut round the shoulder
            dv = b.verts.layers.deform.active; ai = {o.vertex_groups[q + t].index for q in ('uarm', 'farm', 'hand') for t in 'LR' if q + t in o.vertex_groups}; aw = lambda v: sum(w for k, w in v[dv].items() if k in ai)
            g = [f for f in b.faces if f.calc_center_median().x * sg > 0 and np.mean([aw(v) for v in f.verts]) > .34]; bmesh.ops.bisect_plane(b, geom=g + list({e for f in g for e in f.edges}) + list({v for f in g for v in f.verts}), plane_co=(arm[0] * sg, 0, arm[1]), plane_no=(sg * .92, 0, -.39), clear_outer=True)
        b.to_mesh(me); b.free()
    nt = sum(len(p.vertices) - 2 for p in me.polygons)
    if nt > tris * 1.05: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / nt; m.use_collapse_triangulate = True; bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.modifier_apply(modifier='d'); o.select_set(False)
    return o
def read(o, flag):
    me = o.data; me.calc_loop_triangles(); n = len(me.vertices); co = np.empty(n * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); L = np.empty(len(me.loop_triangles) * 3, int); me.loop_triangles.foreach_get('loops', L); lv = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', lv); uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); no = np.empty(n * 3); me.vertices.foreach_get('normal', no); no = no.reshape(-1, 3)
    W = np.zeros((n, NB)); gi = [BI[g.name] for g in o.vertex_groups]
    for v in me.vertices:
        for g in v.groups: W[v.index, gi[g.group]] = g.weight
    key = {}; idx = []; src = []; us = []
    for l in L:
        k = (lv[l], round(uv[l, 0] * 4096), round(uv[l, 1] * 4096))
        if k not in key: key[k] = len(src); src.append(lv[l]); us.append(uv[l])
        idx.append(key[k])
    src = np.array(src); q = np.argsort(-W[src], 1)[:, :4]; w = np.take_along_axis(W[src], q, 1); w /= w.sum(1, keepdims=True) + 1e-9; z = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    return dict(p=z(co[src]), n=z(no[src]), u=np.array(us), j=q, w=w, f=np.full(len(src), flag), i=np.array(idx))
def merge(l):
    o = {}; b = 0; I = []
    for m in l: I.append(m['i'] + b); b += len(m['p'])
    for k in 'pnujwf': o[k] = np.concatenate([m[k] for m in l])
    o['i'] = np.concatenate(I); return o
RES = []
for ci, C in enumerate(CAST):
    if ONLY and C['n'] not in ONLY: continue
    V = BV.copy(); g = C['g']; target(V, f"{C['e']}-{g}-young"); 
    for m in C.get('m', []): target(V, *m)
    target(V, f'universal-{g}-young-averagemuscle-averageweight'); fl = V[:13380, 1].min(); sc = C['h'] / (V[:13380, 1].max() - fl); V[:, 1] -= fl; ox, oy = (ci % 4) * 512, (ci // 4) * 1024; CUT = {}; box = lambda x, y, w, h: (ox + x, oy + y, w, h); parts = []; dl = set()
    dom = BW.argmax(1); isH = np.isin(dom, [BI['head'], BI['neck']]); extra = []
    if 'robe' in C:
        kan = C['robe'] == 'kandura'; P, W, F = robe(V, C['robe']); col = (.93, .92, .89) if kan else (.045, .043, .05); uc, ud = swatch(col, box(0, 0, 128, 128)); parts.append(('robe', P, W, F, [[uc + ud * np.array([math.sin(P[i][0] * 2), math.sin(P[i][1])]) * .8 for i in f] for f in F], 2600, 1))
        hv = [i for i in range(13380) if isH[i]]; brow = V[SK['joints']['eye.L____head']][:, 1].mean() + .52; chin = V[hv][V[hv][:, 2] > .9][:, 1].min() if len(hv) else 0; chin = joint(V, 'jaw____tail')[1] - .12 if 'jaw____tail' in SK['joints'] else chin; sh = joint(V, 'upperarm01.L____head')[1]
        P, W, F, band = scarf(V, (1.02, True) if kan else (.80, False), brow, chin, sh - (1.15 if kan else .55), .10, hv); uc, ud = swatch((.95, .94, .92) if kan else (.07, .066, .075), box(128, 0, 64, 64)); parts.append(('scarf', P, W, F, [[uc + ud * np.array([math.sin(P[i][0] * 3), math.sin(P[i][1] * 2)]) * .8 for i in f] for f in F], 900, 2))
        if kan: # agal: two black cords
            r, y, c, th = band; P, W, F = [], [], []; nc = len(th)
            for q in range(2):
                b = len(P)
                for j in range(nc):
                    for a in range(6): e = a / 6 * 2 * math.pi; rr = r[j] + .05 + .065 * math.cos(e); P.append([math.sin(th[j]) * rr, y + .16 + q * .13 + .065 * math.sin(e) + .10 * (1 - math.cos(th[j])) * -.5, c[2] + math.cos(th[j]) * rr]); w = np.zeros(NB); w[BI['head']] = 1; W.append(w)
                for j in range(nc):
                    for a in range(6): k, l = b + j * 6, b + (j + 1) % nc * 6; F.append([k + a, l + a, l + (a + 1) % 6, k + (a + 1) % 6])
            uc, _ = swatch((.03, .03, .03), box(192, 0, 32, 32)); parts.append(('agal', np.array(P), np.array(W), F, [[uc] * 4 for f in F], 700, 2))
        keep = np.isin(dom, [BI['head'], BI['neck']] + [BI[b + s] for b in ('hand', 'foot', 'toe') for s in 'LR']) | (BW[:, BI['shinL']] + BW[:, BI['shinR']] > .5) & (V[:, 1] < 1.6); dl |= set(np.nonzero(~keep)[0])
    if GYM:
        c = cloth('clothes', C['wear'][0], V); hy, ky = joint(V, 'upperleg01.L____head')[1], joint(V, 'lowerleg01.L____head')[1]; hem = hy + (ky - hy) * C['hem']; arms = BW[:, [BI[b + s] for b in ('uarm', 'farm', 'hand') for s in 'LR']].sum(1); legw = BW[:, [BI[b + s] for b in ('thigh', 'shin', 'foot', 'toe') for s in 'LR']].sum(1); crop = hy + C['crop'] if C['crop'] else None
        # the two garments are separate pieces of one mesh: found by walking along the faces
        up = np.arange(len(c['v']))
        def root_(i):
            while up[i] != i: up[i] = up[up[i]]; i = up[i]
            return i
        for f, _ in c['f']:
            for i in f[1:]: up[root_(i)] = root_(f[0])
        comp = np.array([root_(i) for i in range(len(up))]); mean = {r: c['v'][comp == r, 1].mean() for r in set(comp)}; isl = lambda f: mean[comp[f[0]]] < hy + .3
        SH = joint(V, 'upperarm01.L____head')
        keep = (legw > .5) & (V[:, 1] < hem + .7) | (arms > (.55 if C.get('sleeves') else .06)) | (np.abs(V[:, 1] - crop) < 1.6 if crop else False); dl |= {i for i in c['dl'] if not keep[i]}
        for nm, pick, bx, n in (('top', lambda f: not isl(f), box(0, 0, 256, 256), 1300), ('low', isl, box(256, 0, 256, 256), 1100)):
            F = [q for q in c['f'] if pick(q[0])]; v = c['v'].copy(); ids = np.array(sorted({i for f, _ in F for i in f})); nrm = np.zeros_like(v)
            for f, _ in F: a = np.cross(v[f[1]] - v[f[0]], v[f[2]] - v[f[0]]); nrm[f] += a
            nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-9; v += nrm * (.04 + .13 * np.clip((hy + 1.6 - v[:, 1]) / 1.4, 0, 1)[:, None] if nm == 'top' else .05 + .13 * np.clip((hy - v[:, 1]) / (hy - hem), 0, 1)[:, None] * (C['g'] == 'male'))
            col, lo, hi = C[nm]; uu = c['vt'][[k for _, u in F for k in u]]; q = cell(uu, mono(c['tex'], col, lo, hi, nm), bx); UV = []; k = 0
            for f, _ in F: UV.append(q[k:k + len(f)]); k += len(f)
            print(C['n'], nm, len(F), 'faces', v[ids, 1].min().round(2), v[ids, 1].max().round(2), 'hem', round(hem, 2), 'hip', round(hy, 2)); parts.append((nm, v, c['w'], [f for f, _ in F], UV, n, 1)); CUT[nm] = hem if nm == 'low' else crop
    for i, w in enumerate([] if GYM else C.get('wear', [])): c = cloth('clothes', w, V); dl |= c['dl']; c['tex'] = shirt(c['tex'], C['shirt']) if 'shirt' in C else c['tex']; extra.append(('cloth', c, box(0, 0, 512, 512), 2300, 1, True))
    if C.get('shoes'): c = cloth('clothes', C['shoes'], V); dl |= c['dl']; extra.append(('shoes', c, box(256, 256, 128, 128) if GYM else box(128, 768, 128, 128), 700 if GYM else 420, 0, True))
    if C.get('hair'): c = cloth('hair', C['hair'], V); extra.append(('hair', c, box(256, 512, 256, 256), 1500, 3, False))
    c = cloth('eyebrows', 'eyebrow001' if g == 'male' else 'eyebrow006', V); extra.append(('brow', c, box(320, 384, 96, 64) if GYM else box(320, 768, 96, 64), 60, 3, False)); c = cloth('eyes', 'low-poly', V); c['tex'] = os.path.join(SY, 'eyes', 'materials', C['eye'] + '_eye.png'); extra.append(('eyes', c, box(256, 384, 64, 64) if GYM else box(256, 768, 64, 64), 120, 0, True))
    skin = next(os.path.join(SY, 'skins', C['skin'], x) for x in os.listdir(os.path.join(SY, 'skins', C['skin'])) if x.endswith('.png'))
    for nm, sel, bx, n in (('face', True, box(0, 512, 256, 256), 1700), ('skin', False, box(0, 256, 256, 256) if GYM else box(0, 768, 128, 128), 3000 if GYM else 900)):
        F = [(f, u) for gg, f, u in BF if gg == 'body' and not any(i in dl for i in f) and all(isH[i] for i in f) == sel]
        if not F: continue
        ids = sorted({i for f, _ in F for i in f}); mp = {i: k for k, i in enumerate(ids)}; uu = BT[[k for _, u in F for k in u]]; q = cell(uu, skin, bx, tone=C.get('tone')); UV = []; k = 0
        for f, _ in F: UV.append(q[k:k + len(f)]); k += len(f)
        parts.append((nm, V[ids], BW[ids], [[mp[i] for i in f] for f, _ in F], UV, n, 0))
    for nm, c, bx, n, flag, op in extra:
        q = cell(c['vt'][[k for _, u in c['f'] for k in u]], c['tex'], bx, c['ao'] if nm == 'cloth' else None, C.get('hairtone') if nm == 'hair' else None, op); UV = []; k = 0
        for f, _ in c['f']: UV.append(q[k:k + len(f)]); k += len(f)
        parts.append((nm, c['v'], c['w'], [f for f, _ in c['f']], UV, n, flag))
    near, far = [], []; T = {}
    for nm, P, W, F, UV, n, flag in parts:
        P = np.asarray(P) * sc; o = bmesh_(C['n'] + '_' + nm, P, W, F, UV, n, cut=CUT[nm] * sc if CUT.get(nm) else None, arm=(SH[0] * sc + .012, SH[1] * sc) if nm == 'top' and not C.get('sleeves') else None); m = read(o, flag); near.append(m); T[nm] = len(m['i']) // 3
        if nm not in ('brow', 'eyes') and not GYM: k = {'robe': 260, 'cloth': 330, 'face': 90, 'skin': 70, 'hair': 130, 'shoes': 50, 'scarf': 110, 'agal': 40}[nm]; f = bmesh_('far', P, W, F, UV, k); far.append(read(f, flag)); bpy.data.objects.remove(f)
    J = {b: joint(V, JO[b] + '____head') * sc for b in BONES}; low = [i for i in range(len(near)) if parts[i][0] in ('shoes', 'skin')]; m = merge([near[i] for i in low]); W = np.zeros((len(m['p']), NB)); np.put_along_axis(W, m['j'], m['w'], 1); s = m['p'][:, 1] < .12; np.savez(os.path.join(OUT, 'body_' + C['n']), J=np.array([J[b] for b in BONES]), b=BONES, p=m['p'][s], w=W[s]); M, st = (gait.gym if GYM else gait.walk)(C['n'], J, (m['p'][s], W[s]))
    RES.append((C['n'], merge(near), merge(far) if far else None, M, st)); print(C['n'], T, 'near', len(RES[-1][1]['i']) // 3, 'far', len(RES[-1][2]['i']) // 3 if far else 0, 'stride %.2f m' % st, flush=True)
np.save(os.path.join(OUT, 'atlas.npy'), (atlas[::-1] * 255 + .5).astype(np.uint8)); im = bpy.data.images.new('atlas', ATW, ATH, alpha=True); im.pixels.foreach_set(atlas.reshape(-1)); im.filepath_raw = os.path.join(OUT, 'atlas.png'); im.file_format = 'PNG'; im.save()
head, blob, off = [], [], 0
def put(a, t):
    global off
    b = np.ascontiguousarray(a, t).tobytes(); b += b'\0' * (-len(b) % 4); blob.append(b); r = [off, int(np.size(a))]; off += len(b); return r
for n, a, b, M, st in RES: head.append(dict(n=n, stride=round(float(st), 3), bones=put(M, np.float32), near={k: put(a[k], np.uint32 if k in 'ij' else np.float32) for k in 'pnujwfi'}, **({'far': {k: put(b[k], np.uint32 if k in 'ij' else np.float32) for k in 'pnujwfi'}} if b else {})))
open(os.path.join(OUT, 'people.raw'), 'wb').write(b''.join(blob)); json.dump(dict(frames=NF, bones=NB, atlas=[ATW, ATH], people=head), open(os.path.join(OUT, 'people.json'), 'w'))
# ── the same people as a Blender file: textured meshes on an animated armature ──
from mathutils import Matrix
mat = bpy.data.materials.new('people'); mat.use_nodes = True; nt = mat.node_tree; tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = im; bs = nt.nodes['Principled BSDF']; bs.inputs['Roughness'].default_value = .75; nt.links.new(tx.outputs['Color'], bs.inputs['Base Color']); nt.links.new(tx.outputs['Alpha'], bs.inputs['Alpha']); X = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1.]])
for k, (n, a, b, M, st) in enumerate(RES):
    C = next(c for c in CAST if c['n'] == n); V = BV.copy(); target(V, f"{C['e']}-{C['g']}-young"); fl = V[:13380, 1].min(); sc = C['h'] / (V[:13380, 1].max() - fl); V[:, 1] -= fl; ar = bpy.data.armatures.new(n); ao = bpy.data.objects.new(n, ar); bpy.context.scene.collection.objects.link(ao); bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
    for q in BONES: j = joint(V, JO[q] + '____head') * sc; ch = [c for c in BONES if PAR[c] == q]; e = joint(V, JO[ch[0]] + '____head') * sc if ch else j + (np.array([0, .18, 0]) if q == 'head' else np.array([0, -.08, .04])); eb = ar.edit_bones.new(q); eb.head = (j[0], -j[2], j[1]); eb.tail = (e[0], -e[2], e[1] + 1e-3); eb.parent = ar.edit_bones[PAR[q]] if PAR[q] else None
    bpy.ops.object.mode_set(mode='OBJECT'); loc = {q: np.array(ar.bones[q].matrix_local) for q in BONES}
    for f in range(NF + 1):
        ps = {q: X @ np.vstack([M[f % NF, i], [0, 0, 0, 1]]) @ X.T @ loc[q] for i, q in enumerate(BONES)}
        for q in BONES: p = PAR[q]; bs_ = np.linalg.inv((ps[p] @ np.linalg.inv(loc[p]) if p else np.eye(4)) @ loc[q]) @ ps[q]; pb = ao.pose.bones[q]; pb.matrix_basis = Matrix(bs_.tolist()); pb.keyframe_insert('rotation_quaternion', frame=f + 1); pb.keyframe_insert('location', frame=f + 1)
    for o in [o for o in bpy.data.objects if o.name.startswith(n + '_')]: o.data.materials.append(mat); o.parent = ao; m = o.modifiers.new('rig', 'ARMATURE'); m.object = ao
    ao.location = ((k - (len(RES) - 1) / 2) * 1.0, 0, 0)
S = bpy.context.scene; S.frame_start, S.frame_end = 1, NF; im.pack(); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'gym.blend' if GYM else 'people.blend'), compress=True)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = len(RES) * 1.0; S.render.engine = 'BLENDER_WORKBENCH'; S.display.shading.light = 'STUDIO'; S.display.shading.color_type = 'TEXTURE'; S.render.resolution_x, S.render.resolution_y = 1800, int(1800 * 2.0 / len(RES)); S.world = bpy.data.worlds.new('w'); S.render.film_transparent = False
for i, (fr, a) in enumerate(((1, 0), (9, 1.0), (17, math.pi), (25, 1.57), (37, 1.57))): S.frame_set(fr); [setattr(o, 'rotation_euler', (0, 0, a)) for o in bpy.data.objects if o.type == 'ARMATURE']; cam.location = (0, -20, .92); cam.rotation_euler = (math.pi / 2, 0, 0); S.render.filepath = os.path.join(OUT, f'view{i}.png'); bpy.ops.render.render(write_still=True)
