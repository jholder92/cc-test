"""The working end of a gym: cubicles, vending, lockers, the staff room, the hold store, the stand and the soft play.
Each is drawn in its own footprint, x to the right and z towards whoever is using it, floor at y = 0."""
from shop import *
from kit import save
PEARL, MINT, FROST, STONE = hexc(0xe9e6dc), hexc(0x9fc4b8), hexc(0xcfe0e0), hexc(0xd9d5ca)
BLUE, GREEN, PLUM = hexc(0x3f7f9c), hexc(0x6a9a5b), hexc(0x7a5a86)

def cubicle(k, depth, high, back=PEARL):
    """partitions on steel feet, with a head rail and a tiled back"""
    for x in (.0, .965): k.box(x, .13, .02, x + .035, high, depth, dim(MINT, .86), .004); [k.rod((x + .0175, 0, z), (x + .0175, .14, z), .014, CHROME, n=14) for z in (.12, depth - .1)]; [k.turned([(.001, 0), (.034, 0), (.034, .006), (.016, .012), (.001, .012)], (x + .0175, 0, z), CHROME, 16) for z in (.12, depth - .1)]
    for x in (0, .925): k.box(x, .13, depth - .03, x + .075, high, depth, dim(MINT, .86), .004)
    k.box(-.004, high - .012, depth - .045, 1.004, high + .032, depth + .012, CHROME, .008, 3)
    k.box(.03, 0, 0, .97, high, .03, dim(STONE, .7), 0)
    for r in range(round((high - .02) / .16)):
        for c in range(7):
            a, b = max(.032, .032 + (c - .5 * (r % 2)) * .1455 + .003), min(.968, .032 + (c + 1 - .5 * (r % 2)) * .1455 - .003)
            if b - a > .02: k.box(a, .01 + r * .16, .028, b, .164 + r * .16, .038, dim(back if r != round(high / .16) - 4 else TEAL, .95 + .05 * ((r * 3 + c) % 2)), 0)
def door(name, h, c, glass=False):
    """hung on its left edge, opening inwards"""
    reset(); k = Fit()
    if glass:
        for a in ((0, .1, .012, h), (.836, .1, .848, h), (0, .1, .848, .112), (0, h - .012, .848, h)): k.box(a[0], a[1], -.012, a[2], a[3], .012, CHROME, .003)
        k.box(.01, .11, -.004, .84, h - .01, .004, FROST, 0)
        for i in range(9): k.box(.012, .62 + i * .07, .004, .838, .655 + i * .07, .0055, WHITE, 0)
    else: k.box(0, .13, -.016, .846, h, .016, c, .005, 3); k.box(.05, .2, .015, .796, h - .07, .019, dim(c, 1.08), .003)
    for y in (.32, h - .3): k.rod((.002, y, .0), (.002, y + .12, .0), .013, CHROME, n=12)
    k.box(.75, .98, .014, .81, 1.1, .024, CHROME, .005); k.rod((.78, 1.03, .02), (.78, 1.03, .06), .008, CHROME, n=10); k.rod((.78, 1.03, .055), (.68, 1.03, .055), .008, CHROME, n=10)
    k.turned([(.001, 0), (.017, 0), (.015, .006), (.001, .006)], (0, 0, 0), hexc(0x6fc08a), 18); n = len(k.parts) - 1; k.tilted(n, (.78, 1.075, .024), -math.pi / 2)
    k.box(.75, .98, -.026, .81, 1.1, -.014, CHROME, .005); k.finish(name, .1)
def toilet():
    """a wall-hung pan on a boxed-in cistern, loo roll, brush and a bin"""
    reset(); k = Fit(); cubicle(k, 1.6, 2.02)
    k.box(.03, 0, .036, .97, 1.16, .2, dim(TEAL, .92), .003); k.wood(.02, 1.16, .034, .98, 1.19, .215, OAK, X, .005); k.box(.42, .93, .199, .58, 1.03, .207, CHROME, .008, 3)
    for x in (.46, .54): k.turned([(.001, 0), (.024, 0), (.022, .005), (.001, .006)], (0, 0, 0), WHITE, 20); k.tilted(len(k.parts) - 1, (x, .98, .207), -math.pi / 2)
    pan = [(x, z) for x, z in [(.5 + .178 * math.copysign(abs(math.cos(t)) ** .85, math.cos(t)), .44 + (.235 if math.sin(t) > 0 else .2) * math.copysign(abs(math.sin(t)) ** .8, math.sin(t))) for t in np.linspace(0, 2 * math.pi, 40, endpoint=False)]]
    grow = lambda s, dz=0: [(.5 + (x - .5) * s, .44 + (z - .44) * s + dz) for x, z in pan]
    n, rows = len(pan), [(grow(.5, -.1), .1), (grow(.72, -.05), .17), (grow(.93), .28), (grow(1.0), .375), (grow(1.0), .4), (grow(.8), .4), (grow(.7), .33), (grow(.35), .25), (grow(.05), .245)]
    k.add(facing_out(link('pan', [P(x, y, z) for q, y in rows for x, z in q], [tuple(range(n))] + [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(rows) - 1) for i in range(n)])), WHITE)
    m = len(k.parts); k.outline(grow(1.02), 0, .018, hexc(0xf7f5ef), .006, 3); k.tilted(m, (0, .47, .19), 0); q = k.parts[-1][0]; v = verts(q); y, z = v[:, 1] - .47, v[:, 2] - .4
    a = 1.42; put = np.stack([v[:, 0], .425 + (z) * math.sin(a) + y * math.cos(a), .235 + (z) * math.cos(a) + .03 - y * math.sin(a)], 1); k_ = [P(*p) for p in put]
    for i, p in enumerate(k_): q.data.vertices[i].co = p
    ring = facing_out(link('seat', [P(x, yy, z) for yy in (.402, .42) for s in (1.02, .72) for x, z in grow(s)], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [(2 * n + i, 2 * n + (i + 1) % n, 3 * n + (i + 1) % n, 3 * n + i) for i in range(n)] + [(i, (i + 1) % n, 2 * n + (i + 1) % n, 2 * n + i) for i in range(n)] + [(n + i, n + (i + 1) % n, 3 * n + (i + 1) % n, 3 * n + i) for i in range(n)])); k.add(ring, hexc(0xf7f5ef), .004)
    k.rod((.955, .74, .62), (.84, .74, .62), .009, CHROME, n=10); k.rod((.855, .74, .62), (.945, .74, .62), .056, WHITE, n=26, ease=.004); k.box(.86, .6, .672, .94, .74, .675, WHITE, 0)
    k.turned([(.001, 0), (.045, 0), (.05, .01), (.045, .2), (.04, .21), (.001, .21)], (.13, 0, .32), CHROME, 22); k.rod((.13, .2, .32), (.13, .4, .32), .008, CHROME, n=10)
    k.turned([(.001, 0), (.085, 0), (.09, .01), (.095, .28), (.09, .3), (.05, .315), (.001, .316)], (.84, 0, .34), STEEL, 26)
    potplant(k, (.2, 1.19, .13), .2, .042, WHITE, 5, 12); [k.rod((.72 + i * .0, 1.19 + i * .1, .12), (.72, 1.29 + i * .1, .12), .05, WHITE, n=24, ease=.004) for i in range(2)]
    k.finish('toilet', .16)
def shower():
    """a tiled tray with a drain, a rain head on a rail, soap on a ledge and a bench outside for a towel"""
    reset(); k = Fit(); cubicle(k, 1.6, 2.1, FROST)
    k.box(.0, 0, .0, 1, .07, 1.6, STONE, .01, 3); k.box(.05, .0705, .05, .95, .072, 1.52, dim(STONE, .86), 0)
    for r in range(9):
        for c in range(6): k.box(.055 + c * .149, .071, .06 + r * .161, .197 + c * .149, .076, .213 + r * .161, dim(STONE, .98 + .06 * ((r + c * 2) % 3)), 0)
    k.turned([(.001, 0), (.055, 0), (.055, .005), (.001, .006)], (.5, .076, .7), CHROME, 26)
    k.tube([(.5, 1.05, .06), (.5, 2.0, .06), (.5, 2.1, .1), (.5, 2.12, .2), (.5, 2.1, .36), (.5, 2.04, .4)], .011, CHROME, 14); k.turned([(.001, 0), (.13, 0), (.13, .01), (.03, .025), (.014, .05), (.001, .05)], (.5, 1.99, .4), CHROME, 36)
    k.rod((.36, 1.08, .075), (.64, 1.08, .075), .022, CHROME, n=20, ease=.004); [k.rod((x, 1.08, .075), (x + d, 1.08, .075), .032, CHROME, n=20, ease=.005) for x, d in ((.33, .06), (.61, .06))]
    k.wood(.7, 1.2, .038, .95, 1.22, .17, OAK, X, .004); bottle(k, (.76, 1.22, .1), .17, .028, TEAL, INKY, PAPER, True); bottle(k, (.84, 1.22, .1), .15, .028, RUST, INKY, PAPER, True); k.box(.885, 1.22, .07, .935, 1.245, .13, CREAM, .008, 3)
    # dry end: a duckboard, a hook and a towel over the rail
    for i in range(7): k.wood(.09, .03, 1.66 + i * .044, .91, .05, 1.695 + i * .044, OAK, X, .003)
    for x in (.14, .82): k.box(x, 0, 1.66, x + .04, .03, 1.96, dim(OAK, .7), .002)
    k.box(.952, 1.5, 1.3, .96, 1.56, 1.36, CHROME, .002)
    k.box(.984, 1.42, .95, 1.012, 2.125, 1.4, RUST, .01, 3); k.box(.948, 1.62, .95, .97, 2.125, 1.4, RUST, .008, 3); k.box(.95, 2.112, .95, 1.01, 2.138, 1.4, RUST, .011, 3)
    for y in (1.5, 1.54): k.box(1.0105, y, .951, 1.0135, y + .016, 1.399, CREAM, 0)
    k.finish('shower', .16)
def vending():
    """a rounded cabinet with a deep lit window, spirals of snacks, and a keypad with a card reader"""
    reset(); k = Fit(); C = dim(RUST, .92)
    k.box(.08, 0, .1, .92, .06, .7, INKY, 0); k.box(.04, .05, .05, .96, .58, .76, C, .02, 4); k.box(.04, 1.76, .05, .96, 1.93, .76, C, .02, 4); k.box(.04, .56, .05, .115, 1.78, .76, C, .012, 3); k.box(.705, .56, .05, .96, 1.78, .76, C, .012, 3); k.box(.09, .56, .05, .74, 1.78, .3, dim(INKY, 1.3), 0)
    for a in ((.1, .575, .725, .6), (.1, 1.745, .725, 1.77), (.1, .575, .125, 1.77), (.7, .575, .725, 1.77)): k.box(a[0], a[1], .74, a[2], a[3], .775, CHROME, .005, 3)
    cols = [TEAL, MUSTARD, RUST, SAGE, BLUE, CREAM, PLUM, GREEN]
    for r in range(5):
        y = .63 + r * .225; k.box(.115, y - .012, .32, .71, y, .7, CHROME, .002, 1); k.box(.115, y - .03, .698, .71, y + .004, .706, WHITE, .001, 1)
        for c in range(5):
            x = .176 + c * .117; col = cols[(r * 3 + c) % 8]; k.box(x - .02, y - .024, .7055, x + .02, y - .004, .7075, INKY, 0)
            for d in range(2):
                z = .655 - d * .13
                if r < 2: k.turned([(.001, 0), (.026, 0), (.03, .006), (.03, .1), (.026, .11), (.024, .112), (.001, .111)], (x, y, z), col, 18); k.turned([(.0302, .035), (.0304, .036), (.0304, .075), (.0302, .076)], (x, y, z), PAPER, 18)
                elif r < 4: k.box(x - .044, y + .004, z - .014, x + .044, y + .15, z + .014, col, .012, 3); k.box(x - .028, y + .055, z + .013, x + .028, y + .105, z + .0155, PAPER, 0); k.box(x - .045, y + .138, z - .004, x + .045, y + .154, z + .004, dim(col, .8), 0)
                else: k.turned([(.001, 0), (.026, 0), (.029, .008), (.029, .09), (.012, .125), (.012, .14), (.001, .14)], (x, y, z), hexc((0xbfe0e4, 0xe9c46a, 0xe7a08a)[c % 3]), 18); k.turned([(.001, 0), (.015, 0), (.015, .016), (.001, .017)], (x, y + .138, z), WHITE, 14)
    # keypad, reader and the drop
    k.box(.745, 1.0, .755, .925, 1.55, .772, INKY, .006, 3); k.box(.765, 1.42, .771, .905, 1.52, .7745, hexc(0x8fd6c0), 0)
    for r in range(4):
        for c in range(3): k.box(.772 + c * .045, 1.22 + r * .044, .771, .806 + c * .045, 1.254 + r * .044, .779, STONE, .003)
    k.box(.765, 1.05, .771, .905, 1.17, .79, dim(INKY, 1.7), .008, 3); k.box(.79, 1.09, .789, .88, 1.14, .7925, hexc(0x8fd0ff), 0)
    k.box(.14, .2, .752, .7, .44, .768, INKY, .008, 3); n = len(k.parts); k.box(-.26, 0, -.008, .26, .2, .008, dim(STEEL, 1.35), .004); k.tilted(n, (.42, .222, .775), .06); k.box(.2, .235, .785, .64, .255, .8, CHROME, .004)
    for i in range(6): k.box(.74, .16 + i * .028, .759, .9, .172 + i * .028, .764, dim(C, .55), 0)
    # the back: a grille, and the plug
    for i in range(12): k.box(.18, .16 + i * .034, .042, .82, .176 + i * .034, .052, dim(C, .5), 0)
    k.box(.12, .7, .044, .88, 1.7, .051, dim(C, .82), .003); k.tube([(.86, .1, .06), (.9, .04, .02), (.93, .012, .0), (.97, .008, .03)], .007, INKY, 8)
    k.finish('vending', .14)
def cup(k, at, h, r, c):
    k.turned([(.001, 0), (r * .8, 0), (r * .8, h * .1), (r * .74, h * .12), (r * .74, h * .22), (.001, h * .22)], at, INKY, 24); k.turned([(.001, h * .22), (r * .5, h * .22), (r * .16, h * .32), (r * .13, h * .42), (r * .45, h * .52), (r * .84, h * .7), (r * .95, h), (r * .89, h), (r * .76, h * .72), (.001, h * .56)], at, c, 28)
    for d in (-1, 1): k.tube([(at[0] + d * r * .84, at[1] + h * .92, at[2]), (at[0] + d * r * 1.3, at[1] + h * .9, at[2]), (at[0] + d * r * 1.3, at[1] + h * .7, at[2]), (at[0] + d * r * .74, at[1] + h * .62, at[2])], r * .075, c, 8)
def trophy():
    """a walnut cabinet with three lit shelves: cups, plinths with golden holds, medals and a rosette"""
    reset(); k = Fit(); G_, SI, BR = hexc(0xe6b13a), hexc(0xcdd2d6), hexc(0xb87a48)
    k.box(.08, 0, .14, 1.92, .07, .6, INKY, 0); k.wood(.04, .06, .08, 1.96, .72, .62, WALNUT, X, .008); k.wood(.02, .72, .06, 1.98, .76, .66, WALNUT, X, .008)
    for i in range(3): x = .07 + i * .625; k.wood(x, .1, .615, x + .605, .69, .635, dim(WALNUT, 1.12), X, .005); k.rod((x + .23, .62, .648), (x + .37, .62, .648), .008, BR, n=10)
    k.box(.05, .76, .08, 1.95, 1.94, .1, dim(TEAL, .8), 0)
    for x in (.04, 1.925): k.wood(x, .76, .08, x + .035, 1.95, .62, WALNUT, Y, .004)
    k.wood(.02, 1.94, .06, 1.98, 1.985, .66, WALNUT, X, .008); k.box(.1, 1.93, .5, 1.9, 1.941, .55, hexc(0xfff0c8), 0)
    for y in (1.15, 1.54): k.box(.076, y, .1, 1.924, y + .012, .58, hexc(0xb9d3d2), .002, 1); k.box(.076, y - .001, .575, 1.924, y + .013, .583, hexc(0xe4f2f0), 0)
    for i, (x, h, r, c) in enumerate(((.3, .3, .075, SI), (.62, .33, .085, G_), (.94, .27, .07, BR), (1.62, .31, .08, G_))): cup(k, (x, .76, .34), h, r, c)
    # golden holds on plinths, medals on ribbons, a framed photo
    for x, c in ((.34, G_), (1.0, SI), (1.62, BR)): k.wood(x - .09, 1.162, .24, x + .09, 1.21, .42, WALNUT, X, .004); k.sculpture([Blob((x, 1.29, .33), (.085, .06, .05), c, rot=(0, 0, .3)), Blob((x + .03, 1.33, .34), (.05, .035, .05), c)], .009, .03, 260); k.box(x - .04, 1.172, .419, x + .04, 1.198, .4225, G_, 0)
    for i in range(3): x = 1.18 + i * .1; k.box(x - .014, .98, .1, x + .014, 1.12, .106, (RUST, TEAL, MUSTARD)[i], 0); k.turned([(.001, 0), (.034, 0), (.034, .006), (.001, .007)], (0, 0, 0), (SI, G_, BR)[i], 22); k.tilted(len(k.parts) - 1, (x, .96, .108), -math.pi / 2)
    for x, w, c in ((.3, .13, SAGE), (.72, .1, MUSTARD), (1.5, .14, BLUE)): n = len(k.parts); k.box(-w, 0, -.008, w, .24, .008, OAK, .004); k.box(-w + .02, .02, .007, w - .02, .22, .0095, c, 0); k.box(-w * .3, .02, .0092, w * .1, .16, .0105, dim(c, .55), 0); k.box(-w * .1, .15, .0092, w * .1, .19, .0106, CREAM, 0); k.tilted(n, (x, 1.552, .3), .14)
    cup(k, (1.1, 1.552, .34), .28, .075, G_); potplant(k, (1.78, 1.985, .34), .26, .06, WHITE, 3, 15); k.box(.5, 1.985, .25, .8, 2.02, .45, RUST, .003); k.box(.52, 2.02, .27, .79, 2.05, .44, CREAM, .003)
    k.box(.05, .78, .06, 1.95, 1.94, .081, dim(WALNUT, .72), .003); k.finish('trophy', .14)
def stand():
    """three rows of slatted seats on a steel frame with kick boards, end rails and an aisle light under each step"""
    reset(); k = Fit(); W, D = 4, 3; F = dim(TEAL, .85)
    for t in range(3):
        f, y = D - .1 - t * .9, .45 * (t + 1); k.box(.02, y - .06, f - .9, W - .02, y - .005, f - .01, STEEL, .004); k.box(.02, 0 if t == 0 else y - .46, f - .035, W - .02, y - .055, f - .01, F, .003)
        for i in range(8): k.box(.06 + i * .49, (0 if t == 0 else y - .45) + .05, f - .011, .51 + i * .49, y - .1, f - .004, dim(F, 1.16), .003)
        k.box(.02, y - .05, f - .016, W - .02, y - .036, f + .006, hexc(0xffe2a6), 0); k.box(0, y - .036, f - .06, W, y, f + .012, dim(STEEL, 1.5), .005)
        for i in range(4): k.wood(.05, y + .008, f - .53 + i * .118, W - .05, y + .042, f - .428 + i * .118, OAK, X, .009, 3)
        for x in (.4, 1.45, 2.55, 3.6): k.box(x - .02, y - .002, f - .53, x + .02, y + .01, f - .07, INKY, 0)
        for x in (.02, W - .05): k.box(x, 0, f - .9, x + .03, y - .05, f - .01, dim(F, .92), .003)
        for x, c in (((.9, RUST), (2.7, MUSTARD)), ((1.7, TEAL), (3.4, RUST)), ((.6, MUSTARD), (2.3, SAGE)))[t]: k.box(x, y + .042, f - .5, x + .4, y + .085, f - .1, c, .018, 4)
    k.box(.02, 0, .08, W - .02, 1.3, .11, dim(F, .8), .003)
    for i in range(5): k.box(.1 + i * .77, .1, .068, .8 + i * .77, 1.2, .081, dim(F, .95), .004)
    for x in (.05, 1.35, 2.65, W - .05): k.rod((x, 1.28, .1), (x, 2.28, .1), .019, STEEL, n=14)
    for y in (1.62, 1.95, 2.28): k.rod((.03, y, .1), (W - .03, y, .1), .021 if y > 2.2 else .012, dim(OAK, .9) if y > 2.2 else STEEL, n=14)
    for x in (.05, W - .05): k.tube([(x, 2.28, .1), (x, 2.26, .5), (x, 1.36, 2.0), (x, 1.3, 2.12), (x, .45, 2.14)], .018, STEEL, 12); k.rod((x, 1.83, 1.2), (x, .9, 1.2), .014, STEEL, n=12)
    k.finish('stand', .2)
def lockers():
    """a bank of ten open cubbies in oak ply, with numbers, coat hooks and a bench top"""
    reset(); k = Fit(); W, H, N = 2, 1.16, 5; w = (W - .08) / N; k.box(.06, 0, .16, W - .06, .06, .66, INKY, 0); k.box(.03, .05, .125, W - .03, H, .145, dim(OAK, .72), .002)
    for j in range(3): y = .045 + j * (H - .085) / 2; k.wood(.02, y, .14, W - .02, y + .04, .72, OAK, X, .005)
    for i in range(N + 1): k.wood(.02 + i * w, .05, .14, .058 + i * w, H - .005, .718, OAK, Y, .004)
    k.wood(.0, H - .01, .1, W, H + .03, .74, dim(OAK, .94), X, .01, 3)
    for j in range(2):
        for i in range(N): x = .04 + (i + .5) * w; y = .085 + j * (H - .085) / 2; k.box(x - .16, y - .036, .7195, x - .09, y - .006, .7235, (TEAL, RUST, MUSTARD, SAGE, BLUE)[i], .001, 1); k.box(x - .135, y - .029, .7232, x - .115, y - .013, .7238, WHITE, 0); k.rod((x, y + .46, .15), (x, y + .46, .19), .008, INKY, n=10); k.turned([(.001, 0), (.014, 0), (.014, .006), (.001, .008)], (0, 0, 0), INKY, 12); k.tilted(len(k.parts) - 1, (x, y + .46, .19), -math.pi / 2)
    for i in range(3): k.box(.08 + i * .625, .1, .112, .66 + i * .625, H - .05, .127, dim(OAK, .86), .003)
    k.finish('lockers', .15)
def chair():
    """a bent-ply chair on slim steel legs, facing +z"""
    reset(); k = Fit(); q = .024
    for x in (-1, 1):
        k.tube([(x * .2, .0, .2), (x * .18, .42, .165), (x * .165, .438, .14), (x * .165, .438, -.13), (x * .175, .42, -.155), (x * .205, 0, -.21)], .0115, INKY, 12)
        for z in (.2, -.21): k.turned([(.001, 0), (.016, 0), (.016, .012), (.001, .013)], (x * (.2 if z > 0 else .205), 0, z), dim(INKY, 1.5), 12)
        k.tube([(x * .15, .44, -.13), (x * .16, .47, -.19), (x * .165, .62, -.225), (x * .165, .8, -.25)], .0105, INKY, 12)
    k.rod((-.165, .436, .06), (.165, .436, .06), .009, INKY, n=10); k.outline(rounded(-.215, -.2, .215, .21, .07, 6), .442, .46, OAK, .006, 3, X)
    n, v, f = 13, [], []   # the back curves round you
    for y in (.6, .64, .7, .77, .82, .84):
        for i in range(n): t = i / (n - 1) * 2 - 1; e = .2 * (1 - .12 * max(0, (y - .78) / .06) ** 2) * (1 - .1 * max(0, (.64 - y) / .04)); v.append((t * e, y, -.232 - (y - .6) * .11 + .05 * t * t))
    m = len(v); v += [(x, y, z - .013) for x, y, z in v]; R = 6
    f = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(R - 1) for i in range(n - 1)]; f += [tuple(m + a for a in g[::-1]) for g in f]; edge = [i for i in range(n)] + [j * n + n - 1 for j in range(1, R)] + [(R - 1) * n + i for i in range(n - 2, -1, -1)] + [j * n for j in range(R - 2, 0, -1)]
    f += [(edge[i], edge[(i + 1) % len(edge)], m + edge[(i + 1) % len(edge)], m + edge[i]) for i in range(len(edge))]
    o = facing_out(link('back', [P(*p) for p in v], f)); k.add(o, OAK, .004); k.grain.append((o, X)); k.finish('chair', .1)
def staffroom():
    """an oval-ended table with the remains of elevenses, and a desk with a proper office on it"""
    reset(); k = Fit(); k.outline(rounded(.32, .5, 1.68, 1.5, .22, 8), .722, .752, OAK, .008, 3, X); k.outline(rounded(.36, .54, 1.64, 1.46, .2, 8), .7, .722, dim(OAK, .6), 0)
    for x in (.62, 1.38): k.rod((x, .02, 1), (x, .7, 1), .035, INKY, n=20); k.box(x - .03, 0, .62, x + .03, .025, 1.38, INKY, .008, 3); k.box(x - .03, .68, .66, x + .03, .702, 1.34, INKY, .004)
    k.turned([(.001, 0), (.1, 0), (.125, .02), (.128, .022), (.12, .024), (.095, .008), (.001, .008)], (1.02, .752, 1.02), WHITE, 34); [cookie(k, (1.02 + dx, .764 + dy, 1.02 + dz), a) for dx, dz, dy, a in ((-.045, .02, 0, 0), (.045, .035, 0, 1), (.0, -.05, 0, 2), (.005, .01, .016, .5))]
    for x, z, c in ((.72, .78, RUST), (1.32, 1.24, TEAL)):
        k.turned([(.001, 0), (.036, 0), (.04, .006), (.041, .09), (.037, .09), (.035, .01), (.001, .01)], (x, .752, z), c, 24); k.turned([(.001, 0), (.036, 0), (.001, .001)], (x, .83, z), hexc(0x6b4226), 20); k.tube([(x + .038, .82, z), (x + .066, .815, z), (x + .066, .785, z), (x + .038, .775, z)], .006, c, 8)
    k.box(.5, .752, 1.12, .72, .762, 1.4, PAPER, .001, 1); k.box(.52, .762, 1.34, .7, .7625, 1.38, RUST, 0); [k.box(.52, .762, 1.15 + i * .032, .7 - .03 * (i % 2), .7625, 1.162 + i * .032, dim(PAPER, .6), 0) for i in range(5)]
    potplant(k, (1.42, .752, .82), .22, .05, MUSTARD, 8, 14); k.finish('staff_table', .16)
    reset(); k = Fit(); k.outline(rounded(.08, .8, 1.92, 1.62, .05, 5), .722, .752, OAK, .007, 3, X)
    for x in (.14, 1.42): k.box(x, .06, .86, x + .42, .715, 1.56, PEARL, .006); [k.box(x + .008, .09 + i * .208, .846, x + .412, .285 + i * .208, .862, dim(PEARL, .96), .004) or k.box(x + .14, .245 + i * .208, .836, x + .28, .257 + i * .208, .848, INKY, .003) for i in range(3)]; k.box(x + .02, 0, .88, x + .4, .06, 1.54, INKY, 0)
    k.box(.56, .3, 1.5, 1.42, .7, 1.52, dim(PEARL, .85), .002)
    n = len(k.parts); k.box(-.34, .0, -.014, .34, .4, .012, INKY, .008, 3); k.box(-.325, .018, -.0165, .325, .384, -.0135, hexc(0xdfe9e6), 0); k.box(-.325, .018, -.0172, -.2, .384, -.0138, TEAL, 0)
    for i, h in enumerate((.09, .13, .11, .17, .15, .2)): k.box(-.15 + i * .07, .06, -.0176, -.105 + i * .07, .06 + h, -.014, (SAGE, SAGE, MUSTARD, SAGE, SAGE, RUST)[i], 0)
    k.tilted(n, (1.0, .86, 1.36), 0); k.box(.97, .752, 1.375, 1.03, 1.0, 1.4, CHROME, .005); k.box(.86, .752, 1.28, 1.14, .762, 1.46, CHROME, .005)
    k.box(.76, .754, 1.0, 1.2, .772, 1.14, PEARL, .006, 3); [k.box(.772 + c * .0297, .771, 1.012 + r * .03, .797 + c * .0297, .7765, 1.037 + r * .03, WHITE, .001, 1) for r in range(4) for c in range(14)]
    k.sculpture([Blob((1.3, .765, 1.07), (.032, .02, .052), INKY)], .007, .01, 160); k.box(1.25, .7525, 1.0, 1.36, .754, 1.15, TEAL, 0)
    # lamp, tray of paper, mug of pens, phone
    k.turned([(.001, 0), (.08, 0), (.08, .014), (.012, .02), (.001, .02)], (.3, .752, 1.42), RUST, 28); k.tube([(.3, .77, 1.42), (.26, 1.0, 1.44), (.3, 1.2, 1.42), (.38, 1.25, 1.34)], .008, INKY, 10); k.turned([(.03, .085), (.036, .08), (.085, 0), (.08, 0), (.03, .07)], (.4, 1.165, 1.32), RUST, 28); k.turned([(.001, 0), (.03, 0), (.034, .02), (.001, .045)], (.4, 1.16, 1.32), hexc(0xfff0c8), 16)
    for j in range(3): k.box(1.5, .765 + j * .06, 1.26, 1.8, .77 + j * .06, 1.52, INKY, .002, 1); k.box(1.53, .77 + j * .06, 1.28, 1.77 - .02 * j, .785 + j * .06, 1.51, PAPER, .001, 1); [k.box(x, .752, z, x + .008, .9, z + .008, INKY, 0) for x in (1.5, 1.792) for z in (1.26, 1.512)]
    k.turned([(.001, 0), (.034, 0), (.036, .09), (.032, .09), (.03, .01), (.001, .01)], (1.62, .752, 1.02), TEAL, 22); [k.rod((1.62 + .012 * math.cos(i), .77, 1.02 + .012 * math.sin(i)), (1.62 + .03 * math.cos(i), .91, 1.02 + .03 * math.sin(i)), .004, (RUST, MUSTARD, INKY, BLUE)[i % 4], n=6) for i in range(5)]
    k.finish('office_desk', .15)
def store():
    """a steel rack with crates along its shelves; the holds themselves are added in the game"""
    reset(); k = Fit(); W = 2
    for x in (.05, 1.91):
        for z in (.1, .58): k.box(x, 0, z, x + .04, 2.0, z + .04, dim(BLUE, .72), .003); [k.box(x + .014, .12 + i * .1, z + .039, x + .026, .15 + i * .1, z + .0415, INKY, 0) for i in range(18)]
        for a, b in ((.2, .8), (.8, 1.4), (1.4, 1.95)): k.rod((x + .02, a, .12), (x + .02, b, .6), .007, STEEL, n=8)
    for j in range(4):
        y = .14 + j * .56; k.box(.06, y - .045, .57, W - .06, y, .625, RUST, .003); k.box(.06, y - .045, .1, W - .06, y, .14, RUST, .003); k.wood(.07, y - .012, .12, W - .07, y + .008, .6, BIRCH, X, .002)
        if j == 3: continue
        for i in range(3):
            x0 = .11 + i * .605; c = (TEAL, MUSTARD, SAGE, CREAM, BLUE)[(i + j * 2) % 5]; h = .24
            k.box(x0, y + .01, .15, x0 + .57, y + .02, .6, dim(c, .7), 0)
            for a in ((x0, .15, x0 + .57, .17), (x0, .58, x0 + .57, .6), (x0, .15, x0 + .02, .6), (x0 + .55, .15, x0 + .57, .6)): k.box(a[0], y + .01, a[1], a[2], y + h, a[3], c, .004)
            k.box(x0 - .006, y + h - .02, .592, x0 + .576, y + h + .004, .612, dim(c, .85), .004); k.box(x0 + .2, y + h * .62, .6, x0 + .37, y + h * .8, .604, INKY, .003); label(k, x0 + .12, y + .06, .601, .12, .07)
    k.finish('hold_store', .16)
def washer():
    """a stainless washing cabinet for holds: a drum window, dials, a hose, and a draining bench with clean ones on it"""
    reset(); k = Fit(); S_ = hexc(0xb9bfc2)
    k.box(.12, .0, .3, 1.1, .1, 1.62, INKY, 0); k.box(.08, .08, .26, 1.12, 1.36, 1.68, S_, .02, 4); k.box(.1, 1.14, 1.675, 1.1, 1.33, 1.69, INKY, .006, 3); k.box(.62, 1.18, 1.689, .84, 1.29, 1.693, hexc(0x8fd6c0), 0)
    face = lambda at, prof, c, n=40: (k.turned(prof, (0, 0, 0), c, n), k.tilted(len(k.parts) - 1, at, -math.pi / 2))
    face((.6, .64, 1.68), [(.25, 0), (.34, 0), (.345, .02), (.33, .045), (.27, .05), (.25, .03)], CHROME); face((.6, .64, 1.68), [(.001, .0), (.255, .0), (.255, .012), (.17, .045), (.001, .055)], hexc(0x54727c))
    for i in range(9): a = i * 2.4; r = .04 + .017 * i; face((.6 + r * math.cos(a), .58 + r * .75 * math.sin(a), 1.715 + .008 * (i % 2)), [(.001, 0), (.045, 0), (.04, .02), (.001, .028)], (RUST, MUSTARD, TEAL, GREEN, PLUM)[i % 5], 10)
    for i in range(3): face((.22 + i * .12, 1.235, 1.69), [(.001, 0), (.036, 0), (.03, .028), (.001, .03)], (CHROME, CHROME, RUST)[i], 24)
    k.box(.93, .5, 1.68, .965, .78, 1.72, INKY, .01, 3); [k.turned([(.001, 0), (.035, 0), (.035, .03), (.001, .03)], (x, 0, z), INKY, 14) for x in (.16, 1.04) for z in (.34, 1.6)]
    k.tube([(.4, 1.0, .26), (.4, 1.05, .16), (.4, .6, .12), (.42, .06, .12), (.6, .03, .1)], .02, dim(STEEL, 1.2), 12); k.box(.2, .3, .25, .96, .9, .262, dim(S_, .8), .004)
    # the draining bench
    for x in (1.2, 1.86):
        for z in (.4, 1.56): k.rod((x, 0, z), (x, .8, z), .018, S_, n=14)
    k.box(1.16, .78, .36, 1.9, .82, 1.6, S_, .01, 3); [k.box(1.2, .819, .42 + i * .1, 1.86, .826, .47 + i * .1, dim(S_, .55), 0) for i in range(12)]; k.box(1.18, .24, .4, 1.88, .27, 1.56, S_, .006)
    k.box(1.16, .82, .34, 1.9, 1.2, .37, S_, .006); bottle(k, (1.3, .27, .9), .3, .06, BLUE, WHITE); bottle(k, (1.48, .27, .85), .26, .055, GREEN, WHITE); k.turned([(.001, 0), (.13, 0), (.16, .24), (.168, .25), (.15, .25), (.12, .02), (.001, .02)], (1.62, .27, 1.3), RUST, 30)
    k.finish('hold_washer', .16)
def play():
    """soft play: a wedge and steps, a tunnel you can crawl through, a stack of blocks and a ball pit, all in stitched vinyl"""
    reset(); k = Fit(); V = lambda x0, y0, z0, x1, y1, z1, c: (k.box(x0, y0, z0, x1, y1, z1, c, .035, 5), k.box(x0 + .02, (y0 + y1) / 2 - .003, z0 - .002, x1 - .02, (y0 + y1) / 2 + .003, z1 + .002, dim(c, .7), 0))
    for r in range(3):
        for c in range(3): k.box(.004 + c, 0, .004 + r, .996 + c, .06, .996 + r, (SAGE, dim(MUSTARD, 1.02), dim(TEAL, 1.25))[(r + c * 2) % 3], .016, 3)
    # steps up, a platform, and a slope down
    for i in range(3): V(.12 + i * .3, .06, .12, .42 + i * .3, .24 + i * .16, .86, (RUST, MUSTARD, BLUE)[i])
    V(1.02, .06, .12, 1.62, .56, .86, TEAL); o = facing_out(link('slope', [P(x, y, z) for z in (.12, .86) for x, y in ((1.63, .06), (1.63, .56), (1.7, .56), (2.8, .1), (2.8, .06))], [(0, 1, 2, 3, 4), (9, 8, 7, 6, 5)] + [(i, (i + 1) % 5, 5 + (i + 1) % 5, 5 + i) for i in range(5)])); k.add(o, MUSTARD, .03, 4)
    # an arch to crawl under
    n = 16; arc = [(.42 * math.cos(t), .42 * math.sin(t)) for t in np.linspace(0, math.pi, n)]; inn = [(.27 * math.cos(t), .27 * math.sin(t)) for t in np.linspace(0, math.pi, n)]; ring = arc + inn[::-1]
    for i in range(3): m = len(k.parts); k.plate([(.62 + x, .06 + y) for x, y in ring], 1.9 + i * .3, 2.19 + i * .3, (GREEN, RUST, BLUE)[i], .025, 4)
    # the ball pit
    for a in ((1.55, 1.75, 2.85, 1.93), (1.55, 2.7, 2.85, 2.88), (1.55, 1.93, 1.73, 2.7), (2.67, 1.93, 2.85, 2.7)): V(a[0], .06, a[1], a[2], .4, a[3], PLUM if a[2] - a[0] > 1 else dim(PLUM, 1.15))
    q = rnd(4)
    for i in range(74):
        a, b = i % 9, i // 9; x, z = 1.79 + a * .103 + q.random() * .025, 1.98 + b * .083 + q.random() * .02; y = .25 + q.random() * .09; m = len(k.parts); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=.052, location=P(x, y, z)); o = bpy.context.object; active(o); bpy.ops.object.transform_apply(location=True); k.parts.append((o, (RUST, MUSTARD, BLUE, GREEN, WHITE, TEAL)[int(q.integers(6))]))
    k.box(1.72, .06, 1.9, 2.68, .2, 2.72, dim(BLUE, .6), 0)
    # loose shapes
    k.turned([(.001, 0), (.17, 0), (.2, .03), (.2, .3), (.17, .33), (.001, .33)], (2.3, .06, 1.3), RUST, 34); V(1.32, .06, 1.12, 1.62, .36, 1.42, BLUE); m = len(k.parts); V(-.13, 0, -.13, .13, .26, .13, MUSTARD); k.tilted(m, (1.47, .36, 1.27), 0, .5)
    k.finish('softplay', .2)
def mural():
    """a painted relief: hills behind hills, a low sun, and a climber's line of holds running up the crag"""
    reset(); k = Fit(); W, y0, y1 = 3, .3, 2.9; k.box(.04, y0, .03, W - .04, y1, .075, hexc(0xf3dfb8), 0)
    for a in ((.02, y0 - .03, W - .02, y0 + .02), (.02, y1 - .02, W - .02, y1 + .03), (.02, y0, .07, y1), (W - .07, y0, W - .02, y1)): k.wood(a[0], a[1], .02, a[2], a[3], .125, OAK, X if a[2] - a[0] > 1 else Y, .005)
    sun = [(.95 + .42 * math.cos(t), 2.05 + .42 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 48, endpoint=False)]; k.plate(sun, .074, .082, hexc(0xf2a33c), .001, 1); k.plate([(.95 + (x - .95) * .72, 2.05 + (y - 2.05) * .72) for x, y in sun], .08, .085, hexc(0xf6c25a), .001, 1)
    for i, (b, amp, ph, c) in enumerate(((1.75, .16, .3, 0xd98a5a), (1.42, .2, 1.7, 0xb8654a), (1.08, .18, 3.1, 0x5f7f78), (.75, .14, 4.4, 0x2f5a5e))):
        top = [(x, b + amp * math.sin(x * 2.1 + ph) + amp * .5 * math.sin(x * 4.7 + ph * 2)) for x in np.linspace(.07, W - .07, 40)]; k.plate(top + [(W - .07, y0 + .02), (.07, y0 + .02)], .076 + i * .008, .09 + i * .008, hexc(c), .002, 1)
    crag = [(1.95, y0 + .02), (1.9, .9), (2.06, 1.25), (1.98, 1.7), (2.16, 2.05), (2.12, 2.42), (2.32, 2.66), (2.62, 2.7), (2.93, 2.55), (2.93, y0 + .02)]; k.plate(crag, .1, .122, hexc(0x24404a), .004); k.plate([(2.3, y0 + .02), (2.28, 1.0), (2.42, 1.5), (2.36, 2.0), (2.5, 2.5), (2.62, 2.7), (2.93, 2.55), (2.93, y0 + .02)], .12, .132, hexc(0x355a62), .004)
    for i in range(11): t = i / 10; x = 2.05 + .32 * t + .09 * math.sin(i * 2.1); y = .55 + 1.95 * t; r = .034 + .014 * (i % 3); k.plate([(x + r * (1.4 if i % 2 else 1) * math.cos(a), y + r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 12, endpoint=False)], .12, .155, (RUST, MUSTARD, CREAM)[i % 3], .008, 2)
    for x, y, s in ((.5, 2.55, 1), (.68, 2.63, .7), (1.5, 2.5, .8)): k.plate([(x - .09 * s, y + .04 * s), (x, y), (x + .09 * s, y + .045 * s), (x, y + .02 * s)], .078, .084, INKY, 0)
    k.finish('mural', .06)
def build(only=None):
    F = dict(toilet=toilet, toilet_door=lambda: door('toilet_door', 1.98, dim(TEAL, 1.05)), shower=shower, shower_door=lambda: door('shower_door', 2.0, FROST, True), vending=vending, trophy=trophy, stand=stand, lockers=lockers, chair=chair, staffroom=staffroom, store=store, washer=washer, softplay=play, mural=mural)
    for n, f in F.items():
        if only in (None, n): f()
    save('facilities', only)
