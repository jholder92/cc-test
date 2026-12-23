"""What they wear on stage, cut from the same patterns as everybody else's clothes (see people.py)."""
from stars import *
import kit
LNG = [(-.1, .036, .05), (.04, .054, .066), (.18, .065, .073), (.4, .068, .072), (.8, .064, .066), (1, .064, .067), (1.2, .063, .064), (1.6, .056, .057), (1.86, .053, .054)]
SHORT = [(-.1, .036, .05), (.04, .054, .066), (.18, .066, .075), (.34, .076, .081), (.62, .084, .087)]
joint = lambda k, s: armed(jt(k, s), s)
sleeves = lambda rings, k=0.: [l for s in S2 for l in limb2('arm', s, [(t, x + k, z + k) for t, x, z in rings], TOP)]
yoke = lambda k=0.: [limb((s * .085, 1.394, -.026), (s * .174, 1.366, -.03), .037 + k, .0385 + k, TOP) for s in S2]
elbows = lambda d: [(joint('fore', s), joint('fore', s) - joint('arm', s), .036, .09, d) for s in S2] + [(armed(jt('hand', s) * .75 + jt('fore', s) * .25, s), joint('fore', s) - joint('arm', s), .028, .075, d) for s in S2]
creased = lambda d: folds(*[((s * .15, 1.26, .07), (s * .55, .85, 0), .048, .09, d) for s in S2], *[((s * .14, 1.26, -.09), (s * .5, -.85, 0), .05, .08, d * .6) for s in S2], *[((s * .12, .97, z), (s * .32, 1, .1), .046, .11, d) for s in S2 for z in (.09, -.1)], *elbows(d))
def turned(rings):
    for r, s in zip(rings, S2): c, q = math.cos(OPEN * s), math.sin(OPEN * s); r.R = np.array([[c, -q, 0], [q, c, 0], [0, 0, 1.]]); r.size = np.full(3, r.rx + .02)
    return rings
wrists = lambda r, thick, ry, ribs: turned([Ring(armed(jt('fore', s) + (jt('hand', s) - jt('fore', s)) * .91, s), r, r + .002, thick, TRIM, 0, ry, ribs) for s in S2])
NECK = Blob((0, 1.475, .004), (.084, .06, .08), 0)
def shirt(grow=.003): return [trunk(grow, color=COLLAR), Loft((0, 1.4, -.008), (0, 1.462, -.004), [(0, .088, .084), (1, .078, .078)], COLLAR)]
def under(base, n, low=-9.): return ((base, lambda g: np.maximum(np.maximum(np.abs(g[:, 0]) - .1, .012 - g[:, 2]), low - g[:, 1]), [Loft((0, 1.42, -.004), (0, 1.56, .004), [(0, .062, .066), (.5, .074, .076), (1, .09, .092)])]), n)
buttons = lambda base, ys, r=.0058, x=0., lift=.001: [limb(q.at, q.at + np.array([0, .0008, .0035]), r, r * .78, PALE) for q in outline(base, .014, [(x, y) for y in (*ys, ys[-1] - .02)], .003, PALE, lift)[:len(ys)]]
def tint(name, paint):
    """colour the piece just made: paint(points, what each is made of) gives a colour for every point"""
    m = kit.MODELS.pop(name); raw = lambda k, t: np.frombuffer(base64.b64decode(m[k]), t); p = raw('p', '<u2').reshape(-1, 3) / 65535 * (np.array(m['hi']) - m['lo']) + m['lo']; cls = raw('c', 'u1').reshape(-1, 2)[:, 1]; m['t'] = base64.b64encode(np.round(np.clip(paint(p, cls), 0, 1) * 255).astype('u1').tobytes()).decode(); PARTS['outfit'] = m
def cloths(table, more=None):
    def paint(p, cls):
        c = np.array([hexc(table.get(int(k), table[TOP])) for k in cls]); c = c * (1 + .035 * np.sin(p[:, 0] * 61 + 3 * np.sin(p[:, 1] * 23)) * np.sin(p[:, 1] * 47))[:, None]; return more(p, cls, c) if more else c
    return paint

def jumper():
    base = [trunk(.007)] + yoke() + sleeves(LNG, .003); v = lambda y: np.interp(y, [1.262, 1.42, 1.45], [0, .064, .072]); inner = shirt(); both = base + inner
    vee = [c for s in S2 for c in outline(base, .016, [(s * (v(y) + .006), y) for y in np.linspace(1.258, 1.415, 8)], .0074, TRIM, .0005)] + [limb((s * .076, 1.415, .055), (s * .08, 1.44, -.02), .0074, .008, TRIM) for s in S2] + [limb((.08, 1.44, -.02), (.045, 1.452, -.078), .008, .008, TRIM), limb((.045, 1.452, -.078), (-.045, 1.452, -.078), .008, .008, TRIM), limb((-.045, 1.452, -.078), (-.08, 1.44, -.02), .008, .008, TRIM)]
    tips = [laid(both, .014, [(s * .008, 1.434), (s * .062, 1.448), (s * .088, 1.382), (s * .046, 1.342)], .0055, TOE, (15, 15), .008) for s in S2]
    wear('outfit', base, 3400, [NECK, Where(lambda g: np.minimum(v(g[:, 1]) - np.abs(g[:, 0]), np.minimum(g[:, 2], g[:, 1] - 1.262)))], blend=.013, creases=lambda g: creased(.0052)(g) + .0009 * np.sin(np.arctan2(g[:, 0], g[:, 2] + .01) * 90) * (np.abs(g[:, 0]) < .2), edges=[Ring((0, .889, -.001), .198, .15, .0125, TRIM, 0, .028, 44)] + wrists(.041, .0105, .027, 14) + vee + tips + buttons(inner, (1.29, 1.335, 1.38)), shells=[under(inner, 1500, 1.2)], reach=.09)
    def dots(p, cls, c):
        u, w = p[:, 0] / .0165, p[:, 1] / .0143; r = np.round(w); d = np.hypot((u - np.round(u - .5 * (r % 2)) - .5 * (r % 2)) * .0165, (w - r) * .0143); on = ((cls == TOE) | (cls == COLLAR)); return np.where((on & (d < .0034))[:, None], hexc(0xfff4ee), c)
    tint('outfit', cloths({TOP: 0xe9a88c, TRIM: 0xe09b7e, TOE: 0xee8fa6, COLLAR: 0xee8fa6, PALE: 0xfaf3ec}, dots))

def track():
    base = [trunk(.018)] + yoke(.006) + sleeves(LNG, .008); stand = [Loft((0, 1.385, -.012), (0, 1.492, -.004), [(0, .128, .118), (.35, .107, .104), (.8, .1, .1), (1, .098, .098)], TOP)]; J4 = base + stand; gap = lambda y: np.interp(y, [1.3, 1.36, 1.5], [0, .012, .044]); well = Loft((0, 1.4, -.004), (0, 1.56, .004), [(0, .07, .072), (.5, .086, .088), (1, .09, .092)]); inner = shirt()
    zipper = outline(J4, .014, [(0, y) for y in np.linspace(.92, 1.3, 9)], .0044, PALE, -.0008) + [c for s in S2 for c in outline(J4, .014, [(s * (gap(y) + .003), y) for y in np.linspace(1.3, 1.462, 6)], .0038, PALE, -.0004)] + [limb(q.at + np.array([0, .012, .003]), q.at + np.array([.001, -.014, .0035]), .0036, .0048, PALE) for q in outline(J4, .014, [(0, 1.29), (0, 1.27)], .004, PALE, .001)]
    pockets = [laid(J4, .012, [(s * .058, 1.262), (s * .148, 1.275), (s * .148, 1.255), (s * .058, 1.242)], .0048, LACE, (8, 3), .001) for s in S2] + [laid(J4, .012, [(s * .1, 1.03), (s * .118, 1.035), (s * .172, .945), (s * .154, .94)], .0052, LACE, (4, 8), .001) for s in S2]; tabs = [limb((s * .094, 1.422, .008), (s * .168, 1.4, -.018), .0145, .0125, LACE) for s in S2]
    pin = [Blob((.112, 1.318, .131), (.009, .009, .004), TOE)]; seam = lambda g: -.0022 * np.exp(-((np.abs(g[:, 0]) - .17 - (1.36 - g[:, 1]) * .12) / .0036) ** 2) * (g[:, 1] > 1.2)
    wear('outfit', J4 + tabs, 4400, [well, Where(lambda g: np.minimum(gap(g[:, 1]) - np.abs(g[:, 0]), np.minimum(g[:, 2], g[:, 1] - 1.3)))], blend=.011, creases=lambda g: creased(.0058)(g) + seam(g), edges=[Ring((0, .889, -.001), .2, .152, .0135, TRIM, 0, .03, 46)] + wrists(.043, .0115, .028, 14) + zipper + pockets, shells=[under(inner, 700, 1.24)], reach=.09)
    tint('outfit', cloths({TOP: 0x1c1d22, TRIM: 0x141519, LACE: 0x25272d, PALE: 0xa9acb2, COLLAR: 0x101114, TOE: 0xd9b24a}))

def jacket(body, trim, cuff, tee, metal, collar, stitch=None, pattern=None, soft=.0052):
    """an open jacket with two chest pockets and a turned-down collar: denim, or brown suede"""
    gap = lambda y: np.interp(y, [.88, .95, 1.1, 1.25, 1.36, 1.46], [.022, .03, .04, .052, .066, .078]); base = [trunk(.017, low=-.075)] + yoke(.008) + sleeves(LNG, .008); front = [trunk(.017)]; inner = shirt()
    rim = [limb((s * .1, 1.425, .03), (s * .066, 1.446, -.084), .019, .02, LACE) for s in S2] + [limb((.066, 1.446, -.084), (-.066, 1.446, -.084), .02, .02, LACE)]
    fold = [laid(base, .01, [(s * .068, 1.428), (s * .122, 1.408), (s * .148, 1.345), (s * .072, 1.33)], .0085, LACE, (8, 8), .003) for s in S2]
    chest = [q for s in S2 for q in (laid(base, .01, [(s * .082, 1.268), (s * .156, 1.268), (s * .15, 1.165), (s * .118, 1.15)], .0046, TOP, (7, 7)), laid(base, .01, [(s * .078, 1.284), (s * .16, 1.284), (s * .158, 1.25), (s * .118, 1.236)], .0056, TRIM, (8, 4), .004))]; band = [laid(base, .01, [(s * (gap(.93) + .002), .93), (s * (gap(.93) + .026), .93), (s * (gap(1.34) + .026), 1.34), (s * (gap(1.34) + .002), 1.34)], .0044, TRIM, (3, 14), .0005) for s in S2]
    studs = [b for s in S2 for b in buttons(base, (1.3, 1.21, 1.12, 1.03, .95), .0062, s * .055, .003)] + [b for s in S2 for b in buttons(base, (1.25,), .0054, s * .118, .008)]
    panels = lambda g: -.0024 * (np.exp(-((np.abs(g[:, 0]) - .172 - (1.36 - g[:, 1]) * .12) / .0036) ** 2) * (g[:, 1] > 1.2) + np.exp(-((g[:, 1] - 1.292) / .0036) ** 2) * (np.abs(g[:, 0]) < .19) + np.exp(-((np.abs(g[:, 0]) - .1) / .0034) ** 2) * (g[:, 1] < 1.24) * (np.abs(g[:, 0]) < .2))
    wear('outfit', base + rim, 4200, [NECK, Where(lambda g: np.minimum(gap(g[:, 1]) - np.abs(g[:, 0]), g[:, 2]))], blend=.01, creases=lambda g: creased(soft)(g) + panels(g), edges=[Ring((0, .892, -.001), .2, .152, .0085, TRIM, 0, .025)] + wrists(.045, .0075, .025, 0) + ([laid(inner, .014, [(-.088, .9), (.088, .9), (.08, 1.42), (-.08, 1.42)], .003, COLLAR, (30, 90))] if pattern else []) + fold + chest + band + studs + buttons(inner, (1.03, 1.12, 1.21, 1.3)), shells=[under(inner, 900)], reach=.09)
    def more(p, cls, c):
        if stitch is not None:
            worn = (cls == TOP) & (np.abs(p[:, 0]) < .3); k = .22 * (.5 + .5 * np.sin(p[:, 0] * 37 + 1) * np.sin(p[:, 1] * 29)) * worn; c = mixc(c, hexc(stitch), k)
        return pattern(p, cls, c) if pattern else c
    tint('outfit', cloths({TOP: body, TRIM: trim, LACE: collar, PALE: metal, COLLAR: tee, TOE: tee}, more))
def flowers(p, cls, c):
    """little five-petalled flowers scattered over the shirt"""
    u, w = p[:, 0] / .034, p[:, 1] / .03; r = np.round(w); x = (u - .5 * (r % 2)); x = (x - np.round(x)) * .034; y = (w - r) * .03; d = np.hypot(x, y); a = np.arctan2(y, x) + r; on = cls == COLLAR
    return np.where((on & (d < .0032))[:, None], hexc(0xe8b23a), np.where((on & (d < .0078 + .0026 * np.cos(a * 5)))[:, None], hexc(0xf5e8d8), c))

def button_up():
    base = [trunk(.007)] + yoke() + sleeves(SHORT, .003); stand = [Loft((0, 1.4, -.008), (0, 1.458, -.004), [(0, .092, .088), (1, .081, .081)], TOP)]; A = base + stand; v = lambda y: np.interp(y, [1.372, 1.46], [0, .034])
    fold = [laid(A, .012, [(s * .018, 1.436), (s * .072, 1.45), (s * .108, 1.388), (s * .056, 1.358)], .0068, LACE, (8, 8), .006) for s in S2]; back = [limb((s * .076, 1.452, .02), (s * .06, 1.462, -.066), .013, .013, LACE) for s in S2] + [limb((.06, 1.462, -.066), (-.06, 1.462, -.066), .013, .013, LACE)]
    placket = [laid(A, .012, [(-.014, .9), (.014, .9), (.014, 1.37), (-.014, 1.37)], .0032, LACE, (3, 18), .0004)]; pocket = [laid(A, .012, [(.06, 1.285), (.132, 1.29), (.128, 1.2), (.066, 1.196)], .0036, LACE, (6, 6), .0004)]
    cuff = turned([Ring(armed(jt('arm', s) + (jt('fore', s) - jt('arm', s)) * .6, s), .073, .074, .0072, TRIM, 0, .02, 0) for s in S2])
    wear('outfit', A + back, 3600, [Blob((0, 1.49, .006), (.07, .075, .072), 0), Where(lambda g: np.minimum(v(g[:, 1]) - np.abs(g[:, 0]), np.minimum(g[:, 2], g[:, 1] - 1.372)))], blend=.011, creases=creased(.0048), edges=[Ring((0, .882, -.001), .199, .151, .006, TRIM, 0, .014)] + cuff + fold + placket + pocket + buttons(A, (1.35, 1.28, 1.2, 1.12, 1.04, .96), .0055, 0., .004), reach=.09)
    tint('outfit', cloths({TOP: 0x33364a, TRIM: 0x2b2e40, LACE: 0x393c52, PALE: 0xd6d2c8}))

def big_suit():
    lng = [(-.1, .05, .06), (.04, .068, .08), (.18, .076, .085), (.5, .08, .083), (1, .079, .08), (1.5, .074, .075), (1.84, .071, .072)]
    box = [Loft((0, .8, 0), (0, 1.36, -.012), [(0, .222, .165), (.3, .222, .164), (.62, .224, .163), (.86, .225, .152), (1, .206, .122)], TOP)]; pads = [limb((s * .06, 1.392, -.024), (s * .196, 1.383, -.03), .042, .046, TOP) for s in S2]; A = box + pads + sleeves(lng); v = lambda y: np.interp(y, [1.16, 1.24, 1.42], [0, .024, .066]); W = shirt(.004)
    lap = [laid(A, .01, [(s * .074, 1.384), (s * .102, 1.378), (s * .132, 1.318), (s * .008, 1.165)], .0075, LACE, (9, 14), .002) for s in S2] + [laid(A, .01, [(s * .077, 1.39), (s * .105, 1.385), (s * .124, 1.362), (s * .088, 1.35)], .0075, LACE, (8, 6), .0045) for s in S2]
    flaps = [laid(A, .01, [(s * .075, .985), (s * .178, .985), (s * .178, .935), (s * .075, .935)], .006, LACE, (8, 4), .001) for s in S2] + [laid(A, .01, [(.082, 1.262), (.156, 1.27), (.156, 1.244), (.082, 1.236)], .005, LACE, (7, 3), .001)]
    front = lambda g: .0035 * np.exp(-((g[:, 0] + .012 + (1.0 - np.minimum(g[:, 1], 1.0)) * -.05) / .004) ** 2) * (g[:, 2] > 0) * (g[:, 1] < 1.17); drape = folds(*[(joint('fore', s), joint('fore', s) - joint('arm', s), .045, .13, .004) for s in S2], *[((s * .13, 1.0, z), (s * .5, 1, .1), .08, .18, .0022) for s in S2 for z in (.12, -.12)], *[((s * .16, 1.27, .1), (s * .5, .8, 0), .07, .14, .0022) for s in S2])
    tips = [laid(W, .014, [(s * .006, 1.432), (s * .052, 1.442), (s * .058, 1.388), (s * .03, 1.352)], .0058, TOE, (7, 7), .003) for s in S2]
    wear('outfit', A, 5200, [NECK, Where(lambda g: np.minimum(v(g[:, 1]) - np.abs(g[:, 0]), np.minimum(g[:, 2], g[:, 1] - 1.16)))], blend=.012, voxel=.0058, creases=lambda g: front(g) + drape(g), edges=lap + flaps + buttons(A, (1.13, 1.05, .97), .0098, .004) + buttons(W, (1.4, 1.34, 1.28, 1.22), .0046) + tips + turned([Ring(armed(jt('fore', s) + (jt('hand', s) - jt('fore', s)) * .865, s), .0535, .0555, .007, TOE, 0, .026, 0) for s in S2]), shells=[under(W, 900, 1.1)], reach=.09)
    tint('outfit', cloths({TOP: 0xb7b7b4, LACE: 0xbfbfbc, PALE: 0xe4e2dc, COLLAR: 0xf4f3ef, TOE: 0xfaf9f6}, lambda p, cls, c: np.where(((cls == TOP) | (cls == LACE))[:, None], c * (1 + .03 * np.sin(p[:, 0] * 700) * np.sin(p[:, 1] * 260))[:, None], c)))

def halter():
    hole = [Blob((s * .182, 1.4, -.02), (.098, .15, .2), 0, (0, 0, s * .32)) for s in S2] + [limb((s * .262, 1.3, -.02), joint('hand', s) + np.array([s * .2, -.15, 0]), .1, .16, 0) for s in S2]; region = lambda g: np.maximum(np.max([-b.dist(g) for b in hole], 0), g[:, 1] - 1.445)
    bare_body('outfit', 6400, region, [trunk(.003)] + [Blob((s * .07, 1.265, .072), (.072, .05, .034), TOP) for s in S2], folds(*[((s * .12, .96, z), (s * .35, 1, .1), .042, .1, .003) for s in S2 for z in (.08, -.1)]), [Ring((0, .885, -.001), .1945, .1455, .0075, TRIM, 0, .013), Ring((0, 1.443, -.012), .079, .078, .009, TRIM, .2, .018)], hem=.005)
    kit.MODELS['outfit']; PARTS['outfit'] = kit.MODELS.pop('outfit')

def rimmed(r, y0, y1, a0, color, back=-.004, tube=.0058):
    """a cord round the top of an open collar, from one side of the opening to the other"""
    a = np.linspace(a0, 6.2832 - a0, 26); q = [np.array([r * math.sin(t), y0 + (y1 - y0) * (1 - math.cos(t)) / 2, r * math.cos(t) + back]) for t in a]; return [limb(u, v, tube, tube, color) for u, v in zip(q, q[1:])]
def fleece():
    """a dark technical fleece, unzipped over a rust tee, with a bright edge to the collar"""
    base = [trunk(.014)] + yoke(.006) + sleeves(LNG, .007); stand = [Loft((0, 1.38, -.012), (0, 1.5, -.006), [(0, .13, .12), (.35, .113, .108), (.75, .112, .11), (1, .117, .114)], TOP)]; J4 = base + stand; gap = lambda y: np.interp(y, [1.21, 1.3, 1.4, 1.5], [0, .026, .058, .074]); inner = shirt()
    zipper = outline(J4, .014, [(0, y) for y in np.linspace(.92, 1.21, 8)], .0042, LACE, -.0006) + [c for s in S2 for c in outline(J4, .014, [(s * (gap(y) + .003), y) for y in np.linspace(1.21, 1.4, 7)], .0038, LACE, -.0002)] + [limb(q.at + np.array([0, .01, .0035]), q.at + np.array([.001, -.022, .004]), .0036, .0052, PALE) for q in outline(J4, .014, [(0, 1.2), (0, 1.18)], .004, PALE, .001)]
    bright = [c for s in S2 for c in outline(J4, .014, [(s * (gap(y) + .003), y) for y in np.linspace(1.4, 1.494, 5)], .0056, TOE, -.0006)] + rimmed(.115, 1.497, 1.5, .7, TOE, -.007)
    seam = lambda g: -.0022 * (np.exp(-((np.abs(g[:, 0]) - .1 - (1.4 - g[:, 1]) * .55) / .0036) ** 2) * (g[:, 1] > 1.2) * (np.abs(g[:, 0]) < .2) + np.exp(-((np.abs(g[:, 0]) - .118) / .0036) ** 2) * (g[:, 1] < 1.2))
    wear('outfit', J4, 4400, [Loft((0, 1.39, -.006), (0, 1.56, .0), [(0, .074, .076), (.4, .1, .1), (1, .112, .112)]), Where(lambda g: np.minimum(gap(g[:, 1]) - np.abs(g[:, 0]), np.minimum(g[:, 2], g[:, 1] - 1.21)))], blend=.011, creases=lambda g: creased(.0052)(g) + seam(g), edges=[Ring((0, .889, -.001), .199, .151, .0095, TRIM, 0, .02)] + wrists(.042, .0085, .02, 0) + zipper + bright, shells=[under(inner, 800, 1.15)], reach=.09)
    tint('outfit', cloths({TOP: 0x352b27, TRIM: 0x2a221f, LACE: 0x17130f, PALE: 0xb4b6ba, COLLAR: 0xb5482f, TOE: 0xf0522a}))
def loose_tee():
    """a roomy heavyweight tee, plain as they come"""
    base = [trunk(.0085)] + yoke(.003) + sleeves([(t, x + .006, z + .006) for t, x, z in SHORT], .003); hem = turned([Ring(armed(jt('arm', s) + (jt('fore', s) - jt('arm', s)) * .6, s), .081, .082, .0055, TRIM, 0, .014) for s in S2])
    band = [Ring((0, 1.437, -.006), .0865, .0865, .0072, TRIM, .2, .0125, 70)]
    wear('outfit', base, 3400, [Blob((0, 1.475, .004), (.086, .056, .084), 0)], blend=.013, creases=creased(.0056), edges=[Ring((0, .872, -.001), .199, .151, .0055, TRIM, 0, .014)] + hem + band); tint('outfit', cloths({TOP: 0xdfc0a0, TRIM: 0xd6b594}))
def halfzip(grow=0.):
    stand = [Loft((0, 1.4, -.01), (0, 1.492, -.004), [(0, .112, .106), (.4, .1, .098), (.8, .097, .097), (1, .098, .098)], TOE)]; return stand, (lambda y: np.interp(y, [1.36, 1.42, 1.5], [0, .022, .05]))
def layers():
    """a scarlet down jacket hanging open over a blue half-zip with a grey hood. The jacket comes off to climb"""
    quilted = lambda g: quilting(g); stand, v = halfzip(); base = [trunk(.006)] + yoke() + sleeves(LNG, .003); A = base + stand; opening = [Loft((0, 1.42, -.004), (0, 1.56, .004), [(0, .07, .072), (.5, .082, .084), (1, .09, .092)]), Where(lambda g: np.minimum(v(g[:, 1]) - np.abs(g[:, 0]), np.minimum(g[:, 2], g[:, 1] - 1.36)))]
    zips = lambda B: outline(B, .014, [(0, y) for y in np.linspace(1.16, 1.36, 6)], .0036, LACE, -.0002) + [c for s in S2 for c in outline(B, .014, [(s * (v(y) + .003), y) for y in np.linspace(1.36, 1.485, 7)], .0042, LACE, 0.)] + [limb(q.at + np.array([0, .008, .003]), q.at + np.array([.001, -.02, .0035]), .0032, .0044, PALE) for q in outline(B, .014, [(0, 1.35), (0, 1.33)], .004, PALE, .001)]
    folded = [limb((s * .098, 1.436, -.05), (s * .05, 1.448, -.106), .03, .032, TOE) for s in S2] + [limb((.05, 1.448, -.106), (-.05, 1.448, -.106), .032, .032, TOE)]
    collar = lambda C, n: ((C, lambda g: 1.4 - .03 * np.clip(np.hypot(g[:, 0], g[:, 2]) / .1 - .9, 0, 1) - g[:, 1], opening), n)      # its own piece of cloth, so the two colours meet cleanly
    wear('outfit', base, 3400, opening, blend=.011, creases=creased(.0048), edges=[Ring((0, .886, -.001), .199, .151, .0065, TRIM, 0, .014)] + wrists(.04, .0065, .016, 0) + zips(A), shells=[collar(stand + folded, 1100)], reach=.09)
    look = {TOP: 0x1d5876, LEGS: 0x596068, TRIM: 0x184b65, LACE: 0x2f86ad, PALE: 0xc9ccd0, TOE: 0x6d747c, COLLAR: 0x1d5876}; tint('outfit', cloths(look)); PARTS['light'] = PARTS.pop('outfit')
    gap = lambda y: np.interp(y, [.88, .95, 1.1, 1.25, 1.36, 1.46], [.03, .042, .052, .062, .078, .094]); hood = [Blob((0, 1.42, -.124), (.136, .066, .084), TOP, (.3, 0, 0)), Blob((0, 1.365, -.146), (.098, .066, .052), TOP)] + [limb((s * .122, 1.43, -.07), (s * .112, 1.4, .055), .044, .03, TOP) for s in S2]
    J5 = [trunk(.026)] + yoke(.016) + sleeves(PUFF, .0) + hood; B0 = [trunk(.004, color=COLLAR)]; B = B0 + stand; front = [trunk(.026)]
    lining = [c for s in S2 for c in outline(front + hood, .014, [(s * (gap(y) + .004), y) for y in np.linspace(.915, 1.385, 10)], .0098, DARK, -.0125)]
    hem = [limb(u, v, .0105, .0105, TRIM) for q in [[np.array([.2 * math.sin(t), .89, .152 * math.cos(t)]) for t in np.linspace(.2, 6.083, 40)]] for u, v in zip(q, q[1:])]
    wear('outfit', J5, 6200, [Loft((0, 1.4, -.004), (0, 1.56, .004), [(0, .1, .1), (1, .112, .112)]), Where(lambda g: np.minimum(gap(g[:, 1]) - np.abs(g[:, 0]), g[:, 2] + .01))], blend=.014, voxel=.0056, creases=quilted, edges=hem + turned([Ring(armed(jt('fore', s) + (jt('hand', s) - jt('fore', s)) * .91, s), .045, .047, .009, TRIM, 0, .013) for s in S2]) + lining + zips(B),
         shells=[((B0, lambda g: np.maximum(np.abs(g[:, 0]) - .108, .0 - g[:, 2]), opening), 900), collar(stand, 700)], reach=.08)
    tint('outfit', cloths({**look, TOP: 0xc31d2f, TRIM: 0xa81828, DARK: 0x4a1420}))
PUFF = [(-.1, .052, .066), (.04, .072, .084), (.18, .079, .087), (.4, .081, .085), (.8, .078, .08), (1.2, .076, .077), (1.6, .071, .072), (1.91, .066, .067)]
def quilting(g):
    """rolls of down, sewn across"""
    v = (g[:, 1] - .905) / .05; body = trunk().dist(g)
    for s in S2:
        a, h = joint('arm', s), joint('hand', s); d = (h - a) / np.linalg.norm(h - a); t = (g - a) @ d; off = np.linalg.norm(g - a - t[:, None] * d, axis=1); v = np.where((off < .115) & (t > .055) & (g[:, 0] * s > 0) & (off - .075 < body), t / .05 + .3, v)
    line = 1 - np.abs(np.sin(v * math.pi)) ** .55; k = 1 - .75 * smooth((g[:, 1] - 1.335) / .05) * smooth((np.abs(g[:, 0]) - .1) / .05); k *= 1 - .62 * smooth((g[:, 1] - 1.4) / .03); return .0155 * line * k + .0014 * np.sin(g[:, 0] * 95 + g[:, 1] * 40) * np.sin(g[:, 2] * 80 + g[:, 1] * 55)

WEAR = dict(topbo=loose_tee, honnyoung=fleece, caldbad=layers, lessissey=jumper, gallaghim=track, freeze=big_suit, squirrel1=button_up, nosea=halter,
    squirrel2=lambda: jacket(0x97683f, 0x8a5c36, 0x8a5c36, 0x2a2927, 0x4a3524, 0x7d5230, stitch=0xa97a4e),
    squirrel3=lambda: jacket(0x55779f, 0x4b6b93, 0x4b6b93, 0xc02c2c, 0xc89a5a, 0x5f82aa, stitch=0x7f9fc4, pattern=flowers))
def dress(who):
    if who in WEAR: kit.MODELS.clear(); WEAR[who](); kit.MODELS.clear()
