// Everything outside in the pixel view: the ring of roads, the car park, the terraces and shops across the
// street and the rows of roofs behind them. It's laid out from the same measurements as the 3D street
// (src/sim/site.ts). Whatever is painted into (the big picture of the gym, or a square of the map further
// out) just asks for its own part of it. Like in the 3D view, the side of the street nearest to you has
// its houses taken away and is a small park instead.
import type { GameState } from '../sim/types';
import { isOwned } from '../sim/layout';
import { FAR_PAVE, GARDEN, PAVE, ROAD, SHOPS, kerbs, kerbside, plotOf, terrace, type Home, type Plot } from '../sim/site';
import { frontDir } from '../climbing/wallGeometry';
import { hash2 } from '../util/math';
import { HX, HY, KD, VY, backX, backZ, dim, ink, turnA, turnB, type Spr } from './iso';
import { Flat, I, LIT, OUT, PANE, Painter, mix, mod, noise, type V } from './paint';
import { pic } from './pics';

export type Season = 'dry' | 'wet' | 'snow' | 'frost';
interface Thing { x0: number; y0: number; x1: number; y1: number; draw: (P: Painter) => void }
type At = (u: number, y: number, d: number) => V;

const L = (...h: string[]) => h.map(I);
const BRICKS = L('#b9593d', '#a84d38', '#c67c50', '#cfa76c', '#9d5645'), RENDERS = L('#f6ecd6', '#f3d8a0', '#abd0de', '#f1bfa9', '#b9d8b0', '#ece7ef'), DOORS = L('#2468a8', '#c8352b', '#2f8a56', '#e8ac22', '#2b2f3c', '#8a3f7c', '#2f9aa0', '#e6e0d0');
const STONE = I('#e6dcc6'), STONE2 = I('#c9bda4'), WHITE = I('#fbfaf4'), GLASS = I('#4d7391'), GLASS2 = I('#86b2cc'), DEEP = I('#2f4a63'), SLATE = I('#64738a'), CLAY = I('#b9603f'), IRON = I('#2b3340'), IRON2 = I('#46536a');
const SNOW = L('#f7faff', '#e8effa', '#d8e3f4'), GRASS = L('#6fc33f', '#63b636', '#7fd04c', '#4f9f2c'), LEAF = L('#2f8f3a', '#41aa43', '#66c955', '#1f6b2c', '#134a20');
const PAVING = L('#cfccc4', '#c3c0b8', '#a8a59d'), KERB = I('#e9e6dc'), KERB2 = I('#8e8c88'), TAR = L('#777a83', '#70737c', '#7e818a'), YARD = L('#8f9199', '#888a92', '#979aa1'), PAINT = I('#f2f2ea'), YELLOW = I('#f3c93a'), SOIL = I('#6d4a30');
/** further off is paler and bluer, so the gym stays the thing you look at */
const HAZE = I('#bcd6e4');

export class Town {
  plot!: Plot; private k!: ReturnType<typeof kerbs>; private turn = 0; sky: Season = 'dry'; private key = ''; private st!: GameState;
  private at: ((X: number, Z: number, x: number, y: number) => number) | null = null; private things: Thing[] = []; private low: Thing[] = []; private made = new Map<string, Flat>(); private eye = new Painter();
  /** where each street lamp shines, in the picture (from the corner of the map) */
  lamps: { x: number; y: number }[] = [];

  /** Work out what stands where. Says whether anything has changed since last time. */
  lay(st: GameState, turn: number, sky: Season) {
    const plot = plotOf(st), key = JSON.stringify([plot, turn, sky, st.lot.owned]); this.st = st; if (key === this.key) return false;
    this.key = key; this.plot = plot; this.k = kerbs(plot); this.turn = this.eye.turn = turn; this.sky = sky; this.things = []; this.low = []; this.lamps = []; this.made.clear(); this.at = null;
    this.fence(); this.parking(); this.kerb();
    for (const [ox, oz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) if (turnA(turn, ox, oz) + turnB(turn, ox, oz) < 0) this.houses(ox, oz); else this.park(ox, oz);
    return true;
  }
  /** paint the part of it that P covers */
  paint(P: Painter) {
    const { w, h, c, d, id } = P, turn = this.turn, at = (this.at ??= this.survey()); id.fill(OUT);
    for (let y = 0, i = 0; y < h; y++) { const t = (y + 0.5 - P.oy) / HY, z = KD * t - 0.02; for (let x = 0; x < w; x++, i++) { const s = (x + 0.5 - P.ox) / HX, a = (s + t) / 2, b = (t - s) / 2; c[i] = at(backX(turn, a, b), backZ(turn, a, b), x - P.ox, y - P.oy); d[i] = z; } }
    for (const l of [this.low, this.things]) for (const t of l) if (t.x1 + P.ox > 0 && t.x0 + P.ox < w && t.y1 + P.oy > 0 && t.y0 + P.oy < h) t.draw(P);
  }

  private add(at: V[], pad: number, draw: (P: Painter) => void, low = false) { const q = at.map((p) => this.eye.px(...p)), l = low ? this.low : this.things; l.push({ x0: Math.min(...q.map((p) => p.x)) - pad, x1: Math.max(...q.map((p) => p.x)) + pad, y0: Math.min(...q.map((p) => p.y)) - pad, y1: Math.max(...q.map((p) => p.y)) + pad, draw }); }
  private box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, C: number, top?: number) { this.add([[x0, y0, z0], [x1, y0, z0], [x0, y0, z1], [x1, y0, z1], [x0, y1, z0], [x1, y1, z0], [x0, y1, z1], [x1, y1, z1]], 2, (P) => this.brick(P, x0, y0, z0, x1, y1, z1, C, top)); }
  private brick(P: Painter, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, C: number, top?: number) { P.box(x0, y0, z0, x1, y1, z1, [C & 255, (C >> 8) & 255, (C >> 16) & 255], OUT); const s = top ?? (this.sky === 'snow' ? SNOW[0] : 0); if (s) P.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], s, OUT, 0.002); }
  // ------------------------------------------------------------ the ground
  /** What the ground is at any spot. There are millions of pixels of it, so everything it needs is worked out beforehand. */
  private survey() {
    const { X0, X1, Z0, Z1, RX0, RX1, RZ0, RZ1 } = this.k, p = this.plot, S = p.slab, sky = this.sky, st = this.st, turn = this.turn, G0 = p.gate - 8.5, R = 2.4, H2 = ROAD / 2, DUG = TAR.map((c) => dim(c, 0.88)), STEEL = I('#3d4a60'), BLUE = I('#3b78c8'), GREEN = I('#45a868'), POOL = I('#9cc4e4'), BED = dim(SOIL, 0.8);
    const hz = [0, 0.12, 0.26, 0.4, 0.52, 0.62], paler = new Map<number, number>(), pale = (c: number, i: number) => { const k = c * 8 + i; let v = paler.get(k); if (v === undefined) paler.set(k, (v = mix(c, HAZE, hz[i]))); return v; };
    // how near the building each metre is: 0 nowhere near, 1 look closer, 2 inside
    const gx = Math.floor(p.x0) - 1, gz = Math.floor(p.z0) - 1, gw = Math.ceil(p.x1) + 1 - gx, gh = Math.ceil(p.z1) + 1 - gz, by = new Uint8Array(gw * gh), own = (x: number, z: number) => isOwned(st, x, z); for (let z = 0; z < gh; z++) for (let x = 0; x < gw; x++) { let q = own(gx + x + 0.5, gz + z + 0.5) ? 2 : 0; if (!q) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (own(gx + x + i + 0.5, gz + z + j + 0.5)) q = 1; by[z * gw + x] = q; }
    const next = (X: number, Z: number, q: number) => own(X + q, Z) || own(X - q, Z) || own(X, Z + q) || own(X, Z - q) || own(X + q, Z + q) || own(X - q, Z + q) || own(X + q, Z - q) || own(X - q, Z - q);
    const depth = p.z1 - S.z1, zb = p.z1 - 1.35, za = zb - 4.9, right = p.x1 - p.door.x > p.door.x - p.x0, hatch = right ? p.door.x + 9.8 : p.door.x - 13, rows = [[p.x0 + 1.6, p.gate - 4.6, 1], [p.gate + 4.6, p.x1 - 1.6, 0]].map(([a, b, f]) => { const n = Math.floor((b - a) / 2.65); return { a, b, f, n, w: (b - a) / n }; });
    // slow curves, for where snow lies thicker and puddles stand
    const soft = (X: number, Z: number) => Math.sin(X * 1.3 + Math.sin(Z * 0.9) * 1.7) + Math.sin(Z * 1.7 + Math.sin(X * 0.7) * 1.4);
    const grass = (c: number, X: number, Z: number, x: number, y: number) => { if (sky === 'dry') return c; if (sky === 'wet') return dim(c, 0.88); const s = soft(X * 0.5, Z * 0.5); return sky === 'snow' ? SNOW[s > 0.9 ? 0 : s < -1.2 ? 2 : 1] : mix(c, SNOW[1], s > 0.4 ? 0.6 : noise(x >> 1, y) > 0.8 ? 0.66 : 0.48); };
    /** paving and tarmac; `trod` is how much feet and wheels have cleared */
    const hard = (c: number, X: number, Z: number, x: number, y: number, trod: number) => {
      if (sky === 'dry') return c; if (sky === 'frost') return noise(x, y) > 0.965 ? mix(c, SNOW[0], 0.42) : c; const s = soft(X * 0.6, Z * 0.6);
      if (sky === 'wet') return s > 1.8 ? mix(c, POOL, s > 1.84 ? 0.55 : 0.32) : dim(c, 0.8); const q = trod + (noise(x >> 1, y) - 0.5) * 0.3; return q > 0.8 ? mix(c, SNOW[2], 0.22) : q > 0.45 ? mix(c, SNOW[1], 0.6) : SNOW[s > 1 ? 0 : 1];
    };
    const flags = (X: number, Z: number) => { const u = X / 1.2, v = Z / 0.8, i = Math.floor(u), j = Math.floor(v); return u - i < 0.05 || v - j < 0.075 ? PAVING[2] : (i * 7 + j * 3) % 4 ? PAVING[0] : PAVING[1]; };
    const lawn = (X: number, Z: number, x: number, y: number) => { const n = noise(x, y); return n > 0.97 ? GRASS[2] : n < 0.05 ? GRASS[3] : (Math.floor(X * 0.5) + Math.floor(Z * 0.5)) & 1 ? GRASS[0] : GRASS[1]; };
    const tar = (x: number, y: number, T = TAR) => { const n = noise(x, y); return n > 0.93 ? T[2] : n < 0.16 ? T[1] : T[0]; };
    const road = (X: number, Z: number, x: number, y: number) => {
      const zR = Z > Z1 && Z < RZ1 ? 1 : Z > RZ0 && Z < Z0 ? -1 : 0, xR = X > X1 && X < RX1 ? 1 : X > RX0 && X < X0 ? -1 : 0;
      if (zR && !xR) { // along x
        const o = zR > 0 ? Z - Z1 : Z0 - Z, m = o - H2, inX = X > X0 + 2.5 && X < X1 - 2.5;
        if (zR > 0 && Math.abs(X - G0) < 1.45 && o > 0.35 && o < ROAD - 0.3 && mod(o - 0.35, 0.72) < 0.38) return PAINT;
        if (m > -0.075 && m < 0.075) { if (mod(X, 4.6) < 2.3 && !(zR > 0 && Math.abs(X - G0) < 3)) return PAINT; }
        else if (inX && o < 0.43) { if ((zR < 0 || X > p.gate + 4) && ((o > 0.16 && o < 0.25) || o > 0.34)) return YELLOW; } else if (inX && zR > 0 && o > ROAD - 0.43) { const q = ROAD - o; if ((q > 0.16 && q < 0.25) || q > 0.34) return YELLOW; }
        if (m > -1.74 && m < -1.06 && Math.abs(mod(X, 23) - 11) < 0.34) return mod(m, 0.14) < 0.06 ? IRON2 : IRON;
      } else if (xR && !zR) { // along z
        const o = xR > 0 ? X - X1 : X0 - X, m = o - H2, inZ = Z > Z0 && Z < Z1; if (m > -0.075 && m < 0.075) { if (mod(Z, 4.6) < 2.3 && (!inZ || (Z > Z0 + 1.6 && Z < Z1 - 1.6))) return PAINT; }
        if (inZ && ((Z < Z0 + 0.95 && Z > Z0 + 0.6) || (Z > Z1 - 0.95 && Z < Z1 - 0.6)) && m > 0.2 && mod(o, 0.55) < 0.32) return PAINT;
        if (m > 1.26 && m < 1.94 && Math.abs(mod(Z, 19) - 7) < 0.34) return mod(m, 0.14) < 0.06 ? IRON2 : IRON;
      }
      // a patch or two where somebody has dug it up
      const u = mod(X, 7), v = mod(Z, 5); if (v > 2 && v < 3.2 && u > 1.4 && u < 5.6 && noise(Math.floor(X / 7) + 31, Math.floor(Z / 5) + 17) > 0.86) return tar(x, y, DUG);
      return tar(x, y);
    };
    /** wheel tracks through the snow */
    const track = (X: number, Z: number) => { if (sky !== 'snow') return 0; const zR = (Z > Z1 && Z < RZ1) || (Z > RZ0 && Z < Z0), q = zR ? (Z > Z1 ? Z - Z1 : Z - RZ0) : X > X1 ? X - X1 : X - RX0, l = q < H2 ? q - 1.75 : q - 5.05, e = Math.abs(Math.abs(l) - 0.72); return e < 0.26 ? 1 : Math.abs(l) < 1.3 ? 0.55 : 0.2; };
    /** the car park, the path to the door and the strip the building stands on */
    const yard = (X: number, Z: number, x: number, y: number) => {
      const n = by[(Math.floor(Z) - gz) * gw + Math.floor(X) - gx]; if (n === 2) return PAVING[1]; let k = 1;
      if (n) { if (X > S.x0 && X < S.x1 && Z > S.z0 && Z < S.z1 && next(X, Z, 0.8)) return next(X, Z, 0.68) ? hard(mod(X + Z, 1.2) < 0.05 ? PAVING[2] : PAVING[1], X, Z, x, y, 0.1) : STEEL; if (next(X, Z, 1.7)) k = 0.84; }
      const g = Math.abs(X - p.door.x); if (g < 1.7 && Z > S.z1) return hard(dim(g > 1.58 ? PAVING[2] : flags(X, Z), k), X, Z, x, y, g < 0.8 ? 0.95 : 0.5);
      const e = X - p.x0, f = p.x1 - X, h0 = Z - p.z0, h1 = p.z1 - Z; if (e < 1.15 || f < 1.15 || h0 < 1.15 || (h1 < 1.15 && Math.abs(X - p.gate) > 3.7)) return grass(lawn(X, Z, x, y), X, Z, x, y);
      let c = tar(x, y, YARD), clear = 0.25;
      if (depth > 11 && Z > S.z1) {
        if (Z > za && Z < zb) for (const { a, b, f: first, n: m, w } of rows) {
          if (m < 1 || X < a - 0.06 || X > b + 0.06) continue; const u = mod(X - a, w), at = Math.floor((X - a) / w), h = zb - Z; clear = 0; if (u < 0.06 || u > w - 0.06) c = PAINT;
          else if (h < 0.4 && h > 0.18 && Math.abs(u - w / 2) < 0.85) c = KERB; else if (first && at === 0 && h > 1.3 && h < 4.7 && u > 0.14 && u < w - 0.14) { const q = u - w / 2, r = h - 3; c = Math.abs(q) < 0.1 && r > -0.9 && r < 0.5 ? PAINT : Math.abs(r - 0.1) < 0.08 && Math.abs(q) < 0.36 ? PAINT : Math.hypot(q, r - 0.85) < 0.17 ? PAINT : Math.abs(Math.hypot(q, r + 0.7) - 0.5) < 0.08 ? PAINT : BLUE; clear = 0.6; }
          else if (first && at === 1 && h > 0.6 && h < 4.8 && u > 0.14 && u < w - 0.14) { const q = u - w / 2, r = h - 2.7; c = Math.abs(q - r * 0.35) < 0.13 && Math.abs(r) < 0.8 ? PAINT : GREEN; clear = 0.6; }
        } else { const o = Math.abs(Z - (S.z1 + za) / 2); clear = Math.abs(o - 0.7) < 0.24 ? 1 : o < 1.6 ? 0.55 : 0.2; }
        const q = X - p.gate, r = h1; if (r > 2 && r < 3.4 && Math.abs(q + 2.4) < 0.07) c = PAINT; if (r >= 3.4 && r < 4.3 && Math.abs(q + 2.4) < (4.3 - r) * 0.3) c = PAINT;
        const hx = X - hatch; if (hx > 0 && hx < 3.6 && Z > S.z1 + 1 && Z < S.z1 + 2.6 && mod(hx - (Z - S.z1) * 0.5, 0.95) < 0.26) c = PAINT;
      }
      return hard(k === 1 ? c : dim(c, k), X, Z, x, y, clear);
    };
    /** across the road: gardens and lanes on the far sides, a park on the near ones */
    const away = [-1, 0, 1].map((i) => [-1, 0, 1].map((j) => { const ox = j ? 0 : i, oz = j; return turnA(turn, ox, oz) + turnB(turn, ox, oz) > 0; }));
    const beyond = (X: number, Z: number, x: number, y: number, i: number, j: number) => {
      const ox = j ? 0 : i, d = (ox ? (ox < 0 ? RX0 - X : X - RX1) : j < 0 ? RZ0 - Z : Z - RZ1) - FAR_PAVE - GARDEN;
      if (away[i + 1][j + 1]) {
        const u = ox ? Z : X, a = ox ? Z0 + 0.5 : i < 0 ? RX0 - 46 : i > 0 ? RX1 + 0.6 : X0 + 0.5, z = ox ? Z1 - 0.5 : i < 0 ? RX0 - 0.6 : i > 0 ? RX1 + 46 : X1 - 0.5, m = mod(u - a - 6, 13);
        if ((d > 3.4 && d < 5.2) || (d <= 3.4 && (m < 0.9 || m > 12.1)) || (d > 24 && d < 26)) return hard(d > 3.4 && (d < 3.5 || (d > 5.1 && d < 5.2)) ? PAVING[2] : flags(X, Z), X, Z, x, y, 0.62); if (d > 0 && d < 1.7) { const q = Math.round((u - a - 12.5) / 13), b = u - a - 12.5 - q * 13; if (q >= 0 && b > -2 && b < 2 && a + 12.5 + q * 13 < z - 4) return sky === 'snow' && noise(x >> 1, y >> 1) > 0.35 ? SNOW[1] : noise(x, y) > 0.8 ? BED : SOIL; }
        return grass(lawn(X, Z, x, y), X, Z, x, y);
      }
      const c = d > 21 && d < 25.4 ? hard(d < 21.9 || d > 24.5 ? (d > 21.8 && d < 21.9 ? KERB : flags(X, Z)) : tar(x, y), X, Z, x, y, 0.5) : grass(lawn(X, Z, x, y), X, Z, x, y); const h = d < 9 ? 0 : d < 20 ? 1 : d < 40 ? 2 : d < 58 ? 3 : d < 80 ? 4 : 5; return h ? pale(c, h) : c;
    };
    return (X: number, Z: number, x: number, y: number) => {
      const i = X < RX0 ? -1 : X > RX1 ? 1 : X >= X0 && X <= X1 ? 0 : 9, j = Z < RZ0 ? -1 : Z > RZ1 ? 1 : Z >= Z0 && Z <= Z1 ? 0 : 9; if (i === 9 || j === 9) return hard(road(X, Z, x, y), X, Z, x, y, track(X, Z));
      const ex = i ? (i < 0 ? RX0 - X : X - RX1) : Math.min(X - X0, X1 - X), ez = j ? (j < 0 ? RZ0 - Z : Z - RZ1) : Math.min(Z - Z0, Z1 - Z), e = ex < R && ez < R ? R - Math.sqrt((R - ex) * (R - ex) + (R - ez) * (R - ez)) : ex < ez ? ex : ez, far = i !== 0 || j !== 0;
      if (e < 0.17) return e < 0 ? hard(road(X, Z, x, y), X, Z, x, y, 0.4) : e < 0.045 ? KERB2 : sky === 'snow' ? SNOW[0] : KERB;
      if (!far && X > p.x0 && X < p.x1 && Z > p.z0 && Z < p.z1) return yard(X, Z, x, y);
      if (e < (far ? FAR_PAVE : PAVE)) return hard(flags(X, Z), X, Z, x, y, e > 0.6 && e < 1.7 ? 0.7 : 0.3);
      return beyond(X, Z, x, y, i, j);
    };
  }

  // ------------------------------------------------------------ round the plot
  private fence() {
    const p = this.plot, S = p.slab, e = 0.25, wall = (a: number, b: number, line: number, alongX: boolean, inn: number) => {
      if (b - a < 0.6) return; const B = I('#b9674a'), at = (u: number, q: number): [number, number] => (alongX ? [u, line + q] : [line + q, u]), box = (P: Painter, u0: number, u1: number, y0: number, y1: number, q0: number, q1: number, C: number, top?: number) => { const m = at(u0, q0), n = at(u1, q1); this.brick(P, Math.min(m[0], n[0]), y0, Math.min(m[1], n[1]), Math.max(m[0], n[0]), y1, Math.max(m[1], n[1]), C, top); };
      this.add([[...at(a, -0.3)], [...at(b, -0.3)], [...at(a, inn)], [...at(b, inn)]].map(([x, z]) => [x, 0.4, z] as V), 36, (P) => {
        this.hedge(P, at, a + 0.3, b - 0.3, inn * 0.28, inn * 0.85, 0.98, alongX ? 3 : 7);
        // brickwork on whichever long side shows
        for (const s of [-1, 1]) { const n = alongX ? [0, s] : [s, 0]; if (turnA(this.turn, n[0], n[1]) + turnB(this.turn, n[0], n[1]) <= 0) continue; const u = at(a, s * 0.12), v = at(b, s * 0.12), w = Math.round((b - a) * HX); P.hang(this.once(`w${w}`, () => this.bricks(new Flat(w, 18), 0, 0, w, 18, B, 5)), [u[0], 0, u[1]], [v[0], 0, v[1]], OUT, 0, turnA(this.turn, n[0], n[1]) > 0 ? 0.8 : 1); }
        box(P, a, b, 0.6, 0.7, -0.17, 0.17, STONE); for (const u of [a, b]) { box(P, u - 0.2, u + 0.2, 0, 0.95, -0.2, 0.2, B); box(P, u - 0.26, u + 0.26, 0.95, 1.06, -0.26, 0.26, STONE); }
      });
    };
    if (S.z0 - p.z0 > 0.6) wall(p.x0 + e, p.x1 - e, p.z0 + e, true, 1); if (S.x0 - p.x0 > 0.6) wall(p.z0 + e, p.z1 - e, p.x0 + e, false, 1); if (p.x1 - S.x1 > 0.6) wall(p.z0 + e, p.z1 - e, p.x1 - e, false, -1);
    wall(p.x0 + e, p.gate - 3.7, p.z1 - e, true, -1); wall(p.gate + 3.7, p.x1 - e, p.z1 - e, true, -1);
  }
  private parking() {
    const p = this.plot, S = p.slab, depth = p.z1 - S.z1; if (depth <= 11) return; const zb = p.z1 - 1.35, za = zb - 4.9; let n = 0;
    for (const [a, b] of [[p.x0 + 1.6, p.gate - 4.6], [p.gate + 4.6, p.x1 - 1.6]]) {
      const k = Math.floor((b - a) / 2.65); if (k < 1) continue; const w = (b - a) / k; for (let i = 0; i < k; i++, n++) { const x = a + (i + 0.5) * w; if (n === 1) { this.box(x + 0.9, 0, zb - 0.15, x + 1.16, 1.35, zb + 0.15, I('#f0f3f2')); this.box(x + 0.94, 0.9, zb - 0.17, x + 1.12, 1.2, zb - 0.1, I('#2f8a56')); } if (n < 2) continue; if (Math.abs(x - p.gate) > 5 && hash2(i * 7 + (a > p.gate ? 40 : 0), 21) < 0.56) this.car(x, (za + zb) / 2 - 0.1, hash2(i, 5) > 0.72 ? 2 : 0, i * 131 + (a > p.gate ? 17 : 3)); }
    }
    const right = p.x1 - p.door.x > p.door.x - p.x0, bx = right ? p.door.x + 4.4 : p.door.x - 8.6, bz = S.z1 + 1.7, bar = I('#c9d2da'), bar2 = I('#7b8896');
    for (let i = 0; i < 5; i++) { const x = bx + i * 0.95; this.add([[x, 0, bz - 0.5], [x, 0.8, bz + 0.5]], 6, (P) => { P.line([x, 0, bz - 0.4], [x, 0.8, bz - 0.4], bar, 2, 0.03, 0, OUT); P.line([x, 0.8, bz - 0.4], [x, 0.8, bz + 0.4], bar, 2, 0.03, bar2, OUT); P.line([x, 0, bz + 0.4], [x, 0.8, bz + 0.4], bar2, 2, 0.03, 0, OUT); }); }
    if (S.x1 - S.x0 > 8) this.bike(bx + 1.42, bz, I('#e8432e')); this.bike(bx + 3.32, bz, I('#2f8ad8'));
    for (const s of [-1, 1]) this.planter(p.door.x + s * 2.5, S.z1 + 1.35);
  }
  /** what stands on the pavement and at the kerb */
  private kerb() {
    const p = this.plot, { X1, Z0, Z1 } = this.k, g = p.gate;
    for (const c of kerbside(p)) if (hash2(c.i, c.seed) < 0.62) { let r = 0; for (let k = 0; k < 4; k++) { const f = frontDir(k); if (Math.abs(f.x - Math.round(Math.sin(c.yaw))) + Math.abs(f.z - Math.round(Math.cos(c.yaw))) < 0.1) r = k; } this.car(c.x, c.z, r, c.i * 77 + c.seed); }
    this.pillar(g + 5.2, Z1 - 0.75); this.bin(g + 6.6, Z1 - 0.7); this.seat(g - 6.2, Z1 - 0.95, 0); if (p.x1 - g > 16) this.seat(g + 12, Z1 - 0.95, 0);
    // the bus at its stop, and the shelter
    const bz = Math.max(Z0 + 8, Math.min(Z1 - 9, p.slab.z0 + 6)), bx = X1 + 1.45, s = pic('bus', facingOf(0, this.turn)); if (s) this.stand(bx, bz, s, 1.3, 4.8);
    const sx = X1 - 1.5, sz = bz - 1, RED = I('#d8352a'); for (const z of [-1.5, 1.5]) for (const x of [-0.5, 0.6]) this.post(sx + x, sz + z, 2.5); this.box(sx - 0.7, 2.5, sz - 1.7, sx + 0.8, 2.62, sz + 1.7, RED); this.box(sx - 0.45, 0.42, sz - 1.2, sx - 0.15, 0.52, sz + 1.2, RED);
    this.add([[sx - 0.5, 0, sz - 1.5], [sx - 0.5, 2.3, sz + 1.5]], 2, (P) => P.quad([sx - 0.52, 0.5, sz - 1.45], [sx - 0.52, 0.5, sz + 1.45], [sx - 0.52, 2.3, sz + 1.45], [sx - 0.52, 2.3, sz - 1.45], (_u, _v, i, x, y) => mix(P.c[i], mod(x * 2 + y * 3, 61) < 6 ? WHITE : GLASS2, 0.45), OUT));
  }

  // ------------------------------------------------------------ homes and shops
  private once(k: string, f: () => Flat) { let b = this.made.get(k); if (!b) this.made.set(k, (b = f())); return b; }
  private row(ox: number, oz: number) {
    const t = terrace(this.plot, ox, oz), o = ox + oz, at: At = ox ? (u, y, d) => [t.face + o * d, y, u] : (u, y, d) => [u, y, t.face + o * d], a = this.eye.px(...at(0, 0, 0)).x, b = this.eye.px(...at(1, 0, 0)).x;
    return { ...t, at, /** whether the street runs from right to left as you look at it */ rev: b < a, /** how much light the fronts get, and the ends */ k: turnA(this.turn, -ox, -oz) > 0 ? 0.84 : 1, e: turnA(this.turn, -ox, -oz) > 0 ? 0.94 : 0.76 };
  }
  private houses(ox: number, oz: number) {
    const r = this.row(ox, oz), { at, spans, homes } = r, { X0, X1, Z0, Z1, RX0, RX1 } = this.k;
    for (const h of homes) if (h.shop >= 0) this.shop(r, h); else this.dwelling(r, h);
    // back gardens, and rows of roofs into the haze
    const lo = ox ? Z0 + 1 : RX0 - 46, hi = ox ? Z1 - 1 : RX1 + 46, W = mix(I('#a97c52'), HAZE, 0.12); for (let u = lo; u < hi; u += 5.5) this.panel(at(u, 0, 8.2), at(u, 0, 19), 1.5, W); this.panel(at(lo, 0, 19), at(hi, 0, 19), 1.5, W);
    const wide = ox ? [Z0 - ROAD - 4, Z1 + ROAD + 4] : [RX0 - 80, RX1 + 80];
    for (const [d, k] of [[27, 1], [44, 2], [62, 3], [84, 4], [104, 5]]) for (let u = wide[0]; u < wide[1]; ) { const w = 5 + 5 * hash2(Math.round(u), k); if (hash2(Math.round(u), k + 7) < 0.88) this.distant(r, u, w - 0.15, d, Math.round(u) * 7 + k, 0.16 + 0.11 * k); u += w; }
    for (let u = lo + 2, k = 0; u < hi; u += 6.5, k++) if (hash2(k, 33 + ox + oz) < 0.75) { const c = at(u + 3 * hash2(k, 31), 0, 12 + 5 * hash2(k, 32)); this.tree(c[0], c[2], k + 40, 0.8 + 0.3 * hash2(k, 34), 0.12); }
    for (let u = wide[0], k = 0; u < wide[1]; u += 8.5, k++) for (const d of [38, 56, 76]) if (hash2(k, d) < 0.6) { const c = at(u + 5 * hash2(k, d + 1), 0, d + 3 * hash2(k, d + 2)); this.tree(c[0], c[2], k + d, 0.9 + 0.3 * hash2(k, d + 3), 0.16 + d * 0.005); }
    void spans; this.verge(r, ox, oz, true); void X0; void X1;
  }
  /** trees in the pavement with lamps between them */
  private verge(r: ReturnType<Town['row']>, ox: number, oz: number, trees: boolean) {
    const { X0, X1, Z0, Z1, RX0, RX1 } = this.k, o = ox + oz, P = -GARDEN - FAR_PAVE; let k = Math.round(o * 5 + ox * 3 + 20);
    for (let u = (ox ? Z0 : RX0 - 40) + 4; u < (ox ? Z1 : RX1 + 40) - 2; u += 6.6, k++) {
      if (!ox && ((u > RX0 - 1.5 && u < X0 + 2) || (u > X1 - 2 && u < RX1 + 1.5))) continue; if (k % 2) this.lamp(r.at(u, 0, P + 0.45), r.at(u, 0, P - 1.1)); else if (trees) { const c = r.at(u, 0, P + 0.85); this.pit(c[0], c[2]); this.tree(c[0], c[2], k, 0.95 + 0.25 * hash2(k, 71 + o), 0); }
    }
  }
  private bricks(b: Flat, x0: number, y0: number, w: number, h: number, C: number, seed: number, haze = 0) {
    const m = mix(C, I('#f2dcc4'), 0.26), T = [dim(C, 0.9), C, C, C, dim(C, 1.09)]; for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const r = y >> 2, q = x + (r & 1 ? 4 : 0); b.dot(x, y, (y & 3) === 3 || (q & 7) === 7 ? m : T[Math.floor(noise((q >> 3) + seed * 13, r) * 5)]); }
    return haze ? b.each((c) => mix(c, HAZE, haze)) : b;
  }
  private plaster(b: Flat, x0: number, y0: number, w: number, h: number, C: number) { const D = dim(C, 0.96); for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) b.dot(x, y, noise(x >> 2, y >> 1) > 0.9 ? D : C); }
  /** a sash window: frame, sill, lintel, two panes that slide */
  private sash(b: Flat, x: number, y: number, w: number, h: number, seed: number, stone = true, bars = 1) {
    const lit = hash2(seed, 77) < 0.55 ? 1 : 0, cur = L('#f1e3c4', '#e9b7a4', '#b9d3df', '#fff7e2', '#d8cfe8')[Math.floor(hash2(seed, 5) * 5)], half = h >> 1;
    if (stone) { b.rect(x - 3, y + h, w + 6, 6, STONE); b.rect(x - 3, y + h, w + 6, 1, STONE2); } b.rect(x - 3, y - 4, w + 6, 3, STONE); b.rect(x - 3, y - 5, w + 6, 1, I('#6b5444'));
    b.rect(x, y - 1, w, h + 1, WHITE); for (const [y0, k] of [[y + 1, half - 2], [y + half + 1, h - half - 3]]) { b.rect(x + 2, y0, w - 4, k, GLASS, lit); b.rect(x + 2, y0 + k - 2, w - 4, 2, DEEP, lit); for (let j = 0; j < k - 2; j++) for (let i = 0; i < 4; i++) b.dot(x + 5 + i + ((j * 3) >> 2), y0 + j, GLASS2, lit); }
    for (let j = 1; j < h - 2; j++) { if (j >= half - 1 && j <= half) continue; const s = j > half ? 4 : 5 + ((h - j) >> 4); b.rect(x + 2, y + j, s, 1, cur, lit); b.rect(x + w - 2 - s, y + j, s, 1, cur, lit); b.dot(x + 1 + s, y + j, dim(cur, 0.82), lit); }
    for (let i = 1; i <= bars; i++) b.rect(x + Math.round((w * i) / (bars + 1)), y, 1, h - 1, WHITE);
  }
  private front(h: Home, rev: boolean) {
    return this.once(`h${h.id}`, () => {
      const W = Math.round(h.w * HX), n = h.id, painted = hash2(n, 101) < 0.3, three = this.floors(n) === 3, H = Math.round(this.tallness(n) * VY), b = new Flat(W, H), C = this.skin(n), G = 87, mir = (n % 2 === 0) !== rev, X = (t: number, w: number) => (mir ? Math.round(t * W) : W - Math.round(t * W) - w);
      if (painted) this.plaster(b, 0, 0, W, H, C); else this.bricks(b, 0, 0, W, H, C, n);
      b.rect(0, 0, W, 10, painted ? dim(C, 0.72) : STONE2); b.rect(0, 10, W, 1, painted ? dim(C, 0.9) : STONE); b.rect(0, G - 2, W, 4, STONE); b.rect(0, G - 3, W, 1, STONE2);
      b.rect(0, H - 8, W, 8, STONE); b.rect(0, H - 9, W, 1, STONE2); b.rect(0, H - 11, W, 2, dim(C, 0.7)); for (let i = 3; i < W; i += 9) b.rect(i, H - 7, 3, 4, STONE2);
      const D = DOORS[Math.floor(hash2(n, 8) * 8)], dw = 25, dx = X(0.09, dw), y = 11; // the way in
      b.rect(dx - 5, y, dw + 10, 76, STONE); b.rect(dx - 7, y + 73, dw + 14, 5, STONE); b.rect(dx - 7, y + 72, dw + 14, 1, STONE2); b.rect(dx, y, dw, 70, I('#3a2c26')); b.rect(dx + 1, y, dw - 2, 56, D); b.rect(dx + 2, y + 59, dw - 4, 9, I('#ffe09a'), 1); b.rect(dx + 12, y + 59, 1, 9, WHITE);
      for (const i of [4, 14]) for (const [j, k] of [[5, 18], [28, 24]]) { b.rect(dx + i, y + j, 7, k, dim(D, 0.78)); b.rect(dx + i + 1, y + j, 6, k - 1, dim(D, 1.08)); } b.rect(dx + (mir ? dw - 6 : 4), y + 26, 2, 2, I('#ffd75a')); b.rect(dx + 9, y + 25, 7, 2, I('#ffd75a')); b.rect(dx - 9 - (mir ? 0 : -dw - 14), y + 42, 5, 6, IRON); b.rect(dx - 8 - (mir ? 0 : -dw - 14), y + 43, 3, 4, I('#ffe09a'), 1);
      if (!this.bay(n)) this.sash(b, X(0.45, 52), 31, 52, 46, n * 3, true, 2);
      for (let f = 1; f < (three ? 3 : 2); f++) { const y0 = G * f + 21; this.sash(b, X(0.1, 28), y0, 28, 43, n * 3 + f, true); this.sash(b, X(0.5, 40), y0, 40, 43, n * 3 + f + 9, true); if (f === 1 && hash2(n, 12) < 0.35) { const wx = X(0.5, 40); b.rect(wx - 2, y0 - 2, 44, 5, I('#8a5a36')); for (let i = 0; i < 40; i++) { const q = noise(i, n); b.dot(wx + i, y0 + 3, LEAF[1]); if (q > 0.25) b.dot(wx + i, y0 + 4, LEAF[2]); if (q > 0.6) b.rect(wx + i, y0 + 5, 2, 2, L('#ff5a5a', '#ffd84d', '#ff8ad0', '#ffffff')[(i + n) & 3]); } } }
      b.rect(mir ? W - 3 : 1, 10, 2, H - 20, IRON2); // the drainpipe
      return b;
    });
  }
  private floors(n: number) { return hash2(n, 102) < 0.16 ? 3 : 2; }
  private tallness(n: number) { return this.floors(n) === 3 ? 8.6 : 5.95 + (Math.floor(n / 4) % 3) * 0.16; }
  private skin(n: number) { return hash2(n, 101) < 0.3 ? RENDERS[Math.floor(hash2(n, 103) * 6)] : BRICKS[Math.floor(n / 4) % 5]; }
  private bay(n: number) { return hash2(n, 104) < 0.42; }

  private dwelling(r: ReturnType<Town['row']>, h: Home) {
    const { at, k, e } = r, { u, w, id: n } = h, u1 = u + w, H = this.tallness(n), D = 8, rise = 2.64, flip = n % 2 === 0, X = (t: number) => (flip ? u + t * w : u1 - t * w), C = this.skin(n), painted = hash2(n, 101) < 0.3, clay = hash2(n, 105) < 0.35, dc = X(0.185), F = GARDEN;
    // front garden: a path, a low wall with a gap for the gate, and whatever they've planted
    this.add([at(u, 0, -F), at(u1, 0, 0)], 30, (P) => { P.quad(at(dc - 0.5, 0.004, -F), at(dc + 0.5, 0.004, -F), at(dc + 0.5, 0.004, -0.4), at(dc - 0.5, 0.004, -0.4), (_u, v) => (this.sky === 'snow' && mod(v * 9, 1) > 0.7 ? SNOW[1] : mod(v * 7, 1) < 0.1 ? PAVING[2] : I('#d9b48c')), OUT); this.shadow(P, at, u, u1, -0.7, 0); }, true);
    this.add([at(u, 0, -F), at(u1, 1, 0)], 34, (P) => {
      const B = BRICKS[Math.floor(n / 4) % 5], bx = (a: number, b: number, y0: number, y1: number, d0: number, d1: number, c: number) => { const p = at(a, y0, d0), q = at(b, y1, d1); this.brick(P, Math.min(p[0], q[0]), y0, Math.min(p[2], q[2]), Math.max(p[0], q[0]), y1, Math.max(p[2], q[2]), c); };
      for (const [a, b] of [[u + 0.04, dc - 0.6], [dc + 0.6, u1 - 0.04]]) if (b - a > 0.3) { bx(a, b, 0, 0.5, -F, -F + 0.2, B); bx(a, b, 0.5, 0.58, -F - 0.04, -F + 0.24, STONE); }
      const a = flip ? dc + 1.1 : u + 0.4, b = flip ? u1 - 0.4 : dc - 1.1; if (hash2(n, 4) < 0.55) this.hedge(P, (q, d) => { const c = at(q, 0, d); return [c[0], c[2]]; }, a, b, -F + 0.28, -F + 0.85, 0.75 + 0.35 * hash2(n, 9), n); else for (let i = 0; i < 4; i++) { const c = at(a + (b - a) * ((i + 0.5) / 4), 0, -F + 0.7 + 1.4 * hash2(i, n)), q = P.px(c[0], 0, c[2]); this.bush(P, q.x, q.y - 6, q.d + 0.2, 6 + 5 * hash2(n, i + 9), n + i, i & 1); }
      if (hash2(n, 6) < 0.6) for (let i = 0; i < 2; i++) { const c = flip ? dc + 0.95 : dc - 0.95, d = -0.75 - i * 0.72, W = L('#2f8a56', '#39424e', '#2f6fb0', '#8a5a36')[(n + i) & 3]; bx(c - 0.26, c + 0.26, 0.06, 0.92, d - 0.26, d + 0.26, W); bx(c - 0.3, c + 0.3, 0.92, 1.02, d - 0.3, d + 0.3, dim(W, 1.2)); }
      bx(dc - 0.72, dc + 0.72, 0, 0.34, -0.55, 0, STONE); bx(dc - 0.72, dc + 0.72, 0, 0.18, -0.95, -0.55, STONE);
    });
    this.add([at(u, 0, -0.8), at(u1, 0, D), at(u, H + rise + 2, D), at(u1, H + rise + 2, -0.3)], 8, (P) => {
      P.hang(this.front(h, r.rev), at(u, 0, 0), at(u1, 0, 0), OUT, 0, k); this.end(P, r, u, u1, H, rise, D, C, painted, n);
      if (this.bay(n)) { // a bay window
        const a = Math.min(X(0.43), X(0.88)), b = Math.max(X(0.43), X(0.88)), d = -0.7, W = Math.round((b - a) * HX), y1 = 80, art = (q: number, wd: number) => this.once(`b${n}|${q}`, () => { const f = new Flat(wd, y1); if (painted) this.plaster(f, 0, 0, wd, 28, C); else this.bricks(f, 0, 0, wd, 28, C, n + 3); f.rect(0, 0, wd, 10, painted ? dim(C, 0.72) : STONE2); this.sash(f, 1, 31, wd - 2, 42, n * 3 + q, false, q ? 0 : 2); f.rect(0, 73, wd, 7, STONE); f.rect(0, 73, wd, 1, STONE2); return f; });
        P.hang(art(0, W), at(a, 0, d), at(b, 0, d), OUT, 0.01, k); for (const [c, s] of [[a, -1], [b, 1]]) if (this.sees(at, c, s)) P.hang(art(1, 17), at(c, 0, d), at(c, 0, 0), OUT, 0.01, e);
        P.quad(at(a - 0.08, 2.72, d - 0.1), at(b + 0.08, 2.72, d - 0.1), at(b + 0.08, 3.25, 0), at(a - 0.08, 3.25, 0), this.tiles(clay ? CLAY : SLATE, 0), OUT, 0.01);
      }
      this.roof(P, at, u, u1, H, rise, D, clay ? CLAY : SLATE, k, 0); const m = D / 2;
      if (hash2(n, 106) < 0.4) { const c = X(0.62), y = (d: number) => H + (rise * (d + 0.3)) / (m + 0.3); P.quad(at(c - 0.55, y(1.3) + 0.06, 1.3), at(c + 0.55, y(1.3) + 0.06, 1.3), at(c + 0.55, y(2.5) + 0.06, 2.5), at(c - 0.55, y(2.5) + 0.06, 2.5), (a, b) => (a < 0.12 || a > 0.88 || b < 0.1 || b > 0.9 ? IRON2 : a + b < 0.8 ? GLASS2 : GLASS), OUT, 0.03); }
      this.stack(P, at, u + 0.05, H + rise, m, C, 0);
    });
  }
  /** can you see the end of the row that faces along the street this way? */
  private sees(at: At, _u: number, s: number) { const a = at(0, 0, 0), b = at(s, 0, 0); return turnA(this.turn, b[0] - a[0], b[2] - a[2]) + turnB(this.turn, b[0] - a[0], b[2] - a[2]) > 0; }
  /** the wall at the end of a house, up to the slope of the roof */
  private end(P: Painter, r: ReturnType<Town['row']>, u0: number, u1: number, H: number, rise: number, D: number, C: number, painted: boolean, n: number, haze = 0) {
    for (const [u, s] of [[u0, -1], [u1, 1]]) if (this.sees(r.at, u, s)) P.hang(this.once(`e${C}|${painted}|${H.toFixed(1)}|${D}|${haze}`, () => { const W = Math.round(D * HX), T = Math.round((H + rise) * VY), b = new Flat(W, T); if (painted) this.plaster(b, 0, 0, W, T, C); else this.bricks(b, 0, 0, W, T, C, n); b.rect(0, 0, W, 10, painted ? dim(C, 0.72) : STONE2); const win = Math.round(H * VY) - 60; if (!haze) this.sash(b, (W >> 1) - 12, win, 24, 40, 1, true); for (let x = 0; x < W; x++) { const top = Math.round((H + rise * (1 - Math.abs((x + 0.5) / W - 0.5) * 2)) * VY); for (let y = top; y < T; y++) b.c[y * W + x] = 0; for (let y = top - 5; y < top; y++) b.dot(x, y, y > top - 2 ? STONE2 : WHITE); } return haze ? b.each((c) => mix(c, HAZE, haze)) : b; }), r.at(u, 0, 0), r.at(u, 0, D), OUT, 0, r.e);
  }
  private tiles(C: number, haze: number) {
    const s = this.sky, R = [dim(C, 0.78), C, dim(C, 1.08), dim(C, 0.94)].map((c) => (haze ? mix(c, HAZE, haze) : c)), S = haze ? SNOW.map((c) => mix(c, HAZE, haze * 0.6)) : SNOW, k = s === 'wet' ? 0.84 : 1;
    return (_u: number, v: number, _i: number, x: number, y: number) => { const row = mod(y + (this.sl > 0 ? -(x >> 1) : x >> 1), 5), q = noise((x >> 3) + 3, Math.floor((y - (this.sl * x) / 2) / 5)); if (s === 'snow') return v < 0.04 ? S[2] : noise(x >> 3, y >> 2) > 0.94 ? S[2] : row === 0 && q > 0.7 ? S[2] : v > 0.6 ? S[0] : S[1]; const c = row === 0 ? R[0] : (x + (Math.floor(y / 5) & 1) * 4) % 8 === 0 && row < 3 ? R[0] : q > 0.75 ? R[2] : q < 0.2 ? R[3] : R[1]; return s === 'frost' && q > 0.4 && row > 1 ? mix(c, S[1], 0.45) : k === 1 ? c : dim(c, k); };
  }
  private sl = 1;
  private roof(P: Painter, at: At, u0: number, u1: number, H: number, rise: number, D: number, C: number, k: number, haze: number) {
    const m = D / 2, a = P.px(...at(u0, H, 0)), b = P.px(...at(u1, H, 0)); this.sl = (b.y - a.y) / (b.x - a.x) > 0 ? 1 : -1; const T = this.tiles(k < 1 ? dim(C, 0.9) : C, haze), W = haze ? mix(WHITE, HAZE, haze) : WHITE;
    P.quad(at(u0, H, D + 0.3), at(u1, H, D + 0.3), at(u1, H + rise, m), at(u0, H + rise, m), T, OUT); P.quad(at(u0, H, -0.3), at(u1, H, -0.3), at(u1, H + rise, m), at(u0, H + rise, m), T, OUT, 0.004);
    P.line(at(u0, H - 0.02, -0.3), at(u1, H - 0.02, -0.3), haze ? mix(IRON2, HAZE, haze) : IRON2, 2, 0.03, 0, OUT); P.line(at(u0, H + rise, m), at(u1, H + rise, m), this.sky === 'snow' ? SNOW[0] : haze ? mix(dim(C, 1.25), HAZE, haze) : dim(C, 1.25), 2, 0.04, haze ? 0 : dim(C, 0.7), OUT); void W;
  }
  private stack(P: Painter, at: At, u: number, y: number, m: number, C: number, haze: number) {
    const H = (c: number) => (haze ? mix(c, HAZE, haze) : c), bx = (a: number, b: number, y0: number, y1: number, d0: number, d1: number, c: number) => { const p = at(a, y0, d0), q = at(b, y1, d1); this.brick(P, Math.min(p[0], q[0]), y0, Math.min(p[2], q[2]), Math.max(p[0], q[0]), y1, Math.max(p[2], q[2]), H(c)); };
    const B = C === RENDERS[0] || RENDERS.includes(C) ? BRICKS[0] : C; bx(u, u + 0.6, y - 1.1, y + 0.85, m - 1.5, m - 0.3, B); bx(u - 0.06, u + 0.66, y + 0.85, y + 1, m - 1.56, m - 0.24, STONE2); if (haze < 0.3) for (const d of [-1.3, -0.9, -0.55]) bx(u + 0.18, u + 0.42, y + 1, y + 1.4, m + d - 0.1, m + d + 0.14, I('#c9693f'));
  }
  private shop(r: ReturnType<Town['row']>, h: Home) {
    const { at, k } = r, { u, w, id: n } = h, u1 = u + w, H = 7.3 + (n % 3) * 0.5, D = 8, [name, bg, fg] = SHOPS[h.shop % SHOPS.length], A = I(bg), B = I(fg), C = hash2(n, 7) < 0.5 ? BRICKS[Math.floor(hash2(n, 8) * 5)] : RENDERS[Math.floor(hash2(n, 9) * 6)], painted = RENDERS.includes(C), F = GARDEN;
    this.add([at(u, 0, -F), at(u1, 0, 0)], 4, (P) => { const p = at(u, 0, -F), q = at(u1, 0, 0); P.quad([p[0], 0.003, p[2]], [q[0], 0.003, p[2]], [q[0], 0.003, q[2]], [p[0], 0.003, q[2]], (a, b) => { const X = p[0] + (q[0] - p[0]) * a, Z = p[2] + (q[2] - p[2]) * b, u = mod(X, 1.2) < 0.06 || mod(Z, 0.8) < 0.06, f = this.sky === 'snow' ? (u ? SNOW[2] : SNOW[1]) : u ? PAVING[2] : PAVING[0]; return this.sky === 'wet' ? dim(f, 0.8) : f; }, OUT); this.shadow(P, at, u, u1, -1.2, 0); }, true);
    this.add([at(u, 0, -1.6), at(u1, 0, D), at(u, H + 4.6, D), at(u1, H + 4.6, -0.3)], 8, (P) => {
      P.hang(this.once(`s${n}`, () => {
        const W = Math.round(w * HX), T = Math.round(H * VY), b = new Flat(W, T), G = 103; if (painted) this.plaster(b, 0, 0, W, T, C); else this.bricks(b, 0, 0, W, T, C, n);
        // shopfront: panelled below the glass, the door in the middle, a painted board with the name
        b.rect(0, 0, W, G, A); b.rect(0, 0, W, 4, STONE2); const dx = Math.round(W * 0.42), dw = 26; for (const [a, z] of [[5, dx - 3], [dx + dw + 3, W - 5]]) { b.rect(a, 6, z - a, 14, dim(A, 1.25)); b.rect(a + 2, 8, z - a - 4, 10, A); b.rect(a, 22, z - a, 56, dim(A, 1.35)); b.rect(a + 2, 24, z - a - 4, 52, I('#6f95ac'), 1); this.goods(b, a + 2, 24, z - a - 4, 52, h.shop); for (let j = 0; j < 40; j++) for (let i = 0; i < 6; i++) b.dot(a + 8 + i + ((j * 2) / 3 | 0), 33 + j, GLASS2, 1); b.rect((a + z) >> 1, 22, 2, 56, dim(A, 1.35)); }
        b.rect(dx, 4, dw, 74, dim(A, 1.35)); b.rect(dx + 3, 14, dw - 6, 61, I('#86aabf'), 1); b.rect(dx + 3, 14, dw - 6, 1, WHITE); b.rect(dx + dw - 6, 38, 2, 9, I('#ffd75a')); b.rect(dx + 7, 52, 12, 6, WHITE); b.rect(dx + 8, 53, 10, 4, I('#d8352a'));
        b.rect(0, 80, W, 19, A); b.rect(0, 80, W, 1, dim(A, 0.7)); b.rect(0, 98, W, 4, STONE); b.rect(0, 79, W, 1, dim(A, 1.4)); b.say(name, W / 2, 89, B); for (const x of [0, W - 4]) { b.rect(x, 0, 4, 98, dim(A, 1.25)); b.rect(x, 92, 4, 10, STONE); }
        const q = Math.max(2, Math.round(w / 2.2)); for (let i = 0; i < q; i++) this.sash(b, Math.round(((i + 0.5) * W) / q) - 13, G + 27, 26, 50, n * 5 + i, true); b.rect(0, T - 9, W, 9, STONE); b.rect(0, T - 10, W, 1, STONE2); b.rect(0, T - 12, W, 2, dim(C, 0.7)); return b;
      }), at(u, 0, 0), at(u1, 0, 0), OUT, 0, k);
      this.end(P, r, u, u1, H, 2.4, D, C, painted, n); this.roof(P, at, u, u1, H, 2.4, D, SLATE, k, 0); this.stack(P, at, u + 0.05, H + 2.4, D / 2, C, 0);
      // a striped awning out over the pavement
      const e = 1.25, y0 = 2.68, y1 = 2.16, st = (q: number) => (Math.floor(q * w * 2.1) & 1 ? WHITE : A); P.quad(at(u + 0.1, y1, -e), at(u1 - 0.1, y1, -e), at(u1 - 0.1, y0, 0), at(u + 0.1, y0, 0), (a, v) => (this.sky === 'snow' && v > 0.45 ? SNOW[1] : dim(st(a), v > 0.9 ? 0.86 : k)), OUT, 0.02);
      P.quad(at(u + 0.1, y1 - 0.26, -e), at(u1 - 0.1, y1 - 0.26, -e), at(u1 - 0.1, y1, -e), at(u + 0.1, y1, -e), (a, v) => { const q = mod(a * w * 2.1, 1); return v < 0.42 && (q < 0.2 || q > 0.8) ? 0 : dim(st(a), 0.86 * k); }, OUT, 0.02);
    });
    const c = at(u + w * 0.2, 0, -2.2), c2 = at(u + w * 0.8, 0, -0.6); if (h.shop % 3 === 0) { this.table(c[0], c[2]); const q = at(u + w * 0.72, 0, -2.2); this.table(q[0], q[2]); } else { this.planter(c2[0], c2[2], 0.7); if (h.shop % 3 === 1) for (let i = 0; i < 3; i++) { const q = at(u + w * 0.12 + i * 0.62, 0, -0.5); this.crate(q[0], q[2], i + h.shop); } }
  }
  /** what's in the window */
  private goods(b: Flat, x: number, y: number, w: number, h: number, i: number) {
    const C = L('#e8603c', '#f3c93a', '#5fae5a', '#4d8fd0', '#f6efe0', '#b36bc0', '#e08a4a'); b.rect(x, y + 2, w, 2, I('#d9b48c'), 1); b.rect(x, y + (h >> 1), w, 2, I('#d9b48c'), 1);
    for (const y0 of [y + 4, y + (h >> 1) + 2]) for (let q = x + 2, j = 0; q < x + w - 5; j++) { const s = 3 + Math.floor(hash2(q, i + y0) * 5), t = 5 + Math.floor(hash2(q + 3, i) * 10); b.rect(q, y0, s, t, C[Math.floor(hash2(j * 3 + i, y0) * 7)], 1); b.rect(q, y0 + t - 1, s, 1, WHITE, 1); q += s + 2; }
  }
  private distant(r: ReturnType<Town['row']>, u: number, w: number, d: number, seed: number, haze: number) {
    const H = 5.6 + hash2(seed, 1) * 3.2, D = 7.5, rise = 2.3, at: At = (a, y, b) => r.at(a, y, d + b), C = hash2(seed, 2) < 0.3 ? RENDERS[Math.floor(hash2(seed, 3) * 6)] : BRICKS[Math.floor(hash2(seed, 3) * 5)], painted = RENDERS.includes(C), R = hash2(seed, 4) < 0.35 ? CLAY : SLATE, u1 = u + w;
    this.add([at(u, 0, 0), at(u1, 0, D), at(u, H + rise + 1.4, D), at(u1, H + rise + 1.4, -0.3)], 6, (P) => {
      P.hang(this.once(`d${seed}`, () => { const W = Math.round(w * HX), T = Math.round(H * VY), b = new Flat(W, T); if (painted) this.plaster(b, 0, 0, W, T, C); else this.bricks(b, 0, 0, W, T, C, seed); for (let y = 26; y + 41 < T; y += 79) for (const q of [0.28, 0.72]) this.sash(b, Math.round(q * W) - 14, y, 28, 40, seed + y, true); b.rect(0, T - 7, W, 7, STONE); return b.each((c) => mix(c, HAZE, haze)); }), at(u, 0, 0), at(u1, 0, 0), OUT, 0, r.k);
      this.end(P, { ...r, at }, u, u1, H, rise, D, C, painted, seed, haze); this.roof(P, at, u, u1, H, rise, D, R, r.k, haze); this.stack(P, at, u + 0.05, H + rise, D / 2, C, haze);
    });
  }

  // ------------------------------------------------------------ the near side: hedges, beds, benches and a few trees
  private park(ox: number, oz: number) {
    const r = this.row(ox, oz), { at, spans } = r, F = GARDEN, flo = L('#ff5a5a', '#ffd84d', '#ffffff', '#ff8ad0', '#b48aff');
    spans.forEach(([a, b], si) => {
      const n = Math.max(0, Math.ceil((b - 5 - a - 6) / 13)); let from = a + 0.3; for (let q = 0; q <= n; q++) { const to = q < n ? a + 6 + q * 13 - 1.1 : b - 0.3, f = from; if (to - f > 0.6) this.add([at(f, 0, -F), at(to, 0, -F + 0.8)], 32, (P) => this.hedge(P, (u, d) => { const c = at(u, 0, d); return [c[0], c[2]]; }, f, to, -F + 0.1, -F + 0.72, 0.72, q + si * 7)); from = to + 2.2; }
      for (let u = a + 12.5, q = 0; u < b - 4; u += 13, q++) {
        this.add([at(u - 2, 0, 0), at(u + 2, 0, 1.7)], 26, (P) => { if (this.sky === 'snow') return; for (let j = 0; j < 4; j++) for (let k = 0; k < 13; k++) {
          const c = at(u - 1.8 + k * 0.3 + noise(k, j + q * 9) * 0.12, 0, 0.25 + j * 0.4 + noise(j + 5, k + q) * 0.12), p = P.px(c[0], 0, c[2]), X = Math.round(p.x), Y = Math.round(p.y), C = flo[(j + q + si) % 5], M = C === flo[1] ? I('#c8602a') : I('#ffd24a'), t = noise(k + q, j) > 0.5 ? 1 : 0;
          for (const [a, b, G] of [[-1, 0, LEAF[3]], [0, 0, LEAF[0]], [1, 0, LEAF[3]], [-1, -1, LEAF[1]], [0, -1, LEAF[0]], [1, -1, LEAF[1]], [0, -2, LEAF[1]]] as const) P.dot(X + a, Y + b, p.d + 0.06, G, OUT); for (const [a, b] of [[0, -5], [-1, -4], [1, -4], [0, -3]]) P.dot(X + a, Y + b - t, p.d + 0.09, C, OUT); P.dot(X, Y - 4 - t, p.d + 0.1, M, OUT);
        } });
        const c = at(u + 6.5, 0, 5.9); if (u + 6.5 < b - 2) this.seat(c[0], c[2], ox ? 1 : 0);
      }
      for (let u = a + 3, k = 0; u < b - 2; u += 4.4, k++) for (const d of [10, 17, 23, 31, 40, 50, 62, 76]) if (hash2(k + si * 9, d) < 0.36) { const c = at(u + 2.6 * hash2(k, d + 1), 0, d + 4 * hash2(k, d + 2)); this.tree(c[0], c[2], k * 3 + d, 0.85 + 0.4 * hash2(k, d + 3), 0); }
    });
    if (ox) { const { RX0, RX1, Z1 } = this.k; void RX0; void RX1; void Z1; } this.verge(r, ox, oz, false);
  }

  // ------------------------------------------------------------ small things
  private shadow(P: Painter, at: At, u0: number, u1: number, d0: number, d1: number) { P.quad(at(u0, 0.006, d0), at(u1, 0.006, d0), at(u1, 0.006, d1), at(u0, 0.006, d1), (_u, _v, i) => dim(P.c[i], 0.84), OUT, 0.004); }
  /** a clipped hedge from one end to the other */
  private hedge(P: Painter, at: (u: number, d: number) => [number, number], a: number, b: number, d0: number, d1: number, h: number, seed: number) {
    if (b - a < 0.3) return; const s = this.sky, leaf = (lift: number) => (_u: number, _v: number, _i: number, x: number, y: number) => { const X = x - P.ox, Y = y - P.oy, n = noise((X + (Y >> 1 & 1)) >> 1, (Y >> 1) + seed), m = noise(X >> 3, Y >> 2) - 0.5, q = n + m * 0.5 + lift; return q > 0.86 ? LEAF[2] : q > 0.42 ? LEAF[1] : q > 0.12 ? LEAF[0] : LEAF[3]; };
    const white = (_u: number, _v: number, _i: number, x: number, y: number) => (noise((x - P.ox) >> 1, (y - P.oy) >> 1) > 0.88 ? LEAF[1] : noise((x - P.ox) >> 2, (y - P.oy) >> 1) > 0.6 ? SNOW[1] : SNOW[0]), q: V[] = [[a, d0], [b, d0], [b, d1], [a, d1]].map(([u, d]) => { const c = at(u, d); return [c[0], 0, c[1]] as V; }), up = (v: V, y: number): V => [v[0], y, v[2]], cx = (q[0][0] + q[2][0]) / 2, cz = (q[0][2] + q[2][2]) / 2;
    P.quad(up(q[0], h), up(q[1], h), up(q[2], h), up(q[3], h), s === 'snow' ? white : leaf(s === 'frost' ? 0.5 : 0.34), OUT);
    for (let i = 0; i < 4; i++) { const m = q[i], n = q[(i + 1) % 4], nx = Math.sign((m[0] + n[0]) / 2 - cx), nz = Math.sign((m[2] + n[2]) / 2 - cz), ex = Math.abs(m[0] - n[0]) < 0.01 ? nx : 0, ez = Math.abs(m[2] - n[2]) < 0.01 ? nz : 0, A = turnA(this.turn, ex, ez), B = turnB(this.turn, ex, ez); if (A + B > 0) P.quad(m, n, up(n, h), up(m, h), leaf(A > 0 ? -0.22 : 0), OUT); }
    // so the top isn't ruled straight
    for (let u = a + 0.15; u < b; u += 0.31) { const k = hash2(Math.round(u * 10), seed); if (k < 0.45) continue; const c = at(u, d0 + (d1 - d0) * hash2(seed, Math.round(u * 7))), p = P.px(c[0], h, c[1]), X = Math.round(p.x), Y = Math.round(p.y), C = s === 'snow' ? SNOW[0] : LEAF[k > 0.75 ? 2 : 1]; for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, -1], [1, -1], [2, 0]]) P.dot(X + i, Y + j, p.d + 0.03, C, OUT); }
  }
  /** a round of leaves */
  private bush(P: Painter, x: number, y: number, z: number, r: number, seed: number, flower = 0, haze = 0, dark = 0) {
    const s = this.sky, F = L('#ff7a9a', '#ffe14d', '#ffffff', '#c79aff')[seed & 3], H = (c: number) => (haze ? mix(c, HAZE, haze) : c), G = LEAF.map(H), S = SNOW.map(H), R = Math.ceil(r + 1.5), X = Math.round(x), Y = Math.round(y);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const w = r + (noise(Math.floor(Math.atan2(j, i) * 3.2) + seed * 9, seed) - 0.5) * 2.6, e = Math.hypot(i, j * 1.06); if (e > w + 0.8) continue;
      const lit = (-i * 0.62 - j * 0.86) / r + (noise((i >> 1) + seed * 31, (j >> 1) + 7) - 0.5) * 0.85 - dark, top = -j / r; let c = e > w ? G[4] : lit > 0.66 ? G[2] : lit > 0.02 ? G[1] : lit > -0.62 ? G[0] : G[3];
      if (e <= w) { if (s === 'snow' && top + (noise(i + seed, j >> 1) - 0.5) * 0.5 > 0.3) c = top > 0.62 ? S[0] : S[1]; else if (s === 'frost' && lit > 0.35) c = mix(c, S[1], 0.55); else if (flower && noise(i + seed * 5, j) > 0.93) c = H(F); }
      P.dot(X + i, Y + j, z + (Math.sqrt(Math.max(0, w * w - e * e)) / 34) * 0.8 - j * 0.004, c, OUT);
    }
  }
  private tree(x: number, z: number, seed: number, k: number, haze: number) {
    this.add([[x, 0, z]], 34, (P) => { const p = P.px(x + 0.3, 0, z + 0.1), X = Math.round(p.x), Y = Math.round(p.y), rx = Math.round(24 * k), D = haze ? 0.92 : 0.82; for (let j = -(rx >> 1); j <= rx >> 1; j++) for (let i = -rx; i <= rx; i++) if (Math.hypot(i, j * 2) < rx) { const a = X + i, b = Y + j; if (a < 0 || b < 0 || a >= P.w || b >= P.h) continue; const q = b * P.w + a; if (p.d + (KD * j) / HY >= P.d[q] - 0.05) P.c[q] = dim(P.c[q], D); } }, true);
    this.add([[x, 0, z], [x, 4.2 * k, z]], 40, (P) => {
      const p = P.px(x, 0, z), X = Math.round(p.x), H = (c: number) => (haze ? mix(c, HAZE, haze) : c), B = L('#3d2716', '#a06d3c', '#7e5230').map(H), t = Math.round(40 * k); for (let j = 0; j < t; j++) { const w = j < 3 ? 4 : 3; for (let i = -w; i <= w; i++) P.dot(X + i, p.y - j, p.d + 0.05, Math.abs(i) === w ? B[0] : i < 0 ? B[1] : B[2], OUT); }
      const sh = seed % 3, BL = sh === 0 ? [[-15, 48, 14], [15, 50, 14], [0, 42, 14], [-9, 66, 14], [11, 69, 13], [1, 82, 12], [0, 60, 15]] : sh === 1 ? [[-12, 46, 13], [12, 47, 13], [0, 56, 16], [-8, 72, 12], [9, 74, 12], [0, 90, 10], [0, 102, 6]] : [[-19, 52, 12], [19, 54, 12], [-6, 46, 13], [8, 47, 13], [-10, 65, 13], [12, 66, 13], [1, 74, 13]];
      BL.forEach(([i, j, r], q) => this.bush(P, X + i * k, p.y - j * k, p.d + 0.1 + j * 0.006 + (q > 4 ? 0.12 : 0), r * k, seed + q * 3, 0, haze, j < 50 ? 0.28 : 0));
    });
  }
  private pit(x: number, z: number) { this.add([[x, 0, z]], 18, (P) => { P.quad([x - 0.6, 0.004, z - 0.6], [x + 0.6, 0.004, z - 0.6], [x + 0.6, 0.004, z + 0.6], [x - 0.6, 0.004, z + 0.6], (u, v) => (u < 0.1 || u > 0.9 || v < 0.1 || v > 0.9 ? KERB : this.sky === 'snow' ? SNOW[1] : SOIL), OUT); }, true); }
  private post(x: number, z: number, h: number) { this.add([[x, 0, z], [x, h, z]], 3, (P) => P.line([x, 0, z], [x, h, z], IRON2, 2, 0.03, 0, OUT)); }
  private lamp(a: V, b: V) {
    const p = this.eye.px(b[0], 0, b[2]); this.lamps.push({ x: p.x, y: p.y }); const m: V = [(a[0] * 0.66 + b[0] * 0.34), 5.75, (a[2] * 0.66 + b[2] * 0.34)];
    this.add([a, [a[0], 5.9, a[2]], [b[0], 5.6, b[2]]], 8, (P) => {
      P.line([a[0], 0, a[2]], [a[0], 0.9, a[2]], IRON, 4, 0.02, 0, OUT); P.line([a[0], 0.9, a[2]], [a[0], 5.4, a[2]], IRON, 2, 0.03, 0, OUT); P.line([a[0], 5.4, a[2]], m, IRON, 2, 0.03, 0, OUT); P.line(m, [b[0], 5.75, b[2]], IRON, 2, 0.03, 0, OUT);
      const q = P.px(b[0], 5.72, b[2]), X = Math.round(q.x), Y = Math.round(q.y); for (let i = -5; i <= 5; i++) { P.dot(X + i, Y - 1, q.d + 0.05, this.sky === 'snow' ? SNOW[0] : IRON2, OUT); P.dot(X + i, Y, q.d + 0.05, IRON, OUT); if (Math.abs(i) < 5) { P.dot(X + i, Y + 1, q.d + 0.05, I('#ffeeb0'), LIT); P.dot(X + i, Y + 2, q.d + 0.05, I('#ffe08a'), LIT); } }
    });
  }
  private panel(a: V, b: V, h: number, C: number) { this.add([a, b, [a[0], h, a[2]], [b[0], h, b[2]]], 3, (P) => P.quad(a, b, [b[0], h, b[2]], [a[0], h, a[2]], (_u, v, _i, x) => (v > 0.94 ? (this.sky === 'snow' ? SNOW[1] : dim(C, 1.15)) : (x & 3) === 0 ? dim(C, 0.8) : C), OUT)); }
  private planter(x: number, z: number, k = 1) { const s = 0.55 * k; this.box(x - s, 0, z - s, x + s, 0.55 * k, z + s, I('#b0774a'), SOIL); this.add([[x, 0.5, z]], 34, (P) => { const p = P.px(x, 0.55 * k, z); this.bush(P, p.x - 6 * k, p.y - 6 * k, p.d + 0.3, 8 * k, 5, 1); this.bush(P, p.x + 7 * k, p.y - 5 * k, p.d + 0.3, 8 * k, 6, 1); this.bush(P, p.x, p.y - 13 * k, p.d + 0.34, 9 * k, 9, 1); }); }
  private crate(x: number, z: number, i: number) { this.box(x - 0.26, 0, z - 0.26, x + 0.26, 0.5, z + 0.26, I('#c99252'), 1); const C = L('#e8503a', '#f3b63a', '#6cc24a', '#f0783a', '#b36bc0')[i % 5]; this.add([[x, 0.5, z]], 14, (P) => { for (let k = 0; k < 12; k++) { const p = P.px(x - 0.2 + 0.4 * hash2(k, i), 0.52, z - 0.2 + 0.4 * hash2(i, k)); P.disc(p.x, p.y, p.d + 0.1, 1.6, [C & 255, (C >> 8) & 255, (C >> 16) & 255], OUT); } }); }
  private table(x: number, z: number) { const W = I('#f2ead8'); this.post(x, z, 0.7); this.add([[x, 0.72, z]], 14, (P) => { const p = P.px(x, 0.72, z); for (let j = -5; j <= 6; j++) for (let i = -10; i <= 10; i++) if (Math.hypot(i, Math.max(0, j - 1) * 2 + Math.min(0, j) * 2) < 10) P.dot(p.x + i, p.y + j, p.d + 0.06, j > 3 ? dim(W, 0.7) : W, OUT); }); for (const s of [-0.7, 0.7]) { this.box(x + s - 0.2, 0.38, z - 0.2, x + s + 0.2, 0.46, z + 0.2, I('#d8433a')); this.post(x + s, z, 0.4); this.box(x + s + Math.sign(s) * 0.16 - 0.03, 0.46, z - 0.2, x + s + Math.sign(s) * 0.16 + 0.03, 0.9, z + 0.2, I('#d8433a')); } }
  private seat(x: number, z: number, along: number) { const W = I('#b98450'), q = (a: number, b: number, y0: number, y1: number, c: number, d: number, C: number) => (along ? this.box(x + c, y0, z + a, x + d, y1, z + b, C) : this.box(x + a, y0, z + c, x + b, y1, z + d, C)); for (const s of [-0.72, 0.66]) q(s, s + 0.07, 0, 0.42, -0.2, 0.2, IRON); q(-0.9, 0.9, 0.42, 0.5, -0.24, 0.24, W); q(-0.9, 0.9, 0.62, 0.92, 0.22, 0.28, W); }
  private pillar(x: number, z: number) { const R = [I('#ff6a52'), I('#e23a2a'), I('#c22a20'), I('#8f1c18')]; this.add([[x, 0, z], [x, 1.7, z]], 12, (P) => { const p = P.px(x, 0, z), X = Math.round(p.x), Y = Math.round(p.y); for (let j = 0; j < 48; j++) { const w = j < 4 ? 8 : j > 45 ? 5 : j > 42 ? 9 : 7; for (let i = -w; i <= w; i++) { const y = Y + Math.round(Math.sqrt(Math.max(0, 1 - (i / (w + 0.5)) ** 2)) * 3) - j; P.dot(X + i, y, p.d + 0.2 + j * 0.016, j < 4 ? IRON : j > 45 && this.sky === 'snow' ? SNOW[0] : (j === 34 || j === 35) && Math.abs(i) < 5 ? IRON : j > 22 && j < 30 && Math.abs(i + 1) < 3 ? WHITE : i < -w + 2 ? R[0] : i < 1 ? R[1] : i < w - 1 ? R[2] : R[3], OUT); } } }); }
  private bin(x: number, z: number) { this.add([[x, 0, z], [x, 1.1, z]], 10, (P) => { const p = P.px(x, 0, z), X = Math.round(p.x), Y = Math.round(p.y); for (let j = 0; j < 30; j++) { const w = j > 24 ? 7 : 6; for (let i = -w; i <= w; i++) P.dot(X + i, Y + Math.round(Math.sqrt(Math.max(0, 1 - (i / (w + 0.5)) ** 2)) * 3) - j, p.d + 0.2 + j * 0.016, j > 27 && this.sky === 'snow' ? SNOW[0] : j > 19 && j < 24 && Math.abs(i) < 4 ? I('#141a22') : j === 24 ? I('#e8b73a') : i < -2 ? IRON2 : IRON, OUT); } }); }
  private bike(x: number, z: number, C: number) { this.add([[x, 0, z - 0.9], [x, 1.1, z + 0.9]], 6, (P) => { const W = (d: number) => { const n = 26; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; P.line([x, 0.34 + Math.sin(a) * 0.33, z + d + Math.cos(a) * 0.33], [x, 0.34 + Math.sin(b) * 0.33, z + d + Math.cos(b) * 0.33], IRON, 1, 0.05, 0, OUT); } }; W(-0.52); W(0.52); const l = (a: number, b: number, c: number, d: number, K = C) => P.line([x, a, z + b], [x, c, z + d], K, 2, 0.06, 0, OUT); l(0.34, -0.52, 0.72, -0.24); l(0.72, -0.24, 0.72, 0.36); l(0.34, 0, 0.72, -0.24); l(0.34, 0, 0.72, 0.36); l(0.34, -0.52, 0.34, 0); l(0.34, 0.52, 0.95, 0.34); l(0.72, -0.24, 0.86, -0.28); l(0.88, -0.4, 0.88, -0.16, IRON); l(0.95, 0.34, 0.98, 0.5, IRON); }); }
  private car(x: number, z: number, rot: number, seed: number) { const k = Math.floor(hash2(seed, 12) * 4), s = carPic(k, facingOf(rot, this.turn), PAINTS[Math.floor(hash2(seed, 13) * PAINTS.length)]); if (s) this.stand(x, z, s, rot % 2 ? 2.1 : 0.9, rot % 2 ? 0.9 : 2.1); }
  /** put a picture down with a soft shadow under it */
  private stand(x: number, z: number, s: Spr, a: number, b: number) {
    this.add([[x - a, 0, z - b], [x + a, 0, z - b], [x - a, 0, z + b], [x + a, 0, z + b]], 4, (P) => P.quad([x - a, 0.006, z - b], [x + a, 0.006, z - b], [x + a, 0.006, z + b], [x - a, 0.006, z + b], (_u, _v, i) => dim(P.c[i], 0.72), OUT, 0.003), true);
    const p = this.eye.px(x, 0, z), q = this.sky === 'snow' ? capped(s) : s; this.things.push({ x0: p.x - s.ax, x1: p.x - s.ax + s.w, y0: p.y - s.ay, y1: p.y - s.ay + s.h, draw: (P) => { const o = P.px(x, 0, z); P.stamp(q, o.x, o.y, o.d, OUT); } });
  }
}

/** which of the four pictures of something to use, for the way it and the view are turned */
export const facingOf = (rot: number, turn: number) => { const f = frontDir(rot), a = turnA(turn, f.x, f.z), b = turnB(turn, f.x, f.z); for (let k = 0; k < 4; k++) { const g = frontDir(k); if (Math.abs(turnA(0, g.x, g.z) - a) < 0.1 && Math.abs(turnB(0, g.x, g.z) - b) < 0.1) return k; } return 0; };

// ---------- the same few cars in more colours
export const PAINTS = L('#e23a2e', '#2f6fd8', '#f0bf2e', '#eceff2', '#3fa86a', '#7fb8dc', '#3a4250', '#e8813a', '#9aa4b0');
const cars = new Map<string, Spr>(), snowed = new Map<Spr, Spr>();
/** the colour each of the pictures was painted in */
const WAS = [[226, 58, 46], [58, 112, 222], [244, 200, 52]];
export function carPic(k: number, turn: number, C: number): Spr | null {
  const key = `${k}|${turn}|${C}`, had = cars.get(key); if (had) return had; const s = pic('car' + k, turn); if (!s) return null; if (!WAS[k]) return s;
  const [r, g, b] = WAS[k], m = Math.max(r, g, b), lo = Math.min(r, g, b), hue = (q: number) => { const R = q & 255, G = (q >> 8) & 255, B = (q >> 16) & 255, a = Math.max(R, G, B), i = Math.min(R, G, B); if (a - i < 46) return -1; const p = [R, G, B].map((v) => (v - i) / (a - i)), w = [r, g, b].map((v) => (v - lo) / (m - lo)); return Math.abs(p[0] - w[0]) + Math.abs(p[1] - w[1]) + Math.abs(p[2] - w[2]) < 0.62 ? a / m : -1; };
  const c = s.c.map((q) => { if (!q) return 0; const l = hue(q); return l < 0 ? q : ink((C & 255) * l, ((C >> 8) & 255) * l, ((C >> 16) & 255) * l); }), out = { ...s, c }; cars.set(key, out); return out;
}
/** snow lying along the top of something */
function capped(s: Spr) { const had = snowed.get(s); if (had) return had; const c = s.c.slice(); for (let x = 0; x < s.w; x++) { let y = 0; while (y < s.h && !s.c[y * s.w + x]) y++; const n = 3 + (noise(x >> 2, 5) > 0.5 ? 1 : 0); for (let k = 0; k < n && y + k < s.h; k++) if (s.c[(y + k) * s.w + x]) c[(y + k) * s.w + x] = SNOW[k < n - 1 ? 0 : 1]; } const out = { ...s, c }; snowed.set(s, out); return out; }

// ------------------------------------------------------------ the map beyond the big picture, a square at a time
const SQ = 384;
export class Outskirts {
  private sq = new Map<string, { k: HTMLCanvasElement; night: HTMLCanvasElement | null; at: number }>(); private P = new Painter(); private n = 0;
  constructor(private town: Town) { this.P.w = this.P.h = SQ; this.P.c = new Uint32Array(SQ * SQ); this.P.d = new Float32Array(SQ * SQ); this.P.id = new Int32Array(SQ * SQ); }
  clear() { this.sq.clear(); }
  /** morning: what night looked like isn't needed until the next one */
  day() { for (const s of this.sq.values()) s.night = null; }
  /** draw whatever of it shows round the edge of the gym's picture; `dark` draws how night changes it instead */
  draw(g: CanvasRenderingContext2D, turn: number, x0: number, y0: number, W: number, H: number, R: { x0: number; y0: number; x1: number; y1: number }, dark = false) {
    let fresh = 0; this.n++; if (dark) { g.save(); g.beginPath(); g.rect(0, 0, W, H); g.rect(R.x0 - x0, R.y0 - y0, R.x1 - R.x0, R.y1 - R.y0); g.clip('evenodd'); } // the gym's own picture brings its own night
    for (let j = Math.floor(y0 / SQ); j * SQ < y0 + H; j++) for (let i = Math.floor(x0 / SQ); i * SQ < x0 + W; i++) {
      const X = i * SQ, Y = j * SQ; if (Math.max(X, x0) >= R.x0 && Math.max(Y, y0) >= R.y0 && Math.min(X + SQ, x0 + W) <= R.x1 && Math.min(Y + SQ, y0 + H) <= R.y1) continue;
      const key = `${i}|${j}`; let s = this.sq.get(key);
      if (!s) { if (fresh > 2 && this.sq.size > 24) { if (dark) continue; g.fillStyle = '#9cc7a4'; g.fillRect(X - x0, Y - y0, SQ, SQ); continue; } fresh++; const P = this.P, k = document.createElement('canvas'); k.width = k.height = SQ; P.turn = turn; P.ox = -X; P.oy = -Y; this.town.paint(P); k.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(P.c.buffer.slice(0) as ArrayBuffer), SQ, SQ), 0, 0); s = { k, night: dark ? after(P, this.town) : null, at: 0 }; this.sq.set(key, s); if (this.sq.size > 60) { let old = '', m = 1e9; for (const [q, v] of this.sq) if (v.at < m && q !== key) { m = v.at; old = q; } this.sq.delete(old); } }
      s.at = this.n; if (dark && !s.night) { if (fresh > 2) continue; fresh++; const P = this.P; P.turn = turn; P.ox = -X; P.oy = -Y; this.town.paint(P); s.night = after(P, this.town); }
      g.drawImage(dark ? s.night! : s.k, X - x0, Y - y0);
    }
    if (dark) g.restore();
  }
}
/** What night does to a picture: lights come on, windows go blue, and it's dark outside except under the lamps. Laid over the top, bit by bit, as the sun goes. */
export function after(P: Painter, town: Town) {
  const k = document.createElement('canvas'), { w, h } = P; k.width = w; k.height = h; const g = k.getContext('2d')!, c = new Uint32Array(w * h), tone = (r: number, a: number, b: number, q: number) => ((Math.round(q * 255) << 24) | (b << 16) | (a << 8) | r) >>> 0, dark = tone(14, 20, 84, 0.54), glow = tone(255, 206, 104, 0.92), pane = tone(22, 32, 88, 0.72), in_ = tone(70, 26, 70, 0.13), edge = tone(60, 44, 70, 0.42), pool = tone(140, 96, 60, 0.3), pool2 = tone(214, 160, 84, 0.26);
  for (let i = 0; i < c.length; i++) { const t = P.id[i]; c[i] = t === LIT ? glow : t === PANE ? pane : t === OUT ? dark : in_; }
  for (const l of town.lamps) { const X = Math.round(l.x + P.ox), Y = Math.round(l.y + P.oy), r = 92; if (X + r < 0 || Y + r < 0 || X - r >= w || Y - r >= h) continue; for (let j = -46; j <= 46; j++) for (let i = -r; i <= r; i++) { const x = X + i, y = Y + j; if (x < 0 || y < 0 || x >= w || y >= h) continue; const o = y * w + x, e = Math.hypot(i, j * 2) / r; if (e < 1 && P.id[o] === OUT && P.d[o] < KD * ((y + 0.5 - P.oy) / HY) + 0.12) { const q = e < 0.38 ? pool2 : e < 0.7 ? pool : edge; if (c[o] === dark || c[o] === edge || (c[o] === pool && q === pool2)) c[o] = q; } } }
  g.putImageData(new ImageData(new Uint8ClampedArray(c.buffer as ArrayBuffer), w, h), 0, 0); return k;
}
