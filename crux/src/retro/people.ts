// Little people for the flat view: big heads, bright clothes, three tones and a dark outline. How they
// stand and move is worked out by the same Mover the 3D game uses (src/character/mover.ts), so whatever
// somebody can do in 3D they do here too; this file only decides how the skeleton is drawn. What they
// are holding comes from held.json, which scripts/sprites.mjs makes from the 3D models.
import type { Appearance } from '../character/appearance';
import { Mover, type Prop } from '../character/mover';
import { BAGS, KIT } from '../character/kitColours';
import { computeJoints, B } from '../character/skeletonDef';
import type { Agent } from '../sim/agentTypes';
import { Q, V3 } from '../util/math';
import HELD from './held.json';
import { PPM, ink, turnA, turnB, vivid, type Spr } from './iso';

type P3 = [number, number, number];
type RGB = [number, number, number];
interface Kit { skin: RGB; hair: RGB; top: RGB; sleeve: RGB; legs: RGB; shin: RGB; shoe: RGB; hat: RGB | null; ap: Appearance; h: number; k: number; wide: number; discs: RGB[] | null }

const c255 = (c: ArrayLike<number>, k = 1.35): RGB => vivid([c[0] * 255, c[1] * 255, c[2] * 255], k);
function kitOf(ap: Appearance, climbing: boolean): Kit {
  // the palest skins would wash out to grey-white at this size, so they keep some warmth
  const pale = c255(ap.skin, 1.2), skin: RGB = [Math.min(pale[0], 252), Math.min(pale[1], pale[0] * 0.82), Math.min(pale[2], pale[0] * 0.66)], top = c255(ap.topColor), legs = c255(ap.bottomColor), bare = ap.top === 'tank' || ap.top === 'sportsbra';
  const long = ap.top === 'longsleeve' || ap.top === 'hoodie' || !!ap.coat;
  return { skin, hair: c255(ap.hair, 1.3), top: ap.swim && !ap.body.female ? skin : top, sleeve: bare || ap.swim ? skin : top, legs, shin: ap.bottom === 'shorts' || ap.swim ? skin : legs, shoe: ap.swim ? skin : c255(climbing ? ap.climbShoe : ap.streetShoe), hat: ap.headwear === 'none' ? null : c255(ap.headwearColor), ap, h: ap.body.height, k: long ? 1.1 : 1, wide: 0.9 + ap.body.build * 0.45, discs: ap.sequins?.map((c) => c255(c)) ?? null };
}


const W = 112, H = 128, AX = 56, AY = 92, LIFT = 0.85;
const zb = new Float32Array(W * H), cb = new Uint32Array(W * H);
const R2 = Math.SQRT1_2, C30 = Math.sqrt(3) / 2;
const LX = -0.42, LYY = 0.72, LZ = 0.55;
const tone = (col: ArrayLike<number>, nx: number, ny: number, nz: number) => { const q = nx * LX + ny * LYY + nz * LZ, k = q > 0.62 ? 1.14 : q > 0.12 ? 0.95 : 0.7; return ink((col[0] * k) | 0, (col[1] * k) | 0, (col[2] * k) | 0); };
const num = (n: number): RGB => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
const CLOUD = HELD as unknown as Record<string, { pal: RGB[]; at: number[] }>, STEP = 0.021;
/** little things are drawn bigger than life, or nobody would know what they were */
const BIG: Record<string, number> = { phone: 1.45, cup: 1.4, mic: 1.4, brush: 1.4, stick: 1.2, slice: 1.4, pouch: 1.2, shoes: 1.2, bottle: 1.3, helmet: 1.2, drill: 1.3, clipboard: 1.15, trophy: 1.3 };
/** drawn by hand below, because they have to fit a rounder body than the 3D one */
export const FITTED = /^(harness|leg|chalk|racked|knot|biner|device|badge|towel|crampon|placardT|strap|hung)/;
export const drawn = (src: string) => FITTED.test(src) || !!CLOUD[src];
const INKS: RGB[] = [[29, 63, 44], [194, 64, 31], [24, 58, 92], [31, 122, 77], [122, 35, 80], [34, 34, 34]];
const lin = (c: number) => Math.round(255 * Math.pow(Math.max(0, c), 1 / 2.2));

const TALK = new Set(['present', 'instruct', 'sing', 'cheer', 'chant', 'podium', 'highfive']);
const at = new V3(), rq = new Q(), v0 = new V3(), v1 = new V3();
/** One person: the shared skeleton, and a picture drawn round it whenever it moves. */
export class Puppet extends Mover {
  private dye: Kit; private climbs = false; private t = 0;
  spr: Spr | null = null; on = true; root = { isEnabled: () => this.on };
  /** the point in the room the picture is pinned to, now and at the step before */
  readonly pin = new V3(); readonly was = new V3(); fresh = true;
  /** -1 fed up, 1 delighted: only the scrapbook asks */
  mood = 0;
  constructor(ap: Appearance, id: number) {
    const b = ap.body, s = b.height / 1.75;
    super(ap, id, computeJoints({ ...b, headScale: 1.2 * s ** 0.45, shoulder: b.shoulder * 1.03, hip: b.hip * 0.98, legRatio: 0.965 * b.legRatio }));
    this.dye = kitOf(ap, false); this.ability = 0.6;
  }
  /** move on, remembering where they were so the picture can glide between */
  tick(dt: number, a: Agent, world: Parameters<Mover['update']>[2], drop = 0) {
    this.was.copy(this.pin); if ((a.shoes === 'climb') !== this.climbs) { this.climbs = !this.climbs; this.dye = kitOf(this.ap, this.climbs); }
    this.t += dt; this.update(dt, a, world); this.at.y -= drop; const r = this.rig.pelvisPos; this.toWorld(v0.set(r.x, r.y - LIFT, r.z), this.pin); if (this.fresh || this.was.distTo(this.pin) > 1.2) { this.was.copy(this.pin); this.fresh = false; }
  }
  away() { super.away(); this.fresh = true; }
  /** Draw them as they are now. `turn` is which way round the gym is. */
  paint(turn: number, a?: Pick<Agent, 'anim' | 'animVar'>): Spr {
    zb.fill(-1e9); cb.fill(0);
    const { rig, dye: kit } = this, { ap } = kit, yaw = this.at.yaw, cy = Math.cos(yaw), sy = Math.sin(yaw), pp = rig.pelvisPos, ox = pp.x, oy = pp.y - LIFT, oz = pp.z, S = rig.layout.scaleY, w = kit.wide;
    // metres from their feet → [pixels right, pixels up, metres nearer]
    const cam = (x0: number, y0: number, z0: number): P3 => { const px = x0 - ox, pz = z0 - oz, x = px * cy + pz * sy, z = -px * sy + pz * cy, a = turnA(turn, x, z), b = turnB(turn, x, z), g = (a + b) * R2, y = y0 - oy; return [(a - b) * R2 * PPM, (y * C30 - g * 0.5) * PPM, g * C30 + y * 0.5]; };
    const J = (b: number): P3 => { const p = rig.wp[b]; return [p.x, p.y, p.z]; };
    /** a point fixed to a bone */
    const on = (b: number, x: number, y: number, z: number): P3 => { v1.set(x, y, z).applyQ(rig.wr[b]).add(rig.wp[b]); return [v1.x, v1.y, v1.z]; };
    const mix = (p: P3, q: P3, t: number): P3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    const discs = kit.discs;
    const limb = (p: P3, q: P3, r0: number, r1: number, col: RGB, push = 0, sparkle = false, soft = 1) => {
      const A = cam(...p), C = cam(...q), a = r0 * PPM, b = r1 * PPM, m = Math.max(a, b), dx = C[0] - A[0], dy = C[1] - A[1], l2 = dx * dx + dy * dy || 1e-6;
      const x0 = Math.max(0, Math.floor(AX + Math.min(A[0], C[0]) - m)), x1 = Math.min(W - 1, Math.ceil(AX + Math.max(A[0], C[0]) + m)), y0 = Math.max(0, Math.floor(AY - Math.max(A[1], C[1]) - m)), y1 = Math.min(H - 1, Math.ceil(AY - Math.min(A[1], C[1]) + m));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - AX, py = AY - y - 0.5, t = Math.max(0, Math.min(1, ((px - A[0]) * dx + (py - A[1]) * dy) / l2)), r = a + (b - a) * t, ex = px - A[0] - dx * t, ey = py - A[1] - dy * t, d = r * r - ex * ex - ey * ey; if (d < 0) continue;
        const n = Math.sqrt(d), z = A[2] + (C[2] - A[2]) * t + n / PPM + push, i = y * W + x; if (z <= zb[i]) continue; zb[i] = z; cb[i] = tone(sparkle && discs ? discs[(x * 7 + y * 5) % discs.length] : col, ex / r, soft < 1 ? 0.3 + (ey / r) * soft : ey / r, n / r);
      }
    };
    /** something that goes all the way round a limb or a waist */
    const band = (b: number, y: number, rx: number, rz: number, r: number, col: RGB, n = 10, z0 = 0, x0 = 0) => { let p = on(b, x0 + rx, y, z0); for (let i = 1; i <= n; i++) { const a = (i / n) * Math.PI * 2, q = on(b, x0 + Math.cos(a) * rx, y, z0 + Math.sin(a) * rz); limb(p, q, r, r, col); p = q; } };

    // ---------- legs and arms, joint to joint
    const fat = 0.071 * (0.9 + 0.1 * w), ar = 0.049 * kit.k, bare = kit.shin !== kit.legs;
    for (const i of [0, 1] as const) {
      const T = i ? B.thighR : B.thighL, hip = J(T), knee = J(T + 1), ank = J(T + 2), A = i ? B.armR : B.armL, sh = J(A), el = J(A + 1), wr = J(A + 2), palm = on(A + 2, 0, -0.07 * S, 0);
      limb(hip, knee, fat * 1.16, fat, kit.legs); limb(knee, ank, bare ? fat * 0.8 : fat, bare ? fat * 0.7 : fat * 0.88, bare ? kit.shin : kit.legs);
      limb(on(T + 2, 0, -0.04 * S, -0.035), on(T + 2, 0, -0.05 * S, 0.105 * S), 0.057, 0.05, kit.shoe, 0.01);
      if (this.wearing(i ? 'crampR' : 'crampL')) limb(on(T + 2, 0, -0.095 * S, -0.05), on(T + 2, 0, -0.095 * S, 0.15), 0.022, 0.022, [190, 204, 216], 0.02);
      const short = !ap.swim && (ap.top === 'tee' || ap.top === 'staff'); limb(sh, el, ar * 1.22, ar, kit.sleeve, 0, true); if (short) limb(mix(sh, el, 0.72), el, ar * 0.98, ar * 0.96, kit.skin, 0.004);
      limb(el, wr, ar * 0.95, ar * 0.8, kit.k > 1 ? kit.sleeve : kit.skin, 0, true); limb(wr, palm, 0.044, 0.05, kit.skin, 0.01);
    }
    // ---------- the body: slices from the hips to the shoulders, each turned with its own bone
    const g = 0.9 + 0.1 * w, sho = J(B.armL), shr = J(B.armR), slice = (b: number, y: number, half: number, r: number, col: RGB, z = 0) => limb(on(b, -half, y, z), on(b, half, y, z), r, r, col, 0, col === kit.top, 0.12);
    slice(B.pelvis, 0, 0.082 * w, 0.1 * g, kit.legs); slice(B.pelvis, 0.07 * S, 0.078 * w, 0.1 * g * kit.k, kit.top); slice(B.spine, 0.03 * S, 0.08 * w, 0.102 * g * kit.k, kit.top); slice(B.chest, 0, 0.09 * w, 0.108 * g * kit.k, kit.top); slice(B.chest, 0.1 * S, 0.1 * w, 0.106 * g * kit.k, kit.top);
    limb(mix(sho, shr, 0.14), mix(sho, shr, 0.86), 0.082 * g * kit.k, 0.082 * g * kit.k, kit.top, 0, true, 0.5);
    if (ap.dress) { const k = mix(J(B.shinL), J(B.shinR), 0.5), p = mix(J(B.pelvis), k, 0.62); limb(J(B.pelvis), p, 0.15 * g, 0.2 * g, kit.top, 0.01); limb(on(B.chest, -0.1, -0.1, 0), on(B.chest, 0.1, -0.1, 0), 0.03, 0.03, c255(ap.topAccent), 0.09); }
    if (ap.coat === 'puffer') for (const [b, y] of [[B.pelvis, 0.05], [B.spine, 0.03], [B.chest, 0.02], [B.chest, 0.12]] as const) band(b, y * S, 0.19 * w, 0.125 * g, 0.012, kit.top.map((v) => v * 0.72) as RGB, 12);
    else if (ap.coat) limb(on(B.pelvis, 0, 0.05, 0.1 * g), on(B.chest, 0, 0.14, 0.1 * g), 0.02, 0.02, c255(ap.topAccent), 0.03);
    if (ap.top === 'hoodie') limb(on(B.neck, -0.05, -0.01, -0.1), on(B.neck, 0.05, -0.01, -0.1), 0.075, 0.075, kit.top); if (ap.top === 'staff' || ap.collar) limb(on(B.neck, -0.05, -0.025, 0.03), on(B.neck, 0.05, -0.025, 0.03), 0.045, 0.045, ap.collar ? c255(ap.collar) : [255, 255, 255], 0.005);

    // ---------- what they're wearing for climbing
    const har = this.worn('harness');
    if (har) { const [m, acc] = KIT[this.kit].map(num), p = har.pos; band(B.pelvis, p.y + 0.055 * S, 0.178 * w, 0.118 * g, 0.026, vivid(m, 1.5), 12, p.z); band(B.pelvis, p.y + 0.09 * S, 0.172 * w, 0.112 * g, 0.012, vivid(acc, 1.5), 12, p.z); for (const [k, b] of [['strap-1', B.thighL], ['strap1', B.thighR]] as const) { const l = this.worn(k); if (l) band(b, l.pos.y, 0.088, 0.088, 0.018, vivid(m, 1.5), 8); } }
    const bag = [...this.gear.values()].find((p) => p.key === 'chalk' && p.on); if (bag) { const [m, acc] = BAGS[+bag.src.slice(5)] ?? BAGS[0]; limb(on(B.pelvis, 0, -0.06, -0.17 * g), on(B.pelvis, 0, 0.02, -0.17 * g), 0.05, 0.056, vivid(num(m), 1.5)); limb(on(B.pelvis, -0.03, 0.055, -0.17 * g), on(B.pelvis, 0.03, 0.055, -0.17 * g), 0.03, 0.03, [255, 255, 255]); if (!har) band(B.pelvis, 0.06 * S, 0.175 * w, 0.115 * g, 0.012, num(acc), 12); }
    if (this.worn('biner') || this.worn('device')) limb(on(B.pelvis, 0, -0.02, 0.16), on(B.pelvis, 0, -0.07, 0.17), 0.026, 0.026, this.worn('device') ? [70, 150, 235] : [225, 230, 240], 0.05);
    const knot = this.worn('knot'); if (knot) { this.gearAt(knot, at, rq); limb([at.x, at.y - 0.02, at.z], [at.x, at.y + 0.04, at.z], 0.032, 0.026, knot.src === 'knot' ? [255, 122, 60] : [66, 170, 236], 0.05); }
    if (this.worn('towel')) { const c = [[250, 244, 230], [40, 160, 160], [226, 120, 60]][this.id % 3] as RGB; band(B.neck, -0.02, 0.12, 0.1, 0.038, c, 8); for (const x of [-0.1, 0.1]) limb(on(B.neck, x, -0.03, 0.07), on(B.chest, x, 0, 0.13), 0.038, 0.034, c); }
    if (this.worn('badge')) { const p = on(B.chest, 0.07, 0.07 * S, 0.13 * g), q = cam(...p), i = Math.floor(AY - q[1]) * W + Math.floor(AX + q[0]); if (i > 0 && i < W * H && zb[i] < q[2] + 0.07) cb[i] = 0xffffffff; }

    // ---------- the head, a good deal bigger than life
    const hr = 0.186 * (kit.h < 1.45 ? 0.96 : 1), L = rig.layout, hc = V3.sub(L.headCenter, L.joints[B.head], new V3()), hd = on(B.head, hc.x, hc.y + 0.035, hc.z), C = cam(...hd), R = hr * PPM;
    const ax = (x: number, y: number, z: number): P3 => { const q = cam(...on(B.head, hc.x + x, hc.y + 0.035 + y, hc.z + z)); return [(q[0] - C[0]) / PPM, (q[1] - C[1]) / PPM, q[2] - C[2]]; }, hat = (x: number, y: number, z: number): P3 => on(B.head, hc.x + x, hc.y + 0.035 + y, hc.z + z);
    const F = ax(0, 0, 1), U = ax(0, 1, 0), Sd = ax(1, 0, 0), st = ap.hairStyle, bald = st === 'bald', short = st === 'buzz' || st === 'crop', long = st === 'long' || st === 'waves' || st === 'bob', curly = st === 'curly';
    limb(J(B.neck), hd, 0.066, 0.066, ap.rollneck ? kit.top : kit.skin);
    const HR = R * (curly ? 1.16 : bald || short ? 1 : 1.06);
    for (let y = Math.floor(AY - C[1] - HR); y <= Math.ceil(AY - C[1] + HR); y++) for (let x = Math.floor(AX + C[0] - HR); x <= Math.ceil(AX + C[0] + HR); x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue; const px = x + 0.5 - AX - C[0], py = AY - y - 0.5 - C[1], d2 = px * px + py * py; let d = HR * HR - d2; if (d < 0) continue;
      let n = Math.sqrt(d) / HR, nx = px / HR, ny = py / HR; const up = nx * U[0] + ny * U[1] + n * U[2], fw = nx * F[0] + ny * F[1] + n * F[2], sd = Math.abs(nx * Sd[0] + ny * Sd[1] + n * Sd[2]);
      const line = st === 'fringe' || st === 'bob' ? 0.3 : st === 'swept' || st === 'quiff' ? 0.5 : 0.42;
      const isHat = kit.hat && (ap.headwear === 'headband' ? up > 0.28 && up < 0.56 : up > 0.24), isHair = !bald && (up > line + (fw > 0.5 ? 0.06 : 0) || fw < (long ? 0.22 : 0.02) && up > (long ? -0.95 : short ? -0.2 : -0.45) || curly && sd > 0.75 && up > -0.3);
      let col = isHat ? kit.hat! : isHair ? kit.hair : kit.skin;
      if (!isHat && !isHair) { d = R * R - d2; if (d < 0) continue; n = Math.sqrt(d) / R; nx = px / R; ny = py / R; if (ap.facialHair !== 'none' && fw > 0.1 && (ap.facialHair === 'moustache' ? up < -0.22 && up > -0.42 && sd < 0.42 : up < -0.3)) col = ap.facialHair === 'stubble' ? kit.skin.map((v, i) => (v * 3 + kit.hair[i]) / 4) as RGB : kit.hair; }
      const z = C[2] + (n * (isHair || isHat ? HR : R)) / PPM, i = y * W + x; if (z <= zb[i]) continue; zb[i] = z; cb[i] = curly && isHair && (x * 3 + y * 5) % 7 < 2 ? tone(col.map((v) => v * 0.8), nx, ny, n) : tone(col, nx, ny, n);
    }
    if (kit.hat && ap.headwear === 'cap') limb(hat(-0.07, 0.07, 0.17), hat(0.07, 0.07, 0.17), 0.045, 0.045, kit.hat); if (kit.hat && ap.bobble) limb(hat(0, 0.24, 0), hat(0, 0.24, 0), 0.06, 0.06, c255(ap.bobble));
    if (!this.worn('helmet')) { if (st === 'bun') limb(hat(0, 0.18, -0.09), hat(0, 0.18, -0.09), 0.085, 0.085, kit.hair); }
    if (st === 'ponytail' || st === 'braid') limb(hat(0, 0.09, -0.17), hat(0, -0.17, -0.25), 0.06, st === 'braid' ? 0.04 : 0.028, kit.hair); else if (st === 'long' || st === 'waves') { limb(hat(-0.08, -0.05, -0.1), hat(0.08, -0.05, -0.1), 0.11, 0.11, kit.hair); limb(hat(-0.07, -0.22, -0.1), hat(0.07, -0.22, -0.1), 0.075, 0.075, kit.hair); for (const q of [-1, 1]) limb(hat(q * 0.155, 0.02, -0.01), hat(q * 0.15, -0.27, 0.015), 0.05, 0.036, kit.hair); } else if (st === 'bob') for (const q of [-1, 1]) limb(hat(q * 0.155, 0.02, 0), hat(q * 0.145, -0.13, 0.03), 0.055, 0.05, kit.hair);
    // eyes and mouth, if we can see them
    const dot = (r: number, u: number, col: number, hgt = 1, wid = 1) => { const k = Math.sqrt(1 - r * r - u * u), n: P3 = [Sd[0] * r + U[0] * u + F[0] * k, Sd[1] * r + U[1] * u + F[1] * k, Sd[2] * r + U[2] * u + F[2] * k]; if (n[2] < 0.22) return; const x = Math.floor(AX + C[0] + n[0] * R), y = Math.floor(AY - C[1] - n[1] * R); for (let j = 0; j < hgt; j++) for (let q = 0; q < wid; q++) { const i = (y + j) * W + x + q; if (i > 0 && i < W * H && zb[i] < C[2] + (n[2] * R) / PPM + 0.09) cb[i] = col; } };
    const dark = ink(34, 26, 40), shut = !this.mood && (this.t * 0.31 + this.seed) % 1 < 0.035, open = this.mood > 0.5 || !!a && (TALK.has(a.anim) || a.anim === 'talk' && a.animVar >= 10) && Math.sin(this.t * 11 + this.seed) > -0.1;
    if (ap.glasses) for (const q of [-0.4, 0.4]) dot(q, 0.12, dark, 2, 2); else for (const q of [-0.36, 0.36]) dot(q, 0.1, shut ? ink(kit.skin[0] * 0.6, kit.skin[1] * 0.55, kit.skin[2] * 0.55) : dark, shut ? 1 : 2);
    dot(0, -0.42, open ? ink(140, 30, 44) : ink(kit.skin[0] * 0.72, kit.skin[1] * 0.42, kit.skin[2] * 0.42), open ? 2 : 1, 2);

    // ---------- and what's in their hands
    for (const p of this.gear.values()) {
      if (!p.on) continue; const cl = CLOUD[p.src]; this.gearAt(p, at, rq);
      if (p.src.startsWith('placardT')) { const c = INKS[+p.src.slice(8) % 6]; for (const s of [-1, 1]) for (let r = 0; r < 4; r++) for (let x = -0.24; x < 0.24; x += 0.024) if ((Math.floor(x * 60) + r * 3) % 5) { v0.set(x, 1.12 - r * 0.09, 0.012 + s * 0.03).applyQ(rq).add(at); const q = cam(v0.x, v0.y, v0.z); this.spot(q, c, 1); } continue; }
      if (!cl) continue; const k = STEP * (BIG[p.src] ?? 1), [kx, ky, kz] = p.size, tint = p.color, A = cl.at;
      for (let i = 0; i < A.length; i += 4) { v0.set(A[i] * k * kx, A[i + 1] * k * ky, A[i + 2] * k * kz).applyQ(rq).add(at); const c = cl.pal[A[i + 3]], q = cam(v0.x, v0.y, v0.z); this.spot(q, tint ? [(c[0] * lin(tint[0])) >> 8, (c[1] * lin(tint[1])) >> 8, (c[2] * lin(tint[2])) >> 8] : c, k > STEP * 1.1 ? 2 : 1); }
    }
    return (this.spr = outline());
  }
  private worn(key: string): Prop | null { const p = this.gear.get(key); return p?.on ? p : null; }
  private wearing(key: string) { return !!this.worn(key); }
  private spot(q: P3, c: ArrayLike<number>, n: number) { const x = Math.floor(AX + q[0]), y = Math.floor(AY - q[1]), z = q[2] + 0.03; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const o = Y * W + X; if (z <= zb[o]) continue; zb[o] = z; cb[o] = ink(c[0], c[1], c[2]); } }
}
/** where one joint of an animal is, carried along by the joint it hangs from */
export interface Joint { p: V3; q: Q; k: number }
export function joint(on: Joint | null, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, k = 1): Joint {
  const q = new Q().setEuler(rx, ry, rz); if (!on) return { p: new V3(x, y, z), q, k }; return { p: new V3(x * on.k, y * on.k, z * on.k).applyQ(on.q).add(on.p), q: new Q().mulQ(on.q, q), k: on.k * k };
}
/** Something put together from baked parts, seen from where the camera is. Lit from above, like the rest. */
export function sculpture(parts: { src: string; at: Joint; k?: [number, number, number] }[], turn: number, yaw: number): Spr {
  zb.fill(-1e9); cb.fill(0); const cy = Math.cos(yaw), sy = Math.sin(yaw);
  for (const { src, at: j, k = [1, 1, 1] } of parts) {
    const cl = CLOUD[src]; if (!cl) continue; const A = cl.at, m = STEP * j.k, n = m * PPM > 0.8 ? 2 : 1;
    for (let i = 0; i < A.length; i += 4) { v0.set(A[i] * m * k[0], A[i + 1] * m * k[1], A[i + 2] * m * k[2]).applyQ(j.q).add(j.p); const x = v0.x * cy + v0.z * sy, z = -v0.x * sy + v0.z * cy, a = turnA(turn, x, z), b = turnB(turn, x, z), g = (a + b) * R2, X = Math.floor(AX + (a - b) * R2 * PPM), Y = Math.floor(AY - (v0.y * C30 - g * 0.5) * PPM), d = g * C30 + v0.y * 0.5, c = cl.pal[A[i + 3]], q = ink(c[0], c[1], c[2]); for (let e = 0; e < n; e++) for (let f = 0; f < n; f++) { const xx = X + e, yy = Y + f; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const o = yy * W + xx; if (d <= zb[o]) continue; zb[o] = d; cb[o] = q; } }
  }
  const was = cb.slice(), li = (c: number, k: number) => ink((c & 255) * k, ((c >> 8) & 255) * k, ((c >> 16) & 255) * k);
  for (let i = W; i < W * (H - 1); i++) if (was[i]) cb[i] = !was[i - W] || !was[i - W - W] ? li(was[i], 1.12) : !was[i + W] ? li(was[i], 0.7) : !was[i + W + W] || !was[i + 1] ? li(was[i], 0.84) : was[i];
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
