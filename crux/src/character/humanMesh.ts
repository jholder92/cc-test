// Procedural, skinned human body generator.
// Produces a single skinned mesh per character with anatomically proportioned
// torso, limbs, hands, feet, face and hair; clothing is expressed through
// vertex colours and small geometric offsets (sleeves, cuffs, hoods).
import { V3, clamp, smooth, lerp, hash2 } from '../util/math';
import { B, computeJoints, JointLayout } from './skeletonDef';
import type { Appearance, RGB } from './appearance';

export interface HumanGeometry {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  boneIdx: Float32Array;
  boneW: Float32Array;
  layout: JointLayout;
  /** vertex ranges whose colour changes when switching shoes */
  shoeVerts: Uint32Array;
  shoeSoleMask: Uint8Array;
}

class Builder {
  pos: number[] = []; col: number[] = []; idx: number[] = []; bi: number[] = []; bw: number[] = [];
  shoe: number[] = []; sole: number[] = [];
  get count() { return this.pos.length / 3; }
  v(p: V3, c: RGB, b0: number, b1 = b0, w1 = 0) {
    this.pos.push(p.x, p.y, p.z);
    this.col.push(c[0], c[1], c[2], 1);
    this.bi.push(b0, b1, 0, 0);
    this.bw.push(1 - w1, w1, 0, 0);
    return this.count - 1;
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  private partIdx = 0; private partVert = 0;
  begin() { this.partIdx = this.idx.length; this.partVert = this.count; }
  /** make the triangles of the current part face outward from its centroid */
  end() {
    const P = this.pos, I = this.idx;
    let cx = 0, cy = 0, cz = 0, n = 0;
    for (let v = this.partVert; v < this.count; v++) { cx += P[v * 3]; cy += P[v * 3 + 1]; cz += P[v * 3 + 2]; n++; }
    if (!n) return;
    cx /= n; cy /= n; cz /= n;
    let sum = 0;
    for (let i = this.partIdx; i < I.length; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const fx = (P[a] + P[b] + P[c]) / 3 - cx, fy = (P[a + 1] + P[b + 1] + P[c + 1]) / 3 - cy, fz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3 - cz;
      sum += nx * fx + ny * fy + nz * fz;
    }
    if (sum < 0) for (let i = this.partIdx; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
  }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
}

// sRGB to linear for vertex colours (PBR expects linear)
const lin = (c: RGB): RGB => [Math.pow(c[0], 2.2), Math.pow(c[1], 2.2), Math.pow(c[2], 2.2)];
const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const shade = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

/** Generic tube along a polyline with per-ring radius/colour/weights. */
interface RingSpec {
  c: V3; t: V3;            // centre & tangent
  rx: number; rz: number;  // radii along the ring's local side/front axes
  front: V3;               // reference front axis (projected ⟂ to tangent)
  color: (ang: number) => RGB;
  b0: number; b1: number; w1: number;
  offset?: (ang: number) => number;
}

function tube(bd: Builder, rings: RingSpec[], seg: number, capStart: boolean, capEnd: boolean) {
  bd.begin();
  const start = bd.count;
  const side = new V3(), fr = new V3(), p = new V3();
  for (const r of rings) {
    fr.copy(r.front).addScaled(r.t, -r.front.dot(r.t)).normalize();
    side.crossVectors(r.t, fr).normalize();
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const extra = r.offset ? r.offset(a) : 0;
      p.copy(r.c).addScaled(side, Math.sin(a) * (r.rx + extra)).addScaled(fr, Math.cos(a) * (r.rz + extra));
      bd.v(p, r.color(a), r.b0, r.b1, r.w1);
    }
  }
  for (let k = 0; k < rings.length - 1; k++) {
    const a0 = start + k * seg, a1 = a0 + seg;
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      bd.quad(a0 + i, a1 + i, a1 + j, a0 + j);
    }
  }
  const cap = (ringIdx: number, dirSign: number) => {
    const r = rings[ringIdx];
    const c = bd.v(r.c.clone().addScaled(r.t, dirSign * Math.min(r.rx, r.rz) * 0.35), r.color(0), r.b0, r.b1, r.w1);
    const base = start + ringIdx * seg;
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      if (dirSign > 0) bd.tri(base + i, c, base + j); else bd.tri(base + j, c, base + i);
    }
  };
  if (capStart) cap(0, -1);
  if (capEnd) cap(rings.length - 1, 1);
  bd.end();
  return start;
}

/** Ellipsoid-like surface with a displacement function and face mask. */
function blob(
  bd: Builder, center: V3, rx: number, ry: number, rz: number, uSeg: number, vSeg: number,
  shape: (sx: number, sy: number, sz: number, out: V3) => void,
  color: (sx: number, sy: number, sz: number) => RGB,
  bone: number, keep?: (sx: number, sy: number, sz: number) => boolean,
  weight?: (sx: number, sy: number, sz: number) => [number, number, number],
) {
  bd.begin();
  const start = bd.count;
  const p = new V3();
  const dirs: [number, number, number][] = [];
  for (let j = 0; j <= vSeg; j++) {
    const phi = (j / vSeg) * Math.PI; // 0 top .. pi bottom
    for (let i = 0; i < uSeg; i++) {
      const th = (i / uSeg) * Math.PI * 2;
      const sx = Math.sin(phi) * Math.sin(th), sy = Math.cos(phi), sz = Math.sin(phi) * Math.cos(th);
      dirs.push([sx, sy, sz]);
      p.set(sx * rx, sy * ry, sz * rz);
      shape(sx, sy, sz, p);
      p.add(center);
      if (weight) { const [b0, b1, w] = weight(sx, sy, sz); bd.v(p, color(sx, sy, sz), b0, b1, w); }
      else bd.v(p, color(sx, sy, sz), bone);
    }
  }
  for (let j = 0; j < vSeg; j++) {
    for (let i = 0; i < uSeg; i++) {
      const i2 = (i + 1) % uSeg;
      const a = start + j * uSeg + i, b = start + j * uSeg + i2, c = start + (j + 1) * uSeg + i2, d = start + (j + 1) * uSeg + i;
      if (keep) {
        const da = dirs[j * uSeg + i], dc = dirs[(j + 1) * uSeg + i2];
        const mx = (da[0] + dc[0]) / 2, my = (da[1] + dc[1]) / 2, mz = (da[2] + dc[2]) / 2;
        if (!keep(mx, my, mz)) continue;
      }
      bd.quad(a, d, c, b);
    }
  }
  bd.end();
}

export function buildHuman(ap: Appearance, detail = 1): HumanGeometry {
  const bd = new Builder();
  const L = computeJoints(ap.body);
  const J = L.joints;
  const body = ap.body;
  const s = L.scaleY;
  const fem = body.female;
  const girth = 0.9 + body.build * 0.3;
  const musc = body.muscle;
  const skin = lin(ap.skin);
  const skinDark = shade(skin, 0.86);
  const top = lin(ap.topColor);
  const accent = lin(ap.topAccent);
  const bottom = lin(ap.bottomColor);
  const hairC = lin(ap.hair);
  const shoeC = lin(ap.streetShoe);
  const seg = detail > 0.6 ? 1 : 0.6;
  const RS = Math.max(8, Math.round(18 * seg)); // radial segments for limbs

  // ---------------- TORSO ----------------
  const pelvisY = J[B.pelvis].y, neckY = J[B.neck].y;
  const tS = (neckY - pelvisY) / 0.5;
  const ty = (y: number) => pelvisY + (y - 0.97) * tS;
  const sh = (fem ? 0.93 : 1.06) * body.shoulder * (1 + musc * 0.06);
  const hp = (fem ? 1.1 : 0.96) * body.hip;
  const waist = fem ? 0.86 : 0.98;
  // y, halfWidth, frontDepth, backDepth, zCentre, widthScaleKind (0 hip,1 waist,2 chest,3 shoulder)
  const keys: [number, number, number, number, number, number][] = [
    [0.835, 0.140, 0.080, 0.090, 0.000, 0],
    [0.88, 0.160, 0.088, 0.110, -0.004, 0],
    [0.93, 0.167, 0.094, 0.118, -0.006, 0],
    [1.00, 0.155, 0.092, 0.098, -0.002, 0],
    [1.07, 0.138, 0.090, 0.082, 0.004, 1],
    [1.15, 0.142, 0.096, 0.083, 0.004, 1],
    [1.23, 0.155, 0.104, 0.090, 0.0, 2],
    [1.31, 0.162, 0.104, 0.092, -0.004, 2],
    [1.37, 0.158, 0.094, 0.088, -0.012, 3],
    [1.42, 0.135, 0.075, 0.078, -0.02, 3],
    [1.455, 0.098, 0.06, 0.064, -0.026, 3],
    [1.49, 0.06, 0.048, 0.05, -0.03, 4],
  ];
  const ringsT = Math.round(26 * seg);
  const segT = Math.max(14, Math.round(30 * seg));
  const sampleKey = (y: number) => {
    let i = 0; while (i < keys.length - 2 && keys[i + 1][0] < y) i++;
    const a = keys[i], b = keys[i + 1];
    const t = smooth((y - a[0]) / (b[0] - a[0]));
    const f = (k: number) => lerp(a[k], b[k], t);
    const kind = t < 0.5 ? a[5] : b[5];
    return { hw: f(1), fd: f(2), bd: f(3), zc: f(4), kind, t, a, b };
  };
  const topStyle = ap.top;
  const waistLine = topStyle === 'sportsbra' ? 1.06 : 1.035;
  const torsoColor = (yRef: number, ang: number): RGB => {
    const sx = Math.sin(ang), cz = Math.cos(ang);
    const isFront = cz > 0;
    if (yRef < waistLine) {
      if (yRef > waistLine - 0.018) return shade(bottom, 0.8); // waistband
      return bottom;
    }
    if (topStyle === 'sportsbra') {
      if (yRef > 1.19 && yRef < 1.42) {
        if (yRef > 1.36 && Math.abs(sx) < 0.55 && isFront) return skin;
        return top;
      }
      if (yRef >= 1.42 && Math.abs(sx) < 0.75 && Math.abs(sx) > 0.25) return top; // straps
      return skin;
    }
    if (topStyle === 'tank') {
      if (yRef > 1.37 && isFront && Math.abs(sx) < 0.45) return skin;   // scoop neck
      if (yRef > 1.33 && Math.abs(sx) > 0.78) return skin;              // arm holes
    }
    if (yRef > 1.455 && isFront && Math.abs(sx) < 0.5) return skin;     // collar
    if (topStyle === 'staff' && isFront && yRef > 1.26 && yRef < 1.33 && sx > 0.25 && sx < 0.6) return accent; // badge
    if (topStyle === 'hoodie' && isFront && yRef > 1.05 && yRef < 1.17 && Math.abs(sx) < 0.5) return shade(top, 0.85);
    return top;
  };
  const clothOffset = (yRef: number) => (yRef > waistLine ? (topStyle === 'hoodie' ? 0.012 : topStyle === 'tee' || topStyle === 'longsleeve' || topStyle === 'staff' ? 0.005 : 0.0015) : (ap.bottom === 'leggings' ? 0.001 : 0.006));
  bd.begin();
  const torsoStart = bd.count;
  for (let k = 0; k <= ringsT; k++) {
    const yRef = lerp(0.835, 1.49, k / ringsT);
    const key = sampleKey(yRef);
    const kindScale = key.kind === 0 ? hp : key.kind === 1 ? waist * (1 + body.build * 0.18) : key.kind === 2 ? lerp(1, sh, 0.5) : key.kind === 3 ? sh : 1;
    const hw = key.hw * kindScale * girth * s;
    const yW = ty(yRef);
    for (let i = 0; i < segT; i++) {
      const ang = (i / segT) * Math.PI * 2;
      const sx = Math.sin(ang), cz = Math.cos(ang);
      const isFront = cz > 0;
      let depth = (isFront ? key.fd : key.bd) * girth * s;
      // superellipse to square the silhouette slightly
      const pw = 0.78;
      let x = Math.sign(sx) * Math.pow(Math.abs(sx), pw) * hw;
      let z = Math.sign(cz) * Math.pow(Math.abs(cz), pw) * depth;
      // anatomy details
      if (fem && isFront && yRef > 1.19 && yRef < 1.36) {
        const bust = 0.034 * s * Math.exp(-Math.pow((yRef - 1.27) / 0.05, 2)) * Math.exp(-Math.pow((Math.abs(x) - 0.068 * s) / (0.05 * s), 2));
        z += bust;
      }
      if (!fem && isFront && yRef > 1.22 && yRef < 1.36) z += 0.01 * musc * s * Math.exp(-Math.pow((Math.abs(x) - 0.07 * s) / (0.05 * s), 2));
      if (!isFront && yRef > 0.85 && yRef < 1.0) z -= 0.012 * s * Math.exp(-Math.pow((Math.abs(x) - 0.07 * s) / (0.05 * s), 2)); // glutes
      if (isFront && yRef > 1.0 && yRef < 1.16) z += body.build * 0.03 * s * Math.exp(-Math.pow((yRef - 1.07) / 0.06, 2)) * cz; // belly
      if (!isFront && yRef > 1.05 && yRef < 1.2) z += 0.008 * s; // lumbar curve
      const off = clothOffset(yRef);
      const len = Math.hypot(x, z) || 1;
      x += (x / len) * off; z += (z / len) * off;
      // weights
      let b0 = B.pelvis, b1 = B.spine, w = 0;
      if (yRef < 1.03) { b0 = B.pelvis; b1 = B.spine; w = smooth((yRef - 0.98) / 0.07) * 0.5; }
      else if (yRef < 1.2) { b0 = B.spine; b1 = yRef < 1.1 ? B.pelvis : B.chest; w = yRef < 1.1 ? 0.5 * (1 - smooth((yRef - 1.0) / 0.1)) : smooth((yRef - 1.14) / 0.1) * 0.5; }
      else { b0 = B.chest; b1 = B.spine; w = 0.5 * (1 - smooth((yRef - 1.16) / 0.1)); }
      // shoulder caps follow clavicle/upper arm
      if (yRef > 1.34 && Math.abs(x) > 0.1 * s) {
        const sideArm = x < 0 ? B.armL : B.armR;
        const sideClav = x < 0 ? B.clavL : B.clavR;
        const k2 = smooth((Math.abs(x) - 0.1 * s) / (0.075 * s)) * smooth((yRef - 1.34) / 0.07);
        b0 = sideClav; b1 = sideArm; w = k2 * 0.45;
        if (k2 < 0.25) { b0 = B.chest; b1 = sideClav; w = k2 * 2; }
      }
      // bottom-of-torso vertices near the legs follow the thighs a little
      if (yRef < 0.9) {
        const th = x < 0 ? B.thighL : B.thighR;
        const k3 = (1 - smooth((yRef - 0.835) / 0.065)) * smooth(Math.abs(x) / (0.12 * s));
        if (k3 > 0.05) { b0 = B.pelvis; b1 = th; w = k3 * 0.55; }
      }
      bd.v(new V3(x, yW, z + key.zc * s), torsoColor(yRef, ang), b0, b1, w);
    }
  }
  for (let k = 0; k < ringsT; k++) {
    const a0 = torsoStart + k * segT, a1 = a0 + segT;
    for (let i = 0; i < segT; i++) { const j = (i + 1) % segT; bd.quad(a0 + i, a0 + j, a1 + j, a1 + i); }
  }
  { // bottom cap (crotch)
    const c = bd.v(new V3(0, ty(0.875), -0.004 * s), shade(bottom, 0.7), B.pelvis);
    for (let i = 0; i < segT; i++) { const j = (i + 1) % segT; bd.tri(torsoStart + i, c, torsoStart + j); }
  }
  bd.end();
  // hood bunch on hoodies
  if (topStyle === 'hoodie') {
    blob(bd, new V3(0, ty(1.47), -0.075 * s), 0.11 * s, 0.045 * s, 0.05 * s, 14, 8,
      (sx, sy, sz, o) => { o.y += -Math.abs(sx) * 0.01; },
      () => shade(top, 0.92), B.chest);
  }

  // ---------------- NECK ----------------
  const neckR = (fem ? 0.05 : 0.058) * s * (1 + musc * 0.05);
  {
    const n0 = J[B.neck].clone().add(new V3(0, -0.03 * s, 0)), n1 = J[B.head].clone().add(new V3(0, 0.055 * s, -0.008 * s));
    const t = V3.sub(n1, n0).normalize();
    const rings: RingSpec[] = [];
    const N = 5;
    for (let k = 0; k <= N; k++) {
      const u = k / N;
      rings.push({
        c: V3.lerp(n0, n1, u), t, rx: neckR * lerp(1.1, 0.92, u), rz: neckR * lerp(1.0, 0.95, u), front: new V3(0, 0, 1),
        color: () => skin, b0: u < 0.5 ? B.neck : B.head, b1: u < 0.5 ? B.chest : B.neck, w1: u < 0.5 ? 0.4 * (1 - u * 2) : 0.5 * (1 - (u - 0.5) * 2),
      });
    }
    tube(bd, rings, Math.max(10, RS - 4), false, false);
  }

  // ---------------- HEAD ----------------
  const hs = Math.pow(s, 0.55) * body.headScale;
  const hc = L.headCenter.clone().add(new V3(0, 0, 0.012 * hs));
  const hrx = (fem ? 0.077 : 0.082) * hs, hry = 0.104 * hs, hrz = 0.098 * hs;
  const jawW = fem ? 0.84 : 0.9;
  const beard = ap.facialHair;
  const lip = lin(ap.lip);
  const headShape = (sx: number, sy: number, sz: number, o: V3) => {
    // jaw taper & chin
    if (sy < -0.15) {
      const k = (-sy - 0.15) / 0.85;
      o.x *= 1 - (1 - jawW) * k * 1.3;
      if (sz > 0) o.z *= 1 - 0.05 * k;
    }
    if (sz > 0) {
      o.z *= 0.97 - 0.05 * Math.abs(sx);  // flatten the face
      // nose
      const nose = Math.exp(-Math.pow(sx / 0.15, 2) - Math.pow((sy + 0.12) / 0.17, 2));
      o.z += nose * 0.026 * hs * sz;
      // brow
      o.z += Math.exp(-Math.pow((sy - 0.28) / 0.1, 2)) * 0.006 * hs * (1 - Math.abs(sx));
      // eye sockets
      o.z -= Math.exp(-Math.pow((Math.abs(sx) - 0.36) / 0.13, 2) - Math.pow((sy - 0.12) / 0.1, 2)) * 0.008 * hs;
      // lips
      o.z += Math.exp(-Math.pow(sx / 0.18, 2) - Math.pow((sy + 0.43) / 0.06, 2)) * 0.003 * hs;
      // cheeks
      o.z += Math.exp(-Math.pow((Math.abs(sx) - 0.5) / 0.15, 2) - Math.pow((sy + 0.1) / 0.15, 2)) * 0.004 * hs;
    } else {
      o.z *= 1.04; // occiput
      o.y *= sy > 0 ? 1.02 : 1;
      if (sy < 0) o.y += -sy * -sz * 0.035 * hs; // skull base sits above the neck
    }
    if (sz > 0 && sy < -0.2) {
      const k = (-sy - 0.2) / 0.8;
      o.z += 0.014 * hs * k * sz;   // jaw and chin project forward
      o.y -= 0.006 * hs * k * sz;
    }
    if (beard === 'beard' && sy < -0.1 && sz > -0.2) {
      o.x *= 1.03; o.z += 0.006 * hs * Math.max(0, sz); o.y -= 0.006 * hs * Math.max(0, -sy);
    }
  };
  const headColor = (sx: number, sy: number, sz: number): RGB => {
    if (sz > 0.6) {
      // lips
      if (Math.abs(sx) < 0.15 && sy < -0.39 && sy > -0.47) return mix(skin, lip, 0.6);
    }
    if (beard === 'beard' && sy < -0.05 && sz > -0.25 && !(Math.abs(sx) < 0.17 && sy > -0.5 && sy < -0.34 && sz > 0.6)) {
      if (sy < -0.12 || Math.abs(sx) > 0.55) return hairC;
    }
    if (beard === 'stubble' && sy < -0.2 && sz > 0.25) return mix(skin, hairC, 0.22);
    if (beard === 'moustache' && sz > 0.7 && Math.abs(sx) < 0.3 && sy < -0.26 && sy > -0.37) return hairC;
    if (sz > 0.75 && Math.abs(sx) < 0.07 && sy < 0.05 && sy > -0.25) return shade(skin, 1.03);
    return skin;
  };
  const uS = Math.round(40 * seg), vS = Math.round(28 * seg);
  blob(bd, hc, hrx, hry, hrz, uS, vS, headShape, headColor, B.head);
  // ears
  for (const sd of [-1, 1]) {
    blob(bd, new V3(hc.x + sd * hrx * 0.98, hc.y - 0.005 * hs, hc.z - 0.01 * hs), 0.012 * hs, 0.03 * hs, 0.02 * hs, 8, 6, () => {}, () => skinDark, B.head);
  }
  // eyes (sclera + iris) and brows
  const eyeC = lin(ap.eye);
  const white: RGB = [0.62, 0.58, 0.54];
  for (const sd of [-1, 1]) {
    const ec = new V3(hc.x + sd * 0.031 * hs, hc.y + 0.006 * hs, hc.z + hrz * 0.8);
    blob(bd, ec, 0.012 * hs, 0.0082 * hs, 0.0105 * hs, 12, 8, () => {},
      (sx, sy, sz) => (sz > 0.4 && sy < 0.75 ? (sz > 0.88 ? [0.005, 0.005, 0.005] : shade(eyeC, 0.7)) : sy >= 0.75 ? shade(skin, 0.75) : white), B.head);
    // eyelid / brow
    const brow = new V3(hc.x + sd * 0.033 * hs, hc.y + 0.033 * hs, hc.z + hrz * 0.9);
    blob(bd, brow, 0.019 * hs, 0.0045 * hs, 0.006 * hs, 8, 4, (sx, sy, sz, o) => { o.y -= Math.abs(sx) * 0.002 * hs * (sd * sx > 0 ? 1 : 0.3); },
      () => shade(hairC, 0.9), B.head);
  }
  if (ap.glasses) {
    for (const sd of [-1, 1]) {
      const gc = new V3(hc.x + sd * 0.032 * hs, hc.y + 0.012 * hs, hc.z + hrz * 0.99);
      const rings: RingSpec[] = [];
      tube(bd, [
        { c: gc.clone().add(new V3(0, 0, -0.002)), t: new V3(0, 0, 1), rx: 0.019 * hs, rz: 0.015 * hs, front: new V3(0, 1, 0), color: () => [0.03, 0.03, 0.03], b0: B.head, b1: B.head, w1: 0 },
        { c: gc.clone().add(new V3(0, 0, 0.003)), t: new V3(0, 0, 1), rx: 0.019 * hs, rz: 0.015 * hs, front: new V3(0, 1, 0), color: () => [0.03, 0.03, 0.03], b0: B.head, b1: B.head, w1: 0 },
      ], 12, false, false);
      void rings;
    }
  }

  // ---------------- HAIR ----------------
  const hstyle = ap.hairStyle;
  const hairShell = (scale: number, hairline: (th: number) => number, noiseAmt: number) => {
    blob(bd, hc.clone().add(new V3(0, 0.004 * hs, -0.004 * hs)), hrx * scale, hry * scale * 0.985, hrz * scale, uS, vS,
      (sx, sy, sz, o) => {
        if (sz > 0) o.z *= 0.97;
        if (sy < -0.1) o.x *= 0.96;
        if (noiseAmt > 0) {
          const n = hash2(Math.round(sx * 9 + 20), Math.round(sy * 9 + 20) * 31 + Math.round(sz * 9));
          const k = 1 + (n - 0.5) * noiseAmt;
          o.x *= k; o.y *= k; o.z *= k;
        }
      },
      (sx, sy, sz) => shade(hairC, 0.9 + 0.2 * hash2(Math.round(sx * 40), Math.round(sy * 40 + sz * 13))),
      B.head,
      (sx, sy, sz) => {
        const th = Math.atan2(sx, sz); // 0 front, ±pi back
        return sy > hairline(Math.abs(th) / Math.PI);
      });
  };
  const hairBack = (len: number, width: number, thick: number) => {
    // a draped sheet of hair falling behind the head and down the upper back
    const top = new V3(hc.x, hc.y + 0.02 * hs, hc.z - hrz * 0.75);
    const rings: RingSpec[] = [];
    const N = 7;
    for (let k = 0; k <= N; k++) {
      const u = k / N;
      const c = new V3(hc.x, lerp(top.y, hc.y - len * s, u), lerp(top.z, hc.z - hrz * 1.08 - 0.02 * s * u, Math.min(1, u * 1.6)));
      const w = width * hs * lerp(1, 0.85, u);
      rings.push({
        c, t: new V3(0, -1, 0), rx: w, rz: thick * hs * lerp(1, 0.55, u), front: new V3(0, 0, -1),
        color: (a) => shade(hairC, 0.85 + 0.25 * hash2(Math.round(a * 6), k)),
        b0: B.head, b1: u > 0.55 ? B.chest : B.neck, w1: u > 0.55 ? smooth((u - 0.55) / 0.45) * 0.6 : u * 0.4,
      });
    }
    tube(bd, rings, 14, false, true);
  };
  switch (hstyle) {
    case 'buzz': hairShell(1.015, (t) => lerp(0.4, -0.45, t), 0); break;
    case 'crop': hairShell(1.04, (t) => lerp(0.36, -0.45, t), 0.04); break;
    case 'short': hairShell(1.06, (t) => lerp(0.32, -0.5, t), 0.05); break;
    case 'curly': hairShell(1.16, (t) => lerp(0.3, -0.5, t), 0.18); break;
    case 'bob': hairShell(1.08, (t) => lerp(0.3, -0.66, Math.pow(t, 0.4)), 0.03); break;
    case 'long': hairShell(1.07, (t) => lerp(0.3, -0.6, Math.pow(t, 0.5)), 0.02); hairBack(0.32, 0.075, 0.022); break;
    case 'braid':
    case 'ponytail': {
      hairShell(1.05, (t) => lerp(0.3, -0.5, t), 0.02);
      const p0 = new V3(hc.x, hc.y + 0.035 * hs, hc.z - hrz * 1.02);
      const N = 8, rings: RingSpec[] = [];
      const len = (hstyle === 'braid' ? 0.3 : 0.24) * s;
      for (let k = 0; k <= N; k++) {
        const u = k / N;
        const c = new V3(hc.x, p0.y - u * len, p0.z - 0.035 * s * Math.sin(u * Math.PI * 0.7));
        const t2 = new V3(0, -1, -0.3 * Math.cos(u * Math.PI)).normalize();
        const r = (hstyle === 'braid' ? 0.016 + 0.004 * Math.sin(u * 40) : lerp(0.026, 0.008, u)) * hs;
        rings.push({ c, t: t2, rx: r, rz: r * 0.85, front: new V3(0, 0, -1), color: () => hairC, b0: B.head, b1: B.neck, w1: u * 0.3 });
      }
      tube(bd, rings, 10, true, true);
      break;
    }
    case 'bun': {
      hairShell(1.045, (t) => lerp(0.3, -0.5, t), 0.02);
      blob(bd, new V3(hc.x, hc.y + hry * 0.72, hc.z - hrz * 0.72), 0.04 * hs, 0.034 * hs, 0.04 * hs, 12, 8, () => {}, () => shade(hairC, 0.95), B.head);
      break;
    }
    case 'bald': break;
  }
  if (ap.headwear === 'beanie') {
    blob(bd, hc.clone().add(new V3(0, 0.012 * hs, -0.005 * hs)), hrx * 1.12, hry * 1.06, hrz * 1.1, uS, vS, (sx, sy, sz, o) => { if (sy > 0.6) o.y *= 1.04; },
      (sx, sy) => (sy < 0.32 ? shade(lin(ap.headwearColor), 0.8) : lin(ap.headwearColor)), B.head, (sx, sy) => sy > 0.16);
  } else if (ap.headwear === 'headband') {
    blob(bd, hc.clone().add(new V3(0, 0.02 * hs, 0)), hrx * 1.09, hry * 1.04, hrz * 1.07, uS, vS, () => {}, () => lin(ap.headwearColor), B.head, (sx, sy) => sy > 0.3 && sy < 0.48);
  } else if (ap.headwear === 'cap') {
    blob(bd, hc.clone().add(new V3(0, 0.01 * hs, 0)), hrx * 1.1, hry * 1.05, hrz * 1.08, uS, vS, () => {}, () => lin(ap.headwearColor), B.head, (sx, sy) => sy > 0.38);
    blob(bd, new V3(hc.x, hc.y + hry * 0.42, hc.z + hrz * 1.08), 0.07 * hs, 0.006 * hs, 0.06 * hs, 12, 4, () => {}, () => shade(lin(ap.headwearColor), 0.8), B.head);
  }

  // ---------------- ARMS ----------------
  const sleeve = topStyle === 'tee' || topStyle === 'staff' ? 0.42 : topStyle === 'longsleeve' || topStyle === 'hoodie' ? 1.9 : -1;
  const armScale = (fem ? 0.86 : 1) * (1 + musc * 0.12) * (0.92 + body.build * 0.22) * s;
  for (const side of [-1, 1]) {
    const cl = side < 0 ? B.clavL : B.clavR;
    const sJ = J[cl + 1], eJ = J[cl + 2], wJ = J[cl + 3];
    const s0 = sJ.clone().add(new V3(-side * 0.018 * s, -0.03 * s, 0));
    const rings: RingSpec[] = [];
    const N1 = Math.round(10 * seg) + 2, N2 = Math.round(10 * seg) + 2;
    const tUp = V3.sub(eJ, s0).normalize();
    const tFo = V3.sub(wJ, eJ).normalize();
    for (let k = 0; k <= N1; k++) {
      const u = k / N1;
      const c = V3.lerp(s0, eJ, u);
      const t = k === N1 ? V3.lerp(tUp, tFo, 0.5).normalize() : tUp;
      let r = lerp(0.054, 0.04, u) * armScale;
      if (u < 0.08) r *= 0.82 + 0.18 * (u / 0.08);
      else if (u < 0.3) r *= 1 + 0.06 * Math.sin(((u - 0.08) / 0.22) * Math.PI);  // deltoid
      const biceps = musc * 0.008 * s * Math.sin(Math.PI * clamp((u - 0.2) / 0.7, 0, 1));
      const inSleeve = u < sleeve;
      const clothR = inSleeve ? (topStyle === 'hoodie' ? 0.012 : 0.007) * s : 0;
      const w1 = u > 0.82 ? smooth((u - 0.82) / 0.18) * 0.5 : 0;
      rings.push({
        c, t, rx: r + clothR, rz: r * 0.96 + clothR, front: new V3(0, 0, 1),
        offset: (a) => Math.max(0, Math.cos(a)) * biceps,
        color: () => (inSleeve ? (u > sleeve - 0.05 && sleeve < 1 ? shade(top, 0.85) : top) : skin),
        b0: side < 0 ? B.armL : B.armR, b1: side < 0 ? B.foreL : B.foreR, w1,
      });
    }
    for (let k = 1; k <= N2; k++) {
      const u = k / N2;
      const c = V3.lerp(eJ, wJ, u);
      let r = (u < 0.3 ? lerp(0.039, 0.043, u / 0.3) : lerp(0.043, 0.027, (u - 0.3) / 0.7)) * armScale;
      const inSleeve = sleeve > 1 && u < 0.93;
      const clothR = inSleeve ? (topStyle === 'hoodie' ? 0.011 : 0.006) * s : 0;
      const cuff = sleeve > 1 && u > 0.82 && u < 0.93;
      const w1 = u < 0.15 ? (1 - u / 0.15) * 0.5 : 0;
      rings.push({
        c, t: tFo, rx: r * 1.08 + clothR, rz: r * 0.86 + clothR, front: new V3(0, 0, 1),
        color: () => (inSleeve ? (cuff ? shade(top, 0.8) : top) : skin),
        b0: side < 0 ? B.foreL : B.foreR, b1: side < 0 ? B.armL : B.armR, w1,
      });
    }
    tube(bd, rings, RS, true, true);

    // ------------- HAND -------------
    const hb = side < 0 ? B.handL : B.handR;
    const tip = side < 0 ? L.handTipL : L.handTipR;
    const hdir = V3.sub(tip, wJ).normalize();
    const palmN = new V3(-side, 0, 0); // palm faces body midline at rest
    const hl = V3.sub(tip, wJ).len();
    const hand: RingSpec[] = [];
    const NH = 9;
    const hk = (fem ? 0.9 : 1) * s * (0.95 + musc * 0.08);
    for (let k = 0; k <= NH; k++) {
      const u = k / NH;
      // fingers curl slightly towards the palm
      const curl = u > 0.55 ? Math.pow((u - 0.55) / 0.45, 2) * 0.03 * s : 0;
      const c = wJ.clone().addScaled(hdir, u * hl).addScaled(palmN, curl);
      const width = (u < 0.15 ? lerp(0.028, 0.041, u / 0.15) : u < 0.55 ? 0.043 : lerp(0.041, 0.03, (u - 0.55) / 0.45)) * hk;
      const thick = (u < 0.55 ? lerp(0.017, 0.015, u) : lerp(0.0135, 0.008, (u - 0.55) / 0.45)) * hk;
      hand.push({
        c, t: hdir, rx: thick, rz: width, front: new V3(0, 0, 1),
        offset: u > 0.6 ? (a) => -Math.abs(Math.sin(Math.cos(a) * 9)) * 0.0016 * s : undefined, // finger grooves
        color: () => (u > 0.95 ? shade(skin, 1.04) : skin),
        b0: hb, b1: side < 0 ? B.foreL : B.foreR, w1: u < 0.12 ? (1 - u / 0.12) * 0.5 : 0,
      });
    }
    tube(bd, hand, 12, true, true);
    // thumb (from the index-finger side, angled forward and toward the palm)
    const tb0 = wJ.clone().addScaled(hdir, 0.22 * hl).add(new V3(0, 0, 0.026 * hk)).addScaled(palmN, 0.006 * s);
    const tdir = hdir.clone().scale(0.75).add(new V3(0, 0, 0.45)).addScaled(palmN, 0.4).normalize();
    const thumb: RingSpec[] = [];
    for (let k = 0; k <= 4; k++) {
      const u = k / 4;
      thumb.push({ c: tb0.clone().addScaled(tdir, u * 0.06 * hk), t: tdir, rx: lerp(0.012, 0.008, u) * hk, rz: lerp(0.013, 0.009, u) * hk, front: palmN, color: () => skin, b0: hb, b1: hb, w1: 0 });
    }
    tube(bd, thumb, 8, true, true);
  }

  // ---------------- LEGS ----------------
  const bottomStyle = ap.bottom;
  const shortsEnd = bottomStyle === 'shorts' ? 0.5 : 2;
  const legLoose = bottomStyle === 'climbpants' ? 0.016 : bottomStyle === 'trousers' ? 0.014 : bottomStyle === 'joggers' ? 0.012 : bottomStyle === 'shorts' ? 0.012 : 0.002;
  const legScale = (fem ? 1.02 : 1) * (0.92 + body.build * 0.22) * (1 + musc * 0.05) * s;
  for (const side of [-1, 1]) {
    const tb = side < 0 ? B.thighL : B.thighR;
    const hJ = J[tb], kJ = J[tb + 1], aJ = J[tb + 2];
    const h0 = hJ.clone().add(new V3(side * 0.006 * s, 0.07 * s, 0));
    const tTh = V3.sub(kJ, h0).normalize(), tSh = V3.sub(aJ, kJ).normalize();
    const rings: RingSpec[] = [];
    const N1 = Math.round(11 * seg) + 2, N2 = Math.round(11 * seg) + 2;
    for (let k = 0; k <= N1; k++) {
      const u = k / N1;
      const c = V3.lerp(h0, kJ, u);
      let r = lerp(0.085, 0.054, Math.pow(u, 0.9)) * legScale;
      if (u < 0.15) r *= lerp(0.92, 1, u / 0.15);
      const inShort = u < shortsEnd;
      const cloth = inShort ? legLoose * s * (bottomStyle === 'shorts' ? lerp(0.6, 1.4, u) : 1) : 0;
      const w1 = u > 0.85 ? smooth((u - 0.85) / 0.15) * 0.5 : 0;
      // upper thigh blends into the pelvis
      let b0 = tb, b1 = tb + 1, ww = w1;
      if (u < 0.2) { b1 = B.pelvis; ww = (1 - u / 0.2) * 0.45; }
      rings.push({
        c, t: tTh, rx: r + cloth, rz: r * 1.03 + cloth, front: new V3(0, 0, 1),
        offset: (a) => (Math.cos(a) > 0 ? Math.cos(a) * 0.006 * s * Math.sin(u * Math.PI) * (0.5 + musc) : 0),
        color: () => (inShort ? (bottomStyle === 'shorts' && u > shortsEnd - 0.06 ? shade(bottom, 0.8) : bottom) : skin),
        b0, b1, w1: ww,
      });
    }
    const pantsLong = bottomStyle !== 'shorts';
    for (let k = 1; k <= N2; k++) {
      const u = k / N2;
      const c = V3.lerp(kJ, aJ, u);
      const calf = Math.exp(-Math.pow((u - 0.28) / 0.2, 2));
      let r = lerp(0.052, 0.034, u) * legScale + calf * 0.01 * s;
      const cloth = pantsLong ? legLoose * s * (bottomStyle === 'joggers' && u > 0.85 ? 0.3 : 1) : 0;
      const cuff = pantsLong && u > 0.88 && bottomStyle !== 'leggings';
      const w1 = u < 0.15 ? (1 - u / 0.15) * 0.5 : 0;
      rings.push({
        c, t: tSh, rx: r + cloth, rz: r + cloth, front: new V3(0, 0, 1),
        offset: (a) => (Math.cos(a) < 0 ? -Math.cos(a) * calf * 0.008 * s : 0),
        color: () => (pantsLong ? (cuff ? shade(bottom, 0.78) : bottom) : skin),
        b0: tb + 1, b1: tb, w1,
      });
    }
    tube(bd, rings, RS, false, true);

    // ------------- SHOE -------------
    const fb = tb + 2;
    const toe = side < 0 ? L.toeL : L.toeR;
    const heelZ = aJ.z - 0.075 * s, toeZ = toe.z + 0.02 * s;
    const shoeStart = bd.count;
    const NS = 10;
    const shoe: RingSpec[] = [];
    for (let k = 0; k <= NS; k++) {
      const u = k / NS;
      const z = lerp(heelZ, toeZ, u);
      const hgt = (u < 0.35 ? lerp(0.07, 0.068, u / 0.35) : lerp(0.068, 0.03, (u - 0.35) / 0.65)) * s;
      const wid = (u < 0.2 ? lerp(0.036, 0.042, u / 0.2) : u < 0.7 ? lerp(0.042, 0.047, (u - 0.2) / 0.5) : lerp(0.047, 0.026, (u - 0.7) / 0.3)) * s;
      const y = hgt * 0.5 + 0.004 * s;
      shoe.push({
        c: new V3(lerp(aJ.x, toe.x, u) + side * 0.004 * s * Math.sin(u * Math.PI), y, z), t: new V3(0, 0, 1),
        rx: wid, rz: hgt * 0.5, front: new V3(0, 1, 0),
        offset: (a) => (Math.cos(a) < -0.6 ? 0.002 * s : 0),
        color: (a) => (Math.cos(a) < -0.55 ? [0.92, 0.92, 0.9] : shoeC),
        b0: fb, b1: tb + 1, w1: u < 0.25 ? (1 - u / 0.25) * 0.35 : 0,
      });
    }
    tube(bd, shoe, 14, true, true);
    for (let i = shoeStart; i < bd.count; i++) {
      bd.shoe.push(i);
      // sole mask: vertices near the floor
      bd.sole.push(bd.col[i * 4 + 1] === 0.92 && bd.col[i * 4 + 2] === 0.9 ? 1 : 0);
    }
    // sock/ankle collar
    void heelZ;
  }

  // ---------------- finalize ----------------
  const positions = new Float32Array(bd.pos);
  const indices = new Uint32Array(bd.idx);
  const normals = new Float32Array(positions.length);
  computeNormals(positions, indices, normals);
  flipWinding(indices); // Babylon (left-handed) treats clockwise as front-facing
  // subtle ambient occlusion baked into vertex colours (darken creases / downward faces)
  const colors = new Float32Array(bd.col);
  for (let i = 0; i < positions.length / 3; i++) {
    const ny = normals[i * 3 + 1];
    const ao = 0.88 + 0.12 * (ny * 0.5 + 0.5);
    colors[i * 4] *= ao; colors[i * 4 + 1] *= ao; colors[i * 4 + 2] *= ao;
  }
  return {
    positions, normals, colors, indices,
    boneIdx: new Float32Array(bd.bi), boneW: new Float32Array(bd.bw), layout: L,
    shoeVerts: new Uint32Array(bd.shoe), shoeSoleMask: new Uint8Array(bd.sole),
  };
}

export function flipWinding(idx: Uint32Array | number[]) {
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
}

export function computeNormals(p: Float32Array, idx: Uint32Array, n: Float32Array) {
  n.fill(0);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    n[a] += nx; n[a + 1] += ny; n[a + 2] += nz;
    n[b] += nx; n[b + 1] += ny; n[b + 2] += nz;
    n[c] += nx; n[c + 1] += ny; n[c + 2] += nz;
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
}

/** Recolour shoes: climbing shoes (tight, bright) or street shoes. */
export function shoeColors(geo: HumanGeometry, colors: Float32Array, upper: RGB, sole: RGB) {
  const u = lin(upper), so = lin(sole);
  for (let k = 0; k < geo.shoeVerts.length; k++) {
    const i = geo.shoeVerts[k];
    const c = geo.shoeSoleMask[k] ? so : u;
    colors[i * 4] = c[0]; colors[i * 4 + 1] = c[1]; colors[i * 4 + 2] = c[2];
  }
}
