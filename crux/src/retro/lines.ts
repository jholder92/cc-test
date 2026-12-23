// Ropes, webbing and belay gates for the pixel view. The ropes are the very same simulated strands the
// 3D game hangs (src/world/ropePhysics.ts); here they are a pixel wide with a darker edge.
import { RopeWork, type RGB, type Strand } from '../world/ropePhysics';
import { autoAnchor, ropeAnchor } from '../climbing/anchors';
import { GATE, gateProfile, gatePose, onGate, type GatePose } from '../climbing/belayGate';
import { ropeTint, stripNo, stripOf } from '../climbing/routes';
import { wallFrame, wallLocalToWorld, wallNormal, wallPoint, type WallFrame } from '../climbing/wallFrame';
import type { ClimbSession } from '../sim/agentTypes';
import type { Sim } from '../sim/sim';
import { V3 } from '../util/math';
import { dim, ink } from './iso';
import type { Live } from './live';
import type { Puppet } from './people';
import type { Room } from './room';

const RED = ink(255, 128, 60), BLUE = ink(84, 184, 255), TAPE = ink(255, 86, 72);
interface Drawn { p: Float64Array; n: number; c: number }
class Strands extends RopeWork {
  out: Drawn[] = []; metal: { p: V3; c: number }[] = []; piles: { p: V3; c: number; k: number }[] = [];
  private ink(c: RGB, r: number) { return r > 0.012 ? TAPE : c[0] > c[2] ? RED : BLUE; }
  protected begin() { this.out.length = this.metal.length = this.piles.length = 0; }
  protected tube(s: Strand, c: RGB, r: number) { this.out.push({ p: s.p, n: s.n, c: this.ink(c, r) }); }
  protected turn(at: V3, c: RGB) { this.metal.push({ p: at.clone(), c: this.ink(c, 0) }); }
  protected coil(p: V3, _seed: number, c: RGB, size: number) { this.piles.push({ p: p.clone(), c: this.ink(c, 0), k: size }); }
  protected end() { /* drawn when the frame is */ }
}
/** One line up a wall: where it hangs from, how it hangs when nobody is on it, and its gate. */
interface Lane { strip: number; wall: number; kind: string; f: WallFrame; u: number; c: number; top: V3; idle: V3[][]; low: number; high: number; n: number }

export class Lines {
  private strands = new Strands(); private lanes: Lane[] = []; private busy = new Set<number>(); private t = 0; private wind = new Map<number, number>();
  /** after building, or resetting routes */
  lay(sim: Sim) {
    const had = new Map(this.lanes.map((l) => [l.strip, l])); this.lanes = [];
    for (const w of sim.st.walls) {
      const f = wallFrame(w), kind = f.def.discipline; if (kind !== 'toprope' && kind !== 'autobelay') continue;
      for (const r of w.routes.filter((q, i) => w.routes.findIndex((o) => o.lane[0] === q.lane[0]) === i)) {
        const u = (r.lane[0] + r.lane[1]) / 2, strip = stripOf(r), top = kind === 'autobelay' ? autoAnchor(f, u) : ropeAnchor(f, u), was = had.get(strip), idle: V3[][] = [];
        // straight down from the anchor, unless the wall below stands further out: then it lies against that
        if (kind === 'toprope') for (const side of [-1, 1]) {
          const n = 14, line: V3[] = []; let out = 0;
          const loc = (p: V3) => { const n0 = wallNormal(f, u, 0.3), o = wallPoint(f, u, 0), l = Math.hypot(n0.x, n0.z) || 1; return ((p.x - o.x) * n0.x + (p.z - o.z) * n0.z) / l; }, face: [number, number][] = []; for (let s = 0; s <= f.length; s += 0.1) { const p = wallPoint(f, u, s); face.push([p.y, loc(p)]); }
          const a = loc(top), foot = f.matH + 0.03; for (let i = 0; i <= n; i++) { const y = top.y + (foot - top.y) * (i / n), stand = Math.max(...face.filter(([q]) => Math.abs(q - y) < 0.35).map(([, o]) => o), -9) + 0.05; out = Math.max(a, stand); const k = i / n; line.push(wallLocalToWorld(f, u + side * (0.03 + k * 0.1), y, out + k * 0.06)); }
          // the tail lies along the mat
          for (let i = 1; i <= 16; i++) { const a = i * 0.52, r = 0.2 - i * 0.004; line.push(wallLocalToWorld(f, u + side * (0.13 + r * (1 - Math.cos(a)) * 0.9), foot + i * 0.002, out + 0.1 + r * Math.sin(a) + i * 0.012)); } idle.push(line);
        }
        this.lanes.push({ strip, wall: w.id, kind, f, u, c: kind === 'autobelay' ? TAPE : ropeTint(r) ? RED : BLUE, top, idle, low: was?.low ?? GATE.up, high: was?.high ?? GATE.up, n: stripNo(r) });
      }
    }
  }
  /** One step of the physics, for whoever is near enough to see. */
  step(sim: Sim, near: Map<number, Puppet>, dt: number) {
    const was = this.busy; this.busy = this.strands.update(sim, near, dt); for (const s of was) if (!this.busy.has(s)) this.wind.set(s, 1);
    for (const [k, v] of this.wind) if (v < 0.01) this.wind.delete(k); else this.wind.set(k, v * Math.exp(-dt * 0.55));
    const using = new Map<number, ClimbSession>(); for (const a of sim.agents) if (a.climb?.auto && a.anim === 'climb') { const q = sim.routeById(a.climb.routeId); if (q) using.set(stripOf(q.r), a.climb); }
    for (const l of this.lanes) if (l.kind === 'autobelay') { const s = using.get(l.strip), want = gatePose(s), m = Math.max(0.0001, dt * 7); l.low += Math.max(-m, Math.min(m, want.low - l.low)); l.high += Math.max(-m, Math.min(m, want.high - l.high)); this.clip.set(l.strip, onGate(s)); }
  }
  private clip = new Map<number, boolean>();
  draw(L: Live, R: Room, dt: number) {
    this.t += dt; const P = (p: V3) => R.px(p.x, p.y, p.z), v = new V3(), dark = (c: number) => dim(c, 0.52);
    for (const l of this.lanes) {
      if (!R.fronts.get(l.wall)) continue; // the back of a wall hides its ropes
      const blow = 0.012 + 0.16 * (this.wind.get(l.strip) ?? 0);
      if (l.kind === 'toprope') { if (!this.busy.has(l.strip)) l.idle.forEach((line, k) => { const n = line.length - 1; L.path(line.map((p, i) => { const q = i / n, s = Math.sin(this.t * 1.9 + l.u * 2 + k * 0.8 - q * 2.4) * blow * Math.sin(Math.PI * Math.min(1, q * 1.1)) * 1.4, f = l.f, e = wallLocalToWorld(f, 1, 0, 0, v), ex = e.x, ez = e.z, o = wallLocalToWorld(f, 0, 0, 0, v); return R.px(p.x + (ex - o.x) * s, p.y, p.z + (ez - o.z) * s); }), l.c, dark(l.c), 0.05); }); }
      else {
        this.gate(L, R, l); const g = gateProfile({ low: l.low, high: l.high }), a = P(l.top);
        if (this.clip.get(l.strip) !== false && !this.busy.has(l.strip)) { const end = wallLocalToWorld(l.f, l.u, g.ty, g.tz), pts: ReturnType<typeof P>[] = [], s = Math.sin(this.t * 2.3 + l.u) * blow * 0.7; for (let i = 0; i <= 12; i++) { const q = i / 12, m = V3.lerp(l.top, end, q); pts.push(R.px(m.x + s * Math.sin(q * Math.PI), m.y, m.z)); } L.path(pts, l.c, dark(l.c), 0.05); L.ball(P(end), 1.6, ink(228, 232, 240), ink(40, 44, 60), 0.08); }
        void a;
      }
    }
    for (const s of this.strands.piles) for (let k = 0; k < 3; k++) { const q = P(s.p), r = 6.5 * s.k * (1 - k * 0.22); for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283; L.dot(Math.round(q.x + Math.cos(a) * r), Math.round(q.y + Math.sin(a) * r * 0.5 - k), q.d + 0.05 + k * 0.01 + Math.sin(a) * 0.08, i % 4 ? s.c : dark(s.c)); } }
    for (const s of this.strands.out) { const pts: ReturnType<typeof P>[] = []; for (let i = 0; i < s.n; i++) pts.push(R.px(s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2])); L.path(pts, s.c, dark(s.c), 0.045); }
    for (const m of this.strands.metal) L.ball(P(m.p), 1, ink(236, 240, 248), 0, 0.07);
  }
  /** the padded triangle at the foot of an auto belay, up or folded flat */
  private gate(L: Live, R: Room, l: Lane) {
    const g = gateProfile({ low: l.low, high: l.high } as GatePose), h = GATE.half, at = (u: number, y: number, z: number) => { const p = wallLocalToWorld(l.f, l.u + u, y, z); return R.px(p.x, p.y, p.z); }, gold = l.n % 2, C1 = gold ? ink(255, 196, 40) : ink(255, 118, 58), C2 = gold ? ink(238, 170, 24) : ink(232, 90, 38), INK = ink(60, 40, 14);
    const tz = g.cz + Math.cos(l.high) * GATE.high, ty = Math.max(0.03, g.cy + Math.sin(l.high) * GATE.high), low = [at(-h, g.y0, GATE.z), at(h, g.y0, GATE.z), at(h * 0.62, g.cy, g.cz), at(-h * 0.62, g.cy, g.cz)], up = [at(-h * 0.62, g.cy, g.cz), at(h * 0.62, g.cy, g.cz), at(h * 0.22, ty, tz), at(-h * 0.22, ty, tz)];
    L.poly(low, C1, 0.05); L.poly(up, C2, 0.055); for (const q of [low, up]) for (let i = 0; i < 4; i++) L.line(q[i], q[(i + 1) % 4], INK, 0, 0.07);
    // a figure on a rope, the warning everybody knows
    const m = at(0, g.y0 + (g.cy - g.y0) * 0.55, GATE.z + (g.cz - GATE.z) * 0.55); L.ball(m, 2, INK, 0, 0.09);
  }
}
