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
    drums(); amp(); micstand(); save('stage')
