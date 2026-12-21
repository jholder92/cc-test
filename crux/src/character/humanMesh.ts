// Procedural, skinned human body generator.
// Produces a single skinned mesh per character with anatomically proportioned
// torso, limbs, hands, feet, face and hair; clothing is expressed through
// vertex colours and small geometric offsets (sleeves, cuffs, hoods).
import { V3, clamp, lerp } from '../util/math';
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
  pos: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  bi: number[] = [];
  bw: number[] = [];
  shoe: number[] = [];
  sole: number[] = [];
  get count() {
    return this.pos.length / 3;
  }
  v(p: V3, c: RGB, b0: number, b1 = b0, w1 = 0) {
    this.pos.push(p.x, p.y, p.z);
    this.col.push(c[0], c[1], c[2], 1);
    this.bi.push(b0, b1, 0, 0);
    this.bw.push(1 - w1, w1, 0, 0);
    return this.count - 1;
  }
  tri(a: number, b: number, c: number) {
    this.idx.push(a, b, c);
  }
  private partIdx = 0;
  private partVert = 0;
  begin() {
    this.partIdx = this.idx.length;
    this.partVert = this.count;
  }
  /** make the triangles of the current part face outward from its centroid */
  end() {
    const P = this.pos,
      I = this.idx;
    let cx = 0,
      cy = 0,
      cz = 0,
      n = 0;
    for (let v = this.partVert; v < this.count; v++) {
      cx += P[v * 3];
      cy += P[v * 3 + 1];
      cz += P[v * 3 + 2];
      n++;
    }
    if (!n) return;
    cx /= n;
    cy /= n;
    cz /= n;
    let sum = 0;
    for (let i = this.partIdx; i < I.length; i += 3) {
      const a = I[i] * 3,
        b = I[i + 1] * 3,
        c = I[i + 2] * 3;
      const ux = P[b] - P[a],
        uy = P[b + 1] - P[a + 1],
        uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a],
        vy = P[c + 1] - P[a + 1],
        vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      const fx = (P[a] + P[b] + P[c]) / 3 - cx,
        fy = (P[a + 1] + P[b + 1] + P[c + 1]) / 3 - cy,
        fz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3 - cz;
      sum += nx * fx + ny * fy + nz * fz;
    }
    if (sum < 0)
      for (let i = this.partIdx; i < I.length; i += 3) {
        const t = I[i + 1];
        I[i + 1] = I[i + 2];
        I[i + 2] = t;
      }
  }
  quad(a: number, b: number, c: number, d: number) {
    this.idx.push(a, b, c, a, c, d);
  }
}

// sRGB to linear for vertex colours (PBR expects linear)
const lin = (c: RGB): RGB => [Math.pow(c[0], 2.2), Math.pow(c[1], 2.2), Math.pow(c[2], 2.2)];
const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const shade = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];

/** Generic tube along a polyline with per-ring radius/colour/weights. */
interface RingSpec {
  c: V3;
  t: V3; // centre & tangent
  rx: number;
  rz: number; // radii along the ring's local side/front axes
  front: V3; // reference front axis (projected ⟂ to tangent)
  color: (ang: number) => RGB;
  b0: number;
  b1: number;
  w1: number;
  offset?: (ang: number) => number;
}

function tube(bd: Builder, rings: RingSpec[], seg: number, capStart: boolean, capEnd: boolean) {
  bd.begin();
  const start = bd.count;
  const side = new V3(),
    fr = new V3(),
    p = new V3();
  for (const r of rings) {
    fr.copy(r.front).addScaled(r.t, -r.front.dot(r.t)).normalize();
    side.crossVectors(r.t, fr).normalize();
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const extra = r.offset ? r.offset(a) : 0;
      p.copy(r.c)
        .addScaled(side, Math.sin(a) * (r.rx + extra))
        .addScaled(fr, Math.cos(a) * (r.rz + extra));
      bd.v(p, r.color(a), r.b0, r.b1, r.w1);
    }
  }
  for (let k = 0; k < rings.length - 1; k++) {
    const a0 = start + k * seg,
      a1 = a0 + seg;
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      bd.quad(a0 + i, a1 + i, a1 + j, a0 + j);
    }
  }
  const cap = (ringIdx: number, dirSign: number) => {
    const r = rings[ringIdx];
    const c = bd.v(r.c.clone().addScaled(r.t, dirSign * Math.min(r.rx, r.rz) * 0.09), r.color(0), r.b0, r.b1, r.w1);
    const base = start + ringIdx * seg;
    for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      if (dirSign > 0) bd.tri(base + i, c, base + j);
      else bd.tri(base + j, c, base + i);
    }
  };
  if (capStart) cap(0, -1);
  if (capEnd) cap(rings.length - 1, 1);
  bd.end();
  return start;
}

// Points are in the rest space used by the existing IK rig. Each lathed part
// shares the vertices around its circumference so there is no lighting seam.
export function buildHuman(ap: Appearance): HumanGeometry {
  const bd = new Builder();
  const body = ap.body,
    s = body.height / 1.75;
  const L = computeJoints({
    ...body,
    headScale: 1.2 * s ** 0.45,
    shoulder: body.shoulder * 1.03,
    hip: body.hip * 0.98,
    legRatio: 0.965 * body.legRatio,
  });
  const J = L.joints;
  // Radii below were drawn for a big-headed figure; these bring them to life size.
  const HEAD = 1.2 / 1.82, LIMB = 0.83, TORSO = 0.87;
  const girth = (b: B) => s * (b === B.head ? HEAD : b >= B.clavL ? LIMB : TORSO);
  const palette: RGB[] = [
    [0.84, 0.66, 0.22],
    [0.24, 0.53, 0.5],
    [0.72, 0.29, 0.24],
    [0.3, 0.48, 0.66],
    [0.9, 0.87, 0.81],
    [0.17, 0.32, 0.43],
    [0.34, 0.58, 0.72],
  ];
  const skin = shade(lin(ap.skin), 1.17),
    hair = lin(ap.hair);
  const shirt = lin(ap.top === 'staff' ? ap.topColor : palette[Math.abs(ap.seed) % palette.length]);
  const pants = lin(mix(ap.bottomColor, ap.seed % 3 === 1 ? [0.5, 0.43, 0.33] : [0.26, 0.28, 0.31], 0.62));
  const ink: RGB = [0.029, 0.019, 0.017],
    rubber: RGB = [0.027, 0.031, 0.035];
  const pale: RGB = [0.84, 0.78, 0.65];
  const off = (p: V3, x: number, y: number, z: number) => new V3(p.x + x * s, p.y + y * s, p.z + z * s);
  const at = (a: V3, b: V3, t: number) =>
    a
      .clone()
      .scale(1 - t)
      .addScaled(b, t);
  const up = new V3(0, 1, 0),
    front = new V3(0, 0, 1);
  type Section = [number, number, number?, RGB?];
  function lathe(b: B, a: V3, end: V3, color: RGB, profile: Section[], seg = 12, rib = 0) {
    const t = V3.sub(end, a).normalize();
    const rings = profile.map(([u, rx, rz = rx, c = color]) => ({
      c: at(a, end, u),
      t,
      front: Math.abs(t.z) > 0.96 ? up : front,
      rx: girth(b) * rx,
      rz: girth(b) * rz,
      b0: b,
      b1: b,
      w1: 0,
      color: () => c,
      offset: (v: number) => rib * s * Math.cos(v * 18),
    }));
    tube(bd, rings, seg, true, true);
  }
  // Ellipsoids use a single vertex at each pole.
  function oval(b: B, p: V3, x: number, y: number, z: number, c: RGB, n = 12, tilt = 0) {
    const d = new V3(Math.sin(tilt), Math.cos(tilt), 0);
    const v = Math.max(6, Math.ceil(n * 0.56)),
      rings: Section[] = [];
    for (let j = 1; j < v; j++) {
      const a = (Math.PI * j) / v;
      rings.push([(1 - Math.cos(a)) / 2, x * Math.sin(a), z * Math.sin(a)]);
    }
    lathe(b, p.clone().addScaled(d, -girth(b) * y), p.clone().addScaled(d, girth(b) * y), c, rings, n);
  }
  function band(b: B, p: V3, q: V3, rx: number, rz: number, c: RGB, segments = 16, rib = 0) {
    lathe(
      b,
      p,
      q,
      c,
      [
        [0, rx * 0.94, rz * 0.94],
        [0.12, rx, rz],
        [0.88, rx, rz],
        [1, rx * 0.95, rz * 0.95],
      ],
      segments,
      rib,
    );
  }
  const waist = J[B.pelvis],
    neck = J[B.neck];
  const breadth = (0.958 + body.build * 0.16) * (body.female ? 0.96 : 1);
  const sleeveless = ap.top === 'tank' || ap.top === 'sportsbra';
  oval(B.pelvis, off(waist, 0, -0.042, 0), 0.193 * breadth, 0.104, 0.114, pants, 18);
  lathe(B.neck, off(neck, 0, -0.042, 0), off(J[B.head], 0, 0.09, 0), skin, [
    [0, 0.09],
    [0.55, 0.073],
    [1, 0.089],
  ]);
  const torso: Section[] = [
    [-0.154, 0.231, 0.165, pale],
    [-0.113, 0.233, 0.169, pale],
    [-0.109, 0.238, 0.172, shade(shirt, 0.76)],
    [-0.012, 0.229, 0.16],
    [0.06, 0.205, 0.143],
    [0.3, 0.177, 0.129],
    [0.63, 0.201, 0.148],
    [0.8, 0.211, 0.143],
    [0.91, sleeveless ? 0.183 : 0.227, 0.136],
    [0.972, sleeveless ? 0.157 : 0.201, 0.114],
    [1, 0.144, 0.104],
    [1, 0.103, 0.095, shade(shirt, 0.75)],
    [1.017, 0.095, 0.089],
  ];
  tube(
    bd,
    torso.map(([u, x, z, c = shirt]) => {
      const top = u > 0.26;
      return {
        c: at(waist, neck, u),
        t: up,
        front,
        rx: x * breadth * s * TORSO,
        rz: z! * breadth * s * TORSO,
        b0: top ? B.spine : B.pelvis,
        b1: top ? B.chest : B.spine,
        w1: clamp(top ? (u - 0.26) / 0.41 : u / 0.26, 0, 1),
        color: () => c,
      };
    }),
    20,
    true,
    true,
  );
  if (ap.top === 'hoodie') oval(B.chest, off(neck, 0, -0.01, -0.092), 0.17, 0.09, 0.124, shade(shirt, 0.85));

  // Blend through each hinge, retaining a round profile during IK flexion.
  type LimbSection = [number, number, number, RGB, number];
  function limb(b: B, sections: LimbSection[]) {
    const a = J[b],
      e = J[b + 1],
      h = J[b + 2];
    tube(
      bd,
      sections.map(([u, x, z, c, w]) => ({
        c: u <= 1 ? at(a, e, u) : at(e, h, u - 1),
        t: new V3(0, -1, 0),
        front,
        rx: x * s * LIMB,
        rz: z * s * LIMB,
        b0: b,
        b1: b + 1,
        w1: w,
        color: () => c,
      })),
      14,
      true,
      true,
    );
  }
  for (const sign of [-1, 1]) {
    const arm = sign < 0 ? B.armL : B.armR,
      fore = arm + 1,
      hand = arm + 2;
    const a = J[arm],
      e = J[fore],
      h = J[hand],
      long = ap.top === 'hoodie' || ap.top === 'longsleeve';
    const cloth = long ? shirt : skin,
      shoulder = sleeveless ? skin : shirt;
    limb(arm, [
      [-0.17, 0.037, 0.047, shoulder, 0],
      [-0.07, 0.065, 0.077, shoulder, 0],
      [0.1, 0.068, 0.074, shoulder, 0],
      [0.45, 0.06, 0.063, shoulder, 0],
      [0.83, 0.05, 0.052, cloth, 0],
      [0.94, 0.05, 0.051, cloth, 0.16],
      [1, 0.052, 0.055, cloth, 0.5],
      [1.07, 0.051, 0.053, cloth, 0.89],
      [1.22, 0.054, 0.055, cloth, 1],
      [1.65, 0.044, 0.045, cloth, 1],
      [2.06, 0.035, 0.036, cloth, 1],
    ]);
    if (!sleeveless) {
      lathe(arm, a, e, shirt, [
        [-0.222, 0.028],
        [-0.181, 0.055],
        [-0.094, 0.08],
        [0.12, 0.093],
        [0.5, 0.08],
        [0.53, 0.084, 0.084, shade(shirt, 0.84)],
        [0.61, 0.084],
        [0.63, 0.074],
      ]);
    }
    if (long) band(fore, at(e, h, 0.8), at(e, h, 0.97), 0.046, 0.046, shade(shirt, 0.77));
    oval(hand, off(h, 0, -0.048, 0.006), 0.041, 0.077, 0.051, skin);
    oval(hand, off(h, -sign * 0.028, -0.043, 0.045), 0.022, 0.044, 0.023, skin, 10, sign * 0.35);

    const hip = sign < 0 ? B.thighL : B.thighR,
      shin = hip + 1,
      foot = hip + 2;
    const thigh = J[hip],
      knee = J[shin],
      ankle = J[foot];
    const shorts = ap.bottom === 'shorts',
      legs = shorts ? skin : pants;
    oval(hip, thigh, 0.1, 0.098, 0.113, pants);
    limb(hip, [
      [-0.11, 0.092, 0.11, pants, 0],
      [0.03, 0.106, 0.121, pants, 0],
      [0.36, 0.103, 0.118, pants, 0],
      [0.66, 0.096, 0.109, pants, 0],
      [0.73, 0.098, 0.11, shade(pants, 0.8), 0],
      [0.76, 0.097, 0.106, pants, 0],
      [0.77, shorts ? 0.072 : 0.093, shorts ? 0.075 : 0.103, legs, 0],
      [0.93, shorts ? 0.065 : 0.086, shorts ? 0.071 : 0.092, legs, 0.1],
      [1, shorts ? 0.066 : 0.083, shorts ? 0.074 : 0.088, legs, 0.5],
      [1.07, shorts ? 0.063 : 0.079, shorts ? 0.065 : 0.085, legs, 0.91],
      [1.3, shorts ? 0.059 : 0.073, shorts ? 0.062 : 0.075, legs, 1],
      [1.73, shorts ? 0.042 : 0.061, shorts ? 0.044 : 0.064, legs, 1],
      [1.82, 0.041, 0.043, skin, 1],
      [2, 0.039, 0.043, skin, 1],
    ]);
    if (!shorts) band(shin, at(knee, ankle, 0.72), at(knee, ankle, 0.85), 0.071, 0.074, mix(pants, pale, 0.12));
    const shoe = off(ankle, 0, -0.033, 0.056);
    const start = bd.count;
    oval(foot, shoe, 0.077, 0.059, 0.137, lin(ap.streetShoe), 16);
    for (let i = start; i < bd.count; i++) {
      bd.shoe.push(i);
      bd.sole.push(0);
    }
    band(foot, off(shoe, 0, -0.059, 0), off(shoe, 0, -0.024, 0), 0.083, 0.147, rubber, 18);
    oval(foot, off(shoe, 0, -0.01, 0.097), 0.07, 0.036, 0.052, rubber);
    for (const z of [0, 0.044]) oval(foot, off(shoe, 0, 0.034, z), 0.079, 0.033, 0.016, rubber);
  }
  const face = off(L.headCenter, 0, -0.007, 0.012);
  const head = (x: number, y: number, z: number) => off(face, x * HEAD, y * HEAD, z * HEAD);
  oval(B.head, face, 0.198, 0.218, 0.19, skin, 26);
  for (const d of [-1, 1]) {
    oval(B.head, head(d * 0.19, -0.025, 0), 0.035, 0.047, 0.029, skin);
    oval(B.head, head(d * 0.071, -0.022, 0.176), 0.015, 0.027, 0.01, ink, 10);
    oval(B.head, head(d * 0.073, 0.032, 0.173), 0.011, 0.038, 0.01, mix(ink, hair, 0.3), 12, d * 1.7);
  }
  oval(B.head, head(0, -0.061, 0.181), 0.023, 0.021, 0.021, shade(skin, 0.96), 12);
  const mouth = mix(ink, lin(ap.lip), 0.24);
  for (let i = -3; i < 3; i++) {
    const pt = (k: number) => head(k * 0.014, -0.109 + 0.0011 * k * k, 0.165 + 0.00009 * k * k);
    lathe(
      B.head,
      pt(i),
      pt(i + 1),
      mouth,
      [
        [0, 0.004],
        [1, 0.004],
      ],
      8,
    );
  }
  const hat = ap.headwear === 'beanie' || ap.headwear === 'cap' || ap.seed % 4 === 0;
  if (ap.hairStyle !== 'bald' || hat) {
    const bob = ['bob', 'long', 'curly'].includes(ap.hairStyle);
    oval(B.head, head(0, 0.012, -0.076), 0.21, hat ? 0.169 : bob ? 0.225 : 0.188, 0.147, hair, 20);
    oval(B.head, head(0, 0.117, -0.009), hat ? 0.175 : 0.207, hat ? 0.105 : 0.131, hat ? 0.166 : 0.202, hair, 22);
    for (const d of [-1, 1])
      oval(B.head, head(0.17 * d, bob ? -0.012 : 0.047, 0.068), 0.036, bob ? 0.135 : 0.087, 0.051, hair, 12, -d * 0.16);
    if (!hat)
      for (let i = -1; i <= 1; i++)
        oval(B.head, head(i * 0.068, 0.119, 0.155 - Math.abs(i) * 0.014), 0.042, 0.087, 0.042, hair, 12, -0.85);
    if (['bun', 'ponytail', 'braid'].includes(ap.hairStyle))
      oval(B.head, head(0, 0.03, -0.234), 0.087, ap.hairStyle === 'bun' ? 0.092 : 0.163, 0.096, hair, 16);
  }
  if (hat && ap.seed % 5 < 3) {
    // climbing helmet: smooth shell, rim and vents
    const shell = lin(ap.seed % 2 ? [0.93, 0.6, 0.12] : [0.88, 0.45, 0.13]);
    lathe(B.head, head(0, 0.03, -0.008), head(0, 0.285, -0.008), shell, [
      [0, 0.232, 0.245], [0.12, 0.24, 0.252], [0.4, 0.226, 0.236], [0.68, 0.183, 0.192], [0.88, 0.115, 0.121], [0.98, 0.045, 0.048],
    ], 24);
    band(B.head, head(0, 0.022, -0.004), head(0, 0.058, -0.004), 0.246, 0.26, shade(shell, 0.72), 24);
    for (const d of [-1, 1]) oval(B.head, head(d * 0.1, 0.215, 0.06), 0.018, 0.012, 0.07, shade(shell, 0.4), 8);
  } else if (hat) {
    const wool = lin(ap.seed % 2 ? [0.23, 0.28, 0.35] : [0.36, 0.42, 0.44]);
    lathe(B.head, head(0, 0.042, -0.011), head(0, 0.262, -0.011), wool, [[0, 0.217], [0.4, 0.223], [0.65, 0.195], [0.88, 0.129], [0.977, 0.054]], 30, 0.0018);
    band(B.head, head(0, 0.05, -0.009), head(0, 0.115, -0.009), 0.234, 0.236, shade(wool, 0.86), 30, 0.0018);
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
    for (let k = 0; k < 3; k++) colors[i * 4 + k] = (0.012 + colors[i * 4 + k] ** 0.9) * ao;
  }
  return {
    positions,
    normals,
    colors,
    indices,
    boneIdx: new Float32Array(bd.bi),
    boneW: new Float32Array(bd.bw),
    layout: L,
    shoeVerts: new Uint32Array(bd.shoe),
    shoeSoleMask: new Uint8Array(bd.sole),
  };
}

export function flipWinding(idx: Uint32Array | number[]) {
  for (let i = 0; i < idx.length; i += 3) {
    const t = idx[i + 1];
    idx[i + 1] = idx[i + 2];
    idx[i + 2] = t;
  }
}

export function computeNormals(p: Float32Array, idx: Uint32Array, n: Float32Array) {
  n.fill(0);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3,
      b = idx[i + 1] * 3,
      c = idx[i + 2] * 3;
    const ux = p[b] - p[a],
      uy = p[b + 1] - p[a + 1],
      uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a],
      vy = p[c + 1] - p[a + 1],
      vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    n[a] += nx;
    n[a + 1] += ny;
    n[a + 2] += nz;
    n[b] += nx;
    n[b + 1] += ny;
    n[b + 2] += nz;
    n[c] += nx;
    n[c + 1] += ny;
    n[c + 2] += nz;
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l;
    n[i + 1] /= l;
    n[i + 2] /= l;
  }
}

/** Recolour shoes: climbing shoes (tight, bright) or street shoes. */
export function shoeColors(geo: HumanGeometry, colors: Float32Array, upper: RGB, sole: RGB) {
  const u = lin(upper),
    so = lin(sole);
  for (let k = 0; k < geo.shoeVerts.length; k++) {
    const i = geo.shoeVerts[k];
    const c = geo.shoeSoleMask[k] ? so : u;
    colors[i * 4] = c[0];
    colors[i * 4 + 1] = c[1];
    colors[i * 4 + 2] = c[2];
  }
}
