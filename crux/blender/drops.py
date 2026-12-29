"""What waits under the iPhone game's tall walls: the surrounds of the foam pit, the airbag and the pool, and the duck. Whatever moves (foam, skin, water) is
made by the game itself: Core/Landing.swift. Run with: GYM_CLOTHS=<folder of Poly Haven surfaces> python blender/drops.py
x runs along the wall the way a climber faces it, z out from the back of it. The walkway is the first metre; the landing is all the rest."""
import multiprocessing as mp, time
import fitkit
from fitkit import *
Prints.SIZE, Prints.TALL = 2048, 512; fitkit.PRINTS.__init__(); PRINTS = fitkit.PRINTS
BASE, DECK, RIM = .6, 1.5, .3; Z0 = BASE + DECK
KINDS = dict(pit=((5, 7, 9), 6., .66), bag=((6, 8, 10), 7., 1.05), pool=((6, 8, 10), 8., .62))
NAVY, BLACK, STEEL = '#27405f', '#1b1d20', '#c4c8cc'

def paint_drops():
    # the airbag's top: broad stripes and a target, drawn in metres so that a wider bag shows more of it
    k = 200; W, H = 9 * k, 5 * k; im = Image.new('RGB', (W, H), '#d8542a'); d = ImageDraw.Draw(im)
    for i in range(-4, 5):
        if i % 2: d.rectangle((W / 2 + (i - .5) * k, 0, W / 2 + (i + .5) * k - 1, H), fill='#c9461f')
    for r, w in ((2.0, .13), (1.36, .13), (.72, .13)): d.ellipse((W / 2 - r * k, H / 2 - r * k, W / 2 + r * k, H / 2 + r * k), outline='#f6ead2', width=int(w * k))
    d.ellipse((W / 2 - .24 * k, H / 2 - .24 * k, W / 2 + .24 * k, H / 2 + .24 * k), fill='#f6ead2'); a = np.asarray(im).astype(float)
    x = np.arange(W) / k - 4.5; seam = np.abs((x + .5) % 1 - .0); seam = np.minimum(seam, 1 - seam); shade = 1 - .42 * np.exp(-(seam / .012) ** 2) - .1 * np.exp(-(seam / .07) ** 2); a *= shade[None, :, None]; a *= 1 + fuzz(1024, 71, (6, 6, .025))[(np.arange(H) % 1024)][:, np.arange(W) % 1024][..., None]
    save('d_bag', Image.fromarray(np.clip(a, 0, 255).astype('u1')), 1800)
    # the bottom of the pool: small tiles, and light coming through the ripples
    n = 1024; y, x = np.mgrid[0:n, 0:n] / n; m = 16; u, v = (x * m) % 1, (y * m) % 1; e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)); joint = np.clip((e - .03) / .04, 0, 1); r = np.random.default_rng(6); each = r.uniform(.88, 1.06, (m, m))[(y * m).astype(int), (x * m).astype(int)]
    pts = r.uniform(0, 1, (26, 2)); q = np.full((n, n), 9.); s = np.full((n, n), 9.); wx, wy = x + .02 * np.sin(6.283 * (2 * y + .3)), y + .02 * np.sin(6.283 * (2 * x + .1))
    for px, py in pts: dx, dy = np.abs((wx - px + .5) % 1 - .5), np.abs((wy - py + .5) % 1 - .5); t = np.hypot(dx, dy); s = np.where(t < q, q, np.minimum(s, t)); q = np.minimum(q, t)
    web = np.exp(-(s - q) / .016) * .9 + np.exp(-(s - q) / .06) * .35
    a = np.array([22, 128, 146.])[None, None] * (each * (.72 + .28 * joint))[..., None] * .8 + web[..., None] * np.array([92, 104, 92.]); save('d_pool', Image.fromarray(np.clip(a, 0, 255).astype('u1')), 1024)
    # sandstone: grains, a few pits and faint beds. The colour comes from the game
    h = fuzz(1024, 81, (1, .8, .5), (3, 3, .7), (14, 6, .9), (60, 9, .8)); r = np.random.default_rng(8); y, x = np.mgrid[0:1024, 0:1024]
    for px, py, s in zip(r.integers(0, 1024, 150), r.integers(0, 1024, 150), r.uniform(3, 11, 150)):
        X = (np.arange(px - 40, px + 40)) % 1024; Y = (np.arange(py - 40, py + 40)) % 1024; q = np.hypot(*np.meshgrid(np.arange(-40, 40), np.arange(-40, 40) * 1.5)); h[np.ix_(Y, X)] -= 3.4 * np.exp(-(q / s) ** 2)
    save('d_rock', Image.fromarray(np.clip(214 + h * 11, 60, 255).astype('u1')).convert('RGB'), 1024); save('d_rock_n', bumps(h, .16), 1024)
    surface('print', 1, .55, tex='d_print')

def shown(d, w, h, im): pass
def surround(b, W, D, e, c, trim):
    """padded blocks all the way round, laced to each other"""
    def run(a, z, n): return [(a + (z - a) * i / n + .006, a + (z - a) * (i + 1) / n - .006) for i in range(n)]
    n = max(2, round((W - 1) / 1.6)); m = max(2, round((D - DECK) / 1.6)); Z1 = BASE + D
    def pad(x0, z0, x1, z1, k): b.cushion('hide', x0, .0, z0, x1, e, z1, c, puff=.02, r=.045, n=12, creases=.0025, seed=k)
    for k, (p, q) in enumerate(run(1, W, n)): pad(p, Z1 - RIM, q, Z1 - .012, k); pad(p, Z0 + .012, q, Z0 + RIM * .72, k + 20)
    for k, (p, q) in enumerate(run(Z0 + RIM * .72, Z1 - RIM, m)): pad(1.006, p, 1 + RIM, q, k + 40); pad(W - RIM, p, W - .006, q, k + 60)
    # webbing straps over the joins
    if not b.far:
        for p, q in run(1, W, n)[1:]: b.tube('canvas', [(p - .006, .1, Z1 + .006), (p - .006, e - .06, Z1 + .008), (p - .006, e + .006, Z1 - .05), (p - .006, e + .008, Z1 - RIM + .05), (p - .006, e - .08, Z1 - RIM - .004)], .02, trim, flat=(.05, .004), up=(1, 0, 0), smooth=4)
def ladder(b, x, z, e):
    """grab rails over the edge, with treads between them"""
    for s in (-.24, .24):
        b.tube('chrome', [(x + s, e - .5, z - RIM - .14), (x + s, e + .42, z - RIM - .12), (x + s, e + .74, z - RIM + .06), (x + s, e + .74, z - .04), (x + s, e + .42, z + .13), (x + s, .012, z + .17)], .021, n=14, smooth=8); b.lathe('chrome', [(.0, 0), (.05, 0), (.05, .006), (.024, .016)], n=18) if False else None
        with b.at(x + s, 0, z + .17): b.lathe('chrome', [(.055, 0), (.055, .007), (.024, .018), (.022, .03)], n=20)
    for y in (.2, .41): b.box('stone', x - .235, y - .017, z + .05, x + .235, y + .017, z + .19, r=.008, seg=2)
def ring(b, x, y, z):
    """a lifebuoy hung on the side"""
    def f(A, B): return np.stack([(.2 + .058 * np.cos(B)) * np.cos(A), (.2 + .058 * np.cos(B)) * np.sin(A), .05 * np.sin(B)], -1)
    with b.at(x, y, z):
        q = math.pi / 2
        for k in range(4):
            a = k * q; b.skin('gloss', f, (a + .26, a + q - .26, 14), (0, 6.283, 14), '#d8452a', around=True); b.skin('gloss', f, (a - .26, a + .26, 8), (0, 6.283, 14), '#f4efe2', around=True)
            if not b.far: t = np.linspace(a, a + q, 7); s = .268 + .035 * np.sin((t - a) * 2) ; b.tube('canvas', np.stack([s * np.cos(t), s * np.sin(t), t * 0 + .012], 1), .006, '#efe6cf', n=6, smooth=2)
def pit(b, W, D, e):
    surround(b, W, D, e, '#b3431f', NAVY); b.box('rubber', 1 + RIM * .6, .02, Z0 + RIM * .4, W - RIM * .6, .12, BASE + D - RIM * .6, '#241a12', cell=.6, skip='-y')
    b.sign('pit', 2.3, .4, words('FOAM PIT', tall=.86, fit=.96), dots=360, at=((1 + W) / 2, e * .5, BASE + D + .012), mat='sticker')
def bag(b, W, D, e):
    # the fan that keeps it up, on the deck, and the hose from it
    x, z, y = W - .42, Z0 - .5, .34
    b.box('plastic', x - .24, y + .03, z - .2, x + .24, y + .47, z + .2, '#e2a72c', r=.035, seg=4); [b.box('rubber', x + s * .17 - .03, y, z - .17, x + s * .17 + .03, y + .035, z + .17, BLACK, r=.006) for s in (-1, 1)]
    with b.at(x, y + .25, z + .2, pitch=math.pi / 2): b.lathe('rubber', [(.155, -.01), (.155, .02), (.14, .035), (.135, .3)], '#22262b', n=30); [b.lathe('rubber', [(.139, .05 + .05 * k), (.15, .062 + .05 * k), (.139, .075 + .05 * k)], '#2d3238', n=30) for k in range(5)] if not b.far else None
    with b.at(x, y + .25, z - .2, yaw=math.pi):
        b.lathe('rubber', [(.001, 0)] * 0 or [(.16, 0), (.16, .001)], n=8) if False else None
        with b.at(0, 0, .002, pitch=math.pi / 2): b.lathe('plastic', [(.0, 0), (.165, 0), (.165, .012), (.15, .016)], '#15181c', n=32)
        for r in (.03, .06, .09, .12, .15): b.tube('metal', [(r * math.cos(t), r * math.sin(t), .018) for t in np.linspace(0, 6.283, 25)[:-1]], .0028, STEEL, n=5, smooth=1, closed=True)
        for k in range(4): t = k * math.pi / 4; b.rod('metal', (-.158 * math.cos(t), -.158 * math.sin(t), .02), (.158 * math.cos(t), .158 * math.sin(t), .02), .003, STEEL, n=6)
    b.tube('rubber', [(x - .1, y + .47, z), (x - .08, y + .54, z), (x + .08, y + .54, z), (x + .1, y + .47, z)], .013, BLACK, n=9)
    # straps and ground anchors along the front
    n = max(2, round((W - 1) / 2))
    for k in range(n + 1):
        q = 1.2 + (W - 1.4) * k / n; b.tube('canvas', [(q, .74, BASE + D - .03), (q, .62, BASE + D - .004), (q, .52, BASE + D - .022), (q, .4, BASE + D - .062), (q, .2, BASE + D - .118), (q, .02, BASE + D - .035)], .02, '#f2e6cc', flat=(.06, .005), up=(1, 0, 0), smooth=3); b.box('metal', q - .045, 0, BASE + D - .055, q + .045, .014, BASE + D - .005, STEEL, r=.004)
def pool(b, W, D, e):
    Z1, h, blue = BASE + D, e - .05, '#5fc3c4'; T = lambda x0, z0, x1, z1: b.box('tile', x0, 0, z0, x1, h, z1, blue, r=.004, cell=.4, skip='-y+y')
    T(1, Z1 - RIM, W, Z1 - .03); T(1, Z0 + .01, W, Z0 + RIM * .5); T(1, Z0 + RIM * .5, 1 + RIM, Z1 - RIM); T(W - RIM, Z0 + RIM * .5, W, Z1 - RIM)
    # a darker band at the waterline, then coping stones
    for x0, z0, x1, z1 in ((1.002, Z1 - .031, W - .002, Z1 - .024),): b.box('tile', x0, h - .11, z0, x1, h, z1, '#1e6f80', r=.002, cell=.4)
    def stones(x0, z0, x1, z1, long):
        L = (x1 - x0) if long else (z1 - z0); n = max(1, round(L / .8))
        for k in range(n): p, q = L * k / n + .003, L * (k + 1) / n - .003; b.box('stone', *((x0 + p, h, z0, x0 + q, e + .012, z1) if long else (x0, h, z0 + p, x1, e + .012, z0 + q)), r=.02, seg=3)
    stones(.97, Z1 - RIM - .04, W, Z1, True); stones(.97, Z0, W, Z0 + RIM * .5 + .03, True); stones(.97, Z0 + RIM * .5 + .03, 1 + RIM + .03, Z1 - RIM - .04, False); stones(W - RIM - .03, Z0 + RIM * .5 + .03, W, Z1 - RIM - .04, False)
    ladder(b, W - .85, Z1, e); ring(b, 1.55, .3, Z1 + .03)
    b.sign('pool', 2.5, .2, words('DEEP WATER  ·  CANNONBALLS WELCOME', tall=.8, fit=.97), dots=390, at=((1.9 + W - 1.2) / 2, e * .44, Z1 - .012), mat='sticker')
def duck(b):
    """a rubber duck, rather larger than life, sat at the waterline"""
    Y, O = '#f3c21f', '#e8721f'
    def blob(m, x, y, z, rx, ry, rz, c, tail=0., a=22, k=26):
        def f(A, B): p = np.stack([np.sin(A) * np.cos(B) * rx, np.cos(A) * ry, np.sin(A) * np.sin(B) * rz], -1); t = np.clip(-p[..., 2] / rz, 0, 1); p[..., 1] += tail * t ** 3; p[..., 0] *= 1 - .45 * (tail > 0) * t ** 2; return p + (x, y, z)
        b.skin(m, f, (.02, 3.12, a), (0, 6.283, k), c, around=True)
    blob('gloss', 0, .06, 0, .145, .11, .19, Y, tail=.11, a=30, k=34); blob('gloss', 0, .245, .1, .098, .094, .098, Y); blob('gloss', 0, .3, .07, .03, .035, .05, Y, a=10, k=12)
    for s in (-1, 1):
        with b.at(s * .135, .09, -.03, yaw=s * -.12, pitch=.18): blob('gloss', 0, 0, 0, .035, .066, .11, '#f0b915', tail=.05, a=16, k=18)
        blob('gloss', s * .052, .272, .172, .018, .023, .014, '#f7f4ea', a=10, k=14); blob('gloss', s * .055, .274, .183, .0095, .013, .007, '#14110f', a=8, k=10)
    def bill(A, B): w = np.sin(A); return np.stack([.052 * w * np.cos(B) , .232 + .012 * np.cos(A) + .018 * np.clip(np.sin(B), 0, 1) ** 2 * w, .175 + .062 * w * np.sin(B)], -1)
    b.skin('gloss', bill, (.02, 3.12, 10), (0, 6.283, 22), O, around=True); b.skin('gloss', lambda A, B: bill(A, B) * (.86, 1, 1) - (0, .017, .006), (.02, 3.12, 8), (0, 6.283, 18), '#cf5f16', around=True)

def projector(b):
    """hung out over the mats on two arms from the top of the wall. x from the middle, y from the top of the panel, z from its face"""
    y, z = .3, 2.3
    for s in (-1, 1):
        x = s * .27; b.box('metal', x - .024, -.02, -.16, x + .024, y + .04, -.112, BLACK, r=.004); b.box('metal', x - .05, -.02, -.112, x + .05, .16, -.1, BLACK, r=.003)
        b.box('metal', x - .02, y - .02, -.16, x + .02, y + .02, z + .16, BLACK, r=.004); b.rod('metal', (x, .1, -.13), (x, y - .01, .42), .011, BLACK, n=10)
    for k, q in enumerate((.35, 1.15, z - .16, z + .1)): b.box('metal', -.27, y - .012, q - .014, .27, y + .012, q + .014, BLACK, r=.003)
    with b.at(0, y - .17, z, pitch=.62):
        b.box('plastic', -.31, -.095, -.23, .31, .095, .23, '#eceae4', r=.035, seg=5); b.box('plastic', -.312, -.012, -.2, .312, -.004, .2, '#9a9c9d', r=.002); b.box('metal', -.13, .095, -.06, .13, .135, .06, BLACK, r=.006)
        for s in (-1, 1): b.box('metal', s * .11 - .012, .13, -.02, s * .11 + .012, .175, .02, BLACK, r=.003)
        if not b.far:
            for k in range(9): [b.box('plastic', s * .311 - .002, -.06 + .0, -.15 + k * .032, s * .311 + .002, .06, -.138 + k * .032, '#35383c', r=.001) for s in (-1, 1)]
            for k in range(7): b.box('plastic', .02 + k * .034, -.05, .229, .04 + k * .034, .05, .232, '#35383c', r=.001)
            b.box('gloss', -.25, .04, -.232, -.24, .05, -.2295, '#35d07f', r=.001)
        with b.at(-.13, 0, -.23, yaw=math.pi):
            with b.at(0, 0, 0, pitch=math.pi / 2):
                b.lathe('plastic', [(0, 0), (.098, 0), (.098, .012), (.088, .02), (.088, .06), (.092, .066), (.092, .082), (.076, .086), (.072, .05)], '#17191c', 40)
                b.lathe('chrome', [(.0925, .069), (.0935, .072), (.0925, .075)], STEEL, 40); b.lathe('gloss', [(.0, .072), (.03, .069), (.058, .06), (.072, .048)], '#4a63c8', 34)
    # its cable, looped along one arm
    b.tube('rubber', [(.1, y - .1, z + .16), (.2, y - .02, z + .2), (.262, y + .028, z + .02), (.27, y + .03, 1.6), (.262, y + .026, .8), (.27, y + .03, .1), (.27, y - .04, -.172), (.27, -.2, -.172)], .009, BLACK, n=8, smooth=8)
    for q in (.5, 1.3, 2.0): b.box('plastic', .243, y - .024, q - .006, .297, y + .042, q + .006, '#101214', r=.002)

def make(job):
    kind, W, D, e, far = job; b = Build(far); b.shade = True
    if kind == 'duck': duck(b)
    elif kind == 'projector': projector(b)
    else: dict(pit=pit, bag=bag, pool=pool)[kind](b, W, D - BASE, e)
    return finish(b)
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); t0 = time.time(); pictures(False); paint_drops()
    for k, w, h, d in (('pit', 2.3 * 360, .4 * 360, words('FOAM PIT', tall=.86, fit=.96)), ('pool', 2.5 * 390, .2 * 390, words('DEEP WATER  ·  CANNONBALLS WELCOME', tall=.8, fit=.97))): PRINTS.add(k, w, h, d)
    fitkit.OWN.update(m for m in MATS if m not in ('print', 'sticker')); names = [('drop_%s_%d' % (k, w), (k, w, d, e)) for k, (ws, d, e) in KINDS.items() for w in ws] + [('duck', ('duck', 0, 0, 0)), ('projector', ('projector', 0, 0, 0))]
    surface('sticker', 1, .5, tex='d_print', cut=True); jobs = [(*q, far) for _, q in names for far in (False, True)]
    with mp.get_context('fork').Pool(3) as p: done = p.map(make, jobs, chunksize=1)
    for k, (n, q) in enumerate(names):
        for a in done[2 * k:2 * k + 2]:
            for m in ('print', 'sticker'):
                if m in a: a['d_' + m] = a.pop(m); MATS['d_' + m] = MATS[m]
        print(n, *write(n, q[1], *done[2 * k:2 * k + 2]))
    a = np.asarray(PRINTS.im).copy(); a[a[..., 3] == 0] = (255, 255, 255, 0); Image.fromarray(a).save(f'{PICS}/d_print.webp', quality=90, method=6); [PACK.materials.__setitem__(n, dict(dict(rough=r, metal=0, alpha=1, color=[1, 1, 1], bump=1, two=False), **q)) for n, r, q in (('d_rock', .93, dict(tex='d_rock', nrm='d_rock_n', bump=1.2)), ('d_foam', .95, {}), ('d_skin', .42, dict(tex='d_bag')), ('d_water', .06, dict(tex='d_pool')))]; PACK.save('drops'); print(round(time.time() - t0, 1), 's')
