"""A Tyrannosaurus with a taste for climbing gyms, and the lorry that comes to take it home.
The body is one skin over a skeleton. BONES is the pose it is modelled in; src/character/rexRig.ts
holds the same numbers and does the bending."""
from kit import *
MOSS, LEAF, DARK, CREAM, RUST = hexc(0x4c7d58), hexc(0x79a760), hexc(0x27493f), hexc(0xf0dfae), hexc(0xd9793a)
GUM, THROAT, TONGUE, CLAW, TOOTH, AMBER, INK = hexc(0xc25a62), hexc(0x5b1f2c), hexc(0xec8f97), hexc(0x36302c), hexc(0xfbf3dc), hexc(0xffc13a), hexc(0x15120f)
# where each bone starts, in the pose the model is made in
BONES = [('hips', (0, 1.80, 0)), ('chest', (0, 1.92, .72)), ('neck', (0, 2.12, 1.25)), ('nape', (0, 2.46, 1.58)), ('head', (0, 2.76, 1.86)), ('jaw', (0, 2.60, 1.98)), ('tongue', (0, 2.50, 2.16)),
         ('tail1', (0, 1.80, -.55)), ('tail2', (0, 1.82, -1.05)), ('tail3', (0, 1.86, -1.55)), ('tail4', (0, 1.91, -2.05)), ('tail5', (0, 1.96, -2.5)), ('tail6', (0, 2.0, -2.95))]
for s, k in ((-1, 'L'), (1, 'R')): BONES += [(f'thigh{k}', (s * .36, 1.70, .02)), (f'shin{k}', (s * .42, 1.10, .42)), (f'shank{k}', (s * .42, .52, -.12)), (f'foot{k}', (s * .42, .13, .16)), (f'arm{k}', (s * .33, 1.78, 1.12)), (f'hand{k}', (s * .43, 1.55, 1.12)), (f'lid{k}', (s * .235, 2.955, 2.2))]
HEAD, PIVOT = 1.2, np.array((0, 2.72, 1.86))
N = {n: i for i, (n, _) in enumerate(BONES)}; AT = {n: np.array(p, float) for n, p in BONES}
SPINE = [(0, 2.03, -3.45), AT['tail6'], AT['tail5'], AT['tail4'], AT['tail3'], AT['tail2'], AT['tail1'], AT['hips'], AT['chest'], AT['neck'], AT['nape'], AT['head'], (0, 2.8, 2.5)]
ORDER = ['tail6', 'tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'hips', 'chest', 'neck', 'nape', 'head']   # which bone each stretch of the spine belongs to, from the tip of the tail

def along(p):
    """how far along the backbone each point is, and how far above it"""
    q = np.array(SPINE, float); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); best = np.full(len(p), 1e9); t = np.zeros(len(p)); y = np.zeros(len(p))
    for i in range(len(q) - 1):
        d = q[i + 1] - q[i]; k = np.clip(((p - q[i]) @ d) / (d @ d), 0, 1); c = q[i] + k[:, None] * d; e = np.linalg.norm(p - c, axis=1); w = e < best; best[w] = e[w]; t[w] = (L[i] + k * np.linalg.norm(d))[w]; y[w] = (p - c)[:, 1][w]
    return t, y, L
def body():
    b = [(B((0, 1.80, -.02), (.47, .54, .60), MOSS), 'spine'), (B((0, 1.70, .42), (.47, .54, .56), MOSS), 'spine'), (B((0, 1.86, .86), (.42, .49, .48), MOSS), 'spine'), (limb((0, 2.0, 1.02), (0, 2.42, 1.52), .39, .32, MOSS), 'spine'), (limb((0, 2.38, 1.5), (0, 2.74, 1.82), .32, .3, MOSS), 'spine')]
    # a row of blunt plates down the back, from behind the bend of the neck (on it they would bunch up when the head lifts)
    for i in range(6, 17):
        z = 1.35 - i * .24; q = np.array(SPINE, float)[::-1]; yy = np.interp(z, q[::-1, 2], q[::-1, 1]); r = np.interp(z, [-3.4, -2.6, -2, -1.4, -.85, -.35, .9, 1.35], [.04, .13, .205, .29, .37, .5, .49, .39]); b.append((B((0, yy + r + .005, z), (.03, .045 + .02 * min(1, r * 3), .07), DARK, rot=(-.35, 0, 0)), 'spine'))
    tail = [((0, 1.8, -.35), .44), ((0, 1.81, -.85), .37), ((0, 1.84, -1.4), .29), ((0, 1.89, -2.0), .205), ((0, 1.95, -2.6), .13), ((0, 2.0, -3.1), .075), ((0, 2.03, -3.45), .035)]
    b += [(limb(p, q, r, e, MOSS), 'spine') for (p, r), (q, e) in zip(tail, tail[1:])]
    # the skull: big, square at the back, with a heavy brow and a blunt, slightly smiling muzzle
    b += [(B((0, 2.9, 1.98), (.34, .27, .32), MOSS), 'spine'), (B((0, 2.87, 2.4), (.255, .215, .44), MOSS), 'spine'), (B((0, 2.845, 2.79), (.23, .185, .235), MOSS), 'spine'), (B((0, 3.0, 2.55), (.11, .1, .36), MOSS), 'spine')]
    for s in (-1, 1):
        b += [(B((s * .25, 2.735, 1.99), (.13, .22, .21), MOSS), 'spine'), (B((s * .235, 3.095, 2.2), (.07, .058, .185), RUST, rot=(.2, s * .22, 0)), 'spine'), (B((s * .245, 2.8, 2.36), (.05, .05, .2), MOSS), 'spine'), (B((s * .105, 2.965, 2.88), (.06, .05, .085), MOSS), 'spine')]
        k = 'L' if s < 0 else 'R'
        b += [(B((s * .33, 1.5, .13), (.25, .5, .43), MOSS, rot=(-.5, 0, 0)), 'thigh' + k), (limb((s * .36, 1.62, .1), (s * .42, 1.12, .4), .3, .19, MOSS), 'thigh' + k), (limb((s * .42, 1.12, .4), (s * .42, .55, -.1), .19, .122, MOSS), 'shin' + k), (B((s * .42, .92, .2), (.15, .24, .2), MOSS, rot=(-.7, 0, 0)), 'shin' + k)]
        b += [(limb((s * .42, .54, -.11), (s * .42, .15, .14), .12, .11, MOSS), 'shank' + k), (B((s * .42, .115, .2), (.15, .095, .16), MOSS), 'foot' + k)] + [(limb((s * .42 + x * .5, .1, .22), (s * .42 + x * 1.75, .068, .46 - abs(x) * .6), .09, .074, MOSS), 'foot' + k) for x in (-.12, 0, .12)] + [(limb((s * .42 - s * .06, .16, .06), (s * .42 - s * .13, .07, -.04), .045, .036, MOSS), 'foot' + k)]
        b += [(limb((s * .33, 1.78, 1.12), (s * .43, 1.56, 1.11), .092, .066, MOSS), 'arm' + k), (limb((s * .43, 1.555, 1.12), (s * .40, 1.47, 1.3), .062, .05, MOSS), 'hand' + k)] + [(limb((s * .40, 1.47, 1.3), (s * .40 + x, 1.41, 1.385), .034, .026, MOSS), 'hand' + k) for x in (-.04, .04)]
    return b
def weights(p, blobs, ob=None):
    """up to four bones for each point: the backbone shares out smoothly along its length, the legs and arms join it where they leave the body"""
    t, _, L = along(p); W = np.zeros((len(p), len(BONES))); groups = {}
    for b, g in blobs: d = b.dist(p); groups[g] = np.minimum(groups.get(g, 1e9), d)
    ks = list(groups); D = np.stack([groups[k] for k in ks], 1); e = np.exp(-(D - D.min(1, keepdims=True)) / .055); e /= e.sum(1, keepdims=True)
    for j, k in enumerate(ks):
        if k != 'spine': W[:, N[k]] += e[:, j]; continue
        for i, bone in enumerate(ORDER):
            up = np.ones(len(p)) if i == 0 else np.clip((t - L[i]) / (.18 if bone in ('head',) else .42) + .5, 0, 1); dn = np.zeros(len(p)) if i == len(ORDER) - 1 else np.clip((t - L[i + 1]) / (.18 if ORDER[i + 1] == 'head' else .42) + .5, 0, 1)
            f = lambda x: x * x * (3 - 2 * x); W[:, N[bone]] += e[:, j] * np.maximum(f(up) - f(dn), 0)
    if ob is not None:
        # the neck bends the most, and the inside of a bend is near two bits of backbone at once: share it out over the skin so it creases softly
        ed = np.empty(len(ob.data.edges) * 2, int); ob.data.edges.foreach_get('vertices', ed); a, b = ed.reshape(-1, 2).T; deg = np.bincount(np.r_[a, b], minlength=len(p))[:, None]; g = lambda x: np.clip(x, 0, 1)
        head = L[ORDER.index('head')]; k = (g((t - L[ORDER.index('chest')] + .1) / .4) * g((head + .16 - t) / .14))[:, None]
        for _ in range(170): s = np.zeros_like(W); np.add.at(s, a, W[b]); np.add.at(s, b, W[a]); W = W * (1 - .7 * k) + s / deg * .7 * k
    return pack(W)
def pack(W):
    ix = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, ix, 1); w /= w.sum(1, keepdims=True); q = np.round(w * 255); q[:, 0] += 255 - q.sum(1); return ix, q
def whole(n, bone): W = np.zeros((n, len(BONES))); W[:, N[bone]] = 1; return pack(W)
def nrm(ob): a = np.empty(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('normal', a); return a.reshape(-1, 3)[:, [0, 2, 1]]
def step(x, a, b): k = np.clip((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k)
def noise3(p, k, s=0): return np.array([noise.noise(Vector(q * k) + Vector((s, s * 2.1, -s))) for q in p])

def hide(p, n):
    """moss green, darker along the back, cream underneath, with stripes that fade out down the sides"""
    t, y, L = along(p); c = np.tile(np.array(LEAF), (len(p), 1)); mix = lambda c, col, k: c * (1 - k[:, None]) + np.array(col) * k[:, None]; w = noise3(p, 3.2) * .5 + noise3(p, 8, 3) * .25; r = np.interp(t, [0, .5, 1.2, 2.4, 3.4, 5, 6.5], [.03, .07, .14, .3, .5, .45, .3]); h = y / r
    leg = (np.abs(p[:, 0]) > .2) & (p[:, 1] < 1.45); c = mix(c, MOSS, step(h + w * .7, -.15, .7) * ~leg); c = mix(c, MOSS, leg * step(np.abs(p[:, 0]) + w * .1, .34, .52))
    st = step(np.sin(t * 13.5 + w * 2.4 + np.abs(p[:, 0]) * 1.2), .25, .62) * step(h + w * .5, .05, .5) * (p[:, 2] < 1.98) * ~leg; c = mix(c, DARK, st * .85)
    st = step(np.sin(p[:, 1] * 17 + p[:, 2] * 5 + w * 3), .45, .75) * step(np.abs(p[:, 0]), .4, .5) * (p[:, 1] > .75) * leg; c = mix(c, DARK, st * .7)
    low = step(-n[:, 1] + w * .35, .12, .5) * step(-h, -.05, .35) * ~leg; low = np.maximum(low, step(-n[:, 1], .2, .6) * leg * (p[:, 1] > 1.2) * .6); c = mix(c, CREAM, low)
    head = p[:, 2] > 1.95; brow = np.minimum(*[B((s * .235, 3.11, 2.2), (.075, .062, .19), RUST, rot=(.2, s * .22, 0)).dist(p) for s in (-1, 1)]); c = mix(c, RUST, step(-brow, -.03, .0)); c = mix(c, RUST, head * step(np.sin(p[:, 2] * 38), .1, .5) * step(-np.abs(p[:, 0]), -.075, -.03) * step(p[:, 1], 3.02, 3.05) * .8); c = mix(c, CREAM, head * step(-p[:, 1] - np.abs(p[:, 2] - 2.4) * .06, -2.80, -2.725) * step(np.abs(n[:, 1]), .95, .7))
    c = mix(c, GUM, (p[:, 2] > 2.02) * (n[:, 1] < -.35) * (p[:, 1] < 2.76) * (np.abs(p[:, 0]) < .2) * 1.); c = mix(c, THROAT, (p[:, 2] > 2.0) * (p[:, 2] < 2.2) * (n[:, 1] < -.1) * (p[:, 1] < 2.72) * (np.abs(p[:, 0]) < .17) * 1.)
    for s in (-1, 1): c = mix(c, INK, step(-np.linalg.norm(p - np.array((s * .125, 2.935, 2.985)), axis=1), -.034, -.02)); c = mix(c, DARK, step(-np.linalg.norm((p - np.array((s * .25, 2.955, 2.2))) / np.array((1, 1, 1.25)), axis=1), -.125, -.085))
    return mix(c, DARK, (p[:, 1] < .14) * step(-p[:, 1], -.12, -.04) * .5) * (1 + .07 * noise3(p, 26, 5))[:, None]

def rex():
    import time; t0 = time.time(); blobs = body(); cell = lambda p, k: np.array([noise.voronoi(Vector(q * k))[0][0] for q in p])
    cut = [Slab((0, 2.52, 2.62), (.4, .165, .66), GUM, r=.05, rot=(-.03, 0, 0)), B((0, 2.66, 2.12), (.17, .09, .2), GUM)] + [B((s * .275, 2.958, 2.215), (.078, .078, .085), INK) for s in (-1, 1)] + [B((s * .125, 2.935, 3.0), (.022, .018, .04), INK) for s in (-1, 1)]
    # leathery: small pebbles all over, bigger along the flanks, and a few folds at the neck
    def leather(p): return -.011 * np.sqrt(np.clip(1 - (cell(p, 9.5) / .62) ** 2, 0, 1)) * step(p[:, 1], .5, .9) * (1 - .55 * step(p[:, 2], 1.7, 1.95))
    ob = sculpt([b for b, _ in blobs], .0225, .045, cut, leather); print('sculpted', round(time.time() - t0), len(ob.data.vertices)); lo = lighter(ob, 15000); p = verts(lo); parts = [(lo, hide(p, nrm(lo)), weights(p, blobs, lo))]
    # the bottom jaw, a separate piece on its own hinge
    j = [B((0, 2.50, 2.10), (.2, .1, .2), CREAM), limb((0, 2.485, 2.12), (0, 2.30, 2.78), .17, .125, CREAM), B((0, 2.33, 2.72), (.165, .085, .17), CREAM)] + [B((s * .165, 2.56, 2.06), (.08, .13, .13), LEAF) for s in (-1, 1)] + [limb((s * .13, 2.52, 2.12), (s * .1, 2.35, 2.78), .07, .055, CREAM) for s in (-1, 1)]
    jo = sculpt(j, .015, .03, [Slab((0, 2.56, 2.5), (.115, .13, .5), GUM, r=.05, rot=(.27, 0, 0))]); jl = lighter(jo, 2600); p = verts(jl); n = nrm(jl); c = np.where((step(p[:, 1] - (2.455 - (p[:, 2] - 2.1) * .27), .0, .06) > .5)[:, None], np.array(LEAF), np.array(CREAM)); inside = (np.abs(p[:, 0]) < .125) & (n[:, 1] > .1) & (p[:, 2] < 2.8); c = np.where(inside[:, None], np.array(GUM), c)
    parts.append((jl, c, whole(len(p), 'jaw')))
    # teeth, claws, tongue, eyes and eyelids
    def bits(kit, bone): 
        for o, k in kit.parts: v = verts(o); parts.append((o, k(v) if callable(k) else np.tile(np.array(k, float), (len(v), 1)), whole(len(v), bone)))
    up, dn = Kit(), Kit(); jy = lambda z: 2.555 - (z - 2.1) * .268
    for s in (-1, 1):
        for i, (x, z) in enumerate([(.045, 3.0), (.115, 2.965), (.165, 2.885), (.195, 2.78), (.21, 2.665), (.222, 2.55), (.23, 2.435), (.236, 2.325)]): L = [.075, .1, .115, .12, .1, .11, .085, .06][i]; up.rod((s * x, 2.715, z), (s * x * .97, 2.70 - L, z + .012), .029, TOOTH, r1=.004, n=8)
    for s in (-1, 1):  # all of one jaw, then all of the other: Blender joins things in the order they were made
        for i, (x, z) in enumerate([(.04, 2.86), (.095, 2.82), (.13, 2.73), (.142, 2.62), (.15, 2.51), (.158, 2.4), (.165, 2.29)]): L = [.06, .08, .085, .075, .08, .065, .05][i]; dn.rod((s * x, jy(z) - .035, z), (s * x, jy(z) + L, z + .02), .023, TOOTH, r1=.004, n=8)
    bits(up, 'head'); bits(dn, 'jaw')
    to = sculpt([limb((0, 2.475, 2.1), (0, 2.40, 2.42), .085, .08, TONGUE), limb((0, 2.40, 2.42), (0, 2.335, 2.66), .08, .06, TONGUE)], .016, .02, [limb((0, 2.56, 2.1), (0, 2.415, 2.68), .018, .014, TONGUE)]); tl = lighter(to, 420); p = verts(tl); parts.append((tl, paint(tl, [B((0, 2.4, 2.4), .1, TONGUE)]), whole(len(p), 'tongue')))
    for s, k in ((-1, 'L'), (1, 'R')):
        E = np.array((s * .235, 2.955, 2.2)); f = np.array((s * .86, .06, .5)); f /= np.linalg.norm(f); ball = lighter(sculpt([B(E, .083, AMBER)], .008, .004), 700); p = verts(ball); q = p - E; q /= np.linalg.norm(q, axis=1)[:, None]; side = np.array((-f[2], 0, f[0])) / np.hypot(f[0], f[2]); a, b, g = q @ side, q[:, 1], q @ f
        c = np.where((g > .5)[:, None], np.array(AMBER), np.array(hexc(0xf6ead0))); c = np.where(((g > .5) & (g < .66))[:, None], np.array(RUST) * .7, c); c = np.where(((g > .5) & (np.abs(a) < .17 - np.abs(b) * .12))[:, None], np.array(INK), c); c = np.where((np.linalg.norm(np.stack([a - .2, b - .34], 1), axis=1) < .13)[:, None] & (g > .4)[:, None], 1., c); parts.append((ball, c, whole(len(p), 'head')))
        # a lid that sits up under the brow and comes down over the eye
        lid = sculpt([B(E, .096, MOSS)], .008, .003, [B(E, .0865, MOSS), Slab(E + np.array((s * .16, -.02, 0)), (.16, .12, .2), MOSS, r=.004, rot=(0, 0, s * .35))]); ll = lighter(lid, 420); parts.append((ll, np.tile(np.array(MOSS) * .9, (len(ll.data.vertices), 1)), whole(len(ll.data.vertices), 'lid' + k)))
        ft, hd = Kit(), Kit()
        for x in (-.12, 0, .12): ft.rod((s * .42 + x * 1.72, .075, .45 - abs(x) * .6), (s * .42 + x * 2.05, .022, .60 - abs(x) * .55), .047, CLAW, r1=.006, n=10)
        for x in (-.04, .04): hd.rod((s * .40 + x, 1.412, 1.38), (s * .40 + x * 1.2, 1.335, 1.42), .024, CLAW, r1=.004, n=8)
        bits(ft, 'foot' + k); bits(hd, 'hand' + k)
    # and all of it a size up from the back of the skull forwards: it's a big head
    for o, _, (ix, w) in parts:
        k = (w * np.isin(ix, [N[b] for b in ('head', 'jaw', 'tongue', 'lidL', 'lidR')])).sum(1) / 255; p = verts(o); q = PIVOT + (p - PIVOT) * (1 + (HEAD - 1) * k[:, None]); o.data.vertices.foreach_set('co', q[:, [0, 2, 1]].ravel())
    obs = [o for o, _, _ in parts]; ao = np.concatenate([np.ones(0)] + [occlusion(o, .5, 40, floor=0, others=[q for q in obs if q is not o] if len(o.data.vertices) > 300 else [obs[0]]) for o in obs]); print('shaded', round(time.time() - t0))
    want = np.concatenate([verts(o) for o in obs]); c = np.concatenate([k for _, k, _ in parts]); w = [np.concatenate([q[i] for _, _, q in parts]) for i in (0, 1)]
    # joining keeps each part's own shading, and its points in order
    ob = join(obs); assert np.abs(verts(ob) - want).max() < 1e-4, 'the parts were joined in another order'; export('rex', ob, c, ao, .5, sharp=1.2, skin=w)
def lorry():
    """the recovery lorry: a long flat bed behind a cab, facing z. The ramp, wheels and lettering are separate."""
    CAB, BAND, STEEL, DARKS, GLASS, TYRE, AMB, WOOD = hexc(0xf2ead6), hexc(0x2f7d74), hexc(0x9aa3aa), hexc(0x2c3138), hexc(0x24384a), hexc(0x1d1f22), hexc(0xffa31f), hexc(0xa9794a)
    k = Kit()
    for s in (-1, 1): k.box(s * .42 - .07, .56, -4.5, s * .42 + .07, .82, 4.0, DARKS)                     # chassis
    k.box(-1.22, .82, -4.6, 1.22, .92, 2.25, DARKS)
    for i in range(12): k.box(-1.16, .92, -4.56 + i * .565, 1.16, .955, -4.56 + i * .565 + .53, WOOD if i % 2 else np.array(WOOD) * .9, ease=.008)
    for s in (-1, 1):
        k.box(s * 1.22 - .035, .78, -4.6, s * 1.22 + .035, 1.06, 2.25, BAND, ease=.012); k.box(s * 1.262 - .004, .86, -4.5, s * 1.262 + .004, .9, 2.2, AMB, ease=0)
        for z in (-3.6, -2.4, 0, 1.2): k.box(s * 1.16 - .05, .62, z - .05, s * 1.16 + .05, .8, z + .05, STEEL)
        k.box(s * 1.05 - .2, .3, -4.66, s * 1.05 + .2, .5, -4.6, DARKS); k.box(s * 1.05 - .17, .52, -4.67, s * 1.05 + .17, .64, -4.6, hexc(0xd63a2c), ease=.01)
        k.tube([(s * 1.16, .95, 2.18), (s * 1.16, 2.35, 2.18), (s * .95, 2.52, 2.18), (0, 2.52, 2.18)], .045, BAND)  # headboard
    for x in (-.8, -.4, 0, .4, .8): k.rod((x, .95, 2.18), (x, 2.5, 2.18), .022, STEEL)
    k.rod((-.42, 1.18, 1.9), (.42, 1.18, 1.9), .16, hexc(0xd8c08a)); [k.rod((s * .42, 1.18, 1.9), (s * .47, 1.18, 1.9), .25, BAND) for s in (-1, 1)]; k.box(-.5, .95, 1.75, .5, 1.05, 2.05, DARKS)  # the winch
    # the cab
    k.box(-1.18, .72, 2.4, 1.18, 1.62, 4.42, CAB, ease=.12, seg=4); k.box(-1.12, 1.45, 2.42, 1.12, 2.62, 4.18, CAB, ease=.16, seg=4); k.box(-1.195, 1.2, 2.5, 1.195, 1.42, 4.3, BAND, ease=.02); k.box(-1.1, 1.2, 4.25, 1.1, 1.42, 4.435, BAND, ease=.02)
    k.box(-1.0, 1.68, 4.08, 1.0, 2.36, 4.2, GLASS, ease=.05); k.box(-.03, 1.66, 4.1, .03, 2.38, 4.215, CAB, ease=.01)
    for s in (-1, 1):
        k.box(s * 1.12 - .02, 1.7, 3.2, s * 1.12 + .025, 2.32, 4.0, GLASS, ease=.04); k.box(s * 1.12 - .02, 1.78, 2.6, s * 1.12 + .025, 2.3, 3.05, GLASS, ease=.04); k.box(s * 1.2 - .01, 1.48, 3.18, s * 1.2 + .012, 1.52, 3.4, DARKS)
        k.rod((s * .82, 1.02, 4.4), (s * .82, 1.02, 4.47), .16, STEEL); k.rod((s * .82, 1.02, 4.45), (s * .82, 1.02, 4.485), .13, hexc(0xfff6cf)); k.box(s * 1.08 - .06, 1.0, 4.36, s * 1.08 + .06, 1.12, 4.45, AMB, ease=.02)
        k.tube([(s * 1.15, 2.2, 4.02), (s * 1.4, 2.24, 4.1)], .02, DARKS); k.box(s * 1.42 - .08, 1.86, 4.06, s * 1.42 + .08, 2.28, 4.12, DARKS, ease=.02); k.rod((s * .3, 2.62, 3.35), (s * .3, 2.8, 3.35), .1, AMB, r1=.085)
        k.box(s * .95 - .27, .5, 2.75, s * .95 + .27, .86, 3.95, DARKS, ease=.05)
        # a footprint on each door: three toes and a heel, in a ring
        for (y, z, r) in [(1.0, 3.3, .05), (1.09, 3.24, .036), (1.12, 3.3, .038), (1.09, 3.36, .036)]: k.rod((s * 1.178, y, z), (s * 1.196, y, z), r, BAND, n=14)
    k.box(-.62, 2.6, 3.2, .62, 2.66, 3.5, DARKS); k.box(-.7, .92, 4.4, .7, 1.12, 4.46, DARKS, ease=.03); k.box(-1.2, .42, 4.3, 1.2, .72, 4.56, BAND, ease=.05, seg=3)
    for i in range(3): k.box(-.62, .95 + i * .055, 4.45, .62, .97 + i * .055, 4.475, STEEL, ease=0)
    k.done('lorry', .5, floor=0, dark=.5)
    k = Kit(); k.box(-1.1, -.06, -2.3, 1.1, 0, 0, hexc(0x8b949b), ease=.01); [k.box(-1.1, 0, -2.2 + i * .28, 1.1, .02, -2.14 + i * .28, DARKS, ease=0) for i in range(8)]; [k.box(s * 1.1 - .04, -.08, -2.3, s * 1.1 + .04, .06, 0, BAND, ease=.01) for s in (-1, 1)]; k.done('lorry_ramp', .3)
    k = Kit(); k.rod((-.17, 0, 0), (.17, 0, 0), .48, TYRE, n=28, ease=.05); [k.rod((s * .16, 0, 0), (s * .185, 0, 0), .28, STEEL, n=20, ease=.01) for s in (-1, 1)]; [k.rod((s * .18, 0, 0), (s * .2, 0, 0), .11, BAND, n=14) for s in (-1, 1)]; k.done('lorry_wheel', .2)
    # the lettering along each side
    k = Kit()
    for s in (-1, 1):
        bpy.ops.object.text_add(); t = bpy.context.object; t.data.body = 'BIG LIZARD RECOVERY'; t.data.align_x = 'CENTER'; t.data.size = .27; t.data.extrude = .004; t.data.offset = .008; t.data.resolution_u = 2; t.rotation_euler = (math.pi / 2, 0, s * math.pi / 2); t.location = P(s * 1.263, .93, -1.2); bpy.ops.object.convert(target='MESH'); o = bpy.context.object; active(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); k.add(o, CAB)
    k.done('lorry_name', .05)
    # a tranquilliser dart, with a tuft big enough to see from up here
    k = Kit(); k.rod((0, 0, .02), (0, 0, .15), .008, STEEL, r1=.002, n=8); k.rod((0, 0, -.14), (0, 0, .03), .032, hexc(0xf5f7f8), n=12, ease=.006); k.rod((0, 0, -.1), (0, 0, -.02), .034, hexc(0x49c4d8), n=12); k.rod((0, 0, -.32), (0, 0, -.13), .095, hexc(0xff4f8b), r1=.02, n=12); k.done('dart', .1)

def build(part=None):
    if part != 'lorry': reset(); rex()
    if part != 'rex': reset(); lorry()
    save('rex', part is not None)
