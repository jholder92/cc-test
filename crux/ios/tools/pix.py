"""Turns the game's pictures into the squashed form an iPhone's graphics chip reads directly (ASTC), so that they take an eighth to a quarter of the memory.
   python3 tools/pix.py [name ...]     needs: pip install astc-encoder-py pillow numpy
Data/pics/x.webp becomes Data/pics/x.pix: width, height, block, colour or not, how many sizes, then every size from big to small, packed together."""
import glob, json, os, struct, sys, zlib
from multiprocessing import Pool
import numpy as np
from PIL import Image
import astc_encoder as astc
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'Data')
def numbers():
    'Pictures that hold directions or roughness, which are not colours.'
    out = set()
    for f in glob.glob(HERE + '/*.gym'):
        d = zlib.decompress(open(f, 'rb').read(), -15); n = struct.unpack('<I', d[:4])[0]
        for m in json.loads(d[4:4 + n])['materials'].values():
            for k in ('nrm', 'rgh'):
                if m.get(k): out.add((m[k], k))
    return out
def shared():
    'Surfaces the browser game has too. The app is given their names in Data/textures.txt, and copies them from there when it is built.'
    seen = set()
    for f in glob.glob(HERE + '/*.gym'):
        d = zlib.decompress(open(f, 'rb').read(), -15); n = struct.unpack('<I', d[:4])[0]
        for m in json.loads(d[4:4 + n])['materials'].values(): seen |= {m[k] for k in ('tex', 'nrm', 'rgh', 'glowTex') if m.get(k)}
    names = sorted(n for n in seen if not os.path.exists(f'{HERE}/pics/{n}.webp')); open(HERE + '/textures.txt', 'w').write(chr(10).join(names) + chr(10)); return [f'{HERE}/../../public/tex/{n}.webp' for n in names]
def light(v): return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
def paper(v): return np.where(v <= 0.0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - 0.055)
def one(job):
    path, kind = job; im = np.asarray(Image.open(path).convert('RGBA')).astype(np.float32) / 255; h, w = im.shape[:2]; block = 4 if kind == 'nrm' else 5
    if kind == 'colour': im = np.concatenate([light(im[..., :3]), im[..., 3:]], -1)
    # colour is already multiplied by how see-through it is, as Apple's pictures are
    flat = bool((im[..., 3] > 0.999).all()); size = (w, h); out = []
    if kind == 'colour' and not flat: im[..., :3] = light(paper(im[..., :3]) * im[..., 3:])
    c = astc.ASTCContext(astc.ASTCConfig(astc.ASTCProfile.LDR_SRGB if kind == 'colour' else astc.ASTCProfile.LDR, block, block, 1, 40 if kind == 'nrm' else 60)); swizzle = astc.ASTCSwizzle.from_str('RGBA')
    while True:
        q = im
        if kind == 'colour': q = np.concatenate([paper(im[..., :3]), im[..., 3:]], -1)
        b = (np.clip(q, 0, 1) * 255 + 0.5).astype(np.uint8); out.append(c.compress(astc.ASTCImage(astc.ASTCType.U8, w, h, 1, b.tobytes()), swizzle))
        if w == 1 and h == 1: break
        a = im
        if w > 1: a = (a[:, 0:w // 2 * 2:2] + a[:, 1:w // 2 * 2:2]) / 2
        if h > 1: a = (a[0:h // 2 * 2:2] + a[1:h // 2 * 2:2]) / 2
        if kind == 'nrm': v = a[..., :3] * 2 - 1; v /= np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-5); a = np.concatenate([v * 0.5 + 0.5, a[..., 3:]], -1)
        im = a; h, w = im.shape[:2]
    p = zlib.compressobj(9, zlib.DEFLATED, -15); body = p.compress(b''.join(out)) + p.flush()
    with open(f'{HERE}/pics/{os.path.basename(path)[:-5]}.pix', 'wb') as f: f.write(struct.pack('<5I', size[0], size[1], block, kind == 'colour', len(out)) + body)
    return os.path.basename(path), sum(map(len, out)), len(body)
if __name__ == '__main__':
    kinds = dict(numbers()); want = set(sys.argv[1:]); jobs = [(f, kinds.get(os.path.basename(f)[:-5], 'colour')) for f in sorted(glob.glob(HERE + '/pics/*.webp') + shared()) if not want or os.path.basename(f)[:-5] in want]
    with Pool(3) as pool: r = list(pool.imap_unordered(one, jobs, 1))
    print(len(r), 'pictures,', sum(x[1] for x in r) // 1000000, 'MB in memory,', sum(x[2] for x in r) // 1000000, 'MB as files')
