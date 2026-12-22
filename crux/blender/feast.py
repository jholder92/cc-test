"""Paella for the whole gym: the pan, everything in it, and the table beside it."""
from shop import *
IRON, STEELY, RICE, RICE2, CRUST = hexc(0x2f3135), hexc(0x8c8f93), hexc(0xe9b44c), hexc(0xd08f2c), hexc(0x9a5a1e)
def prawn(k):
    """a whole prawn on its side, curled, about as long as a hand"""
    A, B1, B2, HD = 5.0, hexc(0xe8683c), hexc(0xf6a987), hexc(0xd9532d); at = lambda t, r=.062: np.array([math.cos(.5 + t * A) * r * (1 + .25 * (1 - t)), .02 + .004 * t, math.sin(.5 + t * A) * r * (1 + .25 * (1 - t))])
    rad = lambda t: .0225 * (1 - .56 * max(0, t - .1)) * (1 + .05 * math.cos(t * 50)); seg = [Blob(tuple(at(.24 + i * .062)), (rad(.24 + i * .062),) * 3, B1) for i in range(12)]; head = [limb(tuple(at(.0)), tuple(at(.19)), .0145, .0235, HD), limb(tuple(at(-.05)), tuple(at(.02)), .003, .012, HD)]
    hi = sculpt(seg + head, .0044, .0035); lo = lighter(hi, 560); bpy.data.objects.remove(hi); p = verts(lo); t = ((np.arctan2(p[:, 2], p[:, 0]) - .5) % (2 * math.pi)) / A; band = np.abs(np.sin((t - .24) / .124 * math.pi)); c = np.where((t < .21)[:, None] | (t > 1.12)[:, None], HD, np.array(B2) * band[:, None] + np.array(B1) * (1 - band[:, None])); k.parts.append((lo, lambda _, c=c: c))
    tip = at(.95); d = at(1.0) - at(.93); d /= np.linalg.norm(d); n = np.array([-d[2], 0, d[0]])
    for a in (-.5, 0, .5): v = d * math.cos(a) + n * math.sin(a); G.ribbon(k, [tip, tip + v * .018, tip + v * .036, tip + v * .044], np.cross(v, (0, 1, 0)), [.003, .008, .0085, .003], .0016, [(-1, .2, HD), (0, 1, B1), (1, .2, HD), (0, -1, HD)])
    b = at(.0); o = at(-.06) - at(.03); o /= np.linalg.norm(o); m = np.array([-o[2], 0, o[0]])
    for s in (-1, 1): k.tube([b, b + o * .035 + m * s * .008, b + o * .07 + m * s * .03, b + o * .085 + m * s * .062], .0013, HD, 4)
    for s in (-1, 1): e = at(.06) + (0, .012, 0) + m * s * .009; k.sculpture([Blob((0, 0, 0), (.0042,) * 3, INKY)], .0022, .001, 40, at=tuple(e))
    for i in range(6): q = at(.16 + i * .05); r_ = np.array([-q[0], 0, -q[2]]) / np.linalg.norm(q[[0, 2]]); k.tube([q + r_ * .014, q + r_ * .028 + (0, -.004, 0), q + r_ * .036 + d * .006 + (0, -.01, 0)], .0015, B1, 4)
def mussel(k):
    BL, PEARL, MEAT = hexc(0x232a3d), hexc(0xb9bccb), hexc(0xe79a4e); shell = lambda s: [limb((0, 0, -.034), (0, 0, .012), .008, .0205, BL), B((0, 0, .02), (.021, .014, .027), BL)]
    for s in (-1, 1):
        n = len(k.parts); hi = sculpt(shell(s), .0032, .012, [Slab((0, -.05, 0), (.1, .05, .2), BL, .001), limb((0, -.001, -.03), (0, -.001, .012), .0058, .0175, PEARL), B((0, -.001, .02), (.018, .011, .0235), PEARL)]); lo = lighter(hi, 260); bpy.data.objects.remove(hi); p = verts(lo); inside = (np.hypot(p[:, 0] / .0195, (p[:, 2] - .008) / .042) < .92) & (p[:, 1] < .0115); c = np.where(inside[:, None], PEARL, np.array(BL) * (1 + .5 * np.sin(p[:, 2:3] * 420) ** 8)); k.parts.append((lo, lambda _, c=c: c))
        for o, _ in k.parts[n:]: q = verts(o); a = s * 2.42; q = np.stack([q[:, 0] * math.cos(a) - q[:, 1] * math.sin(a), q[:, 0] * math.sin(a) + q[:, 1] * math.cos(a), q[:, 2]], 1) + (-s * .0165, .017, 0); o.data.vertices.foreach_set('co', q[:, [0, 2, 1]].reshape(-1)); o.data.update()
    k.sculpture([B((-.006, .012, .01), (.009, .007, .0175), MEAT), B((-.004, .0165, .018), (.005, .004, .006), dim(MEAT, .8))], .0032, .004, 110)
def wedge(k):
    """an eighth of a lemon lying on its rind"""
    RIND, PITH, FL, FL2 = hexc(0xf2c22e), hexc(0xfbf0cf), hexc(0xf7d64a), hexc(0xfbe58a); R0 = .038; U, V = 7, 9; a = .62; v, f = [], []; P0 = lambda u, t, r: (math.sin(t) * math.sin(u) * r, .034 - math.sin(t) * math.cos(u) * r, -math.cos(t) * r * 1.28)
    for i in range(U):
        for j in range(V): v.append(P(*P0(-a + 2 * a * i / (U - 1), math.pi * j / (V - 1), R0)))
    f = [(i * V + j, i * V + j + 1, (i + 1) * V + j + 1, (i + 1) * V + j) for i in range(U - 1) for j in range(V - 1)]; f += [tuple(j for j in range(V))[::-1], tuple((U - 1) * V + j for j in range(V))]; ob = facing_out(link('wedge', v, f)); k.add(ob, RIND, .002, 2)
    for s in (-1, 1):
        n = np.array([s * math.cos(a), math.sin(a), 0]); off = n * .0009
        for q, c in ((.94, PITH),): pts = [np.array(P0(s * a, math.pi * j / 14, R0 * q)) + off for j in range(15)]; k.add(link('pith', [P(*x) for x in pts], [tuple(range(15))[::s]]), c)
        for g in range(4):
            t0, t1 = math.pi * (g + .1) / 4, math.pi * (g + .9) / 4; pts = [np.array(P0(s * a, (t0 + t1) / 2, R0 * .12)) + off * 2] + [np.array(P0(s * a, t0 + (t1 - t0) * j / 5, R0 * .85)) + off * 2 for j in range(6)]; k.add(link('seg', [P(*x) for x in pts], [tuple(range(7))[::s]]), FL if g % 2 else FL2)
def pan():
    reset(); k = Fit(); q = rnd(12); Y = .64; r = .62
    # polished steel, dimpled underneath, with a rolled lip and a dark line where the rice has caught
    k.turned([(.001, Y), (.5, Y), (.545, Y + .008), (.6, Y + .06), (r, Y + .098), (r + .014, Y + .103), (r + .017, Y + .096), (r + .008, Y + .088)][::1], (0, 0, 0), STEELY, 72); k.turned([(.603, Y + .062), (.598, Y + .062), (.5, Y + .04)][::1], (0, 0, 0), CRUST, 72); k.turned([(r + .013, Y + .103), (r + .002, Y + .106), (r - .008, Y + .1), (.596, Y + .062)], (0, 0, 0), dim(STEELY, 1.15), 72)
    for s in (0, math.pi / 2, math.pi, 3 * math.pi / 2):
        n = len(k.parts); k.tube([(r - .004, .07, -.1), (r + .05, .1, -.1), (r + .1, .118, -.075), (r + .112, .121, 0), (r + .1, .118, .075), (r + .05, .1, .1), (r - .004, .07, .1)], .0105, RUST, 10); [k.box(r - .012, .05, z - .02, r + .012, .092, z + .02, STEELY, .005) for z in (-.1, .1)]; [k.sculpture([B((r + .013, y, z), (.004, .006, .006), CHROME)], .003, .001, 24) for z in (-.1, .1) for y in (.062, .08)]; k.tilted(n, (0, Y, 0), 0, s + .3)
    # the rice: a rolling bed, browner towards the rim, with loose grains over the top
    nz = lambda x, z: .011 * noise.noise(Vector((x * 6, z * 6, 1))) + .006 * noise.noise(Vector((x * 17, z * 17, 2))); N, M_ = 26, 84; v, f = [P(0, Y + .062 + nz(0, 0), 0)], []
    top = lambda x, z: Y + .062 + nz(x, z) - .008 * (math.hypot(x, z) / .6) ** 6
    for i in range(1, N + 1):
        for j in range(M_): a = j / M_ * 2 * math.pi; u = .597 * i / N; v.append(P(math.cos(a) * u, top(math.cos(a) * u, math.sin(a) * u) + .0022 * (q.random() - .5), math.sin(a) * u))
    f = [(0, 1 + (j + 1) % M_, 1 + j) for j in range(M_)] + [(1 + (i - 1) * M_ + j, 1 + (i - 1) * M_ + (j + 1) % M_, 1 + i * M_ + (j + 1) % M_, 1 + i * M_ + j) for i in range(1, N) for j in range(M_)]
    bed = link('rice', v, f); bed.data.update(); (lambda me: me.flip_normals() if me.polygons[0].normal.z < 0 else None)(bed.data); fbm = lambda p: np.array([noise.noise(Vector((x * 8, z * 8, 5))) + .6 * noise.noise(Vector((x * 24, z * 24, 7))) for x, _, z in p])
    k.parts.append((bed, lambda p: (lambda w, e: np.array(RICE2) * .92 * (1 - w) * (1 - e) + np.array(RICE) * .86 * w * (1 - e) + np.array(CRUST) * e)(np.clip(.5 + fbm(p), 0, 1)[:, None], (np.clip((np.hypot(p[:, 0], p[:, 2]) - .52) / .08, 0, 1) ** 2)[:, None] * .75)))
    vs, fs, cs = [], [], []
    for i in range(2300):
        u = math.sqrt(q.random()) * .585; a = q.random() * 6.2832; x, z = math.cos(a) * u, math.sin(a) * u; y = top(x, z) + .002 + .004 * q.random(); g = q.random() * 6.2832; t = (q.random() - .5) * .9; L, w = .0125 + .003 * q.random(), .0043; ax = np.array([math.cos(g) * math.cos(t), math.sin(t), math.sin(g) * math.cos(t)]); s1 = np.array([-math.sin(g), 0, math.cos(g)]); s2 = np.cross(ax, s1); b = len(vs); c = np.array([x, y, z])
        vs += [P(*(c + d)) for d in (ax * L, -ax * L, s1 * w + ax * .003, -s1 * w - ax * .003, s2 * w, -s2 * w)]; fs += [(b + o, b + m, b + n) for o, m, n in ((0, 2, 4), (0, 4, 3), (0, 3, 5), (0, 5, 2), (1, 4, 2), (1, 3, 4), (1, 5, 3), (1, 2, 5))]; h = q.random(); e = max(0, (u - .5) / .09) * .5; col = np.array(RICE) * (1.02 + .1 * h) if h > .35 else np.array(RICE2) * 1.08; cs += [np.clip(col * (1 - e) + np.array(CRUST) * e, 0, 1)] * 6
    gr = link('grains', vs, fs); gr.data.update(); cs = np.array(cs); gr = facing_out(gr); export('paella_rice', gr, cs, None, 1, sharp=None); bpy.data.objects.remove(gr)
    put = lambda n, x, z, yaw, k_=1., lift=.0: k.again(n, (x, top(x, z) + lift, z), yaw, k_)
    def lay(make, spots, lift=0., size=1.):
        n = len(k.parts); make(k); m = len(k.parts); [[(lambda o, c: (k.place(o_ := copy(o), (x, top(x, z) + lift, z), yaw, size), k.parts.append((o_, c))))(o, (lambda p, c=(np.tile(c_, (len(o.data.vertices), 1)) if not callable(c_) else c_(verts(o))): c)) for o, c_ in k.parts[n:m]] for x, z, yaw in spots]
        for o, _ in k.parts[n:m]: bpy.data.objects.remove(o)
        del k.parts[n:m]
    ring = lambda n, r_, a0=0., wob=.03: [(math.cos(a0 + i * 6.2832 / n) * (r_ + wob * math.sin(i * 2.7)), math.sin(a0 + i * 6.2832 / n) * (r_ + wob * math.sin(i * 2.7)), i * 2.1 + a0) for i in range(n)]
    lay(prawn, ring(7, .41, .2) + ring(3, .19, 1.0, .02), -.006, 1.25); lay(mussel, ring(9, .485, .55, .025) + ring(4, .29, .3, .03), .0, 1.35); lay(wedge, [(math.cos(a) * r_, math.sin(a) * r_, 1.57 - a) for a, r_ in ((.0, .53), (1.05, .54), (2.09, .53), (3.14, .54), (4.19, .53), (5.24, .54))], -.004, 1.15)
    for i in range(20): a, u = i * 2.4, .06 + .025 * i; x, z = math.cos(a) * u, math.sin(a) * u; g = i * 1.7; w = np.array([math.cos(g), 0, math.sin(g)]); c0 = np.array([x, top(x, z) + .006, z]); L = .045 + .012 * (i % 3); G.ribbon(k, [c0 - w * L, c0 - w * L * .3 + (0, .007, 0), c0 + w * L * .4 + (0, .006, 0), c0 + w * L], (-w[2], 0, w[0]), [.006, .009, .009, .005], .003, [(-1, .5, dim(hexc(0xc23a22), .8)), (0, 1, hexc(0xd4452a)), (1, .5, dim(hexc(0xc23a22), .8)), (0, -1, hexc(0xa92f1b))])
    for i in range(16): a, u = i * 2.4 + 1.1, .09 + .03 * i; x, z = math.cos(a) * u, math.sin(a) * u; g = i * 2.3; w = np.array([math.cos(g), 0, math.sin(g)]); c0 = np.array([x, top(x, z) + .006, z]); k.tube([c0 - w * .045, c0 + (0, .005, 0), c0 + w * .045 + np.array([-w[2], 0, w[0]]) * .01], .0068, (LEAF, hexc(0x6a9a3a))[i % 2], 6)
    for i in range(44): a, u = q.random() * 6.28, math.sqrt(q.random()) * .55; x, z = math.cos(a) * u, math.sin(a) * u; k.sculpture([B((0, 0, 0), (.0095, .009, .0095), hexc(0x7fae3f))], .006, .002, 26, at=(x, top(x, z) + .006, z))
    for i in range(130): a, u = q.random() * 6.28, math.sqrt(q.random()) * .56; x, z = math.cos(a) * u, math.sin(a) * u; g = q.random() * 6.28; y = top(x, z) + .0095; s = .006 + .005 * q.random(); o = link('herb', [P(x + math.cos(g + t) * s * w, y + .003 * w, z + math.sin(g + t) * s * w) for t, w in ((0, 1), (1.2, .5), (2.4, 1), (3.6, .5), (4.9, .9))], [(0, 1, 2, 3, 4)]); o.data.update(); (o.data.flip_normals() if o.data.polygons[0].normal.z < 0 else None); k.parts.append((o, (hexc(0x3f7a33), hexc(0x55963f))[i % 2]))
    # a wooden paddle resting in it
    k.rod((.17, top(.17, -.1) + .02, -.1), (.8, Y + .4, -.42), .011, OAK, .013, n=12); k.grain.append((k.parts[-1][0], X)); k.sculpture([B((.13, top(.13, -.08) + .012, -.08), (.075, .012, .05), OAK, (0, .47, 0))], .007, .004, 200)
    # burner on three legs, blue flames, a gas bottle and its hose
    for i in range(3): a = i * 2.094 + .4; c, s = math.cos(a), math.sin(a); k.rod((c * .5, .012, s * .5), (c * .37, Y - .012, s * .37), .0135, IRON, n=10); k.rod((c * .5, 0, s * .5), (c * .5, .014, s * .5), .03, IRON, n=16); k.box(min(c * .37, c * .1) , Y - .03, s * .24 - .008, max(c * .37, c * .1), Y - .014, s * .24 + .008, IRON, .002, 1) if 0 else k.rod((c * .1, Y - .02, s * .1), (c * .46, Y - .02, s * .46), .011, IRON, n=8)
    for rr in (.38, .2): k.tube([(math.cos(a) * rr, Y - .06, math.sin(a) * rr) for a in np.linspace(0, 6.2832, 37)], .014, IRON, 8); [k.turned([(.0095, 0), (.0085, .012), (.0, .036)], (math.cos(a) * rr, Y - .048, math.sin(a) * rr), hexc(0x4f9bf0), 6) for a in np.arange(0, 6.28, .33 if rr > .3 else .6)]
    k.turned([(.001, .0), (.13, .0), (.14, .02), (.14, .36), (.12, .43), (.06, .465), (.03, .47), (.001, .47)], (.98, 0, .4), hexc(0xe0702c), 32); k.turned([(.1415, .15), (.1425, .152), (.1425, .29), (.1415, .292)], (.98, 0, .4), PAPER, 32); k.turned([(.085, .44), (.1, .45), (.1, .53), (.09, .53), (.09, .46)], (.98, 0, .4), hexc(0xc25a22), 24); k.rod((.98, .47, .4), (.98, .54, .4), .016, hexc(0xb88a4a), n=12); k.rod((.95, .53, .4), (1.01, .53, .4), .012, INKY, n=10)
    k.tube([(.965, .525, .4), (.88, .5, .42), (.78, .25, .44), (.68, .03, .42), (.55, .018, .3), (.46, .2, .16), (.385, Y - .06, .05)], .0095, INKY, 8)
    # the table: gingham cloth, bowls, plates, bread and forks
    TX, TZ = -1.22, .1; k.wood(TX - .29, .64, TZ - .4, TX + .29, .668, TZ + .4, OAK, Z, .006); [k.rod((TX + a * .24, 0, TZ + b * .35), (TX + a * .22, .64, TZ + b * .33), .017, WALNUT, .02, n=10) for a in (-1, 1) for b in (-1, 1)]
    for i in range(12):
        for j in range(4): x, z = TX - .24 + j * .12, TZ - .42 + i * .07; e = i in (0, 11); c = (hexc(0xd9472f), hexc(0xef9a86), WHITE)[(i % 2) + (j % 2)]; k.box(x, .668, z, x + .12, .6715, z + .07, c, 0)
    for s in (-1, 1): [k.box(TX - .24 + j * .12, .56, TZ + s * .405 - .003 + (0 if s > 0 else -.012), TX - .12 + j * .12, .6715, TZ + s * .405 + .006 + (0 if s > 0 else -.012), (hexc(0xef9a86), WHITE)[j % 2], 0) for j in range(4)]
    for i in range(8): k.turned([(.001, 0), (.075, 0), (.08, .004), (.118, .016), (.121, .0185), (.08, .0085), (.001, .008)], (TX - .1, .672 + i * .0105, TZ + .24), WHITE if i % 3 else CREAM, 30)
    k.turned([(.001, 0), (.05, 0), (.055, .006), (.092, .06), (.096, .062), (.09, .058), (.05, .012), (.001, .012)], (TX + .13, .672, TZ + .28), TEAL, 30); [k.sculpture([B((0, .03, 0), (.028, .028, .034), hexc(0xf2c22e)), B((0, .03, .034), (.008, .008, .009), hexc(0xf2c22e))], .006, .008, 90, at=(TX + .13 + math.cos(i * 2.1) * .035, .69 + .02 * (i > 2), TZ + .28 + math.sin(i * 2.1) * .035), yaw=i * 1.4) for i in range(4)]
    k.wood(TX - .2, .672, TZ - .3, TX + .22, .688, TZ - .08, WALNUT, X, .006); k.sculpture([limb((TX - .13, .72, TZ - .2), (TX + .12, .72, TZ - .18), .034, .03, hexc(0xc98a45))], .007, .004, 340, cut=[Slab((TX - .09 + i * .05, .765, TZ - .19), (.004, .016, .03), CREAM, .002, (0, .5, 0)) for i in range(5)], ripple=lambda p: .0015 * np.sin(p[:, 0] * 130) * np.sin(p[:, 2] * 120)); [k.turned([(.001, 0), (.03, 0), (.031, .004), (.03, .014), (.001, .015)], (TX + .165, .688 + i * .015, TZ - .13), hexc(0xe3b777), 18) for i in range(3)]
    k.turned([(.001, 0), (.03, 0), (.033, .004), (.036, .11), (.033, .11), (.03, .008), (.001, .008)], (TX + .18, .672, TZ + .1), RUST, 22); [k.rod((TX + .18 + math.cos(i) * .012, .68, TZ + .1 + math.sin(i) * .012), (TX + .18 + math.cos(i) * .034, .85, TZ + .1 + math.sin(i) * .034), .004, CHROME, n=6) for i in range(6)]; [k.box(TX + .18 + math.cos(i) * .035 - .009, .845, TZ + .1 + math.sin(i) * .035 - .002, TX + .18 + math.cos(i) * .035 + .009, .885, TZ + .1 + math.sin(i) * .035 + .002, CHROME, .001, 1) for i in range(6)]
    k.finish('paella', .07, .42, floor=0)
def build(only=None): pan(); save('feast')
