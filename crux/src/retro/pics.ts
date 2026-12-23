// The furniture's flat pictures (made by scripts/sprites.ts), unpacked once and kept.
import sheet from './sprites.png';
import near from './sprites-depth.png';
import where from './sprites.json';
import type { Spr } from './iso';

const AT = where as unknown as Record<string, number[][]>, cut = new Map<string, Spr>();
let pix: Uint32Array | null = null, dep: Uint32Array | null = null, W = 0, going: Promise<void> | null = null;
async function read(url: string) {
  const im = new Image(); im.src = url; await im.decode(); W = im.naturalWidth;
  const k = document.createElement('canvas'); k.width = W; k.height = im.naturalHeight; const g = k.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, 0);
  const out = new Uint32Array(g.getImageData(0, 0, W, k.height).data.buffer.slice(0)); k.width = k.height = 0; return out;
}
export const loadPics = () => (going ??= Promise.all([read(sheet), read(near)]).then(([a, b]) => { pix = a; dep = b; }));
/** An item seen from one side: `turn` 0 to 3, as if the gym were the first way round. */
export function pic(key: string, turn: number): Spr | null {
  const id = `${key}|${turn}`, was = cut.get(id); if (was) return was;
  const r = AT[key]?.[turn]; if (!r || !pix || !dep) return null;
  const [x, y, w, h, ax, ay] = r, s: Spr = { w, h, ax, ay, c: new Uint32Array(w * h), d: new Float32Array(w * h) };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (y + j) * W + x + i, q = pix[k]; if (q >>> 24 < 128) continue; s.c[j * w + i] = (q | 0xff000000) >>> 0; s.d[j * w + i] = ((dep[k] & 255) / 255) * 11 - 5; }
  cut.set(id, s); return s;
}
