// Little people for the flat view: big heads, bright clothes, three tones and a dark outline. How they
// stand and move is worked out by the same Mover the 3D game uses (src/character/mover.ts), so whatever
// somebody can do in 3D they do here too; this file only decides how the skeleton is drawn. What they
// are holding comes from held.json, which scripts/sprites.mjs makes from the 3D models.
import type { Appearance } from '../character/appearance';
import { drawHead, headLook, HW, type HeadPic } from './head';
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
  return { skin, hair: c255(ap.hair, 1.3), top: ap.swim && !ap.body.female ? skin : top, sleeve: bare || ap.swim ? skin : top, legs, shin: ap.bottom === 'shorts' || ap.swim ? skin : legs, shoe: ap.swim ? skin : c255(climbing ? ap.climbShoe : ap.streetShoe), hat: ap.headwear === 'none' ? null : c255(ap.headwearColor), ap, h: ap.body.height, k: long ? 1.1 : 1, wide: 1.1 + ap.body.build * 0.42, discs: ap.sequins?.map((c) => c255(c)) ?? null };
}


const W = 112, H = 128, AX = 56, AY = 92, LIFT = 0.85;
const zb = new Float32Array(W * H), cb = new Uint32Array(W * H), pb = new Uint8Array(W * H);
/** which part of somebody a pixel belongs to, so there can be a line where an arm crosses a body */
const TORSO = 5, HEAD = 6, THING = 7; let part = 0;
/** how far the body reaches on each row, arms or no arms */
const span = new Int16Array(H * 2);
/** the part of the sheet that has been drawn on, so the empty rest needn't be looked at */
let bx0 = 0, by0 = 0, bx1 = W - 1, by1 = H - 1; const reach = (x0: number, y0: number, x1: number, y1: number) => { if (x0 < bx0) bx0 = Math.max(0, x0); if (y0 < by0) by0 = Math.max(0, y0); if (x1 > bx1) bx1 = Math.min(W - 1, x1); if (y1 > by1) by1 = Math.min(H - 1, y1); };
const R2 = Math.SQRT1_2, C30 = Math.sqrt(3) / 2;
const LX = -0.42, LYY = 0.72, LZ = 0.55;
export const tone = (col: ArrayLike<number>, nx: number, ny: number, nz: number) => { const q = nx * LX + ny * LYY + nz * LZ, k = q > 0.62 ? 1.14 : q > 0.12 ? 0.95 : 0.7; return ink((col[0] * k) | 0, (col[1] * k) | 0, (col[2] * k) | 0); };
const num = (n: number): RGB => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
const CLOUD = HELD as unknown as Record<string, { pal: RGB[]; at: number[] }>, STEP = 0.021;
/** little things are drawn bigger than life, or nobody would know what they were */
const BIG: Record<string, number> = { phone: 1.45, cup: 1.4, mic: 1.4, brush: 1.4, stick: 1.2, slice: 1.4, pouch: 1.2, shoes: 1.2, bottle: 1.3, helmet: 1.2, drill: 1.3, clipboard: 1.15, trophy: 1.3 };
/** drawn by hand below, because they have to fit a rounder body than the 3D one */
export const FITTED = /^(harness|helmet|leg|chalk|racked|knot|biner|device|badge|towel|crampon|placardT|strap|hung)/;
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
  readonly facing = { view: 0, roll: 0 }; private heads = new Map<string, HeadPic>();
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
  /** what shows when only their legs do */
  get trousers() { const k = this.dye; return { legs: k.legs, shin: k.shin, shoe: k.shoe }; }
  away() { super.away(); this.fresh = true; }
  /** Draw them as they are now. `turn` is which way round the gym is. */
  paint(turn: number, a?: Pick<Agent, 'anim' | 'animVar'>): Spr {
    bx0 = W; by0 = H; bx1 = by1 = 0; zb.fill(-1e9); cb.fill(0); pb.fill(0); for (let y = 0; y < H; y++) { span[y * 2] = W; span[y * 2 + 1] = -1; }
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
      reach(x0, y0, x1, y1); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - AX, py = AY - y - 0.5, t = Math.max(0, Math.min(1, ((px - A[0]) * dx + (py - A[1]) * dy) / l2)), r = a + (b - a) * t, ex = px - A[0] - dx * t, ey = py - A[1] - dy * t, d = r * r - ex * ex - ey * ey; if (d < 0) continue;
        const n = Math.sqrt(d), z = A[2] + (C[2] - A[2]) * t + n / PPM + push, i = y * W + x; if (z <= zb[i]) continue; zb[i] = z; pb[i] = part; const c = sparkle && discs ? discs[(x * 7 + y * 5) % discs.length] : col; if (part === TORSO) cb[i] = ink(c[0] | 0, c[1] | 0, c[2] | 0); else if (part && part < TORSO) { const al = l2 > 1 ? (ex * dx + ey * dy) / l2 : 0, k = ((ex - al * dx) * 0.8 - (ey - al * dy) * 0.6) / r; cb[i] = k > 0.34 ? ink((c[0] * 0.78) | 0, (c[1] * 0.76) | 0, (c[2] * 0.8) | 0) : ink(c[0] | 0, c[1] | 0, c[2] | 0); } else cb[i] = tone(c, ex / r, soft < 1 ? 0.3 + (ey / r) * soft : ey / r, n / r); if (part === TORSO) { if (x < span[y * 2]) span[y * 2] = x; if (x > span[y * 2 + 1]) span[y * 2 + 1] = x; }
      }
    };
    /** something that goes all the way round a limb or a waist */
    const band = (b: number, y: number, rx: number, rz: number, r: number, col: RGB, n = 10, z0 = 0, x0 = 0) => { let p = on(b, x0 + rx, y, z0); for (let i = 1; i <= n; i++) { const a = (i / n) * Math.PI * 2, q = on(b, x0 + Math.cos(a) * rx, y, z0 + Math.sin(a) * rz); limb(p, q, r, r, col); p = q; } };

    // ---------- legs and arms, joint to joint
    const fat = 0.084 * (0.9 + 0.1 * w), ar = 0.063 * kit.k, bare = kit.shin !== kit.legs;
    for (const i of [0, 1] as const) {
      const T = i ? B.thighR : B.thighL, hip = J(T), knee = J(T + 1), ank = J(T + 2), A = i ? B.armR : B.armL, sh = J(A), el = J(A + 1), wr = J(A + 2), palm = on(A + 2, 0, -0.07 * S, 0);
      part = 1 + i; limb(hip, knee, fat * 1.16, fat, kit.legs); limb(knee, ank, bare ? fat * 0.8 : fat, bare ? fat * 0.7 : fat * 0.88, bare ? kit.shin : kit.legs);
      limb(on(T + 2, 0, -0.04 * S, -0.035), on(T + 2, 0, -0.05 * S, 0.105 * S), 0.057, 0.05, kit.shoe, 0.01);
      if (this.wearing(i ? 'crampR' : 'crampL')) limb(on(T + 2, 0, -0.095 * S, -0.05), on(T + 2, 0, -0.095 * S, 0.15), 0.022, 0.022, [190, 204, 216], 0.02);
      const short = !ap.swim && (ap.top === 'tee' || ap.top === 'staff'); part = 3 + i; if (short) { limb(mix(sh, el, 0.66), el, ar * 0.94, ar * 0.95, kit.skin); limb(sh, mix(sh, el, 0.6), ar * 1.26, ar * 1.2, kit.sleeve, 0.02, true); } else limb(sh, el, ar * 1.22, ar, kit.sleeve, 0, true);
      limb(el, wr, ar * 0.95, ar * 0.8, kit.k > 1 ? kit.sleeve : kit.skin, 0, true); limb(wr, palm, 0.044, 0.05, kit.skin, 0.01);
    }
    // ---------- the body: slices from the hips to the shoulders, each turned with its own bone
    part = TORSO; const g = 1.02 + 0.1 * w, sho = J(B.armL), shr = J(B.armR), slice = (b: number, y: number, half: number, r: number, col: RGB, z = 0) => limb(on(b, -half, y, z), on(b, half, y, z), r, r, col, 0, col === kit.top, 0.12);
    slice(B.pelvis, 0, 0.082 * w, 0.1 * g, kit.legs); slice(B.pelvis, 0.07 * S, 0.078 * w, 0.1 * g * kit.k, kit.top); slice(B.spine, 0.03 * S, 0.08 * w, 0.102 * g * kit.k, kit.top); slice(B.chest, 0, 0.09 * w, 0.108 * g * kit.k, kit.top); slice(B.chest, 0.1 * S, 0.1 * w, 0.106 * g * kit.k, kit.top);
    limb(mix(sho, shr, 0.08), mix(sho, shr, 0.92), 0.086 * g * kit.k, 0.082 * g * kit.k, kit.top, 0, true, 0.5);
    if (ap.dress) { const k = mix(J(B.shinL), J(B.shinR), 0.5), p = mix(J(B.pelvis), k, 0.62); limb(J(B.pelvis), p, 0.15 * g, 0.2 * g, kit.top, 0.01); limb(on(B.chest, -0.1, -0.1, 0), on(B.chest, 0.1, -0.1, 0), 0.03, 0.03, c255(ap.topAccent), 0.09); }
    if (ap.coat === 'puffer') for (const [b, y] of [[B.pelvis, 0.05], [B.spine, 0.03], [B.chest, 0.02], [B.chest, 0.12]] as const) band(b, y * S, 0.19 * w, 0.125 * g, 0.012, kit.top.map((v) => v * 0.72) as RGB, 12);
    else if (ap.coat && [7, 0, 1].includes(this.facing.view)) limb(on(B.pelvis, 0, 0.05, 0.1 * g), on(B.chest, 0, 0.14, 0.1 * g), 0.02, 0.02, c255(ap.topAccent), 0.03);
    if (ap.top === 'hoodie') limb(on(B.neck, -0.05, -0.01, -0.1), on(B.neck, 0.05, -0.01, -0.1), 0.075, 0.075, kit.top); if (ap.collar) limb(on(B.neck, -0.05, -0.025, 0.03), on(B.neck, 0.05, -0.025, 0.03), 0.045, 0.045, c255(ap.collar), 0.005);

    // ---------- what they're wearing for climbing
    part = THING; const har = this.worn('harness');
    if (har) { const [m, acc] = KIT[this.kit].map(num), p = har.pos; band(B.pelvis, p.y + 0.055 * S, 0.178 * w, 0.118 * g, 0.026, vivid(m, 1.5), 12, p.z); band(B.pelvis, p.y + 0.09 * S, 0.172 * w, 0.112 * g, 0.012, vivid(acc, 1.5), 12, p.z); for (const [k, b] of [['strap-1', B.thighL], ['strap1', B.thighR]] as const) { const l = this.worn(k); if (l) band(b, l.pos.y, 0.088, 0.088, 0.018, vivid(m, 1.5), 8); } }
    const bag = [...this.gear.values()].find((p) => p.key === 'chalk' && p.on); if (bag) { const [m, acc] = BAGS[+bag.src.slice(5)] ?? BAGS[0]; limb(on(B.pelvis, 0, -0.06, -0.17 * g), on(B.pelvis, 0, 0.02, -0.17 * g), 0.05, 0.056, vivid(num(m), 1.5)); limb(on(B.pelvis, -0.03, 0.055, -0.17 * g), on(B.pelvis, 0.03, 0.055, -0.17 * g), 0.03, 0.03, [255, 255, 255]); if (!har) band(B.pelvis, 0.06 * S, 0.175 * w, 0.115 * g, 0.012, num(acc), 12); }
    if (this.worn('biner') || this.worn('device')) limb(on(B.pelvis, 0, -0.02, 0.16), on(B.pelvis, 0, -0.07, 0.17), 0.026, 0.026, this.worn('device') ? [70, 150, 235] : [225, 230, 240], 0.05);
    const knot = this.worn('knot'); if (knot) { this.gearAt(knot, at, rq); limb([at.x, at.y - 0.02, at.z], [at.x, at.y + 0.04, at.z], 0.032, 0.026, knot.src === 'knot' ? [255, 122, 60] : [66, 170, 236], 0.05); }
    if (this.worn('towel')) { const c = [[250, 244, 230], [40, 160, 160], [226, 120, 60]][this.id % 3] as RGB; band(B.neck, -0.02, 0.12, 0.1, 0.038, c, 8); for (const x of [-0.1, 0.1]) limb(on(B.neck, x, -0.03, 0.07), on(B.chest, x, 0, 0.13), 0.038, 0.034, c); }
    if (this.worn('badge') && [7, 0, 1].includes(this.facing.view)) this.spot(cam(...on(B.chest, 0.07, 0.06 * S, 0.13 * g)), [255, 255, 255], 2);

    // ---------- the head: one of a set of drawings (head.ts), picked by which way it's facing and pinned on by the neck
    part = HEAD; const L = rig.layout, hc = V3.sub(L.headCenter, L.joints[B.head], new V3()), O = cam(...on(B.head, hc.x, hc.y, hc.z)), ax = (x: number, y: number, z: number): P3 => { const q = cam(...on(B.head, hc.x + x, hc.y + y, hc.z + z)); return [(q[0] - O[0]) / PPM, (q[1] - O[1]) / PPM, q[2] - O[2]]; };
    const F = ax(0, 0, 1), U = ax(0, 1, 0), was = this.facing;
    // it only changes to the next drawing when it has clearly turned that far, so nobody's head flickers between two
    // (the way the shoulders would face if the head were level, so leaning right back or lying down doesn't turn it round)
    const Fy = F[1] * C30 + F[2] * 0.5, Uy = U[1] * C30 + U[2] * 0.5, hx = F[0] * Uy - U[0] * Fy, hg = (F[2] * C30 - F[1] * 0.5) * Uy - (U[2] * C30 - U[1] * 0.5) * Fy;
    let turn8 = Math.atan2(hx, hg) / (Math.PI / 4) - was.view; turn8 -= Math.round(turn8 / 8) * 8; if (Math.abs(turn8) > 0.62) was.view = (((Math.round(was.view + turn8) % 8) + 8) % 8);
    // drawings aren't tilted a little, which would smear them: they stay upright, and only go over when the whole body is lying down
    const nk = cam(...J(B.neck)), hd = cam(...J(B.head)), hp = cam(...J(B.pelvis)), bx = nk[0] - hp[0], by = nk[1] - hp[1]; if (Math.hypot(bx, by) > 5) { let k = Math.atan2(bx, by) / (Math.PI / 2) - was.roll; k -= Math.round(k / 4) * 4; if (Math.abs(k) > 0.66) was.roll = (((Math.round(was.roll + k) % 4) + 4) % 4); }
    const tip = Math.asin(Math.max(-1, Math.min(1, U[2]))) - Math.PI / 6, nod = tip > 0.3 ? 1 : tip < -0.3 ? -1 : 0;
    const lid = this.worn('helmet'), shut = !this.mood && (this.t * 0.31 + this.seed) % 1 < 0.035, open = this.mood > 0.5 || !!a && (TALK.has(a.anim) || a.anim === 'talk' && a.animVar >= 10) && Math.sin(this.t * 11 + this.seed) > -0.1, key = `${was.view}|${nod}|${shut ? 1 : 0}${open ? 1 : 0}${lid ? 1 : 0}${this.mood > 0.5 ? 1 : this.mood < -0.3 ? 2 : 0}`;
    let pic = this.heads.get(key); if (!pic) this.heads.set(key, (pic = drawHead(headLook(ap, c255, kit.skin, kit.hat, lid ? (lid.color ? [lin(lid.color[0]), lin(lid.color[1]), lin(lid.color[2])] : [240, 92, 48]) : null), { view: was.view, nod, shut, open, glad: this.mood > 0.5, sad: this.mood < -0.3 })));
    // pinned a little above the bottom of the neck; a head bent forward goes with its skull, but never leaves its neck
    const lean = Math.max(-3, Math.min(3, (hd[0] - nk[0]) * 0.6)), X0 = Math.round(AX + nk[0] + lean - 0.5), Y0 = Math.round(AY - (was.roll ? (nk[1] + hd[1]) / 2 : Math.max(nk[1], hd[1] - 5)) - 1), z0 = was.roll ? hd[2] : Math.max(nk[2], hd[2] - 0.02);
    const mid = Math.floor(pic.ax); for (const q of pic.on) {
      const c = pic.c[q], u = (q % HW) - mid, v = Math.floor(q / HW) - pic.ay, X = X0 + (was.roll === 0 ? u : was.roll === 1 ? -v : was.roll === 2 ? -u : v), Y = Y0 + (was.roll === 0 ? v : was.roll === 1 ? u : was.roll === 2 ? -v : -u); if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const z = z0 + pic.d[q] * 0.2, i = Y * W + X; if (z > zb[i]) { zb[i] = z; cb[i] = c; pb[i] = HEAD; if (X < bx0 || X > bx1 || Y < by0 || Y > by1) reach(X, Y, X, Y); }
    }

    this.tidy(); this.crease();
    // ---------- and what's in their hands
    for (const p of this.gear.values()) {
      if (!p.on) continue; const cl = p.src === 'helmet' || p.src === 'hood' /* it's drawn on the head as a hat */ ? undefined : CLOUD[p.src]; this.gearAt(p, at, rq);
      if (p.src.startsWith('placardT')) { const c = INKS[+p.src.slice(8) % 6]; for (const s of [-1, 1]) for (let r = 0; r < 4; r++) for (let x = -0.24; x < 0.24; x += 0.024) if ((Math.floor(x * 60) + r * 3) % 5) { v0.set(x, 1.12 - r * 0.09, 0.012 + s * 0.03).applyQ(rq).add(at); const q = cam(v0.x, v0.y, v0.z); this.spot(q, c, 1); } continue; }
      if (!cl) continue; const k = STEP * (BIG[p.src] ?? 1), [kx, ky, kz] = p.size, tint = p.color, A = cl.at;
      for (let i = 0; i < A.length; i += 4) { v0.set(A[i] * k * kx, A[i + 1] * k * ky, A[i + 2] * k * kz).applyQ(rq).add(at); const c = cl.pal[A[i + 3]], q = cam(v0.x, v0.y, v0.z); this.spot(q, tint ? [(c[0] * lin(tint[0])) >> 8, (c[1] * lin(tint[1])) >> 8, (c[2] * lin(tint[2])) >> 8] : c, k > STEP * 1.1 ? 2 : 1); }
    }
    return (this.spr = outline());
  }
  /** What a hand would clean up afterwards: bumps of a pixel or two on the edge of an arm or a leg come off, and notches are filled. */
  private tidy() {
    const X0 = Math.max(2, bx0), X1 = Math.min(W - 3, bx1), Y0 = Math.max(2, by0), Y1 = Math.min(H - 3, by1), limb = (i: number) => pb[i] > 0 && pb[i] <= TORSO, off = (i: number) => { cb[i] = 0; pb[i] = 0; zb[i] = -1e9; };
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const i = y * W + x;
      if (!cb[i]) { const l = limb(i - 1), r = limb(i + 1), u = limb(i - W), d = limb(i + W); if ((u && d && (l || r)) || (l && r && (u || d))) { const n = l ? i - 1 : r ? i + 1 : u ? i - W : i + W; cb[i] = cb[n]; zb[i] = zb[n]; pb[i] = pb[n]; } continue; }
      if (!limb(i)) continue;
      if (!cb[i - W]) { if ((!cb[i - 1] || !cb[i + 1]) && (!cb[i + W] || (!cb[i + W + W] && (!cb[i - 1] && !cb[i + W - 1] || !cb[i + 1] && !cb[i + W + 1])))) { if (cb[i + W] && limb(i + W)) off(i + W); off(i); } }
      else if (!cb[i + W] && !cb[i - 1] && (!cb[i + 1] || !cb[i + 2])) { if (cb[i + 1] && !cb[i + W + 1] && limb(i + 1)) { off(i + 1); off(i); } else if (!cb[i + 1]) off(i); }
    }
  }
  /** a body lit from one side, then a dark line wherever one part of somebody passes in front of another */
  private crease() {
    const X0 = Math.max(1, bx0), X1 = Math.min(W - 2, bx1), Y0 = Math.max(1, by0), Y1 = Math.min(H - 2, by1);
    const dark = (i: number, k: number) => { const c = cb[i]; cb[i] = ink(((c & 255) * k) | 0, (((c >> 8) & 255) * k) | 0, (((c >> 16) & 255) * k) | 0); };
    for (let y = Y0; y <= Y1; y++) { const a = span[y * 2], b = span[y * 2 + 1]; if (b < a) continue; const edge = b - Math.round((b - a) * 0.26); for (let x = edge + 1; x <= b; x++) if (pb[y * W + x] === TORSO) dark(y * W + x, 0.8); }
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const i = y * W + x, p = pb[i]; if (!p || p === HEAD || p === THING) continue; for (const n of [i - 1, i + 1, i - W, i + W]) { const q = pb[n] & 15; if (q && q !== p && q !== THING && q !== TORSO && zb[n] > zb[i] + 0.03) { pb[i] |= 16; break; } } }
    // a line needs company: single dark specks are left out
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const i = y * W + x; if (!(pb[i] & 16)) continue; let n = 0; for (const o of [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1]) if (pb[i + o] & 16) n++; if (n > 1) dark(i, 0.6); }
  }
  private worn(key: string): Prop | null { const p = this.gear.get(key); return p?.on ? p : null; }
  private wearing(key: string) { return !!this.worn(key); }
  private spot(q: P3, c: ArrayLike<number>, n: number) { const x = Math.floor(AX + q[0]), y = Math.floor(AY - q[1]), z = q[2] + 0.03; reach(x, y, x + n, y + n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const o = Y * W + X; if (z <= zb[o]) continue; zb[o] = z; cb[o] = ink(c[0], c[1], c[2]); } }
}
/** where one joint of an animal is, carried along by the joint it hangs from */
export interface Joint { p: V3; q: Q; k: number }
export function joint(on: Joint | null, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, k = 1): Joint {
  const q = new Q().setEuler(rx, ry, rz); if (!on) return { p: new V3(x, y, z), q, k }; return { p: new V3(x * on.k, y * on.k, z * on.k).applyQ(on.q).add(on.p), q: new Q().mulQ(on.q, q), k: on.k * k };
}
/** Something put together from baked parts, seen from where the camera is. Lit from above, like the rest. */
export function sculpture(parts: { src: string; at: Joint; k?: [number, number, number] }[], turn: number, yaw: number): Spr {
  bx0 = by0 = 0; bx1 = W - 1; by1 = H - 1; zb.fill(-1e9); cb.fill(0); const cy = Math.cos(yaw), sy = Math.sin(yaw);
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
  let x0 = W, x1 = 0, y0 = H, y1 = 0; for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) if (cb[y * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < x0) return { w: 1, h: 1, ax: 0, ay: 0, c: new Uint32Array(1), d: new Float32Array(1) };
  x0--; y0--; const w = x1 - x0 + 2, h = y1 - y0 + 2, col = new Uint32Array(w * h), d = new Float32Array(w * h);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : cb[y * W + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = x + x0, Y = y + y0, i = y * w + x, k = at(X, Y); if (k) { col[i] = k; d[i] = zb[Y * W + X]; continue; }
    for (let e = 0; e < 4; e++) { const dx = e === 0 ? 1 : e === 1 ? -1 : 0, dy = e === 2 ? 1 : e === 3 ? -1 : 0, q = at(X + dx, Y + dy); if (!q) continue; col[i] = ink(((q & 255) * 0.28) | 0, (((q >> 8) & 255) * 0.24) | 0, (((q >> 16) & 255) * 0.32) | 0); d[i] = zb[(Y + dy) * W + X + dx]; break; }
  }
  return { w, h, ax: AX - x0, ay: AY - y0, c: col, d };
}
