"""Small things that turn up on more than one piece of furniture: shoes, karabiners, bags, bottles, books, clothes."""
from fitkit import *
TEAL, RUST, GOLD, CREAM, INK, SAGE, NAVY, BRICK, SKY, PLUM = '#1f6f6b', '#c8552b', '#e0a13a', '#efe6d3', '#23262b', '#7d9a7c', '#2b4668', '#a8432f', '#5b93b8', '#71466f'
BLACK, STEEL, WHITE, BRASS = '#1b1d20', '#c4c8cc', '#f1efe9', '#d9a657'
HUES = [RUST, TEAL, GOLD, NAVY, SAGE, SKY, BRICK, PLUM]
ease = lambda x, p: np.interp(x, [a for a, _ in p], [b for _, b in p])
def soft(x, p):
    """through the points without corners"""
    X, Y = np.array(p, float).T; x = np.clip(x, X[0], X[-1]); k = np.clip(np.searchsorted(X, x, 'right') - 1, 0, len(X) - 2); d = np.gradient(Y, X); h = X[k + 1] - X[k]; t = (x - X[k]) / h; return Y[k] * (1 + 2 * t) * (1 - t) ** 2 + d[k] * h * t * (1 - t) ** 2 + Y[k + 1] * t * t * (3 - 2 * t) + d[k + 1] * h * t * t * (t - 1)

def shoe(b, x, y, z, yaw=0, c=RUST, c2=CREAM, side=1, k=1., pitch=0, laces=False, roll=0, plain=False):
    """a climbing shoe, toe towards +z: suede, a rubber sole and rand, a rubber toe, two straps and a loop at the heel"""
    def f(t, th, off=0.):
        w = soft(t, [(0, 0), (.025, .017), (.1, .0275), (.3, .031), (.5, .0365), (.66, .0425), (.8, .038), (.92, .0235), (.98, .012), (1, 0)]) + off; lo = soft(t, [(0, .034), (.03, .012), (.12, .003), (.4, .0135), (.68, .004), (.9, .0015), (1, .008)]) - off; hi = soft(t, [(0, .045), (.03, .075), (.1, .09), (.26, .098), (.42, .083), (.6, .06), (.78, .043), (.92, .031), (1, .012)]) + off
        c0, s0 = np.cos(th), np.sin(th); mid, h = (lo + hi) / 2, (hi - lo) / 2; up = np.clip(s0, 0, 1); X = side * soft(t, [(0, 0), (.4, -.003), (.7, .001), (1, .0165)]) + w * np.sign(c0) * np.abs(c0) ** .72 * (1 - up * .28 * np.clip(1.4 - t * 1.6, 0, 1)); return np.stack([X, mid + h * np.sign(s0) * np.abs(s0) ** np.where(s0 < 0, .55, 1.05), (t - .5) * .255], -1)
    P = np.pi; m = (9, 9) if b.far else (10, 12) if plain else (18, 20)
    with b.at(x, y, z, yaw=yaw, pitch=pitch, roll=roll, k=k):
        b.skin('suede', f, (0, 1, m[0]), (0, 2 * P, m[1]), c, around=True); b.skin('rubber', lambda t, q: f(t, q, .0016), (0, 1, m[0]), (-P - (.02 if plain or b.far else .3), .02 if plain or b.far else .3, m[1] * .8), '#2a2b2e', mid=(0, .035, 0))
        if b.far: b.skin('rubber', lambda t, q: f(t, q, .002), (.76, 1, 4), (.1, P - .1, 5), '#2a2b2e', mid=(0, .035, 0)); return
        b.skin('rubber', lambda t, q: f(t, q, .002), (.79, 1, 6), (.1, P - .1, 9), '#303134', mid=(0, .035, 0)); None if plain else b.skin('rubber', lambda t, q: f(t, q, .0018), (0, .12, 5), (.1, P - .1, 9), '#303134', mid=(0, .035, 0))
        v = 11 if plain else 19; a = np.linspace(0, 2 * P, v)[:-1]; ring = np.stack([.0235 * np.cos(a), .096 + .004 * np.sin(a) - .010 * (np.sin(a) > .5) * np.sin(a), -.0715 + .043 * np.sin(a)], 1); b.tube('fleece', ring, .0052, c2, n=4 if plain else 6, smooth=1, closed=True)
        b.add('jersey', np.vstack([ring - (0, .004, 0), [(0, .086, -.07)]]), [(0, 1, 0)] * v, [(j, (j + 1) % (v - 1), v - 1) for j in range(v - 1)], np.zeros((v, 2)), '#191614')
        if laces:
            for j in range(5): t = .46 + j * .062; q = f(np.array([t, t + .03]), np.array([P * .3, P * .7]), .0035); r = f(np.array([t, t + .03]), np.array([P * .7, P * .3]), .004); b.tube('canvas', [q[0], (q[0] + q[1]) / 2 + (0, .002, 0), q[1]], .0021, c2, n=5, smooth=3); b.tube('canvas', [r[0], (r[0] + r[1]) / 2 + (0, .002, 0), r[1]], .0021, c2, n=5, smooth=3)
        else:
            for t0, t1, a0, a1 in ((.47, .575, .06, .93), (.63, .715, .07, .94)): b.skin('canvas', lambda t, q: f(t, q, .0028), (t0, t1, 1 if plain else 3), (P * a0, P * a1, 6 if plain else 9), c2, mid=(0, .02, 0)); None if plain else b.skin('plastic', lambda t, q: f(t, q, .0042), (t0 + .012, t1 - .012, 3), (P * a0 * 1.5, P * .3, 4), INK, mid=(0, .02, 0))
        for dx in (-.008, .008): b.tube('canvas', [(dx, .083, -.122), (dx * 1.2, .104, -.137), (dx, .11, -.119), (dx, .095, -.113)], .0026, c2, n=4 if plain else 5, smooth=1 if plain else 3)
def pair(b, x, y, z, yaw=0, c=RUST, c2=CREAM, gap=.05, **k):
    with b.at(x, y, z, yaw=yaw): shoe(b, -gap, 0, 0, .05, c, c2, 1, **k); shoe(b, gap, 0, .006, -.04, c, c2, -1, **k)
def krab(b, x, y, z, yaw=0, c=STEEL, gate=STEEL, k=1., pitch=0, roll=0):
    """a karabiner, 10 cm tall, hanging by its top"""
    with b.at(x, y, z, yaw=yaw, pitch=pitch, roll=roll, k=k):
        b.tube('chrome', [(-.024, -.018, 0), (-.012, -.003, 0), (.006, -.001, 0), (.022, -.012, 0), (.029, -.03, 0), (.027, -.06, 0), (.021, -.085, 0), (.006, -.0985, 0), (-.012, -.098, 0), (-.024, -.086, 0)], .0052, c, n=8, smooth=3)
        b.tube('chrome', [(-.024, -.018, 0), (-.0265, -.05, 0), (-.024, -.086, 0)], .0036, gate, n=7, smooth=2)
def draw(b, x, y, z, c=RUST, k1=STEEL, k2=STEEL, yaw=0): krab(b, x, y, z, yaw, k1); b.tube('canvas', [(x, y - .088, z), (x, y - .17, z)], .001, c, flat=(.017, .006), up=(math.sin(yaw), 0, math.cos(yaw)), smooth=1) if not b.far else b.box('canvas', x - .008, y - .17, z - .003, x + .008, y - .088, z + .003, c); krab(b, x, y - .16, z, yaw, k2)
def bottle(b, x, y, z, c=TEAL, h=.24, r=.036, cap=BLACK, mat='metal'):
    with b.at(x, y, z): b.lathe(mat, [(0, 0), (r * .94, 0), (r, .006), (r, h * .74), (r * .86, h * .82), (r * .52, h * .87), (r * .52, h * .9), (0, h * .9)], c, 20); b.lathe('plastic', [(r * .6, h * .885), (r * .6, h * .99), (r * .5, h), (0, h)], cap, 14); None if b.far else b.tube('plastic', [(r * .45, h * .97, 0), (r * .5, h * 1.13, 0), (-r * .5, h * 1.13, 0), (-r * .45, h * .97, 0)], .004, cap, n=6, smooth=4)
def mug(b, x, y, z, c=WHITE, yaw=0, k=1., drink='#4a2a18'):
    with b.at(x, y, z, yaw=yaw, k=k):
        b.lathe('gloss', [(0, 0), (.032, 0), (.037, .006), (.041, .086), (.042, .09), (.039, .09), (.036, .07), (0, .07)], c, 22); b.lathe('gloss', [(0, .078), (.038, .078)], drink, 16)
        if not b.far: b.tube('gloss', [(.038, .074, 0), (.062, .072, 0), (.067, .045, 0), (.055, .022, 0), (.036, .02, 0)], .0055, c, n=7, smooth=4)
def cup(b, x, y, z, c=CREAM, k=1.):
    with b.at(x, y, z, k=k): b.lathe('card', [(0, 0), (.028, 0), (.039, .105)], c, 18); b.lathe('plastic', [(.041, .104), (.042, .112), (.037, .114), (.036, .122), (0, .12)], WHITE, 18); b.lathe('card', [(.0312, .03), (.0365, .078)], '#a9794a', 18)
def jar(b, x, y, z, r, h, c, lid='maple', fill=None):
    with b.at(x, y, z): b.lathe('glass', [(0, 0), (r, 0), (r, h)], '#ffffff', 18); b.lathe('gloss' if fill else 'glass', [(0, .003), (r * .93, .003), (r * .93, h * .72), (0, h * .76)], c, 14); b.lathe(lid, [(0, h), (r * 1.04, h), (r * 1.04, h + .014), (0, h + .014)], '#ffffff', 16)
def books(b, x0, x1, y, z, seed=0, tall=.27, deep=.2, lean=True):
    """a row of them along a shelf, spines towards you"""
    r = np.random.default_rng(seed); x = x0
    while x < x1 - .03:
        w, h, d = r.uniform(.016, .042), tall * r.uniform(.68, 1), deep * r.uniform(.8, 1); c = light(HUES[r.integers(8)]) * r.uniform(.6, 1.25) if r.random() < .78 else light('#e5dcc6') * r.uniform(.7, 1); w = min(w, x1 - x); tilt = -.16 if lean and r.random() < .08 and x > x0 + .05 else 0
        with b.at(x + (h * .16 if tilt else 0), y, z, roll=-tilt):
            if b.far: b.box('jersey', 0, 0, -d, w, h, 0, c, cell=1)
            else:
                b.box('card', .002, .003, -d + .002, w - .002, h - .004, -.004, '#efe4cb', cell=1, r=0); b.box('jersey', 0, 0, -d, .0022, h, 0, c, r=.0008, cell=1); b.box('jersey', w - .0022, 0, -d, w, h, 0, c, r=.0008, cell=1); b.box('jersey', 0, 0, -.004, w, h, .0012, c, r=.0011, cell=1)
                if w > .02 and r.random() < .75: k = r.integers(6); b.sign(f'spine{k}', w * .8, h * .62, spine(k), dots=420, mat='sticker', at=(w / 2, h * .52, .0016))
        x += w + .0012 + (h * .16 if tilt else 0)
def spine(k):
    T = ['FIRST ASCENTS', 'GRIT & GLORY', 'HIGH PLACES', 'BETA', 'ROPE WORK', 'SOFT ROCK'][k]
    def f(d, w, h, im): q = Image.new('RGBA', (h, w), (0, 0, 0, 0)); e = ImageDraw.Draw(q); s = w * .62; e.text((h * .5, w * .5), T, font=FONT('Bold', min(s, h / len(T) * 1.45)), fill='#f6ecd6', anchor='mm'); im.paste(q.rotate(-90, expand=True)); d.rectangle((w * .08, h * .02, w * .92, h * .032), fill='#f6ecd6'); d.rectangle((w * .08, h * .966, w * .92, h * .98), fill='#f6ecd6')
    return f
def rucksack(b, x, y, z, c=TEAL, c2=None, yaw=0, k=1.):
    """sat up against something, back to -z: a body, a lid, a front pocket, straps, buckles and a loop"""
    c2 = c2 if c2 is not None else light(c) * .55
    with b.at(x, y, z, yaw=yaw, k=k):
        b.cushion('canvas', -.14, 0, -.085, .14, .4, .085, c, puff=.028, r=.06, n=9, creases=.006, seed=1); b.cushion('canvas', -.105, .035, .075, .105, .21, .125, c2, puff=.016, r=.03, n=7, creases=.003, seed=2); b.cushion('canvas', -.135, .355, -.09, .135, .435, .105, c2, puff=.02, r=.035, n=7, creases=.004, seed=3)
        if b.far: return
        for dx in (-.075, .075): b.tube('canvas', [(dx, .4, .108), (dx, .33, .118), (dx, .25, .117), (dx, .2, .132), (dx, .06, .137)], .001, INK, flat=(.018, .003), up=(0, 0, 1), smooth=4); b.box('plastic', dx - .014, .272, .114, dx + .014, .3, .126, BLACK, r=.003)
        b.tube('canvas', [(-.03, .43, -.06), (-.03, .468, -.07), (.03, .468, -.07), (.03, .43, -.06)], .005, INK, n=6, smooth=4)
        for dx in (-.08, .08): b.tube('canvas', [(dx, .37, -.088), (dx * 1.1, .33, -.125), (dx * 1.25, .2, -.13), (dx * 1.35, .07, -.095)], .001, INK, flat=(.05, .012), up=(0, 0, 1), smooth=4)
        b.tube('plastic', [(-.085, .197, .121), (0, .203, .131), (.085, .197, .121)], .0022, INK, n=5, smooth=4); krab(b, .1, .2, .13, 1.2, GOLD, k=.7)
def helmet(b, x, y, z, c=RUST, yaw=0, k=1.):
    with b.at(x, y, z, yaw=yaw, k=k):
        def f(t, a, o=0.): r = np.cos(t) ** .72; return np.stack([(.1 + o) * r * np.sin(a), .03 + (.115 + o) * np.sin(t) ** .95, (.13 + o) * r * np.cos(a) * (1 + .05 * np.cos(a))], -1)
        b.skin('plastic', f, (0, 1.5707, 10), (0, 2 * np.pi, 26), c, around=True); 
        if b.far: return
        a = np.linspace(0, 2 * np.pi, 27)[:-1]; b.tube('rubber', f(np.zeros(26), a) + (0, -.002, 0), .0055, INK, n=6, smooth=1, closed=True)
        for s in (-1, 1):
            for j in range(3): t0, a0 = .62 + .16 * (j == 1), s * (.42 + j * .72); b.skin('plastic', lambda t, a: f(t, a, .0012), (t0 - .12, t0 + .16, 4), (a0 - .16, a0 + .16, 4), '#17181b', mid=(0, 0, 0))
        for s in (-1, 1): b.tube('canvas', [(s * .096, .03, .05), (s * .07, -.05, .045), (0, -.075, .05)], .001, INK, flat=(.015, .002), up=(1, 0, 0), smooth=4)
def rope(b, x, y, z, c=RUST, c2=CREAM, r=.17, yaw=0, turns=8, pitch=0, layers=2):
    """coiled flat like a snail, one layer on another, with the end left loose"""
    with b.at(x, y, z, yaw=yaw, pitch=pitch):
        for l in range(layers):
            n = 13 if not b.far else 8; m = turns if not b.far else 4; t = np.linspace(0, 1, n * m); a = t * m * 6.283 * (1 - 2 * (l % 2)) + l; q = r * (.2 + .8 * t) - l * .006; w = b.r.uniform(-.002, .002, len(t)); stripe = (np.arange(len(t)) % 9 < 2)[:, None]; k = np.where(stripe, light(c2), light(c)); b.tube('canvas', np.stack([q * np.cos(a) + w, np.full(len(t), .006 + l * .0112) + np.abs(w), q * np.sin(a)], 1), .0062 if not b.far else .012, k, n=5, smooth=1)
        if not b.far: b.tube('canvas', [(r * .95, .008, 0), (r * 1.15, .0065, .05), (r * 1.1, .0065, .13), (r * 1.3, .0065, .17)], .006, c, n=5, smooth=4)
def tee(b, x, y, z, c=RUST, yaw=0, hood=False, k=1., art=None, hang=True, long=False):
    """on a hanger, seen from the front; y is the rail"""
    with b.at(x, y, z, yaw=yaw, k=k):
        if hang: b.tube('metal', [(0, -.05, 0), (0, -.022, 0), (.012, -.012, 0), (.014, .008, 0), (0, .018, 0), (-.012, .008, 0)], .0021, STEEL, n=5, smooth=3); b.tube('maple', [(-.19, -.115, 0), (-.1, -.076, 0), (0, -.05, 0), (.1, -.076, 0), (.19, -.115, 0)], .001, '#ffffff', flat=(.012, .02), up=(0, 0, 1), smooth=3)
        mat = 'fleece' if hood else 'jersey'
        def body(t, a):
            w = soft(t, [(0, .235), (.3, .225), (.7, .225), (.86, .222), (.955, .15), (1, .085)]); d = soft(t, [(0, .034), (.5, .03), (.86, .036), (1, .03)]); yy = -.72 + t * .655 - .012 * (np.cos(a) ** 2) * (t < .2); wob = .006 * np.sin(a * 9 + 3) * (1 - t) + .004 * np.sin(a * 5 + t * 9); return np.stack([w * np.cos(a), yy, (d + wob) * np.sin(a)], -1)
        b.skin(mat, body, (0, 1, 12), (0, 2 * np.pi, 26), c, around=True, closed=(True, False))
        for s in (-1, 1):
            L = .56 if long or hood else .2; P = [np.array(q) for q in ((s * .165, -.125, 0), (s * .235, -.17, 0), (s * (.255 + L * .16), -.17 - L * .55, .004), (s * (.265 + L * .2), -.17 - L * .95, .01))]; b.tube(mat, P, [.05, .05, .043], c, n=12, smooth=4)
        if not b.far: b.tube(mat, [(.082 * math.cos(a), -.066 + .012 * math.cos(2 * a) - .018 * max(0, math.sin(a)), .03 * math.sin(a)) for a in np.arange(14) / 14 * 6.283], .0065, light(c) * .8, n=6, smooth=1, closed=True)
        if hood: b.cushion(mat, -.1, -.13, -.085, .1, .0, -.012, c, puff=.03, r=.034, seed=4); b.cushion(mat, -.13, -.62, .02, .13, -.46, .052, light(c) * .92, puff=.008, r=.014, creases=.002, n=6)
        if art: b.sign(art[0], .2, .2, art[1], dots=520, mat='sticker', at=(0, -.3, .0405))
def folded(b, x, y, z, c, w=.27, d=.24, h=.038):
    b.cushion('jersey', x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, c, puff=.006, r=.017, n=7, creases=.0018); 
    if not b.far: b.box('jersey', x - w / 2 + .006, y + h * .46, z + d / 2 - .012, x + w / 2 - .006, y + h * .54, z + d / 2 + .0055, light(c) * .55, r=.001)
def screw(b, x, y, z, r=.006, c=STEEL, face='z'):
    if b.far: return
    e = dict(z=(0, 0, .003), y=(0, .003, 0), x=(.003, 0, 0))[face]; b.rod('metal', (x, y, z), (x + e[0], y + e[1], z + e[2]), r, c, n=10, bev=.0012)
def castor(b, x, z, r=.045):
    b.rod('rubber', (x - .013, r, z), (x + .013, r, z), r, '#3a3c40', n=18, bev=.005); b.rod('metal', (x - .0145, r, z), (x + .0145, r, z), r * .55, STEEL, n=12); b.box('metal', x - .021, r, z - .018, x - .017, r * 2.35, z + .02, STEEL, r=.001); b.box('metal', x + .017, r, z - .018, x + .021, r * 2.35, z + .02, STEEL, r=.001); b.box('metal', x - .026, r * 2.25, z - .026, x + .026, r * 2.4, z + .026, STEEL, r=.001)
def laptop(b, x, y, z, yaw=0, key='roster', art=None, c='#b9bdc2'):
    """its screen towards +z"""
    with b.at(x, y, z, yaw=yaw):
        b.box('metal', -.16, 0, -.11, .16, .014, .11, c, r=.005, cell=1)
        with b.at(0, .014, -.112, pitch=-.3): b.box('metal', -.16, 0, -.004, .16, .215, .004, c, r=.004, cell=1); b.box('gloss', -.153, .008, .003, .153, .208, .0046, BLACK, r=.0005, cell=1); b.sign(key, .29, .18, art or roster, dots=520, mat='screen', at=(0, .109, .0052))
        if not b.far:
            b.box('plastic', -.13, .013, -.075, .13, .0146, .022, '#2a2c30', r=.0004, cell=1); b.box('plastic', -.045, .013, .035, .045, .0147, .095, light(c) * .85, r=.0004, cell=1)
            for j in range(5):
                for i in range(12): b.box('plastic', -.126 + i * .0211, .0146, -.071 + j * .0184, -.108 + i * .0211, .0162, -.056 + j * .0184, '#3b3e44', r=0, cell=1, skip='-y')
def roster(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#f4efe4'); d.rectangle((0, 0, w, h * .13), fill='#1f6f6b'); d.text((w * .03, h * .065), 'Today at the wall', font=FONT('Bold', h * .07), fill='#fff', anchor='lm')
    for k in range(7): y = h * (.2 + k * .108); d.rounded_rectangle((w * .03, y, w * .66, y + h * .085), h * .015, fill='#ffffff'); d.ellipse((w * .045, y + h * .013, w * .045 + h * .06, y + h * .073), fill=['#c8552b', '#e0a13a', '#2b4668', '#7d9a7c'][k % 4]); d.rectangle((w * .11, y + h * .03, w * (.28 + .05 * (k * 3 % 4)), y + h * .055), fill='#9a958a'); d.rounded_rectangle((w * .55, y + h * .02, w * .64, y + h * .065), h * .02, fill='#cfe3d6' if k % 3 else '#f3d3c0')
    for k, v in enumerate((.6, .85, .5, .95, .7, .4)): d.rectangle((w * (.71 + k * .045), h * (.62 - v * .36), w * (.74 + k * .045), h * .62), fill='#c8552b' if k == 3 else '#d9cbb0')
    d.text((w * .71, h * .74), '£1,284', font=FONT('ExtraBold', h * .11), fill='#23262b', anchor='lm')
def terminal(b, x, y, z, yaw=0):
    with b.at(x, y, z, yaw=yaw, pitch=0):
        with b.at(0, .03, 0, pitch=.42): b.box('plastic', -.038, -.02, -.08, .038, .012, .08, BLACK, r=.008, cell=1); b.sign('pay', .062, .07, words('£9.50', '#1b1d20', '#e8f1ec', fit=.8, tall=.4), dots=900, mat='screen', at=(0, .0125, -.035), pitch=-np.pi / 2)
        if not b.far:
            with b.at(0, .03, 0, pitch=.42):
                for j in range(4):
                    for i in range(3): b.box('plastic', -.029 + i * .0215, .011, .012 + j * .0155, -.014 + i * .0215, .0142, .023 + j * .0155, ['#d8d8d4', '#d8d8d4', '#d8d8d4'][i] if j < 3 else ['#c23b2e', '#e0a13a', '#3f8f55'][i], r=.001, cell=1)
