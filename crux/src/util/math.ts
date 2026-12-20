// Small, allocation-conscious 3D math library used by the simulation and the
// character rig. Conventions: Y up, characters face +Z, right = +X (matches
// Babylon's left-handed world). Quaternions use the Hamilton product and
// rotate column vectors (v' = q v q*), which is what Babylon expects too.

export class V3 {
  constructor(public x = 0, public y = 0, public z = 0) {}
  set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v: V3) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new V3(this.x, this.y, this.z); }
  add(v: V3) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v: V3) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  scale(s: number) { this.x *= s; this.y *= s; this.z *= s; return this; }
  addScaled(v: V3, s: number) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  dot(v: V3) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  len() { return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z); }
  lenSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  normalize() { const l = this.len(); if (l > 1e-9) this.scale(1 / l); return this; }
  lerp(v: V3, t: number) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
  distTo(v: V3) { const dx = this.x - v.x, dy = this.y - v.y, dz = this.z - v.z; return Math.sqrt(dx * dx + dy * dy + dz * dz); }
  crossVectors(a: V3, b: V3) {
    const x = a.y * b.z - a.z * b.y, y = a.z * b.x - a.x * b.z, z = a.x * b.y - a.y * b.x;
    this.x = x; this.y = y; this.z = z; return this;
  }
  static sub(a: V3, b: V3, out = new V3()) { return out.set(a.x - b.x, a.y - b.y, a.z - b.z); }
  static add(a: V3, b: V3, out = new V3()) { return out.set(a.x + b.x, a.y + b.y, a.z + b.z); }
  static lerp(a: V3, b: V3, t: number, out = new V3()) {
    return out.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
  }
  static cross(a: V3, b: V3, out = new V3()) { return out.crossVectors(a, b); }
  applyQ(q: Q) {
    // v' = q v q*  (optimised form)
    const { x, y, z } = this;
    const qx = q.x, qy = q.y, qz = q.z, qw = q.w;
    const ix = qw * x + qy * z - qz * y;
    const iy = qw * y + qz * x - qx * z;
    const iz = qw * z + qx * y - qy * x;
    const iw = -qx * x - qy * y - qz * z;
    this.x = ix * qw + iw * -qx + iy * -qz - iz * -qy;
    this.y = iy * qw + iw * -qy + iz * -qx - ix * -qz;
    this.z = iz * qw + iw * -qz + ix * -qy - iy * -qx;
    return this;
  }
}

export class Q {
  constructor(public x = 0, public y = 0, public z = 0, public w = 1) {}
  set(x: number, y: number, z: number, w: number) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
  copy(q: Q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; }
  clone() { return new Q(this.x, this.y, this.z, this.w); }
  identity() { return this.set(0, 0, 0, 1); }
  normalize() {
    const l = Math.hypot(this.x, this.y, this.z, this.w) || 1;
    this.x /= l; this.y /= l; this.z /= l; this.w /= l; return this;
  }
  conj() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
  /** this = a ⊗ b (apply b first, then a) */
  mulQ(a: Q, b: Q) {
    const ax = a.x, ay = a.y, az = a.z, aw = a.w, bx = b.x, by = b.y, bz = b.z, bw = b.w;
    this.x = aw * bx + ax * bw + ay * bz - az * by;
    this.y = aw * by - ax * bz + ay * bw + az * bx;
    this.z = aw * bz + ax * by - ay * bx + az * bw;
    this.w = aw * bw - ax * bx - ay * by - az * bz;
    return this;
  }
  premul(a: Q) { return this.mulQ(a, this); }
  mul(b: Q) { return this.mulQ(this, b); }
  setAxisAngle(ax: number, ay: number, az: number, angle: number) {
    const h = angle * 0.5, s = Math.sin(h);
    this.x = ax * s; this.y = ay * s; this.z = az * s; this.w = Math.cos(h); return this;
  }
  /** Euler XYZ intrinsic order applied as: yaw(Y) * pitch(X) * roll(Z) */
  setEuler(x: number, y: number, z: number) {
    // q = qy * qx * qz
    const cx = Math.cos(x / 2), sx = Math.sin(x / 2);
    const cy = Math.cos(y / 2), sy = Math.sin(y / 2);
    const cz = Math.cos(z / 2), sz = Math.sin(z / 2);
    // qy*qx
    const tx = cy * sx, ty = sy * cx, tz = -sy * sx, tw = cy * cx;
    // (qy*qx)*qz
    this.x = tw * 0 + tx * cz + ty * sz - tz * 0;
    this.x = tx * cz + ty * sz;
    this.y = ty * cz - tx * sz;
    this.z = tw * sz + tz * cz;
    this.w = tw * cz - tz * sz;
    return this;
  }
  /** Rotation taking unit vector a onto unit vector b */
  setFromUnitVectors(a: V3, b: V3) {
    let r = a.dot(b) + 1;
    if (r < 1e-6) {
      r = 0;
      if (Math.abs(a.x) > Math.abs(a.z)) { this.x = -a.y; this.y = a.x; this.z = 0; this.w = r; }
      else { this.x = 0; this.y = -a.z; this.z = a.y; this.w = r; }
    } else {
      this.x = a.y * b.z - a.z * b.y;
      this.y = a.z * b.x - a.x * b.z;
      this.z = a.x * b.y - a.y * b.x;
      this.w = r;
    }
    return this.normalize();
  }
  /** Build from orthonormal basis columns (X, Y, Z axes of the rotated frame) */
  setFromBasis(xa: V3, ya: V3, za: V3) {
    const m00 = xa.x, m01 = ya.x, m02 = za.x;
    const m10 = xa.y, m11 = ya.y, m12 = za.y;
    const m20 = xa.z, m21 = ya.z, m22 = za.z;
    const tr = m00 + m11 + m22;
    if (tr > 0) {
      const s = 0.5 / Math.sqrt(tr + 1);
      this.w = 0.25 / s; this.x = (m21 - m12) * s; this.y = (m02 - m20) * s; this.z = (m10 - m01) * s;
    } else if (m00 > m11 && m00 > m22) {
      const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
      this.w = (m21 - m12) / s; this.x = 0.25 * s; this.y = (m01 + m10) / s; this.z = (m02 + m20) / s;
    } else if (m11 > m22) {
      const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
      this.w = (m02 - m20) / s; this.x = (m01 + m10) / s; this.y = 0.25 * s; this.z = (m12 + m21) / s;
    } else {
      const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
      this.w = (m10 - m01) / s; this.x = (m02 + m20) / s; this.y = (m12 + m21) / s; this.z = 0.25 * s;
    }
    return this.normalize();
  }
  slerp(b: Q, t: number) {
    let cos = this.x * b.x + this.y * b.y + this.z * b.z + this.w * b.w;
    let bx = b.x, by = b.y, bz = b.z, bw = b.w;
    if (cos < 0) { cos = -cos; bx = -bx; by = -by; bz = -bz; bw = -bw; }
    let k0: number, k1: number;
    if (cos > 0.9995) { k0 = 1 - t; k1 = t; }
    else {
      const sin = Math.sqrt(1 - cos * cos), ang = Math.atan2(sin, cos);
      k0 = Math.sin((1 - t) * ang) / sin; k1 = Math.sin(t * ang) / sin;
    }
    this.x = this.x * k0 + bx * k1; this.y = this.y * k0 + by * k1;
    this.z = this.z * k0 + bz * k1; this.w = this.w * k0 + bw * k1;
    return this.normalize();
  }
}

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const smoother = (t: number) => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
export const easeOutBack = (t: number) => { const c = 1.4; t = clamp(t, 0, 1) - 1; return 1 + (c + 1) * t * t * t + c * t * t; };
export const damp = (cur: number, target: number, lambda: number, dt: number) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
export const angleDiff = (a: number, b: number) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
export const dampAngle = (cur: number, target: number, lambda: number, dt: number) => cur + angleDiff(cur, target) * (1 - Math.exp(-lambda * dt));

/** Deterministic PRNG (mulberry32) */
export class RNG {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0 || 1; }
  next() {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(a: number, b: number) { return Math.floor(this.range(a, b + 1)); }
  pick<T>(arr: readonly T[]): T { return arr[Math.floor(this.next() * arr.length)]; }
  chance(p: number) { return this.next() < p; }
  gauss(mean = 0, sd = 1) {
    const u = 1 - this.next(), v = this.next();
    return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  weighted<T>(items: readonly T[], weights: readonly number[]): T {
    let total = 0; for (const w of weights) total += Math.max(0, w);
    let r = this.next() * total;
    for (let i = 0; i < items.length; i++) { r -= Math.max(0, weights[i]); if (r <= 0) return items[i]; }
    return items[items.length - 1];
  }
  get state() { return this.s; }
  set state(v: number) { this.s = v >>> 0; }
}

export function hash2(x: number, y: number) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** smooth value noise 1D for organic motion */
export function noise1(t: number, seed = 0) {
  const i = Math.floor(t), f = t - i;
  const a = hash2(i, seed), b = hash2(i + 1, seed);
  return lerp(a, b, f * f * (3 - 2 * f)) * 2 - 1;
}
