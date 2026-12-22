from kit import *
# half width, half height, how far it stands out: the same numbers the climbers' hands use
SIZE = dict(jug=(.147, .083, .088), edge=(.137, .042, .041), crimp=(.091, .035, .038), pinch=(.051, .115, .067), pocket=(.106, .085, .07), foot=(.048, .038, .035), sloper=(.153, .108, .08))
W = (1, 1, 1)
def bolt(z, r=.0085): return limb((0, 0, z - .012), (0, 0, z + .08), r, r, W)
def shape(k):
    w, h, d = SIZE[k]; e = lambda x, y, z, a, b, c, **q: B((x * w, y * h, z * d), (a * w, b * h, c * d), W, **q)
    if k == 'jug': return [e(0, -.12, .1, .97, .84, .88), e(-.5, .1, .1, .5, .82, .66), e(.5, .1, .1, .5, .82, .66), limb((-.68 * w, .52 * h, .5 * d), (0, .4 * h, .8 * d), .017, .021, W), limb((0, .4 * h, .8 * d), (.68 * w, .52 * h, .5 * d), .021, .017, W)], [B((0, .98 * h, .34 * d), (.66 * w, .52 * h, .3 * d), W, rot=(-.32, 0, 0))], bolt(.52 * d), .016
    if k == 'edge': return [e(0, -.3, 0, 1, .74, .8), limb((-.8 * w, .22 * h, .5 * d), (.8 * w, .3 * h, .5 * d), .0125, .0125, W), limb((-.8 * w, .0, .5 * d), (.8 * w, .0, .52 * d), .015, .015, W)], [B((0, .98 * h, .42 * d), (1.1 * w, .4 * h, .36 * d), W)], bolt(.45 * d, .0072), .009
    if k == 'crimp': return [e(0, -.25, 0, 1, .8, .74), limb((-.62 * w, .3 * h, .58 * d), (.5 * w, .42 * h, .62 * d), .0095, .0095, W), e(.72, .35, .2, .3, .62, .7)], [B((-.1 * w, .96 * h, .42 * d), (.68 * w, .34 * h, .36 * d), W)], bolt(.4 * d, .0065), .008
    if k == 'pinch': return [e(-.1, .52, .1, .86, .5, .86), e(.06, -.5, .1, .92, .52, .9), e(0, 0, .1, .62, .7, .92), limb((.0, .7 * h, .84 * d), (0, -.7 * h, .84 * d), .014, .015, W)], [e(-1.18, .02, .75, .56, .44, .6), e(1.22, -.02, .75, .56, .48, .6)], bolt(.6 * d, .0072), .013
    if k == 'pocket': return [e(0, 0, .05, 1, 1, .92), e(-.45, -.35, .1, .5, .6, .74), e(.5, .2, .1, .46, .6, .7)], [B((0, .2 * h, 1.0 * d), (.36 * w, .4 * h, .78 * d), W), e(0, .5, 1.15, .52, .4, .5)], limb((.0, -.62 * h, .3 * d), (0, -.62 * h, 1.6 * d), .0072, .0072, W), .013
    if k == 'foot': return [e(0, -.1, .05, .98, .86, .9), limb((-.55 * w, .34 * h, .5 * d), (.55 * w, .38 * h, .5 * d), .0085, .0085, W)], [], bolt(.5 * d, .0062), .008
    return [e(0, 0, .02, 1, 1, .95), e(-.4, .15, .1, .56, .72, .86), e(.45, -.2, .1, .48, .66, .7)], [], bolt(.5 * d, .0085), .02
def one(k):
    w, h, d = SIZE[k]; add, cut, hole, soft = shape(k)
    grain = lambda p: np.array([.0016 * noise.noise(Vector(q * 38)) for q in p]) + np.where(p[:, 2] < -.003, .1, 0)
    ob = sculpt(add, min(w, h, d) / (15 if k != 'foot' else 11), soft, cut + [hole], ripple=grain); mod(ob, 'SMOOTH', factor=.5, iterations=2)
    lo = lighter(ob, dict(jug=1150, sloper=820, pinch=820, pocket=1000, edge=820, crimp=760, foot=380)[k])
    p = verts(lo); ao = occlusion(lo, .1, 96, floor=None); r = np.hypot(p[:, 0], p[:, 1] - (-.62 * h if k == 'pocket' else 0)); hr = hole.size[0]
    tone = np.where((r < hr * 1.25) & (p[:, 2] < d * .82), .16, 1.0); tone *= 1 - .3 * np.exp(-np.maximum(p[:, 2], 0) / .008)
    # chalk settles where hands go
    v = verts(lo); top = np.clip(v[:, 1] / h, 0, 1) * np.clip(p[:, 2] / d, 0, 1); tone = tone * (.86 + .14 * top)
    export(k, lo, np.repeat(tone[:, None], 3, 1), ao, .34)
def build():
    for k in SIZE: reset(); one(k)
    # the fat crescent macro
    reset(); R = .2; b = []
    for i in range(13):
        t = -1 + i / 6; a = t * .8; r = .086 * max(.12, 1 - t * t) ** .42 * (1 - .16 * t); b.append(B((math.sin(a) * R, R * .86 - math.cos(a) * R, 0), (r, r, r * 1.1), W))
    ob = sculpt(b, .0062, .014, [bolt(.06, .0085)], ripple=lambda p: np.where(p[:, 2] < -.004, .1, 0)); mod(ob, 'SMOOTH', factor=.5, iterations=3); lo = lighter(ob, 1000); p = verts(lo); y0 = R * .86 - R
    tone = np.where((np.hypot(p[:, 0], p[:, 1]) < .0105) & (p[:, 2] < .08), .16, .95); export('bean', lo, np.repeat(tone[:, None], 3, 1), occlusion(lo, .12, 80), .36)
    # a bolted plywood volume with sanded edges
    reset(); c = [(-.32, -.195, -.007), (.286, -.158, -.007), (.103, .321, -.007), (.033, -.032, .182)]; ob = link('v', [P(*q) for q in c], [(0, 1, 3), (1, 2, 3), (2, 0, 3), (0, 2, 1)]); bpy.context.view_layer.objects.active = ob
    active(ob); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); mod(ob, 'BEVEL', width=.0075, segments=3, limit_method='ANGLE', harden_normals=False); p = verts(ob); export('volume', ob, None, None, sharp=.35)
    save('holds')
