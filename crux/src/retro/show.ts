// Events and high days: stage lights and their beams, speakers, the band's gear, flags, bunting, the
// podium, the mirrorball when the place is buzzing, and the balloons for opening day.
import { ACT_BY_ID, gigTempo } from '../content/acts';
import { stageKit, type EventRT } from '../sim/events';
import { entrancePoints, isOwned } from '../sim/layout';
import { buzzing } from '../sim/play';
import type { Sim } from '../sim/sim';
import { wallFrame } from '../climbing/wallFrame';
import { V3, clamp } from '../util/math';
import type { Bits } from './bits';
import { dim, ink, turnA, turnB } from './iso';
import type { Live } from './live';
import type { Puppet } from './people';
import { pic } from './pics';
import type { Room } from './room';

const FLAGS = [ink(255, 126, 52), ink(255, 240, 212), ink(34, 176, 176), ink(255, 200, 60), ink(236, 70, 56), ink(90, 150, 240)], STEEL = ink(90, 98, 118), STEEL_L = ink(150, 160, 182), DARK = ink(34, 36, 46), WHITE = ink(255, 255, 255), CORD = ink(120, 112, 100);
type Kit = ReturnType<typeof stageKit>; type P = { x: number; y: number; d: number };
interface Set { kit: Kit; t: number; pod: number; seen: number; beams: { from: V3; to: V3; c: number; side: number }[]; rug: boolean; beat: number }
/** how somebody facing (nx, nz) looks from here: which of an item's four pictures */
const side = (R: Room, nx: number, nz: number) => { const a = turnA(R.turn, nx, nz), b = turnB(R.turn, nx, nz); let best = 0, most = -9; for (let k = 0; k < 4; k++) { const f = [[0, 1], [1, 0], [0, -1], [-1, 0]][k], s = turnA(0, f[0], f[1]) * a + turnB(0, f[0], f[1]) * b; if (s > most) { most = s; best = k; } } return best; };
export class Show {
  private sets = new Map<EventRT, Set>(); private t = 0; private ball = 0; private parties = 0;
  step(dt: number, sim: Sim, views: Map<number, Puppet>, bits: Bits) {
    this.t += dt; if (sim.party && sim.party.n !== this.parties) { this.parties = sim.party.n; if (dt) bits.confetti(sim.party.x, 1.2, sim.party.z); }
    this.ball = clamp(this.ball + (buzzing(sim) ? dt : -dt) / 2.6, 0, 1);
    for (const e of [...this.sets.keys()]) if (!sim.events.includes(e)) this.sets.delete(e);
    for (const e of sim.events) {
      const v = e.venue; if (!v) continue; let s = this.sets.get(e); const act = e.act ? ACT_BY_ID[e.act] : undefined;
      if (!s) {
        const kit = stageKit(sim, v), r = { x: v.nz, z: -v.nx }; s = { kit, t: 0, pod: 0, seen: 0, beams: [], rug: !!act, beat: 0 }; const own = act ? ink(((act.color >> 16) & 255) * 0.75 + 64, ((act.color >> 8) & 255) * 0.75 + 64, (act.color & 255) * 0.75 + 64) : ink(120, 224, 248);
        for (const k of kit) if (k.light) for (const o of [-0.42, 0.42]) { const warm = (k.s > 0) === (o > 0); s.beams.push({ from: new V3(k.light.x + r.x * o, 3.5, k.light.z + r.z * o), to: new V3(v.x, 1.5, v.z), c: warm ? ink(255, 196, 104) : own, side: k.s * (warm ? 1 : 2) }); } this.sets.set(e, s);
      }
      s.t += dt; const live = ['welcome', 'talk', 'demo', 'final', 'race', 'podium', 'songs'].includes(e.phase), star = live ? views.get(e.star) : undefined, h = star?.on ? star.pelvisWorld(new V3()) : null, gig = act ? (sim.time * gigTempo(e)) / 60 : 0;
      for (const b of s.beams) {
        const roam = e.playing && Math.abs(b.side) > 1, a = gig * 0.4 * Math.sign(b.side), w = sim.time * 0.5 + b.side * 1.7, k = 1 - Math.exp(-dt * (roam ? 6 : 4));
        const tx = roam ? v.x + v.nx * (3 + Math.sin(a) * 2.5) + v.nz * Math.sin(a * 0.7) * 3 : h ? h.x : v.x - v.nx * 1.5 + Math.sin(w) * v.w * 0.35 * Math.abs(v.nz), tz = roam ? v.z + v.nz * (3 + Math.sin(a) * 2.5) - v.nx * Math.sin(a * 0.7) * 3 : h ? h.z : v.z - v.nz * 1.5 + Math.sin(w) * v.w * 0.35 * Math.abs(v.nx), ty = roam ? 0.1 : h ? h.y : 2 + Math.cos(w * 0.7);
        b.to.x += (tx - b.to.x) * k; b.to.y += (ty - b.to.y) * k; b.to.z += (tz - b.to.z) * k;
      }
      s.pod = clamp(s.pod + (e.phase === 'podium' ? dt / 0.7 : -dt / 0.4), 0, 1);
      if (e.confetti > s.seen) { s.seen = e.confetti; for (const q of [-1, 1]) bits.confetti(v.x + v.nz * q * 2.6, 0.6, v.z - v.nx * q * 2.6); }
      if (e.playing && dt && Math.floor(gig) !== s.beat) { s.beat = Math.floor(gig); const q = e.stage?.[s.beat % (e.stage.length || 1)] ?? v; bits.note(q.x, 2.1, q.z, FLAGS[s.beat % FLAGS.length]); }
    }
  }
  private bunting(L: Live, R: Room, a: V3, b: V3, sag: number) {
    const len = a.distTo(b), n = Math.max(4, Math.round(len / 0.4)), q = (u: number): P => R.px(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u - sag * 4 * u * (1 - u) + Math.sin(this.t * 0.9 + u * 9) * 0.015, a.z + (b.z - a.z) * u); let p = q(0);
    for (let i = 1; i <= n; i++) { const e = q(i / n), c = FLAGS[i % FLAGS.length], x = (p.x + e.x) / 2, y = (p.y + e.y) / 2, d = (p.d + e.d) / 2, sw = Math.sin(this.t * 1.7 + i) * 0.8; L.line(p, e, CORD, 0, 0.05); for (let j = 0; j < 8; j++) { const w = 3 - Math.floor(j / 2.4); for (let k = -w; k <= w; k++) L.dot(Math.round(x + k + (sw * j) / 8), Math.round(y + 1 + j), d + 0.06, k === w || j === 7 ? dim(c, 0.72) : c); } p = e; }
  }
  private block(L: Live, R: Room, x: number, z: number, hw: number, hd: number, nx: number, nz: number, y0: number, y1: number, c: number) {
    const at = (a: number, o: number, y: number) => R.px(x + nz * a + nx * o, y, z - nx * a + nz * o), cs = [[-hw, hd], [hw, hd], [hw, -hd], [-hw, -hd]]; L.poly(cs.map(([a, o]) => at(a, o, y1)), dim(c, 1.15), 0.04);
    for (let i = 0; i < 4; i++) { const [a, o] = cs[i], [b, q] = cs[(i + 1) % 4], m = at((a + b) / 2 * 2, (o + q) / 2 * 2, 0), mid = at(0, 0, 0); if (m.d < mid.d) continue; L.poly([at(a, o, y0), at(b, q, y0), at(b, q, y1), at(a, o, y1)], dim(c, m.x > mid.x ? 0.68 : 0.88), 0.04); }
  }
  draw(L: Live, R: Room, sim: Sim, home: { x0: number; x1: number; z0: number; z1: number }) {
    for (const [e, s] of this.sets) {
      const v = e.venue!, act = e.act ? ACT_BY_ID[e.act] : undefined, up = (i: number) => clamp((s.t - i * 0.12) / 0.5, 0, 1), f = side(R, v.nx, v.nz), stamp = (k: string, x: number, z: number, y: number) => { const p = pic(k, f), q = R.px(x, y, z); if (p) L.put(p, Math.round(q.x), Math.round(q.y), q.d); };
      if (act && e.stage) {
        // somebody's living-room rug, then what they play
        const c = ink((act.color >> 16) & 255, (act.color >> 8) & 255, act.color & 255), P = (a: number, o: number) => R.px(v.x + v.nz * a + v.nx * (o - 0.12), 0.02, v.z - v.nx * a + v.nz * (o - 0.12)); L.poly([P(-1.25, -0.9), P(1.25, -0.9), P(1.25, 0.9), P(-1.25, 0.9)], ink(140, 44, 40), 0.03); L.poly([P(-1.1, -0.75), P(1.1, -0.75), P(1.1, 0.75), P(-1.1, 0.75)], ink(240, 214, 160), 0.032); L.poly([P(-1, -0.65), P(1, -0.65), P(1, 0.65), P(-1, 0.65)], ink(34, 60, 86), 0.034); L.poly([P(-0.8, 0), P(0, -0.52), P(0.8, 0), P(0, 0.52)], c, 0.036); L.poly([P(-0.35, 0), P(0, -0.23), P(0.35, 0), P(0, 0.23)], ink(240, 214, 160), 0.038);
        for (const q of e.stage) { if (!q) continue; const sd = Math.sign((q.x - v.x) * v.nz - (q.z - v.z) * v.nx) || 1; if (q.part === 'drums') stamp('drumkit', q.x, q.z, q.y); if (q.part === 'stand' || q.part === 'bigsuit') { const o = q.part === 'stand' ? 0.4 : 0.62, a = q.part === 'stand' ? 0 : 0.5; stamp('micstand', q.x + v.nx * o + v.nz * a, q.z + v.nz * o - v.nx * a, q.y); } if (q.part === 'guitar' || q.part === 'bass') { const x = q.x + v.nz * sd * 0.95 - v.nx * 0.55, z = q.z - v.nx * sd * 0.95 - v.nz * 0.55; if (isOwned(sim.st, x, z) && sim.nav.walkableW(x, z) && sim.nav.heightAt(x, z) < 0.05) stamp('amp', x, z, 0); } }
      }
      s.kit.forEach((k, i) => {
        if (up(i) <= 0) return; if (k.light) { const H = 3.7 * up(i), leg = 0.8 * up(i), a = R.px(k.light.x, 0, k.light.z), b = R.px(k.light.x, H, k.light.z), T = (o: number) => R.px(k.light!.x + v.nz * o, H, k.light!.z - v.nx * o); L.under(a, 9, 0.3); L.line(a, b, STEEL_L, STEEL, 0.05); for (const q of [-0.4, 0.4]) { L.line(R.px(k.light.x + v.nz * q, 0.02, k.light.z - v.nx * q), R.px(k.light.x, leg, k.light.z), STEEL, 0, 0.05); L.line(R.px(k.light.x + v.nx * q, 0.02, k.light.z + v.nz * q), R.px(k.light.x, leg, k.light.z), STEEL, 0, 0.05); } L.line(T(-0.55), T(0.55), STEEL_L, STEEL, 0.06); }
        if (k.speaker && (!k.light || Math.hypot(k.speaker.x - k.light.x, k.speaker.z - k.light.z) > 0.5)) { const { x, z } = k.speaker; if (up(i) < 1) return; this.block(L, R, x, z, 0.27, 0.24, v.nx, v.nz, 0, 0.62, DARK); this.block(L, R, x, z, 0.03, 0.03, v.nx, v.nz, 0.62, 1.2, STEEL); this.block(L, R, x, z, 0.21, 0.18, v.nx, v.nz, 1.2, 1.9, ink(48, 52, 66)); const beat = e.playing ? Math.abs(Math.sin(sim.time * 7)) : 0; if (R.px(v.nx, 0, v.nz).d > R.px(0, 0, 0).d) for (const [y, r] of [[0.31, 4], [1.42, 3], [1.74, 1.6]]) L.ball(R.px(x + v.nx * 0.25, y, z + v.nz * 0.25), r + beat * 0.7, ink(88, 96, 116), ink(20, 22, 28), 0.08); }
        if (k.flag) { const { x, z } = k.flag, H = 3.2 * up(i), c = act ? ink((act.color >> 16) & 255, (act.color >> 8) & 255, act.color & 255) : FLAGS[e.format === 'speed' ? 4 : e.format === 'comp' ? 3 : 2], a = R.px(x, 0, z); L.under(a, 7, 0.25); L.line(a, R.px(x, H, z), STEEL_L, STEEL, 0.05); const n = 10; let p: [P, P] | null = null; for (let j = 0; j <= n; j++) { const q = j / n, y = 0.4 + q * (H - 0.45), w = 0.75 * (q < 0.8 ? 0.86 + q * 0.17 : Math.sqrt(Math.max(0, 1 - ((q - 0.8) / 0.2) ** 2))), o = 0.06 * Math.sin(q * 7 + this.t * 2.2), e2: [P, P] = [R.px(x, y, z), R.px(x + v.nz * k.s * w + v.nx * o, y, z - v.nx * k.s * w + v.nz * o)]; if (p) L.poly([p[0], p[1], e2[1], e2[0]], j === 3 || j === 7 ? WHITE : j === 5 ? FLAGS[3] : c, 0.06); p = e2; } }
      });
      // light in the air: brightest at the lamp, fading as it goes
      const live = e.phase !== 'podium' && !e.playing ? 0.16 : 0.26, gig = act ? (sim.time * gigTempo(e)) / 60 : 0;
      for (const b of s.beams) {
        if (up(1) < 1) continue; const A = R.px(b.from.x, b.from.y, b.from.z), B = R.px(b.to.x, b.to.y, b.to.z), dx = B.x - A.x, dy = B.y - A.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, w0 = 3, w1 = 17, k = live * (e.playing ? 0.75 + 0.6 * Math.pow(0.5 + 0.5 * Math.cos(gig * Math.PI), 3) : 1); L.ball(A, 4, b.c, DARK, 0.1);
        L.poly([{ x: A.x + nx * w0, y: A.y + ny * w0, d: A.d }, { x: B.x + nx * w1, y: B.y + ny * w1, d: B.d }, { x: B.x - nx * w1, y: B.y - ny * w1, d: B.d }, { x: A.x - nx * w0, y: A.y - ny * w0, d: A.d }], (x, y, z) => { const t = clamp(((x - A.x) * dx + (y - A.y) * dy) / (l * l), 0, 1), o = Math.abs((x - A.x) * nx + (y - A.y) * ny) / (w0 + (w1 - w0) * t); if (o > 0.72 && (x + y) & 1) return; L.wash(x, y, z + 0.4, b.c, k * (1.15 - t * 0.7) * (o > 0.5 ? 0.6 : 1)); });
        const g = R.px(b.to.x, 0.02, b.to.z); for (let j = -8; j <= 8; j++) for (let i = -17; i <= 17; i++) if (Math.hypot(i / 17, j / 8) < 1) L.wash((g.x + i) | 0, (g.y + j) | 0, g.d + 0.05 + j * 0.05, b.c, 0.3);
      }
      const tips = s.kit.filter((k) => k.light).map((k) => new V3(k.light!.x, 3.65, k.light!.z)), wl = sim.wall(v.wallId);
      if (tips.length === 2 && up(2) >= 1) { this.bunting(L, R, tips[0], tips[1], 0.6); if (wl) { const wf = wallFrame(wl), back = -(wf.pl.d - wf.baseZ + 0.7), y = Math.min(wf.height - 0.2, 5.2); for (const q of [-1, 1]) this.bunting(L, R, tips[q < 0 ? 0 : 1], new V3(v.x + v.nz * (v.w / 2) * q + v.nx * back, y, v.z - v.nx * (v.w / 2) * q + v.nz * back), 0.35); } }
      if (s.pod > 0.01) for (const [o, h, c] of [[0, 0.52, ink(255, 206, 60)], [-0.85, 0.36, ink(206, 214, 226)], [0.85, 0.24, ink(224, 146, 84)]]) this.block(L, R, v.x + v.nz * o, v.z - v.nx * o, 0.41, 0.39, v.nx, v.nz, 0, h * s.pod, c);
    }
    if (this.ball > 0) this.mirror(L, R, sim, home); if (sim.st.day < 2 && sim.st.walls.length) this.opening(L, R, sim, home);
  }
  private mirror(L: Live, R: Room, sim: Sim, B: { x0: number; x1: number; z0: number; z1: number }) {
    const H = Math.min(sim.st.lot.height ?? 6, 6.5), k = this.ball * this.ball * (3 - 2 * this.ball), x = (B.x0 + B.x1) / 2, z = (B.z0 + B.z1) / 2, y = H + 1.5 - k * 2.6, c = R.px(x, y, z), r = 13, LI = [ink(255, 210, 122), ink(143, 227, 255), ink(255, 159, 196), ink(201, 255, 176), ink(255, 244, 220)]; L.line(R.px(x, y + 3, z), c, DARK, 0, 3);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const e = Math.hypot(i, j); if (e > r) continue; if (e > r - 1.2) { L.dot((c.x + i) | 0, (c.y + j) | 0, c.d + 3, ink(40, 44, 60)); continue; } const w = Math.sqrt(1 - (j / r) ** 2), u = Math.floor((Math.asin(clamp(i / r / w, -1, 1)) + this.t * 0.5) * 6), v = Math.floor((Math.asin(j / r) + 2) * 5), g = Math.abs(Math.sin(u * 12.9 + v * 7.3 + Math.floor(this.t * 3))); L.dot((c.x + i) | 0, (c.y + j) | 0, c.d + 3, g > 0.93 ? WHITE : dim(ink(176, 190, 214), 0.55 + 0.55 * g - (i + j) / 70)); }
    // spots of light wandering over the floor
    const ca = Math.cos(this.t * 0.24), sa = Math.sin(this.t * 0.24); for (let q = 0; q < 90; q++) { const v = -0.97 + 0.85 * ((q * 0.754877) % 1), a = ((q * 0.56984) % 1) * 6.2832, s = Math.sqrt(1 - v * v), dx = Math.cos(a) * s, dz = Math.sin(a) * s, t = y / -v, px = x + (dx * ca - dz * sa) * t, pz = z + (dx * sa + dz * ca) * t; if (px < B.x0 || px > B.x1 || pz < B.z0 || pz > B.z1 || !isOwned(sim.st, px, pz)) continue; const g = R.px(px, 0.02, pz), n = 5 + t * 0.35; for (let j = -n / 2; j <= n / 2; j++) for (let i = -n; i <= n; i++) if (Math.hypot(i / n, (j * 2) / n) < 1) L.wash((g.x + i) | 0, (g.y + j) | 0, g.d + 0.25, LI[q % 5], 0.42 * k * (0.6 + 0.4 * Math.sin(this.t * 2 + q * 1.7))); }
  }
  private opening(L: Live, R: Room, sim: Sim, B: { x0: number; x1: number; z0: number; z1: number }) {
    const st = sim.st, ep = entrancePoints(st), n = ep.normal, sd = Math.abs(n.x) > 0, H = Math.min((st.lot.height ?? 6) - 0.75, 4.2);
    for (let k = 0; k < 2; k++) { const d = 3.2 + k * 3.4, ax = sd ? ep.door.x - n.x * d : B.x0 + 0.15, az = sd ? B.z0 + 0.15 : ep.door.z - n.z * d, bx = sd ? ax : B.x1 - 0.15, bz = sd ? B.z1 - 0.15 : az; if (!isOwned(st, (ax + bx) / 2, (az + bz) / 2)) continue; const m = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / 6)); for (let i = 0; i < m; i++) this.bunting(L, R, new V3(ax + ((bx - ax) * i) / m, H, az + ((bz - az) * i) / m), new V3(ax + ((bx - ax) * (i + 1)) / m, H, az + ((bz - az) * (i + 1)) / m), 0.6);
      // where the wall it hangs from is cut away, a cane holds it up instead
      for (const [x, z, qx, qz] of [[ax, az, bx - ax, bz - az], [bx, bz, ax - bx, az - bz]]) { const l = Math.hypot(qx, qz) || 1; if (turnA(R.turn, qx / l, qz / l) + turnB(R.turn, qx / l, qz / l) < 0) { const a = R.px(x, 0.5, z), b = R.px(x, H + 0.12, z); L.line(a, b, CORD, 1, 0.03); L.ball(b, 1.6, FLAGS[k], DARK, 0.05); } } }
    const r = sd ? { x: 0, z: 1 } : { x: 1, z: 0 }; for (const s of [-1, 1]) {
      const bx = ep.door.x - n.x + r.x * s * 1.65, bz = ep.door.z - n.z + r.z * s * 1.65; if (!sim.nav.walkableW(bx, bz) || st.objects.some((o) => o.type.includes('desk') && Math.hypot(o.x + 0.5 - bx, o.z + 0.5 - bz) < 3.2)) continue; const g = R.px(bx, 0.05, bz); L.under(g, 7, 0.25); L.ball(g, 2.5, FLAGS[4], DARK, 0.05);
      for (let i = 0; i < 5; i++) { const a = i * 1.257 + s, t = this.t * 0.8 + i * 1.3 + s, p = R.px(bx + Math.cos(a) * 0.3 + Math.sin(t) * 0.06, 1.72 + (i % 3) * 0.24, bz + Math.sin(a) * 0.3 + Math.cos(t * 0.8) * 0.06), c = FLAGS[(i * 2 + (s > 0 ? 1 : 0)) % FLAGS.length]; L.line(g, { x: p.x, y: p.y + 7, d: p.d }, CORD, 0, 0.04); for (let y = -8; y <= 8; y++) for (let x = -6; x <= 6; x++) { const e = Math.hypot(x / 6.2, y / 7.6); if (e <= 1) L.dot(Math.round(p.x) + x, Math.round(p.y) + y, p.d + 0.1, e > 0.86 ? dim(c, 0.55) : x < -1 && x > -4 && y < -2 && y > -6 ? WHITE : x > 2 ? dim(c, 0.82) : c); } L.dot(Math.round(p.x), Math.round(p.y) + 8, p.d + 0.1, dim(c, 0.55)); }
    }
  }
}
