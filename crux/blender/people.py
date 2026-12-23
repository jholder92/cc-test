"""The people: a head, hands, shoes, hair and clothes, sculpted once on a standard figure. The game
stretches them to each person's height and build and gives them their colours, so every point carries
the bones it follows and what it is made of instead of a colour."""
from kit import *

# the standard figure's joints, as the game lays them out for somebody 1.75 m tall
J = dict(pelvis=(0, .936, 0), spine=(0, 1.0427, -.01), chest=(0, 1.2173, -.015), neck=(0, 1.421, -.03), head=(0, 1.486, -.012),
         arm=(.1833, 1.3774, -.03), fore=(.2053, 1.1024, -.045), hand=(.2203, .8474, -.02), thigh=(.0837, .891, 0), shin=(.0894, .497, .012), foot=(.0932, .085, -.025))
J = {k: np.array(v, float) for k, v in J.items()}
PELVIS, SPINE, CHEST, NECK, HEAD = 1, 2, 3, 4, 5
ARM, FORE, HAND, THIGH, SHIN, FOOT = {1: 11, -1: 7}, {1: 12, -1: 8}, {1: 13, -1: 9}, {1: 17, -1: 14}, {1: 18, -1: 15}, {1: 19, -1: 16}
FING, TIP, THUMB = 22, 23, 25
SKIN, TOP, LEGS, HAIR, DARK, TRIM, PALE, UPPER, SOLE, TOE, LACE, COLLAR = range(12)
LIMB, TORSO = .83, .87
OPEN, STANCE = math.radians(52), math.radians(13)          # arms and legs are held away from the body while it's sculpted
flip = lambda v, side: np.asarray(v, float) * np.array([side, 1, 1])
smooth = lambda t: (lambda x: x * x * (3 - 2 * x))(np.clip(t, 0, 1))
def swing(p, at, a, side):
    c, s = math.cos(a * side), math.sin(a * side); q = np.atleast_2d(p) - at; return np.stack([q[:, 0] * c - q[:, 1] * s, q[:, 0] * s + q[:, 1] * c, q[:, 2]], 1) + at
def jt(k, side): return flip(J[k], side)
def armed(p, side): return swing(p, jt('arm', side), OPEN, side)[0]
def legged(p, side): return swing(p, jt('thigh', side), STANCE, side)[0]

class Loft(Blob):
    """a limb or a body drawn as rings: (how far along, half width, half depth)"""
    def __init__(s, a, b, rings, color=0, mid=None):
        s.a, s.b = np.array(a, float), np.array(b, float); s.t, s.rx, s.rz = [np.array(x, float) for x in zip(*rings)]; s.color = color; s.to = None; s.r1 = 0
        d = s.b - s.a; s.len = np.linalg.norm(d); s.d = d / s.len; f = np.array([0, 0, 1.]) - s.d * s.d[2]; s.f = f / np.linalg.norm(f); s.u = np.cross(s.d, s.f)
        s.at = s.a + d * (s.t[0] + s.t[-1]) / 2; s.size = np.full(3, s.len * (s.t[-1] - s.t[0]) / 2 + max(s.rx.max(), s.rz.max()))
    def dist(s, p):
        q = p - s.a; t = q @ s.d / s.len; rx, rz = np.interp(t, s.t, s.rx), np.interp(t, s.t, s.rz); x, z = q @ s.u, q @ s.f
        k = np.sqrt((x / rx) ** 2 + (z / rz) ** 2); g = np.sqrt((x / rx ** 2) ** 2 + (z / rz ** 2) ** 2); e = np.where(k < 1e-4, -np.minimum(rx, rz), (k - 1) * k / np.maximum(g, 1e-6))
        y = (np.abs(t - (s.t[0] + s.t[-1]) / 2) - (s.t[-1] - s.t[0]) / 2) * s.len
        return np.minimum(np.maximum(e, y), 0) + np.hypot(np.maximum(e, 0), np.maximum(y, 0))
class Both(Blob):
    """shapes that meet end to end and count as one"""
    def __init__(s, parts): s.parts, s.color, s.to, s.r1 = parts, parts[0].color, None, 0; lo = np.min([p.at - p.size for p in parts], 0); hi = np.max([p.at + p.size for p in parts], 0); s.at, s.size = (lo + hi) / 2, (hi - lo) / 2
    def dist(s, p): return np.min([q.dist(p) for q in s.parts], 0)
class Ring(Blob):
    """a rolled edge: an oval hoop of tube, tipped forward by `tip`"""
    def __init__(s, at, rx, rz, r, color=0, tip=0, ry=None, ribs=0):
        s.ribs = ribs; super().__init__(at, (rx + r, r, rz + r), color, (tip, 0, 0)); s.rx, s.rz, s.r, s.ry = rx, rz, r, ry or r
    def dist(s, p):
        q = (p - s.at) @ s.R; k = np.hypot(q[:, 0] / s.rx, q[:, 2] / s.rz); g = np.hypot(q[:, 0] / s.rx ** 2, q[:, 2] / s.rz ** 2); e = (k - 1) * k / np.maximum(g, 1e-6)
        return (np.hypot(e / s.r, q[:, 1] / s.ry) - 1) * s.r
def folds(*sets):
    """creases in cloth: (where, across which way, how far apart, how wide an area, how deep)"""
    def f(g):
        d = np.zeros(len(g))
        for at, way, wave, reach, deep in sets:
            q = g - np.array(at); w = np.array(way, float); w /= np.linalg.norm(w); o = np.cross(w, [.3, .5, .81]); s = q @ w; t = q @ o
            a = s / wave * 6.283 + 1.5 * np.sin(t / wave * 1.3 + s * 9) + .7 * np.sin(t / wave * 2.7 + 1); d += deep * np.exp(-(q ** 2).sum(1) / reach ** 2) * (np.sin(a) + .35 * np.sin(a * 1.9 + 1))
        return d
    return f

SKINNED = {}
def smooth_over(ob, w, n):
    e = np.array([x.vertices[:] for x in ob.data.edges]); deg = np.bincount(e.reshape(-1), minlength=len(w))[:, None]
    for _ in range(n):
        s = np.zeros_like(w); np.add.at(s, e[:, 0], w[e[:, 1]]); np.add.at(s, e[:, 1], w[e[:, 0]]); w = w * .4 + .6 * s / np.maximum(deg, 1)
    return w
def store(name, ob, cls, tone=None, W=None, moves=(), reach=.12, dark=.5, others=()):
    """W: weights (points x bones). `moves` are the bones that were swung out for sculpting: (bones, joint, angle, side)."""
    p = verts(ob); n = np.empty(len(ob.data.vertices) * 3); cn = np.empty(len(ob.data.loops) * 3); ob.data.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)[:, [0, 2, 1]]
    n = np.zeros((len(p), 3)); np.add.at(n, np.array([l.vertex_index for l in ob.data.loops]), cn); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    ao = dark + (1 - dark) * occlusion(ob, reach, 48, others=others) ** .9; ao = ao * (1 if tone is None else tone)
    if W is not None:
        o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w[w < .02] = 0; w /= w.sum(1, keepdims=True); full = np.zeros_like(W); np.put_along_axis(full, o, w, 1)
        M = np.tile(np.eye(3), (len(p), 1, 1)); T = np.zeros((len(p), 3))
        for bones, at, a, side in moves:
            k = full[:, bones].sum(1); c, s = math.cos(a * side), math.sin(a * side); R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]); M += k[:, None, None] * (R - np.eye(3)); T += k[:, None] * (at - R @ at)
        p = np.linalg.solve(M, (p - T)[:, :, None])[:, :, 0]; n = np.einsum('nji,nj->ni', M, n); n /= np.linalg.norm(n, axis=1, keepdims=True)
    ob.data.calc_loop_triangles(); ix = np.array([t.vertices[:] for t in ob.data.loop_triangles]).reshape(-1)
    lo, hi = p.min(0), p.max(0); b = lambda x: base64.b64encode(x.tobytes()).decode(); cls = np.broadcast_to(np.asarray(cls), (len(p),))
    m = dict(n=len(p), lo=[round(float(x), 5) for x in lo], hi=[round(float(x), 5) for x in hi], p=b(np.round((p - lo) / (hi - lo) * 65535).astype('<u2')), m=b(np.round(n * 127).astype('i1')), c=b(np.stack([np.clip(np.round(ao * 200), 0, 255), cls], 1).astype('u1')), i=b(ix.astype('<u2')))
    if W is not None: m['b'] = b(o.astype('u1')); m['w'] = b(np.round(w * 255).astype('u1'))
    MODELS[name] = m; print(f'{name}: {len(p)} points, {len(ix) // 3} triangles')
class Mesh3:
    """a finished little mesh that joins a garment as it is"""
    def __init__(s, v, f, color): s.v, s.f, s.color = v, f, color
def hug(blobs, blend, at, ways, wide, color, thick=.003, skew=0.):
    """a flat strap that lies on a sculpted surface: from `at`, look along each of `ways` for the skin"""
    at, wide = np.array(at, float), np.array(wide, float); v = []; n = len(ways)
    def skin(c, d): t = np.linspace(.2, 0, 260); f = field(c + d * t[:, None], blobs, blend) < 0; return t[int(np.argmax(f))] if f.any() else 0
    for i, d in enumerate(ways):
        d = np.array(d, float); d /= np.linalg.norm(d); c = at + np.array([0, 0, skew]) * (i / (n - 1) * 2 - 1); r = [skin(c + wide * k, d) for k in (-.5, 0, .5)]; m = max(r[1], (r[0] + r[2]) / 2)
        for k, h, q in ((-.5, -.003, r[0]), (-.46, thick * .8, max(r[0], m - .004)), (0, thick, m), (.46, thick * .8, max(r[2], m - .004)), (.5, -.003, r[2])): v.append(c + wide * k + d * (q + h))
    f = [(i * 5 + k, i * 5 + k + 1, (i + 1) * 5 + k + 1, (i + 1) * 5 + k) for i in range(n - 1) for k in range(4)] + [tuple(range(5))[::-1], tuple((n - 1) * 5 + k for k in range(5))] + [(i * 5, (i + 1) * 5, (i + 1) * 5 + 4, i * 5 + 4) for i in range(n - 1)]
    return Mesh3(v, f, color)
def Slice(outline, rows, y, color, rise=0.):
    """a sole: an outline seen from above, stacked in (height, inset) rows, with the toe lifted a touch"""
    n = len(outline); O = np.array(outline); mid = O.mean(0); z0, z1 = O[:, 1].min(), O[:, 1].max(); v = []
    for h, inset in rows:
        for x, z in O: d = np.array([x, z]) - mid; k = 1 - inset / max(np.linalg.norm(d), 1e-6); u = max(0, ((z - z0) / (z1 - z0) - .62) / .38); v.append((J['foot'][0] + mid[0] + d[0] * k, y + h + rise * u * u, mid[1] + d[1] * k))
    R = len(rows); return Mesh3(v, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(R - 1) for k in range(n)] + [tuple(range(n))[::-1], tuple((R - 1) * n + k for k in range(n))], color)
class Where:
    """cuts away everything on the positive side of a function"""
    def __init__(s, f): s.f = f
    def dist(s, p): return -s.f(p)
def solid(b):
    """a crisp little mesh for a hem, a lace or a cord"""
    if isinstance(b, Mesh3): v, f = b.v, b.f
    elif isinstance(b, Ring):
        N, K = (b.ribs * 2, 6) if b.ribs else (28, 5) if b.rx > .06 else (16, 5); v = []
        for i in range(N):
            a = i / N * 6.28318; o = np.array([math.cos(a) / b.rx, 0, math.sin(a) / b.rz]); o /= np.linalg.norm(o)
            for k in range(K): q = k / K * 6.28318; v.append(b.at + b.R @ (np.array([math.cos(a) * b.rx, 0, math.sin(a) * b.rz]) + o * (math.cos(q) * b.r - (.0024 if b.ribs and i % 2 else 0)) + np.array([0, math.sin(q) * b.ry, 0])))
        f = [(i * K + k, ((i + 1) % N) * K + k, ((i + 1) % N) * K + (k + 1) % K, i * K + (k + 1) % K) for i in range(N) for k in range(K)]
    else:
        d = b.to - b.at; L = np.linalg.norm(d); d = d / L; a = np.cross(d, [.2, .3, 1.]); a /= np.linalg.norm(a); c = np.cross(d, a); K = 6; r0 = b.size[0]; v = []
        for t, k in ((-r0 * .6 / L, .5), (0, 1), (1, 1), (1 + b.r1 * .6 / L, .5)): r = (r0 + (b.r1 - r0) * min(max(t, 0), 1)) * k; v += [b.at + d * L * t + (a * math.cos(q / K * 6.28318) + c * math.sin(q / K * 6.28318)) * r for q in range(K)]
        f = [(i * K + k, i * K + (k + 1) % K, (i + 1) * K + (k + 1) % K, (i + 1) * K + k) for i in range(3) for k in range(K)] + [tuple(range(K))[::-1], tuple(3 * K + k for k in range(K))]
    ob = facing_out(link('edge', [P(*x) for x in v], f)); ob['ribs'] = getattr(b, 'ribs', 0); ob.data.shade_smooth(); return ob
def which(ob, blobs):
    p = verts(ob); return np.array([b.color for b in blobs])[np.stack([b.dist(p) for b in blobs], 1).argmin(1)]

# ---- the body the clothes hang on
def trunk(grow=0., top=1., low=-.154, color=TOP):
    r = [(-.154, .222, .166), (-.05, .224, .167), (.06, .22, .162), (.3, .211, .155), (.63, .211, .154), (.8, .209, .145), (.9, .186, .13), (.97, .148, .11), (1.02, .108, .09), (1.06, .076, .07)]
    t = np.array([x[0] for x in r]); keep = [low] + [x for x in t if low < x < top] + [top]
    return Loft(J['pelvis'], J['neck'], [(k, np.interp(k, t, [x[1] for x in r]) * TORSO + grow, np.interp(k, t, [x[2] for x in r]) * TORSO + grow) for k in keep], color)
def limb2(kind, side, rings, color, grow=0.):
    """rings run 0 to 1 down to the elbow or knee and 1 to 2 below it"""
    a, b, c = (jt(k, side) for k in (('arm', 'fore', 'hand') if kind == 'arm' else ('thigh', 'shin', 'foot'))); f = armed if kind == 'arm' else legged; a, b, c = f(a, side), f(b, side), f(c, side); out = []
    r = [(t, x * LIMB + grow, z * LIMB + grow) for t, x, z in rings]; T, X, Z = zip(*r); at = lambda t: (t, float(np.interp(t, T, X)), float(np.interp(t, T, Z)))
    if T[0] < 1: out.append(Loft(a, b, [q for q in r if q[0] < 1] + [at(min(1.03, T[-1]))], color))
    if T[-1] > 1: out.append(Loft(b, c, [(t - 1, x, z) for t, x, z in ([at(max(.97, T[0]))] + [q for q in r if q[0] > 1])], color))
    return [Both(out)]
ARM_R = [(-.05, .034, .048), (.06, .05, .062), (.18, .061, .067), (.3, .061, .067), (.5, .062, .066), (.8, .05, .053), (1, .049, .052), (1.12, .054, .055), (1.28, .055, .055), (1.6, .044, .045), (1.9, .036, .039), (2.0, .034, .039)]
LEG_R = [(.0, .1, .113), (.36, .093, .108), (.7, .073, .08), (.92, .065, .072), (1, .066, .074), (1.1, .06, .066), (1.32, .061, .069), (1.55, .053, .058), (1.8, .041, .045), (2.02, .036, .04)]
def bones_of(ob, arms=True, legs=False, spread=.085):
    """which bones each point follows, eased across every joint"""
    p = verts(ob); W = np.zeros((len(p), 26)); t = np.linalg.norm(0 * p, axis=1); body = trunk().dist(p) if not legs else Loft((0, 1.05, 0), (0, .8, 0), [(0, .165, .118), (.5, .168, .122), (1, .15, .115)]).dist(p); left = np.ones(len(p))
    for side in (1, -1):
        for kind, on, rings in (('arm', arms, ARM_R), ('leg', legs, LEG_R)):
            if not on: continue
            d = np.min([l.dist(p) for l in limb2(kind, side, rings, 0)], 0); k = smooth(.5 + (body - d) / spread * (1 if kind == 'arm' else 1.0)) * (p[:, 0] * side > 0); k = smooth_over(ob, k[:, None], 8)[:, 0]
            r = swing(p, jt('arm' if kind == 'arm' else 'thigh', side), -OPEN if kind == 'arm' else -STANCE, side); a, b = (jt(q, side) for q in (('arm', 'fore') if kind == 'arm' else ('thigh', 'shin')))
            u = (a[1] - r[:, 1]) / (a[1] - b[1]); bend = smooth((u - (.86 if kind == 'arm' else .9)) / (.28 if kind == 'arm' else .2)); up, lo = (ARM[side], FORE[side]) if kind == 'arm' else (THIGH[side], SHIN[side])
            W[:, up] += k * (1 - bend); W[:, lo] += k * bend; left -= k
    left = np.clip(left, 0, 1); u = (p[:, 1] - .936) / .485; a = np.clip(u / .26, 0, 1); b = np.clip((u - .26) / .41, 0, 1); W[:, PELVIS] += left * (1 - a); W[:, SPINE] += left * a * (1 - b); W[:, CHEST] += left * a * b
    return W / W.sum(1, keepdims=True)
def moves(arms=True, legs=False):
    return [m for side in (1, -1) for m in (([([ARM[side], FORE[side], HAND[side], *((22, 23, 25) if side > 0 else (20, 21, 24))], jt('arm', side), OPEN, side)] if arms else []) + ([([THIGH[side], SHIN[side]], jt('thigh', side), STANCE, side)] if legs else []))]
def wear(name, blobs, tris, cut=(), blend=.016, voxel=.0058, creases=None, W=None, arms=True, legs=False, tone=None, reach=.12, edges=(), shells=()):
    reset(); hi = sculpt(blobs, voxel, blend, cut, creases); ob = lighter(hi, tris); bpy.data.objects.remove(hi)
    c0 = which(ob, blobs)
    for (bs, keep, *own), n in shells:                         # a skin laid over part of the sculpt: rubber, a toe cap
        h2 = sculpt(bs, voxel, blend, [*(own[0] if own else cut), Where(keep)]); o = lighter(h2, n); bpy.data.objects.remove(h2); c0 = np.concatenate([c0, which(o, bs)]); ob = join([ob, o])
    n0 = len(c0); ob, cls = trimmed(ob, c0, edges); p = verts(ob); w = bones_of(ob, arms, legs) if W is None else W(p)
    if edges and W is None:                              # hems and straps move exactly as the cloth or skin beneath them does
        rp, rw = p[:n0], w[:n0]
        for a in range(n0, len(p)): d = ((rp - p[a]) ** 2).sum(1); near = np.argpartition(d, 5)[:5]; k = 1 / (d[near] + 1e-6); w[a] = (rw[near] * k[:, None]).sum(0) / k.sum()
    SKINNED[name] = (p, w); store(name, ob, cls, np.array(ob['tone'][:]), w, moves(arms, legs), reach)
def trimmed(ob, cls, edges):
    if not edges: ob['tone'] = [1.] * len(cls); return ob, cls
    parts = [solid(e) for e in edges]; tone = [1.] * len(cls) + [(.68 if e.color in SEAMS and not isinstance(e, Ring) else .74 if o['ribs'] and (i // 6) % 2 else 1.) for o, e in zip(parts, edges) for i in range(len(o.data.vertices))]; cls = np.concatenate([cls] + [np.full(len(o.data.vertices), e.color) for o, e in zip(parts, edges)]); ob = join([ob] + parts); ob['tone'] = tone; return ob, cls
S2 = (1, -1); SEAMS = (LEGS, UPPER)

def arm_shape():
    """a right arm and hand, hanging: its shapes, and which bones each point follows"""
    a, b, h = J['arm'], J['fore'], J['hand']; r = [(t, x * LIMB, z * LIMB) for t, x, z in ARM_R]; o = lambda x, y, z: h + np.array([x, y, z])
    blobs = [Both([Loft(a, b, [q for q in r if q[0] < 1] + [(1.02, .0425, .044)], SKIN), Loft(b, h, [(-.02, .0425, .044)] + [(t - 1, x, z) for t, x, z in r if t > 1], SKIN)]), Blob(a + (.01, -.03, 0), (.044, .07, .052), SKIN),
             Blob(o(-.002, -.042, .002), (.0245, .052, .043), SKIN), Blob(o(-.012, -.042, .026), (.02, .032, .02), SKIN)]
    fr = []
    for f in range(4):
        z = .0325 - f * .0215; ln = (.95, 1.08, 1.02, .78)[f]; k = .0143 - f * .0005; m = o(0, -.112, z)
        fr += [limb(o(-.001, -.07, z), m, k, k, SKIN), limb(m, o(-.004, -.114 - .032 * ln, z * .92), k, k * .88, SKIN)]
    th = [limb(o(-.012, -.028, .034), o(-.021, -.064, .06), .019, .0165, SKIN), limb(o(-.021, -.064, .06), o(-.024, -.09, .07), .0165, .0135, SKIN)]
    def W(p):
        w = np.zeros((len(p), 26)); y = p[:, 1]; elbow = smooth(((a[1] - y) / (a[1] - b[1]) - .86) / .28); wrist = smooth((h[1] + .012 - y) / .03); kn = smooth((h[1] - .066 - y) / .02); tip = smooth((h[1] - .106 - y) / .016)
        t = np.min([q.dist(p) for q in th], 0); f = np.min([q.dist(p) for q in fr], 0); d = smooth(.5 + (np.minimum(f, blobs[2].dist(p)) - t) / .012) * (y < h[1] - .02)
        w[:, ARM[1]] = 1 - elbow; w[:, FORE[1]] = elbow * (1 - wrist); w[:, HAND[1]] = wrist * (1 - kn); w[:, FING] = wrist * kn * (1 - tip); w[:, TIP] = wrist * kn * tip; w *= (1 - d)[:, None]; w[:, THUMB] = d; return w
    return blobs + fr + th, W
class Melt(Blob):
    """shapes already melted together with a softness of their own"""
    def __init__(s, blobs, blend, cut=(), color=0): s.blobs, s.blend, s.cut, s.color, s.to, s.r1 = blobs, blend, cut, color, None, 0; lo = np.min([np.minimum(b.at, b.at if b.to is None else b.to) - max(b.size.max(), b.r1) for b in blobs], 0); hi = np.max([np.maximum(b.at, b.at if b.to is None else b.to) + max(b.size.max(), b.r1) for b in blobs], 0); s.at, s.size = (lo + hi) / 2, (hi - lo) / 2
    def dist(s, p): return field(p, s.blobs, s.blend, s.cut)
class Swung(Blob):
    """a right arm lifted away from the body, on either side"""
    def __init__(s, inner, side): s.inner, s.side, s.color, s.to, s.r1 = inner, side, inner.color, None, 0; q = np.array([armed(flip(inner.at + inner.size * np.array(k), side), side) for k in ((1, 1, 1), (1, -1, 1), (-1, 1, 1), (-1, -1, 1), (1, 1, -1), (1, -1, -1), (-1, 1, -1), (-1, -1, -1))]); s.at, s.size = (q.min(0) + q.max(0)) / 2, (q.max(0) - q.min(0)) / 2
    def dist(s, p): return s.inner.dist(swing(p, jt('arm', s.side), -OPEN, s.side) * np.array([s.side, 1, 1]))
LEFT = {ARM[1]: ARM[-1], FORE[1]: FORE[-1], HAND[1]: HAND[-1], FING: 20, TIP: 21, THUMB: 24}
def bare_body(name, tris, region=None, cloth=(), creases=None, edges=(), height=.0042, hem=.0095):
    """Chest, arms and hands in one skin. A vest is part of the same surface: the skin is cut cleanly along the
    line where `region` crosses zero, everything inside becomes cloth raised a few millimetres, with a bound edge."""
    chest = [trunk(-.004, low=-.1, color=SKIN)] + [l for s in S2 for l in limb2('arm', s, [(-.1, .032, .046), (.06, .05, .06), (.18, .058, .064), (.32, .05, .055)], SKIN)] + [Blob((s * .07, 1.265, .067), (.064, .044, .027), SKIN) for s in S2] + [Blob((s * .06, 1.3, -.105), (.07, .08, .03), SKIN, (0, 0, s * .3)) for s in S2] + [limb((s * .02, 1.398, .055), (s * .15, 1.405, .0), .011, .011, SKIN) for s in S2] + [limb((s * .085, 1.388, -.026), (s * .165, 1.366, -.03), .033, .034, SKIN) for s in S2]
    grooves = [limb((0, .85, .132), (0, 1.3, .146), .008, .012, 0), limb((0, .85, -.134), (0, 1.35, -.157), .008, .012, 0)]; one, aw = arm_shape(); torso = Melt(chest, .02, grooves); arms = [Swung(Melt(one, .0052), s) for s in S2]
    def ripple(g):
        d = np.zeros(len(g))
        if region is None: return d
        near = np.abs(g[:, 0]) < .3; q = g[near]; k = smooth(-region(q) / .03); d[near] = k * (field(q, list(cloth), .016) - field(q, chest, .02, grooves) + (creases(q) if creases else 0)); return d
    reset(); hi = sculpt([torso] + arms, .0046, .0035, ripple=ripple); ob = lighter(hi, tris); bpy.data.objects.remove(hi); ob.data.calc_loop_triangles()
    p = verts(ob); t = np.array([x.vertices[:] for x in ob.data.loop_triangles]); cn = np.empty(len(ob.data.loops) * 3); ob.data.corner_normals.foreach_get('vector', cn); n = np.zeros_like(p); np.add.at(n, np.array([l.vertex_index for l in ob.data.loops]), cn.reshape(-1, 3)[:, [0, 2, 1]]); n /= np.linalg.norm(n, axis=1, keepdims=True); w = bones_of(ob)
    for s in S2:                                              # wrists, fingers and thumbs
        q = swing(p, jt('arm', s), -OPEN, s) * np.array([s, 1, 1]); far = (p[:, 0] * s > .24) & (q[:, 1] < J['fore'][1] + .06); k = aw(q[far]); m = np.zeros_like(k)
        for b in LEFT: m[:, b if s > 0 else LEFT[b]] = k[:, b]
        w[far] = m
    P0, N0, W0 = list(p), list(n), list(w); zone = np.zeros(len(t), int)
    def split(level, want, into):
        """cut every triangle of zone `want` along region = level; what lies inside joins zone `into`. Gives back the cut line."""
        nonlocal t, zone
        val = region(np.array(P0)) - level; made, out, z, line = {}, [], [], []
        def at(a, b):
            key = (min(a, b), max(a, b))
            if key not in made:
                a, b = key; lo, hi = (a, b) if val[a] < 0 else (b, a); u0, u1 = 0., 1.
                for _ in range(14): u = (u0 + u1) / 2; v = region((P0[lo] * (1 - u) + P0[hi] * u)[None])[0] - level; u0, u1 = (u, u1) if v < 0 else (u0, u)
                P0.append(P0[lo] * (1 - u) + P0[hi] * u); q = N0[lo] * (1 - u) + N0[hi] * u; N0.append(q / np.linalg.norm(q)); W0.append(W0[lo] * (1 - u) + W0[hi] * u); made[key] = len(P0) - 1
            return made[key]
        for tri, k in zip(t, zone):
            inside = val[tri] < 0
            if k != want or not inside.any(): out.append(tuple(tri)); z.append(k); continue
            if inside.all(): out.append(tuple(tri)); z.append(into); continue
            i = int(np.argmax(inside if inside.sum() == 1 else ~inside)); a, b, c = tri[i], tri[(i + 1) % 3], tri[(i + 2) % 3]; ab, ca = at(a, b), at(c, a); solo, rest = (into, want) if inside.sum() == 1 else (want, into)
            out += [(a, ab, ca), (ab, b, c), (ab, c, ca)]; z += [solo, rest, rest]; line.append((ab, ca) if solo == into else (ca, ab))
        t, zone = np.array(out), np.array(z); return line
    V, NN, WW, cls, tone, F = [], [], [], [], [], []
    if region is not None:
        rim = split(0., 0, 1); split(-hem, 1, 2)
    lift = lambda i, k: 0. if k == 0 else height if k == 2 else height + .0022 * smooth(1 + region(P0[i][None])[0] / hem)
    ids = {}
    def vert(i, k):
        if (i, k) not in ids: ids[i, k] = len(V); V.append(P0[i] + N0[i] * lift(i, k)); NN.append(N0[i]); WW.append(W0[i]); cls.append((SKIN, TRIM, TOP)[k]); tone.append(1.)
        return ids[i, k]
    F += [tuple(vert(i, k) for i in tri) for tri, k in zip(t, zone)]
    if region is not None:                                    # the little step from cloth down to skin
        side = {}
        def step(i):
            if i not in side:
                e = .002; g = np.array([region((P0[i] + np.eye(3)[a] * e)[None])[0] - region((P0[i] - np.eye(3)[a] * e)[None])[0] for a in range(3)]); g -= N0[i] * (g @ N0[i]); g /= max(np.linalg.norm(g), 1e-9); side[i] = len(V)
                for h, o, m in ((lift(i, 1), 0, N0[i] * .6 + g * .8), (lift(i, 1) * .55, .0012, g), (-.0012, .0008, g)): V.append(P0[i] + N0[i] * h + g * o); NN.append(m / np.linalg.norm(m)); WW.append(W0[i]); cls.append(TRIM); tone.append(.86)
            return side[i]
        for a, b in rim: x, y = step(a), step(b); F += [(x, y, y + 1), (x, y + 1, x + 1), (x + 1, y + 1, y + 2), (x + 1, y + 2, x + 2)]
    V, NN, WW = np.array(V), np.array(NN), np.array(WW); fn = np.cross(V[[f[1] for f in F]] - V[[f[0] for f in F]], V[[f[2] for f in F]] - V[[f[0] for f in F]]); want = NN[[f[0] for f in F]] + NN[[f[1] for f in F]] + NN[[f[2] for f in F]]; good = (fn * want).sum(1) > 0
    # the engine reads triangles the way the sculptor stores them, so keep its handedness
    first = np.array([x.vertices[:] for x in ob.data.loop_triangles][:400]); hand = np.sign(np.median((np.cross(p[first[:, 1]] - p[first[:, 0]], p[first[:, 2]] - p[first[:, 0]]) * n[first[:, 0]]).sum(1))); F = [f if g == (hand > 0) else (f[0], f[2], f[1]) for f, g in zip(F, good)]
    bpy.data.objects.remove(ob); ob = link('body', [P(*x) for x in V], F); ob.data.shade_smooth(); ob.data.normals_split_custom_set_from_vertices([tuple(x) for x in NN[:, [0, 2, 1]]])
    c = np.array(cls); n0 = len(c); ob['tone'] = tone; ob, c = trimmed_more(ob, c, tone, edges); q = verts(ob); W = np.concatenate([WW, np.zeros((len(q) - n0, 26))])
    for a in range(n0, len(q)): d = ((V - q[a]) ** 2).sum(1); near = np.argpartition(d, 5)[:5]; k = 1 / (d[near] + 1e-6); W[a] = (WW[near] * k[:, None]).sum(0) / k.sum()
    store(name, ob, c, np.array(ob['tone'][:]), W, moves(), .1)
def trimmed_more(ob, cls, tone, edges):
    if not edges: return ob, cls
    ob, c = trimmed(ob, cls, edges); return ob, c
def tops():
    neckhole = Blob((0, 1.468, .004), (.086, .055, .084), 0); collar = lambda c: Ring((0, 1.43, -.01), .079, .077, .0115, c, .24, .0165, 26)
    pit = lambda d, l=.045: [((side * .145, 1.27, .06), (side * .55, .8, 0), l, .09, d) for side in S2] + [((side * .145, 1.27, -.09), (side * .5, -.85, 0), l, .07, d * .45) for side in S2]
    waist = lambda d: [((side * .12, .96, z), (side * .35, 1, .1), .042, .1, d) for side in S2 for z in (.08, -.1)]
    hem = lambda grow=0.: Ring((0, .882, -.001), .199 + grow, .151 + grow, .0095, TRIM, 0, .024, 34); hollow = Loft((0, .92, 0), (0, .84, 0), [(0, .176, .127), (1, .18, .13)])
    slv = [(-.1, .036, .05), (.04, .054, .066), (.18, .066, .075), (.34, .076, .081), (.62, .082, .085)]
    yoke = [limb((s * .085, 1.394, -.026), (s * .172, 1.366, -.03), .036, .037, TOP) for s in S2]
    def cuffs(u, r): return [Ring(armed(jt('arm', s) + (jt('fore', s) - jt('arm', s)) * u, s), r, r, .0085, TRIM, 0, .019, 15) for s in S2]
    def turned(rings):                                  # lie each cuff square to its arm
        for r, s in zip(rings, S2): c, q = math.cos(OPEN * s), math.sin(OPEN * s); r.R = np.array([[c, -q, 0], [q, c, 0], [0, 0, 1.]]); r.size = np.full(3, r.rx + .02)
        return rings
    holes = [Loft(armed(jt('arm', s) + (jt('fore', s) - jt('arm', s)) * .48, s), armed(jt('arm', s) + (jt('fore', s) - jt('arm', s)) * .8, s), [(0, .05, .052), (1, .054, .056)]) for s in S2]
    tee = [trunk(.004)] + yoke + [l for s in S2 for l in limb2('arm', s, slv, TOP)]
    wear('tee', tee, 1900, [neckhole], edges=[collar(TRIM), hem()] + turned(cuffs(.605, .07)), creases=folds(*pit(.0036), *waist(.0034)))
    lng = [(-.1, .036, .05), (.04, .054, .066), (.18, .065, .073), (.4, .068, .072), (.8, .064, .066), (1, .064, .067), (1.2, .063, .064), (1.6, .056, .057), (1.86, .053, .054)]
    elbow = lambda d: [(armed(jt('fore', s), s), armed(jt('fore', s), s) - armed(jt('arm', s), s), .034, .085, d) for s in S2] + [(armed(jt('hand', s) * .75 + jt('fore', s) * .25, s), armed(jt('fore', s), s) - armed(jt('arm', s), s), .026, .07, d) for s in S2]
    wrist = [Ring(armed(jt('fore', s) + (jt('hand', s) - jt('fore', s)) * .9, s), .037, .039, .0085, TRIM, 0, .024, 12) for s in S2]
    lbase = [trunk(.004)] + yoke + [l for s in S2 for l in limb2('arm', s, lng, TOP)]
    wear('long', lbase, 2300, [neckhole], edges=[collar(TRIM), hem()] + turned(wrist), creases=folds(*pit(.0036), *waist(.0034), *elbow(.0036)))
    hood = [Blob((0, 1.405, -.1), (.115, .062, .075), TOP, (.25, 0, 0)), Blob((0, 1.37, -.125), (.075, .06, .045), TOP)] + [limb((s * .098, 1.415, -.075), (s * .038, 1.372, .083), .034, .017, TOP) for s in S2]
    pouch = [Slab((0, 1.005, .118), (.088, .045, .02), TOP, .015, (.03, 0, 0))]; cord = [limb((s * .032, 1.365, .098), (s * .036, 1.25, .137), .0042, .0055, PALE) for s in S2] + [Blob((s * .036, 1.245, .138), (.0065, .012, .0065), PALE) for s in S2]
    band = Ring((0, .895, -.001), .188, .139, .013, TRIM, 0, .028, 34)
    wear('hoodie', [trunk(.012)] + yoke + [l for s in S2 for l in limb2('arm', s, lng, TOP, .006)] + hood + pouch, 2900, edges=cord[:2] + [band] + turned([Ring(r.at, .038, .04, .01, TRIM, 0, .026, 12) for r in wrist]), cut=[neckhole, Blob((0, 1.43, -.095), (.075, .045, .045), 0)], blend=.013, creases=folds(*pit(.004, .055), *waist(.004), *elbow(.004)))
    # bare arms: vests, sports tops and the spa
    scoop = [Blob((0, 1.44, .045), (.084, .105, .1), 0), Blob((0, 1.455, -.09), (.08, .062, .07), 0)]; arm = [Blob((s * .205, 1.345, -.02), (.073, .1, .16), 0, (0, 0, s * .12)) for s in S2] + [limb((s * .275, 1.3, -.02), armed(jt('hand', s), s) + np.array([s * .2, -.15, 0]), .1, .16, 0) for s in S2]
    vest = lambda g: np.max([-b.dist(g) for b in scoop + arm], 0); top = lambda g: np.maximum(vest(g), 1.137 + .012 * np.clip(-g[:, 2] / .12, -1, 1) - g[:, 1])
    bosom = [Blob((s * .07, 1.265, .072), (.072, .05, .034), TOP) for s in S2]
    bare_body('bare', 4300); bare_body('tank', 4400, vest, [trunk(.003)] + bosom, folds(*waist(.0034)), [Ring((0, .885, -.001), .1945, .1455, .0075, TRIM, 0, .013)]); bare_body('bra', 4400, top, [trunk(.0)] + bosom)
    neck = [Loft((0, 1.36, -.032), (0, 1.555, -.008), [(0, .1, .07), (.28, .073, .064), (.5, .058, .058), (.8, .054, .06), (1, .05, .058)], SKIN)] + [limb((s * .012, 1.4, .04), (s * .05, 1.52, -.012), .011, .013, SKIN) for s in S2]
    def nw(p): W = np.zeros((len(p), 26)); h = smooth((p[:, 1] - 1.47) / .06); c = 1 - smooth((p[:, 1] - 1.385) / .05); W[:, HEAD] = h; W[:, CHEST] = c * (1 - h); W[:, NECK] = (1 - c) * (1 - h); return W
    wear('neck', neck, 420, blend=.012, voxel=.005, W=nw, arms=False)

def outline(blobs, blend, pts, r, color, lift=0., face=1):
    """a cord laid along the front of a sculpted shape, through these (x, y) points"""
    z = np.linspace(.32, .0, 240); at = []
    for x, y in pts: g = np.stack([np.full(240, x), np.full(240, y), z * face], 1); f = field(g, blobs, blend) < 0; at.append(np.array([x, y, (z[int(np.argmax(f))] + lift) * face]))
    return [limb(at[i], at[i + 1], r, r, color) for i in range(len(at) - 1)]
def laid(blobs, blend, quad, thick, color, n=(7, 6), lift=0.):
    """a patch of cloth that follows the front of a sculpted shape: a pocket, a flap, a collar. `quad` is its corners (x, y), going round"""
    a, b, c, d = (np.array(q, float) for q in quad); U, V = n; P = np.array([(a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v for v in np.linspace(0, 1, V + 1) for u in np.linspace(0, 1, U + 1)])
    z = np.linspace(.3, -.02, 220); q = np.stack([np.repeat(P, 220, 0)[:, 0], np.repeat(P, 220, 0)[:, 1], np.tile(z, len(P))], 1); f = field(q, blobs, blend).reshape(len(P), -1) < 0; z = z[f.argmax(1)]; G = np.stack([P[:, 0], P[:, 1], z], 1).reshape(V + 1, U + 1, 3)
    du, dv = np.gradient(G, axis=1), np.gradient(G, axis=0); N = np.cross(du, dv); N *= np.sign(N[..., 2:3]); N /= np.linalg.norm(N, axis=2, keepdims=True); i, j = np.meshgrid(np.arange(U + 1), np.arange(V + 1)); rim = (i == 0) | (i == U) | (j == 0) | (j == V)
    top = G + N * np.where(rim, thick * .62, thick)[..., None] + N * lift; low = G + N * (lift - .003); k = lambda j, i: j * (U + 1) + i; m = (U + 1) * (V + 1); loop = [k(0, i) for i in range(U)] + [k(j, U) for j in range(V)] + [k(V, i) for i in range(U, 0, -1)] + [k(j, 0) for j in range(V, 0, -1)]
    return Mesh3(np.concatenate([top.reshape(-1, 3), low.reshape(-1, 3)[loop]]), [(k(j, i), k(j, i + 1), k(j + 1, i + 1), k(j + 1, i)) for j in range(V) for i in range(U)] + [(loop[q], m + q, m + (q + 1) % len(loop), loop[(q + 1) % len(loop)]) for q in range(len(loop))], color)
def coats():
    lng = lambda k: [(-.1, .04 + k, .054 + k), (.04, .06 + k, .072 + k), (.18, .067 + k, .075 + k), (.4, .069 + k, .073 + k), (.8, .066 + k, .068 + k), (1.2, .064 + k, .065 + k), (1.6, .059 + k, .06 + k), (1.91, .054 + k, .055 + k)]
    sleeves = lambda k: [l for s in S2 for l in limb2('arm', s, lng(k), TOP)]; yoke = lambda k: [limb((s * .085, 1.394, -.026), (s * .176, 1.366, -.03), .038 + k, .04 + k, TOP) for s in S2]
    wrist = lambda rx, r, ry, ribs: [Ring(armed(jt('fore', s) + (jt('hand', s) - jt('fore', s)) * .91, s), rx, rx + .002, r, TRIM, 0, ry, ribs) for s in S2]
    def turned(rings):
        for r, s in zip(rings, S2): c, q = math.cos(OPEN * s), math.sin(OPEN * s); r.R = np.array([[c, -q, 0], [q, c, 0], [0, 0, 1.]]); r.size = np.full(3, r.rx + .02)
        return rings
    # ---- a padded jacket: down in quilted rolls, zipped to the chin, with its hood folded back
    def quilt(g):
        v = (g[:, 1] - .905) / .056; body = trunk().dist(g)
        for s in S2:
            a, h = armed(jt('arm', s), s), armed(jt('hand', s), s); d = (h - a) / np.linalg.norm(h - a); t = (g - a) @ d; off = np.linalg.norm(g - a - t[:, None] * d, axis=1); v = np.where((off < .115) & (t > .055) & (g[:, 0] * s > 0) & (off - .075 < body), t / .0545 + .3, v)
        line = 1 - np.abs(np.sin(v * math.pi)) ** .55; zipped = np.exp(-(g[:, 0] / .009) ** 2) * (g[:, 2] > 0) * (g[:, 1] < 1.47)
        top = 1 - .75 * smooth((g[:, 1] - 1.335) / .05) * smooth((np.abs(g[:, 0]) - .1) / .05); top = top * (1 - .62 * smooth((g[:, 1] - 1.42) / .03)); return .0165 * line * top + .006 * zipped + .0012 * np.sin(g[:, 0] * 95 + g[:, 1] * 40) * np.sin(g[:, 2] * 80 + g[:, 1] * 55)
    hood = [Blob((0, 1.425, -.118), (.128, .07, .082), TOP, (.3, 0, 0)), Blob((0, 1.375, -.142), (.09, .062, .05), TOP)] + [limb((s * .1, 1.44, -.075), (s * .062, 1.425, .07), .042, .03, TOP) for s in S2]
    chin = [Loft((0, 1.38, -.012), (0, 1.505, .0), [(0, .138, .128), (.4, .12, .114), (.8, .111, .108), (1, .104, .102)], TOP, None)]
    P = [trunk(.027)] + yoke(.016) + sleeves(.012) + chin + hood; well = Loft((0, 1.43, -.004), (0, 1.56, .004), [(0, .076, .078), (.5, .09, .09), (1, .1, .1)])
    zipper = outline([trunk(.027)] + chin, .016, [(0, y) for y in np.linspace(.915, 1.47, 9)], .0042, DARK, -.0065)
    wear('puffer', P, 6200, [well], edges=[Ring((0, .888, -.001), .2, .152, .0125, TRIM, 0, .016)] + turned(wrist(.045, .009, .013, 0)) + zipper + [limb((0, 1.466, .106), (.002, 1.436, .12), .004, .0055, PALE)], creases=quilt, blend=.014, voxel=.0056, reach=.075)
    # ---- a soft leather flying jacket, hanging open over a dark shirt
    gap = lambda y: np.interp(y, [.88, .95, 1.1, 1.25, 1.36, 1.46], [.012, .024, .038, .052, .066, .078])
    leather = [trunk(.019, low=-.075)] + yoke(.01) + sleeves(.008); front = [trunk(.019)]
    rim = [limb((s * .1, 1.425, .03), (s * .075, 1.448, -.062), .02, .021, TOP) for s in S2] + [limb((.075, 1.448, -.062), (-.075, 1.448, -.062), .021, .021, TOP)]
    collar = [laid(leather, .01, [(s * .07, 1.425), (s * .135, 1.395), (s * .128, 1.292), (s * .066, 1.345)], .009, LACE, (6, 7), .002) for s in S2]
    pockets = [q for s in S2 for q in (laid(leather, .01, [(s * .082, 1.045), (s * .168, 1.045), (s * .168, .955), (s * .082, .955)], .0055, TOP, (7, 6)), laid(leather, .01, [(s * .077, 1.054), (s * .173, 1.054), (s * .171, 1.018), (s * .079, 1.018)], .0055, LACE, (7, 3), .005))]
    seams = lambda g: .0032 * sum(np.exp(-(((np.abs(g[:, 0]) - .178) - (1.36 - g[:, 1]) * .1) / .0042) ** 2) * (g[:, 1] > 1.2) for _ in (0,)); soft = folds(*[((s * .16, 1.25, .07), (s * .5, .85, 0), .05, .09, .0042) for s in S2], *[((s * .12, .98, z), (s * .3, 1, .1), .05, .11, .0042) for s in S2 for z in (.09, -.1)], *[(armed(jt('fore', s), s), armed(jt('fore', s), s) - armed(jt('arm', s), s), .036, .1, .0045) for s in S2])
    shirt = [trunk(.003, color=COLLAR), Loft((0, 1.4, -.008), (0, 1.462, -.004), [(0, .088, .084), (1, .078, .078)], COLLAR)]; points = [laid(shirt, .016, [(s * .012, 1.425), (s * .06, 1.44), (s * .062, 1.385), (s * .03, 1.362)], .006, TOE, (4, 4), .001) for s in S2]
    buttons = [limb(q.at, q.at + np.array([0, .0008, .0035]), .0062, .0048, PALE) for q in outline([trunk(.003)], .016, [(0, y) for y in (1.03, 1.12, 1.21, 1.3, 1.36)], .003, PALE, .001)]
    zips = [c for s in S2 for c in outline(front, .016, [(s * (gap(y) + .003), y) for y in np.linspace(.925, 1.35, 8)], .0036, PALE, -.0005)]
    wear('flight', leather + rim, 3400, [Blob((0, 1.475, .004), (.084, .06, .08), 0), Where(lambda g: np.minimum(gap(g[:, 1]) - np.abs(g[:, 0]), g[:, 2] - .0))], blend=.01, voxel=.0056, creases=lambda g: seams(g) + soft(g),
         edges=[Ring((0, .889, -.001), .2, .152, .0125, TRIM, 0, .028, 44)] + turned(wrist(.042, .0115, .026, 14)) + zips + collar + pockets + points + buttons, shells=[((shirt, lambda g: np.maximum(np.abs(g[:, 0]) - .1, .012 - g[:, 2]), [Loft((0, 1.42, -.004), (0, 1.56, .004), [(0, .062, .066), (.5, .074, .076), (1, .09, .092)])]), 800)], reach=.09)
    # ---- a very large grey suit jacket, three buttons done up, over a white shirt. (The game makes it as wide as it needs to be.)
    lng = lambda k: [(-.1, .05 + k, .06 + k), (.04, .068 + k, .08 + k), (.18, .076 + k, .085 + k), (.5, .08 + k, .083 + k), (1, .079 + k, .08 + k), (1.5, .074 + k, .075 + k), (1.84, .071 + k, .072 + k)]
    box = [Loft((0, .8, 0), (0, 1.36, -.012), [(0, .222, .165), (.3, .222, .164), (.62, .224, .163), (.86, .225, .152), (1, .206, .122)], TOP)]; pads = [limb((s * .06, 1.392, -.024), (s * .196, 1.383, -.03), .042, .046, TOP) for s in S2]
    J3 = box + pads + sleeves(0); v = lambda y: np.interp(y, [1.16, 1.24, 1.42], [0, .024, .068])
    lap = [laid(J3, .01, [(s * .066, 1.425), (s * .128, 1.4), (s * .115, 1.3), (s * .008, 1.165)], .008, TOP, (6, 9), .002) for s in S2] + [laid(J3, .01, [(s * .069, 1.43), (s * .13, 1.405), (s * .142, 1.358), (s * .1, 1.362)], .012, TOP, (6, 4), .004) for s in S2]
    flaps = [laid(J3, .01, [(s * .075, .975), (s * .175, .975), (s * .175, .93), (s * .075, .93)], .006, TOP, (7, 3), .001) for s in S2] + [laid(J3, .01, [(-.085, 1.262), (-.155, 1.27), (-.155, 1.248), (-.085, 1.24)], .005, TOP, (6, 2), .001)]
    done = [limb(q.at, q.at + np.array([0, .0008, .005]), .0098, .0085, PALE) for q in outline(J3, .012, [(.004, y) for y in (1.135, 1.055, .975, .95)], .003, PALE, .001)[:3]]
    front = lambda g: .0035 * np.exp(-((g[:, 0] + .012 + (1.0 - np.minimum(g[:, 1], 1.0)) * -.05) / .004) ** 2) * (g[:, 2] > 0) * (g[:, 1] < 1.17)
    hang = folds(*[(armed(jt('fore', s), s), armed(jt('fore', s), s) - armed(jt('arm', s), s), .036, .1, .005) for s in S2], *[((s * .13, 1.0, z), (s * .5, 1, .1), .055, .12, .0035) for s in S2 for z in (.12, -.12)])
    white = [trunk(.004, color=COLLAR), Loft((0, 1.4, -.008), (0, 1.462, -.004), [(0, .088, .084), (1, .078, .078)], COLLAR)]; tips = [laid(white, .016, [(s * .008, 1.43), (s * .06, 1.445), (s * .066, 1.385), (s * .034, 1.352)], .006, TOE, (4, 4), .001) for s in S2]
    cuffs = turned([Ring(armed(jt('fore', s) + (jt('hand', s) - jt('fore', s)) * .92, s), .052, .054, .006, TOE, 0, .02, 0) for s in S2])
    wear('suit', J3, 4200, [Blob((0, 1.475, .004), (.084, .06, .08), 0), Where(lambda g: np.minimum(v(g[:, 1]) - np.abs(g[:, 0]), np.minimum(g[:, 2], g[:, 1] - 1.16)))], blend=.012, voxel=.006, creases=lambda g: front(g) + hang(g),
         edges=lap + flaps + done + tips + cuffs, shells=[((white, lambda g: np.maximum(np.abs(g[:, 0]) - .1, np.maximum(.012 - g[:, 2], 1.1 - g[:, 1])), [Loft((0, 1.42, -.004), (0, 1.56, .004), [(0, .062, .066), (.5, .074, .076), (1, .09, .092)])]), 700)], reach=.09)
def bottoms():
    seat = lambda c=LEGS, g=0.: [Loft((0, 1.0, 0), (0, .815, 0), [(0, .141 + g, .1 + g), (.3, .152 + g, .112 + g), (.5, .165 + g, .12 + g), (.8, .16 + g, .118 + g), (1, .12 + g, .1 + g)], c), *[Blob((s * .062, .89, -.042), (.08, .078, .072), c) for s in S2]]
    waistband = Ring((0, .985, 0), .1425, .1015, .0055, TRIM, 0, .015); fly = [((s * .07, .9, .1), (s * .7, 1, 0), .034, .075, .003) for s in S2] + [((s * .07, .84, -.1), (s * .3, 1, 0), .034, .07, .003) for s in S2]
    at = lambda u, s: legged(jt('thigh', s) + (jt('shin', s) - jt('thigh', s)) * u if u <= 1 else jt('shin', s) + (jt('foot', s) - jt('shin', s)) * (u - 1), s)
    down = lambda s: at(1, s) - at(0, s)
    knee = lambda d: [(at(1.02, s) , down(s), .04, .1, d) for s in S2]; ankle = lambda d, u=1.78: [(at(u, s), down(s), .03, .075, d) for s in S2]
    def square(rings):
        for r, s in zip(rings, S2): c, q = math.cos(STANCE * s), math.sin(STANCE * s); r.R = np.array([[c, -q, 0], [q, c, 0], [0, 0, 1.]]); r.size = np.full(3, max(r.rx, r.rz) + .02)
        return rings
    def cuff(u, rx, rz, r, h, c=TRIM): return square([Ring(at(u, s), rx, rz, r, c, 0, h, 12 if u == 1.82 else 0) for s in S2])
    legs = lambda rings, c=LEGS: [l for s in S2 for l in limb2('leg', s, rings, c)]
    pockets = [limb((s * .148, .95, .055), (s * .163, .88, .02), .0045, .0045, LEGS) for s in S2]
    ln = lambda *p: [limb(p[i], p[i + 1], .0019, .0019, LEGS) for i in range(len(p) - 1)]
    sewn = ln((0, .97, .117), (0, .92, .129), (0, .872, .124)) + ln((.03, .97, .1155), (.03, .915, .126), (.018, .888, .126), (0, .876, .125)) + sum([ln((s * .085, .972, .104), (s * .108, .935, .107), (s * .15, .918, .078)) for s in S2], [])
    run = dict(arms=False, legs=True)
    wear('trousers', seat() + pockets + legs([(.0, .104, .119), (.36, .102, .114), (.76, .097, .105), (1, .094, .101), (1.3, .092, .098), (1.7, .092, .099), (1.93, .092, .1)]) + [], 2500, edges=[waistband] + sewn + cuff(1.86, .0785, .0855, .0085, .0275), creases=folds(*fly, *knee(.0026), *ankle(.0026)), **run)
    wear('joggers', seat() + pockets + legs([(.0, .105, .12), (.36, .1, .115), (.76, .092, .102), (1, .088, .095), (1.3, .084, .089), (1.6, .078, .083), (1.8, .066, .07)]) + [], 2500, edges=[waistband] + cuff(1.82, .046, .05, .0095, .024), creases=folds(*fly, *knee(.0042), *ankle(.0042, 1.66)), **run)
    wear('leggings', seat(g=-.004) + legs([(.0, .1, .114), (.36, .095, .109), (.76, .078, .086), (1, .07, .077), (1.12, .064, .07), (1.32, .065, .073), (1.6, .053, .058), (1.86, .043, .047)]) + [], 2300, edges=[waistband] + cuff(1.85, .035, .039, .003, .007), creases=folds(*knee(.0014), *ankle(.0016)), **run)
    wear('shorts', seat() + pockets + legs([(.0, .105, .12), (.36, .106, .12), (.76, .108, .119)]) + [], 1700, edges=[waistband] + cuff(.75, .0885, .0975, .005, .012), creases=folds(*fly, *[(at(.55, s), down(s), .05, .1, .003) for s in S2]), **run)
    calf = [l for s in (1,) for l in limb2('leg', s, [(.62, .074, .082)] + LEG_R[2:], SKIN)] + [Blob(at(1.0, 1) + np.array([0, .004, .036]), (.036, .042, .026), SKIN), Blob(at(1.3, 1) + np.array([.004, 0, -.026]), (.042, .085, .036), SKIN)]
    wear('leg', calf, 760, blend=.014, **run)

def hand():
    """a whole right arm down to the fingertips: smooth and simple, with a soft mitten of a hand"""
    blobs, W = arm_shape(); wear('arm', blobs, 1500, blend=.0052, voxel=.004, W=W, arms=False, reach=.05)

def feet():
    j = J['foot'] + (0, -.033, .056); o = lambda x, y, z: j + np.array([x, y, z])
    foot_w = lambda p: np.eye(26)[np.full(len(p), FOOT[1])]
    grown = lambda bs, k, c: [Blob(b.at, b.size + k, c, to=b.to, r1=b.r1 + k) if b.to is not None else again(b, k, c) for b in bs]
    def again(b, k, c): n = Blob(b.at, b.size + k, c); n.R = b.R; return n
    def plan(w, z0, z1, toe=0., n=30):
        """the outline of a sole: half widths along the foot, leaning towards the big toe"""
        out = []
        for i in range(n): a = i / n * 6.28318; u = (1 - math.cos(a)) / 2; side = 1 if math.sin(a) >= 0 else -1; k = float(np.interp(u, *zip(*w))) * abs(math.sin(a)) ** .62; out.append((side * k + toe * u * u, z0 + (z1 - z0) * u))
        return out
    # trainers: a shaped foam sole on a dark tread, a stitched toe cap and heel, a padded collar, flat laces and a bow
    up = [Blob(o(-.001, -.008, .07), (.048, .037, .06), UPPER), Blob(o(0, -.002, .016), (.0445, .044, .07), UPPER), Blob(o(0, -.004, -.058), (.0405, .046, .046), UPPER), limb(o(0, .046, -.022), o(0, .012, .066), .031, .026, UPPER), limb(o(0, .042, -.053), o(0, -.01, -.056), .0405, .043, UPPER)]
    mouth = [limb(o(0, .15, -.06), o(0, .068, -.053), .035, .032, 0)]
    cap = (grown(up, .0022, TOE), lambda q: np.maximum(j[2] + .078 + 6 * (q[:, 0] - j[0]) ** 2 - q[:, 2], 0) - np.maximum(q[:, 2] - (j[2] + .078 + 6 * (q[:, 0] - j[0]) ** 2), 0))
    counter = (grown(up, .0022, TOE), lambda q: np.maximum(q[:, 2] - (j[2] - .07 - .35 * (q[:, 1] - j[1])), q[:, 1] - (j[1] + .024)))
    foam = plan([(0, .036), (.25, .041), (.45, .0425), (.7, .053), (.88, .047), (1, .034)], j[2] - .108, j[2] + .137, -.004)
    sole = [Slice(foam, [(-.0385, .003), (-.034, -.0015), (-.02, -.0025), (-.0135, .0005), (-.012, .006)], j[1], SOLE, rise=.007), Slice(foam, [(-.0515, .004), (-.049, .0005), (-.0385, .0005), (-.037, .003)], j[1], COLLAR, rise=.007)]
    lace = [hug(up, .0055, o(0, -.004, z), [(math.sin(a), math.cos(a), .25) for a in np.linspace(-.72, .72, 7)], (0, 0, .0085), LACE, .0042) for z in (.004, .022, .040, .058)]
    bow = [Ring(o(s * .0175, .0615, .006), .0165, .0085, .0036, LACE, .75) for s in S2] + [limb(o(0, .06, .008), o(s * .029, .044, .034), .0036, .0032, LACE) for s in S2] + [limb(o(-.004, .0605, .007), o(.004, .0605, .007), .0055, .0055, LACE)]
    tongue = [hug([limb(o(0, .062, -.026), o(0, .03, .03), .026, .025, 0)], .004, o(0, .02, z), [(math.sin(a), math.cos(a), 0) for a in np.linspace(-.7, .7, 5)], (0, 0, .03), COLLAR, .004) for z in (-.012,)]
    wear('trainer', up, 820, edges=sole + lace + bow + tongue + [Ring(o(0, .066, -.054), .034, .038, .0078, COLLAR, -.16, .0095)], cut=mouth, blend=.0055, voxel=.0036, W=foot_w, arms=False, reach=.05, shells=[(cap, 150), (counter, 130)])
    # climbing shoes: a snug bright upper, thin rubber wrapped up over the toe and heel, and two flat straps
    up = [Blob(o(-.004, -.014, .076), (.041, .031, .05), UPPER, (.16, 0, 0)), Blob(o(0, -.006, .018), (.0415, .041, .068), UPPER), Blob(o(0, -.004, -.056), (.036, .044, .04), UPPER), limb(o(0, .04, -.026), o(0, .004, .056), .0295, .024, UPPER), limb(o(0, .048, -.053), o(0, -.012, -.055), .0375, .039, UPPER)]
    rand = (grown(up, .003, SOLE), lambda q: (q[:, 1] - j[1]) - (-.021 + .024 * smooth((q[:, 2] - j[2] - .045) / .05) + .032 * smooth((-.05 - q[:, 2] + j[2]) / .035)))
    tread = plan([(0, .026), (.25, .031), (.45, .034), (.7, .0425), (.88, .034), (1, .016)], j[2] - .09, j[2] + .119, -.01)
    sole = [Slice(tread, [(-.0505, .005), (-.0475, .0005), (-.037, .0005), (-.024, .009)], j[1], SOLE, rise=-.002)]
    strap = [hug(up, .0042, o(0, -.008, z), [(math.sin(a), math.cos(a), t) for a in np.linspace(-1.9, 1.75, 13)], (.0, .0, .0185), LACE, .0034, skew=k) for z, t, k in ((.0, .22, .012), (.031, .3, -.012))]
    wear('climber', up, 620, edges=sole + strap + [Ring(o(0, .072, -.055), .033, .036, .0055, COLLAR, -.14, .0075), Ring(o(0, .078, -.096), .009, .004, .0028, LACE, 1.4)], cut=[limb(o(0, .15, -.06), o(0, .072, -.053), .034, .031, 0)], blend=.0042, voxel=.0036, W=foot_w, arms=False, reach=.05, shells=[(rand, 460)])
    bare = [Blob(o(0, -.017, .03), (.041, .028, .073), SKIN), Blob(o(0, -.006, -.045), (.032, .04, .038), SKIN), limb(o(0, .045, -.055), o(0, .0, .02), .036, .028, SKIN), Blob(o(-.004, -.024, .07), (.042, .021, .036), SKIN)] + [limb(o(-.029 + i * .0148, -.027, .084 - i * .005), o(-.03 + i * .0148, -.029, .114 - i * i * .0018 - i * .003), .0118 - i * .0009, .0108 - i * .0009, SKIN) for i in range(5)]
    wear('barefoot', bare, 650, blend=.006, voxel=.004, W=foot_w, arms=False, reach=.06)

# ---- heads, in units of the face (the head is about 0.4 across; the game scales it down)
def headpiece(name, blobs, tris, cut=(), blend=.02, voxel=.0075, ripple=None, drop=None, reach=.12, dark=.5, tone=None):
    reset(); hi = sculpt(blobs, voxel, blend, cut, ripple); ob = lighter(hi, tris); p = verts(ob); bpy.data.objects.remove(hi); W = None
    if drop: k = smooth((drop[0] - p[:, 1]) / drop[1]); W = np.zeros((len(p), 26)); W[:, HEAD] = 1 - k; W[:, CHEST] = k
    store(name, ob, which(ob, blobs), None if tone is None else tone(p), W, (), reach, dark)
def heads():
    # a tall, soft egg of a head with a round nose and generous ears
    for name, jaw, chin, nz in (('head_a', .151, .15, 1.), ('head_b', .14, .145, .8)):
        b = [Blob((0, .01, .008), (.178, .226, .178), SKIN), Blob((0, -.098, .024), (jaw, chin, .148), SKIN)] + [Blob((s * .1, -.082, .09), (.052, .05, .056), SKIN) for s in S2]
        nose = [limb((0, .0, .176), (0, -.045, .194), .012 * nz, .024 * nz, SKIN), Blob((0, -.056, .2), (.0355 * nz, .032 * nz, .033 * nz), SKIN)]
        ear = [Blob((s * .19, -.036, -.008), (.0235, .058, .041), SKIN, (0, s * -.42, s * -.1)) for s in S2] + [Blob((s * .183, -.084, .002), (.016, .02, .018), SKIN) for s in S2]
        cups = [Blob((s * .2145, -.03, .012), (.0165, .036, .0225), SKIN, (0, s * -.42, 0)) for s in S2]
        headpiece(name, b + nose + ear, 1900, cups, blend=.011, voxel=.0068, reach=.07, dark=.62)

ON, MID = np.array([.184, .222, .186]), np.array([0, .016, .0])
def on(az, ph, lift=0.):
    """a point on the scalp: az 0 is the face, ph 0 the crown"""
    d = np.array([math.sin(ph) * math.sin(az), math.cos(ph), math.sin(ph) * math.cos(az)]); return MID + d * (ON + lift)
def strand(pts, r0, r1, color=HAIR):
    n = len(pts) - 1; k = [r0 + (r1 - r0) * (i / n) ** 1.4 for i in range(n + 1)]; return [limb(pts[i], pts[i + 1], k[i], k[i + 1], color) for i in range(n)]
def grain(depth, n, tie=None):
    """fine grooves that follow the way the hair is combed"""
    def f(g):
        q = g - np.array([0, .2, -.03]) if tie is None else g - np.array(tie); a = np.arctan2(q[:, 0], q[:, 2] if tie is None else q[:, 1]); return depth * (np.sin(a * n + 3 * g[:, 1] * 6) + .5 * np.sin(a * n * 2.3 + 1.3))
    return f
FACE = [Blob((0, -.075, .19), (.15, .18, .165), 0)]
def scalp(lift, low=.0, back=-.1): return [Blob((0, .048, -.01), (.184 + lift, .194 + lift, .18 + lift), HAIR), Blob((0, -.025, -.062), (.18 + lift * .6, .155 - back * .1, .128 + lift * .6), HAIR)]
def hairs():
    rng = np.random.default_rng(11); jit = lambda k: float(rng.uniform(-k, k))
    def crop(name, lift, r, tips, front, swirl, tris, up=0., more=()):
        b = scalp(lift * .35) + list(more)
        for ring, (p0, n) in enumerate(((.12, 6), (.5, 9), (.85, 13))):
            for i in range(n):
                az = (i + .5 * (ring % 2)) / n * 6.283 + jit(.1); face = max(0, math.cos(az)); edge = (1.02 if name != 'hair_crop' else .93) * face ** .5 + (1 - face ** .5) * (2.05 if math.cos(az) < -.2 else 1.52); end = min(edge + jit(.05) + face * .13 * (1 if i % 2 else -.7), p0 + tips * (1.15 if face < .3 else front))
                if p0 > edge - .1: continue
                pts = [on(az + swirl * t * (.4 + face), p0 + (end - p0) * t, lift * (1.05 - .55 * t * t) + up * face * math.sin(t * 2.2)) for t in (0, .33, .66, 1)]; b += strand(pts, r * (1 + jit(.12)), r * .24)
        b += [limb((s * .19, .045, .05), (s * .186, -.03, .058), .021, .012, HAIR) for s in S2]
        headpiece(name, b, tris, FACE, blend=.0075, voxel=.0066, ripple=grain(.0011, 34))
    crop('hair_short', .036, .053, .78, .95, .62, 2100); crop('hair_crop', .015, .04, .55, .7, .25, 1800); crop('hair_tidy', .011, .034, .56, .55, .2, 1900, up=.026); crop('hair_swept', .036, .052, .74, .45, .3, 2100, up=.07)
    # clippers all over: a close cap with a clean hairline, dipping to a sideburn in front of each ear
    cap = [Blob((0, .014, .004), (.1845, .2325, .1845), HAIR), Blob((0, -.03, -.03), (.176, .16, .158), HAIR)]
    shaved = [Blob((0, -.05, .215), (.139, .168, .15), 0)] + [Blob((s * .2, -.085, -.004), (.06, .085, .05), 0) for s in S2] + [Blob((0, -.3, -.02), (.4, .165, .4), 0)]
    headpiece('hair_buzz', cap, 900, shaved, blend=.008, voxel=.0066, ripple=lambda g: .0007 * np.sin(g[:, 0] * 420) * np.sin(g[:, 1] * 420) * np.sin(g[:, 2] * 420))
    # tight curls, all over
    b = scalp(.008); k = 0
    for i in range(74):
        y = 1 - (i + .5) / 74 * 1.6; a = i * 2.39996; q = math.sqrt(max(0, 1 - y * y)); d = np.array([math.cos(a) * q, y, math.sin(a) * q])
        if d[2] > .5 and y < .42 or (y < -.1 and d[2] > .1): continue
        top = max(0, y - .1); c = np.array([0, .05, -.01]) + d * (np.array([.184, .19, .18]) + .035 * top + jit(.012)); r = .037 + .021 * top + jit(.007); b.append(Blob(c, r, HAIR)); t = np.cross(d, [0, 1, .3]); t /= np.linalg.norm(t); b.append(Blob(c + t * r * .7 + d * .01, r * .66, HAIR))
    headpiece('hair_curly', b, 2700, FACE, blend=.0055, voxel=.0066)
    def curtain(name, y1, tris, drop=None):
        b = scalp(.016); n = 21
        for i in range(n):
            az = .92 + (6.283 - 1.84) * i / (n - 1); s = 1 if az < math.pi else -1; back = -math.cos(az); low = y1 + .02 * jit(1) + (.02 if back < 0 else 0); tuck = .018 if name == 'hair_bob' else .0
            top = [on(az * .97 + .09 * s * (1 - t), .16 + t * 1.42, .024 + .006 * (i % 2)) for t in (0, .35, .7, 1)]; e = top[-1]; out = np.array([math.sin(az), 0, math.cos(az)]); fall = [e + out * .012 * math.sin(t * 3) - out * tuck * 2.2 * t ** 3 + np.array([0, (low - e[1]) * t, -.012 * t]) for t in (.34, .67, 1)]
            b += strand(top + fall, .039 + jit(.004), .021 if name == 'hair_bob' else .015)
        for s in S2:
            for j, w in enumerate((.35, .62, .9)): b += strand([on(s * (.04 + .1 * j), .3 + .2 * j, .026), on(s * w * .72, .74 + .06 * j, .034), on(s * w * 1.25, 1.12 + .1 * j, .024), on(s * (w * 1.1 + .42), 1.5 + .12 * j, .014)], .034, .02)
        headpiece(name, b, tris, [Blob((0, -.1, .2), (.142, .205, .165), 0)], blend=.0075, voxel=.0072, ripple=grain(.0014, 48), drop=drop)
    curtain('hair_bob', -.17, 2300); curtain('hair_long', -.34, 2600, (-.08, .22))
    def tied(name, tie, extra, tris):
        b = scalp(.006); T = np.array(tie); d0 = (T - MID) / ON; d0 /= np.linalg.norm(d0)
        for i in range(24):
            az = (i + .5) / 24 * 6.283; f = max(0, math.cos(az)); e = on(az, 1.03 * f ** .5 + (1 - f ** .5) * (1.95 if math.cos(az) < -.2 else 1.5)); d1 = (e - MID) / ON; pts = []
            for t in (0, .3, .6, .9): m = d1 * (1 - t) + d0 * t + np.array([0, .16 * math.sin(t * 3) * f, 0]); m /= np.linalg.norm(m); pts.append(MID + m * (ON + .011 + .02 * math.sin(t * 3)))
            b += strand(pts, .03, .026)
        headpiece(name, b + extra, tris, FACE, blend=.0075, voxel=.0068, ripple=grain(.0012, 40, tie))
    tail = [strand([(q * .02, .1, -.215), (q * .045, .1, -.285), (q * .06, .02, -.322), (q * .05, -.09, -.312), (q * .03, -.19 - .02 * abs(q), -.285)], .034, .012) for q in (-1, -.35, .35, 1)]
    tied('hair_ponytail', (0, .095, -.205), sum(tail, []) + [Ring((0, .1, -.232), .034, .034, .014, TRIM, 1.45)], 2300)
    knot = [Blob((0, .14, -.225), (.058, .058, .054), HAIR)] + sum([strand([np.array([0, .14, -.228]) + np.array([math.cos(a + t * 2.1) * .064 * math.sin(.35 + t * 1.25), math.sin(a + t * 2.1) * .064 * math.sin(.35 + t * 1.25), .035 - .085 * t]) for t in (0, .33, .66, 1)], .024, .02) for a in np.arange(5) * 1.2566], [])
    tied('hair_bun', (0, .125, -.195), knot + [Ring((0, .126, -.188), .044, .044, .014, TRIM, 1.35)], 2300)
    plait = []
    for i in range(9): u = i / 8; c = np.array([.0, .07 - u * .4, -.235 - .05 * math.sin(u * 2.4) + u * .035]); w = .031 - u * .012; plait += [limb(c + (s * w * 1.0, .026, -.004 * s), c + (-s * w * .1, -.024, .008), w, w * .72, HAIR) for s in S2]
    e = np.array([0, -.35, -.232]); plait += [Ring(e, .017, .017, .009, TRIM), *strand([e, e + (0, -.03, 0), e + (.004, -.065, .004)], .019, .007)]
    tied('hair_braid', (0, .08, -.205), plait + [Ring((0, .085, -.225), .032, .032, .012, TRIM, 1.2)], 2500)
    jaw = [Blob((0, -.13, .026), (.164, .13, .162), HAIR)] + [limb((s * .178, -.03, .03), (s * .15, -.105, .055), .015, .034, HAIR) for s in S2] + [limb((s * .006, -.094, .19), (s * .06, -.116, .168), .0165, .0125, HAIR) for s in S2] + [Blob((0, -.215, .085), (.075, .05, .07), HAIR)]
    headpiece('beard', jaw, 1300, [Blob((0, -.128, .19), (.05, .0135, .06), 0), Blob((0, -.022, .1), (.138, .074, .2), 0), Blob((0, .0, -.13), (.3, .4, .125), 0)], blend=.009, voxel=.0058, ripple=grain(.0017, 74))
    # big loose waves past the shoulders, parted in the middle with a curtain fringe
    b = scalp(.016); n = 25
    for i in range(n):
        az = 1.0 + (6.283 - 2.0) * i / (n - 1); s = 1 if az < math.pi else -1; back = -math.cos(az); low = -.33 + .025 * jit(1) + (.03 if back < 0 else 0); ph = i * 1.25
        top = [on(az * .97 + .09 * s * (1 - t), .14 + t * 1.42, .03 + .008 * (i % 2)) for t in (0, .35, .7, 1)]; e = top[-1]; out = np.array([math.sin(az), 0, math.cos(az)]); side = np.array([math.cos(az), 0, -math.sin(az)]); fall = []
        for t in np.linspace(.1, 1, 10): fall.append(e + out * (.016 * math.sin(t * 2.9) + .03 * t ** .4 * math.sin(ph + t * 10.5)) + side * .024 * t ** .4 * math.cos(ph + t * 10.5) + np.array([0, (low - e[1]) * t, -.02 * t]))
        b += strand(top + fall, .037 + jit(.003), .025)
    for s in S2:
        for j in range(4): b += strand([on(s * (.05 + .06 * j), .2 + .15 * j, .03), on(s * (.26 + .12 * j), .7 + .05 * j, .052), on(s * (.52 + .12 * j), .99 + .07 * j, .046), on(s * (.8 + .09 * j), 1.28 + .08 * j, .03), on(s * (1.0 + .08 * j), 1.56 + .1 * j, .042)], .029, .017)
    combed = grain(.0009, 40)
    headpiece('hair_waves', b, 3600, [Blob((0, -.095, .2), (.142, .2, .165), 0)], blend=.0068, voxel=.0068, ripple=lambda g: combed(g) + .011 * np.exp(-(g[:, 0] / .007) ** 2) * (g[:, 1] > .12) * (g[:, 2] > -.08), drop=(-.1, .22))

    # a proper quiff: short at the sides, piled up and rolled over at the front
    roll = []
    for i in range(9):
        x = (i / 8 * 2 - 1); h = .335 - .055 * x * x + jit(.006); roll += strand([np.array([x * .1, .2, -.05]), np.array([x * .125, h - .035, .02]), np.array([x * .14 + .012, h, .1 + jit(.006)]), np.array([x * .15 + .02, h - .03, .165 - .03 * x * x]), np.array([x * .152 + .02, h - .085, .172 - .035 * x * x])], .044, .021)
    crop('hair_quiff', .012, .036, .56, .5, .15, 2400, up=.03, more=roll)
    # dead straight, past the shoulders, with a full fringe down to the eyebrows
    b = scalp(.016); n = 23
    for i in range(n):
        az = .86 + (6.283 - 1.72) * i / (n - 1); s = 1 if az < math.pi else -1; back = -math.cos(az); low = -.4 + .03 * jit(1) + (.03 if back < 0 else 0)
        top = [on(az * .97 + .09 * s * (1 - t), .16 + t * 1.42, .024 + .006 * (i % 2)) for t in (0, .35, .7, 1)]; e = top[-1]; out = np.array([math.sin(az), 0, math.cos(az)]); fall = [e + out * (.014 * math.sin(t * 3) + .014 * t) + np.array([0, (low - e[1]) * t, -.012 * t]) for t in (.25, .5, .75, 1)]; b += strand(top + fall, .037 + jit(.004), .014)
    for i in range(11):
        az = (i / 10 * 2 - 1) * .86; b += strand([on(az * .55, .22, .026), on(az * .8, .68, .034), on(az * .95, 1.05, .034), on(az, 1.34 + jit(.03) + .05 * abs(az), .024)], .031, .017)
    headpiece('hair_fringe', b, 3000, [Blob((0, -.135, .2), (.142, .205, .165), 0)], blend=.007, voxel=.007, ripple=grain(.0013, 52), drop=(-.08, .22))

def build(part=None):
    for file, make in dict(tops=[tops], coats=[coats], limbs=[bottoms, hand, feet], heads=[heads], hairs=[hairs]).items():
        if part in (None, file): [f() for f in make]; save(file)
