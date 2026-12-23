// Everything that stays put, painted once into one big picture: grass, street, floors, walls, climbing
// walls with every route on them, and the furniture. Each pixel also remembers how near it is, so
// people can walk behind things, and what it belongs to, so it can be clicked.
import type { GameState } from '../sim/types';
import { OBJ_BY_ID } from '../content/objects';
import { bagSpots, isOwned, objWorldRect } from '../sim/layout';
import { shellHeight } from '../sim/site';
import { wallBrands } from '../sim/sponsors';
import { HX, HY, VY, dim, hex, turnA, turnB } from './iso';
import { Flat, I, LIT, OUT, PANE, Painter, mod, noise, type V } from './paint';
import { pic } from './pics';
import { Shell } from './shell';
import { Town, after, facingOf, type Season } from './town';
import { Walls } from './walls';

/** how high the walls between rooms are cut */
export const ROOM = 1.45;
const MARGIN = 7.4; // how much of the street, out from our own kerb, is in the big picture
export const facing = facingOf;

// ---------- floors: a pattern for each kind of room, in metres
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

/** the bare floor: big slabs of polished concrete */
const slabs: Floor = (() => { const A = I('#dcdad3'), B = I('#d6d4cc'), J = I('#c3c0b6'); return (x, z) => { if (mod(x, 2) < 0.05 || mod(z, 2) < 0.05) return J; return noise(Math.floor(x / 2), Math.floor(z / 2)) > 0.6 ? B : A; }; })();

const KINDS = [0, OUT, LIT, PANE];
export class Room extends Painter {
  canvas = document.createElement('canvas'); private g = this.canvas.getContext('2d')!; private img: ImageData | null = null;
  /** which walls show their climbing side */
  readonly fronts = new Map<number, boolean>(); private walls = new Walls(this); private shell = new Shell(this); readonly town = new Town();
  /** the part of the picture the building covers, and what's behind it: all that needs doing again when something is built */
  private inner = { x: 0, y: 0, w: 0, h: 0, c: new Uint32Array(0), d: new Uint16Array(0), id: new Uint8Array(0) }; // packed small, for phones: how far back to a third of a centimetre, and which of the four kinds of outside it is
  private late: HTMLCanvasElement | null = null;
  /** goes up whenever the street is laid out afresh */
  laid = 0;

  build(st: GameState, turn: number, dirty: (id: number) => number = () => 0, sky: Season = 'dry') {
    this.turn = turn; this.late = null; const fresh = this.town.lay(st, turn, sky), p = this.town.plot, n = this.inner;
    if (fresh) {
      this.laid++; const H = shellHeight(st) + 1.2, head = Math.max(300, Math.ceil(H * VY) - 150), box = (x0: number, z0: number, x1: number, z1: number) => { const c = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => [turnA(turn, x, z), turnB(turn, x, z)]), s = c.map(([a, b]) => (a - b) * HX), t = c.map(([a, b]) => (a + b) * HY); return { x0: Math.min(...s), x1: Math.max(...s), y0: Math.min(...t), y1: Math.max(...t) }; };
      const o = box(p.x0 - 2.3 - MARGIN, p.z0 - 2.3 - MARGIN, p.x1 + 2.3 + MARGIN, p.z1 + 2.3 + MARGIN), w = Math.ceil(o.x1 - o.x0), h = Math.ceil(o.y1 - o.y0) + head; this.ox = Math.round(-o.x0); this.oy = Math.round(-o.y0) + head;
      if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.c = new Uint32Array(w * h); this.d = new Float32Array(w * h); this.id = new Int32Array(w * h); this.canvas.width = w; this.canvas.height = h; this.img = new ImageData(new Uint8ClampedArray(this.c.buffer), w, h); }
      this.town.paint(this);
      const S = p.slab, q = box(S.x0 - 1.6, S.z0 - 1.6, S.x1 + 1.6, S.z1 + 1.6); n.x = Math.max(0, Math.floor(q.x0) + this.ox); n.y = Math.max(0, Math.floor(q.y0 - H * VY) + this.oy); n.w = Math.min(w, Math.ceil(q.x1) + this.ox) - n.x; n.h = Math.min(h, Math.ceil(q.y1) + this.oy) - n.y; const m = n.w * n.h; if (m !== n.c.length) { n.c = new Uint32Array(m); n.d = new Uint16Array(m); n.id = new Uint8Array(m); }
      for (let y = 0; y < n.h; y++) { const a = (y + n.y) * w + n.x, b = y * n.w; n.c.set(this.c.subarray(a, a + n.w), b); for (let x = 0; x < n.w; x++) { n.d[b + x] = (this.d[a + x] + 100) * 300; n.id[b + x] = Math.max(0, KINDS.indexOf(this.id[a + x])); } }
    } else for (let y = 0; y < n.h; y++) { const a = (y + n.y) * this.w + n.x, b = y * n.w; this.c.set(n.c.subarray(b, b + n.w), a); for (let x = 0; x < n.w; x++) { this.d[a + x] = n.d[b + x] / 300 - 100; this.id[a + x] = KINDS[n.id[b + x]]; } }
    this.fronts.clear(); this.floors(st); this.shell.draw(st, sky); this.rooms(st);
    for (const o of st.objects) this.object(o.type, o.x, o.z, o.rot, o.id, dirty(o.id));
    for (const b of bagSpots(st)) { const q = this.px(b.x, b.y, b.z); this.stamp(pic(['bagA', 'bagB', 'bagC'][b.k % 3], b.k & 3), q.x, q.y, q.d, 0); }
    this.walls.draw(st, wallBrands(st)); this.shell.fittings(st);
    if (fresh) this.g.putImageData(this.img!, 0, 0); else this.g.putImageData(this.img!, 0, 0, n.x, n.y, n.w, n.h);
  }
  /** the same picture's night: made the first time it's wanted */
  day() { this.late = null; }
  get night() { return (this.late ??= after(this, this.town)); }

  private floors(st: GameState) {
    const W = st.lot.w, H = st.lot.h, S = this.town.plot.slab, n = this.inner;
    for (let y = n.y; y < n.y + n.h; y++) for (let x = n.x, i = y * this.w + n.x; x < n.x + n.w; x++, i++) { const f = this.floorAt(x + 0.5, y + 0.5), X = f.x, Z = f.z; if (X < S.x0 || Z < S.z0 || X >= W || Z >= H || X < 0 || Z < 0 || !isOwned(st, X, Z)) continue; const z = st.zones[Math.floor(Z) * W + Math.floor(X)]; this.c[i] = (FLOORS[z] ?? slabs)(X, Z); this.d[i] = this.px(X, 0, Z).d - 0.02; this.id[i] = 0; }
  }

  private object(type: string, x: number, z: number, rot: number, id: number, dirt: number) {
    const def = OBJ_BY_ID[type], r = objWorldRect({ x, z, rot }, def), p = this.px((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2), s = pic(type, facing(rot, this.turn));
    // a soft shadow on the floor beside it
    this.shade(r.x0 + 0.1, r.z0 + 0.1, r.x1 - 0.1, r.z1 - 0.1, 0.8);
    if (s) this.stamp(s, p.x, p.y, p.d, id); else this.box(r.x0 + 0.1, 0, r.z0 + 0.1, r.x1 - 0.1, 0.9, r.z1 - 0.1, [204, 119, 68], id);
    if (dirt > 0.6) for (let i = 0; i < 9; i++) { const q = this.px(r.x0 + noise(id, i) * (r.x1 - r.x0), 0.02, r.z0 + noise(i, id) * (r.z1 - r.z0)); this.dot(q.x, q.y, q.d + 0.4, I('#8a7a4a'), id); }
  }

  // ---------- walls between rooms: plaster over a painted dado with dark wood rails, cut off at chest height
  private pane = new Map<string, Flat>();
  private partition(kind: 'wall' | 'window') {
    const had = this.pane.get(kind); if (had) return had; const h = Math.round(ROOM * VY), b = new Flat(24, h), P = I('#f6f1e6'), P2 = I('#ece6d8'), D = I('#2f8f86'), D2 = I('#277a73'), W = I('#7a4e2c'), W2 = I('#a06c40'), F = I('#33475c');
    for (let y = 0; y < h; y++) for (let x = 0; x < 24; x++) b.dot(x, y, noise(x >> 2, y >> 1) > 0.88 ? P2 : P); const e = kind === 'window' ? 25 : 31; b.rect(0, 4, 24, e - 4, D); for (let x = 5; x < 24; x += 6) b.rect(x, 5, 1, e - 6, D2); b.rect(0, e, 24, 2, W); b.rect(0, e + 1, 24, 1, W2); b.rect(0, 0, 24, 4, W); b.rect(0, 3, 24, 1, W2);
    if (kind === 'window') { b.rect(0, e + 2, 24, h - e - 2, F); b.rect(1, e + 3, 22, h - e - 3, I('#bfeaf8'), 2); for (let y = e + 3; y < h; y++) b.rect(4 + ((y - e) >> 1), y, 3, 1, I('#ffffff'), 2); }
    this.pane.set(kind, b); return b;
  }
  private rooms(st: GameState) {
    const t = 0.07, W = I('#8a5a34'), W2 = I('#a8744a'), DK = hex('#2b3644');
    for (const p of st.partitions) {
      const dx = p.dir === 0 ? 1 : 0, dz = 1 - dx, nx = dz, nz = dx, a = [p.x, p.z], b = [p.x + dx, p.z + dz], s = turnA(this.turn, nx, nz) + turnB(this.turn, nx, nz) > 0 ? 1 : -1, k = turnA(this.turn, nx, nz) * s > 0 ? 0.8 : 0.97, f = (c: number[], d: number, y: number): V => [c[0] + nx * d * s, y, c[1] + nz * d * s];
      if (p.door) { this.quad(f(a, 0.24, 0.012), f(b, 0.24, 0.012), f(b, -0.24, 0.012), f(a, -0.24, 0.012), (_u, v) => (v < 0.12 || v > 0.88 ? W : W2)); for (const c of [a, b]) { const i = c === a ? 0.035 : -0.035, x = c[0] + dx * i, z = c[1] + dz * i; this.box(x - 0.055 - nx * 0.04, 0, z - 0.055 - nz * 0.04, x + 0.055 + nx * 0.04, ROOM + 0.02, z + 0.055 + nz * 0.04, DK); } continue; }
      this.hang(this.partition(p.window ? 'window' : 'wall'), f(a, t, 0), f(b, t, 0), 0, 0, k);
      this.quad(f(a, t + 0.02, ROOM), f(b, t + 0.02, ROOM), f(b, -t - 0.02, ROOM), f(a, -t - 0.02, ROOM), W2, 0, 0.004); this.quad(f(a, t + 0.02, ROOM - 0.06), f(b, t + 0.02, ROOM - 0.06), f(b, t + 0.02, ROOM), f(a, t + 0.02, ROOM), W, 0, 0.004);
      // the end of a wall that stops in the open
      for (const [c, o] of [[a, -1], [b, 1]] as const) { if (turnA(this.turn, dx * o, dz * o) + turnB(this.turn, dx * o, dz * o) <= 0) continue; this.quad([c[0] - nx * t, 0, c[1] - nz * t], [c[0] + nx * t, 0, c[1] + nz * t], [c[0] + nx * t, ROOM, c[1] + nz * t], [c[0] - nx * t, ROOM, c[1] - nz * t], (_u, v) => dim(v > 0.95 || v < 0.09 ? W : v < 0.72 ? I('#2f8f86') : I('#f6f1e6'), 0.86), 0, -0.01); }
    }
  }
}
