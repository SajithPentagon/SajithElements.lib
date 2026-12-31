# Real walks for the people: one stride of a motion-capture recording (walks/*.bvh, mocap.cs.cmu.edu) put on a MakeHuman body.
# Body, arms and head follow the recording; legs are solved so that every foot stands still on the ground while it carries weight.
import os, numpy as np
NF = 48; FINE = 192; HERE = os.path.dirname(os.path.abspath(__file__))
# recording, length of the steps (robes: shorter), distance of the arms from the body
WHO = dict(man_shirt=('35_01', 1, .15), man_suit=('39_01', .9, .17), man_casual=('02_01', 1, .16), man_kandura=('12_01', .92, .24), woman_casual=('38_01', .97, .14), woman_dress=('16_15', .95, .14), woman_abaya=('06_01', .9, .24), woman_top=('43_01', .92, .14), gym_walk=('38_01', .97, .17))
def load(p):
    T = open(p).read().split('MOTION'); n, par, off, ch, st = [], [], [], [], []; cur = None
    for l in T[0].split('\n'):
        t = l.split()
        if not t: continue
        if t[0] in ('ROOT', 'JOINT'): n.append(t[1]); par.append(st[-1] if st else -1); off.append(None); ch.append(None); cur = len(n) - 1
        elif t[0] == 'End': cur = st[-1]
        elif t[0] == '{': st.append(cur)
        elif t[0] == '}': st.pop()
        elif t[0] == 'OFFSET' and off[st[-1]] is None: off[st[-1]] = [float(x) for x in t[1:]]
        elif t[0] == 'CHANNELS': ch[st[-1]] = t[2:]
    L = [l for l in T[1].split('\n') if l.strip()]; ft = float(L[1].split()[-1]); d = np.array([[float(x) for x in l.split()] for l in L[3:]]); N = len(d); off = np.array(off); G = np.zeros((N, len(n), 3, 3)); P = np.zeros((N, len(n), 3)); k = 0
    for j in range(len(n)):
        R = np.tile(np.eye(3), (N, 1, 1)); t = np.tile(off[j], (N, 1))
        for c in ch[j]:
            i = 'XYZ'.index(c[0])
            if c[1:] == 'position': t[:, i] = d[:, k] if par[j] < 0 else t[:, i]
            else: R = R @ rot(np.radians(d[:, k]), i)
            k += 1
        G[:, j] = R if par[j] < 0 else G[:, par[j]] @ R; P[:, j] = t if par[j] < 0 else P[:, par[j]] + np.einsum('nab,nb->na', G[:, par[j]], t)
    return n, off, G, P, ft
def rot(a, i): # turn about axis i, one matrix per angle
    a = np.atleast_1d(a); R = np.zeros((len(a), 3, 3)); j, k = (i + 1) % 3, (i + 2) % 3; R[:, i, i] = 1; R[:, j, j] = R[:, k, k] = np.cos(a); R[:, k, j] = np.sin(a); R[:, j, k] = -np.sin(a); return R
R1 = lambda deg, i: rot(np.radians(deg), i)[0]; unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12); tr = lambda R: np.swapaxes(R, -1, -2)
def ortho(R): u, _, v = np.linalg.svd(R); return u @ v
def align(a, b): # shortest turn from a to b
    a, b = np.broadcast_arrays(unit(np.asarray(a, float)), unit(np.asarray(b, float))); v = np.cross(a, b); c = (a * b).sum(-1)[..., None, None]; K = np.zeros(v.shape[:-1] + (3, 3)); K[..., 0, 1], K[..., 0, 2], K[..., 1, 2] = -v[..., 2], v[..., 1], -v[..., 0]; K -= tr(K); return np.eye(3) + K + K @ K / (1 + c)
def frame(d, x): y = -unit(d); x = unit(x - (x * y).sum(-1, keepdims=True) * y); return np.stack([x, y, np.cross(x, y)], -1)
def logm(R): c = np.clip((np.trace(R) - 1) / 2, -1, 1); a = np.arccos(c); return np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]]) * (.5 if a < 1e-5 else a / (2 * np.sin(a)))
def expm(v): # one matrix per row of v
    a = np.linalg.norm(v, axis=1)[:, None, None] + 1e-12; K = np.zeros((len(v), 3, 3)); K[:, 0, 1], K[:, 0, 2], K[:, 1, 2] = -v[:, 2], v[:, 1], -v[:, 0]; K -= tr(K); K = K / a; return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
def blur(x, s): # smooth along a closed cycle, s in samples
    n = len(x); f = np.fft.fftfreq(n) * 2 * np.pi; return np.fft.ifft(np.fft.fft(x, axis=0) * np.exp(-.5 * (f * s) ** 2).reshape((n,) + (1,) * (x.ndim - 1)), axis=0).real
def stride(name): # best closed stride of a recording, walking towards +Z, left heel strike first
    n, off, G, P, ft = load(os.path.join(os.environ.get('WALKS', os.path.join(HERE, 'walks')), name + '.bvh')); I = n.index; leg = np.linalg.norm(off[I('LeftLeg')]) + np.linalg.norm(off[I('LeftFoot')]); w = max(3, int(.03 / ft)); g = np.exp(-.5 * (np.arange(-w, w + 1) / (w / 2)) ** 2); g /= g.sum(); sm = lambda x: np.apply_along_axis(lambda c: np.convolve(np.pad(c, w, 'edge'), g, 'valid'), 0, x)
    P = sm(P); G = ortho(sm(G)); go = P[-1, 0] - P[0, 0]; Y = R1(-np.degrees(np.arctan2(go[0], go[2])), 1); P = P @ Y.T; G = Y @ G; fw = P[:, I('LeftFoot'), 2] - P[:, 0, 2]; pk = [i for i in range(w, len(fw) - w) if fw[i] == fw[max(0, i - 30):i + 31].max() and fw[i] > .25 * leg]; best = None; B = P - P[:, :1]
    for a, b in zip(pk, pk[1:]):
        if not .8 < (b - a) * ft < 1.6: continue
        e = np.linalg.norm(B[a] - B[b], axis=1).mean() / leg + 12 * np.linalg.norm((B[a + 2] - B[a - 2]) - (B[b + 2] - B[b - 2]), axis=1).mean() / leg / 4
        if best is None or e < best[0]: best = (e, a, b)
    return closed(n, off, G, P, ft, leg, *best)
def closed(n, off, G, P, ft, leg, e, a, b): # frames a … b of a recording as one closed cycle
    u = np.arange(FINE) / FINE; x = a + u * (b - a); i = x.astype(int); f = x - i; go = P[b, 0] - P[a, 0]; Y = R1(-np.degrees(np.arctan2(go[0], go[2])), 1); P = P @ Y.T; G = Y @ G; p = P[i] * (1 - f)[:, None, None] + P[i + 1] * f[:, None, None]; r = ortho(G[i] * (1 - f)[:, None, None, None] + G[i + 1] * f[:, None, None, None]); go = P[b, 0] - P[a, 0]
    for j in range(len(n)): E = logm(G[a, j] @ G[b, j].T); r[:, j] = expm((u - .5)[:, None] * E[None]) @ r[:, j]; p[:, j] -= (u - .5)[:, None] * (P[b, j] - P[a, j] - go) # both ends meet
    p -= u[:, None, None] * go; p[..., [0, 2]] -= p[:, :1, [0, 2]].mean(0); return dict(n=n, off=off, G=r, P=p, T=(b - a) * ft, L=go[2], leg=leg, err=e)
def walk(who, J, soles, info=None):
    name, kst, abd = WHO[who]; S = stride(name); I = S['n'].index; G = lambda b: S['G'][:, I(b)]; robe = kst < .93 and abd > .2; d = lambda a, b: J[b] - J[a]; BN = [b for b in J]; Lt, Ls = np.linalg.norm(d('thighL', 'shinL')), np.linalg.norm(d('shinL', 'footL')); k = (Lt + Ls) / S['leg']; P = S['P'] * k; L = S['L'] * k * kst; u = np.arange(FINE) / FINE; R = {}
    def dev(b, R0, amt=1.): D = G(b) @ ortho(G(b).mean(0)).T; D = D if amt == 1 else expm(np.array([logm(m) for m in D]) * amt); return D @ R0
    R['root'] = dev('Hips', np.eye(3)); R['spine'] = dev('Spine', R1(1, 0)); R['chest'] = dev('Spine1', R1(2.5, 0)); R['neck'] = dev('Neck1', R1(2, 0)); R['head'] = dev('Head', R1(0, 0), .8)
    A, yaw = {}, {}
    for s, sg, nm in (('L', 1, 'Left'), ('R', -1, 'Right')):
        R['clav' + s] = R['chest'] @ R1(-5 * sg, 2); ua = G(nm + 'Arm') @ unit(S['off'][I(nm + 'ForeArm')]); fa = G(nm + 'ForeArm') @ unit(S['off'][I(nm + 'Hand')])
        for v, t in ((ua, abd), (fa, abd * .45)): # keep the swing, set how far the arm hangs from the body
            m = unit(v.mean(0)); q = np.arcsin(t) - np.arctan2(m[0] * sg, -m[1]); v[:] = v @ R1(np.degrees(q) * sg, 2).T
        hang = align(d('uarm' + s, 'farm' + s), [.12 * sg, -1, 0]); R['uarm' + s] = align([.12 * sg, -1, 0], ua) @ hang; R['farm' + s] = align([.12 * sg, -1, 0], fa) @ align(d('farm' + s, 'hand' + s), [.12 * sg, -1, 0]); R['hand' + s] = R['farm' + s] @ R1(4, 0)
        # foot: heel strike, flat, roll over the toes as recorded; level while flat
        ph = 0 if s == 'L' else int(np.argmax(P[:, I('RightFoot'), 2] - P[:, 0, 2])); F = G(nm + 'Foot'); flat = [(ph + i) % FINE for i in range(int(.14 * FINE), int(.32 * FINE))]; Rm = ortho(F[flat].mean(0)); y = np.degrees(np.arctan2(Rm[0, 2], Rm[2, 2])) * sg; R['foot' + s] = F @ Rm.T @ R1(np.clip(y, 3, 9) * sg, 1); yaw[s] = ph
        a = P[:, I(nm + 'Foot')].copy(); a[:, 2] *= kst; low = a[flat, 1].mean(); a[:, 1] += J['foot' + s][1] - low; x0 = a[flat, 0].mean(); a[:, 0] += np.clip(x0 * sg, .055 if not robe else .07, .10) * sg - x0; A[s] = a; R['low' + s] = low
    rp = J['root'] + np.c_[P[:, 0, 0], np.zeros(FINE), P[:, 0, 2]]; low = (R.pop('lowL') + R.pop('lowR')) / 2; hj = (P[:, I('LeftUpLeg')] + P[:, I('RightUpLeg')]) / 2; rp[:, 1] = hj[:, 1] - low + (J['footL'][1] + J['footR'][1]) / 2; rp -= np.einsum('nab,b->na', R['root'], (J['thighL'] + J['thighR']) / 2 - J['root']) * [0, 1, 0]; hip = lambda s: rp + np.einsum('nab,b->na', R['root'], J['thigh' + s] - J['root'])
    sv, sw = soles; ix = {b: i for i, b in enumerate(BN)}; side = {s: sw[:, [ix['foot' + s], ix['toe' + s], ix['shin' + s]]].sum(1) > .5 for s in 'LR'}; rep = {}
    # weight on the foot: from heel strike until the toes leave the ground
    con = {}
    for s, nm in (('L', 'Left'), ('R', 'Right')):
        vz = lambda q: (np.roll(q, -1, 0) - np.roll(q, 1, 0)) / 2 * FINE / S['T']; ank, toe = P[:, I(nm + 'Foot')], P[:, I(nm + 'ToeBase')]; sp = lambda q: np.hypot(vz(q)[:, 2] + S['L'] * k / S['T'], vz(q)[:, 1]); c = (np.minimum(sp(ank), sp(toe)) < .45); st = [i for i in range(FINE) if c[i]]; i = (yaw[s] + int(.2 * FINE)) % FINE; a = b = i
        while c[(a - 1) % FINE] and i - a < FINE * .4: a -= 1
        while c[(b + 1) % FINE] and b - i < FINE * .6: b += 1
        con[s] = (a, b)
    def legs():
        for s, sg in (('L', 1), ('R', -1)):
            h = hip(s); v = A[s] - h; l = np.linalg.norm(v, axis=1); m = np.minimum(l, (Lt + Ls) * .9985); e = unit(v); nm = 'Left' if s == 'L' else 'Right'; pole = G(nm + 'UpLeg') @ [0, 0, 1.]; pole = pole * [.55, 1, 1]; pole = unit(pole - (pole * e).sum(1, keepdims=True) * e); ca = np.clip((Lt ** 2 + m ** 2 - Ls ** 2) / (2 * Lt * m), -1, 1); kn = h + e * (Lt * ca)[:, None] + pole * (Lt * np.sqrt(1 - ca ** 2))[:, None]; ak = h + e * m[:, None]; hx = np.cross(pole, e); X = np.array([1., 0, 0])
            R['thigh' + s] = frame(kn - h, hx) @ frame(d('thigh' + s, 'shin' + s), X).T; R['shin' + s] = frame(ak - kn, hx) @ frame(d('shin' + s, 'foot' + s), X).T; R['_a' + s] = ak; R['_k' + s] = np.degrees(np.arccos(np.clip((unit(kn - h) * unit(ak - kn)).sum(1), -1, 1)))
            a, b = con[s]; t = np.arange(FINE); w = np.clip(1 - np.minimum((t - b) % FINE, (a - t) % FINE) / (.10 * FINE), 0, 1); w[[i % FINE for i in range(a, b + 1)]] = 1; F = R['foot' + s]; pit = np.degrees(np.arcsin(np.clip(-F[:, 1, 2], -1, 1))); w = w * w * (3 - 2 * w); bend = np.maximum(0, pit - 4) * w; bend = blur(np.minimum(bend, 48), 2.0); R['toe' + s] = F @ rot(np.radians(-bend), 0)
    def pose(): # matrix per bone and sample
        Q = {'root': rp}; PAR = dict(spine='root', chest='spine', neck='chest', head='neck', **{b + s: p for s in 'LR' for b, p in (('clav', 'chest'), ('uarm', 'clav' + s), ('farm', 'uarm' + s), ('hand', 'farm' + s), ('thigh', 'root'), ('shin', 'thigh' + s), ('foot', 'shin' + s), ('toe', 'foot' + s))}); M = np.zeros((FINE, len(BN), 3, 4))
        for i, b in enumerate(BN):
            if b != 'root': p = PAR[b]; Q[b] = Q[p] + np.einsum('nab,b->na', R[p], J[b] - J[p])
            M[:, i, :, :3] = R[b]; M[:, i, :, 3] = Q[b] - R[b] @ J[b]
        return M
    skin = lambda M, s: np.einsum('vb,nbij,vj->nvi', sw[side[s]], M, np.c_[sv[side[s]], np.ones(side[s].sum())]); go = L / FINE
    def height(): # as high as the legs allow: the knee is almost straight once per step
        q = [np.percentile(np.linalg.norm(A[s] - hip(s), axis=1)[[i % FINE for i in range(con[s][0], con[s][0] + int(.45 * FINE))]], 99) for s in 'LR']; rp[:, 1] -= max(np.mean(q) - (Lt + Ls) * .9978, max(q) - (Lt + Ls) * .999)
    for it in range(7): # stand on the ground, no slipping
        height() if it < 5 else 0; legs(); M = pose()
        for s in 'LR':
            v = skin(M, s); a, b = con[s]; ids = np.array([i % FINE for i in range(a, b + 1)]); lo = v[..., 1].min(1); dy = np.zeros(FINE); dy[ids] = -lo[ids]; m = FINE - len(ids); air = np.array([i % FINE for i in range(b + 1, b + 1 + m)]); q = (np.arange(m) + 1) / (m + 1); dy[air] = dy[ids[-1]] * (1 - q) + dy[ids[0]] * q; c = np.zeros((FINE, 2)); acc = np.zeros(2)
            for i, j in zip(ids[:-1], ids[1:]): w = np.exp(-(v[i, :, 1] + v[j, :, 1] - lo[i] - lo[j]) / .006); acc = acc - ((v[j][:, [0, 2]] - v[i][:, [0, 2]]) * w[:, None]).sum(0) / w.sum() - [0, go]; c[j] = acc
            c -= c[ids[len(ids) // 3]] * np.isin(np.arange(FINE), ids)[:, None]; c[air] = c[ids[-1]] * (1 - q)[:, None] + c[ids[0]] * q[:, None]; h = 4 * q * (1 - q); dy[air] += np.maximum(0, np.max(np.maximum(0, .012 * np.minimum(1, h * 2) - lo[air] - dy[air])) * h); A[s][:, 1] += dy; A[s][:, [0, 2]] += c; A[s] = blur(A[s], .8 if it < 6 else 0)
    legs(); M = pose()
    if info is not None:
        for s in 'LR':
            v = skin(M, s); a, b = con[s]; ids = [i % FINE for i in range(a, b + 1)]; lo = v[..., 1].min(1); sl = []
            for i, j in zip(ids[:-1], ids[1:]): w = np.exp(-(v[i, :, 1] + v[j, :, 1] - lo[i] - lo[j]) / .006); sl.append(np.hypot(*(((v[j][:, [0, 2]] - v[i][:, [0, 2]]) * w[:, None]).sum(0) / w.sum() + [0, go])))
            info['foot' + s] = dict(stance=round(len(ids) / FINE, 2), slip_mm=round(1000 * sum(sl), 1), y_mm=[round(1000 * lo[ids].min(), 1), round(1000 * lo[ids].max(), 1)], swing_low_mm=round(1000 * lo.min(), 1), knee=[round(float(R['_k' + s].min())), round(float(R['_k' + s].max()))], miss_mm=round(1000 * np.linalg.norm(A[s] - R['_a' + s], axis=1).max(), 1))
        info.update(T=round(S['T'], 2), L=round(L, 3), v=round(L / S['T'], 2), err=round(S['err'], 3), bob_mm=round(1000 * np.ptp(rp[:, 1])), sway_mm=round(1000 * np.ptp(rp[:, 0])))
    out = M[::FINE // NF].copy()
    # one more pose for people who stand: weight on one leg, arms hanging
    keep = {b: R[b] for b in R}; one = lambda m: np.tile(m, (FINE, 1, 1)); wide = .10 if robe else .085; rp = np.tile(J['root'] + [.018, 0, 0], (FINE, 1))
    for b, m in dict(root=R1(-1.6, 2), spine=R1(.6, 2) @ R1(1, 0), chest=R1(1.2, 2) @ R1(2, 0), neck=R1(4, 1), head=R1(7, 1) @ R1(2, 0)).items(): R[b] = one(m)
    for s, sg in (('L', 1), ('R', -1)):
        R['clav' + s] = one(R1(-6 * sg, 2)); hang = align(d('uarm' + s, 'farm' + s), [.12 * sg, -1, 0]); R['uarm' + s] = one(align([.12 * sg, -1, 0], [abd * sg, -1, -.03]) @ hang); R['farm' + s] = one(align(d('farm' + s, 'hand' + s), [abd * .4 * sg, -1, .16 if s == 'L' else .24])); R['hand' + s] = one(R['farm' + s][0] @ R1(4, 0)); f = 6 if s == 'L' else 15; R['foot' + s] = one(R1(f * sg, 1)); R['toe' + s] = R['foot' + s]; A[s] = np.tile([wide * sg + .004, J['foot' + s][1], J['foot' + s][2] + (0 if s == 'L' else .05)], (FINE, 1))
    rp[:, 1] -= max(np.linalg.norm(A[s] - hip(s), axis=1)[0] for s in 'LR') - (Lt + Ls) * .997; t = {s: R['toe' + s] for s in 'LR'}; legs(); R.update({'toe' + s: t[s] for s in 'LR'}); m = pose()[0]; m[:, 1, 3] -= min(skin(m[None], s)[..., 1].min() for s in 'LR');
    # and one for people who sit (seat 45 cm above the floor), hands forward as on a steering wheel
    rp = np.tile([J['root'][0], .45 + .10 + J['root'][1] - J['thighL'][1], J['root'][2]], (FINE, 1))
    for b, q in dict(root=R1(-8, 0), spine=R1(-2, 0), chest=R1(4, 0), neck=R1(5, 0), head=R1(2, 0)).items(): R[b] = one(q)
    for s, sg in (('L', 1), ('R', -1)):
        R['clav' + s] = one(R1(3, 0) @ R1(-5 * sg, 2)); R['uarm' + s] = one(align(d('uarm' + s, 'farm' + s), [.16 * sg, -1, .62])); R['farm' + s] = one(align(d('farm' + s, 'hand' + s), [-.10 * sg, .02, 1])); R['hand' + s] = one(R['farm' + s][0] @ R1(8, 0)); R['foot' + s] = one(R1(9 * sg, 1)); R['toe' + s] = R['foot' + s]; A[s] = np.tile([.13 * sg, J['foot' + s][1], J['thigh' + s][2] + Lt * .96], (FINE, 1))
    t = {s: R['toe' + s] for s in 'LR'}; legs(); R.update({'toe' + s: t[s] for s in 'LR'}); sit = pose()[0]; return np.concatenate([out, m[None], sit[None]]), L
# ── gym ── a run and a walk on the treadmills (recorded) and lunges.  returns the poses and the seconds of one round
def gym(who, J, soles):
    if who == 'gym_walk': info = {}; M, _ = walk(who, J, soles, info); print(who, info); return M, info['T']
    BN = list(J); ix = {b: i for i, b in enumerate(BN)}; d = lambda a, b: J[b] - J[a]; Lt, Ls = np.linalg.norm(d('thighL', 'shinL')), np.linalg.norm(d('shinL', 'footL')); R, A, Po = {}, {}, {}; one = lambda m: np.tile(m, (FINE, 1, 1)); u = np.arange(FINE) / FINE; sv, sw = soles; side = {s: sw[:, [ix['foot' + s], ix['toe' + s], ix['shin' + s]]].sum(1) > .5 for s in 'LR'}; rp = np.tile(J['root'], (FINE, 1)); X = np.array([1., 0, 0])
    PAR = dict(spine='root', chest='spine', neck='chest', head='neck', **{b + s: p for s in 'LR' for b, p in (('clav', 'chest'), ('uarm', 'clav' + s), ('farm', 'uarm' + s), ('hand', 'farm' + s), ('thigh', 'root'), ('shin', 'thigh' + s), ('foot', 'shin' + s), ('toe', 'foot' + s))})
    hip = lambda s: rp + np.einsum('nab,b->na', R['root'], J['thigh' + s] - J['root'])
    def arm(s, ua, fa, tw=0): # upper arm and forearm along these directions
        sg = 1 if s == 'L' else -1; ua, fa = np.broadcast_to(ua, (FINE, 3)), np.broadcast_to(fa, (FINE, 3)); h0 = np.array([.12 * sg, -1, 0]); R['uarm' + s] = align(h0, ua) @ align(d('uarm' + s, 'farm' + s), h0); q = R['uarm' + s] @ unit(d('farm' + s, 'hand' + s)); R['farm' + s] = align(q, fa) @ R['uarm' + s]; R['hand' + s] = R['farm' + s] @ R1(tw, 0)
    def pose():
        for s in 'LR':
            h = hip(s); v = A[s] - h; l = np.linalg.norm(v, axis=1); m = np.minimum(l, (Lt + Ls) * .9985); e = unit(v); p = unit(Po[s] - (Po[s] * e).sum(1, keepdims=True) * e); ca = np.clip((Lt ** 2 + m ** 2 - Ls ** 2) / (2 * Lt * m), -1, 1); kn = h + e * (Lt * ca)[:, None] + p * (Lt * np.sqrt(1 - ca ** 2))[:, None]; ak = h + e * m[:, None]; hx = np.cross(p, e); R['thigh' + s] = frame(kn - h, hx) @ frame(d('thigh' + s, 'shin' + s), X).T; R['shin' + s] = frame(ak - kn, hx) @ frame(d('shin' + s, 'foot' + s), X).T
        Q = {'root': rp}; M = np.zeros((FINE, len(BN), 3, 4))
        for i, b in enumerate(BN):
            if b != 'root': p = PAR[b]; Q[b] = Q[p] + np.einsum('nab,b->na', R[p], J[b] - J[p])
            M[:, i, :, :3] = R[b]; M[:, i, :, 3] = Q[b] - R[b] @ J[b]
        return M
    low = lambda M, s: np.einsum('vb,nbij,vj->nvi', sw[side[s]], M, np.c_[sv[side[s]], np.ones(side[s].sum())])[..., 1].min(1); wav = lambda f, p=0: np.sin(2 * np.pi * (f * u + p)); turn = lambda a, i: rot(np.radians(a), i)
    for s, sg in (('L', 1), ('R', -1)): R['clav' + s] = one(R1(-5 * sg, 2)); Po[s] = np.tile([.10 * sg, 0, 1.], (FINE, 1)); R['foot' + s] = R['toe' + s] = one(R1(7 * sg, 1)); A[s] = np.tile([.09 * sg, J['foot' + s][1], J['foot' + s][2]], (FINE, 1))
    if who == 'gym_run':
        n, off, G, P, ft = load(os.path.join(os.environ.get('WALKS', os.path.join(HERE, 'walks')), '16_35.bvh')); I = n.index; leg = np.linalg.norm(off[I('LeftLeg')]) + np.linalg.norm(off[I('LeftFoot')]); go = P[120, 0] - P[23, 0]; Y = R1(-np.degrees(np.arctan2(go[0], go[2])), 1); S = closed(n, off, Y @ G, P @ Y.T, ft, leg, 0, 23, 120); g = lambda b: S['G'][:, I(b)]; k = (Lt + Ls) / leg; P = S['P'] * k; T = S['T']
        dev = lambda b, R0, m=1.: expm(np.array([logm(q) for q in g(b) @ ortho(g(b).mean(0)).T]) * m) @ R0
        R['root'] = dev('Hips', R1(6, 0)); R['spine'] = dev('Spine', R1(7, 0)); R['chest'] = dev('Spine1', R1(8, 0)); R['neck'] = dev('Neck1', R1(3, 0), .6); R['head'] = dev('Head', R1(1, 0), .5); fl = []
        for s, sg, nm in (('L', 1, 'Left'), ('R', -1, 'Right')):
            ua, fa = g(nm + 'Arm') @ unit(S['off'][I(nm + 'ForeArm')]), g(nm + 'ForeArm') @ unit(S['off'][I(nm + 'Hand')]); m = unit(ua.mean(0)); q = np.arcsin(.24) - np.arctan2(m[0] * sg, -m[1]); T_ = R1(np.degrees(q) * sg, 2).T; arm(s, ua @ T_, fa @ T_)
            a = P[:, I(nm + 'Foot')].copy(); t = P[:, I(nm + 'ToeBase')]; h = a[:, 1] + t[:, 1]; flat = np.argsort(h)[:int(.12 * FINE)]; F = g(nm + 'Foot'); Rm = ortho(F[flat].mean(0)); R['foot' + s] = F @ Rm.T @ R1(5 * sg, 1); fl.append(a[flat, 1].mean()); a[:, 1] += J['foot' + s][1] - fl[-1]; a[:, 0] += np.clip(a[flat, 0].mean() * sg, .05, .08) * sg - a[flat, 0].mean(); A[s] = a; Po[s] = g(nm + 'UpLeg') @ [0, 0, 1.] * [.5, 1, 1]
            pit = np.degrees(np.arcsin(np.clip(-R['foot' + s][:, 1, 2], -1, 1))); w = np.clip(1.4 - (t[:, 1] - t[:, 1].min()) / .05, 0, 1); R['toe' + s] = R['foot' + s] @ turn(-blur(np.clip(pit - 4, 0, 45) * w, 2), 0)
        hj = (P[:, I('LeftUpLeg')] + P[:, I('RightUpLeg')]) / 2; rp = J['root'] + np.c_[P[:, 0, 0], np.zeros(FINE), P[:, 0, 2]]; rp[:, 1] = hj[:, 1] - np.mean(fl) + (J['footL'][1] + J['footR'][1]) / 2 - (R['root'] @ ((J['thighL'] + J['thighR']) / 2 - J['root']))[:, 1]
        for _ in range(4):
            M = pose()
            for s in 'LR': A[s][:, 1] += blur(np.maximum(0, -low(M, s)), 2)
    else: # lunges: left foot in front, the right one on its toes
        T = 3.2; q = .5 - .5 * np.cos(2 * np.pi * np.clip((u - .04) / .86, 0, 1)); q = q ** .85; z0 = J['footL'][2]; A['L'] = np.tile([.10, J['footL'][1], z0 + .46], (FINE, 1)); toe = np.array([-.10, J['toeR'][1], z0 - .40 + J['toeR'][2] - J['footR'][2]]); th = 30 + 32 * q; F = turn(th, 0); R['footR'] = F; R['toeR'] = one(np.eye(3)); A['R'] = toe + np.einsum('nab,b->na', F, J['footR'] - J['toeR']); R['footL'] = R['toeL'] = one(R1(4, 1))
        lean = 4 + 7 * q; R['root'] = turn(lean, 0); R['spine'] = turn(lean, 0); R['chest'] = turn(lean + 2, 0); R['neck'] = turn(5 + 2 * q, 0); R['head'] = turn(3 + 2 * q, 0); hi = J['thighL'][1]; rp = J['root'] + np.c_[np.zeros(FINE), -.10 - .36 * q, .02 + .03 * q]
        rp[:, 1] -= np.maximum(0, max(np.linalg.norm(A[s] - hip(s), axis=1)[0] for s in 'LR') - (Lt + Ls) * .985)
        for s, sg in (('L', 1), ('R', -1)): arm(s, unit(np.c_[.30 * sg * np.ones(FINE), -np.ones(FINE), .10 + .28 * q]), unit(np.c_[-.42 * sg * np.ones(FINE), .55 * np.ones(FINE), .75 * np.ones(FINE)]), 5)
        M = pose(); M[:, :, 1, 3] -= min(low(M, s).min() for s in 'LR')
    print(who, 'round %.2f s' % T, 'lowest sole of each foot in mm', {s: [round(1000 * low(M, s).min()), round(1000 * low(M, s).max())] for s in 'LR'}); o = M[::FINE // NF]; return np.concatenate([o, o[:1], o[:1]]), T
