"""The iPhone game's furniture. Run with:
  GYM_SCANS=<folder of Poly Haven models> GYM_CLOTHS=<folder of Poly Haven surfaces> python blender/fitout.py [name ...]
With names it makes only those, into ios/Data/fitout_try.gym, for looking at."""
import multiprocessing as mp
from fitbits import *
MAKE = {}
def thing(w, d):
    def f(g): MAKE[g.__name__] = (w, d, g); return g
    return f
def leaflet(k):
    P = [('BEGINNERS\nTUESDAY 7PM', RUST), ('YOUTH\nSQUAD', TEAL), ('YOGA FOR\nCLIMBERS', PLUM), ('LOST: ONE\nLEFT SHOE', CREAM), ('SPRING\nLEAGUE', GOLD), ('ROUTE\nSETTING\nTHURSDAY', NAVY), ('SOCIAL\nCLIMB', SAGE), ('SWAP\nSHOP', SKY)][k]
    def f(d, w, h, im):
        dark = P[1] in (CREAM, GOLD); ink = '#23262b' if dark else '#f7efe0'; d.rectangle((0, 0, w, h), fill=P[1]); r = np.random.default_rng(k)
        for _ in range(5): x, y, s = r.uniform(0, w), r.uniform(h * .45, h), r.uniform(w * .08, w * .2); d.ellipse((x - s, y - s * .7, x + s, y + s * .7), fill=[RUST, GOLD, TEAL, CREAM, SKY][r.integers(5)])
        d.polygon([(0, h), (w * .3, h * .62), (w * .52, h * .8), (w * .75, h * .52), (w, h * .84), (w, h)], fill='#23262b' if not dark else '#a8432f'); ls = P[0].split('\n'); s = min(h * .13, w * 1.45 / max(map(len, ls)))
        for j, t in enumerate(ls): d.text((w * .08, h * .09 + j * s * 1.1), t, font=FONT('ExtraBold', s), fill=ink)
    return f

@thing(3, 2)
def desk(b):
    """reception: oak battens round the ends, a panel of real climbing wall in the middle, a stone top with a wooden ledge for signing in"""
    X0, X1, Z0, Z1 = .09, 2.91, 1.08, 1.8; R = .3
    b.box('paint', X0 + .1, 0, Z0 + .05, X1 - .1, .1, Z1 - .09, BLACK, r=.002)
    # the body, and battens that follow it round the corners
    path = [(X0 + .02, Z0)] + [(X0 + R - R * math.cos(a), Z1 - R + R * math.sin(a)) for a in np.linspace(0, math.pi / 2, 9)] + [(X1 - R + R * math.sin(a), Z1 - R + R * math.cos(a)) for a in np.linspace(0, math.pi / 2, 9)] + [(X1 - .02, Z0)]; q = np.array(path); q[0, 0] = X0; q[-1, 0] = X1
    b.sheet('walnut', np.stack([np.stack([q[:, 0], np.full(len(q), y), q[:, 1]], 1) for y in (.08, 1.0)]), '#6a5238', flip=True)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; step = .034 if not b.far else .1
    for t in np.arange(step / 2, s[-1], step):
        x, z = np.interp(t, s, q[:, 0]), np.interp(t, s, q[:, 1])
        if 1.0 < x < 2.0 and z > Z1 - .01: continue
        e = .001; dx, dz = np.interp(t + e, s, q[:, 0]) - x, np.interp(t + e, s, q[:, 1]) - z; a = math.atan2(-dz, dx)
        with b.at(x, .085, z, yaw=a): b.box('oak', -step * .36, 0, -.004, step * .36, .905, .021, r=.006, along='y', cell=.5, skip='-z', seg=2 if not b.far else 1)
    # climbing wall in the front
    b.board(.985, .085, Z1 - .02, 2.015, .99, Z1 + .022, cell=.12)
    if not b.far:
        for i in range(7):
            for j in range(6): x, y = 1.07 + i * .143, .17 + j * .145; b.rod('metal', (x, y, Z1 + .0215), (x, y, Z1 + .023), .0075, '#8c8f93', n=9); b.rod('rubber', (x, y, Z1 + .0216), (x, y, Z1 + .0235), .0045, '#101112', n=7)
    for n, x, y, c, k, r in (('jug0', 1.27, .72, GOLD, .8, .2), ('sloper1', 1.72, .55, TEAL, .8, -.3), ('pinch1', 1.5, .4, RUST, .8, .9), ('crimp2', 1.83, .82, RUST, .9, .1), ('pocket1', 1.18, .33, SKY, .8, -.2), ('foot0', 1.62, .82, PLUM, .9, 0), ('edge1', 1.8, .24, GOLD, .8, .15)): b.hold(n, x, y, Z1 + .024, c, k, roll=r)
    # the top: stone, with a soft light under its edge
    def slab(y0, y1, grow, mat, c='#ffffff'):
        g = grow; o = [(X0 - g, Z0 - .06)] + [(X0 + R - (R + g) * math.cos(a), Z1 - R + (R + g) * math.sin(a)) for a in np.linspace(0, math.pi / 2, 12)] + [(X1 - R + (R + g) * math.sin(a), Z1 - R + (R + g) * math.cos(a)) for a in np.linspace(0, math.pi / 2, 12)] + [(X1 + g, Z0 - .06)]; o = np.array(o); e = .006; ins = lambda k: np.stack([o[:, 0] + np.clip(1.5 - o[:, 0], -k, k), o[:, 1] - np.clip(o[:, 1] - 1.4, -k, k)], 1); rows = [np.stack([w[:, 0], np.full(len(o), y), w[:, 1]], 1) for w, y in ((ins(e), y0), (o, y0 + e), (o, y1 - e), (ins(e), y1))]; b.sheet(mat, np.stack(rows), c, around=True, flip=True)
        t = ins(e); n = 26; xs = np.linspace(t[:, 0].min(), t[:, 0].max(), n + 1); f = np.interp(xs, t[1:-1, 0], t[1:-1, 1]); m = 7; P = np.stack([np.stack([xs, np.full(n + 1, y1), (Z0 - .06 + e) + (f - (Z0 - .06 + e)) * k / m], 1) for k in range(m + 1)]); size = MATS[mat]['size']; b.sheet(mat, P, c, uv=P[..., [0, 2]] / size); b.sheet(mat, P - (0, y1 - y0, 0), c, uv=P[..., [0, 2]] / size, flip=True)
    slab(1.0, 1.045, .035, 'stone'); b.tube('glow', [(p[0] + np.clip(1.5 - p[0], -.012, .012), .993, p[1] + .006) for p in path[1:-1]], .004, n=4, smooth=1)
    # an oak ledge to lean on where people sign in, and the staff side: shelves, bins and cables
    b.box('oak', .25, 1.045, 1.6, 1.22, 1.1, 1.78, r=.008); [b.box('oak', x, .1, Z0 + .02, x + .03, .98, Z1 - .06, along='y') for x in (.62, 1.48, 2.34)]; b.box('oak', .14, .52, Z0 + .06, 2.86, .545, Z1 - .08)
    if not b.far: b.box('card', .2, .12, 1.2, .5, .4, 1.5, r=.003); b.scan('wicker_basket_01', 2.62, .12, 1.36, wide=.4, near=2600); books(b, .7, 1.2, .546, 1.4, 4, .24, .2); b.box('plastic', 1.6, .546, 1.2, 1.9, .66, 1.42, '#3a3f45', r=.01)
    # on it
    laptop(b, 1.74, 1.045, 1.3, yaw=math.pi, key='roster'); laptop(b, .8, 1.045, 1.26, yaw=math.pi - .12, key='roster'); terminal(b, 1.36, 1.045, 1.62, .25)
    b.scan('potted_plant_04', 2.62, 1.045, 1.42, 1, high=.3, near=3600, far=500); b.scan('stationery_supplies', 2.28, 1.045, 1.35, .4, high=None, k=1, only=('cup', 'metal', 'pencil_01', 'pen_01'), near=1200) if False else pens(b, 2.28, 1.045, 1.33)
    # a tablet to sign in on, turned to the customer
    with b.at(2.12, 1.045, 1.6, yaw=.15): b.box('metal', -.07, 0, -.06, .07, .008, .06, STEEL, r=.003); b.rod('metal', (0, .006, 0), (0, .12, -.01), .009, STEEL); b.at
    with b.at(2.12, 1.17, 1.6, yaw=.15, pitch=-.45): b.box('plastic', -.13, -.092, -.006, .13, .092, .004, BLACK, r=.004, cell=1); b.sign('hello', .236, .165, welcome, dots=560, mat='screen', at=(0, 0, .0046))
    with b.at(.5, 1.1, 1.7, yaw=-.2): b.box('maple', -.09, 0, -.03, .09, .012, .03, r=.002); b.box('glass', -.085, .01, -.004, .085, .2, .004, r=.001); b.sign('prices', .15, .18, prices, dots=620, at=(0, .105, .0045))
    for k in range(3): b.box('card', .78 + k * .11, 1.1, 1.64, .87 + k * .11, 1.112 + .006 * k, 1.76, [CREAM, GOLD, SKY][k], r=.001); b.sign(f'leaf{[0, 4, 1][k]}', .088, .118, leaflet([0, 4, 1][k]), dots=640, at=(.825 + k * .11, 1.1128 + .006 * k, 1.7), pitch=-math.pi / 2)
    b.lathe('chrome', [(0, 0), (.036, 0), (.036, .006), (.03, .01), (.028, .026), (.012, .038), (0, .04)], BRASS, 22) if False else bell(b, 1.08, 1.1, 1.69); bottle(b, 2.46, 1.045, 1.56, RUST); mug(b, 1.98, 1.045, 1.2, SAGE, 2.); jar(b, 1.56, 1.045, 1.66, .05, .12, GOLD, fill=True)
    if not b.far: b.sign('desksign', .62, .13, words('HELLO, CLIMBERS', '#23262b', None, fit=.96, tall=.62), dots=420, mat='sticker', at=(1.5, .93, Z1 + .0232))
def bell(b, x, y, z):
    with b.at(x, y, z): b.lathe('rubber', [(0, 0), (.036, 0), (.036, .008), (0, .008)], BLACK, 20); b.lathe('chrome', [(.033, .009), (.034, .02), (.029, .032), (.016, .04), (0, .043)], BRASS, 24); b.lathe('chrome', [(.004, .042), (.004, .05), (.006, .052), (0, .055)], BRASS, 10)
def pens(b, x, y, z):
    with b.at(x, y, z):
        b.lathe('metal', [(0, 0), (.034, 0), (.036, .1), (.033, .1), (.031, .01), (0, .01)], '#8a8f94', 20)
        if not b.far: [b.rod('plastic', (.012 * math.cos(a), .012, .012 * math.sin(a)), (.036 * math.cos(a + .3), .16 + .01 * (k % 3), .036 * math.sin(a + .3)), .0035, [RUST, INK, TEAL, GOLD, NAVY][k], n=7) for k, a in enumerate(np.arange(5) * 1.25)]
def welcome(d, w, h, im): d.rectangle((0, 0, w, h), fill='#1f6f6b'); d.text((w * .5, h * .27), 'Welcome!', font=FONT('ExtraBold', h * .2), fill='#f7efe0', anchor='mm'); [(d.rounded_rectangle((w * (.08 + .29 * k), h * .5, w * (.34 + .29 * k), h * .85), h * .06, fill=c), d.text((w * (.21 + .29 * k), h * .675), t, font=FONT('Bold', h * .085), fill='#23262b', anchor='mm')) for k, (t, c) in enumerate((('I\'m new', '#e0a13a'), ('Check in', '#f7efe0'), ('Classes', '#7fb4a8')))]
def prices(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#fbf6ea'); d.text((w * .1, h * .12), 'PRICES', font=FONT('Black', h * .12), fill='#c8552b', anchor='lm')
    for k, (a, v) in enumerate((('Day pass', '£12'), ('Under 16', '£8'), ('Shoes', '£4'), ('Chalk', '£2'), ('Monthly', '£48'))): y = h * (.3 + k * .135); d.text((w * .1, y), a, font=FONT('SemiBold', h * .082), fill='#23262b', anchor='lm'); d.text((w * .9, y), v, font=FONT('Bold', h * .082), fill='#23262b', anchor='rm'); d.line((w * .1, y + h * .06, w * .9, y + h * .06), fill='#d8cdb6', width=2)

@thing(2, 1)
def shoe_rack(b):
    """rental shoes: seven rows of plywood pigeon holes in a steel frame, a pair in nearly every one, sizes on brass plates"""
    W, D, Z = 1.94, .36, .12; X0 = .03; T = .018; N, M = 6, 7; y0 = .16; H = .245; top = y0 + M * H + T
    for x in (X0, X0 + W - .035):
        for z in (Z, Z + D - .035): b.box('paint', x, 0, z, x + .035, top + .02, z + .035, BLACK, r=.003, cell=.5)
        for y in (.05, top + .0): b.box('paint', x, y, Z + .035, x + .035, y + .035, Z + D - .035, BLACK, r=.003)
    for z in (Z, Z + D - .035): b.box('paint', X0 + .035, .05, z, X0 + W - .035, .085, z + .035, BLACK, r=.003)
    a, c = X0 + .037, X0 + W - .037; cw = (c - a - T) / N
    b.box('maple', a, y0, Z + .004, c, top, Z + .012, '#d9cdb8', r=0, cell=.12, skip='-z')
    for j in range(M + 1): b.board(a, y0 + j * H, Z + .012, c, y0 + j * H + T, Z + D - .004, cell=.11)
    for i in range(N + 1): x = a + i * cw; b.board(x, y0 + T, Z + .012, x + T, top, Z + D - .006, along='y', cell=.11)
    r = np.random.default_rng(4)
    for j in range(M):
        for i in range(N):
            x, y = a + (i + .5) * cw + T / 2, y0 + j * H + T; n = 36 + j * 1 + i // 2 if False else 35 + (M - 1 - j) * 2 + i // 3
            if not b.far: b.box('paint', x - .03, y - T + .001, Z + D - .005, x + .03, y + .004, Z + D - .0025, WHITE, r=.0008, cell=1); b.sign(f'size{n}', .05, .02, words(str(n), '#23262b', None, tall=1), dots=1000, mat='sticker', at=(x, y - T / 2 + .0025, Z + D - .0021))
            if r.random() < .13: continue
            q = [('#e06a35', CREAM), ('#2f9a92', GOLD), ('#4a78b8', CREAM)][(j // 3 + i) % 3]; pair(b, x + r.uniform(-.008, .008), y, Z + D * .5 + .02, math.pi + r.uniform(-.1, .1), *q, k=.93, gap=.052, plain=True)
    # the sign, lit from above by two little lamps
    b.box('paint', X0 + .24, top + .055, Z + .1, X0 + W - .24, top + .32, Z + .135, TEAL, r=.006); b.sign('shoehire', W - .54, .235, words('SHOE HIRE', CREAM, None, fit=.8, tall=.7), dots=560, mat='sticker', at=(X0 + W / 2, top + .187, Z + .1362)); [b.box('paint', x, top + .0, Z + .11, x + .025, top + .06, Z + .125, BLACK) for x in (X0 + .35, X0 + W - .375)]
    b.board(X0 + .0, top + .02, Z, X0 + W, top + .038, Z + D)
    b.scan('wicker_basket_01', X0 + .15, top + .038, Z + .2, .1, wide=.26, near=1500, far=200) if False else None
    b.scan('all_purpose_cleaner', X0 + W - .12, top + .038, Z + .22, -.4, high=.24, near=900, far=150); bottle(b, X0 + .12, top + .038, Z + .24, SKY, .22, mat='plastic'); pair(b, X0 + .11, top + .038, Z + .2, .5, GOLD, INK) if False else None
def lampcap(b, x, y, z):
    with b.at(x, y, z, pitch=.5): b.lathe('metal', [(.008, .01), (.014, .0), (.045, -.05), (.044, -.05), (.012, -.004)], BRASS, 18); b.lathe('glow', [(0, -.03), (.03, -.034), (.03, -.036), (0, -.044)], n=10)

@thing(2, 1)
def bench(b):
    """thick oak slats on a folded steel frame, with somewhere to put shoes underneath"""
    Z0, Z1 = .22, .88; X0, X1 = .04, 1.96; n = 6; w = (Z1 - Z0 + .012) / n
    for k in range(n): b.box('oak', X0, .405, Z0 + k * w, X1, .45, Z0 + (k + 1) * w - .012, r=.007, seg=2 if not b.far else 1)
    for x in (X0 + .16, X1 - .16):
        for z in (Z0 + .03, Z1 - .03): b.bar('paint', (x, 0, z), (x, .39, z), .042, .042, BLACK, r=.004); b.rod('rubber', (x, 0, z), (x, .012, z), .028, BLACK, n=12)
        b.box('paint', x - .021, .365, Z0 + .03, x + .021, .405, Z1 - .03, BLACK); b.box('paint', x - .021, .11, Z0 + .03, x + .021, .145, Z1 - .03, BLACK)
        for k in range(n): screw(b, x, .45, Z0 + (k + .5) * w - .006, .008, '#8a8d90', 'y')
    for z in np.linspace(Z0 + .1, Z1 - .1, 4): b.rod('paint', (X0 + .16, .152, z), (X1 - .16, .152, z), .009, BLACK, n=8)
    pair(b, .62, .162, .56, .2, TEAL, GOLD); pair(b, 1.42, .162, .52, -.15, RUST, CREAM); b.cushion('canvas', .98, .162, .4, 1.2, .25, .66, NAVY, puff=.02, r=.04)

@thing(2, 1)
def noticeboard(b):
    """cork in an oak frame on steel legs, covered in things people have pinned up"""
    X0, X1, Y0, Y1, Z = .1, 1.9, .82, 1.78, .3
    for x in (X0 + .06, X1 - .06):
        b.box('paint', x - .02, .03, Z - .02, x + .02, Y1 + .02, Z + .015, BLACK, r=.004, cell=.5); b.box('paint', x - .025, 0, Z - .24, x + .025, .035, Z + .26, BLACK, r=.004)
    b.box('cork', X0 + .02, Y0 + .02, Z + .016, X1 - .02, Y1 - .02, Z + .03, r=0, cell=.1)
    for a in ((X0, Y0, X1, Y0 + .045), (X0, Y1 - .045, X1, Y1)): b.box('oak', a[0], a[1], Z + .012, a[2], a[3], Z + .05, r=.005)
    for x in (X0, X1 - .045): b.box('oak', x, Y0 + .045, Z + .012, x + .045, Y1 - .045, Z + .05, r=.005, along='y')
    r = np.random.default_rng(2); q = [(.35, 1.5, .21, .3, 0), (.62, 1.45, .2, .28, 5), (.88, 1.53, .19, .26, 1), (1.17, 1.46, .22, .31, 4), (1.45, 1.51, .2, .28, 2), (1.7, 1.45, .2, .28, 6), (.33, 1.12, .19, .27, 7), (.6, 1.08, .19, .26, 3), (1.68, 1.1, .2, .29, 0)]
    for k, (x, y, w, h, n) in enumerate(q):
        a = r.uniform(-.06, .06); z = Z + .0315 + .0012 * (k % 3); b.sign(f'leaf{n}', w, h, leaflet(n), dots=640, at=(x, y, z), roll=a)
        if not b.far:
            with b.at(x, y + h / 2 - .02, z): b.lathe if False else None; b.rod('plastic', (0, 0, 0), (0, 0, .012), .0065, [RUST, GOLD, TEAL, '#d63a34'][k % 4], n=10, r1=.005, bev=.002)
    b.sign('league', .6, .4, league, dots=560, at=(1.1, 1.08, Z + .032)); [b.rod('plastic', (x, 1.262, Z + .031), (x, 1.262, Z + .043), .0065, '#d63a34', n=10) for x in (.83, 1.37)]
def league(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#fdf9ef'); d.rectangle((0, 0, w, h * .2), fill='#2b4668'); d.text((w / 2, h * .1), 'SPRING LEAGUE', font=FONT('ExtraBold', h * .12), fill='#f7efe0', anchor='mm')
    for k, (n, p) in enumerate((('Sandbaggers', 412), ('Chalk & Cheese', 398), ('The Whippers', 371), ('Slab Dads', 344), ('Crimp Shrimps', 310))): y = h * (.3 + k * .14); d.text((w * .06, y), f'{k + 1}', font=FONT('ExtraBold', h * .09), fill='#c8552b', anchor='lm'); d.text((w * .15, y), n, font=FONT('SemiBold', h * .085), fill='#23262b', anchor='lm'); d.text((w * .94, y), str(p), font=FONT('Bold', h * .085), fill='#23262b', anchor='rm')

@thing(2, 1)
def lockers(b):
    """five by two in birch ply with steel edges, numbered; bags in most of them"""
    X0, X1, Z0, Z1 = .02, 1.98, .12, .72; N = 5; T = .021; cw = (X1 - X0 - T) / N; y = [.08, .62, 1.16]
    b.box('paint', X0 + .05, 0, Z0 + .05, X1 - .05, .08, Z1 - .05, BLACK, r=.002); b.box('maple', X0, .08, Z0, X1, 1.16, Z0 + .012, '#cfc2aa', r=0, cell=.12)
    for h in y: b.board(X0, h, Z0, X1, h + T, Z1, cell=.12)
    for i in range(N + 1): x = X0 + i * cw; [b.board(x, y[j] + T, Z0 + .01, x + T, y[j + 1], Z1 - .003, along='y', cell=.12) for j in (0, 1)]
    r = np.random.default_rng(8); bags = [(0, 0, TEAL), (1, 0, RUST), (3, 0, NAVY), (4, 0, GOLD), (0, 1, PLUM), (1, 1, SAGE), (2, 1, SKY), (4, 1, BRICK)]
    for i, j, c in bags: rucksack(b, X0 + (i + .5) * cw + T / 2 + r.uniform(-.02, .02), y[j] + T, .43, c, yaw=r.uniform(-.12, .12), k=1.02)
    if True: x = X0 + 2.5 * cw + T / 2; pair(b, x, y[0] + T, .5, .1, GOLD, INK); folded(b, x, y[0] + T, .3, SKY); x = X0 + 3.5 * cw + T / 2; bottle(b, x - .08, y[1] + T, .5, TEAL); folded(b, x + .05, y[1] + T, .42, RUST); folded(b, x + .05, y[1] + T + .04, .42, CREAM)
    if not b.far:
        for j in (0, 1):
            for i in range(N): x = X0 + (i + .5) * cw + T / 2; b.box('paint', x - .028, y[j + 1] + .001, Z1 - .002, x + .028, y[j + 1] + .02, Z1 + .0008, WHITE, r=.0008, cell=1); b.sign(f'no{i + 1 + j * 5}', .05, .014, words(str(i + 1 + (1 - j) * 5), '#23262b', None, tall=1.1), dots=1400, mat='sticker', at=(x, y[j + 1] + .0105, Z1 + .0012))
    helmet(b, .32, 1.181, .44, RUST, .5); helmet(b, .62, 1.181, .4, SKY, -.4); rope(b, 1.15, 1.181, .42, TEAL); rope(b, 1.62, 1.181, .42, GOLD, INK, .15)

@thing(3, 1)
def sofa(b):
    """tan leather, three seats, a walnut plinth and slim steel legs"""
    C = '#a06038'; X0, X1 = .05, 2.95; A = .2; m = (X1 - X0 - 2 * A) / 3; Z0, Z1 = .08, .94
    for x in (X0 + .14, X1 - .14):
        for z in (Z0 + .1, Z1 - .1): b.rod('metal', (x, 0, z), (x, .15, z), .013, BRASS, n=12, r1=.018)
    b.box('walnut', X0 + .03, .13, Z0 + .03, X1 - .03, .19, Z1 - .03, r=.008); b.cushion('hide', X0 + .02, .185, Z0 + .02, X1 - .02, .31, Z1 - .02, light(C) * .9, puff=.008, r=.02, n=9, creases=.0015)
    for x in (X0, X1 - A): b.cushion('hide', x, .19, Z0, x + A, .64, Z1, C, puff=.022, r=.06, n=9, creases=.004, seed=int(x), piping=light(C) * .7)
    b.cushion('hide', X0 + .04, .28, Z0 - .01, X1 - .04, .78, Z0 + .2, light(C) * .95, puff=.012, r=.06, n=12, creases=.003)
    for k in range(3):
        x = X0 + A + k * m; b.cushion('hide', x + .004, .3, Z0 + .16, x + m - .004, .475, Z1 + .015, C, puff=.034, r=.045, n=10, creases=.006, seed=k, piping=light(C) * .7, sag=.022)
        with b.at(x + m / 2, .47, Z0 + .19, pitch=-.2): b.cushion('hide', -m / 2 + .006, 0, -.02, m / 2 - .006, .43, .16, C, puff=.038, r=.055, n=10, creases=.008, seed=k + 5, piping=light(C) * .7)
    with b.at(.5, .5, .5, yaw=.35, pitch=-.42): b.cushion('wool', -.21, 0, -.05, .21, .4, .05, GOLD, puff=.05, r=.03, n=8, creases=.004)
    with b.at(2.5, .5, .5, yaw=-.4, pitch=-.42): b.cushion('fleece', -.2, 0, -.05, .2, .38, .05, TEAL, puff=.05, r=.03, n=8, creases=.004)
    b.tube('wool', [(1.98, .8, .1), (1.98, .78, .32), (1.97, .58, .45), (1.96, .515, .7), (1.955, .49, .965), (1.95, .3, .985)], .001, CREAM, flat=(.42, .012), up=(0, .7, .7), smooth=5)

# ---------------------------------------------------------------- washing
def panelled(b, x0, x1, z0, z1, h0, h1, c, t=.02):
    b.box('paint', x0, h0, z0, x1, h1, z1, c, r=.003, cell=.25)
@thing(1, 2)
def toilet(b):
    """a cubicle in green laminate with steel feet and rails, a wall-hung pan, and the door left ajar"""
    G, H = '#4f7f72', 2.02; Z1 = 1.58
    for x in (0, .98): b.box('plastic', x, .12, .02, x + .02, H, Z1, G, r=.003, cell=.2); [(b.rod('metal', (x + .01, 0, z), (x + .01, .125, z), .014, STEEL, n=12), b.lathe if False else b.rod('metal', (x + .01, 0, z), (x + .01, .008, z), .03, STEEL, n=14)) for z in (.14, Z1 - .1)]
    b.box('plastic', .02, .12, 0, .98, H, .02, G, r=.002, cell=.2); b.box('metal', 0, H, Z1 - .03, 1, H + .035, Z1 + .005, STEEL, r=.004)
    b.box('plastic', .02, .12, Z1 - .02, .16, H, Z1, G, r=.003); b.box('plastic', .84, .12, Z1 - .02, .98, H, Z1, G, r=.003)
    with b.at(.165, 0, Z1 - .01, yaw=1.2):
        b.box('plastic', 0, .13, -.01, .665, H - .02, .01, '#c98a3c', r=.003, cell=.2); b.rod('metal', (.6, 1.02, -.035), (.6, 1.02, .035), .012, STEEL); b.rod('metal', (.6, 1.02, .032), (.6, 1.02, .042), .022, STEEL, n=18); b.box('paint', .57, 1.05, .01, .63, 1.09, .016, '#5da06c', r=.002)
        b.sign('wc', .2, .2, wc, dots=520, mat='sticker', at=(.33, 1.48, .0112)); [b.rod('metal', (0, y, 0), (0, y + .08, 0), .01, STEEL, n=10) for y in (.35, 1.05, 1.75)]
    # behind the pan: a boxed-in cistern with a stone shelf
    b.box('tile', .02, 0, .02, .98, 1.14, .2, '#e8e4d8', r=.002, cell=.15); b.box('stone', .02, 1.14, .02, .98, 1.17, .22, r=.004); b.box('chrome', .43, .92, .198, .57, 1.01, .208, STEEL, r=.004); [b.rod('chrome', (x, .965, .206), (x, .965, .212), .022, '#dfe2e5', n=18, bev=.002) for x in (.475, .525)]
    def pan(t, a): r = soft(t, [(0, .085), (.3, .12), (.72, .165), (.94, .185), (1, .183)]); l = soft(t, [(0, .13), (.3, .19), (.72, .25), (.94, .265), (1, .262)]); return np.stack([.5 + r * np.cos(a), .16 + .24 * t, .46 - .02 * (1 - t) + l * np.sin(a) * np.where(np.sin(a) < 0, .98, 1)], -1)
    b.skin('gloss', pan, (0, 1, 9), (0, 6.283, 30), WHITE, around=True, closed=(True, False)); a = np.linspace(0, 6.283, 31)[:-1]; b.tube('plastic', np.stack([.5 + .152 * np.cos(a), np.full(30, .412), .46 + .225 * np.sin(a)], 1), .001, '#f4f3ef', flat=(.055, .018), smooth=1, closed=True); b.lathe if False else b.skin('gloss', lambda t, q: np.stack([.5 + .13 * t * np.cos(q), .32 + .08 * t ** 3, .46 + .2 * t * np.sin(q)], -1), (0, 1, 6), (0, 6.283, 22), '#dfe4e4', mid=(.5, -3, .46)); b.skin('gloss', lambda t, q: np.stack([.5 + .08 * t * np.cos(q), .334 + 0 * t, .46 + .11 * t * np.sin(q)], -1), (0, 1, 3), (0, 6.283, 18), '#a9c4cc', mid=(.5, -3, .46))
    with b.at(.5, .425, .225, pitch=-.12): b.skin('plastic', lambda t, a: np.stack([.18 * t * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .8, .21 + .22 * t * np.sin(a), .012 * (1 - t ** 6)], -1), (0, 1, 5), (0, 6.283, 26), '#f4f3ef', mid=(0, .2, -3))
    b.rod('chrome', (.95, .72, .5), (.95, .72, .64), .008, STEEL); b.lathe if False else None
    with b.at(.955, .72, .57, roll=0): b.rod('jersey', (0, 0, -.055), (0, 0, .055), .052, WHITE, n=22); b.rod('card', (0, 0, -.056), (0, 0, .056), .019, n=12)
    with b.at(.12, 0, .42): b.lathe('metal', [(0, 0), (.085, 0), (.09, .01), (.09, .24), (.084, .25)], STEEL, 22); b.lathe('metal', [(.09, .25), (.07, .285), (0, .3)], STEEL, 22)
    pot(b, .16, 1.17, .12, .14)
def wc(d, w, h, im): d.ellipse((0, 0, w - 1, h - 1), fill='#f7efe0'); [(d.ellipse((w * (x - .06), h * .2, w * (x + .06), h * .32), fill='#23262b'), d.polygon([(w * (x - .09), h * .36), (w * (x + .09), h * .36), (w * (x + (.13 if k else .07)), h * .6), (w * (x + .045), h * .6), (w * (x + .045), h * .8), (w * (x - .045), h * .8), (w * (x - .045), h * .6), (w * (x - (.13 if k else .07)), h * .6)], fill='#23262b')) for k, x in enumerate((.33, .67))]
def pot(b, x, y, z, h, which='potted_plant_04', near=2200, far=260, yaw=0): b.scan(which, x, y, z, yaw, high=h, near=near, far=far)

@thing(1, 2)
def shower(b):
    """tiled inside, laminate outside, a glass door standing open, a rain head and a mixer"""
    G, H = '#4f7f72', 2.1; Z1 = 1.56
    for x, s in ((0, '+x'), (.965, '-x')): b.box('plastic', x if x == 0 else .985, .06, 0, x + .015 if x == 0 else 1, H, Z1, G, r=.003, cell=.25); b.box('tile', .015 if x == 0 else .965, .06, .02, .035 if x == 0 else .985, H - .005, Z1 - .01, '#e6e9e2', r=0, cell=.14)
    b.box('tile', .035, .06, 0, .965, H, .035, '#7fb0a4', r=0, cell=.14); b.box('metal', 0, H, 0, 1, H + .03, .04, STEEL); [b.box('metal', x, H, .04, x + .036, H + .03, Z1, STEEL) for x in (0, .964)]
    b.box('gloss', .0, 0, .0, 1, .07, Z1 + .02, WHITE, r=.012, cell=.3); b.box('tile', .05, .066, .05, .95, .0725, Z1 - .06, '#c9cdc6', r=0, cell=.12); b.box('metal', .3, .072, .72, .7, .076, .79, STEEL, r=.001); None if b.far else [b.box('rubber', .315 + k * .03, .0745, .728, .33 + k * .03, .0765, .782, '#1d1f22', r=0, cell=1) for k in range(13)]
    b.rod('chrome', (.5, .98, .05), (.5, 1.98, .05), .011, STEEL, n=12); b.tube('chrome', [(.5, 1.96, .05), (.5, 2.02, .08), (.5, 2.03, .2), (.5, 2.03, .34)], .011, STEEL); b.rod('chrome', (.5, 2.0, .36), (.5, 2.012, .36), .115, STEEL, n=30); b.rod('rubber', (.5, 1.997, .36), (.5, 2.001, .36), .1, '#8b9095', n=26); b.rod('chrome', (.36, 1.02, .07), (.64, 1.02, .07), .022, STEEL, n=16, bev=.006); [b.rod('chrome', (x, 1.02, .07), (x + d, 1.02, .07), .029, '#dfe2e5', n=16, bev=.006) for x, d in ((.33, .05), (.62, .05))]
    b.tube('chrome', [(.6, 1.0, .08), (.64, .7, .1), (.7, .62, .1), (.72, .9, .09), (.7, 1.42, .08)], .006, STEEL, n=7); b.rod('chrome', (.7, 1.42, .08), (.7, 1.58, .13), .011, STEEL); b.rod('chrome', (.7, 1.585, .125), (.7, 1.57, .155), .042, STEEL, n=20)
    b.box('metal', .1, 1.2, .035, .34, 1.208, .14, STEEL, r=.002); [bottle(b, .15 + k * .07, 1.208, .09, c, .17 + .02 * (k % 2), .026, WHITE, 'plastic') for k, c in enumerate((GOLD, TEAL, RUST))]
    with b.at(.04, 0, Z1 - .02, yaw=-1.95 + math.pi): pass
    with b.at(.955, .08, Z1 - .02, yaw=-1.25):
        b.box('glass', -.9, 0, -.004, 0, 1.94, .004, r=.001, cell=2); b.box('metal', -.905, 0, -.009, -.89, 1.94, .009, STEEL); b.box('metal', -.01, 0, -.012, .006, 1.94, .012, STEEL); b.rod('metal', (-.8, .9, .035), (-.8, 1.2, .035), .009, STEEL); [b.rod('metal', (-.8, y, 0), (-.8, y, .035), .007, STEEL, n=8) for y in (.93, 1.17)]
    towel(b, -.012, 1.55, 1.1, RUST, yaw=-math.pi / 2)
    for k in range(7): b.box('oak', .14, .018, 1.66 + k * .044, .86, .036, 1.694 + k * .044, '#cbb08a', r=.004)
    for x in (.22, .78): b.box('oak', x - .02, 0, 1.65, x + .02, .018, 1.965, '#cbb08a')
def towel(b, x, y, z, c, w=.4, h=.62, yaw=0):
    with b.at(x, y, z, yaw=yaw):
        b.rod('chrome', (-w * .6, 0, .05), (w * .6, 0, .05), .008, STEEL); [b.rod('chrome', (s * w * .58, 0, 0), (s * w * .58, 0, .05), .007, STEEL, n=8) for s in (-1, 1)]
        b.skin('towel', lambda t, a: np.stack([w / 2 * a, -h * .8 + .0 * a + np.where(t < .5, (h * .8) * t * 2, h * .8 - h * .75 * (t - .5) * 2) + .012 * np.where(np.abs(t - .5) < .06, 1, 0), .05 + np.where(t < .5, .014, -.014) + .007 * np.sin(a * 7) * np.abs(t - .5) * 2], -1), (0, 1, 26), (-1, 1, 14), c, mid=(0, -h * .4, .05))

@thing(2, 1)
def sink(b):
    """an oak-battened vanity, a stone top, two bowls with brass taps, round mirrors on hand-made tiles"""
    X0, X1, Z0, Z1 = .01, 1.99, .05, .74
    b.box('paint', X0 + .06, 0, Z0 + .06, X1 - .06, .08, Z1 - .06, BLACK); b.box('walnut', X0 + .01, .08, Z0, X1 - .01, .8, Z1 - .02, '#8b6a48', r=.002)
    n = 46 if not b.far else 16
    for k in range(n): w = (X1 - X0 - .02) / n; b.box('oak', X0 + .01 + k * w + w * .14, .085, Z1 - .024, X0 + .01 + (k + 1) * w - w * .14, .795, Z1 - .002, r=.006, along='y', cell=.5, skip='-z')
    for x in (X0 + .003, X1 - .013): b.box('oak', x, .08, Z0, x + .01, .8, Z1 - .02, r=.002, along='y')
    b.box('stone', X0, .8, Z0 - .03, X1, .845, Z1 + .02, r=.006, seg=2); b.box('tile', X0, .845, .0, X1, 2.0, .03, '#d8e6da', r=0, cell=.12); b.box('oak', X0, 2.0, .0, X1, 2.025, .045, r=.004)
    for x in (.5, 1.5):
        with b.at(x, .845, .42): b.lathe('gloss', [(0, 0), (.07, 0), (.15, .03), (.195, .085), (.2, .12), (.194, .124), (.185, .115), (.14, .045), (.05, .018), (0, .016)], WHITE, 36); b.rod('chrome', (0, .016, 0), (0, .022, 0), .02, BRASS, n=16)
        b.rod('chrome', (x, .845, .14), (x, .86, .14), .026, BRASS, n=20, bev=.003); b.tube('chrome', [(x, .85, .14), (x, 1.05, .14), (x, 1.13, .16), (x, 1.15, .22), (x, 1.12, .28), (x, 1.08, .29)], .012, BRASS, n=12); b.rod('chrome', (x + .012, .93, .14), (x + .065, .95, .15), .007, BRASS, n=9)
        a = np.linspace(0, 6.283, 41)[:-1]; b.tube('oak', np.stack([x + .3 * np.cos(a), 1.5 + .3 * np.sin(a), np.full(40, .055)], 1), .017, n=9, smooth=1, closed=True); b.add('gloss', np.vstack([np.stack([x + .29 * np.cos(a), 1.5 + .29 * np.sin(a), np.full(40, .058)], 1), [(x, 1.5, .058)]]), [(0, 0, 1)] * 41, [(j, (j + 1) % 40, 40) for j in range(40)], np.zeros((41, 2)), '#c3d2d8')
        with b.at(x, 1.89, .06): b.rod('chrome', (0, 0, -.03), (0, 0, .03), .035, BRASS, n=18); b.lathe('glow', [(0, -.035), (.03, -.03), (.045, 0), (.03, .03), (0, .035)], n=16)
        bottle(b, x - .3, .845, .22, '#3d2a1c', .17, .032, BLACK, 'plastic')
    pot(b, 1.0, .845, .24, .26, near=3000, far=400); [folded(b, 1.0, .845 + k * .038, .52, c, .22, .16) for k, c in enumerate((CREAM, CREAM, SAGE))]

@thing(1, 1)
def fountain(b):
    """a bottle filler: brushed steel, a lit alcove, a spout, a little screen counting bottles saved"""
    X0, X1, Z0, Z1 = .22, .78, .22, .6
    b.box('paint', X0 + .03, 0, Z0 + .03, X1 - .03, .06, Z1 - .03, BLACK); b.box('paint', X0, .05, Z0, X1, .92, Z1, TEAL, r=.02, seg=3, cell=.2); b.box('paint', X0, .92, Z0, X1, 1.5, Z0 + .13, TEAL, r=.02, seg=3); [b.box('paint', x, .92, Z0 + .05, x + .05, 1.5, Z1, TEAL, r=.018, seg=2) for x in (X0, X1 - .05)]; b.box('paint', X0, 1.38, Z0 + .05, X1, 1.52, Z1, TEAL, r=.02, seg=3)
    b.box('metal', X0 + .05, .93, Z0 + .13, X1 - .05, 1.385, Z0 + .14, STEEL, r=.001); b.box('glow', X0 + .07, 1.374, Z0 + .2, X1 - .07, 1.379, Z1 - .06); b.rod('chrome', (.5, 1.38, .44), (.5, 1.3, .44), .013, STEEL); b.rod('chrome', (.5, 1.31, .44), (.5, 1.295, .44), .019, STEEL, n=16)
    b.box('metal', X0 + .02, .9, Z0 + .1, X1 - .02, .94, Z1 + .22, STEEL, r=.014, seg=3); b.box('rubber', X0 + .09, .94, Z0 + .17, X1 - .09, .9425, Z1 + .16, '#2a2d31', r=0); None if b.far else [b.box('metal', X0 + .1, .9425, z, X1 - .1, .946, z + .006, STEEL, r=0, cell=1) for z in np.arange(Z0 + .18, Z1 + .15, .018)]
    b.tube('chrome', [(X1 - .09, .94, Z1 + .1), (X1 - .09, 1.0, Z1 + .1), (X1 - .12, 1.025, Z1 + .1), (X1 - .16, 1.01, Z1 + .1)], .009, STEEL); b.sign('refill', .3, .1, words('REFILL', CREAM, None, fit=.95, tall=.9), dots=560, mat='sticker', at=(.5, 1.45, Z1 + .0008)); b.sign('drop', .24, .3, drop, dots=460, mat='sticker', at=(.5, .56, Z1 + .0008)); [b.box('rubber', .4, .2 + k * .02, Z1 - .002, .6, .206 + k * .02, Z1 + .0008, '#12302e', r=0, cell=1) for k in range(5)]; bottle(b, .5, .9425, .44, GOLD, .24, .035)
    b.sign('saved', .13, .05, words('4,206 bottles', '#bff0dc', '#10201e', fit=.86, tall=.5, round=.1), dots=700, mat='screen', at=(.68, 1.45, Z1 + .001)) if False else None
def drop(d, w, h, im): c = '#f1efe9'; d.ellipse((w * .2, h * .38, w * .8, h * .86), fill=c); d.polygon([(w * .5, h * .06), (w * .23, h * .53), (w * .77, h * .53)], fill=c); d.arc((w * .32, h * .5, w * .68, h * .77), 100, 170, fill='#1f6f6b', width=int(w * .05))

# ---------------------------------------------------------------- food and drink
def battens(b, x0, x1, y0, y1, z, step, mat='oak', c='#ffffff', d=.02):
    n = max(1, int((x1 - x0) / (step if not b.far else step * 2.6))); w = (x1 - x0) / n
    for k in range(n): b.box(mat, x0 + k * w + w * .13, y0, z, x0 + (k + 1) * w - w * .13, y1, z + d, c, r=d * .3, along='y', cell=.6, skip='-z')
def pastry(b, x, y, z, k, yaw=0): b.scan(['croissant', 'carrot_cake', 'strawberry_chocolate_cake'][k], x, y, z, yaw, wide=[.13, .24, .25][k], near=[500, 1500, 1800][k], far=[60, 90, 90][k], size=256)
@thing(4, 2)
def cafe_counter(b):
    """a green battened counter with an oak top, a proper espresso machine and a cake cabinet; shelves and a menu behind"""
    X0, X1, Z0, Z1 = .02, 3.98, 1.0, 1.92; G = '#35594a'
    b.box('paint', X0 + .08, 0, Z0 + .08, X1 - .08, .1, Z1 - .1, BLACK); b.box('paint', X0 + .03, .1, Z0 + .02, X1 - .03, 1.06, Z1 - .05, light(G) * .7, r=.002); battens(b, X0 + .03, X1 - .03, .1, 1.055, Z1 - .052, .05, 'paint', G, .024); [b.box('paint', x, .1, Z0 + .02, x + .012, 1.06, Z1 - .03, G) for x in (X0 + .02, X1 - .032)]
    b.box('oak', X0, 1.06, Z0, X1, 1.115, Z1, r=.01, seg=2); b.box('metal', X0 + .1, .16, Z1 + .02, X1 - .1, .185, Z1 + .045, BRASS, r=.011, seg=2); [b.rod('metal', (x, .172, Z1 - .03), (x, .172, Z1 + .03), .009, BRASS, n=9) for x in (.4, 1.45, 2.5, 3.6)]
    espresso(b, 2.05, 1.115, 1.38)
    # cakes under glass
    x0, x1, z0, z1 = .16, 1.3, 1.36, 1.84; b.box('oak', x0, 1.115, z0, x1, 1.15, z1, r=.003); [b.box('paint', x, 1.15, z, x + .012, 1.52, z + .012, BLACK, r=.001) for x in (x0, x1 - .012) for z in (z0, z1 - .012)]; b.box('oak', x0, 1.52, z0, x1, 1.54, z1, r=.003); b.box('glass', x0 + .01, 1.33, z0 + .02, x1 - .01, 1.336, z1 - .1, r=0, cell=3); b.box('glass', x0 + .012, 1.15, z1 - .008, x1 - .012, 1.52, z1 - .003, r=0, cell=3); [b.box('glass', x, 1.15, z0 + .012, x + .004, 1.52, z1 - .012, r=0, cell=3) for x in (x0 + .003, x1 - .007)]; b.tube('glow', [(x0 + .02, 1.514, z1 - .03), (x1 - .02, 1.514, z1 - .03)], .004, n=4)
    with b.at(.36, 1.15, 1.62): plate(b, 0, 0, 0, .14, .04); pastry(b, 0, .045, 0, 1)
    with b.at(.68, 1.15, 1.62): plate(b, 0, 0, 0, .14, .04); pastry(b, 0, .045, 0, 2, 1)
    b.box('stone', .87, 1.15, 1.46, 1.25, 1.162, 1.78, r=.002); [pastry(b, .95 + .115 * (k % 3), 1.162, 1.56 + .12 * (k // 3), 0, .3 * k) for k in range(6)]; [muffin(b, .3 + .1 * k, 1.336, 1.6 + .04 * (k % 2), [BRICK, '#5b3a22', GOLD][k % 3]) for k in range(9)]
    for k, t in enumerate(('CARROT 3.50', 'BERRY 3.80', 'CROISSANT 2.60')): b.sign(f'cake{k}', .12, .04, words(t, CREAM, '#23262b', fit=.85, tall=.6, round=.1), dots=600, at=(.36 + k * .345, 1.175, 1.815), pitch=-.3)
    terminal(b, 2.75, 1.115, 1.7, -.1); till(b, 3.05, 1.115, 1.42); jar(b, 3.42, 1.115, 1.62, .06, .17, '#a86a35', fill=True); jar(b, 3.58, 1.115, 1.6, .06, .14, '#d9b06a', fill=True); [cup(b, 3.32 + (k % 3) * .09, 1.115 + 0 * k, 1.28 + (k // 3) * .1) for k in range(5)]; pot(b, 3.78, 1.115, 1.6, .28, near=2600, far=300); b.scan('bananas', 3.62, 1.12, 1.32, .5, wide=.3, near=900, far=100, size=256) if False else None
    fruit(b, 3.72, 1.115, 1.3)
    # behind: a low oak cupboard, two shelves on brass brackets, a chalkboard menu
    b.box('paint', .1, 0, .06, 3.9, .08, .4, BLACK); b.box('paint', .06, .08, .02, 3.94, .86, .44, G, r=.003); b.box('oak', .03, .86, 0, 3.97, .9, .47, r=.006)
    for k in range(6): x = .08 + k * .643; b.box('paint', x, .1, .438, x + .628, .84, .456, light(G) * 1.12, r=.004); b.rod('metal', (x + .25, .76, .475), (x + .38, .76, .475), .007, BRASS, n=9); [b.rod('metal', (x + q, .76, .455), (x + q, .76, .475), .005, BRASS, n=7) for q in (.265, .365)]
    for x in (.12, 1.32, 2.6, 3.86): b.box('metal', x - .012, .9, .02, x + .012, 2.16, .044, '#2b2e33', r=.002)
    for y in (1.42, 1.86): b.box('oak', .06, y, .03, 3.94, y + .034, .3, r=.004); [b.bar('metal', (x, y - .01, .05), (x, y - .01, .27), .02, .012, '#2b2e33') for x in (.12, 1.32, 2.6, 3.86)]
    b.box('oak', 1.4, .95, .03, 2.52, 1.39, .05) if False else None
    for k in range(9): mug(b, .24 + k * .11, 1.454, .16, [CREAM, SAGE, RUST, CREAM, TEAL, CREAM, GOLD, CREAM, SAGE][k], .4 * k, drink='#2b2420')
    for k, c in enumerate(('#5b3a22', '#3b2416', '#8a5a30', '#6d4a2b', '#3f6b4a')): jar(b, 1.5 + k * .16, 1.454, .16, .055, .19, c, fill=True)
    for k in range(5): bag(b, 2.72 + k * .16, 1.454, .16, [RUST, INK, TEAL, GOLD, CREAM][k], k)
    pot(b, .34, 1.894, .16, .3, near=2400, far=260); books(b, .62, 1.05, 1.894, .25, 9, .24, .18); [bottle(b, 1.5 + k * .1, 1.894, .16, c, .27, .036, '#23262b', 'glass' if False else 'gloss') for k, c in enumerate((GOLD, BRICK, '#4b6b3a', '#7a2f3a', GOLD))]; pot(b, 3.6, 1.894, .16, .28, near=2400, far=260, yaw=2); [plate(b, 2.95, 1.894 + k * .012, .16, .12, .0) for k in range(6)]
    b.sign('menu', 1.1, .3, menu, dots=430, at=(1.96, 2.16, .32)) if False else None; b.box('oak', 2.06, 1.0, .05, 3.5, 1.38, .07, r=.004); b.sign('menu', 1.38, .33, menu, dots=420, at=(2.78, 1.19, .0712)); [folded(b, .3 + .3 * k, .9, .24, [CREAM, SAGE][k], .24, .22, .05) for k in (0, 1)]; [plate(b, .95, .9 + k * .012, .24, .13, .0) for k in range(8)]
def menu(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#24302b'); d.text((w * .04, h * .2), 'BREW', font=FONT('Black', h * .2), fill='#e0a13a', anchor='lm')
    for k, (a, p) in enumerate((('Flat white', '3.20'), ('Filter', '2.80'), ('Matcha', '3.90'), ('Send-it shake', '5.50'), ('Bean burrito', '6.50'), ('Toastie', '5.00'))): x, y = w * (.04 + .33 * (k // 2)), h * (.5 + .27 * (k % 2)); d.text((x, y), a, font=FONT('SemiBold', h * .13), fill='#f1ece0', anchor='lm'); d.text((x + w * .28, y), p, font=FONT('Bold', h * .13), fill='#e0a13a', anchor='rm')
def plate(b, x, y, z, r, foot=0.):
    with b.at(x, y, z): b.lathe('gloss', ([(0, 0), (r * .5, 0), (r * .2, .006), (.012, foot * .5)] if foot else [(0, 0), (r * .6, 0)]) + ([(.012, foot - .004), (r * .4, foot)] if foot else []) + [(r, foot + .01), (r * .98, foot + .013), (r * .6, foot + .005), (0, foot + .005)], WHITE, 28)
def muffin(b, x, y, z, c):
    with b.at(x, y, z): b.lathe('card', [(0, 0), (.022, 0), (.031, .036)], '#c9a26a', 12); b.lathe('suede', [(.033, .035), (.036, .045), (.028, .06), (0, .068)], c, 12)
def fruit(b, x, y, z):
    with b.at(x, y, z): b.lathe('maple', [(0, 0), (.07, 0), (.12, .06), (.125, .062), (.075, .01), (0, .01)], '#b98d5c', 26); [b.scan('food_apple_01', .05 * math.cos(a), .02 + .035 * (k == 3), .05 * math.sin(a), a, wide=.075, near=260, far=40, size=256) for k, a in enumerate((0, 2.1, 4.2, 1))]
def bag(b, x, y, z, c, k):
    with b.at(x, y, z): b.cushion('card', -.055, 0, -.035, .055, .2, .035, c, puff=.008, r=.012, n=6, creases=.003, seed=k); b.box('plastic', -.056, .19, -.006, .056, .208, .006, INK, r=.002); b.sign('beans', .075, .075, beans, dots=560, mat='sticker', at=(0, .1, .0435))
def beans(d, w, h, im): d.ellipse((0, 0, w - 1, h - 1), fill='#f7efe0'); d.text((w / 2, h * .42), 'SUMMIT', font=FONT('Black', h * .2), fill='#23262b', anchor='mm'); d.text((w / 2, h * .62), 'ROAST', font=FONT('Bold', h * .14), fill='#c8552b', anchor='mm')
def till(b, x, y, z):
    """an upright screen facing the person behind the counter"""
    with b.at(x, y, z, yaw=math.pi): b.box('plastic', -.1, 0, -.07, .1, .014, .07, WHITE, r=.006); b.bar('metal', (0, .01, -.02), (0, .16, -.03), .03, .02, STEEL); 
    with b.at(x, y + .19, z, yaw=math.pi, pitch=-.35): b.box('plastic', -.155, -.105, -.012, .155, .105, .006, BLACK, r=.007, seg=2, cell=1); b.sign('till', .29, .19, tillface, dots=480, mat='screen', at=(0, 0, .0066))
def tillface(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#f4efe4'); r = [RUST, GOLD, TEAL, SAGE, NAVY, SKY, PLUM, BRICK, GOLD]
    for k in range(9): x, y = w * (.02 + .2 * (k % 3)), h * (.04 + .315 * (k // 3)); d.rounded_rectangle((x, y, x + w * .19, y + h * .29), h * .03, fill=r[k])
    d.rectangle((w * .65, 0, w, h), fill='#fff'); [d.rectangle((w * .68, h * (.08 + .09 * k), w * (.84 + .03 * (k % 3)), h * (.115 + .09 * k)), fill='#b9b3a5') for k in range(6)]; d.rounded_rectangle((w * .68, h * .78, w * .97, h * .94), h * .03, fill='#1f6f6b')
def espresso(b, x, y, z):
    """two groups, a cup rail, steam wands, gauges; working side away from the customer"""
    with b.at(x, y, z, yaw=math.pi):
        W = .4; [b.rod('chrome', (s * (W - .06), 0, q), (s * (W - .06), .06, q), .016, STEEL, n=12) for s in (-1, 1) for q in (-.17, .15)]; b.box('metal', -W, .055, -.23, W, .115, .25, STEEL, r=.01, seg=2); b.box('rubber', -W + .03, .113, -.05, W - .03, .118, .235, '#1f2124', r=0); None if b.far else [b.box('chrome', -W + .035 + k * .024, .117, -.045, -W + .041 + k * .024, .121, .23, STEEL, r=0, cell=1) for k in range(31)]
        b.box('metal', -W, .11, -.23, W, .4, -.05, STEEL, r=.012, seg=2); b.box('paint', -W, .3, -.235, W, .455, .13, BRICK, r=.025, seg=3); [b.box('paint', s * W - .012, .055, -.24, s * W + .012, .47, .2, BLACK, r=.01, seg=2) for s in (-1, 1)]
        for g in (-.17, .17):
            b.rod('chrome', (g, .305, .06), (g, .25, .07), .045, STEEL, n=24, bev=.004); b.rod('chrome', (g, .25, .07), (g, .222, .07), .038, '#a9adb2', n=22); b.tube('plastic', [(g, .238, .1), (g, .232, .16), (g, .222, .235)], [.011] * 4 + [.013] * 9, BLACK, n=9, smooth=6); [b.tube('chrome', [(g + s * .003, .222, .07), (g + s * .014, .205, .072), (g + s * .015, .19, .074)], .006, STEEL, n=6, smooth=2) for s in (-1, 1)]
            mug(b, g - .025, .121, .075, CREAM, 1.2, .62); mug(b, g + .04, .121, .085, CREAM, .4, .62)
        for s in (-1, 1): b.tube('chrome', [(s * (W - .06), .3, .1), (s * (W - .045), .27, .16), (s * (W - .05), .15, .2)], .006, STEEL, n=8); b.rod('plastic', (s * (W - .06), .36, .13), (s * (W - .06), .36, .17), .022, BLACK, n=16, bev=.004)
        for g in (-.05, .05): b.rod('chrome', (g, .37, .125), (g, .37, .14), .03, STEEL, n=20); b.rod('gloss', (g, .37, .14), (g, .37, .1415), .025, WHITE, n=18); b.bar('plastic', (g, .37, .1425), (g + .014, .384, .1425), .003, .002, BRICK, r=0)
        # cups warming on top, inside a rail
        b.tube('chrome', [(-W + .02, .5, -.21), (W - .02, .5, -.21), (W - .02, .5, .1), (-W + .02, .5, .1)], .005, STEEL, n=6, smooth=1, closed=True); [b.rod('chrome', (s * (W - .02), .45, q), (s * (W - .02), .5, q), .004, STEEL, n=6) for s in (-1, 1) for q in (-.21, .1)]
        for k in range(14 if not b.far else 6): mug(b, -.32 + (k % 7) * .105, .455, -.13 + (k // 7) * .13, [CREAM, WHITE, SAGE][k % 3], k, .74, '#2b2420')
        b.sign('maker', .34, .07, words('PEAK PRESSURE', CREAM, None, fit=.95, tall=.8), dots=460, mat='sticker', at=(0, .378, -.2358), yaw=math.pi)
    # the grinder
    with b.at(x - .62 if x > 2 else x + .6, y, z, yaw=math.pi): b.box('metal', -.08, 0, -.12, .08, .03, .12, '#2b2e33', r=.008); b.box('metal', -.075, .03, -.11, .075, .32, .03, '#3a3e44', r=.02, seg=3); b.lathe('glass', [(.04, .32), (.085, .42), (.085, .52)], '#ffffff', 20); b.lathe('suede', [(.036, .325), (.075, .42), (.075, .45), (0, .465)], '#3b2416', 16); b.lathe('plastic', [(.088, .52), (.088, .535), (0, .54)], BLACK, 20); b.rod('plastic', (0, .2, .02), (0, .13, .07), .025, BLACK, n=14)

@thing(4, 2)
def pizza_counter(b):
    """a tiled counter, a clay oven with a fire in it, a flue, peels, and the board above"""
    X0, X1, Z0, Z1 = .02, 3.98, 1.28, 1.96
    b.box('paint', X0 + .08, 0, Z0 + .06, X1 - .08, .1, Z1 - .08, BLACK); b.box('tile', X0 + .02, .1, Z0 + .02, X1 - .02, .97, Z1 - .02, '#efe7d6', r=.003, cell=.15)
    r = np.random.default_rng(6)
    if not b.far:
        for _ in range(130): i, j = r.integers(0, 39), r.integers(0, 8); x, y = X0 + .035 + i * .1, .125 + j * .1; b.box('tile', x, y, Z1 - .021, x + .094, y + .094, Z1 - .017, [RUST, TEAL, GOLD, SAGE][r.integers(4)], r=.002, cell=1, skip='-z')
    b.box('stone', X0, .97, Z0, X1, 1.02, Z1, r=.008, seg=2); b.box('stone', X0 + .02, .86, .04, 2.2, .9, .42, r=.005) if False else None
    # the oven on a brick stand (on the customer's left)
    ox, oz = .82, .62
    b.box('tile', .16, .0, .06, 1.48, .82, 1.16, '#b8836a', r=.004, cell=.15); b.box('rubber', .5, .16, 1.13, 1.14, .62, 1.165, '#191614', r=0); logs(b, .82, .18, 1.02); b.box('stone', .12, .82, .02, 1.52, .9, 1.2, r=.008)
    def dome(t, a): q = np.clip(np.cos(t), 0, 1) ** .8; return np.stack([ox + .6 * q * np.cos(a), .9 + .56 * np.sin(t) + .004 * np.sin(a * 9) * np.cos(t * 5), oz - .04 + .5 * q * np.sin(a)], -1)
    b.skin('rubber', dome, (0, 1.5708, 14), (0, 6.283, 36), '#c0683f', around=True)
    # its mouth: an arch of bricks round a glow
    b.box('rubber', ox - .26, .9, oz + .36, ox + .26, 1.2, oz + .5, '#b86a45', r=.02) if b.far else None
    A = np.linspace(0, math.pi, 12)
    for k in range(11):
        a = (A[k] + A[k + 1]) / 2
        with b.at(ox + .285 * math.cos(a), .93 + .24 * math.sin(a), oz + .47, roll=a - math.pi / 2): b.box('rubber', -.036, -.045, -.1, .036, .045, .06, light('#a9512f') * r.uniform(.8, 1.2), r=.006)
    for s in (-1, 1): b.box('rubber', ox + s * .285 - .045, .9, oz + .37, ox + s * .285 + .045, .945, oz + .53, '#a9512f', r=.006)
    b.add('rubber', [(ox + .25 * math.cos(a), .91 + .24 * math.sin(a), oz + .455) for a in A] + [(ox, .91, oz + .455)], [(0, 0, 1)] * 13, [(k, k + 1, 12) for k in range(11)], np.zeros((13, 2)), '#120b08')
    b.sign('fire', .4, .2, fire, dots=560, mat='screen', at=(ox, 1.005, oz + .458)) if False else flames(b, ox, .91, oz + .46)
    b.rod('metal', (ox, 1.42, oz - .1), (ox, 2.86, oz - .1), .075, '#2b2e33', n=22); [b.rod('metal', (ox, y, oz - .1), (ox, y + .03, oz - .1), .082, '#3b3f45', n=22) for y in (1.46, 2.0, 2.5)]; b.lathe if False else None
    with b.at(ox, 2.86, oz - .1): b.lathe('metal', [(.1, .03), (.13, .02), (0, .11)], '#2b2e33', 20); [b.rod('metal', (.06 * math.cos(a), 0, .06 * math.sin(a)), (.06 * math.cos(a), .04, .06 * math.sin(a)), .005, STEEL, n=6) for a in (0, 2.1, 4.2)]
    b.sign('hot', .32, .1, words('OLD FLAME', CREAM, None, fit=.95, tall=.8), dots=460, mat='sticker', at=(ox, 1.29, oz + .42), pitch=-.55) if False else None
    # work bench with toppings and a board on the wall side
    b.box('oak', 1.75, .1, .04, 3.94, .86, .36, r=.003, cell=.3); b.box('stone', 1.7, .86, .02, 3.98, .9, .4, r=.006); [b.box('paint', 1.78 + k * .43, .14, .357, 2.18 + k * .43, .82, .372, '#35594a', r=.004) for k in range(5)]; [b.rod('metal', (1.9 + k * .43, .74, .39), (2.06 + k * .43, .74, .39), .006, BRASS, n=8) for k in range(5)]
    for k, c in enumerate(('#b3271c', '#f2ead2', '#3f6b32', '#241c26', '#c8553b', '#d9a13c')): tub(b, 2.2 + k * .19, .9, .23, c, k)
    for x in (2.05, 3.62): b.box('paint', x - .015, .9, .05, x + .015, 2.35, .08, BLACK)
    b.box('oak', 1.86, 1.62, .08, 3.82, 2.38, .115, r=.006); b.sign('pizza', 1.88, .68, pizzas, dots=330, at=(2.84, 2.0, .1162))
    [peel(b, x, 1.32, .1, a) for x, a in ((1.62, .06), (1.72, -.05))]
    pizza(b, 1.0, 1.02, 1.62, 0); pizza(b, 1.55, 1.02, 1.6, 1); pizza(b, 2.1, 1.02, 1.62, 2)
    b.box('glass', .7, 1.16, 1.86, 2.4, 1.36, 1.866, r=0, cell=3); [b.rod('metal', (x, 1.02, 1.863), (x, 1.36, 1.863), .008, STEEL, n=10) for x in (.7, 1.55, 2.4)]
    for k in range(6): b.box('card', 2.62, 1.02 + k * .042, 1.4, 2.98, 1.06 + k * .042, 1.76, light('#ffffff') * r.uniform(.9, 1.05), r=.002)
    b.sign('box', .22, .22, boxtop, dots=430, mat='sticker', at=(2.8, 1.02 + 6 * .042 - .001, 1.58), pitch=-math.pi / 2); terminal(b, 3.3, 1.02, 1.72); till(b, 3.62, 1.02, 1.5); [dough(b, .2 + .12 * (k % 3), 1.02, 1.45 + .13 * (k // 3)) for k in range(6)]; bottle(b, 2.5, 1.02, 1.5, '#5b6b2a', .27, .034, INK, 'gloss')
def flames(b, x, y, z):
    r = np.random.default_rng(1)
    for k in range(9 if not b.far else 4): h = r.uniform(.05, .13); u = x - .15 + k * .037 * (1 if not b.far else 2.2); b.lathe if False else None; b.add('glow', [(u - .022, y, z), (u + .022, y, z), (u + r.uniform(-.012, .012), y + h, z + .001)], [(0, 0, 1)] * 3, [(0, 1, 2)], np.zeros((3, 2)), [RUST, GOLD, '#ffb45a'][k % 3])
def fire(d, w, h, im): pass
def logs(b, x, y, z):
    for k in range(10): i, j = k % 4 if k < 7 else k - 7, k // 4; b.rod('maple', (x - .22 + i * .13 + .06 * (j % 2), y + .055 + j * .1, z - .4), (x - .22 + i * .13 + .06 * (j % 2), y + .055 + j * .1, z + .12), .05, '#a5774c', n=9)
def tub(b, x, y, z, c, k):
    b.box('metal', x - .08, y, z - .13, x + .08, y + .09, z + .13, STEEL, r=.006); r = np.random.default_rng(k)
    if b.far: b.box('suede', x - .07, y + .08, z - .12, x + .07, y + .1, z + .12, c); return
    for _ in range(26): s = r.uniform(.012, .022); u, v = r.uniform(-.055, .055), r.uniform(-.105, .105); b.cushion('gloss' if k in (0, 3) else 'suede', x + u - s, y + .078, z + v - s, x + u + s, y + .078 + s * 1.3, z + v + s, light(c) * r.uniform(.75, 1.25), puff=.002, r=s * .6, n=2, creases=0)
def peel(b, x, y, z, a):
    with b.at(x, y, z, roll=a): b.rod('oak', (0, -.95, 0), (0, .05, 0), .013, n=10); b.box('oak', -.13, .03, -.006, .13, .36, .006, r=.005) if b.far else b.skin('oak', lambda t, q: np.stack([.14 * t * np.sign(np.cos(q)) * np.abs(np.cos(q)) ** .6, .2 + .17 * t * np.sign(np.sin(q)) * np.abs(np.sin(q)) ** .7, .006 * (1 - t ** 8)], -1), (0, 1, 5), (0, 6.283, 24), mid=(0, .2, -3))
def dough(b, x, y, z):
    with b.at(x, y, z): b.lathe('suede', [(0, 0), (.045, 0), (.052, .014), (.04, .034), (0, .042)], '#ead9b4', 16)
def pizza(b, x, y, z, k):
    r = np.random.default_rng(k + 20)
    with b.at(x, y, z, yaw=k):
        b.lathe('oak', [(0, 0), (.21, 0), (.212, .012), (0, .013)], n=30); b.lathe('suede', [(0, .013), (.15, .013), (.172, .022), (.168, .036), (.15, .034), (.142, .025)], '#cf9550', 30); b.lathe('gloss', [(.146, .027), (0, .028)], '#b5381f', 26)
        if b.far: return
        for _ in range(16): a, q, s = r.uniform(0, 6.283), .13 * math.sqrt(r.random()), r.uniform(.016, .03); b.rod('gloss', (q * math.cos(a), .027, q * math.sin(a)), (q * math.cos(a), .031 + r.uniform(0, .002), q * math.sin(a)), s, '#f4e6bd', n=9, bev=.0015)
        for _ in range(9): a, q = r.uniform(0, 6.283), .125 * math.sqrt(r.random()); b.rod('gloss', (q * math.cos(a), .029, q * math.sin(a)), (q * math.cos(a), .034, q * math.sin(a)), .016, ['#a32a1a', '#a32a1a', '#33261f'][k], n=10, bev=.001)
        for _ in range(6): a, q = r.uniform(0, 6.283), .12 * math.sqrt(r.random()); u = np.array([q * math.cos(a), .036, q * math.sin(a)]); w = r.uniform(0, 6.283); d = np.array([math.cos(w), 0, math.sin(w)]) * .02; e = np.array([-d[2], 0, d[0]]) * .5; b.add('jersey', [u - d, u - e + (0, .003, 0), u + d, u + e + (0, .003, 0)], [(0, 1, 0)] * 4, [(0, 1, 2), (0, 2, 3)], np.zeros((4, 2)), '#3d7a35')
def pizzas(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#24272b'); d.text((w * .5, h * .15), 'WOOD-FIRED PIZZA', font=FONT('Black', h * .15), fill='#e0a13a', anchor='mm')
    for k, (a, t, p) in enumerate((('The Margherita Crux', 'tomato, mozzarella, basil', '9'), ('Hot Aches', 'chilli honey, salami', '11'), ('Mushroom Mantle', 'garlic, thyme, taleggio', '10.5'), ('Four Seasons Trad', 'one of everything', '12'))): x, y = w * (.05 + .48 * (k % 2)), h * (.38 + .3 * (k // 2)); d.text((x, y), a, font=FONT('Bold', h * .075), fill='#f1ece0', anchor='lm'); d.text((x, y + h * .09), t, font=FONT('Regular', h * .055), fill='#b9b3a5', anchor='lm'); d.text((x + w * .42, y), p, font=FONT('Bold', h * .085), fill='#c8552b', anchor='rm')
def boxtop(d, w, h, im): d.ellipse((w * .04, h * .04, w * .96, h * .96), outline='#a8432f', width=int(w * .04)); d.text((w / 2, h * .42), 'HOT', font=FONT('Black', h * .24), fill='#a8432f', anchor='mm'); d.text((w / 2, h * .64), 'ROCKS', font=FONT('Black', h * .18), fill='#a8432f', anchor='mm')

@thing(1, 1)
def vending(b):
    """snacks and cans behind glass, a keypad, a tray to take them from"""
    X0, X1, Z0, Z1, H = .06, .94, .1, .82, 1.9
    b.box('paint', X0 + .04, 0, Z0 + .04, X1 - .04, .07, Z1 - .04, BLACK); b.box('paint', X0, .06, Z0, X1, H, Z0 + .2, RUST, r=.02, seg=2, cell=.25); [b.box('paint', x0, .06, Z0 + .1, x1, H, Z1, RUST, r=.016, seg=2, cell=.25) for x0, x1 in ((X0, X0 + .07), (.67, X1))]; b.box('paint', X0, H - .24, Z0 + .1, X1, H, Z1, RUST, r=.016, seg=2); b.box('paint', X0, .06, Z0 + .1, X1, .56, Z1, RUST, r=.016, seg=2)
    x0, x1 = X0 + .07, .67; b.box('rubber', x0, .56, Z0 + .195, x1, H - .24, Z0 + .205, '#d9d6cc', r=0); r = np.random.default_rng(3)
    for j in range(5):
        y = .6 + j * .215; b.box('metal', x0, y - .012, Z0 + .2, x1, y, Z1 - .06, STEEL, r=.001); b.box('plastic', x0, y - .022, Z1 - .064, x1, y + .004, Z1 - .058, WHITE, r=0)
        for i in range(5):
            x = x0 + .06 + i * .12; c = HUES[(i * 3 + j * 2) % 8]
            for q in range(1 if b.far else 2):
                z = Z1 - .11 - q * .09
                if j < 2:
                    with b.at(x, y, z): b.lathe('metal', [(0, 0), (.024, 0), (.031, .008), (.031, .108), (.025, .117), (0, .115)], c, 14); b.wrap(f'can{(i + j) % 4}', .0316, .07, can((i + j) % 4), 2.6, dots=640, mat='sticker', n=8) if q == 0 else None; b.parts
                elif j < 4: b.cushion('plastic', x - .045, y, z - .012, x + .045, y + .15, z + .012, c, puff=.014, r=.01, n=5, creases=.003, seed=i); b.sign(f'crisp{(i + j) % 3}', .06, .06, crisp((i + j) % 3), dots=560, mat='sticker', at=(x, y + .08, z + .0275)) if q == 0 else None
                else: b.box('card', x - .04, y, z - .012, x + .04, y + .1, z + .012, c, r=.003)
            if not b.far: b.sign(f'tag{i}{j}', .022, .013, words('ABCDE'[j] + str(i + 1), '#23262b', None, tall=1.1), dots=1100, mat='sticker', at=(x, y - .009, Z1 - .0572))
    b.tube('glow', [(x0 + .012, .6, Z1 - .04), (x0 + .012, H - .27, Z1 - .04)], .006, n=5); b.box('glass', x0 + .002, .562, Z1 - .02, x1 - .002, H - .242, Z1 - .014, r=0, cell=3)
    b.sign('snacks', .74, .15, words('BETA BITES', CREAM, None, fit=.96, tall=.85), dots=460, mat='sticker', at=(.5, H - .125, Z1 + .0008)); b.box('rubber', .16, .26, Z1 - .004, .64, .44, Z1 + .002, '#101113', r=.002); b.box('plastic', .165, .3, Z1 + .0, .635, .43, Z1 + .012, '#2d3035', r=.004)
    b.box('plastic', .71, .95, Z1 - .002, .9, 1.52, Z1 + .01, BLACK, r=.006); b.sign('vend', .15, .08, words('PICK ONE', '#9ff0c8', '#0d1a16', tall=.42), dots=560, mat='screen', at=(.805, 1.46, Z1 + .0106)); None if b.far else [b.box('plastic', .735 + i * .05, 1.2 + j * .042, Z1 + .008, .775 + i * .05, 1.232 + j * .042, Z1 + .015, '#dcdcd6', r=.003, cell=1) for i in range(3) for j in range(4)]; b.box('metal', .77, 1.06, Z1 + .008, .84, 1.13, Z1 + .016, STEEL, r=.004); b.box('rubber', .782, 1.092, Z1 + .0155, .828, 1.098, Z1 + .0166, '#000000', r=0)
def can(k):
    T, c, i = [('FIZZ', RUST, CREAM), ('GRIP', TEAL, GOLD), ('ZEST', GOLD, INK), ('COLA', INK, RUST)][k]
    def f(d, w, h, im): d.rectangle((0, h * .1, w, h * .9), fill=c); d.text((w / 2, h * .5), T, font=FONT('Black', min(h * .5, w * .3)), fill=i, anchor='mm')
    return f
def crisp(k): return lambda d, w, h, im: (d.ellipse((0, 0, w - 1, h - 1), fill=[CREAM, INK, GOLD][k]), d.text((w / 2, h / 2), ['CRIMPS', 'JUGS', 'NUTS'][k], font=FONT('Black', h * .22), fill=[RUST, GOLD, INK][k], anchor='mm'))

# ---------------------------------------------------------------- sitting about
def stool(b, x, z, h=.46, r=.165, c='#ffffff', legs=4):
    with b.at(x, 0, z):
        b.lathe('oak', [(0, h - .034), (r * .86, h - .034), (r, h - .024), (r, h - .008), (r * .96, h - .002), (r * .5, h - .007), (0, h - .009)], c, 34)
        for k in range(legs): a = (k + .5) * 6.283 / legs; b.rod('oak', (r * 1.02 * math.cos(a), 0, r * 1.02 * math.sin(a)), (r * .6 * math.cos(a), h - .03, r * .6 * math.sin(a)), .0125, c, n=12, r1=.017)
        a = np.arange(28) / 28 * 6.283; b.tube('metal', np.stack([r * .9 * np.cos(a), np.full(28, h * .36), r * .9 * np.sin(a)], 1), .0055, BLACK, n=7, smooth=1, closed=True)
def tabletop(b, mat, x0, z0, x1, z1, y0, y1, r=.08, c='#ffffff'):
    """a flat top with round corners"""
    a = np.linspace(0, math.pi / 2, 7 if not b.far else 3); o = []
    for cx, cz, s in ((x1 - r, z1 - r, 0), (x0 + r, z1 - r, 1), (x0 + r, z0 + r, 2), (x1 - r, z0 + r, 3)): o += [(cx + r * math.cos(t + s * math.pi / 2), cz + r * math.sin(t + s * math.pi / 2)) for t in a]
    o = np.array(o); m = np.array([(x0 + x1) / 2, (z0 + z1) / 2]); e = .005; q = lambda k: m + (o - m) * (1 - k / np.linalg.norm(o - m, axis=1))[:, None]; row = lambda w, y: np.stack([w[:, 0], np.full(len(o), y), w[:, 1]], 1); size = MATS[mat]['size']
    b.sheet(mat, np.stack([row(q(e), y0), row(o, y0 + e), row(o, y1 - e), row(q(e), y1)]), c, around=True, mid=True)
    for y, n in ((y1, 1), (y0, -1)): w = np.vstack([row(q(e), y), [(m[0], y, m[1])]]); N = len(o); b.add(mat, w, [(0, n, 0)] * (N + 1), [((k + 1) % N, k, N) if n > 0 else (k, (k + 1) % N, N) for k in range(N)], w[:, [0, 2]] / size, c)
def slab_bench(b, x0, x1, z0, z1, h=.46):
    b.box('oak', x0, h - .04, z0, x1, h, z1, r=.01, seg=2 if not b.far else 1, along='x')
    for x in (x0 + .12, x1 - .12): b.box('paint', x - .015, .012, z0 + .02, x + .015, h - .04, z0 + .05, BLACK); b.box('paint', x - .015, .012, z1 - .05, x + .015, h - .04, z1 - .02, BLACK); b.box('paint', x - .015, 0, z0 + .02, x + .015, .03, z1 - .02, BLACK); b.box('paint', x - .015, h - .065, z0 + .02, x + .015, h - .04, z1 - .02, BLACK)
@thing(2, 2)
def table(b):
    """a square oak table on a cast iron foot, two benches and two stools, somebody's lunch"""
    b.lathe if False else None
    with b.at(1, 0, 1): b.lathe('paint', [(0, 0), (.26, 0), (.265, .012), (.24, .024), (.07, .045), (.045, .07), (.036, .12), (.036, .66), (.06, .69), (.0, .69)], BLACK, 34); b.box('paint', -.26, .688, -.035, .26, .7, .035, BLACK); b.box('paint', -.035, .688, -.26, .035, .7, .26, BLACK)
    tabletop(b, 'oak', .62, .62, 1.38, 1.38, .7, .735, .06); slab_bench(b, .45, 1.55, .02, .3); slab_bench(b, .45, 1.55, 1.7, 1.98); stool(b, .17, 1); stool(b, 1.83, 1)
    mug(b, .8, .735, .82, TEAL, .5); mug(b, 1.22, .735, 1.17, RUST, 2.4)
    with b.at(1.17, .735, .84): plate(b, 0, 0, 0, .1); pastry(b, 0, .008, 0, 0, .4)
    with b.at(.8, .735, 1.17): b.box('stone', -.1, 0, -.1, .1, .008, .1, r=.002) if False else plate(b, 0, 0, 0, .115); sandwich(b, 0, .008, 0)
    pot(b, 1.0, .735, 1.0, .15, 'potted_plant_04', 1300, 160)
def sandwich(b, x, y, z):
    with b.at(x, y, z, yaw=.5):
        for s in (-1, 1): 
            with b.at(s * .035, 0, 0, yaw=s * .2): [b.box(m, -.028, y0, -.045, .028, y1, .045, c, r=.004) for m, y0, y1, c in (('suede', 0, .014, '#c9995a'), ('jersey', .014, .018, '#6f9a4a'), ('gloss', .018, .024, '#b8412c'), ('suede', .024, .028, '#efd27e'), ('suede', .028, .042, '#c9995a'))]
def weave(d, w, h, im, base=RUST, a=CREAM, c=INK):
    d.rectangle((0, 0, w, h), fill=base); u = h / 24
    for x in (0, w - u * 1.6): d.rectangle((x, 0, x + u * 1.6, h), fill=a)
    for k in range(5):
        cx = w * (.14 + .18 * k); s = h * .3
        for q, f in ((1, a), (.78, base), (.56, c), (.34, GOLD)): d.polygon([(cx - s * q * .62, h / 2), (cx, h / 2 - s * q), (cx + s * q * .62, h / 2), (cx, h / 2 + s * q)], fill=f)
    for y in (u * 1.4, h - u * 2.4): d.rectangle((u * 2.4, y, w - u * 2.4, y + u * .9), fill=a); [d.polygon([(x, y + u * 2.6), (x + u, y + u * 1.4), (x + 2 * u, y + u * 2.6)], fill=c) if y < h / 2 else d.polygon([(x, y - u * 1.8), (x + u, y - u * .6), (x + 2 * u, y - u * 1.8)], fill=c) for x in np.arange(u * 3, w - u * 5, u * 2.4)]
def carpet(b, x0, z0, x1, z1, key, art, h=.016):
    """woven, a little uneven, with a fringe at the ends"""
    b.box('wool', x0, .001, z0, x1, h, z1, RUST, r=.006); u0, v0, u1, v1 = PRINTS.add(key, (x1 - x0) * 240, (z1 - z0) * 240, art); n, m = (24, 16) if not b.far else (4, 3); X, Z = np.meshgrid(np.linspace(x0 + .004, x1 - .004, n + 1), np.linspace(z0 + .004, z1 - .004, m + 1)); Y = h + .001 + .0022 * (np.sin(X * 5 + Z * 3) * np.sin(Z * 7 - X * 2)) + .002
    b.sheet('rug', np.stack([X, Y, Z], -1), uv=np.stack([u0 + (X - x0) / (x1 - x0) * (u1 - u0), v0 + (Z - z0) / (z1 - z0) * (v1 - v0)], -1), mid=(x0, -9, z0))
    if not b.far:
        for z in np.arange(z0 + .01, z1, .021):
            for x, s in ((x0, -1), (x1, 1)): b.tube('wool', [(x - s * .004, .012, z), (x + s * .025, .008, z + b.r.uniform(-.006, .006)), (x + s * .05, .003, z + b.r.uniform(-.01, .01))], .0032, CREAM, n=4, smooth=1)
@thing(3, 2)
def rug(b): carpet(b, .17, .14, 2.83, 1.86, 'rug', weave)
def beanbag(b, x, z, c, yaw, seed):
    """slumped where somebody has just been sitting: panels, piping and a handle"""
    k = np.random.default_rng(seed); ph = k.uniform(0, 6.28, 4)
    def f(t, a, o=0.):
        u = t * math.pi * .5; back = .5 - .5 * np.sin(a); r = np.interp(t, [0, .12, .35, .62, .85, 1], [.34, .43, .455, .37, .2, 0]) + o * (t < .99); y = np.interp(t, [0, .12, .35, .62, .85, 1], [0, .05, .16, .29, .33, .335]) * (.78 + .72 * back ** 1.4); fold = .011 * np.sin(a * 6 + t * 5 + ph[0]) * np.sin(t * 9 + ph[1]) + .008 * np.sin(a * 11 + ph[2] - t * 7) * np.exp(-((t - .5) / .3) ** 2); dent = .05 * np.exp(-((r * np.cos(a)) ** 2 + (r * np.sin(a) - .08) ** 2) / .035); r = r + fold; return np.stack([r * np.cos(a), np.maximum(y - dent + fold * .5 + o * .6, .002), r * np.sin(a) - .06 * back * t], -1)
    with b.at(x, 0, z, yaw=yaw):
        b.skin('canvas', f, (0, 1, 18), (0, 6.283, 40), c, around=True)
        if b.far: return
        for j in range(6): a = j * 1.0472 + .3; t = np.linspace(.04, .93, 16); b.tube('canvas', f(t, np.full(16, a), .002), .0042, light(c) * .7, n=5, smooth=1)
        b.tube('canvas', [f(np.array(.9), np.array(-1.6), .0) + (dx, dy, 0) for dx, dy in ((-.05, 0), (-.045, .045), (0, .062), (.045, .045), (.05, 0))], .001, light(c) * .6, flat=(.03, .006), up=(0, 0, 1), smooth=4)
@thing(3, 2)
def beanbags(b):
    carpet(b, .12, .1, 2.88, 1.92, 'rug2', lambda d, w, h, im: weave(d, w, h, im, TEAL, CREAM, INK)); beanbag(b, 2.35, .7, GOLD, -.3, 1); beanbag(b, 1.4, .55, TEAL, 0, 2) if False else beanbag(b, 1.4, .55, RUST, 0, 2); beanbag(b, .55, .75, NAVY, .4, 3)
    with b.at(.95, 0, 1.52): b.lathe('oak', [(0, .3), (.2, .3), (.215, .308), (.215, .328), (.208, .334), (0, .334)], n=34); [b.rod('oak', (.2 * math.cos(a), .018, .2 * math.sin(a)), (.12 * math.cos(a), .302, .12 * math.sin(a)), .011, n=10, r1=.016) for a in (.5, 2.6, 4.7)]; mug(b, .08, .334, .06, CREAM, 1); b.box('card', -.12, .334, -.09, .02, .35, .11, RUST, r=.002, cell=1)
    b.sign('mag', .13, .19, leaflet(3), dots=500, at=(.9, .3508, 1.53), pitch=-math.pi / 2)
@thing(1, 1)
def lamp(b):
    """an arched brass reading lamp on a stone foot with a linen shade"""
    with b.at(.62, 0, .5): b.lathe('stone', [(0, 0), (.13, 0), (.135, .01), (.135, .04), (.128, .048), (0, .048)], n=34); b.rod('metal', (0, .046, 0), (0, .07, 0), .02, BRASS, n=16)
    b.tube('metal', [(.62, .06, .5), (.62, .8, .5), (.62, 1.45, .5), (.58, 1.72, .5), (.44, 1.84, .5), (.3, 1.78, .5), (.26, 1.7, .5)], .0095, BRASS, n=11, smooth=6)
    with b.at(.26, 1.42, .5): b.lathe('jersey', [(.17, 0), (.1, .24), (.095, .24)], '#f3e2bd', 36, sharp=1.2); b.lathe('jersey', [(.093, .238), (.166, .002)], '#ffe9bd', 30); [b.tube('metal', np.stack([r * np.cos(a), np.full(30, y), r * np.sin(a)], 1), .0028, BRASS, n=5, smooth=1, closed=True) for a in [np.arange(30) / 30 * 6.283] for r, y in ((.17, .001), (.0965, .241))]; b.lathe('glow', [(0, .06), (.03, .075), (.036, .1), (.018, .14), (0, .15)], n=16); b.rod('metal', (0, .14, 0), (0, .28, 0), .012, BRASS, n=10)
    b.rod('plastic', (.62, .95, .512), (.62, .95, .522), .01, BLACK, n=10)
@thing(2, 1)
def bookshelf(b):
    """guidebooks, maps, plants and bits people have brought back"""
    X0, X1, Z0, Z1, H = .05, 1.95, .04, .42, 1.98; T = .026
    b.box('oak', X0 + .02, .02, Z0, X1 - .02, H, Z0 + .012, '#cbb290', r=0, along='y'); [b.box('oak', x, 0, Z0, x + T, H, Z1, along='y') for x in (X0, (X0 + X1) / 2 - T / 2, X1 - T)]; Y = [.07, .45, .83, 1.21, 1.59]
    for y in Y + [H]: b.box('oak', X0 - (.015 if y == H else -T), y, Z0, X1 + (.015 if y == H else -T), y + T, Z1 + (.015 if y == H else -.006), r=.003)
    b.box('oak', X0 + T, 0, Z1 - .04, X1 - T, .07, Z1 - .025); m = (X0 + X1) / 2; L, R = (X0 + T + .01, m - .02), (m + .02, X1 - T - .01)
    for j, y in enumerate(Y):
        for i, (a, c) in enumerate((L, R)):
            w = c - a; k = j * 2 + i; y1 = y + T; z = Z1 - .05
            if k == 3: pot(b, a + .13, y1, .22, .27, near=1700, far=200); books(b, a + .3, c, y1, z, k, .28)
            elif k == 4: books(b, a, a + .5, y1, z, k, .29); helmet(b, c - .17, y1 + .002, .22, GOLD, .5)
            elif k == 7: [b.box('jersey', a + .03, y1 + q * .036, .1, a + .28, y1 + .034 + q * .036, .32, HUES[(q * 3) % 8], r=.002) for q in range(4)]; books(b, a + .33, c, y1, z, k, .27)
            elif k == 8: books(b, a, a + .56, y1, z, k, .28); rope(b, c - .15, y1, .22, TEAL, r=.12)
            elif k == 9: jar(b, a + .08, y1, .24, .05, .16, '#c9bfae', fill=True); books(b, a + .18, c, y1, z, k, .27)
            else: books(b, a, c - (.12 if k % 3 == 0 else 0), y1, z, k, .29)
    pot(b, .32, H + T, .22, .34, 'potted_plant_02', 3000, 400); pot(b, 1.66, H + T, .22, .28, near=2400, far=260); b.box('oak', .66, H + T, .14, 1.34, H + T + .03, .3, r=.004); b.sign('read', .6, .16, words('READ UP. CLIMB ON.', INK, CREAM, fit=.9, tall=.42), dots=420, at=(1.0, H + T + .12, .232)); b.box('oak', .69, H + T + .03, .215, 1.31, H + T + .21, .231, r=.003)
@thing(2, 1)
def stools(b): stool(b, .56, .4, .6, .16); stool(b, 1.02, .52, .46, .165, '#dcb499'); stool(b, 1.46, .38, .64, .155)
@thing(1, 1)
def pots(b): pot(b, .24, 0, .4, .58, 'potted_plant_01', 9000, 900); pot(b, .74, 0, .33, .5, 'calathea_orbifolia_01', 1, 1) if False else pot(b, .76, 0, .34, .74, 'potted_plant_02', 6000, 700); pot(b, .55, 0, .74, .36, 'potted_plant_04', 3000, 400)

# ---------------------------------------------------------------- games
@thing(2, 3)
def foosball(b):
    """solid oak, a printed pitch, steel rods with proper players"""
    X0, X1, Z0, Z1 = .42, 1.58, .86, 2.14; T = .035
    for x in (X0 + .02, X1 - .02): 
        for z in (Z0 + .02, Z1 - .02): s, q = (1 if x < 1 else -1), (1 if z < 1.5 else -1); b.bar('oak', (x + s * .03, .02, z + q * .03), (x + s * .05, .74, z + q * .06), .085, .085, r=.01); b.rod('rubber', (x + s * .03, 0, z + q * .03), (x + s * .03, .02, z + q * .03), .035, BLACK, n=14)
    b.box('oak', X0, .74, Z0, X1, .99, Z0 + T, r=.006); b.box('oak', X0, .74, Z1 - T, X1, .99, Z1, r=.006); [b.box('oak', x, .74, Z0 + T, x + T, .99, Z1 - T, r=.006) for x in (X0, X1 - T)]; b.box('oak', X0 + T, .76, Z0 + T, X1 - T, .79, Z1 - T, r=0)
    b.sign('pitch', X1 - X0 - 2 * T, Z1 - Z0 - 2 * T, pitch, dots=330, at=(1, .7912, 1.5), pitch=-math.pi / 2)
    for x in (X0 - .0008, X1 + .0008): b.sign('foos', .9, .15, words('CRIMP UNITED', RUST, None, fit=.9, tall=.7), dots=360, mat='sticker', at=(x, .865, 1.5), yaw=math.pi / 2 * (1 if x > 1 else -1))
    for j, x in enumerate((X0 + T, X1 - T)): s = 1 if j == 0 else -1; b.box('rubber', x - .004 * s - .003, .8, 1.36, x + .004, .9, 1.64, '#121315', r=0)
    n = [1, 2, 3, 3, 2, 1]
    for k in range(6):
        x = .58 + .168 * k; side = k % 2; z0, z1 = Z0 - .22, Z1 + .22; b.rod('chrome', (x, .933, z0 + (.1 if side else 0)), (x, .933, z1 - (0 if side else .1)), .0065, STEEL, n=10); g = z1 if side else z0; q = 1 if side else -1; b.rod('rubber', (x, .933, g - q * .11), (x, .933, g + q * .015), .0165, BLACK, n=14, bev=.004); [b.rod('metal', (x, .933, z - .008), (x, .933, z + .008), .016, STEEL, n=14) for z in (Z0 - .006, Z1 + .006)]; c = RUST if side else TEAL
        for i in range(n[k]): z = 1.5 + (i - (n[k] - 1) / 2) * .3; player(b, x, .933, z, c, .12 * ((k * 7 + i) % 3 - 1))
    b.rod('gloss', (1.05, .793, 1.42), (1.05, .823, 1.42), .001, WHITE, n=6) if False else None
    with b.at(1.08, .808, 1.4): b.skin('gloss', lambda t, a: np.stack([.017 * np.sin(t) * np.cos(a), .017 * np.cos(t), .017 * np.sin(t) * np.sin(a)], -1), (0, 3.1416, 9), (0, 6.283, 14), WHITE, around=True)
    if not b.far:
        for x in (X0 + .06, X1 - .06): b.tube('metal', [(x, .955, Z0 + .1), (x, .955, Z1 - .1)] if False else [(x - .02, .975, 1.38), (x - .02, .975, 1.62)], .003, STEEL, n=6, smooth=1)
def player(b, x, y, z, c, tilt):
    with b.at(x, y, z, roll=tilt):
        b.box('plastic', -.012, -.03, -.022, .012, .03, .022, c, r=.007, seg=2 if not b.far else 1); b.rod('plastic', (0, .03, 0), (0, .062, 0), .0125, '#d8a880', n=12, bev=.004); b.box('plastic', -.01, -.085, -.014, .01, -.028, .014, WHITE, r=.004); b.box('plastic', -.016, -.107, -.016, .016, -.082, .016, INK, r=.004)
def pitch(d, w, h, im):
    [d.rectangle((0, h * k / 10, w, h * (k + 1) / 10), fill='#3f8a55' if k % 2 else '#4a9860') for k in range(10)]; W = '#f1efe9'; t = max(2, int(w * .008)); d.rectangle((w * .03, h * .02, w * .97, h * .98), outline=W, width=t); d.line((w * .5, h * .02, w * .5, h * .98), fill=W, width=t); d.ellipse((w * .37, h * .5 - w * .13, w * .63, h * .5 + w * .13), outline=W, width=t); [d.rectangle((x0 * w, h * .3, x1 * w, h * .7), outline=W, width=t) for x0, x1 in ((.03, .2), (.8, .97))]
@thing(1, 1)
def arcade(b):
    """a proper cabinet: painted ply sides with a black edge, a lit sign, a curved screen, sticks and buttons, coin slots"""
    X0, X1 = .13, .87; side = [(.12, .0), (.12, 1.9), (.62, 1.9), (.66, 1.86), (.58, 1.62), (.42, 1.5), (.4, 1.42), (.56, 1.02), (.92, .94), (.95, .88), (.84, .78), (.8, .7), (.8, .0)]
    P = np.array(side)
    for x, c in ((X0, 1), (X1 - .022, 1)):
        import mathutils; tri = mathutils.geometry.tessellate_polygon([[mathutils.Vector((z, y, 0)) for z, y in side]])
        for u, n in ((x, -1), (x + .022, 1)): p = np.array([(u, y, z) for z, y in side]); f = np.array(tri); q = p[f[0]]; w = np.cross(q[1] - q[0], q[2] - q[0])[0]; f = f if w * n > 0 else f[:, ::-1]; b.add('paint', p, [(n, 0, 0)] * len(p), f, p[:, [2, 1]] / MATS['paint']['size'], RUST); b.sign(f'arc{"L" if n < 0 else "R"}', .5, .62, stripes, dots=300, mat='sticker', at=(u + n * .0007, 1.2, .37), yaw=n * math.pi / 2) if (u in (X0, X1)) else None; b.sign('arcs', .56, .6, stripes, dots=300, mat='sticker', at=(u + n * .0007, .42, .46), yaw=n * math.pi / 2) if (u in (X0, X1)) else None
        for a, c2 in zip(side, side[1:] + side[:1]): b.bar('rubber', (x + .011, a[1], a[0]), (x + .011, c2[1], c2[0]), .024, .005, BLACK, r=0) if a[1] or c2[1] else None
    x0, x1 = X0 + .022, X1 - .022; b.box('paint', x0, .03, .14, x1, 1.88, .16, BLACK); b.box('paint', x0, .03, .7, x1, .78, .775, TEAL, r=.002); b.box('paint', x0, 0, .16, x1, .03, .74, BLACK)
    b.box('metal', .33, .3, .774, .67, .66, .784, '#2f3338', r=.004); [b.box('plastic', x - .045, .5, .783, x + .045, .62, .79, BLACK, r=.004) for x in (.42, .58)]; [b.box('glow', x - .03, .55, .789, x + .03, .6, .792, '#ff7b4a', r=.002) for x in (.42, .58)]; [b.box('rubber', x - .003, .515, .7895, x + .003, .54, .791, '#000', r=0) for x in (.42, .58)] if False else None
    with b.at(.5, .94, .9): 
        b.board(-(x1 - x0) / 2, -.012, -.36, (x1 - x0) / 2, .006, .03) if False else None
    # the panel people lean on, sloping gently towards them
    a = math.atan2(1.02 - .94, .92 - .56)
    with b.at(.5, .98, .74, pitch=a): 
        b.box('paint', -(x1 - x0) / 2, -.03, -.19, (x1 - x0) / 2, 0, .19, INK, r=.004)
        for s, c in ((-.2, RUST), (.12, TEAL)):
            b.rod('metal', (s - .05, 0, .02), (s - .05, .05, .02), .006, STEEL, n=9); b.skin('gloss', lambda t, q: np.stack([s - .05 + .019 * np.sin(t) * np.cos(q), .066 - .019 * np.cos(t), .02 + .019 * np.sin(t) * np.sin(q)], -1), (0, 3.1416, 8), (0, 6.283, 14), c, around=True); b.rod('rubber', (s - .05, 0, .02), (s - .05, .004, .02), .026, BLACK, n=18)
            for i in range(6): x, z = s + .02 + .045 * (i % 3), .0 + .05 * (i // 3) - .008 * (i % 3); b.rod('plastic', (x, 0, z), (x, .005, z), .0185, BLACK, n=16); b.rod('gloss', (x, .004, z), (x, .012, z), .0135, [GOLD, WHITE, RUST, SKY, SAGE, GOLD][i], n=14, bev=.003)
        for x in (-.28, .28): b.rod('gloss', (x, 0, -.1), (x, .009, -.1), .011, WHITE, n=12)
    with b.at(.5, 1.24, .455, pitch=-.38 + .0): b.box('plastic', -(x1 - x0) / 2, -.22, -.03, (x1 - x0) / 2, .24, 0, BLACK, r=.004); b.sign('game', .56, .4, gameface, dots=560, mat='screen', at=(0, .012, .002))
    b.box('plastic', x0, 1.46, .16, x1, 1.6, .5, BLACK, r=.004)
    with b.at(.5, 1.73, .615, pitch=.22 * 0 + .32 - .0): b.box('paint', -(x1 - x0) / 2, -.13, -.05, (x1 - x0) / 2, .13, 0, BLACK, r=.003); b.sign('marquee', .66, .225, marquee, dots=520, mat='screen', at=(0, 0, .0015))
    b.box('paint', x0, 1.86, .14, x1, 1.88, .6, BLACK)
def stripes(d, w, h, im): [d.line((w * (-.3 + .16 * k), h, w * (.55 + .16 * k), 0), fill=c, width=int(w * .11)) for k, c in enumerate((GOLD, CREAM, TEAL))]
def marquee(d, w, h, im): d.rectangle((0, 0, w, h), fill='#1d1636'); [d.line((w * .5, h * 1.6, w * k / 12, -h * .2), fill='#3a2a66', width=int(h * .1)) for k in range(0, 13, 2)]; d.text((w * .5 + h * .03, h * .53), 'BLOC PARTY', font=FONT('Black', h * .5), fill='#c8552b', anchor='mm') if False else (d.text((w * .5 + h * .02, h * .55), 'SUPER SEND', font=FONT('Black', h * .4), fill='#c8552b', anchor='mm'), d.text((w * .5, h * .52), 'SUPER SEND', font=FONT('Black', h * .4), fill='#ffd36b', anchor='mm'))
def gameface(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#1c1a3a'); u = w / 40; r = np.random.default_rng(5); [d.rectangle((x * u, y * u, x * u + u * .4, y * u + u * .4), fill='#fff6d8') for x, y in r.uniform(0, 28, (30, 2)) * (1.4, .5)]
    d.polygon([(0, h), (0, h * .7), (w * .2, h * .35), (w * .4, h * .6), (w * .62, h * .22), (w * .85, h * .55), (w, h * .42), (w, h)], fill='#4b3b77')
    for k in range(6): x, y = w * (.08 + .15 * k), h * (.86 - .11 * (k % 4)); d.rectangle((x, y, x + u * 5, y + u), fill=['#e0a13a', '#c8552b', '#5da06c'][k % 3]); d.rectangle((x, y + u, x + u * 5, y + u * 1.7), fill='#7a4a2b')
    x, y = w * .4, h * .5; [d.rectangle((x + a * u * .8, y + c * u * .8, x + (a + 1) * u * .8, y + (c + 1) * u * .8), fill=f) for a, c, f in ((1, 0, '#d8a880'), (2, 0, '#d8a880'), (0, 1, '#c8552b'), (1, 1, '#c8552b'), (2, 1, '#c8552b'), (3, 0, '#d8a880'), (1, 2, '#c8552b'), (2, 2, '#c8552b'), (1, 3, '#2b4668'), (2, 3, '#2b4668'), (0, 4, '#2b4668'), (3, 4, '#2b4668'))]
    d.text((w * .03, h * .06), '1UP 008600', font=FONT('Black', h * .065), fill='#fff', anchor='lm'); d.text((w * .97, h * .06), 'HI 99120', font=FONT('Black', h * .065), fill='#ffd36b', anchor='rm')

# ---------------------------------------------------------------- setters' things and storage
def pad(b, x0, y0, z0, x1, y1, z1, c, seed=0):
    """a crash pad folded in half, on its edge, with straps and buckles"""
    m = (x0 + x1) / 2
    for a, q in ((x0, m - .003), (m + .003, x1)): b.cushion('canvas', a, y0, z0, q, y1, z1, c, puff=.006, r=.018, n=8, creases=.004, seed=seed, piping=None)
    b.cushion('canvas', x0 + .004, y0 - .001, z1 - .03, x1 - .004, y0 + .1, z1 + .006, light(c) * .6, puff=.002, r=.012, n=8, creases=0)
    if b.far: return
    for y in (y0 + (y1 - y0) * .28, y0 + (y1 - y0) * .72): b.tube('canvas', [(x0 - .003, y, z0 - .003), (x0 - .003, y, z1 + .004), (x1 + .003, y, z1 + .004), (x1 + .003, y, z0 - .003)], .001, INK, flat=(.036, .003), up=(0, 1, 0), smooth=1) if False else (b.box('canvas', x0 - .003, y - .018, z0, x0 + .001, y + .018, z1 + .012, INK, r=.0008), b.box('canvas', x0 - .003, y - .018, z1 + .009, x1 + .003, y + .018, z1 + .0125, INK, r=.0008), b.box('canvas', x1 - .001, y - .018, z0, x1 + .003, y + .018, z1 + .012, INK, r=.0008), b.box('plastic', m - .028, y - .024, z1 + .011, m + .028, y + .024, z1 + .021, '#33373c', r=.004))
    b.sign('padtag', .1, .06, words('SOFT LANDINGS', INK, CREAM, fit=.86, tall=.4, round=.12), dots=420, mat='sticker', at=(m, (y0 + y1) / 2, z1 + .0145))
@thing(2, 1)
def crash_pads(b):
    x = .28
    for k, (c, h, w) in enumerate(((RUST, 1.1, .3), ('#4a4f57', .94, .26), (SAGE, 1.0, .28), (NAVY, 1.12, .3))): 
        with b.at(x + w / 2, 0, .42, roll=[.0, -.02, .015, .03][k]): pad(b, -w / 2, .003, -.22, w / 2, h, .22, c, k)
        x += w + .02
    b.scan('throw_pillows_01', .5, 1.3, .4, k=.1) if False else None
def crate(b, x, y, z, w=.5, d=.36, h=.29, yaw=0, fill=1, label=None, seed=0):
    """slatted, with real holds piled in it"""
    with b.at(x, y, z, yaw=yaw):
        n = 3; g = .012; s = (h - g * (n - 1)) / n
        for k in range(n): y0 = k * (s + g); [b.box('maple', -w / 2, y0, q, w / 2, y0 + s, q + .012, '#e2c79c', r=.002) for q in (-d / 2, d / 2 - .012)]; [b.box('maple', q, y0, -d / 2 + .012, q + .012, y0 + s, d / 2 - .012, '#e2c79c', r=.002) for q in (-w / 2, w / 2 - .012)]
        for sx in (-1, 1):
            for sz in (-1, 1): b.box('maple', sx * (w / 2 - .026) - .014, 0, sz * (d / 2 - .026) - .014, sx * (w / 2 - .026) + .014, h, sz * (d / 2 - .026) + .014, '#d3b487', r=.002, along='y'); [screw(b, sx * (w / 2 - .03), (s + g) * k + s / 2, d / 2, .004) for k in range(n)] if sz > 0 else None
        b.box('maple', -w / 2 + .012, .004, -d / 2 + .012, w / 2 - .012, .014, d / 2 - .012, '#d3b487', r=0); heap(b, 0, h * (.55 if fill else .2), 0, w * .38, d * .34, seed)
        if label: b.sign('crate' + label, .2, .07, words(label, INK, CREAM, fit=.84, tall=.6, round=.1), dots=480, mat='sticker', at=(0, h * .5, d / 2 + .001))
KINDS = ['jug0', 'jug2', 'sloper1', 'pinch0', 'edge1', 'jug1', 'crimp1', 'pocket1', 'sloper3', 'jug3', 'edge0', 'pinch2']
def heap(b, x, y, z, w, d, seed=0, n=11, k=.95):
    r = np.random.default_rng(seed); n = n if not b.far else 5; hues = [RUST, GOLD, SKY, '#d0568a', SAGE, PLUM, TEAL, '#e8dcc4']; base = hues[seed % 8]
    for j in range(n): a, q = j * 2.4, math.sqrt((j + .3) / n); b.hold(KINDS[(seed * 5 + j) % 12], x + w * q * math.cos(a), y + .055 * (1 - q) + .02 * (j % 2), z + d * q * math.sin(a), base if j % 3 else hues[(seed + j) % 8], k * r.uniform(.8, 1.05), yaw=r.uniform(-3, 3), pitch=-1.3 + r.uniform(-.5, .5), roll=r.uniform(-3, 3), plain=j % 3 > 0)
@thing(2, 1)
def hold_crates(b): crate(b, .66, 0, .42, yaw=.03, seed=0, label='JUGS'); crate(b, 1.24, 0, .42, yaw=-.05, seed=2, label='CRIMPS'); crate(b, .97, .292, .41, yaw=.14, seed=3, label='SLOPERS')
@thing(2, 1)
def set_trolley(b):
    """three steel trays on wheels: holds, bolts, a drill, brushes and tape"""
    X0, X1, Z0, Z1 = .46, 1.5, .2, .68; Y = (.16, .5, .86)
    for x in (X0, X1 - .028):
        for z in (Z0, Z1 - .028): b.box('metal', x, .11, z, x + .028, .92, z + .028, '#2d3035', r=.003); castor(b, x + .014, z + .014, .05)
    for y in Y: b.box('paint', X0 + .01, y, Z0 + .01, X1 - .01, y + .008, Z1 - .01, RUST, r=.002); [b.box('paint', X0 + .01, y, z, X1 - .01, y + .07, z + .006, RUST, r=.002) for z in (Z0 + .008, Z1 - .014)]; [b.box('paint', x, y, Z0 + .01, x + .006, y + .07, Z1 - .01, RUST, r=.002) for x in (X0 + .008, X1 - .014)]
    b.tube('metal', [(X1 - .014, .9, Z0 + .014), (X1 + .05, .99, Z0 + .014), (X1 + .06, 1.0, Z0 + .06), (X1 + .06, 1.0, Z1 - .06), (X1 + .05, .99, Z1 - .014), (X1 - .014, .9, Z1 - .014)], .012, '#2d3035', n=10, smooth=4)
    heap(b, .75, Y[0] + .04, .44, .2, .16, 1); heap(b, 1.23, Y[0] + .04, .44, .19, .16, 5); heap(b, .77, Y[1] + .04, .44, .2, .16, 3); tubbox(b, 1.12, Y[1] + .01, .34, .16, .13, .1, TEAL); tubbox(b, 1.31, Y[1] + .01, .34, .16, .13, .1, GOLD); tubbox(b, 1.12, Y[1] + .01, .53, .16, .13, .1, INK); tubbox(b, 1.31, Y[1] + .01, .53, .16, .13, .1, RUST)
    b.scan('Drill_01', .72, Y[2] + .01, .4, .6, wide=.27, near=3600, far=300, size=512); [tape(b, 1.02 + .09 * k, Y[2] + .01, .32, c) for k, c in enumerate((WHITE, SKY))]; brush(b, 1.05, Y[2] + .02, .52, .3, TEAL); brush(b, 1.12, Y[2] + .02, .56, .1, GOLD); b.scan('measuring_tape_01', 1.36, Y[2] + .01, .36, .5, wide=.09, near=900, far=90, size=256); b.scan('clipboard', 1.3, Y[2] + .015, .54, .2, wide=.2, near=700, far=80, size=256) if False else clip(b, 1.31, Y[2] + .012, .54)
def clip(b, x, y, z):
    with b.at(x, y, z, yaw=.2, pitch=-math.pi / 2): b.box('oak', -.1, -.14, 0, .1, .14, .004, r=.002); b.sign('list', .185, .25, checklist, dots=460, at=(0, -.008, .0048)); b.box('chrome', -.04, .11, .004, .04, .14, .012, STEEL, r=.003)
def checklist(d, w, h, im): d.rectangle((0, 0, w, h), fill='#fbf7ec'); d.text((w * .08, h * .09), 'TO SET', font=FONT('Black', h * .08), fill='#c8552b', anchor='lm'); [(d.rectangle((w * .08, h * (.18 + .1 * k), w * .13, h * (.215 + .1 * k)), outline='#23262b', width=2), d.rectangle((w * .19, h * (.19 + .1 * k), w * (.5 + .1 * (k * 3 % 5)), h * (.205 + .1 * k)), fill='#8f8a7e')) for k in range(8)]
def tubbox(b, x, y, z, w, d, h, c):
    t = .005; b.box('plastic', x - w / 2, y, z - d / 2, x + w / 2, y + t, z + d / 2, c); [b.box('plastic', x - w / 2, y, q, x + w / 2, y + h, q + t, c, r=.0015) for q in (z - d / 2, z + d / 2 - t)]; [b.box('plastic', q, y, z - d / 2, q + t, y + h, z + d / 2, c, r=.0015) for q in (x - w / 2, x + w / 2 - t)]
    if not b.far:
        r = np.random.default_rng(int(x * 97 + z * 31)); [b.rod('metal', p := (x + r.uniform(-w * .36, w * .36), y + h * .5 + r.uniform(0, .02), z + r.uniform(-d * .33, d * .33)), tuple(np.array(p) + r.uniform(-.02, .02, 3) * (1, .3, 1)), .0045, '#9a9da2', n=6) for _ in range(26)]
    b.box('gloss', x - w * .44, y + h * .3, z - d * .42, x + w * .44, y + h * .45, z + d * .42, '#55585d', r=0)
def tape(b, x, y, z, c):
    with b.at(x, y, z): b.lathe('canvas', [(.022, 0), (.043, 0), (.043, .026), (.022, .026), (.022, 0)], c, 26); b.lathe('card', [(.0215, .026), (.0215, 0)], '#b98d5c', 20)
def brush(b, x, y, z, yaw, c):
    with b.at(x, y, z, yaw=yaw):
        b.box('maple', -.008, 0, -.09, .008, .011, .03, r=.004); b.box('maple', -.009, 0, .03, .009, .011, .085, c, r=.003); b.box('suede', -.007, .011, .034, .007, .03, .082, '#efe6d3', r=.001)
@thing(2, 1)
def bike_rack(b):
    """hoops bolted to rails, two bikes leaning in them"""
    for z in (.2, .78): b.box('metal', .1, 0, z - .025, 1.9, .03, z + .025, '#5c6066', r=.004)
    for x in (.35, 1.0, 1.65): b.tube('metal', [(x, .03, .2), (x, .62, .2), (x, .76, .32), (x, .76, .66), (x, .62, .78), (x, .03, .78)], .021, STEEL, n=12, smooth=6) if False else None
    for z in (.33, .65): b.tube('metal', [(.24, .03, z), (.24, .55, z), (.3, .66, z), (1.7, .66, z), (1.76, .55, z), (1.76, .03, z)], .02, '#8c9197', n=12, smooth=5)
    bike(b, .98, .43, SAGE, .03); bike(b, 1.02, .75, RUST, -.02)
def bike(b, x, z, c, lean):
    R = .335; c2 = '#1b1d20'
    with b.at(x, 0, z, pitch=lean):
        A, B, S, H1, H2, SE = np.array((-.52, R, 0)), np.array((-.08, .27, 0)), np.array((-.22, .8, 0)), np.array((.33, .82, 0)), np.array((.37, .7, 0)), np.array((-.25, .92, 0)); F = np.array((.52, R, 0))
        for p, q, r in ((B, S, .015), (S, H1, .0145), (B, H2, .0175), (H1 + (-.01, .03, 0), H2 + (.01, -.03, 0), .019), (S, SE, .0125)): b.rod('paint', p, q, r, c if r != .0125 else STEEL, n=12)
        for s in (-1, 1): b.rod('paint', B + (0, 0, s * .025), A + (0, 0, s * .06), .009, c, n=9); b.rod('paint', S + (0, 0, s * .012), A + (0, 0, s * .06), .0075, c, n=9); b.tube('paint', [H2 + (.01, -.05, s * .02), H2 + (.03, -.14, s * .045), F + (-.01, .08, s * .05), F + (0, 0, s * .05)], .0105, c, n=9, smooth=4)
        for w, back in ((A, True), (F, False)):
            a = np.arange(44 if not b.far else 18) / (44 if not b.far else 18) * 6.283; ring = lambda r, z=0: np.stack([w[0] + r * np.cos(a), w[1] + r * np.sin(a), np.full(len(a), z)], 1); b.tube('rubber', ring(R - .019), .019, '#2b2d30', n=9, smooth=1, closed=True); b.tube('metal', ring(R - .042), .0085, '#b9bdc2', n=6, smooth=1, closed=True); b.rod('metal', w + (0, 0, -.045), w + (0, 0, .045), .014, STEEL, n=12)
            for k in range(24 if not b.far else 0): t = k * 6.283 / 24; s = 1 if k % 2 else -1; o = t + s * .5 * (1 if k % 4 < 2 else -1); b.rod('metal', w + (.014 * math.cos(o), .014 * math.sin(o), s * .024), w + ((R - .045) * math.cos(t), (R - .045) * math.sin(t), 0), .0011, STEEL, n=3)
            b.rod('metal', w + (0, 0, .034), w + (0, 0, .036), .075, '#9da2a8', n=26); b.box('plastic', w[0] - .1 if back else w[0] - .085, w[1] + .045, .028, w[0] - .055, w[1] + .085, .046, c2, r=.004)
        b.rod('metal', B + (0, 0, .03), B + (0, 0, .034), .088, '#3a3d42', n=32); b.rod('metal', A + (0, 0, .03), A + (0, 0, .05), .042, '#8d9298', n=22, r1=.024); b.rod('metal', B + (0, 0, -.06), B + (0, 0, .06), .012, STEEL, n=10)
        ch = [B + (.0, .088, .032), A + (0, .042, .036), A + (-.042, 0, .036), A + (0, -.042, .036), B + (0, -.088, .032), B + (.088, 0, .032)]; b.tube('metal', ch, .0035, '#4a4640', n=5, smooth=3, closed=True)
        for s in (-1, 1): d = np.array((.1, -.13, 0)) * s; b.bar('metal', B + (0, 0, s * .055), B + d + (0, 0, s * .065), .018, .011, '#33363b'); q = B + d; b.box('plastic', q[0] - .045, q[1] - .009, s * .07 if s > 0 else s * .15, q[0] + .045, q[1] + .009, s * .15 if s > 0 else s * .07, c2, r=.004)
        b.cushion('hide', SE[0] - .14, .915, -.07, SE[0] - .0, .965, .07, '#3a2a20', puff=.006, r=.022, n=5, creases=0); b.cushion('hide', SE[0] - .04, .92, -.022, SE[0] + .13, .96, .022, '#3a2a20', puff=.004, r=.018, n=5, creases=0)
        t = H1 + (-.012, .07, 0); b.rod('metal', H1, t, .013, c2, n=10); b.rod('metal', t, t + (.07, .012, 0), .014, c2, n=10); u = t + (.07, .012, 0); b.tube('metal', [u + (-.03, .02, -.29), u + (-.005, .018, -.16), u, u + (-.005, .018, .16), u + (-.03, .02, .29)], .011, c2, n=9, smooth=5); [b.rod('rubber', u + (-.026, .02, s * .2), u + (-.03, .02, s * .3), .016, '#6b4a30', n=12, bev=.003) for s in (-1, 1)]
@thing(2, 1)
def hold_rack(b):
    """orange and blue warehouse shelving full of labelled tubs of holds"""
    X0, X1, Z0, Z1 = .06, 1.94, .08, .62; Y = (.08, .56, 1.04, 1.52)
    for x in (X0, X1 - .04):
        for z in (Z0, Z1 - .04):
            b.box('paint', x, 0, z, x + .04, 2.0, z + .04, NAVY, r=.003); b.box('metal', x - .012, 0, z - .012, x + .052, .006, z + .052, '#7d8288')
            if z > .3 and not b.far: [b.box('rubber', x + .014, y, z + .0395, x + .026, y + .022, z + .0405, '#0c1420', r=0, cell=1) for y in np.arange(.08, 1.96, .06)]
        for k in range(4): b.bar('paint', (x + .02, .15 + k * .45, Z0 + .03), (x + .02, .55 + k * .45, Z1 - .03) if k % 2 == 0 else (x + .02, .15 + k * .45 + .4, Z1 - .03), .008, .03, NAVY, r=.001) if k % 2 == 0 else b.bar('paint', (x + .02, .15 + k * .45, Z1 - .03), (x + .02, .55 + k * .45, Z0 + .03), .008, .03, NAVY, r=.001)
    for y in Y: [b.box('paint', X0 + .04, y - .06, z, X1 - .04, y, z + .025, RUST, r=.003) for z in (Z0, Z1 - .028)]; b.board(X0 + .02, y, Z0 + .012, X1 - .02, y + .014, Z1 - .012)
    L = [['JUGS', 'CRIMPS', 'PINCHES'], ['SLOPERS', 'FEET', 'POCKETS'], ['EDGES', 'JUGS', 'BIG STUFF']]; q = 0
    for j, y in enumerate(Y[:3]):
        for i in range(3):
            x = .38 + i * .62; c = [TEAL, GOLD, SAGE, NAVY, RUST, CREAM, SKY, PLUM, TEAL][q]; w, d, h = .54, .46, .25; t = .008
            with b.at(x, y + .015, .36): b.box('plastic', -w / 2, 0, -d / 2, w / 2, t, d / 2, c, r=.002); [b.box('plastic', -w / 2, 0, s * (d / 2 - t / 2) - t / 2, w / 2, h, s * (d / 2 - t / 2) + t / 2, c, r=.002) for s in (-1, 1)]; [b.box('plastic', s * (w / 2 - t / 2) - t / 2, 0, -d / 2, s * (w / 2 - t / 2) + t / 2, h, d / 2, c, r=.002) for s in (-1, 1)]; [b.box('plastic', -w / 2 - .01, h - .02, s * (d / 2 + .003) - .009, w / 2 + .01, h, s * (d / 2 + .003) + .009, c, r=.004) for s in (-1, 1)]; b.sign('tub' + L[j][i], .26, .075, words(L[j][i], INK, CREAM, fit=.86, tall=.62, round=.1), dots=480, mat='sticker', at=(0, h * .48, d / 2 + .0008)); heap(b, 0, h * .82, 0, w * .36, d * .33, q, 11, .95)
            q += 1
    for x, n, c, k in ((.42, 'sloper1', GOLD, 2.6), (1.0, 'jug3', PLUM, 2.4), (1.56, 'sloper3', TEAL, 2.6)): b.hold(n, x, Y[3] + .02, .36, c, k, pitch=-math.pi / 2, yaw=x)
@thing(1, 1)
def first_aid(b):
    """an oak cabinet with the green box on it, a cold pack drawer and a poster"""
    X0, X1, Z0, Z1 = .18, .82, .08, .46; b.box('paint', X0 + .03, 0, Z0 + .02, X1 - .03, .06, Z1 - .03, BLACK); b.box('oak', X0, .06, Z0, X1, .78, Z1 - .02, r=.003); b.box('oak', X0 - .01, .78, Z0 - .005, X1 + .01, .806, Z1 + .008, r=.006)
    for x0, x1, h in ((X0 + .006, .497, .47), (.503, X1 - .006, .53)): b.box('maple', x0, .066, Z1 - .022, x1, .6, Z1 - .004, r=.004); b.box('metal', h - .004, .3, Z1 + .008, h + .004, .42, Z1 + .016, BLACK, r=.002); [b.rod('metal', (h, y, Z1 - .006), (h, y, Z1 + .01), .004, BLACK, n=7) for y in (.31, .41)]
    b.box('maple', X0 + .006, .608, Z1 - .022, X1 - .006, .774, Z1 - .004, r=.004); b.box('metal', .44, .695, Z1 + .008, .56, .703, Z1 + .016, BLACK, r=.002)
    G = '#2f8a55'; b.box('plastic', .27, .806, .14, .73, .94, .4, G, r=.018, seg=3); b.box('plastic', .27, .944, .14, .73, 1.06, .4, G, r=.018, seg=3); b.box('plastic', .275, .936, .145, .725, .948, .395, '#e8ece8'); b.sign('cross', .13, .13, cross, dots=460, mat='sticker', at=(.5, .935, .4012)); [(b.box('plastic', x - .025, .91, .398, x + .025, .975, .412, WHITE, r=.004)) for x in (.34, .66)]; b.tube('plastic', [(.42, 1.058, .27), (.42, 1.1, .27), (.45, 1.115, .27), (.55, 1.115, .27), (.58, 1.1, .27), (.58, 1.058, .27)], .011, WHITE, n=9, smooth=5)
    [b.lathe if False else tape(b, .24, .806 + k * .027, .4, c) for k, c in enumerate((WHITE, '#e9d3b4'))]; bottle(b, .77, .806, .36, SKY, .15, .024, WHITE, 'plastic')
def cross(d, w, h, im): d.rounded_rectangle((0, 0, w - 1, h - 1), w * .2, fill='#f4f7f3'); d.rectangle((w * .39, h * .16, w * .61, h * .84), fill='#2f8a55'); d.rectangle((w * .16, h * .39, w * .84, h * .61), fill='#2f8a55')

# ---------------------------------------------------------------- the shop
def headboard(b, x0, x1, y0, y1, z, text, c, ink=CREAM): b.box('paint', x0, y0, z - .03, x1, y1, z, c, r=.006); b.sign('head' + text, (x1 - x0) * .92, (y1 - y0) * .84, words(text, ink, None, fit=.9, tall=.72), dots=460, mat='sticker', at=((x0 + x1) / 2, (y0 + y1) / 2, z + .0012))
def ticket(b, x, y, z, t, c=CREAM): b.sign('tk' + t, .07, .035, words(t, INK, c, fit=.8, tall=.62, round=.12), dots=600, mat='sticker', at=(x, y, z), pitch=-.15)
def shoebox(b, x, y, z, c, k, w=.3, d=.3, h=.115):
    b.box('card', x - w / 2, y, z - d / 2, x + w / 2, y + h * .8, z + d / 2, light(c) * .9, r=.002); b.box('card', x - w / 2 - .003, y + h * .7, z - d / 2 - .003, x + w / 2 + .003, y + h, z + d / 2 + .003, c, r=.002); b.sign(f'bx{k % 3}', .13, .055, words(['GECKO 7', 'SMEAR', 'TOE HOOK'][k % 3], INK, WHITE, fit=.8, tall=.46, round=.1), dots=460, mat='sticker', at=(x + .05 * (k % 2 * 2 - 1), y + h * .36, z + d / 2 + .001))
def rack(b, X0, X1, Z0, H, slats=True, c='maple'):
    """uprights and a slatted back for a shop display"""
    [b.box('oak', x, 0, Z0, x + .045, H, Z0 + .06, r=.004, along='y') for x in (X0, X1 - .045)]
    n = 13 if not b.far else 5; h = (H - .16) / n; b.box('rubber', X0 + .04, .1, Z0 + .008, X1 - .04, H - .04, Z0 + .018, '#6d5236', r=0); [b.box(c, X0 + .045, .12 + k * h, Z0 + .018, X1 - .045, .12 + (k + 1) * h - .008, Z0 + .034, r=.002) for k in range(n)]
@thing(2, 1)
def shop_shelf(b):
    """the wall of shoes: one of each on glowing shelves, the boxes underneath"""
    X0, X1 = .04, 1.96; rack(b, X0, X1, .06, 2.02); headboard(b, X0 + .06, X1 - .06, 2.06, 2.34, .13, 'CLIMBING SHOES', INK); [b.box('paint', x, 1.98, .075, x + .03, 2.1, .095, BLACK) for x in (.3, 1.67)]
    q = [(RUST, CREAM), (TEAL, GOLD), ('#d0568a', INK), (NAVY, SKY), (GOLD, INK), (SAGE, CREAM), (PLUM, GOLD), (BRICK, INK), (SKY, WHITE), (INK, RUST), ('#e8dcc4', TEAL), (RUST, INK)]
    for j, y in enumerate((.86, 1.16, 1.46, 1.76)):
        b.box('oak', X0 + .05, y, .09, X1 - .05, y + .022, .4, r=.003); b.tube('glow', [(X0 + .08, y - .004, .38), (X1 - .08, y - .004, .38)], .0035, n=4)
        for i in range(5):
            x = .3 + i * .35; c = q[(j * 5 + i * 3) % 12]; pair(b, x, y + .022, .25, .55 + .05 * (i % 2), *c, gap=.055, laces=(i + j) % 3 == 0) if i % 2 == j % 2 or not b.far else shoe(b, x, y + .022, .25, .6, *c)
            if not b.far: ticket(b, x, y + .011, .4015, ['89', '110', '125', '75'][(i + j) % 4])
    b.box('oak', X0 + .02, .0, .06, X1 - .02, .05, .52, r=.004); b.box('oak', X0 + .02, .56, .06, X1 - .02, .59, .54, r=.005); [b.box('oak', x, .05, .06, x + .025, .56, .52, r=.003, along='y') for x in (X0 + .02, .99, X1 - .045)]
    r = np.random.default_rng(2); k = 0
    for i in range(6):
        x = .23 + i * .306 + (.01 if i > 2 else 0)
        for j in range(4 if i % 3 else 3): shoebox(b, x, .052 + j * .118, .35, [RUST, CREAM, TEAL, '#e8dcc4', GOLD, INK][(i * 2 + j * 3) % 6], k, w=.285); k += 1
def harness(b, x, y, z, c, c2, yaw=0):
    """hanging from a peg by its back: a padded belt, two leg loops, gear loops and a belay loop"""
    with b.at(x, y, z, yaw=yaw, pitch=.32):
        a = np.arange(26) / 26 * 6.283; belt = np.stack([.125 * np.sin(a), -.03 - .045 * (1 - np.cos(a)) * .5, .085 - .085 * np.cos(a)], 1); b.tube('canvas', belt, .001, c, flat=(.062, .015), up=(0, 0, 1) if False else (0, 1, 0), smooth=1, closed=True); None if b.far else b.tube('canvas', belt * (1.05, 1, 1.05) + (0, 0, -.004), .001, c2, flat=(.022, .004), smooth=1, closed=True)
        for s in (-1, 1):
            leg = np.stack([s * .066 + .062 * np.sin(a), -.27 - .028 * np.cos(a * 1), .085 - .066 * np.cos(a)], 1); b.tube('canvas', leg, .001, c, flat=(.05, .013), smooth=1, closed=True); b.tube('canvas', [(s * .06, -.06, .005), (s * .066, -.15, .0), (s * .066, -.25, .015)], .001, c2, flat=(.014, .002), up=(0, 0, 1), smooth=3); b.tube('canvas', [(s * .012, -.08, .172), (s * .03, -.17, .175), (s * .05, -.27, .152)], .001, c2, flat=(.02, .004), up=(0, 0, 1), smooth=3)
            if not b.far: b.tube('plastic', [(s * .105, -.055, .13), (s * .15, -.115, .125), (s * .15, -.12, .06), (s * .112, -.05, .045)], .0035, c2, n=6, smooth=4); b.box('metal', s * .05 - .014, -.075, .163, s * .05 + .014, -.045, .17, STEEL, r=.002)
        b.tube('canvas', [(0, -.075, .176), (.012, -.13, .185), (0, -.19, .182), (-.012, -.13, .185)], .001, RUST, flat=(.017, .005), up=(0, 0, 1), smooth=4, closed=True)
@thing(2, 1)
def shop_harness(b):
    """harnesses, quickdraws and karabiners on pegs, helmets and ropes below"""
    X0, X1 = .04, 1.96; rack(b, X0, X1, .06, 1.86); headboard(b, X0 + .06, X1 - .06, 1.9, 2.14, .13, 'HARNESSES & ROPES', RUST); peg = lambda x, y, d=.14: b.rod('chrome', (x, y, .09), (x, y + .008, .09 + d), .004, STEEL, n=7)
    for i in range(5): x = .28 + i * .36; peg(x, 1.75, .1); harness(b, x, 1.755, .115, [RUST, TEAL, INK, GOLD, NAVY][i], [CREAM, GOLD, RUST, INK, SKY][i]); ticket(b, x, 1.785, .1, ['55', '68', '79'][i % 3]) if not b.far else None
    for i in range(12 if not b.far else 5): x = .2 + i * .146 * (1 if not b.far else 2.6); peg(x, 1.32, .07); draw(b, x, 1.322, .13, HUES[i % 8], STEEL if i % 3 else GOLD, STEEL, yaw=.9)
    b.box('oak', X0 + .04, .86, .09, X1 - .04, .885, .42, r=.004); [helmet(b, .32 + i * .34, .888, .26, [RUST, SKY, WHITE, GOLD, SAGE][i], .3 - .15 * i) for i in range(5)]
    b.box('oak', X0 + .02, 0, .06, X1 - .02, .05, .6, r=.004); b.box('oak', X0 + .02, .44, .06, X1 - .02, .465, .6, r=.004); [b.box('oak', x, .05, .06, x + .025, .44, .58, r=.003, along='y') for x in (X0 + .02, .66, 1.3, X1 - .045)]
    for i in range(3): x = .37 + i * .64; [rope(b, x, .052 + k * .03, .34, HUES[(i * 2 + k) % 8], CREAM if k % 2 else INK, .2, yaw=k) for k in range(3)]; rope(b, x, .466, .34, HUES[(i * 3 + 1) % 8], GOLD if i % 2 else CREAM, .19)
def chalkbag(b, x, y, z, c, c2):
    with b.at(x, y, z):
        b.lathe('canvas', [(0, -.155), (.045, -.155), (.055, -.145), (.058, -.08), (.06, -.02)], c, 20); b.lathe('fleece', [(.061, -.022), (.066, -.008), (.06, .006), (.05, .004), (.048, -.03), (0, -.035)], c2, 20)
        if not b.far: b.wrap('bagband', .0588, .03, words('GRIP', CREAM, None, tall=.9), 1.4, dots=380, mat='sticker', n=8) if False else None; b.tube('canvas', [(-.04, 0, -.04), (-.02, .05, -.055), (.02, .05, -.055), (.04, 0, -.04)], .003, INK, n=5, smooth=4); b.box('canvas', -.03, -.12, .054, .03, -.07, .062, light(c) * .7, r=.004)
@thing(2, 1)
def shop_chalk(b):
    """chalk bags on pegs, blocks and tubs of chalk, tape, brushes, balm"""
    X0, X1 = .04, 1.96; rack(b, X0, X1, .06, 1.66); headboard(b, .5, X1 - .5, 1.7, 1.9, .13, 'CHALK & BITS', TEAL); b.box('oak', X0, 1.66, .05, X1, 1.685, .26, r=.004); pot(b, .22, 1.685, .15, .3, near=2200, far=250); [tub2(b, 1.66 + .13 * k, 1.685, .15, .055, .16, [GOLD, RUST][k], 'chalk') for k in range(2)]
    for j in range(2):
        for i in range(6): x = .27 + i * .292; y = 1.52 - j * .27; b.rod('chrome', (x, y + .05, .09), (x, y + .055, .17), .004, STEEL, n=7); chalkbag(b, x, y, .19, HUES[(i * 3 + j * 5) % 8], [CREAM, INK, GOLD][(i + j) % 3])
    for y in (.88, .6): b.box('oak', X0 + .04, y, .09, X1 - .04, y + .022, .42, r=.004)
    for i in range(7): x = .22 + i * .1; [b.box('card', x - .043, .902 + k * .05, .2, x + .043, .95 + k * .05, .3, [WHITE, SKY, WHITE][k % 3], r=.004) for k in range(3 - i % 2)]
    b.sign('blockc', .6, .07, words('PURE CHALK BLOCKS', TEAL, None, tall=.7), dots=360, mat='sticker', at=(.52, .925, .3006)) if False else None
    for i in range(5): tub2(b, 1.04 + i * .125, .902, .27, .052, .13, [RUST, TEAL, GOLD, NAVY, SAGE][i], 'chalk')
    [tape(b, 1.72 + .09 * (k % 2), .902 + .027 * (k // 2), .28, [WHITE, SKY, RUST, INK][k % 4]) for k in range(8)]
    tubbox(b, .3, .622, .27, .3, .2, .1, CREAM) if False else None; [brush(b, .16 + .035 * k, .625, .28, .05 * (k % 3 - 1), HUES[k % 8]) for k in range(13)]; [b.lathe if False else tin(b, .74 + .075 * (i % 4), .622 + .026 * (i // 4), .3 - .0 * i, HUES[i % 3]) for i in range(12)]; [bottle(b, 1.12 + .095 * k, .622, .28, HUES[(k * 3) % 8], .22, .036) for k in range(8)]
    for i in range(5): x = .24 + i * .38; tubbox2(b, x, .1, .3, .34, .32, .26, [RUST, TEAL, GOLD, CREAM, NAVY][i], ['TAPE', 'BRUSHES', 'BALLS', 'BANDS', 'SALE'][i], i)
    b.box('oak', X0 + .02, 0, .06, X1 - .02, .1, .5, r=.004); b.box('oak', X0 + .02, .46, .06, X1 - .02, .485, .48, r=.004); [b.box('oak', x, .1, .06, x + .025, .46, .46, r=.003, along='y') for x in (X0 + .02, X1 - .045)]
def tub2(b, x, y, z, r, h, c, t):
    with b.at(x, y, z): b.lathe('plastic', [(0, 0), (r * .96, 0), (r, .005), (r, h * .84), (0, h * .84)], c, 24); b.lathe('plastic', [(r * 1.04, h * .82), (r * 1.04, h * .98), (r * .98, h), (0, h)], WHITE, 24); b.wrap('tubw', r * 1.004, h * .5, lambda d, w, q, im: (d.rectangle((0, 0, w, q), fill=CREAM), d.text((w / 2, q * .4), 'LOOSE', font=FONT('Black', q * .3), fill=INK, anchor='mm'), d.text((w / 2, q * .72), 'CHALK', font=FONT('Black', q * .3), fill=RUST, anchor='mm')), 2.4, dots=520, mat='sticker', n=10) if False else None
    with b.at(x, y + h * .17, z): b.wrap('tubw', r * 1.004, h * .5, chalklabel, 2.4, dots=520, mat='sticker', n=10)
def chalklabel(d, w, h, im): d.rectangle((0, 0, w, h), fill=CREAM); d.text((w / 2, h * .32), 'LOOSE', font=FONT('Black', h * .34), fill=INK, anchor='mm'); d.text((w / 2, h * .68), 'CHALK', font=FONT('Black', h * .34), fill=RUST, anchor='mm')
def tin(b, x, y, z, c):
    with b.at(x, y, z): b.lathe('metal', [(0, 0), (.031, 0), (.032, .003), (.032, .02), (.03, .024), (0, .024)], light(c), 20)
def tubbox2(b, x, y, z, w, d, h, c, t, k): b.box('card', x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, c, r=.004); b.box('rubber', x - .045, y + h * .76, z + d / 2 - .002, x + .045, y + h * .86, z + d / 2 + .0008, '#1c1d1f', r=0); b.sign('tb' + t, w * .6, .07, words(t, INK, CREAM, fit=.84, tall=.66, round=.1), dots=420, mat='sticker', at=(x, y + h * .4, z + d / 2 + .001)); b.box('card', x - w / 2 - .003, y + h - .03, z - d / 2 - .003, x + w / 2 + .003, y + h + .004, z + d / 2 + .003, light(c) * .85, r=.002) if False else None
def logo(k):
    def f(d, w, h, im):
        c = [CREAM, INK, GOLD][k]
        if k == 0: d.polygon([(w * .06, h * .74), (w * .36, h * .24), (w * .52, h * .5), (w * .66, h * .34), (w * .94, h * .74)], fill=c)
        elif k == 1: [d.arc((w * (.12 + .1 * q), h * (.12 + .1 * q), w * (.88 - .1 * q), h * (.88 - .1 * q)), 20 + 40 * q, 330 - 25 * q, fill=c, width=int(w * .045)) for q in range(4)]
        else: d.text((w / 2, h * .42), 'SEND', font=FONT('Black', h * .3), fill=c, anchor='mm'); d.text((w / 2, h * .68), 'IT.', font=FONT('Black', h * .3), fill=c, anchor='mm')
    return f
@thing(2, 1)
def shop_clothes(b):
    """a rail of tees and hoodies, folded piles underneath, one of each facing out"""
    X0, X1 = .1, 1.9; Y = 1.62
    for x in (X0, X1): [b.bar('oak', (x, .0, .4 + s * .3), (x, 1.94, .4 + s * .03), .035, .045, r=.004) for s in (-1, 1)]; b.box('oak', x - .018, .36, .2, x + .018, .4, .6, r=.004); b.box('oak', x - .02, 1.86, .36, x + .02, 1.98, .44, r=.004)
    b.rod('metal', (X0 - .03, Y, .4), (X1 + .03, Y, .4), .0135, BRASS, n=14); headboard(b, X0 + .02, X1 - .02, 1.76, 1.98, .42, 'GYM KIT', TEAL); b.box('oak', X0 - .02, .4, .16, X1 + .02, .43, .66, r=.006)
    cs = [RUST, CREAM, TEAL, INK, GOLD, SAGE, NAVY, '#d9c9ad', BRICK, SKY, PLUM, CREAM, TEAL]; n = 13 if not b.far else 8
    for i in range(n): x = .27 + i * (1.46 / (n - 1)); tee(b, x, Y + .002, .4, cs[i], math.pi / 2 - .12 + .03 * (i % 3), hood=i % 4 == 2, art=(f'logo{i % 3}', logo(i % 3)) if i == n - 1 else None, k=.96)
    for i in range(5): x = .3 + i * .35; [folded(b, x, .43 + k * .036, .42, cs[(i * 3 + k * 2) % 13], .28, .3) for k in range(4 - i % 2)]
    pair(b, .5, .0, .42, .2, GOLD, INK) if False else None; b.box('oak', X0 + .02, .1, .2, X1 - .02, .125, .6, r=.004); [shoebox(b, .32 + i * .34, .125, .4, [CREAM, RUST, TEAL, GOLD, NAVY][i], i, h=.12) for i in range(5)]; [b.box('oak', x - .018, .1, .22, x + .018, .14, .58) for x in (X0, X1)]
@thing(2, 2)
def shop_counter(b):
    """a glass case of shiny things under an oak top, a till, bags with rope handles"""
    X0, X1, Z0, Z1 = .02, 1.98, .92, 1.78
    b.box('paint', X0 + .08, 0, Z0 + .06, X1 - .08, .09, Z1 - .08, BLACK); b.box('paint', X0 + .02, .09, Z0 + .02, X1 - .02, .52, Z1 - .04, light(TEAL) * .7, r=.003); battens(b, X0 + .02, X1 - .02, .09, .515, Z1 - .042, .045, 'paint', TEAL, .02); b.box('oak', X0 + .01, .515, Z0 + .01, X1 - .01, .545, Z1 - .01, r=.004); b.box('oak', X0, .985, Z0 - .02, X1, 1.03, Z1 + .02, r=.01, seg=2)
    for x in (X0 + .02, .985, X1 - .05): [b.box('oak', x, .545, z, x + .03, .985, z + .03, r=.003, along='y') for z in ((Z1 - .05, Z0 + .02) if x != .985 else (Z0 + .02,))]
    b.box('oak', X0 + .02, .545, Z0 + .02, X1 - .02, .985, Z0 + .035, r=0); b.box('glass', X0 + .05, .55, Z1 - .034, X1 - .05, .98, Z1 - .028, r=0, cell=3); [b.box('glass', x, .55, Z0 + .05, x + .005, .98, Z1 - .05, r=0, cell=3) for x in (X0 + .026, X1 - .031)]; b.box('glass', X0 + .05, .765, Z0 + .12, X1 - .05, .771, Z1 - .08, r=0, cell=3); b.tube('glow', [(X0 + .06, .978, Z1 - .06), (X1 - .06, .978, Z1 - .06)], .004, n=4)
    for i in range(12 if not b.far else 5):
        with b.at(.16 + i * .15 * (1 if not b.far else 2.6), .548, 1.5 + .06 * (i % 2), pitch=-math.pi / 2, yaw=.0): krab(b, 0, .05, .006, 0, [STEEL, GOLD, RUST, SKY, TEAL][i % 5])
    [pair(b, .3 + .46 * i, .771, 1.42, .5, *[(RUST, INK), (GOLD, TEAL), (NAVY, CREAM), ('#d0568a', GOLD)][i]) for i in range(4)]
    till(b, 1.42, 1.03, 1.18); terminal(b, 1.14, 1.03, 1.6, .15); jar(b, .16, 1.03, 1.62, .055, .15, RUST, fill=True); jar(b, .3, 1.03, 1.64, .05, .12, SKY, fill=True); pot(b, 1.8, 1.03, 1.55, .26, near=2200, far=260)
    for x, c in ((.42, CREAM), (.66, RUST)):
        b.box('card', x - .1, 1.03, 1.18, x + .1, 1.29, 1.29, c, r=.002); b.sign('bag' + ('A' if c == CREAM else 'B'), .14, .14, logo(1 if c == CREAM else 0), dots=460, mat='sticker', at=(x, 1.15, 1.2912)); None if b.far else [b.tube('canvas', [(x - .045, 1.285, z), (x - .035, 1.35, z), (x, 1.375, z), (x + .035, 1.35, z), (x + .045, 1.285, z)], .0035, INK, n=5, smooth=4) for z in (1.185, 1.285)]
    with b.at(.8, 1.03, 1.62): [b.box('card', -.1 + k * .055, 0, -.05, -.05 + k * .055, .012, .05, HUES[k], r=.001) for k in range(4)]
    b.sign('ask', .3, .07, words('ASK US ANYTHING', INK, None, tall=.7), dots=420, mat='sticker', at=(1.0, 1.0075, Z1 + .0206)) if False else None
def hammer(b, x, y, z):
    with b.at(x, y, z, yaw=.7): b.tube('oak', [(-.13, 0, 0), (0, 0, 0), (.13, .004, 0)], [.014, .011, .0125], n=10, smooth=4); b.rod('metal', (.135, .006, -.045), (.135, .006, .03), .014, '#7d8288', n=14, bev=.003); b.box('metal', .125, -.007, .03, .145, .018, .075, '#7d8288', r=.004)
def vice(b, x, y, z):
    C = '#2f5f7a'
    with b.at(x, y, z, yaw=-.4):
        b.lathe('paint', [(0, 0), (.075, 0), (.078, .012), (.05, .03), (.045, .055), (0, .055)], C, 26); b.box('paint', -.045, .05, -.1, .045, .1, .06, C, r=.012, seg=2); b.box('metal', -.03, .062, .05, .03, .09, .17, '#8d9298', r=.004); [(b.box('paint', -.06, .085, q - .02, .06, .155, q + .02, C, r=.008), b.box('metal', -.062, .125, q + s * .018 - .005, .062, .158, q + s * .018 + .005, STEEL, r=.002)) for q, s in ((-.02, 1), (.075, -1))]; b.rod('metal', (0, .076, .17), (0, .076, .21), .013, STEEL, n=12); b.rod('metal', (-.085, .076, .205), (.085, .076, .205), .006, STEEL, n=9); [b.rod('metal', (s * .085, .076, .205), (s * .094, .076, .205), .01, STEEL, n=10) for s in (-1, 1)]
@thing(2, 1)
def resole(b):
    """a cobbler's bench: tired shoes on the shelf, a last, a vice, sheets of rubber, glue, knives"""
    X0, X1, Z0, Z1 = .06, 1.94, .14, .82
    for x in (X0 + .02, X1 - .1): [b.box('oak', x, 0, z, x + .08, .8, z + .08, '#e6d2ba', r=.006, along='y') for z in (Z0, Z1 - .1)]; b.box('oak', x + .02, .2, Z0 + .08, x + .06, .27, Z1 - .1, '#e6d2ba')
    b.box('oak', X0, .8, Z0 - .02, X1, .865, Z1, '#efdcc4', r=.01, seg=2); b.box('oak', X0 + .06, .27, Z0 + .02, X1 - .06, .295, Z1 - .04, r=.004); b.board(X0, .865, .08, X1, 1.86, .1) if False else b.box('maple', X0, .86, .08, X1, 1.86, .1, r=.003)
    headboard(b, .3, 1.7, 1.61, 1.8, .118, 'SHOE HOSPITAL', RUST); [b.box('oak', X0 + .03, y, .1, X1 - .03, y + .022, .32, r=.004) for y in (1.18, )]; q = [(RUST, CREAM), (TEAL, INK), (NAVY, GOLD), (GOLD, INK), (PLUM, CREAM)]
    [pair(b, .26 + .3 * i, 1.202, .215, .15 - .1 * i, *q[i % 5]) for i in range(6)]; [b.sign('tag', .035, .05, words('RX', RUST, CREAM, fit=.7, tall=.5), dots=500, mat='sticker', at=(.26 + .3 * i, 1.195, .3212)) for i in range(6)] if not b.far else None
    for k, (x, l) in enumerate(((.3, .2), (.4, .24), (.5, .18), (1.45, .22), (1.56, .26), (1.68, .2))): b.rod('oak', (x, 1.5, .115), (x, 1.5 - l * .5, .115), .013, [RUST, '#b98d5c', INK][k % 3], n=10, bev=.003); b.box('metal', x - .009, 1.5 - l, .112, x + .009, 1.5 - l * .5, .117, STEEL, r=.001)
    if not b.far: b.scan('cross_pein_hammer', 1.02, 1.43, .12, wide=None, high=None, k=.0) if False else None
    # on the bench: a last with a shoe on it, a vice, rubber, glue
    b.rod('metal', (.96, .865, .5), (.96, .885, .5), .07, '#3a3d42', n=24); b.rod('metal', (.96, .88, .5), (.96, 1.06, .5), .016, '#5c6066', n=12); shoe(b, .96, 1.16, .5, .5, RUST, INK, 1, roll=math.pi) if True else None
    vice(b, 1.68, .865, .62); [b.box('rubber', .16, .865 + k * .006, .3, .52, .87 + k * .006, .6, ['#2a2b2e', '#33353a'][k % 2], r=.001) for k in range(4)]; hammer(b, 1.28, .88, .62) ; [tub2(b, .62 + .1 * k, .865, .3, .042, .1, [GOLD, TEAL][k], 'glue') for k in range(2)]; tape(b, 1.3, .865, .3, INK); mug(b, 1.46, .865, .32, CREAM, 2)
    [shoebox(b, .36 + .36 * (k % 3), .296 + .118 * (k // 3), .5, [CREAM, RUST, TEAL, GOLD, NAVY][k], k) for k in range(5)]; pair(b, 1.5, .296, .5, .3, SAGE, INK)
    b.tube('metal', [(.62, .865, .22), (.62, 1.1, .2), (.72, 1.3, .3), (.8, 1.26, .42)], .008, BLACK, n=8); lampcap(b, .8, 1.26, .42)

# ---------------------------------------------------------------- training
def gymmat(b, x0, z0, x1, z1, h=.055, c=TEAL, seams=0):
    """vinyl over foam: soft corners, a stitched edge, a grippy underside"""
    b.box('hide', x0, .002, z0, x1, h, z1, c, r=min(.02, h * .4), seg=3 if not b.far else 1, cell=.3)
    if b.far: return
    e = .012; [b.tube('canvas', [(x0 + e, h * .5, z), (x1 - e, h * .5, z)], .0035, light(c) * .6, n=5, smooth=1) for z in (z0 + .0005, z1 - .0005)]; [b.tube('canvas', [(x, h * .5, z0 + e), (x, h * .5, z1 - e)], .0035, light(c) * .6, n=5, smooth=1) for x in (x0 + .0005, x1 - .0005)]
def beamframe(b, xs, z, H, foot=.95, back=.38, c='oak'):
    for x in xs:
        b.box(c, x - .055, 0, z - .055, x + .055, H, z + .055, r=.007, along='y'); b.box(c, x - .055, 0, z - back, x + .055, .1, z + foot, r=.007); b.bar(c, (x, .1, z + .52), (x, .72, z + .03), .075, .075, r=.005); b.bar(c, (x, .1, z - back + .06), (x, .45, z - .03), .07, .07, r=.005) if back > .2 else None
        s = -1 if x > 1 else 1; [screw(b, x + dx, y, z + .055, .011, '#4a4d52') for dx in (-.025, .025) for y in (.05, H - .08)]; b.box('metal', x - .062, .0, z - .062, x + .062, .16, z + .062, '#2b2e33', r=.003)
@thing(2, 2)
def fingerboard(b):
    """a timber frame, a proper wooden hangboard with rounded pockets and edges, a clock"""
    beamframe(b, (.07, 1.93), .58, 2.82, foot=1.2, back=.42); b.box('oak', 0, 2.72, .52, 2, 2.86, .64, r=.008); b.board(.13, 2.0, .575, 1.87, 2.6, .605); b.box('oak', .12, 1.92, .55, 1.88, 2.0, .62, r=.005)
    # the board: a rounded body with slots cut as dark, lipped recesses
    X0, X1, Y0, Y1, Z0, Z1 = .36, 1.64, 2.06, 2.36, .605, .735; b.box('oak', X0, Y0, Z0, X1, Y1, Z0 + .055, '#f1dcb8', r=.014, seg=3, along='x')
    for y, d in ((Y0, .13), (Y0 + .105, .105), (Y0 + .21, .13)): b.box('oak', X0, y, Z0 + .03, X1, y + .034 if y < Y0 + .2 else Y1, Z0 + d - .0 if d < .13 else Z1, '#f1dcb8', r=.013, seg=4 if not b.far else 1, along='x')
    for y in (Y0 + .034, Y0 + .139): [b.box('oak', x - .012, y, Z0 + .04, x + .012, y + .072, Z0 + .1, '#f1dcb8', r=.006, seg=2, along='y') for x in (X0 + .012, .58, .8, 1.0, 1.2, 1.42, X1 - .012)]
    [b.skin('oak', lambda t, a: np.stack([x + .085 * np.cos(a) * t, np.full_like(t * a, Y1 - .004) + .034 * np.sqrt(np.clip(1 - t * t, 0, 1)), Z0 + .066 + .06 * np.sin(a) * t], -1), (0, 1, 7), (0, 6.283, 22), '#f1dcb8', mid=(x, 0, .67)) for x in (.52, 1.48)]
    b.box('plastic', .84, 2.46, .604, 1.16, 2.58, .625, BLACK, r=.006); b.sign('timer', .29, .095, words('00:07', '#ff6a3a', '#140b08', fit=.8, tall=.86), dots=480, mat='screen', at=(1, 2.52, .6256)); b.sign('hangs', .3, .2, lambda d, w, h, im: (d.rectangle((0, 0, w, h), fill=CREAM), d.text((w * .5, h * .2), 'HANG 7', font=FONT('Black', h * .2), fill=RUST, anchor='mm'), d.text((w * .5, h * .5), 'REST 3', font=FONT('Black', h * .2), fill=TEAL, anchor='mm'), d.text((w * .5, h * .8), 'SIX TIMES', font=FONT('Black', h * .15), fill=INK, anchor='mm')), dots=380, at=(1.6, 2.5, .6058))
    gymmat(b, .3, .72, 1.7, 1.9, .06, NAVY); b.rod('metal', (.125, 1.5, .64), (.125, 1.5, .7), .005, STEEL, n=7); brush(b, .22, .0, .75, 0, GOLD) if False else None; chalkbag(b, 1.86, 1.35, .68, RUST, CREAM); b.rod('metal', (1.86, 1.4, .63), (1.86, 1.4, .66), .005, STEEL, n=7)
@thing(3, 2)
def pullup(b):
    """bolted steel uprights, a knurled bar, wooden rings on straps, rubber floor"""
    X0, X1, Z, Y = .12, 2.88, .95, 2.35
    for x in (X0, X1):
        b.box('paint', x - .04, 0, Z - .04, x + .04, 2.46, Z + .04, '#24272c', r=.005); b.box('paint', x - .04, 0, .36, x + .04, .06, 1.74, '#24272c', r=.005); [b.bar('paint', (x, .06, Z + s * .5), (x, .62, Z + s * .03), .05, .05, '#24272c', r=.004) for s in (-1, 1)]
        if not b.far: s = 1 if x < 1.5 else -1; [b.rod('rubber', (x - .0405, y, Z), (x + .0405, y, Z), .011, '#0c0d0e', n=9) for y in np.arange(.75, 2.3, .1)]; [b.rod('metal', (x + s * .035, Y + dy, Z + dz), (x + s * .055, Y + dy, Z + dz), .009, STEEL, n=6) for dy, dz in ((-.05, -.025), (-.05, .025), (.05, -.025), (.05, .025))]; b.box('metal', x + s * .03, Y - .075, Z - .045, x + s * .046, Y + .075, Z + .045, '#3a3e44', r=.002)
    b.rod('metal', (X0, Y, Z), (X1, Y, Z), .0165, '#b9bdc2', n=16); [b.rod('rubber', (x - .16, Y, Z), (x + .16, Y, Z), .0178, '#6f7378', n=16) for x in (.75, 2.25)]; b.box('paint', X0 + .04, 2.4, Z - .02, X1 - .04, 2.44, Z + .02, '#24272c', r=.004); b.sign('rig', .7, .1, words('UP YOU GO', CREAM, RUST, fit=.8, tall=.7, round=.1), dots=420, at=(1.5, 2.42, Z + .026)); b.box('paint', 1.14, 2.365, Z + .0, 1.86, 2.475, Z + .025, RUST, r=.004)
    for x in (1.3, 1.7): b.tube('canvas', [(x - .001, Y + .018, Z), (x, Y - .1, Z), (x, 1.87, Z)], .001, INK, flat=(.028, .003), up=(0, 0, 1), smooth=1); a = np.arange(30) / 30 * 6.283; b.tube('maple', np.stack([np.full(30, x), 1.76 + .105 * np.cos(a), Z + .105 * np.sin(a)], 1) if False else np.stack([x + .105 * np.sin(a), 1.76 + .105 * np.cos(a), np.full(30, Z)], 1), .0145, n=11, smooth=1, closed=True); b.box('metal', x - .018, 1.95, Z - .006, x + .018, 1.985, Z + .006, STEEL, r=.002)
    b.box('rubber', .25, 0, .4, 2.75, .018, 1.72, '#2a2c2f', r=.004); 
    if not b.far: rr = np.random.default_rng(3); P = rr.uniform((.27, .42), (2.73, 1.7), (260, 2)); [b.box('rubber', x, .018, z, x + .007, .0186, z + .006, [RUST, SKY, '#8b8e92'][k % 3], r=0, cell=1, skip='-y') for k, (x, z) in enumerate(P)]
def dumbbell(b, x, y, z, k):
    r = .034 + .005 * k; L = .055 + .004 * k
    b.rod('metal', (x, y, z - .07), (x, y, z + .07), .0135, STEEL, n=12)
    for s in (-1, 1): b.rod('rubber', (x, y, z + s * .062), (x, y, z + s * (.062 + L)), r, '#2b2d31', n=8, bev=.007); b.rod('metal', (x, y, z + s * (.062 + L)), (x, y, z + s * (.063 + L)), r * .55, [RUST, GOLD, TEAL, SKY, STEEL][k % 5], n=16)
@thing(3, 2)
def weights(b):
    """a bench, two tiers of dumbbells, kettlebells, plates and a rubber floor"""
    x0, x1 = 2.19, 2.51; F = '#26292e'
    b.cushion('hide', x0, .375, .28, x1, .465, 1.34, '#2d2a2a', puff=.008, r=.028, n=8, creases=.0015, piping=RUST); m = (x0 + x1) / 2; b.box('paint', m - .03, .32, .34, m + .03, .378, 1.28, F, r=.004)
    for z in (.42, 1.2): b.box('paint', m - .03, .05, z - .03, m + .03, .33, z + .03, F, r=.004); b.box('paint', m - .24, 0, z - .03, m + .24, .055, z + .03, F, r=.005); [b.box('rubber', m + s * .24 - .012, 0, z - .034, m + s * .24 + .012, .06, z + .034, '#111', r=.004) for s in (-1, 1)]
    X0, X1 = .14, 1.58
    for x in (X0, X1): b.bar('paint', (x, .0, .52), (x, .9, .16), .05, .06, F); b.box('paint', x - .025, 0, .12, x + .025, .05, .72, F, r=.004)
    for y, z, n, k0 in ((.36, .42, 7, 3), (.74, .25, 8, 0)):
        [b.bar('paint', (X0, y + dy, z + dz), (X1, y + dy, z + dz), .035, .012, F) for dz, dy in ((-.075, .018), (.075, -.004))]; [dumbbell(b, X0 + .1 + i * (X1 - X0 - .2) / (n - 1), y + .055, z, min(5, k0 + i // 2)) for i in range(n)]
    b.box('rubber', .05, 0, .8, 1.55, .02, 1.92, '#2a2c2f', r=.004); [kettle(b, x, .02, z, .8 + .09 * k, [GOLD, SKY, RUST][k]) for k, (x, z) in enumerate(((.2, 1.16), (.22, .93), (1.4, .95)))]
    for k, (r, c) in enumerate(((.17, RUST), (.15, SKY), (.12, GOLD))): b.lathe if False else plate2(b, 1.72 + .05 * k, r, .62 - .0 * k, r, c)
def plate2(b, x, y, z, r, c): b.rod('rubber', (x, y, z), (x + .035, y, z), r, c, n=34, bev=.008); b.rod('metal', (x - .001, y, z), (x + .036, y, z), r * .28, STEEL, n=20); b.rod('rubber', (x - .002, y, z), (x + .037, y, z), .02, '#101112', n=14)
def kettle(b, x, y, z, k, c):
    with b.at(x, y, z, k=k): b.lathe('metal', [(0, 0), (.06, 0), (.085, .02), (.097, .07), (.088, .125), (.05, .16), (0, .168)], '#33363b', 26); b.tube('metal', [(-.052, .14, 0), (-.066, .2, 0), (-.045, .235, 0), (.045, .235, 0), (.066, .2, 0), (.052, .14, 0)], .0145, '#3d4046', n=11, smooth=5); a = np.arange(26) / 26 * 6.283; b.tube('paint', np.stack([.0885 * np.cos(a), np.full(26, .125), .0885 * np.sin(a)], 1), .004, c, n=6, smooth=1, closed=True)
@thing(2, 2)
def stretch_mat(b):
    gymmat(b, .06, .36, .93, 1.86, .035, SAGE); gymmat(b, 1.07, .36, 1.94, 1.86, .035, RUST)
    # a rolled mat, a foam roller, blocks and a band
    a = np.linspace(0, 6.283 * 3.2, 70); r = .028 + a * .0024; b.tube if False else None; S = np.stack([np.stack([np.full(70, x), .075 + r * np.sin(a), .16 + r * np.cos(a)], 1) for x in (.14, .76)]); b.sheet('hide', S, NAVY, mid=(.45, .075, .16)); b.sheet('hide', S * (1, 1, 1) + 0, NAVY, flip=True); [b.tube('canvas', np.stack([np.full(24, x), .075 + .078 * np.sin(q), .16 + .078 * np.cos(q)], 1), .001, INK, flat=(.02, .003), up=(1, 0, 0), smooth=1, closed=True) for x in (.28, .62) for q in [np.arange(24) / 24 * 6.283]]
    if not b.far: [b.add('hide', np.vstack([np.stack([np.full(70, x), .075 + r * np.sin(a), .16 + r * np.cos(a)], 1), np.stack([np.full(70, x), .075 + (r - .007) * np.sin(a), .16 + (r - .007) * np.cos(a)], 1)]), [(s, 0, 0)] * 140, [t for k in range(69) for t in (((k, k + 1, k + 70), (k + 1, k + 71, k + 70)) if s > 0 else ((k + 1, k, k + 70), (k + 71, k + 1, k + 70)))], np.zeros((140, 2)), SKY) for x, s in ((.7601, 1), (.1399, -1))]
    b.rod('rubber', (1.1, .072, .16), (1.5, .072, .16), .07, GOLD, n=28, bev=.006); [b.rod('rubber', (1.13 + k * .058, .072, .16), (1.165 + k * .058, .072, .16), .074, GOLD, n=28, bev=.003) for k in range(6)] if not b.far else None; b.rod('rubber', (1.099, .072, .16), (1.501, .072, .16), .04, '#1b1c1e', n=20); [b.box('cork', 1.62 + .0 * k, .002 + .078 * k, .08, 1.86, .078 + .078 * k, .22, r=.008) for k in range(2)]
    bottle(b, 1.0, 0, .24, SKY, .24)
@thing(6, 2)
def slackline(b):
    """webbing ratcheted between two timber A-frames, over three mats"""
    for x, d in ((.45, -1), (5.55, 1)):
        for z in (.66, 1.34): b.bar('oak', (x + d * .3, 0, z), (x, .49, 1 + (z - 1) * .3), .07, .07, r=.006); b.bar('oak', (x - d * .02, .02, z), (x + d * .0, .49, 1 + (z - 1) * .3), .06, .06, r=.006)
        b.rod('metal', (x, .465, .84), (x, .465, 1.16), .03, '#4a4e54', n=18); b.box('metal', x + d * .15 - .19, 0, .58, x + d * .15 + .19, .014, 1.42, '#5c6066', r=.003); b.bar('canvas', (x + d * .3, .03, 1), (x + d * .03, .47, 1), .04, .006, INK, r=.001); b.box('fleece', x - .055, .44, .93, x + .055, .505, 1.07, INK, r=.02)
    n = 30; X = np.linspace(.45, 5.55, n + 1); Y = .5 - .03 * np.sin((X - .45) / 5.1 * math.pi); b.tube('canvas', np.stack([X, Y - .006, np.ones(n + 1)], 1), .001, RUST, flat=(.05, .005), up=(0, 1, 0), smooth=1); [b.tube('canvas', np.stack([X, Y - .0028, np.full(n + 1, 1 + s * .013)], 1), .001, CREAM, flat=(.006, .002), smooth=1) for s in (-1, 1)] if not b.far else None
    with b.at(5.3, .497, 1): b.box('metal', -.09, -.012, -.035, .09, .004, .035, STEEL, r=.003); b.rod('metal', (0, .005, -.038), (0, .005, .038), .018, '#7d8288', n=14); b.bar('metal', (0, .01, 0), (-.17, .07, 0), .05, .012, '#7d8288', r=.004); b.rod('rubber', (-.17, .07, -.034), (-.17, .07, .034), .014, INK, n=12)
    for k in range(3): gymmat(b, .82 + k * 1.46, .32, .82 + (k + 1) * 1.46 - .02, 1.68, .06, [TEAL, NAVY, TEAL][k])
@thing(3, 2)
def treadwall(b):
    """a climbing wall that rolls: ply slats on a chain in a steel frame, real holds, a mat"""
    H, Z, Y0, Y1 = 3.08, .44, .34, 2.86; F = '#24272c'
    for x in (.14, 2.86):
        b.box('paint', x - .08, 0, .08, x + .08, H, .56, F, r=.01, cell=.3); b.box('metal', x - .1, 0, .02, x + .1, .07, 1.5, '#5c6066', r=.006); b.bar('paint', (x, .07, 1.3), (x, .9, .54), .06, .06, F) ; s = 1 if x > 1 else -1; None if b.far else [b.box('rubber', x + s * .0805 - .001, y, .2, x + s * .0805 + .001, y + .014, .44, '#0d0e10', r=0) for y in np.arange(.5, .9, .035)]
    b.box('paint', .22, .06, .1, 2.78, Y0, Z + .14, F, r=.008, cell=.3); b.box('paint', .22, Y1, .1, 2.78, H + .02, Z + .14, RUST, r=.008, cell=.3); b.sign('tread', 1.7, .16, words('NEVER-ENDING WALL', CREAM, None, fit=.92, tall=.8), dots=360, mat='sticker', at=(1.5, (Y1 + H) / 2 + .01, Z + .1412)); b.box('rubber', .22, .3, .1, 2.78, Y1, .2, '#17181b', r=0)
    p = .21; n = int((Y1 - Y0) / p + .5)
    for k in range(n):
        y = Y0 + k * p; b.board(.23, y + .004, Z - .05, 2.77, y + p - .004, Z, cell=.12)
        if not b.far: [(b.rod('metal', (x, y + p / 2, Z - .001), (x, y + p / 2, Z + .0012), .008, '#8c8f93', n=9), b.rod('rubber', (x, y + p / 2, Z), (x, y + p / 2, Z + .0016), .005, '#111', n=7)) for x in np.arange(.4, 2.7, .2)]
    r = np.random.default_rng(12); hues = [RUST, TEAL, GOLD, '#d0568a', SKY, PLUM]; X = (.45, .85, 1.25, 1.65, 2.05, 2.5)
    for k in range(n):
        for i, x in enumerate(X):
            if r.random() < .4: continue
            m = ['jug0', 'edge1', 'pinch0', 'jug2', 'crimp1', 'sloper2', 'pocket1', 'jug1', 'foot0'][r.integers(9)]; b.hold(m, x + r.uniform(-.07, .07), Y0 + (k + .5) * p, Z + .001, hues[r.integers(6)], r.uniform(.85, 1.15), roll=r.uniform(-.6, .6))
    b.box('plastic', .0, 1.2, .36, .055, 1.56, .66, BLACK, r=.01, seg=2) if False else None
    with b.at(.14, 1.38, .59, yaw=.3): b.box('plastic', -.11, -.16, -.02, .11, .16, .02, BLACK, r=.012, seg=2); b.sign('treadui', .18, .2, treadui, dots=560, mat='screen', at=(0, .035, .0206)); [b.rod('gloss', (x, -.115, .02), (x, -.115, .028), .019, c, n=16, bev=.003) for x, c in ((-.05, '#3f8f55'), (.05, '#c23b2e'))]
    gymmat(b, .28, .62, 2.72, 1.94, .07, NAVY)
def treadui(d, w, h, im): d.rectangle((0, 0, w, h), fill='#0f1a1a'); d.text((w / 2, h * .2), '42 m', font=FONT('Black', h * .24), fill='#9ff0c8', anchor='mm'); [d.rectangle((w * (.1 + .1 * k), h * (.85 - .06 * (k * 5 % 7)), w * (.17 + .1 * k), h * .86), fill='#e0a13a') for k in range(8)]
@thing(1, 1)
def send_bell(b):
    """an oak post with a bracket, a brass bell and a rope to ring it with"""
    x, z = .66, .42
    with b.at(x, 0, z): b.lathe('stone', [(0, 0), (.19, 0), (.196, .012), (.196, .05), (.186, .06), (0, .06)], n=36); b.box('oak', -.035, .055, -.035, .035, 2.26, .035, r=.008, seg=2, along='y'); b.box('metal', -.045, .055, -.045, .045, .14, .045, BLACK, r=.003); b.rod('metal', (0, 2.26, 0), (0, 2.275, 0), .034, BRASS, n=16, r1=.02)
    b.box('oak', .26, 2.18, z - .025, x - .03, 2.23, z + .025, r=.006); b.bar('oak', (x - .03, 1.94, z), (.42, 2.18, z), .035, .04, r=.004); b.rod('metal', (.34, 2.18, z), (.34, 2.165, z), .02, BRASS, n=14)
    with b.at(.34, 2.17, z): b.lathe('chrome', [(0, 0), (.028, -.002), (.052, -.014), (.072, -.045), (.08, -.1), (.092, -.155), (.122, -.2), (.134, -.225), (.13, -.234), (.112, -.222), (.082, -.16), (.068, -.06), (0, -.03)], BRASS, 40); a = np.arange(36) / 36 * 6.283; None if b.far else [b.tube('chrome', np.stack([r * np.cos(a), np.full(36, y), r * np.sin(a)], 1), .0025, BRASS, n=6, smooth=1, closed=True) for r, y in ((.0815, -.1), (.0935, -.157))]; b.tube('canvas', [(0, -.05, 0), (.002, -.4, .003), (0, -.74, 0)], .0085, CREAM, n=8, smooth=8); b.skin('chrome', lambda t, q: np.stack([.022 * np.sin(t) * np.cos(q), -.2 + .022 * np.cos(t), .022 * np.sin(t) * np.sin(q)], -1), (0, 3.1416, 8), (0, 6.283, 14), '#8a8d92', around=True); [b.skin('canvas', lambda t, q: np.stack([s * np.sin(t) * np.cos(q), y + s * np.cos(t), s * np.sin(t) * np.sin(q)], -1), (0, 3.1416, 8), (0, 6.283, 14), c, around=True) for y, s, c in ((-.75, .03, RUST), (-.71, .017, CREAM))]
    b.box('oak', .53, 1.32, z + .035, .79, 1.5, z + .05, r=.004); b.sign('ringit', .24, .16, lambda d, w, h, im: (d.rounded_rectangle((0, 0, w - 1, h - 1), h * .08, fill=TEAL), d.text((w / 2, h * .33), 'SENT IT?', font=FONT('Black', h * .27), fill=CREAM, anchor='mm'), d.text((w / 2, h * .69), 'RING IT!', font=FONT('Black', h * .27), fill=GOLD, anchor='mm')), dots=520, at=(.66, 1.41, z + .0508))

# ---------------------------------------------------------------- ropes
@thing(2, 1)
def rope_store(b):
    """harnesses to hire on a steel rail, helmets above, ropes coiled in the cubbies and a log book for checking them"""
    X0, X1 = .04, 1.96; rack(b, X0, X1, .06, 2.0, c='oak'); headboard(b, X0 + .06, X1 - .06, 2.04, 2.3, .13, 'HARNESS HIRE', TEAL); b.box('oak', X0 + .04, 1.74, .09, X1 - .04, 1.765, .44, r=.004)
    [helmet(b, .27 + i * .29, 1.768, .27, [WHITE, RUST, WHITE, TEAL, GOLD, WHITE][i], .35 * math.sin(i * 2.6)) for i in range(6)]
    b.rod('chrome', (X0 + .05, 1.6, .3), (X1 - .05, 1.6, .3), .014, STEEL, n=16); [(b.rod('metal', (x, 1.6, .09), (x, 1.6, .3), .009, BLACK, n=10), b.rod('metal', (x, 1.6, .092), (x, 1.6, .1), .026, BLACK, n=16)) for x in (.18, 1, 1.82)]
    for i in range(8):
        x = .23 + i * .22; c, c2 = [(RUST, CREAM), (TEAL, GOLD), (INK, RUST), (NAVY, SKY), (GOLD, INK), (SAGE, CREAM), (PLUM, GOLD), (BRICK, INK)][i]; b.tube('chrome', [(x, 1.585, .3), (x, 1.612, .31), (x, 1.618, .3), (x, 1.6, .285), (x, 1.56, .3), (x, 1.545, .31)], .0028, STEEL, n=6, smooth=3); harness(b, x, 1.545, .215, c, c2, yaw=.95 + .12 * math.sin(i * 1.9)); ticket(b, x, 1.752, .4415, ['S', 'M', 'L', 'XL'][i % 4], [CREAM, GOLD, SKY, SAGE][i % 4])
    # cubbies of ropes, each with its number
    Y = (.05, .44, .82); b.box('oak', X0 + .02, 0, .06, X1 - .02, .05, .62, r=.004); [b.box('oak', X0 + .02, y - .024, .06, X1 - .02, y, .6, r=.004) for y in Y[1:]]; [b.box('oak', x, .05, .06, x + .025, .8, .58, r=.003, along='y') for x in (X0 + .02, .665, 1.31, X1 - .045)]
    for j in range(2):
        for i in range(3):
            x = .37 + i * .64; [rope(b, x + .01 * k, Y[j] + .002 + k * .03, .33 - .01 * k, HUES[(i * 3 + j * 2 + k * 5) % 8], [CREAM, INK, GOLD][(i + k + j) % 3], .2, yaw=k * 2 + i) for k in range(4 if (i + j) % 2 else 3)]; ticket(b, x, Y[j + 1] - .012, .6015, f'{i + 1 + 3 * j}')
    # the counter: the log, spare krabs in a tray, two belay devices and a pen on a string
    b.box('stone', X0 + .0, .82, .06, X1, .846, .64, r=.006); [rope(b, .34, .848 + k * .03, .34, [SKY, RUST][k], [INK, CREAM][k], .17, yaw=k) for k in range(2)]
    with b.at(1.0, .848, .42, yaw=.12): b.box('hide', -.17, 0, -.12, .17, .012, .12, RUST, r=.004); b.box('card', -.16, .008, -.112, -.004, .02, .112, '#fbf7ec', r=.003); b.box('card', .004, .008, -.112, .16, .02, .112, '#fbf7ec', r=.003); [b.sign('ropelog', .14, .2, ropelog, dots=460, at=(q, .0206, 0), pitch=-math.pi / 2) for q in (-.082, .082)]
    tubbox(b, 1.5, .848, .4, .3, .22, .06, INK); [krab(b, 1.41 + .032 * i, .93, .33 + .03 * (i % 3), .4 * i, [STEEL, GOLD, RUST, STEEL, SKY, STEEL][i], STEEL, pitch=1.2, roll=i) for i in range(6 if not b.far else 2)]; device(b, 1.76, .87, .42, RUST, .5, lay=1); device(b, 1.84, .87, .5, TEAL, -.4, lay=1)
def ropelog(d, w, h, im): d.rectangle((0, 0, w, h), fill='#fbf7ec'); d.text((w * .08, h * .07), 'ROPE CHECKS', font=FONT('Black', h * .062), fill='#c8552b', anchor='lm'); r = np.random.default_rng(4); [(d.line((w * .06, h * (.15 + .065 * k), w * .94, h * (.15 + .065 * k)), fill='#c9c1ae', width=2), d.rectangle((w * .08, h * (.17 + .065 * k), w * (.2 + r.uniform(0, .3)), h * (.187 + .065 * k)), fill='#4b5a73'), d.line((w * .8, h * (.18 + .065 * k), w * .83, h * (.19 + .065 * k), w * .89, h * (.165 + .065 * k)), fill='#2f8a55', width=5)) for k in range(12)]
def device(b, x, y, z, c, yaw=0, lay=0):
    """a tube belay device: two deep slots side by side for the rope, a big eye at one end, a small one at the other, and a wire loop behind that keeps it on the karabiner"""
    with b.at(x, y, z, yaw=yaw, pitch=-math.pi / 2 * lay):
        o = np.array([(-29, -5), (-27, -10.5), (-19, -13), (0, -13.6), (17, -13), (27, -10), (30.5, -3), (30.5, 7), (27, 12.2), (20, 12.6), (12, 8.6), (4, 5), (-6, 4.6), (-15, 8), (-22, 9), (-27, 6)]) / 1000; q, _ = bent(np.vstack([o, o[:1]]), 41 if not b.far else 13); q = q[:-1]
        for x0, x1 in ((-.0185, -.0148), (-.0017, .0017), (.0148, .0185)): m = np.array([0, -.004]); P = [np.c_[np.full(len(q), e), m + (q - m) * k] for k, e in ((.002, x0), (.95, x0), (1, x0 + .0011), (1, x1 - .0011), (.95, x1), (.002, x1))]; b.sheet('anod', np.array(P), c, around=True, mid=((x0 + x1) / 2, 0, -.004))
        for y0, y1, z1 in ((.022, .0302, .0085), (-.0288, -.021, .0055)): b.box('anod', -.0182, y0, -.0106, .0182, y1, z1, c, r=.0032, seg=3)
        # the eyes, forged from the same piece
        for yy, ry, rz, r in ((.0405, .0135, .0118, .0044), (-.0325, .0062, .0066, .0027)): a = np.arange(18) / 18 * 6.283; b.tube('anod', np.stack([np.zeros(18), yy + ry * np.cos(a), -.0015 + rz * np.sin(a)], 1), r, c, n=12, smooth=1, closed=True)
        # the wire, laid up out of strands
        a = np.linspace(-.35, math.pi + .35, 46 if not b.far else 9); w = np.stack([np.zeros(len(a)), .0185 * np.cos(a), -.0175 - .0215 * np.sin(a)], 1); b.tube('metal', w, .00125 * (1 + .1 * np.cos(np.arange(len(a)) * math.pi)), '#c9ccd0', n=8, smooth=1)
@thing(0, 0)
def gear_device(b): device(b, 0, 0, 0, '#ea6a30')
def bent(P, n):
    """a smooth line through places, evenly spaced"""
    P = np.array(P, float); o = []
    for j in range(len(P) - 1):
        a, b_, c, d = P[max(0, j - 1)], P[j], P[j + 1], P[min(len(P) - 1, j + 2)]
        for t in np.arange(12) / 12: o.append(.5 * (2 * b_ + (c - a) * t + (2 * a - 5 * b_ + 4 * c - d) * t * t + (3 * b_ - a - 3 * c + d) * t ** 3))
    o = np.array(o + [P[-1]]); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(o, axis=0), axis=1))]; q = np.linspace(0, l[-1], n); return np.stack([np.interp(q, l, o[:, k]) for k in range(2)], 1), q / l[-1]
def forged(b, P, wide, c, thick=.0088, groove=(.3, .72), n=58):
    """a hot-forged karabiner body lying flat in x and y: rounded where the rope runs, with a groove down both faces to save weight. `wide`: how broad it is at each of the places."""
    n = n if not b.far else 13; q, t = bent(P, n); w = np.interp(t, np.linspace(0, 1, len(wide)), wide); T = unit(np.gradient(q, axis=0)); mid = q.mean(0); N = np.stack([-T[:, 1], T[:, 0]], 1); N = N if ((q - mid) * N).sum() > 0 else -N
    g = soft(t, [(0, 0), (.05, .5), (.12, .8), (groove[0] - .08, .6), (groove[0], 1), (groove[1], 1), (groove[1] + .1, .7), (.96, .4), (1, 0)]) if not b.far else np.zeros(n)
    # from the inside of the loop, over one face, to the outside
    H = [(-.5, 0, 0), (-.47, .24, 0), (-.38, .41, 0), (-.25, .5, 0), (-.14, .5, 0), (-.09, .47, .1), (-.05, .5, .62), (.17, .5, .62), (.21, .47, .1), (.26, .5, 0), (.38, .47, 0), (.47, .3, 0), (.5, 0, 0)] if not b.far else [(-.5, 0, 0), (-.3, .48, 0), (.35, .48, 0), (.5, 0, 0)]
    ring = [(u, z, d, 1) for u, z, d in H] + [(u, z, d, -1) for u, z, d in H[-2:0:-1]]; R = np.stack([np.concatenate([q + N * (w * u)[:, None], (s * thick * (z - .72 * d * g))[:, None]], 1) for u, z, d, s in ring], 1); b.sheet('anod', R, c, around=True, mid=True)
    for k in (0, -1): r = R[k]; o = r.mean(0) + np.r_[T[k] * (-.0012 if k == 0 else .0012), 0]; b.sheet('anod', np.stack([r, r * .5 + o * .5 + (o - r.mean(0)) * .4, np.tile(o, (len(r), 1))]), c, around=True, mid=tuple(r.mean(0) - np.r_[T[k], 0] * (.01 if k else -.01)))
    return q, N, w
def slots(b, at, c='#0c0d0f', z=.0044):
    """the little windows forged through the broad ends"""
    if b.far: return
    for x, y, a, l in at:
        for s in (-1, 1):
            with b.at(x, y, s * z, roll=a): t = np.arange(16) / 16 * 6.283; o = np.stack([np.cos(t) * .00135 + np.sign(np.cos(t)) * (l / 2 - .00135), np.sin(t) * .00135, np.zeros(16)], 1); b.sheet('rubber', np.stack([o * .02, o]), c, around=True, mid=(0, 0, -s))
def rivet(b, x, y, z=.0052): [b.rod('chrome', (x, y, s * (z - .001)), (x, y, s * (z + .0006)), .0017, '#d6d9dd', n=12, bev=.0005) for s in (-1, 1)] if not b.far else None
PX = 1 / 4800.
def snapkrab(b, c, gate, curved=False, flip=False):
    """one of a quickdraw's pair. The broad end is at the top, with the metal's middle there at the origin; `flip` turns it over for the end the rope runs through."""
    k = -1 if flip else 1; f = lambda l: [((x - 806) * PX, (55 - y) * PX * k) for x, y in l]
    P = f([(603, 226), (612, 170), (645, 116), (700, 74), (765, 54), (820, 54), (855, 78), (864, 122), (858, 210), (849, 310), (838, 408), (822, 452), (786, 473), (738, 468), (694, 443), (660, 412)]); q, N, w = forged(b, P, [.0042, .0078, .0118, .0112, .0118, .0125, .0118, .0112, .0106, .0104, .0104, .0102, .0098, .0096, .0106, .0098], c)
    slots(b, [(*f([(653, 116)])[0], k * .95, .0066), (*f([(692, 78)])[0], k * .5, .0066), (*f([(682, 442)])[0], -k * .6, .005)])
    # the gate: a round bar that tapers, dished where your thumb goes, and bowed on the end you clip
    G = f([(652, 408), (640, 330), (632, 262), (628, 178)] if not curved else [(652, 408), (668, 330), (660, 255), (632, 176)]); m, t = bent(G, 18 if not b.far else 5); r = np.interp(t, [0, .06, .5, .75, .94, 1], [.0044, .005, .0046, .0052, .0054, .0044]); T = unit(np.gradient(m, axis=0)); M = np.stack([-T[:, 1], T[:, 0]], 1) * k; a = np.arange(16 if not b.far else 6) / (16 if not b.far else 6) * 6.283; dish = np.exp(-((t - .52) / .2) ** 2) * (.0016 if not curved else .0009)
    g = np.stack([np.concatenate([m + M * (r * np.cos(x) - dish * max(0, np.cos(x)) ** 2)[:, None], (r * .98 * np.sin(x))[:, None]], 1) for x in a], 1); b.sheet('anod', g, gate, around=True, closed=(True, True), mid=True); rivet(b, *f([(652, 398)])[0], .005)
def lockkrab(b, c='#e0a01e', sleeve='#c4c8cd'):
    """a big pear-shaped locking karabiner: a knurled sleeve screws up over the gate, and a red band shows if you forgot. Broad end down, narrow end at the origin."""
    A = math.radians(15.5); R = np.array([[math.cos(A), -math.sin(A)], [math.sin(A), math.cos(A)]]); f = lambda l: ((np.array(l, float) - (352, 632)) * (1, -1) / 5650) @ R.T * (1, -1)
    P = f([(160, 262), (164, 196), (204, 124), (288, 68), (392, 52), (484, 62), (532, 104), (541, 176), (512, 300), (464, 450), (420, 562), (388, 616), (342, 634), (296, 612), (262, 568)]); forged(b, P, [.0068, .0098, .0122, .0132, .0142, .0132, .012, .0114, .011, .0108, .0106, .0106, .0106, .0106, .0086], c, .0108, groove=(.44, .8))
    g0, g1 = f([(268, 566), (170, 262)]); d = g1 - g0; L = np.linalg.norm(d); u = d / L; at = lambda t: (*(g0 + u * L * t), 0); b.rod('anod', at(-.03), at(1.0), .0056, sleeve, n=20, bev=.001); b.rod('gloss', at(.79), at(.875), .0066, '#c8201c', n=24); b.rod('anod', at(.875), at(1.02), .0068, sleeve, n=24, bev=.0014); rivet(b, *(g0 + u * L * .06), .0056)
    if b.far: b.rod('anod', at(.3), at(.79), .009, sleeve, n=10); return
    # the knurling: two sets of slanting cuts, crossing
    n, m = 56, 17; t = np.linspace(0, 1, m); a = np.arange(n) / n * 6.283; x = np.array([-u[1], u[0], 0]); z = np.array([0, 0, 1.]); body = np.interp(t, [0, .05, .3, .34, .66, .7, .95, 1], [.0072, .0084, .0084, .0091, .0091, .0084, .0084, .0072]); K = ((np.arange(m)[:, None] + np.arange(n)[None]) % 2) * .00055 * ((t > .1) & (t < .9))[:, None]; rr = body[:, None] + K
    b.sheet('anod', np.array(at(.3))[None, None] + np.r_[u, 0][None, None] * (t * L * .49)[:, None, None] + rr[..., None] * (x * np.cos(a)[None, :, None] + z * np.sin(a)[None, :, None]), sleeve, around=True, closed=(True, True), mid=True)
@thing(0, 0)
def gear_krab(b): lockkrab(b)
@thing(0, 0)
def gear_axe(b):
    """a steep-ice tool. The middle of the grip is at 0, the head up the y axis, and the pick reaches out towards -z"""
    from fitkit import light
    INKY, STEELY, HOT = '#23282f', '#c3cad0', '#e2622a'; P = [(0, -.062, -.004), (0, -.02, .004), (0, .05, .006), (0, .13, .024), (0, .24, .046), (0, .34, .046), (0, .412, .022), (0, .446, .002)]
    b.tube('anod', P, .013, INKY, n=14, smooth=7, flat=(.021, .031), up=(1, 0, 0)); b.tube('rubber', [(0, -.066, -.005), (0, -.03, .003), (0, .02, .006), (0, .056, .008)], .016, '#15171a', n=14, smooth=5, flat=(.027, .037), up=(1, 0, 0))
    for k in range(5): b.tube('rubber', [(0, -.045 + k * .021, -.017 + .002 * k), (0, -.043 + k * .021, .024 + .001 * k)], .0045, HOT if k == 2 else '#24282c', n=8, flat=(.0305, .006), up=(1, 0, 0))
    b.box('rubber', -.017, -.08, -.036, .017, -.066, .022, HOT, r=.005, seg=3); b.tube('rubber', [(0, .062, .004), (0, .068, -.026), (0, .06, -.034)], .007, HOT, n=9, smooth=4, flat=(.026, .012), up=(1, 0, 0))
    b.box('metal', -.0125, .418, -.036, .0125, .47, .026, STEELY, r=.005, seg=2); [b.rod('metal', (-.016, .445, z), (.016, .445, z), .006, '#8f979e', n=10) for z in (-.02, .01)]
    # the pick: a thin blade that droops, with teeth cut along the underside
    def blade(top, low, w, c='#d5dbe0'):
        import numpy as np
        top, low = np.array(top, float), np.array(low, float); n = len(top); p, nn, i = [], [], []
        for s in (-1, 1): o = len(p); p += [(s * w, *q) for q in top] + [(s * w, *q) for q in low]; nn += [(s, 0, 0)] * 2 * n; i += [t for k in range(n - 1) for t in ((o + k, o + k + 1, o + n + k), (o + k + 1, o + n + k + 1, o + n + k))]
        for e, up in ((top, 1), (low, -1)): o = len(p); p += [(s * w, *q) for q in e for s in (-1, 1)]; nn += [(0, up, 0)] * 2 * n; i += [t for k in range(n - 1) for t in ((o + 2 * k, o + 2 * k + 1, o + 2 * k + 2), (o + 2 * k + 1, o + 2 * k + 3, o + 2 * k + 2))]
        b.add('metal', p, nn, i, [(q[1] * 4, q[2] * 4) for q in p], c)
    import numpy as np
    t = np.linspace(0, 1, 25); z = -.03 - .162 * t; y = .462 - .062 * t ** 1.8; deep = (.034 * (1 - t) + .003); teeth = np.where((np.arange(25) % 3 == 0) & (t > .15) & (t < .95), .006, 0); blade(np.stack([y, z], 1), np.stack([y - deep + teeth, z], 1), .0026)
    blade([(.462, .024), (.468, .05), (.462, .072)], [(.43, .024), (.438, .05), (.436, .072)], .014)
@thing(0, 0)
def gear_crampon(b):
    """strapped under a climbing shoe: y is up from the sole, the toe towards -z"""
    STEELY, HOT = '#b9c1c8', '#e2622a'
    for s in (-1, 1): b.tube('metal', [(s * .026, -.004, .075), (s * .036, -.004, .02), (s * .044, -.004, -.05), (s * .034, -.004, -.105), (s * .016, -.004, -.125)], .003, STEELY, n=8, smooth=4, flat=(.012, .004), up=(0, 1, 0))
    for z in (.06, -.03, -.09): b.box('metal', -.036, -.006, z - .007, .036, -.002, z + .007, STEELY, r=.001)
    for s in (-1, 1):
        for x, z in ((.027, .07), (.034, .035), (.044, -.05), (.036, -.1)): b.rod('metal', (s * x, -.003, z), (s * x * 1.06, -.032, z), .0055, '#d5dbe0', n=7, r1=.0006)
        b.rod('metal', (s * .017, -.004, -.115), (s * .017, -.013, -.172), .0062, '#d5dbe0', n=7, r1=.0008)
        b.tube('canvas', [(s * .044, -.002, -.05), (s * .054, .03, -.055), (s * .036, .066, -.05), (0, .078, -.047)], .001, HOT, flat=(.018, .003), up=(0, 0, 1), smooth=5); b.tube('canvas', [(s * .036, -.002, .06), (s * .046, .04, .066), (s * .043, .085, .03), (0, .1, -.002)], .001, HOT, flat=(.016, .003), up=(0, 0, 1), smooth=5)
    b.box('plastic', -.034, -.002, .078, .034, .05, .09, HOT, r=.004, seg=2)
@thing(0, 0)
def gear_lid(b):
    """a climbing helmet round the middle of the top of the head, which is a big one in this town. +z is the way they look"""
    C, D = '#e8b32e', '#17191c'; rx, ry, rz = .17, .178, .187
    edge = lambda a: -.012 + .024 * np.clip(np.cos(a), 0, 1) ** 2 - .05 * np.clip(-np.cos(a), 0, 1) ** 1.5
    def f(t, a, o=0.):
        y0 = edge(a); y = y0 + (ry + o - y0) * np.sin(t) ** .96; r = np.sqrt(np.clip(1 - (np.clip(y, 0, None) / (ry + o + 1e-6)) ** 2, 0, 1)) ** .9; ridge = .0045 * np.exp(-((np.abs(np.sin(a)) * r - .36) / .09) ** 2) * np.sin(2 * t); return np.stack([(rx + o + ridge) * r * np.sin(a), y, (rz + o + ridge) * r * np.cos(a) * (1 + .03 * np.cos(a))], -1)
    b.skin('plastic', f, (0, 1.5705, 18), (0, 6.2832, 44), C, around=True, mid=(0, 0, 0))
    a = np.linspace(0, 6.2832, 45)[:-1]; b.tube('rubber', f(np.zeros(44), a, -.003), .0055, D, n=7, smooth=1, closed=True)
    if b.far: return
    for s in (-1, 1):
        for a0, t0, w, h in ((.5, .62, .11, .17), (1.28, .55, .15, .13), (2.05, .6, .14, .16), (2.75, .62, .1, .15), (.62, 1.02, .16, .09), (2.5, 1.0, .18, .1)):
            q = np.linspace(0, 6.2832, 17)[:-1]; P = np.stack([f(np.full(16, t0) + k * h * np.sin(q), s * a0 + k * w * np.cos(q) + s * .25 * k * h * np.sin(q), .0012) for k in (1., .5, .02)]); b.sheet('rubber', P, '#0f1113', around=True, mid=(0, 0, 0)); b.tube('plastic', P[0], .0024, '#c9961f', n=6, smooth=1, closed=True)
        b.tube('canvas', [(s * .163, -.012, .035), (s * .152, -.085, .045), (s * .118, -.158, .07), (s * .05, -.197, .088), (0, -.204, .09)], .001, D, flat=(.017, .003), up=(1, 0, 0), smooth=6); b.tube('canvas', [(s * .16, -.03, -.05), (s * .156, -.07, .0), (s * .148, -.098, .046)], .001, D, flat=(.015, .003), up=(1, 0, 0), smooth=5)
    b.box('plastic', .02, -.21, .078, .06, -.188, .098, D, r=.004, seg=2)
def webbing(b, y0, y1, wide, c, stitch, fat=.0052):
    """a sewn sling between two karabiners, folded round both and broader through the middle"""
    n = 26 if not b.far else 4; t = np.linspace(0, 1, n); y = y0 + (y1 - y0) * t; w = np.interp(t, *zip(*wide)) / 2; e = np.interp(t, [0, .09, .2, .8, .91, 1], [.0068, .0058, fat / 2, fat / 2, .0058, .0068]); k = 9 if not b.far else 2; u = np.linspace(-1, 1, k)
    # the ribs of the weave run across it
    rib = .00022 * np.cos(np.arange(n) * math.pi)[:, None] if not b.far else 0
    for s in (-1, 1): z = s * (e[:, None] * (1 - .12 * np.abs(u)[None] ** 8) + rib); b.sheet('sling', np.stack([w[:, None] * u[None], np.tile(y[:, None], (1, k)), z], -1), c, mid=(0, (y0 + y1) / 2, 0))
    for s in (-1, 1): b.sheet('sling', np.stack([np.stack([w * s, y, e * .88 * q], 1) for q in (-1, 0, 1)], 1) + np.array([[[0, 0, 0], [s * .0006, 0, 0], [0, 0, 0]]]), light(c) * .8, mid=(0, (y0 + y1) / 2, 0))
    for yy, ww, o in ((y0, w[0], 1 if y0 > y1 else -1), (y1, w[-1], -1 if y0 > y1 else 1)): a = np.linspace(-math.pi / 2, math.pi / 2, 9 if not b.far else 3); b.sheet('sling', np.stack([np.stack([np.full(len(a), x * ww), yy + o * np.cos(a) * .0072, np.sin(a) * .0068], 1) for x in (-1, 0, 1)], 1), c, mid=(0, yy, 0))
    if b.far: return
    for j in range(5):
        yy = y0 + (y1 - y0) * (.34 + .098 * j); ww = float(np.interp(.34 + .098 * j, *zip(*wide))) * .32
        for s in (-1, 1): z = np.arange(17); b.tube('canvas', np.stack([-ww + 2 * ww * z / 16, yy + .0017 * (1 - 2 * (z % 2)), np.full(17, s * (fat / 2 + .0004))], 1), .00046, stitch, n=4, smooth=1)
@thing(0, 0)
def gear_bolt(b):
    """a steel hanger on its bolt: the plate lies on the wall and its ear bends out to take a karabiner"""
    c = '#b9bdc2'; a = np.linspace(0, 6.283, 25)[:-1]; o = np.stack([.0175 * np.cos(a) * (1 - .12 * np.sin(a)), .021 * np.sin(a) + .004], 1); P = np.array([[(u * q, v * q, e) for u, v in o] for q, e in ((.05, .0045), (.93, .0045), (1, .0038), (1, .0005), (.96, 0))]); b.sheet('metal', P, c, around=True, mid=(0, 0, .002))
    b.rod('metal', (0, .004, .0045), (0, .004, .0065), .0115, '#d2d5d9', n=26, bev=.0006); b.rod('metal', (0, .004, .0065), (0, .004, .0145), .0092, '#a5a9ae', n=6, bev=.0012); b.rod('metal', (0, .004, .0145), (0, .004, .018), .0048, '#8d9196', n=14, bev=.0008)
    b.tube('metal', [(0, -.012, .002), (0, -.02, .006), (0, -.024, .013), (0, -.026, .018)], .001, c, flat=(.03, .004), up=(0, 0, 1), smooth=4); b.tube('metal', [(-.0105, -.026, .017), (-.012, -.04, .021), (0, -.05, .023), (.012, -.04, .021), (.0105, -.026, .017), (0, -.022, .016)], .0032, c, n=9, smooth=5, closed=True)
@thing(0, 0)
def gear_draw(b):
    """hangs from the bolt by its own top; the rope runs through the bottom at 25 cm down"""
    snapkrab(b, '#b9bdc0', '#6a6c70')
    with b.at(0, -.262, 0): snapkrab(b, '#d9642b', '#e8ab22', True, True)
    # it sits against each karabiner's narrow end
    with b.at(-.003, 0, 0): webbing(b, -.0855, -.1765, [(0, .0185), (.2, .0195), (.42, .0245), (.75, .0265), (1, .021)], '#26272b', '#9a917a')
    # the rubber that holds the bottom one the right way up: narrow round the metal, with two horns above
    n, a = (14, 24) if not b.far else (3, 6); t = np.linspace(0, 1, n); q = np.arange(a) / a * 6.283; w = np.interp(t, [0, .08, .3, .7, 1], [.0088, .0102, .0104, .0132, .0158]); d = np.interp(t, [0, .08, .6, 1], [.0074, .0092, .0088, .0058]); y = -.1935 + .0185 * t; x = np.cos(q); X = np.sign(x) * np.abs(x) ** .55; Z = np.sign(np.sin(q)) * np.abs(np.sin(q)) ** .55
    b.sheet('rubber', np.stack([-.003 + w[:, None] * X[None], y[:, None] + (t ** 2)[:, None] * (.0105 * np.abs(X) ** 5)[None], d[:, None] * Z[None]], -1), '#3a3b3f', around=True, closed=(True, False), mid=True)
@thing(0, 0)
def gear_anchor(b):
    """where a top rope turns round: a fat steel bar on two arms from the wall, with a pair of lowering hooks as a spare"""
    b.rod('metal', (-.15, 0, 0), (.15, 0, 0), .03, '#a9adb2', n=30, bev=.003); [(b.rod('metal', (x, 0, 0), (x + s * .008, 0, 0), .05, '#34373c', n=30, bev=.002), b.bar('paint', (x + s * .004, 0, 0), (x + s * .004, .05, -.42), .012, .055, '#34373c', r=.003)) for x, s in ((-.15, -1), (.15, 1))]
    b.box('paint', -.2, -.02, -.44, .2, .12, -.425, '#34373c', r=.004); [b.rod('metal', (x, y, -.425), (x, y, -.415), .011, '#a5a9ae', n=6, bev=.001) for x in (-.17, .17) for y in (.005, .095)]
@thing(0, 0)
def gear_auto(b):
    """the auto belay itself. Its middle is the origin, the wall is behind and the webbing leaves by the nozzle, 26 cm down and 32 cm out"""
    G = '#2d3035'; b.box('paint', -.13, -.02, -.0, .13, .42, .012, G, r=.004); [b.rod('metal', (x, y, .012), (x, y, .022), .011, '#a5a9ae', n=6, bev=.001) for x in (-.1, .1) for y in (.03, .37)]
    b.bar('paint', (0, .36, .01), (0, .36, .32), .05, .05, G, r=.004); b.bar('paint', (0, .06, .01), (0, .33, .26), .03, .03, G, r=.003); krab(b, 0, .345, .3, math.pi / 2, STEEL, STEEL, k=1.35); b.tube('metal', [(-.035, .2, .3), (-.03, .235, .3), (0, .25, .3), (.03, .235, .3), (.035, .2, .3)], .009, '#a5a9ae', n=12, smooth=5)
    # a rounded case with cooling fins, a coloured face and a name plate
    def ring(r, z): a = np.linspace(0, 6.283, 41 if not b.far else 15)[:-1]; return np.stack([r * np.cos(a) * 1.0, r * np.sin(a) * 1.06 - np.where(np.sin(a) < -.7, .02 * (-np.sin(a) - .7) / .3, 0), np.full(len(a), z)], 1)
    prof = [(.02, .172), (.15, .172), (.186, .18), (.2, .2), (.203, .24)]; [prof.extend([(.203, .25 + .014 * k), (.194, .252 + .014 * k), (.194, .258 + .014 * k), (.203, .26 + .014 * k)]) for k in range(5 if not b.far else 0)]; prof += [(.203, .335), (.2, .36), (.186, .378), (.165, .384)]
    b.sheet('paint', np.array([ring(r, z) for r, z in prof]), '#3a3f46', around=True, mid=(0, 0, .28)); b.sheet('gloss', np.array([ring(r, z) for r, z in ((.165, .384), (.16, .392), (.145, .397), (.02, .4))]), RUST, around=True, mid=(0, 0, .3)); [screw(b, .178 * math.cos(a), .188 * math.sin(a), .38, .006) for a in np.arange(6) * 1.047 + .5]
    b.sign('autoname', .22, .15, lambda d, w, h, im: (d.text((w / 2, h * .32), 'GECKO', font=FONT('Black', h * .42), fill=CREAM, anchor='mm'), d.text((w / 2, h * .74), 'AUTO BELAY', font=FONT('Bold', h * .2), fill=CREAM, anchor='mm')), dots=560, mat='sticker', at=(0, .015, .4012))
    b.box('plastic', -.03, -.262, .296, .03, -.19, .344, INK, r=.008, seg=2); b.box('rubber', -.02, -.268, .31, .02, -.255, .33, '#0c0d0f', r=.001); b.wrap('servicetag', .2045, .05, words('CHECKED THIS SPRING', INK, GOLD, fit=.9, tall=.5), .9, dots=420, mat='sticker', n=10) if False else None
GATE = dict(low=.72, high=.76, half=.8)
def gatehalf(b, y0, y1):
    """half of the padded triangle that stands across the foot of an auto belay until somebody clips in. It hinges along its bottom edge."""
    H = GATE['low'] + GATE['high']; wide = lambda y: GATE['half'] + (.05 - GATE['half']) * (y / H); T = .015; keep = b.far
    def face(U, V, side, up=0.):
        y = y0 + (y1 - y0) * V; e = np.minimum(1 - np.abs(U), .12) / .12; g = np.minimum(np.minimum(V, 1 - V) * (y1 - y0), .03) / .03; puff = T * (.45 + .55 * np.sqrt(np.clip(e, 0, 1)) * np.sqrt(np.clip(g, 0, 1))) + .0035 * np.sin(U * 9 + V * 4) * np.sin(V * 11) * e * g
        return np.stack([U * wide(y), (y - y0) + .003 * (1 - 2 * V), side * (puff + up)], -1)
    n = 26 if not b.far else 5; U, V = np.meshgrid(np.r_[-1, -.992, -.97, np.linspace(-.93, .93, n), .97, .992, 1], np.r_[0, .008, .03, np.linspace(.07, .93, n // 2), .97, .992, 1], indexing='ij')
    for side, key, art, col in ((1, 'gatefront', gatefront, '#dc5a2e'), (-1, 'gateback', gateback, '#e9b52b')):
        b.sheet('hide', face(U, V, side), col, mid=(0, (y1 - y0) / 2, 0)); r = PRINTS.add(key, 620, 574, art); y = y0 + (y1 - y0) * V; x = U * wide(y); u = .5 + x / (2 * GATE['half']) * side; v = 1 - y / H if side > 0 else y / H
        if side < 0: u = .5 + x / (2 * GATE['half'])
        uv = np.stack([r[0] + (r[2] - r[0]) * u, 1 - (r[1] + (r[3] - r[1]) * v)], -1) if PRINT_UP else np.stack([r[0] + (r[2] - r[0]) * u, r[1] + (r[3] - r[1]) * v], -1); P = face(U, V, side, .0012); a, m = U.shape; K = np.arange(a * m).reshape(a, m); i = np.stack([K[:-1, :-1], K[1:, :-1], K[1:, 1:], K[:-1, :-1], K[1:, 1:], K[:-1, 1:]], -1); b.add('sticker', P, np.tile((0., 0, side), (a * m, 1)), i, uv)
    c = [(-wide(y0), 0, 0), (-wide(y1), y1 - y0, 0)], [(wide(y0), 0, 0), (wide(y1), y1 - y0, 0)]; [b.tube('rubber', q, .011, INK, n=10, smooth=1) for q in c]; b.tube('rubber', [c[0][0], c[1][0]], .011, INK, n=10, smooth=1) if y0 == 0 else None
    if y0 == 0: [(b.box('canvas', x - .03, -.02, -.19, x + .03, -.012, .0, INK, r=.002), b.box('metal', x - .034, -.024, -.04, x + .034, -.008, -.02, STEEL, r=.002)) for x in (-.5, .5)]
    else: b.tube('rubber', [c[0][1], c[1][1]], .011, INK, n=10, smooth=1); b.tube('canvas', [(0, y1 - y0 - .03, .004), (.022, y1 - y0 + .03, .004), (.018, y1 - y0 + .1, 0), (-.018, y1 - y0 + .1, 0), (-.022, y1 - y0 + .03, -.004), (0, y1 - y0 - .03, -.004)], .001, INK, flat=(.026, .005), up=(0, 0, 1), smooth=5)
PRINT_UP = False
def gatefront(d, w, h, im):
    c = CREAM; d.text((w / 2, h * .79), 'CLIP IN', font=FONT('Black', h * .15), fill=c, anchor='mm'); d.text((w / 2, h * .9), 'BEFORE YOU CLIMB', font=FONT('ExtraBold', h * .068), fill=c, anchor='mm')
    k = w / 1024; X = w / 2; d.rounded_rectangle((X - 64 * k, 340 * k, X + 64 * k, 564 * k), 62 * k, outline=c, width=int(28 * k)); d.line((X, 338 * k, X, 226 * k), fill=c, width=int(22 * k)); d.arc((X - 50 * k, 540 * k, X + 50 * k, 652 * k), -20, 200, fill=c, width=int(24 * k))
def gateback(d, w, h, im):
    # upside down on purpose: once the gate is flat this reads the right way up for anybody walking towards the wall
    k = w / 1024; X = w / 2; [d.polygon([(x * k, 74 * k), ((x + 46) * k, 74 * k), ((x + 100) * k, 0), ((x + 54) * k, 0)], fill=INK) for x in range(-80, 1100, 92)]; d.text((X, 148 * k), 'CLIMBER ABOVE', font=FONT('Black', 88 * k), fill=INK, anchor='mm'); d.text((X, 238 * k), 'KEEP CLEAR', font=FONT('ExtraBold', 60 * k), fill=INK, anchor='mm')
    d.ellipse((X - 150 * k, 302 * k, X + 150 * k, 602 * k), outline=INK, width=int(20 * k)); d.ellipse((X - 10 * k, 348 * k, X + 38 * k, 396 * k), fill=INK)
    for pts, t in (([(6, 412), (-2, 478)], 40), ([(8, 408), (52, 368), (50, 336)], 17), ([(0, 410), (-46, 386), (-52, 350)], 17), ([(4, 486), (46, 512), (30, 556)], 20), ([(-8, 486), (-40, 530), (-34, 572)], 20)): d.line([(X + u * k, v * k) for u, v in pts], fill=INK, width=int(t * k), joint='curve'); [d.ellipse((X + u * k - t * k / 2, v * k - t * k / 2, X + u * k + t * k / 2, v * k + t * k / 2), fill=INK) for u, v in pts]
    d.polygon([(X, 742 * k), (X - 40 * k, 676 * k), (X + 40 * k, 676 * k)], fill=INK)
@thing(0, 0)
def gear_low(b): gatehalf(b, 0, GATE['low'])
@thing(0, 0)
def gear_high(b): gatehalf(b, GATE['low'], GATE['low'] + GATE['high'])
@thing(0, 0)
def gear_coil(b, mat='cordred'):
    """the slack at a belayer's feet: not tidy, but not a tangle"""
    for l in range(3 if not b.far else 2): n = 150 if not b.far else 30; t = np.linspace(0, 1, n); a = t * 6.283 * 6 + l * 2; q = .13 + .05 * np.sin(t * 17 + l) + .03 * np.sin(t * 41 + l * 3); b.tube(mat, np.stack([q * np.cos(a) + .03 * np.sin(t * 9 + l), .007 + l * .012 + .008 * np.abs(np.sin(t * 23)), q * np.sin(a) * .9 + .03 * np.cos(t * 7)], 1), .0055 if not b.far else .011, n=7, smooth=1)
@thing(0, 0)
def gear_coilb(b): gear_coil(b, 'cordblue')
@thing(0, 0)
def gear_cloth(b): [b.box(m, 0, 0, 0, .001, .001, .001) for m in ('cordred', 'cordblue', 'cordtape', 'canvas')]

# ---------------------------------------------------------------- back rooms
def chair(b, x, z, yaw=0, c='#ffffff', h=.46):
    """bent ply on slim steel legs"""
    with b.at(x, 0, z, yaw=yaw):
        for s in (-1, 1): b.tube('metal', [(s * .2, .0, .2), (s * .175, h - .03, .16), (s * .165, h - .02, -.12), (s * .165, h + .05, -.185), (s * .15, h + .32, -.235)], .0095, BLACK, n=9, smooth=5); b.tube('metal', [(s * .2, 0, -.24), (s * .17, h - .04, -.12)], .0095, BLACK, n=9, smooth=1); [b.rod('rubber', (s * .2, 0, q), (s * .2, .015, q), .013, BLACK, n=10) for q in (.2, -.24)]
        def seat(t, a, o=0.): x = .2 * a * (1 - .08 * np.abs(t) ** 6); return np.stack([x, h - o + .012 * np.abs(a) ** 2.2 - .012 * np.exp(-(a / .5) ** 2) - .028 * np.clip(t - .7, 0, 1) ** 1.2, -.19 + .2 * (t + 1) - .012 * np.abs(a) ** 6], -1)
        def back(t, a, o=0.): return np.stack([.195 * a * (1 - .12 * np.abs(t) ** 4), h + .29 + .1 * t, -.245 + .04 * a * a - .02 * t + o], -1)
        T, A = np.meshgrid(np.linspace(-1, 1, 12 if not b.far else 4), np.linspace(-1, 1, 12 if not b.far else 4), indexing='ij')
        for f, up, m in ((seat, .012, (0, -9, 0)), (back, .011, (0, h + .29, -9))): b.sheet('oak', f(T, A), c, mid=m); b.sheet('oak', f(T, A, up if f is seat else -up), c, mid=(0, 9, 0) if f is seat else (0, h + .29, 9)); e = np.concatenate([f(T, A)[0], f(T, A)[1:, -1], f(T, A)[-1][::-1][1:], f(T, A)[1:-1, 0][::-1]]); b.tube('oak', e - ((0, up / 2, 0) if f is seat else (0, 0, up / 2)), .0062, c, n=6, smooth=1, closed=True)
@thing(2, 2)
def staff_table(b):
    """for tea and arguments"""
    tabletop(b, 'oak', .34, .52, 1.66, 1.48, .72, .755, .3); [(b.tube('metal', [(x - .0, 0, .62), (x, .0 + .7, .8), (x, .71, 1.2), (x, 0, 1.38)], .016, BLACK, n=10, smooth=1)) for x in (.6, 1.4)]; b.box('metal', .6, .69, .97, 1.4, .72, 1.03, BLACK); chair(b, 1, .2); chair(b, 1, 1.8, math.pi, '#dcb499')
    mug(b, .72, .755, .82, RUST, 1); mug(b, 1.24, .755, 1.2, TEAL, 3); mug(b, 1.05, .755, .7, CREAM, 2); pot(b, 1.4, .755, .9, .24, near=2200, far=250)
    with b.at(1.0, .755, 1.0): plate(b, 0, 0, 0, .13); [pastry(b, .05 * math.cos(a), .008, .05 * math.sin(a), 0, a) for a in (0, 2.1, 4.2)]
    b.box('card', .56, .755, 1.06, .82, .762, 1.24, '#efe9da', r=.001); b.sign('crossword', .25, .17, crossword, dots=460, at=(.69, .7626, 1.15), pitch=-math.pi / 2); b.rod('plastic', (.72, .768, 1.22), (.85, .768, 1.16), .004, RUST, n=7)
def crossword(d, w, h, im):
    d.rectangle((0, 0, w, h), fill='#efe9da'); r = np.random.default_rng(3); u = h * .8 / 9
    [[d.rectangle((w * .05 + i * u, h * .1 + j * u, w * .05 + (i + 1) * u, h * .1 + (j + 1) * u), outline='#23262b', fill='#23262b' if r.random() < .24 else '#fff') for i in range(9)] for j in range(9)]; [d.rectangle((w * .64, h * (.12 + .07 * k), w * (.82 + .025 * (k * 3 % 5)), h * (.14 + .07 * k)), fill='#8f8a7e') for k in range(11)]
@thing(2, 2)
def office_desk(b):
    """where the invoices live: a wide desk, drawers, a big screen, trays and a lamp"""
    X0, X1, Z0, Z1 = .08, 1.92, .82, 1.6; tabletop(b, 'oak', X0, Z0, X1, Z1, .725, .76, .03)
    for x in (X0 + .04, X1 - .46):
        b.box('paint', x, .03, Z0 + .04, x + .42, .725, Z1 - .04, WHITE, r=.004); b.box('paint', x + .02, 0, Z0 + .06, x + .4, .03, Z1 - .06, BLACK); [(b.box('paint', x + .008, .045 + .225 * k, Z0 + .024, x + .412, .262 + .225 * k, Z0 + .042, WHITE, r=.004), b.box('metal', x + .15, .21 + .225 * k, Z0 + .008, x + .27, .218 + .225 * k, Z0 + .026, BRASS, r=.002)) for k in range(3)]
    b.box('paint', X0 + .46, .28, Z1 - .09, X1 - .46, .725, Z1 - .07, WHITE, r=.002); chair(b, 1, .4)
    with b.at(.92, .76, 1.36, yaw=math.pi): b.box('metal', -.12, 0, -.08, .12, .008, .08, STEEL, r=.003); b.bar('metal', (0, .005, -.03), (0, .26, -.03), .05, .014, STEEL); b.box('plastic', -.33, .12, -.022, .33, .51, 0, BLACK, r=.006, cell=1); b.sign('roster2', .635, .365, roster, dots=420, mat='screen', at=(0, .316, .0008))
    with b.at(.96, .76, 1.03, yaw=math.pi): b.box('plastic', -.2, 0, -.06, .2, .014, .06, '#e8e6e0', r=.005); None if b.far else [b.box('plastic', -.19 + i * .0255, .013, -.05 + j * .021, -.168 + i * .0255, .018, -.032 + j * .021, WHITE, r=.002, cell=1, skip='-y') for i in range(15) for j in range(5)]
    b.cushion('plastic', .66, .76, .98, .72, .79, 1.08, '#e8e6e0', puff=.004, r=.014, n=4, creases=0); mug(b, 1.32, .76, 1.06, RUST, 2)
    with b.at(1.64, .76, 1.32): [(b.box('metal', -.13, .0 + .075 * k, -.16, .13, .004 + .075 * k, .16, BLACK, r=.001), [b.box('metal', s * .13 - .002, .075 * k, -.16, s * .13 + .002, .075 * k + .05, .16, BLACK, r=.001) for s in (-1, 1)], b.box('card', -.115, .005 + .075 * k, -.15, .115, .02 + .075 * k + .008 * k, .15, WHITE, r=.001)) for k in range(3)]; [b.rod('metal', (s * .13, 0, q), (s * .13, .2, q), .004, BLACK, n=6) for s in (-1, 1) for q in (-.15, .15)]
    b.scan('desk_lamp_arm_01', .3, .76, 1.36, .6 + math.pi, high=.5, near=2600, far=260); pens(b, 1.5, .76, 1.0); pot(b, .42, .76, 1.06, .16, near=1200, far=150); [b.box('jersey', .5 - .11, .76 + .02 * k, 1.36, .5 + .11, .778 + .02 * k, 1.52, [TEAL, GOLD][k], r=.002) for k in range(2)]

def build(names, trial):
    import time; t0 = time.time(); pictures(not (trial and os.path.exists(f'{PICS}/f_tile_n.webp') and os.path.getmtime(f'{PICS}/f_tile_n.webp') > os.path.getmtime(__file__.replace('fitout', 'fitkit')))); OWN.update(MATS); B = []
    for n in names: B += [Build(), Build(True)]; [MAKE[n][2](q) for q in B[-2:]]
    print('built', round(time.time() - t0, 1), 's')
    # working out the dark corners is most of the work
    with mp.get_context('fork').Pool(3) as p: done = p.map(finish, B, chunksize=1)
    for k, n in enumerate(names): print(n, *write(n, MAKE[n][0], *done[2 * k:2 * k + 2]))
    PRINTS.write(); PACK.save('fitout_try' if trial else 'fitout'); print(round(time.time() - t0, 1), 's')
if __name__ == '__main__': bpy.ops.wm.read_factory_settings(use_empty=True); a = sys.argv[1:]; build(a or list(MAKE), bool(a))
