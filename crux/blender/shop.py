"""Reception, the café, the pizza oven and everything on the shop's shelves. Each fixture is drawn in its own
footprint: x to the right, z towards the customer, with the floor at y = 0."""
from kit import *
import gear as G
OAK, BIRCH, WALNUT, INKY, STEEL, CHROME, WHITE, CREAM = [hexc(h) for h in (0xcfa06a, 0xe3c08c, 0x8a5a38, 0x1f2226, 0x474d55, 0xc9cccf, 0xf1ede4, 0xe9dcc0)]
SAGE, TEAL, RUST, MUSTARD, LEAF, CORK, PAPER = [hexc(h) for h in (0x6f8a72, 0x2d6e70, 0xd8683a, 0xe2ab42, 0x4f8a45, 0xc79b67, 0xf6f0e2)]
rnd = lambda seed: np.random.default_rng(seed)
dim = lambda c, k: tuple(min(1, x * k) for x in c)
X, Y, Z = 1, 2, 3                                             # which way timber grain runs
class Fit(Kit):
    """a kit that also remembers which parts are timber, and which way their grain runs"""
    def __init__(s): super().__init__(); s.grain = []
    def add(s, ob, color, ease=0, seg=2, flat=False): r = super().add(ob, color, ease, seg, flat); return r
    def wood(s, x0, y0, z0, x1, y1, z1, color=OAK, along=X, ease=.006, seg=2, rot=None): o = s.box(x0, y0, z0, x1, y1, z1, color, ease, seg, rot); s.grain.append((o, along)); return o
    def outline(s, pts, y0, y1, color, ease=.006, seg=2, along=0):
        """a flat shape seen from above, given some height"""
        n = len(pts); o = facing_out(link('slab', [P(x, y, z) for y in (y0, y1) for x, z in pts], [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [((i + 1) % n, i, n + i, n + (i + 1) % n) for i in range(n)])); s.add(o, color, ease, seg); 
        if along: s.grain.append((o, along))
        return o
    def plate(s, pts, z0, z1, color, ease=.003, seg=2, along=0):
        """a flat shape seen from the front, given some depth"""
        n = len(pts); o = facing_out(link('plate', [P(x, y, z) for z in (z0, z1) for x, y in pts], [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [((i + 1) % n, i, n + i, n + (i + 1) % n) for i in range(n)])); s.add(o, color, ease, seg)
        if along: s.grain.append((o, along))
        return o
    def sculpture(s, blobs, voxel, blend, tris, cut=(), ripple=None, at=(0, 0, 0), marks=(), yaw=0., k=1., jitter=0.):
        """melted shapes among the hard parts"""
        hi = sculpt(blobs, voxel, blend, cut, ripple); lo = lighter(hi, tris); bpy.data.objects.remove(hi); c = paint(lo, blobs, marks, jitter=jitter); s.place(lo, at, yaw, k); s.parts.append((lo, lambda p, c=c: c)); return lo
    def place(s, ob, at, yaw=0., k=1., roll=0.):
        q = verts(ob) * k; cr, sr, c, d = math.cos(roll), math.sin(roll), math.cos(yaw), math.sin(yaw); q = np.stack([q[:, 0] * cr - q[:, 1] * sr, q[:, 0] * sr + q[:, 1] * cr, q[:, 2]], 1); q = np.stack([q[:, 0] * c + q[:, 2] * d, q[:, 1], -q[:, 0] * d + q[:, 2] * c], 1) + np.array(at); ob.data.vertices.foreach_set('co', q[:, [0, 2, 1]].reshape(-1)); ob.data.update()
    def again(s, start, at, yaw=0., k=1., roll=0., tint=None):
        """another copy of the parts added since `start`"""
        for o, c in s.parts[start:len(s.parts)].copy(): n = copy(o); s.place(n, at, yaw, k, roll); s.parts.append((n, c))
    def tilted(s, start, at, pitch, yaw=0.):
        """tip everything added since `start` back by `pitch`, then stand it somewhere"""
        cp, sp, cy, sy = math.cos(pitch), math.sin(pitch), math.cos(yaw), math.sin(yaw)
        for o, _ in s.parts[start:]: q = verts(o); q = np.stack([q[:, 0], q[:, 1] * cp + q[:, 2] * sp, -q[:, 1] * sp + q[:, 2] * cp], 1); q = np.stack([q[:, 0] * cy + q[:, 2] * sy, q[:, 1], -q[:, 0] * sy + q[:, 2] * cy], 1) + np.array(at); o.data.vertices.foreach_set('co', q[:, [0, 2, 1]].reshape(-1)); o.data.update()
    def finish(s, name, reach=.14, dark=.42, sharp=.7, floor=0, tris=None):
        k = np.zeros(sum(len(o.data.vertices) for o, _ in s.parts), int); a = {o.name: g for o, g in s.grain}; i = 0
        for j, (o, _) in enumerate(s.parts): n = len(o.data.vertices); k[i:i + n] = (a[o.name] + 4 * (j * 37 % 60)) if o.name in a else 0; i += n
        c = np.concatenate([np.tile(k_, (len(o.data.vertices), 1)) if not callable(k_) else k_(verts(o)) for o, k_ in s.parts]); ob = join([o for o, _ in s.parts])
        if tris:
            q = ob.data.attributes.new('dye', 'FLOAT_COLOR', 'POINT'); q.data.foreach_set('color', np.concatenate([c, np.ones((len(c), 1))], 1).astype('f').reshape(-1)); finish(ob, tris); d = np.empty(len(ob.data.vertices) * 4, 'f'); ob.data.attributes['dye'].data.foreach_get('color', d); c = np.round(d.reshape(-1, 4)[:, :3], 3); k = np.zeros(len(c), int)
        return export(name, ob, c, occlusion(ob, reach, 40, floor=floor), dark, sharp=sharp, grain=k if k.any() else None)
def rounded(x0, z0, x1, z1, r, n=6):
    """corners in turn: (x1, z1), (x0, z1), (x0, z0), (x1, z0)"""
    r = (r,) * 4 if np.isscalar(r) else r; out = []
    for (cx, cz, a0), q in zip(((x1, z1, 0), (x0, z1, 1), (x0, z0, 2), (x1, z0, 3)), r):
        sx, sz = (1 if a0 in (0, 3) else -1), (1 if a0 < 2 else -1)
        if q < 1e-4: out.append((cx, cz)); continue
        out += [(cx - sx * q + math.cos(a0 * math.pi / 2 + t) * q, cz - sz * q + math.sin(a0 * math.pi / 2 + t) * q) for t in np.linspace(0, math.pi / 2, n)]
    return out
def along(path, step):
    p = np.array(path); d = np.linalg.norm(np.diff(p, axis=0), axis=1); t = np.concatenate([[0], np.cumsum(d)]); n = max(1, round(t[-1] / step)); u = (np.arange(n) + .5) * t[-1] / n
    return [(np.interp(q, t, p[:, 0]), np.interp(q, t, p[:, 1])) for q in u]
def tambour(k, path, y0, y1, color, step=.05, r=.0225, wood=True):
    """a front of upright half-round slats that follows a curve"""
    for x, z in along(path, step):
        o = k.rod((x, y0, z), (x, y1, z), r, color, n=8)
        if wood: k.grain.append((o, Y))
def potplant(k, at, h=.16, r=.045, pot=WHITE, seed=1, n=13, leafc=LEAF):
    k.turned([(.001, 0), (r * .72, 0), (r * .8, .006), (r, h * .42), (r * .93, h * .42), (r * .88, h * .36), (.001, h * .36)], at, pot, 20); q = rnd(seed)
    for i in range(n):
        a = i * 2.4; l = h * (.7 + .5 * q.random()); lean = .35 + .5 * q.random(); b = np.array(at) + (0, h * .36, 0); pts = [b + np.array([math.cos(a) * lean * l * u ** 1.4, l * u * (1 - .35 * u * lean), math.sin(a) * lean * l * u ** 1.4]) for u in np.linspace(0, 1, 5)]
        c = dim(leafc, .75 + .5 * q.random()); G.ribbon(k, pts, (-math.sin(a), 0, math.cos(a)), [.003, .011, .014, .009, .001], .0012, [(-1, .2, c), (0, 1, dim(c, 1.12)), (1, .2, c), (0, -1, dim(c, .8))])
def label(k, x, y, z, w, h, c=PAPER, lines=2, ink=INKY):
    """a printed label on something facing front"""
    k.box(x - w / 2, y, z, x + w / 2, y + h, z + .0012, c, 0)
    for i in range(lines): q = w * (.36 - .1 * (i % 2)); k.box(x - q, y + h * (.72 - i * .3), z + .001, x + q, y + h * (.84 - i * .3), z + .0018, ink, 0)

ALU, ALU2 = hexc(0xb9bdc2), hexc(0x9da2a8)
def laptop():
    """in two parts that meet at the hinge, which runs along x at the origin. The base lies towards -z, where the
    typist is; the lid is drawn shut, so its screen side faces down"""
    reset(); k = Fit(); W, D = .165, .235
    k.outline(rounded(-W, -D, W, .006, (.012, .012, .01, .01), 5), .003, .0145, ALU, .0025, 3)
    for x in (-.14, .14):
        for z in (-D + .02, -.02): k.turned([(.001, 0), (.008, 0), (.008, .0035), (.001, .0035)], (x, 0, z), INKY, 12)
    k.box(-.145, .0138, -.128, .145, .0149, -.022, INKY, .001)                                     # the well the keys sit in
    for r in range(5):
        for c in range(13):
            if r == 0 and 3 <= c <= 8: continue
            x = -.1415 + c * .0219; k.box(x, .0146, -.1255 + r * .0207, x + .0186, .0166, -.1255 + r * .0207 + .0174, dim(INKY, 1.5) if (c, r) not in ((0, 4), (12, 2)) else RUST, .0008, 1)
    k.box(-.1415 + 3 * .0219, .0146, -.1255, -.1415 + 8 * .0219 + .0186, .0166, -.1081, dim(INKY, 1.5), .0008, 1)   # space bar
    k.box(-.055, .0142, -D + .016, .055, .0149, -.138, ALU2, .0006)                               # trackpad
    k.rod((-.12, .0125, .002), (.12, .0125, .002), .0055, INKY, n=14)
    k.box(-W - .0004, .006, -.06, -W + .001, .0105, -.045, INKY, 0); k.box(-W - .0004, .006, -.085, -W + .001, .0105, -.07, INKY, 0)
    k.finish('laptop_base', .04)
    reset(); k = Fit()
    k.outline(rounded(-W, -D, W, -.004, (.012, .012, .006, .006), 5), .0, .0065, ALU, .002, 3)
    k.box(-W + .004, -.0008, -D + .004, W - .004, .0006, -.008, INKY, .0004, 1)                    # black surround
    k.turned([(.001, 0), (.0022, 0), (.0022, .0004), (.001, .0004)], (0, -.0011, -D + .0085), hexc(0x4b5560), 10)   # camera
    # a sticker or two on the back, as on every climber's laptop
    k.outline([(.052 + math.cos(t) * .026, -.135 + math.sin(t) * .026) for t in np.linspace(0, 2 * math.pi, 25)[:-1]], .0064, .0069, TEAL, 0)
    k.outline([(.034, -.121), (.046, -.147), (.052, -.137), (.058, -.152), (.07, -.121)], .0068, .0072, PAPER, 0)
    k.outline(rounded(-.095, -.105, -.03, -.08, (.006,) * 4, 4), .0064, .0069, RUST, 0); k.box(-.086, .0068, -.096, -.04, .0072, -.089, PAPER, 0)
    k.outline(rounded(-.12, -.2, -.085, -.165, (.005,) * 4, 4), .0064, .0069, MUSTARD, 0)
    k.finish('laptop_lid', .04)

def tablet(k, at, lean, yaw=0., screen=TEAL):
    """a tablet leaning on a little stand, screen towards +z"""
    n = len(k.parts); k.box(-.135, .02, -.008, .135, .21, 0, INKY, .005, 3); k.box(-.125, .03, -.001, .125, .2, .0008, screen, 0); k.box(-.11, .165, .0006, .04, .18, .0014, PAPER, 0)
    for i, c in enumerate((RUST, MUSTARD, hexc(0x6fb98f))): k.box(-.11 + i * .076, .1, .0006, -.045 + i * .076, .15, .0014, c, 0)
    k.box(-.11, .05, .0006, .107, .08, .0014, PAPER, 0); k.tilted(n, (0, 0, 0), lean)
    k.box(-.07, 0, -.13, .07, .01, .03, CHROME, .003); k.box(-.07, .008, .012, .07, .034, .02, CHROME, .002); k.rod((0, .008, -.11), (0, .12, -.066), .008, CHROME, n=10); k.tilted(n, at, 0, yaw)
def terminal(k, at, lean, yaw=0.):
    """a card reader with keys and a lit screen"""
    n = len(k.parts); k.box(-.04, .012, -.026, .04, .15, 0, INKY, .008, 3); k.box(-.031, .1, -.001, .031, .138, .0012, hexc(0x8fd0c8), 0)
    for r in range(4):
        for c in range(3): k.box(-.029 + c * .021, .028 + r * .0165, -.001, -.013 + c * .021, .04 + r * .0165, .002, (hexc(0x4aa06b) if (r, c) == (0, 2) else hexc(0xd9466f) if (r, c) == (0, 0) else hexc(0x5a6068)), 0)
    k.tilted(n, (0, 0, 0), lean); k.box(-.045, 0, -.12, .045, .014, .012, STEEL, .004); k.tilted(n, at, 0, yaw)

# ---- reception
def reception():
    reset(); k = Fit(); W = 3; front = rounded(.09, 1.12, W - .09, 1.86, (.34, .34, .02, .02), 9)
    k.outline(rounded(.12, 1.12, W - .12, 1.8, (.3, .3, .02, .02), 9), .1, 1.0, dim(OAK, .55), .003); k.outline(rounded(.16, 1.14, W - .16, 1.76, (.28, .28, .02, .02), 9), 0, .1, INKY, .003)
    n = 9; path = [(W - .13, 1.14)] + [tuple(p) for p in np.array(front[:2 * n]) * 1.0] + [(.13, 1.14)]
    gap = (.93, 2.07); tambour(k, [(x, z - .035) for x, z in path], .115, .985, OAK, .0475, .0225)
    # a panel of real climbing wall set into the middle, with holds bolted on: pinch, jug, crimps and a sloper
    for o, c in k.parts[:]:
        if len(o.data.vertices) == 16 and gap[0] < verts(o)[:, 0].mean() < gap[1] and verts(o)[:, 2].mean() > 1.7: k.parts.remove((o, c)); bpy.data.objects.remove(o)
    k.grain = [(o, g) for o, g in k.grain if any(o is q for q, _ in k.parts)]
    k.wood(gap[0], .115, 1.76, gap[1], .985, 1.85, BIRCH, X, .006); 
    for i in range(7):
        for j in range(5): k.rod((gap[0] + .1 + i * .157, .21 + j * .17, 1.846), (gap[0] + .1 + i * .157, .21 + j * .17, 1.8512), .0085, dim(WALNUT, .45), n=8)
    bean = lambda x, y, sx, sy, d, c, tilt=0.: Blob((x, y, 1.85), (sx, sy, d), c, (0, 0, tilt))
    hold = [bean(1.16, .75, .1, .055, .06, hexc(0x2f7fc1), .3), bean(1.21, .73, .06, .05, .07, hexc(0x2f7fc1)), bean(1.75, .8, .055, .085, .05, hexc(0xd9466f), -.3), bean(1.52, .5, .12, .075, .062, hexc(0xe7a93a), -.1), bean(1.44, .48, .07, .06, .07, hexc(0xe7a93a)), bean(1.12, .36, .05, .035, .04, hexc(0x4aa06b), .5), bean(1.86, .42, .07, .04, .045, hexc(0x4aa06b), -.4), bean(1.88, .24, .045, .035, .04, hexc(0xd9466f)), bean(1.3, .23, .04, .035, .04, hexc(0x2f7fc1), .6)]
    k.sculpture(hold, .007, .008, 1500, cut=[Blob((1.16, .775, 1.905), (.06, .022, .03), hexc(0x2f7fc1), (0, 0, .3)), Blob((1.5, .53, 1.905), (.07, .02, .02), hexc(0xe7a93a))], ripple=lambda p: .0012 * np.sin(p[:, 0] * 160) * np.sin(p[:, 1] * 150))
    for x, y in ((1.18, .735), (1.75, .8), (1.49, .49), (1.12, .36), (1.86, .42)): k.rod((x, y, 1.9), (x, y, 1.924), .008, STEEL, n=8)
    # worktop with a wrap of pale stone, and the slimmer ledge customers lean on
    k.outline(rounded(.03, 1.0, W - .03, 1.93, (.36, .36, .03, .03), 10), 1.0, 1.05, hexc(0xe9e2d4), .012, 3); k.outline(rounded(.045, 1.02, W - .045, 1.9, (.34, .34, .03, .03), 10), .985, 1.002, INKY, .002)
    k.wood(1.86, 1.05, 1.68, 2.62, 1.1, 1.9, OAK, X, .008); k.wood(1.84, 1.1, 1.66, 2.64, 1.13, 1.92, OAK, X, .01, 3)
    # the receptionist's side: two places to work, each with a laptop (see `laptop`), a mouse and its mat
    for ox in (0, .94):
        k.sculpture([Blob((1.6 + ox, 1.06, 1.3), (.03, .02, .048), INKY)], .005, .004, 160); k.box(1.54 + ox, 1.05, 1.22, 1.68 + ox, 1.053, 1.38, TEAL, .001)
    # card reader on its stand, a sign-in tablet, a bell, pens, waivers on a board, hand gel and wristbands
    k.box(2.02, 1.13, 1.74, 2.12, 1.142, 1.84, STEEL, .003); terminal(k, (2.07, 1.142, 1.83), .75)
    tablet(k, (.6, 1.05, 1.74), .5, -.12, hexc(0x3c8d8b))
    k.turned([(.001, 0), (.042, 0), (.044, .006), (.04, .01), (.038, .012)], (2.5, 1.13, 1.79), INKY, 24); k.turned([(.037, .012), (.035, .026), (.024, .04), (.008, .045), (.005, .052), (.001, .053)], (2.5, 1.13, 1.79), hexc(0xd9b35a), 24)
    k.turned([(.001, 0), (.034, 0), (.036, .004), (.036, .095), (.031, .095), (.031, .01), (.001, .01)], (2.3, 1.13, 1.8), TEAL, 22)
    for i, c in enumerate((RUST, INKY, MUSTARD, WHITE, hexc(0x3f6fb0))): a = i * 1.3; k.rod((2.3 + math.cos(a) * .012, 1.14, 1.8 + math.sin(a) * .012), (2.3 + math.cos(a) * .034, 1.28 + .01 * (i % 3), 1.8 + math.sin(a) * .034), .0038, c, n=6)
    k.box(.6, 1.05, 1.3, .82, 1.056, 1.6, CORK, .003, rot=(0, .25, 0)); k.box(.612, 1.056, 1.32, .808, 1.062, 1.58, PAPER, 0, rot=(0, .25, 0)); k.box(.67, 1.056, 1.565, .75, 1.072, 1.592, CHROME, .004, rot=(0, .25, 0))
    for r in range(6): k.box(.65, 1.0622, 1.35 + r * .032, .65 + .12 - .02 * (r % 3), 1.063, 1.356 + r * .032, dim(INKY, 3), 0, rot=(0, .25, 0))
    k.turned([(.001, 0), (.03, 0), (.032, .004), (.032, .1), (.02, .115), (.012, .118), (.012, .135), (.001, .135)], (.95, 1.05, 1.78), hexc(0xcfe6e3), 20); k.tube([(.95, 1.18, 1.78), (.95, 1.205, 1.78), (.95, 1.208, 1.82)], .005, INKY, 8)
    potplant(k, (2.76, 1.05, 1.62), .3, .07, RUST, 5, 17); k.turned([(.002, .0), (.03, .0), (.034, .004), (.036, .05), (.038, .088), (.036, .09), (.034, .086), (.03, .02), (.002, .014)], (1.72, 1.05, 1.2), MUSTARD, 24); k.tube([(1.755, 1.125, 1.2), (1.775, 1.122, 1.2), (1.778, 1.09, 1.2), (1.752, 1.075, 1.2)], .005, MUSTARD, 8)
    # a gentle stack of leaflets, and wristbands on a post
    for i in range(6): k.box(.29 + .002 * (i % 3), 1.05 + i * .004, 1.42, .42 + .002 * (i % 2), 1.0535 + i * .004, 1.6, (RUST, PAPER)[i < 5], 0, rot=(0, .1 * (i % 3), 0))
    k.rod((2.82, 1.05, 1.32), (2.82, 1.24, 1.32), .006, CHROME, n=10); k.turned([(.001, 0), (.045, 0), (.045, .01), (.001, .01)], (2.82, 1.05, 1.32), INKY, 20)
    for i, c in enumerate((RUST, TEAL, MUSTARD, RUST, hexc(0x3f6fb0), TEAL)): k.turned([(.028, .0), (.031, .003), (.031, .015), (.028, .018)], (2.82 + .003 * (i % 2), 1.062 + i * .021, 1.32), c, 20)
    k.finish('reception', .16)

# ---- things to eat
def croissant(k, at, yaw=0., s=1.):
    a = np.linspace(-1.45, 1.45, 9); pts = [(math.sin(t) * .062, .022 + .006 * math.cos(t), math.cos(t) * .046 - .03) for t in a]; r = [.008, .0125, .0185, .025, .0285, .025, .0185, .0125, .008]; B0, D0 = hexc(0xd58f43), hexc(0xa85f25); band = lambda x, y, z: (lambda t: (t - np.floor(t)))(np.abs(np.arctan2(x, z + .03)) * 2.35 + y * 9 + 10.5)
    lo = k.sculpture([limb(pts[i], pts[i + 1], r[i], r[i + 1], B0) for i in range(8)], .0045, .006, 420, ripple=lambda p: -.0042 * band(p[:, 0], p[:, 1], p[:, 2]) + .002, at=at, yaw=yaw, k=s); 
    c = k.parts[-1][1](None); q = verts(lo); rel = q - np.array(at); cy, sy = math.cos(-yaw), math.sin(-yaw); lx, lz = (rel[:, 0] * cy + rel[:, 2] * sy) / s, (-rel[:, 0] * sy + rel[:, 2] * cy) / s; g = np.clip(band(lx, rel[:, 1] / s, lz) * 1.15, 0, 1); c = np.array(D0) * (1 - g[:, None]) + np.array(hexc(0xe3a454)) * g[:, None]; k.parts[-1] = (lo, lambda p, c=c: c)
def muffin(k, at, c=hexc(0x8a5630), chips=hexc(0x3b2116), wrap=CREAM, seed=0):
    n = 20; prof = [(.024, 0), (.034, .04), (.031, .04)]; k.turned([(.001, .002)] + prof, at, wrap, n); q = rnd(seed)
    k.sculpture([Blob((0, .046, 0), (.041, .022, .041), c)] + [Blob((math.cos(i * 2.4) * .008 * math.sqrt(i + 1), .064 - .0015 * i, math.sin(i * 2.4) * .008 * math.sqrt(i + 1)), (.0055, .005, .0055), chips) for i in range(9)], .0045, .0022, 340, ripple=lambda p: .002 * np.sin(p[:, 0] * 210 + seed) * np.sin(p[:, 2] * 190), at=at, yaw=q.random() * 6)
def cookie(k, at, yaw=0., c=hexc(0xcf9450)):
    k.sculpture([Blob((0, .008, 0), (.045, .0095, .045), c)] + [Blob((math.cos(i * 2.4) * .0125 * math.sqrt(i), .0165, math.sin(i * 2.4) * .0125 * math.sqrt(i)), (.006, .004, .006), hexc(0x3b2116)) for i in range(1, 9)], .0045, .0015, 200, ripple=lambda p: .0016 * np.sin(p[:, 0] * 170) * np.sin(p[:, 2] * 150 + 1), at=at, yaw=yaw)
def loafcake(k, at, yaw=0.):
    n = len(k.parts)
    for i in range(6):
        x = -.075 + i * .025 + (.012 if i > 4 else 0); k.plate([(-.038, 0), (.038, 0), (.043, .05), (.036, .07), (.015, .082), (-.015, .082), (-.036, .07), (-.043, .05)], -.0105, .0105, hexc(0xc98d49) if i % 5 else hexc(0x9a5c2a), .003, 1); o = k.parts[-1][0]; k.place(o, (0, 0, 0), math.pi / 2); k.place(o, (x, 0, 0))
    for o, _ in k.parts[n:]: k.place(o, at, yaw)
def cake(k, at, r=.105, h=.085, c=hexc(0x5b3320), ice=hexc(0xf3e4cf), top=hexc(0xc8434b)):
    """a layer cake with one slice already gone"""
    a = np.linspace(.42, 2 * math.pi - .32, 30); y = 0
    for j, (th, col, q) in enumerate(((h * .3, c, 0), (h * .08, ice, .002), (h * .3, c, 0), (h * .08, ice, .002), (h * .2, c, 0), (h * .16, ice, .004))): k.outline([(at[0], at[2])] + [(at[0] + math.cos(t) * (r + q), at[2] + math.sin(t) * (r + q)) for t in a], at[1] + y, at[1] + y + th, col, .0018, 1); y += th
    for i in range(9): t = .62 + i * .6; k.turned([(.001, 0), (.012, .002), (.011, .01), (.004, .016), (.001, .017)], (at[0] + math.cos(t) * r * .78, at[1] + y, at[2] + math.sin(t) * r * .78), ice, 10); k.turned([(.001, 0), (.0075, .003), (.0075, .009), (.001, .014)], (at[0] + math.cos(t) * r * .78, at[1] + y + .013, at[2] + math.sin(t) * r * .78), top, 10)
def stand(k, at, r=.13, h=.1, c=WHITE): k.turned([(.001, 0), (.055, 0), (.057, .006), (.018, .02), (.012, .05), (.016, h - .016), (r * .96, h - .008), (r, h - .002), (r, h + .004), (.001, h)], at, c, 32)
def board(k, x0, z0, x1, z1, y, c=WALNUT): k.wood(x0, y, z0, x1, y + .014, z1, c, X, .005)
def takeaway(k, at, n, c=RUST):
    for i in range(n): k.turned([(.028, 0), (.03, .001), (.04, .088), (.042, .09), (.041, .093), (.036, .09)] if i == n - 1 else [(.028, 0), (.03, .001), (.0315, .016), (.029, .018)], (at[0], at[1] + (n - 1 - i) * .016 * 0 + i * .016, at[2]), c if i % 2 else dim(c, .97), 20)
def beans(k, at, c, seed=0, yaw=0.):
    """a folded-top bag of coffee"""
    n = len(k.parts); k.box(-.05, 0, -.034, .05, .15, .034, c, .014, 3); k.box(-.046, .145, -.01, .046, .185, .012, dim(c, .92), .005, 2); k.box(-.03, .172, .008, .03, .182, .017, CHROME, .002); k.box(-.032, .045, .034, .032, .115, .0355, PAPER, 0); k.box(-.022, .085, .0352, .022, .1, .0364, c, 0); k.box(-.022, .06, .0352, .012, .066, .0364, INKY, 0)
    for o, _ in k.parts[n:]: k.place(o, at, yaw)
def bottle(k, at, h=.26, r=.034, c=hexc(0x8a4a20), cap=INKY, lab=PAPER, pump=False):
    k.turned([(.001, 0), (r * .95, 0), (r, .006), (r, h * .58), (r * .86, h * .66), (r * .36, h * .78), (r * .34, h * .9), (.001, h * .9)], at, c, 20); k.turned([(r * 1.015, h * .16), (r * 1.03, h * .165), (r * 1.03, h * .5), (r * 1.015, h * .505)], at, lab, 20)
    if pump: k.rod((at[0], at[1] + h * .9, at[2]), (at[0], at[1] + h * 1.06, at[2]), .005, CHROME, n=8); k.tube([(at[0], at[1] + h * 1.06, at[2] - .012), (at[0], at[1] + h * 1.065, at[2] + .02), (at[0], at[1] + h * 1.03, at[2] + .045)], .005, INKY, 8)
    else: k.turned([(.001, h * .88), (r * .42, h * .88), (r * .42, h), (.001, h)], at, cap, 14)

# ---- the café
def cafe():
    reset(); k = Fit(); W = 4; path = [(W - .06, 1.12), (W - .06, 1.66)] + rounded(.06, 1.06, W - .06, 1.86, (.2, .2, .02, .02), 8)[:16] + [(.06, 1.66), (.06, 1.12)]
    k.outline(rounded(.09, 1.08, W - .09, 1.82, (.18, .18, .02, .02), 8), .12, 1.05, dim(SAGE, .62), .003); k.outline(rounded(.14, 1.1, W - .14, 1.78, (.16, .16, .02, .02), 8), 0, .12, INKY, .003); tambour(k, [(x, z) if 0 else (x + (.02 if x < 1 else -.02 if x > 3 else 0), z - .02) for x, z in path], .13, 1.035, SAGE, .0445, .021, wood=False)
    k.outline(rounded(0, .98, W, 1.95, (.24, .24, .03, .03), 10), 1.06, 1.12, OAK, .014, 3, X); k.outline(rounded(.03, 1.0, W - .03, 1.91, (.22, .22, .03, .03), 10), 1.045, 1.062, INKY, .002); k.tube([(.2, .2, 1.95), (.45, .2, 1.965), (3.55, .2, 1.965), (3.8, .2, 1.95)], .016, hexc(0xb88a4a), 10)
    for x in (.5, 1.5, 2.5, 3.5): k.tube([(x, .2, 1.96), (x, .2, 1.86)], .01, hexc(0xb88a4a), 8)
    # glass cake case: a timber base and lid with the glass drawn by the game, two shelves inside
    x0, x1, z0, z1 = 2.72, 3.86, 1.34, 1.84; k.wood(x0, 1.12, z0, x1, 1.155, z1, WALNUT, X, .006); k.wood(x0, 1.52, z0, x1, 1.548, z1 - .06, WALNUT, X, .006); k.box(x0 + .02, 1.33, z0 + .03, x1 - .02, 1.338, z1 - .1, hexc(0xc7dad8), .001)
    for x in (x0 + .012, x1 - .012): k.box(x - .009, 1.15, z0 + .004, x + .009, 1.525, z0 + .022, hexc(0xb88a4a), .002); k.box(x - .009, 1.15, z1 - .03, x + .009, 1.525, z1 - .012, hexc(0xb88a4a), .002)
    k.box(x0 + .03, 1.516, z1 - .1, x1 - .03, 1.522, z1 - .085, hexc(0xfff3d2), 0)
    for i in range(4): croissant(k, (2.83 + i * .125, 1.158, 1.65 + .012 * (i % 2)), .1 * (i % 3) - .1)
    for i in range(3): croissant(k, (2.88 + i * .13, 1.158, 1.5), .15 - .12 * i)
    for i in range(6): muffin(k, (3.36 + (i % 3) * .1, 1.156, 1.5 + (i // 3) * .115), *((hexc(0x8a5630), hexc(0x3b2116)) if i % 2 else (hexc(0xd9a658), hexc(0x4a5fae))), seed=i)
    board(k, 2.8, 1.45, 3.08, 1.68, 1.34, CORK); loafcake(k, (2.94, 1.354, 1.57), .1)
    for i in range(8): cookie(k, (3.2 + (i % 4) * .068, 1.34 + (.017 if i > 3 else 0) , 1.6 - (i // 4) * .015), i * 1.1)
    k.wood(3.52, 1.34, 1.46, 3.76, 1.35, 1.7, WALNUT, X, .003)
    for i in range(6): k.box(3.535 + (i % 3) * .073, 1.35, 1.48 + (i // 3) * .105, 3.6 + (i % 3) * .073, 1.383, 1.57 + (i // 3) * .105, hexc(0x4a2817), .005, 2); k.box(3.545 + (i % 3) * .073, 1.383, 1.49 + (i // 3) * .105, 3.59 + (i % 3) * .073, 1.386, 1.56 + (i // 3) * .105, hexc(0x6d3f24), 0)
    for i in range(4): label(k, 2.93 + i * .24, 1.162, z1 - .055, .1, .045, PAPER, 1)
    # cake on a stand, takeaway cups, milk jug, a little till and the tip jar
    stand(k, (.38, 1.12, 1.6), .14, .11); cake(k, (.38, 1.23, 1.6)); [takeaway(k, (2.5 + (i % 2) * .09, 1.12, 1.3 + (i // 2) * .1), 4 + (i * 2) % 3, (RUST, TEAL, CREAM)[i % 3]) for i in range(3)]
    k.turned([(.001, 0), (.038, 0), (.042, .01), (.04, .05), (.032, .085), (.035, .098), (.032, .098), (.028, .085), (.036, .05), (.036, .012), (.001, .01)], (1.36, 1.12, 1.62), CHROME, 24); k.tube([(1.325, 1.205, 1.62), (1.295, 1.2, 1.62), (1.292, 1.16, 1.62), (1.322, 1.145, 1.62)], .005, CHROME, 8)
    tablet(k, (.74, 1.12, 1.38), .55, math.pi, hexc(0x2f5f64)); terminal(k, (.76, 1.12, 1.72), .6)
    k.turned([(.001, 0), (.034, 0), (.036, .004), (.036, .075), (.03, .085), (.031, .095), (.028, .095), (.027, .083), (.033, .07), (.033, .006), (.001, .006)], (2.62, 1.12, 1.78), hexc(0xb9d4d2), 22)
    for i in range(7): k.rod((2.62 + .014 * math.cos(i * 2), 1.127 + i * .003, 1.78 + .014 * math.sin(i * 2)), (2.62 + .014 * math.cos(i * 2), 1.13 + i * .003, 1.78 + .014 * math.sin(i * 2)), .011, hexc(0xd9b35a) if i % 3 else CHROME, n=10)
    label(k, 2.62, 1.15, 1.817, .05, .03, PAPER, 1)
    # the back bar: cupboards, a sink, and two shelves of bags, bottles, cups and plants
    k.box(.07, .08, .07, W - .07, .88, .42, dim(SAGE, .95), .004); k.box(.1, 0, .1, W - .1, .08, .38, INKY, 0); k.wood(.03, .88, .02, W - .03, .925, .47, OAK, X, .008)
    for i in range(7):
        x = .1 + i * .546; k.box(x, .11, .42, x + .524, .85, .436, SAGE, .004); k.box(x + .05, .16, .434, x + .474, .8, .4385, dim(SAGE, .9), .004); k.rod((x + (.47 if i % 2 else .05), .7, .456), (x + (.47 if i % 2 else .05), .8, .456), .006, hexc(0xb88a4a), n=8)
    k.outline(rounded(2.5, .12, 2.98, .4, .04), .926, .93, STEEL, .001); k.tube([(2.74, .925, .1), (2.74, 1.14, .1), (2.74, 1.19, .13), (2.74, 1.19, .2), (2.74, 1.15, .235)], .012, hexc(0xb88a4a), 12)
    for x in (.18, 1.4, 2.62, 3.8): k.box(x, .92, .03, x + .035, 1.98, .065, INKY, .003)
    for y, d in ((1.36, .27), (1.72, .24)):
        k.wood(.08, y, .03, W - .08, y + .03, .03 + d, OAK, X, .005)
        for x in (.18, 1.4, 2.62, 3.8): k.box(x + .008, y - .1, .06, x + .026, y, .075, INKY, 0); k.box(x + .008, y - .018, .06, x + .026, y, .03 + d - .02, INKY, 0)
    for i in range(6): beans(k, (.36 + i * .125, 1.39, .16 + .01 * (i % 2)), (RUST, TEAL, INKY, MUSTARD, RUST, CREAM)[i], yaw=.12 * math.sin(i * 2.2))
    for i in range(5): bottle(k, (1.6 + i * .1, 1.39, .15), .27, .034, (hexc(0x8a4a20), hexc(0xc98d3a), hexc(0x5d2b20), hexc(0x7b8d3c), hexc(0xa35a7a))[i], pump=True)
    potplant(k, (2.32, 1.39, .15), .22, .06, WHITE, 3, 14); [k.turned([(.002, .0), (.03, .0), (.034, .004), (.038, .05), (.04, .078), (.038, .08), (.036, .076), (.032, .02), (.002, .014)], (2.78 + (i % 8) * .1, 1.39 + (.075 if i > 7 else 0), .16), (WHITE, RUST, WHITE, TEAL, WHITE)[i % 5], 18) for i in range(14)]
    for i in range(3): k.turned([(.001, 0), (.05, 0), (.053, .005), (.053, .14), (.045, .155), (.001, .155)], (.42 + i * .14, 1.75, .15), (hexc(0xc9b48c), hexc(0x7a4d2d), hexc(0xe0c9a0))[i], 22); k.turned([(.001, .15), (.055, .15), (.055, .172), (.012, .178), (.001, .178)], (.42 + i * .14, 1.75, .15), CORK, 22)
    potplant(k, (1.1, 1.75, .14), .3, .07, TEAL, 8, 18); potplant(k, (3.45, 1.75, .14), .26, .065, RUST, 11, 16)
    for i in range(8): k.box(1.62 + i * .034 + .002 * (i % 3), 1.75, .07, 1.648 + i * .034, 1.75 + .19 + .02 * (i % 3), .21, (RUST, CREAM, TEAL, MUSTARD)[i % 4], .002, 1)
    for i in range(5): k.turned([(.001, 0), (.075, 0), (.105, .008), (.108, .011), (.075, .006), (.001, .005)], (2.2, 1.75 + i * .011, .15), WHITE if i % 2 else CREAM, 24)
    k.finish('cafe', .16)

# ---- pizza
def pizza_parts(k, at, r=.15, seed=0, top='pepperoni'):
    q = rnd(seed); ph = q.random(4) * 6; ang = lambda p: np.arctan2(p[:, 2], p[:, 0]); CR, CH = hexc(0xd39a55), hexc(0xf0c765)
    ring = [limb((math.cos(a) * r, .012, math.sin(a) * r), (math.cos(a + .33) * r, .012, math.sin(a + .33) * r), .0155 * (1 + .18 * math.sin(a * 3 + ph[0])), .0155 * (1 + .18 * math.sin((a + .33) * 3 + ph[0])), CR) for a in np.arange(0, 6.28, .3307)]
    base = [Blob((0, .008, 0), (r * 1.0, .0085, r * 1.0), CH)] + [Blob((math.cos(a) * r * .5 * u, .0135, math.sin(a) * r * .5 * u), (.03, .005, .026), dim(CH, 1.08)) for a, u in ((0, 1), (1.3, 1.4), (2.4, .9), (3.6, 1.35), (4.7, 1.1), (5.6, 1.5))]
    lo = k.sculpture(ring + base, .0062, .006, 950, ripple=lambda p: -.0035 * np.maximum(0, np.sin(ang(p) * 11 + ph[1]) * np.sin(ang(p) * 5 + ph[2])) * (np.hypot(p[:, 0], p[:, 2]) > r * .86) + .0009 * np.sin(p[:, 0] * 160) * np.sin(p[:, 2] * 170), at=at)
    v = verts(lo) - np.array(at); c = k.parts[-1][1](None).copy(); d = np.hypot(v[:, 0], v[:, 2]); a = ang(v); sauce = np.clip(1 - np.abs(d - r * .84) / .011, 0, 1)[:, None]; c = c * (1 - sauce * .8) + np.array(hexc(0xb63d1f)) * sauce * .8; char = ((d > r * .9) * np.clip(np.sin(a * 11 + ph[1]) * np.sin(a * 5 + ph[2]) * 1.8 - .5, 0, 1))[:, None]; c = c * (1 - char * .72) + np.array(hexc(0x5a3119)) * char * .72; brown = np.clip(np.sin(v[:, 0] * 90 + ph[3]) * np.sin(v[:, 2] * 80) - .45, 0, 1)[:, None] * (d < r * .8)[:, None]; c = c * (1 - brown * .6) + np.array(hexc(0xc87a33)) * brown * .6; k.parts[-1] = (lo, lambda p, c=c: c)
    for i in range(8 if top == 'pepperoni' else 5):
        a, u = i * 2.4 + ph[0], r * .235 * math.sqrt(i + .4); x, z = at[0] + math.cos(a) * u, at[2] + math.sin(a) * u; y = at[1] + .0165
        if top == 'pepperoni': k.turned([(.001, .0), (.014, .0005), (.0175, .0045), (.0185, .0052), (.0165, .0015)], (x, y, z), hexc(0xa8301f), 14)
        else: k.turned([(.001, .004), (.014, .004), (.019, .001), (.02, -.002)], (x, y, z), hexc(0xf7f0de), 12)
    for i in range(5): a, u = i * 1.9 + 1 + ph[1], r * (.2 + .1 * i); b = np.array([at[0] + math.cos(a) * u, at[1] + .021, at[2] + math.sin(a) * u]); w = np.array([math.cos(a * 3), 0, math.sin(a * 3)]); g = (LEAF, dim(LEAF, .8))[i % 2]; G.ribbon(k, [b - w * .017, b - w * .006 + (0, .003, 0), b + w * .006 + (0, .003, 0), b + w * .018 + (0, -.001, 0)], (-w[2], 0, w[0]), [.002, .0085, .008, .001], .001, [(-1, .4, g), (0, -.4, dim(g, 1.2)), (1, .4, g), (0, -1, g)])
def pizzas():
    for i, t in enumerate(('pepperoni', 'mozzarella')): reset(); k = Fit(); pizza_parts(k, (0, 0, 0), .15, i + 3, t); k.finish('pizza_' + t, .05, .5)
def oven():
    reset(); k = Fit(); W = 4; q = rnd(4); STONES = [hexc(h) for h in (0xb9aa93, 0xa5957e, 0xc6b9a4, 0x9b8f7f, 0xb4a184)]; CLAY, BR = hexc(0xd9916b), [hexc(h) for h in (0xb4583a, 0xc26a45, 0xa34d33, 0xcb7a52)]
    # the plinth is built of dressed stone, with a log store under the mouth
    k.box(.1, .0, .08, 1.3, .9, 1.24, hexc(0x857a6c), 0); y = .02
    for r, h in enumerate((.2, .17, .19, .16, .15)):
        for side in range(4):
            t, L = 0, (1.22 if side % 2 == 0 else 1.18)
            while t < L - .02:
                w = min(.16 + .16 * q.random(), L - t); w = L - t if L - t - w < .09 else w; c = STONES[int(q.integers(5))]; e = .012 + .012 * q.random(); a, b = t + .004, t + w - .004; t += w
                bx = {0: (.09 + a, 1.2, .09 + b, 1.24 + e), 1: (1.27, .07 + a, 1.3 + e, .07 + b), 2: (.09 + a, .08 - e, .09 + b, .12), 3: (.1 - e, .07 + a, .14, .07 + b)}[side]
                if side == 1 and y + h < .72 and bx[1] < .97 and bx[3] > .35: continue
                k.box(bx[0], y + .003, bx[1], bx[2], y + h - .004, bx[3], c, .011, 2)
        y += h
    k.box(1.0, .06, .37, 1.301, .66, .95, hexc(0x241d18), 0); k.box(1.28, .66, .33, 1.33, .74, .99, STONES[2], .01)
    for i in range(14):
        rr = .052 + .012 * q.random(); j = i % 5; row = i // 5; z, yy = .435 + j * .108 + (row % 2) * .05, .115 + row * .1
        if z > .93: continue
        L = 1.27 + .04 * q.random(); k.rod((.95, yy, z), (L, yy, z), rr, (hexc(0x7b5a3d), hexc(0x8c6a49), hexc(0x6b4c35))[i % 3], n=12, ease=.004); k.rod((L - .001, yy, z), (L + .002, yy, z), rr * .82, hexc(0xdcb382), n=12); k.rod((L + .001, yy, z), (L + .003, yy, z), rr * .35, hexc(0xc4935c), n=10)
    k.box(.03, .9, .02, 1.48, .985, 1.32, hexc(0xd8cdbb), .014, 3)
    # the dome: hand-smoothed clay, a barrel-vaulted porch and a hollow with the fire in it
    porch = [limb((.95, 1.02 + .0, .66), (1.2, 1.02, .66), .335, .335, CLAY)]; dome = [Blob((.66, .97, .66), (.585, .56, .585), CLAY)]
    dent = lambda p: .004 * np.array([noise.noise(Vector((a * 9, b * 9, c * 9))) for a, b, c in p]) + .002 * np.array([noise.noise(Vector((a * 26, b * 26, c * 26))) for a, b, c in p])
    floor_ = Slab((.7, .77, .66), (1.2, .215, 1.0), CLAY, .01); hollow = [Blob((.66, .985, .66), (.47, .42, .47), INKY), limb((.8, .985, .66), (1.6, .985, .66), .235, .235, INKY)]
    lo = k.sculpture(dome + porch, .017, .05, 3400, cut=[floor_, Slab((1.62, 1.2, .66), (.4, .6, .8), INKY, .01)] + hollow, ripple=dent); v = verts(lo); inside = np.minimum(np.hypot(np.hypot((v[:, 0] - .66) / .47, (v[:, 1] - .985) / .42), (v[:, 2] - .66) / .47) - 1, np.hypot((v[:, 1] - .985) / .235, (v[:, 2] - .66) / .235) - 1 + 5 * (v[:, 0] < .8)); soot = np.clip(1 - inside / .05, 0, 1)[:, None]; c = np.array(CLAY) * (.93 + .1 * np.sin(v[:, :1] * 7 + v[:, 1:2] * 5)); c = c * (1 - soot) + np.array((.1, .07, .055)) * soot; k.parts[-1] = (lo, lambda p, c=c: c)
    # brick voussoirs round the mouth, with a keystone
    n = 13
    for i in range(n):
        a0, a1 = math.pi * i / n + .012, math.pi * (i + 1) / n - .012; r0, r1 = .238, (.352 if i != n // 2 else .385); x0, x1 = 1.12, (1.245 if i != n // 2 else 1.262); pts = [(math.cos(a) * r, math.sin(a) * r) for r, a in ((r0, a0), (r0, a1), (r1, a1), (r1, a0))]
        o = facing_out(link('brick', [P(x, .99 + b, .66 + a) for x in (x0, x1) for a, b in pts], [(0, 1, 2, 3), (7, 6, 5, 4)] + [((j + 1) % 4, j, 4 + j, 4 + (j + 1) % 4) for j in range(4)])); k.add(o, BR[(i * 5) % 4] if i != n // 2 else hexc(0xe4d5bd), .007, 2)
    for i in range(6): k.box(1.0 + .0, .985, .3 + i * .121, 1.46, 1.0, .416 + i * .121, dim(BR[i % 4], 1.05), .003, 1)
    # a band of small glazed tiles round the foot of the dome
    for j in range(2):
        for i in range(52):
            a = i / 52 * 2 * math.pi
            if math.cos(a) > .56: continue
            r = .583 - j * .012; yy = 1.0 + j * .05; o = k.box(-.031, 0, -.006, .031, .044, .012, ((TEAL, MUSTARD, CREAM, TEAL, RUST) if j else (CREAM, TEAL, RUST, CREAM, TEAL))[i % 5], .004, 1); k.place(o, (.66 + math.cos(a) * r, yy, .66 + math.sin(a) * r), math.pi / 2 - a)
    # embers, burning logs, and a pizza on the way in
    k.outline([(.66 + math.cos(a) * .5, .66 + math.sin(a) * .5) for a in np.linspace(0, 2 * math.pi, 29)[:-1]], .985, .9895, hexc(0x2a1f19), 0)
    for i in range(3): k.rod((.45 + i * .02, 1.01 + .03 * i, .42 + i * .07), (.8 - i * .05, 1.03 + .03 * i, .5 + i * .03), .035, hexc(0x3a2820), n=10, ease=.006)
    for i in range(22): a = i * 2.4; u = .03 * math.sqrt(i); k.sculpture([Blob((0, .01, 0), (.02, .013, .017), (hexc(0xf2822a), hexc(0xf7b04a), hexc(0x8e2c16))[i % 3])], .008, .004, 40, at=(.62 + math.cos(a) * u, .985, .47 + math.sin(a) * u * .7)) if i < 14 else None
    pizza_parts(k, (.93, .995, .74), .13, 9)
    # the flue
    k.turned([(.19, 0), (.2, .02), (.17, .06), (.105, .1), (.1, .14)], (1.0, 1.31, .66), CLAY, 28); k.turned([(.082, .1), (.082, 1.52), (.0, 1.52)], (1.0, 1.31, .66), STEEL, 24)
    for yy in (.34, .95): k.turned([(.084, 0), (.094, .008), (.094, .03), (.084, .038)], (1.0, 1.31 + yy, .66), CHROME, 24)
    k.turned([(.082, 0), (.082, .04)], (1.0, 2.83, .66), STEEL, 24); k.turned([(.15, .09), (.153, .098), (.03, .165), (.001, .168)], (1.0, 2.83, .66), STEEL, 28); [k.rod((1.0 + math.cos(a) * .078, 2.86, .66 + math.sin(a) * .078), (1.0 + math.cos(a) * .11, 2.935, .66 + math.sin(a) * .11), .005, STEEL, n=6) for a in (0, 2.09, 4.19)]
    # counter: hand-made tiles, no two quite level, under a thick oak top
    k.box(.05, .0, 1.37, W - .05, 1.0, 1.905, hexc(0x9c8f7c), 0); k.box(.05, 0, 1.9, W - .05, .09, 1.922, INKY, .003); GL = (hexc(0xf1e9d8), hexc(0xeadfca), hexc(0xf5efe2), hexc(0xe6d9c0))
    for r in range(8):
        for i in range(39 + r % 2):
            x = .055 + i * .1 - (r % 2) * .05; a, b = max(.055, x + .002), min(W - .055, x + .098)
            if b - a < .02: continue
            c = GL[int(q.integers(4))]; u = (i * 7 + r * 13) % 23; c = hexc(0x2f7273) if u in (3, 14) else hexc(0xc9562f) if u == 8 else hexc(0xdfa53c) if u == 19 else c; k.box(a, .097 + r * .1125, 1.9, b, .204 + r * .1125, 1.922 + .004 * q.random(), dim(c, .94 + .1 * q.random()), .004, 1)
    k.outline(rounded(0, 1.3, W, 2.0, (.05, .05, .02, .02)), 1.0, 1.06, OAK, .013, 3, X)
    # pizzas under the glass, on boards; dough balls, toppings, oil, pepper mill, cutter and boxes
    for x in (2.08, W - .1): k.box(x, 1.06, 1.56, x + .014, 1.4, 1.574, hexc(0xb88a4a), .002); k.box(x, 1.06, 1.93, x + .014, 1.3, 1.944, hexc(0xb88a4a), .002)
    for i, x in enumerate((2.42, 2.94, 3.46)): k.rod((x, 1.06, 1.75), (x, 1.076, 1.75), .195, WALNUT, n=36, ease=.004); k.wood(x - .02, 1.06, 1.88, x + .02, 1.075, 2.02 - .03, WALNUT, Z, .006); pizza_parts(k, (x, 1.076, 1.75), .155, i, 'pepperoni' if i != 1 else 'mozzarella'); label(k, x + .2, 1.06, 1.91, .07, .05, PAPER, 1)
    k.box(1.02, 1.06, 1.42, 1.62, 1.09, 1.72, hexc(0x8a9299), .006)
    for i in range(8): k.sculpture([Blob((0, .026, 0), (.052, .034, .052), hexc(0xf0e2c4))], .0055, .004, 300, at=(1.11 + (i % 4) * .14, 1.082, 1.5 + (i // 4) * .14))
    bottle(k, (1.78, 1.06, 1.52), .3, .03, hexc(0x8a8b2e), CORK); k.turned([(.001, 0), (.028, 0), (.03, .01), (.02, .06), (.024, .11), (.016, .125), (.02, .145), (.012, .165), (.001, .17)], (1.9, 1.06, 1.6), WALNUT, 20); k.turned([(.001, 0), (.05, 0), (.052, .006), (.04, .09), (.036, .09), (.044, .01), (.001, .01)], (1.8, 1.06, 1.78), CREAM, 24)
    for i in range(7): k.box(.12 + .006 * (i % 3), 1.06 + i * .037, 1.46 + .005 * (i % 2), .5 + .006 * (i % 3), 1.095 + i * .037, 1.84 + .005 * (i % 2), hexc(0xc9a273) if i % 2 else hexc(0xd3ae80), .003, 1)
    k.box(.2, 1.319, 1.54, .42, 1.3205, 1.76, RUST, 0); k.box(.25, 1.3205, 1.62, .37, 1.3215, 1.68, PAPER, 0); terminal(k, (.72, 1.06, 1.78), .6)
    # the back bench with its tubs, flour, a mixer bowl and the menu
    k.box(2.62, .06, .07, W - .06, .86, .62, hexc(0x8c6a49), .004); k.box(2.66, 0, .1, W - .1, .06, .58, INKY, 0); k.outline(rounded(2.57, .03, W - .02, .69, .02), .86, .915, hexc(0xe9e2d4), .01, 3)
    for i in range(3): k.wood(2.65 + i * .43, .1, .62, 3.06 + i * .43, .82, .638, OAK, Y, .005); k.rod((2.99 + i * .43, .5, .656), (2.99 + i * .43, .62, .656), .006, INKY, n=8)
    for i, c in enumerate((hexc(0xb8391f), hexc(0xf3ead2), hexc(0x4f8a45), hexc(0xa8301f), hexc(0x2e2a30))):
        x = 2.7 + i * .165; k.box(x, .915, .1, x + .15, .985, .33, CHROME, .008, 2); k.box(x + .008, .984, .108, x + .142, .9852, .322, dim(c, .6), 0); s = rnd(i); [k.sculpture([Blob((0, 0, 0), (.02, .01, .016), dim(c, .85 + .35 * s.random()))], .008, .003, 26, at=(x + .03 + (j % 4) * .03, .988 + .005 * s.random(), .135 + (j // 4) * .052), yaw=j) for j in range(16)]
    k.sculpture([Slab((3.72, 1.03, .3), (.09, .12, .065), hexc(0xefe5d0), .04), Blob((3.72, 1.16, .3), (.075, .03, .05), hexc(0xefe5d0))], .012, .02, 420, ripple=lambda p: .004 * np.sin(p[:, 1] * 60 + p[:, 0] * 20)); label(k, 3.72, .98, .364, .09, .08, PAPER, 2, RUST)
    for x in (1.8, W - .19): k.wood(x, 0, .35, x + .05, 2.44, .4, WALNUT, Y, .004)
    k.wood(1.74, 1.43, .35, W - .08, 2.44, .395, WALNUT, X, .006); k.box(1.8, 1.49, .392, W - .14, 2.38, .402, hexc(0x20282a), .002)
    for r in range(5):
        for x in (1.95, 2.95): k.box(x, 1.6 + r * .11, .402, x + .42 + ((r * 7) % 3) * .06, 1.622 + r * .11, .4035, CREAM, 0); k.box(x + .7, 1.6 + r * .11, .402, x + .78, 1.622 + r * .11, .4035, MUSTARD, 0)
    # a long peel leaning by the oven
    k.rod((1.5, .02, .8), (1.5, 1.5, .4), .014, OAK, n=12); k.grain.append((k.parts[-1][0], Y)); k.outline(rounded(-.15, -.17, .15, .17, (.07, .07, .14, .14), 7), 0, .012, OAK, .003, 2, Z); o = k.parts[-1][0]; v = verts(o); a = 1.275; v = np.stack([v[:, 0], v[:, 1] * math.cos(a) + v[:, 2] * -math.sin(a) * -1, -v[:, 1] * math.sin(a) + v[:, 2] * -math.cos(a)], 1) + (1.5, 1.62, .36); o.data.vertices.foreach_set('co', v[:, [0, 2, 1]].reshape(-1)); facing_out(o)
    k.finish('pizza_oven', .18)
def build(only=None):
    for n, f in dict(reception=reception, laptop=laptop, cafe=cafe, oven=oven, pizzas=pizzas).items():
        if only in (None, n): f()
    save('food', only)
