// Disasters in 3D: holds with legs, a tornado of chalk, a bad smell, and cones by whatever is out of order.
import { Color3, DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Texture, Vector3, VertexBuffer, VertexData, type Scene, type ShadowGenerator } from '@babylonjs/core';
import { HOLD_SHAPES } from '../content/walls';
import { BOARD_TONES as TONES } from '../climbing/boards';
import { funnel, type Trouble } from '../sim/disasters';
import type { Sim } from '../sim/sim';
import { isOwned } from '../sim/layout';
import type { MatLib } from '../engine/materials';
import type { V3 } from '../util/math';
import type { Effects } from './fx';
import { buildHoldMesh } from './holdMeshes';
import { lighterCopies } from './thin';
import { Pose, TroubleScene, hueOf } from './troubleScene';

const RINGS = 30, SEGS = 30;
class Batch {
  n = 0; private m = new Float32Array(0); private c: Float32Array | null = null; private room = 0;
  constructor(readonly mesh: Mesh, private tinted: boolean) { mesh.isPickable = false; mesh.thinInstanceEnablePicking = false; mesh.alwaysSelectAsActiveMesh = true; mesh.setEnabled(false); }
  start(most: number) { this.n = 0; if (most > this.room) { this.room = Math.ceil(most * 1.25) + 8; this.m = new Float32Array(this.room * 16); this.c = this.tinted ? new Float32Array(this.room * 4) : null; this.mesh.thinInstanceSetBuffer('matrix', this.m, 16, false); if (this.c) this.mesh.thinInstanceSetBuffer('color', this.c, 4, false); } }
  put(r: V3, u: V3, n: V3, at: V3, kx: number, ky: number, kz: number, col?: Color3) { const o = this.n * 16, m = this.m; m[o] = r.x * kx; m[o + 1] = r.y * kx; m[o + 2] = r.z * kx; m[o + 3] = 0; m[o + 4] = u.x * ky; m[o + 5] = u.y * ky; m[o + 6] = u.z * ky; m[o + 7] = 0; m[o + 8] = n.x * kz; m[o + 9] = n.y * kz; m[o + 10] = n.z * kz; m[o + 11] = 0; m[o + 12] = at.x; m[o + 13] = at.y; m[o + 14] = at.z; m[o + 15] = 1; if (this.c && col) { const p = this.n * 4; this.c[p] = col.r; this.c[p + 1] = col.g; this.c[p + 2] = col.b; this.c[p + 3] = 1; } this.n++; }
  mat(M: Matrix, col?: Color3) { M.copyToArray(this.m, this.n * 16); if (this.c && col) { const p = this.n * 4; this.c[p] = col.r; this.c[p + 1] = col.g; this.c[p + 2] = col.b; this.c[p + 3] = 1; } this.n++; }
  end() { const on = this.n > 0; this.mesh.setEnabled(on); this.mesh.thinInstanceCount = this.n; if (on) { this.mesh.thinInstanceBufferUpdated('matrix'); if (this.c) this.mesh.thinInstanceBufferUpdated('color'); } }
}
export class TroubleView {
  readonly act = new TroubleScene(); private pose = new Pose(); private tones = new Map<number, Color3>(); private bodies = new Map<string, Batch>(); private legs!: Batch; private eyes!: Batch; private chips!: Batch; private made = false;
  private cones: Batch | null = null; private coneKey = ''; private storm: { a: Mesh; b: Mesh; pa: Float32Array; pb: Float32Array; ta: DynamicTexture; tb: DynamicTexture } | null = null; private smell: { line: Batch; haze: Batch } | null = null;
  constructor(private scene: Scene, private mats: MatLib, private shadow: ShadowGenerator, private fx: Effects) {}
  private hue(h: number) { let c = this.tones.get(h); if (!c) this.tones.set(h, (c = Color3.FromHexString(hueOf(h, TONES)).toLinearSpace())); return c; }
  private plain(name: string, mat: string, parts: Mesh[]) { const m = Mesh.MergeMeshes(parts, true, true)!; m.name = name; m.material = this.mats.get(mat); m.receiveShadows = true; return m; }
  private paint(m: Mesh, c: [number, number, number]) { const n = m.getTotalVertices(), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a[4 * i] = c[0]; a[4 * i + 1] = c[1]; a[4 * i + 2] = c[2]; a[4 * i + 3] = 1; } m.setVerticesData(VertexBuffer.ColorKind, a); m.setVerticesData(VertexBuffer.UVKind, new Float32Array(n * 2).fill(0.37)); return m; }
  private make() {
    this.made = true; const sc = this.scene, ball = (x: number, y: number, z: number, dx: number, dy: number, dz: number, c: [number, number, number], seg = 5) => { const b = MeshBuilder.CreateSphere('b', { segments: seg, diameterX: dx, diameterY: dy, diameterZ: dz }, sc); b.position.set(x, y, z); b.bakeCurrentTransformIntoVertices(); return this.paint(b, c); };
    for (const s of HOLD_SHAPES) { const m = buildHoldMesh(sc, s); m.material = this.mats.get('hold'); m.receiveShadows = true; let use = m; if (m.getTotalIndices() > 900) { const [a, b] = lighterCopies(m); b?.dispose(); if (a.getTotalVertices()) { use = a; m.dispose(); } } this.shadow.addShadowCaster(use); this.bodies.set(s, new Batch(use, true)); }
    // a leg one unit long, with a shoe on the end; and a pair of eyes
    const leg = MeshBuilder.CreateCylinder('l', { height: 1, diameterTop: 0.27, diameterBottom: 0.2, tessellation: 7, cap: Mesh.NO_CAP }, sc); leg.position.y = -0.5; leg.bakeCurrentTransformIntoVertices(); this.legs = new Batch(this.plain('hold legs', 'hold', [this.paint(leg, [0.035, 0.04, 0.05]), ball(0, -0.98, 0.17, 0.36, 0.3, 0.68, [0.82, 0.8, 0.74], 4)]), false);
    const eyes = [-1, 1].flatMap((s) => [ball(s * 0.031, 0.02, 0, 0.056, 0.064, 0.05, [0.93, 0.93, 0.9], 7), ball(s * 0.027, 0.018, 0.0205, 0.026, 0.032, 0.014, [0.008, 0.008, 0.01], 5)]); this.eyes = new Batch(this.plain('hold eyes', 'hold', eyes), false);
    const chip = MeshBuilder.CreatePolyhedron('bits', { type: 1, size: 0.62 }, sc); chip.material = this.mats.get('hold'); this.shadow.addShadowCaster(chip); this.chips = new Batch(chip, true);
  }
  dispose() { this.act.shards.length = 0; if (this.made) for (const b of [...this.bodies.values(), this.legs, this.eyes, this.chips]) { this.shadow.removeShadowCaster(b.mesh); b.mesh.dispose(); } this.bodies.clear(); this.made = false; if (this.cones) { this.shadow.removeShadowCaster(this.cones.mesh); this.cones.mesh.dispose(); this.cones = null; } this.coneKey = ''; this.calm(); this.fresh(); }
  private calm() { if (this.storm) { const { a, b } = this.storm; for (const m of [a, b]) m.dispose(false, true); this.storm = null; } }
  private fresh() { if (this.smell) { this.smell.line.mesh.dispose(false, true); this.smell.haze.mesh.dispose(false, true); this.smell = null; } }

  step(dt: number, sim: Sim, dropAt: (x: number, z: number) => number) {
    const T = sim.trouble, A = this.act, ground = (x: number, z: number) => (isOwned(sim.st, x, z) ? sim.nav.heightAt(x, z) : -dropAt(x, z)); A.update(dt, sim, ground, (x, y, z, n, s, r, tint, dx, dz) => this.fx.puff(x, y, z, n, s, r, tint, dx, dz));
    const busy = !!(T?.runners.length || T?.twister || A.shards.length); if (busy && !this.made) this.make(); if (this.made) this.bits(T, ground); if (T?.twister) this.spin(T); else this.calm(); if (T?.clouds.some((q) => q.k > 0.02)) this.reek(T); else this.fresh(); this.cone();
  }
  /** holds on the run, holds in the air, and bits of them */
  private bits(T: Trouble | null, ground: (x: number, z: number) => number) {
    const A = this.act, R = T?.runners ?? [], P = this.pose, most = R.length + 60; if (R.length || T?.twister) for (const b of this.bodies.values()) b.start(most); else for (const b of this.bodies.values()) b.n = 0; this.legs.start(R.length * 2); this.eyes.start(R.length); this.chips.start(A.shards.length);
    const S = new Vector3(), Y = { x: 0, y: 0, z: 0 } as V3, X = { x: 0, y: 0, z: 0 } as V3, Z = { x: 0, y: 0, z: 0 } as V3;
    for (const q of R) {
      if (q.at === 'gone') continue; P.set(q, A.time); if (q.way && q.at === 'run') { const d = ground(q.x, q.z); P.at.y += d; for (const s of [0, 1]) { P.hip[s].y += d; P.foot[s].y += d; } P.eyes.y += d; } const k = q.shape === 'rung' ? 1 : q.size; this.bodies.get(q.shape)!.put(P.r, P.u, P.n, P.at, k, k * P.sq, k, this.hue(q.hue)); if (P.awake < 0.03) continue;
      for (const s of [0, 1]) { const h = P.hip[s], f = P.foot[s]; let x = h.x - f.x, y = h.y - f.y, z = h.z - f.z; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; Y.x = x; Y.y = y; Y.z = z; X.x = y * P.n.z - z * P.n.y; X.y = z * P.n.x - x * P.n.z; X.z = x * P.n.y - y * P.n.x; const e = Math.hypot(X.x, X.y, X.z) || 1; X.x /= e; X.y /= e; X.z /= e; Z.x = X.y * y * 0 + X.y * z - X.z * y; Z.y = X.z * x - X.x * z; Z.z = X.x * y - X.y * x; this.legs.put(X, Y, Z, h, P.leg, l, P.leg); }
      this.eyes.put(P.r, P.u, P.n, P.eyes, P.eye, P.eye * (P.blink ? 0.16 : 1), P.eye);
    }
    const M = new Matrix(), Q = new Quaternion(), at = new Vector3(); if (T?.twister) { const w = T.twister; A.carried(T, (x, y, z, i, a) => { const b = w.bits[i]; Quaternion.RotationYawPitchRollToRef(a, i + a * 0.7, i * 2.1, Q); S.setAll(0.95 * w.power); at.set(x, y, z); Matrix.ComposeToRef(S, Q, at, M); this.bodies.get(b.shape)!.mat(M, this.hue(b.hue)); }); }
    for (const c of A.shards) { Quaternion.RotationAxisToRef(new Vector3(c.axis.x, c.axis.y, c.axis.z), c.turn, Q); const k = Math.min(1, (7 - c.t) * 2); S.set(c.r * 1.6 * k, c.r * k, c.r * 1.25 * k); at.set(c.p.x, c.p.y, c.p.z); Matrix.ComposeToRef(S, Q, at, M); this.chips.mat(M, this.hue(c.hue)); }
    for (const b of this.bodies.values()) b.end(); this.legs.end(); this.eyes.end(); this.chips.end();
  }
  // ---------- the funnel: two skins of streaks, one inside the other, going round at different speeds
  private streaks(name: string, dense: number) {
    const t = new DynamicTexture(name, { width: 512, height: 512 }, this.scene, true), c = t.getContext() as CanvasRenderingContext2D; c.clearRect(0, 0, 512, 512); let s = 7 + dense; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < dense; i++) { const y = R() * 512, x = R() * 512, l = 120 + R() * 330, h = 5 + R() * 20, slope = 0.16 + R() * 0.1; c.fillStyle = ['#ffffff', '#f3f6f8', '#dfe6ec', '#c5d0da', '#ffffff'][Math.floor(R() * 5)]; for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { const X = x + ox, Y = y + oy; c.globalAlpha = 0.72 + R() * 0.26; c.beginPath(); c.moveTo(X, Y); c.quadraticCurveTo(X + l * 0.5, Y - l * slope * 0.5 - h, X + l, Y - l * slope); c.quadraticCurveTo(X + l * 0.5, Y - l * slope * 0.5 + h * 0.7, X, Y); c.fill(); } }
    t.update(true); t.hasAlpha = true; t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 4; return t;
  }
  private spin(T: Trouble) {
    if (!this.storm) {
      const skin = (name: string, dense: number, alpha: number) => { const m = new Mesh(name, this.scene), v = new VertexData(), p = new Float32Array((RINGS + 1) * (SEGS + 1) * 3), uv: number[] = [], idx: number[] = []; for (let j = 0; j <= RINGS; j++) for (let i = 0; i <= SEGS; i++) { uv.push((i / SEGS) * 2, (j / RINGS) * 1.7); if (i < SEGS && j < RINGS) { const a = j * (SEGS + 1) + i, b = a + SEGS + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } } v.positions = p; v.indices = idx; v.uvs = uv; v.applyToMesh(m, true);
        const tex = this.streaks(name, dense), q = new StandardMaterial(name, this.scene); q.emissiveColor.set(0.98, 0.99, 1); q.disableLighting = true; q.diffuseTexture = tex; q.emissiveTexture = tex; q.opacityTexture = tex; q.backFaceCulling = false; q.alpha = alpha; m.material = q; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; return { m, p, tex }; };
      const a = skin('chalknado', 46, 0.96), b = skin('chalknado inside', 60, 0.8); b.m.alphaIndex = 1; a.m.alphaIndex = 2; this.storm = { a: a.m, b: b.m, pa: a.p, pb: b.p, ta: a.tex, tb: b.tex };
    }
    const w = T.twister!, { a, b, pa, pb, ta, tb } = this.storm, t = this.act.time; for (const [p, k] of [[pa, 1], [pb, 0.72]] as const) for (let j = 0, o = 0; j <= RINGS; j++) { const y = (w.h * j * Math.max(0.02, w.power)) / RINGS, f = funnel(w, y, t); for (let i = 0; i <= SEGS; i++) { const g = (i / SEGS) * 6.2832, r = (f.r * k + 0.34 * w.power * Math.exp(-y * 7)) * (1 + 0.07 * Math.sin(g * 3 + t * 9 + j * 0.8)); p[o++] = f.x + Math.sin(g) * r; p[o++] = y + 0.02 + 0.05 * Math.sin(g * 2 - t * 7); p[o++] = f.z + Math.cos(g) * r; } }
    a.updateVerticesData(VertexBuffer.PositionKind, pa); b.updateVerticesData(VertexBuffer.PositionKind, pb); ta.uOffset = -(w.spin / 6.2832) * 0.42; tb.uOffset = -(w.spin / 6.2832) * 0.66 + 0.3; ta.vOffset = -t * 0.28; tb.vOffset = -t * 0.4; a.setEnabled(w.power > 0.01); b.setEnabled(w.power > 0.01);
  }
  // ---------- the smell
  private reek(T: Trouble) {
    if (!this.smell) {
      const lit = (name: string, c: Color3, alpha: number) => { const m = new StandardMaterial(name, this.scene); m.disableLighting = true; m.emissiveColor = c; m.alpha = alpha; return m; }, path = Array.from({ length: 15 }, (_, i) => new Vector3(Math.sin((i / 14) * 9.4) * 0.055, (i / 14) * 0.62, Math.cos((i / 14) * 9.4) * 0.035)), line = MeshBuilder.CreateTube('stink', { path, radiusFunction: (i) => 0.017 * Math.sin((Math.PI * (i + 0.6)) / 15.2) + 0.002, tessellation: 6 }, this.scene); line.material = lit('stink', new Color3(0.42, 0.62, 0.08), 0.92);
      // a low bank of it, thick in the middle and thinning away to nothing at an uneven edge
      const haze = new Mesh('stink haze', this.scene), vd = new VertexData(), P: number[] = [0, 0.26, 0], C: number[] = [0.55, 0.74, 0.14, 0.3], I: number[] = [], N = 40, A = [[0.4, 0.22, 0.27], [0.8, 0.13, 0.15], [1.3, 0.03, 0]]; A.forEach(([q, y, a], j) => { for (let i = 0; i < N; i++) { const g = (i / N) * 6.2832, e = q * (1 + (j / 2) * (0.16 * Math.sin(g * 3 + 1) + 0.1 * Math.sin(g * 5))); P.push(Math.sin(g) * e, y, Math.cos(g) * e); C.push(0.55, 0.74, 0.14, a); const b = 1 + j * N + i, c = 1 + j * N + ((i + 1) % N); if (!j) I.push(0, c, b); else I.push(b - N, c, b, b - N, c - N, c); } }); vd.positions = P; vd.colors = C; vd.indices = I; vd.normals = P.map((_, i) => +(i % 3 === 1)); vd.applyToMesh(haze); haze.hasVertexAlpha = true; haze.alphaIndex = 1e4; const hm = lit('stink haze', new Color3(1, 1, 1), 1); hm.backFaceCulling = false; hm.disableDepthWrite = true;  haze.material = hm; this.smell = { line: new Batch(line, false), haze: new Batch(haze, false) };
    }
    const { line, haze } = this.smell, U = { x: 0, y: 1, z: 0 } as V3, r = { x: 1, y: 0, z: 0 } as V3, n = { x: 0, y: 0, z: 1 } as V3, at = { x: 0, y: 0, z: 0 } as V3; line.start(T.clouds.length * 3); haze.start(T.clouds.length); this.act.whiffs(T, (x, y, z, k, _t, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); r.x = c; r.z = -s; n.x = s; n.z = c; at.x = x; at.y = y; at.z = z; line.put(r, U, n, at, 0.5 + 0.8 * k, 0.35 + 0.75 * k, 0.5 + 0.8 * k); });
    r.x = 1; r.z = 0; n.x = 0; n.z = 1; for (const q of T.clouds) if (q.k > 0.03) { const w = q.k * (1 + 0.08 * Math.sin(this.act.time * 1.3 + q.seed * 9)); at.x = q.x; at.y = q.y - 0.08; at.z = q.z; haze.put(r, U, n, at, w, q.k, w); } line.end(); haze.end();
  }
  // ---------- out of order
  private cone() {
    const C = this.act.cones, key = C.map((c) => `${c.x.toFixed(2)},${c.z.toFixed(2)},${c.y.toFixed(2)}`).join(); if (key === this.coneKey) return; this.coneKey = key; if (!C.length) { this.cones?.mesh.setEnabled(false); return; }
    if (!this.cones) { const sc = this.scene, cyl = (y0: number, y1: number, a: number, b: number, c: [number, number, number]) => { const m = MeshBuilder.CreateCylinder('c', { height: y1 - y0, diameterBottom: a * 2, diameterTop: b * 2, tessellation: 24 }, sc); m.position.y = (y0 + y1) / 2; m.bakeCurrentTransformIntoVertices(); return this.paint(m, c); }, r = (y: number) => 0.125 - 0.225 * y, O: [number, number, number] = [0.93, 0.2, 0.025], W: [number, number, number] = [0.9, 0.9, 0.86]; const base = MeshBuilder.CreateBox('c', { width: 0.32, height: 0.03, depth: 0.32 }, sc); base.position.y = 0.015; base.bakeCurrentTransformIntoVertices(); const m = this.plain('cones', 'hold', [this.paint(base, [0.05, 0.05, 0.06]), cyl(0.03, 0.16, r(0.03), r(0.16), O), cyl(0.16, 0.27, r(0.16), r(0.27), W), cyl(0.27, 0.36, r(0.27), r(0.36), O), cyl(0.36, 0.42, r(0.36), r(0.42), W), cyl(0.42, 0.49, r(0.42), 0.012, O)]); this.shadow.addShadowCaster(m); this.cones = new Batch(m, false); }
    this.cones.start(C.length); const U = { x: 0, y: 1, z: 0 } as V3; for (const c of C) { const a = Math.cos(c.yaw), s = Math.sin(c.yaw); this.cones.put({ x: a, y: 0, z: -s } as V3, U, { x: s, y: 0, z: a } as V3, c as unknown as V3, 1, 1, 1); } this.cones.end();
  }
}
