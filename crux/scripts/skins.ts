// The lit and lettered faces of the furniture, drawn by hand a pixel at a time for the pixel look's
// pictures: neon, the fish tank, little screens and shop signs. Rows run from the top.
import { mini } from '../src/retro/mini';

export interface Skin { w: number; h: number; c: number[][] }
const rgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
class Pad {
  c: number[][]; constructor(readonly w: number, readonly h: number, bg: string) { this.c = Array.from({ length: w * h }, () => rgb(bg)); }
  dot(x: number, y: number, k: string) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.c[y * this.w + x] = rgb(k); }
  rect(x: number, y: number, w: number, h: number, k: string) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.dot(x + i, y + j, k); }
  rows(x: number, y: number, rows: string[], pal: Record<string, string>) { rows.forEach((r, j) => [...r].forEach((ch, i) => { if (pal[ch]) this.dot(x + i, y + j, pal[ch]); })); }
  text(s: string, y: number, k: string, x?: number) { const t = mini(s); const x0 = x ?? Math.floor((this.w - t.w) / 2); for (const [i, j] of t.at) this.dot(x0 + i, y + j, k); return t.w; }
  get out(): Skin { return { w: this.w, h: this.h, c: this.c }; }
}
const SENDIT = [
  '...####................##....#....#....',
  '..##..##...............##...##...##....',
  '..##...................##........##....',
  '..###....###..####...####...##..#####..',
  '...####.##.##.##.##.##.##...##...##....',
  '.....##.#####.##.##.##.##...##...##....',
  '##...##.##....##.##.##.##...##...##....',
  '.#####...###..##.##..####...##....###..',
];
export function skin(key: string, w: number, h: number, sign?: [string, string]): Skin | null {
  if (sign) { const p = new Pad(w, h, '#3a2a22'); p.rect(0, 0, w, 1, '#5a4334'); if (!sign[0] || mini(sign[0]).w > w) return p.out; p.text(sign[0], Math.floor((h - 5) / 2), sign[1]); return p.out; }
  if (key === 'neon') {
    const p = new Pad(w, h, '#191a2b'); p.rect(0, 0, w, 1, '#2c2e48'); p.rect(0, h - 1, w, 1, '#0e0f1a');
    const x0 = 4, y0 = 6; SENDIT.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '#') return; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) { const X = x0 + i + a, Y = y0 + j + b; if (SENDIT[j + b]?.[i + a] !== '#') p.dot(X, Y, '#8a2f3c'); } })); SENDIT.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '#') p.dot(x0 + i, y0 + j, j < 3 ? '#ffd9a0' : '#ff9a52'); }));
    for (let i = 0; i < 36; i++) { const y = y0 + 12 + Math.round(Math.sin(i / 36 * Math.PI) * -1.6); p.dot(x0 + 2 + i, y + 1, '#1c5a72'); p.dot(x0 + 2 + i, y, '#6ff0ff'); }
    const peak = [[0, 0], [1, -2], [2, -4], [3, -6], [4, -8], [5, -10], [6, -12], [7, -10], [8, -8], [9, -6], [10, -7], [11, -9], [12, -7], [13, -5], [14, -3], [15, 0]], bx = w - 20, by = h - 8; for (let i = 0; i + 1 < peak.length; i++) { const [a, b] = peak[i], [c, d] = peak[i + 1], n = Math.max(1, Math.abs(d - b)); for (let q = 0; q <= n; q++) { const X = bx + a + ((c - a) * q) / n, Y = by + b + ((d - b) * q) / n; p.dot(X + 1, Y + 1, '#1c5a72'); } } for (let i = 0; i + 1 < peak.length; i++) { const [a, b] = peak[i], [c, d] = peak[i + 1], n = Math.max(1, Math.abs(d - b)); for (let q = 0; q <= n; q++) p.dot(bx + a + ((c - a) * q) / n, by + b + ((d - b) * q) / n, '#6ff0ff'); }
    return p.out;
  }
  if (key === 'reef') {
    const p = new Pad(w, h, '#2f9cc4'), B = ['#8fe6f2', '#5cc8e2', '#38a9d0', '#2689b6', '#1c6d9a']; for (let y = 0; y < h; y++) p.rect(0, y, w, 1, B[Math.min(4, Math.floor((y / h) * 5))]);
    for (let i = 0; i < 4; i++) for (let y = 0; y < h - 4; y++) p.dot(5 + i * 11 - Math.floor(y / 3), y, y < h / 2 ? '#b9f2f8' : '#5cc8e2');
    p.rect(0, h - 3, w, 3, '#e8d49a'); for (let x = 0; x < w; x += 3) p.dot(x, h - 3, '#cdb679');
    const C = ['#ff6a56', '#ffb04a', '#e06ac0', '#9a74e8', '#ffe066']; for (let i = 0; i < 9; i++) { const x = 2 + i * 5, k = C[(i * 3) % 5], t = 3 + ((i * 7) % 4); for (let y = 0; y < t; y++) p.rect(x - (y === t - 1 ? 1 : 0), h - 4 - y, y === t - 1 ? 4 : 2, 1, k); p.dot(x, h - 3 - t, '#ffffff'); }
    for (const x of [6, 19, 31, 40]) for (let y = 0; y < 11; y++) { p.dot(x + (Math.floor(y / 2) % 2), h - 4 - y, '#3fd07a'); if (y % 3 === 0) p.dot(x + 1 + (Math.floor(y / 2) % 2), h - 4 - y, '#2a9a58'); }
    const F = (x: number, y: number, a: string, b: string, f: number) => { const r = ['.aaa..', 'awaba.a', 'aaabaaa', '.aaa..a'], q = f > 0 ? r.map((s) => [...s.padEnd(7, '.')].reverse().join('')) : r; p.rows(x, y, q, { a, b, w: '#151a24' }); }; F(8, 5, '#ffb43a', '#ffffff', 1); F(24, 9, '#ffe85a', '#ff8a3a', -1); F(35, 4, '#ff7a5e', '#ffffff', 1); F(14, 12, '#eaf6ff', '#4d8fe0', -1);
    return p.out;
  }
  if (key === 'vending') {
    const p = new Pad(w, h, '#d8eef0'); for (let r = 0; r < 4; r++) { const y = 1 + Math.round((r * (h - 2)) / 4), t = Math.round((h - 2) / 4); p.rect(0, y, w, 1, '#ffffff'); p.rect(0, y + t - 1, w, 1, '#5d7f8a'); for (let i = 0; i < 4; i++) { const x = 1 + i * 3, k = ['#e8432e', '#2f8fe0', '#f3c02e', '#3fae5a', '#e06ab0', '#f08a2e'][(i + r * 2) % 6]; p.rect(x, y + 2, 2, t - 3, k); p.dot(x, y + 2, '#ffffff'); } } return p.out;
  }
  if (key === 'arcade') { const p = new Pad(w, h, '#1b2350'); p.rect(3, 0, w - 6, h, '#3d4a86'); for (let i = 0; i < 9; i++) p.dot(4 + ((i * 5) % (w - 8)), (i * 4) % h, ['#ffb03a', '#ff5d5d', '#59e0a5', '#ffe36b'][i % 4]); const x = (w >> 1) - 1, y = 3; p.rect(x, y, 2, 1, '#ffcf9e'); p.rect(x, y + 1, 2, 2, '#2fd0c8'); p.dot(x - 1, y, '#ffcf9e'); p.dot(x + 2, y + 1, '#ffcf9e'); p.dot(x - 1, y + 4, '#fff'.padEnd(7, 'f')); p.dot(x + 1, y + 3, '#7fa0ff'); p.dot(0, 0, '#ffffff'); p.dot(w - 1, 0, '#ffe36b'); return p.out; }
  if (key === 'header') { const p = new Pad(w, h, '#ffb347'); p.rect(0, h - 1, w, 1, '#d9642a'); p.rect(0, 0, w, 1, '#ffe08a'); p.text('KONG', 1, '#3a1f4a'); return p.out; }
  if (key === 'taproom') { const p = new Pad(w, h, '#0f3a40'); for (let y = 1; y < h; y += 2) p.rect(1, y, 2 + (y % 3), 1, '#f5c270'); return p.out; }
  if (key === 'shop_counter' || key === 'desk') { const p = new Pad(w, h, '#f1f4f2'); p.rect(0, 0, 2, h, '#1f5a64'); for (let i = 0; i < 3; i++) p.rect(3 + i * 2, 1, 2, 2, ['#f2994a', '#4fae9f', '#e6bf5a'][i]); for (let y = 4; y < h; y += 2) p.rect(3, y, w - 5, 1, '#9fb0b8'); return p.out; }
  return null;
}
/** what fits on each sign */
export const SAYS: Record<string, string> = { shop_shelf: 'SHOES', shop_clothes: 'CLOTHES', shop_harness: 'GEAR', shop_chalk: 'CHALK', shoe_rack: 'HIRE', taproom: 'POUR YOUR OWN', resole: 'RESOLES', pizza_counter: 'PIZZA', send_bell: '' };
