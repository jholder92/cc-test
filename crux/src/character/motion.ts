// Motion continuity. When a character changes activity the new pose takes over at
// once, but the difference from the old one (and the speed the body was moving at)
// is kept as an offset that fades along the smoothest curve there is between two
// moments (least jerk: no kick at the start, no thud at the end). Limbs carry their
// momentum through instead of dissolving from one frozen pose to the next.
import { Q, V3 } from '../util/math';
import { BONE_COUNT, B } from './skeletonDef';
import type { Rig } from './rig';

const rel = new Q(), rot = new Q();

/** A rotation as a vector: its axis times its angle, the short way round. */
function log(q: Q, out: V3) {
  const f = q.w < 0 ? -1 : 1, s = Math.hypot(q.x, q.y, q.z);
  const k = s > 1e-7 ? (2 * Math.atan2(s, q.w * f) * f) / s : 2 * f;
  return out.set(q.x * k, q.y * k, q.z * k);
}
const turned = (now: Q, was: Q, out: V3) => log(rel.mulQ(now, rot.copy(was).conj()), out);
const cap = (v: V3, max: number) => { const l = v.len(); if (l > max) v.scale(max / l); return v; };
const _d = new V3();

export class Inertia {
  private prev: Q[] = [];
  private older: Q[] = [];
  private x0: V3[] = [];
  private v0: V3[] = [];
  private pPrev = new V3(); private pOlder = new V3(); private pOff = new V3(); private pVel = new V3();
  private t = 9; private T = 0; private dt = 1 / 60;
  private frames = 0; private again = 0;
  constructor() { for (let b = 0; b < BONE_COUNT; b++) { this.prev[b] = new Q(); this.older[b] = new Q(); this.x0[b] = new V3(); this.v0[b] = new V3(); this.rate[b] = new V3(); } }

  // the pose being asked for, and how fast it was changing: lets a blend aim at where the new pose is going, not only where it is
  private raw: Q[] = []; private rawP = new V3();
  private rate: V3[] = []; private rateP = new V3();
  private known = false; private meet = false;
  /** Did the target pose itself skip? True when a limb is asked to change speed faster than any limb could. */
  jumped(r: Rig, dt: number, brisk: boolean) {
    // (feet striking and leaving the floor in a walk are quick, and meant to be)
    const h = Math.max(1 / 240, dt), lim = brisk ? 0.2 + 13 * h : 0.045 + 42 * h * h; let hit = false;
    for (let b = 1; b < BONE_COUNT; b++) {
      const q = r.local[b], p = (this.raw[b] ??= new Q().copy(q)), v = this.rate[b];
      turned(q, p, _d);
      if (this.known ? Math.hypot(_d.x - v.x * h, _d.y - v.y * h, _d.z - v.z * h) > lim : _d.len() > 0.2 + 13 * h) hit = true;
      v.copy(_d).scale(1 / h);
      p.copy(q);
    }
    _d.copy(r.pelvisPos).sub(this.rawP);
    if (this.known ? Math.hypot(_d.x - this.rateP.x * h, _d.y - this.rateP.y * h, _d.z - this.rateP.z * h) > (brisk ? 0.06 + 6 * h : 0.012 + 14 * h * h) : _d.len() > 0.06 + 6.5 * h) hit = true;
    this.rateP.copy(_d).scale(1 / h);
    this.rawP.copy(r.pelvisPos);
    this.known = !hit;
    return hit && this.frames > 2;
  }

  /** Call with the first pose of the new activity already in the rig. */
  start(r: Rig, settle: number) {
    if (this.frames < 2) { this.t = 9; this.T = 0; return; }
    // a pose that can't make its mind up restarts this every frame: ease towards it, don't coast off on old momentum
    this.again = this.t < 0.05 ? this.again + 1 : 0;
    this.T = settle * 1.2;
    this.t = 0; this.known = false; this.meet = true;
    for (let b = 0; b < BONE_COUNT; b++) {
      turned(this.prev[b], r.local[b], this.x0[b]);                                     // takes the new pose back to where the bone was
      cap(turned(this.prev[b], this.older[b], this.v0[b]).scale(1 / this.dt), 16);     // and how it was turning
    }
    this.pOff.copy(this.pPrev).sub(r.pelvisPos);
    if (this.pOff.len() > 1.2) this.pOff.set(0, 0, 0);
    this.pVel.copy(this.pPrev).sub(this.pOlder).scale(1 / this.dt);
    if (this.pVel.len() > 7) this.pVel.set(0, 0, 0);
    if (this.again > 2) { const k = Math.exp(-8 * this.dt); for (let b = 0; b < BONE_COUNT; b++) { this.x0[b].scale(k); this.v0[b].set(0, 0, 0); } this.pOff.scale(k); this.pVel.set(0, 0, 0); }
  }

  apply(r: Rig, dt: number) {
    if (this.t < this.T) {
      if (this.meet && this.t > 0) {
        // second frame: the new pose's own speed is known now, so the blend only has to lose the difference
        this.meet = false;
        if (this.known) {
          for (let b = 1; b < BONE_COUNT; b++) { cap(this.rate[b], 16); this.x0[b].addScaled(this.rate[b], this.t); this.v0[b].sub(this.rate[b]); }
          if (this.rateP.len() < 7) { this.pOff.addScaled(this.rateP, this.t); this.pVel.sub(this.rateP); }
        }
      }
      this.t += dt;
      // the distance fades over the whole blend, leftover speed a little sooner
      const u = Math.min(1, this.t / this.T), Tv = Math.min(this.T, 0.3), q = Math.min(1, this.t / Tv);
      const k = 1 - u * u * u * (10 - u * (15 - 6 * u)), m = Tv * q * (1 - q * q * (6 - q * (8 - 3 * q)));
      for (let b = 0; b < BONE_COUNT; b++) {
        const x = this.x0[b], v = this.v0[b];
        _d.set(x.x * k + v.x * m, x.y * k + v.y * m, x.z * k + v.z * m);
        const l = _d.len();
        if (l < 1e-4) continue;
        rel.setAxisAngle(_d.x / l, _d.y / l, _d.z / l, l);
        r.local[b].copy(rel.mul(r.local[b]).normalize());
      }
      const o = this.pOff, v = this.pVel;
      r.pelvisPos.x += o.x * k + v.x * m;
      r.pelvisPos.y += o.y * k + v.y * m;
      r.pelvisPos.z += o.z * k + v.z * m;
      r.fk();
    }
  }

  /** The head and neck trail a little behind the body in every pose. */
  settleHead(r: Rig, dt: number, rate: number) {
    if (!this.frames) return;
    const k = 1 - Math.exp(-rate * dt);
    for (const b of [B.neck, B.head]) { rel.copy(this.prev[b]).slerp(r.local[b], k); r.local[b].copy(rel); }
    r.updateFrom(B.neck);
  }

  /** The character's own frame moved (stepping onto a wall, turning): re-express the remembered pose in the new one. */
  rebase(f: { x: number; y: number; z: number; yaw: number }, t: { x: number; y: number; z: number; yaw: number }) {
    const d = f.yaw - t.yaw, c1 = Math.cos(f.yaw), s1 = Math.sin(f.yaw), c2 = Math.cos(-t.yaw), s2 = Math.sin(-t.yaw);
    for (const p of [this.pPrev, this.pOlder]) {
      const wx = p.x * c1 + p.z * s1 + f.x - t.x, wz = -p.x * s1 + p.z * c1 + f.z - t.z;
      p.set(wx * c2 + wz * s2, p.y + f.y - t.y, -wx * s2 + wz * c2);
    }
    rot.setAxisAngle(0, 1, 0, d);
    for (const q of [this.prev[B.pelvis], this.older[B.pelvis]]) q.premul(rot);
  }

  record(r: Rig, dt: number) {
    this.dt = Math.max(1 / 240, dt);
    for (let b = 0; b < BONE_COUNT; b++) { this.older[b].copy(this.prev[b]); this.prev[b].copy(r.local[b]); }
    this.pOlder.copy(this.pPrev); this.pPrev.copy(r.pelvisPos);
    this.frames++;
  }
}

/** Second-order follow for world positions: smooth start and stop, no overshoot. */
export class Follow {
  v = new V3();
  constructor(public p = new V3()) {}
  to(target: V3, freq: number, dt: number) {
    const k = freq * freq, c = 2 * freq;
    let left = Math.min(dt, 0.1);
    while (left > 1e-5) {
      const h = Math.min(left, 1 / 90); left -= h;
      this.v.x += ((target.x - this.p.x) * k - this.v.x * c) * h;
      this.v.y += ((target.y - this.p.y) * k - this.v.y * c) * h;
      this.v.z += ((target.z - this.p.z) * k - this.v.z * c) * h;
      this.p.addScaled(this.v, h);
    }
    return this.p;
  }
  snap(p: V3) { this.p.copy(p); this.v.set(0, 0, 0); }
}
