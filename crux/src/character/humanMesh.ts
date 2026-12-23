// Procedural, skinned human body generator.
// Produces a single skinned mesh per character with anatomically proportioned
// torso, limbs, hands, feet, face and hair; clothing is expressed through
// vertex colours and small geometric offsets (sleeves, cuffs, hoods).
import { V3, clamp, lerp } from '../util/math';
import { B, computeJoints, JointLayout } from './skeletonDef';
import type { Appearance, RGB } from './appearance';
import { fitter, M, otherSide, piece as part, type Cut, type Piece } from './figure';
import { starKit } from './starParts';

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
  /** which points belong to the trainers and which to the climbing shoes; only one pair shows */
  pairs: { from: number; to: number; climbing: boolean }[];
}

/** Bones after the shared rig. Order matters: skin indices refer to it. */
export const X = { fingL: 20, tipL: 21, fingR: 22, tipR: 23, thumbL: 24, thumbR: 25, eyes: 26, mouth: 27, brows: 28, gazeL: 29, gazeR: 30, laugh: 31 } as const;
export interface ExtraBone { parent: number; pos: V3 }

/** how high above the middle of the eye the upper lid rests */
const LID = 0.42;

class Builder {
  pos: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  bi: number[] = [];
  bw: number[] = [];
  shoe: number[] = [];
  sole: number[] = [];
  /** sculpted parts bring their own shading and say what they are made of (255: work it out) */
  nrm: number[] = [];
  cls: number[] = [];
  get count() {
    return this.pos.length / 3;
  }
  v(p: V3, c: RGB, b0: number, b1 = b0, w1 = 0) {
    this.pos.push(p.x, p.y, p.z);
    this.col.push(c[0], c[1], c[2], 1);
    this.bi.push(b0, b1, 0, 0);
    this.bw.push(1 - w1, w1, 0, 0);
    this.nrm.push(0, 0, 0); this.cls.push(255);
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
  const star = starKit(ap.star), HEAD = star ? 0.76 : 0.79, LIMB = 0.83, TORSO = 0.87;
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
  const extra: ExtraBone[] = [], pairs: HumanGeometry['pairs'] = [];
  const breadth = (0.958 + body.build * 0.16) * (body.female ? 0.96 : 1);
  const coats: [number, number, number][] = []; // where the shiny outerwear is, and how shiny
  const puffer = ap.coat === 'puffer';
  const sleeveless = ap.top === 'tank' || ap.top === 'sportsbra';
  const accentTrim = !ap.exact && ap.top === 'tee' && Math.abs(ap.seed >> 3) % 3 === 0; // some tees have contrasting edges
  const suit = ap.coat === 'suit', girthOf = { breadth, build: body.build, muscle: mus, fem };
  const fit = fitter(J, s, girthOf), roomy = suit ? fitter(J, s, { ...girthOf, vast: { x: 1.1, z: 1.22, leg: 1.42 } }) : fit, spot = new V3();
  const paint = (m: number): RGB => m === M.skin ? skin : m === M.top ? shirt : m === M.legs ? pants : m === M.hair ? hair : m === M.dark ? rubber : m === M.pale ? pale : accent;
  /** Add a sculpted piece. `keep` leaves out what other clothes would hide. */
  function put(name: Piece | Cut, o: { onHead?: boolean; mirror?: boolean; trim?: RGB; tint?: (x: number, y: number, z: number, m: number) => RGB | null; keep?: (y: number) => boolean; shape?: (p: V3) => void; roomy?: boolean } = {}) {
    const g = typeof name === 'string' ? part(name) : name, start = bd.count, inHead = o.onHead ?? (!g.b || (typeof name === 'string' && name.startsWith('hair'))), own = g.rgb, q = new V3(), sx = o.mirror ? -1 : 1, used = o.keep ? new Int32Array(g.n).fill(-1) : null;
    const add = (i: number) => {
      const x = g.p[3 * i], y = g.p[3 * i + 1], z = g.p[3 * i + 2], m = g.cls[i];
      if (inHead) { spot.set(x, y, z); o.shape?.(spot); q.set(face.x + spot.x * HEAD * s, face.y + spot.y * HEAD * s, face.z + spot.z * HEAD * s); }
      else (o.roomy ? roomy : fit)(x * sx, y, z, g.b!, g.w!, 4 * i, !!o.mirror, q);
      const c = own ? shade([own[3 * i], own[3 * i + 1], own[3 * i + 2]], m === M.skin ? 1.17 : 1) : o.tint?.(x, y, z, m) ?? (m === M.trim ? o.trim ?? accent : paint(m)), k = bd.v(q, shade(c, g.tone[i]), B.head);
      if (g.b) for (let j = 0; j < 4; j++) { const b = g.b[4 * i + j]; bd.bi[4 * k + j] = o.mirror ? otherSide(b) : b; bd.bw[4 * k + j] = g.w![4 * i + j]; }
      bd.nrm[3 * k] = g.m[3 * i] * sx; bd.nrm[3 * k + 1] = g.m[3 * i + 1]; bd.nrm[3 * k + 2] = g.m[3 * i + 2]; bd.cls[k] = m; return k;
    };
    if (!used) for (let i = 0; i < g.n; i++) add(i);
    const id = (i: number) => (used ? (used[i] < 0 ? (used[i] = add(i)) : used[i]) : start + i);
    for (let f = 0; f < g.i.length; f += 3) {
      const a = g.i[f], b = g.i[f + 1], c = g.i[f + 2];
      if (o.keep && !(o.keep(g.p[3 * a + 1]) || o.keep(g.p[3 * b + 1]) || o.keep(g.p[3 * c + 1]))) continue;
      if (o.mirror) bd.tri(id(a), id(b), id(c)); else bd.tri(id(a), id(c), id(b));
    }
    return start;
  }
  const face = off(L.headCenter, 0, star ? 0.02 : 0.034, 0.008);
  // a soft filling inside the hips, so a deep crouch never folds flat
  oval(B.pelvis, off(waist, 0, -0.05, 0), 0.168 * breadth, 0.09, 0.105, pants, 14);
  put('neck');
  // in the spa: trunks and a bare chest, or a one-piece under swim shorts
  const vest = body.female || !['short', 'crop', 'buzz', 'curly', 'bald'].includes(ap.hairStyle);
  const edges = accentTrim ? accent : shade(shirt, 0.82);
  const outfit = ap.light ? star?.parts.light : ap.star === 'honnyoung' && !ap.coat ? undefined : star?.parts.outfit; // jackets come off to climb
  if (!ap.coat) {
    const garment = ap.swim && !vest ? 'bare' : ap.swim || ap.top === 'tank' ? 'tank' : ap.top === 'sportsbra' ? 'bra' : ap.top === 'hoodie' ? 'hoodie' : ap.top === 'longsleeve' ? 'long' : 'tee';
    const g0 = put(outfit ?? garment, { trim: edges }), g1 = bd.count;
    if (ap.dress) fringe(g0, g1);
    if (ap.sequins) pebbles(g0, g1, ap.sequins.map(lin));
    const nk = (k: number) => at(J[B.neck], J[B.head], k);
    if (ap.rollneck) lathe(B.neck, nk(-0.6), nk(1.15), shade(shirt, 1.12), [[0, 0.112, 0.106], [0.2, 0.1, 0.097], [0.4, 0.0915, 0.092], [0.62, 0.0885, 0.09], [0.86, 0.087, 0.089], [0.96, 0.084, 0.086], [1, 0.074, 0.076]], 30, 0.0012);
    // a spotted shirt under the jumper: the collar stands up round the neck, with two points at the front
    if (ap.collar && !outfit) {
      const c = lin(ap.collar), dot: RGB = [0.94, 0.88, 0.84];
      lathe(B.neck, nk(-0.62), nk(0.42), c, [[0, 0.115, 0.109], [0.35, 0.106, 0.103], [0.7, 0.095, 0.096], [0.92, 0.0925, 0.0945], [1, 0.082, 0.084]], 30);
      for (const s0 of [-1, 1]) { const q = off(nk(-0.5), s0 * 0.046, -0.02, 0.124); lathe(B.chest, off(q, s0 * -0.022, 0.034, -0.012), off(q, s0 * 0.02, -0.056, 0.012), c, [[0, 0.03, 0.008], [0.4, 0.03, 0.008], [0.8, 0.012, 0.007], [1, 0.004, 0.004]], 10); for (let k = 0; k < 3; k++) oval(B.chest, off(q, s0 * (-0.012 + k * 0.012), 0.018 - k * 0.024, 0.0065 + k * 0.004), 0.006, 0.006, 0.004, dot, 6); }
      for (let k = -4; k <= 4; k++) { const a = k * 0.3, y = k % 2 ? 0.0 : 0.28; oval(B.neck, off(nk(y), Math.sin(a) * girth(B.neck) / s * 0.095, 0, Math.cos(a) * girth(B.neck) / s * 0.095), 0.006, 0.006, 0.006, dot, 6); }
    }
  }
  /** Overlapping discs, like flat stones off a beach, all over the cloth. */
  function pebbles(g0: number, g1: number, tones: RGB[]) {
    const rnd = (k: number) => { const q = Math.sin(k * 91.7 + 47.3) * 43758.5453; return q - Math.floor(q); }, placed: V3[] = [];
    for (let k = g0; k < g1; k++) {
      if (bd.cls[k] !== M.top) continue;
      const p = new V3(bd.pos[3 * k], bd.pos[3 * k + 1], bd.pos[3 * k + 2]), size = (star ? 0.0092 + rnd(k) * 0.0066 : 0.0105 + rnd(k) * 0.006) * s; if (placed.some((q) => q.distTo(p) < (star ? 0.0152 : 0.0195) * s)) continue;
      placed.push(p); const n = new V3(bd.nrm[3 * k], bd.nrm[3 * k + 1], bd.nrm[3 * k + 2]).normalize(), tx = V3.cross(new V3(0, 1, 0), n).normalize(), ty = V3.cross(n, tx), c = tones[Math.floor(rnd(k + 5) * tones.length)], ids: number[] = [], w = 4 * k;
      bd.begin();
      for (let i = 0; i <= 8; i++) {
        const a = (i / 8) * Math.PI * 2, r = i === 8 ? 0 : size, h = (i === 8 ? 0.0066 : 0.0016) * s;
        const id = bd.v(spot.set(p.x + (tx.x * Math.cos(a) + ty.x * Math.sin(a)) * r + n.x * h, p.y + (tx.y * Math.cos(a) + ty.y * Math.sin(a)) * r * 0.86 + n.y * h, p.z + (tx.z * Math.cos(a) + ty.z * Math.sin(a)) * r + n.z * h), i === 8 ? shade(c, 1.35) : c, B.chest);
        ids.push(id); for (let j = 0; j < 4; j++) { bd.bi[4 * id + j] = bd.bi[w + j]; bd.bw[4 * id + j] = bd.bw[w + j]; }
      }
      for (let i = 0; i < 8; i++) bd.tri(ids[8], ids[(i + 1) % 8], ids[i]);
      bd.end(); coats.push([ids[0], ids[8] + 1, 0.9]); for (const i of ids) bd.cls[i] = M.lace;
    }
  }
  /** Rows of fringe and lines of beading over the bodice, then a skirt in ragged tiers. */
  function fringe(g0: number, g1: number) {
    const rnd = (k: number) => { const q = Math.sin(k * 127.1 + 311.7) * 43758.5453; return q - Math.floor(q); }, tones = [shirt, shade(shirt, 0.86), shade(shirt, 1.1)];
    // a small faceted bit hung from a point of the cloth, moving with it
    const hang = (k: number, r: number, len: number, c: RGB, lift: number) => {
      const w = 4 * k, n = [bd.nrm[3 * k], bd.nrm[3 * k + 1], bd.nrm[3 * k + 2]], x = bd.pos[3 * k] + n[0] * lift * s, y = bd.pos[3 * k + 1] + n[1] * lift * s, z = bd.pos[3 * k + 2] + n[2] * lift * s, ids: number[] = [], nl = Math.hypot(n[0], n[2]) || 1, tx = n[2] / nl, tz = -n[0] / nl;
      bd.begin();
      for (const [a, b, o] of [[0, r, 0], [r, -len * 0.45, 0], [0, -len * 0.45, r], [-r, -len * 0.45, 0], [0, -len * 0.45, -r], [0, -len, 0]]) {
        const i = bd.v(spot.set(x + (tx * a + n[0] * o) * s, y + b * s, z + (tz * a + n[2] * o) * s), c, B.head); ids.push(i); for (let j = 0; j < 4; j++) { bd.bi[4 * i + j] = bd.bi[w + j]; bd.bw[4 * i + j] = bd.bw[w + j]; }
      }
      for (let i = 1; i < 5; i++) { const j = (i % 4) + 1; bd.tri(ids[0], ids[i], ids[j]); bd.tri(ids[5], ids[j], ids[i]); }
      bd.end();
    };
    const placed: V3[] = [], low = waist.y + 0.02 * s, high = J[B.neck].y - 0.1 * s;
    for (let k = g0; k < g1; k++) {
      const p = new V3(bd.pos[3 * k], bd.pos[3 * k + 1], bd.pos[3 * k + 2]); if (bd.cls[k] !== M.top || p.y < low || Math.hypot(bd.nrm[3 * k], bd.nrm[3 * k + 2]) < 0.6) continue;
      const bead = Math.abs(Math.sin((p.y * 13 + p.x * 9) / s)) < 0.24, gap = (bead ? 0.017 : 0.021) * s; if (placed.some((q) => q.distTo(p) < gap)) continue;
      placed.push(p); if (bead) hang(k, 0.0062, 0.012, accent, 0.006); else if (p.y < high || rnd(k) < 0.7) hang(k, 0.0062, 0.062 + rnd(k) * 0.03, tones[k % 3], 0.003);
    }
    // the skirt: each tier hangs over the one below
    const SEG = 56, tiers = 5, y0 = 0.07, y1 = -0.305, rx = (y: number) => lerp(0.139, 0.226, clamp((y0 - y) / (y0 - y1), 0, 1) ** 0.75) * breadth, rz = (y: number) => lerp(0.108, 0.186, clamp((y0 - y) / (y0 - y1), 0, 1) ** 0.75);
    const mark = (i: number, x: number, y: number) => { const k = clamp((-0.01 - y) / 0.2, 0, 1) * 0.8, l = clamp(0.5 - x / 0.16, 0, 1), q = 4 * i; bd.bi[q] = B.pelvis; bd.bi[q + 1] = B.thighL; bd.bi[q + 2] = B.thighR; bd.bw[q] = 1 - k; bd.bw[q + 1] = k * (J[B.thighL].x < 0 ? l : 1 - l); bd.bw[q + 2] = k * (J[B.thighL].x < 0 ? 1 - l : l); };
    for (let t = tiers - 1; t >= 0; t--) {
      const top = y0 - (y0 - y1 - 0.09) * (t / (tiers - 1)), rows = 4, h = t === tiers - 1 ? 0.09 : 0.115, first = bd.count; bd.begin();
      for (let j = 0; j <= rows; j++) for (let i = 0; i < SEG; i++) {
        const a = (i / SEG) * Math.PI * 2, u = j / rows, y = top - h * u - (j === rows ? (i % 2 ? 0.02 : 0) + rnd(i + t * 50) * 0.01 : 0), out = 0.003 + u * 0.012 + (i % 2 ? 0.003 : 0) * u, x = Math.sin(a) * (rx(y) + out), z = Math.cos(a) * (rz(y) + out);
        const k = bd.v(off(waist, x, y, z), shade(tones[i % 3], 0.7 + 0.32 * u), B.pelvis), nl = Math.hypot(Math.sin(a), Math.cos(a) * 1.2); mark(k, x, y);
        bd.nrm[3 * k] = (Math.sin(a) / nl) * 0.97; bd.nrm[3 * k + 1] = 0.24; bd.nrm[3 * k + 2] = ((Math.cos(a) * 1.2) / nl) * 0.97; bd.cls[k] = M.top;
      }
      for (let j = 0; j < rows; j++) for (let i = 0; i < SEG; i++) { const a = first + j * SEG + i, b = first + j * SEG + ((i + 1) % SEG); bd.quad(a, a + SEG, b + SEG, b); }
      // seen from below as well
      const inside = bd.idx.slice(-rows * SEG * 6); bd.end(); const f0 = bd.idx.length - inside.length; for (let f = f0, n = bd.idx.length; f < n; f += 3) bd.tri(bd.idx[f], bd.idx[f + 2], bd.idx[f + 1]);
      for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2 + t * 0.4, y = top - 0.03 - 0.03 * Math.abs(Math.sin(a * 2 + t)), x = Math.sin(a) * (rx(y) + 0.012), z = Math.cos(a) * (rz(y) + 0.012), b0 = bd.count; oval(B.pelvis, off(waist, x, y, z), 0.0068, 0.0068, 0.0068, accent, 6); for (let k = b0; k < bd.count; k++) mark(k, x, y); }
    }
  }
  if (ap.coat) {
    const inner = lin(ap.topAccent), brass: RGB = [0.42, 0.36, 0.26], c0 = bd.count;
    put(outfit ?? ap.coat, { roomy: true, tint: (_x, _y, _z, m) => (m === M.trim ? shade(shirt, puffer ? 0.72 : 0.42) : m === M.collar ? inner : m === M.toe ? shade(inner, 1.7) : m === M.lace ? shade(shirt, 1.2) : m === M.pale ? (suit ? [0.62, 0.62, 0.6] : puffer ? [0.4, 0.42, 0.45] : brass) : m === M.dark ? shade(shirt, 0.35) : null) });
    if (!suit && !ap.cloth) coats.push([c0, bd.count, puffer ? 0.82 : 0.6]);
  }
  for (const sign of [-1, 1]) {
    const arm = sign < 0 ? B.armL : B.armR,
      fore = arm + 1,
      hand = arm + 2;
    const a = J[arm],
      e = J[fore],
      h = J[hand],
      long = ap.top === 'hoodie' || ap.top === 'longsleeve';
    if (ap.coat || !(sleeveless || ap.swim)) put('arm', { mirror: sign < 0, keep: long || ap.coat ? (y) => y < 0.93 : (y) => y < 1.232 }); // bare arms are part of the body
    // a round shoulder inside the sleeve keeps its shape with the arm overhead
    if (!ap.coat && !sleeveless && !ap.swim) oval(arm, off(a, sign * 0.004, -0.03, 0), 0.056, 0.066, 0.066, shirt, 10);
    if (ap.wristband && sign < 0) band(fore, at(e, h, 1.01), at(e, h, 1.07), 0.0445, 0.0445, lin(ap.wristband), 14);
    if (ap.watch && sign > 0) { band(fore, at(e, h, 1.0), at(e, h, 1.07), 0.044, 0.044, ink, 14); oval(fore, off(at(e, h, 1.035), sign * 0.036, 0, 0), 0.011, 0.024, 0.026, ink, 10); }
    // hand: palm, four jointed fingers and a thumb. Fingers bend as a pair of rows.
    const row = sign < 0 ? X.fingL : X.fingR, tip = row + 1, th = sign < 0 ? X.thumbL : X.thumbR;
    const knuckle = off(h, 0, -0.076, 0.004), joint = off(h, 0, -0.114, 0.004), base = off(h, -sign * 0.013, -0.034, 0.036);
    extra[row - 20] = { parent: hand, pos: knuckle }; extra[tip - 20] = { parent: row, pos: joint }; extra[th - 20] = { parent: hand, pos: base };
    const hip = sign < 0 ? B.thighL : B.thighR,
      shin = hip + 1,
      foot = hip + 2;
    const thigh = J[hip],
      knee = J[shin],
      ankle = J[foot];
    const shorts = ap.bottom === 'shorts',
      legs = shorts ? skin : pants;
    oval(hip, off(thigh, 0, -0.012, 0), 0.094, 0.09, 0.108, pants, 10);
    if (shorts) put('leg', { mirror: sign < 0 }); // under trousers there is only the sock, so nothing can poke through
    if (sign > 0) put(shorts ? 'shorts' : ap.bottom === 'leggings' ? 'leggings' : ap.bottom === 'joggers' ? 'joggers' : 'trousers', { roomy: true, trim: ap.bottom === 'climbpants' || ap.bottom === 'trousers' ? mix(pants, pale, 0.17) : shade(pants, 0.82) });
    if (ap.swim) { put('barefoot', { mirror: sign < 0 }); continue; }
    // socks run right down into the shoe; below leggings they sit just inside the hem
    if (ap.bottom === 'leggings') lathe(shin, at(knee, ankle, 0.84), at(knee, ankle, 1.05), pale, [[0, 0.035, 0.039], [0.1, 0.0385, 0.0425], [0.5, 0.0395, 0.0435], [0.68, 0.036, 0.039], [1, 0.022, 0.024]], 16, 0.0008);
    else lathe(shin, at(knee, ankle, 0.82), at(knee, ankle, 1.05), pale, [[0, 0.043, 0.048], [0.08, 0.047, 0.0525], [0.3, 0.0435, 0.0485], [0.45, 0.0405, 0.0455], [0.7, 0.037, 0.0405], [1, 0.022, 0.024]], 16, 0.0008);
    // both pairs of shoes are packed; only the pair being worn is drawn
    for (const climbing of [false, true]) {
      const from = put(climbing ? 'climber' : 'trainer', { mirror: sign < 0 });
      for (let i = from; i < bd.count; i++) { bd.shoe.push(i); bd.sole.push(bd.cls[i] - M.upper); }
      pairs.push({ from, to: bd.count, climbing });
    }
  }
  const head = (x: number, y: number, z: number) => off(face, x * HEAD, y * HEAD, z * HEAD);
  const stub = ap.facialHair === 'stubble', beardC = mix(skin, ap.brow ? lin(ap.brow) : hair, ap.brow ? 0.62 : 0.4);
  const [ex, ey, ez, er] = star?.eye ?? [0.067, -0.014, 0.1475, 0.0325], look = ap.eyes ?? {};
  if (star) { put(star.parts.head, { onHead: true }); put(star.parts.brows, { onHead: true }); put(star.parts.lips, { onHead: true }); }
  else put(body.female || body.age < 14 ? 'head_b' : 'head_a', { tint: (x, y, z) => { const m = stub ? clamp((-0.07 - y) / 0.03, 0, 1) * clamp((z + 0.06) / 0.05, 0, 1) * clamp((0.184 - z) / 0.01, 0, 1) : 0; if (ap.glam && z > 0.06) { const q = Math.hypot((Math.abs(x) - 0.105) / 0.05, (y + 0.07) / 0.034); return mix(skin, lin([0.94, 0.55, 0.55]), 0.42 * clamp(1.2 - q, 0, 1)); } return m ? mix(skin, beardC, m * 0.75) : skin; } });
  extra[X.eyes - 20] = { parent: B.head, pos: head(0, ey, ez) };
  extra[X.mouth - 20] = { parent: B.head, pos: head(0, -0.127, 0.172) };
  extra[X.brows - 20] = { parent: B.head, pos: head(0, 0.056, 0.17) };
  const eyeC = lin(mix(ap.eye, [0.42, 0.27, 0.14], 0.25)), white: RGB = [0.86, 0.845, 0.81], browC = ap.brow ? lin(ap.brow) : shade(mix(hair, ink, 0.25), fem ? 0.85 : 0.8), bk = ap.brows ?? (ap.glam ? 0.52 : ap.brow ? 0.78 : 1);
  for (const d of [-1, 1]) {
    // a round eye in its socket: iris and pupil turn with the gaze, and the upper lid rolls down over it
    const c = head(d * ex, ey, ez), g = d < 0 ? X.gazeL : X.gazeR, r = er, iris = look.iris ?? (star ? 0.56 : 0.66);
    extra[g - 20] = { parent: B.head, pos: c };
    const patch = (b: number, rows: number, cols: number, at: (j: number, i: number) => [number, number, number], tint: (j: number) => RGB, made: number) => {
      bd.begin(); const s0 = bd.count, q = new V3();
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const p = at(j / rows, i / cols); q.set(c.x + p[0] * HEAD * s, c.y + p[1] * HEAD * s, c.z + p[2] * HEAD * s); const k = bd.v(q, tint(j), b); bd.cls[k] = made; const l = Math.hypot(p[0], p[1], p[2]) || 1; bd.nrm[3 * k] = p[0] / l; bd.nrm[3 * k + 1] = p[1] / l; bd.nrm[3 * k + 2] = p[2] / l; }
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = s0 + j * (cols + 1) + i, e = a + cols + 1; bd.tri(a, e, a + 1); bd.tri(a + 1, e, e + 1); }
      // outward is away from the middle of the eye
      for (let f = bd.idx.length - rows * cols * 6; f < bd.idx.length; f += 3) { const [a, e, o] = [bd.idx[f] * 3, bd.idx[f + 1] * 3, bd.idx[f + 2] * 3], P = bd.pos, u = [0, 1, 2].map((k) => P[e + k] - P[a + k]), v = [0, 1, 2].map((k) => P[o + k] - P[a + k]); const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (n[0] * (P[a] - c.x) + n[1] * (P[a + 1] - c.y) + n[2] * (P[a + 2] - c.z) < 0) { const t = bd.idx[f + 1]; bd.idx[f + 1] = bd.idx[f + 2]; bd.idx[f + 2] = t; } }
    };
    const disc = (b: number, R: number, a1: number, tint: (j: number) => RGB, rows: number, tx = 0, ty = 0) => patch(b, rows, 14, (j, i) => { const a = j * a1, q = i * Math.PI * 2, x = Math.sin(a) * Math.cos(q), y = Math.sin(a) * Math.sin(q), z = Math.cos(a); return [R * (x + tx * z), R * (y + ty * z), R * (z - tx * x - ty * y)]; }, tint, M.dark);
    disc(B.head, r, 1.75, () => white, 6);
    disc(g, r + 0.0006, iris, (j) => (j === 3 ? shade(eyeC, 0.4) : j === 2 ? shade(eyeC, 0.85) : eyeC), 3);
    disc(g, r + 0.0012, iris * 0.5 + (star ? 0 : 0.07), () => ink, 2);
    disc(B.head, r + 0.0022, 0.14, () => [1, 1, 1], 1, 0.2, 0.24);
    const lid = (b: number, R: number, a0: number, a1: number, edge: RGB, tilt: number, fill = skin) => patch(b, 7, 12, (j, i) => { const u = (i * 2 - 1) * Math.PI * 0.5, a = a0 + (a1 - a0) * j + tilt * (i * 2 - 1) * d * (1 - j), x = Math.sin(u), q = Math.cos(u); return [R * x, R * q * Math.sin(a), R * q * Math.cos(a)]; }, (j) => (j === 0 ? edge : fill), M.skin);
    if (star) {
      const up = look.up ?? 0.36, tilt = look.tilt ?? 0, lc = look.lid ? lin(look.lid) : shade(skin, 0.93), dark = look.lash ? ink : shade(skin, 0.2), R = r + 0.0042, tw = look.liner ?? 0;
      lid(X.eyes, R, up, 2.3, dark, tilt, lc); lid(B.head, r + 0.0032, look.low ?? -0.44, -2.2, shade(skin, 0.6), tilt * 0.35, shade(skin, 0.97));
      // a line along the edge of the lid, drawn out to a point, and a fan of lashes
      const edge = (u: number, out: number, lift: number): [number, number, number] => { const q = u * Math.PI * 0.5, a = up + tilt * u * d + lift, x = Math.sin(q), k = Math.cos(q); return [(R + out) * x, (R + out) * k * Math.sin(a), (R + out) * k * Math.cos(a)]; };
      if (look.lash || tw) patch(X.eyes, 1, 16, (j, i) => { const u = i * 2 - 1, o = u * d; return edge(u, 0.0008 + j * 0.0006, j * (0.05 + tw * (0.6 + 0.6 * clamp(o, 0, 1))) - 0.03); }, () => ink, M.dark);
      if (look.lash) { const n = 13; bd.begin(); for (let i = 0; i < n; i++) { const o = i / (n - 1) * 1.62 - 0.72, u = o * d, l = look.lash * (0.45 + 0.75 * clamp(o + 0.5, 0, 1.2)), e = 0.028, a = edge(u - e, 0.0006, 0), b = edge(u + e, 0.0006, 0), t = edge(u, l * 0.8, 0.0); t[0] += d * l * (0.12 + 0.55 * Math.max(0, o)); t[1] += l * 0.62; const ids = [a, b, t].map((p) => bd.v(new V3(c.x + p[0] * HEAD * s, c.y + p[1] * HEAD * s, c.z + p[2] * HEAD * s), ink, X.eyes)); for (const k of ids) { bd.cls[k] = M.dark; } bd.tri(ids[0], ids[1], ids[2]); bd.tri(ids[0], ids[2], ids[1]); } bd.end(); }
      continue;
    }
    lid(X.eyes, r + 0.0042, LID, 2.3, shade(skin, fem ? 0.22 : 0.42), fem ? 0.1 : -0.06);
    lid(B.head, r + 0.0032, -0.62, -2.2, shade(skin, 0.72), 0);
    if (ap.glam) for (const [x0, y0, z0, x1, y1, z1] of [[0.088, 0.006, 0.158, 0.111, 0.018, 0.149], [0.095, -0.001, 0.153, 0.116, 0.007, 0.143]]) lathe(B.head, head(d * x0, y0, z0), head(d * x1, y1, z1), ink, [[0, 0.004], [0.5, 0.0032], [1, 0.0008]], 6);
    const b0 = bd.count; lathe(X.brows, head(d * 0.032, 0.056, 0.181), head(d * 0.108, 0.057 - (ap.seed % 3) * 0.004 + (ap.glam ? 0.008 : 0), 0.151), browC, [[-0.04, 0.007 * bk, 0.006], [0.06, 0.0125 * bk, 0.0085], [0.5, 0.0145 * bk, 0.009], [0.9, 0.0115 * bk, 0.008], [1.03, 0.006 * bk, 0.005]], 10);
    for (let i = b0; i < bd.count; i++) bd.cls[i] = M.top; // matte: combed-hair shine makes them look like wood
  }
  const mouth = mix(ink, lin(ap.lip), 0.3);
  // a proper grin shows teeth; everybody else keeps a small smile
  const grin = ap.smile ?? (body.age > 12 && Math.abs(ap.seed >> 4) % 4 === 0 ? 'open' : undefined);
  if (star) { /* lips of their own */ } else if (grin === 'open') {
    const M = 12, W = 0.047, cy = (x: number) => -0.124 + 0.0125 * (x / W) ** 2, zAt = (x: number) => 0.1745 - 0.0085 * (x / W) ** 2;
    const strip = (c: RGB, hi: (q: number) => number, lo: (q: number) => number, dz: number) => tube(bd, Array.from({ length: M + 1 }, (_, i) => { const q = (i / M) * 2 - 1, x = q * W, a = hi(q), b = lo(q); return { c: head(x, cy(x) + (a + b) / 2, zAt(x) + dz), t: new V3(1, 0, 0), front, rx: Math.max(0.0006, (a - b) / 2) * HEAD * s, rz: 0.0042 * HEAD * s, b0: X.mouth, b1: X.mouth, w1: 0, color: () => c }; }), 8, true, true);
    strip(mouth, (q) => 0.0055 * (1 - q * q) ** 0.5 + 0.0012, (q) => -0.0235 * (1 - q * q) ** 0.6 - 0.0012, 0);
    strip([0.9, 0.88, 0.84], (q) => 0.0028 * (1 - q * q) ** 0.5, (q) => -0.0085 * (1 - q * q) ** 0.6, 0.0022);
    strip(lin(ap.lip), (q) => -0.0185 * (1 - q * q) ** 0.6, (q) => -0.0255 * (1 - q * q) ** 0.6 - 0.0006, 0.0012);
  } else if (grin === 'wide') for (let i = -4; i < 4; i++) {
    const pt = (k: number) => head(k * 0.0145, -0.129 + 0.00105 * k * k, 0.1735 - 0.00062 * k * k), r = (k: number) => 0.0052 - Math.abs(k) * 0.0004;
    lathe(X.mouth, pt(i), pt(i + 1), mouth, [[0, r(i)], [1, r(i + 1)]], 7);
    if (i === 3) for (const d of [-1, 1]) oval(X.mouth, head(d * 0.0635, -0.112, 0.161), 0.005, 0.0085, 0.004, shade(skin, 0.72), 8);
  } else for (let i = -3; i < 3; i++) {
    const pt = (k: number) => head(k * 0.0145, -0.128 + 0.0008 * k * k, 0.1745 - 0.0007 * k * k);
    lathe(X.mouth, pt(i), pt(i + 1), mouth, [[0, 0.0045 - Math.abs(i) * 0.0003], [1, 0.0045 - Math.abs(i + 1) * 0.0003]], 7);
  }
  // the open mouth for laughing, cheering and talking: teeth, tongue and a soft lip. It is folded away the rest of the time
  extra[X.laugh - 20] = { parent: B.head, pos: head(0, -0.1175, star ? star.mouth[0] - 0.004 : 0.17) };
  {
    const L = 14, W = 0.05, U = (q: number, p: number) => Math.max(0, 1 - Math.abs(q) ** 2.4) ** p, y0 = -0.1185, up = (x: number) => 0.009 * (x / W) ** 2, mz = star?.mouth, zAt = (x: number, y: number) => (mz ? mz[0] + 0.0016 + (mz[2] - mz[0]) * (x / 0.05) ** 2 : 0.1742 - 0.0105 * (x / W) ** 2) - 0.05 * Math.max(0, -0.128 - y);
    const sheet = (c: (j: number) => RGB, hi: (q: number) => number, lo: (q: number) => number, dz: number, bulge = 0.002) => {
      const at: number[][] = [], R = 5; for (let i = 0; i <= L; i++) { const q = (i / L) * 2 - 1, x = q * W; at.push(Array.from({ length: R + 1 }, (_, j) => { const y = y0 + up(x) + hi(q) + (lo(q) - hi(q)) * (j / R), k = head(x, y, zAt(x, y) + dz + bulge * Math.sin((j / R) * Math.PI)); return bd.v(k, c(j / R), X.laugh); })); }
      for (let i = 0; i < L; i++) for (let j = 0; j < R; j++) bd.quad(at[i][j], at[i][j + 1], at[i + 1][j + 1], at[i + 1][j]);
    };
    const inside: RGB = [0.1, 0.018, 0.02], lip = lin(ap.lip);
    sheet(() => shade(lip, 0.8), (q) => 0.0045 * U(q, 0.5) + 0.001, (q) => -0.0435 * U(q, 0.62) - 0.001, 0.0008);
    sheet((j) => shade(inside, 1.25 - j * 0.5), (q) => 0.001 * U(q, 0.5), (q) => -0.0385 * U(q, 0.6), 0.0022);
    sheet(() => [0.62, 0.2, 0.19], (q) => -0.0385 * U(q, 0.6) + 0.0145 * U(q * 1.45, 0.6), (q) => -0.0375 * U(q, 0.6), 0.0026, 0.0022);
    sheet(() => [0.9, 0.885, 0.85], (q) => 0.0006 * U(q, 0.5), (q) => -0.0112 * U(q, 0.42), 0.0032, 0.0022);
  }
  if (ap.facialHair === 'beard') put('beard', { tint: () => shade(hair, 0.92) });
  if (ap.facialHair === 'moustache') for (const d of [-1, 1]) { const m = shade(hair, 0.8); oval(B.head, head(d * 0.028, -0.098, 0.186), 0.018, 0.038, 0.017, m, 12, d * 1.25); oval(B.head, head(d * 0.068, -0.094, 0.172), 0.0105, 0.022, 0.01, m, 10, d * 2.15); }
  if (star?.parts.glasses) put(star.parts.glasses, { onHead: true });
  else if (ap.glasses) {
    const wire = ap.frames === 'wire', bold = ap.frames === 'bold', boxy = bold || (wire && !!ap.exact), rx = boxy ? 0.056 : wire ? 0.056 : 0.053, ry = bold ? 0.044 : boxy ? 0.037 : wire ? 0.052 : 0.047, th = wire ? 0.0036 : bold ? 0.0082 : 0.0068, gy = boxy ? 0.0 : -0.013;
    const rim: RGB = wire ? [0.06, 0.055, 0.055] : bold ? [0.022, 0.018, 0.016] : ap.seed % 3 ? [0.03, 0.028, 0.03] : [0.3, 0.17, 0.07];
    for (const d of [-1, 1]) {
      const N = wire || bold ? 26 : 16, c0 = head(d * (boxy ? 0.0775 : 0.073), gy, bold ? 0.208 : 0.203);
      const pt = (k: number) => { const a = (k / N) * Math.PI * 2; const sq = bold ? 0.72 : boxy ? 0.6 : 1, cx = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** sq, sy = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** sq; return new V3(c0.x + cx * rx * (boxy && sy < 0 ? 1 + sy * 0.14 : 1) * HEAD * s, c0.y + sy * ry * HEAD * s, c0.z - Math.abs(Math.cos(a)) * 0.004 * s); };
      tube(bd, Array.from({ length: N + 1 }, (_, k) => { const c = pt(k); return { c, t: V3.sub(pt(k + 1), pt(k - 1)).normalize(), front, rx: th * HEAD * s, rz: th * HEAD * s * (bold ? 1.25 : 1), b0: B.head, b1: B.head, w1: 0, color: () => rim }; }), 7, false, false);
      // the arms follow the side of the head and hook over the ears
      const arm = [head(d * (0.0745 + rx), gy + 0.012, 0.199), head(d * 0.164, gy + 0.011, 0.105), head(d * 0.1855, 0.004, 0.035), head(d * 0.191, 0.002, -0.008)];
      for (let i = 0; i < 3; i++) lathe(B.head, arm[i], arm[i + 1], rim, [[0, th * (1.05 - i * 0.06)], [1, th * (0.99 - i * 0.06)]], 5);
    }
    lathe(B.head, head(-0.022, gy + 0.013, bold ? 0.212 : 0.207), head(0.022, gy + 0.013, bold ? 0.212 : 0.207), rim, [[0, th * 0.95], [1, th * 0.95]], 5);
  }
  if (ap.necklace) { const c = lin(ap.necklace); for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; oval(B.chest, head(Math.sin(a) * 0.1, -0.243 - 0.012 * Math.cos(a), 0.0 + Math.cos(a) * 0.095), 0.0085, 0.0085, 0.0085, c, 6); } }
  // a bunch of flowers, heads down, sticking out of a back pocket
  if (ap.posy) for (let i = 0; i < 5; i++) {
    const a = off(waist, 0.085 + (i - 2) * 0.008, 0.0, -0.128), b = off(waist, 0.1 + (i - 2) * 0.045, 0.3 + (i % 2) * 0.05, -0.21 - (i % 3) * 0.03), c: RGB = i % 2 ? [0.86, 0.2, 0.34] : [0.93, 0.8, 0.72];
    lathe(B.pelvis, a, b, [0.1, 0.27, 0.07], [[0, 0.004], [1, 0.0035]], 5);
    for (let k = 0; k < 6; k++) { const p = at(a, b, 0.46 + k * 0.11), q = k * 2.4 + i; oval(B.pelvis, off(p, Math.cos(q) * 0.016, 0, Math.sin(q) * 0.016), 0.021 - k * 0.0016, 0.017, 0.021 - k * 0.0016, shade(c, 1 - k * 0.05), 8); }
  }
  // ---------------- hair and headwear
  const hw = ap.exact ? ap.headwear : ap.headwear !== 'none' ? ap.headwear : ap.seed % 11 === 0 ? 'cap' : ap.seed % 13 === 0 ? 'beanie' : ap.seed % 9 === 0 ? 'helmet' : 'none';
  const covered = hw === 'beanie' || hw === 'cap' || hw === 'helmet', style = ap.hairStyle, h2 = shade(hair, 1.14);
  if (star) { if (star.parts.hair) put(star.parts.hair, { onHead: true }); }
  else if (style !== 'bald') put(`hair_${style}`, {
    trim: accent, tint: style === 'buzz' ? () => mix(hair, skin, 0.18) : undefined,
    // a hat presses the hair down
    shape: covered ? (p) => { const k = clamp((p.y - 0.0) / 0.05, 0, 1), r = Math.hypot(p.x, p.z + 0.012), R = 0.186 * (1 - 0.3 * clamp((p.y - 0.05) / 0.1, 0, 1)), f = r > R && p.z > -0.2 ? 1 + (R / r - 1) * k : 1; p.x *= f; p.z = (p.z + 0.012) * f - 0.012; if (p.y > 0.15) p.y = 0.15; } : undefined,
  });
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
  } else if (hw === 'headband') band(B.head, head(0, 0.062, -0.006), head(0, 0.112, -0.012), style === 'bald' || style === 'buzz' ? 0.206 : 0.236, style === 'bald' || style === 'buzz' ? 0.206 : 0.226, accent, 28);
  // ---------------- finalize ----------------
  const positions = new Float32Array(bd.pos);
  const indices = new Uint32Array(bd.idx);
  const normals = new Float32Array(positions.length);
  computeNormals(positions, indices, normals);
  for (let i = 0; i < bd.cls.length; i++) if (bd.cls[i] !== 255 && (bd.nrm[3 * i] || bd.nrm[3 * i + 1] || bd.nrm[3 * i + 2])) for (let k = 0; k < 3; k++) normals[3 * i + k] = bd.nrm[3 * i + k];
  flipWinding(indices); // Babylon (left-handed) treats clockwise as front-facing
  // sort every point into skin, hair, hard or cloth, so each can take the light its own way
  const n = positions.length / 3, rest = new Float32Array(n * 3), kind = new Float32Array(n * 4), hard = new Uint8Array(n);
  for (const i of bd.shoe) hard[i] = 1;
  const gloss = new Float32Array(n); for (const [a, b, v] of coats) for (let i = a; i < b; i++) if (bd.cls[i] === M.top || bd.cls[i] === M.lace) gloss[i] = v;
  const like = (i: number, c: RGB, tol: number) => { const r = [0, 1, 2].map((k) => bd.col[i * 4 + k] / Math.max(1e-3, c[k])), m = (r[0] + r[1] + r[2]) / 3; return m > 0.35 && m < 1.6 && r.every((q) => Math.abs(q / m - 1) < tol); };
  for (let i = 0; i < n; i++) {
    const b = bd.bi[i * 4], onHead = b === B.head || b >= X.eyes || bd.cls[i] === M.hair, o = onHead ? face : null;
    for (let k = 0; k < 3; k++) rest[i * 3 + k] = (positions[i * 3 + k] - (o ? (k === 0 ? o.x : k === 1 ? o.y : o.z) : 0)) / s;
    const l = bd.col[i * 4] + bd.col[i * 4 + 1] + bd.col[i * 4 + 2], w = i * 4;
    const made = bd.cls[i];
    if (gloss[i]) kind[w + 2] = gloss[i];
    else if (made !== 255) { if (made === M.skin) kind[w] = 1; else if (made === M.hair) kind[w + 1] = 1; else if (made === M.dark || made >= M.upper) kind[w + 2] = 1; }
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
    pairs,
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

/** The triangles to draw with one pair of shoes on and the other left out. */
export function shod(geo: HumanGeometry, climbing: boolean) {
  const off = geo.pairs.filter((q) => q.climbing !== climbing), out: number[] = [], I = geo.indices;
  for (let f = 0; f < I.length; f += 3) if (!off.some((q) => I[f] >= q.from && I[f] < q.to)) out.push(I[f], I[f + 1], I[f + 2]);
  return out;
}
