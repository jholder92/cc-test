#!/usr/bin/env python3
"""The pictures of walls, furniture and faces in the app's menus, drawn once here so that the phone never has to.
  shelf.py <folder filled by PictureTests.testShelf, with light_day.bin and space.txt in it> [name ...]     writes Data/pics/{wall,shop,face}_*.webp"""
import math, os, struct, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = f'{HERE}/../../Data/pics'; D = sys.argv[1]; want = sys.argv[2:]
rows = [(q[0], [float(v) for v in q[1:]]) for q in (l.split() for l in open(f'{D}/list.txt'))]; rows = [q for q in rows if not want or q[0] in want]
n, body = 0, b''
for k, _ in rows: b = open(f'{D}/{k}/scene.bin', 'rb').read(); n += struct.unpack('<I', b[:4])[0]; body += b[4:]
open(f'{D}/scene.bin', 'wb').write(struct.pack('<I', n) + body); subprocess.run([sys.executable, f'{HERE}/look.py', D, 'prepare'], check=True)
def draw(q):
    k, b = q; e = f'{D}/{k}'; face = k.startswith('face')
    for f in ('materials.txt', 'textures.txt', 'space.txt', 'light_day.bin', 'tex'):
        if not os.path.lexists(f'{e}/{f}'): os.symlink(f'{D}/{f}', f'{e}/{f}')
    W, H = (256, 256) if face else (480, 352); lo, hi = b[:3], b[3:]; c = [(u + v) / 2 for u, v in zip(lo, hi)]; r = math.dist(lo, hi) / 2
    al, be, fov = (math.pi / 2 - .28, 1.5, .3) if face else (math.pi / 2 - .5, 1.15, .42); R = 1.5 if face else r / math.sin(fov / 2) * (W / H) ** .1
    # the head's joint is at the bottom of the head
    if face: c[1] += .02
    s = 1 if face else 2; subprocess.run([f'{D}/draw', e, 'day', f'{e}/o.raw', str(W * s), str(H * s), *map(str, (al, be, R, c[0], c[1], -c[2], fov))], check=True, env={**os.environ, 'GYM_CLEAR': '1'}); im = Image.frombytes('RGBA', (W * s, H * s), open(f'{e}/o.raw', 'rb').read())
    if not face: # as big as it will go
        x0, y0, x1, y1 = im.getchannel('A').point(lambda v: 255 if v > 90 else 0).getbbox(); w, h = x1 - x0, y1 - y0; m = max(w / W, h / H) * 1.04; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; im = im.crop((round(cx - W * m / 2), round(cy - H * m / 2), round(cx + W * m / 2), round(cy + H * m / 2))).resize((W, H), Image.LANCZOS)
    im.save(f'{OUT}/{k}.webp', quality=86, method=6); return im
with ThreadPoolExecutor(2) as ex: im = list(ex.map(draw, rows))
c = 9; o = Image.new('RGB', (c * 200, -(-len(im) // c) * 150), (42, 54, 96))
for i, q in enumerate(im): t = q.copy(); t.thumbnail((200, 150)); o.paste(t, (i % c * 200, i // c * 150), t)
o.save(f'{D}/sheet.png'); print(len(im), sum(os.path.getsize(f'{OUT}/{k}.webp') for k, _ in rows) // 1024, 'KB')
