// Climbing walls for the pixel view: the mats and what you land in, the face with every fold and facet
// where it really is, holds in their own shapes, and all the things bolted on. It draws from the same
// numbers as the 3D game (src/climbing/*), so a hold or a hand is in the same place in both looks.
import type { Brand } from '../content/brands';
import { HOLD_COLORS } from '../content/walls';
import { autoAnchor, boltAt, ropeAnchor } from '../climbing/anchors';
import { BOARD_TONES, RUNGS, SPRAY, boardLayout, rungS } from '../climbing/boards';
import { DECK, EDGE, RIM, SURFACE, WALK, depthOf } from '../climbing/landing';
import { MOULDS } from '../climbing/moulds';
import { stripNo, type Hold, type Route } from '../climbing/routes';
import { biteShape } from '../climbing/bites';
import { ROOM as ICE, crackAt, iceBump, isSpecial } from '../climbing/special';
import { VOLUME_HUES, VOLUME_R, cornerReturn, gameHolds, matSpan, placeVolumes } from '../climbing/wallExtras';
import { wallFrame, wallLocalToWorld, wallNormal, wallPoint, wallUp, type WallFrame } from '../climbing/wallFrame';
import { frontDir, surfaceLocal } from '../climbing/wallGeometry';
import type { ClimbWall, GameState } from '../sim/types';
import { RNG, V3, clamp } from '../util/math';
import { HX, HY, KD, VY, dim, hex, ink, turnA, turnB, vivid } from './iso';
import { I, mix, mod, noise, words, type Paint, type V } from './paint';
import type { Room } from './room';

/** darker the way timber goes darker: the red goes last */
const shade = (c: number, k: number) => (k >= 1 ? dim(c, k) : ink((c & 255) * (k + (1 - k) * 0.16), ((c >> 8) & 255) * (k - (1 - k) * 0.02), ((c >> 16) & 255) * (k - (1 - k) * 0.1)));
/** the glint that crosses a sheet of glass, the same whether it's over the room or over somebody in it */
export const GLASS = I('#cef0ff'), glint = (x: number, y: number) => { const g = mod(x * 2 + y * 3, 97); return g < 7 || (g > 11 && g < 14) ? 0.34 : 0.13; };
/** the freezer's glass box: the top of the frame, and the rail across the middle */
export const freezerTop = (f: WallFrame) => f.height + ICE.over, freezerRail = (f: WallFrame) => 0.62 + (freezerTop(f) - 0.62) * 0.48;

const PLY = I('#e2b574'), BEAM = I('#9c6b38'), DARK = I('#6f4a26'), LIP = I('#7a4c26'), INK = I('#22262e'), HOLE = I('#2a1a16'), BITTEN = I('#ffe3a8'), BITTEN2 = I('#c98f4a'), COLD = I('#e9f3f9'), COLD2 = I('#c4d8e6'), WHITE = I('#ffffff');
const MATS: Record<string, string> = { kids: '#38b558', training: '#3e4763', boulder: '#2f6fe0' }, ROPED = '#7a4fc0';
const HUES = HOLD_COLORS.map((c) => { const q = vivid(hex(c.hex), 1.75); return ink(q[0], q[1], q[2]); }), VOLS = VOLUME_HUES.map((c) => (c === '#3a4049' ? I('#667089') : ink(...vivid(hex(c), 1.45)))); // (the near-black one would read as a hole)
const TONES = BOARD_TONES.map(I), ICES = ['#4aa3d4', '#74c3e8', '#9ddcf5', '#c6eefc', '#f1fcff'].map(I), ROCK = ['#6b4224', '#8a5730', '#a56c3e', '#bb834f', '#d09c66'].map(I);
const FOAM = ['#2f9fa6', '#ff7a3c', '#fbf0d6', '#ffc22f', '#3364a0', '#e8452f'].map(I);

/** pictures of ice and rock that only depend on where you are on the wall, worked out once */
const faces = new Map<string, { w: number; h: number; c: Uint32Array }>();
function faceMap(key: string, W: number, L: number, paint: (u: number, s: number) => number) {
  const had = faces.get(key); if (had) return had; const w = Math.ceil(W * 34), h = Math.ceil(L * 34), c = new Uint32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c[y * w + x] = paint((x + 0.5) / 34, (y + 0.5) / 34);
  if (faces.size > 24) faces.clear(); const out = { w, h, c }; faces.set(key, out); return out;
}

export class Walls {
  private f!: WallFrame; private w!: ClimbWall; private id = 0; private seen = true; private W = 0; private base = 0; private brand: Brand | undefined; private o = new V3(); private n = new V3();
  constructor(private R: Room) {}

  draw(st: GameState, brands: Map<number, Brand>) {
    this.posts(st.walls);
    for (const w of st.walls) if (w.type) this.wall(w, st.walls, brands.get(w.id));
    // glass goes on last, over whatever stands behind it
    for (const w of st.walls) if (w.type && wallFrame(w).def.room) { this.take(w); this.freezer(); if (!this.seen) this.shown(this.ice(), 0.55); }
    this.mark = new Int32Array(0); // as big as the picture, so not kept
  }
  private take(w: ClimbWall) { const d = frontDir(w.rot), R = this.R; this.w = w; this.f = wallFrame(w); this.id = -w.id - 2; this.W = w.width; this.seen = turnA(R.turn, d.x, d.z) + turnB(R.turn, d.x, d.z) > 0; }

  // ---------- places on the wall
  private at = (u: number, y: number, z: number): V => { const o = wallLocalToWorld(this.f, u, y, z, this.o); return [o.x, o.y, o.z]; };
  /** on the face, or standing off it */
  private on = (u: number, s: number, out = 0): V => { const p = wallPoint(this.f, u, s, this.o); if (out) { const n = wallNormal(this.f, u, s, this.n); return [p.x + n.x * out, p.y + n.y * out, p.z + n.z * out]; } return [p.x, p.y, p.z]; };
  /** how bright something facing this way is */
  private lit(x: number, y: number, z: number) { return Math.min(1.16, 0.66 + 0.42 * Math.max(0, turnA(this.R.turn, x, z) * 0.12 + y * 0.8 + turnB(this.R.turn, x, z) * 0.58)); }
  private quad(a: V, b: V, c: V, d: V, paint: Paint, push = 0) { this.R.quad(a, b, c, d, paint, this.id, push); }
  private mark = new Int32Array(0); private stamp = 0;
  /** tint what's already there, once, and leave it no nearer: glass, or a panel you can see through */
  private veil(C: number, k: number | ((x: number, y: number) => number)): Paint {
    const R = this.R; if (this.mark.length !== R.c.length) this.mark = new Int32Array(R.c.length); const n = ++this.stamp, m = this.mark; return (_u, _v, i, x, y) => { if (m[i] !== n) { m[i] = n; R.c[i] = mix(R.c[i], C, typeof k === 'number' ? k : k(x, y)); } return 0; };
  }
  private block(u0: number, u1: number, z0: number, z1: number, y0: number, y1: number, C: number) { this.R.block(this.at, u0, u1, z0, z1, y0, y1, C, this.id); }
  private line(a: V, b: V, C: number, wide = 1, push = 0.03, under = 0) { this.R.line(a, b, C, wide, push, under, this.id); }
  /** words along a wall: from u0 to u1 at height y, `z` out */
  private print(text: string[], u0: number, u1: number, y: number, z: number, C: number, each = 0) { this.R.print(text, this.at(u0, y, z), this.at(u1, y, z), C, this.id, each); }

  private wall(w: ClimbWall, all: ClimbWall[], brand?: Brand) {
    this.take(w); this.brand = brand; const { f, W } = this, def = f.def; this.R.fronts.set(w.id, this.seen);
    this.base = def.tilts && /^#(c8a57a|c9b08c|d9b98a|e3c79a)$/i.test(w.color) ? I('#aeb4c4') : mix(ink(...vivid(hex(w.color), 1.5)), I('#fff4dc'), 0.16);
    if (def.landing) this.landing(); else if (f.matH > 0.1) this.mat(all);
    if (!this.seen && !isSpecial(def)) this.faint(() => this.set(), 0.5); // from behind they show through the panels, with whoever's climbing in front
    if (def.tilts) { this.ram(); if (!this.seen) { this.sponsor(); return; } this.face(); } else { if (this.seen) this.face(); this.body(); if (!this.seen && def.style === 'crack') this.shown(this.rock(), 0.42); }
    for (const e of def.tilts ? [] : [0, W]) this.corner(all, e);
    if (!def.room && !def.landing && !def.tilts) this.upTop();
    this.sponsor(); if (!this.seen) return;
    this.gear();
    if (!isSpecial(def)) this.set();
  }
  /** draw something as a tint over what's there already, no nearer than it was */
  private faint(draw: () => void, k: number) {
    const { R, f, W, at } = this, q = [0, W].flatMap((u) => [0, f.height + 0.3].flatMap((y) => [f.minZ - 0.3, f.maxZ + 0.5].map((z) => R.px(...at(u, y, z))))), x0 = Math.max(0, Math.floor(Math.min(...q.map((p) => p.x))) - 12), x1 = Math.min(R.w, Math.ceil(Math.max(...q.map((p) => p.x))) + 12), y0 = Math.max(0, Math.floor(Math.min(...q.map((p) => p.y))) - 12), y1 = Math.min(R.h, Math.ceil(Math.max(...q.map((p) => p.y))) + 12), w = x1 - x0; if (w <= 0 || y1 <= y0) return;
    const c = new Uint32Array(w * (y1 - y0)), d = new Float32Array(c.length), id = new Int32Array(c.length); for (let y = y0; y < y1; y++) { const a = y * R.w + x0, o = (y - y0) * w; c.set(R.c.subarray(a, a + w), o); d.set(R.d.subarray(a, a + w), o); id.set(R.id.subarray(a, a + w), o); }
    draw(); for (let y = y0; y < y1; y++) { const a = y * R.w + x0, o = (y - y0) * w; for (let x = 0; x < w; x++) if (R.c[a + x] !== c[o + x]) R.c[a + x] = mix(c[o + x], R.c[a + x], k); R.d.set(d.subarray(o, o + w), a); R.id.set(id.subarray(o, o + w), a); }
  }
  /** whatever there is to hold on to */
  private set() {
    const { w, W } = this, def = this.f.def;
    if (def.style === 'rungs') this.rungs(); else if (def.style !== 'free') { if (!w.bare) for (const h of boardLayout(def, W, w.id)) this.grip(h.u, h.s, h.shape, h.size, h.rot, h.tone >= 10 ? HUES[SPRAY[h.tone - 10]] : TONES[h.tone]); }
    else this.holds();
  }

  // ---------- underfoot
  /** A padded slab: its outline seen from above, in wall coordinates. */
  private slab(ps: [number, number][], h: number, top: (u: number, z: number, x: number, y: number) => number, side: number) {
    const R = this.R, at = this.at, n = ps.length, cu = ps.reduce((a, p) => a + p[0], 0) / n, cz = ps.reduce((a, p) => a + p[1], 0) / n;
    ps.forEach((p, i) => {
      const q = ps[(i + 1) % n], a = at(p[0], 0, p[1]), b = at(q[0], 0, q[1]); R.tri(at(p[0], h, p[1]), at(q[0], h, q[1]), at(cu, h, cz), p, q, [cu, cz], (u, z, _i, x, y) => top(u, z, x, y), this.id, 0.005);
      const c = at(cu, 0, cz); let nx = b[2] - a[2], nz = a[0] - b[0]; const l = Math.hypot(nx, nz) || 1; if ((a[0] - c[0]) * nx + (a[2] - c[2]) * nz < 0) { nx = -nx; nz = -nz; } if (turnA(R.turn, nx, nz) + turnB(R.turn, nx, nz) <= 0) return;
      const C = dim(side, 0.66 + 0.2 * Math.max(0, turnB(R.turn, nx, nz) / l)); this.quad(at(p[0], 0, p[1]), at(q[0], 0, q[1]), at(q[0], h, q[1]), at(p[0], h, p[1]), (_t, v) => (v > 0.86 ? dim(C, 1.35) : v < 0.12 ? dim(C, 0.7) : C));
    });
  }
  private mat(all: ClimbWall[]) {
    const { f, w } = this, { span, low, high } = matSpan(w, f, all), wide = span[1] - span[0]; if (wide < 0.2) return;
    const D = depthOf(f), nx = Math.max(1, Math.round(wide / 2.4)), nz = Math.max(1, Math.round(D / 2.1)), cut = Math.min(0.95, (wide / nx) * 0.45, (D / nz) * 0.6), a = low ? cut : 0, b = high ? cut : 0;
    const M = I(MATS[f.def.discipline] ?? ROPED), M2 = dim(M, 0.92), seam = dim(M, 0.66), rim = dim(M, 1.24), dust = mix(M, WHITE, 0.3), tw = wide / nx, tz = D / nz;
    this.slab([[span[0], 0], ...(f.shape.fold < 0 ? [[this.W / 2, f.shape.fold]] : []), [span[1], 0], [span[1], D - b], [span[1] - b, D], [span[0] + a, D], [span[0], D - a]].filter((p, i, q) => { const r = q[(i + 1) % q.length]; return p[0] !== r[0] || p[1] !== r[1]; }) as [number, number][], f.matH, (u, z, x, y) => {
      const q = u - span[0], i = Math.floor(q / tw), j = Math.floor(z / tz), mu = Math.min(mod(q, tw), tw - mod(q, tw)), mz = Math.min(mod(z, tz), tz - mod(z, tz)), out = Math.min(q, wide - q, D - z, a && q < a ? (q + (D - z) - a) * 0.7 : 9, b && wide - q < b ? (wide - q + (D - z) - b) * 0.7 : 9);
      if (out < 0.075) return rim; if (mu < 0.035 || mz < 0.035 || mu + mz < 0.13) return seam;
      return noise(x >> 1, y) > 0.985 - 0.02 * Math.exp(-z) ? dust : (i + j) & 1 ? M : M2;
    }, M);
  }

  /** the foam pit, the airbag or the pool, with a deck along the wall and a walkway to it */
  private landing() {
    const { f, W, at, brand } = this, kind = f.def.landing!, D = depthOf(f), P = I(MATS.boulder), P2 = dim(P, 0.92), seam = dim(P, 0.66), u0 = WALK, e = EDGE[kind], S = SURFACE[kind], bg = brand ? I(brand.bg) : 0, fg = brand ? I(brand.ink) : I('#fff3dc');
    this.slab([[0, 0], [W, 0], [W, DECK], [0, DECK]], f.matH, (u, z) => (mod(u, W / Math.max(2, Math.round(W / 2.2))) < 0.05 || z > DECK - 0.05 ? seam : Math.floor(u / (W / Math.max(2, Math.round(W / 2.2)))) & 1 ? P : P2), P);
    this.slab([[0, DECK], [u0, DECK], [u0, D], [0, D]], f.matH, (u, z) => (u < 0.06 || u > u0 - 0.06 || z > D - 0.07 ? dim(P, 1.24) : mod(z - DECK, 2) < 0.05 ? seam : Math.floor((z - DECK) / 2) & 1 ? P2 : P), P);
    this.block(0.06, u0 - 0.06, D + 0.02, D + 0.34, 0, f.matH * 0.5, I('#3b4254'));
    const rim = (C: number, y: number) => { this.block(u0, W, DECK, DECK + RIM * 0.5, 0, y, C); this.block(u0, u0 + RIM, DECK, D, 0, y, C); this.block(W - RIM, W, DECK, D, 0, y, C); this.block(u0, W, D - RIM, D, 0, y, C); }, floor = (y: number, paint: Paint, push = 0) => this.quad(at(u0 + RIM, y, DECK + RIM * 0.5), at(W - RIM, y, DECK + RIM * 0.5), at(W - RIM, y, D - RIM), at(u0 + RIM, y, D - RIM), paint, push), iw = W - u0 - RIM * 2, id = D - DECK - RIM * 1.5;
    // what it says on the side that faces the room
    const label = (text: string, y: number, h: number, z: number, fg = brand ? I(brand.ink) : I('#fff3dc')) => { if (brand) this.quad(at(u0 + 0.3, y - h / 2, z), at(W - 0.3, y - h / 2, z), at(W - 0.3, y + h / 2, z), at(u0 + 0.3, y + h / 2, z), bg, 0.03); this.print(brand ? [brand.name, brand.short] : [text, text.split(' · ')[0]], u0 + 0.2, W - 0.2, y, z, fg, brand ? 26 : 0); };
    if (kind === 'pit') {
      const C = I('#1f9088'); rim(C, e); floor(0.12, I('#1c2836')); if (this.seen) label('FOAM PIT', e / 2, e * 0.66, D);
      const a = 0.24, nu = Math.floor(iw / (a * 0.9)), nz = Math.floor(id / (a * 0.9)); // big enough at this scale to read as cubes
      for (let k = 0; k < 2; k++) for (let j = 0; j < nz; j++) for (let i = 0; i < nu; i++) {
        const r = (q: number) => noise(i * 13 + q * 7 + k * 131, j * 17 + q + k * 57); if (k && r(9) > 0.55) continue;
        const u = u0 + RIM + ((i + 0.5 + (r(1) - 0.5) * 0.7) / nu) * iw, z = DECK + RIM * 0.5 + ((j + 0.5 + (r(3) - 0.5) * 0.7) / nz) * id, y = S - (k ? 0.02 : 0.15) + (r(2) - 0.5) * 0.12, C1 = dim(FOAM[Math.floor(r(4) * 5.999)], 0.92 + r(5) * 0.12 - (k ? 0 : 0.1)); this.block(u - a / 2, u + a / 2, z - a / 2, z + a / 2, y - a, y, C1);
      }
    } else if (kind === 'bag') {
      const A = brand ? bg : I('#f0592a'), B = dim(A, 0.9), dk = dim(A, 0.7), n = Math.round((W - u0) / 1.3), cu = (u0 + W) / 2, cz = (DECK + D) / 2, ring = brand ? 0 : I('#fdf0d8'), g = 0.1;
      this.block(u0 + 0.02, W - 0.02, DECK + 0.04, D, 0, 0.12, dk); this.slab([[u0 + g, DECK], [W - g, DECK], [W, DECK + g], [W, D - g], [W - g, D], [u0 + g, D], [u0, D - g], [u0, DECK + g]], S, (u, z) => {
        const q = (u - u0) / ((W - u0) / n), r = Math.hypot(u - cu, z - cz) / (D - DECK), edge = Math.min(u - u0, W - u, z - DECK, D - z); if (edge < 0.07) return dim(A, 1.2);
        if (ring) for (const k of [0.4, 0.27, 0.14]) if (Math.abs(r - k) < 0.022) return ring; if (ring && r < 0.05) return ring; return mod(q, 1) < 0.05 ? dk : Math.floor(q) & 1 ? A : B;
      }, A);
      for (let i = 1; i < n; i++) { const u = u0 + ((W - u0) * i) / n; this.line(at(u, 0.05, D), at(u, S - 0.06, D), dk, 1, 0.02); } if (this.seen) label('AIM HERE', S * 0.46, S * 0.5, D);
      if (brand) this.flat(brand.name, cu, S, cz, fg);
      // the blower that keeps it up
      this.block(W - 0.55, W - 0.08, DECK - 0.62, DECK - 0.2, f.matH, f.matH + 0.42, I('#f6b52a')); const c = this.R.px(...at(W - 0.31, f.matH + 0.21, DECK - 0.2)); if (this.seen) this.R.disc(c.x, c.y, c.d + 0.05, 3.4, [44, 50, 62], this.id);
    } else {
      const T = I('#d3edf4'), G = I('#8fc4d6'), cap = I('#ffffff'), wat = ['#20add6', '#25b6de', '#7fe6f6'].map(I); rim(T, e - 0.05);
      if (this.seen) this.quad(at(u0, 0, D), at(W, 0, D), at(W, e - 0.05, D), at(u0, e - 0.05, D), (u, v) => (mod(u * (W - u0), 0.25) < 0.04 || mod(v * e, 0.2) < 0.04 ? dim(G, 0.9) : dim(T, 0.9)), 0.01);
      const lip = (a: number, b: number, c: number, d: number) => this.block(a, b, c, d, e - 0.06, e, cap); lip(u0 - 0.03, W + 0.03, DECK - 0.02, DECK + RIM * 0.5 + 0.03); lip(u0 - 0.03, u0 + RIM + 0.03, DECK, D); lip(W - RIM - 0.03, W + 0.03, DECK, D); lip(u0 - 0.03, W + 0.03, D - RIM - 0.03, D + 0.05);
      // light on the bottom: a net of bright lines
      floor(S, (a, b) => { const x = a * iw * 1.5, z = b * id * 1.5; let p = 9, q = 9; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const X = Math.floor(x) + i, Z = Math.floor(z) + j, e = Math.hypot(X + 0.15 + noise(X, Z) * 0.7 - x, Z + 0.15 + noise(Z + 40, X) * 0.7 - z); if (e < p) { q = p; p = e; } else q = Math.min(q, e); } return q - p < 0.09 ? wat[2] : noise(Math.floor(x * 0.6), Math.floor(z * 0.6)) > 0.7 ? wat[0] : wat[1]; });
      if (this.seen) label('DEEP WATER · NO DIVING', e * 0.45, e * 0.6, D + 0.01, brand ? fg : I('#0b4f78'));
      // the way out
      const lu = W - 0.75, rail = I('#eef3fa'), rd = I('#7c8a9e'); for (const s of [-0.22, 0.22]) { const p = ([[e - 0.3, D - RIM - 0.12], [e + 0.7, D - RIM], [e + 0.7, D - 0.05], [0.02, D + 0.11]] as const).map(([y, z]) => at(lu + s, y, z)); for (let i = 0; i < 3; i++) this.line(p[i], p[i + 1], rail, 1, 0.08, rd); } for (const y of [0.2, 0.42]) this.line(at(lu - 0.22, y, D + 0.1), at(lu + 0.22, y, D + 0.1), rail, 1, 0.09, rd);
    }
  }
  /** a name laid flat on top of something, reading along the wall */
  private flat(text: string, u: number, y: number, z: number, C: number) {
    const R = this.R, t = words(text), a = R.px(...this.at(u, y, z)), b = R.px(...this.at(u + 1, y, z)), c = R.px(...this.at(u, y, z + 1)), s = b.x < a.x ? -1 : 1, k = Math.min(2, (this.W * 0.62 * HX) / t.w), set = new Set(t.at.map(([x, q]) => x + q * 512)), hw = (t.w * k) / 2 / HX, hz = (9 * k) / HY / 2;
    this.quad(this.at(u - hw * s, y, z - hz), this.at(u + hw * s, y, z - hz), this.at(u + hw * s, y, z + hz), this.at(u - hw * s, y, z + hz), (p, q) => (set.has(Math.floor(p * t.w) + Math.floor((q - 0.5) * 18) * 512) ? C : 0), 0.02); void c;
  }

  // ---------- the face
  private face() {
    const { f, w, W, base, on } = this, def = f.def, relief = f.shape.relief, us = relief ? relief.cols : f.shape.fold ? [0, W / 2, W] : [0, W], ss = relief ? relief.rows : f.shape.profile.reduce((a, g) => [...a, a[a.length - 1] + g.len], [0]);
    const ice = def.style === 'ice', map = ice ? this.ice() : def.style === 'crack' ? this.rock() : null, ref = wallNormal(f, W / 2, 0.3, new V3());
    const patch = (ps: [number, number][]) => {
      const [a, b, c] = ps.map(([u, s]) => on(u, s)), e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(n[0], n[1], n[2]) || 1, k = (n[0] * ref.x + n[2] * ref.z < 0 ? -1 : 1) / l;
      const R = this.R, turned = (turnA(R.turn, n[0] * k - ref.x, n[2] * k - ref.z) - turnB(R.turn, n[0] * k - ref.x, n[2] * k - ref.z)) * 0.707, C = shade(base, clamp(this.lit(n[0] * k, n[1] * k, n[2] * k) * (1 - 0.42 * turned), 0.5, 1.2)), C2 = dim(C, 0.965), line = shade(C, 0.8), nut = shade(C, 0.68), low = shade(C, 0.86), foot = f.matH + 0.13, tilt = def.tilts && ps[0][1] > 0;
      const paint: Paint = map ? (u, s) => map.c[Math.min(map.h - 1, Math.max(0, Math.floor(s * 34))) * map.w + Math.min(map.w - 1, Math.max(0, Math.floor(u * 34)))] : tilt ? (u, s) => (mod(s - ps[0][1], 1.2) < 0.035 || Math.abs(u - W / 2) < 0.02 ? line : mod(u, 0.2) < 0.034 && mod(s, 0.2) < 0.034 ? nut : C)
        : (u, s) => (s < foot ? low : mod(u, 1.2) < 0.045 || mod(s, 1.2) < 0.04 ? line : mod(u, 0.4) < 0.05 && mod(s, 0.4) < 0.045 ? nut : (Math.floor(u / 1.2) + Math.floor(s / 1.2)) & 1 ? C : C2);
      this.R.tri(a, b, c, ps[0], ps[1], ps[2], paint, this.id, 0);
    };
    for (let j = 0; j < ss.length - 1; j++) for (let i = 0; i < us.length - 1; i++) {
      const a: [number, number] = [us[i], ss[j]], b: [number, number] = [us[i + 1], ss[j]], c: [number, number] = [us[i + 1], ss[j + 1]], d: [number, number] = [us[i], ss[j + 1]];
      if (relief && (i + j) & 1) { patch([a, b, d]); patch([b, c, d]); } else { patch([a, b, c]); patch([a, c, d]); }
    }
    if (map) return; const edge = dim(base, 0.62); // a line where the sheets end
    for (const u of [0, W]) for (let j = 0; j < ss.length - 1; j++) this.line(on(u, ss[j]), on(u, ss[j + 1]), edge, 1, 0.01);
    if (!def.tilts) for (let i = 0; i < us.length - 1; i++) this.line(on(us[i], f.length), on(us[i + 1], f.length), LIP, 2, 0.02); void w;
  }
  /** a frozen waterfall: milky where it has built up in layers, deep blue in the hollows between */
  private ice() {
    const { W, f } = this; return faceMap(`ice|${W}|${f.length}`, W, f.length, (u, s) => {
      if (u < 0.15 || u > W - 0.15) return u < 0.03 || u > W - 0.03 ? COLD2 : COLD; const b = iceBump(u, s), side = iceBump(u + 0.05, s) - iceBump(u - 0.05, s), x = Math.floor(u * 34), y = Math.floor(s * 34);
      const milk = clamp((b - 0.075) * 7 + 0.3 * Math.sin(u * 2.7 + Math.sin(s * 0.8) * 1.4), 0, 1), run = noise(x, Math.floor(s * 1.6 + noise(x, 3) * 5)); // water runs straight down, so the marks do too
      const t = 0.7 + milk * 2.9 - side * 26 + (run > 0.84 ? 0.9 : run < 0.12 ? -0.7 : 0) + (((x + y * 2) & 3) - 1.5) * 0.12; return ICES[clamp(Math.round(t), 0, 4)];
    });
  }
  /** what's on the front, faint through the panels from behind */
  private shown(m: ReturnType<Walls['ice']>, k: number) {
    const { W, f, at, R } = this, back = f.minZ - 0.3, H = this.on(0, f.length)[1], bays = Math.max(2, Math.round(W / 1.2)), bay = (W - 0.09) / bays, done = new Set<number>();
    this.quad(at(0, 1, back), at(W, 1, back), at(W, H, back), at(0, H, back), (u, v, i) => { const a = u * W, h = 1 + v * (H - 1); if (mod(a, bay) < 0.09 || mod(h, 1.22) < 0.085 || done.has(i)) return 0; done.add(i); R.c[i] = mix(R.c[i], m.c[Math.min(m.h - 1, Math.floor(h * 34)) * m.w + Math.min(m.w - 1, Math.floor(a * 34))], k); return 0; }, 0.02);
  }
  /** brown sculpted rock, split from top to bottom up the middle of every line */
  private rock() {
    const { W, f, w } = this, cs = w.routes.map((r) => (r.lane[0] + r.lane[1]) / 2).sort((a, b) => a - b); return faceMap(`rock|${w.id}|${W}|${f.length}|${cs.join()}`, W, f.length, (u, s) => {
      let k = 0; while (k < cs.length && u > cs[k]) k++; const near = [cs[k - 1], cs[k]].filter((c) => c !== undefined).map((c) => { const q = crackAt(c, s); return { d: u - q.u, h: Math.max(0.05, q.half * 1.35) }; }).sort((a, b) => Math.abs(a.d) - b.h - Math.abs(b.d) + a.h)[0];
      if (near && Math.abs(near.d) < near.h) return near.d < -near.h * 0.2 ? I('#160e0a') : I('#2a1a10'); const lip = near ? Math.abs(near.d) - near.h : 9, x = Math.floor(u * 34), y = Math.floor(s * 34), st = s * 2.6 + 0.5 * Math.sin(u * 1.4 + k) + 0.3 * Math.sin(s * 9);
      if (lip < 0.13 && noise(Math.floor(u * 11), Math.floor(s * 5)) > 0.62 && s > 0.8) return I('#ead9c2'); // chalk where hands have been
      const t = 2.1 + 0.8 * Math.sin(st) + 0.5 * Math.sin(st * 3.7 + 1) + 0.55 * Math.sin(u * 2.3 + s * 0.7 + w.id) + (noise(k, w.id) - 0.5) * 0.7 + (lip < 0.05 ? (near.d > 0 ? 1.3 : -1) : 0) + (((x + y * 2) & 3) - 1.5) * 0.22; return ROCK[clamp(Math.round(t), 0, 4)];
    });
  }

  /** Its ends, its top and its back. From behind you see the timber frame, with the panels between as clear as glass so you can still see who's climbing. */
  private body() {
    const { f, W, at, on, base, seen, R } = this, shape = f.shape, cold = !!f.def.room, back = f.minZ + Math.min(0, shape.fold) - 0.3, L = f.length, p = new V3(), us = shape.relief ? shape.relief.cols : shape.fold ? [0, W / 2, W] : [0, W];
    const ss = shape.relief ? [...shape.relief.rows.filter((r) => r < L - 0.01), L] : shape.profile.reduce((a, g) => [...a, a[a.length - 1] + g.len], [0]), top = cold ? WHITE : PLY, side = cold ? COLD : dim(PLY, 0.86), joint = cold ? COLD2 : BEAM;
    for (const u of [0, W]) {
      const d = frontDir((this.w.rot + (u ? 1 : 3)) & 3), q0 = at(0, 0, 0), q1 = at(1, 0, 0), s = u ? 1 : -1, nx = (q1[0] - q0[0]) * s, nz = (q1[2] - q0[2]) * s; void d; if (turnA(R.turn, nx, nz) + turnB(R.turn, nx, nz) <= 0) continue; const C = shade(side, this.lit(nx, 0, nz)), J = dim(joint, 0.9);
      for (let j = 0; j < ss.length - 1; j++) { surfaceLocal(shape, u, ss[j], p); const ay = p.y, az = p.z; surfaceLocal(shape, u, ss[j + 1], p); const by = p.y, bz = p.z, clear = this.veil(cold ? GLASS : PLY, 0.2) as Exclude<Paint, number>; this.quad(at(u, ay, az), at(u, ay, back), at(u, by, back), at(u, by, bz), (t, v, i, x, y) => { const h = ay + (by - ay) * v, wide = (az + (bz - az) * v) - back, frame = t * wide < 0.05 || (1 - t) * wide < 0.07 || mod(h, 1.22) < 0.07; return !seen && h > 1 && !frame ? clear(t, v, i, x, y) : t * wide < 0.05 ? dim(cold ? COLD : base, 0.66) : (1 - t) * wide < 0.07 || mod(h, 1.2) < 0.05 ? J : C; }, -0.02); }
    }
    for (let i = 0; i < us.length - 1; i++) { const a = on(us[i], L), b = on(us[i + 1], L), c = at(us[i + 1], b[1], back), d = at(us[i], a[1], back), u0 = us[i], wide = us[i + 1] - u0; this.quad(a, b, c, d, (u, v) => (v > 0.9 ? (cold ? COLD2 : DARK) : mod(u0 + u * wide, 1.2) < 0.035 ? dim(top, 0.8) : top)); }
    if (seen) return; const H = on(0, L)[1];
    const clear = this.veil(cold ? GLASS : PLY, 0.24) as Exclude<Paint, number>, bays = Math.max(2, Math.round(W / 1.2)), bay = (W - 0.09) / bays;
    this.quad(at(0, 0, back), at(W, 0, back), at(W, H, back), at(0, H, back), (u, v, i, x, y) => { const h = v * H, a = u * W, stud = mod(a, bay) < 0.09, rail = mod(h, 1.22) < 0.085 || h > H - 0.09; if (h > 1 && !stud && !rail) return clear(u, v, i, x, y); return cold ? (stud || rail ? COLD2 : COLD) : stud ? BEAM : rail ? dim(BEAM, 0.86) : dim(PLY, 0.84); });
    // where the climbing face hangs out over the other side
    const e = cold ? COLD2 : dim(BEAM, 0.9); for (const u of [0, W]) for (let j = 0; j < ss.length - 1; j++) this.line(on(u, ss[j]), on(u, ss[j + 1]), e, 1, 0.01);
  }
  /** plywood carried on to the wall round the corner */
  private corner(all: ClimbWall[], end: number) {
    const { f, w, base } = this, r = cornerReturn(w, f, all, end); if (!r) return; const { dir, far } = r, ss = f.shape.profile.reduce((a, g) => [...a, a[a.length - 1] + g.len], [0]), p = (s: number, t: number): V => { const q = this.on(end, s); return [q[0] + dir.x * t, q[1], q[2] + dir.z * t]; }, fd = frontDir(w.rot), back = f.minZ + Math.min(0, f.shape.fold) - 0.3;
    for (let j = 0; j < ss.length - 1; j++) { const a = p(ss[j], 0), b = p(ss[j + 1], 0), l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, out = ((b[0] - a[0]) * fd.x + (b[2] - a[2]) * fd.z) / l, up = (b[1] - a[1]) / l, C = shade(base, this.lit(fd.x * up, -out, fd.z * up)), line = dim(C, 0.8), nut = dim(C, 0.7), s0 = ss[j], wide = ss[j + 1] - s0; if (this.seen) this.quad(a, p(ss[j], far), p(ss[j + 1], far), b, (t, v) => { const u = t * far, s = s0 + v * wide; return mod(u, 1.2) < 0.045 || mod(s, 1.2) < 0.04 ? line : mod(u, 0.4) < 0.05 && mod(s, 0.4) < 0.045 ? nut : C; }); }
    const a = p(f.length, 0), b = p(f.length, far), c = this.at(end, a[1], back); this.quad(a, b, [c[0] + dir.x * far, a[1], c[2] + dir.z * far], [c[0], a[1], c[2]], (_u, v) => (v > 0.9 ? DARK : PLY)); this.line(a, b, LIP, 2, 0.02);
    if (!this.seen) { const d = this.at(end, 0, back), clear = this.veil(PLY, 0.24) as Exclude<Paint, number>; this.quad([d[0], 0, d[2]], [d[0] + dir.x * far, 0, d[2] + dir.z * far], [d[0] + dir.x * far, a[1], d[2] + dir.z * far], [d[0], a[1], d[2]], (u, v, i, x, y) => { const h = v * a[1], stud = mod(u * far, 1.2) < 0.09, rail = mod(h, 1.22) < 0.085; return h > 1 && !stud && !rail ? clear(u, v, i, x, y) : stud ? BEAM : rail ? dim(BEAM, 0.86) : dim(PLY, 0.84); }); }
  }
  /** squared timber either side of a rope wall, strapped with steel. Two walls side by side share the one between them, so they all go up first */
  private posts(walls: ClimbWall[]) {
    const all = new Map<string, { w: ClimbWall; u: number; z0: number; z1: number; h: number; low: number }>(), p = new V3();
    for (const w of walls) {
      const def = w.type && wallFrame(w).def; if (!def || def.group !== 'Roped' || def.autoBelay || def.discipline === 'autobelay') continue; this.take(w); const { f, W } = this, back = f.minZ + Math.min(0, f.shape.fold) - 0.33;
      for (const u of [0, W]) {
        let z = 0.09; for (let i = 0; i <= 8; i++) { surfaceLocal(f.shape, u, (f.length * i) / 8, p); z = Math.max(z, p.z + 0.03); } if (z > 0.9) z = 0.09; // as deep as the wall it stands beside, unless that leans right out
        const g = this.at(u, 0, 0), key = `${Math.round(g[0] * 4)}|${Math.round(g[2] * 4)}|${w.rot}`, had = all.get(key);
        if (had) { had.z0 = Math.min(had.z0, back); had.z1 = Math.max(had.z1, z); had.h = Math.max(had.h, f.height); } else all.set(key, { w, u, z0: back, z1: z, h: f.height, low: f.matH });
      }
    }
    const C = I('#a8703a'), S = I('#2c323e'); for (const { w, u, z0, z1, h, low } of all.values()) { this.take(w); this.block(u - 0.13, u + 0.13, z0, z1, 0, h + 0.2, C); for (const y of [low + 0.32, h * 0.55, h - 0.12]) this.block(u - 0.15, u + 0.15, z0 - 0.02, z1 + 0.02, y - 0.06, y + 0.06, S); }
  }

  /** what a setting team leaves on top: a crate of holds, tubs, spare volumes, a drill case, a ladder */
  private upTop() {
    const { f, w, W, at, R } = this, back = f.minZ + Math.min(0, f.shape.fold) - 0.3, rng = new RNG(w.id * 7919 + 13), p = new V3(), used: [number, number][] = [], lip = (u: number) => { surfaceLocal(f.shape, clamp(u, 0, W), f.length, p); return { y: p.y, z: p.z }; };
    const spot = (wd: number, d: number) => { for (let k = 0; k < 14; k++) { const u = rng.range(wd / 2 + 0.15, W - wd / 2 - 0.15), a = lip(u - wd / 2), b = lip(u + wd / 2), c = lip(u), room = Math.min(a.z, b.z, c.z) - 0.3 - back - 0.08; if (W < wd + 0.4 || room < d || Math.max(a.y, b.y, c.y) - Math.min(a.y, b.y, c.y) > 0.02 || used.some(([x, r]) => Math.abs(x - u) < r + wd / 2 + 0.12)) continue; used.push([u, wd / 2]); return { u, y: c.y, z: back + 0.12 + d / 2 + rng.range(0, Math.max(0, room - d)) }; } return null; };
    const pick = () => HUES[rng.int(0, 6)], ball = (u: number, y: number, z: number, r: number, C: number) => { const q = R.px(...at(u, y, z)); R.disc(q.x, q.y, q.d + 0.06, r, [C & 255, (C >> 8) & 255, (C >> 16) & 255], this.id, 0.8); };
    const all = [
      () => { const s = spot(0.74, 0.5); if (!s) return; this.block(s.u - 0.36, s.u + 0.36, s.z - 0.24, s.z + 0.24, s.y, s.y + 0.24, I('#b8803f')); this.quad(at(s.u - 0.31, s.y + 0.242, s.z - 0.19), at(s.u + 0.31, s.y + 0.242, s.z - 0.19), at(s.u + 0.31, s.y + 0.242, s.z + 0.19), at(s.u - 0.31, s.y + 0.242, s.z + 0.19), I('#4a3018'), 0.01); for (let i = 0; i < 7; i++) ball(s.u - 0.22 + (i % 4) * 0.15, s.y + 0.27, s.z - 0.1 + Math.floor(i / 4) * 0.18, 1.7, pick()); },
      () => { const s = spot(0.8, 0.36); if (!s) return; for (const k of [-1, 1]) { const u = s.u + k * 0.2, C = pick(); this.block(u - 0.14, u + 0.14, s.z - 0.13, s.z + 0.13, s.y, s.y + 0.27, I('#eceae2')); for (let i = 0; i < 3; i++) ball(u + (i - 1) * 0.08, s.y + 0.31, s.z + (i & 1 ? 0.05 : -0.03), 1.6, C); } },
      () => { const s = spot(1.15, 0.6); if (!s) return; for (const [k, r] of [[-0.26, 0.32], [0.34, 0.24]]) this.lump(at(s.u + k, s.y, s.z), at(s.u + k + 1, s.y, s.z), at(s.u + k, s.y, s.z - 1), [0, 1, 0], r, r * 0.55, k < 0 ? 0 : 1, rng.range(0, 3), VOLS[rng.int(0, 6)]); },
      () => { const s = spot(0.95, 0.4); if (!s) return; this.block(s.u - 0.44, s.u - 0.02, s.z - 0.15, s.z + 0.15, s.y, s.y + 0.14, I('#343b4a')); this.block(s.u - 0.44, s.u - 0.02, s.z - 0.155, s.z + 0.155, s.y + 0.05, s.y + 0.08, pick()); this.coil(at(s.u + 0.24, s.y + 0.02, s.z), 5, I('#ff8a2c')); },
      () => { const L = 2.3, s = spot(L + 0.1, 0.4); if (!s) return; const A = I('#c4ccd8'), B = I('#7b8698'); for (let i = 0; i < 8; i++) { const u = s.u - L / 2 + 0.16 + i * 0.285; this.line(at(u, s.y + 0.05, s.z - 0.16), at(u, s.y + 0.05, s.z + 0.16), A, 1, 0.04, B); } for (const k of [-0.17, 0.17]) this.line(at(s.u - L / 2, s.y + 0.06, s.z + k), at(s.u + L / 2, s.y + 0.06, s.z + k), A, 1, 0.05, B); },
    ], from = rng.int(0, all.length - 1), many = Math.min(4, Math.max(1, Math.round(W / 2.4))); for (let i = 0; i < many; i++) all[(from + i) % all.length]();
  }
  private coil(at: V, r: number, C: number) { const q = this.R.px(...at), D = dim(C, 0.55); for (let k = 0; k < 3; k++) for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283, e = r - k * 1.5; if (e < 1) continue; this.R.dot(q.x + Math.cos(a) * e, q.y + Math.sin(a) * e * 0.5 - (k === 1 ? 1 : 0), q.d + 0.06 + k * 0.004 + (KD * Math.sin(a) * e * 0.5) / HY, (i + k) & 3 ? C : D, this.id); } }

  /** the adjustable board: a thin panel between steel plates, pushed over by a ram from each of two masts */
  private ram() {
    const { f, W, at, seen, base } = this, prof = f.shape.profile.reduce((a, g) => { const l = a[a.length - 1], r = (g.angle * Math.PI) / 180; return [...a, { y: l.y + Math.cos(r) * g.len, z: l.z + Math.sin(r) * g.len }]; }, [{ y: 0, z: 0 }]);
    const st = I('#5b6780'), hi = I('#9aa8c4'), dk = I('#2b3244'), hinge = prof[1], top = prof[prof.length - 1], t = 0.07, on = (k: number) => ({ y: hinge.y + (top.y - hinge.y) * k, z: hinge.z + (top.z - hinge.z) * k }), bar = (a: V, b: V, r: number, c: number) => { this.line(a, b, c, r * 2, 0.02, dim(c, 0.5)); this.line(a, b, dim(c, 1.3), 1, 0.025); };
    if (!seen) { const clear = this.veil(base, 0.3) as Exclude<Paint, number>; this.quad(at(0, hinge.y, hinge.z - t), at(W, hinge.y, hinge.z - t), at(W, top.y, top.z - t), at(0, top.y, top.z - t), (u, v, i, x, y) => (v > 0.97 || u < 0.03 || u > 0.97 || Math.abs(u - 0.5) < 0.018 ? st : mod(v * 4, 1) < 0.07 ? dk : clear(u, v, i, x, y))); this.quad(at(0, 0, -0.03), at(W, 0, -0.03), at(W, hinge.y, -0.03), at(0, hinge.y, -0.03), dim(base, 0.55)); }
    for (const u of [0.34, W - 0.34]) { this.block(u - 0.06, u + 0.06, -0.42, -0.3, 0, 2, st); this.block(u - 0.09, u + 0.09, -0.44, 0.02, 0, 0.07, dk); const h = on(0.42); bar(at(u, 1.2, -0.34), at(u, (1.2 + h.y) / 2, (-0.34 + h.z - t) / 2), 2, dk); bar(at(u, (1.2 + h.y) / 2, (-0.34 + h.z - t) / 2), at(u, h.y, h.z - t), 1, hi); }
    for (const u of [0, W]) for (let j = 0; j < prof.length - 1; j++) this.quad(at(u, prof[j].y, prof[j].z + 0.02), at(u, prof[j].y, prof[j].z - t), at(u, prof[j + 1].y, prof[j + 1].z - t), at(u, prof[j + 1].y, prof[j + 1].z + 0.02), st, 0.02);
    this.quad(at(0, top.y, top.z + 0.02), at(W, top.y, top.z + 0.02), at(W, top.y, top.z - t), at(0, top.y, top.z - t), hi, 0.02);
  }

  /** who's paying for this wall: their name on a board along the top */
  private sponsor() {
    const b = this.brand; if (!b || this.f.def.landing) return; const { f, at } = this, q = surfaceLocal(f.shape, this.W / 2, f.length, new V3()), W = Math.min(this.W - 0.24, 9), u0 = (this.W - W) / 2, y0 = q.y + 0.06, y1 = y0 + 0.72, z = q.z - 0.03, bg = I(b.bg), rim = dim(bg, 0.6);
    for (let i = 0; i <= 2; i++) { const u = u0 + 0.15 + ((W - 0.3) * i) / 2; this.block(u - 0.035, u + 0.035, z - 0.12, z - 0.04, q.y - 0.2, y1 - 0.1, DARK); }
    if (!this.seen) { this.quad(at(u0, y0, z), at(u0 + W, y0, z), at(u0 + W, y1, z), at(u0, y1, z), I('#c08a50'), 0.02); return; }
    this.quad(at(u0, y0, z), at(u0 + W, y0, z), at(u0 + W, y1, z), at(u0, y1, z), (_u, v) => (v < 0.06 || v > 0.94 ? rim : bg), 0.04); this.print([b.name, b.short], u0, u0 + W, (y0 + y1) / 2, z, I(b.ink), 22);
  }

  // ---------- ropes, reels, bolts and the projector
  private gear() {
    const { f, w, W, at, on, R, id } = this, kind = f.def.discipline;
    if (f.def.game) { // the projector, out over the mats on two arms
      const y = f.length + 0.32, z = 2.35, A = I('#39414f'), B = I('#14181f'); for (const u of [W / 2 - 0.3, W / 2 + 0.3]) { this.line(at(u, f.length - 0.05, -0.1), at(u, y, -0.1), A, 2, 0.1, B); this.line(at(u, y, -0.1), at(u, y, z), A, 2, 0.1, B); } this.block(W / 2 - 0.34, W / 2 + 0.34, z - 0.22, z + 0.22, y - 0.3, y - 0.04, I('#eef1f5')); const l = R.px(...at(W / 2, y - 0.2, z + (R.px(...at(W / 2, y, z + 1)).d > R.px(...at(W / 2, y, z)).d ? 0.23 : -0.23))); R.disc(l.x, l.y, l.d + 0.05, 2.6, [70, 150, 235], id);
    }
    if (f.def.style === 'board') { // the phone people pick a problem on, clipped to the side
      const q = R.px(...at(W + 0.07, 1.36, 0.16)); for (let y = -4; y <= 3; y++) for (let x = -2; x <= 2; x++) R.dot(q.x + x, q.y + y, q.d + 0.12, y === -4 || y === 3 || Math.abs(x) === 2 ? INK : (x + y) & 1 ? I('#7fe0ff') : I('#3fb4f0'), id);
    }
    if (f.matH > 0.1 && !f.def.landing) { // chalk pot at the foot of the wall
      const c = [['#4a7fc4', '#f0a63a'], ['#d9573a', '#2b3038'], ['#2f9d90', '#f1e6cf'], ['#7b8290', '#f0642e']][w.id % 4].map(I), q = at(0.24, f.matH, 0.22); this.block(0.12, 0.38, 0.1, 0.34, f.matH, f.matH + 0.2, c[0]); this.block(0.12, 0.38, 0.1, 0.345, f.matH + 0.14, f.matH + 0.2, c[1]); const p = R.px(q[0], f.matH + 0.21, q[2]); for (const [x, y] of [[-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, -1], [0, -1], [1, -1], [0, 1], [-1, 1], [1, 1]]) R.dot(p.x + x, p.y + y, p.d + 0.15, y < 0 ? WHITE : I('#e6e9ee'), id);
    }
    if (kind !== 'toprope' && kind !== 'autobelay' && kind !== 'lead') return;
    if (kind !== 'autobelay') { const n = Math.max(1, Math.round(W / 5)), r = new RNG(w.id * 7 + 1); for (let k = 0; k < n; k++) this.coil(at((W * (k + 0.55)) / n + r.range(-0.4, 0.4), f.matH + 0.02, depthOf(f) - 1), 7, I(k % 2 ? '#4ab4ff' : '#ff8a2c')); }
    for (const r of w.routes.filter((q, i) => w.routes.findIndex((o) => o.lane[0] === q.lane[0]) === i)) {
      const u = (r.lane[0] + r.lane[1]) / 2, auto = kind === 'autobelay', t = auto ? autoAnchor(f, u) : ropeAnchor(f, u), q = R.px(t.x, t.y, t.z), b = on(u, f.length - 0.1); this.line(b, [t.x, t.y + 0.04, t.z], I('#aab4c6'), 1, 0.05, I('#3b4254'));
      if (auto) { // the reel: black, a red band, a steel middle
        for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) { const e = Math.hypot(x, y * 1.05); if (e > 6.8) continue; R.dot(q.x + x, q.y + y - 5, q.d + 0.14, e > 5.7 ? I('#1a1d24') : e > 4.2 ? (x + y < 0 ? I('#ff7a4a') : I('#dd4a26')) : e > 2.9 ? I('#2b303c') : e > 1.7 ? I('#ff7a4a') : I('#e6ecf4'), id); }
      } else R.disc(q.x, q.y - 1, q.d + 0.1, 2, [206, 214, 228], id);
      if (kind !== 'lead') continue; const tape = I(['#ff8a2c', '#4ab4ff', '#ffd23c', '#a67cff'][stripNo(r) % 4]);
      for (const s of w.routes.filter((o) => o.lane[0] === r.lane[0]).map((o) => o.quickdraws).sort((a, c) => c.length - a.length)[0]) { const k = boltAt(f, u + 0.18, s), a = R.px(k.eye.x, k.eye.y, k.eye.z), c = R.px(k.rope.x, k.rope.y, k.rope.z), m = Math.max(2, Math.round(c.y - a.y)); for (let i = -1; i <= m; i++) { const x = a.x + ((c.x - a.x) * i) / m, end = i < 1 || i > m - 2; R.dot(x, a.y + i, a.d + 0.14, end ? I('#e8edf6') : tape, id); R.dot(x + 1, a.y + i, a.d + 0.135, end ? I('#6b7488') : dim(tape, 0.6), id); } }
    }
  }

  // ---------- holds
  private holds() {
    const { f, w, W } = this, vols = placeVolumes(w, f), kind = f.def.discipline;
    if (this.seen) for (const r of w.routes) if (!r.slot) this.card(clamp(r.lane[0] + 0.3 + ((r.id * 7) % 5) * 0.12, 0.35, W - 0.35), f.matH + (kind === 'boulder' || kind === 'kids' ? 0.95 : 1.15), HUES[r.color % HUES.length]);
    for (const g of gameHolds(w, f)) this.grip(g.u, g.s, g.shape, g.size, g.rot, HUES[g.color]);
    // holes with teeth marks round them, and what's missing because of it
    for (const b of w.bites ?? []) { const { hole, rim } = biteShape(b, W, f.length), ring = (q: [number, number][], out: number, C: (i: number) => number) => q.forEach((p, i) => { const e = q[(i + 1) % q.length]; this.R.tri(this.on(b.u, b.s, out), this.on(p[0], p[1], out), this.on(e[0], e[1], out), [0, 0], [1, 0], [0, 1], C(i), this.id, 0.02); }); ring(rim, 0.012, (i) => (i % 3 ? BITTEN : BITTEN2)); ring(hole, 0.03, () => HOLE); }
    const gone = (r: Route, h: Hold) => !!r.broken?.length && r.broken.includes(r.holds.indexOf(h));
    for (const r of w.routes) for (const h of r.holds) if (h.volume && !gone(r, h)) { const v = vols.get(h); if (v) this.volume(v.u, v.s, v.k, v.kind, h.rot, VOLS[v.hue]); }
    let n = 0; for (const r of w.routes) for (const h of r.holds) if (!h.volume && !gone(r, h)) { this.grip(h.u, h.s, h.shape, h.size, h.rot, HUES[r.color % HUES.length]); if (this.seen && !h.foot && ++n % 3 === 0) this.chalk(h.u, h.s + 0.1 * h.size, n); }
  }
  /** Any hold: a rounded block turned the way it was set, seen from where you are. Dark round the edge, light along the top. */
  private grip(u: number, s: number, shape: string, k: number, rot: number, C: number) {
    const { f, R, id } = this, m = shape === 'bean' ? [0.19, 0.12, 0.09] : (MOULDS as Record<string, number[]>)[shape] ?? MOULDS.jug, foot = shape === 'foot', n = wallNormal(f, u, s, new V3()), up = wallUp(f, u, s, new V3()), rt = V3.cross(up, n, new V3()).normalize(), c = Math.cos(rot), q = Math.sin(rot);
    const to = (x: number, y: number, z: number) => { const a = turnA(R.turn, x, z), b = turnB(R.turn, x, z); return [(a - b) * HX, (a + b) * HY - y * VY]; }, a = m[0] * k, b = m[1] * k, d = m[2] * k;
    const X = to((rt.x * c - up.x * q) * a, (rt.y * c - up.y * q) * a, (rt.z * c - up.z * q) * a), Y = to((up.x * c + rt.x * q) * b, (up.y * c + rt.y * q) * b, (up.z * c + rt.z * q) * b), N = to(n.x * d, n.y * d, n.z * d);
    // where it would sit as a solid lump: the outline of an egg from any side is an ellipse
    let xx = X[0] ** 2 + Y[0] ** 2 + N[0] ** 2 + 0.3, yy = X[1] ** 2 + Y[1] ** 2 + N[1] ** 2 + 0.3; const xy = X[0] * X[1] + Y[0] * Y[1] + N[0] * N[1]; if (foot) { xx = Math.max(xx, 1.5); yy = Math.max(yy, 1.1); } const det = xx * yy - xy * xy; if (det < 1e-3) return;
    const o = this.on(u, s), p = R.px(...o), x0 = Math.round(p.x + N[0] * 0.4), y0 = Math.round(p.y + N[1] * 0.4), rx = Math.ceil(Math.sqrt(xx)) + 1, ry = Math.ceil(Math.sqrt(yy)) + 1, z = p.d + 0.12, inside = (i: number, j: number) => (i * i * yy - 2 * i * j * xy + j * j * xx) / det <= 1.02, big = xx * yy > 40, dark = (C & 255) + ((C >> 8) & 255) + ((C >> 16) & 255) < 200;
    const rim = dim(C, foot ? 0.42 : 0.4), sh = dim(C, 0.76), hi = mix(C, WHITE, dark ? 0.34 : 0.5), hole = dim(C, 0.3), len = 1 / Math.sqrt(Math.max(xx, yy));
    for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) {
      if (!inside(i, j)) { if (inside(i, j - 1) || (!foot && (inside(i - 1, j) || inside(i + 1, j) || inside(i, j + 1)))) R.dot(x0 + i, y0 + j, z - 0.002, rim, id); continue; }
      const top = !inside(i, j - 1), low = !inside(i, j + 1); let col = low && big ? sh : C;
      if (shape === 'pocket' && Math.abs(i) <= Math.max(1, rx * 0.3) && Math.abs(j - 0.5) <= Math.max(0.5, ry * 0.25)) col = hole; else if (shape === 'pinch' ? big && !inside(i - 1, j) && j < ry * 0.4 : shape === 'sloper' || shape === 'bean' ? (i * -0.6 - j * 0.8) * len > 0.32 && !top : top && (big || foot ? i <= 0 : i < 0)) col = hi; else if ((i * 0.6 + j * 0.8) * len > 0.5 && big) col = sh; R.dot(x0 + i, y0 + j, z, col, id);
    }
  }
  /** a hand's worth of chalk on the panel above a hold */
  private chalk(u: number, s: number, n: number) { if (s > this.f.length - 0.2) return; const R = this.R, p = R.px(...this.on(u, s)); for (let i = 0; i < 7; i++) { const x = Math.round(p.x + (noise(n, i) - 0.5) * 7), y = Math.round(p.y + (noise(i, n + 9) - 0.7) * 5), k = y * R.w + x; if (x < 0 || y < 0 || x >= R.w || y >= R.h || p.d + 0.1 < R.d[k] || R.id[k] !== this.id) continue; R.c[k] = mix(R.c[k], WHITE, 0.42); } }
  /** a laminated route card at reading height, with the colour to follow across the top */
  private card(u: number, s: number, C: number) { const R = this.R, p = R.px(...this.on(u, s, 0.01)), q = R.px(...this.on(u + 0.2, s, 0.01)), k = (q.y - p.y) / (q.x - p.x || 1); for (let y = -4; y <= 4; y++) for (let x = -3; x <= 3; x++) { const e = Math.abs(x) === 3 || Math.abs(y) === 4; R.dot(p.x + x, Math.round(p.y + x * k) + y, p.d + 0.08, e ? I('#6b7282') : y < -1 ? C : (y === 1 || y === 3) && x < 2 ? I('#9aa2b0') : WHITE, this.id); } }
  private volume(u: number, s: number, k: number, kind: number, rot: number, C: number) {
    const o = this.on(u, s, 0.005), n = wallNormal(this.f, u, s, new V3()), up = wallUp(this.f, u, s, new V3()), r = V3.cross(up, n, new V3()), c = Math.cos(rot), q = Math.sin(rot);
    this.lump(o, [o[0] + r.x * c - up.x * q, o[1] + r.y * c - up.y * q, o[2] + r.z * c - up.z * q], [o[0] + up.x * c + r.x * q, o[1] + up.y * c + r.y * q, o[2] + up.z * c + r.z * q], [n.x, n.y, n.z], VOLUME_R * k, VOLUME_R * k * 0.55, kind, 0, C);
  }
  /** a wooden volume made of flat facets: a six-sided one, a wedge or a dome. `x` and `y` are a metre away along its two sides, `N` the way it stands out. */
  private lump(o: V, x: V, y: V, N: V, r: number, h: number, kind: number, turn: number, C: number) {
    const X = [x[0] - o[0], x[1] - o[1], x[2] - o[2]], Y = [y[0] - o[0], y[1] - o[1], y[2] - o[2]], pt = (a: number, b: number, c: number): V => [o[0] + X[0] * a + Y[0] * b + N[0] * c, o[1] + X[1] * a + Y[1] * b + N[1] * c, o[2] + X[2] * a + Y[2] * b + N[2] * c], sides = kind === 1 ? 3 : kind === 2 ? 8 : 6;
    const ring = (q: number, c: number) => Array.from({ length: sides }, (_, i) => { const a = turn + (i / sides) * 6.2832 + (kind === 1 ? Math.PI / 2 : 0.26); return pt(Math.cos(a) * q * r, Math.sin(a) * q * r, c * h); }), rings = kind === 1 ? [ring(1.15, 0), ring(0.02, 1).map(() => pt(0.1 * r, 0.12 * r, h))] : kind === 2 ? [ring(1, 0), ring(0.74, 0.62), ring(0.3, 0.95)] : [ring(1, 0), ring(0.48, 0.9)];
    const facet = (a: V, b: V, c: V, d: V | null) => { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(n[0], n[1], n[2]) || 1, k = (n[0] * N[0] + n[1] * N[1] + n[2] * N[2] < 0 ? -1 : 1) / l; if ((turnA(this.R.turn, n[0], n[2]) + turnB(this.R.turn, n[0], n[2])) * k * 0.612 + n[1] * k * 0.5 < 0) return; const col = dim(C, (0.35 + this.lit(n[0] * k, n[1] * k, n[2] * k) * 0.82)); if (d) this.quad(a, b, c, d, col, 0.09); else this.R.tri(a, b, c, [0, 0], [0, 0], [0, 0], col, this.id, 0.09); };
    for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < sides; i++) { const n = (i + 1) % sides; facet(rings[j][i], rings[j][n], rings[j + 1][n], rings[j + 1][i]); }
    const cap = rings[rings.length - 1]; if (kind !== 1) for (let i = 1; i + 1 < sides; i++) facet(cap[0], cap[i], cap[i + 1], null);
    if (!this.seen) for (let i = 1; i + 1 < sides; i++) this.R.tri(rings[0][0], rings[0][i], rings[0][i + 1], [0, 0], [0, 0], [0, 0], dim(C, 0.8), this.id, 0.08); // its flat back
    const rim = dim(C, 0.36); rings[0].forEach((a, i) => this.line(a, rings[0][(i + 1) % sides], rim, 1, 0.085)); if (kind === 1 && this.seen) for (const a of rings[0]) this.line(a, rings[1][0], dim(C, 0.62), 1, 0.095);
  }
  /** the campus board: a ladder of wooden rungs, numbered, with finer ones either side and two to stand on */
  private rungs() {
    const wood = I('#a9692f'), pale = I('#cf9a58'), rung = (u: number, s: number, half: number, C: number, wide: number) => { this.line(this.on(u - half, s, 0.04), this.on(u + half, s, 0.04), dim(C, 1.28), wide, 0.12, dim(C, 0.4)); if (wide > 1) { const a = this.on(u - half, s, 0.04), b = this.on(u + half, s, 0.04), d = 1 / VY; this.line([a[0], a[1] - d, a[2]], [b[0], b[1] - d, b[2]], C, 1, 0.125); } };
    for (const r of this.w.routes) {
      const c = (r.lane[0] + r.lane[1]) / 2, half = (r.lane[1] - r.lane[0]) / 2;
      for (let i = 0; i < RUNGS; i++) { rung(c, rungS(i), 0.32, wood, 2); if (half > 0.9) for (const k of [-1, 1]) rung(c + k * (half - 0.3), rungS(i), 0.23, pale, 1); if (!this.seen) continue; const p = this.R.px(...this.on(c - 0.42, rungS(i), 0.01)); String(i + 1).split('').forEach((g, n, all) => tiny(g).forEach(([x, y]) => this.R.dot(p.x + x + n * 4 - all.length * 2, p.y + y - 2, p.d + 0.08, I('#4a3a2a'), this.id))); }
      for (const s of [0.62, 0.95]) rung(c, s, 0.5, wood, 2);
    }
  }

  // ---------- the freezer
  /** White panels to the waist, glass to the ceiling, a sign over the door, snow underfoot and icicles. The curtain and the fans are drawn live, and so is the glass over anybody inside. */
  private freezer() {
    const { f, W, at, on, id, seen, R } = this, D = depthOf(f), T = ICE.wall, F = I('#2f3d50'), H = freezerTop(f), mid = freezerRail(f), S = [WHITE, I('#e8f4fd'), I('#cfe6f6')];
    this.quad(at(T, 0.09, 0.02), at(W - T, 0.09, 0.02), at(W - T, 0.09, D - T), at(T, 0.09, D - T), (u, v, _i, x, y) => { const q = Math.sin(u * W * 2.2 + Math.sin(v * D * 1.7) * 1.6) + Math.sin(v * D * 2.6); return S[noise(x, y) > 0.93 ? 0 : q > 0.8 ? 0 : q < -0.9 ? 2 : 1]; }, 0.12);
    if (seen) { // icicles along the top and wherever water has run
      const ic = (u: number, s: number, h: number) => { const q = R.px(...on(u, s, iceBump(u, Math.min(s, f.length)))); for (let y = 0; y < h; y++) { const r = Math.floor(((h - y) / h) * 2.4); for (let x = -r; x <= r; x++) R.dot(q.x + x, q.y + y, q.d + 0.16, x < 0 || !r ? WHITE : x === r ? I('#6fb6de') : I('#c4e8fa'), id); } };
      for (let i = 0; i < W * 5; i++) ic(0.2 + noise(i, this.w.id) * (W - 0.4), f.length - 0.02, 8 + noise(i, 9) * 22); for (let i = 0; i < W * 2.4; i++) ic(0.3 + noise(i, 31) * (W - 0.6), 2.2 + noise(i, 32) * (f.length - 3), 6 + noise(i, 33) * 10);
    }
    for (const k of [0.3, 0.7]) { for (const q of [-0.16, 0.2]) this.block(W * k - 0.52, W * k + 0.52, q - 0.05, q + 0.05, f.height - 0.04, f.height + 0.05, F); this.block(W * k - 0.42, W * k + 0.42, -0.25, 0.3, f.height + 0.02, f.height + 0.74, I('#dbe6ee')); if (!seen) { for (let y = 0; y < 4; y++) this.line(at(W * k - 0.3, f.height + 0.2 + y * 0.12, -0.25), at(W * k + 0.3, f.height + 0.2 + y * 0.12, -0.25), I('#7f93a8'), 1, 0.05); continue; } const c = R.px(...at(W * k, f.height + 0.38, 0.32)); R.disc(c.x, c.y, c.d + 0.1, 7.5, [58, 74, 94], id); R.disc(c.x, c.y, c.d + 0.11, 6, [96, 118, 142], id); }
    const d1 = T + ICE.door, bays = Math.max(1, Math.round((W - T - d1) / 1.35)), n = Math.max(1, Math.round((D - 0.1) / 1.5)), up = (u: number, z: number, y0: number, wide = 0.05) => this.block(u - wide / 2, u + wide / 2, z - wide / 2, z + wide / 2, y0, H, F), front = R.px(...at(W / 2, 0, D + 1)).d > R.px(...at(W / 2, 0, D)).d, glass = (a: V, b: V, c: V, d: V) => R.quad(a, b, c, d, this.veil(GLASS, glint), id, 0);
    const end = (u: number) => { const o = u ? W + 1 : -1, near = R.px(...at(o, 0, 1)).d > R.px(...at(u, 0, 1)).d, x = u ? W - T / 2 : T / 2; this.block(u ? W - T : 0, u ? W : T, 0.05, D, 0, 0.62, COLD); if (near) glass(at(x, 0.62, 0.1), at(x, 0.62, D - 0.05), at(x, H, D - 0.05), at(x, H, 0.1)); for (let i = 1; i < n; i++) up(x, 0.1 + ((D - 0.1) * i) / n, 0.62); for (const y of [mid, H]) this.block(x - 0.03, x + 0.03, 0.05, D, y - 0.05, y, F); }, face = () => {
      this.block(d1, W, D - T, D, 0, 0.62, COLD); const z = D - T / 2; if (front) { glass(at(d1, 0.62, z), at(W - 0.05, 0.62, z), at(W - 0.05, H, z), at(d1, H, z)); glass(at(0.05, ICE.doorH + 0.42, z), at(d1, ICE.doorH + 0.42, z), at(d1, H, z), at(0.05, H, z)); }
      for (let i = 0; i <= bays; i++) up(i === bays ? W - 0.05 : d1 + ((W - d1) * i) / bays, z, i ? 0.62 : 0, i === bays || !i ? 0.08 : 0.05); up(0.05, z, 0, 0.08); this.block(0, W, z - 0.03, z + 0.03, H - 0.05, H, F); this.block(d1, W, z - 0.03, z + 0.03, mid - 0.05, mid, F);
      this.block(0, d1 + 0.02, D - T, D, ICE.doorH, ICE.doorH + 0.42, COLD); if (!front) return; const a = I('#0e4a78'), b = I('#d6f4ff'), y = ICE.doorH + 0.02; this.quad(at(d1 + 0.86, y, D), at(-0.06, y, D), at(-0.06, y + 0.42, D), at(d1 + 0.86, y + 0.42, D), (u, v) => (u < 0.03 || u > 0.97 || v < 0.09 || v > 0.91 ? b : a), 0.05); this.print(['FREEZER'], -0.06, d1 + 0.86, y + 0.21, D, b);
    };
    // the far sides first, so the near ones go over them
    const depth = (u: number, z: number) => R.px(...at(u, 0, z)).d; [{ d: depth(0, D / 2), go: () => end(0) }, { d: depth(W, D / 2), go: () => end(1) }, { d: depth(W / 2, D), go: face }].sort((a, b) => a.d - b.d).forEach((q) => q.go());
  }
}

const TINY: Record<string, string> = { 0: '###|#.#|#.#|#.#|###', 1: '.#.|##.|.#.|.#.|###', 2: '###|..#|###|#..|###', 3: '###|..#|.##|..#|###', 4: '#.#|#.#|###|..#|..#', 5: '###|#..|###|..#|###', 6: '###|#..|###|#.#|###', 7: '###|..#|..#|.#.|.#.', 8: '###|#.#|###|#.#|###', 9: '###|#.#|###|..#|###' };
const tiny = (c: string) => (TINY[c] ?? '').split('|').flatMap((r, y) => [...r].flatMap((q, x) => (q === '#' ? [[x, y] as [number, number]] : [])));
