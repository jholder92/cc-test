// What a disaster looks like, worked out once for both looks: where a runaway hold's legs and eyes are, what
// flies off when something gets smashed, the lines coming off the smell, and the cones by whatever is broken.
import { MOULDS } from '../climbing/moulds';
import { HOLD_COLORS } from '../content/walls';
import { funnel, type Runner, type Trouble } from '../sim/disasters';
import { objWorldRect } from '../sim/layout';
import { OBJ_BY_ID } from '../content/objects';
import type { Sim } from '../sim/sim';
import { V3, clamp, hash2, smooth } from '../util/math';

export interface Shard { p: V3; v: V3; axis: V3; turn: number; spin: number; r: number; hue: number; t: number }
/** Something floating off: how many, how wide, how fast it rises, what colour, and which way it's going. */
export type Dust = (x: number, y: number, z: number, n: number, spread: number, rise: number, tint?: 'orange' | 'lemon', dx?: number, dz?: number) => void;
export const LEG = 0.1;
/** Where the parts of one hold are: its middle and which way it's turned, two legs from hip to foot, and its eyes. */
export class Pose {
  at = new V3(); r = new V3(); u = new V3(); n = new V3(); hip = [new V3(), new V3()]; foot = [new V3(), new V3()]; eyes = new V3(); /** 0 while it's still pretending to be an ordinary hold */ awake = 0; leg = 0; eye = 0; sq = 1; blink = false;
  set(q: Runner, time: number) {
    const m = (MOULDS as Record<string, number[]>)[q.shape] ?? MOULDS.jug, k = q.shape === 'rung' ? 1 : q.size, w = m[0] * k, h = m[1] * k, d = m[2] * k, { at, r, u, n } = this, run = q.at === 'run';
    this.awake = q.at === 'wall' ? smooth((q.t - q.wait + 1.3) / 0.9) : 1; const a = this.awake, L = (this.leg = (LEG * 0.62 + h * 0.5) * a), up = q.at === 'wall' ? 0 : q.at === 'drop' ? smooth(q.t / 0.32) : 1;
    // upright and facing the way it's going, or flat against the wall and trying to get off it
    const sx = Math.sin(q.yaw), cx = Math.cos(q.yaw), tilt = run ? -0.16 + 0.07 * Math.sin(q.gait * 2) : 0; n.set(q.n.x + (sx - q.n.x) * up, q.n.y * (1 - up) + tilt * up, q.n.z + (cx - q.n.z) * up).normalize();
    const wr = q.at === 'wall' ? a * 0.32 * Math.sin(time * 19 + q.seed * 30) : run ? 0.12 * Math.sin(q.gait) : 0; u.set(q.u.x * (1 - up) + q.r.x * wr, q.u.y * (1 - up) + up + q.r.y * wr * (1 - up), q.u.z * (1 - up) + q.r.z * wr); u.addScaled(n, -(u.x * n.x + u.y * n.y + u.z * n.z)); if (u.x * u.x + u.y * u.y + u.z * u.z < 1e-4) u.set(q.r.x, q.r.y, q.r.z); u.normalize();
    r.set(u.y * n.z - u.z * n.y, u.z * n.x - u.x * n.z, u.x * n.y - u.y * n.x); if (up && run) { u.addScaled(r, wr).normalize(); r.set(u.y * n.z - u.z * n.y, u.z * n.x - u.x * n.z, u.x * n.y - u.y * n.x); }
    const land = q.at === 'land' ? Math.max(0, 1 - q.t / 0.24) : 0, bob = run ? Math.abs(Math.sin(q.gait)) * 0.022 : 0; this.sq = 1 - 0.3 * land; at.set(q.x, q.y, q.z); if (up) at.y += (h * this.sq + L * (1 - 0.6 * land) + bob) * up; else at.addScaled(n, 0.012 * a);
    const hang = q.at === 'wall' || q.at === 'drop'; for (const s of [0, 1]) {
      const e = s ? 1 : -1, ph = q.gait + (s ? Math.PI : 0), H = this.hip[s].copy(at).addScaled(r, e * w * 0.42).addScaled(u, -h * 0.72).addScaled(n, d * 0.35), F = this.foot[s];
      if (hang) { const kick = Math.sin(time * 23 + q.seed * 20 + s * 3.1) * 0.55; F.copy(H).addScaled(u, -L * 0.85).addScaled(n, L * (0.35 + kick)).addScaled(r, e * L * 0.2); }
      else if (run) { F.copy(H).addScaled(n, L * 1.05 * Math.sin(ph)); F.y = q.y + 0.012 + Math.max(0, Math.cos(ph)) * L * 0.62; }
      else { F.copy(H); F.y = q.y + 0.012; }
    }
    this.eye = clamp(0.3 + w * 5.2, 0.5, 1.25) * a; this.eyes.copy(at).addScaled(u, h * (q.shape === 'pinch' ? 0.62 : 0.8)).addScaled(n, d * 0.78); this.blink = (time * 0.7 + q.seed * 9) % 1 < 0.06; return this;
  }
}
export class TroubleScene {
  shards: Shard[] = []; time = 0; private own: Trouble | null = null; private seen = 0; private due = 0; /** beside whatever is out of order */ cones: { x: number; y: number; z: number; yaw: number }[] = []; private key = '';
  update(dt: number, sim: Sim, ground: (x: number, z: number) => number, dust: Dust) {
    this.time += dt; const T = sim.trouble; if (T !== this.own) { this.own = T; this.seen = 0; }
    if (T) for (const f of T.fx) {
      if (f.n <= this.seen) continue; this.seen = f.n; const { x, y, z, dx, dz } = f;
      if (f.kind === 'orange') dust(x, y, z, 14, 0.5, 0.5, 'orange'); else if (f.kind === 'land') dust(x, y + 0.03, z, 3, 0.12, 0.2); else if (f.kind === 'mist') dust(x + dx * 0.2, y, z + dz * 0.2, 5, 0.12, 0.1, 'lemon', dx, dz); else if (f.kind === 'chalk') dust(x, y, z, 12, 0.7, 0.6);
      else { dust(x + dx * 0.3, y, z + dz * 0.3, 24, 0.8, 0.5); const R = () => Math.random() - 0.5; (f.cols ?? []).forEach((hue) => { if (this.shards.length < 90) this.shards.push({ p: new V3(x + dx * 0.15 + R() * 0.7, y + R() * 0.7, z + dz * 0.15 + R() * 0.7), v: new V3(dx * 1.8 + R() * 2.6, 1.6 + Math.random() * 2.4, dz * 1.8 + R() * 2.6), axis: new V3(R(), R(), R()).normalize(), turn: 0, spin: 6 + Math.random() * 9, r: 0.03 + Math.random() * 0.035, hue, t: 0 }); }); }
    }
    let n = 0; for (const s of this.shards) { s.t += dt; if (s.t > 7) continue; s.v.y -= 9.8 * dt; s.p.addScaled(s.v, dt); s.turn += s.spin * dt; const g = ground(s.p.x, s.p.z) + s.r * 0.6; if (s.p.y < g) { s.p.y = g; s.v.y *= -0.3; s.v.x *= 0.55; s.v.z *= 0.55; s.spin *= 0.4; if (Math.abs(s.v.y) < 0.4) { s.v.set(0, 0, 0); s.spin = 0; } } this.shards[n++] = s; } this.shards.length = n;
    if ((this.due -= dt || 0.02) < 0) { this.due = 0.5; this.signs(sim); }
  }
  private signs(sim: Sim) {
    const st = sim.st, key = sim.layoutVersion + ':' + st.objects.map((o) => (o.broken ? o.id : '')).join(''); if (key === this.key) return; this.key = key; this.cones = [];
    for (const o of st.objects) if (o.broken) {
      const r = objWorldRect(o, OBJ_BY_ID[o.type]), mx = (r.x0 + r.x1) / 2, mz = (r.z0 + r.z1) / 2, g = 0.26, yaw = (o.rot * Math.PI) / 2, f = [Math.sin(yaw), Math.cos(yaw)]; let best: { x: number; z: number; s: number } | null = null;
      // on the open floor beside it, in front if there's room
      for (const [x, z] of [[r.x0, r.z1 + g], [r.x1, r.z1 + g], [r.x0, r.z0 - g], [r.x1, r.z0 - g], [r.x1 + g, r.z0], [r.x1 + g, r.z1], [r.x0 - g, r.z0], [r.x0 - g, r.z1], [mx, r.z1 + g], [mx, r.z0 - g], [r.x1 + g, mz], [r.x0 - g, mz]]) { if (!sim.nav.walkableW(x, z) || sim.nav.cuts(x, z, clamp(x, r.x0 + 0.05, r.x1 - 0.05), clamp(z, r.z0 + 0.05, r.z1 - 0.05))) continue; const s = (x - mx) * f[0] + (z - mz) * f[1]; if (!best || s > best.s + 0.01) best = { x, z, s }; }
      if (best) this.cones.push({ x: best.x, y: sim.nav.heightAt(best.x, best.z), z: best.z, yaw: hash2(o.id, 3) * 6.28 });
    }
  }
  /** Lines rising off a patch of smell: bottom, how tall, how strong. */
  whiffs(T: Trouble, each: (x: number, y: number, z: number, k: number, phase: number, yaw: number) => void) {
    for (const q of T.clouds) if (q.k > 0.03) for (let i = 0; i < 3; i++) { const t = (this.time * 0.34 + q.seed + i / 3) % 1, a = q.seed * 40 + i * 2.1, r = 0.28 + 0.4 * ((q.seed * 17 + i * 0.37) % 1); each(q.x + Math.sin(a) * r, q.y + t * 0.75, q.z + Math.cos(a) * r, q.k * Math.sin(t * Math.PI), t, a); }
  }
  /** Things going round in the funnel. */
  carried(T: Trouble, each: (x: number, y: number, z: number, i: number, a: number) => void) { const w = T.twister; if (!w) return; w.bits.forEach((b, i) => { const y = b.y + 0.18 * Math.sin(this.time * 2 + i), f = funnel(w, y, this.time), a = b.a + w.spin * (1.25 - 0.13 * b.y); each(f.x + Math.sin(a) * f.r * b.r, y, f.z + Math.cos(a) * f.r * b.r, i, a); }); }
}
export const hueOf = (h: number, tones: string[]) => (h < 0 ? tones[Math.min(tones.length - 1, -1 - h)] : HOLD_COLORS[h % HOLD_COLORS.length].hex);
