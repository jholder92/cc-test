"""The iPhone game's bigger treats: a slide, a taproom, a sauna, a yoga studio, a stand to watch from, and the rewards. Run with:
  GYM_SCANS=<folder of Poly Haven models> GYM_CLOTHS=<folder of Poly Haven surfaces> python blender/extras.py [name ...]
With names it makes only those, into ios/Data/extras_try.gym. Coordinates are fitkit's; anything called name~part moves by itself in the game."""
import multiprocessing as mp, time
import fitkit, fitout, kit
from fitkit import *
from fitbits import *
from fitout import gymmat, stool, chair, carpet, pot, towel, tabletop, slab_bench, crate, heap, plate, till, lockkrab
Prints.SIZE, Prints.TALL = 2048, 3072; fitkit.PRINTS.__init__(); PRINTS = fitkit.PRINTS
CEDAR, CEDAR2, DARKWOOD, COPPER, FRAME = '#efd9c0', '#dcbb9a', '#8d6f58', '#d98a5b', '#24272c'
MAKE = {}
def thing(name, w, d):
    def f(g): MAKE[name] = (w, d, g); return g
    return f
def surfaces():
    surface('x_water', 1, .05, alpha=.5, color=(.25, .62, .72)); surface('x_clear', 1, .03, alpha=.06, color=(.85, .97, 1)); surface('x_beer', 1, .08); surface('x_rock', 1.4, .93, tex='d_rock', nrm='d_rock_n', bump=1.2); surface('x_ice', 1, .08, alpha=.62, color=(.86, .96, 1))
    for n, c in (('x_pink', (1., .16, .34)), ('x_teal', (.1, .92, .86)), ('x_amber', (1., .62, .2)), ('x_aqua', (.45, .85, 1.))): surface(n, 1, 1, unlit=True, glow=list(c), color=list(c))
    surface('x_print', 1, .55, tex='x_print'); surface('x_sticker', 1, .5, tex='x_print', cut=True); surface('x_screen', 1, .2, tex='x_print', glowTex='x_print', color=(.1, .1, .1), glow=[.6, .6, .6])
def planks(b, x0, x1, y0, y1, z0, z1, n, c=CEDAR, c2=CEDAR2, mat='oak', gap=.003, r=.003):
    """boards one above another, no two quite alike"""
    h = (y1 - y0) / n; q = np.random.default_rng(int(x0 * 91 + z0 * 37 + n))
    if b.far: b.box(mat, x0, y0, z0, x1, y1, z1, c); return
    for k in range(n): b.box(mat, x0, y0 + k * h + gap / 2, z0, x1, y0 + (k + 1) * h - gap / 2, z1, light(c) * (1 - (t := q.uniform(0, 1))) + light(c2) * t, r=r, cell=.5)
def ring(b, mat, x, y, z, R, r, c='#ffffff', n=40, m=8): a = np.arange(n if not b.far else 14) / (n if not b.far else 14) * 6.283; b.tube(mat, np.stack([x + R * np.cos(a), np.full(len(a), y), z + R * np.sin(a)], 1), r, c, n=m, smooth=1, closed=True)

# ---------------------------------------------------------------- to sit on
@thing('bleacher', 4, 3)
def bleacher(b):
    """three rows of birch benches with cushions on a steel frame, treads between them and a rail round the back"""
    F, P = '#2b3036', NAVY; x0, x1 = .12, 3.88; hues = [RUST, TEAL, GOLD, '#d8c9ae', SKY]
    for r in range(3):
        y, z = .45 + .45 * r, 2.38 - .9 * r; b.board(x0, y - .035, z, x1, y, z + .47, cell=.3)
        for k in range(8): X = x0 + .03 + k * .4636; b.cushion('canvas', X, y, z + .035, X + .45, y + .045, z + .45, hues[(k * 2 + r) % 5], puff=.008, r=.018, n=6, creases=.0015, seed=k)
        # the riser under the seat, and the tread your feet go on
        b.board(x0 + .05, .45 * r + .02, z + .03, x1 - .05, y - .036, z + .045, '#f0e6d6', cell=.4); b.box('rubber', x0, y - .038, z + .462, x1, y - .004, z + .4735, F, r=.002) if not b.far else None
        if r: b.board(x0, .45 * r - .03, z + .47, x1, .45 * r, z + .9, cell=.3); None if b.far else [b.box('rubber', x0 + .1, .45 * r, z + .8 + k * .025, x1 - .1, .45 * r + .002, z + .812 + k * .025, '#33363b', r=0) for k in range(3)]
        for x in (x0 + .05, 1.33, 2.67, x1 - .1): b.box('paint', x, 0, z + .06, x + .05, y - .036, z + .11, F, r=.004); b.box('paint', x, 0, z + .38, x + .05, y - .036, z + .43, F, r=.004)
        if r < 2: [b.bar('paint', (x, .04, z + .1), (x, y - .06, z - .45), .04, .04, F) for x in (x0 + .075, x1 - .075)]
        if not b.far: b.sign(f'row{r}', .2, .1, words(f'ROW {"ABC"[r]}', CREAM, None, fit=.95, tall=.72), dots=420, mat='sticker', at=(x0 + .28, y - .2, z + .0465))
    # stepped sides
    for x, s in ((x0 - .02, -1), (x1, 1)):
        for r in range(3): z = 2.38 - .9 * r; b.box('paint', x, .02, z - .0, x + .02, .44 + .45 * r, z + .47, P, r=.003); b.box('paint', x, .02, z - .43, x + .02, .89 + .45 * r, z, P, r=.003) if r < 2 else None
        q = x + (.0212 if s > 0 else -.0012); b.sign('cheer', 1.1, .42, words('MAKE SOME\nNOISE', CREAM, None, weight='Black', fit=.96, tall=.9), dots=300, mat='sticker', at=(q, .3, 1.55), yaw=s * math.pi / 2)
        b.tube('metal', [(x + .01, .02, .44), (x + .01, 2.2, .44), (x + .01, 2.32, .5), (x + .01, 2.32, .9), (x + .01, 1.5, 1.85), (x + .01, 1.45, 1.95), (x + .01, 1.4, 1.95), (x + .01, .9, 1.95)], .02, '#b9bdc2', n=12, smooth=5)
    for y in (1.75, 2.02, 2.32): b.rod('metal', (x0 - .01, y, .47), (x1 + .01, y, .47), .018, '#b9bdc2', n=12)
    b.box('paint', x0 + .1, 1.72, .491, x1 - .1, 2.28, .504, P, r=.004); b.sign('stand', 2.6, .36, words('COME ON, YOU CAN DO THIS', GOLD, None, weight='Black', fit=.98, tall=.86), dots=330, mat='sticker', at=(2, 2.0, .5055))
    if not b.far: cup(b, 3.7, .495, 2.5, RUST); b.scan('food_apple_01', .33, .945, 1.6, high=.075, near=500, far=60)

@thing('cowork', 3, 2)
def cowork(b):
    """an oak table on steel trestles: laptops, a lamp, somewhere to plug in, and a card with the wifi on it"""
    tabletop(b, 'oak', .12, .46, 2.88, 1.54, .722, .764, r=.07)
    for x in (.42, 2.58):
        for z in (.6, 1.4): b.bar('paint', (x - .1, 0, z), (x, .72, z), .04, .04, FRAME); b.bar('paint', (x + .1, 0, z), (x, .72, z), .04, .04, FRAME)
        b.box('paint', x - .03, .69, .56, x + .03, .722, 1.44, FRAME); b.box('paint', x - .07, .2, .585, x - .04, .235, 1.415, FRAME)
    for k, (x, z, f) in enumerate(((.8, .76, 1), (2.2, .76, 1), (.8, 1.24, -1), (2.2, 1.24, -1))):
        chair(b, x, .15 if f > 0 else 1.85, 0 if f > 0 else math.pi, ['#ffffff', '#e9c9a4'][k % 2]); laptop(b, x, .764, z, math.pi if f > 0 else 0, ('beta', 'emails', 'sheet', 'code')[k], (beta, emails, sheet, code)[k], ['#b9bdc2', '#3b3f45', '#d7c3b0', '#b9bdc2'][k])
        if not b.far: b.tube('rubber', [(x + f * .16, .772, z + f * .02), (x + f * .3, .768, z + f * .12), (1.5 + (.13 if x > 1.5 else -.13), .772, 1 + f * .03)], .0032, INK if k % 2 else WHITE, n=6, smooth=6)
    b.box('plastic', 1.36, .764, .93, 1.64, .806, 1.07, '#2a2d32', r=.012, seg=2); [b.rod('gloss', (1.42 + k * .055, .8065, 1), (1.42 + k * .055, .8085, 1), .017, '#0f1113', n=18) for k in range(4)] if not b.far else None
    b.scan('desk_lamp_arm_01', 1.5, .764, 1.38, math.pi / 2, high=.52, near=2600, far=260); pot(b, 1.5, .764, .62, .27, near=1600, far=160); mug(b, 1.12, .764, .66, GOLD, 1); mug(b, 1.86, .764, 1.36, TEAL, 4); bottle(b, 2.64, .764, .66, RUST, .22)
    with b.at(1.86, .764, .6, yaw=math.pi + .3, pitch=0): b.box('card', -.055, 0, -.001, .055, .075, .001, CREAM, r=0); b.sign('wifi', .1, .068, words('WIFI\nslopers-only', INK, CREAM, fit=.88, tall=.72), dots=900, at=(0, .0375, .0012)); b.sign('wifi', .1, .068, words('WIFI', INK, CREAM), dots=900, at=(0, .0375, -.0012), yaw=math.pi)
    # headphones left on a notebook
    b.box('hide', 1.08, .764, 1.2, 1.24, .778, 1.42, TEAL, r=.004); b.tube('plastic', [(1.1, .8, 1.31), (1.11, .87, 1.31), (1.16, .905, 1.31), (1.21, .87, 1.31), (1.22, .8, 1.31)], .001, INK, flat=(.022, .006), up=(0, 0, 1), smooth=6); [b.cushion('hide', x - .014, .779, 1.275, x + .014, .84, 1.345, INK, puff=.004, r=.012, n=5) for x in (1.105, 1.215)]
def window(d, w, h, c, t): d.rectangle((0, 0, w, h), fill='#f6f2ea'); d.rectangle((0, 0, w, h * .11), fill=c); d.text((w * .03, h * .055), t, font=FONT('Bold', h * .06), fill='#fff', anchor='lm')
def beta(d, w, h, im):
    window(d, w, h, '#2b4668', 'Project plan'); r = np.random.default_rng(3); d.rectangle((w * .04, h * .16, w * .4, h * .94), fill='#d8c8ae')
    P = [(w * r.uniform(.08, .36), h * (.88 - k * .08)) for k in range(9)]; [d.line((*P[k], *P[k + 1]), fill='#c8552b', width=int(h * .012)) for k in range(8)]; [d.ellipse((x - h * .025, y - h * .025, x + h * .025, y + h * .025), fill=HUES[k % 8]) for k, (x, y) in enumerate(P)]; [d.rectangle((w * .46, h * (.2 + k * .09), w * (.92 - .1 * (k % 3)), h * (.235 + k * .09)), fill='#8b8578') for k in range(8)]
def emails(d, w, h, im): window(d, w, h, '#c8552b', 'Inbox (46)'); [(d.rectangle((0, h * (.13 + k * .12), w, h * (.245 + k * .12)), fill='#fff' if k % 2 else '#f1e9da'), d.ellipse((w * .03, h * (.155 + k * .12), w * .03 + h * .07, h * (.225 + k * .12)), fill=HUES[k]), d.rectangle((w * .14, h * (.165 + k * .12), w * (.4 + .06 * (k % 3)), h * (.185 + k * .12)), fill='#23262b'), d.rectangle((w * .14, h * (.2 + k * .12), w * (.86 - .08 * (k % 4)), h * (.215 + k * .12)), fill='#9c968a')) for k in range(7)]
def sheet(d, w, h, im): window(d, w, h, '#3f8f55', 'Budget v9 FINAL'); [d.line((w * k / 7, h * .11, w * k / 7, h), fill='#cfc8b8', width=2) for k in range(8)]; [d.line((0, h * (.11 + k * .074), w, h * (.11 + k * .074)), fill='#cfc8b8', width=2) for k in range(13)]; [d.rectangle((w * (k + .15) / 7, h * (.13 + j * .074), w * (k + .75 - .05 * (j * k % 5)) / 7, h * (.16 + j * .074)), fill='#c8552b' if (j * k) % 7 == 5 else '#6f6a60') for j in range(11) for k in range(7) if (j + k * 3) % 4]
def code(d, w, h, im): d.rectangle((0, 0, w, h), fill='#16211f'); r = np.random.default_rng(8); [(lambda x: [d.rectangle((w * (x0 := x + .13 * i), h * (.05 + j * .065), w * (x0 + r.uniform(.04, .11)), h * (.08 + j * .065)), fill=['#9ff0c8', '#e0a13a', '#8fb7d9', '#f1efe9'][r.integers(4)]) for i in range(r.integers(1, 5))])(.04 + .05 * (j * 2 % 4)) for j in range(14)]

@thing('kiosk', 1, 1)
def kiosk(b):
    """a slim post with a big screen tipped back, a scanner under it and a sign over the top"""
    b.box('metal', .22, 0, .2, .78, .014, .72, '#5c6066', r=.006); b.box('paint', .3, .014, .3, .7, 1.02, .46, light(TEAL) * .9, r=.02, seg=3); b.box('oak', .33, .16, .4602, .67, .94, .466, r=.002)
    with b.at(.5, 1.2, .43, pitch=-.32):
        b.box('plastic', -.25, -.21, -.028, .25, .21, .02, BLACK, r=.016, seg=3); b.sign('kiosk', .455, .375, hello, dots=620, mat='screen', at=(0, 0, .0206))
    b.box('plastic', .37, .8, .466, .63, .92, .53, BLACK, r=.012, seg=2); b.box('gloss', .4, .825, .5302, .5, .895, .532, '#30070a', r=.002); b.box('x_pink', .405, .857, .5322, .495, .861, .5328, r=0); b.sign('scan', .1, .06, words('SCAN\nYOUR PASS', CREAM, None, fit=.95, tall=.8), dots=900, mat='sticker', at=(.565, .86, .5312))
    for x in (.31, .69): b.rod('metal', (x, 1.0, .33), (x, 1.68, .33), .012, '#b9bdc2')
    b.box('paint', .1, 1.66, .305, .9, 1.86, .355, RUST, r=.02, seg=3); b.sign('checkin', .72, .15, words('CHECK IN HERE', CREAM, None, weight='Black', fit=.96, tall=.7), dots=520, mat='sticker', at=(.5, 1.76, .3562))
    if not b.far: b.tube('rubber', [(.5, .02, .3), (.46, .012, .15), (.4, .012, .04)], .006, INK, smooth=5)
def hello(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#1f6f6b'); d.text((w * .5, h * .2), 'Hello again!', font=FONT('Black', h * .15), fill='#f7efe0', anchor='mm'); d.text((w * .5, h * .34), 'Tap to check yourself in', font=FONT('Medium', h * .062), fill='#cfe6dc', anchor='mm')
    for k, (t, c) in enumerate((('I’m a member', '#e0a13a'), ('I booked online', '#c8552b'), ('I have a pass', '#2b4668'))): y = h * (.44 + k * .175); d.rounded_rectangle((w * .1, y, w * .9, y + h * .145), h * .04, fill=c); d.text((w * .5, y + h * .072), t, font=FONT('Bold', h * .075), fill='#fff', anchor='mm')

@thing('recovery', 2, 2)
def recovery(b):
    """a massage chair in a white shell, with boots that squeeze your legs and a trolley to run them from"""
    C, S = '#3a3433', '#eeece6'; carpet(b, .08, .1, 1.92, 1.9, 'rugpod', lambda d, w, h, im: fitout.weave(d, w, h, im, '#7d9a7c', CREAM, NAVY))
    b.box('plastic', .56, .017, .3, 1.44, .09, 1.3, BLACK, r=.03, seg=3)
    # the shell: one curved side each way, swept from the arm up round the back
    for s in (-1, 1):
        def side(t, a, o=0.): z = .2 + 1.12 * t; top = soft(t, [(0, 1.18), (.12, 1.2), (.3, .92), (.45, .7), (.8, .66), (1, .56)]); low = soft(t, [(0, .5), (.2, .14), (.8, .09), (1, .16)]); y = low + (top - low) * a; return np.stack([1 + s * (.44 + .05 * np.sin(math.pi * np.clip(a, 0, 1)) + .02 * np.sin(math.pi * t) + o), y, z], -1)
        b.skin('gloss', side, (0, 1, 22), (0, 1, 12), S, mid=(1, .5, .7)); b.skin('gloss', lambda t, a: side(t, a, -.075), (0, 1, 22), (0, 1, 8), light(S) * .8, mid=(1 + s * 3, .5, .7)); t = np.linspace(0, 1, 26)
        b.tube('plastic', side(t, np.ones(26), -.036), .001, '#d9d6cd', flat=(.085, .03), up=(1, 0, 0), smooth=1); b.tube('x_teal', side(t, np.full(26, .52), .0015)[3:-2], .004, n=6, smooth=1); b.cushion('hide', 1 + s * .41 - .055, .62, .62, 1 + s * .41 + .055, .7, 1.24, C, puff=.012, r=.03, n=8, creases=.002, seed=s + 2)
    b.cushion('hide', .64, .24, .62, 1.36, .42, 1.3, C, puff=.022, r=.05, n=11, creases=.005, piping='#8a5b3c', sag=.012)
    with b.at(1, .36, .66, pitch=-.42):
        for x0, x1, d in ((-.36, -.13, .19), (-.13, .13, .15), (.13, .36, .19)): b.cushion('hide', x0 + .004, 0, -.02, x1 - .004, .8, d - .02, C, puff=.022, r=.05, n=10, creases=.004, seed=int(x0 * 9) + 5, piping='#8a5b3c')
        b.cushion('fleece', -.17, .6, .12, .17, .8, .22, CREAM, puff=.03, r=.04, n=8, creases=.003); b.skin('gloss', lambda t, a: np.stack([.42 * a, -.05 + .97 * t, -.06 - .07 * np.cos(a * 1.4) * (1 - .4 * t ** 3)], -1), (0, 1, 14), (-1, 1, 16), S, mid=(0, .4, 3))
    # the leg rest, two wells in it
    with b.at(1, .3, 1.28, pitch=.5): b.box('gloss', -.34, -.05, -.09, .34, .04, .4, S, r=.03, seg=3); [b.cushion('hide', x - .055 if abs(x) > .2 else x - .04, .0, -.07, x + .055 if abs(x) > .2 else x + .04, .15, .38, C, puff=.012, r=.03, n=8, creases=.002) for x in (-.28, 0, .28)]
    # the boots, stood up by themselves, and their pump
    for k, x in enumerate((1.68, 1.83)):
        for j in range(5): b.cushion('canvas', x - .075, .03 + j * .13, 1.42 - .0 * j, x + .075, .165 + j * .13, 1.57, [INK, '#31353b'][j % 2], puff=.012, r=.04, n=7, creases=.003, seed=j)
        b.cushion('canvas', x - .06, .02, 1.45, x + .06, .12, 1.74, INK, puff=.01, r=.04, n=7, seed=9); b.box('plastic', x - .003, .1, 1.571, x + .003, .66, 1.576, RUST, r=.001)
    with b.at(1.74, 0, .62): b.box('oak', -.16, .42, -.18, .16, .45, .18, r=.006); [b.box('paint', x - .012, 0, z - .012, x + .012, .42, z + .012, FRAME) for x in (-.14, .14) for z in (-.16, .16)]; b.box('oak', -.14, .12, -.16, .14, .135, .16); b.box('plastic', -.12, .45, -.1, .12, .57, .08, S, r=.02, seg=3); b.sign('pump', .18, .08, words('18:00', '#9ff0c8', '#10201d', fit=.8, tall=.6, round=.1), dots=600, mat='screen', at=(0, .515, .0806)); folded(b, 0, .135, 0, SAGE); folded(b, 0, .173, 0, CREAM)
    if not b.far: [b.tube('rubber', [(1.74 + d, .5, .7), (1.78 + d, .62, 1.0), (1.72 + 2 * d, .75, 1.3), (1.75 + 2.2 * d, .68, 1.46)], .009, INK, n=7, smooth=7) for d in (-.03, .03)]

@thing('yoga', 5, 4)
def yoga(b):
    """a sprung cork floor edged in oak, six mats, blocks and bolsters"""
    b.box('cork', .05, 0, .05, 4.95, .0205, 3.95, '#f2e2cf', r=.002, cell=.25)
    for z in (.03, 3.9): b.box('oak', .03, 0, z, 4.97, .022, z + .07, r=.004, along='x')
    for x in (.03, 4.9): b.box('oak', x, 0, .1, x + .07, .022, 3.9, r=.004, along='z')
    T = ['#4e7f7b', '#a06a74', '#5f6a94', '#6f8a5c', '#c08f52', '#56496b']
    for k, (x, z) in enumerate(((2.5, .75), (4.2, 2.1), (2.5, 2.1), (.8, 2.1), (3.35, 3.3), (1.65, 3.3))):
        with b.at(x, .0205, z): b.box('hide', -.72, 0, -.32, .72, .0065, .32, T[k], r=.002, cell=.3); None if b.far else [b.tube('canvas', [(-.7, .0068, s * .3), (.7, .0068, s * .3)], .0016, light(T[k]) * 1.5, n=4, smooth=1) for s in (-1, 1)]
        if k and not b.far: b.box('cork', x + .5, .0205, z + .36, x + .73, .092, z + .47, r=.01, seg=2); bottle(b, x - .6, .0205, z + .42, HUES[k], .22, .033)
    # bolsters in a heap, a chest of blocks and blankets, a singing bowl by the teacher's mat
    for i, (y, z) in enumerate(((.115, .24), (.115, .47), (.31, .355))): b.rod('wool', (4.1, y, z), (4.8, y, z), .1, [T[1], T[0], T[4]][i], n=26, bev=.03); [b.rod('wool', (x, y, z), (x + s * .002, y, z), .03, light(T[i]) * .6, n=14) for x, s in ((4.099, -1), (4.801, 1))]
    for y in (.02, .42): b.box('oak', .16, y, .12, .9, y + .02, .46, r=.004, along='x')
    for x in (.16, .52, .88): b.box('oak', x, .04, .12, x + .02, .42, .46, r=.003)
    if not b.far: [b.box('cork', .2 + .155 * (i % 2), .04 + .08 * (i // 2), .17, .345 + .155 * (i % 2), .118 + .08 * (i // 2), .4, r=.008, seg=2) for i in range(8)]
    [folded(b, .71, .04 + .06 * i, .29, [CREAM, SAGE, RUST, NAVY, GOLD][i], w=.3, d=.28, h=.058) for i in range(5)]
    with b.at(3.45, .0205, .7): b.cushion('wool', -.09, 0, -.09, .09, .035, .09, BRICK, puff=.01, r=.017, n=7); b.lathe('metal', [(0, .036), (.035, .036), (.064, .06), (.07, .096), (.066, .096), (.058, .064), (.03, .043), (0, .043)], BRASS, 30); b.rod('maple', (.05, .1, .04), (-.07, .1, -.02), .008, n=10)
    pot(b, .46, .44, .29, .4)

# ---------------------------------------------------------------- on show
@thing('mural', 3, 1)
def mural(b):
    """a painting as tall as you are, in an oak frame on feet"""
    for x in (.24, 2.76): b.box('oak', x - .04, 0, .12, x + .04, .07, .88, r=.006); b.bar('oak', (x, .05, .22), (x, .6, .44), .05, .05, r=.004); b.box('oak', x - .035, .06, .42, x + .035, 2.42, .46, r=.004, along='y')
    b.box('canvas', .1, .32, .46, 2.9, 2.36, .5, CREAM, r=.004); b.sign('mural', 2.8, 2.04, dawn, dots=460, at=(1.5, 1.34, .5012))
    for y in (.27, 2.36): b.box('oak', .05, y, .45, 2.95, y + .05, .53, r=.006, along='x')
    for x in (.05, 2.9): b.box('oak', x, .32, .45, x + .05, 2.36, .53, r=.006, along='y')
    b.box('metal', 1.28, .16, .47, 1.72, .25, .478, BRASS, r=.003); b.sign('plaque', .4, .07, words('“FIRST LIGHT”  painted by the regulars', INK, None, weight='Medium', fit=.94, tall=.5), dots=600, mat='sticker', at=(1.5, .205, .4792)); b.box('oak', 1.26, .14, .44, 1.74, .27, .47, r=.004)
def dawn(d, w, h, im):
    """layer behind layer of hills at sunrise, and two people on the big face at the front, roped together"""
    A = lambda a, c, t: tuple(int(p + (q - p) * t) for p, q in zip(a, c)); r = np.random.default_rng(11)
    for y in range(h): t = y / h; d.line((0, y, w, y), fill=A((32, 66, 92), (244, 176, 104), min(1, t * 1.5) ** 1.3))
    sx, sy = w * .3, h * .43; [d.ellipse((sx - R, sy - R, sx + R, sy + R), fill=c) for R, c in ((h * .2, (246, 190, 120)), (h * .15, (249, 208, 143)), (h * .105, (253, 236, 196)))]
    for k in range(5): y = h * (.1 + .055 * k); x = w * r.uniform(-.1, .6); d.rounded_rectangle((x, y, x + w * r.uniform(.25, .5), y + h * .012), h * .006, fill=(247, 205, 158))
    for k, (y0, c) in enumerate(((.5, (196, 132, 112)), (.58, (150, 100, 108)), (.66, (112, 96, 122)), (.76, (62, 98, 108)))):
        x = np.linspace(0, 1, 90); q = y0 + sum(np.sin(x * f + r.uniform(0, 6)) * a for f, a in ((5 + k, .045), (13 + k * 2, .02), (31, .009))) + np.abs(((x * (3 + k) + r.uniform()) % 1) - .5) * .13 - .05; d.polygon([(0, h)] + [(X * w, Y * h) for X, Y in zip(x, q)] + [(w, h)], fill=c); [d.line((X * w, Y * h, X * w + w * .012, Y * h + h * .05), fill=A(c, (255, 220, 170), .28), width=5) for X, Y in zip(x[::5], q[::5])]
    F = [(.62, 1), (.6, .82), (.66, .7), (.63, .55), (.71, .4), (.69, .28), (.78, .14), (.86, .07), (1, .1), (1, 1)]; d.polygon([(x * w, y * h) for x, y in F], fill=(196, 84, 46))
    for p, c in (([(.71, .4), (.69, .28), (.78, .14), (.8, .34), (.76, .5)], (228, 122, 66)), ([(.63, .55), (.71, .4), (.76, .5), (.72, .7), (.66, .7)], (214, 104, 56)), ([(.8, .34), (.78, .14), (.86, .07), (.9, .3)], (240, 148, 84)), ([(.76, .5), (.8, .34), (.9, .3), (.92, .62), (.8, .78)], (178, 72, 42)), ([(.6, .82), (.66, .7), (.72, .7), (.8, .78), (.74, 1), (.62, 1)], (150, 58, 40)), ([(.9, .3), (.86, .07), (1, .1), (1, .5), (.92, .62)], (160, 66, 42))): d.polygon([(x * w, y * h) for x, y in p], fill=c)
    def man(x, y, s, c, c2): # one arm up, one bent; one knee high
        J = lambda *l: [(x + a * s, y + e * s) for a, e in l]; W = int(s * .13); [d.line(J(*l), fill=k, width=W, joint='curve') for l, k in (([(0, 0), (.02, -.42)], c), ([(.02, -.38), (.2, -.62), (.24, -.92)], '#f0c49a'), ([(.02, -.38), (.24, -.28), (.34, -.5)], '#f0c49a'), ([(0, 0), (.26, .04), (.24, .34)], c2), ([(0, 0), (.02, .36), (.12, .68)], c2))]; [d.ellipse((a - W * r_, e - W * r_, a + W * r_, e + W * r_), fill=k) for (a, e), r_, k in ((J((.04, -.58))[0], .85, '#3a2620'), (J((.24, .36))[0], .55, INK), (J((.12, .7))[0], .55, INK), (J((0, 0))[0], .62, c2))]
    d.line([(w * .765, h * .25), (w * .7, h * .42), (w * .665, h * .58), (w * .652, h * .665)], fill='#fdf0d2', width=max(3, int(w * .0025)), joint='curve'); man(w * .738, h * .26, h * .13, '#1f6f6b', '#23262b'); man(w * .622, h * .66, h * .13, '#e0a13a', '#2b4668')
    [d.line([(w * x, h * y), (w * (x + .012), h * (y - .01)), (w * (x + .024), h * y)], fill='#3a3f55', width=5) for x, y in ((.42, .2), (.46, .17), (.5, .215))]
    a = np.asarray(im).astype(float); n = np.random.default_rng(2).normal(0, 5, a.shape[:2])[..., None]; a[..., :3] = np.clip(a[..., :3] + n + 5 * np.sin(np.arange(a.shape[1]) * .9)[None, :, None], 0, 255); im.paste(Image.fromarray(a.astype('u1')))

def cupof(b, x, y, z, k, c, handles=True):
    """a trophy cup on a stepped stone"""
    with b.at(x, y, z, k=k):
        b.box('walnut', -.05, 0, -.05, .05, .035, .05, r=.003); b.box('metal', -.03, .008, .0502, .03, .027, .052, BRASS, r=.001); b.lathe('chrome', [(0, .035), (.036, .035), (.034, .044), (.012, .056), (.009, .08), (.014, .09), (.009, .1), (.03, .125), (.052, .16), (.058, .21), (.062, .23), (.058, .23), (.05, .165), (.02, .125), (0, .12)], c, 34)
        if handles: [b.tube('chrome', [(s * .054, .215, 0), (s * .085, .222, 0), (s * .094, .19, 0), (s * .075, .155, 0), (s * .044, .148, 0)], .0045, c, n=8, smooth=5) for s in (-1, 1)]
@thing('trophy', 2, 1)
def trophy(b):
    """an oak cabinet with glass doors, lit shelves, and cups on them"""
    X0, X1, Z0, Z1, H = .08, 1.92, .1, .56, 2.06; G, SI, BR = '#e8b23c', '#d5d9de', '#c07d49'
    b.box('oak', X0, 0, Z0, X1, .5, Z1, r=.004); b.box('walnut', X0 - .02, .5, Z0 - .01, X1 + .02, .53, Z1 + .02, r=.004); b.box('walnut', X0 - .02, H - .1, Z0 - .01, X1 + .02, H, Z1 + .02, r=.006); b.box('jersey', X0, .53, Z0, X1, H - .1, Z0 + .02, NAVY, r=0)
    for x in (X0, X1 - .035): b.box('walnut', x, .53, Z1 - .035, x + .035, H - .1, Z1, r=.003, along='y'); b.box('x_clear', x + .012, .53, Z0 + .02, x + .02, H - .1, Z1 - .035, r=0)
    b.box('walnut', .985, .53, Z1 - .02, 1.015, H - .1, Z1, r=.002, along='y')
    for k in range(2): x = X0 + .04 + k * .925; b.box('x_clear', x, .54, Z1 - .012, x + .895, H - .105, Z1 - .006, r=0); b.rod('metal', (.955 + k * .09, 1.12, Z1 + .012), (.955 + k * .09, 1.3, Z1 + .012), .006, BRASS); b.box('oak', x, .05, Z1, x + .895, .46, Z1 + .016, '#efe0c8', r=.003); b.rod('metal', (x + .4, .4, Z1 + .03), (x + .5, .4, Z1 + .03), .006, BRASS)
    for y in (.985, 1.43): b.box('x_clear', X0 + .03, y, Z0 + .03, X1 - .03, y + .01, Z1 - .05, r=0); b.box('x_amber', X0 + .04, y - .004, Z0 + .022, X1 - .04, y + .002, Z0 + .028, r=0)
    b.box('x_amber', X0 + .04, H - .106, Z1 - .1, X1 - .04, H - .1, Z1 - .08, r=0)
    for x, y, k, c in ((.98, 1.44, 1.7, G), (.4, 1.44, 1.15, SI), (.68, 1.44, .9, BR), (1.3, 1.44, 1.05, G), (1.62, 1.44, 1.35, SI), (.36, .995, 1.2, BR), (1.66, .995, 1.3, G)): cupof(b, x, y, .33, k, c)
    # a gold hold on a stand, medals, a photo of the first day, a chalky shoe somebody won in
    with b.at(1.0, .995, .32): b.box('walnut', -.09, 0, -.07, .09, .05, .07, r=.004); b.rod('metal', (0, .05, 0), (0, .12, 0), .008, BRASS); b.hold('jug2', 0, .2, 0, '#e8b23c', 1.1, pitch=-.2)
    for k, (c, r) in enumerate(((G, RUST), (SI, NAVY), (BR, TEAL))): x = .58 + .15 * k + (.4 if k == 2 else 0); b.tube('jersey', [(x - .03, 1.37, .16), (x - .012, 1.2, .17), (x, 1.13, .18)], .001, r, flat=(.024, .002), up=(0, 0, 1), smooth=2); b.tube('jersey', [(x + .03, 1.37, .16), (x + .012, 1.2, .17), (x, 1.13, .18)], .001, r, flat=(.024, .002), up=(0, 0, 1), smooth=2); b.rod('chrome', (x, 1.1, .176), (x, 1.1, .184), .034, c, n=28, bev=.002)
    with b.at(.5, .54, .3, yaw=.15, pitch=-.12): b.box('oak', -.17, 0, -.01, .17, .26, .01, r=.004); b.sign('dayone', .3, .22, dayone, dots=600, at=(0, .13, .0106))
    with b.at(1.12, .53, .32): b.box('walnut', -.13, 0, -.08, .13, .03, .08, r=.004); shoe(b, 0, .033, 0, 1.2, RUST, CREAM)
    with b.at(1.58, .54, .28, yaw=-.12, pitch=-.12): b.box('walnut', -.14, 0, -.01, .14, .3, .01, r=.004); b.sign('award', .24, .26, award, dots=560, at=(0, .15, .0106))
def dayone(d, w, h, im): d.rectangle((0, 0, w, h), fill='#cdb89a'); d.rectangle((0, h * .72, w, h), fill='#7c6a58'); [d.polygon([(w * x, h * .72), (w * (x + .03), h * .1), (w * (x + .24), h * .1), (w * (x + .2), h * .72)], fill=c) for x, c in ((.05, '#efe6d3'), (.38, '#1f6f6b'), (.7, '#efe6d3'))]; [(d.ellipse((w * (x - .025), h * .44, w * (x + .025), h * .52), fill='#d9a27a'), d.rounded_rectangle((w * (x - .035), h * .525, w * (x + .035), h * .72), w * .015, fill=c), d.rectangle((w * (x - .03), h * .7, w * (x + .03), h * .86), fill='#2b2f36')) for x, c in ((.2, '#c8552b'), (.32, '#2b4668'), (.44, '#e0a13a'), (.56, '#7d9a7c'), (.68, '#a8432f'), (.8, '#5b93b8'))]
def award(d, w, h, im): d.rectangle((0, 0, w, h), fill='#fbf5e6'); d.rectangle((w * .05, h * .05, w * .95, h * .95), outline='#c9962f', width=int(w * .015)); d.text((w / 2, h * .24), 'GYM OF\nTHE YEAR', font=FONT('Black', h * .1), fill='#23262b', anchor='mm', align='center'); d.ellipse((w * .34, h * .44, w * .66, h * .44 + w * .32), fill='#c9962f'); d.text((w / 2, h * .44 + w * .16), '1st', font=FONT('Black', h * .1), fill='#fbf5e6', anchor='mm'); d.text((w / 2, h * .85), 'as voted by us', font=FONT('Medium', h * .05), fill='#6f6a60', anchor='mm')

@thing('washer', 2, 2)
def washer(b):
    """a steel hold washer with its hood up, jets inside, a rail to push racks along and a crate waiting"""
    S = '#c9cdd1'; x0, x1, z0, z1 = .12, .98, .3, 1.3
    [(b.rod('metal', (x, 0, z), (x, .16, z), .02, S), b.rod('rubber', (x, 0, z), (x, .02, z), .03, BLACK)) for x in (x0 + .06, x1 - .06) for z in (z0 + .06, z1 - .06)]
    b.box('metal', x0, .16, z0, x1, .84, z1, S, r=.008); b.box('metal', x0 + .04, .2, z1, x1 - .04, .6, z1 + .012, light(S) * .85, r=.004); b.box('plastic', x0 + .06, .62, z1, x1 - .06, .82, z1 + .02, BLACK, r=.006); b.sign('wash', .68, .16, washui, dots=620, mat='screen', at=((x0 + x1) / 2, .72, z1 + .0206)); b.rod('metal', (x0 + .2, .5, z1 + .035), (x1 - .2, .5, z1 + .035), .009, S)
    b.box('gloss', x0 + .05, .845, z0 + .05, x1 - .05, .848, z1 - .05, '#1d3a44', r=0); [b.tube('metal', [((x0 + x1) / 2 + .34 * math.cos(a), .87, .8 + .34 * math.sin(a)), ((x0 + x1) / 2, .875, .8), ((x0 + x1) / 2 - .34 * math.cos(a), .87, .8 - .34 * math.sin(a))], .011, S, n=8, smooth=1) for a in (.5, 2.1)]
    # the wire tray with clean holds in it
    if not b.far:
        for k in range(12): t = k / 11; b.rod('metal', (x0 + .06 + t * .74, .9, z0 + .07), (x0 + .06 + t * .74, .9, z1 - .07), .0028, S, n=5); b.rod('metal', (x0 + .06, .9, z0 + .07 + t * .86), (x0 + .8, .9, z0 + .07 + t * .86), .0028, S, n=5)
    for q in ((x0 + .05, z0 + .06, x0 + .05, z1 - .06), (x1 - .05, z0 + .06, x1 - .05, z1 - .06), (x0 + .05, z0 + .06, x1 - .05, z0 + .06), (x0 + .05, z1 - .06, x1 - .05, z1 - .06)): b.rod('metal', (q[0], .9, q[1]), (q[2], .9, q[3]), .005, S, n=7); b.rod('metal', (q[0], 1.0, q[1]), (q[2], 1.0, q[3]), .005, S, n=7)
    heap(b, .4, .92, .62, .2, .2, 1, 8); heap(b, .7, .92, 1.0, .2, .2, 4, 8)
    # the hood, held up on two arms, and its steam pipe
    for x in (x0 + .02, x1 - .02): b.box('metal', x - .02, .84, z0, x + .02, 1.86, z0 + .05, S, r=.004); b.bar('metal', (x, 1.3, z0 + .04), (x, 1.5, z0 + .5), .02, .03, '#8d9399')
    b.box('metal', x0, 1.42, z0 + .02, x1, 1.86, z1, S, r=.02, seg=2); b.box('gloss', x0 + .03, 1.415, z0 + .05, x1 - .03, 1.42, z1 - .03, '#23414b', r=0); b.rod('metal', (x0 + .15, 1.5, z1 + .03), (x1 - .15, 1.5, z1 + .03), .011, '#5c6066'); [b.rod('metal', (x, 1.5, z1), (x, 1.5, z1 + .03), .008, '#5c6066') for x in (x0 + .18, x1 - .18)]; b.sign('washname', .6, .14, words('HOLD SPA', NAVY, None, weight='Black', fit=.96, tall=.8), dots=420, mat='sticker', at=((x0 + x1) / 2, 1.7, z1 + .0012)); b.tube('metal', [(.55, 1.86, .5), (.55, 2.1, .5), (.55, 2.2, .42), (.55, 2.2, .06)], .06, '#aeb3b8', n=18, smooth=5)
    # the drying table
    b.box('metal', 1.02, .82, .32, 1.9, .85, 1.28, S, r=.004); [b.box('metal', x, 0, z, x + .035, .82, z + .035, S, r=.004) for x in (1.04, 1.85) for z in (.34, 1.22)]; b.box('metal', 1.04, .28, .34, 1.88, .3, 1.26, light(S) * .85, r=.003)
    with b.at(1.46, .85, .8): b.box('towel', -.38, 0, -.4, .38, .012, .4, '#e9e4d6', r=.004); r = np.random.default_rng(4); [b.hold(fitout.KINDS[(k * 5) % 12], -.27 + .18 * (k % 4), .035, -.27 + .27 * (k // 4), HUES[k % 8], .9, yaw=r.uniform(-3, 3), pitch=-1.57, plain=True) for k in range(12)]
    crate(b, 1.46, .3, .8, w=.6, d=.44, h=.32, label='MUCKY', seed=3)
    if not b.far: b.tube('rubber', [(.3, .3, z0), (.28, .3, .16), (.24, .1, .1), (.3, .02, .06)], .018, '#3f6f8f', smooth=6); b.tube('rubber', [(.5, .3, z0), (.5, .28, .14), (.55, .1, .1), (.5, .02, .05)], .018, '#a8432f', smooth=6); bottle(b, 1.8, .3, .46, SKY, .26, .05, WHITE, 'plastic')
def washui(d, w, h, im): d.rectangle((0, 0, w, h), fill='#10201d'); d.text((w * .04, h * .5), '55°', font=FONT('Black', h * .62), fill='#9ff0c8', anchor='lm'); [d.rounded_rectangle((w * (.36 + k * .21), h * .2, w * (.54 + k * .21), h * .8), h * .12, fill=c) for k, c in enumerate(('#e0a13a', '#1f6f6b', '#c8552b'))]; [d.text((w * (.45 + k * .21), h * .5), t, font=FONT('Bold', h * .24), fill='#fff', anchor='mm') for k, t in enumerate(('JUGS', 'CRIMPS', 'EXTRA'))]

# ---------------------------------------------------------------- for fun
SL = dict(x0=1.15, x1=4.75, top=2.02, end=.3)
def chute(g): t = np.clip((g - SL['x0']) / (SL['x1'] - SL['x0'] - .75), 0, 1); return SL['end'] + (SL['top'] - SL['end']) * (1 - t * t * (3 - 2 * t))
@thing('slide', 6, 3)
def slide(b):
    """a timber tower with a striped roof, a ladder up the front and a long wavy chute down to a crash mat"""
    M = lambda g: 6 - g; H = SL['top']; X0 = SL['x0']; stripes = [CREAM, RUST]
    def B(mat, g0, y0, z0, g1, y1, z1, c='#ffffff', **k): b.box(mat, M(g1), y0, z0, M(g0), y1, z1, c, **k)
    for g in (.07, X0 - .07):
        for z in (.42, 1.58): B('oak', g - .05, 0, z - .05, g + .05, H + 1.08, z + .05, r=.008, along='y'); B('metal', g - .058, 0, z - .058, g + .058, .12, z + .058, '#2b2e33', r=.003)
    for z in (.42, 1.58): B('oak', .1, H - .16, z - .035, X0 - .1, H - .04, z + .035, r=.004, along='x')
    [B('oak', .03 + i * .185, H - .038, .36, .208 + i * .185, H, 1.64, light('#ffffff') * (.9 + .05 * (i % 3)), r=.004, along='z') for i in range(6)]
    # rails: ply panels with round holes, so that you can see who's up there
    for y in (H + .1, H + .78): B('oak', .1, y, .4, X0 - .1, y + .07, .45, r=.005, along='x'); B('oak', .05, y, .47, .1, y + .07, 1.53, r=.005, along='z')
    [B('paint', .16 + i * .125, H + .17, .413, .235 + i * .125, H + .78, .437, [TEAL, GOLD, RUST][i % 3], r=.008) for i in range(7)]; [B('paint', .063, H + .17, .52 + i * .135, .087, H + .78, .6 + i * .135, [GOLD, RUST, TEAL][i % 3], r=.008) for i in range(8)]
    for z, s in ((1.0, -1), (1.0, 1)):
        with b.at(M(X0 / 2), H + 1.42, 1.0, pitch=s * .5): 
            for i in range(8): b.box('canvas', -.68 + i * .17, -.008, 0 if s > 0 else -.83, -.51 + i * .17, .008, .83 if s > 0 else 0, stripes[i % 2], r=.003)
    if not b.far: [b.tube('canvas', [(M(X0 / 2) - .68 + i * .17 + .17 * t, H + 1.02 - .07 * math.sin(math.pi * t), 1.0 + s * .735) for t in np.linspace(0, 1, 7)], .012, stripes[i % 2], n=6, smooth=1) for i in range(8) for s in (-1, 1)]
    for g in (-.02, X0 + .02): [b.bar('oak', (M(g), H + 1.02, 1 + s * .7), (M(g), H + 1.4, 1), .05, .05, r=.004) for s in (-1, 1)]
    b.rod('metal', (M(X0 / 2), H + 1.42, 1), (M(X0 / 2), H + 1.86, 1), .012, STEEL); b.sheet('canvas', np.stack([np.stack([M(X0 / 2) - .3 * t, H + 1.84 - .22 * s + (.11 * t) * (2 * s - 1) * 1. + .012 * np.sin(t * 7), 1 + .03 * np.sin(t * 6)], -1) for s in (0, 1) for t in [np.linspace(0, 1, 9)]]), RUST, mid=(3, 3, -9)); b.sheet('canvas', np.stack([np.stack([M(X0 / 2) - .3 * t, H + 1.84 - .22 * s + (.11 * t) * (2 * s - 1) * 1. + .012 * np.sin(t * 7), 1 + .03 * np.sin(t * 6)], -1) for s in (0, 1) for t in [np.linspace(0, 1, 9)]]), RUST, mid=(3, 3, 9))
    # the ladder, leaning back against the deck
    m = X0 / 2; Z = lambda y: 1.80 - .12 * y / (H + .62)
    for s in (-1, 1): b.bar('oak', (M(m + s * .25), 0, Z(0)), (M(m + s * .25), H + .62, Z(H + .62)), .045, .07, r=.01); b.box('rubber', M(m + s * .25) - .03, 0, Z(0) - .045, M(m + s * .25) + .03, .03, Z(0) + .045, BLACK, r=.006)
    for i in range(1, 8): y = i * .27; b.rod('oak', (M(m - .24), y, Z(y)), (M(m + .24), y, Z(y)), .019, light(GOLD) * 1.2, n=14)
    # the chute: a round-bottomed trough with rolled edges, on posts
    n = 60 if not b.far else 16; g = np.linspace(X0 - .06, SL['x1'], n + 1); y = np.where(g < X0, H, chute(g)); T = np.gradient(y, g); nrm = np.stack([T, -np.ones(n + 1)], 1); nrm = unit(nrm)
    prof = [(-.43, .2), (-.405, .215), (-.38, .2), (-.36, .1), (-.31, .03), (-.2, .004), (0, 0), (.2, .004), (.31, .03), (.36, .1), (.38, .2), (.405, .215), (.43, .2)]; under = [(-.43, .2), (-.4, .08), (-.33, -.012), (-.2, -.035), (0, -.04), (.2, -.035), (.33, -.012), (.4, .08), (.43, .2)]
    def sweep(p): return np.stack([np.stack([M(g + nrm[:, 0] * -o), y - nrm[:, 1] * o, np.full(n + 1, 1 + z)], -1) for z, o in p], 1)
    b.sheet('gloss', sweep(prof), '#ff7a3a', mid=(3, -9, 1)); b.sheet('gloss', sweep(under), '#e8692c', mid=(3, 9, 1)); [b.add('gloss', np.vstack([sweep(prof)[i], sweep(under)[i]]), [(s, 0, 0)] * 22, [(a, a + 1, 13 + min(8, int(a * 9 / 13))) for a in range(12)] + [(13 + q, 13 + q + 1, int((q + 1) * 12 / 8)) for q in range(8)], np.zeros((22, 2)), '#c9531f') for i, s in ((n, -1), (0, 1))]
    for q in (2.1, 3.1, 4.25):
        for z in (.64, 1.36): B('oak', q - .04, 0, z - .04, q + .04, chute(np.array(q)) - .02, z + .04, r=.006, along='y')
        B('oak', q - .035, chute(np.array(q)) - .13, .6, q + .035, chute(np.array(q)) - .06, 1.4, r=.005, along='z')
    gymmat(b, M(5.72), .3, M(4.72), 1.7, .1, NAVY); b.sign('slide', .9, .24, words('THE SLIDE', CREAM, TEAL, weight='Black', fit=.86, tall=.74, round=.2), dots=420, mat='sticker', at=(M(2.6), .46, 1.4255)); b.box('paint', M(2.6) - .47, .33, 1.4, M(2.6) + .47, .59, 1.424, TEAL, r=.01)
    with b.at(M(5.45), 0, 2.45, yaw=-.25): b.box('oak', -.03, 0, -.03, .03, 1.1, .03, r=.005, along='y'); b.box('metal', -.16, 0, -.16, .16, .012, .16, '#5c6066', r=.004); b.box('paint', -.26, .62, .03, .26, 1.16, .05, CREAM, r=.02, seg=2); b.sign('rules', .46, .48, rules, dots=480, mat='sticker', at=(0, .89, .0512))
def rules(d, w, h, im): d.text((w / 2, h * .12), 'SLIDE RULES', font=FONT('Black', h * .12), fill='#c8552b', anchor='mm'); [d.text((w * .06, h * (.28 + .13 * k)), t, font=FONT('Bold', h * .075), fill='#23262b', anchor='lm') for k, t in enumerate(('1  One at a time', '2  Feet first', '3  Grown-ups count too', '4  Whooping allowed', '5  Go round again'))]

@thing('softplay', 3, 3)
def softplay(b):
    """soft shapes in the corners, padded mats in the middle, and a pool of balls"""
    H = ['#e2682f', '#2f8f88', '#e8b23c', '#4f8fc0', '#c65a84', '#7fae63']
    for i in range(3):
        for j in range(3): b.box('hide', .04 + i * .975, .002, .04 + j * .975, 1.0 + i * .975, .03, 1.0 + j * .975, light(['#8fb9b1', '#f0dfba', '#a9c7dc'][(i + j) % 3]), r=.008, seg=2, cell=.3)
    def soft_(x0, y0, z0, x1, y1, z1, c, s=0): b.cushion('hide', x0, y0, z0, x1, y1, z1, c, puff=.012, r=.035, n=8, creases=.0025, seed=s)
    # along the back: steps up to a platform, a wedge down
    for k in range(3): soft_(.08 + k * .3, .03, .08, .38 + k * .3, .2 + k * .17, .78, H[k], k)
    soft_(.98, .03, .08, 1.62, .54, .78, H[3], 4); P = [[(1.62, .03, z), (1.62, .54, z), (2.5, .05, z), (2.5, .03, z)] for z in (.08, .78)]; b.sheet('hide', np.array([[P[0][1], P[1][1]], [P[0][2], P[1][2]]]), H[4], mid=(1.6, -3, .4)); [b.sheet('hide', np.array([[(x, .031 + t * ((.54 - .49 * (x - 1.62) / .88) - .031), z) for x in np.linspace(1.62, 2.5, 12)] for t in np.linspace(0, 1, 7)]), light(H[4]) * .9, mid=(2, .2, .43)) for z in (.08, .78)]; b.tube('canvas', [(1.62, .54, .78), (2.5, .05, .78)], .006, CREAM, n=6, smooth=1)
    # the arch and the big roller
    a = np.linspace(0, math.pi, 22); A = np.stack([np.stack([.42 + R * np.cos(a), .32 + R * np.sin(a), np.full(22, z)], 1) for R, z in ((.38, 2.3), (.38, 2.75), (.22, 2.75), (.22, 2.3), (.38, 2.3))], 0)
    for k, m in enumerate(((.42, .3, 2.52), (.42, .3, -9), (.42, 3, 2.5), (.42, .3, 9))): b.sheet('hide', A[k:k + 2] if k != 2 else A[k:k + 2][::-1], H[1], mid=m)
    [soft_(x - .08, .03, 2.3, x + .08, .33, 2.75, H[1], 7) for x in (.12, .72)]
    b.rod('hide', (2.1, .27, 2.55), (2.8, .27, 2.55), .24, H[2], n=30, bev=.03); [b.rod('hide', (x, .27, 2.55), (x + .06, .27, 2.55), .243, H[0], n=30, bev=.004) for x in (2.2, 2.42, 2.64)]
    # the ball pit
    c0, c1, R = 2.38, 1.42, .52;
    with b.at(c0, .03, c1): b.lathe('hide', [(R, 0), (R + .02, .02), (R + .02, .29), (R - .02, .33), (R - .1, .32), (R - .12, .28), (R - .12, .0)], H[3], 44, sharp=1.2); r = np.random.default_rng(6); n = 74 if not b.far else 16; [ball(b, (R - .16) * math.sqrt((k + .5) / n) * math.cos(k * 2.4), .2 + .03 * r.uniform(-1, 1), (R - .16) * math.sqrt((k + .5) / n) * math.sin(k * 2.4), .042, H[r.integers(6)]) for k in range(n)]; b.lathe('hide', [(R - .12, .17), (0, .17)], '#1e3b52', 20)
    for x, z, k in ((1.45, 1.35, 0), (.9, 2.6, 2), (1.75, 2.2, 5)): ball(b, x, .072, z, .042, H[k])
    with b.at(.3, .03, 1.35, yaw=.5): soft_(-.15, 0, -.15, .15, .3, .15, H[5], 3); b.sign('softA', .2, .2, words('A', CREAM, None, weight='Black', fit=1, tall=1.1), dots=300, mat='sticker', at=(0, .15, .1665))
def ball(b, x, y, z, r, c): m, n = (6, 10) if not b.far else (3, 6); b.skin('gloss', lambda t, a: np.stack([x + r * np.sin(t) * np.cos(a), y + r * np.cos(t), z + r * np.sin(t) * np.sin(a)], -1), (0, math.pi, m), (0, 6.283, n), c, around=True, mid=(x, y, z))

@thing('taproom', 4, 2)
def taproom(b):
    """six taps on a copper pipe in front of teal tiles, a battened counter, kegs, and a board of what's on"""
    b.box('paint', .08, 0, .05, 3.92, 2.5, .15, INK, r=.004); b.box('tile', .12, .94, .15, 3.88, 2.02, .162, '#3f8d8a', r=0, cell=.3); b.box('oak', .06, 2.44, .04, 3.94, 2.52, .24, r=.006, along='x'); [b.box('oak', x, 0, .04, x + .06, 2.44, .2, r=.005, along='y') for x in (.06, 3.88)]
    # the counter
    b.box('paint', .14, 0, .56, 3.86, .1, 1.3, BLACK); b.box('paint', .1, .1, .5, 3.9, .98, 1.36, '#2f3338', r=.004); fitout.battens(b, .1, 3.9, .1, .98, 1.36, .052, 'oak', '#d9b083', .026); tabletop(b, 'stone', .02, .42, 3.98, 1.52, .98, 1.03, r=.06); b.rod('metal', (.3, .2, 1.47), (3.7, .2, 1.47), .019, COPPER, n=14); [b.tube('metal', [(x, .2, 1.47), (x, .2, 1.42), (x, .26, 1.385)], .012, COPPER, n=8, smooth=3) for x in (.5, 1.5, 2.5, 3.5)]
    # the pipe and its taps
    P = [(.6, 1.03, .74), (.6, 1.42, .74), (.64, 1.5, .74), (.72, 1.53, .74), (3.28, 1.53, .74), (3.36, 1.5, .74), (3.4, 1.42, .74), (3.4, 1.03, .74)]; b.tube('metal', P, .042, COPPER, n=22, smooth=5); [b.rod('metal', (x, 1.03, .74), (x, 1.05, .74), .075, COPPER, n=26, bev=.004) for x in (.6, 3.4)]; [b.rod('metal', (x, 1.53, .74), (x + .03, 1.53, .74), .05, light(COPPER) * .8, n=22, bev=.003) for x in (.75, 1.985, 3.22)]
    N = ['SLOPER', 'CRIMP', 'JUG', 'ARÊTE', 'BOOCH', '0%']
    for i in range(6):
        x = .85 + i * .46; c = [GOLD, RUST, SAGE, SKY, PLUM, CREAM][i]; b.tube('chrome', [(x, 1.53, .77), (x, 1.53, .84), (x, 1.5, .872), (x, 1.42, .876)], .0125, STEEL, n=12, smooth=4); b.rod('chrome', (x, 1.525, .822), (x, 1.575, .815), .012, STEEL); b.box('gloss', x - .024, 1.57, .79, x + .024, 1.77, .826, c, r=.011, seg=2); b.sign('tap' + N[i], .15, .036, words(N[i], INK if i in (0, 5) else CREAM, None, weight='Black', fit=.95, tall=.9), dots=520, mat='sticker', at=(x, 1.67, .8275), roll=math.pi / 2)
    b.box('metal', .62, 1.03, .76, 3.38, 1.044, 1.02, STEEL, r=.003); None if b.far else [b.box('rubber', .66 + k * .0445, 1.0442, .775, .678 + k * .0445, 1.0448, 1.005, '#23262a', r=0) for k in range(61)]
    # glasses above, two poured
    for y in (1.82,): b.box('oak', .4, y, .16, 3.6, y + .035, .46, r=.004, along='x'); [b.tube('paint', [(x, y, .44), (x, y - .14, .17)], .008, BLACK, n=6, smooth=1) for x in (.6, 2, 3.4)]
    [glass(b, .5 + i * .2, 1.855, .25 + .11 * (i % 2)) for i in range(16)]; [b.box('x_amber', 0.42, 1.812, .2, 3.58, 1.817, .22, r=0)]
    glass(b, 1.58, 1.044, .9, '#d98a1c'); glass(b, 2.92, 1.03, 1.25, '#6a2f12'); glass(b, 1.05, 1.03, 1.28, '#e3b04a')
    b.sign('board', 1.5, .34, whatson, dots=400, at=(2, 2.23, .1515)); terminal(b, .3, 1.03, 1.2)
    for x, c in ((.4, RUST), (.86, TEAL), (3.55, GOLD)):
        with b.at(x, 0, .33): b.lathe('metal', [(0, .02), (.15, .02), (.165, .05), (.165, .12), (.172, .13), (.165, .14), (.165, .42), (.172, .43), (.165, .44), (.165, .53), (.15, .56), (.15, .6), (.142, .6), (.142, .565), (0, .575)], '#b4b9be', 30); b.lathe('paint', [(.1662, .22), (.1662, .34)], c, 30); b.rod('metal', (0, .575, 0), (0, .62, 0), .03, STEEL, n=16)
    if not b.far: [b.tube('rubber', [(x, .62, .33), (x + .1, .8, .4), (x + .2, .9, .52)], .007, INK, n=6, smooth=5) for x in (.4, .86, 3.55)]; [towelcloth(b, 2.3, 1.032, 1.38)]; pot(b, 3.72, 1.03, .7, .3, near=1800, far=180)
def towelcloth(b, x, y, z): b.skin('towel', lambda t, a: np.stack([x + .11 * a, np.where(t < .6, y + .004, y + .004 - (t - .6) * .5), z + np.minimum(t, .62) * .22 + .004 * np.sin(a * 6) * np.clip(t - .6, 0, 1) * 5], -1), (0, 1, 18), (-1, 1, 12), RUST, mid=(x, y - 1, z - .4))
def glass(b, x, y, z, beer=None):
    with b.at(x, y, z):
        if beer: b.lathe('x_beer', [(0, .006), (.026, .006), (.032, .122), (0, .122)], beer, 16); b.lathe('gloss', [(.0322, .122), (.034, .142), (.026, .15), (0, .151)], '#fbf3df', 16)
        b.lathe('x_clear', [(0, 0), (.029, 0), (.0375, .152)], '#ffffff', 14)
def whatson(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#20262a'); d.rectangle((w * .008, h * .035, w * .992, h * .965), outline='#e8dcc4', width=int(h * .012)); d.text((w * .5, h * .14), 'POUR YOUR OWN', font=FONT('Black', h * .15), fill='#e0a13a', anchor='mm')
    for k, (n, t) in enumerate((('Sloper', 'pale, slippery'), ('Crimp', 'sharp IPA'), ('Jug', 'big easy lager'), ('Arête', 'hazy, exposed'), ('Booch', 'kombucha'), ('Nought', 'none at all'))): x, y = w * (.05 + .48 * (k // 3)), h * (.36 + .21 * (k % 3)); d.text((x, y), n, font=FONT('ExtraBold', h * .13), fill='#f3ead6', anchor='lm'); d.text((x + w * .16, y + h * .01), t, font=FONT('Medium', h * .085), fill='#b9ae98', anchor='lm')

# ---------------------------------------------------------------- rewards
def sculpted(b, name, make):
    """something melted together from soft shapes (kit.py), for near and for far"""
    ob, colour, near, far = make(); q = kit.lighter(ob, far if b.far else near); c = np.clip(colour(q), 0, 1) ** 2.2; me = q.data; me.shade_smooth(); me.calc_loop_triangles(); p = kit.verts(q); n = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('normal', n); n = n.reshape(-1, 3)[:, [0, 2, 1]]; i = np.array([t.vertices[:] for t in me.loop_triangles]); return p, n, i, c
def melt(b, mat, make, scale=.4, x=0, y=0, z=0, yaw=0, k=1.):
    """its cloth or stone is laid on from whichever of three sides each part faces"""
    p, n, i, c = sculpted(b, '', make); t = i.reshape(-1, 3); q = np.abs(n[t].mean(1)); s = np.argmax(q * (1, 1, 1.05), 1)
    with b.at(x, y, z, yaw=yaw, k=k):
        for a, (u, v) in enumerate(((2, 1), (0, 2), (0, 1))):
            m, f = np.unique(t[s == a], return_inverse=True)
            if len(m): b.add(mat, p[m], n[m], f.reshape(-1), np.stack([p[m][:, u] + .13 * a, p[m][:, v]], 1) / scale, c[m])
def catshape():
    B, limb = kit.Blob, kit.limb; FUR, F2, CR, NOSE, INK_, PINK = [kit.hexc(q) for q in (0xd98d48, 0x8e4a20, 0xf8efdf, 0xdc8078, 0x17171a, 0xe3a08f)]; F = []
    for i in range(14): a = .3 + i * .27; k = math.sin((i + 2) / 16.5 * math.pi); F.append(B((math.cos(a) * .15, .062 + .034 * k, math.sin(a) * .15), (.058 + .048 * k, .055 + .044 * k, .058 + .048 * k), FUR))
    T = [B((math.cos(5.0 + i * .12) * (.232 - i * .003), .04 + .002 * i, math.sin(5.0 + i * .12) * (.232 - i * .003)), (.03 - .0005 * i,) * 3, FUR if (i // 2) % 2 else F2) for i in range(18)]
    H = [B((.09, .15, .135), (.08, .066, .072), FUR), B((.055, .138, .175), (.036, .03, .034), FUR), B((.125, .138, .175), (.036, .03, .034), FUR), B((.076, .122, .2), (.026, .021, .025), CR), B((.104, .122, .2), (.026, .021, .025), CR), B((.09, .106, .195), (.028, .016, .024), CR), B((.09, .138, .205), (.014, .014, .02), FUR)] + [limb((.09 + s * .046, .195, .125), (.09 + s * .066, .26, .115), .028, .004, FUR) for s in (-1, 1)] + [limb((.03, .055, .17), (.075, .05, .235), .03, .026, FUR), B((.085, .048, .243), (.03, .022, .028), CR)]
    al = F + T + H; cut = [B((.09 + s * .055, .232, .137), (.013, .03, .014), PINK, rot=(0, 0, -s * .25)) for s in (-1, 1)]; ob = kit.sculpt(al, .0032, .007, cut, ripple=lambda p: .0011 * np.sin(p[:, 0] * 260 + 5 * np.sin(p[:, 2] * 40)) * np.sin(p[:, 2] * 230 + p[:, 1] * 180))
    m = [(B((math.cos(a) * .17, .16, math.sin(a) * .17), (.13, .1, .0085 + .003 * (j % 2)), F2, rot=(0, -a, 0)), .009) for j, a in enumerate(np.arange(1.0, 4.3, .24))] + [(limb((.09 + s * .058, .15, .192), (.09 + s * .026, .143, .207), .0032, .0026, INK_), .003) for s in (-1, 1)] + [(B((.09, .1355, .224), (.0085, .006, .008), NOSE), .003), (limb((.09, .13, .226), (.09, .121, .224), .0014, .0014, INK_), .002)] + [(limb((.09, .121, .224), (.09 + s * .016, .116, .218), .0014, .0012, INK_), .002) for s in (-1, 1)]
    m += [(limb((.09 + x, .225, .15), (.09 + x * .6, .178, .198), .0055, .0035, F2), .006) for x in (-.034, 0, .034)] + [(limb((.09 + s * .062, .165, .175), (.09 + s * .085, .172, .14), .005, .004, F2), .005) for s in (-1, 1)] + [(B((.09 + s * .055, .232, .135), (.014, .03, .014), PINK, rot=(0, 0, -s * .25)), .005) for s in (-1, 1)]
    return ob, lambda q: kit.paint(q, al, m, jitter=.06), 26000, 2600
@thing('gym_cat', 1, 1)
def gym_cat(b):
    """a woven basket with a cushion in it, a food bowl, a toy mouse and her name on a tag. She's a part by herself, because she breathes"""
    with b.at(.5, 0, .5):
        n, R = (76, .36) if not b.far else (20, .36)
        for j in range(9): a = np.arange(n) / n * 6.283; q = R + .028 * j / 8 + .006 * np.cos(a * n / 2 * 1. + j * math.pi) * (not b.far); b.tube('canvas', np.stack([q * np.cos(a), np.full(n, .012 + .0195 * j) - .05 * np.clip((np.cos(a - 1.57) - .7) / .3, 0, 1) * (j / 8) ** 2, q * np.sin(a)], 1), .0118, [ '#c99a62', '#b98752'][j % 2], n=7 if not b.far else 4, smooth=1, closed=True)
        a = np.arange(60) / 60 * 6.283; Y = .012 + .0195 * 8.6 - .05 * np.clip((np.cos(a - 1.57) - .7) / .3, 0, 1); b.tube('canvas', np.stack([(R + .032 + .006 * np.cos(a * 30)) * np.cos(a), Y + .006 * np.sin(a * 30), (R + .032 + .006 * np.cos(a * 30)) * np.sin(a)], 1), .012, '#a5713e', n=7, smooth=1, closed=True); b.lathe('canvas', [(R, .008), (0, .008)], '#8d6236', 30)
        b.skin('fleece', lambda t, q: np.stack([(R - .012) * np.sin(t) ** .7 * np.cos(q), .05 + .085 * np.abs(np.cos(t)) ** .6 * np.sign(np.cos(t)) - .03 * np.exp(-(np.sin(t) / .5) ** 2) + .004 * np.sin(q * 9) * np.sin(t), (R - .012) * np.sin(t) ** .7 * np.sin(q)], -1), (0, 3.1, 14), (0, 6.283, 40), '#8f3d35', around=True, mid=(0, .05, 0))
    with b.at(.86, 0, .87): b.lathe('gloss', [(0, 0), (.068, 0), (.08, .008), (.074, .045), (.066, .045), (.052, .016), (0, .014)], TEAL, 26); b.lathe('cork', [(.06, .024), (.045, .033), (0, .036)], '#7a4a2a', 18); b.sign('bowl', .1, .03, words('CHALKY', CREAM, None, weight='Black', fit=.95, tall=.9), dots=700, mat='sticker', at=(0, .022, .0795), pitch=-.1)
    with b.at(.13, .02, .9, yaw=.7): b.skin('fleece', lambda t, q: np.stack([.022 * np.sin(t) * np.cos(q), .02 * np.sin(t) * np.sin(q), .045 * np.cos(t) * (1 + .1 * np.cos(t))], -1), (0, 3.1416, 8), (0, 6.283, 12), '#8b8f96', around=True, mid=(0, 0, 0)); b.tube('canvas', [(0, 0, -.04), (.02, -.012, -.08), (-.01, -.014, -.12)], .003, '#d9766a', n=5); [b.rod('fleece', (s * .012, .02, .018), (s * .013, .024, .016), .009, '#d9a59c', n=10) for s in (-1, 1)]
@thing('gym_cat~cat', 0, 0)
def cat_(b): melt(b, 'fleece', catshape, .22, k=1.12)
# ---------------------------------------------------------------- guests with fewer legs than you, and more
def beast(blobs, voxel, blend, near, far, marks=(), cut=(), ripple=None, tone=None):
    """a sculpted piece of an animal. tone: a last touch to its colours, given where each point is"""
    def go(): ob = kit.sculpt(blobs, voxel, blend, cut, ripple=ripple); return ob, lambda q: kit.paint(q, blobs, marks, jitter=.05) * (1 if tone is None else tone(kit.verts(q))), near, far
    return go
WOOL, WOOL_, FACE, SOFT, HOOF, INK2 = [kit.hexc(q) for q in (0xf6efe2, 0xe6dbc8, 0x4a413c, 0x6a5a51, 0x2b2523, 0x100e10)]
def tufts(p, k, deep): from mathutils import noise; d = np.array([noise.voronoi(Vector(q * k))[0][0] for q in p]); return -deep * np.sqrt(np.clip(1 - (d / .78) ** 2, 0, 1))
def woolly(k): from mathutils import noise; return lambda p: 1.03 - .22 * np.clip((np.array([noise.voronoi(Vector(q * k))[0][0] for q in p]) - .34) / .4, 0, 1)[:, None] * np.array((.85, 1, 1.12))
@thing('lamb~body', 0, 0)
def lamb_body(b):
    """a few weeks old: far too much wool, a blue mark on its back, and a tiny lanyard"""
    B = kit.Blob; q = [B((0, .4, .0), (.122, .122, .19), WOOL), B((0, .415, .115), (.113, .124, .095), WOOL), B((0, .4, -.115), (.124, .126, .1), WOOL), kit.limb((0, .455, .135), (0, .535, .175), .088, .07, WOOL)] + [B((s * .07, .3, z), (.05, .06, .056), WOOL) for s in (-1, 1) for z in (.12, -.13)]
    melt(b, 'fleece', beast(q, .0042, .03, 26000, 2600, [(kit.limb((.0, .56, s * .035 - .04), (.13, .47, s * .035 - .03), .021, .019, kit.hexc(0x4f86b8)), .008) for s in (-1, 1)], ripple=lambda p: tufts(p, 29, .017), tone=woolly(29.)), .3)
    b.tube('sling', [(-.088, .5, .17), (-.07, .44, .235), (0, .36, .262), (.07, .44, .235), (.088, .5, .17)], .004, TEAL, n=6, smooth=6); b.box('plastic', -.028, .275, .258, .028, .352, .264, CREAM, r=.002); b.box('plastic', -.02, .315, .2638, .008, .345, .2652, TEAL, r=.0005)
@thing('lamb~head', 0, 0)
def lamb_head(b):
    B, limb = kit.Blob, kit.limb; h = [B((0, .048, .02), (.068, .068, .07), FACE), B((0, .014, .082), (.044, .04, .055), FACE), B((0, .004, .112), (.036, .03, .034), SOFT)] + [B((s * .034, .012, .06), (.032, .034, .04), FACE) for s in (-1, 1)] + [B((s * .0445, .048, .064), (.0205, .021, .0185), FACE) for s in (-1, 1)]
    pom = [B(p, r, WOOL) for p, r in (((0, .118, .0), (.05, .036, .046)), ((0, .108, .042), (.034, .026, .024)), ((-.036, .1, .018), (.03, .03, .034)), ((.036, .1, .018), (.03, .03, .034)), ((0, .085, -.044), (.06, .05, .034)))]
    cut = [B((s * .0445, .0475, .0815), (.0162, .0155, .0125), INK2) for s in (-1, 1)] + [limb((s * .01, .013, .146), (s * .0165, .0185, .14), .0036, .0028, INK2) for s in (-1, 1)] + [limb((0, .004, .147), (0, -.0045, .1435), .0017, .0017, INK2)] + [limb((s * a0, y0, z0), (s * a1, y1, z1), .0018, .0018, INK2) for s in (-1, 1) for a0, y0, z0, a1, y1, z1 in ((0, -.0045, .1435, .013, -.0085, .1385), (.013, -.0085, .1385, .0235, -.0035, .127))]
    m = [(B((0, .0165, .146), (.017, .0095, .014), HOOF), .004)] + [(limb((s * .002, -.0045, .1445), (s * .022, -.0045, .1295), .0022, .002, INK2), .002) for s in (-1, 1)] + [(limb((s * .03, .078, .078), (s * .056, .078, .062), .005, .004, SOFT), .006) for s in (-1, 1)]
    melt(b, 'fleece', beast(h + pom, .003, .0085, 15000, 1800, m, cut, lambda p: tufts(p, 38, .014) * np.clip((p[:, 1] - .083 - .45 * np.maximum(p[:, 2] - .04, 0)) / .014, 0, 1)), .3)
    for s in (-1, 1):
        orb(b, 'gloss', s * .0445, .0475, .0725, (.0165, .0162, .0135), '#1b1512'); orb(b, 'gloss', s * .0478, .0525, .0858, (.003, .003, .0015), '#ffffff', 6)
def orb(b, mat, x, y, z, r, c, n=14): b.skin(mat, lambda t, q: np.stack([x + r[0] * np.sin(t) * np.cos(q), y + r[1] * np.cos(t), z + r[2] * np.sin(t) * np.sin(q)], -1), (0, math.pi, n), (0, 6.283, n * 2), c, around=True, mid=(x, y, z))
for s_ in (0, 1):
    @thing(f'lamb~ear{s_}', 0, 0)
    def ear(b, s=1 - 2 * s_):
        B = kit.Blob; e = [B((s * .05, -.004, 0), (.056, .008, .028), FACE, rot=(0, s * .1, -s * .1)), B((s * .09, -.016, .002), (.032, .007, .02), FACE, rot=(0, s * .1, -s * .34))]
        melt(b, 'fleece', beast(e, .0026, .012, 2200, 260, [(B((s * .062, .004, .003), (.042, .009, .0165), kit.hexc(0xc08a80), rot=(0, s * .1, -s * .16)), .008)], [B((s * .062, .008, .003), (.045, .0095, .0185), kit.hexc(0xd99a90), rot=(0, s * .1, -s * .16))]), .3)
@thing('lamb~thigh', 0, 0)
def lamb_thigh(b): B, limb = kit.Blob, kit.limb; melt(b, 'fleece', beast([B((0, -.012, 0), (.056, .05, .05), WOOL), limb((0, -.03, 0), (0, -.115, .002), .045, .03, WOOL), limb((0, -.1, .002), (0, -.15, .0), .023, .0205, FACE)], .0036, .008, 4600, 500, ripple=lambda p: tufts(p, 34, .014) * np.clip((p[:, 1] + .128) / .012, 0, 1)), .3)
@thing('lamb~shin', 0, 0)
def lamb_shin(b): B, limb = kit.Blob, kit.limb; melt(b, 'fleece', beast([B((0, 0, .001), (.0235, .024, .0245), FACE), limb((0, -.01, 0), (0, -.108, 0), .0185, .0155, FACE), limb((0, -.105, .001), (0, -.128, .006), .0185, .0205, FACE), limb((0, -.132, .009), (0, -.152, .013), .0215, .0245, HOOF)], .0028, .006, 2200, 260, cut=[limb((0, -.165, .044), (0, -.125, .036), .0034, .0024, HOOF), kit.Slab((0, -.175, 0), (.1, .0135, .1), HOOF, .001)]), .3)
@thing('lamb~tail', 0, 0)
def lamb_tail(b): melt(b, 'fleece', beast([kit.limb((0, 0, 0), (0, -.075, -.016), .034, .026, WOOL), kit.Blob((0, -.09, -.018), (.024, .024, .023), WOOL)], .004, .008, 2600, 300, ripple=lambda p: tufts(p, 38, .012)), .3)
COAT, BELLY, BEAK, BLUSH = [kit.hexc(q) for q in (0x33363d, 0xf6f3ea, 0xe8842c, 0xf2b844)]
@thing('penguin~body', 0, 0)
def penguin_body(b):
    """Ice Tee: round, knee high and very pleased to be here, with a lanyard that's too long"""
    B, limb = kit.Blob, kit.limb; q = [B((0, .25, 0), (.165, .21, .152), COAT), B((0, .17, -.004), (.172, .145, .16), COAT), limb((0, .36, 0), (0, .47, .004), .118, .1, COAT), B((0, .53, .01), (.122, .112, .118), COAT), limb((0, .09, -.12), (0, .04, -.205), .055, .022, COAT)] + [limb((s * .012, .63, -.01), (s * .02, .672, -.045), .012, .003, COAT) for s in (-1, 0, 1)]
    m = [(B((0, .22, .13), (.14, .215, .13), BELLY), .012), (B((0, .375, .12), (.085, .06, .06), kit.hexc(0xf6dc9a)), .05), (B((0, .43, .11), (.075, .034, .06), COAT), .014)] + [(B((s * .052, .533, .105), (.052, .062, .06), BELLY), .006) for s in (-1, 1)] + [(B((s * .098, .47, .055), (.03, .036, .05), BLUSH), .012) for s in (-1, 1)]
    feather = lambda p: .0011 * np.sin(p[:, 1] * 260 + 3 * np.sin(np.arctan2(p[:, 0], p[:, 2]) * 9)) * np.sin(np.arctan2(p[:, 0], p[:, 2]) * 34)
    melt(b, 'fleece', beast(q, .0042, .022, 22000, 2200, m, ripple=feather), .3)
    b.skin('plastic', lambda t, a: np.stack([(1 - t) ** .75 * .034 * np.cos(a), .507 - .016 * t ** 2 + (1 - t) ** .75 * .02 * np.sin(a), .112 + .088 * t], -1), (0, 1, 10), (0, 6.283, 18), '#f0922f', around=True, mid=(0, .507, .12)); b.skin('plastic', lambda t, a: np.stack([(1 - t) ** .7 * .024 * np.cos(a), .491 - .008 * t ** 2 + (1 - t) ** .8 * .011 * np.sin(a), .112 + .064 * t], -1), (0, 1, 8), (0, 6.283, 14), '#d9701f', around=True, mid=(0, .491, .12))
    for s in (-1, 1): orb(b, 'gloss', s * .05, .545, .1165, (.0165, .0185, .011), '#120d0b'); orb(b, 'gloss', s * .0545, .5525, .1262, (.0045, .0045, .0024), '#ffffff', 6)
    for s in (-1, 1): b.tube('sling', [(s * .02, .435, -.115), (s * .095, .43, -.05), (s * .122, .39, .035), (s * .108, .33, .12), (s * .06, .24, .163), (0, .165, .172)], .0042, TEAL, n=6, smooth=6)
    b.box('plastic', -.034, .072, .158, .034, .165, .165, CREAM, r=.002); b.box('plastic', -.025, .12, .1648, .005, .156, .1665, TEAL, r=.0005); [b.box('plastic', -.025, y, .1648, .025, y + .006, .1662, '#5a616b', r=0) for y in (.104, .09)]
for s_ in (0, 1):
    @thing(f'penguin~wing{s_}', 0, 0)
    def wing(b, s=1 - 2 * s_): B, limb = kit.Blob, kit.limb; melt(b, 'fleece', beast([B((s * .008, -.12, 0), (.017, .15, .056), COAT), B((s * .012, -.225, -.012), (.011, .06, .034), COAT)], .0034, .012, 3000, 340, [(B((-s * .02, -.13, 0), (.02, .12, .042), BELLY), .006)]), .3)
@thing('penguin~foot', 0, 0)
def penguin_foot(b): B, limb = kit.Blob, kit.limb; melt(b, 'hide', beast([B((0, .016, .01), (.034, .016, .034), BEAK)] + [limb((0, .014, .01), (x, .012, .082 - abs(x) * .3), .017, .012, BEAK) for x in (-.032, 0, .032)], .003, .008, 1800, 220, [(B((x, .012, .09 - abs(x) * .3), (.009, .009, .011), INK2), .003) for x in (-.034, 0, .034)]), .3)
@thing('leak~bucket', 0, 0)
def bucket(b):
    """a builder's bucket with a wire handle, and a few centimetres of roof in it"""
    b.lathe('rubber', [(0, .004), (.112, .004), (.118, .012), (.15, .27), (.158, .274), (.158, .288), (.146, .288), (.142, .272), (.116, .02), (0, .02)], '#22262b', 40); b.lathe('x_water', [(0, .1), (.123, .1)], '#ffffff', 30); [b.lathe('rubber', [(.1505 - (.27 - y) * .125, y), (.1545 - (.27 - y) * .125, y + .004), (.1515 - (.27 - y) * .125, y + .009)], '#2b3036', 36) for y in (.2, .235)] if not b.far else None
    a = np.linspace(0, math.pi, 18); b.tube('metal', np.stack([.158 * np.cos(a), .262 + .15 * np.sin(a) * .25, .15 * np.sin(a)], 1), .003, STEEL, n=6, smooth=1); [b.rod('metal', (s * .15, .262, 0), (s * .164, .262, 0), .011, STEEL, n=12) for s in (-1, 1)]
@thing('leak~puddle', 0, 0)
def puddle(b):
    """as wide as a metre, whatever shape it feels like"""
    a = np.arange(56) / 56 * 6.283; r = .5 * (1 + .13 * np.sin(a * 2 + 1) + .09 * np.sin(a * 3 + 2.2) + .05 * np.sin(a * 7)) * .82; b.skin('x_water', lambda t, q: np.stack([np.interp(q, a, r, period=6.283) * t * np.cos(q), .009 * (1 - t ** 6), np.interp(q, a, r, period=6.283) * t * np.sin(q)], -1), (0.001, 1, 9), (0, 6.283, 56), '#5d7078', around=True, mid=(0, -1, 0))
# ---------------------------------------------------------------- a visitor with wings, something hidden, and things to put on
GREY, SLATE, GREEN_, PLUM, PINK_, AMBER = [kit.hexc(q) for q in (0x98a1ae, 0x464e5b, 0x4a7568, 0x6d6680, 0xd9766a, 0xf0842c)]
def feathers(p): return .0011 * np.sin(p[:, 2] * 230 + 2.2 * np.sin(p[:, 0] * 150)) * np.sin(p[:, 0] * 120 + p[:, 1] * 60) * np.clip((.17 - p[:, 1]) / .04, 0, 1)
@thing('pigeon~body', 0, 0)
def pigeon_body(b):
    """an ordinary city pigeon with an oil-slick neck and somewhere to be"""
    B, limb = kit.Blob, kit.limb; q = [B((0, .118, .0), (.06, .058, .105), GREY, rot=(-.16, 0, 0)), B((0, .134, .062), (.054, .06, .056), PLUM), limb((0, .165, .072), (0, .205, .085), .043, .029, GREEN_), limb((0, .115, -.07), (0, .092, -.165), .04, .016, GREY), B((0, .09, -.185), (.036, .0075, .05), SLATE)] + [B((s * .03, .078, 0), (.022, .03, .026), GREY) for s in (-1, 1)]
    melt(b, 'fleece', beast(q, .0024, .012, 15000, 1400, [(B((0, .092, -.218), (.05, .02, .02), INK2), .012), (B((0, .158, .07), (.06, .012, .06), PLUM), .012)], ripple=feathers), .3)
    for s in (-1, 1):
        b.tube('hide', [(s * .03, .07, .006), (s * .032, .035, .012), (s * .032, .008, .02)], .0048, '#d9766a', n=8, smooth=3)
        for a in (-.55, 0, .55): b.tube('hide', [(s * .032, .008, .02), (s * .032 + math.sin(a) * .02, .007, .02 + math.cos(a) * .022), (s * .032 + math.sin(a) * .036, .003, .02 + math.cos(a) * .04)], .0034, '#d9766a', n=6, smooth=2)
        b.tube('hide', [(s * .032, .008, .02), (s * .032, .004, -.002)], .003, '#d9766a', n=6)
@thing('pigeon~head', 0, 0)
def pigeon_head(b):
    B, limb = kit.Blob, kit.limb; h = [B((0, .02, .012), (.032, .031, .036), GREY), limb((0, -.012, 0), (0, .012, .008), .028, .029, GREY), limb((0, .013, .044), (0, .006, .08), .009, .003, SLATE), B((0, .021, .049), (.0095, .0062, .0088), WOOL)]
    melt(b, 'fleece', beast(h, .0015, .004, 6000, 700, [(B((0, -.018, 0), (.04, .018, .04), GREEN_), .014), (limb((0, .009, .05), (0, .004, .084), .0125, .008, SLATE), .003)]), .3)
    for s in (-1, 1): orb(b, 'gloss', s * .0275, .027, .024, (.0088, .0088, .0088), '#e8742a'); orb(b, 'gloss', s * .0318, .0272, .0255, (.0058, .0055, .0055), '#0d0b0c', 10); orb(b, 'gloss', s * .0366, .0295, .0275, (.0014,) * 3, '#ffffff', 5)
for s_ in (0, 1):
    @thing(f'pigeon~wing{s_}', 0, 0)
    def pigeon_wing(b, s=1 - 2 * s_):
        """folded like a teardrop, with the two dark bars every city pigeon has"""
        B, limb = kit.Blob, kit.limb; w = [B((s * .008, -.012, -.02), (.013, .045, .07), GREY), limb((s * .008, -.02, -.05), (0, -.045, -.155), .024, .006, GREY)]
        melt(b, 'fleece', beast(w, .002, .012, 6000, 600, [(limb((s * .02, .03, z), (s * .02, -.06, z - .022), .0065, .0065, SLATE), .005) for z in (-.045, -.082)] + [(B((0, -.05, -.16), (.05, .03, .035), SLATE), .015)], ripple=lambda p: .0009 * np.sin(p[:, 1] * 330 + p[:, 2] * 60) * np.clip((-p[:, 2] - .01) / .05, 0, 1)), .3)
@thing('gold~hold', 0, 0)
def gold_hold(b):
    """a five-pointed jug, cast in something that looks very like gold. Its back is at z 0, against the wall"""
    n, m = (120, 26) if not b.far else (40, 9)
    def star(t, a): r = .088 + .034 * np.cos(5 * (a - math.pi / 2)) + .008 * np.cos(10 * (a - math.pi / 2)); k = np.sin(np.clip(t, 0, 1) * math.pi / 2) ** .8; dish = .02 * np.exp(-((1 - t) * .1 / .034) ** 2); return np.stack([np.cos(a) * r * (1 - t) ** .55, np.sin(a) * r * (1 - t) ** .55, .004 + .062 * k - dish + .003 * np.sin(5 * (a - math.pi / 2) + 1.57) * t], -1)
    b.skin('chrome', star, (0, .9999, m), (0, 6.283, n), '#ffc23a', around=True, mid=(0, 0, -.1)); b.rod('metal', (0, 0, .04), (0, 0, .0505), .011, '#b98a2a', n=6)
KNIT = [('#d8453a', '#e9e2d2'), ('#2f8f96', '#f0b13a'), ('#f0b13a', '#3f6fb5'), ('#3f6fb5', '#d8453a'), ('#6a9a48', '#e9e2d2'), ('#e9e2d2', '#2f8f96')]
for k_, (wool_, bob_) in enumerate(KNIT):
    @thing(f'wear~hat{k_}', 0, 0)
    def hat(b, w=wool_, c=bob_):
        """a hand-knitted hat with a turned-up edge and a bobble. The middle of a head is at 0, and a head is .156 by .166 by .173"""
        n = 220 if not b.far else 36
        def crown(t, a): r = 1 + (.016 * np.abs(np.cos(a * 22)) + .006 * np.sin(t * 60)) * np.clip(np.sin(t) * 1.6, 0, 1) * (not b.far); k = np.where(t < .5, 1 + .05 * (1 - t / .5), 1); return np.stack([.166 * r * np.sin(t) * np.cos(a), .177 * r * np.cos(t) * k, .184 * r * np.sin(t) * np.sin(a)], -1)
        b.skin('fleece', crown, (.02, 1.75, 30 if not b.far else 8), (0, 6.283, n), w, around=True, mid=(0, 0, 0))
        def cuff(t, a): r = 1.045 + .05 * np.cos(t) + .018 * np.abs(np.cos(a * 22)) * np.clip(np.cos(t) + .5, 0, 1) * (not b.far); y = -.004 + .034 * np.sin(t); return np.stack([.163 * r * np.cos(a), y, .18 * r * np.sin(a)], -1)
        b.skin('fleece', cuff, (-3.14159, 3.14159, 18 if not b.far else 7), (0, 6.283, n), c, around=True, mid=(0, 0, 0))
        rng = np.random.default_rng(3); v = rng.normal(size=(70, 3)); v /= np.linalg.norm(v, axis=1)[:, None]
        def pom(t, a): d = np.stack([np.sin(t) * np.cos(a), np.cos(t), np.sin(t) * np.sin(a)], -1); near = (d[..., None, :] * v).sum(-1).max(-1); r = .05 + .011 * np.clip((near - .9) / .1, 0, 1); return d * r[..., None] + np.array([0, .222, 0])
        b.skin('fleece', pom, (0.001, 3.1406, 26 if not b.far else 7), (0, 6.283, 52 if not b.far else 12), c, around=True, mid=(0, .222, 0))
@thing('wear~cap', 0, 0)
def cap(b):
    """a work cap with a proper curved peak: six stitched panels, a button on top, and a patch. The front is at +z"""
    O, D, n = '#f08a3c', '#c96a24', 120 if not b.far else 28; m = math.pi / 2
    def crown(t, a): r = 1 - .012 * np.exp(-((np.cos(a * 3)) / .06) ** 2) * (not b.far); q = np.where(t < 1.35, np.sin(np.minimum(t, 1.35)), .976 + (t - 1.35) * .06); y = np.where(t < 1.35, .19 * np.cos(np.minimum(t, 1.35)) + .012, .0537 - (t - 1.35) * .2); return np.stack([.17 * r * q * np.cos(a), y, .187 * r * q * np.sin(a)], -1)
    b.skin('canvas', crown, (.001, 1.62, 26 if not b.far else 8), (0, 6.2832, n), O, around=True, mid=(0, 0, 0)); b.rod('canvas', (0, .199, 0), (0, .209, 0), .011, D, n=18, bev=.004)
    # the peak: out in a curve, dipping at both sides
    def peak(t, a): x = np.sin(a) * 1.0; out = .03 + .098 * t * np.cos(a * .92) ** .7; return np.stack([(.166 + .008 * t) * x, .006 - .02 * t - .075 * x ** 2 * (.35 + .65 * t), .186 * np.sqrt(np.clip(1 - (x * .985) ** 2, 0, 1)) + out - .03], -1)
    for d in (0, -.005): b.skin('canvas', lambda t, a, d=d: peak(t, a) + np.array([0, d, 0]), (0, 1, 12 if not b.far else 4), (-1.25, 1.25, 40 if not b.far else 12), O if d == 0 else D, mid=(0, .3 if d else -.3, .2))
    if b.far: return
    e = [peak(np.array([1.]), np.array([a]))[0] - np.array([0, .0025, 0]) for a in np.linspace(-1.25, 1.25, 25)]; b.tube('canvas', e, .0042, O, n=8, smooth=2)
    for k in (.35, .6, .84): b.tube('canvas', [peak(np.array([k]), np.array([a]))[0] + np.array([0, .0006, 0]) for a in np.linspace(-1.1, 1.1, 21)], .0011, D, n=5, smooth=2)
    # a teal patch with a pale lizard's tail on it
    with b.at(0, .088, .176, pitch=-.5): b.rod('canvas', (0, 0, -.012), (0, 0, .007), .036, '#1f6f69', n=30, bev=.003); b.tube('canvas', [(-.018, -.012, .0085), (-.004, -.017, .0085), (.012, -.008, .0085), (.008, .006, .0085), (-.006, .004, .0085), (-.004, .015, .0085), (.014, .018, .0085)], .0032, '#f4e6c4', n=6, smooth=4)
for k_, c_ in enumerate(('#e8f03c', '#ff5fa8', '#35e0c8', '#ff8a2a', '#7cf04a')):
    @thing(f'wear~band{k_}', 0, 0)
    def band(b, c=c_):
        """a towelling sweatband, very bright"""
        n = 90 if not b.far else 28; b.skin('fleece', lambda t, a: np.stack([.158 * (1.03 + .035 * np.cos(t)) * np.cos(a), .052 + .026 * np.sin(t) - .02 * np.sin(a), .175 * (1.03 + .035 * np.cos(t)) * np.sin(a)], -1), (-3.14159, 3.14159, 12 if not b.far else 6), (0, 6.283, n), c, around=True, mid=(0, .05, 0))
for k_, c_ in enumerate(('#2a1d15', '#6e4022', '#a8a39a')):
    @thing(f'wear~tash{k_}', 0, 0)
    def tash(b, c=kit.hexc(int(c_[1:], 16))):
        """waxed at the ends and combed every morning. 0 is the middle of the top lip, on the skin"""
        limb = kit.limb; q = [l for s in (-1, 1) for l in (limb((s * .003, .002, .004), (s * .018, .0025, .0035), .0062, .0068, c), limb((s * .018, .0025, .0035), (s * .031, -.002, -.003), .0066, .0038, c), limb((s * .031, -.002, -.003), (s * .04, .006, -.0095), .0036, .0012, c))]
        melt(b, 'fleece', beast(q, .0011, .003, 4200, 500, ripple=lambda p: .0007 * np.sin(p[:, 1] * 1900 + np.abs(p[:, 0]) * 900), tone=lambda p: .85 + .3 * (.5 + .5 * np.sin(p[:, 1] * 1900 + np.abs(p[:, 0]) * 900))[:, None]), .3)
STROKES = dict(S=[[(.62, .84), (.48, .98), (.2, .98), (.04, .84), (.06, .66), (.24, .55), (.46, .47), (.64, .34), (.64, .14), (.46, .01), (.2, .01), (.02, .16)]], E=[[(.6, 1), (.05, 1), (.05, 0), (.6, 0)], [(.05, .52), (.5, .52)]], N=[[(.05, 0), (.05, 1), (.65, 0), (.65, 1)]], D=[[(.05, 0), (.05, 1), (.3, 1), (.55, .88), (.68, .62), (.68, .38), (.55, .12), (.3, 0), (.05, 0)]], I=[[(.1, 0), (.1, 1)]], T=[[(0, 1), (.64, 1)], [(.32, 1), (.32, 0)]])
WIDE = dict(S=.68, E=.62, N=.7, D=.7, I=.2, T=.64)
@thing('neon', 3, 1)
def neon(b):
    """SEND IT in glass tubes, over a wall of dark boards on a timber frame, with its transformer and wires"""
    for x in (.18, 2.82): b.box('oak', x - .035, 0, .12, x + .035, .07, .88, DARKWOOD, r=.005); b.box('oak', x - .035, .07, .3, x + .035, 2.26, .36, DARKWOOD, r=.005, along='y'); b.bar('oak', (x, .06, .78), (x, .75, .36), .05, .05, DARKWOOD, r=.004)
    planks(b, .08, 2.92, .92, 2.2, .36, .385, 9, '#3a3d43', '#25282d'); [b.box('oak', .05, y, .35, 2.95, y + .05, .4, r=.005, along='x') for y in (.88, 2.19)]; [b.box('oak', x, .92, .35, x + .05, 2.2, .4, r=.005, along='y') for x in (.05, 2.9)]
    def word(t, x, y, h, mat, z=.44, r=.0125):
        for ch in t:
            if ch == ' ': x += h * .36; continue
            for st in STROKES[ch]:
                q = [(x + u * h * .72, y + v * h, z) for u, v in st]; hard = ch != 'S' and not (ch == 'D')
                if hard: # tight bends rather than corners
                    o = [q[0]]
                    for k in range(1, len(q) - 1): p0, p, p1 = map(np.array, q[k - 1:k + 2]); e = .05 * h; a_, c_ = p + unit(p0 - p) * e, p + unit(p1 - p) * e; o += [tuple(a_ * (1 - s) ** 2 + 2 * p * s * (1 - s) + c_ * s * s) for s in (0, .25, .5, .75, 1)]
                    q = o + [q[-1]]
                b.tube(mat, q, r, n=12, smooth=5 if not hard else 1); [b.rod('gloss', (*e_[:2], z - .045), (*e_[:2], z + .004), .015, '#0f1012', n=14) for e_ in (q[0], q[-1])]; [b.rod('chrome', (q[k][0], q[k][1], .385), (q[k][0], q[k][1], z - .012), .003, STEEL, n=6) for k in (len(q) // 2,)] if not b.far else None
            x += h * (WIDE[ch] * .72 + .17)
        return x
    word('SEND', .34, 1.34, .62, 'x_pink'); word('IT', 2.14, 1.34, .62, 'x_teal'); b.tube('x_amber', [(.36, 1.2, .44), (.9, 1.16, .44), (1.5, 1.2, .44), (2.1, 1.16, .44), (2.62, 1.2, .44)], .008, n=10, smooth=8)
    b.box('plastic', 1.3, .98, .385, 1.7, 1.08, .45, BLACK, r=.008, seg=2); None if b.far else [b.tube('rubber', [(1.3 + .4 * s, 1.03, .42), (1.5 + (s - .5) * 1.6, 1.0, .4), (1.5 + (s - .5) * 2.1, 1.3, .395)], .005, '#111', n=6, smooth=6) for s in (0, 1)]
@thing('mirrorball', 1, 1)
def mirrorball(b):
    """a tall black stand with a boom, two little spotlights and a flight case. The ball is a part by itself, because it turns"""
    b.rod('paint', (.5, 0, .26), (.5, .035, .26), .24, BLACK, n=40, bev=.01); b.rod('metal', (.5, .03, .26), (.5, 2.44, .26), .021, '#3a3e44', n=18); b.rod('metal', (.5, .9, .26), (.5, .98, .26), .032, BLACK, n=18, bev=.005); b.tube('metal', [(.5, 2.4, .26), (.5, 2.47, .3), (.5, 2.48, .4), (.5, 2.48, .66)], .018, '#3a3e44', n=14, smooth=4); b.rod('plastic', (.5, 2.38, .6), (.5, 2.47, .6), .035, BLACK, n=20, bev=.006); b.rod('chrome', (.5, 2.26, .6), (.5, 2.38, .6), .003, STEEL, n=6)
    for s in (-1, 1):
        with b.at(.5 + s * .1, 1.25, .28, yaw=s * .35, pitch=-.75): b.rod('paint', (0, 0, -.05), (0, 0, .09), .045, BLACK, n=22, bev=.008); b.rod(['x_pink', 'x_teal'][s > 0], (0, 0, .0905), (0, 0, .092), .036, n=20); [b.rod('metal', (0, 0, z), (0, 0, z + .006), .049, '#2b2e33', n=22) for z in (-.03, -.01, .01)] if not b.far else None
        b.rod('metal', (.5, 1.22, .27), (.5 + s * .1, 1.22, .27), .008, '#3a3e44')
    b.box('paint', .1, 0, .62, .42, .24, .9, '#23262b', r=.006); [b.box('metal', *q, '#b9bdc2', r=.002) for q in ((.095, .225, .615, .425, .245, .905), (.095, 0, .615, .425, .018, .905), (.095, .13, .615, .425, .14, .905))]; b.box('metal', .23, .11, .9, .29, .16, .912, STEEL, r=.003); None if b.far else b.tube('rubber', [(.5, .06, .28), (.62, .012, .42), (.44, .012, .55), (.36, .06, .62)], .005, '#111', n=6, smooth=7)
@thing('mirrorball~ball', 0, 0)
def ball_(b):
    R, rows = .285, 21 if not b.far else 9; b.lathe('gloss', [(0, -.279), (.16, -.232), (.253, -.125), (.281, 0), (.253, .125), (.16, .232), (0, .279)], '#5e646c', 26, sharp=3); P, N, I, C = [], [], [], []; q = np.random.default_rng(1)
    for i in range(rows):
        t = (i + .5) / rows * math.pi; m = max(3, int(round(math.sin(t) * rows * 2))); h = math.pi * R / rows * .46; w = math.pi * R * math.sin(t) / m * .94
        for j in range(m):
            f = j / m * 6.283 + i * .13; d = np.array([math.sin(t) * math.cos(f), math.cos(t), math.sin(t) * math.sin(f)]); e = np.array([-math.sin(f), 0, math.cos(f)]); u = np.cross(d, e); o = len(P); lean = unit((d + e * q.normal(0, .035) + u * q.normal(0, .035))[None])[0]; P += [d * R + e * a * w + u * c * h for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; N += [lean] * 4; I += [(o, o + 1, o + 2), (o, o + 2, o + 3)]; C += [np.array([1, 1, 1.]) * q.uniform(.86, 1.)] * 4
    b.add('chrome', P, N, I, np.zeros((len(P), 2)), np.array(C)); b.rod('chrome', (0, .27, 0), (0, .3, 0), .03, STEEL, n=16)
@thing('reef', 2, 1)
def reef(b):
    """a long tank on a walnut cabinet: live rock, corals, sand, a light over the top"""
    b.box('walnut', .06, .06, .14, 1.94, .74, .86, r=.004, along='x'); b.box('paint', .1, 0, .18, 1.9, .06, .8, BLACK); [(b.box('walnut', x, .1, .86, x + .905, .7, .878, '#f2e6dc', r=.004, along='y'), b.rod('metal', (x + (.86 if k == 0 else .045), .34, .895), (x + (.86 if k == 0 else .045), .5, .895), .007, BRASS)) for k, x in enumerate((.09, 1.005))]
    X0, X1, Y0, Y1, Z0, Z1 = .05, 1.95, .75, 1.52, .13, .87; b.box('gloss', X0 - .01, .735, Z0 - .01, X1 + .01, .765, Z1 + .01, '#101214', r=.004); b.box('gloss', X0 - .01, Y1 - .02, Z0 - .01, X1 + .01, Y1 + .02, Z0 + .03, '#101214', r=.004); [b.box('gloss', x, Y1 - .02, Z0, x + .03, Y1 + .02, Z1, '#101214', r=.004) for x in (X0 - .01, X1 - .02)]; b.box('gloss', X0 - .01, Y1 - .02, Z1 - .03, X1 + .01, Y1 + .02, Z1 + .01, '#101214', r=.004)
    b.sign('deep', X1 - X0 - .02, Y1 - Y0 - .02, deep, dots=300, mat='screen', at=(1, (Y0 + Y1) / 2, Z0 + .012)); b.box('x_clear', X0, Y0 + .015, Z1 - .012, X1, Y1 - .02, Z1, r=0); [b.box('x_clear', x, Y0 + .015, Z0, x + .01, Y1 - .02, Z1 - .012, r=0) for x in (X0, X1 - .01)]
    b.sheet('x_water', [np.stack([x, np.full_like(x, Y1 - .055) + .003 * np.sin(x * 30 + z * 22), z], -1) for x, z in [np.meshgrid(np.linspace(X0 + .012, X1 - .012, 20), np.linspace(Z0 + .012, Z1 - .014, 9))]][0], mid=(1, 0, .5))
    # sand, heaped at the back
    b.sheet('x_rock', [np.stack([x, .79 + .06 * (1 - (z - Z0) / (Z1 - Z0)) + .012 * np.sin(x * 9) * np.cos(z * 13), z], -1) for x, z in [np.meshgrid(np.linspace(X0 + .01, X1 - .01, 30), np.linspace(Z0 + .01, Z1 - .012, 12))]][0], '#ffeccb', mid=(1, 0, .5)); b.box('x_rock', X0 + .01, Y0 + .012, Z1 - .02, X1 - .01, .79, Z1 - .013, '#e8d3ae', r=0)
    def bommie(seed, n, w): 
        def make():
            r = np.random.default_rng(seed); al = [kit.Blob((r.normal(0, w * .4), r.uniform(.02, .2), r.normal(0, .06)), (r.uniform(.06, .12), r.uniform(.05, .1), r.uniform(.05, .09)), kit.hexc(0x8d6f7d)) for _ in range(n)]; ob = kit.sculpt(al, .008, .012, ripple=lambda p: .006 * np.sin(p[:, 0] * 90 + 3 * np.sin(p[:, 1] * 50)) * np.sin(p[:, 1] * 80 + p[:, 2] * 70)); marks = [(kit.Blob((r.normal(0, w * .45), r.uniform(.05, .28), r.normal(.04, .06)), (.05,) * 3, kit.hexc(c)), .02) for c in (0xb65a8c, 0x5f8f5a, 0x7d5aa8, 0xc77b46) for _ in range(3)]; return ob, lambda q: kit.paint(q, al, marks, jitter=.3), 5000, 700
        return make
    melt(b, 'x_rock', bommie(3, 11, .3), .5, .52, .82, .38); melt(b, 'x_rock', bommie(5, 9, .24), .5, 1.44, .82, .4)
    r = np.random.default_rng(9)
    # branching corals, brains, fans and a waving anemone
    def twig(p, d, l, rr, c, k): 
        q = p + d * l; b.tube('gloss', [p, (p + q) / 2 + r.normal(0, .006, 3), q], [rr, rr * .72], c, n=7, smooth=2)
        if k: [twig(q, unit((d + r.normal(0, .5, 3) * (1, .4, .8) + (0, .35, 0))[None])[0], l * .78, rr * .74, c, k - 1) for _ in range(2 if b.far else 3)]
        elif not b.far: ball(b, *q, rr * .9, light(c) * 1.5)
    for x, y, z, c, s in ((.36, 1.02, .42, '#e2569a', .075), (.74, 1.0, .44, '#f0a83c', .07), (1.32, 1.03, .42, '#6f6be0', .08), (1.66, .95, .5, '#ef6b4a', .06)): twig(np.array([x, y, z]), np.array([0, 1., 0]), s, .0095, c, 2 if not b.far else 1)
    for x, y, z, R, c in ((.56, .98, .52, .07, '#5fbf7a'), (1.5, 1.04, .46, .062, '#e86f9f'), (.98, .82, .55, .075, '#c9a23f')): b.skin('gloss', lambda t, a: np.stack([x + R * np.sin(t) * np.cos(a) * (w := 1 + .06 * np.sin(a * 5 + 6 * np.sin(t * 6)) * np.sin(t)), y + R * .8 * np.cos(t) * w, z + R * np.sin(t) * np.sin(a) * w], -1), (0, 1.8, 22), (0, 6.283, 40), lambda t, a: light(c) * (.7 + .5 * (np.sin(a * 5 + 6 * np.sin(t * 6)) > 0))[..., None], around=True, mid=(x, y, z))
    for k in range(26 if not b.far else 8): a = k * 2.4; q = .055 * math.sqrt(k / 26); x, z = 1.14 + q * math.cos(a), .5 + q * math.sin(a); b.tube('gloss', [(x, .82, z), (x + .012 * math.cos(a), .87, z + .012 * math.sin(a)), (x + .03 * math.cos(a + .6), .915, z + .03 * math.sin(a + .6))], [.0065, .0048], '#b6e07a', n=6, smooth=4); ball(b, x + .03 * math.cos(a + .6), .915, z + .03 * math.sin(a + .6), .0065, '#f08ad0')
    b.box('metal', .3, 1.62, .4, 1.7, 1.645, .6, '#2b2e33', r=.006); b.box('x_aqua', .34, 1.6175, .42, 1.66, 1.62, .58, r=0); [b.tube('metal', [(x, 1.54, .15), (x, 1.63, .15), (x, 1.632, .4)], .008, '#2b2e33', n=8, smooth=3) for x in (.5, 1.5)]
    if not b.far: b.sign('fishsign', .36, .07, words('PLEASE DON’T TAP. THEY’RE RESTING.', INK, CREAM, weight='Bold', fit=.94, tall=.42, round=.15), dots=560, mat='sticker', at=(1.0, .62, .8795))
def deep(d, w, h, im):
    for y in range(h): t = y / h; d.line((0, y, w, y), fill=(int(40 - 30 * t), int(150 - 90 * t), int(190 - 80 * t)))
    r = np.random.default_rng(4); q = Image.new('L', im.size, 0); e = ImageDraw.Draw(q); [e.polygon([(w * (x - .01), 0), (w * (x + .02), 0), (w * (x + .1), h), (w * (x + .02), h)], fill=int(r.uniform(18, 46))) for x in r.uniform(-.1, 1, 16)]; q = q.filter(ImageFilter.GaussianBlur(w * .012)); im.paste(Image.new('RGBA', im.size, (190, 240, 250, 255)), (0, 0), q)
def fish(k):
    c0, c1, tall = [('#f0862c', '#f7f3ea', .6), ('#f4d13a', '#2b4668', .95), ('#3a6fd0', '#f4c22e', .62), ('#e8e4f0', '#23262b', 1.05)][k]
    def f(b):
        L = .055 if k != 3 else .05
        def body(t, a): w = soft(t, [(0, .001), (.12, .3), (.35, .5), (.6, .4), (.85, .13), (1, .07)]); return np.stack([L * .34 * w * np.cos(a), L * tall * w * np.sin(a) * 1.25, L * (1 - 2 * t)], -1)
        def col(t, a):
            q = np.ones(t.shape)[..., None] * light(c0); s = {0: (np.abs(t - .27) < .045) | (np.abs(t - .55) < .05) | (np.abs(t - .86) < .03), 1: t < .12, 2: (t > .8) | (np.sin(a) > .75) & (t > .3), 3: (np.abs(t - .2) < .05) | (np.abs(t - .5) < .06) | (np.abs(t - .8) < .04)}[k]; q[s] = light(c1); return q
        b.skin('gloss', body, (0, 1, 26), (0, 6.283, 16), col, around=True, mid=(0, 0, 0)); T = lambda pts, c: [b.add('gloss', pts, [(s, 0, 0)] * len(pts), [(0, i, i + 1) for i in range(1, len(pts) - 1)], np.zeros((len(pts), 2)), c) for s in (-1, 1)]
        T([(0, 0, -L * .92), (0, L * .5, -L * 1.5), (0, L * .1, -L * 1.36), (0, -L * .1, -L * 1.36), (0, -L * .5, -L * 1.5)], c1 if k in (1, 2) else c0); T([(0, L * tall * .6, L * .25), (0, L * tall * 1.0, -L * .1), (0, L * tall * .7, -L * .6), (0, L * tall * .3, -L * .5)], c0); T([(0, -L * tall * .55, L * .05), (0, -L * tall * .95, -L * .25), (0, -L * tall * .35, -L * .5)], c0); [ball(b, s * L * .115, L * .1, L * .68, L * .07, '#0c0d0f') for s in (-1, 1)]
    return f
for k in range(4): MAKE[f'reef~fish{k}'] = (0, 0, fish(k))
@thing('old_boulder', 3, 3)
def old_boulder(b):
    """a real gritstone boulder with chalk on its holds, moss on its shoulders, a bed of gravel and a plaque"""
    def make():
        G = kit.hexc(0x9b8f7f); P = lambda at, n, t=9.: kit.Blob(tuple(np.array(at) + np.array(n, float) / np.linalg.norm(n) * t), (t,) * 3, G); al = [kit.Blob((0, .7, -.05), (1.15, 1.0, 1.0), G), kit.Blob((.45, 1.15, -.2), (.72, .85, .75), G), kit.Blob((-.6, .4, .35), (.7, .6, .7), G)]; S = np.random.default_rng(21).uniform(0, 6, 9)
        # each of these is so big a ball that it cuts what is nearly a flat face
        cut = [P((0, 1.72, 0), (-.28, 1, .1)), P((.1, .8, .82), (.12, -.2, 1)), P((-.62, 1.05, .45), (-1, .62, .5)), P((.98, .9, .2), (1, .12, .35)), P((-.98, .5, 0), (-1, .1, .1)), P((.62, 1.3, .55), (.7, .5, 1)), P((-.55, .45, .92), (-.55, .1, 1)), P((0, .8, -.92), (0, .1, -1)), P((.7, 1.5, -.5), (.8, .7, -.6)), P((-.6, 1.1, -.6), (-1, .7, -1)), kit.limb((-.52, -.1, 1.0), (.12, 1.85, .5), .02, .034, G), kit.limb((.12, .62, .98), (1.15, .78, .5), .028, .018, G), kit.Blob((.12, .3, 1.02), (.55, .2, .26), G)]
        def rip(p):
            x, y, z = p.T; w = .22 * np.sin(x * 2.3 + S[0]) + .15 * np.sin(z * 2.9 + S[1]); q = (y + w * .35) * 3.4; ledge = .018 * (np.abs((q % 1) - .5) * 2) ** 5; big = .03 * np.sin(x * 4.1 + S[3]) * np.sin(y * 3.7 + z * 3 + S[4]); mid = .012 * np.sin(x * 13 + 2 * np.sin(z * 7 + S[5])) * np.sin(y * 11 + 2 * np.sin(x * 6 + S[6])); return ledge + big + mid + .005 * np.sin(x * 37 + 3 * np.sin(z * 17)) * np.sin(y * 33 + z * 29 + S[7])
        ob = kit.sculpt(al, .024, .07, cut, ripple=rip)
        def colour(q):
            p = kit.verts(q); n = np.empty(len(q.data.vertices) * 3); q.data.vertices.foreach_get('normal', n); n = n.reshape(-1, 3)[:, [0, 2, 1]]; x, y, z = p.T; e = np.sin(x * 5 + S[0]) * np.sin(z * 6 + S[1]) + .5 * np.sin(x * 13 + y * 9) * np.sin(z * 15); c = np.tile(np.array([.64, .585, .52]), (len(p), 1)) * (1 + .05 * np.sin(y * 21 + 1.5 * np.sin(x * 2 + S[0]) + z)[:, None]) * (1 + .1 * e[:, None])
            mix_ = lambda c, t, w: c * (1 - w[:, None]) + np.array(t) * w[:, None]; c = mix_(c, (.36, .42, .2), np.clip((n[:, 1] - .72) * 3 + e * .7, 0, 1) * np.clip(y * 1.4 - .3, 0, 1) * .7); c = mix_(c, (.74, .73, .55), np.clip(e * 1.6 - .9, 0, 1) * .6)
            for h in ((.05, .98, .72), (.42, 1.25, .42), (-.42, .95, .7), (.62, .74, .72), (.12, 1.55, .3), (-.1, .56, .82), (.3, 1.72, .12)): w = np.exp(-(((p - h) * (1, 1.3, 1)) ** 2).sum(1) / .016); c = mix_(c, (.95, .95, .94), np.clip(w * 1.15, 0, .9))
            return mix_(c, (.3, .27, .24), np.clip(.35 - y * 1.6, 0, .6))
        return ob, colour, 30000, 3200
    with b.at(1.5, 0, 1.42): melt(b, 'x_rock', make, .7, y=.02)
    n = 90 if not b.far else 24; a = np.arange(n) / n * 6.283; R = 1.24 + .06 * np.sin(a * 3 + 1) + .03 * np.sin(a * 7); b.sheet('x_rock', np.stack([np.stack([1.5 + R * k * np.cos(a), np.full(n, y) + .006 * np.sin(a * 23 + k * 9), 1.5 + R * k * np.sin(a)], 1) for k, y in ((1.03, .002), (1.0, .03), (.85, .045), (.6, .05), (.3, .05))]), '#b9ab95', around=True, mid=(1.5, -4, 1.5)); r = np.random.default_rng(3)
    if not b.far:
        for k in range(230): t, q = r.uniform(0, 6.283), r.uniform(.72, 1.0) * 1.22; s = r.uniform(.012, .032); x, z = 1.5 + q * math.cos(t), 1.5 + q * math.sin(t); b.skin('x_rock', lambda u, v: np.stack([x + s * np.sin(u) * np.cos(v) * 1.2, .044 + s * .6 * np.cos(u), z + s * np.sin(u) * np.sin(v)], -1), (0, 1.6, 3), (0, 6.283, 6), light('#cbbda6') * r.uniform(.5, 1.1), around=True, mid=(x, 0, z))
    [stone(b, x, .03, z, q, k, '#a3988a') for k, (x, z, q) in enumerate(((.42, .7, .13), (.6, .5, .08), (2.62, .8, .11), (2.55, 2.3, .09), (.5, 2.42, .12), (.68, 2.56, .07)))]
    for x in (1.2, 1.8): b.box('oak', x - .025, 0, 2.72, x + .025, .5, 2.77, DARKWOOD, r=.004, along='y')
    with b.at(1.5, .52, 2.77, pitch=-.45): b.box('oak', -.42, -.13, -.02, .42, .13, .01, r=.008); b.sign('rock', .76, .22, words('THE OLD BOULDER', INK, None, weight='Black', fit=.92, tall=.5, under='Gritstone. 300 million years old. Still V3.'), dots=520, mat='sticker', at=(0, 0, .0112))
@thing('gold_biner', 2, 1)
def gold_biner(b):
    """a karabiner two metres tall, polished gold, on a stepped stone"""
    b.box('stone', .22, 0, .1, 1.78, .14, .9, '#d9d4c8', r=.01, seg=2); b.box('stone', .36, .14, .2, 1.64, .26, .8, '#efeae0', r=.01, seg=2); b.box('metal', .72, .16, .8, 1.28, .24, .808, BRASS, r=.003); b.sign('goldie', .5, .06, words('YOU HAVE ARRIVED', INK, None, weight='Black', fit=.95, tall=.72), dots=560, mat='sticker', at=(1, .2, .8092))
    f = Build(b.far); lockkrab(f, '#f2bd3e', '#f7d684'); P = np.concatenate([q[0] for l in f.parts.values() for q in l]); lo, hi = P.min(0), P.max(0); k = 1.92 / (hi - lo)[1]; m = (lo + hi) / 2
    for mat, l in f.parts.items():
        for p, n, uv, c, i in l: b.add({'anod': 'chrome', 'gloss': 'gloss'}.get(mat, mat), (p - (m[0], lo[1], 0)) * k + (1, .25, .5), n, i, uv, c)
    [b.box('metal', 1 + s * .16 - .06, .255, .42, 1 + s * .16 + .06, .285, .58, '#8a6a24', r=.006) for s in (-1, 1)]

# ---------------------------------------------------------------- the spa
@thing('sauna', 3, 2)
def sauna(b):
    """a cedar cabin with its front open: two benches, a stove heaped with stones, a bucket and ladle. The roof is left as beams, so you can see who's in"""
    H, x0, x1, z0, z1, d0, d1 = 2.2, .06, 2.94, .06, 1.88, .92, 2.08
    planks(b, x0, x1, 0, H, z0, z0 + .05, 17); [planks(b, x, x + .05, 0, H, z0 + .05, z1, 17) for x in (x0, x1 - .05)]; [planks(b, a, c, 0, H, z1 - .05, z1, 17) for a, c in ((x0 + .05, d0), (d1, x1 - .05))]; b.box('oak', d0, 2.02, z1 - .055, d1, H, z1 + .01, CEDAR2, r=.004); [b.box('oak', x, 0, z1 - .07, x + .07, 2.04, z1 + .02, DARKWOOD, r=.005, along='y') for x in (d0 - .04, d1 - .03)]
    for x in (x0 - .02, x1 - .06):
        for z in (z0 - .02, z1 - .06): b.box('oak', x, 0, z, x + .08, H + .02, z + .08, DARKWOOD, r=.006, along='y')
    for z in (z0 - .03, z1 - .07): b.box('oak', x0 - .05, H, z, x1 + .05, H + .09, z + .11, DARKWOOD, r=.006, along='x')
    [b.box('oak', x0 + .28 + i * .45, H + .02, z0, x0 + .33 + i * .45, H + .1, z1, CEDAR2, r=.004, along='z') for i in range(6)]
    # the bench people sit on, and a high one behind
    for y, a, n in ((.46, .42, 5), (.92, .11, 3)): [b.box('oak', x0 + .06, y, z0 + a + i * .1, x1 - .06, y + .035, z0 + a + .088 + i * .1, light(CEDAR) * (1.05 + .06 * (i % 2)), r=.008, seg=2, along='x') for i in range(n)]
    [b.box('oak', x, .02, .86, x + .05, .46, .91, CEDAR2, r=.004) for x in (.5, 1.475, 2.45)]; b.box('oak', x0 + .06, .4, .87, x1 - .06, .455, .9, CEDAR2, r=.004, along='x'); [b.box('oak', x0 + .1, .62 + .12 * i, .4, x1 - .1, .66 + .12 * i, .42, CEDAR2, r=.004, along='x') for i in range(2)]; [b.box('oak', x0 + .1, 1.2 + .14 * i, z0 + .05, x1 - .1, 1.26 + .14 * i, z0 + .085, CEDAR, r=.006, along='x') for i in range(3)]
    b.box('x_amber', x0 + .12, 1.165, z0 + .052, x1 - .12, 1.175, z0 + .058, r=0); b.box('x_amber', x0 + .12, .445, .902, x1 - .12, .452, .906, r=0)
    # stove and stones, a guard rail round it
    with b.at(2.55, 0, 1.45): b.box('paint', -.2, .04, -.18, .2, .56, .18, '#1c1e21', r=.012, seg=2); [b.box('x_amber', -.13, .12 + .05 * k, .181, .13, .135 + .05 * k, .183, r=0) for k in range(4)]; [b.box('paint', -.14, .1 + .05 * k, .183, .14, .12 + .05 * k, .2, '#0d0e10', r=.003) for k in range(6)]; r = np.random.default_rng(2); [stone(b, r.uniform(-.14, .14), .575 + .03 * (k // 9), r.uniform(-.12, .12), r.uniform(.035, .055), k) for k in range(26 if not b.far else 8)]; b.tube('oak', [(-.27, .5, -.2), (-.27, .5, .25), (.27, .5, .25), (.27, .5, -.2)], .001, CEDAR, flat=(.05, .025), up=(0, 1, 0), smooth=1); [b.box('oak', x - .015, 0, .235, x + .015, .5, .265, CEDAR2, r=.003) for x in (-.255, .255)]; b.tube('metal', [(0, .5, -.2), (0, 1.2, -.24), (0, 2.5, -.24)], .055, '#23262b', n=18, smooth=1)
    with b.at(.5, .0, 1.35): b.lathe('oak', [(0, .01), (.12, .01), (.145, .24), (.135, .24), (.115, .04), (0, .04)], CEDAR, 26, sharp=.5); [ring(b, 'metal', 0, y, 0, q, .005, COPPER, 26, 6) for y, q in ((.06, .1275), (.19, .1415))]; b.lathe('x_water', [(.13, .19), (0, .19)], n=20); b.tube('metal', [(-.142, .23, 0), (-.13, .36, 0), (0, .42, 0), (.13, .36, 0), (.142, .23, 0)], .005, COPPER, n=7); b.rod('oak', (.02, .18, .02), (.16, .44, .1), .009, CEDAR, n=9)
    b.rod('oak', (2.3, 1.62, z1), (2.3, 1.62, z1 + .02), .1, r1=.1, n=30, bev=.004); b.sign('hot', .16, .16, dial, dots=560, mat='sticker', at=(2.3, 1.62, z1 + .0212)); b.sign('sauna', .5, .16, words('SAUNA', CREAM, None, weight='Black', fit=.96, tall=.9), dots=420, mat='sticker', at=(1.5, 2.11, z1 + .0112)); [b.rod('oak', (.35 + .16 * k, 1.6, z1), (.35 + .16 * k, 1.63, z1 + .07), .01, DARKWOOD, n=10) for k in range(3)]; towelhang(b, .35, 1.6, z1 + .05, CREAM); towelhang(b, .67, 1.6, z1 + .05, RUST)
def stone(b, x, y, z, s, k, c='#6b6863'): q = np.random.default_rng(k); a0 = q.uniform(0, 6, 3); b.skin('x_rock', lambda u, v: np.stack([x + s * np.sin(u) * np.cos(v) * (1.2 + .15 * np.sin(v * 2 + a0[0])), y + s * .75 * np.cos(u), z + s * np.sin(u) * np.sin(v) * (1 + .15 * np.sin(v * 3 + a0[1]))], -1), (0, 3.14, 6), (0, 6.283, 9), light(c) * q.uniform(.6, 1.2), around=True, mid=(x, y, z))
def towelhang(b, x, y, z, c, w=.2, h=.62): b.skin('towel', lambda t, a: np.stack([x + w / 2 * a * (.35 + .65 * np.clip(t * 4, 0, 1)), y + .02 - h * t, z + .02 * np.cos(a * 5) * np.clip(t * 3, .3, 1) + .0], -1), (0, 1, 16), (-1, 1, 18), c, mid=(x, y, z - 2)); b.skin('towel', lambda t, a: np.stack([x + w / 2 * a * (.35 + .65 * np.clip(t * 4, 0, 1)), y + .02 - h * t, z - .008 + .02 * np.cos(a * 5) * np.clip(t * 3, .3, 1)], -1), (0, 1, 16), (-1, 1, 18), c, mid=(x, y, z + 2))
def dial(d, w, h, im): d.ellipse((0, 0, w - 1, h - 1), fill='#fbf5e6'); [d.line((w * (.5 + .4 * math.cos(a)), h * (.5 + .4 * math.sin(a)), w * (.5 + .46 * math.cos(a)), h * (.5 + .46 * math.sin(a))), fill='#23262b', width=int(w * .015)) for a in np.linspace(2.4, 7.0, 13)]; d.line((w * .5, h * .5, w * .74, h * .3), fill='#c8552b', width=int(w * .03)); d.ellipse((w * .46, h * .46, w * .54, h * .54), fill='#23262b'); d.text((w * .5, h * .72), '85°', font=FONT('Black', h * .16), fill='#23262b', anchor='mm')
@thing('cold_plunge', 2, 2)
def cold_plunge(b):
    """a barrel of very cold water with ice in it, steps up to it, a chiller, and a towel to hand"""
    n, R = 24, .8
    for i in range(n):
        a = i / n * 6.283
        with b.at(1 + R * math.cos(a), 0, 1 + R * math.sin(a), yaw=-a + math.pi / 2): b.box('oak', -math.pi * R / n + .0012, .02, -.03, math.pi * R / n - .0012, .85, .03, light([CEDAR, CEDAR2, '#c98c5a'][i * 7 % 3]), r=.007, seg=2, along='y', cell=.4)
    for y in (.14, .62): hoop(b, 1, y, 1, R + .031, .045)
    with b.at(1, 0, 1): b.lathe('oak', [(R + .055, .84), (R + .055, .875), (R - .055, .875), (R - .055, .84)], light(CEDAR) * 1.1, 60, sharp=.4); b.lathe('gloss', [(R - .035, .85), (R - .04, .08), (0, .08)], '#6fb3bd', 40)
    A, Q = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 6.283, 41), indexing='ij'); b.sheet('x_water', np.stack([1 + (R - .035) * A * np.cos(Q), .67 + .004 * np.sin(A * 14 + Q * 3), 1 + (R - .035) * A * np.sin(Q)], -1), mid=(1, 0, 1)); r = np.random.default_rng(5)
    for i in range(22 if not b.far else 8):
        a, q, s = i * 2.4, .28 + .44 * math.sqrt(r.uniform()), r.uniform(.035, .06)
        with b.at(1 + q * math.cos(a), .672, 1 + q * math.sin(a), yaw=a, pitch=r.uniform(-.4, .4), roll=r.uniform(-.4, .4)): b.box('x_ice', -s, -s * .8, -s * .85, s, s * .6, s * .85, r=.012, seg=2)
    for y0, y1, z in ((0, .2, 1.96), (0, .4, 1.74 + .0)): b.box('oak', .66, y1 - .035, z - .13 if y1 > .3 else z - .1, 1.34, y1, z + (.0 if y1 > .3 else .03), CEDAR, r=.006, along='x'); [b.box('oak', x, 0, z - .12 if y1 > .3 else z - .09, x + .035, y1 - .035, z - .01 if y1 > .3 else z + .02, CEDAR2, r=.004) for x in (.69, 1.275)]
    [b.tube('metal', [(x, 0, 1.93), (x, .95, 1.86), (x, 1.12, 1.76), (x, 1.12, 1.6), (x, .88, 1.55)], .015, COPPER, n=12, smooth=6) for x in (.62, 1.38)]
    b.box('paint', .02, .03, .02, .4, .64, .36, '#e8eaea', r=.02, seg=2); b.sign('chill', .26, .16, words('3°', '#7fe0ff', '#0c1a22', weight='Black', fit=.7, tall=.9, round=.12), dots=460, mat='screen', at=(.21, .5, .3606)); [b.box('plastic', .06, .1 + k * .035, .36, .36, .115 + k * .035, .368, '#9aa0a5', r=.002) for k in range(8)]; b.tube('rubber', [(.3, .2, .34), (.42, .2, .42), (.46, .22, .46)], .022, INK, n=9)
    b.rod('metal', (1.64, 1.14, .1), (1.96, 1.14, .1), .012, COPPER); [b.rod('metal', (x, 0, .1), (x, 1.14, .1), .012, COPPER) for x in (1.65, 1.95)]; b.skin('towel', lambda t, a: np.stack([1.8 + .12 * a, 1.155 - np.abs(t) * .5 + .0, .1 + np.sign(t) * .016 * np.clip(np.abs(t) * 9, 0, 1) + .008 * np.sin(a * 7) * np.abs(t)], -1), (-1, 1, 30), (-1, 1, 14), RUST, mid=(1.8, .8, .1)); duckling(b, 1.28, .675, .72)
def hoop(b, x, y, z, R, h): 
    with b.at(x, y, z): b.lathe('metal', [(R - .003, 0), (R + .004, 0), (R + .004, h), (R - .003, h)], COPPER, 60)
def duckling(b, x, y, z):
    with b.at(x, y, z, yaw=.6, k=.8): b.skin('gloss', lambda t, a: np.stack([.045 * np.sin(t) * np.cos(a), .02 + .034 * np.cos(t) + .016 * np.clip(-np.sin(t) * np.sin(a), 0, 1) ** 2, .06 * np.sin(t) * np.sin(a)], -1), (0, 3.14, 10), (0, 6.283, 18), '#f7c92f', around=True, mid=(0, .02, 0)); ball(b, 0, .075, .028, .031, '#f7c92f'); b.skin('gloss', lambda t, a: np.stack([.016 * t * np.cos(a), .068 + .006 * t * np.sin(a), .078 - .024 * t ** 2], -1), (0, 1, 5), (0, 6.283, 12), '#e8702a', around=True, mid=(0, .068, 0)); [ball(b, s * .014, .085, .053, .0045, '#111') for s in (-1, 1)]
@thing('spa_change', 2, 2)
def spa_change(b):
    """two cedar cubicles with a bench, hooks and mats in each. Their curtains are a part by themselves"""
    H, z1 = 2.12, 1.52; planks(b, .05, 1.95, 0, H, .05, .1, 15); [planks(b, x, x + .045, 0, H, .1, z1, 15) for x in (.05, .9775, 1.905)]; [b.box('oak', x, 0, z1 - .04, x + .07, H + .02, z1 + .03, DARKWOOD, r=.005, along='y') for x in (.038, .965, 1.892)]; [b.box('oak', 0, H, z, 2, H + .08, z + .09, DARKWOOD, r=.005, along='x') for z in (.03, z1 - .04)]; [b.box('oak', .02 + i * .158, H + .08, .02, .075 + i * .158, H + .115, z1 + .1, [CEDAR, CEDAR2][i % 2], r=.004, along='z') for i in range(13)]
    b.rod('metal', (.1, 1.99, z1 - .06), (1.9, 1.99, z1 - .06), .012, COPPER)
    for k, x in enumerate((.105, 1.03)):
        [b.box('oak', x, .43, .12 + i * .105, x + .865, .46, .215 + i * .105, CEDAR, r=.006, seg=2, along='x') for i in range(3)]; b.box('towel', x + .14, .001, .7, x + .74, .018, 1.2, [SAGE, CREAM][k], r=.006); b.box('oak', x + .08, 1.62, .1, x + .79, 1.7, .118, DARKWOOD, r=.004); [b.tube('metal', [(x + .2 + i * .24, 1.66, .118), (x + .2 + i * .24, 1.65, .17), (x + .2 + i * .24, 1.68, .18)], .006, COPPER, n=7, smooth=4) for i in range(3)]; robe(b, x + .2 + .48 * k, 1.66, .17, [CREAM, '#dcd3c2'][k]); folded(b, x + .43, .46, .28, [TEAL, RUST][k]); pair(b, x + .3, .0, .5, .2, ['#7a8aa0', '#c98a5a'][k], WHITE, plain=True)
        b.sign(f'cub{k}', .15, .15, words('12'[k], CREAM, TEAL, weight='Black', fit=.6, tall=.8, round=.5), dots=460, mat='sticker', at=(x + .43, 2.06 + .1, z1 + .0512))
    with b.at(1.78, 0, 1.76): b.lathe('canvas', [(0, .004), (.14, .004), (.17, .3), (.16, .3), (.13, .02), (0, .02)], '#b98752', 30); [b.rod('towel', (-.07 + .14 * (i % 2), .16, -.06 + .12 * (i // 2)), (-.07 + .14 * (i % 2), .42 + .02 * (i % 3), -.06 + .12 * (i // 2)), .052, [CREAM, SAGE, RUST, CREAM][i], n=16, bev=.012) for i in range(4)]
def robe(b, x, y, z, c):
    b.skin('towel', lambda t, a: np.stack([x + (.05 + .13 * np.clip(t * 3, 0, 1) + .02 * t) * np.cos(a), y - .02 - .95 * t, z + (.03 + .035 * np.clip(t * 3, 0, 1)) * np.sin(a) + .008 * np.sin(a * 6) * t], -1), (0, 1, 18), (0, 6.283, 30), c, around=True, mid=True); [b.tube('towel', [(x + s * .12, y - .16, z), (x + s * .2, y - .4, z + .01), (x + s * .2, y - .62, z + .02)], .042, c, n=11, smooth=4) for s in (-1, 1)]; b.tube('towel', [(x - .17, y - .45, z + .06), (x, y - .46, z + .085), (x + .17, y - .45, z + .06)], .012, light(c) * .8, n=7, smooth=4)
@thing('spa_change~curtain', 0, 0)
def curtain(b):
    """drawn right across, 83 cm wide, hanging from its top left. The game squeezes it up to open it"""
    f = lambda t, a, s=0.: np.stack([.83 * a, -1.72 * t, .028 * np.sin(a * 6.283 * 9) * (.75 + .25 * t) + s + .01 * t * np.sin(a * 9)], -1); n = 90; b.skin('canvas', lambda t, a: f(t, a), (0, 1, 8), (0, 1, n), '#d8c5a4', mid=(.4, -.8, -9)); b.skin('canvas', lambda t, a: f(t, a, -.004), (0, 1, 8), (0, 1, n), light('#d8c5a4') * .9, mid=(.4, -.8, 9)); b.skin('canvas', lambda t, a: f(.93 + .07 * t, a, .0012), (0, 1, 2), (0, 1, n), TEAL, mid=(.4, -1.7, -9)); [ring3(b, .02 + .0988 * k, .012, 0) for k in range(9)]
def ring3(b, x, y, z): a = np.arange(16) / 16 * 6.283; b.tube('metal', np.stack([np.full(16, x), y + .02 * np.cos(a), z + .02 * np.sin(a)], 1), .003, COPPER, n=5, smooth=1, closed=True)
@thing('spa_lounger', 3, 2)
def spa_lounger(b):
    """two slatted loungers with thick cushions, a table between with cucumber water on it"""
    for x in (.75, 2.25):
        for d in (-.3, .3): b.box('oak', x + d - .025, .25, .3, x + d + .025, .31, 1.94, CEDAR2, r=.006, along='z'); [b.box('oak', x + d - .025, 0, z, x + d + .025, .26, z + .05, CEDAR2, r=.005) for z in (.42, 1.8)]
        [b.box('oak', x - .33, .31, .84 + i * .1, x + .33, .332, .92 + i * .1, CEDAR, r=.006, along='x') for i in range(11)]; b.cushion('canvas', x - .29, .33, .8, x + .29, .4, 1.93, CREAM, puff=.014, r=.03, n=10, creases=.003)
        with b.at(x, .35, .8, pitch=-.62): b.cushion('canvas', -.29, 0, -.03, .29, .84, .05, CREAM, puff=.014, r=.03, n=10, creases=.003); b.cushion('towel', -.19, .58, .055, .19, .77, .14, TEAL if x < 1.5 else RUST, puff=.03, r=.035, n=8, creases=.003); [b.box('oak', -.33, .04 + i * .1, -.06, .33, .12 + i * .1, -.038, CEDAR, r=.005, along='x') for i in range(8)]; [b.box('oak', s * .27 - .02, 0, -.09, s * .27 + .02, .84, -.06, CEDAR2, r=.004, along='y') for s in (-1, 1)]
        [b.bar('oak', (x + s * .27, .3, .36), (x + s * .27, .74, .37), .035, .035, CEDAR2, r=.004) for s in (-1, 1)]
    b.rod('towel', (2.03, .465, 1.72 - .0), (2.47, .465, 1.72), .06, SAGE, n=22, bev=.015)
    with b.at(1.5, 0, .95): b.lathe('oak', [(0, .38), (.2, .38), (.215, .39), (.215, .415), (.205, .422), (0, .422)], CEDAR, 34); [b.rod('oak', (.17 * math.cos(a), 0, .17 * math.sin(a)), (.1 * math.cos(a), .385, .1 * math.sin(a)), .013, CEDAR2, n=10, r1=.017) for a in (.5, 2.6, 4.7)]; b.lathe('x_water', [(0, .432), (.05, .432), (.062, .57), (0, .57)], '#cfeadd', 22); b.lathe('x_clear', [(0, .424), (.055, .424), (.07, .52), (.05, .66), (.056, .69)], n=22); [b.rod('gloss', (.03 * math.cos(q), .5 + .02 * q, .03 * math.sin(q)), (.03 * math.cos(q) + .004, .5 + .02 * q, .03 * math.sin(q) + .005), .024, '#a9d36f', n=16) for q in (0, 2, 4)]; glass2(b, .12, .422, .07); glass2(b, .02, .422, .14); pot(b, -.12, .422, -.02, .2, near=1200, far=120)
def glass2(b, x, y, z):
    with b.at(x, y, z): b.lathe('x_water', [(0, .006), (.026, .006), (.03, .07), (0, .07)], '#cfeadd', 14); b.lathe('x_clear', [(0, 0), (.03, 0), (.035, .095)], n=14)

# ---------------------------------------------------------------- disasters: what people bring with them, and what gets left behind
# held things are as the hand holds them: x to the left of whoever has it, y up, z forwards
SAYS = [('HOLDS ARE\nMADE OF OIL', '#1d3f2c', '#fbf6ea'), ('JUST HALT\nOIL (AND RESIN)', '#c2401f', '#f6cf4a'), ('REAL ROCK\nNOW!', '#183a5c', '#fbf6ea'), ('SEND IT\nPLASTIC FREE', '#1f7a4d', '#fbf6ea'), ('CRIMP\nDON’T PUMP', '#7a2350', '#f6cf4a'), ('THIS ROUTE\nIS CRUDE', '#222222', '#fbf6ea')]
for k_, say_ in enumerate(SAYS):
    @thing(f'held~placard{k_}', 0, 0)
    def placard(b, k=k_, say=say_):
        """a bit of cardboard, some poster paint, and a length of timber. The card is a little bent"""
        b.bar('oak', (0, -.4, 0), (0, 1.16, 0), .032, .02, '#ecd2a6', r=.003); w, h, y, q = .66, .47, .98, np.random.default_rng(k); bend = lambda x, v: .016 + .014 * (x / .33) ** 2 * (1 if k % 2 else .5) + .006 * np.sin(v * 9 + k)
        ink = words(say[0], say[1], say[2], weight='Black', fit=.86, tall=.74); n = 2 if b.far else 12; u0, v0, u1, v1 = PRINTS.add(f'say{k}', w * 620, h * 620, ink); X, V = np.meshgrid(np.linspace(-w / 2, w / 2, n + 1), np.linspace(0, 1, n + 1)); Y = y + h * (V - .5)
        b.sheet('print', np.stack([X, Y, bend(X, Y) + .0035], -1), uv=np.stack([u0 + (u1 - u0) * (X / w + .5), v1 + (v0 - v1) * V], -1), mid=(0, y, -9)); b.sheet('canvas', np.stack([X, Y, bend(X, Y) - .0035], -1), '#c39a68', mid=(0, y, 9))
        e = np.linspace(-w / 2, w / 2, n + 1); f = np.linspace(y - h / 2, y + h / 2, n + 1); [b.sheet('canvas', np.stack([np.stack([e, np.full(n + 1, yy), bend(e, yy) + d], 1) for d in (-.0035, .0035)]), '#b48a58', mid=(0, y, .02)) for yy in (y - h / 2, y + h / 2)]; [b.sheet('canvas', np.stack([np.stack([np.full(n + 1, xx), f, bend(np.full(n + 1, xx), f) + d], 1) for d in (-.0035, .0035)]), '#b48a58', mid=(0, y, .02)) for xx in (-w / 2, w / 2)]
        if not b.far: [b.box('canvas', -.055, yy - .02, bend(0, yy) + .0036, .055, yy + .02, bend(0, yy) + .0044, '#d9cfae', r=0) for yy in (.82, 1.14)]
def held_z(b, mat, x, y, z0, z1, r, c, n=16, r1=None, bev=.0): b.rod(mat, (x, y, z0), (x, y, z1), r, c, n=n if not b.far else 7, r1=r1, bev=bev)
@thing('held~sprayer', 0, 0)
def sprayer(b):
    """a long brass lance with a green nozzle, a trigger grip, and the hose that feeds it"""
    held_z(b, 'metal', 0, 0, .06, .62, .009, '#d8b36a'); held_z(b, 'plastic', 0, 0, .6, .635, .014, '#2f8f5b', r1=.024); held_z(b, 'plastic', 0, 0, .635, .66, .027, '#2f8f5b', bev=.004); held_z(b, 'rubber', 0, 0, -.15, .09, .0205, '#24282d', bev=.006); [held_z(b, 'rubber', 0, 0, z, z + .008, .0222, '#33383e') for z in np.arange(-.12, .06, .022)] if not b.far else None
    b.box('plastic', -.011, .016, -.03, .011, .04, .075, '#2f8f5b', r=.006, seg=2); b.bar('metal', (0, .03, .07), (0, .042, -.06), .012, .006, '#c9ced2'); held_z(b, 'chrome', 0, 0, .09, .11, .015, '#ffffff'); b.tube('rubber', [(0, 0, -.15), (0, -.02, -.2), (.03, -.1, -.24), (.08, -.17, -.26), (.12, -.12, -.36)], .009, '#24282d', n=8)
@thing('held~tank', 0, 0)
def tank(b):
    """worn on the back: a green tank with a lemon on it"""
    b.lathe('paint', [(0, -.18), (.07, -.18), (.098, -.165), (.1, -.15), (.1, .15), (.092, .185), (.06, .212), (.03, .222), (0, .222)], '#3f9f68', 34); b.lathe('chrome', [(.018, .22), (.018, .25), (.034, .25), (.034, .275), (0, .275)], '#ffffff', 18); b.tube('rubber', [(0, .235, 0), (.06, .25, .01), (.12, .16, .03), (.13, -.02, .08), (.12, -.12, .16)], .009, '#24282d', n=8); [b.box('sling', s * .078 - .018, -.16, .096, s * .078 + .018, .19, .106, '#24282d', r=.002) for s in (-1, 1)]
    def lemon(d, w, h, im): d.rectangle((0, 0, w, h), fill='#f4efdf'); d.ellipse((w * .5 - h * .33, h * .1, w * .5 + h * .33, h * .62), fill='#f6cf2e'); d.ellipse((w * .5 + h * .27, h * .3, w * .5 + h * .41, h * .43), fill='#f6cf2e'); d.ellipse((w * .5 - h * .2, h * .18, w * .5 - h * .02, h * .3), fill='#fdeb8a'); words('SOLE SURVIVORS', TEAL, None, weight='Black', fit=.9, tall=.8)(d_ := __import__('PIL.ImageDraw', fromlist=['x']).Draw(q := Image.new('RGBA', (int(w), int(h * .32)))), int(w), int(h * .32), q); im.alpha_composite(q, (0, int(h * .64))) if im.mode == 'RGBA' and hasattr(im, 'alpha_composite') and im.size == (int(w), int(h)) else im.paste(q, (0, int(h * .64)), q)
    with b.at(0, -.1, 0, yaw=math.pi): b.wrap('lemon', .1008, .2, lemon, span=3.0, dots=620)
@thing('wear~hood', 0, 0)
def hood(b):
    """a sealed yellow hood with a big clear window and two filters. The middle of a head is at 0"""
    Y, n = '#f2c21c', 72 if not b.far else 20; A, B, T0, T1 = .205, .222, 1.4, 2.24
    def at(t, a):
        # over the top, down to the neck, and out over the shoulders
        t = np.asarray(t, float); y = np.where(t < 1.9, .225 * np.cos(np.minimum(t, 1.9)) + .012, -.061 - (t - 1.9) * .2); r = np.where(t < 1.45, np.sin(np.minimum(t, 1.45)), np.interp(t, (1.45, 1.9, 2.4, 2.75, 3.1), (.993, .985, .86, .92, 1.12))); w = 1 + (.012 * np.sin(a * 5 + t * 4) + .01 * np.sin(a * 11 + 2)) * np.clip((t - 1.6) * 1.2, 0, 1); return np.stack([A * r * w * np.cos(a), y, B * r * w * np.sin(a) * (1 - .12 * np.clip((t - 2.3) * 2, 0, 1)) - .004], -1)
    h, m = .98, math.pi / 2; F = dict(c=Y, around=False, mid=(0, 0, 0)); b.skin('rubber', at, (.001, T0, 18 if not b.far else 6), (0, 6.2832, n), Y, around=True, mid=(0, 0, 0)); b.skin('rubber', at, (T1, 3.1, 18 if not b.far else 5), (0, 6.2832, n), Y, around=True, mid=(0, 0, 0)); b.skin('rubber', at, (T0, T1, 12 if not b.far else 4), (m + h, m + 6.2832 - h, int(n * .7)), Y, mid=(0, 0, 0))
    q = np.linspace(0, 1, 7); edge = [at(np.array([T0]), np.array([m - h + 2 * h * x]))[0] for x in q] + [at(np.array([T0 + (T1 - T0) * x]), np.array([m + h]))[0] for x in q[1:]] + [at(np.array([T1]), np.array([m + h - 2 * h * x]))[0] for x in q[1:]] + [at(np.array([T1 + (T0 - T1) * x]), np.array([m - h]))[0] for x in q[1:-1]]; b.tube('rubber', edge, .0085, '#24282d', n=8, smooth=3, closed=True); b.skin('x_clear', lambda t, a: at(t, a) * 1.004, (T0, T1, 8), (m - h, m + h, 16), '#ffffff', mid=(0, 0, 0))
    b.box('rubber', -.034, -.196, .172, .034, -.146, .216, '#24282d', r=.014, seg=3)
    for s in (-1, 1):
        with b.at(s * .043, -.172, .2, yaw=s * .75): b.rod('plastic', (0, 0, 0), (0, 0, .034), .03, '#2f8f5b', n=26, bev=.004); b.rod('rubber', (0, 0, .034), (0, 0, .04), .025, '#e9e4d4', n=24); [b.box('plastic', -.022, y, .04, .022, y + .003, .043, '#24282d', r=0) for y in (-.014, -.0045, .005, .0145)] if not b.far else None
@thing('cone', 1, 1)
def cone(b):
    """goes next to whatever is out of order"""
    with b.at(.5, 0, .5):
        b.box('rubber', -.17, 0, -.17, .17, .032, .17, '#26282c', r=.012, seg=3); r = lambda y: .128 - .222 * y; O, W = '#f0541e', '#f2efe6'; n = 40
        for y0, y1, c, m, d in ((.03, .17, O, 'plastic', 0), (.17, .28, W, 'gloss', .0012), (.28, .36, O, 'plastic', 0), (.36, .42, W, 'gloss', .0012), (.42, .49, O, 'plastic', 0)): b.lathe(m, [(r(y0) + d, y0), (r(y1) + d, y1)], c, n)
        b.lathe('plastic', [(r(.49), .49), (.012, .495), (0, .495)], O, 20); b.lathe('plastic', [(.15, .032), (.142, .044), (.124, .046)], O, n)

def make(job): n, far = job; b = Build(far); MAKE[n][2](b); return finish(b, floor='~' not in n)
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); t0 = time.time(); a = sys.argv[1:]; names = a or list(MAKE); pictures(False); surfaces(); fitkit.OWN.update(m for m in MATS if not m.startswith('x_') and m not in ('print', 'sticker', 'screen', 'rug'))
    # printed things have to be laid out before the work is shared, or each helper would lay them out its own way
    class Dry(Build):
        def add(s, *a, **k): pass
        def scan(s, *a, **k): pass
        def hold(s, *a, **k): pass
    for n in names:
        if '~' not in n or n.startswith('held~'): melt_ = melt; melt = lambda *a, **k: None; [MAKE[n][2](Dry(f)) for f in (False, True)] if n != 'gold_biner' else (PRINTS.add('goldie', .5 * 560, .06 * 560, words('YOU HAVE ARRIVED', INK, None, weight='Black', fit=.95, tall=.72))); melt = melt_
    print('laid out', round(time.time() - t0, 1)); near = {}
    # photographed models are brought in once, by this process, so that every helper uses the same names for their pictures
    B = {}
    src = {k.split("'")[1]: k for k in open(__file__).read().split('\n@thing(')[1:]}
    for n in names:
        if any(q in src.get(n, '') for q in ('b.scan(', 'pot(b')): B[n] = [Build(), Build(True)]; [MAKE[n][2](q) for q in B[n]]
    def job(j): n, far = j; return finish(B[n][far], floor=True) if n in B else make(j)
    globals()['job'] = job
    with mp.get_context('fork').Pool(3) as p: done = p.map(job, [(n, f) for n in names for f in (False, True)], chunksize=1)
    for m in ('print', 'sticker', 'screen', 'rug'): MATS['x_' + m] = MATS.get('x_' + m) or dict(size=1, d=dict(MATS[m]['d'], tex='x_print'))
    for k, n in enumerate(names):
        for q in done[2 * k:2 * k + 2]:
            for m in ('print', 'sticker', 'screen', 'rug'):
                if m in q: q['x_' + m] = q.pop(m)
        print(n, *write(n, MAKE[n][0], *done[2 * k:2 * k + 2]))
    print('printed as far down as', PRINTS.y + PRINTS.h); q = np.asarray(PRINTS.im).copy(); q[q[..., 3] == 0] = (255, 255, 255, 0); Image.fromarray(q).save(f'{PICS}/x_print.webp', quality=90, method=6); PACK.save('extras_try' if a else 'extras'); print(round(time.time() - t0, 1), 's')
