#!/usr/bin/env python3
"""Draws furniture on its own, for looking at closely. Needs a folder prepared by PictureTests and look.py, for its light.
  items.py <that folder> <own folder> <picture> <pack or pack,pack> <item,item,...> [view] [w h] [far]      view: 34 (three-quarter), front, side, top, back"""
import json, os, re, struct, subprocess, sys, zlib, shutil
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); IOS = os.path.join(HERE, '..', '..'); L, D, pic, packs, items, *a = sys.argv[1:]; view = a[0] if a else '34'; W, H = (int(a[1]), int(a[2])) if len(a) > 2 else (520, 400); FAR = 'far' in a
os.makedirs(D, exist_ok=True); [shutil.copy(f'{L}/{f}', D) for f in os.listdir(L) if f.startswith('light_') or f == 'space.txt']
def load(n): d = zlib.decompress(open(f'{IOS}/Data/{n}.gym', 'rb').read(), -15); l = struct.unpack('<I', d[:4])[0]; return json.loads(d[4:4 + l]), d[4 + l:]
P = [load(n) for n in packs.split(',')]; J = {o['id']: o for o in json.load(open(f'{IOS}/Data/content.json'))['objects']}; items = items.split(','); items = list(J) if items == ['all'] else items; out, n, views = [], 0, []
def add(name, p, nn, c, uv, i):
    global n; n += 1; b = name.encode(); out.append(struct.pack('<I', len(b)) + b + struct.pack('<6I', len(p), len(i), c is not None, uv is not None, 0, 0xffff) + p.astype('<f4').tobytes() + nn.astype('<f4').tobytes() + (c.astype('<f4').tobytes() if c is not None else b'') + (uv.astype('<f4').tobytes() if uv is not None else b'') + i.astype('<u4').tobytes())
# each stands at its own spot on the floor of the empty arch, drawn one at a time
g = np.array([[8, 0, -8], [24, 0, -8], [24, 0, -28], [8, 0, -28]], 'f4'); add('floor_concrete', g, np.tile([0, 1, 0], (4, 1)), None, g[:, [0, 2]] / 3, np.array([0, 1, 2, 0, 2, 3])); sides = []
AT = (12., 16.)
# things from the street aren't in the shop's list: their own size will do, and they stand out of doors
if any(k.rstrip('~') not in J for k in items):
    AT = (12., 60.); out, n = [], 0; g = np.array([[-30, 0, -20], [60, 0, -20], [60, 0, -110], [-30, 0, -110]], 'f4'); add('asphalt', g, np.tile([0, 1, 0], (4, 1)), None, g[:, [0, 2]] / 3, np.array([0, 1, 2, 0, 2, 3]))
    for k in items: h = next(q[0] for q in P if k in q[0]['items']); m = [h['meshes'][j] for j in h['items'][k]]; J[k] = dict(w=max(q['hi'][0] for q in m), d=max(.4, -min(q['lo'][2] for q in m)), street=True)
def scene(k):
    global out, n; keep, kn = list(out), n; h, blob = next((q for q in P if k in q[0]['items']), (None, None)); hi = 0; tri = 0
    if h is None: return None
    for j in h['items'][k]:
        m = h['meshes'][j]; N = m['n']; lo, up = np.array(m['lo']), np.array(m['hi']); p = np.frombuffer(blob, '<u2', N * 3, m['p']).reshape(-1, 3) / 65535 * (up - lo) + lo; nn = np.frombuffer(blob, 'i1', N * 3, m['m']).reshape(-1, 3) / 127.
        c = None
        if 'c' in m: c = np.frombuffer(blob, 'u1', N * 4, m['c']).reshape(-1, 4) / 255.; c = np.concatenate([c[:, :3] ** 2.2, c[:, 3:]], 1)
        if m['mat'] == 'contact' and c is not None: c = c * (0, 0, 0, 1) + (.01, .011, .014, 0)
        w = '<u4' if m.get('wide') else '<u2'; i = np.frombuffer(blob, w, m['k3'], m['i3']) if 'k3' in m and not FAR else np.frombuffer(blob, w, m['k'], m['i']); f = i.reshape(-1, 3); q = p[f[:, 0]]; f = f if 'street' in J[k] else f[(q[:, 0] > -.6) & (q[:, 2] < .6) & (q[:, 0] < J[k]['w'] + .6)]; i = f.reshape(-1); tri += len(f)
        if len(i): hi = max(hi, p[i][:, 1].max()); add(m['mat'], p + (AT[0], 0, -AT[1]), nn, c, np.frombuffer(blob, '<f4', N * 2, m['uv']).reshape(-1, 2) if 'uv' in m else None, i)
    r = struct.pack('<I', n) + b''.join(out); out, n = keep, kn; return r, hi, tri
jobs = []
for k in items:
    s = scene(k)
    if s: d = f'{D}/{k}'; os.makedirs(d, exist_ok=True); open(d + '/scene.bin', 'wb').write(s[0]); jobs.append((k, s[1], s[2]))
# one list of materials for everything
names = set(); allb = b''; cnt = 0
for k, *_ in jobs: b = open(f'{D}/{k}/scene.bin', 'rb').read(); cnt += struct.unpack('<I', b[:4])[0]; allb += b[4:]
open(f'{D}/scene.bin', 'wb').write(struct.pack('<I', cnt) + allb); subprocess.run([sys.executable, f'{HERE}/look.py', D, 'prepare'], check=True)
def draw(j):
    k, hi, tri = j; w, d = J[k]['w'], J[k]['d']; e = f'{D}/{k}'
    for f in ('materials.txt', 'textures.txt', 'space.txt', 'light_day.bin', 'tex'):
        if not os.path.lexists(f'{e}/{f}'): os.symlink(f'{D}/{f}', f'{e}/{f}')
    al, be = {'street': (np.pi / 2 - .5, 1.32), 'up': (np.pi / 2 - .6, .95), '34': (np.pi / 2 - .55, 1.2), 'front': (np.pi / 2, 1.5), 'side': (0., 1.5), 'top': (np.pi / 2, .06), 'back': (-np.pi / 2 - .5, 1.15)}[view]; r = 1.25 * max(w if view != 'side' else d, hi * W / H * .95, .9); fov = .5 if view in ('34', 'street', 'up') or view == 'back' else .25; r = r / (2 * np.tan(fov / 2)) / (W / H) * 1.08
    subprocess.run([f'{D}/draw', e, 'day', f'{e}/o.ppm', str(W), str(H), str(al), str(be), str(r + d / 2), str(AT[0] + w / 2), str(hi / 2), str(AT[1] + d / 2), str(fov)], check=True); im = Image.open(f'{e}/o.ppm').convert('RGB'); ImageDraw.Draw(im).text((6, 5), f'{k}  {hi:.2f} m high  {tri} tris', fill='white', stroke_width=2, stroke_fill='black'); return im
with ThreadPoolExecutor(2) as ex: im = list(ex.map(draw, jobs))
c = min(len(im), max(1, 1800 // W)); o = Image.new('RGB', (c * W, -(-len(im) // c) * H)); [o.paste(q, (i % c * W, i // c * H)) for i, q in enumerate(im)]; o.save(pic); print(o.size)
