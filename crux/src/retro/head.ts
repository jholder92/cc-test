// Heads for the pixel look, drawn by hand. There are four drawings: facing you, turned (one eye, ear half way
// back, jaw over the neck), turned away, and from behind; mirrored for the other side. Every row below says
// which columns are filled, from the crown (row 0) down, on a head 18 across and 20 tall. The neck is part of
// the drawing and is what gets pinned to the body, so a head can never hang off the front of somebody.
// The menus use the same heads (bust.ts).
import type { Appearance } from '../character/appearance';
import { ink } from './iso';

type RGB = [number, number, number];
export interface HeadLook { ap: Appearance; skin: RGB; hair: RGB; hat: RGB | null; pom: RGB | null; brow: RGB; lip: RGB; helmet: RGB | null }
/** `view` counts eighths of a turn: 0 facing you, 2 to your right, 4 away, 6 to your left; `nod` 1 looking down, -1 up */
export interface Pose { view: number; nod?: number; shut?: boolean; open?: boolean; glad?: boolean; sad?: boolean }
export const HW = 48, HH = 48, HX0 = 12, HY0 = 10;
/** `d` is how near each pixel is, 1 being the front of the head; `ax`, `ay` is the middle of the neck */
export interface HeadPic { c: Uint32Array; d: Float32Array; ax: number; ay: number; /** the pixels that have something on them */ on: Uint16Array }

type View = 'F' | 'P' | 'K' | 'B';
type Span = [number, number]; type Rows = Map<number, Span[]>;
/** "-2 8:15 5:17 …" starts on row -2 and gives the filled columns of each row after that; `*5` repeats a row */
const rows = (s: string): Rows => { const w = s.trim().split(/\s+/), m: Rows = new Map(); let y = +w[0]; for (const t of w.slice(1)) { const [a, n] = t.split('*'), sp = a === '_' ? [] : a.split(',').map((q) => { const [l, r] = q.split(':').map(Number); return [l, r ?? l] as Span; }); for (let i = 0; i < +(n ?? 1); i++) m.set(y++, sp); } return m; };
const each = (r: Rows, f: (x: number, y: number) => void) => { for (const [y, sp] of r) for (const [a, b] of sp) for (let x = a; x <= b; x++) f(x, y); };
type Four = Record<View, Rows>;
const four = (F: string, P: string, K: string, B: string): Four => ({ F: rows(F), P: rows(P), K: rows(K), B: rows(B) });

const SKULL = four('0 7:16 5:18 4:19 4:19 3:20*10 4:19 4:19 5:18 6:17 7:16 8:15', '0 8:15 6:17 5:18 4:19 4:20 3:20*7 4:21 4:21 5:20 6:20 7:20 9:20 10:20 12:19', '0 8:15 6:17 5:18 4:19 4:20 3:20*7 4:20 4:20 5:19 6:19 8:19 10:18 12:17', '0 7:16 5:18 4:19 4:19 3:20*9 4:19 4:19 5:18 6:17 7:16');
const NECK = four('19 8:15*5', '14 7:11*3 7:13*3 7:14*3 8:14', '14 6:12*3 6:13*6 7:13', '16 7:16*2 8:15*6');
/** the line under the jaw */
const JAW = four('20 8:15', '17 9:9 10:11 11:12 13:18', '16 8:9 9:10 11:12 13:16', '0 _');
const EAR: Record<View, [number, number][]> = { F: [], P: [[8, 9]], K: [[13, 9]], B: [] };
const HAIR: Record<string, Four> = {
  short: four('-2 8:15 5:18 4:19 3:20 2:21*3 2:7,9:12,14:21 2:4,18:21 2:3,20:21*4', '-2 8:15 5:17 4:19 3:20 2:21 2:21 2:20 2:18 2:16 2:14 2:13 2:8,12:13 2:7,12:13 2:7,12 3:7 3:7 4:7 5:7', '-2 8:15 5:17 4:19 3:20 2:21 2:21 2:21 2:20 2:19 2:19 2:18 2:13,17:18 2:12,17 2:12 2:12 3:12 4:11 5:11 6:10', '-2 8:15 5:18 4:19 3:20 2:21*11 3:20 4:19 5:18 7:16'),
  buzz: four('0 7:16 5:18 4:19 4:19 3:6,17:20 3:4,19:20 3,20*4', '0 8:15 6:17 5:18 4:18 4:17 3:16 3:14 3:13 3:13 3:8,12:13 3:7,12 3:7 4:7 4:7 5:7', '0 8:15 6:17 5:18 4:19 4:19 3:19 3:18 3:18 3:17 3:13,17 3:12 3:12 4:12 4:11 5:10', '0 7:16 5:18 4:19 4:19 3:20*8 3:20 4:19 5:18'),
  crop: four('-1 7:16 5:18 4:19 3:20 3:20 2:5,7:9,11:14,16:21 2:4,19:21 2:3,20:21*4', '-1 7:15 5:17 4:19 3:20 3:20 2:19 2:17 2:15 2:14 2:13 2:8,12:13 2:7,12 3:7 3:7 4:7 5:7', '-1 7:15 5:17 4:19 3:20 3:20 2:20 2:19 2:19 2:18 2:18 2:13,17:18 2:12,17 2:12 3:12 3:12 4:11 5:10', '-1 7:16 5:18 4:19 3:20 3:20 2:21*9 3:20 4:19 6:17'),
  tidy: four('-2 9:17 5:19 4:20 3:21 2:21 2:21 2:6,8:21 2:4,11:21 2:3,16:21 2:3,20:21*4', '-2 7:18 5:20 4:21 3:21 2:21 2:20 2:18 2:16 2:14 2:13 2:13 2:8,12:13 2:7,12 3:7 3:7 4:7 5:7', '-2 7:17 5:19 4:20 3:21 2:21 2:21 2:20 2:20 2:19 2:18 2:18 2:13,17:18 2:12,17 2:12 3:12 3:12 4:11 5:10', '-2 7:17 5:19 4:20 3:20 2:21*10 3:20 4:19 6:17'),
  swept: four('-3 9:18 5:20 4:21 3:21 2:22 2:22 2:6,8:22 2:4,11:22 2:3,15:22 2:3,18:22 2:3,20:21*4', '-3 7:17 5:20 4:21 3:22 2:22 2:22 2:20 2:18 2:16 2:14 2:13 2:13 2:8,12:13 2:8,12:13 2:8 2:8 3:8 4:8 5:7', '-3 7:17 5:19 4:21 3:21 2:22 2:21 2:21 2:20 2:20 2:19 2:19 2:18 2:13,17:18 2:12,17 2:12 2:12 3:12 4:11 5:11 6:10', '-3 7:16 5:18 4:19 3:20 2:21*12 3:20 4:19 5:18 7:16'),
  quiff: four('-5 10:17 6:19 5:20 4:20 4:20 3:20 3:20 2:21 2:4,7:16,19:21 2:3,20:21*6', '-5 14:20 11:22 7:23 5:23 4:22 3:21 3:20 2:19 2:18 2:16 2:14 2:13 2:13 2:13 2:8,12:13 2:7,12 3:7 3:7 4:7 5:7', '-5 14:19 11:21 7:22 5:22 4:21 3:21 3:20 2:20 2:20 2:20 2:19 2:19 2:18 2:18 2:13,17:18 2:12,17 2:12 3:12 3:12 4:11 5:10', '-4 8:16 6:18 5:18 4:19 3:20 3:20 2:21*11 3:20 4:19 6:17'),
  curly: four('-4 7:9,12:15 5:18 3:20 2:21 1:22 0:23 0:23 -1:24 0:23 -1:7,10:12,15:24 -1:4,19:24 0:3,20:23 -1:3,20:24 -1:2,21:24 0:2,21:23 -1:2,21:24 0:2,21:23 0:2,21:23 1:2,21:22', '-4 7:9,12:14 5:16 3:18 2:20 1:21 0:22 0:22 -1:21 0:20 -1:19 -1:17 0:15 -1:14 -1:14 0:14 -1:13 0:12 0:11 1:10 2:9 4:8', '-4 7:9,12:14 5:16 3:18 2:20 1:21 0:22 0:22 -1:22 0:21 -1:21 -1:20 0:19 -1:19 -1:18 0:18 -1:17 0:17 0:16 1:15 2:13 4:11', '-4 7:9,12:15 5:18 3:20 2:21 1:22 0:23 0:23 -1:24 0:23 -1:24 -1:24 0:23 -1:24 -1:24 0:23 -1:24 0:23 0:23 1:22 2:21 5:18'),
  long: four('-2 8:15 5:18 4:19 3:20 2:21 2:21 2:10,12:21 2:8,14:21 1:6,16:22 1:5,18:22 1:4,19:22*2 1:3,20:22*7 1:4,19:22*4 1:5,18:22*4 2:5,18:21 3:4,19:20', '-2 8:15 5:17 4:19 3:20 2:21 2:21 2:20 1:18 1:16 1:15 1:14*4 1:13*5 1:12*4 1:11*4 1:10 2:9 3:7', '-2 8:15 5:17 4:19 3:20 2:21 2:21 2:21 1:20 1:20 1:19 1:19 1:18*4 1:17*4 1:16*4 1:15*3 1:14 2:13 4:11', '-2 8:15 5:18 4:19 3:20 2:21 2:21 2:21 1:22*18 2:21 3:20 6:17'),
  bob: four('-2 8:15 5:18 4:19 3:20 2:21*4 2:21 1:5,7:10,12:17,19:22 1:4,19:22 1:3,20:22*6 1:4,19:22*2 2:5,18:21', '-2 8:15 5:17 4:19 3:20 2:21 2:21 2:21 2:21 1:20 1:14,16:17 1:14*4 1:13*4 1:13 2:12 4:10', '-2 8:15 5:17 4:19 3:20 2:21 2:21 2:21 1:21 1:20 1:20 1:19 1:18*5 1:18 1:17 1:17 2:16 4:13', '-2 8:15 5:18 4:19 3:20 2:21*4 1:22*11 2:21 4:19'),
  tied: four('-1 8:15 5:18 4:19 3:20 2:21 2:8,14:21 2:5,17:21 2:4,19:21 2:3,20:21*3', '-1 8:15 5:17 4:19 3:20 2:20 2:18 2:16 2:15 2:14 2:13 2:8,12 2:7 3:7 3:7 4:7 5:7', '-1 8:15 5:17 4:19 3:20 2:20 2:20 2:19 2:19 2:18 2:18 2:13,17 2:12 2:12 3:12 3:12 4:11 5:10', '-1 8:15 5:18 4:19 3:20 2:21*10 3:20 4:19 6:17'),
};
HAIR.fringe = { F: new Map([...HAIR.long.F, ...[...HAIR.bob.F].filter(([y]) => y < 8)]), P: new Map([...HAIR.long.P, ...[...HAIR.bob.P].filter(([y]) => y < 8)]), K: HAIR.long.K, B: HAIR.long.B };
HAIR.waves = HAIR.long; HAIR.ponytail = HAIR.bun = HAIR.braid = HAIR.tied;
/** hair with a shape of its own, in front of the rest (or behind it, facing you) */
const TAIL: Record<string, Four> = {
  ponytail: four('-3 17:20 17:22 18:23 19:24 20:24*4 21:24*4 21:23 22:23', '-1 -1:3 -3:3 -4:3 -5:2 -5:1 -5:0 -5:0 -5:-1*3 -5:-1 -5:-2 -4:-2 -4:-2', '0 4:8 2:9 1:10 1:10 1:9*4 1:8*3 2:8 2:7 3:7 3:6 4:5', '0 9:14 8:15 7:16*3 8:15*5 8:14*3 9:14 9:13 10:12'),
  bun: four('-6 9:14 8:15 7:16 7:16 8:15', '-5 2:6 1:7 0:7 0:7 1:6 2:4', '-5 4:9 3:10 2:10 2:10 3:9 4:7', '-5 9:14 8:15 7:16 7:16 8:15 9:14'),
  braid: four('15 3:5 2:5 3:5 2:5 2:4 2:5 3:5 2:5 2:4 3:4', '11 1:4 1:5 2:5 1:5 1:4 1:5 2:5 1:5 1:4 1:5 2:5 1:4 2:4 2:3', '12 5:9 5:9 6:9 5:9 5:8 5:9 6:9 5:9 5:8 5:9 6:9 5:8 6:8 6:7', '12 9:14 10:14 9:13 9:14 10:14 9:13 9:14 10:14 9:13 10:13 10:13 11:12'),
};
const HATS: Record<string, Four> = {
  beanie: four('-3 8:15 5:18 4:19 3:20 2:21*3 1:22*3', '-3 7:15 5:17 3:19 2:20 2:21 2:21 1:21 1:21 1:21 1:20', '-3 7:15 5:17 3:19 2:20 2:21 2:21 1:21 1:21 1:21 1:20', '-3 8:15 5:18 4:19 3:20 2:21*3 1:22*4'),
  cap: four('-2 8:15 5:18 4:19 3:20 2:21*3 3:20 4:19', '-2 8:15 5:17 4:19 3:20 2:20 2:20 2:25 2:26 2:9', '-2 8:15 5:17 4:19 3:20 2:20 2:21 2:23 2:22 2:14', '-2 8:15 5:18 4:19 3:20 2:21*4 2:8,15:21'),
  helmet: four('-4 9:14 6:17 5:18 4:19 3:20 2:21 2:21 2:21 1:22 2:21', '-4 9:14 6:17 5:18 4:19 3:20 2:21 2:21 2:21 1:22 2:19', '-4 9:14 6:17 5:18 4:19 3:20 2:21 2:21 2:21 1:22 1:20 2:14', '-4 9:14 6:17 5:18 4:19 3:20 2:21*4 1:22 1:22 2:21'),
};
const BEARD = four('11 3,20 3,20 3:4,19:20 4:5,9:14,18:19 4:6,17:19 5:7,16:18 6:17 7:16 8:15', '10 12 12:13 12:13 12:14 12:15,18:19 12:16 11:16 10:19 11:20 12:19', '11 17:18 17:18 17:19 16:19 15:19 14:19 13:18 13:17', '0 _');
const TASH = four('14 9:14', '14 17:19 17', '0 _', '0 _');

const mul = (c: ArrayLike<number>, k: number): RGB => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
const mix = (a: ArrayLike<number>, b: ArrayLike<number>, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const INK: RGB = [30, 22, 34], WHITE: RGB = [255, 255, 255], CREAM: RGB = [255, 246, 226];
/** On a body in the gym a head is four or five columns and seven rows smaller than on a staff card. These are the ones
 *  left out: plain bits of crown, cheek and jaw, never an eye, an ear or a mouth, so nothing gets smeared. */
const THIN: Record<View, number[]> = { F: [4, 10, 13, 19], P: [4, 5, 7, 13, 19], K: [4, 5, 8, 11, 18], B: [5, 10, 13, 18] }, SHORT = [2, 3, 5, 13, 18, 22, 25];
function smaller(p: HeadPic, V: View, flip: boolean): HeadPic {
  const cols: number[] = [], rws: number[] = []; for (let x = 0; x < HW; x++) if (!THIN[V].includes(flip ? 23 - (x - HX0) : x - HX0)) cols.push(x); for (let y = 0; y < HH; y++) if (!SHORT.includes(y - HY0)) rws.push(y);
  const c = new Uint32Array(HW * HH), d = new Float32Array(HW * HH).fill(-9); rws.forEach((y, j) => cols.forEach((x, i) => { c[j * HW + i] = p.c[y * HW + x]; d[j * HW + i] = p.d[y * HW + x]; }));
  return { c, d, ax: cols.filter((x) => x < p.ax).length - 0.5, ay: rws.filter((y) => y < p.ay).length, on: Uint16Array.from(Array.from(c.keys()).filter((i) => c[i])) };
}
export function drawHead(L: HeadLook, pose: Pose, small = false): HeadPic {
  const { ap, skin } = L, v8 = ((pose.view % 8) + 8) % 8, flip = v8 > 4, n8 = flip ? 8 - v8 : v8, V: View = n8 === 0 ? 'F' : n8 < 3 ? 'P' : n8 === 3 ? 'K' : 'B', fem = ap.body.female, N = HW * HH;
  const col: (RGB | null)[] = new Array(N).fill(null), d = new Float32Array(N).fill(-9), what = new Uint8Array(N), at = (x: number, y: number) => (y + HY0) * HW + (flip ? 23 - x : x) + HX0, ok = (x: number, y: number) => x >= -11 && x < 35 && y >= -HY0 && y < HH - HY0;
  const SKIN = 1, HAIRY = 2, HATTY = 3, OWN = 4; const put = (x: number, y: number, c: RGB, z: number, w: number) => { if (!ok(x, y)) return; const i = at(x, y); col[i] = c; d[i] = z; what[i] = w; };
  const round = (x: number, y: number) => Math.sqrt(Math.max(0.05, 1 - ((x - 11.5) / 12) ** 2 - ((y - 9) / 13) ** 2)), edge = mul([skin[0], skin[1] * 0.92, skin[2] * 0.9], 0.52), shade = mul([skin[0], skin[1] * 0.96, skin[2] * 0.94], 0.84);
  const st = ap.hairStyle, wear = L.helmet ? 'helmet' : L.hat ? ap.headwear : 'none', capped = wear !== 'none' && wear !== 'headband', H = st === 'bald' ? null : HAIR[st] ?? HAIR.short, falls = st === 'long' || st === 'waves' || st === 'fringe', covers = falls || st === 'bob' || st === 'curly', hair = L.hair;
  // ---------- hair, combed out from the crown, with a shine across it
  const [wx, wy] = st === 'swept' || st === 'quiff' || st === 'tidy' ? ({ F: [3, 4], P: [2, 6], K: [4, 6], B: [6, 0] } as const)[V] : ({ F: [11.5, -7], P: [8, -5], K: [8, -4], B: [11.5, -4] } as const)[V];
  const lock = (x: number, y: number): RGB => {
    const left = flip ? 23 - x : x, dark = left > 18 ? 0.82 : 1; if (st === 'buzz') return mul(mix(hair, skin, 0.18), (x + y) & 1 ? 0.94 : 1.03);
    const chance = (a: number, b: number) => { const q = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return q - Math.floor(q); };
    // curls: little rounded clumps, each lit on its upper left
    if (st === 'curly') { const row = Math.floor((y + 40) / 3), sx = x + 40 + (row & 1) * 2 + (chance(row, 1) > 0.5 ? 1 : 0), cx = Math.floor(sx / 4), u = sx % 4, v = (y + 40) % 3, k = 0.9 + chance(cx, row) * 0.14; return u === 3 && v > 0 || v === 2 && u !== 1 ? mul(hair, 0.68 * dark) : u === 0 && v === 0 || u === 1 && v === 0 && k > 0.98 ? mix(hair, CREAM, 0.1 + chance(row, cx) * 0.14) : mul(hair, k * dark); }
    const far = Math.hypot(x - wx, y - wy), down = y > 8 && covers, id = down ? x + (st === 'waves' ? Math.round(Math.sin(y * 0.75) * 1.4) : 0) : Math.floor((Math.atan2(x - wx, y - wy) + 9) * (far > 13 ? 9 : 6)), r = chance(id, down ? 3 : 7), ring = wy < 0 ? far > 8.4 && far < 10.8 : far > 11 && far < 13.6;
    return ring && left < 17 && left > 4 && r > 0.3 ? mix(hair, CREAM, 0.12 + Math.min(0.16, (hair[0] + hair[1] + hair[2]) / 3000)) : r < 0.24 && far > 6 ? mul(hair, 0.8 * dark) : r > 0.86 && far > 6 ? mix(mul(hair, dark), CREAM, 0.07) : mul(hair, dark);
  };
  const deep = mul(hair, 0.62);
  if (falls && V === 'F' && H) for (let y = 12; y < 24; y++) for (let x = 4; x < 20; x++) put(x, y, deep, -0.9, OWN); else if (st === 'bob' && V === 'F') for (let y = 12; y < 18; y++) for (let x = 3; x < 21; x++) put(x, y, deep, -0.9, OWN);
  const tail = TAIL[st]; if (tail && V === 'F' && st !== 'braid' && !(capped && st === 'bun')) each(tail.F, (x, y) => put(x, y, (x + (y >> 1)) % 3 ? hair : mul(hair, 0.76), -0.9, OWN));
  // ---------- neck, head and jaw
  each(NECK[V], (x, y) => put(x, y, ap.rollneck && y > 20 ? hair : shade, -0.35, SKIN)); each(SKULL[V], (x, y) => put(x, y, y > 17 && V !== 'B' || (V === 'B' && y > 14) ? mix(skin, shade, 0.6) : skin, round(x, y), SKIN)); each(JAW[V], (x, y) => put(x, y, edge, 0.2, SKIN));
  // ---------- hair on the head; under a hat only what shows below it
  const brim = capped ? 6 : -99; if (H) each(H[V], (x, y) => { if (y > brim) put(x, y, lock(x, y), covers && y > 14 ? 0.62 : round(x, y) + 0.04, HAIRY); });
  // ---------- ears
  if (!covers) { const line = edge; for (const [ex, ey] of EAR[V]) for (const [x, y, c] of [[1, 0, line], [2, 0, line], [0, 1, line], [1, 1, skin], [2, 1, skin], [3, 1, line], [0, 2, line], [1, 2, skin], [2, 2, line], [3, 2, skin], [0, 3, line], [1, 3, skin], [2, 3, skin], [1, 4, line], [2, 4, skin]] as [number, number, RGB][]) put(V === 'K' ? ex + 3 - x : ex + x, ey + y, c, 1.02, SKIN); if (V === 'F' || V === 'B') for (const s of [0, 1]) { const X = s ? 21 : 2, O = s ? 22 : 1; for (let y = 9; y < 13; y++) { put(X, y, V === 'F' && (y === 10 || y === 11) ? shade : skin, 0.3, SKIN); if (y < 12) put(O, y, skin, 0.3, SKIN); } } }
  // ---------- where hair meets skin, a dark edge
  const was = what.slice(); for (let i = HW; i < N - HW; i++) if (was[i] === HAIRY && st !== 'buzz' && (was[i + HW] === SKIN || was[i + 1] === SKIN || was[i - 1] === SKIN)) col[i] = mul(col[i]!, 0.68);
  // ---------- the face
  const nod = V === 'F' ? Math.max(-1, Math.min(1, pose.nod ?? 0)) : 0, dot = (x: number, y: number, c: RGB, over = false) => { y += nod; if (!ok(x, y)) return; const i = at(x, y); if (what[i] === SKIN || over) { col[i] = c; d[i] = Math.max(d[i], 0.9); } };
  const line: RGB = [skin[0] * 0.56, skin[1] * 0.36, skin[2] * 0.36], lips: RGB = fem ? mix(L.lip, [196, 52, 70], 0.3) : line, blush: RGB = [skin[0], skin[1] * 0.88, skin[2] * 0.85];
  if (ap.facialHair !== 'none') { const thin = ap.facialHair === 'stubble', c = thin ? mix(skin, hair, 0.26) : hair; each(ap.facialHair === 'moustache' ? TASH[V] : BEARD[V], (x, y) => { const i = at(x, y + nod); if (what[i] === SKIN) col[i] = thin ? c : mul(c, (x * 2 + y) % 5 === 0 || y > 18 ? 0.78 : 1); }); }
  if (V === 'F' || V === 'P') {
    // an eye is two pixels by two, white then dark, always looking the way the head is turned
    const eyes = V === 'P' ? [ap.glasses ? 15 : 16] : [6, ap.glasses ? 15 : 16], up = ap.glasses || fem ? 7 : 8, heavy = (ap.brows ?? 1) > 1.15;
    for (const x of eyes) {
      const L0 = V === 'P' ? -1 : 0; for (let i = fem ? 0 : L0; i < 2 + (V === 'P' ? 1 : 0); i++) dot(x + i, up + (pose.sad && i === L0 ? 1 : 0), L.brow); if (V === 'F') dot(x < 11 ? x - 1 : x + 2, up, L.brow); if (heavy) for (let i = 0; i < 2; i++) dot(x + i, up - 1, L.brow);
      if (pose.shut) { dot(x, 11, INK); dot(x + 1, 11, INK); if (V === 'F') dot(x < 11 ? x - 1 : x + 2, 11, INK); continue; }
      for (const y of [10, 11]) { dot(x, y, WHITE); dot(x + 1, y, INK); } if (fem && !ap.glasses) { const lash = mix(INK, skin, 0.2); dot(x, 9, lash); dot(x + 1, 9, lash); dot(V === 'F' && x > 11 ? x + 2 : x - 1, V === 'F' ? 10 : 9, mix(INK, skin, 0.45)); }
    }
    if (ap.glasses) { const g: RGB = ap.frames === 'bold' ? [30, 28, 40] : [104, 92, 104]; for (const x of eyes) { for (let i = -1; i < 4; i++) { dot(x + i, 9, g, true); dot(x + i, 12, g, true); } for (const y of [10, 11]) { dot(x - 1, y, g, true); dot(x + 3, y, g, true); dot(x + 2, y, mix(skin, WHITE, 0.45)); } } if (V === 'P') for (let x = 12; x < 14; x++) dot(x, 10, g, true); else for (let x = 10; x < 14; x++) dot(x, 10, g); }
    if (V === 'F') { dot(11, 13, shade); dot(12, 13, shade); for (const x of [5, 6, 17, 18]) dot(x, 14, blush); } else { dot(19, 14, shade); dot(18, 14, shade); dot(14, 13, blush); dot(15, 13, blush); dot(14, 14, blush); dot(15, 14, blush); }
    const m = V === 'F' ? 10 : 17, w = V === 'F' ? 4 : 3, smile = !pose.sad;
    if (pose.open) { for (let i = 0; i < w; i++) { dot(m + i, 16, i || V === 'F' ? WHITE : line); dot(m + i, 17, [146, 40, 54]); } } else { for (let i = 0; i < w; i++) dot(m + i, 16, lips); if (fem) for (let i = 1; i < w - (V === 'F' ? 1 : 0); i++) dot(m + i, 17, mix(lips, skin, 0.4)); if (pose.glad) for (let i = V === 'F' ? 0 : 1; i < w; i++) dot(m + i, 16, WHITE), dot(m + i, 17, lips); }
    if (smile && V === 'F' && /beard|tache/.test(ap.facialHair)) { /* under a moustache the corners would read as a frown */ } else if (smile) { dot(m - 1, 15, lips); if (V === 'F') dot(m + w, 15, lips); } else { dot(m - 1, 17, lips); if (V === 'F') dot(m + w, 17, lips); }
  }
  // ---------- tails and buns, then whatever's on top
  if (tail && !(capped && st === 'bun') && (V !== 'F' || st === 'braid')) { each(tail[V], (x, y) => { const p = st === 'braid' ? (y % 3 === 2 ? mul(hair, 0.62) : (x + y) % 3 ? hair : mul(hair, 0.8)) : (x + (y >> 2) + 30) % 3 ? (y < 4 && (x + 30) % 3 === 1 ? mix(hair, CREAM, 0.22) : hair) : mul(hair, 0.76); put(x, y, p, V === 'P' ? 0.1 : 1.06, OWN); }); const w2 = what.slice(); for (let i = HW; i < N - HW; i++) if (w2[i] === OWN && (w2[i + 1] === HAIRY || w2[i - 1] === HAIRY || w2[i + HW] === HAIRY || w2[i - HW] === HAIRY)) col[i] = mul(hair, 0.55); }
  const worn = wear === 'helmet' ? L.helmet! : L.hat;
  if (capped && worn) {
    each(HATS[wear][V], (x, y) => { const left = flip ? 23 - x : x, lit = left < 9 && y < 1 && y > -3 ? 1 : 0, k = left > 18 ? 0.8 : 1; let c = lit ? mix(worn, WHITE, 0.28) : mul(worn, k);
      if (wear === 'beanie') { if (y > 3) c = mul(mix(worn, WHITE, 0.12), (x + 20) % 2 ? k : 0.8 * k); else if ((x + 21) % 4 === 0 && y > -2) c = mul(worn, 0.82 * k); } else if (wear === 'cap') { if (V === 'F' && y > 3) c = mul(worn, y === 4 ? 0.9 : 0.68); else if (x > 20 || (V === 'P' && y > 3 && x > 14)) c = mul(worn, 0.7); else if (x === (V === 'P' || V === 'K' ? 10 : 11)) c = mul(worn, 0.82 * k); } else if (y > 3) c = mul(worn, 0.72 * k); else if ((x === 8 || x === 11 || x === 12 || x === 15) && y > -2 && y < 2) c = mul(worn, 0.5);
      put(x, y, c, round(x, y) + 0.2, HATTY); });
    for (let i = 0; i < N - HW; i++) if (what[i] === HATTY && what[i + HW] && what[i + HW] !== HATTY) { col[i] = mul(col[i]!, 0.7); if (what[i + HW] === SKIN && col[i + HW]) col[i + HW] = mix(col[i + HW]!, edge, 0.3); }
    if (L.pom && wear === 'beanie') { const [px, py] = V === 'F' || V === 'B' ? [11.5, -5.5] : [10, -5.5]; for (let y = -8; y < -2; y++) for (let x = 7; x < 17; x++) if (Math.hypot(x - px, y - py) < 2.7) put(x, y, (x * 2 + y + 40) % 3 ? L.pom : mul(L.pom, 0.8), 0.6, OWN); }
    if (wear === 'helmet') { const s: RGB = [48, 52, 66]; if (V === 'P') for (const [x, y] of [[12, 6], [12, 7], [12, 8], [12, 9], [12, 10], [13, 11], [13, 12], [13, 13], [13, 14], [14, 15], [14, 16], [14, 17], [15, 18]]) put(x, y, s, 1.05, OWN); if (V === 'F') for (const y of [7, 8, 9, 10, 11, 12, 13, 14, 15]) { const k = y < 14 ? 0 : y - 13; put(3 + k, y, s, 1.05, OWN); put(20 - k, y, s, 1.05, OWN); } }
  }
  if (wear === 'headband' && worn) for (let y = 3; y < 6; y++) for (let x = 0; x < 24; x++) { const i = at(x, y); if (what[i] === SKIN || what[i] === HAIRY) { col[i] = y === 3 ? mix(worn, WHITE, 0.25) : y === 5 ? mul(worn, 0.8) : worn; d[i] += 0.02; } }
  const c = new Uint32Array(N); for (let i = 0; i < N; i++) { const q = col[i]; if (q) c[i] = ink(q[0] | 0, q[1] | 0, q[2] | 0); }
  const mid = V === 'F' || V === 'B' ? 11.5 : V === 'P' ? 10.5 : 9.5; const full: HeadPic = { c, d, ax: (flip ? 23 - mid : mid) + HX0, ay: 22 + HY0, on: Uint16Array.from(Array.from(c.keys()).filter((i) => c[i])) }; return small ? smaller(full, V, flip) : full;
}
export const headLook = (ap: Appearance, c: (c: ArrayLike<number>, k?: number) => RGB, skin: RGB, hat: RGB | null, helmet: RGB | null = null): HeadLook => { const b = c(ap.brow ?? ap.hair, 1.1); return { ap, skin, hair: c(ap.hair, 1.3), hat, helmet, pom: ap.bobble ? c(ap.bobble) : null, brow: mix(mul(b, 0.72), mul(skin, 0.5), 0.25), lip: c(ap.lip, 1.4) }; };
