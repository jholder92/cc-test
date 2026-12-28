"""Plants for the iPhone game, from scans that Poly Haven gives away for any use (CC0): potted ones for indoors, written to ios/Data/scans.gym,
and trees, hedges and shrubs for the street, written as plain coloured shapes for the browser page that tools/export.cjs reads the street from.

Run with:  python blender/plants.py <folder of downloaded scans> [trees file]
"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from mathutils import Matrix, Vector
from gympack import *
RAW = sys.argv[1]; rng = np.random.default_rng(7)

def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def material(pk, m, leafy=False, **more):
    """the scan's own colour, bumps and roughness"""
    if m.name in pk.materials: return m.name
    t = {}
    for q in m.node_tree.nodes:
        if q.type == 'TEX_IMAGE': k = q.image.name.lower(); t['nrm' if '_nor' in k else 'rgh' if '_rough' in k or '_arm' in k else 'tex'] = q.image
    cut = 'alpha' in t['tex'].name; pk.materials[m.name] = dict(rough=1, metal=0, alpha=1, color=[1, 1, 1], tex=pk.picture(t['tex'], alpha=cut), nrm=pk.picture(t['nrm']), rgh=pk.picture(t['rgh'], 512), bump=1, **({'cut': True} if cut else {}), **({'two': True, 'leaf': True} if leafy else {}), **more); return m.name
def stand(o, x, z, scale=1., turn=0., y=0., base=(0, 0, 0)):
    """into place: metres across, up, and back from the corner of the object's square of floor"""
    o.matrix_world = Matrix.Translation((x, z, y)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(scale, 4) @ Matrix.Translation([-b for b in base])
def write(pk, item, parts):
    """parts: (object, most triangles close up, and far away, whether it is leaves)"""
    by = {}
    for o, near, far, leafy in parts:
        a, b = lighter(o, near), lighter(o, far)
        for k, slot in enumerate(o.material_slots):
            A, F = arrays(a, k), arrays(b, k)
            if A is None or F is None: continue
            by.setdefault(material(pk, slot.material, leafy), []).append((A, F))
    join = lambda l: dict(p=np.concatenate([q['p'] for q in l]), n=np.concatenate([q['n'] for q in l]), uv=np.concatenate([q['uv'] for q in l]), i=np.concatenate([q['i'] + sum(len(r['p']) for r in l[:j]) for j, q in enumerate(l)]))
    for m, l in by.items(): pk.item(item, pk.mesh(item, m, join([a for a, _ in l]), join([f for _, f in l])))

def indoors():
    pk = Pack()
    reset(); q = bring(RAW, 'potted_plant_02'); [stand(o, .5, .5, 1.12, .4, y=(o.location.z * 1.12), base=(0, 0, 0)) if 0 else None for o in q.values()]
    root = Matrix.Translation((.5, .5, 0)) @ Matrix.Rotation(.4, 4, 'Z') @ Matrix.Scale(1.12, 4)
    for o in q.values(): o.matrix_world = root @ o.matrix_world
    write(pk, 'plant', [(q['dirt'], 2500, 300, False), (q['leaves'], 10700, 1600, True), (q['pot'], 5200, 700, False)])
    # a money tree in a clay pot
    reset(); p = bring(RAW, 'planter_pot_clay'); t = bring(RAW, 'pachira_aquatica_01'); pot = list(p.values())[0]; w = max(pot.dimensions[:2]); k = .56 / w; h = pot.dimensions[2] * k; stand(pot, .5, .5, k)
    for n in ('bark_d', 'leaves_d'): stand(t[n], .5, .5, 1.02, 1.2, y=h * .8)
    bpy.context.view_layer.update(); write(pk, 'tree', [(pot, 3500, 500, False), (t['bark_d'], 3700, 500, False), (t['leaves_d'], 24000, 5000, True)])
    soil(pk, 'tree', [(.5, .5, .56 * .42, h * .86)])
    # two wooden troughs of greenery
    reset(); b = list(bring(RAW, 'planter_box_02').values())[0]; bpy.context.view_layer.update(); parts = []; L = 1.42 / b.dimensions[0]; top = b.dimensions[2] * L
    for x in (.77, 2.23): o = b.copy(); bpy.context.collection.objects.link(o); stand(o, x, .5, L); parts.append((o, 8000, 900, False))
    b.hide_set(True); ca, an, fe, pa = bring(RAW, 'calathea_orbifolia_01'), bring(RAW, 'anthurium_botany_01'), bring(RAW, 'fern_02'), bring(RAW, 'pachira_aquatica_01')
    def grow(o, x, z, s, a, near, far): c = o.copy(); bpy.context.collection.objects.link(c); stand(c, x, z, s, a, y=top * .72); parts.append((c, near, far, True))
    for x, z, o, s, a, n, f in [(.32, .52, ca['a'], 1.1, .3, 4200, 800), (.78, .46, an['b'], 1.0, 1.1, 7000, 1000), (1.2, .54, fe['b'], .8, 2, 2400, 800), (.55, .6, fe['d'], .8, .4, 800, 400), (1.74, .5, fe['c'], .85, 4, 2200, 800), (2.2, .52, an['a'], .85, 2.6, 7000, 1000), (2.68, .5, ca['b'], 1.25, 5, 3400, 700), (1.0, .4, ca['c'], 1.1, 3, 3000, 600), (2.45, .62, fe['a'], .9, 1, 780, 400)]: grow(o, x, z, s, a, n, f)
    for n in ('bark_c', 'leaves_c'): grow(pa[n], 2.0, .5, .82, .8, 9000, 2200)
    bpy.context.view_layer.update(); write(pk, 'planter', parts); pk.save('scans')
def soil(pk, item, spots):
    """a lumpy disc of compost"""
    pk.materials.setdefault('compost', dict(rough=1, metal=0, alpha=1, color=[.035, .023, .016])); N, R = 28, 7; p, i = [], []
    for x, z, r, y in spots:
        b = len(p); [p.append((x + math.cos(a) * r * j / R, y + rng.random() * .014 * (j < R), -(z + math.sin(a) * r * j / R))) for j in range(R + 1) for a in np.arange(N) / N * 2 * np.pi]
        i += [t for j in range(R) for k in range(N) for t in ((b + j * N + k, b + (j + 1) * N + k, b + (j + 1) * N + (k + 1) % N), (b + j * N + k, b + (j + 1) * N + (k + 1) % N, b + j * N + (k + 1) % N))]
    p = np.array(p); i = np.array(i); f = np.cross(p[i[:, 1]] - p[i[:, 0]], p[i[:, 2]] - p[i[:, 0]]); i[f[:, 1] < 0] = i[f[:, 1] < 0][:, [0, 2, 1]]; f = np.abs(f) * np.sign(f) * np.where(f[:, 1:2] < 0, -1, 1); n = np.zeros_like(p); [np.add.at(n, i[:, k], f) for k in range(3)]; n[:, 1] += 1e-9; n /= np.linalg.norm(n, axis=1, keepdims=True)
    pk.item(item, pk.mesh('compost', 'compost', dict(p=p, n=n, i=i)))

# ---------------------------------------------------------------- the street
def islands(i, n):
    """which separate piece each point belongs to"""
    lab = np.arange(n)
    while True:
        m = np.minimum.reduce([lab[i[:, 0]], lab[i[:, 1]], lab[i[:, 2]]]); new = lab.copy(); [np.minimum.at(new, i[:, k], m) for k in range(3)]; new = new[new]
        if (new == lab).all(): return lab
        lab = new
def blades(at, along, face, size, colour, slim=.36):
    """leaves of two triangles, folded down the middle"""
    side = np.cross(along, face); side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9); s = size[:, None]
    p = np.stack([at - along * s * .5, at - side * s * slim + face * s * .12 - along * s * .06, at + along * s * .5 - face * s * .1, at + side * s * slim + face * s * .12 - along * s * .06], 1); k = np.arange(len(at))[:, None] * 4
    c = np.repeat(colour[:, None], 4, 1) * np.array([.86, .93, 1.1, 1.04])[None, :, None]; return p.reshape(-1, 3), c.reshape(-1, 3), np.concatenate([k + [0, 1, 2], k + [0, 2, 3]], 1).reshape(-1, 3)
def whole(at, along, face, size, colour, r, slim=.3):
    """leaves with a proper outline: six triangles round a sunken rib. The same points also make a plain two-triangle leaf for further off"""
    side = np.cross(along, face); side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9); s = size[:, None]; curl = r.uniform(.02, .16, (len(at), 1)); out = []
    for a, w, f in ((-.5, 0, 0), (-.2, -.94, .1), (.16, -.8, .07), (.5, 0, -1), (.16, .8, .07), (-.2, .94, .1), (-.02, 0, -.02)): out.append(at + along * s * a + side * s * slim * w + face * s * (f * curl if f < -.5 else f))
    c = np.repeat(colour[:, None], 7, 1) * np.array([.8, .95, 1.03, 1.12, 1.03, .95, .84])[None, :, None]; k = np.arange(len(at))[:, None] * 7; j = lambda *t: np.concatenate([k + q for q in t], 1).reshape(-1, 3)
    return np.stack(out, 1).reshape(-1, 3), c.reshape(-1, 3), j([0, 6, 1], [1, 6, 2], [2, 6, 3], [3, 6, 4], [4, 6, 5], [5, 6, 0]), j([0, 3, 1], [0, 5, 3])
def scan_tree(green, seed, leaves, few, height, wide):
    r = np.random.default_rng(seed); o = TREE; H = o['top']; k = height / H; p0 = o['at']; pick = r.choice(len(p0), min(leaves, len(p0)), replace=False)
    def crown(pick, grow, fine=False):
        at = p0[pick] * (k * wide, k, k * wide); mid = o['mid'] * (k * wide, k, k * wide); out = at - mid; depth = np.linalg.norm(out / (o['size'] * (k * wide, k, k * wide)), axis=1); out /= np.linalg.norm(out, axis=1, keepdims=True)
        al = o['along'][pick] + r.normal(0, .35, (len(pick), 3)); al /= np.linalg.norm(al, axis=1, keepdims=True); fa = o['face'][pick] + out * .5 + (0, .4, 0); fa -= al * (fa * al).sum(1, keepdims=True); fa /= np.maximum(np.linalg.norm(fa, axis=1, keepdims=True), 1e-9)
        lit = (.34 + .72 * np.clip(depth, 0, 1) ** 1.6) * (.82 + .3 * np.clip(out[:, 1], -.4, 1)) * r.uniform(.78, 1.22, len(pick)); c = np.array(green)[None] * lit[:, None] * np.where(r.random(len(pick)) > .88, 1, 0)[:, None] * (.35, .12, 0) + np.array(green)[None] * lit[:, None]
        q = r.uniform(.7, 1.3, len(pick)) * grow; m = 0; p, c, i, *m = whole(at, al, fa, q, c, r) if fine else blades(at, al, fa, q, c); n = np.repeat(out * .75 + fa * .55 + (0, .3, 0), 7 if fine else 4, 0); return p, n / np.linalg.norm(n, axis=1, keepdims=True), c, i, *m
    wood = lambda a: (a['p'] * (k * wide, k, k * wide), a['n'], a['c'], a['i'])
    u = height / 5.6; leaf = crown(pick, .168 * u * (8500 / len(pick)) ** .42, True); thin = crown(pick[:few], .31 * u * (1500 / few) ** .5); W, M, T = (wood(o[q]) for q in ('wood', 'limbs', 'twigs')); f = stack([W, leaf[:4], M, T, thin]); a, b, d, e = np.cumsum([len(q[0]) for q in (W, leaf, M, T)])
    f['near'] = np.concatenate([W[3], leaf[3] + a]); f['mid'] = np.concatenate([M[3] + b, leaf[4] + a]); f['few'] = np.concatenate([T[3] + d, thin[3] + e]); return f, stack([T, thin])
def stack(parts):
    at = 0; I = []
    for q in parts: I.append(q[3] + at); at += len(q[0])
    return dict(p=np.concatenate([q[0] for q in parts]), n=np.concatenate([q[1] for q in parts]), c=np.concatenate([q[2] for q in parts]), i=np.concatenate(I))
def open_tree():
    reset(); o = list(bring(RAW, 'tree_small_02').values())[0]; bpy.context.view_layer.update(); names = [s.material.name for s in o.material_slots]; L = next(i for i, n in enumerate(names) if 'leaves' in n); B = 1 - L
    a = arrays(o, L); p, i = a['p'], a['i']; _, w = np.unique(np.round(p * 1e5).astype('i8'), axis=0, return_inverse=True); w = w.reshape(-1); lab = islands(w[i], w.max() + 1)[w]; _, lab = np.unique(lab, return_inverse=True); n = lab.max() + 1; cnt = np.bincount(lab)
    mean = lambda v: np.stack([np.bincount(lab, v[:, j], n) for j in range(3)], 1) / cnt[:, None]; mid = mean(p); far = np.linalg.norm(p - mid[lab], axis=1); order = np.lexsort((far, lab)); last = order[np.r_[np.nonzero(np.diff(lab[order]))[0], len(order) - 1]]; al = p[last] - mid; size = np.linalg.norm(al, axis=1); al /= np.maximum(size[:, None], 1e-9); fa = mean(a['n']); fa /= np.maximum(np.linalg.norm(fa, axis=1, keepdims=True), 1e-9)
    print('leaf pieces', n, 'half length', np.median(size)); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); o.active_material_index = L; bpy.ops.object.material_slot_select(); bpy.ops.mesh.delete(type='FACE'); bpy.ops.object.mode_set(mode='OBJECT')
    def wood(tris):
        c = lighter(o, tris); q = arrays(c); im = next(x.image for x in o.material_slots[B].material.node_tree.nodes if x.type == 'TEX_IMAGE' and 'diff' in x.image.name); W, H = im.size; px = np.empty(W * H * 4, 'f4'); im.pixels.foreach_get(px); px = px.reshape(H, W, 4)[..., :3] ** 2.2
        u = (q['uv'][:, 0] % 1 * (W - 1)).astype(int); v = ((1 - q['uv'][:, 1]) % 1 * (H - 1)).astype(int); return dict(p=q['p'], n=q['n'], i=q['i'], c=px[v, u] * .9)
    c = mid.mean(0); return dict(at=mid, along=al, face=fa, mid=c, size=np.quantile(np.abs(mid - c), .97, axis=0) + .05, top=p[:, 1].max(), wood=wood(14000), limbs=wood(4500), twigs=wood(1100))
def bush(w, h, d, leaves, green, seed, size=.085, square=4., core=.4):
    """clipped to a soft box: a dark middle, and leaves in three layers so that you see into it"""
    r = np.random.default_rng(seed); v = r.normal(0, 1, (leaves, 3)); v /= (np.abs(v) ** square).sum(1, keepdims=True) ** (1 / square); v[:, 1] = np.where(v[:, 1] < -.75, -v[:, 1], v[:, 1]); out = np.sign(v) * np.abs(v) ** (square - 1) + v * .3; out /= np.linalg.norm(out, axis=1, keepdims=True); layer = r.choice([.8, .92, 1.03], leaves, p=[.18, .34, .48])
    lump = 1 + .07 * np.sin(v[:, 0] * 7 + seed) * np.cos(v[:, 2] * 6 + v[:, 1] * 5); at = v * (w / 2, h / 2, d / 2) * (layer * lump)[:, None] + (0, h * .5, 0) + r.normal(0, .012, (leaves, 3)); al = r.normal(0, 1, (leaves, 3)) + (0, .5, 0) + out * .4; al /= np.linalg.norm(al, axis=1, keepdims=True); fa = out + r.normal(0, .45, (leaves, 3)); fa -= al * (fa * al).sum(1, keepdims=True); fa /= np.linalg.norm(fa, axis=1, keepdims=True)
    lit = np.where(layer < .85, .4, np.where(layer < 1, .72, 1.05)) * (.62 + .45 * np.clip(at[:, 1] / h, 0, 1)) * r.uniform(.75, 1.25, leaves); c = np.array(green)[None] * lit[:, None] * np.where(r.random((leaves, 1)) > .85, np.array([[1.5, 1.25, .9]]), 1)
    p, c, i = blades(at, al, fa, r.uniform(.8, 1.3, leaves) * size, c); n = np.repeat(out * .8 + fa * .5 + (0, .2, 0), 4, 0); R, G = 7, 12; cp = []
    for j in range(R + 1):
        for g in range(G): a, b = j / R * np.pi, g / G * 2 * np.pi; q = np.array([np.sin(a) * np.cos(b), np.cos(a), np.sin(a) * np.sin(b)]); q /= (np.abs(q) ** square).sum() ** (1 / square); cp.append(q)
    cp = np.array(cp); ci = np.array([t for j in range(R) for g in range(G) for t in ((j * G + g, j * G + (g + 1) % G, (j + 1) * G + g), (j * G + (g + 1) % G, (j + 1) * G + (g + 1) % G, (j + 1) * G + g))]); core = (cp * (w * core, h * (core + .02), d * core) + (0, h * .46, 0), cp / np.linalg.norm(cp, axis=1, keepdims=True), np.tile(np.array(green) * .1, (len(cp), 1)), ci)
    return stack([core, (p, n / np.linalg.norm(n, axis=1, keepdims=True), c, i)])
def street(to):
    global TREE; TREE = open_tree(); out = {}
    for k, (g, s, h, w) in enumerate([((.075, .165, .022), 3, 5.7, 1.18), ((.115, .185, .026), 5, 5.2, 1.3), ((.05, .125, .024), 9, 6.1, 1.08)]):
        out[f'tree{k}'] = scan_tree(g, s, 20000, 5000, h, w)[0]
    out['far'] = scan_tree((.07, .13, .03), 21, 1500, 700, 5.6, 1.2)[1]
    out['hedge'] = bush(1.4, .98, .62, 700, (.05, .125, .022), 2, .105, 4., .3); out['shrub'] = bush(.9, .8, .9, 640, (.075, .15, .03), 4, .1, 2.4, .31)
    # the browser's own axes, where z runs the other way
    json.dump({k: {q: np.round(v[q] * ((1, 1, -1) if q in 'pn' else 1), 4 if q in 'pnc' else 0).reshape(-1).tolist() for q in v} for k, v in out.items()}, open(to, 'w'), separators=(',', ':')); print({k: len(v['i']) for k, v in out.items()}, os.path.getsize(to) // 1024, 'KB')
if __name__ == '__main__':
    if len(sys.argv) > 2: street(sys.argv[2])
    else: indoors()
