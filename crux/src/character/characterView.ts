// Babylon binding for a simulated person: skinned mesh, skeleton and gear on
// the movement worked out by Mover.
import { slim } from '../engine/device';
import { finishOf } from '../engine/gi';
import { Axis, Bone, Matrix, Vector3, VertexData, Color3, Color4, Mesh, PBRMaterial, Quaternion, Scene, Skeleton, TransformNode, VertexBuffer, type ShadowGenerator, type InstancedMesh } from '@babylonjs/core';
import { Contact } from '../engine/contact';
import { V3, Q, clamp, smooth, damp, angleDiff, noise1 } from '../util/math';
import { B, BONE_NAMES, PARENT } from './skeletonDef';
import { buildHuman, shoeColors, shod, X, type HumanGeometry } from './humanMesh';
import type { Appearance } from './appearance';
import * as K from './stagePoses';
import { Mover, type CharacterWorld, type Prop } from './mover';
import { dropStrap, gear, guitar, PINS, strapFor, disposeGear } from './gear';
import { CELLS, pieces, sparse, type Joined } from '../world/thin';
import type { Agent } from '../sim/agentTypes';
export type { CharacterWorld } from './mover';

const _lid = new Quaternion();
const tq = new Quaternion(), tp = new Vector3(), ts = new Vector3();
const _q = new Q(), _v = new V3();
interface Prop3 extends Prop { node: TransformNode; inst: InstancedMesh; mix?: { p0: Vector3; p1: Vector3; q0: Quaternion; q1: Quaternion; fresh: boolean } }

export class CharacterView extends Mover {
  root: TransformNode;
  private trunk: Uint8Array | null = null;
  /** one of the visiting stars, still in ordinary clothes because their own model hasn't arrived yet */
  plain = '';
  private contact: Mesh;
  private skin: Mesh;
  private geo: HumanGeometry;
  private skeleton: Skeleton;
  private shoes = '';
  declare readonly gear: Map<string, Prop3>;
  private lastT = 0; private skip = 0; private lod = 0;
  /** People solved less than once a frame are eased from one solved pose to the next, so nobody ever ticks. */
  private mix = { from: new Float32Array(BONE_NAMES.length * 4 + 7), to: new Float32Array(BONE_NAMES.length * 4 + 7), now: new Float32Array(BONE_NAMES.length * 4 + 7), n: 0, i: 0, wall: false, snap: true };
  private grip = [0.3, 0.3]; private blink = 1; private blinkAt = 0; private mouth = 0;
  private glance = { x: 0, y: 0 }; private gaze = { x: 0, y: 0 }; private glanceAt = 0; private droop = 0;
  outlined = false;

  constructor(private scene: Scene, ap: Appearance, id: number, private shadow?: ShadowGenerator) {
    const geo = buildHuman(ap); super(ap, id, geo.layout); this.geo = geo;
    this.droop = ((ap.seed * 7) % 5) * 0.03;
    this.root = new TransformNode('char' + id, scene);
    const contact = new Contact();
    contact.oval(0, 0, 0, 0.38, 0.3, 0.25);
    contact.oval(-0.108, 0, 0.04, 0.13, 0.21, 0.35);
    contact.oval(0.108, 0, 0.04, 0.13, 0.21, 0.35);
    this.contact = contact.build(this.root);
    const skeleton = this.skeleton = new Skeleton('climber', 'rig' + id, scene);
    for (let b = 0; b < BONE_NAMES.length; b++) {
      const p = this.rig.restOff[b];
      new Bone(BONE_NAMES[b], skeleton, skeleton.bones[PARENT[b]] ?? null, Matrix.Translation(p.x, p.y, p.z));
    }
    const abs = (b: number) => (b < 20 ? geo.layout.joints[b] : geo.extra[b - 20].pos);
    geo.extra.forEach((e, i) => { const o = V3.sub(e.pos, abs(e.parent), new V3()); new Bone('x' + i, skeleton, skeleton.bones[e.parent], Matrix.Translation(o.x, o.y, o.z)); });
    const mesh = this.skin = new Mesh('climber' + id, scene);
    const data = new VertexData();
    data.positions = geo.positions; data.normals = geo.normals; data.indices = geo.indices as unknown as number[];
    data.applyToMesh(mesh);
    slim(mesh, VertexBuffer.MatricesIndicesKind, geo.boneIdx, 'whole'); slim(mesh, VertexBuffer.MatricesWeightsKind, geo.boneW, 'short');
    this.recolour = slim(mesh, VertexBuffer.ColorKind, geo.colors, 'short', true);
    mesh.setVerticesData('gymRest', geo.rest, false, 3); slim(mesh, 'gymKind', geo.kind, 'byte');
    if (ap.exact) { const n = geo.positions.length / 3; this.trunk = new Uint8Array(n); for (let i = 0; i < n; i++) { let k = 0; for (let j = 1; j < 4; j++) if (geo.boneW[4 * i + j] > geo.boneW[4 * i + k]) k = j; const b = geo.boneIdx[4 * i + k]; this.trunk[i] = b >= B.pelvis && b <= B.chest ? 1 : 0; } }
    geo.boneIdx = geo.boneW = geo.kind = new Float32Array(0);
    this.joined = pieces(geo.positions, geo.indices, false); this.triangles(false);
    mesh.skeleton = skeleton;
    mesh.parent = this.root;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.receiveShadows = true;
    let fabric = scene.getMaterialByName('climberFabric') as PBRMaterial | null;
    if (!fabric) { fabric = new PBRMaterial('climberFabric', scene); fabric.roughness = 0.85; fabric.metallic = 0; finishOf(fabric, { folk: true }); }
    mesh.material = fabric;
    shadow?.addShadowCaster(mesh, false);
  }

  private recolour!: (c: Float32Array) => void;
  private joined!: Joined; private spans: [number, number][] = []; private span = -1;
  /** The same body with all, some and few of its triangles, packed end to end; only the stretch that suits the distance is drawn. */
  private triangles(climbing: boolean) {
    const near = shod(this.geo, climbing), sets = [near, ...CELLS.map((c) => sparse(this.geo.positions, near, this.joined, c * this.rig.layout.scaleY))], all = new Uint32Array(sets.reduce((n, s) => n + s.length, 0));
    let n = 0; this.spans = sets.map((s) => { all.set(s, n); n += s.length; return [n - s.length, s.length]; });
    this.skin.setIndices(all); const k = Math.max(0, this.span); this.span = -1; this.detail(k);
  }
  /** 0 close up, 1 across the room, 2 far off */
  detail(k: number) {
    if (k === this.span) return; this.span = k;
    const m = this.skin.subMeshes[0]; [m.indexStart, m.indexCount] = this.spans[k];
  }

  protected make(q: Prop): Prop {
    const p = q as Prop3, inst = p.inst = gear(this.scene)[p.src].createInstance(p.key + this.id);
    if (p.color) inst.instancedBuffers.color = new Color4(p.color[0], p.color[1], p.color[2], 1);
    const node = p.node = new TransformNode(p.key + 'N' + this.id, this.scene);
    node.parent = this.root; node.rotationQuaternion = new Quaternion();
    inst.parent = node; inst.isPickable = false; inst.scaling.set(...p.size);
    if (!/^(leg|chalkBelt|racked|biner|device|knot)/.test(p.src)) this.shadow?.addShadowCaster(inst); // too small to notice, and they sit against the body
    return p;
  }
  protected toggled(p: Prop) { (p as Prop3).inst.setEnabled(p.on); }
  protected size(p: Prop, x: number, y: number, z: number) { (p as Prop3).inst.scaling.set(x, y, z); }
  protected owns(axe: string) { return !!guitar(this.scene, axe); }
  protected sling(q: Prop | null, back: boolean, s: number) {
    if (q && !back && this.trunk) {
        const name = 'strap' + this.id;
        if (!gear(this.scene)[name]) { const pin = (p: V3) => p.clone().scale(s).applyQ(K.SLUNG.rot).add(q.pos), [h, t] = PINS[this.axe.slice(0, this.axe.lastIndexOf('_'))]; strapFor(this.scene, name, this.geo.positions, this.trunk, this.rig.layout.joints[B.chest], s, pin(h), pin(t)); }
        this.wear(true, 'strap', name, B.chest);
      } else this.wear(false, 'strap');
  }
  protected jumped(onWall: boolean) { this.mix.snap ||= !onWall || !this.mix.wall; }
  protected place(x: number, y: number, z: number, yaw: number) { super.place(x, y, z, yaw); this.root.position.set(x, y, z); this.root.rotation.y = yaw; }
  /** (the floor they stand on may have been let down a little since) */
  protected toWorld(p: V3, out: V3) { this.at.y = this.root.position.y; return super.toWorld(p, out); }

  setOutline(on: boolean) {
    if (this.outlined === on) return;
    this.outlined = on;
    this.skin.renderOutline = on;
    this.skin.outlineColor = new Color3(1, 0.55, 0.2);
    this.skin.outlineWidth = 0.008;
  }

  dispose() {
    for (const p of this.gear.values()) { p.inst.dispose(); p.node.dispose(); }
    dropStrap(this.scene, 'strap' + this.id);
    this.skeleton.dispose();
    this.root.dispose();
  }

  /** Advance animation. lod: 0 full, 1 every other frame, 2 every sixth */
  update(dt: number, a: Agent, world: CharacterWorld, lod: number) {
    this.lod = lod;
    if (this.shoes !== a.shoes) {
      this.shoes = a.shoes;
      shoeColors(this.geo, this.geo.colors, a.shoes === 'street' ? this.ap.streetShoe : this.ap.climbShoe, [0.16, 0.17, 0.19], a.shoes !== 'street');
      this.recolour(this.geo.colors);
      this.triangles(a.shoes !== 'street');
    }
    const onWall = this.climbing = a.anim === 'climb' && !!a.climb;
    this.follow(dt, a, onWall);
    if (this.curKey && lod > 0) {
      this.skip++; this.lastT += dt;
      if (this.skip % (lod === 1 ? 2 : 6)) { if (!onWall) this.place(this.pos.p.x, this.pos.p.y, this.pos.p.z, this.yaw); if (this.mix.n) { this.mix.i++; if (lod === 1 || this.mix.i % 2) this.blend(); else if (this.mix.wall) this.placeMix(); } return; }
      dt = this.lastT;
    }
    this.lastT = 0;
    this.solve(dt, a, world, onWall);
  }
  protected show(dt: number, a: Agent, time: number, grip: [number, number], onWall: boolean) {
    const rig = this.rig, pel = rig.pelvisPos, lod = this.lod;
    this.contact.position.set(pel.x, this.at.y > 0.02 ? 0.004 : 0.015, pel.z);
    this.contact.setEnabled(pel.y < rig.restPelvis.y + 0.19 && a.anim !== 'munched');
    this.face(dt, a, time, grip);
    this.writeBones(lod === 0 ? 0 : lod === 1 ? 2 : 6, onWall);
  }

  /** Blinking, talking and finger movement. */
  private face(dt: number, a: Agent, time: number, grip: [number, number]) {
    if (time > this.blinkAt) this.blinkAt = time + 1.6 + ((this.seed * 7.3 + time * 1.7) % 1) * 3.8;
    const since = this.blinkAt - time;
    this.blink = since < 0.18 ? smooth(Math.abs(since - 0.07) / 0.09) : a.anim === 'talk' && a.animVar === 12 ? 0.36 : 1;
    const speaking = (a.anim === 'talk' && a.animVar === 10) || a.anim === 'present' || a.anim === 'instruct' || (a.anim === 'deskStaff' && a.animVar === 1);
    const laugh = (a.anim === 'talk' && a.animVar === 12) || a.anim === 'cheer' || a.anim === 'podium' || a.anim === 'selfie';
    this.mouth = damp(this.mouth, speaking ? Math.max(0, noise1(time * 7, this.seed) + 0.22) * 1.5 : laugh ? 0.94 + 0.06 * Math.sin(time * 9 + this.seed) : 0, 18, dt);
    for (const i of [0, 1]) this.grip[i] = damp(this.grip[i], grip[i], 11, dt);
    const bones = this.skeleton.bones;
    const curl = (b: number, ax: number, ay: number, az: number, ang: number) => { _q.setAxisAngle(ax, ay, az, ang); bones[b].setRotationQuaternion(tq.set(_q.x, _q.y, _q.z, _q.w)); };
    for (const i of [0, 1]) {
      const g = this.grip[i], d = i ? -1 : 1;
      curl(i ? X.fingR : X.fingL, 0, 0, 1, d * (g * 1.35 - 0.04));
      curl(i ? X.tipR : X.tipL, 0, 0, 1, d * (0.08 + g * 1.45));
      curl(i ? X.thumbR : X.thumbL, 0.35, 0, 0.94, d * (g * 0.75 - 0.1));
    }
    bones[X.eyes].setRotationQuaternion(Quaternion.RotationAxisToRef(Axis.X, (1 - this.blink) * 1.02 + this.droop, _lid));
    // eyes dart to something new, rest, then dart again
    if (time > this.glanceAt) { const r = noise1(time * 3.1, this.seed + 21), q = noise1(time * 2.3, this.seed + 33); this.glanceAt = time + 0.7 + Math.abs(q) * 2.6; this.glance.x = Math.abs(r) < 0.25 ? 0 : r * 0.5; this.glance.y = q * 0.2; }
    this.gaze.x = damp(this.gaze.x, this.glance.x, 22, dt); this.gaze.y = damp(this.gaze.y, this.glance.y, 22, dt);
    Quaternion.RotationYawPitchRollToRef(clamp(this.gaze.x, -0.32, 0.32), clamp(this.gaze.y, -0.16, 0.16), 0, _lid);
    bones[X.gazeL].setRotationQuaternion(_lid); bones[X.gazeR].setRotationQuaternion(_lid);
    // the resting smile gives way to an open mouth as it parts
    const m = this.mouth, open = m > 0.1, o = Math.min(1, m);
    bones[X.mouth].setScale(open ? ts.setAll(0.001) : ts.set(1, 1 + o, 1));
    bones[X.laugh].setScale(open ? ts.set(speaking ? 0.62 + o * 0.12 : 0.72 + o * 0.28, 0.16 + 0.84 * o, 1) : ts.setAll(0.001));
    bones[X.brows].setPosition(tp.set(this.brow().x, this.brow().y + (speaking ? noise1(time * 1.3, this.seed + 9) * 0.004 : laugh ? 0.004 : 0), this.brow().z));
  }
  /** Top half out of sight down something's throat: it's folded up small, with whatever they were wearing. */
  swallowed(on: boolean) { this.skeleton.bones[B.spine].setScale(on ? ts.set(0.5, 0.3, 0.5) : ts.setAll(1)); for (const p of this.gear.values()) p.node.setEnabled(!on); }
  /** Hold a face for a portrait: 1 delighted, 0.5 pleasant enough, 0 fed up. */
  express(mood: number) {
    const b = this.skeleton.bones, br = this.brow(), S = ts;
    b[X.eyes].setRotationQuaternion(Quaternion.RotationAxisToRef(Axis.X, mood < 0.42 ? 0.3 : this.droop, _lid)); _lid.set(0, 0, 0, 1); b[X.gazeL].setRotationQuaternion(_lid); b[X.gazeR].setRotationQuaternion(_lid);
    if (mood > 0.72) { b[X.mouth].setScale(S.setAll(0.001)); b[X.laugh].setScale(S.set(0.86, 0.6, 1)); b[X.brows].setPosition(tp.set(br.x, br.y + 0.006, br.z)); }
    else { b[X.laugh].setScale(S.setAll(0.001)); b[X.mouth].setScale(mood < 0.42 ? S.set(0.8, -0.5, 1) : S.set(1, 1, 1)); b[X.brows].setPosition(tp.set(br.x, br.y - (mood < 0.42 ? 0.007 : 0), br.z)); }
  }
  private _brow: V3 | null = null;
  private brow() { return (this._brow ??= V3.sub(this.geo.extra[X.brows - 20].pos, this.geo.layout.joints[B.head], new V3())); }

  /** The bind pose uses the same local bone frames as the IK solver. */
  private writeBones(n: number, wall: boolean) {
    const r = this.rig, m = this.mix, N = BONE_NAMES.length, t = m.to, e = N * 4;
    for (let b = 0; b < N; b++) { const q = r.local[b], o = b * 4; t[o] = q.x; t[o + 1] = q.y; t[o + 2] = q.z; t[o + 3] = q.w; }
    t[e] = r.pelvisPos.x; t[e + 1] = r.pelvisPos.y; t[e + 2] = r.pelvisPos.z;
    t[e + 3] = this.root.position.x; t[e + 4] = this.root.position.y; t[e + 5] = this.root.position.z; t[e + 6] = this.root.rotation.y;
    this.placeGear();
    if (n && !m.snap) { m.from.set(m.now); m.n = n; m.i = 1; m.wall = wall && m.wall; m.wall ||= wall; } else { m.from.set(t); m.n = n ? n : 0; m.i = 1; m.wall = wall; }
    m.snap = false;
    this.blend();
  }
  private placeMix() {
    const m = this.mix, e = BONE_NAMES.length * 4 + 3, k = Math.min(1, m.i / m.n), f = m.from, t = m.to, n = m.now;
    for (let i = e; i < e + 3; i++) n[i] = f[i] + (t[i] - f[i]) * k;
    n[e + 3] = f[e + 3] + angleDiff(f[e + 3], t[e + 3]) * k;
    this.place(n[e], n[e + 1], n[e + 2], n[e + 3]);
  }
  /** Show the pose part-way between the last one solved and the newest. */
  private blend() {
    const m = this.mix, N = BONE_NAMES.length, k = m.n ? Math.min(1, m.i / m.n) : 1, f = m.from, t = m.to, w = m.now;
    if (k < 1) for (let o = 0; o < N * 4; o += 4) {
      const s = f[o] * t[o] + f[o + 1] * t[o + 1] + f[o + 2] * t[o + 2] + f[o + 3] * t[o + 3] < 0 ? -k : k, j = 1 - k;
      const x = f[o] * j + t[o] * s, y = f[o + 1] * j + t[o + 1] * s, z = f[o + 2] * j + t[o + 2] * s, q = f[o + 3] * j + t[o + 3] * s, l = 1 / Math.hypot(x, y, z, q);
      w[o] = x * l; w[o + 1] = y * l; w[o + 2] = z * l; w[o + 3] = q * l;
    } else w.set(t);
    const e = N * 4; if (k < 1) for (let i = e; i < e + 3; i++) w[i] = f[i] + (t[i] - f[i]) * k;
    for (let b = 0; b < N; b++) { const o = b * 4; this.skeleton.bones[b].setRotationQuaternion(tq.set(w[o], w[o + 1], w[o + 2], w[o + 3])); }
    this.skeleton.bones[B.pelvis].setPosition(tp.set(w[e], w[e + 1], w[e + 2]));
    if (m.n && m.wall) this.placeMix();
    for (const p of this.gear.values()) {
      if (!p.inst.isEnabled(false)) continue;
      const g = p.mix; if (!g) continue;
      const u = g.fresh ? 1 : k; if (k >= 1) g.fresh = false;
      Vector3.LerpToRef(g.p0, g.p1, u, p.node.position); Quaternion.SlerpToRef(g.q0, g.q1, u, p.node.rotationQuaternion!);
    }
  }
  private placeGear() {
    for (const p of this.gear.values()) {
      if (!p.inst.isEnabled(false)) { p.mix = undefined; continue; }
      if (p.mix) { p.mix.p0.copyFrom(p.node.position); p.mix.q0.copyFrom(p.node.rotationQuaternion!); } else p.mix = { p0: new Vector3(), p1: new Vector3(), q0: new Quaternion(), q1: new Quaternion(), fresh: true };
      this.gearAt(p, _v, _q); p.mix.p1.set(_v.x, _v.y, _v.z); p.mix.q1.set(_q.x, _q.y, _q.z, _q.w);
    }
  }
}

export function disposeCharacterShared() { disposeGear(); }
