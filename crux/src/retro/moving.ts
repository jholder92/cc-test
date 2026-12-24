// Moving parts of walls and furniture: the freezer's curtain, fans and glass, the projector game, what
// people land in, doors and curtains that close, the treadwall's belt, steam from the sauna and plunge.
import { ROOM as ICE } from '../climbing/special';
import { DECK, RIM, SURFACE, WALK } from '../climbing/landing';
import { wallFrame, wallLocalToWorld, wallNormal, wallPoint, type WallFrame } from '../climbing/wallFrame';
import { localToWorldXZ, rotYaw, worldToLocalXZ } from '../climbing/wallGeometry';
import { OBJ_BY_ID } from '../content/objects';
import { TREAD } from '../content/extras';
import type { Sim } from '../sim/sim';
import type { ClimbWall, PlacedObject } from '../sim/types';
import { objWorldRect, wallWorldRect } from '../sim/layout';
import { town } from '../sim/town';
import { V3, clamp, hash2 } from '../util/math';
import type { Bits } from './bits';
import { dim, ink } from './iso';
import type { Live } from './live';
import type { Puppet } from './people';
import { PixelPenguin } from './pets';
import { pic } from './pics';
import { facing, type Room } from './room';
import { GLASS, freezerTop, glint } from './walls';
import { words } from './paint';

const NEON = [ink(255, 95, 138), ink(255, 211, 77), ink(77, 240, 192), ink(95, 183, 255), ink(192, 139, 255)], WHITE = ink(255, 255, 255), PANE = ink(206, 240, 255), V = new V3();
interface Lamp { x: number; y: number; z: number; c: number }
/** green to start on, blue for hands, orange for feet, red to finish */
const LED = { start: ink(70, 255, 130), hand: ink(80, 170, 255), foot: ink(255, 170, 50), top: ink(255, 70, 70) };
interface Dent { u: number; z: number; t: number }
interface Part { w: ClimbWall; f: WallFrame; D: number; strips: { u: number; a: number; v: number }[]; pet: PixelPenguin | null; dots: { u: number; s: number; c: number; age: number }[]; spots: { u: number; s: number }[]; score: number; left: number; dents: Dent[]; duck: { u: number; z: number; a: number }; wet: Map<number, string> }
const BUSY = new Set(['toilet', 'shower', 'spa_change', 'desk']);
export class Moving {
  private parts: Part[] = []; private boards: { id: number; lamps: () => Lamp[] }[] = []; private t = 0; private belt = new Map<number, number>(); private seen = new Map<number, string>(); private using: PlacedObject[] = [];
  lay(sim: Sim) {
    this.boards = sim.st.walls.filter((w) => w.type && wallFrame(w).def.style === 'board').map((w) => ({ id: w.id, lamps: this.lamps(w) }));
    const had = new Map(this.parts.map((p) => [p.w.id, p]));
    this.parts = sim.st.walls.flatMap((w) => { const f = wallFrame(w), d = f.def; if (!d.landing && !d.room && !d.game) return []; const was = had.get(w.id), n = Math.round(ICE.door / 0.13), D = f.pl.d - f.baseZ; return [{ ...(was ?? { strips: Array.from({ length: n }, (_, i) => ({ u: ICE.wall + (ICE.door * (i + 0.5)) / n, a: 0, v: 0 })), pet: null, dots: [], score: 0, left: 45, dents: [], duck: { u: w.width * 0.45, z: D * 0.62, a: 0 }, wet: new Map() }), w, f, D, spots: w.routes.flatMap((r) => r.holds.filter((h) => !h.foot && h.s > 1.1).map((h) => ({ u: h.u, s: h.s }))) }]; });
  }
  /** which holds are lit, worked out again only when somebody picks another problem or the board tilts */
  private lamps(w: ClimbWall) {
    let key = '', out: Lamp[] = []; return () => {
      const f = wallFrame(w), k = w.routes.map((r) => `${r.id}.${r.rev ?? 0}`).join() + f.key + (w.bare ? 'bare' : ''); if (k === key) return out; key = k; out = []; if (w.bare) return out;
      for (const r of w.routes) for (const i of new Set([...r.startContacts.filter((q) => q >= 0), ...r.beta.map((b) => b.hold)])) { const h = r.holds[i], p = wallPoint(f, h.u, h.s - 0.06, V), n = wallNormal(f, h.u, h.s); out.push({ x: p.x + n.x * 0.07, y: p.y + n.y * 0.07, z: p.z + n.z * 0.07, c: h.top ? LED.top : h.start ? LED.start : h.foot ? LED.foot : LED.hand }); }
      return out;
    };
  }
  private local(p: Part, x: number, z: number) { const o = { x: 0, z: 0 }; worldToLocalXZ(p.f.pl, x, z, o); return { u: p.f.pl.w - o.x, z: o.z - p.f.baseZ }; }
  private at(p: Part, u: number, y: number, z: number) { return wallLocalToWorld(p.f, u, y, z, V); }
  step(dt: number, sim: Sim, views: Map<number, Puppet>, bits: Bits) {
    if (!dt) return; this.t += dt; const st = sim.st;
    for (const p of this.parts) {
      const d = p.f.def, r = wallWorldRect(p.w);
      if (d.room) {
        const near = sim.agents.filter((a) => a.visible && a.x > r.x0 - 1 && a.x < r.x1 + 1 && a.z > r.z0 - 1 && a.z < r.z1 + 1).map((a) => ({ a, ...this.local(p, a.x, a.z) }));
        for (const s of p.strips) { let want = 0; for (const n of near) { const q = n.z - (p.D - 0.07); if (Math.abs(q) < 0.55 && Math.abs(n.u - s.u) < 0.42) want = (q > 0 ? 1 : -1) * 0.95 * (1 - Math.abs(q) / 0.8); } s.v += ((want - s.a) * 60 - s.v * 6) * dt; s.a = clamp(s.a + s.v * dt, -1.3, 1.3); }
        for (const { a, u, z } of near) if (u > 0 && u < p.w.width && z > 0 && z < p.D && Math.floor(this.t * 0.42 + a.id * 0.37) !== Math.floor((this.t - dt) * 0.42 + a.id * 0.37)) { const v = views.get(a.id); if (v?.on) { const h = v.headWorld(V); bits.breath(h.x + Math.sin(a.yaw) * 0.2, h.y, h.z + Math.cos(a.yaw) * 0.2); } }
        const pet = town(st).penguin !== undefined; if (pet !== !!p.pet) p.pet = pet ? new PixelPenguin(p.w.width, p.D) : null;
        // inside the room x runs the other way from u
        p.pet?.step(dt, near.map((n) => ({ x: p.w.width - n.u, z: n.z })), (x, z) => { const q = this.at(p, p.w.width - x, 0, z); return { x: q.x, z: q.z }; }, rotYaw(p.w.rot));
      }
      if (d.game) {
        const L = p.f.length, hands = sim.agents.filter((a) => a.climb?.wallId === p.w.id && a.visible).flatMap((a) => { const v = views.get(a.id); return v?.on ? ([-1, 1] as const).map((s) => { const h = v.palmWorld(s); return { u: this.local(p, h.x, h.z).u, s: h.y }; }) : []; });
        if ((p.left -= dt) < 0) { p.left = 45; p.score = 0; } p.dots = p.dots.filter((q) => { q.age += dt; if (q.age > 0.1 && hands.some((h) => Math.hypot(h.u - q.u, h.s - q.s) < 0.36)) { const e = wallPoint(p.f, q.u, q.s, V); bits.spark(e.x, e.y, e.z, NEON[q.c], 16); p.score += 5; sim.sound('pop', e.x, e.z); return false; } return q.age < 9; });
        while (p.dots.length < 5 + hands.length) { const q = p.spots[Math.floor(Math.random() * p.spots.length)] ?? { u: p.w.width / 2, s: Math.min(2, L) }; p.dots.push({ ...q, c: Math.floor(Math.random() * 5), age: -Math.random() * 1.5 }); }
      }
      if (d.landing) {
        const top = SURFACE[d.landing];
        for (const q of p.dents) q.t += dt; p.dents = p.dents.filter((q) => q.t < 4);
        for (const a of sim.agents) { const c = a.climb; if (!c || c.wallId !== p.w.id) continue; const k = c.drop && (c.phase === 'fall' || c.phase === 'jump') ? 'air' : c.phase; if (k !== 'air') { p.wet.delete(a.id); continue; } if (p.wet.get(a.id) === 'in') continue; const v = views.get(a.id); if (!v?.on) continue; const h = v.pelvisWorld(V); if (h.y > top + 0.35 || c.t < 0.2) continue; p.wet.set(a.id, 'in'); const q = this.local(p, h.x, h.z); p.dents.push({ u: q.u, z: q.z, t: 0 }); if (d.landing === 'pool') bits.splash(h.x, top, h.z); else if (d.landing === 'pit') bits.foam(h.x, top, h.z); else bits.puff(h.x, top, h.z, 14, 0.5, 0.3); }
        // the duck goes where the water sends it
        if (d.landing === 'pool') { const k = p.duck; let au = Math.sin(this.t * 0.23) * 0.04, az = Math.cos(this.t * 0.31) * 0.03; for (const q of p.dents) { const e = Math.hypot(k.u - q.u, k.z - q.z) || 1, s = 0.5 * Math.exp(-q.t) / (0.4 + e); au += ((k.u - q.u) / e) * s; az += ((k.z - q.z) / e) * s; } k.u = clamp(k.u + au * dt, WALK + RIM + 0.35, p.w.width - RIM - 0.35); k.z = clamp(k.z + az * dt, DECK + RIM * 0.5 + 0.3, p.D - RIM - 0.3); k.a = Math.sin(this.t * 1.3) * 1.2; }
      }
    }
    this.using = st.objects.filter((o) => { if (!BUSY.has(o.type)) return false; if (o.type === 'desk') { const d = sim.desks.get(o.id); return [d?.staff, d?.b?.staff].some((i) => { const a = sim.byId.get(i ?? -1); return a?.anim === 'deskStaff' && a.animVar !== 2; }); } return [0, 1, 2, 3].some((k) => { const who = sim.reservations.get(sim.spotKey(o, k)); return who !== undefined && !!sim.byId.get(who)?.curtain; }); });
    for (const o of st.objects) {
      if (o.type === 'treadwall') { const who = sim.reservations.get(sim.spotKey(o, 0)); if (who !== undefined && sim.byId.get(who)?.anim === 'tread') this.belt.set(o.id, (this.belt.get(o.id) ?? 0) + TREAD.speed * dt); }
      if (o.type === 'sauna' && Math.random() < dt * 2.4) { const r = objWorldRect(o, OBJ_BY_ID.sauna); bits.steam((r.x0 + r.x1) / 2, 1.9, (r.z0 + r.z1) / 2, 0.6); }
      if (o.type === 'cold_plunge' && Math.random() < dt * 1.2) { const r = objWorldRect(o, OBJ_BY_ID.cold_plunge); bits.steam((r.x0 + r.x1) / 2, 0.75, (r.z0 + r.z1) / 2, 0.5); }
      if ((o.type === 'espresso' || o.type === 'cafe_counter') && Math.random() < dt * 0.8) { const r = objWorldRect(o, OBJ_BY_ID[o.type]); bits.steam((r.x0 + r.x1) / 2, 1.35, (r.z0 + r.z1) / 2, 0.15); }
    }
    // chalk: a clap over the bag, a dip on the wall, and dust off the mats
    for (const a of sim.agents) {
      const c = a.climb, v = c && a.visible && a.anim === 'climb' ? views.get(a.id) : null; if (!c || !v?.on) continue; const k = c.t / Math.max(0.05, c.dur);
      const mark = c.phase === 'chalkup' ? (k > 0.82 ? 3 : k > 0.7 ? 2 : k > 0.63 ? 1 : 0) : c.phase === 'chalk' ? (k > 0.64 ? 1 : 0) : !c.drop && (c.phase === 'fall' || c.phase === 'jump') ? (v.pelvisWorld(V).y < 0.95 && c.t > 0.2 ? 1 : 0) : 0, id = c.phase + mark; if (this.seen.get(a.id) === id) continue; this.seen.set(a.id, id); if (!mark) continue;
      if (c.phase === 'fall' || c.phase === 'jump') { const h = v.pelvisWorld(V); bits.puff(h.x, 0.4, h.z, 14, 0.6, 0.25); } else { const h = v.palmWorld(1); bits.puff(h.x, h.y + 0.04, h.z, c.phase === 'chalkup' ? 9 : 5, 0.09, 0.35); }
    }
  }
  /** what goes under people: water, folds in the airbag, projected targets */
  under(L: Live, R: Room) {
    for (const p of this.parts) {
      const P = (u: number, y: number, z: number) => { const q = this.at(p, u, y, z); return R.px(q.x, q.y, q.z); }, d = p.f.def, W = p.w.width;
      if (d.landing === 'pool') {
        const y = SURFACE.pool + 0.015, b0 = WALK + RIM + 0.1, b1 = W - RIM - 0.1, z0 = DECK + RIM * 0.5 + 0.1, z1 = p.D - RIM - 0.1; for (let i = 0; i < W * p.D * 2; i++) { const u = b0 + 0.1 + hash2(i, 3) * (b1 - b0 - 0.2), z = z0 + hash2(i, 4) * (z1 - z0), k = (this.t * 0.35 + hash2(i, 5)) % 1, q = P(u + Math.sin(this.t * 0.6 + i) * 0.12, y, z), n = 2 + Math.floor(hash2(i, 6) * 4 * Math.sin(k * Math.PI)); for (let e = 0; e < n; e++) L.wash((q.x + e) | 0, q.y | 0, q.d + 0.03, i % 4 ? PANE : WHITE, 0.6 * Math.sin(k * Math.PI)); }
        for (const q of p.dents) for (let k = 0; k < 3; k++) { const r = (q.t - k * 0.3) * 0.9; if (r <= 0 || r > 2.6) continue; for (let a = 0; a < 60; a++) { const u = q.u + Math.cos(a * 0.105) * r, z = q.z + Math.sin(a * 0.105) * r; if (u < b0 || u > b1 || z < z0 || z > z1) continue; const e = P(u, y, z); L.wash(e.x | 0, e.y | 0, e.d + 0.04, WHITE, 0.8 * (1 - r / 2.6)); } }
        const k = p.duck, q = P(k.u, y, k.z), x = q.x | 0, b = (q.y + Math.sin(this.t * 2) * 0.8) | 0, f = Math.sin(k.a) > 0 ? 1 : -1, Yl = ink(255, 220, 50), Yd = ink(226, 168, 24), K = ink(70, 48, 8);
        ['....kkk..', '...kyyyk.', '...kyeyoo', '.k.kyyyk.', 'kykyyyyk.', 'kyyyyydk.', '.kyyyddk.', '..kkkkk..'].forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') L.dot(x + (i - 4) * f, b - 7 + j, q.d + 0.12, c === 'y' ? Yl : c === 'd' ? Yd : c === 'o' ? ink(255, 120, 40) : K); }));
      }
      if (d.landing === 'bag') for (const q of p.dents) { const k = Math.exp(-q.t * 1.6) * (0.75 + 0.25 * Math.cos(q.t * 9)), r = 0.95; for (let j = -22; j <= 22; j++) for (let i = -44; i <= 44; i++) { const e = Math.hypot(i / 44, j / 22); if (e > 1) continue; const c = P(q.u, 1.06, q.z); L.wash((c.x + i * r) | 0, (c.y + j * r) | 0, c.d + j * 0.04, e > 0.84 ? ink(255, 196, 120) : ink(140, 60, 10), k * (e > 0.84 ? 0.7 : 0.62 * (1 - e * 0.7))); } }
      if (d.game && R.fronts.get(p.w.id)) {
        const face = (u: number, s: number) => { const q = wallPoint(p.f, u, s, V); return R.px(q.x, q.y, q.z); }, H = p.f.length, NAVY = ink(24, 20, 78), line = (a: ReturnType<typeof face>, b: ReturnType<typeof face>, c: number, k: number) => { const n = Math.max(1, Math.ceil(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)))); for (let i = 0; i <= n; i++) { const t = i / n; L.wash(Math.round(a.x + (b.x - a.x) * t), Math.round(a.y + (b.y - a.y) * t), a.d + (b.d - a.d) * t + 0.12, c, k); } };
        L.poly([face(0, 0.4), face(W, 0.4), face(W, H), face(0, H)], (x, y, z) => L.wash(x, y, z, NAVY, 0.2), 0.1);
        for (let u = 0.5; u < W; u += 0.5) line(face(u, 0.4), face(u, H), NEON[3], 0.22); for (let s = 0.5 + ((this.t * 0.1) % 0.5); s < H; s += 0.5) line(face(0, s), face(W, s), NEON[3], 0.22);
        for (const q of p.dots) { if (q.age < 0) continue; const c = face(q.u, q.s), r = 5.5 * Math.min(1, q.age * 4) + Math.sin(this.t * 6 + q.u * 5) * 0.4; for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const e = Math.hypot(i, j); if (e < r - 2) L.wash((c.x + i) | 0, (c.y + j) | 0, c.d + 0.16, NEON[q.c], 0.6); else if (e < r) L.dot((c.x + i) | 0, (c.y + j) | 0, c.d + 0.16, NEON[q.c]); } if (q.age < 9) for (let a = 0; a < 26 * (1 - q.age / 9); a++) L.dot((c.x + Math.sin(a * 0.242) * 8) | 0, (c.y - Math.cos(a * 0.242) * 8) | 0, c.d + 0.16, WHITE); }
        const a = face(W, H - 0.3), b = face(0, H - 0.3), left = a.x < b.x ? a : b, right = a.x < b.x ? b : a, k = (right.y - left.y) / (right.x - left.x), say = (t: string, from: number, c: number) => { const q = words(t), x0 = from < 0 ? right.x + from - q.w : left.x + from; for (const [x, y] of q.at) { const X = Math.round(x0 + x); L.dot(X, Math.round(left.y + (X - left.x) * k) + y, left.d + ((right.d - left.d) * (X - left.x)) / (right.x - left.x) + 0.3, c); } };
        say(String(p.score).padStart(3, '0'), 6, WHITE); say(Math.ceil(p.left) + 's', -6, NEON[1]);
      }
    }
    // the light under each hold of whatever problem is up on a board
    for (const b of this.boards) {
      if (!R.fronts.get(b.id)) continue; for (const q of b.lamps()) { const c = R.px(q.x, q.y, q.z), x = Math.round(c.x), y = Math.round(c.y), z = c.d + 0.2; for (let j = -3; j <= 4; j++) for (let i = -3; i <= 4; i++) { const e = Math.hypot(i - 0.5, j - 0.5); if (e < 0.8) L.dot(x + i, y + j, z, q.c); else if (e < 3.6) L.wash(x + i, y + j, z - 0.01, q.c, e < 1.7 ? 0.62 : e < 2.6 ? 0.34 : 0.16); } }
    }
    for (const o of this.using) { const r = objWorldRect(o, OBJ_BY_ID[o.type]), s = pic(o.type + '#busy', facing(o.rot, R.turn)), q = R.px((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2); if (s) L.put(s, Math.round(q.x), Math.round(q.y), q.d + 0.035); }
  }
  belts(L: Live, R: Room, sim: Sim) {
    const HUE = [ink(255, 120, 60), ink(255, 206, 60), ink(40, 170, 170), ink(236, 74, 60), ink(90, 150, 230), ink(170, 120, 210)];
    for (const o of sim.st.objects) {
      if (o.type !== 'treadwall') continue; const def = OBJ_BY_ID.treadwall, pl = { x: o.x, z: o.z, rot: o.rot, w: def.w, d: def.d }, P = (x: number, y: number) => { const q = localToWorldXZ(pl, x, TREAD.z); return R.px(q.x, y, q.z); }, m = localToWorldXZ(pl, 1.5, TREAD.z), n = localToWorldXZ(pl, 1.5, TREAD.z + 1); if (R.px(n.x, 0, n.z).d < R.px(m.x, 0, m.z).d) continue;
      const off = this.belt.get(o.id) ?? 0, pitch = 0.42, base = Math.floor(off / pitch), C = [ink(230, 208, 170), ink(216, 190, 148)]; L.poly([P(0.22, TREAD.y0), P(2.78, TREAD.y0), P(2.78, TREAD.y1), P(0.22, TREAD.y1)], C[0], 0.05);
      for (let i = 0; i < 9; i++) { const y = TREAD.y0 + i * pitch - (off - base * pitch), a = Math.max(TREAD.y0, y), b = Math.min(TREAD.y1, y + pitch); if (b <= a) continue; L.poly([P(0.22, a), P(2.78, a), P(2.78, b), P(0.22, b)], C[(i + base) & 1], 0.055); if (y > TREAD.y0) L.line(P(0.22, y), P(2.78, y), ink(150, 120, 80), 0, 0.06); for (let k = 0; k < 6; k++) { const id = i + base, h = hash2(id * 7 + k, k * 13 + (id % 23)), yy = y + 0.14 + hash2(k, id) * 0.16; if (h < 0.32 || yy < TREAD.y0 + 0.06 || yy > TREAD.y1 - 0.06) continue; L.ball(P(0.5 + k * 0.4 + (h - 0.5) * 0.18, yy), 1.4 + h, HUE[(k + id * 5) % 6], dim(HUE[(k + id * 5) % 6], 0.5), 0.09); } }
    }
  }
  /** what goes over people: the freezer's glass and its curtain */
  over(L: Live, R: Room, dt: number) {
    for (const p of this.parts) {
      if (!p.f.def.room) continue; const W = p.w.width, D = p.D, T = ICE.wall, P = (u: number, y: number, z: number) => { const q = this.at(p, u, y, z); return R.px(q.x, q.y, q.z); }, out = P(W / 2, 0, D + 1).d > P(W / 2, 0, D).d, n = p.strips.length, w = ICE.door / n / 2 + 0.012, S = ink(190, 230, 246);
      p.pet?.draw(L, R, dt);
      for (const s of p.strips) { const y1 = ICE.doorH, dz = Math.sin(s.a) * y1, dy = (1 - Math.cos(s.a)) * y1, q = [P(s.u - w, y1, D - T / 2), P(s.u + w, y1, D - T / 2), P(s.u + w, 0.04 + dy, D - T / 2 + dz), P(s.u - w, 0.04 + dy, D - T / 2 + dz)]; L.poly(q, (x, y, z) => L.wash(x, y, z, S, 0.34), 0.02); L.line(q[1], q[2], ink(150, 204, 228), 0, 0.03); L.line(q[0], q[1], ink(120, 160, 184), 0, 0.03); }
      // glass over anybody inside
      const top = freezerTop(p.f), pane = (a: ReturnType<typeof P>, b: ReturnType<typeof P>, c: ReturnType<typeof P>, d: ReturnType<typeof P>) => L.poly([a, b, c, d], (x, y, z) => L.tint(x, y, z, GLASS, glint(x, y)));
      if (out) { const z = D - T / 2; pane(P(T + ICE.door, 0.62, z), P(W, 0.62, z), P(W, top, z), P(T + ICE.door, top, z)); pane(P(0, ICE.doorH + 0.42, z), P(T + ICE.door, ICE.doorH + 0.42, z), P(T + ICE.door, top, z), P(0, top, z)); }
      for (const u of [0.05, W - 0.05]) if (P(u + (u < 1 ? -1 : 1), 0, 1).d > P(u, 0, 1).d) pane(P(u, 0.62, 0.1), P(u, 0.62, D), P(u, top, D), P(u, top, 0.1));
      // the chillers on top
      const h = p.f.height + 0.38; for (let k = 0; k < 2; k++) { const c = P(W * (0.3 + k * 0.4), h, 0.32), a0 = this.t * 9 + k; if (R.fronts.get(p.w.id)) for (let i = 0; i < 4; i++) for (let r = 0; r < 6; r++) { const a = a0 + i * 1.571 + r * 0.12; L.dot((c.x + Math.cos(a) * r) | 0, (c.y + Math.sin(a) * r) | 0, c.d + 0.2, i & 1 ? ink(150, 176, 196) : ink(214, 232, 244)); } }
    }
  }
}
const GLYPH: Record<string, string[]> = { 0: ['###', '#.#', '#.#', '#.#', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['###', '..#', '###', '#..', '###'], 3: ['###', '..#', '.##', '..#', '###'], 4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '###', '..#', '###'], 6: ['###', '#..', '###', '#.#', '###'], 7: ['###', '..#', '..#', '.#.', '.#.'], 8: ['###', '#.#', '###', '#.#', '###'], 9: ['###', '#.#', '###', '..#', '###'] };
export function digits(L: Live, s: string, x: number, y: number, z: number, c: number) { [...s].forEach((k, n) => GLYPH[k]?.forEach((r, j) => [...r].forEach((q, i) => { if (q === '#') L.dot(x + n * 4 + i, y + j, z, c); }))); }
