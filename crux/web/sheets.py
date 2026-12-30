# Lays the game's small pictures out on a few big ones, so a visit asks for a couple of dozen files instead of hundreds. python3 sheets.py <written-out folder>, straight after node serve.mjs --out <folder>. Needs Pillow.
import json, os, re, sys
from PIL import Image
D = sys.argv[1] + '/data/'; L = json.load(open(D + 'list.json')); groups, W = {}, 2048
for n, q in L['pics'].items():
    long = q[0] > 512 and q[0] <= 1056 and q[1] <= 256
    if len(q) > 3 or max(q[:2]) > 512 and not long: continue
    k = re.match('[A-Za-z]+', n)[0]; g = 'signs' if long else 'toys' if q[2].startswith('toys/') else k if k in ('wall', 'shop', 'face', 's') else 'solid' if Image.open(D + q[2]).mode == 'RGB' else 'clear'; groups.setdefault(g, []).append(n)
L['sheets'] = []
for g, names in groups.items():
    names.sort(key=lambda n: (-L['pics'][n][1], n)); at, sheet, x, y, row, pages = {}, 0, 0, 0, 0, {}
    for n in names:
        w, h = L['pics'][n][:2]; w1, h1 = w + 4, h + 4
        if x + w1 > W: x, y, row = 0, y + row, 0
        if y + h1 > W: sheet, x, y, row = sheet + 1, 0, 0, 0
        at[n] = (sheet, x, y); x += w1; row = max(row, h1); pages[sheet] = y + row
    for i, tall in pages.items():
        f = f'sheets/{g}{i}.webp'; mode = 'RGBA' if any(Image.open(D + L['pics'][n][2]).mode != 'RGB' for n in names) else 'RGB'; o = Image.new(mode, (W, tall)); os.makedirs(D + 'sheets', exist_ok=True)
        for n in names:
            if at[n][0] == i: o.paste(Image.open(D + L['pics'][n][2]).convert(mode), at[n][1:])
        o.save(D + f, quality=92, method=6, exact=True); L['sheets'].append(f)
    for n in names: os.remove(D + L['pics'][n][2]); L['pics'][n] = [*L['pics'][n][:2], f'sheets/{g}{at[n][0]}.webp', *at[n][1:]]
json.dump(L, open(D + 'list.json', 'w'), separators=(',', ':')); print({f: os.path.getsize(D + f) // 1024 for f in L['sheets']})
