"""The street outside the iPhone game's gyms: terraced houses, shops with something going on inside, and everything that stands on a pavement.
Metres; x runs along the street from left to right as you look at the front, y is up from the pavement and z comes towards you. A house front stands at z = 0.
  GYM_TOWN=<folder of scanned bricks and tiles> python blender/town.py [name ...]   (names: a quick try of those, into town_try)"""
import multiprocessing as mp
import fitkit
from fitkit import *
W, G = 5.5, 2.95                                             # one plot's width, one storey
ink = lambda *c: '#%02x%02x%02x' % tuple(int(max(0, min(255, v))) for v in c)
STONE, WHITE, IRON, LEAD = '#dcd2bd', '#f1eee6', '#24282d', '#8b9096'
TX = os.environ.get('GYM_TOWN', '')
Prints.TALL = 4096; PRINTS.__init__(); SHELVES, keep_add = [], Prints.add
def shelved(s, key, w, h, draw):
    """signs and paintings go on the first shelf tall enough, so that little ones fill in beside big ones"""
    if key in s.done: return s.done[key]
    w, h = int(w), int(h); q = min((q for q in SHELVES if q[1] >= h and q[0] + w + 4 <= s.SIZE), key=lambda q: q[1], default=None)
    if q is None: y = SHELVES[-1][2] + SHELVES[-1][1] + 4 if SHELVES else 2; q = [2, h, y]; SHELVES.append(q)
    s.x, s.y, s.h = q[0], q[2], q[1]; r = keep_add(s, key, w, h, draw); q[0] = s.x; s.y, s.h = SHELVES[-1][2], SHELVES[-1][1]; return r
Prints.add = shelved
def paint_town(again):
    size = dict(red=('red_bricks_04', 2.5), stock=('brick_wall_09', 2.), dark=('brick_wall_001', 2.), render=('painted_plaster_wall', 2.), tarmac=('asphalt_02', 3.), paving=('concrete_pavement', 1.8))
    for n, (src, z) in size.items():
        if again:
            for k, e in (('d', ''), ('n', '_n'), ('r', '_r')): im = Image.open(f'{TX}/{src}_{k}.jpg'); save(f't_{n}{e}', grey(im, .82, 1.3) if n == 'render' and k == 'd' else im, 1024 if k == 'd' and n != 'render' else 512, 82)
        surface(n, z, 1, tex=f't_{n}', nrm=f't_{n}_n', rgh=f't_{n}_r', bump=1.1, color=dict(red=(.98, 1.1, 1.2), stock=(1.2, 1.15, 1.08), dark=(1.2, 1.15, 1.1), render=(1.08, 1.08, 1.08), tarmac=(.8, .82, .86), paving=(1.25, 1.22, 1.16))[n])
    if again:
        h = fuzz(512, 41, (3, 40, 1), (1.2, 5, .5)); save('t_slate', Image.fromarray(np.clip(188 + h * 16, 90, 250).astype('u1')), 512); save('t_slate_n', bumps(h, .05), 512)
        h = fuzz(512, 42, (1, 1, .8), (3, 3, 1), (22, 22, .7)); save('t_ashlar', Image.fromarray(np.clip(222 + h * 9, 120, 255).astype('u1')), 512); save('t_ashlar_n', bumps(h, .07), 512)
        h = fuzz(512, 43, (5, 5, 1), (60, 60, 1)); save('t_clay', Image.fromarray(np.clip(206 + h * 16, 90, 255).astype('u1')), 512)
    surface('slate', .7, .62, tex='t_slate', nrm='t_slate_n', bump=.9); surface('ashlar', .8, .88, tex='t_ashlar', nrm='t_ashlar_n'); surface('clay', .6, .85, tex='t_clay', nrm='f_grit_n', bump=.8)
    surface('room', 1, .95, tex='f_white'); surface('lead', .5, .55, .35, tex='t_slate', nrm='f_peel_n'); surface('pane', 1, .05, alpha=.26, color=(.5, .58, .62)); surface('leaf', 1, .8, tex='f_white')
    surface('sign', 1, .5, tex='t_print'); surface('stick', 1, .5, tex='t_print', cut=True)

# ---------------------------------------------------------------- parts of a building
def quad(b, mat, o, u, v, c='#ffffff', cell=.6, uv0=None):
    """a flat piece from the corner o along u and v; it faces u x v. Its picture runs on from one piece to the next"""
    o, u, v = (np.array(q, float) for q in (o, u, v)); lu, lv = np.linalg.norm(u), np.linalg.norm(v)
    if min(lu, lv) < 1e-4: return
    cell = 3. if b.far else cell; a, d = max(1, math.ceil(lu / cell)), max(1, math.ceil(lv / cell)); s, t = np.meshgrid(np.linspace(0, 1, a + 1), np.linspace(0, 1, d + 1), indexing='ij'); p = o + s[..., None] * u + t[..., None] * v; z = MATS[mat]['size']; U, V = u / lu, v / lv; b0 = (o @ U, o @ V) if uv0 is None else uv0
    K = np.arange((a + 1) * (d + 1)).reshape(a + 1, d + 1); i = np.stack([K[:-1, :-1], K[1:, :-1], K[1:, 1:], K[:-1, :-1], K[1:, 1:], K[:-1, 1:]], -1); b.add(mat, p, np.tile(unit(np.cross(u, v)[None]), (p.shape[0] * p.shape[1], 1)), i, np.stack([(b0[0] + s * lu) / z, -(b0[1] + t * lv) / z], -1), c)
def wall(b, mat, x0, x1, y0, y1, z, holes=(), c='#ffffff', deep=.13):
    """a wall facing the street with openings (x0, x1, y0, y1) cut in it"""
    xs = sorted({x0, x1, *(h[0] for h in holes), *(h[1] for h in holes)}); ys = sorted({y0, y1, *(q for h in holes for q in h[2:4] if y0 < q < y1)})
    for a, d in zip(xs, xs[1:]):
        for e, f in zip(ys, ys[1:]):
            if not any(h[0] < (a + d) / 2 < h[1] and h[2] < (e + f) / 2 < h[3] for h in holes): quad(b, mat, (a, e, z), (d - a, 0, 0), (0, f - e, 0), c)
    for a, d, e, f in (h[:4] for h in holes): quad(b, mat, (a, e, z - deep), (0, 0, deep), (0, f - e, 0), c, .3); quad(b, mat, (d, e, z), (0, 0, -deep), (0, f - e, 0), c, .3); quad(b, mat, (a, f, z), (d - a, 0, 0), (0, 0, -deep), c, .3)
def run(b, mat, prof, x0, x1, c='#ffffff', ends=True, cell=.6):
    """a moulding along the front: (z, y) from the bottom up"""
    p = np.array(prof, float); prof = [p[0]]
    for q in p[1:-1]: prof += [q, q]
    prof = np.array(prof + [p[-1]]); xs = np.linspace(x0, x1, 2 if b.far else max(2, math.ceil((x1 - x0) / cell) + 1)); z = MATS[mat]['size']
    for a, d in zip(p, p[1:]): quad(b, mat, (x0, a[1], a[0]), (x1 - x0, 0, 0), (0, d[1] - a[1], d[0] - a[0]), c, cell)
    if ends:
        m = p.mean(0)
        for x, s in ((x0, -1), (x1, 1)): n = len(p); b.add(mat, np.array([(x, y, q) for q, y in p] + [(x, m[1], m[0])]), [(s, 0, 0)] * (n + 1), [(k, (k + 1) % n, n) for k in range(n)], np.array([(q, y) for q, y in p] + [(m[0], m[1])]) / z, c)
def panel(b, x0, x1, y0, y1, z, c, deep=.012, rim=.05, mat='paint'):
    """a sunk panel with a raised middle, as on a front door"""
    if b.far: return
    q = [(0, 0), (.016, -deep), (.016 + rim * .3, -deep), (.016 + rim, -deep * .25), (min(x1 - x0, y1 - y0) / 2 - .002, -deep * .25)]
    for (a, za), (d, zd) in zip(q, q[1:]):
        for s in range(4):
            P = lambda k, h, s: np.array([(x0 + k, y0 + k), (x1 - k, y0 + k), (x1 - k, y1 - k), (x0 + k, y1 - k)][s % 4] + (z + h,)); p = [P(a, za, s), P(a, za, s + 1), P(d, zd, s + 1), P(d, zd, s)]; n = np.cross(p[1] - p[0], p[3] - p[0]); n = unit(n[None])[0]; b.add(mat, p, [n * np.sign(n[2] or 1)] * 4, [(0, 1, 2), (0, 2, 3)], np.array(p)[:, :2] / .12, c)
ROOMS = [('#c9a27c', '#7d5a44'), ('#8fa3a0', '#5a4a3c'), ('#c0b190', '#6a5442'), ('#a87f78', '#574338'), ('#91a07e', '#5c4c3a'), ('#c7bcab', '#7a6350')]
def room(b, x0, x1, y0, y1, z, k, deep=2.2, lamp=True):
    """what you glimpse through a window: walls that fall away into shade, a picture, a lampshade"""
    w, f = ROOMS[k % len(ROOMS)]; a, d, e, g = x0 - .35, x1 + .35, y0 - .55, y1 + .3; dim = lambda c, q: light(c) * q; D = .5 if b.far else deep
    quad(b, 'room', (a, e, z - D), (d - a, 0, 0), (0, g - e, 0), dim(w, .3)); quad(b, 'room', (a, e, z), (0, 0, -D), (0, g - e, 0), dim(w, .36)); quad(b, 'room', (d, e, z - D), (0, 0, D), (0, g - e, 0), dim(w, .36)); quad(b, 'room', (a, e, z), (d - a, 0, 0), (0, 0, -D), dim(f, .4)); quad(b, 'room', (a, g, z - D), (d - a, 0, 0), (0, 0, D), dim('#e8e2d6', .3))
    if b.far: return
    m = (x0 + x1) / 2 + .12 * (-1) ** k; b.box('room', m - .3, y0 + .45, z - D, m + .3, y0 + .95, z - D + .03, dim('#3a2c22', .8)); b.box('room', m - .25, y0 + .5, z - D + .03, m + .25, y0 + .9, z - D + .034, dim(['#d8b070', '#7ea6b0', '#c06a54'][k % 3], .4))
    if lamp: b.rod('room', (m, y1 - .28, z - D * .55), (m, g, z - D * .55), .006, dim('#202020', 1), 5); b.lathe('room', [(.17, y1 - .5), (.09, y1 - .3)], dim('#ffd9a0', .75), 16) if False else b.rod('room', (m, y1 - .5, z - D * .55), (m, y1 - .3, z - D * .55), .17, dim('#ffd9a0', .75), 14, r1=.08)
CLOTH = ['#d8cbb2', '#8d5a50', '#5f7484', '#c9b48a', '#7d8a68', '#e9e4da', '#a3763f']
def curtains(b, x0, x1, y0, y1, z, k, part=.24):
    c = CLOTH[k % len(CLOTH)]; w = (x1 - x0) * part
    for s, (a, d) in ((1, (x0, x0 + w)), (-1, (x1 - w, x1))):
        f = lambda U, V, a=a, d=d, s=s: np.stack([a + (d - a) * V + s * .06 * np.sin(U * 2.2) * (V if s > 0 else 1 - V) * -1, y0 + (y1 - y0) * U, z - .03 + .022 * np.sin(V * 21 + U * 1.2)], -1); b.skin('canvas', f, (0, 1, 5), (0, 1, 22), c)
def blind(b, x0, x1, y0, y1, z, drop, c='#e6ddc8'):
    quad(b, 'canvas', (x0 + .02, y1 - (y1 - y0) * drop, z), (x1 - x0 - .04, 0, 0), (0, (y1 - y0) * drop, 0), c, .3); b.box('paint', x0 + .02, y1 - (y1 - y0) * drop - .025, z - .008, x1 - .02, y1 - (y1 - y0) * drop, z + .01, c, r=.004)
def slats(b, x0, x1, y0, y1, z, drop, c='#ece7dc'):
    if b.far: return blind(b, x0, x1, y0, y1, z, drop, c)
    for y in np.arange(y1 - .03, y1 - (y1 - y0) * drop, -.05): b.bar('paint', (x0 + .03, y, z), (x1 - .03, y, z), .045, .003, c, r=.001, up=(0, .8, .6), cell=9)
def sash(b, h, z, k, frame=WHITE, bars=(1, 1), head='arch', brick='red', tint='#ffffff', inside=True, sill=True):
    """a sliding sash window: a deep box frame, two sashes one behind the other, glazing bars, and somebody's room behind"""
    x0, x1, y0, y1 = h[:4]; m = (y0 + y1) / 2; o = z - .1; w = x1 - x0
    if sill: run(b, 'ashlar', [(z - .1, y0 - .085), (z + .05, y0 - .085), (z + .062, y0 - .075), (z + .062, y0 - .025), (z + .05, y0 - .012), (z - .1, y0 + .004)], x0 - .09, x1 + .09, STONE)
    if head == 'stone': run(b, 'ashlar', [(z - .02, y1), (z + .02, y1), (z + .03, y1 + .012), (z + .03, y1 + .2), (z + .02, y1 + .215), (z, y1 + .215)], x0 - .13, x1 + .13, STONE)
    elif head == 'arch': # a flat arch of bricks stood on end, fanned out from the middle
        n = max(5, int(w / .075) | 1); H = .235; c0 = (x0 + x1) / 2
        for q in range(n):
            a, d = x0 - .02 + (w + .04) * q / n, x0 - .02 + (w + .04) * (q + 1) / n; f = lambda x: c0 + (x - c0) * 1.17; key = q == n // 2; g = .004; zz = z + (.02 if key else .009); t = light('#d8cdb8') if key else light(tint) * (np.array([.44, .15, .085]) if brick == 'red' else np.array([.66, .42, .25]) if brick == 'stock' else np.array([.3, .17, .13])) * b.r.uniform(.75, 1.1)
            p = np.array([(a + g, y1, zz), (d - g, y1, zz), (f(d) - g, y1 + H, zz), (f(a) + g, y1 + H, zz)]); b.add('ashlar' if key else 'clay', p, [(0, 0, 1)] * 4, [(0, 1, 2), (0, 2, 3)], p[:, :2] / .6, t)
            if not b.far: b.add('clay', np.array([p[0], p[1], p[1] - (0, 0, .04), p[0] - (0, 0, .04)]), [(0, -1, 0)] * 4, [(0, 1, 2), (0, 2, 3)], p[:, :2] / .6, t * .7)
    F = lambda *a, **q: b.box('paint', *a, frame, **{'r': .004, 'cell': 1.2, **q})
    F(x0, y0, o - .05, x0 + .055, y1, o + .012); F(x1 - .055, y0, o - .05, x1, y1, o + .012); F(x0, y1 - .055, o - .05, x1, y1, o + .012); F(x0, y0, o - .05, x1, y0 + .03, o + .03)
    a, d = x0 + .05, x1 - .05
    for lo, hi, zz, meet in ((m - .02, y1 - .05, o - .012, 'low'), (y0 + .03, m + .02, o - .045, 'high')):
        s = .036; F(a, lo, zz - .032, a + s, hi, zz); F(d - s, lo, zz - .032, d, hi, zz); F(a, hi - (s if meet == 'low' else .03), zz - .032, d, hi, zz); F(a, lo, zz - .032, d, lo + (.03 if meet == 'low' else .06), zz)
        for q in range(1, bars[0] + 1): x = a + (d - a) * q / (bars[0] + 1); F(x - .009, lo, zz - .026, x + .009, hi, zz - .004, r=.003, skip='-z')
        for q in range(1, bars[1]): y = lo + (hi - lo) * q / bars[1]; F(a, y - .009, zz - .026, d, y + .009, zz - .004, r=.003, skip='-z')
        quad(b, 'pane', (a, lo, zz - .016), (d - a, 0, 0), (0, hi - lo, 0), cell=9)
    if not b.far: b.box('metal', (a + d) / 2 - .02, m + .018, o - .03, (a + d) / 2 + .02, m + .034, o - .004, '#c9a45a', r=.004)
    if inside:
        room(b, x0, x1, y0, y1, o - .07, k); q = k * 7 % 10
        if q < 5: curtains(b, x0 + .01, x1 - .01, y0, y1, o - .1, k, (.2, .26, .32)[k % 3])
        elif q < 7: blind(b, x0 + .04, x1 - .04, y0, y1, o - .085, (.25, .45, .7)[k % 3])
        elif q < 9: slats(b, x0 + .04, x1 - .04, y0, y1, o - .09, (.98, .5)[k % 2])
def roof(b, h, k, x0=0., x1=W, deep=8., pitch=.68, over=.3, gables=True, brick='red', tint='#ffffff', dormer=0, plain=False):
    """laid course by course: slate or clay, every piece its own shade"""
    m = deep / 2; rise = m * pitch; L = math.hypot(m + over, rise + over * pitch); clay = k % 5 in (1, 4); mat = 'clay' if clay else 'slate'; base = np.array([.44, .16, .085]) if clay else np.array([[.13, .15, .185], [.15, .15, .165], [.115, .14, .15]][k % 3]); up = np.array([0, rise + over * pitch, -(m + over)]) / L; out = np.array([0, up[2] * -1, up[1]]); r = np.random.default_rng(k + 50)
    exp, wd = (.17, .18) if clay else (.2, .26)
    for side in (0, 1):
        o = np.array([x0, h - over * pitch, over]) if side == 0 else np.array([x0, h - over * pitch, -deep - over]); U = up if side == 0 else up * (1, 1, -1); N = out if side == 0 else out * (1, 1, -1); fine = side == 0 and not b.far; rows = int(L / (exp if fine else exp * 3)); e = L / rows; cols = max(1, int((x1 - x0) / wd)) if fine else 3; w = (x1 - x0) / cols
        P, NN, I, UV, C = [], [], [], [], []
        for j in range(rows):
            off = .5 * (j % 2) if fine else 0
            for i in range(cols + (1 if off else 0)):
                a, d = max(x0, x0 + (i - off) * w) + (.002 if fine else 0), min(x1, x0 + (i + 1 - off) * w) - (.002 if fine else 0)
                if d - a < .01: continue
                lift = (.016 + (r.uniform(0, .006) if fine else 0)); q = j * e; over_ = min(L, q + e * 1.02); A = o + U * q; B = o + U * over_; sk = r.normal() * .004 if fine else 0
                p = [A + N * lift + (a - x0, 0, 0) + U * sk, A + N * lift + (d - x0, 0, 0) - U * sk, B + N * .001 + (d - x0, 0, 0), B + N * .001 + (a - x0, 0, 0)]; n0 = len(P); P += p + [p[0], p[1], p[1] - N * lift, p[0] - N * lift]; NN += [N] * 4 + [-U] * 4; I += [(n0, n0 + 1, n0 + 2), (n0, n0 + 2, n0 + 3), (n0 + 4, n0 + 5, n0 + 6), (n0 + 4, n0 + 6, n0 + 7)]
                uv = r.uniform(0, 1, 2); z = .7; UV += [uv, uv + ((d - a) / z, 0), uv + ((d - a) / z, e / z), uv + (0, e / z)] + [uv] * 4; c = base * (r.lognormal(0, .16) if fine else 1) * (1 + .12 * math.sin(j * .4 + side)) * (r.uniform(.9, 1.1, 3) if fine else 1) * (1.5 if r.random() < .015 and fine else 1); C += [c] * 4 + [c * .5] * 4
        b.add(mat, P, NN, I, UV, np.array(C))
    # ridge tiles bedded in mortar
    n = 1 if b.far else int((x1 - x0) / .45); c = '#8f4a35' if not clay else '#9c4a2c'
    for i in range(n): a, d = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n; t = np.linspace(-1.15, 1.15, 4 if b.far else 9); P = np.stack([np.stack([np.full(len(t), x), h + rise - .03 + np.cos(t) * .115, -m + np.sin(t) * .125], 1) for x in (a + .004, d - .004)]); b.sheet('clay', P, light(c) * r.uniform(.8, 1.15), mid=(0, h + rise - .3, -m))
    for x, s in ((x0, -1), (x1, 1)):
        if gables: p = np.array([(x, h, 0), (x, h, -deep), (x, h + rise - .02, -m)]); b.add(brick, p, [(s, 0, 0)] * 3, [(0, 1, 2)], p[:, [2, 1]] / MATS[brick]['size'], tint)
        if not b.far: # a line of mortar and a bargeboard edge
            for q in (0, 1): z0, z1 = (over, -m) if q == 0 else (-deep - over, -m); b.bar('ashlar', (x + s * .012, h - over * pitch, z0), (x + s * .012, h + rise, z1), .03, .06, '#b9b2a4', r=.002, cell=3)
    if plain: return rise
    # gutter on brackets
    t = np.linspace(math.pi, 2 * math.pi, 3 if b.far else 7); gz, gy = over + .055, h - over * pitch + .02; P = np.stack([np.stack([np.full(len(t), x), gy + np.sin(t) * .062, gz + np.cos(t) * .062], 1) for x in (x0, x1)]); b.sheet('paint', P, IRON, mid=(0, gy + .2, gz)); b.sheet('paint', P * (1, 1, 1) + (0, .006, 0), IRON, mid=(0, gy + .2, gz), flip=True)
    if not b.far: [b.box('metal', x - .012, gy - .07, over - .05, x + .012, gy + .0, gz - .04, IRON, r=.002) for x in np.arange(x0 + .4, x1, .9)]
    X = x0 + .1; b.tube('paint', [(X, gy - .06, gz), (X, gy - .2, gz - .02), (X, gy - .42, .1), (X, gy - .6, .07), (X, .25, .07)], .038, IRON, n=10, smooth=4)
    if not b.far:
        for y in np.arange(.9, h - .6, 1.4): b.rod('paint', (X, y, .07), (X, y + .06, .07), .046, IRON, 10); b.box('paint', X - .07, y + .01, .0, X + .07, y + .05, .03, IRON, r=.004)
    return rise
def stack(b, x, y, z, high, brick, tint, k, pots=3):
    """a chimney: corbelled brick, a mortar cap, and pots that don't quite match"""
    w, d = .62, .46 * pots + .12; s = [(0, 0), (.0, high - .42), (.03, high - .42), (.03, high - .35), (.06, high - .35), (.06, high - .2), (.02, high - .2), (.02, high)]
    for (g0, y0), (g1, y1) in zip(s, s[1:]):
        A = lambda g, yy: [(x - w / 2 - g, yy, z + d / 2 + g), (x + w / 2 + g, yy, z + d / 2 + g), (x + w / 2 + g, yy, z - d / 2 - g), (x - w / 2 - g, yy, z - d / 2 - g)]; P, Q = A(g0, y + y0), A(g1, y + y1)
        for i in range(4):
            j = (i + 1) % 4; p, q, t = np.array(P[i]), np.array(P[j]), np.array(Q[i])
            if y1 - y0 > 1e-6: quad(b, brick, p, q - p, t - p, tint, .4)
            else: o = np.array(Q[i]), np.array(Q[j]); n = [(0, 1 if g1 < g0 else -1, 0)] * 4; e = np.array([p, q, o[1], o[0]]); b.add(brick, e, n, [(0, 1, 2), (0, 2, 3)], e[:, [0, 2]] / 2, tint)
    b.box('ashlar', x - w / 2 - .02, y + high, z - d / 2 - .02, x + w / 2 + .02, y + high + .06, z + d / 2 + .02, '#a39b8c', r=.02)
    for i in range(pots):
        q = z - d / 2 + .06 + .23 + i * .46; t = ['#c98d5e', '#b5603c', '#d8c09a', '#a8583a'][(i + k) % 4]; H = [.5, .62, .4][(i * 2 + k) % 3]
        with b.at(x, y + high + .05, q): b.lathe('clay', [(.12, 0), (.125, .05), (.105, .08), (.092, H - .1), (.115, H - .08), (.118, H - .02), (.1, H), (.07, H), (.065, H - .12)], t, 18)
    if not b.far: # lead dressed up against the brick
        for s in ((1,) if x < W / 2 else (-1,)): b.bar('lead', (x + s * (w / 2 + .006), y - .4, z + d / 2 + .1), (x + s * (w / 2 + .006), y + .35, z - d / 2), .16, .008, LEAD, r=.001, cell=2)
def aerial(b, x, y, z, k):
    if b.far: return
    b.rod('metal', (x, y, z), (x, y + 1.5, z), .014, '#a9aeb2', 7); b.rod('metal', (x, y + 1.35, z - .5), (x, y + 1.35, z + .55), .01, '#a9aeb2', 6)
    for i in range(9): q = z - .46 + i * .115; w = .3 - i * .013; b.rod('metal', (x - w, y + 1.35, q), (x + w, y + 1.35, q), .005, '#b9bec2', 5)
def door(b, x0, x1, y0, y1, z, c, k, number=True):
    """six panels, a letterbox, a knocker, and a fanlight over it with the hall behind"""
    o = z - .14; T = y1 - .42; m = (x0 + x1) / 2
    for a, d in ((x0, x0 + .06), (x1 - .06, x1)): b.box('paint', a, y0, o - .06, d, y1, o + .03, WHITE, r=.004, cell=1)
    b.box('paint', x0, y1 - .06, o - .06, x1, y1, o + .03, WHITE); b.box('paint', x0, T, o - .06, x1, T + .06, o + .035, WHITE); quad(b, 'pane', (x0 + .06, T + .06, o - .02), (x1 - x0 - .12, 0, 0), (0, y1 - T - .12, 0), cell=9); room(b, x0 + .3, x1 - .3, T, y1 - .1, o - .06, k, 1.4)
    a, d = x0 + .06, x1 - .06; b.box('gloss', a, y0 + .01, o - .045, d, T, o, c, r=.004, cell=.5); H = T - y0; e = .1; w = (d - a - 3 * e) / 2
    for i in (0, 1):
        x = a + e + i * (w + e)
        for p, q in ((.09, .36), (.45, .76), (.83, .94)): panel(b, x, x + w, y0 + H * p, y0 + H * q, o + .0015, c, .016, .05, 'gloss')
    if b.far: return
    b.box('chrome', m - .13, y0 + H * .4, o, m + .13, y0 + H * .4 + .055, o + .008, '#d8b25a', r=.006); b.box('chrome', m - .1, y0 + H * .4 + .014, o + .008, m + .1, y0 + H * .4 + .04, o + .013, '#c39a40', r=.004)
    b.tube('chrome', [(m - .035, y0 + H * .72, o + .012), (m - .045, y0 + H * .69, o + .022), (m, y0 + H * .655, o + .03), (m + .045, y0 + H * .69, o + .022), (m + .035, y0 + H * .72, o + .012)], .009, '#d8b25a', n=8); b.rod('chrome', (m, y0 + H * .725, o), (m, y0 + H * .725, o + .02), .03, '#d8b25a', 16)
    with b.at(d - .06, y0 + 1.02, o, pitch=math.pi / 2): b.lathe('chrome', [(.028, 0), (.026, .006), (.01, .01), (.01, .03), (.026, .04), (.032, .055), (.024, .072), (0, .078)], '#d8b25a', 18)
    if number:
        with b.at(0, 0, .0): b.sign(f'no{k % 40}', .16, .1, words(str(2 + (k * 7) % 78), '#d8b25a', None, fit=.96, tall=.95), dots=420, mat='stick', at=(m, y0 + H * .8 + .0, o + .004))
def surround(b, x0, x1, y0, y1, z, kind, c=STONE):
    """round the front door: pillars and a hood on scrolled brackets, or plain dressed stone"""
    if kind == 0:
        for a, d in ((x0 - .2, x0), (x1, x1 + .2)):
            b.box('ashlar', a - .02, y0, z, d + .02, y0 + .22, z + .1, c, r=.006); b.box('ashlar', a, y0 + .22, z, d, y1 - .02, z + .07, c, r=.005, cell=.6); b.box('ashlar', a - .02, y1 - .02, z, d + .02, y1 + .06, z + .1, c, r=.008)
            if not b.far: [b.box('ashlar', a + .035 + i * .05, y0 + .32, z + .068, a + .06 + i * .05, y1 - .12, z + .076, c, r=.004, cell=2) for i in range(3)]
            m = (a + d) / 2; b.skin('ashlar', lambda U, V: np.stack([m + (V - .5) * .13, y1 + .28 - .24 * U, z + .05 + .3 * (1 - U) ** 1.6 + .03 * np.sin(U * 6)], -1), (0, 1, 8), (0, 1, 3), c); [b.add('ashlar', *side(m + s * .065, s, y1, z, c)) for s in (-1, 1) if not b.far]
        run(b, 'ashlar', [(z, y1 + .06), (z + .08, y1 + .06), (z + .09, y1 + .2), (z + .34, y1 + .27), (z + .36, y1 + .3), (z + .36, y1 + .36), (z + .3, y1 + .4), (z, y1 + .46)], x0 - .26, x1 + .26, c)
    else:
        run(b, 'ashlar', [(z - .02, y1), (z + .04, y1), (z + .055, y1 + .015), (z + .055, y1 + .22), (z + .1, y1 + .25), (z + .1, y1 + .29), (z, y1 + .32)], x0 - .16, x1 + .16, c)
        for a, d in ((x0 - .14, x0), (x1, x1 + .14)):
            for i, y in enumerate(np.arange(y0, y1 - .01, .3)): q = 0 if i % 2 else .06; b.box('ashlar', a - (q if a < x0 - .1 else 0), y + .003, z - .02, d + (q if a > x0 else 0), min(y1, y + .297), z + .03, c, r=.008, cell=1)
def side(x, s, y1, z, c):
    U = np.linspace(0, 1, 9); p = np.stack([np.full(9, x), y1 + .28 - .24 * U, z + .05 + .3 * (1 - U) ** 1.6 + .03 * np.sin(U * 6)], 1); q = p * (1, 1, 0) + (0, 0, z); a = np.vstack([p, q]); return a, [(s, 0, 0)] * 18, [t for i in range(8) for t in ((i, i + 1, i + 10), (i, i + 10, i + 9))], a[:, [2, 1]], c
def steps(b, x0, x1, z, n=2):
    for i in range(n): b.box('ashlar', x0 - .12, 0 if not i else .18 * 0, z, x1 + .12, .36 - .18 * i, z + .34 + .32 * i, light(STONE) * (.9 - .06 * i), r=.014, skip='-y')

def bay(b, x0, x1, k, brick, tint, floors=1, h=0.):
    """a canted bay with stone mullions, and a little roof of its own (or a gable, when it goes all the way up)"""
    d, s = .78, .5; pts = [np.array(q) for q in ((x0, 0.), (x0 + s, d), (x1 - s, d), (x1, 0.))]
    for f in range(floors):
        yb = G * f + (0 if f else 0); y0, y1, top = yb + (.92 if not f else .55), yb + 2.45, yb + G
        for i in range(3):
            p, q = pts[i], pts[i + 1]; L = np.linalg.norm(q - p); u = (q - p) / L; yaw = -math.atan2(u[1], u[0])
            with b.at(p[0], 0, p[1], yaw=yaw):
                quad(b, brick, (0, yb, 0), (L, 0, 0), (0, y0 - yb - .1, 0), tint); quad(b, 'ashlar' if f == floors - 1 else brick, (0, y1 + .2, 0), (L, 0, 0), (0, top - y1 - .2, 0), STONE if f == floors - 1 else tint); e = .09
                sash(b, (e, L - e, y0, y1), .02, k + i + f, bars=(1 if L > 1.4 else 0, 1), head=None, inside=False, sill=False)
        # sill and head run right round; posts at every corner
        for ya, yc, g in ((y0 - .1, y0, .05), (y1, y1 + .2, .03)): ring(b, 'ashlar', pts, ya, yc, g, STONE)
        for q in pts: b.rod('ashlar', (q[0], y0, q[1] - .02), (q[0], y1, q[1] - .02), .085, STONE, 8)
        room(b, x0 + .3, x1 - .3, y0, y1, -.1, k + f, 2.6); a, e = pts[1][0], pts[2][0]
        if k % 3 < 2: curtains(b, x0 + .1, x1 - .1, y0, y1, -.02, k + f, .16)
        if k % 3 == 2: slats(b, a + .03, e - .03, y0, y1, d - .12, .55)
        if f == 0 and not b.far: b.box('oak', a, y0 - .02, .1, e, y0 + .02, d - .1, '#e9e4d8'); pot(b, (a + e) / 2 + .2, y0 + .02, .4, k)
    top = G * floors; ring(b, 'ashlar', pts, top - .02, top + .1, .1, STONE)
    if floors == 1: # a hipped lead roof with rolls
        P = np.array([[(q[0] + (.1 if i == 3 else -.1 if i == 0 else 0), top + .1, q[1] + (.1 if 0 < i < 3 else 0)) for i, q in enumerate(pts)], [(x0 + .1, top + .5, .0), (x0 + s + .1, top + .5, .02), (x1 - s - .1, top + .5, .02), (x1 - .1, top + .5, .0)]]); 
        for i in range(3): p = np.array([P[0, i], P[0, i + 1], P[1, i + 1], P[1, i]]); n = unit(np.cross(p[1] - p[0], p[3] - p[0])[None])[0]; b.add('lead', p, [n] * 4, [(0, 1, 2), (0, 2, 3)], p[:, [0, 1]] / .5, LEAD)
        if not b.far:
            for i in (1, 2): b.rod('lead', P[0, i], P[1, i], .024, LEAD, 7)
            for t in (.33, .67): b.rod('lead', P[0, 1] * (1 - t) + P[0, 2] * t, P[1, 1] * (1 - t) + P[1, 2] * t, .018, LEAD, 6)
    else: # a gable end over it, boarded, with a finial
        m = (x0 + x1) / 2; w = (x1 - x0) / 2 + .12; r = w * .95; T = top + .1; p = np.array([(m - w + .1, T, d - .02), (m + w - .1, T, d - .02), (m, T + r - .1, d - .02)]); b.add('render', p, [(0, 0, 1)] * 3, [(0, 1, 2)], p[:, :2] / 2, '#efe8d8')
        for s_ in (-1, 1):
            b.bar('paint', (m + s_ * (w + .1), T - .1, d + .08), (m, T + r + .06, d + .08), .035, .2, WHITE, r=.006, cell=2)
            if not b.far: [b.bar('paint', (m + s_ * w * q, T, d), (m + s_ * w * q, T + r * (1 - q) - .1, d), .06, .02, '#5b3f2c', r=.003) for q in (.25, .5, .75)]
            a = np.array([(m + s_ * (w + .12), T - .1, d + .12), (m, T + r + .08, d + .12), (m, T + r + .08, -2.6), (m + s_ * (w + .12), T - .1, -2.6)]); n = unit(np.cross(a[1] - a[0], a[3] - a[0])[None])[0]; n = n * np.sign(n[1]); b.add('slate', a, [n] * 4, [(0, 1, 2), (0, 2, 3)], a[:, [2, 1]] / .7, np.array([.13, .15, .185]))
        if not b.far: b.bar('paint', (m, T + r - .1, d + .08), (m, T + r + .45, d + .08), .06, .06, WHITE, r=.01)
def ring(b, mat, pts, y0, y1, grow, c):
    """a band that follows the front of a bay"""
    n = len(pts); out = []
    for i, p in enumerate(pts): t = unit((pts[min(n - 1, i + 1)] - pts[max(0, i - 1)])[None])[0]; nrm = np.array([-t[1], t[0]]); e = [unit((pts[j + 1] - pts[j])[None])[0] for j in (i - 1, i) if 0 <= j < n - 1]; k = 1 / max(.5, (nrm @ np.array([-e[0][1], e[0][0]]))); out.append(p + nrm * grow * k)
    for i in range(n - 1):
        p, q, a, d = pts[i], pts[i + 1], out[i], out[i + 1]; A = np.array([a[0], y0, a[1]]); quad(b, mat, A, (d[0] - a[0], 0, d[1] - a[1]), (0, y1 - y0, 0), c)
        for y, s in ((y0, -1), (y1, 1)): v = np.array([(a[0], y, a[1]), (d[0], y, d[1]), (q[0], y, q[1]), (p[0], y, p[1])]); b.add(mat, v, [(0, s, 0)] * 4, [(0, 1, 2), (0, 2, 3)], v[:, [0, 2]], c)
def pot(b, x, y, z, k, k2=1.):
    if b.far: return
    with b.at(x, y, z, k=k2):
        b.lathe('clay', [(.06, 0), (.085, .12), (.095, .12), (.095, .15), (.08, .15), (.075, .13), (0, .13)], ['#b5603c', '#e6e0d2', '#4f7a86'][k % 3], 18); r = np.random.default_rng(k + 3)
        for i in range(14): a, t, l = r.uniform(0, 6.28), r.uniform(.3, 1.1), r.uniform(.12, .26); d = np.array([math.cos(a) * math.sin(t), math.cos(t), math.sin(a) * math.sin(t)]); leaf(b, np.array([0, .13, 0]), d, l, .035, ['#3f6b34', '#4f7f3c', '#5f8f48'][i % 3])
def leaf(b, p, d, l, w, c, mat='leaf', bend=.25):
    s = unit(np.cross(d, (0, 1, .1))[None])[0]; q = [p, p + d * l * .5 + s * w - (0, bend * l * .1, 0), p + d * l - (0, bend * l, 0), p + d * l * .5 - s * w - (0, bend * l * .1, 0)]; n = unit(np.cross(q[1] - q[0], q[2] - q[0])[None])[0]
    for e in (1, -1): b.add(mat, np.array(q) + n * e * .0006, [n * e] * 4, [(0, 1, 2), (0, 2, 3)], np.zeros((4, 2)), c)
def dentils(b, y, c, brick):
    if b.far: return run(b, 'ashlar', [(0, y - .16), (.07, y - .1), (.11, y), (0, y)], 0, W, c)
    run(b, 'ashlar', [(0, y - .25), (.03, y - .25), (.03, y - .19), (0, y - .19)], 0, W, c); run(b, 'ashlar', [(0, y - .08), (.1, y - .08), (.13, y - .05), (.13, y), (0, y)], 0, W, c)
    for x in np.arange(.06, W - .05, .19): b.box('ashlar', x, y - .19, 0, x + .1, y - .08, .085, c, r=.004, skip='-z', cell=1)

# ---------------------------------------------------------------- front gardens
def railings(b, x0, x1, y, z, c=IRON, high=.62):
    n = max(2, int((x1 - x0) / (.4 if b.far else .115)))
    for yy in (y + .08, y + high - .1): b.box('paint', x0, yy, z - .012, x1, yy + .02, z + .012, c, r=.003, cell=4)
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n; b.rod('paint', (x, y, z), (x, y + high, z), .009, c, 6)
        if not b.far:
            with b.at(x, y + high - .02, z): b.lathe('paint', [(.006, 0), (.022, .025), (.012, .05), (.018, .06), (0, .11)], c, 7)
def pier(b, x, z, h, brick, tint, k):
    w = .36; [quad(b, brick, o, u, (0, h, 0), tint, .4) for o, u in (((x - w / 2, 0, z + w / 2), (w, 0, 0)), ((x + w / 2, 0, z + w / 2), (0, 0, -w)), ((x + w / 2, 0, z - w / 2), (-w, 0, 0)), ((x - w / 2, 0, z - w / 2), (0, 0, w)))]
    with b.at(x, h, z): b.box('ashlar', -.24, 0, -.24, .24, .07, .24, STONE, r=.012); (b.lathe('ashlar', [(.1, .06), (.06, .1), (.13, .16), (.155, .25), (.12, .35), (.05, .4), (0, .405)], STONE, 20) if k % 2 else b.sheet('ashlar', np.array([[(-.21, .07, .21), (.21, .07, .21), (.21, .07, -.21), (-.21, .07, -.21)], [(-.001, .2, .001), (.001, .2, .001), (.001, .2, -.001), (-.001, .2, -.001)]]), STONE, around=True, mid=True))
def bin_(b, x, z, c, lid=None, yaw=0.):
    """a wheelie bin"""
    with b.at(x, 0, z, yaw=yaw):
        lid = lid or c; q = lambda w, d, y, o=0.: [(-w / 2, y, d / 2 + o), (w / 2, y, d / 2 + o), (w / 2, y, -d / 2 + o), (-w / 2, y, -d / 2 + o)]; rows = [q(.4, .42, .06), q(.5, .56, .92), q(.5, .56, .92), q(.56, .62, .93), q(.56, .62, .93), q(.56, .62, .98)]; b.sheet('plastic', np.array(rows), c, around=True, closed=(True, True), mid=True)
        b.skin('plastic', lambda U, V: np.stack([(V - .5) * .6, .985 + .07 * np.sin(np.clip(U, .03, .97) * 3.14) ** .5 * np.clip(np.minimum(V, 1 - V) * 12, 0, 1), .33 - U * .7], -1), (0, 1, 9), (0, 1, 9), lid, mid=(0, 0, 0)); b.rod('plastic', (-.22, .97, -.4), (.22, .97, -.4), .016, c, 8)
        for s in (-1, 1): b.rod('rubber', (s * .2, .1, -.2), (s * .26, .1, -.2), .1, '#1b1d1f', 18); b.box('plastic', s * .16 - .02, .9, -.42, s * .16 + .02, .98, -.28, c, r=.004)
        if not b.far: b.sign('bin', .2, .14, words('NO HOT\nASHES', '#e8e8e4', None, fit=.9, tall=.8), dots=420, mat='stick', at=(0, .62, .262), pitch=.07)
def front(b, k, brick, tint, dx, hedge=False):
    """the little garden: a wall or railings, a gate, a tiled path and the bins. dx: the middle of the front door"""
    z, g = 3.05, .55; a, d = dx - g, dx + g; r = k % 3; H = .5
    for x0, x1 in ((.05, a - .18), (d + .18, W - .02)):
        if x1 - x0 < .25: continue
        for s in (1, -1): quad(b, brick, (x0 if s > 0 else x1, 0, z + s * .11), (s * (x1 - x0), 0, 0), (0, H, 0), tint)
        for x, s in ((x0, -1), (x1, 1)): quad(b, brick, (x, 0, z - s * .11), (0, 0, s * .22), (0, H, 0), tint)
        run(b, 'ashlar', [(z - .15, H), (z - .15, H + .05), (z - .1, H + .08), (z + .1, H + .08), (z + .15, H + .05), (z + .15, H), (z - .15, H)], x0 - .02, x1 + .02, STONE)
        if r != 1: railings(b, x0 + .08, x1 - .08, H + .08, z)
    [pier(b, x, z, .95, brick, tint, k) for x in (a, d) if .1 < x < W - .1]
    # an iron gate, not quite shut
    with b.at(a + .2, 0, z, yaw=[.0, -.5, -1.1][k % 3]):
        n = 5 if b.far else 8; w = 2 * g - .42
        for y in (.1, .5, .86): b.box('paint', 0, y, -.012, w, y + .025, .012, IRON, r=.003)
        for i in range(n): x = i * w / (n - 1); b.rod('paint', (x, .06, 0), (x, .95 + .12 * math.sin(i / (n - 1) * 3.14), 0), .01, IRON, 6)
    # black and white tiles down the path, a brick on edge either side
    N = 8 if not b.far else 1; L = z - .9; M = int(L / (2 * g - .3) * N) if N > 1 else 1; w = (2 * g - .3) / N; P, C, I = [], [], []; x0 = dx - g + .15; r2 = np.random.default_rng(k)
    for j in range(M):
        for i in range(N): q = len(P); x, zz = x0 + i * w, .85 + j * L / M; P += [(x, .021, zz + L / M), (x + w, .021, zz + L / M), (x + w, .021, zz), (x, .021, zz)]; C += [(light('#e8e1d0') if (i + j) % 2 else light('#34383d') if k % 2 else light('#9a4a34')) * r2.uniform(.8, 1.05) if N > 1 else light('#a49c8d')] * 4; I += [(q, q + 1, q + 2), (q, q + 2, q + 3)]
    P = np.array(P); b.add('clay', P, np.tile((0, 1, 0), (len(P), 1)), I, P[:, [0, 2]] / .6, np.array(C)); [b.box('clay', x - .05, 0, .85, x + .05, .05, z, '#7c4a38', r=.008, cell=.8, skip='-y') for x in (x0 - .05, dx + g - .1)]
    far = W * .8 if dx < W / 2 else W * .2; B = [('#2f5e45', None), ('#2c3238', '#2459a0'), ('#5c4030', None)]
    for i in range(1 + k % 2): c, lid = B[(k + i) % 3]; bin_(b, (d + .72 if dx < W / 2 else a - .72) + (.66 * i if dx < W / 2 else -.66 * i), .5, c, lid, .06 * (-1) ** i)
    if not b.far and k % 4 == 1: bike(b, far, 1.4, .3 + math.pi / 2, k)
def bike(b, x, z, yaw, k):
    """a bicycle, leaning on nothing in particular"""
    c = ['#b5352c', '#2f6f8a', '#e0a63a', '#3a3f45'][k % 4]
    with b.at(x, 0, z, yaw=yaw):
        A, B, C_, D, H = np.array([-.5, .33, 0]), np.array([.53, .33, 0]), np.array([-.08, .28, 0]), np.array([-.2, .8, 0]), np.array([.36, .82, 0]); h2 = np.array([.39, .7, 0])
        for q in (A, B):
            with b.at(*q, pitch=math.pi / 2): t = np.linspace(0, 6.283, 33)[:-1]; b.tube('rubber', np.stack([np.cos(t) * .325, 0 * t, np.sin(t) * .325], 1), .017, '#1c1e20', n=7, smooth=1, closed=True); b.tube('metal', np.stack([np.cos(t) * .305, 0 * t, np.sin(t) * .305], 1), .011, '#c5cacd', n=6, smooth=1, closed=True)
            b.rod('metal', q - (0, 0, .045), q + (0, 0, .045), .02, '#9aa0a5', 10)
            if not b.far: [b.rod('metal', q + (0, 0, .03 * (-1) ** i), q + (math.cos(i * .3927) * .3, math.sin(i * .3927) * .3, 0), .0016, '#c5cacd', 4) for i in range(16)]
        for p, q, r in ((C_, D, .016), (C_, h2, .018), (D, H, .015), (D + (.01, -.06, 0), A, .009), (C_, A, .01), (h2, H, .019), (h2, B, .012)): b.rod('gloss', p, q, r, c, 9)
        b.rod('metal', D, D + (-.04, .15, 0), .012, '#9aa0a5', 8); b.cushion('hide', -.38, .93, -.07, -.12, .99, .07, '#2a2523', puff=.01, n=4); b.rod('metal', H, H + (.02, .1, 0), .011, '#9aa0a5', 8); b.tube('metal', [H + (.0, .1, -.27), H + (.05, .11, -.2), H + (.04, .1, 0), H + (.05, .11, .2), H + (.0, .1, .27)], .011, '#9aa0a5', n=8); [b.rod('rubber', H + (-.0, .1, s * .27), H + (.045, .108, s * .19), .016, '#222', 8) for s in (-1, 1)]
        with b.at(*C_, pitch=math.pi / 2): b.lathe('metal', [(.085, .03), (.09, .034), (.085, .038)], '#8d9297', 24)
        for s in (-1, 1): b.rod('metal', C_ + (0, 0, s * .05), C_ + (s * .16, -s * .06, s * .06), .009, '#8d9297', 6); b.box('rubber', -.08 + s * .16 - .04, .28 - s * .06 - .01, s * .11 - .04, -.08 + s * .16 + .04, .28 - s * .06 + .01, s * .11 + .04, '#222')

# ---------------------------------------------------------------- houses
PAINTS = ['#24507a', '#9c2f28', '#2c6348', '#d9a02c', '#2a2e34', '#6f3a62', '#3c8285', '#cfcabd']
WASH = ['#f0e6d2', '#e8c99a', '#a9c3cf', '#e9b6a3', '#b6c9ae', '#e6e2e4']
def house(k):
    """k picks everything: the brick, a bay or not, how the door is dressed, the roof"""
    def f(b, garden=True):
        r = np.random.default_rng(k * 13 + 5); b.r = np.random.default_rng(k); kind = k % 8; painted = kind in (2, 6); brick = ['red', 'stock', 'render', 'dark', 'red', 'stock', 'render', 'red'][kind]; tint = light(WASH[k % 6]) if painted else light(['#ffffff', '#f3e6d6', '#ffffff', '#efe2d8'][k % 4]); flip = k % 2; h = 5.95 + (0 if kind != 3 else 2.75); fl = 3 if kind == 3 else 2; X = (lambda t: W - t) if flip else (lambda t: t)
        def hole(a, d, y0, y1): p, q = sorted((X(a), X(d))); return p, q, y0, y1
        D = hole(.5, 1.46, .36, 2.72); has = kind in (0, 3, 4, 7); full = kind in (4,); bx = hole(2.35, 4.95, 0, 0); H = [D]; wins = []
        if not has: wins.append(hole(2.7, 4.55, .95, 2.5) if kind != 5 else hole(2.45, 3.45, .95, 2.5)); wins += [hole(3.95, 4.95, .95, 2.5)] if kind == 5 else []
        for i in range(1, fl): y = G * i + .6; wins += [hole(.48, 1.48, y, y + 1.62)] + ([] if full else [hole(2.75, 4.5, y, y + 1.62)] if kind in (0, 7) else [hole(2.35, 3.35, y, y + 1.62), hole(3.95, 4.95, y, y + 1.62)])
        H += wins; cut = [(bx[0] + .12, bx[1] - .12, .9 + G * i, 2.5 + G * i) for i in range(2 if full else 1)] if has else []; wall(b, brick, 0, W, 0, h, 0, H + cut, tint)
        head = 'stone' if painted or kind in (3, 7) else 'arch'
        for i, w in enumerate(wins): sash(b, w, 0, k * 5 + i, bars=(3, 2) if painted and w[1] - w[0] > 1.5 else (2, 1) if w[1] - w[0] > 1.5 else (1, 1 + (k % 3 == 0)), head=head, brick=brick, tint=tint)
        for x, s in ((0, -1), (W, 1)): quad(b, brick, (x, 0, -8 if s < 0 else 0), (0, 0, 8 if s < 0 else -8), (0, h, 0), tint, 1.5)
        quad(b, brick, (W, 0, -8), (-W, 0, 0), (0, h, 0), tint, 2); c = PAINTS[(k * 3 + 1) % 8]; door(b, *D, 0, c, k); surround(b, *D, 0, k % 2 if not painted else 0); steps(b, D[0], D[1], 0)
        run(b, 'ashlar', [(0, 0), (.06, 0), (.06, .3), (.03, .34), (0, .36)], 0, D[0] - .2, STONE); run(b, 'ashlar', [(0, 0), (.06, 0), (.06, .3), (.03, .34), (0, .36)], D[1] + .2, W, STONE)
        for i in range(1, fl): 
            if not painted and not has: run(b, 'ashlar', [(0, G * i + .02), (.03, G * i + .02), (.045, G * i + .05), (.045, G * i + .17), (0, G * i + .21)], 0, W, STONE)
        dentils(b, h, WHITE if painted else STONE, brick)
        if painted and not b.far: # corner stones
            for x, s in ((0, 1), (W, -1)):
                for i, y in enumerate(np.arange(.38, h - .5, .32)): w = .34 if i % 2 else .22; b.box('ashlar', *sorted((x, x + s * w))[:1], y, -.01, sorted((x, x + s * w))[1], y + .305, .022, '#efe9dc', r=.008, cell=1)
        if has: bay(b, bx[0], bx[1], k, brick, tint, 2 if full else 1)
        rise = roof(b, h, k, brick=brick, tint=tint); S = X(.31); stack(b, S if not flip else W - .31, h + .9, -2.6, rise + .35, brick, tint, k, 3 + k % 2)
        if k % 3 == 0: aerial(b, .5 if not flip else W - .5, h + rise + .8, -2.9, k)
        if kind in (1, 6): dormer(b, X(2.9), h, k, brick)
        elif kind in (2, 7, 5): [light_(b, X(x), h, t) for x, t in ((1.9, .4), (3.7, .4))[:1 + k % 2]]
        if kind in (0, 5) and not b.far: box_of_flowers(b, wins[-1], k)
        if not b.far: lamp_by_door(b, D[1] + .34 if not flip else D[0] - .34, 2.15, k)
        if garden: front(b, k, brick if not painted else 'red', '#ffffff' if painted else tint, (D[0] + D[1]) / 2)
    return f
def dormer(b, x, h, k, brick):
    p = .68; z0 = -1.0; y0 = h - z0 * p - .02; w = 1.5; H = 1.35; a, d = x - w / 2, x + w / 2; wall(b, 'render', a, d, y0, y0 + H, z0, [(a + .17, d - .17, y0 + .2, y0 + H - .1)], '#7c8288', .06); sash(b, (a + .17, d - .17, y0 + .2, y0 + H - .1), z0 + .04, k + 9, head=None, bars=(1, 1), sill=False); D = H / p
    for s, q in ((-1, a), (1, d)): v = np.array([(q, y0, z0), (q, y0 + H, z0), (q, y0 + H, z0 - D)]); b.add('slate', v, [(s, 0, 0)] * 3, [(0, 1, 2)], v[:, [2, 1]] / .7, np.array([.15, .16, .19]))
    b.box('lead', a - .12, y0 + H, z0 - D - .1, d + .12, y0 + H + .07, z0 + .16, LEAD, r=.012, cell=2); b.box('paint', a - .08, y0 + H - .1, z0, d + .08, y0 + H, z0 + .1, WHITE, r=.006)
    if not b.far: [b.rod('lead', (x + q, y0 + H + .07, z0 + .14), (x + q, y0 + H + .07, z0 - D), .02, LEAD, 6) for q in (-.4, 0, .4)]
def light_(b, x, h, t):
    """a rooflight lying in the slope"""
    p = .68; a = math.atan(p); z = .3 - 4.3 * t; y = h - z * p + .03
    with b.at(x, y, z, pitch=-(math.pi / 2 - a)): b.box('metal', -.43, -.55, 0, .43, .55, .07, '#4b5056', r=.01); b.box('metal', -.36, -.48, .05, .36, .48, .075, '#2a2e33', r=.004); quad(b, 'chrome', (-.34, -.46, .078), (.68, 0, 0), (0, .92, 0), '#4d6070', 1)
def box_of_flowers(b, w, k):
    x0, x1, y = w[0] + .05, w[1] - .05, w[2] - .02; b.box('oak', x0, y - .02, .06, x1, y + .17, .25, '#6a7f74' if k % 2 else '#c9b590', r=.006); r = np.random.default_rng(k + 90)
    for i in range(int((x1 - x0) * 95)):
        p = np.array([r.uniform(x0 + .03, x1 - .03), y + .15, r.uniform(.09, .23)]); t = r.uniform(0, 6.28); l = r.uniform(.08, .2); trail = r.random() < .3; d = unit(np.array([[math.cos(t) * .5, .9 if not trail else -.2, math.sin(t) * .4 + (.7 if trail else .1)]]))[0]; leaf(b, p, d, l, .02, ['#3f6b34', '#55853f', '#6b9a4c'][i % 3])
        if i % 2 == 0:
            q = p + d * l * 1.05; c = ['#d8433a', '#f2efe6', '#e58bb2', '#f0b93a', '#8d6cc4'][(k + i // 2 % 3) % 5]
            for e in range(5): u = e * 1.2566; leaf(b, q, unit(np.array([[math.cos(u), .35, math.sin(u) + .4]]))[0], .035, .013, c, bend=0)
def lamp_by_door(b, x, y, k):
    with b.at(x, y, 0):
        b.box('metal', -.04, -.08, 0, .04, .08, .015, IRON, r=.006); b.tube('metal', [(0, .02, .01), (0, .1, .07), (0, .1, .12), (0, .06, .14)], .008, IRON, n=7)
        with b.at(0, -.1, .14): b.lathe('metal', [(.02, .16), (.075, .13), (.08, .12)], IRON, 6, sharp=.1); b.lathe('metal', [(.045, 0), (.05, .01), (0, .01)], IRON, 6); b.rod('lamp', (0, .015, 0), (0, .115, 0), .026, '#ffffff', 10); [b.rod('metal', (math.cos(a) * .047, .005, math.sin(a) * .047), (math.cos(a) * .072, .125, math.sin(a) * .072), .004, IRON, 4) for a in np.arange(6) * 1.047]

# ---------------------------------------------------------------- shops
def text(s, c, serif=False): return words(s, c, None, weight='ExtraBold' if not serif else 'Black', fit=.97, tall=.8)
def spread(r, x0, x1, n, j=.3): s = (x1 - x0) / n; return [x0 + (i + .5) * s + r.uniform(-j, j) * s for i in range(n)]
def crate(b, x, y, z, fill, k, yaw=0., tip=.35, w=.44, d=.32):
    """a slatted wooden box, tipped towards you, heaped with something"""
    with b.at(x, y, z, yaw=yaw, pitch=tip):
        for q in (0, 1, 2): yy = .015 + q * .065; [b.box('oak', -w / 2, yy, s * d / 2 - .006, w / 2, yy + .052, s * d / 2 + .006, '#d8b98a', r=0, cell=1) for s in (-1, 1)]; [b.box('oak', s * w / 2 - .006, yy, -d / 2, s * w / 2 + .006, yy + .052, d / 2, '#cfae7c', r=0, cell=1) for s in (-1, 1)]
        b.box('oak', -w / 2, 0, -d / 2, w / 2, .012, d / 2, '#a98a60', r=0); r = np.random.default_rng(k)
        if b.far: b.box('leaf', -w / 2 + .01, .05, -d / 2 + .01, w / 2 - .01, .2, d / 2 - .01, fill[0]); return
        c, size, shape = fill[:3]; n = int(w * d / (size * size * 3.1)) + 1; nx = max(2, int(w / (size * 2))); nz = max(2, int(d / (size * 2)))
        for lay in range(2):
            for i in range(nx - lay):
                for j in range(nz - lay):
                    x_, z_ = -w / 2 + size + (i + lay * .5) * (w - 2 * size) / max(1, nx - 1) + r.normal() * size * .12, -d / 2 + size + (j + lay * .5) * (d - 2 * size) / max(1, nz - 1); y_ = .15 + lay * size * 1.2 + r.normal() * size * .15
                    with b.at(x_, y_, z_, yaw=r.uniform(0, 6), pitch=r.uniform(-.5, .5)): t = light(c) * r.uniform(.75, 1.15); b.lathe('gloss' if shape == 'round' else 'leaf', [(size * .8, -size * .5), (size, 0), (size * .72, size * .68), (0, size * .86)] if shape == 'round' else [(size * .5, -size * 1.2), (size * .62, 0), (size * .45, size * 1.2), (0, size * 1.6)], t, 7)
FRUIT = [('#c4261d', .036, 'round'), ('#e8871e', .04, 'round'), ('#7fae3a', .037, 'round'), ('#d9b62f', .036, 'round'), ('#6f3f6d', .026, 'round'), ('#d8d0b0', .03, 'round'), ('#c6402c', .03, 'round'), ('#3f7a3a', .04, 'long'), ('#e0762a', .024, 'long')]
def loaf(b, x, y, z, k, s=1.):
    c = ['#b9793a', '#a8642c', '#c98f4e', '#8a5226'][k % 4]
    with b.at(x, y, z, yaw=k * .7, k=s): b.skin('hide', lambda U, V: np.stack([(U - .5) * .3, .05 + .062 * np.sin(np.clip(U, .02, .98) * 3.14) ** .45 * np.sin(V) + .006 * np.sin(U * 26) * (np.sin(V) > .3), .07 * np.sin(np.clip(U, .02, .98) * 3.14) ** .45 * np.cos(V)], -1), (0, 1, 14), (0, 6.283, 12), c, around=True)
def shelves(b, x0, x1, z, ys, c, fill, deep=.32, back=None):
    """stock on the wall at the back of a shop"""
    if back: quad(b, 'room', (x0, ys[0], z + .01), (x1 - x0, 0, 0), (0, ys[-1] - ys[0] + .4, 0), light(back) * .6)
    r = np.random.default_rng(int(x0 * 100) + len(ys)); [b.box('oak', x0, y - .03, z, x1, y, z + deep, c, r=.003, cell=2) for y in ys]; [b.box('oak', x, ys[0] - .03, z, x + .03, ys[-1] + .35, z + deep, c, r=.003, cell=2) for x in (x0, x1 - .03, *( [(x0 + x1) / 2] if x1 - x0 > 2 else []))]
    if b.far: [quad(b, 'room', (x0, y, z + deep - .05), (x1 - x0, 0, 0), (0, .24, 0), light('#9a7a5c') * .6) for y in ys]; return
    for y in ys: fill(b, r, x0 + .06, x1 - .06, y, z + .04, deep)
def bookish(b, r, x0, x1, y, z, deep):
    x = x0
    while x < x1 - .03: w, h = r.uniform(.018, .045), r.uniform(.17, .25); b.box('card', x, y, z, x + w - .002, y + h, z + deep - .09, ['#7c2a23', '#1f3a5c', '#2f5d43', '#d9a441', '#e8e0cc', '#4b3a5a', '#c46a3c', '#2b2f36'][r.integers(8)], r=0, cell=1); x += w + (r.uniform(.05, .2) if r.random() < .05 else 0)
def jars(b, r, x0, x1, y, z, deep):
    for x in np.arange(x0 + .06, x1 - .04, .125): h = r.uniform(.12, .2); c = ['#d8a24a', '#7f8f4e', '#b0533a', '#e2d3ac', '#5a3a2a', '#8a4a5a'][r.integers(6)]; b.rod('gloss', (x, y, z + deep * .4), (x, y + h, z + deep * .4), .046, c, 10); b.rod('metal', (x, y + h, z + deep * .4), (x, y + h + .02, z + deep * .4), .043, '#c9a45a', 10)
def loaves(b, r, x0, x1, y, z, deep): [loaf(b, x, y, z + deep * .5, i + int(y * 10), r.uniform(.85, 1.1)) for i, x in enumerate(np.arange(x0 + .15, x1 - .1, .27))]
def parts(b, r, x0, x1, y, z, deep):
    for x in np.arange(x0 + .1, x1 - .05, .22): w, h = r.uniform(.12, .2), r.uniform(.12, .26); b.box('card', x - w / 2, y, z + .02, x + w / 2, y + h, z + deep - .06, ['#c43c2c', '#26476e', '#e7e2d6', '#e0a63a', '#2a2e33', '#4f8a7a'][r.integers(6)], r=.004, cell=1)
def pendant(b, x, z, y, c='#2a2e33', top=3.2):
    b.rod('metal', (x, y + .2, z), (x, top, z), .005, '#222', 5)
    with b.at(x, y, z): b.lathe('gloss', [(.17, 0), (.15, .07), (.06, .16), (.025, .2), (0, .2)], c, 20); b.rod('lamp', (0, -.01, 0), (0, .07, 0), .04, '#ffffff', 10)
def bouquet(b, x, y, z, k, high=.55):
    """a galvanised bucket of cut flowers"""
    with b.at(x, y, z):
        b.lathe('metal', [(.09, 0), (.125, .26), (.132, .265), (.125, .27), (.115, .26), (.1, .05), (0, .05)], '#b8bdc0', 18); r = np.random.default_rng(k); n = 5 if b.far else 15; c = ['#d8433a', '#f0b93a', '#e58bb2', '#f4f0e6', '#8d6cc4', '#f07f4a'][k % 6]
        for i in range(n):
            a, t = r.uniform(0, 6.28), r.uniform(.05, .42); d = np.array([math.cos(a) * math.sin(t), math.cos(t), math.sin(a) * math.sin(t)]); p = np.array([0, .16, 0]); q = p + d * r.uniform(.8, 1.05) * high; b.rod('leaf', p, q, .004, '#4a7a34', 4); [leaf(b, p + (q - p) * g, unit(np.array([[math.cos(a + g * 9), .6, math.sin(a + g * 9)]]))[0], .13, .02, '#3f6f30') for g in (.45, .65, .8)]
            for e in range(9): u = e * 2.4; w = .25 + e * .09; leaf(b, q, unit(np.array([[math.cos(u) * w, .9 - w * .5, math.sin(u) * w]]))[0], .055, .02, light(c) * (1.1 - e * .04), bend=.1)
def cafe_set(b, x, z, c, k):
    with b.at(x, 0, z, yaw=.1 * (-1) ** k):
        b.lathe('metal', [(.24, 0), (.24, .015), (.05, .03), (.028, .06), (.028, .7), (.05, .715), (0, .715)], IRON, 24); b.lathe('oak', [(.0, .715), (.34, .715), (.35, .725), (.35, .738), (.34, .745), (0, .745)], '#d9bd92', 32); b.lathe('metal', [(.351, .717), (.357, .722), (.357, .741), (.351, .746)], '#b58a4a', 32)
        if not b.far: [cup(b, s * .15, .745, .1 * s) for s in (-1, 1)]; pot(b, 0, .745, 0, k, .5)
        for s in (-1, 1): bistro(b, s * .72, 0, s * -math.pi / 2, c)
def cup(b, x, y, z):
    with b.at(x, y, z): b.lathe('gloss', [(0, 0), (.05, .002), (.065, .01), (.062, .012), (.03, .006), (.026, .012), (.04, .05), (.042, .062), (.038, .062), (.034, .045), (0, .045)], WHITE, 16); b.lathe('gloss', [(.037, .052), (0, .053)], '#5a3522', 14)
def bistro(b, x, z, yaw, c):
    """a folding chair, faces +z"""
    with b.at(x, 0, z, yaw=yaw):
        for s in (-1, 1): b.bar('paint', (s * .19, 0, -.22), (s * .19, .45, .17), .012, .022, c, r=.003); b.bar('paint', (s * .17, 0, .22), (s * .19, .88, -.21), .012, .022, c, r=.003)
        [b.box('oak', -.2, .445, -.16 + i * .062, .2, .46, -.11 + i * .062, '#c39a68' if c != WHITE else c, r=.004, cell=1) for i in range(6)]; [b.bar('oak', (-.19, y, -.21 + (.88 - y) * .42 - .012), (.19, y, -.21 + (.88 - y) * .42 - .012), .045, .012, '#c39a68', r=.004, up=(0, 1, .4), cell=1) for y in (.7, .765, .83)]
def board(b, x, z, lines, c, yaw=0.):
    """an A-board, chalked up for the day"""
    with b.at(x, 0, z, yaw=yaw):
        for s in (1, -1):
            with b.at(0, 0, .2 * s, yaw=0 if s > 0 else math.pi, pitch=-.2):
                b.box('oak', -.29, 0, -.012, .29, .95, .012, '#8a5f3a', r=.006); b.box('paint', -.245, .12, .01, .245, .9, .014, '#23282b', r=.001)
                if s > 0: b.sign('board' + lines[0], .46, .74, chalk(lines, c), dots=560, mat='sign', at=(0, .51, .0155))
def chalk(lines, c):
    def f(d, w, h, im):
        d.rectangle((0, 0, w, h), fill='#262b2e'); F = FONT('Black', h * .13); s = h * .13
        while d.textlength(lines[0], font=F) > w * .86: s *= .94; F = FONT('Black', s)
        d.text((w / 2, h * .16), lines[0], font=F, fill=c, anchor='mm'); d.line((w * .2, h * .27, w * .8, h * .27), fill='#e8e4da', width=int(h * .006))
        for i, t in enumerate(lines[1:]):
            s = h * .085; F = FONT('Medium', s)
            while d.textlength(t, font=F) > w * .86: s *= .94; F = FONT('Medium', s)
            d.text((w / 2, h * (.4 + i * .14)), t, font=F, fill='#ece8de', anchor='mm')
    return f
def awning(b, x0, x1, c, y=2.92, out=1.35, drop=.62):
    """striped canvas on folding arms; it sags a little, and has a scalloped edge"""
    n = int(round((x1 - x0) / .3)); w = (x1 - x0) / n; r = np.random.default_rng(4)
    for i in range(n):
        a, d = x0 + i * w, x0 + (i + 1) * w; t = c if i % 2 else '#f1ebdc'; f = lambda U, V, a=a, d=d: np.stack([a + (d - a) * V, y - drop * U - .05 * np.sin(U * 3.14) + .012 * np.sin((a + (d - a) * V) * 3.1), .12 + out * U], -1); b.skin('canvas', f, (0, 1, 7), (0, 1, 2), t); b.skin('canvas', lambda U, V, f=f: f(U, V) - (0, .006, 0), (0, 1, 4), (0, 1, 1), light(t) * .7, mid=(0, 9, 0))
        g = lambda U, V, a=a, d=d: np.stack([a + (d - a) * V, y - drop + .012 * np.sin((a + (d - a) * V) * 3.1) - U * (.15 + .07 * np.sin(V * 3.14)), .12 + out + .012 * U + .008 * np.sin(V * 6 + i) * U], -1); b.skin('canvas', g, (0, 1, 3), (0, 1, 6), t); b.skin('canvas', lambda U, V, g=g: g(U, V) - (0, 0, .004), (0, 1, 2), (0, 1, 4), light(t) * .8, mid=(0, 0, 9))
    b.rod('metal', (x0, y - .02, .1), (x1, y - .02, .1), .055, '#d8d4ca', 12); b.rod('metal', (x0, y - drop - .015, .1 + out), (x1, y - drop - .015, .1 + out), .018, '#d8d4ca', 10)
    if not b.far:
        for x, s in ((x0 + .12, 1), (x1 - .12, -1)): b.rod('metal', (x, y - .18, .05), (x + s * .5, y - drop * .5 - .16, .1 + out * .5), .016, '#c9c5bb', 8); b.rod('metal', (x + s * .5, y - drop * .5 - .16, .1 + out * .5), (x, y - drop - .03, .08 + out), .016, '#c9c5bb', 8)
def shopfront(b, name, c, ink_, floor='tile', dx=(2.2, 3.3), rise=.5, serif=False, inner='#e6dcc8', back='#b98f66', transom=True):
    """pilasters, scrolled brackets, a fascia with the name on, big panes on a panelled base, and a door set back between them"""
    quad(b, 'paving', (0, .012, 3.16), (W, 0, 0), (0, 0, -3.16), '#e8e6e0', cell=2.) # its forecourt
    d0, d1 = dx; T = 2.72; rec = .75; D = 4.2; dk = light(c) * .8; P = lambda *a, m='gloss', **q: b.box(m, *a, c, **{'r': .006, 'cell': 1., **q})
    for x in (0., W - .3):
        P(x, 0, -.05, x + .3, .4, .14, r=.012); P(x + .02, .4, -.05, x + .28, T, .1); panel(b, x + .06, x + .24, .5, T - .12, .1015, c, .014, .04, 'gloss'); P(x, T, -.05, x + .3, T + .09, .16, r=.012)
        m = x + .15; b.skin('gloss', lambda U, V, m=m: np.stack([m + (V - .5) * .22, T + .62 - .52 * U, .12 + .17 * (1 - U) ** 1.4 + .035 * np.sin(U * 6.3)], -1), (0, 1, 10), (0, 1, 3), c); [b.box('gloss', m + s * .11 - .008, T + .09, -.02, m + s * .11 + .008, T + .62, .16, c, r=.003) for s in (-1, 1)]
    P(.3, T, -.05, W - .3, T + .09, .06); b.box('gloss', .3, T + .09, -.05, W - .3, T + .62, .05, c, r=.004); run(b, 'gloss', [(0, T + .62), (.14, T + .62), (.17, T + .66), (.26, T + .69), (.3, T + .72), (.3, T + .77), (.0, T + .82)], -.0, W, c); run(b, 'lead', [(0, T + .82), (.31, T + .775), (.31, T + .785), (0, T + .84)], 0, W, LEAD)
    b.sign('name' + name, 4.6, .4, text(name, ink_, serif), dots=215, mat='stick', at=(W / 2, T + .355, .053))
    if not b.far: [(b.tube('metal', [(x, T + .75, .28), (x, T + .98, .32), (x, T + .98, .52), (x, T + .86, .56)], .011, IRON, n=7), b.rod('metal', (x - .0, T + .72, .56), (x, T + .87, .56), .075, IRON, 14, r1=.02), b.rod('lamp', (x, T + .715, .56), (x, T + .74, .56), .05, '#ffffff', 10)) for x in (.95, W / 2, W - .95)]
    # windows either side of the lobby
    glass = [((.3, 0), (d0, 0)), ((d0, 0), (d0 + .12, -rec)), ((d1 - .12, -rec), (d1, 0)), ((d1, 0), (W - .3, 0))]
    for i, (p, q) in enumerate(glass):
        p, q = np.array(p), np.array(q); L = np.linalg.norm(q - p); u = (q - p) / L
        with b.at(p[0], 0, p[1], yaw=-math.atan2(u[1], u[0])):
            b.box('gloss', 0, 0, -.06, L, rise, .0, c, r=.004, cell=.6); b.box('gloss', 0, 0, -.06, L, .1, .015, c, r=.004); n = max(1, round(L / .62)); [panel(b, L * (k + .1) / n, L * (k + .9) / n, .15, rise - .06, .0015, c, .014, .045, 'gloss') for k in range(n)]
            b.box('gloss', -.02, rise, -.09, L + .02, rise + .05, .035, c, r=.012, cell=1); y1 = T - (.45 if transom else 0); n = max(1, round(L / 1.)); g = .028
            for k in range(n + 1): x = L * k / n; b.box('gloss', x - g, rise + .05, -.06, x + g, T, .012, c, r=.01, cell=2)
            b.box('gloss', 0, T - .05, -.06, L, T, .012, c, r=.006); quad(b, 'pane', (0, rise + .05, -.03), (L, 0, 0), (0, T - rise - .1, 0), cell=9)
            if transom:
                b.box('gloss', 0, y1 - .02, -.06, L, y1 + .02, .012, c, r=.006)
                if not b.far: [b.box('gloss', L * k / (n * 4) - .008, y1, -.045, L * k / (n * 4) + .008, T - .04, -.02, c, r=.002) for k in range(1, n * 4)]
    # the lobby: a tiled floor and the door
    N = 1 if b.far else 9; w = (d1 - d0) / N
    for i in range(N):
        for j in range(max(1, int(N * .7))): h = rec / max(1, int(N * .7)); quad(b, 'clay', (d0 + i * w, .012, -(j) * h + .0), (w, 0, 0), (0, 0, -h), light('#e6dfcd' if (i + j) % 2 else '#3b4046') * (1 if N > 1 else .6), 9)
    a, d = d0 + .14, d1 - .14; b.box('gloss', a - .03, 0, -rec - .06, a + .03, T, -rec, c); b.box('gloss', d - .03, 0, -rec - .06, d + .03, T, -rec, c); b.box('gloss', a, 2.12, -rec - .06, d, 2.18, -rec, c); quad(b, 'pane', (a, 2.18, -rec - .03), (d - a, 0, 0), (0, T - 2.18, 0), cell=9)
    b.box('gloss', a + .03, .02, -rec - .05, d - .03, .78, -rec - .01, c, r=.004); panel(b, a + .13, d - .13, .14, .66, -rec - .0085, c, .014, .05, 'gloss'); [b.box('gloss', *q, -rec - .05, *e, -rec - .01, c, r=.004, cell=2) for q, e in (((a + .03, .78), (a + .13, 2.12)), ((d - .13, .78), (d - .03, 2.12)), ((a + .13, 2.0), (d - .13, 2.12)))]; quad(b, 'pane', (a + .13, .78, -rec - .03), (d - a - .26, 0, 0), (0, 1.22, 0), cell=9)
    if not b.far: b.tube('chrome', [(d - .18, .95, -rec), (d - .18, .97, -rec + .05), (d - .18, 1.25, -rec + .05), (d - .18, 1.27, -rec)], .011, '#d8b25a', n=8); b.sign('open', .24, .13, words('OPEN', '#f6f0e0', '#2f5d43', fit=.8, tall=.6, round=.2), dots=460, mat='sign', at=((a + d) / 2, 1.5, -rec - .012)); quad(b, 'rug', (a, .02, -.02), (d - a, 0, 0), (0, 0, -.4), '#4a4038') if False else b.box('towel', a + .02, .012, -.55, d - .02, .024, -.12, '#5a5048', r=.004)
    # the shop behind it all
    dim = lambda h, q: light(h) * q; Z = -.08; q = [('room', (0.05, .0, Z - D), (W - .1, 0, 0), (0, 3.2, 0), dim(back, .5)), ('room', (.05, 0, Z), (0, 0, -D), (0, 3.2, 0), dim(inner, .5)), ('room', (W - .05, 0, Z - D), (0, 0, D), (0, 3.2, 0), dim(inner, .5)), ('room', (.05, 3.2, Z - D), (W - .1, 0, 0), (0, 0, D), dim('#efe9dc', .45))]
    [quad(b, *e[:4], e[4]) for e in q]; quad(b, 'maple' if floor == 'wood' else 'tile', (.05, .006, Z), (W - .1, 0, 0), (0, 0, -D), dim('#d8b98c' if floor == 'wood' else '#d6d0c2', .6))
    for x0, x1 in ((.32, d0 - .02), (d1 + .02, W - .32)): b.box('oak', x0, rise - .04, -.72, x1, rise, -.07, '#cdb48c', r=.004, cell=2)
def over(b, k, brick, tint, holes=3, h=7.6, base=3.5):
    """the flat above the shop"""
    r = k * 3; ws = [((i + .5) * W / holes - .52, (i + .5) * W / holes + .52, base + .75, base + 2.55) for i in range(holes)]; wall(b, brick, 0, W, base, h, 0, ws, tint); [sash(b, w, 0, r + i, bars=(1, 1), head='stone' if brick == 'render' else 'arch', brick=brick, tint=tint) for i, w in enumerate(ws)]
    for x, s in ((0, -1), (W, 1)): quad(b, brick, (x, 0, -8 if s < 0 else 0), (0, 0, 8 if s < 0 else -8), (0, h, 0), tint, 1.5)
    quad(b, brick, (W, 0, -8), (-W, 0, 0), (0, h, 0), tint, 2); dentils(b, h, STONE, brick); rise = roof(b, h, k, brick=brick, tint=tint); stack(b, W - .31, h + .9, -2.6, rise + .35, brick, tint, k, 4)
    if k % 2: aerial(b, W - .5, h + rise + .8, -2.9, k)
def shop0(b): # THE CORNER CAFE
    c = '#21443c'; shopfront(b, 'THE CORNER CAFÉ', c, '#f3e6c8', 'tile'); over(b, 0, 'red', '#ffffff'); awning(b, .35, W - .35, c); r = b.r
    with b.at(.7, 0, -2.2): b.box('oak', 0, 0, 0, 2.6, 1.05, .6, '#a97a4c', r=.01); b.box('stone', -.03, 1.05, -.03, 2.63, 1.09, .63, r=.006); b.box('pane', .1, 1.09, .1, 1.2, 1.45, .5); [loaf(b, .25 + i * .2, 1.1, .3, i, .55) for i in range(5) if not b.far]; b.box('metal', 1.6, 1.09, .1, 2.2, 1.5, .5, '#c9ced2', r=.02); b.box('gloss', 1.62, 1.35, .5, 2.18, 1.48, .52, '#b5352c', r=.01)
    shelves(b, .5, 3.4, -4.2, (1.5, 1.95, 2.4), '#8a5f3a', jars, .26, '#2f5d50'); [pendant(b, x, -1.6, 2.15, '#b58a3a') for x in (1.1, 2.7, 4.4)]
    for i, x in enumerate((.75, 1.35, 1.9)): 
        if not b.far: b.lathe('gloss', [(0, 0)], WHITE, 8) if False else None; cake(b, x, .5, -.42, i)
    for x in (3.75, 4.6): bistro(b, x, -1.3, math.pi if x < 4 else 0, IRON)
    cafe_set(b, 1.15, 1.0, c, 0); cafe_set(b, 4.35, 1.05, c, 1); board(b, 3.05, 1.35, ('SOUP TODAY', 'leek & potato', 'bacon bap £4', 'send cake £3'), '#f0c86a', .2)
def cake(b, x, y, z, k):
    if b.far: return
    with b.at(x, y, z): b.lathe('gloss', [(.07, 0), (.02, .015), (.018, .1), (.14, .115), (.15, .125), (0, .125)], WHITE, 24); t = ['#6a3d26', '#f0e2c4', '#e7a8b4'][k % 3]; b.lathe('hide' if k == 0 else 'gloss', [(.115, .125), (.118, .22), (.105, .24), (0, .24)], t, 24); [b.lathe('gloss', [(0, 0)], t) if False else b.rod('gloss', (math.cos(a) * .085, .235, math.sin(a) * .085), (math.cos(a) * .085, .262, math.sin(a) * .085), .016, '#b5231e' if k else '#f0e2c4', 8, r1=.006) for a in np.arange(8) * .785]
def shop1(b): # BROOK & DAUGHTERS, greengrocers
    c = '#7c2a23'; shopfront(b, 'BROOK & DAUGHTERS', c, '#f6e7cf', 'tile', serif=True); over(b, 1, 'stock', '#f3e6d6', 2); awning(b, .35, W - .35, c)
    for side, x0, x1 in ((0, .36, 2.1), (1, 3.4, 5.15)):
        for t, (y, z) in enumerate(((.62, .32), (.38, .7))): n = 4; [crate(b, x0 + (i + .5) * (x1 - x0) / n, y, z, FRUIT[(i * 2 + t * 3 + side * 5) % 9], i + t * 7 + side * 31, 0, .42, (x1 - x0) / n - .03) for i in range(n)]
        for y, z in ((.56, .32), (.32, .7)): b.box('oak', x0, y, z - .2, x1, y + .025, z + .19, '#8a6442', r=.004)
        [b.box('oak', x, 0, z, x + .045, y, z + .045, '#8a6442', r=.004) for x in (x0 + .02, x1 - .07) for y, z in ((.58, .16), (.34, .82))]
    shelves(b, .5, 5., -4.2, (.9, 1.4, 1.9, 2.4), '#8a6442', jars, .3, '#c9b48a'); [pendant(b, x, -1.6, 2.2, '#2f5d43') for x in (1.3, 4.2)]; [crate(b, .6 + i * .5, .5, -.4, FRUIT[(i + 2) % 9], i + 60, 0, .3) for i in range(3)]; [crate(b, 3.7 + i * .5, .5, -.4, FRUIT[(i + 6) % 9], i + 70, 0, .3) for i in range(3)]
    board(b, 2.75, 1.3, ('STRAWBERRIES', '2 punnets £3', 'local eggs', 'hot chestnuts'), '#ef8f7a', -.15)
def shop2(b): # FERN & FIG, florists
    c = '#2f5d43'; shopfront(b, 'FERN & FIG', c, '#f4efd9', 'wood'); over(b, 7, 'render', light('#e9dcc4')); r = b.r
    for i, (x, z) in enumerate(((.45, .4), (.8, .35), (1.15, .42), (1.55, .36), (.6, .75), (1.0, .8), (1.4, .78), (3.55, .4), (3.95, .36), (4.35, .42), (4.75, .37), (3.75, .8), (4.2, .78), (4.6, .82))): bouquet(b, x, 0, z, i, .5 + .1 * (i % 3))
    for i, x in enumerate((.6, 1.1, 1.65, 3.75, 4.25, 4.8)): pot(b, x, .5, -.35, i, 1.5 + .4 * (i % 2))
    shelves(b, .4, 5.1, -4.2, (1., 1.6, 2.2), '#d8c4a0', lambda b, r, x0, x1, y, z, d: [pot(b, x, y, z + .14, i + int(y * 9), 1.1) for i, x in enumerate(np.arange(x0 + .15, x1, .36))], .32, '#7d9a80')
    with b.at(1.8, 0, -2.6): b.box('oak', 0, 0, 0, 1.8, .95, .7, '#c39a68', r=.01); b.box('card', .2, .95, .1, .9, .955, .6, '#c9a87c')
    [pendant(b, x, -1.7, 2.15, '#d9d2c0') for x in (1.6, 3.9)]
    if not b.far: # greenery hung along the fascia
        q = np.random.default_rng(8); [leaf(b, np.array([x, 3.42 + .05 * math.sin(x * 5), .3]), unit(np.array([[q.normal() * .6, -.8, .5 + q.normal() * .3]]))[0], q.uniform(.12, .3), .03, ['#3f6b34', '#55853f', '#6b9a4c'][i % 3]) for i, x in enumerate(np.r_[np.linspace(.15, 1.5, 90), np.linspace(4., 5.35, 90)])]
def shop3(b): # PAGE TURNER BOOKS
    c = '#1f3a5c'; shopfront(b, 'PAGE TURNER BOOKS', c, '#f0dfb8', 'wood', serif=True, back='#7a5a3c'); over(b, 3, 'red', '#f0e4d8')
    [shelves(b, x0, x1, -4.25, (.3, .72, 1.14, 1.56, 1.98, 2.4), '#6f4a2e', bookish, .3, '#4a3020') for x0, x1 in ((.1, 2.7), (2.75, 5.4))]
    for i, x in enumerate(np.r_[np.arange(.5, 2.1, .27), np.arange(3.5, 5.1, .27)]):
        t = ['#c43c2c', '#e0a63a', '#26476e', '#e7e2d6', '#4f8a7a', '#7a4a6a'][i % 6]; h = [.26, .3, .24][i % 3]
        with b.at(x, .5, -.38 - .14 * (i % 2), yaw=.12 * math.sin(i * 3), pitch=-.18): b.box('card', -.09, 0, -.012, .09, h, .012, t, r=.002); b.box('card', -.06, h * .55, .012, .06, h * .82, .0125, '#f4ecd8', r=0); b.box('card', -.05, h * .2, .012, .05, h * .3, .0125, '#f4ecd8', r=0)
    if not b.far:
        for q in range(2):
            with b.at(1.1 + q * 3.1, 0, .62, yaw=.1): b.box('oak', -.42, .0, -.2, .42, .72, .2, '#8a5f3a', r=.006); bookish(b, np.random.default_rng(q), -.38, .38, .72, -.12, .3); b.sign('all50p', .5, .16, words('ALL £1', '#1f3a5c', '#f4ecd8', fit=.8, tall=.6), dots=380, mat='sign', at=(0, .5, .202))
    [pendant(b, x, -1.9, 2.1, '#2f5d43') for x in (1.4, 4.1)]; board(b, 2.75, 1.0, ('BOOK CLUB', 'tonight, 7pm', 'biscuits', 'provided'), '#a9cbe0')
def shop4(b): # DOUGH, a bakery
    c = '#d9a441'; shopfront(b, 'DOUGH', c, '#2a2420', 'tile', inner='#f2ead8', back='#f0e4cc'); over(b, 4, 'dark', '#ffffff', 2); awning(b, .35, W - .35, '#2a2420')
    shelves(b, .5, 5., -4.2, (1.1, 1.55, 2., 2.45), '#c39a68', loaves, .36, '#d8c09a')
    with b.at(1.2, 0, -2.3): b.box('tile', 0, 0, 0, 3.1, 1.0, .6, '#f4f0e6', r=.01); b.box('oak', -.03, 1., -.03, 3.13, 1.04, .63, '#c39a68', r=.006); [loaf(b, .3 + i * .33, 1.05, .3, i + 3) for i in range(8) if not b.far]
    for i, x in enumerate(np.r_[np.arange(.55, 2.1, .3), np.arange(3.55, 5.1, .3)]): loaf(b, x, .5 + .0, -.3 - .2 * (i % 2), i, 1. + .2 * (i % 3 == 0))
    if not b.far: [(b.lathe, cake(b, x, .5, -.58, i)) for i, x in enumerate((.95, 1.75, 4.3))]
    [pendant(b, x, -1.6, 2.15, '#2a2420') for x in (1.2, 2.75, 4.3)]; board(b, 3.75, 1.2, ('FRESH TODAY', 'sourdough', 'cinnamon buns', 'chalky doughnuts'), '#f0c86a', -.2); cafe_set(b, 1.2, 1.05, '#2a2420', 2)
def shop5(b): # SPOKES CYCLES
    c = '#b4512f'; shopfront(b, 'SPOKES CYCLES', c, '#fff3df', 'wood', inner='#d9d5cc', back='#5c6670', transom=False); over(b, 2, 'red', '#ffffff')
    for x, k in ((1.2, 0), (4.3, 1)):
        with b.at(x, .5, -.42): bike(b, 0, 0, 0, k)
    [bike(b, x, z, yaw, k) for x, z, yaw, k in ((1.3, -2.2, .4, 2), (4.1, -2.4, -.5, 3), (.95, .75, .08, 1), (1.05, 1.15, .02, 0))]
    shelves(b, .4, 5.1, -4.2, (.9, 1.4, 1.9, 2.4), '#3a4046', parts, .3, '#5c6670'); [pendant(b, x, -1.8, 2.3, '#d4572f') for x in (1.5, 4.)]; board(b, 3.9, 1.0, ('REPAIRS', 'while you climb', 'punctures £8', 'free air'), '#f39a72', .1)
def shop6(b): # THE LANTERN, a pub
    c = '#22252b'; shopfront(b, 'THE LANTERN', c, '#e7bd62', 'wood', rise=.95, serif=True, inner='#6a3f30', back='#5a3626'); over(b, 5, 'stock', '#e8d8c4')
    with b.at(.9, 0, -2.7): b.box('walnut', 0, 0, 0, 3.6, 1.08, .55, '#8a5a3c', r=.012); b.box('walnut', -.04, 1.08, -.06, 3.64, 1.13, .62, '#a06a44', r=.012); [(b.rod('chrome', (.7 + i * .35, 1.13, .3), (.7 + i * .35, 1.32, .3), .02, '#d8b25a', 10), b.rod('gloss', (.7 + i * .35, 1.32, .3), (.7 + i * .35, 1.56, .3), .022, ['#b5352c', '#e0a63a', '#2f6f8a', '#f0ead8'][i], 10, r1=.03)) for i in range(4)]
    shelves(b, .8, 4.7, -4.2, (1.4, 1.85, 2.3), '#5a3626', lambda b, r, x0, x1, y, z, d: [(b.rod('gloss', (x, y, z + .1), (x, y + .19, z + .1), .036, t, 10), b.rod('gloss', (x, y + .19, z + .1), (x, y + .28, z + .1), .034, t, 10, r1=.012)) for x in np.arange(x0 + .05, x1, .1) for t in (['#3f6b34', '#8a5226', '#d8b25a', '#7c2a23', '#cfd6d2'][r.integers(5)],)], .24, '#8a6a3a'); [pendant(b, x, -1.7, 2.1, '#b58a3a') for x in (1.2, 2.75, 4.3)]
    # the hanging sign, and lanterns either side
    b.bar('metal', (.35, 4.45, 0), (.35, 4.45, 1.05), .03, .03, IRON); b.tube('metal', [(.35, 4.1, .02), (.35, 4.18, .3), (.35, 4.42, .5)], .012, IRON, n=7)
    for s in (1, -1): b.sign('lanternsign', .8, .95, lantern, dots=330, mat='sign', at=(.35 + s * .022, 3.9, .6), yaw=s * math.pi / 2)
    b.box('gloss', .33, 3.4, .17, .37, 4.4, 1.03, '#2a2e34', r=.008)
    for x in (.15, W - .15):
        with b.at(x, 2.35, .32): b.lathe('metal', [(.05, 0), (.06, .02), (0, .02)], IRON, 6); b.lathe('metal', [(.1, .3), (.06, .38), (.02, .42), (0, .46)], IRON, 6, sharp=.1); b.rod('lamp', (0, .05, 0), (0, .25, 0), .04, '#ffffff', 10); [b.rod('metal', (math.cos(a) * .055, .015, math.sin(a) * .055), (math.cos(a) * .095, .31, math.sin(a) * .095), .006, IRON, 5) for a in np.arange(6) * 1.047]
    for x, z in ((1.2, 1.15), (4.3, 1.1)): barrel(b, x, z)
    board(b, 3.05, 1.3, ('QUIZ NIGHT', 'Thursday 8pm', 'pie & a pint £12', 'climbers half price'), '#e7bd62', .15)
def barrel(b, x, z):
    with b.at(x, 0, z):
        for i in range(16): a0, a1 = i * .3927 + .012, (i + 1) * .3927 - .012; b.skin('oak', lambda U, V, a0=a0, a1=a1: np.stack([np.cos(a0 + (a1 - a0) * V) * (.27 + .07 * np.sin(U * 3.14)), U * .92, np.sin(a0 + (a1 - a0) * V) * (.27 + .07 * np.sin(U * 3.14))], -1), (0, 1, 8), (0, 1, 2), light('#a97a4c') * (.85 + .3 * ((i * 7) % 5) / 5), mid=(0, .46, 0))
        for y in (.08, .24, .68, .84): R = .272 + .07 * math.sin(y / .92 * 3.14); b.lathe('metal', [(R, y - .025), (R + .006, y - .022), (R + .006, y + .022), (R, y + .025)], '#4a4f55', 32)
        b.lathe('oak', [(0, .93), (.36, .93), (.37, .95), (.36, .97), (0, .97)], '#c39a68', 32); not b.far and pot(b, 0, .97, 0, 1, .7)
def lantern(d, w, h, im):
    d.rounded_rectangle((0, 0, w - 1, h - 1), w * .06, fill='#1b2a3c', outline='#e7bd62', width=int(w * .02)); m = w / 2; d.text((m, h * .14), 'THE', font=FONT('Black', h * .08), fill='#e7bd62', anchor='mm'); d.text((m, h * .85), 'LANTERN', font=FONT('Black', h * .115), fill='#e7bd62', anchor='mm')
    for q in range(12, 0, -1): t = q / 12; d.ellipse((m - w * .3 * t, h * .48 - w * .3 * t, m + w * .3 * t, h * .48 + w * .3 * t), fill=(int(27 + 200 * (1 - t)), int(42 + 140 * (1 - t)), int(60 + 20 * (1 - t))))
    d.polygon([(m - w * .1, h * .36), (m + w * .1, h * .36), (m + w * .13, h * .6), (m - w * .13, h * .6)], fill='#ffd98a', outline='#14100c', width=int(w * .018)); d.polygon([(m - w * .14, h * .36), (m + w * .14, h * .36), (m, h * .27)], fill='#14100c'); d.rectangle((m - w * .15, h * .6, m + w * .15, h * .635), fill='#14100c'); d.line((m, h * .36, m, h * .6), fill='#14100c', width=int(w * .014)); d.arc((m - w * .06, h * .21, m + w * .06, h * .3), 180, 360, fill='#14100c', width=int(w * .016))
def shop7(b): # GOOD CUTS, a barber
    c = '#5b8f98'; shopfront(b, 'GOOD CUTS', c, '#fbf6ea', 'tile', inner='#e9e6df', back='#d8d4ca', transom=False); over(b, 6, 'render', light('#cfdcd8'), 2)
    for x in (.9, 2.1, 3.3, 4.5): b.box('oak', x - .42, 1.0, -4.18, x + .42, 1.95, -4.13, '#8a5f3a', r=.006); quad(b, 'chrome', (x - .37, 1.05, -4.128), (.74, 0, 0), (0, .85, 0), '#8fa0a6', 1); b.box('stone', x - .45, .85, -4.15, x + .45, .9, -3.85, r=.004)
    for x in (1.2, 2.75, 4.3):
        with b.at(x, 0, -2.6): b.lathe('chrome', [(.26, 0), (.25, .03), (.05, .05), (.05, .4), (0, .4)], '#d0d4d6', 20); b.cushion('hide', -.27, .42, -.26, .27, .56, .26, '#7c2a23'); b.cushion('hide', -.25, .6, .18, .25, 1.15, .3, '#7c2a23'); [b.bar('chrome', (s * .31, .7, -.2), (s * .31, .7, .24), .05, .03, '#d0d4d6') for s in (-1, 1)]
    [pendant(b, x, -1.7, 2.35, '#d9d2c0') for x in (1.2, 2.75, 4.3)]
    # a striped pole
    with b.at(.15, 1.75, .27):
        b.rod('chrome', (0, -.08, 0), (0, 0, 0), .075, '#d8dcde', 16); b.rod('chrome', (0, .62, 0), (0, .7, 0), .075, '#d8dcde', 16); n = 3 if b.far else 10
        b.skin('gloss', lambda U, V: np.stack([np.cos(V + 0 * U) * .055, U * .62, np.sin(V) * .055], -1), (0, 1, 40), (0, 6.283, 24), lambda U, V: np.where((((V + U * 11) % 2.094) / 2.094)[..., None] < .34, light('#b5231e'), np.where((((V + U * 11) % 2.094) / 2.094)[..., None] < .67, light('#f4f2ec'), light('#26476e'))), around=True)
    board(b, 3.9, 1.0, ('WALK IN', 'cuts £14', 'beards £8', 'chalk removal free'), '#bfe0e4', .1); [pot(b, x, .5, -.35, i, 2.) for i, x in enumerate((.7, 4.8))]

# ---------------------------------------------------------------- things on the pavement (their middle at x = 0, z = 0)
def label(b, y, *a, **k):
    with b.at(0, y, 0): b.wrap(*a, **k)
def lamp(b):
    """a cast column with a modern head reaching over the road (+z)"""
    c = '#23282d'; n = 24
    b.lathe('paint', [(.17, 0), (.17, .05), (.145, .08), (.135, .12), (.135, .8), (.15, .83), (.15, .87), (.1, .95), (.085, 1.0), (.085, 1.08), (.07, 1.12), (.052, 3.2), (.05, 3.24), (.066, 3.27), (.066, 3.32), (.05, 3.36), (.042, 5.3), (.06, 5.33), (.06, 5.4), (.02, 5.5), (.034, 5.56), (.02, 5.63), (0, 5.68)], c, n)
    b.box('paint', -.055, .2, .13, .055, .62, .142, c, r=.004); b.tube('paint', [(0, 5.1, .02), (0, 5.5, .16), (0, 5.72, .5), (0, 5.72, .92)], .024, c, n=10); not b.far and b.tube('paint', [(0, 5.0, .04), (0, 5.2, .3), (0, 5.42, .32), (0, 5.4, .2), (0, 5.32, .22)], .011, c, n=7)
    b.skin('paint', lambda U, V: np.stack([np.sin(V) * .16 * np.sin(np.clip(U, .02, .98) * 3.14) ** .5, 5.7 + .055 * np.cos(V) * np.sin(np.clip(U, .02, .98) * 3.14) ** .6, .85 + .62 * U], -1), (0, 1, 14), (-1.57, 1.57, 12), c, mid=(0, 5.6, 1.16)); b.box('paint', -.15, 5.69, .9, .15, 5.7, 1.42, '#15181b', r=0); b.box('lamp', -.115, 5.682, 1.0, .115, 5.691, 1.38, '#ffffff', r=0)
def bench(b):
    c = '#23282d'
    for i in range(5): b.box('oak', -.88, .44 + .006 * abs(i - 2), -.2 + i * .093, .88, .472 + .006 * abs(i - 2), -.125 + i * .093, '#a87446', r=.007)
    for i in range(4): y = .57 + i * .094; z = -.262 - i * .024; b.bar('oak', (-.88, y, z), (.88, y, z), .074, .028, '#a87446', r=.007, up=(0, 1, .28))
    for x in (-.7, 0, .7):
        b.tube('paint', [(x, 0, .22), (x, .2, .19), (x, .42, .24)], .02, c, n=8); b.tube('paint', [(x, 0, -.3), (x, .22, -.2), (x, .44, -.215), (x, .7, -.3), (x, .94, -.37)], .02, c, n=8); b.box('paint', x - .02, .415, -.22, x + .02, .44, .26, c, r=.004); [b.box('paint', x - .04, 0, z - .05, x + .04, .015, z + .05, c, r=.004) for z in (.22, -.3)]
        if x: b.tube('paint', [(x, .44, .24), (x, .6, .22), (x, .68, .1), (x, .68, -.1), (x, .66, -.28)], .017, c, n=8)
def bin2(b):
    c = '#1f4f3f'; b.lathe('paint', [(.21, 0), (.22, .02), (.22, .05), (.2, .07), (.205, .5), (.235, .66), (.235, .69), (.225, .7)], c, 32); b.lathe('paint', [(.225, .88), (.245, .885), (.245, .92), (.2, .99), (.1, 1.04), (0, 1.055)], c, 32); [b.box('paint', math.cos(a) * .21 - .02, .68, math.sin(a) * .21 - .02, math.cos(a) * .21 + .02, .9, math.sin(a) * .21 + .02, c, r=.005) for a in np.arange(4) * 1.5708 + .785]; b.lathe('rubber', [(.19, .66), (0, .6)], '#0c0d0e', 20); b.lathe('gloss', [(.2065, .4), (.2095, .43)], '#d9b04a', 32)
    if not b.far: label(b, .24, 'litter', .213, .11, words('LITTER', '#f0e6c8', None, fit=.9, tall=.8), span=1.6, dots=420, mat='stick'); [b.rod('paint', (math.cos(a) * .206, .1, math.sin(a) * .206), (math.cos(a) * .212, .64, math.sin(a) * .212), .008, light(c) * .8, 5) for a in np.arange(24) * .2618 if not (.7 < a < 2.4)]
def bins(b): bin_(b, -.33, 0, '#2f5e45', None, .05); bin_(b, .36, .03, '#2c3238', '#2459a0', -.08)
def postbox(b):
    c = '#b3130f'; b.lathe('paint', [(.265, 0), (.27, .02), (.27, .16), (.255, .18)], '#17191c', 36); b.lathe('gloss', [(.235, .18), (.232, 1.36), (.25, 1.375), (.275, 1.4), (.275, 1.44), (.262, 1.455), (.258, 1.5), (.285, 1.52), (.285, 1.545), (.25, 1.59), (.14, 1.635), (0, 1.65)], c, 40)
    b.box('rubber', -.13, 1.27, .21, .13, 1.31, .2375, '#0b0b0c', r=.004); b.box('gloss', -.15, 1.315, .2, .15, 1.345, .262, c, r=.008)
    if not b.far: a = np.linspace(-.62, .62, 12); [b.tube('gloss', [(math.sin(t) * .236, y, math.cos(t) * .236) for t in a], .006, light(c) * .6, n=5, smooth=1) for y in (.42, 1.2)]; [b.tube('gloss', [(math.sin(t) * .236, y, math.cos(t) * .236) for y in (.42, .8, 1.2)], .006, light(c) * .6, n=5, smooth=1) for t in (-.62, .62)]; label(b, .92, 'postplate', .2375, .17, words('NEXT\nCOLLECTION\n5.30 PM', '#1c1d20', '#f2efe6', fit=.86, tall=.8), span=.8, dots=420, mat='sign'); b.rod('chrome', (.09, .82, .21), (.09, .82, .243), .013, '#d8b25a', 12)
def bollard(b): b.lathe('paint', [(.1, 0), (.1, .06), (.082, .1), (.07, .14), (.062, .7), (.075, .73), (.075, .77), (.062, .8)], '#1d2125', 24); b.lathe('gloss', [(.0635, .72), (.0765, .735), (.0765, .765), (.0635, .78)], '#ecebe6', 24); b.lathe('paint', [(.062, .8), (.055, .84), (.08, .88), (.088, .94), (.07, 1.), (.03, 1.03), (0, 1.035)], '#1d2125', 24)
def hoop(b): b.tube('metal', [(0, 0, -.38), (0, .5, -.38), (0, .76, -.32), (0, .82, -.18), (0, .82, .18), (0, .76, .32), (0, .5, .38), (0, 0, .38)], .025, '#c3c8cc', n=14); [b.lathe('metal', [(0, 0)], '#c3c8cc') if False else b.rod('metal', (0, 0, z), (0, .012, z), .06, '#a9aeb2', 16) for z in (-.38, .38)]
def hoopbike(b): hoop(b); bike(b, .09, .05, math.pi / 2, 2)
def hoopbike2(b): hoop(b); bike(b, .1, -.04, -math.pi / 2, 1)
def beacon(b):
    for i in range(8): b.rod('gloss', (0, i * .32, 0), (0, (i + 1) * .32, 0), .045, '#17191c' if i % 2 == 0 else '#efeeea', 18)
    b.lathe('paint', [(.045, 2.56), (.07, 2.58), (.07, 2.62), (.04, 2.64)], '#17191c', 18); a = np.linspace(-1.35, 1.57, 12); b.lathe('gloss', [(math.cos(t) * .16, 2.8 + math.sin(t) * .16) for t in a], '#ff9a1f', 24)
def shelter(b):
    """a bus shelter, open to the front (+z), 3.6 m long"""
    c = '#2a2f35'
    for x in (-1.75, 0, 1.75): b.box('paint', x - .035, 0, -.66, x + .035, 2.42, -.59, c, r=.006)
    for x in (-1.75, 1.75): b.box('paint', x - .035, 0, .5, x + .035, 2.42, .57, c, r=.006); b.box('pane', x - .006, .25, -.56, x + .006, 2.1, .48, r=0); [b.box('paint', x - .02, y, -.6, x + .02, y + .04, .52, c, r=.004) for y in (.21, 2.1)]
    for x in (-1.7, .05): b.box('pane', x, .25, -.632, x + 1.65, 2.1, -.62, r=0); [b.box('paint', x, y, -.65, x + 1.65, y + .04, -.6, c, r=.004) for y in (.21, 2.1)]
    b.skin('paint', lambda U, V: np.stack([-1.95 + 3.9 * U, 2.46 + .13 * np.sin(V * 3.14), -.82 + 1.6 * V], -1), (0, 1, 6), (0, 1, 14), '#a81f18', mid=(0, 0, 0)); b.box('paint', -1.95, 2.4, -.83, 1.95, 2.47, .79, c, r=.012)
    b.box('oak', -1.5, .5, -.52, .9, .535, -.24, '#a87446', r=.008); [b.box('paint', x - .02, 0, -.42, x + .02, .5, -.34, c) for x in (-1.3, -.3, .7)]
    for s in (1, -1): b.sign('busad', .98, 1.62, ad, dots=300, mat='sign', at=(1.75 - s * .02 if False else 1.75 + s * .021, 1.2, -.02), yaw=s * math.pi / 2)
    b.sign('busstop', 1.1, .17, words('CRAGSIDE ROAD   ·   8  21  N8', '#ffffff', '#a81f18', fit=.92, tall=.6), dots=380, mat='sign', at=(-.9, 2.435, .795)); not b.far and b.sign('timetable', .42, .62, times, dots=420, mat='sign', at=(-1.2, 1.45, -.615))
def ad(d, w, h, im):
    for y in range(h): t = y / h; d.line((0, y, w, y), fill=(int(232 - 60 * t), int(140 - 70 * t), int(70 + 40 * t)))
    d.polygon([(0, h * .82), (w * .28, h * .5), (w * .45, h * .66), (w * .72, h * .38), (w, h * .7), (w, h), (0, h)], fill='#24313f'); d.polygon([(w * .72, h * .38), (w * .62, h * .5), (w * .72, h * .53), (w * .82, h * .5)], fill='#f3ead8'); d.ellipse((w * .1, h * .3, w * .3, h * .3 + w * .2), fill='#f7e3b0')
    for i, t in enumerate(('GET', 'OFF THE', 'GROUND')): d.text((w * .08, h * (.05 + i * .08)), t, font=FONT('Black', h * .085), fill='#fff6e4')
    d.text((w * .08, h * .91), 'Your first climb is this way', font=FONT('ExtraBold', h * .036), fill='#fff6e4')
def times(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#f5f3ec'); d.rectangle((0, 0, w, h * .13), fill='#a81f18'); d.text((w * .06, h * .065), 'Route 8', font=FONT('ExtraBold', h * .07), fill='white', anchor='lm')
    for i in range(14): [d.rectangle((w * (.07 + j * .145), h * (.19 + i * .055), w * (.17 + j * .145), h * (.205 + i * .055)), fill='#6b6f75') for j in range(6)]
def planter(b):
    b.sheet('oak', np.array([[(-.42, 0, .42), (.42, 0, .42), (.42, 0, -.42), (-.42, 0, -.42)], [(-.5, .58, .5), (.5, .58, .5), (.5, .58, -.5), (-.5, .58, -.5)]]), '#8d6a48', around=True, mid=True); [b.box('oak', -.52, .56, *z, .52, .61, *w, '#a87b52', r=.006) for z, w in (((-.52,), (-.44,)), ((.44,), (.52,)))]; [b.box('oak', x, .56, -.44, x + .08, .61, .44, '#a87b52', r=.006) for x in (-.52, .44)]; b.box('clay', -.46, .5, -.46, .46, .53, .46, '#3a2a1e', r=0); r = np.random.default_rng(2)
    for i in range(420 if not b.far else 120): a, t, l = r.uniform(0, 6.28), r.uniform(.05, 1.25), r.uniform(.25, .62); o = np.array([r.uniform(-.34, .34), .52, r.uniform(-.34, .34)]); leaf(b, o, np.array([math.cos(a) * math.sin(t), math.cos(t), math.sin(a) * math.sin(t)]), l, .035, ['#36602c', '#4a7c37', '#6b994a', '#3d6e4a'][i % 4])
    for i in range(46 if not b.far else 0):
        q = np.array([r.uniform(-.45, .45), r.uniform(.85, 1.12), r.uniform(-.45, .45)])
        b.rod('leaf', (q[0] * .7, .55, q[2] * .7), q, .004, '#4a7c37', 4)
        for e in range(6): u = e * 1.047; leaf(b, q, unit(np.array([[math.cos(u), .4, math.sin(u)]]))[0], .055, .02, ['#e6c33f', '#d8504a', '#f3efe6'][i % 3], bend=0)
def cover(b): b.box('metal', -.34, 0, -.3, .34, .012, .3, '#55595d', r=.002, skip='-y'); not b.far and [b.box('metal', -.28 + i * .095, .012, -.24 + j * .095, -.21 + i * .095, .017, -.17 + j * .095, '#6d7175', r=.002, skip='-y') for i in range(6) for j in range(6) if (i + j) % 2]
def charger(b): b.box('paint', -.14, 0, -.1, .14, 1.4, .1, '#eef0ee', r=.03); b.box('screen', -.08, 1.08, .1, .08, 1.24, .102, '#16343a', r=0) if False else b.box('gloss', -.08, 1.08, .1, .08, 1.26, .103, '#12262c', r=.002); b.box('gloss', -.14, 1.3, -.1, .14, 1.34, .102, '#2f8f5b', r=.002); b.tube('rubber', [(.14, .95, 0), (.26, .8, .02), (.27, .45, .06), (.2, .3, .08), (.155, .6, .06), (.14, .85, .05)], .014, '#1b1d1f', n=8)
def tables(b): cafe_set(b, 0, 0, '#23282d', 0)
def pickup(b): # a stretch of fence for the back gardens, 5.5 m
    for i in range(37 if not b.far else 1): w = .142 if not b.far else 5.5; x = -2.75 + i * .1486; b.box('oak', x, .02, 0, x + w, 1.68 + (.02 * math.sin(i * 7.7) if not b.far else 0), .02, light('#8a6a4b') * b.r.uniform(.8, 1.15), r=.002, cell=2)
    [b.box('oak', -2.75, y, -.04, 2.75, y + .08, 0, '#75583e', r=.003, cell=3) for y in (.3, 1.3)]; [b.box('oak', x - .05, 0, -.1, x + .05, 1.75, -.0, '#6b5138', r=.004, cell=2) for x in (-2.7, 0)]

# ---------------------------------------------------------------- cars: a smooth shell, with the windows, seams and lights painted at the same measurements it is built from
CARS = dict( # length, width, sill, and along the length (0 the back, 1 the front): the top line and the waistline; where the side glass starts and stops
    hatch=dict(L=4.05, W=1.77, up=[(0, .92), (.012, 1.02), (.10, 1.40), (.17, 1.455), (.42, 1.47), (.55, 1.42), (.745, .985), (.77, .95), (.93, .80), (.98, .72), (1, .64)], belt=[(0, .9), (.2, .93), (.75, .89), (.95, .74), (1, .6)], glass=(.11, .72), posts=(.29, .485), wheels=(.17, .8), rear=(.02, .105), screen=(.555, .735), R=.315),
    saloon=dict(L=4.65, W=1.82, up=[(0, .9), (.02, 1.0), (.15, 1.04), (.17, 1.06), (.30, 1.385), (.38, 1.43), (.5, 1.435), (.58, 1.38), (.735, .985), (.76, .95), (.94, .79), (.985, .7), (1, .62)], belt=[(0, .86), (.2, .92), (.75, .88), (.95, .72), (1, .58)], glass=(.2, .71), posts=(.33, .475), wheels=(.19, .815), rear=(.18, .295), screen=(.585, .725), R=.33),
    suv=dict(L=4.5, W=1.88, up=[(0, 1.0), (.01, 1.12), (.075, 1.58), (.14, 1.655), (.42, 1.68), (.545, 1.62), (.725, 1.13), (.75, 1.09), (.94, .97), (.985, .86), (1, .78)], belt=[(0, 1.02), (.2, 1.06), (.75, 1.02), (.95, .88), (1, .72)], glass=(.09, .7), posts=(.28, .475), wheels=(.175, .81), rear=(.018, .08), screen=(.55, .715), R=.365),
    van=dict(L=4.95, W=1.95, up=[(0, 1.75), (.01, 1.86), (.04, 1.93), (.1, 1.95), (.6, 1.95), (.7, 1.88), (.875, 1.2), (.895, 1.15), (.96, 1.0), (.99, .9), (1, .78)], belt=[(0, 1.1), (.7, 1.12), (.88, 1.08), (.96, .9), (1, .74)], glass=(.6, .86), posts=(.735,), wheels=(.17, .83), rear=(.0, .0), screen=(.705, .865), R=.34))
def curve(p, x):
    p = np.array(p, float); X, Y = p.T; m = np.gradient(Y, X); m[1:-1] = [0 if (Y[i] - Y[i - 1]) * (Y[i + 1] - Y[i]) <= 0 else 2 / ((X[i] - X[i - 1]) / (Y[i] - Y[i - 1]) + (X[i + 1] - X[i]) / (Y[i + 1] - Y[i])) for i in range(1, len(X) - 1)]
    x = np.clip(x, X[0], X[-1]); i = np.clip(np.searchsorted(X, x, side='right') - 1, 0, len(X) - 2); h = X[i + 1] - X[i]; t = (x - X[i]) / h; return Y[i] * (2 * t ** 3 - 3 * t ** 2 + 1) + m[i] * h * (t ** 3 - 2 * t ** 2 + t) + Y[i + 1] * (3 * t ** 2 - 2 * t ** 3) + m[i + 1] * h * (t ** 3 - t ** 2)
BOT, BELT, EDGE = .0, .5, .8                                 # where the sill, the waist and the edge of the roof come on the painting, bottom to middle of the roof
def skin_art(k):
    c = CARS[k]
    def f(d, w, h, im):
        X = lambda u: u * w; Y = lambda v: h - v * h; d.rectangle((0, 0, w, h), fill='#ffffff'); K = '#0b0e11'; seam = '#6d7276'; lw = max(2, int(w * .0016)); g0, g1 = c['glass']; b0, e0 = BELT + .012, EDGE - .022
        # lower body: dark sill and arches
        d.rectangle((0, Y(.055), w, h), fill='#1b1e21')
        for u in c['wheels']: r = (c['R'] + .06) / c['L']; q = [(X(u + math.cos(t) * r * 1.12), Y(.0 + max(0, math.sin(t)) * .315)) for t in np.linspace(-.1, math.pi + .1, 40)]; d.polygon(q, fill='#23272a' if k == 'suv' else '#ffffff'); 
        # side glass: one dark shape with rounded corners, a lighter strip of chrome under it, pillars between
        def glass(a, z): d.rounded_rectangle((X(a), Y(e0), X(z), Y(b0)), w * .012, fill=K); d.polygon([(X(a) + w * .01, Y(e0) + h * .02), (X(a + (z - a) * .5), Y(e0) + h * .02), (X(a + (z - a) * .3), Y(b0) - h * .02), (X(a) + w * .01, Y(b0) - h * .02)], fill='#1a2228')
        cuts = [g0, *c['posts'], g1]
        for i, (a, z) in enumerate(zip(cuts, cuts[1:])): glass(a + (.005 if i else 0), z - (.005 if i < len(cuts) - 2 else 0))
        d.line((X(g0), Y(b0) + h * .008, X(g1), Y(b0) + h * .008), fill='#9aa0a4', width=lw * 2)
        # headrests and a glimpse of steering wheel
        for u in ((g0 + .07, .335, .53) if k != 'van' else (.69,)): d.rounded_rectangle((X(u), Y(b0 + .15), X(u + .03), Y(b0 + .03)), w * .006, fill='#262c31')
        # doors, handles, filler, trims
        for u in (*c['posts'], g1 - .02 if k != 'van' else .85): d.line((X(u), Y(BELT), X(u), Y(.1)), fill=seam, width=lw); 
        if k != 'van': u = g0 + .02; d.line((X(u + .0), Y(BELT), X(u + .015), Y(.34), X(c['wheels'][0] + .115), Y(.2)), fill=seam, width=lw)
        else: d.line((X(.33), Y(.95), X(.33), Y(.1)), fill=seam, width=lw); d.line((X(.06), Y(BELT + .03), X(.6), Y(BELT + .03)), fill='#8b9094', width=lw * 2)
        d.line((X(c['wheels'][0] + .11), Y(.1), X(c['wheels'][1] - .11), Y(.1)), fill=seam, width=lw)
        for u in c['posts']: d.rounded_rectangle((X(u + .012), Y(.462), X(u + .05), Y(.437)), h * .01, fill='#c9ced1', outline='#7d8286', width=lw // 2 + 1)
        d.rounded_rectangle((X(.115), Y(.44), X(.145), Y(.37)), h * .012, outline=seam, width=lw)
        # the roof half: windscreen, back glass, bonnet and boot lines
        for (a, z), back in ((c['screen'], 0), (c['rear'], 1)):
            if z <= a: continue
            d.rounded_rectangle((X(a), -h, X(z), Y(EDGE + .012)), w * .008, fill=K); d.polygon([(X(a) + 3, 0), (X(z) - 3, 0), (X(z) - 3, Y(EDGE + .12)), (X(a) + 3, Y(EDGE + .07))], fill='#1c262d')
        s1 = c['screen'][1]; d.line((X(s1 + .012), 0, X(s1 + .012), Y(EDGE + .015), X(.965), Y(EDGE + .03), X(.965), 0), fill=seam, width=lw)
        if k == 'saloon': d.line((X(.165), 0, X(.165), Y(EDGE + .02), X(.012), Y(EDGE + .02)), fill=seam, width=lw)
        if k == 'suv': d.line((X(.1), Y(EDGE + .02), X(.52), Y(EDGE + .02)), fill='#2a2e32', width=lw * 4)
        # wrap-round lights
        d.polygon([(X(.0), Y(.49)), (X(.045), Y(.475)), (X(.035), Y(.38)), (0, Y(.37))], fill='#8e1512'); d.polygon([(w, Y(.47)), (X(.935), Y(.485)), (X(.95), Y(.39)), (w, Y(.37))], fill='#e6eaec'); d.polygon([(w, Y(.45)), (X(.95), Y(.465)), (X(.96), Y(.41)), (w, Y(.39))], fill='#767f86')
    return f
def cap_art(k, front):
    def f(d, w, h, im):
        d.rectangle((0, 0, w, h), fill='#ffffff'); lw = max(2, int(w * .004)); K = '#14171a'; r = np.random.default_rng(len(k)); d.rounded_rectangle((w * .1, h * .72, w * .9, h * .97), h * .05, fill='#1b1e21')
        if front:
            d.rounded_rectangle((w * .27, h * .14, w * .73, h * .36), h * .06, fill=K); [d.line((w * .29, h * y, w * .71, h * y), fill='#4b5157', width=lw) for y in (.19, .25, .31)]; d.ellipse((w * .47, h * .18, w * .53, h * .18 + w * .06), fill='#c9ced1')
            for s in (0, 1): X = lambda t: w * (t if not s else 1 - t); d.polygon([(X(0), h * .1), (X(.235), h * .16), (X(.21), h * .36), (X(0), h * .34)], fill='#dfe4e7'); d.ellipse((min(X(.06), X(.15)), h * .15, max(X(.06), X(.15)), h * .15 + w * .09), fill='#8a949b'); d.ellipse((min(X(.08), X(.13)), h * .175, max(X(.08), X(.13)), h * .175 + w * .05), fill='#f7fafb'); d.ellipse((min(X(.12), X(.17)), h * .78, max(X(.12), X(.17)), h * .78 + w * .05), fill='#cfd5d8')
            d.rounded_rectangle((w * .3, h * .76, w * .7, h * .92), h * .03, fill='#0a0b0d')
        else:
            for s in (0, 1): X = lambda t: w * (t if not s else 1 - t); d.polygon([(X(0), h * .1), (X(.24), h * .12), (X(.2), h * .34), (X(0), h * .36)], fill='#a3140f'); d.polygon([(X(.03), h * .17), (X(.17), h * .18), (X(.155), h * .24), (X(.03), h * .245)], fill='#e6584a'); d.polygon([(X(.03), h * .27), (X(.15), h * .27), (X(.14), h * .32), (X(.03), h * .325)], fill='#e9ecec')
            d.line((w * .04, h * .64, w * .96, h * .64), fill='#6d7276', width=lw); d.ellipse((w * .478, h * .12, w * .522, h * .12 + w * .044), fill='#c9ced1')
        y = h * (.5 if front else .4); d.rounded_rectangle((w * .36, y, w * .64, y + h * .14), h * .02, fill='#f4f4f0' if front else '#e8c33a', outline='#222', width=lw); t = ''.join(chr(65 + r.integers(26)) for _ in range(2)) + str(r.integers(50, 74)) + ' ' + ''.join(chr(65 + r.integers(26)) for _ in range(3)); s = h * .12; F = FONT('ExtraBold', s)
        while d.textlength(t, font=F) > w * .25: s *= .95; F = FONT('ExtraBold', s)
        d.text((w * .5, y + h * .072), t, font=F, fill='#14171a', anchor='mm')
    return f
def car(k):
    c = CARS[k]; L, W2 = c['L'], c['W'] / 2
    def f(b):
        nu, rows = (72, 7) if not b.far else (24, 2); u = np.linspace(0, 1, nu + 1); u = np.unique(np.r_[u, [q + s * (c['R'] + .055) / L * math.cos(t) for q in c['wheels'] for s in (1, -1) for t in np.linspace(0, 1.57, 7 if not b.far else 3)], .004, .012, .988, .996]); Z = (u - .5) * L; Yt = curve(c['up'], u); B = np.minimum(curve(c['belt'], u), Yt - .035)
        # seen from above the ends are rounded in
        w = W2 * (1 - .13 * np.clip((u - .8) / .2, 0, 1) ** 2.6 - .09 * np.clip((.14 - u) / .14, 0, 1) ** 2.4); bot = .2 + .07 * np.clip((.06 - u) / .06, 0, 1) + .03 * np.clip((u - .94) / .06, 0, 1); lip = np.zeros_like(u)
        for q in c['wheels']: R = c['R'] + .055; D = R ** 2 - ((u - q) * L) ** 2; a = np.where(D > 0, c['R'] + np.sqrt(np.maximum(D, 0)), 0); bot = np.maximum(bot, a); lip = np.maximum(lip, np.exp(-((np.abs((u - q) * L) - R * .6) / .3) ** 2) * (np.abs((u - q) * L) < R * 1.35))
        w = w + .022 * lip; up = np.clip((Yt - B - .05) / .25, 0, 1); lean = .36 if k != 'van' else .14; Ye = Yt - .05 * up - .012; we = w * .945 - lean * np.maximum(0, Ye - B) - .05 * (1 - up)
        prof = [(BOT, w * .955, bot), (.06, w * .985, np.maximum(bot + .012, .26)), (.2, w * 1.0, np.maximum(bot + .03, .26 + (B - .26) * .38)), (.36, w * .992, np.maximum(bot + .05, .26 + (B - .26) * .74)), (.46, w * .972, np.maximum(bot + .06, B - .035)), (BELT, w * .945, np.maximum(bot + .07, B)), (.66, w * .945 - (w * .945 - we) * .46, B + (Ye - B) * .53), (.78, we + .008, B + (Ye - B) * .95), (EDGE, we - .012, Ye + .006), (.84, we * .86, Yt + .008), (.92, we * .45, Yt + .024), (1., we * 0, Yt + .03)]
        V = np.array([q[0] for q in prof]); vs = V if b.far else np.unique(np.r_[V, np.linspace(0, 1, 30)]); P = np.stack([np.stack([np.stack([curve(np.stack([V, [q[1][j] for q in prof]], 1), v) for v in vs]) for j in range(len(u))], 1), np.stack([np.stack([curve(np.stack([V, [q[2][j] for q in prof]], 1), v) for v in vs]) for j in range(len(u))], 1), np.tile(Z, (len(vs), 1))], -1) if False else None
        S = np.array([[q[1], q[2]] for q in prof]); G = np.empty((len(vs), len(u), 3)); G[..., 2] = Z
        for a in (0, 1):
            for j in range(len(u)): G[:, j, a] = curve(np.stack([V, S[:, a, j]], 1), vs)
        A = PRINTS.add('car' + k, 1000, 420, skin_art(k)); uv = np.stack(np.meshgrid(A[0] + (A[2] - A[0]) * u, A[3] + (A[1] - A[3]) * vs), -1)
        for s in (1, -1): b.sheet('carbody', G * (s, 1, 1), uv=uv, mid=(0, .6, 0))
        # the two ends, gently bowed
        for end, front in ((-1, True), (0, False)):
            Q = G[:, end]; n = 12 if not b.far else 2; m = np.searchsorted(vs, .999) + 1; t = np.linspace(-1, 1, n * 2 + 1); C = PRINTS.add(f'cap{k}{front}', 380, 190, cap_art(k, front)); y0, y1 = Q[0, 1], Q[-1, 1]; E = np.stack([np.stack([Q[i, 0] * t, np.full(len(t), Q[i, 1]), Q[i, 2] + (1 if front else -1) * .055 * (1 - t * t) * min(1, 3 * (Q[-1, 1] - Q[i, 1]) / max(.1, y1 - y0) + .0)], 1) for i in range(m)]); U = np.stack([C[0] + (C[2] - C[0]) * (.5 + .5 * E[..., 0] / Q[:, 0].max() * (1 if front else -1)), C[3] + (C[1] - C[3]) * (E[..., 1] - y0) / (y1 - y0)], -1); b.sheet('carbody', E, uv=U, mid=(0, .6, 0))
        b.box('rubber', -W2 * .9, .17, -L / 2 + .1, W2 * .9, .3, L / 2 - .12, '#101214', r=0, cell=9)
        for q in c['wheels']:
            for s in (-1, 1): wheel(b, s * (W2 - .115), c['R'], (q - .5) * L, s, c['R'], k); b.box('rubber', *sorted((s * W2 * .45, s * (W2 - .03)))[:1], .2, (q - .5) * L - c['R'] - .06, sorted((s * W2 * .45, s * (W2 - .03)))[1], c['R'] * 2 + .07, (q - .5) * L + c['R'] + .06, '#08090a', r=0, cell=9, skip='-x+x')
        z = (c['glass'][1] - .5) * L - .1; y = float(curve(c['belt'], c['glass'][1])) + .05
        for s in (-1, 1): b.cushion('carbody2', s * (W2 + .06) - .085, y, z - .06, s * (W2 + .06) + .085, y + .13, z + .06, '#ffffff', puff=.012, r=.035, n=4); b.box('gloss', s * (W2 + .06) - .065, y + .022, z - .075, s * (W2 + .06) + .065, y + .11, z - .066, '#5c6b75', r=.004); b.box('rubber', *sorted((s * (W2 - .06), s * (W2 + .02)))[:1], y + .02, z - .03, sorted((s * (W2 - .06), s * (W2 + .02)))[1], y + .06, z + .03, '#16181a', r=.004)
        if b.far: return
        z = (c['screen'][1] - .5) * L; y = float(curve(c['up'], c['screen'][1])); [b.bar('rubber', (x, y + .03, z + .0), (x - .52, y + .06, z - .07), .014, .012, '#0e0f10', r=.002) for x in (.62, .0)]; b.rod('rubber', (0, float(curve(c['up'], .2 if k != 'saloon' else .36)) + .03, (.2 - .5 if k != 'saloon' else .36 - .5) * L), (0, float(curve(c['up'], .2 if k != 'saloon' else .36)) + .19, (.15 - .5 if k != 'saloon' else .32 - .5) * L), .007, '#15171a', 6)
        if k == 'suv': [b.tube('metal', [(s * .58, 1.6, -1.65), (s * .6, 1.73, -1.5), (s * .6, 1.75, -.4), (s * .6, 1.66, .15)], .017, '#b9bec2', n=8) for s in (-1, 1)]
        for s in (-1, 1): b.rod('metal', (.5, .24, -L / 2 - .03), (.5, .25, -L / 2 + .2), .03, '#8d9297', 12) if s > 0 else None
    return f
def wheel(b, x, y, z, s, R, k):
    with b.at(x, y, z, roll=-s * math.pi / 2):
        w = .11; b.lathe('rubber', [(R * .66, -w), (R * .9, -w - .004), (R * .985, -w * .8), (R, -w * .5), (R, w * .5), (R * .985, w * .8), (R * .9, w + .004), (R * .68, w)], '#17191b', 40, sharp=.9); b.lathe('metal', [(R * .68, w), (R * .66, w - .012), (R * .62, w - .05), (R * .6, -w * .3)], '#c4c9cc', 36); b.lathe('metal', [(R * .6, w * .1), (0, w * .1)], '#2b2f33', 24)
        n = {'hatch': 5, 'saloon': 10, 'suv': 6, 'van': 8}[k]
        for i in range(n):
            a = i * 6.2832 / n
            for q in ((-.09, .09) if n < 8 else (0,)): b.bar('metal', (math.cos(a) * R * .12, w * .86, math.sin(a) * R * .12), (math.cos(a + q) * R * .655, w * .8, math.sin(a + q) * R * .655), .045 if n < 8 else .034, .03, '#cdd2d5', r=.007, cell=9)
        b.lathe('metal', [(R * .19, w * .6), (R * .2, w * .86), (R * .15, w * .97), (0, w)], '#cdd2d5', 20)
def busside(door):
    """door: the side you get on from, where the front is on the left"""
    def f(d, w, h, im):
        X = lambda x: w * (1 - x if door else x); box = lambda a, y0, z, y1, r, **k: d.rounded_rectangle((min(X(a), X(z)), h * y0, max(X(a), X(z)), h * y1), h * r, **k)
        d.rectangle((0, 0, w, h), fill='#b3201a'); K = '#10151a'; d.rectangle((0, h * .93, w, h), fill='#1a1c1f'); d.rectangle((0, h * .515, w, h * .53), fill='#e9e2cf'); end = .84 if door else .97
        box(.03, .13, .97, .35, .03, fill=K); box(.1, .56, end, .78, .03, fill=K)
        for y0, y1, z in ((.13, .35, .97), (.56, .78, end)):
            [box(x, y1 - .07, x + .035, y1, .012, fill='#274a5c') for x in np.arange(.13, z - .04, .058)]; [d.polygon([(w * x, h * y0), (w * (x + .03), h * y0), (w * x, h * y1), (w * (x - .03), h * y1)], fill='#1b242b') for x in (.2, .42, .66)]; [d.line((X(x), h * y0, X(x), h * y1), fill='#2f363c', width=int(w * .004)) for x in np.arange(.14, z - .02, .115)]
        if door: [box(x, .55, x + .042, .92, .01, fill=K, outline='#c9c5ba', width=int(w * .003)) for x in (.865, .91)]
        d.rounded_rectangle((w * .25, h * .37, w * .75, h * .5), h * .01, fill='#f2ead6'); t = 'CHALK UP. CALM DOWN.  Climb near you'; s = h * .07; F = FONT('ExtraBold', s)
        while d.textlength(t, font=F) > w * .47: s *= .95; F = FONT('ExtraBold', s)
        d.text((w * .5, h * .435), t, font=F, fill='#1d3340', anchor='mm'); d.text((w * .5, h * .86), 'Cragside Buses', font=FONT('ExtraBold', h * .05), fill='#f2ead6', anchor='mm')
        for u in (.205, .775): x = X(.02 + (u - .0234) / .9532 * .96); r = w * .06; d.ellipse((x - r, h * .95 - r, x + r, h * .95 + r), fill='#0c0d0f')
    return f
def busend(front):
    def f(d, w, h, im):
        d.rectangle((0, 0, w, h), fill='#b3201a'); K = '#10151a'; d.rectangle((0, h * .93, w, h), fill='#1a1c1f'); d.rounded_rectangle((w * .06, h * .12, w * .94, h * .345), h * .02, fill=K); d.rounded_rectangle((w * .06, h * (.5 if front else .56), w * .94, h * .79), h * .02, fill=K); d.polygon([(w * .3, h * .13), (w * .5, h * .13), (w * .36, h * .34), (w * .16, h * .34)], fill='#1c262d'); d.polygon([(w * .36, h * .52), (w * .56, h * .52), (w * .4, h * .78), (w * .2, h * .78)], fill='#1c262d')
        if front: d.rounded_rectangle((w * .14, h * .375, w * .86, h * .47), h * .01, fill='#0c0d0f'); d.text((w * .27, h * .423), '8', font=FONT('Black', h * .085), fill='#ffb52e', anchor='mm'); d.text((w * .6, h * .423), 'Cragside', font=FONT('ExtraBold', h * .056), fill='#ffb52e', anchor='mm')
        for x in (.12, .88): d.ellipse((w * x - w * .06, h * .84, w * x + w * .06, h * .84 + w * .12), fill='#eef1f2' if front else '#c4211a')
        d.rounded_rectangle((w * .37, h * .87, w * .63, h * .92), h * .006, fill='#f4f4f0' if front else '#e8c33a'); d.text((w * .5, h * .895), 'CR46 GYM', font=FONT('ExtraBold', h * .034), fill='#14171a', anchor='mm')
    return f
def bus(b):
    """a double decker, its door side to +x, 9.4 m long, facing +z"""
    L, Wd, H, y0 = 9.4, 2.5, 4.3, .28; n = 9 if not b.far else 3; t = np.linspace(0, math.pi / 2, n); R = .22; q = [(Wd / 2 - R + R * math.sin(a), L / 2 - R + R * math.cos(a)) for a in t]; a_, b_ = PRINTS.add('busA', 1020, 470, busside(True)), PRINTS.add('busB', 1020, 470, busside(False)); f_, r_ = PRINTS.add('busF', 300, 514, busend(True)), PRINTS.add('busR', 300, 514, busend(False))
    ys = [y0, H - .25, H - .12, H - .03, H]; inn = [0, 0, .05, .16, .34]
    for s, art in ((1, a_), (-1, b_)): # sides; the picture's left is the back on +x and the front on -x
        P = np.array([[(s * (Wd / 2 - i), y, z) for z in (-L / 2 + R, L / 2 - R)] for y, i in zip(ys, inn)]); U = np.array([[(art[0] + (art[2] - art[0]) * (q_ if s < 0 else 1 - q_), art[3] + (art[1] - art[3]) * (y - y0) / (H - y0)) for q_ in (.02, .98)] for y in ys]); b.sheet('carbody', P, '#ffffff', uv=U, mid=(0, 2, 0))
    for s, art in ((1, f_), (-1, r_)):
        c = [(-x, z) for x, z in reversed(q)] + q; c = [(-Wd / 2, L / 2 - R)] + c + [(Wd / 2, L / 2 - R)] if False else c; P = np.array([[(x * (1 - i / Wd * 2), y, s * (z - i * .8)) for x, z in c] for y, i in zip(ys, inn)]); U = np.array([[(art[0] + (art[2] - art[0]) * (.5 + s * x / Wd), art[3] + (art[1] - art[3]) * (y - y0) / (H - y0)) for x, z in c] for y in ys]); b.sheet('carbody', P, '#ffffff', uv=U, mid=(0, 2, 0))
    b.box('gloss', -Wd / 2 + .34, H - .02, -L / 2 + .3, Wd / 2 - .34, H + .002, L / 2 - .3, '#e6e2d8', r=0, cell=3); b.box('rubber', -Wd / 2 + .1, .2, -L / 2 + .3, Wd / 2 - .1, .5, L / 2 - .3, '#101214', r=0, cell=9)
    for z in ((.205 - .5) * L, (.775 - .5) * L): [wheel(b, s * (Wd / 2 - .115), .48, z, s, .48, 'van') for s in (-1, 1)]
    if not b.far:
        for s in (-1, 1): b.tube('rubber', [(s * 1.1, 2.75, L / 2 - .1), (s * 1.3, 2.75, L / 2 + .12), (s * 1.38, 2.5, L / 2 + .18)], .018, '#15171a', n=7); b.box('rubber', s * 1.38 - .09, 2.05, L / 2 + .14, s * 1.38 + .09, 2.5, L / 2 + .2, '#15171a', r=.02)

# ---------------------------------------------------------------- the rows beyond: six houses at a time, simple but with proper roofs
def row(k):
    def f(b, n=6, w=5.4):
        r = np.random.default_rng(k + 20); b.r = r; far = b.far; b.far = True; X = 0.
        for i in range(n):
            brick = ['red', 'stock', 'dark', 'red', 'render'][r.integers(5)]; tint = light(WASH[r.integers(6)]) if brick == 'render' else light(['#ffffff', '#efe2d2', '#e6d6cc'][r.integers(3)]); h = 5.6 + r.uniform(0, .5) + (2.6 if r.random() < .2 else 0); D = 7.5; id_ = int(r.integers(99))
            quad(b, brick, (X, 0, 0), (w, 0, 0), (0, h, 0), tint); [quad(b, brick, (x, 0, -D if s < 0 else 0), (0, 0, D * -s), (0, h, 0), tint) for x, s in ((X, -1), (X + w, 1))]; quad(b, brick, (X + w, 0, -D), (-w, 0, 0), (0, h, 0), tint); rise = D / 2 * .64; clay = id_ % 5 in (1, 4); c = np.array([.44, .16, .085]) * .9 if clay else np.array([.13, .15, .18])
            for s, z in ((1, .25), (-1, -D - .25)): quad(b, 'clay' if clay else 'slate', (X if s > 0 else X + w, h - .16, z), (s * w, 0, 0), (0, rise + .16, -s * (D / 2 + .25)), c)
            for x, s in ((X, -1), (X + w, 1)): p = np.array([(x, h, 0), (x, h, -D), (x, h + rise, -D / 2)]); b.add(brick, p, [(s, 0, 0)] * 3, [(0, 1, 2)], p[:, [2, 1]] / MATS[brick]['size'], tint)
            for z, s in ((0, 1), (-D, -1)):
                for y in np.arange(.95, h - 1.5, 2.75):
                    for q, x in enumerate((.27, .73)):
                        a, d = X + w * x - .55, X + w * x + .55; Q = lambda m, x0, x1, y0_, y1_, e, c: quad(b, m, (x0 if s > 0 else x1, y0_, z + s * e), (s * (x1 - x0), 0, 0), (0, y1_ - y0_, 0), c)
                        if y < 1 and q == 0: Q('paint', a + .08, d - .08, .1, 2.3, .03, PAINTS[r.integers(8)]); continue
                        Q('ashlar', a - .08, d + .08, y - .1, y + 1.7, .02, STONE); Q('paint', a, d, y, y + 1.55, .03, WHITE); [Q('gloss', a + .06, d - .06, y + .06 + j * .75, y + .75 + j * .75, .04, ['#26323a', '#39454c', '#7d7466'][r.integers(3)]) for j in (0, 1)]
            Y = h + rise + .9; [quad(b, brick, o, u, (0, 2.2, 0), tint) for o, u in (((X, Y - 2.2, -1.7), (.6, 0, 0)), ((X + .6, Y - 2.2, -1.7), (0, 0, -1.4)), ((X + .6, Y - 2.2, -3.1), (-.6, 0, 0)), ((X, Y - 2.2, -3.1), (0, 0, 1.4)))]; quad(b, 'ashlar', (X, Y, -1.7), (.6, 0, 0), (0, 0, -1.4), STONE); [b.rod('clay', (X + .3, Y, z), (X + .3, Y + .45, z), .1, '#b5603c', 5) for z in (-2., -2.4, -2.8)]; X += w
        b.far = far
    return f

# ---------------------------------------------------------------- making it
MAKE = {**{f'house{k}': (W, house(k)) for k in range(8)}, **{f'shop{k}': (W, globals()[f'shop{k}']) for k in range(8)}, **{f'row{k}': (32.4, row(k)) for k in range(4)}, **{k: (0, car(k)) for k in CARS}, 'bus': (0, bus), **{k: (0, globals()[v]) for k, v in dict(lamp='lamp', bench='bench', litter='bin2', bins='bins', postbox='postbox', bollard='bollard', hoop='hoop', hoopbike='hoopbike', hoopbike2='hoopbike2', beacon='beacon', shelter='shelter', planter='planter', cover='cover', charger='charger', tables='tables', fence='pickup').items()}}
KEEP = {'red', 'stock', 'dark', 'render', 'slate', 'clay', 'pane', 'lamp', 'stick', 'sign', 'carbody', 'carbody2', 'flat', 'paving'}
AVG = {}
def average(m):
    """what a surface looks like from far enough away: one colour"""
    if m not in AVG: d = MATS[m]['d']; t = d.get('tex'); a = np.ones(3) if not t or not os.path.exists(f'{PICS}/{t}.webp') else (np.asarray(Image.open(f'{PICS}/{t}.webp').convert('RGB').resize((64, 64)), float) / 255 ** 1).__pow__(2.2).mean((0, 1)); AVG[m] = a * np.array(d['color'])
    return AVG[m]
def simpler(b):
    """far away, everything without a pattern of its own becomes one painted thing"""
    out = {}
    for m, l in b.parts.items(): out.setdefault(m if m in KEEP else 'flat', []).extend(l if m in KEEP else [(p, n, uv, c * average(m), i) for p, n, uv, c, i in l])
    b.parts = out; return b
def write_town(name, w, A, F):
    tris = []
    for tag, X in (('', A), ('~', F)):
        for m, q in sorted(X.items()): q['p'] = q['p'] * (-1, 1, -1) + (w, 0, 0); q['n'] = q['n'] * (-1, 1, -1); n = 't_' + m; PACK.materials.setdefault(n, MATS[m]['d']); PACK.item(name + tag, PACK.mesh(name, n, q))
        tris.append(sum(len(q['i']) for q in X.values()))
    return tris
def glowing(name, b):
    """which windows have a light on after dark: a warm sheet just behind the glass. A window's panes go together"""
    out = []; house = name.startswith(('house', 'row')); seed = sum(map(ord, name)); warm = [(1., .62, .27), (1., .7, .38), (1., .54, .2), (1., .78, .5), (.5, .66, 1.)]
    if not name.startswith(('house', 'row', 'shop', 'bus')): return None
    for m in ('pane',) if not name.startswith('row') else ('gloss',):
        for p, n, uv, c, i in b.parts.get(m, []):
            if len(p) != 4: continue
            q = p.mean(0); up = q[1] > 3.1; fl = 9 if not up else int((q[1] - 3.1) // 2.75) if not name.startswith('row') else 0; fl = int((q[1] - .6) // 2.75) if name.startswith('row') else fl
            if q[2] < -1.2 and house and not name.startswith('row') or q[2] < -.9 and not house and name != 'bus': continue
            h = np.random.default_rng([seed, int(q[0] // (1.5 if name.startswith('row') else 1.9)), fl, int(q[2] < -4)]); flat = house or up; on = h.random() < (.5 if flat else 1); w = np.array(warm[h.choice(5, p=[.3, .3, .2, .14, .06]) if flat else sum(map(ord, name)) % 2]) * h.uniform(.4, .75) * (1 if flat else 1.25)
            if name == 'bus': on, w = True, np.array([.95, .9, .75]) * .8
            if on: t = (p[:, 1:2] - p[:, 1].min()) / max(np.ptp(p[:, 1]), .01); out.append((p + n * (.012 if name != 'bus' else .02), n, uv, w * (.42 + .75 * t), i))
    if not out: return None
    return {'lit': dict(p=np.concatenate([q[0] for q in out]), n=np.concatenate([q[1] for q in out]), uv=np.concatenate([q[2] for q in out]), c=np.concatenate([q[3] for q in out]), i=np.concatenate([q[4] + o for q, o in zip(out, np.cumsum([0] + [len(q[0]) for q in out]))]))}
def shade(b): return finish(b, reach=.6)
def build_town(names, trial):
    import time; t0 = time.time(); again = not trial or not os.path.exists(f'{PICS}/t_clay.webp'); pictures(False); paint_town(again); surface('lamp', 1, 1, tex='f_white', unlit=True, glow=[1., .84, .58]); surface('flat', 1, .6); surface('carbody', 1, .22, tex='t_print'); surface('carbody2', 1, .22, tex='f_white'); surface('lit', 1, 1, tex='f_white', unlit=True, alpha=.66); surface('pool', 1, 1, tex='f_white', unlit=True, alpha=.99); PACK.materials['t_pool'] = MATS['pool']['d']; B, LIT = [], []
    if not trial: # the big pictures first, side by side
        [PRINTS.add('car' + k, 1000, 420, skin_art(k)) for k in CARS]; [PRINTS.add(f'cap{k}{e}', 380, 190, cap_art(k, e)) for k in CARS for e in (True, False)]; PRINTS.add('busA', 1020, 470, busside(True)); PRINTS.add('busB', 1020, 470, busside(False)); PRINTS.add('busF', 300, 514, busend(True)); PRINTS.add('busR', 300, 514, busend(False))
    for n in names: B += [Build(), Build(True)]; [MAKE[n][1](q) for q in B[-2:]]; LIT += [glowing(n, q) for q in B[-2:]]; simpler(B[-1])
    print('built', round(time.time() - t0, 1), 's')
    with mp.get_context('fork').Pool(3) as p: done = p.map(shade, B, chunksize=1)
    [q.update(l) for q, l in zip(done, LIT) if l]
    for k, n in enumerate(names): print(n, *write_town(n, MAKE[n][0], *done[2 * k:2 * k + 2]))
    a = np.asarray(PRINTS.im).copy(); a[a[..., 3] == 0] = (255, 255, 255, 0); print('printed as far down as', PRINTS.y + PRINTS.h); Image.fromarray(a).save(f'{PICS}/t_print.webp', quality=90, method=6); PACK.save('town_try' if trial else 'town'); print(round(time.time() - t0, 1), 's')
if __name__ == '__main__': bpy.ops.wm.read_factory_settings(use_empty=True); a = sys.argv[1:]; build_town(a or list(MAKE), bool(a))
