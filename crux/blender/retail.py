"""The climbing shop and the hire store: shoes, helmets, ropes, chalk, and the fixtures they sit on.
Pure red and pure green are stand-ins, as in gear.py: the game swaps them for each product's own colours."""
from shop import *
from mathutils.bvhtree import BVHTree
R, GRN, RUB, FOAM = (1, 0, 0), (0, 1, 0), hexc(0x26282c), hexc(0x4a4f57)
def light(name, k, reach, dark, tris, sharp=.8): k.finish(name, reach, dark, sharp, None, tris)

# ---- shoes
def upper(voxel=.0032):
    b = [B((0, .043, -.086), (.0295, .037, .029), R), B((-.001, .046, -.035), (.0325, .038, .065), R), B((.003, .036, .045), (.0405, .029, .066), R), B((.011, .026, .1), (.029, .0205, .036), R), limb((0, .06, -.062), (0, .093, -.07), .0285, .0265, R), Slab((.003, .012, .012), (.031, .009, .1), R, .008)]
    return sculpt(b, voxel, .009, [B((0, .112, -.066), (.0205, .05, .0325), INKY), Slab((0, -.02, 0), (.2, .02, .3), INKY, .001)])
def wrap(k, tree, centre, axis, a0, a1, w, t, section, n=14, lift=.0012):
    """a strap laid round the shoe: points found by looking outwards from its middle"""
    c = np.array(centre, float); ax = np.array(axis, float) / np.linalg.norm(axis); u = np.cross(ax, (0, 1, 0)); u /= np.linalg.norm(u); v = np.cross(u, ax); pts = []
    for a in np.linspace(a0, a1, n):
        d = u * math.sin(a) + v * math.cos(a); far = c + d * .15; hit = tree.ray_cast(P(*far), P(*-d))[0]
        if hit is not None: pts.append(np.array([hit[0], hit[2], hit[1]]) + d * lift)
    p = np.array(pts); q = p.copy(); q[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4; return G.ribbon(k, q, ax, w, t, section)
def shoeparts(k, tris, straps=2, rand=True):
    hi = upper(); tree = BVHTree.FromObject(hi, bpy.context.evaluated_depsgraph_get()); lo = lighter(hi, tris); p = verts(lo); bpy.data.objects.remove(hi)
    line = .0165 + .0215 * smoothstep((p[:, 2] - .062) / .05) + .032 * smoothstep((-.074 - p[:, 2]) / .03); inside = (np.hypot(p[:, 0], (p[:, 2] + .066) * .7) < .0215) & (p[:, 1] > .062); c = np.where((p[:, 1] < line)[:, None], RUB, R)
    toe = (np.abs(p[:, 1] - line - .012) < .0035) & (p[:, 2] > .05); c = np.where(toe[:, None], np.array(R) * .72, c); c = np.where(inside[:, None], FOAM, c); k.parts.append((lo, lambda _, c=c: c))
    for i, (z, tilt) in enumerate(((-.008, .2), (.03, -.1))[:straps]):
        wrap(k, tree, (0, .034, z), (.1, tilt, 1), -1.5, 1.35, .0105, .0016, G.strap(GRN)); wrap(k, tree, (0, .034, z), (.1, tilt, 1), .52, 1.2, .0085, .0018, G.strap(RUB), 7, .0032)
    G.ribbon(k, G.through([(0, .066, -.1125), (0, .094, -.1065), (0, .112, -.102), (0, .111, -.094), (0, .092, -.0925)], 6 if tris > 700 else 3), (1, 0, 0), .0085, .0013, G.strap(GRN))
    if tris > 700: k.box(-.012, .046, -.1165, .012, .06, -.112, GRN, .001)
def smoothstep(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def shoes():
    reset(); k = Fit(); shoeparts(k, 1150); light('shop_shoe', k, .05, .5, 2300)
    reset(); k = Fit(); shoeparts(k, 330, 1); k.box(-.011, .05, -.1178, .011, .07, -.1125, PAPER, 0); light('hire_shoe', k, .05, .5, 430)

# ---- helmets, rope, harness
def helmet():
    reset(); k = Fit(); V = lambda x, z, a, l=.05: limb((x + math.sin(a) * l, .2, z + math.cos(a) * l), (x - math.sin(a) * l, .2, z - math.cos(a) * l), .0085, .0085, INKY)
    shell = [B((0, .05, 0), (.112, .09, .137), R), B((0, .06, -.02), (.095, .078, .1), R), B((0, .036, .08), (.09, .046, .068), R)]
    cut = [B((0, .033, 0), (.1, .088, .124), INKY), Slab((0, -.06, 0), (.3, .06, .3), INKY, .001)] + [limb((s * x, .1 if x > .04 else .125, z + .03), (s * x * 1.02, .24 if x < .04 else .15, z - .03), .0085, .0085, INKY) for s in (-1, 1) for x, z in ((.027, .06), (.027, -.035), (.079, .04), (.079, -.045))]
    hi = sculpt(shell, .0042, .03, cut); lo = lighter(hi, 2500); p = verts(lo); bpy.data.objects.remove(hi); e = (p[:, 0] / .106) ** 2 + ((p[:, 1] - .042) / .0895) ** 2 + (p[:, 2] / .131) ** 2; c = np.where((e < 1.0)[:, None], FOAM, R); c = np.where(((p[:, 1] < .012) & (e >= 1))[:, None], np.array(R) * .55, c); k.parts.append((lo, lambda _, c=c: c))
    for s in (-1, 1):
        for z in (.06, -.055): G.ribbon(k, G.through([(s * .099, .02, z), (s * .098, -.01, z * .8), (s * .088, -.045, .008)], 5), (0, 0, 1), .006, .0011, G.strap(RUB))
        G.ribbon(k, G.through([(s * .088, -.045, .008), (s * .06, -.078, .014), (s * .012, -.09, .016)], 6), (0, 0, 1), .006, .0011, G.strap(RUB))
    k.box(-.016, -.098, .008, .016, -.084, .025, INKY, .003); k.rod((0, .012, -.128), (0, .012, -.142), .02, GRN, n=18, ease=.003); k.tube([(-.09, .004, -.03), (-.075, .004, -.09), (0, .008, -.126), (.075, .004, -.09), (.09, .004, -.03)], .0055, INKY, 6)
    light('helmet', k, .06, .45, 2900)
def fleck(n, every=5): return lambda p, n=n: np.where((((np.arange(len(p)) // n) * 2 + (np.arange(len(p)) % n)) % every < 1)[:, None], GRN, R).astype(float)
def ropes():
    reset(); k = Fit(); q = rnd(3); r = .0056                                          # a coil hung up: long loops, a neat wrap, one loop to hang by
    for i in range(13):
        a, h, z = .083 + .012 * q.random(), .215 + .02 * q.random(), (i % 4 - 1.5) * .0125 + .004 * (q.random() - .5); w = .7 * (q.random() - .5); t = np.linspace(0, 2 * math.pi, 25)[:-1]; pin = 1 - .74 * np.exp(-((np.cos(t) * h - .1) / .055) ** 2)
        P0 = [(a * math.sin(u) * pn * (1 + .03 * (i % 3)) + .01 * w * math.cos(u), -.235 + h * math.cos(u), z * (1 - .25 * abs(math.cos(u))) + .006 * math.sin(2 * u + i)) for u, pn in zip(t, pin)]; k.tube(P0 + P0[:1], r, None, 6); k.parts[-1] = (k.parts[-1][0], fleck(6))
    for j in range(6): k.tube([(math.cos(u) * .036, -.158 + j * .0108 + .003 * math.sin(u), math.sin(u) * .034) for u in np.linspace(0, 6.2832, 15)], r, None, 6); k.parts[-1] = (k.parts[-1][0], fleck(6))
    k.tube([(-.006, -.1, .0), (-.022, -.05, .004), (-.016, -.012, .0), (0, .0, 0), (.016, -.012, 0), (.022, -.05, -.004), (.006, -.1, 0)], r, None, 6); k.parts[-1] = (k.parts[-1][0], fleck(6)); light('rope_coil', k, .05, .4, 9000)
    reset(); k = Fit(); pts = []                                                       # a rope just off the reel, flaked into a round
    for i in range(16):
        lay = i // 4; rad = .078 + (i % 4) * .024 - lay * .005; tilt, ph = .006 * (q.random() - .5), q.random() * 6; pts = [(math.cos(u) * rad * (1 + .05 * math.sin(3 * u + ph)), .0095 + lay * .0165 + tilt * math.sin(u) + .004 * math.sin(2 * u + ph), math.sin(u) * rad * (1 + .05 * math.cos(2 * u + ph))) for u in np.linspace(0, 6.2832, 25)]; k.tube(pts, .0092, None, 6); k.parts[-1] = (k.parts[-1][0], fleck(6))
    for a in (.4, 2.5, 4.6): k.tube([(math.cos(a) * (.114 + math.cos(u) * .058), .034 + math.sin(u) * .042, math.sin(a) * (.114 + math.cos(u) * .058)) for u in np.linspace(0, 6.2832, 13)], .004, RUB, 5)
    light('rope_round', k, .05, .4, 9000)
    reset(); k = Fit(); G.harness(k); G.shift(k, 0, lambda p: np.stack([p[:, 0] * .86, p[:, 1] - .035, p[:, 2] * .42 + .02 * np.cos(p[:, 0] * 14)], 1))
    for s in (-1, 1): n = len(k.parts); G.legloop(k); G.shift(k, n, lambda p: np.stack([s * (p[:, 0] * .86 + .088), p[:, 1] * 1.1 - .2 + p[:, 2] * .12, p[:, 2] * .5 + s * .012], 1))
    for o, _ in k.parts: facing_out(o)
    light('harness_shelf', k, .06, .45, 4600, .9)

# ---- small things
def smalls():
    reset(); k = Fit(); hi = sculpt([Slab((0, .078, 0), (.062, .078, .027), R, .024), Slab((0, .166, 0), (.063, .03, .0045), R, .003)], .0045, .03, ripple=lambda p: .0022 * np.sin(p[:, 0] * 95 + p[:, 1] * 40) * np.exp(-((p[:, 1] - .135) / .025) ** 2) + .001 * np.sin(p[:, 1] * 120 + p[:, 0] * 30)); lo = lighter(hi, 620); bpy.data.objects.remove(hi); k.parts.append((lo, lambda p: np.where((p[:, 1] > .176)[:, None], np.array(R) * .75, R)))
    k.box(-.044, .06, .03, .044, .122, .0365, PAPER, .0012); k.box(-.034, .096, .0362, .034, .111, .0373, RUB, 0); k.box(-.034, .078, .0362, .018, .085, .0373, RUB, 0); k.rod((0, .034, .024), (0, .034, .0325), .019, GRN, n=20); k.rod((0, .034, .031), (0, .034, .0334), .0155, WHITE, n=20); light('chalk_pouch', k, .05, .5, 900)
    reset(); k = Fit(); k.turned([(.001, 0), (.026, 0), (.029, .004), (.029, .12), (.024, .134), (.012, .139), (.001, .139)], (0, 0, 0), R, 22); k.turned([(.001, .137), (.0145, .137), (.0145, .154), (.008, .158), (.006, .172), (.001, .173)], (0, 0, 0), GRN, 18); k.turned([(.0292, .03), (.0298, .031), (.0298, .1), (.0292, .101)], (0, 0, 0), PAPER, 22); k.box(-.016, .072, .0288, .016, .084, .0302, RUB, 0); k.box(-.016, .05, .0288, .008, .056, .0302, RUB, 0); light('chalk_bottle', k, .04, .5, 500)
    reset(); k = Fit(); 
    for i, (x, y, z, yaw) in enumerate(((-.04, 0, 0, .06), (.043, 0, .004, -.05), (.002, .056, -.002, .12))): k.box(x - .037, y, z - .037, x + .037, y + .053, z + .037, WHITE, .004, 2, rot=(0, yaw, 0)); n = len(k.parts); k.box(x - .0378, y + .011, z - .0378, x + .0378, y + .043, z + .0378, R if i != 1 else GRN, .003, 1, rot=(0, yaw, 0)); k.box(x - .02, y + .021, z + .036, x + .02, y + .034, z + .0392, PAPER, 0, rot=(0, yaw, 0))
    light('chalk_blocks', k, .05, .5, 500)
    reset(); k = Fit()
    for x, y, h, r, c in ((-.038, 0, .024, .036, R), (-.038, .025, .024, .036, WHITE), (-.036, .05, .024, .034, GRN), (.04, 0, .036, .036, WHITE), (.04, .037, .024, .035, R)): k.turned([(.019, .001), (r, 0), (r + .0006, h * .5), (r, h), (.019, h - .001)], (x, y, .0), c, 24); k.turned([(.0165, h), (.0195, h), (.0195, 0), (.0165, 0), (.0165, h)], (x, y, 0), CORK, 18)
    light('finger_tape', k, .04, .5, 700)
    reset(); k = Fit(); k.turned([(.001, 0), (.04, 0), (.043, .004), (.047, .088), (.043, .088), (.04, .008), (.001, .008)], (0, 0, 0), R, 24)
    for i in range(6):
        a = i * 1.05; d = np.array([math.cos(a) * .022, .012, math.sin(a) * .022]); e = np.array([math.cos(a) * .05, .19 + .012 * (i % 3), math.sin(a) * .045]); u = (e - d) / np.linalg.norm(e - d); k.rod(d, d + u * .1, .006, WALNUT if i % 2 else OAK, .0075, n=8, ease=.001); k.rod(d + u * .098, e, .0085, WALNUT if i % 2 else OAK, .0095, n=8, ease=.002); s = np.cross(u, (0, 1, 0)); s /= np.linalg.norm(s)
        for t in (.0, .33, .66, 1): m = d + (e - d) * (.72 + .23 * t); k.rod(m + s * .006, m + s * .024, .0062, RUB if i % 3 else CREAM, .0072, n=7)
    light('brush_pot', k, .05, .45, 1400)
    reset(); k = Fit()                                                                 # a down jacket on a hanger, side on to the room
    k.tube([(0, .03, -.012), (0, .042, .004), (0, .03, .02), (0, .012, .016), (0, -.02, 0), (0, -.045, 0)], .0032, CHROME, 7)
    quilt = lambda p: -.0085 * (1 - np.abs(np.sin((p[:, 1] - .12 * np.abs(p[:, 2])) * 44)) ** .45) * np.clip((-.085 - p[:, 1]) / .03, 0, 1)
    body = [Slab((0, -.345, 0), (.034, .265, .165), R, .032), limb((0, -.08, .03), (0, -.135, .165), .031, .036, R), limb((0, -.08, -.03), (0, -.135, -.165), .031, .036, R), limb((0, -.045, .012), (0, -.095, 0), .044, .05, GRN)]
    arm = [limb((.004, -.14, s * .183), (.012, -.38, s * .218), .04, .034, R) for s in (-1, 1)] + [limb((.012, -.38, s * .218), (.018, -.565, s * .208), .034, .028, R) for s in (-1, 1)]
    hi = sculpt(body + arm, .0068, .009, ripple=quilt); lo = lighter(hi, 2200); bpy.data.objects.remove(hi); k.parts.append((lo, lambda p: np.where((p[:, 1] > -.09)[:, None] & (np.abs(p[:, 2]) < .07)[:, None], GRN, R)))
    for s in (-1, 1): k.turned([(.021, .0), (.024, .004), (.0225, .012), (.024, .02), (.0225, .028), (.0245, .036), (.02, .044)], (.0185, -.612, s * .2065), np.array(GRN) * .8, 14); k.turned([(.021, .001), (.001, .012)], (.0185, -.612, s * .2065), INKY, 14)
    k.box(-.036, -.618, -.155, .036, -.585, .155, np.array(GRN) * .8, .012, 3); k.box(.034, -.3, .05, .0385, -.25, .115, GRN, .002); k.tube([(0, -.05, .247), (-.004, -.12, .262), (-.002, -.16, .262)], .0012, INKY, 4); k.box(-.022, -.225, .262, .018, -.155, .2645, PAPER, .001); k.box(-.014, -.185, .264, .006, -.175, .2652, RUST, 0); light('hung_jacket', k, .06, .42, 2900)

# ---- fixtures
def slatwall(k, x0, x1, y0, y1, z, color=BIRCH, h=.098):
    """boards with a slot between, the shop-fitter's favourite"""
    k.box(x0, y0, z - .022, x1, y1, z - .012, dim(color, .4), 0); n = max(1, round((y1 - y0) / h)); s = (y1 - y0) / n
    for i in range(n): k.wood(x0, y0 + i * s + .005, z - .014, x1, y0 + (i + 1) * s - .005, z, color, X, .003, 1)
def shoebox(k, x, y, z, w, h, d, c, lid=None, yaw=0.):
    n = len(k.parts); k.box(-w / 2, 0, -d / 2, w / 2, h * .8, d / 2, c, .002, 1); k.box(-w / 2 - .003, h * .72, -d / 2 - .003, w / 2 + .003, h, d / 2 + .003, lid or dim(c, .82), .003, 1); k.box(-w * .3, h * .2, d / 2, w * .02, h * .58, d / 2 + .0015, PAPER, 0); k.box(-w * .27, h * .42, d / 2 + .001, -w * .04, h * .5, d / 2 + .002, INKY, 0); k.box(-w * .27, h * .27, d / 2 + .001, -w * .12, h * .33, d / 2 + .002, INKY, 0)
    k.tilted(n, (x, y, z), 0, yaw)
def ticket(k, x, y, z): k.box(x - .032, y, z, x + .032, y + .03, z + .003, PAPER, 0); k.box(x - .024, y + .011, z + .003, x + .004, y + .02, z + .0036, INKY, 0); k.box(x + .01, y + .011, z + .003, x + .024, y + .02, z + .0036, RUST, 0)
def backing(k, x0, x1, y0, y1, z, color=BIRCH, n=3):
    """the side nobody sells from: ply panels in a batten frame, facing -z"""
    w = (x1 - x0) / n
    for i in range(n): k.wood(x0 + i * w + .004, y0, z - .006, x0 + (i + 1) * w - .004, y1, z + .004, dim(color, .92 + .06 * (i % 2)), Y, .001, 1)
    for i in range(n + 1): x = min(max(x0 + i * w, x0 + .03), x1 - .03); k.wood(x - .03, y0, z - .022, x + .03, y1, z - .005, dim(color, .8), Y, .003, 1)
    for y in (y0 + .03, (y0 + y1) / 2, y1 - .03): k.wood(x0 + .06, y - .03, z - .02, x1 - .06, y + .03, z - .005, dim(color, .8), X, .003, 1)
def fixtures():
    # the shoe wall: slats behind, slim oak ledges with lit undersides, and stacked boxes in the base
    reset(); k = Fit(); W = 2; H = 2.05; q = rnd(6); COL = [RUST, CREAM, TEAL, MUSTARD]
    k.box(.05, .0, .03, W - .05, .07, .5, INKY, 0); k.wood(.03, .06, .02, W - .03, .1, .57, OAK, X, .005); k.wood(.0, .56, .02, W, .6, .58, OAK, X, .008); k.box(.05, .1, .04, W - .05, .56, .06, dim(OAK, .5), 0)
    for x in (.03, .985, W - .06): k.wood(x, .1, .04, x + .03, .56, .55, OAK, Y, .003)
    for x in (.0, W - .05): k.wood(x, 0, .02, x + .05, H, .11, WALNUT, Y, .006)
    for b in range(2):
        for i in range(3):
            y = .1
            for j in range(3): h = .128 + .012 * q.random(); shoebox(k, .225 + b * .955 + i * .305, y, .3 + .02 * q.random(), .285, h, .4, COL[int(q.integers(4))], yaw=.05 * (q.random() - .5)); y += h + .001; 
    slatwall(k, .05, W - .05, .6, 1.84, .1); backing(k, .05, W - .05, .1, 2.04, .055, OAK)
    for j in range(3):
        y = .76 + j * .4; k.wood(.07, y - .022, .095, W - .07, y, .41, OAK, X, .005); k.box(.09, y - .03, .37, W - .09, y - .022, .385, hexc(0xfff3d2), 0); k.box(.07, y - .024, .409, W - .07, y + .014, .414, CHROME, .001, 1)
        for i in range(5): ticket(k, .24 + i * .38, y - .02, .414)
        for x in (.12, 1.0, W - .12): k.box(x - .006, y - .075, .1, x + .006, y - .02, .32, INKY, .002, 1)
    k.box(.05, 1.845, .06, W - .05, 2.04, .13, hexc(0x24525a), .006); k.wood(.0, 2.04, .02, W, 2.075, .3, OAK, X, .006); k.box(.12, 2.033, .24, W - .12, 2.041, .26, hexc(0xfff3d2), 0)
    potplant(k, (1.78, 2.075, .16), .24, .06, WHITE, 4, 16); shoebox(k, .4, 2.075, .16, .29, .125, .2, RUST, yaw=.1); shoebox(k, .41, 2.2, .16, .28, .12, .19, CREAM, yaw=-.08)
    k.finish('shoe_wall', .14, .42)
    # hardware wall: a black frame, two rows of harness pegs, a rail for quickdraws, and helmets below
    reset(); k = Fit()
    for x in (.0, W - .05): k.box(x, 0, .3, x + .05, 2.02, .36, INKY, .005); k.box(x, 0, .06, x + .05, .05, .76, INKY, .008)
    slatwall(k, .05, W - .05, .52, 1.9, .335); backing(k, .05, W - .05, .1, 1.9, .3, BIRCH); k.box(.05, .1, .3, W - .05, .52, .315, dim(BIRCH, .8), 0)
    k.box(.36, 1.88, .32, 1.64, 2.15, .353, RUST, .008); k.wood(.02, .1, .3, W - .02, .135, .74, OAK, X, .006); k.wood(.02, .47, .3, W - .02, .505, .7, OAK, X, .006); k.box(.02, .47, .698, W - .02, .52, .703, CHROME, .001, 1)
    for x in (.02, W - .045): k.wood(x, .13, .33, x + .025, .48, .7, OAK, Y, .003)
    for y in (1.84, 1.05):
        for i in range(5): x = .26 + i * .37; k.rod((x, y, .33), (x, y, .57), .0065, CHROME, n=10); k.rod((x, y, .565), (x, y, .578), .0105, INKY, n=12, ease=.002); k.rod((x, y, .334), (x, y, .342), .02, CHROME, n=14); ticket(k, x + .115, y + .02, .335)
    k.rod((.12, 1.385, .42), (W - .12, 1.385, .42), .007, CHROME, n=10); [k.rod((x, 1.385, .33), (x, 1.385, .42), .007, CHROME, n=8) for x in (.14, 1, W - .14)]
    for i in range(4): ticket(k, .3 + i * .467, .478, .703)
    for i, x in enumerate((.32, .78, 1.24, 1.68)): shoebox(k, x, .135, .52, .36, .15, .3, (CREAM, TEAL, RUST, CREAM)[i], yaw=.04 * (i % 2)); shoebox(k, x + .01, .286, .52, .34, .14, .29, (MUSTARD, CREAM, TEAL, RUST)[i], yaw=-.03) if i != 2 else None
    k.finish('hardware_wall', .14, .42)
    # chalk and small things: two shelves, then pegs of chalk bags
    reset(); k = Fit(); H = 1.5
    k.box(.05, 0, .03, W - .05, .07, .46, INKY, 0); k.wood(.02, .06, .02, W - .02, .1, .56, OAK, X, .006); backing(k, .05, W - .05, .1, H - .01, .06, OAK)
    for x in (.0, W - .05): k.wood(x, 0, .02, x + .05, H + .02, .11, WALNUT, Y, .006)
    for x in (.02, W - .05): k.plate([(-.0, 0), (.0, 0)], 0, 0, INKY) if 0 else k.wood(x, .09, .03, x + .03, .74, .4, OAK, Y, .004)
    slatwall(k, .05, W - .05, .1, H, .1)
    for y, z1 in ((.42, .5), (.74, .42)): k.wood(.02, y - .024, .095, W - .02, y, z1, OAK, X, .005); k.box(.02, y - .026, z1 - .002, W - .02, y + .02, z1 + .003, CHROME, .001, 1); [ticket(k, .22 + i * .312, y - .022, z1 + .003) for i in range(6)]; k.box(.06, y - .032, z1 - .04, W - .06, y - .024, z1 - .025, hexc(0xfff3d2), 0)
    for i in range(5): shoebox(k, .26 + i * .37, .1, .3, .33, .135, .36, (CREAM, RUST, CREAM, TEAL, MUSTARD)[i], yaw=.04 * (i % 3 - 1)); shoebox(k, .265 + i * .37, .236, .3, .31, .125, .34, (TEAL, CREAM, MUSTARD, CREAM, RUST)[i], yaw=-.03 * (i % 2)) if i != 3 else None
    for y, z1 in ((1.06, .3), (1.38, .3)):
        for i in range(6): x = .22 + i * .312; k.rod((x, y, .095), (x, y, z1), .0055, CHROME, n=8); k.rod((x, y, z1 - .004), (x, y, z1 + .008), .009, INKY, n=10, ease=.002); k.rod((x, y, .099), (x, y, .106), .017, CHROME, n=12)
    k.wood(.0, H, .01, W, H + .035, .42, OAK, X, .008); k.wood(.6, H + .03, .25, 1.4, H + .335, .285, WALNUT, X, .008); k.box(.63, H + .05, .283, 1.37, H + .31, .294, hexc(0x24525a), .003)
    potplant(k, (1.72, H + .035, .2), .28, .07, RUST, 7, 17); k.turned([(.001, 0), (.07, 0), (.076, .008), (.08, .14), (.074, .14), (.07, .012), (.001, .012)], (.28, H + .035, .2), CREAM, 28); k.sculpture([B((0, 0, 0), (.068, .035, .068), WHITE)], .008, .004, 260, ripple=lambda p: .004 * np.sin(p[:, 0] * 90) * np.sin(p[:, 2] * 80), at=(.28, H + .165, .2))
    k.finish('chalk_wall', .14, .42)
    # the till: slats round a lit glass case of hardware
    reset(); k = Fit(); path = [(W - .1, .98)] + rounded(.1, .98, W - .1, 1.72, (.14, .14, .02, .02), 7)[:14] + [(.1, .98)]
    k.outline(rounded(.12, .98, W - .12, 1.69, (.12, .12, .02, .02), 7), 0, .08, INKY, 0); k.outline(rounded(.1, .98, W - .1, 1.7, (.13, .13, .02, .02), 7), .08, .5, dim(TEAL, .6), 0); tambour(k, path, .09, .5, TEAL, .043, .02, wood=False)
    k.wood(.07, .49, .96, W - .07, .525, 1.75, OAK, X, .006); k.box(.1, .52, .98, W - .1, .97, 1.36, dim(TEAL, .8), .003); k.box(.1, .53, 1.36, W - .1, .97, 1.37, CREAM, 0); k.wood(.0, .97, .92, W, 1.05, 1.82, OAK, X, .012, 3)
    for x in (.085, W - .11): k.box(x, .52, 1.69, x + .025, .975, 1.715, hexc(0xb88a4a), .002)
    k.box(.12, .955, 1.6, W - .12, .968, 1.66, hexc(0xfff3d2), 0); k.box(.12, .74, 1.37, W - .12, .748, 1.6, hexc(0xc7dad8), .001)
    for i in range(6): k.rod((.28 + i * .29, .93, 1.36), (.28 + i * .29, .93, 1.42), .004, CHROME, n=8); label(k, .28 + i * .29, .53, 1.62, .08, .04, PAPER, 1)
    # on top: the screen, a reader, snack bars in a tray, bags and a bowl of key-ring krabs
    k.box(.39, 1.17, 1.235, .87, 1.475, 1.26, INKY, .007, 3); k.rod((.63, 1.06, 1.29), (.63, 1.3, 1.27), .012, CHROME, n=14); k.outline(rounded(.52, 1.2, .74, 1.38, .03), 1.05, 1.062, CHROME, .003); k.box(.6, 1.3, 1.26, .66, 1.34, 1.263, RUST, .001)
    k.box(.42, 1.05, 1.0, .78, 1.064, 1.12, hexc(0xd8d9da), .004); [k.box(.43 + c * .0312, 1.064, 1.008 + r_ * .034, .456 + c * .0312, 1.07, 1.036 + r_ * .034, INKY, 0) for r_ in range(3) for c in range(11)]
    terminal(k, (1.08, 1.05, 1.68), .6); n = len(k.parts)
    for s in range(3): k.wood(1.34, 1.05 + s * .05, 1.62 - s * .1, 1.84, 1.066 + s * .05, 1.74 - s * .1, WALNUT, X, .002, 1); k.wood(1.34, 1.05 + s * .05, 1.735 - s * .1, 1.84, 1.09 + s * .05, 1.745 - s * .1, WALNUT, X, .002, 1); [k.box(1.352 + i * .061, 1.066 + s * .05, 1.635 - s * .1, 1.404 + i * .061, 1.105 + s * .05 + .004 * ((i + s) % 2), 1.728 - s * .1, (RUST, TEAL, MUSTARD, hexc(0xd9466f), CREAM)[(i // 2 + s) % 5], .006, 1) for i in range(8)]
    k.sculpture([B((0, .03, 0), (.075, .04, .075), WALNUT)], .006, .003, 420, cut=[B((0, .066, 0), (.068, .046, .068), WALNUT)], at=(.24, 1.05, 1.66)); [G.krab(k, (.24 + math.cos(i * 1.6) * .028, 1.088 + .004 * i, 1.66 + math.sin(i * 1.6) * .028), i * 1.1, .8, (RUST, TEAL, MUSTARD, CHROME, hexc(0x3f6fb0))[i % 5], CHROME, 'wire', tilt=1.3) for i in range(6)]
    for i in range(3): k.box(1.0 + i * .012, 1.05, 1.12 + i * .05, 1.24 + i * .012, 1.36, 1.15 + i * .05, CORK, .003, 1) if i == 0 else None
    k.box(1.02, 1.05, 1.18, 1.22, 1.3, 1.27, hexc(0xc9a273), .003); k.box(1.07, 1.12, 1.27, 1.17, 1.2, 1.2715, RUST, 0); [k.tube([(1.07, 1.29, z), (1.075, 1.36, z), (1.12, 1.385, z), (1.165, 1.36, z), (1.17, 1.29, z)], .004, CREAM, 6) for z in (1.19, 1.26)]
    k.finish('till', .14, .42)
    # hire shoes: a birch cubby, with the edges of the ply showing
    reset(); k = Fit(); H, N, D = 2.0, 6, .6; w = (W - .04) / N; ED = hexc(0xc99a63)
    k.box(.04, 0, .1, W - .04, .06, D - .04, INKY, 0); k.box(.02, .05, .09, W - .02, H, .102, dim(BIRCH, .72), 0); backing(k, .0, W, .05, H, .084, BIRCH)
    for r_ in range(N + 1): y = .05 + r_ * (H - .075) / N; k.wood(.0, y, .09, W, y + .024, D, BIRCH, X, .002, 1); k.box(.001, y + .003, D - .001, W - .001, y + .021, D + .0015, ED, 0)
    for i in range(N + 1): x = i * (W - .024) / N; k.wood(x, .05, .09, x + .024, H, D - .004, BIRCH, Y, .002, 1); k.box(x + .003, .05, D - .005, x + .021, H, D - .0025, ED, 0)
    k.wood(-.0, H, .07, W, H + .03, D + .02, OAK, X, .008); k.box(.35, H + .03, .2, 1.65, H + .26, .235, hexc(0x24525a), .008)
    bottle(k, (1.86, H + .03, .4), .24, .036, hexc(0x4f9bb0), INKY, pump=True); k.box(1.42, H + .03, .3, 1.78, H + .05, .52, WALNUT, .004)
    for i in range(6): n = len(k.parts); k.sculpture([limb((-.05, .018, 0), (.05, .018, 0), .019, .019, (RUST, CREAM, TEAL)[i % 3]), limb((.03, .018, 0), (.06, .02, .0), .021, .02, dim((RUST, CREAM, TEAL)[i % 3], .8))], .008, .006, 70, at=(1.5 + (i % 3) * .1, H + .05 + (.03 if i > 2 else 0), .4), yaw=1.3 + .2 * (i % 2))
    potplant(k, (.16, H + .03, .34), .3, .075, RUST, 9, 18); k.finish('hire_cubby', .12, .4)
    # the harness and rope store: a rail on castors, a shelf for helmets above and a tray for ropes below
    reset(); k = Fit()
    for x in (.05, W - .09):
        k.box(x, .1, .38, x + .04, 1.86, .42, INKY, .004); k.box(x - .01, .09, .08, x + .05, .13, .76, INKY, .008)
        for z in (.12, .72): k.rod((x + .005, .045, z), (x + .035, .045, z), .045, INKY, n=20, ease=.006); k.rod((x + .003, .045, z), (x + .037, .045, z), .02, CHROME, n=14); k.box(x + .008, .05, z - .02, x + .032, .1, z + .02, CHROME, .004)
    k.rod((.08, 1.7, .4), (W - .08, 1.7, .4), .0135, CHROME, n=16); k.wood(.03, 1.86, .16, W - .03, 1.89, .64, OAK, X, .008); k.box(.03, 1.89, .625, W - .03, 1.915, .632, INKY, .002, 1); k.wood(.09, .24, .14, W - .09, .27, .7, OAK, X, .008); k.box(.05, .235, .13, W - .05, .3, .145, INKY, .003, 1); k.box(.05, .235, .695, W - .05, .3, .71, INKY, .003, 1)
    for i in range(3): k.box(.14 + i * .62, .1, .42 - .2, .66 + i * .62, .235, .64, (TEAL, RUST, TEAL)[i], .03, 3) if 0 else None
    k.rod((.08, .86, .4), (W - .08, .86, .4), .011, CHROME, n=12) if 0 else None
    k.finish('rope_rail', .14, .42)
def clothes():
    reset(); k = Fit(); W = 2
    for x in (.05, W - .11): k.wood(x, 0, .1, x + .06, 2.0, .17, OAK, Y, .008); k.wood(x - .012, 0, .06, x + .072, .055, .8, OAK, Z, .01); k.rod((x + .03, .05, .72), (x + .03, 1.02, .16), .017, OAK, n=12)
    k.wood(.05, .24, .12, W - .05, .275, .64, WALNUT, X, .008); k.box(.05, 1.6, .125, W - .05, 2.0, .165, hexc(0x24525a), .008); k.rod((.08, 1.46, .45), (W - .08, 1.46, .45), .013, INKY, n=14)
    for x in (.12, W - .12): k.tube([(x, 1.46, .16), (x, 1.46, .45)], .011, INKY, 10); k.rod((x, 1.46, .158), (x, 1.46, .168), .028, INKY, n=16)
    q = rnd(2)
    for i in range(4):                                                                  # folded jumpers and tees
        y = .275
        for j in range(4 + i % 2): c = (RUST, CREAM, TEAL, MUSTARD, INKY)[int(q.integers(5))]; h = .036 + .01 * q.random(); k.box(.17 + i * .43, y, .2, .5 + i * .43, y + h, .54, c, .014, 3); k.box(.29 + i * .43, y + h * .3, .539, .37 + i * .43, y + h * .7, .5415, dim(c, .8), 0); y += h - .002
    k.finish('clothes_rail', .14, .42)
def build(only=None):
    for n, f in dict(shoes=shoes, helmet=helmet, ropes=ropes, smalls=smalls, fixtures=fixtures, clothes=clothes).items():
        if only in (None, n): f()
    save('retail', only)
