// Jobs done with both hands at something solid. Furniture doesn't grow with the person, so the places hands go are
// measured in metres from where they stand: x to their right, y up from the floor, z ahead.
import { V3, clamp, lerp, noise1, smooth } from '../util/math';
import type { Rig } from './rig';
import { lookAt, stand, type PoseCtx } from './poses';

type At = [x: number, y: number, z: number];
const t1 = new V3(), DOWN = new V3(0, -1, -0.2).normalize();
function put(rig: Rig, side: number, p: At, fingers: V3, palm: V3, pole?: V3) { t1.set(...p); rig.armIK(side, t1, pole ?? new V3(side * 0.9, -0.8, -0.4), fingers.normalize(), palm.normalize()); }
/** Glide through a list of places, resting at each: [when, left hand, right hand, how far they lean over sideways]. */
function between(t: number, keys: [number, At, At, number][], len: number) {
  let i = keys.length - 1; while (i > 0 && t < keys[i][0]) i--;
  const a = keys[(i + keys.length - 1) % keys.length], b = keys[i], u = smooth((t - b[0]) / 0.55), mix = (p: At, q: At) => p.map((v, k) => lerp(v, q[k], u) + (k === 1 ? Math.sin(Math.PI * clamp(u, 0, 1)) * 0.035 : 0)) as At;
  void len; return { i, u, l: mix(a[1], b[1]), r: mix(a[2], b[2]), side: lerp(a[3], b[3], u), since: t - b[0] };
}

const COFFEE = 11;
const SHIFT: [number, At, At, number][] = [
  [0, [-0.07, 1.2, 0.33], [0.05, 1.23, 0.33], 0],            // tamp the grounds
  [2.4, [-0.2, 1.142, 0.33], [0.3, 1.335, 0.34], 0.02],      // lock the handle into the machine
  [4.6, [-0.52, 1.26, 0.36], [-0.41, 1.25, 0.36], -0.17],    // steam the milk
  [7.8, [-0.08, 1.27, 0.32], [0.09, 1.31, 0.33], 0],         // pour it
];
/** Which part of making a coffee this is, 0 to 3. */
export const coffeeStep = (t: number) => { const q = t % COFFEE; return q < 2.4 ? 0 : q < 4.6 ? 1 : q < 7.8 ? 2 : 3; };
export function poseCoffee(rig: Rig, c: PoseCtx) {
  const q = between(c.t % COFFEE, SHIFT, COFFEE), w = clamp((q.since - 0.5) / 0.3, 0, 1);
  if (q.i === 0) { const press = Math.max(0, Math.sin(q.since * 4.2)) * 0.03 * w; q.r[1] -= press; q.l[1] -= press * 0.3; }
  if (q.i === 1) { const turn = smooth((q.since - 0.7) / 0.6); q.r[0] += turn * 0.05; }
  if (q.i === 2) for (const h of [q.l, q.r]) { h[0] += Math.cos(c.t * 3.4) * 0.008 * w; h[1] += Math.sin(c.t * 3.4) * 0.01 * w; }
  if (q.i === 3) { q.r[1] += 0.03 * w + Math.sin(q.since * 2.2) * 0.012 * w; q.r[0] += Math.sin(q.since * 5) * 0.012 * w; }
  stand(rig, c, { lean: 0.1, sway: 0.25, side: q.side, yaw: q.side * 0.9 });
  put(rig, -1, q.l, new V3(0.35, -0.12, 1), q.i === 1 ? DOWN.clone() : new V3(1, -0.2, 0));
  put(rig, 1, q.r, new V3(-0.3, q.i === 0 ? -0.6 : -0.1, 1), q.i === 1 ? new V3(-0.3, -1, 0) : new V3(-1, -0.2, 0));
  lookAt(rig, c, q.i === 3 && q.since > 2 ? 0.9 : 0.25, new V3((q.l[0] + q.r[0]) * 1.1, -0.42, 1));
}

/** Hands under the tap, working up a lather. */
export function poseWash(rig: Rig, c: PoseCtx) {
  const on = smooth(c.t / 0.5), a = c.t * 5.2; stand(rig, c, { lean: 0.26 * on, sway: 0.15 });
  for (const s of [-1, 1]) put(rig, s, [s * (0.055 + 0.012 * Math.sin(a)), 1.075 + s * 0.012 * Math.cos(a), lerp(0.3, 0.44, on) + s * 0.028 * Math.sin(a)], new V3(-s * 0.35, -0.25, 1), new V3(-s, 0.1, 0));
  rig.look(new V3(0, -0.62, 1), 1);
}

export const FILL = 2.9;
/** Hold a bottle under the filler until it's full, then a good drink from it. */
export function poseFill(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY, up = smooth((c.t - FILL) / 0.8), sip = smooth((c.t - FILL - 0.6) / 0.6), on = smooth(c.t / 0.5), mouth = rig.restPelvis.y + 0.565 * s;
  stand(rig, c, { lean: 0.14 * on * (1 - up), sway: 0.3 });
  put(rig, 1, [lerp(0.055, 0.05, up), lerp(1.16, mouth, up), lerp(lerp(0.25, 0.32, on), 0.17 * s, up)], new V3(-0.35 - 0.2 * sip, 0.15 + 0.7 * sip, 1 - 0.4 * sip), new V3(-1, 0, 0));
  // the other hand on the button, then down by the side
  if (up < 0.98) put(rig, -1, [lerp(-0.14, -0.2, up), lerp(1.02, 0.86, up), lerp(0.27, 0.08, up)], new V3(0.2, lerp(-0.1, -1, up), 1 - 0.8 * up), new V3(1, -0.2, 0)); else put(rig, -1, [-0.2, 0.86, 0.08], new V3(0.2, -1, 0.2), new V3(1, -0.2, 0));
  rig.look(new V3(0, lerp(-0.32, 0.32, sip), 1), 1);
}

/** Left hand on the stick, right hand on the buttons, and a bit too into it. */
export function poseArcade(rig: Rig, c: PoseCtx) {
  const n = c.seed, j = (k: number, f = 1.7) => Math.tanh(noise1(c.time * f, n + k) * 6), lx = j(1), lz = j(4), tap = Math.max(0, Math.sin(c.time * 13)) * (noise1(c.time * 0.8, n + 8) > -0.2 ? 1 : 0.2);
  stand(rig, c, { lean: 0.1 + 0.03 * noise1(c.time * 0.5, n), sway: 0.3, side: lx * 0.012 });
  put(rig, -1, [-0.17 + lx * 0.014, 1.13, 0.27 + lz * 0.012], new V3(0.15 + lx * 0.1, -0.35, 1), DOWN.clone());
  put(rig, 1, [0.1 + 0.05 * (0.5 + 0.5 * j(6, 0.9)), 1.085 + 0.014 * tap, 0.25], new V3(-0.1, -0.25, 1), DOWN.clone());
  rig.look(new V3(lx * 0.08, -0.12, 1), 1);
}

/** Table football: a hand on each rod, sliding and flicking. */
export function poseTable(rig: Rig, c: PoseCtx) {
  const n = c.seed, go = (k: number) => noise1(c.time * 1.5, n + k), flick = (k: number) => Math.max(0, noise1(c.time * 1.1, n + k) * 3 - 0.9);
  stand(rig, c, { lean: 0.2 + 0.04 * go(0), stance: 1.35, sway: 0.2, side: 0.05 + 0.02 * go(1) });
  for (const s of [-1, 1]) { const f = Math.min(1, flick(5 + s)); put(rig, s, [s < 0 ? -0.084 : 0.252, 0.985 + 0.012 * f, 0.29 + 0.03 * go(2 + s)], new V3(-s * 0.2, -0.45 + 0.9 * f, 1), new V3(-s * 0.2, -1, 0)); }
  rig.look(new V3(0.3 * go(9), -0.5, 1), 1);
}
