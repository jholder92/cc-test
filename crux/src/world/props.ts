// Procedural furniture and fixtures. Each object type is modelled once from
// coloured primitives merged into a single vertex-coloured mesh, then drawn
// with instances, so even large gyms stay cheap to render.
import { Curve3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, StandardMaterial, Color3, Scene, VertexBuffer, VertexData, Vector3, type InstancedMesh, type ShadowGenerator } from '@babylonjs/core';
import { finishOf } from '../engine/gi';
import { fitting } from './clutter';
import { extraModel, extraParts, type Moving } from './extraProps';
import type { MatLib } from '../engine/materials';
import { OBJ_BY_ID, onShelf } from '../content/objects';
import { easeOutBack, smooth } from '../util/math';
import type { PlacedObject } from '../sim/types';
import { BRAND_BY_ID } from '../content/brands';
import { drawLogo } from './logos';
import { localToWorldXZ, rotYaw } from '../climbing/wallGeometry';

export type C = [number, number, number];
const WOOD: C = [0.8, 0.62, 0.42], WOOD_D: C = [0.62, 0.45, 0.31], OAK: C = [0.55, 0.4, 0.28], BEAM: C = [0.54, 0.41, 0.305], STEEL: C = [0.29, 0.32, 0.36], STEEL_L: C = [0.62, 0.64, 0.67], WHITE: C = [0.92, 0.92, 0.9];
const BRAND: C = [0.94, 0.45, 0.2], BLACK: C = [0.07, 0.07, 0.08], GLASS: C = [0.55, 0.7, 0.78], GREEN: C = [0.3, 0.52, 0.24], TEAL: C = [0.17, 0.44, 0.45];
const FABRIC: C = [0.28, 0.33, 0.42], FABRIC_W: C = [0.62, 0.38, 0.26], CHROME: C = [0.74, 0.74, 0.73], TILE: C = [0.86, 0.88, 0.88];

/** A box with its edges eased, so every worktop, frame and cushion catches a line of light. */
export function softBox(scene: Scene, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, ease?: number) {
  const lo = [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], hi = [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)];
  const least = Math.min(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), e = ease ?? (least < 0.012 ? 0 : Math.min(0.011, least * 0.2));
  const p: number[] = [], n: number[] = [], uv: number[] = [], ix: number[] = [];
  const poly = (pts: number[][], nx: number, ny: number, nz: number, uvs: number[][]) => {
    const k = p.length / 3, l = Math.hypot(nx, ny, nz);
    // keep the winding facing out
    const a = pts[0], b = pts[1], d = pts[2], cx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), cy = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), cz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
    const flip = cx * nx + cy * ny + cz * nz > 0;
    pts.forEach((q, i) => { p.push(q[0], q[1], q[2]); n.push(nx / l, ny / l, nz / l); uv.push(uvs[i][0], uvs[i][1]); });
    for (let i = 1; i < pts.length - 1; i++) flip ? ix.push(k, k + i + 1, k + i) : ix.push(k, k + i, k + i + 1);
  };
  const at = (ax: number, s: number, inset: number) => (s > 0 ? hi[ax] - inset : lo[ax] + inset);
  const Q = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (let ax = 0; ax < 3; ax++) {
    const u = (ax + 1) % 3, w = (ax + 2) % 3;
    for (const s of [-1, 1]) {
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const q = [0, 0, 0]; q[ax] = at(ax, s, 0); q[u] = at(u, a, e); q[w] = at(w, b, e); return q; });
      const N = [0, 0, 0]; N[ax] = s;
      poly(pts, N[0], N[1], N[2], Q);
    }
    if (!e) continue;
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const mk = (end: number, flat: boolean) => { const q = [0, 0, 0]; q[ax] = at(ax, end, e); q[u] = at(u, a, flat ? 0 : e); q[w] = at(w, b, flat ? e : 0); return q; };
      const N = [0, 0, 0]; N[u] = a; N[w] = b;
      poly([mk(-1, true), mk(1, true), mk(1, false), mk(-1, false)], N[0], N[1], N[2], Q);
    }
  }
  if (e) for (const a of [-1, 1]) for (const b of [-1, 1]) for (const d of [-1, 1]) poly([[at(0, a, 0), at(1, b, e), at(2, d, e)], [at(0, a, e), at(1, b, 0), at(2, d, e)], [at(0, a, e), at(1, b, e), at(2, d, 0)]], a, b, d, [[0, 0], [0.02, 0], [0, 0.02]]);
  const m = new Mesh('p', scene), v = new VertexData();
  v.positions = p; v.normals = n; v.uvs = uv; v.indices = ix; v.applyToMesh(m);
  return m;
}

export class PB {
  parts: Mesh[] = [];
  constructor(readonly scene: Scene) {}
  col(m: Mesh, c: C, a = 1) {
    const n = m.getTotalVertices();
    const cols = new Float32Array(n * 4);
    const pos=m.getVerticesData('position')!;
    const color=Color3.FromArray(c).toLinearSpace();
    for (let i=0;i<n;i++) {
      const shade=1-0.24*Math.exp(-Math.max(0,pos[3*i+1])*6);
      cols.set([color.r*shade,color.g*shade,color.b*shade,a],4*i);
    }
    m.setVerticesData(VertexBuffer.ColorKind, cols);
    // only timber shows the grain; fabric, metal and ceramics sit on one plain texel
    const timber = c[0] > c[1] && c[1] > c[2] && c[0] - c[2] > 0.15 && c[0] - c[2] < 0.46 && c[1] / c[0] > 0.68 && c[1] / c[0] < 0.89;
    // (spread a hair's breadth, because a surface with no texture direction at all lights as speckle)
    if (!timber) {
      const nm = m.getVerticesData('normal')!, uv = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2], ax = Math.abs(nm[3 * i]), ay = Math.abs(nm[3 * i + 1]), az = Math.abs(nm[3 * i + 2]);
        uv[2 * i] = 0.37 + 0.0002 * (ax > ay && ax > az ? z : x); uv[2 * i + 1] = 0.37 + 0.0002 * (ay >= ax && ay >= az ? z : y);
      }
      m.setVerticesData(VertexBuffer.UVKind, uv);
    }
    this.parts.push(m);
    return m;
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: C) {
    return this.col(softBox(this.scene, x0, y0, z0, x1, y1, z1), c);
  }
  /** upholstery: a box gone soft. `sq` runs from 1 (a ball) towards 0 (a brick). */
  pillow(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: C, sq = 0.32) {
    const U = 28, V = 14, p: number[] = [], nn: number[] = [], ix: number[] = [], uv: number[] = [];
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, a = (x1 - x0) / 2, b = (y1 - y0) / 2, d = (z1 - z0) / 2, w = (t: number, e: number) => Math.sign(t) * Math.pow(Math.abs(t), e);
    for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
      const v = -Math.PI / 2 + (Math.PI * j) / V, u = (Math.PI * 2 * i) / U, cv = Math.cos(v), sv = Math.sin(v), cu = Math.cos(u), su = Math.sin(u);
      p.push(cx + a * w(cv, sq) * w(cu, sq), cy + b * w(sv, sq), cz + d * w(cv, sq) * w(su, sq));
      const n = [w(cv, 2 - sq) * w(cu, 2 - sq) / a, w(sv, 2 - sq) / b, w(cv, 2 - sq) * w(su, 2 - sq) / d], l = Math.hypot(n[0], n[1], n[2]) || 1;
      nn.push(n[0] / l, n[1] / l, n[2] / l); uv.push(0, 0);
    }
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const k = j * (U + 1) + i, q = k + U + 1; ix.push(k, k + 1, q, k + 1, q + 1, q); }
    const m = new Mesh('p', this.scene), vd = new VertexData();
    vd.positions = p; vd.normals = nn; vd.indices = ix; vd.uvs = uv; vd.applyToMesh(m);
    return this.col(m, c);
  }
  /** a floor mat with some body to it: bound edge, rounded corners, a line of stitching */
  mat(x0: number, z0: number, x1: number, z1: number, h: number, c: C, edge: C = [c[0] * 0.72, c[1] * 0.72, c[2] * 0.72], y = 0) {
    const r = 0.07, ring = (k: number): [number, number][] => { const o: [number, number][] = []; for (const [x, z, a] of [[x1 - r, z1 - r, 0], [x0 + r, z1 - r, 1], [x0 + r, z0 + r, 2], [x1 - r, z0 + r, 3]]) for (let i = 0; i <= 4; i++) { const t = (a + i / 4) * Math.PI / 2; o.push([x + Math.cos(t) * (r - k), z + Math.sin(t) * (r - k)]); } return o; };
    this.prism(ring(0), y, y + h * 0.82, edge); this.prism(ring(0.012), y + h * 0.82, y + h * 0.95, edge); this.prism(ring(0.035), y + h * 0.95, y + h, c);
  }
  cyl(cx: number, cz: number, y0: number, y1: number, r: number, c: C, tess = 14, rTop?: number) {
    const m = MeshBuilder.CreateCylinder('p', { height: y1 - y0, diameterBottom: r * 2, diameterTop: (rTop ?? r) * 2, tessellation: tess }, this.scene);
    m.position.set(cx, (y0 + y1) / 2, cz);
    m.bakeCurrentTransformIntoVertices();
    return this.col(m, c);
  }
  /** horizontal cylinder along x */
  bar(x0: number, x1: number, y: number, z: number, r: number, c: C, tess = 10) {
    const m = MeshBuilder.CreateCylinder('p', { height: Math.abs(x1 - x0), diameter: r * 2, tessellation: tess }, this.scene);
    m.rotation.z = Math.PI / 2;
    m.position.set((x0 + x1) / 2, y, z);
    m.bakeCurrentTransformIntoVertices();
    return this.col(m, c);
  }
  /** cylinder lying along z, centred on (x, y, z) */
  spin(x: number, y: number, z: number, r: number, len: number, c: C, tess = 12) {
    const m = MeshBuilder.CreateCylinder('p', { height: len, diameter: r * 2, tessellation: tess }, this.scene);
    m.rotation.x = Math.PI / 2; m.position.set(x, y, z); m.bakeCurrentTransformIntoVertices();
    return this.col(m, c);
  }
  sphere(x: number, y: number, z: number, r: number, c: C, sy = 1, seg = 8) {
    const m = MeshBuilder.CreateSphere('p', { diameter: r * 2, segments: seg }, this.scene);
    m.scaling.y = sy;
    m.position.set(x, y, z);
    m.bakeCurrentTransformIntoVertices();
    return this.col(m, c);
  }
  torus(x: number, y: number, z: number, d: number, t: number, c: C) {
    const m = MeshBuilder.CreateTorus('p', { diameter: d, thickness: t, tessellation: 16 }, this.scene);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    m.bakeCurrentTransformIntoVertices();
    return this.col(m, c);
  }
  oval(x:number,y:number,z:number,w:number,h:number,d:number,color:C,tilt=0,yaw=0) {
    const m=MeshBuilder.CreateSphere('detail',{segments:5,diameterX:w,diameterY:h,diameterZ:d},this.scene);
    m.position.set(x,y,z); m.rotation.set(tilt,yaw,0); m.bakeCurrentTransformIntoVertices();
    this.col(m,color);
  }
  /** vertical extrusion of a convex outline (x,z) */
  prism(pts: [number, number][], y0: number, y1: number, c: C) {
    const p: number[] = [], n: number[] = [], ix: number[] = [], uv: number[] = [];
    let area = 0;
    pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; });
    const o = area > 0 ? pts.slice().reverse() : pts;
    const quad = (q: number[][], nx: number, ny: number, nz: number) => { const k = p.length / 3; for (const v of q) { p.push(...v); n.push(nx, ny, nz); uv.push(v[0] / 3, (v[1] + v[2]) / 2); } for (let j = 1; j < q.length - 1; j++) ix.push(k, k + j, k + j + 1); };
    o.forEach((a, i) => { const b = o[(i + 1) % o.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); quad([[a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], [b[0], y0, b[1]]], -(b[1] - a[1]) / l, 0, (b[0] - a[0]) / l); });
    // caps are fanned, so keep outlines close to convex
    quad(o.map((a) => [a[0], y1, a[1]]).reverse(), 0, 1, 0);
    const m = new Mesh('p', this.scene), d = new VertexData();
    d.positions = p; d.normals = n; d.indices = ix; d.uvs = uv; d.applyToMesh(m);
    return this.col(m, c);
  }
  strut(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, w: number, c: C) {
    const l = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    const m = MeshBuilder.CreateBox('p', { width: w, depth: w, height: l }, this.scene);
    m.rotation.set(Math.acos((y1 - y0) / l), Math.atan2(x1 - x0, z1 - z0), 0);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.bakeCurrentTransformIntoVertices();
    return this.col(m, c);
  }
  /** hanging loop in the y-z plane */
  ring(x: number, y: number, z: number, rz: number, ry: number, t: number, c: C) {
    const m = MeshBuilder.CreateTorus('p', { diameter: 1, thickness: 0.2, tessellation: 12 }, this.scene);
    m.scaling.set(ry * 2, t * 5, rz * 2); m.rotation.z = Math.PI / 2; m.position.set(x, y, z);
    m.bakeCurrentTransformIntoVertices();
    return this.col(m, c);
  }
  /** coil lying flat */
  flat(x: number, y: number, z: number, d: number, t: number, c: C) {
    const m = MeshBuilder.CreateTorus('p', { diameter: d, thickness: t, tessellation: 18 }, this.scene);
    m.position.set(x, y, z); m.bakeCurrentTransformIntoVertices();
    return this.col(m, c);
  }
  kettlebell(x: number, z: number, r: number, y = 0) {
    const c: C = [0.23, 0.25, 0.29];
    this.sphere(x, y + r * 0.95, z, r, c, 1, 10);
    const m = MeshBuilder.CreateTorus('p', { diameter: r * 1.35, thickness: r * 0.32, tessellation: 12 }, this.scene);
    m.rotation.x = Math.PI / 2; m.position.set(x, y + r * 2.05, z); m.bakeCurrentTransformIntoVertices();
    this.col(m, c);
  }
  /** broad arching leaf from a base point: yaw, lean from vertical, length, width */
  leaf(x: number, y: number, z: number, yaw: number, lean: number, len: number, w: number, c: C) {
    const p: number[] = [], ix: number[] = [], uv: number[] = [], n: number[] = [];
    const N = 7, sy = Math.sin(yaw), cy = Math.cos(yaw);
    let px = 0, py = 0;
    for (let i = 0; i <= N; i++) {
      const t = i / N, a = lean * (0.35 + 1.1 * t), hw = w * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + 0.94 * Math.pow(t, 0.8))), 0.75) * (t < 0.15 ? 0.3 : 1);
      for (const s of [-1, 0, 1]) { p.push(x + sy * px + cy * s * hw, y + py + Math.abs(s) * hw * 0.35, z + cy * px - sy * s * hw); uv.push(0, 0); }
      px += (Math.sin(a) * len) / N; py += (Math.cos(a) * len) / N;
    }
    for (let i = 0; i < N; i++) for (const s of [0, 1]) { const a = i * 3 + s, b = a + 1, d = a + 3, e = a + 4; ix.push(a, d, b, b, d, e, a, b, d, b, e, d); }
    VertexData.ComputeNormals(p, ix.filter((_, i) => i % 12 >= 6), n);
    const m = new Mesh('p', this.scene), v = new VertexData();
    v.positions = p; v.indices = ix; v.normals = n; v.uvs = uv; v.applyToMesh(m);
    return this.col(m, c);
  }
  chair(x: number, z: number, yaw: number, seatH = 0.46, c: C = STEEL, seat: C = WOOD) {
    // simple chair facing yaw (0 = +z), positioned around (x,z)
    const s = new PB(this.scene);
    s.box(-0.22, seatH - 0.04, -0.22, 0.22, seatH, 0.2, seat);
    s.box(-0.22, seatH, -0.24, 0.22, seatH + 0.42, -0.2, seat);
    for (const [lx, lz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.17], [0.19, 0.17]]) s.cyl(lx, lz, 0, seatH - 0.04, 0.016, c, 6);
    for (const m of s.parts) {
      m.rotation.y = yaw; m.position.set(x, 0, z);
      m.bakeCurrentTransformIntoVertices();
      this.parts.push(m);
    }
  }
  /** One slouched sack: a smooth pear with a dip pressed into the front for sitting. */
  beanbag(x: number, z: number, c: C) {
    const m = MeshBuilder.CreateLathe('p', { shape: [[0, 0], [0.36, 0.005], [0.44, 0.07], [0.465, 0.16], [0.44, 0.27], [0.385, 0.38], [0.32, 0.49], [0.245, 0.6], [0.16, 0.69], [0.07, 0.735], [0, 0.74]].map(([r, y]) => new Vector3(r, y, 0)), tessellation: 30, updatable: true, sideOrientation: Mesh.DOUBLESIDE }, this.scene);
    const p = m.getVerticesData('position')!;
    for (let i = 0; i < p.length; i += 3) {
      const a = Math.atan2(p[i], p[i + 2]), fold = 1 + 0.018 * Math.sin(a * 6) * Math.min(1, p[i + 1] * 4);
      const dip = 0.25 + Math.max(0, 0.06 - p[i + 2]) * 2.1;
      p[i] = x + p[i] * fold; p[i + 2] = p[i + 2] * fold;
      if (p[i + 1] > dip) p[i + 1] = dip + (p[i + 1] - dip) * 0.12;
      p[i + 2] = z + 0.05 + p[i + 2] - p[i + 1] * 0.16;
    }
    m.updateVerticesData('position', p); const n: number[] = []; VertexData.ComputeNormals(p, m.getIndices()!, n); m.updateVerticesData('normal', n);
    this.col(m, c);
  }
  /** thin rectangle facing +z, for print and screens */
  flatPanel(x: number, y: number, z: number, w: number, h: number, c: C) {
    const m = MeshBuilder.CreatePlane('p', { width: w, height: h, sideOrientation: Mesh.BACKSIDE }, this.scene);
    m.position.set(x + w / 2, y + h / 2, z); m.bakeCurrentTransformIntoVertices();
    return this.col(m, c);
  }
  build(name: string) {
    const m = Mesh.MergeMeshes(this.parts, true, true, undefined, false, false)!;
    m.name = name;
    return m;
  }
}

const dim = (c: C, k: number): C => [c[0] * k, c[1] * k, c[2] * k];
/** Rucksack standing upright: body, lid, front pocket, straps, buckles and a grab loop. */
function rucksack(pb: PB, x: number, y: number, z: number, k: number, c: C) {
  const d = dim(c, 0.72), l = dim(c, 1.12);
  pb.oval(x, y + 0.19 * k, z, 0.3 * k, 0.42 * k, 0.24 * k, c); pb.box(x - 0.125 * k, y, z - 0.09 * k, x + 0.125 * k, y + 0.33 * k, z + 0.09 * k, c);
  pb.oval(x, y + 0.35 * k, z + 0.01 * k, 0.27 * k, 0.12 * k, 0.24 * k, l, 0.12); pb.box(x - 0.095 * k, y + 0.03 * k, z + 0.08 * k, x + 0.095 * k, y + 0.19 * k, z + 0.145 * k, d);
  pb.box(x - 0.08 * k, y + 0.165 * k, z + 0.14 * k, x + 0.08 * k, y + 0.175 * k, z + 0.15 * k, [0.85, 0.85, 0.82]);
  for (const s of [-1, 1]) { pb.box(x + s * 0.07 * k - 0.009, y + 0.2 * k, z + 0.105 * k, x + s * 0.07 * k + 0.009, y + 0.36 * k, z + 0.125 * k, BLACK); pb.box(x + s * 0.07 * k - 0.016, y + 0.235 * k, z + 0.12 * k, x + s * 0.07 * k + 0.016, y + 0.262 * k, z + 0.136 * k, STEEL); pb.oval(x + s * 0.145 * k, y + 0.12 * k, z, 0.05 * k, 0.17 * k, 0.12 * k, d); }
  pb.ring(x, y + 0.41 * k, z - 0.05 * k, 0.03 * k, 0.035 * k, 0.01 * k, BLACK);
}
/** Climbing helmet: shell, vents, brim and chin strap. */
function helmetAt(pb: PB, x: number, y: number, z: number, c: C) {
  const m = MeshBuilder.CreateSphere('p', { diameterX: 0.27, diameterY: 0.3, diameterZ: 0.32, segments: 12, slice: 0.52 }, pb.scene); m.position.set(x, y + 0.02, z); m.bakeCurrentTransformIntoVertices(); pb.col(m, c);
  const r = MeshBuilder.CreateTorus('p', { diameter: 0.285, thickness: 0.022, tessellation: 22 }, pb.scene); r.scaling.z = 1.17; r.position.set(x, y + 0.022, z); r.bakeCurrentTransformIntoVertices(); pb.col(r, dim(c, 0.7));
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) pb.oval(x + s * 0.062, y + 0.135 - Math.abs(i - 1) * 0.016, z - 0.075 + i * 0.075, 0.026, 0.03, 0.058, [0.12, 0.13, 0.15], 0, s * 0.15);
  pb.oval(x, y + 0.03, z + 0.165, 0.18, 0.02, 0.07, dim(c, 0.85));
}
/** Pinned paper facing +z: a heading, lines of text or a picture, and a pin. */
function sheet(pb: PB, x: number, y: number, z: number, w: number, h: number, c: C, kind: number) {
  const ink: C = [0.3, 0.33, 0.38], hue = [BRAND, TEAL, [0.8, 0.6, 0.2] as C][kind % 3];
  pb.flatPanel(x, y, z, w, h, c);
  if (kind % 2) { pb.flatPanel(x + w * 0.1, y + h * 0.42, z + 0.003, w * 0.8, h * 0.48, hue); pb.flatPanel(x + w * 0.2, y + h * 0.42, z + 0.005, w * 0.32, h * 0.26, dim(hue, 0.65)); }
  else pb.flatPanel(x + w * 0.1, y + h * 0.78, z + 0.003, w * 0.66, h * 0.11, hue);
  for (let i = 0, n = kind % 2 ? 3 : 6; i < n; i++) pb.flatPanel(x + w * 0.1, y + h * (0.08 + i * 0.105), z + 0.003, w * (i % 3 === 0 ? 0.5 : 0.8), h * 0.035, ink);
  pb.sphere(x + w / 2, y + h - 0.018, z + 0.008, 0.012, [0.85, 0.25, 0.2], 1, 4);
}
/** Slatted timber bench on a pair of splayed trestles, with a shoe shelf underneath. */
function slatBench(pb: PB, x0: number, x1: number, zc: number, d: number, h: number) {
  const n = Math.round(d / 0.115), p = d / n;
  for (let i = 0; i < n; i++) pb.box(x0, h - 0.042, zc - d / 2 + i * p, x1, h, zc - d / 2 + (i + 1) * p - 0.012, WOOD);
  for (const x of [x0 + 0.16, x1 - 0.22]) {
    pb.box(x, h - 0.1, zc - d / 2 + 0.03, x + 0.06, h - 0.042, zc + d / 2 - 0.03, WOOD_D); pb.box(x + 0.005, 0.11, zc - d / 2 + 0.05, x + 0.055, 0.15, zc + d / 2 - 0.05, WOOD_D);
    for (const s of [-1, 1]) { pb.box(x, 0, zc + s * (d / 2 - 0.07) - 0.03, x + 0.06, h - 0.1, zc + s * (d / 2 - 0.07) + 0.03, WOOD_D); pb.cyl(x + 0.03, zc + s * (d / 2 - 0.07), 0, 0.012, 0.034, BLACK, 8); }
  }
  for (const s of [-1, 0, 1]) pb.box(x0 + 0.12, 0.15, zc + s * d * 0.23 - 0.03, x1 - 0.12, 0.172, zc + s * d * 0.23 + 0.03, WOOD);
  for (const x of [x0 + 0.19, x1 - 0.19]) for (let i = 0; i < n; i++) pb.cyl(x, zc - d / 2 + (i + 0.5) * p - 0.006, h - 0.002, h + 0.002, 0.009, STEEL, 8);
}

/** Flat-woven rug with a border and stripes. */
export function rugAt(pb: PB, x0: number, z0: number, x1: number, z1: number, seed = 0) {
  const A: C = seed % 2 ? [0.27, 0.42, 0.46] : [0.78, 0.45, 0.31], K: C = [0.92, 0.86, 0.75];
  pb.box(x0, 0, z0, x1, 0.016, z1, K); pb.box(x0 + 0.07, 0.016, z0 + 0.07, x1 - 0.07, 0.019, z1 - 0.07, A);
  const n = 7, w = (x1 - x0 - 0.3) / n; for (let i = 0; i < n; i++) if (i !== 3) pb.box(x0 + 0.15 + i * w + w * 0.3, 0.019, z0 + 0.15, x0 + 0.15 + i * w + w * 0.52, 0.021, z1 - 0.15, K);
  pb.box(x0 + 0.15, 0.021, (z0 + z1) / 2 - 0.05, x1 - 0.15, 0.022, (z0 + z1) / 2 + 0.05, [0.24, 0.3, 0.36]);
}
/** Fiddle-leaf fig in a basket. */
export function figAt(pb: PB, x: number, z: number, k = 1) {
  pb.cyl(x, z, 0, 0.36 * k, 0.2 * k, [0.72, 0.56, 0.38], 18, 0.25 * k); for (let i = 0; i < 5; i++) pb.flat(x, (0.05 + i * 0.075) * k, z, (0.405 + i * 0.022) * k, 0.024 * k, i % 2 ? [0.62, 0.46, 0.3] : [0.8, 0.65, 0.46]);
  pb.cyl(x, z, 0.33 * k, 0.345 * k, 0.225 * k, [0.22, 0.16, 0.11], 16);
  const tip = (a: number, r: number, y: number): [number, number, number] => [x + Math.cos(a) * r * k, y * k, z + Math.sin(a) * r * k];
  for (const [a, r, y] of [[0.4, 0.1, 1.55], [2.6, 0.2, 1.3], [4.6, 0.17, 1.42]]) { const t = tip(a, r, y); pb.strut(x, 0.3 * k, z, x + (t[0] - x) * 0.35, y * 0.55 * k, z + (t[2] - z) * 0.35, 0.034 * k, [0.42, 0.32, 0.23]); pb.strut(x + (t[0] - x) * 0.35, y * 0.55 * k, z + (t[2] - z) * 0.35, ...t, 0.026 * k, [0.42, 0.32, 0.23]);
    for (let i = 0; i < 9; i++) { const u = 0.5 + (i / 9) * 0.55; pb.leaf(x + (t[0] - x) * u, t[1] * (0.62 + u * 0.4), z + (t[2] - z) * u, a + i * 2.4, 0.95 - i * 0.06, (0.36 - i * 0.008) * k, 0.1 * k, i % 3 ? [0.24, 0.45, 0.2] : [0.35, 0.56, 0.27]); } }
}

function model(pb: PB, id: string) {
  const d = OBJ_BY_ID[id];
  const W = d.w, D = d.d;
  if (extraModel(pb, id)) return;
  switch (id) {
    case 'desk': {
      // canted timber counter: slatted front, pale top, monitor and card reader
      pb.prism([[0.45, 1.3], [0.45, 1.9], [W - 0.05, 1.9], [W - 0.05, 1.3]], 0, 1.0, WOOD_D);
      pb.prism([[0.05, 1.0], [0.45, 1.9], [0.95, 1.9], [0.6, 0.85]], 0, 0.999, WOOD_D);
      pb.prism([[0.5, 1.2], [0.5, 1.98], [W, 1.98], [W, 1.2]], 1.0, 1.07, [0.87, 0.74, 0.56]);
      pb.prism([[-0.03, 0.96], [0.4, 1.98], [1.1, 1.98], [0.68, 0.76]], 1.0, 1.069, [0.87, 0.74, 0.56]);
      for (let x = 0.55; x < W - 0.1; x += 0.2) pb.box(x, 0.05, 1.9, x + 0.012, 1.0, 1.906, OAK);
      pb.box(0.5, 0, 1.9, W - 0.05, 0.09, 1.915, STEEL); pb.box(0.5, 0.955, 1.9, W - 0.05, 1.0, 1.94, OAK);
      pb.box(1.0, 1.24, 1.5, 1.62, 1.62, 1.54, [0.17, 0.19, 0.22]); { const f = new PB(pb.scene), W0: C = [0.93, 0.95, 0.96]; f.flatPanel(-0.29, 1.265, 0, 0.58, 0.33, [0.16, 0.3, 0.36]); f.flatPanel(-0.29, 1.265, 0.002, 0.12, 0.33, [0.11, 0.21, 0.26]); for (let i = 0; i < 6; i++) { f.flatPanel(-0.145, 1.29 + i * 0.045, 0.003, 0.41 - (i % 3) * 0.05, 0.028, i % 2 ? [0.24, 0.43, 0.49] : [0.29, 0.5, 0.55]); f.flatPanel(-0.27, 1.3 + i * 0.045, 0.004, 0.08, 0.012, W0); }
        for (const m of f.parts) { m.rotation.y = Math.PI; m.position.set(1.31, 0, 1.496); m.bakeCurrentTransformIntoVertices(); pb.parts.push(m); } }
      pb.box(1.015, 1.255, 1.539, 1.605, 1.605, 1.546, [0.8, 0.81, 0.8]); pb.prism([[1.25, 1.5462], [1.25, 1.548], [1.37, 1.548], [1.37, 1.5462]], 1.4, 1.46, BRAND);
      pb.box(1.08, 1.07, 1.24, 1.5, 1.085, 1.37, BLACK); for (let r = 0; r < 3; r++) pb.box(1.1, 1.085, 1.255 + r * 0.037, 1.48, 1.09, 1.283 + r * 0.037, STEEL); pb.oval(1.6, 1.08, 1.31, 0.06, 0.03, 0.1, BLACK);
      pb.box(2.05, 1.07, 1.75, 2.11, 1.2, 1.77, WHITE); pb.cyl(2.45, 1.75, 1.07, 1.17, 0.045, [0.35, 0.5, 0.48], 14); for (let i = 0; i < 4; i++) pb.strut(2.45 + (i - 1.5) * 0.012, 1.1, 1.75, 2.45 + (i - 1.5) * 0.04, 1.26, 1.75 + (i % 2) * 0.03, 0.008, [BRAND, TEAL, WHITE, [0.85, 0.7, 0.2] as C][i]);
 pb.box(1.27, 1.07, 1.46, 1.35, 1.3, 1.5, STEEL); pb.box(1.16, 1.07, 1.38, 1.46, 1.09, 1.58, STEEL);
      pb.box(2.15, 1.07, 1.62, 2.32, 1.12, 1.82, STEEL);
      pb.cyl(2.65, 1.45, 1.07, 1.19, 0.05, [0.62, 0.35, 0.22]);
      pb.box(1.75, 1.07, 1.5, 2.02, 1.085, 1.7, WHITE);
      break;
    }
    case 'kiosk': {
      pb.cyl(0.5, 0.5, 0, 0.035, 0.21, STEEL, 24); pb.cyl(0.5, 0.5, 0.035, 0.06, 0.12, STEEL, 20, 0.05); pb.cyl(0.5, 0.47, 0.05, 1.08, 0.028, STEEL, 14);
      const s = new PB(pb.scene), W0: C = [0.95, 0.97, 0.98];
      s.box(-0.24, 0, -0.02, 0.24, 0.37, 0.015, BLACK); s.flatPanel(-0.215, 0.025, 0.017, 0.43, 0.32, [0.13, 0.36, 0.42]); s.flatPanel(-0.215, 0.29, 0.019, 0.43, 0.055, [0.09, 0.25, 0.3]);
      s.flatPanel(-0.19, 0.31, 0.021, 0.12, 0.016, W0); for (let i = 0; i < 3; i++) { s.flatPanel(-0.19 + i * 0.13, 0.14, 0.02, 0.115, 0.12, [[0.92, 0.56, 0.24], [0.3, 0.68, 0.62], [0.86, 0.78, 0.55]][i] as C); s.flatPanel(-0.175 + i * 0.13, 0.155, 0.022, 0.085, 0.014, W0); }
      s.flatPanel(-0.19, 0.05, 0.02, 0.375, 0.06, W0); s.flatPanel(-0.07, 0.073, 0.022, 0.135, 0.016, [0.13, 0.36, 0.42]);
      for (const m of s.parts) { m.rotation.x = -0.28; m.position.set(0.5, 1.03, 0.5); m.bakeCurrentTransformIntoVertices(); pb.parts.push(m); }
      pb.box(0.42, 0.9, 0.49, 0.58, 0.98, 0.55, STEEL); pb.box(0.435, 0.945, 0.55, 0.565, 0.955, 0.552, [0.4, 0.8, 0.5]);
      break;
    }
    case 'shoe_rack': {
      const H = 2.0, R = 6, N = 6, w = (W - 0.08) / N;
      pb.box(0.02, 0, 0.08, W - 0.02, H, 0.11, OAK);
      for (let k = 0; k <= R; k++) pb.box(0.02, k * (H - 0.04) / R, 0.1, W - 0.02, k * (H - 0.04) / R + 0.04, 0.62, WOOD);
      for (let i = 0; i <= N; i++) pb.box(0.02 + i * w, 0, 0.1, 0.055 + i * w, H, 0.62, WOOD);
      const pick: C[] = [[0.62, 0.68, 0.74], [0.8, 0.8, 0.78], [0.35, 0.48, 0.66], [0.66, 0.34, 0.33], [0.74, 0.74, 0.76], [0.45, 0.47, 0.52]];
      for (let k = 0; k < R; k++) for (let i = 0; i < N; i++) {
        const x = 0.04 + (i + 0.5) * w, y = k * (H - 0.04) / R + 0.04, c = pick[(i * 5 + k * 3) % 6];
        for (const d of [-0.06, 0.06]) { pb.oval(x + d, y + 0.045, 0.42, 0.1, 0.05, 0.28, [0.3, 0.3, 0.32]); pb.oval(x + d, y + 0.075, 0.41, 0.094, 0.085, 0.25, c); pb.oval(x + d, y + 0.105, 0.33, 0.085, 0.1, 0.12, dim(c, 0.82)); pb.strut(x + d - 0.04, y + 0.112, 0.43, x + d + 0.04, y + 0.112, 0.43, 0.024, [0.2, 0.21, 0.24]); }
      }
      for (let i = 0; i < 5; i++) pb.oval(0.3 + Math.sin(i * 2.5) * 0.05, H + 0.13, 0.35 + Math.cos(i * 2.5) * 0.05, 0.1, 0.22, 0.1, GREEN, 0.4, i * 1.3);
      pb.cyl(0.3, 0.35, H, H + 0.08, 0.07, WHITE);
      break;
    }
    case 'plant':
      pb.cyl(0.5, 0.5, 0, 0.4, 0.17, [0.71, 0.42, 0.3], 16, 0.23);
      pb.cyl(0.5, 0.5, 0.36, 0.43, 0.245, [0.74, 0.45, 0.33], 16);
      pb.cyl(0.5, 0.5, 0.43, 0.435, 0.21, [0.25, 0.18, 0.12]);
      for (let i = 0; i < 15; i++) {
        const t = i / 15, a = i * 2.4, lean = 0.95 - 0.72 * t, len = 0.62 + 0.42 * t;
        pb.leaf(0.5, 0.42, 0.5, a, lean, len, 0.13 + 0.05 * Math.sin(i * 3), i % 3 ? [0.36, 0.6, 0.27] : [0.48, 0.7, 0.33]);
      }
      break;
    case 'mural': {
      pb.box(0.05, 0.3, 0.05, W - 0.05, 2.9, 0.12, [0.95, 0.9, 0.8]);
      const cols: C[] = [[0.18, 0.3, 0.45], [0.94, 0.45, 0.2], [0.95, 0.75, 0.25], [0.2, 0.55, 0.5]];
      for (let i = 0; i < 5; i++) {
        const x = 0.2 + i * 0.55;
        pb.box(x, 0.4, 0.12, x + 0.6, 0.6 + ((i * 37) % 7) * 0.28, 0.14, cols[i % 4]);
      }
      pb.box(0.15, 2.3, 0.12, W - 0.15, 2.45, 0.14, BLACK);
      break;
    }
    case 'trophy':
      pb.box(0.05, 0, 0.1, W - 0.05, 0.8, 0.6, WOOD_D);
      pb.box(0.05, 0.8, 0.1, W - 0.05, 1.9, 0.6, GLASS);
      for (let i = 0; i < 4; i++) { pb.cyl(0.35 + i * 0.43, 0.35, 0.82, 1.0 + (i % 2) * 0.12, 0.06, [0.95, 0.75, 0.25], 10, 0.09); }
      pb.box(0.05, 1.9, 0.1, W - 0.05, 1.95, 0.6, WOOD_D);
      break;
    case 'bench': {
      slatBench(pb, 0.02, W - 0.02, 0.555, 0.67, 0.45);
      // a pair of street shoes left on the shelf
      for (const s of [0, 1]) { pb.oval(W * 0.42 + s * 0.13, 0.215, 0.57, 0.1, 0.085, 0.27, [0.86, 0.85, 0.8]); pb.oval(W * 0.42 + s * 0.13, 0.25, 0.51, 0.09, 0.09, 0.13, [0.24, 0.42, 0.5]); }
      break;
    }
    case 'lockers': {
      // open cubbies with rucksacks, helmet on top
      const H = 1.16, N = 5, w = (W - 0.08) / N;
      pb.box(0.02, 0, 0.12, W - 0.02, H, 0.15, OAK);
      for (let k = 0; k <= 2; k++) pb.box(0.02, k * (H - 0.045) / 2, 0.14, W - 0.02, k * (H - 0.045) / 2 + 0.045, 0.72, WOOD);
      for (let i = 0; i <= N; i++) pb.box(0.02 + i * w, 0, 0.14, 0.06 + i * w, H, 0.72, WOOD);
      const bag: C[] = [[0.7, 0.26, 0.2], [0.22, 0.46, 0.62], [0.32, 0.56, 0.32], [0.85, 0.66, 0.2], [0.25, 0.34, 0.45], [0.82, 0.45, 0.2], [0.3, 0.6, 0.62]];
      for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) {
        if ((i + k * 3) % 7 === 5) continue;
        const x = 0.04 + (i + 0.5) * w, y = k * (H - 0.045) / 2 + 0.045, c = bag[(i * 3 + k * 4) % 7];
        rucksack(pb, x, y, 0.46, 0.96, c);
      }
      helmetAt(pb, W * 0.72, H, 0.42, [0.25, 0.5, 0.72]); helmetAt(pb, W * 0.3, H, 0.44, [0.88, 0.52, 0.18]);
      pb.flat(W * 0.51, H + 0.03, 0.42, 0.24, 0.05, [0.3, 0.55, 0.5]); pb.flat(W * 0.51, H + 0.075, 0.42, 0.21, 0.05, [0.3, 0.55, 0.5]);
      break;
    }
    case 'shower':
      pb.box(0, 0, 0, 1, 0.04, 2, TILE);
      pb.box(0, 0, 0, 0.05, 2.1, 1.6, TILE); pb.box(0.95, 0, 0, 1, 2.1, 1.6, TILE); pb.box(0, 0, 0, 1, 2.1, 0.05, TILE);
      pb.box(0.05, 0.1, 1.55, 0.95, 2.0, 1.58, GLASS);
      pb.cyl(0.5, 0.25, 1.9, 1.95, 0.1, CHROME);
      break;
    case 'toilet':
      pb.box(0, 0.12, 0, 0.04, 2.0, 1.6, [0.75, 0.78, 0.8]); pb.box(0.96, 0.12, 0, 1, 2.0, 1.6, [0.75, 0.78, 0.8]);
      pb.box(0, 0.12, 0, 1, 2.0, 0.04, TILE);
      pb.box(0.04, 0.12, 1.56, 0.5, 2.0, 1.6, [0.68, 0.72, 0.76]); // half-open door
      pb.cyl(0.5, 0.35, 0, 0.42, 0.2, WHITE, 16); pb.box(0.3, 0.42, 0.05, 0.7, 0.8, 0.22, WHITE);
      break;
    case 'sink':
      pb.box(0.02, 0.78, 0.05, W - 0.02, 0.86, 0.6, [0.2, 0.22, 0.25]);
      pb.box(0.1, 0, 0.1, W - 0.1, 0.78, 0.5, WOOD_D);
      for (const x of [0.5, 1.5]) { pb.cyl(x, 0.32, 0.8, 0.87, 0.18, WHITE); pb.cyl(x, 0.1, 0.86, 1.05, 0.02, CHROME, 6); }
      pb.box(0.1, 1.15, 0.02, W - 0.1, 1.95, 0.05, [0.75, 0.82, 0.86]);
      break;
    case 'fountain': {
      // bottle filler: steel cabinet with a basin, a spout, a drip tray and a filter light
      pb.box(0.28, 0.04, 0.1, 0.72, 0.9, 0.48, STEEL_L); pb.box(0.3, 0, 0.13, 0.7, 0.04, 0.45, BLACK);
      for (let i = 0; i < 5; i++) pb.box(0.36, 0.14 + i * 0.035, 0.478, 0.64, 0.153 + i * 0.035, 0.484, STEEL);
      pb.box(0.24, 0.9, 0.1, 0.76, 0.985, 0.58, CHROME); pb.cyl(0.5, 0.37, 0.984, 0.99, 0.15, STEEL, 24); pb.cyl(0.5, 0.37, 0.988, 0.994, 0.022, BLACK, 12);
      pb.cyl(0.67, 0.34, 0.98, 1.05, 0.014, CHROME, 10); pb.strut(0.67, 1.05, 0.34, 0.6, 1.075, 0.36, 0.02, CHROME); pb.cyl(0.67, 0.5, 0.985, 1.0, 0.026, STEEL, 14);
      pb.box(0.33, 0.985, 0.1, 0.67, 1.5, 0.2, STEEL_L); pb.box(0.39, 1.05, 0.196, 0.61, 1.34, 0.206, STEEL); pb.box(0.47, 1.3, 0.2, 0.53, 1.335, 0.26, CHROME); pb.box(0.41, 1.045, 0.2, 0.59, 1.06, 0.29, STEEL);
      pb.flatPanel(0.4, 1.38, 0.203, 0.2, 0.08, [0.14, 0.3, 0.36]); pb.flatPanel(0.42, 1.4, 0.205, 0.09, 0.02, [0.55, 0.85, 0.9]); pb.sphere(0.575, 1.42, 0.203, 0.01, [0.4, 0.9, 0.5], 1, 5);
      pb.cyl(0.5, 0.27, 1.06, 1.24, 0.034, TEAL, 14); pb.cyl(0.5, 0.27, 1.24, 1.27, 0.022, BLACK, 12);
      break;
    }
    case 'cafe_counter': {
      pb.box(0.05, 0, 1.05, W - 0.05, 1.05, 1.9, [0.5,0.59,0.5]);
      pb.box(0.0, 1.05, 0.98, W, 1.12, 2.0, [0.87,0.74,0.56]);
      // Fluted island counter, espresso machine and grinder.
      for(let i=0;i<24;i++) {
        const x=0.07+i*(W-0.14)/24;
        pb.box(x,0.08,1.9,x+0.018,1.05,1.921,[0.42,0.5,0.42]);
      }
      pb.box(0.08,0.07,1.916,W-0.08,0.12,1.944,WOOD_D);
      pb.box(1.47,1.1,1.2,2.59,1.19,1.85,STEEL);
      pb.box(1.5,1.16,1.29,2.56,1.52,1.45,STEEL_L);
      pb.box(1.46,1.43,1.26,2.6,1.64,1.82,CHROME);
      pb.box(1.5,1.46,1.815,2.56,1.59,1.84,STEEL);
      for(const x of [1.74,2.33]){
        pb.cyl(x,1.68,1.38,1.43,0.087,STEEL);
        pb.bar(x-0.04,x+0.17,1.4,1.716,0.02,BLACK);
        pb.cyl(x,1.68,1.19,1.31,0.048,WHITE,16,0.07);
        pb.cyl(x,1.68,1.31,1.312,0.056,WOOD_D);
        pb.sphere(x,1.52,1.836,0.038,CHROME);
      }
      for(let i=0;i<6;i++)pb.cyl(1.59+i*0.168,1.43,1.643,1.72,0.059,WHITE,12,0.039);
      pb.cyl(1.08,1.53,1.1,1.42,0.105,STEEL);
      pb.cyl(1.08,1.53,1.42,1.62,0.074,WOOD_D,16,0.143);
      pb.cyl(1.08,1.53,1.62,1.65,0.15,BLACK);
      for(const x of [0.4,0.63,3.18])pb.cyl(x,1.56,1.1,1.26,0.057,WHITE,12,0.08);
      pb.box(0.05,0,0.05,W-0.05,0.87,0.41,[0.5,0.59,0.5]);
      pb.box(0.025,0.87,0.01,W-0.025,0.93,0.45,WOOD);
      break;
    }
    case 'vending':
      pb.box(0.05, 0, 0.05, 0.95, 1.85, 0.75, [0.75, 0.15, 0.15]);
      pb.box(0.12,0.6,0.75,0.7,1.75,0.77,STEEL);
      for(let i=0;i<4;i++) pb.box(0.13,0.65+i*0.27,0.77,0.7,0.678+i*0.27,0.806,STEEL_L);
      pb.box(0.16,0.19,0.75,0.83,0.41,0.781,BLACK);
      pb.box(0.76,1.26,0.776,0.89,1.37,0.793,TEAL);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) pb.box(0.16 + c * 0.13, 0.68 + r * 0.27, 0.77, 0.25 + c * 0.13, 0.85 + r * 0.27, 0.795, [[0.9, 0.2, 0.2], [0.2, 0.6, 0.9], [0.95, 0.8, 0.2], [0.3, 0.8, 0.4]][(r + c) % 4] as C);
      pb.box(0.75, 0.9, 0.75, 0.9, 1.4, 0.78, BLACK);
      break;
    case 'table':
      pb.box(0.62, 0.68, 0.62, 1.38, 0.73, 1.38, WOOD); pb.box(0.64, 0.665, 0.64, 1.36, 0.682, 1.36, OAK); pb.cyl(1, 1, 0.02, 0.68, 0.04, STEEL, 16); pb.cyl(1, 1, 0, 0.022, 0.27, STEEL, 28); pb.cyl(1, 1, 0.022, 0.05, 0.12, STEEL, 20, 0.045); pb.cyl(1, 1, 0.64, 0.665, 0.06, STEEL, 16, 0.16);
      pb.box(0.98, 0.73, 0.76, 1.1, 0.735, 0.92, [0.93, 0.92, 0.88]); pb.box(1.0, 0.735, 0.78, 1.08, 0.737, 0.79, BRAND); pb.cyl(0.84, 1.14, 0.73, 0.736, 0.08, [0.9, 0.88, 0.84], 20);
      pb.cyl(0.85, 0.9, 0.73, 0.83, 0.04, WHITE, 10); pb.cyl(1.14, 1.12, 0.73, 0.82, 0.04, [0.85, 0.78, 0.66], 10);
      for (const z of [0.18, 1.82]) slatBench(pb, 0.42, 1.58, z, 0.36, 0.45);
      for (const x of [0.16, 1.84]) { pb.cyl(x, 1, 0.42, 0.46, 0.17, WOOD, 14); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pb.box(x + a * 0.11 - 0.015, 0, 1 + b * 0.11 - 0.015, x + a * 0.11 + 0.015, 0.42, 1 + b * 0.11 + 0.015, OAK); }
      break;
    case 'sofa':
{
      // three deep seats, plump backs, rolled arms and a couple of cushions someone has moved
      const S: C = [0.7, 0.43, 0.3], n = Math.max(2, Math.round((W - 0.4) / 0.85)), w = (W - 0.4) / n;
      pb.pillow(0.04, 0.13, 0.06, W - 0.04, 0.4, 0.9, FABRIC_W, 0.12);
      pb.pillow(0.06, 0.2, 0.02, W - 0.06, 0.84, 0.26, FABRIC_W, 0.16);
      for (const x of [0, W - 0.22]) { pb.pillow(x, 0.12, 0.03, x + 0.22, 0.6, 0.92, FABRIC_W, 0.2); pb.pillow(x - 0.015, 0.5, 0.02, x + 0.235, 0.66, 0.93, S, 0.4); }
      for (let i = 0; i < n; i++) { const x = 0.2 + i * w; pb.pillow(x + 0.008, 0.35, 0.22, x + w - 0.008, 0.52, 0.91, S, 0.26); pb.pillow(x + 0.02, 0.48, 0.17, x + w - 0.02, 0.9, 0.4, S, 0.36); }
      pb.pillow(0.27, 0.5, 0.36, 0.63, 0.84, 0.52, TEAL, 0.5); pb.pillow(W - 0.66, 0.5, 0.38, W - 0.3, 0.82, 0.54, [0.88, 0.68, 0.32], 0.5);
      for (const [x, z] of [[0.12, 0.14], [W - 0.12, 0.14], [0.12, 0.82], [W - 0.12, 0.82]]) pb.cyl(x, z, 0, 0.15, 0.022, WOOD_D, 10, 0.034);
      }
      break;
    case 'bleacher':
      // lowest row at the front, everyone facing out
      for (let t = 0; t < 3; t++) {
        const f = D - 0.1 - t * 0.9, y = 0.45 * (t + 1);
        pb.box(0, 0, f - 0.9, W, y, f, [0.3, 0.33, 0.37]); pb.box(0, y - 0.05, f - 0.02, W, y, f + 0.012, STEEL_L);
        for (let i = 0; i < 4; i++) pb.box(0.04, y, f - 0.52 + i * 0.125, W - 0.04, y + 0.04, f - 0.41 + i * 0.125, WOOD);
      }
      for (const x of [0.03, W - 0.07]) pb.box(x, 1.35, 0.06, x + 0.04, 2.35, 0.1, STEEL);
      for (const y of [1.85, 2.32]) pb.bar(0, W, y, 0.08, 0.022, STEEL_L);
      break;
    case 'shop_shelf': {
      // birch back panel with sloped ledges; the shoes on it are the real stock
      const H = 2.05;
      pb.box(0.03, 0, 0.04, W - 0.03, H, 0.09, [0.86, 0.7, 0.49]);
      for (const x of [0.03, W - 0.09]) pb.box(x, 0, 0.04, x + 0.06, H, 0.5, WOOD_D);
      pb.box(0.03, 0, 0.04, W - 0.03, 0.34, 0.56, WOOD_D); pb.box(0.01, 0.34, 0.02, W - 0.01, 0.39, 0.6, WOOD);
      for (let i = 0; i < 4; i++) { const x = 0.12 + i * 0.45, c: C = [[0.86, 0.46, 0.26], [0.92, 0.88, 0.78], [0.24, 0.46, 0.5], [0.92, 0.88, 0.78]][i] as C; pb.box(x, 0.39, 0.12, x + 0.38, 0.53, 0.42, c); pb.box(x - 0.004, 0.49, 0.116, x + 0.384, 0.535, 0.424, [c[0] * 0.86, c[1] * 0.86, c[2] * 0.86]); }
      for (let k = 0; k < 3; k++) { const y = 0.76 + k * 0.4; pb.box(0.09, y - 0.03, 0.09, W - 0.09, y, 0.42, WOOD); pb.box(0.09, y, 0.4, W - 0.09, y + 0.02, 0.42, OAK); }
      pb.box(0.09, 1.86, 0.09, W - 0.09, 2.02, 0.13, [0.15, 0.33, 0.38]);
      break;
    }
    case 'shop_clothes': {
      for (const x of [0.07, W - 0.13]) { pb.box(x, 0, 0.12, x + 0.06, 1.98, 0.18, OAK); pb.box(x - 0.01, 0, 0.08, x + 0.07, 0.05, 0.8, OAK); pb.strut(x + 0.03, 0.05, 0.72, x + 0.03, 1.02, 0.17, 0.022, OAK); }
      pb.box(0.07, 0.24, 0.13, W - 0.07, 0.28, 0.62, WOOD); pb.box(0.07, 1.62, 0.135, W - 0.07, 1.98, 0.165, [0.15, 0.33, 0.38]);
      pb.bar(0.1, W - 0.1, 1.46, 0.45, 0.018, BLACK); for (const x of [0.12, W - 0.14]) pb.strut(x, 1.46, 0.16, x, 1.46, 0.47, 0.016, BLACK);
      for (let i = 0; i < 3; i++) pb.box(0.2 + i * 0.6, 0.28, 0.2, 0.56 + i * 0.6, 0.42 + (i % 2) * 0.05, 0.54, ([[0.86, 0.46, 0.26], [0.92, 0.88, 0.78], [0.24, 0.46, 0.5]] as C[])[i]);
      break;
    }
    case 'shop_harness': {
      for (const x of [0.05, W - 0.11]) { pb.box(x, 0, 0.3, x + 0.06, 2.0, 0.36, BLACK); pb.box(x - 0.01, 0, 0.06, x + 0.07, 0.06, 0.72, BLACK); }
      pb.box(0.05, 0.06, 0.29, W - 0.05, 2.0, 0.315, [0.86, 0.7, 0.49]);
      for (const y of [1.84, 1.05]) { pb.bar(0.08, W - 0.08, y, 0.46, 0.018, STEEL_L); for (const x of [0.2, 1, 1.8]) pb.box(x - 0.012, y - 0.014, 0.31, x + 0.012, y + 0.014, 0.46, STEEL); }
      pb.box(0.4, 1.9, 0.315, 1.6, 2.13, 0.35, [0.86, 0.42, 0.24]);
      break;
    }
    case 'shop_chalk': {
      const H = 1.5;
      pb.box(0.03, 0, 0.05, W - 0.03, H, 0.09, [0.86, 0.7, 0.49]);
      for (const x of [0.03, W - 0.09]) pb.box(x, 0, 0.05, x + 0.06, H, 0.56, WOOD_D);
      for (let k = 0; k < 4; k++) { const y = 0.16 + k * 0.34; pb.box(0.06, y - 0.035, 0.07, W - 0.06, y, 0.54 - k * 0.04, WOOD); pb.box(0.06, y, 0.525 - k * 0.04, W - 0.06, y + 0.045, 0.54 - k * 0.04, OAK); }
      pb.box(0.0, H, 0.03, W, H + 0.045, 0.5, WOOD);
      pb.cyl(0.34, 0.27, H + 0.045, H + 0.2, 0.1, [0.9, 0.86, 0.78], 14); pb.cyl(0.6, 0.27, H + 0.045, H + 0.16, 0.08, [0.24, 0.46, 0.5], 14);
      for (let i = 0; i < 6; i++) pb.oval(1.6 + Math.sin(i * 2.4) * 0.06, H + 0.24, 0.27 + Math.cos(i * 2.4) * 0.06, 0.09, 0.24, 0.09, GREEN, 0.4, i * 1.3);
      pb.cyl(1.6, 0.27, H + 0.045, H + 0.16, 0.08, [0.71, 0.42, 0.3], 14, 0.1);
      break;
    }
    case 'shop_counter': {
      pb.box(0.06, 0, 0.98, W - 0.06, 0.98, 1.72, [0.28, 0.46, 0.47]);
      for (let i = 0; i < 15; i++) pb.box(0.1 + i * 0.122, 0.07, 1.72, 0.17 + i * 0.122, 0.95, 1.742, [0.24, 0.41, 0.42]);
      pb.box(0, 0.98, 0.92, W, 1.05, 1.82, [0.87, 0.74, 0.56]);
      pb.box(0.4, 1.17, 1.24, 0.86, 1.47, 1.27, [0.13, 0.14, 0.16]); pb.box(0.43, 1.2, 1.225, 0.83, 1.44, 1.24, [0.62, 0.82, 0.86]); pb.box(0.6, 1.05, 1.26, 0.66, 1.25, 1.3, STEEL); pb.box(0.48, 1.05, 1.18, 0.78, 1.07, 1.38, STEEL);
      pb.box(1.06, 1.05, 1.52, 1.19, 1.1, 1.71, STEEL); pb.box(1.08, 1.1, 1.54, 1.17, 1.104, 1.6, [0.62, 0.82, 0.86]);
      pb.box(1.42, 1.05, 1.38, 1.86, 1.2, 1.7, OAK); for (let i = 0; i < 10; i++) pb.oval(1.48 + (i % 5) * 0.08, 1.22, 1.46 + Math.floor(i / 5) * 0.15, 0.07, 0.07, 0.11, [[0.86, 0.46, 0.26], [0.3, 0.55, 0.5], [0.93, 0.78, 0.4]][i % 3] as C);
      for (let i = 0; i < 3; i++) pb.box(1.5, 0.3 + i * 0.012, 1.05, 1.8, 0.31 + i * 0.012, 1.3, [0.86, 0.46, 0.26]);
      break;
    }
    case 'pizza_counter': {
      // stone plinth with a clay dome oven on the left, chef's bench behind a tiled counter
      const CLAY: C = [0.82, 0.54, 0.4], STONE: C = [0.72, 0.67, 0.6];
      pb.box(0.08, 0, 0.06, 1.34, 0.92, 1.26, STONE); pb.box(0.04, 0.92, 0.03, 1.42, 1.0, 1.3, [0.82, 0.78, 0.71]);
      for (let r = 0; r < 5; r++) for (let i = 0; i < 6; i++) pb.box(0.09 + i * 0.21 + (r % 2) * 0.06, 0.05 + r * 0.175, 1.255, 0.27 + i * 0.21 + (r % 2) * 0.04, 0.2 + r * 0.175, 1.268, [0.66 + ((i * 3 + r) % 4) * 0.03, 0.6, 0.53]);
      pb.sphere(0.7, 1.0, 0.66, 0.6, CLAY, 0.92, 18);
      // arch of firebricks round the mouth (+x), dark throat
      for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI, y = 1.02 + Math.sin(a) * 0.3, z = 0.66 + Math.cos(a) * 0.31; pb.oval(1.27, y, z, 0.2, 0.125, 0.125, i % 2 ? [0.7, 0.36, 0.25] : [0.78, 0.44, 0.31]); }
      pb.box(1.12, 1.0, 0.43, 1.268, 1.24, 0.89, [0.05, 0.03, 0.025]); pb.oval(1.2, 1.2, 0.66, 0.14, 0.26, 0.5, [0.05, 0.03, 0.025]);
      pb.cyl(0.62, 0.62, 1.45, 3.1, 0.095, STEEL, 16); pb.cyl(0.62, 0.62, 1.5, 1.58, 0.15, CLAY, 16, 0.11); pb.cyl(0.62, 0.62, 3.1, 3.18, 0.15, STEEL, 16);
      for (let i = 0; i < 7; i++) pb.bar(0.2, 1.05, 0.1 + (i > 3 ? 0.12 : 0), 0.2 + (i % 4) * 0.15, 0.06, [0.5, 0.36, 0.24], 8);
      // front counter
      pb.box(0.04, 0, 1.36, W - 0.04, 1.0, 1.92, [0.93, 0.89, 0.8]);
      for (let r = 0; r < 4; r++) for (let i = 0; i < 20; i++) pb.box(0.06 + i * 0.195, 0.09 + r * 0.225, 1.92, 0.235 + i * 0.195, 0.295 + r * 0.225, 1.932, (i + r) % 5 === 0 ? [0.8, 0.36, 0.24] : (i * 3 + r) % 7 === 0 ? [0.24, 0.46, 0.5] : [0.94, 0.91, 0.84]);
      pb.box(0, 1.0, 1.3, W, 1.06, 1.99, [0.87, 0.74, 0.56]);
      for (const x of [2.1, W - 0.12]) pb.box(x, 1.06, 1.56, x + 0.02, 1.38, 1.9, STEEL_L);
      pb.box(2.1, 1.37, 1.54, W - 0.1, 1.39, 1.92, GLASS);
      const pie = (x: number, y: number, z: number) => { pb.cyl(x, z, y, y + 0.012, 0.19, [0.55, 0.4, 0.28], 18); pb.cyl(x, z, y + 0.012, y + 0.035, 0.165, [0.8, 0.52, 0.26], 20); pb.cyl(x, z, y + 0.035, y + 0.04, 0.142, [0.95, 0.76, 0.38], 20); for (let k = 0; k < 7; k++) pb.cyl(x + Math.cos(k * 2.1) * (0.04 + (k % 3) * 0.035), z + Math.sin(k * 2.1) * (0.04 + (k % 3) * 0.035), y + 0.04, y + 0.047, 0.022, k % 3 ? [0.72, 0.2, 0.13] : [0.3, 0.5, 0.22], 8); };
      for (const x of [2.42, 2.94, 3.46]) pie(x, 1.06, 1.72);
      pb.box(1.0, 1.06, 1.6, 1.16, 1.28, 1.63, [0.13, 0.14, 0.16]); pb.box(0.4, 1.06, 1.5, 0.62, 1.09, 1.78, WHITE);
      // bench, flour, bowls and the menu board on the back wall
      pb.box(2.62, 0, 0.06, W - 0.06, 0.86, 0.62, WOOD_D); pb.box(2.58, 0.86, 0.03, W - 0.03, 0.92, 0.68, [0.92, 0.89, 0.84]);
      for (const [x, c] of [[2.82, [0.75, 0.2, 0.14]], [3.1, [0.96, 0.9, 0.72]], [3.38, [0.35, 0.53, 0.24]]] as [number, C][]) { pb.cyl(x, 0.34, 0.92, 1.0, 0.08, STEEL_L, 14, 0.115); pb.cyl(x, 0.34, 0.985, 0.995, 0.105, c, 14); }
      pb.oval(3.7, 1.02, 0.34, 0.24, 0.24, 0.2, [0.93, 0.88, 0.78]);
      for (const x of [1.82, W - 0.2]) pb.box(x, 0, 0.36, x + 0.05, 2.42, 0.41, OAK);
      pb.box(1.75, 1.45, 0.36, W - 0.1, 2.42, 0.4, OAK); pb.box(1.8, 1.5, 0.39, W - 0.15, 2.37, 0.412, [0.13, 0.16, 0.16]);
      for (let r = 0; r < 5; r++) for (const x of [1.95, 2.95]) { pb.box(x, 1.6 + r * 0.11, 0.412, x + 0.45 + ((r * 7) % 3) * 0.06, 1.63 + r * 0.11, 0.417, [0.9, 0.88, 0.8]); pb.box(x + 0.72, 1.6 + r * 0.11, 0.412, x + 0.8, 1.63 + r * 0.11, 0.417, [0.95, 0.76, 0.42]); }
      break;
    }
    case 'fingerboard': {
      // one free-standing timber goalpost: two boards at hanging height over a mat
      for (const x of [0.12, W - 0.12]) {
        pb.box(x - 0.065, 0, 0.52, x + 0.065, 2.86, 0.65, BEAM); pb.box(x - 0.075, 0, 0.12, x + 0.075, 0.1, 1.72, WOOD_D);
        pb.strut(x, 0.08, 1.32, x, 1.02, 0.63, 0.085, BEAM); pb.strut(x, 0.08, 0.2, x, 0.62, 0.53, 0.07, BEAM);
      }
      pb.box(0, 2.72, 0.5, W, 2.88, 0.67, BEAM); pb.box(0.1, 1.98, 0.555, W - 0.1, 2.56, 0.615, [0.86, 0.71, 0.5]);
      for (const x of [0.32, 1.68]) pb.strut(x, 2.4, 0.585, x + (x < 1 ? -0.17 : 0.17), 2.75, 0.585, 0.07, BEAM);
      pb.box(0.36, 2.06, 0.615, 1.64, 2.36, 0.735, [0.83, 0.65, 0.43]); pb.box(0.36, 2.36, 0.615, 1.64, 2.4, 0.7, [0.76, 0.58, 0.38]);
      for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) pb.oval(0.5 + 0.25 * i, 2.115 + r * 0.09, 0.737, 0.19, 0.046, 0.02, OAK);
      pb.mat(0.24, 0.72, 1.76, 1.95, 0.05, [0.24, 0.42, 0.47]);
      pb.cyl(1.78, 0.32, 0, 0.3, 0.13, STEEL_L, 14, 0.15); pb.cyl(1.78, 0.32, 0.29, 0.3, 0.13, WHITE, 14);
      break;
    }
    case 'beanbags': {
      rugAt(pb, 0.08, 0.12, W - 0.08, D - 0.1);
      const cs: C[] = [[0.82, 0.42, 0.26], [0.26, 0.46, 0.5], [0.86, 0.68, 0.36]];
      [[0.65, 0.62], [1.6, 0.47], [2.45, 0.67]].forEach(([x, z], i) => { const c = cs[i]; pb.beanbag(x, z, c); });
      pb.cyl(2.05, 1.55, 0.02, 0.32, 0.03, OAK, 8); pb.cyl(2.05, 1.55, 0.3, 0.34, 0.27, WOOD, 22); pb.box(1.95, 0.34, 1.47, 2.17, 0.36, 1.63, TEAL); pb.cyl(1.93, 1.6, 0.34, 0.42, 0.035, WHITE, 12);
      break;
    }
    case 'rug': rugAt(pb, 0.12, 0.12, W - 0.12, D - 0.12); break;
    case 'foosball': {
      for (const x of [0.52, 1.48]) for (const z of [1.0, 2.0]) { pb.box(x - 0.05, 0, z - 0.05, x + 0.05, 0.74, z + 0.05, OAK); pb.cyl(x, z, 0, 0.03, 0.05, BLACK, 10); }
      pb.box(0.42, 0.72, 0.86, 1.58, 0.99, 0.92, WOOD); pb.box(0.42, 0.72, 2.08, 1.58, 0.99, 2.14, WOOD); pb.box(0.42, 0.72, 0.86, 0.48, 0.99, 2.14, WOOD); pb.box(1.52, 0.72, 0.86, 1.58, 0.99, 2.14, WOOD);
      pb.box(0.46, 0.74, 0.9, 1.54, 0.8, 2.1, [0.25, 0.5, 0.36]); pb.box(0.995, 0.8, 0.93, 1.005, 0.803, 2.07, WHITE);
      for (let r = 0; r < 6; r++) { const x = 0.58 + r * 0.168, out = r % 2 ? 1 : -1, m = MeshBuilder; void m; pb.box(x - 0.013, 0.92, out < 0 ? 0.62 : 0.88, x + 0.013, 0.946, out < 0 ? 2.12 : 2.38, CHROME); pb.cyl(x, out < 0 ? 0.62 : 2.38, 0.915, 0.951, 0.022, BLACK, 8); for (let k = 0; k < 3; k++) pb.box(x - 0.02, 0.83, 1.18 + k * 0.32 - 0.03, x + 0.02, 0.95, 1.18 + k * 0.32 + 0.03, r % 2 ? [0.8, 0.28, 0.2] : [0.22, 0.42, 0.68]); }
      break;
    }
    case 'arcade': {
      const c: C = [0.16, 0.3, 0.38];
      pb.box(0.16, 0, 0.12, 0.84, 1.0, 0.72, c); pb.box(0.16, 1.0, 0.12, 0.84, 1.86, 0.5, c); pb.box(0.13, 0, 0.1, 0.165, 1.9, 0.74, BRAND); pb.box(0.835, 0, 0.1, 0.87, 1.9, 0.74, BRAND);
      pb.box(0.2, 1.08, 0.5, 0.8, 1.52, 0.515, BLACK); pb.box(0.235, 1.12, 0.515, 0.765, 1.48, 0.52, [0.42, 0.75, 0.82]); for (let i = 0; i < 7; i++) pb.box(0.27 + i * 0.068, 1.18 + ((i * 5) % 4) * 0.06, 0.52, 0.31 + i * 0.068, 1.22 + ((i * 5) % 4) * 0.06, 0.523, i % 2 ? [0.96, 0.8, 0.35] : BRAND);
      pb.box(0.18, 1.62, 0.5, 0.82, 1.82, 0.53, [0.96, 0.82, 0.5]); pb.box(0.17, 0.96, 0.5, 0.83, 1.02, 0.86, STEEL); pb.cyl(0.34, 0.7, 1.02, 1.1, 0.012, BLACK, 8); pb.sphere(0.34, 1.12, 0.7, 0.028, BRAND); for (const x of [0.54, 0.63, 0.72]) pb.cyl(x, 0.7, 1.02, 1.035, 0.024, x > 0.6 ? [0.95, 0.8, 0.3] : BRAND, 12);
      break;
    }
    case 'bookshelf': {
      for (const x of [0.04, W / 2 - 0.02, W - 0.08]) pb.box(x, 0, 0.08, x + 0.04, 1.75, 0.42, WOOD_D);
      for (let k = 0; k < 5; k++) pb.box(0.04, 0.06 + k * 0.42, 0.08, W - 0.04, 0.1 + k * 0.42, 0.42, WOOD);
      pb.box(0.04, 0, 0.06, W - 0.04, 1.75, 0.08, OAK);
      const cs: C[] = [[0.78, 0.36, 0.24], [0.24, 0.44, 0.5], [0.9, 0.84, 0.72], [0.86, 0.64, 0.3], [0.3, 0.36, 0.44], [0.42, 0.56, 0.38]];
      for (let k = 0; k < 4; k++) for (const x0 of [0.1, W / 2 + 0.05]) { let x = x0, i = k * 7 + (x0 > 1 ? 3 : 0); const stop = x0 + 0.5 + ((i * 3) % 4) * 0.09; while (x < stop) { const w = 0.028 + ((i * 7) % 4) * 0.009, h = 0.22 + ((i * 5) % 5) * 0.022; pb.box(x, 0.1 + k * 0.42, 0.14, x + w, 0.1 + k * 0.42 + h, 0.36, cs[i % 6]); x += w + 0.002; i++; } if (k % 2) { pb.cyl(x + 0.14, 0.26, 0.1 + k * 0.42, 0.2 + k * 0.42, 0.06, [0.74, 0.45, 0.32], 12, 0.075); for (let q = 0; q < 5; q++) pb.leaf(x + 0.14, 0.19 + k * 0.42, 0.26, q * 1.3, 0.9, 0.17, 0.035, GREEN); } }
      for (const x of [0.3, 1.5]) { pb.cyl(x, 0.25, 1.78, 1.92, 0.08, x > 1 ? WHITE : TEAL, 14, 0.1); for (let q = 0; q < 8; q++) pb.leaf(x, 1.9, 0.25, q * 0.8, 0.7 + (q % 3) * 0.35, 0.3 + (q % 2) * 0.12, 0.05, q % 2 ? GREEN : [0.42, 0.62, 0.32]); }
      break;
    }
    case 'tree': figAt(pb, 0.5, 0.5, 1.15); break;
    case 'lamp': {
      pb.cyl(0.24, 0.5, 0, 0.05, 0.2, STEEL, 22); pb.cyl(0.24, 0.5, 0.05, 1.55, 0.014, STEEL, 8);
      let px = 0.24, py = 1.55; for (let i = 1; i <= 8; i++) { const a = (i / 8) * 1.75, x = 0.24 + 0.24 * (1 - Math.cos(a)) * 1.1, y = 1.55 + Math.sin(a) * 0.3; pb.strut(px, py, 0.5, x, y, 0.5, 0.024, STEEL); px = x; py = y; }
      pb.cyl(px, 0.5, py - 0.24, py, 0.17, [0.95, 0.86, 0.66], 20, 0.09); pb.cyl(px, 0.5, py - 0.246, py - 0.24, 0.16, [1, 0.95, 0.8], 20);
      break;
    }
    case 'planter': {
      pb.box(0.1, 0.06, 0.26, W - 0.1, 0.52, 0.74, WOOD_D); for (let i = 0; i < 4; i++) for (const z of [0.25, 0.74]) pb.box(0.08, 0.08 + i * 0.112, z, W - 0.08, 0.18 + i * 0.112, z + 0.014, WOOD); for (const x of [0.12, W - 0.2]) pb.box(x, 0, 0.3, x + 0.08, 0.08, 0.7, STEEL);
      pb.box(0.14, 0.5, 0.3, W - 0.14, 0.53, 0.7, [0.22, 0.16, 0.11]);
      for (let i = 0; i < 26; i++) { const x = 0.28 + (i / 25) * (W - 0.56), tall = i % 5 === 2; pb.leaf(x, 0.5, 0.42 + ((i * 7) % 5) * 0.04, i * 2.4, tall ? 0.24 : 0.55 + (i % 3) * 0.2, tall ? 0.8 : 0.42 + ((i * 3) % 4) * 0.07, tall ? 0.05 : 0.075, i % 3 ? GREEN : [0.46, 0.64, 0.32]); }
      break;
    }
    case 'noticeboard':
      for (const x of [0.08, W - 0.12]) { pb.box(x, 0, 0.48, x + 0.05, 1.55, 0.53, STEEL); pb.box(x, 0, 0.15, x + 0.05, 0.05, 0.86, STEEL); }
      pb.box(0.14, 0.62, 0.47, W - 0.14, 1.72, 0.54, OAK); pb.box(0.19, 0.67, 0.53, W - 0.19, 1.67, 0.55, [0.73, 0.58, 0.41]);
      for (const [x, y, w, h, c] of [[0.27, 1.2, 0.3, 0.36, WHITE], [0.66, 1.26, 0.26, 0.3, [0.56, 0.76, 0.74]], [1.05, 1.16, 0.28, 0.42, WHITE], [1.42, 1.3, 0.24, 0.26, [0.93, 0.8, 0.5]], [0.3, 0.76, 0.24, 0.32, [0.93, 0.93, 0.9]], [0.68, 0.78, 0.4, 0.36, WHITE], [1.24, 0.76, 0.34, 0.3, [0.62, 0.78, 0.84]]] as [number, number, number, number, C][]) sheet(pb, x, y, 0.556, w, h, c, Math.round(x * 7 + y * 3));
      break;
    case 'pullup': {
      // welded box-section frame with braced feet, a knurled bar and a pair of wooden rings
      const PC = [0.13, 0.14, 0.16] as C;
      for (const x of [0.1, W - 0.17]) {
        pb.box(x, 0.05, 0.915, x + 0.07, 2.46, 0.985, PC); pb.box(x - 0.015, 0, 0.35, x + 0.085, 0.05, 1.55, PC);
        pb.strut(x + 0.035, 0.06, 0.45, x + 0.035, 0.72, 0.93, 0.045, PC); pb.strut(x + 0.035, 0.06, 1.45, x + 0.035, 0.72, 0.97, 0.045, PC);
        for (const z of [0.42, 1.48]) pb.cyl(x + 0.035, z, 0.05, 0.062, 0.018, STEEL_L, 6);
        pb.box(x - 0.012, 2.27, 0.895, x + 0.082, 2.43, 1.005, PC); pb.bar(x < 1 ? x - 0.02 : x + 0.06, x < 1 ? x + 0.01 : x + 0.09, 2.35, 0.95, 0.028, STEEL_L, 8);
      }
      pb.bar(0.12, W - 0.12, 2.35, 0.95, 0.0165, STEEL_L, 14);
      for (const x of [0.36, 1.0]) pb.bar(x, x + 0.16, 2.35, 0.95, 0.021, BLACK, 12);
      for (const x of [2.015, 2.485]) {
        pb.box(x - 0.014, 2.27, 0.946, x + 0.014, 2.372, 0.954, [0.75, 0.32, 0.12]); pb.box(x - 0.02, 2.262, 0.938, x + 0.02, 2.29, 0.962, STEEL_L);
        pb.torus(x, 2.17, 0.95, 0.2, 0.029, [0.8, 0.6, 0.36]);
      }
      pb.mat(0.3, 0.5, W - 0.3, 1.75, 0.04, [0.2, 0.215, 0.235], [0.88, 0.45, 0.24]);
      break;
    }
    case 'weights': {
      const PAD = [0.15, 0.16, 0.19] as C, FR = [0.13, 0.14, 0.16] as C;
      // flat bench to sit on
      pb.pillow(0.49, 0.365, 0.28, 0.81, 0.465, 1.34, PAD, 0.18); pb.box(0.52, 0.34, 0.33, 0.78, 0.37, 1.29, WOOD);
      for (const z of [0.42, 1.18]) { pb.box(0.615, 0.05, z - 0.03, 0.685, 0.35, z + 0.03, FR); pb.box(0.42, 0, z - 0.035, 0.88, 0.05, z + 0.035, FR); }
      pb.box(0.63, 0.11, 0.42, 0.67, 0.16, 1.18, FR);
      // two-tier dumbbell rack with hex dumbbells sitting in it
      for (const x of [1.42, 2.86]) { pb.strut(x, 0, 0.62, x, 0.92, 0.2, 0.05, FR); pb.box(x - 0.025, 0, 0.1, x + 0.025, 0.04, 0.68, FR); }
      for (const [y, z] of [[0.36, 0.42], [0.74, 0.25]]) for (const d of [-0.09, 0.09]) pb.box(1.42, y, z + d - 0.02, 2.86, y + 0.035, z + d + 0.02, STEEL);
      for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) {
        const x = 1.6 + i * 0.27, y = r ? 0.845 : 0.465, z = r ? 0.25 : 0.42, k = 0.055 + (r ? 0 : 0.014) + i * 0.003;
        for (const d of [-0.085, 0.085]) pb.spin(x, y, z + d, k, 0.07, [0.17, 0.18, 0.2], 6);
        pb.spin(x, y, z, 0.014, 0.12, STEEL_L, 8); pb.spin(x, y, z + 0.122, k * 0.55, 0.004, i % 2 ? [0.72, 0.28, 0.1] : STEEL_L, 12);
      }
      for (const [x, z, r] of [[1.18, 0.24, 0.12], [1.17, 0.52, 0.105]]) pb.kettlebell(x, z, r);
      pb.mat(1.45, 0.82, 2.95, 1.95, 0.03, [0.2, 0.215, 0.235], [0.12, 0.13, 0.14]);
      break;
    }
    case 'stretch_mat':
      pb.mat(0.1, 0.2, 0.9, 1.8, 0.05, [0.29, 0.5, 0.52]); pb.mat(1.1, 0.2, 1.9, 1.8, 0.05, [0.8, 0.47, 0.33]);
      // a spare one rolled up, a foam roller and a block
      pb.bar(0.3, 1.0, 0.075, 0.09, 0.075, [0.88, 0.68, 0.32], 18); pb.bar(0.296, 1.004, 0.075, 0.09, 0.04, [0.7, 0.52, 0.24], 14); pb.bar(1.25, 1.62, 0.07, 0.09, 0.07, [0.2, 0.22, 0.25], 18); pb.box(1.7, 0, 0.04, 1.92, 0.09, 0.15, [0.8, 0.62, 0.42]);
      break;
    case 'yoga': {
      // cork floor edged in timber, five mats and the teacher's, blocks, bolsters and a barre
      pb.box(0.04, 0, 0.04, W - 0.04, 0.018, D - 0.04, [0.79, 0.64, 0.46]);
      for (const z of [0.04, D - 0.1]) pb.box(0.04, 0, z, W - 0.04, 0.026, z + 0.06, [0.55, 0.4, 0.28]);
      for (const x of [0.04, W - 0.1]) pb.box(x, 0, 0.04, x + 0.06, 0.026, D - 0.04, [0.55, 0.4, 0.28]);
      const tone: C[] = [[0.3, 0.46, 0.48], [0.62, 0.42, 0.44], [0.4, 0.42, 0.58], [0.44, 0.52, 0.38], [0.72, 0.56, 0.36], [0.36, 0.34, 0.42]];
      [[2.5, 0.75], [0.8, 2.1], [2.5, 2.1], [4.2, 2.1], [1.65, 3.3], [3.35, 3.3]].forEach(([x, z], i) => { pb.mat(x - 0.7, z - 0.3, x + 0.7, z + 0.3, 0.026, tone[i], undefined, 0.018); if (i) { pb.box(x + 0.46, 0.026, z + 0.36, x + 0.68, 0.1, z + 0.47, [0.8, 0.62, 0.42]); } });
      for (let i = 0; i < 3; i++) pb.bar(0.25, 0.85, 0.12 + (i === 2 ? 0.17 : 0), 0.24 + (i % 2) * 0.22 + (i === 2 ? 0.11 : 0), 0.1, tone[(i * 2) % 6], 14);
      pb.box(W - 0.85, 0, 0.12, W - 0.2, 0.42, 0.46, WOOD); for (let i = 0; i < 4; i++) pb.bar(W - 0.8, W - 0.25, 0.49 + (i > 2 ? 0.1 : 0), 0.18 + (i % 3) * 0.11, 0.05, tone[i], 12);
      break;
    }
    case 'sauna': {
      // cedar cabin with an open doorway, slatted benches, a stove full of stones and a glowing lamp
      const CEDAR: C = [0.74, 0.57, 0.42], CEDAR_D: C = [0.66, 0.49, 0.35], H = 2.2, x0 = 0.06, x1 = W - 0.06, z0 = 0.06, z1 = D - 0.12, d0 = 0.92, d1 = 2.08;
      const boards = (n: number, f: (k: number, c: C) => void) => { for (let k = 0; k < n; k++) f(k, k % 3 === 1 ? CEDAR_D : CEDAR); };
      boards(16, (k, c) => { const y = (k * H) / 16, h = H / 16 + 0.002; pb.box(x0, y, z0, x1, y + h, z0 + 0.07, c); for (const x of [x0, x1 - 0.07]) pb.box(x, y, z0 + 0.07, x + 0.07, y + h, z1, c); for (const [a, b] of [[x0, d0], [d1, x1]]) pb.box(a, y, z1 - 0.07, b, y + h, z1, c); });
      pb.box(d0, 2.02, z1 - 0.08, d1, H, z1 + 0.01, CEDAR_D); for (const x of [d0 - 0.05, d1 - 0.02]) pb.box(x, 0, z1 - 0.09, x + 0.07, 2.05, z1 + 0.03, [0.5, 0.34, 0.22]);
      pb.box(x0 - 0.05, H, z0 - 0.05, x1 + 0.05, H + 0.09, z1 + 0.16, [0.24, 0.25, 0.27]);
      for (let i = 0; i < 4; i++) pb.box(x0 + 0.07, 0.42, z0 + 0.1 + i * 0.13, x1 - 0.07, 0.46, z0 + 0.21 + i * 0.13, CEDAR); pb.box(x0 + 0.1, 0.1, z0 + 0.52, x1 - 0.1, 0.4, z0 + 0.55, CEDAR_D);
      pb.box(0.2, 0, z1 - 0.56, 0.6, 0.6, z1 - 0.16, BLACK); for (let i = 0; i < 9; i++) pb.sphere(0.27 + (i % 3) * 0.13, 0.63, z1 - 0.49 + Math.floor(i / 3) * 0.13, 0.075, [0.36 + (i % 4) * 0.04, 0.35, 0.34]);
      pb.cyl(2.5, z1 - 0.34, 0, 0.3, 0.15, CEDAR, 14, 0.17); pb.box(x1 - 0.4, 1.5, z1 + 0.005, x1 - 0.15, 1.75, z1 + 0.03, WHITE);
      break;
    }
    case 'cowork': {
      pb.box(0.12, 0.72, 0.5, W - 0.12, 0.765, 1.5, WOOD);
      for (const x of [0.32, W - 0.38]) { pb.box(x, 0, 0.58, x + 0.06, 0.72, 0.64, STEEL); pb.box(x, 0, 1.36, x + 0.06, 0.72, 1.42, STEEL); pb.box(x, 0.02, 0.6, x + 0.06, 0.08, 1.4, STEEL); }
      for (const [x, z, f] of [[0.8, 0.72, 1], [2.2, 0.72, 1], [0.8, 1.28, -1], [2.2, 1.28, -1]] as [number, number, number][]) {
        pb.box(x - 0.16, 0.765, z - 0.11, x + 0.16, 0.78, z + 0.11, STEEL_L); pb.box(x - 0.135, 0.78, z - 0.03 - f * 0.05, x + 0.135, 0.783, z + 0.03 - f * 0.01, [0.16, 0.17, 0.19]);
        pb.strut(x, 0.775, z + f * 0.115, x, 0.975, z + f * 0.185, 0.012, STEEL_L); const l = pb.box(-0.16, 0, -0.006, 0.16, 0.21, 0.006, STEEL_L); l.rotation.x = f * 0.32; l.position.set(x, 0.78, z + f * 0.115); l.bakeCurrentTransformIntoVertices();
        pb.chair(x, z - f * 0.57, f > 0 ? 0 : Math.PI);
      }
      pb.box(1.36, 0.765, 0.9, 1.64, 0.8, 1.1, BLACK); pb.cyl(1.42, 1.28, 0.765, 0.86, 0.04, BRAND, 12); pb.cyl(1.6, 0.72, 0.765, 0.86, 0.04, WHITE, 12);
      pb.cyl(1.5, 1.0, 0.8, 0.93, 0.07, WHITE, 14, 0.085); for (let i = 0; i < 8; i++) pb.leaf(1.5, 0.92, 1.0, i * 0.8, 0.9, 0.2, 0.035, [0.34, 0.55, 0.27]);
      break;
    }
    case 'crash_pads': case 'hold_crates': case 'set_trolley': case 'bike_rack': case 'stools': case 'pots': {
      const q = new PB(pb.scene); fitting(q, ({ crash_pads: 'pads', hold_crates: 'crates', set_trolley: 'trolley', bike_rack: 'bikes', stools: 'stools', pots: 'pots' } as const)[id], 0.37);
      for (const m of q.parts) { m.position.set(W / 2, 0, (D - 0.55) * 0.3 + 0.03); m.bakeCurrentTransformIntoVertices(); pb.parts.push(m); }
      break;
    }
    case 'recovery':
      pb.box(0.4, 0, 0.3, 1.6, 0.42, 1.4, BLACK); pb.box(0.45, 0.42, 0.2, 1.55, 1.2, 0.45, BLACK);
      pb.box(0.35, 0.42, 0.4, 0.5, 0.75, 1.3, [0.3, 0.3, 0.32]); pb.box(1.5, 0.42, 0.4, 1.65, 0.75, 1.3, [0.3, 0.3, 0.32]);
      pb.box(0.6, 0, 1.4, 1.4, 0.3, 1.9, BLACK);
      break;
    case 'staff_table':
      pb.box(0.4, 0.72, 0.5, 1.6, 0.76, 1.5, WHITE); for (const [x, z] of [[0.5, 0.6], [1.5, 0.6], [0.5, 1.4], [1.5, 1.4]]) pb.cyl(x, z, 0, 0.72, 0.025, STEEL, 6);
      pb.chair(1, 0.2, 0); pb.chair(1, 1.8, Math.PI);
      pb.cyl(0.8, 1.0, 0.76, 0.86, 0.04, WHITE); pb.cyl(1.25, 1.1, 0.76, 0.86, 0.04, BRAND);
      break;
    case 'office_desk':
      pb.box(0.1, 0.72, 0.8, 1.9, 0.76, 1.6, WOOD); pb.box(0.15, 0, 0.85, 0.2, 0.72, 1.55, STEEL); pb.box(1.8, 0, 0.85, 1.85, 0.72, 1.55, STEEL);
      pb.box(0.7, 0.76, 1.35, 1.3, 1.15, 1.38, BLACK); pb.box(0.95, 0.76, 1.38, 1.05, 0.95, 1.45, BLACK);
      pb.box(0.75, 0.76, 1.0, 1.2, 0.78, 1.15, [0.2, 0.2, 0.2]);
      pb.chair(1, 0.4, 0, 0.46, BLACK, BLACK);
      break;
    case 'hold_rack':
      pb.box(0.05, 0, 0.05, W - 0.05, 1.9, 0.1, STEEL);
      for (let k = 0; k < 4; k++) {
        const y = 0.15 + k * 0.45;
        pb.box(0.05, y, 0.1, W - 0.05, y + 0.03, 0.62, STEEL_L);
        for (let i = 0; i < 7; i++) pb.sphere(0.2 + i * 0.26, y + 0.1, 0.35, 0.09 + (i % 3) * 0.02, [[0.85, 0.2, 0.2], [0.2, 0.5, 0.85], [0.95, 0.8, 0.2], [0.3, 0.7, 0.35], [0.6, 0.3, 0.8], [0.95, 0.5, 0.2], [0.1, 0.1, 0.1]][(i + k) % 7] as C, 0.6, 6);
      }
      break;
    case 'washer':
      pb.box(0.2, 0, 0.3, 1.8, 1.3, 1.7, STEEL_L);
      pb.cyl(1.0, 1.7, 0.4, 0.95, 0.35, [0.3, 0.35, 0.4], 18);
      pb.box(0.3, 1.1, 1.7, 0.8, 1.25, 1.72, BLACK);
      break;
    case 'first_aid': {
      pb.box(0.2, 0.06, 0.1, 0.8, 0.75, 0.45, WOOD_D); pb.box(0.23, 0, 0.13, 0.77, 0.06, 0.42, BLACK); pb.box(0.17, 0.75, 0.07, 0.83, 0.79, 0.48, WOOD);
      for (const x of [0.215, 0.505]) { pb.box(x, 0.08, 0.448, x + 0.28, 0.735, 0.462, WOOD); } for (const x of [0.465, 0.52]) pb.box(x, 0.38, 0.46, x + 0.014, 0.5, 0.482, STEEL);
      pb.box(0.27, 0.79, 0.15, 0.73, 1.0, 0.39, [0.2, 0.5, 0.34]); pb.box(0.265, 1.0, 0.145, 0.735, 1.1, 0.395, [0.24, 0.56, 0.39]);
      pb.box(0.42, 1.1, 0.25, 0.445, 1.135, 0.29, BLACK); pb.box(0.555, 1.1, 0.25, 0.58, 1.135, 0.29, BLACK); pb.box(0.42, 1.13, 0.25, 0.58, 1.15, 0.29, BLACK);
      for (const x of [0.33, 0.62]) pb.box(x, 0.97, 0.39, x + 0.05, 1.03, 0.404, STEEL_L);
      pb.box(0.475, 0.86, 0.39, 0.525, 1.04, 0.401, WHITE); pb.box(0.41, 0.925, 0.39, 0.59, 0.975, 0.401, WHITE);
      break;
    }
    case 'rope_store': {
      // harness rail on castors
      for (const x of [0.1, W - 0.14]) { pb.box(x, 0.06, 0.38, x + 0.04, 1.7, 0.42, STEEL); pb.box(x - 0.01, 0.05, 0.1, x + 0.05, 0.1, 0.72, STEEL); for (const z of [0.12, 0.7]) pb.sphere(x + 0.02, 0.04, z, 0.045, BLACK); }
      pb.bar(0.08, W - 0.08, 1.7, 0.4, 0.022, STEEL);
      const cs: C[] = [[0.25, 0.4, 0.3], [0.68, 0.22, 0.2], [0.16, 0.18, 0.2], [0.25, 0.38, 0.58], [0.7, 0.24, 0.22], [0.2, 0.34, 0.5], [0.18, 0.2, 0.22]];
      for (let i = 0; i < 11; i++) {
        const x = 0.26 + i * 0.148, c = cs[i % 7];
        pb.box(x - 0.006, 1.5, 0.394, x + 0.006, 1.7, 0.406, STEEL_L);
        pb.ring(x, 1.38, 0.4, 0.15, 0.1, 0.022, c); pb.ring(x + 0.01, 1.17, 0.31, 0.085, 0.13, 0.018, c); pb.ring(x + 0.01, 1.17, 0.49, 0.085, 0.13, 0.018, c);
      }
      pb.box(0.2, 0.1, 0.2, W - 0.2, 0.13, 0.62, STEEL);
      for (const [x, c] of [[0.5, [0.3, 0.5, 0.68]], [1.05, [0.2, 0.22, 0.25]], [1.55, [0.78, 0.42, 0.25]]] as [number, C][]) for (let k = 0; k < 3; k++) pb.flat(x, 0.16 + k * 0.045, 0.41, 0.36 - k * 0.05, 0.05, c);
      break;
    }
    case 'softplay':
      pb.box(0, 0, 0, W, 0.08, D, [0.95, 0.75, 0.25]);
      pb.box(0.2, 0.08, 0.2, 1.2, 0.6, 1.2, [0.2, 0.55, 0.85]); pb.box(1.3, 0.08, 0.3, 2.0, 0.4, 1.0, [0.9, 0.3, 0.3]);
      pb.box(0.3, 0.08, 1.8, 2.7, 0.3, 2.6, [0.3, 0.75, 0.4]);
      pb.cyl(2.3, 0.6, 0.08, 1.0, 0.35, [0.9, 0.45, 0.2], 14);
      pb.box(2.0, 0.08, 1.2, 2.8, 0.15, 1.6, [0.6, 0.3, 0.8]);
      break;
    case 'gym_cat': {
      pb.cyl(0.5, 0.52, 0, 0.17, 0.33, [0.72, 0.56, 0.38], 28, 0.4); for (let i = 0; i < 4; i++) pb.flat(0.5, 0.03 + i * 0.042, 0.52, 0.68 + i * 0.035, 0.036, i % 2 ? [0.62, 0.46, 0.3] : [0.8, 0.65, 0.46]); pb.flat(0.5, 0.185, 0.52, 0.8, 0.055, [0.8, 0.65, 0.46]);
      pb.oval(0.5, 0.17, 0.52, 0.72, 0.14, 0.72, [0.62, 0.3, 0.26]);
      // curled up asleep: a comma of overlapping rounds, head tucked against the tail
      const fur: C = [0.88, 0.5, 0.22], pale: C = [0.97, 0.88, 0.76], dark: C = [0.7, 0.34, 0.13];
      for (let i = 0; i < 9; i++) { const a = 0.5 + i * 0.42, r = 0.17, k = Math.sin(((i + 1.6) / 10.5) * Math.PI); pb.oval(0.5 + Math.cos(a) * r, 0.27, 0.52 + Math.sin(a) * r, 0.17 + 0.11 * k, 0.16 + 0.08 * k, 0.17 + 0.11 * k, i % 3 === 2 ? dark : fur); }
      pb.oval(0.65, 0.3, 0.66, 0.17, 0.15, 0.165, fur); pb.oval(0.66, 0.275, 0.735, 0.085, 0.06, 0.06, pale); pb.sphere(0.662, 0.295, 0.763, 0.011, [0.85, 0.45, 0.42]);
      for (const s of [-1, 1]) { pb.cyl(0.65 + s * 0.05, 0.655, 0.355, 0.42, 0.034, dark, 8, 0.002); pb.box(0.655 + s * 0.036 - 0.015, 0.309, 0.736, 0.655 + s * 0.036 + 0.015, 0.314, 0.742, BLACK); }
      for (let i = 0; i < 7; i++) { const a = 5.1 + i * 0.24; pb.oval(0.5 + Math.cos(a) * 0.29, 0.225 + i * 0.004, 0.52 + Math.sin(a) * 0.29, 0.075, 0.07, 0.075, i % 2 ? dark : fur); }
      pb.cyl(0.14, 0.86, 0, 0.045, 0.085, TEAL, 18, 0.1); pb.cyl(0.14, 0.86, 0.035, 0.048, 0.08, [0.45, 0.3, 0.2], 18);
      break;
    }
    case 'neon': {
      for (const x of [0.14, W - 0.2]) { pb.box(x, 0, 0.3, x + 0.06, 2.2, 0.36, WOOD_D); pb.box(x - 0.02, 0, 0.08, x + 0.08, 0.06, 0.8, WOOD_D); pb.strut(x + 0.03, 0.05, 0.72, x + 0.03, 0.62, 0.35, 0.04, WOOD_D); }
      pb.box(0.08, 1.0, 0.32, W - 0.08, 2.16, 0.38, [0.12, 0.13, 0.16]); pb.box(0.05, 0.96, 0.31, W - 0.05, 1.0, 0.41, WOOD); pb.box(0.05, 2.16, 0.31, W - 0.05, 2.2, 0.41, WOOD);
      break;
    }
    case 'mirrorball': {
      pb.cyl(0.5, 0.3, 0, 0.05, 0.24, BLACK, 26); pb.cyl(0.5, 0.2, 0.05, 2.42, 0.026, STEEL, 12); pb.box(0.48, 2.38, 0.18, 0.52, 2.42, 0.66, STEEL); pb.cyl(0.5, 0.62, 2.25, 2.38, 0.006, STEEL_L, 6);
      pb.sphere(0.5, 1.97, 0.62, 0.268, [0.3, 0.31, 0.34], 1, 14);
      // square mirror tiles, each catching something slightly different
      for (let tone = 0; tone < 5; tone++) {
        const p: number[] = [], n: number[] = [], ix: number[] = [], uv: number[] = [], rows = 13, R = 0.28;
        for (let i = 1; i < rows; i++) {
          const th = (i / rows) * Math.PI, k = Math.max(4, Math.round(Math.sin(th) * 26));
          for (let j = 0; j < k; j++) {
            if ((i * 7 + j * 3 + ((i * j) % 4)) % 5 !== tone) continue;
            const ph = (j / k) * Math.PI * 2, d = new Vector3(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)), e = new Vector3(-Math.sin(ph), 0, Math.cos(ph)), f = Vector3.Cross(d, e), h = (Math.PI * R) / rows * 0.45, w = Math.min(h, (Math.PI * R * Math.sin(th)) / k * 0.9), o = p.length / 3;
            for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(0.5 + d.x * R + e.x * a * w + f.x * b * h, 1.97 + d.y * R + e.y * a * w + f.y * b * h, 0.62 + d.z * R + e.z * a * w + f.z * b * h); n.push(d.x, d.y, d.z); uv.push(0, 0); }
            ix.push(o, o + 1, o + 2, o, o + 2, o + 3, o, o + 2, o + 1, o, o + 3, o + 2);
          }
        }
        const m = new Mesh('p', pb.scene), v = new VertexData(); v.positions = p; v.normals = n; v.indices = ix; v.uvs = uv; v.applyToMesh(m);
        pb.col(m, [[1, 1, 1], [0.78, 0.86, 0.95], [0.6, 0.66, 0.74], [1, 0.9, 0.72], [0.82, 0.84, 0.9]][tone] as C);
      }
      break;
    }
    case 'reef': {
      pb.box(0.05, 0, 0.12, W - 0.05, 0.72, 0.88, WOOD_D); for (const x of [0.09, 1.02]) { pb.box(x, 0.06, 0.87, x + 0.89, 0.67, 0.895, WOOD); pb.box(x + (x < 1 ? 0.8 : 0.06), 0.3, 0.89, x + (x < 1 ? 0.825 : 0.085), 0.45, 0.915, STEEL); }
      pb.box(0.03, 0.72, 0.1, W - 0.03, 0.77, 0.9, BLACK); pb.box(0.03, 1.58, 0.1, W - 0.03, 1.68, 0.9, BLACK); pb.box(0.06, 0.77, 0.13, W - 0.06, 1.58, 0.86, [0.1, 0.3, 0.42]); for (const x of [0.05, W - 0.075]) pb.box(x, 0.77, 0.84, x + 0.025, 1.58, 0.875, BLACK);
      break;
    }
    case 'old_boulder': {
      // one big faceted lump with a couple of shoulders, lichen, and chalk where hands have been
      const rock = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, c: C, seed: number) => {
        const m = MeshBuilder.CreateIcoSphere('p', { radius: 1, subdivisions: 4, flat: true }, pb.scene), p = m.getVerticesData('position')!, h = (x: number, y: number, z: number) => Math.sin(x * 2.1 + seed) * Math.cos(y * 2.7 + seed * 2) + 0.6 * Math.sin(z * 3.3 + x * 1.7 + seed * 3) + 0.42 * Math.sin(x * 6.1 + y * 5.3 + seed) + 0.3 * Math.sin(z * 11 + y * 9 + seed) * Math.cos(x * 10 + seed) - 1.1 * Math.max(0, 0.16 - Math.abs(Math.sin(y * 3.1 + x * 1.3 + seed))) * 6;
        for (let i = 0; i < p.length; i += 3) { const k = 1 + 0.085 * h(p[i], p[i + 1], p[i + 2]), sq = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.78); p[i] = cx + sq(p[i]) * rx * k; p[i + 1] = Math.max(0, cy + sq(p[i + 1]) * ry * k); p[i + 2] = cz + sq(p[i + 2]) * rz * k; }
        m.updateVerticesData('position', p); const n: number[] = []; VertexData.ComputeNormals(p, m.getIndices()!, n); m.updateVerticesData('normal', n); pb.col(m, c);
        const q = m.getVerticesData('color')!; // each facet its own tone: lichen on top, damp at the foot, chalk at hand height
        for (let f = 0; f < p.length; f += 9) {
          const X = (p[f] + p[f + 3] + p[f + 6]) / 3, Y = (p[f + 1] + p[f + 4] + p[f + 7]) / 3, Z = (p[f + 2] + p[f + 5] + p[f + 8]) / 3, a = Math.sin(X * 5.1 + seed) * Math.cos(Z * 4.7 + Y * 3), b = Math.sin(f * 12.9898) * 0.5 + 0.5;
          const lichen = n[f + 1] > 0.45 && a > 0.25, chalk = Z > cz && Y > 0.9 && Y < 1.7 && Math.sin(X * 7 + 1) * Math.sin(Y * 8) > 0.55, k = 0.8 + 0.3 * b, t = lichen ? [1.0, 1.12, 0.72] : chalk ? [1.6, 1.62, 1.65] : [1, 1, 1], e = Math.min(1, 0.6 + Y * 0.5);
          for (let v = 0; v < 3; v++) for (let g = 0; g < 3; g++) q[((f / 3) + v) * 4 + g] = Math.min(1, q[((f / 3) + v) * 4 + g] * t[g] * k * e);
        }
        m.updateVerticesData('color', q);
      };
      rock(1.5, 0.95, 1.45, 1.05, 1.1, 0.95, [0.53, 0.5, 0.46], 1.3); rock(2.35, 0.45, 1.9, 0.52, 0.55, 0.62, [0.48, 0.46, 0.43], 4.1); rock(0.6, 0.3, 2.2, 0.42, 0.36, 0.4, [0.56, 0.53, 0.48], 7.7);
      for (const [x, z] of [[0.2, 0.5], [2.7, 0.6], [0.3, 2.75], [2.6, 2.75], [1.5, 2.8]]) for (let i = 0; i < 7; i++) pb.leaf(x, 0, z, i * 0.9 + x, 0.45 + (i % 3) * 0.2, 0.26 + (i % 2) * 0.1, 0.018, i % 2 ? GREEN : [0.46, 0.6, 0.3]);
      pb.box(1.1, 0, 2.72, 1.14, 0.55, 2.76, WOOD_D); pb.box(1.86, 0, 2.72, 1.9, 0.55, 2.76, WOOD_D); pb.box(1.05, 0.4, 2.76, 1.95, 0.68, 2.79, OAK); sheet(pb, 1.25, 0.44, 2.795, 0.5, 0.2, WHITE, 0);
      break;
    }
    case 'gold_biner': {
      const G: C = [1, 0.76, 0.3], G2: C = [0.95, 0.66, 0.2];
      pb.box(0.3, 0, 0.15, 1.7, 0.16, 0.85, [0.2, 0.22, 0.25]); pb.box(0.42, 0.16, 0.24, 1.58, 0.28, 0.76, [0.28, 0.3, 0.34]);
      // a D-shaped loop swept through points, thickest along the spine
      const pts: [number, number][] = [[0.62, 0.5], [0.72, 0.36], [0.95, 0.32], [1.2, 0.38], [1.36, 0.56], [1.42, 0.8], [1.4, 1.2], [1.36, 1.55], [1.28, 1.85], [1.08, 2.03], [0.84, 2.04], [0.66, 1.92], [0.58, 1.72], [0.56, 1.3], [0.58, 0.85]];
      const smoothP = Curve3.CreateCatmullRomSpline(pts.map(([x, y]) => new Vector3(x, y, 0.5)), 6, true).getPoints();
      const t = MeshBuilder.CreateTube('p', { path: smoothP, radius: 0.085, tessellation: 16 }, pb.scene); pb.col(t, G);
      pb.strut(1.41, 0.72, 0.5, 1.35, 1.62, 0.5, 0.15, G2); for (let i = 0; i < 9; i++) { const y = 0.86 + i * 0.05; pb.flat(1.415 - (y - 0.72) * 0.066, y, 0.5, 0.22, 0.03, i % 2 ? G : G2); } pb.spin(1.4, 0.66, 0.5, 0.05, 0.22, STEEL_L, 16);
      sheet(pb, 0.8, 0.175, 0.765, 0.4, 0.09, WHITE, 0);
      break;
    }
    default:
      pb.box(0.05, 0, 0.05, W - 0.05, 0.9, D - 0.05, [0.6, 0.6, 0.6]);
  }
}

// ---------------- goods on the shelves ----------------
const GOODS = 5;
const rgb = (h: string): C => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
function goods(pb: PB, kind: string) {
  const [item, n, by] = kind.split(':'), i = +n, br = by ? BRAND_BY_ID[by] : undefined;
  if (item === 'clothes') {
    // a jacket on a hanger, side on to the room; a brand hangs in its own colours
    const own = ([[0.86, 0.45, 0.25], [0.24, 0.46, 0.5], [0.9, 0.84, 0.72], [0.32, 0.36, 0.44], [0.93, 0.72, 0.28]] as C[])[i], A = br ? rgb(br.bg) : own, Bk = br ? rgb(br.ink) : own, c: C = br && i % 3 === 1 ? Bk : A, d: C = br ? (i % 3 === 1 ? A : Bk) : [own[0] * 0.75, own[1] * 0.75, own[2] * 0.75];
    pb.torus(0, 0.005, 0, 0.045, 0.008, STEEL_L); pb.strut(0, -0.02, 0, 0, -0.07, 0, 0.007, STEEL_L);
    pb.strut(0, -0.07, 0, 0, -0.12, 0.19, 0.012, WOOD); pb.strut(0, -0.07, 0, 0, -0.12, -0.19, 0.012, WOOD);
    pb.pillow(-0.04, -0.72, -0.2, 0.04, -0.08, 0.2, c, 0.45); pb.pillow(-0.036, -0.6, 0.15, 0.036, -0.1, 0.27, c, 0.5); pb.pillow(-0.036, -0.6, -0.27, 0.036, -0.1, -0.15, c, 0.5);
    pb.pillow(-0.044, -0.15, -0.09, 0.044, -0.045, 0.09, d, 0.5); pb.pillow(-0.043, -0.4, 0.05, 0.043, -0.33, 0.14, d, 0.3); pb.box(-0.003, -0.24, 0.27, 0.003, -0.14, 0.33, WHITE);
    return;
  }
  if (item === 'shoes') {
    const c = ([[0.9, 0.42, 0.2], [0.22, 0.5, 0.75], [0.93, 0.74, 0.26], [0.3, 0.6, 0.42], [0.68, 0.24, 0.28]] as C[])[i];
    for (const d of [-0.062, 0.062]) {
      pb.oval(d, 0.036, 0, 0.09, 0.045, 0.25, [0.12, 0.13, 0.14]); pb.oval(d, 0.062, -0.012, 0.086, 0.078, 0.22, c); pb.oval(d, 0.1, -0.058, 0.066, 0.07, 0.1, [c[0] * 0.75, c[1] * 0.75, c[2] * 0.75]);
      for (const z of [0.0, 0.035]) pb.box(d - 0.044, 0.085 - z * 0.4, z - 0.01, d + 0.044, 0.1 - z * 0.4, z + 0.012, [0.12, 0.13, 0.14]);
    }
  } else if (item === 'harness') {
    const c = ([[0.86, 0.42, 0.22], [0.2, 0.46, 0.62], [0.2, 0.22, 0.25], [0.32, 0.55, 0.42], [0.62, 0.24, 0.3]] as C[])[i];
    pb.box(-0.005, -0.09, -0.005, 0.005, 0.02, 0.005, STEEL_L);
    pb.torus(0, -0.23, 0, 0.27, 0.05, [0.16, 0.18, 0.21]); pb.torus(0, -0.23, 0.02, 0.27, 0.022, c);
    for (const d of [-0.075, 0.075]) { pb.torus(d, -0.47, 0.01, 0.15, 0.036, [0.16, 0.18, 0.21]); pb.torus(d, -0.47, 0.026, 0.15, 0.016, c); }
    pb.box(-0.014, -0.42, 0.015, 0.014, -0.33, 0.03, c); pb.box(0.09, -0.3, 0.02, 0.15, -0.2, 0.024, WHITE);
  } else {
    if (i === 0 || i === 1) { const c = ([[0.24, 0.5, 0.53], [0.86, 0.46, 0.26]] as C[])[i]; pb.cyl(0, 0, 0, 0.15, 0.06, c, 16, 0.069); pb.flat(0, 0.15, 0, 0.13, 0.022, [0.94, 0.91, 0.84]); pb.oval(0, 0.075, 0.063, 0.05, 0.05, 0.02, [0.94, 0.91, 0.84]); }
    else if (i === 2) { pb.cyl(0, 0, 0, 0.16, 0.064, [0.95, 0.93, 0.88], 16); pb.cyl(0, 0, 0.16, 0.185, 0.067, [0.86, 0.42, 0.22], 16); pb.cyl(0, 0, 0.04, 0.115, 0.0655, [0.2, 0.42, 0.46], 16); }
    else if (i === 3) for (let k = 0; k < 3; k++) pb.flat(0.0, 0.022 + k * 0.042, 0, 0.1, 0.044, [[0.94, 0.9, 0.82], [0.86, 0.46, 0.26], [0.94, 0.9, 0.82]][k] as C);
    else { pb.cyl(0, 0, 0, 0.1, 0.045, STEEL, 12); for (let k = 0; k < 5; k++) { pb.cyl(Math.cos(k * 1.3) * 0.024, Math.sin(k * 1.3) * 0.024, 0.03, 0.22, 0.007, WOOD, 6); pb.oval(Math.cos(k * 1.3) * 0.026, 0.23, Math.sin(k * 1.3) * 0.026, 0.024, 0.04, 0.024, BLACK); } }
  }
}
/** Where each item sits on its fixture: x, y, z and which design. */
function slotsFor(type: string): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  if (type === 'shop_shelf') for (let k = 0; k < 3; k++) for (let i = 0; i < 5; i++) out.push([0.24 + i * 0.38, 0.762 + k * 0.4, 0.26, (i * 2 + k) % GOODS]);
  if (type === 'shop_harness') for (let k = 0; k < 2; k++) for (let i = 0; i < 5; i++) out.push([0.26 + i * 0.37, 1.82 - k * 0.79, 0.5, (i + k * 2) % GOODS]);
  if (type === 'shop_clothes') for (let i = 0; i < 12; i++) out.push([0.22 + i * 0.141, 1.475, 0.45, (i * 2) % GOODS]);
  if (type === 'shop_chalk') for (let k = 0; k < 4; k++) for (let i = 0; i < 6; i++) out.push([0.22 + i * 0.312, 0.163 + k * 0.34, 0.33 - k * 0.02, k === 0 ? 2 : k === 1 ? (i % 2 ? 3 : 2) : k === 2 ? i % 2 : i % 3 ? i % 2 : 4]);
  return out;
}

/** Lettering: text, x, y, z, width, height, colour. */
const SIGNS: Record<string, [string, number, number, number, number, number, string]> = {
  shop_shelf: ['CLIMBING SHOES', 1, 1.94, 0.136, 1.5, 0.12, '#f3e3c2'],
  shop_clothes: ['WARM THINGS', 1, 1.8, 0.17, 1.1, 0.17, '#fbefd6'],
  shop_harness: ['HARNESSES', 1, 2.015, 0.356, 1.0, 0.15, '#fbefd6'],
  taproom: ['POUR YOUR OWN', 2, 2.26, 0.184, 2.3, 0.26, '#f5c270'],
  send_bell: ['SEND BELL', 0.3, 1.44, 0.503, 0.3, 0.09, '#fbefd6'],
  resole: ['SHOE HOSPITAL', 1, 1.73, 0.134, 1.3, 0.17, '#fbefd6'],
  pizza_counter: ['WOOD-FIRED PIZZA', 2.83, 2.25, 0.419, 1.7, 0.16, '#f5c270'],
};

/** Lit faces: neon tubes and the aquarium. Drawn once, glowing, facing the front. */
const GLOWS: Record<string, { x: number; y: number; z: number; w: number; h: number; yaw?: number; draw: (c: CanvasRenderingContext2D, W: number, H: number) => void }> = {
  // light behind the cans
  vending: { x: 0.41, y: 1.175, z: 0.7715, w: 0.58, h: 1.15, draw(c, W, H) {
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#fff6df'); g.addColorStop(0.25, '#cfe3e6'); g.addColorStop(1, '#6f9099'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 4; i++) { const y = H * (0.02 + i * 0.235), q = c.createLinearGradient(0, y, 0, y + H * 0.1); q.addColorStop(0, '#ffffffcc'); q.addColorStop(1, '#ffffff00'); c.fillStyle = q; c.fillRect(0, y, W, H * 0.1); }
  } },
  // the check-in screen, facing whoever is behind the counter
  desk: { x: 1.31, y: 1.43, z: 1.492, w: 0.58, h: 0.33, yaw: 0, draw(c, W, H) {
    const r = (x: number, y: number, w: number, h: number, k: string, q = 6) => { c.fillStyle = k; c.beginPath(); c.roundRect(x * W, y * H, w * W, h * H, q); c.fill(); };
    r(0, 0, 1, 1, '#f1eee6', 0); r(0, 0, 0.2, 1, '#1f4a52', 0); r(0.2, 0, 0.8, 0.15, '#ffffff', 0); r(0.24, 0.05, 0.3, 0.05, '#c9c3b6');
    for (let i = 0; i < 5; i++) r(0.03, 0.2 + i * 0.13, 0.14, 0.05, i === 1 ? '#f2994a' : '#4d7f86');
    for (let i = 0; i < 3; i++) { r(0.24 + i * 0.25, 0.2, 0.22, 0.2, ['#f2994a', '#4fae9f', '#e6bf5a'][i], 10); r(0.26 + i * 0.25, 0.25, 0.1, 0.05, '#ffffffcc'); }
    for (let i = 0; i < 4; i++) { r(0.24, 0.47 + i * 0.125, 0.72, 0.095, '#ffffff', 8); c.fillStyle = ['#d9795d', '#5b8fb0', '#7aa368', '#a77bb0'][i]; c.beginPath(); c.arc(0.275 * W, (0.518 + i * 0.125) * H, 0.032 * H, 0, 7); c.fill(); r(0.31, 0.5 + i * 0.125, 0.18 + (i % 2) * 0.07, 0.035, '#8b8578'); r(0.86, 0.495 + i * 0.125, 0.07, 0.045, i === 2 ? '#f2c14e' : '#6fbf8b'); }
  } },
  neon: { x: 1.5, y: 1.58, z: 0.392, w: 2.7, h: 1.1, draw(c, W, H) {
    c.fillStyle = '#15161c'; c.fillRect(0, 0, W, H); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = c.lineCap = 'round';
    const tube = (path: () => void, hue: string) => { for (const [w, a] of [[34, 0.1], [20, 0.18], [11, 0.55]]) { c.globalAlpha = a; c.strokeStyle = hue; c.lineWidth = w; path(); } c.globalAlpha = 1; c.strokeStyle = '#fff4e4'; c.lineWidth = 4; path(); };
    c.font = `italic 700 ${H * 0.5}px Georgia, serif`; c.shadowColor = '#ff5a26'; c.fillStyle = '#ffd9b8'; for (const b of [46, 26, 12, 5]) { c.shadowBlur = b; c.fillText('Send it', W * 0.42, H * 0.46); } c.shadowBlur = 0;
    tube(() => { c.beginPath(); c.moveTo(W * 0.17, H * 0.84); c.quadraticCurveTo(W * 0.42, H * 0.74, W * 0.66, H * 0.82); c.stroke(); }, '#39c6d6');
    tube(() => { c.beginPath(); c.moveTo(W * 0.72, H * 0.76); c.lineTo(W * 0.82, H * 0.28); c.lineTo(W * 0.87, H * 0.52); c.lineTo(W * 0.9, H * 0.42); c.lineTo(W * 0.965, H * 0.76); c.stroke(); }, '#39c6d6');
  } },
  reef: { x: 1, y: 1.175, z: 0.868, w: 1.84, h: 0.8, draw(c, W, H) {
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#6fd8ea'); g.addColorStop(0.5, '#1f86ad'); g.addColorStop(1, '#0d4468'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.globalAlpha = 0.16; c.fillStyle = '#fff'; for (let i = 0; i < 6; i++) { const x = W * (0.08 + i * 0.17); c.beginPath(); c.moveTo(x, 0); c.lineTo(x + W * 0.05, 0); c.lineTo(x - W * 0.02, H); c.lineTo(x - W * 0.12, H); c.fill(); } c.globalAlpha = 1;
    c.fillStyle = '#d9c79a'; c.beginPath(); c.moveTo(0, H); for (let i = 0; i <= 20; i++) c.lineTo((W * i) / 20, H * (0.88 + 0.03 * Math.sin(i * 1.3))); c.lineTo(W, H); c.fill();
    const blob = (x: number, y: number, r: number, k: string) => { c.fillStyle = k; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
    for (let i = 0; i < 26; i++) { const x = W * (((i * 37) % 100) / 100), r = H * (0.04 + ((i * 7) % 5) * 0.016), k = ['#e8604c', '#f2a03d', '#c95aa0', '#7a5bc4', '#f2cf63'][i % 5]; for (let q = 0; q < 6; q++) blob(x + Math.cos(q * 1.05) * r * 0.8, H * 0.86 - r * (0.6 + (q % 3) * 0.6), r * 0.55, k); }
    c.lineWidth = H * 0.018; c.strokeStyle = '#3fae6a'; for (let i = 0; i < 9; i++) { const x = W * (0.05 + i * 0.115); c.beginPath(); c.moveTo(x, H * 0.9); c.bezierCurveTo(x + 14, H * 0.7, x - 14, H * 0.55, x + 8, H * (0.38 + (i % 3) * 0.1)); c.stroke(); }
    for (let i = 0; i < 11; i++) { const x = W * (0.1 + ((i * 29) % 80) / 100), y = H * (0.16 + ((i * 17) % 50) / 100), s = H * (0.045 + (i % 3) * 0.014), d = i % 2 ? 1 : -1, k = ['#ffb03a', '#ffe36b', '#ff7a59', '#e9f6ff'][i % 4]; c.fillStyle = k; c.beginPath(); c.ellipse(x, y, s * 1.5, s * 0.8, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(x - d * s * 1.2, y); c.lineTo(x - d * s * 2.3, y - s * 0.8); c.lineTo(x - d * s * 2.3, y + s * 0.8); c.fill(); if (i % 2) { c.fillStyle = '#fff'; c.fillRect(x - s * 0.2, y - s * 0.75, s * 0.35, s * 1.5); } blob(x + d * s * 0.9, y - s * 0.15, s * 0.16, '#111'); }
  } },
};
GLOWS.podcast = { x: 1.5, y: 2.36, z: 1.966, w: 1.0, h: 0.2, draw(c, W, H) { c.fillStyle = '#2a0d10'; c.fillRect(0, 0, W, H); c.fillStyle = '#ff5b4d'; c.shadowColor = '#ff2a1a'; c.shadowBlur = 26; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `900 ${H * 0.62}px system-ui, sans-serif`; c.fillText('ON AIR', W * 0.54, H * 0.53); c.beginPath(); c.arc(W * 0.16, H * 0.5, H * 0.17, 0, 7); c.fill(); } };
GLOWS.taproom = { x: 0.306, y: 1.175, z: 1.22, w: 0.2, h: 0.2, yaw: -Math.PI / 2, draw(c, W, H) { c.fillStyle = '#0f3a40'; c.fillRect(0, 0, W, H); c.fillStyle = '#f5c270'; for (let i = 0; i < 6; i++) c.fillRect(W * 0.1, H * (0.12 + i * 0.13), W * (0.5 + (i % 3) * 0.13), H * 0.06); } };
/** where a brand's name goes on a shop fixture: x, y, z, width, height */
const LABEL: Record<string, [number, number, number, number, number]> = { shop_shelf: [1, 1.94, 0.136, 1.7, 0.16], shop_harness: [1, 2.015, 0.356, 1.16, 0.22], shop_clothes: [1, 1.8, 0.17, 1.4, 0.3], shop_chalk: [1, 1.68, 0.3, 0.7, 0.26] };
GLOWS.shop_counter = { ...GLOWS.desk, x: 0.63, y: 1.32, z: 1.221, w: 0.41, h: 0.25 };
/** Props that aren't painted timber or plastic. */
const SPECIAL: Record<string, { rough: number; metal: number }> = { gold_biner: { rough: 0.22, metal: 0.85 }, mirrorball: { rough: 0.16, metal: 0.8 } };

interface Pop { m: InstancedMesh; t: number }

/** Bags, bottles and shoes that people leave at the edge of the mats. */
export function clutter(scene: Scene, mats: MatLib, spots: { x: number; y: number; z: number; yaw: number; k: number }[]) {
  if (!spots.length) return null;
  const all: Mesh[] = [];
  const BAGS: C[] = [[0.3, 0.44, 0.38], [0.72, 0.32, 0.22], [0.23, 0.34, 0.46], [0.86, 0.62, 0.26], [0.35, 0.36, 0.39]];
  const CUPS: C[] = [[0.86, 0.44, 0.24], [0.3, 0.58, 0.6], [0.92, 0.9, 0.84], [0.2, 0.22, 0.25]];
  for (const s of spots) {
    const pb = new PB(scene), k = s.k, c = BAGS[k % 5], d: C = [c[0] * 0.78, c[1] * 0.78, c[2] * 0.78];
    pb.oval(0, 0.19, 0, 0.32, 0.4, 0.24, c, -0.12); pb.oval(0, 0.13, 0.11, 0.24, 0.2, 0.1, d, -0.1); pb.oval(0, 0.33, 0.02, 0.27, 0.15, 0.2, d, -0.1);
    const b = CUPS[k % 4]; pb.cyl(0.31, 0.05, 0, 0.2, 0.036, b, 12); pb.cyl(0.31, 0.05, 0.2, 0.235, 0.024, STEEL, 10);
    if (k % 2) for (const o of [0, 0.115]) { const w = CUPS[(k + 2) % 4]; pb.oval(-0.36 + o, 0.045, 0.1, 0.095, 0.08, 0.27, w, 0, 0.25); pb.oval(-0.36 + o, 0.02, 0.1, 0.1, 0.035, 0.285, WHITE, 0, 0.25); }
    if (k % 3 === 0) { pb.cyl(-0.06, 0.34, 0, 0.12, 0.055, BRAND, 14, 0.062); pb.flat(-0.06, 0.12, 0.34, 0.12, 0.018, WHITE); }
    if (k % 3 === 1) { pb.box(0.12, 0, 0.27, 0.5, 0.035, 0.47, [0.93, 0.9, 0.83]); pb.box(0.15, 0.035, 0.29, 0.47, 0.055, 0.45, CUPS[(k + 1) % 4]); }
    const m = pb.build('clutter'); m.rotation.y = s.yaw; m.position.set(s.x, s.y, s.z); m.bakeCurrentTransformIntoVertices(); all.push(m);
  }
  const m = Mesh.MergeMeshes(all, true, true)!; m.name = 'clutter'; m.material = mats.get('joinery'); m.isPickable = false; m.receiveShadows = true;
  return m;
}

export class PropRenderer {
  private src = new Map<string, Mesh>();
  private inst = new Map<number, InstancedMesh>();
  private mat: PBRMaterial;
  private sig = new Map<number, string>();
  private goodsSrc = new Map<string, Mesh>();
  private stock = new Map<number, InstancedMesh[]>();
  private glow = new Map<number, Mesh>();
  private glowMat: StandardMaterial;
  private pops: Pop[] = [];
  private first = true;
  private time = 0;
  /** called where something has just been built */
  onBuilt: ((x: number, z: number, w: number, d: number) => void) | null = null;
  /** is somebody on it right now? */
  busy: (id: number) => boolean = () => false; private movers = new Map<number, Moving>();
  constructor(private scene: Scene, private shadow: ShadowGenerator, private mats: MatLib) {
    this.mat = mats.get('joinery');
    const g = this.glowMat = new StandardMaterial('embers', scene);
    g.disableLighting = true; g.emissiveColor = new Color3(1, 0.48, 0.12); g.alpha = 0.9;
  }
  reset() { this.first = true; }
  source(type: string) {
    let s = this.src.get(type);
    if (!s) {
      const pb = new PB(this.scene);
      model(pb, type);
      s = pb.build('prop_' + type);
      const sp = SPECIAL[type]; if (sp) { const m = new PBRMaterial('prop ' + type, this.scene); m.albedoColor = new Color3(1, 1, 1); m.roughness = sp.rough; m.metallic = sp.metal; finishOf(m, { coat: 0.6 }); s.material = m; } else s.material = this.mat;
      s.receiveShadows = true;
      s.isPickable = true;
      s.setEnabled(false);
      this.src.set(type, s);
    }
    return s;
  }
  private signs = new Map<string, Mesh>();
  private sign(type: string) {
    let m = this.signs.get(type);
    if (!m) {
      const [text, , , , w, h, colour] = SIGNS[type], H = 96, W = Math.round((H * w) / h);
      const t = new DynamicTexture('sign', { width: W, height: H }, this.scene, true), c = t.getContext() as CanvasRenderingContext2D;
      c.clearRect(0, 0, W, H); c.fillStyle = colour; c.textAlign = 'center'; c.textBaseline = 'middle';
      let f = 84; do { c.font = `800 ${f}px system-ui, sans-serif`; f -= 2; } while (c.measureText(text).width > W * 0.98 && f > 12);
      c.fillText(text, W / 2, H / 2 + 5); t.update(); t.hasAlpha = true;
      const mat = new PBRMaterial('sign', this.scene); mat.albedoTexture = t; mat.useAlphaFromAlbedoTexture = true; mat.transparencyMode = 2; mat.roughness = 0.8; mat.metallic = 0;
      m = MeshBuilder.CreatePlane('sign', { width: w, height: h }, this.scene); m.material = mat; m.isPickable = false; m.setEnabled(false);
      this.signs.set(type, m);
    }
    return m;
  }
  private glows = new Map<string, Mesh>();
  private lit(type: string) {
    let m = this.glows.get(type);
    if (!m) {
      const d = GLOWS[type], H = 384, W = Math.round((H * d.w) / d.h), t = new DynamicTexture('glow', { width: W, height: H }, this.scene, true);
      d.draw(t.getContext() as CanvasRenderingContext2D, W, H); t.update(); t.anisotropicFilteringLevel = 8;
      const mat = new StandardMaterial('glow', this.scene); mat.disableLighting = true; mat.emissiveTexture = t; mat.emissiveColor = Color3.Black(); mat.specularColor = Color3.Black(); mat.diffuseColor = Color3.Black();
      m = MeshBuilder.CreatePlane('glow', { width: d.w, height: d.h }, this.scene); m.material = mat; m.isPickable = false; m.setEnabled(false); this.glows.set(type, m);
    }
    return m;
  }
  private worn = new Map<number, string>(); private logos = new Map<string, Mesh>();
  private logo(id: string, w: number, h: number) {
    const key = `${id}|${w}`; let m = this.logos.get(key); if (m) return m;
    const b = BRAND_BY_ID[id], H = 128, W = Math.round((H * w) / h), t = new DynamicTexture('logo', { width: W, height: H }, this.scene, true), c = t.getContext() as CanvasRenderingContext2D; c.fillStyle = b.bg; c.fillRect(0, 0, W, H); drawLogo(c, b, W / 2, H / 2, W * 0.9, H * 0.76); t.update(); t.anisotropicFilteringLevel = 8;
    const mat = new PBRMaterial('logo', this.scene); mat.albedoTexture = t; mat.roughness = 0.6; mat.metallic = 0;
    m = MeshBuilder.CreatePlane('logo', { width: w, height: h }, this.scene); m.material = mat; m.isPickable = false; m.setEnabled(false); this.logos.set(key, m); return m;
  }
  private good(kind: string) {
    let s = this.goodsSrc.get(kind);
    if (!s) {
      const pb = new PB(this.scene);
      goods(pb, kind);
      s = pb.build('goods_' + kind); s.material = this.mat; s.receiveShadows = true; s.isPickable = false; s.setEnabled(false);
      this.goodsSrc.set(kind, s);
    }
    return s;
  }
  sync(objs: PlacedObject[]) {
    const keep = new Set<number>();
    let order = 0;
    for (const o of objs) {
      keep.add(o.id);
      const sig = `${o.type}|${o.x}|${o.z}|${o.rot}|${o.brand ?? ''}`;
      let m = this.inst.get(o.id);
      if (m && this.sig.get(o.id) === sig) continue;
      const def = OBJ_BY_ID[o.type];
      if (m && this.worn.get(o.id) !== (o.brand ?? '')) { m.dispose(false); this.inst.delete(o.id); this.stock.delete(o.id); m = undefined; }
      if (!m) {
        this.worn.set(o.id, o.brand ?? '');
        m = this.source(o.type).createInstance('obj' + o.id);
        m.metadata = { kind: 'object', id: o.id };
        m.isPickable = true;
        this.shadow.addShadowCaster(m,false);
        this.inst.set(o.id, m);
        for (const [x, y, z, k] of slotsFor(o.type)) {
          const g = this.good(`${def.sells!.item}:${k}${def.sells!.item === 'clothes' && o.brand ? ':' + o.brand : ''}`).createInstance('good');
          g.parent = m; g.position.set(x, y, z); g.isPickable = false; g.rotation.y = def.sells!.item === 'shoes' ? 0.25 * Math.sin(x * 9 + y) : 0;
          this.shadow.addShadowCaster(g);
          const list = this.stock.get(o.id); if (list) list.push(g); else this.stock.set(o.id, [g]);
        }
        const sg = SIGNS[o.type];
        const lb = LABEL[o.type]; if (lb && o.brand) { const q = this.logo(o.brand, lb[3], lb[4]).createInstance('logo'); q.parent = m; q.position.set(lb[0], lb[1], lb[2]); q.rotation.y = Math.PI; q.isPickable = false; }
        else if (sg && sg[0]) { const q = this.sign(o.type).createInstance('sign'); q.parent = m; q.position.set(sg[1], sg[2], sg[3]); q.rotation.y = Math.PI; q.isPickable = false; }
        const gl = GLOWS[o.type]; if (gl) { const q = this.lit(o.type).createInstance('glow'); q.parent = m; q.position.set(gl.x, gl.y, gl.z); q.rotation.y = gl.yaw ?? Math.PI; q.isPickable = false; }
        const mv = extraParts(this.scene, this.mats, o.type, m, this.shadow); if (mv) this.movers.set(o.id, mv);
        if (o.type === 'pizza_counter') {
          const g = MeshBuilder.CreateDisc('fire', { radius: 0.2, tessellation: 20, arc: 0.5, sideOrientation: Mesh.DOUBLESIDE }, this.scene);
          g.material = this.glowMat; g.parent = m; g.position.set(1.273, 1.01, 0.66); g.rotation.y = -Math.PI / 2; g.isPickable = false; this.glow.set(o.id, g);
        }
      }
      if (!this.first) { this.pops.push({ m, t: -0.09 * order++ }); m.scaling.setAll(0.001); const r = o.rot % 2 ? [def.d, def.w] : [def.w, def.d]; this.onBuilt?.(o.x + r[0] / 2, o.z + r[1] / 2, r[0], r[1]); }
      const p = localToWorldXZ({ x: o.x, z: o.z, rot: o.rot, w: def.w, d: def.d }, 0, 0);
      m.position.set(p.x, 0, p.z);
      m.rotation.y = rotYaw(o.rot);
      m.setEnabled(true);
      this.sig.set(o.id, sig);
    }
    for (const [id, m] of this.inst) if (!keep.has(id)) { m.dispose(false); this.inst.delete(id); this.sig.delete(id); this.stock.delete(id); this.glow.delete(id); this.movers.delete(id); }
    this.pops = this.pops.filter((q) => !q.m.isDisposed());
    this.first = false;
    this.restock(objs);
  }
  /** Show exactly as many goods on each fixture as are in stock. */
  restock(objs: PlacedObject[]) {
    for (const o of objs) {
      const list = this.stock.get(o.id);
      if (!list) continue;
      const n = onShelf(o);
      list.forEach((g, i) => {
        const on = i < n;
        if (g.isEnabled(false) !== on) g.setEnabled(on);
      });
    }
  }
  /** Things drop into place with a small bounce; the oven flickers. */
  step(dt: number) {
    this.time += dt;
    if (dt > 0) for (const [id, m] of this.movers) m.step(dt, this.busy(id));
    if (this.glow.size) { const f = 0.82 + 0.1 * Math.sin(this.time * 9) + 0.08 * Math.sin(this.time * 23.7); this.glowMat.emissiveColor.set(f, 0.46 * f, 0.1 * f); for (const g of this.glow.values()) g.scaling.y = 0.82 + 0.16 * Math.sin(this.time * 7.3); }
    for (const p of this.pops) {
      p.t += dt;
      if (p.t < 0) continue;
      const k = Math.min(1, p.t / 0.5), e = easeOutBack(k);
      p.m.scaling.set(0.72 + 0.28 * e, Math.max(0.02, e), 0.72 + 0.28 * e);
      p.m.position.y = (1 - smooth(k * 1.6)) * 0.5;
      if (k >= 1) { p.m.scaling.setAll(1); p.m.position.y = 0; }
    }
    this.pops = this.pops.filter((q) => q.t < 0.5);
  }
  mesh(id: number) { return this.inst.get(id); }
  /** Ghost preview mesh (non-instanced clone). */
  ghost(type: string) {
    const g = this.source(type).clone('ghost_' + type, null, true)!;
    g.setEnabled(true);
    g.isPickable = false;
    return g;
  }
}

// One merged street prop, parked outside the buildable footprint.
export function doubleDecker(scene:Scene,mats:MatLib) {
  const pb=new PB(scene);
  const paint:C=[0.76,0.16,0.13], pane:C=[0.19,0.255,0.302];
  const belt:C=[0.94,0.81,0.61];
  pb.box(-1.16,0.34,-4.68,1.16,4.05,4.68,paint);
  pb.box(-1.09,4.05,-4.61,1.09,4.17,4.61,paint);
  pb.box(-0.96,4.17,-4.48,0.96,4.24,4.48,paint);
  for(const d of [-1,1]){
    for(const z of [-2.94,2.93]) {
      pb.bar(1.057*d,1.197*d,0.463,z,0.464,BLACK,18);
      pb.bar(1.196*d,1.21*d,0.463,z,0.267,STEEL_L,16);
      pb.bar(1.209*d,1.217*d,0.463,z,0.158,STEEL,16);
    }
    const side=(y:number,h:number,z:number,l:number,c:C,offset=0)=>{
      pb.box(d*(1.157+offset),y,z,d*(1.173+offset),y+h,z+l,c);
    };
    for(const y of [1.03,2.83]){
      side(y,1.052,-4.48,8.96,STEEL);
      for(let j=0;j<8;j++)side(y+0.07,0.92,-4.41+1.116*j,1.031,pane,0.015);
    }
    side(2.58,0.067,-4.62,9.24,belt);
    side(0.47,1.62,3.46,1.06,BLACK,0.024);
    for(const z of [3.53,4.03])side(0.63,1.36,z,0.43,pane,0.039);
    const end=(x:number,y:number,w:number,h:number,c:C,offset=0)=>{
      pb.box(x,y,d*(4.676+offset),x+w,y+h,d*(4.707+offset),c);
    };
    end(-1.12,0.36,2.24,0.17,STEEL);
    for(const y of [1.04,2.83]){
      end(-1.07,y,2.14,1.075,BLACK);
      for(const x of [-1.01,0.025]) end(x,y+0.058,0.984,0.957,pane,0.028);
    }
    end(-0.76,2.19,1.52,0.35,BLACK);
    end(-0.62,2.34,0.82,0.049,belt,0.032);
    end(-0.62,2.26,0.45,0.038,belt,0.032);
    for(const x of [-0.94,0.74]) end(x,0.69,0.2,0.13,d>0?WHITE:BRAND);
    end(-0.25,0.58,0.5,0.129,belt);
  }
  const bus=pb.build('Hackney bus');
  bus.material=mats.get('joinery');
  bus.isPickable=false;
  bus.receiveShadows=true;
  return bus;
}
