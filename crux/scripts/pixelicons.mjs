// The interface icons for pixel art mode, drawn from simple shapes on a 24 x 24 grid: every shape gets a
// light edge on its top left and a dark one on its bottom right, and the whole thing a dark outline.
export const N = 24;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), mul = (c, k) => c.map((v) => Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k))));
const RED = '#ee4b3c', ORG = '#ff8a2e', YEL = '#ffd23f', GRN = '#3fbf5a', TEA = '#22b0a6', BLU = '#3f9bf0', NAV = '#3150b8', PUR = '#8a5cf0', PNK = '#ff5fa2', WHT = '#f6f8ff', GRY = '#aab6cc', STE = '#7483a0', DRK = '#2b3350', CRM = '#ffeecb', WOD = '#c98545', BRN = '#8a5630', SKN = '#f2b48a', ICE = '#a9e4fb', SKY = '#8fd3fa';
export function draw(paint) {
  const c = new Array(N * N).fill(null), at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? -1 : y * N + x);
  const fill = (inside, h, flat) => { const m = new Set(); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (inside(x + 0.5, y + 0.5)) m.add(y * N + x); const b = hex(h); for (const i of m) { const x = i % N, y = (i / N) | 0, has = (X, Y) => m.has(at(X, Y)); c[i] = flat ? b : !has(x, y - 1) || !has(x - 1, y) ? mul(b, 1.38) : !has(x, y + 1) || !has(x + 1, y) ? mul(b, 0.74) : b; } };
  const poly = (ps) => (x, y) => { let q = false; for (let i = 0, j = ps.length - 1; i < ps.length; j = i++) { const [a, b] = ps[i], [e, f] = ps[j]; if (b > y !== f > y && x < ((e - a) * (y - b)) / (f - b) + a) q = !q; } return q; };
  const g = {
    R: (x, y, w, h, col, flat) => fill((X, Y) => X > x && X < x + w && Y > y && Y < y + h, col, flat), D: (x, y, r, col, flat) => fill((X, Y) => Math.hypot(X - x, Y - y) < r, col, flat), E: (x, y, a, b, col, flat) => fill((X, Y) => Math.hypot((X - x) / a, (Y - y) / b) < 1, col, flat), P: (ps, col, flat) => fill(poly(ps), col, flat),
    O: (x, y, r, w, col) => fill((X, Y) => { const e = Math.hypot(X - x, Y - y); return e < r && e > r - w; }, col), L: (x, y, X, Y, w, col, flat) => { const l = Math.hypot(X - x, Y - y); fill((a, b) => { const t = Math.max(0, Math.min(1, ((a - x) * (X - x) + (b - y) * (Y - y)) / (l * l))); return Math.hypot(a - x - (X - x) * t, b - y - (Y - y) * t) < w / 2; }, col, flat); },
    dot: (col, ...ps) => ps.forEach(([x, y]) => { const i = at(x, y); if (i >= 0) c[i] = hex(col); }), star: (x, y, r, col) => fill(poly(Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 - Math.PI / 2, q = i % 2 ? r * 0.48 : r; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; })), col),
    heart: (x, y, r, col) => { const k = (X, Y) => { const a = (X - x) / r, b = -(Y - y) / r + 0.15; return (a * a + b * b - 0.62) ** 3 - a * a * b * b * b * 1.1 < 0; }; fill(k, col); }, cut: (x, y, w, h) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = at(x + i, y + j); if (q >= 0) c[q] = null; } },
    map: (x, y, rows, pal) => rows.forEach((r, j) => [...r].forEach((k, i) => { if (pal[k]) g.dot(pal[k], [x + i, y + j]); })),
  };
  g.cloud = (x, y, col) => { fill((X, Y) => Math.hypot(X - x + 5, Y - y - 1) < 4 || Math.hypot(X - x, Y - y + 1.5) < 5.5 || Math.hypot(X - x - 5.5, Y - y - 0.5) < 4.3 || (Math.abs(X - x) < 6 && Y > y && Y < y + 5), col); };
  g.sun = (x, y, r) => { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.L(x + Math.cos(a) * (r + 2), y + Math.sin(a) * (r + 2), x + Math.cos(a) * (r + 3.6), y + Math.sin(a) * (r + 3.6), 1.7, ORG, true); } g.D(x, y, r, YEL); };
  g.pound = (x, y, col) => g.map(x, y, ['..##.', '.#..#', '.#...', '####.', '.#...', '.#...', '#####'], { '#': col }); g.flake = (x, y, col) => g.dot(col, [x, y], [x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]);
  g.man = (x, y, hair, top, s = 1) => { g.P([[x - 4.5 * s, y + 9], [x - 3.5 * s, y + 4.4], [x + 3.5 * s, y + 4.4], [x + 4.5 * s, y + 9]], top); g.D(x, y + 0.6, 3.5 * s, SKN); g.P([[x - 3.6 * s, y], [x - 3 * s, y - 3.4], [x + 3 * s, y - 3.4], [x + 3.6 * s, y]], hair); g.dot('#33222a', [Math.floor(x - 1.6), Math.floor(y + 1)], [Math.floor(x + 1.4), Math.floor(y + 1)]); };
  paint(g); const o = c.slice(), K = hex('#141a30'); for (let i = 0; i < N * N; i++) { if (c[i]) continue; const x = i % N, y = (i / N) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = at(x + a, y + b); if (q >= 0 && c[q]) { o[i] = K; break; } } } return o;
}
export const ICONS = {
  album: (g) => { g.R(7, 4, 6, 3, PUR); g.R(2, 7, 20, 12, PUR); g.R(2, 11, 20, 4, DRK, true); g.D(12, 13, 5, WHT); g.D(12, 13, 3.3, NAV); g.dot(ICE, [10, 11], [11, 11], [10, 12]); g.R(18, 8, 3, 2, YEL, true); },
  ball: (g) => { g.R(11, 1, 2, 4, STE); g.D(12, 13, 8.6, GRY); for (let y = 5; y < 22; y += 3) for (let x = 3; x < 22; x += 3) if (Math.hypot(x + 1 - 12, y + 1 - 13) < 7.4) g.R(x, y, 2, 2, [WHT, PNK, ICE, YEL, PUR, SKY, WHT][(x / 3 * 2 + y * 3 + (x * y) % 5 | 0) % 7], true); },
  bank: (g) => { g.P([[12, 1.5], [22, 8.5], [2, 8.5]], BLU); g.D(12, 6.2, 1.8, YEL, true); for (const x of [4, 8, 13, 17]) g.R(x, 9, 3, 9, WHT); g.R(2, 18, 20, 3, GRY); },
  bin: (g) => { g.R(9, 2, 6, 2, GRY); g.R(4, 4, 16, 3, RED); g.P([[5, 7], [19, 7], [17.6, 22], [6.4, 22]], RED); for (const x of [8, 11, 14]) g.R(x, 10, 2, 9, '#a52a2a', true); },
  bolt: (g) => g.P([[14, 1], [4, 13.5], [10.5, 13.5], [8, 23], [20, 9.5], [13, 9.5], [17, 1]], YEL),
  brush: (g) => { g.L(20, 3, 12.5, 11, 3.2, WOD); g.L(12.5, 11, 10.5, 13, 4.2, GRY); g.P([[8, 11.5], [12.5, 16], [9, 20.5], [2, 22], [4, 15]], BLU); },
  build: (g) => { g.L(11, 11, 4.5, 20, 4, ORG); g.L(5.5, 18.5, 4.5, 20, 4.2, DRK); g.P([[7, 4], [11, 1.8], [21.5, 9], [20, 13.5], [16.5, 11.2], [13, 13.8], [9, 11]], GRY); },
  cap: (g) => { g.P([[6, 11], [18, 11], [18, 17], [12, 19.5], [6, 17]], '#3b4678'); g.P([[12, 4], [23, 9.5], [12, 15], [1, 9.5]], '#4b5aa0'); g.R(19, 10, 1, 7, YEL, true); g.R(18, 16, 3, 4, YEL); },
  chart: (g) => { g.R(3, 13, 5, 7, BLU); g.R(9.5, 4, 5, 16, ORG); g.R(16, 9, 5, 11, GRN); g.R(1, 20, 22, 2, DRK, true); },
  cloudy: (g) => { g.cloud(15.5, 8, GRY); g.cloud(10.5, 14, WHT); },
  contracts: (g) => { g.R(3, 2, 15, 19, CRM); for (const [y, w] of [[5, 9], [8, 11], [11, 11], [14, 6]]) g.R(5, y, w, 1, '#b59a6c', true); g.P([[14, 17], [16, 23], [18, 21], [20, 23], [21, 17]], NAV); g.D(17.5, 15.5, 4, BLU); g.dot(WHT, [17, 14], [16, 15], [17, 15], [18, 15], [17, 16]); },
  copy: (g) => { g.R(8, 2, 14, 14, BLU); g.R(2, 7, 14, 15, WHT); g.R(4, 9, 5, 5, ORG); g.R(10, 9, 4, 9, TEA); g.R(4, 16, 5, 4, PNK); },
  door: (g) => { g.R(4, 1, 16, 21, WHT); g.R(6, 3, 12, 19, ORG); g.R(9, 6, 6, 5, SKY); g.R(15, 13, 2, 2, YEL, true); },
  dusk: (g) => { g.sun(12, 13, 5.6); g.cut(0, 15, 24, 9); g.R(2, 15, 20, 2, PNK); g.R(5, 18, 14, 2, PUR); },
  events: (g) => { g.R(2, 4, 19, 17, WHT); g.R(2, 4, 19, 5, PNK); g.R(6, 2, 2, 4, STE); g.R(15, 2, 2, 4, STE); for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) g.R(4 + x * 4, 11 + y * 3, 3, 2, (x + y) % 3 ? '#c3cde2' : BLU, true); g.star(17.5, 17.5, 5.8, YEL); },
  faces: (g) => { g.R(1, 5, 22, 14, ORG); g.R(3, 7, 8, 10, CRM, true); g.man(7, 11, BRN, BLU, 0.75); g.cut(1, 20, 14, 3); for (const y of [8, 11, 14]) g.R(13, y, 8, 1, WHT, true); },
  fair: (g) => { g.sun(14.5, 8, 4.2); g.cloud(10.5, 15.5, WHT); },
  feed: (g) => { g.R(3, 1, 12, 21, DRK); g.R(5, 3, 8, 16, PUR, true); g.R(6, 14, 6, 1, WHT, true); g.R(6, 16, 4, 1, WHT, true); g.R(9, 5, 13, 9, WHT); g.dot(WHT, [10, 14], [11, 14], [10, 15]); g.heart(15.5, 9.6, 4.4, RED); },
  frost: (g) => { for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3 + Math.PI / 2; g.L(12 - Math.cos(a) * 9.4, 12 - Math.sin(a) * 9.4, 12 + Math.cos(a) * 9.4, 12 + Math.sin(a) * 9.4, 2, ICE); } for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 + Math.PI / 2, x = 12 + Math.cos(a) * 6, y = 12 + Math.sin(a) * 6; for (const s of [-0.7, 0.7]) g.L(x, y, x + Math.cos(a + s) * 3, y + Math.sin(a + s) * 3, 1.4, WHT, true); } },
  goals: (g) => { g.E(6, 21, 5, 1.8, DRK); g.R(5, 3, 2, 18, GRY); g.D(6, 3, 2, YEL); g.P([[7, 4], [22, 4], [18, 9], [22, 14], [7, 14]], PNK); g.star(12, 9, 3.6, WHT); },
  grow: (g) => { g.R(2, 17, 5, 5, BLU); g.R(8.5, 13, 5, 9, TEA); g.R(15, 9, 5, 13, GRN); g.L(3, 13, 9, 7, 2.4, YEL); g.L(9, 7, 12, 9.5, 2.4, YEL); g.L(12, 9.5, 18, 3.5, 2.4, YEL); g.P([[14, 1], [22, 1], [22, 9]], YEL); },
  gym: (g) => { g.R(3, 9, 18, 13, PUR); g.P([[12, 1], [23, 10], [1, 10]], YEL); g.R(9, 8, 10, 14, CRM); g.D(12, 11.5, 1.6, BLU, true); g.D(16, 13.5, 1.6, PNK, true); g.D(12, 16, 1.6, ORG, true); g.D(16, 18.5, 1.6, TEA, true); },
  heart: (g) => { g.heart(12, 13, 10.6, RED); g.dot('#ffd0c8', [6, 8], [7, 7], [6, 9]); },
  heat: (g) => { g.sun(16, 9, 4.4); g.R(4, 2, 5, 14, WHT); g.D(6.5, 18.5, 4, WHT); g.R(6, 6, 1, 11, RED, true); g.D(6.5, 18.5, 2.4, RED); },
  holds: (g) => { g.E(8, 7, 6.4, 5.2, ORG); g.E(18, 12, 4.4, 5.4, TEA); g.E(8.5, 17.5, 6.6, 4, PNK); g.R(8, 6, 2, 2, DRK, true); g.R(17, 11, 2, 2, DRK, true); g.R(8, 17, 2, 2, DRK, true); },
  land: (g) => { g.P([[1, 15], [12, 10], [23, 15], [23, 18], [12, 23], [1, 18]], BRN); g.P([[1, 15], [12, 10], [23, 15], [12, 20]], GRN); g.R(10.5, 2, 3, 11, YEL); g.R(6.5, 6, 11, 3, YEL); g.R(11, 3, 2, 9, YEL, true); },
  lock: (g) => { g.O(12, 8, 6, 2.4, GRY); g.R(6, 8, 2, 4, GRY, true); g.R(16, 8, 2, 4, GRY, true); g.R(3, 11, 18, 11, YEL); g.D(12, 15.5, 2.1, DRK, true); g.R(11, 16, 2, 4, DRK, true); },
  look: (g) => { g.L(15, 15, 21, 21, 4, ORG); g.D(9.5, 9.5, 8, PUR); g.D(9.5, 9.5, 5.6, SKY); g.dot(WHT, [6, 7], [7, 6], [8, 6], [6, 8]); },
  megaphone: (g) => { g.R(12, 15, 3, 7, DRK); g.P([[3, 2], [5.5, 2], [18, 8], [18, 15], [5.5, 21], [3, 21]], RED); g.R(1.5, 1, 3, 21, WHT); g.R(18, 8, 4, 7, WHT); },
  messages: (g) => { g.R(2, 5, 19, 15, BLU); g.P([[2, 5], [21, 5], [11.5, 14]], WHT); g.D(20, 5, 3.4, RED); },
  money: (g) => { for (const y of [19, 16, 13]) g.E(17, y, 5.6, 2.6, ORG); g.D(10, 11, 9, YEL); g.O(10, 11, 7.4, 1.1, '#e09a1c'); g.pound(8, 7, '#9a5a00'); },
  moon: (g) => { g.D(11, 12, 9.4, '#ffe98a'); for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (Math.hypot(x + 0.5 - 16.5, y + 0.5 - 9) < 7.8) g.cut(x, y, 1, 1); g.dot(WHT, [18, 6], [17, 7], [18, 7], [19, 7], [18, 8]); },
  part: (g) => { for (let y = 0; y < 4; y++) for (let x = -1; x < 3; x++) { const a = Math.max(2, 2 + x * 8 + (y % 2 ? 4 : 0)), b = Math.min(22, a + 7 - (x < 0 && y % 2 ? 4 : 0)); if (x < 0 && !(y % 2)) continue; if (b - a > 1) g.R(a, 3 + y * 4.75, b - a, 4, (x + y) % 2 ? '#e8704a' : '#d95c3c'); } },
  prizes: (g) => { g.O(5.5, 7.5, 4.4, 1.9, YEL); g.O(18.5, 7.5, 4.4, 1.9, YEL); g.P([[5, 2], [19, 2], [18, 10], [14, 14.5], [10, 14.5], [6, 10]], YEL); g.R(10.5, 14, 3, 5, ORG); g.R(6, 18, 12, 4, DRK); g.star(12, 7.4, 4, WHT); },
  rain: (g) => { g.cloud(12, 8, GRY); for (const [x, y] of [[6, 16], [12, 18], [18, 16]]) { g.P([[x + 0.5, y - 1], [x + 3, y + 4], [x - 2, y + 4]], BLU); } },
  rivals: (g) => { g.R(12, 1, 10, 20, BLU); g.R(2, 9, 11, 12, PNK); for (const y of [4, 8, 12]) for (const x of [14, 18]) g.R(x, y, 2, 2, WHT, true); for (const y of [12, 16]) for (const x of [4, 8]) g.R(x, y, 2, 2, WHT, true); g.R(1, 21, 22, 2, DRK, true); },
  roof: (g) => { g.R(3, 13, 18, 9, CRM); g.P([[1, 13.5], [8, 7], [23, 13.5]], RED); g.P([[12, 7], [23, 14], [1, 14]], RED); g.P([[16, 1], [22, 8], [18.5, 8], [18.5, 16], [13.5, 16], [13.5, 8], [10, 8]], YEL); },
  rubber: (g) => { g.P([[13, 3], [22, 9], [17.5, 15], [8.5, 9]], NAV); g.P([[8.5, 9], [17.5, 15], [16, 17], [7, 11]], WHT); g.P([[7, 11], [16, 17], [12, 22], [6, 21], [2, 17]], PNK); },
  rules: (g) => { g.R(3, 3, 18, 19, TEA); g.R(5, 5, 14, 15, WHT); g.R(8, 1, 8, 4, YEL); for (const y of [8, 12]) { g.dot(GRN, [6, y], [7, y + 1], [8, y], [9, y - 1]); g.R(11, y, 7, 1, STE, true); } g.dot(RED, [6, 15], [8, 15], [7, 16], [6, 17], [8, 17]); g.R(11, 16, 7, 1, STE, true); },
  save: (g) => { g.P([[2, 2], [19, 2], [22, 5], [22, 22], [2, 22]], NAV); g.R(7, 2, 10, 7, GRY); g.R(13, 3, 3, 5, DRK, true); g.R(5, 12, 14, 10, WHT); g.R(7, 15, 10, 1, BLU, true); g.R(7, 18, 10, 1, BLU, true); },
  settings: (g) => { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 + Math.PI / 8; g.L(12, 12, 12 + Math.cos(a) * 9, 12 + Math.sin(a) * 9, 4.2, GRY); } g.D(12, 12, 7.8, GRY); g.D(12, 12, 4.6, ORG); g.D(12, 12, 2.5, DRK, true); },
  snow: (g) => { g.cloud(12, 8, WHT); for (const [x, y] of [[6, 17], [12, 20], [18, 17]]) g.flake(x, y, ICE); },
  sponsors: (g) => { g.R(1, 2, 22, 2, WOD); g.D(2, 3, 2, YEL); g.D(22, 3, 2, YEL); g.P([[4, 4], [20, 4], [20, 22], [12, 17], [4, 22]], GRN); g.D(12, 10.5, 4.6, WHT); g.star(12, 10.8, 3.6, GRN); },
  star: (g) => { g.star(12, 12.8, 11.4, YEL); g.dot('#fff6c4', [10, 7], [9, 9], [10, 8]); },
  storm: (g) => { g.cloud(12, 8, STE); g.P([[13, 11], [7, 18], [11, 18], [9, 23.5], [17, 15.5], [13, 15.5], [15.5, 11]], YEL); },
  sun: (g) => g.sun(12, 12, 6.2),
  tag: (g) => { g.P([[10, 2], [22, 2], [22, 13], [11.5, 22.5], [1.5, 12]], GRN); g.D(18.5, 5.5, 1.8, DRK, true); g.pound(9, 8, WHT); },
  team: (g) => { g.man(6, 7, YEL, ORG, 0.85); g.man(18, 7, DRK, PNK, 0.85); g.man(12, 12, BRN, BLU, 1.12); g.P([[6, 22.5], [7.5, 17], [16.5, 17], [18, 22.5]], BLU); },
  today: (g) => { g.D(12, 12, 10.4, RED); g.D(12, 12, 7.8, WHT); for (const [x, y] of [[12, 5], [12, 18], [5, 12], [18, 12]]) g.dot(STE, [x, y]); g.R(11, 7, 2, 6, DRK, true); g.L(12, 12.5, 16, 14.5, 1.6, DRK, true); g.dot(ORG, [11, 12], [12, 12]); },
  wall: (g) => { g.P([[7, 2], [20, 1], [21, 22], [3, 22]], '#e8c48c'); g.D(11, 7, 2, PNK); g.D(17, 9.5, 2, BLU); g.D(9.5, 13.5, 2.3, YEL); g.D(15.5, 16, 2, TEA); g.D(8, 19, 1.9, RED); },
  wants: (g) => { g.R(2, 3, 20, 14, WHT); g.cut(2, 3, 1, 1); g.cut(21, 3, 1, 1); g.cut(2, 16, 1, 1); g.cut(21, 16, 1, 1); g.P([[5, 17], [12, 17], [5, 22.5]], WHT); g.heart(12, 10.4, 6.2, RED); },
  window: (g) => { g.R(2, 2, 20, 18, WHT); for (const x of [4, 13]) for (const y of [4, 11.5]) g.R(x, y, 7, 6.5, SKY); g.R(1, 20, 22, 2, GRY); g.dot(WHT, [5, 7], [6, 6], [7, 5], [14, 14], [15, 13]); },
};
