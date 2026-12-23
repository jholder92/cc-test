// Babylon binding for a simulated person: skinned mesh, skeleton, gear, and
// the per-frame animation driver that turns simulation state into movement.
import { ropeTint } from '../climbing/routes';
import { slim } from '../engine/device';
import { finishOf } from '../engine/gi';
import { Axis, Bone, Matrix, Vector3, VertexData, Color3, Color4, Mesh, PBRMaterial, Quaternion, Scene, Skeleton, TransformNode, VertexBuffer, type ShadowGenerator, type InstancedMesh } from '@babylonjs/core';
import { Contact } from '../engine/contact';
import { V3, Q, clamp, smooth, damp, angleDiff, noise1 } from '../util/math';
import { B, BONE_NAMES, PARENT } from './skeletonDef';
import { buildHuman, shoeColors, shod, X, type HumanGeometry } from './humanMesh';
import type { Appearance } from './appearance';
import { Rig } from './rig';
import * as H from './handwork';
import * as P from './poses';
import * as F from './funPoses';
import * as K from './stagePoses';
import * as R from './rituals';
import { Follow, Inertia } from './motion';
import { dropStrap, gear, guitar, PINS, strapFor, disposeGear, BAGS, KIT } from './gear';
import { CELLS, pieces, sparse, type Joined } from '../world/thin';
/** how far the harness sits above the hip joint */
const HIP = 0.008;
import * as T from './training';
import { ClimbAnimator, buildClimbGeom, type ClimbGeom } from './climbPose';
import { GROUND_PHASES, UNTIED, type Agent } from '../sim/agentTypes';
import type { ClimbWall } from '../sim/types';
import type { Solid } from '../climbing/elbowRoom';
import { wallFrame, wallLocalToWorld } from '../climbing/wallFrame';
import { CLIP_IN, CLIP_OUT, GATE_NEAR, gateLoop, gatePose, gateStand } from '../climbing/belayGate';

const _lid = new Quaternion();
export interface CharacterWorld {
  wall(id: number): ClimbWall | undefined;
  agent(id: number): Agent | undefined;
  /** hips of someone else in the scene */
  hips?(id: number): V3 | null;
  /** standing height of the floor */
  floor?(x: number, z: number): number;
  /** what else is in the way beside a wall, and a number that changes with the layout */
  solid?(wallId: number): Solid; layout?: number;
  time: number;
  shadow?: ShadowGenerator;
}

const tq = new Quaternion(), tp = new Vector3(), ts = new Vector3();
const _q = new Q(), _v = new V3();
const UPV = new V3(0, 1, 0);

interface Prop { bone: number; pos: V3; rot: Q; node: TransformNode; inst: InstancedMesh; key: string; s: number; mix?: { p0: Vector3; p1: Vector3; q0: Quaternion; q1: Quaternion; fresh: boolean } }

/** How far the fingers close for each activity: [left, right]. 0 flat, 1 fist. */
const GRIP: Record<string, [number, number]> = {
  idle: [0.34, 0.34], walk: [0.42, 0.42], sit: [0.3, 0.3], talk: [0.22, 0.22], phone: [0.3, 0.62], wait: [0.3, 0.62], drink: [0.34, 0.66],
  belay: [0.86, 0.95], hang: [0.62, 0.62], pullup: [0.95, 0.95], clean: [0.95, 0.95], instruct: [0.12, 0.12], cheer: [0.5, 0.5], barista: [0.55, 0.55], strength: [0.95, 0.95],
  setting: [0.4, 0.9], inspect: [0.7, 0.55], eat: [0.4, 0.6], mime: [0.4, 0.4], selfie: [0.25, 0.7], present: [0.12, 0.92], wave: [0.3, 0.02],
  podium: [0.9, 0.9], highfive: [0.3, 0], restock: [0.4, 0.55], chant: [0.95, 0.95], sing: [0.2, 0.92], guitar: [0.72, 0.7], drums: [0.9, 0.9], routine: [0.15, 0.15], dance: [0.35, 0.35], bigsuit: [0.12, 0.12], bow: [0.4, 0.4], film: [0.55, 0.75], boom: [0.95, 0.95], sign: [0.7, 0.8], pizza: [0.35, 0.35], shoes: [0.6, 0.6], harness: [0.75, 0.75],
};

/** standing about: if they're on the move, their legs should be too */
const STANDING = new Set(['walk', 'idle', 'phone', 'wait', 'wait_order', 'talk', 'drink', 'cheer', 'spectate']);
const FLOOR = new Set([...STANDING, 'belay', 'instruct', 'film', 'chant', 'boom', 'highfive', 'selfie', 'mime', 'wave', 'inspect', 'sit', 'eat', 'shoes']);
const TOWELS: [number, number, number][] = [[0.88, 0.86, 0.8], [0.13, 0.4, 0.42], [0.75, 0.42, 0.2]];
export class CharacterView {
  private filling = false;
  rig: Rig;
  root: TransformNode;
  ap: Appearance;
  /** which guitar is theirs, if they brought one */
  axe = '';
  private trunk: Uint8Array | null = null;
  /** one of the visiting stars, still in ordinary clothes because their own model hasn't arrived yet */
  plain = '';
  climb = new ClimbAnimator();
  private contact: Mesh;
  private skin: Mesh;
  private geo: HumanGeometry;
  private skeleton: Skeleton;
  private shoes = '';
  private inertia = new Inertia();
  private curKey = ''; private held: Agent['carry'] = 'none';
  private phase = 0;
  private geom: ClimbGeom | null = null; private geomWas = '';
  private gear = new Map<string, Prop>();
  private lastT = 0;
  private skip = 0; private gateV = 0; private lastSess: object | null = null;
  /** People solved less than once a frame are eased from one solved pose to the next, so nobody ever ticks. */
  private mix = { from: new Float32Array(BONE_NAMES.length * 4 + 7), to: new Float32Array(BONE_NAMES.length * 4 + 7), now: new Float32Array(BONE_NAMES.length * 4 + 7), n: 0, i: 0, wall: false, snap: true };
  // where the body is and how it is moving, eased from the simulation's position
  private pos = new Follow();
  private yaw = 0; private yawV = 0; private turn = 0; private turning = 0; private stride = 0; private v = 0; private moving = false;
  private placed = false;
  private frame = { x: 0, y: 0, z: 0, yaw: 0 };
  /** on a route, or standing at the foot of one */
  climbing = false;
  private glide = { x: 0, y: 0, z: 0, yaw: 0 };
  /** how far from the start holds the climber is standing, after landing out on the mat */
  private rope = { idle: 0, on: 0, at: 0, y: 0, id: -1, owed: 0, u: 0, take: false, lock: 0, lean: 0, clips: 0, look: new Follow() };
  private stray = new V3(); private strayYaw = 0;
  private grip = [0.3, 0.3]; private blink = 1; private blinkAt = 0; private mouth = 0;
  private glance = { x: 0, y: 0 }; private gaze = { x: 0, y: 0 }; private glanceAt = 0; private droop = 0;
  seed: number;
  private kit = 0;
  ability = 0.5;
  outlined = false;
  /** wearing swimming things */
  swim = false; outdoors = false;

  constructor(private scene: Scene, ap: Appearance, private id: number, private shadow?: ShadowGenerator) {
    this.ap = ap;
    this.kit = Math.abs(ap.seed * 13 + 5) % KIT.length; this.seed = (ap.seed % 1000) / 37; this.droop = ((ap.seed * 7) % 5) * 0.03;
    const geo = this.geo = buildHuman(ap);
    this.rig = new Rig(geo.layout);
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

  /** Show or hide a piece of gear, creating it the first time it's needed. */
  private wear(on: boolean, key: string, src = key, bone: number = B.handR, pos = new V3(), rot = new V3(), scale: number | [number, number, number] = 1, color?: [number, number, number]) {
    let p = this.gear.get(key);
    if (!p) {
      if (!on) return null;
      const inst = gear(this.scene)[src].createInstance(key + this.id);
      if (color) inst.instancedBuffers.color = new Color4(color[0], color[1], color[2], 1);
      const node = new TransformNode(key + 'N' + this.id, this.scene);
      node.parent = this.root; node.rotationQuaternion = new Quaternion();
      inst.parent = node; inst.isPickable = false;
      if (typeof scale === 'number') inst.scaling.setAll(scale); else inst.scaling.set(...scale);
      if (!/^(leg|chalkBelt|racked|biner|device|knot)/.test(src)) this.shadow?.addShadowCaster(inst); // too small to notice, and they sit against the body
      this.gear.set(key, (p = { key, bone, pos, rot: new Q().setEuler(rot.x, rot.y, rot.z), node, inst, s: 1 }));
    }
    if (p.inst.isEnabled(false) !== on) p.inst.setEnabled(on);
    return on ? p : null;
  }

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

  private toWorld(p: V3, out: V3) {
    const yaw = this.root.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw), r = this.root.position;
    return out.set(r.x + p.x * c + p.z * s, r.y + p.y, r.z - p.x * s + p.z * c);
  }
  /** world position of the pelvis (for ropes, selection) */
  pelvisWorld(out = new V3()) { return this.toWorld(this.rig.pelvisPos, out); }
  jointWorld(b: number, out = new V3()) { return this.toWorld(this.rig.wp[b], out); }
  /** a point fixed to a bone, in world space */
  boneWorld(b: number, x: number, y: number, z: number, out = new V3()) { const s = this.rig.layout.scaleY; return this.toWorld(_v.set(x * s, y * s, z * s).applyQ(this.rig.wr[b]).add(this.rig.wp[b]), out); }
  /** the belay loop at the front of the harness, where ropes are tied or clipped */
  headWorld(out = new V3()) { return this.boneWorld(B.head, 0, 0.0, 0.2, out); }
  loopWorld(out = new V3()) { return this.boneWorld(B.pelvis, 0, -0.085, 0.188, out); }
  /** middle of a closed hand */
  palmWorld(side: number, out = new V3()) { return this.boneWorld(side < 0 ? B.handL : B.handR, -side * 0.02, -0.075, 0.004, out); }

  /** Advance animation. lod: 0 full, 1 every other frame, 2 every sixth */
  update(dt: number, a: Agent, world: CharacterWorld, lod: number) {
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
    const rig = this.rig, s = rig.layout.scaleY;
    const sess = onWall ? a.climb! : null;
    const ph = sess?.phase, ground = !!ph && GROUND_PHASES.has(ph);

    // ---------- which activity is this, and how gently should it take over
    let key = a.anim === 'idle' || a.anim === 'walk' || (this.moving && STANDING.has(a.anim)) ? (this.moving ? 'walk' : 'stand' + (a.anim === 'idle' ? a.animVar % 4 : 0)) : a.anim + ':' + (a.anim === 'talk' || a.anim === 'belay' || a.anim === 'sit' ? a.animVar : a.animVar % 8);
    if (ph) key = ground ? 'g:' + ph : ph === 'fall' || ph === 'jump' ? 'f' : ph === 'land' ? 'land' : ph === 'take' || ph === 'hang' || ph === 'lower' ? 'rope' : ph === 'rest' ? 'rest' + (Math.floor((sess!.t + this.seed) / 2.5) % 2) : 'wall';
    const start = key !== this.curKey || a.carry !== this.held; // picking something up or putting it down moves the arms too
    this.held = a.carry;
    let settle = 0.42;
    if (start) {
      const was = this.curKey;
      settle = key === was ? 0.4 : key.startsWith('rest') && was.startsWith('rest') ? 0.8 : key === 'f' ? 0.24 : key === 'rope' ? 0.24 : key === 'land' ? (was === 'f' ? 0.2 : 0.36) : key === 'wall' ? (was.startsWith('g') ? 0.75 : 0.4) : key === 'walk' ? 0.34 : key.startsWith('stand') && was === 'walk' ? 0.42 : key.startsWith('sit') || was.startsWith('sit') || was === 'f' ? 0.75 : 0.5;
      this.curKey = key;
    }

    const ctx: P.PoseCtx = {
      t: a.animT, time: world.time, seed: this.seed, look: null, speed: this.v, phase: this.phase,
      seatH: a.seatH, variant: a.animVar, carry: a.carry, ability: this.ability,
      k: sess ? clamp(sess.t / Math.max(0.05, sess.dur), 0, 1) : 0, turn: this.turn, stepping: smooth(this.turning / 0.3), partnerSide: a.id % 2 ? 1 : -1, jolt: 0, beat: (world.time * (a.tempo ?? 112)) / 60, snug: a.snug ?? 0, feed: 0, feeding: 0, belay: 'pay', lock: 0, lean: 0,
    };
    let strolling = false, brisk = false;
    let rx = this.pos.p.x, ry = this.pos.p.y, rz = this.pos.p.z, yaw = this.yaw;
    rig.dt = dt; rig.reset(); if (start) rig.forget();
    let grip = GRIP[a.anim] ?? GRIP.idle;
    if (sess) {
      const wall = world.wall(sess.wallId), route = wall?.routes.find((r) => r.id === sess.routeId);
      grip = [0.62, 0.62];
      if (wall && route) {
        const fr = wallFrame(wall), gk = `${route.id}.${route.rev ?? 0}|${fr.key}|${world.layout ?? 0}`;
        if (!this.geom || this.geom.key !== gk) { this.geom = buildClimbGeom(fr, route, world.solid?.(sess.wallId)); if (this.geom.key !== this.geomWas) this.climb.hasPelvis = false; this.geomWas = this.geom.key; this.geom.key = gk; }
        const g = this.geom;
        rx = g.root.x; ry = g.root.y; rz = g.root.z; yaw = g.yaw;
        this.climb.pose(rig, sess, g, world.time, this.seed, this.ability, dt);
        if (!ground && ph !== 'fall' && ph !== 'jump') this.stray.set(0, 0, 0);
        else if (!ground && sess.landX !== undefined) { this.stray.set(sess.landX - rx, 0, sess.landZ! - rz); this.strayYaw = 0; }
        // read the problem from a step back, then walk in to start
        const fresh = this.lastSess !== sess; this.lastSess = sess;
        const back = sess.tied ? 0 : ph === 'approach' && sess.dur - sess.t > 1.3 ? 0.8 : ph === 'approach' && sess.auto && !sess.attempt ? GATE_NEAR - 0.5 : 0;
        if (ground && fresh && (!sess.attempt || this.stray.lenSq() < 1e-4)) { // start from wherever they're actually standing
          this.stray.set(this.pos.p.x - rx, 0, this.pos.p.z - rz); this.strayYaw = 0; const l = this.stray.len(); if (ph !== 'approach') { if (l > 2.2) this.stray.set(0, 0, 0); } else if (l < 0.3 || l > 2.2) this.stray.set(-Math.sin(yaw) * 0.8, 0, -Math.cos(yaw) * 0.8); }
        const gate = sess.auto && (ph === 'clipin' || ph === 'clipout'); brisk = gate;
        if (gate) {
          // step back as the gate comes down, and in again as it goes up
          const foot = wallLocalToWorld(fr, g.laneU, 0, 0, new V3()), bx = -Math.sin(yaw), bz = -Math.cos(yaw), at = (rx - foot.x) * bx + (rz - foot.z) * bz;
          const want = gateStand(sess) - at, was = ph === 'clipin' && this.stray.lenSq() < 1e-4 ? want : this.stray.len(), d = was + Math.max(-1.7 * dt, Math.min(1.7 * dt, want - was)), v = dt > 0 ? (d - was) / dt : 0;
          this.stray.set(bx * d, 0, bz * d); this.strayYaw = 0;
          this.phase = (this.phase - (dt * Math.PI * v) / P.strideOf(Math.max(0.45, Math.abs(v)), s) + Math.PI * 4) % (Math.PI * 2);
          this.gateV = damp(this.gateV, v, 12, dt); ctx.phase = this.phase; ctx.speed = Math.abs(this.gateV);
        } else if (ground && this.stray.len() > back + 0.01) {
          // get up, then wander back to the start
          const l = this.stray.len(), left = l - back, going = ph !== 'approach' || sess.tied || sess.t > 0.9 ? 1 : 0;
          // on an auto belay there's the length of the mat to cross before the first move
          const v = Math.max(going * Math.min(1.05, left * 2.6 + 0.12), sess.auto && sess.tied ? Math.min(1.9, left / Math.max(0.12, sess.dur - sess.t - 0.15)) : 0);
          this.stray.scale(Math.max(back / l, 1 - (v * dt) / l));
          const want = left > 0.3 && l > 0.8 && going ? angleDiff(yaw, Math.atan2(-this.stray.x, -this.stray.z)) : 0;
          this.strayYaw = damp(this.strayYaw, want, 6, dt);
          yaw += this.strayYaw;
          if (going && left > 0.06) { strolling = true; ctx.speed = v; this.phase = (this.phase + (dt * Math.PI * v) / P.strideOf(v, s)) % (Math.PI * 2); ctx.phase = this.phase; }
        }
        if (ground) { rx += this.stray.x; rz += this.stray.z; }
        if (strolling) { P.poseWalk(rig, ctx); grip = [0.4, 0.4]; }
        else if (ground) {
          const up = g.hp[route.startContacts[1]] ?? g.anchor;
          ctx.look = this.toLocal(up, rx, ry, rz, yaw);
          grip = [0.7, 0.7];
          if (ph === 'tiein') R.poseTieIn(rig, ctx);
          else if (ph === 'untie') R.poseUntie(rig, ctx);
          else if (ph === 'clipin' || ph === 'clipout') { R.poseGate(rig, ctx, ph === 'clipout', this.toLocal(gateLoop(fr, g.laneU, gatePose(sess)), rx, ry, rz, yaw)); grip = [0.72, 0.8]; }
          else if (ph === 'chalkup') { R.poseChalkUp(rig, ctx); grip = ctx.k > 0.55 && ctx.k < 0.86 ? [0.05, 0.05] : [0.45, 0.45]; }
          else if (ph === 'check') {
            const b = world.agent(sess.belayerId);
            if (b) { ctx.partnerSide = this.toLocal(b, rx, ry, rz, yaw).x > 0 ? 1 : -1; }
            ctx.look = null; R.poseCheck(rig, ctx);
          } else { R.poseMime(rig, ctx); grip = [0.3, 0.3]; }
        } else if (ph === 'move' && !sess.reverse) {
          const st = route.beta[sess.step];
          if (st && st.limb < 2 && ctx.k > 0.14 && ctx.k < 0.8) grip = st.limb === 0 ? [0.12, 0.7] : [0.7, 0.12];
        } else if (ph === 'rope' as string || key === 'rope') grip = [0.95, 0.95];
        else if (key === 'f') grip = [0.1, 0.1];
      } else P.poseIdle(rig, ctx);
    } else {
      this.geom = null; this.geomWas = '';
      if (a.look) ctx.look = this.toLocal(a.look, rx, ry, rz, yaw);
      switch (key === 'walk' ? 'walk' : a.anim) {
        case 'walk': ctx.phase = this.phase; if (this.moving) P.poseWalk(rig, ctx); else P.poseIdle(rig, ctx); break;
        case 'sit': P.poseSit(rig, ctx); break;
        case 'eat': ctx.variant = 2; P.poseSit(rig, ctx); break;
        case 'shoes': P.poseShoes(rig, ctx); break;
        case 'talk': P.poseTalk(rig, ctx); break;
        case 'phone': case 'wait': P.posePhone(rig, ctx); break;
        case 'drink': P.poseDrink(rig, ctx); break;
        case 'stretch': P.poseStretch(rig, ctx); break;
        case 'yoga': P.poseYoga(rig, ctx); break;
        case 'harness': P.poseHarness(rig, ctx); break;
        case 'desk': P.poseDesk(rig, ctx, false); break;
        case 'deskStaff': P.poseDesk(rig, ctx, true); break;
        case 'barista': H.poseCoffee(rig, ctx); break;
        case 'wash': H.poseWash(rig, ctx); break;
        case 'fill': H.poseFill(rig, ctx); break;
        case 'arcade': H.poseArcade(rig, ctx); break;
        case 'foosball': H.poseTable(rig, ctx); break;
        case 'matsit': P.poseMatSit(rig, ctx); break;
        case 'clean': P.poseClean(rig, ctx); break;
        case 'belay': {
          const c = world.agent(a.belaying ?? -1)?.climb;
          if (c && c.phase === 'hang') ctx.jolt = smooth((c.t - 0.3) / 0.2) * (1 - smooth((c.t - 0.75) / 0.9));
          this.workRope(dt, a, world, ctx, rx, ry, rz, yaw);
          if (a.animVar === 1 || a.animVar === 2) R.poseBelayTask(rig, ctx);
          else { P.poseBelay(rig, ctx); ry += ctx.jolt * 0.17; }
          break;
        }
        case 'dangle': { const c = Math.cos(yaw), q = Math.sin(yaw); P.poseDangle(rig, ctx, this.swing.x * c - this.swing.z * q, this.swing.x * q + this.swing.z * c); break; }
        case 'slack': F.poseSlack(rig, ctx); break;
        case 'slide': F.poseSlide(rig, ctx); break;
        case 'ladder': F.poseLadder(rig, ctx); break;
        case 'tread': F.poseTread(rig, ctx, 0.5); break;
        case 'ring': F.poseRing(rig, ctx); break;
        case 'plunge': F.posePlunge(rig, ctx); break;
        case 'instruct': P.poseInstruct(rig, ctx); break;
        case 'chant': case 'film': case 'boom': P.poseKit(rig, ctx); break;
        case 'sing': K.poseSing(rig, ctx); break;
        case 'guitar': K.poseGuitar(rig, ctx); break;
        case 'drums': K.poseDrums(rig, ctx); break;
        case 'routine': K.poseRoutine(rig, ctx); break;
        case 'dance': K.poseDance(rig, ctx); break;
        case 'bigsuit': K.poseBigSuit(rig, ctx); break;
        case 'bow': K.poseBow(rig, ctx); break;
        case 'cheer': case 'spectate': P.poseCheer(rig, ctx); break;
        case 'hang': T.poseHangboard(rig, ctx); break;
        case 'pullup': T.posePullUp(rig, ctx); break;
        case 'strength': T.poseWeights(rig, ctx); break;
        case 'browse': case 'take': P.poseBrowse(rig, ctx); break;
        case 'inspect': R.poseInspect(rig, ctx); break;
        case 'setting': P.poseInspect(rig, ctx); break;
        case 'recover': P.poseRecover(rig, ctx); break;
        case 'mime': R.poseMime(rig, ctx); break;
        case 'mirror': R.poseMirror(rig, ctx); break;
        case 'pizza': ctx.k = a.animVar ? (a.animT % 12) / 12 : 0; R.posePizza(rig, ctx); break;
        case 'selfie': R.poseSelfie(rig, ctx, a.animVar === 1); break;
        case 'present': R.posePresent(rig, ctx); break;
        case 'wave': R.poseWave(rig, ctx); break;
        case 'podium': R.posePodium(rig, ctx); break;
        case 'highfive': R.poseHighFive(rig, ctx); break;
        case 'restock': R.poseRestock(rig, ctx); break;
        case 'sign': R.poseSign(rig, ctx); break;
        case 'wait_order': R.poseWaitOrder(rig, ctx); break;
        default: P.poseIdle(rig, ctx);
      }
      if (a.carry === 'box' && a.anim !== 'restock') P.boxArms(rig);
      if (a.carry !== 'none' && a.anim === 'walk') grip = [a.carry === 'bag' ? 0.9 : grip[0], 0.7];
    }

    // ---------- carry momentum across the change
    const skipped = this.inertia.jumped(rig, dt, key === 'walk' || strolling || brisk || key === 'f' || key === 'tread:0');
    if (start || skipped) {
      if (!start) settle = 0.34;
      // where the body would be by now had it just carried on: only the difference from that needs blending away
      const f = this.frame, g = this.glide, on = { x: f.x + g.x * dt, y: f.y + g.y * dt, z: f.z + g.z * dt, yaw: f.yaw + g.yaw * dt };
      const off = Math.hypot(on.x - rx, on.y - ry, on.z - rz) + Math.abs(angleDiff(on.yaw, yaw));
      if (off > 0.002) { if (off > 0.05) this.mix.snap ||= !onWall || !this.mix.wall; this.inertia.rebase(on, { x: rx, y: ry, z: rz, yaw }); }
      this.inertia.start(rig, settle);
    }
    this.inertia.apply(rig, dt);
    if ((key === 'f' || key === 'land') && !sess!.drop && this.geom) rig.keepAbove(this.geom.root.y - ry);
    else if (!sess && world.floor && FLOOR.has(a.anim) && a.y < 0.8) this.tread(dt, world.floor, rx, ry, rz, yaw); else this.trod = false;
    this.inertia.settleHead(rig, dt, ph && !ground ? 9 : 7);
    this.inertia.record(rig, dt); if (onWall) this.climb.noteHands(rig);
    if (dt > 1e-4) {
      const f = this.frame, g = this.glide, dx = rx - f.x, dy = ry - f.y, dz = rz - f.z, da = angleDiff(f.yaw, yaw);
      // (put somewhere else altogether, such as on to a wall: that isn't movement)
      if (Math.hypot(dx, dy, dz) > 0.05 + 6 * dt || Math.abs(da) > 0.1 + 8 * dt) g.x = g.y = g.z = g.yaw = 0;
      else { g.x = dx / dt; g.y = dy / dt; g.z = dz / dt; g.yaw = da / dt; }
    }
    this.frame.x = rx; this.frame.y = ry; this.frame.z = rz; this.frame.yaw = yaw;
    // after a fall they're wherever they landed, not back at the foot of the route
    const down = onWall && a.climb && (a.climb.phase === 'fall' || a.climb.phase === 'jump') && a.climb.landX !== undefined ? a.climb : null;
    if (onWall) { this.offWall = true; this.pos.p.set(down ? down.landX! : rx, ry, down ? down.landZ! : rz); this.pos.v.set(0, 0, 0); this.yaw = yaw; this.yawV = 0; this.v = 0; this.moving = false; }

    this.place(rx, ry, rz, yaw);
    const pel = rig.pelvisPos;
    this.contact.position.set(pel.x, ry > 0.02 ? 0.004 : 0.015, pel.z);
    this.contact.setEnabled(pel.y < rig.restPelvis.y + 0.19);
    this.dress(a, key, ctx, s, ground);
    this.face(dt, a, world.time, grip);
    this.writeBones(lod === 0 ? 0 : lod === 1 ? 2 : 6, onWall);
  }

  /** Each foot rests on whatever is under it, so people step up on to a mat rather than wading through its edge. */
  private under = [0, 0]; private rise = [0, 0];
  private trod = false;
  private tread(dt: number, floor: (x: number, z: number) => number, rx: number, ry: number, rz: number, yaw: number) {
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (x: number, z: number) => floor(rx + x * c + z * s, rz - x * s + z * c), here = floor(rx, rz);
    let any = false;
    for (const i of [0, 1]) {
      const f = this.rig.wp[i ? B.footR : B.footL], h = Math.max(at(f.x, f.z - 0.04), at(f.x, f.z + 0.17));
      // the swing foot is lifted well before the edge
      const swing = this.moving && (this.phase + (i ? Math.PI : 0)) % (Math.PI * 2) > Math.PI;
      const to = swing ? Math.max(h, at(f.x, f.z + 0.2), at(f.x, f.z + 0.4)) : h;
      if (!this.trod) { this.under[i] = Math.min(h, Math.max(0, f.y + ry - 0.085 * this.rig.layout.scaleY)); this.rise[i] = 0; } // straight back on to whatever's underfoot now
      for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 90) { const q = Math.min(left, 1 / 90); this.rise[i] += ((to - this.under[i]) * 225 - this.rise[i] * 30) * q; this.under[i] += this.rise[i] * q; }
      if (this.under[i] > 0.004 || here > 0.004) any = true;
    }
    this.trod = true;
    if (any) this.rig.keepAbove(this.under[0] - ry, this.under[1] - ry);
  }

  /** What a belayer's hands should be doing, worked out from how the climber has actually moved. */
  private workRope(dt: number, a: Agent, world: CharacterWorld, ctx: P.PoseCtx, rx: number, ry: number, rz: number, yaw: number) {
    const q = this.rope, id = a.belaying ?? -1, c = world.agent(id)?.climb, h = world.hips?.(id);
    if (!c || !h) return;
    if (q.id !== id) { q.id = id; q.y = h.y; q.owed = q.u = q.lock = 0; q.clips = 0; q.look.snap(h); }
    const w = world.wall(c.wallId), lead = !!w && wallFrame(w).def.discipline === 'lead';
    const loaded = c.phase === 'hang' || c.phase === 'take', low = c.phase === 'lower', wall = !loaded && !low && !GROUND_PHASES.has(c.phase) && c.phase !== 'land';
    if (!wall) { q.y = h.y; q.owed = 0; }
    else if (h.y > q.y + 0.03) { q.owed += h.y - q.y; q.y = h.y; }          // gone up: that much rope is owed
    else if (h.y < q.y - 0.25) q.y = h.y;                                       // climbed back down a little
    // pulling up to clip needs an armful at once, and it comes back in as they climb past
    const pulling = lead && c.phase === 'clip' && c.t > c.dur * 0.24;
    if (pulling && q.clips !== c.step) { q.clips = c.step; q.owed += 0.62; }
    // Each arm movement has a part where rope runs through the device and parts where
    // the hands are only getting into position. The rope part is paced by the climber:
    // it moves exactly as far as they have, and stops when they stop.
    const ARM = 0.46, [r0, r1] = lead ? [0.24, 0.62] : [0.12, 0.42];
    if (!wall) q.u = 0;
    else if (q.u === 0) { if (q.owed > 0.07) { q.u = 0.001; q.take = !lead; q.idle = 0; } }
    else if (q.u < r0 || q.u >= r1) { q.u += dt * (pulling ? 1.9 : 1.15); if (q.u >= 1) q.u = 0; else if (q.u > r0 && q.u < r1) q.u = r0; }
    else {
      const run = Math.min(q.owed, Math.min(pulling ? 1.7 : 1.05, 0.04 + q.owed * 5.5) * dt);
      q.owed -= run; q.u += (run / ARM) * (r1 - r0);
      q.idle = run > dt * 0.05 ? 0 : q.idle + dt;
      // nothing to do for a moment: hands settle back to the brake position
      if (q.idle > 0.35) q.u = 0;
    }
    q.on = damp(q.on, q.u > 0 ? 1 : 0, q.u > 0 ? 12 : 6, dt);
    // the hands glide to where the rope movement has got to, the short way round the loop
    if (q.on < 0.06) q.at = q.u; else if (q.u > 0) { let d = q.u - q.at; d -= Math.round(d); q.at = (q.at + d * (1 - Math.exp(-16 * dt)) + 1) % 1; }
    q.lock = damp(q.lock, loaded ? 1 : low ? 0.55 : 0, loaded ? 9 : 4, dt);
    q.lean = damp(q.lean, pulling ? 1 : 0, 3.5, dt);
    ctx.feed = q.at; ctx.feeding = q.on; ctx.belay = low ? 'lower' : q.take ? 'take' : 'pay'; ctx.lock = q.lock; ctx.lean = q.lean;
    if (a.animVar === 0 || a.animVar === 3) { q.look.to(h, 5, dt); ctx.look = this.toLocal({ x: q.look.p.x, y: q.look.p.y + 0.35, z: q.look.p.z }, rx, ry, rz, yaw); }
  }

  private place(x: number, y: number, z: number, yaw: number) { this.root.position.set(x, y, z); this.root.rotation.y = yaw; }

  /** Ease the body toward where the simulation has put it; turn on the spot with small steps. */
  private swing = { x: 0, z: 0 };
  /** out of sight: whenever they come back, it is straight to where they are */
  away() { this.placed = false; }
  private lag = new V3(); private offWall = false;
  private follow(dt: number, a: Agent, onWall: boolean) {
    const p = this.pos.p;
    if (a.held && this.placed) {
      // lifted off the floor, trailing a little behind the pointer
      const ox = p.x, oz = p.z; this.pos.to(_v.set(a.held.x, a.y + 0.95 + Math.sin(performance.now() * 0.004) * 0.03, a.held.z), 9, dt); this.moving = false; this.v = 0;
      if (dt > 0) { const m = 0.09, vx = clamp((p.x - ox) / dt, -4, 4) * m, vz = clamp((p.z - oz) / dt, -4, 4) * m; this.swing.x = damp(this.swing.x, vx, 5, dt); this.swing.z = damp(this.swing.z, vz, 5, dt); }
      return;
    }
    if (!this.placed || Math.hypot(a.x - p.x, a.z - p.z) > 1.6) { this.pos.snap(_v.set(a.x, a.y, a.z)); this.yaw = a.yaw; this.yawV = 0; this.placed = true; return; }
    if (onWall || dt <= 0) return;
    // stepping away from a wall: they set off from where they landed, and fall in with their path at a walk
    if (this.offWall) { this.offWall = false; this.lag.set(p.x - a.x, 0, p.z - a.z); if (this.lag.len() > 1.6) this.lag.set(0, 0, 0); }
    const l = this.lag.len(); if (l > 1e-3) this.lag.scale(Math.max(0, 1 - (0.75 * dt) / l));
    const ox = p.x, oz = p.z;
    this.pos.to(_v.set(a.x + this.lag.x, a.y, a.z + this.lag.z), 13, dt);
    const v = Math.min(5, Math.hypot(p.x - ox, p.z - oz) / dt);
    this.v = damp(this.v, v, 14, dt);
    this.moving = STANDING.has(a.anim) && a.belaying === undefined ? (this.moving ? this.v > 0.09 : this.v > 0.2) : false;
    this.phase = (this.phase + (dt * Math.PI * this.v) / P.strideOf(this.v, this.rig.layout.scaleY)) % (Math.PI * 2);
    // spring toward the wanted heading, limited to a natural turning speed
    // the chef turns to the oven to load and unload it
    const wish = a.yaw + (a.anim === 'pizza' && a.animVar && a.animT % 12 > 7.1 && a.animT % 12 < 11.4 ? -Math.PI / 2 : 0);
    this.stride = damp(this.stride, this.moving ? 1 : 0, 6, dt);
    const w = 5.2 + 3.4 * this.stride, d = angleDiff(this.yaw, wish), max = 3.6 + 2.6 * this.stride;
    let left = Math.min(dt, 0.2);
    while (left > 1e-5) {
      const h = Math.min(left, 1 / 60); left -= h;
      this.yawV += (w * w * angleDiff(this.yaw, wish) - 2 * w * this.yawV) * h;
      this.yawV = clamp(this.yawV, -max, max);
      this.yaw += this.yawV * h;
    }
    this.turning = damp(this.turning, this.moving || Math.abs(d) < 0.12 ? 0 : Math.min(1, Math.abs(this.yawV) * 0.6), 10, dt);
    this.turn += dt * (4 + Math.abs(this.yawV) * 2.4);
  }

  private dress(a: Agent, key: string, c: P.PoseCtx, s: number, ground: boolean) {
    const Z = 0, sess = a.anim === 'climb' ? a.climb : null, hold = sess || a.belaying !== undefined ? 'none' : a.carry;
    const R0 = new V3(-0.028 * s, -0.082 * s, 0.012 * s);
    const icy = !!sess && this.geom?.frame.def.style === 'ice' && sess.phase !== 'clipin' && sess.phase !== 'clipout';
    for (const [k, b] of [['crampL', B.footL], ['crampR', B.footR]] as const) this.wear(!!sess && this.geom?.frame.def.style === 'ice', k, 'crampon', b, new V3(0, -0.07 * s, 0.06 * s), new V3(0, 0, 0), s);
    this.wear(icy, 'axeL', 'axe', B.handL); this.wear(icy, 'axeR', 'axe', B.handR);
    this.wear(!!sess && this.geom?.frame.def.style === 'ice', 'helmet', 'helmet', B.head, V3.sub(this.rig.layout.headCenter, this.rig.layout.joints[B.head], new V3()).add(new V3(0, 0.022 * s, 0.004 * s)), new V3(-0.06, 0, 0), s, ([[0.72, 0.12, 0.06], [0.9, 0.62, 0.1], [0.08, 0.28, 0.5], [0.82, 0.84, 0.86]] as [number, number, number][])[this.id % 4]);
    this.wear(hold === 'phone' || a.anim === 'phone' || a.anim === 'wait' || (a.anim === 'selfie' && !a.animVar) || (a.anim === 'sit' && a.animVar % 5 === 1), 'phone', 'phone', B.handR, new V3(-0.03 * s, -0.1 * s, 0.012), new V3(Z, -Math.PI / 2, 0.15));
    this.filling = c.t < H.FILL + 0.5;
    this.wear(a.anim === 'fill', 'bottle', 'bottle', B.handR, new V3(-0.05 * s, -0.085 * s, 0.0), new V3(0, 0, 0));
    this.wear((hold === 'cup' || a.anim === 'drink' || a.anim === 'eat' || (a.anim === 'barista' && H.coffeeStep(c.t) > 1)) && hold !== 'pizza', 'cup', 'cup', B.handR, new V3(-0.046 * s, -0.085 * s, 0.02), new V3(0, 0, 0));
    this.wear(hold === 'mop' || (a.anim === 'clean' && !a.animVar), 'mop', 'mop');
    this.wear(hold === 'drill', 'drill', 'drill', B.handR, new V3(-0.02 * s, -0.08 * s, 0.03), new V3(-Math.PI / 2, 0, 0));
    this.wear(hold === 'clipboard' || a.anim === 'inspect' || a.anim === 'sign', 'clipboard', 'clipboard', B.handL, new V3(0.03 * s, -0.12 * s, 0.05), new V3(-0.95, Math.PI, 0));
    this.wear(a.anim === 'clean' && a.animVar === 1, 'brush', 'brush', B.handR, R0, new V3(Math.PI / 2, 0, 0));
    this.wear(hold === 'pizza', 'plate', 'plate', B.handL, new V3(0.045 * s, -0.09 * s, 0.03), new V3(0, 0, -Math.PI / 2));
    this.wear(hold === 'pizza' && a.anim !== 'walk', 'slice', 'slice', B.handR, new V3(-0.03 * s, -0.12 * s, 0.03), new V3(Math.PI / 2, 0, 0));
    this.wear(hold === 'mic', 'mic', 'mic', B.handR, new V3(-0.026 * s, -0.076 * s, 0.045), new V3(Math.PI / 2 - 0.35, 0, 0));
    const sg = (a.personId + (a.ai?.tagline ?? 0)) % 6, tilt = a.anim === 'chant' ? Math.sin(c.time * 3.1 + this.seed) * 0.1 : 0.16;
    for (const g of ['placard', 'placardT' + sg]) { const q = this.wear(hold === 'placard', g, g, B.handR, new V3(0, 0, 0)); if (q) q.rot.setEuler(0, 0, tilt); }
    this.wear(hold === 'camera', 'camera', 'camera', B.chest, new V3(0.165 * s, 0.235 * s, 0.03 * s));
    { const q = this.wear(hold === 'boom', 'boom', 'boom', B.handR, new V3(0, 0, 0)); if (q) q.rot.setEuler(a.anim === 'walk' ? -1.2 : 0.06, 0, 0); }
    // a guitar hangs across the front to play, and round on the back to walk about
    if (this.axe && guitar(this.scene, this.axe)) {
      const q = this.wear(hold === 'guitar', 'axe', this.axe, B.chest, new V3(), new V3(), s), back = !!q && (a.anim === 'walk' || a.anim === 'idle' || a.anim === 'selfie' || a.anim === 'highfive' || a.anim === 'sign' || a.anim === 'wave');
      if (q) { q.pos.copy(back ? K.SLUNG.back : K.SLUNG.pos).scale(s); if (this.ap.coat && !back) q.pos.z += 0.03 * s; q.rot.copy(back ? K.SLUNG.backRot : K.SLUNG.rot); }
      if (q && !back && this.trunk) {
        const name = 'strap' + this.id;
        if (!gear(this.scene)[name]) { const pin = (p: V3) => p.clone().scale(s).applyQ(K.SLUNG.rot).add(q.pos), [h, t] = PINS[this.axe.slice(0, this.axe.lastIndexOf('_'))]; strapFor(this.scene, name, this.geo.positions, this.trunk, this.rig.layout.joints[B.chest], s, pin(h), pin(t)); }
        this.wear(true, 'strap', name, B.chest);
      } else this.wear(false, 'strap');
    }
    for (const [k, h] of [['stickL', B.handL], ['stickR', B.handR]] as const) this.wear(hold === 'sticks', k, 'stick', h, new V3((h === B.handL ? 0.022 : -0.022) * s, -0.085 * s, 0.01), new V3(Math.PI - 0.75, 0, 0));
    this.wear(hold === 'trophy', 'trophy', 'trophy', B.handR, new V3(-0.06 * s, -0.12 * s, 0.0), new V3(Math.PI, 0, 0));
    this.wear(hold === 'box', 'box', 'box', B.chest, new V3(0, -0.16 * s, 0.3 * s));
    this.wear(hold === 'bag', 'bag', 'bag', B.handL, new V3(0.02 * s, -0.09 * s, 0));
    this.wear(hold === 'shoes', 'shoesN', 'shoes', B.handR, new V3(-0.03 * s, -0.15 * s, 0.02), new V3(1.2, 0, 0));
    this.wear(hold === 'harness', 'folded', 'hung' + this.kit, B.handR, new V3(-0.03 * s, -0.13 * s, 0), new V3(0, Math.PI / 2, 0), s * 0.9);
    this.wear(hold === 'chalk', 'pouch', 'pouch', B.handR, new V3(-0.045 * s, -0.14 * s, 0.01), new V3(0, 0, 0));
    const swing = a.anim === 'strength' && a.animVar % 3 < 2;
    this.wear(swing, 'kettle', 'kettle', B.handR, new V3(-0.055 * s, -0.085 * s, 0), new V3(0, 0, 0), s);
    for (const side of [-1, 1]) this.wear(a.anim === 'strength' && a.animVar % 3 === 2, 'dumb' + side, 'dumbbell', side < 0 ? B.handL : B.handR, new V3(-side * 0.026 * s, -0.082 * s, 0.004), new V3(0, 0, 0), s);
    if (a.anim === 'pizza') {
      const k = c.k, cyc = (c.t * 0.9) % 1, toss = k > 0 && k < 0.38;
      const d = this.wear(toss || (k >= 0.38 && k < 0.62), 'dough', 'dough', B.pelvis, new V3());
      if (d) { const h = toss && cyc > 0.3 ? Math.sin(((cyc - 0.3) / 0.7) * Math.PI) * 0.62 : 0; d.pos.set(0, (toss ? 0.42 + h : 0.09) * s, (toss ? 0.32 : 0.38) * s); d.rot.setEuler(toss ? Math.sin(c.t * 5) * 0.16 : 0, c.t * (h ? 9 : 0.5), 0); d.inst.scaling.set(0.62 + Math.min(1, k * 2.4) * 0.5, 1, 0.62 + Math.min(1, k * 2.4) * 0.5); }
      const pe = this.wear(k >= 0.62, 'peel', 'peel', B.pelvis, new V3());
      if (pe) { const u = (k - 0.62) / 0.38; pe.pos.set(-0.02, 0.14 * s, 0.86 + Math.sin(clamp(u * 1.6, 0, 1) * Math.PI) * 0.22 + Math.sin(clamp((u - 0.62) * 2.6, 0, 1) * Math.PI) * 0.2); }
    } else { this.wear(false, 'dough'); this.wear(false, 'peel'); }

    // ---------- worn
    this.wear(this.swim && a.anim !== 'plunge' && !a.curtain, 'towel', 'towel', B.neck, new V3(0, -0.02 * s, -0.005 * s), new V3(), s, TOWELS[this.id % TOWELS.length]);
    this.wear(this.ap.top === 'staff', 'badge', 'badge', B.chest, new V3(0.07 * s, 0.07 * s, 0.128 * s * (0.92 + this.ap.body.build * 0.3)), new V3(-0.15, 0, 0), 1, this.ap.topColor);
    // stepping into a harness: it comes up over the knees before it's buckled
    const don = a.anim === 'harness' && !a.harness, up = don ? smooth((c.t - 0.9) / 1.7) : 1;
    const on = a.harness || !!sess?.roped || (don && c.t > 0.5);
    const g = 1.0 * (0.958 + this.ap.body.build * 0.16) * (this.ap.body.female ? 0.96 : 1);
    const h = this.wear(on, 'harness', 'harness' + this.kit, B.pelvis, new V3(), new V3(), [g * s, s, g * s]);
    if (h) h.pos.set(0, (HIP - (1 - up) * 0.42) * s, (1 - up) * 0.09 * s);
    // a chalk bag sits on the back of the belt; with no harness it has a thin belt of its own
    const bag = !!a.chalk && a.anim !== 'sit' && a.anim !== 'yoga', hue = this.ap.chalkBag.reduce((q, c, i) => q + Math.round(c * 255) * (i * 7 + 1), 0) % BAGS.length;
    this.wear(bag, 'chalk', 'chalk' + hue, B.pelvis, new V3(0, (HIP - 0.062) * s, -0.243 * g * s), new V3(0.12, 0, 0), s * 0.98);
    this.wear(bag && !on, 'chalkBelt', 'chalkBelt', B.pelvis, new V3(0, HIP * s, 0), new V3(), [g * s, s, g * s]);
    this.wear(on && !don && !sess?.auto && a.belaying === undefined, 'racked', 'racked', B.pelvis, new V3(-0.194 * g * s, (HIP - 0.052) * s, -0.09 * g * s), new V3(0, -1.0, 0), s * 0.92);
    for (const side of [-1, 1]) {
      const l = this.wear(on, 'strap' + side, (side < 0 ? 'legL' : 'legR') + this.kit, side < 0 ? B.thighL : B.thighR, new V3(), new V3(), [s, s, s]);
      if (l) l.pos.set(0, (-0.115 - (1 - up) * 0.28) * s, 0);
    }
    const roped = !!sess?.roped && !sess.auto, tied = roped && (sess!.tied || !UNTIED.has(sess!.phase)) && !(sess!.phase === 'tiein' && c.k < 0.3) && !(sess!.phase === 'untie' && c.k > 0.72);
    const knot = this.wear(tied, 'knot', this.geom && ropeTint(this.geom.route) ? 'knot' : 'knotBlue', B.pelvis, new V3());
    if (knot) {
      // forms in the hands, then sits on the tie-in points
      const at = sess!.phase === 'tiein' ? smooth((c.k - 0.5) / 0.14) : sess!.phase === 'untie' ? 1 - smooth((c.k - 0.5) / 0.2) : 1;
      _v.copy(this.rig.wp[B.handL]).add(this.rig.wp[B.handR]).scale(0.5).sub(this.rig.wp[B.pelvis]);
      _q.copy(this.rig.wr[B.pelvis]).conj(); _v.applyQ(_q); _v.z += 0.09 * s;
      knot.pos.copy(_v).lerp(new V3(0, -0.055 * s, 0.192 * s), at);
      knot.rot.setEuler(0.35, 0, 0);
      knot.inst.scaling.setAll(s * 1.12);
    }
    this.wear(!!sess?.auto && (sess.phase !== 'clipout' && (sess.tied || !UNTIED.has(sess.phase)) || ((sess.phase === 'clipin' && c.k > CLIP_IN.on) || (sess.phase === 'clipout' && c.k < CLIP_OUT.off))), 'biner', 'biner', B.pelvis, new V3(0, -0.075 * s, 0.192 * s), new V3(0.3, 0, 0), s * 1.15);
    this.wear(a.belaying !== undefined && a.anim === 'belay', 'device', 'device', B.pelvis, new V3(0, -0.07 * s, 0.192 * s), new V3(0.55, 0, 0), s * 1.15);
    void key; void ground;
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
  /** Hold a face for a portrait: 1 delighted, 0.5 pleasant enough, 0 fed up. */
  express(mood: number) {
    const b = this.skeleton.bones, br = this.brow(), S = ts;
    b[X.eyes].setRotationQuaternion(Quaternion.RotationAxisToRef(Axis.X, mood < 0.42 ? 0.3 : this.droop, _lid)); _lid.set(0, 0, 0, 1); b[X.gazeL].setRotationQuaternion(_lid); b[X.gazeR].setRotationQuaternion(_lid);
    if (mood > 0.72) { b[X.mouth].setScale(S.setAll(0.001)); b[X.laugh].setScale(S.set(0.86, 0.6, 1)); b[X.brows].setPosition(tp.set(br.x, br.y + 0.006, br.z)); }
    else { b[X.laugh].setScale(S.setAll(0.001)); b[X.mouth].setScale(mood < 0.42 ? S.set(0.8, -0.5, 1) : S.set(1, 1, 1)); b[X.brows].setPosition(tp.set(br.x, br.y - (mood < 0.42 ? 0.007 : 0), br.z)); }
  }
  private _brow: V3 | null = null;
  private brow() { return (this._brow ??= V3.sub(this.geo.extra[X.brows - 20].pos, this.geo.layout.joints[B.head], new V3())); }

  private toLocal(p: { x: number; y: number; z: number }, rx: number, ry: number, rz: number, yaw: number) {
    const dx = p.x - rx, dy = p.y - ry, dz = p.z - rz;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return new V3(dx * c - dz * s, dy, dx * s + dz * c);
  }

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
    const r = this.rig;
    for (const p of this.gear.values()) {
      if (!p.inst.isEnabled(false)) { p.mix = undefined; continue; }
      if (p.mix) { p.mix.p0.copyFrom(p.node.position); p.mix.q0.copyFrom(p.node.rotationQuaternion!); } else p.mix = { p0: new Vector3(), p1: new Vector3(), q0: new Quaternion(), q1: new Quaternion(), fresh: true };
      const at = p.mix.p1, tu = p.mix.q1;
      if (p.key === 'mop' && r.mopHead) {
        // handle runs from the floor contact up through the hands
        const h = r.mopHead, d = r.mopDir;
        at.set(h.x + d.x * 0.68, h.y + d.y * 0.68, h.z + d.z * 0.68);
        _q.setFromUnitVectors(UPV, d);
        tu.set(_q.x, _q.y, _q.z, _q.w);
        continue;
      }
      const q = r.wr[p.bone];
      _v.copy(p.pos).applyQ(q).add(r.wp[p.bone]);
      at.set(_v.x, _v.y, _v.z);
      _q.mulQ(q, p.rot);
      if (p.key === 'axeL' || p.key === 'axeR') {
        // the shaft follows the wall while it's in, and tips back for the next swing
        const e = p.key === 'axeL' ? 0 : 1; _v.set(0, -0.08 * r.layout.scaleY, 0).applyQ(q).add(r.wp[p.bone]); at.set(_v.x, _v.y, _v.z); _q.setEuler(-this.climb.swing[e], 0, 0);
      }
      // level things stay level
      if (p.key === 'clipboard' || p.key === 'camera' || p.key === 'boom' || p.key.startsWith('placard')) _q.copy(p.rot);
      if (p.key === 'cup' || p.key === 'plate' || (p.key === 'bottle' && this.filling)) { const f = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)); _q.setAxisAngle(0, 1, 0, f); }
      tu.set(_q.x, _q.y, _q.z, _q.w);
    }
  }
}

export function disposeCharacterShared() { disposeGear(); }
