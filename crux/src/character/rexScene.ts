// Everything about a T. rex visit that both looks have to draw, worked out once: the animal's pose, where
// the darts and ropes are, the parts of the lorry, and the bits of climbing hold bouncing across the floor.
import type { RexFx, RexRT } from '../sim/rex';
import { HOLD_COLORS } from '../content/walls';
import { Q, V3, lerp } from '../util/math';
import { BONE } from './rexShape';
import { RexRig } from './rexRig';

export interface Chip { p: V3; v: V3; r: number; spin: number; turn: number; axis: V3; col: [number, number, number]; still: boolean }
export interface Placed { at: V3; q: Q; k: number }
const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
const PLY: [number, number, number][] = [[0.86, 0.72, 0.5], [0.78, 0.62, 0.4], [0.93, 0.82, 0.62]];
const Z = new V3(0, 0, 1);
/** wheels on the lorry: how far along, which side */
export const WHEELS = [3.35, -1.9, -2.95].flatMap((z) => [-1, 1].map((s) => [s * 0.96, 0.42, z] as const)), WHEEL = 0.42 / 0.48;

export class RexScene {
  rig = new RexRig(); chips: Chip[] = []; ropes: V3[][] = []; darts: Placed[] = []; flying: Placed[] = []; lorry: Placed | null = null; ramp: Placed | null = null; wheels: Placed[] = []; private rolled = 0; private seen = 0; private lx = 0; time = 0;
  /** `ground` is the height of the floor, mats, pavement or road at a point; `hand` where one of the crew is holding on */
  update(dt: number, r: RexRT, ground: (x: number, z: number) => number, hand: (id: number) => V3 | null, foothold: (x: number, z: number) => boolean, splash: (f: RexFx) => void) {
    this.time += dt; this.rig.update(dt, r, ground, foothold);
    // ---------- darts, in it and on their way
    this.darts = r.darts.map((d) => { const b = BONE[d.bone]; return { at: this.rig.point(b, ...d.at), q: new Q().setFromUnitVectors(Z, new V3(...d.dir).normalize().applyQ(this.rig.rot[b])), k: 1 }; });
    this.flying = r.flying.map((f) => { const k = Math.min(1, f.t / f.dur), g = ground(f.tx, f.tz); return { at: new V3(lerp(f.x, f.tx, k), lerp(f.y, f.ty + g, k) + Math.sin(k * Math.PI) * 0.12, lerp(f.z, f.tz, k)), q: new Q().setFromUnitVectors(Z, new V3(f.tx - f.x, f.ty + g - f.y + Math.cos(k * Math.PI) * 0.35, f.tz - f.z).normalize()), k: 1.15 }; });
    // ---------- the lorry
    const L = r.lorry; this.wheels.length = 0; this.lorry = this.ramp = null;
    if (L) {
      const y = ground(L.x, L.z), q = new Q().setEuler(0, L.yaw, 0), on = (x: number, h: number, z: number) => new V3(x, h, z).applyQ(q).add(new V3(L.x, y, L.z)); if (this.lx) this.rolled += Math.abs(L.x - this.lx); this.lx = L.x; const jog = L.v > 0.5 ? 0.012 * Math.sin(this.time * 21) : 0;
      this.lorry = { at: on(0, jog, 0), q, k: 1 }; for (const [x, h, z] of WHEELS) this.wheels.push({ at: on(x, h, z), q: q.clone().mul(new Q().setEuler(this.rolled / 0.42, 0, 0)), k: WHEEL });
      this.ramp = { at: on(0, 0.95, -4.62), q: q.clone().mul(new Q().setEuler(lerp(1.5, -0.41, L.ramp), 0, 0)), k: 1 };
    }
    // ---------- ropes from the root of the tail to whoever, or whatever, has the other end
    this.ropes.length = 0;
    if (r.rope !== 'none') {
      const tie = this.rig.pos[BONE.tail5], sag = (a: V3, b: V3, k: number) => { const n = 10, o: V3[] = []; for (let i = 0; i <= n; i++) { const t = i / n, p = V3.lerp(a, b, t); p.y = Math.max(ground(p.x, p.z) + 0.02, p.y - Math.sin(t * Math.PI) * k); o.push(p); } return o; };
      if (r.rope === 'crew') for (const [i, id] of r.crew.entries()) { const h = hand(id); if (!h || Math.hypot(h.x - tie.x, h.z - tie.z) > 6) continue; const s = i % 2 ? 1 : -1; this.ropes.push(sag(this.rig.point(BONE.tail5, s * 0.09, 1.98, -2.5), h, r.stage === 'haul' ? 0.05 : 0.3)); }
      else if (L) { const q = new Q().setEuler(0, L.yaw, 0), w = new V3(0, 1.32, 1.86).applyQ(q).add(new V3(L.x, ground(L.x, L.z), L.z)); this.ropes.push(sag(this.rig.point(BONE.tail5, 0, 2.04, -2.5), w, 0.02)); }
      const ring: V3[] = []; for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI * 2; ring.push(this.rig.point(BONE.tail5, Math.cos(a) * 0.155, 1.965 + Math.sin(a) * 0.155, -2.52)); } this.ropes.push(ring);
    }
    // ---------- what's just happened
    for (const f of r.fx) { if (f.n <= this.seen) continue; this.seen = f.n; splash(f); if (f.kind === 'chips') this.burst(f); }
    this.bounce(dt, ground);
  }
  private burst(f: RexFx) {
    const R = Math.random; for (let i = 0; i < 16; i++) {
      const own = f.cols?.length && i % 2 === 0 ? rgb(HOLD_COLORS[f.cols[(i >> 1) % f.cols.length] % HOLD_COLORS.length].hex) : PLY[i % 3], out = 0.8 + R() * 2.4, side = (R() - 0.5) * 3;
      this.chips.push({ p: new V3(f.x + (R() - 0.5) * 0.5 + f.nx * 0.15, f.y + (R() - 0.5) * 0.5, f.z + (R() - 0.5) * 0.5 + f.nz * 0.15), v: new V3(f.nx * out + f.nz * side, 0.6 + R() * 2.6, f.nz * out - f.nx * side), r: i % 2 ? 0.02 + R() * 0.03 : 0.035 + R() * 0.04, spin: (R() - 0.5) * 16, turn: R() * 6, axis: new V3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), col: own, still: false });
    }
    if (this.chips.length > 140) this.chips.splice(0, this.chips.length - 140);
  }
  private bounce(dt: number, ground: (x: number, z: number) => number) {
    for (const c of this.chips) {
      if (c.still) continue; for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 60) {
        const h = Math.min(left, 1 / 60); c.v.y -= 9.8 * h; const nx = c.p.x + c.v.x * h, nz = c.p.z + c.v.z * h, g = ground(nx, nz); if (g > c.p.y + 0.12) { c.v.x *= -0.3; c.v.z *= -0.3; } else { c.p.x = nx; c.p.z = nz; } c.p.y += c.v.y * h; c.turn += c.spin * h;
        const f = ground(c.p.x, c.p.z) + c.r * 0.6; if (c.p.y < f) { c.p.y = f; if (c.v.y < -0.7) { c.v.y *= -0.32; c.v.x *= 0.6; c.v.z *= 0.6; c.spin *= 0.6; } else { c.v.y = 0; c.v.x *= 0.86; c.v.z *= 0.86; c.spin *= 0.8; if (Math.hypot(c.v.x, c.v.z) < 0.05) { c.still = true; break; } } }
      }
    }
  }
}
