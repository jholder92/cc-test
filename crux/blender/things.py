"""Bags, shoes, plants, the coffee machine and the weights."""
from kit import *
W, D, L, INKY, PALE = (1, 1, 1), (.74, .74, .74), (.9, .9, .9), (.12, .12, .13), (.93, .92, .9)
creased = lambda amp, f: (lambda p: np.array([amp * noise.noise(Vector((q[0] * f, q[1] * f * 1.9, q[2] * f))) for q in p]))

def backpack():
    reset(); T = lambda y: -.02 - y * .1
    b = [Slab((0, .17, -.01), (.142, .165, .088), W, .07, (-.1, 0, 0)), B((0, .06, .0), (.155, .07, .11), W), B((0, .345, .0), (.128, .062, .105), L, rot=(.16, 0, 0)), Slab((0, .125, .102), (.105, .09, .034), D, .03, (-.1, 0, 0))]
    for s in (-1, 1): b += [B((s * .148, .1, -.005), (.03, .085, .06), D)]
    k = [limb((s * .065, .375, .05), (s * .07, .3, .108), .0085, .0085, INKY) for s in (-1, 1)] + [limb((s * .07, .3, .108), (s * .07, .22, .118), .0085, .0085, INKY) for s in (-1, 1)] + [Slab((s * .07, .27, .117), (.0165, .012, .008), (.45, .46, .48), .004) for s in (-1, 1)]
    k += [limb(tuple(np.array((-.03, .405, -.05)) + np.array((.03 * (1 - math.cos(a)), .034 * math.sin(a), 0))), tuple(np.array((-.03, .405, -.05)) + np.array((.03 * (1 - math.cos(a + .55)), .034 * math.sin(a + .55), 0))), .0075, .0075, INKY) for a in np.arange(0, 3.1, .52)]
    k += [limb((s * .05, .36 - i * .055, -.098 - .022 * math.sin(i / 5 * math.pi)), (s * (.05 + .012 * i / 5), .305 - i * .055, -.098 - .022 * math.sin((i + 1) / 5 * math.pi)), .0125, .0125, (.2, .2, .22)) for s in (-1, 1) for i in range(5)]
    zip_ = [limb((-.085 + i * .0243, .188 - .012 * abs(i - 3.5) / 3.5, .139 - .0035 * abs(i - 3.5)), (-.085 + (i + 1) * .0243, .188 - .012 * abs(i - 2.5) / 3.5, .139 - .0035 * abs(i - 2.5)), .0032, .0032, PALE) for i in range(7)]
    body = sculpt(b, .0058, .007, ripple=creased(.0045, 15)); trim = sculpt(k, .0045, .002)
    p1 = lighter(body, 2300); c1 = paint(p1, b, [(z, .004) for z in zip_], jitter=0); p2 = lighter(trim, 1000); c2 = paint(p2, k, jitter=0); n = [len(p1.data.vertices), len(p2.data.vertices)]
    nn = [v.vector.copy() for o in (p1, p2) for v in o.data.vertex_normals]; ob = join([p1, p2]); export('backpack', ob, np.concatenate([c1, c2]), occlusion(ob, .1, 48, floor=0), .42)
def shoe():
    """one climbing shoe, toe towards +z"""
    reset(); b = [B((0, .036, .055), (.041, .03, .078), W), B((.006, .024, .105), (.03, .022, .036), W), B((0, .044, -.04), (.034, .042, .062), W), limb((0, .06, -.06), (0, .088, -.068), .028, .025, W)]
    b += [Slab((0, .008, .03), (.034, .006, .1), INKY, .006), B((.004, .016, .112), (.034, .017, .036), INKY), B((0, .022, -.088), (.03, .024, .02), INKY)]
    cut = [B((0, .1, -.05), (.021, .045, .037), INKY)]; st = [limb((s * .036, .04, z), (s * .012, .069, z), .0085, .0085, D) for s in (-1, 1) for z in (.022,)] + [limb((-.014, .069, .022), (.014, .069, .022), .0085, .0085, D)]
    ob = sculpt(b + st, .0034, .0045, cut); lo = lighter(ob, 1100); export('rock_shoe', lo, paint(lo, b + st, [(B((0, .09, -.05), (.026, .046, .043), INKY), .01)], jitter=0), occlusion(lo, .06, 40, floor=0), .45)
def chalkpot():
    """the big shared chalk bucket: soft canvas with a rolled fleece rim, webbing, two haul loops and a brush"""
    reset(); k = Kit(); M, A = (1, 0, 0), (0, 1, 0); n = 56
    sag = lambda a, y: 1 + .022 * math.sin(3 * a + .6) * min(1, y / .1) + .012 * math.sin(7 * a + 2 + y * 30) * min(1, y / .06) * (y < .2)
    def soft(o):
        for v in o.data.vertices:
            x, z, y = v.co; a = math.atan2(z, x); m = sag(a, y); v.co.x = x * m; v.co.y = z * m * .96; v.co.z = y - .012 * math.sin(2 * a + 1) * max(0, y - .1) / .1
        return o
    soft(k.turned([(0, 0), (.086, 0), (.1, .006), (.106, .018), (.1075, .04), (.108, .08), (.109, .12), (.111, .16), (.113, .186)], (0, 0, 0), M, n))
    soft(k.turned([(.1035, .012), (.1085, .014), (.1095, .03), (.1088, .034), (.106, .035)], (0, 0, 0), (0, .55, 0), n))
    for y in (.098, .118): soft(k.turned([(.1085, y - .0016), (.1112, y), (.1085, y + .0016)], (0, 0, 0), A, n))
    soft(k.turned([(.1085, .099), (.1106, .1), (.1108, .116), (.1085, .117)], (0, 0, 0), A, n))
    fleece = (.93, .9, .84); soft(k.turned([(.111, .182), (.1175, .184), (.122, .192), (.1235, .202), (.121, .212), (.115, .218), (.108, .216), (.103, .208), (.1, .196), (.098, .17), (.096, .14)], (0, 0, 0), fleece, n))
    # the chalk: a loose heap with a couple of blocks half buried in it
    C = (.985, .985, .975); heap = [Blob((0, .128, 0), (.099, .034, .096), C), Blob((.03, .15, .02), (.05, .022, .045), C), Blob((-.04, .148, -.02), (.04, .02, .04), C), Slab((.035, .172, .012), (.026, .013, .02), C, .004, (.3, .5, .25)), Slab((-.03, .166, .034), (.024, .012, .019), C, .004, (-.25, -.7, .1)), Slab((-.022, .166, -.04), (.022, .012, .018), C, .004, (.2, .2, -.3))]
    k.add(lighter(sculpt(heap, .0034, .006, ripple=lambda p: np.array([.0022 * noise.noise(Vector(q * 60)) for q in p])), 900), C)
    # haul loops of doubled webbing, bar-tacked on
    for sgn in (-1, 1):
        for d in (0, .0028):
            pts = [(sgn * (.1125 + d), .1, -.03), (sgn * (.1155 + d), .17, -.031), (sgn * (.131 + d), .222, -.026), (sgn * (.139 + d), .243, -.012), (sgn * (.1405 + d), .248, 0), (sgn * (.139 + d), .243, .012), (sgn * (.131 + d), .222, .026), (sgn * (.1155 + d), .17, .031), (sgn * (.1125 + d), .1, .03)]
            v, f = [], []
            for x, y, z in pts:
                t = z / .031; v += [P(x, y, z - .009 * (1 - abs(t) * .0)), P(x, y, z + .009), P(x + sgn * .0026, y, z + .009), P(x + sgn * .0026, y, z - .009)]
            for i in range(len(pts) - 1): f += [(i * 4 + a, i * 4 + (a + 1) % 4, i * 4 + 4 + (a + 1) % 4, i * 4 + 4 + a) for a in range(4)]
            o = facing_out(link('loop', v, f + [(3, 2, 1, 0), tuple(len(v) - 4 + a for a in range(4))])); k.add(o, (0, .8, 0) if d else (0, .62, 0), .0008, 1)
    # the brush, tucked through an elastic keeper
    wood = (.78, .56, .33); k.rod((.05, .045, .1065), (.066, .19, .121), .0066, wood, .0058, 14, .002); k.rod((.0662, .192, .1212), (.0705, .23, .125), .0074, wood, .0088, 14, .003)
    o = k.box(.059, .197, .127, .081, .229, .145, (.96, .93, .85), .003, 2); k.box(.043, .085, .1035, .068, .099, .1185, (.12, .13, .15), .003, 2)
    # a little woven label
    k.box(-.034, .052, .103, .002, .077, .1065, (.96, .94, .88), .0015, 1); k.box(-.028, .061, .1055, -.004, .068, .1073, (0, .7, 0), .0008, 1)
    k.done('chalkpot', reach=.09, floor=0, dark=.42, sharp=.75)

def leaf(at, yaw, lean, length, width, curl=1.1, N=9, fold=.28, wave=.0, tip=.5):
    """a blade with a midrib, arching under its own weight; seen from both sides"""
    v, f = [], []; a = lean; x = y = 0.0
    for i in range(N + 1):
        t = i / N; w = width * max(.02, math.sin(math.pi * min(1, .04 + .96 * t ** (.5 + tip * .6)))) ** .8 * (.22 if t < .06 else 1)
        for j in range(-2, 3): u = j / 2; v.append((u * w, y + abs(u) * w * fold * math.cos(a) + wave * math.sin(t * 9 + j) * abs(u) * w, x - abs(u) * w * fold * math.sin(a)))
        a = lean * .4 + curl * t * lean + .2 * t; x += math.sin(a) * length / N; y += math.cos(a) * length / N
    for i in range(N):
        for j in range(4): k = i * 5 + j; f.append((k, k + 1, k + 6, k + 5))
    c, s = math.cos(yaw), math.sin(yaw); v = [P(at[0] + p[0] * c + p[2] * s, at[1] + p[1], at[2] - p[0] * s + p[2] * c) for p in v]; o = link('leaf', v, f); mod(o, 'SOLIDIFY', thickness=.0035, offset=0); return o
def greens(base, lite, seed):
    r = np.random.default_rng(seed); k = r.random() ** 1.5; return tuple(np.array(base) * (1 - k) + np.array(lite) * k)
def leafy(col, w):
    """darker at the base, a pale line down the middle"""
    def f(p): c = p.mean(0); t = np.clip((p[:, 1] - p[:, 1].min()) / max(1e-6, np.ptp(p[:, 1])), 0, 1)[:, None]; n = np.arange(len(p)) % 5 == 2; k = np.array(col) * (.72 + .36 * t); k[n] = k[n] * .75 + np.array((.72, .82, .5)) * .25; return k
    return f
def pot(k, r, h, at=(0, 0, 0), col=hexc(0xc47a55)):
    k.turned([(r * .02, .002), (r * .66, .002), (r * .7, .012), (r * .93, h * .78), (r * .94, h * .79), (r * 1.06, h * .8), (r * 1.08, h * .82), (r * 1.08, h * .97), (r * 1.05, h), (r * .95, h), (r * .92, h * .97), (r * .9, h * .9)], at, col)
    k.turned([(r * .92, h * .9), (r * .5, h * .925), (r * .02, h * .93)], at, hexc(0x4a3424)); k.turned([(r * .02, .0), (r * 1.0, .0), (r * 1.05, .02), (r * 1.0, .022), (r * .5, .014)], at, tuple(np.array(col) * .86))
def plant():
    reset(); k = Kit(); pot(k, .2, .42); r = np.random.default_rng(3); A, C = hexc(0x3f7a3a), hexc(0x86b552)
    for i in range(24):
        t = i / 24; yaw = i * 2.39996; stem = .13 + .34 * t; lean = 1.05 - .72 * t; base = (.03 * math.sin(yaw), .38, .03 * math.cos(yaw)); top = (base[0] + math.sin(yaw) * stem * math.sin(lean) * .55, .38 + stem * math.cos(lean * .6), base[2] + math.cos(yaw) * stem * math.sin(lean) * .55)
        k.tube([base, tuple((np.array(base) + top) / 2 + np.array((0, .02, 0))), top], .0052, hexc(0x5d8a45), 6); c = greens(A, C, i); w = .062 + .02 * r.random(); k.add(leaf(top, yaw + r.normal() * .25, lean, .27 + .13 * r.random(), w, 1.15, wave=.05), leafy(c, w))
    k.done('plant', .22, 0, .38, sharp=None)
def fig():
    """a fiddle-leaf fig in a basket"""
    reset(); k = Kit(); A, C = hexc(0x2f6134), hexc(0x6fa348); r = np.random.default_rng(8)
    for i in range(8): y = .02 + i * .047; q = .205 + i * .0068; k.turned([(q - .012, y - .024), (q + .012, y - .018), (q + .019, y), (q + .012, y + .018), (q - .012, y + .024)], (0, 0, 0), hexc(0xc99f68 if i % 2 else 0xb0824f))
    k.turned([(.03, .0), (.2, .0), (.21, .03)], (0, 0, 0), hexc(0xb0824f)); k.turned([(.255, .355), (.1, .375), (.01, .38)], (0, 0, 0), hexc(0x4a3424))
    for a, rr, top, n in ((.4, .1, 1.62, 15), (2.6, .23, 1.34, 12), (4.6, .2, 1.48, 12)):
        pts = [(math.cos(a) * rr * u ** 1.7 + .012 * math.sin(u * 7 + a), .3 + (top - .3) * u, math.sin(a) * rr * u ** 1.7 + .012 * math.cos(u * 6)) for u in np.linspace(0, 1, 9)]; k.tube(pts, .0165, hexc(0x7a5f45), 8)
        for i in range(n):
            u = .42 + .58 * (i + 1) / n; j = min(7, int(u * 8)); q = u * 8 - j; at = tuple(np.array(pts[j]) * (1 - q) + np.array(pts[j + 1]) * q); w = .072 + .022 * r.random()
            k.add(leaf(at, i * 2.39996 + a, 1.18 - .75 * max(0, (u - .7) / .3), .2 + .09 * r.random(), w, .8, wave=.07, fold=.2, tip=1.25), leafy(greens(A, C, i * 7 + int(a * 10)), w))
    k.done('fig', .25, 0, .36, sharp=None)
ST, STL, CHR, BLK, OAK = hexc(0x41474f), hexc(0xa8adb2), hexc(0xd2d3d2), hexc(0x1b1c1f), hexc(0x9a6b42)
def espresso():
    """two groups, two steam wands and a rail of warm cups. Sits with its base at y = 0, front towards +z."""
    reset(); k = Kit()
    k.box(-.57, .03, -.28, .57, .1, .3, ST, .014, 3); k.box(-.55, .1, -.27, .55, .3, -.09, STL, .012, 3); k.box(-.59, .3, -.29, .59, .5, .25, CHR, .038, 5); k.box(-.52, .335, .235, .52, .465, .262, BLK, .008, 3); k.box(-.5, .098, -.05, .5, .108, .285, STL, .003)
    for i in range(24): k.box(-.48 + i * .041, .106, -.04, -.462 + i * .041, .113, .275, ST, .002, 1)
    for x in (-.51, .51):
        for z in (-.22, .24): k.turned([(.02, 0), (.03, .003), (.024, .032)], (x, 0, z), BLK, 16)
    for x in (-.29, .29):
        k.turned([(.02, .238), (.062, .24), (.07, .25), (.07, .278), (.082, .284), (.082, .302)], (x, 0, .13), CHR, 32); k.turned([(.018, .208), (.05, .21), (.058, .222), (.058, .246)], (x, 0, .13), ST, 28); k.rod((x, .232, .17), (x, .222, .25), .012, CHR); k.rod((x, .222, .245), (x, .205, .365), .016, BLK, .021, 18, .006)
        for s in (-1, 1): k.tube([(x, .214, .13), (x + s * .012, .196, .13), (x + s * .02, .18, .132)], .006, CHR, 8)
        k.turned([(.01, .113), (.028, .114), (.04, .135), (.046, .17), (.044, .171), (.037, .14)], (x, 0, .13), PALE, 24); k.turned([(.04, .155), (.02, .157), (.002, .157)], (x, 0, .13), hexc(0x6b4022), 20)
        k.turned([(.003, .0), (.026, .0), (.03, .006), (.026, .012), (.003, .012)], (x - .13, .39, .262), CHR, 20); k.box(x - .06, .375, .26, x + .13, .43, .266, hexc(0x9fdcd6), .002)
    for x in (-.53, .53): k.tube([(x, .36, .25), (x, .35, .31), (x, .3, .33), (x * .985, .2, .335), (x * .97, .135, .33)], .0085, CHR, 10); k.turned([(.004, 0), (.022, .0), (.026, .01), (.022, .02), (.004, .02)], (x, .355, .245), BLK, 16)
    for z in (-.25, .2): k.tube([(-.55, .5, z), (-.55, .555, z), (-.54, .56, z), (.54, .56, z), (.55, .555, z), (.55, .5, z)], .006, CHR, 8)
    r = np.random.default_rng(2)
    for i in range(8):
        for j, z in enumerate((-.17, -.04, .09)):
            if r.random() < .22: continue
            x = -.47 + i * .134; h = 1 + (r.random() > .55); [k.turned([(.012, 0), (.026, .0), (.043, .03), (.047, .055), (.044, .055), (.036, .02)], (x, .5 + q * .034, z), PALE if (i + j) % 4 else hexc(0x5f8f86), 18) for q in range(h)]
    k.done('espresso', .12, 0, .4, .75)
def mug():
    reset(); k = Kit(); k.turned([(.002, .0), (.03, .0), (.034, .004), (.04, .05), (.043, .088), (.041, .09), (.039, .086), (.035, .02), (.002, .014)], (0, 0, 0), PALE, 28); k.turned([(.0375, .07), (.02, .072), (.001, .072)], (0, 0, 0), hexc(0x5a3820), 24)
    k.tube([(.041, .074, 0), (.06, .076, 0), (.07, .062, 0), (.07, .042, 0), (.06, .027, 0), (.038, .024, 0)], .0062, PALE, 10); k.done('mug', .06, 0, .5, .8)
def grinder():
    reset(); k = Kit(); k.box(-.1, 0, -.13, .1, .035, .13, ST, .012, 3); k.box(-.075, .03, -.11, .075, .34, .02, STL, .026, 4); k.box(-.045, .2, .01, .045, .27, .085, BLK, .012, 3); k.rod((0, .2, .055), (0, .165, .055), .024, ST, .016); k.box(-.05, .115, .015, .05, .125, .11, CHR, .003)
    k.turned([(.07, .34), (.075, .36), (.13, .52), (.13, .54), (.126, .54), (.12, .515), (.07, .375)], (0, 0, -.045), hexc(0xb58a5c), 32); k.turned([(.121, .5), (.06, .515), (.004, .52)], (0, 0, -.045), hexc(0x4b2c18), 24); k.turned([(.134, .538), (.137, .545), (.134, .56), (.03, .566), (.026, .585), (.004, .588)], (0, 0, -.045), BLK, 32); k.done('grinder', .12, 0, .42, .75)
def bells():
    reset(); I = hexc(0x2b2d31); b = [Slab((0, .098, 0), (.098, .096, .098), I, .094)]; pts = [(.052 * math.copysign(abs(math.cos(a)) ** .55, math.cos(a)), .175 + .098 * math.sin(a) ** .7, 0) for a in np.linspace(.05, 3.09, 14)]
    b += [limb(pts[i], pts[i + 1], .0165, .0165, I) for i in range(13)]; ob = sculpt(b, .0055, .012); lo = lighter(ob, 1500); p = verts(lo); c = paint(lo, b, [(B((0, .1, .1), (.05, .05, .012), hexc(0xe08a3c)), .006)], jitter=0); export('kettlebell', lo, c, occlusion(lo, .1, 40, floor=0), .5)
    reset(); k = Kit()
    for s in (-1, 1): k.rod((0, 0, s * .048), (0, 0, s * .122), .058, hexc(0x34363b), n=6, ease=.009); k.rod((0, 0, s * .12), (0, 0, s * .125), .03, STL, n=24)
    k.turned([(.0135, -.05), (.0135, -.03), (.0165, -.012), (.0165, .012), (.0135, .03), (.0135, .05)], (0, 0, 0), STL, 16); o = k.parts[-1][0]; o.rotation_euler = (math.pi / 2, 0, 0); active(o); bpy.ops.object.transform_apply(rotation=True); k.done('dumbbell', .08, None, .5, .6)
def build():
    for f in (backpack, shoe, chalkpot, plant, fig, espresso, mug, grinder, bells): f()
    save('things')
