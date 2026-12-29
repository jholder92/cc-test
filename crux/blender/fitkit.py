"""Tools for building the iPhone game's furniture (fitout.py): everything in metres, x to the right, y up and z towards the
customer, from the back left corner of the object's square of floor as the customer sees it. Each thing is built twice: once to look at closely and once, plainer, for across the room."""
import math, os, sys
from contextlib import contextmanager
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from gympack import *
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'tex'); PICS = os.path.join(IOS, 'Data', 'pics'); RAW = os.environ.get('GYM_SCANS', ''); TX = os.environ.get('GYM_CLOTHS', '')
def light(h):
    if not isinstance(h, str): return np.array(h, float)
    v = int(h[1:], 16); return (np.array([v >> 16, v >> 8 & 255, v & 255]) / 255) ** 2.2
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)

# ---------------------------------------------------------------- pictures
def save(name, im, size=1024, q=84): im = im.convert('RGB'); im = im.resize((size, size * im.size[1] // im.size[0]), Image.LANCZOS) if im.size[0] != size else im; im.save(f'{PICS}/{name}.webp', quality=q, method=6)
def bumps(h, k):
    """a height picture, 0 to 1, as slopes; k is how steep"""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; n = np.stack([-dx, dy, np.ones_like(h)], -1); return Image.fromarray(((unit(n) * .5 + .5) * 255).astype('u1'))
def fuzz(n, seed, *layers):
    """noise that repeats: (blur across, blur down, how much)"""
    r = np.random.default_rng(seed); out = np.zeros((n, n)); fx = np.fft.fftfreq(n)[None]; fy = np.fft.fftfreq(n)[:, None]
    for sx, sy, k in layers: a = np.fft.ifft2(np.fft.fft2(r.normal(0, 1, (n, n))) * np.exp(-2 * np.pi ** 2 * ((fx * sx) ** 2 + (fy * sy) ** 2))).real; out += a / a.std() * k
    return out
def grey(im, mean=.86, keep=1.):
    """a cloth's weave without its colour, to be dyed"""
    a = np.asarray(im.convert('L'), float) / 255; a = (a - a.mean()) * keep + mean; return Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).convert('RGB')
MATS = {}
def surface(name, size=1., rough=1., metal=0., color=(1, 1, 1), bump=1., **q): MATS[name] = dict(size=size, d=dict(rough=rough, metal=metal, alpha=q.pop('alpha', 1), color=list(color), bump=bump, **q))
def pictures(again=True):
    global save, fuzz, grey, bumps; keep = save, fuzz, grey, bumps
    # a quick look uses the ones already there
    if not again: save = lambda *a, **k: None; fuzz = lambda n, *a: np.zeros((n, n)); grey = lambda im, *a, **k: im; bumps = lambda *a: None
    paint(again); save, fuzz, grey, bumps = keep
def paint(again):
    os.makedirs(PICS, exist_ok=True); T = lambda n, k: Image.open(f'{TX}/{n}_{k}.jpg') if again else Image.new('RGB', (8, 8))
    for out, src, turn, size in (('maple', 'white_maple_veneer', 0, 1.3), ('oak', 'oak_veneer_01', 1, .9), ('walnut', 'walnut_veneer', 1, .9)):
        for k, e in (('d', ''), ('n', '_n'), ('r', '_r')):
            im = T(src, k).convert('RGB'); 
            if turn:
                im = im.transpose(Image.ROTATE_90)
                if k == 'n': a = np.asarray(im).copy(); a[..., 0], a[..., 1] = 255 - np.asarray(im)[..., 1], np.asarray(im)[..., 0]; im = Image.fromarray(a)
            save(f'f_{out}{e}', im, 1024 if k == 'd' else 512)
        surface(out, size, .82 if out != 'oak' else .9, tex=f'f_{out}', nrm=f'f_{out}_n', rgh=f'f_{out}_r', color=dict(maple=(.93, .87, .76), oak=(1.02, .96, .86), walnut=(.62, .5, .42))[out], bump=.8)
    for out, src, size, b, keep in (('jersey', 'cotton_jersey', .22, 1, 2), ('canvas', 'rough_linen', .28, 1.3, 2.2), ('fleece', 'polar_fleece', .4, 1.3, 1.6), ('towel', 'terry_cloth', .3, 1.4, 2), ('wool', 'poly_wool_herringbone', .4, 1.2, 1.3), ('hide', 'brown_leather', .5, 1.1, 2.2), ('suede', 'scuba_suede', .3, 1, 2)):
        save(f'f_{out}', grey(T(src, 'd'), keep=keep), 512); save(f'f_{out}_n', T(src, 'n'), 512); surface(out, size, .62 if out == 'hide' else .93, tex=f'f_{out}', nrm=f'f_{out}_n', bump=b)
    h = fuzz(512, 1, (1.6, 1.6, 1), (4, 4, .6)); save('f_peel_n', bumps(h, .055), 512); save('f_white', Image.new('RGB', (8, 8), 'white'), 8)
    h = fuzz(512, 2, (60, .7, 1), (9, .6, .5)); save('f_brush_n', bumps(h, .05), 512); save('f_brush_r', Image.fromarray(np.clip(150 + h * 22, 60, 235).astype('u1')), 512)
    h = fuzz(512, 3, (1, 1, 1), (2.4, 2.4, .6)); save('f_grit_n', bumps(h, .16), 512); a = 214 + h * 8; save('f_grit', Image.fromarray(np.clip(a, 0, 255).astype('u1')), 512)
    surface('paint', .12, .42, tex='f_white', nrm='f_peel_n', bump=.6); surface('plastic', .12, .4, tex='f_white', nrm='f_peel_n', bump=.35); surface('gloss', 1, .1, tex='f_white'); surface('rubber', .09, .88, tex='f_grit', nrm='f_grit_n')
    surface('metal', .4, .62, 1, tex='f_white', nrm='f_brush_n', rgh='f_brush_r', bump=.5); surface('chrome', 1, .1, 1, tex='f_white'); surface('anod', .1, .3, .92, tex='f_white', nrm='f_peel_n', bump=.12); surface('glass', 1, .04, alpha=.2, color=(.8, .9, .9)); surface('rug', 1, .95, tex='f_print'); surface('glow', 1, 1, tex='f_white', unlit=True, glow=[1., .86, .62])
    # plywood seen edge on: thin layers, light and dark by turns
    r = np.random.default_rng(5); n = 256; a = np.zeros((n, 512, 3)); f = fuzz(512, 6, (40, 1.2, 1))[:n]
    for k in range(9): b = slice(k * n // 9, (k + 1) * n // 9); a[b] = (np.array([226, 196, 150]) if k % 2 == 0 else np.array([176, 134, 88])) * r.uniform(.94, 1.05); a[b.stop - 2:b.stop] *= .78
    save('f_ply', Image.fromarray(np.clip(a * (1 + f[..., None] * .06), 0, 255).astype('u1')), 512); surface('ply', .4, .72, tex='f_ply')
    # a worktop of pale stone with flecks in it
    r = np.random.default_rng(8); im = Image.new('RGB', (1024, 1024), (228, 224, 215)); d = ImageDraw.Draw(im)
    for _ in range(2600 if again else 0):
        x, y, s = r.uniform(0, 1024), r.uniform(0, 1024), r.lognormal(1.2, .55); c = [(203, 196, 182), (178, 120, 86), (92, 116, 108), (70, 72, 74), (214, 178, 122), (242, 240, 234)][r.choice(6, p=[.34, .12, .12, .1, .12, .2])]; m = r.integers(4, 7); an = np.sort(r.uniform(0, 6.283, m)); p = [(x + math.cos(q) * s * r.uniform(.7, 1.4), y + math.sin(q) * s * r.uniform(.7, 1.4)) for q in an]
        for ox in (-1024, 0, 1024):
            for oy in (-1024, 0, 1024):
                if -20 < x + ox < 1044 and -20 < y + oy < 1044: d.polygon([(u + ox, v + oy) for u, v in p], fill=c)
    save('f_stone', im.filter(ImageFilter.GaussianBlur(.6))); surface('stone', .8, .28, tex='f_stone')
    # cork, cardboard
    h = fuzz(512, 9, (2, 2, 1), (5, 5, 1)); a = np.array([190, 146, 98]) + h[..., None] * np.array([20, 20, 18]); a[h < -2.2] *= .55; save('f_cork', Image.fromarray(np.clip(a, 0, 255).astype('u1')), 512); surface('cork', .25, .92, tex='f_cork', nrm='f_grit_n')
    h = fuzz(512, 10, (14, .8, 1), (50, 50, .5)); a = np.array([188, 150, 108]) + h[..., None] * 6; save('f_card', Image.fromarray(np.clip(a, 0, 255).astype('u1')), 512); surface('card', .5, .85, tex='f_card')
    # small glazed tiles, each a little different, with grout between
    N, c = 8, 128; a = np.zeros((1024, 1024, 3)); hh = np.zeros((1024, 1024)); y, x = np.mgrid[0:c, 0:c] + .5; e = np.minimum(np.minimum(x, c - x), np.minimum(y, c - y)); r = np.random.default_rng(12)
    for j in range(N):
        for i in range(N): t = np.clip((e - 3) / 5, 0, 1); a[j * c:(j + 1) * c, i * c:(i + 1) * c] = t[..., None] * r.uniform(.72, 1.) * 246 + (1 - t[..., None]) * 176; hh[j * c:(j + 1) * c, i * c:(i + 1) * c] = np.sqrt(np.clip(e - 3, 0, 14) / 14) * 5 + r.normal() * .05 * x / 9 + r.normal() * .05 * y / 9
    a *= 1 + fuzz(1024, 13, (12, 12, .02))[..., None]; save('f_tile', Image.fromarray(np.clip(a, 0, 255).astype('u1')), 1024); save('f_tile_n', bumps(hh + fuzz(1024, 14, (16, 16, .12)), .5), 1024); surface('tile', .8, .2, tex='f_tile', nrm='f_tile_n')
    # a rope's woven sheath: once round is one width of the picture. Two flecks of another colour run round it
    N = 128; y, x = np.mgrid[0:N, 0:N] / N; k = 8; u, v = (x * k + y * k) % 1, (x * k - y * k) % 1; over = ((np.floor(x * k + y * k) + np.floor(x * k - y * k)) % 2 == 0); t = np.where(over, u, v); w = np.where(over, v, u); h = np.sin(np.pi * t) ** .6 * (.75 + .25 * np.sin(np.pi * w)); line = np.floor((x * k + y * k)) % 8
    if again: save('f_cord_n', bumps(h, .9), 128)
    for q, a0, b0 in (('red', (206, 74, 42), (244, 226, 196)), ('blue', (52, 126, 170), (245, 205, 96))): save('f_cord' + q, Image.fromarray(np.clip(np.where(((line == 0) | (line == 4))[..., None] & over[..., None], np.array(b0), np.array(a0)) * (.42 + .62 * h[..., None]), 0, 255).astype('u1')), 128, 92); surface('cord' + q, .0346, .82, tex='f_cord' + q, nrm='f_cord_n', bump=.8)
    h2 = .5 + .5 * np.sin(y * 2 * np.pi * 8 + np.where(np.floor(x * 16) % 2 == 0, 0, np.pi)); save('f_tape', Image.fromarray(np.clip(np.where((abs(x - .25) < .035)[..., None] | (abs(x - .75) < .035)[..., None], np.array((214, 160, 60)), np.array((74, 80, 88))) * (.55 + .5 * h2[..., None]), 0, 255).astype('u1')), 128, 92); surface('cordtape', .05, .8, tex='f_tape')
    r_ = .5 + .5 * np.sin(y * 2 * np.pi * 10); c_ = .8 + .2 * np.cos(x * 2 * np.pi * 16 + np.floor(y * 10) * np.pi); a = .5 + .5 * r_ ** .7 * c_; save('f_sling', Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).convert('RGB'), 128, 92)
    if again: save('f_sling_n', bumps(a, .8), 128)
    surface('sling', .02, .86, tex='f_sling', nrm='f_sling_n', bump=.8)
    surface('print', 1, .55, tex='f_print'); surface('screen', 1, .2, tex='f_print', glowTex='f_print', color=(.1, .1, .1), glow=[.6, .6, .6]); surface('sticker', 1, .55, tex='f_print', cut=True)

# ---------------------------------------------------------------- printed things: signs, posters, labels and screens share one big picture
FONT = lambda w, s: ImageFont.truetype(next(p for d in ('/usr/share/fonts', '/usr/local/share/fonts', os.path.expanduser('~/.fonts')) for r, _, f in os.walk(d) for n in f if n == f'InterDisplay-{w}.otf' for p in [os.path.join(r, n)]), max(6, int(s)))
class Prints:
    SIZE, TALL = 2048, 3584
    def __init__(s): s.im = Image.new('RGBA', (s.SIZE, s.TALL), (255, 255, 255, 0)); s.x = s.y = 2; s.h = 0; s.done = {}
    def add(s, key, w, h, draw):
        """w, h in dots. draw(d, w, h, image) works at twice the size. Returns the corner points of the place it went."""
        if key in s.done: return s.done[key]
        w, h = int(w), int(h); im = Image.new('RGBA', (w * 2, h * 2), (0, 0, 0, 0)); draw(ImageDraw.Draw(im), w * 2, h * 2, im); im = im.resize((w, h), Image.LANCZOS)
        if s.x + w + 2 > s.SIZE: s.x = 2; s.y += s.h + 4; s.h = 0
        if s.y + h + 2 > s.TALL: raise SystemExit('no more room for printed things')
        # a border of the same colours, so that nothing next to it bleeds in from far away
        big = np.pad(np.asarray(im), ((2, 2), (2, 2), (0, 0)), 'edge'); s.im.paste(Image.fromarray(big), (s.x - 2, s.y - 2)); r = s.done[key] = (s.x / s.SIZE, s.y / s.TALL, (s.x + w) / s.SIZE, (s.y + h) / s.TALL); s.x += w + 4; s.h = max(s.h, h); return r
    def write(s): a = np.asarray(s.im).copy(); a[a[..., 3] == 0] = (255, 255, 255, 0); print('printed as far down as', s.y + s.h); Image.fromarray(a).save(f'{PICS}/f_print.webp', quality=90, method=6)
PRINTS = Prints()
def words(text, ink='#f7efe0', back=None, weight='ExtraBold', fit=.82, tall=.62, round=0, under=None, line=None):
    """a sign: the words as large as they will go"""
    def f(d, w, h, im):
        if back: d.rounded_rectangle((0, 0, w - 1, h - 1), round * h, fill=back)
        if line: k = h * .05; d.rounded_rectangle((k, k, w - 1 - k, h - 1 - k), max(0, round * h - k), outline=line, width=max(2, int(h * .02)))
        ls = text.split('\n'); s = h * tall / len(ls); F = FONT(weight, s)
        while max(d.textlength(t, font=F) for t in ls) > w * fit: s *= .95; F = FONT(weight, s)
        H = h * (.42 if under else .5)
        for k, t in enumerate(ls): d.text((w / 2, H + (k - (len(ls) - 1) / 2) * s * 1.08), t, font=F, fill=ink, anchor='mm')
        if under: d.text((w / 2, h * .8), under, font=FONT('Medium', h * .13), fill=ink, anchor='mm')
    return f

# ---------------------------------------------------------------- building
def turn(yaw=0, pitch=0, roll=0):
    cy, sy, cx, sx, cz, sz = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
class Build:
    def __init__(s, far=False): s.far, s.parts, s.R, s.T, s.r, s.shade = far, {}, np.eye(3), np.zeros(3), np.random.default_rng(3), True
    @contextmanager
    def at(s, x=0, y=0, z=0, yaw=0, pitch=0, roll=0, k=1.):
        R, T = s.R, s.T; s.T = R @ np.array([x, y, z], float) + T; s.R = R @ turn(yaw, pitch, roll) * k; yield s; s.R, s.T = R, T
    def add(s, mat, p, n, i, uv, c='#ffffff', raw=None):
        p, n, i = np.asarray(p, float).reshape(-1, 3), np.asarray(n, float).reshape(-1, 3), np.asarray(i, int).reshape(-1, 3); c = light(c); c = np.tile(c, (len(p), 1)) if c.ndim == 1 else c
        # front faces are the ones their own shading says look outwards
        f = np.cross(p[i[:, 1]] - p[i[:, 0]], p[i[:, 2]] - p[i[:, 0]]); bad = (f * n[i].sum(1)).sum(1) < 0; i = i.copy(); i[bad] = i[bad][:, [0, 2, 1]]; keep = np.linalg.norm(f, axis=1) > 1e-12
        s.parts.setdefault(mat, []).append((p @ s.R.T + s.T, unit(n @ s.R.T), np.asarray(uv, float).reshape(-1, 2), c, i[keep]))
    # -- flat-sided things
    def box(s, mat, x0, y0, z0, x1, y1, z1, c='#ffffff', r=.004, edge=None, along=None, seg=1, cell=.17, skip=''):
        """rounded along its edges. edge: what the thin sides are made of. along: which way the grain runs. skip: sides nobody sees, such as '-y'"""
        lo, hi = np.minimum((x0, y0, z0), (x1, y1, z1)).astype(float), np.maximum((x0, y0, z0), (x1, y1, z1)).astype(float); L = hi - lo; r = min(r, L.min() * .499); size = MATS[mat]['size']; g = int(np.argmax(L)) if along is None else 'xyz'.index(along); thin = int(np.argmin(L)); off = s.r.uniform(0, 1, 2); small = L.max() < .05
        if s.far: r = 0; cell = max(cell, .5)
        def lines(k): m = max(1, int(math.ceil((L[k] - 2 * r) / cell))); a = np.linspace(r, L[k] - r, m + 1); e = [r * (1 - math.cos(q * math.pi / 2 / seg)) for q in range(seg)] if r else []; return np.r_[e, a, [L[k] - q for q in reversed(e)]]
        for ax in range(3):
            u, v = [k for k in range(3) if k != ax]; U, V = lines(u), lines(v); A, B = np.meshgrid(U, V, indexing='ij'); m = edge if edge and ax != thin else mat; sz = MATS[m]['size']
            if g == v: ua, va = v, u
            else: ua, va = u, v
            for side in (0, 1):
                if ('-+'[side] + 'xyz'[ax]) in skip: continue
                p = np.zeros(A.shape + (3,)); p[..., u], p[..., v], p[..., ax] = A, B, side * L[ax]; q = np.clip(p, r, L - r); n = p - q if r else np.zeros_like(p); n[..., ax] += 1e-9 * (side * 2 - 1); n = unit(n)
                if r: p = q + n * r
                if m == edge: uv = np.stack([p[..., u if thin == v else v] / sz + off[0], np.clip(p[..., thin] / L[thin], .02, .98)], -1) if thin in (u, v) else p[..., [u, v]] / sz
                else: uv = np.stack([p[..., ua] / sz + off[0], p[..., va] / sz + off[1]], -1)
                a, b = len(U), len(V); K = np.arange(a * b).reshape(a, b); i = np.stack([K[:-1, :-1], K[1:, :-1], K[1:, 1:], K[:-1, :-1], K[1:, 1:], K[:-1, 1:]], -1); s.add(m, p + lo, n, i, uv, c)
    def board(s, *a, **k): s.box('maple', *a, edge='ply', **{'r': .0015, **k})
    def bar(s, mat, a, b, w, h, c='#ffffff', r=.004, up=(0, 1, 0), **k):
        """a straight length between two points, w wide and h deep"""
        a, b = np.array(a, float), np.array(b, float); d = b - a; l = np.linalg.norm(d); z = d / l; x = np.cross(up, z); x = np.array([1., 0, 0]) if np.linalg.norm(x) < 1e-6 else x; x = unit(x); y = np.cross(z, x); R, T = s.R, s.T; s.T = R @ a + T; s.R = R @ np.stack([x, y, z], 1); s.box(mat, -w / 2, -h / 2, 0, w / 2, h / 2, l, c, r=r, **k); s.R, s.T = R, T
    # -- anything given by a sheet of points
    def sheet(s, mat, P, c='#ffffff', around=False, uv=None, closed=(False, False), flip=False, mid=None):
        """P: rows by columns of points. around: the columns join up. Rows given twice make a crease."""
        P = np.asarray(P, float); a, b = P.shape[:2]
        if around: P = np.concatenate([P, P[:, :1]], 1); b += 1
        f = np.cross(P[1:, :-1] - P[:-1, :-1], P[:-1, 1:] - P[:-1, :-1]); g = np.cross(P[1:, 1:] - P[1:, :-1], P[:-1, 1:] - P[1:, :-1]); q = f + g; N = np.zeros_like(P); N[:-1, :-1] += q; N[1:, :-1] += q; N[:-1, 1:] += q; N[1:, 1:] += q
        if around: N[:, 0] = N[:, -1] = N[:, 0] + N[:, -1]
        # which way is out: away from a point inside, or from the middle of each ring
        if flip or mid is not None and (N * (P - (P.mean(1, keepdims=True) if mid is True else np.array(mid, float)))).sum() < 0: N = -N
        N = unit(N); z = MATS[mat]['size']
        if uv is None:
            du = np.linalg.norm(np.diff(P, axis=1), axis=2).max(0); dv = np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1); U, V = np.r_[0, np.cumsum(du)] / z, np.r_[0, np.cumsum(dv)] / z; uv = np.stack(np.meshgrid(U, V), -1) + s.r.uniform(0, 1, 2)
        K = np.arange(a * b).reshape(a, b); i = np.stack([K[:-1, :-1], K[1:, :-1], K[1:, 1:], K[:-1, :-1], K[1:, 1:], K[:-1, 1:]], -1); c = light(c); s.add(mat, P, N, i, uv, c if c.ndim == 1 else np.broadcast_to(np.concatenate([c, c[:, :1]], 1) if around and c.ndim == 3 and c.shape[1] == b - 1 else c if c.ndim == 3 else c[:, None], P.shape).reshape(-1, 3))
        for on, row, side in ((closed[0], P[0], -1), (closed[1], P[-1], 1)):
            if on: m = row[:-1] if around else row; o = m.mean(0); d = P[1] - P[0] if side < 0 else P[-1] - P[-2]; n = unit(np.cross(m - o, np.roll(m, -1, 0) - o).sum(0)[None])[0]; n = n * np.sign(np.dot(n, d.mean(0)) * side + 1e-12); k = len(m); e = np.vstack([m, o]); x = unit((m[0] - o)[None])[0]; y = np.cross(n, x); s.add(mat, e, np.tile(n, (k + 1, 1)), [(j, (j + 1) % k, k) for j in range(k)], np.stack([(e - o) @ x, (e - o) @ y], 1) / z, c if c.ndim == 1 else c.reshape(-1, 3)[0 if side < 0 else -1])
    def lathe(s, mat, prof, c='#ffffff', n=28, sharp=.6, k=(1, 1)):
        """turned on a wheel: (radius, height) from bottom to top. c may be one colour, or one for each stretch."""
        n = max(7, int(n * .4)) if s.far else n; prof = np.array(prof, float); a = np.arange(n) / n * 2 * np.pi; rows, cols = [], []; per = isinstance(c, (list, tuple)) and len(c) == len(prof) - 1 and not np.isscalar(c[0]); d = np.diff(prof, axis=0); t = np.arctan2(d[:, 1], d[:, 0]); start = 0
        for j in range(1, len(prof)):
            end = j == len(prof) - 1; crease = not end and (abs((t[j] - t[j - 1] + np.pi) % (2 * np.pi) - np.pi) > sharp or per and c[j] != c[j - 1])
            if end or crease:
                r, y = prof[start:j + 1, 0], prof[start:j + 1, 1]; s.sheet(mat, np.stack([np.outer(r, np.cos(a)) * k[0], np.repeat(y[:, None], n, 1), np.outer(r, np.sin(a)) * k[1]], -1), c[j - 1] if per else c, around=True, flip=False); start = j
    def rod(s, mat, a, b, r, c='#ffffff', n=14, r1=None, bev=.0):
        a, b = np.array(a, float), np.array(b, float); d = b - a; l = np.linalg.norm(d); y = d / l; x = np.cross(y, (0, 0, 1.)) if abs(y[2]) < .9 else np.cross(y, (1., 0, 0)); x = unit(x); z = np.cross(x, y); r1 = r if r1 is None else r1; e = min(bev, r * .5, l / 3); prof = [(0, 0), (r - e, 0), (r, e), (r1, l - e), (r1 - e, l), (0, l)] if e and not s.far else [(0, 0), (r, 0), (r1, l), (0, l)]
        R, T = s.R, s.T; s.T = R @ a + T; s.R = R @ np.stack([x, y, z], 1); s.lathe(mat, prof, c, n); s.R, s.T = R, T
    def tube(s, mat, pts, r, c='#ffffff', n=9, smooth=6, closed=False, flat=None, up=(0, 1, 0), cap=True):
        """bent through the points. flat: (width, thickness) for a strap; it lies flat against `up`"""
        q = np.array(pts, float); m = len(q); smooth = max(1, smooth // 3) if s.far else smooth; n = max(4, n // 2) if s.far else n
        if smooth > 1 and m > 2:
            o = []; I = range(m if closed else m - 1)
            for j in I:
                a, b, d, e = (q[(j + k) % m] if closed else q[min(m - 1, max(0, j + k))] for k in (-1, 0, 1, 2))
                for t in np.arange(smooth) / smooth: o.append(.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t ** 3))
            q = np.array(o + ([] if closed else [q[-1]]))
        m = len(q); T = unit(np.roll(q, -1, 0) - np.roll(q, 1, 0)) if closed else unit(np.gradient(q, axis=0)); u = np.array(up, float); X = []
        x = None
        for t in T:
            if flat: x = np.cross(u, t); x = X[-1] if np.linalg.norm(x) < 1e-3 and X else x
            elif x is None: x = np.cross(t, (0, 1., 0)) if abs(t[1]) < .9 else np.cross(t, (1., 0, 0))
            else: x = x - t * (x @ t)
            x = unit(x); X.append(x)
        X = np.array(X); Y = np.cross(T, X); R = np.interp(np.linspace(0, 1, m), np.linspace(0, 1, np.size(r)), np.atleast_1d(np.asarray(r, float)))
        if flat: w, h = flat[0] / 2, flat[1] / 2; e = h * .6; ring = np.array([(-w, -h + e), (-w + e, -h), (w - e, -h), (w, -h + e), (w, h - e), (w - e, h), (-w + e, h), (-w, h - e)]) if not s.far else np.array([(-w, -h), (w, -h), (w, h), (-w, h)]); P = q[:, None] + X[:, None] * ring[None, :, :1] + Y[:, None] * ring[None, :, 1:]
        else: a = np.arange(n) / n * 2 * np.pi; P = q[:, None] + R[:, None, None] * (X[:, None] * np.cos(a)[None, :, None] + Y[:, None] * np.sin(a)[None, :, None])
        if closed: P = np.concatenate([P, P[:1]])
        c = light(c); s.sheet(mat, P, c if c.ndim == 1 else np.repeat((np.concatenate([c, c[:1]]) if closed else c)[:, None], P.shape[1], 1), around=True, closed=(cap and not closed,) * 2, mid=True)
    def skin(s, mat, f, a, b, c='#ffffff', around=False, closed=(False, False), mid=None):
        """a surface worked out from two numbers: f(A, B) gives points; a and b are (from, to, steps)"""
        k = .45 if s.far else 1; A, B = np.linspace(a[0], a[1], max(min(3, a[2]), int(a[2] * k)) + 1), np.linspace(b[0], b[1], max(3, int(b[2] * k)) + 1); B = B[:-1] if around else B; U, V = np.meshgrid(A, B, indexing='ij'); s.sheet(mat, f(U, V), c(U, V) if callable(c) else c, around=around, closed=closed, mid=True if around and mid is None else mid)
    def cushion(s, mat, x0, y0, z0, x1, y1, z1, c='#ffffff', puff=.03, r=.04, n=9, creases=.004, piping=None, seed=0, sag=0.):
        """stuffed: fuller in the middle of every side, with soft creases running in from the corners"""
        n = 3 if s.far else n; lo, hi = np.array((x0, y0, z0), float), np.array((x1, y1, z1), float); L = hi - lo; h = L / 2; r = min(r, L.min() * .48); t = np.linspace(-1, 1, n + 1); t = np.sign(t) * np.abs(t) ** .82; rr = np.random.default_rng(seed + 11); ph = rr.uniform(0, 6.28, 6)
        for ax in range(3):
            u, v = [k for k in range(3) if k != ax]; A, B = np.meshgrid(t, t, indexing='ij')
            for side in (-1, 1):
                p = np.zeros(A.shape + (3,)); p[..., u], p[..., v], p[..., ax] = A * h[u], B * h[v], side * h[ax]; q = np.clip(p, -(h - r), h - r); d = unit(p - q + 1e-9 * p); p = q + d * r; s1 = p / h
                full = np.stack([np.clip(1 - s1[..., (k + 1) % 3] ** 2, 0, 1) * np.clip(1 - s1[..., (k + 2) % 3] ** 2, 0, 1) for k in range(3)], -1); p = p + puff * np.sign(p) * full ** .6 * np.abs(s1) * (L.min() / L)[None, None] ** .35
                if creases and not s.far: a = np.arctan2(s1[..., 2] * h[2], s1[..., 0] * h[0]); e = np.sin(a * 7 + ph[0]) * .5 + np.sin(a * 13 + ph[1]) * .3 + np.sin((p[..., 0] * 31 + p[..., 1] * 17 + p[..., 2] * 23) + ph[2]) * .4; p = p + d * (e * creases * (1 - full.max(-1)))[..., None]
                if sag: p[..., 1] -= sag * (p[..., 1] > 0) * np.exp(-((p[..., 0] / h[0]) ** 2 + (p[..., 2] / h[2]) ** 2) * 2.2)
                s.sheet(mat, p + lo + h, c, flip=False) if (side > 0) == (ax != 1) else s.sheet(mat, (p + lo + h)[::-1], c)
        if piping is not None and not s.far:
            for y in (-1, 1): a = np.linspace(0, 2 * np.pi, 41)[:-1]; e = 5; x, z = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** (2 / e), np.sign(np.sin(a)) * np.abs(np.sin(a)) ** (2 / e); s.tube(mat, np.stack([x * (h[0] - .15 * r), np.full(40, y * (h[1] - r * .32)), z * (h[2] - .15 * r)], 1) + lo + h, .005, piping, n=6, smooth=1, closed=True)
    # -- printed and bought things
    def sign(s, key, w, h, draw, dots=700, mat='print', at=(0, 0, 0), yaw=0, pitch=0, roll=0):
        """a flat picture facing +z, its middle at `at`"""
        u0, v0, u1, v1 = PRINTS.add(key, w * dots, h * dots, draw)
        with s.at(*at, yaw=yaw, pitch=pitch, roll=roll): s.add(mat, [(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [(0, 0, 1)] * 4, [(0, 1, 2), (0, 2, 3)], [(u0, v1), (u1, v1), (u1, v0), (u0, v0)])
    def wrap(s, key, r, h, draw, span=6.283, dots=700, mat='print', n=20):
        """a label round something, facing +z, standing on y = 0"""
        u0, v0, u1, v1 = PRINTS.add(key, r * span * dots, h * dots, draw); n = 8 if s.far else n; a = np.linspace(-span / 2, span / 2, n + 1); P = np.stack([np.stack([np.sin(a) * r, np.full(n + 1, y), np.cos(a) * r], 1) for y in (0, h)]); s.sheet(mat, P, uv=np.stack([np.stack([u0 + (u1 - u0) * np.linspace(0, 1, n + 1), np.full(n + 1, v)], 1) for v in (v1, v0)]), flip=True)
    def scan(s, name, x=0, y=0, z=0, yaw=0, high=None, wide=None, only=None, near=3000, far=300, k=None, pitch=0, roll=0, c='#ffffff', size=512, sit=True):
        """one of the photographed models, stood on a point"""
        o = scanned(name); parts = [q for q in o if only is None or any(w in q[0] for w in ([only] if isinstance(only, str) else only))]; lo = np.min([q[4] for q in parts], 0); hi = np.max([q[5] for q in parts], 0); k = k or (high / (hi - lo)[1] if high else wide / (hi - lo)[0] if wide else 1.); mid = (lo + hi) / 2; total = sum(q[3] for q in parts)
        with s.at(x, y, z, yaw=yaw, pitch=pitch, roll=roll, k=k):
            for label, ob, _, tris, *_ in parts:
                want = max(60, int((far if s.far else near) * tris / total)); key = (name, label, want)
                if key not in CUT: q = lighter(ob, want); CUT[key] = [(m.material, arrays(q, j)) for j, m in enumerate(q.material_slots)]
                for m, a in CUT[key]:
                    if a is None: continue
                    if m.name not in MATS: MATS[m.name] = dict(size=1, d=pictured(m, size))
                    s.add(m.name, a['p'] - (mid[0], lo[1] if sit else mid[1], mid[2]), a['n'], a['i'], a['uv'], c)
    def hold(s, name, x, y, z, c, k=1., yaw=0, pitch=0, roll=0, plain=False):
        """a climbing hold; its back is flat against whatever faces +z"""
        m = moulded(name, s.far or plain)
        with s.at(x, y, z, yaw=yaw, pitch=pitch, roll=roll, k=k): s.add('plastic', m[0] * (-1, 1, -1), m[1] * (-1, 1, -1), m[2], m[0][:, :2] / .12, c)
CUT, SCANS, MOULD = {}, {}, {}
def scanned(name):
    if name not in SCANS:
        out = []
        for label, o in bring(RAW, name).items(): bpy.context.view_layer.update(); o.data.calc_loop_triangles(); w = np.array([(o.matrix_world @ v.co)[:] for v in o.data.vertices])[:, [0, 2, 1]] * (1, 1, -1); out.append((label, o, None, len(o.data.loop_triangles), w.min(0), w.max(0)))
        SCANS[name] = out
    return SCANS[name]
def pictured(m, size):
    t = {}
    for q in m.node_tree.nodes:
        if q.type == 'TEX_IMAGE': k = q.image.name.lower(); t['nrm' if '_nor' in k else 'rgh' if '_rough' in k or '_metal' in k or '_arm' in k else 'tex'] = q.image
    if 'tex' not in t: return dict(rough=.3, metal=0, alpha=1, color=[.93, .9, .82])
    P = PACK; cut = 'alpha' in t['tex'].name; leaf = cut or 'leaves' in m.name; d = dict(rough=1, metal=0, alpha=1, color=[1, 1, 1], bump=1, tex=P.picture(t['tex'], size, alpha=cut))
    if 'nrm' in t: d['nrm'] = P.picture(t['nrm'], size)
    if 'rgh' in t: d['rgh'] = P.picture(t['rgh'], size // 2)
    if cut: d['cut'] = True
    if leaf: d.update(two=True, leaf=True)
    return d
def moulded(name, far):
    if not MOULD:
        import zlib, struct, json; d = zlib.decompress(open(os.path.join(IOS, 'Data', 'moulds.gym'), 'rb').read(), -15); l = struct.unpack('<I', d[:4])[0]; h, b = json.loads(d[4:4 + l]), d[4 + l:]
        for m in h['meshes']:
            p = np.frombuffer(b, '<u2', m['n'] * 3, m['p']).reshape(-1, 3) / 65535 * (np.array(m['hi']) - m['lo']) + m['lo']; n = np.frombuffer(b, 'i1', m['n'] * 3, m['m']).reshape(-1, 3) / 127.; q = MOULD.setdefault(m['name'], []); q.append((p, n, np.frombuffer(b, '<u4' if m.get('wide') else '<u2', m['k'], m['i']).reshape(-1, 3).astype(int)))
        for k, q in MOULD.items(): at = np.cumsum([0] + [len(a[0]) for a in q]); MOULD[k] = (np.concatenate([a[0] for a in q]), np.concatenate([a[1] for a in q]), np.concatenate([a[2] + o for a, o in zip(q, at)]))
    return MOULD[name + ('~' if far else '')]
PACK = Pack()
RAYS = None
def finish(b, floor=True, reach=.42):
    """joins each material's pieces, and darkens the places light has trouble getting to"""
    out = {m: dict(p=np.concatenate([q[0] for q in l]), n=np.concatenate([q[1] for q in l]), uv=np.concatenate([q[2] for q in l]), c=np.concatenate([q[3] for q in l]), i=np.concatenate([q[4] + o for q, o in zip(l, np.cumsum([0] + [len(q[0]) for q in l]))])) for m, l in b.parts.items()}
    solid = [q for m, q in out.items() if m not in ('glass', 'sticker', 'glow') and not MATS[m]['d'].get('cut') and not MATS[m]['d'].get('unlit') and MATS[m]['d'].get('alpha', 1) == 1]
    if not solid: return out
    P = np.concatenate([q['p'] for q in solid]); I = np.concatenate([q['i'] + o for q, o in zip(solid, np.cumsum([0] + [len(q['p']) for q in solid]))])
    if floor: k = len(P); P = np.vstack([P, [(-3, -.002, -3), (9, -.002, -3), (9, -.002, 6), (-3, -.002, 6)]]); I = np.vstack([I, [(k, k + 1, k + 2), (k, k + 2, k + 3)]])
    T = BVHTree.FromPolygons([Vector(v) for v in P], I.tolist(), all_triangles=True); N = 8 if b.far else 14; g = np.arange(N) + .5; z = np.sqrt(1 - g / N); a = g * 2.39996; r = np.sqrt(g / N); D = np.stack([r * np.cos(a), r * np.sin(a), z], 1)
    for m, q in out.items():
        if m in ('glass', 'glow', 'screen') or MATS[m]['d'].get('unlit') or MATS[m]['d'].get('alpha', 1) < 1: continue
        p, n = q['p'], q['n']; key = np.round(np.hstack([p * 400, n * 6])).astype('i8'); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); x = np.where(np.abs(n[first][:, 1:2]) < .9, [[0., 1, 0]], [[1., 0, 0]]); x = unit(np.cross(x, n[first])); y = np.cross(n[first], x); dark = np.zeros(len(first))
        for k, (o, t, u, w) in enumerate(zip(p[first] + n[first] * .003, n[first], x, y)):
            o = Vector(o); s = 0.
            for d in D: h = T.ray_cast(o, Vector(u * d[0] + w * d[1] + t * d[2]), reach)[3]; s += 0 if h is None else (1 - h / reach) ** .7
            dark[k] = s / N
        q['c'] = q['c'] * (1 - .82 * np.clip(dark, 0, 1))[inv][:, None]
    return out
def write(name, w, A, F):
    # the game counts x from the other side
    for q in (*A.values(), *F.values()): q['p'] = q['p'] * (-1, 1, -1) + (w, 0, 0); q['n'] = q['n'] * (-1, 1, -1)
    for m, q in A.items(): PACK.materials.setdefault(m if m not in OWN else 'f_' + m, MATS[m]['d']); far = F.get(m); PACK.item(name, PACK.mesh(name, m if m not in OWN else 'f_' + m, q, far if far is not None else {**{k: q[k][:3] for k in ('p', 'n', 'uv', 'c')}, 'i': np.array([[0, 0, 0]])}))
    return sum(len(q['i']) for q in A.values()), sum(len(q['i']) for q in F.values())
OWN = set()
