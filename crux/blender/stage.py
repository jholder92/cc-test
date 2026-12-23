"""What the band brings: electric guitars, a bass, a drum kit, amplifiers and a microphone stand."""
from kit import *
MAIN, ACC = (1, 0, 0), (0, 1, 0)            # dyed in the game
BLK, DARK, CHR, WOOD, NECK, CREAM = hexc(0x1b1c1f), hexc(0x2c2e33), hexc(0xc9ced2), hexc(0x4a2c1a), hexc(0xb98a57), hexc(0xefe6d2)

def plate(k, outline, z0, z1, color, ease=.008):
    """a flat shape cut out of a board, facing +z"""
    n = len(outline); v = [P(x, y, z) for z in (z0, z1) for x, y in outline]
    ob = link('plate', v, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)])
    active(ob); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    return k.add(ob, color, ease, 3)
def smooth(pts, per=7):
    """a rounded closed line through a few points"""
    q = np.array(pts, float); n = len(q); out = []
    for i in range(n):
        a, b, c, d = q[i - 1], q[i], q[(i + 1) % n], q[(i + 2) % n]
        for t in np.arange(per) / per: out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return [tuple(p) for p in out]
def grow(line, d):
    q = np.array(line); t = np.roll(q, -1, 0) - np.roll(q, 1, 0); n = np.stack([t[:, 1], -t[:, 0]], 1); n /= np.linalg.norm(n, axis=1)[:, None]
    if np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]) < 0: n = -n
    return [tuple(p) for p in q + n * d]

def guitar(name, body, thick, neck, strings, hollow=False, long=1.):
    """standing on its end, strings towards +z, middle of the body at the origin and the neck up +y"""
    reset(); k = Kit(); line = smooth(body); top = max(y for _, y in body)
    plate(k, line, -thick / 2, thick / 2, MAIN, .009)
    if hollow:
        for z in (-thick / 2, thick / 2): k.tube([(x, y, z) for x, y in line + line[:1]], .0032, CREAM, 6)
        for s in (-1, 1): plate(k, smooth([(s * .1, .085), (s * .112, .06), (s * .1, .02), (s * .108, -.03), (s * .118, -.05), (s * .096, -.042), (s * .09, .02), (s * .096, .07)], 4), thick / 2 - .001, thick / 2 + .0008, BLK, 0)
    else: plate(k, smooth([(-.045, .13), (.05, .13), (.075, .06), (.1, -.03), (.06, -.1), (.03, -.02), (-.045, .0)], 5), thick / 2, thick / 2 + .0026, ACC, .001)
    F = thick / 2; h0, h1 = top - .055, top + neck
    k.box(-.024, h0, F - .01, .024, h1, F + .012, NECK, .008, 3); k.box(-.0235, h0 - .06, F + .0105, .0235, h1, F + .0165, WOOD, .002)
    for i in range(20): y = h1 - (h1 - h0 + .06) * 1.9 * (1 - 2 ** (-(i + 1) / 12)) / 1.32; k.rod((-.023, y, F + .0168), (.023, y, F + .0168), .0011, CHR, n=6)
    for i in (2, 4, 6, 8, 11): y = h1 - (h1 - h0 + .06) * 1.9 * (1 - 2 ** (-(i + .5) / 12)) / 1.32; k.rod((0, y, F + .016), (0, y, F + .0171), .0042, CREAM, n=12)
    hd = [(-.024, h1), (-.036, h1 + .05), (-.034, h1 + .12), (-.01, h1 + .152), (.012, h1 + .152), (.036, h1 + .12), (.036, h1 + .05), (.024, h1)]; plate(k, hd, F - .012, F + .004, MAIN if hollow else NECK, .003); k.box(-.0235, h1 - .003, F + .01, .0235, h1 + .003, F + .019, CREAM, .001)
    for i in range(strings):
        x = (i - (strings - 1) / 2); s = -1 if i < strings / 2 else 1; j = i if s < 0 else strings - 1 - i; y = h1 + .035 + j * .032
        k.rod((s * .034, y, F - .004), (s * .056, y, F - .004), .0036, CHR, n=8); k.box(s * .056 - .006, y - .006, F - .008, s * .056 + .006, y + .006, F, CHR, .002); k.rod((s * .022, y, F + .004), (s * .022, y, F + .011), .0036, CHR, n=8)
        w = .038 / max(1, strings - 1); k.tube([(x * w * 1.25, -.085, F + .017), (x * w * .92, h1, F + .0205), (s * .022, y, F + .008)], .0009 if strings > 4 else .0015, CHR, 5)
    for y in (.052, -.015) if strings > 4 else (.02,): k.box(-.036, y - .018, F, .036, y + .018, F + .011, CREAM if hollow else BLK, .004, 3); [k.rod(((i - 2.5) * .0105, y, F + .011), ((i - 2.5) * .0105, y, F + .0125), .0026, CHR, n=8) for i in range(6)]
    k.box(-.042, -.094, F, .042, -.076, F + .015, CHR, .003, 2)
    if hollow: k.tube([(-.036, -.15, F + .006), (.036, -.15, F + .006)], .005, CHR, 8); [k.rod((s * .032, -.15, F), (s * .032, -.15, F + .012), .005, CHR, n=8) for s in (-1, 1)]
    for x, y in [(.088, -.11), (.115, -.075), (.06, -.135)][:3 if strings > 4 else 2]: k.turned([(.002, 0), (.011, 0), (.0095, .012), (.002, .0135)], (0, 0, 0), CREAM if hollow else BLK, 16); o = k.parts[-1][0]; o.rotation_euler = (-math.pi / 2, 0, 0); o.location = P(x, y, F); active(o); bpy.ops.object.transform_apply(location=True, rotation=True)
    k.done(name, .05, None, .6, .75)

def drums():
    """seen from the front (+z); whoever plays it sits behind at z = -.62"""
    reset(); k = Kit(); hoop = lambda c, r, d, col=CHR, t=.008: k.tube([tuple(np.array(c) + r * (np.array(d[0]) * math.cos(a) + np.array(d[1]) * math.sin(a))) for a in np.linspace(0, 2 * math.pi, 41)], t, col, 7)
    X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
    k.rod((0, .29, -.14), (0, .29, .24), .272, MAIN, n=56); [hoop((0, .29, z), .278, (X, Y), BLK, .013) for z in (-.14, .24)]; k.rod((0, .29, .24), (0, .29, .247), .262, CREAM, n=56)
    for s in (-1, 1): k.rod((s * .24, .2, .16), (s * .36, .005, .28), .008, CHR, n=8)
    for a in np.arange(8) * math.pi / 4 + .39: k.rod((.281 * math.cos(a), .29 + .281 * math.sin(a), -.1), (.281 * math.cos(a), .29 + .281 * math.sin(a), .2), .0045, CHR, n=6)
    def drum(x, y, z, r, h, tilt=0., legs=False):
        up = np.array((0, math.cos(tilt), -math.sin(tilt))); c = np.array((x, y, z)); f = np.array((0, math.sin(tilt), math.cos(tilt))); a, b = c - up * h / 2, c + up * h / 2
        k.rod(tuple(a), tuple(b), r, MAIN, n=40); hoop(b, r + .003, (X, f)); hoop(a, r + .003, (X, f)); k.rod(tuple(b), tuple(b + up * .004), r - .004, CREAM, n=40)
        for q in np.arange(6) * math.pi / 3: e = np.array(X) * math.cos(q) * (r + .006) + f * math.sin(q) * (r + .006); k.rod(tuple(a + e), tuple(b + e), .004, CHR, n=6)
        if legs: [k.rod((x + math.sin(q) * (r + .01), y + .05, z + math.cos(q) * (r + .01)), (x + math.sin(q) * (r + .02), .004, z + math.cos(q) * (r + .02)), .007, CHR, n=8) for q in (.5, 2.6, 4.7)]
    drum(-.17, .74, .02, .135, .17, .34); drum(.17, .74, .02, .15, .18, .34); drum(.47, .42, -.32, .2, .36, 0, True); drum(-.36, .6, -.34, .172, .13, .06)
    for s in (-1, 1): k.rod((s * .04, .54, .03), (s * .05, .72, .03), .009, CHR, n=10)
    tri = lambda x, z, h: [k.rod((x, .24, z), (x + math.sin(q) * .24, .01, z + math.cos(q) * .24), .007, CHR, n=8) for q in (.3, 2.4, 4.5)] + [k.rod((x, .1, z), (x, h, z), .0085, CHR, n=10)]
    cym = lambda x, y, z, r, tilt: (k.turned([(.002, .012), (.028, .01), (.036, .0), (r * .7, -.01), (r, -.02), (r * .7, -.013), (.036, -.003)], (0, 0, 0), hexc(0xd2a244), 44), setattr(k.parts[-1][0], 'rotation_euler', (tilt, 0, 0)), setattr(k.parts[-1][0], 'location', P(x, y, z)), active(k.parts[-1][0]), bpy.ops.object.transform_apply(location=True, rotation=True))
    tri(-.36, -.34, .5); tri(-.68, -.28, .86); cym(-.68, .84, -.28, .17, 0); cym(-.68, .87, -.28, .17, 0); tri(-.6, .16, 1.1); cym(-.6, 1.1, .16, .215, -.24); tri(.6, .04, .98); cym(.6, .98, .04, .235, -.2)
    tri(0, -.68, .46); k.turned([(.002, 0), (.13, .0), (.155, .02), (.155, .05), (.13, .07), (.002, .074)], (0, .45, -.68), BLK, 32)
    k.box(-.09, .0, -.4, -.02, .02, -.18, CHR, .004)
    k.done('drumkit', .2, 0, .5, .7)

def amp():
    reset(); k = Kit(); k.box(-.36, .06, -.15, .36, .72, .15, BLK, .022, 4); k.box(-.325, .1, .14, .325, .685, .158, ACC, .008, 2); k.box(-.34, .74, -.14, .34, .97, .14, BLK, .02, 4); k.box(-.315, .85, .13, .315, .95, .147, ACC, .006); k.box(-.315, .762, .13, .315, .835, .146, hexc(0xc79a4a), .004)
    for i in range(7): k.rod((-.24 + i * .075, .798, .145), (-.24 + i * .075, .798, .166), .0135, BLK, .011, n=18)
    k.rod((.26, .798, .145), (.26, .798, .155), .009, hexc(0xe04a30), n=12); k.tube([(-.1, .97, 0), (-.09, 1.0, 0), (.09, 1.0, 0), (.1, .97, 0)], .011, DARK, 10)
    for x in (-.28, .28): k.rod((x, 0, -.08), (x, .06, -.08), .025, DARK, n=16); k.rod((x, 0, .08), (x, .06, .08), .025, DARK, n=16)
    for x, y in ((-.17, .25), (.17, .25), (-.17, .54), (.17, .54)): k.turned([(.128, 0), (.13, .004), (.122, .005), (.09, .002), (.002, .003)], (0, 0, 0), lambda p: np.tile((0, .82, 0), (len(p), 1)), 36); o = k.parts[-1][0]; o.rotation_euler = (-math.pi / 2, 0, 0); o.location = P(x, y, .157); active(o); bpy.ops.object.transform_apply(location=True, rotation=True)
    k.done('amp', .16, 0, .5, .75)

def micstand():
    """1.5 m to the microphone, which points back at the singer (towards -z)"""
    reset(); k = Kit(); k.turned([(.002, 0), (.15, 0), (.152, .012), (.14, .02), (.03, .028), (.014, .05), (.002, .052)], (0, 0, 0), DARK, 40); k.rod((0, .03, 0), (0, .9, 0), .0115, BLK, n=16); k.rod((0, .86, 0), (0, .93, 0), .018, BLK, n=16, ease=.003); k.rod((0, .9, 0), (0, 1.44, 0), .0085, CHR, n=16)
    k.rod((0, 1.42, 0), (0, 1.462, -.014), .014, BLK, n=14, ease=.003); k.rod((0, 1.438, .06), (0, 1.476, -.09), .012, BLK, .018, n=20); k.turned([(.002, .034), (.017, .029), (.026, .012), (.026, -.004), (.02, -.018), (.002, -.02)], (0, 1.482, -.11), hexc(0x8b9095), 26)
    k.tube([(0, 1.438, .06), (.02, 1.4, .09), (.035, 1.25, .07), (.03, .9, .04), (.03, .4, .05), (.06, .06, .11), (.16, .008, .2)], .0042, BLK, 7); k.done('micstand', .06, 0, .6, .75)

def build():
    guitar('guitar_semi', [(0, .19), (-.1, .235), (-.165, .19), (-.15, .1), (-.115, .02), (-.17, -.06), (-.2, -.16), (-.14, -.245), (0, -.265), (.14, -.245), (.2, -.16), (.17, -.06), (.115, .02), (.15, .1), (.165, .19), (.1, .235)], .046, .335, 6, True)
    guitar('guitar_solid', [(-.03, .15), (-.075, .22), (-.125, .24), (-.135, .16), (-.112, .05), (-.145, -.05), (-.155, -.15), (-.1, -.215), (0, -.225), (.1, -.215), (.158, -.13), (.14, -.03), (.105, .05), (.12, .13), (.1, .19), (.045, .16)], .04, .365, 6)
    guitar('bass_guitar', [(-.03, .15), (-.075, .24), (-.13, .285), (-.142, .18), (-.112, .06), (-.14, -.05), (-.15, -.17), (-.09, -.235), (.02, -.24), (.12, -.2), (.16, -.11), (.13, -.01), (.105, .06), (.12, .14), (.1, .2), (.045, .16)], .042, .56, 4)
    drums(); amp(); micstand(); save('stage')
