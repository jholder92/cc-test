"""Finer clothes, hands and shoes for the iPhone game: the same figure and the same wardrobe as people.py, cut and sewn properly.

Cloth creases where it is squeezed and hangs where it isn't. Every seam is cut into the mesh, and each point knows how
far it is from the nearest one and what it is woven from, so the phone can draw the stitching and the weave itself.
Run with:  GYM_DETAIL=5 GYM_MODELS=<folder> python blender/build.py tailor[:tops | limbs]"""
from people import *
import people, sys
JERSEY, RIB, TWILL, FLEECE, SLEEK, SHOE = 1, 2, 3, 4, 6, 7
FAR = .016                                   # seams further away than this don't matter
gauss = lambda x, w: np.exp(-(x / w) ** 2)

# ---------------------------------------------------------------- cloth
def crumple(*sets, hang=0., low=.88, high=1.22):
    """creases: (where, across which way, how far apart, how wide an area, how deep). Rounded puffs with sharp valleys between them,
    that wander, fade in and out and run into each other. `hang`: soft upright pleats below the chest"""
    def f(g):
        d = np.zeros(len(g))
        for n, (at, way, wave, reach, deep) in enumerate(sets):
            q = g - np.array(at); r2 = (q ** 2).sum(1); near = r2 < (reach * 2.4) ** 2
            if not near.any(): continue
            q = q[near]; w = np.array(way, float); w /= np.linalg.norm(w); o = np.cross(w, [.3, .5, .81]); o /= np.linalg.norm(o); m = np.cross(w, o); s, t, u = q @ w, q @ o, q @ m
            a = s / wave * math.pi + 1.1 * np.sin(t / wave * .9 + n) + .7 * np.sin(u / wave * 1.2 + 2 * n + s / wave * .6) + .35 * np.sin(t / wave * 2.7 + 1)
            on = .3 + .7 * smooth(.5 + .7 * np.sin(t / wave * .7 + s / wave * .45 + 1.7 * n) * np.cos(u / wave * .55 + n)); d[near] += 1.9 * deep * np.exp(-r2[near] / reach ** 2) * on * (.64 - np.abs(np.sin(a)) ** .75)
        if hang:
            az = np.arctan2(g[:, 0], g[:, 2]); k = smooth((high - g[:, 1]) / (high - low) * 1.1) * (np.abs(g[:, 0]) < .24); d += hang * k * (.8 * np.sin(az * 6 + 1.3 * np.sin(g[:, 1] * 11) + .6) + .6 * np.sin(az * 11 + 2 * np.sin(g[:, 1] * 7 + 1)))
        return d
    return f
class Patch(Mesh3):
    """a piece of cloth that lies on a sculpted shape, sewn on a few millimetres inside its edge. `quad`: its corners (x, y), going round"""
    def __init__(s, blobs, blend, quad, thick, color, fab, n=(16, 12), lift=0., face=1, sewn=.005, open_=(), sag=0.):
        a, b, c, d = (np.array(q, float) for q in quad); w, h = np.linalg.norm(a - b), np.linalg.norm(a - d); ramp = lambda L, k: np.unique(np.concatenate([[0, .0022 / L, sewn / L, 1 - sewn / L, 1 - .0022 / L, 1], np.linspace(2.2 * sewn / L, 1 - 2.2 * sewn / L, k - 3)]))
        us, vs = ramp(w, n[0]), ramp(h, n[1]); U, V = len(us) - 1, len(vs) - 1; Q = np.array([(a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v - np.array([0, sag * math.sin(u * math.pi) * (1 - v)]) for v in vs for u in us])
        z = np.linspace(.3, -.02, 260); g = np.stack([np.repeat(Q[:, 0], 260), np.repeat(Q[:, 1], 260), np.tile(z, len(Q)) * face], 1); f = field(g, blobs, blend).reshape(len(Q), -1) < 0; i = np.maximum(f.argmax(1), 1); z = z[i]
        G = np.stack([Q[:, 0], Q[:, 1], z * face], 1).reshape(V + 1, U + 1, 3)
        for _ in range(2): G[1:-1, 1:-1, 2] = (G[1:-1, 1:-1, 2] * 2 + G[:-2, 1:-1, 2] + G[2:, 1:-1, 2] + G[1:-1, :-2, 2] + G[1:-1, 2:, 2]) / 6
        N = np.cross(np.gradient(G, axis=1), np.gradient(G, axis=0)); N *= np.sign(N[..., 2:3]) * face; N /= np.linalg.norm(N, axis=2, keepdims=True)
        uu, vv = np.meshgrid(us, vs); side = np.minimum(np.minimum(uu, 1 - uu) * w, np.minimum(vv, 1 - vv) * h); rise = thick * (.55 + .45 * smooth(side / .003)) - .0016 * gauss(side - sewn, .0016)
        top, low = G + N * (rise + lift)[..., None], G + N * (lift - .003); k = lambda j, i: j * (U + 1) + i; m = (U + 1) * (V + 1); loop = [k(0, i) for i in range(U)] + [k(j, U) for j in range(V)] + [k(V, i) for i in range(U, 0, -1)] + [k(j, 0) for j in range(V, 0, -1)]
        super().__init__(np.concatenate([top.reshape(-1, 3), low.reshape(-1, 3)[loop]]), [(k(j, i), k(j, i + 1), k(j + 1, i + 1), k(j + 1, i)) for j in range(V) for i in range(U)] + [(loop[q], m + q, m + (q + 1) % len(loop), loop[(q + 1) % len(loop)]) for q in range(len(loop))], color)
        gap = np.abs(side - sewn)
        for e in open_: gap = np.where({'top': vv > 1 - 2.2 * sewn / h, 'side': np.minimum(uu, 1 - uu) * w < 2.2 * sewn}[e] & (side < sewn * 2), np.abs(side - sewn), gap)
        s.sew = np.concatenate([gap.reshape(-1), np.full(len(loop), FAR)]); s.fab = fab
class Cord(Mesh3):
    """a round cord, a lace, a rail of binding: smooth along a curve"""
    def __init__(s, pts, r, color, fab=JERSEY, n=10, segs=None, flat=1., up=(0, 0, 1)):
        P_ = np.array(pts, float); K = segs or len(P_) * 4; t = np.linspace(0, len(P_) - 1, K + 1); i = np.clip(t.astype(int), 0, len(P_) - 2); u = (t - i)[:, None]; pad = np.concatenate([[2 * P_[0] - P_[1]], P_, [2 * P_[-1] - P_[-2]]]); a, b, c, d = pad[i], pad[i + 1], pad[i + 2], pad[i + 3]
        C = .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3); R = np.interp(np.linspace(0, 1, K + 1), np.linspace(0, 1, len(np.atleast_1d(r))), np.atleast_1d(r)); T = np.gradient(C, axis=0); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9); v = []
        o = np.array(up, float)
        for c_, t_, r_ in zip(C, T, R): o = o - t_ * (o @ t_); o /= max(np.linalg.norm(o), 1e-9); q = np.cross(t_, o); v += [c_ + (q * math.cos(k / n * 6.28318) + o * math.sin(k / n * 6.28318) * flat) * r_ for k in range(n)]
        super().__init__(np.array(v), [(j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k) for j in range(K) for k in range(n)] + [tuple(range(n))[::-1], tuple(K * n + k for k in range(n))], color); s.fab = fab
class Band(Mesh3):
    """a ribbed cuff, collar or waistband: a strip of knit that goes right round, thick and soft, with fine upright ribs"""
    def __init__(s, at, rx, rz, tall, thick, color=TRIM, ribs=60, deep=.0009, R=None, tip=0., fab=RIB, lean=0., slack=0., hem=False):
        N = ribs * 2; prof = [(-.5, -.9), (-.5, .2), (-.36, 1), (0, 1.1), (.36, 1), (.5, .2), (.5, -.9)]; v = []; turn = np.array(R) if R is not None else np.array([[1, 0, 0], [0, math.cos(tip), -math.sin(tip)], [0, math.sin(tip), math.cos(tip)]])
        for y, o in prof:
            for i in range(N):
                a = i / N * 6.28318; n = np.array([math.cos(a) / rx, 0, math.sin(a) / rz]); n /= np.linalg.norm(n); wob = slack * math.sin(a * 5 + 1) * math.cos(a * 3)
                v.append(np.array(at, float) + turn @ (np.array([math.cos(a) * (rx + lean * y), y * tall + wob, math.sin(a) * (rz + lean * y)]) + n * (o * thick - (deep * (i % 2) if o > 0 else 0))))
        K = len(prof); super().__init__(np.array(v), [(j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i) for j in range(K - 1) for i in range(N)] + [((K - 1) * N + i, (K - 1) * N + (i + 1) % N, (i + 1) % N, i) for i in range(N)], color); s.fab = fab
        if hem: s.sew = np.array([min(FAR, (.5 - y) * tall) for y, o in prof for i in range(N)])        # turned up and stitched, like the bottom of a T-shirt
        s.shade = np.array([1 - (.2 if o > 0 else 0) * (i % 2) for y, o in prof for i in range(N)])

def slit(A, tri, d):
    """cuts every triangle that the line d = 0 passes through. `A`: arrays with one row per point; `d` is nan where the line isn't"""
    ok = np.isfinite(d); e = 2e-4; d = np.where(ok & (np.abs(d) < e), 0., d); t = d[tri]; hit = np.isfinite(t).all(1) & (t.min(1) < 0) & (t.max(1) > 0)
    if not hit.any(): return A, tri, d
    made, extra, new = {}, [], []; n = len(d)
    def at(a, b):
        k = (min(a, b), max(a, b))
        if k not in made: made[k] = n + len(extra); a, b = k; extra.append((a, b, d[a] / (d[a] - d[b])))
        return made[k]
    for x in tri[hit]:
        s = np.sign(d[x]).astype(int)
        if 0 in s: i = int(np.argmax(s == 0)); a, b, c = x[i], x[(i + 1) % 3], x[(i + 2) % 3]; m = at(b, c); new += [(a, b, m), (a, m, c)]; continue
        i = next(i for i in range(3) if s[i] != s[(i + 1) % 3] and s[i] != s[(i + 2) % 3]); a, b, c = x[i], x[(i + 1) % 3], x[(i + 2) % 3]; p, q = at(a, b), at(a, c); new += [(a, p, q), (p, b, c), (p, c, q)]
    a, b, u = (np.array(z) for z in zip(*extra)); a, b = a.astype(int), b.astype(int)
    A = {k: np.concatenate([v, v[a] * (1 - u) + v[b] * u if v.ndim == 1 else v[a] * (1 - u)[:, None] + v[b] * u[:, None]]) if k != 'cls' else np.concatenate([v, v[a]]) for k, v in A.items()}
    return A, np.concatenate([tri[~hit], np.array(new)]), np.concatenate([d, np.zeros(len(a))])

def sew(name, blobs, tris, cut=(), blend=.016, voxel=.0058, creases=None, W=None, arms=True, legs=False, reach=.12, edges=(), shells=(), seams=(), fab=JERSEY, dark=.45):
    reset(); hi = sculpt(blobs, voxel, blend, cut, creases); ob = lighter(hi, tris); bpy.data.objects.remove(hi); c0 = which(ob, blobs)
    for (bs, keep, *own), n in shells: h2 = sculpt(bs, voxel, blend, [*(own[0] if own else cut), Where(keep)]); o = lighter(h2, n); bpy.data.objects.remove(h2); c0 = np.concatenate([c0, which(o, bs)]); ob = join([ob, o])
    n0 = len(c0); parts = [solid(e) for e in edges]; size = [len(o.data.vertices) for o in parts]; cls = np.concatenate([c0] + [np.full(k, e.color) for k, e in zip(size, edges)])
    fabs = np.concatenate([np.full(n0, fab)] + [np.full(k, getattr(e, 'fab', fab)) for k, e in zip(size, edges)]).astype(float); gap = np.concatenate([np.full(n0, FAR)] + [getattr(e, 'sew', np.full(k, FAR)) for k, e in zip(size, edges)]); tone = np.concatenate([np.ones(n0)] + [getattr(e, 'shade', np.ones(k)) for k, e in zip(size, edges)])
    if parts: ob = join([ob] + parts)
    p = verts(ob); w = bones_of(ob, arms, legs) if W is None else W(p)
    if W is None:                                        # pockets, cords and hems move exactly as the cloth beneath them does
        for part in np.array_split(np.arange(n0, len(p)), max(1, (len(p) - n0) // 400)):
            if len(part): d = ((p[part][:, None] - p[None, :n0]) ** 2).sum(2); near = np.argpartition(d, 5, 1)[:, :5]; k = 1 / (np.take_along_axis(d, near, 1) + 1e-6); w[part] = (w[near] * k[:, :, None]).sum(1) / k.sum(1)[:, None]
    # ---- as in people.store: folds shade themselves, and the limbs swing back to hang at the sides
    cn = np.empty(len(ob.data.loops) * 3); ob.data.corner_normals.foreach_get('vector', cn); n = np.zeros((len(p), 3)); li = np.empty(len(ob.data.loops), np.int32); ob.data.loops.foreach_get('vertex_index', li); np.add.at(n, li, cn.reshape(-1, 3)[:, [0, 2, 1]]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    ao = (dark + (1 - dark) * occlusion(ob, reach, 48) ** .9) * tone; ob.data.calc_loop_triangles(); tri = np.array([t.vertices[:] for t in ob.data.loop_triangles])
    A = dict(p0=p, n=n, ao=ao, W=w, cls=cls, fab=fabs, gap=gap); A['own'] = (np.arange(len(p)) < n0).astype(float)
    for f in seams:
        d = np.where(A['own'] > .99, f(A['p0']), np.nan); A, tri, d = slit(A, tri, d); A['gap'] = np.minimum(A['gap'], np.where(np.isfinite(d), np.abs(d), FAR))
    p, n, W_ = A['p0'], A['n'], A['W']; o = np.argsort(-W_, 1)[:, :4]; w = np.take_along_axis(W_, o, 1); w[w < .02] = 0; w /= w.sum(1, keepdims=True); full = np.zeros_like(W_); np.put_along_axis(full, o, w, 1)
    M = np.tile(np.eye(3), (len(p), 1, 1)); T = np.zeros((len(p), 3))
    for bones, at, a, side in moves(arms, legs): k = full[:, bones].sum(1); c, s = math.cos(a * side), math.sin(a * side); R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]); M += k[:, None, None] * (R - np.eye(3)); T += k[:, None] * (at - R @ at)
    p = np.linalg.solve(M, (p - T)[:, :, None])[:, :, 0]; n = np.einsum('nji,nj->ni', M, n); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    if len(p) > 65535: raise SystemExit(f'{name}: too many points')
    lo, hi_ = p.min(0), p.max(0); b = lambda x: base64.b64encode(x.tobytes()).decode()
    MODELS[name] = dict(n=len(p), lo=[round(float(x), 5) for x in lo], hi=[round(float(x), 5) for x in hi_], p=b(np.round((p - lo) / (hi_ - lo) * 65535).astype('<u2')), m=b(np.round(n * 127).astype('i1')), c=b(np.stack([np.clip(np.round(A['ao'] * 200), 0, 255), A['cls']], 1).astype('u1')), i=b(tri.reshape(-1).astype('<u2')), b=b(o.astype('u1')), w=b(np.round(w * 255).astype('u1')), e=b(np.stack([np.round(np.clip(A['gap'] / FAR, 0, 1) * 255), A['fab']], 1).astype('u1')))
    print(f'{name}: {len(p)} points, {len(tri)} triangles', flush=True)
on = lambda d, where: np.where(where, d, np.nan)
def line(a, b, where=lambda g: True, face=1):
    """a straight seam seen from the front, from (x, y) to (x, y)"""
    a, b = np.array(a, float), np.array(b, float); t = (b - a) / np.linalg.norm(b - a); L = np.linalg.norm(b - a)
    def f(g): q = g[:, :2] - a; s = q @ t; return on(q[:, 0] * t[1] - q[:, 1] * t[0], (s > -.004) & (s < L + .004) & (g[:, 2] * face > 0) & where(g))
    return f

# ---------------------------------------------------------------- hands
def arm_shape():
    """a right arm and hand, hanging: knuckles, tendons and five separate fingers"""
    a, b, h = J['arm'], J['fore'], J['hand']; r = [(t, x * LIMB, z * LIMB) for t, x, z in ARM_R]; o = lambda x, y, z: h + np.array([x, y, z])
    blobs = [Both([Loft(a, b, [q for q in r if q[0] < 1] + [(1.02, .0425, .044)], SKIN), Loft(b, h, [(-.02, .0425, .044)] + [(t - 1, x, z) for t, x, z in r if t > 1] + [(1.07, .029, .036), (1.17, .02, .033)], SKIN)]), Blob(a + (.01, -.03, 0), (.044, .07, .052), SKIN), Blob(b + (.004, .004, -.03), (.02, .024, .019), SKIN), Blob(b + (.012, -.05, .014), (.036, .06, .034), SKIN),
             Blob(o(.0, .004, -.022), (.017, .015, .014), SKIN), Blob(o(-.001, -.038, .001), (.0185, .046, .038), SKIN), Blob(o(-.011, -.04, .024), (.0165, .031, .0175), SKIN), Blob(o(-.009, -.044, -.024), (.014, .03, .012), SKIN)]
    fr, nails, pads = [], [], []
    for f in range(4):
        z = .0325 - f * .0214; ln = (.95, 1.1, 1.02, .8)[f]; k = (.0093, .0096, .0093, .0082)[f]; sp = 1.05; m, d, t = o(.0005, -.111, z), o(-.002, -.112 - .0195 * ln, z * sp), o(-.0055, -.112 - .0365 * ln, z * sp)
        fr += [limb(o(.001, -.066, z * .97), m, k * 1.1, k * .98, SKIN), limb(m, d, k * .98, k * .92, SKIN), limb(d, t, k * .92, k * .84, SKIN), Blob(o(.004, -.069, z * .97), (k * 1.02, k * 1.05, k), SKIN), limb(o(.0075, -.012, z * .42), o(.0088, -.064, z * .95), .0052, .0066, SKIN)]
        nails.append((t + np.array([k * .62, .002, 0]), np.array([.93, -.36, 0]), k * .62, .0062)); pads.append((m, d, k))
    th = [limb(o(-.012, -.026, .033), o(-.0205, -.06, .0575), .0165, .0122, SKIN), limb(o(-.0205, -.06, .0575), o(-.0235, -.089, .069), .0122, .0098, SKIN), Blob(o(-.0205, -.06, .0575), (.0128, .012, .0128), SKIN)]
    tip = th[1].to; nails.append((tip + np.array([.0055, .0015, .0052]), np.array([.7, -.1, .7]), .0066, .0074))
    def W(p):
        w = np.zeros((len(p), 26)); y = p[:, 1]; elbow = smooth(((a[1] - y) / (a[1] - b[1]) - .86) / .28); wrist = smooth((h[1] + .012 - y) / .03); kn = smooth((h[1] - .066 - y) / .02); tp = smooth((h[1] - .104 - y) / .015)
        t = np.min([q.dist(p) for q in th], 0); f = np.min([q.dist(p) for q in fr], 0); d = smooth(.5 + (np.minimum(f, blobs[5].dist(p)) - t) / .012) * (y < h[1] - .02)
        w[:, ARM[1]] = 1 - elbow; w[:, FORE[1]] = elbow * (1 - wrist); w[:, HAND[1]] = wrist * (1 - kn); w[:, FING] = wrist * kn * (1 - tp); w[:, TIP] = wrist * kn * tp; w *= (1 - d)[:, None]; w[:, THUMB] = d; return w
    arm_shape.nails, arm_shape.pads = nails, pads; return blobs + fr + th, W
def knuckled(g):
    """creases over the finger joints, on a hanging right hand"""
    d = np.zeros(len(g))
    for m, e, k in arm_shape.pads:
        for j, c in enumerate((m, e)): q = g - c; d += .0011 * (gauss(q[:, 1], .0016) + .6 * gauss(np.abs(q[:, 1]) - .0045, .0013)) * gauss(q[:, 2], k * .85) * (q[:, 0] > 0)
    return d
def nail(at, out, half, tall):
    """a fingernail: a small curved shield that stands a little proud"""
    n = np.array(out, float); n /= np.linalg.norm(n); u = np.array([0, 1., 0]); u -= n * (u @ n); u /= np.linalg.norm(u); s = np.cross(u, n); v = []; U, V = 8, 8
    for j in range(V + 1):
        for i in range(U + 1): x, y = i / U * 2 - 1, j / V * 2 - 1; e = math.sqrt(max(0, 1 - abs(y) ** 5)); rim = max(abs(x), abs(y)) > .99; v.append(np.array(at) + s * x * half * (.86 + .14 * e) * (1 - .16 * max(0, y)) + u * (y * tall - x * x * .0016 * (1 if y < 0 else -1)) - n * (x * x * half * .5 + (.0022 if rim else 0)))
    m = Mesh3(np.array(v), [(j * (U + 1) + i, j * (U + 1) + i + 1, (j + 1) * (U + 1) + i + 1, (j + 1) * (U + 1) + i) for j in range(V) for i in range(U)], SKIN); m.shade = np.array([1.26 if j > 1 else 1.4 for j in range(V + 1) for i in range(U + 1)]); m.sheet = True; return m
people.arm_shape = arm_shape
def hand():
    blobs, W = arm_shape(); sew('arm', blobs, 1000, blend=.0034, voxel=.0028, W=W, arms=False, reach=.03, creases=knuckled, edges=[nail(*q) for q in arm_shape.nails], fab=0)

# ---------------------------------------------------------------- tops
at_arm = lambda u, s: armed(jt('arm', s) + (jt('fore', s) - jt('arm', s)) * u if u <= 1 else jt('fore', s) + (jt('hand', s) - jt('fore', s)) * (u - 1), s)
along = lambda s: (lambda v: v / np.linalg.norm(v))(at_arm(1, s) - at_arm(0, s))
lean = lambda a, s: np.array([[math.cos(a * s), -math.sin(a * s), 0], [math.sin(a * s), math.cos(a * s), 0], [0, 0, 1.]])
def tops():
    neckhole = Blob((0, 1.468, .004), (.086, .055, .084), 0); yoke = [limb((s * .085, 1.394, -.026), (s * .172, 1.366, -.03), .036, .037, TOP) for s in S2]
    pit = lambda d, l=.026: [((s * .15, 1.255, z), (s * .62, .8, 0), l, .085, d * k) for s in S2 for z, k in ((.07, 1), (-.09, .7))]; waist = lambda d: [((s * .1, .955, z), (s * .3, 1, .1), .027, .1, d) for s in S2 for z in (.09, -.11)]
    hips = lambda d: [((s * .15, .99, .01), (0, 1, s * .2), .024, .075, d) for s in S2]
    elbow = lambda d: [(at_arm(1, s), along(s), .021, .078, d) for s in S2] + [(at_arm(1.72, s), along(s), .017, .062, d) for s in S2] + [(at_arm(.45, s) + np.array([0, -.03, 0]), along(s), .026, .07, d * .55) for s in S2]
    hollow = Loft((0, .915, 0), (0, .82, 0), [(0, .15, .1), (.2, .178, .127), (.27, .184, .133), (.33, .26, .21), (1, .26, .21)]); hem = lambda c=TOP: Band((0, .893, -.001), .1965, .1475, .03, .0042, c, 32, 0, hem=True, fab=JERSEY); sides = lambda low=.0: [lambda g, s=s: on(g[:, 2] + .012, (g[:, 0] * s > .1) & (g[:, 1] < 1.235) & (g[:, 1] > low)) for s in S2]
    shoulders = [lambda g, s=s: on(g[:, 2] + .012, (g[:, 0] * s > .075) & (g[:, 0] * s < .176) & (g[:, 1] > 1.36)) for s in S2]; holes = [lambda g, s=s: on(g[:, 0] * s - .176 - .06 * (1.4 - g[:, 1]) ** 1.0 * (g[:, 1] < 1.4), (g[:, 1] > 1.23) & (np.abs(g[:, 0]) < .215)) for s in S2]
    hemline = lambda y: (lambda g: on(g[:, 1] - y, np.abs(g[:, 0]) < .25)); sleeve_end = lambda u, k=.02: [lambda g, s=s: on((g - at_arm(u, s)) @ along(s) + k, (g[:, 0] * s > .2)) for s in S2]
    neckband = Band((0, 1.4225, -.01), .08, .078, .023, .0052, tip=.13, ribs=48)
    # ---- a T-shirt with open sleeves and hems you could fold up
    slv = [(-.1, .036, .05), (.04, .054, .066), (.18, .068, .077), (.34, .079, .085), (.52, .085, .089), (.66, .088, .091)]
    bores = [Loft(at_arm(.45, s), at_arm(.85, s), [(0, .05, .052), (.3, .061, .063), (1, .066, .068)]) for s in S2]
    body = [trunk(.005, low=-.13)] + yoke
    sew('tee', body + [l for s in S2 for l in limb2('arm', s, slv, TOP)], 2100, [neckhole, hollow] + bores, edges=[neckband, hem()] + [Band(at_arm(.655, s), .0722, .0748, .024, .0034, TOP, 20, 0, R=lean(OPEN, s), hem=True, fab=JERSEY) for s in S2], creases=crumple(*pit(.0042), *waist(.0026), *hips(.003), *[(at_arm(.35, s) + np.array([0, .02, .04]), along(s), .03, .08, .0028) for s in S2], hang=.0032),
        seams=sides() + shoulders + holes)
    # ---- long sleeves, bunched above ribbed cuffs
    lng = [(-.1, .036, .05), (.04, .054, .066), (.18, .066, .074), (.4, .069, .073), (.8, .065, .067), (1, .065, .068), (1.2, .064, .065), (1.6, .058, .059), (1.86, .056, .057)]
    cuff = lambda r, t: [Band(at_arm(1.91, s), r, r + .002, .046, t, ribs=28, R=lean(OPEN, s)) for s in S2]
    sew('long', body + [l for s in S2 for l in limb2('arm', s, lng, TOP)], 2300, [neckhole, hollow], edges=[neckband, hem()] + cuff(.036, .0056), creases=crumple(*pit(.0042), *waist(.0026), *hips(.003), *elbow(.0042), hang=.003), seams=sides() + shoulders + holes)
    # ---- a hooded top: a deep soft hood, a pouch pocket and cords with metal ends
    hood = [Blob((0, 1.412, -.108), (.122, .068, .08), TOP, (.25, 0, 0)), Blob((0, 1.355, -.142), (.082, .066, .042), TOP)] + [limb((s * .1, 1.43, -.075), (s * .083, 1.434, .018), .034, .028, TOP) for s in S2] + [limb((s * .083, 1.434, .018), (s * .026, 1.376, .084), .028, .017, TOP) for s in S2]
    base = [trunk(.013, low=-.1)] + yoke; well = [neckhole, Blob((0, 1.462, -.088), (.082, .062, .056), 0), Loft((0, .92, 0), (0, .82, 0), [(0, .178, .128), (1, .185, .136)])]
    def cord(s):
        z = lambda x, y: float(np.interp(y, [1.2, 1.3, 1.38], [.146, .139, .122])); L = 1.19 if s > 0 else 1.215; pts = [(s * .03, 1.374, .1), (s * .033, 1.362, .121), (s * .037, 1.31, z(0, 1.31) - .0005), (s * .036, 1.25, z(0, 1.25)), (s * .039, L, z(0, L) + .001)]
        return [Cord(pts, .0031, PALE, JERSEY, 8, 26), Cord([(s * .039, L + .002, z(0, L) + .001), (s * .0393, L - .018, z(0, L) + .0015)], .0036, DARK, 0, 10, 4), Band((s * .03, 1.374, .1015), .0052, .0052, .004, .0014, DARK, 10, 0, R=np.array([[1, 0, 0], [0, .35, -.94], [0, .94, .35]]), fab=0)]
    pouch = Patch(base, .013, [(-.118, .932), (.118, .932), (.078, 1.075), (-.078, 1.075)], .0075, TOP, FLEECE, (26, 16), .001)
    sew('hoodie', base + [l for s in S2 for l in limb2('arm', s, lng, TOP, .007)] + hood, 2800, well, edges=cord(1) + cord(-1) + [pouch, Band((0, .893, -.001), .19, .141, .056, .0085, ribs=80, deep=.0012)] + cuff(.038, .0075), blend=.013, creases=crumple(*pit(.0052, .034), *waist(.0036), *hips(.0036), *elbow(.0058), hang=.0024), seams=sides(.93) + shoulders + holes, fab=FLEECE)
    # ---- bare arms: vests, sports tops and the spa. Skin and cloth are one surface, as before, with the new hands
    scoop = [Blob((0, 1.44, .045), (.084, .105, .1), 0), Blob((0, 1.455, -.09), (.08, .062, .07), 0)]; arm = [Blob((s * .198, 1.352, -.02), (.076, .11, .16), 0, (0, 0, s * .12)) for s in S2] + [limb((s * .275, 1.3, -.02), armed(jt('hand', s), s) + np.array([s * .2, -.15, 0]), .1, .16, 0) for s in S2]
    vest = lambda g: np.max([-b.dist(g) for b in scoop + arm], 0); top = lambda g: np.maximum(vest(g), 1.137 + .012 * np.clip(-g[:, 2] / .12, -1, 1) - g[:, 1]); bosom = [Blob((s * .07, 1.265, .072), (.072, .05, .034), TOP) for s in S2]
    hem = Ring((0, .885, -.001), .1945, .1455, .0075, TRIM, 0, .013); nails = []
    for s in S2:
        for q in (arm_shape(), arm_shape.nails)[1]: m = nail(*q); m.v = swing(m.v * np.array([s, 1, 1]), jt('arm', s), OPEN, s); m.f = m.f if s > 0 else [f[::-1] for f in m.f]; nails.append(m)
    bare_body('bare', 2500, edges=nails, voxel=.006); bare_body('tank', 2700, vest, [trunk(.004)] + bosom, crumple(*waist(.003), *hips(.003), hang=.0026), [hem] + nails, voxel=.006); bare_body('bra', 2700, top, [trunk(.0)] + bosom, edges=nails, voxel=.006)
    neck = [Loft((0, 1.36, -.032), (0, 1.555, -.008), [(0, .1, .07), (.28, .073, .064), (.5, .058, .058), (.8, .054, .06), (1, .05, .058)], SKIN)] + [limb((s * .01, 1.4, .042), (s * .052, 1.53, -.012), .0095, .0125, SKIN) for s in S2] + [Blob((0, 1.475, .052), (.012, .014, .01), SKIN)]
    def nw(p): W = np.zeros((len(p), 26)); h = smooth((p[:, 1] - 1.47) / .06); c = 1 - smooth((p[:, 1] - 1.385) / .05); W[:, HEAD] = h; W[:, CHEST] = c * (1 - h); W[:, NECK] = (1 - c) * (1 - h); return W
    sew('neck', neck, 420, blend=.009, voxel=.005, W=nw, arms=False, fab=0)

# ---------------------------------------------------------------- trousers
at_leg = lambda u, s: legged(jt('thigh', s) + (jt('shin', s) - jt('thigh', s)) * u if u <= 1 else jt('shin', s) + (jt('foot', s) - jt('shin', s)) * (u - 1), s)
down = lambda s: (lambda v: v / np.linalg.norm(v))(at_leg(1, s) - at_leg(0, s))
def bottoms():
    seat = lambda c=LEGS, g=0.: [Loft((0, 1.0, 0), (0, .815, 0), [(0, .141 + g, .1 + g), (.3, .152 + g, .112 + g), (.5, .165 + g, .12 + g), (.8, .16 + g, .118 + g), (1, .12 + g, .1 + g)], c), *[Blob((s * .062, .89, -.042), (.08, .078, .072), c) for s in S2]]
    legs = lambda rings: [l for s in S2 for l in limb2('leg', s, rings, LEGS)]; run = dict(arms=False, legs=True); straight = lambda g, s: swing(g, jt('thigh', s), -STANCE, s)
    crotch = lambda d: [((s * .055, .885, .1), (s * .75, .7, 0), .021, .062, d) for s in S2] + [((s * .07, .83, -.1), (s * .35, 1, 0), .022, .06, d * 1.1) for s in S2] + [((s * .13, .885, .05), (s * .3, 1, 0), .024, .06, d * .6) for s in S2]
    knee = lambda d: [(at_leg(1.03, s) + np.array([0, 0, z]), down(s), .023, .072, d * k) for s in S2 for z, k in ((-.045, 1.2), (.04, .7))]; ankle = lambda d, u=1.78: [(at_leg(u, s), down(s), .019, .066, d) for s in S2]; thigh = lambda d: [(at_leg(.55, s), down(s) + np.array([s * .5, 0, .2]), .045, .11, d) for s in S2]
    outer = [lambda g, s=s: on(g[:, 2] - .004, (straight(g, s)[:, 0] * s > J['thigh'][0] + .035) & (g[:, 1] < .965)) for s in S2]; inner = [lambda g, s=s: on(g[:, 2] - .004, (straight(g, s)[:, 0] * s < J['thigh'][0] - .02) & (g[:, 0] * s > .004) & (g[:, 1] < .79)) for s in S2]
    middle = [lambda g: on(g[:, 0], (g[:, 1] > .8) & (g[:, 1] < .97))]; end = lambda u, k: [lambda g, s=s: on((g - at_leg(u, s)) @ down(s) + k, (g[:, 0] * s > 0) & (g[:, 1] < .75)) for s in S2]
    slash = [line((s * .083, .966), (s * .152, .893), lambda g: g[:, 2] > .02) for s in S2]; fly = [lambda g: on(np.where(g[:, 1] > .905, g[:, 0] - .032, np.hypot(g[:, 0], g[:, 1] - .905) - .032), (g[:, 2] > 0) & (g[:, 1] > .872) & (g[:, 1] < .968) & (g[:, 0] > .003))]
    yoke = [lambda g, s=s: on(g[:, 1] - .925 - .13 * np.abs(g[:, 0]), (g[:, 2] < -.02) & (np.abs(g[:, 0]) < .15)) for s in (1,)]
    band = lambda t=.0055, tall=.03: Band((0, .983, 0), .1425, .1015, tall, t, ribs=36, deep=0., fab=TWILL); turned = lambda u, rx, rz, h=.03: [Band(at_leg(u, s), rx, rz, h, .0036, LEGS, 24, 0, R=lean(STANCE, s), hem=True, fab=TWILL) for s in S2]; elastic = Band((0, .983, 0), .1425, .1015, .036, .006, ribs=60, deep=.0016)
    def back(bl, k=.0155): return [Patch(seat() + legs(bl), .016, [(s * .032, .915), (s * .112, .922), (s * .108, .838), (s * .072, .826)][::1] if False else [(s * .036, .84), (s * .11, .836), (s * .115, .915), (s * .034, .91)], .0042, LEGS, TWILL, (14, 14), .0005, -1) for s in S2]
    def loops(): return [Cord([(x, 1.0, z), (x * 1.03, .984, z + .0075 * np.sign(z)), (x * 1.03, .966, z + .008 * np.sign(z)), (x, .957, z + .001 * np.sign(z))], .0052, TRIM, TWILL, 8, 8, .42, (0, 0, 1)) for x, z in ((.07, .0915), (-.07, .0915), (.1, -.0745), (-.1, -.0745), (0, -.1035))]
    bore = lambda u, rx, rz: [Loft(at_leg(u - .1, s), at_leg(u + .25, s), [(0, rx * .86, rz * .86), (.35, rx, rz), (1, rx * 1.03, rz * 1.03)]) for s in S2]
    tr = [(.0, .104, .119), (.36, .102, .114), (.76, .097, .105), (1, .094, .101), (1.3, .092, .098), (1.7, .092, .099), (1.95, .094, .102)]
    sew('trousers', seat() + legs(tr), 2500, bore(1.93, .069, .076), edges=[band()] + loops() + back(tr) + turned(1.92, .0772, .084) + [Cord([(0, .984, .1075), (0, .984, .1115)], .0072, PALE, 0, 14, 3)], creases=crumple(*crotch(.0036), *knee(.0042), *ankle(.0048), *thigh(.0022)), seams=outer + inner + middle + slash + fly + yoke, fab=TWILL, **run)
    jr = [(.0, .105, .12), (.36, .1, .115), (.76, .093, .103), (1, .089, .096), (1.3, .086, .091), (1.6, .081, .086), (1.8, .069, .073)]
    ties = [Cord([(s * .01, .984, .109), (s * .014, .966, .117), (s * .018, .93, .127), (s * .02, .9 + .012 * s, .1295)], [.003, .003, .003, .0036], PALE, JERSEY, 8, 20) for s in S2]
    sew('joggers', seat() + legs(jr), 2500, edges=[elastic] + ties + [Band(at_leg(1.83, s), .045, .049, .05, .007, ribs=32, R=lean(STANCE, s)) for s in S2], creases=crumple(*crotch(.0036), *knee(.0052), *ankle(.0062, 1.66), *thigh(.0026)), seams=outer + inner + middle + slash, fab=FLEECE, **run)
    lg = [(.0, .1, .114), (.36, .095, .109), (.76, .078, .086), (1, .07, .077), (1.12, .064, .07), (1.32, .065, .073), (1.6, .053, .058), (1.86, .043, .047)]
    sweep = [lambda g, s=s: on(straight(g, s)[:, 0] * s - J['thigh'][0] - .026 - .02 * np.sin((g[:, 1] - .2) * 9), (g[:, 2] > 0) & (g[:, 1] < .93) & (g[:, 1] > .16) & (g[:, 0] * s > .01)) for s in S2]
    sew('leggings', seat(g=-.004) + legs(lg), 2000, edges=[Band((0, .985, 0), .14, .0985, .05, .0035, ribs=32, deep=0., fab=SLEEK)] + [Band(at_leg(1.85, s), .0355, .0395, .014, .003, ribs=18, deep=0., R=lean(STANCE, s), fab=SLEEK) for s in S2], creases=crumple(*knee(.0018), *ankle(.0024), *crotch(.0012)), seams=sweep + inner + middle, fab=SLEEK, **run)
    sh = [(.0, .105, .12), (.36, .107, .121), (.6, .111, .122), (.78, .113, .124)]
    sew('shorts', seat() + legs(sh), 2000, bore(.75, .08, .09), edges=[elastic] + ties + back(sh) + turned(.765, .0928, .102), creases=crumple(*crotch(.0036), *[(at_leg(.55, s), down(s) + np.array([s * .6, 0, .2]), .034, .1, .0036) for s in S2]), seams=outer + inner + middle + slash, fab=TWILL, **run)
    calf = [l for l in limb2('leg', 1, [(.62, .074, .082)] + LEG_R[2:], SKIN)] + [Blob(at_leg(1.0, 1) + np.array([0, .006, .037]), (.03, .036, .022), SKIN), Blob(at_leg(1.0, 1) + np.array([0, -.052, .035]), (.015, .02, .014), SKIN), Blob(at_leg(1.28, 1) + np.array([.018, 0, -.026]), (.03, .085, .032), SKIN), Blob(at_leg(1.32, 1) + np.array([-.02, 0, -.024]), (.028, .08, .032), SKIN), limb(at_leg(1.1, 1) + np.array([0, 0, .036]), at_leg(1.8, 1) + np.array([0, 0, .024]), .012, .01, SKIN), Blob(at_leg(.8, 1) + np.array([-.022, 0, .044]), (.03, .05, .026), SKIN)]
    sew('leg', calf, 600, blend=.012, fab=0, **run)

# ---------------------------------------------------------------- shoes
def feet():
    j = J['foot'] + (0, -.033, .056); o = lambda x, y, z: j + np.array([x, y, z]); foot_w = lambda p: np.eye(26)[np.full(len(p), FOOT[1])]
    def again(b, k, c): n = Blob(b.at, b.size + k, c); n.R = b.R; return n
    grown = lambda bs, k, c: [Blob(b.at, b.size + k, c, to=b.to, r1=b.r1 + k) if b.to is not None else again(b, k, c) for b in bs]
    def plan(w, z0, z1, toe=0., n=48):
        out = []
        for i in range(n): a = i / n * 6.28318; u = (1 - math.cos(a)) / 2; side = 1 if math.sin(a) >= 0 else -1; k = float(np.interp(u, *zip(*w))) * abs(math.sin(a)) ** .62; out.append((side * k + toe * u * u, z0 + (z1 - z0) * u))
        O = np.array(out)
        for _ in range(3): O = (O * 2 + np.roll(O, 1, 0) + np.roll(O, -1, 0)) / 4
        return [tuple(q) for q in O]
    R = lambda q: q - j
    # ---- trainers: a shaped foam sole on a grooved tread, stitched panels, metal eyelets, flat laces and a padded collar
    up = [Blob(o(-.001, -.008, .07), (.048, .037, .06), UPPER), Blob(o(0, -.002, .016), (.0445, .044, .07), UPPER), Blob(o(0, -.004, -.058), (.0405, .046, .046), UPPER), limb(o(0, .046, -.022), o(0, .012, .066), .031, .026, UPPER), limb(o(0, .042, -.053), o(0, -.01, -.056), .0405, .043, UPPER)]
    mouth = [limb(o(0, .15, -.06), o(0, .068, -.053), .035, .032, 0)]
    cap_at = lambda q: R(q)[:, 2] - .078 - 6 * R(q)[:, 0] ** 2; counter_at = lambda q: np.maximum(R(q)[:, 2] + .07 + .35 * R(q)[:, 1], R(q)[:, 1] - .024)
    stay = lambda q: np.maximum(np.abs(R(q)[:, 0]) - .03, np.maximum(R(q)[:, 2] - .074, -.028 - R(q)[:, 2]))            # the panel the eyelets sit in
    stripe = lambda q: np.maximum(np.abs(R(q)[:, 2] - .012 - .55 * R(q)[:, 1]) - .0095, R(q)[:, 1] - .026 - .3 * R(q)[:, 2])
    cap, counter, panel, flash = (grown(up, .0021, TOE), lambda q: -cap_at(q)), (grown(up, .0021, TOE), counter_at), (grown(up, .0019, UPPER), lambda q: np.maximum(stay(q), .018 - R(q)[:, 1] - np.abs(R(q)[:, 0]) * 0)), (grown(up, .0016, SOLE), lambda q: np.maximum(stripe(q), .018 - np.abs(R(q)[:, 0])))
    foam = plan([(0, .036), (.25, .041), (.45, .0425), (.7, .053), (.88, .047), (1, .034)], j[2] - .108, j[2] + .137, -.004)
    tread = Slice(foam, [(-.0515, .004), (-.0495, .0008), (-.0385, .0005), (-.037, .003)], j[1], COLLAR, rise=.007); N = len(foam); tread.v = [np.array(v) + (np.array([0, .0026, 0]) if i // N < 2 and (i % N) % 4 < 2 else 0) for i, v in enumerate(tread.v)]
    sole = [Slice(foam, [(-.0385, .002), (-.036, -.0014), (-.0275, -.0024), (-.026, -.001), (-.0236, -.0022), (-.017, -.0018), (-.0128, .002), (-.0122, .007)], j[1], SOLE, rise=.007), tread]
    lace = [hug(grown(up, .0019, UPPER), .0055, o(0, -.004, z), [(math.sin(a), math.cos(a), .25) for a in np.linspace(-.66, .66, 11)], (0, 0, .0078), LACE, .0036) for z in (-.008, .008, .024, .04, .056)]
    bow = [Cord([o(0, .0625, -.004), o(s * .016, .0725, -.003), o(s * .034, .066, .004), o(s * .033, .057, .009), o(s * .014, .0585, .003), o(0, .0615, -.002)], [.0024, .003, .0034, .0032, .0028, .0022], LACE, 0, 6, 16, .55, (0, 1, 0)) for s in S2] + [Cord([o(0, .061, -.002), o(s * .012, .0585, .01), o(s * .023, .046, .024), o(s * .031, .031, .034)], [.0026, .003, .003, .0028], LACE, 0, 6, 10, .55, (0, 1, 0)) for s in S2] + [Cord([o(-.0045, .0625, -.002), o(.0045, .0625, -.002)], .0052, LACE, 0, 10, 4)]
    tongue = [Mesh3(*(lambda m: (m.v, m.f, m.color))(hug([limb(o(0, .066, -.03), o(0, .03, .03), .0265, .025, 0)], .004, o(0, .022, z), [(math.sin(a), math.cos(a), 0) for a in np.linspace(-.72, .72, 9)], (0, 0, .034), COLLAR, .0046))) for z in (-.016,)]
    loop = [Cord([o(0, .066, -.0945), o(0, .081, -.103), o(0, .078, -.108), o(0, .05, -.1035)], .0052, COLLAR, 0, 8, 16, .4, (0, 0, 1))]
    holes = [Band(o(s * .0232, np.interp(z, [-.008, .056], [.0485, .0285]) + .0005, z), .0026, .0026, .003, .0011, LACE, 4, 0, R=np.array([[.8, s * .6, 0], [-s * .6, .8, 0], [0, 0, 1.]]), fab=0) for s in S2 for z in (-.008, .008, .024, .04, .056)]
    collar = [Band(o(0, .0655, -.054), .0335, .0375, .021, .0075, COLLAR, 18, 0, tip=-.16, fab=SHOE)]
    sew('trainer', up, 620, edges=sole + lace + bow + tongue + loop + holes + collar, cut=mouth, blend=.0055, voxel=.0036, W=foot_w, arms=False, reach=.05, shells=[(cap, 130), (counter, 110), (panel, 150), (flash, 80)], fab=SHOE,
        seams=[lambda q: on(cap_at(q) - .0035, R(q)[:, 1] > -.03), lambda q: on(counter_at(q) + .0035, R(q)[:, 1] > -.03), lambda q: on(stay(q) + .0034, R(q)[:, 1] > .02)])
    # ---- climbing shoes: a snug bright upper, thin rubber wrapped over the toe and heel, a toe patch and two straps
    up = [Blob(o(-.004, -.014, .076), (.041, .031, .05), UPPER, (.16, 0, 0)), Blob(o(0, -.006, .018), (.0415, .041, .068), UPPER), Blob(o(0, -.004, -.056), (.036, .044, .04), UPPER), limb(o(0, .04, -.026), o(0, .004, .056), .0295, .024, UPPER), limb(o(0, .048, -.053), o(0, -.012, -.055), .0375, .039, UPPER)]
    edge = lambda q: R(q)[:, 1] - (-.021 + .024 * smooth((R(q)[:, 2] - .045) / .05) + .032 * smooth((-.05 - R(q)[:, 2]) / .035)); rand = (grown(up, .003, SOLE), edge); patch = (grown(up, .0022, SOLE), lambda q: np.maximum(np.hypot(R(q)[:, 0] + .006, (R(q)[:, 2] - .088) / 1.25) - .03, -R(q)[:, 1] - .004))
    tread = plan([(0, .026), (.25, .031), (.45, .034), (.7, .0425), (.88, .034), (1, .016)], j[2] - .09, j[2] + .119, -.01); sole = [Slice(tread, [(-.0505, .005), (-.0485, .001), (-.046, .0002), (-.037, .0005), (-.024, .009)], j[1], SOLE, rise=-.002)]
    strap = [hug(up, .0042, o(0, -.008, z), [(math.sin(a), math.cos(a), t) for a in np.linspace(-1.9, 1.75, 19)], (.0, .0, .0185), LACE, .0036, skew=k) for z, t, k in ((.0, .22, .012), (.031, .3, -.012))]
    tabs = [Cord([o(s * .012, .068, -.0885), o(s * .013, .088, -.098), o(s * .012, .086, -.106), o(s * .011, .05, -.0985)], .0062, LACE, 0, 8, 18, .32, (0, 0, 1)) for s in S2]
    sew('climber', up, 560, edges=sole + strap + tabs + [Band(o(0, .0715, -.055), .0325, .0355, .013, .005, COLLAR, 26, 0, tip=-.14, fab=SHOE)], cut=[limb(o(0, .15, -.06), o(0, .072, -.053), .034, .031, 0)], blend=.0042, voxel=.0036, W=foot_w, arms=False, reach=.05, shells=[(rand, 330), (patch, 80)], fab=SHOE,
        seams=[lambda q: on(R(q)[:, 0], (R(q)[:, 2] < -.05) & (R(q)[:, 1] > .0)), lambda q: on(R(q)[:, 2] + .03 + .5 * R(q)[:, 1], (np.abs(R(q)[:, 0]) > .015) & (R(q)[:, 1] > -.015))])
    bare = [Blob(o(0, -.017, .03), (.041, .028, .073), SKIN), Blob(o(0, -.006, -.045), (.032, .04, .038), SKIN), limb(o(0, .045, -.055), o(0, .0, .02), .036, .028, SKIN), Blob(o(-.004, -.024, .07), (.042, .021, .036), SKIN)] + [limb(o(-.029 + i * .0148, -.027, .084 - i * .005), o(-.03 + i * .0148, -.029, .114 - i * i * .0018 - i * .003), .0118 - i * .0009, .0108 - i * .0009, SKIN) for i in range(5)] + [Blob(o(s * .031, .036, -.052), (.012, .013, .013), SKIN) for s in S2]
    sew('barefoot', bare, 600, blend=.0045, voxel=.0036, W=foot_w, arms=False, reach=.04, fab=0)

def solid(b):
    """hems and rings with twice the sides; everything made here brings its own"""
    if isinstance(b, Mesh3):
        ob = link('edge', [P(*x) for x in b.v], b.f)
        if not getattr(b, 'sheet', 0): facing_out(ob)
        ob['ribs'] = 0; ob.data.shade_smooth(); return ob
    return people_solid(b)
people_solid = people.solid
def build(part=None):
    os.makedirs(OUT, exist_ok=True); one = os.environ.get('GYM_ONLY')      # GYM_ONLY=tee,shorts for a quick look at those alone
    if one:
        g = globals(); real, keep = g['sew'], one.split(','); g['sew'] = lambda n, *a, **k: real(n, *a, **k) if n in keep else None; bb = people.bare_body; g['bare_body'] = lambda n, *a, **k: bb(n, *a, **k) if n in keep else None
    for file, make in dict(tops=[tops], limbs=[bottoms, hand, feet]).items():
        if part in (None, file): [f() for f in make]; save(file, bool(one))
