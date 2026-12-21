// Babylon binding for a simulated person: skinned mesh, skeleton, props, and
// the per-frame animation driver that turns simulation state into a pose.
import {
  Bone, Matrix, Vector3, VertexData, Color3, Color4, Mesh, MeshBuilder, PBRMaterial, Quaternion, Scene, Skeleton,
  TransformNode, VertexBuffer, type AbstractMesh, type ShadowGenerator, InstancedMesh,
} from '@babylonjs/core';
import { Contact } from '../engine/contact';
import { V3, Q, clamp, smooth } from '../util/math';
import { B, BONE_NAMES, PARENT } from './skeletonDef';
import { buildHuman, shoeColors, type HumanGeometry } from './humanMesh';
import type { Appearance } from './appearance';
import { Rig, PoseSnapshot } from './rig';
import * as P from './poses';
import { ClimbAnimator, buildClimbGeom, type ClimbGeom } from './climbPose';
import type { Agent } from '../sim/agentTypes';
import type { ClimbWall } from '../sim/types';
import { wallFrame } from '../climbing/wallFrame';

export interface CharacterWorld {
  wall(id: number): ClimbWall | undefined;
  time: number;
  shadow?: ShadowGenerator;
}

let propLib: Record<string, Mesh> | null = null;

function props(scene: Scene) {
  if (propLib && propLib.chalk.getScene() === scene) return propLib;
  const mk = (name: string, m: Mesh, color: Color3, rough = 0.6, metal = 0) => {
    const mat = new PBRMaterial(name + 'Mat', scene);
    mat.albedoColor = color; mat.roughness = rough; mat.metallic = metal;
    m.material = mat; m.isPickable = false;
    m.registerInstancedBuffer(VertexBuffer.ColorKind, 4);
    m.instancedBuffers.color = new Color4(1, 1, 1, 1);
    m.setEnabled(false);
    return m;
  };
  const bag=MeshBuilder.CreateCylinder('pouch',{height:0.14,diameterTop:0.134,diameterBottom:0.113,tessellation:16},scene);
  const rim=MeshBuilder.CreateTorus('rim',{diameter:0.133,thickness:0.019,tessellation:16},scene);
  rim.position.y=0.07;
  const chalk=Mesh.MergeMeshes([bag,rim],true)!;
  const harness = MeshBuilder.CreateTorus('harnessSrc', { diameter: 0.33, thickness: 0.048, tessellation: 20 }, scene);
  harness.scaling.set(1, 1, 0.72);
  harness.bakeCurrentTransformIntoVertices();
  const phone = MeshBuilder.CreateBox('phoneSrc', { width: 0.075, height: 0.15, depth: 0.01 }, scene);
  const cup = MeshBuilder.CreateCylinder('cupSrc', { height: 0.11, diameterTop: 0.085, diameterBottom: 0.065, tessellation: 12 }, scene);
  const mop = MeshBuilder.CreateCylinder('mopSrc', { height: 1.35, diameter: 0.03, tessellation: 6 }, scene);
  const mopHead = MeshBuilder.CreateBox('mopHead', { width: 0.4, height: 0.05, depth: 0.12 }, scene);
  mopHead.position.y = -0.68; mopHead.bakeCurrentTransformIntoVertices();
  const mopM = Mesh.MergeMeshes([mop, mopHead], true)!;
  const drill = MeshBuilder.CreateBox('drillSrc', { width: 0.05, height: 0.2, depth: 0.16 }, scene);
  const clip = MeshBuilder.CreateBox('clipSrc', { width: 0.22, height: 0.3, depth: 0.015 }, scene);
  const badge = MeshBuilder.CreateBox('badgeSrc', { width: 0.065, height: 0.09, depth: 0.006 }, scene);
  propLib = {
    chalk: mk('chalk', chalk, new Color3(1, 1, 1), 0.85),
    harness: mk('harness', harness, new Color3(0.026, 0.024, 0.023), 0.7),
    phone: mk('phone', phone, new Color3(0.05, 0.05, 0.06), 0.3, 0.3),
    cup: mk('cup', cup, new Color3(0.95, 0.93, 0.9), 0.5),
    mop: mk('mop', mopM, new Color3(0.3, 0.55, 0.85), 0.6),
    drill: mk('drill', drill, new Color3(0.95, 0.6, 0.1), 0.5),
    clipboard: mk('clipb', clip, new Color3(0.4, 0.3, 0.2), 0.7),
    badge: mk('badge', badge, new Color3(1, 1, 1), 0.5),
  };
  return propLib;
}

const tq = new Quaternion(), tp = new Vector3();
const _q = new Q(), _v = new V3();
const UPV = new V3(0, 1, 0);

interface PropDef { key: string; bone: number; pos: V3; rot: Q; node: TransformNode; inst: InstancedMesh }

export class CharacterView {
  rig: Rig;
  root: TransformNode;
  ap: Appearance;
  private contact: Mesh;
  private skin: Mesh;
  private geo: HumanGeometry;
  private skeleton: Skeleton;
  private shoes = '';
  private snap = new PoseSnapshot();
  private blendT = 1;
  private blendDur = 0.3;
  private curKey = '';
  private phase = 0;
  private climb = new ClimbAnimator();
  private geom: ClimbGeom | null = null;
  private attach: Record<string, InstancedMesh> = {};
  private propDefs: PropDef[] = [];
  private lastT = 0;
  private skip = 0;
  seed: number;
  ability = 0.5;
  outlined = false;

  constructor(scene: Scene, ap: Appearance, id: number, shadow?: ShadowGenerator) {
    this.ap = ap;
    this.seed = (ap.seed % 1000) / 37;
    const geo = this.geo = buildHuman(ap);
    const layout = geo.layout;
    this.rig = new Rig(layout);
    this.root = new TransformNode('char' + id, scene);
    const contact=new Contact();
    contact.oval(0,0,0,0.38,0.3,0.25);
    contact.oval(-0.108,0,0.04,0.13,0.21,0.35);
    contact.oval(0.108,0,0.04,0.13,0.21,0.35);
    this.contact=contact.build(this.root);
    const skeleton = this.skeleton = new Skeleton('climber', 'rig' + id, scene);
    for (let b = 0; b < BONE_NAMES.length; b++) {
      const p = this.rig.restOff[b];
      new Bone(BONE_NAMES[b], skeleton, skeleton.bones[PARENT[b]] ?? null, Matrix.Translation(p.x,p.y,p.z));
    }
    const mesh = this.skin = new Mesh('climber' + id, scene);
    const data = new VertexData();
    data.positions = geo.positions; data.normals = geo.normals; data.indices = geo.indices;
    data.matricesIndices = geo.boneIdx; data.matricesWeights = geo.boneW;
    data.applyToMesh(mesh);
    mesh.setVerticesData(VertexBuffer.ColorKind, geo.colors, true);
    mesh.skeleton = skeleton;
    mesh.parent = this.root;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    mesh.receiveShadows = true;
    let fabric = scene.getMaterialByName('climberFabric') as PBRMaterial | null;
    if (!fabric) {
      fabric = new PBRMaterial('climberFabric',scene);
      fabric.roughness = 0.85; fabric.metallic = 0;
    }
    mesh.material = fabric;
    shadow?.addShadowCaster(mesh, false);
    // props, positioned each frame in the rig's bone frames
    const lib = props(scene);
    const s = layout.scaleY;
    const add = (key: string, bone: number, pos: V3, rot: V3, color?: [number, number, number]) => {
      const inst = lib[key].createInstance(key + id);
      inst.instancedBuffers.color = color ? new Color4(color[0], color[1], color[2], 1) : new Color4(1, 1, 1, 1);
      const node = new TransformNode(key + 'N' + id, scene);
      node.parent = this.root;
      node.rotationQuaternion = new Quaternion();
      inst.parent = node;
      inst.isPickable = false;
      inst.setEnabled(false);
      this.attach[key] = inst;
      this.propDefs.push({ key, bone, pos, rot: new Q().setEuler(rot.x, rot.y, rot.z), node, inst });
      if (shadow && (key === 'chalk' || key === 'harness')) shadow.addShadowCaster(inst);
    };
    const girth = 0.92 + ap.body.build * 0.3;
    add('chalk', B.pelvis, new V3(0.0, -0.063 * s, -0.185 * s), new V3(0.2, 0, 0), [0.125,0.152,0.184]);
    add('harness', B.pelvis, new V3(0, -0.045 * s, 0.0), new V3(0, 0, 0));
    this.attach.harness.scaling.set(1.39 * s, s, 1.39 * s);
    for (const side of [-1,1]) {
      const key = side < 0 ? 'strapL' : 'strapR';
      const inst = lib.harness.createInstance(key+id);
      inst.instancedBuffers.color = new Color4(1,1,1,1);
      inst.isPickable = false;
      inst.scaling.set(0.65*s,0.78*s,0.98*s);
      const node = new TransformNode(key,scene);
      node.parent = this.root; node.rotationQuaternion = new Quaternion();
      inst.parent = node;
      this.attach[key] = inst;
      this.propDefs.push({key,bone:side<0?B.thighL:B.thighR,pos:new V3(side*0.002*s,-0.124*s,0),rot:new Q(),node,inst});
    }
    add('phone', B.handR, new V3(-0.02, -0.09 * s, 0.01), new V3(0, Math.PI / 2, 0));
    add('cup', B.handR, new V3(-0.04, -0.08 * s, 0.03), new V3(0, 0, 0), [0.95, 0.93, 0.9]);
    add('mop', B.handR, new V3(-0.02, -0.08 * s, 0.0), new V3(0, 0, 0));
    add('drill', B.handR, new V3(-0.03, -0.08 * s, 0.04), new V3(0, 0, 0));
    add('clipboard', B.handL, new V3(0.04, -0.12 * s, 0.03), new V3(0, Math.PI / 2, 0.2));
    add('badge', B.chest, new V3(0.07 * s, 0.07 * s, 0.13 * s * girth), new V3(-0.15, 0, 0), ap.top === 'staff' ? ap.topColor : [1, 1, 1]);
  }

  setOutline(on: boolean) {
    if (this.outlined === on) return;
    this.outlined = on;
    {
      const m = this.skin;
      m.renderOutline = on;
      m.outlineColor = new Color3(1, 0.55, 0.2);
      m.outlineWidth = 0.008;
    }
  }

  dispose() {
    for (const p of this.propDefs) { p.inst.dispose(); p.node.dispose(); }
    this.skeleton.dispose();
    this.root.dispose();
  }

  get harnessWorld() { return this.climb.harnessW; }
  /** world position of the pelvis (for ropes, selection) */
  pelvisWorld(out = new V3()) {
    const p = this.rig.pelvisPos;
    const yaw = this.root.rotation.y;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return out.set(this.root.position.x + p.x * c + p.z * s, this.root.position.y + p.y, this.root.position.z - p.x * s + p.z * c);
  }
  jointWorld(b: number, out = new V3()) {
    const p = this.rig.wp[b];
    const yaw = this.root.rotation.y;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return out.set(this.root.position.x + p.x * c + p.z * s, this.root.position.y + p.y, this.root.position.z - p.x * s + p.z * c);
  }

  /** Advance animation. lod: 0 full, 1 reduced, 2 frozen */
  update(dt: number, a: Agent, world: CharacterWorld, lod: number) {
    if (this.shoes !== a.shoes) {
      this.shoes = a.shoes;
      const upper = a.shoes === 'street' ? this.ap.streetShoe : this.ap.climbShoe;
      shoeColors(this.geo, this.geo.colors, upper, [0.16,0.17,0.19]);
      this.skin.updateVerticesData(VertexBuffer.ColorKind, this.geo.colors);
    }
    if (this.curKey && lod >= 2) { this.skip++; if (this.skip % 6) return; dt *= 6; }
    else if (this.curKey && lod === 1) { this.skip++; if (this.skip % 2) { this.lastT += dt; return; } dt += this.lastT; this.lastT = 0; }
    const rig = this.rig;
    const s = rig.layout.scaleY;
    // activity key: changes trigger a cross-fade from the previous pose
    let key = a.anim + ':' + a.animVar;
    if (a.anim === 'climb' && a.climb) {
      const ph = a.climb.phase;
      key = 'climb:' + (ph === 'approach' ? 'a' : ph === 'fall' || ph === 'jump' || ph === 'land' ? 'f' : ph === 'lower' || ph === 'hang' ? 'l' : 'c');
    }
    if (key !== this.curKey) {
      this.snap.capture(rig);
      this.blendT = 0;
      this.blendDur = key.startsWith('climb:c') ? 0.7 : key === 'climb:f' ? 0.12 : key.startsWith('walk') || this.curKey.startsWith('walk') ? 0.25 : 0.4;
      if (!this.curKey) this.blendT = this.blendDur;
      this.curKey = key;
    }
    // world transform
    let rootX = a.x, rootY = a.y, rootZ = a.z, yaw = a.yaw;
    const ctx: P.PoseCtx = {
      t: a.animT, time: world.time, seed: this.seed, look: null, speed: a.speed, phase: this.phase,
      seatH: a.seatH, variant: a.animVar, carry: a.carry, ability: this.ability,
    };
    rig.reset();
    if (a.anim === 'climb' && a.climb) {
      const wall = world.wall(a.climb.wallId);
      const route = wall?.routes.find((r) => r.id === a.climb!.routeId);
      if (wall && route) {
        const fr = wallFrame(wall);
        const gk = `${route.id}|${fr.key}`;
        if (!this.geom || this.geom.key !== gk) { this.geom = buildClimbGeom(fr, route); this.climb.hasPelvis = false; }
        const g = this.geom;
        rootX = g.root.x; rootY = g.root.y; rootZ = g.root.z; yaw = g.yaw;
        if (a.climb.phase === 'approach') {
          ctx.look = this.toLocal(g.hp[route.startContacts[1]] ?? g.anchor, rootX, rootY, rootZ, yaw);
          P.stand(rig, ctx, { sway: 0.5 });
          const chalking = (a.animT % 7) < 2.2;
          if (chalking) {
            for (const side of [-1, 1]) {
              const t = new V3(side * 0.03 * s, rig.restPelvis.y - 0.02 * s, -0.17 * s);
              rig.armIK(side, t, new V3(side, 0, 0.5), new V3(0, -1, -0.2).normalize(), new V3(-side, 0, 0));
            }
          } else P.relaxedArms(rig, ctx);
          rig.look(V3.sub(ctx.look, rig.joint(B.head), new V3()), 1);
        } else {
          this.climb.pose(rig, a.climb, g, world.time, this.seed, this.ability);
        }
      } else P.poseIdle(rig, ctx);
    } else {
      if (a.look) ctx.look = this.toLocal(a.look, rootX, rootY, rootZ, yaw);
      if (a.anim !== 'walk' && this.geom) { this.geom = null; }
      switch (a.anim) {
        case 'walk': {
          const L = clamp(a.speed * (a.speed > 2.2 ? 0.42 : 0.5), 0.12, a.speed > 2.2 ? 1.1 : 0.78) * s;
          this.phase = (this.phase + (dt * Math.PI * a.speed) / L) % (Math.PI * 2);
          ctx.phase = this.phase;
          if (a.speed < 0.05) P.poseIdle(rig, ctx); else P.poseWalk(rig, ctx);
          break;
        }
        case 'sit': P.poseSit(rig, ctx); break;
        case 'eat': ctx.variant = 2; P.poseSit(rig, ctx); break;
        case 'shoes': P.poseShoes(rig, ctx); break;
        case 'talk': P.poseTalk(rig, ctx); break;
        case 'phone': case 'wait': P.posePhone(rig, ctx); break;
        case 'drink': P.poseDrink(rig, ctx); break;
        case 'stretch': P.poseStretch(rig, ctx); break;
        case 'harness': P.poseHarness(rig, ctx); break;
        case 'desk': P.poseDesk(rig, ctx, false); break;
        case 'deskStaff': P.poseDesk(rig, ctx, true); break;
        case 'barista': P.poseBarista(rig, ctx); break;
        case 'matsit': P.poseMatSit(rig, ctx); break;
        case 'clean': P.poseClean(rig, ctx); break;
        case 'belay': P.poseBelay(rig, ctx); break;
        case 'instruct': P.poseInstruct(rig, ctx); break;
        case 'cheer': case 'spectate': P.poseCheer(rig, ctx); break;
        case 'hang': P.poseHang(rig, ctx, 2.25); break;
        case 'strength': P.poseStrength(rig, ctx); break;
        case 'browse': P.poseBrowse(rig, ctx); break;
        case 'inspect': case 'setting': P.poseInspect(rig, ctx); break;
        case 'recover': P.poseRecover(rig, ctx); break;
        case 'toilet': P.poseIdle(rig, ctx); break;
        default: P.poseIdle(rig, ctx);
      }
    }
    // cross-fade
    if (this.blendT < this.blendDur) {
      this.blendT += dt;
      const w = 1 - smooth(this.blendT / this.blendDur);
      if (w > 0.001) this.snap.blendInto(rig, w);
    }
    this.root.position.set(rootX, rootY, rootZ);
    this.root.rotation.y = yaw;
    const pel=rig.pelvisPos;
    this.contact.position.set(pel.x,rootY>0.02?0.004:0.015,pel.z);
    this.contact.setEnabled(pel.y<rig.restPelvis.y+0.19);
    // props
    const carry = a.anim === 'climb' ? 'none' : a.carry;
    this.attach.phone.setEnabled(carry === 'phone' || a.anim === 'phone' || a.anim === 'wait' || (a.anim === 'sit' && a.animVar % 5 === 1));
    this.attach.cup.setEnabled(carry === 'cup' || a.anim === 'drink' || a.anim === 'eat');
    this.attach.mop.setEnabled(carry === 'mop' || a.anim === 'clean');
    this.attach.drill.setEnabled(carry === 'drill');
    this.attach.clipboard.setEnabled(carry === 'clipboard' || a.anim === 'inspect');
    this.attach.chalk.setEnabled(a.chalk);
    for (const name of ['harness','strapL','strapR']) this.attach[name].setEnabled(a.harness || !!a.climb?.roped);
    this.attach.badge.setEnabled(this.ap.top === 'staff');
    this.writeBones();
  }

  private toLocal(p: { x: number; y: number; z: number }, rx: number, ry: number, rz: number, yaw: number) {
    const dx = p.x - rx, dy = p.y - ry, dz = p.z - rz;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return new V3(dx * c - dz * s, dy, dx * s + dz * c);
  }

  /** The bind pose uses the same local bone frames as the IK solver. */
  private writeBones() {
    const r = this.rig;
    for (let b = 0; b < this.skeleton.bones.length; b++) {
      const q = r.local[b], bone = this.skeleton.bones[b];
      bone.setRotationQuaternion(tq.set(q.x, q.y, q.z, q.w));
      if (b === B.pelvis) {
        const p = r.pelvisPos;
        bone.setPosition(tp.set(p.x,p.y,p.z));
      }
    }
    for (const p of this.propDefs) {
      if (!p.inst.isEnabled(false)) continue;
      if (p.key === 'mop' && r.mopHead) {
        // handle runs from the floor contact up through the hands
        const h = r.mopHead, d = r.mopDir;
        p.node.position.set(h.x + d.x * 0.68, h.y + d.y * 0.68, h.z + d.z * 0.68);
        _q.setFromUnitVectors(UPV, d);
        p.node.rotationQuaternion!.set(_q.x, _q.y, _q.z, _q.w);
        continue;
      }
      const q = r.wr[p.bone];
      _v.copy(p.pos).applyQ(q).add(r.wp[p.bone]);
      p.node.position.set(_v.x, _v.y, _v.z);
      _q.mulQ(q, p.rot);
      p.node.rotationQuaternion!.set(_q.x, _q.y, _q.z, _q.w);
    }
  }
}

export function disposeCharacterShared() { propLib = null; }
export type { AbstractMesh };
