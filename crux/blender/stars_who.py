"""Who they are: a face, a head of hair and an outfit for each."""
from stars import *
J = lambda M, k: float(M.rng.uniform(-k, k))
tone = lambda M, c, k=.12: np.array(hexc(c)) * (1 + J(M, k))

def woodworker():
    meta, _ = face(0xf6cfb6, wide=.985, jaw=.091, jawy=-.138, chin=.033, chiny=-.196, cheek=1.12, nose=.86, nosew=.82, bridge=.88, tipz=-.004, tipy=.004, eye=(.0595, -.012, .1435, .0364), blush=.34, shadow=(0x9a6a58, .55), browc=0x8a6238, browp=((.027, .037), (.066, .0525), (.106, .04)), browt=.0072, contour=.25)
    lips(0xb8606a, .044, 1.22, 1.05, 1.15, .006, .005, liner=0x7a3a3c)
    reset(); M = Locks(7); GOLD_, PALE_, HONEY = 0xf1d291, 0xf7dfa8, 0xe3bd78
    mane(M, (GOLD_, PALE_, GOLD_, PALE_, HONEY), .8, -.5, (.017, .024, 1.9), wide=.024, thick=.0135, ring=6, layers=((18, .016), (19, .034), (17, .05)), puff=.04, segs=24, ragged=.035, root=.72, tip=1.08)
    for s in S2:                                  # curtain fringe, sweeping out past the cheekbones
        for j in range(7): k = j / 6; a = over((s * .1, .4 + .24 * k), (s * (.44 + .5 * k), 1.14 + .24 * k), [.014, .044, .05, .036]); e = a[-1]; M.lock(a + [e + np.array([s * .022, -.055 - .02 * k, .008]), e + np.array([s * (.04 + .012 * k), -.115 - .035 * k, -.004]), e + np.array([s * (.074 + .01 * k), -.165 - .045 * k, .012]), e + np.array([s * (.066 + J(M, .008)), -.215 - .06 * k, .022])], [.75, 1, 1, .95, .8, .55, .12], .024, .0105, tone(M, PALE_ if j % 3 else GOLD_, .05), segs=16, root=.78, tip=1.06)
    hair(M, 0xd8b06c, line=1.02, capk=.8, drop=(-.07, .42)); return meta

def wontiams():
    meta, _ = face(0xfbdccb, wide=1.0, jaw=.1, jawy=-.142, chin=.036, chiny=-.2, cheek=1.14, cheeky=-.052, nose=.92, nosew=.9, bridge=.92, tipy=.003, eye=(.0595, -.011, .143, .0337), blush=.3, shadow=(0xc98a70, .4), browc=0xa8642e, browp=((.028, .036), (.064, .049), (.104, .038)), browt=.0068)
    lips(0xc8584e, .0535, .95, .8, .9, .003, .0125, grin=.0195, y=-.13)
    reset(); M = Locks(11); O, L, D = 0xf3740f, 0xf98a22, 0xe9620b
    mane(M, (O, L, O, O, D), .8, -.52, (.007, .013, 1.45), wide=.022, thick=.0085, ring=6, layers=((19, .011), (20, .023), (17, .033)), front=.84, puff=.014, segs=18, ragged=.05, root=.76, tip=1.12)
    for j in range(17):                           # a soft full fringe, parting into points over the eyebrows
        x = (j / 16 * 2 - 1); a = over((x * .5, .2), (x * .92, 1.53 + J(M, .045) + .1 * abs(x) ** 2), [.012, .03, .036, .03, .021]); M.lock(a, [.8, 1, 1, .95, .5], .0215 + J(M, .003), .0072, tone(M, O if j % 3 else L, .06), segs=11, root=.78, tip=1.08)
    hair(M, 0xd8600e, line=1.1, capk=.85, drop=(-.07, .42)); return meta

def nosea():
    meta, _ = face(0xe2ad8c, wide=.985, jaw=.094, jawy=-.146, chin=.034, chiny=-.21, cheek=1.22, cheeky=-.04, nose=.95, nosew=.92, bridge=.95, eye=(.0595, -.012, .1425, .0332), blush=.12, shadow=(0x5a3a2e, .55), browc=0x1d1410, browp=((.026, .034), (.066, .0505), (.108, .04)), browt=.0102, contour=.62)
    lips(0xb4675c, .043, 1.24, 1.08, 1.05, .0062, .004, liner=0x7c4238)
    reset(); M = Locks(5); K = 0x15110f
    mane(M, (K, K, 0x1f1917), .8, -.57, (.0015, .003, .8), wide=.034, thick=.0062, layers=((15, .007), (15, .013)), front=1.1, puff=.008, segs=14, ragged=.012, root=.95, tip=1.12, tuck=1.5, streak=.2)
    hair(M, K, line=1.02, temple=.05, drop=(-.07, .42), capk=.9); return meta

def lessissey():
    meta, _ = face(0xf0c4a4, wide=.99, jaw=.11, jawy=-.146, chin=.052, chiny=-.21, chinz=.114, long=.01, cheek=1.0, brow=.008, nose=1.05, nosew=.98, bridge=1.1, tipz=.005, tipy=-.004, ear=1.12, eye=(.0585, -.012, .1425, .0316), browc=0x20150f, browp=((.02, .03), (.06, .0385), (.106, .028)), browt=.0152, cleft=.5, stubble=.2, contour=.22)
    lips(0xc2786a, .0445, .98, .95, 1., .004, .005)
    reset(); M = Locks(21); K, L = 0x21160f, 0x3a2718
    crop_sides(M, K, 1.02, .013); 
    def move(x, r): f = (-.05, -.02, .02, .05, .075, .075)[r]; q = x * .035 + .014; return [(0, 0, 0), (q * .35, .55, -.004), (q * .9, .97, f * .4), (q * 1.4, .98, f * .85), (q * 1.7, .62, f * 1.1)]
    tufts(M, ((-.75, 8, .045, 1.1), (-.35, 8, .07, 1.25), (.12, 8, .088, 1.5), (.52, 10, .1, 1.3), (.82, 11, .105, 1.12), (1.06, 12, .096, 1.02)), move, (K, K, L), .03, .0185, .22)
    for i in range(14): az = 3.14 * (i / 13 * 2 - 1) * .6 + 3.14; M.lock(over((az, .25), (az + J(M, .1), .95), [.03, .05, .034, .012]), [.8, 1, .8, .15], .021, .01, tone(M, K, .15), segs=9, streak=.18)
    hair(M, K, line=1.1, side=1.58, temple=.06); return meta
def crop_sides(M, color, length=1., lift=.012, thick=.0065, line=1.12, side=1.58):
    """short hair combed down and back over the sides and nape"""
    for ring, (p0, p1, n) in enumerate(((.5, 1.1, 17), (.78, 1.42, 21), (1.06, 1.74, 23), (1.4, 2.05, 21), (1.72, 2.36, 15))):
        for i in range(n):
            az = (1.0 + (3.142 - 1.0) * (i + .5) / n * 2) if i < n / 2 else -(1.0 + (3.142 - 1.0) * (n - i - .5) / n * 2); az += J(M, .04); s = 1 if az > 0 else -1; end = min(p1 * length, float(edge_at(az, line, side)) + .05)
            if end < p0 + .1: continue
            M.lock(over((az, p0), (az + s * .13, end + J(M, .03)), [lift * .8, lift * 1.25, lift, lift * .3]), [.8, 1, .85, .16], .018, thick, tone(M, color, .13), segs=7, streak=.2, root=.85, tip=1.08)

def squirrel0():
    meta, _ = face(0xf0c2a2, wide=.965, jaw=.1, jawy=-.15, chin=.037, chiny=-.212, chinz=.112, long=.004, cheek=1.12, brow=.004, nose=1.02, nosew=1.0, bridge=1.02, tipz=.002, ear=1.1, eye=(.0575, -.012, .1425, .0319), browc=0x20150f, browp=((.022, .031), (.062, .0425), (.104, .033)), browt=.0118, stubble=.14, contour=.2)
    lips(0xc07a6c, .042, 1.05, 1., 1.05, .005, .004)
    reset(); M = Locks(31); K, L = 0x23170f, 0x3f2a1a; crop_sides(M, K, 1., .01)
    def move(x, r): return [(0, 0, 0), (.003, .6, .016), (-.014, 1.0, .01), (-.036, .98, -.02), (-.058, .55, -.05)]     # combed up and over to one side
    tufts(M, ((-.75, 8, .035, 1.1), (-.35, 8, .048, 1.25), (.1, 8, .06, 1.5), (.5, 10, .075, 1.25), (.82, 11, .084, 1.08), (1.05, 12, .078, 1.0)), move, (K, K, L), .028, .016, .09)
    for j in range(3): b = np.array([.018 + j * .013, .186, .128]); M.lock([b, b + (.0, .045, .035), b + (-.006, .042, .062), b + (-.004, .008, .066), b + (.008, -.012 - .006 * j, .056)], [.8, 1, .8, .5, .1], .0105, .0075, tone(M, L, .1), segs=12, out=lambda p: np.array([0, .3, 1.]), root=.9)
    hair(M, K, line=1.1, side=1.58, temple=.06); return meta

def squirrel1():
    meta, _ = face(0xefc3a4, wide=1., jaw=.112, jawy=-.152, chin=.044, chiny=-.214, cheek=1., brow=.006, nose=1.02, nosew=1.02, bridge=1.05, ear=1.08, eye=(.0585, -.012, .1425, .0316), browc=0x33231a, browp=((.022, .029), (.062, .0375), (.106, .03)), browt=.0124, stubble=.16)
    lips(0xbf7c6e, .043, .95, .9, 1., .004, .005)
    reset(); M = Locks(41); K, L = 0x33231a, 0x50382a; crop_sides(M, K, 1., .012)
    for r, (ph, n) in enumerate(((.15, 8), (.4, 13), (.68, 15), (.88, 13))):
        for i in range(n):          # a tidy side parting, brushed across
            az = (i / n * 6.283) if r < 1 else (i / (n - 1) * 2 - 1) * (1.5 if r < 3 else 1.0); lift = .034 - .004 * r; M.lock(over((az, ph), (az - .55, ph + .3 + .12 * (r == 3)), [lift * .5, lift * 1.25, lift * 1.2, lift * .55]), [.8, 1, .9, .14], .02, .0098, tone(M, K if i % 3 else L, .13), segs=8, streak=.2, root=.85, tip=1.15)
    hair(M, K, line=1.12, side=1.58, temple=.05); return meta

def squirrel2():
    meta, _ = face(0xf0c5a8, wide=.985, jaw=.104, chin=.041, chiny=-.216, long=.008, cheek=1.1, cheeky=-.048, brow=.004, nose=1.08, nosew=1.05, bridge=1.05, tipz=.004, ear=1.02, eye=(.0585, -.012, .1425, .0312), browc=0x33241a, browp=((.022, .03), (.062, .04), (.106, .031)), browt=.0112, stubble=.26)
    lips(0xbf7a6c, .05, .92, .8, .9, .003, .009, grin=.0125, y=-.129)
    reset(); M = Locks(51); K, L = 0x3a281c, 0x4c3626
    for layer, (n, lift, low) in enumerate(((15, .024, -.19), (14, .042, -.15))):
        for s in S2:
            for i in range(n):      # grown out, pushed back behind the ears down to the collar
                u = (i + .5 * layer + J(M, .15)) / n; az = s * (1.35 + 1.75 * u); a = over((s * .32 + s * .5 * u, .3 + .5 * max(0, .6 - u)), (az, 1.5), [.014, lift + .014, lift + .01, lift]); e = a[-1]; end = low + .025 * J(M, 1); o = np.array([math.sin(az), 0, math.cos(az)]); M.lock(a + [e + (0, (end - e[1]) * .5, -.012) + o * .006, e + (0, (end - e[1]) * .85, -.012) + o * .008, e + (0, end - e[1], -.006) + o * .026], [.8, 1, 1, .95, .8, .55, .12], .0195, .008, tone(M, K if i % 3 else L, .14), segs=13, streak=.2, root=.8, tip=1.16)
    for s in S2:
        for j in range(8): k = j / 7; M.lock(over((s * (.06 + .1 * k), .84 - .14 * k), (s * (1.1 + .5 * k), .95 + .2 * k), [.01, .046, .044, .026, .012]), [.7, 1, .95, .8, .2], .018, .009, tone(M, K if j % 3 else L, .13), segs=10, streak=.2, root=.85, tip=1.12)
    hair(M, K, line=1.08, side=1.58, temple=.04); return meta

def squirrel3():
    meta, _ = face(0xecbb99, wide=1.02, jaw=.116, jawy=-.15, chin=.047, chiny=-.214, cheek=1.12, cheeky=-.05, brow=.004, nose=1.06, nosew=1.1, bridge=1.05, ear=1.1, eye=(.0595, -.012, .143, .0312), browc=0x1d140f, browp=((.023, .03), (.062, .0405), (.107, .031)), browt=.0118, stubble=.24)
    lips(0xb97264, .0535, .92, .8, .9, .003, .0115, grin=.0175, y=-.13)
    reset(); M = Locks(61); K, L = 0x1d1510, 0x37261a; crop_sides(M, K, 1., .0065, thick=.0045)
    def move(x, r): return [(0, 0, 0), (0, .7, .012), (-.006, 1.02, .002), (-.018, 1.08, -.024), (-.03, .9, -.045)]       # short back and sides, a brushed-up top
    tufts(M, ((-0.4, 7, .032, 1.1), (-0.1, 7, .038, 1.4), (0.37, 9, .044, 1.3), (0.72, 10, .05, 1.12), (1.04, 11, .05, .98)), move, (K, K, L), .024, .0145, .2)
    hair(M, K, cap=.0025, line=1.1, side=1.58, temple=.06, capk=.9); return meta

def gallaghim():
    meta, _ = face(0xe9b496, wide=.97, jaw=.103, jawy=-.153, chin=.041, chiny=-.215, long=.012, cheek=1.02, cheeky=-.05, brow=.012, nose=1.14, nosew=1.1, bridge=1.16, tipz=.009, tipy=-.006, ear=1.08, eye=(.0565, -.014, .1415, .03), browc=0x33271f, browp=((.017, .024), (.058, .0335), (.104, .026)), browt=.0158, stubble=.3, stubc=0x6b5d54, lines=1., contour=.25)
    lips(0xb06f62, .042, .78, .75, .9, .003, .003)
    reset(); M = Locks(71); G, D, W = 0x8a7e74, 0x6d6057, 0xa0958b
    pick = lambda: (G, D, W, G, 0x776a60)[int(M.rng.integers(5))]
    for ring, (p0, ln, n, lift) in enumerate(((.08, .62, 8, .04), (.38, .62, 14, .042), (.68, .62, 19, .036), (.95, .56, 21, .026), (1.25, .55, 23, .017), (1.6, .55, 21, .013), (1.9, .5, 15, .012))):
        for i in range(n):          # a feathered, layered mop: choppy fringe, over the tops of the ears
            az = (i + .5 * (ring % 2)) / n * 6.283 + J(M, .1); f = max(0, math.cos(az)); back = max(0, -math.cos(az)); end = min(p0 + ln * (1 + J(M, .1)), max(1.36 * (f > .55), float(edge_at((az + 3.1416) % 6.2832 - 3.1416, 1.14, 1.62))) + .04 + J(M, .07))
            if end < p0 + .12: continue
            M.lock(over((az, p0), (az + .2 * f * (1 if az < 3.14 else .4) + J(M, .1), end), [lift * .6, lift * 1.2, lift, lift * .42 + .003]), [.75, 1, .85, .1], .0185 + J(M, .003), .0088, tone(M, pick(), .12), segs=8, streak=.26, root=.72, tip=1.16)
    for s in S2:
        for j in range(3): M.lock(over((s * (1.12 + .1 * j), 1.1), (s * (1.22 + .1 * j), 1.72 - .05 * j), [.014, .015, .009, .004]), [.8, 1, .8, .15], .0125, .006, tone(M, G, .15), segs=7, streak=.2)
    hair(M, 0x75685f, line=1.14, side=1.58); return meta

def freeze():
    meta, _ = face(0xf2c9ae, wide=.94, jaw=.095, jawy=-.152, chin=.037, chiny=-.216, chinz=.108, long=.014, cheek=1.05, brow=.004, nose=1.06, nosew=.98, bridge=1.02, tipz=.005, tipy=-.003, ear=1.14, eye=(.0565, -.01, .1425, .0337), browc=0x1b1310, browp=((.021, .036), (.06, .0485), (.103, .037)), browt=.0112, contour=.3)
    lips(0xc07f72, .04, .86, .9, 1., .004, .005)
    reset(); M = Locks(81); K, L = 0x1b1310, 0x35241a; crop_sides(M, K, 1.03, .012)
    def move(x, r): w = .03 + .01 * (x < 0); return [(0, 0, 0), (-.006, .7, .02), (-w, 1.03, .012), (-w * 1.7, .8, -.01), (-w * 2.1, .3, -.026)]   # lifted off the forehead and swept over
    tufts(M, ((-.75, 8, .035, 1.1), (-.35, 8, .045, 1.25), (.1, 8, .055, 1.4), (.45, 10, .066, 1.3), (.75, 11, .074, 1.12), (1.0, 12, .07, 1.0)), move, (K, K, L), .028, .015, .15)
    hair(M, K, line=1.04, side=1.58, temple=.06); return meta

WHO = dict(woodworker=woodworker, wontiams=wontiams, nosea=nosea, lessissey=lessissey, squirrel0=squirrel0, squirrel1=squirrel1, squirrel2=squirrel2, squirrel3=squirrel3, gallaghim=gallaghim, freeze=freeze)
def build(*names):
    import outfits
    os.makedirs(OUT_DIR, exist_ok=True)
    for n in names or WHO:
        print(n); PARTS.clear(); meta = WHO[n](); outfits.dress(n); json.dump(dict(meta=meta, **PARTS), open(os.path.join(OUT_DIR, n + '.json'), 'w'), separators=(',', ':')); print(n, os.path.getsize(os.path.join(OUT_DIR, n + '.json')) // 1024, 'KB')
if __name__ == '__main__':
    import sys; build(*[a for a in sys.argv[1:] if a in WHO])
