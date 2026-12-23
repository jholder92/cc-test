"""The electric guitars the visiting bands bring, at life size: shaped and bound bodies, a tapered neck
with proper fret spacing, pickups, bridges, tuners and strings. The shapes and headstocks are our own.

Standing on its end: strings towards +z, the neck up +y, the middle of the body at the origin.
+x is the bass side, which is the top edge once somebody is wearing it."""
from kit import *
from stage import MAIN, ACC, BLK, DARK, CHR, smooth, grow
from mathutils.geometry import delaunay_2d_cdt
ROSE, MAPLE, MAHOG, IVORY, PEARL, GOLD, AMBER = hexc(0x3a2318), hexc(0xd9aa66), hexc(0x6e2f1d), hexc(0xefe4c6), hexc(0xe9ece6), hexc(0xd8b25a), hexc(0xc8862c)
BR = -.085                                       # where the strings cross the bridge
V = lambda *a: np.array(a, float)

def edge_distance(line, q):
    a = np.array(line); b = np.roll(a, -1, 0); d = b - a; L = (d ** 2).sum(1); t = np.clip(((q[:, None] - a) * d).sum(2) / L, 0, 1); return np.sqrt((((a + t[..., None] * d) - q[:, None]) ** 2).sum(2)).min(1)
def inside(line, q):
    a = np.array(line); b = np.roll(a, -1, 0); x, y = q[:, None, 0], q[:, None, 1]; c = (a[:, 1] > y) != (b[:, 1] > y); xi = a[:, 0] + (y - a[:, 1]) / np.where(c, b[:, 1] - a[:, 1], 1) * (b[:, 0] - a[:, 0]); return (c & (x < xi)).sum(1) % 2 == 1

def body(k, line, thick, color, arch=0., back=0., edge=.004, bind=None, holes=(), cut=None, step=.014):
    """a body with eased edges, and a carved top if `arch` is given. `color` answers (points, distance in from the edge)"""
    O = np.array(line); rings = [O] + [np.array(grow(line, -edge * f)) for f in (.3, 1.)] + ([np.array(grow(line, -edge - .002))] if bind else [])
    P2 = [O]; E = [(i, (i + 1) % len(O)) for i in range(len(O))]; n0 = len(O)
    for r in rings[1:]:                          # each ring is kept as a line, so the colours change exactly along it
        keep = inside(line, r) & (edge_distance(line, r) > .0006); ids = np.where(keep, n0 + np.cumsum(keep) - 1, -1); E += [(int(ids[i]), int(ids[(i + 1) % len(r)])) for i in range(len(r)) if keep[i] and keep[(i + 1) % len(r)]]; P2.append(r[keep]); n0 += int(keep.sum())
    lo, hi = O.min(0), O.max(0); g = np.stack(np.meshgrid(np.arange(lo[0], hi[0], step), np.arange(lo[1], hi[1], step)), -1).reshape(-1, 2); g = g[inside(line, g)]; g = g[edge_distance(line, g) > edge + step * .4]; P2.append(g)
    hs = []; ringed = len(P2) - 1
    for h in holes:
        a, b = np.array(h), np.array(grow(h, -.0007)); P2[ringed] = P2[ringed][edge_distance(h, P2[ringed]) > .002]; hs.append((a, b))
    for a, b in hs: P2 += [a, b]
    Q = np.concatenate(P2); fine = delaunay_2d_cdt([Vector(q) for q in Q], E, [], 0, 1e-6); v2 = np.array([tuple(q) for q in fine[0]]); F = [tuple(f) for f in fine[2]]
    c = v2[[list(f) for f in F]].mean(1); F = [f for f, ok in zip(F, inside(line, c)) if ok]; d = edge_distance(line, v2); d[d < 2e-5] = 0
    sunk = np.zeros(len(v2), bool)
    for a, b in hs: sunk |= inside(a, v2) & (edge_distance(a, v2) > .0004)
    ease = edge - np.sqrt(np.maximum(edge ** 2 - np.maximum(edge - d, 0) ** 2, 0)); bow = lambda k: k * (lambda t: t * t * (3 - 2 * t))(np.clip((d - .012) / .06, 0, 1))
    top = thick / 2 - ease + bow(arch) - (cut(v2) if cut is not None else 0); top[sunk] -= .006; low = -thick / 2 + ease - bow(back)
    N = len(v2); rim = [i for i in range(N) if d[i] == 0]; loop = [int(np.argmin(((v2 - q) ** 2).sum(1))) for q in O]
    # the side: a band of binding if there is one, then lacquer
    def side(z): return [P(*v2[i], z(i)) for i in loop]
    VV = [P(*v2[i], top[i]) for i in range(N)] + [P(*v2[i], low[i]) for i in range(N)]; col = np.concatenate([color(v2, d, 1), color(v2, d, -1)]); col[:N][sunk] = BLK
    if bind: col[:N][d < edge + .0004] = IVORY; col[N:][d < edge * .5] = IVORY if bind > 1 else col[N:][d < edge * .5]
    FF = [f for f in F] + [tuple(N + i for i in f[::-1]) for f in F]; M = len(loop); b0 = 2 * N; zs = [lambda i: top[i], *([lambda i: top[i] - .0055, lambda i: top[i] - .0056] if bind else []), *([lambda i: low[i] + .0045, lambda i: low[i] + .0044] if bind and bind > 1 else []), lambda i: low[i]]
    paint = [IVORY, IVORY, None, None, IVORY, IVORY][:len(zs)] if bind and bind > 1 else [IVORY, IVORY, None, None] if bind else [None, None]; cs = [col]
    for z, q in zip(zs, paint): VV += side(z); cs.append(np.tile(q, (M, 1)) if q else color(v2[loop], d[loop], 0))
    for r in range(len(zs) - 1): FF += [(b0 + r * M + i, b0 + r * M + (i + 1) % M, b0 + (r + 1) * M + (i + 1) % M, b0 + (r + 1) * M + i) for i in range(M)]
    ob = link('body', VV, FF); import bmesh
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    C = np.concatenate(cs); k.parts.append((ob, lambda p: C)); return lambda x, y: float(top[np.argmin(((v2 - (x, y)) ** 2).sum(1))])
def flat(k, line, z0, z1, color, ease=.0008):
    """a thin plate: scratchplates, covers"""
    n = len(line); ob = link('plate', [P(x, y, z) for z in (z0, z1) for x, y in line], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)])
    import bmesh; bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free(); return k.add(ob, color, ease, 1)
def layered(k, line, z, color=PEARL, line2=BLK):
    """a three-ply scratchplate: a dark line shows round its bevelled edge"""
    flat(k, line, z, z + .0012, line2, 0); flat(k, grow(line, -.0011), z + .0012, z + .0024, color, 0)
def rows(k, sec, color):
    """a solid drawn as cross-sections"""
    n = len(sec[0]); v = [P(*p) for s in sec for p in s]; f = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(sec) - 1) for i in range(n)] + [tuple(range(n))[::-1], tuple((len(sec) - 1) * n + i for i in range(n))]
    ob = link('rows', v, f); import bmesh; bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free(); k.parts.append((ob, color)); return ob
def place(k, a, b, at, ry=0.):
    """turn parts a to b of the kit to stand out of the front of the guitar, at a point on it"""
    for o, _ in k.parts[a:b]: o.rotation_euler = (-math.pi / 2, 0, 0); o.location = P(*at); active(o); bpy.ops.object.transform_apply(location=True, rotation=True)
def spun(k, prof, at, color, n=20): a = len(k.parts); k.turned(prof, (0, 0, 0), color, n); place(k, a, a + 1, at)

def neck(k, nut, F, frets, w0, w1, board, wood, dots, bound=False, deep=(.0195, .0225), heel=None, strings=6):
    """the neck, its fingerboard with a slight camber, the frets and the markers. Gives back a function: where fret i sits"""
    L = nut - BR; at = lambda i: nut - L * (1 - 2 ** (-i / 12)); end = at(frets + .55); half = lambda y: (w0 + (w1 - w0) * (nut - y) / (nut - end)) / 2; cam = lambda x, y: .0014 * (1 - (x / half(y)) ** 2)
    sec = []
    for y in np.linspace(nut, min(heel or 1, end + .0015), 7):
        h = half(y); u = (nut - y) / (nut - end); d = deep[0] + (deep[1] - deep[0]) * u; sec.append([(h * math.cos(a), y, F - d * math.sin(a) ** .85) for a in np.linspace(0, math.pi, 11)])
    rows(k, sec, wood)
    bs = []
    for y in np.linspace(end, nut, 7): h = half(y); bs.append([(-h, y, F), (h, y, F), (h, y, F + .0046)] + [(h * q, y, F + .0052 + cam(h * q, y)) for q in (.86, .45, 0, -.45, -.86)] + [(-h, y, F + .0046)])
    rows(k, bs, board)
    if bound: [rows(k, [[(s * (half(y) - .0006), y, F + .0003), (s * (half(y) + .0011), y, F + .0003), (s * (half(y) + .0011), y, F + .0047), (s * (half(y) - .001), y, F + .0057)] for y in np.linspace(end, nut, 5)], IVORY) for s in (-1, 1)]
    for i in range(1, frets + 1): y = at(i); h = half(y) - .0002; rows(k, [[(x, y - .0012, F + .0050 + cam(x, y)), (x, y - .0006, F + .0068 + cam(x, y)), (x, y + .0006, F + .0068 + cam(x, y)), (x, y + .0012, F + .0050 + cam(x, y))] for x in (-h, -h * .5, 0, h * .5, h)], CHR)
    for i in [q for q in (3, 5, 7, 9, 12, 15, 17, 19, 21) if q <= frets]:
        y = (at(i) + at(i - 1)) / 2; z = F + .0052
        if dots == 'block': h = half(y) * .74; g = (at(i - 1) - at(i)) * .36; rows(k, [[(x, y - g, z + cam(x, y) - .001), (x, y - g, z + cam(x, y) + .0003), (x, y + g, z + cam(x, y) + .0003), (x, y + g, z + cam(x, y) - .001)] for x in (-h, -h * .4, h * .4, h)], PEARL)
        else:
            for x in ((-.0095, .0095) if i == 12 else (0,)): spun(k, [(.0001, .0), (.0032, .0), (.0031, .0004), (.0001, .0005)], (x, y, z + cam(x, y)), PEARL if board == ROSE else BLK, 12)
        spun(k, [(.0001, 0), (.0012, 0), (.0001, .0004)], (0, 0, 0), PEARL if board == ROSE else BLK, 8); o = k.parts[-1][0]; o.rotation_euler = (0, math.pi / 2, 0); o.location = P(half(y) + .0002, y, F + .0026); active(o); bpy.ops.object.transform_apply(location=True, rotation=True)
    k.box(-w0 / 2, nut - .0005, F - .001, w0 / 2, nut + .004, F + .0085, IVORY, .0008, 1); return at, half

def tuner(k, x, y, z, s, back, button, big=1.):
    """a string post on the face, a sealed case behind and a button out to the side"""
    spun(k, [(.0062 * big, 0), (.0062 * big, .0014), (.0035 * big, .002), (.0032 * big, .011), (.0036 * big, .0135), (.0001, .0138)], (x, y, z), CHR, 14); k.box(x - .0075 * big, y - .0095 * big, back - .0105, x + .0075 * big, y + .0095 * big, back + .0005, CHR, .0025, 2)
    k.rod((x, y, back - .005), (x + s * .024 * big, y, back - .005), .002 * big, CHR, n=8); X = x + s * .031 * big; k.parts.append((Blob_mesh((X, y, back - .005), (.0085 * big, .0065 * big, .0036 * big)), button))
def Blob_mesh(at, size): bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=8, radius=1); o = bpy.context.object; o.scale = (size[0], size[2], size[1]); o.location = P(*at); active(o); bpy.ops.object.transform_apply(location=True, scale=True); return o
def tilt(k, first, y, z, a):
    """lean everything added since `first` back about a line across the nut"""
    M = Matrix.Translation(P(0, y, z)) @ Matrix.Rotation(-a, 4, 'X') @ Matrix.Translation(-P(0, y, z))
    for o, _ in k.parts[first:]: o.data.transform(M)
def strings(k, n, nut, F, w0, wb, zb, posts, a, fat=1., tail=None):
    ca, sa = math.cos(a), math.sin(a)
    for i in range(n):
        u = i / (n - 1) - .5; r = (.00042 + .0005 * (u + .5)) * fat; px, py, pz = posts[i]; dy = py - nut; q = (px, nut + dy * ca + (pz - F) * sa, F - dy * sa + (pz - F) * ca); col = hexc(0xd9d6cf) if u < .1 else hexc(0xc7b48e)
        k.tube([*([(u * wb, tail[0], tail[1])] if tail else []), (u * wb, BR, zb), (u * w0 * .84, nut + .002, F + .0092), q], r, col, 4); k.tube([(q[0] + .0042 * math.cos(t), q[1] + .0042 * math.sin(t), q[2] - .0012 + t * .00022) for t in np.linspace(0, 12.6, 11)], r * 1.05, col, 4)
def humbucker(k, y, z, cover, ring=BLK, w=.0345):
    k.box(-w - .0085, y - .0215, z - .002, w + .0085, y + .0215, z + .0045, ring, .0025, 2); k.box(-w, y - .018, z, w, y + .018, z + .0105, cover, .0028, 3)
    for i in range(6): spun(k, [(.0001, .0014), (.0022, .0014), (.0027, 0)], ((i - 2.5) * .0104, y + .0088, z + .0098), CHR if cover != CHR else hexc(0x9a9ea3), 10)
    for s in (-1, 1): spun(k, [(.0001, .0012), (.0016, .001), (.0021, 0)], (s * (w + .0052), y, z + .0045), CHR, 8)
def coil(k, y, z, slant=0., color=PEARL):
    """a single coil in a round-ended cover"""
    a = len(k.parts); line = [(math.cos(t) * .0085 + (.0335 if math.cos(t) > 0 else -.0335), math.sin(t) * .009) for t in np.linspace(0, 6.283, 25)[:-1]]; flat(k, line, z, z + .0095, color, .0018)
    for i in range(6): spun(k, [(.0001, .0009), (.0021, .0009), (.0024, 0)], ((i - 2.5) * .0104, 0, z + .0095), hexc(0xaeb2b6), 10)
    M = Matrix.Translation(P(0, y, 0)) @ Matrix.Rotation(slant, 4, 'Y'); [o.data.transform(M) for o, _ in k.parts[a:]]
def knob(k, x, y, z, color, hat=True):
    if hat: spun(k, [(.0001, .0), (.0128, 0), (.0128, .0022), (.0098, .0042), (.0092, .0152), (.0084, .0162), (.0001, .0162)], (x, y, z), color, 18); k.box(x - .0008, y + .001, z + .016, x + .0008, y + .0082, z + .0166, IVORY if color != IVORY else BLK, 0)
    else: spun(k, [(.0001, 0), (.0125, 0), (.0122, .0035), (.0088, .0058), (.0082, .015), (.0072, .0158), (.0001, .0158)], (x, y, z), color, 18); k.box(x - .0006, y + .001, z + .0156, x + .0006, y + .0068, z + .0161, BLK if color != BLK else IVORY, 0)
def switch(k, x, y, z, tip=IVORY, lean=.35):
    spun(k, [(.0001, .0025), (.0055, .0025), (.0075, .0012), (.0078, 0)], (x, y, z), CHR, 18); k.rod((x, y, z), (x, y + math.sin(lean) * .013, z + math.cos(lean) * .013), .0016, CHR, n=8); k.parts.append((Blob_mesh((x, y + math.sin(lean) * .0155, z + math.cos(lean) * .0155), (.0034, .0034, .0048)), tip))
def bridge_bar(k, z, wide=.052, tail=-.128):
    """a bridge on two posts with a saddle for each string, and a bar behind it that anchors them"""
    k.box(-.041, BR - .0055, z + .005, .041, BR + .0055, z + .0135, CHR, .0028, 3); [spun(k, [(.0078, .0022), (.0078, .0055), (.0035, .0058), (.0035, .014), (.0001, .0145)], (s * .0365, BR, z), CHR, 18) for s in (-1, 1)]
    for i in range(6): x = (i - 2.5) * wide / 5; rows(k, [[(x + d, BR - .0036, z + .0132), (x + d, BR, z + .0163), (x + d, BR + .0036, z + .0132)] for d in (-.0033, .0033)], GOLD if False else hexc(0xb4b9be))
    for s in (-1, 1): spun(k, [(.0088, 0), (.0088, .009), (.0066, .0135), (.0001, .0142)], (s * .041, tail, z), CHR, 20)
    k.box(-.041, tail - .0066, z + .0042, .041, tail + .0066, z + .0125, CHR, .004, 3)
def screws(k, pts, z): [spun(k, [(.0001, .0008), (.0014, .0008), (.0021, 0)], (x, y, z), CHR, 8) for x, y in pts]
def button(k, at, d):
    d = V(*d); at = V(*at); k.rod(tuple(at), tuple(at + d * .009), .0034, CHR, n=12); k.rod(tuple(at + d * .009), tuple(at + d * .0125), .0066, CHR, n=16, ease=.001)
def f_hole(s, x=.103, y=.02, h=.062):
    """one long scroll, round at both ends"""
    mid = [(0., 1.), (.016, .88), (.012, .55), (.0, .15), (-.006, -.2), (-.01, -.6), (.004, -.9), (.016, -1.)]; w = (.0052, .0058, .0062, .0064, .0066, .0062, .0056, .005); c = [(a + 0, b * h) for a, b in mid]; L, R = [], []
    for i, (a, b) in enumerate(c): p, q = V(*c[max(i - 1, 0)]), V(*c[min(i + 1, 7)]); t = (q - p) / np.linalg.norm(q - p); m = V(-t[1], t[0]) * w[i] * .62; L.append((a + m[0], b + m[1])); R.append((a - m[0], b - m[1]))
    return [(s * (x + a), y + b) for a, b in smooth(L + R[::-1], 3)]
def lacquer(rim=.5, spread=.05, mid=1.):
    """the dyed colour, burning down to dark at the edges"""
    def f(p, d, side): k = (rim + (mid - rim) * np.clip((d - .004) / spread, 0, 1) ** .8) if side >= 0 else np.full(len(p), max(rim, .55)); k = np.maximum(k, .02); return np.stack([k, 0 * k, 0 * k], 1)
    return f
def burst(p, d, side):
    """amber in the middle through red to nearly black at the edge"""
    t = np.clip((d - .003) / .075, 0, 1) if side > 0 else np.full(len(p), .16); q = np.array([hexc(0x1c0f0a), hexc(0x5a1a0c), hexc(0xa8471a), hexc(0xe09a3a), hexc(0xf2bd5c)]); x = np.linspace(0, 1, 5) ** 1.15
    flame = 1 + (.055 * np.sin(p[:, 1] * 420 + 2.2 * np.sin(p[:, 0] * 31)) * np.clip(t * 1.4 - .3, 0, 1) if side > 0 else 0); return np.stack([np.interp(t, x, q[:, j]) for j in range(3)], 1) * np.reshape(flame, (-1, 1) if side > 0 else (1,))
def plain(p, d, side): return np.tile(MAIN, (len(p), 1))
def head(k, line, F, thick, face, wood, bound=False):
    """a headstock: a dark or dyed face on the neck's own wood"""
    flat(k, line, F - thick, F, wood, .0015)
    if bound: flat(k, grow(line, .0009), F - .003, F + .0006, IVORY, 0)
    if face: flat(k, grow(line, -.0009), F, F + .0012, face, 0)
HEAD3 = lambda n: [(-.0215, n + .002), (-.026, n + .02), (-.037, n + .04), (-.0385, n + .085), (-.0425, n + .125), (-.0405, n + .148), (-.02, n + .142), (0, n + .156), (.02, n + .142), (.0405, n + .148), (.0425, n + .125), (.0385, n + .085), (.037, n + .04), (.026, n + .02), (.0215, n + .002)]
HEAD6 = lambda n, k=1.: [(-.0215, n + .002), (-.0245, n + .022 * k), (-.043, n + .04 * k), (-.047, n + .062 * k), (-.035, n + .08 * k), (-.03, n + .12 * k), (-.028, n + .15 * k), (-.034, n + .172 * k), (-.02, n + .192 * k), (.006, n + .19 * k), (.021, n + .172 * k), (.0245, n + .12 * k), (.027, n + .06 * k), (.0245, n + .022 * k), (.0215, n + .002)]
curve = lambda pts, per=5: smooth(pts, per)

def three_a_side(k, nut, F, wood, face, btn, bound=False, w0=.043, a=.26):
    i0 = len(k.parts); posts = []; head(k, [HEAD3(nut)[0]] + curve(HEAD3(nut), 4)[4:-4] + [HEAD3(nut)[-1]], F, .0145, face, wood, bound)
    for i in range(6): s = -1 if i < 3 else 1; j = i if s < 0 else 5 - i; j = 2 - j if False else j; x, y = s * (.0195 + .0022 * j), nut + .044 + (2 - j if False else j) * .036; posts.append((x, y, F + .010)); tuner(k, x, y, F + .001, s, F - .0145, btn)
    flat(k, curve([(0, nut + .012), (-.009, nut + .017), (-.0075, nut + .034), (0, nut + .046), (.0075, nut + .034), (.009, nut + .017)], 4), F + .001, F + .0028, BLK if face != BLK else IVORY, .0004); tilt(k, i0, nut, F, a); return posts, a
def in_line(k, nut, F, wood, n=6, big=1., face=None):
    i0 = len(k.parts); posts = []; L = HEAD6(nut, 1. if n == 6 else 1.2); head(k, [L[0]] + curve(L, 4)[4:-4] + [L[-1]], F - .004, .0135, face, wood)
    for i in range(n): j = n - 1 - i; y = nut + (.036 + j * .0245 if n == 6 else .046 + j * .044); x = .0135 - .001 * j; posts.append((x, y, F + .006)); tuner(k, x, y, F - .0035, 1, F - .0175, CHR, big)
    for y in ((nut + .075,) if n == 6 else (nut + .1,)): k.rod((-.006, y, F - .003), (-.006, y, F + .003), .0022, CHR, n=8); k.box(-.0105, y - .0016, F + .002, -.0015, y + .0016, F + .0045, CHR, .0005, 1)
    return posts, 0.

def semi():
    """a thin hollow body with two rounded horns, bound all round, a pair of covered pickups and block markers"""
    reset(); k = Kit(); h = [(.0275, .137), (.046, .142), (.062, .172), (.086, .213), (.124, .226), (.157, .2), (.162, .145), (.142, .088), (.129, .032), (.146, -.004), (.184, -.062), (.202, -.135), (.165, -.212), (.092, -.252)]; line = smooth(h + [(0, -.258)] + [(-x, y) for x, y in h[::-1]], 6)
    T = .042; z = body(k, line, T, lacquer(.62, .06), .0085, .007, .0035, 2, [f_hole(1), f_hole(-1)]); F = T / 2 + .0085; nut = .57
    at, half = neck(k, nut, F, 22, .043, .056, ROSE, MAIN, 'block', True); rows(k, [[(-.028, y, F - .001), (.028, y, F - .001), (.027, y, -.012 - q), (.02, y, -.019 - q), (-.02, y, -.019 - q), (-.027, y, -.012 - q)] for y, q in ((.085, .0), (.14, .0), (.165, -.012))], MAIN)
    for y in (.056, -.038): humbucker(k, y, z(0, y) - .0005, CHR)
    zb = z(0, BR); bridge_bar(k, zb - .001, tail=-.13); guard = curve([(-.031, .1), (-.062, .09), (-.09, .05), (-.082, -.02), (-.062, -.072), (-.047, -.074), (-.044, -.02), (-.0435, .06)], 5); layered(k, guard, zb + .0045, BLK, IVORY); k.rod((-.066, -.02, z(-.066, -.02)), (-.066, -.02, zb + .005), .0025, CHR, n=8)
    for x, y in ((-.088, -.108), (-.126, -.086), (-.112, -.158), (-.15, -.135)): knob(k, x, y, z(x, y) - .0005, AMBER)
    switch(k, -.142, .19, z(-.142, .19) - .001, IVORY); spun(k, [(.0001, .001), (.0035, .001), (.004, .0035), (.0068, .0035), (.0072, 0)], (-.166, -.175, z(-.16, -.17)), CHR, 16)
    posts, a = three_a_side(k, nut, F, MAIN, BLK, CHR, True); strings(k, 6, nut, F, .043, .052, zb + .0163, posts, a, tail=(-.13, zb + .011)); button(k, (0, -.257, 0), (0, -1, 0)); button(k, (.0, .15, -.019), (0, .25, -.97)); k.done('guitar_semi', .035, None, .62, .6)

def solid(name='guitar_solid'):
    """a contoured double cutaway, three single coils, a sprung bridge with its arm"""
    reset(); k = Kit(); line = smooth([(.0285, .122), (.05, .128), (.07, .158), (.09, .205), (.118, .237), (.146, .222), (.146, .165), (.127, .095), (.118, .035), (.133, -.025), (.158, -.095), (.15, -.175), (.095, -.222), (.0, -.226), (-.085, -.222), (-.142, -.185), (-.155, -.115), (-.132, -.045), (-.112, .015), (-.118, .068), (-.134, .13), (-.124, .172), (-.098, .172), (-.074, .137), (-.05, .108), (-.0285, .104)], 6)
    T = .044; fore = lambda q: .011 * np.clip(((q[:, 0] - .085) * .7 - (q[:, 1] + .1) * .72) / .075, 0, 1) ** 1.3 * (q[:, 0] > .02); body(k, line, T, plain, edge=.0095, cut=fore); F = T / 2 + .0045; nut = .605
    at, half = neck(k, nut, F, 21, .042, .056, MAPLE if name.endswith('m') else ROSE, MAPLE, 'dot', heel=.094); G = T / 2 - .0002
    layered(k, smooth([(.034, .1), (.05, .112), (.075, .15), (.1, .15), (.104, .095), (.092, .03), (.075, -.03), (.06, -.066), (-.045, -.064), (-.062, -.09), (-.098, -.16), (-.128, -.158), (-.13, -.115), (-.108, -.045), (-.092, .015), (-.094, .07), (-.105, .118), (-.088, .13), (-.062, .1), (-.034, .09)], 5), G, ACC, BLK); g = G + .0022
    for y, s in ((.041, 0), (-.006, 0), (-.052, .17)): coil(k, y, g - .001, s, IVORY if name != 'x' else BLK)
    for x, y in ((-.078, -.062), (-.097, -.098), (-.112, -.135)): knob(k, x, y, g, IVORY, False)
    k.box(-.0705, -.052, g, -.0685, -.022, g + .0006, BLK, 0); k.box(-.0712, -.05, g, -.0678, -.0465, g + .009, IVORY, .001, 1); screws(k, [(.09, .14), (.098, .08), (.082, .015), (.062, -.055), (-.05, -.074), (-.122, -.15), (-.12, -.09), (-.098, -.01), (-.09, .06), (-.09, .12)], g)
    k.box(-.041, BR - .024, G - .001, .041, BR + .017, G + .003, CHR, .002, 2)                     # the bridge, six saddles and the arm
    for i in range(6): x = (i - 2.5) * .0105; k.box(x - .0046, BR - .012, G + .003, x + .0046, BR + .0035, G + .0085, hexc(0xb9bec3), .0012, 2); k.rod((x, BR - .023, G + .0055), (x, BR - .012, G + .0055), .0011, CHR, n=6)
    k.box(-.041, BR - .025, G, .041, BR - .0225, G + .0095, CHR, .0008, 1); screws(k, [((i - 2.5) * .0142, BR + .0125) for i in range(6)], G + .003); k.tube([(-.035, BR + .008, G + .002), (-.037, BR + .009, G + .018), (-.047, BR - .004, G + .028), (-.062, BR - .055, G + .033), (-.068, BR - .1, G + .034)], .0024, CHR, 8); k.parts.append((Blob_mesh((-.069, BR - .108, G + .034), (.0045, .012, .0045)), IVORY))
    jack = smooth([(-.128, -.178), (-.118, -.17), (-.105, -.185), (-.1, -.203), (-.108, -.208), (-.122, -.196)], 4); flat(k, jack, G - .001, G + .0022, CHR, .001); spun(k, [(.0001, .0005), (.0038, .0005), (.0045, .003), (.006, .003), (.0065, 0)], (-.1135, -.1885, G + .002), CHR, 14)
    posts, a = in_line(k, nut, F, MAPLE); strings(k, 6, nut, F, .042, .0525, G + .0092, posts, a, tail=(BR - .016, G + .007)); button(k, (0, -.226, 0), (0, -1, 0)); button(k, (.122, .236, 0), (.2, .98, 0)); k.done(name, .035, None, .62, .6)

def offset():
    """a slanted, comfortable body with a tortoiseshell scratchplate, two wide flat pickups and a long vibrato plate"""
    reset(); k = Kit(); line = smooth([(.0285, .122), (.05, .124), (.074, .15), (.1, .192), (.128, .206), (.15, .182), (.147, .12), (.13, .055), (.124, .0), (.138, -.055), (.16, -.12), (.152, -.195), (.1, -.246), (.02, -.25), (-.07, -.232), (-.135, -.182), (-.158, -.11), (-.146, -.035), (-.124, .025), (-.124, .078), (-.134, .128), (-.118, .166), (-.09, .158), (-.068, .125), (-.048, .106), (-.0285, .104)], 6)
    T = .042; fore = lambda q: .01 * np.clip(((q[:, 0] - .085) * .7 - (q[:, 1] + .12) * .72) / .075, 0, 1) ** 1.3 * (q[:, 0] > .02); body(k, line, T, plain, edge=.0095, cut=fore); F = T / 2 + .0045; nut = .605; neck(k, nut, F, 21, .042, .056, ROSE, MAPLE, 'dot', True, heel=.094); G = T / 2 - .0002
    guard = grow(smooth([(.034, .1), (.052, .11), (.08, .145), (.112, .165), (.125, .14), (.118, .07), (.098, .0), (.075, -.05), (.05, -.078), (-.05, -.074), (-.072, -.115), (-.108, -.158), (-.134, -.142), (-.137, -.08), (-.12, -.01), (-.104, .035), (-.106, .09), (-.112, .128), (-.092, .135), (-.066, .105), (-.034, .088)], 5), 0)
    shell = lambda p: np.array([hexc(0x4a1a12)] * len(p)) * (1 + .55 * np.array([noise.noise(Vector(q * 60)) for q in p]))[:, None] + .02; flat(k, guard, G, G + .0012, IVORY, 0); flat(k, grow(guard, -.0011), G + .0012, G + .0024, shell, 0); g = G + .0022
    for y in (.036, -.044): k.box(-.0465, y - .019, g - .001, .0465, y + .019, g + .0062, IVORY, .0025, 2); [spun(k, [(.0001, .001), (.0022, .001), (.0026, 0)], ((i - 2.5) * .0104, y, g + .0062), CHR, 10) for i in range(6)]
    for x, y in ((-.098, -.088), (-.114, -.126)): knob(k, x, y, g, BLK, False)
    switch(k, -.112, .098, g, IVORY); k.box(-.092, BR - .0045, G + .003, .0, BR - .0045, G + .003, CHR, 0) if False else None
    k.box(-.039, BR - .006, G + .0012, .039, BR + .006, G + .0085, CHR, .002, 2); [k.rod(((i - 2.5) * .0105 - .0036, BR, G + .0092), ((i - 2.5) * .0105 + .0036, BR, G + .0092), .0032, hexc(0xb4b9be), n=12) for i in range(6)]
    flat(k, smooth([(-.03, -.122), (.03, -.122), (.029, -.17), (.018, -.214), (-.018, -.214), (-.029, -.17)], 4), G - .0005, G + .0026, CHR, .0012); k.box(-.031, -.139, G + .002, .031, -.126, G + .0085, CHR, .002, 2); screws(k, [(-.024, -.15), (.024, -.15), (0, -.205), (-.017, -.19), (.017, -.19)], G + .0026)
    k.tube([(-.02, -.15, G), (-.022, -.148, G + .02), (-.036, -.155, G + .028), (-.06, -.19, G + .032), (-.07, -.222, G + .033)], .0024, CHR, 8); k.parts.append((Blob_mesh((-.0725, -.23, G + .033), (.0045, .011, .0045)), IVORY))
    posts, a = in_line(k, nut, F, MAPLE, face=MAIN); strings(k, 6, nut, F, .042, .0525, G + .0122, posts, a, tail=(-.133, G + .0085)); button(k, (.02, -.25, 0), (0, -1, 0)); button(k, (.13, .206, 0), (.2, .98, 0)); k.done('guitar_offset', .035, None, .62, .6)

def single():
    """a carved maple top on mahogany, one cutaway, burst from amber to nearly black"""
    reset(); k = Kit(); line = smooth([(.0275, .165), (.055, .186), (.092, .194), (.128, .172), (.143, .125), (.134, .072), (.112, .03), (.118, -.012), (.152, -.066), (.166, -.132), (.142, -.202), (.08, -.24), (0, -.246), (-.08, -.24), (-.142, -.202), (-.166, -.132), (-.152, -.066), (-.118, -.012), (-.11, .03), (-.124, .076), (-.136, .118), (-.128, .148), (-.108, .15), (-.09, .118), (-.066, .093), (-.042, .09), (-.0275, .106)], 6)
    T = .046; z = body(k, line, T, burst, .0115, 0, .0035, 1, step=.0095); F = T / 2 + .0105; nut = .585; neck(k, nut, F, 22, .043, .056, ROSE, MAHOG, 'block', True); rows(k, [[(-.028, y, F - .001), (.028, y, F - .001), (.027, y, -.014 - q), (.02, y, -.021 - q), (-.02, y, -.021 - q), (-.027, y, -.014 - q)] for y, q in ((.08, .0), (.165, .0), (.19, -.014))], MAHOG)
    for y in (.058, -.036): humbucker(k, y, z(0, y) - .0005, CHR, IVORY)
    zb = z(0, BR); bridge_bar(k, zb - .001, tail=-.13); layered(k, curve([(-.031, .092), (-.055, .078), (-.083, .03), (-.08, -.02), (-.058, -.066), (-.046, -.068), (-.0435, .0), (-.0435, .06)], 5), zb + .0035, IVORY, BLK); k.rod((-.066, -.02, z(-.066, -.02)), (-.066, -.02, zb + .004), .0025, CHR, n=8)
    for x, y in ((-.078, -.128), (-.118, -.1), (-.092, -.176), (-.134, -.148)): knob(k, x, y, z(x, y) - .0008, AMBER)
    switch(k, .092, .142, z(.092, .142) + .0005, IVORY); spun(k, [(.0105, 0), (.0125, 0), (.0125, .0012), (.0105, .0014)], (.092, .142, z(.092, .142) - .0004), IVORY, 24)
    posts, a = three_a_side(k, nut, F, MAHOG, BLK, IVORY, True); strings(k, 6, nut, F, .043, .052, zb + .0163, posts, a, tail=(-.13, zb + .011)); button(k, (0, -.246, 0), (0, -1, 0)); button(k, (.105, .188, 0), (.4, .9, 0)); k.done('guitar_single', .035, None, .62, .6)

def bass():
    """a long-horned body, a split pickup and a second by the bridge, four big open tuners"""
    reset(); k = Kit(); line = smooth([(.031, .13), (.055, .138), (.08, .178), (.106, .236), (.134, .262), (.158, .24), (.154, .17), (.134, .095), (.124, .03), (.138, -.03), (.163, -.1), (.156, -.185), (.1, -.236), (.0, -.242), (-.085, -.238), (-.145, -.198), (-.162, -.125), (-.142, -.05), (-.12, .01), (-.122, .065), (-.14, .13), (-.13, .176), (-.102, .176), (-.076, .14), (-.052, .114), (-.031, .11)], 6)
    T = .044; fore = lambda q: .011 * np.clip(((q[:, 0] - .09) * .7 - (q[:, 1] + .11) * .72) / .075, 0, 1) ** 1.3 * (q[:, 0] > .02); body(k, line, T, lacquer(.18, .055), edge=.0095, cut=fore); F = T / 2 + .0055; nut = .845; neck(k, nut, F, 24, .041, .062, ROSE, MAPLE, 'dot', heel=.088, deep=(.021, .025)); G = T / 2 - .0002
    layered(k, smooth([(.038, .1), (.058, .114), (.088, .16), (.116, .19), (.128, .165), (.118, .09), (.1, .03), (.08, -.02), (.05, -.045), (-.03, -.05), (-.062, -.092), (-.1, -.162), (-.13, -.16), (-.134, -.11), (-.112, -.04), (-.096, .02), (-.098, .075), (-.11, .13), (-.092, .138), (-.066, .108), (-.038, .092)], 5), G, ACC, BLK); g = G + .0022
    for x, y in ((.0195, .034), (-.0195, .006)): k.box(x - .0285, y - .0135, g - .001, x + .0285, y + .0135, g + .0105, BLK, .003, 2); [spun(k, [(.0001, .001), (.0024, .001), (.0028, 0)], (x + d, y, g + .0105), CHR, 10) for d in (-.0195, -.0105, .0085, .0185)]
    k.box(-.044, -.05, G, .044, -.032, g + .0085, BLK, .003, 2); [spun(k, [(.0001, .001), (.0024, .001), (.0028, 0)], (x, -.041, g + .0085), CHR, 10) for x in (-.033, -.024, -.0135, -.0045, .0055, .0145, .0245, .0335)]
    for x, y in ((-.09, -.078), (-.105, -.112), (-.118, -.142)): knob(k, x, y, g, BLK, False)
    k.box(-.041, BR - .038, G - .001, .041, BR + .016, G + .0026, CHR, .0015, 2); k.box(-.041, BR - .04, G, .041, BR - .0365, G + .014, CHR, .001, 1)
    for i in range(4): x = (i - 1.5) * .0185; k.rod((x - .0078, BR, G + .0085), (x + .0078, BR, G + .0085), .0045, hexc(0xb9bec3), n=16); k.rod((x, BR - .037, G + .007), (x, BR, G + .008), .0014, CHR, n=6)
    posts, a = in_line(k, nut, F, MAPLE, 4, 1.65); strings(k, 4, nut, F, .041, .0555, G + .013, posts, a, 2.1, (BR - .036, G + .008)); button(k, (0, -.242, 0), (0, -1, 0)); button(k, (.138, .261, 0), (.2, .98, 0)); k.done('bass_guitar', .035, None, .62, .6)

TWEAK = {}
def keep_all():
    """kept with the visiting acts, and only fetched when a band is on its way"""
    save('stars/guitars', True)
def build(): semi(); solid(); offset(); single(); bass(); keep_all()
if __name__ == '__main__':
    import sys; want = [a for a in sys.argv if a in ('semi', 'solid', 'offset', 'single', 'bass')]; [globals()[w]() for w in want]; keep_all()
