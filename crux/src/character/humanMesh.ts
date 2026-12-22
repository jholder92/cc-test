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
  const coats: [number, number, number][] = []; // where the shiny outerwear is, and how shiny
  const puffer = ap.coat === 'puffer', flight = ap.coat === 'flight';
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
  if (ap.coat) { torso.splice(0, 3, [-0.05, 0.222, 0.158]); if (flight) for (const q of torso) q[3] = lin(ap.topAccent); }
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
  if (ap.coat) {
    // a jacket: its own shell over the body, padded in rolls or hanging open at the front
    const first = bd.count, N = puffer ? 48 : 60, base: [number, number, number][] = [[-0.13, 0.226, 0.168], [-0.06, 0.237, 0.176], [0.06, 0.226, 0.163], [0.3, 0.206 + body.build * 0.014, 0.152 + body.build * 0.02], [0.62, 0.222 + mus * 0.01, 0.166], [0.8, 0.232 + mus * 0.012, 0.162], [0.91, 0.238, 0.15], [0.965, 0.22, 0.13], [1.0, 0.166, 0.114], [1.02, 0.128, 0.104]];
    const line = (u: number, k: 1 | 2) => { let i = 0; while (i < base.length - 2 && base[i + 1][0] < u) i++; const p = base[i], q = base[i + 1]; return p[k] + (q[k] - p[k]) * clamp((u - p[0]) / (q[0] - p[0]), 0, 1); };
    const rows = puffer ? 72 : 30, rolls = 9.5, rib = shade(shirt, 0.5), inner = lin(ap.topAccent), seam = shade(shirt, 0.42);
    // how far round from the middle the shirt shows: a narrow gap at the waist, opening out to the collar
    const gap = (u: number) => (flight ? 0.13 + 0.24 * clamp((u + 0.1) / 1.1, 0, 1) ** 1.5 : 0);
    const shell: RingSpec[] = [];
    for (let j = 0; j <= rows; j++) {
      const u = -0.13 + (j / rows) * 1.15, w = ((u + 0.13) / 1.15) * rolls, puff = puffer ? Math.sqrt(Math.abs(Math.sin(w * Math.PI))) : 0, top = u > 0.26, hem = flight && u < -0.045;
      const crease = puffer && puff < 0.42;
      shell.push({
        c: at(waist, neck, u), t: up, front, rx: (line(u, 1) + puff * 0.017 - (hem ? 0.012 : 0)) * breadth * s * TORSO, rz: (line(u, 2) + puff * 0.019 - (hem ? 0.012 : 0)) * breadth * s * TORSO,
        b0: top ? B.spine : B.pelvis, b1: top ? B.chest : B.spine, w1: clamp(top ? (u - 0.26) / 0.41 : u / 0.26, 0, 1),
        color: (a) => { const d = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); return d < gap(u) ? inner : puffer && d < 0.05 ? seam : hem ? (Math.round(a * 24) % 2 ? rib : shade(rib, 0.72)) : crease ? seam : shirt; },
        offset: (a) => { const d = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); return (d < gap(u) ? -0.016 : puffer && d < 0.05 ? -0.006 : 0) * s; },
      });
    }
    tube(bd, shell, N, true, true);
    coats.push([first, bd.count, puffer ? 0.86 : 0.74]);
    if (puffer) {
      // high collar with the hood folded down behind it
      const c0 = bd.count;
      for (const [y, r, c] of [[-0.012, 0.118, 1], [0.022, 0.112, 0.93], [0.053, 0.105, 0.86]] as [number, number, number][]) oval(B.neck, off(neck, 0, y, 0.004), r, 0.0235 / LIMB, r * 0.96, shade(shirt, c), 24);
      oval(B.chest, off(neck, 0, -0.012, -0.085), 0.178, 0.07, 0.092, shade(shirt, 1.12), 20); oval(B.chest, off(neck, 0, 0.022, -0.082), 0.15, 0.046, 0.075, shirt, 20);
      for (const d of [-1, 1]) oval(B.chest, off(neck, d * 0.085, 0.004, -0.018), 0.05, 0.046, 0.085, shirt, 14, d * 0.3);
      coats.push([c0, bd.count, 0.86]);
      lathe(B.neck, off(neck, 0, 0.03, 0.097), off(neck, 0, -0.012, 0.112), [0.5, 0.5, 0.52], [[0, 0.003], [0.7, 0.005], [1, 0.0055]], 6);
    } else {
      // shirt collar, then the jacket's own wide collar lying open over it
      for (const d of [-1, 1]) {
        lathe(B.chest, off(neck, d * 0.07, 0.022, -0.02), off(neck, d * 0.026, -0.052, 0.087), shade(inner, 1.25), [[0, 0.016, 0.03], [0.3, 0.014, 0.032], [0.8, 0.01, 0.026], [1.02, 0.005, 0.008]], 10);
        const c0 = bd.count;
        lathe(B.chest, off(neck, d * 0.094, 0.024, -0.055), off(neck, d * 0.082, -0.096, 0.098), shade(shirt, 1.14), [[0, 0.026, 0.02], [0.2, 0.034, 0.024], [0.62, 0.052, 0.02], [0.86, 0.05, 0.017], [1.0, 0.024, 0.012]], 14);
        coats.push([c0, bd.count, 0.62]);
        // zip teeth down each edge, and a flap pocket
        for (let j = 0; j < 9; j++) { const u0 = -0.1 + j * 0.105, u1 = u0 + 0.105, pt = (u: number) => { const g = gap(u) + 0.03, q = at(waist, neck, u); return new V3(q.x + d * Math.sin(g) * line(u, 1) * breadth * s * TORSO, q.y, q.z + Math.cos(g) * line(u, 2) * breadth * s * TORSO + 0.002 * s); }; lathe(u0 > 0.2 ? B.chest : B.spine, pt(u0), pt(u1), [0.42, 0.36, 0.24], [[0, 0.0036], [1, 0.0036]], 5); }
        const p0 = bd.count; oval(B.spine, off(waist, d * 0.115 * breadth, 0.075, 0.118 * breadth), 0.056, 0.036, 0.018, shade(shirt, 0.93), 12); oval(B.spine, off(waist, d * 0.115 * breadth, 0.1, 0.122 * breadth), 0.06, 0.015, 0.02, shade(shirt, 1.12), 12); coats.push([p0, bd.count, 0.62]);
      }
      const c1 = bd.count; oval(B.chest, off(neck, 0, 0.02, -0.075), 0.112, 0.03, 0.036, shade(shirt, 1.14), 16); coats.push([c1, bd.count, 0.62]);
      for (let j = 0; j < 4; j++) { const q = at(waist, neck, 0.28 + j * 0.16); oval(j ? B.chest : B.spine, new V3(q.x, q.y, q.z + (line(0.28 + j * 0.16, 2) * breadth * TORSO - 0.013) * s), 0.0065, 0.0065, 0.004, pale, 8); }
    }
  }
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
    if (ap.coat) {
      const c0 = bd.count, n = puffer ? 44 : 14, rolls = 6.5;
      const secs: LimbSection[] = [];
      for (let j = 0; j <= n; j++) {
        const u = -0.12 + (j / n) * 1.98, puff = puffer ? Math.sqrt(Math.abs(Math.sin((j / n) * rolls * Math.PI))) : 0.35 + 0.3 * Math.sin(j * 1.9), r = lerp(0.079 + mus * 0.006, puffer ? 0.05 : 0.055, clamp(u / 1.85, 0, 1)) * (u < -0.02 ? 0.82 : 1) + puff * (puffer ? 0.013 : 0.005);
        secs.push([u, r, r * 1.04, puffer && puff < 0.42 ? shade(shirt, 0.42) : shirt, clamp((u - 0.88) / 0.24, 0, 1)]);
      }
      limb(arm, secs); coats.push([c0, bd.count, puffer ? 0.86 : 0.74]);
      band(fore, at(e, h, 0.82), at(e, h, 1.02), puffer ? 0.053 : 0.05, puffer ? 0.053 : 0.05, shade(shirt, puffer ? 0.8 : 0.5), 24, puffer ? 0 : 0.0016);
    } else if (long) band(fore, at(e, h, 0.8), at(e, h, 0.97), 0.046, 0.046, shade(shirt, 0.77));
    if (ap.wristband && sign < 0) band(fore, at(e, h, 1.01), at(e, h, 1.07), 0.0445, 0.0445, lin(ap.wristband), 14);
    if (ap.watch && sign > 0) { band(fore, at(e, h, 1.0), at(e, h, 1.07), 0.044, 0.044, ink, 14); oval(fore, off(at(e, h, 1.035), sign * 0.036, 0, 0), 0.011, 0.024, 0.026, ink, 10); }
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
    const long2 = ap.bottom === 'trousers' && !ap.swim;
    if (long2) lathe(shin, at(knee, ankle, 0.7), at(knee, ankle, 1.02), pants, [[0, 0.058, 0.061], [0.1, 0.07, 0.073], [0.55, 0.069, 0.074], [0.9, 0.071, 0.08], [0.97, 0.072, 0.082, shade(pants, 0.8)], [1.02, 0.064, 0.072, shade(pants, 0.7)]], 16);
    else if (!shorts && ap.bottom !== 'leggings') band(shin, at(knee, ankle, 0.72), at(knee, ankle, 0.85), 0.071, 0.074, mix(pants, pale, 0.12));
    const shoe = off(ankle, 0, -0.033, 0.056);
    // each piece remembers what it is, so trainers and climbing shoes can be coloured differently
    const piece = (what: number, f: () => void) => { const a = bd.count; f(); for (let i = a; i < bd.count; i++) { bd.shoe.push(i); bd.sole.push(what); } };
    piece(0, () => { oval(foot, shoe, 0.074, 0.058, 0.136, lin(ap.streetShoe), 18); oval(foot, off(shoe, 0, 0.012, -0.066), 0.062, 0.058, 0.064, lin(ap.streetShoe), 14); });
    piece(1, () => lathe(foot, off(shoe, 0, -0.063, 0), off(shoe, 0, -0.022, 0), rubber, [[0, 0.076, 0.138], [0.12, 0.081, 0.145], [0.55, 0.0815, 0.146], [0.9, 0.079, 0.142], [1, 0.075, 0.137]], 24));
    piece(2, () => { oval(foot, off(shoe, 0, -0.012, 0.096), 0.066, 0.036, 0.051, rubber, 16); oval(foot, off(shoe, 0, 0.0, -0.124), 0.03, 0.036, 0.016, rubber, 10); });
    piece(3, () => { for (const [z, y] of [[0.002, 0.036], [0.027, 0.0325], [0.052, 0.0265]]) oval(foot, off(shoe, 0, y, z), 0.062, 0.027, 0.0085, rubber, 10); });
    piece(4, () => lathe(foot, off(ankle, 0, -0.028, -0.004), off(ankle, 0, 0.012, -0.006), rubber, [[0, 0.055, 0.066], [0.5, 0.057, 0.066], [0.85, 0.054, 0.062], [1, 0.046, 0.054]], 16));
  }
  const face = off(L.headCenter, 0, -0.007, 0.012);
  const head = (x: number, y: number, z: number) => off(face, x * HEAD, y * HEAD, z * HEAD);
  // jaw and cheeks give the head a face shape rather than a ball
  const jawW = body.female ? 0.118 : 0.134 + mus * 0.008;
  {
    // skull and jaw are one skin: each point sits on whichever is further out, eased where they meet
    const hr = girth(B.head), A = [0.198 * hr, 0.218 * hr, 0.19 * hr], D = [jawW * hr, 0.104 * hr, 0.133 * hr], o = V3.sub(head(0, -0.108, 0.034), face);
    const stub = ap.facialHair === 'stubble', beardC = mix(skin, hair, 0.4), rows = 28, segs = 34, start = bd.count, p = new V3();
    const reach = (x: number, y: number, z: number) => {
      const r1 = 1 / Math.hypot(x / A[0], y / A[1], z / A[2]);
      const a = (x / D[0]) ** 2 + (y / D[1]) ** 2 + (z / D[2]) ** 2, b = (x * o.x) / D[0] ** 2 + (y * o.y) / D[1] ** 2 + (z * o.z) / D[2] ** 2, c = (o.x / D[0]) ** 2 + (o.y / D[1]) ** 2 + (o.z / D[2]) ** 2 - 1, q = b * b - a * c;
      const r2 = q > 0 ? (b + Math.sqrt(q)) / a : r1 * 0.8, k = 0.016 * hr, h = clamp(0.5 + (r2 - r1) / (2 * k), 0, 1); return r1 + (r2 - r1) * h + k * h * (1 - h) * 0.6;
    };
    bd.begin();
    for (let j = 0; j <= rows; j++) for (let i = 0; i < segs; i++) {
      const v = (j / rows) * Math.PI, u = (i / segs) * Math.PI * 2, x = Math.sin(v) * Math.sin(u), y = Math.cos(v), z = Math.sin(v) * Math.cos(u), r = reach(x, y, z);
      p.set(face.x + x * r, face.y + y * r, face.z + z * r);
      const fy = (y * r) / hr, fz = (z * r) / hr, m = stub ? clamp((-0.052 - fy) / 0.03, 0, 1) * clamp((fz + 0.06) / 0.05, 0, 1) : 0;
      bd.v(p, m ? mix(skin, beardC, m * 0.75) : skin, B.head, B.head, 0);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < segs; i++) { const a = start + j * segs + i, b = start + j * segs + ((i + 1) % segs); if (j > 0) bd.tri(a, a + segs, b); if (j < rows - 1) bd.tri(b, a + segs, b + segs); }
    bd.end();
  }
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
  // a proper grin shows teeth; everybody else keeps a small smile
  const grin = ap.smile ?? (body.age > 12 && Math.abs(ap.seed >> 4) % 4 === 0 ? 'open' : undefined);
  if (grin === 'open') {
    const M = 12, W = 0.047, cy = (x: number) => -0.111 + 0.0125 * (x / W) ** 2, zAt = (x: number) => 0.1655 - 0.0085 * (x / W) ** 2;
    const strip = (c: RGB, hi: (q: number) => number, lo: (q: number) => number, dz: number) => tube(bd, Array.from({ length: M + 1 }, (_, i) => { const q = (i / M) * 2 - 1, x = q * W, a = hi(q), b = lo(q); return { c: head(x, cy(x) + (a + b) / 2, zAt(x) + dz), t: new V3(1, 0, 0), front, rx: Math.max(0.0006, (a - b) / 2) * HEAD * s, rz: 0.0042 * HEAD * s, b0: X.mouth, b1: X.mouth, w1: 0, color: () => c }; }), 8, true, true);
    strip(mouth, (q) => 0.0055 * (1 - q * q) ** 0.5 + 0.0012, (q) => -0.0235 * (1 - q * q) ** 0.6 - 0.0012, 0);
    strip([0.9, 0.88, 0.84], (q) => 0.0028 * (1 - q * q) ** 0.5, (q) => -0.0085 * (1 - q * q) ** 0.6, 0.0022);
    strip(lin(ap.lip), (q) => -0.0185 * (1 - q * q) ** 0.6, (q) => -0.0255 * (1 - q * q) ** 0.6 - 0.0006, 0.0012);
  } else if (grin === 'wide') for (let i = -4; i < 4; i++) {
    const pt = (k: number) => head(k * 0.0145, -0.114 + 0.00105 * k * k, 0.1665 - 0.00062 * k * k), r = (k: number) => 0.0052 - Math.abs(k) * 0.0004;
    lathe(X.mouth, pt(i), pt(i + 1), mouth, [[0, r(i)], [1, r(i + 1)]], 7);
    if (i === 3) for (const d of [-1, 1]) oval(X.mouth, head(d * 0.0635, -0.097, 0.154), 0.005, 0.0085, 0.004, shade(skin, 0.72), 8);
  } else for (let i = -3; i < 3; i++) {
    const pt = (k: number) => head(k * 0.0135, -0.113 + 0.0012 * k * k, 0.1665 - 0.0007 * k * k);
    lathe(X.mouth, pt(i), pt(i + 1), mouth, [[0, 0.0045 - Math.abs(i) * 0.0003], [1, 0.0045 - Math.abs(i + 1) * 0.0003]], 7);
  }
  if (ap.facialHair === 'beard') {
    const full = true, bc = shade(hair, 0.92), g = 0.013;
    oval(B.head, head(0, -0.128, 0.03), jawW + g, 0.092, 0.137 + g * 0.6, bc, 20);
    for (const d of [-1, 1]) oval(B.head, head(d * 0.158, -0.062, 0.03), 0.03 + g, 0.07, 0.042, bc, 12, d * 0.24);
    // clear skin around the mouth
    if (full) { oval(B.head, head(0, -0.106, 0.146), 0.052, 0.024, 0.027, skin, 14); for (const d of [-1, 1]) oval(B.head, head(d * 0.029, -0.086, 0.174), 0.009, 0.031, 0.009, bc, 10, d * 1.25); }
  } else if (ap.facialHair === 'moustache') for (const d of [-1, 1]) oval(B.head, head(d * 0.029, -0.086, 0.178), 0.011, 0.034, 0.011, hair, 10, d * 1.3);
  if (ap.facialHair === 'moustache') for (const d of [-1, 1]) { const m = shade(hair, 0.8); oval(B.head, head(d * 0.026, -0.083, 0.182), 0.016, 0.037, 0.015, m, 12, d * 1.25); oval(B.head, head(d * 0.066, -0.079, 0.17), 0.0095, 0.022, 0.01, m, 10, d * 2.15); }
  if (ap.glasses) {
    const wire = ap.frames === 'wire', bold = ap.frames === 'bold', rx = wire ? 0.05 : bold ? 0.053 : 0.046, ry = wire ? 0.047 : bold ? 0.043 : 0.041, th = wire ? 0.0032 : bold ? 0.0088 : 0.0052;
    const rim: RGB = wire ? [0.06, 0.055, 0.055] : bold ? [0.022, 0.018, 0.016] : ap.seed % 3 ? [0.03, 0.028, 0.03] : [0.3, 0.17, 0.07];
    for (const d of [-1, 1]) {
      const N = wire || bold ? 26 : 16, c0 = head(d * (bold ? 0.079 : 0.073), -0.016, 0.196);
      const pt = (k: number) => { const a = (k / N) * Math.PI * 2; const sq = bold ? 0.72 : 1, cx = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** sq, sy = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** sq; return new V3(c0.x + cx * rx * (bold && sy < 0 ? 1 + sy * 0.12 : 1) * HEAD * s, c0.y + sy * ry * HEAD * s, c0.z - Math.abs(Math.cos(a)) * 0.004 * s); };
      tube(bd, Array.from({ length: N + 1 }, (_, k) => { const c = pt(k); return { c, t: V3.sub(pt(k + 1), pt(k - 1)).normalize(), front, rx: th * HEAD * s, rz: th * HEAD * s * (bold ? 1.25 : 1), b0: B.head, b1: B.head, w1: 0, color: () => rim }; }), 7, false, false);
      lathe(B.head, head(d * (0.073 + rx), bold ? 0.006 : -0.012, 0.19), head(d * 0.2, -0.006, 0.01), rim, [[0, th * 1.05], [1, th * 0.9]], 5);
    }
    lathe(B.head, head(-0.028, -0.004, 0.2), head(0.028, -0.004, 0.2), rim, [[0, th * 0.95], [1, th * 0.95]], 5);
  }
  // ---------------- hair and headwear
  const hw = ap.exact ? ap.headwear : ap.headwear !== 'none' ? ap.headwear : ap.seed % 11 === 0 ? 'cap' : ap.seed % 13 === 0 ? 'beanie' : ap.seed % 9 === 0 ? 'helmet' : 'none';
  const covered = hw === 'beanie' || hw === 'cap' || hw === 'helmet', style = ap.hairStyle, h2 = shade(hair, 1.14);
  if (style === 'buzz') oval(B.head, head(0, 0.034, -0.02), 0.2045, 0.196, 0.192, mix(hair, skin, 0.18), 24);
  else if (style === 'swept') {
    // short and a little wavy, brushed up off a high forehead
    oval(B.head, head(0, 0.03, -0.068), 0.2085, 0.186, 0.15, hair, 22);
    oval(B.head, head(0, 0.122, -0.046), 0.198, 0.112, 0.176, hair, 24);
    for (const d of [-1, 1]) { oval(B.head, head(0.182 * d, 0.058, 0.028), 0.026, 0.072, 0.05, hair, 12, -d * 0.14); oval(B.head, head(0.15 * d, 0.122, 0.052), 0.046, 0.06, 0.058, hair, 12, d * 0.5); }
    for (let i = 0; i < 9; i++) { const q = i - 4; oval(B.head, head(q * 0.029, 0.188 - Math.abs(q) * 0.0075 + Math.sin(i * 2.1) * 0.006, 0.084 - Math.abs(q) * 0.006 + Math.cos(i * 1.7) * 0.006), 0.026, 0.048, 0.034, i % 2 ? h2 : hair, 10, -0.75 + Math.sin(i * 1.4) * 0.22); }
    for (let i = 0; i < 8; i++) { const q = i - 3.5; oval(B.head, head(q * 0.036, 0.214 - Math.abs(q) * 0.011, 0.02 + Math.sin(i * 2.7) * 0.016), 0.03, 0.05, 0.034, i % 2 ? hair : h2, 10, -0.95 + Math.sin(i) * 0.3); }
  } else if (style !== 'bald') {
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
      if (style === 'bun') { oval(B.head, head(0, covered ? -0.03 : 0.12, -0.205), 0.074, 0.074, 0.07, h2, 14); oval(B.head, head(0, covered ? -0.022 : 0.1, -0.176), 0.043, 0.043, 0.022, tie, 12); }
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
    if (ap.bobble) { const c = lin(ap.bobble); oval(B.head, head(0, 0.3, -0.03), 0.062, 0.058, 0.062, c, 16); for (let i = 0; i < 14; i++) { const a = i * 2.4, y = 1 - (i / 13) * 1.7, q = Math.sqrt(Math.max(0, 1 - y * y)); oval(B.head, head(Math.cos(a) * q * 0.05, 0.3 + y * 0.047, -0.03 + Math.sin(a) * q * 0.05), 0.019, 0.019, 0.019, shade(c, 0.9 + (i % 3) * 0.09), 8); } }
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
  const gloss = new Float32Array(n); for (const [a, b, v] of coats) gloss.fill(v, a, b);
  const like = (i: number, c: RGB, tol: number) => { const r = [0, 1, 2].map((k) => bd.col[i * 4 + k] / Math.max(1e-3, c[k])), m = (r[0] + r[1] + r[2]) / 3; return m > 0.35 && m < 1.6 && r.every((q) => Math.abs(q / m - 1) < tol); };
  for (let i = 0; i < n; i++) {
    const b = bd.bi[i * 4], onHead = b === B.head || b >= X.eyes, o = onHead ? face : null;
    for (let k = 0; k < 3; k++) rest[i * 3 + k] = (positions[i * 3 + k] - (o ? (k === 0 ? o.x : k === 1 ? o.y : o.z) : 0)) / s;
    const l = bd.col[i * 4] + bd.col[i * 4 + 1] + bd.col[i * 4 + 2], w = i * 4;
    if (gloss[i]) kind[w + 2] = gloss[i];
    else if (hard[i] || like(i, rubber, 0.08) || (onHead && (like(i, ink, 0.08) || l > 2.5))) kind[w + 2] = 1;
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
export function shoeColors(geo: HumanGeometry, colors: Float32Array, upper: RGB, sole: RGB, climbing = false) {
  // street shoes get a pale sole, laces and a toe cap; climbing shoes are dark rubber and straps
  const u = lin(upper), so = lin(sole), dark = u[0] + u[1] + u[2] < 0.2, street = !climbing, pale: RGB = dark ? [0.62, 0.6, 0.55] : [0.76, 0.74, 0.69];
  const paint: RGB[] = street ? [u, pale, shade(u, 0.72), pale, shade(u, 0.55)] : [u, so, so, so, shade(u, 0.6)];
  for (let k = 0; k < geo.shoeVerts.length; k++) {
    const i = geo.shoeVerts[k];
    const c = paint[geo.shoeSoleMask[k]];
    colors[i * 4] = c[0];
    colors[i * 4 + 1] = c[1];
    colors[i * 4 + 2] = c[2];
  }
}
