// Head and shoulders for the menus, drawn on a small grid the way an old game would do its staff cards:
// flat shapes with a light edge and a dark edge, hair in its real style, and a face you can read.
import type { Appearance } from '../character/appearance';
import { vivid } from './iso';

type RGB = [number, number, number];
export const BUST = 36;
const N = BUST, mul = (c: RGB, k: number): RGB => c.map((v) => Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k)))) as RGB;
const of = (c: ArrayLike<number>, k = 1.3): RGB => vivid([c[0] * 255, c[1] * 255, c[2] * 255], k);
export function bust(ap: Appearance, mood = 0.5): Uint32Array {
  const c: (RGB | null)[] = new Array(N * N).fill(null), id = (x: number, y: number) => (x < 0 || y < 0 || x >= N || y >= N ? -1 : y * N + x);
  const fill = (inside: (x: number, y: number) => boolean, col: RGB, lit = 1.26, low = 0.76) => { const m = new Uint8Array(N * N), has = (x: number, y: number) => { const i = id(x, y); return i >= 0 && !!m[i]; }; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (inside(x + 0.5, y + 0.5)) m[y * N + x] = 1; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (m[y * N + x]) c[y * N + x] = !has(x, y - 1) || !has(x - 1, y) ? mul(col, lit) : !has(x + 1, y) || (!has(x, y + 1) && y < N - 1) ? mul(col, low) : col; };
  const E = (x: number, y: number, a: number, b: number) => (X: number, Y: number) => Math.hypot((X - x) / a, (Y - y) / b) < 1, B = (x: number, y: number, w: number, h: number) => (X: number, Y: number) => X > x && X < x + w && Y > y && Y < y + h, dot = (col: RGB, ...p: [number, number][]) => p.forEach(([x, y]) => { const i = id(x, y); if (i >= 0) c[i] = col; });
  const p0 = of(ap.skin, 1.15), skin: RGB = [Math.min(p0[0], 250), Math.min(p0[1], p0[0] * 0.83), Math.min(p0[2], p0[0] * 0.68)], hair = of(ap.hair), top = of(ap.topColor), acc = of(ap.topAccent), fem = ap.body.female, w = (fem ? 9.6 : 11.6) + ap.body.build * 3.6 + (ap.coat === 'suit' && (ap.body.shoulder ?? 1) > 1.3 ? 4 : 0), H = 18, st = ap.hairStyle, hat = ap.headwear, dk = mul(skin, 0.72), INK: RGB = [36, 26, 40];
  // hair that falls behind the shoulders
  if (st === 'long' || st === 'waves') fill((X, Y) => { const t = Y - 8, r = 9.4 + (st === 'waves' ? Math.sin(Y * 1.1) * 0.8 : 0) - Math.max(0, Y - 26) * 0.3; return t > 0 && Y < 31 && Math.abs(X - H) < r; }, hair, 1.2, 0.66); if (st === 'bob') fill((X, Y) => Y > 8 && Y < 22.5 && Math.abs(X - H) < 9.2 - Math.max(0, Y - 20) * 0.6, hair, 1.2, 0.66);
  if (st === 'ponytail' || st === 'braid') fill(st === 'braid' ? (X, Y) => Math.hypot(X - 27 - Math.sin(Y * 0.3), 0) < 2.2 - (Y % 4 < 1 ? 0.8 : 0) && Y > 11 && Y < 30 : (X, Y) => Math.hypot((X - 28 + (Y - 12) * 0.1) / 2.7, (Y - 17) / 8.5) < 1, hair); if (st === 'bun') fill(E(H, 4.2, 4.2, 3.7), hair);
  // shoulders, neck, and what they're wearing
  const bare = ap.top === 'tank' || ap.top === 'sportsbra', body = (X: number, Y: number) => Y > 26 + ((X - H) / w) ** 2 * 5.4 && Math.abs(X - H) < w;
  fill(body, bare ? skin : top); if (bare) { fill((X, Y) => body(X, Y) && Y > 30.5 && Math.abs(X - H) < w * 0.72, top); for (const s of [-1, 1]) fill((X, Y) => body(X, Y) && Math.abs(X - H - s * w * 0.5) < 1.3, top); }
  fill(B(H - 3.5, 20, 7, 8), skin, 1, 0.8); fill(B(H - 3.5, 22, 7, 2), dk, 1, 1);
  if (ap.rollneck) fill(B(H - 4.5, 23, 9, 5), top); else if (ap.coat || ap.top === 'hoodie') { for (const s of [-1, 1]) fill((X, Y) => Y > 23.5 && Y < 31 && (X - H) * s > 1.6 + (Y - 24) * 0.12 && (X - H) * s < 6.4, mul(top, ap.coat ? 0.86 : 1.12)); const zip = mul(acc, 1.1); for (let y = 28; y < N; y++) dot(zip, [H, y]); if (ap.coat === 'puffer') for (let x = 0; x < N; x++) for (const y of [30, 33]) if (body(x + 0.5, y + 0.5) && x !== H) dot(mul(top, 0.66), [x, y]); if (ap.coat === 'suit') { fill((X, Y) => Y > 26 && Math.abs(X - H) < 3.4 - (Y - 26) * 0.32, [250, 248, 240]); fill((X, Y) => Y > 25 && Y < 28.4 && Math.abs(X - H) < 3.4 && Math.abs(X - H) > (Y - 26) * 0.4 - 0.4, [236, 238, 246]); } }
  else if (!bare) { fill((X, Y) => Y > 25.4 && Math.hypot((X - H) / 5.2, (Y - 25.4) / 3.3) < 1, mul(top, 0.78)); fill((X, Y) => Y > 25 && Math.hypot((X - H) / 4, (Y - 25) / 2.6) < 1, skin, 1, 1); if (ap.collar) for (const s of [-1, 1]) fill((X, Y) => Y > 25 && Y < 29 && (X - H) * s > 1 && (X - H) * s < 5.4, of(ap.collar!)); }
  if (ap.sequins) for (let y = 27; y < N; y += 2) for (let x = 4 + (y % 4 ? 1 : 0); x < N; x += 2) if (body(x + 0.5, y + 0.5) && (!bare || (y > 30 && Math.abs(x - H) < w * 0.7))) dot(of(ap.sequins[(x * 3 + y) % ap.sequins.length]), [x, y]);
  if (ap.dress) for (let x = 0; x < N; x += 2) if (Math.abs(x - H) < w * 0.7) dot(acc, [x, 31], [x + 1, 33]); if (ap.necklace) dot(of(ap.necklace), [H - 4, 26], [H - 3, 27], [H - 1, 28], [H + 1, 28], [H + 3, 27]); if (ap.top === 'staff' && !ap.coat) fill(B(H + 4, 30, 4, 3), [255, 250, 236], 1, 0.85);
  // the head: ears, face, jaw
  for (const s of [-1, 1]) fill(E(H + s * 7.4, 15.6, 1.8, 2.4), skin, 1, 0.78);
  const jaw = fem ? 0.4 : 0.29; fill((X, Y) => { const x = Math.abs(X - H), y = Y - 14; return y < 0 ? Math.hypot(x / 7.4, y / 8.6) < 1 : y < 9 && x < 7.4 - Math.max(0, y - 2.6) ** 1.45 * jaw; }, skin, 1.12, 0.84);
  const beard = ap.facialHair; if (beard === 'beard' || beard === 'stubble') { const col = beard === 'beard' ? hair : (skin.map((v, i) => (v * 5 + hair[i] * 2) / 7) as RGB); for (let y = 16; y < 23; y++) for (let x = 9; x < 27; x++) { const i = id(x, y), a = Math.abs(x + 0.5 - H); if (!c[i] || a > 7.4 - Math.max(0, y + 0.5 - 16.6) ** 1.45 * jaw) continue; if (y > 18 || a > 5.6) if (!(y === 20 && a < 2)) c[i] = y > 21 ? mul(col, 0.8) : col; } }
  // eyes, brows, nose, mouth
  const eye = of(ap.eye, 1.5), brow = of(ap.brow ?? ap.hair, 1), happy = mood > 0.42;
  for (const s of [-1, 1]) { const x = s < 0 ? H - 5 : H + 2; dot([255, 255, 255], [x, 14], [x + 1, 14], [x + 2, 14], [x, 15], [x + 2, 15]); dot(eye, [x + 1, 15]); dot(INK, [x + 1, 14], [x + (s < 0 ? 2 : 1), 14]); dot(c[id(x, 16)] ? mul(skin, 0.86) : skin, [x, 16], [x + 1, 16], [x + 2, 16]); if (fem) dot(INK, [x, 13], [x + 1, 13], [x + 2, 13], [s < 0 ? x - 1 : x + 3, 13]); const b = fem ? 11 : 12; dot(brow, [x, b], [x + 1, b], [x + 2, b]); if ((ap.brows ?? 1) > 1.15) dot(brow, [s < 0 ? x + 2 : x, b + (fem ? 0 : 1)]); }
  dot(mul(skin, 0.74), [H, 17], [H - 1, 17]); dot(mul(skin, 1.3), [H - 1, 16]); if (fem || ap.skin[0] > 0.7) for (const s of [-1, 1]) { const x = s < 0 ? H - 6 : H + 4; dot([skin[0], skin[1] * 0.84, skin[2] * 0.82], [x, 17], [x + 1, 17]); }
  if (beard === 'moustache' || beard === 'beard') fill(B(H - 4, 18, 8, 1.6), hair, 1, 1); const lip: RGB = fem ? of(ap.lip, 1.5) : mul([skin[0], skin[1] * 0.66, skin[2] * 0.64], 0.86);
  if (mood > 0.72 || ap.smile) { dot([255, 255, 255], [H - 2, 20], [H - 1, 20], [H, 20], [H + 1, 20]); dot(lip, [H - 3, 19], [H + 2, 19], [H - 2, 21], [H - 1, 21], [H, 21], [H + 1, 21]); } else if (happy) dot(lip, [H - 2, 20], [H - 1, 20], [H, 20], [H + 1, 20], [H - 3, 19], [H + 2, 19]); else dot(lip, [H - 2, 20], [H - 1, 20], [H, 20], [H + 1, 20], [H - 3, 21], [H + 2, 21]);
  // hair over the head, by style
  const crown = (r: number, up: number) => (X: number, Y: number) => Math.hypot((X - H) / (7.4 + r), (Y - 14) / (8.6 + r)) < 1 && Y < up, sides = (to: number, inn: number, r = 1.2) => (X: number, Y: number) => { const x = Math.abs(X - H); return x > inn && Y > 8 && Y < to && Math.hypot(x / (7.4 + r), (Y - 14) / (8.6 + r)) < 1; };
  if (hat === 'none' || hat === 'headband') switch (st) {
    case 'bald': break; case 'buzz': fill(crown(0.4, 9.5), mul(hair, 1.1), 1.1); break; case 'crop': fill(crown(0.9, 10), hair); fill(sides(14, 6.2, 0.6), hair); break;
    case 'curly': for (const [x, y, r] of [[H - 7, 11, 3.6], [H + 7, 11, 3.6], [H - 4.5, 6.6, 3.8], [H + 4.5, 6.6, 3.8], [H, 5.4, 4.2], [H - 8, 15, 2.6], [H + 8, 15, 2.6], [H - 2, 8, 2.6], [H + 3, 8, 2.6]]) fill(E(x, y, r, r), hair); break;
    case 'long': case 'waves': fill((X, Y) => crown(1.6, 15)(X, Y) && (Y < 8.2 || Math.abs(X - H + 0.5) > (Y - 6.4) * 1.5), hair); for (const s of [-1, 1]) fill((X, Y) => { const x = (X - H) * s; return Y > 12 && Y < 29.5 && x > 6.3 + (st === 'waves' ? Math.sin(Y * 1.2) * 0.7 : 0) && x < 10 + (st === 'waves' ? Math.sin(Y * 1.2 + 1) * 0.8 : 0); }, hair); break;
    case 'bob': case 'fringe': fill(crown(1.5, 11), hair); fill(sides(st === 'bob' ? 22 : 18, 6, 1.6), hair); if (st === 'fringe') for (const s of [-1, 1]) fill((X, Y) => (X - H) * s > 6.2 && (X - H) * s < 9.6 && Y > 11 && Y < 28, hair); break;
    case 'quiff': fill(sides(13, 6.3), hair); fill((X, Y) => crown(1.4, 9.6)(X, Y) || Math.hypot((X - H - 1.5) / 7.4, (Y - 5.4) / 4.4) < 1, hair); break;
    case 'swept': fill(sides(14, 6.3), hair); fill((X, Y) => crown(1.6, 12)(X, Y) && Y < 8.6 + (H + 5 - X) * 0.22, hair); break;
    case 'tidy': case 'short': fill(sides(14, 6.3, 1), hair); fill((X, Y) => crown(1.3, 10.4)(X, Y) && Y < 9.4 + (st === 'tidy' ? (X - H) * 0.12 : 0), hair); break;
    default: fill(crown(1.1, 11), hair); fill((X, Y) => sides(14, 6.4)(X, Y), hair);
  } else { fill(sides(st === 'bald' ? 0 : 14, 6.2), hair); }
  if (hat !== 'none') { const h = of(ap.headwearColor); if (hat === 'headband') fill((X, Y) => Y > 8.6 && Y < 11.4 && Math.abs(X - H) < 8.4, h); else if (hat === 'beanie') { fill(crown(1.8, 9), h); fill((X, Y) => Y > 7.4 && Y < 11 && Math.abs(X - H) < 9, mul(h, 0.86)); for (let x = H - 8; x < H + 9; x += 2) dot(mul(h, 0.66), [x, 8], [x, 9]); if (ap.bobble) fill(E(H, 3, 2.8, 2.6), of(ap.bobble)); } else { fill(crown(1.4, 10), h); fill((X, Y) => Y > 9 && Y < 11.6 && Math.abs(X - H) < 9.4, mul(h, 0.78)); dot([255, 255, 255], [H - 1, 6], [H, 6]); } }
  if (ap.glasses) { const g: RGB = ap.frames === 'bold' ? [28, 26, 40] : [74, 66, 76]; for (const x of [H - 6, H + 1]) for (let i = 0; i < 5; i++) dot(g, [x + i, 13], [x + i, 16]); for (const x of [H - 6, H - 2, H + 1, H + 5]) dot(g, [x, 14], [x, 15]); dot(g, [H - 1, 14], [H, 14]); }
  const out = new Uint32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, q = c[i]; if (q) out[i] = (0xff000000 | (Math.round(q[2]) << 16) | (Math.round(q[1]) << 8) | Math.round(q[0])) >>> 0; else for (const k of [id(x - 1, y), id(x + 1, y), id(x, y - 1), id(x, y + 1)]) if (k >= 0 && c[k]) { out[i] = 0xff301a14; break; } } return out;
}
/** the same as a picture address, three times the size so it stays crisp when it's shown small */
export function bustUrl(ap: Appearance, mood = 0.5) {
  const k = document.createElement('canvas'), b = document.createElement('canvas'); k.width = k.height = N; b.width = b.height = N * 4; k.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(bust(ap, mood).buffer as ArrayBuffer), N, N), 0, 0); const g = b.getContext('2d')!; g.imageSmoothingEnabled = false; g.drawImage(k, 0, 0, N * 4, N * 4); return b.toDataURL('image/png');
}
