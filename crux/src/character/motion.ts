// Motion continuity. When a character changes activity the new pose takes over at
// once, but the difference from the old one (and the speed the body was moving at)
// is kept as an offset that settles like a critically damped spring. Limbs carry
// their momentum through instead of dissolving from one frozen pose to the next.
import { Q, V3, clamp } from '../util/math';
import { BONE_COUNT, B } from './skeletonDef';
import type { Rig } from './rig';

const rel = new Q(), rot = new Q();

export class Inertia {
  private prev: Q[] = [];
  private older: Q[] = [];
  private axis: V3[] = [];
  private x0 = new Float64Array(BONE_COUNT);
  private v0 = new Float64Array(BONE_COUNT);
  private pPrev = new V3(); private pOlder = new V3(); private pOff = new V3(); private pVel = new V3();
  private t = 9; private w = 12; private dt = 1 / 60;
  private frames = 0;
  constructor() { for (let b = 0; b < BONE_COUNT; b++) { this.prev[b] = new Q(); this.older[b] = new Q(); this.axis[b] = new V3(0, 1, 0); } }

  private raw: Q[] = []; private rawP = new V3();
  /** Did the target pose itself skip? True when a limb asks to be somewhere else within a single frame. */
  jumped(r: Rig, dt: number) {
    const lim = 0.2 + 13 * dt; let hit = false;
    for (let b = 1; b < BONE_COUNT; b++) {
      const q = r.local[b], p = (this.raw[b] ??= new Q().copy(q));
      const c = Math.min(1, Math.abs(q.x * p.x + q.y * p.y + q.z * p.z + q.w * p.w));
      if (2 * Math.acos(c) > lim) hit = true;
      p.copy(q);
    }
    if (this.rawP.distTo(r.pelvisPos) > 0.06 + 6.5 * dt) hit = true;
    this.rawP.copy(r.pelvisPos);
    return hit && this.frames > 2;
  }

  /** Call with the first pose of the new activity already in the rig. */
  start(r: Rig, settle: number) {
    if (this.frames < 2) { this.t = 9; return; }
    this.w = 4.6 / Math.max(0.05, settle);
    this.t = 0;
    for (let b = 0; b < BONE_COUNT; b++) {
      // offset that takes the new pose back to where the bone was
      rel.copy(r.local[b]).conj(); rel.mulQ(this.prev[b], rel);
      if (rel.w < 0) rel.set(-rel.x, -rel.y, -rel.z, -rel.w);
      const s = Math.hypot(rel.x, rel.y, rel.z);
      const ang = 2 * Math.atan2(s, rel.w);
      if (s > 1e-6) this.axis[b].set(rel.x / s, rel.y / s, rel.z / s);
      this.x0[b] = ang;
      // how fast the bone was turning about that axis
      rot.copy(this.older[b]).conj(); rot.mulQ(this.prev[b], rot);
      if (rot.w < 0) rot.set(-rot.x, -rot.y, -rot.z, -rot.w);
      const rs = Math.hypot(rot.x, rot.y, rot.z);
      const om = rs > 1e-6 ? (2 * Math.atan2(rs, rot.w)) / this.dt : 0;
      this.v0[b] = rs > 1e-6 ? clamp(((rot.x * this.axis[b].x + rot.y * this.axis[b].y + rot.z * this.axis[b].z) / rs) * om, -9, 9) : 0;
    }
    this.pOff.copy(this.pPrev).sub(r.pelvisPos);
    if (this.pOff.len() > 1.2) this.pOff.set(0, 0, 0);
    this.pVel.copy(this.pPrev).sub(this.pOlder).scale(1 / this.dt);
    if (this.pVel.len() > 3) this.pVel.set(0, 0, 0);
  }

  apply(r: Rig, dt: number) {
    if (this.t * this.w < 9) {
      this.t += dt;
      const e = Math.exp(-this.w * this.t);
      for (let b = 0; b < BONE_COUNT; b++) {
        const x = (this.x0[b] + (this.v0[b] + this.w * this.x0[b]) * this.t) * e;
        if (Math.abs(x) < 1e-4) continue;
        const a = this.axis[b];
        rel.setAxisAngle(a.x, a.y, a.z, x);
        r.local[b].copy(rel.mul(r.local[b]).normalize());
      }
      const o = this.pOff, v = this.pVel, w = this.w, t = this.t;
      r.pelvisPos.x += (o.x + (v.x + w * o.x) * t) * e;
      r.pelvisPos.y += (o.y + (v.y + w * o.y) * t) * e;
      r.pelvisPos.z += (o.z + (v.z + w * o.z) * t) * e;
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
