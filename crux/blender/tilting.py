"""The steel that carries a board on a ram: side plates, the masts behind, and the ram itself."""
from kit import *
from stage import plate
BLACK, DARK, CHR, ZINC, GREY = hexc(0x202226), hexc(0x33363b), hexc(0xd3d7da), hexc(0x8f959a), hexc(0x8b9094)

def cut(ob, outline, z0, z1):
    k = Kit(); c = plate(k, outline, z0, z1, BLACK, 0); mod(ob, 'BOOLEAN', object=c, operation='DIFFERENCE', solver='EXACT'); bpy.data.objects.remove(c)
def slot(a, b, wa, wb, n=9):
    """a rounded, tapering slot between two points, one above the other"""
    lo = [(a[0] + wa * math.cos(t), a[1] + wa * math.sin(t)) for t in np.linspace(math.pi, 2 * math.pi, n)]; hi = [(b[0] + wb * math.cos(t), b[1] + wb * math.sin(t)) for t in np.linspace(0, math.pi, n)]
    return lo + hi

def side():
    """on edge: +x is out towards the climber, +y runs up the board from the hinge, z is the thickness"""
    reset(); k = Kit()
    ob = plate(k, [(.028, -.05), (.028, 3.63), (-.085, 3.63), (-.12, 3.5), (-.265, 2.15), (-.265, .62), (-.12, -.05)], -.006, .006, BLACK, 0)
    for s in (slot((-.105, 2.28), (-.045, 3.42), .062, .022), slot((-.1, .36), (-.12, 1.12), .036, .062)): cut(ob, s, -.05, .05)
    mod(ob, 'BEVEL', width=.0022, segments=2, limit_method='ANGLE', angle_limit=.6)
    for y in (1.34, 1.44, 1.86, 1.96):
        for x in (-.06, -.2): k.rod((x, y, -.0125), (x, y, .0125), .013, ZINC, n=6, ease=.0015)
    for y in np.arange(.2, 3.6, .42): k.rod((.006, y, -.0105), (.006, y, .0105), .0075, ZINC, n=10, ease=.001)
    k.rod((-.02, 0, -.03), (-.02, 0, .03), .03, ZINC, n=24, ease=.004); k.rod((-.02, 0, -.036), (-.02, 0, .036), .014, DARK, n=6, ease=.002)
    k.done('tilt_side', .12, None, .6, .6)

def mast():
    """bolted down, with a lug near the top for the foot of the ram; +z is towards the board"""
    reset(); k = Kit(); k.box(-.12, 0, -.1, .12, .014, .12, BLACK, .004); k.box(-.045, .01, -.045, .045, 1.32, .045, BLACK, .008, 3); k.box(-.052, 1.315, -.052, .052, 1.335, .052, DARK, .006)
    for x in (-.092, .092):
        for z in (-.07, .09): k.rod((x, .012, z), (x, .034, z), .013, ZINC, n=6, ease=.002)
    for s in (-1, 1): k.box(s * .028 - .006, 1.12, .04, s * .028 + .006, 1.28, .13, DARK, .003); k.box(s * .05 - .005, .012, -.03, s * .05 + .005, .2, .1, BLACK, .003)
    k.rod((-.05, 1.2, .09), (.05, 1.2, .09), .015, CHR, n=16, ease=.002); k.done('tilt_mast', .15, 0, .55, .6)

def ram():
    """the barrel, from its eye at the origin up +y; the rod runs the same way and slides inside it"""
    reset(); k = Kit(); k.rod((-.02, 0, 0), (.02, 0, 0), .032, DARK, n=24, ease=.003); k.rod((0, .02, 0), (0, .09, 0), .03, DARK, n=20); k.rod((0, .08, 0), (0, .9, 0), .044, BLACK, n=32, ease=.005); k.rod((0, .86, 0), (0, .925, 0), .05, ZINC, n=32, ease=.005); k.rod((0, .1, 0), (0, .135, 0), .049, ZINC, n=32, ease=.004)
    k.box(-.034, .1, -.13, .034, .36, -.05, DARK, .012, 3); k.rod((0, .36, -.09), (0, .4, -.09), .02, BLACK, n=16, ease=.003); k.tube([(0, .39, -.09), (.01, .46, -.1), (.03, .5, -.13), (.05, .42, -.17), (.05, .2, -.17), (.03, -.1, -.14)], .008, BLACK, 8); k.done('tilt_ram', .1, None, .6, .6)
    reset(); k = Kit(); k.rod((-.02, 0, 0), (.02, 0, 0), .03, DARK, n=24, ease=.003); k.rod((0, .02, 0), (0, .07, 0), .026, DARK, n=20); k.rod((0, .06, 0), (0, .96, 0), .024, CHR, n=28); k.done('tilt_rod', .08, None, .8, .6)

def box():
    """the control box: up, down and stop, and a window that shows the angle"""
    reset(); k = Kit(); k.box(-.1, -.16, -.05, .1, .16, .05, DARK, .012, 3); k.box(-.075, .035, .045, .075, .13, .054, BLACK, .004)
    for x, c in ((-.05, 0x3aa35a), (0, 0x3aa35a), (.05, 0xd23b32)): k.rod((x, -.03, .048), (x, -.03, .066), .017, hexc(c), n=20, ease=.003); k.rod((x, -.03, .048), (x, -.03, .055), .022, ZINC, n=20, ease=.002)
    k.rod((0, -.1, .048), (0, -.1, .06), .02, ZINC, n=24, ease=.002); k.box(-.004, -.116, .058, .004, -.084, .068, BLACK, .001); k.tube([(.05, -.16, 0), (.052, -.3, .0), (.04, -.6, -.01)], .008, BLACK, 8); k.done('tilt_box', .08, None, .6, .6)

def build(): side(); mast(); ram(); box(); save('tilting')
