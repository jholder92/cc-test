"""Inside walls and floors for the iPhone game, in pieces a metre long. Each piece stands round its own middle and looks the same from both sides.
Run with:  GYM_CLOTHS=<folder of Poly Haven surfaces> python blender/rooms.py          (makes ios/Data/rooms.gym)"""
import time
import fitkit
from fitkit import *
TX = fitkit.TX
H, T, CAP, DADO = 2.7, .055, .05, 1.1
BLACK, WHITE, PLY = '#25282b', '#ece7dc', '#ffffff'

# ---------------------------------------------------------------- floors: every picture covers two metres
def tex(name, k='d'): return np.asarray(Image.open(f'{TX}/{name}_{k}.jpg').convert('RGB')).astype(float)
def crop(a, r, w, h):
    """a piece of a picture, any size, running round its edges"""
    y, x = r.integers(0, a.shape[0]), r.integers(0, a.shape[1]); return a[(y + np.arange(h))[:, None] % a.shape[0], (x + np.arange(w))[None] % a.shape[1]]
def floors():
    N = 2048; r = np.random.default_rng(4); y, x = np.mgrid[0:N, 0:N] + .5; gone = lambda e, a, b: np.clip((e - a) / (b - a), 0, 1)
    def out(k, col, h, rough, size=1024, b=1., **q):
        save(f'r_{k}', Image.fromarray(np.clip(col, 0, 255).astype('u1')), size, 88); step = N // size; save(f'r_{k}_n', bumps(h.reshape(size, step, size, step).mean((1, 3)), b), size); surface(f'r_{k}', 1, rough, tex=f'r_{k}', nrm=f'r_{k}_n', **q)
    # oak boards, 16.7 cm wide, their ends staggered
    v = tex('oak_veneer_01').transpose(1, 0, 2); grain = v.mean((0, 1)); a = np.zeros((N, N, 3)); h = np.zeros((N, N)); n = 12
    for j in range(n):
        y0, y1 = j * N // n, (j + 1) * N // n; cut = sorted(int(q) for q in (r.uniform(0, N), 0)); cut = [(j * 773) % N, ((j * 773) + int(N * r.uniform(.4, .6))) % N]
        for k in range(2):
            x0, L = cut[k], (cut[1 - k] - cut[k]) % N; p = crop(v, r, L, y1 - y0); p = grain + (p - grain) * 1.25; p = p * r.uniform(.84, 1.06) * np.array([1, r.uniform(.965, 1.01), r.uniform(.9, 1.0)]); X = (x0 + np.arange(L)) % N; yy, xx = np.mgrid[0:y1 - y0, 0:L]
            e = np.minimum(np.minimum(yy, y1 - y0 - 1 - yy), np.minimum(xx, L - 1 - xx)); t = gone(e, .5, 4); a[y0:y1, X] = p * (.3 + .7 * t[..., None]); h[y0:y1, X] = t * 3 + r.uniform(-.3, .3)
    g = a.mean(2, keepdims=True); out('oak', (g + (a - g) * .62) * np.array([1.1, 1.05, 1.0]), h, .46)
    # walnut herringbone: blocks 50 cm by 12.5
    v = tex('natural_walnut_veneer'); v = v.transpose(1, 0, 2) if v[:, :-1].std(1).mean() > v[:-1].std(0).mean() else v; grain = v.mean((0, 1)); w = N // 16; a = np.zeros((N, N, 3)); h = np.zeros((N, N)); i, j = (x // w).astype(int), (y // w).astype(int); m = (i - j) % 8; flat = m < 4
    # each square knows which block it's in and how far along
    along = np.where(flat, (m * w + x % w), ((7 - m) * w + (y % w))); over = np.where(flat, y % w, x % w); bi = np.where(flat, (i - m) % 16, i), np.where(flat, j, (j - (7 - m)) % 16); key = (bi[0] * 16 + bi[1]) * 2 + flat; R = np.random.default_rng(9); ox, oy, tone = R.integers(0, 4096, 512), R.integers(0, 4096, 512), R.uniform(.72, 1.18, 512)
    p = v[(over.astype(int) * 2 + oy[key]) % v.shape[0], (along.astype(int) + ox[key]) % v.shape[1]]; p = grain + (p - grain) * 1.2; e = np.minimum(np.minimum(over, w - over), np.minimum(along, 4 * w - along)); t = gone(e, .5, 4); out('walnut', p * tone[key][..., None] * (.3 + .7 * t[..., None]) * np.array([.82, .7, .6]), t * 3 + tone[key], .38)
    # rubber from the gym floor people: black, with specks
    f = fuzz(N, 21, (1.4, 1.4, 1), (3, 3, .6)); a = np.full((N, N, 3), 38.) + f[..., None] * 5; im = Image.fromarray(np.clip(a, 0, 255).astype('u1')); d = ImageDraw.Draw(im)
    for _ in range(9000):
        X, Y, s = r.uniform(0, N), r.uniform(0, N), r.uniform(1.4, 4.6); c = [(92, 150, 158), (150, 152, 150), (196, 188, 168), (74, 86, 92)][r.choice(4, p=[.3, .3, .15, .25])]; q = r.uniform(0, 6.28, 5); q.sort(); d.polygon([(X + np.cos(o) * s * r.uniform(.6, 1.2), Y + np.sin(o) * s) for o in q], fill=c)
    e = np.minimum(np.minimum(x % (N / 2), N / 2 - x % (N / 2)), np.minimum(y % (N / 2), N / 2 - y % (N / 2))); t = gone(e, .5, 3); out('rubber', np.asarray(im) * (.5 + .5 * t[..., None]), f * .5 + t * 2, .9)
    # carpet tiles, half a metre, their pile running opposite ways
    v = tex('wool_boucle'); g = v.mean(2); g = np.asarray(Image.fromarray(np.clip(g, 0, 255).astype('u1')).resize((512, 512), Image.LANCZOS)).astype(float); g = (g - g.mean()) / g.std(); q = np.zeros((N, N))
    for j in range(4):
        for i in range(4): q[j * 512:(j + 1) * 512, i * 512:(i + 1) * 512] = g if (i + j) % 2 else np.rot90(g)
    k = ((x // 512 + y // 512) % 2)[..., None]; e = np.minimum(np.minimum(x % 512, 512 - x % 512), np.minimum(y % 512, 512 - y % 512)); t = gone(e, 0, 4); out('carpet', (np.array([92, 101, 104]) * (1 - .1 * k) + q[..., None] * 13) * (.7 + .3 * t[..., None]), q * 1.2 + t * 1.5, .97)
    # tiles: white, chequered, slate
    def tiled(n, grout, face, lift=2.5, edge=6, wander=.4):
        c = N // n; i, j = (x // c).astype(int), (y // c).astype(int); X, Y = x % c, y % c; e = np.minimum(np.minimum(X, c - X), np.minimum(Y, c - Y)); t = gone(e, edge * .55, edge); lean = R.normal(0, 1, (n, n, 2))[j, i]; return np.array(grout) * (1 - t[..., None]) + face(i, j) * t[..., None], t * lift + (lean[..., 0] * (X / c - .5) + lean[..., 1] * (Y / c - .5)) * wander * t
    f = fuzz(N, 31, (30, 30, 1), (4, 4, .2))[..., None]; tone = R.uniform(.955, 1.0, (32, 32)); a, h = tiled(8, (150, 146, 138), lambda i, j: np.array([238, 236, 230]) * tone[j, i][..., None] + f * 2); out('tile', a, h, .2)
    veins = tex('marble_01'); veins = np.asarray(Image.fromarray(veins.astype('u1')).resize((N, N), Image.LANCZOS)).astype(float); g = veins.mean(2, keepdims=True); g = (g - g.mean()) / g.std()
    a, h = tiled(4, (120, 114, 104), lambda i, j: np.where(((i + j) % 2 == 0)[..., None], np.array([232, 226, 212]) + g * 7, np.array([44, 48, 52]) + np.clip(g, -.5, 3) * 6), 1.6, 5, .3); out('check', a, h, .22)
    f = fuzz(N, 33, (60, 18, 1), (14, 6, .7), (2.2, 2.2, .25)); a, h = tiled(4, (52, 54, 54), lambda i, j: (np.array([100, 101, 99]) + np.array([(6, 2, -4), (-6, -3, 2), (2, 4, 5), (0, 0, 0)])[(i * 3 + j) % 4]) * tone[j, i][..., None] + f[..., None] * 8, 2.5, 6); out('slate', a, h + f * .5, .58)
    # terrazzo: chips of stone in pale cement, polished flat
    im = Image.new('RGB', (N, N), (224, 219, 208)); d = ImageDraw.Draw(im)
    for _ in range(5200):
        X, Y, s = r.uniform(0, N), r.uniform(0, N), min(34, r.lognormal(2.2, .6)); c = [(190, 184, 172), (176, 112, 82), (78, 104, 98), (62, 64, 68), (206, 168, 112), (244, 242, 236)][r.choice(6, p=[.3, .16, .14, .12, .12, .16])]; m = r.integers(4, 8); an = np.sort(r.uniform(0, 6.283, m)); P = [(X + np.cos(o) * s * r.uniform(.6, 1.1), Y + np.sin(o) * s * r.uniform(.6, 1.1)) for o in an]
        for u in (-N, 0, N):
            for w_ in (-N, 0, N):
                if -40 < X + u < N + 40 and -40 < Y + w_ < N + 40: d.polygon([(q + u, z + w_) for q, z in P], fill=c)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(.8))).astype(float) + fuzz(N, 35, (40, 40, 1.6))[..., None]; e = np.minimum(np.minimum(x % 1024, 1024 - x % 1024), np.minimum(y % 1024, 1024 - y % 1024)); brass = (e < 3)[..., None]; out('terrazzo', np.where(brass, np.array([176, 142, 82]), a), np.where(e < 4, -1., 0), .16)
KINDS = ['oak', 'walnut', 'rubber', 'carpet', 'tile', 'check', 'slate', 'terrazzo']

# ---------------------------------------------------------------- inside walls
def screws(b, y0, y1):
    if b.far: return
    for s in (-1, 1):
        for u in (-.44, 0, .44):
            for y in (y0, y1): b.rod('metal', (u, y, s * (T + .012)), (u, y, s * (T + .0135)), .006, '#8a8d8e', 10)
def core(b, y0, y1): b.box('paint', -.5, y0, -T, .5, y1, T, WHITE, r=0, skip='-x+x', cell=.5 if b.far else .09)
def lower(b, top):
    """birch ply up to the waist, with a dark gap above and below it"""
    b.box('paint', -.5, 0, -T, .5, .09, T, BLACK, r=0, skip='-x+x', cell=.5); b.box('paint', -.5, .09, -T, .5, top + .012, T, BLACK, r=0, skip='-x+x', cell=.5)
    for s in (-1, 1): z = sorted((s * T, s * (T + .012))); b.box('ply_face', -.498, .098, z[0], .498, top, z[1], PLY, r=.0015, edge='ply', cell=.5)
    screws(b, .15, top - .05); b.box('oak', -.5, top + .012, -T - .02, .5, top + .034, T + .02, r=.002, skip='-x+x', cell=.5)
def cap(b): b.box('oak', -.5, H - .002, -T - .014, .5, H + CAP - .02, T + .014, r=.002, skip='-x+x', cell=.5)
def wall(b): core(b, DADO + .03, H); lower(b, DADO); cap(b)
def window(b):
    core(b, 2.34, H); lower(b, .92); cap(b); y0, y1 = .954, 2.34; bars = [-.4825, .4825, 0]
    for u in bars: k = .0175 if u else .011; b.box('paint', u - k, y0, -.028, u + k, y1, .028, BLACK, r=.002)
    for y, k in ((y0 + .018, .018), (y1 - .018, .018), (1.86, .011)): b.box('paint', -.5, y - k, -.026, .5, y + k, .026, BLACK, r=.002, skip='-x+x')
    b.box('glass', -.48, y0 + .03, -.004, .48, y1 - .03, .004, r=0)
def door(b):
    """a clear way through a metre wide, under a strip of glass"""
    core(b, 2.56, H); cap(b)
    for y in (2.13, 2.56): b.box('paint', -.5, y - .025, -T - .012, .5, y + .025, T + .012, BLACK, r=.003, skip='-x+x')
    b.box('glass', -.5, 2.155, -.004, .5, 2.535, .004, r=0); b.box('metal', -.5, 0, -T - .01, .5, .02, T + .01, '#b9bcbc', r=.001)
def jamb(b): b.box('paint', -.03, 0, -T - .014, .03, 2.585, T + .014, BLACK, r=.003)
def post(b): b.box('oak', -T - .022, 0, -T - .022, T + .022, H + CAP, T + .022, r=.004, along='y'); b.box('paint', -T - .025, 0, -T - .025, T + .025, .09, T + .025, BLACK, r=.002)
# ---------------------------------------------------------------- the extension you get with more land: a dark timber box with big windows
STEEL, CHAR, TIN = '#2c3a3e', '#4b4038', '#3a3f42'
def tops(H): return (min(H - 1.75, 4.5),) if H < 8 else (4.5, H - 1.3)
def bay(H):
    def f(b):
        rows = [(1.05, tops(H)[0])] + ([(5.9, tops(H)[1])] if len(tops(H)) > 1 else []); W = 1.62; top = H + .3; c = .5 if b.far else .2
        def slab(x0, x1, y0, y1):
            b.box('paint', x0, max(0, y0), -.05, x1, y1, 0, WHITE, r=0, cell=c); b.box('paint', x0, y0, -.24, x1, y1, -.05, TIN, r=0, cell=1)
            n = max(1, round((x1 - x0) / .125)); w = (x1 - x0) / n
            if b.far: b.box('walnut', x0, y0, -.29, x1, y1, -.24, CHAR, r=0, cell=1); return
            for i in range(n): b.box('walnut', x0 + i * w + .008, y0 + .01, -.29, x0 + (i + 1) * w - .008, y1 - .01, -.24, CHAR, r=.002, cell=9, along='y')
        slab(-2, -W, -.05, top); slab(W, 2, -.05, top); y = -.05
        for y0, y1 in rows: slab(-W, W, y, y0); y = y1
        slab(-W, W, y, top)
        for y0, y1 in rows:
            for x0, x1, p, q in ((-W, W, y0, y0 + .05), (-W, W, y1 - .05, y1), (-W, -W + .05, y0, y1), (W - .05, W, y0, y1)): b.box('paint', x0, p, -.27, x1, q, .012, STEEL, r=.004)
            for u in (-W / 3, W / 3): b.box('paint', u - .022, y0, -.19, u + .022, y1, -.09, STEEL, r=.003)
            m = y1 - .72; b.box('paint', -W, m - .022, -.185, W, m + .022, -.095, STEEL, r=.003); b.box('glass', -W + .05, y0 + .05, -.144, W - .05, y1 - .05, -.136, r=0)
        b.box('oak', -W - .04, 1.05, -.02, W + .04, 1.09, .1, r=.004); b.box('paint', -2, 0, 0, 2, .11, .014, BLACK, r=0, skip='-x+x')
        # the steel frame, half of each post with each stretch of wall
        for s_ in (-1, 1): z = sorted((s_ * 1.93, s_ * 2)); b.box('paint', z[0], 0, -.02, z[1], H + .05, .13, STEEL, r=.003); q = sorted((s_ * 1.85, s_ * 2)); b.box('metal', q[0], 0, -.02, q[1], .018, .2, '#8d9292', r=.001)
        b.box('paint', -2, H - .16, -.02, 2, H + .05, .1, STEEL, r=.003, skip='-x+x'); b.box('metal', -2, top, -.33, 2, top + .03, .04, TIN, r=.002, skip='-x+x')
    return f
def corner(H):
    def f(b): b.box('paint', -.17, -.05, -.17, .17, H + .3, .17, TIN, r=.004); b.box('metal', -.19, H + .3, -.19, .19, H + .33, .19, TIN, r=.002)
    return f
def beam(H):
    def f(b):
        for z in (-1.3, 1.3): b.box('oak', -2, H - .5, z - .08, 2, H - .12, z + .08, r=.004, skip='-x+x', along='x')
        b.rod('plastic', (0, H - .3, 0), (0, H - 1.05, 0), .008, '#1d1f20', 6); b.box('oak', -.05, H - .32, -1.3, .05, H - .2, 1.3, r=.003, along='z')
        b.lathe('paint', [(.03, H - .98), (.05, H - 1.06), (.09, H - 1.1), (.24, H - 1.24), (.25, H - 1.262), (.236, H - 1.255), (.08, H - 1.12), (.01, H - 1.11)], '#1f5a60', n=12 if b.far else 32); b.lathe('glow_', [(.0, H - 1.225), (.09, H - 1.222), (.11, H - 1.2), (.05, H - 1.15)], n=10 if b.far else 20)
    return f
def roof(H):
    def f(b):
        for x0, z0, x1, z1 in ((-2, -2, 2, -.9), (-2, .9, 2, 2), (-2, -.9, -.9, .9), (.9, -.9, 2, .9)): b.box('paint', x0, H + .06, z0, x1, H + .2, z1, WHITE, r=0, cell=9)
    return f
def lintel(H):
    y = H - 1.4
    def f(b):
        for p, q, d in ((y, y + .035, 0), (y + .3, y + .335, 0), (y + .035, y + .3, .09)): b.box('paint', -2, p, -.56 + d, 2, q, -.012 - d, STEEL, r=.002, skip='-x+x', cell=.4)
        for u in () if b.far else (-1, 0, 1):
            for z in (-.47, -.1): b.box('paint', u - .006, y + .035, z - .09, u + .006, y + .3, z + .09, STEEL, r=0)
    return f
def side(H):
    def f(b):
        y = H - 1.4; b.box('paint', -.075, 0, -.56, .075, y, -.012, STEEL, r=.004); b.box('metal', -.13, 0, -.62, .13, .02, -.012, '#8d9292', r=.002)
        for z in () if b.far else (-.6,):
            for u in (-.1, .1): b.rod('chrome', (u, .02, z), (u, .036, z), .012, '#b9bcbc', 6)
    return f
HEIGHTS = [5.6, 6.6, 6.8, 10, 10.5, 13.6, 14, 16, 18]
def patch(k):
    def f(b): b.box('paint', -.5, -.02, -.5, .5, -.001, .5, '#8a8d8e', r=0); p = np.array([(-.5, 0, .5), (.5, 0, .5), (.5, 0, -.5), (-.5, 0, -.5)]); b.add(f'r_{k}', p, np.tile([0, 1., 0], (4, 1)), [(0, 1, 2), (0, 2, 3)], np.stack([p[:, 0] / 2, p[:, 2] / 2], 1))
    return f
if __name__ == '__main__':
    t0 = time.time(); pictures(); floors(); surface('glow_', 1, 1, tex='f_white', unlit=True, glow=[1., .93, .8]); surface('ply_face', .9, .6, tex='f_maple', nrm='f_maple_n', rgh='f_maple_r', color=(1.02, .9, .72), bump=.8)
    for n, g in [('part~wall', wall), ('part~window', window), ('part~door', door), ('part~post', post), ('part~jamb', jamb)] + [(f'annex~{n}~{round(H * 10)}', g(H)) for H in HEIGHTS for n, g in (('bay', bay), ('corner', corner), ('beam', beam), ('roof', roof), ('lintel', lintel), ('side', side))] + [(f'floor~{k}', patch(k)) for k in KINDS]:
        a = []
        for far in (False, True): b = Build(far); g(b); a.append(finish(b, floor=False, reach=.13))
        print(n, *write(n, 0, *a))
    PACK.save('rooms'); print(round(time.time() - t0, 1), 's')
