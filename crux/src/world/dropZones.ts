// What's waiting at the bottom of the tall walls: a pit of foam cubes that scatter, an airbag
// that folds round whoever lands on it and springs back, and a pool with ripples and a duck.
// Local axes: x along the wall (same way as wall u, from the far end), z out into the room.
import { DynamicTexture, Matrix, Mesh, MeshBuilder, PBRMaterial, Quaternion, TransformNode, Vector3, VertexData, type Scene, type ShadowGenerator } from '@babylonjs/core';
import { Color3 } from '@babylonjs/core';
import type { MatLib } from '../engine/materials';
import { Contact } from '../engine/contact';
import { finishOf } from '../engine/gi';
import { wallLocalToWorld, type WallFrame } from '../climbing/wallFrame';
import { rotYaw } from '../climbing/wallGeometry';
import { DECK, EDGE, RIM, SURFACE, WALK, depthOf } from '../climbing/landing';
import { Cushion } from './padding';
import { clamp, hash2 } from '../util/math';
import { drawLogo, type Brand } from './logos';

const lin = (h: string) => Color3.FromHexString(h).toLinearSpace();
const FOAM = ['#2f8f96', '#e2703a', '#efe3c8', '#edb52f', '#28506b', '#c9432f'].map(lin);

export interface Body { id: number; x: number; y: number; z: number }

export class DropZone {
  readonly root: TransformNode;
  private x0: number; private x1: number; private z0: number; private z1: number; private W: number; private D: number;
  private S: number; private kind: 'pit' | 'bag' | 'pool';
  private last = new Map<number, { y: number; in: boolean }>();
  private bodies: { x: number; y: number; z: number; v: number }[] = [];
  /** something big just went in: strength 0..1, world position */
  onHit: ((kind: 'pit' | 'bag' | 'pool', x: number, y: number, z: number, k: number) => void) | null = null;

  constructor(private scene: Scene, private mats: MatLib, private f: WallFrame, parent: TransformNode, private shadow: ShadowGenerator | undefined, private brand: Brand | null) {
    const W = (this.W = f.pl.w), D = (this.D = depthOf(f)); this.kind = f.def.landing!; this.S = SURFACE[this.kind];
    const o = wallLocalToWorld(f, W, 0, 0);
    this.root = new TransformNode('drop zone', scene); this.root.parent = parent; this.root.position.set(o.x, 0, o.z); this.root.rotation.y = rotYaw(f.pl.rot);
    // u runs right to left in this frame: the walkway is at the x = W end
    this.x0 = 0; this.x1 = W - WALK; this.z0 = DECK; this.z1 = D;
    this.deck();
    if (this.kind === 'pit') this.pit(); else if (this.kind === 'bag') this.bag(); else this.pool();
    const c = new Contact(), pts: [number, number][] = [[0, DECK], [0, D], [W, D], [W, 0]];
    pts.forEach(([x, z], i) => { const sx = x < 1 ? -1 : 1, k = c.point(x - sx * 0.03, 0.015, z - 0.03, 0.5); c.point(x + sx * 0.2, 0.015, z + 0.2, 0); if (i) c.strip(k - 2, k - 1, k + 1, k); });
    c.build(this.root);
  }
  private put(m: Mesh, mat: string | PBRMaterial, cast = true) { m.material = typeof mat === 'string' ? this.mats.get(mat) : mat; m.parent = this.root; m.isPickable = false; m.receiveShadows = true; if (cast) this.shadow?.addShadowCaster(m); return m; }
  private box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: string | PBRMaterial) { const m = MeshBuilder.CreateBox('b', { width: x1 - x0, height: y1 - y0, depth: z1 - z0 }, this.scene); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return this.put(m, mat); }
  /** padded blocks, drawn like the rest of the matting */
  private pads(list: [number, number, number, number][], h: number, mat: string, bevel = 0.045, y = 0) {
    const c = new Cushion(); for (const [a, b, p, q] of list) c.add([[a, -q], [p, -q], [p, -b], [a, -b]].map(([x, yy]) => [x, yy] as [number, number]), h, bevel, a, b);
    const m = c.mesh(this.root, this.mats, 'drop pads', mat, this.shadow); m.rotation.x = -Math.PI / 2; m.position.y = y; return m;
  }
  private deck() {
    const { W, D, f } = this, h = f.matH, list: [number, number, number, number][] = [], n = Math.max(2, Math.round(W / 2.2));
    for (let i = 0; i < n; i++) list.push([(i * W) / n + 0.008, 0.01, ((i + 1) * W) / n - 0.008, DECK - 0.01]);
    const m = Math.max(1, Math.round((D - DECK) / 2)); for (let i = 0; i < m; i++) list.push([W - WALK + 0.01, DECK + (i * (D - DECK)) / m + 0.008, W - 0.01, DECK + ((i + 1) * (D - DECK)) / m - 0.008]);
    this.pads(list, h, 'mat');
    this.pads([[W - WALK + 0.06, D + 0.02, W - 0.06, D + 0.34]], h * 0.5, 'webbing', 0.03);
  }
  private frame(e: number, mat: string) {
    const { x0, x1, z0, z1 } = this, r = RIM;
    const run = (a: number, b: number, n: number, f: (p: number, q: number) => [number, number, number, number]) => Array.from({ length: n }, (_, i) => f(a + ((b - a) * i) / n + 0.006, a + ((b - a) * (i + 1)) / n - 0.006));
    this.pads([
      ...run(x0, x1, Math.max(2, Math.round((x1 - x0) / 1.9)), (p, q) => [p, z1 - r, q, z1]), ...run(x0 + 0.01, x1 - 0.01, Math.max(2, Math.round((x1 - x0) / 1.9)), (p, q) => [p, z0 + 0.01, q, z0 + r * 0.72]),
      ...run(z0 + r * 0.5, z1 - r, Math.max(2, Math.round((z1 - z0) / 1.9)), (p, q) => [x0, p, x0 + r, q]), ...run(z0 + r * 0.5, z1 - r, Math.max(2, Math.round((z1 - z0) / 1.9)), (p, q) => [x1 - r, p, x1, q]),
    ], e, mat, 0.05);
  }
  /** printed panel on the side facing the room */
  private banner(y: number, h: number, z: number, text: string) {
    const w = Math.min(this.x1 - this.x0 - 0.7, h * 9), k = this.scene, H = 256, tw = Math.round((H * w) / h), t = new DynamicTexture('drop banner', { width: Math.min(2048, tw), height: H }, k, true), c = t.getContext() as unknown as CanvasRenderingContext2D, A = Math.min(2048, tw);
    if (this.brand) { c.fillStyle = this.brand.bg; c.fillRect(0, 0, A, H); const n = Math.max(1, Math.floor(A / (H * 3.4))); for (let i = 0; i < n; i++) drawLogo(c, this.brand, (A * (i + 0.5)) / n, H / 2, Math.min(A / n * 0.86, H * 3.2), H * 0.76); }
    else { c.clearRect(0, 0, A, H); c.fillStyle = '#fff3dc'; c.textAlign = 'center'; c.textBaseline = 'middle'; let s = 190; do { c.font = `900 ${s}px system-ui, sans-serif`; s -= 4; } while (c.measureText(text).width > A * 0.94); c.fillText(text, A / 2, H / 2 + 8); }
    t.update(); t.hasAlpha = !this.brand; t.anisotropicFilteringLevel = 8;
    const m = new PBRMaterial('drop banner', k); m.albedoTexture = t; m.useAlphaFromAlbedoTexture = !this.brand; if (!this.brand) m.transparencyMode = 2; m.roughness = 0.62; m.metallic = 0; m.zOffset = -1;
    const p = MeshBuilder.CreatePlane('drop banner', { width: w, height: h }, k); p.rotation.y = Math.PI; p.position.set((this.x0 + this.x1) / 2, y, z); this.put(p, m, false); p.onDisposeObservable.add(() => m.dispose(true, true));
  }

  // ---------------------------------------------------------------- foam
  private foam: Mesh | null = null; private fm = new Float32Array(0); private n = 0;
  private px = new Float32Array(0); private rest = new Float32Array(0); private vel = new Float32Array(0); private rot: Quaternion[] = []; private spin: Vector3[] = []; private still: boolean[] = []; private awake = 0;
  private pit() {
    this.frame(EDGE.pit, 'dropPad');
    this.box(this.x0 + 0.1, 0.02, this.z0 + 0.1, this.x1 - 0.1, 0.16, this.z1 - 0.1, 'black');
    this.banner(EDGE.pit / 2, EDGE.pit * 0.62, this.z1 + 0.004, 'FOAM PIT');
    const a = 0.2, w = this.x1 - this.x0 - RIM * 2, d = this.z1 - this.z0 - RIM * 1.5, nx = Math.floor(w / (a * 0.96)), nz = Math.floor(d / (a * 0.96)), P: number[] = [], C: number[] = [];
    // bottom layer (k = 0) stays put, so a hole in the foam is a hole into more foam
    for (let k = 0; k < 3; k++) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const r = (q: number) => hash2(i * 13 + q * 7 + k * 131, j * 17 + q + k * 57); if (k === 2 && r(9) > 0.6) continue;
      P.push(this.x0 + RIM + ((i + 0.5 + (r(1) - 0.5) * 0.6) / nx) * w, this.S - [0.3, 0.13, 0.01][k] + (r(2) - 0.5) * 0.1, this.z0 + RIM * 0.5 + ((j + 0.5 + (r(3) - 0.5) * 0.6) / nz) * d);
      const c = FOAM[Math.floor(r(4) * 5.999)], l = 0.86 + r(5) * 0.2 - [0.42, 0.12, 0][k]; this.still.push(k === 0); C.push(c.r * l, c.g * l, c.b * l, 1);
      this.rot.push(Quaternion.FromEulerAngles((r(6) - 0.5) * (k === 2 ? 1.5 : 0.8), r(7) * 6.3, (r(8) - 0.5) * (k === 2 ? 1.5 : 0.8))); this.spin.push(new Vector3());
    }
    this.n = P.length / 3; this.px = new Float32Array(P); this.rest = new Float32Array(P); this.vel = new Float32Array(P.length); this.fm = new Float32Array(this.n * 16);
    const m = (this.foam = chamferBox('foam', a, 0.022, this.scene)); this.put(m, 'foam'); m.alwaysSelectAsActiveMesh = true;
    this.writeFoam(); m.thinInstanceSetBuffer('matrix', this.fm, 16, false); m.thinInstanceSetBuffer('color', new Float32Array(C), 4, true); m.thinInstanceRefreshBoundingInfo(false);
  }
  private writeFoam() { const one = Vector3.One(), t = new Vector3(), M = new Matrix(); for (let i = 0; i < this.n; i++) { t.set(this.px[i * 3], this.px[i * 3 + 1], this.px[i * 3 + 2]); Matrix.ComposeToRef(one, this.rot[i], t, M); M.copyToArray(this.fm, i * 16); } }
  private stepFoam(dt: number) {
    if (!this.foam || (!this.bodies.length && this.awake <= 0)) return;
    this.awake -= dt; if (this.bodies.length) this.awake = 2.4;
    const { px, vel, rest, n } = this, a = this.x0 + RIM + 0.08, b = this.x1 - RIM - 0.08, c = this.z0 + RIM * 0.5 + 0.08, d = this.z1 - RIM - 0.08, q = new Quaternion();
    for (let i = 0; i < n; i++) {
      if (this.still[i]) continue;
      const k = i * 3; let x = px[k], y = px[k + 1], z = px[k + 2];
      for (const o of this.bodies) {
        const dx = x - o.x, dz = z - o.z, r = Math.hypot(dx, dz) + 1e-3, reach = o.v < -2 ? 0.95 : 0.36;
        if (r > reach) continue;
        const p = 1 - r / reach, hard = Math.min(1, Math.max(0, -o.v) / 7);
        if (hard > 0.25) { vel[k] += (dx / r) * p * (3 + 9 * hard) * dt * 9; vel[k + 2] += (dz / r) * p * (3 + 9 * hard) * dt * 9; vel[k + 1] += p * hard * 34 * dt * (0.4 + hash2(i, 5)); this.spin[i].set(hash2(i, 1) - 0.5, hash2(i, 2) - 0.5, hash2(i, 3) - 0.5).scaleInPlace(14 * hard); }
        else { x += (dx / r) * p * dt * 2.6; z += (dz / r) * p * dt * 2.6; y += (rest[k + 1] + 0.13 * p - y) * dt * 5; }
      }
      const floor = rest[k + 1];
      if (vel[k + 1] || vel[k] || vel[k + 2] || y > floor + 0.002) {
        vel[k + 1] -= 9.8 * dt; x += vel[k] * dt; y += vel[k + 1] * dt; z += vel[k + 2] * dt;
        if (this.spin[i].lengthSquared() > 0.01) { const s = this.spin[i]; Quaternion.RotationYawPitchRollToRef(s.y * dt, s.x * dt, s.z * dt, q); q.multiplyToRef(this.rot[i], this.rot[i]); }
        if (y <= floor) { y = floor; vel[k] *= 0.3; vel[k + 2] *= 0.3; vel[k + 1] = vel[k + 1] < -1.2 ? -vel[k + 1] * 0.22 : 0; this.spin[i].scaleInPlace(0.2); if (Math.abs(vel[k]) + Math.abs(vel[k + 2]) < 0.05) vel[k] = vel[k + 2] = 0; }
      }
      // foam slumps back into the hole
      x += (rest[k] - x) * dt * 0.42; z += (rest[k + 2] - z) * dt * 0.42;
      px[k] = clamp(x, a, b); px[k + 1] = y; px[k + 2] = clamp(z, c, d);
    }
    this.writeFoam(); this.foam.thinInstanceBufferUpdated('matrix');
  }

  // ---------------------------------------------------------------- airbag
  private skin: Mesh | null = null; private flat = new Float32Array(0); private skinP = new Float32Array(0); private ix: number[] = []; private dents: { x: number; z: number; a: number; v: number; id: number; held: boolean }[] = [];
  private bag() {
    const H = this.S, { x0, x1, z0, z1 } = this, w = x1 - x0 - 0.06, d = z1 - z0 - 0.1, cx = (x0 + x1) / 2 - 0.02, cz = (z0 + z1) / 2 + 0.02, A = Math.round(w * 4) + 8, B = Math.round(d * 4) + 8, P: number[] = [], U: number[] = [], X: number[] = [], C: number[] = [], sd = 4;
    // the grid carries on over the edge and down the sides, bulging as it goes
    const edge = (i: number, n: number, len: number) => { const k = i < sd ? (sd - i) / sd : i > n - sd ? (i - n + sd) / sd : 0, s = i < n / 2 ? -1 : 1; return { p: k ? s * (len / 2 - 0.12 + Math.sin(Math.min(1, k * 1.12) * Math.PI) * 0.15) : (((i - sd) / (n - 2 * sd)) * 2 - 1) * (len / 2 - 0.12), y: k ? Math.cos((k * Math.PI) / 2) ** 0.55 : 1 }; };
    for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) {
      const a = edge(i, A, w), b = edge(j, B, d), top = a.y >= 1 && b.y >= 1, u = (i - sd) / (A - 2 * sd), v = (j - sd) / (B - 2 * sd);
      const seam = top ? 0.05 * Math.pow(Math.abs(Math.cos(u * Math.PI * Math.round(w / 1.3))), 14) + 0.035 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * -1.4 : 0, y = Math.max(0.02, H * Math.min(a.y, b.y) - seam);
      P.push(cx + a.p, y, cz + b.p); U.push(clamp(1 - u, 0.004, 0.996), clamp(v, 0.004, 0.996)); const ao = 0.5 + 0.5 * Math.min(1, y / (H * 0.55)) - seam * 3; C.push(ao, ao, ao, 1);
      if (i < A && j < B) { const q = j * (A + 1) + i; X.push(q, q + 1, q + A + 2, q, q + A + 2, q + A + 1); }
    }
    const m = (this.skin = new Mesh('airbag', this.scene)), v = new VertexData(), N: number[] = []; VertexData.ComputeNormals(P, X, N); v.positions = P; v.indices = X; v.normals = N; v.uvs = U; v.colors = C; v.applyToMesh(m, true);
    this.flat = new Float32Array(P); this.skinP = new Float32Array(P); this.ix = X;
    const T = 1024, t = new DynamicTexture('airbag', { width: T, height: Math.round((T * d) / w) }, this.scene, true), c = t.getContext() as unknown as CanvasRenderingContext2D, TH = Math.round((T * d) / w), b = this.brand;
    c.fillStyle = b?.bg ?? '#e0582c'; c.fillRect(0, 0, T, TH); const n = Math.round(w / 1.3); if (!b) for (let i = 0; i < n; i += 2) { c.fillStyle = '#d24c22'; c.fillRect((i * T) / n, 0, T / n, TH); }
    if (b) drawLogo(c, b, T / 2, TH / 2, T * 0.8, TH * 0.62);
    else { c.strokeStyle = '#fbeed6'; c.lineWidth = 22; for (const r of [0.4, 0.27, 0.14]) { c.beginPath(); c.arc(T / 2, TH / 2, TH * r, 0, 7); c.stroke(); } c.fillStyle = '#fbeed6'; c.beginPath(); c.arc(T / 2, TH / 2, TH * 0.045, 0, 7); c.fill(); }
    c.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 1; i < n; i++) c.fillRect((i * T) / n - 1.5, 0, 3, TH);
    t.update(); t.anisotropicFilteringLevel = 8;
    const mat = new PBRMaterial('airbag', this.scene); mat.albedoTexture = t; mat.roughness = 0.46; mat.metallic = 0; mat.backFaceCulling = false; finishOf(mat, { macro: 0.1, coat: 0.25 }); this.put(m, mat); m.onDisposeObservable.add(() => mat.dispose(true, true));
    this.banner(H * 0.45, H * 0.46, z1 + 0.055, 'AIM HERE');
    // blower and its hose, round the back of the walkway side
    const fx = x0 + 0.3, fz = z0 - 0.42; this.box(fx - 0.22, this.f.matH, fz - 0.2, fx + 0.22, this.f.matH + 0.42, fz + 0.2, 'gold');
    const cyl = (r: number, h: number, x: number, y: number, z: number, mt: string) => { const q = MeshBuilder.CreateCylinder('fan', { diameter: r * 2, height: h, tessellation: 22 }, this.scene); q.rotation.x = Math.PI / 2; q.position.set(x, y, z); return this.put(q, mt); };
    cyl(0.17, 0.02, fx, this.f.matH + 0.21, fz - 0.21, 'webbing'); cyl(0.13, 0.42, fx, this.f.matH + 0.21, fz + 0.36, 'webbing');
  }
  private stepBag(dt: number) {
    if (!this.skin) return;
    for (const d of this.dents) d.held = false;
    this.bodies.forEach((b, i) => { let d = this.dents.find((q) => q.id === i); if (!d) this.dents.push((d = { x: b.x, z: b.z, a: 0, v: 0, id: i, held: true })); d.held = true; d.x = b.x; d.z = b.z; const want = clamp(this.S + 0.1 - b.y, 0.03, 0.82); d.v = (want - d.a) / Math.max(dt, 0.016) * 0.4; d.a += (want - d.a) * Math.min(1, dt * 26); });
    const live = this.dents.length > 0; if (!live) return;
    for (const d of this.dents) if (!d.held) { d.v += (-d.a * 170 - d.v * 6.5) * Math.min(dt, 0.03); d.a += d.v * Math.min(dt, 0.03); }
    this.dents = this.dents.filter((d) => d.held || Math.abs(d.a) > 0.004 || Math.abs(d.v) > 0.03);
    const { flat, skinP: p, S } = this;
    for (let i = 0; i < p.length; i += 3) {
      const h = flat[i + 1] / S; let y = 0; for (const d of this.dents) { const r2 = (flat[i] - d.x) ** 2 + (flat[i + 2] - d.z) ** 2; y += d.a * (Math.exp(-r2 / 0.42) - 0.16 * Math.exp(-((Math.sqrt(r2) - 1.25) ** 2) / 0.22)); }
      p[i + 1] = Math.max(0.03, flat[i + 1] - y * h);
    }
    const N: number[] = []; VertexData.ComputeNormals(p, this.ix, N); this.skin.updateVerticesData('position', p); this.skin.updateVerticesData('normal', N);
  }

  // ---------------------------------------------------------------- pool
  private water: Mesh | null = null; private hgt = new Float32Array(0); private hv = new Float32Array(0); private wp = new Float32Array(0); private wn = new Float32Array(0); private A = 0; private B = 0; private calm = 0; private duck: TransformNode | null = null; private dv = { x: 0.03, z: 0.02, r: 0.3 }; private t = 0;
  private pool() {
    const { x0, x1, z0, z1 } = this, r = RIM, e = EDGE.pool, tile = this.mats.get('poolTile');
    this.box(x0, 0, z1 - r, x1, e - 0.05, z1, tile); this.box(x0, 0, z0 + 0.01, x1, e - 0.05, z0 + r * 0.5, tile); this.box(x0, 0, z0, x0 + r, e - 0.05, z1, tile); this.box(x1 - r, 0, z0, x1, e - 0.05, z1, tile);
    // coping stones along the top
    this.pads([[x0 - 0.04, z1 - r - 0.03, x1 + 0.02, z1 + 0.05], [x0 - 0.04, z0, x1 + 0.02, z0 + r * 0.5 + 0.03], [x0 - 0.04, z0 + r * 0.5 + 0.03, x0 + r + 0.03, z1 - r - 0.03], [x1 - r - 0.03, z0 + r * 0.5 + 0.03, x1 + 0.02, z1 - r - 0.03]], 0.055, 'ceramic', 0.018, e - 0.055);
    this.banner(e * 0.48, e * 0.5, z1 + 0.004, this.brand ? '' : 'DEEP WATER  ·  NO DIVING  ·  CANNONBALLS WELCOME');
    const w = x1 - x0 - r * 2, d = z1 - z0 - r * 1.5, A = (this.A = Math.round(w * 6)), B = (this.B = Math.round(d * 6)), P: number[] = [], U: number[] = [], X: number[] = [], N: number[] = [];
    for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { P.push(x0 + r + (i / A) * w, this.S, z0 + r * 0.5 + (j / B) * d); N.push(0, 1, 0); U.push(((i / A) * w) / 4, ((j / B) * d) / 4); if (i < A && j < B) { const q = j * (A + 1) + i; X.push(q, q + 1, q + A + 2, q, q + A + 2, q + A + 1); } }
    const m = (this.water = new Mesh('water', this.scene)), v = new VertexData(); v.positions = P; v.indices = X; v.normals = N; v.uvs = U; v.applyToMesh(m, true); this.put(m, 'water', false);
    this.wp = new Float32Array(P); this.wn = new Float32Array(N); this.hgt = new Float32Array((A + 1) * (B + 1)); this.hv = new Float32Array(this.hgt.length);
    // steps out at the front, and the resident
    const lx = x0 + 0.75; for (const s of [-0.22, 0.22]) { const path = [[e - 0.5, z1 - r - 0.12], [e + 0.5, z1 - r - 0.1], [e + 0.78, z1 - r + 0.04], [e + 0.78, z1 - 0.06], [e + 0.5, z1 + 0.06], [0.02, z1 + 0.09]].map(([y, z]) => new Vector3(lx + s, y, z)); this.put(MeshBuilder.CreateTube('rail', { path, radius: 0.02, tessellation: 10, cap: Mesh.CAP_ALL }, this.scene), 'chrome'); }
    for (const y of [0.2, 0.42]) this.box(lx - 0.22, y - 0.015, z1 + 0.03, lx + 0.22, y + 0.015, z1 + 0.13, 'ceramic');
    const k = (this.duck = new TransformNode('duck', this.scene)); k.parent = this.root; k.position.set(x0 + w * 0.3, this.S, z0 + d * 0.62);
    const ball = (sx: number, sy: number, sz: number, x: number, y: number, z: number, mt: string, rx = 0) => { const q = MeshBuilder.CreateSphere('duck', { segments: 10, diameter: 1 }, this.scene); q.scaling.set(sx, sy, sz); q.position.set(x, y, z); q.rotation.x = rx; this.put(q, mt); q.parent = k; };
    ball(0.26, 0.2, 0.34, 0, 0.07, 0, 'gold'); ball(0.17, 0.17, 0.17, 0, 0.23, 0.1, 'gold'); ball(0.09, 0.035, 0.1, 0, 0.215, 0.2, 'orange'); ball(0.1, 0.08, 0.14, 0, 0.13, -0.16, 'gold', 0.7); for (const s of [-1, 1]) { ball(0.022, 0.028, 0.02, s * 0.045, 0.26, 0.17, 'black'); ball(0.05, 0.11, 0.2, s * 0.13, 0.09, -0.02, 'gold'); }
  }
  private stir(x: number, z: number, r: number, k: number) {
    const w = this.x1 - this.x0 - RIM * 2, d = this.z1 - this.z0 - RIM * 1.5, ci = ((x - this.x0 - RIM) / w) * this.A, cj = ((z - this.z0 - RIM * 0.5) / d) * this.B, R = r * 6;
    for (let j = Math.max(1, Math.floor(cj - R * 2)); j <= Math.min(this.B - 1, cj + R * 2); j++) for (let i = Math.max(1, Math.floor(ci - R * 2)); i <= Math.min(this.A - 1, ci + R * 2); i++) this.hv[j * (this.A + 1) + i] += k * Math.exp(-((i - ci) ** 2 + (j - cj) ** 2) / (R * R));
    this.calm = 7;
  }
  private stepPool(dt: number) {
    if (!this.water) return; this.t += dt;
    for (const b of this.bodies) if (b.y < this.S + 0.5) this.stir(b.x, b.z, 0.26, -1.5 * dt * (1 + 3 * Math.sin(this.t * 7)));
    if (Math.random() < dt * 0.6) this.stir(this.x0 + 0.5 + Math.random() * (this.x1 - this.x0 - 1), this.z0 + 0.5 + Math.random() * (this.z1 - this.z0 - 1), 0.4, 0.05);
    const { hgt: h, hv: v, wp: p, wn: n, A, B } = this, s = A + 1;
    const steps = Math.max(1, Math.min(3, Math.ceil(dt / 0.017))), q = Math.min(dt, 0.05) / steps;
    for (let c = 0; c < steps; c++) {
      for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { const o = j * s + i, a = h[o]; v[o] += (h[i ? o - 1 : o] + h[i < A ? o + 1 : o] + h[j ? o - s : o] + h[j < B ? o + s : o] - 4 * a) * 150 * q; }
      let mean = 0; for (let o = 0; o < h.length; o++) mean += h[o]; mean /= h.length;
      const damp = Math.exp(-0.75 * q); for (let o = 0; o < h.length; o++) { h[o] -= mean; v[o] *= damp; h[o] = clamp((h[o] + v[o] * q) * (1 - 0.12 * q), -0.3, 0.14); }
    }
    for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) {
      const o = j * s + i, gx = (h[i ? o - 1 : o] - h[i < A ? o + 1 : o]) * 3, gz = (h[j ? o - s : o] - h[j < B ? o + s : o]) * 3, l = 1 / Math.hypot(gx, 1, gz);
      p[o * 3 + 1] = this.S + h[o]; n[o * 3] = gx * l; n[o * 3 + 1] = l; n[o * 3 + 2] = gz * l;
    }
    this.water.updateVerticesData('position', p); this.water.updateVerticesData('normal', n);
    // the duck goes where the water sends it
    const k = this.duck!, w = this.x1 - this.x0 - RIM * 2, d = this.z1 - this.z0 - RIM * 1.5, di = clamp(Math.round(((k.position.x - this.x0 - RIM) / w) * A), 1, A - 1), dj = clamp(Math.round(((k.position.z - this.z0 - RIM * 0.5) / d) * B), 1, B - 1), o = dj * s + di;
    this.dv.x += (n[o * 3] * 2.2 - this.dv.x * 0.35 + Math.sin(this.t * 0.21) * 0.012) * dt; this.dv.z += (n[o * 3 + 2] * 2.2 - this.dv.z * 0.35 + Math.cos(this.t * 0.17) * 0.012) * dt; this.dv.r += (this.dv.x * 1.5 - this.dv.r * 0.4 + 0.02) * dt;
    const lx = this.x0 + RIM + 0.22, hx = this.x1 - RIM - 0.22, lz = this.z0 + RIM * 0.5 + 0.22, hz = this.z1 - RIM - 0.22;
    k.position.x += this.dv.x * dt; k.position.z += this.dv.z * dt; if (k.position.x < lx || k.position.x > hx) { this.dv.x *= -0.7; k.position.x = clamp(k.position.x, lx, hx); } if (k.position.z < lz || k.position.z > hz) { this.dv.z *= -0.7; k.position.z = clamp(k.position.z, lz, hz); }
    k.position.y += (this.S + h[o] - 0.02 - k.position.y) * Math.min(1, dt * 12); k.rotation.y += this.dv.r * dt; k.rotation.x = n[o * 3 + 2] * 0.8; k.rotation.z = -n[o * 3] * 0.8 + Math.sin(this.t * 1.9) * 0.03;
  }

  /** Everyone coming down on this landing right now, in world space. */
  step(dt: number, who: Body[]) {
    const yaw = -this.root.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw), at = this.root.position; this.bodies.length = 0;
    const seen = new Set<number>();
    for (const b of who) {
      const dx = b.x - at.x, dz = b.z - at.z, x = dx * c + dz * s, z = -dx * s + dz * c, was = this.last.get(b.id), v = was && dt > 0 ? (b.y - was.y) / dt : 0, inside = b.y < this.S + 0.75 && x > this.x0 - 0.1 && x < this.x1 + 0.1 && z > this.z0 && z < this.z1 - 0.1;
      seen.add(b.id);
      if (inside && !(was?.in ?? false) && v < -1.5) { const k = clamp(-v / 9, 0.2, 1); this.onHit?.(this.kind, b.x, this.S, b.z, k); if (this.kind === 'pool') this.stir(x, z, 0.42, -7 * k); }
      this.last.set(b.id, { y: b.y, in: inside }); if (inside) this.bodies.push({ x, y: b.y, z, v });
    }
    for (const id of this.last.keys()) if (!seen.has(id)) this.last.delete(id);
    if (dt <= 0) return;
    if (this.kind === 'pit') this.stepFoam(Math.min(dt, 0.05)); else if (this.kind === 'bag') this.stepBag(dt); else this.stepPool(dt);
  }
}

/** Box with soft edges: eight corners each split in three, so the bevels shade smoothly. */
function chamferBox(name: string, a: number, b: number, scene: Scene) {
  const P: number[] = [], N: number[] = [], X: number[] = [], h = a / 2, id = (sx: number, sy: number, sz: number, ax: number) => ((sx > 0 ? 4 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 1 : 0)) * 3 + ax;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) for (let ax = 0; ax < 3; ax++) { const s = [sx, sy, sz]; for (let k = 0; k < 3; k++) { P.push(s[k] * (k === ax ? h : h - b)); N.push(k === ax ? s[k] * 0.93 : s[k] * 0.26); } }
  const tri = (a1: number, b1: number, c1: number) => { const v = (i: number) => new Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), A = v(a1), n = Vector3.Cross(v(b1).subtract(A), v(c1).subtract(A)), out = Vector3.Dot(n, A.add(v(b1)).add(v(c1))) > 0; X.push(a1, out ? c1 : b1, out ? b1 : c1); };
  const quad = (q: number[]) => { tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); };
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { const v = (p: number, q: number) => { const c = [0, 0, 0]; c[ax] = s; c[(ax + 1) % 3] = p; c[(ax + 2) % 3] = q; return id(c[0], c[1], c[2], ax); }; quad([v(-1, -1), v(1, -1), v(1, 1), v(-1, 1)]); }
  for (let ax = 0; ax < 3; ax++) for (const p of [-1, 1]) for (const q of [-1, 1]) { const b1 = (ax + 1) % 3, c1 = (ax + 2) % 3, v = (e: number, f: number) => { const c = [0, 0, 0]; c[ax] = e; c[b1] = p; c[c1] = q; return id(c[0], c[1], c[2], f); }; quad([v(-1, b1), v(1, b1), v(1, c1), v(-1, c1)]); }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) tri(id(sx, sy, sz, 0), id(sx, sy, sz, 1), id(sx, sy, sz, 2));
  const m = new Mesh(name, scene), d = new VertexData(); d.positions = P; d.normals = N; d.indices = X; d.uvs = P.filter((_, i) => i % 3 < 2).map((q) => q / a + 0.5); d.applyToMesh(m); return m;
}
