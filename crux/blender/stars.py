"""The visiting pop acts, each sculpted one at a time: a face of their own, hair built lock by lock,
and what they wear on stage. All of them are affectionate cartoons with made-up names.

Heads are in units of the face, as in people.py. Everything here carries its own colours.
Run with:  python blender/stars.py [who ...]"""
from people import *
import people, kit
OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'models', 'stars')
MOUTH, BROWS, WIDE = 27, 28, 32
mixc = lambda a, b, k: np.array(a) * (1 - np.asarray(k)[..., None]) + np.array(b) * np.asarray(k)[..., None]
near = lambda q, at, size: np.exp(-(((q - np.array(at)) / np.array(size)) ** 2).sum(1))
sides = lambda q: np.stack([np.abs(q[:, 0]), q[:, 1], q[:, 2]], 1)
def one_bone(n, b): w = np.zeros((n, WIDE)); w[:, b] = 1; return w
PARTS = {}
def keep(name, ob, cls, rgb, W, reach=.1, dark=.5, others=(), ao=True):
    """store a piece with its own colours and the bones it follows"""
    p = verts(ob); cn = np.empty(len(ob.data.loops) * 3); ob.data.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)[:, [0, 2, 1]]; n = np.zeros_like(p); np.add.at(n, np.array([l.vertex_index for l in ob.data.loops]), cn); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    tone = dark + (1 - dark) * occlusion(ob, reach, 40, others=others) ** .9 if ao else np.ones(len(p)); pack(name, p, n, tris_of(ob), cls, rgb, W, tone)
def tris_of(ob): ob.data.calc_loop_triangles(); return np.array([t.vertices[:] for t in ob.data.loop_triangles])
def pack(name, p, n, tri, cls, rgb, W, tone):
    b = lambda x: base64.b64encode(x.tobytes()).decode(); lo, hi = p.min(0), p.max(0); o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1); w[w < .02] = 0; w /= w.sum(1, keepdims=True); cls = np.broadcast_to(np.asarray(cls), (len(p),)); assert len(p) < 65536
    PARTS[name] = dict(n=len(p), lo=[round(float(x), 5) for x in lo], hi=[round(float(x), 5) for x in hi], p=b(np.round((p - lo) / np.maximum(hi - lo, 1e-9) * 65535).astype('<u2')), m=b(np.round(n * 127).astype('i1')), c=b(np.stack([np.clip(np.round(tone * 200), 0, 255), cls], 1).astype('u1')), i=b(tri.reshape(-1).astype('<u2')), b=b(o.astype('u1')), w=b(np.round(w * 255).astype('u1')), **({} if rgb is None else dict(t=b(np.round(np.clip(rgb, 0, 1) * 255).astype('u1'))))); print(f'  {name}: {len(p)} points, {len(tri)} triangles')

# ---------------------------------------------------------------- faces
def face(skin, wide=1., jaw=.098, jawy=-.15, chin=.04, chiny=-.212, chinz=.112, cheek=1., cheeky=-.045, brow=.0, fore=1., nose=1., nosew=1., bridge=1., tipz=0., tipy=0., long=0., ear=1., flare=0., eye=(.0585, -.012, .1425, .0305), blush=.0, shadow=None, tan=0., stubble=0., stubc=0x2a1c14, lines=0., cleft=0., browc=0x2a1c14, browp=((.026, .034), (.06, .046), (.1, .036)), browt=.008, contour=0., nostril=1.):
    """One head. `eye` is where the eyeball sits (x, y, z, radius); the eyes themselves are drawn by the game, so they can blink and look about."""
    ex, ey, ez, er = eye; reset(); w = wide
    # the same small, tucked-in chin as everybody else in the gym: each face keeps its own shape, at half strength
    chiny, long, chinz, jaw, jawy, chin = -.186 + (chiny + .21) * .5, long * .35, .084 + (chinz - .112), .092 + (jaw - .1) * .7, -.13 + (jawy + .15) * .6, chin * .92
    big = [Blob((0, .048, -.02), (.153 * w, .188, .182), SKIN), Blob((0, .078 * fore, .055), (.122 * w, .092, .102), SKIN), Blob((0, -.05, .035), (.127 * w, .13, .12), SKIN), Blob((0, -.118 - long * .5, .06), (jaw * .92 * w, .083 + long * .5, .094), SKIN), Blob((0, -.1, -.032), (.084 * w, .12, .082), SKIN)]
    big += [Blob((s * .083 * w, cheeky, .098), (.044, .036, .046 * cheek), SKIN) for s in S2] + [Blob((s * (jaw - .022) * w, jawy - long * .6, .012), (.034, .042, .06), SKIN) for s in S2] + [Blob((s * chin * .42, chiny - long, chinz), (chin * .8, .03, .036), SKIN) for s in S2] + [limb((s * chin * .8, chiny - long + .006, chinz - .012), (s * (jaw - .012) * w, jawy - long * .7, .03), .026, .03, SKIN) for s in S2]
    big += [Blob((0, -.125 - long * .3, .112), (.062, .046, .056), SKIN)] + [limb((s * .016, .03, .150 + brow), (s * .098 * w, .034, .114 + brow), .023, .021, SKIN) for s in S2]
    big += [Blob((s * .079 * w, cheeky - .056, .078), (.034, .056, .042), SKIN) for s in S2]
    dips = [Blob((s * (ex + .004), ey - .004, .197), (.043, .026, .034), 0, (0, s * .35, 0)) for s in S2]
    head = Melt(big, .021, dips, SKIN); nw = nosew
    fine = [head, limb((0, .022, .150 + brow * .6), (0, -.05 + tipy * .6, .186 + tipz * .7), .0105 * bridge, .0135 * bridge, SKIN), Blob((0, -.0655 + tipy, .1955 + tipz), (.0185 * nw, .0165 * nose, .0185 * nose), SKIN), Blob((0, -.0835 + tipy * .8, .182 + tipz * .6), (.0085, .01, .017), SKIN)] + [Blob((s * .0205 * nw, -.0735 + tipy * .8, .1785 + tipz * .5), (.0125 * nw, .0125, .016), SKIN, (0, s * .3, 0)) for s in S2]
    fine += [limb((s * .007, -.095 + tipy * .5, .171), (s * .0085, -.112, .1735), .0036, .0042, SKIN) for s in S2]
    fine += [limb((s * (ex - er * .9), ey + er * .62, ez + er * .72), (s * (ex + er * .95), ey + er * .5, ez + er * .5), .0075, .0065, SKIN) for s in S2]           # the fold above each eye
    e = [Blob((s * (.155 * w + flare), -.028, -.012), (.0165 * ear, .05 * ear, .034 * ear), SKIN, (0, s * (-.5 - flare * 32), s * -.12)) for s in S2] + [Blob((s * .15 * w, -.07, -.004), (.012 * ear, .017, .015), SKIN) for s in S2]
    cup = [Blob((s * (.155 * w + .016 * ear + flare * .7), -.024, .002 + flare * .8), (.0085, .033 * ear, .02 * ear), 0, (0, s * (-.5 - flare * 32), s * -.12)) for s in S2]
    nos = [limb((s * .0105 * nw, -.0855 + tipy * .8, .1885 + tipz * .6), (s * .0095 * nw, -.077 + tipy * .8, .184 + tipz * .6), .0044 * nostril, .003, 0) for s in S2]
    balls = [Blob((s * ex, ey, ez), er + .0026, 0) for s in S2]
    crease = [limb((s * (.034), -.082, .168), (s * .062, -.118, .152), .0022 * lines, .0016 * lines, 0) for s in S2] if lines else []
    split = [limb((0, chiny - long - .012, chinz + .044), (0, chiny - long + .012, chinz + .044), .006 * cleft, .004 * cleft, 0)] if cleft else []
    hi = sculpt(fine + e, .0042, .0048, cup + nos + balls + crease + split); ob = lighter(hi, 5200); bpy.data.objects.remove(hi)
    p = verts(ob); q = sides(p); base = np.tile(hexc(skin), (len(p), 1)); red = np.array([.83, .33, .27])
    warm = .13 * near(q, (0, -.066 + tipy, .2), (.03, .026, .03)) + .13 * near(q, (.158, -.03, -.01), (.03, .06, .05)) + (.05 + blush * .55) * near(q, (.086, -.05, .13), (.05, .034, .07)) + .05 * near(q, (0, chiny, .125), (.04, .03, .04)); c = mixc(base, red, np.clip(warm, 0, .6))
    c = mixc(c, np.array(hexc(skin)) * (.62, .5, .47), .32 * near(q, (ex, ey - er * .95, ez + .02), (.03, .01, .03)) * (.6 + lines))
    if contour: c = mixc(c, np.array(hexc(skin)) * (.62, .44, .36), np.clip(contour * .5 * (near(q, (.108, -.09, .07), (.04, .026, .07)) + .7 * near(q, (.12, .09, .08), (.03, .06, .05))), 0, .7))
    if shadow: c = mixc(c, hexc(shadow[0]), np.clip(shadow[1] * near(q, (ex + .008, ey + er * .72, ez + .015), (er * 1.1, er * .5, .04)), 0, .9))
    if stubble: k = np.clip((-.075 - q[:, 1]) / .035, 0, 1) * np.clip((q[:, 2] + .03) / .06, 0, 1) + near(q, (.0, -.107, .176), (.042, .012, .03)); k *= 1 - .8 * near(q, (.045, -.095, .15), (.03, .022, .05)); k = np.clip(k, 0, 1) * np.clip((-q[:, 1] * 1 + q[:, 2] * .2 - .035) / .03, 0, 1); c = mixc(c, hexc(stubc), stubble * k * (.85 + .15 * np.sin(q[:, 0] * 900) * np.sin(q[:, 1] * 900)))
    if lines: c = mixc(c, np.array(hexc(skin)) * (.6, .46, .42), np.clip(lines * .45 * sum(np.exp(-((q[:, 1] - y - .006 * np.cos(q[:, 0] * 22)) / .0028) ** 2) * np.exp(-(q[:, 0] / .07) ** 2) * (q[:, 2] > .08) for y in (.088, .106)), 0, .5))
    keep('head', ob, SKIN, c, one_bone(len(p), HEAD), .07, .6)
    # eyebrows, hair by hair, on a soft shadow
    bx, by = np.array([b[0] for b in browp]), np.array([b[1] for b in browp]); rng = np.random.default_rng(5); M = Locks()
    front = lambda x, y: (lambda z: z[int(np.argmax(field(np.stack([np.full(200, x), np.full(200, y), z], 1), fine, .0048) < 0))])(np.linspace(.24, .06, 200)) - .0002
    for s in S2:
        for i in range(46):
            u = (i % 23) / 22; x = bx[0] + (bx[-1] - bx[0]) * u; y = float(np.interp(x, bx, by)); th = browt * (.62 + .6 * math.sin(min(u * 1.5 + .35, 1.57) if u < .8 else 1.57)) * (1 - .62 * max(0, u - .55) / .45); y += (.5 - (i >= 23)) * th * .9 + rng.uniform(-1, 1) * th * .12; ln = .015 + .004 * rng.random(); a = 1.1 - 1.25 * min(1, u * 1.5) - (.12 if i < 23 else -.2)
            e0 = np.array([x, y]); e1 = e0 + np.array([math.cos(a), math.sin(a)]) * ln; P3 = [np.array([s * v[0], v[1], front(v[0], v[1]) + l]) for v, l in ((e0, .0005), ((e0 + e1) / 2, .0032), (e1, .0012))]
            M.lock(P3, [.7, 1, .4], browt * .4, .0017, np.array(hexc(browc)) * (.92 + .16 * rng.random()), out=lambda p, s=s: np.array([s * .3, .1, 1]), segs=3, ring=5, streak=0, root=1, tip=1)
    ob = M.build(); keep('brows', ob, TOP, M.rgb(), one_bone(len(ob.data.vertices), BROWS), .02, .75, ao=False)
    zs = [front(x, -.13) for x in (0, .025, .05)]; global LIPS_ON; LIPS_ON = front
    return dict(eye=[ex, ey, ez, er], mouth=[round(float(z), 5) for z in zs]), fine
LIPS_ON = None

def lips(color, wide=.044, full=1., up=1., low=1., bow=.004, curl=.004, y=-.127, grin=0., liner=None, z=0.):
    """lips at rest. `grin` opens them on a row of teeth. They fold away when the game's own open mouth takes over for singing and laughing"""
    f = full; sit = lambda x, yy, up_: np.array([x, yy, LIPS_ON(x, yy) + up_ + z]); reset(); g = grin * .5; ci = sit(wide, y + curl, -.0012)
    U = [sit(wide * .66, y + .0042 * up + curl * .35 + g * .25, .0006), sit(wide * .26, y + .0062 * up + bow * .5 + g * .3, .0018), sit(0, y + .0056 * up - bow * .4 + g * .3, .0014)]; Lw = [sit(wide * .66, y - .0048 * low + curl * .3 - g * .85, .0002), sit(wide * .28, y - .0078 * low - g * 1.2, .0012), sit(0, y - .0084 * low - g * 1.25, .0014)]
    chain = lambda pts, rs, s: [limb(a * (s, 1, 1), b * (s, 1, 1), r0, r1, 0) for a, b, r0, r1 in zip(pts, pts[1:], rs, rs[1:])]
    top = [l for s in S2 for l in chain([ci, *U], [.0022, .0052 * f * up ** .5, .0068 * f * up ** .5, .0062 * f * up ** .5], s)]; bot = [l for s in S2 for l in chain([ci, *Lw], [.0022, .0062 * f * low ** .5, .0086 * f * low ** .5, .009 * f * low ** .5], s)]
    obs, cols = [], []
    for part in (top, bot):
        hi = sculpt(part, .0024, .0022); ob = lighter(hi, 420); bpy.data.objects.remove(hi); p = verts(ob); q = sides(p); c = np.tile(hexc(color), (len(p), 1)); c = c * (1 + .1 * np.sin(q[:, 0] * 1100) * np.clip(1 - q[:, 0] / wide, 0, 1))[:, None]
        rim = np.array(hexc(liner)) if liner else np.array(hexc(color)) * (.72, .6, .6); d = field(p + np.array([0, .0035 if part is top else -.0035, .0]), part, .0022); c = mixc(c, rim, np.clip(d / .0028, 0, 1) * .75); seam = y + curl * (q[:, 0] / wide) ** 2; c = mixc(c, np.array(hexc(color)) * .3, np.exp(-((p[:, 1] - seam) / .0017) ** 2) * (.8 if not grin else 0)); obs.append(ob); cols.append(c)
    if grin:
        xs = np.linspace(-.9, .9, 25); at = lambda pts, x: np.array([np.interp(abs(x), [0, wide * .3, wide * .66, wide], [q[k] for q in (pts[2], pts[1], pts[0], ci)]) for k in (1, 2)])
        for ofs, hi_, lo_, c in ((.0012, 0., 1., (.16, .03, .04)), (.0026, .0, .62, (.96, .945, .91))):
            v, F, cc = [], [], []
            for i, x in enumerate(xs):
                X = x * wide; a, b = at(U, X), at(Lw, X); gap = .0011 * (abs(math.sin(x * 14.5)) < .16 and lo_ < 1)
                for t in np.linspace(hi_, lo_, 5): yz = a * (1 - t) + b * t; v.append(P(X, yz[0], yz[1] + ofs - gap)); cc.append(np.array(c) * (1 - .35 * (abs(x) > .75)))
            F = [(i * 5 + k, i * 5 + k + 1, (i + 1) * 5 + k + 1, (i + 1) * 5 + k) for i in range(24) for k in range(4)]; o = link('teeth', v, F); me = o.data; me.calc_loop_triangles()
            if me.polygons[40].normal.y < 0: me.flip_normals()
            o.data.shade_smooth(); obs.append(o); cols.append(np.array(cc))
    n = [len(o.data.vertices) for o in obs]; ob = join(obs); cls = np.concatenate([np.full(n[0] + n[1], SKIN)] + [np.full(k, TOP) for k in n[2:]]); keep('lips', ob, cls, np.concatenate(cols), one_bone(sum(n), MOUTH), .02, .7, ao=False)

# ---------------------------------------------------------------- hair, lock by lock
SK, SC = np.array([.158, .194, .187]), np.array([0, .046, -.019])
def sk(az, ph, lift=0.):
    d = np.array([math.sin(ph) * math.sin(az), math.cos(ph), math.sin(ph) * math.cos(az)]); return SC + d * (SK + lift)
def over(a, b, lifts, n=None):
    """a path over the scalp between two directions (az, ph), at these heights above it"""
    u, v = ((sk(*x) - SC) / SK for x in (a, b)); out = []
    for i, l in enumerate(lifts): t = i / (len(lifts) - 1); d = u * (1 - t) + v * t; d /= np.linalg.norm(d); out.append(SC + d * (SK + l))
    return out
def curve3(pts, n):
    q = np.array([2 * np.array(pts[0]) - pts[1], *pts, 2 * np.array(pts[-1]) - pts[-2]], float); m = len(pts) - 1; out = []
    for i in range(n + 1): x = min(i / n * m, m - 1e-6); k = int(x); t = x - k; a, b, c, d = q[k:k + 4]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)
class Locks:
    """tapered, slightly flattened locks, each streaked along its length"""
    def __init__(s, seed=3): s.v, s.f, s.c, s.rng = [], [], [], np.random.default_rng(seed)
    def lock(s, pts, prof, width, thick, color, out=None, segs=9, ring=8, streak=.1, root=.72, tip=1.12, twist=0.):
        p = curve3(pts, segs); n0 = len(s.v); col = np.array(color, float); k = np.interp(np.linspace(0, 1, segs + 1), np.linspace(0, 1, len(prof)), prof); st = 1 + streak * s.rng.uniform(-1, 1, ring)
        for i, c in enumerate(p):
            t = p[min(i + 1, segs)] - p[max(i - 1, 0)]; t /= max(np.linalg.norm(t), 1e-9); o = out(c) if out else c - np.array([0, min(c[1], .05), -.02]); o = np.array(o, float); o -= t * (o @ t); o /= max(np.linalg.norm(o), 1e-9); a = np.cross(t, o); u = i / segs
            if twist: ct, stt = math.cos(twist * u), math.sin(twist * u); o, a = o * ct + a * stt, a * ct - o * stt
            for j in range(ring): g = j / ring * 6.28318; r = 1 - .16 * (j % 2) * (ring > 6); s.v.append(c + a * math.cos(g) * width * k[i] * r + o * math.sin(g) * thick * (k[i] * .75 + .25 * (k[i] > .05)) * r); s.c.append(col * st[j] * (root + (tip - root) * u ** .8))
        for i in range(segs):
            for j in range(ring): s.f.append((n0 + i * ring + j, n0 + i * ring + (j + 1) % ring, n0 + (i + 1) * ring + (j + 1) % ring, n0 + (i + 1) * ring + j))
        s.f += [tuple(n0 + j for j in range(ring)), tuple(n0 + segs * ring + j for j in range(ring))[::-1]]
    def rgb(s): return np.array(s.c)
    def build(s):
        ob = link('locks', [P(*x) for x in s.v], s.f); import bmesh; bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free(); ob.data.shade_smooth(); return ob
def hair(M, color, cap=.004, line=.93, side=1.5, nape=2.5, drop=None, reach=.075, dark=.42, capk=.62, temple=.0):
    """the locks over a close cap, whose edge is the hairline: `line` in front, `side` over the ears, `nape` behind"""
    ob = M.build(); c = M.rgb(); hi = sculpt([Blob(SC, SK + cap, HAIR), Blob((0, -.02, -.055), (.148 + cap, .14, .13 + cap), HAIR)], .0066, .008, [Where(lambda g: cap_edge(g, line, side, nape, temple))], lambda g: .0012 * np.sin(np.arctan2(g[:, 0], g[:, 2] + .03) * 60)); o2 = lighter(hi, 700); bpy.data.objects.remove(hi); n2 = len(o2.data.vertices); c = np.concatenate([c, np.tile(np.array(hexc(color)) * capk, (n2, 1))]); ob = join([ob, o2]); p = verts(ob); W = one_bone(len(p), HEAD)
    if drop and not os.environ.get("NODROP"): k = smooth((drop[0] - p[:, 1]) / drop[1]); W[:, HEAD] = 1 - k; W[:, CHEST] = k
    skull = link('skull', *ball_mesh(SC, SK * .99)); keep('hair', ob, HAIR, c, W, reach, dark, others=(skull,)); bpy.data.objects.remove(skull)
def ball_mesh(at, size, n=20, m=12):
    v = [P(*(at + size * (math.sin(j / m * math.pi) * math.sin(i / n * 6.28318), math.cos(j / m * math.pi), math.sin(j / m * math.pi) * math.cos(i / n * 6.28318)))) for j in range(m + 1) for i in range(n)]; return v, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(m) for i in range(n)]
def cap_edge(g, line, side, nape, temple=0.):
    d = (g - SC) / SK; r = np.linalg.norm(d, axis=1); ph = np.arccos(np.clip(d[:, 1] / np.maximum(r, 1e-6), -1, 1)); az = np.abs(np.arctan2(d[:, 0], d[:, 2])); e = edge_at(az, line, side, nape, temple); return (ph - e) * .17
def edge_at(az, line, side, nape=2.5, temple=0.):
    """how far down from the crown the hair stops, going round from the front to the back"""
    return np.interp(np.abs(az), [0, .5, .88, 1.12, 1.34, 1.55, 1.8, 2.05, 2.4, 3.15], [line, line + .03 - temple, line + .16 - temple, line + .42, side + .2, side + .1, side + .1, side + .42, nape - .06, nape])

def mane(M, shades, line, end, wave, wide=.034, thick=.011, ring=8, layers=((13, .02), (13, .034), (10, .046)), part=.12, front=.9, puff=.02, flick=0., segs=20, tuck=1.44, streak=.12, ragged=.02, root=.7, tip=1.1, lean=0.):
    """long hair from a parting: broad ribbons that wave together. `wave` is (out, sideways, how many turns)"""
    A, C_, T = wave
    for L, (n, lift) in enumerate(layers):
        for s in S2:
            for i in range(n):
                u = (i + .5 * (L % 2) + float(M.rng.uniform(-.12, .12))) / n; az = s * (front + (3.12 - front) * u); back = max(0, u - .5) * 2
                a = over((s * part * (1 - back) + s * .9 * back + lean, .1 + .62 * max(0, .55 - u) / .55), (az, tuck), [.009, lift * .7, lift * .95, lift + .006, lift + .012, lift + .012, lift + .006]); e = a[-1]; o = np.array([math.sin(az), 0, math.cos(az)]); t2 = np.array([math.cos(az), 0, -math.sin(az)]) * s
                low = end - .035 * L * -1 + ragged * float(M.rng.uniform(-1, 1)) + (.03 if back > .3 else 0); ph = float(M.rng.uniform(0, 6.283)) if A > .004 else L * 1.7; fall = []
                for t in np.linspace(.12, 1, 9): k = min(1, t * 1.8) * (1 + .35 * t); fall.append(e + o * (puff * math.sin(min(t * 2.4, 2.6)) + A * k * math.sin(ph + t * 6.283 * T) + flick * max(0, t - .7)) + t2 * C_ * k * math.cos(ph + t * 6.283 * T) + np.array([0, (low - e[1]) * t, -.012 * t]))
                M.lock(a + fall, [.8, 1, 1, 1, 1, .95, .85, .6, .1], wide * (1 + float(M.rng.uniform(-.12, .12))), thick, np.array(hexc(shades[int(M.rng.integers(len(shades)))])) * (1 + float(M.rng.uniform(-.05, .05))) * (.86 + .07 * L), segs=segs, ring=ring, streak=streak, root=root, tip=tip)
def tufts(M, rows, move, shades, wide=.026, thick=.016, wild=.1, segs=11, root=.8, tip=1.2):
    """hair standing up on top: rows of roots (how far back from the hairline, how many, how high), each moving the way `move(x, row)` says"""
    for r, (ph, n, up, span) in enumerate(rows):
        for i in range(n):
            x = i / (n - 1) * 2 - 1; j = lambda k: float(M.rng.uniform(-k, k)); b = sk(x * span, ph) if ph > 0 else sk(math.pi - x * span, -ph); h = up * (1 + j(wild)); pts = [b + np.array(q) * (1, h, 1) + np.array([j(wild), j(wild) * .4, j(wild)]) * .06 * (k / 4) for k, q in enumerate(move(x, r))]
            M.lock(pts, [.85, 1, .98, .78, .12], wide * (1 + j(.1)), thick, np.array(hexc(shades[(i + r * 2) % len(shades)])) * (1 + j(.1)), segs=segs, out=lambda p: np.array([p[0] * .6, .55, .7]), streak=.17, root=root, tip=tip)
