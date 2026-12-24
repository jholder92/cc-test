// Once in a very long while a T. rex wanders in off the road. It flattens nothing you've bought, but it
// bites chunks out of the climbing walls and swallows a few people whole. You can pay a recovery crew to
// dart it and drag it out, or wait and see whether it gets bored. Everything that happens is decided here; both looks draw it from `sim.rex`.
import type { Agent } from './agentTypes';
import type { AgentAI, Gen, Sim } from './sim';
import type { ClimbWall } from './types';
import { DAY_CLOSE, DAY_OPEN } from './types';
import { WALL_BY_ID } from '../content/walls';
import { wallFrame, wallNormal, wallPoint } from '../climbing/wallFrame';
import { PLACE } from '../character/rexShape';
import { V3, angleDiff, clamp, damp, smooth } from '../util/math';
import { act, faceTo, setAnim, wait, walkTo, type G } from './behaviours';
import { makePerson } from './create';
import { newVisit } from './daily';
import { entrancePoints, isOwned, wallWorldRect } from './layout';
import { NAV_RES } from './nav';
import { PAVE, ROAD, plotOf } from './site';
import { announce, post } from './town';
import { Standoff, callOut, percent, settle } from './crisis';

export const TEAM = 'Big Lizard Recovery';
export type RexAct = 'walk' | 'roar' | 'bite' | 'snap' | 'gulp' | 'burp' | 'sniff' | 'sting' | 'sway' | 'fall' | 'sleep';
type Stage = 'coming' | 'rampage' | 'crew' | 'asleep' | 'haul' | 'load' | 'away' | 'off';
export interface Lorry { x: number; z: number; yaw: number; v: number; /** the ramp, 1 when it's down */ ramp: number; roll: number }
export interface RexFx { n: number; kind: 'step' | 'chips' | 'chalk' | 'dart' | 'flop'; x: number; y: number; z: number; /** which way bits fly */ nx: number; nz: number; cols?: number[] }
/** Everything about the visit, while it lasts. Nothing here is saved: load a game and it has gone. */
export interface RexRT {
  stage: Stage; t: number; /** when the crew were sent for */ called: number;
  /** where its hips are, which way they point and how fast it's going */
  x: number; z: number; yaw: number; speed: number;
  /** how far through its stride it is, in half turns: a foot lands on every whole number */
  gait: number;
  /** ducking under a doorway, half asleep, and lying down, each from 0 to 1 */
  duck: number; dozy: number; down: number;
  act: RexAct; actT: number;
  /** how far its nose can reach before it meets a wall */
  ahead: number;
  /** which way there's more room to turn its head, when there isn't much in front: 1 left, -1 right */
  veer?: number;
  /** what it's looking at, and what its teeth are about to meet */
  aim: { x: number; y: number; z: number } | null; hit: { x: number; y: number; z: number } | null;
  /** the line of its body on the ground from the tip of the tail to the nose, and how far each point is off the floor */
  body: { x: number; z: number; y: number }[];
  /** it has got to where it's going to lie down */
  at: boolean;
  prey: number; mouth: Agent | null;
  darts: { bone: string; at: [number, number, number]; dir: [number, number, number] }[];
  flying: { x: number; y: number; z: number; tx: number; ty: number; tz: number; t: number; dur: number }[];
  lorry: Lorry | null; crew: number[]; /** the ropes are on, and who (or the winch) has the other end */ rope: 'none' | 'crew' | 'winch';
  /** people know about it and have stopped what they were doing */
  alarm: boolean; over: boolean;
  fx: RexFx[]; fxN: number; shake: number;
  eaten: string[]; bitten: Set<number>;
  gens: Gen[]; pull: number; way: number[]; wayY: (x: number, z: number) => number;
}

// ---------------------------------------------------------------- where it can put its feet
/** Metres of clear floor round every half-metre square. Doorways between rooms count as walls: it's too wide for those. */
class Floor {
  clear: Float32Array; w: number; h: number; private inside: Uint8Array;
  constructor(private sim: Sim) {
    const { nav, st } = sim, W = (this.w = nav.w), H = (this.h = nav.h), c = (this.clear = new Float32Array(W * H).fill(99)), inn = (this.inside = new Uint8Array(W * H));
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const i = z * W + x; inn[i] = +isOwned(st, x >> 1, z >> 1); if (nav.blocked[i] || !inn[i]) c[i] = 0;
      if (nav.bx[i]) { c[i] = Math.min(c[i], 0.25); if (x + 1 < W) c[i + 1] = Math.min(c[i + 1], 0.25); } if (nav.bz[i]) { c[i] = Math.min(c[i], 0.25); if (z + 1 < H) c[i + W] = Math.min(c[i + W], 0.25); }
    }
    for (const p of st.partitions) if (p.door) for (let k = 0; k < 2; k++) for (const s of [-1, 0]) { const x = p.dir ? p.x * 2 + s : p.x * 2 + k, z = p.dir ? p.z * 2 + k : p.z * 2 + s; if (x >= 0 && z >= 0 && x < W && z < H) c[z * W + x] = Math.min(c[z * W + x], 0.2); }
    for (const w of st.walls) { const d = WALL_BY_ID[w.type]; if (!d.room && !d.landing) continue; const r = wallWorldRect(w); for (let z = Math.floor(r.z0 * 2); z < r.z1 * 2; z++) for (let x = Math.floor(r.x0 * 2); x < r.x1 * 2; x++) if (x >= 0 && z >= 0 && x < W && z < H) c[z * W + x] = 0; }
    // the way in is a gap in the wall, so the squares just inside it count as open
    const D = Math.SQRT1_2, low = (i: number, j: number, d: number) => { if (c[j] + d < c[i]) c[i] = c[j] + d; };
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) { const i = z * W + x; if (x) low(i, i - 1, 0.5); if (z) low(i, i - W, 0.5); if (x && z) low(i, i - W - 1, D); if (z && x + 1 < W) low(i, i - W + 1, D); }
    for (let z = H - 1; z >= 0; z--) for (let x = W - 1; x >= 0; x--) { const i = z * W + x; if (x + 1 < W) low(i, i + 1, 0.5); if (z + 1 < H) low(i, i + W, 0.5); if (x + 1 < W && z + 1 < H) low(i, i + W + 1, D); if (x && z + 1 < H) low(i, i + W - 1, D); }
    const e = entrancePoints(st); for (let k = 0; k < 5; k++) for (const s of [-1, 0]) { const i = this.at(e.door.x + s * 0.5 + 0.25, e.door.z - 0.25 - k * 0.5); if (i >= 0 && c[i] > 0) c[i] = Math.max(c[i], 0.75); }
  }
  at(x: number, z: number) { const a = Math.floor(x / NAV_RES), b = Math.floor(z / NAV_RES); return a < 0 || b < 0 || a >= this.w || b >= this.h ? -1 : b * this.w + a; }
  room(x: number, z: number) { const i = this.at(x, z); return i < 0 ? 0 : this.clear[i]; }
  /** the same without the steps, and which way is roomier */
  soft(x: number, z: number) { const X = x * 2 - 0.5, Z = z * 2 - 0.5, i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j, at = (a: number, b: number) => (a < 0 || b < 0 || a >= this.w || b >= this.h ? 0 : Math.min(3, this.clear[b * this.w + a])), A = at(i, j), B = at(i + 1, j), C = at(i, j + 1), D = at(i + 1, j + 1); return { room: (A * (1 - u) + B * u) * (1 - v) + (C * (1 - u) + D * u) * v, x: (B - A) * (1 - v) + (D - C) * v, z: (C - A) * (1 - u) + (D - B) * u }; }
  /** the least room along a straight line */
  along(ax: number, az: number, bx: number, bz: number) { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25)); let m = 99; for (let i = 0; i <= n; i++) m = Math.min(m, this.room(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)); return m; }
  /** How far everywhere is from here for something this wide, keeping to the open floor where it can. */
  flood(x: number, z: number, need: number) {
    const { w: W, h: H, clear: c } = this, N = W * H, dist = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), buckets: number[][] = [];
    let s = this.at(x, z); if (s < 0 || c[s] < need) { let b = 1e9; for (let i = 0; i < N; i++) if (c[i] >= need) { const d = Math.hypot((i % W) * 0.5 + 0.25 - x, Math.floor(i / W) * 0.5 + 0.25 - z); if (d < b) { b = d; s = i; } } if (b > 4) return { dist, from }; }
    dist[s] = 0; buckets[0] = [s];
    for (let k = 0; k < buckets.length; k++) for (const i of buckets[k] ?? []) {
      if (Math.floor(dist[i] * 4) !== k) continue; const X = i % W, Z = (i / W) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dz) || X + dx < 0 || Z + dz < 0 || X + dx >= W || Z + dz >= H) continue; const j = i + dz * W + dx; if (c[j] < need) continue;
        const d = dist[i] + (dx && dz ? 0.7071 : 0.5) * (1 + 3 * Math.max(0, 1.3 - c[j]) ** 2); if (d < dist[j] - 1e-4) { dist[j] = d; from[j] = i; const b = Math.floor(d * 4); (buckets[b] ??= []).push(j); }
      }
    }
    return { dist, from };
  }
  /** From the doorway to the first bit of floor with room to look about. */
  lobby(x: number, z: number): number[][] {
    for (const need of [0.75, 0.6, 0.5, 0.35]) { const f = this.flood(x, z - 0.75, need); let b = -1, s = -1e9; for (let i = 0; i < f.dist.length; i++) if (f.dist[i] > 1.8 && f.dist[i] < 6.5) { const X = (i % this.w) * 0.5 + 0.25, q = Math.min(1.5, this.clear[i]) * 2 - Math.abs(f.dist[i] - 3) * 0.5 - Math.abs(X - x) * 0.3; if (q > s) { s = q; b = i; } } if (b < 0) continue; const p = this.path(f, x, z - 0.75, (b % this.w) * 0.5 + 0.25, Math.floor(b / this.w) * 0.5 + 0.25), o: number[][] = []; for (let k = 2; k < p.length; k += 2) o.push([p[k], p[k + 1]]); return o; }
    return [[x, z - 2.4]];
  }
  /** The way there, with the corners rounded off. */
  path(f: { from: Int32Array }, sx: number, sz: number, x: number, z: number): number[] {
    const W = this.w, cells: number[] = []; for (let i = this.at(x, z); i >= 0; i = f.from[i]) cells.push(i); cells.reverse();
    const P = cells.map((i) => [(i % W) * 0.5 + 0.25, Math.floor(i / W) * 0.5 + 0.25, this.clear[i]]); if (P.length) { P[0] = [sx, sz, P[0][2]]; P[P.length - 1] = [x, z, P[P.length - 1][2]]; }
    const out = [P[0] ?? [sx, sz, 1]]; for (let a = 0; a < P.length - 1; ) { let b = a + 1, worst = P[b][2]; for (let j = a + 2; j < P.length; j++) { worst = Math.min(worst, P[j][2]); if (this.along(P[a][0], P[a][1], P[j][0], P[j][1]) >= Math.min(1.1, worst) - 0.05) b = j; } out.push(P[b]); a = b; }
    return round(out.map((p) => [p[0], p[1]]));
  }
}
/** Take the corners off a line, twice. */
function round(p: number[][]): number[] {
  for (let n = 0; n < 2; n++) { const o = [p[0]]; for (let i = 0; i + 1 < p.length; i++) { const [a, b] = [p[i], p[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(0.25, 0.9 / Math.max(0.1, L)); if (i) o.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); if (i + 2 < p.length) o.push([b[0] + (a[0] - b[0]) * k, b[1] + (a[1] - b[1]) * k]); } o.push(p[p.length - 1]); p = o; }
  return p.flat();
}

// ---------------------------------------------------------------- moving about
const fx = (r: RexRT, kind: RexFx['kind'], x: number, y: number, z: number, nx = 0, nz = 0, cols?: number[]) => { r.fx.push({ n: ++r.fxN, kind, x, y, z, nx, nz, cols }); if (r.fx.length > 24) r.fx.shift(); };
const doing = (r: RexRT, a: RexAct) => { r.act = a; r.actT = 0; };
/** Lengths of body behind and ahead of the hips; see rexShape. */
const { TAIL, NOSE, LINKS, HIP } = PLACE;
/** The body follows the hips round: ahead of them it's straight, behind them it trails like a rope with some spring in it. */
function trail(sim: Sim, r: RexRT, dt: number) {
  const b = r.body, s = Math.sin(r.yaw), c = Math.cos(r.yaw), was = b.map((p, i) => (i < HIP ? Math.atan2(p.x - b[i + 1].x, p.z - b[i + 1].z) : 0)), most = 4.5 * dt; b[HIP].x = r.x; b[HIP].z = r.z;
  for (let i = HIP + 1; i < b.length; i++) { const d = LINKS.slice(HIP, i).reduce((n, l) => n + l, 0); b[i].x = r.x + s * d; b[i].z = r.z + c * d; }
  let px = -s, pz = -c; for (let i = HIP - 1; i >= 0; i--) {
    const q = b[i + 1], p = b[i], L = LINKS[i]; let dx = p.x - q.x, dz = p.z - q.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    // it bends only so far at each joint, and straightens out when nothing is pulling on it
    let a = Math.atan2(px * dz - pz * dx, px * dx + pz * dz); a = clamp(a, -0.42, 0.42) * Math.exp(-0.7 * dt); const ca = Math.cos(a), sa = Math.sin(a); dx = px * ca - pz * sa; dz = pz * ca + px * sa;
    p.x = q.x + dx * L; p.z = q.z + dz * L; if (i < HIP - 1) { const [x, z] = sim.nav.clearOf(p.x, p.z, 0.32 - 0.03 * (HIP - i)); if ((x !== p.x || z !== p.z) && isOwned(sim.st, x, z)) { const k = 1 - Math.exp(-7 * dt); /* eased off it, or it buzzes against the edge */ dx = p.x + (x - p.x) * k - q.x; dz = p.z + (z - p.z) * k - q.z; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m; p.x = q.x + dx * L; p.z = q.z + dz * L; } }
    // however it got pushed, it swings there: it doesn't jump
    { const t = angleDiff(was[i], Math.atan2(dx, dz)); if (Math.abs(t) > most) { const n = was[i] + Math.sign(t) * most; dx = Math.sin(n); dz = Math.cos(n); p.x = q.x + dx * L; p.z = q.z + dz * L; } }
    px = dx; pz = dz;
  }
}
function stride(sim: Sim, r: RexRT, dist: number) {
  const was = Math.floor(r.gait); r.gait += dist / (0.75 + 0.4 * smooth(r.speed / 1.2) + 0.6 * smooth((r.speed - 2.6) / 2)); if (Math.floor(r.gait) === was) return;
  const s = (Math.floor(r.gait) % 2 ? 1 : -1) * 0.42, x = r.x + Math.cos(r.yaw) * s + Math.sin(r.yaw) * 0.4, z = r.z - Math.sin(r.yaw) * s + Math.cos(r.yaw) * 0.4; sim.sound('stomp', x, z); fx(r, 'step', x, 0, z); r.shake = Math.max(r.shake, r.speed > 3 ? 0.5 : 0.35);
}
/** Turn on the spot. */
function* turn(sim: Sim, r: RexRT, yaw: number, rate = 1.5): G {
  let w = 0; for (let t = 0; t < 6 && Math.abs(angleDiff(r.yaw, yaw)) > 0.04; t += sim.dt) { const d = angleDiff(r.yaw, yaw); w = damp(w, clamp(d * 3, -rate, rate), 7, sim.dt); r.yaw += w * sim.dt; stride(sim, r, Math.abs(w) * sim.dt * 0.75); yield; }
}
/** Along a line of points, turning like something with a long tail does. */
function* stomp(sim: Sim, r: RexRT, pts: number[], fast: number, opts: { until?: () => boolean; stop?: boolean } = {}): G {
  let i = 0; const n = pts.length / 2, P = (k: number) => [pts[k * 2], pts[k * 2 + 1]]; let w = 0;
  for (let t = 0; t < 45; t += sim.dt) {
    if (opts.until?.()) break;
    // look a little way down the line
    while (i < n - 1 && Math.hypot(P(i)[0] - r.x, P(i)[1] - r.z) < 0.9) i++;
    const [tx, tz] = P(i), dx = tx - r.x, dz = tz - r.z, d = Math.hypot(dx, dz), last = i === n - 1; if (last && (d < 0.18 || (d < 0.7 && dx * Math.sin(r.yaw) + dz * Math.cos(r.yaw) < 0))) break;
    const err = angleDiff(r.yaw, Math.atan2(dx, dz)), e = Math.abs(err), sharp = e > 0.95; w = damp(w, clamp(err * 3.4, -1.9, 1.9) * (last && d < 0.5 ? d * 2 : 1), 9, sim.dt); r.yaw += w * sim.dt;
    let left = d; for (let k = i; k < n - 1; k++) left += Math.hypot(P(k + 1)[0] - P(k)[0], P(k + 1)[1] - P(k)[1]);
    const v = sharp ? 0 : fast * (1 - 0.62 * smooth(e / 0.95)) * (opts.stop === false ? 1 : clamp(left / 1.4, 0.22, 1)); r.speed = damp(r.speed, v, sharp ? 6 : 3.2, sim.dt);
    r.x += Math.sin(r.yaw) * r.speed * sim.dt; r.z += Math.cos(r.yaw) * r.speed * sim.dt; stride(sim, r, r.speed * sim.dt + (sharp ? Math.abs(w) * sim.dt * 0.75 : 0)); yield;
  }
  if (opts.stop !== false) for (let t = 0; t < 0.25; t += sim.dt) { r.speed = damp(r.speed, 0, 14, sim.dt); r.x += Math.sin(r.yaw) * r.speed * sim.dt; r.z += Math.cos(r.yaw) * r.speed * sim.dt; yield; } r.speed = opts.stop === false ? r.speed : 0;
}
const during = function* (sim: Sim, r: RexRT, a: RexAct, sec: number, cues: [number, () => void][] = []): G { doing(r, a); let k = 0; for (let t = 0; t < sec; t += sim.dt) { while (k < cues.length && t >= cues[k][0]) cues[k++][1](); yield; } while (k < cues.length) cues[k++][1](); doing(r, 'walk'); };
const roar = (sim: Sim, r: RexRT) => during(sim, r, 'roar', 2.5, [[0.42, () => { sim.sound('roar', r.x, r.z); r.shake = 1; }], [1, () => { r.shake = Math.max(r.shake, 0.8); }]]);

// ---------------------------------------------------------------- walls to bite and people to eat
interface Spot { w: ClimbWall; u: number; s: number; p: V3; n: V3; x: number; z: number; yaw: number; score: number }
const PLAIN = new Set(['boulder', 'autobelay', 'toprope', 'lead', 'kids']);
/** Whether it would have a go at this one: not the freezer, the pools and pits, or anything with a motor in it. */
export const tasty = (sim: Sim, w: ClimbWall) => { const d = WALL_BY_ID[w.type]; return PLAIN.has(d.discipline) && !d.room && !d.landing && !d.tilts && !d.game && w.routes.length > 0 && !sim.heldForEvent(w.id); };
function mouthfuls(sim: Sim, floor: Floor, dist: Float32Array, need: number): Spot[] {
  const out: Spot[] = [];
  for (const w of sim.st.walls) {
    if (!tasty(sim, w)) continue; const f = wallFrame(w), holds = w.routes.flatMap((q) => q.holds);
    for (let u = 0.7; u <= w.width - 0.6; u += 0.4) for (const y of [1.75, 2.3, 2.8]) {
      const s = Math.min(f.length - 0.4, y), near = holds.filter((h) => Math.hypot(h.u - u, h.s - s) < 0.5).length; if (near < 2) continue;
      const p = wallPoint(f, u, s), n = wallNormal(f, u, s), l = Math.hypot(n.x, n.z) || 1, ox = n.x / l, oz = n.z / l; if (l < 0.5) continue;
      for (const [side, back] of [[0, 2.75], [0.5, 2.7], [-0.5, 2.7], [0, 3.1]]) {
        const a = Math.atan2(ox, oz) + side, x = p.x + Math.sin(a) * back, z = p.z + Math.cos(a) * back, i = floor.at(x, z); if (i < 0 || dist[i] > 1e8 || floor.clear[i] < need) continue;
        out.push({ w, u, s, p, n, x, z, yaw: Math.atan2(p.x - x, p.z - z), score: near * 0.6 + sim.rng.next() * 3 - dist[i] * 0.05 - Math.abs(side) * 2 }); break;
      }
    }
  }
  return out.sort((a, b) => b.score - a.score);
}
/** Teeth meet plywood: the holds there go everywhere, and every route that used them needs setting again. */
export function chomp(sim: Sim, r: RexRT, q: Pick<Spot, 'w' | 'u' | 's' | 'p' | 'n'>) {
  const cols: number[] = []; for (const route of q.w.routes) route.holds.forEach((h, i) => { if (Math.hypot(h.u - q.u, h.s - q.s) < 0.52 && !route.broken?.includes(i)) { (route.broken ??= []).push(i); cols.push(route.color); } });
  (q.w.bites ??= []).push({ u: q.u, s: q.s, seed: Math.floor(sim.rng.next() * 1e6) }); q.w.condition = clamp(q.w.condition - 0.05, 0.1, 1); sim.routeVersion++; r.bitten.add(q.w.id);
  sim.sound('crunch', q.p.x, q.p.z); fx(r, 'chips', q.p.x, q.p.y, q.p.z, q.n.x, q.n.z, cols); r.shake = 0.7;
}
function* biteWall(sim: Sim, r: RexRT, q: Spot): G {
  yield* turn(sim, r, Math.atan2(q.p.x - r.x, q.p.z - r.z)); r.aim = r.hit = q.p; yield* during(sim, r, 'bite', 1.75, [[0.62, () => { if (sim.st.walls.includes(q.w)) chomp(sim, r, q); }]]); r.hit = r.aim = null;
}
const adult = (sim: Sim, a: Agent) => { const p = sim.persons.get(a.personId), v = (a.ai as AgentAI).visit; return a.kind === 'customer' && a.visible && !a.climb && !a.guest && !a.swim && !a.outfit && a.belaying === undefined && !(a.ai as AgentAI).interrupt && !!p && p.age >= 18 && !p.friend && !v?.event && !v?.trip && !v?.party; };
/** The nearest grown-up it can get its nose to. */
function nextSnack(sim: Sim, r: RexRT, floor: Floor, dist: Float32Array, need: number) {
  let best: { a: Agent; x: number; z: number; d: number } | null = null;
  for (const a of sim.agents) {
    if (!adult(sim, a) || !isOwned(sim.st, a.x, a.z) || a.y > sim.nav.heightAt(a.x, a.z) + 0.3 || !(a.ai as AgentAI).fright) continue;
    for (let k = 0; k < 12; k++) { const q = (k / 12) * Math.PI * 2, x = a.x + Math.sin(q) * 2.55, z = a.z + Math.cos(q) * 2.55, i = floor.at(x, z); if (i < 0 || dist[i] > 1e8 || floor.clear[i] < need || floor.along(x, z, a.x, a.z) < 0.2 || sim.nav.cuts(x, z, a.x, a.z)) continue; const d = dist[i] + sim.rng.next() * 2; if (!best || d < best.d) best = { a, x, z, d }; }
  }
  return best;
}
function* eat(sim: Sim, r: RexRT, a: Agent): G {
  yield* turn(sim, r, Math.atan2(a.x - r.x, a.z - r.z), 2.2); if (!sim.byId.has(a.id)) return;
  r.hit = r.aim = { x: a.x, y: a.y + 0.95, z: a.z };
  yield* during(sim, r, 'snap', 0.95, [[0.52, () => { if (!sim.byId.has(a.id)) return; r.mouth = a; a.led = true; a.path = []; setAnim(a, 'munched'); sim.sound('chomp', a.x, a.z); r.shake = 0.4; }]]);
  r.hit = null; if (!r.mouth) { r.aim = null; return; }
  r.aim = null; yield* during(sim, r, 'gulp', 3.1, [[2.15, () => { swallow(sim, r, a); sim.sound('gulp', r.x, r.z); }]]);
  if (sim.rng.chance(0.6)) yield* during(sim, r, 'burp', 1.15, [[0.4, () => { sim.sound('burp', r.x, r.z); fx(r, 'chalk', r.x + Math.sin(r.yaw) * NOSE, 2.7, r.z + Math.cos(r.yaw) * NOSE, Math.sin(r.yaw), Math.cos(r.yaw)); }]]);
}
function swallow(sim: Sim, r: RexRT, a: Agent) {
  const p = sim.persons.get(a.personId); r.mouth = null; r.prey = -1; if (!sim.byId.has(a.id)) return; sim.removeAgent(a); if (!p) return;
  r.eaten.push(p.name); sim.st.people = sim.st.people.filter((q) => q !== p); sim.persons.delete(p.id); sim.st.reputation = clamp(sim.st.reputation - 0.04, 0, 5); sim.count('eaten');
}

// ---------------------------------------------------------------- the visit from beginning to end
const roadZ = (sim: Sim) => plotOf(sim.st).z1 + PAVE + ROAD / 2;
/** From the road to just inside the door, by way of the gate. */
function wayIn(sim: Sim) { const p = plotOf(sim.st), e = entrancePoints(sim.st); return [[p.gate + 2.2, p.z1 + PAVE + 1.7], [p.gate + 0.4, p.z1], [p.gate, p.z1 - 2.5], [e.door.x, e.door.z + 6.5], [e.door.x, e.door.z + 3]]; }
/** Is this inside the bulk of a climbing wall? */
export const inSolid = (sim: Sim, x: number, z: number) => !sim.nav.walkableW(x, z) && sim.st.walls.some((w) => { const q = wallWorldRect(w); return x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1; });
/** Somewhere open enough to lie down in full length, pointing away from the way out. There's a lot to weigh up, so it has a sniff round while it decides. */
function* bed(sim: Sim, floor: Floor, dist: Float32Array, home: Float32Array, need: number): Generator<undefined, { x: number; z: number; yaw: number } | null> {
  const list: { x: number; z: number; yaw: number; score: number }[] = []; const W = floor.w; let n = 0;
  for (let i = 0; i < dist.length; i += 1) {
    if (dist[i] > 1e8 || floor.clear[i] < need) continue; if (++n % 90 === 0) yield; const x = (i % W) * 0.5 + 0.25, z = Math.floor(i / W) * 0.5 + 0.25;
    for (let k = 0; k < 8; k++) { const yaw = (k / 8) * Math.PI * 2, s = Math.sin(yaw), c = Math.cos(yaw), r = (d: number, w: number) => Math.min(0, floor.room(x + s * d, z + c * d) - w); let q = 0; for (const [d, w] of [[-3.4, 0.2], [-2.6, 0.3], [-1.6, 0.45], [-0.7, 0.65], [0.6, 0.8], [1.3, 0.75], [2, 0.7], [2.8, 0.6]]) { q += r(d, w); if (floor.room(x + s * d, z + c * d) < 0.1) q -= 0.8; } if (sim.nav.cuts(x, z, x + s * 1.9, z + c * 1.9) || sim.nav.cuts(x + s * 1.9, z + c * 1.9, x + s * 3.2, z + c * 3.2)) q -= 4; for (const d of [1.4, 2, 2.6, 3.3]) if (inSolid(sim, x + s * d, z + c * d)) q -= 1.5; const j = floor.at(x - s * 2, z - c * 2); const score = q * 6 + Math.min(1.6, floor.clear[i]) - (j >= 0 && home[j] < 1e8 ? home[j] : 40) * 0.12 - dist[i] * 0.02 + (home[i] - (j >= 0 ? Math.min(home[j], 60) : 60) > 0.8 ? 0.7 : 0); if (score > (list.length > 60 ? list[60].score : -1e8)) { let at = list.length; while (at && list[at - 1].score < score) at--; list.splice(at, 0, { x, z, yaw, score }); if (list.length > 61) list.pop(); } }
  }
  // of the best few, the one they can drag it out of without knocking over the reception desk
  const out = exits(sim, floor), few: typeof list = []; for (const b of list) if (few.length < 24 && !few.some((o) => Math.hypot(o.x - b.x, o.z - b.z) < 0.8 && Math.abs(o.yaw - b.yaw) < 0.1)) few.push(b);
  let best: (typeof list)[0] | null = null, top = -1e9; for (const b of few) { yield; const k = b.score - scrape(sim, floor, out, b) * 4; if (k > top) { top = k; best = b; } } return best;
}
/** how wide it is lying down, at each point of the body from the tip of the tail */
const GIRTH = [0.1, 0.15, 0.2, 0.28, 0.35, 0.42, 0.6, 0.75, 0.55, 0.42, 0.3];
/** How much it would bump into on the way to the door from here. */
function scrape(sim: Sim, floor: Floor, out: ReturnType<Floor['flood']>[], b: { x: number; z: number; yaw: number }) {
  const s = Math.sin(b.yaw), c = Math.cos(b.yaw), body = [...LINKS, 0].map(() => ({ x: 0, z: 0, y: 0 })); body[HIP].x = b.x; body[HIP].z = b.z; let d = 0; for (let i = HIP + 1; i < body.length; i++) { d += LINKS[i - 1]; body[i].x = b.x + s * d; body[i].z = b.z + c * d; } d = 0; for (let i = HIP - 1; i >= 0; i--) { d += LINKS[i]; body[i].x = b.x - s * d; body[i].z = b.z - c * d; }
  const e = entrancePoints(sim.st), way = towed(floor, out, e, body[0]); if (!way) return 9; const r = { body, pull: 0, yaw: b.yaw, x: b.x, z: b.z, wayY: () => 0, way: round([[body[0].x, body[0].z], ...way, [e.door.x, e.door.z + 1], [e.door.x, e.door.z + 9]]) } as unknown as RexRT; let bump = 0;
  for (let n = 0; n < 200 && body[HIP + 2].z < e.door.z; n++) { r.pull += 0.25; drag(sim, r, floor, e.door.z - 0.3, e.door.x); for (let i = 3; i < body.length; i++) if (body[i].z < e.door.z - 0.9) bump += Math.max(0, GIRTH[i] - floor.room(body[i].x, body[i].z)) * 0.25; for (let i = 5; i + 1 < body.length; i++) { const p = body[i], q = body[i + 1]; if (Math.abs(p.x - e.door.x) > 0.8 && sim.nav.cuts(p.x, p.z, q.x, q.z)) bump += 0.35; } } return bump;
}
/** how far in from the door the way is clear dead ahead: it's too long to go round a corner in the doorway */
const runway = (floor: Floor, e: ReturnType<typeof entrancePoints>) => [4.2, 3.6, 3, 2.4, 1.8].find((k) => floor.along(e.door.x, e.door.z - 1.3, e.door.x, e.door.z - k) >= 0.7) ?? 1.2;
/** ways to the door for something this wide, widest first */
const exits = (sim: Sim, floor: Floor) => { const e = entrancePoints(sim.st), k = runway(floor, e); return [0.9, 0.75, 0.6, 0.5, 0.3].map((need) => floor.flood(e.door.x, e.door.z - k, need)); };
/** The line from its tail to the door. */
function towed(floor: Floor, out: ReturnType<Floor['flood']>[], e: ReturnType<typeof entrancePoints>, tip: { x: number; z: number }) {
  // with its tail at the door already it goes straight out, not back into the room for a run-up
  if (tip.z < e.door.z - 0.6 && tip.z > e.door.z - runway(floor, e) - 0.3 && Math.abs(tip.x - e.door.x) < 1.4 && floor.along(tip.x, tip.z, e.door.x, e.door.z - 1.2) > 0.2) return tip.z < e.door.z - 1.5 ? [[e.door.x, e.door.z - 1.2]] : [];
  for (const f of out) { const i = floor.at(tip.x, tip.z); let at = i >= 0 && f.dist[i] < 1e8 ? i : -1; if (at < 0) { let b = 2.2; for (let j = 0; j < f.dist.length; j++) if (f.dist[j] < 1e8) { const d = Math.hypot((j % floor.w) * 0.5 + 0.25 - tip.x, Math.floor(j / floor.w) * 0.5 + 0.25 - tip.z); if (d < b) { b = d; at = j; } } } if (at < 0) continue; const k0 = runway(floor, e), back = floor.path(f, e.door.x, e.door.z - k0, (at % floor.w) * 0.5 + 0.25, Math.floor(at / floor.w) * 0.5 + 0.25), way: number[][] = []; for (let k = back.length - 2; k >= 0; k -= 2) way.push([back[k], back[k + 1]]); way.push([e.door.x, e.door.z - 1.2]); return way; }
  return null;
}
/** Pay to have it taken away, or hope. */
const offer = (sim: Sim) => {
  const base = callOut(sim), odds = [0.35, 0.45, 1];
  return new Standoff(sim, 'rex', (n) => ({
    price: Math.round((base * [1, 1.6, 2.4][n]) / 50) * 50, chance: odds[n], pay: `Call ${TEAM}`, wait: 'Wait it out',
    title: ['There’s a T. rex in your gym', 'It’s still here', 'It has started to look at home'][n],
    body: [`${TEAM} can come and take it away, or you can hope it gets bored. It eats people and bites holds off the walls for as long as it’s here.`, `${TEAM} say they’re very busy today, so it’s going to cost more now.`, `${TEAM} have seen the photos. The price has gone up again.`][n],
    payDetail: 'Four people, a lorry and a very large dart gun. They’re on their way as soon as you say so.',
    waitDetail: n < 2 ? `Free. About a ${percent(odds[n])} chance it wanders off by itself in the next couple of hours.` : 'Free. It’s nearly full, so it will go this time, but not before it’s ready.',
  }), 'Emergencies');
};
/** Out the way it came and off down the road. */
function* bored(sim: Sim, r: RexRT, floor: Floor): Gen {
  const p = plotOf(sim.st), e = entrancePoints(sim.st), f = [0.75, 0.6, 0.5].map((need) => floor.flood(r.x, r.z, need)).find((q) => q.dist.some((d, i) => d < 1e8 && Math.hypot((i % floor.w) * 0.5 + 0.25 - e.door.x, Math.floor(i / floor.w) * 0.5 + 0.25 - (e.door.z - 2.2)) < 1));
  yield* during(sim, r, 'sniff', 1.8); yield* roar(sim, r); r.stage = 'off'; let run = 1.8; for (const k of [4.2, 3.6, 3, 2.4]) if (floor.along(e.door.x, e.door.z - 1, e.door.x, e.door.z - k) >= 0.5) { run = k; break; }
  const inside: number[][] = [[r.x, r.z]]; if (f) { const w = floor.path(f, r.x, r.z, e.door.x, e.door.z - run); for (let k = 2; k < w.length; k += 2) inside.push([w[k], w[k + 1]]); }
  yield* stomp(sim, r, round([...inside, [e.door.x, e.door.z - 1], [e.door.x, e.door.z + 1], [e.door.x, e.door.z + 3.5]]), 2.7, { stop: false });
  const z = p.z1 + PAVE + 1.9; r.alarm = false; settleDown(sim, r); let told = false;
  yield* stomp(sim, r, round([[r.x, r.z], [e.door.x, e.door.z + 6.5], [p.gate, p.z1 - 2.5], [p.gate - 0.4, p.z1], [p.gate - 2.6, p.z1 + PAVE + 1.4], [p.gate - 9, z], [p.x0 - 48, z]]), 6.2, { stop: false, until: () => { if (!told && r.x < p.gate - 12) { told = true; farewell(sim, r); } return r.x < p.x0 - 44; } });
  if (!told) farewell(sim, r); r.over = true;
}
const settleDown = (sim: Sim, r: RexRT) => sim.notify('good', 'It’s going', 'It has had enough of climbing, and it’s off down the road.', { x: r.x, z: r.z });
function* rampage(sim: Sim, r: RexRT): Gen {
  const st = sim.st, p = plotOf(st), e = entrancePoints(st), rng = sim.rng;
  // ---------- something is coming
  for (const k of [0.25, 0.4, 0.6]) { yield* wait(sim, 0.95); sim.sound('rumble', r.x, r.z); r.shake = k; for (const a of sim.agents) if (a.visible && !a.climb && !a.bubble && rng.chance(0.35)) { a.bubble = 'question'; a.bubbleT = 1.6; } }
  const way = wayIn(sim), line = round([[r.x, r.z], [p.gate + 9, r.z], ...way.slice(0, 3)]); r.aim = { x: e.door.x, y: 2, z: e.door.z };
  yield* stomp(sim, r, line, 6.4); sim.notify('bad', 'A T. rex has got in through the gate', 'Everybody stay calm. It can smell chalk.', { x: r.x, z: r.z });
  r.alarm = true; for (const a of sim.agents) if (a.bubble === 'question') a.bubble = null; yield* turn(sim, r, Math.atan2(e.door.x - r.x, e.door.z - r.z)); yield* roar(sim, r); announce(sim, rng.pick(['Would the owner of a large green lizard please come to reception.', 'This is not a drill. Please make your way calmly towards anywhere else.', 'A reminder that all visitors must sign in at reception. All visitors.']));
  // ---------- in through the door
  r.stage = 'rampage'; let floor = new Floor(sim); const inner = floor.lobby(e.door.x, e.door.z); yield* stomp(sim, r, round([[r.x, r.z], ...way.slice(3), [e.door.x, e.door.z + 1], [e.door.x, e.door.z - 0.6], ...inner]), 2.6);
  floor = new Floor(sim); let seen = sim.layoutVersion; const fresh = () => { if (seen !== sim.layoutVersion) { seen = sim.layoutVersion; floor = new Floor(sim); } };
  /** the widest berth that still lets it get about */
  const reach = () => { fresh(); for (const need of [0.75, 0.6, 0.5]) { const f = floor.flood(r.x, r.z, need); let n = 0; for (const d of f.dist) n += +(d < 1e8); if (n > 130 || need === 0.5) return { ...f, need }; } throw new Error('unreachable'); };
  r.aim = null; yield* roar(sim, r); const deal = offer(sim); let sent = false;
  /** pay and they set off, whatever it happens to be doing */
  r.gens.push((function* () { while (deal.step() === 'waiting') yield; if (deal.state === 'paid') { sent = true; r.called = r.t; sim.notify('info', `${TEAM} are on their way`, 'They’ve asked you to keep it away from the biscuits.'); r.gens.push(recovery(sim, r)); } })());
  // ---------- a bit of this and a bit of that
  const grown = sim.agents.filter((a) => adult(sim, a)).length, first = clamp(Math.round(grown * 0.18), Math.min(2, grown), 5), walls: number[] = []; let bites = 0, full = 0;
  /** potter about, have a sniff at something and now and then shout */
  const potter = function* (): G {
    const f = reach(), W = floor.w; let to = -1, s = -1e9; for (let k = 0; k < 60; k++) { const i = rng.int(0, f.dist.length - 1); if (f.dist[i] > 1e8 || f.dist[i] < 3) continue; const q = Math.min(1.6, floor.clear[i]) - Math.abs(f.dist[i] - 9) * 0.08 + rng.next(); if (q > s) { s = q; to = i; } }
    if (to >= 0) yield* stomp(sim, r, floor.path(f, r.x, r.z, (to % W) * 0.5 + 0.25, Math.floor(to / W) * 0.5 + 0.25), 2.1, { until: () => deal.state !== 'waiting' });
    if (deal.state !== 'waiting') return; if (rng.chance(0.3)) yield* roar(sim, r); else { yield* during(sim, r, 'sniff', 1.8); yield* during(sim, r, 'walk', rng.range(1, 4)); }
  };
  for (let n = 0; n < 400; n++) {
    // once they've parked it's time to find somewhere to be found
    if (deal.state === 'gone' || (sent && (r.crew.length > 0 || r.t - r.called > 40))) break;
    // the longer it stays the more it gets through, but it does slow down
    const menu = first + deal.round * 2, most = 5 + deal.round * 3; if (full >= menu && bites >= most) { yield* potter(); continue; } if (n > 9 && n % 2) { yield* potter(); continue; } const f = reach();
    if (full < menu && (n % 2 === 0 || bites >= most)) {
      const q = nextSnack(sim, r, floor, f.dist, f.need); if (q) { r.prey = q.a.id; r.aim = q.a; yield* stomp(sim, r, floor.path(f, r.x, r.z, q.x, q.z), 3); r.aim = null; const a = q.a, d = Math.hypot(a.x - r.x, a.z - r.z); if (sim.byId.has(a.id) && adult(sim, a) && d < 3.4 && d > 1.6) { yield* eat(sim, r, a); full = r.eaten.length; } r.prey = -1; continue; }
      if (bites >= most) { yield* potter(); continue; }
    }
    if (bites < most) {
      const l = mouthfuls(sim, floor, f.dist, f.need).filter((q) => !sim.agents.some((a) => a.climb?.wallId === q.w.id || (Math.hypot(a.x - q.p.x, a.z - q.p.z) < 1 && a.y > 0.7))), q = l.find((o) => !walls.includes(o.w.id) && walls.length < 3) ?? l[0]; if (!q) { yield* potter(); continue; }
      walls.push(q.w.id); yield* stomp(sim, r, floor.path(f, r.x, r.z, q.x, q.z), 2.7); yield* biteWall(sim, r, q); bites++;
      const again = l.filter((o) => o.w === q.w && Math.hypot(o.u - q.u, o.s - q.s) > 0.75 && Math.hypot(o.x - r.x, o.z - r.z) < 1.4)[0]; if (again && bites < most && rng.chance(0.75)) { yield* biteWall(sim, r, again); bites++; }
    }
    if (n === 2) yield* roar(sim, r);
  }
  if (deal.state === 'gone') { yield* bored(sim, r, (fresh(), floor)); return; }
  // ---------- somewhere to have a lie down
  const f = reach(), home = floor.flood(e.door.x, e.door.z - 1.5, f.need), b = (doing(r, 'sniff'), yield* bed(sim, floor, f.dist, home.dist, f.need)) ?? { x: r.x, z: r.z, yaw: r.yaw };
  yield* stomp(sim, r, floor.path(f, r.x, r.z, b.x, b.z), 2.7); r.stage = 'crew'; yield* turn(sim, r, b.yaw); r.at = true;
  // it notices them about when they notice it
  for (let t = 0; r.darts.length + r.flying.length === 0 && t < 40; t += sim.dt) { const c = sim.byId.get(r.crew[0]); r.aim = c && isOwned(st, c.x, c.z) ? { x: c.x, y: 1.5, z: c.z } : null; if (r.act === 'walk' && t > 3 && Math.floor(t / 5) !== Math.floor((t - sim.dt) / 5)) yield* during(sim, r, 'sniff', 1.8); else yield; }
  yield* during(sim, r, 'sting', 0.55); yield* roar(sim, r); while (r.darts.length < DARTS && r.t - r.called < 130) { if (r.act === 'walk') yield* during(sim, r, 'sting', 0.55); yield; }
  // ---------- goodnight
  doing(r, 'sway'); for (let t = 0; t < 4.2; t += sim.dt) { r.dozy = Math.min(1, r.dozy + sim.dt / 3.4); stride(sim, r, 0.32 * sim.dt); yield; }
  doing(r, 'fall'); r.aim = null; sim.sound('groan', r.x, r.z); for (let t = 0, hit = false; t < 2.1; t += sim.dt) { r.down = smooth(t / 1.15); if (!hit && t > 1.0) { hit = true; sim.sound('flump', r.x, r.z); r.shake = 1; for (let k = 0; k < 6; k++) { const q = r.body[HIP - 2 + k]; fx(r, 'flop', q.x, 0, q.z, k % 2 ? 1 : -1, 0); } } yield; }
  r.down = 1; r.stage = 'asleep'; doing(r, 'sleep'); r.alarm = false; r.speed = 0;
  sim.notify('good', 'It’s asleep', `${TEAM} have put enough in it to send off a bus. They would like to get it on the lorry before it wakes up.`, { x: r.x, z: r.z });
}

// ---------------------------------------------------------------- the people who come and get it
const DARTS = 5;
/** Walk in a straight line outside the building, where there's no floor plan to go by. */
export function* march(sim: Sim, a: Agent, pts: number[][], v: number): G {
  a.led = true; for (const [x, z] of pts) for (;;) { const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz), s = v * sim.dt; if (d <= s || d < 0.02) { a.x = x; a.z = z; break; } a.speed = v; a.yaw = Math.atan2(dx, dz); a.x += (dx / d) * s; a.z += (dz / d) * s; a.y = isOwned(sim.st, a.x, a.z) ? sim.nav.heightAt(a.x, a.z) : 0; setAnim(a, 'walk'); yield; } a.speed = 0;
}
function* recovery(sim: Sim, r: RexRT): Gen {
  const st = sim.st, p = plotOf(st), e = entrancePoints(st), z = roadZ(sim) - 0.5, park = p.gate - 8.6; yield* wait(sim, 5);
  const L: Lorry = (r.lorry = { x: p.x1 + 46, z, yaw: -Math.PI / 2, v: 11, ramp: 0, roll: 0 }); sim.sound('horn', L.x, z); let near = false;
  while (L.x > park + 0.02) { const d = L.x - park; L.v = Math.min(L.v, Math.max(0.25, Math.sqrt(2 * 3.2 * d))); L.x = Math.max(park, L.x - L.v * sim.dt); if (!near && d < 14) { near = true; sim.sound('brakes', L.x, z); } yield; } L.v = 0;
  sim.notify('info', `${TEAM} are here`, 'Four people, one lorry and a very large dart gun.', { x: p.gate, z: p.z1 });
  const crew: Agent[] = [], done = { shots: 0, at: 0 };
  for (let i = 0; i < 4; i++) {
    const q = makePerson(st, sim.rng, 'casual', { groupId: -9 }); sim.persons.set(q.id, q); const a = sim.spawnAgent('customer', park - 3.2 - (i > 1 ? 1 : 0), z + (i % 2 ? 1 : -1) * 1.65, { person: q, visit: newVisit(sim, q, st.minute, { event: 'crew', budget: 0 }) });
    a.outfit = 'recovery'; a.led = true; a.carry = i < 2 ? 'dartgun' : 'none'; a.shoes = 'street'; a.maxSpeed = 2.7; a.yaw = L.yaw; (a.ai as AgentAI).vip = true; (a.ai as AgentAI).task = 'Looking for a T. rex'; crew.push(a); r.crew.push(a.id);
    a.ai.gen = helper(sim, a, r, i, done, () => { r.lorry && (r.lorry.ramp = 1); });
  }
  for (let t = 0; t < 1.6; t += sim.dt) { L.ramp = smooth(t / 1.6); yield; }
  while (r.stage !== 'asleep' && r.t - r.called < 200) yield;
  // ---------- ropes on, and out the way it came
  yield* wait(sim, 3.2); for (let t = 0; done.at < 4 && t < 14; t += sim.dt) yield;
  const floor = new Floor(sim), tip = r.body[0], inside = towed(floor, exits(sim, floor), e, tip) ?? [];
  const rear = L.x + 4.6, foot = rear + 2.3, outside = [[e.door.x, e.door.z + 1], [e.door.x, e.door.z + 5.5], [p.gate, p.z1 - 3], [p.gate, p.z1 + PAVE - 1], [foot + 0.7, z - 1.1], [foot - 0.4, z], [rear, z], [L.x - 1.65, z]];
  r.way = round([[tip.x, tip.z], ...inside, ...outside]); r.wayY = (x, zz) => (Math.abs(zz - z) > 1.3 || x > foot ? 0 : x > rear ? (0.955 * (foot - x)) / 2.3 : 0.955); r.pull = 0; r.rope = 'crew'; r.stage = 'haul';
  const total = lengthOf(r.way), ramp = total - Math.abs(foot - (L.x - 1.65)); let v = 0;
  for (let k = 0; r.pull < total && r.t - r.called < 360; ) {
    // heave … and heave: it comes along in pulls, until the winch takes over
    const winch = r.pull > ramp - 0.3; if (winch && r.rope === 'crew') { r.rope = 'winch'; r.stage = 'load'; sim.sound('winch', L.x, z); yield* wait(sim, 0.6); }
    const beat = (r.t * 0.8) % 1; v = damp(v, winch ? 1.05 : 0.95 + 0.75 * Math.max(0, Math.sin(beat * Math.PI * 2)), 6, sim.dt); r.pull = Math.min(total, r.pull + v * sim.dt); drag(sim, r, floor, e.door.z - 0.3, e.door.x); const q = Math.floor(r.t * 0.8); if (q !== k) { k = q; if (winch) { if (q % 2) sim.sound('winch', L.x, z); } else sim.sound(q % 3 ? 'scrape' : 'heave', r.x, r.z); } yield;
  }
  while (r.crew.some((id) => sim.byId.has(id)) && r.t - r.called < 400) yield;
  // (too long for the bed: the ramp comes up level and its chin rides on that)
  for (let t = 0; t < 1.3; t += sim.dt) { L.ramp = 1 - 0.23 * smooth(t / 1.3); yield; } sim.sound('horn', L.x, z); r.stage = 'away'; r.rope = 'none';
  // ---------- away, chin bouncing on the tailboard
  const end = p.x0 - 60; for (let quiet = false; L.x > end; ) { L.v = Math.min(9, L.v + 1.7 * sim.dt); const d = L.v * sim.dt; L.x -= d; for (const q of r.body) q.x -= d; r.x -= d; if (!quiet && L.x < p.gate - 24) { quiet = true; farewell(sim, r); } yield; }
  r.over = true;
}
const lengthOf = (w: number[]) => { let n = 0; for (let i = 2; i < w.length; i += 2) n += Math.hypot(w[i] - w[i - 2], w[i + 1] - w[i - 1]); return n; };
/** a point part of the way along */
export function along(w: number[], d: number) { let x = w[0], z = w[1], yaw = 0; for (let i = 2; i < w.length; i += 2) { const dx = w[i] - w[i - 2], dz = w[i + 1] - w[i - 1], l = Math.hypot(dx, dz); if (l < 1e-6) continue; yaw = Math.atan2(dx, dz); if (d <= l || i === w.length - 2) { const k = d / l; return { x: w[i - 2] + dx * k, z: w[i - 1] + dz * k, yaw }; } d -= l; x = w[i]; z = w[i + 1]; } return { x, z, yaw }; }
/** Tail first: every part of it follows the part in front. */
function drag(sim: Sim, r: RexRT, floor: Floor, sill: number, door: number) {
  const b = r.body, t = along(r.way, r.pull); b[0].x = t.x; b[0].z = t.z; let px = -Math.sin(t.yaw), pz = -Math.cos(t.yaw);
  // each part follows the one in front, and once it reaches the line it's being pulled along it stays on it, so nothing clips the door frame
  for (let i = 1, d = 0; i < b.length; i++) {
    const q = b[i - 1], p = b[i], L = LINKS[i - 1], was = p.z; d += L; let dx = p.x - q.x, dz = p.z - q.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const w = smooth((r.pull - d) / 0.8 + 1);
    if (w > 0) { const o = along(r.way, Math.max(0, r.pull - d)); let ox = o.x - q.x, oz = o.z - q.z; const m = Math.hypot(ox, oz); if (m > 0.1) { ox /= m; oz /= m; dx += (ox - dx) * w; dz += (oz - dz) * w; const n = Math.hypot(dx, dz) || 1; dx /= n; dz /= n; } }
    // its head flops round anything solid rather than going through it
    if (i > HIP) { const bad = (a: number) => { const c = Math.cos(a), s = Math.sin(a), ex = q.x + (dx * c + dz * s) * (L + 0.15), ez = q.z + (dz * c - dx * s) * (L + 0.15); return inSolid(sim, ex, ez) || inSolid(sim, (ex + q.x) / 2, (ez + q.z) / 2) || (isOwned(sim.st, ex, ez) && isOwned(sim.st, q.x, q.z) && sim.nav.cuts(q.x, q.z, ex, ez)); }; if (bad(0)) for (let k = 1; k < 26; k++) { const a = !bad(k * 0.05) ? k * 0.05 : !bad(-k * 0.05) ? -k * 0.05 : 0; if (a) { const c = Math.cos(a), s = Math.sin(a), ex = dx * c + dz * s; dz = dz * c - dx * s; dx = ex; break; } } }
    if (i > 1) { const a = clamp(Math.atan2(pz * dx - px * dz, px * dx + pz * dz), -0.75, 0.75), c = Math.cos(a), s = Math.sin(a), ex = px * c + pz * s, ez = pz * c - px * s; dx = ex; dz = ez; } p.x = q.x + dx * L; p.z = q.z + dz * L;
    // it slides off the corners of things
    for (let k = 0; k < 3 && i > 2 && p.z < sill; k++) { const f = floor.soft(p.x, p.z), g = Math.min(0.75, GIRTH[i]) - f.room, l = Math.hypot(f.x, f.z); if (g <= 0 || l < 1e-3) break; p.x += (f.x / l) * g * 0.6; p.z += (f.z / l) * g * 0.6; dx = p.x - q.x; dz = p.z - q.z; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m; p.x = q.x + dx * L; p.z = q.z + dz * L; }
    // and it only leaves by the door, not through the wall beside it
    if (was < sill + 0.3 && p.z > sill - 0.15 && Math.abs(p.x - door) > 0.85) { p.z = sill - 0.15; const o = p.z - q.z; if (Math.abs(o) < L) p.x = q.x + Math.sign(p.x - q.x || 1) * Math.sqrt(L * L - o * o); dx = (p.x - q.x) / L; dz = o / L; }
    px = dx; pz = dz;
  }
  for (const q of b) q.y = r.wayY(q.x, q.z);
  const h = b[HIP], f = b[HIP + 1], u = b[HIP - 1]; r.x = h.x; r.z = h.z; r.yaw = Math.atan2(f.x - u.x, f.z - u.z);
}
/** One of the crew: two with dart guns, two with the ropes, and all four on the end of them afterwards. */
function* helper(sim: Sim, a: Agent, r: RexRT, i: number, done: { shots: number; at: number }, _ready: () => void): Gen {
  const ai = a.ai as AgentAI, st = sim.st, p = plotOf(st), e = entrancePoints(st), side = i % 2 ? 1 : -1, z = roadZ(sim) - 0.5, park = p.gate - 8.6, kerb = p.z1 + PAVE - 0.7;
  yield* wait(sim, 0.4 + i * 0.35);
  yield* march(sim, a, [...(i % 2 ? [[park - 5.6, z + 1.65], [park - 5.6, z - 1.9]] : []), [park - 3, kerb], [p.gate + side * 0.6, kerb - 0.3], [p.gate + side * 0.7, p.z1 - 1.5], [e.door.x + side * 0.55, e.door.z + 4.4 + (i > 1 ? 0.9 : 0)]], 3.1);
  while (r.stage === 'rampage' && !r.at) { faceTo(a, e.door.x, e.door.z); setAnim(a, i < 2 ? 'aim' : 'idle'); yield; }
  yield* march(sim, a, [[e.door.x + side * 0.5, e.door.z + 1], [e.door.x + side * 0.5, e.door.z - 1.3]], 2.6); a.led = false;
  // ---------- somewhere with a clear shot, not too close
  const h = r.body[HIP], open = (R0: number, R1: number) => { let b = { x: a.x, z: a.z, s: -1e9 }; for (let k = 0; k < 60; k++) { const q = sim.rng.next() * Math.PI * 2, R = sim.rng.range(R0, R1), x = h.x + Math.sin(q) * R, zz = h.z + Math.cos(q) * R; if (!isOwned(st, x, zz) || !sim.nav.walkableW(x, zz) || sim.nav.cuts(x, zz, h.x, h.z) || r.body.some((m) => Math.hypot(m.x - x, m.z - zz) < 1.9)) continue; const s = -Math.hypot(x - a.x, zz - a.z) * 0.25 - r.crew.reduce((n, id) => { const c = sim.byId.get(id); return n + (c && c !== a && Math.hypot((ai.goal ? c.x : c.x) - x, c.z - zz) < 1.3 ? 3 : 0); }, 0) + (Math.sin(q - r.yaw) * side > 0 ? 1.2 : 0); if (s > b.s) b = { x, z: zz, s }; } return b; };
  const s = i < 2 ? open(3.6, 5.6) : open(4.4, 6.6); yield* walkTo(sim, a, s.x, s.z, 16, 0.3); a.speed = 0;
  if (i < 2) {
    ai.task = 'Aiming very carefully'; const mine = i ? 2 : 3; for (let k = 0; k < mine; k++) {
      for (let t = 0; t < 1.15 + i * 0.35 + (k ? 0.35 : 0); t += sim.dt) { faceTo(a, r.x, r.z); setAnim(a, 'aim'); a.look = { x: r.x, y: 1.9, z: r.z }; yield; }
      // into whichever flank is facing
      const lx = (a.x - r.x) * Math.cos(r.yaw) - (a.z - r.z) * Math.sin(r.yaw), sd = lx > 0 ? 1 : -1, n = done.shots++, spot = PLACE.FLANK[n % PLACE.FLANK.length], at: [number, number, number] = [spot[1][0] * sd, spot[1][1], spot[1][2]], c = Math.cos(r.yaw), q = Math.sin(r.yaw), tx = r.x + at[0] * c + at[2] * q, tz = r.z - at[0] * q + at[2] * c, d = Math.hypot(tx - a.x, tz - a.z) || 1, ux = (tx - a.x) / d, uz = (tz - a.z) / d, shot = { x: a.x + ux * 0.8, y: a.y + 1.42, z: a.z + uz * 0.8, tx, ty: at[1], tz, t: 0, dur: Math.max(0.12, d / 24) };
      a.animT = 0; a.animVar++; sim.sound('dart', a.x, a.z); r.flying.push(shot); for (; shot.t < shot.dur; shot.t += sim.dt) yield; r.flying.splice(r.flying.indexOf(shot), 1);
      const wx = -ux, wz = -uz; r.darts.push({ bone: spot[0], at, dir: [-(wx * c - wz * q), 0.12, -(wx * q + wz * c)] }); fx(r, 'dart', tx, at[1], tz, wx, wz);
    }
  }
  while (r.stage !== 'asleep') { faceTo(a, r.x, r.z); a.look = { x: r.x, y: 1.6, z: r.z }; setAnim(a, i < 2 ? 'aim' : 'idle'); yield; }
  yield* wait(sim, 1.3); a.look = null; a.carry = 'none'; if (i === 0) { setAnim(a, 'highfive'); yield* wait(sim, 0.6); }
  // ---------- each takes a rope to the tail
  ai.task = 'Tying a rope to a T. rex'; a.maxSpeed = 1.9; const tail = r.body[2], away = Math.atan2(r.body[0].x - tail.x, r.body[0].z - tail.z), tx = tail.x + Math.cos(away) * side * 0.75 + Math.sin(away) * (i > 1 ? 0.8 : 0), tz = tail.z - Math.sin(away) * side * 0.75 + Math.cos(away) * (i > 1 ? 0.8 : 0), c = sim.nav.nearestWalkable(tx, tz, 3); if (c) yield* walkTo(sim, a, (c[0] + 0.5) * NAV_RES, (c[1] + 0.5) * NAV_RES, 9, 0.35); faceTo(a, tail.x, tail.z); yield* act(sim, a, 'inspect', 1.6); done.at++;
  while (r.stage === 'asleep') yield;
  // ---------- pull: in two files ahead of it, all the way to the lorry
  ai.task = 'Heaving'; a.led = true; const ahead = 1.5 + (i > 1 ? 1.35 : 0), from = { x: a.x, z: a.z }; let k = 0; const total = lengthOf(r.way);
  while (r.stage === 'haul') { const q = along(r.way, Math.min(total, r.pull + ahead)); k = Math.min(1, k + sim.dt / 1.4); const w = smooth(k), x = q.x + Math.cos(q.yaw) * side * 0.42, zz = q.z - Math.sin(q.yaw) * side * 0.42, ox = a.x, oz = a.z; a.x = from.x + (x - from.x) * w; a.z = from.z + (zz - from.z) * w; a.speed = Math.hypot(a.x - ox, a.z - oz) / Math.max(1e-3, sim.dt); a.yaw = k < 0.7 ? Math.atan2(a.x - ox, a.z - oz) : a.yaw + angleDiff(a.yaw, q.yaw) * Math.min(1, sim.dt * 6); a.y = isOwned(st, a.x, a.z) ? sim.nav.heightAt(a.x, a.z) : 0; setAnim(a, k < 0.8 ? 'walk' : 'haul'); yield; }
  // ---------- out of the way while the winch does the rest, then back in the cab
  ai.task = 'Letting the winch do it'; const L = r.lorry!, off = i % 2 ? 1 : -1; yield* march(sim, a, [[a.x + 0.9, z + off * (1.9 + (i > 1 ? 0.5 : 0))], [L.x + 5.4 - i * 0.5, z + off * (1.95 + (i > 1 ? 0.35 : 0))]], 1.5);
  while (r.pull < total - 0.05 && r.stage === 'load') { faceTo(a, r.x, r.z); setAnim(a, i === 2 ? 'cheer' : 'idle'); yield; }
  yield* wait(sim, i * 0.3); yield* march(sim, a, [[L.x - 1.8, z + off * 1.9], [L.x - 3.2, z + off * 1.7]], 1.9); sim.persons.delete(a.personId);
}
function farewell(sim: Sim, r: RexRT) {
  const st = sim.st, n = r.eaten.length, broken = st.walls.filter((w) => w.routes.some((q) => q.broken?.length)), routes = broken.reduce((k, w) => k + w.routes.filter((q) => q.broken?.length).length, 0), names = n > 2 ? `${r.eaten.slice(0, -1).join(', ')} and ${r.eaten[n - 1]}` : r.eaten.join(' and ');
  st.reputation = clamp(st.reputation - 0.12, 0, 5); st.modifiers = st.modifiers.filter((m) => m.id !== 'rex'); st.modifiers.push({ id: 'rex', label: 'The T. rex incident', until: st.day + 4, demand: 0.88 }); sim.count('rexVisits');
  sim.notify('warn', r.stage === 'off' ? 'The T. rex has gone' : 'The T. rex has been taken away', `${n ? `It ate ${n === 1 ? 'one person' : `${n} people`}: ${names}.` : 'Nobody was eaten.'} ${routes ? `${routes} route${routes === 1 ? ' has' : 's have'} lost holds and need${routes === 1 ? 's' : ''} setting again. Click a bitten wall and choose Reset.` : 'The walls got away with it.'}`, broken[0] ? { x: broken[0].x + 1, z: broken[0].z + 1 } : undefined);
  if (r.stage === 'off') post(sim, { who: 'Neighbourhood watch', text: sim.rng.pick(['Has anybody else just seen that go past the bins.', 'Large lizard heading west on foot. Very fit, whoever it is.', 'It stopped at the crossing. Better than most of you.']), tone: 0, likes: 1200 });
  else post(sim, { who: TEAM, text: sim.rng.pick(['Collected one (1) large lizard from a climbing gym this afternoon. It had chalk on its nose. It’s fine. It’s asleep.', 'To answer your question, yes, it did get further up the wall than any of us could.', 'Lovely to meet everyone today. Sorry about the holds.']), tone: 0, likes: 1900 });
  if (n) post(sim, { who: 'Front desk', text: 'We’re aware of the feedback about the T. rex. We’re looking into a sign.', tone: -1, likes: 640 });
}

// ---------------------------------------------------------------- everybody else
/** Who drops everything. Anyone up a ladder, on a rope or in the sauna doesn't notice until they're done. */
/** Something worth running away from. */
export interface Menace { x: number; z: number; body: { x: number; z: number }[]; alarm: boolean; prey: number; down: number; stage: string; what?: string }
export const startled = (sim: Sim, a: Agent) => { const ai = a.ai as AgentAI; return !a.outfit && !a.held && a.visible && !a.climb && !a.swim && !a.curtain && a.belaying === undefined && !ai.interrupt && !ai.stepping && a.ladder === undefined && a.y < sim.nav.heightAt(a.x, a.z) + 0.3 + (a.anim === 'sit' || a.anim === 'eat' ? 0.6 : 0); };
/** How far the nearest part of it is. */
export const rexNear = (r: { body: { x: number; z: number }[] }, x: number, z: number) => { let d = 1e9; for (const p of r.body) d = Math.min(d, Math.hypot(p.x - x, p.z - z)); return d; };
/**
 * Run away, and come back when it's over. Whatever they were doing is put on hold rather than ended, so
 * afterwards the queue is still a queue, the class is still a class and a coffee is still being made.
 */
export function* fright(sim: Sim, a: Agent, r: Menace): Gen {
  const ai = a.ai as AgentAI, here = () => sim.rex === (r as unknown) || sim.trouble?.menace === r, { x, z, y, yaw, anim, animVar, carry, seatH, look, maxSpeed, harness } = a, was = { goal: ai.goal, lockY: ai.lockY, exit: ai.exit, arrived: ai.arrived, stuck: ai.stuck, task: ai.task, arriveR: ai.arriveR, fails: ai.walkFails }, going = !!ai.goal && !ai.arrived, rng = sim.rng;
  a.path = []; a.pathIdx = 0; a.speed = 0; a.look = null; a.carry = 'none'; a.talking = -1; ai.exit = null; ai.lockY = null; a.want = undefined; void harness;
  // everybody works it out in their own time
  setAnim(a, 'idle'); for (let t = 0, n = rng.range(0.1, 1.1); t < n; t += sim.dt) { faceTo(a, r.x, r.z); yield; } a.bubble = 'alert'; a.bubbleT = 1.8; if (rng.chance(0.3)) sim.sound('scream', a.x, a.z);
  if (!sim.nav.walkableW(a.x, a.z)) { const c = sim.nav.nearestWalkable(a.x, a.z, 6); if (c) { const tx = (c[0] + 0.5) * NAV_RES, tz = (c[1] + 0.5) * NAV_RES; ai.stepping = { fx: a.x, fz: a.z, fy: a.y, tx, tz, ty: sim.nav.heightAt(tx, tz), t: 0, dur: 0.5 }; while (ai.stepping) yield; } }
  ai.task = `Running away from ${r.what ?? 'a T. rex'}`; a.maxSpeed = rng.range(2.3, 2.9) * (a.kind === 'staff' || (ai.person?.age ?? 30) > 12 ? 1 : 0.85); const e = entrancePoints(sim.st), brave = rng.chance(0.3);
  while (r.alarm && here()) {
    if (r.prey === a.id) { a.path = []; faceTo(a, r.x, r.z); setAnim(a, a.id % 3 === 0 ? 'phone' : 'cower'); ai.task = a.id % 3 === 0 ? 'Filming it, for some reason' : 'Keeping very still'; yield; continue; }
    // somewhere further off that doesn't mean running past it
    let best: { x: number; z: number; s: number } | null = null; const ax = a.x - r.x, az = a.z - r.z, now = Math.hypot(ax, az) || 1;
    for (let k = 0; k < 14; k++) {
      const q = rng.next() * Math.PI * 2, R = rng.range(2, 11), px = k ? a.x + Math.sin(q) * R : e.outside.x + rng.range(-3, 3), pz = k ? a.z + Math.cos(q) * R : e.outside.z + rng.range(-0.8, 1.2); if (!sim.nav.walkableW(px, pz) || (!k && (r.stage === 'coming' || Math.hypot(r.x - e.door.x, r.z - e.door.z) < 5 || Math.hypot(a.x - e.door.x, a.z - e.door.z) > 9))) continue;
      const far = rexNear(r, px, pz), past = ((px - a.x) * -ax + (pz - a.z) * -az) / (now * Math.hypot(px - a.x, pz - a.z) || 1), s = Math.min(far, 10) - Math.max(0, past) * (now < 6 ? 9 : 3) - R * 0.12 + rng.next() * 1.5 + (k ? 0 : 4); if (!best || s > best.s) best = { x: px, z: pz, s };
    }
    if (best) { const g = walkTo(sim, a, best.x, best.z, 7, 0.5, () => !r.alarm || r.prey === a.id); while (!g.next().done) { if (a.anim === 'walk') setAnim(a, 'flee'); yield; } }
    // hide for as long as that seems like a good idea
    const cowers = !brave || rexNear(r, a.x, a.z) < 5; for (let t = 0, n = rng.range(2.5, 7); t < n && r.alarm && r.prey !== a.id && rexNear(r, a.x, a.z) > (t < 0.5 ? 1.6 : 3.4); t += sim.dt) { faceTo(a, r.x, r.z); a.look = { x: r.x, y: 2.4, z: r.z }; setAnim(a, cowers ? 'cower' : 'phone'); yield; } a.look = null; yield;
  }
  // it's lying down: some come for a closer look
  a.bubble = null; a.maxSpeed = Math.min(1.7, maxSpeed + 0.2);
  if (here() && r.down === 1 && a.kind === 'customer' && isOwned(sim.st, a.x, a.z) && rng.chance(0.5)) {
    ai.task = 'Having a look at the T. rex'; yield* wait(sim, rng.range(0.4, 2.2)); let c: { x: number; z: number } | null = null; for (let k = 0; k < 24 && !c; k++) { const m = rng.pick(r.body), q = rng.next() * Math.PI * 2, px = m.x + Math.sin(q) * 2.5, pz = m.z + Math.cos(q) * 2.5; if (sim.nav.walkableW(px, pz) && isOwned(sim.st, px, pz) && rexNear(r, px, pz) > 2 && !sim.nav.cuts(px, pz, m.x, m.z) && !sim.agents.some((b) => b !== a && Math.hypot(b.x - px, b.z - pz) < 0.7)) c = { x: px, z: pz }; }
    if (c && (yield* walkTo(sim, a, c.x, c.z, 9, 0.3, () => r.stage !== 'asleep'))) { const m = r.body.reduce((p, q) => (Math.hypot(q.x - a.x, q.z - a.z) < Math.hypot(p.x - a.x, p.z - a.z) ? q : p)), pose = rng.pick(['phone', 'phone', 'selfie', 'cheer', 'idle'] as const); for (let t = 0, n = rng.range(3.5, 7); t < n && r.stage === 'asleep'; t += sim.dt) { faceTo(a, m.x, m.z); if (pose === 'selfie') a.yaw += Math.PI; else a.look = { x: m.x, y: 0.8, z: m.z }; setAnim(a, pose); yield; } a.look = null; }
  }
  // ---------- back to whatever it was
  ai.task = was.task; ai.walkFails = 0;
  if (!going) {
    const c = sim.nav.walkableW(x, z) ? null : sim.nav.nearestWalkable(x, z, 6), bx = c ? (c[0] + 0.5) * NAV_RES : x, bz = c ? (c[1] + 0.5) * NAV_RES : z; for (let k = 0; k < 2; k++) if (yield* walkTo(sim, a, bx, bz, 40, 0.15)) break;
    if (Math.hypot(a.x - x, a.z - z) < 2.5 && (Math.hypot(a.x - x, a.z - z) > 0.03 || Math.abs(a.y - y) > 0.02)) { setAnim(a, 'walk'); ai.stepping = { fx: a.x, fz: a.z, fy: a.y, tx: x, tz: z, ty: y, t: 0, dur: clamp(Math.hypot(a.x - x, a.z - z) / 0.8, 0.3, 1.2) }; while (ai.stepping) yield; }
    a.x = x; a.z = z; a.y = y; a.yaw = yaw; a.path = [];
  } else a.path = [];
  a.maxSpeed = maxSpeed; a.seatH = seatH; a.look = look; a.carry = carry; a.speed = 0; ai.goal = was.goal; ai.lockY = was.lockY; ai.exit = was.exit; ai.arrived = was.arrived; ai.stuck = 0; ai.arriveR = was.arriveR; ai.walkFails = was.fails; setAnim(a, going ? 'walk' : anim, animVar);
}

// ---------------------------------------------------------------- setting it off, and keeping it going
/** Why it can't come just now, if it can't. */
export function rexReady(sim: Sim): string | null {
  if (sim.rex) return 'It’s already here';
  if (sim.st.minute < DAY_OPEN || sim.st.minute > DAY_CLOSE - 60) return 'Try again while the gym is open';
  return null;
}
export function sendRex(sim: Sim): boolean {
  if (rexReady(sim)) return false; const p = plotOf(sim.st), x = p.x1 + 34, z = p.z1 + PAVE + 1.9;
  const body = [...LINKS, 0].map(() => ({ x: 0, z: 0, y: 0 })), r: RexRT = (sim.rex = { stage: 'coming', t: 0, called: 0, x, z, yaw: -Math.PI / 2, speed: 0, gait: 0, duck: 0, dozy: 0, down: 0, act: 'walk', actT: 0, ahead: 9, aim: null, hit: null, body, at: false, prey: -1, mouth: null, darts: [], flying: [], lorry: null, crew: [], rope: 'none', alarm: false, over: false, fx: [], fxN: 0, shake: 0, eaten: [], bitten: new Set(), gens: [], pull: 0, way: [], wayY: () => 0 });
  let d = -TAIL; body.forEach((q, i) => { q.x = x + Math.sin(r.yaw) * d; q.z = z + Math.cos(r.yaw) * d; d += LINKS[i] ?? 0; }); r.gens.push(rampage(sim, r));
  // the road is shut: people on their way over either wait or think better of it
  const now = sim.st.minute; sim.arrivals = sim.arrivals.filter((a) => a.minute > now + 130 || sim.rng.chance(0.55)).map((a) => (a.minute > now + 130 ? a : { ...a, minute: now + 130 + (a.minute - now) * 0.5 })).sort((a, b) => a.minute - b.minute);
  sim.nextTannoy = Math.max(sim.nextTannoy, now + 140); return true;
}
export function stepRex(sim: Sim, dt: number) {
  const r = sim.rex; if (!r) return; r.t += dt; r.actT += dt; r.shake = Math.max(0, r.shake - dt * 2.4);
  for (const g of [...r.gens]) { let over = true; try { over = !!g.next().done; } catch (e) { console.error('T. rex', e); r.over = true; } if (over) r.gens.splice(r.gens.indexOf(g), 1); }
  // head down for the doorway, from before its nose gets there until its shoulders are through
  const e = entrancePoints(sim.st), d = r.z - e.door.z, by = Math.abs(r.x - e.door.x) < 2.5 && d < 5.4 && d > -1.9; r.duck = damp(r.duck, by && !r.down ? 1 : 0, 3.4, dt);
  if (!r.down) trail(sim, r, dt);
  const open = (a: number) => { let k = 0.8; const ds = Math.sin(r.yaw + a), dc = Math.cos(r.yaw + a); while (k < 3.6 && !sim.nav.cuts(r.x + ds * (k - 0.2), r.z + dc * (k - 0.2), r.x + ds * k, r.z + dc * k) && !inSolid(sim, r.x + ds * k, r.z + dc * k)) k += 0.2; return k; };
  r.ahead = open(0); if (r.ahead < 2.8) { const a = open(0.6), b = open(-0.6); if (a > b + 0.5) r.veer = 1; else if (b > a + 0.5) r.veer = -1; else r.veer ||= 1; } else if (r.ahead >= 3.4) r.veer = 0;
  if (r.mouth) { const m = r.mouth; m.x = r.x + Math.sin(r.yaw) * 2.6; m.z = r.z + Math.cos(r.yaw) * 2.6; m.y = 0; }
  if (r.alarm) for (const a of sim.agents) { const ai = a.ai as AgentAI; if (!ai.fright && !a.led && startled(sim, a)) ai.fright = fright(sim, a, r); }
  if (r.over) { for (const id of r.crew) { const a = sim.byId.get(id); if (a) { sim.persons.delete(a.personId); sim.removeAgent(a); } } if (r.mouth) r.mouth.led = false; sim.rex = null; settle(sim, 'rex'); }
}
/** Nobody stands inside it: a gentle shove sideways, never into anything solid. */
export function shoo(sim: Sim, a: Agent) {
  const r = sim.rex!; if (a.climb || a.outfit || !a.visible || r.prey === a.id || r.stage === 'away' || r.stage === 'off') return; const R = r.down ? 1 : 0.85;
  for (const p of r.body) { const dx = a.x - p.x, dz = a.z - p.z, d = Math.hypot(dx, dz); if (d >= R || d < 1e-3) continue; const x = p.x + (dx / d) * R, z = p.z + (dz / d) * R, k = Math.min(1, (3 * sim.dt) / (R - d)); const nx = a.x + (x - a.x) * k, nz = a.z + (z - a.z) * k; if (sim.nav.walkableW(nx, nz) && !sim.nav.cuts(a.x, a.z, nx, nz)) { a.x = nx; a.z = nz; } }
}

