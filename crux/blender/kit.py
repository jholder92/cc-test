"""Shared tools for the models made in Blender. Everything is described in the game's own
axes (x right, y up, z towards the viewer's far side) and in metres, then written out as
small vertex-coloured meshes with the shading of their own folds baked in.

Run with:  python blender/build.py [name ...]     (needs `pip install bpy numpy`)
"""
import base64, json, math, os
import bpy, numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

OUT = os.environ.get('GYM_MODELS') or os.path.join(os.path.dirname(__file__), '..', 'src', 'models')
# the iPhone game takes far more detail than a browser: GYM_DETAIL=5 keeps five times the triangles, from finer sculpts
DETAIL = float(os.environ.get('GYM_DETAIL', 1)); FINE = DETAIL ** -.3
P = lambda x, y, z: Vector((x, z, y))            # game axes to Blender's

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def hexc(h):
    return tuple(((h >> s) & 255) / 255 for s in (16, 8, 0))

def link(name, verts, faces):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob

def active(ob):
    for o in bpy.context.selected_objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob; return ob

def mod(ob, kind, **kw):
    active(ob); m = ob.modifiers.new(kind.lower(), kind)
    for k, v in kw.items(): setattr(m, k, v)
    bpy.ops.object.modifier_apply(modifier=m.name); return ob

# ---- simple solids, kept as numbers so the same shapes can also paint the result
class Blob:
    """an ellipsoid, or a tapering limb when `to` is given"""
    def __init__(s, at, size, color, rot=(0, 0, 0), to=None, r1=None):
        s.at, s.color, s.to = np.array(at, float), color, None if to is None else np.array(to, float)
        s.size = np.array(size if hasattr(size, '__len__') else (size,) * 3, float)
        s.r1 = r1 if r1 is not None else s.size[0]
        cx, sx, cy, sy, cz, sz = math.cos(rot[0]), math.sin(rot[0]), math.cos(rot[1]), math.sin(rot[1]), math.cos(rot[2]), math.sin(rot[2])
        s.R = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]) @ np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    def dist(s, p):
        """roughly how far each point is outside the surface, in metres"""
        if s.to is not None:
            d = s.to - s.at; t = np.clip(((p - s.at) @ d) / (d @ d), 0, 1)
            return np.linalg.norm(p - (s.at + t[:, None] * d), axis=1) - (s.size[0] + (s.r1 - s.size[0]) * t)
        q = (p - s.at) @ s.R; k = np.linalg.norm(q / s.size, axis=1); return (k - 1) * k / np.maximum(np.linalg.norm(q / s.size ** 2, axis=1), 1e-6)
B = Blob
def limb(a, b, r0, r1, color): return Blob(a, r0, color, to=b, r1=r1)

def sculpt(blobs, voxel, blend=0.012, cut=(), ripple=None):
    """Melt the shapes into one skin: a smooth union sampled on a grid, then skinned by Blender's remesher."""
    voxel *= FINE
    lo, hi = np.full(3, 1e9), np.full(3, -1e9)
    for b in blobs:
        for c, r in ([(b.at, b.size.max())] + ([(b.to, b.r1)] if b.to is not None else [])): lo = np.minimum(lo, c - r); hi = np.maximum(hi, c + r)
    lo -= voxel * 3 + blend; hi += voxel * 3 + blend
    n = np.ceil((hi - lo) / voxel).astype(int) + 1
    # a coarse look first, then a close one only where the surface might be
    C = 4; m = (n - 1) // C + 2; cg = np.stack(np.meshgrid(*[lo[i] + np.arange(m[i]) * voxel * C for i in range(3)], indexing='ij'), -1).reshape(-1, 3)
    cf = field(cg, blobs, blend, cut).reshape(m); near = np.abs(cf) < voxel * C * 2.4
    for ax in range(3): a, b = [slice(None)] * 3, [slice(None)] * 3; a[ax], b[ax] = slice(1, None), slice(None, -1); o = near.copy(); o[tuple(a)] |= near[tuple(b)]; o[tuple(b)] |= near[tuple(a)]; near = o
    ix = np.indices(n).reshape(3, -1); at = tuple(np.minimum((ix + C // 2) // C, m[:, None] - 1)); f = cf[at]; hot = near[at]; idx = np.nonzero(hot)[0]
    for part in np.array_split(idx, max(1, len(idx) // 60000)): f[part] = field(lo + ix[:, part].T * voxel, blobs, blend, cut, ripple)
    f = f.reshape(n)
    v, q = surface_nets(f, lo, voxel); ob = facing_out(link('sculpt', [P(*x) for x in v], [tuple(x) for x in q]))
    return ob
def field(g, blobs, blend, cut=(), ripple=None):
    acc = None
    for b in blobs:
        e = np.exp(-np.clip(b.dist(g) / blend, -40, 40)); acc = e if acc is None else acc + e
    d = -blend * np.log(np.maximum(acc, 1e-30))
    for c in cut: k = blend * 0.4; a, b = d / k, -c.dist(g) / k; d = k * np.logaddexp(np.clip(a, -500, 500), np.clip(b, -500, 500))
    if ripple is not None: d = d + ripple(g)
    return d
def surface_nets(f, lo, h):
    """one vertex in every cell the surface crosses, joined into quads"""
    s = f < 0; nx, ny, nz = f.shape
    c = np.zeros((nx - 1, ny - 1, nz - 1), int)
    for a in (0, 1):
        for b in (0, 1):
            for d in (0, 1): c += s[a:nx - 1 + a, b:ny - 1 + b, d:nz - 1 + d]
    act = (c > 0) & (c < 8); ids = -np.ones(act.shape, int); cells = np.argwhere(act); ids[act] = np.arange(len(cells))
    pos, cnt = np.zeros((len(cells), 3)), np.zeros(len(cells)); i, j, k = cells.T
    cor = [(a, b, d) for a in (0, 1) for b in (0, 1) for d in (0, 1)]
    for a in cor:
        for b in cor:
            if sum(b) - sum(a) != 1 or any(y < x for x, y in zip(a, b)): continue
            fa, fb = f[i + a[0], j + a[1], k + a[2]], f[i + b[0], j + b[1], k + b[2]]; x = (fa < 0) != (fb < 0); t = np.where(x, fa / np.where(x, fa - fb, 1), 0)
            pos[x] += (np.array(a) + t[:, None] * (np.array(b) - np.array(a)))[x]; cnt += x
    v = lo + (cells + pos / cnt[:, None]) * h; quads = []
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3; sl0, sl1 = [slice(1, -1)] * 3, [slice(1, -1)] * 3; sl0[ax] = slice(0, -1); sl1[ax] = slice(1, None)
        s0, s1 = s[tuple(sl0)], s[tuple(sl1)]; e = np.argwhere(s0 != s1) + np.array([0 if q == ax else 1 for q in range(3)])
        fl = s[tuple(e.T)]; du, dw = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[w]
        q = np.stack([ids[tuple((e - du - dw).T)], ids[tuple((e - dw).T)], ids[tuple(e.T)], ids[tuple((e - du).T)]], 1); q[~fl] = q[~fl][:, ::-1]; quads.append(q)
    return v, np.concatenate(quads)

def facing_out(ob):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(ob.data)
    if bm.calc_volume(signed=True) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.to_mesh(ob.data); bm.free(); return ob
def verts(ob):
    a = np.empty(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get('co', a); a = a.reshape(-1, 3); return a[:, [0, 2, 1]]
def paint(ob, blobs, marks=(), base=None, jitter=0.03):
    """Colour each point from the shape it came from. `marks` go on top, with a soft edge."""
    p = verts(ob); d = np.stack([b.dist(p) for b in blobs], 1); w = np.exp(-(d - d.min(1, keepdims=True)) / 0.004); w /= w.sum(1, keepdims=True)
    c = w @ np.array([b.color for b in blobs]) if base is None else np.tile(base, (len(p), 1))
    for m, soft in marks: k = np.clip(0.5 - m.dist(p) / soft, 0, 1)[:, None]; c = c * (1 - k) + np.array(m.color) * k
    if jitter: c = c * (1 + jitter * np.array([noise.noise(Vector(q * 22)) for q in p]))[:, None]
    return c

def occlusion(ob, reach=0.25, rays=72, floor=None, others=()):
    """How much of the room each point can see: the soft dark in every fold and seam."""
    me = ob.data; deps = bpy.context.evaluated_depsgraph_get(); trees = [BVHTree.FromObject(o, deps) for o in (ob, *others)]
    rng = np.random.default_rng(4); u = rng.random((rays, 2)); r = np.sqrt(u[:, 0]); hemi = np.stack([r * np.cos(6.2832 * u[:, 1]), r * np.sin(6.2832 * u[:, 1]), np.sqrt(1 - u[:, 0])], 1); out = np.ones(len(me.vertices))
    for v in me.vertices:
        n = v.normal; t = n.orthogonal().normalized(); b = n.cross(t); o = v.co + n * 0.002; s = 0.0
        for h in hemi:
            d = t * h[0] + b * h[1] + n * h[2]; best = reach
            for tr in trees:
                hit = tr.ray_cast(o, d, best); best = hit[3] if hit[3] is not None else best
            if floor is not None and d.z < -1e-3: best = min(best, max(0, (o.z - floor) / -d.z))
            s += best / reach
        out[v.index] = s / rays
    return out

def finish(ob, tris, smooth=0):
    """bring it down to a sensible number of triangles for the browser"""
    if smooth: mod(ob, 'SMOOTH', factor=0.5, iterations=smooth)
    n = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if n > tris * DETAIL: mod(ob, 'DECIMATE', ratio=tris * DETAIL / n)
    return ob

MODELS = {}
def export(name, ob, color=None, ao=None, dark=0.55, sharp=None, grain=None, skin=None):
    """store positions, normals and colours as bytes. `color` is sRGB; the game multiplies in its own tint."""
    me = ob.data
    if sharp is not None: me.set_sharp_from_angle(angle=sharp)
    else: me.shade_smooth()
    me.calc_loop_triangles(); co = verts(ob); cn = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)[:, [0, 2, 1]]
    tri = np.array([t.loops for t in me.loop_triangles]).reshape(-1); vi = np.array([l.vertex_index for l in me.loops])
    c = np.ones((len(co), 3)) if color is None else np.clip(np.array(color), 0, 1); a = np.ones(len(co)) if ao is None else dark + (1 - dark) * np.clip(ao, 0, 1) ** 0.9
    key = np.concatenate([vi[tri][:, None], np.round(cn[tri] * 60).astype(int)], 1); uq, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); L = tri[first]; inv = inv.reshape(-1)
    pos = co[vi[L]]; lo, hi = pos.min(0), pos.max(0); q = np.round((pos - lo) / np.maximum(hi - lo, 1e-9) * 65535).astype('<u2'); nn = np.clip(np.round(cn[L] * 127), -127, 127).astype('i1')
    col = np.concatenate([np.round(c[vi[L]] * 255), np.round(a[vi[L]] * 255)[:, None]], 1).astype('u1'); ix = inv.reshape(-1, 3).reshape(-1).astype('<u2' if len(L) < 65536 else '<u4'); b = lambda x: base64.b64encode(x.tobytes()).decode()
    MODELS[name] = dict(n=int(len(L)), lo=[round(float(x), 5) for x in lo], hi=[round(float(x), 5) for x in hi], p=b(q), m=b(nn), c=b(col), i=b(ix)); MODELS[name].update({} if grain is None else dict(g=b(np.asarray(grain)[vi[L]].astype('u1')))); MODELS[name].update({} if skin is None else dict(b=b(skin[0][vi[L]].astype('u1')), w=b(skin[1][vi[L]].astype('u1')))); print(f'{name}: {len(L)} points, {len(ix) // 3} triangles'); return ob
def save(file, part=False):
    """write a set of models; building just one part of it keeps the others"""
    os.makedirs(OUT, exist_ok=True); f = os.path.join(OUT, file + '.json'); part and os.path.exists(f) and MODELS.update({**json.load(open(f)), **MODELS}); json.dump(MODELS, open(f, 'w'), separators=(',', ':')); print(file, round(os.path.getsize(f) / 1024), 'KB'); MODELS.clear()
def dense_normals(high):
    """the smooth shading of the detailed sculpt, for the light mesh to borrow"""
    from mathutils.kdtree import KDTree
    me = high.data; t = KDTree(len(me.vertices)); [t.insert(v.co, v.index) for v in me.vertices]; t.balance(); nn = [v.normal.copy() for v in me.vertices]
    def at(ob):
        out = []
        for v in ob.data.vertices:
            s = Vector(); [s.__iadd__(nn[i] / (d + 1e-4)) for _, i, d in t.find_n(v.co, 4)]; s.normalize(); out.append(s)
        return out
    return at
def copy(ob):
    c = ob.copy(); c.data = ob.data.copy(); bpy.context.collection.objects.link(c); return c
def lighter(high, tris):
    """a light version of a detailed sculpt that keeps the detailed one's shading"""
    low = finish(copy(high), tris); low.data.shade_smooth(); low.data.normals_split_custom_set_from_vertices(dense_normals(high)(low)); return low
def join(obs):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); return obs[0]

def cloth(ob, frames=45, pressure=4.0, gravity=0.0, shrink=0.0, stiff=8.0, bend=0.4, pin=None, floor=None, mass=0.3):
    """let real cloth settle, then keep the shape it came to rest in"""
    sc = bpy.context.scene; sc.gravity = (0, 0, -9.81); sc.frame_start = 1; sc.frame_end = frames; active(ob)
    if floor is not None:
        bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, floor)); fl = bpy.context.object; m = fl.modifiers.new('c', 'COLLISION'); fl.collision.thickness_outer = 0.004; fl.collision.cloth_friction = 30; active(ob)
    m = ob.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 8; s.mass = mass; s.tension_stiffness = s.compression_stiffness = stiff; s.shear_stiffness = stiff * 0.5; s.bending_stiffness = bend; s.air_damping = 3
    s.use_pressure = pressure > 0; s.uniform_pressure_force = pressure; s.shrink_min = shrink; s.effector_weights.gravity = gravity; m.point_cache.frame_end = frames
    m.collision_settings.use_collision = floor is not None; m.collision_settings.distance_min = 0.004
    if pin: s.vertex_group_mass = pin
    for f in range(1, frames + 1): sc.frame_set(f)
    active(ob); bpy.ops.object.modifier_apply(modifier=m.name)
    if floor is not None: bpy.data.objects.remove(fl)
    return ob

class Slab(Blob):
    """a rounded box: half sizes, with `r` the radius of its corners"""
    def __init__(s, at, half, color, r=.02, rot=(0, 0, 0)): super().__init__(at, half, color, rot); s.r = r
    def dist(s, p):
        q = np.abs((p - s.at) @ s.R) - (s.size - s.r); return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - s.r

class Kit:
    """hard parts, each with its own colour and eased edges, joined into one model"""
    def __init__(s): s.parts = []
    def add(s, ob, color, ease=0, seg=2, flat=False):
        if ease: mod(ob, 'BEVEL', width=ease, segments=seg, limit_method='ANGLE', angle_limit=.6)
        s.parts.append((ob, color)); return ob
    def box(s, x0, y0, z0, x1, y1, z1, color, ease=.006, seg=2, rot=None):
        bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = (abs(x1 - x0), abs(z1 - z0), abs(y1 - y0)); active(o); bpy.ops.object.transform_apply(scale=True); s.add(o, color, ease, seg)
        if rot: o.rotation_euler = (rot[0], rot[2], rot[1])
        o.location = P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); active(o); bpy.ops.object.transform_apply(location=True, rotation=True); return o
    def rod(s, a, b, r, color, r1=None, n=24, ease=0):
        a, b = P(*a), P(*b); d = b - a; bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r1 is None else r1, depth=d.length); o = bpy.context.object; s.add(o, color, ease)
        o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y'); o.location = (a + b) / 2; active(o); bpy.ops.object.transform_apply(location=True, rotation=True); return o
    def turned(s, profile, at, color, n=36):
        """a lathe: (radius, height) pairs from the bottom up"""
        v = [P(at[0] + r * math.cos(i / n * 2 * math.pi), at[1] + y, at[2] + r * math.sin(i / n * 2 * math.pi)) for r, y in profile for i in range(n)]; f = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(profile) - 1) for i in range(n)]
        o = link('turned', v, f); s.parts.append((o, color)); return o
    def tube(s, pts, r, color, n=10):
        v, f = [], []; q = [P(*p) for p in pts]
        for i, p in enumerate(q):
            t = (q[min(i + 1, len(q) - 1)] - q[max(i - 1, 0)]).normalized(); a = t.orthogonal().normalized() if i == 0 else (prev - t * prev.dot(t)).normalized(); prev = a; b = t.cross(a)
            v += [p + (a * math.cos(k / n * 6.28318) + b * math.sin(k / n * 6.28318)) * r for k in range(n)]
        for i in range(len(q) - 1): f += [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for k in range(n)]
        o = link('tube', v, f + [tuple(range(n))[::-1], tuple((len(q) - 1) * n + k for k in range(n))]); s.add(o, color); return o
    def done(s, name, reach=.15, floor=None, dark=.45, sharp=.7, jitter=0):
        c = np.concatenate([np.tile(k, (len(o.data.vertices), 1)) if not callable(k) else k(verts(o)) for o, k in s.parts]); ob = join([o for o, _ in s.parts]); return export(name, ob, c, occlusion(ob, reach, 48, floor=floor), dark, sharp=sharp)
