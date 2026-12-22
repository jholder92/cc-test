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
  /** where each point sits on the undressed-of-pose body (head points measured from the middle of the face) */
  rest: Float32Array;
  /** what each point is made of: skin, hair, hard (rubber, plastic, eyes), and whether it is on the head. Anything else is cloth. */
  kind: Float32Array;
  indices: Uint32Array;
  boneIdx: Float32Array;
  boneW: Float32Array;
  layout: JointLayout;
  /** small helper bones the body solver doesn't know about: fingers, eyelids, mouth */
  extra: ExtraBone[];
  /** vertex ranges whose colour changes when switching shoes */
  shoeVerts: Uint32Array;
  shoeSoleMask: Uint8Array;
}

/** Bones after the shared rig. Order matters: skin indices refer to it. */
export const X = { fingL: 20, tipL: 21, fingR: 22, tipR: 23, thumbL: 24, thumbR: 25, eyes: 26, mouth: 27, brows: 28 } as const;
export interface ExtraBone { parent: number; pos: V3 }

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
  const girth = (b: number) => s * (b === B.head || b >= X.eyes ? HEAD : b >= B.clavL ? LIMB : TORSO);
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
  const shirt = lin(ap.top === 'staff' || ap.exact ? ap.topColor : palette[Math.abs(ap.seed) % palette.length]);
  const pants = lin(ap.exact ? ap.bottomColor : mix(ap.bottomColor, ap.seed % 3 === 1 ? [0.5, 0.43, 0.33] : [0.26, 0.28, 0.31], 0.62));
  const accent = lin(ap.exact ? ap.topAccent : palette[Math.abs(ap.seed * 3 + 2) % palette.length]);
  const fem = body.female && body.age > 14 ? 1 : 0, mus = body.muscle;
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
  function lathe(b: number, a: V3, end: V3, color: RGB, profile: Section[], seg = 12, rib = 0) {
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
  function oval(b: number, p: V3, x: number, y: number, z: number, c: RGB, n = 12, tilt = 0) {
    const d = new V3(Math.sin(tilt), Math.cos(tilt), 0);
    const v = Math.max(6, Math.ceil(n * 0.56)),
      rings: Section[] = [];
    for (let j = 1; j < v; j++) {
      const a = (Math.PI * j) / v;
      rings.push([(1 - Math.cos(a)) / 2, x * Math.sin(a), z * Math.sin(a)]);
    }
    lathe(b, p.clone().addScaled(d, -girth(b) * y), p.clone().addScaled(d, girth(b) * y), c, rings, n);
  }
  function band(b: number, p: V3, q: V3, rx: number, rz: number, c: RGB, segments = 16, rib = 0) {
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
  const extra: ExtraBone[] = [];
  const breadth = (0.958 + body.build * 0.16) * (body.female ? 0.96 : 1);
  const sleeveless = ap.top === 'tank' || ap.top === 'sportsbra';
  oval(B.pelvis, off(waist, 0, -0.042, 0), 0.193 * breadth, 0.104, 0.114, pants, 18);
  lathe(B.neck, off(neck, 0, -0.042, 0), off(J[B.head], 0, 0.09, 0), skin, [
    [0, 0.09],
    [0.4, 0.075],
    [0.75, 0.066],
    [0.95, 0.042],
    [1, 0.02],
  ]);
  oval(B.head, off(J[B.head], 0, 0.03, -0.012), 0.112, 0.1, 0.112, skin, 14);
  const torso: Section[] = [
    [-0.154, 0.231, 0.165, pale],
    [-0.113, 0.233, 0.169, pale],
    [-0.109, 0.238, 0.172, shade(shirt, 0.76)],
    [-0.012, 0.229, 0.16],
    [0.06, 0.205 + fem * 0.006, 0.143],
    [0.3, 0.177 - fem * 0.012 + body.build * 0.014, 0.129 + body.build * 0.02],
    ...(ap.top === 'tee' && !ap.exact && Math.abs(ap.seed >> 3) % 4 === 0 // a chest stripe on some tees
      ? ([[0.5, 0.192 + mus * 0.006, 0.141 + fem * 0.004], [0.501, 0.1925 + mus * 0.006, 0.1415 + fem * 0.004, accent], [0.6, 0.199 + mus * 0.01, 0.1475 + fem * 0.006, accent], [0.601, 0.1985 + mus * 0.01, 0.147 + fem * 0.006]] as Section[]) : []),
    [0.63, 0.201 + mus * 0.01, 0.148 + fem * 0.006],
    [0.8, 0.211 + mus * 0.012, 0.143],
    [0.91, sleeveless ? 0.196 : 0.232, 0.138],
    [0.965, sleeveless ? 0.172 : 0.217, 0.12],
    [1, 0.158, 0.106],
    [1.012, 0.128, 0.1],
    [1.016, 0.106, 0.095, shade(shirt, 0.75)],
    [1.03, 0.095, 0.088],
  ];
  // in the spa: trunks and a bare chest, or a one-piece under swim shorts
  const vest = body.female || !['short', 'crop', 'buzz', 'curly', 'bald'].includes(ap.hairStyle);
  if (ap.swim) for (const q of torso) q[3] = q[0] < -0.02 ? (q[3] === pale ? shade(pants, 0.8) : pants) : vest && q[0] < 0.95 ? shirt : skin;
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
  if (ap.top === 'hoodie') {
    oval(B.spine, off(J[B.spine], 0, 0.005, 0.107 * breadth * TORSO), 0.1, 0.052, 0.03, shade(shirt, 0.88), 14);
    for (const d of [-1, 1]) lathe(B.chest, off(J[B.chest], d * 0.026, 0.1, 0.108 * breadth), off(J[B.chest], d * 0.03, 0.005, 0.128 * breadth), pale, [[0, 0.0055], [0.9, 0.0055], [1, 0.009]], 6);
  }
  if (ap.top === 'sportsbra') tube(bd, [[0.36, 0.176, 0.13], [0.5, 0.186, 0.138], [0.6, 0.196, 0.146]].map(([u, x, z]) => ({ c: at(waist, neck, u), t: up, front, rx: (x + 0.003) * breadth * s * TORSO, rz: (z + 0.003) * breadth * s * TORSO, b0: B.spine, b1: B.chest, w1: clamp((u - 0.26) / 0.41, 0, 1), color: () => skin })), 20, false, false);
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
      [-0.15, 0.035, 0.044, shoulder, 0],
      [-0.07, 0.06, 0.07, shoulder, 0],
      [0.1, 0.065, 0.071, shoulder, 0],
      [0.45, 0.058 + mus * 0.012, 0.06 + mus * 0.013, shoulder, 0],
      [0.83, 0.05, 0.052, cloth, 0],
      [0.94, 0.05, 0.051, cloth, 0.16],
      [1, 0.052, 0.055, cloth, 0.5],
      [1.07, 0.051, 0.053, cloth, 0.89],
      [1.22, 0.052 + mus * 0.009, 0.053 + mus * 0.009, cloth, 1],
      [1.65, 0.044, 0.045, cloth, 1],
      [2.06, 0.035, 0.036, cloth, 1],
    ]);
    if (!sleeveless && !long) {
      lathe(arm, a, e, shirt, [
        [-0.165, 0.026],
        [-0.142, 0.05],
        [-0.075, 0.07],
        [0.08, 0.079],
        [0.3, 0.08],
        [0.5, 0.08],
        [0.53, 0.084, 0.084, shade(shirt, 0.84)],
        [0.61, 0.084],
        [0.63, 0.074],
      ]);
    }
    if (long) band(fore, at(e, h, 0.8), at(e, h, 0.97), 0.046, 0.046, shade(shirt, 0.77));
    // hand: palm, four jointed fingers and a thumb. Fingers bend as a pair of rows.
    oval(hand, off(h, 0, -0.018, 0.002), 0.036, 0.04, 0.04, skin, 10);
    oval(hand, off(h, 0, -0.047, 0.004), 0.033, 0.057, 0.055, skin, 14);
    const row = sign < 0 ? X.fingL : X.fingR, tip = row + 1, th = sign < 0 ? X.thumbL : X.thumbR;
    const knuckle = off(h, 0, -0.076, 0.004), joint = off(h, 0, -0.114, 0.004), base = off(h, -sign * 0.013, -0.034, 0.036);
    extra[row - 20] = { parent: hand, pos: knuckle }; extra[tip - 20] = { parent: row, pos: joint }; extra[th - 20] = { parent: hand, pos: base };
    for (let f = 0; f < 4; f++) {
      const z = 0.036 - f * 0.0215, len = [0.94, 1.06, 1, 0.82][f], fr = 0.0158 - f * 0.0006;
      const a0 = off(h, 0, -0.066, z), a1 = off(h, 0, -0.114, z), a2 = off(h, 0, -0.114 - 0.036 * len, z);
      lathe(row, a0, a1, skin, [[0, fr * 0.9], [0.2, fr], [0.8, fr * 0.96], [1.05, fr * 0.8]], 7);
      lathe(tip, a1, a2, skin, [[-0.12, fr * 0.75], [0.1, fr * 0.95], [0.65, fr * 0.88], [0.93, fr * 0.62], [1.05, fr * 0.2]], 7);
    }
    const t1 = off(h, -sign * 0.024, -0.062, 0.062), t2 = off(h, -sign * 0.028, -0.092, 0.073);
    lathe(th, base, t1, skin, [[-0.2, 0.012], [0.1, 0.021], [0.7, 0.0185], [1.08, 0.0145]], 8);
    lathe(th, t1, t2, skin, [[-0.1, 0.0145], [0.2, 0.0178], [0.7, 0.0165], [0.95, 0.011], [1.08, 0.004]], 8);

    const hip = sign < 0 ? B.thighL : B.thighR,
      shin = hip + 1,
      foot = hip + 2;
    const thigh = J[hip],
      knee = J[shin],
      ankle = J[foot];
    const shorts = ap.bottom === 'shorts',
      legs = shorts ? skin : pants;
    oval(hip, thigh, 0.1, 0.098, 0.113, pants);
    const slim = ap.bottom === 'leggings' ? 0.86 : 1;
    const legRing = (r: LimbSection): LimbSection => (r[0] > 0.2 && !shorts ? [r[0], Math.max(0.045, r[1] * slim), Math.max(0.047, r[2] * slim), r[3], r[4]] : r);
    limb(hip, ([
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
    ] as LimbSection[]).map(legRing));
    if (ap.swim) { oval(foot, off(ankle, 0, -0.05, 0.05), 0.05, 0.04, 0.118, skin, 16); for (let t = 0; t < 5; t++) oval(foot, off(ankle, sign * (t * 0.017 - 0.034), -0.068, 0.155 - t * 0.009), 0.012 - t * 0.0008, 0.013, 0.02, skin, 8); continue; }
    if (shorts) band(shin, at(knee, ankle, 0.8), at(knee, ankle, 0.93), 0.05, 0.053, pale, 14, 0.0012);
    if (!shorts && ap.bottom !== 'leggings') band(shin, at(knee, ankle, 0.72), at(knee, ankle, 0.85), 0.071, 0.074, mix(pants, pale, 0.12));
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
  // jaw and cheeks give the head a face shape rather than a ball
  const jawW = body.female ? 0.118 : 0.134 + mus * 0.008;
  oval(B.head, head(0, -0.108, 0.034), jawW, 0.104, 0.133, skin, 20);
  extra[X.eyes - 20] = { parent: B.head, pos: head(0, -0.018, 0.17) };
  extra[X.mouth - 20] = { parent: B.head, pos: head(0, -0.112, 0.165) };
  extra[X.brows - 20] = { parent: B.head, pos: head(0, 0.034, 0.17) };
  const white: RGB = [0.93, 0.91, 0.87];
  for (const d of [-1, 1]) {
    oval(B.head, head(d * 0.192, -0.025, -0.004), 0.031, 0.047, 0.031, skin);
    oval(B.head, head(d * 0.207, -0.025, 0.004), 0.013, 0.028, 0.018, shade(skin, 0.78), 10);
    oval(X.eyes, head(d * 0.071, -0.018, 0.1765), 0.0175, 0.0285, 0.0105, ink, 12);
    oval(X.eyes, head(d * 0.071 + 0.006, -0.006, 0.187), 0.0052, 0.0062, 0.003, white, 8);
    oval(X.brows, head(d * 0.074, 0.036, 0.1755), 0.0095, 0.034, 0.009, mix(hair, ink, 0.35), 12, d * 1.68);
  }
  oval(B.head, head(0, -0.057, 0.184), 0.0225, 0.023, 0.022, shade(skin, 0.96), 12);
  const mouth = mix(ink, lin(ap.lip), 0.3);
  for (let i = -3; i < 3; i++) {
    const pt = (k: number) => head(k * 0.0135, -0.113 + 0.0012 * k * k, 0.1665 - 0.0007 * k * k);
    lathe(X.mouth, pt(i), pt(i + 1), mouth, [[0, 0.0045 - Math.abs(i) * 0.0003], [1, 0.0045 - Math.abs(i + 1) * 0.0003]], 7);
  }
  if (ap.facialHair === 'beard' || ap.facialHair === 'stubble') {
    const full = ap.facialHair === 'beard', bc = full ? shade(hair, 0.92) : mix(skin, hair, 0.34), g = full ? 0.011 : 0.0035;
    oval(B.head, head(0, -0.128, 0.03), jawW + g, 0.092, 0.137 + g * 0.6, bc, 20);
    for (const d of [-1, 1]) oval(B.head, head(d * 0.158, -0.062, 0.03), 0.03 + g, 0.07, 0.042, bc, 12, d * 0.24);
    // clear skin around the mouth
    if (full) { oval(B.head, head(0, -0.106, 0.146), 0.052, 0.024, 0.027, skin, 14); for (const d of [-1, 1]) oval(B.head, head(d * 0.029, -0.086, 0.174), 0.009, 0.031, 0.009, bc, 10, d * 1.25); }
  } else if (ap.facialHair === 'moustache') for (const d of [-1, 1]) oval(B.head, head(d * 0.029, -0.086, 0.178), 0.011, 0.034, 0.011, hair, 10, d * 1.3);
  if (ap.glasses) {
    const rim: RGB = ap.seed % 3 ? [0.03, 0.028, 0.03] : [0.3, 0.17, 0.07];
    for (const d of [-1, 1]) {
      const N = 14, c0 = head(d * 0.073, -0.016, 0.196);
      const pt = (k: number) => { const a = (k / N) * Math.PI * 2; return new V3(c0.x + Math.cos(a) * 0.046 * HEAD * s, c0.y + Math.sin(a) * 0.041 * HEAD * s, c0.z - Math.abs(Math.cos(a)) * 0.004 * s); };
      for (let k = 0; k < N; k++) lathe(B.head, pt(k), pt(k + 1), rim, [[-0.06, 0.0052], [1.06, 0.0052]], 5);
      lathe(B.head, head(d * 0.119, -0.012, 0.19), head(d * 0.2, -0.006, 0.01), rim, [[0, 0.0055], [1, 0.0055]], 5);
    }
    lathe(B.head, head(-0.028, -0.008, 0.2), head(0.028, -0.008, 0.2), rim, [[0, 0.005], [1, 0.005]], 5);
  }
  // ---------------- hair and headwear
  const hw = ap.exact ? ap.headwear : ap.headwear !== 'none' ? ap.headwear : ap.seed % 11 === 0 ? 'cap' : ap.seed % 13 === 0 ? 'beanie' : ap.seed % 9 === 0 ? 'helmet' : 'none';
  const covered = hw === 'beanie' || hw === 'cap' || hw === 'helmet', style = ap.hairStyle, h2 = shade(hair, 1.14);
  if (style === 'buzz') oval(B.head, head(0, 0.034, -0.02), 0.2045, 0.196, 0.192, mix(hair, skin, 0.18), 24);
  else if (style !== 'bald') {
    const lengthy = ['bob', 'long', 'curly'].includes(style), tied = ['bun', 'ponytail', 'braid'].includes(style);
    // back of the head
    oval(B.head, head(0, 0.02, -0.07), 0.211, covered ? 0.168 : 0.19, 0.15, hair, 20);
    if (!covered) oval(B.head, head(0, 0.112, -0.012), 0.206, tied ? 0.116 : 0.13, 0.2, hair, 24);
    for (const d of [-1, 1]) oval(B.head, head(0.178 * d, lengthy ? 0.01 : 0.052, 0.05), 0.031, lengthy ? 0.11 : 0.07, 0.056, hair, 12, -d * 0.14);
    if (style === 'short' || style === 'crop') {
      // swept fringe in overlapping locks
      const sw = ap.seed % 2 ? 1 : -1, k = style === 'crop' ? 0.72 : 1;
      if (!covered) for (let i = 0; i < 5; i++) oval(B.head, head(sw * (-0.118 + i * 0.056), 0.136 + Math.sin(i * 1.3) * 0.008, 0.136 - Math.abs(i - 2) * 0.017), 0.039, 0.072 * k, 0.04, i % 2 ? h2 : hair, 12, sw * (-0.95 - i * 0.05));
    } else if (style === 'curly') {
      const rr = (n: number) => ((Math.sin(n * 127.1 + ap.seed) * 43758.5) % 1 + 1) % 1;
      for (let i = 0; i < 34; i++) {
        const y = covered ? -0.35 + rr(i) * 0.35 : 1 - (i / 33) * 1.25, a = i * 2.39996, q = Math.sqrt(Math.max(0, 1 - y * y));
        const px = Math.cos(a) * q, pz = Math.sin(a) * q;
        if (pz > 0.42 && y < 0.5) continue;
        const z = 0.052 + rr(i + 50) * 0.022;
        oval(B.head, head(px * 0.205, 0.052 + y * 0.178, -0.022 + pz * 0.195), z, z, z, i % 3 ? hair : h2, 9);
      }
    } else if (style === 'bob' || style === 'long') {
      const dn = style === 'long' ? 0.3 : 0.125;
      for (let i = -3; i <= 3; i++) {
        const a = i * 0.5, x = Math.sin(a) * 0.19, z = -0.06 - Math.cos(a) * 0.13;
        // the ends rest on the shoulders, so long hair doesn't swing about as one rigid piece
        const h0 = head(x, 0.08, z), h1 = head(x * 1.06, -dn, z - (style === 'long' ? 0.012 : -0.01)), hc = i % 2 ? h2 : hair;
        tube(bd, ([[0, 0.05], [0.3, 0.063], [0.55, 0.062], [0.75, 0.055], [0.95, 0.033], [1.02, 0.01]] as [number, number][]).map(([u, r]) => ({ c: at(h0, h1, u), t: new V3(0, -1, 0), front, rx: r * girth(B.head), rz: r * girth(B.head), b0: B.head, b1: B.chest, w1: style === 'long' ? clamp((u - 0.4) * 1.25, 0, 0.75) : 0, color: () => hc })), 10, true, true);
      }
      if (!covered) for (const d of [-1, 1]) oval(B.head, head(d * 0.092, 0.118, 0.131), 0.05, 0.1, 0.036, hair, 12, d * 1.0);
    } else {
      // swept back and tied
      if (!covered) for (const d of [-1, 1]) oval(B.head, head(d * 0.078, 0.134, 0.106), 0.05, 0.096, 0.05, d > 0 ? h2 : hair, 12, d * 1.15);
      const tie = accent;
      if (style === 'bun') { oval(B.head, head(0, covered ? -0.03 : 0.12, -0.205), 0.074, 0.074, 0.07, h2, 14); oval(B.head, head(0, covered ? -0.02 : 0.108, -0.172), 0.05, 0.05, 0.03, tie, 12); }
      else {
        const y0 = covered ? -0.02 : 0.085, n = style === 'braid' ? 7 : 5;
        oval(B.head, head(0, y0, -0.212), 0.037, 0.037, 0.028, tie, 12);
        for (let i = 0; i < n; i++) {
          const u = i / (n - 1), r = style === 'braid' ? 0.044 - u * 0.014 : 0.05 + Math.sin(u * 2.6) * 0.017 - u * 0.018;
          oval(B.head, head(style === 'braid' ? (i % 2 ? 0.009 : -0.009) : 0, y0 - 0.018 - u * (style === 'braid' ? 0.36 : 0.26), -0.238 - Math.sin(u * 2.4) * 0.04 + u * 0.03), r, style === 'braid' ? 0.043 : 0.062, r, i % 2 ? h2 : hair, 11);
        }
      }
    }
  }
  if (hw === 'helmet') {
    const shell = lin(ap.seed % 2 ? [0.93, 0.6, 0.12] : [0.88, 0.45, 0.13]);
    lathe(B.head, head(0, 0.05, -0.008), head(0, 0.285, -0.008), shell, [[0, 0.23, 0.243], [0.12, 0.238, 0.25], [0.4, 0.226, 0.236], [0.68, 0.183, 0.192], [0.88, 0.115, 0.121], [0.98, 0.045, 0.048]], 24);
    band(B.head, head(0, 0.044, -0.004), head(0, 0.078, -0.004), 0.244, 0.258, shade(shell, 0.72), 24);
    for (const d of [-1, 1]) { oval(B.head, head(d * 0.1, 0.225, 0.06), 0.018, 0.012, 0.07, shade(shell, 0.4), 8); lathe(B.head, head(d * 0.2, 0.05, 0.02), head(d * 0.09, -0.2, 0.06), ink, [[0, 0.007], [1, 0.007]], 5); }
  } else if (hw === 'cap') {
    const cc = lin(ap.exact ? ap.headwearColor : ap.seed % 2 ? [0.16, 0.3, 0.36] : [0.72, 0.36, 0.2]), bk = ap.seed % 3 === 0 ? -1 : 1;
    lathe(B.head, head(0, 0.062, -0.008), head(0, 0.262, -0.008), cc, [[0, 0.218, 0.22], [0.3, 0.219, 0.221], [0.6, 0.19, 0.195], [0.85, 0.125, 0.13], [1, 0.03, 0.03]], 24);
    oval(B.head, head(0, 0.262, -0.008), 0.014, 0.008, 0.014, shade(cc, 0.7), 8);
    // brim
    const start = bd.count;
    oval(B.head, head(0, 0.074, bk * 0.215), 0.15, 0.011, 0.125, shade(cc, 0.82), 20);
    for (let i = start; i < bd.count; i++) { const x = bd.pos[i * 3] / (0.15 * HEAD * s); bd.pos[i * 3 + 1] -= x * x * 0.022 * s; }
  } else if (hw === 'beanie') {
    const wool = lin(ap.exact ? ap.headwearColor : ap.seed % 2 ? [0.23, 0.28, 0.35] : [0.7, 0.42, 0.2]);
    lathe(B.head, head(0, 0.042, -0.014), head(0, 0.275, -0.03), wool, [[0, 0.217], [0.35, 0.222], [0.62, 0.198], [0.86, 0.135], [0.98, 0.054]], 30, 0.0018);
    band(B.head, head(0, 0.046, -0.012), head(0, 0.112, -0.012), 0.232, 0.234, shade(wool, 0.84), 30, 0.0022);
  } else if (hw === 'headband') band(B.head, head(0, 0.062, -0.006), head(0, 0.112, -0.012), style === 'bald' || style === 'buzz' ? 0.206 : 0.216, 0.214, accent, 24);
  // ---------------- finalize ----------------
  const positions = new Float32Array(bd.pos);
  const indices = new Uint32Array(bd.idx);
  const normals = new Float32Array(positions.length);
  computeNormals(positions, indices, normals);
  flipWinding(indices); // Babylon (left-handed) treats clockwise as front-facing
  // sort every point into skin, hair, hard or cloth, so each can take the light its own way
  const n = positions.length / 3, rest = new Float32Array(n * 3), kind = new Float32Array(n * 4), hard = new Uint8Array(n);
  for (const i of bd.shoe) hard[i] = 1;
  const like = (i: number, c: RGB, tol: number) => { const r = [0, 1, 2].map((k) => bd.col[i * 4 + k] / Math.max(1e-3, c[k])), m = (r[0] + r[1] + r[2]) / 3; return m > 0.35 && m < 1.6 && r.every((q) => Math.abs(q / m - 1) < tol); };
  for (let i = 0; i < n; i++) {
    const b = bd.bi[i * 4], onHead = b === B.head || b >= X.eyes, o = onHead ? face : null;
    for (let k = 0; k < 3; k++) rest[i * 3 + k] = (positions[i * 3 + k] - (o ? (k === 0 ? o.x : k === 1 ? o.y : o.z) : 0)) / s;
    const l = bd.col[i * 4] + bd.col[i * 4 + 1] + bd.col[i * 4 + 2], w = i * 4;
    if (hard[i] || like(i, rubber, 0.08) || (onHead && (like(i, ink, 0.08) || l > 2.5))) kind[w + 2] = 1;
    else if (like(i, skin, onHead ? 0.16 : 0.03)) kind[w] = 1;
    else if (onHead && like(i, hair, 0.16)) kind[w + 1] = 1;
    kind[w + 3] = onHead ? 1 : 0;
  }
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
    rest,
    kind,
    indices,
    boneIdx: new Float32Array(bd.bi),
    boneW: new Float32Array(bd.bw),
    layout: L,
    extra,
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
