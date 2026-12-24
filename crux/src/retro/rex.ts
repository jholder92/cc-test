// The T. rex in the pixel view. It's posed by the same bones and drawn from the same model as in 3D, only
// as a small picture that's done again sixteen times a second, like the people.
import { BONE } from '../character/rexShape';
import { fetchRex, rexPack, unpack, type Skin } from '../character/rexRig';
import { RexScene, type Placed } from '../character/rexScene';
import type { Sim } from '../sim/sim';
import { Q, V3 } from '../util/math';
import type { Bits } from './bits';
import { ink, turnA, turnB, vivid, type Spr } from './iso';
import type { Live } from './live';
import { mini } from './mini';
import type { Puppet } from './people';
import type { Room } from './room';
import { dyed, placed, solid, type Shape, type Stick } from './solid';

const TICK = 1 / 16, ROPE = ink(255, 122, 48), ROPE2 = ink(120, 44, 20), PINK = ink(255, 70, 130), PALE = ink(222, 244, 255), DARK = ink(24, 26, 40), NAME = mini('Big Lizard Recovery'), CREAM = ink(255, 246, 220);
/** what throws the shadow, tail to nose, and how wide */
const SHADE = [[BONE.tail5, 3], [BONE.tail3, 7], [BONE.tail1, 14], [BONE.hips, 18], [BONE.chest, 14], [BONE.head, 9], [BONE.jaw, 8]] as const;
type Part = { m: Skin; dye: Float32Array };
export class PixelRex {
  private act: RexScene | null = null; private own: object | null = null; private hide: Shape | null = null; private src: Skin | null = null; private kit: Record<string, Part> = {}; private spr: Spr | null = null; private due = 0; private turn = -1; private at = { x: 0, y: 0, z: 0 }; private shade: [number, number, number][] = []; private lorry: Spr | null = null; private lorryKey = '';
  draw(L: Live, R: Room, dt: number, sim: Sim, views: Map<number, Puppet>, bits: Bits) {
    const r = sim.rex; if (!r) { this.act = null; this.own = null; return; } const d = rexPack(); if (!d) { void fetchRex(); return; }
    if (!this.src) { this.src = unpack(d.rex); this.hide = { n: this.src.n, p: this.src.p.slice(), m: this.src.m.slice(), i: this.src.i, dye: dyed(this.src) }; for (const k of ['lorry', 'lorry_ramp', 'lorry_wheel'] as const) { const m = unpack(d[k]); this.kit[k] = { m, dye: dyed(m, 1.35) }; } }
    if (this.own !== r || !this.act) { this.own = r; this.act = new RexScene(); this.spr = null; } const a = this.act, floor = (x: number, z: number) => sim.nav.heightAt(x, z);
    a.update(dt, r, floor, (id) => { const v = views.get(id); return v?.on ? v.palmWorld(1) : null; }, (x, z) => sim.nav.walkableW(x, z) || floor(x, z) === 0, (f) => {
      const y = floor(f.x, f.z); if (f.kind === 'step') bits.puff(f.x, y + 0.08, f.z, 7, 0.35, 0.2); else if (f.kind === 'flop') bits.puff(f.x, y + 0.15, f.z, 18, 0.8, 0.5); else if (f.kind === 'chalk') bits.puff(f.x, f.y, f.z, 12, 0.2, 0.4); else if (f.kind === 'chips') bits.puff(f.x + f.nx * 0.2, f.y, f.z + f.nz * 0.2, 24, 0.35, 0.3);
    });
    // ---------- shadows on the floor
    { const o = R.px(r.x, 0, r.z), X = Math.round(o.x), Y = Math.round(o.y); for (const [i, j, d] of this.shade) L.wash(X + i, Y + j, o.d + d, 0xff1f1510, 0.24); }
    // ---------- the lorry, with its ramp wherever that has got to
    if (a.lorry) {
      const { x, z } = r.lorry!, key = `${R.turn}|${Math.round(r.lorry!.ramp * 12)}`; if (key !== this.lorryKey || !this.lorry) { this.lorryKey = key; const put = (k: string, q: Placed) => placed(this.kit[k].m, this.kit[k].dye, q.at, q.q, q.k); this.lorry = this.letter(solid([put('lorry', a.lorry), put('lorry_ramp', a.ramp!), ...a.wheels.map((w) => put('lorry_wheel', w))], [], x, 0, z, R.turn), R, a.lorry, x, z); }
      const c = (u: number, v: number) => new V3(u, 0.02, v).applyQ(a.lorry!.q), box = [c(-1.35, -4.7), c(1.35, -4.7), c(1.35, 4.6), c(-1.35, 4.6)].map((p) => R.px(p.x + x, 0.02, p.z + z)); L.poly(box, (X, Y, Z) => L.wash(X, Y, Z, DARK, 0.42));
      const q = R.px(x, r.lorry!.v > 0.5 && Math.sin(a.time * 21) > 0.3 ? 0.035 : 0, z); L.put(this.lorry, Math.round(q.x), Math.round(q.y), q.d);
      for (const s of [-1, 1]) { const on = Math.sin(a.time * 9 + s) > 0, b = new V3(s * 0.3, 2.74, 3.35).applyQ(a.lorry.q), p = R.px(b.x + x, b.y, b.z + z); L.ball(p, 2.2, on ? ink(255, 236, 120) : ink(255, 140, 30), ink(130, 60, 10), 0.3); if (on) for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) if (i * i + j * j < 49) L.wash(Math.round(p.x) + i, Math.round(p.y) + j, p.d + 0.3, ink(255, 190, 60), 0.16); }
    }
    // ---------- the animal itself, and whatever is sticking out of its mouth
    if (!this.spr || this.turn !== R.turn || (this.due -= dt) <= 0) {
      if (dt || !this.spr || this.turn !== R.turn) {
        this.due = TICK; this.turn = R.turn; a.rig.skin(this.src!, this.hide!.p, this.hide!.m); const sticks: Stick[] = [], v = r.mouth ? views.get(r.mouth.id) : null;
        if (v) { const m = a.rig.morsel(r), t = v.trousers, side = V3.cross(m.up, m.out).normalize(); sticks.push({ a: m.at.clone().addScaled(m.out, -0.2), b: m.at.clone().addScaled(m.out, 0.06), r0: 0.17, r1: 0.15, c: t.legs }); for (const s of [-1, 1]) { const k = Math.sin(a.time * 13 + s * 1.5), hip = m.at.clone().addScaled(side, s * 0.09), knee = hip.clone().addScaled(m.out, 0.36).addScaled(m.up, 0.17 * k + 0.05).addScaled(side, s * 0.05), foot = knee.clone().addScaled(m.out, 0.34).addScaled(m.up, -0.2 * k - 0.04), toe = foot.clone().addScaled(m.up, 0.02).addScaled(m.out, 0.03); sticks.push({ a: hip, b: knee, r0: 0.1, r1: 0.085, c: t.legs }, { a: knee, b: foot, r0: 0.082, r1: 0.07, c: t.shin }, { a: foot, b: toe.addScaled(m.up, 0.13), r0: 0.065, r1: 0.055, c: t.shoe }); } }
        this.shade = this.under(a, R, floor, r.x, r.z); this.at = { x: r.x, y: a.rig.pos[0].y, z: r.z }; this.spr = solid([this.hide!], sticks, this.at.x, this.at.y, this.at.z, R.turn);
      }
    }
    const q = R.px(r.x, this.at.y, r.z); L.put(this.spr!, Math.round(q.x), Math.round(q.y), q.d);
    // ---------- darts, ropes, and bits of the wall
    const px = (p: V3) => R.px(p.x, p.y, p.z); for (const g of [...a.darts, ...a.flying]) { const dir = new V3(0, 0, 1).applyQ(g.q), tail = px(g.at.clone().addScaled(dir, -0.3)), tip = px(g.at.clone().addScaled(dir, 0.1)); L.line(tail, tip, PALE, DARK, 0.25); L.ball(tail, 1.9, PINK, DARK, 0.3); }
    for (const p of a.ropes) L.path(p.map(px), ROPE, ROPE2, 0.12);
    for (const c of a.chips) { const p = px(c.p), v = vivid(c.col.map((k) => k * 255), 1.6), C = ink(v[0], v[1], v[2]), x = Math.round(p.x), y = Math.round(p.y); L.dot(x, y, p.d + 0.05, C); if (c.r > 0.03) { L.dot(x + 1, y, p.d + 0.05, C); L.dot(x, y + 1, p.d + 0.05, DARK); L.dot(x + 1, y + 1, p.d + 0.05, DARK); L.dot(x, y - 1, p.d + 0.05, C); L.dot(x + 1, y - 1, p.d + 0.05, C); } }
  }
  /** one shadow under the whole length of it, so it doesn't break up into spots */
  private under(a: RexScene, R: Room, floor: (x: number, z: number) => number, x: number, z: number) {
    const o = R.px(x, 0, z), had = new Map<number, number>(), P = a.rig.pos; for (let n = 0; n + 1 < SHADE.length; n++) for (let e = 0; e < 5; e++) {
      const [i, w0] = SHADE[n], [j, w1] = SHADE[n + 1], t = e / 5, X = P[i].x + (P[j].x - P[i].x) * t, Z = P[i].z + (P[j].z - P[i].z) * t, w = w0 + (w1 - w0) * t, q = R.px(X, floor(X, Z) + 0.02, Z), cx = Math.round(q.x - o.x), cy = Math.round(q.y - o.y), h = Math.ceil(w / 2); for (let v = -h; v <= h; v++) for (let u = -Math.ceil(w); u <= w; u++) if (Math.hypot(u, v * 2) <= w) { const k = (cx + u + 2048) * 4096 + cy + v + 2048, d = q.d - o.d + 0.1 + v * 0.05; if (!(had.get(k)! >= d)) had.set(k, d); }
    }
    return [...had].map(([k, d]) => [Math.floor(k / 4096) - 2048, (k % 4096) - 2048, d] as [number, number, number]);
  }
  /** the firm's name along whichever side you can see */
  private letter(s: Spr, R: Room, lorry: Placed, x: number, z: number): Spr {
    for (const e of [-1, 1]) {
      const n = new V3(e, 0, 0).applyQ(lorry.q as Q); if (turnA(R.turn, n.x, n.z) + turnB(R.turn, n.x, n.z) <= 0.1) continue; const o = R.px(x, 0, z), ends = [-2.4, 1.6].map((v) => { const p = new V3(e * 1.27, 1.0, v).applyQ(lorry.q as Q), q = R.px(p.x + x, p.y, p.z + z); return { x: q.x - o.x + s.ax, y: q.y - o.y + s.ay, d: q.d - o.d }; }).sort((a, b) => a.x - b.x), [a, b] = ends, wide = b.x - a.x, off = Math.max(0, Math.round((wide - NAME.w) / 2));
      for (const [i, j] of NAME.at) { const X = Math.round(a.x) + off + i, t = (X - a.x) / wide, Y = Math.round(a.y + (b.y - a.y) * t) + j, k = Y * s.w + X; if (X >= 0 && Y >= 0 && X < s.w && Y < s.h && s.c[k] && a.d + (b.d - a.d) * t > s.d[k] - 0.15) s.c[k] = CREAM; }
    }
    return s;
  }
}
