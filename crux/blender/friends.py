"""Two friends who drop in now and then, made the same way as the visiting stars: a face, a jacket and what's under it."""
from stars_who import *
from outfits import *
from outfits import creased, wrists, turned, shirt, under, buttons, tint, cloths, NECK, LNG, PUFF, quilting, joint

def recolour(name, paint):
    """go over the colours of a finished piece: paint(points, colours) -> colours"""
    m = PARTS[name]; raw = lambda k, t: np.frombuffer(base64.b64decode(m[k]), t); p = raw('p', '<u2').reshape(-1, 3) / 65535 * (np.array(m['hi']) - m['lo']) + m['lo']; c = raw('t', 'u1').reshape(-1, 3) / 255
    m['t'] = base64.b64encode(np.round(np.clip(paint(p, c), 0, 1) * 255).astype('u1').tobytes()).decode()

def glasses(rx, ry, square, thick, deep, color, metal, w=1., x=.0655, y=-.012, z=.196, wrap=.012, ear=1., bridge=.012, pads=False, brow=0.):
    """a pair of glasses that sits on this nose and hooks over these ears. `brow` thickens the rims along the top"""
    reset(); V, F, C = [], [], []; col = np.array(hexc(color)); met = np.array(hexc(metal))
    def tube(pts, rad, c, closed=False, dep=1., n=8):
        pts = [np.array(q, float) for q in pts]; m = len(pts); n0 = len(V); rad = rad if hasattr(rad, '__len__') else [rad] * m
        for i, q in enumerate(pts):
            t = pts[(i + 1) % m if closed else min(i + 1, m - 1)] - pts[i - 1 if closed else max(i - 1, 0)]; t /= np.linalg.norm(t); o = np.array([0, 0, 1.]) if abs(t[2]) < .8 else np.array([1., 0, 0]); o -= t * (o @ t); o /= np.linalg.norm(o); a = np.cross(t, o)
            for j in range(n): g = (j + .5) / n * 6.28318; sq = lambda v: math.copysign(abs(v) ** .7, v); V.append(q + a * sq(math.cos(g)) * rad[i] + o * sq(math.sin(g)) * rad[i] * dep); C.append(c * (1.18 if math.sin(g) * dep > .5 and math.cos(g) > 0 else 1))
        for i in range(m if closed else m - 1):
            for j in range(n): F.append((n0 + i * n + j, n0 + i * n + (j + 1) % n, n0 + ((i + 1) % m) * n + (j + 1) % n, n0 + ((i + 1) % m) * n + j))
        if not closed: F.append(tuple(n0 + j for j in range(n))); F.append(tuple(n0 + (m - 1) * n + j for j in range(n)))
    for s in S2:
        ring, rr = [], []
        for k in range(34):
            a = k / 34 * 6.28318; c, q = math.cos(a), math.sin(a); u, v = math.copysign(abs(c) ** square, c), math.copysign(abs(q) ** square, q); px = x + u * rx * (1 - .1 * max(0, -v)); ring.append((s * px, y + v * ry + .003 * u * max(0, v), z - wrap * ((px - x + rx) / rx / 2) ** 2 * 1.6)); rr.append(thick * (1 + brow * max(0, v)))
        tube(ring, rr, col, True, deep)
        hinge = np.array([s * (x + rx + thick * .6), y + ry * .42, z - wrap * 1.7]); side = np.array([s * (.1535 * w + .006), y + ry * .4, .07]); tuck_ = np.array([s * (.158 * w + .006), y + ry * .36, .008]); hook = np.array([s * (.158 * w + .003), y + ry * .1 - .012, -.028])
        tube([hinge - (s * thick * 1.2, 0, 0), hinge, hinge * .8 + side * .2 + (s * .009, 0, 0), side, tuck_, hook], [thick * (1.1 + brow * .5), thick * (1.1 + brow * .5), thick * 1.05, thick * .92, thick * .92, thick * .7], col, dep=.8)
        tube([hinge + (s * -.004, .001, thick * deep * .9), hinge + (s * .003, .001, thick * deep * .9)], .0016 if deep > 1 else .0011, met, n=6)
        if pads: tube([(s * (x - rx + .001), y - .004, z - .001), (s * .017, y - .012, z - .008), (s * .0165, y - .021, z - .006)], [.0012, .0012, .0034], np.array(hexc(0xd8d2c8)), n=6)
    b = x - rx; tube([(-b, y + ry * .22, z), (-b * .5, y + ry * .22 + bridge, z + .005), (0, y + ry * .22 + bridge * 1.15, z + .0065), (b * .5, y + ry * .22 + bridge, z + .005), (b, y + ry * .22, z)], thick * (1.1 + brow * .3), col, dep=deep * .9)
    ob = link('glasses', [P(*q) for q in V], F); import bmesh; bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free(); ob.data.shade_smooth(); keep('glasses', ob, DARK, np.array(C), one_bone(len(V), HEAD), .02, .8, ao=False)

def puffer():
    meta, _ = face(0xf1c6aa, wide=.95, jaw=.096, jawy=-.153, chin=.037, chiny=-.219, chinz=.113, long=.014, cheek=1.14, cheeky=-.047, brow=.005, nose=1.08, nosew=1.04, bridge=1.06, tipz=.006, tipy=-.004, ear=1.18, flare=.008, eye=(.0575, -.012, .1425, .0308), blush=.42, browc=0x5a4230, browp=((.021, .032), (.061, .0425), (.106, .033)), browt=.0104, stubble=.1, stubc=0x6b4d38, lines=.4, contour=.2)
    lips(0xcc8b7b, .0585, .84, .74, .95, .002, .0145, grin=.0205, y=-.13)
    reset(); M = Locks(131); K, L, D = 0x5c4230, 0x74563e, 0x4a3425; crop_sides(M, 0x553c2b, .98, .0085, thick=.0055, line=1.04)
    def move(x, r): w = (.024 + .012 * x) * (1 - .85 * max(0, x) ** 1.5); f = .01 * (r > 3); return [(0, 0, 0), (w * .5, .66, .008), (w * 1.4, 1.0, -.004 + f), (w * 2.5, .86, -.026 + f), (w * 3.3, .4, -.05)]     # short, brushed up and off to one side, back a little at the temples
    tufts(M, ((-.95, 9, .018, 1.0), (-.6, 10, .022, 1.15), (-.25, 10, .027, 1.35), (.1, 10, .031, 1.5), (.38, 12, .034, 1.3), (.64, 13, .038, 1.12), (.86, 14, .041, .92), (1.0, 12, .04, .7)), move, (K, L, K, D), .0225, .0118, .13, segs=12)
    hair(M, 0x4e3828, cap=.003, line=1.05, side=1.58, temple=.13, capk=.88)
    glasses(.0465, .0345, .62, .0021, 1., 0x2c2c30, 0xb8bcc2, w=.95, z=.1985, bridge=.006, pads=True); return meta

def flight():
    meta, _ = face(0xf4c8b0, wide=1.0, jaw=.106, jawy=-.15, chin=.042, chiny=-.214, long=.006, cheek=1.1, cheeky=-.05, brow=.006, fore=1.04, nose=1.1, nosew=1.1, bridge=1.06, tipz=.006, tipy=-.002, ear=1.12, flare=.004, eye=(.059, -.012, .1425, .0306), blush=.4, browc=0xa07a56, browp=((.022, .033), (.063, .0435), (.108, .034)), browt=.0088, stubble=.17, stubc=0xa2673f, lines=.35, contour=.16)
    lips(0xcf9080, .055, .82, .74, .95, .002, .0165, y=-.129)
    def shaved(p, c):
        """a close shave leaves a hint of where the hair would be, round the sides and back"""
        d = (p - SC) / SK; r = np.linalg.norm(d, axis=1); ph = np.arccos(np.clip(d[:, 1] / np.maximum(r, 1e-6), -1, 1)); az = np.abs(np.arctan2(d[:, 0], d[:, 2])); low = np.clip((edge_at(az, 1.0, 1.52, 2.45, .16) - ph) / .16, 0, 1); high = np.clip((ph - .72 - .1 * np.cos(az)) / .5, 0, 1); k = low * high * (np.abs(p[:, 0]) < .149) * (.9 + .1 * np.sin(p[:, 0] * 800) * np.sin(p[:, 1] * 760 + p[:, 2] * 500))
        return mixc(c, np.array(hexc(0xb08a74)), .3 * k)
    recolour('head', shaved)
    glasses(.0495, .0415, .8, .0043, 1.45, 0x17130f, 0xc9ccd2, w=1.0, z=.2005, bridge=.009, brow=.38); return meta

def crew(color, trim, grow, ribs, band=.0085, soft=.0046, weave=0.):
    """a long-sleeved top with a round neck: a thin base layer, or a knitted jumper"""
    base = [trunk(grow)] + yoke() + sleeves(LNG, grow * .5) + [Loft((0, 1.385, -.016), (0, 1.45, -.01), [(0, .122, .112), (.5, .1, .098), (1, .09, .092)], TOP)]; edge = [Ring((0, .888, -.001), .199, .151, .0075 if ribs else .005, TRIM, 0, .026 if ribs else .012, ribs * 3 if ribs else 0), Ring((0, 1.437, -.006), .0865, .0865, band, TRIM, .2, .0135, 70 if ribs else 0)]
    wear('outfit', base, 3400, [Blob((0, 1.484, .013), (.084, .056, .08), 0)], blend=.013, creases=lambda g: creased(soft)(g) + (weave * np.sin(np.arctan2(g[:, 0], g[:, 2] + .01) * 90) * (np.abs(g[:, 0]) < .2) if weave else 0), edges=edge + turned([Ring(armed(jt('fore', s) + (jt('hand', s) - jt('fore', s)) * (.91 if ribs else .875), s), .041, .043, .0085 if ribs else .0052, TRIM, 0, .025 if ribs else .012, ribs) for s in S2]), reach=.1)
    tint('outfit', cloths({TOP: color, TRIM: trim})); PARTS['light'] = PARTS.pop('outfit')

def down_jacket():
    """a black down jacket, zipped up, with the hood lying on the shoulders"""
    crew(0x2350b8, 0x1d449e, .0055, 0)
    stand = [Loft((0, 1.38, -.014), (0, 1.487, -.004), [(0, .134, .124), (.4, .118, .112), (.8, .112, .11), (1, .108, .107)], TOP)]; gap = lambda y: np.interp(y, [1.395, 1.44, 1.5], [0, .022, .05])
    hood = [Blob((0, 1.43, -.128), (.14, .07, .086), TOP, (.3, 0, 0)), Blob((0, 1.37, -.152), (.1, .068, .054), TOP)] + [limb((s * .124, 1.445, -.075), (s * .104, 1.424, .05), .042, .026, TOP) for s in S2]
    J5 = [trunk(.025)] + yoke(.015) + sleeves(PUFF, 0.) + stand + hood; F = [trunk(.025)] + stand; inner = [trunk(.004, color=COLLAR), Loft((0, 1.4, -.008), (0, 1.455, -.004), [(0, .088, .084), (1, .08, .08)], COLLAR)]
    down = lambda y0, y1, n: [(0, y) for y in np.linspace(y0, y1, n)]
    zips = outline(F, .014, down(.905, 1.395, 14), .0052, LACE, .0035) + [c for s in S2 for c in outline(F, .014, [(s * (gap(y) + .003), y) for y in np.linspace(1.395, 1.478, 5)], .0048, LACE, .002)] + [limb(q.at + np.array([0, .01, .005]), q.at + np.array([.001, -.022, .0055]), .0038, .0054, PALE) for q in outline(F, .014, [(0, 1.385), (0, 1.365)], .004, PALE, .003)]
    slits = [c for s in S2 for c in outline([trunk(.025)], .014, [(s * (.128 + .012 * t), 1.06 - .11 * t) for t in np.linspace(0, 1, 6)], .004, LACE, .001)]
    hem = [limb(u, v, .0105, .0105, TRIM) for q in [[np.array([.203 * math.sin(t), .888, .155 * math.cos(t)]) for t in np.linspace(0, 6.2832, 42)]] for u, v in zip(q, q[1:])]
    cuffs = turned([Ring(armed(jt('fore', s) + (jt('hand', s) - jt('fore', s)) * .91, s), .045, .047, .009, TRIM, 0, .013) for s in S2])
    wear('outfit', J5, 6400, [Loft((0, 1.4, -.004), (0, 1.56, .004), [(0, .082, .082), (.55, .098, .098), (1, .1, .1)]), Where(lambda g: np.minimum(gap(g[:, 1]) - np.abs(g[:, 0]), np.minimum(g[:, 2], g[:, 1] - 1.395)))], blend=.014, voxel=.0056, creases=quilting, edges=hem + cuffs + zips + slits, shells=[under(inner, 700, 1.3)], reach=.08)
    tint('outfit', cloths({TOP: 0x262a33, TRIM: 0x1c2028, LACE: 0x12141b, PALE: 0xb9bdc4, COLLAR: 0x2350b8, DARK: 0x12141b}))

def flight_jacket():
    """a worn brown leather flight jacket, open over a navy shirt, with knitted cuffs and waistband"""
    crew(0x24262d, 0x1b1d23, .009, 15, .0095, .0052, .0008)
    gap = lambda y: np.interp(y, [.9, 1.0, 1.15, 1.3, 1.4, 1.47], [.016, .026, .036, .05, .066, .084]); base = [trunk(.021)] + yoke(.011) + sleeves([(t, x + .006, z + .006) for t, x, z in LNG], .009); inner = shirt()
    rim = [limb((s * .108, 1.428, .034), (s * .07, 1.45, -.086), .024, .023, LACE) for s in S2] + [limb((.07, 1.45, -.086), (-.07, 1.45, -.086), .023, .023, LACE)]
    fold = [laid(base, .01, [(s * .072, 1.437), (s * .124, 1.414), (s * .152, 1.334), (s * .078, 1.312)], .0092, LACE, (9, 10), .005) for s in S2]                      # a big pointed collar
    flap = [laid(base, .01, [(s * (gap(.95) + .002), .945), (s * (gap(.95) + .032), .945), (s * (gap(1.31) + .034), 1.31), (s * (gap(1.31) + .002), 1.31)], .005, TOP, (4, 16), .001) for s in S2]
    zipper = [c for s in S2 for c in outline(base, .012, [(s * (gap(y) + .001), y) for y in np.linspace(.93, 1.33, 10)], .0036, PALE, -.0006)]
    pocket = [q for s in S2 for q in (laid(base, .01, [(s * .082, 1.075), (s * .168, 1.07), (s * .168, .965), (s * .082, .965)], .005, TOP, (8, 8), .001), laid(base, .01, [(s * .078, 1.088), (s * .172, 1.082), (s * .17, 1.04), (s * .125, 1.024), (s * .08, 1.044)][:3] + [(s * .08, 1.042)], .0062, LACE, (8, 4), .006))]
    straps = [limb((s * .1, 1.436, -.012), (s * .19, 1.405, -.022), .0165, .0135, LACE) for s in S2]; snaps = [b for s in S2 for b in buttons(base, (1.05,), .0052, s * .125, .012)] + [b for s in S2 for b in buttons(base, (1.33,), .0048, s * .142, .014)]
    seams = lambda g: -.0026 * (np.exp(-((np.abs(g[:, 0]) - .176 - (1.36 - g[:, 1]) * .12) / .0038) ** 2) * (g[:, 1] > 1.2) + np.exp(-((g[:, 1] - 1.318) / .0038) ** 2) * (np.abs(g[:, 0]) < .19) * (g[:, 2] < 0)); worn = lambda g: .0011 * np.sin(g[:, 0] * 70 + 4 * np.sin(g[:, 1] * 31)) * np.sin(g[:, 1] * 64 + 3 * np.sin(g[:, 0] * 27))
    tips = [laid(inner, .014, [(s * .008, 1.434), (s * .062, 1.45), (s * .084, 1.388), (s * .036, 1.348)], .0056, TOE, (9, 9), .007) for s in S2]
    wear('outfit', base + rim + straps, 5200, [NECK, Where(lambda g: np.minimum(gap(g[:, 1]) - np.abs(g[:, 0]), g[:, 2]))], blend=.011, voxel=.0056, creases=lambda g: creased(.0068)(g) + seams(g) + worn(g), edges=[Ring((0, .888, -.001), .2075, .159, .0155, TRIM, 0, .034, 46)] + wrists(.045, .0125, .03, 14) + fold + flap + zipper + pocket + snaps + tips + buttons(inner, (.98, 1.07, 1.16, 1.25, 1.33), .005), shells=[under(inner, 1000)], reach=.09)
    def patina(p, cls, c):
        hide = (cls == TOP) | (cls == LACE); k = np.clip(.5 + .5 * np.sin(p[:, 0] * 23 + 2 * np.sin(p[:, 1] * 17)) * np.sin(p[:, 1] * 19 + p[:, 2] * 21), 0, 1); c = np.where(hide[:, None], mixc(c, hexc(0x937059), .34 * k), c)
        c = np.where((hide & (p[:, 1] < .927) & (np.abs(p[:, 0]) < .23))[:, None], hexc(0x46322a), c)      # the waistband is knitted
        return np.where((cls == TOE)[:, None] | (cls == COLLAR)[:, None], c * (1 + .06 * np.sin(p[:, 0] * 520) * np.sin(p[:, 1] * 480))[:, None], c)
    tint('outfit', cloths({TOP: 0x6f4c3a, LACE: 0x654333, TRIM: 0x46322a, PALE: 0xb79a62, COLLAR: 0x232c44, TOE: 0x283250, DARK: 0x3a261d}, patina))

def build(*want):
    for n, who, dress_ in (('puffer', puffer, down_jacket), ('flight', flight, flight_jacket)):
        if want and n not in want: continue
        PARTS.clear(); meta = who(); kit.MODELS.clear(); dress_(); kit.MODELS.clear(); f = os.path.join(OUT_DIR, n + '.json'); json.dump(dict(meta=meta, **PARTS), open(f, 'w'), separators=(',', ':')); print(n, os.path.getsize(f) // 1024, 'KB')
if __name__ == '__main__':
    import sys; build(*sys.argv[1:])
