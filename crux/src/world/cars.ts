// Parked cars built from swept, rounded cross-sections: a painted lower body,
// a glass cabin with tumblehome and a painted roof skin, tyres with alloy rims,
// head and tail lights and mirrors. Four body types share instanced meshes so a
// full car park costs only a couple of dozen draw calls.
import { Color3, Color4, Mesh, MeshBuilder, PBRMaterial, Scene, TransformNode, VertexBuffer, VertexData, type ShadowGenerator } from '@babylonjs/core';
import { RNG } from '../util/math';
import { finishOf } from '../engine/gi';

type Ctrl = [number, number][]; // (t, value) control points, t: 0 front .. 1 rear

interface CarType {
  name: string;
  L: number; W: number;
  top: Ctrl; bottom: Ctrl; width: Ctrl;      // lower body
  belt: number; roof: number;                 // greenhouse base and roof height
  tA: number; tW: number; tR: number; tC: number; // windscreen base/top, rear window top/base
  wheelT: [number, number]; wheelR: number;
  panelVan?: number;                          // t after which the cabin is painted (vans)
}

const TYPES: CarType[] = [
  {
    name: 'hatch', L: 4.05, W: 1.76,
    top: [[0, 0.56], [0.04, 0.74], [0.12, 0.83], [0.3, 0.9], [0.88, 0.95], [0.97, 0.88], [1, 0.62]],
    bottom: [[0, 0.32], [0.06, 0.24], [0.94, 0.24], [1, 0.34]],
    width: [[0, 0.82], [0.06, 0.95], [0.18, 1], [0.85, 1], [0.97, 0.95], [1, 0.86]],
    belt: 0.9, roof: 1.46, tA: 0.31, tW: 0.46, tR: 0.86, tC: 0.975, wheelT: [0.165, 0.81], wheelR: 0.31,
  },
  {
    name: 'saloon', L: 4.75, W: 1.82,
    top: [[0, 0.58], [0.04, 0.74], [0.12, 0.8], [0.33, 0.88], [0.85, 0.94], [0.95, 0.92], [1, 0.66]],
    bottom: [[0, 0.32], [0.06, 0.22], [0.94, 0.22], [1, 0.34]],
    width: [[0, 0.8], [0.06, 0.95], [0.16, 1], [0.86, 1], [0.97, 0.94], [1, 0.86]],
    belt: 0.88, roof: 1.43, tA: 0.34, tW: 0.47, tR: 0.73, tC: 0.85, wheelT: [0.17, 0.79], wheelR: 0.32,
  },
  {
    name: 'suv', L: 4.6, W: 1.9,
    top: [[0, 0.66], [0.04, 0.86], [0.12, 0.98], [0.3, 1.04], [0.9, 1.08], [0.97, 1.02], [1, 0.74]],
    bottom: [[0, 0.42], [0.06, 0.34], [0.94, 0.34], [1, 0.44]],
    width: [[0, 0.86], [0.06, 0.96], [0.16, 1], [0.88, 1], [0.97, 0.96], [1, 0.9]],
    belt: 1.04, roof: 1.72, tA: 0.28, tW: 0.41, tR: 0.9, tC: 0.975, wheelT: [0.165, 0.8], wheelR: 0.37,
  },
  {
    name: 'van', L: 5.0, W: 1.95,
    top: [[0, 0.68], [0.04, 0.86], [0.1, 0.98], [0.2, 1.02], [0.97, 1.04], [1, 0.95]],
    bottom: [[0, 0.4], [0.05, 0.32], [0.96, 0.32], [1, 0.42]],
    width: [[0, 0.86], [0.05, 0.96], [0.12, 1], [0.98, 1], [1, 0.97]],
    belt: 1.0, roof: 1.95, tA: 0.14, tW: 0.28, tR: 0.99, tC: 1.0, wheelT: [0.15, 0.78], wheelR: 0.35, panelVan: 0.36,
  },
];

const PAINTS = ['#d23a32', '#3f78c4', '#e8e4da', '#f4f2ec', '#9aa3ab', '#7fb7a4', '#e2b93b', '#5c8a5a', '#c8c3b8', '#e07a3a', '#6d8fb3', '#b9b2a6'];

function interp(c: Ctrl, t: number) {
  if (t <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) {
    if (t <= c[i][0]) {
      const k = (t - c[i - 1][0]) / (c[i][0] - c[i - 1][0]);
      const s = k * k * (3 - 2 * k);
      return c[i - 1][1] + (c[i][1] - c[i - 1][1]) * s;
    }
  }
  return c[c.length - 1][1];
}

interface Built { body: Mesh; glass: Mesh; dark: Mesh; rims: Mesh; head: Mesh; tail: Mesh; ct: CarType }

type Pt = [number, number];

/**
 * Sweep an open half-profile (from the centre line outward and up), mirrored
 * to the other side, along the car's length. Each station supplies its points.
 */
function band(stations: { z: number; pts: Pt[]; col: number[] }[], pos: number[], idx: number[], col: number[], uv: number[]) {
  const base = pos.length / 3;
  const n = stations[0].pts.length;
  const ring = 2 * n - 1;          // left (reversed, without centre duplicate) + right
  for (const st of stations) {
    const full: Pt[] = [];
    for (let i = n - 1; i >= 1; i--) full.push([-st.pts[i][0], st.pts[i][1]]);
    for (let i = 0; i < n; i++) full.push(st.pts[i]);
    for (let k = 0; k < ring; k++) { pos.push(full[k][0], full[k][1], st.z); col.push(st.col[0], st.col[1], st.col[2], 1); uv.push(k / ring, 0); }
  }
  for (let i = 0; i < stations.length - 1; i++) for (let k = 0; k < ring - 1; k++) {
    const a = base + i * ring + k, b = a + 1, c = a + ring, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
}

function buildBody(ct: CarType, scene: Scene) {
  const hw = ct.W / 2;
  const N = 40;
  const cabTop = (t: number, hood: number) => {
    if (t < ct.tA || t > ct.tC) return hood;
    if (t < ct.tW) { const k = (t - ct.tA) / (ct.tW - ct.tA); return Math.max(hood, ct.belt + (ct.roof - ct.belt) * Math.sin((k * Math.PI) / 2)); }
    if (t <= ct.tR) return ct.roof;
    const k = (t - ct.tR) / Math.max(0.001, ct.tC - ct.tR); return Math.max(hood, ct.roof - (ct.roof - ct.belt) * (k * k));
  };
  const lower: { z: number; pts: Pt[]; col: number[] }[] = [];
  const glass: typeof lower = [], roof: typeof lower = [], panel: typeof lower = [];
  const capsF: Pt[] = [], capsR: Pt[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const z = (0.5 - t) * ct.L;
    const w = hw * interp(ct.width, t);
    const y0 = interp(ct.bottom, t), hood = interp(ct.top, t);
    const yb = Math.min(hood, ct.belt);
    const inCab = t >= ct.tA && t <= ct.tC;
    const yr = cabTop(t, hood);
    const mid = (y0 + yb) / 2;
    const lp: Pt[] = [[0, y0], [w * 0.86, y0], [w * 0.97, y0 + 0.05], [w, y0 + 0.13], [w, mid], [w * 0.995, yb - 0.1], [w * 0.975, yb - 0.035], [w * 0.94, yb]];
    // above the shoulder: hood (no cabin) or glasshouse + roof
    const gx0 = w * 0.94, gx1 = inCab ? w * 0.76 : w * 0.94;
    const gy1 = inCab ? Math.max(yb, yr - 0.04) : yb;
    const gp: Pt[] = [[gx0, yb], [(gx0 + gx1) / 2 + 0.01, (yb + gy1) / 2], [gx1, gy1]];
    const top = inCab ? yr : Math.max(yb, hood);
    const rp: Pt[] = [[gx1, gy1], [gx1 * 0.9, top - 0.008], [gx1 * 0.55, top + 0.004], [0, top + 0.012]];
    if (!inCab) { // the hood and boot lid crown gently
      rp[0] = [gx1, yb]; rp[1] = [gx1 * 0.9, hood + 0.01]; rp[2] = [gx1 * 0.55, hood + 0.025]; rp[3] = [0, hood + 0.03];
    }
    lower.push({ z, pts: lp, col: [1, 1, 1] });
    if (ct.panelVan === undefined || t <= ct.panelVan + 0.5 / N) glass.push({ z, pts: gp, col: [1, 1, 1] });
    if (ct.panelVan !== undefined && t >= ct.panelVan - 0.5 / N) panel.push({ z, pts: gp, col: [1, 1, 1] });
    roof.push({ z, pts: rp, col: [1, 1, 1] });
    if (i === 0) capsF.push(...lp, ...rp.slice(1));
    if (i === N) capsR.push(...lp, ...rp.slice(1));
  }
  let pos: number[] = [], idx: number[] = [], col: number[] = [], uv: number[] = [];
  // the lower band runs centre-bottom -> shoulder; band() mirrors it
  band(lower, pos, idx, col, uv);
  // glass and roof bands are not centred: mirror them by hand
  const sideBand = (st: { z: number; pts: Pt[]; col: number[] }[], sign: number) => {
    const b0 = pos.length / 3; const n = st[0].pts.length;
    for (const s2 of st) for (const p of s2.pts) { pos.push(p[0] * sign, p[1], s2.z); col.push(s2.col[0], s2.col[1], s2.col[2], 1); uv.push(0, 0); }
    for (let i = 0; i < st.length - 1; i++) for (let k = 0; k < n - 1; k++) {
      const a = b0 + i * n + k, b = a + 1, c = a + n, d = c + 1;
      if (sign > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
  };
  if (panel.length > 1) { sideBand(panel, 1); sideBand(panel, -1); }
  // roof: centred band from roof edge to centre line, mirrored
  const roofC = roof.map((r) => ({ z: r.z, pts: r.pts.slice().reverse(), col: r.col }));
  const roofI0 = idx.length;
  band(roofC.map((r) => ({ ...r, pts: r.pts })), pos, idx, col, uv);
  // reversing the profile flips the winding: swap it back so roof and hood normals face up
  for (let i = roofI0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  // end caps (fan)
  const cap = (pts: Pt[], z: number, front: boolean) => {
    const full: Pt[] = [];
    for (const p of pts) full.push(p);
    for (let i = pts.length - 1; i >= 0; i--) full.push([-pts[i][0], pts[i][1]]);
    let cy = 0; for (const p of full) cy += p[1]; cy /= full.length;
    const c0 = pos.length / 3;
    pos.push(0, cy, z); col.push(1, 1, 1, 1); uv.push(0, 0);
    for (const p of full) { pos.push(p[0], p[1], z); col.push(1, 1, 1, 1); uv.push(0, 0); }
    for (let k = 0; k < full.length; k++) {
      const a = c0 + 1 + k, b = c0 + 1 + ((k + 1) % full.length);
      if (front) idx.push(c0, a, b); else idx.push(c0, b, a);
    }
  };
  cap(capsF, 0.5 * ct.L, true); cap(capsR, -0.5 * ct.L, false);
  const nrm: number[] = [];
  VertexData.ComputeNormals(pos, idx, nrm);
  const vd = new VertexData();
  vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.colors = col; vd.uvs = uv;
  const m = new Mesh(ct.name + 'Shell', scene);
  vd.applyToMesh(m);
  // the glasshouse is its own mesh so it keeps its material under instance paint colours
  pos = []; idx = []; col = []; uv = [];
  sideBand(glass, 1); sideBand(glass, -1);
  // windscreen and rear window: panes laid just proud of the painted skin, leaving pillars and a roof edge in body colour
  const skin = (t: number) => { const f = Math.min(N - 0.0001, t * N), i = Math.floor(f), k = f - i, a = roof[i], b = roof[i + 1]; return { z: a.z + (b.z - a.z) * k, pts: a.pts.map((p, j): Pt => [p[0] + (b.pts[j][0] - p[0]) * k, p[1] + (b.pts[j][1] - p[1]) * k]) }; };
  const pane = (t0: number, t1: number, dz: number) => {
    const ts = [t0]; for (let i = 0; i <= N; i++) if (i / N > t0 + 0.004 && i / N < t1 - 0.004) ts.push(i / N); ts.push(t1);
    const b0 = pos.length / 3;
    ts.forEach((t, r) => { const s = skin(t), x = s.pts[1][0] * (0.9 + 0.05 * (r / (ts.length - 1))); for (const [px, py] of [[-x, s.pts[1][1]], [-s.pts[2][0], s.pts[2][1]], [0, s.pts[3][1]], [s.pts[2][0], s.pts[2][1]], [x, s.pts[1][1]]]) { pos.push(px, py + 0.012, s.z + dz); uv.push(0, 0); } });
    for (let i = 0; i < ts.length - 1; i++) for (let k = 0; k < 4; k++) { const a = b0 + i * 5 + k, b = a + 1, c = a + 5, d = c + 1; idx.push(a, c, b, b, c, d); }
  };
  pane(ct.tA + 0.028, ct.tW - 0.016, 0.012);
  if (ct.panelVan === undefined) pane(ct.tR + 0.014, ct.tC - 0.022, -0.012);
  else for (const sx of [-1, 1]) { const b0 = pos.length / 3, zr = -ct.L / 2 - 0.012; for (const [x, y] of [[0.07, 1.16], [0.62, 1.16], [0.58, 1.66], [0.07, 1.66]]) { pos.push(sx * x, y, zr); uv.push(0, 0); } if (sx > 0) idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2); else idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3); }
  const gn: number[] = [];
  VertexData.ComputeNormals(pos, idx, gn);
  const gv = new VertexData();
  gv.positions = pos; gv.indices = idx; gv.normals = gn; gv.uvs = uv;
  const g = new Mesh(ct.name + 'Glass', scene);
  gv.applyToMesh(g);
  return { shell: m, glass: g };
}

function buildType(ct: CarType, scene: Scene, mats: CarMats): Built {
  const hw = ct.W / 2;
  const { shell, glass } = buildBody(ct, scene);
  const parts: Mesh[] = [shell];
  // mirrors
  for (const sx of [-1, 1]) {
    const mir = MeshBuilder.CreateBox('mir', { width: 0.2, height: 0.12, depth: 0.08 }, scene);
    mir.position.set(sx * (hw * 0.95 + 0.08), ct.belt + 0.04, (0.5 - ct.tA - 0.03) * ct.L);
    const c: number[] = []; for (let v = 0; v < mir.getTotalVertices(); v++) c.push(1, 1, 1, 1);
    mir.setVerticesData(VertexBuffer.ColorKind, c);
    parts.push(mir);
  }
  // wheel-arch lips, bumpers and a crease along the doors, all in body colour
  const paintBox = (w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) => { const m = MeshBuilder.CreateBox('p', { width: w, height: h, depth: d }, scene); m.rotation.z = rz; m.position.set(x, y, z); m.setVerticesData(VertexBuffer.ColorKind, new Array(m.getTotalVertices() * 4).fill(1)); parts.push(m); };
  for (const sx of [-1, 1]) {
    for (const t of ct.wheelT) { const a = MeshBuilder.CreateTorus('arch', { diameter: ct.wheelR * 2.32, thickness: 0.07, tessellation: 14 }, scene); a.rotation.z = Math.PI / 2; a.position.set(sx * (hw - 0.012), ct.wheelR, (0.5 - t) * ct.L); a.bakeCurrentTransformIntoVertices(); const ap = a.getVerticesData(VertexBuffer.PositionKind)!, ai = a.getIndices()!, keep: number[] = []; for (let i = 0; i < ai.length; i += 3) if ([0, 1, 2].every((k) => ap[ai[i + k] * 3 + 1] > ct.wheelR * 0.95)) keep.push(ai[i], ai[i + 1], ai[i + 2]); a.setIndices(keep); a.setVerticesData(VertexBuffer.ColorKind, new Array(a.getTotalVertices() * 4).fill(1)); parts.push(a); }
    // door pillar over the side glass
    if (ct.panelVan === undefined) { const h = ct.roof - ct.belt, x0 = hw * 0.94, x1 = hw * 0.76, tB = (ct.tW + ct.tR) / 2; for (const t of ct.tR - ct.tW > 0.34 ? [tB - 0.02, ct.tR - 0.08] : [tB]) paintBox(0.02, Math.hypot(h, x0 - x1) * 0.98, 0.075, sx * ((x0 + x1) / 2 + 0.014), ct.belt + h / 2 - 0.01, (0.5 - t) * ct.L, sx * Math.atan2(x0 - x1, h)); }
  }
  const body = Mesh.MergeMeshes(parts, true, true)!;
  body.name = ct.name + 'Body';
  // tyres, rims and arch shadows
  const dark: Mesh[] = [], rims: Mesh[] = [];
  for (const t of ct.wheelT) for (const sx of [-1, 1]) {
    const z = (0.5 - t) * ct.L;
    const tyre = MeshBuilder.CreateCylinder('tyre', { diameter: ct.wheelR * 2, height: 0.22, tessellation: 26 }, scene);
    tyre.rotation.z = Math.PI / 2; tyre.position.set(sx * (hw - 0.09), ct.wheelR, z);
    dark.push(tyre);
    const rim = MeshBuilder.CreateCylinder('rim', { diameter: ct.wheelR * 1.25, height: 0.02, tessellation: 18 }, scene);
    rim.rotation.z = Math.PI / 2; rim.position.set(sx * (hw + 0.018), ct.wheelR, z);
    rims.push(rim);
    // five spokes: dark cut-outs between them, and a hub
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2, c = MeshBuilder.CreateCylinder('cut', { diameter: ct.wheelR * 0.36, height: 0.012, tessellation: 10 }, scene); c.rotation.z = Math.PI / 2; c.position.set(sx * (hw + 0.026), ct.wheelR + Math.cos(a) * ct.wheelR * 0.36, z + Math.sin(a) * ct.wheelR * 0.36); dark.push(c); }
  }
  // grille and lower bumper trim
  const grille = MeshBuilder.CreateBox('grille', { width: ct.W * 0.42, height: 0.12, depth: 0.03 }, scene);
  grille.position.set(0, interp(ct.top, 0) - 0.17, ct.L / 2 - 0.005);
  dark.push(grille);
  const trim = (w: number, h: number, d: number, x: number, y: number, z: number, to = dark) => { const m = MeshBuilder.CreateBox('trim', { width: w, height: h, depth: d }, scene); m.position.set(x, y, z); to.push(m); };
  const low = interp(ct.bottom, 0.5), seams = ct.panelVan === undefined ? [ct.tA + 0.035, (ct.tW + ct.tR) / 2, ct.tR + 0.01] : [ct.tA + 0.04, ct.panelVan];
  for (const sx of [-1, 1]) {
    for (const t of seams) trim(0.012, ct.belt - low - 0.24, 0.014, sx * (hw + 0.001), (ct.belt + low) / 2 + 0.02, (0.5 - t) * ct.L);   // door gaps
    trim(0.03, 0.09, ct.L * (ct.wheelT[1] - ct.wheelT[0]) - ct.wheelR * 2.3, sx * (hw + 0.004), low + 0.1, (0.5 - (ct.wheelT[0] + ct.wheelT[1]) / 2) * ct.L); // sill
    for (const t of ct.wheelT) { const w = MeshBuilder.CreateCylinder('well', { diameter: ct.wheelR * 2.26, height: 0.04, tessellation: 24 }, scene); w.rotation.z = Math.PI / 2; w.position.set(sx * (hw - 0.016), ct.wheelR, (0.5 - t) * ct.L); dark.push(w); }
    for (const t of seams.slice(1)) trim(0.03, 0.028, 0.16, sx * (hw + 0.012), ct.belt - 0.14, (0.5 - t) * ct.L + 0.16, rims); // handles
  }
  for (const f of [1, -1]) { trim(ct.W * 0.8, 0.13, 0.05, 0, interp(ct.bottom, f > 0 ? 0 : 1) + 0.09, f * (ct.L / 2 + 0.006)); trim(0.5, 0.11, 0.02, 0, interp(ct.top, f > 0 ? 0 : 1) - (f > 0 ? 0.32 : 0.24), f * (ct.L / 2 + 0.018), rims); }
  const darkM = Mesh.MergeMeshes(dark, true, true)!;
  const rimM = Mesh.MergeMeshes(rims, true, true)!;
  // lights
  const lights = (front: boolean) => {
    const ls: Mesh[] = [];
    const t = front ? 0 : 1;
    const y = interp(ct.top, t) - 0.07;
    for (const sx of [-1, 1]) {
      const l = MeshBuilder.CreateBox('lamp', { width: front ? 0.3 : 0.26, height: 0.07, depth: 0.03 }, scene);
      l.position.set(sx * hw * interp(ct.width, t) * 0.62, y, (0.5 - t) * ct.L + (front ? 0.005 : -0.005));
      ls.push(l);
    }
    return Mesh.MergeMeshes(ls, true, true)!;
  };
  const head = lights(true), tail = lights(false);
  body.material = mats.paint; glass.material = mats.glass; darkM.material = mats.rubber; rimM.material = mats.alloy;
  head.material = mats.head; tail.material = mats.tail;
  body.registerInstancedBuffer(VertexBuffer.ColorKind, 4);
  body.instancedBuffers.color = new Color4(1, 1, 1, 1);
  const out = { body, glass, dark: darkM, rims: rimM, head, tail, ct };
  for (const m of [body, glass, darkM, rimM, head, tail]) { m.isPickable = false; m.setEnabled(false); }
  return out;
}

interface CarMats { paint: PBRMaterial; glass: PBRMaterial; rubber: PBRMaterial; alloy: PBRMaterial; head: PBRMaterial; tail: PBRMaterial }

export class CarPark {
  private built: Built[] = [];
  private nodes: TransformNode[] = [];
  constructor(private scene: Scene, private shadow?: ShadowGenerator) {
    const s = scene;
    const pbr = (name: string, c: Color3, rough: number, metal: number, extra?: (m: PBRMaterial) => void) => {
      const m = new PBRMaterial(name, s); m.albedoColor = c; m.roughness = rough; m.metallic = metal; extra?.(m); return m;
    };
    const mats: CarMats = {
      paint: pbr('carPaint', new Color3(1, 1, 1), 0.42, 0, (m) => { m.clearCoat.isEnabled = true; m.clearCoat.intensity = 0.35; m.clearCoat.roughness = 0.05; m.environmentIntensity = 0.9; m.backFaceCulling = false; }),
      glass: pbr('carGlass', new Color3(0.035, 0.05, 0.062), 0.1, 0, (m) => { m.environmentIntensity = 1.4; m.backFaceCulling = false; }),
      rubber: pbr('carRubber', new Color3(0.09, 0.09, 0.1), 0.85, 0),
      alloy: pbr('carAlloy', new Color3(0.72, 0.73, 0.75), 0.4, 0),
      head: pbr('carHead', new Color3(0.9, 0.9, 0.88), 0.15, 0.2, (m) => { m.emissiveColor = new Color3(0.25, 0.25, 0.23); }),
      tail: pbr('carTail', new Color3(0.55, 0.04, 0.04), 0.2, 0.1, (m) => { m.emissiveColor = new Color3(0.25, 0.01, 0.01); }),
    };
    // the paint colour comes from the per-instance colour buffer
    mats.paint.albedoColor = new Color3(1, 1, 1);
    finishOf(mats.paint, { coat: 1, snow: 0.8 }); finishOf(mats.glass, { coat: 1 }); finishOf(mats.alloy, { polish: 0.4 });
    this.lamps = [mats.head, mats.tail];
    this.built = TYPES.map((t) => buildType(t, s, mats));
  }

  /** the car added most recently, for anything that wants to drive it */
  last: TransformNode | null = null;
  clear() { for (const n of this.nodes) n.dispose(); this.nodes = []; }

  private lamps: PBRMaterial[] = [];
  setNight(k: number) { this.lamps[0].emissiveColor.set(0.25 + 1.6 * k, 0.25 + 1.45 * k, 0.23 + 1.1 * k); this.lamps[1].emissiveColor.set(0.25 + 0.9 * k, 0.01, 0.01); }
  /** ground level the cars stand on */
  y = 0;

  /** Place a car centred at (x, z), facing yaw (radians). seed picks type and paint. */
  add(x: number, z: number, yaw: number, seed: number) {
    const r = new RNG(seed * 7 + 3);
    const b = this.built[r.weighted([0, 1, 2, 3], [4, 3, 3, 1])];
    const node = new TransformNode('car', this.scene);
    node.position.set(x, this.y, z); node.rotation.y = yaw;
    const col = Color3.FromHexString(r.pick(PAINTS)).toLinearSpace();
    for (const src of [b.body, b.glass, b.dark, b.rims, b.head, b.tail]) {
      const inst = src.createInstance('ci');
      inst.parent = node; inst.isPickable = false;
      if (src === b.body) { inst.instancedBuffers.color = new Color4(col.r, col.g, col.b, 1); this.shadow?.addShadowCaster(inst); }
    }
    this.nodes.push(node); this.last = node;
    return b.ct.L;
  }
}
