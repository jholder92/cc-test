#!/usr/bin/env python3
"""Pictures of the iPhone game without a Mac: takes the shaders out of App/Look.swift, turns them into C++ and draws the scene Tests/PictureTests.swift wrote.
  look.py <folder with scene.bin> prepare            once after the scene or the shaders change
  look.py <folder> <name> <day|gold|night> w h alpha beta radius x y z [fov]"""
import json, os, re, struct, subprocess, sys, zlib
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); IOS = os.path.join(HERE, '..', '..'); D = sys.argv[1]
def head(n):
    d = zlib.decompress(open(f'{IOS}/Data/{n}.gym', 'rb').read(), -15); l = struct.unpack('<I', d[:4])[0]; return json.loads(d[4:4 + l])
def prepare():
    s = open(f'{IOS}/App/Look.swift').read(); part = {n: re.search(r'static let ' + n + r' = """\n(.*?)\n    """', s, re.S).group(1) for n in ('noise', 'light', 'surface', 'heavens', 'film')}
    fin = {m: {k: float(v) for k, v in re.findall(r'(macro|polish|coat|grit|thin): ([\d.]+)', a)} | {'folk': 'folk: true' in a, 'mould': 'mould: true' in a, 'pad': False, 'leaf': 'leaf: true' in a} for m, a in re.findall(r'"([^"]+)": Finish\((.*?)\)', open(f'{IOS}/App/Finish.swift').read().split('static let all')[1].split('\n')[0])}
    fin['hold'] = {'coat': .8, 'grit': .5, 'mould': True}; fin['pad'] = {'macro': .1, 'pad': True}
    v = [float(x) for x in open(f'{D}/space.txt').read().split()]; space = '\n'.join(f'static const float3 gym{k}({v[3*i]}f, {v[3*i+1]}f, {v[3*i+2]}f);' for i, k in enumerate('ONABE'))
    mats = {}; [mats.update(head(n)['materials']) for n in ('people', 'props', 'scans', 'fitout', 'clips', 'drops', 'extras', 'extras_try', 'fitout_try', 'lizard', 'gig', 'rooms', 'stars', 'town', 'town_try', 'walls', 'shed', 'local', 'arch', *(x for g in [os.environ.get('GYM_PLACE', 'hackney')] for x in ('shell_' + g, g))) if os.path.exists(f'{IOS}/Data/{n}.gym')]; mats['hold'] = {'rough': .5}; mats['lid'] = {'color': [1, 1, 1]}; mats['pad'] = {'rough': .5}; mats['ply'] = {'rough': .85, 'two': True}; mats['cord'] = {'rough': .8, 'color': [.62, .43, .2]}; mats.setdefault('fabric', {'rough': .78})
    names = set(); d = open(f'{D}/scene.bin', 'rb').read(); at = 4
    for _ in range(struct.unpack('<I', d[:4])[0]):
        l = struct.unpack_from('<I', d, at)[0]; names.add(d[at + 4:at + 4 + l].decode()); at += 4 + l; nv, ni, c, uv, t, _m = struct.unpack_from('<6I', d, at); at += 24 + nv * 24 + c * nv * 16 + uv * nv * 8 + t * nv * 24 + ni * 4
    tex, shaders, rows = [], [], []; os.makedirs(f'{D}/tex', exist_ok=True)
    def pic(n, colour):
        if not n: return -1
        if (n, colour) not in tex:
            tex.append((n, colour)); p = next((q for d in ('Data/pics', '../public/tex') for e in ('webp', 'png', 'jpg') if os.path.exists(q := f'{IOS}/{d}/{n}.{e}')), None)
            if not p: sys.exit('no picture ' + n)
            im = Image.open(p).convert('RGBA'); open(f'{D}/tex/{n}.bin', 'wb').write(struct.pack('<2i', *im.size) + np.asarray(im).tobytes())
        return tex.index((n, colour))
    mats.setdefault('arcade', {'color': [1, 1, 1], 'unlit': True, 'cut': True, 'two': True}); mats.setdefault('glint', {'color': [1, 1, 1], 'unlit': True, 'cut': True, 'two': True, 'tex': 'glint'}); mats.setdefault('stink', {'color': [1, 1, 1], 'unlit': True}); [mats.setdefault(k, {'color': [1, 1, 1], 'unlit': True, 'cut': True, 'two': True, 'tex': k}) for k in ('streaks', 'haze')]; mats.setdefault('beam', {'color': [1, 1, 1], 'unlit': True, 'cut': True, 'two': True}); mats.setdefault('bunting', {'color': [1, 1, 1], 'rough': .9, 'two': True}); mats.setdefault('balloon', {'color': [1, 1, 1], 'rough': .25}); mats.setdefault('board light', {'color': [1, 1, 1], 'unlit': True})
    for n in names:
        if re.match('(brand|slogan)_', n): mats[n] = {'rough': .62, 'tex': n}
    for n in sorted(names):
        m = mats['panel' if n.startswith('panel') else n]; f = fin.get('panel' if n.startswith('panel') else n, {}); col = m.get('color') or [1, 1, 1]
        if n.startswith('panel'): h = n[6:]; t = [(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)]; col = [k * 1.25 * c for k, c in zip((.97, .96, .95), t)]
        glow = m.get('glow') or [0, 0, 0]; key = (f.get('macro', 0), f.get('polish', 0), f.get('coat', 0), f.get('grit', 0), f.get('folk', False), max(glow) > .002 or bool(m.get('glowTex')), f.get('mould', False), f.get('pad', False), bool(f.get('leaf') or m.get('leaf')), f.get('thin', 0))
        if n == 'fabric': m = {**m, 'rough': .78}
        if key not in shaders: shaders.append(key)
        rows.append(' '.join(map(str, [n.replace(' ', '_'), -1 if m.get('unlit') else shaders.index(key), int(bool(m.get('unlit'))), int(bool(m.get('cut'))) + int(bool(m.get('cut') and m.get('leaf'))), int(bool(m.get('two'))), m.get('rough', 1), m.get('metal', 0), m.get('alpha', 1) if m.get('alpha') is not None else 1, m.get('bump', 1), *col, *glow, pic(m.get('tex'), 1), pic(m.get('nrm'), 0), pic(m.get('rgh'), 0), pic(m.get('glowTex'), 1)])))
    open(f'{D}/materials.txt', 'w').write('\n'.join(rows)); open(f'{D}/textures.txt', 'w').write('\n'.join(f'{a} {b}' for a, b in tex))
    out = part['noise'] + '\nstatic float gymN1(float x, float y) { return gymHash(float2(x, y)); }\nnamespace lights { ' + space + part['light'] + '}\n'
    for i, k in enumerate(shaders):
        defs = [f'#define GYM_{a} {b}f' for a, b in zip(('MACRO', 'POLISH', 'COAT', 'GRIT'), map(float, k))] + [f'#define GYM_THIN {float(k[9])}f'] + (['#define GYM_FOLK'] if k[4] else []) + (['#define GYM_GLOWS'] if k[5] else []) + (['#define GYM_MOULD'] if k[6] else []) + (['#define GYM_PAD'] if k[7] else []) + (['#define GYM_LEAF', '#define discard_fragment()'] if k[8] else [])
        out += '\n'.join(defs) + f'\nstatic void surface{i}(const Args& args, const Frame& scn_frame, SCNShaderSurface& _surface) {{ using namespace lights; texture2d<float> gymGlow{{args.gymGlow}}, gymMirror{{args.gymMirror}}, gymTable{{args.gymTable}};\n' + part['surface'] + '\n}\n' + '\n'.join(f'#undef GYM_{a}' for a in ('MACRO', 'POLISH', 'COAT', 'GRIT', 'FOLK', 'GLOWS', 'MOULD', 'PAD', 'LEAF', 'GRAIN', 'THIN')) + '\n#undef discard_fragment\n'
    out += 'static void film(Output& _output) {' + part['film'] + '}\nstatic void sky(const Args& args, const Frame& scn_frame, SCNShaderSurface& _surface, Output& _output) { texture2d<float> gymTable{args.gymTable};' + part['heavens'] + part['film'] + '}\n'
    out += 'typedef void (*Surface)(const Args&, const Frame&, SCNShaderSurface&); static const Surface surfaces[] = {' + ', '.join(f'surface{i}' for i in range(len(shaders))) + '};\n'
    # words Apple's shading language keeps for itself: C++ would let them be names, the phone would not (and draws the thing bright pink)
    bad = re.findall(r'(?:float[234]?|half[234]?|int|bool|,)\s*\b(thread|device|constant|threadgroup|kernel|vertex|fragment|stage_in|sampler|texture|visible|intersection|payload|patch|object|mesh|using|ray_data|half|uint|ushort|uchar|not|and|or|xor)\s*=', ' '.join(part.values()))
    if bad: sys.exit('reserved in Metal: ' + ', '.join(bad))
    # the shading language takes 1.0 to be a plain float
    out = re.sub(r'(?<![\w.])(\d+\.\d*(?:e-?\d+)?|\d+e-\d+)(?![\w.])', r'\1f', out); old = f'{D}/shaders.inc'
    if os.path.exists(old) and os.path.exists(f'{D}/draw') and open(old).read() == out and os.path.getmtime(f'{D}/draw') > os.path.getmtime(f'{HERE}/draw.cpp'): return
    open(old, 'w').write(out)
    subprocess.run(['clang++', '-std=c++17', '-O3', '-march=native', '-ffast-math', '-w', '-include', 'mutex', f'-I{D}', f'-I{HERE}', f'{HERE}/draw.cpp', '-o', f'{D}/draw', '-lpthread'], check=True)
if sys.argv[2] == 'prepare': prepare()
else:
    n, light, *a = sys.argv[2:]; a += ['0.5'] * (9 - len(a)); subprocess.run([f'{D}/draw', D, light, f'{D}/{n}.ppm', *a], check=True); Image.open(f'{D}/{n}.ppm').save(f'{D}/{n}.png'); os.remove(f'{D}/{n}.ppm')
