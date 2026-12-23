// The gym's animals in the pixel view: the cat, a pigeon that got in, the lamb and the penguin. They're
// put together from the same models as in 3D (baked a joint at a time by scripts/sprites.mjs).
import type { Agent } from '../sim/agentTypes';
import type { Sim } from '../sim/sim';
import { wallBase, wallFrame } from '../climbing/wallFrame';
import { V3, clamp } from '../util/math';
import type { Spr } from './iso';
import type { Live } from './live';
import { joint, sculpture } from './people';
import type { Room } from './room';

const swing = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * Math.min(1, k);
/** redrawn a dozen times a second, which is plenty for something this size */
abstract class Pet {
  x = 0; y = 0; z = 0; yaw = 0; t = Math.random() * 9; private s: Spr | null = null; private due = 0; private side = -1;
  protected abstract look(turn: number): Spr;
  get pos() { return { x: this.x, y: this.y + 0.25, z: this.z }; }
  draw(L: Live, R: Room, dt: number) { if ((this.due -= dt) <= 0 || !this.s || this.side !== R.turn) { this.due = 1 / 14; this.side = R.turn; this.s = this.look(R.turn); } const q = R.px(this.x, this.y, this.z), g = R.px(this.x, Math.max(0.02, this.y), this.z); if (this.y < 0.7) L.under(g, 6, 0.25); L.put(this.s, Math.round(q.x), Math.round(q.y), q.d); }
}
const CAT = 1.55;
export class PixelCat extends Pet {
  private path: number[] = []; private at = 0; private rest = 3; private mood: 'sleep' | 'sit' = 'sit'; private low = 0; private up = 0; happy = 0;
  constructor(at: { x: number; z: number }) { super(); this.x = at.x; this.z = at.z; }
  purr() { this.happy = 3; this.up = 0; }
  step(dt: number, sim: Sim) {
    this.t += dt; const moving = this.at * 2 < this.path.length;
    if (moving) { const dx = this.path[this.at * 2] - this.x, dz = this.path[this.at * 2 + 1] - this.z, d = Math.hypot(dx, dz), m = Math.min(d, dt * 0.95 * (1 - this.low)); if (d < 0.08) this.at++; else { this.x += (dx / d) * m; this.z += (dz / d) * m; this.yaw = swing(this.yaw, Math.atan2(dx, dz), dt * 6); } }
    else if ((this.rest -= dt) < 0 && this.happy <= 0) {
      let gx = this.x + (Math.random() - 0.5) * 12, gz = this.z + (Math.random() - 0.5) * 12; const nap = Math.random() < 0.6 && sim.st.walls.length > 0;
      if (nap) { const w = sim.st.walls[Math.floor(Math.random() * sim.st.walls.length)], b = wallBase(wallFrame(w), w.width * Math.random(), undefined, 1.4 + Math.random() * 0.9); gx = b.x; gz = b.z; }
      if (sim.nav.walkableW(gx, gz)) { const p = sim.nav.findPath(this.x, this.z, gx, gz); if (p?.length) { this.path = p; this.at = 0; } } this.mood = nap ? 'sleep' : 'sit'; this.rest = nap ? 25 + Math.random() * 45 : 6 + Math.random() * 12;
    }
    this.happy = Math.max(0, this.happy - dt); const asleep = !moving && this.mood === 'sleep' && this.happy <= 0;
    this.low += ((asleep ? 1 : 0) - this.low) * Math.min(1, dt * 2.2); this.up += ((!moving && !asleep ? 1 : 0) - this.up) * Math.min(1, dt * 3); this.y += (sim.nav.heightAt(this.x, this.z) - this.y) * Math.min(1, dt * 8);
  }
  get asleep() { return this.low > 0.8; }
  protected look(turn: number) {
    const L = this.low, U = this.up, k = this.t * 10, w = this.at * 2 < this.path.length ? 1 - L : 0, body = joint(null, 0, (-L * 0.105 - U * 0.012 + Math.abs(Math.sin(k)) * 0.008 * w) * CAT, -U * 0.03, -U * 0.62, 0, L * 0.12, CAT), parts: Parameters<typeof sculpture>[0] = [{ src: 'cat_body', at: body }]; body.k = CAT;
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([s, f], i) => { const front = i < 2; parts.push({ src: 'cat_leg', at: joint(body, s * 0.048, 0.17, f * 0.125, Math.sin(k + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.55 * w + (front ? -1.35 * L + 0.62 * U : 1.3 * L - 0.95 * U)), k: [1, 1 - 0.35 * L - (front ? -0.25 * U : 0.4 * U), 1] }); });
    const head = joint(body, 0, 0.275 - L * 0.07, 0.2, U * 0.6 + L * 0.42, L * 0.55 + (U > 0.5 ? Math.sin(this.t * 0.5) * 0.5 : 0), L * 0.25 + (this.happy > 0 ? Math.sin(this.t * 5) * 0.14 : 0), 1.12); parts.push({ src: 'cat_head', at: head }); if (L > 0.6 || this.happy > 0 || Math.sin(this.t * 0.83) > 0.985) parts.push({ src: 'cat_lids', at: head });
    let n = body; for (let i = 0; i < 7; i++) { n = joint(n, 0, i ? 0 : 0.235, i ? -0.052 : -0.19, i ? (w ? -0.13 : 0) : w + U * 0.62, L * 0.52 + U * 0.42 + (1 - L) * Math.sin(this.t * 1.7 - i * 0.55) * 0.2); parts.push({ src: i === 6 ? 'cat_tip' : 'cat_tail', at: n }); } return sculpture(parts, turn, this.yaw);
  }
}
export class PixelBird extends Pet {
  private n = -1; private from = new V3(); private to = new V3(); private k = 1; private span = 1;
  constructor(at: V3) { super(); this.x = at.x; this.y = at.y; this.z = at.z; }
  step(dt: number, p: { x: number; y: number; z: number; n: number }) {
    this.t += dt; if (p.n !== this.n) { this.n = p.n; this.from.set(this.x, this.y, this.z); this.to.set(p.x, p.y, p.z); this.k = 0; this.span = Math.max(1.2, this.from.distTo(this.to) / 4.4); }
    const air = this.k < 1; this.k = Math.min(1, this.k + dt / this.span); if (air) { const e = this.k * this.k * (3 - 2 * this.k), s = Math.sin(this.k * Math.PI), q = V3.lerp(this.from, this.to, e); this.x = q.x + Math.sin(this.k * 9) * 0.35 * s; this.y = q.y + s; this.z = q.z; this.yaw = swing(this.yaw, Math.atan2(this.to.x - this.from.x, this.to.z - this.from.z), dt * 7); } else if (Math.sin(this.t * 0.7) > 0.97) this.yaw += dt * 4;
  }
  protected look(turn: number) {
    const air = this.k < 1, b = joint(null, 0, 0, 0, air ? -0.25 * Math.sin(this.k * 6.28) : 0, 0, air ? Math.sin(this.t * 3) * 0.15 : 0, 2), f = Math.sin(this.t * 30), bob = air ? 0 : Math.max(0, Math.sin(this.t * 5.5)) * 0.04;
    return sculpture([{ src: 'pigeon_body', at: b }, { src: 'pigeon_head', at: joint(b, 0, 0.2, 0.085 + bob, 0, air ? 0 : Math.sin(this.t * 0.9) * 0.9, 0, 1.15) }, ...[-1, 1].map((s) => ({ src: 'pigeon_wing', at: joint(b, s * 0.062, 0.14, 0.02, 0, 0, air ? s * (1.35 + f * 0.75) : s * 0.06), k: [s, air ? 2.3 : 1, 1] as [number, number, number] }))], turn, this.yaw);
  }
}
export class PixelLamb extends Pet {
  private trail: { x: number; z: number; y: number }[] = []; private hop = 0; private sit = 0; private sp = 0; private bleat = 6; private up = 0.1;
  constructor(at: { x: number; z: number }) { super(); this.x = at.x; this.z = at.z; }
  /** walks exactly where they walked, a little way behind, so it never cuts through a wall */
  step(dt: number, lead: Agent | undefined, floor: (x: number, z: number) => number, baa: () => void) {
    this.t += dt; const T = this.trail, mat = 0.06;
    if (lead?.visible && lead.anim !== 'climb') { const p = T.at(-1); if (!p || Math.hypot(p.x - lead.x, p.z - lead.z) > 0.18) { if (p && Math.hypot(p.x - lead.x, p.z - lead.z) > 3) T.length = 0; T.push({ x: lead.x, z: lead.z, y: floor(lead.x, lead.z) }); if (T.length > 400) T.shift(); } }
    const high = !!lead && floor(lead.x, lead.z) > mat; let left = 0; for (let i = T.length - 1; i > 0; i--) left += Math.hypot(T[i].x - T[i - 1].x, T[i].z - T[i - 1].z); const next = T[0];
    if (next && left > 0.95 && !(high && next.y > mat && this.y < mat)) { const dx = next.x - this.x, dz = next.z - this.z, d = Math.hypot(dx, dz); this.sp += ((left > 4 ? 2.6 : left > 1.8 ? 1.5 : 1.05) - this.sp) * Math.min(1, dt * 4); const go = this.sp * dt; if (d <= go + 0.05) T.shift(); if (d > 1e-3) { const m = Math.min(d, go); this.x += (dx / d) * m; this.z += (dz / d) * m; this.yaw = swing(this.yaw, Math.atan2(dx, dz), dt * 7); } }
    else { this.sp -= this.sp * Math.min(1, dt * 8); if (lead) this.yaw = swing(this.yaw, Math.atan2(lead.x - this.x, lead.z - this.z), dt * 2.5); }
    const moving = this.sp > 0.3; this.sit = clamp(this.sit + (moving ? -dt * 3 : dt * 0.35), -1, 1); if (moving && this.hop <= 0 && Math.sin(this.t * 0.9) > 0.985) this.hop = 1; this.hop = Math.max(0, this.hop - dt * 1.8); this.y += (floor(this.x, this.z) - this.y) * Math.min(1, dt * 9);
    this.up = lead && !moving ? clamp((lead.y + 0.8) / Math.max(0.9, Math.hypot(lead.x - this.x, lead.z - this.z)), -0.2, 1) : 0.1; if ((this.bleat -= dt) < 0) { this.bleat = 14 + Math.random() * 22; baa(); }
  }
  protected look(turn: number) {
    const moving = this.sp > 0.3 ? 1 : 0, d = Math.max(0, this.sit), S = d * d * (3 - 2 * d), k = this.t * (this.sp > 1.3 ? 15 : 11), boing = Math.sin(this.hop * Math.PI) * 0.16, B = 1.2, b = joint(null, 0, (-S * 0.19 + moving * Math.abs(Math.sin(k)) * 0.018 + boing) * B, 0, boing * 0.8, 0, 0, B); b.k = B; const parts: Parameters<typeof sculpture>[0] = [{ src: 'lamb_body', at: b }, { src: 'lamb_tail', at: joint(b, 0, 0.455, -0.2, 0.3, 0, Math.sin(this.t * 22) * (Math.sin(this.t * 0.8) > 0.2 || moving ? 0.5 : 0.05)) }];
    const h = joint(b, 0, 0.55, 0.2, -this.up * 0.48 + Math.sin(this.t * 0.7) * 0.06, moving ? 0 : Math.sin(this.t * 0.45) * 0.32, moving ? 0 : Math.sin(this.t * 0.31) * 0.16, 1.12); parts.push({ src: 'lamb_head', at: h }); for (const s of [-1, 1]) parts.push({ src: 'lamb_ear', at: joint(h, s * 0.05, 0.078, 0.012, 0, -s * 0.2, s * (-0.28 + moving * Math.sin(k * 2) * 0.14)), k: [s, 1, 1] });
    [[-1, 1], [1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], i) => { const a = k + (i === 0 || i === 3 ? 0 : Math.PI), front = i < 2, g = Math.min(1, this.sp / 0.6), hip = joint(b, sx * 0.068, 0.31, sz * 0.132, g * Math.sin(a) * (this.sp > 1.3 ? 0.5 : 0.36) + S * (front ? -1.2 : -1.05) - boing * (front ? 3 : -3)); parts.push({ src: 'lamb_thigh', at: hip }, { src: 'lamb_shin', at: joint(hip, 0, -0.149, 0, g * Math.max(0, -Math.cos(a)) ** 1.5 * (this.sp > 1.3 ? 1.1 : 0.8) + S * (front ? 0 : 1.95) + boing * (front ? 2.5 : 1.5)) }); });
    return sculpture(parts, turn, this.yaw);
  }
}
/** lives in the freezer; x and z here are measured inside the room */
export class PixelPenguin extends Pet {
  private a: number; private b: number; private ta: number; private tb: number; private wait = 2; private slide = 0; private lie = 0; private walk = 0; private face = 0;
  constructor(private W: number, private D: number) { super(); this.a = this.ta = W * 0.35; this.b = this.tb = D * 0.62; }
  step(dt: number, people: { x: number; z: number }[], out: (x: number, z: number) => { x: number; z: number }, turned: number) {
    this.t += dt; const dx = this.ta - this.a, dz = this.tb - this.b, d = Math.hypot(dx, dz); let sp = 0;
    if ((this.wait -= dt) < 0 && d < 0.05) { for (let i = 0; i < 12; i++) { const x = 0.5 + Math.random() * (this.W - 1.9), z = 1.05 + Math.random() * Math.max(0.1, this.D - 1.75); if (people.every((p) => Math.hypot(p.x - x, p.z - z) > 0.7)) { this.ta = x; this.tb = z; break; } } this.wait = 2 + Math.random() * 5; this.slide = Math.random() < 0.3 ? 1 : 0; }
    else if (d >= 0.05) { const want = Math.atan2(dx, dz), off = Math.abs(Math.atan2(Math.sin(want - this.face), Math.cos(want - this.face))); this.face = swing(this.face, want, dt * 3.4); if (people.some((p) => Math.hypot(p.x - this.a - Math.sin(this.face) * 0.35, p.z - this.b - Math.cos(this.face) * 0.35) < 0.4)) { this.ta = this.a; this.tb = this.b; } else if (off < 0.6) { sp = this.slide ? 1.05 : 0.27; const m = Math.min(d, sp * dt); this.a += (dx / d) * m; this.b += (dz / d) * m; } }
    else { const p = people.reduce((q, r) => (!q || Math.hypot(r.x - this.a, r.z - this.b) < Math.hypot(q.x - this.a, q.z - this.b) ? r : q), null as { x: number; z: number } | null); this.face = swing(this.face, p ? Math.atan2(p.x - this.a, p.z - this.b) : Math.sin(this.t * 0.3) * 0.6, dt * 1.4); this.slide = 0; }
    this.lie += ((this.slide && d > 0.12 ? 1 : 0) - this.lie) * Math.min(1, dt * 7); this.walk = sp > 0 && !this.slide ? 1 : 0; const w = out(this.a, this.b); this.x = w.x; this.z = w.z; this.y = 0.045; this.yaw = this.face + turned;
  }
  protected look(turn: number) {
    const L = this.lie, g = this.t * 9.5, w = this.walk, K = 1.65, r = joint(null, 0, 0, 0, 0, 0, 0, K); r.k = K; const b = joint(r, 0, 0.02 + L * 0.1 + w * 0.012 * Math.abs(Math.sin(g)), 0, L * 1.42, 0, w * 0.2 * Math.sin(g) * (1 - L));
    return sculpture([{ src: 'penguin_body', at: b }, ...[-1, 1].flatMap((s, i) => { const k = Math.sin(g + (i ? 0 : Math.PI)) * w; return [{ src: 'penguin_wing', at: joint(b, s * 0.142, 0.35, 0, 0, 0, s * (0.22 + w * 0.35 + L * 0.8 + (!w && Math.sin(this.t * 0.9) > 0.93 ? 0.6 + 0.4 * Math.sin(this.t * 24) : 0))) }, { src: 'penguin_foot', at: joint(r, s * 0.062, Math.max(0, k) * 0.03 + L * 0.06, 0.02 + k * 0.03 - L * 0.16, L * 1.3) }]; })], turn, this.yaw);
  }
}
