// Everything that stays put, painted once into one big picture: grass, street, floors, walls, climbing
// walls with every route on them, and the furniture. Each pixel also remembers how near it is, so
// people can walk behind things, and what it belongs to, so it can be clicked.
import type { ClimbWall, GameState } from '../sim/types';
import { HOLD_COLORS } from '../content/walls';
import { OBJ_BY_ID } from '../content/objects';
import { entrancePoints, exteriorEdges, isOwned, objWorldRect, plotsW } from '../sim/layout';
import { sampleProfile, frontDir, surfaceNormalLocal } from '../climbing/wallGeometry';
import { wallDirToWorld, wallFrame, wallLocalToWorld, wallNormal, wallPoint } from '../climbing/wallFrame';
import { bagSpots } from '../sim/layout';
import { clearStretches, standing } from '../sim/dressing';
import { wallBrands } from '../sim/sponsors';
import type { Brand } from '../content/brands';
import { autoAnchor, boltAt, ropeAnchor } from '../climbing/anchors';
import { stripNo } from '../climbing/routes';
import { ROOM as ICE, iceBump } from '../climbing/special';
import { V3 } from '../util/math';
import { HX, HY, KD, KY, VY, backX, backZ, dim, hex, ink, turnA, turnB, vivid, type Spr } from './iso';
import { pic } from './pics';

const PAD = 11, HEAD = 480; // metres of street round the plot, and pixels of sky above it
export const TALL = 3, LOW = 0.5, ROOM = 1.45;
type V = [number, number, number];
const noise = (x: number, y: number) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const I = (h: string) => ink(...hex(h));

/** Which of an item's four pictures to use for the way it and the view are turned. */
export const facing = (rot: number, turn: number) => { const f = frontDir(rot), a = turnA(turn, f.x, f.z), b = turnB(turn, f.x, f.z); for (let k = 0; k < 4; k++) { const g = frontDir(k); if (Math.abs(turnA(0, g.x, g.z) - a) < 0.1 && Math.abs(turnB(0, g.x, g.z) - b) < 0.1) return k; } return 0; };

// ---------- floors: a pattern for each kind of room, in metres
const mod = (a: number, n: number) => a - Math.floor(a / n) * n;
const G = 0.045;
type Floor = (x: number, z: number) => number;
const tiles = (a: string, b: string, line: string, n = 1): Floor => { const A = I(a), B = I(b), L = I(line); return (x, z) => (mod(x, 1 / n) < G || mod(z, 1 / n) < G ? L : (Math.floor(x * n) + Math.floor(z * n)) & 1 ? A : B); };
const carpet = (a: string, b: string): Floor => { const A = I(a), B = I(b), D = dim(A, 0.93); return (x, z) => { const u = mod(x, 1) - 0.5, v = mod(z, 1) - 0.5; return Math.abs(u) + Math.abs(v) < 0.16 ? B : (Math.floor(x * 24) + Math.floor(z * 24)) & 1 ? A : D; }; };
const planks = (a: string, b: string, line: string): Floor => { const A = I(a), B = I(b), L = I(line); return (x, z) => { const r = Math.floor(z * 3); return mod(z, 1 / 3) < G ? L : mod(x + (r % 3) * 0.7, 2) < G ? L : noise(r, Math.floor((x + (r % 3) * 0.7) / 2)) > 0.5 ? A : B; }; };
const stud: Floor = (() => { const A = I('#e8ecee'), B = I('#dde3e8'), L = I('#c3ccd6'), D = I('#9fb0c4'); return (x, z) => { const u = mod(x + 0.5, 1) - 0.5, v = mod(z + 0.5, 1) - 0.5; return Math.abs(u) + Math.abs(v) < 0.11 ? D : mod(x, 1) < G || mod(z, 1) < G ? L : (Math.floor(x) + Math.floor(z)) & 1 ? A : B; }; })();
const FLOORS: Record<string, Floor> = {
  lobby: stud, reception: carpet('#d8574a', '#f6c453'), changing: tiles('#a9d2ee', '#c4e2f5', '#83b4d8', 2), toilets: tiles('#e9fbff', '#8fd8e6', '#6fbccc', 2), spa: tiles('#4fb9ae', '#6cccbf', '#33958c', 2),
  cafe: tiles('#f8f3e6', '#d95446', '#b9a58c'), social: carpet('#8a5cc4', '#c9a4f0'), retail: planks('#e0a866', '#d2975a', '#a87340'), training: tiles('#565e72', '#4c5366', '#3b4152'), kids: tiles('#ffd84d', '#57c26a', '#d4a92c'),
  spectator: tiles('#c5ccd2', '#b4bcc4', '#969fa9'), staff: tiles('#d9b48c', '#c99f74', '#a47e57'), office: carpet('#3f74c4', '#7fb0f2'), storage: tiles('#a5adb5', '#9aa2ab', '#7f8892'), physio: planks('#9ed3b0', '#8cc5a0', '#66a07b'),
};

export class Room {
  w = 0; h = 0; /** where the middle of the plot's corner lands in the picture */ ox = 0; oy = 0;
  c = new Uint32Array(0); d = new Float32Array(0); id = new Int32Array(0);
  canvas = document.createElement('canvas'); private g = this.canvas.getContext('2d')!; private img: ImageData | null = null;
  private land = { key: '', c: new Uint32Array(0) }; turn = 0;
  /** which walls show their climbing side */
  readonly fronts = new Map<number, boolean>();
  private A0 = 0; private B0 = 0; plot = { x0: 0, x1: 0, z0: 0, z1: 0 };
  /** how far out into the street something is */
  private outTo(n: { x: number; z: number }, x: number, z: number) { const p = this.plot; return n.x > 0 ? x - p.x1 : n.x < 0 ? p.x0 - x : n.z > 0 ? z - p.z1 : p.z0 - z; }

  px(x: number, y: number, z: number) { const a = turnA(this.turn, x, z), b = turnB(this.turn, x, z); return { x: (a - b) * HX + this.ox, y: (a + b) * HY - y * VY + this.oy, d: KD * (a + b) + KY * y }; }
  floorAt(px: number, py: number) { const s = (px - this.ox) / HX, t = (py - this.oy) / HY, a = (s + t) / 2, b = (t - s) / 2; return { x: backX(this.turn, a, b), z: backZ(this.turn, a, b) }; }

  build(st: GameState, turn: number, dirty: (id: number) => number = () => 0, sky: 'dry' | 'wet' | 'snow' | 'frost' = 'dry') {
    // the plot: what's yours and what could be. Land that can never be bought is left out, so the street comes up close
    const ps = st.lot.plotSize, pw = plotsW(st), p = this.plot = { x0: 1e9, x1: 0, z0: 1e9, z1: 0 }; st.lot.owned.forEach((own, i) => { if (!own && st.lot.locked[i]) return; const x = (i % pw) * ps, z = Math.floor(i / pw) * ps; p.x0 = Math.min(p.x0, x); p.x1 = Math.max(p.x1, Math.min(st.lot.w, x + ps)); p.z0 = Math.min(p.z0, z); p.z1 = Math.max(p.z1, Math.min(st.lot.h, z + ps)); });
    this.turn = turn; const ep = entrancePoints(st), n = ep.normal, road = { x0: p.x0 - PAD, x1: p.x1 + PAD, z0: p.z0 - PAD, z1: p.z1 + PAD };
    // more room on the street side
    if (n.x > 0) road.x1 += 3; if (n.x < 0) road.x0 -= 3; if (n.z > 0) road.z1 += 3; if (n.z < 0) road.z0 -= 3;
    const cs = [[road.x0, road.z0], [road.x1, road.z0], [road.x0, road.z1], [road.x1, road.z1]].map(([x, z]) => [turnA(turn, x, z), turnB(turn, x, z)]);
    const s0 = Math.min(...cs.map(([a, b]) => a - b)), s1 = Math.max(...cs.map(([a, b]) => a - b)), t0 = Math.min(...cs.map(([a, b]) => a + b)), t1 = Math.max(...cs.map(([a, b]) => a + b));
    const w = Math.ceil((s1 - s0) * HX) + 2, h = Math.ceil((t1 - t0) * HY) + HEAD + 18; this.ox = Math.round(-s0 * HX) + 1; this.oy = Math.round(-t0 * HY) + HEAD; this.A0 = s0; this.B0 = t0;
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.c = new Uint32Array(w * h); this.d = new Float32Array(w * h); this.id = new Int32Array(w * h); this.canvas.width = w; this.canvas.height = h; this.img = new ImageData(new Uint8ClampedArray(this.c.buffer), w, h); this.land.key = ''; }
    this.id.fill(0); this.fronts.clear(); this.brands = wallBrands(st);
    const key = `${sky}|${turn}|${st.lot.owned.map(Number).join('')}|${st.zones.join('')}`;
    if (key !== this.land.key) { this.ground(st, road, ep); this.season(st, sky); this.land = { key, c: this.c.slice() }; } else this.c.set(this.land.c);
    for (let y = 0, i = 0; y < h; y++) { const z = KD * ((y - this.oy) / HY) - 0.02; for (let x = 0; x < w; x++, i++) this.d[i] = this.c[i] ? z : -1e9; }
    this.shell(st, ep); this.rooms(st);
    for (const o of st.objects) this.object(o.type, o.x, o.z, o.rot, o.id, dirty(o.id));
    for (const b of bagSpots(st)) { const p = this.px(b.x, b.y, b.z); this.stamp(pic(['bagA', 'bagB', 'bagC'][b.k % 3], b.k & 3), p.x, p.y, p.d, 0); }
    for (const q of st.walls) { this.climbing(q); if (q.type && wallFrame(q).def.room) this.freezer(q); }
    this.fittings(st);
    this.garden(road, st, n, ep);
    this.g.putImageData(this.img!, 0, 0);
  }

  stamp(s: Spr | null, X: number, Y: number, z: number, id: number) {
    if (!s) return; const x0 = Math.round(X) - s.ax, y0 = Math.round(Y) - s.ay;
    for (let j = Math.max(0, -y0); j < s.h && y0 + j < this.h; j++) for (let i = Math.max(0, -x0); i < s.w && x0 + i < this.w; i++) { const k = j * s.w + i, q = s.c[k]; if (!q) continue; const o = (y0 + j) * this.w + x0 + i, e = z + s.d[k] + 0.03; if (e < this.d[o]) continue; this.d[o] = e; this.c[o] = q; this.id[o] = id; }
  }
  private object(type: string, x: number, z: number, rot: number, id: number, dirt: number) {
    const def = OBJ_BY_ID[type], r = objWorldRect({ x, z, rot }, def), p = this.px((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2), s = pic(type, facing(rot, this.turn));
    // a soft shadow on the floor beside it
    this.shade(r.x0 + 0.1, r.z0 + 0.1, r.x1 - 0.1, r.z1 - 0.1, 0.8);
    if (s) this.stamp(s, p.x, p.y, p.d, id); else this.box(r.x0 + 0.1, 0, r.z0 + 0.1, r.x1 - 0.1, 0.9, r.z1 - 0.1, [204, 119, 68], id);
    if (dirt > 0.6) for (let i = 0; i < 9; i++) { const q = this.px(r.x0 + noise(id, i) * (r.x1 - r.x0), 0.02, r.z0 + noise(i, id) * (r.z1 - r.z0)); this.dot(q.x, q.y, q.d + 0.4, I('#8a7a4a'), id); }
  }
  private dot(x: number, y: number, z: number, col: number, id = -1) { const X = Math.round(x), Y = Math.round(y); if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) return; const i = Y * this.w + X; if (z < this.d[i]) return; this.d[i] = z; this.c[i] = col; if (id !== -1) this.id[i] = id; }
  private shade(x0: number, z0: number, x1: number, z1: number, k: number) { this.quad([x0, 0.004, z0], [x1, 0.004, z0], [x1, 0.004, z1], [x0, 0.004, z1], (_u, _v, i) => dim(this.c[i], k), 0); }

  /** A flat patch between four corners. The painter gets how far across and along it is, 0 to 1; painting 0 leaves a hole. */
  quad(p: V, q: V, r: V, s: V, paint: number | ((u: number, v: number, at: number, x: number, y: number) => number), id = 0, push = 0) { this.tri(p, q, r, [0, 0], [1, 0], [1, 1], paint, id, push); this.tri(p, r, s, [0, 0], [1, 1], [0, 1], paint, id, push); }
  private tri(p: V, q: V, r: V, tp: number[], tq: number[], tr: number[], paint: number | ((u: number, v: number, at: number, x: number, y: number) => number), id: number, push: number) {
    const A = this.px(...p), B = this.px(...q), C = this.px(...r), ar = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y); if (Math.abs(ar) < 1e-6) return;
    const x0 = Math.max(0, Math.floor(Math.min(A.x, B.x, C.x))), x1 = Math.min(this.w - 1, Math.ceil(Math.max(A.x, B.x, C.x))), y0 = Math.max(0, Math.floor(Math.min(A.y, B.y, C.y))), y1 = Math.min(this.h - 1, Math.ceil(Math.max(A.y, B.y, C.y))), e = -1e-4;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const X = x + 0.5, Y = y + 0.5, a = ((B.x - X) * (C.y - Y) - (C.x - X) * (B.y - Y)) / ar, b = ((C.x - X) * (A.y - Y) - (A.x - X) * (C.y - Y)) / ar, c = 1 - a - b; if (a < e || b < e || c < e) continue;
      const z = a * A.d + b * B.d + c * C.d + push, i = y * this.w + x; if (z < this.d[i]) continue;
      const k = typeof paint === 'number' ? paint : paint(a * tp[0] + b * tq[0] + c * tr[0], a * tp[1] + b * tq[1] + c * tr[1], i, x, y); if (!k) continue; this.d[i] = z; this.c[i] = k; if (id !== -1) this.id[i] = id;
    }
  }
  /** a plain block, lit from the upper left like everything else */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: ArrayLike<number>, id = 0) {
    const C = ink(col[0], col[1], col[2]), t = dim(C, 1), l = dim(C, 0.86), r = dim(C, 0.68);
    this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], t, id);
    for (const [nx, nz, a, b] of [[1, 0, [x1, z0], [x1, z1]], [-1, 0, [x0, z0], [x0, z1]], [0, 1, [x0, z1], [x1, z1]], [0, -1, [x0, z0], [x1, z0]]] as const) { const A = turnA(this.turn, nx, nz), B = turnB(this.turn, nx, nz); if (A + B < 0) continue; this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], A > 0 ? r : l, id); }
  }

  // ---------- grass, pavement, road and the floors inside
  private ground(st: GameState, R: { x0: number; x1: number; z0: number; z1: number }, ep: ReturnType<typeof entrancePoints>) {
    const { w, h, c } = this, W = st.lot.w, H = st.lot.h, n = ep.normal, gr = ['#5fbf2e', '#54b327', '#6bcb38', '#4aa521'].map(I), pv = I('#c9c7c0'), pv2 = I('#bbb9b2'), pl = I('#9c9a94'), kerb = I('#e6e4dc'), road = I('#7d7f86'), road2 = I('#74767d'), white = I('#f4f4ee'), yel = I('#f7d23c'), edge = I('#7a5a34'), edge2 = I('#5d4326');
    c.fill(0);
    for (let y = HEAD - 4; y < h; y++) for (let x = 0; x < w; x++) {
      const s = (x + 0.5 - this.ox) / HX, t = (y + 0.5 - this.oy) / HY, a = (s + t) / 2, b = (t - s) / 2, X = backX(this.turn, a, b), Z = backZ(this.turn, a, b), i = y * w + x;
      if (X < R.x0 || X >= R.x1 || Z < R.z0 || Z >= R.z1) { // the edge of the map: a slice of soil
        const up = i - w * 14; if (up >= 0 && c[i - w]) { const t2 = t - 14 / HY, a2 = (s + t2) / 2, b2 = (t2 - s) / 2, X2 = backX(this.turn, a2, b2), Z2 = backZ(this.turn, a2, b2); if (X2 >= R.x0 && X2 < R.x1 && Z2 >= R.z0 && Z2 < R.z1) c[i] = s > (this.A0 + (this.w / HX) / 2) ? edge2 : edge; } continue; }
      if (X >= 0 && X < W && Z >= 0 && Z < H && isOwned(st, X, Z)) { c[i] = (FLOORS[st.zones[Math.floor(Z) * W + Math.floor(X)]] ?? stud)(X, Z); continue; }
      // how far out in front of the building, and how far along it
      const o = this.outTo(n, X, Z), al = n.x ? Z : X, door = n.x ? ep.door.z : ep.door.x, path = (X - ep.door.x) * n.x + (Z - ep.door.z) * n.z;
      if (o > 1.6 && o < 4.2) { c[i] = o < 1.72 || o > 4.05 ? kerb : mod(al, 1.3) < G * 1.4 || mod(o, 1.3) < G * 1.4 ? pl : (Math.floor(al / 1.3) + Math.floor(o / 1.3)) & 1 ? pv : pv2; continue; }
      if (o >= 4.2 && o < 10.6) { const m = o - 7.4; c[i] = o < 4.45 || (o > 4.55 && o < 4.66) || (o > 10.2 && o < 10.31) || o > 10.42 ? yel : Math.abs(m) < 0.07 && mod(al, 2.6) < 1.5 ? white : Math.abs(al - door) < 1.5 && mod(al, 0.9) < 0.48 && o > 4.8 && o < 10.1 ? white : noise(x, y) > 0.86 ? road2 : road; continue; }
      if (o >= 10.6 && o < 12.6) { c[i] = o < 10.75 ? kerb : mod(al, 1.3) < G * 1.4 || mod(o, 1.3) < G * 1.4 ? pl : pv; continue; }
      if (Math.abs(al - door) < 1.4 && path > -1 && o <= 1.6) { c[i] = mod(al, 0.7) < G || mod(o, 0.7) < G ? pl : pv; continue; }
      const q = noise(x, y), v = (Math.floor(X * 0.5) + Math.floor(Z * 0.5)) & 1; c[i] = q > 0.965 ? gr[2] : q < 0.05 ? gr[3] : v ? gr[0] : gr[1];
    }
  }

  /** snow lies, rain leaves everything darker with the odd puddle */
  private season(st: GameState, sky: string) {
    if (sky === 'dry') return; const { w, h, c } = this, W = st.lot.w, H = st.lot.h, S = [I('#f4f8ff'), I('#e6eefb'), I('#d6e2f4')], mix = (a: number, b: number, k: number) => ink((a & 255) * (1 - k) + (b & 255) * k, ((a >> 8) & 255) * (1 - k) + ((b >> 8) & 255) * k, ((a >> 16) & 255) * (1 - k) + ((b >> 16) & 255) * k), PUD = I('#8fb6d8');
    for (let y = HEAD - 4; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, q = c[i]; if (!q) continue; const s = (x + 0.5 - this.ox) / HX, t = (y + 0.5 - this.oy) / HY, a = (s + t) / 2, b = (t - s) / 2, X = backX(this.turn, a, b), Z = backZ(this.turn, a, b); if (X >= 0 && X < W && Z >= 0 && Z < H && isOwned(st, X, Z)) continue;
      const green = ((q >> 8) & 255) > (q & 255) + 30, soft = Math.sin(X * 1.3 + Math.sin(Z * 0.9) * 1.7) + Math.sin(Z * 1.7 + Math.sin(X * 0.7) * 1.4), n = noise(x, y);
      if (sky === 'snow') c[i] = green ? S[soft > 0.7 ? 0 : soft < -0.9 ? 2 : 1] : n > 0.62 - soft * 0.12 ? S[1] : mix(q, S[2], 0.35);
      else if (sky === 'frost') { const g = noise(x >> 1, y); c[i] = green ? mix(q, S[1], soft > 0.4 ? 0.62 : 0.5 + (g > 0.8 ? 0.2 : 0)) : g > 0.93 ? mix(q, S[0], 0.5) : q; } else c[i] = soft > 1.62 && !green ? (n > 0.94 ? S[0] : mix(q, PUD, 0.62)) : dim(q, green ? 0.86 : 0.78);
    }
  }
  /** what stands against the outside walls, and what hangs on them */
  private fittings(st: GameState) {
    for (const s of standing(st)) { let k = 0; for (let r = 0; r < 4; r++) { const f = frontDir(r); if (Math.abs(f.x - s.nx) < 0.1 && Math.abs(f.z - s.nz) < 0.1) k = facing(r, this.turn); } const p = this.px(s.x, 0.01, s.z); this.stamp(pic('kit_' + s.kind, k), p.x, p.y, p.d, 0); }
    if (st.scenarioId === 'sandbox_empty') return; let n = 0;
    for (const c of clearStretches(st)) {
      const nx = c.dir === 1 ? -c.side : 0, nz = c.dir === 0 ? -c.side : 0; if (turnA(this.turn, nx, nz) + turnB(this.turn, nx, nz) <= 0) continue; const q = (t: number, y: number): V => (c.dir === 0 ? [t, y, c.line + nz * 0.03] : [c.line + nx * 0.03, y, t]);
      // the glass is in the middle three metres of every five, so these go on the piers between
      for (let m = Math.ceil((c.t0 + 0.5) / 5) * 5; m < c.t1 - 0.5; m += 5) {
        n++; if (n % 3 === 0) { const e = q(m, 2.2), a = this.px(...e); this.disc(a.x, a.y, a.d + 0.06, 8.5, [40, 44, 60], 0); this.disc(a.x, a.y, a.d + 0.07, 7, [255, 252, 240], 0); for (let i = 0; i < 6; i++) this.dot(a.x, a.y - i, a.d + 0.08, I('#28303e')); for (let i = 0; i < 4; i++) this.dot(a.x + i, a.y + (i >> 1), a.d + 0.08, I('#e8432e')); continue; }
        const w = 0.42, y0 = 1.4, y1 = 2.5, P = [['#ff7a45', '#ffd45a', '#2d6f9e'], ['#3aa6a0', '#f6efd9', '#e9573f'], ['#6b4fb0', '#ffb84a', '#f7f0ff'], ['#2a4a7f', '#8fd0ea', '#ffffff']][(n * 7) % 4].map(I); // a print: hills, a sun and a frame
        this.quad(q(m - w, y0), q(m + w, y0), q(m + w, y1), q(m - w, y1), (u, v) => (u < 0.09 || u > 0.91 || v < 0.07 || v > 0.93 ? I('#4a3526') : u < 0.17 || u > 0.83 || v < 0.13 || v > 0.87 ? I('#fffaf0') : Math.hypot(u - 0.62, (v - 0.68) * 1.3) < 0.12 ? P[1] : v < 0.32 + 0.2 * Math.sin(u * 5 + n) ? P[2] : v < 0.45 + 0.13 * Math.sin(u * 7 + n * 2) ? dim(P[2], 1.3) : P[0]), 0, 0.03);
      }
    }
  }

  /** The freezer: insulated panels to the waist, a frame for the glass, a sign, snow underfoot and icicles. The glass itself, the curtain and the fans are drawn live. */
  private freezer(w: ClimbWall) {
    const f = wallFrame(w), id = -w.id - 2, D = f.pl.d - f.baseZ, W = w.width, T = ICE.wall, o = new V3(), at = (u: number, y: number, z: number): V => { wallLocalToWorld(f, u, y, z, o); return [o.x, o.y, o.z]; }, P = I('#eef6fb'), F = I('#3a4a5e'), H = 2.36, S = [I('#ffffff'), I('#e8f4fd'), I('#cfe6f6')], seen = this.fronts.get(w.id);
    this.quad(at(T, 0.09, 0.02), at(W - T, 0.09, 0.02), at(W - T, 0.09, D - T), at(T, 0.09, D - T), (u, v, _i, x, y) => { const q = Math.sin(u * W * 2.2 + Math.sin(v * D * 1.7) * 1.6) + Math.sin(v * D * 2.6); return S[noise(x, y) > 0.93 ? 0 : q > 0.8 ? 0 : q < -0.9 ? 2 : 1]; }, id, 0.12);
    const wall = (u0: number, u1: number, z0: number, z1: number, y0: number, y1: number, c: number) => this.block(at, u0, u1, z0, z1, y0, y1, c, id);
    for (const u of [0, W - T]) { wall(u, u + T, 0.1, D, 0, 0.62, P); for (let z = 0.35; z < D; z += 1.4) wall(u + 0.03, u + T - 0.03, z - 0.04, z + 0.04, 0.62, H, F); wall(u + 0.03, u + T - 0.03, 0.1, D, H - 0.07, H, F); }
    const d1 = T + ICE.door; wall(d1, W, D - T, D, 0, 0.62, P); for (let u = d1; u <= W; u += Math.max(0.9, (W - d1) / Math.max(1, Math.round((W - d1) / 1.35)))) wall(Math.min(u, W - 0.08), Math.min(u, W - 0.08) + 0.08, D - T, D, 0.62, H, F); wall(0, W, D - T, D, H - 0.07, H, F); wall(0, 0.08, D - T, D, 0, H, F);
    // the sign over the door
    if (seen) { const a = I('#0e4a78'), b = I('#d6f4ff'); this.quad(at(d1 + 0.5, H, D), at(-0.1, H, D), at(-0.1, H + 0.44, D), at(d1 + 0.5, H + 0.44, D), (u, v) => (u < 0.03 || u > 0.97 || v < 0.09 || v > 0.91 ? b : a), id, 0.05); const m = this.px(...at(d1 + 0.42, H + 0.32, D)), n = this.px(...at(0, H + 0.32, D)), k = (n.y - m.y) / (n.x - m.x || 1), left = Math.min(m.x, n.x); letters('FREEZER').forEach(([x, y]) => this.dot(left + 1 + x, (m.x < n.x ? m.y : n.y) + y + x * k, m.d + 0.3, b, id)); }
    if (!seen) return;
    // icicles along the top and wherever water has run, and two chillers up above
    const ic = (u: number, s: number, h: number, z = 0) => { const p = wallPoint(f, u, s), q = this.px(p.x, p.y, p.z); for (let y = 0; y < h; y++) { const r = Math.floor(((h - y) / h) * 2.4); for (let x = -r; x <= r; x++) this.dot(q.x + x, q.y + y, q.d + 0.16 + z, x < 0 ? I('#ffffff') : x === r && r ? I('#7fc0e4') : I('#c4e8fa'), id); } };
    for (let i = 0; i < W * 5; i++) ic(0.15 + noise(i, w.id) * (W - 0.3), f.length - 0.02, 7 + noise(i, 9) * 20); for (let i = 0; i < W * 3; i++) ic(0.2 + noise(i, 31) * (W - 0.4), 2.2 + noise(i, 32) * (f.length - 3), 5 + noise(i, 33) * 9);
    const top = wallPoint(f, W / 2, f.length).y; for (const k of [0.3, 0.7]) { wall(W * k - 0.42, W * k + 0.42, -0.25, 0.3, top + 0.02, top + 0.74, I('#dbe6ee')); const c = this.px(...at(W * k, top + 0.38, 0.32)); this.disc(c.x, c.y, c.d + 0.1, 7.5, [58, 74, 94], id); this.disc(c.x, c.y, c.d + 0.11, 6, [96, 118, 142], id); }
  }

  // ---------- the building: tall walls at the back, low ones in front so you can see in
  private shell(st: GameState, ep: ReturnType<typeof entrancePoints>) {
    const tile = I('#f3f5f2'), tile2 = I('#e4e9e8'), grout = I('#cdd6d6'), dado = I('#2f9e8f'), dado2 = I('#237a70'), skirt = I('#4a5568'), frame = I('#1f8a4c'), glass = I('#9fdcf5'), glint = I('#d6f3ff'), brick = I('#c4694a'), brick2 = I('#b35a3e'), mortar = I('#dcb9a0'), cap = I('#f7f1df');
    for (const e of exteriorEdges(st)) {
      const nx = e.dir === 1 ? e.outsideSide : 0, nz = e.dir === 0 ? e.outsideSide : 0, A = turnA(this.turn, nx, nz), B = turnB(this.turn, nx, nz), back = A + B < 0;
      const p: [number, number] = [e.x, e.z], q: [number, number] = e.dir === 0 ? [e.x + 1, e.z] : [e.x, e.z + 1], t = 0.18, al = e.dir === 0 ? e.x : e.z, k = back ? (B < 0 ? 1 : 0.9) : A > 0 ? 0.74 : 0.92;
      if (e.door) continue;
      const H = back ? TALL : LOW, out = (c: [number, number], d: number, y: number): V => [c[0] + nx * d, y, c[1] + nz * d];
      if (back) {
        const win = mod(al, 5) >= 1 && mod(al, 5) < 4, first = mod(al, 5) === 1, last = mod(al, 5) === 3;
        this.quad(out(p, 0, 0), out(q, 0, 0), out(q, 0, H), out(p, 0, H), (u, v) => {
          const y = v * H; let col: number;
          if (y < 0.12) col = skirt; else if (y < 0.98) col = y > 0.9 ? dado2 : mod(u, 0.5) < 0.04 ? dado2 : dado;
          else if (win && y > 1.25 && y < 2.62) { const l = first ? 0.2 : 0, r = last ? 0.8 : 1; if (u < l || u > r) col = tile; else col = y < 1.33 || y > 2.54 || (first && u < 0.29) || (last && u > 0.71) || u > 0.96 && !last || Math.abs(y - 1.95) < 0.035 ? frame : mod(u * 1.2 + y * 0.7, 1) < 0.12 ? glint : glass; }
          else col = mod(u, 0.5) < 0.045 || mod(y, 0.4) < 0.035 ? grout : (Math.floor(u * 2) + Math.floor(y / 0.4)) & 1 ? tile : tile2;
          return dim(col, k);
        });
      } else this.quad(out(p, t, 0), out(q, t, 0), out(q, t, H), out(p, t, H), (u, v) => { const y = v * H, r = Math.floor(y / 0.12); return dim(mod(y, 0.12) < 0.035 || mod(u + (r & 1) * 0.125, 0.25) < 0.035 ? mortar : noise(Math.floor((u + (r & 1) * 0.125) * 4) + al * 4, r) > 0.5 ? brick : brick2, k); });
      if (!back) this.quad(out(p, 0, 0), out(q, 0, 0), out(q, 0, H), out(p, 0, H), dim(tile, k * 0.9));
      this.quad(out(p, 0, H), out(q, 0, H), out(q, t, H), out(p, t, H), cap);
    }
    // the way in: two posts and a striped awning
    const n = ep.normal, d = ep.door, ax = n.z ? 1 : 0, az = n.x ? 1 : 0, front = turnA(this.turn, n.x, n.z) + turnB(this.turn, n.x, n.z) > 0, X = d.x, Z = d.z;
    for (const s of [-1.08, 1.08]) this.box(X + ax * s - 0.1, 0, Z + az * s - 0.1, X + ax * s + 0.1, 2.4, Z + az * s + 0.1, hex('#1f8a4c'));
    const lo = [X - ax * 1.35, Z - az * 1.35], hi = [X + ax * 1.35, Z + az * 1.35], o = 0.75, red = I('#e8432e'), wh = I('#fff8ea');
    this.quad([lo[0], 2.75, lo[1]], [hi[0], 2.75, hi[1]], [hi[0] + n.x * o, 2.3, hi[1] + n.z * o], [lo[0] + n.x * o, 2.3, lo[1] + n.z * o], (u, v) => (v > 0.94 ? I('#8f2418') : Math.floor(u * 9) & 1 ? wh : red), 0, 0.02);
    if (front) this.quad([lo[0] + n.x * o, 2.08, lo[1] + n.z * o], [hi[0] + n.x * o, 2.08, hi[1] + n.z * o], [hi[0] + n.x * o, 2.3, hi[1] + n.z * o], [lo[0] + n.x * o, 2.3, lo[1] + n.z * o], (u) => dim(Math.floor(u * 9) & 1 ? wh : red, 0.85), 0, 0.02);
  }
  private rooms(st: GameState) {
    const P = I('#f1efe6'), P2 = I('#dfe5e4'), rail = I('#e0913a'), glass = I('#aee3f7'), fr = I('#1f8a4c'), t = 0.07;
    for (const p of st.partitions) {
      const dx = p.dir === 0 ? 1 : 0, dz = 1 - dx, nx = dz, nz = dx, a: [number, number] = [p.x, p.z], b: [number, number] = [p.x + dx, p.z + dz], A = turnA(this.turn, nx, nz), B = turnB(this.turn, nx, nz), s = A + B > 0 ? 1 : -1, k = (A * s > 0 ? 0.78 : 0.95), al = p.dir === 0 ? p.x : p.z;
      const f = (c: [number, number], d: number, y: number): V => [c[0] + nx * d * s, y, c[1] + nz * d * s];
      if (p.door) { for (const c of [a, b]) this.box(c[0] - 0.09, 0, c[1] - 0.09, c[0] + 0.09, ROOM + 0.1, c[1] + 0.09, hex('#1f8a4c')); this.quad(f(a, 0.3, 0.012), f(b, 0.3, 0.012), f(b, -0.3, 0.012), f(a, -0.3, 0.012), I('#b9803f')); continue; }
      this.quad(f(a, t, 0), f(b, t, 0), f(b, t, ROOM), f(a, t, ROOM), (u, v, i, x, y) => { const h = v * ROOM; if (p.window && h > 0.55 && u > 0.06 && u < 0.94) return h < 0.62 || h > ROOM - 0.08 || u < 0.12 || u > 0.88 ? dim(fr, k) : (x + y) & 1 ? dim(glass, k) : this.c[i] || glass; return dim(h < 0.1 ? I('#5a6478') : h > 0.72 && h < 0.8 ? rail : mod(u, 0.5) < 0.04 ? P2 : h < 0.72 ? P2 : P, k); });
      this.quad(f(a, t, ROOM), f(b, t, ROOM), f(b, -t, ROOM), f(a, -t, ROOM), I('#fffdf4')); void al;
    }
  }

  // ---------- climbing walls
  /** the adjustable board: a thin panel between steel plates, pushed over by a ram from each of two masts */
  private arms(at: (u: number, y: number, z: number) => V, prof: { y: number; z: number }[], W: number, id: number, seen: boolean, base: number) {
    const st = I('#5b6780'), hi = I('#9aa8c4'), dk = I('#2b3244'), hinge = prof[1], top = prof[prof.length - 1], t = 0.07, on = (k: number) => ({ y: hinge.y + (top.y - hinge.y) * k, z: hinge.z + (top.z - hinge.z) * k }), bar = (a: V, b: V, r: number, c: number) => { const p = this.px(...a), q = this.px(...b), n = Math.max(1, Math.ceil(Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)))); for (let i = 0; i <= n; i++) for (let k = -r; k <= r; k++) this.dot(p.x + ((q.x - p.x) * i) / n + k, p.y + ((q.y - p.y) * i) / n, p.d + ((q.d - p.d) * i) / n + 0.02, k === -r ? dim(c, 1.35) : k === r ? dim(c, 0.55) : c, id); };
    if (!seen) { this.quad(at(0, hinge.y, hinge.z - t), at(W, hinge.y, hinge.z - t), at(W, top.y, top.z - t), at(0, top.y, top.z - t), (u, v, _i, x, y) => ((x + y * 2) & 3 && !(v > 0.97 || u < 0.03 || u > 0.97) ? 0 : mod(v * 5, 1) < 0.12 ? dk : dim(base, 0.6)), id); this.quad(at(0, 0, -0.03), at(W, 0, -0.03), at(W, hinge.y, -0.03), at(0, hinge.y, -0.03), dim(base, 0.55), id); }
    for (const u of [0.34, W - 0.34]) { this.block(at, u - 0.06, u + 0.06, -0.42, -0.3, 0, 2, st, id); this.block(at, u - 0.09, u + 0.09, -0.44, 0.02, 0, 0.07, dk, id); const h = on(0.42); bar(at(u, 1.2, -0.34), at(u, (1.2 + h.y) / 2, (-0.34 + h.z - t) / 2), 2, dk); bar(at(u, (1.2 + h.y) / 2, (-0.34 + h.z - t) / 2), at(u, h.y, h.z - t), 1, hi); }
    for (const u of [0, W]) for (let j = 0; j < prof.length - 1; j++) this.quad(at(u, prof[j].y, prof[j].z + 0.02), at(u, prof[j].y, prof[j].z - t), at(u, prof[j + 1].y, prof[j + 1].z - t), at(u, prof[j + 1].y, prof[j + 1].z + 0.02), st, id, 0.02); this.quad(at(0, top.y, top.z + 0.02), at(W, top.y, top.z + 0.02), at(W, top.y, top.z - t), at(0, top.y, top.z - t), hi, id, 0.02);
  }
  /** who's paying for this wall: their name on a board along the top */
  private sponsor(w: ClimbWall, at: (u: number, y: number, z: number) => V, top: { y: number; z: number }, _len: number, id: number, seen: boolean) {
    const b = this.brands.get(w.id); if (!b) return; const W = Math.min(w.width - 0.24, 9), u0 = (w.width - W) / 2, y0 = top.y + 0.06, y1 = y0 + 0.72, z = top.z - 0.03, bg = I(b.bg), fg = I(b.ink), post = I('#6f4a26'); for (let i = 0; i <= 2; i++) { const u = u0 + 0.15 + ((W - 0.3) * i) / 2; this.block(at, u - 0.035, u + 0.035, z - 0.12, z - 0.04, top.y - 0.2, y1 - 0.1, post, id); }
    if (!seen) { this.quad(at(u0, y0, z), at(u0 + W, y0, z), at(u0 + W, y1, z), at(u0, y1, z), I('#c08a50'), id, 0.02); return; } this.quad(at(u0, y0, z), at(u0 + W, y0, z), at(u0 + W, y1, z), at(u0, y1, z), (_u, v) => (v < 0.06 || v > 0.94 ? dim(bg, 0.6) : bg), id, 0.04);
    const p = this.px(...at(u0, (y0 + y1) / 2, z)), q = this.px(...at(u0 + W, (y0 + y1) / 2, z)), l = p.x < q.x ? p : q, r = p.x < q.x ? q : p, k = (r.y - l.y) / (r.x - l.x), names = [b.name, b.short], long = r.x - l.x - 8; const t = names.map(words).find((n) => n.w <= long) ?? words(b.short), n = Math.max(1, Math.floor(long / (t.w + 22))), gap = (r.x - l.x) / n;
    for (let i = 0; i < n; i++) { const x0 = Math.round(l.x + gap * (i + 0.5) - t.w / 2); for (const [x, y] of t.at) { const X = x0 + x; if (X > l.x + 2 && X < r.x - 2) this.dot(X, Math.round(l.y + (X - l.x) * k) + y, l.d + ((r.d - l.d) * (X - l.x)) / (r.x - l.x) + 0.1, fg, id); } }
  }
  private brands = new Map<number, Brand>();
  private climbing(w: ClimbWall) {
    const f = wallFrame(w), def = f.def, id = -w.id - 2, fd = frontDir(w.rot), fa = turnA(this.turn, fd.x, fd.z), fb = turnB(this.turn, fd.x, fd.z), seen = fa + fb > 0, tips = !!def.tilts, base = tips && /^#(c8a57a|c9b08c|d9b98a|e3c79a)$/i.test(w.color) ? I('#aeb4c4') : ink(...vivid(hex(w.color), def.style === 'ice' ? 1 : 1.5)), D = f.pl.d - f.baseZ, Wd = w.width, o = new V3();
    this.fronts.set(w.id, seen); const at = (u: number, y: number, z: number): V => { wallLocalToWorld(f, u, y, z, o); return [o.x, o.y, o.z]; };
    // ---- what you land on
    if (def.landing) {
      const deck = 1.5, pool = def.landing === 'pool', bag = def.landing === 'bag', top = pool ? 0.5 : bag ? 1.05 : 0.6, wat = [I('#2fc4e8'), I('#58d8f4'), I('#1ea6d0')], foam = ['#ff6a3c', '#ffd23c', '#37b6ff', '#63d65a', '#ff5fa8'].map(I);
      this.block(at, 0, Wd, 0, deck, 0, 0.34, I('#3f7fe0'), id); this.block(at, 0, Wd, deck, D, 0, top, pool ? I('#e9eef2') : bag ? I('#ff8a2a') : I('#3a5fc8'), id);
      this.quad(at(0.25, top + 0.01, deck + 0.25), at(Wd - 0.25, top + 0.01, deck + 0.25), at(Wd - 0.25, top + 0.01, D - 0.25), at(0.25, top + 0.01, D - 0.25), (u, v) => { const x = u * Wd, z = v * D; return pool ? wat[noise(Math.floor(x * 5 + s4(z)), Math.floor(z * 9)) > 0.8 ? 1 : noise(Math.floor(x * 3), Math.floor(z * 6)) > 0.8 ? 2 : 0] : bag ? (mod(x, 2) < 0.08 || mod(z, 2) < 0.08 ? I('#c65f12') : I('#ff9d45')) : dim(foam[Math.floor(noise(Math.floor(x * 3.2), Math.floor(z * 3.2)) * 5)], 0.86 + noise(Math.floor(z * 3.2), Math.floor(x * 3.2) + 9) * 0.2); }, id, 0.01);
    } else {
      const mat = def.discipline === 'kids' ? '#38b558' : def.discipline === 'autobelay' ? '#5a6270' : def.discipline === 'training' ? '#3e4763' : def.discipline === 'boulder' ? '#2f6fe0' : '#7a4fc0', M = I(mat), M2 = dim(M, 0.9), seam = dim(M, 0.68), rim = dim(M, 1.22), H = Math.max(0.05, f.matH);
      this.block(at, 0, Wd, Math.min(0, f.minZ), D, 0, H, M, id);
      this.quad(at(0, H, Math.min(0, f.minZ)), at(Wd, H, Math.min(0, f.minZ)), at(Wd, H, D), at(0, H, D), (u, v) => { const x = u * Wd, z = v * (D - Math.min(0, f.minZ)); return x < 0.07 || x > Wd - 0.07 || z > D - Math.min(0, f.minZ) - 0.07 ? rim : mod(x, 2) < 0.06 || mod(z, 2) < 0.06 ? seam : (Math.floor(x / 2) + Math.floor(z / 2)) & 1 ? M : M2; }, id, 0.005);
    }
    // ---- the climbing face, plank by plank up its own slope
    const N = new V3(), NW = new V3(), P = new V3(), us = Math.max(1, Math.round(Wd / (f.shape.relief ? 0.95 : Wd))), stops: number[] = [0]; let s = 0; for (const g of f.shape.profile) { const n = f.shape.relief ? Math.max(1, Math.round(g.len / 0.9)) : 1; for (let i = 1; i <= n; i++) stops.push(s + (g.len * i) / n); s += g.len; }
    const pt = (u: number, q: number): V => { wallPoint(f, u, q, P); return [P.x, P.y, P.z]; }, back = f.minZ - 0.3, dith = !seen;
    const ply = I('#d9a866'), beam = I('#9c6b38'), dark = I('#6f4a26'), ice = def.style === 'ice', wide = Wd / us;
    if (seen) {
      for (let j = 0; j < stops.length - 1; j++) for (let i = 0; i < us; i++) {
        const u0 = i * wide, u1 = u0 + wide, s0 = stops[j], s1 = stops[j + 1]; surfaceNormalLocal(f.shape, (u0 + u1) / 2, (s0 + s1) / 2, N); wallDirToWorld(f, N, NW);
        const na = turnA(this.turn, NW.x, NW.z), nb = turnB(this.turn, NW.x, NW.z), li = 0.66 + 0.42 * Math.max(0, na * 0.12 + NW.y * 0.8 + nb * 0.58), C = dim(base, Math.min(1.16, li)), line = dim(C, 0.82), nut = dim(C, 0.72);
        this.quad(pt(u0, s0), pt(u1, s0), pt(u1, s1), pt(u0, s1), (a, b, _i, x, y) => {
          const u = u0 + a * wide, q = s0 + b * (s1 - s0);
          if (ice) return noise(Math.floor(u * 7), Math.floor(q * 3)) > 0.72 ? I('#ffffff') : noise(Math.floor(u * 9), Math.floor(q * 2) + 7) > 0.7 ? I('#a8dcf4') : I('#cdeefb');
          if (tips && s0 > 0) return mod(q - s0, 1.2) < 0.035 || Math.abs(u - Wd / 2) < 0.02 ? line : mod(u, 0.2) < 0.034 && mod(q, 0.2) < 0.034 ? nut : C;
          if (mod(u, 1.2) < 0.045 || mod(q, 1.2) < 0.04) return line; return mod(u, 0.4) < 0.05 && mod(q, 0.4) < 0.045 ? nut : def.game && noise(x, y) > 0.97 ? I('#ffffff') : C;
        }, id);
      }
      // the crack down the middle of each line
      if (def.style === 'crack') for (const r of w.routes) for (const h of r.holds) { const p = wallPoint(f, h.u, h.s), q = this.px(p.x, p.y, p.z); for (let k = -5; k < 5; k++) { this.dot(q.x, q.y + k, q.d + 0.1, I('#22262e'), id); this.dot(q.x + 1, q.y + k, q.d + 0.1, I('#22262e'), id); } }
    }
    // ---- its sides, top and back. From behind, every other pixel is left out so you can still see who's climbing
    const prof = stops.map((q) => sampleProfile(f.shape.profile, q)), hole = (y: number, x: number, Y: number) => dith && y > 1 && ((x + Y * 2) & 3);
    if (tips) this.arms(at, prof, Wd, id, seen, base); else for (const u of [0, Wd]) for (let j = 0; j < prof.length - 1; j++) { const a = prof[j], b = prof[j + 1]; this.quad(at(u, a.y, a.z), at(u, a.y, back), at(u, b.y, back), at(u, b.y, b.z), (t, v, _i, x, y) => { const h = a.y + (b.y - a.y) * v; return hole(h, x, y) ? 0 : t < 0.1 ? dim(base, 0.8) : t > 0.9 || mod(h, 1.2) < 0.09 ? dark : beam; }, id, -0.02); }
    const last = prof[prof.length - 1]; if (!tips) for (let i = 0; i < us; i++) this.quad(pt(i * wide, f.length), pt((i + 1) * wide, f.length), at((i + 1) * wide, last.y, back), at(i * wide, last.y, back), (_u, v) => (v < 0.12 ? dim(base, 1.12) : v > 0.88 ? dark : ply), id);
    this.sponsor(w, at, last, f.length, id, seen); if (tips && !seen) return;
    if (!seen) {
      this.quad(at(0, 0, back), at(Wd, 0, back), at(Wd, last.y, back), at(0, last.y, back), (u, v, _i, x, y) => { const h = v * last.y; return hole(h, x, y) ? 0 : mod(u * Wd, 1.2) < 0.1 || mod(h, 1.2) < 0.09 ? beam : ply; }, id);
      if (last.z > 0.2) for (let j = 0; j < prof.length - 1; j++) this.quad(at(0, prof[j].y, prof[j].z), at(Wd, prof[j].y, prof[j].z), at(Wd, prof[j + 1].y, prof[j + 1].z), at(0, prof[j + 1].y, prof[j + 1].z), (_u, _v, _i, x, y) => ((x + y * 2 + 2) & 7 ? 0 : dim(base, 0.7)), id);
      return;
    }
    // ---- what the ropes hang from, the clips on a lead line, then the holds: one colour for each route
    if (def.discipline === 'toprope' || def.discipline === 'autobelay' || def.discipline === 'lead') for (const r of w.routes.filter((q, i) => w.routes.findIndex((o) => o.lane[0] === q.lane[0]) === i)) {
      const u = (r.lane[0] + r.lane[1]) / 2, auto = def.discipline === 'autobelay', t = auto ? autoAnchor(f, u) : ropeAnchor(f, u), q = this.px(t.x, t.y, t.z), b = wallPoint(f, u, f.length - 0.1), e = this.px(b.x, b.y, b.z);
      for (let k = 0; k <= 8; k++) for (const o of [0, 1]) this.dot(e.x + ((q.x - e.x) * k) / 8, e.y + ((q.y - e.y) * k) / 8 + o - 1, q.d + 0.05, o ? I('#3b4254') : I('#aab4c6'), id);
      if (auto) { for (let y = -7; y <= 4; y++) for (let x = -4; x <= 4; x++) { const rim = y === -7 || y === 4 || Math.abs(x) === 4; this.dot(q.x + x, q.y + y - 3, q.d + 0.12, rim ? I('#2c1410') : y < -3 ? I('#ff8a5c') : x > 1 ? I('#c43a22') : I('#f2552f'), id); } this.disc(q.x, q.y - 4, q.d + 0.13, 1.6, [255, 236, 170], id); }
      else this.disc(q.x, q.y - 1, q.d + 0.1, 2, [206, 214, 228], id);
      if (def.discipline === 'lead') for (const sq of w.routes.filter((o) => o.lane[0] === r.lane[0]).map((o) => o.quickdraws).sort((a, c) => c.length - a.length)[0]) { const k = boltAt(f, u + 0.18, sq), a = this.px(k.eye.x, k.eye.y, k.eye.z), c = this.px(k.rope.x, k.rope.y, k.rope.z), m = Math.max(2, Math.round(c.y - a.y)), tape = I(['#ff8a2c', '#4ab4ff', '#ffd23c', '#a67cff'][stripNo(r) % 4]); for (let i = -1; i <= m; i++) { const x = a.x + ((c.x - a.x) * i) / m, end = i < 1 || i > m - 2; this.dot(x, a.y + i, a.d + 0.08, end ? I('#e8edf6') : tape, id); this.dot(x + 1, a.y + i, a.d + 0.075, end ? I('#6b7488') : dim(tape, 0.6), id); } }
    }
    for (const r of w.routes) {
      const col = vivid(hex(HOLD_COLORS[r.color]?.hex ?? '#ffffff'), 1.75);
      for (const h of r.holds) { const p = wallPoint(f, h.u, h.s), n = wallNormal(f, h.u, h.s), e = 0.06 + (ice ? iceBump(h.u, h.s) : 0), q = this.px(p.x + n.x * e, p.y + n.y * e, p.z + n.z * e); if (def.style === 'crack' && !h.foot) continue; this.disc(q.x, q.y, q.d + 0.12, h.volume ? 7 : h.foot ? 1.6 : Math.max(2.2, Math.min(4.2, 1.9 + h.size * 1.05)), col, id, h.shape === 'crimp' || h.shape === 'edge' ? 0.62 : h.shape === 'pinch' ? 1.35 : 0.9); }
    }
  }
  private block(at: (u: number, y: number, z: number) => V, u0: number, u1: number, z0: number, z1: number, y0: number, y1: number, C: number, id: number) { const a = at(u0, 0, z0), b = at(u1, 0, z1); this.box(Math.min(a[0], b[0]), y0, Math.min(a[2], b[2]), Math.max(a[0], b[0]), y1, Math.max(a[2], b[2]), [C & 255, (C >> 8) & 255, (C >> 16) & 255], id); }
  /** a round hold: dark rim, a bright spot at the top left */
  private disc(x: number, y: number, z: number, r: number, col: ArrayLike<number>, id: number, sq = 1) {
    const C = ink(col[0], col[1], col[2]), dk = dim(C, 0.36), sh = dim(C, 0.76), hi = ink(col[0] + 90, col[1] + 90, col[2] + 90), R = r + 0.9, X = Math.round(x), Y = Math.round(y);
    for (let j = -Math.ceil(R); j <= Math.ceil(R); j++) for (let i = -Math.ceil(R); i <= Math.ceil(R); i++) { const e = Math.hypot(i, j / sq); if (e > R) continue; this.dot(X + i, Y + j, z, e > r ? dk : r > 2 && i < 0 && j < 0 && e < r * 0.72 && e > r * 0.2 ? hi : i + j > r * 0.75 ? sh : C, id); }
  }

  // ---------- trees, bushes and flowers round the outside
  private garden(R: { x0: number; x1: number; z0: number; z1: number }, st: GameState, n: { x: number; z: number }, ep: ReturnType<typeof entrancePoints>) {
    const W = st.lot.w, H = st.lot.h, P = this.plot, flo = ['#ff5a5a', '#ffe14d', '#ffffff', '#ff8ad0', '#b48aff'];
    for (let i = 0; i < 420; i++) {
      const x = R.x0 + 0.8 + noise(i, 3) * (R.x1 - R.x0 - 1.6), z = R.z0 + 0.8 + noise(i, 7) * (R.z1 - R.z0 - 1.6), o = this.outTo(n, x, z), al = n.x ? z : x, door = n.x ? ep.door.z : ep.door.x;
      if (o > 0.9 && o < 13) continue; if (Math.abs(al - door) < 2 && (x - ep.door.x) * n.x + (z - ep.door.z) * n.z > -1.5) continue; let near = false; for (let q = -1; q <= 1; q++) for (let k = -1; k <= 1; k++) if (isOwned(st, x + q * 1.3, z + k * 1.3)) near = true; if (near) continue;
      const a = turnA(this.turn, x - W / 2, z - H / 2) + turnB(this.turn, x - W / 2, z - H / 2), p = this.px(x, 0, z);
      if (i < 90 && Math.max(P.x0 - x, x - P.x1, P.z0 - z, z - P.z1) > 3 && (a < 2 || noise(i, 5) > 0.45)) this.tree(p.x, p.y, p.d, i, 0.85 + noise(i, 9) * 0.5);
      else if (i < 130) this.leaf(p.x, p.y - 5, p.d + 0.3, 7 + noise(i, 2) * 4, i, 0.8);
      else { const c = I(flo[i % 5]), X = Math.round(p.x), Y = Math.round(p.y); this.dot(X, Y, p.d + 0.05, I('#2f7f1c')); this.dot(X, Y - 1, p.d + 0.06, I('#2f7f1c')); for (const [q, k] of [[0, -3], [-1, -2], [1, -2], [0, -1]]) this.dot(X + q, Y + k, p.d + 0.08, c); this.dot(X, Y - 2, p.d + 0.09, I('#ffb52e')); }
    }
  }
  private leaf(x: number, y: number, z: number, r: number, seed: number, sq = 1) {
    const L = ['#2f8f2a', '#3fae35', '#5fce48', '#1f6f22'].map(I), dk = I('#123f16');
    for (let j = -Math.ceil(r + 1); j <= r + 1; j++) for (let i = -Math.ceil(r + 1); i <= r + 1; i++) { const w = r + (noise(Math.floor(Math.atan2(j, i) * 4) + seed * 9, seed) - 0.5) * 3, e = Math.hypot(i, j / sq); if (e > w + 0.9) continue; const lit = (-i * 0.6 - j * 0.9) / r + (noise(i + seed * 31, j) - 0.5) * 0.9; this.dot(x + i, y + j, z + (Math.sqrt(Math.max(0, w * w - e * e)) / 34) * 0.8 - j * 0.004, e > w ? dk : lit > 0.62 ? L[2] : lit > -0.05 ? L[1] : lit > -0.7 ? L[0] : L[3]); }
  }
  private tree(x: number, y: number, z: number, seed: number, k: number) {
    for (let j = 0; j < 30 * k; j++) for (let i = -3; i <= 3; i++) this.dot(x + i, y - j, z + 0.05, Math.abs(i) === 3 ? I('#3a2412') : i < 0 ? I('#a06a38') : I('#7d4f28'));
    for (const [i, j, r] of [[-11, 40, 12], [11, 42, 12], [0, 34, 13], [-6, 56, 12], [8, 58, 11], [0, 68, 10]]) this.leaf(x + i * k, y - j * k, z + 0.1 + j * 0.006, r * k, seed + i);
  }
}
const s4 = (z: number) => Math.sin(z * 4) * 0.6;
const ALPHA: Record<string, string> = { F: '###|#..|##.|#..|#..', R: '##.|#.#|##.|#.#|#.#', E: '###|#..|##.|#..|###', Z: '###|..#|.#.|#..|###' };
const letters = (s: string) => [...s].flatMap((c, n) => (ALPHA[c] ?? '').split('|').flatMap((r, y) => [...r].flatMap((q, x) => (q === '#' ? [[n * 4 + x, y] as [number, number]] : []))));
/** a name as pixels, in the game's own pixel type */
const said = new Map<string, { w: number; at: [number, number][] }>();
function words(s: string) {
  const ready = document.fonts?.check?.("15px 'Jersey 15'") ?? true, key = s + ready, had = said.get(key); if (had) return had; const c = document.createElement('canvas'); c.width = 320; c.height = 24; const g = c.getContext('2d')!; g.font = "15px 'Jersey 15', monospace"; g.textBaseline = 'middle'; g.fillText(s.toUpperCase(), 2, 12);
  const d = g.getImageData(0, 0, 320, 24).data, at: [number, number][] = []; let w = 0; for (let y = 0; y < 24; y++) for (let x = 0; x < 320; x++) if (d[4 * (y * 320 + x) + 3] > 120) { at.push([x - 2, y - 12]); w = Math.max(w, x - 1); } const out = { w, at }; said.set(key, out); return out;
}
