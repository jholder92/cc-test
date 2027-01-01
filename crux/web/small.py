# The phone's own pictures: squeezed the way phone graphics chips read them directly, so there's nothing to unpack and they take a tenth of the memory.
#   python3 small.py <folder> writes <folder>/pics_<set>.gym and <folder>/pics.json. Needs Pillow, numpy and astc_encoder_py.
# In each file: every picture's sizes from full down to one point, one after another. pics.json says what's where.
import glob, json, os, re, sys, zlib
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from astc_encoder import ASTCConfig, ASTCContext, ASTCImage, ASTCProfile, ASTCSwizzle, ASTCType, ASTCConfigFlags
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = sys.argv[1]; 
# only the menus show these, and they have their own sheets (sheets.py)
MENU = re.compile(r'(shop|wall|face)_(?!signs_)')
# what the front menu and the first gym are made of comes in one file
FIRST = set('''t_paving t_paving_n t_paving_r grass grass_n grass_r t_tarmac t_tarmac_n t_tarmac_r t_ashlar t_ashlar_n lawn t_red t_red_n t_red_r tarmacColor_39 tarmacRoughness_40 gym_floor gym_floor_n gym_floor_r tiles tiles_n tiles_r gym_brick gym_brick_n gym_brick_r gym_grain gym_grain_n gym_grain_r slateColor_36 slateRoughness_37 gym_board gym_board_n gym_board_r print1_2295 f_white f_brush_n f_brush_r f_oak f_oak_n f_oak_r f_peel_n f_ply f_maple f_maple_n f_maple_r t_clay f_grit_n t_dark t_dark_n t_dark_r t_render t_render_n t_render_r t_slate t_slate_n t_stock t_stock_n t_stock_r t_print gym_ply gym_ply_n gym_ply_r f_walnut f_walnut_n f_walnut_r f_grit f_stone f_card s_wicker_basket_01_diff s_wicker_basket_01_nor_gl s_wicker_basket_01_rough f_jersey f_jersey_n f_print s_potted_plant_04_diff s_potted_plant_04_nor_gl s_potted_plant_04_rough f_suede f_suede_n f_fleece f_fleece_n f_canvas f_canvas_n s_all_purpose_cleaner_diff s_all_purpose_cleaner_nor_gl s_all_purpose_cleaner_rough f_tile f_tile_n f_hide f_hide_n'''.split())
def wrap(a): return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
def unwrap(a): return np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - 0.055)
def half(a):
    h, w = a.shape[:2]; h2, w2 = max(1, h // 2), max(1, w // 2); ys = np.minimum(np.arange(h2)[:, None] * 2 + [0, 1], h - 1); xs = np.minimum(np.arange(w2)[:, None] * 2 + [0, 1], w - 1); s = [a[ys[:, i]][:, xs[:, j]] for i in (0, 1) for j in (0, 1)]
    k = sum(q[..., 3:] + 0.004 for q in s); return np.concatenate([sum(q[..., :3] * (q[..., 3:] + 0.004) for q in s) / k, sum(q[..., 3:] for q in s) / 4], -1)
def one(job):
    name, f = job; im = Image.open(f); data = re.search(r'(_n\d?|_nor_gl|_r|_rough|Roughness_\d+)$', name) is not None; w, h = im.size; clear = im.mode == 'RGBA'; im = im.convert('RGBA')
    # bumps and shine at half size but finely; pictures whole, more roughly when they're big. Sides come in fours
    most = 512 if data else 9999 if 'print' in name or not '/tex/' in f else 1024; k = min(1, most / max(w, h)); block = 8 if max(w, h) * k > (400 if data else 300) else 4; W, H = [max(block, round(v * k / block) * block) for v in (w, h)]
    if (W, H) != (w, h): im = im.resize((W, H), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255
    if not data: a = np.concatenate([wrap(a[..., :3]), a[..., 3:]], -1)
    cfg = ASTCConfig(ASTCProfile.LDR if data else ASTCProfile.LDR_SRGB, block, block, 1, 60); ctx = ASTCContext(cfg); out, sizes = [], []
    while True:
        b = a if data else np.concatenate([unwrap(a[..., :3]), a[..., 3:]], -1); q = (np.clip(b, 0, 1) * 255 + 0.5).astype(np.uint8); i = ASTCImage(ASTCType.U8, q.shape[1], q.shape[0], 1, q.tobytes()); d = ctx.compress(i, ASTCSwizzle.from_str('RGBA')); out.append(d); sizes.append(len(d))
        if max(a.shape[:2]) == 1: break
        a = half(a)
    return name, W, H, block, b''.join(out)
if __name__ == '__main__':
    src = {}
    for d in ('../public/tex', '../ios/Data/pics'):
        for f in sorted(glob.glob(f'{HERE}/{d}/*')):
            if re.search(r'\.(webp|png)$', f): src[os.path.basename(f).rsplit('.', 1)[0]] = f
    only = sys.argv[2].split(',') if len(sys.argv) > 2 else None; groups = {}; L = {}
    with ProcessPoolExecutor(3) as pool:
        for name, w, h, block, d in pool.map(one, [(n, f) for n, f in src.items() if (not only or n in only) and not (MENU.match(n) and n not in FIRST)], chunksize=4):
            g = name.split('_')[0] if '/tex/' not in src[name] else 'tex'; g = 'first' if name in FIRST else re.match('[A-Za-z]+', g)[0]; g = g if g in ('first', 'tex', 'd', 'f', 'h', 'r', 's', 't', 'x') else 'more'; b = groups.setdefault(g, bytearray()); L[name] = [w, h, block, g, len(b), len(d)]; b += d
    os.makedirs(OUT, exist_ok=True); json.dump(L, open(OUT + '/pics.json', 'w'), separators=(',', ':')); total = 0
    for g, b in groups.items(): z = zlib.compressobj(9, zlib.DEFLATED, -15); d = z.compress(bytes(b)) + z.flush(); open(f'{OUT}/pics_{g}.gym', 'wb').write(d); total += len(d); print(g, sum(1 for q in L.values() if q[3] == g), f'{len(b)/1e6:.2f} -> {len(d)/1e6:.2f} MB')
    print('all', f'{total/1e6:.1f} MB')
