"""Upholstery, settled with Blender's cloth solver so the creases are where cloth would put them."""
from kit import *
import bmesh
def sheet_box(w, h, d, seg, r):
    """a boxy cushion cover, stitched from panels"""
    bpy.ops.mesh.primitive_cube_add(size=1); ob = bpy.context.object; ob.scale = (w, d, h); active(ob); bpy.ops.object.transform_apply(scale=True)
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for ax, ln in ((0, w), (1, d), (2, h)):
        n = max(2, round(ln / seg)); es = [e for e in bm.edges if abs((e.verts[0].co - e.verts[1].co)[ax]) > ln * .9]; bmesh.ops.subdivide_edges(bm, edges=es, cuts=n - 1, use_grid_fill=True)
    bm.to_mesh(ob.data); bm.free()
    for v in ob.data.vertices:
        # ease the corners in plan so nothing starts out sharp
        x, y, z = v.co; ix, iy, iz = max(0, abs(x) - w / 2 + r), max(0, abs(y) - d / 2 + r), max(0, abs(z) - h / 2 + r); n = math.sqrt(ix * ix + iy * iy + iz * iz)
        if n > r: k = r / n; v.co = Vector((math.copysign(w / 2 - r + ix * k, x) if ix else x, math.copysign(d / 2 - r + iy * k, y) if iy else y, math.copysign(h / 2 - r + iz * k, z) if iz else z))
    return ob
def fold(ob, amount, scale, seed):
    """a hint of slack in the cover before it is filled, so it creases like something that has been sat on"""
    for v in ob.data.vertices: v.co += v.normal * amount * noise.noise(Vector((v.co.x * scale + seed, v.co.y * scale, v.co.z * scale)))
def piping(path, r, n=8):
    """a corded seam round a closed loop"""
    v, f, N = [], [], len(path)
    for i, p in enumerate(path):
        t = (path[(i + 1) % N] - path[i - 1]).normalized(); a = t.orthogonal().normalized() if abs(t.z) > .99 else t.cross(Vector((0, 0, 1))).normalized(); b = t.cross(a)
        for k in range(n): q = k / n * 2 * math.pi; v.append(p + (a * math.cos(q) + b * math.sin(q)) * r)
        for k in range(n): f.append((i * n + k, ((i + 1) % N) * n + k, ((i + 1) % N) * n + (k + 1) % n, i * n + (k + 1) % n))
    return facing_out(link('piping', v, f))
def rim(ob, w, d, z, r, n=88, out=.002):
    """find the edge of the settled cushion at one height, for the piping to follow"""
    t = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get()); path = []
    for i in range(n):
        a = i / n * 2 * math.pi; c, s = math.cos(a), math.sin(a); q = 1 / max(abs(c) / (w * .5), abs(s) / (d * .5)); o = Vector((c * q * 1.5, s * q * 1.5, z)); h = t.ray_cast(o, Vector((-c, -s, 0)))
        if h[0]: path.append(h[0] + Vector((c, s, 0)) * out)
    return piping(path, r)
def cushion(name, w, h, d, tris, pressure, seed, pipe=True):
    reset(); ob = sheet_box(w, h, d, .026, min(.045, h * .3)); fold(ob, .012, 5, seed); cloth(ob, 34, pressure, 0, shrink=-.035, stiff=14, bend=.25); mod(ob, 'SUBSURF', levels=1); mod(ob, 'SMOOTH', factor=.5, iterations=1)
    lo = lighter(ob, tris); obs = [lo]
    if pipe:
        for z in (h * .33, -h * .33): obs.append(rim(ob, w, d, z, .0055))
        for o in obs[1:]: o.data.shade_smooth()
        lo = join(obs)
    p = verts(lo); print(name, 'size', np.round(p.max(0) - p.min(0), 3)); export(name, lo, None, occlusion(lo, .08, 48), .5)
def throw(name, s, seed):
    """two squares of cloth sewn together and filled"""
    reset(); ob = sheet_box(s, .03, s, .022, .012); fold(ob, .006, 7, seed); cloth(ob, 40, 2, 0, shrink=-.02, stiff=12, bend=.12); mod(ob, 'SUBSURF', levels=1); mod(ob, 'SMOOTH', factor=.5, iterations=1); lo = lighter(ob, 1700); p = verts(lo); print(name, 'size', np.round(p.max(0) - p.min(0), 3)); export(name, lo, None, occlusion(lo, .08, 48), .55)
def beanbag():
    """dropped on the floor half full"""
    reset(); bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=40, radius=.44); ob = bpy.context.object
    for v in ob.data.vertices:
        z = v.co.z / .44; k = 1.06 - .4 * max(0, z) ** 1.5; v.co = Vector((v.co.x * k, v.co.y * k, (v.co.z * (1.1 if z > 0 else .72)) + .33))
    fold(ob, .03, 4.5, 3); cloth(ob, 62, 9, 1.0, shrink=-.03, stiff=22, bend=.6, floor=0, mass=.35); mod(ob, 'SUBSURF', levels=1); mod(ob, 'SMOOTH', factor=.5, iterations=1); lo = lighter(ob, 4200)
    p = verts(lo); print('beanbag size', np.round(p.min(0), 3), np.round(p.max(0), 3)); export('beanbag', lo, None, occlusion(lo, .14, 48, floor=0), .45)
def frame():
    """the body of the sofa: deep base, a rolled arm at each end, and a padded back"""
    reset(); W, D = 3.0, .92; parts = []
    def pad(x0, y0, z0, x1, y1, z1, r):
        bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = (x1 - x0, z1 - z0, y1 - y0); o.location = ((x0 + x1) / 2, (z0 + z1) / 2, (y0 + y1) / 2); active(o); bpy.ops.object.transform_apply(scale=True, location=True); mod(o, 'BEVEL', width=r, segments=5); parts.append(o); return o
    pad(.06, .13, .07, W - .06, .37, .9, .03); pad(.1, .14, .03, W - .1, .8, .25, .06)
    for x in (.0, W - .22): pad(x + .015, .13, .05, x + .205, .56, .9, .035)
    # rolled arms: a fat bolster with a pleated face
    for x in (.11, W - .11):
        o = sculpt([limb((x, .575, .1), (x, .575, .865), .083, .088, W3)], .016, .01); mod(o, 'SMOOTH', factor=.5, iterations=3); finish(o, 900); parts.append(o)
        ring = [P(x + math.cos(i / 40 * 6.2832) * .078, .575 + math.sin(i / 40 * 6.2832) * .078, .93) for i in range(40)]; parts.append(piping(ring, .006, 6))
    for x in (.11, W - .11): parts.append(limb_foot(x, .13)); parts.append(limb_foot(x, .84))
    foot = {id(o) for o in parts[-4:]}; cols = []
    for o in parts: cols.append((len(o.data.vertices), hexc(0x7a4f30) if id(o) in foot else (1, .97, .94)))
    ob = join(parts); c = np.concatenate([np.tile(k, (n, 1)) for n, k in cols]); export('sofa_frame', ob, c, occlusion(ob, .2, 48, floor=0), .4, sharp=.7)
W3 = (1, 1, 1)
def limb_foot(x, z):
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=.017, radius2=.03, depth=.15, location=(x, z, .07)); return bpy.context.object
def build():
    cushion('seat', .86, .15, .68, 2300, .16, 1); cushion('back', .82, .4, .17, 2300, .3, 5); throw('throw', .4, 2); beanbag(); frame(); save('soft')
