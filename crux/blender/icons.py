"""The menu icons: little toy models with one set of lamps, rendered to transparent pictures.

Run with:  python blender/icons.py out_dir [name ...]     (needs `pip install bpy`)
"""
import math, os, sys
import bpy
from mathutils import Euler, Vector

OUT = (sys.argv + ['.'])[1]; ONLY = sys.argv[2:]
RED, ORANGE, YELLOW, GREEN, TEAL, SKY, BLUE, VIOLET, PINK = 'ff4b45', 'ff7a22', 'ffc21a', '2fc96b', '19bfae', '45b4ff', '2f6dff', '8a5cff', 'ff4b98'
WHITE, CREAM, INK, SLATE, GREY, WOOD, GOLD, SKIN = 'ffffff', 'fff0d2', '2a3352', '5d6c94', 'c3cee2', 'd99a55', 'ffb514', 'f2b48c'
mats = {}

def lin(h): return tuple((((int(h, 16) >> s) & 255) / 255) ** 2.2 for s in (16, 8, 0)) + (1,)
def mat(c, rough=0.32, metal=0.0, glow=0.0, glass=0.0):
    k = (c, rough, metal, glow, glass)
    if k in mats: return mats[k]
    m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; i = b.inputs
    i['Base Color'].default_value = lin(c); i['Roughness'].default_value = rough; i['Metallic'].default_value = metal
    i['Coat Weight'].default_value = 0.5; i['Coat Roughness'].default_value = 0.12
    if not metal: i['Subsurface Weight'].default_value = 0.12; i['Subsurface Radius'].default_value = (0.3, 0.2, 0.15); i['Subsurface Scale'].default_value = 0.2
    if glow: i['Emission Color'].default_value = lin(c); i['Emission Strength'].default_value = glow
    mats[k] = m; return m

def done(o, c, pos, rot, smooth=True, **kw):
    o.location = pos; o.rotation_euler = Euler([math.radians(a) for a in rot]); o.data.materials.append(mat(c, **kw))
    if smooth and o.type == 'MESH': o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    return o
def bevel(o, r, n=5):
    m = o.modifiers.new('b', 'BEVEL'); m.width = r; m.segments = n; m.limit_method = 'ANGLE'; m.angle_limit = 0.6; m.harden_normals = False
def box(w, h, d, c, pos=(0, 0, 0), rot=(0, 0, 0), r=0.1, **kw):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = (w, d, h); bpy.ops.object.transform_apply(scale=True); bevel(o, min(r, w / 2.05, h / 2.05, d / 2.05)); return done(o, c, pos, rot, **kw)
def cyl(rad, h, c, pos=(0, 0, 0), rot=(0, 0, 0), top=None, r=0.06, **kw):
    bpy.ops.mesh.primitive_cone_add(vertices=64, radius1=rad, radius2=rad if top is None else top, depth=h); o = bpy.context.object; bevel(o, r); return done(o, c, pos, rot, **kw)
def disc(rad, d, c, pos=(0, 0, 0), rot=(0, 0, 0), **kw): return cyl(rad, d, c, pos, (90 + rot[0], rot[1], rot[2]), **kw)
def ball(rad, c, pos=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), **kw):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=rad); o = bpy.context.object; o.scale = scale; return done(o, c, pos, rot, **kw)
def ring(R, rad, c, pos=(0, 0, 0), rot=(90, 0, 0), **kw):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=rad, major_segments=72, minor_segments=24); return done(bpy.context.object, c, pos, rot, **kw)
def curve(lists, closed=True):
    cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '2D' if closed else '3D'
    for pts in lists:
        s = cu.splines.new('POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = closed
        for p, q in zip(s.points, pts): p.co = (*q, *([0] * (3 - len(q))), 1)
    o = bpy.data.objects.new('c', cu); bpy.context.collection.objects.link(o); return o
def slab(pts, d, c, pos=(0, 0, 0), rot=(0, 0, 0), r=0.07, holes=(), grow=False, **kw):
    # with `grow` the rounding is added outside the outline, which suits shapes with sharp tips or notches
    """A flat shape, cut out thick with rounded edges, facing the viewer."""
    o = curve([pts, *holes]); u = o.data; u.fill_mode = 'BOTH'; u.extrude = max(0.001, d / 2 - r); u.bevel_depth = r; u.bevel_resolution = 5; u.offset = 0 if grow else -r
    o.data.materials.append(mat(c, **kw)); o.location = pos; o.rotation_mode = 'XYZ'
    o.rotation_euler = (Euler([math.radians(a) for a in rot]).to_matrix() @ Euler((math.pi / 2, 0, 0)).to_matrix()).to_euler(); return o
def tube(pts, rad, c, pos=(0, 0, 0), **kw):
    o = curve([pts], False); o.data.bevel_depth = rad; o.data.bevel_resolution = 6; o.data.use_fill_caps = True; o.data.materials.append(mat(c, **kw)); o.location = pos
    for p in (pts[0], pts[-1]): ball(rad, c, tuple(a + b for a, b in zip(p, pos)), **kw)
    return o
font = None
def text(s, size, c, pos=(0, 0, 0), rot=(0, 0, 0), d=0.12, **kw):
    global font
    font = font or bpy.data.fonts.load(os.environ['ICON_FONT'])
    u = bpy.data.curves.new('t', 'FONT'); u.body = s; u.font = font; u.size = size; u.align_x = 'CENTER'; u.align_y = 'CENTER'; u.extrude = d / 2; u.bevel_depth = 0.025; u.bevel_resolution = 3
    o = bpy.data.objects.new('t', u); bpy.context.collection.objects.link(o); u.materials.append(mat(c, **kw)); o.location = pos
    o.rotation_euler = (Euler([math.radians(a) for a in rot]).to_matrix() @ Euler((math.pi / 2, 0, 0)).to_matrix()).to_euler(); return o
def group(objs, pos=(0, 0, 0), rot=(0, 0, 0), k=1):
    e = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(e)
    for o in objs:
        if o and not o.parent: o.parent = e
    e.location = pos; e.rotation_euler = Euler([math.radians(a) for a in rot]); e.scale = (k, k, k); return e
def made(f):
    """Everything a function adds to the scene."""
    was = set(bpy.data.objects); f(); return [o for o in bpy.data.objects if o not in was]

arc = lambda cx, cy, r, a, b, n=24: [(cx + r * math.cos(math.radians(a + (b - a) * i / n)), cy + r * math.sin(math.radians(a + (b - a) * i / n))) for i in range(n + 1)]
def rrect(w, h, r): return arc(w / 2 - r, h / 2 - r, r, 0, 90, 8) + arc(-w / 2 + r, h / 2 - r, r, 90, 180, 8) + arc(-w / 2 + r, -h / 2 + r, r, 180, 270, 8) + arc(w / 2 - r, -h / 2 + r, r, 270, 360, 8)
def star(R=1, q=0.52, n=5, soft=0.1):
    p = [((R if i % 2 == 0 else R * q) * math.sin(math.pi * i / n), (R if i % 2 == 0 else R * q) * math.cos(math.pi * i / n)) for i in range(2 * n)]; return soften(p, soft)
def soften(p, r, n=6):
    out = []
    for i, b in enumerate(p):
        a, c = p[i - 1], p[(i + 1) % len(p)]; va, vc = (Vector(a) - Vector(b)), (Vector(c) - Vector(b)); k = min(r, va.length * 0.45, vc.length * 0.45); s, e = Vector(b) + va.normalized() * k, Vector(b) + vc.normalized() * k
        for j in range(n + 1): t = j / n; out.append(tuple(s * (1 - t) ** 2 + Vector(b) * 2 * t * (1 - t) + e * t * t))
    return out
def melt(p, n):
    """Round off sharp tips, which would otherwise shoot out into spikes when the edge is rounded."""
    for _ in range(n): p = [((p[i - 1][0] + p[i][0] * 2 + p[(i + 1) % len(p)][0]) / 4, (p[i - 1][1] + p[i][1] * 2 + p[(i + 1) % len(p)][1]) / 4) for i in range(len(p))]
    return p
heart = lambda k=1: melt([(k * 0.0625 * 16 * math.sin(t) ** 3, k * (0.0625 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) + 0.12)) for t in [2 * math.pi * i / 90 for i in range(90)]], 5)
BOLT = [(0.18, 1.05), (-0.72, -0.12), (-0.1, -0.12), (-0.28, -1.05), (0.72, 0.22), (0.08, 0.22), (0.42, 1.05)]
def cloud(c=WHITE, x=0, z=0, k=1, y=0): 
    for a, b, r in [(-0.55, -0.12, 0.42), (0.02, 0.16, 0.6), (0.6, -0.08, 0.46), (0.1, -0.2, 0.4)]: ball(r * k, c, (x + a * k, y, z + b * k), (1, 0.8, 1), rough=0.5)
    box(1.65 * k, 0.5 * k, 0.6 * k, c, (x, y, z - 0.3 * k), r=0.25 * k, rough=0.5)
def sun(x=0, z=0, k=1, y=0, c=YELLOW):
    ball(0.62 * k, c, (x, y, z), (1, 0.8, 1), glow=0.25)
    for i in range(10): a = math.pi * 2 * i / 10; cyl(0.15 * k, 0.34 * k, ORANGE, (x + math.sin(a) * 0.94 * k, y, z + math.cos(a) * 0.94 * k), (0, math.degrees(a), 0), top=0.06 * k, r=0.05 * k)
def flake(k=1, x=0, z=0, y=0, c='bfe9ff'):
    for i in range(3):
        a = math.radians(60 * i); s, q = math.sin(a), math.cos(a); tube([(-s * k, 0, -q * k), (s * k, 0, q * k)], 0.1 * k, c, (x, y, z), rough=0.15)
        for sg in (-1, 1):
            for e in (-1, 1):
                b = a + e * math.radians(48); m = 0.58 * k * sg; tube([(s * m, 0, q * m), (s * m + math.sin(b) * 0.34 * k * sg, 0, q * m + math.cos(b) * 0.34 * k * sg)], 0.075 * k, c, (x, y, z), rough=0.15)
def bust(top, x=0, y=0, k=1, hair='5a3424', skin=SKIN, z=0):
    ball(0.5 * k, skin, (x, y, z + 0.42 * k), (0.92, 0.9, 1), rough=0.5); ball(0.54 * k, hair, (x, y + 0.08 * k, z + 0.58 * k), (0.98, 0.95, 0.82), rough=0.55); ball(0.46 * k, skin, (x, y - 0.12 * k, z + 0.36 * k), (0.93, 0.9, 0.98), rough=0.5)
    ball(0.86 * k, top, (x, y, z - 0.86 * k), (1, 0.66, 0.92), rough=0.5); cyl(0.2 * k, 0.3 * k, skin, (x, y, z - 0.12 * k), rough=0.5)
    for e in (-1, 1): ball(0.06 * k, INK, (x + e * 0.17 * k, y - 0.53 * k, z + 0.42 * k), rough=0.1)
def coin(x, y, z, rot=(0, 0, 0), k=1, face=True):
    def f():
        disc(0.8, 0.26, GOLD, rough=0.22, metal=0.25, r=0.07); ring(0.62, 0.055, 'ffd968', (0, -0.13, 0), metal=0.25)
        if face: text('£', 1.05, 'fff1b8', (0, -0.14, -0.02), rough=0.3)
    group(made(f), (x, y, z), rot, k)
def trophy(k=1):
    pts = [(0.0, -0.5), (0.3, -0.42), (0.55, -0.1), (0.68, 0.35), (0.72, 0.85)]
    cu = [(p[0], 0, p[1]) for p in pts]
    me = bpy.data.meshes.new('cup'); me.from_pydata(cu + [(0.6, 0, 0.85), (0.52, 0, 0.3), (0.0, 0, -0.2)], [(i, i + 1) for i in range(7)], []); o = bpy.data.objects.new('cup', me); bpy.context.collection.objects.link(o)
    s = o.modifiers.new('s', 'SCREW'); s.steps = s.render_steps = 64; s.use_merge_vertices = True; u = o.modifiers.new('u', 'SUBSURF'); u.levels = u.render_levels = 2; done(o, GOLD, (0, 0, 0.12), (0, 0, 0), rough=0.2, metal=0.35)
    for e in (-1, 1): ring(0.34, 0.085, GOLD, (e * 0.72, 0.02, 0.5), rough=0.2, metal=0.35)
    cyl(0.13, 0.5, GOLD, (0, 0, -0.5), rough=0.2, metal=0.35); cyl(0.4, 0.14, GOLD, (0, 0, -0.72), rough=0.2, metal=0.35); box(0.96, 0.3, 0.8, INK, (0, 0, -0.94), r=0.08); slab(star(0.34), 0.12, WHITE, (0, -0.72, 0.5), (-8, 0, 0), r=0.03)
def page(w=1.45, h=1.9, c=WHITE, x=0, y=0, z=0): slab(rrect(w, h, 0.16), 0.16, c, (x, y, z), r=0.05, rough=0.5)
def building(w, h, d, c, x, y, z0, roof, win=CREAM, cols=2, rows=3):
    box(w, h, d, c, (x, y, z0 + h / 2), r=0.07, rough=0.5); box(w + 0.12, 0.14, d + 0.12, roof, (x, y, z0 + h), r=0.05)
    for i in range(cols):
        for j in range(rows): box(w / cols * 0.5, h / rows * 0.48, 0.06, win, (x + (i - (cols - 1) / 2) * w / cols * 0.88, y - d / 2 - 0.01, z0 + h * (j + 0.55) / rows), r=0.03, glow=0.25)

def i_build():
    def f():
        cyl(0.17, 1.75, ORANGE, (0, 0, -0.35), rough=0.4); cyl(0.2, 0.5, INK, (0, 0, -1.0), rough=0.6, r=0.08); cyl(0.2, 0.12, YELLOW, (0, 0, 0.36))
        box(0.62, 0.46, 0.5, GREY, (0, 0, 0.68), metal=0.5, rough=0.25); cyl(0.31, 0.5, GREY, (-0.5, 0, 0.68), (0, 90, 0), metal=0.5, rough=0.25, r=0.09)
        slab([(0.25, 0.24), (0.98, -0.02), (1.1, -0.14), (1.0, -0.2), (0.25, -0.2)], 0.42, GREY, (0, 0, 0.68), r=0.06, metal=0.5, rough=0.25)
    group(made(f), (0.05, 0, 0.08), (0, 38, 0), 1.02)
def i_team():
    bust(PINK, 0.62, 0.55, 0.82, '2b2130', 'b8754c', 0.18); bust(YELLOW, -0.62, 0.55, 0.82, 'e2a44a', SKIN, 0.18); bust(SKY, 0, -0.1, 1.02, '6b3a22', 'e8a67c', 0.02)
def i_events():
    """a calendar with the big day starred"""
    R = (0, 0, -14)
    box(1.72, 1.66, 0.34, WHITE, (0, 0, -0.1), R, r=0.16, rough=0.35); box(1.74, 0.5, 0.38, PINK, (0, 0, 0.56), R, r=0.14, rough=0.25); q = math.radians(-14); at = lambda x, z, y=-0.2: (x * math.cos(q) - y * math.sin(q), x * math.sin(q) + y * math.cos(q), z)
    for x in (-0.46, 0.46): cyl(0.085, 0.42, SLATE, at(x, 0.86, 0.0), R, r=0.07, metal=0.3, rough=0.25)
    for i, (x, z) in enumerate([(-0.52, 0.08), (0, 0.08), (0.52, 0.08), (-0.52, -0.42), (0, -0.42)]): box(0.36, 0.34, 0.1, ('b9c6e4', 'b9c6e4', SKY, SKY, 'b9c6e4')[i], at(x, z), R, r=0.08, rough=0.35)
    slab(star(0.56, 0.55, 5, 0.1), 0.34, YELLOW, at(0.5, -0.52, -0.36), (0, 8, -14), r=0.11, rough=0.2, glow=0.1, grow=True)
def i_money():
    for j in range(4): cyl(0.62, 0.25, GOLD, (0.55, 0.35, -0.86 + j * 0.27), rough=0.22, metal=0.25, r=0.06); ring(0.62, 0.02, 'd98a00', (0.55, 0.35, -0.73 + j * 0.27), (0, 0, 0))
    coin(-0.24, -0.35, 0.08, (0, 0, -14), 1.08)
def i_gym():
    box(1.95, 0.16, 1.5, '6b7bb0', (0, 0, -0.92), r=0.06); box(1.7, 1.15, 1.15, VIOLET, (0, 0.05, -0.3), r=0.07, rough=0.45)
    slab([(-1.02, 0), (0, 0.72), (1.02, 0), (1.02, -0.16), (-1.02, -0.16)], 1.42, YELLOW, (0, 0.05, 0.36), r=0.06)
    slab([(-0.56, 0), (0.56, 0), (0.46, 1.42), (-0.46, 1.42)], 0.26, CREAM, (0, -0.8, -0.86), (0, 0, 0), r=0.06, rough=0.6)
    for x, z, c in [(-0.26, 0.24, RED), (0.24, 0.4, TEAL), (-0.18, 0.66, ORANGE), (0.22, 0.9, PINK), (-0.2, 1.14, SKY)]: ball(0.14, c, (x, -0.95, -0.86 + z), (1.1, 0.7, 0.85))
def i_heart(): slab(heart(0.84), 0.66, RED, (0, 0, -0.02), r=0.2, rough=0.2, grow=True)
def i_star(): slab(star(0.92, 0.55, 5, 0.16), 0.6, YELLOW, (0, 0, -0.06), r=0.18, rough=0.2, glow=0.08, grow=True)
def i_bolt(): slab(soften(BOLT, 0.12), 0.46, SKY, (0, 0, 0), r=0.12, rough=0.2, glow=0.1)
def i_goals():
    cyl(0.09, 2.1, GREY, (-0.62, 0, -0.02), metal=0.4); ball(0.15, GOLD, (-0.62, 0, 1.06)); cyl(0.42, 0.16, INK, (-0.62, 0, -1.04), r=0.06)
    n = 14; pts = [(x / n * 1.45, 0.09 * math.sin(x / n * 6.2)) for x in range(n + 1)]; slab([(a, b + 0.42) for a, b in pts] + [(1.15, 0)] + [(a, b - 0.42) for a, b in reversed(pts)], 0.18, PINK, (-0.55, 0, 0.5), r=0.05); slab(star(0.27), 0.1, WHITE, (0.02, -0.14, 0.56), r=0.03)
def i_ball():
    ball(0.98, 'cfd9ff', (0, 0, -0.05), rough=0.2, metal=0.5)
    for i in range(1, 12):
        t = math.pi * i / 12; n = max(4, round(24 * math.sin(t)))
        for j in range(n):
            a = 2 * math.pi * (j + 0.5 * (i % 2)) / n
            if math.sin(a) > 0.25: continue
            c = [WHITE, 'c9b6ff', 'ffb3da', '9fdcff', WHITE, 'ffe08a'][(i * 7 + j * 5) % 6]; box(0.2, 0.2, 0.07, c, (0.99 * math.sin(t) * math.cos(a), 0.99 * math.sin(t) * math.sin(a), -0.05 + 0.99 * math.cos(t)), (90 - math.degrees(t), 0, math.degrees(a) + 90), r=0.02, metal=0.4, rough=0.15, glow=0.15)
    cyl(0.16, 0.2, GOLD, (0, 0, 1.0), metal=0.3)
def i_sunny(): sun()
def i_fair(): sun(0.42, 0.4, 0.78, 0.5); cloud(WHITE, -0.12, -0.32, 0.92, -0.1)
def i_cloudy(): cloud('a9b8d6', 0.36, 0.34, 0.72, 0.6); cloud(WHITE, -0.1, -0.2, 1, -0.1)
def drops(c=SKY):
    for x, z in [(-0.55, -0.72), (0.02, -0.9), (0.56, -0.7)]: ball(0.15, c, (x, -0.1, z), rough=0.1); cyl(0.14, 0.3, c, (x + 0.03, -0.1, z + 0.17), (0, 8, 0), top=0.02, r=0.01, rough=0.1)
def i_rain(): cloud('cdd8ec', 0, 0.3, 1.02); drops()
def i_storm(): cloud('8794ba', 0, 0.36, 1.02); slab(soften([(p[0] * 0.62, p[1] * 0.62) for p in BOLT], 0.07), 0.3, YELLOW, (0.0, -0.35, -0.52), r=0.07, glow=0.35)
def i_snow(): cloud('eef4ff', 0, 0.34, 1.0); [flake(0.27, x, z, -0.15) for x, z in [(-0.55, -0.66), (0.05, -0.9), (0.62, -0.62)]]
def i_frost(): flake(1.02)
def i_heat():
    sun(0.42, 0.42, 0.8, 0.5); box(0.44, 1.7, 0.4, WHITE, (-0.4, -0.2, 0.18), r=0.2); ball(0.42, WHITE, (-0.4, -0.2, -0.72)); ball(0.31, RED, (-0.4, -0.38, -0.72), rough=0.1); box(0.17, 1.1, 0.12, RED, (-0.4, -0.4, 0.0), r=0.06)
def i_holds():
    ball(0.6, ORANGE, (-0.42, 0, 0.42), (1, 0.7, 0.86), (0, 18, 0)); cyl(0.1, 0.1, GREY, (-0.42, -0.42, 0.44), (90, 0, 0), metal=0.6)
    ball(0.46, TEAL, (0.56, 0, 0.18), (0.82, 0.7, 1.1), (0, -20, 0)); cyl(0.09, 0.1, GREY, (0.56, -0.33, 0.2), (90, 0, 0), metal=0.6)
    slab(soften([(-0.62, -0.18), (-0.5, 0.26), (0.5, 0.3), (0.66, -0.1), (0.2, -0.3)], 0.2), 0.62, PINK, (-0.02, -0.05, -0.62), (0, -6, 0), r=0.18); cyl(0.09, 0.1, GREY, (0, -0.37, -0.6), (90, 0, 0), metal=0.6)
def i_grow():
    for i, (h, c) in enumerate([(0.62, SKY), (1.0, TEAL), (1.42, GREEN)]): box(0.52, h, 0.52, c, (-0.66 + i * 0.6, 0.1, -0.98 + h / 2), r=0.1)
    slab(soften([(-1.0, -0.25), (-0.3, 0.42), (0.02, 0.12), (0.52, 0.62), (0.34, 0.8), (0.98, 0.95), (0.86, 0.3), (0.68, 0.46), (0.02, -0.2), (-0.3, 0.1), (-0.86, -0.42)], 0.05), 0.2, YELLOW, (0, -0.4, 0.22), r=0.05)
def i_rules():
    slab(rrect(1.6, 2.0, 0.2), 0.2, TEAL, (0, 0.1, -0.06), r=0.06); page(1.3, 1.6, WHITE, 0, -0.06, -0.12); box(0.72, 0.28, 0.3, GOLD, (0, -0.06, 0.88), r=0.09, metal=0.3)
    for i, c in enumerate([GREEN, GREEN, RED]):
        z = 0.42 - i * 0.48; box(0.62, 0.12, 0.06, GREY, (0.2, -0.17, z), r=0.03)
        if i < 2: tube([(-0.5, 0, z), (-0.4, 0, z - 0.12), (-0.22, 0, z + 0.14)], 0.055, c, (0, -0.18, 0))
        else: [tube([(-0.48, 0, z - e * 0.12), (-0.24, 0, z + e * 0.12)], 0.055, c, (0, -0.18, 0)) for e in (-1, 1)]
def bubble(c=WHITE, w=2.0, h=1.5, z=0.12): slab(rrect(w, h, 0.48), 0.42, c, (0, 0, z), r=0.12, rough=0.4); slab(soften([(-0.5, 0.3), (0.05, 0.3), (-0.55, -0.36)], 0.03), 0.32, c, (0, 0, z - h / 2 - 0.05), r=0.09, rough=0.4, grow=True)
def i_wants(): bubble(); slab(heart(0.46), 0.3, RED, (0, -0.28, 0.1), r=0.1, rough=0.2, grow=True)
def i_today():
    """a clock, so it can't be mistaken for the events calendar"""
    disc(1.0, 0.34, RED, r=0.12, rough=0.25); disc(0.8, 0.12, WHITE, (0, -0.16, 0), r=0.04, rough=0.4)
    for i in range(12): a = math.pi * i / 6; box(0.07, 0.17 if i % 3 == 0 else 0.09, 0.05, SLATE, (math.sin(a) * 0.65, -0.23, math.cos(a) * 0.65), (0, math.degrees(a), 0), r=0.02)
    tube([(0, -0.27, 0), (-0.27, -0.27, 0.22)], 0.07, INK); tube([(0, -0.29, 0), (0.12, -0.29, 0.5)], 0.055, INK); ball(0.1, YELLOW, (0, -0.32, 0))
def i_feed():
    slab(rrect(1.12, 2.05, 0.22), 0.24, INK, (-0.18, 0.1, 0), (0, 0, -10), r=0.07); slab(rrect(0.94, 1.74, 0.12), 0.06, VIOLET, (-0.2, -0.04, 0), (0, 0, -10), r=0.02, glow=0.25)
    def f(): slab(rrect(1.0, 0.72, 0.24), 0.26, WHITE, r=0.08, rough=0.4); slab(heart(0.22), 0.16, PINK, (0, -0.16, 0), r=0.05, grow=True)
    group(made(f), (0.45, -0.45, 0.36), (0, 6, -10)); box(0.62, 0.1, 0.05, 'cdbcff', (-0.26, -0.12, -0.42), (0, 0, -10), r=0.02); box(0.42, 0.1, 0.05, 'cdbcff', (-0.36, -0.14, -0.62), (0, 0, -10), r=0.02)
def i_sponsors():
    cyl(0.08, 2.1, WOOD, (0, 0.05, 0.92), (0, 90, 0)); [ball(0.14, GOLD, (e * 1.04, 0.05, 0.92)) for e in (-1, 1)]
    slab([(-0.76, 0.9), (0.76, 0.9), (0.76, -0.95), (0, -0.55), (-0.76, -0.95)], 0.16, GREEN, (0, -0.02, 0), r=0.05, rough=0.5); disc(0.44, 0.12, WHITE, (0, -0.14, 0.24)); slab(star(0.27, 0.52), 0.12, GREEN, (0, -0.22, 0.24), r=0.03)
def i_contracts():
    page(1.5, 1.9, CREAM, 0, 0, 0.06); [box(w, 0.12, 0.06, 'c9b48e', (x, -0.1, z), r=0.03) for w, x, z in [(0.62, -0.24, 0.64), (1.02, 0, 0.32), (1.02, 0, 0.06), (0.56, -0.23, -0.2)]]
    for e in (-1, 1): slab([(-0.12, 0.1), (0.14, 0.1), (0.14, -0.5), (0.01, -0.36), (-0.12, -0.5)], 0.08, BLUE, (0.4 + e * 0.11, -0.14, -0.62), (0, -e * 14, 0), r=0.02)
    disc(0.36, 0.2, BLUE, (0.4, -0.2, -0.46)); slab(star(0.2), 0.1, WHITE, (0.4, -0.32, -0.46), r=0.02)
def i_faces():
    slab(rrect(2.05, 1.4, 0.22), 0.18, ORANGE, (0, 0, 0), (0, -6, 0), r=0.06); 
    def f(): slab(rrect(0.8, 0.96, 0.12), 0.08, CREAM, r=0.02)
    group(made(f), (-0.5, -0.12, -0.03), (0, -6, 0)); bust(SKY, -0.5, -0.16, 0.42, '3a2620', SKIN, 0.05)
    [box(w, 0.14, 0.06, CREAM, (x, -0.13, z), (0, -6, 0), r=0.04) for w, x, z in [(0.74, 0.48, 0.34), (0.74, 0.46, 0.06), (0.46, 0.3, -0.24)]]
def i_rivals(): building(0.92, 1.9, 0.8, SKY, 0.45, 0.35, -1, WHITE, rows=4); building(0.95, 1.25, 0.8, PINK, -0.5, -0.2, -1, WHITE, rows=3); box(2.2, 0.12, 1.7, '6b7bb0', (0, 0.05, -1.0), r=0.05)
def i_prizes(): group(made(trophy), (0, 0, 0.04), (0, 0, 0), 1.0)
def i_album():
    box(1.95, 1.3, 0.62, VIOLET, (0, 0, -0.14), r=0.16); box(0.7, 0.3, 0.5, VIOLET, (-0.1, 0, 0.6), r=0.1); box(1.97, 0.34, 0.64, INK, (0, 0, -0.2), r=0.05, rough=0.6)
    cyl(0.55, 0.36, WHITE, (0, -0.42, -0.14), (90, 0, 0)); cyl(0.42, 0.2, INK, (0, -0.58, -0.14), (90, 0, 0), rough=0.1); ball(0.3, SKY, (0, -0.6, -0.14), (1, 0.35, 1), rough=0.05); ball(0.08, WHITE, (-0.1, -0.71, -0.02)); box(0.3, 0.16, 0.08, YELLOW, (0.66, -0.32, 0.3), r=0.04, glow=0.4); cyl(0.13, 0.14, RED, (0.68, 0, 0.56))
def i_messages():
    slab(rrect(2.0, 1.4, 0.2), 0.34, SKY, (0, 0, -0.06), r=0.09); slab(soften([(-0.92, 0.6), (0.92, 0.6), (0, -0.28)], 0.16), 0.16, WHITE, (0, -0.16, -0.05), r=0.05); disc(0.26, 0.2, RED, (0.88, -0.24, 0.62))
def i_save():
    slab(soften([(-0.92, -0.92), (0.92, -0.92), (0.92, 0.62), (0.62, 0.92), (-0.92, 0.92)], 0.14), 0.3, BLUE, r=0.07); slab(rrect(1.0, 0.66, 0.08), 0.12, GREY, (-0.02, -0.16, 0.58), r=0.03, metal=0.5); box(0.2, 0.4, 0.08, INK, (0.24, -0.22, 0.58), r=0.03); slab(rrect(1.36, 0.82, 0.1), 0.1, WHITE, (0, -0.16, -0.42), r=0.03); [box(0.96, 0.09, 0.05, SKY, (0, -0.22, z), r=0.02) for z in (-0.28, -0.52)]
def cog(n=8, R=1.0, q=0.76):
    p = []
    for i in range(n): a = 360 / n * i; p += [(R * math.sin(math.radians(a + d)) * k, R * math.cos(math.radians(a + d)) * k) for d, k in [(-14, q), (-9, 1), (9, 1), (14, q)]]
    return soften(p, 0.07, 4)
def i_settings(): slab(cog(), 0.46, 'aebbe0', holes=[list(reversed(arc(0, 0, 0.26, 0, 345, 24)))], r=0.09, metal=0.25, rough=0.25); ring(0.42, 0.09, ORANGE, (0, -0.2, 0))
def i_look(): ring(0.62, 0.15, VIOLET, (-0.2, 0, 0.24)); disc(0.58, 0.08, 'c8ecff', (-0.2, 0, 0.24), rough=0.05); cyl(0.16, 0.95, ORANGE, (0.62, 0, -0.62), (0, -45, 0)); slab(arc(0, 0, 0.42, 110, 165, 10) + list(reversed(arc(0, 0, 0.3, 110, 165, 10))), 0.05, WHITE, (-0.2, -0.08, 0.24), r=0.02)
def i_wall():
    slab([(-0.82, -1), (0.82, -1), (0.62, 1), (-0.62, 1)], 0.36, 'f3cf9d', (0, 0, 0), (10, 0, 0), r=0.06, rough=0.6)
    for x, z, c, k in [(-0.35, -0.62, RED, 1), (0.32, -0.36, SKY, 1.1), (-0.22, -0.02, YELLOW, 1.2), (0.28, 0.3, PINK, 1), (-0.24, 0.62, GREEN, 1)]: ball(0.17 * k, c, (x, -0.26 + z * 0.17, z), (1.15, 0.8, 0.85))
def i_lock(): ring(0.42, 0.12, GREY, (0, 0, 0.3), metal=0.5); [cyl(0.12, 0.4, GREY, (e * 0.42, 0, 0.12), metal=0.5) for e in (-1, 1)]; box(1.45, 1.2, 0.66, GOLD, (0, 0, -0.42), r=0.18); disc(0.17, 0.1, INK, (0, -0.33, -0.34)); box(0.13, 0.36, 0.1, INK, (0, -0.33, -0.52), r=0.04)
def i_sun(): sun()
def i_dusk():
    slab(arc(0, 0, 0.72, 0, 180, 30), 0.5, ORANGE, (0, 0, -0.32), r=0.14, glow=0.25)
    for i in range(5): a = math.radians(-72 + 36 * i); cyl(0.13, 0.34, YELLOW, (math.sin(a) * 1.02, 0, -0.32 + math.cos(a) * 1.02), (0, math.degrees(a), 0), top=0.06, r=0.04)
    box(2.1, 0.2, 0.5, PINK, (0, 0, -0.52), r=0.1); box(1.3, 0.17, 0.4, VIOLET, (0, 0, -0.84), r=0.08)
def i_moon(): slab(melt(arc(0, 0, 0.9, 62, 328, 50) + list(reversed(arc(0.46, 0.24, 0.72, 100, 290, 40))), 5), 0.5, 'ffe28a', (-0.05, 0, 0), r=0.12, glow=0.15, grow=True); slab(star(0.27), 0.16, WHITE, (0.56, -0.1, 0.42), r=0.04, glow=0.3)
def i_megaphone():
    def f():
        cyl(0.86, 1.15, RED, (0, 0, 0.45), top=0.3, r=0.05); cyl(0.9, 0.16, WHITE, (0, 0, -0.14), r=0.06); cyl(0.72, 0.1, 'a8202a', (0, 0, -0.2)); cyl(0.33, 0.42, WHITE, (0, 0, 1.14), r=0.09); box(0.2, 0.7, 0.24, INK, (0.52, 0, 0.72), (0, 72, 0), r=0.08)
    group(made(f), (0.32, 0, 0.3), (0, 118, -24), 0.95)
def i_bank():
    box(2.05, 0.2, 1.1, GREY, (0, 0, -0.94), r=0.05); [cyl(0.15, 1.0, WHITE, (x, -0.22, -0.34)) for x in (-0.69, -0.23, 0.23, 0.69)]; box(1.7, 1.0, 0.6, '8fa3d4', (0, 0.25, -0.34), r=0.04); slab([(-1.08, 0), (0, 0.78), (1.08, 0), (1.08, -0.16), (-1.08, -0.16)], 1.05, SKY, (0, 0, 0.32), r=0.05); disc(0.22, 0.12, GOLD, (0, -0.55, 0.56))
def i_chart(): box(2.05, 0.18, 0.7, INK, (0, 0, -0.95), r=0.06); [box(0.46, h, 0.46, c, (x, 0, -0.86 + h / 2), r=0.09) for x, h, c in [(-0.66, 0.8, SKY), (0, 1.75, ORANGE), (0.66, 1.25, GREEN)]]
def i_tag(): slab(soften([(-0.95, 0.25), (-0.45, 0.72), (1.0, 0.72), (1.0, -0.72), (-0.45, -0.72), (-0.95, -0.25)], 0.16), 0.3, GREEN, (0, 0, 0), (0, -38, 0), r=0.08, holes=[]); disc(0.15, 0.34, WHITE, (-0.5, 0, -0.4)); text('£', 1.15, WHITE, (0.16, -0.24, 0.12), (0, 0, 0))
def i_cap():
    slab([(-1.1, 0), (0, 0.62), (1.1, 0), (0, -0.62)], 0.16, INK, (0, 0, 0.36), (56, 0, 0), r=0.05); cyl(0.6, 0.62, '3a4570', (0, 0, 0.0), r=0.08); tube([(0, 0, 0), (0.55, -0.32, 0.02), (0.85, -0.42, -0.16), (0.88, -0.44, -0.55)], 0.045, YELLOW, (0, -0.02, 0.48)); cyl(0.14, 0.4, YELLOW, (0.88, -0.46, -0.26), top=0.08); ball(0.1, YELLOW, (0, 0, 0.48))
def i_part():
    for r in range(4):
        for i in range(3 if r % 2 == 0 else 4):
            w = 0.62; x = (i - 1) * 0.66 if r % 2 == 0 else (i - 1.5) * 0.66; e = r % 2 and i in (0, 3); box(w / 2 if e else w, 0.4, 0.5, ['ff8a5c', 'f2764a', 'ff9a70'][(r + i) % 3], (x * (0.75 if e else 1), 0, -0.66 + r * 0.44), r=0.07, rough=0.6)
def i_door(): slab(rrect(1.35, 2.1, 0.12), 0.2, WHITE, (0, 0.1, 0), r=0.05); box(1.05, 1.86, 0.24, ORANGE, (0, -0.02, -0.06), r=0.05); box(0.62, 0.62, 0.1, 'c8ecff', (0, -0.14, 0.36), r=0.04, rough=0.1); ball(0.1, GOLD, (0.36, -0.22, -0.2), metal=0.3)
def i_window():
    slab(rrect(1.95, 1.75, 0.14), 0.26, WHITE, (0, 0.06, 0.05), r=0.06); [box(0.76, 0.66, 0.16, 'a8e0ff', (x, -0.08, z), r=0.04, rough=0.05) for x in (-0.43, 0.43) for z in (-0.32, 0.42)]; box(2.15, 0.18, 0.5, WHITE, (0, -0.1, -0.88), r=0.06)
def i_rubber():
    def f(): box(1.05, 0.66, 0.5, PINK, (-0.48, 0, 0), r=0.16, rough=0.6); box(1.0, 0.7, 0.54, BLUE, (0.4, 0, 0), r=0.07); box(0.14, 0.71, 0.55, WHITE, (0.1, 0, 0), r=0.03)
    group(made(f), (0, 0, 0.05), (0, -32, 0), 1.08)
def i_land():
    box(1.9, 0.42, 1.7, '9a6a43', (0, 0, -0.62), r=0.08, rough=0.7); box(1.94, 0.24, 1.74, GREEN, (0, 0, -0.34), r=0.1, rough=0.6); [box(w, h, 0.26, YELLOW, (0, -0.1, 0.5), r=0.1) for w, h in [(1.05, 0.34), (0.34, 1.05)]]
def i_roof():
    box(1.5, 0.8, 1.0, CREAM, (0, 0.1, -0.66), r=0.05, rough=0.5); slab([(-1.06, 0), (0, 0.66), (1.06, 0), (1.06, -0.15), (-1.06, -0.15)], 1.3, RED, (0, 0.1, -0.24), r=0.06)
    slab([(-0.16, -0.62), (-0.16, 0.02), (-0.42, 0.02), (0, 0.5), (0.42, 0.02), (0.16, 0.02), (0.16, -0.62)], 0.3, YELLOW, (0, -0.75, 0.42), r=0.06, grow=True)
def i_copy():
    slab(rrect(1.4, 1.4, 0.2), 0.16, SKY, (0.3, 0.3, 0.26), r=0.05); slab(rrect(1.4, 1.4, 0.2), 0.2, WHITE, (-0.26, -0.1, -0.24), r=0.06); box(0.5, 0.5, 0.1, ORANGE, (-0.5, -0.24, -0.02), r=0.05); box(0.44, 0.94, 0.1, TEAL, (0.1, -0.24, -0.24), r=0.05); box(0.5, 0.32, 0.1, PINK, (-0.5, -0.24, -0.55), r=0.05)
def i_brush():
    def f(): cyl(0.13, 1.2, ORANGE, (0, 0, 0.62), top=0.1); cyl(0.22, 0.34, GREY, (0, 0, -0.1), metal=0.5); ball(0.28, SKY, (0, 0, -0.5), (1, 0.7, 1.3), rough=0.3); cyl(0.2, 0.4, SKY, (0, 0, -0.85), top=0.02, r=0.01, rot=(180, 0, 0), rough=0.3)
    group(made(f), (0.0, 0, 0.05), (0, 40, 0), 1.05)
def i_bin():
    cyl(0.62, 1.3, RED, (0, 0, -0.32), (180, 0, 0), top=0.78, r=0.08); cyl(0.86, 0.2, 'ff7b74', (0, 0, 0.46), r=0.08); ring(0.22, 0.07, 'ff7b74', (0, 0, 0.62)); [box(0.12, 0.86, 0.1, 'c22a2c', (x, -0.66 + abs(x) * 0.25, -0.32), r=0.04) for x in (-0.34, 0, 0.34)]

def studio():
    s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.device = 'CPU'; c.samples = 56; c.use_denoising = True; c.max_bounces = 6
    s.render.resolution_x = s.render.resolution_y = 256; s.render.film_transparent = True; s.view_settings.view_transform = 'Standard'; s.render.threads_mode = 'FIXED'; s.render.threads = 2; s.render.image_settings.color_mode = 'RGBA'
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.86, 0.9, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.62
    def lamp(pos, size, power, col):
        l = bpy.data.lights.new('l', 'AREA'); l.size = size; l.energy = power; l.color = col; o = bpy.data.objects.new('l', l); o.location = pos; o.rotation_euler = (-Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
    lamp((-3, -4.5, 5), 3, 330, (1, 0.96, 0.9)); lamp((4.5, 1.5, 2.5), 2, 230, (0.75, 0.86, 1)); lamp((-4, 2.5, 0.5), 2, 130, (1, 0.72, 0.86))
    cam = bpy.data.cameras.new('c'); cam.lens = 85; o = bpy.data.objects.new('c', cam); d = Vector((-2.3, -7.2, 1.9)); o.location = d; o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o); s.camera = o

def make(what, out, only, size=256):
    """Draw every `i_` function in `what`, or only the ones named."""
    global font
    for n in only or [k[2:] for k in list(what) if k.startswith('i_')]:
        bpy.ops.wm.read_factory_settings(use_empty=True); mats.clear(); font = None; studio(); r = bpy.context.scene.render; r.resolution_x = r.resolution_y = size; what['i_' + n]()
        r.filepath = os.path.join(out, n + '.png'); bpy.ops.render.render(write_still=True); print('made', n, flush=True)
if __name__ == '__main__': make(globals(), OUT, ONLY)
