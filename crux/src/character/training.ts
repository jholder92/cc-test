// Off-the-wall training: hangboard sets, pull-ups on a bar or rings, and free
// weights. Hands stay fixed to the real edge or bar while the body moves under
// them, and every mount and dismount is eased, so nothing snaps between reps.
import { V3, clamp, lerp, smooth, smoother, noise1 } from '../util/math';
import { B } from './skeletonDef';
import type { Rig } from './rig';
import { relaxedArms, sitBase, stand, armFK, type PoseCtx } from './poses';

const tv = new V3();
const shoulderUp = (rig: Rig) => rig.layout.joints[B.armL].y - rig.layout.joints[B.pelvis].y;

/** Where a hand is now (standing, arms loose), moved part of the way to a fixed grip. */
function handTo(rig: Rig, side: number, grip: V3, k: number, fingers: V3, palm: V3, pole: V3, lift = 0) {
  if (k <= 0.001) return;
  const from = rig.wp[side < 0 ? B.handL : B.handR];
  tv.copy(from).lerp(grip, k);
  // swing the arm out in front rather than straight up through the body
  tv.z += Math.sin(Math.PI * k) * 0.3; tv.x += side * Math.sin(Math.PI * k) * 0.07;
  const f = new V3(0, -1, 0.15).lerp(fingers, smooth(k * 1.3)).normalize();
  rig.armIK(side, tv, pole, f, palm, lift * k);
}

interface Hang {
  /** 0 = standing, 1 = full weight on the hands */ load: number;
  /** 0 = arms down, 1 = hands on the grip */ reach: number;
  /** 0 = arms straight, 1 = chin over the bar */ pull: number;
  /** 0 = legs hanging back, 1 = held out in front */ legs: number;
  gripY: number; gripZ: number; half: number; rings?: boolean;
}

function hangBody(rig: Rig, c: PoseCtx, h: Hang) {
  const s = rig.layout.scaleY, up = shoulderUp(rig), arm = (rig.armLen + rig.foreLen) * 0.992;
  stand(rig, c, { sway: 0.5 * (1 - h.load), stance: 1 });
  relaxedArms(rig, c);
  const sp = rig.pelvisPos.clone();
  const swing = Math.sin(c.time * 1.9 + c.seed) * 0.014 * h.load, twist = noise1(c.time * 0.5, c.seed + 4) * 0.05 * h.load;
  const drop = Math.sqrt(Math.max(0.04, arm * arm - Math.max(0, h.half - 0.17 * s) ** 2));
  const low = h.gripY - drop - up, high = h.gripY - 0.13 * s - up;
  // up on the toes as the hands go on, then the weight goes through the arms
  const tip = smooth(h.reach) * (1 - h.load) * 0.035 * s;
  const y = lerp(sp.y + tip, lerp(low, high, h.pull), h.load);
  const z = lerp(sp.z, h.gripZ - 0.05 * s - 0.17 * s * h.pull - 0.06 * s * h.legs, h.load) + swing;
  const lean = 0.07 * h.load - 0.24 * h.pull * h.load - 0.14 * h.legs * h.load;
  rig.torso(new V3(sp.x * (1 - h.load), y, z), new V3(0, 1, lean * 0.5 - 0.02).normalize(), new V3(twist, 0, 1).normalize(), new V3(0, 1, lean).normalize(), new V3(twist * 0.6, 0.1 * h.pull, 1).normalize());
  const ankle = 0.085 * s, thigh = rig.thighLen, shin = rig.shinLen;
  for (const side of [-1, 1]) {
    // on the floor
    const fx = side * 0.1 * s, floor = new V3(fx, ankle + tip * 1.25, sp.z + 0.02 * s);
    // knees soft, shins behind, one ankle crossed over the other
    const back = new V3(side * 0.045 * s, y - thigh * 0.93 - shin * 0.42 - (side > 0 ? 0.035 : 0) * s, z - shin * 0.82 - (side > 0 ? 0.03 : 0) * s - swing * 2);
    // or tucked and held out in front
    const front = new V3(side * 0.07 * s, y - 0.16 * s + Math.sin(c.time * 13) * 0.004, z + (thigh + shin) * 0.8);
    const air = back.lerp(front, h.legs), lift = smooth(h.load * 1.1);
    const p = floor.lerp(air, lift);
    if (p.y < ankle && h.load < 0.4) p.y = ankle;
    rig.legIK(side, p, new V3(side * 0.12, h.legs * 0.4, 1).normalize(), new V3(0, lerp(-0.15, h.legs > 0.5 ? 0.4 : -0.85, lift), lerp(1, h.legs > 0.5 ? 0.8 : -0.25, lift)).normalize());
  }
  for (const side of [-1, 1]) {
    tv.set(0, 0, 0);
    const g = new V3(side * h.half, h.gripY, h.gripZ);
    const pole = new V3(side * lerp(0.75, 1, h.pull), -0.55, lerp(-0.35, 0.25, h.pull));
    handTo(rig, side, g, smoother(h.reach), h.rings ? new V3(-side * 0.15, 0.95, 0.35).normalize() : new V3(0, 0.95, 0.32).normalize(), h.rings ? new V3(-side, 0, 0) : new V3(0, 0, 1), pole, 0.55 * h.load * (1 - h.pull * 0.7));
  }
}

/** Shaking out between sets: one arm at a time, then a look at the forearms. */
function shakeOut(rig: Rig, c: PoseCtx, t: number) {
  stand(rig, c, { sway: 0.8, chestYaw: Math.sin(t * 0.8) * 0.06 });
  relaxedArms(rig, c);
  const on = smooth(t / 0.4), a = Math.floor(t / 1.6) % 2 ? 1 : -1, u = (t / 1.6) % 1, amp = Math.sin(Math.PI * u) * on;
  armFK(rig, a, -0.12 - 0.22 * amp + Math.sin(c.time * 21) * 0.13 * amp, 0.16 + 0.2 * amp, 0.35 * amp + 0.12 + Math.cos(c.time * 21) * 0.16 * amp);
  rig.look(new V3(a * 0.35, -0.55 * amp - 0.05, 1), 1);
}

/** Hangboard. variant 0: repeaters · 1: hangs with the legs held out · 2: having a go · 3: pull-ups on the jugs */
export function poseHangboard(rig: Rig, c: PoseCtx) {
  const v = c.variant % 4, on = v === 2 ? 2.6 : v === 3 ? 7.4 : 6.6, rest = v === 2 ? 5 : 3.6, T = 1.7 + on + 0.7 + rest;
  const t = (c.t + 0.01) % T, up = 1.0, loadT = 0.7;
  const s = rig.layout.scaleY;
  const reach = t < up ? t / up : t < up + loadT + on + 0.35 ? 1 : 1 - clamp((t - up - loadT - on - 0.35) / 0.95, 0, 1);
  const load = smoother((t - up) / loadT) * (1 - smoother((t - up - loadT - on) / 0.5));
  if (reach <= 0) { shakeOut(rig, c, t - (up + loadT + on + 1.3)); return; }
  const ht = clamp(t - up - loadT, 0, on);
  const pull = v === 3 ? repCurve(ht, on, 3) : v === 2 ? 0.1 * Math.max(0, Math.sin(ht * 4)) : 0.035 * smooth(ht / 1.2);
  const tired = smooth((ht - on * 0.6) / (on * 0.4));
  // the edges are deeper on the outside of the board
  hangBody(rig, c, { load, reach, pull, legs: v === 1 ? smooth(ht / 1.1) * (1 - 0.35 * tired) : 0, gripY: v === 3 || v === 2 ? 2.285 : 2.13, gripZ: 0.222, half: (v === 1 ? 0.2 : 0.25) * s ** 0.5 });
  shiver(rig, tired * load * (v === 2 ? 1 : 0.7), c.time);
  rig.look(new V3(0, lerp(0.75, 0.12 + pull * 0.2, load), 1), 1);
}

/** n smooth pull-ups in `len` seconds, the last one slower to come */
function repCurve(t: number, len: number, n: number) {
  const each = len / (n + 0.25), i = Math.min(n - 1, Math.floor(t / each)), last = i === n - 1;
  const u = clamp((t - i * each) / (each * (last ? 1.2 : 1)), 0, 1), rise = last ? 0.52 : 0.4;
  return u < rise ? smoother(u / rise) * (last ? 0.96 : 1) : u < rise + 0.1 ? (last ? 0.96 : 1) : 1 - smooth((u - rise - 0.1) / (0.86 - rise));
}
function shiver(rig: Rig, k: number, time: number) {
  if (k < 0.05) return;
  const a = rig.local[B.chest]; void a; rig.pelvisPos.x += Math.sin(time * 47) * 0.0018 * k;
}

/** Pull-up rig. variant 0: the bar · 1: gymnastic rings */
export function posePullUp(rig: Rig, c: PoseCtx) {
  const rings = c.variant % 2 === 1, on = 11.5, T = 1.7 + on + 0.7 + 5.5, t = (c.t + 0.01) % T, up = 1, loadT = 0.6;
  const reach = t < up ? t / up : t < up + loadT + on + 0.3 ? 1 : 1 - clamp((t - up - loadT - on - 0.3) / 0.95, 0, 1);
  const load = smoother((t - up) / loadT) * (1 - smoother((t - up - loadT - on) / 0.45));
  if (reach <= 0) { shakeOut(rig, c, t - (up + loadT + on + 1.25)); return; }
  const ht = clamp(t - up - loadT, 0, on), pull = repCurve(ht, on, 5);
  hangBody(rig, c, { load, reach, pull, legs: rings ? 0.55 * smooth(ht / 0.9) : 0, gripY: rings ? 2.075 : 2.282, gripZ: 0.045, half: rings ? 0.235 : 0.27, rings });
  rig.look(new V3(0, lerp(0.8, 0.35 - pull * 0.25, load), 1), 1);
}

/** Free weights. variant 0: kettlebell swings · 1: goblet squats · 2: seated dumbbell press */
export function poseWeights(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY, v = c.variant % 3, T = 17, t = c.t % T, set = clamp(Math.min(t / 0.8, (12.6 - t) / 0.8), 0, 1);
  if (v === 2) {
    sitBase(rig, c, -0.02);
    // astride the bench, a foot planted either side
    for (const side of [-1, 1]) rig.legIK(side, new V3(side * 0.31 * s, 0.085 * s, rig.pelvisPos.z + 0.2 * s), new V3(side * 0.95, 0.75, 0.75).normalize(), new V3(side * 0.4, 0, 1).normalize());
    const u = (t % 2.5) / 2.5, k = set * (u < 0.38 ? smoother(u / 0.38) : u < 0.48 ? 1 : 1 - smooth((u - 0.48) / 0.46));
    const py = rig.pelvisPos.y, up = shoulderUp(rig);
    for (const side of [-1, 1]) {
      // rest on the thighs between sets, up to the shoulders, then overhead
      const lap = new V3(side * 0.17 * s, py + 0.17 * s, 0.3 * s), rack = new V3(side * 0.3 * s, py + up + 0.05 * s, 0.1 * s), top = new V3(side * 0.17 * s, py + up + 0.47 * s, 0.05 * s);
      const p = lap.lerp(rack, smooth(set)).lerp(top, k);
      rig.armIK(side, p, new V3(side, -0.75, 0.2 - 0.3 * k).normalize(), new V3(-side * lerp(0.9, 0.15, set), lerp(0.1, 0.97, set), 0.2).normalize(), new V3(0, lerp(-1, 0, set), 1).normalize());
    }
    rig.look(new V3(0, 0.08 + 0.12 * k, 1), 1);
    return;
  }
  if (v === 1) {
    const u = (t % 3) / 3, k = set * (u < 0.42 ? smooth(u / 0.42) : u < 0.52 ? 1 : 1 - smoother((u - 0.52) / 0.42));
    stand(rig, c, { crouch: 0.42 * s * k, lean: 0.34 * k, stance: 1.9, sway: 0.1 });
    const y = rig.pelvisPos.y + shoulderUp(rig) - (0.12 + 0.05 * k) * s;
    for (const side of [-1, 1]) rig.armIK(side, new V3(side * 0.06 * s, y, (0.26 + 0.16 * k) * s), new V3(side * 0.7, -0.9, 0).normalize(), new V3(-side * 0.25, 0.8, 0.5).normalize(), new V3(-side, 0, 0));
    rig.look(new V3(0, 0.1, 1), 1);
    return;
  }
  // swings: hinge at the hips, then snap up; the bell lags on the end of the arms
  const w = t * 3.3, k = (1 - Math.cos(w)) / 2 * set, hinge = (1 - k) * set;
  stand(rig, c, { crouch: hinge * 0.13 * s, lean: hinge * 0.78 - 0.05 * k, stance: 1.75, sway: 0.08 });
  const sh = new V3(0, 0, 0); for (const side of [-1, 1]) sh.add(rig.wp[side < 0 ? B.armL : B.armR]); sh.scale(0.5);
  const a = lerp(-0.5, 1.42, k) * set, r = (rig.armLen + rig.foreLen) * 0.95;
  for (const side of [-1, 1]) {
    const p = new V3(side * 0.035 * s, sh.y - Math.cos(a) * r, sh.z + Math.sin(a) * r);
    if (set < 1) p.lerp(new V3(side * 0.05 * s, sh.y - r * 0.97, 0.12 * s), 1 - set);
    rig.armIK(side, p, new V3(side, -0.3, -0.5).normalize(), new V3(-side * 0.1, -Math.cos(a), Math.sin(a)).normalize(), new V3(0, Math.sin(a), Math.cos(a)).scale(-1).normalize());
  }
  rig.look(new V3(0, -0.45 * hinge, 1), 1);
}
