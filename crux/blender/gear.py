"""What climbers wear and clip: harness, chalk bag, carabiners, quickdraws, belay device, lowering hooks.
Pure red and pure green are stand-ins: the game swaps them for each colourway's main and accent."""
from kit import *
M, A, INK, GREY, STEEL, LIGHT, WEB = (1, 0, 0), (0, 1, 0), (.105, .11, .125), (.34, .36, .39), (.7, .72, .75), (.86, .87, .89), (.2, .21, .235)
dim = lambda c, k: tuple(x * k for x in c)
# ---- ribbons and pads: one cross-section carried along a path
PAD = [(-1, .1, INK), (-.985, .6, INK), (-.9, .8, INK), (-.84, .72, INK), (-.835, .7, dim(M, .7)), (-.76, .92, M), (-.5, 1, M), (-.3, .99, M), (-.255, .8, dim(M, .55)), (-.2, 1, M), (.2, 1, M), (.255, .8, dim(M, .55)), (.3, .99, M), (.5, 1, M), (.76, .92, M), (.835, .7, dim(M, .7)), (.84, .72, INK), (.9, .8, INK), (.985, .6, INK), (1, .1, INK), (.85, -.9, GREY), (.3, -1, GREY), (-.3, -1, GREY), (-.85, -.9, GREY)]
def strap(c, edge=None): e = edge or dim(c, .72); return [(-1, .5, e), (-.8, 1, e), (-.72, .95, e), (-.7, .95, c), (-.1, 1, c), (.1, 1, c), (.7, .95, c), (.72, .95, e), (.8, 1, e), (1, .5, e), (1, -.6, e), (0, -1, e), (-1, -.6, e)]
def ribbon(k, at, across, w, t, section, closed=False, caps=True):
    """`at` is where the middle runs, `across` the way its width points at each spot, w and t its half width and half thickness there"""
    at = np.array(at, float); n = len(at); X = np.broadcast_to(np.array(across, float), at.shape).copy(); w, t = np.broadcast_to(w, n), np.broadcast_to(t, n); go = np.roll(at, -1, 0) - np.roll(at, 1, 0)
    if not closed: go[0], go[-1] = at[1] - at[0], at[-1] - at[-2]
    X -= go * ((X * go).sum(1) / np.maximum((go * go).sum(1), 1e-12))[:, None]; X /= np.linalg.norm(X, axis=1, keepdims=True); N = np.cross(go, X); N /= np.linalg.norm(N, axis=1, keepdims=True); K = len(section); v, c = [], []
    for i in range(n):
        for u, h, col in section: v.append(at[i] + X[i] * u * w[i] + N[i] * h * t[i]); c.append(col)
    f = [(i * K + j, i * K + (j + 1) % K, ((i + 1) % n) * K + (j + 1) % K, ((i + 1) % n) * K + j) for i in range(n if closed else n - 1) for j in range(K)] + ([] if closed or not caps else [tuple(range(K))[::-1], tuple((n - 1) * K + j for j in range(K))])
    c = np.array(c); o = facing_out(link('ribbon', [P(*x) for x in v], f)); k.parts.append((o, lambda p, c=c: c)); return o
def through(pts, n=24, closed=False):
    """a smooth line through these points"""
    p = np.array(pts, float); q = np.concatenate([p[-1:], p, p[:2]]) if closed else np.concatenate([2 * p[:1] - p[1:2], p, 2 * p[-1:] - p[-2:-1]]); m = len(p) if closed else len(p) - 1; out = []
    for i in range(n if closed else n + 1):
        u = i / n * m; j = min(int(u), m - 1); u -= j; a, b, c, d = q[j:j + 4]; out.append(.5 * ((2 * b) + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return np.array(out)
def krab(k, at, yaw=0., size=1., body=LIGHT, gate=STEEL, kind='wire', up=1, roll=0., pear=0., tilt=0.):
    """a carabiner hanging in the plane facing +z: a D with a hooked nose, and a gate on its right"""
    top, low = .0165 + pear * .004, .0225 + pear * .009; H = .05
    line = [(.0175, .021), (.0195, .035), (.0125, .0468), (-.003, .0498), (-.0165, .0425), (-.0215, .026), (-.0205, 0), (-.0195, -.026), (-.0165, -.0405), (-.004, -.0498), (.0125, -.0475), (.0235, -.036), (.0245, -.024)] if not pear else [(.0205, .018), (.0265, .031), (.0205, .046), (.002, .0535), (-.018, .046), (-.0265, .027), (-.0225, 0), (-.0185, -.028), (-.0135, -.044), (.0, -.0505), (.0135, -.045), (.0195, -.033), (.0205, -.024)]
    cy, sy, cr, sr, ct, st = math.cos(yaw), math.sin(yaw), math.cos(roll), math.sin(roll), math.cos(tilt), math.sin(tilt)
    def T(p):
        x, y, z = p[0] * size, p[1] * size * up, p[2] * size; x, y = x * cr - y * sr, x * sr + y * cr; y, z = y * ct - z * st, y * st + z * ct; return (at[0] + x * cy + z * sy, at[1] + y, at[2] - x * sy + z * cy)
    k.tube([T((x, y, 0)) for x, y in through(line, 30)], .0046 * size, body, 8)
    a, b = line[-1], line[0]
    if kind == 'wire':
        for z in (-.0027, .0027): k.tube([T((a[0], a[1] - .002, z)), T((a[0] - .0004, 0, z)), T((b[0], b[1] + .001, z * .5))], .00145 * size, gate, 6)
    else:
        k.tube([T((a[0], a[1], 0)), T((b[0], b[1], 0))], .0043 * size, gate, 8)
        if kind == 'screw': k.tube([T((a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, 0)) for u in (.16, .2, .72, .76)], .0074 * size, dim(gate, .62), 10)
    k.tube([T((b[0] - .001, b[1] - .001, 0)), T((b[0] + .0005, b[1] + .004, 0))], .0056 * size, body, 8); return T
# ---- the harness, drawn round the hips; the leg loop is drawn round one thigh
BX, BZ = .1945, .148
def ringat(a, y, out=0.): return np.array([math.sin(a) * (BX + out), y, math.cos(a) * (BZ + out)])
def harness(k):
    ang = np.linspace(.42, 2 * math.pi - .42, 46); back = np.cos(ang - math.pi) * .5 + .5; from_end = np.minimum(ang - .42, 2 * math.pi - .42 - ang); ease = np.clip(from_end / .5, 0, 1) ** .6
    level = lambda a: .012 + .012 * (np.cos(a - math.pi) * .5 + .5); w = .0145 + (.0255 + .007 * back) * ease; t = .0045 + .0085 * ease
    ribbon(k, [ringat(a, level(a)) for a in ang], (0, 1, 0), w, t, PAD)
    webbing = np.linspace(-1.5, .62, 26); ribbon(k, [ringat(a, level(a) - .001, .0145 if abs(a) > .75 else .0115 + (.003 * abs(a) / .75)) for a in webbing], (0, 1, 0), .0125, .0017, strap(A))   # the belt that does the work, tail folded back round the hip
    ribbon(k, [ringat(a, level(a) - .002, .0095) for a in np.linspace(-.66, .66, 14)], (0, 1, 0), .0125, .0017, strap(WEB))
    for a in (-1.02, -1.42): ribbon(k, [ringat(a + d, level(a), .0168) for d in (-.03, 0, .03)], (0, 1, 0), .0165, .0014, strap(INK))                                                   # keepers for the tail
    for a, m in ((-.4, 1),):                                                                                                                                                         # double-back buckle
        p = ringat(a, level(a), .0145); o = np.array([math.cos(a), 0, -math.sin(a)]); n = np.array([math.sin(a), 0, math.cos(a)])
        for s, col, r in ((0, STEEL, .0031), (.0135, LIGHT, .0029)): c = p + o * (s - .006); k.tube(through([c + o * x + np.array([0, y, 0]) + n * (.0025 + .12 * s) for x, y in ((-.0135, -.0165), (-.0135, .0165), (.0135, .0165), (.0135, -.0165))], 20, True).tolist() + [list(c + o * -.0135 + np.array([0, -.0165, 0]) + n * .0025)], r, col, 7)
    f = ringat(0, level(0), .0125)
    ribbon(k, through([(0, f[1] + .021, f[2] - .004), (0, f[1] + .021, f[2] + .004), (0, f[1], f[2] + .0075), (0, f[1] - .021, f[2] + .005), (0, f[1] - .024, f[2] - .003)], 12), (1, 0, 0), .0135, .0027, strap(M, INK))      # upper tie-in point
    cy, cz = -.066, .1695; ribbon(k, [(0, cy + .052 * math.sin(a) + math.copysign(.006, math.sin(a)) * (abs(math.sin(a)) > .5), cz + .0135 * math.cos(a)) for a in np.linspace(0, 2 * math.pi, 28, endpoint=False)], (1, 0, 0), .0098, .0027, strap(A), closed=True)   # belay loop
    ribbon(k, [(0, cy - .012, cz + .0143), (0, cy, cz + .0148), (0, cy + .012, cz + .0143)], (1, 0, 0), .0102, .0017, strap(dim(A, .6)))                                                             # its bar tack
    ribbon(k, through([(-.05, -.137, .118), (-.026, -.119, .1475), (0, -.113, .1585), (.026, -.119, .1475), (.05, -.137, .118)], 16), (0, 1, .25), .0135, .0025, strap(WEB))                       # lower tie-in, joining the legs
    for s in (-1, 1):
        a = math.pi - s * .5; ribbon(k, through([ringat(a, .0, .006), ringat(a, -.045, .003), ringat(a - s * -.02, -.09, -.006), ringat(a - s * -.05, -.138, -.026)], 10), (math.cos(a), 0, -math.sin(a)), .0075, .0013, strap(INK)); p = ringat(a, -.036, .008); k.box(p[0] - .012, p[1] - .007, p[2] - .003, p[0] + .012, p[1] + .007, p[2] + .003, GREY, .002)
        for a0, a1, dip in ((1.02, 1.62, .046), (1.78, 2.36, .04)):                                                                                                                    # moulded gear loops, held out a little from the hip
            line = through([ringat(s * a0, level(a0) - .02, .01), ringat(s * (a0 + .03), level(a0) - .036, .018), ringat(s * (a0 * .72 + a1 * .28), level(a0) - .03 - dip, .031), ringat(s * (a0 * .3 + a1 * .7), level(a1) - .032 - dip, .031), ringat(s * (a1 - .03), level(a1) - .036, .018), ringat(s * a1, level(a1) - .02, .01)], 14); k.tube(line.tolist(), .0044, dim(A, .82), 7)
            for q in (a0, a1): p = ringat(s * q, level(q) - .022, .0125); k.tube([(p[0], p[1] + .008, p[2]), (p[0], p[1] - .012, p[2])], .0068, INK, 8)
    k.tube(through([ringat(math.pi - .06, .02, .011), ringat(math.pi - .05, -.012, .017), ringat(math.pi + .05, -.012, .017), ringat(math.pi + .06, .02, .011)], 10).tolist(), .0032, INK, 7)          # haul loop
def legloop(k):
    """round the right thigh: wide and padded outside, narrow between the legs"""
    ang = np.linspace(0, 2 * math.pi, 32, endpoint=False); out = np.sin(ang) * .5 + .5; rise = lambda a: .026 * math.sin(a) + .006 * math.cos(a)
    at = [(math.sin(a) * .0975, rise(a), math.cos(a) * .1075) for a in ang]; ribbon(k, at, (0, 1, 0), .0125 + .0225 * out ** .8, .0035 + .0068 * out ** .7, PAD, closed=True)
    ribbon(k, [(math.sin(a) * (.0975 + .0118), rise(a), math.cos(a) * (.1075 + .0118)) for a in np.linspace(-.55, 1.5, 18)], (0, 1, 0), .0095, .0015, strap(A))
    a = .5; p = np.array([math.sin(a) * .112, rise(a), math.cos(a) * .122]); o = np.array([math.cos(a), 0, -math.sin(a)]); n = np.array([math.sin(a), 0, math.cos(a)])
    k.tube(through([p + o * x + np.array([0, y, 0]) + n * .002 for x, y in ((-.012, -.0125), (-.012, .0125), (.012, .0125), (.012, -.0125))], 18, True).tolist() + [list(p + o * -.012 + np.array([0, -.0125, 0]) + n * .002)], .0025, LIGHT, 7)
def shift(k, start, fn):
    for o, _ in k.parts[start:]:
        q = fn(verts(o)); o.data.vertices.foreach_set('co', q[:, [0, 2, 1]].reshape(-1)); o.data.update()
def worn(): 
    reset(); k = Kit(); harness(k); k.done('harness', .06, dark=.5, sharp=.9)
    reset(); k = Kit(); legloop(k); k.done('legloop', .05, dark=.5, sharp=.9)
    # hanging on a peg, or from somebody's hand: the belt pinched flat, the legs falling below
    reset(); k = Kit(); harness(k); shift(k, 0, lambda p: np.stack([p[:, 0] * .86, p[:, 1] - .035, p[:, 2] * .42 + .02 * np.cos(p[:, 0] * 14)], 1))
    for s in (-1, 1): n = len(k.parts); legloop(k); shift(k, n, lambda p: np.stack([s * (p[:, 0] * .86 + .088), p[:, 1] * 1.1 - .2 + p[:, 2] * .12, p[:, 2] * .5 + s * .012], 1))
    for o, _ in k.parts: facing_out(o)
    k.done('harness_hung', .06, dark=.45, sharp=.9)
def chalkbag():
    reset(); k = Kit(); R = .064; n = 40; prof = [(.0, -.078), (.034, -.078), (.052, -.0745), (.0595, -.064), (.0615, -.05), (.0635, -.02), (.066, .02), (.0655, .045), (.063, .058)]
    v, c = [], []
    for j, (r, y) in enumerate(prof):
        for i in range(n):
            a = i / n * 2 * math.pi; seam = max(0, 1 - abs(((i * 4 / n + .5) % 1) - .5) * n / 4 / .9) * (0 if j < 3 else 1); q = r - .0022 * seam + .0016 * math.sin(a * 5 + y * 60) * math.sin(y * 45 + 1) * (j > 2); v.append((math.sin(a) * q, y, math.cos(a) * q)); c.append(dim(INK, 1.3) if y < -.045 else dim(M, .74) if seam > .5 else M)
    c = np.array(c); o = facing_out(link('sack', [P(*x) for x in v], [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(prof) - 1) for i in range(n)])); k.parts.append((o, lambda p, c=c: c))
    hoop = lambda r, y, w, t, sec, m=40, wob=0.: ribbon(k, [(math.sin(a) * (r + wob * math.sin(a * 9)), y + wob * math.sin(a * 7 + 1), math.cos(a) * (r + wob * math.sin(a * 9))) for a in np.linspace(0, 2 * math.pi, m, endpoint=False)], (0, 1, 0), w, t, sec, closed=True)
    hoop(.0655, .047, .0085, .0022, strap(dim(M, .62))); hoop(.0625, -.0465, .003, .0016, strap(A))
    # fleece lining rolled over the lip, and the chalk inside it
    fleece = (.93, .9, .84); K = 9; v = []; 
    for i in range(48):
        a = i / 48 * 2 * math.pi; r0 = .0645
        for j in range(K): q = j / (K - 1) * 4.4 - .7; rr = .0098 + .0016 * math.sin(i * 2.9 + j * 2.3) * math.sin(i * 1.3 - j); v.append((math.sin(a) * (r0 + math.cos(q) * rr), .064 + math.sin(q) * rr * 1.15, math.cos(a) * (r0 + math.cos(q) * rr)))
        v[-1] = (math.sin(a) * .05, .012, math.cos(a) * .05)
    k.parts.append((link('fleece', [P(*x) for x in v], [(i * K + j, i * K + j + 1, ((i + 1) % 48) * K + j + 1, ((i + 1) % 48) * K + j) for i in range(48) for j in range(K - 1)]), lambda p, f=np.array(fleece): np.where((p[:, 1] < .02)[:, None], f * .72, f)))
    m = 20; rows = [(0, .0), (.018, 0), (.036, 0), (.0505, 0)]; v = [(math.sin(i / m * 6.28318) * r, .03 + .011 * math.sin(i * 1.7 + r * 90) * (r > 0) * math.cos(r * 30) + .009 * math.cos(r * 40), math.cos(i / m * 6.28318) * r) for r, _ in rows for i in range(m)]
    k.parts.append((link('chalk', [P(*x) for x in v], [(j * m + i, (j + 1) * m + i, (j + 1) * m + (i + 1) % m, j * m + (i + 1) % m) for j in range(3) for i in range(m)]), (.97, .97, .96)))
    # drawcord and its toggle, a brush in its sleeve, a zip pocket and a patch on the outside (-z)
    k.rod((.045, .043, -.052), (.054, .041, -.062), .0068, INK, n=10, ease=.0015); k.tube(through([(.05, .042, -.057), (.06, .02, -.066), (.057, -.008, -.067), (.062, -.03, -.062)], 10).tolist(), .0017, A, 6); k.tube(through([(.052, .042, -.056), (.054, .018, -.068), (.05, -.012, -.069)], 8).tolist(), .0017, A, 6)
    hold = lambda y: ribbon(k, [(-.066 - .0135 * math.sin(a), y, -.0155 * math.cos(a)) for a in np.linspace(0, math.pi, 9)], (0, 1, 0), .0065, .0013, strap(INK)); hold(.022); hold(-.022)
    k.rod((-.0715, -.052, 0), (-.0715, .075, 0), .0062, (.8, .6, .38), .0052, 12, .001); k.box(-.0775, .068, -.0065, -.0655, .108, .0065, (.8, .6, .38), .003); k.box(-.0905, .073, -.0052, -.0775, .104, .0052, (.95, .93, .88), .0015); k.box(-.0785, .074, -.0058, -.0765, .103, .0058, (.25, .25, .27), 0)
    arc = lambda r, y, a0, a1, N=9: [(math.sin(math.pi + a) * r, y, math.cos(math.pi + a) * r) for a in np.linspace(a0, a1, N)]
    ribbon(k, arc(.0655, -.012, -.52, .52), (0, 1, 0), .026, .0026, [(-1, 0, dim(M, .7)), (-.95, .8, dim(M, .7)), (-.8, 1, dim(M, .88)), (.72, 1, dim(M, .88)), (.74, .7, INK), (.86, .7, INK), (.88, 1.1, dim(M, .8)), (.97, 1, dim(M, .7)), (1, 0, dim(M, .7)), (0, -1, INK)])
    ribbon(k, arc(.0688, -.016, -.2, .2, 5), (0, 1, 0), .0115, .0012, strap(A)); k.box(.021, .006, -.0705, .0245, .011, -.066, LIGHT, .001)
    for s in (-1, 1): ribbon(k, [(s * .034, .078, .06), (s * .034, .052, .066), (s * .034, .025, .0655)], (1, 0, 0), .007, .0018, strap(INK))
    k.done('chalkbag', .05, dark=.42, sharp=.9)
    # the thin belt it hangs from when there's no harness
    reset(); k = Kit(); ribbon(k, [ringat(a, .012 + .012 * (math.cos(a - math.pi) * .5 + .5), .012) for a in np.linspace(0, 2 * math.pi, 40, endpoint=False)], (0, 1, 0), .0095, .0019, strap(INK), closed=True)
    f = ringat(-.25, .012, .015); k.box(f[0] - .024, f[1] - .0125, f[2] - .002, f[0] + .024, f[1] + .0125, f[2] + .0085, GREY, .004, 3); k.box(f[0] - .006, f[1] - .009, f[2] + .006, f[0] + .012, f[1] + .009, f[2] + .0095, INK, .002); k.done('chalkbelt', .05, dark=.5)
def metal():
    # a bolt and hanger for the wall, and the quickdraw that swings from it (hung from its origin): carabiner, stitched sling, bent-gate carabiner for the rope
    reset(); k = Kit(); k.box(-.019, -.018, -.004, .019, .02, .0005, STEEL, .003); k.rod((0, .004, 0), (0, .004, .011), .0095, LIGHT, n=6, ease=.001); k.rod((0, .004, .011), (0, .004, .0165), .0042, STEEL, n=10)
    k.tube(through([(0, -.016, .0), (0, -.024, .013), (0, -.035, .017), (0, -.041, .008), (0, -.036, -.001)], 12).tolist(), .0036, STEEL, 8)
    k.done('bolt', .04, dark=.55, sharp=.9); reset(); k = Kit()
    krab(k, (.003, -.076, .017), size=1.0, body=LIGHT, gate=STEEL, kind='solid')
    w = [(-.117, .0082), (-.126, .0088), (-.136, .0078), (-.15, .0074), (-.18, .0074), (-.194, .0078), (-.204, .0088), (-.213, .0082)]
    for s in (1, -1): ribbon(k, [(0, y, .017 + s * (.0052 if i in (0, 7) else .0036 if i in (1, 6) else .0021)) for i, (y, _) in enumerate(w)], (1, 0, 0), [x[1] * 1.35 for x in w], .0021, strap(M))
    for y in (-.142, -.188): ribbon(k, [(0, y + .006, .0225), (0, y - .006, .0225)], (1, 0, 0), .0085, .0012, strap(dim(A, .9)))
    k.box(-.0105, -.2175, .0095, .0105, -.2, .0245, INK, .003)
    krab(k, (.003, -.256, .017), size=1.04, body=A, gate=LIGHT, kind='wire', up=-1); shift(k, 0, lambda p: p + np.array([0, .036, -.012])); k.done('quickdraw', .05, dark=.55, sharp=.9)
    # locking carabiners, a belay device with its lever, and the same pair hanging from a gear loop
    reset(); k = Kit(); krab(k, (0, .034, 0), 1.5708, 1.06, LIGHT, GREY, 'screw', pear=1); k.done('krab', .04, dark=.6, sharp=.9)
    def device(at, y=0.):
        o = np.array(at, float); cy, sy = math.cos(y), math.sin(y); q = lambda x, h, z: (o[0] + x * cy + z * sy, o[1] + h, o[2] - x * sy + z * cy); shell = [(-.019, -.03), (.012, -.033), (.024, -.016), (.0255, .012), (.014, .031), (-.01, .033), (-.0245, .018), (-.026, -.012)]
        for z0, z1, c in ((-.0135, -.0095, M), (.0095, .0135, M), (-.0095, .0095, INK)):
            r = through(shell, 26, True) * (.88 if c is INK else 1); v = [q(a, b, z) for z in (z0, z1) for a, b in r]; m = len(r); k.add(facing_out(link('plate', [P(*x) for x in v], [tuple(range(m)), tuple(range(m, 2 * m))[::-1]] + [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)])), c, .0012)
        k.tube([q(.02, .012, .0165), q(-.006, .0185, .018), q(-.03, .012, .0175)], .0044, INK, 8); k.rod(q(.006, -.006, .0125), q(.006, -.006, .016), .0062, LIGHT, n=14); k.tube([q(-.018, -.021, .0145), q(.016, -.024, .0145)], .0016, A, 6)
    reset(); k = Kit(); krab(k, (0, .034, 0), 1.5708, 1.06, LIGHT, GREY, 'screw', pear=1); device((0, .099, .002), 1.5708); k.done('device', .04, dark=.55, sharp=.9)
    reset(); k = Kit(); krab(k, (0, -.044, 0), 0, 1.0, LIGHT, GREY, 'screw', pear=1, up=-1); device((.001, -.112, .002), 0); k.done('racked', .04, dark=.55, sharp=.9)
    # lowering hooks at the top of a line: two opposed steel hooks on a plate
    reset(); k = Kit(); k.box(-.095, -.022, -.03, .095, .026, -.02, STEEL, .005)
    for s in (-1, 1):
        k.rod((s * .072, .002, -.02), (s * .072, .002, -.008), .0115, LIGHT, n=6, ease=.001); x = s * .034
        k.tube(through([(x, .022, -.022), (x, .014, -.004), (x, -.012, .002)], 8).tolist(), .0062, GREY, 8); k.tube(through([(x, -.006, .002), (x, -.034, -.004), (x, -.066, .0), (x, -.084, .02), (x, -.07, .042), (x, -.044, .044)], 18).tolist(), .0088, (.6, .62, .65), 10); k.tube([(x, -.046, .044), (x, -.026, .004)], .0026, LIGHT, 6)
    k.done('hooks', .06, dark=.5, sharp=.9)
def build(only=None):
    for n, f in dict(worn=worn, chalkbag=chalkbag, metal=metal).items():
        if only in (None, n): f()
    save('gear' if only is None else 'gear_' + only)
