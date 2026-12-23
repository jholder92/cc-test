"""Everybody else's heads: a range of faces and hairstyles, in the same style as the visiting acts.

Nothing here has a colour of its own. Colours are kept as how much lighter, darker or redder than the
person's own skin or hair each point is, so one face suits any skin and one haircut suits any hair.
Run with:  python blender/heads.py [faces | hair | hats | a name ...]"""
from stars import *
import stars, sys
ROOM = 1.5            # how much brighter than the base colour a point may be
REF, HREF, LREF = 0xe8b596, 0x808080, 0xc07a6c
OUT_ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'models')
inner = stars.pack
def relative(name, p, n, tri, cls, rgb, W, tone, comb=None):
    base = np.array([hexc({'head': REF, 'lips': LREF, 'grin': LREF}.get(name, HREF))] * len(p), float)
    c = np.broadcast_to(np.asarray(cls), (len(p),)); base[(c == TOP)] = (1, 1, 1)
    inner(name, p, n, tri, cls, np.clip(np.asarray(rgb) / np.maximum(base, .01) / ROOM, 0, 1), W, tone, comb); PARTS[name]['k'] = 1
    if (np.argmax(W, 1) == HEAD).all(): PARTS[name].pop('b'); PARTS[name].pop('w')

# ---------------------------------------------------------------- faces
M_ = dict(browc=HREF, contour=.22); BROW = lambda a, b, c, d=.0: ((.023, .0385 + a), (.062, .0455 + b), (.105, .0325 + c))      # lifted a little in the middle: people here are having a nice time

FACES = dict(
    # open and friendly, with a soft nose and heavy straight brows
    m1=dict(wide=.985, jaw=.106, jawy=-.15, chin=.042, chiny=-.21, cheek=1.06, brow=.005, nose=1.04, nosew=1.04, bridge=1.04, ear=1.1, eye=(.0585, -.012, .1425, .0318), blush=.14, browt=.0128, browp=BROW(0, -.002, -.002)),
    # long and lean, with a stronger nose
    m2=dict(wide=.945, jaw=.099, jawy=-.153, chin=.038, chiny=-.222, long=.016, cheek=1.12, brow=.009, nose=1.06, nosew=.98, bridge=1.16, tipz=.006, tipy=-.005, ear=1.12, eye=(.057, -.012, .1422, .0302), blush=.1, browt=.0112, browp=BROW(-.001, .003, .002), contour=.32),
    # broad and square, with a wide nose
    m3=dict(wide=1.03, jaw=.12, jawy=-.15, chin=.054, chiny=-.21, cheek=1.02, brow=.007, nose=1.12, nosew=1.24, bridge=1.12, tipy=.003, ear=1.0, eye=(.061, -.012, .1428, .0306), blush=.1, browt=.0138, browp=BROW(-.002, -.002, -.003)),
    # young, round and snub-nosed
    m4=dict(wide=1.0, jaw=.105, jawy=-.146, chin=.04, chiny=-.203, cheek=1.2, cheeky=-.05, nose=.96, nosew=1.02, bridge=.92, tipy=.006, ear=1.2, flare=.008, eye=(.0595, -.012, .143, .0334), blush=.3, browt=.0106, browp=BROW(.001, .003, .001)),
    # getting on a bit
    m5=dict(wide=.985, jaw=.109, jawy=-.156, chin=.044, chiny=-.216, long=.01, cheek=1.1, cheeky=-.053, brow=.011, nose=1.18, nosew=1.16, bridge=1.14, tipz=.007, tipy=-.006, ear=1.24, flare=.004, eye=(.058, -.014, .1418, .0292), blush=.26, browt=.0142, browp=BROW(-.003, -.003, -.007), lines=1.),
    f1=dict(wide=.975, jaw=.094, jawy=-.142, chin=.034, chiny=-.2, cheek=1.12, nose=.9, nosew=.9, bridge=.9, tipy=.003, ear=.95, eye=(.0592, -.011, .1432, .0338), blush=.3, browt=.0086, browp=BROW(.002, .005, .002)),
    f2=dict(wide=.945, jaw=.092, jawy=-.147, chin=.034, chiny=-.211, long=.008, cheek=1.2, cheeky=-.04, nose=.94, nosew=.9, bridge=1.02, tipz=.003, ear=.96, eye=(.058, -.011, .1428, .0326), blush=.2, browt=.0094, browp=BROW(0, .007, .003), contour=.4),
    f3=dict(wide=1.01, jaw=.102, jawy=-.145, chin=.04, chiny=-.204, cheek=1.2, cheeky=-.048, nose=.98, nosew=1.16, bridge=.94, tipy=.003, ear=.95, eye=(.0605, -.011, .1432, .0334), blush=.24, browt=.0098, browp=BROW(.001, .004, .001)),
    f4=dict(wide=.985, jaw=.097, jawy=-.142, chin=.035, chiny=-.198, cheek=1.16, cheeky=-.05, nose=.86, nosew=.94, bridge=.84, tipy=.007, ear=1.02, eye=(.0596, -.01, .1436, .0352), blush=.42, browt=.0078, browp=BROW(.003, .006, .004)),
    f5=dict(wide=.98, jaw=.1, jawy=-.152, chin=.037, chiny=-.208, long=.004, cheek=1.12, cheeky=-.053, brow=.003, nose=1.04, nosew=1.02, bridge=1.0, ear=1.06, eye=(.0585, -.013, .1424, .0308), blush=.32, browt=.0084, browp=BROW(0, .003, -.002), lines=.8),
    # children: big eyes, round cheeks, hardly any chin
    k1=dict(wide=1.0, jaw=.094, jawy=-.138, chin=.034, chiny=-.182, cheek=1.3, cheeky=-.054, nose=.76, nosew=.86, bridge=.7, tipz=-.008, tipy=.008, ear=1.12, flare=.004, eye=(.0605, -.012, .144, .0382), blush=.5, browt=.0082, browp=BROW(.004, .005, .003), contour=0.))
def beard_on(fine, name, tris, region, deep):
    """whiskers: the lower face again, a little further out, wherever `region` (0 to 1) says they grow"""
    reset(); flow = lambda g: np.stack([np.arctan2(np.abs(g[:, 0]), g[:, 2] + .02) * .15, -g[:, 1]], 1)
    thick = lambda g: deep * smooth(region(sides(g))) * (1 + .22 * np.sin(flow(g)[:, 0] * 420 + 2 * np.sin(g[:, 1] * 60)) + .14 * np.sin(flow(g)[:, 0] * 900))
    hi = sculpt([b for b in fine if b.at[1] < .06], .0046, .0048, [Where(lambda g: (.14 - region(sides(g))) * .03)], lambda g: -thick(g)); ob = lighter(hi, tris); bpy.data.objects.remove(hi)
    p = verts(ob); keep(name, ob, HAIR, np.tile(hexc(HREF), (len(p), 1)) * (.86 + .3 * smooth((-.1 - p[:, 1:2]) / .1)), one_bone(len(p), HEAD), .05, .6, comb=flow(p))
def make_face(who):
    a = FACES[who]; male = who[0] == 'm'; stars.TRIS = 3700 if who != 'k1' else 3200; stars.BROW_TRIS, stars.LIP_TRIS = 210, 280
    meta, fine = face(REF, **{**M_, **a}); mw = .04 if male else .037 if who != 'k1' else .033
    full = {'m3': 1.15, 'f3': 1.25, 'f2': 1.1, 'm5': .72, 'f5': .8, 'k1': .85}.get(who, 1.) * (.86 if male else 1.08)
    lips(LREF, mw, full, .8 if male else 1., .95 if male else 1.1, .003 if male else .005, .0088); PARTS['rest'] = PARTS.pop('lips')
    lips(LREF, mw * 1.16, full * .86, .8, .95, .003, .0105, grin=.0085); PARTS['grin'] = PARTS.pop('lips')
    if male:
        side = lambda q: smooth((q[:, 2] - .005) / .03); mouth = lambda q: np.hypot(q[:, 0] / .054, (q[:, 1] + .139) / .0165)
        lip = lambda q: smooth((.058 - q[:, 0]) / .012) * smooth((-.099 - q[:, 1]) / .007) * smooth((q[:, 1] + .146) / .01) * (q[:, 2] > .09)
        jaw = lambda q: smooth((-.099 + .62 * np.clip(q[:, 0] - .068, 0, .1) - .012 * bump(q[:, 0], .05, .02) - q[:, 1]) / .034) * side(q)
        beard_on(fine, 'beard', 1900, lambda q: np.maximum(jaw(q), lip(q)) * smooth((mouth(q) - .92) / .3), .0135)
        beard_on(fine, 'tash', 620, lambda q: smooth((.082 - q[:, 0]) / .016) * smooth((-.0975 - .42 * np.maximum(q[:, 0] - .022, 0) - q[:, 1]) / .008) * smooth((q[:, 1] + .131 + .52 * np.maximum(q[:, 0] - .03, 0)) / .008) * (q[:, 2] > .07), .0115)
    return meta

# ---------------------------------------------------------------- hair
FACE_ = lambda y=-.075, wide=.142: Blob((0, y, .2), (wide, .2, .165), 0)
def polar(g, az=math.pi, ph=.28):
    """hair that spreads from a point on the scalp: how far round it, and how far from it"""
    k = (sk(az, ph) - SC) / SK; k /= np.linalg.norm(k); q = (g - SC) / SK; q = q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-6); a = np.array([1., 0, 0]); b = np.cross(k, a); b /= np.linalg.norm(b); return np.stack([np.abs(np.arctan2(q @ a, q @ b)) * .17, np.arccos(np.clip(q @ k, -1, 1)) * .175], 1)
def parted(g, y0=.04, front=.158, crown=-.045):
    """hair that falls to either side of a parting between the forehead and the crown, fans out behind it, then hangs straight down"""
    q = (g - SC) / SK; az = np.arctan2(q[:, 0], q[:, 2]); ph = np.arccos(np.clip(q[:, 1] / np.maximum(np.linalg.norm(q, axis=1), 1e-6), -1, 1)); rho = np.where(g[:, 1] > y0, np.minimum(ph, 1.6) * .175, .28 + y0 - g[:, 1]); x, z = rho * np.sin(az), rho * np.cos(az)
    a, b = np.hypot(x, z - front), np.hypot(x, z - crown); c = front - crown; return np.stack([np.arccos(np.clip((b - a) / c, -1, 1)) * .17, (a + b) / 2], 1)
def across(g, slant=.35):
    """a side parting: everything combed over and a little back"""
    q = g - SC; return np.stack([q[:, 2] + slant * q[:, 0], np.arctan2(q[:, 0], q[:, 1] + .02) * .17], 1)
def angles(g):
    d = (g - SC) / SK; r = np.linalg.norm(d, axis=1); return np.abs(np.arctan2(d[:, 0], d[:, 2])), np.arccos(np.clip(d[:, 1] / np.maximum(r, 1e-6), -1, 1)), r, np.arctan2(d[:, 0], d[:, 2])
class Scalp(Blob):
    """a head of hair as a thickness over the skull: `lift(az, ph, side)`"""
    def __init__(s, lift): s.lift = lift; super().__init__(SC, SK + .075, HAIR)
    def dist(s, g): az, ph, r, sg = angles(g); return (r - 1) * .175 - s.lift(az, ph, np.sign(sg))
def comb_(flow, amp, warp=.6):
    """clumps, locks and strands, all running the way the hair is combed"""
    def f(g): u, v = flow(g).T; w = u + .0035 * warp * np.sin(v * 38 + u * 60); return amp * (.9 * np.sin(w * 230) + .7 * np.sin(w * 385 + 1.3 + 3 * np.sin(v * 11)) + .5 * np.sin(w * 690 + .7) + .35 * np.sin(w * 1130))
    return f
def shell(name, blobs, flow, tris, cut=(), amp=.0012, blend=.008, voxel=.0052, drop=None, extra=None, others=(), reach=.075, dark=.42, warp=.6, shade_=None):
    if not others: reset()
    hi = sculpt(blobs, voxel, blend, cut, comb_(flow, amp, warp)); ob = lighter(hi, tris); bpy.data.objects.remove(hi); p = verts(ob); uv = flow(p); u, v = uv.T
    c = np.tile(hexc(HREF), (len(p), 1)) * (1 + .1 * np.sin(u * 190 + 1.7 * np.sin(v * 13)) + .07 * np.sin(u * 420 + 2))[:, None]
    if shade_: c = c * shade_(p)[:, None]
    obs, cs, uvs = [ob], [c], [uv]
    for part in others: obs.append(part[0]); cs.append(part[1]); uvs.append(part[2])
    if extra: M = Locks(5); extra(M); o = M.build(); obs.append(o); cs.append(M.rgb()); uvs.append(np.array(M.uv))
    n = [len(o.data.vertices) for o in obs]; m = 0
    for o, k in zip(obs, n): o.data.attributes.new('who', 'INT', 'POINT').data.foreach_set('value', np.arange(m, m + k, dtype=np.int32)); m += k
    ob = join(obs) if len(obs) > 1 else ob; order = np.empty(m, np.int32); ob.data.attributes['who'].data.foreach_get('value', order)      # joining may shuffle the parts
    p = verts(ob); W = one_bone(len(p), HEAD)
    if drop: k = smooth((drop[0] - p[:, 1]) / drop[1]); W[:, HEAD] = 1 - k; W[:, CHEST] = k
    cls = np.full(len(p), HAIR); m = 0
    for q, part in zip(n[1:1 + len(others)], others): m += n[0] if m == 0 else 0; cls[m:m + q] = part[3] if len(part) > 3 else HAIR; m += q
    skull = link('skull', *ball_mesh(SC, SK * .985)); keep('hair_' + name, ob, cls[order], np.concatenate(cs)[order], W, reach, dark, others=(skull,), comb=np.concatenate(uvs)[order]); bpy.data.objects.remove(skull)
grey = lambda M, k=.1, b=1.: np.array(hexc(HREF)) * (b + float(M.rng.uniform(-k, k)))
bump = lambda x, at, w: np.exp(-((x - at) / w) ** 2)
def rope(pts, radii, tris, turns=0., amp=.0011, tip=True):
    """a tail of hair along a curve, combed along its length"""
    pts = curve3(pts, 18); T = np.linspace(0, 1, len(pts)); R = np.interp(T, np.linspace(0, 1, len(radii)), radii); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])
    def flow(g):
        k = np.linalg.norm(g[:, None] - pts[None], axis=2).argmin(1); t = np.gradient(pts, axis=0)[k]; t /= np.linalg.norm(t, axis=1, keepdims=True); o = g - pts[k]; a = np.array([1., 0, 0]) - t * t[:, :1]; a /= np.linalg.norm(a, axis=1, keepdims=True); b = np.cross(t, a); return np.stack([np.abs(np.arctan2((o * b).sum(1), (o * a).sum(1)) + turns * T[k]) * .045, d[k] + (o * t).sum(1)], 1)
    hi = sculpt([limb(a, b, r, q, HAIR) for a, b, r, q in zip(pts, pts[1:], R, R[1:])], .0052, .006, (), comb_(lambda g: flow(g) * (1, 1), amp)); ob = lighter(hi, tris); bpy.data.objects.remove(hi); p = verts(ob); uv = flow(p); return ob, np.tile(hexc(HREF), (len(p), 1)) * (.9 + .25 * uv[:, 1:] / d[-1]) * (1 + .1 * np.sin(uv[:, :1] * 420)), uv
def band_(at, rx, rz, r, tip):
    o = solid(Ring(at, rx, rz, r, TRIM, tip)); n = len(o.data.vertices); return o, np.ones((n, 3)), np.zeros((n, 2)), TRIM
HAIRS = {}
def style(f): HAIRS[f.__name__.strip('_')] = f; return f
EDGE = lambda line, side, nape, temple=.0: Where(lambda g: cap_edge(g, line, side, nape, temple))
back_ = Blob((0, -.02, -.052), (.146, .14, .128), HAIR)

@style
def tidy():     # short back and sides, combed over from a parting
    top = lambda az, ph, s: .0045 + smooth((1.3 - ph) / .4) * (.022 + .016 * bump(az, 0, .8) * smooth(ph / .8)) * (1 - .55 * bump(np.where(s < 0, az, 9), 1.0, .3) * bump(ph, .8, .35)) + .002
    def wisps(M):
        for i in range(11): x = i / 10; b = over((-.62 + 1.2 * x, .93), (-.2 + 1.5 * x, .42), [.004, .032, .044, .036]); M.lock(b, [.5, 1, .9, .1], .017, .012, grey(M), segs=8, ring=6, streak=0, root=.95, tip=1.1)
    shell('tidy', [Scalp(top)], across, 2600, [EDGE(.9, 1.2, 1.62, .04)], extra=wisps)

@style
def short():    # a bit of length all over, pushed forward and across
    lift = lambda az, ph, s: .004 + smooth((1.9 - ph) / .9) * .022 + .012 * bump(ph, .7, .45)
    def wisps(M):
        for i in range(15): x = i / 14 * 2 - 1; b = over((x * .75 - .25, .5), (x * .78 + .12, 1.02 + .05 * float(M.rng.uniform(-1, 1))), [.022, .04, .036, .014]); M.lock(b, [.5, 1, .85, .1], .018, .011, grey(M), segs=7, ring=6, streak=0, root=.9, tip=1.12)
        for i in range(9): x = i / 8 * 2 - 1; b = over((x * 1.6 - .3, .12 + .1 * abs(x)), (x * 1.15 + .1, .82), [.018, .034, .039, .026]); M.lock(b, [.3, .9, .85, .1], .021, .009, grey(M), segs=6, ring=6, streak=0, root=.95, tip=1.1)
    shell('short', [Scalp(lift), back_], lambda g: polar(g), 2100, [EDGE(.92, 1.3, 2.36)], amp=.0017, extra=wisps)
@style
def crop():     # clipped close, with a textured top
    lift = lambda az, ph, s: .003 + smooth((1.25 - ph) / .5) * .016
    def wisps(M):
        for r, (ph, n) in enumerate(((1.03, 19), (.9, 17), (.75, 16), (.6, 14), (.44, 12), (.27, 9))):
            for i in range(n): x = i / (n - 1) * 2 - 1; j = lambda k: float(M.rng.uniform(-k, k)); b = over((x * (.74 + r * .22) + j(.06), ph - .16 + j(.03)), (x * (.7 + r * .17) + j(.2) / (1 + r * .0), ph + .05 + j(.05)), [.012, .026, .03, .02 + j(.007)]); M.lock(b, [.6, 1, .75, .1], .0115, .008, grey(M, .14), segs=4, ring=5, streak=0, root=.88, tip=1.15)
    shell('crop', [Scalp(lift)], lambda g: polar(g), 1500, [EDGE(.93, 1.22, 1.9, .04)], amp=.0014, extra=wisps)
@style
def quiff():    # swept up and back off the forehead
    lift = lambda az, ph, s: .003 + smooth((1.28 - ph) / .4) * (.02 + .05 * bump(ph, .72, .34) * smooth((1.25 - az) / .6) * (1 - .45 * smooth(np.sin(az) * np.sin(ph) / .75)))
    def wisps(M):
        for i in range(13): x = i / 12 * 2 - 1; q = 1 - .5 * x * x; j = lambda k: float(M.rng.uniform(-k, k)); b = over((x * .66, .93), (x * .95 + j(.08), .32 + j(.12)), [.006, .056 * q, .076 * q + j(.004), .056 * q + j(.008)]); M.lock(b, [.6, 1, .85, .1], .018, .013, grey(M), segs=8, ring=6, streak=0, root=.85, tip=1.12)
    shell('quiff', [Scalp(lift)], lambda g: polar(g, math.pi, .9), 2300, [EDGE(.9, 1.18, 1.62, .04)], extra=wisps)
@style
def swept():    # longer on top, falling to one side, tucked behind the ears
    lift = lambda az, ph, s: .006 + smooth((2.1 - ph) / .9) * .022 + .02 * bump(ph, .75, .4) * np.where(s > 0, 1, .55)
    def wisps(M):
        for i in range(9): x = i / 8; b = over((-.42 + .2 * x, .72 - .3 * x), (.35 + 1.05 * x, 1.0 + .3 * x), [.02, .058, .056, .02]); M.lock(b, [.6, 1, .9, .12], .021, .012, grey(M), segs=9, ring=6, streak=0, root=.9, tip=1.12)
        for s in S2:
            for i in range(4): b = over((s * (1.0 + .12 * i), .9 + .1 * i), (s * (1.75 + .15 * i), 1.75 + .08 * i), [.024, .032, .026, .014]); M.lock(b, [.6, 1, .9, .15], .02, .01, grey(M), segs=8, ring=6, streak=0)
    shell('swept', [Scalp(lift), back_], lambda g: polar(g, math.pi, 1.15), 2500, [EDGE(.9, 1.34, 2.48)], extra=wisps, amp=.0015)
@style
def waves():    # thick waves, middle parting, down past the ears
    lift = lambda az, ph, s: .012 + .026 * smooth(ph / .5) - .01 * bump(az, 0, .12) * smooth((1 - ph) / .3)
    def wisps(M):
        for s in S2:
            for i in range(12):
                k = i / 11; a = over((s * .1, .82 - .66 * k), (s * (.72 + 2.2 * k), 1.3), [.012, .044, .05, .048]); e = a[-1]; o = np.array([math.sin(s * (.72 + 2.2 * k)), 0, math.cos(.72 + 2.2 * k)]); low = .19 + .03 * float(M.rng.uniform(-1, 1))
                M.lock(a + [e + o * (.012 * math.sin(3 * t + i)) + np.array([s * .01 * math.cos(5 * t + i), -low * t, 0]) for t in (.33, .66, 1)], [.7, 1, 1, .95, .8, .15], .027, .013, grey(M), segs=14, ring=6, streak=0, root=.85, tip=1.12)
    shell('waves', [Scalp(lift), Blob((0, -.02, -.05), (.17, .15, .14), HAIR)], parted, 1900, [EDGE(.86, 1.5, 2.55), FACE_(-.055, .134)], extra=wisps)
@style
def curly():    # a cloud of small coils
    rng = np.random.default_rng(3); N = 210; ij = np.arange(N) + .5; ph = np.arccos(1 - 1.62 * ij / N); az = ij * 2.39996
    pts = [(a % 6.28318, p) for a, p in zip(az, ph)]; keep_ = [(a if a < math.pi else a - 6.28318, p) for a, p in pts]; keep_ = [(a, p) for a, p in keep_ if p < float(edge_at(np.array([a]), .84, 1.42, 2.4)[0]) - .02]
    b = [Scalp(lambda az, ph, s: .012 + .012 * smooth((1.7 - ph) / .6)), back_] + [Blob(sk(a, p, .026 + .014 * float(rng.random())), .0185 + .006 * float(rng.random()), HAIR) for a, p in keep_]
    def coils(M):
        for a, p in keep_[::2]:
            c = sk(a, p, .038); o = (c - SC) / np.linalg.norm(c - SC); t = np.cross(o, [.3, .8, .5]); t /= np.linalg.norm(t); q = np.cross(o, t); f = float(M.rng.uniform(0, 6.28)); M.lock([c + (t * math.cos(f + k * 1.5) + q * math.sin(f + k * 1.5)) * (.0125 - .0012 * k) + o * (.004 * k - .004) for k in range(6)], [.5, 1, 1, .9, .3], .0068, .0062, grey(M, .16), segs=8, ring=4, streak=0, root=.8, tip=1.2)
    shell('curly', b, lambda g: np.stack([np.sin(g[:, 0] * 90 + g[:, 1] * 40) * .02 + g[:, 0], np.cos(g[:, 2] * 80) * .02 + g[:, 1]], 1), 2300, [EDGE(.8, 1.4, 2.42), FACE_(-.095, .128)], amp=.0009, blend=.0045, extra=coils, dark=.3, reach=.05)
def curtain(name, low, tris, wide=.0, drop=None, tuck=0., n=13, fringe=False):
    """long hair from a parting. Behind it is one combed sheet; ribbons in front of it give it an edge"""
    lift = lambda az, ph, s: .01 + .026 * smooth(ph / .45); rng = np.random.default_rng(6); end = lambda g: low + .016 * np.sin(np.arctan2(g[:, 0], g[:, 2]) * 9) + .008 * np.sin(np.arctan2(g[:, 0], g[:, 2]) * 23) + .03 * smooth((np.abs(np.arctan2(g[:, 0], g[:, 2])) - 1.6) / 1.2)
    sheet = Loft((0, .06, -.03), (0, low - .03, -.05 + tuck), [(0, .178, .165), (.3, .186 + wide * .4, .17), (.7, .186 + wide, .165), (1, .172 + wide, .148)], HAIR)
    inside = Loft((0, .02, -.0), (0, low - .1, -.0), [(0, .145, .14), (.3, .15, .145), (1, .15 + wide, .14)], 0)
    def ribbons(M):
        for s in S2:
            for i in range(n):
                k = i / (n - 1); A = s * (.8 + 1.56 * k); a = over((s * .07, .8 - .62 * k), (A, 1.4), [.012, .042, .05, .046]); e = a[-1]; o = np.array([math.sin(A), 0, math.cos(A)]); L = e[1] - low + .02 * float(M.rng.uniform(-1, 1)); f = float(M.rng.uniform(0, 6))
                M.lock(a + [e + o * (.006 + wide * t + .006 * math.sin(4 * t + f)) + np.array([s * (.008 * math.cos(5 * t + f) - .012 * t * (k < .3)), -L * t, .012 * t * (k < .3)]) for t in (.25, .5, .75, 1)], [.6, 1, 1, 1, .95, .85, .6, .1], .025, .0115, grey(M), segs=15, ring=6, streak=0, root=.88, tip=1.12)
        if fringe:
            for i in range(13): x = i / 12 * 2 - 1; b = over((x * .3, .4), (x * .86, 1.37 + .04 * abs(x) + .02 * float(M.rng.uniform(-1, 1))), [.03, .052, .05, .034]); M.lock(b, [.5, 1, 1, .9, .2], .0235, .0105, grey(M), segs=10, ring=6, streak=0, root=.9, tip=1.08)
    shell(name, [Scalp(lift), sheet], parted, tris, [Where(lambda g: end(g) - g[:, 1]), inside, FACE_(-.055, .129), Blob((0, -.36, .2), (.129, .32, .165), 0)], drop=drop, extra=ribbons, amp=.0016, voxel=.006)
@style
def bob(): curtain('bob', -.17, 1900, .012)
@style
def long(): curtain('long', -.36, 2100, .006, (-.09, .22))
@style
def fringe(): curtain('fringe', -.33, 2000, .006, (-.09, .22), fringe=True)
def tied(name, tie, at, others, tris=2100, high=0.):
    """everything smoothed back to a band, with a few hairs that got away"""
    lift = lambda az, ph, s: .006 + .013 * smooth(ph / .5) + .01 * bump(ph, .6, .4)
    def wisps(M):
        for s in S2:
            for i in range(2): b = over((s * (.78 + .16 * i), 1.0 + .1 * i), (s * (1.02 + .1 * i), 1.62 + .1 * i), [.004, .018, .02, .02]); M.lock(b + [b[-1] + np.array([s * .004, -.04, .006])], [.5, 1, .8, .5, .1], .0075, .006, grey(M), segs=8, ring=5, streak=0)
            for i in range(5): b = over((s * (.12 + .17 * i), .93 + .03 * i), (s * (1.0 + .3 * i), .95 - .03 * i), [.006, .026, .03, .02]); M.lock(b, [.5, 1, .9, .1], .017, .008, grey(M), segs=7, ring=6, streak=0, root=.92, tip=1.08)
    shell(name, [Scalp(lift), Blob((0, -.0, -.05), (.15, .14, .132), HAIR), limb(np.array(at) * (1, 1, .8), at, .06, .034, HAIR)], lambda g: polar(g, *tie), tris, [EDGE(.88, 1.42, 2.36)], amp=.0013, others=others, extra=wisps, drop=(-.12, .2) if name != 'bun' else None)
@style
def ponytail(): reset(); tied('ponytail', (math.pi, 1.12), (0, .115, -.212), [rope([(0, .115, -.205), (0, .125, -.262), (.006, .06, -.3), (.004, -.06, -.292), (-.004, -.18, -.268), (0, -.27, -.262)], [.026, .046, .056, .055, .042, .008], 900, .5), band_((0, .118, -.226), .03, .03, .011, 1.4)])
@style
def bun():
    reset()
    k = np.linspace(0, 1, 15); coil = [(math.cos(t * 9.4) * (.012 + .036 * t), .16 + math.sin(t * 9.4) * (.012 + .036 * t), -.218 - .036 * (1 - t)) for t in k]
    tied('bun', (math.pi, .92), (0, .155, -.19), [rope([np.array(c) for c in coil], [.024, .027, .027, .026, .02], 1000, 0.), band_((0, .148, -.2), .044, .044, .01, 1.2)])
@style
def braid():
    reset()
    parts = [band_((0, .06, -.218), .026, .026, .01, 1.3), band_((0, -.33, -.232), .016, .016, .007, .1)]
    for j in range(3): parts.insert(j, rope([(math.sin(t * 15.7 + j * 2.0944) * .023 * (1 - .35 * t), .06 - .385 * t, -.236 - .02 * math.sin(t * 3.1) + .5 * math.sin(2 * (t * 15.7 + j * 2.0944)) * .017) for t in np.linspace(0, 1, 18)], [.021, .024, .024, .021, .014], 700, 0.))
    parts.insert(3, rope([(0, -.32, -.234), (.002, -.36, -.232), (0, -.395, -.226)], [.015, .017, .004], 120))
    tied('braid', (math.pi, 1.36), (0, .062, -.205), parts)

# ---------------------------------------------------------------- hats
HATS = {}
def hat(f): HATS[f.__name__] = f; return f
def worn(name, ob, cls, shade, reach=.05, dark=.5):
    p = verts(ob); skull = link('skull', *ball_mesh(SC, SK * .985)); keep(name, ob, cls, np.tile(hexc(HREF), (len(p), 1)) * np.asarray(shade)[:, None], one_bone(len(p), HEAD), reach, dark, others=(skull,)); bpy.data.objects.remove(skull)
rim_y = lambda g, tip=.12: .058 - (g[:, 2] + .016) * -tip          # brims sit a little higher in front
groove = lambda x, w: np.exp(-(x / w) ** 2)
@hat
def cap():
    reset(); C = SC + np.array([0, .004, 0]); size = SK + np.array([.027, .034, .025]); lo = lambda g: rim_y(g, .1)
    def seams(g): d = (g - C) / size; az = np.arctan2(d[:, 0], d[:, 2]); a = np.abs(np.sin(az * 3)) / 3; top = np.hypot(d[:, 0], d[:, 2]); return .0034 * groove(a * top, .016) * smooth((top - .05) / .1) + .0016 * groove(g[:, 1] - lo(g) - .021, .0025) - .0005 * np.sin(az * 5 + g[:, 1] * 30)
    hi = sculpt([Blob(C, size, TOP), Blob(C + np.array([0, size[1] + .001, 0]), (.012, .006, .012), TOP)], .0048, .005, [Where(lambda g: lo(g) - g[:, 1])], seams); dome = lighter(hi, 1500); bpy.data.objects.remove(hi)
    v, N, K = [], 22, 7
    for side in (0, 1):
        for i in range(N + 1):
            a = (i / N * 2 - 1) * 1.186
            for k in range(K + 1): t = k / K; L = .128 * max(0, math.cos(a * 1.32)) ** .62; x, z = math.sin(a) * size[0] * .965 * (1 + .04 * t), C[2] + math.cos(a) * size[2] * .965 + (L + .004) * t; th = .0052 * math.sqrt(max(0, 1 - t ** 6)) * (1 if side == 0 else -1); v.append(P(x, .058 + .1 * (z - .02 * t) - .012 * t - .95 * x * x * t * (L / .128) ** 1.2 + .004 * (1 - t) + th, z))
    q = lambda side, i, k: side * (N + 1) * (K + 1) + i * (K + 1) + k; F = [(q(0, i, k), q(0, i + 1, k), q(0, i + 1, k + 1), q(0, i, k + 1)) for i in range(N) for k in range(K)] + [(q(1, i, k), q(1, i, k + 1), q(1, i + 1, k + 1), q(1, i + 1, k)) for i in range(N) for k in range(K)] + [(q(0, i, K), q(0, i + 1, K), q(1, i + 1, K), q(1, i, K)) for i in range(N)]
    brim = facing_out(link('brim', v, F)); brim.data.shade_smooth(); b = verts(brim); n = len(dome.data.vertices); worn('cap', dome, TOP, np.ones(n)); worn('brim', brim, TOP, .82 + .1 * np.sin((b[:, 2] + b[:, 0] ** 2 * 2) * 420) ** 8, .05, .6)
def knit(name, C, size, rows, n, rib, shade):
    """something knitted that goes right round the head: rows of (height, how far out, how deep the ribs are)"""
    v = []; N = n * 2
    for y, out, k in rows:
        for i in range(N):
            az = i / N * 6.28318; q = (y - C[1]) / size[1]; r = math.sqrt(max(0, 1 - q * q)); d = out - rib * k * (i % 2); v.append(P(C[0] + math.sin(az) * (size[0] * r + d), y + .12 * (C[2] + math.cos(az) * size[2] * r + .016) * (1 if y < .19 else 0) * smooth((.19 - y) / .06), C[2] + math.cos(az) * (size[2] * r + d)))
    R = len(rows); F = [(i * N + k, i * N + (k + 1) % N, (i + 1) * N + (k + 1) % N, (i + 1) * N + k) for i in range(R - 1) for k in range(N)]
    if rows[0][0] > C[1] + size[1] * .98: F.append(tuple(range(N))[::-1])
    ob = facing_out(link(name, v, F)); ob.data.shade_smooth(); worn(name, ob, TOP, shade * (1 - .22 * (np.arange(len(v)) % 2)), .04, .6)
@hat
def beanie():
    reset(); C = SC + np.array([0, .012, -.006]); size = SK + np.array([.027, .046, .028]); top = C[1] + size[1]
    knit('beanie', C, size, [(C[1] + size[1] * math.cos(a), .0, min(1, a * 1.1) * .9) for a in (.05, .16, .32, .52, .74, .96, 1.2, 1.5)], 44, .0052, np.ones(1))
    knit('cuff', C, size, [(.096, -.002, .4), (.1, .0055, .7), (.094, .0105, 1), (.07, .012, 1), (.046, .0115, 1), (.034, .008, .8), (.03, .0, .4), (.034, -.012, 0)], 44, .0056, np.full(1, .9))
@hat
def helmet():
    reset(); C = SC + np.array([0, .002, -.002]); size = SK + np.array([.05, .05, .052]); lo = lambda g: rim_y(g, .2) - .022
    at = lambda az, ph, k=1.: C + size * k * np.array([math.sin(ph) * math.sin(az), math.cos(ph), math.sin(ph) * math.cos(az)])
    slots = [limb(at(s * a0, p0, 1.0), at(s * a1, p1, 1.0), .0135, .0095, 0) for s in S2 for a0, p0, a1, p1 in ((.42, .72, .62, 1.06), (1.2, .74, 1.24, 1.14), (2.05, .74, 1.92, 1.12), (2.75, .7, 2.6, 1.05))]
    ridge = lambda g: -.0045 * groove(np.abs(g[:, 0]) - .055 - .1 * (g[:, 1] < 0), .014) * smooth((g[:, 1] - .09) / .05) + .003 * groove(g[:, 1] - lo(g) - .026, .0035)
    hi = sculpt([Blob(C, size, DARK)], .0052, .006, [Where(lambda g: lo(g) - g[:, 1])] + slots, ridge); ob = lighter(hi, 2300); bpy.data.objects.remove(hi); p = verts(ob); r = np.linalg.norm((p - C) / size, axis=1); worn('helmet', ob, DARK, np.where((r < .975) & (p[:, 1] > .07), .16, 1.) * np.where(p[:, 1] - lo(p) < .024, .74, 1.))
@hat
def headband():
    reset(); C = SC.copy(); m = .1
    knit('headband', C, SK, [(m + .026, .001, 0), (m + .0275, .009, .2), (m + .022, .0125, 1), (m + .012, .0132, .3), (m, .0135, 1), (m - .012, .0132, .3), (m - .022, .0125, 1), (m - .0275, .009, .2), (m - .026, .001, 0)], 26, .0012, np.ones(1))

def build(*want):
    stars.pack = relative; stars.keep.__globals__['pack'] = relative
    faces = [f for f in FACES if not want or 'faces' in want or f in want]; styles = [h for h in HAIRS if not want or 'hair' in want or h in want]; hats = [h for h in HATS if not want or 'hats' in want or h in want]

    for f in faces: print(f); PARTS.clear(); meta = make_face(f); json.dump(dict(meta=meta, **PARTS), open(os.path.join(OUT_, 'faces', f + '.json'), 'w'), separators=(',', ':'))
    for h in styles: print(h); PARTS.clear(); HAIRS[h](); json.dump(PARTS, open(os.path.join(OUT_, 'hair', h + '.json'), 'w'), separators=(',', ':'))
    for h in hats: print(h); PARTS.clear(); HATS[h](); json.dump(PARTS, open(os.path.join(OUT_, 'hats', h + '.json'), 'w'), separators=(',', ':'))
if __name__ == '__main__': build(*sys.argv[1:])
