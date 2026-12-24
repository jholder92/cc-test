// How the T. rex moves. The simulation says where it is, what it's doing and what it's looking at; this
// works out every bone from that, and bends the skin of the one model both looks draw.
import type { RexRT } from '../sim/rex';
import { Q, V3, angleDiff, clamp, damp, lerp, noise1, smooth } from '../util/math';
import { BONE, BONES, PLACE } from './rexShape';

export interface Packed { n: number; lo: number[]; hi: number[]; p: string; m: string; c: string; i: string; b?: string; w?: string }
export interface Skin { n: number; p: Float32Array; m: Float32Array; c: Uint8Array; i: Uint16Array | Uint32Array; b: Uint8Array | null; w: Uint8Array | null }
const bytes = (s: string) => { const t = atob(s), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a.buffer; };
export function unpack(d: Packed): Skin {
  const q = new Uint16Array(bytes(d.p)), k = new Int8Array(bytes(d.m)), p = new Float32Array(d.n * 3), m = new Float32Array(d.n * 3), ib = bytes(d.i);
  for (let i = 0; i < p.length; i++) { const a = i % 3; p[i] = d.lo[a] + (q[i] / 65535) * (d.hi[a] - d.lo[a]); m[i] = k[i] / 127; }
  return { n: d.n, p, m, c: new Uint8Array(bytes(d.c)), i: d.n < 65536 ? new Uint16Array(ib) : new Uint32Array(ib), b: d.b ? new Uint8Array(bytes(d.b)) : null, w: d.w ? new Uint8Array(bytes(d.w)) : null };
}
/** the model pack is only fetched if one ever turns up */
export type RexPack = Record<'rex' | 'lorry' | 'lorry_ramp' | 'lorry_wheel' | 'lorry_name' | 'dart', Packed>;
let pack: RexPack | null = null, asked: Promise<void> | null = null;
export const rexPack = () => pack;
export const fetchRex = () => (asked ??= import('../models/rex.json').then((m) => { pack = m.default as unknown as RexPack; }).catch(() => { asked = null; }));

const N = BONES.length, REST = BONES.map(([, p]) => new V3(...p)), { HIP } = PLACE, TAIL = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6'];
/** how thick the tail is at each joint, for when it's lying on the floor */
const THICK = [0.4, 0.33, 0.25, 0.18, 0.12, 0.08, 0.04];
/** A value that eases to where it's wanted without a jolt at either end. */
class Ease { v = 0; d = 0; private on = false; to(t: number, freq: number, dt: number) { if (!this.on) { this.v = t; this.on = true; return t; } for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 90) { const h = Math.min(left, 1 / 90); this.d += ((t - this.v) * freq * freq - this.d * 2 * freq) * h; this.v += this.d * h; } return this.v; } }
interface Foot { x: number; y: number; z: number; fx: number; fz: number; up: boolean; k: number; yaw: number; u: number; /** how much of the stride the step has to fit into, or nothing for one out of turn */ beats: number }
const ACT_FAST: Partial<Record<RexRT['act'], number>> = { bite: 15, snap: 17, roar: 9, sting: 14, burp: 11, gulp: 8, sniff: 4.5, fall: 9, sleep: 5 };
const t0 = new V3(), t1 = new V3(), t2 = new V3(), q0 = new Q(), q1 = new Q(), UP = new V3(0, 1, 0);
const rx = (a: number, out = q1) => out.setAxisAngle(1, 0, 0, a), rz = (a: number, out = q1) => out.setAxisAngle(0, 0, 1, a), ry = (a: number, out = q1) => out.setAxisAngle(0, 1, 0, a);

/** the neck as it's modelled: where it leaves the chest and which way, and where it meets the skull */
const RINGS = 24, CHEST = REST[1], SKULL = REST[4], reach = CHEST.distTo(SKULL), OUT = new V3(0, 0.42, 0.9).normalize().scale(reach), IN = new V3(0, 0.5, 0.87).normalize().scale(reach);
/** a point on a smooth curve between two places, and the direction it's going */
function hose(a: V3, da: V3, b: V3, db: V3, s: number, at: V3, dir: V3) {
  const s2 = s * s, s3 = s2 * s; at.copy(a).scale(2 * s3 - 3 * s2 + 1).addScaled(da, s3 - 2 * s2 + s).addScaled(b, 3 * s2 - 2 * s3).addScaled(db, s3 - s2);
  dir.copy(a).scale(6 * s2 - 6 * s).addScaled(da, 3 * s2 - 4 * s + 1).addScaled(b, 6 * s - 6 * s2).addScaled(db, 3 * s2 - 2 * s).normalize();
}

export class RexRig {
  /** where every bone is and which way it's turned, in the room */
  pos = REST.map((p) => p.clone()); rot = REST.map(() => new Q()); fat = new Float32Array(N).fill(1);
  private e: Record<string, Ease> = {}; /** which way each joint of the tail is off the line of the body, eased so it never twitches */ private swing = [0, 0, 0, 0, 0, 0]; feet: Foot[] = [0, 1].map(() => ({ x: 0, y: 0, z: 0, fx: 0, fz: 0, up: false, k: 0, yaw: 0, u: 0, beats: 0 })); private placed = false;
  private was = { x: 0, z: 0, gait: 0 }; private v = new V3(); private rate = 0; private still = 0; private t = 0; private blink = 2; private lump = -9; private floorY = 0;
  private ease(k: string, to: number, f: number, dt: number) { return (this.e[k] ??= new Ease()).to(to, f, dt); }

  update(dt: number, r: RexRT, ground: (x: number, z: number) => number, foothold: (x: number, z: number) => boolean = () => true) {
    this.t += dt; const { pos: P, rot: R } = this, t = r.actT, s = Math.sin(r.yaw), c = Math.cos(r.yaw), act = r.act, F = ACT_FAST[act] ?? 5.5, near = act === 'bite' || act === 'snap';
    const g = this.ground(r, ground), run = smooth((r.speed - 3) / 2.4), on = smooth(r.speed / 0.7), gait = r.gait * Math.PI, down = r.down;
    if (dt > 1e-5) { const k = Math.min(1, dt * 9); this.v.x += ((r.x - this.was.x) / dt - this.v.x) * k; this.v.z += ((r.z - this.was.z) / dt - this.v.z) * k; this.rate += ((r.gait - this.was.gait) / dt - this.rate) * k; } this.was.x = r.x; this.was.z = r.z; this.was.gait = r.gait;
    this.floorY = this.placed ? damp(this.floorY, g(r.x, r.z), 7, dt) : g(r.x, r.z); if (down > 0.98) this.floorY = g(r.x, r.z);

    // ---------- what the body, the neck and the face are doing
    let hipY = 1.8 - 0.05 * on - 0.1 * run - 0.045 * Math.cos(gait * 2) * on * (1 + run), pitch = 0.03 + 0.09 * run + 0.02 * Math.sin(gait * 2 + 0.7) * on, roll = 0.055 * Math.sin(gait) * on, lean = 0;
    let Hy = hipY + 0.95 + 0.035 * Math.cos(gait * 2 + 0.9) * on - 0.22 * run, Hz = 1.82 + 0.06 * Math.sin(gait * 2 + 0.6) * on + 0.06 * run, look = 0, nod = 0.05, tilt = 0, jaw = 0.06 + 0.35 * run, lick = 0, lid = 0, bend = 0.5;
    if (!r.aim && !near && !down) { const q = this.t * 0.42; look = noise1(q, 5) * (on ? 0.22 : 0.62); nod += noise1(q * 0.8, 9) * 0.12; tilt = noise1(q * 1.1, 3) * 0.1; }
    if (r.aim && !near) { const dx = r.aim.x - r.x, dz = r.aim.z - r.z; look = clamp(angleDiff(r.yaw, Math.atan2(dx, dz)), -1, 1); nod = clamp(Math.atan2(2.6 - r.aim.y, Math.max(1, Math.hypot(dx, dz) - 1.8)), -0.4, 0.75); }
    // no poking its nose through a wall: it draws its head back and up instead
    if (!near && !down && r.duck < 0.5) { const z = r.ahead - 1.4; if (Hz > z) { Hy += Math.min(0.12, (Hz - z) * 0.2); Hz = Math.max(1.0, z); if (z < 1.15) look = look * 0.3 + (r.veer ?? 1) * Math.min(1, (1.15 - z) * 1.6); } }
    if (r.duck > 0.01) { const d = r.duck; hipY = lerp(hipY, 1.44, d); Hy = lerp(Hy, 1.5, d); Hz = lerp(Hz, 2.08, d); pitch = lerp(pitch, 0.36, d); nod = lerp(nod, 0.05, d); look *= 1 - d * 0.8; }
    if (act === 'roar') {
      const a = smooth(t / 0.4), b = smooth((t - 0.4) / 0.16), z = smooth((t - 1.95) / 0.45), k = b * (1 - z);
      Hy += 0.08 * a * (1 - b) - 0.1 * k; Hz += -0.3 * a * (1 - b) + 0.16 * k; nod += -0.3 * a * (1 - b) - 0.16 * k; pitch += -0.13 * a * (1 - b) + 0.05 * k; hipY -= 0.1 * a * (1 - z);
      jaw = 0.05 + 1.2 * k; look = look * 0.5 + 0.17 * Math.sin(t * 14) * k; tilt = 0.13 * Math.sin(t * 10.5) * k; lick = 0.55 * k; lid = 0.3 * k;
    } else if (near && r.hit) {
      const hold = act === 'bite', back = hold ? 0.42 : 0.33, at = hold ? 0.62 : 0.52, end = hold ? 1.2 : 0.8, a = smooth(t / back), b = smooth((t - back) / (at - back)), z = smooth((t - end) / 0.4), dx = r.hit.x - r.x, dz = r.hit.z - r.z, D = Math.hypot(dx, dz), h = r.hit.y - this.floorY;
      const dive = clamp((2.35 - h) * 0.5, -0.35, 0.95), my = h + Math.sin(dive) * 1.12 + 0.16, mz = D - Math.cos(dive) * 1.12, into = 0.1, k = b * (1 - z);
      look = clamp(angleDiff(r.yaw, Math.atan2(dx, dz)), -1, 1); const Y0 = lerp(Hy, my, 0.45), Z0 = 1.42;
      Hy = lerp(lerp(Hy, Y0, a), my, k); Hz = lerp(lerp(Hz, Z0, a), mz + into, k); nod = lerp(lerp(nod, dive * 0.35, a), dive, k); jaw = t < at - 0.03 ? lerp(0.06, 1.15, a) : hold ? 0.16 : 0.3;
      if (hold && t > at && t < end) { tilt = 0.36 * Math.sin((t - at) * 21); look += 0.13 * Math.sin((t - at) * 21 + 1); Hz -= 0.12 * Math.abs(Math.sin((t - at) * 10.5)); } if (t > end) { jaw = 0.12 + 0.22 * Math.abs(Math.sin((t - end) * 11)); } lid = 0.35 * k; hipY -= 0.06 * a;
    } else if (act === 'gulp') {
      // up it goes; two tosses of the head, and down
      const a = smooth(t / 0.5), z = smooth((t - 2.35) / 0.55), k = a * (1 - z), toss = Math.max(0, Math.sin((t - 0.75) * 7.2)) * (t > 0.75 && t < 2.05 ? 1 : 0);
      Hy += 0.02 * k; Hz -= 0.26 * k; nod = -0.62 * k - 0.32 * toss; pitch -= 0.12 * k; look *= 1 - k; jaw = t < 2.1 ? 0.34 + 0.5 * toss : 0.04 + 0.16 * Math.abs(Math.sin((t - 2.1) * 9)); lid = t > 2.0 ? 0.75 * (1 - smooth((t - 2.7) / 0.3)) : 0.2; lick = t > 2.45 ? Math.sin(((t - 2.45) / 0.65) * Math.PI) : 0;
    } else if (act === 'burp') { const k = Math.sin(clamp((t - 0.36) / 0.42, 0, 1) * Math.PI); jaw = 0.05 + 0.6 * k; Hy += 0.02 * k - 0.08 * smooth(t / 0.3) * (1 - smooth((t - 0.36) / 0.1)); nod = -0.2 * k + 0.1; lid = 0.6 * (1 - smooth((t - 0.9) / 0.2)); }
    else if (act === 'sniff') { const k = smooth(t / 0.45) * (1 - smooth((t - 1.4) / 0.4)); Hy = lerp(Hy, 1.38, k); Hz = lerp(Hz, 1.98, k); nod = lerp(nod, 0.62, k); look = lerp(look, 0.6 * Math.sin(t * 3.4), k); jaw = 0.05 + 0.03 * Math.sin(t * 26) * k; pitch += 0.1 * k; hipY -= 0.1 * k; }
    else if (act === 'sting') { const k = Math.sin(clamp(t / 0.5, 0, 1) * Math.PI); Hy += 0.05 * k; Hz -= 0.22 * k; nod = -0.45 * k; roll += 0.14 * k * (r.darts.length % 2 ? 1 : -1); jaw = 0.75 * k; look = 0.5 * k * (r.darts.length % 2 ? 1 : -1); }
    // for anything low down it tips forward at the hips, like a see-saw, instead of folding its neck in half
    if (near && r.hit) { const k = smooth(t / 0.45) * (1 - smooth((t - (act === 'bite' ? 1.2 : 0.8)) / 0.4)), low = clamp((2.0 - (r.hit.y - this.floorY)) * 0.42, 0, 0.42) * k; pitch += low; hipY -= low * 0.3; } else if (act === 'sniff') { const k = smooth(t / 0.45) * (1 - smooth((t - 1.4) / 0.4)); pitch += 0.36 * k; hipY -= 0.06 * k; }
    if (r.dozy > 0 && !down) { const d = r.dozy, w = Math.sin(this.t * 2.1), w2 = Math.sin(this.t * 1.3 + 1); hipY -= 0.12 * d + 0.05 * d * w2; roll += 0.13 * d * w; pitch += 0.07 * d * w2; Hy -= 0.45 * d + 0.12 * d * w; Hz += 0.05 * d; look += 0.34 * d * w2; tilt += 0.3 * d * w; nod += 0.22 * d; jaw = Math.max(jaw, 0.25 * d); lick = Math.max(lick, 0.7 * d); lid = Math.max(lid, 0.35 + 0.45 * d); }
    if (down > 0) {
      const late = act === 'fall' ? smooth((t - 0.45) / 0.85) : 1, b = r.body, nk = b[HIP + 1], hd = b[HIP + 2], ns = b[HIP + 3], br = Math.sin(this.t * 1.5), bounce = act === 'fall' && t > 1.3 ? 0.16 * Math.exp(-(t - 1.3) * 7) * Math.abs(Math.sin((t - 1.3) * 13)) : 0;
      hipY = lerp(hipY, 0.63 + 0.018 * br, down); pitch = lerp(pitch, 0.3, down); roll = lerp(roll, 0.07, down); const yw = angleDiff(r.yaw, Math.atan2(ns.x - hd.x, ns.z - hd.z)), lx = (hd.x - r.x) * c - (hd.z - r.z) * s, lz = (hd.x - r.x) * s + (hd.z - r.z) * c;
      Hy = lerp(Hy, 0.5 + bounce + (hd.y - b[HIP].y) + 0.012 * br, late); Hz = lerp(Hz, Math.min(lz + 0.26, 2.2), late); look = lerp(look, yw, late); bend = lerp(bend, 0, late); this.ease('side', lx * late, 9, dt); nod = lerp(nod, -0.03 + Math.atan2(hd.y - ns.y, 1.35), late); tilt = lerp(tilt, 0.09, late); jaw = lerp(jaw, 0.26 + 0.05 * br, late); lick = lerp(lick, 1, late); lid = lerp(lid, 1, smooth(down * 1.6)); void nk;
    }
    if ((this.blink -= dt) < 0) this.blink = 2 + noise1(this.t, 2) + 1.4; if (this.blink < 0.16) lid = Math.max(lid, 1);
    const q = (k: string, to: number, f = F) => this.ease(k, to, f, dt), sideways = down > 0 ? this.e.side?.v ?? 0 : q('side', 0, 6);
    hipY = q('hipY', hipY, down && act === 'fall' ? 16 : 8); pitch = q('pitch', pitch, 8); roll = q('roll', roll, 7); look = q('look', look, near || act === 'roar' ? 16 : 4.6); tilt = q('tilt', tilt, near || act === 'roar' ? 24 : 5); nod = q('nod', nod); Hy = q('Hy', Hy); Hz = q('Hz', Hz); jaw = q('jaw', jaw, near ? 30 : 13); lick = q('lick', lick, 7); lid = q('lid', lid, 22); bend = q('bend', bend, 6);

    // ---------- hips and chest. If the mouth has to reach further than the neck does, the whole body leans in after it
    const yawQ = new Q().setEuler(0, r.yaw, 0), world = (x: number, y: number, z: number, out = new V3()) => out.set(r.x + x * c + z * s, this.floorY + y, r.z - x * s + z * c), hx = Math.sin(look * 0.62) * Hz * 0.52 + sideways, reachY = hipY + 0.32 - Math.sin(pitch) * 1.25;
    const far = Math.hypot(Hy - reachY, Hz - 1.25, hx * 0.6) - 0.87; lean = q('lean', near ? clamp(far, 0, 0.55) : 0, 13); { const base = world(sideways * 0.08, hipY, lean + 0.02 * Math.sin(this.t * 1.7)); P[0].copy(base); }
    R[0].setEuler(pitch, r.yaw + look * 0.05, roll); this.fat[0] = this.fat[1] = 1 + 0.016 * Math.sin(this.t * (down ? 1.5 : 2.6));
    const rel = (a: number, b: number, out: V3) => out.set(REST[a].x - REST[b].x, REST[a].y - REST[b].y, REST[a].z - REST[b].z);
    const hang = (a: number, b: number) => { P[a].copy(rel(a, b, t0).scale(this.fat[b]).applyQ(R[b])).add(P[b]); };
    hang(1, 0); R[1].setEuler(pitch * 1.25 + 0.02, r.yaw + look * 0.2 + sideways * 0.18, roll * 0.6);
    // ---------- the neck, as two links with the bend at the top
    hang(2, 1); const h = world(hx, Hy, Hz + lean * 0.0, new V3()), A = P[2], l1 = 0.4738, l2 = 0.42; { const v = V3.sub(h, A, new V3()), d = v.len(), m = clamp(d, 0.3, (l1 + l2) * 0.995); v.scale(1 / (d || 1)); h.copy(A).addScaled(v, m); const x = (l1 * l1 - l2 * l2 + m * m) / (2 * m), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)), n = new V3(0, 1, 0).addScaled(v, -v.y).normalize(); if (n.lenSq() < 0.5) n.set(-s, 0, -c); P[3].copy(A).addScaled(v, x).addScaled(n, y * (bend > 0.02 ? 1 : 0.4)); P[4].copy(h); }
    for (const i of [2, 3]) { const u = rel(i + 1, i, new V3()).normalize(), v = V3.sub(P[i + 1], P[i], new V3()).normalize(), base = q0.setEuler(0, r.yaw + look * (i === 2 ? 0.42 : 0.72) + sideways * 0.2, roll * 0.3 + tilt * (i === 2 ? 0.15 : 0.45)); R[i].copy(base); const w = u.applyQ(base); R[i].premul(new Q().setFromUnitVectors(w, v)); }
    R[4].setEuler(nod, r.yaw + look, tilt); hang(5, 4); R[5].copy(R[4]).mul(rx(-0.43 * (1 - jaw))); hang(6, 5); P[6].add(t1.set(0.05 * lick, 0.02 * lick, 0.13 * lick).applyQ(R[5])); R[6].copy(R[5]).mul(ry(0.42 * lick * (down ? 1 : 0.4))).mul(rx(0.3 * lick * (1 - jaw * 0.6)));
    for (const k of ['L', 'R']) { const i = BONE['lid' + k], d = k === 'L' ? 1 : -1; hang(i, 4); R[i].copy(R[4]).mul(rz(d * 1.25 * clamp(lid, 0, 1))); }
    // somebody on the way down
    this.lump = act === 'gulp' && t > 1.9 ? 1.1 - (t - 1.95) * 1.45 : -9;

    // ---------- the tail follows the line of the body, swinging a little against the stride
    const B = r.body, H0 = P[0]; { const j = BONE.tail1; hang(j, 0); let prev = P[j]; for (let k = 0; k < 6; k++) {
      const i = BONE[TAIL[k]], a = B[HIP - 1 - k], b = B[HIP - 2 - k], L = PLACE.LINKS[HIP - 2 - k], yaw = r.yaw + (this.swing[k] = angleDiff(0, this.swing[k] + angleDiff(r.yaw + this.swing[k], Math.atan2(b.x - a.x, b.z - a.z)) * (this.placed && down < 0.5 ? 1 - Math.exp(-11 * dt) : 1))) + (0.05 + 0.02 * k) * Math.sin(gait - k * 0.55) * on + (down ? 0 : (0.02 + 0.022 * k) * Math.sin(this.t * 1.25 - k * 0.6)), u = this.floorY;
      const upright = REST[i].y - 1.8 - (hipY - 1.8) * 0 + 0.03 * Math.sin(gait * 2 - k * 0.7) * on - pitch * 0.5 * (0.55 + k * 0.48) - (act === 'roar' ? 0.02 * k : 0), nextUp = (k < 5 ? REST[BONE[TAIL[k + 1]]].y : 2.03) - 1.8 + 0.03 * Math.sin(gait * 2 - (k + 1) * 0.7) * on - pitch * 0.5 * (0.55 + (k + 1) * 0.48);
      const lie = lerp(hipY + nextUp, THICK[k + 1] + (b.y - B[HIP].y) + (g(b.x, b.z) - g(B[HIP].x, B[HIP].z)), down) + u, dy = clamp(lie - prev.y, -L * 0.7, L * 0.7), f = Math.sqrt(L * L - dy * dy), nx = prev.x + Math.sin(yaw) * f, nz = prev.z + Math.cos(yaw) * f; void upright;
      const rest = k < 5 ? rel(BONE[TAIL[k + 1]], i, new V3()) : new V3(0, 0.03, -0.5); rest.normalize(); const dir = new V3(nx - prev.x, dy, nz - prev.z).normalize(), base = q0.setEuler(0, yaw + Math.PI, roll * (0.7 - k * 0.12)); R[i].copy(base); rest.applyQ(base); R[i].premul(new Q().setFromUnitVectors(rest, dir)); if (k < 5) { const n = BONE[TAIL[k + 1]]; P[n].set(nx, prev.y + dy, nz); prev = P[n]; }
    } } void H0;

    // ---------- legs: each foot stays put until it's time to step
    const moving = this.rate > 0.12, half = 0.5; this.still = moving ? 0 : this.still + dt; const fwd = t2.set(s, 0, c);
    for (const i of [0, 1]) {
      const f = this.feet[i], sd = i ? 1 : -1, u = (((r.gait + (i ? 1 : 0)) % 2) + 2) % 2, D = lerp(1.18, 0.92, run), wide = lerp(0.42, 0.34, run);
      const want = (ahead: number) => { for (const w of [wide, wide * 0.6, wide * 0.25]) { const x = r.x + c * sd * w + s * (0.16 + ahead), z = r.z - s * sd * w + c * (0.16 + ahead); if (w < wide * 0.3 || foothold(x, z)) return { x, z }; } return { x: r.x, z: r.z }; };
      if (!this.placed) { const p = want(0); f.x = f.fx = p.x; f.z = f.fz = p.z; f.y = g(p.x, p.z); f.yaw = r.yaw; f.up = false; f.u = u; }
      // how far it goes for each beat, and so how far ahead a foot has to come down to end up as far behind
      const sp = this.v.x * s + this.v.z * c, reach = clamp(sp / Math.max(0.2, this.rate), -0.6, 1.8) * D * half * smooth(Math.abs(sp) / 1.6), home = want(0), ahead = (f.x - home.x) * s + (f.z - home.z) * c, off = Math.hypot(home.x - f.x, home.z - f.z), turned = Math.abs(angleDiff(f.yaw, r.yaw));
      if (down < 0.05) {
        if (off > 2.4) { f.x = home.x; f.z = home.z; f.up = false; f.yaw = r.yaw; } // it has been moved, not walked
        if (!f.up) {
          const due = moving && u >= D && u < D + (2 - D) * 0.6, settle = this.still > 0.2 && (off > 0.2 || turned > 0.35) && !this.feet[1 - i].up, left = ahead < -1.05 || ahead > 1.05 || turned > 0.9;
          if (due || settle || left) { f.up = true; f.k = 0; f.fx = f.x; f.fz = f.z; f.beats = due ? 2 - u : 0; }
        }
        if (f.up) {
          // in time with the stride when it's walking; a step out of turn, or one it stops in the middle of, takes as long as it takes
          const slow = lerp(0.5, 0.3, run), pace = Math.max(1 / slow, f.beats ? this.rate / f.beats : 0), left = Math.max(0, 1 - f.k) / pace; f.k = Math.min(1, f.k + dt * pace);
          const land = want(clamp(sp * Math.max(0, left - dt) + reach, -0.9, 2.2)), w = smooth(f.k); f.x = f.fx + (land.x - f.fx) * w; f.z = f.fz + (land.z - f.fz) * w; f.y = g(f.x, f.z) + Math.sin(f.k * Math.PI) ** 0.9 * lerp(0.3, 0.5, run) * (1 - r.dozy * 0.5); f.yaw += angleDiff(f.yaw, r.yaw) * Math.min(1, dt * 10); if (f.k >= 1) { f.up = false; f.y = g(f.x, f.z); }
        } else f.y = damp(f.y, g(f.x, f.z), 14, dt);
      } else { const x = r.x + c * sd * 0.6 + s * 0.2, z = r.z - s * sd * 0.6 + c * 0.2, k = r.rope === 'none' && down < 1 ? smooth(down * 1.3) : 1; f.x = lerp(f.x, x, k); f.z = lerp(f.z, z, k); f.y = lerp(f.y, g(r.x, r.z) + B[HIP].y * 0, k); f.yaw = r.yaw; f.up = false; }
      f.u = u; const k = i ? 'R' : 'L', T = BONE['thigh' + k], behind = (r.x - f.x) * s + (r.z - f.z) * c, w = f.up ? Math.min(1, f.k) : 0, peel = down > 0.05 ? 0 : f.up ? lerp(0.75, -0.18, smooth(w * 1.15)) : clamp((behind - 0.28) * 1.05, 0, 0.85);
      const foot = P[T + 3].set(f.x, f.y + 0.13 + (f.up ? 0 : Math.sin(peel) * 0.12), f.z); R[T + 3].setEuler(peel, f.yaw, 0); hang(T, 0);
      const back = lerp(peel * 0.62 + run * 0.12, -0.74, smooth(down * 1.4)), an = P[T + 2].copy(rel(T + 2, T + 3, t0).applyQ(q1.setEuler(back, f.yaw, 0))).add(foot), hp = P[T], L1 = 0.7246, L2 = 0.7925, v = V3.sub(an, hp, new V3()), d = v.len(), m = clamp(d, 0.25, (L1 + L2) * 0.998); v.scale(1 / (d || 1)); if (d > m) { an.copy(hp).addScaled(v, m); foot.addScaled(v, m - d); } // the foot comes with the leg: it never stretches
      const x = (L1 * L1 - L2 * L2 + m * m) / (2 * m), y = Math.sqrt(Math.max(0, L1 * L1 - x * x)), pole = new V3(s + c * sd * (0.12 + 0.55 * down), 0.35 * down, c - s * sd * (0.12 + 0.55 * down)), n = pole.addScaled(v, -pole.dot(v)).normalize(); P[T + 1].copy(hp).addScaled(v, x).addScaled(n, y);
      for (const j of [T, T + 1, T + 2]) { const e = V3.sub(P[j + 1], P[j], new V3()).normalize(), base = q0.setEuler(0, lerp(r.yaw, f.yaw, (j - T) * 0.5), 0), a = rel(j + 1, j, new V3()).normalize().applyQ(base); R[j].copy(base).premul(new Q().setFromUnitVectors(a, e)); }
      // ---------- those little arms
      const A2 = BONE['arm' + k], fl = act === 'roar' ? 0.35 * Math.sin(t * 17 + i) * smooth((t - 0.4) / 0.2) * (1 - smooth((t - 1.9) / 0.3)) : 0.16 * Math.sin(gait * 2 + i * 2.4) * on + 0.07 * Math.sin(this.t * 1.9 + i); hang(A2, 1); R[A2].copy(R[1]).mul(rx(fl - run * 0.3 - down * 0.5)).mul(rz(sd * (0.1 + 0.25 * down))); hang(A2 + 1, A2); R[A2 + 1].copy(R[A2]).mul(rx(fl * 1.4 + 0.1));
    }
    void fwd; void UP; this.placed = true;
  }
  /** the floor under it, or the ramp and the bed of the lorry */
  private ground(r: RexRT, ground: (x: number, z: number) => number) { return r.down === 1 && r.rope !== 'none' || r.stage === 'away' ? (x: number, z: number) => { let b = r.body[0], d = 1e9; for (const p of r.body) { const e = (p.x - x) ** 2 + (p.z - z) ** 2; if (e < d) { d = e; b = p; } } return ground(x, z) + b.y; } : ground; }

  /** a point fixed to a bone, given where it is in the model */
  point(bone: number, x: number, y: number, z: number, out = new V3()) { const o = REST[bone], k = this.fat[bone]; return out.set((x - o.x) * k, (y - o.y) * k, (z - o.z) * k).applyQ(this.rot[bone]).add(this.pos[bone]); }
  /** Where somebody half eaten is: head first, `in_` metres further down than at first, and which way their feet point. */
  morsel(r: RexRT) { const into = r.act === 'gulp' ? smooth((r.actT - 0.55) / 1.55) * 1.15 : 0, at = this.point(4, 0, 2.5, 2.95 - into), out = new V3(0, 0.05, 1).applyQ(this.rot[4]).normalize(); return { at, out, into, up: new V3(0, 1, 0).applyQ(this.rot[4]) }; }

  private M = new Float32Array(N * 12); private H = new Float32Array((RINGS + 1) * 12); private laid = new WeakMap<Skin, { s: Float32Array; h: Float32Array }>();
  /** Which bit of the neck each point of the skin belongs to, and how much of it is neck at all. */
  private lay(m: Skin) {
    const had = this.laid.get(m); if (had) return had; const s = new Float32Array(m.n), h = new Float32Array(m.n), c = new V3(), d = new V3(), ring = Array.from({ length: 41 }, (_, i) => { hose(CHEST, OUT, SKULL, IN, i / 40, c, d); return c.clone(); });
    for (let i = 0; i < m.n; i++) {
      let head = 0; for (let e = 0; e < 4; e++) { const g = m.w![i * 4 + e] / 255, b = m.b![i * 4 + e]; if (b >= 1 && b <= 4) h[i] += g; if (b === 4) head += g; } if (h[i] <= 0) continue;
      const x = m.p[i * 3], y = m.p[i * 3 + 1], z = m.p[i * 3 + 2]; let best = 1e9, at = 0; for (let k = 0; k < 40; k++) { const a = ring[k], b = ring[k + 1], ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, t = clamp(((x - a.x) * ux + (y - a.y) * uy + (z - a.z) * uz) / (ux * ux + uy * uy + uz * uz), 0, 1), q = (a.x + ux * t - x) ** 2 + (a.y + uy * t - y) ** 2 + (a.z + uz * t - z) ** 2; if (q < best) { best = q; at = (k + t) / 40; } }
      s[i] = lerp(at, 1, smooth((head / h[i] - 0.6) / 0.38));
    }
    const o = { s, h }; this.laid.set(m, o); return o;
  }
  /** The neck is one smooth bend from the chest to the back of the skull, like a hose, so it's as thick in a tight corner as it is straight. */
  private bendNeck() {
    const { pos: P, rot: R, H } = this, o = OUT.clone().applyQ(R[1]), n = IN.clone().applyQ(R[4]), stretch = P[1].distTo(P[4]) / CHEST.distTo(SKULL), a = new V3(1, 0, 0).applyQ(R[1]), b = new V3(1, 0, 0).applyQ(R[4]), c0 = new V3(), d0 = new V3(), c = new V3(), d = new V3(), x = new V3(), y = new V3(), u = new V3();
    o.scale(stretch); n.scale(stretch); for (let k = 0; k <= RINGS; k++) {
      const s = k / RINGS; hose(CHEST, OUT, SKULL, IN, s, c0, d0); hose(P[1], o, P[4], n, s, c, d); u.set(0, d0.z, -d0.y); x.copy(a).scale(1 - s).addScaled(b, s); x.addScaled(d, -x.dot(d)).normalize(); y.copy(V3.cross(d, x)); const f = lerp(this.fat[1], 1, s) + 0.2 * Math.exp(-(((s - this.lump) / 0.14) ** 2)), j = k * 12;
      // turns (right, up, along) as modelled into (right, up, along) as posed
      const e = [x, y, d], g = [[1, 0, 0], [0, u.y, u.z], [0, d0.y, d0.z]]; for (const [r, q] of [[0, 'x'], [1, 'y'], [2, 'z']] as const) { let w = 0; for (let l = 0; l < 3; l++) { const v = (e[0][q] * g[0][l] + e[1][q] * g[1][l] + e[2][q] * g[2][l]) * f; H[j + r * 4 + l] = v; w += v * (l === 0 ? c0.x : l === 1 ? c0.y : c0.z); } H[j + r * 4 + 3] = c[q] - w; }
    }
  }
  /** Bend the skin to fit: positions and shading directions for every point of the model. */
  skin(m: Skin, p: Float32Array, n: Float32Array) {
    const M = this.M; for (let i = 0; i < N; i++) { const { x, y, z, w } = this.rot[i], k = this.fat[i], o = REST[i], q = this.pos[i], a = i * 12; M[a] = (1 - 2 * (y * y + z * z)) * k; M[a + 1] = 2 * (x * y - z * w) * k; M[a + 2] = 2 * (x * z + y * w) * k; M[a + 4] = 2 * (x * y + z * w) * k; M[a + 5] = (1 - 2 * (x * x + z * z)) * k; M[a + 6] = 2 * (y * z - x * w) * k; M[a + 8] = 2 * (x * z - y * w) * k; M[a + 9] = 2 * (y * z + x * w) * k; M[a + 10] = (1 - 2 * (x * x + y * y)) * k; M[a + 3] = q.x - M[a] * o.x - M[a + 1] * o.y - M[a + 2] * o.z; M[a + 7] = q.y - M[a + 4] * o.x - M[a + 5] * o.y - M[a + 6] * o.z; M[a + 11] = q.z - M[a + 8] * o.x - M[a + 9] * o.y - M[a + 10] * o.z; }
    const { b, w, p: P, m: Nn } = m; if (!b || !w) return; const { s: along, h: neck } = this.lay(m), H = this.H; this.bendNeck();
    for (let i = 0, j = 0, k = 0; i < m.n; i++, j += 3, k += 4) {
      const x = P[j], y = P[j + 1], z = P[j + 2], u = Nn[j], v = Nn[j + 1], t = Nn[j + 2]; let X = 0, Y = 0, Z = 0, U = 0, V = 0, T = 0;
      for (let e = 0; e < 4; e++) { const g = w[k + e]; if (!g || (b[k + e] >= 1 && b[k + e] <= 4)) continue; const a = b[k + e] * 12, f = g / 255; X += (M[a] * x + M[a + 1] * y + M[a + 2] * z + M[a + 3]) * f; Y += (M[a + 4] * x + M[a + 5] * y + M[a + 6] * z + M[a + 7]) * f; Z += (M[a + 8] * x + M[a + 9] * y + M[a + 10] * z + M[a + 11]) * f; U += (M[a] * u + M[a + 1] * v + M[a + 2] * t) * f; V += (M[a + 4] * u + M[a + 5] * v + M[a + 6] * t) * f; T += (M[a + 8] * u + M[a + 9] * v + M[a + 10] * t) * f; }
      if (neck[i]) { const q = along[i] * RINGS, r0 = Math.min(RINGS - 1, q | 0), t1 = (q - r0) * neck[i], t0 = neck[i] - t1; for (let e = 0; e < 2; e++) { const a = (r0 + e) * 12, f = e ? t1 : t0; X += (H[a] * x + H[a + 1] * y + H[a + 2] * z + H[a + 3]) * f; Y += (H[a + 4] * x + H[a + 5] * y + H[a + 6] * z + H[a + 7]) * f; Z += (H[a + 8] * x + H[a + 9] * y + H[a + 10] * z + H[a + 11]) * f; U += (H[a] * u + H[a + 1] * v + H[a + 2] * t) * f; V += (H[a + 4] * u + H[a + 5] * v + H[a + 6] * t) * f; T += (H[a + 8] * u + H[a + 9] * v + H[a + 10] * t) * f; } }
      const l = 1 / (Math.sqrt(U * U + V * V + T * T) || 1); p[j] = X; p[j + 1] = Y; p[j + 2] = Z; n[j] = U * l; n[j + 1] = V * l; n[j + 2] = T * l;
    }
  }
}
