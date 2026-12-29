"""The iPhone game's bigger gyms: a brick warehouse, a church, two big modern halls, a timber community centre and the free-build sheds.
Every wall is made in its own measurements, as in shed.py: u runs left to right as you face it, y is up, z comes into the room. The near walls and most of the roof are cut away.
  GYM_HALLS=<folder of scanned stone, brick, concrete and pine> GYM_CLOTHS=... python blender/halls.py <gym> [name of a wall ...]"""
import multiprocessing as mp, time, sys
import fitkit, shed
from fitkit import *
Prints.SIZE, Prints.TALL = 2048, 2048 if 'urban' in sys.argv else 1024; fitkit.PRINTS.__init__(); PRINTS = fitkit.PRINTS
from shed import quad, sheeted, beam, bolts, exits, extinguisher, firedoor, tray, entrance, bigdoor, poster, art, SLOPE, SHEET, BARE
SCAN = os.environ.get('GYM_HALLS', ''); B, Z0 = '#23272b', -.06
# where each one stands on its floor plan, how high, and where its front door is, measured along the front wall
GYMS = dict(hackney=dict(at=(4, 4, 28, 24), H=(10.5, 13.6), door=19, style='brick'), urban=dict(at=(8, 8, 32, 32), H=(14.,), door=2, style='church'), mega=dict(at=(12, 12, 48, 48), H=(14., 18.), door=10, style='modern'), comp=dict(at=(8, 8, 48, 32), H=(16.,), door=10, style='modern'),
            community=dict(at=(8, 8, 32, 24), H=(6.6, 10.), door=6, style='timber'), sandbox_empty=dict(at=(8, 8, 56, 32), H=(16.,), door=24, style='shed'), sandbox=dict(at=(8, 8, 64, 32), H=(16.,), door=24, style='shed'))
ME = None

# ---------------------------------------------------------------- surfaces
PALE = dict(pine=((.86, .72, .53), .75, .6), concrete=((.7, .7, .69), .8, .3))
def paint_halls(again):
    for n, src, z, col, rough in (('sand', 'sandstone_blocks_08', 3., (1.28, 1.3, 1.36), 1), ('brick', 'medieval_red_brick', 2.2, (1.16, 1.1, 1.06), 1), ('concrete', 'concrete_wall_008', 2.71, (1., 1., 1.), .95), ('pine', 'hinoki_planks', 1.9, (1., 1., 1.), .85)):
        if again:
            for k, e in (('d', ''), ('n', '_n'), ('r', '_r')):
                im = Image.open(f'{SCAN}/{src}_{k}.jpg').convert('RGB')
                if k == 'd' and n in PALE: # bleached: the grain kept, the colour moved to where it should be
                    a = np.asarray(im).astype(float) / 255; g = a.mean(2, keepdims=True); want, keep, rich = PALE[n]; a = np.array(want) * (1 + (g / g.mean() - 1) * keep) * (1 + (a / (g + 1e-6) / (a / (g + 1e-6)).mean((0, 1)) - 1) * rich); im = Image.fromarray(np.clip(a * 255, 0, 255).astype('u1'))
                save(f'h_{n}{e}', im, 1024 if k == 'd' else 512, 84)
        surface(n, z, rough, tex=f'h_{n}', nrm=f'h_{n}_n', rgh=f'h_{n}_r', color=col, bump=1.1 if n != 'pine' else .7)
    # the same bricks under thick white paint
    surface('limewash', 2.2, .62, tex='f_white', nrm='h_brick_n', bump=.8); surface('ashlar', .8, .8, tex='t_ashlar', nrm='t_ashlar_n', bump=.9)
    if again: # holes in rows, for the panels that keep the noise down
        n = 512; y, x = np.mgrid[0:n, 0:n] / n; d = np.hypot((x * 16) % 1 - .5, (y * 16) % 1 - .5); a = np.clip((d - .2) / .07, 0, 1); save('h_perf', Image.fromarray((90 + 165 * a).astype('u1')), n); save('h_perf_n', bumps(a * .8, 1.6), n)
    surface('perf', .5, .5, tex='h_perf', nrm='h_perf_n', bump=.7); surface('print', 1, .55, tex=PICNAME); surface('sticker', 1, .6, tex=PICNAME, cut=True); surface('stain', 1, .25, tex=PICNAME, glowTex=PICNAME, glow=[.55, .55, .55], bump=0)
    surface('screen', 1, .2, tex=PICNAME, glowTex=PICNAME, color=(.1, .1, .1), glow=[.8, .8, .8]); surface('lamp', 1, 1, tex='f_white', unlit=True, glow=[1., .93, .8]); surface('foam', .3, .95, tex='f_grit', nrm='f_grit_n')

# ---------------------------------------------------------------- walls with holes in them
def curve(kind, w, n=18):
    """the top of an opening, from one side to the other: how high it is above where the arch starts"""
    x = np.linspace(-w / 2, w / 2, n + 1)
    if kind == 'pointed': R = w; return x, np.sqrt(np.maximum(0, R * R - (np.abs(x) + R - w / 2) ** 2))
    if kind == 'round': return x, np.sqrt(np.maximum(0, w * w / 4 - x * x))
    if kind == 'shallow': s = w * .16; R = (w * w / 4 + s * s) / (2 * s); return x, np.sqrt(R * R - x * x) - (R - s)
    return x, np.zeros(n + 1)
class Hole:
    def __init__(s, u0, u1, y0, y1, top='flat', deep=.3, kind=None): s.u0, s.u1, s.y0, s.y1, s.top, s.deep, s.kind = u0, u1, y0, y1, top, deep, kind; s.x, s.k = curve(top, u1 - u0); s.x = s.x + (u0 + u1) / 2; s.spring = y1 - s.k.max()
    @property
    def rect(s): return (s.u0, s.u1, s.y0, s.y1)
def pierced(b, mat, L, y0, y1, holes, c='#ffffff', cell=.6, z=Z0, reveal=None, rc='#ffffff'):
    """a flat wall with openings through it, and the thickness you see in each of them"""
    l = [h for h in holes if h.y1 > y0 and h.y0 < y1]; sheeted(b, mat, L, y0, y1, z, [h.rect for h in l], c, cell); size = MATS[mat]['size']
    for h in l:
        if h.top != 'flat':
            for (a, p), (d, q) in zip(zip(h.x, h.spring + h.k), list(zip(h.x, h.spring + h.k))[1:]):
                P = np.array([(a, p, z), (d, q, z), (d, h.y1, z), (a, h.y1, z)]); b.add(mat, P, [(0, 0, 1)] * 4, [(0, 1, 2), (0, 2, 3)], np.stack([P[:, 0], -P[:, 1]], 1) / size, c(P) if callable(c) else c)
        if reveal and h.kind != 'door':
            r = MATS[reveal]['size']; g = h.deep
            for o, u, v in (((h.u0, h.y0, z - g), (0, 0, g), (0, h.spring - h.y0, 0)), ((h.u1, h.y0, z), (0, 0, -g), (0, h.spring - h.y0, 0)), ((h.u0, h.y0, z), (h.u1 - h.u0, 0, 0), (0, 0, -g))): quad(b, reveal, o, u, v, rc, .5)
            for (a, p), (d, q) in zip(zip(h.x, h.spring + h.k), list(zip(h.x, h.spring + h.k))[1:]):
                n = unit(np.array([[q - p, -(d - a), 0]]))[0]; P = np.array([(a, p, z), (d, q, z), (d, q, z - g), (a, p, z - g)]); b.add(reveal, P, [n] * 4, [(0, 2, 1), (0, 3, 2)], np.stack([P[:, 0] + P[:, 1], P[:, 2]], 1) / r, rc)
def ends(b, L, H, c='#8f9490', post=B, mat='foam'):
    """the thickness of the wall where the building is cut, and what stands on its corners"""
    for u, s in ((0, -1), (L, 1)): quad(b, mat, (u, 0, -.36) if s < 0 else (u, 0, -.06), (0, 0, .3 if s < 0 else -.3), (0, H + .3, 0), c, 1.2)
    b.box('paint', 0, H + .02, -.36, L, H + .3, Z0, post, r=.004, cell=2)
def pane(b, h, z=-.22, lift=0):
    """glass to fill an opening, whatever its shape"""
    if h.spring > h.y0: quad(b, 'glass', (h.u0, h.y0, z), (h.u1 - h.u0, 0, 0), (0, h.spring - h.y0, 0), cell=9)
    if h.top != 'flat':
        for (a, p), (d, q) in zip(zip(h.x, h.k), list(zip(h.x, h.k))[1:]): P = np.array([(a, h.spring, z), (d, h.spring, z), (d, h.spring + q, z), (a, h.spring + p, z)]); b.add('glass', P, [(0, 0, 1)] * 4, [(0, 1, 2), (0, 2, 3)], P[:, :2])
def bars(b, h, across, up, w=.028, d=.05, z=-.22, c=B, frame=.05):
    """steel glazing bars, cut to the curve at the top"""
    top = lambda u: h.spring + np.interp(u, h.x, h.k)
    for s, u in ((1, h.u0), (-1, h.u1)): b.box('paint', *sorted((u, u + s * frame)), 0, 0, 0, 0, c) if 0 else b.box('paint', min(u, u + s * frame), h.y0, z - d / 2, max(u, u + s * frame), h.spring + .02, z + d / 2, c, r=.003, cell=1.5)
    b.box('paint', h.u0, h.y0, z - d / 2, h.u1, h.y0 + frame, z + d / 2, c, r=.003, cell=1.5)
    if h.top == 'flat': b.box('paint', h.u0, h.y1 - frame, z - d / 2, h.u1, h.y1, z + d / 2, c, r=.003, cell=1.5)
    else: [b.bar('paint', (a, h.spring + p - frame / 2, z), (e, h.spring + q - frame / 2, z), d, frame, c, r=0, cell=1) for (a, p), (e, q) in zip(zip(h.x, h.k), list(zip(h.x, h.k))[1:])]
    for k in range(1, across): u = h.u0 + (h.u1 - h.u0) * k / across; b.box('paint', u - w / 2, h.y0, z - d / 2, u + w / 2, top(u), z + d / 2, c, r=0, cell=2)
    n = max(1, round((h.spring - h.y0) / up)) if up > 0 else 0
    for k in range(1, n + (h.top != 'flat')): y = h.y0 + (h.spring - h.y0) * k / n; b.box('paint', h.u0, y - w / 2, z - d / 2 + .004, h.u1, y + w / 2, z + d / 2 - .004, c, r=0, cell=2)
def arch(b, mat, h, wide=.24, out=.02, c='#ffffff', n=None, key=None):
    """a ring of wedge-shaped stones or bricks round the top of an opening"""
    n = n or max(9, int((h.u1 - h.u0) / .075) | 1); x, k = curve(h.top, h.u1 - h.u0, 200); s = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(k)))]; t = np.linspace(0, s[-1], n + 1); X, Y = np.interp(t, s, x) + (h.u0 + h.u1) / 2, np.interp(t, s, k) + h.spring; g = np.gradient(np.stack([X, Y], 1), axis=0); g /= np.linalg.norm(g, axis=1)[:, None]; N = np.stack([-g[:, 1], g[:, 0]], 1); col = light(c)
    for q in range(n):
        a, d = np.array([X[q], Y[q]]), np.array([X[q + 1], Y[q + 1]]); e, f = d + N[q + 1] * wide, a + N[q] * wide; m = (a + d + e + f) / 4; P2 = [m + (p - m) * np.array([.985, .985]) for p in (a, d, e, f)]; z = Z0 + out + b.r.uniform(0, .004); w = (np.array(col) * b.r.uniform(.86, 1.06)).tolist(); size = MATS[mat]['size']
        P = np.array([(*p, z) for p in P2]); b.add(mat, P, [(0, 0, 1)] * 4, [(0, 1, 2), (0, 2, 3)], P[:, :2] / size + q * .37, np.array([w] * 4))
        for i in range(4): p, r = P2[i], P2[(i + 1) % 4]; v = r - p; nn = np.array([v[1], -v[0], 0]) / (np.hypot(*v) + 1e-9); S = np.array([(*p, Z0 - .01), (*r, Z0 - .01), (*r, z), (*p, z)]); b.add(mat, S, [nn] * 4, [(0, 1, 2), (0, 2, 3)], S[:, [0, 2]] / size, np.array([w] * 4))

# ---------------------------------------------------------------- the strip of roof round the edge
def boards(b, L, H, reach, span, under=('oak', '#a57a4e'), over='#565e64', thick=.12, step=.25):
    """boarding seen from below, and slates or sheet on top"""
    Y = lambda d: H + .3 + SLOPE * d; n = unit(np.array([[0, 1, -SLOPE]]))[0]; us = np.unique(np.r_[np.arange(span[0], span[1], 1.), span[1]])
    for a, d in zip(us, us[1:]):
        (a0, a1), (d0, d1) = reach(a), reach(d); a1, d1 = max(a0, a1), max(d0, d1)
        if a1 - a0 < 1e-4 and d1 - d0 < 1e-4: continue
        for mat, c, y, s in ((under[0], under[1], 0, -1), ('paint', over, thick, 1)): q = np.array([(a, Y(a0) + y, a0), (d, Y(d0) + y, d0), (d, Y(d1) + y, d1), (a, Y(a1) + y, a1)]); b.add(mat, q, [n * s] * 4, [(0, 1, 2), (0, 2, 3)], q[:, [2, 0]] / MATS[mat]['size'], c)
        if s and under[0] != 'paint': # the gaps between the boards
            for z in np.arange(step, SHEET, step):
                if z < min(a1, d1) and z > max(a0, d0): b.box('paint', a, Y(z) - .002, z - .004, d, Y(z) + .001, z + .004, '#2c2219', r=0, cell=9, skip='-x+x+y')
        if abs(a1 - SHEET) < 1e-6 and abs(d1 - SHEET) < 1e-6: q = np.array([(a, Y(a1), a1), (d, Y(d1), d1), (d, Y(d1) + thick, d1), (a, Y(a1) + thick, a1)]); b.add('foam', q, [(0, 0, 1)] * 4, [(0, 1, 2), (0, 2, 3)], q[:, :2] / .3, '#d8c08a')
def lamps(b, cols, L, H, f):
    r = [u for u in cols if 3.6 < u < L - 3.6]
    for a, d in zip(r, r[1:]): f((a + d) / 2, min(1.1, (d - a) / 2 - .5))
def strip(b, u, w, y, z, H, c='#f1efe9'):
    b.box('paint', u - w, y, z - .05, u + w, y + .06, z + .05, c, r=.01, cell=1); b.box('lamp', u - w + .03, y - .012, z - .036, u + w - .03, y, z + .036, r=.004, cell=1); [b.rod('metal', (u + s * w * .7, y + .06, z), (u + s * w * .7, H + .3, z), .003, '#8d9296', 5) for s in (-1, 1)]
def dish(b, u, y, z, H, c):
    b.rod('metal', (u, y + .32, z), (u, H + .32, z), .006, '#33373a', 6)
    with b.at(u, y, z): b.lathe('gloss', [(.03, .34), (.06, .3), (.07, .22), (.16, .16), (.3, .03), (.31, 0), (.295, .005), (.15, .14), (.04, .18)], c, 32); b.lathe('lamp', [(.001, .03), (.05, .04), (.065, .08), (.045, .13)], n=16)

# ---------------------------------------------------------------- what's printed on them
def ghost(d, w, h, im):
    """an old sign painted straight on to the bricks, and most of the way to washing off"""
    F = lambda t, y, s, c, wt='ExtraBold': (z := Image.new('RGBA', (w, int(h * s)), (0, 0, 0, 0)), words(t, c, None, wt, .94, .86)(ImageDraw.Draw(z), *z.size, z), im.alpha_composite(z, (0, int(h * y))))
    d.rectangle((0, 0, w, h), '#23343c'); d.rectangle((w * .012, h * .03, w * .988, h * .97), outline='#e9dcc0', width=max(2, int(h * .012)))
    F('PELHAM & DAUGHTERS', .07, .3, '#f0e3c6'); F('ROPE, TWINE & TACKLE', .39, .22, '#e2a24c'); F('MADE IN THIS BUILDING SINCE 1887', .66, .13, '#f0e3c6', 'SemiBold'); d.line((w * .3, h * .87, w * .7, h * .87), '#e2a24c', max(2, int(h * .012)))
    a = np.asarray(im).astype(float); n, m = a.shape[:2]; f = fuzz(512, 71, (1.2, 5, 1.2), (6, 6, .8), (30, 30, .8)); f = np.asarray(Image.fromarray(f.astype('f')).resize((m, n), Image.BICUBIC)); y = np.arange(n)[:, None]; brick = ((y / n * h / DOTS / .0755) % 1 < .12) * .9
    a[..., 3] = 255 * np.clip(1.25 - np.maximum(f * .55, 0) - brick, 0, 1); a[..., 3] = np.where(a[..., 3] > 120, 255, 0); im.paste(Image.fromarray(a.astype('u1')))
DOTS = 150
def scene(k):
    """what the windows show, before it's broken up into glass"""
    def f(x, y):
        c = np.zeros((*x.shape, 3)); P = lambda *q: np.array(q, float); sky = P(70, 128, 190) * y[..., None] + P(244, 190, 98) * (1 - y[..., None]); c[:] = sky
        def ridge(base, amp, per, off, col): h = base + amp * (1 - abs(((x * per + off) % 1) * 2 - 1)); m = y < h; c[m] = col; m2 = m & (y > h - .05) & (amp > .12); c[m2] = P(244, 244, 236)
        if k == 0: r = np.hypot(x - .5, (y - .74) * 2.6); c[r < .3] = P(250, 214, 92); c[(r > .3) & (r < .42)] = P(238, 140, 62); ridge(.34, .26, 1., .1, P(74, 104, 148)); ridge(.22, .16, 1.6, .5, P(196, 82, 58)); ridge(.12, .1, 2.2, .2, P(44, 122, 104))
        elif k == 1: c[:] = P(38, 66, 128) * (.7 + .5 * y[..., None]); s = .5 + .22 * np.sin(y * 13); m = abs(x - s) < .075; c[m] = P(236, 164, 58); m = abs(x - s + .13) < .04; c[m] = P(208, 66, 52); r = np.hypot(x - .5, (y - .86) * 2.6); c[r < .2] = P(246, 240, 214); ridge(.08, .16, 1.4, .3, P(60, 136, 112))
        else: c[:] = P(196, 74, 54) * (.75 + .4 * y[..., None]); u = abs(x - .5) * 2; m = u < .8 - 1.1 * abs(y - .5); c[m] = P(58, 126, 160); m = u < .5 - 1. * abs(y - .5); c[m] = P(246, 202, 96); m = u < .22 - .8 * abs(y - .5); c[m] = P(244, 240, 226); c[y < .1] = P(44, 96, 88)
        return c
    return f
def stained(k):
    def f(d, w, h, im):
        r = np.random.default_rng(k + 11); y, x = np.mgrid[0:h, 0:w]; s = w / 5.2; nx, ny = int(w / s) + 3, int(h / s) + 3; gx, gy = np.meshgrid(np.arange(-1, nx - 1), np.arange(-1, ny - 1)); px, py = (gx + r.uniform(.12, .88, gx.shape)) * s, (gy + r.uniform(.12, .88, gx.shape)) * s
        near = np.full((2, h, w), 1e9); who = np.zeros((h, w), int)
        for i, (a, e) in enumerate(zip(px.ravel(), py.ravel())):
            t = np.hypot(x - a, y - e); m = t < near[0]; near[1] = np.where(m, near[0], np.minimum(near[1], t)); near[0] = np.where(m, t, near[0]); who[m] = i
        c = scene(k)(np.clip(px.ravel() / w, 0, 1)[None], np.clip(1 - py.ravel() / h, 0, 1)[None])[0] * r.uniform(.82, 1.14, (px.size, 1)); a = c[who] * (1 + .05 * fuzz(512, 5, (3, 3, 1))[(y * 512 // h) % 512, (x * 512 // w) % 512])[..., None]; lead = np.clip((near[1] - near[0]) / (w * .022), 0, 1)[..., None]; a = a * lead + np.array([26, 26, 30]) * (1 - lead)
        im.paste(Image.fromarray(np.clip(a, 0, 255).astype('u1')).convert('RGBA'))
    return f
def table(d, w, h, im):
    d.rectangle((0, 0, w, h), '#0d1420'); d.rectangle((0, 0, w, h * .17), '#e0442f'); F = lambda t, x, y, s, c, W, wt='SemiBold': (z := Image.new('RGBA', (int(w * W), int(h * s)), (0, 0, 0, 0)), words(t, c, None, wt, .98, .8)(ImageDraw.Draw(z), *z.size, z), im.alpha_composite(z, (int(w * x), int(h * y))))
    F('SEMI-FINAL', .03, .03, .11, '#ffffff', .4, 'ExtraBold'); F('ROUTE 3', .72, .04, .09, '#ffd9d2', .24)
    for k, (n, t) in enumerate((('M. OKONKWO', '42+'), ('L. FERREIRA', '41'), ('J. HALLIDAY', '38+'), ('S. NAKANO', '36'), ('P. LINDQVIST', '33+'), ('A. MBEKI', '31'))): y = .2 + k * .13; d.rectangle((w * .02, h * y, w * .98, h * (y + .118)), '#1a2536' if k % 2 else '#223049'); d.rectangle((w * .02, h * y, w * .035, h * (y + .118)), ['#f1c232', '#c9d0d6', '#c98246', '#3c74c4', '#3c74c4', '#3c74c4'][k]); F(str(k + 1), .05, y + .02, .08, '#9fb2cc', .06); F(n, .13, y + .02, .08, '#ffffff', .48); F(t, .78, y + .02, .08, '#ffd35a', .16, 'ExtraBold')
def giant(t, c):
    def f(d, w, h, im): words(t, c, None, 'ExtraBold', .98, .95)(d, w, h, im); a = np.asarray(im).copy(); a[..., 3] = np.where(a[..., 3] > 120, 255, 0); im.paste(Image.fromarray(a))
    return f
def drawings(d, w, h, im):
    """what the children made last week"""
    d.rectangle((0, 0, w, h), '#c89f6a'); r = np.random.default_rng(8)
    for k in range(10):
        x, y = w * (.03 + .195 * (k % 5)), h * (.06 + .47 * (k // 5)); q = Image.new('RGBA', (int(w * .165), int(h * .38)), '#fbf8ef'); e = ImageDraw.Draw(q); W, H = q.size; c = ['#e0584a', '#3f8fd0', '#f0b43c', '#4fae72', '#8f62c8']; o = r.permutation(5)
        if k % 3 == 0: e.polygon([(0, H), (W * .3, H * .35), (W * .55, H * .7), (W * .75, H * .3), (W, H)], c[o[0]]); e.ellipse((W * .7, H * .08, W * .92, H * .24), c[2])
        elif k % 3 == 1: e.rectangle((W * .15, H * .1, W * .4, H * .95), c[o[0]]); [e.ellipse((W * (.2 + .1 * (j % 2)), H * (.15 + j * .15), W * (.28 + .1 * (j % 2)), H * (.2 + j * .15)), c[o[1 + j % 3]]) for j in range(5)]; e.ellipse((W * .5, H * .3, W * .68, H * .42), '#f0c8a0'); e.line((W * .59, H * .42, W * .59, H * .68), c[o[2]], 6); e.line((W * .59, H * .48, W * .36, H * .4), c[o[2]], 5); e.line((W * .59, H * .68, W * .48, H * .85), c[o[2]], 5); e.line((W * .59, H * .68, W * .72, H * .85), c[o[2]], 5)
        else: [e.arc((W * (.1 + j * .06), H * (.2 + j * .06), W * (.9 - j * .06), H * (1.2 - j * .06)), 180, 360, c[j], 8) for j in range(5)]
        im.alpha_composite(q.rotate(r.uniform(-5, 5), expand=True), (int(x), int(y)))

# ---------------------------------------------------------------- five ways to build
def spread(L, gap, keep=()):
    """columns along a wall, stepping aside for doors"""
    n = max(2, round(L / gap)); out = []
    for k in range(n + 1):
        u = min(L - .2, max(.2, L * k / n))
        for a, d in keep:
            if a - .45 < u < d + .45: u = a - .45 if u - a < d - u else d + .45
        out.append(u)
    return out
def ways(front, L): D = ME['door']; return [(D, D + 2)] if front else []
def brick(b, name, L, H):
    front = name == 'front'; doors = ways(front, L); fire = {'back': L - 6.4, 'east': L - 3.}.get(name); keep = doors + ([(fire - .6, fire + .6)] if fire else []); cols = spread(L, 4.8, keep); holes = [Hole(a, d, -1, 2.75, kind='door') for a, d in doors]; rows = [(3.35, 6.35)] + [(y, y + 2.2) for y in (7.35, 10.45) if y + 2.4 < H]
    lit = [] if name == 'back' else [(a, d) for a, d in zip(cols, cols[1:]) if d - a > 3.2]; wins = []
    for k, (y0, y1) in enumerate(rows):
        for a, d in lit if k == 0 or name != 'back' else []: m = (a + d) / 2; w = min(2.7, d - a - 1.3); wins.append(Hole(m - w / 2, m + w / 2, y0, y1, 'shallow', .3))
    if name == 'back': wins = [Hole((a + d) / 2 - 1.3, (a + d) / 2 + 1.3, rows[-1][0], rows[-1][1], 'shallow', .3) for a, d in zip(cols, cols[1:]) if d - a > 3.8]
    def sooty(p): t = np.clip(1 - p[:, 1] / 3.5, 0, 1) * 0 + np.clip((p[:, 1] - H + 2.5) / 2.5, 0, 1) * .3; q = .5 + .5 * np.sin(p[:, 0] * 1.3 + p[:, 1] * .7) * np.sin(p[:, 0] * .43 - p[:, 1] * 1.1); return np.ones((len(p), 3)) * (1 - t - .16 * q)[:, None]
    pierced(b, 'brick', L, 2.6, H + .1, holes + wins, sooty, .5, reveal='brick', rc='#cfc8c0'); chipped = lambda p: light('#e9e6de') * (1 - np.clip(1 - p[:, 1] / .5, 0, 1) * (.16 + .2 * (.5 + .5 * np.sin(p[:, 0] * 5.1) * np.sin(p[:, 0] * 1.7 + 1))))[:, None]
    pierced(b, 'limewash', L, 0, 2.6, holes, chipped, .3); clear = [(0, *([] if not doors else [doors[0][0] - .06])), (doors[0][1] + .06, L)] if doors else [(0, L)]
    for a, d in clear: b.box('ashlar', a, 2.56, Z0 - .02, d, 2.68, .02, '#cdc3b2', r=.012, cell=.6); b.box('paint', a, 0, Z0, d, .16, -.03, B, r=.004, cell=1.4)
    for w in wins:
        pane(b, w); bars(b, w, 6, .52); arch(b, 'brick', w, .23, .012, '#b9a89a'); b.box('ashlar', w.u0 - .12, w.y0 - .13, -.3, w.u1 + .12, w.y0, .05, '#d8cfbf', r=.012, cell=.5); m = (w.u0 + w.u1) / 2; q = (w.u1 - w.u0) / 6 # a light that opens, and its handle
        b.box('paint', m - q, w.y0 + .52, -.2, m + q, w.y0 + .56, -.16, B, r=.002); b.box('paint', m - q, w.y0 + 1.04, -.2, m + q, w.y0 + 1.08, -.16, B, r=.002); b.box('metal', m - .015, w.y0 + .56, -.16, m + .015, w.y0 + .7, -.12, '#b58d3c', r=.004)
    for u in cols: # piers, a tie plate on each, and a timber truss springing from the top
        b.box('ashlar', u - .33, 0, Z0, u + .33, .5, .1, '#bfb6a6', r=.015, cell=.5); quadbox(b, 'limewash', u - .29, .5, u + .29, 2.6, .07, '#e9e6de'); quadbox(b, 'brick', u - .29, 2.6, u + .29, H - 1.5, .07, '#e6ded6'); b.box('ashlar', u - .36, H - 1.5, Z0, u + .36, H - 1.3, .2, '#d8cfbf', r=.015, cell=.5)
        if 6.7 < H - 2: b.rod('paint', (u, 6.85, .07), (u, 6.85, .1), .19, B, 28); b.rod('metal', (u, 6.85, .1), (u, 6.85, .15), .045, '#5a5f63', 6)
        if 3.6 < u < L - 3.6:
            y = H - .02; W = '#8d6a45'; b.bar('oak', (u, y, 0), (u, y + SLOPE * BARE, BARE), .2, .3, W, r=.01); b.bar('oak', (u, H - 1.25, .1), (u, y - .1, 1.45), .18, .2, W, r=.01); b.box('oak', u - .1, H - 1.3, -.02, u + .1, y, .16, W, r=.01, along='y')
            for z in (.1, 1.42): b.box('paint', u - .115, y - .2 + SLOPE * z, z - .05, u + .115, y + .16 + SLOPE * z, z + .05, B, r=.003)
            b.rod('paint', (u, H - .55, 0), (u, H - .55, BARE), .018, B, 10); b.rod('paint', (u, H - .72, .9), (u, H - .72, 1.15), .035, B, 6) if 0 else None
    ends(b, L, H, '#8a5a45', '#5a4336', 'brick'); lamps(b, cols, L, H, lambda u, w: dish(b, u, H - 1.5, 2.3, H, '#24544d'))
    if name == 'back': s = [u for u in cols]; m = (s[1] + s[3]) / 2; W = s[3] - s[1] - .8; b.sign('ghost', W, W * .24, ghost, DOTS, 'sticker', at=(m, H - 5.6 if H < 12 else 8.2, .0705)); extinguisher(b, 7.4); poster(b, 'rules', 2.3, 1.3, .8, 1.)
    if name == 'east': poster(b, 'jam', 7.2, 1.3); poster(b, 'topo', 8.1, 1.3); extinguisher(b, fire - 1.6)
    if name == 'west': poster(b, 'setter', 6.3, 1.3); poster(b, 'kids', 7.2, 1.3)
    if fire: firedoor(b, fire)
    if front: entrance(b, *doors[0], H); exits(b, doors[0][0] + 1, 2.9); extinguisher(b, doors[0][0] - .9); poster(b, 'jam', 5.4, 1.3); poster(b, 'topo', 6.3, 1.3)
    # heating pipes and a tray of cables, because old buildings have had things added
    for y in (2.9, 3.02): 
        for a, d in clear: b.tube('paint', [(a + .1, y, .1), (d - .1, y, .1)], .028, '#a8432f', n=12, smooth=1)
    if name != 'front': tray(b, .4, L - .4, H - 1.75, [(cols[1] + .6, 1.35)])
def quadbox(b, mat, u0, y0, u1, y1, z, c):
    """a flat pier: its face and two sides, the bricks lined up with the wall's"""
    quad(b, mat, (u0, y0, z), (u1 - u0, 0, 0), (0, y1 - y0, 0), c, .5); quad(b, mat, (u0, y0, Z0), (0, 0, z - Z0), (0, y1 - y0, 0), c, .5); quad(b, mat, (u1, y0, z), (0, 0, Z0 - z), (0, y1 - y0, 0), c, .5)
def shaft(b, u, y0, y1, r=.095, c='#ded2bb'):
    """a slim stone column against the wall, with a moulded foot and a carved top"""
    with b.at(u, 0, Z0 + r * .7):
        b.lathe('ashlar', [(r * 2.1, y0), (r * 2.1, y0 + .1), (r * 1.6, y0 + .13), (r * 1.75, y0 + .18), (r * 1.2, y0 + .24), (r, y0 + .27), *((r, q) for q in np.linspace(y0 + .6, y1 - .75, max(2, int((y1 - y0) / 1.2)))), (r, y1 - .42), (r * 1.25, y1 - .4), (r * 1.05, y1 - .37), (r * 1.2, y1 - .25), (r * 2, y1 - .1), (r * 2.2, y1 - .08), (r * 2.2, y1)], c, 18)
def church(b, name, L, H):
    front = name == 'front'; doors = ways(front, L); fire = L - 2.6 if name == 'east' else None; keep = doors + ([(fire - .6, fire + .6)] if fire else []); cols = spread(L, 6, [(a - .5, d + .5) for a, d in doors]); S = '#efe4cd'; holes = [Hole(a, d, -1, 2.75, kind='door') for a, d in doors]; wins = []
    for i, (a, d) in enumerate(zip(cols, cols[1:])):
        if d - a < 3.4: continue
        m = (a + d) / 2; wins.append(Hole(m - 1.15, m + 1.15, 4.7, 11.6, 'pointed', .3))
    rose = None
    if name == 'back': wins = [wins[0], wins[-1]]; rose = (L / 2, 8.6, 2.55)
    aged = lambda p: np.ones((len(p), 3)) * (1 - .2 * np.clip(1 - p[:, 1] / .8, 0, 1) - .12 * (.5 + .5 * np.sin(p[:, 0] * .9 + p[:, 1] * .5) * np.sin(p[:, 0] * .37 - p[:, 1] * .8)))[:, None]
    box = [Hole(rose[0] - rose[2], rose[0] + rose[2], rose[1] - rose[2], rose[1] + rose[2], kind='door')] if rose else []; pierced(b, 'sand', L, 0, H + .1, holes + wins + box, aged, .5, reveal='sand')
    if rose: # a wheel of stone round a wheel of glass
        cx, cy, R = rose; t = np.linspace(0, 2 * math.pi, 49); size = MATS['sand']['size']
        for a, d in zip(t, t[1:]): # fill the corners of the square, and line the hole
            f = lambda q: R / max(abs(math.cos(q)), abs(math.sin(q))); P = np.array([(cx + R * math.cos(a), cy + R * math.sin(a), Z0), (cx + f(a) * math.cos(a), cy + f(a) * math.sin(a), Z0), (cx + f(d) * math.cos(d), cy + f(d) * math.sin(d), Z0), (cx + R * math.cos(d), cy + R * math.sin(d), Z0)]); b.add('sand', P, [(0, 0, 1)] * 4, [(0, 1, 2), (0, 2, 3)], np.stack([P[:, 0], -P[:, 1]], 1) / size)
            m = (a + d) / 2; P = np.array([(cx + R * math.cos(q), cy + R * math.sin(q), z) for q, z in ((a, Z0), (d, Z0), (d, -.36), (a, -.36))]); b.add('sand', P, [(-math.cos(m), -math.sin(m), 0)] * 4, [(0, 1, 2), (0, 2, 3)], P[:, 1:] / size)
        for q, w, o in ((R + .12, .26, .06), (R - .1, .16, .0), (.62, .1, -.06), (R * .62, .08, -.08)): b.tube('ashlar', [(cx + q * math.cos(a), cy + q * math.sin(a), -.1 + o) for a in t[:-1]], w / 2, S, n=10, smooth=1, closed=True)
        for k in range(12): a = k * math.pi / 6; b.rod('ashlar', (cx + .62 * math.cos(a), cy + .62 * math.sin(a), -.17), (cx + (R - .1) * math.cos(a), cy + (R - .1) * math.sin(a), -.17), .05, S, 10); b.rod('ashlar', (cx + R * .8 * math.cos(a + .262), cy + R * .8 * math.sin(a + .262), -.2), (cx + R * .8 * math.cos(a + .262), cy + R * .8 * math.sin(a + .262), -.19), .03, S, 8)
        n = 48; P = np.array([(cx, cy, -.22)] + [(cx + R * math.cos(a), cy + R * math.sin(a), -.22) for a in t[:-1]]); u0, v0, u1, v1 = PRINTS.add('rose', 700, 700, roseart); uv = np.stack([u0 + (u1 - u0) * ((P[:, 0] - cx) / R / 2 + .5), v0 + (v1 - v0) * (.5 - (P[:, 1] - cy) / R / 2)], 1); b.add('stain', P, [(0, 0, 1)] * (n + 1), [(0, 1 + k, 1 + (k + 1) % n) for k in range(n)], uv); quad(b, 'glass', (cx - R * .7, cy - R * .7, -.25), (R * 1.4, 0, 0), (0, R * 1.4, 0), cell=9)
    for i, w in enumerate(wins):
        pane(b, w, -.25); u0, v0, u1, v1 = PRINTS.add(f'stain{i % 3}', 230, 690, stained(i % 3)); m = (w.u0 + w.u1) / 2; W = w.u1 - w.u0; T = w.y1 - w.y0; X = w.x; Y = w.spring + w.k
        P = np.array([p for x, y in zip(X, Y) for p in ((x, w.y0, -.2), (x, y, -.2))]); n = len(X); b.add('stain', P, [(0, 0, 1)] * len(P), [t for k in range(n - 1) for t in ((2 * k, 2 * k + 2, 2 * k + 3), (2 * k, 2 * k + 3, 2 * k + 1))], np.stack([u0 + (u1 - u0) * (P[:, 0] - w.u0) / W, v1 - (v1 - v0) * (P[:, 1] - w.y0) / T], 1))
        # tracery: one mullion, a pointed light either side of it and a ring above
        y = w.spring - .55; b.box('ashlar', m - .05, w.y0, -.2, m + .05, w.spring + .35, -.08, S, r=.012, cell=.5)
        for s in (-1, 1): x, k = curve('pointed', W / 2, 14); [b.bar('ashlar', (m + s * W / 4 + a, y + p, -.14), (m + s * W / 4 + d, y + q, -.14), .1, .075, S, r=.006, cell=1) for (a, p), (d, q) in zip(zip(x, k), list(zip(x, k))[1:])]
        b.tube('ashlar', [(m + .33 * math.cos(a), w.spring + .98 + .33 * math.sin(a), -.14) for a in np.linspace(0, 6.283, 25)[:-1]], .042, S, n=8, smooth=1, closed=True)
        for y in np.arange(w.y0 + 1, w.spring - .5, .95): b.rod('paint', (w.u0, y, -.17), (w.u1, y, -.17), .009, B, 6)
        arch(b, 'sand', w, .3, .03, '#fff6e4', 17); [b.lathe_at if 0 else shaft(b, u, w.y0 - .1, w.spring + .05, .06, S) for u in (w.u0 - .13, w.u1 + .13)]; b.box('ashlar', w.u0 - .3, w.y0 - .2, -.3, w.u1 + .3, w.y0 - .04, .06, S, r=.02, cell=.5)
    clear = [(0, doors[0][0] - .1), (doors[0][1] + .1, L)] if doors else [(0, L)]
    for a, d in clear: # a moulded band under the windows, and oak panelling below it
        for y, z, h in ((3.86, .05, .1), (3.8, .02, .06), (3.96, .01, .05)): b.box('ashlar', a, y, Z0 - .01, d, y + h, z, S, r=.02, cell=.6)
        if fire and a < fire < d: parts = [(a, fire - .62), (fire + .62, d)]
        else: parts = [(a, d)]
        for p, q in parts:
            n = max(1, round((q - p) / .72)); w = (q - p) / n; O = '#8a6238'; b.box('oak', p, 0, Z0, q, .2, .0, O, r=.004, cell=.8, along='x'); b.box('oak', p, 1.32, Z0, q, 1.4, .02, O, r=.008, cell=.8, along='x'); b.box('oak', p, .2, Z0, q, 1.32, -.045, '#7a5530', r=0, cell=.8, along='y'); b.box('oak', p, 1.18, Z0, q, 1.32, -.02, O, r=.003, cell=.8, along='x')
            for k in range(n + 1): u = p + k * w; b.box('oak', max(p, u - .05), .2, Z0, min(q, u + .05), 1.2, -.02, O, r=.003, cell=.8, along='y')
    for u in [u for u in cols if not rose or abs(u - rose[0]) > rose[2]]: # three shafts together, up to a curved oak brace
        for s, r in ((-1, .07), (1, .07), (0, .11)): shaft(b, u + s * .16, 1.4 if s else 0, H - 3.1, r, S)
        b.box('ashlar', u - .32, H - 3.1, Z0, u + .32, H - 2.92, .24, S, r=.03, cell=.5)
        if 3.6 < u < L - 3.6:
            W = '#6d4b2c'; y = H - .02; b.bar('oak', (u, y, 0), (u, y + SLOPE * BARE, BARE), .22, .32, W, r=.012); b.box('oak', u - .11, H - 2.92, -.02, u + .11, y, .2, W, r=.012, along='y'); b.box('oak', u - .1, H - 1.5, .1, u + .1, H - 1.24, 2.1, W, r=.012, along='z'); b.box('oak', u - .09, H - 1.9, 1.86, u + .09, y + .15, 2.08, W, r=.012, along='y')
            with b.at(u, H - 1.9, 1.97): b.lathe('oak', [(.001, -.3), (.05, -.27), (.09, -.18), (.06, -.1), (.1, -.05), (.1, 0)], W, 16)
            for (z0, y0), (z1, y1) in (((.15, H - 2.85), (1.75, H - 1.5)), ((2.1, H - 1.3), (3.2, H + .18))): t = np.linspace(0, 1, 9); P = [(z0 + (z1 - z0) * (1 - math.cos(q * math.pi / 2)), y0 + (y1 - y0) * math.sin(q * math.pi / 2)) for q in t]; [b.bar('oak', (u, p[1], p[0]), (u, q[1], q[0]), .14, .16, W, r=.004) for p, q in zip(P, P[1:])]
    ends(b, L, H, '#e6dcc6', '#cfc4ae', 'sand')
    def wheel(u, w):
        y, z = H - 3.4, 2.6; b.tube('paint', [(u + .62 * math.cos(a), y, z + .62 * math.sin(a)) for a in np.linspace(0, 6.283, 33)[:-1]], .022, B, n=8, smooth=1, closed=True)
        for k in range(8): a = k * math.pi / 4; p = (u + .62 * math.cos(a), y, z + .62 * math.sin(a)); b.rod('paint', p, (p[0], y + .05, p[2]), .05, B, 14); b.rod('gloss', (p[0], y + .05, p[2]), (p[0], y + .16, p[2]), .018, '#f1ead8', 10); b.rod('lamp', (p[0], y + .16, p[2]), (p[0], y + .24, p[2]), .02, '#ffffff', 10, r1=.004); b.rod('paint', p, (u, y + 1., z), .006, B, 6) if k % 2 == 0 else b.rod('paint', p, (u, y, z), .009, B, 6)
        b.rod('paint', (u, y + 1, z), (u, H + .3, z), .008, B, 6)
    lamps(b, cols, L, H, wheel)
    if fire: firedoor(b, fire)
    if front:
        a, d = doors[0]; entrance(b, a, d, H); h = Hole(a, d, 2.4, 2.75 + (d - a) * .866, 'pointed'); arch(b, 'sand', h, .3, .05, '#fff6e4', 17); [shaft(b, u, 0, 2.76, .08, S) for u in (a - .2, d + .2)]; exits(b, (a + d) / 2, 2.95); poster(b, 'jam', 9, 1.6); poster(b, 'rules', 15, 1.6, .8, 1.)
    if name == 'west': poster(b, 'topo', 6 + 2.6, 1.6); poster(b, 'setter', 6 + 3.5, 1.6); extinguisher(b, 11)
    if name == 'east': extinguisher(b, fire - 1.8); poster(b, 'kids', 9.2, 1.6)
def roseart(d, w, h, im):
    y, x = np.mgrid[0:h, 0:w]; X, Y = (x - w / 2) / (w / 2), (h / 2 - y) / (h / 2); r = np.hypot(X, Y); a = (np.arctan2(Y, X) + math.pi) / (2 * math.pi); ring = np.digitize(r, [.12, .26, .44, .64, .82]); n = np.array([1, 12, 12, 24, 24, 48])[ring]; s = np.floor(a * n + .5 * (ring % 2)).astype(int); pal = np.array([(246, 214, 110), (206, 66, 50), (54, 100, 176), (238, 150, 62), (48, 130, 112), (124, 66, 146), (244, 240, 224), (40, 70, 138)], float)
    c = pal[np.where(ring == 0, 0, np.where(ring == 1, 1 + (s % 2) * 2, np.where(ring == 2, 2 + (s % 2) * 5, np.where(ring == 3, np.array([4, 0, 1])[s % 3], np.where(ring == 4, np.array([2, 5])[s % 2], np.array([1, 3, 7, 6])[s % 4])))))]; f = np.random.default_rng(6).uniform(.8, 1.15, (6, 60))[ring, s % 60]; c = c * f[..., None]
    e = np.minimum(np.abs(((a * n + .5 * (ring % 2)) % 1) - 0), np.abs(((a * n + .5 * (ring % 2)) % 1) - 1)) / np.maximum(n, 1) * 6.283 * r; g = np.min([np.abs(r - q) for q in (.12, .26, .44, .64, .82)], 0); k = np.clip(np.minimum(np.where(ring == 0, 1, e), g) / .012, 0, 1)[..., None]; c = c * k + 24 * (1 - k); im.paste(Image.fromarray(np.clip(c, 0, 255).astype('u1')).convert('RGBA'))
def modern(b, name, L, H):
    """concrete to head height and more, white panels above, a long window under the roof, and one side all glass"""
    front = name == 'front'; doors = ways(front, L); gym = ME['name']; glass = name == 'front'; fire = {'back': 7.5, 'east': 6., 'west': L - 6.}.get(name); cols = spread(L, 6, doors + ([(fire - .7, fire + .7)] if fire else [])); hue = dict(mega=('#e8542f', '#f2a23a', '#24364a'), comp=('#1f63c9', '#26c0c7', '#16233c'))[gym]; W = '#eef0f1'; top = H - .55; holes = [Hole(a, d, -1, 2.75, kind='door') for a, d in doors]
    if glass:
        w = Hole(.45, L - .45, 0, top); low = doors[0]; b.box('concrete', 0, 0, -.36, .45, H + .2, Z0, r=.004, cell=1); b.box('concrete', L - .45, 0, -.36, L, H + .2, Z0, r=.004, cell=1); b.box('paint', 0, top, -.36, L, H + .2, Z0, W, r=.004, cell=1.5); us = [.45]
        n = round((L - .9) / 1.5); us = sorted({.45, L - .45, *low} | {.45 + (L - .9) * k / n for k in range(1, n) if not low[0] - .5 < .45 + (L - .9) * k / n < low[1] + .5}); ys = [0, 2.75, 5.5] + [y for y in np.arange(8.25, top - 1.2, 2.75)] + [top]
        for u in us: b.box('paint', u - .035, 0 if u not in low else 0, -.3, u + .035, top, -.08, '#dfe3e6', r=.004, cell=2)
        for y in ys[1:]: b.box('paint', .45, y - .035, -.27, L - .45, y + .035, -.1, '#dfe3e6', r=.004, cell=2)
        for a, d in zip(us, us[1:]):
            for y0, y1 in zip(ys, ys[1:]):
                if y0 == 0 and (a, d) == tuple(low): continue
                quad(b, 'glass', (a + .03, y0 + .03, -.2), (d - a - .06, 0, 0), (0, y1 - y0 - .06, 0), cell=9)
            if (a, d) != tuple(low): [b.box('paint', a + .2 + k * (d - a - .4) / 7, 1.45, -.196, a + .2 + k * (d - a - .4) / 7 + .06, 1.51, -.194, '#ffffff', r=0) for k in range(8)]; b.box('paint', a, 0, -.3, d, .1, -.08, B, r=.004, cell=2)
    else:
        band = Hole(.8, L - .8, H - 2.7, H - .8); holes += [band]
        pierced(b, 'concrete', L, 0, 4.2, [h for h in holes if h.y0 < 1], lambda p: np.ones((len(p), 3)) * (1 - .12 * np.clip(1 - p[:, 1] / .4, 0, 1))[:, None], .6); quad(b, 'paint', (0, 4.2, Z0 - .05), (L, 0, 0), (0, .06, 0), B, 2)
        for u in np.arange(2.71, L - .5, 2.71): b.box('paint', u - .008, .02, Z0 - .004, u + .008, 4.19, Z0 + .001, '#5b5f61', r=0, cell=2)
        # panels a metre and a half wide, with a mountain across the lot of them on the long side
        n = round(L / 1.5); w = L / n; rows = [q for q in np.linspace(4.26, H - 2.7, max(2, round((H - 6.96) / 2.4)) + 1)]; ridge = lambda u: 4.3 + (H - 8.4) * max(0, 1 - abs(((u / L * 2.3 + .15) % 1) * 2 - 1) * 1.3, .55 * (1 - abs(((u / L * 3.7 + .62) % 1) * 2 - 1)))
        for k in range(n):
            for y0, y1 in zip(rows, rows[1:]):
                u0, u1 = k * w + .012, (k + 1) * w - .012; q0, q1 = y0 + .012, y1 - .012; m = MATS['perf']['size']
                def piece(P, c): P = np.array([(*p, Z0) for p in P]); b.add('perf', P, [(0, 0, 1)] * len(P), [(0, i, i + 1) for i in range(1, len(P) - 1)], P[:, :2] / m, c)
                if name != 'back': piece([(u0, q0), (u1, q0), (u1, q1), (u0, q1)], W if (k * 7 + int(y0)) % 11 else hue[1])
                else:
                    a, d = ridge(u0), ridge(u1); lo = [(u0, q0), (u1, q0), (u1, np.clip(d, q0, q1)), (u0, np.clip(a, q0, q1))]; hi = [(u0, np.clip(a, q0, q1)), (u1, np.clip(d, q0, q1)), (u1, q1), (u0, q1)]; piece(lo, hue[0]) if max(a, d) > q0 + .01 else None; piece(hi, W) if min(a, d) < q1 - .01 else None
        quad(b, 'paint', (0, 4.2, Z0 - .06), (L, 0, 0), (0, H - 6.9, 0), '#43484c', 3); sheeted(b, 'paint', L, H - 2.7, H + .1, Z0, [band.rect], W, 1.5); b.box('paint', .8, H - 2.74, -.32, L - .8, H - 2.68, -.02, '#dfe3e6', r=.004, cell=2)
        n = round((L - 1.6) / 2); [b.box('paint', u - .03, H - 2.7, -.28, u + .03, H - .8, -.12, '#dfe3e6', r=.004, cell=2) for u in np.linspace(.83, L - .83, n + 1)]; [quad(b, 'glass', (a + .03, H - 2.67, -.2), (d - a - .06, 0, 0), (0, 1.84, 0), cell=9) for a, d in zip(np.linspace(.83, L - .83, n + 1), np.linspace(.83, L - .83, n + 1)[1:])]
        b.box('lamp', .3, 4.215, Z0 - .02, L - .3, 4.24, Z0 + .012, '#ffffff', r=0, cell=3)
    ends(b, L, H, '#b9bdbf', '#dfe3e6', 'concrete')
    for u in cols: # round white columns, with a triangular truss of tubes on each
        if glass and doors[0][0] - .3 < u < doors[0][1] + .3: continue
        with b.at(u, 0, .02): b.lathe('paint', [(.24, 0), (.24, .02), (.16, .02), (.16, .9), *((.16, q) for q in np.linspace(2, H - 1.2, 6)), (.16, H - .9)], W, 28); b.lathe('paint', [(.163, 1.35), (.163, 1.75)], hue[0], 28)
        bolts(b, [(u + .2 * math.cos(a), .02, .02 + .2 * math.sin(a)) for a in np.arange(0, 6.28, 1.05)], (0, 1, 0), r=.012)
        if 3.6 < u < L - 3.6:
            y = H - .1; A = [np.array((u + s * .32, y + SLOPE * z, z)) for s in (-1, 1) for z in (0, BARE)]; lo = [np.array((u, y - .8 + SLOPE * z, z)) for z in (0, BARE)]
            for p, q in ((A[0], A[1]), (A[2], A[3]), (lo[0], lo[1])): b.rod('paint', p, q, .055 if p is not lo[0] else .065, W, 16)
            for k in range(5):
                z = BARE * k / 4; l = lo[0] + (lo[1] - lo[0]) * k / 4
                for s in (0, 2): p = A[s] + (A[s + 1] - A[s]) * k / 4; b.rod('paint', p, l, .024, W, 10); k < 4 and b.rod('paint', l, A[s] + (A[s + 1] - A[s]) * (k + 1) / 4, .024, W, 10)
                b.rod('paint', A[0] + (A[1] - A[0]) * k / 4, A[2] + (A[3] - A[2]) * k / 4, .024, W, 10)
            b.rod('paint', (u, H - 1.1, .02), lo[0], .1, W, 16)
    lamps(b, cols, L, H, lambda u, w: strip(b, u, w * 1.3, H - 1.2, 2.4, H, B))
    if fire: firedoor(b, fire); extinguisher(b, fire + 1.2)
    if front: entrance(b, *doors[0], H); exits(b, doors[0][0] + 1, 2.86); b.sign('name', 5.6, 1.1, giant(dict(mega='THE MEGA GYM', comp='NATIONAL CENTRE')[gym], hue[0]), 130, 'sticker', at=(doors[0][0] + 1, 4.12, -.07))
    if name == 'west': b.sign('up', 3.4, 2.6, giant('UP', hue[2]), 90, 'sticker', at=(9.5, 2.2, Z0 + .004)); poster(b, 'rules', 13, 1.3, .8, 1.)
    if name == 'east' and gym == 'comp': b.box('paint', 9.4, 6.1, Z0, 14.6, 9.1, .1, B, r=.02, cell=1); b.sign('table', 5., 2.8, table, 190, 'screen', at=(12, 7.6, .103))
    if name == 'east' and gym == 'mega': b.sign('two', 2.2, 2.6, giant('2', hue[2]), 90, 'sticker', at=(15, 2.2, Z0 + .004)); poster(b, 'setter', 18, 1.3); poster(b, 'topo', 18.9, 1.3)
def timber(b, name, L, H):
    """pale pine and glued beams, big square windows to sit in, and bunting"""
    front = name == 'front'; doors = ways(front, L); fire = L - 5.2 if name == 'east' else None; cols = spread(L, 4, doors + ([(fire - .7, fire + .7)] if fire else [])); G, W = '#ecd2a4', '#f1eee6'; holes = [Hole(a, d, -1, 2.75, kind='door') for a, d in doors]; wins = []
    for k, (a, d) in enumerate(zip(cols, cols[1:])):
        if d - a < 2.8 or name == 'back' and k not in (0, len(cols) - 2): continue
        m = (a + d) / 2; w = min(2.3, d - a - 1.); wins.append(Hole(m - w / 2, m + w / 2, 3.05, 5.15)); H > 8 and wins.append(Hole(m - w / 2, m + w / 2, 6.4, 8.8))
    if name == 'back' and H > 8: wins += [Hole((a + d) / 2 - 1.1, (a + d) / 2 + 1.1, 6.4, 8.8) for a, d in list(zip(cols, cols[1:]))[1:-1] if d - a > 2.8]
    pierced(b, 'pine', L, 1.2, H + .1, holes + wins, '#fdf3e2', .6); pierced(b, 'paint', L, 0, 1.2, holes, '#7fa99b', .5); clear = [(0, doors[0][0] - .06), (doors[0][1] + .06, L)] if doors else [(0, L)]
    for a, d in clear: b.box('maple', a, 1.19, Z0 - .01, d, 1.25, -.02, G, r=.004, cell=.9, along='x'); b.box('maple', a, 0, Z0, d, .12, -.035, G, r=.004, cell=.9, along='x')
    for u in np.arange(2.4, L - .5, 2.4): b.box('paint', u - .005, 1.26, Z0 - .004, u + .005, H, Z0 + .0008, '#a9875a', r=0, cell=3) if not any(w.u0 - .1 < u < w.u1 + .1 for w in wins + holes) else None
    for w in wins: # a deep box of oak round each window
        for q in ((w.u0 - .05, w.y0 - .05, w.u1 + .05, w.y0), (w.u0 - .05, w.y1, w.u1 + .05, w.y1 + .05)): b.box('maple', q[0], q[1], -.34, q[2], q[3], .1, G, r=.004, cell=.8, along='x')
        for q in ((w.u0 - .05, w.u0), (w.u1, w.u1 + .05)): b.box('maple', q[0], w.y0, -.34, q[1], w.y1, .1, G, r=.004, cell=.8, along='y')
        pane(b, w, -.26); m = w.u0 + (w.u1 - w.u0) * .36; b.box('paint', m - .03, w.y0, -.29, m + .03, w.y1, -.22, W, r=.004, cell=2); [b.box('paint', a, w.y0, -.29, a + .045, w.y1, -.22, W, r=.004, cell=2) for a in (w.u0, w.u1 - .045)]; [b.box('paint', w.u0, y, -.29, w.u1, y + .045, -.22, W, r=.004, cell=2) for y in (w.y0, w.y1 - .045)]
    for u in cols:
        for s in (-1, 1): b.box('maple', u + s * .075 - .05, 0, Z0 + .005, u + s * .075 + .05, H + .05, .16, G, r=.006, cell=.9, along='y')
        b.box('paint', u - .135, 0, Z0, u + .135, .14, .175, B, r=.004); bolts(b, [(u + s * .075, .07, .175) for s in (-1, 1)], (0, 0, 1), r=.011)
        if 3. < u < L - 3.:
            y = H + .02; b.bar('maple', (u, y, -.05), (u, y + SLOPE * BARE, BARE), .09, .42, G, r=.006); t = np.linspace(0, 1, 9); P = [(.12 + 1.5 * (1 - math.cos(q * math.pi / 2)), H - 1.6 + 1.5 * math.sin(q * math.pi / 2)) for q in t]; [[b.bar('maple', (u + s * .075, p[1], p[0]), (u + s * .075, q[1], q[0]), .05, .14, G, r=.002) for p, q in zip(P, P[1:])] for s in (-1, 1)]
    ends(b, L, H, '#e6c998', '#d9b981', 'pine')
    def globe(u, w): y, z = H - 1.5, 2.2; b.rod('plastic', (u, y + .2, z), (u, H + .3, z), .005, B, 6); b.lathe_ = None; 
    def globes(u, w):
        for k, (y, z, r) in enumerate(((H - 1.55, 2.1, .23), (H - 1.2, 2.65, .17))):
            q = u + (k - .5) * .7; b.rod('plastic', (q, y + r, z), (q, H + .3, z), .005, B, 6)
            with b.at(q, y, z): b.lathe('lamp', [(max(.001, r * math.sin(a)), -r * math.cos(a)) for a in np.linspace(0, math.pi, 13)], n=24)
    lamps(b, cols, L, H, globes)
    # bunting from post to post
    c = ['#e0584a', '#f0b43c', '#3f8fa0', '#f3ead6', '#6fae7a']
    for a, d in zip(cols, cols[1:]):
        if name == 'front' and doors[0][0] - .5 < (a + d) / 2 < doors[0][1] + .5: continue
        y = 5.75 if H > 8 else 5.6; f = lambda t: (a + (d - a) * t, y - .34 * (1 - (2 * t - 1) ** 2), .19); b.tube('sling', [f(t) for t in np.linspace(0, 1, 13)], .005, '#f3ead6', n=5, smooth=1); n = max(3, int((d - a) / .3))
        for k in range(n): t = (k + .5) / n; p = np.array(f(t)); w = .1; P = np.array([p + (-w, 0, 0), p + (0, -.24, .012), p + (w, 0, 0)]); [b.add('canvas', P if s > 0 else P[::-1], [(0, 0, s)] * 3, [(0, 1, 2)], P[:, :2] / .28, c[k % 5]) for s in (1, -1)]
    if name in ('west', 'back'): # pegs with coloured knobs, for coats
        a = cols[1] + .4; d = cols[2] - .4; b.box('maple', a, 1.55, Z0, d, 1.67, -.03, G, r=.006, along='x'); [(b.rod('maple', (u, 1.61, -.03), (u, 1.63, .05), .014, G, 12), b.rod('gloss', (u, 1.63, .05), (u, 1.634, .075), .026, c[k % 5], 18, bev=.006)) for k, u in enumerate(np.arange(a + .15, d - .05, .27))]
    if name == 'west': b.box('maple', 9.35 + .6, 1.35, Z0, 12.05 + .6, 2.75, -.03, G, r=.006); b.sign('kids', 2.6, 1.3, drawings, 300, at=(10.7 + .6, 2.05, -.0285))
    if fire: firedoor(b, fire); extinguisher(b, fire - 1.3); poster(b, 'kids', 6.4, 1.45)
    if front: entrance(b, *doors[0], H); exits(b, doors[0][0] + 1, 2.86); poster(b, 'jam', 14.4, 1.4); poster(b, 'topo', 15.3, 1.4); extinguisher(b, doors[0][1] + 1.)
    if name == 'back': poster(b, 'rules', 14.2, 1.45, .8, 1.); extinguisher(b, 17.4)
def works(b, name, L, H):
    """the free-build sheds: the Local Wall's steel, longer, taller and in other colours"""
    front = name == 'front'; doors = ways(front, L); big = (L - 9.6, L - 5.4) if front else None; fire = {'back': 8.3, 'east': 9.}.get(name); no = doors + ([big] if big else []); cols = spread(L, 5.6, no); hole = [(a, d, -1, 2.75) for a, d in doors] + ([(*big, -1, 4.2)] if big else []); bays = [(a + .5, d - .5) for a, d in zip(cols, cols[1:]) if d - a > 3.4] if name != 'back' else []; free = next(((a, d) for a, d in zip(cols, cols[1:]) if d - a > 3 and not any(p < d and a < q for p, q in no)), (cols[0], cols[1]))
    def things(b, H):
        if front: entrance(b, *doors[0], H); bigdoor(b, *big, 4.2); exits(b, doors[0][0] + 1, 2.9); poster(b, 'jam', 8.4, 1.3); poster(b, 'kids', 9.3, 1.3); extinguisher(b, doors[0][0] - 1.4)
        if fire: firedoor(b, fire); extinguisher(b, fire + 1.5)
        if name != 'front': tray(b, .4, (L if name != 'back' else L - .4) - .4, 4.6, [(4.4, 1.3), (14.2, 1.3)]); poster(b, 'setter', 15.4, 1.3); poster(b, 'topo', 16.3, 1.3)
    shed.side(b, name, L, H, cols, bays, hole, name == 'back', dict(brace=(free[0], free[1]), things=things))

STYLE = dict(brick=(brick, ('oak', '#a57a4e'), '#565e64'), church=(church, ('oak', '#6d4b2c'), '#4d555c'), modern=(modern, ('paint', '#eceff0'), '#c9ced2'), timber=(timber, ('pine', '#fdf3e2'), '#8b9298'), shed=(works, None, None))
NEXT = dict(back=('east', 'west'), west=('back', 'front'), front=('west', 'east'), east=('front', 'back')); MASK = dict(back=0x1ff, west=0xf01f, front=0xff01, east=0x1ff0)
def stand(n):
    x0, z0, x1, z1 = ME['at']; return dict(back=((x1, 0, -z0), math.pi, x1 - x0), west=((x0, 0, -z0), math.pi / 2, z1 - z0), front=((x0, 0, -z1), 0, x1 - x0), east=((x1, 0, -z1), -math.pi / 2, z1 - z0))[n]
def make(job):
    name, H, part = job; at, yaw, L = stand(name); b = Build(); b.r = np.random.default_rng(5); f, under, over = STYLE[ME['style']]
    lay = (lambda *a: (shed.roof(b, *a), None)) if under is None else (lambda *a: boards(b, *a, under=under, over=over))
    with b.at(*at, yaw=yaw):
        if part == 0:
            f(b, name, float(L), H)
            if under: lay(L, H, lambda u: (-.5, min(SHEET, u, L - u)), (0, L))
        else:
            left = part == 1; lay(L, H, (lambda u: (min(SHEET, u), SHEET)) if left else (lambda u: (min(SHEET, L - u), SHEET)), (0, SHEET) if left else (L - SHEET, L))
            if under is None: shed.purlins(b, L, H, (lambda d: (0, d)) if left else (lambda d: (L - d, L)))
    return finish(b, floor=False, reach=.5)
if __name__ == '__main__':
    gym, *only = sys.argv[1:]; ME = dict(GYMS[gym], name=gym); PICNAME = 'h_print_' + gym
    if ME['style'] == 'shed': shed.STEEL, shed.BAND, shed.LINER = ('#33424f', '#c4562f', '#ebe8e0') if gym == 'sandbox' else ('#3d4a43', '#d59a2c', '#eae7de'); shed.PAINT = ['#f4d58a', '#eca04e', '#d2653c', '#7d4a6a', '#3c3f63'] if gym == 'sandbox' else ['#e6e2c4', '#a9c48a', '#6c9a72', '#3f7468', '#2b4a52']
    if ME['style'] == 'timber': shed.STEEL = '#8b9298'
    bpy.ops.wm.read_factory_settings(use_empty=True); t0 = time.time(); pictures(False); shed.paint_shed() if 0 else surface('block', .9, .62, tex='h_block', nrm='h_block_n', bump=.9); paint_halls(bool(SCAN))
    names = only or list(NEXT); jobs = [(n, H, k) for n in names for H in ME['H'] for k in (0, 1, 2)]
    [PRINTS.add('p_' + k, 294 if k != 'rules' else 336, 420, art(k)) for k in ('jam', 'setter', 'kids', 'topo', 'rules')]; PRINTS.add('exit', 210, 96, art('exit'))
    # every picture has to be on the sheet before the walls are shared out
    for f, a in dict(brick=[('ghost', None)], church=[(f'stain{k}', (230, 690, stained(k))) for k in range(3)] + [('rose', (700, 700, roseart))]).get(ME['style'], []):
        if a: PRINTS.add(f, *a)
    if ME['style'] == 'brick': c = spread(24., 4.8, [(17, 18.2)]); W = c[3] - c[1] - .8; PRINTS.add('ghost', W * DOTS, W * .24 * DOTS, ghost)
    if ME['style'] == 'timber': PRINTS.add('kids', 780, 390, drawings)
    if ME['style'] == 'modern':
        hue = dict(mega=('#e8542f', '#24364a'), comp=('#1f63c9', '#16233c'))[gym]; PRINTS.add('name', 5.6 * 130, 1.1 * 130, giant(dict(mega='THE MEGA GYM', comp='NATIONAL CENTRE')[gym], hue[0])); PRINTS.add('up', 3.4 * 90, 2.6 * 90, giant('UP', hue[1])); PRINTS.add('table', 950, 532, table) if gym == 'comp' else PRINTS.add('two', 2.2 * 90, 2.6 * 90, giant('2', hue[1]))
    with mp.get_context('fork').Pool(3) as p: done = p.map(make, jobs, chunksize=1)
    fixed = []
    for (n, H, k), q in zip(jobs, done):
        mask = MASK[n] & (~MASK[NEXT[n][k - 1]] if k else 0xffff)
        for m, a in sorted(q.items()): t = 'glass' if m == 'glass' else 'h_' + m; PACK.materials.setdefault(t, MATS[m]['d']); fixed.append(dict(mesh=PACK.mesh('shell', t, a), mask=int(mask & 0xffff), **(dict(tall=ME['H'].index(H)) if len(ME['H']) > 1 else {})))
        print(n, H, k, sum(len(a['i']) for a in q.values()))
    a = np.asarray(PRINTS.im).copy(); a = a[:PRINTS.y + PRINTS.h + 4 + 0] if 0 else a; a[a[..., 3] == 0] = (255, 255, 255, 0); Image.fromarray(a).save(f'{PICS}/{PICNAME}.webp', quality=88, method=6); PACK.save('shell_' + gym, fixed=fixed); print(gym, round(time.time() - t0, 1), 's')
