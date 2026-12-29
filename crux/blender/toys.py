"""More toy icons, for the iPhone's menus: the ones the browser game has no use for. See icons.py, which draws the rest.

Run with:  python blender/toys.py out_dir [name ...]     (every one from both files, or only the ones named)
"""
import math, sys
import icons
from icons import *

def melt(p, n):
    """Round the corners of an outline given by only a few points, without shrinking it."""
    out = []
    for i, a in enumerate(p):
        b = p[(i + 1) % len(p)]; k = max(1, round(math.dist(a, b) / 0.05)); out += [(a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k) for j in range(k)]
    return icons.melt(out, 7 * n)

def i_ropes():
    for j in range(5): ring(0.66 - j * 0.015, 0.12, [ORANGE, 'ff9a4f'][j % 2], (0.02 * j, 0.32 - j * 0.17, 0.18 - 0.02 * j), (90, 0, 6 * (j - 2)), rough=0.55)
    for z in (-0.52, -0.36, -0.2): box(0.5, 0.15, 1.1, SKY, (0, 0, z), r=0.07, rough=0.55)
    tube([(0.05, -0.35, -0.5), (0.12, -0.42, -0.8), (0.4, -0.45, -0.98), (0.82, -0.4, -0.92)], 0.11, ORANGE, rough=0.55)
def i_carabiner(c=GOLD):
    p = soften([(-0.5, 0.86), (0.36, 0.96), (0.66, 0.5), (0.42, -0.9), (-0.32, -0.94), (-0.56, -0.6)], 0.34, 8); q = [(x * 1.0, 0, z) for x, z in p]; n = len(q); tube(q[:n] + [q[0]], 0.15, c, metal=0.45, rough=0.2)
    tube([(0.62, -0.02, 0.44), (0.45, -0.02, -0.62)], 0.105, GREY, metal=0.6, rough=0.2); [ball(0.15, GREY, (x, -0.02, z), metal=0.6, rough=0.2) for x, z in ((0.63, 0.46), (0.44, -0.64))]
def i_dumbbell():
    def f():
        cyl(0.13, 1.9, GREY, (0, 0, 0), (0, 90, 0), metal=0.6, rough=0.25)
        for e in (-1, 1): cyl(0.66, 0.3, VIOLET, (e * 0.52, 0, 0), (0, 90, 0), r=0.09); cyl(0.46, 0.24, PINK, (e * 0.82, 0, 0), (0, 90, 0), r=0.08); cyl(0.17, 0.16, GREY, (e * 1.02, 0, 0), (0, 90, 0), metal=0.6)
    group(made(f), (0, 0, 0), (0, -28, -8), 0.98)
def i_sofa():
    box(1.75, 1.0, 0.42, RED, (0, 0.36, 0.06), (-8, 0, 0), r=0.18, rough=0.5); [box(0.8, 0.36, 0.95, 'ff7b74', (e * 0.41, -0.08, -0.26), r=0.14, rough=0.5) for e in (-1, 1)]; box(1.9, 0.36, 1.05, RED, (0, 0, -0.56), r=0.1, rough=0.5)
    for e in (-1, 1): box(0.36, 0.78, 1.15, RED, (e * 0.94, -0.02, -0.34), r=0.17, rough=0.5); cyl(0.09, 0.3, WOOD, (e * 0.8, -0.38, -0.84), (180, 0, 0), top=0.06)
    box(0.52, 0.5, 0.2, YELLOW, (-0.5, -0.12, 0.14), (-14, 14, 0), r=0.1, rough=0.6)
def i_coffee():
    cyl(0.86, 0.12, WHITE, (0, 0, -0.86), r=0.05); cyl(0.42, 1.0, SKY, (-0.08, 0, -0.26), top=0.66, r=0.09); cyl(0.57, 0.04, '6b3f22', (-0.08, 0, 0.245), r=0.01, rough=0.2); ring(0.29, 0.09, SKY, (0.62, 0, -0.2)); slab(heart(0.2), 0.05, CREAM, (-0.08, -0.05, 0.28), (-80, 0, 0), r=0.015, grow=True)
    for x, h in ((-0.32, 0), (0.12, 0.1)): tube([(x + 0.1 * math.sin(t * 1.1), 0, 0.44 + h + t * 0.115) for t in range(6)], 0.07, WHITE, rough=0.6)
def i_bag():
    slab(soften([(-0.78, -0.95), (0.78, -0.95), (0.66, 0.5), (-0.66, 0.5)], 0.14), 0.7, PINK, r=0.08, rough=0.45); [tube([(0.3 * math.cos(math.radians(a)), y, 0.42 + 0.48 * math.sin(math.radians(a))) for a in range(0, 181, 15)], 0.065, WHITE, (0, 0, 0)) for y in (0.2, -0.24)]
    slab(star(0.36, 0.55, 5, 0.06), 0.12, YELLOW, (0, -0.38, -0.3), r=0.04, grow=True)
def i_plant():
    cyl(0.4, 0.72, ORANGE, (0, 0, -0.62), top=0.58, r=0.06, rough=0.55); cyl(0.66, 0.2, 'ff9a4f', (0, 0, -0.26), r=0.07, rough=0.55); cyl(0.55, 0.05, '5a3424', (0, 0, -0.15), rough=0.9)
    for a, l, t, c in [(-62, 0.85, 0.3, GREEN), (58, 0.9, 0.25, '27b45c'), (-26, 1.08, -0.1, '4fdc86'), (24, 1.12, 0.1, GREEN), (0, 1.0, -0.35, '27b45c')]: q = math.radians(a); ball(0.5 * l, c, (math.sin(q) * 0.52 * l, t * 0.4, -0.12 + math.cos(q) * 0.55 * l + 0.05), (0.42, 0.2, 1), (0, a, 0), rough=0.35)
def dome(r, c, pos):
    pts = [(r * math.sin(math.radians(a)), 0, r * math.cos(math.radians(a))) for a in range(0, 91, 5)]; me = bpy.data.meshes.new('d'); me.from_pydata(pts, [(i, i + 1) for i in range(len(pts) - 1)], []); o = bpy.data.objects.new('d', me); bpy.context.collection.objects.link(o)
    m = o.modifiers.new('s', 'SCREW'); m.steps = m.render_steps = 64; m.use_merge_vertices = True; return done(o, c, pos, (0, 0, 0), metal=0.4, rough=0.18)
def i_bell():
    cyl(0.98, 0.22, INK, (0, 0, -0.78), r=0.08); dome(0.86, GOLD, (0, 0, -0.68)); cyl(0.12, 0.3, GREY, (0, 0, 0.3), metal=0.6); ball(0.2, RED, (0, 0, 0.48), (1, 1, 0.75))
    for a, k in ((-42, 0.9), (-62, 0.75), (42, 0.9), (62, 0.75)): q = math.radians(a); tube([(math.sin(q) * 1.02, 0, -0.45 + math.cos(q) * 1.02), (math.sin(q) * (1.02 + 0.24 * k), 0, -0.45 + math.cos(q) * (1.02 + 0.24 * k))], 0.06, SKY)
def i_idea():
    ball(0.72, YELLOW, (0, 0, 0.24), glow=0.35, rough=0.1); cyl(0.34, 0.4, YELLOW, (0, 0, -0.46), top=0.5, glow=0.3); [cyl(0.36, 0.13, GREY, (0, 0, -0.68 - i * 0.15), metal=0.5, r=0.05) for i in range(2)]; cyl(0.2, 0.14, INK, (0, 0, -0.98), r=0.05)
    for a in (-90, -48, 48, 90): q = math.radians(a); tube([(math.sin(q) * 0.92, 0, 0.24 + math.cos(q) * 0.92), (math.sin(q) * 1.12, 0, 0.24 + math.cos(q) * 1.12)], 0.065, ORANGE)
def i_drop(): slab(melt([(0, 1.05)] + arc(0, -0.3, 0.66, 28, -208, 40), 2), 0.7, SKY, r=0.22, rough=0.08, grow=True); ball(0.16, WHITE, (-0.3, -0.42, -0.36), (0.7, 0.4, 1.3), (0, 24, 0))
def i_toilet():
    box(1.15, 0.72, 0.42, WHITE, (0, 0.5, 0.52), r=0.1); box(1.26, 0.14, 0.5, 'e4ecff', (0, 0.5, 0.92), r=0.05); ball(0.72, WHITE, (0, -0.12, -0.3), (0.86, 1, 0.62)); cyl(0.42, 0.62, WHITE, (0, 0.06, -0.7), top=0.34, r=0.08); o = ring(0.5, 0.12, SKY, (0, -0.14, 0.02), (0, 0, 0)); o.scale = (1.02, 1.2, 0.7); ball(0.42, '7fd0ff', (0, -0.14, 0.0), (1, 1.2, 0.12), rough=0.05); cyl(0.09, 0.08, GOLD, (0.3, 0.26, 0.66), (90, 0, 0))
def i_shoe():
    """a climbing shoe: pointed, turned down at the toe, with straps"""
    slab(melt([(-0.98, 0.62), (-0.5, 0.72), (-0.22, 0.3), (0.42, 0.02), (0.98, -0.42), (1.04, -0.62), (0.6, -0.56), (0.0, -0.36), (-0.5, -0.36), (-0.94, -0.42), (-1.02, 0.0)], 3), 0.62, TEAL, r=0.2, rough=0.45, grow=True)
    slab(melt([(-1.0, -0.36), (-0.5, -0.32), (0.0, -0.3), (0.6, -0.5), (1.12, -0.5), (1.1, -0.72), (0.62, -0.74), (0.0, -0.54), (-0.5, -0.56), (-1.0, -0.6)], 2), 0.68, INK, r=0.07, rough=0.6, grow=True)
    for x, z, a in ((-0.3, 0.3, 36), (0.08, 0.08, 32)): box(0.2, 0.5, 0.98, YELLOW, (x, 0, z), (0, a, 0), r=0.06)
    ring(0.13, 0.05, YELLOW, (-1.1, 0, 0.62))
def i_chair():
    for x in (-0.55, 0.55): box(0.15, 1.5, 0.15, WOOD, (x, 0.42, 0.2), r=0.06, rough=0.5); box(0.15, 0.85, 0.15, WOOD, (x, -0.42, -0.62), r=0.06, rough=0.5); box(0.15, 0.6, 0.15, WOOD, (x, 0.42, -0.75), r=0.06, rough=0.5)
    box(1.3, 0.2, 1.1, ORANGE, (0, 0, -0.16), r=0.09, rough=0.5); [box(1.05, 0.22, 0.12, ORANGE, (0, 0.42, z), r=0.06, rough=0.5) for z in (0.36, 0.74)]
def i_queue():
    for z in (-0.92, 0.92): cyl(0.74, 0.2, VIOLET, (0, 0, z), r=0.07)
    cyl(0.58, 0.82, 'c8ecff', (0, 0, 0.42), (180, 0, 0), top=0.1, r=0.05, rough=0.05); cyl(0.58, 0.82, 'c8ecff', (0, 0, -0.42), top=0.1, r=0.05, rough=0.05); cyl(0.6, 0.34, YELLOW, (0, -0.02, -0.64), top=0.36, r=0.05); cyl(0.12, 0.34, YELLOW, (0, -0.04, 0.38), top=0.46, r=0.03); [cyl(0.07, 1.8, GOLD, (e * 0.64, -0.2, 0), metal=0.3) for e in (-1, 1)]
def i_flame():
    slab(melt([(0.05, 1.1), (0.42, 0.55), (0.52, 0.18), (0.68, 0.34), (0.8, -0.3), (0.5, -0.86), (0, -1.0), (-0.5, -0.86), (-0.8, -0.3), (-0.6, 0.22), (-0.3, 0.5), (-0.05, 0.72)], 3), 0.56, RED, r=0.16, rough=0.25, grow=True, glow=0.15)
    slab(melt([(0.02, 0.42), (0.36, -0.12), (0.46, -0.5), (0.22, -0.84), (-0.22, -0.84), (-0.46, -0.5), (-0.3, -0.1)], 3), 0.3, YELLOW, (0, -0.32, 0), r=0.12, grow=True, glow=0.35)
def i_tortoise():
    ball(0.8, GREEN, (-0.12, 0, -0.2), (1, 0.85, 0.82)); [ball(0.23, '1f9a55', (x, y, z), (1, 1, 0.5), (0, r, 0)) for x, y, z, r in ((-0.12, -0.32, 0.36, 0), (-0.55, -0.42, 0.06, -40), (0.32, -0.42, 0.08, 40), (-0.12, -0.62, -0.02, 0))]
    cyl(0.84, 0.16, 'ffd968', (-0.12, 0, -0.42), r=0.07); ball(0.32, 'b9e07a', (0.86, -0.1, 0.06), (1.05, 0.9, 0.95)); cyl(0.17, 0.5, 'b9e07a', (0.68, -0.05, -0.2), (0, 30, 0)); [ball(0.2, 'b9e07a', (x, y, -0.62), (1, 1, 0.9)) for x in (-0.62, 0.36) for y in (-0.42, 0.4)]; ball(0.055, INK, (0.95, -0.37, 0.13)); ball(0.1, 'b9e07a', (-0.95, 0, -0.45))
def i_harness():
    ring(0.72, 0.13, RED, (0, 0, 0.42), (0, 0, 0), rough=0.5); [ring(0.4, 0.12, INK, (e * 0.42, -0.02, -0.5), (0, e * 8, 0), rough=0.5) for e in (-1, 1)]; tube([(0, -0.74, 0.42), (0, -0.62, -0.1), (0, -0.42, -0.44)], 0.09, YELLOW, rough=0.4); [tube([(e * 0.7, 0.1, 0.4), (e * 0.78, 0.06, -0.44)], 0.06, INK, rough=0.5) for e in (-1, 1)]
    def f(): i_carabiner(SKY)
    group(made(f), (0.0, -0.95, 0.02), (0, 0, 0), 0.36); box(0.34, 0.26, 0.12, GREY, (0.35, -0.68, 0.42), (0, 0, 24), r=0.05, metal=0.5)
def i_fresh():
    for e in (0, 180):
        q = [(0.72 * math.cos(math.radians(a + e)), 0, 0.72 * math.sin(math.radians(a + e))) for a in range(20, 141, 8)]; tube(q, 0.17, TEAL if e else SKY); a = math.radians(20 + e); slab([(-0.42, 0.06), (0.42, 0.06), (0, -0.5)], 0.34, TEAL if e else SKY, (0.72 * math.cos(a), 0, 0.72 * math.sin(a)), (0, 0 if not e else 180, 0), r=0.08, grow=True)
def i_clean():
    """a spray bottle and a sparkle"""
    box(0.86, 1.05, 0.56, SKY, (-0.22, 0, -0.46), r=0.18, rough=0.15); cyl(0.3, 0.3, SKY, (-0.22, 0, 0.16), top=0.17, r=0.05, rough=0.15); cyl(0.19, 0.2, WHITE, (-0.22, 0, 0.36), r=0.05); box(0.78, 0.26, 0.3, PINK, (-0.1, 0, 0.58), r=0.08); box(0.14, 0.36, 0.16, PINK, (0.06, 0, 0.36), (0, -24, 0), r=0.05); box(0.16, 0.16, 0.18, WHITE, (0.36, 0, 0.6), r=0.05); slab(rrect(0.6, 0.5, 0.1), 0.05, WHITE, (-0.22, -0.3, -0.5), r=0.015)
    [slab(star(k, 0.32, 4, 0.02), 0.12, YELLOW, (x, -0.2, z), r=0.03, glow=0.3, grow=True) for x, z, k in ((0.76, 0.02, 0.32), (0.52, -0.6, 0.2), (0.86, 0.86, 0.18))]
def i_mic():
    def f(): cyl(0.17, 1.25, INK, (0, 0, -0.55), top=0.25, r=0.06); cyl(0.33, 0.16, GOLD, (0, 0, 0.12), metal=0.4, r=0.05); ball(0.46, 'd4dcf2', (0, 0, 0.5), metal=0.5, rough=0.3); ring(0.46, 0.055, PINK, (0, 0, 0.5), (0, 0, 0)); [ring(0.46, 0.018, SLATE, (0, 0, 0.5), (90, 0, a)) for a in (0, 45, 90, 135)]
    group(made(f), (0.02, 0, 0.0), (0, 32, 0), 1.0); ball(0.17, YELLOW, (-0.72, 0, 0.12), (1.2, 0.8, 0.9)); tube([(-0.57, 0, 0.14), (-0.57, 0, 0.72), (-0.32, 0, 0.62)], 0.055, YELLOW)
def i_party():
    def f():
        cyl(0.46, 1.3, VIOLET, (0, 0, -0.5), (180, 0, 0), top=0.06, r=0.03); [ring(r, 0.05, YELLOW, (0, 0, z), (0, 0, 0)) for r, z in ((0.17, -0.82), (0.29, -0.46), (0.42, -0.08))]; cyl(0.4, 0.05, INK, (0, 0, 0.14))
    group(made(f), (-0.24, 0, -0.22), (0, 40, 0), 1.0)
    for x, z, c, k in ((0.24, 0.62, PINK, 1), (0.66, 0.24, SKY, 0.9), (0.86, 0.72, YELLOW, 1), (0.5, 0.98, GREEN, 0.8), (-0.06, 0.96, ORANGE, 0.8), (0.96, -0.1, RED, 0.8)): ball(0.11 * k, c, (x, -0.1, z))
    for q, c in (([(0.3, 0.28), (0.42, 0.5), (0.36, 0.7), (0.58, 0.8)], TEAL), ([(0.5, 0.06), (0.74, 0.0), (0.84, 0.2), (1.06, 0.22)], PINK)): tube([(x, 0.05, z) for x, z in q], 0.055, c)
def i_rex():
    g = '39b26a'; ball(0.6, g, (-0.22, 0, 0.34), (1, 0.8, 0.92)); box(1.12, 0.5, 0.8, g, (0.36, 0, 0.3), r=0.22, rough=0.45); box(0.98, 0.26, 0.7, '2c9857', (0.3, 0, -0.26), (0, 12, 0), r=0.12, rough=0.45); box(0.96, 0.18, 0.62, RED, (0.28, 0, -0.06), (0, 6, 0), r=0.06)
    cyl(0.5, 1.1, g, (-0.46, 0.04, -0.55), (0, 14, 0), top=0.42, r=0.12)
    for i in range(5): x = 0.02 + i * 0.2; cyl(0.075, 0.17, WHITE, (x, -0.33, 0.03), (180, 0, 0), top=0.005, r=0.004); cyl(0.07, 0.15, WHITE, (x + 0.02, -0.28, -0.12 - i * 0.03), top=0.005, r=0.004)
    ball(0.17, WHITE, (0.0, -0.4, 0.62), rough=0.1); ball(0.09, INK, (0.05, -0.54, 0.62)); box(0.42, 0.12, 0.22, '2c9857', (0.02, -0.4, 0.8), (0, 18, 0), r=0.05); [ball(0.05, INK, (0.84, -0.32, 0.46)) for _ in (0,)]; [cyl(0.13, 0.26, YELLOW, (x, 0.05, z), (0, a, 0), top=0.01, r=0.01) for x, z, a in ((-0.42, 0.92, -24), (-0.76, 0.62, -56), (-0.94, 0.2, -80), (-0.98, -0.24, -84))]
def i_tornado():
    for i, (r, x, z) in enumerate([(0.95, 0, 0.8), (0.76, 0.1, 0.45), (0.58, -0.04, 0.12), (0.42, 0.08, -0.2), (0.28, 0.16, -0.5), (0.14, 0.06, -0.8)]): ball(r, [WHITE, 'd5def3', 'b9c7ea'][i % 3], (x, 0, z), (1, 0.8, 0.26 / r + 0.02), rough=0.5)
    [ball(0.13, c, (x, -0.3, z), (1.1, 0.8, 0.9)) for x, z, c in ((0.86, 0.1, PINK), (-0.76, -0.1, ORANGE), (0.62, -0.62, TEAL))]
def i_stink():
    """a very old sock"""
    slab(melt([(-0.42, 0.72), (0.2, 0.72), (0.24, 0.0), (0.5, -0.34), (0.86, -0.56), (0.84, -0.92), (0.3, -1.0), (-0.2, -0.72), (-0.46, -0.3)], 3), 0.5, 'c9b27a', (-0.12, 0, 0), r=0.17, rough=0.7, grow=True); box(0.98, 0.3, 0.72, RED, (-0.22, 0, 0.72), r=0.12, rough=0.6); ball(0.2, 'a88f55', (0.5, -0.3, -0.72), (1, 0.4, 0.8), rough=0.8)
    for x, h in ((0.52, 0.1), (0.86, -0.12)): tube([(x + 0.09 * math.sin(t * 1.2), 0, h + t * 0.13) for t in range(7)], 0.065, '8ed34a', rough=0.6)
def i_runaway():
    """a hold that has had enough"""
    slab(melt([(-0.72, -0.1), (-0.5, 0.62), (0.2, 0.86), (0.74, 0.4), (0.68, -0.14), (0, -0.34)], 3), 0.72, ORANGE, r=0.24, rough=0.35, grow=True); [ball(0.17, WHITE, (x, -0.42, 0.34)) for x in (0.02, 0.4)]; [ball(0.085, INK, (x + 0.05, -0.56, 0.35)) for x in (0.02, 0.4)]
    tube([(0.1, -0.44, 0.02), (0.24, -0.46, -0.04), (0.38, -0.44, 0.04)], 0.04, INK); tube([(-0.24, 0, -0.36), (-0.5, 0, -0.62), (-0.86, 0, -0.52)], 0.09, INK); tube([(0.24, 0, -0.36), (0.5, 0, -0.66), (0.4, 0, -0.96)], 0.09, INK); ball(0.17, RED, (-0.94, 0, -0.44), (0.7, 1, 1.3)); ball(0.17, RED, (0.5, 0, -0.98), (1.4, 1, 0.7)); [box(w, 0.07, 0.07, SKY, (-1.0, 0, z), r=0.03) for w, z in ((0.3, 0.5), (0.42, 0.22))]
def i_sound():
    slab(melt([(-0.95, 0.32), (-0.5, 0.32), (0.05, 0.82), (0.05, -0.82), (-0.5, -0.32), (-0.95, -0.32)], 1), 0.5, SKY, r=0.1, grow=True)
    for r, c in ((0.42, PINK), (0.78, VIOLET)): tube([(0.22 + r * math.cos(math.radians(a)), 0, r * math.sin(math.radians(a))) for a in range(-48, 49, 8)], 0.09, c)
def i_touch():
    ring(0.56, 0.08, YELLOW, (-0.1, 0.1, 0.62)); box(0.32, 1.2, 0.34, SKIN, (-0.1, 0, 0.12), r=0.15, rough=0.5); [box(0.28, 0.55, 0.34, SKIN, (0.2 + i * 0.27, 0, -0.2 - i * 0.05), r=0.13, rough=0.5) for i in range(3)]; box(1.08, 0.72, 0.42, SKIN, (0.24, 0, -0.52), r=0.2, rough=0.5); box(0.3, 0.7, 0.32, SKIN, (-0.4, -0.02, -0.38), (0, -42, 0), r=0.14, rough=0.5); box(0.94, 0.3, 0.52, BLUE, (0.26, 0, -0.96), r=0.09)
def i_endless(): tube([(1.0 * math.sin(t) / (1 + 0.35 * math.cos(t) ** 2), -0.12 * math.cos(t), 1.05 * math.sin(t) * math.cos(t) / (1 + 0.35 * math.cos(t) ** 2)) for t in [2 * math.pi * i / 80 for i in range(81)]], 0.2, GREEN, rough=0.2)
def i_key(): ring(0.42, 0.15, GOLD, (-0.46, 0, 0.46), metal=0.35); tube([(-0.16, 0, 0.16), (0.82, 0, -0.82)], 0.13, GOLD, metal=0.35); [tube([(x, 0, -x), (x + 0.26, 0, -x + 0.26)], 0.11, GOLD, metal=0.35) for x in (0.42, 0.72)]; disc(0.2, 0.1, VIOLET, (-0.46, 0.0, 0.46))
def i_tools():
    def a(): box(0.3, 1.5, 0.22, SKY, (0, 0, -0.3), r=0.1, metal=0.2); slab([(0.5 * math.cos(math.radians(q)), 0.5 * math.sin(math.radians(q))) for q in range(125, 416, 10)] + [(0.18, 0.02), (-0.18, 0.02)], 0.26, SKY, (0, 0, 0.6), r=0.06, metal=0.2)
    def b(): cyl(0.2, 0.75, ORANGE, (0, 0, -0.62), r=0.09); cyl(0.09, 1.0, GREY, (0, 0, 0.2), metal=0.6); box(0.26, 0.2, 0.1, GREY, (0, 0, 0.76), r=0.03, metal=0.6)
    group(made(b), (0, 0.22, 0), (0, 44, 0), 1.05); group(made(a), (0, -0.12, 0), (0, -44, 0), 1.0)
def i_news():
    slab(rrect(1.75, 1.95, 0.1), 0.26, WHITE, (0.04, 0, 0), (0, -5, 0), r=0.05, rough=0.55); q = (0, -5, 0); box(1.4, 0.28, 0.05, INK, (-0.03, -0.15, 0.66), q, r=0.03); box(0.68, 0.62, 0.05, ORANGE, (-0.36, -0.15, 0.1), q, r=0.04); [box(w, 0.09, 0.05, GREY, (x, -0.15, z), q, r=0.03) for w, x, z in ((0.58, 0.38, 0.36), (0.58, 0.37, 0.14), (0.58, 0.35, -0.08), (1.36, 0.02, -0.42), (1.36, 0.0, -0.62), (0.9, -0.24, -0.8))]
def i_medal():
    for e in (-1, 1): slab([(-0.2, 0), (0.24, 0), (0.24, 1.0), (-0.2, 1.0)], 0.12, [RED, BLUE][e > 0], (e * 0.26, 0.05 * e, 0.12), (0, e * 22, 0), r=0.03, rough=0.5)
    disc(0.62, 0.24, GOLD, (0, -0.16, -0.38), metal=0.3, rough=0.2, r=0.08); ring(0.48, 0.045, 'ffd968', (0, -0.29, -0.38)); slab(star(0.32), 0.12, WHITE, (0, -0.3, -0.38), r=0.03)
def i_stopwatch(): cyl(0.13, 0.3, GREY, (0, 0, 0.92), metal=0.5); box(0.42, 0.18, 0.3, RED, (0, 0, 1.04), r=0.07); disc(0.88, 0.36, YELLOW, (0, 0, -0.08), r=0.12); disc(0.7, 0.12, WHITE, (0, -0.17, -0.08), r=0.04); slab([(0, 0)] + arc(0, 0, 0.6, 90, 5, 12), 0.05, RED, (0, -0.24, -0.08), r=0.015); ball(0.1, INK, (0, -0.29, -0.08)); tube([(0, -0.29, -0.08), (0.5, -0.29, -0.04)], 0.05, INK)
def i_film():
    box(1.35, 0.95, 0.62, INK, (-0.2, 0, -0.3), r=0.14); slab(melt([(0.5, 0.12), (1.05, 0.42), (1.05, -0.5), (0.5, -0.22)], 1), 0.46, SKY, (0, 0, -0.24), r=0.06, grow=True); [disc(0.42, 0.26, c, (x, 0, 0.52), r=0.07) for x, c in ((-0.52, PINK), (0.24, YELLOW))]; [disc(0.13, 0.3, WHITE, (x, 0, 0.52), r=0.03) for x in (-0.52, 0.24)]; ball(0.09, RED, (0.2, -0.3, -0.04), glow=0.6); box(0.5, 0.14, 0.05, SKY, (-0.45, -0.32, -0.36), r=0.03)
def i_here():
    """somebody on the map"""
    slab(melt([(0, -1.0), (0.62, 0.02), (0.72, 0.42)] + arc(0, 0.36, 0.72, 10, 170, 16) + [(-0.72, 0.42), (-0.62, 0.02)], 2), 0.42, GREEN, (0, 0.05, 0), r=0.13, grow=True); disc(0.5, 0.14, WHITE, (0, -0.2, 0.36), r=0.05); ball(0.17, INK, (0, -0.3, 0.5), (1, 0.6, 1)); slab(soften(arc(0, 0, 0.32, 0, 180, 14), 0.05), 0.14, INK, (0, -0.3, 0.08), r=0.04, grow=True)
def i_buzz():
    for i, (h, c) in enumerate([(0.62, SKY), (1.3, PINK), (1.95, VIOLET), (1.1, YELLOW), (0.7, GREEN)]): box(0.3, h, 0.36, c, (-0.84 + i * 0.42, 0, 0), r=0.14, rough=0.2)
def i_new(): a, b = 0.31, 0.92; slab(soften([(-a, b), (a, b), (a, a), (b, a), (b, -a), (a, -a), (a, -b), (-a, -b), (-a, -a), (-b, -a), (-b, a), (-a, a)], 0.16), 0.62, GREEN, r=0.14, rough=0.2)
def i_undo():
    q = [(0.66 * math.cos(math.radians(a)) + 0.08, 0, 0.66 * math.sin(math.radians(a)) - 0.16) for a in range(-150, 111, 8)]; tube(q, 0.17, ORANGE); slab([(0.32, 0.5), (0.32, -0.5), (-0.56, 0)], 0.36, ORANGE, (-0.3, 0, 0.48), (0, 12, 0), r=0.08, grow=True)
def i_view():
    """four corners pulled apart: see it all"""
    for ex in (-1, 1):
        for ez in (-1, 1): slab(soften([(0, 0), (0.62, 0), (0.62, -0.22), (0.4, -0.22), (0.62 * 0.36, -0.4), (0.22, -0.62), (0, -0.62)], 0.05), 0.36, SKY, (ex * -0.95 if ex > 0 else 0.95, 0, ez * 0.9), (0, 0, 0) if ex > 0 and ez > 0 else (0, 90, 0) if ex < 0 and ez > 0 else (0, -90, 0) if ex > 0 else (0, 180, 0), r=0.06)
    box(0.72, 0.6, 0.4, ORANGE, r=0.12); slab([(-0.52, 0), (0, 0.42), (0.52, 0)], 0.46, YELLOW, (0, 0, 0.24), r=0.06, grow=True)
def i_pizza():
    slab(melt([(-0.86, 0.62), (0.86, 0.62), (0, -1.0)], 1), 0.24, YELLOW, (0, 0, 0), r=0.07, rough=0.4); tube([(-0.92, 0, 0.62), (-0.46, 0, 0.8), (0, 0, 0.86), (0.46, 0, 0.8), (0.92, 0, 0.62)], 0.19, 'e2a052', rough=0.6); [disc(0.2, 0.12, RED, (x, -0.13, z), r=0.04) for x, z in ((-0.36, 0.3), (0.3, 0.36), (0.02, -0.22))]; [ball(0.09, GREEN, (x, -0.16, z), (1.3, 0.5, 0.8), (0, r, 0)) for x, z, r in ((0.0, 0.16, 30), (-0.16, -0.5, -30), (0.44, 0.02, 60))]
def i_food():
    """a burger"""
    ball(0.92, 'e59a45', (0, 0, 0.12), (1, 0.85, 0.72), rough=0.35); cyl(0.95, 0.2, GREEN, (0, 0, -0.1), r=0.08); cyl(0.9, 0.2, '7a4526', (0, 0, -0.3), r=0.08, rough=0.6); box(1.36, 0.08, 1.2, YELLOW, (0, 0, -0.17), (0, 0, 20), r=0.03); cyl(0.9, 0.34, 'e59a45', (0, 0, -0.6), r=0.13, rough=0.35); [ball(0.06, CREAM, (x, y, z), (1, 1, 0.6)) for x, y, z in ((-0.3, -0.5, 0.6), (0.2, -0.6, 0.54), (0.0, -0.3, 0.74), (0.5, -0.4, 0.56), (-0.55, -0.4, 0.5))]
def i_gift(): box(1.45, 1.1, 1.2, VIOLET, (0, 0, -0.4), r=0.1); box(1.65, 0.36, 1.4, 'a27cff', (0, 0, 0.26), r=0.08); box(0.3, 1.5, 1.44, YELLOW, (0, 0, -0.18), r=0.05); [ring(0.27, 0.1, YELLOW, (e * 0.3, 0, 0.66), (90, e * 24, 0)) for e in (-1, 1)]; ball(0.15, YELLOW, (0, 0, 0.5))
def i_warn(): slab(soften([(0, 1.0), (1.05, -0.8), (-1.05, -0.8)], 0.3), 0.36, YELLOW, r=0.1, rough=0.25); box(0.2, 0.72, 0.12, INK, (0, -0.2, 0.05), r=0.09); ball(0.13, INK, (0, -0.2, -0.52), (1, 0.6, 1))
def i_tick(): disc(0.95, 0.4, GREEN, r=0.13, rough=0.2); tube([(-0.42, -0.24, -0.02), (-0.12, -0.24, -0.34), (0.44, -0.24, 0.32)], 0.12, WHITE)

if __name__ == '__main__':
    mine = {k: v for k, v in list(globals().items()) if k.startswith('i_') and getattr(v, '__module__', '') == '__main__'}; every = {k: v for k, v in vars(icons).items() if k.startswith('i_')} | mine
    make(every, sys.argv[1], sys.argv[2:])
