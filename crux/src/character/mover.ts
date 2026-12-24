// How everybody moves, whichever way the game is being drawn. This turns what the simulation says
// somebody is doing into a posed skeleton, with whatever they are holding, sixty times a second or ten.
// CharacterView puts a 3D body on it; the pixel view (src/retro) draws a little person round it. Anything
// new that people can do belongs here, so that both looks get it at once.
import { ropeTint } from '../climbing/routes';
import { V3, Q, clamp, smooth, damp, angleDiff } from '../util/math';
import { B, type JointLayout } from './skeletonDef';
import type { Appearance } from './appearance';
import { Rig } from './rig';
import * as H from './handwork';
import * as P from './poses';
import * as F from './funPoses';
import * as K from './stagePoses';
import * as R from './rituals';
import * as T from './training';
import * as X from './rexPoses';
import { Follow, Inertia } from './motion';
import { BAGS, KIT } from './kitColours';
import { ClimbAnimator, buildClimbGeom, type ClimbGeom } from './climbPose';
import { GROUND_PHASES, UNTIED, type Agent } from '../sim/agentTypes';
import type { ClimbWall } from '../sim/types';
import type { Solid } from '../climbing/elbowRoom';
import { wallFrame, wallLocalToWorld } from '../climbing/wallFrame';
import { CLIP_IN, CLIP_OUT, GATE_NEAR, gateLoop, gatePose, gateStand } from '../climbing/belayGate';

/** how far the harness sits above the hip joint */
const HIP = 0.008;
const _q = new Q(), _v = new V3();
const UPV = new V3(0, 1, 0);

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
}
/** Something held or worn: which bone it's fixed to, and how. */
export interface Prop { key: string; /** what it looks like */ src: string; bone: number; pos: V3; rot: Q; on: boolean; size: [number, number, number]; color?: [number, number, number] }

/** How far the fingers close for each activity: [left, right]. 0 flat, 1 fist. */
const GRIP: Record<string, [number, number]> = {
  idle: [0.34, 0.34], walk: [0.42, 0.42], sit: [0.3, 0.3], talk: [0.22, 0.22], phone: [0.3, 0.62], wait: [0.3, 0.62], drink: [0.34, 0.66],
  belay: [0.86, 0.95], hang: [0.62, 0.62], pullup: [0.95, 0.95], clean: [0.95, 0.95], instruct: [0.12, 0.12], cheer: [0.5, 0.5], barista: [0.55, 0.55], strength: [0.95, 0.95],
  setting: [0.4, 0.9], inspect: [0.7, 0.55], eat: [0.4, 0.6], mime: [0.4, 0.4], selfie: [0.25, 0.7], present: [0.12, 0.92], wave: [0.3, 0.02],
  flee: [0.05, 0.05], cower: [0.2, 0.2], munched: [0.6, 0.6], aim: [0.75, 0.85], haul: [1, 1], podium: [0.9, 0.9], highfive: [0.3, 0], restock: [0.4, 0.55], chant: [0.95, 0.95], sing: [0.2, 0.92], guitar: [0.72, 0.7], drums: [0.9, 0.9], routine: [0.15, 0.15], dance: [0.35, 0.35], bigsuit: [0.12, 0.12], bow: [0.4, 0.4], film: [0.55, 0.75], boom: [0.95, 0.95], sign: [0.7, 0.8], pizza: [0.35, 0.35], shoes: [0.6, 0.6], harness: [0.75, 0.75],
};

/** standing about: if they're on the move, their legs should be too */
const STANDING = new Set(['walk', 'idle', 'phone', 'wait', 'wait_order', 'talk', 'drink', 'cheer', 'spectate', 'aim', 'cower']);
const FLOOR = new Set([...STANDING, 'belay', 'instruct', 'film', 'chant', 'boom', 'highfive', 'selfie', 'mime', 'wave', 'inspect', 'sit', 'eat', 'shoes', 'flee', 'haul']);
const TOWELS: [number, number, number][] = [[0.88, 0.86, 0.8], [0.13, 0.4, 0.42], [0.75, 0.42, 0.2]];
export class Mover {
  protected filling = false;
  rig: Rig;
  /** where their feet are and which way they face */
  readonly at = { x: 0, y: 0, z: 0, yaw: 0 };
  /** which guitar is theirs, if they brought one */
  axe = '';
  climb = new ClimbAnimator();
  private inertia = new Inertia();
  protected curKey = ''; private held: Agent['carry'] = 'none';
  private phase = 0;
  protected geom: ClimbGeom | null = null; private geomWas = '';
  readonly gear = new Map<string, Prop>();
  private gateV = 0; private lastSess: object | null = null;
  // where the body is and how it is moving, eased from the simulation's position
  protected pos = new Follow();
  protected yaw = 0; private yawV = 0; private turn = 0; private turning = 0; private stride = 0; private v = 0; private moving = false;
  private placed = false;
  private frame = { x: 0, y: 0, z: 0, yaw: 0 };
  /** on a route, or standing at the foot of one */
  climbing = false;
  private glide = { x: 0, y: 0, z: 0, yaw: 0 };
  /** how far from the start holds the climber is standing, after landing out on the mat */
  private rope = { idle: 0, on: 0, at: 0, y: 0, id: -1, owed: 0, u: 0, take: false, lock: 0, lean: 0, clips: 0, look: new Follow() };
  private stray = new V3(); private strayYaw = 0;
  seed: number;
  protected kit = 0;
  ability = 0.5;
  /** wearing swimming things */
  swim = false; outdoors = false;

  constructor(public ap: Appearance, protected id: number, layout: JointLayout) {
    this.kit = Math.abs(ap.seed * 13 + 5) % KIT.length; this.seed = (ap.seed % 1000) / 37;
    this.rig = new Rig(layout);
  }

  // ---------- what each way of drawing fills in
  /** Put something on them or take it off, remembering it for next time. */
  protected wear(on: boolean, key: string, src = key, bone: number = B.handR, pos = new V3(), rot = new V3(), scale: number | [number, number, number] = 1, color?: [number, number, number]): Prop | null {
    let p = this.gear.get(key);
    if (!p) { if (!on) return null; this.gear.set(key, (p = this.make({ key, src, bone, pos, rot: new Q().setEuler(rot.x, rot.y, rot.z), on: false, size: typeof scale === 'number' ? [scale, scale, scale] : scale, color }))); }
    if (p.on !== on) { p.on = on; this.toggled(p); }
    return on ? p : null;
  }
  protected make(p: Prop): Prop { return p; }
  protected toggled(_p: Prop) { /* nothing to hide */ }
  protected size(p: Prop, x: number, y: number, z: number) { p.size = [x, y, z]; }
  /** has this guitar been made yet? */
  protected owns(_axe: string) { return true; }
  protected sling(_guitar: Prop | null, _back: boolean, _s: number) { /* a strap, if you can see one */ }
  /** they have been put somewhere else altogether */
  protected jumped(_onWall: boolean) { /* nothing to ease */ }
  protected show(_dt: number, _a: Agent, _time: number, _grip: [number, number], _onWall: boolean) { /* the pose is ready */ }
  protected place(x: number, y: number, z: number, yaw: number) { const r = this.at; r.x = x; r.y = y; r.z = z; r.yaw = yaw; }

  protected toWorld(p: V3, out: V3) {
    const r = this.at, c = Math.cos(r.yaw), s = Math.sin(r.yaw);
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

  /** Move on by `dt` seconds. */
  update(dt: number, a: Agent, world: CharacterWorld, _lod = 0) {
    const onWall = this.climbing = a.anim === 'climb' && !!a.climb;
    this.follow(dt, a, onWall);
    this.solve(dt, a, world, onWall);
  }
  protected solve(dt: number, a: Agent, world: CharacterWorld, onWall: boolean) {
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
        case 'flee': ctx.phase = this.phase; if (this.moving) X.poseFlee(rig, ctx); else X.poseCower(rig, ctx); break;
        case 'haul': ctx.phase = this.phase; X.poseHaul(rig, ctx); break;
        case 'cower': X.poseCower(rig, ctx); break;
        case 'munched': X.poseMunched(rig, ctx); break;
        case 'aim': X.poseAim(rig, ctx); break;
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
      if (a.carry === 'dartgun' || a.carry === 'sprayer') X.gunArms(rig, s, a.carry === 'dartgun' && a.anim !== 'aim' ? 1 : 0); // also while they shuffle round to face something
      if (a.carry !== 'none' && a.anim === 'walk') grip = [a.carry === 'bag' ? 0.9 : grip[0], 0.7];
    }

    // ---------- carry momentum across the change
    const skipped = this.inertia.jumped(rig, dt, key === 'walk' || strolling || brisk || key === 'f' || key === 'tread:0');
    if (start || skipped) {
      if (!start) settle = 0.34;
      // where the body would be by now had it just carried on: only the difference from that needs blending away
      const f = this.frame, g = this.glide, on = { x: f.x + g.x * dt, y: f.y + g.y * dt, z: f.z + g.z * dt, yaw: f.yaw + g.yaw * dt };
      const off = Math.hypot(on.x - rx, on.y - ry, on.z - rz) + Math.abs(angleDiff(on.yaw, yaw));
      if (off > 0.002) { if (off > 0.05) this.jumped(onWall); this.inertia.rebase(on, { x: rx, y: ry, z: rz, yaw }); }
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
    this.dress(a, key, ctx, s);
    this.show(dt, a, world.time, grip, onWall);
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


  /** Ease the body toward where the simulation has put it; turn on the spot with small steps. */
  private swing = { x: 0, z: 0 };
  /** out of sight: whenever they come back, it is straight to where they are */
  away() { this.placed = false; }
  private lag = new V3(); private offWall = false;
  protected follow(dt: number, a: Agent, onWall: boolean) {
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
  /** Everything they are holding or wearing, and where on them it goes. */
  private dress(a: Agent, key: string, c: P.PoseCtx, s: number) {
    const Z = 0, sess = a.anim === 'climb' ? a.climb : null, hold = sess || a.belaying !== undefined ? 'none' : a.carry;
    const R0 = new V3(-0.028 * s, -0.082 * s, 0.012 * s);
    const icy = !!sess && this.geom?.frame.def.style === 'ice' && sess.phase !== 'clipin' && sess.phase !== 'clipout';
    for (const [k, b] of [['crampL', B.footL], ['crampR', B.footR]] as const) this.wear(!!sess && this.geom?.frame.def.style === 'ice', k, 'crampon', b, new V3(0, -0.07 * s, 0.06 * s), new V3(0, 0, 0), s);
    this.wear(icy, 'axeL', 'axe', B.handL); this.wear(icy, 'axeR', 'axe', B.handR);
    this.wear(!!sess && this.geom?.frame.def.style === 'ice', 'helmet', 'helmet', B.head, V3.sub(this.rig.layout.headCenter, this.rig.layout.joints[B.head], new V3()).add(new V3(0, 0.022 * s, 0.004 * s)), new V3(-0.06, 0, 0), s, ([[0.72, 0.12, 0.06], [0.9, 0.62, 0.1], [0.08, 0.28, 0.5], [0.82, 0.84, 0.86]] as [number, number, number][])[this.id % 4]);
    this.wear(a.outfit === 'hazmat', 'hood', 'hood', B.head, V3.sub(this.rig.layout.headCenter, this.rig.layout.joints[B.head], new V3()).add(new V3(0, 0.004 * s, -0.004 * s)), new V3(0, 0, 0), s);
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
    for (const g of ['dartgun', 'sprayer']) { const q = this.wear(hold === g, g, g, B.chest), up = g === 'sprayer' || key === 'aim:' + (a.animVar % 8); if (q) { q.pos.copy(up ? X.GUN.pos : X.GUN.slung).scale(s); q.rot.setEuler(up ? 0 : -0.35, up ? 0 : -1.25, 0); } }
    { const q = this.wear(hold === 'sprayer', 'tank', 'tank', B.chest); if (q) { q.pos.set(0, 0.06, -0.2).scale(s); q.rot.setEuler(0, 0, 0); } }
    { const q = this.wear(hold === 'boom', 'boom', 'boom', B.handR, new V3(0, 0, 0)); if (q) q.rot.setEuler(a.anim === 'walk' ? -1.2 : 0.06, 0, 0); }
    // a guitar hangs across the front to play, and round on the back to walk about
    if (this.axe && this.owns(this.axe)) {
      const q = this.wear(hold === 'guitar', 'axe', this.axe, B.chest, new V3(), new V3(), s), back = !!q && (a.anim === 'walk' || a.anim === 'idle' || a.anim === 'selfie' || a.anim === 'highfive' || a.anim === 'sign' || a.anim === 'wave');
      if (q) { q.pos.copy(back ? K.SLUNG.back : K.SLUNG.pos).scale(s); if (this.ap.coat && !back) q.pos.z += 0.03 * s; q.rot.copy(back ? K.SLUNG.backRot : K.SLUNG.rot); }
      this.sling(q, back, s);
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
      if (d) { const h = toss && cyc > 0.3 ? Math.sin(((cyc - 0.3) / 0.7) * Math.PI) * 0.62 : 0; d.pos.set(0, (toss ? 0.42 + h : 0.09) * s, (toss ? 0.32 : 0.38) * s); d.rot.setEuler(toss ? Math.sin(c.t * 5) * 0.16 : 0, c.t * (h ? 9 : 0.5), 0); this.size(d, 0.62 + Math.min(1, k * 2.4) * 0.5, 1, 0.62 + Math.min(1, k * 2.4) * 0.5); }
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
      this.size(knot, s * 1.12, s * 1.12, s * 1.12);
    }
    this.wear(!!sess?.auto && (sess.phase !== 'clipout' && (sess.tied || !UNTIED.has(sess.phase)) || ((sess.phase === 'clipin' && c.k > CLIP_IN.on) || (sess.phase === 'clipout' && c.k < CLIP_OUT.off))), 'biner', 'biner', B.pelvis, new V3(0, -0.075 * s, 0.192 * s), new V3(0.3, 0, 0), s * 1.15);
    this.wear(a.belaying !== undefined && a.anim === 'belay', 'device', 'device', B.pelvis, new V3(0, -0.07 * s, 0.192 * s), new V3(0.55, 0, 0), s * 1.15);
    void key;
  }
  /** Where a piece of gear is, measured from their feet, and which way it points. */
  protected gearAt(p: Prop, at: V3, turn: Q) {
    const r = this.rig;
    if (p.key === 'mop' && r.mopHead) {
      // handle runs from the floor contact up through the hands
      const h = r.mopHead, d = r.mopDir;
      at.set(h.x + d.x * 0.68, h.y + d.y * 0.68, h.z + d.z * 0.68); turn.setFromUnitVectors(UPV, d);
      return;
    }
    const q = r.wr[p.bone];
    at.copy(p.pos).applyQ(q).add(r.wp[p.bone]);
    turn.mulQ(q, p.rot);
    if (p.key === 'axeL' || p.key === 'axeR') {
      // the shaft follows the wall while it's in, and tips back for the next swing
      at.set(0, -0.08 * r.layout.scaleY, 0).applyQ(q).add(r.wp[p.bone]); turn.setEuler(-this.climb.swing[p.key === 'axeL' ? 0 : 1], 0, 0);
    }
    // level things stay level
    if (p.key === 'clipboard' || p.key === 'camera' || p.key === 'boom' || p.key.startsWith('placard')) turn.copy(p.rot);
    if (p.key === 'cup' || p.key === 'plate' || (p.key === 'bottle' && this.filling)) { const f = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)); turn.setAxisAngle(0, 1, 0, f); }
  }
  private toLocal(p: { x: number; y: number; z: number }, rx: number, ry: number, rz: number, yaw: number) {
    const dx = p.x - rx, dy = p.y - ry, dz = p.z - rz;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return new V3(dx * c - dz * s, dy, dx * s + dz * c);
  }
}
