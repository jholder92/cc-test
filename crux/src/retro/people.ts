// Little people for the flat view: big heads, short legs, three tones and a dark outline. Each is
// drawn afresh about ten times a second from a few rounded limbs, so everything the simulation
// can have somebody do has a pose, and everybody keeps their own hair, clothes and shoes.
import type { Appearance } from '../character/appearance';
import type { AnimKind } from '../sim/agentTypes';
import { PPM, ink, turnA, turnB, vivid, type Spr } from './iso';

export type P3 = [number, number, number];
/** Joint positions in metres from the feet, x to the person's right, z ahead of them. */
export interface Pose { hip: P3; neck: P3; head: P3; hands: [P3, P3]; feet: [P3, P3]; knee: P3; elbow: P3; prop?: string; shut?: boolean }
type RGB = [number, number, number];
interface Kit { skin: RGB; hair: RGB; top: RGB; sleeve: RGB; legs: RGB; shin: RGB; shoe: RGB; hat: RGB | null; ap: Appearance; h: number; k: number; wide: number; harness: boolean }

const c255 = (c: ArrayLike<number>, k = 1.35): RGB => vivid([c[0] * 255, c[1] * 255, c[2] * 255], k);
export function kitOf(ap: Appearance, climbing: boolean, harness: boolean): Kit {
  const skin = c255(ap.skin, 1.2), top = c255(ap.topColor), legs = c255(ap.bottomColor), bare = ap.top === 'tank' || ap.top === 'sportsbra';
  const long = ap.top === 'longsleeve' || ap.top === 'hoodie' || !!ap.coat;
  return { skin, hair: c255(ap.hair, 1.3), top: ap.swim && !ap.body.female ? skin : top, sleeve: bare || ap.swim ? skin : top, legs, shin: ap.bottom === 'shorts' || ap.swim ? skin : legs, shoe: ap.swim ? skin : c255(climbing ? ap.climbShoe : ap.streetShoe), hat: ap.headwear === 'none' ? null : c255(ap.headwearColor), ap, h: ap.body.height, k: long ? 1.1 : 1, wide: 0.9 + ap.body.build * 0.45, harness };
}

const s = Math.sin, c = Math.cos;
/** What a body does for each thing the simulation says somebody is up to. `t` is seconds, `walk` 0 to 1 round the stride. */
export function poseFor(anim: AnimKind | 'stand', t: number, walk: number, h: number, seat: number, v: number, carry: string): Pose {
  const L = h * 0.44, T = h * 0.3, step = Math.floor(t * 8) / 8;
  const p: Pose = { hip: [0, L, 0], neck: [0, L + T, 0], head: [0, L + T + 0.21, 0.02], hands: [[-0.25, L + 0.02, 0.05], [0.25, L + 0.02, 0.05]], feet: [[-0.09, 0.05, 0], [0.09, 0.05, 0]], knee: [0, 0, 1], elbow: [0, -0.3, -1] };
  const lift = (y: number) => { p.hip[1] += y; p.neck[1] += y; p.head[1] += y; for (const q of p.hands) q[1] += y; };
  const sit = (y: number, reach = 0.4) => { const d = y + 0.1 - p.hip[1]; lift(d); p.feet = [[-0.1, Math.max(0.05, y - 0.42), reach], [0.1, Math.max(0.05, y - 0.42), reach]]; p.hands = [[-0.17, y + 0.2, 0.26], [0.17, y + 0.2, 0.26]]; p.knee = [0, 1, 0.8]; };
  const Y = L + T, near = (i: 0 | 1, x: number, y: number, z: number) => { p.hands[i] = [x, y, z]; };
  switch (anim) {
    case 'walk': { const a = walk * Math.PI * 2, q = s(a) * 0.24; p.feet = [[-0.08, 0.05 + Math.max(0, c(a)) * 0.1, q], [0.08, 0.05 + Math.max(0, -c(a)) * 0.1, -q]]; if (carry === 'none') p.hands = [[-0.25, L + 0.04, -q * 0.9], [0.25, L + 0.04, q * 0.9]]; else p.hands = [[-0.13, L + 0.2, 0.27], [0.13, L + 0.2, 0.27]]; lift(Math.abs(s(a)) * -0.03); break; }
    case 'sit': case 'shoes': case 'recover': case 'present': sit(seat || 0.45); if (anim === 'shoes') { p.neck = [0, (seat || 0.45) + 0.5, 0.2]; p.head = [0, (seat || 0.45) + 0.68, 0.3]; near(0, -0.08, 0.25 + 0.04 * s(t * 9), 0.36); near(1, 0.12, 0.25 - 0.04 * s(t * 9), 0.36); } else if (anim === 'sit' && s(step * 0.7 + v) > 0.4) near(1, 0.22, (seat || 0.45) + 0.42 + 0.06 * s(t * 5), 0.24); break;
    case 'eat': case 'drink': if (seat > 0) sit(seat); near(1, 0.08, (seat > 0 ? p.head[1] - 0.12 : Y + 0.08) - (s(t * 2.4) > 0 ? 0 : 0.24), 0.22); p.prop = 'cup'; break;
    case 'deskStaff': case 'desk': if (seat > 0) sit(seat); near(0, -0.12, p.hip[1] + 0.3 + 0.03 * s(t * 17), 0.34); near(1, 0.12, p.hip[1] + 0.3 + 0.03 * c(t * 15), 0.34); break;
    case 'toilet': sit(0.42, 0.34); break;
    case 'matsit': case 'yoga': sit(0.02, 0.62); p.hip[1] = 0.13; p.neck[1] = 0.13 + T; p.head[1] = p.neck[1] + 0.2; p.feet = [[-0.14, 0.06, 0.55], [0.14, 0.06, 0.55]]; if (anim === 'yoga') { near(0, -0.3, p.neck[1] + 0.45 * Math.max(0, s(t)), 0.1); near(1, 0.3, p.neck[1] + 0.45 * Math.max(0, s(t)), 0.1); } else { near(0, -0.24, 0.1, -0.12); near(1, 0.24, 0.1, -0.12); } break;
    case 'phone': case 'selfie': near(1, 0.12, Y - 0.04 + (anim === 'selfie' ? 0.22 : 0), 0.28); if (anim === 'phone') p.head[2] += 0.05; p.prop = 'phone'; break;
    case 'talk': case 'instruct': case 'sign': near(1, 0.24, Y - 0.12 + 0.12 * s(t * 5 + v), 0.24); if (s(t * 1.3 + v) > 0.2) near(0, -0.24, Y - 0.16 + 0.1 * s(t * 6), 0.22); if (anim === 'instruct') near(1, 0.2, Y + 0.24, 0.3); break;
    case 'cheer': case 'wave': case 'chant': case 'podium': near(1, 0.24, Y + 0.34 + 0.08 * s(t * 12), 0.06); if (anim !== 'wave') near(0, -0.24, Y + 0.34 + 0.08 * c(t * 12), 0.06); if (anim === 'cheer') lift(Math.max(0, s(t * 10)) * 0.07); if (anim === 'chant') p.prop = 'placard'; break;
    case 'highfive': near(1, 0.12, Y + 0.3, 0.3); break;
    case 'belay': near(0, -0.07, Y - 0.02 + 0.12 * s(t * 4), 0.26); near(1, 0.12, L + 0.14 - 0.1 * s(t * 4), 0.2); p.head[2] -= 0.07; break;
    case 'clean': near(0, -0.05, L + 0.34, 0.24 + 0.1 * s(t * 4)); near(1, 0.12, L + 0.1, 0.2 + 0.16 * s(t * 4)); p.neck[2] = 0.08; p.head[2] = 0.13; p.prop = 'mop'; break;
    case 'setting': case 'inspect': near(1, 0.12, Y + 0.12 + 0.05 * s(t * 14), 0.36); near(0, -0.12, Y - 0.05, 0.3); p.prop = anim === 'setting' ? 'drill' : undefined; break;
    case 'barista': case 'pizza': case 'wash': case 'fill': case 'restock': case 'browse': case 'take': case 'foosball': case 'arcade': case 'mirror': near(0, -0.14, L + 0.3 + 0.07 * s(t * 5), 0.32); near(1, 0.14, L + 0.3 + 0.07 * c(t * 4.3), 0.32); break;
    case 'stretch': case 'mime': case 'routine': near(0, -0.3 + 0.1 * s(t * 1.6), Y + 0.25 * s(t * 1.6), 0.1); near(1, 0.3, Y + 0.25 * c(t * 1.6), 0.1); p.neck[0] = 0.06 * s(t * 1.6); p.head[0] = 0.09 * s(t * 1.6); break;
    case 'strength': case 'ring': { const q = 0.5 + 0.5 * s(t * 2.6); near(0, -0.27, Y - 0.2 + 0.52 * q, 0.1); near(1, 0.27, Y - 0.2 + 0.52 * q, 0.1); p.prop = 'weights'; break; }
    case 'hang': case 'pullup': case 'dangle': { const q = anim === 'pullup' ? 0.5 + 0.5 * s(t * 1.8) : 0, y = 2.26 - (Y + 0.4) + q * 0.36; lift(y); near(0, -0.2, 2.32, 0.06); near(1, 0.2, 2.32, 0.06); p.feet = [[-0.07, y + 0.08, -0.05 + 0.05 * s(t * 2)], [0.07, y + 0.08, -0.12]]; p.knee = [0, 0, 1]; break; }
    case 'tread': case 'ladder': { const q = s(t * 3) * 0.2; lift(0.3); near(0, -0.18, Y + 0.45 + q, 0.26); near(1, 0.18, Y + 0.45 - q, 0.26); p.feet = [[-0.13, 0.42 - q, 0.24], [0.13, 0.42 + q, 0.24]]; p.knee = [0, 0.4, 0.6]; p.elbow = [0, -1, 0]; break; }
    case 'slack': near(0, -0.48, Y + 0.12 * s(t * 3), 0); near(1, 0.48, Y - 0.12 * s(t * 3), 0); p.feet = [[0, 0.06, 0.16], [0, 0.06, -0.14]]; p.neck[0] = 0.05 * s(t * 3); break;
    case 'slide': sit(0, 0.5); near(0, -0.25, Y * 0.8, 0.1); near(1, 0.25, Y * 0.8, 0.1); break;
    case 'plunge': lift(-0.62); p.hands = [[-0.36, 0.72, 0.05], [0.36, 0.72, 0.05]]; p.feet = [[-0.1, 0.06, 0.1], [0.1, 0.06, 0.1]]; break;
    case 'sing': near(1, 0.05, Y + 0.08, 0.18); near(0, -0.34, Y + 0.12 + 0.2 * s(t * 2.2), 0.12); p.prop = 'mic'; break;
    case 'guitar': near(0, -0.34, L + 0.3, 0.17); near(1, 0.1, L + 0.12 + 0.06 * s(t * 16), 0.2); p.prop = 'guitar'; break;
    case 'drums': sit(0.5, 0.35); near(0, -0.22, 0.85 + 0.14 * s(t * 15), 0.4); near(1, 0.22, 0.85 + 0.14 * c(t * 15), 0.4); break;
    case 'dance': case 'bigsuit': near(0, -0.3, Y - 0.05 + 0.25 * s(t * 7), 0.12); near(1, 0.3, Y - 0.05 - 0.25 * s(t * 7), 0.12); lift(-0.03 + 0.03 * s(t * 14)); p.hip[0] = 0.05 * s(t * 7); break;
    case 'bow': p.neck = [0, L + 0.18, 0.22]; p.head = [0, L + 0.16, 0.42]; near(0, -0.2, L - 0.1, 0.26); near(1, 0.2, L - 0.1, 0.26); break;
    case 'film': case 'boom': near(0, -0.12, Y + 0.05, 0.24); near(1, 0.16, Y + 0.05, 0.2); p.prop = anim === 'film' ? 'camera' : 'boom'; break;
    default: if (anim === 'spectate' && seat > 0) sit(seat); if (carry !== 'none') { near(0, -0.13, L + 0.2, 0.27); near(1, 0.13, L + 0.2, 0.27); } else if (s(step * 0.6 + v * 2) > 0.7) near(1, 0.13, Y - 0.1, 0.2);
  }
  if (!p.prop && carry !== 'none') p.prop = carry;
  p.shut = (t * 0.31 + v) % 1 < 0.035;
  return p;
}

const W = 84, H = 116, AX = 42, AY = 86;
const zb = new Float32Array(W * H), cb = new Uint32Array(W * H);
/** view directions: right, up and towards you, each as (a, b, height) */
const R2 = Math.SQRT1_2, C30 = Math.sqrt(3) / 2;
const LX = -0.42, LYY = 0.72, LZ = 0.55;
const tone = (col: RGB, nx: number, ny: number, nz: number) => { const q = nx * LX + ny * LYY + nz * LZ, k = q > 0.62 ? 1.14 : q > 0.12 ? 0.95 : 0.7; return ink((col[0] * k) | 0, (col[1] * k) | 0, (col[2] * k) | 0); };

/** Draw somebody. `turn` is which way round the gym is, `yaw` which way they face. `world` poses are already in room directions. */
export function drawPerson(kit: Kit, pose: Pose, yaw: number, turn: number, world = false, look = yaw): Spr {
  zb.fill(-1e9); cb.fill(0);
  const cy = world ? 1 : c(yaw), sy = world ? 0 : s(yaw);
  // metres → [pixels right, pixels up, metres nearer]
  const cam = (p: P3, o: P3 = [0, 0, 0]): P3 => { const x = p[0] * cy + p[2] * sy, z = -p[0] * sy + p[2] * cy, a = turnA(turn, x, z), b = turnB(turn, x, z), g = (a + b) * R2; o[0] = (a - b) * R2 * PPM; o[1] = (p[1] * C30 - g * 0.5) * PPM; o[2] = g * C30 + p[1] * 0.5; return o; };
  const limb = (p: P3, q: P3, r0: number, r1: number, col: RGB, push = 0) => {
    const A = cam(p), B = cam(q), a = r0 * PPM, b = r1 * PPM, m = Math.max(a, b), dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy || 1e-6;
    const x0 = Math.max(0, Math.floor(AX + Math.min(A[0], B[0]) - m)), x1 = Math.min(W - 1, Math.ceil(AX + Math.max(A[0], B[0]) + m)), y0 = Math.max(0, Math.floor(AY - Math.max(A[1], B[1]) - m)), y1 = Math.min(H - 1, Math.ceil(AY - Math.min(A[1], B[1]) + m));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5 - AX, py = AY - y - 0.5, t = Math.max(0, Math.min(1, ((px - A[0]) * dx + (py - A[1]) * dy) / l2)), r = a + (b - a) * t, ex = px - A[0] - dx * t, ey = py - A[1] - dy * t, d = r * r - ex * ex - ey * ey; if (d < 0) continue;
      const n = Math.sqrt(d), z = A[2] + (B[2] - A[2]) * t + n / PPM + push, i = y * W + x; if (z <= zb[i]) continue; zb[i] = z; cb[i] = tone(col, ex / r, ey / r, n / r);
    }
  };
  const mid = (a: P3, b: P3, l1: number, l2: number, bend: P3): P3 => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d = Math.max(0.02, Math.hypot(dx, dy, dz)), e = Math.min(d, (l1 + l2) * 0.999), x = (l1 * l1 - l2 * l2 + e * e) / (2 * e), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)), u = [dx / d, dy / d, dz / d], k = bend[0] * u[0] + bend[1] * u[1] + bend[2] * u[2], v = [bend[0] - u[0] * k, bend[1] - u[1] * k, bend[2] - u[2] * k], m = Math.hypot(v[0], v[1], v[2]) || 1; return [a[0] + u[0] * x + (v[0] / m) * y, a[1] + u[1] * x + (v[1] / m) * y, a[2] + u[2] * x + (v[2] / m) * y]; };
  // directions of the body itself, for poses that arrive in room directions
  const f: P3 = world ? [s(look), 0, c(look)] : [0, 0, 1], rt: P3 = world ? [c(look), 0, -s(look)] : [1, 0, 0];
  const off = (p: P3, r: number, u: number, o: number): P3 => [p[0] + rt[0] * r + f[0] * o, p[1] + u, p[2] + rt[2] * r + f[2] * o];
  const { h, ap } = kit, w = kit.wide, leg = world ? h * 0.225 : (h * 0.44 - 0.09) / 2, arm = h * 0.165, sh = 0.155 * w;
  const hipL = off(pose.hip, -0.075, 0, 0), hipR = off(pose.hip, 0.075, 0, 0), shL = off(pose.neck, -sh, -0.05, 0), shR = off(pose.neck, sh, -0.05, 0);
  for (const i of [0, 1] as const) {
    const a = i ? hipR : hipL, foot = pose.feet[i], ank: P3 = [foot[0], foot[1] + 0.05, foot[2]], k = mid(a, ank, leg, leg, world ? [f[0] * 0.3 + rt[0] * (i ? 1 : -1), 0.25, f[2] * 0.3 + rt[2] * (i ? 1 : -1)] : pose.knee);
    const fat = 0.073 * (0.9 + 0.1 * w); limb(a, k, fat * 1.12, fat, kit.legs); if (kit.shin === kit.legs) limb(k, ank, fat, fat * 0.92, kit.legs); else limb(k, ank, fat * 0.8, fat * 0.7, kit.shin);
    limb(off(foot, 0, 0.005, -0.03), off(foot, 0, 0, 0.09), 0.058, 0.052, kit.shoe, 0.01);
    const S = i ? shR : shL, hd = pose.hands[i], e = mid(S, hd, arm, arm, world ? [rt[0] * (i ? 1 : -1) * 0.6 - f[0] * 0.5, -1, rt[2] * (i ? 1 : -1) * 0.6 - f[2] * 0.5] : [i ? 0.5 : -0.5, pose.elbow[1], pose.elbow[2]]);
    const ar = 0.05 * kit.k; limb(S, e, ar * 1.2, ar, kit.sleeve); limb(e, hd, ar * 0.92, ar * 0.8, kit.k > 1 ? kit.sleeve : kit.skin); limb(hd, hd, 0.052, 0.052, kit.skin, 0.01);
  }
  // the body: a stack of slices, wide at the shoulders
  const B: [number, number, number, RGB][] = [[0.02, 0.085, 0.1, kit.legs], [0.22, 0.082, 0.1, kit.top], [0.5, 0.088, 0.105, kit.top], [0.8, 0.105, 0.105, kit.top]];
  for (const [t, wd, r, col] of B) { const m: P3 = [pose.hip[0] + (pose.neck[0] - pose.hip[0]) * t, pose.hip[1] + (pose.neck[1] - pose.hip[1]) * t, pose.hip[2] + (pose.neck[2] - pose.hip[2]) * t]; limb(off(m, -wd * w, 0, 0), off(m, wd * w, 0, 0), r * (0.9 + 0.1 * w) * kit.k, r * (0.9 + 0.1 * w) * kit.k, col); }
  if (kit.harness) { const m: P3 = [pose.hip[0], pose.hip[1] + 0.07, pose.hip[2]]; limb(off(m, -0.1 * w, 0, 0), off(m, 0.1 * w, 0, 0), 0.075, 0.075, [51, 51, 68], 0.045); }
  if (kit.harness || kit.shoe && ap.chalkBag && world) limb(off(pose.hip, 0, 0.02, -0.15), off(pose.hip, 0, 0.06, -0.15), 0.055, 0.055, c255(ap.chalkBag));
  // the head, a good deal bigger than life
  const hr = 0.192 * (h < 1.45 ? 0.96 : 1), hd = pose.head, C = cam(hd), R = hr * PPM, fx: P3 = [0, 0, 0];
  const o = cam([0, 0, 0]), ax = (v: P3): P3 => { cam(v, fx); const q: P3 = [(fx[0] - o[0]) / PPM, (fx[1] - o[1]) / PPM, fx[2] - o[2]]; return q; };
  const F = ax(f), U = ax([0, 1, 0]), S = ax(rt), st = ap.hairStyle, bald = st === 'bald', short = st === 'buzz' || st === 'crop', long = st === 'long' || st === 'waves' || st === 'bob', curly = st === 'curly';
  limb(pose.neck, hd, 0.07, 0.07, kit.skin);
  const HR = R * (curly ? 1.16 : bald || short ? 1 : 1.06);
  for (let y = Math.floor(AY - C[1] - HR); y <= Math.ceil(AY - C[1] + HR); y++) for (let x = Math.floor(AX + C[0] - HR); x <= Math.ceil(AX + C[0] + HR); x++) {
    if (x < 0 || y < 0 || x >= W || y >= H) continue; const px = x + 0.5 - AX - C[0], py = AY - y - 0.5 - C[1], d2 = px * px + py * py; let d = HR * HR - d2; if (d < 0) continue;
    let n = Math.sqrt(d) / HR, nx = px / HR, ny = py / HR, up = nx * U[0] + ny * U[1] + n * U[2], fw = nx * F[0] + ny * F[1] + n * F[2], sd = Math.abs(nx * S[0] + ny * S[1] + n * S[2]);
    const line = st === 'fringe' || st === 'bob' ? 0.3 : st === 'swept' || st === 'quiff' ? 0.5 : 0.42;
    const isHat = kit.hat && (ap.headwear === 'headband' ? up > 0.28 && up < 0.56 : up > 0.24), isHair = !bald && (up > line + (fw > 0.5 ? 0.06 : 0) || fw < (long ? 0.22 : 0.02) && up > (long ? -0.95 : short ? -0.2 : -0.45) || curly && sd > 0.75 && up > -0.3);
    let col = isHat ? kit.hat! : isHair ? kit.hair : kit.skin;
    if (!isHat && !isHair) { d = R * R - d2; if (d < 0) continue; n = Math.sqrt(d) / R; nx = px / R; ny = py / R; if (ap.facialHair !== 'none' && fw > 0.1 && (ap.facialHair === 'moustache' ? up < -0.22 && up > -0.42 && sd < 0.42 : up < -0.3)) col = ap.facialHair === 'stubble' ? kit.skin.map((v, i) => (v * 3 + kit.hair[i]) / 4) as RGB : kit.hair; }
    const z = C[2] + (n * (isHair || isHat ? HR : R)) / PPM, i = y * W + x; if (z <= zb[i]) continue; zb[i] = z; cb[i] = curly && isHair && (x * 3 + y * 5) % 7 < 2 ? tone(col.map((v) => v * 0.8) as RGB, nx, ny, n) : tone(col, nx, ny, n);
  }
  if (kit.hat && ap.headwear === 'cap') limb(off(hd, -0.07, 0.07, 0.17), off(hd, 0.07, 0.07, 0.17), 0.045, 0.045, kit.hat);
  if (st === 'ponytail' || st === 'braid') { limb(off(hd, 0, 0.1, -0.17), off(hd, 0, -0.17, -0.25), 0.06, st === 'braid' ? 0.04 : 0.028, kit.hair); } else if (st === 'bun') limb(off(hd, 0, 0.18, -0.09), off(hd, 0, 0.18, -0.09), 0.085, 0.085, kit.hair); else if (st === 'long' || st === 'waves') limb(off(hd, -0.08, -0.05, -0.1), off(hd, 0.08, -0.05, -0.1), 0.11, 0.11, kit.hair), limb(off(hd, -0.07, -0.22, -0.1), off(hd, 0.07, -0.22, -0.1), 0.075, 0.075, kit.hair);
  // eyes and mouth, if we can see them
  const dot = (r: number, u: number, col: number, hgt = 1, wid = 1) => { const n: P3 = [S[0] * r + U[0] * u + F[0] * Math.sqrt(1 - r * r - u * u), S[1] * r + U[1] * u + F[1] * Math.sqrt(1 - r * r - u * u), S[2] * r + U[2] * u + F[2] * Math.sqrt(1 - r * r - u * u)]; if (n[2] < 0.22) return; const x = Math.floor(AX + C[0] + n[0] * R), y = Math.floor(AY - C[1] - n[1] * R); for (let j = 0; j < hgt; j++) for (let k = 0; k < wid; k++) { const i = (y + j) * W + x + k; if (i > 0 && i < W * H && zb[i] < C[2] + (n[2] * R) / PPM + 0.09) cb[i] = col; } };
  const dark = ink(34, 26, 40);
  if (ap.glasses) for (const q of [-0.4, 0.4]) dot(q, 0.12, dark, 2, 2); else for (const q of [-0.36, 0.36]) dot(q, 0.1, pose.shut ? ink(kit.skin[0] * 0.6, kit.skin[1] * 0.55, kit.skin[2] * 0.55) : dark, pose.shut ? 1 : 2);
  dot(0, -0.42, ink(kit.skin[0] * 0.72, kit.skin[1] * 0.42, kit.skin[2] * 0.42), 1, 2);
  // what they're holding
  const g = pose.hands, up = (p: P3, y: number, z = 0): P3 => off(p, 0, y, z);
  switch (pose.prop) {
    case 'cup': limb(up(g[1], 0.02, 0.03), up(g[1], 0.08, 0.03), 0.045, 0.05, [255, 255, 255]); break;
    case 'phone': limb(up(g[1], 0.02, 0.02), up(g[1], 0.1, 0.02), 0.032, 0.032, [68, 85, 119]); break;
    case 'mop': case 'brush': limb(up(g[0], 0.2), [g[1][0], 0.12, g[1][2] + 0.24], 0.022, 0.022, [204, 153, 85]); limb([g[1][0] - 0.1, 0.05, g[1][2] + 0.26], [g[1][0] + 0.12, 0.05, g[1][2] + 0.26], 0.06, 0.06, [238, 238, 255]); break;
    case 'drill': limb(g[1], up(g[1], 0.02, 0.17), 0.05, 0.03, [255, 187, 0]); limb(g[1], up(g[1], -0.1), 0.03, 0.035, [51, 51, 51]); break;
    case 'weights': for (const q of g) { limb(off(q, -0.09, 0, 0), off(q, 0.09, 0, 0), 0.02, 0.02, [170, 170, 187]); for (const e of [-0.1, 0.1]) limb(off(q, e, 0, 0), off(q, e, 0, 0), 0.055, 0.055, [68, 68, 85]); } break;
    case 'placard': limb(g[1], up(g[1], 0.42), 0.018, 0.018, [187, 136, 85]); for (const y of [0.42, 0.55]) limb(off(g[1], -0.17, y, 0.02), off(g[1], 0.17, y, 0.02), 0.075, 0.075, [255, 238, 170]); break;
    case 'mic': limb(g[1], up(g[1], 0.05, -0.02), 0.03, 0.04, [51, 51, 68]); break;
    case 'guitar': limb(off(g[0], 0, 0.03, 0.03), off(g[1], 0, 0, 0.02), 0.025, 0.025, [119, 68, 34]); limb(off(g[1], -0.02, 0, 0.02), off(g[1], 0.12, -0.05, 0.02), 0.1, 0.12, [221, 85, 51]); break;
    case 'camera': limb(off(g[1], -0.06, 0.08, -0.05), off(g[1], -0.06, 0.08, 0.16), 0.08, 0.06, [51, 51, 68]); break;
    case 'boom': limb(g[1], off(g[1], -0.1, 0.5, 0.8), 0.02, 0.02, [102, 102, 119]); limb(off(g[1], -0.1, 0.48, 0.8), off(g[1], -0.1, 0.44, 0.9), 0.07, 0.07, [85, 85, 102]); break;
    case 'plate': case 'pizza': limb(off(g[0], 0.02, 0.05, 0.04), off(g[1], -0.02, 0.05, 0.04), 0.07, 0.07, pose.prop === 'pizza' ? [238, 170, 68] : [255, 255, 255]); break;
    case 'clipboard': limb(off(g[0], 0.04, 0.05, 0.03), off(g[1], -0.04, 0.05, 0.03), 0.075, 0.075, [255, 238, 204]); break;
    case 'box': case 'bag': limb(off(g[0], 0.02, 0.04, 0.06), off(g[1], -0.02, 0.04, 0.06), 0.14, 0.14, pose.prop === 'box' ? [204, 153, 102] : [68, 136, 221]); break;
    case 'shoes': limb(off(g[0], 0.02, 0, 0.05), off(g[1], -0.02, 0, 0.05), 0.06, 0.06, [238, 85, 51]); break;
    case 'trophy': limb(up(g[1], 0.02), up(g[1], 0.2), 0.03, 0.09, [255, 204, 51]); break;
    case 'rope': limb(g[0], g[0], 0.03, 0.03, [255, 238, 68]); break;
  }
  return outline();
}
/** Cut out what was drawn, with a dark line all round it. */
function outline(): Spr {
  let x0 = W, x1 = 0, y0 = H, y1 = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (cb[y * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < x0) return { w: 1, h: 1, ax: 0, ay: 0, c: new Uint32Array(1), d: new Float32Array(1) };
  x0--; y0--; const w = x1 - x0 + 2, h = y1 - y0 + 2, col = new Uint32Array(w * h), d = new Float32Array(w * h);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : cb[y * W + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x + x0, Y = y + y0, i = y * w + x, k = at(X, Y); if (k) { col[i] = k; d[i] = zb[Y * W + X]; continue; }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = at(X + dx, Y + dy); if (!q) continue; col[i] = ink(((q & 255) * 0.28) | 0, (((q >> 8) & 255) * 0.24) | 0, (((q >> 16) & 255) * 0.32) | 0); d[i] = zb[(Y + dy) * W + X + dx]; break; }
  }
  return { w, h, ax: AX - x0, ay: AY - y0, c: col, d };
}
