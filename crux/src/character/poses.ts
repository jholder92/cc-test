// Procedural activity poses. Each function drives the rig for one frame in
// character space. Motion is layered from simple oscillators and noise so no
// two characters move in lock-step; IK keeps feet planted and hands on props.
import { V3, Q, clamp, lerp, smooth, noise1 } from '../util/math';
import { B } from './skeletonDef';
import type { Rig } from './rig';
import { HINGE_AHEAD, HINGE_Y, LID_BACK, LID_LEN, LID_OPEN, LID_SHUT, lidOpening, lidShutting } from '../content/laptop';

export interface PoseCtx {
  t: number;            // seconds in current activity
  time: number;         // global time
  seed: number;
  look: V3 | null;      // look target, character space
  speed: number;
  phase: number;        // locomotion phase (radians)
  seatH: number;
  variant: number;
  carry: string;
  ability: number;      // 0..1 for style differences
  k: number;            // 0..1 through a timed action
  turn: number;         // turning on the spot: step phase
  stepping: number;     // and how much the feet are lifting for it, 0 to 1
  partnerSide: number;  // -1 / 1: which side a partner is on
  /** belaying: progress through one arm movement, what the hands are doing, and how hard the rope is locked off */
  feed: number; feeding: number; belay: 'pay' | 'take' | 'lower'; lock: number; lean: number;
  snug: number;         // arms held in to squeeze past something
  jolt: number;         // 0..1 belayer being pulled up by a fall
  beat: number;         // how many beats into the music we are
}

const qa = new Q(), qb = new Q();
const tv = new V3(), tv2 = new V3();

export function armFK(rig: Rig, side: number, pitch: number, abd: number, elbow: number, twist = 0) {
  const a = side < 0 ? B.armL : B.armR;
  qa.setAxisAngle(1, 0, 0, pitch);
  qb.setAxisAngle(0, 0, 1, side * abd);
  rig.local[a].mulQ(qa, qb);
  if (twist) { qb.setAxisAngle(0, 1, 0, twist * side); rig.local[a].mul(qb); }
  rig.local[a + 1].setAxisAngle(1, 0, 0, -elbow);
  rig.local[a + 2].identity();
  rig.updateFrom(a);
}

export function upTilt(x: number, z: number) { return new V3(x, 1, z).normalize(); }
export function fwdYaw(yaw: number) { return new V3(Math.sin(yaw), 0, Math.cos(yaw)); }

/** Standing base. Weight rests on one hip and shifts to the other every few seconds. */
export function stand(rig: Rig, c: PoseCtx, o: { lean?: number; crouch?: number; sway?: number; stance?: number; yaw?: number; chestYaw?: number; side?: number } = {}) {
  const s = rig.layout.scaleY;
  const sw = o.sway ?? 1;
  const n = c.seed * 13.7;
  // -1 = left hip loaded, 1 = right; lingers at the ends
  const w = Math.tanh(noise1(c.time * 0.085, n) * 5) * clamp(sw, 0, 1);
  const rate = Math.abs(Math.tanh(noise1(c.time * 0.085 + 0.02, n) * 5) - Math.tanh(noise1(c.time * 0.085 - 0.02, n) * 5));
  const drift = noise1(c.time * 0.3, n + 7) * 0.006 * s * sw;
  const breathe = Math.sin(c.time * 1.55 + n);
  const crouch = o.crouch ?? 0;
  const pel = new V3(w * 0.036 * s + drift + (o.side ?? 0), rig.restPelvis.y - (0.012 + Math.abs(w) * 0.006) * s - crouch + breathe * 0.0012, 0);
  const yaw = (o.yaw ?? 0) + w * 0.05 + noise1(c.time * 0.11, n + 3) * 0.04 * sw;
  const lean = o.lean ?? 0;
  rig.torso(pel, upTilt(-w * 0.055, 0), fwdYaw(yaw), upTilt(w * 0.028, 0.03 + lean + breathe * 0.006), fwdYaw(yaw + (o.chestYaw ?? 0) - w * 0.04));
  const st = (o.stance ?? 1) * 0.1 * s, ankleY = 0.085 * s;
  for (const side of [-1, 1]) {
    const free = clamp(-w * side, 0, 1);               // unloaded leg relaxes forward and out
    const step = Math.max(0, Math.sin(c.turn + (side > 0 ? Math.PI : 0))) * c.stepping;
    const shuffle = free * clamp(rate * 6, 0, 1) * 0.02;
    tv.set(side * (st + (0.012 + free * 0.035) * s), ankleY + (step * 0.055 + shuffle) * s, (side < 0 ? 0.015 : -0.01) * s + free * 0.055 * s);
    rig.legIK(side, tv, new V3(side * (0.15 + free * 0.18), 0, 1), new V3(side * (0.16 + free * 0.12), -0.12 - step * 0.3, 1).normalize());
  }
}

export function relaxedArms(rig: Rig, c: PoseCtx, amt = 1) {
  const n = c.seed * 3.1;
  armFK(rig, -1, -0.05 + noise1(c.time * 0.3, n) * 0.04 * amt, 0.08, 0.18 + noise1(c.time * 0.2, n + 1) * 0.06);
  armFK(rig, 1, -0.05 + noise1(c.time * 0.3, n + 5) * 0.04 * amt, 0.08, 0.18 + noise1(c.time * 0.2, n + 6) * 0.06);
}

/** Picked up by the back of the shirt: arms out, feet treading air. */
export function poseDangle(rig: Rig, c: PoseCtx, side: number, fwd: number) {
  const s = rig.layout.scaleY, k = c.time * 5.2 + c.seed;
  stand(rig, c, { sway: 0, lean: 0.1 - clamp(fwd, -0.35, 0.35) * 0.5 });
  for (const d of [-1, 1]) {
    const w = Math.sin(k + (d > 0 ? Math.PI : 0));
    tv.set(d * 0.1 * s - side * 0.5 * s, (0.17 + w * 0.05) * s, (0.02 + w * 0.17) * s - fwd * 0.55 * s);
    rig.legIK(d, tv, new V3(d * 0.2, 0, 1), new V3(d * 0.2, -0.55, 0.8).normalize());
    armFK(rig, d, -0.25 + Math.sin(k * 0.7 + d) * 0.22, 1.15 + Math.sin(k * 0.9 + d * 2) * 0.16 + side * d * 0.4, 0.4 + w * 0.18);
  }
  lookAt(rig, { ...c, look: null }, 0.9, new V3(Math.sin(c.time * 1.1) * 0.6, -0.55, 1));
}

export function lookAt(rig: Rig, c: PoseCtx, weight = 1, fallback?: V3) {
  const head = rig.joint(B.head);
  let dir: V3;
  if (c.look) dir = V3.sub(c.look, head, new V3());
  else if (fallback) dir = fallback.clone();
  else {
    // idle glances
    const n = c.seed * 7.3;
    dir = new V3(noise1(c.time * 0.25, n) * 0.6, noise1(c.time * 0.2, n + 9) * 0.15 - 0.05, 1);
  }
  rig.look(dir, weight);
}

// ----------------------------------------------------------------------------
export function poseIdle(rig: Rig, c: PoseCtx) {
  stand(rig, c);
  const v = c.variant % 4;
  if (v === 1) { hips(rig, -1); hips(rig, 1); } else if (v === 2) crossArms(rig); else if (v === 3) { hips(rig, 1); armFK(rig, -1, -0.05, 0.09, 0.2); } else relaxedArms(rig, c);
  lookAt(rig, c, 0.8);
}

/** Length of one step at a given speed, in metres. */
export const strideOf = (v: number, s: number) => clamp(v * lerp(0.5, 0.42, smooth((v - 1.9) / 0.7)), 0.1, lerp(0.78, 1.1, smooth((v - 1.9) / 0.7))) * s;

export function poseWalk(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY;
  const v = clamp(c.speed, 0, 4);
  const run = smooth((v - 1.9) / 0.7);
  // everyone has their own gait: stride width, bounce, arm swing, posture
  const q = (k: number) => noise1(c.seed * 5.1 + k * 7.7, 3);
  const go = smooth(v / 0.55);
  const L = strideOf(v, s);
  const ph = c.phase;
  const bob = lerp(0.017 + q(1) * 0.006, 0.034, run) * s * go;
  const roll = (0.05 + q(2) * 0.025) * go, sway = (0.021 + q(3) * 0.008) * s * go;
  // the body is highest over the standing leg and falls into each step
  const pel = new V3(-sway * Math.sin(ph), rig.restPelvis.y - lerp(0.02, 0.05, run) * s - bob * Math.cos(2 * ph + 0.35), 0.012 * s * Math.sin(2 * ph));
  const pyaw = (0.1 + q(4) * 0.03) * Math.sin(ph) * go;
  const lean = 0.02 + v * 0.03 + q(5) * 0.02;
  rig.torso(pel, upTilt(roll * Math.sin(ph), lean * 0.35), fwdYaw(pyaw), upTilt(-roll * 0.45 * Math.sin(ph), lean + 0.012 * Math.cos(2 * ph)), fwdYaw(-pyaw * 1.15));
  const ankleY = 0.085 * s;
  const width = 0.078 + q(6) * 0.016;
  for (const side of [-1, 1]) {
    let p = (ph + (side > 0 ? Math.PI : 0)) % (Math.PI * 2);
    if (p < 0) p += Math.PI * 2;
    let z: number, y: number, toe: number;
    if (p < Math.PI) {
      // stance: heel strike, flat, then peel off the toes
      const u = p / Math.PI;
      z = L / 2 - u * L;
      const strike = 1 - smooth(u / 0.16), peel = smooth((u - 0.62) / 0.38);
      y = ankleY + strike * 0.012 * s + peel * 0.062 * s * go;
      z += peel * 0.035 * s * go;
      toe = -0.12 + strike * 0.42 * go - peel * 0.95 * go;
    } else {
      // swing: knee leads, foot clears the floor early and reaches late
      const u = (p - Math.PI) / Math.PI;
      // (it leaves the floor and meets it again at the floor's own speed, so there's no snap at either end)
      const u2 = u * u, u3 = u2 * u;
      z = L * ((3 * u2 - 2 * u3) - 0.5 - (2 * u3 - 3 * u2 + u)) + (1 - smooth(u)) * 0.035 * s * go;
      const w = u ** 0.8, lift = 16 * w * w * (1 - w) * (1 - w);
      y = ankleY + (1 - smooth(u / 0.5)) * 0.062 * s * go + smooth((u - 0.6) / 0.4) * 0.012 * s + lift * lerp(0.062, 0.2, run) * s * go;
      toe = lerp(-1.07, 0.3, smooth(u / 0.8)) * go - 0.12 * (1 - go);
    }
    tv.set(side * width * s - pel.x * 0.25, y, z);
    rig.legIK(side, tv, new V3(side * 0.12, 0, 1), new V3(side * (0.09 + q(7) * 0.05), toe, 1).normalize());
  }
  const A = lerp(0.24 + v * 0.17 + q(8) * 0.1, 0.8, run) * go;
  const swing = (side: number) => {
    const x = side * Math.sin(ph), lag = side * Math.sin(ph - 0.55);
    armFK(rig, side, x * A * (1 - 0.45 * c.snug) + 0.06, (0.1 + 0.03 * Math.abs(x)) * (1 - 0.75 * c.snug), lerp(0.26, 1.35, run) + Math.max(0, lag) * 0.42 * go);
  };
  if (c.carry === 'box') boxArms(rig);
  else if (KIT.has(c.carry)) kitArms(rig, c, true);
  else {
    if (c.carry === 'bag') armFK(rig, -1, -0.04 * Math.sin(ph), 0.1, 0.08); else swing(-1);
    if (['cup', 'phone', 'mop', 'clipboard', 'pizza', 'shoes', 'harness', 'chalk', 'mic', 'trophy'].includes(c.carry)) carryArm(rig, c); else swing(1);
  }
  lookAt(rig, c, 0.5, new V3(q(9) * 0.2, -0.1, 1));
}

export function boxArms(rig: Rig) {
  const s = rig.layout.scaleY;
  for (const side of [-1, 1]) { tv.set(side * 0.19 * s, rig.pelvisPos.y + 0.13 * s, 0.27 * s); rig.armIK(side, tv, new V3(side, -0.7, -0.5), new V3(-side * 0.2, 0, 1).normalize(), new V3(-side, 0.3, 0).normalize()); }
}

const KIT = new Set(['placard', 'camera', 'boom']);
/** Arms for the big things: a placard on a stick, a camera on the shoulder, a microphone on a pole. */
function kitArms(rig: Rig, c: PoseCtx, walking = false) {
  const s = rig.layout.scaleY, y = rig.pelvisPos.y, x = rig.pelvisPos.x, z = rig.pelvisPos.z, up = new V3(0, 1, 0.15).normalize();
  const hand = (side: number, X: number, Y: number, Z: number, dir: V3, palm: V3) => { tv.set(x + X * s, y + Y * s, z + Z * s); rig.armIK(side, tv, new V3(side, -0.8, -0.35), dir, palm); };
  if (c.carry === 'placard') {
    const pump = walking ? 0 : Math.max(0, Math.sin(c.time * 6.2 + c.seed)) * 0.075;
    hand(1, 0.13, 0.4 + pump, 0.25, new V3(-0.5, 0.35, 0.8).normalize(), new V3(-0.6, 0, -0.8).normalize());
    if (walking) armFK(rig, -1, Math.sin(c.phase) * 0.25, 0.1, 0.3); else hand(-1, 0.06, 0.2 + pump, 0.25, new V3(0.6, 0.2, 0.75).normalize(), new V3(0.75, 0, -0.65).normalize());
  } else if (c.carry === 'camera') {
    hand(1, 0.17, 0.4, 0.3, new V3(0, 0.45, 0.9).normalize(), new V3(-1, 0, 0)); hand(-1, 0.03, 0.4, 0.33, new V3(0.75, 0.1, 0.65).normalize(), new V3(0.4, 0.9, 0));
  } else if (walking) { hand(1, 0.16, 0.2, 0.2, up, new V3(-1, 0, 0)); armFK(rig, -1, Math.sin(c.phase) * 0.3, 0.1, 0.3); }
  else { const w = Math.sin(c.time * 0.7 + c.seed) * 0.015; hand(1, 0.21, 0.86 + w, 0.0, new V3(-0.4, 1, 0.1).normalize(), new V3(0, 0, 1)); hand(-1, 0.1, 0.83 + w, 0.33, new V3(0.4, 1, 0.1).normalize(), new V3(0, 0, 1)); }
}
export function poseKit(rig: Rig, c: PoseCtx) {
  const chant = c.carry === 'placard';
  stand(rig, c, { sway: chant ? 1.4 : 0.4, lean: c.carry === 'boom' ? -0.03 : 0.03, crouch: chant ? Math.max(0, Math.sin(c.time * 6.2 + c.seed)) * 0.03 : 0, stance: 1.15 });
  kitArms(rig, c);
  if (chant) lookAt(rig, c, 0.7); else lookAt(rig, c, 1);
}

function carryArm(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY;
  if (c.carry === 'mop') {
    tv.set(0.12 * s, rig.restPelvis.y + 0.1 * s, 0.22 * s);
    rig.armIK(1, tv, new V3(1, -0.3, -0.5), new V3(0, 0.2, 1).normalize(), new V3(-1, 0, 0));
  } else {
    tv.set(0.14 * s, rig.restPelvis.y + 0.2 * s, 0.24 * s);
    rig.armIK(1, tv, new V3(1, -0.6, -0.3), new V3(0, 0.15, 1).normalize(), new V3(-1, 0, 0));
  }
}

export function posePhone(rig: Rig, c: PoseCtx) {
  stand(rig, c, { lean: 0.06, sway: 0.6 });
  const s = rig.layout.scaleY;
  const scroll = Math.sin(c.time * 3 + c.seed) * 0.005;
  // held at chest height, clear of the face; some people use both thumbs, some just the one
  const one = Math.floor(c.seed * 7) % 2 === 0, x = one ? 0.09 : 0.03;
  tv.set(x * s, rig.restPelvis.y + 0.2 * s + scroll, 0.31 * s);
  rig.armIK(1, tv, new V3(1, -0.8, -0.2), new V3(-0.3, 0.6, 0.4).normalize(), new V3(-0.2, 0.6, -0.6).normalize());
  if (one) armFK(rig, -1, -0.05 + noise1(c.time * 0.3, c.seed) * 0.04, 0.08, 0.2);
  else { tv.set(-0.06 * s, rig.restPelvis.y + 0.17 * s, 0.3 * s); rig.armIK(-1, tv, new V3(-1, -0.8, -0.2), new V3(0.5, 0.4, 0.4).normalize(), new V3(0.4, 0.5, -0.4).normalize()); }
  rig.look(new V3(x * 0.6, -0.62, 0.75), 1);
}

/** Conversation. variant 10 speaks, 11 listens, 12 laughs; anything else decides for itself. */
export function poseTalk(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY;
  const n = c.seed * 4.7;
  const g = (k: number, f = 1.1) => noise1(c.time * f, n + k);
  const mode = c.variant >= 10 ? c.variant : noise1(c.time * 0.3, n + 40) > 0 ? 10 : 11;
  let nod = 0;
  if (mode === 12) {
    const h = Math.sin(c.t * 17) * Math.exp(-c.t * 0.35), back = smooth(c.t / 0.35);
    stand(rig, c, { sway: 1, lean: -0.13 * back + h * 0.02, chestYaw: g(1) * 0.15 });
    if (n % 2 > 1) {
      tv.set(0.05 * s, rig.restPelvis.y + 0.2 * s + h * 0.012, 0.18 * s);
      rig.armIK(1, tv, new V3(1, -0.4, -0.3), new V3(-1, 0.1, 0.2).normalize(), new V3(0, 0, -1));
      armFK(rig, -1, -0.12, 0.16, 0.5);
    } else relaxedArms(rig, c, 2);
    nod = 0.16 * back + h * 0.06;
  } else if (mode === 10) {
    // gestures come in phrases: raise, beat a few times, drop
    const ph = c.time * 0.42 + n, i = Math.floor(ph), u = ph - i;
    const on = smooth(u / 0.16) * (1 - smooth((u - 0.78) / 0.2));
    const which = Math.abs(Math.floor(noise1(i * 3.3, n) * 6)) % 3; // one hand, the other, both
    const beat = Math.sin(c.time * 5.4 + n) * 0.028;
    stand(rig, c, { sway: 1.1, lean: 0.05 * on, chestYaw: (which === 0 ? -0.1 : which === 1 ? 0.1 : 0) * on + g(8, 0.5) * 0.06 });
    for (const side of [-1, 1]) {
      const use = which === 2 || (which === 0) === (side > 0) ? on : on * 0.12;
      const rest = new V3(side * 0.2, -0.07, 0.05), up = new V3(side * (0.18 + g(side + 2) * 0.09), 0.24 + g(side + 5) * 0.12 + beat, 0.3 + g(side + 9) * 0.06);
      rest.lerp(up, use);
      tv.set(rest.x * s, rig.restPelvis.y + rest.y * s, rest.z * s);
      rig.armIK(side, tv, new V3(side, -0.6, -0.5), new V3(side * 0.25, lerp(-0.95, 0.3, use), lerp(0.15, 1, use)).normalize(), new V3(-side * lerp(1, 0.4, use), 0.7 * use, 0).normalize());
    }
    nod = Math.sin(c.time * 3.1 + n) * 0.045 + beat;
  } else {
    stand(rig, c, { sway: 1.3 });
    const v = Math.floor(c.seed * 1.37) % 4;
    if (c.carry === 'cup') { carryArm(rig, c); armFK(rig, -1, -0.05, 0.09, 0.2); }
    else if (v === 0) crossArms(rig);
    else if (v === 1) hips(rig, 1), armFK(rig, -1, -0.05, 0.09, 0.2);
    else relaxedArms(rig, c);
    // nods arrive in little bursts
    nod = Math.sin(c.time * 6.5) * 0.09 * smooth(clamp(g(30, 0.5) * 3 - 0.6, 0, 1));
  }
  if (c.look) { const d = V3.sub(c.look, rig.joint(B.head), new V3()).normalize(); d.y += nod; d.x += g(50, 0.4) * 0.12; rig.look(d, 1); }
  else rig.look(new V3(g(51, 0.3) * 0.3, nod, 1), 1);
}
export function crossArms(rig: Rig) {
  const s = rig.layout.scaleY;
  for (const side of [-1, 1]) {
    // one hand rests on the other arm, the other is tucked in underneath
    const over = side > 0;
    tv.set(-side * (over ? 0.07 : 0.085) * s, rig.pelvisPos.y + (over ? 0.335 : 0.305) * s, (over ? 0.222 : 0.158) * s);
    rig.armIK(side, tv, new V3(side, -0.5, 0.2), new V3(-side, over ? 0.18 : 0.06, over ? -0.28 : -0.62).normalize(), new V3(-side * (over ? 0.28 : 0.62), 0, -1).normalize());
  }
}
function hips(rig: Rig, side: number) {
  const s = rig.layout.scaleY;
  tv.set(rig.pelvisPos.x + side * 0.165 * s, rig.pelvisPos.y + 0.07 * s, 0.02 * s);
  rig.armIK(side, tv, new V3(side, -0.15, -0.55), new V3(-side * 0.2, -1, 0.35).normalize(), new V3(-side, 0, 0));
}

export function poseDrink(rig: Rig, c: PoseCtx) {
  stand(rig, c, { sway: 0.8 });
  const s = rig.layout.scaleY;
  const cyc = (c.t + c.seed * 3) % 6;
  const sip = cyc > 4 ? Math.sin(((cyc - 4) / 2) * Math.PI) : 0;
  tv.set(0.1 * s - sip * 0.06 * s, rig.restPelvis.y + lerp(0.2, 0.56, sip) * s, lerp(0.24, 0.13, sip) * s);
  rig.armIK(1, tv, new V3(1, -0.7, -0.1), new V3(-0.4 * sip, 1, 0.2).normalize(), new V3(-1, 0, 0));
  armFK(rig, -1, -0.05, 0.08, 0.2);
  rig.look(new V3(0, sip * 0.4 - 0.1, 1), 1);
}

/** Yoga flow in time with everyone else on the mats: reach up, fold, then warrior on each side. */
export function poseYoga(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY, HOLD = 7, k = c.time / HOLD, i = Math.floor(k) % 4, u = smooth((k % 1) / 0.32);
  // [stance, crouch, lean, hand out, hand up, hand forward, turn of the head]
  const P = [[1, 0, 0, 0.1, 1.08, 0.04, 0], [1, 0.05, 1.05, 0.13, -0.42, 0.42, 0], [2.9, 0.17, 0, 0.74, 0.4, 0.02, 1], [2.9, 0.17, 0, 0.74, 0.4, 0.02, -1]];
  const a = P[(i + 3) % 4], b = P[i], g = a.map((x, j) => lerp(x, b[j], u)), br = Math.sin(c.time * 1.3) * 0.008;
  stand(rig, c, { stance: g[0], crouch: g[1] * s, lean: g[2], sway: 0.08 });
  for (const side of [-1, 1]) {
    tv.set(side * g[3] * s, rig.restPelvis.y + (g[4] + br) * s - g[1] * s * 0.7, g[5] * s);
    const dir = new V3(side * g[3], g[4] - 0.4, g[5] * 0.4).normalize();
    rig.armIK(side, tv, new V3(side * 0.4, -0.6, -0.6), dir, g[4] > 0.7 ? new V3(-side, 0, 0) : new V3(0, -1, 0), g[4] > 0.7 ? 0.5 : 0);
  }
  rig.look(new V3(g[6] * 1.1, g[2] > 0.5 ? -1 : 0.05, g[2] > 0.5 ? 0.5 : 0.5), 0.9);
}

export function poseStretch(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY;
  const v = c.variant % 5;
  const t = c.t;
  if (v === 0) {
    // cross-body shoulder stretch, alternating
    const side = Math.floor(t / 5) % 2 ? 1 : -1;
    stand(rig, c, { sway: 0.4, chestYaw: side * 0.15 });
    tv.set(-side * 0.18 * s, rig.restPelvis.y + 0.42 * s, 0.16 * s);
    rig.armIK(side, tv, new V3(side, -0.2, 0.8), new V3(-side, 0, 0.2).normalize(), new V3(0, 0, -1));
    const e = rig.joint(side < 0 ? B.foreL : B.foreR).clone().add(new V3(0, -0.02, 0.05));
    rig.armIK(-side, e, new V3(-side, -1, -0.2), new V3(side, 0.3, 0).normalize(), new V3(0, 0, -1));
    rig.look(new V3(0, -0.1, 1), 1);
  } else if (v === 1) {
    // overhead side bend
    const k = Math.sin(t * 0.9) * 0.35;
    stand(rig, c, { sway: 0.3, lean: 0 });
    rig.torso(rig.pelvisPos.clone(), new V3(k * 0.2, 1, 0).normalize(), new V3(0, 0, 1), new V3(k, 1, 0).normalize(), new V3(0, 0, 1));
    for (const side of [-1, 1]) {
      tv.set(side * 0.05 * s + k * 0.5 * s, rig.restPelvis.y + 1.05 * s, 0.02 * s);
      rig.armIK(side, tv, new V3(side, 0, -0.2), new V3(0, 1, 0), new V3(-side, 0, 0));
    }
    rig.look(new V3(0, 0, 1), 0.6);
    redoLegs(rig, c, 1.3);
  } else if (v === 2) {
    // squats with arms forward
    const k = (1 - Math.cos(t * 1.6)) * 0.5;
    stand(rig, c, { crouch: k * 0.38 * s, lean: k * 0.35, stance: 1.6, sway: 0.2 });
    for (const side of [-1, 1]) {
      tv.set(side * 0.16 * s, rig.restPelvis.y + 0.38 * s - k * 0.36 * s, 0.5 * s);
      rig.armIK(side, tv, new V3(side, -1, 0), new V3(0, 0, 1), new V3(-side, 0, 0));
    }
    rig.look(new V3(0, 0, 1), 0.8);
  } else if (v === 3) {
    // arm circles
    stand(rig, c, { sway: 0.3, stance: 1.3 });
    const a = t * 3.2;
    armFK(rig, -1, -Math.PI * 0.5 + Math.sin(a) * 1.3, 1.1 + Math.cos(a) * 0.3, 0.1);
    armFK(rig, 1, -Math.PI * 0.5 + Math.sin(a) * 1.3, 1.1 + Math.cos(a) * 0.3, 0.1);
    rig.look(new V3(0, 0, 1), 0.6);
  } else {
    // forward fold / hamstring stretch
    const k = smooth(Math.min(1, t / 2)) * (0.8 + Math.sin(t * 0.7) * 0.1);
    stand(rig, c, { sway: 0.1 });
    const pel = rig.pelvisPos.clone(); pel.z -= 0.08 * s * k;
    rig.torso(pel, new V3(0, 1, k * 0.9).normalize(), new V3(0, -k * 0.9, 1).normalize(), new V3(0, 1 - k * 0.9, k * 1.6).normalize(), new V3(0, -k, 0.4).normalize());
    redoLegs(rig, c, 1);
    for (const side of [-1, 1]) {
      tv.set(side * 0.1 * s, lerp(0.8, 0.25, k) * s, 0.12 * s);
      rig.armIK(side, tv, new V3(side, 0, -0.3), new V3(0, -1, 0.1).normalize(), new V3(-side, 0, 0));
    }
    rig.look(new V3(0, -1, 0.2), 0.7);
  }
}

function redoLegs(rig: Rig, c: PoseCtx, stance: number) {
  const s = rig.layout.scaleY;
  for (const side of [-1, 1]) {
    tv.set(side * 0.1 * s * stance, 0.085 * s, 0);
    rig.legIK(side, tv, new V3(side * 0.15, 0, 1), new V3(side * 0.12, -0.12, 1).normalize());
  }
}

// ---------------- sitting ----------------
export function sitBase(rig: Rig, c: PoseCtx, lean = 0) {
  const s = rig.layout.scaleY;
  const h = c.seatH;
  const slouch = noise1(c.time * 0.1, c.seed) * 0.05;
  // sit far enough forward that the backs of the knees clear the edge of the seat
  const EDGE = 0.29, reachZ = rig.thighLen * 0.95;
  const pel = new V3(0, h + 0.148 * s, Math.max(-0.05 * s, EDGE + 0.05 - reachZ));
  rig.torso(pel, new V3(0, 1, -0.22 + lean * 0.5).normalize(), new V3(0, 0, 1), new V3(0, 1, 0.05 + lean + slouch).normalize(), fwdYaw(noise1(c.time * 0.15, c.seed + 2) * 0.15));
  const kneeZ = pel.z + reachZ, drop = pel.y - 0.045 * s - rig.shinLen * 0.97; // short legs dangle
  for (const side of [-1, 1]) {
    const footZ = kneeZ + 0.06 * s + (side < 0 ? 0.03 : -0.02) * s;
    tv.set(side * 0.12 * s, Math.max(0.085 * s, drop), Math.max(footZ, EDGE + 0.1));
    rig.legIK(side, tv, new V3(side * 0.2, 0.7, 1), new V3(side * 0.1, drop > 0.1 * s ? -0.4 : -0.15, 1).normalize());
  }
}

export function poseSit(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY;
  if (c.variant === 10) {
    // typing at a laptop on a table, with the odd pause to watch someone climb
    sitBase(rig, c, 0.1);
    const up = Math.sin(c.time * 0.23 + c.seed * 9) > 0.8 ? 1 : 0;
    for (const side of [-1, 1]) {
      const k = up ? 0 : Math.max(0, Math.sin(c.time * 9 + side * 1.7 + c.seed * 5)) * 0.012;
      tv.set(side * 0.09 * s, c.seatH + (0.36 + k) * s, 0.37 * s);
      rig.armIK(side, tv, new V3(side, -1, -0.3), new V3(-side * 0.25, -0.12, 1).normalize(), new V3(0, -1, 0));
    }
    rig.look(new V3(0, up ? 0.15 : -0.5, 1), 1);
    return;
  }
  const v = c.variant % 5;
  if (v === 4) { poseShoes(rig, c); return; }
  sitBase(rig, c, v === 1 ? 0.12 : 0);
  if (v === 1) {
    tv.set(0.03 * s, c.seatH + 0.42 * s, 0.3 * s);
    rig.armIK(1, tv, new V3(1, -1, -0.2), new V3(-0.3, 0.6, 0.4).normalize(), new V3(-0.2, 0.6, -0.6).normalize());
    tv.set(-0.06 * s, c.seatH + 0.4 * s, 0.29 * s);
    rig.armIK(-1, tv, new V3(-1, -1, -0.2), new V3(0.5, 0.4, 0.4).normalize(), new V3(0.4, 0.5, -0.4).normalize());
    rig.look(new V3(0, -0.8, 0.6), 1);
    return;
  }
  if (c.carry === 'pizza') {
    const b = (c.t + c.seed * 3) % 4.4, bite = b > 2.8 ? Math.sin(((b - 2.8) / 1.6) * Math.PI) : 0;
    tv.set((0.1 - bite * 0.05) * s, c.seatH + lerp(0.38, 0.68, bite) * s, lerp(0.36, 0.17, bite) * s);
    rig.armIK(1, tv, new V3(1, -0.5, -0.1), new V3(-0.4, 0.4 + bite, 0.5).normalize(), new V3(-1, 0, 0));
    tv.set(-0.12 * s, c.seatH + 0.34 * s, 0.36 * s);
    rig.armIK(-1, tv, new V3(-1, -0.5, -0.5), new V3(0.4, 0, 1).normalize(), new V3(0, -1, 0));
    if (bite < 0.1 && c.look) lookAt(rig, c, 0.9); else rig.look(new V3(Math.sin(c.time * 0.5 + c.seed) * 0.35, lerp(-0.45, -0.05, bite), 1), 1);
    return;
  }
  if (v === 2) {
    // eating / drinking
    const cyc = (c.t + c.seed * 3) % 5;
    const sip = cyc > 3.4 ? Math.sin(((cyc - 3.4) / 1.6) * Math.PI) : 0;
    tv.set(0.1 * s, c.seatH + lerp(0.3, 0.66, sip) * s, lerp(0.32, 0.14, sip) * s);
    rig.armIK(1, tv, new V3(1, -0.6, -0.1), new V3(-0.4 * sip, 1, 0.2).normalize(), new V3(-1, 0, 0));
    tv.set(-0.14 * s, c.seatH + 0.3 * s, 0.33 * s);
    rig.armIK(-1, tv, new V3(-1, -0.5, -0.5), new V3(0.2, 0, 1).normalize(), new V3(0, -1, 0));
    lookAt(rig, c, 0.8, new V3(0, -0.3 + sip * 0.3, 1));
    return;
  }
  if (v === 3) {
    // chatting while seated
    const n = c.seed * 2.1;
    for (const side of [-1, 1]) {
      const g = noise1(c.time * 1.2, n + side);
      tv.set(side * (0.15 + g * 0.05) * s, c.seatH + (0.32 + g * 0.08) * s, 0.3 * s);
      rig.armIK(side, tv, new V3(side, -0.6, -0.4), new V3(0, 0.3, 1).normalize(), new V3(-side * 0.5, 0.5, 0).normalize());
    }
    lookAt(rig, c, 1);
    return;
  }
  for (const side of [-1, 1]) {
    tv.set(side * 0.13 * s, c.seatH + 0.13 * s, 0.27 * s);
    rig.armIK(side, tv, new V3(side * 0.6, -0.3, -1), new V3(0, -0.2, 1).normalize(), new V3(0, -1, 0));
  }
  lookAt(rig, c, 0.7);
}

export function poseShoes(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY;
  const cyc = c.t % 6;
  const side = cyc < 3 ? -1 : 1;
  sitBase(rig, c, 0.55);
  // lift the working foot slightly
  const footZ = Math.max(rig.pelvisPos.z + rig.thighLen * 0.9, 0.36);
  tv.set(side * 0.1 * s, 0.17 * s, footZ);
  rig.legIK(side, tv, new V3(side * 0.6, 0.6, 1), new V3(side * 0.1, 0.1, 1).normalize());
  const foot = rig.joint(side < 0 ? B.footL : B.footR);
  const pull = Math.sin(c.t * 5) * 0.02 * s;
  for (const sd of [-1, 1]) {
    tv.set(foot.x + sd * 0.06 * s, foot.y + 0.03 * s + pull, foot.z + 0.02 * s);
    rig.armIK(sd, tv, new V3(sd, 0.2, -0.3), new V3(0, -1, 0.3).normalize(), new V3(-sd, 0, 0));
  }
  rig.look(new V3(side * 0.1, -1, 0.5), 1);
}

export function poseMatSit(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY;
  const v = c.variant % 3;
  const pel = new V3(0, 0.11 * s, -0.05 * s);
  if (v === 1) {
    // leaning back on hands, legs out
    rig.torso(pel, new V3(0, 1, -0.5).normalize(), new V3(0, 0.4, 1).normalize(), new V3(0, 1, -0.35).normalize(), new V3(0, 0.3, 1).normalize());
    for (const side of [-1, 1]) {
      tv.set(side * 0.14 * s, 0.07 * s, 0.62 * s);
      rig.legIK(side, tv, new V3(side * 0.2, 1, 0.3), new V3(side * 0.2, 0.6, 0.5).normalize());
      tv.set(side * 0.2 * s, 0.03 * s, -0.3 * s);
      rig.armIK(side, tv, new V3(side * 0.5, 0, -1), new V3(side * 0.1, -0.2, -1).normalize(), new V3(0, -1, 0));
    }
    lookAt(rig, c, 0.8);
    return;
  }
  // knees up, arms resting on knees (classic boulderer rest)
  rig.torso(pel, new V3(0, 1, -0.4).normalize(), new V3(0, 0.3, 1).normalize(), new V3(0, 1, 0.22).normalize(), new V3(0, -0.15, 1).normalize());
  for (const side of [-1, 1]) {
    tv.set(side * 0.16 * s, 0.075 * s, 0.4 * s);
    rig.legIK(side, tv, new V3(side * 0.4, 1, 0.4), new V3(side * 0.1, -0.1, 1).normalize());
  }
  for (const side of [-1, 1]) {
    const knee = rig.joint(side < 0 ? B.shinL : B.shinR);
    tv.set(knee.x * 0.6, knee.y + 0.02 * s, knee.z + 0.1 * s);
    rig.armIK(side, tv, new V3(side, -0.4, -0.2), new V3(-side * 0.3, -0.6, 0.6).normalize(), new V3(0, -0.5, -0.5).normalize());
  }
  lookAt(rig, c, 0.9);
}

// ---------------- standing work ----------------
export function poseDesk(rig: Rig, c: PoseCtx, staff: boolean) {
  stand(rig, c, { lean: staff ? 0.12 : 0.05, sway: 0.5 });
  const s = rig.layout.scaleY;
  const deskH = 1.05;
  if (staff) {
    // the keyboard is 49 cm in front of them and the screen just behind it; furniture doesn't scale with height
    const n = c.seed, w = c.time * 0.22 + n, burst = smooth((noise1(w * 2.2, n) + 0.35) / 0.3), mouse = smooth((noise1(w * 1.3, n + 9) - 0.12) / 0.2);
    // arriving or leaving: one hand on the front edge of the lid, the other holding the laptop still
    const lid = c.variant === 2 || c.variant === 3, a = (c.variant === 2 ? lidOpening(c.t) : lidShutting(c.t)) * LID_BACK;
    const hold = !lid ? 0 : c.variant === 2 ? 1 - smooth((c.t - (LID_OPEN - 0.35)) / 0.35) : smooth(c.t / 0.28) * (1 - 0.5 * smooth((c.t - (LID_SHUT - 0.25)) / 0.25));
    for (const side of [-1, 1]) {
      const beat = c.time * 8.5 + side * 1.7 + n, tap = Math.max(0, Math.sin(beat)) * 0.014 * burst, m = side > 0 ? mouse : 0;
      tv.set(side * 0.1 + 0.022 * Math.sin(beat * 0.31 + side) * burst + m * 0.2 + m * 0.02 * noise1(c.time * 1.4, n), 1.135 + tap - m * 0.012, 0.4 + m * 0.015 * noise1(c.time * 1.1, n + 4));
      if (hold > 0) {
        // the wrist stays behind and a little above the edge the fingers are on
        if (side > 0) tv2.set(0.035, HINGE_Y + Math.sin(a) * LID_LEN + 0.045 - 0.05 * Math.sin(a), HINGE_AHEAD - Math.cos(a) * LID_LEN - 0.085); else tv2.set(-0.185, HINGE_Y + 0.045, HINGE_AHEAD - LID_LEN * 0.75);
        tv.lerp(tv2, hold);
      }
      rig.armIK(side, tv, new V3(side * 0.9, -0.8, -0.4), new V3(-side * 0.12 * (1 - m), -0.32, 1).normalize(), new V3(0, -1, -0.25).normalize());
    }
    // eyes on the screen, with a glance up at whoever is being served
    const up = c.variant === 1 ? smooth((noise1(w * 1.7, n + 5) - 0.02) / 0.2) : 0;
    lookAt(rig, c, 0.9, new V3(0, -0.2, 1).lerp(new V3(-0.22, 0.02, 1), up));
  } else {
    tv.set(-0.14 * s, deskH + 0.03, 0.34 * s);
    rig.armIK(-1, tv, new V3(-1, -0.6, -0.5), new V3(0, -0.2, 1).normalize(), new V3(0, -1, 0));
    const g = noise1(c.time, c.seed + 3);
    tv.set((0.18 + g * 0.05) * s, rig.restPelvis.y + (0.2 + g * 0.08) * s, 0.22 * s);
    rig.armIK(1, tv, new V3(1, -0.6, -0.4), new V3(0.2, 0.4, 1).normalize(), new V3(-0.5, 0.5, 0).normalize());
    lookAt(rig, c, 1, new V3(0, 0.05, 1));
  }
}

/** Mopping (variant 0) or wiping a surface by hand (variant 1). */
export function poseClean(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY;
  if (c.variant === 1) {
    stand(rig, c, { lean: 0.22, stance: 1.15, sway: 0.2 });
    const a = c.t * 3.1;
    tv.set(0.05 * s + Math.cos(a) * 0.12 * s, 0.98 * s + Math.sin(a) * 0.07 * s, 0.42 * s);
    rig.armIK(1, tv, new V3(1, -0.6, -0.4), new V3(0, -0.2, 1).normalize(), new V3(0, -1, 0));
    tv.set(-0.22 * s, 0.95 * s, 0.36 * s);
    rig.armIK(-1, tv, new V3(-1, -0.6, -0.4), new V3(0, -0.2, 1).normalize(), new V3(0, -1, 0));
    rig.look(new V3(0, -0.5, 1), 1);
    rig.mopHead = null;
    return;
  }
  const sweep = Math.sin(c.t * 2.2);
  stand(rig, c, { lean: 0.2, chestYaw: sweep * 0.22, stance: 1.3, sway: 0.3 });
  // the mop head rests on the floor in front and sweeps side to side;
  // both hands hold the handle, which leans back toward the body
  const head = new V3(sweep * 0.32 * s, 0.03, 0.62 * s);
  const top = new V3(0.06 * s + sweep * 0.08 * s, 1.18 * s, 0.2 * s);
  const dir = V3.sub(top, head, new V3()).normalize();
  rig.mopHead = head.clone(); rig.mopDir = dir.clone();
  tv.copy(head).addScaled(dir, 1.08 * s);
  rig.armIK(1, tv, new V3(1, -0.4, -0.5), dir.clone().scale(-1), new V3(-1, 0, 0));
  tv.copy(head).addScaled(dir, 0.72 * s);
  rig.armIK(-1, tv, new V3(-1, -0.5, -0.3), dir.clone().scale(-1), new V3(1, 0, 0));
  rig.look(new V3(sweep * 0.3, -0.9, 1), 1);
}

type BK = [t: number, y: number, z: number, x?: number];
const along = (k: number, keys: BK[]) => {
  let i = 0; while (i < keys.length - 2 && k > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], u = smooth((k - a[0]) / Math.max(1e-4, b[0] - a[0]));
  return [lerp(a[1], b[1], u), lerp(a[2], b[2], u), lerp(a[3] ?? 0, b[3] ?? 0, u)];
};
// Guide hand (on the climber's strand) and brake hand (never leaves the dead rope), measured from the hips.
const REST: { g: BK; b: BK } = { g: [0, 0.34, 0.27, -0.05], b: [0, -0.12, 0.13, 0.17] };
/** Lead: brake hand feeds rope up to the device, guide hand draws out an arm's length, both slide back. */
const PAY = {
  g: [[0, 0.34, 0.27, -0.05], [0.24, 0.13, 0.25, -0.03], [0.62, 0.6, 0.36, -0.04], [0.76, 0.56, 0.34, -0.05], [1, 0.34, 0.27, -0.05]] as BK[],
  b: [[0, -0.12, 0.13, 0.17], [0.24, -0.16, 0.12, 0.18], [0.62, 0.0, 0.23, 0.09], [0.74, 0.0, 0.23, 0.09], [1, -0.12, 0.13, 0.17]] as BK[],
};
/** Top rope: pull down, brake up and out, lock off, hand under, slide. */
const TAKE = {
  g: [[0, 0.34, 0.27, -0.05], [0.12, 0.52, 0.3, -0.04], [0.42, 0.18, 0.25, -0.03], [0.56, 0.16, 0.24, -0.02], [0.7, -0.06, 0.18, 0.1], [0.86, -0.06, 0.18, 0.1], [1, 0.34, 0.27, -0.05]] as BK[],
  b: [[0, -0.12, 0.13, 0.17], [0.12, -0.02, 0.22, 0.12], [0.42, 0.3, 0.37, 0.15], [0.56, -0.2, 0.1, 0.2], [0.72, -0.2, 0.1, 0.2], [0.86, -0.03, 0.2, 0.12], [1, -0.12, 0.13, 0.17]] as BK[],
};

/** Belaying. Hands only work the rope when the climber gives them a reason to; otherwise they hold and watch. */
export function poseBelay(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY, pull = c.jolt, lock = c.lock, u = c.feed, on = c.feeding;
  const low = c.belay === 'lower';
  // braced and sitting back when the rope is loaded, a step in when paying out for a clip
  stand(rig, c, { stance: 1.15 + lock * 0.35, lean: -0.05 - pull * 0.12 - lock * 0.07 + c.lean * 0.1, sway: 0.55 * (1 - lock), chestYaw: -0.1, crouch: (0.012 + lock * 0.045) * s - pull * 0.02 });
  const k = c.belay === 'take' ? TAKE : PAY;
  const mix = (a: number[], t: number[], w: number) => a.map((v, i) => lerp(v, t[i], w));
  let g = mix([REST.g[1], REST.g[2], REST.g[3]!], along(u, k.g), low ? 0 : on), b = mix([REST.b[1], REST.b[2], REST.b[3]!], along(u, k.b), low ? 0 : on);
  g = mix(g, [0.42 + pull * 0.16, 0.28, -0.05], Math.max(lock, pull)); b = mix(b, [-0.21, 0.05, 0.21], Math.max(lock, pull));
  if (low) {
    // one hand on the device, the brake hand letting rope creep through in small shifts
    const r = (c.time * 0.55 + c.seed) % 1, creep = r < 0.72 ? r / 0.72 : 1 - (r - 0.72) / 0.28;
    g = [0.07, 0.235, -0.045]; b = [-0.2 + smooth(creep) * 0.12, 0.08 + smooth(creep) * 0.07, 0.2 - smooth(creep) * 0.05];
  }
  const breathe = noise1(c.time * 0.5, c.seed) * 0.008;
  const py = rig.pelvisPos.y, px = rig.pelvisPos.x;
  tv.set(px + g[2] * s, py + (g[0] + breathe) * s, g[1] * s);
  const reach = clamp((g[0] - 0.3) * 2, -0.4, 1);
  rig.armIK(-1, tv, new V3(-1, -0.7, -0.35), new V3(0.35, 0.55 + reach * 0.35, 0.6 - reach * 0.3).normalize(), new V3(0.75, -0.1, -0.35).normalize());
  tv.set(px + b[2] * s, py + (b[0] + breathe) * s, b[1] * s);
  rig.armIK(1, tv, new V3(1, -0.2, -0.75), new V3(-0.35, -0.45 + (b[0] + 0.12) * 1.8, 0.75).normalize(), new V3(-0.8, -0.35, 0).normalize());
  if (c.look) rig.look(V3.sub(c.look, rig.joint(B.head), new V3()), 1); else rig.look(new V3(0, 0.9, 0.7), 1);
}

export function poseInstruct(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY;
  const cyc = (c.t + c.seed) % 9;
  stand(rig, c, { sway: 1 });
  if (cyc < 3) {
    // point at the wall
    tv.set(0.35 * s, rig.restPelvis.y + 0.72 * s, 0.45 * s);
    rig.armIK(1, tv, new V3(1, -0.5, -0.3), new V3(0.5, 0.5, 0.7).normalize(), new V3(0, -1, 0));
    armFK(rig, -1, -0.1, 0.1, 0.3);
    rig.look(new V3(0.5, 0.45, 1), 1);
  } else if (cyc < 6) {
    // demonstrate a reach / hand shape
    const k = Math.sin((cyc - 3) * 1.5);
    tv.set(-0.15 * s, rig.restPelvis.y + (0.55 + k * 0.25) * s, 0.25 * s);
    rig.armIK(-1, tv, new V3(-1, -0.4, -0.2), new V3(0, 1, 0.3).normalize(), new V3(0, 0, 1));
    tv.set(0.15 * s, rig.restPelvis.y + (0.3 + k * 0.1) * s, 0.25 * s);
    rig.armIK(1, tv, new V3(1, -0.4, -0.2), new V3(0, 0.5, 1).normalize(), new V3(-0.5, 0.5, 0).normalize());
    lookAt(rig, c, 1);
  } else {
    poseTalkArms(rig, c);
    lookAt(rig, c, 1);
  }
}

function poseTalkArms(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY;
  const n = c.seed * 4.7;
  for (const side of [-1, 1]) {
    const g = noise1(c.time * 1.4, n + side);
    tv.set(side * (0.18 + g * 0.06) * s, rig.restPelvis.y + (0.2 + g * 0.1) * s, 0.22 * s);
    rig.armIK(side, tv, new V3(side, -0.6, -0.5), new V3(side * 0.3, 0.3, 1).normalize(), new V3(-side * 0.4, 0.6, 0).normalize());
  }
}

export function poseCheer(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY;
  const cyc = c.variant === 1 ? (c.t * 0.9 + c.seed) % 3.4 : (c.t * 1.3 + c.seed) % 10;
  const hop = c.variant === 1 && c.seed % 3 > 1.4 ? Math.max(0, Math.sin(c.t * 8.5)) * 0.035 * s : 0;
  stand(rig, c, { sway: 0.8, crouch: -hop });
  if (cyc < 2.5) {
    // clapping
    const clap = Math.abs(Math.sin(c.t * 9)) * 0.06 * s;
    for (const side of [-1, 1]) {
      tv.set(side * (0.015 * s + clap), rig.restPelvis.y + 0.42 * s, 0.3 * s);
      rig.armIK(side, tv, new V3(side, -0.6, -0.2), new V3(0, 1, 0.3).normalize(), new V3(-side, 0, 0));
    }
  } else if (cyc < 3.4) {
    for (const side of [-1, 1]) {
      tv.set(side * 0.28 * s, rig.restPelvis.y + 1.05 * s, 0.1 * s);
      rig.armIK(side, tv, new V3(side, 0, -0.3), new V3(side * 0.2, 1, 0).normalize(), new V3(0, 0, 1));
    }
  } else poseIdleArmsCrossed(rig, c);
  lookAt(rig, c, 1);
}

function poseIdleArmsCrossed(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY;
  if (c.seed % 2 > 1) { relaxedArms(rig, c); return; }
  for (const side of [-1, 1]) {
    tv.set(-side * 0.1 * s, rig.restPelvis.y + 0.33 * s + side * 0.015, 0.18 * s);
    rig.armIK(side, tv, new V3(side, -0.5, 0.2), new V3(-side, 0.1, 0).normalize(), new V3(0, 0, -1));
  }
}

export function poseHarness(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY;
  const k = clamp(c.t / 6, 0, 1);
  const bend = k < 0.55 ? 0.7 : lerp(0.7, 0.05, (k - 0.55) / 0.45);
  stand(rig, c, { lean: bend * 0.8, crouch: bend * 0.12 * s, stance: 1.2, sway: 0.2 });
  const y = lerp(0.25, rig.restPelvis.y + 0.02, smooth(k));
  for (const side of [-1, 1]) {
    tv.set(side * 0.16 * s, y * (k < 0.55 ? 1 : 1) + Math.sin(c.t * 6 + side) * 0.02, 0.12 * s);
    rig.armIK(side, tv, new V3(side, 0, -0.6), new V3(0, 1, 0.2).normalize(), new V3(-side, 0, 0));
  }
  rig.look(new V3(0, -0.9, 0.5), 1);
}

export function poseBrowse(rig: Rig, c: PoseCtx) {
  stand(rig, c, { sway: 0.7, lean: 0.05 });
  const s = rig.layout.scaleY;
  const cyc = (c.t + c.seed) % 7;
  if (cyc < 3.5) {
    tv.set(0.1 * s, rig.restPelvis.y + 0.35 * s, 0.4 * s);
    rig.armIK(1, tv, new V3(1, -0.6, -0.4), new V3(0, 0.3, 1).normalize(), new V3(-1, 0, 0));
    armFK(rig, -1, -0.05, 0.08, 0.2);
  } else relaxedArms(rig, c);
  rig.look(new V3(Math.sin(c.t * 0.4) * 0.5, -0.25, 1), 1);
}

export function poseInspect(rig: Rig, c: PoseCtx) {
  stand(rig, c, { lean: 0.1, sway: 0.4 });
  const s = rig.layout.scaleY;
  tv.set(0.1 * s, rig.restPelvis.y + 0.3 * s, 0.25 * s);
  rig.armIK(1, tv, new V3(1, -0.6, -0.4), new V3(-0.2, 0.7, 0.4).normalize(), new V3(-0.4, 0.5, -0.4).normalize());
  const g = noise1(c.time * 0.7, c.seed);
  tv.set((0.3 + g * 0.1) * s, rig.restPelvis.y + (0.6 + g * 0.2) * s, 0.4 * s);
  rig.armIK(-1, tv, new V3(-1, -0.5, -0.3), new V3(0.2, 0.6, 0.8).normalize(), new V3(0, 0, -1));
  rig.look(new V3(g * 0.4, 0.4, 1), 1);
}

export function poseRecover(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY;
  const pel = new V3(0, c.seatH + 0.12 * s, -0.12 * s);
  rig.torso(pel, new V3(0, 1, -0.6).normalize(), new V3(0, 0.5, 1).normalize(), new V3(0, 1, -0.55).normalize(), new V3(0, 0.6, 1).normalize());
  for (const side of [-1, 1]) {
    tv.set(side * 0.12 * s, c.seatH + 0.12, 0.75 * s);
    rig.legIK(side, tv, new V3(side * 0.1, 1, 0.2), new V3(0, 0.5, 0.6).normalize());
    tv.set(side * 0.22 * s, c.seatH + 0.15 * s, 0.0);
    rig.armIK(side, tv, new V3(side, 0, -0.5), new V3(0, -0.3, 1).normalize(), new V3(0, -1, 0));
  }
  rig.look(new V3(0, 0.5, 1), 0.6);
}
void tv2; void qb;
