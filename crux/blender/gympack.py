"""Writes the iPhone game's packs of models directly from Blender: textured, with a lighter copy of each for far away."""
import json, os, struct, zlib
import numpy as np
import bpy
from mathutils import Matrix
IOS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'ios')

class Pack:
    def __init__(s): s.blob, s.meshes, s.materials, s.items, s.pics = bytearray(), [], {}, {}, {}
    def put(s, a): at = len(s.blob); s.blob.extend(a.tobytes()); s.blob.extend(b'\0' * (-len(s.blob) % 4)); return at
    def mesh(s, name, mat, full, few=None):
        """full, few: dicts of p, n, i and maybe uv and c (amounts of light, 0 to 1), already in the phone's own axes"""
        a = full if few is None else {k: np.concatenate([full[k], few[k]]) for k in full if k != 'i'}; n = len(a['p']); near = full['i'].reshape(-1); far = near if few is None else few['i'].reshape(-1) + len(full['p'])
        lo, hi = a['p'].min(0), a['p'].max(0); kind = '<u2' if n < 65536 else '<u4'
        e = dict(name=name, mat=mat, n=n, lo=[float(x) for x in lo], hi=[float(x) for x in hi], p=s.put(np.round((a['p'] - lo) / np.maximum(hi - lo, 1e-9) * 65535).astype('<u2')), m=s.put(np.clip(np.round(a['n'] * 127), -127, 127).astype('i1')), i=s.put(far.astype(kind)), k=int(far.size))
        if n >= 65536: e['wide'] = True
        if few is not None: e['i3'] = e['i4'] = s.put(near.astype(kind)); e['k3'] = e['k4'] = int(near.size)
        if a.get('uv') is not None: e['uv'] = s.put(a['uv'].astype('<f4'))
        if a.get('c') is not None: c = np.clip(np.asarray(a['c'], float), 0, 1); c = np.concatenate([c[:, :3] ** (1 / 2.2), c[:, 3:] if c.shape[1] > 3 else np.ones((n, 1))], 1); e['c'] = s.put(np.round(c * 255).astype('u1'))
        s.meshes.append(e); return len(s.meshes) - 1
    def item(s, name, *meshes): s.items.setdefault(name, []).extend(meshes)
    def picture(s, image, size=1024, alpha=False, quality=82):
        """keeps one of Blender's pictures as a small file beside the others"""
        from PIL import Image
        n = 's_' + ''.join(c if c.isalnum() else '_' for c in os.path.splitext(image.name)[0].split('-')[0])
        if n not in s.pics:
            w, h = image.size; px = np.empty(w * h * 4, 'f4'); image.pixels.foreach_get(px); im = Image.fromarray((np.clip(px.reshape(h, w, 4)[::-1], 0, 1) * 255 + .5).astype('u1'), 'RGBA')
            if not alpha: im = im.convert('RGB')
            else: # colour runs on under the cut-out parts, so edges stay clean from far away
                q = np.asarray(im).astype(float); m = q[..., 3:] > 100; q[..., :3] = np.where(m, q[..., :3], (q[..., :3] * m).sum((0, 1)) / max(1, m.sum())); im = Image.fromarray(q.astype('u1'), 'RGBA')
            if max(w, h) > size: im = im.resize((size, size * h // w), Image.LANCZOS)
            f = os.path.join(IOS, 'Data', 'pics', n + '.webp'); s.pics[n] = 1
            # the plants and the furniture share some: the bigger one stays
            if not (os.path.exists(f) and Image.open(f).width >= im.width): im.save(f, quality=quality, method=6)
        return n
    def save(s, name, **more):
        head = json.dumps(dict(meshes=s.meshes, materials=s.materials, items=s.items, **more), separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
        z = zlib.compressobj(9, zlib.DEFLATED, -15); d = z.compress(struct.pack('<I', len(head)) + head + bytes(s.blob)) + z.flush(); open(os.path.join(IOS, 'Data', name + '.gym'), 'wb').write(d)
        print(name, len(s.meshes), 'meshes', len(d) // 1024, 'KB', sum(m.get('k3', m['k']) for m in s.meshes) // 3, 'triangles')

def arrays(ob, mat=None, world=True):
    """one material's part of a mesh as plain lists, in the phone's axes: x right, y up, z towards you"""
    me = ob.data; me.calc_loop_triangles(); T = [t for t in me.loop_triangles if mat is None or t.material_index == mat]
    if not T: return None
    L = np.array([t.loops for t in T]); vi = np.empty(len(me.loops), 'i4'); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); cn = np.empty(len(me.loops) * 3, 'f4'); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
    uv = None
    if me.uv_layers.active: uv = np.empty(len(me.loops) * 2, 'f4'); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    l = L.reshape(-1); key = np.concatenate([vi[l][:, None], np.round(cn[l] * 50), np.round((uv[l] if uv is not None else np.zeros((len(l), 2))) * 8192)], 1).astype('i8'); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); q = l[first]
    p, n = co[vi[q]], cn[q]
    if world: M = np.array(ob.matrix_world); p = p @ M[:3, :3].T + M[:3, 3]; n = n @ np.linalg.inv(M[:3, :3]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    out = dict(p=p[:, [0, 2, 1]] * (1, 1, -1), n=n[:, [0, 2, 1]] * (1, 1, -1), i=inv.reshape(-1, 3))
    if uv is not None: out['uv'] = uv[q] * (1, -1) + (0, 1)
    return out
def lighter(ob, tris):
    c = ob.copy(); c.data = ob.data.copy(); bpy.context.collection.objects.link(c); c.data.calc_loop_triangles(); n = len(c.data.loop_triangles)
    if n > tris:
        m = c.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n; bpy.context.view_layer.objects.active = c; [o.select_set(False) for o in bpy.context.selected_objects]; c.select_set(True); bpy.ops.object.modifier_apply(modifier='d')
    return c
def bring(folder, name):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{folder}/{name}/{name}.gltf'); return {o.name.split('.')[0].replace(name + '_', ''): o for o in bpy.data.objects if o not in before and o.type == 'MESH'}
