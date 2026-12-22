"""Things people use with their hands: wash basins, the bottle filler and the arcade cabinet. Drawn in their own
footprint, like the shop: x to the right, z towards whoever is using it, floor at y = 0."""
from shop import *
from kit import save
GLASSY, TILEC, STONE = hexc(0xbfd6dc), hexc(0xdfe6e2), hexc(0xe6e0d6)

def sink():
    """two bowls let into a stone top on a slatted oak cabinet, brass taps, round mirrors on a tiled back"""
    reset(); k = Fit(); W = 2; B = hexc(0xb88a4a)
    k.box(.06, 0, .16, W - .06, .09, .7, INKY, 0); k.box(.04, .09, .1, W - .04, .8, .76, dim(OAK, .62), .004); tambour(k, [(.06, .765), (W - .06, .765)], .12, .78, OAK, .046, .0215)
    for x in (.5, 1.5):   # the bowls sit proud of the top, thrown on a wheel
        k.turned([(.001, .905), (.1, .908), (.17, .935), (.196, .985), (.2, .99), (.212, .988), (.214, .978), (.2, .925), (.15, .885), (.001, .88)], (x, 0, .5), WHITE, 44); k.turned([(.001, 0), (.018, 0), (.02, .004), (.012, .006), (.001, .005)], (x, .906, .5), B, 18)
        k.tube([(x, .88, .2), (x, 1.12, .2), (x, 1.17, .22), (x, 1.185, .27), (x, 1.17, .325), (x, 1.13, .34)], .0145, B, 14); k.turned([(.001, 0), (.028, 0), (.028, .012), (.018, .018), (.001, .018)], (x, .88, .2), B, 22); k.rod((x + .012, .96, .2), (x + .075, .985, .215), .0075, B, n=12, ease=.002)
        # mirror with an oak hoop, and a lamp over it
        n = len(k.parts); k.turned([(.001, 0), (.27, 0), (.27, .006), (.001, .006)], (0, 0, 0), GLASSY, 48); k.turned([(.262, -.004), (.29, -.004), (.294, .008), (.29, .02), (.27, .02), (.262, .01)], (0, 0, 0), OAK, 48); k.tilted(n, (x, 1.52, .075), -math.pi / 2)
        k.turned([(.001, 0), (.05, 0), (.058, .012), (.05, .06), (.03, .07), (.001, .07)], (x, 1.86, .14), hexc(0xfff1cf), 24); k.rod((x, 1.9, .06), (x, 1.9, .14), .008, B, n=10)
    k.outline(rounded(0, .07, W, .8, .02, 3), .84, .885, STONE, .008, 3); k.box(.02, .8, .09, W - .02, .842, .775, dim(OAK, .5), .002)
    k.box(0, .885, .02, W, 2.0, .05, dim(TILEC, .8), .002)
    for r in range(11):
        for c in range(14):
            x0 = c * W / 13.5 - (.074 if r % 2 else 0); a, b = max(.004, x0 + .003), min(W - .004, x0 + W / 13.5 - .003)
            if b - a > .02: k.box(a, .89 + r * .1005, .048, b, .985 + r * .1005, .062, dim((TILEC, TILEC, dim(SAGE, 1.35), TILEC, WHITE)[(r * 5 + c * 7) % 5], .96 + .04 * ((r + c) % 2)), 0)
    # soap, a plant, and folded paper towels
    for x in (.79, 1.21): k.turned([(.001, 0), (.032, 0), (.034, .004), (.034, .1), (.02, .115), (.012, .118), (.012, .14), (.001, .14)], (x, .885, .27), (RUST, TEAL)[x > 1], 22); k.tube([(x, 1.02, .27), (x, 1.05, .27), (x, 1.055, .31)], .0055, INKY, 8)
    potplant(k, (1.0, .885, .22), .24, .055, WHITE, 9, 15)
    for i in range(7): k.box(.93 + .002 * (i % 3), .885 + i * .006, .48, 1.07 + .002 * (i % 2), .8905 + i * .006, .6, PAPER, .001, 1, rot=None)
    k.finish('sink', .14)

def fountain():
    """a bottle filler: a powder-coated pillar with a lit alcove, a steel bowl and a bubbler for a quick sip"""
    reset(); k = Fit(); C = dim(TEAL, 1.05)
    k.outline(rounded(.24, .3, .76, .56, .05, 5), 0, .05, INKY, .003); k.outline(rounded(.22, .27, .78, .6, .06, 6), .05, 1.5, C, .014, 3)
    # the alcove: a pale back and a frame that stands out
    k.box(.31, 1.0, .597, .69, 1.4, .604, hexc(0xdcebea), .001)
    for a in ((.27, .97, .31, 1.45), (.69, .97, .73, 1.45), (.27, 1.41, .73, 1.45)): k.box(a[0], a[1], .59, a[2], a[3], .735, STEEL, .006, 3)
    k.turned([(.001, .05), (.013, .05), (.013, .012), (.018, .01), (.018, 0), (.001, 0)][::-1], (.5, 1.36, .67), CHROME, 18)
    k.box(.3, .84, .57, .7, .97, .83, CHROME, .02, 4); k.turned([(.001, .006), (.09, .004), (.125, .012), (.14, .016), (.14, .008)], (.5, .957, .7), STEEL, 36); k.turned([(.001, 0), (.02, 0), (.02, .004), (.001, .004)], (.5, .965, .7), INKY, 18)
    for i in range(6): k.box(.4 + i * .036, .968, .63, .412 + i * .036, .973, .77, CHROME, .001, 1)
    k.tube([(.64, .965, .66), (.64, 1.0, .665), (.625, 1.02, .68), (.605, 1.022, .69)], .009, CHROME, 12); k.rod((.36, .9, .828), (.36, .9, .842), .022, STEEL, n=20, ease=.004)
    # filter light, a droplet, and how many bottles it has saved
    k.box(.4, 1.462, .598, .6, 1.49, .603, INKY, .002); k.box(.415, 1.469, .602, .47, 1.483, .6045, hexc(0x8fe0a0), 0); [k.box(.49 + i * .022, 1.469, .602, .506 + i * .022, 1.483, .6045, hexc(0xf6f0e2), 0) for i in range(4)]
    k.sculpture([Blob((.5, .52, .6), (.075, .075, .012), WHITE), limb((.5, .56, .6), (.5, .68, .6), .045, .006, WHITE)], .005, .02, 260)
    for i in range(7): k.box(.36, .14 + i * .03, .598, .64, .152 + i * .03, .604, dim(C, .55), 0)
    for i in range(9): k.box(.34, .2 + i * .034, .264, .66, .216 + i * .034, .272, dim(C, .5), 0)
    k.box(.3, .62, .262, .7, 1.4, .271, dim(C, .86), .004); k.tube([(.62, .55, .27), (.66, .3, .2), (.68, .05, .16), (.68, .015, .06)], .012, STEEL, 10)
    k.finish('fountain', .13)

def arcade():
    """a full-size cabinet: curved sides with a T-mould edge, a sloping deck with a stick and six buttons, a lit header"""
    reset(); k = Fit(); side = [(0, .1), (0, .8), (.1, .86), (.8, .86), (.93, .98), (1.02, .97), (1.08, .74), (1.5, .6), (1.6, .76), (1.86, .8), (1.92, .74), (1.94, .1)]
    def profile(x0, x1, pts, c, e):
        n = len(pts); o = facing_out(link('side', [P(x, y, z) for x in (x0, x1) for y, z in pts], [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [((i + 1) % n, i, n + i, n + (i + 1) % n) for i in range(n)])); k.add(o, c, e, 3); return o
    soft = [tuple(np.array(side[i]) * .5 + np.array(side[(i + 1) % len(side)]) * .5 if h else np.array(side[i])) for i in range(len(side)) for h in (0,)]
    for x in (.12, .84): profile(x, x + .04, soft, RUST, .008); profile(x - .003, x + .043, [(y * .994 + .005, z * .99 + .004) for y, z in soft], INKY, .002) if 0 else None
    for x0, x1 in ((.12, .16), (.84, .88)):   # pale edge strip that follows the outline
        for (y0, z0), (y1, z1) in zip(side[1:], side[2:-1]): k.rod(((x0 + x1) / 2, y0, z0 + .003), ((x0 + x1) / 2, y1, z1 + .003), .0125, CREAM, n=8)
    k.box(.16, .06, .14, .84, .84, .8, TEAL, .004); k.box(.18, 0, .16, .82, .07, .76, INKY, 0); k.box(.16, .8, .14, .84, 1.9, .2, INKY, 0)
    # front door with two coin slots
    k.box(.36, .24, .798, .64, .6, .81, INKY, .006, 3)
    for x in (.42, .53): k.box(x, .44, .808, x + .06, .55, .818, STEEL, .004); k.box(x + .024, .47, .816, x + .036, .52, .82, hexc(0xff7a3a), 0)
    k.box(.42, .29, .808, .59, .36, .816, dim(INKY, 1.8), .003)
    # the deck slopes gently to the player
    n = len(k.parts); k.box(-.34, -.03, -.16, .34, 0, .13, INKY, .006, 3); k.box(-.33, 0, -.15, .33, .003, .12, dim(TEAL, .75), 0)
    k.turned([(.001, 0), (.04, 0), (.036, .008), (.012, .012), (.001, .012)], (.17, .002, .0), INKY, 24); k.rod((.17, .005, .0), (.17, .075, .0), .008, CHROME, n=12); k.turned([(.001, 0), (.014, .004), (.022, .016), (.022, .026), (.014, .038), (.001, .042)], (.17, .07, .0), RUST, 22)
    for i in range(6): k.turned([(.022, 0), (.022, .006), (.017, .008), (.017, .014), (.012, .016), (.001, .015)], (-.04 - (i % 3) * .072, .002, -.035 + (i // 3) * .07 - .012 * (i % 3)), (MUSTARD, RUST, PAPER, hexc(0x3f9a8a), MUSTARD, RUST)[i], 22)
    for x in (-.03, .02): k.turned([(.012, 0), (.012, .005), (.001, .006)], (x, .002, -.115), PAPER, 14)
    k.tilted(n, (.5, 1.0, .84), -.12)
    # the back: a plywood hatch with vents and a lock
    k.box(.165, .1, .12, .835, 1.88, .145, dim(TEAL, .8), .004); k.box(.24, .3, .108, .76, 1.4, .124, dim(TEAL, 1.05), .006); [k.box(.32, 1.5 + i * .04, .114, .68, 1.52 + i * .04, .122, INKY, 0) for i in range(6)]; k.box(.48, .8, .1, .52, .86, .11, CHROME, .004)
    # screen leaning back inside a dark surround, and the header
    n = len(k.parts); k.box(-.34, 0, -.02, .34, .5, 0, INKY, .002); k.box(-.3, .05, -.001, .3, .455, .004, hexc(0x101418), .002); k.tilted(n, (.5, 1.07, .73), .27)
    k.box(.16, 1.6, .5, .84, 1.88, .77, INKY, .004); k.box(.16, 1.5, .4, .84, 1.6, .6, dim(INKY, .8), 0)
    k.finish('arcade', .14)

def build(only=None):
    for n, f in dict(sink=sink, fountain=fountain, arcade=arcade).items():
        if only in (None, n): f()
    save('fittings', only)
