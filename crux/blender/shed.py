"""The Local Wall: a steel shed on an industrial estate, seen from inside with its near walls and most of its roof cut away. Built twice, with its roof where it was and with it raised.
Each wall is made in its own measurements: u runs left to right as you face it, y is up and z comes into the room; z = 0 is as far in as anything sticks out. Everything ends up in the phone's own axes.
  python blender/shed.py [name of a wall ...]"""
import multiprocessing as mp, time
import fitkit
from fitkit import *
STEEL, LINER, BLOCK, BAND, ALU, DARK = '#2a5a66', '#e8e5dc', '#e9e5db', '#3b7c80', '#a9aeb2', '#2a2e33'
PAINT = ['#f2cf92', '#e79a55', '#c9603f', '#4e9393', '#2a5a66']           # the mountains on the cladding, back to front
SLOPE, SHEET, BARE = .1, 1.35, 3.4                                         # how the roof rises, where it's cut, and how far the bare steel carries on
Prints.SIZE, Prints.TALL = 2048, 1024; fitkit.PRINTS.__init__(); PRINTS = fitkit.PRINTS
def paint_shed():
    n = 1024; y, x = np.mgrid[0:n, 0:n] / n; row = np.floor(y * 4); u = (x * 2 + .5 * (row % 2)) % 1; v = (y * 4) % 1; e = np.minimum(np.minimum(u, 1 - u) * .45, np.minimum(v, 1 - v) * .225); joint = np.clip((e - .003) / .005, 0, 1); r = np.random.default_rng(4); lift = r.uniform(-1, 1, (4, 3))[row.astype(int), np.floor(x * 2 + .5 * (row % 2)).astype(int) % 2]
    f = fuzz(n, 61, (1.2, 1.2, 1), (3.5, 3.5, .8), (20, 20, .4)); h = joint * (.75 + .03 * lift) + f * .03 * joint; save('h_block_n', bumps(h, 2.2), n); save('h_block', Image.fromarray(np.clip(226 + 5 * lift + f * 4 - 34 * (1 - joint), 0, 255).astype('u1')), 512)
    surface('block', .9, .62, tex='h_block', nrm='h_block_n', bump=.9); surface('print', 1, .55, tex='h_print'); surface('sticker', 1, .5, tex='h_print', cut=True); surface('lamp', 1, 1, tex='f_white', unlit=True, glow=[1., .93, .8]); surface('foam', .3, .95, tex='f_grit', nrm='f_grit_n')

def quad(b, mat, o, u, v, c='#ffffff', cell=.6):
    """a flat piece from the corner o along u and v, facing u x v, its picture running on from one piece to the next"""
    o, u, v = (np.array(q, float) for q in (o, u, v)); lu, lv = np.linalg.norm(u), np.linalg.norm(v)
    if min(lu, lv) < 1e-4: return
    a, d = max(1, math.ceil(lu / cell)), max(1, math.ceil(lv / cell)); s, t = np.meshgrid(np.linspace(0, 1, a + 1), np.linspace(0, 1, d + 1), indexing='ij'); p = (o + s[..., None] * u + t[..., None] * v).reshape(-1, 3); K = np.arange((a + 1) * (d + 1)).reshape(a + 1, d + 1); i = np.stack([K[:-1, :-1], K[1:, :-1], K[1:, 1:], K[:-1, :-1], K[1:, 1:], K[:-1, 1:]], -1)
    b.add(mat, p, np.tile(unit(np.cross(u, v)[None]), (len(p), 1)), i, np.stack([p @ (u / lu), -(p @ (v / lv))], 1) / MATS[mat]['size'], c(p) if callable(c) else c)
def sheeted(b, mat, L, y0, y1, z, holes, c, cell=.6):
    xs = sorted({0, L, *(q for h in holes for q in h[:2])}); ys = sorted({y0, y1, *(q for h in holes for q in h[2:4] if y0 < q < y1)})
    for a, d in zip(xs, xs[1:]):
        for e, f in zip(ys, ys[1:]):
            if not any(h[0] < (a + d) / 2 < h[1] and h[2] < (e + f) / 2 < h[3] for h in holes): quad(b, mat, (a, e, z), (d - a, 0, 0), (0, f - e, 0), c, cell)
RIB = [(0, 0), (.125, 0), (.15, .034), (.222, .034)]
def ribbed(b, L, y0, y1, z, holes, bands):
    """profiled sheet with its ribs upright. bands(u): heights and colours of whatever is painted on it, from the bottom up"""
    P = [(k * .25 + a, h) for k in range(int(L / .25) + 1) for a, h in RIB if k * .25 + a < L - 1e-6] + [(L, 0)]; cut = {q for h in holes for q in h[:2]}
    for q in cut: P.append((q, np.interp(q, *zip(*sorted(P)))))
    P = sorted(set(P)); V, N, I, C = [], [], [], []
    for (a, ha), (d, hd) in zip(P, P[1:]):
        if d - a < 1e-5: continue
        n = unit(np.array([[-(hd - ha), 0, d - a]]))[0]; m = (a + d) / 2; gaps = sorted((h[2], h[3]) for h in holes if h[0] < m < h[1]); spans, at = [], y0
        for e, f in gaps:
            if f <= y0 or e >= y1: continue
            if e > at: spans.append((at, e))
            at = max(at, f)
        if at < y1: spans.append((at, y1))
        A, D = bands(a), bands(d)
        for lo, hi in spans:
            for k, (ta, col) in enumerate(A):
                la, ld = (A[k - 1][0], D[k - 1][0]) if k else (-9, -9); ta_, td = ta, D[k][0]; ea, fa, ed, fd = np.clip([la, ta_, ld, td], lo, hi)
                if fa - ea < 1e-4 and fd - ed < 1e-4: continue
                s = max(1, math.ceil(max(fa - ea, fd - ed) / .9)); t = np.linspace(0, 1, s + 1); o = len(V)
                for q in t: V += [(a, ea + (fa - ea) * q, z + ha), (d, ed + (fd - ed) * q, z + hd)]
                N += [n] * (2 * s + 2); C += [light(col)] * (2 * s + 2); I += [t_ for q in range(s) for t_ in ((o + 2 * q, o + 2 * q + 1, o + 2 * q + 3), (o + 2 * q, o + 2 * q + 3, o + 2 * q + 2))]
    V = np.array(V); b.add('paint', V, N, I, V[:, :2] / .12, np.array(C))
def beam(b, a, d, h, w, up=(0, 1, 0), c=STEEL, t=.014, cell=.8):
    """an I-section from one point to another: h deep along `up`, w wide"""
    a, d, up = (np.array(q, float) for q in (a, d, up)); z = unit((d - a)[None])[0]; y = unit((up - z * (up @ z))[None])[0]
    for s in (-1, 1): o = y * s * (h / 2 - t / 2); b.bar('paint', a + o, d + o, w, t, c, r=.002, up=y, cell=cell)
    b.bar('paint', a, d, t * .7, h - 2 * t, c, r=0, up=y, cell=cell)
def bolts(b, at, out, c='#8c9196', r=.014):
    for p in at: p = np.array(p, float); o = np.array(out, float); b.rod('metal', p, p + o * .012, r, c, 6); b.rod('metal', p + o * .012, p + o * .022, r * .55, c, 8)

# ---------------------------------------------------------------- what's on the walls
def art(kind):
    def f(d, w, h, im):
        F = lambda t, s, y, c, wt='ExtraBold': words(t, c, None, wt, .84, .72)(ImageDraw.Draw(q := Image.new('RGBA', (w, int(h * s * 1.3)), (0, 0, 0, 0))), w, int(h * s * 1.3), q) or im.alpha_composite(q, (0, int(h * y)))
        if kind == 'exit':
            d.rectangle((0, 0, w, h), '#12804a'); k = h / 10; W = '#ffffff'; d.rectangle((k * 1.2, k * 1.5, k * 5.4, k * 8.6), W); d.ellipse((k * 6.6, k * 1.4, k * 8, k * 2.8), W); d.line([(k * 7, k * 3.1), (k * 6, k * 5.4), (k * 7.2, k * 6.6), (k * 6.7, k * 8.6)], W, int(k * .8)); d.line([(k * 6, k * 5.4), (k * 4.6, k * 7), (k * 3.6, k * 6.8)], '#12804a', int(k * .8)); d.line([(k * 6.8, k * 3.7), (k * 8.4, k * 4.8), (k * 9.4, k * 4.2)], W, int(k * .7))
            d.polygon([(k * 12, k * 4), (k * 15, k * 4), (k * 15, k * 2.3), (k * 18.4, k * 5), (k * 15, k * 7.7), (k * 15, k * 6), (k * 12, k * 6)], W); return
        bg, a, c = dict(jam=('#f3b33e', '#20343c', '#c9502f'), setter=('#264f5a', '#f4ead6', '#ee8a4a'), kids=('#e9e2d2', '#2c6d72', '#e0683c'), rules=('#f6f2e8', '#2a2e33', '#c9502f'), topo=('#dfe7e2', '#29424a', '#4e9393'))[kind]; d.rectangle((0, 0, w, h), bg); r = np.random.default_rng(len(kind) * 7)
        if kind == 'jam': [d.ellipse((w * (.5 - q), h * .4 - w * q, w * (.5 + q), h * .4 + w * q), outline=a, width=int(w * .018)) for q in np.arange(.06, .44, .045)]; F('FRIDAY JAM', .13, .74, a); F('every week, six till late', .05, .89, c, 'Medium')
        elif kind == 'setter': [d.polygon([(w * x, h * y), (w * (x + s), h * (y + s * .3)), (w * (x + s * .7), h * (y + s * .8)), (w * (x - s * .2), h * (y + s * .5))], q) for x, y, s, q in ((.2, .08, .22, c), (.55, .2, .26, '#f2cf92'), (.25, .36, .28, '#4e9393'), (.6, .5, .2, c))]; F('NEW SET', .12, .74, a); F('fresh holds on Thursdays', .05, .88, c, 'Medium')
        elif kind == 'kids': [d.pieslice((w * .5 - q * w, h * .56 - q * w, w * .5 + q * w, h * .56 + q * w), 180, 360, k) for q, k in ((.42, a), (.33, '#f2cf92'), (.24, c), (.15, bg))]; F('LITTLE MONKEYS', .1, .68, a); F('Saturday mornings', .06, .84, c, 'Medium')
        elif kind == 'topo':
            for q in range(16): t = np.linspace(0, 6.283, 90); k = (.04 + q * .035) * w; d.line([(w * .46 + k * (1 + .18 * math.sin(2 * s + q * .11) + .1 * math.cos(3 * s - q * .2)) * math.cos(s), h * .4 + k * 1.15 * (1 + .14 * math.cos(3 * s + 1)) * math.sin(s)) for s in t], a if q % 4 == 0 else c, 4 if q % 4 == 0 else 2)
            F('LOCAL CRAGS', .09, .82, a)
        else:
            F('GOOD HABITS', .11, .03, c)
            for q, t in enumerate(('Look up before you walk', 'Fall on your feet, roll back', 'Brush what you chalked', 'Check knots and partners', 'Cheer for strangers')): d.ellipse((w * .09, h * (.215 + q * .15), w * .17, h * (.215 + q * .15) + w * .08), c); words(t, a, None, 'SemiBold', .9, .5)(ImageDraw.Draw(z := Image.new('RGBA', (int(w * .7), int(h * .09)), (0, 0, 0, 0))), *z.size, z); im.alpha_composite(z, (int(w * .21), int(h * (.2 + q * .15))))
    return f
def poster(b, kind, u, y, w=.7, h=1.):
    b.box('paint', u - w / 2 - .02, y - .02, -.055, u + w / 2 + .02, y + h + .02, -.03, '#2b2e31', r=.004); b.sign('p_' + kind, w, h, art(kind), 420, at=(u, y + h / 2, -.0285))
def board(d, w, h, im):
    """the sign by the path: the mountains from the back wall, and the name over them"""
    d.rectangle((0, 0, w, h), '#214a55'); t = np.linspace(0, 1, 60)
    for k, (c, y, s, q) in enumerate((('#f2cf92', .40, .10, 1.7), ('#e79a55', .45, .11, 2.6), ('#c9603f', .52, .09, 3.4), ('#4e9393', .60, .07, 4.1))): d.polygon([(0, h), *((w * u, h * (y - s * (1 - abs(((u * q + k * .37) % 1) * 2 - 1)))) for u in t), (w, h)], c)
    d.rectangle((0, h * .66, w, h), '#f4ead6'); d.ellipse((w * .62, h * .1, w * .86, h * .1 + w * .24), '#f4ead6')
    for t, y, s, c, wt in (('THE', .68, .055, '#c9502f', 'ExtraBold'), ('LOCAL', .725, .105, '#214a55', 'ExtraBold'), ('WALL', .82, .105, '#214a55', 'ExtraBold'), ('climbing for everybody', .925, .045, '#c9502f', 'SemiBold')): words(t, c, None, wt, .84, .8)(ImageDraw.Draw(z := Image.new('RGBA', (w, int(h * s)), (0, 0, 0, 0))), w, int(h * s), z); im.alpha_composite(z, (0, int(h * y)))
def totem(b, H):
    b.box('paint', -.72, 0, -.24, .72, .12, .24, '#8d9296', r=.02, cell=.4); b.box('paint', -.6, .12, -.075, .6, 2.72, .075, STEEL, r=.012, cell=.5); b.box('metal', -.61, 2.72, -.085, .61, 2.75, .085, '#c9cdd1', r=.004, cell=1)
    for s in (0, math.pi):
        with b.at(0, 0, 0, yaw=s): b.sign('board', 1.08, 2.2, board, 640, at=(0, 1.52, .0765)); b.box('lamp', -.5, .3, .0755, .5, .33, .079, r=0)
def exits(b, u, y): b.box('paint', u - .27, y - .02, -.05, u + .27, y + .27, -.01, '#e9ece9', r=.01); b.sign('exit', .5, .23, art('exit'), 420, at=(u, y + .125, -.0085))
def extinguisher(b, u):
    b.box('paint', u - .13, .1, -.055, u + .33, 1.32, -.04, '#c62a22', r=.004)
    for k in (0, .2):
        with b.at(u + k, 0, .03): b.lathe('gloss', [(.001, .18), (.066, .18), (.074, .2), (.074, .6), (.05, .68), (.02, .71), (.02, .75), (.001, .75)], '#c4241d', 22); b.box('paint', -.02, .75, -.05, .02, .775, .05, '#17181a', r=.004); b.box('paint', -.016, .795, -.02, .016, .815, .07, '#17181a', r=.004); b.lathe('gloss', [(.0745, .36), (.0745, .5)], ['#f3f0e8', '#1d4f9b'][k > 0], 22); b.tube('rubber', [(.02, .74, 0), (.08, .7, .02), (.095, .5, .03), (.085, .32, .03)], .009, '#17181a', n=8)
def window(b, u0, u1, y0, y1, n=0):
    """aluminium glazing set back in the wall, with a pressed sill"""
    z = -.2; w = .055; A = lambda *q, **k: b.box('anod', *q, ALU, r=.004, cell=1.2, **k)
    for q in ((u0, y0, u0 + w, y1), (u1 - w, y0, u1, y1), (u0, y0, u1, y0 + w), (u0, y1 - w, u1, y1)): A(q[0], q[1], z - .05, q[2], q[3], z + .04)
    n = n or max(1, round((u1 - u0) / 1.15)); e = (u1 - u0) / n
    for k in range(1, n): A(u0 + e * k - w / 2, y0, z - .05, u0 + e * k + w / 2, y1, z + .035)
    for k in range(n): quad(b, 'glass', (u0 + e * k + .02, y0 + .02, z), (e - .04, 0, 0), (0, y1 - y0 - .04, 0), cell=9)
    # the opening's own lining
    for o, u, v in (((u0, y0, -.34), (0, 0, .3), (0, y1 - y0, 0)), ((u1, y0, -.04), (0, 0, -.3), (0, y1 - y0, 0)), ((u0, y1, -.04), (u1 - u0, 0, 0), (0, 0, -.3)), ((u0, y0, -.34), (u1 - u0, 0, 0), (0, 0, .3))): quad(b, 'paint', o, u, v if o[1] != y0 or v[1] else v, '#d9d6cd', .5)
    b.box('paint', u0 - .04, y0 - .03, -.17, u1 + .04, y0, -.045, STEEL, r=.003, cell=1.2)
def entrance(b, u0, u1, H):
    """a pair of glazed doors under a glazed panel, with a mat well"""
    z, w, A = -.2, .06, lambda *q, **k: b.box('paint', *q, DARK, r=.005, cell=1, **k)
    for q in ((u0, 0, u0 + w, 2.75), (u1 - w, 0, u1, 2.75), (u0, 2.69, u1, 2.75), (u0, 2.12, u1, 2.18)): A(q[0], q[1], z - .06, q[2], q[3], z + .06)
    quad(b, 'glass', (u0 + w, 2.18, z), (u1 - u0 - 2 * w, 0, 0), (0, .51, 0), cell=9); m = (u0 + u1) / 2
    for a, d, s in ((u0 + w + .004, m - .004, 1), (m + .004, u1 - w - .004, -1)):
        for q in ((a, .01, a + .07, 2.11), (d - .07, .01, d, 2.11), (a, .01, d, .13), (a, 2.03, d, 2.11)): A(q[0], q[1], z - .022, q[2], q[3], z + .022)
        quad(b, 'glass', (a + .07, .13, z), (d - a - .14, 0, 0), (0, 1.9, 0), cell=9); x = d - .035 if s > 0 else a + .035; b.tube('chrome', [(x, .8, z + .022), (x, .8, z + .075), (x, 1.4, z + .075), (x, 1.4, z + .022)], .013, '#d9dcdf', n=12, smooth=1); b.box('metal', a + .1, 2.06, z + .022, a + .42, 2.1, z + .06, '#b7bcc0', r=.004)
        for k in range(6): b.box('paint', a + .13 + k * (d - a - .3) / 6, 1.45, z + .001, a + .13 + k * (d - a - .3) / 6 + .06, 1.5, z + .002, '#f3f0e8', r=0)
    quad(b, 'paint', (u0, 0, -.34), (0, 0, .3), (0, 2.75, 0), DARK); quad(b, 'paint', (u1, 0, -.04), (0, 0, -.3), (0, 2.75, 0), DARK); quad(b, 'paint', (u0, 2.75, -.04), (u1 - u0, 0, 0), (0, 0, -.3), DARK)
    b.box('metal', u0 - .15, .001, .25, u1 + .15, .007, 1.75, '#8b9094', r=0, cell=1); b.box('rubber', u0 - .11, .004, .29, u1 + .11, .011, 1.71, '#2f3236', r=0, cell=1); [b.box('rubber', u0 - .1, .008, zz, u1 + .1, .0145, zz + .028, '#42464b', r=0, cell=2, skip='-y') for zz in np.arange(.31, 1.69, .047)]
def bigdoor(b, u0, u1, y1):
    """a sectional door, glazed so you can see the yard"""
    z, n, m = -.22, 6, 4; h = y1 / n; A = lambda *q, c=ALU, **k: b.box('anod', *q, c, r=.004, cell=1.2, **k); e = (u1 - u0) / m
    for k in range(n):
        A(u0, h * k + .004, z - .02, u1, h * k + .07, z + .03); A(u0, h * (k + 1) - .06, z - .02, u1, h * (k + 1) - .004, z + .03)
        for j in range(m + 1): x = u0 + e * j; A(max(u0, x - .035), h * k + .07, z - .02, min(u1, x + .035), h * (k + 1) - .06, z + .028)
        for j in range(m):
            if k == 0: b.box('paint', u0 + e * j + .035, h * k + .07, z - .01, u0 + e * (j + 1) - .035, h * (k + 1) - .06, z + .01, STEEL, r=.002)
            else: quad(b, 'glass', (u0 + e * j + .035, h * k + .07, z), (e - .07, 0, 0), (0, h - .13, 0), cell=9)
        for x in (u0 + .06, (u0 + u1) / 2, u1 - .06): b.box('metal', x - .035, h * (k + 1) - .05, z + .03, x + .035, h * (k + 1) + .05, z + .042, '#c9cdd1', r=.002) if k < n - 1 else None
    for x, s in ((u0 - .06, 1), (u1 + .06, -1)): b.box('metal', x - .035, 0, z - .02, x + .035, y1 + .1, z + .09, '#b4b9bd', r=.004, cell=1); [b.box('gloss', u0 - .2 if s > 0 else u1 + .12, y, -.06, u0 - .12 if s > 0 else u1 + .2, y + .15, -.035, ['#f1c232', '#1d1f21'][k % 2], r=0) for k, y in enumerate(np.arange(0, 1.2, .15))]
    b.rod('metal', (u0 - .1, y1 + .16, z + .08), (u1 + .1, y1 + .16, z + .08), .06, '#b4b9bd', 18); [b.rod('metal', (x, y1 + .16, z + .08), (x + .06, y1 + .16, z + .08), .1, '#8d9296', 20) for x in (u0 + .1, u1 - .16)]
    for x, s in ((u0, 1), (u1, -1)): quad(b, 'paint', (x, 0, -.34 if s > 0 else -.04), (0, 0, .3 * s), (0, y1, 0), STEEL)
    quad(b, 'paint', (u0, y1, -.04), (u1 - u0, 0, 0), (0, 0, -.3), STEEL)
def firedoor(b, u):
    b.box('paint', u - .56, 0, -.12, u + .56, 2.16, -.045, DARK, r=.005, cell=.6); b.box('paint', u - .5, .01, -.1, u + .5, 2.1, -.03, '#4e9393', r=.004, cell=.5); b.box('metal', u - .46, .06, -.035, u + .46, .3, -.026, '#b7bcc0', r=.002); b.rod('gloss', (u - .42, 1.02, .02), (u + .42, 1.02, .02), .016, '#c62a22', 12); [b.box('gloss', x - .03, .95, -.035, x + .03, 1.09, .035, '#c62a22', r=.01) for x in (u - .42, u + .42)]; b.box('metal', u - .3, 1.98, -.03, u + .05, 2.04, .015, '#b7bcc0', r=.006); exits(b, u, 2.3)
def tray(b, u0, u1, y, drops):
    """cables on a perforated tray, with conduits coming down to switches and sockets"""
    b.box('metal', u0, y, -.13, u1, y + .006, -.02, '#a8adb1', r=0, cell=1); b.box('metal', u0, y, -.024, u1, y + .05, -.02, '#a8adb1', r=0, cell=1)
    for k, c in enumerate(('#1d1f21', '#d9d6cd', '#c4541d', '#1d1f21')): b.tube('rubber', [(x, y + .018 + .004 * math.sin(x * 2.1 + k), -.11 + k * .022 + .004 * math.sin(x * 1.3 + k * 2)) for x in np.linspace(u0, u1, int((u1 - u0) / .8) + 2)], .008, c, n=6, smooth=1)
    for u, to in drops: b.rod('metal', (u, to, -.045), (u, y, -.045), .0125, '#b4b9bd', 10); [b.box('metal', u - .024, q, -.06, u + .024, q + .02, -.028, '#b4b9bd', r=.003) for q in np.arange(to + .4, y, 1.1)]; b.box('paint', u - .075, to - .1, -.06, u + .075, to + .02, -.012, '#eceae4', r=.008); b.box('paint', u - .045, to - .07, -.012, u + .045, to - .02, -.007, '#c9ccce', r=.003)

# ---------------------------------------------------------------- a wall, and its share of the roof
def roof(b, L, H, reach, span):
    """sandwich panels laid over purlins; `reach(u)`: where they start and stop, measured in from the wall"""
    Y = lambda d: H + .3 + SLOPE * d; P = [(k * .25 + a, h) for k in range(int(span[0] / .25), int(span[1] / .25) + 1) for a, h in ((0, 0), (.15, 0), (.175, .034), (.225, .034)) if span[0] - 1e-6 <= k * .25 + a <= span[1] + 1e-6]; P = sorted(set(P + [(span[0], 0), (span[1], 0)]))
    n = unit(np.array([[0, 1, -SLOPE]]))[0]
    for (a, ha), (d, hd) in zip(P, P[1:]):
        if d - a < 1e-5: continue
        (a0, a1), (d0, d1) = reach(a), reach(d); a1, d1 = max(a0, a1), max(d0, d1)
        if a1 - a0 < 1e-4 and d1 - d0 < 1e-4: continue
        N = unit(np.array([[-(hd - ha) / (d - a), 1, -SLOPE]]))[0]; T = .08
        for mat, lift, sgn, col in (('paint', T, 1, '#5d686e'), ('paint', 0, -1, '#e4e1d8')):
            q = np.array([(a, Y(a0) + lift + (ha if sgn > 0 else 0), a0), (d, Y(d0) + lift + (hd if sgn > 0 else 0), d0), (d, Y(d1) + lift + (hd if sgn > 0 else 0), d1), (a, Y(a1) + lift + (ha if sgn > 0 else 0), a1)]); b.add(mat, q, [N if sgn > 0 else -n] * 4, [(0, 1, 2), (0, 2, 3)], q[:, [0, 2]] / .12, col)
        # the cut edge shows what's in the middle
        if abs(a1 - SHEET) < 1e-6 and abs(d1 - SHEET) < 1e-6: q = np.array([(a, Y(a1), a1), (d, Y(d1), d1), (d, Y(d1) + T + hd, d1), (a, Y(a1) + T + ha, a1)]); b.add('foam', q, [(0, 0, 1)] * 4, [(0, 1, 2), (0, 2, 3)], q[:, :2] / .3, '#e2b95c')
def purlins(b, L, H, spans):
    for d in (.3, 1.1, 2.1, 3.1):
        u0, u1 = spans(d); y = H + .19 + SLOPE * d
        if u1 - u0 < .05: continue
        c = '#9ba1a5'; b.box('metal', u0, y - .1, d - .004, u1, y + .1, d + .004, c, r=0, cell=1); b.box('metal', u0, y + .092, d - .06, u1, y + .1, d, c, r=0, cell=1); b.box('metal', u0, y - .1, d, u1, y - .092, d + .06, c, r=0, cell=1)
def side(b, name, L, H, cols, bays, hole, mural, extras):
    holes = [*hole, *((u0, u1, H - 1.95, H - .55) for u0, u1 in bays)]; sill = 2.4
    # painted blocks to head height and a bit, with a coloured band and years of scuffs
    def scuffed(base):
        k = light(base)
        def f(p): t = np.clip(1 - p[:, 1] / .5, 0, 1); q = .5 + .5 * np.sin(p[:, 0] * 5.1) * np.sin(p[:, 0] * 1.7 + 1); return k * (1 - t * (.14 + .22 * q))[:, None]
        return f
    low = [h for h in holes if h[2] < 1.15]; sheeted(b, 'block', L, 0, 1.125, -.06, low, scuffed(BAND), .3); sheeted(b, 'block', L, 1.125, sill, -.06, low, BLOCK, .55); quad(b, 'paint', (0, sill, -.06), (L, 0, 0), (0, 0, -.14), DARK, 1.2)
    b.box('paint', 0, 1.115, -.0605, L, 1.135, -.0585, '#e79a55', r=0, cell=1.5) if not low else [b.box('paint', a, 1.115, -.0605, d, 1.135, -.0585, '#e79a55', r=0, cell=1.5) for a, d in zip([0] + [h[1] for h in sorted(low)], [h[0] for h in sorted(low)] + [L])]
    def hills(u):
        if not mural: return [(99, LINER)]
        t = u / L * 32; top = H - .4; g = [top - .3 - (H - 4.6) * (.16 + .13 * math.sin(t * .31 + .6) + .06 * math.sin(t * .83 + 2)), 0, 0, 0]; ridge = lambda s, w, p: abs(((t / w + p) % 1) * 2 - 1) * s; k = (H - sill) / 4.4
        a = sill + k * (.35 + ridge(.9, 9.5, .1) + ridge(.3, 3.1, .4)); c = max(a, sill + k * (.9 + ridge(1.3, 12.7, .55) + ridge(.35, 4.3, .1))); e = max(c, sill + k * (1.5 + ridge(1.5, 15.9, .2) + ridge(.4, 5.3, .7))); f = max(e, sill + k * (2.1 + ridge(1.5, 21., .75) + ridge(.4, 6.7, .3))); return [(a, PAINT[4]), (c, PAINT[3]), (e, PAINT[2]), (f, PAINT[1]), (f + .32 * k, PAINT[0]), (99, LINER)]
    ribbed(b, L, sill, H + .2, -.2, holes, hills)
    # outside, and the thickness you see where the building is cut
    sheeted(b, 'paint', L, -.1, H + .3, -.36, holes, '#4a5a60', 2)
    for u, s in ((0, -1), (L, 1)): quad(b, 'foam', (u, 0, -.36 if s < 0 else -.06) if s > 0 else (u, 0, -.36), (0, 0, .3 if s < 0 else -.3) if s < 0 else (0, 0, -.3), (0, H + .3, 0), '#8f9490', 1.2)
    # the frame
    for u in cols:
        beam(b, (u, .02, -.16), (u, H + .12, -.16), .3, .2, up=(0, 0, 1)); b.box('paint', u - .15, .0, -.34, u + .15, .022, .04, STEEL, r=.003); bolts(b, [(u + s * .115, .022, -.005) for s in (-1, 1)], (0, 1, 0))
        if H > 8: b.box('paint', u - .085, 6.4, -.014, u + .085, 7.0, .002, STEEL, r=.002); bolts(b, [(u + s * .05, y, .002) for s in (-1, 1) for y in (6.46, 6.54, 6.62, 6.78, 6.86, 6.94)], (0, 0, 1), r=.011)
        if 3.6 < u < L - 3.6: # a rafter with a haunch under it, sawn off where the rest of the roof would be
            y = H - .08; beam(b, (u, y, -.02), (u, y + SLOPE * BARE, BARE), .32, .16); p = np.array([(u, y - .15, 0), (u, y - .6, 0), (u, y - .15 + SLOPE * 1.7, 1.7)]); [b.add('paint', p + (s * .005, 0, 0), [(s, 0, 0)] * 3, [(0, 1, 2)], p[:, 1:] / .12, STEEL) for s in (-1, 1)]; b.bar('paint', p[1], p[2], .16, .014, STEEL, r=.002); b.box('paint', u - .1, y - .62, 0, u + .1, y + .2, .018, STEEL, r=.003); bolts(b, [(u + s * .055, y + q, .018) for s in (-1, 1) for q in (-.52, -.38, -.06, .08)], (0, 0, 1), r=.012)
    for u in (-.36, L): b.box('paint', u, 0, -.36, u + .36, H + .28, -.004, STEEL, r=.004, cell=1) # corner posts
    beam(b, (0, H - .3, -.13), (L, H - .3, -.13), .24, .13, cell=1.2); u0, u1 = extras['brace']
    for a, d in (((u0, sill + .12, -.03), (u1, H - .5, -.03)), ((u0, H - .5, -.075), (u1, sill + .12, -.075))): b.rod('paint', a, d, .032, STEEL, 12)
    for u, y in ((u0, sill + .16), (u1, sill + .16), (u0, H - .54), (u1, H - .54)): b.box('paint', u - .15, y - .16, -.06, u + .15, y + .16, -.046, STEEL, r=.003)
    roof(b, L, H, lambda u: (-.5, min(SHEET, u, L - u)), (0, L)); purlins(b, L, H, lambda d: (d, L - d))
    # long lamps on wires between the rafters
    r = [u for u in cols if 3.6 < u < L - 3.6]
    for a, d in zip(r, r[1:]):
        m, y, z = (a + d) / 2, H - .75, 2.4; w = min(.9, (d - a) / 2 - .5); b.box('paint', m - w, y, z - .05, m + w, y + .06, z + .05, '#f1efe9', r=.01, cell=1); b.box('lamp', m - w + .03, y - .012, z - .036, m + w - .03, y, z + .036, r=.004, cell=1); [b.rod('metal', (m + s * w * .7, y + .06, z), (m + s * w * .7, H + .3, z), .003, '#8d9296', 5) for s in (-1, 1)]
    for u0, u1 in bays: window(b, u0, u1, H - 1.95, H - .55)
    extras['things'](b, H)
def back(b, H):
    side(b, 'back', 32., H, [.15, 5.4, 10.7, 16, 21.3, 26.6, 31.85], [], [], True, dict(brace=(26.6, 31.7), things=lambda b, H: (tray(b, .4, 22.8, 4.55, [(4.3, 1.35), (14.2, 1.35)]), extinguisher(b, 9.9), poster(b, 'rules', 2.4, 1.3, .8, 1.), poster(b, 'jam', 20, 1.28), poster(b, 'topo', 20.9, 1.28), firedoor(b, 8.3))))
def west(b, H): side(b, 'west', 24., H, [.15, 6, 12, 18, 23.85], [(6.6, 11.4), (12.6, 17.4), (18.6, 23.2)], [], False, dict(brace=(.25, 5.9), things=lambda b, H: (tray(b, .4, 23.6, 4.2, [(8.4, 1.3), (17.2, 1.3)]), poster(b, 'kids', 14.4, 1.3), poster(b, 'setter', 15.3, 1.3), poster(b, 'topo', 20.6, 1.3))))
def east(b, H): side(b, 'east', 24., H, [.15, 6, 12, 18, 23.85], [(.8, 5.4), (12.6, 17.4)], [], False, dict(brace=(6.1, 11.9), things=lambda b, H: (tray(b, .4, 23.6, 4.2, [(4.4, 1.3), (20.2, 1.3)]), firedoor(b, 9.), extinguisher(b, 10.4), poster(b, 'jam', 14.6, 1.3), poster(b, 'setter', 15.5, 1.3), poster(b, 'rules', 21.4, 1.3, .8, 1.))))
def front(b, H): side(b, 'front', 32., H, [.15, 3.4, 7.6, 12.2, 17, 21.9, 27.1, 31.85], [(3.9, 7.1), (8.1, 11.7), (17.5, 21.4)], [(4., 6., -1, 2.75), (22.5, 26.5, -1, 4.)], False, dict(brace=(12.3, 16.9), things=lambda b, H: (entrance(b, 4, 6, H), bigdoor(b, 22.5, 26.5, 4.), exits(b, 5, 2.9), extinguisher(b, 2.6), poster(b, 'jam', 8.4, 1.3), poster(b, 'kids', 9.3, 1.3), poster(b, 'rules', 14.6, 1.3, .8, 1.), tray(b, 7.8, 21.7, 4.2, [(10.6, 1.3), (19.4, 1.3)]))))
# where each wall stands: a corner of the room, which way it faces, how long it is, and the sides of the building you can see it from
WALLS = dict(back=(back, (40, 0, -8), math.pi, 32., 0x1ff, ('east', 'west')), west=(west, (8, 0, -8), math.pi / 2, 24., 0xf01f, ('back', 'front')), front=(front, (8, 0, -32), 0, 32., 0xff01, ('west', 'east')), east=(east, (40, 0, -32), -math.pi / 2, 24., 0x1ff0, ('front', 'back')),
             yard=(totem, (8.2, 0, -34.1), math.pi - .12, 1., 0xffff, None))
def make(job):
    name, H, part = job; f, at, yaw, L, mask, _ = WALLS[name]; b = Build(); b.r = np.random.default_rng(5)
    with b.at(*at, yaw=yaw):
        if part == 0: f(b, H)
        else:
            left = part == 1; roof(b, L, H, (lambda u: (min(SHEET, u), SHEET)) if left else (lambda u: (min(SHEET, L - u), SHEET)), (0, SHEET) if left else (L - SHEET, L)); purlins(b, L, H, (lambda d: (0, d)) if left else (lambda d: (L - d, L)))
    return finish(b, floor=False, reach=.5)
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); t0 = time.time(); pictures(False); paint_shed(); names = sys.argv[1:] or list(WALLS); jobs = [(n, H, k) for n in names for H in (6.8, 10.) for k in (0, 1, 2) if n != 'yard' or H < 8 and k == 0]
    [PRINTS.add('p_' + k, 294 if k != 'rules' else 336, 420, art(k)) for k in ('jam', 'setter', 'kids', 'topo', 'rules')]; PRINTS.add('exit', 210, 96, art('exit')); PRINTS.add('board', 289, 590, board)
    with mp.get_context('fork').Pool(3) as p: done = p.map(make, jobs, chunksize=1)
    fixed = []
    for (n, H, k), q in zip(jobs, done):
        mask = WALLS[n][4] & (~WALLS[WALLS[n][5][k - 1]][4] if k else 0xffff)
        for m, a in sorted(q.items()): t = 'glass' if m == 'glass' else 'h_' + m; PACK.materials.setdefault(t, MATS[m]['d']); fixed.append(dict(mesh=PACK.mesh('shed', t, a), mask=int(mask & 0xffff), **({} if n == 'yard' else dict(tall=int(H > 8)))))
        print(n, H, k, sum(len(a['i']) for a in q.values()))
    a = np.asarray(PRINTS.im).copy(); a[a[..., 3] == 0] = (255, 255, 255, 0); Image.fromarray(a).save(f'{PICS}/h_print.webp', quality=90, method=6); PACK.save('shed', fixed=fixed); print(round(time.time() - t0, 1), 's')
