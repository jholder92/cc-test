"""The iPhone game's T. rex and the people who come to fetch it: the same animal as blender/rex.py with far more of it, a skin of scales,
and a recovery lorry built like the furniture. Run with:
  GYM_CLOTHS=<folder of Poly Haven surfaces> GYM_DETAIL=5 python blender/lizard.py [rex] [lorry]
Each half is kept in ios/Data/lizard_<half>.part (git-ignored) so the other can be made by itself; ios/Data/lizard.gym holds both."""
import sys, time, pickle
import kit, rex, fitkit
from fitkit import *
import numpy as np
RINGS = 16; PARTS = lambda k: os.path.join(IOS, 'Data', f'lizard_{k}.part')
smooth = lambda x: (lambda k: k * k * (3 - 2 * k))(np.clip(x, 0, 1))

# ---------------------------------------------------------------- scales
def scales(n=1024, seed=4):
    """pebbles of two sizes that tile, as a height picture, and a tone for each pebble"""
    r = np.random.default_rng(seed); k = 30; g = (np.stack(np.meshgrid(np.arange(k), np.arange(k), indexing='ij'), -1).reshape(-1, 2) + r.uniform(.12, .88, (k * k, 2))) / k; big = r.uniform(0, 1, len(g)) < .16
    from mathutils.kdtree import KDTree
    pts = np.concatenate([g + (i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)]); own = np.tile(np.arange(len(g)), 9); use = ((pts > -.12) & (pts < 1.12)).all(1); pts, own = pts[use], own[use]
    H, T, m = np.zeros((n, n)), np.zeros((n, n)), n // 2; u = (np.arange(m) + .5) / m; X = np.stack(np.meshgrid(u, u, indexing='ij'), -1).reshape(-1, 2); w = np.where(big[own], .011, 0.); d1 = np.full(len(X), 9.); d2 = d1.copy(); at = np.zeros(len(X), int)
    for i, (p, e) in enumerate(zip(pts, w)):
        b = np.nonzero((np.abs(X - p) < .1).all(1))[0]; d = np.hypot(*(X[b] - p).T) - e; a = d < d1[b]; d2[b[a]] = d1[b[a]]; d1[b[a]] = d[a]; at[b[a]] = own[i]; c = ~a & (d < d2[b]); d2[b[c]] = d[c]
    edge = np.clip((d2 - d1) * k * .9, 0, 1); h = np.sqrt(np.clip(1 - (1 - edge) ** 2, 0, 1)); tone = r.uniform(0, 1, len(g))[at]; up = lambda a: np.asarray(Image.fromarray(a.reshape(m, m).astype('f4')).resize((n, n), Image.BICUBIC)).clip(0, 1); return up(h), up(tone)
def pictures_of():
    h, t = scales(); f = fuzz(1024, 9, (2, 2, .6), (9, 9, .4)); hh = h * .9 + f * .035; bumps(hh, 5.5).resize((1024, 1024)).save(f'{PICS}/x_hide_n.webp', quality=88, method=6)
    a = np.clip(.62 + .3 * h ** .6 + .14 * (t - .5) + f * .02, 0, 1); Image.fromarray((np.stack([a, a, a * .985], -1) * 255).astype('u1')).save(f'{PICS}/x_hide.webp', quality=86, method=6)
    q = np.clip(.95 - .42 * h ** 2 + f * .03, 0, 1); Image.fromarray((np.stack([q] * 3, -1) * 255).astype('u1')).resize((512, 512), Image.LANCZOS).save(f'{PICS}/x_hide_r.webp', quality=84, method=6)

# ---------------------------------------------------------------- the animal
def hose(a, da, b, db, s): s = np.asarray(s, float)[:, None]; s2, s3 = s * s, s ** 3; return a * (2 * s3 - 3 * s2 + 1) + da * (s3 - 2 * s2 + s) + b * (3 * s2 - 2 * s3) + db * (s3 - s2)
def necked(p, ix, w):
    """the neck is one smooth bend: whatever belongs to it is shared between rings along it instead of between bones"""
    A = rex.AT; big = lambda q: rex.PIVOT + (q - rex.PIVOT) * rex.HEAD; chest, skull = A['chest'], big(A['head']); L = np.linalg.norm(skull - chest); o, i = np.array((0, .42, .9)), np.array((0, .5, .87)); o, i = o / np.linalg.norm(o) * L, i / np.linalg.norm(i) * L
    ring = hose(chest, o, skull, i, np.linspace(0, 1, 81)); W = np.zeros((len(p), len(rex.BONES) + RINGS + 1)); neck = (ix >= 1) & (ix <= 4); share = w / 255.
    for e in range(4): np.add.at(W, (np.arange(len(p)), ix[:, e]), np.where(neck[:, e], 0, share[:, e]))
    h = (share * neck).sum(1); head = (share * (ix == 4)).sum(1); best, at = np.full(len(p), 1e9), np.zeros(len(p))
    for k in range(80): d = ring[k + 1] - ring[k]; t = np.clip((p - ring[k]) @ d / (d @ d), 0, 1); q = ((ring[k] + t[:, None] * d - p) ** 2).sum(1); m = q < best; best[m] = q[m]; at[m] = (k + t[m]) / 80
    s = at + (1 - at) * smooth((head / np.maximum(h, 1e-6) - .6) / .38); g = np.minimum(s * RINGS, RINGS - 1e-6); j = g.astype(int); f = g - j; n = np.arange(len(p)); b = len(rex.BONES); W[n, b + j] += h * (1 - f); W[n, b + j + 1] += h * f
    return rex.pack(W)
def animal():
    # the colours of something that lives in a wood: olive and umber above, bone underneath, a warm brow
    for k, c in dict(MOSS=0x55643a, LEAF=0x86894f, DARK=0x2a2c1c, CREAM=0xd9c8a0, RUST=0xb4602f, GUM=0xa9474f, THROAT=0x45141c, TONGUE=0xcf7078, CLAW=0x2a2420, TOOTH=0xefe3c4).items(): setattr(rex, k, kit.hexc(c))
    got = {}; cuts = []; light_ = kit.lighter
    def lighter(o, tris): q = light_(o, int(tris * (1.0 if len(cuts) < 2 else .7))); cuts.append(len(q.data.vertices)); return q
    def export(name, ob, color=None, ao=None, dark=.55, sharp=None, skin=None): got.update(ob=ob, c=np.asarray(color), ao=dark + (1 - dark) * np.clip(ao, 0, 1) ** .9, skin=skin)
    rex.lighter, rex.export = lighter, export; kit.reset(); rex.rex(); ob = got['ob']; me = ob.data; me.set_sharp_from_angle(angle=1.2); me.calc_loop_triangles(); co = kit.verts(ob); cn = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)[:, [0, 2, 1]]
    tri = np.array([t.loops for t in me.loop_triangles]); vi = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', vi); T = vi[tri]; ix, w = necked(co, *got['skin']); c = np.clip(got['c'], 0, 1) ** 2.2 * got['ao'][:, None]; ends = np.cumsum(cuts); out = []
    # scales go on from whichever side each bit faces, which needs no unwrapping; teeth, claws, eyes and tongue are smooth and wet
    pink = (np.abs(got['c'] - np.array(rex.GUM)).sum(1) < .25) | (np.abs(got['c'] - np.array(rex.THROAT)).sum(1) < .2); hide = (T.max(1) < ends[1]) & ~pink[T].all(1); f = np.abs(np.cross(co[T[:, 1]] - co[T[:, 0]], co[T[:, 2]] - co[T[:, 0]])); face = np.argmax(f * (1, 1, 1.15), 1)
    for mat, pick in (('x_hide', hide), ('x_wet', ~hide)):
        t, L, a = T[pick], tri[pick], np.repeat(face[pick], 3); v, l = t.reshape(-1), L.reshape(-1); key = np.concatenate([v[:, None], a[:, None], np.round(cn[l] * 50).astype(int)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); q = v[first]; p = co[q]; ax = a[first]
        uv = np.where((ax == 0)[:, None], p[:, [2, 1]], np.where((ax == 1)[:, None], p[:, [0, 2]], p[:, [0, 1]])) / .62; i = inv.reshape(-1, 3)
        out.append(dict(mat=mat, p=p * (1, 1, -1), n=cn[l[first]] * (1, 1, -1), uv=uv, c=c[q], i=i[:, ::-1] if False else i, ix=ix[q], w=w[q]))
        # out is out: turn round any triangle that faces the other way now that the world is mirrored
        o = out[-1]; g = np.cross(o['p'][i[:, 1]] - o['p'][i[:, 0]], o['p'][i[:, 2]] - o['p'][i[:, 0]]); bad = (g * o['n'][i].sum(1)).sum(1) < 0; o['i'] = i.copy(); o['i'][bad] = i[bad][:, [0, 2, 1]]; print(mat, len(p), 'points', len(i), 'triangles')
    pickle.dump(out, open(PARTS('rex'), 'wb'))

# ---------------------------------------------------------------- the lorry, in the kit's own way round: it faces z
CREAM_, TEAL_, STEEL_, DARK_, AMBER_, RED_ = '#f0e7d2', '#1f6f69', '#aab3ba', '#24282d', '#ff9d1c', '#c92f22'
def lorry(b):
    f = b.far
    for s in (-1, 1): b.box('paint', s * .42 - .06, .56, -4.5, s * .42 + .06, .82, 4.0, DARK_, r=.008)
    for z in np.arange(-4.2, 3.6, .9): b.box('paint', -.42, .62, z - .04, .42, .76, z + .04, DARK_, r=.006)
    # the bed: planks between steel rails
    b.box('metal', -1.22, .82, -4.6, 1.22, .905, 2.25, '#6d757c', r=.006)
    for i in range(12): b.box('oak', -1.14, .905, -4.56 + i * .565, 1.14, .955, -4.56 + i * .565 + .548, '#c9a877' if i % 2 else '#b8986a', r=.006, along='x', cell=.4)
    if not f: [b.rod('chrome', (x, .953, -4.56 + i * .565 + z), (x, .959, -4.56 + i * .565 + z), .012, n=8) for i in range(12) for x in (-1.0, -.35, .35, 1.0) for z in (.12, .43)]
    for s in (-1, 1):
        b.box('gloss', s * 1.22 - .035, .76, -4.6, s * 1.22 + .035, 1.06, 2.25, TEAL_, r=.014, seg=3); b.box('gloss', s * 1.262 - .004, .845, -4.5, s * 1.262 + .004, .875, 2.2, '#f6b43a', r=0)
        for z in np.arange(-4.2, 2.1, .7): b.box('metal', s * 1.18 - .05, .6, z - .045, s * 1.18 + .05, .8, z + .045, STEEL_, r=.006); b.tube('metal', [(s * 1.262, .8, z + .27), (s * 1.3, .8, z + .3), (s * 1.3, .8, z + .4), (s * 1.262, .8, z + .43)], .012, STEEL_, n=7)
        # lights, mudflaps, guards, the side bars that keep bicycles out
        b.box('paint', s * 1.0 - .24, .42, -4.68, s * 1.0 + .24, .68, -4.6, DARK_, r=.012, seg=2); [b.box('gloss', s * 1.0 + x - .068, .47, -4.695, s * 1.0 + x + .068, .63, -4.67, c, r=.012, seg=2) for x, c in ((-.15, RED_), (0, AMBER_), (.15, RED_))]
        for z in (-1.9, -2.95): b.skin('paint', lambda t, x, z=z, s=s: np.stack([s * .96 + x, .42 + .56 * np.sin(t), z + .56 * np.cos(t)], -1), (.12, math.pi - .12, 14), (-.2, .2, 2), DARK_)
        b.box('rubber', s * .96 - .2, .12, -3.6, s * .96 + .2, .7, -3.585, DARK_, r=.004); [b.box('metal', s * 1.2 - .02, y, -1.2, s * 1.2 + .02, y + .09, 2.1, STEEL_, r=.008) for y in (.36, .52)]; [b.box('metal', s * 1.16 - .025, .36, z, s * 1.16 + .025, .8, z + .05, STEEL_, r=.005) for z in (-1.0, .4, 1.9)]
        b.lathe
        # tool boxes and a tank under the bed
    with b.at(-.86, .42, .9, pitch=math.pi / 2): b.lathe('chrome', [(0, -.45), (.17, -.45), (.2, -.43), (.2, .43), (.17, .45), (0, .45)], '#ffffff', 30)
    b.box('gloss', .7, .28, .3, 1.12, .74, 1.6, TEAL_, r=.02, seg=3); b.box('chrome', 1.12, .5, .85, 1.135, .54, 1.05, r=.005)
    # headboard, lashing rail, winch with its rope
    b.tube('paint', [(1.14, .95, 2.18), (1.14, 2.3, 2.18), (1.02, 2.5, 2.18), (.85, 2.56, 2.18), (-.85, 2.56, 2.18), (-1.02, 2.5, 2.18), (-1.14, 2.3, 2.18), (-1.14, .95, 2.18)], .045, TEAL_, n=12); [b.rod('metal', (x, .95, 2.18), (x, 2.55, 2.18), .018, STEEL_, n=8) for x in np.linspace(-.9, .9, 10)]; [b.rod('metal', (-1.13, y, 2.18), (1.13, y, 2.18), .014, STEEL_, n=8) for y in (1.4, 1.95)]
    b.box('paint', -.62, .955, 1.7, .62, .985, 2.1, DARK_, r=.004); [b.box('paint', s * .5 - .02, .98, 1.72, s * .5 + .02, 1.38, 2.06, TEAL_, r=.01, seg=2) for s in (-1, 1)]; b.rod('metal', (-.6, 1.18, 1.9), (.6, 1.18, 1.9), .05, STEEL_, n=16); [b.rod('paint', (s * .44, 1.18, 1.9), (s * .47, 1.18, 1.9), .2, TEAL_, n=30, bev=.006) for s in (-1, 1)]; b.box('paint', .52, 1.0, 1.72, .85, 1.36, 2.06, DARK_, r=.03, seg=3)
    a = np.linspace(0, 2 * math.pi * 17, 17 * (18 if not f else 7)); b.tube('sling', np.stack([np.linspace(-.42, .42, len(a)), 1.18 + .125 * np.cos(a), 1.9 + .125 * np.sin(a)], 1), .019, '#e0a53c', n=6, smooth=1)
    # ---------- the cab: one rounded shell with the windows let in
    N = 5.5
    def shell(y, a):
        # wider at the waist, leaning back a little at the windscreen
        k = np.interp(y, (.7, .8, 1.5, 2.35, 2.62, 2.74, 2.77), (.94, 1, 1, .95, .9, .74, .3)); fz = np.interp(y, (.7, 1.5, 2.6, 2.77), (4.42, 4.44, 4.16, 3.9)); bz = np.interp(y, (.7, 2.6, 2.77), (2.42, 2.42, 2.62)); r = (np.abs(np.cos(a)) ** N + np.abs(np.sin(a)) ** N) ** (-1 / N); m, h = (fz + bz) / 2, (fz - bz) / 2; return np.stack([1.18 * k * r * np.cos(a), y, m + h * r * np.sin(a) * np.where(y > 2.66, k + .1, 1)], -1)
    ys = np.array([.7, .76, .82, 1.0, 1.25, 1.5, 1.7, 1.9, 2.1, 2.3, 2.45, 2.55, 2.62, 2.67, 2.71, 2.74, 2.76, 2.77]); aa = np.arange(96 if not f else 28) / (96 if not f else 28) * 2 * math.pi; Y, A = np.meshgrid(ys, aa, indexing='ij'); b.sheet('gloss', shell(Y, A), CREAM_, around=True, closed=(False, True), mid=True)
    band = np.meshgrid(np.array([1.2, 1.24, 1.38, 1.42]), aa, indexing='ij'); q = shell(*band); q[1:3] = q[1:3] + (q[1:3] - (0, 0, 3.43) * np.array(1)) * (.006, 0, .006); b.sheet('gloss', q, TEAL_, around=True, mid=True)
    def pane(a0, a1, y0, y1, mat='gloss', c='#0f1a22', out=1.006, n=14, k=.05):
        """let into the shell, with a rubber edge"""
        P = lambda y, a: (lambda q: (q - (0, 0, 3.43)) * (out, 1, out) + (0, 0, 3.43))(shell(y, a)); Y, A = np.meshgrid(np.linspace(y0, y1, 6), np.linspace(a0, a1, n), indexing='ij'); b.sheet(mat, P(Y, A), c, flip=False, mid=(0, 1.7, 3.4))
        t = np.linspace(0, 1, 9); e = np.concatenate([P(np.full(9, y0), a0 + (a1 - a0) * t), P(y0 + (y1 - y0) * t[1:], np.full(8, a1)), P(np.full(8, y1), a1 + (a0 - a1) * t[1:]), P(y1 + (y0 - y1) * t[1:-1], np.full(7, a0))]); b.tube('rubber', e, .014, DARK_, n=7, smooth=1, closed=True)
    q = math.pi / 2; pane(q - .84, q + .84, 1.68, 2.42, n=30); w = .42
    for s in (0, 1): m = 0 if not s else math.pi; g = 1 if not s else -1; pane(*sorted((m + g * .06, m + g * .62)), 1.7, 2.36); pane(*sorted((m - g * .55, m - g * .1)), 1.76, 2.34)
    for s in (-1, 1):
        # door seams, handles, steps, a footprint in a ring on each door
        x = s * 1.184; b.tube('rubber', [(x, .95, 3.12), (x, 1.62, 3.12)], .006, '#6b675c', n=6); b.tube('rubber', [(x, .95, 4.12), (x, 1.62, 4.1)], .006, '#6b675c', n=6); b.box('chrome', x - .02, 1.5, 3.2, x + .03, 1.535, 3.42, r=.01, seg=2); [b.box('metal', s * 1.02 - .16, y, 3.3, s * 1.02 + .16, y + .03, 3.95, STEEL_, r=.006) for y in (.4, .62)]
        with b.at(s * 1.187, 1.02, 3.62, yaw=s * math.pi / 2): b.lathe
        with b.at(s * 1.19, 1.03, 3.62, yaw=s * math.pi / 2): b.sign('paw', .34, .34, paw, dots=700, mat='sticker', at=(0, 0, .004))
        # lamps and mirrors
        with b.at(s * .82, .98, 4.42): b.lathe
        for r0, z0, z1, c, m in ((.17, 4.36, 4.47, DARK_, 'paint'), (.145, 4.44, 4.485, '#fff8df', 'chrome')): b.rod(m, (s * .8, .98, z0), (s * .8, .98, z1), r0, c, n=30, bev=.012)
        b.box('gloss', s * 1.06 - .07, .9, 4.34, s * 1.06 + .07, 1.06, 4.46, AMBER_, r=.02, seg=2); b.tube('rubber', [(s * 1.12, 2.3, 4.0), (s * 1.34, 2.34, 4.12), (s * 1.42, 2.24, 4.12), (s * 1.42, 1.8, 4.12), (s * 1.2, 1.74, 4.1)], .018, DARK_, n=8); b.box('plastic', s * 1.42 - .1, 1.84, 4.06, s * 1.42 + .1, 2.22, 4.13, DARK_, r=.03, seg=3); b.box('chrome', s * 1.42 - .08, 1.87, 4.052, s * 1.42 + .08, 2.19, 4.062, r=.006)
        b.box('paint', s * .96 - .24, .46, 2.72, s * .96 + .24, .96, 2.8, DARK_, r=.01); b.skin('paint', lambda t, x, s=s: np.stack([s * .96 + x, .42 + .56 * np.sin(t), 3.35 + .56 * np.cos(t)], -1), (.0, math.pi, 14), (-.235, .235, 2), DARK_); b.rod('chrome', (s * .7, 2.3, 2.34), (s * .7, 2.95, 2.34), .045, n=16); b.box('rubber', s * .24 - .02, 1.72, 4.42, s * .24 + .02, 1.76, 4.46, DARK_, r=.005); b.tube('rubber', [(s * .24, 1.74, 4.43), (s * .02, 1.98, 4.4), (s * -.12, 2.12, 4.36)], .009, DARK_, n=6)
    # grille, bumper, number plate, light bar
    b.box('paint', -.6, .98, 4.36, .6, 1.17, 4.475, DARK_, r=.02, seg=2); [b.box('chrome', -.57, 1.0 + i * .036, 4.47, .57, 1.014 + i * .036, 4.49, r=.004) for i in range(5)]; b.box('paint', -1.2, .4, 4.28, 1.2, .74, 4.6, TEAL_, r=.06, seg=4); b.box('metal', -1.1, .34, 4.3, 1.1, .41, 4.56, STEEL_, r=.02, seg=2)
    b.sign('l_plate', .52, .11, words('B16 LZD', '#17191c', '#f6d94a', weight='Black', fit=.9, tall=.8, round=.12), dots=600, at=(0, .57, 4.606)); b.sign('l_back', .52, .11, words('B16 LZD', '#17191c', '#f6d94a', weight='Black', fit=.9, tall=.8, round=.12), dots=600, at=(0, .74, -4.61), yaw=math.pi)
    b.box('paint', -.72, 2.74, 3.2, .72, 2.8, 3.5, DARK_, r=.015, seg=2); [b.lathe('gloss', [(0, 0)], AMBER_) if False else b.box('gloss', x - .19, 2.8, 3.24, x + .19, 2.94, 3.46, AMBER_, r=.05, seg=4) for x in (-.48, .48)]; b.sign('l_top', .5, .15, words('RECOVERY', '#17191c', '#f7efe0', weight='Black', fit=.92, tall=.6, round=.1), dots=600, at=(0, 2.875, 3.462)); b.box('plastic', -.27, 2.8, 3.26, .27, 2.95, 3.46, '#f7efe0', r=.02, seg=2)
    for s in (-1, 1): b.sign('l_side', 3.9, .19, words('BIG LIZARD RECOVERY', '#f7efe0', None, weight='Black', fit=.98, tall=.92), dots=420, mat='sticker', at=(s * 1.2575, .965, -1.2), yaw=s * math.pi / 2)
def paw(d, w, h, im):
    d.ellipse((2, 2, w - 3, h - 3), fill='#1f6f69'); d.ellipse((w * .06, h * .06, w * .94, h * .94), outline='#f0e7d2', width=int(w * .03)); d.ellipse((w * .34, h * .5, w * .66, h * .8), fill='#f0e7d2')
    for x, y, a in ((.3, .36, -24), (.5, .27, 0), (.7, .36, 24)): c, s = math.cos(math.radians(a)), math.sin(math.radians(a)); d.polygon([(w * x + (u * c - v * s) * w, h * y + (u * s + v * c) * h) for u, v in ((0, -.13), (.06, .02), (.045, .16), (-.045, .16), (-.06, .02))], fill='#f0e7d2')
def ramp(b):
    b.box('metal', -1.1, -.055, -2.3, 1.1, 0, 0, '#8b949b', r=.008); [b.box('metal', -1.06, 0, -2.2 + i * .14, 1.06, .014, -2.17 + i * .14, STEEL_, r=.004) for i in range(16)]; [b.box('gloss', s * 1.1 - .035, -.08, -2.3, s * 1.1 + .035, .07, 0, TEAL_, r=.012, seg=2) for s in (-1, 1)]; [b.box('gloss', s * 1.0 - .05, .0, -2.29, s * 1.0 + .05, .016, -.02, AMBER_, r=.002) for s in (-1, 1)]
def wheel(b):
    """a tyre with blocks round it, a steel rim with ten nuts"""
    with b.at(roll=math.pi / 2):
        b.lathe('rubber', [(.3, -.165), (.38, -.18), (.45, -.17), (.475, -.14), (.48, -.05), (.48, .05), (.475, .14), (.45, .17), (.38, .18), (.3, .165)], '#1c1e21', 48, sharp=9); [b.lathe('metal', [(0, s * .06), (.12, s * .075), (.2, s * .11), (.27, s * .165), (.305, s * .175), (.31, s * .15)][::s], STEEL_, 36, sharp=9) for s in (1, -1)]; [b.rod('paint', (0, s * .05, 0), (0, s * .17, 0), .085, TEAL_, n=20, bev=.012) for s in (-1, 1)]
        if not b.far:
            for k in range(40): a = k / 40 * 2 * math.pi; [b.box_at(a, y) if False else b.bar('rubber', (.474 * math.cos(a + o), y0, .474 * math.sin(a + o)), (.474 * math.cos(a + o + .03), y1, .474 * math.sin(a + o + .03)), .045, .026, '#1c1e21', r=.004, up=(math.cos(a), 0, math.sin(a))) for y0, y1, o in ((-.16, -.06, 0), (-.045, .045, .07), (.06, .16, 0))]
            [b.rod('chrome', (.155 * math.cos(a), s * .08, .155 * math.sin(a)), (.155 * math.cos(a), s * .125, .155 * math.sin(a)), .015, n=6) for a in np.arange(10) / 10 * 2 * math.pi for s in (-1, 1)]
def dart(b):
    with b.at(pitch=math.pi / 2): b.lathe('chrome', [(0, .16), (.0025, .155), (.006, .05), (.0085, .03)][::-1], '#ffffff', 10); b.lathe('gloss', [(0, -.15), (.026, -.15), (.03, -.142), (.03, .02), (.02, .034), (0, .036)], '#eef4f5', 24); b.lathe('gloss', [(.0308, -.11), (.0308, -.03)], '#39b9cf', 24)
    if b.far: b.rod('plastic', (0, 0, -.3), (0, 0, -.13), .08, '#ff4f8b', r1=.02, n=8); return
    r = np.random.default_rng(5); [b.tube('fleece' if 'fleece' in MATS else 'rubber', [(0, 0, -.13), (math.cos(a) * w * .5, math.sin(a) * w * .5, -.2), (math.cos(a) * w, math.sin(a) * w, -.31)], (.006, .004, .001), '#ff4f8b', n=5, smooth=3) for a, w in zip(r.uniform(0, 6.28, 90), r.uniform(.02, .095, 90))]
def gun(b):
    """a long dart rifle: walnut stock, a fat barrel, a sight, an air bottle under it. The hand's grip is at 0 and it points along z"""
    r = lambda m, y, z0, z1, k, c, n=22, **q: b.rod(m, (0, y, z0), (0, y, z1), k, c, n=n, **q)
    P = [(-.40, .075, .018), (-.38, .08, .021), (-.24, .058, .022), (-.12, .036, .02), (-.02, .034, .02), (.1, .036, .022), (.34, .03, .02), (.36, .02, .014)]
    a = np.arange(20) / 20 * 2 * math.pi; pw = lambda v: np.sign(v) * np.abs(v) ** .75; yc = [-.055, -.05, -.022, .012, .03, .034, .036, .038]; b.sheet('walnut', np.array([[(w * pw(math.cos(t)), y + h * .62 * pw(math.sin(t)), z) for t in a] for (z, h, w), y in zip(P, yc)]), '#c79a6c', around=True, closed=(True, True), mid=True)
    b.box('rubber', -.022, -.105, -.418, .022, .002, -.398, DARK_, r=.008, seg=2); r('metal', .072, .0, .82, .0165, '#3a3f45'); r('metal', .072, .8, .86, .022, '#2b2f34', bev=.004); r('metal', .072, -.13, .06, .023, '#3a3f45', bev=.004); r('gloss', .02, .3, .62, .021, '#d43c2c', bev=.01); r('chrome', .02, .62, .65, .01, '#ffffff'); r('paint', .128, -.1, .16, .019, '#1d2024', bev=.003); r('paint', .128, .14, .2, .026, '#1d2024', bev=.004); r('paint', .128, -.15, -.09, .023, '#1d2024', bev=.004); r('chrome', .128, .1995, .201, .021, '#4a6f86')
    [b.box('metal', -.008, .09, z, .008, .115, z + .025, '#2b2f34', r=.002) for z in (-.06, .1)]; b.tube('metal', [(0, .0, .05), (0, -.03, .045), (0, -.035, .01), (0, -.005, -.02)], .004, '#2b2f34', n=7); b.rod('chrome', (.02, .08, -.05), (.055, .065, -.06), .006, n=10); b.rod('chrome', (.055, .065, -.06), (.066, .06, -.062), .011, n=12)
    b.bar('walnut', (0, .02, -.01), (0, -.075, -.055), .034, .04, '#c79a6c', r=.012, seg=3)
def machine():
    pictures(False); PRINTS.__init__(); done = {}
    for name, f in (('lorry', lorry), ('lorry_ramp', ramp), ('lorry_wheel', wheel), ('dart', dart), ('held~dartgun', gun)):
        t = time.time(); q = []
        for far in (False, True): b = Build(far); b.r = np.random.default_rng(3); f(b); q.append(finish(b, floor=name == 'lorry'))
        done[name] = q; print(name, sum(len(m['i']) for m in q[0].values()), sum(len(m['i']) for m in q[1].values()), round(time.time() - t, 1), 's')
    k = np.asarray(PRINTS.im).copy(); k[k[..., 3] == 0] = (255, 255, 255, 0); h = int(PRINTS.y + PRINTS.h) + 4; H = 256; 
    while H < h: H *= 2
    s = PRINTS.im.size[1] / H
    for q in done.values():
        for m in q:
            for w in ('print', 'sticker'):
                if w in m: m[w]['uv'] = m[w]['uv'] * (1, s)
    Image.fromarray(k[:H]).save(f'{PICS}/x_lizard.webp', quality=90, method=6); pickle.dump(done, open(PARTS('lorry'), 'wb'))

if __name__ == '__main__':
    a = sys.argv[1:] or ['rex', 'lorry']; import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); surface('x_hide', 1, 1, tex='x_hide', nrm='x_hide_n', rgh='x_hide_r', bump=.9); surface('x_wet', 1, .22, tex='f_white')
    if 'scales' in a or 'rex' in a: pictures_of()
    if 'rex' in a: animal()
    if 'lorry' in a: machine()
    P = PACK
    for o in pickle.load(open(PARTS('rex'), 'rb')):
        P.materials[o['mat']] = MATS[o['mat']]['d']; k = P.mesh('lizard', o['mat'], o); P.meshes[k].update(bi=P.put(o['ix'].astype('u1')), bw=P.put(o['w'].astype('u1'))); P.item('lizard', k)
    fitkit.OWN.update(m for m in MATS if not m.startswith('x_') and m not in ('print', 'sticker'))
    for name, q in pickle.load(open(PARTS('lorry'), 'rb')).items():
        for d in q:
            for m in ('print', 'sticker'):
                if m in d: MATS['x_l' + m] = dict(size=1, d=dict(MATS[m]['d'], tex='x_lizard')); d['x_l' + m] = d.pop(m)
        print(name, *write(name, 0, *q))
    P.save('lizard')
