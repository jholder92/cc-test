// Head and shoulders for the menus, drawn on a small grid the way an old game would do its staff cards:
// flat shapes with a light edge and a dark edge for the clothes, and the head they have in the gym (head.ts).
import type { Appearance } from '../character/appearance';
import { drawHead, headLook, HH, HW } from './head';
import { vivid } from './iso';

type RGB = [number, number, number];
export const BUST = 32;
/** the shoulders below are measured for a sheet this many rows taller */
const UP = 3;
const N = BUST, mul = (c: RGB, k: number): RGB => c.map((v) => Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k)))) as RGB;
const of = (c: ArrayLike<number>, k = 1.3): RGB => vivid([c[0] * 255, c[1] * 255, c[2] * 255], k);
export function bust(ap: Appearance, mood = 0.5): Uint32Array {
  const c: (RGB | null)[] = new Array(N * N).fill(null), id = (x: number, y: number) => (x < 0 || y < 0 || x >= N || y >= N ? -1 : y * N + x);
  const fill = (inside: (x: number, y: number) => boolean, col: RGB, lit = 1.26, low = 0.76) => { const m = new Uint8Array(N * N), has = (x: number, y: number) => { const i = id(x, y); return i >= 0 && !!m[i]; }; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (inside(x + 0.5, y + UP + 0.5)) m[y * N + x] = 1; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (m[y * N + x]) c[y * N + x] = !has(x, y - 1) || !has(x - 1, y) ? mul(col, lit) : !has(x + 1, y) || (!has(x, y + 1) && y < N - 1) ? mul(col, low) : col; };
  const E = (x: number, y: number, a: number, b: number) => (X: number, Y: number) => Math.hypot((X - x) / a, (Y - y) / b) < 1, B = (x: number, y: number, w: number, h: number) => (X: number, Y: number) => X > x && X < x + w && Y > y && Y < y + h, dot = (col: RGB, ...p: [number, number][]) => p.forEach(([x, y]) => { const i = id(x, y - UP); if (i >= 0) c[i] = col; });
  const p0 = of(ap.skin, 1.15), skin: RGB = [Math.min(p0[0], 250), Math.min(p0[1], p0[0] * 0.83), Math.min(p0[2], p0[0] * 0.68)], top = of(ap.topColor), acc = of(ap.topAccent), fem = ap.body.female, w = (fem ? 9 : 10.8) + ap.body.build * 3.4 + (ap.coat === 'suit' && (ap.body.shoulder ?? 1) > 1.3 ? 4 : 0), H = 16, dk = mul(skin, 0.72);
  // the very same head they have in the gym, facing you; the neck and any hair that falls behind go on first
  const pic = drawHead(headLook(ap, of, skin, ap.headwear === 'none' ? null : of(ap.headwearColor)), { view: 0, glad: mood > 0.72, sad: mood < 0.3 }), stick = (behind: boolean) => { for (let y = 0; y < HH; y++) for (let x = 0; x < HW; x++) { const q = y * HW + x, k = pic.c[q], i = id(x - Math.floor(pic.ax) + H - 1, y - pic.ay + 25); if (k && i >= 0 && (pic.d[q] < -0.3) === behind) c[i] = [k & 255, (k >> 8) & 255, (k >> 16) & 255]; } }; stick(true);
  // shoulders, neck, and what they're wearing
  const bare = ap.top === 'tank' || ap.top === 'sportsbra', body = (X: number, Y: number) => Y > 26 + ((X - H) / w) ** 2 * 5.4 && Math.abs(X - H) < w;
  fill(body, bare ? skin : top); if (bare) { fill((X, Y) => body(X, Y) && Y > 30.5 && Math.abs(X - H) < w * 0.72, top); for (const s of [-1, 1]) fill((X, Y) => body(X, Y) && Math.abs(X - H - s * w * 0.5) < 1.3, top); }
  fill(B(H - 3.5, 20, 7, 8), skin, 1, 0.8); fill(B(H - 3.5, 22, 7, 2), dk, 1, 1);
  if (ap.rollneck) fill(B(H - 4.5, 23, 9, 5), top); else if (ap.coat || ap.top === 'hoodie') { for (const s of [-1, 1]) fill((X, Y) => Y > 23.5 && Y < 31 && (X - H) * s > 1.6 + (Y - 24) * 0.12 && (X - H) * s < 6.4, mul(top, ap.coat ? 0.86 : 1.12)); const zip = mul(acc, 1.1); for (let y = 28; y < N + UP; y++) dot(zip, [H, y]); if (ap.coat === 'puffer') for (let x = 0; x < N; x++) for (const y of [30, 33]) if (body(x + 0.5, y + 0.5) && x !== H) dot(mul(top, 0.66), [x, y]); if (ap.coat === 'suit') { fill((X, Y) => Y > 26 && Math.abs(X - H) < 3.4 - (Y - 26) * 0.32, [250, 248, 240]); fill((X, Y) => Y > 25 && Y < 28.4 && Math.abs(X - H) < 3.4 && Math.abs(X - H) > (Y - 26) * 0.4 - 0.4, [236, 238, 246]); } }
  else if (!bare) { fill((X, Y) => Y > 25.4 && Math.hypot((X - H) / 5.2, (Y - 25.4) / 3.3) < 1, mul(top, 0.78)); fill((X, Y) => Y > 25 && Math.hypot((X - H) / 4, (Y - 25) / 2.6) < 1, skin, 1, 1); if (ap.collar) for (const s of [-1, 1]) fill((X, Y) => Y > 25 && Y < 29 && (X - H) * s > 1 && (X - H) * s < 5.4, of(ap.collar!)); }
  if (ap.sequins) for (let y = 27; y < N + UP; y += 2) for (let x = 4 + (y % 4 ? 1 : 0); x < N; x += 2) if (body(x + 0.5, y + 0.5) && (!bare || (y > 30 && Math.abs(x - H) < w * 0.7))) dot(of(ap.sequins[(x * 3 + y) % ap.sequins.length]), [x, y]);
  if (ap.dress) for (let x = 0; x < N; x += 2) if (Math.abs(x - H) < w * 0.7) dot(acc, [x, 31], [x + 1, 33]); if (ap.necklace) dot(of(ap.necklace), [H - 4, 26], [H - 3, 27], [H - 1, 28], [H + 1, 28], [H + 3, 27]); if (ap.top === 'staff' && !ap.coat) fill(B(H + 4, 30, 4, 3), [255, 250, 236], 1, 0.85);
  stick(false);
  const out = new Uint32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, q = c[i]; if (q) out[i] = (0xff000000 | (Math.round(q[2]) << 16) | (Math.round(q[1]) << 8) | Math.round(q[0])) >>> 0; else for (const k of [id(x - 1, y), id(x + 1, y), id(x, y - 1), id(x, y + 1)]) if (k >= 0 && c[k]) { out[i] = 0xff301a14; break; } } return out;
}
/** the same as a picture address, three times the size so it stays crisp when it's shown small */
export function bustUrl(ap: Appearance, mood = 0.5) {
  const k = document.createElement('canvas'), b = document.createElement('canvas'); k.width = k.height = N; b.width = b.height = N * 4; k.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(bust(ap, mood).buffer as ArrayBuffer), N, N), 0, 0); const g = b.getContext('2d')!; g.imageSmoothingEnabled = false; g.drawImage(k, 0, 0, N * 4, N * 4); return b.toDataURL('image/png');
}
