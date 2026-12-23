// Playing live: singing, guitars, drums, backing dancers, a crowd on its feet, and one
// very large suit. Everything is counted in beats, so a band keeps time with itself.
import { Q, V3, clamp, lerp, noise1, smooth } from '../util/math';
import { B } from './skeletonDef';
import type { Rig } from './rig';
import { fwdYaw, lookAt, sitBase, type PoseCtx } from './poses';
import { track } from './rituals';

const tv = new V3(), up = new V3(), TAU = Math.PI * 2;
const n3 = (x: number, y: number, z: number) => new V3(x, y, z).normalize();
/** 0 to 1 and back within a beat, sharp on the way down */
const bob = (b: number) => Math.pow(0.5 + 0.5 * Math.cos(b * TAU), 1.4);
/** which of n steps we're on, easing across at the start of each */
const step = (b: number, n: number, quick = 0.35) => { const i = Math.floor(b), k = smooth((b - i) / quick); return { i: ((i % n) + n) % n, was: (((i - 1) % n) + n) % n, k }; };

interface Foot { x?: number; y?: number; z?: number; out?: number; knee?: number }
/** Hips, chest and feet, all in body-sized metres. */
function body(rig: Rig, o: { x?: number; z?: number; crouch?: number; yaw?: number; chest?: number; lean?: number; tilt?: number; hip?: number; l?: Foot; r?: Foot }) {
  const s = rig.layout.scaleY, yaw = o.yaw ?? 0;
  rig.torso(tv.set((o.x ?? 0) * s, rig.restPelvis.y - (0.02 + (o.crouch ?? 0)) * s, (o.z ?? 0) * s).clone(), n3(o.hip ?? 0, 1, (o.lean ?? 0) * 0.35), fwdYaw(yaw), n3(o.tilt ?? 0, 1, 0.03 + (o.lean ?? 0)), fwdYaw(yaw + (o.chest ?? 0)));
  for (const side of [-1, 1]) {
    const f = (side < 0 ? o.l : o.r) ?? {}, y = f.y ?? 0;
    tv.set((side * 0.13 + (f.x ?? 0)) * s, (0.085 + y) * s, ((f.z ?? 0) + (side < 0 ? 0.02 : -0.02)) * s);
    rig.legIK(side, tv, new V3(side * (0.2 + (f.knee ?? 0)), 0, 1), n3(side * 0.22 + (f.out ?? 0), -0.14 - y * 1.6, 1));
  }
}
/** A hand at a point measured from the hips. */
function hand(rig: Rig, side: number, x: number, y: number, z: number, fingers: V3, palm: V3, pole = new V3(side, -0.7, -0.45)) {
  const s = rig.layout.scaleY; rig.armIK(side, tv.set(x * s, rig.restPelvis.y + y * s, z * s), pole, fingers, palm);
}
const UP = (x = 0) => n3(x, 1, 0.1), IN = (side: number) => new V3(-side, 0.1, 0);
const MIC_F = n3(-0.85, 0.2, 0.3), MIC_P = n3(-0.2, 0.2, -1), MIC_POLE = new V3(1, -1.1, 0.1);
/** microphone hand: fixed to the face, wherever the body has got to */
function toMouth(rig: Rig, dx = 0) { const s = rig.layout.scaleY, h = rig.joint(B.head); tv.set(h.x + (0.075 + dx) * s, h.y - 0.075 * s, h.z + 0.2 * s); rig.armIK(1, tv, MIC_POLE, MIC_F, MIC_P); }

/** Singing with the microphone in one hand: stepping side to side, working the room. */
export function poseSing(rig: Rig, c: PoseCtx) {
  const b = c.beat, big = noise1(b * 0.12, c.seed) > 0.05, x = Math.sin(b * Math.PI * 0.5) * 0.05, hop = bob(b), g = step(b / 4, 4, 0.14);
  body(rig, { x, crouch: 0.018 + hop * 0.02, yaw: Math.sin(b * 0.2) * 0.35, chest: Math.sin(b * Math.PI * 0.5) * 0.14, tilt: -x * 1.1, hip: x * 1.6, lean: 0.02 + 0.05 * noise1(b * 0.2, 4),
    l: { y: Math.max(0, x) * 0.5, z: 0.03 }, r: { y: Math.max(0, -x) * 0.5 } });
  toMouth(rig);
  // the free arm: out to the crowd, up on a big note, on the hip, over the heart
  const A: [number, number, number][] = [[-0.42, 0.34, 0.34], [-0.3, 0.86, 0.12], [-0.27, 0.07, 0.05], [-0.07, 0.31, 0.2]], p = A[g.was], q = A[g.i], m = big ? 1 : 0.8;
  const pt = track(g.k, [[0, p[0] * m, p[1], p[2]], [1, q[0] * m, q[1], q[2]]]), pop = hop * 0.02;
  const high = clamp((pt.y - 0.3) * 2, 0, 1), low = clamp((0.2 - pt.y) * 6, 0, 1);
  hand(rig, -1, pt.x, pt.y - pop, pt.z, low > 0.5 ? n3(0.6, -0.6, 0.5) : n3(-0.5 + high * 0.4, 0.2 + high * 0.9, 0.7 - high * 0.5), low > 0.5 ? n3(1, 0.1, 0) : n3(0.4, 0.7 - high, 0.3 + high * 0.6), new V3(-1, -0.7 + low * 0.6, -0.4));
  lookAt(rig, c, 0.85, new V3(Math.sin(b * 0.17) * 0.5, 0.06 + (big ? 0.08 : 0), 1));
}

// ---------- guitars: where one hangs, on the front of the chest or slung on the back
export const SLUNG = { pos: new V3(0.075, -0.215, 0.185), rot: new Q().setEuler(0.1, -0.08, 1.32), back: new V3(0.02, -0.12, -0.215), backRot: new Q().setEuler(-0.08, Math.PI, 0.55) };
const gq = new Q(), gp = new V3();
/** A point on the guitar: along the neck from the middle of the body, across it, and in front of the strings. */
function onGuitar(rig: Rig, along: number, across: number, front: number) {
  const s = rig.layout.scaleY; gq.mulQ(rig.wr[B.chest], SLUNG.rot);
  gp.copy(SLUNG.pos).scale(s).applyQ(rig.wr[B.chest]).add(rig.wp[B.chest]);
  return new V3(across, along, front).scale(s).applyQ(gq).add(gp);
}
const dirG = (x: number, y: number, z: number) => new V3(x, y, z).applyQ(gq).normalize();
function strum(rig: Rig, c: PoseCtx, bass: boolean) {
  const b = c.beat, hit = Math.cos(b * TAU * 2), ch = step(b / 4 + c.seed * 0.1, 4, 0.05), at = [0.36, 0.44, 0.3, 0.4], neck = lerp(at[ch.was], at[ch.i], ch.k) * (bass ? 1.22 : 1), wig = Math.sin(b * 9) * 0.003;
  // fretting hand wraps the neck from underneath, fingers coming round onto the strings
  const f = onGuitar(rig, neck + wig, -0.052, -0.012); rig.armIK(-1, f, new V3(-0.7, -1, 0.1), dirG(0.75, 0.1, 0.66), dirG(0.6, 0, -0.8).scale(-1));
  const p = onGuitar(rig, 0.02, 0.07 + (bass ? hit * 0.008 : hit * 0.045), 0.05); rig.armIK(1, p, new V3(1, 0.15, -0.55), dirG(-0.75, 0.55, -0.22), dirG(-0.1, 0.1, -1));
}
/** Guitar and bass players: feet planted wide, nodding along, leaning into it every so often. */
export function poseGuitar(rig: Rig, c: PoseCtx) {
  const b = c.beat, bass = c.variant % 2 === 1, atMic = c.variant >= 2, hop = bob(b), n = c.seed * 3, lean = atMic ? 0.05 : smooth(clamp(noise1(b * 0.06, n) * 3, 0, 1)) * -0.16 + 0.05;
  const jump = c.variant % 4 === 0 && !atMic && noise1(b * 0.05, n + 5) > 0.12 ? Math.max(0, Math.sin(b * Math.PI)) * 0.05 : 0;
  body(rig, { x: Math.sin(b * Math.PI * 0.5) * 0.03, crouch: 0.02 + hop * 0.02 - jump, lean, yaw: atMic ? 0 : Math.sin(b * 0.1 + n) * 0.3, chest: Math.sin(b * Math.PI * 0.5) * 0.05, l: { x: -0.06, y: jump + Math.max(0, Math.sin(b * TAU)) * 0.012, z: 0.05 }, r: { x: 0.05, y: jump } });
  strum(rig, c, bass);
  const nod = hop * 0.16;
  if (atMic) rig.look(new V3(Math.sin(b * 0.13) * 0.12, 0.02 - hop * 0.03, 1), 1);
  else rig.look(new V3(noise1(b * 0.05, n + 2) > 0.1 ? -0.5 : Math.sin(b * 0.12 + n) * 0.5, -0.12 - nod, 1), 1);
}
/** Sat behind the kit. Bass drum on the beat, snare on two and four, and a crash when it matters. */
export function poseDrums(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY, b = c.beat; sitBase(rig, c, 0.06 + bob(b) * 0.035);
  // knees apart, one either side of the snare
  for (const side of [-1, 1]) { const tap = side > 0 ? bob(b) * 0.03 : Math.max(0, Math.sin(b * TAU)) * 0.02; tv.set(side * 0.2 * s, (0.1 + tap) * s, 0.4 * s); rig.legIK(side, tv, new V3(side * 0.55, 0.7, 1), n3(side * 0.12, -0.25 - tap * 3, 1)); }
  const bar = b % 16, fill = bar > 14, crash = Math.max(0, 1 - Math.abs(bar - 0.15) * 1.6);
  const lift = (t: number) => Math.pow(Math.abs(Math.sin(t * Math.PI)), 0.7); // up between hits, down on them
  const r = fill ? track((bar - 14) / 2, [[0, 0.1, 0.5, 0.42], [0.5, 0.26, 0.5, 0.42], [1, 0.36, 0.34, 0.3]]) : new V3(lerp(0.33, 0.38, crash), lerp(0.42, 0.5, crash), lerp(0.42, 0.4, crash));
  const l = fill ? track((bar - 14) / 2, [[0, -0.12, 0.5, 0.42], [0.5, 0.02, 0.5, 0.42], [1, 0.12, 0.42, 0.4]]) : new V3(lerp(-0.2, -0.32, crash), lerp(0.22, 0.52, crash), lerp(0.24, 0.42, crash));
  const hr = lift(fill ? b * 4 : b * 2) * 0.09 + crash * 0.12 * lift(b), hl = lift(fill ? b * 4 + 0.5 : (b + 1) / 2) * (fill ? 0.09 : 0.2);
  for (const [side, p, h] of [[1, r, hr], [-1, l, hl]] as [number, V3, number][]) { tv.set(p.x * s, c.seatH + (p.y + h) * s, p.z * s); rig.armIK(side, tv, new V3(side * 1.1, -0.7, -0.3), n3(-side * 0.3, -0.25 + h * 2.6, 1), n3(-side * 0.25, -1, 0)); }
  rig.look(new V3(Math.sin(b * 0.21) * 0.5, -0.1 - bob(b) * 0.14, 1), 1);
}

/** The band taking its applause. */
export function poseBow(rig: Rig, c: PoseCtx) {
  const k = Math.sin(clamp(((c.t + c.seed * 0.03) % 4.6) / 2.2, 0, 1) * Math.PI), d = smooth(k), side = c.carry === 'guitar';
  body(rig, { lean: d * 0.95, z: -d * 0.12, crouch: 0.01 + d * 0.02 });
  if (side) { strum(rig, { ...c, beat: 0 }, false); }
  else for (const a of [-1, 1]) hand(rig, a, a * lerp(0.24, 0.2, d), lerp(-0.02, -0.14, d), lerp(0.06, 0.3, d), n3(a * 0.1, -1, 0.35), IN(a));
  rig.look(new V3(0, 0.1 - d * 1.2, 1), 1);
}

/** Two dancers, one routine: eight counts each of four moves. */
export function poseRoutine(rig: Rig, c: PoseCtx) {
  const b = c.beat, m = Math.floor(b / 8) % 4, u = b % 8, hop = bob(b), sw = Math.sin(b * Math.PI), half = Math.sin(b * Math.PI * 0.5), E = smooth(Math.min(u, 8 - u) / 0.5);
  if (m === 0) { // step and touch, arms swinging across
    body(rig, { x: half * 0.12, crouch: 0.05 + hop * 0.03, chest: half * 0.25, hip: half * 0.12, l: { x: half > 0 ? half * 0.1 : 0, y: Math.max(0, half * sw) * 0.05 }, r: { x: half < 0 ? half * 0.1 : 0, y: Math.max(0, -half * sw) * 0.05 } });
    for (const s of [-1, 1]) hand(rig, s, s * 0.14 + half * 0.26, 0.24 + Math.abs(half) * 0.14 * E, 0.3, n3(half * 0.5, 0.35, 0.8), new V3(0, -1, 0.2));
  } else if (m === 1) { // arms up, rolling the hips
    const a = b * Math.PI; body(rig, { x: Math.sin(a) * 0.07, z: Math.cos(a) * 0.035, crouch: 0.07, hip: Math.sin(a) * 0.2, tilt: -Math.sin(a) * 0.09, lean: -Math.cos(a) * 0.05 });
    for (const s of [-1, 1]) hand(rig, s, s * 0.17 + Math.sin(a) * 0.08, 0.3 + 0.62 * E, 0.12, UP(-s * 0.3 + Math.sin(a) * 0.3), n3(-s, 0, 0.4), new V3(s, 0, -0.2));
  } else if (m === 2) { // points: up right, down left, on the count
    const g = step(b / 2, 2, 0.16), k = g.i ? g.k : 1 - g.k, d = k * 2 - 1;
    body(rig, { x: d * 0.09, crouch: 0.06 + hop * 0.02, chest: d * 0.3, hip: d * 0.14, l: { x: -0.05, y: 0, knee: 0.2 }, r: { x: 0.05, knee: 0.2 } });
    hand(rig, 1, lerp(0.24, 0.42, k), lerp(0.02, 0.88, k), lerp(0.08, 0.2, k), lerp(0, 1, k) > 0.5 ? n3(0.5, 1, 0.2) : n3(0.1, -1, 0.3), new V3(-0.4, 0, 1)); hand(rig, -1, lerp(-0.42, -0.22, k), lerp(0.88, 0.03, k), lerp(0.2, 0.1, k), k < 0.5 ? n3(-0.5, 1, 0.2) : n3(-0.1, -1, 0.3), new V3(0.4, 0, 1));
  } else { // knees and shoulders, with claps
    const clap = smooth(clamp(1 - Math.abs(((b % 2) - 1) * 3.2), 0, 1)); body(rig, { x: half * 0.05, crouch: 0.08 + sw * 0.035, tilt: half * 0.1, chest: half * 0.18, l: { y: Math.max(0, half) * 0.09 }, r: { y: Math.max(0, -half) * 0.09 } });
    for (const s of [-1, 1]) hand(rig, s, s * lerp(0.26, 0.022, clap), 0.42 + clap * 0.1, 0.28, n3(-s * 0.15, 0.7, 0.7), IN(s));
  }
  lookAt(rig, { ...c, look: null }, 1, new V3(half * 0.15, 0.03, 1));
}

/** On their feet in the crowd. Nobody does quite the same thing, and not all of them are good at it. */
export function poseDance(rig: Rig, c: PoseCtx) {
  const n = c.seed * 5.3, late = (c.seed % 1) * 0.12, b = c.beat + late, kind = (Math.floor(c.seed * 7) + Math.floor((b + n * 4) / 24)) % 5, hop = bob(b), half = Math.sin(b * Math.PI * 0.5), sw = Math.sin(b * Math.PI), keen = 0.7 + 0.3 * Math.sin(n);
  const jump = kind === 0 ? Math.max(0, Math.sin(b * TAU)) * 0.045 * keen : 0;
  body(rig, { x: half * 0.045 * keen, crouch: 0.03 + hop * 0.028 - jump, chest: half * 0.14, tilt: -half * 0.05, hip: half * 0.08, yaw: Math.sin(b * 0.11 + n) * 0.2, l: { y: jump + (kind === 1 ? Math.max(0, half * sw) * 0.05 : 0) }, r: { y: jump + (kind === 1 ? Math.max(0, -half * sw) * 0.05 : 0) } });
  if (kind === 0) for (const s of [-1, 1]) hand(rig, s, s * 0.24 + half * 0.05, 0.84 + jump * 1.5, 0.12, UP(s * 0.15 + half * 0.2), new V3(0, 0, 1), new V3(s, 0, -0.2)); // arms in the air
  else if (kind === 1) for (const s of [-1, 1]) hand(rig, s, s * 0.2, 0.2 + s * sw * 0.07, 0.24 - s * sw * 0.05, n3(-s * 0.3, 0.3, 1), IN(s)); // elbows in, step to step
  else if (kind === 2) { const clap = smooth(clamp(1 - Math.abs(((b % 2) - 1) * 3), 0, 1)); for (const s of [-1, 1]) hand(rig, s, s * lerp(0.2, 0.022, clap), 0.8, 0.16, UP(-s * 0.1), IN(s), new V3(s, 0, -0.2)); } // clapping overhead
  else if (kind === 3) { hand(rig, 1, 0.24, 0.74 + hop * 0.12, 0.2, UP(0.1), new V3(-0.3, 0, 1), new V3(1, 0, -0.2)); hand(rig, -1, -0.24, 0.02, 0.1, n3(0, -1, 0.3), IN(-1)); } // one fist
  else for (const s of [-1, 1]) hand(rig, s, s * (0.3 + 0.03 * sw), 0.12 + 0.1 * Math.sin(b * Math.PI + s), 0.18, n3(s * 0.4, 0.1, 1), new V3(0, -1, 0)); // loose arms, mostly shoulders
  up.set(0, 0, 0); lookAt(rig, c, 0.8);
}

/** The enormous suit. Wobbling knees, running on the spot, chopping down one arm, a slap to the
 *  forehead, and leaning back as if the floor were moving: eight or so counts of each. */
export function poseBigSuit(rig: Rig, c: PoseCtx) {
  const LEN = [12, 12, 8, 8, 12], total = 52; let u = ((c.beat % total) + total) % total, m = 0; while (u >= LEN[m]) u -= LEN[m++];
  const b = c.beat, E = smooth(Math.min(u, LEN[m] - u) / 0.6), sw = Math.sin(b * Math.PI), fast = Math.sin(b * TAU), half = Math.sin(b * Math.PI * 0.5), hop = bob(b);
  const loose = (s: number, k = 1) => hand(rig, s, s * (0.36 + 0.03 * fast * s) + sw * 0.05 * k, -0.02 + 0.05 * Math.abs(fast) * k, 0.05 + 0.07 * Math.sin(b * TAU + s) * k, n3(s * 0.25 + sw * 0.3 * k, -1, 0.2), IN(s), new V3(s, -0.2, -0.6));
  let look = new V3(0, 0.05, 1);
  if (m === 0) { // knees knocking together and apart, the rest of him going the other way
    const w = fast * E; body(rig, { x: sw * 0.05 * E, crouch: 0.075 + 0.02 * Math.abs(w), hip: sw * 0.13 * E, tilt: -sw * 0.13 * E, chest: -sw * 0.1, l: { x: -0.05, knee: 0.1 + w * 0.65, out: w * -0.2 }, r: { x: 0.05, knee: 0.1 + w * 0.65, out: w * 0.2 } }); loose(-1); loose(1); look = new V3(-sw * 0.2, 0.08, 1);
  } else if (m === 1) { // running, and not getting anywhere
    const p = b * Math.PI, l = Math.max(0, Math.sin(p)), r = Math.max(0, -Math.sin(p)); body(rig, { crouch: 0.05 - Math.abs(Math.sin(p)) * 0.02, lean: 0.1, chest: Math.sin(p) * 0.16, l: { y: l * 0.24 * E, z: l * 0.1 - r * 0.05 }, r: { y: r * 0.24 * E, z: r * 0.1 - l * 0.05 } });
    for (const s of [-1, 1]) { const q = Math.sin(p) * -s * E; hand(rig, s, s * 0.31, 0.2 + q * 0.11, 0.17 + q * 0.17, n3(-s * 0.15, 0.45 + q * 0.4, 1), IN(s), new V3(s, -0.5, -0.9)); } look = new V3(0, 0.1, 1);
  } else if (m === 2) { // one arm held out, the other chopping its way down it
    const k = (u % 4) / 4, i = Math.min(3, Math.floor(k * 4)), chop = Math.abs(Math.cos(u * Math.PI)), along = [0.95, 0.68, 0.4, 0.15][i];
    body(rig, { crouch: 0.03 + (1 - chop) * 0.02, chest: 0.12, x: half * 0.02 }); const hx = -0.27, hy = 0.24, hz = 0.46, sx = -0.27, sy = 0.36, sz = 0.12;
    hand(rig, -1, hx, hy, hz, n3(-0.15, 0.05, 1), new V3(0, 1, 0)); hand(rig, 1, lerp(hx, sx, 1 - along) + 0.05, lerp(hy, sy, 1 - along) + 0.03 + chop * 0.11, lerp(hz, sz, 1 - along) + 0.05, n3(-0.6, 0.12, 0.75), n3(-0.75, -0.1, -0.6), new V3(1, -0.5, -0.2)); look = new V3(-0.35, -0.4, 1);
  } else if (m === 3) { // palm to the forehead, and a wobble backwards from it
    const v = (u % 4) / 4, hit = smooth(clamp(1 - Math.abs(v - 0.3) * 5, 0, 1)), rock = v > 0.3 ? Math.sin((v - 0.3) * 9) * (1 - v) : 0;
    body(rig, { crouch: 0.03 + Math.abs(rock) * 0.03, lean: -rock * 0.28 * E, l: { z: 0.05 }, r: { z: -0.05 } }); loose(-1, 0.4); const s = rig.layout.scaleY, h = rig.joint(B.head);
    tv.set(lerp(0.42 * s, h.x + 0.155 * s, hit), lerp(rig.restPelvis.y + 0.3 * s, h.y + 0.085 * s, hit), lerp(0.24 * s, h.z + 0.165 * s, hit)); rig.armIK(1, tv, new V3(1, -0.1, -0.35), n3(-0.8 * hit, 0.7, 0.05), n3(-0.3, -0.1, -1)); look = new V3(0, 0.05 + rock * 0.5, 1);
  } else { // leaning right back, arms hanging, rippling side to side
    const w = Math.sin(b * Math.PI * 0.5); body(rig, { x: w * 0.07 * E, z: 0.05 * E, crouch: 0.09 * E + 0.01, lean: -0.24 * E, hip: w * 0.2 * E, tilt: -w * 0.2 * E, chest: w * 0.12, l: { x: -0.06, z: 0.03, knee: 0.15 }, r: { x: 0.06, z: 0.03, knee: 0.15 } });
    for (const s of [-1, 1]) hand(rig, s, s * 0.4 + w * 0.1, 0.06 + Math.max(0, w * s) * 0.24, 0.08, n3(s * 0.5 + w * 0.4, -0.6, 0.4), new V3(0, -1, 0), new V3(s, 0, -0.5)); look = new V3(w * 0.3, 0.3, 1);
  }
  void hop; rig.look(look, 1);
}
