"""The iPhone game's big nights: the bands' guitars and drums, stage lights, speakers, banners, a podium, and what a film crew carries.
Run with:  GYM_CLOTHS=<folder of Poly Haven surfaces> python blender/gig.py          (makes ios/Data/gig.gym)
Things called held~ go in somebody's hand: their middle is where the hand is, in the same places as the browser game's. Everything else
stands on the floor round its own middle with its front towards +z."""
import multiprocessing as mp, time
import fitkit, kit, guitars
from fitkit import *
from kit import hexc
Prints.SIZE, Prints.TALL = 2048, 3072; fitkit.PRINTS.__init__(); PRINTS = fitkit.PRINTS
MAKE = {}
def thing(name):
    def f(g): MAKE[name] = g; return g
    return f
def ring(b, mat, x, y, z, R, r, c='#ffffff', n=44, m=8, ax=((1, 0, 0), (0, 0, 1))): n = n if not b.far else 14; a = np.arange(n) / n * 6.2832; u, v = np.array(ax, float); b.tube(mat, np.array([x, y, z]) + R * (np.cos(a)[:, None] * u + np.sin(a)[:, None] * v), r, c, n=m, smooth=1, closed=True)

# ---------------------------------------------------------------- guitars: one of each shape, taken from guitars.py and given proper surfaces
AXES = [('solid', 0x1c1d21, 0xefe6d2), ('bass', 0x2f5f6b, 0xefe6d2), ('semi', 0xc98a3a, 0xefe6d2), ('bass', 0x7a2a1c, 0xefe6d2), ('offset', 0xefe9dc, 0x8a2a24), ('single', 0xd08a2c, 0xefe6d2), ('semi', 0xa81e22, 0xefe6d2), ('solid', 0xefe9dc, 0x8a2a24)]
WOODS = [(guitars.ROSE, 'walnut', (.62, .5, .42)), (guitars.MAPLE, 'maple', (1.02, .86, .62)), (guitars.MAHOG, 'walnut', (1.15, .7, .5)), (kit.hexc(0x4a1a12), 'gloss', None)]
HARD = [(guitars.CHR, 'chrome', '#f4f4f2'), (guitars.GOLD, 'chrome', '#f0cf86'), (hexc(0xb4b9be), 'chrome', '#dfe2e4'), (hexc(0xb9bec3), 'chrome', '#dfe2e4'), (hexc(0xaeb2b6), 'metal', '#c4c8cb'), (hexc(0x9a9ea3), 'metal', '#a5a9ad'), (hexc(0xd9d6cf), 'chrome', '#ffffff'), (hexc(0xc7b48e), 'chrome', '#e6cf9f')]
CAUGHT = []
def catch(s, name, *a, sharp=.62, **k):
    """instead of being joined up and saved, each piece of the guitar is kept with its own colours"""
    out = []
    for o, c in s.parts:
        me = o.data; me.set_sharp_from_angle(angle=.62); me.calc_loop_triangles(); p = kit.verts(o); cn = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)[:, [0, 2, 1]]
        vi = np.array([l.vertex_index for l in me.loops]); tri = np.array([t.loops for t in me.loop_triangles]); col = np.asarray(c(p) if callable(c) else np.tile(c, (len(p), 1)), float)[:, :3]
        _, first, inv = np.unique(np.hstack([vi[:, None], np.round(cn * 50).astype(int)]), axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); out.append((p[vi[first]], cn[first], inv[tri], col[vi[first]]))
    CAUGHT.append(out)
guitars.Kit.done = catch
def coarse(p, n, t, c, cell=.011):
    """the same shape with far fewer points: everything in one little box of space, facing the same way, becomes one point"""
    key = np.hstack([np.floor(p / cell).astype(int), np.round(n * .8).astype(int)]); _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True); inv = inv.reshape(-1); m = len(cnt); mean = lambda a: np.stack([np.bincount(inv, a[:, k], m) / cnt for k in range(a.shape[1])], 1)
    t = inv[t]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]; q = mean(n); return mean(p), q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9), t, mean(c)
def axe(b, k):
    shape, main, acc = AXES[k]; CAUGHT.clear(); getattr(guitars, shape)(); two = [light('#%06x' % main), light('#%06x' % acc)]
    for p, n, t, c in CAUGHT[-1]:
        big = np.ptp(p, axis=0).max()
        if b.far and (big < .05 or np.sort(np.ptp(p, axis=0))[1] < .006): continue
        dye = (c[:, 2] < .004) & ((c[:, 0] > .004) != (c[:, 1] > .004)); own = np.where(dye[:, None], np.where((c[:, 0] > c[:, 1])[:, None], two[0], two[1]) * np.maximum(c[:, 0], c[:, 1])[:, None] ** 2.2, np.clip(c, 0, 1) ** 2.2)
        mean = c.mean(0); mat, tint = 'gloss', None
        if not dye.any():
            for q, m, e in WOODS:
                if np.abs(mean - q[:3]).max() < .035: mat, tint = m, e
            for q, m, e in HARD:
                if np.abs(mean - q[:3]).max() < .012: mat, tint = m, light(e)
            if mat == 'gloss' and mean.max() < .16: mat = 'plastic'
        p, n = p * (-1, 1, 1), n * (-1, 1, 1); z = MATS[mat]['size']; w = own if tint is None else np.tile(tint, (len(p), 1))
        if b.far: p, n, t, w = coarse(p, n, t, w)
        b.add(mat, p, n, t, np.stack([p[:, 1], p[:, 0]], 1) / z, w)
for k_ in range(len(AXES)): MAKE[f'held~guitar{k_}'] = lambda b, k=k_: axe(b, k)

# ---------------------------------------------------------------- held
@thing('held~stick')
def stick(b): b.rod('maple', (0, -.13, 0), (0, .2, 0), .0072, '#f0d6a4', n=10, bev=.003); b.rod('maple', (0, .2, 0), (0, .245, 0), .0072, '#f0d6a4', n=10, r1=.0035); b.lathe('maple', [(.0035, .243), (.0058, .249), (.006, .255), (.004, .262), (0, .264)], '#f6e2b8', 10)
def micro(b):
    """a singer's microphone, standing on its tail"""
    n = 30; b.lathe('paint', [(0, -.078), (.011, -.078), (.0125, -.074), (.0135, -.05), (.0165, .03), (.0175, .045), (.0165, .052)], '#1d1f23', n); b.lathe('chrome', [(.0172, .05), (.021, .054), (.0225, .06), (.0215, .066)], '#c9ced2', n)
    b.lathe('metal', [(.0215, .062), (.0262, .074), (.0275, .09), (.0262, .104), (.021, .116), (.012, .1235), (0, .126)], '#9aa0a5', n); ring(b, 'chrome', 0, .0895, 0, .0277, .0018, '#e4e7e9', m=6)
    if not b.far:
        for k in range(18): a = k / 18 * 6.283; q = np.linspace(.1, 1.45, 7); [b.tube('chrome', np.stack([.0279 * np.cos(q * s + .0) * np.cos(a + q * .9 * s), .0895 + .037 * np.sin(q * s) * (1 if s > 0 else .8), .0279 * np.cos(q) * np.sin(a + q * .9 * s)], 1), .00055, '#d9dde0', n=4, smooth=1) for s in (1, -.6)]
    b.box('rubber', -.003, -.02, .0145, .003, .0, .0178, '#7c8287', r=.001)
@thing('held~mic')
def mic(b): micro(b); b.lathe('rubber', [(0, -.1), (.006, -.1), (.0072, -.08), (.0072, -.076)], '#24282d', 12)
@thing('held~trophy')
def trophy(b):
    n = 48; b.lathe('walnut', [(0, -.045), (.066, -.045), (.066, -.032), (.06, -.026), (.055, .0), (.05, .005), (0, .005)], '#8a5c3c', n, sharp=.5); b.box('metal', -.026, -.036, .058, .026, -.012, .0672, '#e8c36a', r=.0015)
    b.lathe('chrome', [(.034, .005), (.03, .012), (.012, .026), (.009, .045), (.014, .058), (.013, .066), (.024, .078), (.05, .1), (.068, .135), (.077, .18), (.081, .222), (.086, .232), (.084, .236), (.078, .23)], '#f3c558', n, sharp=1.2); b.lathe('metal', [(.078, .23), (.074, .185), (.062, .135), (.04, .106), (0, .1)], '#c99a3a', n, sharp=2)
    for s in (-1, 1): b.tube('chrome', [(s * .074, .215, 0), (s * .1, .222, 0), (s * .124, .2, 0), (s * .116, .165, 0), (s * .09, .14, 0), (s * .066, .13, 0)], .0062, '#f3c558', n=10, smooth=6)
    if not b.far: [b.rod('chrome', (0, y, 0), (0, y + .003, 0), r, '#f9dc8c', n=n) for y, r in ((.05, .0145), (.0635, .0148))]; b.hold('jug', 0, .162, .075, '#e24a2c', k=.16) if False else None
@thing('held~camera')
def camera(b):
    """a proper news camera: rests on the right shoulder, lens forward, with a hood, a light, a viewfinder and a battery"""
    D, G, L = '#1f2226', '#343940', '#0f1114'; r = lambda m, z0, z1, k, c, n=40, x=0, y=.07, r1=None, bev=.0: b.rod(m, (x, y, z0), (x, y, z1), k, c, n=n, r1=r1, bev=bev)
    b.box('paint', -.05, .005, -.12, .05, .145, .15, D, r=.012, seg=3); b.box('paint', -.053, .02, -.1, .053, .125, .1, G, r=.006, seg=2); b.box('rubber', -.045, -.022, -.13, .045, .008, .02, '#15171b', r=.012, seg=3); b.box('plastic', -.046, .0, -.2, .046, .14, -.118, '#2a2e33', r=.008, seg=2)
    b.tube('rubber', [(0, .145, -.1), (0, .19, -.09), (0, .197, .0), (0, .19, .1), (0, .145, .12)], .013, L, n=10); r('paint', .15, .19, .044, G, bev=.004); r('rubber', .19, .25, .047, L, bev=.003); r('paint', .25, .3, .043, D); r('rubber', .3, .335, .049, L, bev=.003); r('chrome', .3355, .337, .036, '#33506a'); r('metal', .262, .27, .0445, '#d8dcdf')
    b.sheet('plastic', np.array([[(-.05, .03, .33), (.05, .03, .33), (.05, .11, .33), (-.05, .11, .33)], [(-.07, .012, .4), (.07, .012, .4), (.07, .128, .4), (-.07, .128, .4)]]), D, around=True, mid=True)
    if not b.far:
        for z in np.arange(.196, .248, .0065): ring(b, 'rubber', 0, .07, z, .0474, .0012, '#24282d', ax=((1, 0, 0), (0, 1, 0)), m=5)
        [b.box('plastic', -.0545, y, z, -.052, y + .011, z + .018, c, r=.002) for y, z, c in ((.1, -.08, '#c9402c'), (.1, -.05, '#8d949a'), (.1, -.02, '#8d949a'), (.08, -.08, '#8d949a'))]; b.sign('camdial', .06, .04, words('REC', '#ff5a44', '#0c1210', fit=.6, tall=.5), mat='print', at=(-.0536, .055, .03), yaw=-math.pi / 2)
    b.tube('paint', [(-.05, .13, .06), (-.09, .14, .06)], .008, D, n=8, smooth=1); b.box('paint', -.115, .115, -.02, -.075, .165, .08, D, r=.008, seg=2); b.rod('rubber', (-.095, .14, -.02), (-.095, .14, -.06), .02, L, r1=.028, n=24)
    b.box('metal', -.006, .145, .125, .006, .2, .137, G, r=.002); b.box('paint', -.032, .2, .1, .032, .245, .145, D, r=.005, seg=2); b.box('x_lampface', -.028, .205, .145, .028, .24, .1465, '#ffffff', r=0)
    b.rod('fleece', (.075, .165, -.02), (.075, .165, .19), .018, '#5d6268', n=16, bev=.008); b.bar('paint', (.05, .14, .06), (.075, .15, .06), .012, .008, D)
@thing('held~boom')
def boom(b):
    """a long pole with a furry windshield on the end"""
    b.rod('gloss', (0, 0, -.32), (0, 0, .75), .0125, '#26292e', n=18, bev=.003); b.rod('gloss', (0, 0, .75), (0, 0, 1.5), .0105, '#2f3339', n=18); b.rod('gloss', (0, 0, 1.5), (0, 0, 2.18), .0088, '#383d44', n=18); [b.rod('metal', (0, 0, z), (0, 0, z + .05), r, '#8f959b', n=18, bev=.003) for z, r in ((.73, .0165), (1.48, .0142))]; b.rod('fleece', (0, 0, -.3), (0, 0, .1), .0175, '#1d2024', n=14, bev=.004)
    b.bar('metal', (0, 0, 2.17), (0, -.045, 2.2), .012, .008, '#3a3f45'); n = 34 if not b.far else 12; q = np.linspace(0, 1, 26 if not b.far else 7); R = .047 * np.sqrt(np.clip(1 - (2 * q - 1) ** 6, 0, 1)); a = np.arange(n) / n * 6.2832; h = np.random.default_rng(4).uniform(-.005, .005, (len(q), n)) * (0 if b.far else 1); P = np.stack([(R[:, None] + h) * np.cos(a), -.05 + (R[:, None] + h) * np.sin(a), np.repeat((2.05 + q * .32)[:, None], n, 1)], -1); b.sheet('fleece', P, '#a9adb0', around=True, mid=True)
    if not b.far:       # fur, in short tufts that all lie back
        r = np.random.default_rng(6); m = 620; u, t = r.uniform(.03, .97, m), r.uniform(0, 6.283, m); rr = .046 * np.sqrt(1 - (2 * u - 1) ** 6); o = np.stack([np.cos(t), np.sin(t), np.zeros(m)], 1); c = np.stack([rr * np.cos(t), -.05 + rr * np.sin(t), 2.05 + u * .32], 1); s = np.stack([-np.sin(t), np.cos(t), np.zeros(m)], 1) * .0045; tip = c + o * r.uniform(.012, .022, (m, 1)) - np.array([0, .006, .02]) * r.uniform(.5, 1, (m, 1)); P = np.stack([c - s, c + s, tip], 1).reshape(-1, 3); N = np.repeat(o, 3, 0); I = np.arange(m * 3).reshape(-1, 3); g = light('#c6cacc'); C = np.tile(np.stack([g * .5, g * .5, g * 1.1]), (m, 1)); b.add('canvas', P, N, I, P[:, :2] * 4, C); b.add('canvas', P, N * .99, I[:, ::-1], P[:, :2] * 4, C)
    b.tube('rubber', [(0, -.02, 2.1), (0, -.018, 1.6), (.012, -.016, 1.2), (0, -.02, .7), (0, -.018, .1), (0, -.05, -.25), (0, -.2, -.33), (.02, -.4, -.3)], .0032, '#15171b', n=6)

# ---------------------------------------------------------------- the drums. Whoever plays them sits behind, at z = -.62
XY, XZ = ((1, 0, 0), (0, 1, 0)), ((1, 0, 0), (0, 0, 1))
SHELLS = [(-.17, .74, .02, .135, .17, .34), (.17, .74, .02, .15, .18, .34), (.47, .42, -.32, .2, .36, 0), (-.36, .6, -.34, .172, .13, .06)]
SPARK = {'wontiams': '#e8792a', 'lessissey': '#6f8f7a', 'squirrels': '#b8b2a6', 'gallaghim': '#5a6f96', 'freeze': '#d9d9d4'}
def shells(b, c):
    n = 72; b.rod('x_spark', (0, .29, -.14), (0, .29, .24), .272, c, n=n)
    for x, y, z, r, h, t in SHELLS:
        with b.at(x, y, z, pitch=-t): b.lathe('x_spark', [(r, -h / 2), (r, h / 2)], c, n)
for k_, c_ in SPARK.items(): MAKE['gig~shell_' + k_] = lambda b, c=c_: shells(b, c)
@thing('gig~drums')
def drums(b):
    C, K, H = '#f1f2f0', '#1b1d20', '#f3efe4'; n = 48
    for z in (-.14, .24): ring(b, 'gloss', 0, .29, z, .279, .0145, '#26292e', n, ax=XY); b.rod('chrome', (0, .29, z - .004), (0, .29, z + .004), .272, C, n=n) if False else None
    def front(d, w, h, im):
        d.ellipse((2, 2, w - 3, h - 3), fill='#f2ebdc'); d.ellipse((w * .04, h * .04, w * .96, h * .96), outline='#c9bfa8', width=int(w * .006)); d.polygon([(w * .24, h * .62), (w * .43, h * .33), (w * .52, h * .46), (w * .6, h * .36), (w * .78, h * .62)], fill='#c9502f'); d.polygon([(w * .43, h * .33), (w * .38, h * .41), (w * .43, h * .44), (w * .49, h * .415)], fill='#fff9ec'); d.text((w / 2, h * .73), 'LOUD ENOUGH', font=FONT('Black', w * .075), fill='#26323c', anchor='mm')
    b.sign('kick', .53, .53, front, dots=620, mat='sticker', at=(0, .29, .2462)); b.rod('plastic', (0, .29, .236), (0, .29, .245), .264, H, n=n); b.rod('plastic', (0, .29, -.145), (0, .29, -.138), .264, H, n=n); b.rod('rubber', (0, .27, -.147), (0, .27, -.145), .03, '#c9bfa8', n=20)
    for a in np.arange(8) * math.pi / 4 + .39:
        u, v = .284 * math.cos(a), .284 * math.sin(a); b.rod('chrome', (u, .29 + v, -.12), (u, .29 + v, .22), .0042, C, n=8); [b.box('chrome', u - .011, .29 + v - .011, z - .024, u + .011, .29 + v + .011, z + .024, C, r=.006, seg=3) for z in (-.04, .13)]
        for z in (-.15, .23): b.tube('chrome', [(u * 1.05, .29 + v * 1.05, z + .01), (u * 1.09, .29 + v * 1.09, z + (.012 if z > 0 else -.004)), (u * 1.0, .29 + v * 1.0, z + (.022 if z > 0 else -.012))], .0042, C, n=7, smooth=3) if not b.far else None
    for s in (-1, 1): b.tube('chrome', [(s * .24, .2, .16), (s * .31, .1, .24), (s * .36, .012, .28)], .0085, C, n=10, smooth=3); b.lathe('rubber', [(0, 0), (.013, 0), (.013, .018), (0, .022)], K, 14) if False else b.box('rubber', s * .36 - .013, 0, .267, s * .36 + .013, .022, .293, K, r=.006, seg=2)
    for i, (x, y, z, r, h, t) in enumerate(SHELLS):
        with b.at(x, y, z, pitch=-t):
            for s in (-1, 1): ring(b, 'chrome', 0, s * h / 2, 0, r + .0035, .0058, C, n); ring(b, 'chrome', 0, s * (h / 2 - .014), 0, r + .003, .003, C, n)
            b.rod('plastic', (0, h / 2 - .001, 0), (0, h / 2 + .003, 0), r - .002, H, n=n); b.rod('plastic', (0, -h / 2 - .002, 0), (0, -h / 2, 0), r - .002, '#d9dcda', n=n)
            for a in np.arange(8 if r > .16 else 6) * (6.2832 / (8 if r > .16 else 6)) + .2: u, v = (r + .007) * math.cos(a), (r + .007) * math.sin(a); b.rod('chrome', (u, -h / 2, v), (u, h / 2 + .012, v), .0032, C, n=7); b.rod('chrome', (u, -.022, v), (u, .022, v), .008, C, n=12, bev=.005)
        if i == 2: [b.tube('chrome', [(x + math.sin(q) * (r + .016), y + .06, z + math.cos(q) * (r + .016)), (x + math.sin(q) * (r + .016), .06, z + math.cos(q) * (r + .016)), (x + math.sin(q) * (r + .034), .01, z + math.cos(q) * (r + .034))], .0072, C, n=9, smooth=3) for q in (.5, 2.6, 4.7)]
    b.rod('chrome', (0, .545, .03), (0, .66, .03), .0125, C, n=16); [b.tube('chrome', [(0, .65, .03), (s * .03, .69, .03), (s * .055, .7, .03)], .0098, C, n=10, smooth=3) for s in (-1, 1)]; b.box('metal', -.03, .55, .008, .03, .566, .052, '#3a3f45', r=.004)
    def tripod(x, z, h, y=.24):
        b.rod('chrome', (x, .06, z), (x, h, z), .0088, C, n=14); b.rod('chrome', (x, .06, z), (x, h * .6, z), .0125, C, n=14); b.rod('plastic', (x, h * .6 - .02, z), (x, h * .6 + .015, z), .017, K, n=16, bev=.004)
        for q in (.3, 2.4, 4.5): e = (x + math.sin(q) * .25, .014, z + math.cos(q) * .25); b.tube('chrome', [(x + math.sin(q) * .012, y + .02, z + math.cos(q) * .012), (x + math.sin(q) * .16, y * .5, z + math.cos(q) * .16), e], .0068, C, n=8, smooth=3); b.tube('chrome', [(x, .09, z), (x + math.sin(q) * .16, y * .5, z + math.cos(q) * .16)], .0045, C, n=7, smooth=1); b.box('rubber', e[0] - .012, 0, e[2] - .012, e[0] + .012, .024, e[2] + .012, K, r=.007, seg=2)
    def cymbal(x, y, z, r, tilt, flip=False):
        with b.at(x, y, z, pitch=tilt):
            q = np.linspace(.036, r, 34 if not b.far else 6); p = [(.006, .015), (.016, .0145), (.027, .0095), (.036, 0)] + [(e, -.018 * ((e - .036) / (r - .036)) ** 1.5 + (.00045 * math.sin(e * 900) if not b.far else 0)) for e in q[1:]]; f = -1 if flip else 1
            b.lathe('x_bronze', [(a, v * f) for a, v in p], '#ffffff', 56, sharp=3); b.lathe('x_bronze', [(a, v * f - .0016) for a, v in p[::-1]], '#ffffff', 56, sharp=3); b.rod('fleece', (0, .014, 0), (0, .024, 0), .014, '#e8e0cc', n=16, bev=.003) if not flip else None; b.rod('chrome', (0, .0, 0), (0, .05, 0), .0036, C, n=8); b.box('chrome', -.012, .036, -.0025, .012, .05, .0025, C, r=.002)
    tripod(-.36, -.34, .5); tripod(-.68, -.28, 1.02); cymbal(-.68, .84, -.28, .17, 0, True); cymbal(-.68, .868, -.28, .17, 0); b.box('metal', -.72, .0, -.2, -.64, .012, .06, '#c9ced2', r=.004); b.rod('chrome', (-.68, .0, -.24), (-.68, .1, -.26), .012, C, n=12)
    for a in np.arange(3) * 2.094: b.tube('chrome', [(-.36, .5, -.34), (-.36 + math.sin(a) * .12, .505, -.34 + math.cos(a) * .12), (-.36 + math.sin(a) * .178, .545, -.34 + math.cos(a) * .178)], .0058, C, n=8, smooth=3)
    tripod(-.6, .16, 1.1); cymbal(-.6, 1.1, .16, .215, .24); tripod(.6, .04, .98); cymbal(.6, .98, .04, .235, .2)
    # the stool
    tripod(0, -.68, .45, .22); a = np.arange(48) / 48 * 6.2832; b.lathe('hide', [(0, .445), (.13, .445), (.152, .455), (.16, .478), (.154, .504), (.13, .518), (.06, .523), (0, .524)], '#2a2c31', 56, sharp=3); ring(b, 'hide', 0, .503, -.68, .1565, .004, '#4a4d54') if False else None
    # its pedal
    b.box('metal', -.05, .006, -.36, .05, .016, -.13, '#aab0b5', r=.005, seg=2); b.bar('chrome', (0, .02, -.34), (0, .07, -.15), .075, .008, C); [b.box('metal', s * .045 - .008, .01, -.17, s * .045 + .008, .18, -.155, '#aab0b5', r=.003) for s in (-1, 1)]; b.rod('chrome', (-.05, .17, -.162), (.05, .17, -.162), .006, C, n=10); b.rod('chrome', (0, .17, -.162), (0, .3, -.2), .0045, C, n=8); b.rod('fleece', (0, .3, -.215), (0, .3, -.17), .024, '#efe8d8', n=20, bev=.008)
def amp(b, cloth, skinc, panel):
    """a valve amplifier on its speaker cabinet"""
    b.box('hide', -.36, .055, -.15, .36, .72, .14, skinc, r=.018, seg=3); b.box('hide', -.34, .728, -.14, .34, .965, .13, skinc, r=.016, seg=3); b.box('canvas', -.322, .092, .1395, .322, .684, .1425, cloth, r=0); b.box('canvas', -.31, .842, .1295, .31, .944, .1325, cloth, r=0)
    for x0, y0, x1, y1, z in ((-.325, .09, .325, .687, .143), (-.313, .84, .313, .947, .133)): e = .0055; [b.box('chrome', *q, '#e9d9ae', r=.0015) for q in ((x0, y0, z - .004, x1, y0 + e, z + .002), (x0, y1 - e, z - .004, x1, y1, z + .002), (x0, y0, z - .004, x0 + e, y1, z + .002), (x1 - e, y0, z - .004, x1, y1, z + .002))]
    b.box('metal', -.31, .757, .128, .31, .828, .1345, panel, r=.002)
    for i in range(8): x = -.255 + i * .062; b.lathe if False else None; b.rod('plastic', (x, .79, .134), (x, .79, .15), .0125, '#1b1c1f', r1=.0105, n=22, bev=.002); b.rod('chrome', (x, .79, .134), (x, .79, .1362), .0155, '#f1f2f0', n=22); b.box('plastic', x - .0008, .792, .15, x + .0008, .8, .1508, '#f2efe6', r=0)
    b.rod('x_red', (.272, .79, .134), (.272, .79, .143), .0085, '#ffffff', n=18, bev=.003); b.rod('chrome', (.272, .79, .133), (.272, .79, .1385), .0112, '#f1f2f0', n=18); b.rod('chrome', (-.29, .776, .134), (-.29, .776, .139), .008, '#f1f2f0', n=16)
    b.tube('hide', [(-.13, .966, 0), (-.115, .99, 0), (0, .996, 0), (.115, .99, 0), (.13, .966, 0)], .0115, '#1d1f23', n=10); [b.box('chrome', s * .13 - .016, .964, -.014, s * .13 + .016, .971, .014, '#f1f2f0', r=.002) for s in (-1, 1)]
    for x in (-.3, .3):
        for z in (-.1, .1): b.rod('metal', (x, .02, z - .0), (x, .058, z), .012, '#7d838a', n=12); b.rod('rubber', (x - .011, .027, z), (x + .011, .027, z), .027, '#1b1d20', n=22, bev=.006)
        for y0 in (.064, .69): b.box('metal', x - .066 if x < 0 else x + .025, y0 - .0, .1, x - .025 if x < 0 else x + .066, y0 + .024, .1475, '#23262a', r=.006, seg=2)
    b.tube('rubber', [(-.29, .776, .14), (-.3, .7, .22), (-.27, .3, .26), (-.3, .012, .34), (-.1, .008, .5), (.1, .008, .46)], .0042, '#15171b', n=7)
MAKE['gig~amp0'] = lambda b: amp(b, '#b9ae98', '#1d1f22', '#d8b36a'); MAKE['gig~amp1'] = lambda b: amp(b, '#5f5a53', '#6d2f28', '#d9dcdc')
@thing('gig~micstand')
def micstand(b):
    """a metre and a half to the microphone, which points back at the singer (towards -z)"""
    K, C = '#1b1d20', '#f1f2f0'; b.lathe('paint', [(0, 0), (.15, 0), (.152, .008), (.146, .018), (.05, .026), (.02, .036), (.016, .055), (0, .056)], '#26292e', 56, sharp=.9); b.rod('gloss', (0, .04, 0), (0, .9, 0), .0115, K, n=20); b.rod('rubber', (0, .855, 0), (0, .93, 0), .0175, K, n=22, bev=.004); b.rod('chrome', (0, .9, 0), (0, 1.42, 0), .0082, C, n=18); b.rod('plastic', (0, 1.405, 0), (0, 1.445, -.004), .0135, K, n=18, bev=.003); b.box('plastic', -.016, 1.425, -.014, .016, 1.45, .014, K, r=.005, seg=2)
    with b.at(0, 1.462, -.02, pitch=-math.pi / 2 - .22): micro(b)
    b.tube('rubber', [(0, 1.443, .058), (.02, 1.4, .1), (.035, 1.25, .07), (.02, .9, .03), (.024, .4, .03), (.06, .06, .11), (.16, .006, .2), (.3, .005, .1)], .0036, K, n=7)

# ---------------------------------------------------------------- lights and sound
@thing('gig~stand')
def stand(b):
    """a wind-up stand 3.7 m tall with a bar across the top for two lamps"""
    K, C = '#24272b', '#aab0b6'
    for y0, y1, r in ((.12, 1.45, .024), (1.35, 2.65, .0195), (2.55, 3.66, .0155)): b.rod('metal', (0, y0, 0), (0, y1, 0), r, C if r < .02 else '#c4c9cd', n=22)
    for y, r in ((1.4, .034), (2.6, .029)): b.rod('plastic', (0, y - .035, 0), (0, y + .035, 0), r, K, n=22, bev=.006); b.rod('plastic', (r, y, 0), (r + .035, y, 0), .0055, K, n=8); b.box('plastic', r + .03, y - .012, -.006, r + .042, y + .024, .006, K, r=.004)
    b.rod('plastic', (0, .9, 0), (0, .99, 0), .037, K, n=22, bev=.008); b.rod('plastic', (0, .2, 0), (0, .27, 0), .035, K, n=22, bev=.008)
    for k in range(3): q = k / 3 * 6.2832 + .5; s, c = math.sin(q), math.cos(q); b.bar('metal', (s * .03, .94, c * .03), (s * .6, .02, c * .6), .022, .014, '#c4c9cd', r=.003); b.bar('metal', (s * .03, .235, c * .03), (s * .335, .45, c * .335), .016, .01, '#c4c9cd', r=.002); b.box('rubber', s * .6 - .025, 0, c * .6 - .025, s * .6 + .025, .03, c * .6 + .025, K, r=.01, seg=2)
    b.box('metal', -.56, 3.63, -.024, .56, 3.668, .024, K, r=.004); b.rod('metal', (0, 3.6, 0), (0, 3.7, 0), .022, K, n=18, bev=.004); b.tube('rubber', [(-.42, 3.6, .02), (-.2, 3.56, .03), (.0, 3.6, .035), (.03, 3.2, .03), (.028, 2.0, .028), (.036, 1.0, .036), (.06, .2, .05), (.3, .01, .2), (.5, .008, -.1)], .0055, '#121416', n=7); [b.box('fleece', -.026, y, -.026, .036, y + .022, .036, K, r=.008, seg=2) for y in (3.1, 2.2, 1.2)]
    b.tube('rubber', [(.42, 3.6, .02), (.2, 3.56, .03), (.03, 3.6, .03)], .0055, '#121416', n=7)
@thing('gig~lamp')
def lamp(b):
    """hangs from its middle with the light coming out along +y; in the game it swings to follow whoever is on"""
    K = '#1b1d20'; n = 40; b.lathe('paint', [(0, -.16), (.05, -.155), (.078, -.13), (.088, -.09), (.09, .1), (.1, .118), (.108, .185), (.106, .19)], K, n, sharp=.7); b.lathe('metal', [(.106, .19), (.098, .186), (.09, .14), (.082, .125)], '#8a8f94', n, sharp=3); b.lathe('x_lampface', [(.084, .128), (.06, .137), (.03, .143), (0, .145)], '#ffffff', n, sharp=4)
    for y in (-.1, -.075, -.05): ring(b, 'paint', 0, y, 0, .09, .0045, '#2b2e33')
    for a in (0, 1.571, 3.142, 4.712):
        s, c = math.sin(a), math.cos(a); t = .1; P = np.array([[(s * .108 + c * w * .06, .188, c * .108 - s * w * .06), (s * (.108 + .06) + c * w * .085, .188 + t, c * (.108 + .06) - s * w * .085)] for w in (-1, 1)]); b.sheet('paint', P, K); b.sheet('paint', P * (1, 1, 1) - np.array([s, 0, c]) * .002, K, flip=True)
    [b.box('metal', s * .1 - .004, -.02, -.014, s * .1 + .004, .02, .014, '#2b2e33', r=.002) for s in (-1, 1)]; [b.rod('plastic', (s * .1, 0, 0), (s * .128, 0, 0), .018, K, n=16, bev=.004) for s in (-1, 1)]
@thing('gig~yoke')
def yoke(b): b.tube('metal', [(-.114, 0, 0), (-.114, .16, 0), (-.1, .19, 0), (0, .195, 0), (.1, .19, 0), (.114, .16, 0), (.114, 0, 0)], .0075, '#2b2e33', n=9, smooth=3, flat=(.03, .006), up=(0, 0, 1)); b.rod('metal', (0, .19, 0), (0, .24, 0), .011, '#8a8f94', n=14)
@thing('gig~speaker')
def speaker(b):
    """a sub on the floor and a full-range cabinet on a pole above it"""
    K, G = '#1f2226', '#2b2e33'; b.box('paint', -.29, .03, -.27, .29, .66, .25, K, r=.014, seg=3); b.box('metal', -.265, .055, .249, .265, .635, .256, G, r=.003); [b.rod('rubber', (x, 0, z), (x, .032, z), .025, '#121416', n=16) for x in (-.23, .23) for z in (-.2, .2)]
    b.rod('metal', (0, .66, 0), (0, 1.2, 0), .0175, '#aab0b6', n=20)
    with b.at(0, 1.18, 0, pitch=.06): P = np.array([(-.21, .2), (-.14, -.17), (.14, -.17), (.21, .2)]); b.box('paint', -.21, 0, -.17, .21, .72, .19, K, r=.018, seg=3); b.box('metal', -.192, .02, .189, .192, .7, .197, G, r=.004); b.box('metal', .06, .035, .1965, .17, .055, .1985, '#d9dcdc', r=.001); [b.tube('rubber', [(s * .211, .3, -.05), (s * .235, .32, -.05), (s * .235, .42, -.05), (s * .211, .44, -.05)], .009, '#121416', n=8, smooth=3) for s in (-1, 1)]
    if not b.far:       # holes in the steel: a hexagon of dark dots, with the cones showing dimly through
        r = np.random.default_rng(1); D = []
        for x0, x1, y0, y1, z, t in ((-.255, .255, .065, .625, .2565, 0), (-.184, .184, 1.215, 1.87, .1975, .06)):
            s = .0135; js = np.arange(y0, y1, s * .866)
            for j, y in enumerate(js):
                xs = np.arange(x0 + (j % 2) * s / 2, x1, s); yy, zz = (y, z) if t == 0 else (1.18 + (y - 1.18) * math.cos(t) - .1975 * math.sin(t), .1978 * math.cos(t) + (y - 1.18) * math.sin(t)); D.append(np.stack([xs, np.full(len(xs), yy), np.full(len(xs), zz)], 1))
        D = np.concatenate(D); a = np.arange(6) / 6 * 6.2832; m = len(D); P = (D[:, None] + .0046 * np.stack([np.cos(a), np.sin(a), np.zeros(6)], 1)[None]).reshape(-1, 3); I = (np.arange(m)[:, None, None] * 6 + np.array([(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 5)])[None]).reshape(-1, 3); b.add('rubber', P, np.tile((0, 0, 1.), (len(P), 1)), I, P[:, :2], '#0a0b0d')
    b.tube('rubber', [(0, .8, -.3), (.02, .5, -.32), (0, .1, -.3), (.1, .008, -.4), (.3, .008, -.5)], .0055, '#121416', n=7)
@thing('gig~podium')
def podium(b):
    """first in the middle, second on the left as they stand, third on the right"""
    for x, h, k, c, w in ((0, .52, '1', '#e2a93a', .82), (.85, .36, '2', '#b4bbc1', .82), (-.85, .24, '3', '#c0804c', .82)):
        q = w / 2; b.box('maple', x - q, .012, -.38, x + q, h - .018, .376, '#f2e8d6', r=.004, edge='ply'); b.box('rubber', x - q - .004, h - .018, -.386, x + q + .004, h, .39, '#2b2f35', r=.006, seg=2); b.box('paint', x - q + .03, .03, .374, x + q - .03, h - .04, .3785, c, r=.002); s = min(.36, (h - .1)); b.sign('place' + k, s, s, words(k, '#fff9ec', None, weight='Black', fit=.95, tall=.98), dots=520, mat='sticker', at=(x, (h - .01) / 2 + .003, .3793)); b.box('metal', x - q, 0, -.36, x + q, .014, .36, '#2b2f35', r=0)
@thing('gig~rug')
def rug(b):
    """somebody's living-room rug, which every band seems to own"""
    def art(d, W, H, im):
        k = W / 640; dia = lambda x, y, a, c, f: d.polygon([(x * k, (y - c) * k), ((x + a) * k, y * k), (x * k, (y + c) * k), ((x - a) * k, y * k)], fill=f); R = lambda q, f: d.rectangle((q * k, q * k, W - q * k, H - q * k), fill=f); h = H / k
        R(0, '#6d2420'); R(22, '#e4cfa4'); R(30, '#22384a'); R(74, '#8c2f28')
        for i in range(13): [(dia(52 + i * 44.7, y, 17, 14, '#d9a552' if i % 2 else '#c2503c'), dia(52 + i * 44.7, y, 7, 6, '#efe0bd')) for y in (52, h - 52)]
        for i in range(1, 8): [(dia(x, 52 + i * 44.5, 14, 17, '#c2503c' if i % 2 else '#d9a552'), dia(x, 52 + i * 44.5, 6, 7, '#efe0bd')) for x in (52, 588)]
        for a, c, f in ((190, 128, '#e4cfa4'), (176, 118, '#22384a'), (112, 76, '#b8863a'), (92, 62, '#6d2420'), (56, 38, '#efe0bd'), (32, 22, '#8c2f28')): dia(320, h / 2, a, c, f)
        for a in (-1, 1):
            for c in (-1, 1): dia(320 + a * 190, h / 2 + c * 108, 40, 32, '#d9a552'); dia(320 + a * 190, h / 2 + c * 108, 22, 17, '#22384a')
        a = np.asarray(im).astype(float); r = np.random.default_rng(2); a[..., :3] *= (1 + r.normal(0, .05, a.shape[:2]) - .07 * (np.arange(a.shape[0]) % 6 < 3)[:, None] - .04 * (np.arange(a.shape[1]) % 6 < 3)[None])[..., None]; im.paste(Image.fromarray(np.clip(a, 0, 255).astype('u1')))
    w, h = 2.5, 1.8; u0, v0, u1, v1 = PRINTS.add('rug', w * 300, h * 300, art); n = 24 if not b.far else 2; X, Z = np.meshgrid(np.linspace(-w / 2, w / 2, n + 1), np.linspace(-h / 2, h / 2, n + 1)); Y = .013 + .0035 * np.sin(X * 3.1 + Z * 5) * np.exp(-((np.abs(X) - w / 2) * 5) ** 2); b.sheet('rug', np.stack([X, Y, Z], -1), uv=np.stack([u0 + (u1 - u0) * (X / w + .5), v0 + (v1 - v0) * (Z / h + .5)], -1), mid=(0, -9, 0)); b.box('fleece', -w / 2, .001, -h / 2, w / 2, .011, h / 2, '#5a1f1b', r=0)
    if not b.far:
        r = np.random.default_rng(9)
        for s in (-1, 1): z = np.arange(-h / 2 + .01, h / 2, .0125); m = len(z); a = np.stack([np.full(m, s * w / 2), np.full(m, .012), z], 1); e = a + np.stack([s * r.uniform(.05, .075, m), np.full(m, -.009), r.uniform(-.012, .012, m)], 1); q = np.array([0, 0, .0036]); P = np.stack([a - q, a + q, e + q, e - q], 1).reshape(-1, 3); I = (np.arange(m)[:, None, None] * 4 + np.array([(0, 1, 2), (0, 2, 3)])[None]).reshape(-1, 3); b.add('canvas', P, np.tile((0, 1., 0), (len(P), 1)), I, P[:, [0, 2]] * 4, '#e4d3b0')

# ---------------------------------------------------------------- feather banners, one for every sort of night and every act
STYLE = dict(pop=('#7d2f5c', '#fff1e2', '#f2b24a'), guest=('#1f4a56', '#f6ead2', '#e8a13a'), speed=('#c9502f', '#fff3dc', '#ffd27a'), comp=('#e0a03a', '#26323c', '#c9502f'), party=('#2f7f86', '#f6ead2', '#f0a35a'))
FLAGS = dict(woodworker=('SABRINA WOODWORKER', 'pop'), wontiams=('HAYLEY WON’TIAMS', 'pop'), nosea=('DUA NOSEA', 'pop'), lessissey=('LESSISSEY', 'pop'), squirrels=('THE ANTARCTIC SQUIRRELS', 'pop'), gallaghim=('YESEL GALLAGHIM', 'pop'), freeze=('DAVID FREEZE', 'pop'),
    guest_honnyoung=('ALEX HONNYOUNG', 'guest'), guest_topbo=('MINIMUS TOPBØ', 'guest'), guest_caldbad=('TOMMY CALDBAD', 'guest'), drop_night=('THE BIG DROP', 'comp'), bloc_local=('LOCAL BOULDERING COMP', 'comp'), lead_open=('LEAD CLIMBING OPEN', 'comp'), speed_night=('SPEED KNOCKOUT', 'speed'), bloc_regional=('REGIONAL CHAMPIONSHIP', 'comp'), lead_national=('NATIONAL LEAD FINALS', 'comp'), social=('SOCIAL NIGHT', 'party'))
def banner(text, style):
    bg, fg, hi = STYLE[style]
    def f(d, w, h, im):
        d.rectangle((0, 0, w, h), fill=bg); k = w / 256
        for i in range(5): d.polygon([(0, h - (164 - i * 34) * k), (w, h - (244 - i * 34) * k), (w, h - (228 - i * 34) * k), (0, h - (148 - i * 34) * k)], fill=hi)
        d.polygon([(x * k, y * k) for x, y in ((40, 235), (110, 120), (140, 165), (165, 130), (222, 235))], fill=hi); d.polygon([(x * k, y * k) for x, y in ((110, 120), (90, 153), (108, 162), (128, 148))], fill=fg)
        s = 92 * k; F = FONT('Black', s)
        while d.textlength(text, font=F) > h * .53: s *= .96; F = FONT('Black', s)
        t = Image.new('RGBA', (int(h * .56), int(w * .6)), (0, 0, 0, 0)); ImageDraw.Draw(t).text((t.size[0] / 2, t.size[1] / 2), text, font=F, fill=fg, anchor='mm'); t = t.rotate(90, expand=True); im.paste(t, (int(w * .53 - t.size[0] / 2), int(h * .255)), t)
    return f
def feather(b, key):
    """the cloth hangs to the right of its pole; turned half round, it hangs to the left and still reads properly"""
    W, H = .8, 3.0; u0, v0, u1, v1 = PRINTS.add('flag_' + key, W * 250, H * 250, banner(*FLAGS[key])); n, m = (30, 10) if not b.far else (8, 2); T, S = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, m + 1), indexing='ij')
    wide = W * np.where(T < .78, .84 + T * .2, .996 * np.sqrt(np.clip(1 - ((T - .78) / .22) ** 2, 0, 1)) ** .8); X = .012 + S * wide; Y = .32 + T * H - .05 * S * (1 - T); Z = .035 * np.sin(T * 7 + S * 2.2) * S ** 1.2 + .018 * np.sin(T * 15 + S * 5) * S
    P = np.stack([X, Y, Z], -1); e = np.array([0, 0, .0012]); uv = lambda s: np.stack([u0 + (u1 - u0) * s, v1 + (v0 - v1) * T], -1); b.sheet('print', P + e, uv=uv(X / (W + .02)), mid=(0, 1.5, -9)); b.sheet('print', P - e, uv=uv(1 - X / (W + .02)), mid=(0, 1.5, 9))
    q = np.linspace(0, 1, 24); b.tube('gloss', np.stack([np.zeros(24), .05 + q * (H + .275), np.zeros(24)], 1), np.linspace(.0125, .005, 24), '#e9ebec', n=10, smooth=1); b.tube('sling', np.stack([np.zeros(12) + .006, np.linspace(.32, .32 + H * .78, 12), np.zeros(12)], 1), .015, '#f2efe6', n=10, smooth=1)
    for a in (.785, 2.356, 3.927, 5.498): b.bar('metal', (0, .04, 0), (math.sin(a) * .42, .008, math.cos(a) * .42), .03, .012, '#2b2f35', r=.003)
    b.rod('metal', (0, 0, 0), (0, .16, 0), .021, '#2b2f35', n=18, bev=.004); b.lathe('rubber', [(.05, .012), (.2, .012), (.225, .03), (.225, .06), (.2, .078), (.05, .078), (.03, .06), (.03, .03), (.05, .012)], '#34393f', 40, sharp=.8)
for k_ in FLAGS: MAKE['gig~flag_' + k_] = lambda b, k=k_: feather(b, k)

def surfaces():
    r = np.random.default_rng(3); a = np.full((512, 512), .62); a += fuzz(512, 5, (1.1, 1.1, .12)); q = r.uniform(0, 1, (512, 512)); a[q > .93] = 1.; a[q < .06] = .3; Image.fromarray((np.clip(np.stack([a] * 3, -1), 0, 1) * 255).astype('u1')).save(f'{PICS}/x_spark.webp', quality=88, method=6)
    y, x = np.mgrid[0:256, 0:256] / 256; h = fuzz(256, 8, (22, .5, 1)); g = np.stack([214 + h * 13, 168 + h * 12, 82 + h * 9], -1); Image.fromarray(np.clip(g, 0, 255).astype('u1')).save(f'{PICS}/x_bronze.webp', quality=88, method=6)
    surface('x_spark', .09, .22, .35, tex='x_spark'); surface('x_bronze', .1, .26, 1, tex='x_bronze'); surface('x_lampface', 1, 1, unlit=True, glow=[1.4, 1.25, 1.], color=(1, .97, .9)); surface('x_red', 1, 1, unlit=True, glow=[1.2, .15, .1], color=(1, .2, .15))
def make(job): n, far = job; bpy.ops.wm.read_factory_settings(use_empty=True); b = Build(far); MAKE[n](b); return finish(b, floor=n.startswith('gig~') and 'lamp' not in n and 'yoke' not in n)
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); t0 = time.time(); names = [n for n in (sys.argv[1:] or MAKE)]; pictures(False); surfaces(); fitkit.OWN.update(m for m in MATS if not m.startswith('x_') and m not in ('print', 'sticker', 'screen', 'rug'))
    class Dry(Build):       # pictures are laid out once, before the work is shared
        def add(s, *a, **k): pass
        def hold(s, *a, **k): pass
    for n in names:
        if 'guitar' not in n: [MAKE[n](Dry(f)) for f in (False, True)]
    with mp.get_context('fork').Pool(3) as p: done = p.map(make, [(n, f) for n in names for f in (False, True)], chunksize=1)
    k = np.asarray(PRINTS.im).copy(); k[k[..., 3] == 0] = (255, 255, 255, 0); h = int(PRINTS.y + PRINTS.h) + 4; H = 256
    while H < h: H *= 2
    s = PRINTS.im.size[1] / H; Image.fromarray(np.pad(k, ((0, max(0, H - len(k))), (0, 0), (0, 0)))[:H]).save(f'{PICS}/x_gig.webp', quality=90, method=6)
    for m in ('print', 'sticker', 'rug'): MATS['x_g' + m] = dict(size=1, d=dict(MATS['sticker' if m == 'sticker' else 'print']['d'], tex='x_gig', **(dict(rough=.96) if m == 'rug' else {})))
    for i, n in enumerate(names):
        for q in done[2 * i:2 * i + 2]:
            for m in ('print', 'sticker', 'rug'):
                if m in q: q[m]['uv'] = q[m]['uv'] * (1, s); q['x_g' + m] = q.pop(m)
        print(n, *write(n, 0, *done[2 * i:2 * i + 2]))
    PACK.save('gig'); print(round(time.time() - t0, 1), 's')
