// The T. rex in 3D: one skinned skin, its recovery lorry, darts, ropes, and bits of broken hold.
import { Color3, Matrix, Mesh, MeshBuilder, PBRMaterial, Quaternion, StandardMaterial, TransformNode, Vector3, VertexBuffer, VertexData, type Scene, type ShadowGenerator } from '@babylonjs/core';
import { fetchRex, rexPack, unpack, type RexPack, type Skin } from '../character/rexRig';
import { RexScene, type Placed } from '../character/rexScene';
import { MeshStandIn } from './rexMouth';
import type { Sim } from '../sim/sim';
import type { V3 } from '../util/math';
import type { CharacterView } from '../character/characterView';
import type { MatLib } from '../engine/materials';
import type { Effects } from './fx';
import { isOwned } from '../sim/layout';

export class RexView {
  private act: RexScene | null = null; private hide: Skin | null = null; private root: TransformNode | null = null; private mesh!: Mesh; private p!: Float32Array; private n!: Float32Array; private lorry!: TransformNode; private ramp!: Mesh; private wheels: Mesh[] = []; private darts: Mesh[] = []; private dart!: Mesh; private lines: Mesh[] = []; private lamps!: StandardMaterial; private chip!: Mesh; private skin!: PBRMaterial; private kit!: PBRMaterial; private mouth = new MeshStandIn();
  /** how hard the floor is shaking just now */
  shake = 0;
  constructor(private scene: Scene, private mats: MatLib, private shadow: ShadowGenerator, private fx: Effects) {}

  private plain(d: RexPack[keyof RexPack], name: string, mat: PBRMaterial) {
    const s = unpack(d), m = new Mesh(name, this.scene), v = new VertexData(); v.positions = s.p; v.normals = s.m; v.colors = tones(s); v.uvs = new Float32Array(s.n * 2).fill(0.37); v.indices = s.i; v.applyToMesh(m);
    m.material = mat; m.isPickable = false; m.receiveShadows = true; this.shadow.addShadowCaster(m); return m;
  }
  private build(d: RexPack) {
    const sc = this.scene, root = (this.root = new TransformNode('T. rex', sc)), hide = (this.hide = unpack(d.rex));
    this.skin = this.mats.get('hold').clone('rex skin') as PBRMaterial; this.skin.roughness = 0.62; this.kit = this.mats.get('hold').clone('lorry paint') as PBRMaterial; this.kit.roughness = 0.38;
    this.p = hide.p.slice(); this.n = hide.m.slice(); const m = (this.mesh = new Mesh('T. rex', sc)); m.setVerticesData(VertexBuffer.PositionKind, this.p, true); m.setVerticesData(VertexBuffer.NormalKind, this.n, true); m.setVerticesData(VertexBuffer.ColorKind, tones(hide)); m.setVerticesData(VertexBuffer.UVKind, new Float32Array(hide.n * 2).fill(0.37)); m.setIndices(hide.i);
    m.material = this.skin; m.isPickable = false; m.receiveShadows = true; m.alwaysSelectAsActiveMesh = true; m.parent = root; this.shadow.addShadowCaster(m);
    this.lorry = new TransformNode('lorry', sc); this.lorry.parent = root; this.lorry.rotationQuaternion = new Quaternion(); for (const k of ['lorry', 'lorry_name'] as const) this.plain(d[k], k, this.kit).parent = this.lorry;
    this.ramp = this.plain(d.lorry_ramp, 'ramp', this.kit); this.ramp.parent = root; this.ramp.rotationQuaternion = new Quaternion();
    const w = this.plain(d.lorry_wheel, 'wheel', this.kit); for (let i = 0; i < 6; i++) { const q = i ? w.clone('wheel') : w; if (i) this.shadow.addShadowCaster(q); q.parent = root; q.rotationQuaternion = new Quaternion(); this.wheels.push(q); }
    this.lamps = new StandardMaterial('beacons', sc); this.lamps.disableLighting = true; for (const s of [-1, 1]) { const b = MeshBuilder.CreateCylinder('beacon', { height: 0.17, diameterTop: 0.18, diameterBottom: 0.21, tessellation: 16 }, sc); b.position.set(s * 0.3, 2.725, 3.35); b.parent = this.lorry; b.material = this.lamps; b.isPickable = false; }
    this.dart = this.plain(d.dart, 'dart', this.kit); this.dart.setEnabled(false); this.dart.parent = root;
    this.chip = MeshBuilder.CreatePolyhedron('chips', { type: 1, size: 0.62 }, sc); this.chip.parent = root; this.chip.material = this.mats.get('hold'); this.chip.isPickable = false; this.chip.receiveShadows = true; this.chip.alwaysSelectAsActiveMesh = true; this.shadow.addShadowCaster(this.chip); this.chip.setEnabled(false);
  }
  private drop() {
    this.mouth.free(); this.root?.getDescendants(false).forEach((q) => { if (q instanceof Mesh) this.shadow.removeShadowCaster(q); }); this.root?.dispose(); this.skin?.dispose(); this.kit?.dispose(); this.lamps?.dispose(); this.root = null; this.act = null; this.hide = null; this.wheels.length = this.darts.length = this.lines.length = 0; this.shake = 0;
  }
  dispose() { if (this.root) this.drop(); }

  step(dt: number, sim: Sim, views: Map<number, CharacterView>, dropAt: (x: number, z: number) => number) {
    const r = sim.rex; if (!r) { if (this.root) this.drop(); return; } const d = rexPack(); if (!d) { void fetchRex(); return; }
    if (this.root && this.own !== r) this.drop(); if (!this.root) { this.build(d); this.act = new RexScene(); this.own = r; }
    const a = this.act!, st = sim.st, ground = (x: number, z: number) => (isOwned(st, x, z) ? sim.nav.heightAt(x, z) : -dropAt(x, z));
    a.update(dt, r, ground, (id) => { const v = views.get(id); return v?.root.isEnabled() ? v.palmWorld(1) : null; }, (x, z) => !isOwned(st, x, z) || sim.nav.walkableW(x, z), (f) => {
      const y = ground(f.x, f.z);
      if (f.kind === 'step') this.fx.puff(f.x, y + 0.06, f.z, 7, 0.7, 0.35); else if (f.kind === 'flop') this.fx.puff(f.x, y + 0.12, f.z, 16, 1.5, 0.7); else if (f.kind === 'chalk') this.fx.puff(f.x, f.y, f.z, 14, 0.3, 0.5); else if (f.kind === 'chips') { this.fx.puff(f.x, f.y, f.z, 26, 0.7, 0.5); this.fx.puff(f.x + f.nx * 0.3, f.y - 0.3, f.z + f.nz * 0.3, 16, 0.9, 0.2); }
    });
    a.rig.skin(this.hide!, this.p, this.n); this.mesh.updateVerticesData(VertexBuffer.PositionKind, this.p); this.mesh.updateVerticesData(VertexBuffer.NormalKind, this.n);
    // ---------- the lorry
    const put = (m: TransformNode, q: Placed) => { m.position.set(q.at.x, q.at.y, q.at.z); m.rotationQuaternion!.set(q.q.x, q.q.y, q.q.z, q.q.w); m.scaling.setAll(q.k); }, on = !!a.lorry; this.lorry.setEnabled(on); this.ramp.setEnabled(on); this.wheels.forEach((w, i) => { w.setEnabled(on); if (a.wheels[i]) put(w, a.wheels[i]); });
    if (a.lorry) { put(this.lorry, a.lorry); put(this.ramp, a.ramp!); const k = 0.5 + 0.5 * Math.sin(a.time * 9); this.lamps.emissiveColor.set(1, 0.42 + 0.35 * k, 0.05 + 0.3 * k * k); }
    // ---------- darts, ropes, chips
    const all = [...a.darts, ...a.flying]; while (this.darts.length < all.length) { const m = this.dart.clone('dart'); m.rotationQuaternion = new Quaternion(); this.shadow.addShadowCaster(m); this.darts.push(m); } this.darts.forEach((m, i) => { m.setEnabled(i < all.length); if (all[i]) put(m, all[i]); });
    a.ropes.forEach((q, i) => { const path = q.map((v) => new Vector3(v.x, v.y, v.z)), was = this.lines[i]; if (was && was.metadata === path.length) { MeshBuilder.CreateTube('tow rope', { path, instance: was }); was.setEnabled(true); return; } was?.dispose(); const m = MeshBuilder.CreateTube('tow rope', { path, radius: 0.018, tessellation: 6, updatable: true }, this.scene); m.metadata = path.length; m.material = this.mats.get('orange'); m.isPickable = false; m.parent = this.root; m.alwaysSelectAsActiveMesh = true; this.shadow.addShadowCaster(m); this.lines[i] = m; }); this.lines.forEach((m, i) => { if (i >= a.ropes.length) m.setEnabled(false); });
    const n = a.chips.length; this.chip.setEnabled(n > 0); if (n) {
      const M = new Float32Array(n * 16), C = new Float32Array(n * 4), T = new Matrix(), q = new Quaternion(), s = new Vector3(), t = new Vector3(), col = new Color3(), out = new Color3(); a.chips.forEach((c, i) => { Quaternion.RotationAxisToRef(new Vector3(c.axis.x, c.axis.y, c.axis.z), c.turn, q); s.set(c.r * 1.5, c.r, c.r * 1.2); t.set(c.p.x, c.p.y, c.p.z); Matrix.ComposeToRef(s, q, t, T); T.copyToArray(M, i * 16); col.set(...c.col); col.toLinearSpaceToRef(out); C.set([out.r, out.g, out.b, 1], i * 4); });
      this.chip.thinInstanceSetBuffer('matrix', M, 16, false); this.chip.thinInstanceSetBuffer('color', C, 4, false);
    }
    // ---------- somebody on the way down
    this.mouth.hold(r.mouth ? views.get(r.mouth.id) ?? null : null, r, a.rig); this.shake = r.shake;
  }
  private own: object | null = null;
  /** where its head is, for the camera and labels */
  head(): V3 | null { return this.act ? this.act.rig.pos[4] : null; }
}
/** sRGB to what the lights expect, darkened where the model says it's tucked away */
function tones(s: Skin) { const c = new Float32Array(s.n * 4), a = new Color3(), b = new Color3(); for (let i = 0; i < s.n; i++) { a.set(s.c[4 * i] / 255, s.c[4 * i + 1] / 255, s.c[4 * i + 2] / 255); a.toLinearSpaceToRef(b); const k = s.c[4 * i + 3] / 255; c[4 * i] = b.r * k; c[4 * i + 1] = b.g * k; c[4 * i + 2] = b.b * k; c[4 * i + 3] = 1; } return c; }
