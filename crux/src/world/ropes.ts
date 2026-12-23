// The ropes in 3D. How they hang and swing is worked out in ropePhysics.ts; here every rope on screen
// is drawn as one mesh that is rebuilt each frame.
import { Mesh, MeshBuilder, PBRMaterial, Vector3, VertexBuffer, VertexData, type InstancedMesh, type Scene, type ShadowGenerator } from '@babylonjs/core';
import { V3, clamp } from '../util/math';
import { RopeWork, type RGB, type Strand } from './ropePhysics';

const SIDES = 6;

/** Rope flaked into a heap: loops of about the same size, each a little off the last, with the tail trailing out. */
export function ropeHeap(seed: number, turns = 9, size = 0.17) {
  const out: Vector3[] = [], N = 26;
  for (let i = 0; i <= turns * N; i++) {
    const t = i / N, a = t * Math.PI * 2, k = Math.sin(t * 2.4 + seed) * 0.5 + Math.sin(t * 1.1 + seed * 2.3) * 0.5;
    const r = size * (0.92 + 0.2 * k), sp = t * 0.83 + seed, cx = Math.cos(sp * 2.4) * size * 0.26, cz = Math.sin(sp * 2.4) * size * 0.22, ex = 1.18 + 0.14 * Math.sin(sp);
    // strands lie over one another near the middle of the heap, and settle at the edges
    out.push(new Vector3(cx + Math.cos(a) * r * ex, 0.014 + (t / turns) * 0.05 + 0.011 * (1 + Math.sin(a * 2 + t * 1.7)), cz + Math.sin(a) * r));
  }
  const e = out[out.length - 1], p = out[out.length - 2], d = new Vector3(e.x - p.x, 0, e.z - p.z).normalize();
  for (let i = 1; i <= 12; i++) out.push(new Vector3(e.x + d.x * i * 0.03 + d.z * i * i * 0.0022, Math.max(0.014, e.y - i * 0.0075), e.z + d.z * i * 0.03 - d.x * i * i * 0.0022));
  return out;
}

export class Ropes extends RopeWork {
  private mesh: Mesh;
  private pos = new Float32Array(0); private nor = new Float32Array(0); private col = new Float32Array(0); private idx = new Uint32Array(0);
  private cap = 0; private nv = 0; private ni = 0; private grown = true;
  private coilSrc: Mesh; private coils: InstancedMesh[] = []; private nc = 0;

  constructor(scene: Scene, private shadow?: ShadowGenerator) {
    super();
    const m = this.mesh = new Mesh('ropes', scene);
    const mat = new PBRMaterial('liveRope', scene); mat.roughness = 0.78; mat.metallic = 0; mat.backFaceCulling = false;
    m.material = mat; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.receiveShadows = true; m.setEnabled(false);
    shadow?.addShadowCaster(m);
    // a loose pile of rope at the belayer's feet
    const pts = ropeHeap(3);
    this.coilSrc = MeshBuilder.CreateTube('coil', { path: pts, radius: 0.0125, tessellation: 6 }, scene);
    const cm = new PBRMaterial('coilMat', scene); cm.roughness = 0.8; cm.metallic = 0;
    this.coilSrc.material = cm; this.coilSrc.registerInstancedBuffer(VertexBuffer.ColorKind, 4); this.coilSrc.isPickable = false; this.coilSrc.setEnabled(false);
  }

  protected begin() { this.nv = 0; this.ni = 0; this.nc = 0; }
  protected end() { this.flush(); for (let i = this.nc; i < this.coils.length; i++) this.coils[i].setEnabled(false); }

  protected coil(p: V3, seed: number, c: RGB, size: number) {
    let m = this.coils[this.nc++];
    if (!m) { m = this.coilSrc.createInstance('coil' + this.nc); m.isPickable = false; this.shadow?.addShadowCaster(m); this.coils.push(m); }
    m.setEnabled(true); m.position.set(p.x, p.y - 0.012, p.z); m.rotation.y = seed; m.scaling.setAll(size); m.instancedBuffers.color = { asArray: () => [c[0], c[1], c[2], 1], toArray: (a: number[], o: number) => { a[o] = c[0]; a[o + 1] = c[1]; a[o + 2] = c[2]; a[o + 3] = 1; } } as any;
  }

  /** A ball where the rope bends round metal, so two lengths meeting there read as one. */
  protected turn(at: V3, col: RGB, r: number) {
    const R = 5, nv = (R + 1) * SIDES, ni = R * SIDES * 6;
    if (this.nv + nv > this.cap || this.ni + ni > this.idx.length) this.grow(nv, ni);
    const base = this.nv;
    for (let k = 0; k <= R; k++) for (let q = 0; q < SIDES; q++) {
      const e = (k / R) * Math.PI, a = (q / SIDES) * Math.PI * 2, x = Math.sin(e) * Math.cos(a), y = Math.cos(e), z = -Math.sin(e) * Math.sin(a), o = this.nv * 3, j = this.nv * 4;
      this.pos[o] = at.x + x * r; this.pos[o + 1] = at.y + y * r; this.pos[o + 2] = at.z + z * r;
      this.nor[o] = x; this.nor[o + 1] = y; this.nor[o + 2] = z;
      this.col[j] = col[0]; this.col[j + 1] = col[1]; this.col[j + 2] = col[2]; this.col[j + 3] = 1; this.nv++;
      if (!k) continue;
      const b = base + (k - 1) * SIDES + q, c = base + (k - 1) * SIDES + ((q + 1) % SIDES), d = b + SIDES, f = c + SIDES, I = this.idx, i = this.ni;
      I[i] = b; I[i + 1] = d; I[i + 2] = c; I[i + 3] = c; I[i + 4] = d; I[i + 5] = f; this.ni += 6;
    }
  }

  private grow(nv: number, ni: number) {
    this.cap = Math.max(4096, Math.ceil((this.nv + nv) * 1.6));
    const p = new Float32Array(this.cap * 3); p.set(this.pos); this.pos = p;
    const n = new Float32Array(this.cap * 3); n.set(this.nor); this.nor = n;
    const c = new Float32Array(this.cap * 4); c.set(this.col); this.col = c;
    const i = new Uint32Array(Math.max(this.cap * 6, this.ni + ni)); i.set(this.idx); this.idx = i;
    this.grown = true;
  }

  /** Round (or flattened) tube through the points, smoothed with a spline. */
  protected tube(s: Strand, col: RGB, r: number, flat = 1) {
    const sub = s.n > 6 ? 2 : 1, m = (s.n - 1) * sub + 1, p = s.p, n = s.n;
    if (this.nv + m * SIDES > this.cap || this.ni + m * SIDES * 6 > this.idx.length) this.grow(m * SIDES, m * SIDES * 6);
    const base = this.nv;
    let ux = 0.3, uy = 0, uz = 0.95;
    let px = 0, py = 0, pz = 0;
    const at = (i: number, j: number) => p[clamp(i, 0, n - 1) * 3 + j];
    const ev = (t: number, j: number) => { const i = Math.min(n - 2, Math.floor(t)), f = t - i, a = at(i - 1, j), b = at(i, j), c = at(i + 1, j), d = at(i + 2, j); return sub === 1 && f === 0 ? b : 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); };
    for (let k = 0; k < m; k++) {
      const t = k / sub, x = t >= n - 1 ? at(n - 1, 0) : ev(t, 0), y = t >= n - 1 ? at(n - 1, 1) : ev(t, 1), z = t >= n - 1 ? at(n - 1, 2) : ev(t, 2);
      const i = Math.min(n - 2, Math.floor(t));
      let tx = at(i + 1, 0) - at(i, 0), ty = at(i + 1, 1) - at(i, 1), tz = at(i + 1, 2) - at(i, 2);
      if (k) { tx += x - px; ty += y - py; tz += z - pz; }
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      const d = ux * tx + uy * ty + uz * tz; ux -= d * tx; uy -= d * ty; uz -= d * tz;
      const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
      const wx = ty * uz - tz * uy, wy = tz * ux - tx * uz, wz = tx * uy - ty * ux;
      for (let q = 0; q < SIDES; q++) {
        const a = (q / SIDES) * Math.PI * 2, c = Math.cos(a), e = Math.sin(a), o = this.nv * 3;
        const nx = ux * c + wx * e, ny = uy * c + wy * e, nz = uz * c + wz * e;
        const rx = ux * c * flat + wx * e, ry = uy * c * flat + wy * e, rz = uz * c * flat + wz * e, w = flat < 1 ? r * 1.35 : r;
        this.pos[o] = x + rx * w; this.pos[o + 1] = y + ry * w; this.pos[o + 2] = z + rz * w;
        this.nor[o] = nx; this.nor[o + 1] = ny; this.nor[o + 2] = nz;
        // woven fleck
        const fl = (k + q * 2) % 5 === 0 && flat === 1 ? 1.7 : 1, j = this.nv * 4;
        this.col[j] = Math.min(1, col[0] * fl); this.col[j + 1] = Math.min(1, col[1] * fl); this.col[j + 2] = Math.min(1, col[2] * fl); this.col[j + 3] = 1;
        this.nv++;
      }
      if (k) for (let q = 0; q < SIDES; q++) {
        const a = base + (k - 1) * SIDES + q, b = base + (k - 1) * SIDES + ((q + 1) % SIDES), c = a + SIDES, e = b + SIDES, I = this.idx, o = this.ni;
        I[o] = a; I[o + 1] = c; I[o + 2] = b; I[o + 3] = b; I[o + 4] = c; I[o + 5] = e; this.ni += 6;
      }
      px = x; py = y; pz = z;
    }
  }

  private flush() {
    const m = this.mesh;
    if (!this.ni) { m.setEnabled(false); return; }
    m.setEnabled(true);
    if (this.grown) {
      this.grown = false;
      const d = new VertexData(); d.positions = this.pos; d.normals = this.nor; d.colors = this.col; d.indices = this.idx;
      d.applyToMesh(m, true);
      m.hasVertexAlpha = false;
    } else {
      m.updateVerticesData(VertexBuffer.PositionKind, this.pos, false, false);
      m.updateVerticesData(VertexBuffer.NormalKind, this.nor, false, false);
      m.updateVerticesData(VertexBuffer.ColorKind, this.col, false, false);
    }
    // strands come and go, so indices are refreshed with the vertices
    m.updateIndices(this.idx, undefined, true);
    const sm = m.subMeshes?.[0];
    if (sm) { sm.verticesCount = this.nv; sm.indexCount = this.ni; }
  }
}
