// Simulated ropes. Every strand is a chain of points with its own momentum: it
// sags when there's slack, snaps straight when it's loaded, slides round the
// climber's body instead of through it, and lies against the wall. All ropes on
// screen are drawn as one mesh that is rebuilt each frame.
import { ropeTint, stripOf } from '../climbing/routes';
import { CLIP_IN, CLIP_OUT, onGate } from '../climbing/belayGate';
import { Mesh, MeshBuilder, PBRMaterial, Vector3, VertexBuffer, VertexData, type InstancedMesh, type Scene, type ShadowGenerator } from '@babylonjs/core';
import { V3, clamp, lerp, smooth } from '../util/math';
import { wallFrame, wallNormal, wallPoint, type WallFrame } from '../climbing/wallFrame';
import type { ClimbGeom } from '../character/climbPose';
import type { CharacterView } from '../character/characterView';
import { GROUND_PHASES, type Agent } from '../sim/agentTypes';
import { WALL_BY_ID } from '../content/walls';
import { B } from '../character/skeletonDef';
import { buildClimbGeom } from '../character/climbPose';
import type { Sim } from '../sim/sim';

type RGB = [number, number, number];
const lin = (h: number): RGB => [16, 8, 0].map((s) => (((h >> s) & 255) / 255) ** 2.2) as RGB;
const RED = lin(0xc9502f), BLUE = lin(0x2f6f8f), TAPE = lin(0x34383d);
const SIDES = 6;

/** How far out the wall stands at each height, along one lane. */
interface Profile { ox: number; oz: number; nx: number; nz: number; out: Float32Array; floor: number }
const profiles = new WeakMap<ClimbGeom, Profile>();
function profileOf(g: ClimbGeom): Profile {
  let p = profiles.get(g);
  if (p) return p;
  const f: WallFrame = g.frame, n = wallNormal(f, g.laneU, 0.3); n.y = 0; n.normalize();
  const o = wallPoint(f, g.laneU, 0), out = new Float32Array(160).fill(-9);
  for (let s = 0; s <= f.length; s += 0.05) {
    const q = wallPoint(f, g.laneU, s), i = clamp(Math.round(q.y * 10), 0, 159);
    out[i] = Math.max(out[i], (q.x - o.x) * n.x + (q.z - o.z) * n.z);
  }
  for (let i = 1; i < 160; i++) if (out[i] < -8) out[i] = out[i - 1];
  p = { ox: o.x, oz: o.z, nx: n.x, nz: n.z, out, floor: g.root.y };
  profiles.set(g, p);
  return p;
}

/** A limb, for a rope to lie against: a rounded bar between two joints. */
interface Bar { a: V3; b: V3; r: number; /** head and trunk: a climber's rope belongs between these and the wall */ core?: boolean }
/** Everybody a rope might touch, with a rough sphere round each to rule most of the rope out quickly. */
interface Body { c: V3; r: number; bars: Bar[]; climbing: boolean }

class Strand {
  p: Float64Array; q: Float64Array;
  seen = 0;
  private acc = 0;
  /** `fine`: this many metres at the first end are modelled closely, to drape round whoever is tied in there */
  constructor(public n: number, a: V3, b: V3, sag: number, private fine = 0) {
    this.p = new Float64Array(n * 3); this.q = new Float64Array(n * 3);
    this.lay(a, b, sag);
  }
  lay(a: V3, b: V3, sag: number) {
    const n = this.n;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), d = sag * 4 * u * (1 - u);
      this.p[i * 3] = lerp(a.x, b.x, u); this.p[i * 3 + 1] = lerp(a.y, b.y, u) - d; this.p[i * 3 + 2] = lerp(a.z, b.z, u);
    }
    this.q.set(this.p);
  }
  /** a tight rope that meets somebody needs a little extra length to go round them */
  private give = 0; private met = false;
  private near = 0; private segA = 0; private segB = 0;
  step(dt: number, a: V3, b: V3 | null, rest: number, wall: Profile | null, bodies: Body[]) {
    const { p, q, n } = this, H = 1 / 90, last = (n - 1) * 3;
    if (Math.abs(p[0] - a.x) + Math.abs(p[1] - a.y) + Math.abs(p[2] - a.z) > 2.5) this.lay(a, b ?? a, 0.05);
    this.acc = Math.min(this.acc + dt, H * 6);
    this.give = clamp(this.give + (this.met ? 0.35 : -0.06) * dt, 0, 0.11); this.met = false; rest += this.give;
    this.near = this.fine ? Math.floor((n - 1) * 0.6) : 0;
    this.segA = this.near ? Math.min(this.fine, rest * 0.6) / this.near : 0; this.segB = (rest - this.segA * this.near) / (n - 1 - this.near);
    while (this.acc >= H) {
      this.acc -= H;
      for (let i = 0; i < n; i++) {
        const k = i * 3, vx = (p[k] - q[k]) * 0.985, vy = (p[k + 1] - q[k + 1]) * 0.985, vz = (p[k + 2] - q[k + 2]) * 0.985;
        q[k] = p[k]; q[k + 1] = p[k + 1]; q[k + 2] = p[k + 2];
        p[k] += vx; p[k + 1] += vy - 9.81 * H * H; p[k + 2] += vz;
      }
      for (let it = 0; it < 12; it++) {
        p[0] = a.x; p[1] = a.y; p[2] = a.z;
        if (b) { p[last] = b.x; p[last + 1] = b.y; p[last + 2] = b.z; }
        // sweep alternately from each end so long ropes settle quickly
        for (let j = 0; j < n - 1; j++) {
          const i = it & 1 ? n - 2 - j : j, k = i * 3, m = k + 3;
          const dx = p[m] - p[k], dy = p[m + 1] - p[k + 1], dz = p[m + 2] - p[k + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          const seg = i < this.near ? this.segA : this.segB;
          if (d <= seg) continue; // ropes pull but never push
          const e = (d - seg) / d, wa = i === 0 ? 0 : 1, wb = i === n - 2 && b ? 0 : 1, w = wa + wb || 1;
          p[k] += dx * e * (wa / w); p[k + 1] += dy * e * (wa / w); p[k + 2] += dz * e * (wa / w);
          p[m] -= dx * e * (wb / w); p[m + 1] -= dy * e * (wb / w); p[m + 2] -= dz * e * (wb / w);
        }
        if (it % 3 === 2) { if (it > 5) for (const o of bodies) this.touch(wall, o, b ? n - 1 : n); this.collide(wall, b ? n - 1 : n); }
      }
    }
    p[0] = a.x; p[1] = a.y; p[2] = a.z;
    if (b) { p[last] = b.x; p[last + 1] = b.y; p[last + 2] = b.z; }
  }
  /** Keep every stretch of rope (not only its points) outside somebody's head, trunk, arms and legs. */
  private touch(wall: Profile | null, o: Body, end: number) {
    const p = this.p, q = this.q, R2 = o.r * o.r;
    for (let i = 0; i + 1 < this.n; i++) {
      const k = i * 3, m = k + 3, ax = p[k], ay = p[k + 1], az = p[k + 2], ux = p[m] - ax, uy = p[m + 1] - ay, uz = p[m + 2] - az, uu = ux * ux + uy * uy + uz * uz || 1e-9;
      { const t = clamp(((o.c.x - ax) * ux + (o.c.y - ay) * uy + (o.c.z - az) * uz) / uu, 0, 1), x = ax + ux * t - o.c.x, y = ay + uy * t - o.c.y, z = az + uz * t - o.c.z; if (x * x + y * y + z * z > R2) continue; }
      for (const s of o.bars) {
        // the nearest points of this stretch of rope and this limb
        const px = p[k], py = p[k + 1], pz = p[k + 2], dx = p[m] - px, dy = p[m + 1] - py, dz = p[m + 2] - pz, vx = s.b.x - s.a.x, vy = s.b.y - s.a.y, vz = s.b.z - s.a.z;
        const rx = px - s.a.x, ry = py - s.a.y, rz = pz - s.a.z, A = dx * dx + dy * dy + dz * dz || 1e-9, E = vx * vx + vy * vy + vz * vz || 1e-9, F = vx * rx + vy * ry + vz * rz, C = dx * rx + dy * ry + dz * rz, Bq = dx * vx + dy * vy + dz * vz, den = A * E - Bq * Bq;
        let u = den > 1e-9 ? clamp((Bq * F - C * E) / den, 0, 1) : 0.5, v = (Bq * u + F) / E;
        if (v < 0) { v = 0; u = clamp(-C / A, 0, 1); } else if (v > 1) { v = 1; u = clamp((Bq - C) / A, 0, 1); }
        let nx = rx + dx * u - vx * v, ny = ry + dy * u - vy * v, nz = rz + dz * u - vz * v, d = Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (d >= s.r) continue;
        if (d < s.r - 0.004) this.met = true;
        if (d < 1e-4) { nx = 0.7; ny = 0; nz = 0.7; d = 1; }
        let mx = (nx / d) * s.r - nx, my = (ny / d) * s.r - ny, mz = (nz / d) * s.r - nz;
        // on somebody's back: slide it round to the front, where it's tied in
        const behind = wall && s.core && o.climbing ? nx * wall.nx + nz * wall.nz : 0;
        if (wall && behind > 0) { const side = nx * -wall.nz + nz * wall.nx >= 0 ? 1 : -1; mx = -wall.nz * side * s.r - nx; mz = wall.nx * side * s.r - nz; my = 0; }
        else if (wall) {
          // squeezed against the wall: go round the side instead
          const cx = s.a.x + vx * v, cy = s.a.y + vy * v, cz = s.a.z + vz * v, face = wall.out[clamp(Math.round(cy * 10), 0, 159)] + 0.022 - ((cx - wall.ox) * wall.nx + (cz - wall.oz) * wall.nz), at = ((nx + mx) * wall.nx + (nz + mz) * wall.nz);
          if (at < face && face > -s.r) { const tx = -wall.nz, tz = wall.nx, side = nx * tx + nz * tz >= 0 ? 1 : -1, w = side * Math.sqrt(Math.max(0, s.r * s.r - face * face)); mx = wall.nx * face + tx * w - nx; mz = wall.nz * face + tz * w - nz; my = 0; }
        }
        const wa = i === 0 ? 0 : 1 - u, wb = i + 1 >= end ? 0 : u, w = wa * wa + wb * wb;
        if (w < 0.06) continue;                       // it's held right here
        const ea = wa / w, eb = wb / w;
        p[k] += mx * ea; p[k + 1] += my * ea; p[k + 2] += mz * ea; p[m] += mx * eb; p[m + 1] += my * eb; p[m + 2] += mz * eb;
        for (const [j, e] of [[k, wa], [m, wb]]) if (e > 0.2) { q[j] = lerp(q[j], p[j], 0.3); q[j + 1] = lerp(q[j + 1], p[j + 1], 0.3); q[j + 2] = lerp(q[j + 2], p[j + 2], 0.3); }
      }
    }
  }
  private collide(wall: Profile | null, end: number) {
    if (!wall) return;
    const p = this.p, q = this.q;
    for (let i = 1; i < end; i++) {
      const k = i * 3;
      if (p[k + 1] < wall.floor + 0.015) { p[k + 1] = wall.floor + 0.015; q[k] = lerp(q[k], p[k], 0.4); q[k + 2] = lerp(q[k + 2], p[k + 2], 0.4); }
      const o = (p[k] - wall.ox) * wall.nx + (p[k + 2] - wall.oz) * wall.nz, w = wall.out[clamp(Math.round(p[k + 1] * 10), 0, 159)] + 0.022;
      if (o < w) { p[k] += wall.nx * (w - o); p[k + 2] += wall.nz * (w - o); q[k] = lerp(q[k], p[k], 0.25); q[k + 1] = lerp(q[k + 1], p[k + 1], 0.25); q[k + 2] = lerp(q[k + 2], p[k + 2], 0.25); }
    }
  }
}

/** A rope that has been untied: it runs up through the anchor, then comes down. */
interface Pulled { t: number; from: V3; top: V3; hold: V3; g: ClimbGeom; s: Strand | null; col: RGB; lead: boolean; id: number; body: Body[] }

/** Rope flaked into a heap: loops of about the same size, each a little off the last, with the tail trailing out. */
export function ropeHeap(seed: number, turns = 9, size = 0.17) {
  const out: Vector3[] = [], N = 26;
  for (let i = 0; i <= turns * N; i++) {
    const t = i / N, a = t * Math.PI * 2, k = Math.sin(t * 2.4 + seed) * 0.5 + Math.sin(t * 1.1 + seed * 2.3) * 0.5;
    const r = size * (0.92 + 0.2 * k), sp = t * 0.83 + seed, cx = Math.cos(sp * 2.4) * size * 0.26, cz = Math.sin(sp * 2.4) * size * 0.22, ex = 1.18 + 0.14 * Math.sin(sp);
    // strands lie over one another near the middle of the heap, and settle at the edges
    out.push(new Vector3(cx + Math.cos(a) * r * ex, 0.014 + (t / turns) * 0.05 + 0.011 * (1 + Math.sin(a * 2 + t * 1.7)), cz + Math.sin(a) * r));
  }
  const e = out[out.length - 1], p = out[out.length - 2], d = new Vector3(e.x - p.x, 0, e.z - p.z).normalize();
  for (let i = 1; i <= 12; i++) out.push(new Vector3(e.x + d.x * i * 0.03 + d.z * i * i * 0.0022, Math.max(0.014, e.y - i * 0.0075), e.z + d.z * i * 0.03 - d.x * i * i * 0.0022));
  return out;
}

export class Ropes {
  private strands = new Map<string, Strand>();
  private mesh: Mesh;
  private pos = new Float32Array(0); private nor = new Float32Array(0); private col = new Float32Array(0); private idx = new Uint32Array(0);
  private cap = 0; private nv = 0; private ni = 0; private tick = 0; private grown = true;
  private pulled: Pulled[] = [];
  private live = new Map<number, { g: ClimbGeom; col: RGB; lead: boolean; end: V3; hold: V3; tied: boolean }>();
  private coilSrc: Mesh; private coils: InstancedMesh[] = []; private nc = 0;
  private geoms = new Map<string, ClimbGeom>();

  constructor(private scene: Scene, private shadow?: ShadowGenerator) {
    const m = this.mesh = new Mesh('ropes', scene);
    const mat = new PBRMaterial('liveRope', scene); mat.roughness = 0.78; mat.metallic = 0; mat.backFaceCulling = false;
    m.material = mat; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.receiveShadows = true; m.setEnabled(false);
    shadow?.addShadowCaster(m);
    // a loose pile of rope at the belayer's feet
    const pts = ropeHeap(3);
    this.coilSrc = MeshBuilder.CreateTube('coil', { path: pts, radius: 0.0125, tessellation: 6 }, scene);
    const cm = new PBRMaterial('coilMat', scene); cm.roughness = 0.8; cm.metallic = 0;
    this.coilSrc.material = cm; this.coilSrc.registerInstancedBuffer(VertexBuffer.ColorKind, 4); this.coilSrc.isPickable = false; this.coilSrc.setEnabled(false);
  }

  private geomFor(sim: Sim, a: Agent) {
    const c = a.climb!, w = sim.wall(c.wallId), rr = sim.routeById(c.routeId);
    if (!w || !rr) return null;
    const key = `${rr.r.id}|${w.x},${w.z},${w.rot},${w.width}`;
    let g = this.geoms.get(key);
    if (!g) { if (this.geoms.size > 60) this.geoms.clear(); g = buildClimbGeom(wallFrame(w), rr.r); this.geoms.set(key, g); }
    return { g, r: rr.r, w };
  }

  update(sim: Sim, views: Map<number, CharacterView>, dt: number): Set<number> {
    const busy = new Set<number>(); this.bodies.clear();
    this.tick++; this.nv = 0; this.ni = 0; this.nc = 0;
    const hang = new Set<number>();
    for (const a of sim.agents) {
      const c = a.climb;
      if (!c || !c.roped || a.anim !== 'climb') continue;
      const v = views.get(a.id), gg = this.geomFor(sim, a);
      if (!v || !gg) continue;
      hang.add(a.id);
      const { g, r } = gg, wall = profileOf(g), k = clamp(c.t / Math.max(0.05, c.dur), 0, 1), ph = c.phase;
      const loop = v.loopWorld(), id = `${a.id}:`;
      if (c.auto) {
        // webbing from the drum: on the gate, in the hand, or on the belay loop
        const up = g.top;
        if (ph === 'approach' && !c.tied) continue;
        if (onGate(c)) continue;
        const inHand = (ph === 'clipin' && k <= CLIP_IN.on) || (ph === 'clipout' && k >= CLIP_OUT.off);
        busy.add(stripOf(r));
        const end = inHand ? v.palmWorld(1) : loop;
        const d = up.distTo(end);
        this.strand(id + 'tape', dt, end, up, d * 1.0005, 20, TAPE, 0.0125, wall, inHand ? [] : [this.body(v)], 0.35, 1.7);
        continue;
      }
      const lead = WALL_BY_ID[gg.w.type].discipline === 'lead', col = ropeTint(r) ? RED : BLUE;
      if (ph === 'approach' && !c.tied) continue;
      busy.add(stripOf(r));
      // ---------- the climber's end
      const handEnd = (ph === 'tiein' && k < 0.5) || (ph === 'untie' && k > 0.52);
      const end = handEnd ? v.palmWorld(1) : loop;
      const loaded = ph === 'hang' || ph === 'lower' || ph === 'take' || ph === 'land';
      const pins: V3[] = [];
      if (lead) {
        const n = Math.min(c.clips ?? 0, g.qd.length);
        if (c.topped) pins.push(g.top);
        for (let i = n - 1; i >= 0; i--) pins.push(g.qd[i]);
      } else pins.push(g.top);
      // ---------- the belayer's end
      const b = sim.byId.get(c.belayerId), bv = b ? views.get(b.id) : undefined;
      const rigged = !!b && !!bv && b.anim === 'belay';
      const guide = rigged ? bv!.palmWorld(-1) : V3.lerp(g.root, wallPoint(g.frame, g.laneU + 0.4, 0.2), 0.2).add(new V3(0, 0.06, 0));
      const first = pins[0] ?? guide, me = [this.body(v)], both = rigged ? [...me, this.body(bv!)] : me;
      const slack = loaded ? 0.0 : lead ? 0.03 : GROUND_PHASES.has(ph) ? 0.05 : 0.028;
      const hand = v.climb.ropeHand;
      if (lead && hand && !GROUND_PHASES.has(ph)) {
        // pulling up an armful to clip
        const h = v.palmWorld(hand);
        this.strand(id + 'up', dt, end, h, end.distTo(h) + 0.32, 11, col, 0.0115, wall, me);
        this.strand(id + 'live', dt, h, first, h.distTo(first) * 1.04 + 0.1, 12, col, 0.0115, wall, me);
      } else this.strand(id + 'live', dt, end, first, end.distTo(first) * (1 + slack) + (lead && !loaded ? 0.14 : 0), 24, col, 0.0115, wall, both, 1, 1.7);
      for (let i = 0; i + 1 < pins.length; i++) this.strand(id + 'd' + (pins.length - i), dt, pins[i], pins[i + 1], pins[i].distTo(pins[i + 1]) * (loaded ? 1.001 : 1.012), 6, col, 0.0115, wall, me);
      for (const p of pins) this.turn(p, col, 0.0117);
      if (pins.length) { const l = pins[pins.length - 1]; this.strand(id + 'belay', dt, guide, l, l.distTo(guide) * (loaded ? 1.002 : 1.03), 26, col, 0.0115, wall, both, 1, 1.3); }
      if (rigged) {
        const dev = bv!.boneWorld(B.pelvis, 0, 0.0, 0.225), brake = bv!.palmWorld(1), pile = new V3(b!.x, wall.floor + 0.02, b!.z);
        const yaw = b!.yaw; pile.x += Math.cos(yaw) * 0.42 + Math.sin(yaw) * 0.1; pile.z += -Math.sin(yaw) * 0.42 + Math.cos(yaw) * 0.1;
        this.strand(id + 'g', dt, guide, dev, guide.distTo(dev) * 1.01, 6, col, 0.0115, null, [this.body(bv!)]);
        this.strand(id + 'k', dt, dev, brake, dev.distTo(brake) * 1.03, 7, col, 0.0115, null, [this.body(bv!)]);
        this.strand(id + 't', dt, brake, pile, brake.distTo(pile) * 1.12, 12, col, 0.0115, wall, [this.body(bv!)]);
        this.coil(pile, b!.id, col, lead ? 1.12 - 0.5 * clamp((loop.y - 1) / 9, 0, 1) : 0.72 + 0.5 * clamp((loop.y - 1) / 9, 0, 1));
      }
      this.live.set(a.id, { g, col, lead, end: end.clone(), hold: guide.clone(), tied: !(ph === 'untie' && k > 0.84) });
    }
    // ---------- ropes that have just been untied
    for (const [id, l] of this.live) if (!hang.has(id)) { this.live.delete(id); if (this.pulled.length < 12) this.pulled.push({ t: 0, from: l.end, top: l.g.top, hold: l.hold, g: l.g, s: null, col: l.col, lead: l.lead, id, body: [] }); }
    for (const u of this.pulled) {
      u.t += dt;
      const T = u.lead ? 1.9 : 0.9, wall = profileOf(u.g), who = views.get(u.id); u.body = who ? [this.body(who)] : [];
      if (u.lead) busy.add(stripOf(u.g.route));
      if (!u.lead) { // top rope: the free end just drops and swings by the wall
        busy.add(stripOf(u.g.route));
        if (!u.s) u.s = new Strand(16, u.top, u.from, 0.15);
        const rest = u.top.y - wall.floor + 0.35;
        u.s.step(dt, u.top, null, rest, wall, u.body); this.tube(u.s, u.col, 0.0115);
        const s2 = V3.lerp(u.hold, new V3(u.top.x, wall.floor, u.top.z), smooth(u.t / T));
        this.strand(`p${u.id}`, dt, u.top, s2, u.top.distTo(s2) * 1.03, 20, u.col, 0.0115, wall, u.body);
      } else if (u.t < T) {
        const e = V3.lerp(u.from, u.top, smooth(u.t / T));
        this.strand(`p${u.id}`, dt, u.top, e, u.top.distTo(e) * 1.02 + 0.1, 16, u.col, 0.0115, wall, u.body);
        this.strand(`q${u.id}`, dt, u.top, u.hold, u.top.distTo(u.hold) * 1.04, 20, u.col, 0.0115, wall, u.body);
      } else {
        // over the top anchor and down
        if (!u.s) u.s = new Strand(20, u.hold, u.top, 0.1);
        u.s.step(dt, u.hold, null, u.top.distTo(u.hold), wall, u.body); this.tube(u.s, u.col, 0.0115);
      }
    }
    this.pulled = this.pulled.filter((u) => u.t < (u.lead ? 3.7 : 1.6));
    for (const [k, s] of this.strands) if (this.tick - s.seen > 2) this.strands.delete(k);
    this.flush();
    for (let i = this.nc; i < this.coils.length; i++) this.coils[i].setEnabled(false);
    return busy;
  }

  private bodies = new Map<CharacterView, Body>();
  private body(v: CharacterView): Body {
    const had = this.bodies.get(v); if (had) return had;
    const s = v.rig.layout.scaleY, J = (b: number) => v.jointWorld(b), at = (b: number, x: number, y: number, z: number) => v.boneWorld(b, x, y, z), bars: Bar[] = [];
    const bar = (a: V3, b: V3, r: number, core = false) => bars.push({ a, b, r: r * s + 0.012, core });
    for (const b of [B.armL, B.armR]) { const e = J(b + 1), h = J(b + 2); bar(J(b), e, 0.062); bar(e, V3.lerp(e, h, 0.86), 0.047); }
    for (const b of [B.thighL, B.thighR]) { const kn = J(b + 1), f = J(b + 2); bar(V3.lerp(J(b), kn, 0.12), kn, 0.084); bar(kn, f, 0.062); }
    // (last, so that when there's no room for everything it's the head and trunk that stay clear)
    bar(J(B.armL), J(B.armR), 0.07, true);
    for (const x of [-0.055, 0.055]) bar(at(B.pelvis, x, 0.0, -0.005), at(B.chest, x * 0.9, 0.13, -0.01), 0.142, true);
    bar(at(B.head, 0, 0.05, 0.005), at(B.head, 0, 0.13, -0.005), 0.172, true);
    const c = J(B.spine), o: Body = { c, r: 0, bars, climbing: v.climbing };
    for (const q of bars) o.r = Math.max(o.r, c.distTo(q.a) + q.r, c.distTo(q.b) + q.r);
    this.bodies.set(v, o); return o;
  }

  private coil(p: V3, seed: number, c: RGB, size: number) {
    let m = this.coils[this.nc++];
    if (!m) { m = this.coilSrc.createInstance('coil' + this.nc); m.isPickable = false; this.shadow?.addShadowCaster(m); this.coils.push(m); }
    m.setEnabled(true); m.position.set(p.x, p.y - 0.012, p.z); m.rotation.y = seed; m.scaling.setAll(size); m.instancedBuffers.color = { asArray: () => [c[0], c[1], c[2], 1], toArray: (a: number[], o: number) => { a[o] = c[0]; a[o + 1] = c[1]; a[o + 2] = c[2]; a[o + 3] = 1; } } as any;
  }

  private strand(key: string, dt: number, a: V3, b: V3, rest: number, n: number, col: RGB, r: number, wall: Profile | null, bodies: Body[], flat = 1, fine = 0) {
    let s = this.strands.get(key);
    if (!s || s.n !== n) { s = new Strand(n, a, b, Math.sqrt(Math.max(0, rest * rest - a.distTo(b) ** 2)) * 0.4, fine); this.strands.set(key, s); }
    s.seen = this.tick;
    s.step(dt, a, b, rest, wall, bodies);
    this.tube(s, col, r, flat);
  }

  /** A ball where the rope bends round metal, so two lengths meeting there read as one. */
  private turn(at: V3, col: RGB, r: number) {
    const R = 5, nv = (R + 1) * SIDES, ni = R * SIDES * 6;
    if (this.nv + nv > this.cap || this.ni + ni > this.idx.length) this.grow(nv, ni);
    const base = this.nv;
    for (let k = 0; k <= R; k++) for (let q = 0; q < SIDES; q++) {
      const e = (k / R) * Math.PI, a = (q / SIDES) * Math.PI * 2, x = Math.sin(e) * Math.cos(a), y = Math.cos(e), z = -Math.sin(e) * Math.sin(a), o = this.nv * 3, j = this.nv * 4;
      this.pos[o] = at.x + x * r; this.pos[o + 1] = at.y + y * r; this.pos[o + 2] = at.z + z * r;
      this.nor[o] = x; this.nor[o + 1] = y; this.nor[o + 2] = z;
      this.col[j] = col[0]; this.col[j + 1] = col[1]; this.col[j + 2] = col[2]; this.col[j + 3] = 1; this.nv++;
      if (!k) continue;
      const b = base + (k - 1) * SIDES + q, c = base + (k - 1) * SIDES + ((q + 1) % SIDES), d = b + SIDES, f = c + SIDES, I = this.idx, i = this.ni;
      I[i] = b; I[i + 1] = d; I[i + 2] = c; I[i + 3] = c; I[i + 4] = d; I[i + 5] = f; this.ni += 6;
    }
  }

  private grow(nv: number, ni: number) {
    this.cap = Math.max(4096, Math.ceil((this.nv + nv) * 1.6));
    const p = new Float32Array(this.cap * 3); p.set(this.pos); this.pos = p;
    const n = new Float32Array(this.cap * 3); n.set(this.nor); this.nor = n;
    const c = new Float32Array(this.cap * 4); c.set(this.col); this.col = c;
    const i = new Uint32Array(Math.max(this.cap * 6, this.ni + ni)); i.set(this.idx); this.idx = i;
    this.grown = true;
  }

  /** Round (or flattened) tube through the points, smoothed with a spline. */
  private tube(s: Strand, col: RGB, r: number, flat = 1) {
    const sub = s.n > 6 ? 2 : 1, m = (s.n - 1) * sub + 1, p = s.p, n = s.n;
    if (this.nv + m * SIDES > this.cap || this.ni + m * SIDES * 6 > this.idx.length) this.grow(m * SIDES, m * SIDES * 6);
    const base = this.nv;
    let ux = 0.3, uy = 0, uz = 0.95;
    let px = 0, py = 0, pz = 0;
    const at = (i: number, j: number) => p[clamp(i, 0, n - 1) * 3 + j];
    const ev = (t: number, j: number) => { const i = Math.min(n - 2, Math.floor(t)), f = t - i, a = at(i - 1, j), b = at(i, j), c = at(i + 1, j), d = at(i + 2, j); return sub === 1 && f === 0 ? b : 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f); };
    for (let k = 0; k < m; k++) {
      const t = k / sub, x = t >= n - 1 ? at(n - 1, 0) : ev(t, 0), y = t >= n - 1 ? at(n - 1, 1) : ev(t, 1), z = t >= n - 1 ? at(n - 1, 2) : ev(t, 2);
      const i = Math.min(n - 2, Math.floor(t));
      let tx = at(i + 1, 0) - at(i, 0), ty = at(i + 1, 1) - at(i, 1), tz = at(i + 1, 2) - at(i, 2);
      if (k) { tx += x - px; ty += y - py; tz += z - pz; }
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      const d = ux * tx + uy * ty + uz * tz; ux -= d * tx; uy -= d * ty; uz -= d * tz;
      const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
      const wx = ty * uz - tz * uy, wy = tz * ux - tx * uz, wz = tx * uy - ty * ux;
      for (let q = 0; q < SIDES; q++) {
        const a = (q / SIDES) * Math.PI * 2, c = Math.cos(a), e = Math.sin(a), o = this.nv * 3;
        const nx = ux * c + wx * e, ny = uy * c + wy * e, nz = uz * c + wz * e;
        const rx = ux * c * flat + wx * e, ry = uy * c * flat + wy * e, rz = uz * c * flat + wz * e, w = flat < 1 ? r * 1.35 : r;
        this.pos[o] = x + rx * w; this.pos[o + 1] = y + ry * w; this.pos[o + 2] = z + rz * w;
        this.nor[o] = nx; this.nor[o + 1] = ny; this.nor[o + 2] = nz;
        // woven fleck
        const fl = (k + q * 2) % 5 === 0 && flat === 1 ? 1.7 : 1, j = this.nv * 4;
        this.col[j] = Math.min(1, col[0] * fl); this.col[j + 1] = Math.min(1, col[1] * fl); this.col[j + 2] = Math.min(1, col[2] * fl); this.col[j + 3] = 1;
        this.nv++;
      }
      if (k) for (let q = 0; q < SIDES; q++) {
        const a = base + (k - 1) * SIDES + q, b = base + (k - 1) * SIDES + ((q + 1) % SIDES), c = a + SIDES, e = b + SIDES, I = this.idx, o = this.ni;
        I[o] = a; I[o + 1] = c; I[o + 2] = b; I[o + 3] = b; I[o + 4] = c; I[o + 5] = e; this.ni += 6;
      }
      px = x; py = y; pz = z;
    }
  }

  private flush() {
    const m = this.mesh;
    if (!this.ni) { m.setEnabled(false); return; }
    m.setEnabled(true);
    if (this.grown) {
      this.grown = false;
      const d = new VertexData(); d.positions = this.pos; d.normals = this.nor; d.colors = this.col; d.indices = this.idx;
      d.applyToMesh(m, true);
      m.hasVertexAlpha = false;
    } else {
      m.updateVerticesData(VertexBuffer.PositionKind, this.pos, false, false);
      m.updateVerticesData(VertexBuffer.NormalKind, this.nor, false, false);
      m.updateVerticesData(VertexBuffer.ColorKind, this.col, false, false);
    }
    // strands come and go, so indices are refreshed with the vertices
    m.updateIndices(this.idx, undefined, true);
    const sm = m.subMeshes?.[0];
    if (sm) { sm.verticesCount = this.nv; sm.indexCount = this.ni; }
  }
}
