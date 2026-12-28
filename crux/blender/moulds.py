"""The iPhone game's climbing holds: a few designs of every kind, sculpted finely, with crisp lips, a
recessed steel bolt, glossy patches where nobody is meant to hold on, and a place for chalk to gather.
Each comes twice, for close up and for far away. Written straight to ios/Data/moulds.gym.

Run with:  python blender/moulds.py
"""
import json, os, struct, sys, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from holds import SIZE
W = (1, 1, 1); TRIS = dict(jug=(1900, 280), sloper=(1100, 170), pinch=(1200, 170), pocket=(1600, 240), edge=(1000, 160), crimp=(760, 120), foot=(420, 70))
class Cut:
    """everything on the side of a flat face that `n` points to"""
    def __init__(s, at, n): s.at = np.array(at, float); n = np.array(n, float); s.n = n / np.linalg.norm(n)
    def dist(s, p): return -((p - s.at) @ s.n)
class Hoop(Blob):
    """a ring of rope: R across, r thick, squashed upright by `k`"""
    def __init__(s, at, R, r, k=1.): super().__init__(at, (R + r, (R + r) * k, r), W); s.Rr = R, r, k
    def dist(s, p):
        R, r, k = s.Rr; q = p - s.at; return np.hypot(np.hypot(q[:, 0], q[:, 1] / k) - R, q[:, 2]) - r
SHAPES = {}
def design(kind):
    def f(g): SHAPES.setdefault(kind, []).append(g); return g
    return f
# each gives: what is added, what is cut away, where the bolt goes (x, y, how deep its head sits), how soft the edges are, and which part is glossy
def box(w, h, d): return lambda x, y, z, a, b, c, **q: B((x * w, y * h, z * d), (a * w, b * h, c * d), W, **q)
@design('jug')
def bowl(w, h, d):
    e = box(w, h, d); return [e(0, -.18, 0, 1, .92, .96), e(0, .1, .3, .82, .62, .72)], [e(0, .98, .44, .72, .74, .46), Cut((0, -.86 * h, 0), (0, -1, -.35))], (0, -.34 * h, .5 * d), .008, lambda p: p[:, 1] < -.3 * h - .5 * (p[:, 2] - .5 * d)
@design('jug')
def horn(w, h, d):
    pts = [(-.8, -.35, .16, .30), (-.52, -.42, .30, .46), (-.15, -.34, .40, .52), (.22, -.06, .46, .45), (.52, .3, .46, .32), (.76, .72, .40, .15)]
    a = [limb((x0 * w, y0 * h, z0 * d), (x1 * w, y1 * h, z1 * d), r0 * h, r1 * h, W) for (x0, y0, z0, r0), (x1, y1, z1, r1) in zip(pts, pts[1:])]
    e = box(w, h, d); return a + [e(-.2, -.3, 0, .72, .62, .5), e(-.1, -.2, .5, .5, .4, .5)], [e(-.3, .62, .5, .5, .52, .34, rot=(0, 0, .25))], (-.26 * w, -.4 * h, .46 * d), .01, lambda p: p[:, 0] > .3 * w
@design('jug')
def rail(w, h, d):
    e = box(w, h, d); return [Slab((0, -.1 * h, .3 * d), (.93 * w, .72 * h, .66 * d), W, r=.016)], [Slab((0, .9 * h, .46 * d), (.74 * w, .62 * h, .27 * d), W, r=.014, rot=(.22, 0, 0)), Cut((0, -.5 * h, .92 * d), (0, -.75, 1)), Cut((.8 * w, 0, .6 * d), (1, -.2, .8)), Cut((-.8 * w, 0, .6 * d), (-1, -.2, .8)), Cut((.62 * w, -.8 * h, 0), (.5, -1, 0)), Cut((-.62 * w, -.8 * h, 0), (-.5, -1, 0))], (0, -.36 * h, .45 * d), .007, lambda p: (np.abs(p[:, 0]) > .7 * w)
@design('jug')
def ring(w, h, d):
    e = box(w, h, d); return [Hoop((0, 0, .5 * d), .068, .032, .84), e(0, 0, 0, .86, 1.04, .55), Hoop((0, 0, .15 * d), .078, .036, .84)], [e(0, .08, .95, .5, .6, .74)], (0, -.02 * h, .22 * d), .007, lambda p: np.hypot(p[:, 0] / w, p[:, 1] / h) > .82
@design('sloper')
def dome(w, h, d):
    e = box(w, h, d); return [e(0, 0, -.12, 1, 1.02, 1.1)], [], (0, -.12 * h, .62 * d), .006, lambda p: p[:, 1] < -.18 * h + .1 * p[:, 0]
@design('sloper')
def moon(w, h, d):
    e = box(w, h, d); return [e(0, -.42, -.1, 1.02, 1.42, 1.08)], [Cut((0, -.5 * h, 0), (0, -1, -.28))], (.1 * w, -.05 * h, .6 * d), .009, lambda p: p[:, 1] < -.4 * h
@design('sloper')
def gem(w, h, d):
    e = box(w, h, d); cut = [Cut((x * w * .74, y * h * .74, .62 * d), (x, y, z)) for x, y, z in ((0, 1, 1.0), (.9, .35, 1.0), (.6, -.8, .7), (-.7, -.72, .8), (-.95, .3, .9))]
    return [e(0, 0, -.1, 1.12, 1.14, 1.12)], cut + [Cut((0, 0, .93 * d), (.05, .12, 1))], (0, -.05 * h, .66 * d), .009, lambda p: (p[:, 0] * .6 / w - p[:, 1] * .8 / h) > .42
@design('sloper')
def twins(w, h, d):
    e = box(w, h, d); return [e(-.4, .14, -.05, .62, .84, 1.02), e(.46, -.16, -.05, .55, .74, .84)], [], (-.02 * w, -.06 * h, .5 * d), .006, lambda p: p[:, 0] > .14 * w
@design('pinch')
def waist(w, h, d):
    e = box(w, h, d); return [e(0, 0, .1, .98, 1.02, .98), Slab((0, 0, .3 * d), (.5 * w, .86 * h, .62 * d), W, r=.014)], [e(-1.4, .05, .72, .86, .72, .72), e(1.4, -.05, .72, .86, .72, .72)], (0, 0, .62 * d), .009, lambda p: np.abs(p[:, 1]) > .66 * h
@design('pinch')
def fin(w, h, d):
    e = box(w, h, d); return [e(0, -.04, 0, 1.25, 1.02, 1.14)], [Cut((.42 * w, 0, .6 * d), (1, .12, .42)), Cut((-.42 * w, 0, .6 * d), (-1, .12, .42)), Cut((0, .5 * h, .84 * d), (0, .62, 1)), Cut((0, -.6 * h, .7 * d), (0, -.8, 1))], (0, -.06 * h, .6 * d), .008, lambda p: p[:, 1] < -.42 * h
@design('pinch')
def twist(w, h, d):
    a = []; n = 11
    for i in range(n):
        t = -1 + 2 * i / (n - 1); r = math.sqrt(max(.05, 1 - t * t * .9)); a.append(B((.3 * w * math.sin(t * 2.4), t * .84 * h, .28 * d), (.56 * w * (.72 + .5 * t * t) * r + .004, .2 * h, .7 * d * r), W, rot=(0, t * .5, 0)))
    return a, [], (.0, 0, .5 * d), .009, lambda p: p[:, 0] > .3 * w * np.sin(p[:, 1] / h * 2.8) + .16 * w
@design('pocket')
def eye(w, h, d):
    e = box(w, h, d); return [e(0, -.02, -.06, 1, 1.02, 1.06)], [e(0, .18, .95, .44, .36, .86, rot=(-.2, 0, 0)), Cut((0, 0, .9 * d), (0, .08, 1))], (0, -.6 * h, .3 * d), .008, lambda p: np.hypot(p[:, 0] / w, (p[:, 1] / h - .18)) > .74
@design('pocket')
def pair(w, h, d):
    e = box(w, h, d); return [Slab((0, 0, .2 * d), (.96 * w, .86 * h, .72 * d), W, r=.03)], [e(-.42, .16, .9, .27, .34, .78), e(.42, .16, .9, .27, .34, .78), Cut((0, -.6 * h, .8 * d), (0, -.8, 1)), Cut((0, .82 * h, .74 * d), (0, 1, .9))], (0, -.34 * h, .42 * d), .008, lambda p: p[:, 1] < -.36 * h
@design('pocket')
def slot(w, h, d):
    e = box(w, h, d); return [e(0, -.3, -.05, 1.02, 1.3, 1.06)], [Slab((0, .14 * h, 1.0 * d), (.54 * w, .24 * h, .72 * d), W, r=.016, rot=(-.25, 0, 0)), Cut((.58 * w, -.3 * h, 0), (1, -.62, .1)), Cut((-.58 * w, -.3 * h, 0), (-1, -.62, .1)), Cut((0, 0, .92 * d), (0, 0, 1))], (0, -.52 * h, .4 * d), .009, lambda p: np.abs(p[:, 0]) > .62 * w + .3 * p[:, 1]
@design('edge')
def rung(w, h, d):
    e = box(w, h, d); return [Slab((0, -.06 * h, .3 * d), (.96 * w, .84 * h, .66 * d), W, r=.009)], [Cut((0, -.2 * h, .86 * d), (0, -1.1, 1)), Cut((.7 * w, 0, .5 * d), (1, 0, 1.3)), Cut((-.7 * w, 0, .5 * d), (-1, 0, 1.3)), e(0, 1.16, .34, .84, .54, .42)], (0, -.12 * h, .5 * d), .0055, lambda p: p[:, 1] < -.2 * h - .3 * (p[:, 2] - .5 * d)
@design('edge')
def ledge(w, h, d):
    e = box(w, h, d); return [e(0, .62, -.04, 1, 1.62, 1.04)], [Cut((0, .84 * h, 0), (0, 1, -.16)), e(0, 1.12, .36, .7, .5, .36)], (0, .02 * h, .46 * d), .0055, lambda p: p[:, 1] < -.1 * h
@design('edge')
def flake(w, h, d):
    e = box(w, h, d); return [e(-.52, -.1, .1, .46, .86, .8), e(-.04, .06, .12, .44, .92, .88), e(.5, -.14, .08, .5, .8, .72)], [e(-.5, 1.0, .4, .42, .6, .36), e(.0, 1.12, .44, .36, .56, .36), e(.5, .92, .36, .42, .6, .34), Cut((0, -.7 * h, .5 * d), (0, -1, .3))], (.0, -.24 * h, .5 * d), .006, lambda p: p[:, 0] > .52 * w
@design('crimp')
def wedge(w, h, d):
    e = box(w, h, d); return [Slab((0, 0, .2 * d), (.97 * w, .92 * h, .74 * d), W, r=.006)], [Cut((0, -.1 * h, .66 * d), (0, -1, 1.5)), Cut((.55 * w, 0, .4 * d), (1, -.3, .7)), Cut((-.55 * w, 0, .4 * d), (-1, -.3, .7)), Cut((0, .72 * h, .5 * d), (0, 1, -.22))], (.0, -.14 * h, .3 * d), .0045, lambda p: p[:, 1] < -.3 * h
@design('crimp')
def chip(w, h, d):
    e = box(w, h, d); return [e(-.1, .1, -.06, 1, 1.3, 1.1)], [Cut((0, .66 * h, 0), (.08, 1, -.2)), Cut((.5 * w, -.2 * h, .3 * d), (1, -.5, .8)), Cut((-.2 * w, -.4 * h, .6 * d), (-.3, -1, .9)), e(-.1, 1.02, .4, .6, .46, .32)], (.05 * w, -.08 * h, .36 * d), .005, lambda p: p[:, 0] > .4 * w
@design('crimp')
def razor(w, h, d):
    e = box(w, h, d); return [e(0, .3, 0, 1.02, .8, .92), e(-.35, -.3, 0, .5, .72, .6)], [Cut((0, .7 * h, 0), (-.06, 1, -.3)), e(.1, 1.0, .46, .62, .44, .3)], (-.28 * w, -.16 * h, .34 * d), .0045, lambda p: p[:, 1] < -.36 * h
@design('foot')
def pebble(w, h, d):
    e = box(w, h, d); return [e(0, 0, -.05, 1, 1, 1.05)], [Cut((0, .5 * h, .6 * d), (0, 1, .7)), Cut((0, -.4 * h, .66 * d), (.2, -.8, 1))], (0, 0, .4 * d), .0045, lambda p: p[:, 1] < -.5 * h
@design('foot')
def tooth(w, h, d):
    e = box(w, h, d); return [e(0, -.05, 0, 1.1, 1.1, 1.05)], [Cut((.45 * w, 0, .4 * d), (1, .5, .6)), Cut((-.45 * w, 0, .4 * d), (-1, .5, .6)), Cut((0, -.5 * h, .5 * d), (0, -1, .5)), Cut((0, .3 * h, .8 * d), (0, .5, 1))], (0, -.06 * h, .4 * d), .0045, lambda p: np.abs(p[:, 0]) > .55 * w
@design('foot')
def sliver(w, h, d):
    e = box(w, h, d); return [e(0, 0, 0, 1.05, .72, .9)], [Cut((0, .4 * h, .3 * d), (.1, 1, -.05)), Cut((.4 * w, 0, .6 * d), (.8, -.2, 1))], (-.12 * w, -.06 * h, .36 * d), .004, lambda p: p[:, 1] < -.3 * h

meshes, blob = [], bytearray()
def put(a):
    at = len(blob); blob.extend(a.tobytes()); blob.extend(b'\0' * (-len(blob) % 4)); return at
def pack(name, parts):
    """parts: positions, normals, colours (how pale, how glossy, how chalky, 0 for steel), triangles"""
    p = np.concatenate([q[0] for q in parts]) * (1, 1, -1); n = np.concatenate([q[1] for q in parts]) * (1, 1, -1); c = np.concatenate([q[2] for q in parts]); i, at = [], 0
    for q in parts: i.append(q[3] + at); at += len(q[0])
    i = np.concatenate(i); f = np.cross(p[i[:, 1]] - p[i[:, 0]], p[i[:, 2]] - p[i[:, 0]]); bad = (f * (n[i[:, 0]] + n[i[:, 1]] + n[i[:, 2]])).sum(1) < 0; i[bad] = i[bad][:, [0, 2, 1]]
    lo, hi = p.min(0), p.max(0); rgb = np.clip(c, 0, 1); rgb[:, :3] **= 1 / 2.2
    meshes.append(dict(name=name, mat='hold', n=len(p), lo=[float(x) for x in lo], hi=[float(x) for x in hi], p=put(np.round((p - lo) / (hi - lo) * 65535).astype('<u2')), m=put(np.clip(np.round(n * 127), -127, 127).astype('i1')), c=put(np.round(rgb * 255).astype('u1')), i=put(i.astype('<u2').reshape(-1)), k=int(i.size)))
def points(ob):
    me = ob.data; me.calc_loop_triangles(); cn = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)[:, [0, 2, 1]]; vi = np.array([l.vertex_index for l in me.loops]); n = np.zeros((len(me.vertices), 3)); np.add.at(n, vi, cn); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    return verts(ob), n, np.array([[vi[l] for l in t.loops] for t in me.loop_triangles])
def bolt(x, y, z, r):
    """a button of steel with a six-sided socket"""
    N = 14; v, n, c, t = [], [], [], []; a = np.arange(N) / N * 2 * np.pi
    def round_(R, Z, nz, shade, k=N):
        b = np.arange(k) / k * 2 * np.pi; at = len(v); [v.append((x + math.cos(q) * R, y + math.sin(q) * R, Z)) or n.append((math.cos(q) * math.sqrt(1 - nz * nz), math.sin(q) * math.sqrt(1 - nz * nz), nz)) or c.append((shade, .6, 0, 0)) for q in b]; return at
    o, m, i = round_(r, z - .002, .3, .42), round_(r * .9, z + .0014, .8, .62), round_(r * .56, z + .002, 1, .62); s, q = round_(r * .52, z + .002, 1, .05), round_(r * .5, z - .003, 1, .02)
    for A, B_ in ((o, m), (m, i), (i, s), (s, q)): t += [f for k in range(N) for f in ((A + k, A + (k + 1) % N, B_ + (k + 1) % N), (A + k, B_ + (k + 1) % N, B_ + k))]
    t += [(q, q + k, q + k + 1) for k in range(1, N - 1)]; return np.array(v), np.array(n), np.array(c, float), np.array(t)
def one(job):
    kind, k = job; reset(); w, h, d = SIZE[kind]; add, cut, (bx, by, bz), soft, gloss = SHAPES[kind][k](w, h, d); small = min(w, h, d); R = .0078 if kind == 'foot' or kind == 'crimp' else .0105
    hole = limb((bx, by, bz), (bx, by, bz + .2), R, R, W); mouth = limb((bx, by, bz + .012), (bx, by, bz + .2), R * 1.0, R * 2.6, W)
    # a flat back, a hair behind the panel
    flat = lambda p: np.where(p[:, 2] < -.003, .1, 0) + np.array([.0006 * noise.noise(Vector(q * 26)) for q in p])
    ob = sculpt(add, max(.0012, small / 34), soft, cut + [hole], ripple=flat); mod(ob, 'SMOOTH', factor=.5, iterations=1)
    out = []
    for far, tris in enumerate(TRIS[kind]):
        lo = lighter(ob, tris); p, n, t = points(lo); ao = occlusion(lo, .07, 64, floor=None); r = np.hypot(p[:, 0] - bx, p[:, 1] - by); deep = (r < R * 1.12) & (p[:, 2] < p[r < R * 2.2][:, 2].max() - .001 if (r < R * 2.2).any() else False)
        tone = (.42 + .58 * ao ** .8) * np.where(deep, .5, 1); tone *= 1 - .22 * np.exp(-np.maximum(p[:, 2], 0) / .005)
        g = gloss(p).astype(float) * (1 - deep); up = np.clip(n[:, 1] * 1.5 - .1, 0, 1); chalk = up * np.clip(p[:, 2] / d * 1.6 - .2, 0, 1) * (.4 + .6 * np.clip(1 - np.abs(p[:, 0]) / w * .8, 0, 1)) * (1 - g)
        c = np.stack([tone, g, chalk, np.ones(len(p))], 1); parts = [(p, n, c, t)]
        if not far: parts.append(bolt(bx, by, bz + .006, R * .8))
        out.append((f'{kind}{k}' + ('~' if far else ''), parts))
    return out
if __name__ == '__main__':
    import multiprocessing as mp
    jobs = [(kind, k) for kind, l in SHAPES.items() for k in range(len(l))]
    with mp.get_context('spawn').Pool(3) as pool:
        for (kind, k), made in zip(jobs, pool.imap(one, jobs)):
            for name, parts in made: pack(name, parts)
            print(kind, SHAPES[kind][k].__name__, [sum(len(q[3]) for q in p) for _, p in made], flush=True)
    head = json.dumps(dict(meshes=meshes, materials={}, holds={m['name']: i for i, m in enumerate(meshes)}), separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
    z = zlib.compressobj(9, zlib.DEFLATED, -15); d = z.compress(struct.pack('<I', len(head)) + head + bytes(blob)) + z.flush()
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'ios', 'Data', 'moulds.gym'); open(out, 'wb').write(d); print(len(meshes), 'meshes', len(d) // 1024, 'KB')
