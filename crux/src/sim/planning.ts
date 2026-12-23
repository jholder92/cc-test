// Planning tools: whole-room blueprints, wall runs, rows of furniture, snapping to
// the building, and undo. Everything is priced and validated before it's built.
import type { Sim } from './sim';
import type { GameState, Partition } from './types';
import { OBJ_BY_ID, ZONE_BY_ID } from '../content/objects';
import { WALL_BY_ID } from '../content/walls';
import { howToGet } from '../content/growth';
import type { Blueprint } from '../content/blueprints';
import { localToWorldXZ, worldSize } from '../climbing/wallGeometry';
import { wallFootprint } from '../climbing/wallFrame';
import { tooTall, canPlaceObject, canPlaceWall, isOwned, objWorldRect, wallWorldRect } from './layout';
import { unlockedObject, unlockedWall, wallCost, type Result } from './actions';
import { newObject, newWall } from './create';
import { setWall, settingCost } from './setting';
import { RNG } from '../util/math';
import { remember } from './undo';

export interface PlanItem { kind: 'object' | 'wall'; type: string; x: number; z: number; rot: number; width?: number; color?: string; ok: boolean; why?: string }
export interface Plan {
  items: PlanItem[];
  zones: { zone: string; x: number; z: number }[];
  parts: Partition[];
  rect: { x0: number; z0: number; x1: number; z1: number };
  cost: number; ok: boolean; reason?: string; /** nothing will fit until something is unlocked */ locked?: boolean;
}
export const ZONE_PRICE = 12;
const partCost = (p: Partition) => (p.window ? 160 : p.door ? 220 : 90);
const holdsPrice = (st: GameState, type: string, width: number) => settingCost(st, Math.max(1, Math.floor(width / WALL_BY_ID[type].laneWidth)));
/** What a wall costs to put up, its first set of routes included. */
export const wallPrice = (st: GameState, type: string, width: number) => wallCost(type, width) + holdsPrice(st, type, width);
export const blueprintPrice = (st: GameState, b: Blueprint) => b.objs.reduce((s, o) => s + (OBJ_BY_ID[o.t]?.cost ?? 0), 0) + b.walls.reduce((s, w) => s + (WALL_BY_ID[w.t] ? wallPrice(st, w.t, w.w) : 0), 0)
  + b.zones.reduce((s, z) => s + (z.x1 - z.x0) * (z.z1 - z.z0) * ZONE_PRICE, 0) + (b.parts ?? []).reduce((s, p) => s + partCost(p as Partition), 0);
export const buildPrice = (st: GameState, i: PlanItem) => i.kind === 'object' ? OBJ_BY_ID[i.type].cost : wallPrice(st, i.type, i.width!);

/** Check a set of items against a scratch copy of the gym so they're also checked against each other. */
function check(sim: Sim, items: PlanItem[], zones: Plan['zones'], parts: Partition[], rect: Plan['rect']): Plan {
  const st = sim.st;
  const tmp = { ...st, objects: [...st.objects], walls: [...st.walls], zones: zones.length ? [...st.zones] : st.zones } as GameState;
  let ok = true, reason: string | undefined, cost = 0;
  const bad = (i: PlanItem | null, why: string) => { ok = false; reason ??= why; if (i) { i.ok = false; i.why = why; } };
  for (const c of zones) {
    if (!isOwned(st, c.x, c.z)) { bad(null, 'Outside your building'); continue; }
    if (st.zones[c.z * st.lot.w + c.x] !== c.zone) cost += ZONE_PRICE;
    tmp.zones[c.z * st.lot.w + c.x] = c.zone as any;
  }
  const locks = new Set<string>();
  for (const c of zones) { const r = ZONE_BY_ID[c.zone as keyof typeof ZONE_BY_ID]?.unlock; if (r && !sim.has(r)) locks.add(r); }
  for (const i of items) {
    const u = i.kind === 'object' ? unlockedObject(sim, i.type) : unlockedWall(sim, i.type);
    if (!u.ok) { const r = i.kind === 'object' ? OBJ_BY_ID[i.type].unlock : WALL_BY_ID[i.type].unlock; if (r && !sim.has(r)) locks.add(r); else bad(i, u.reason ?? 'Locked'); }
    const c = i.kind === 'object' ? canPlaceObject(tmp, i.type, i.x, i.z, i.rot) : canPlaceWall(tmp, i.type, i.x, i.z, i.rot, i.width!);
    cost += buildPrice(st, i);
    if (!c.ok) { bad(i, c.reason ?? 'Blocked'); continue; }
    if (i.kind === 'object') tmp.objects.push({ id: 1e9 + tmp.objects.length, type: i.type, x: i.x, z: i.z, rot: i.rot } as any);
    else tmp.walls.push({ id: 1e9 + 5e6 + tmp.walls.length, type: i.type, x: i.x, z: i.z, rot: i.rot, width: i.width!, routes: [] } as any);
  }
  for (const p of parts) if (!st.partitions.some((q) => q.x === p.x && q.z === p.z && q.dir === p.dir)) cost += partCost(p);
  // a room nobody can get into is no use: at least one doorway has to open onto clear floor
  const doors = parts.filter((p) => p.door);
  if (ok && doors.length && !doors.some((p) => { const side = p.dir === 0 ? (p.z <= rect.z0 ? -1 : 1) : p.x <= rect.x0 ? -1 : 1, x = p.dir === 0 ? p.x + 0.5 : p.x + side * 0.4, z = p.dir === 0 ? p.z + side * 0.4 : p.z + 0.5; return sim.nav.walkableW(x - 0.2, z - 0.2) && sim.nav.walkableW(x + 0.2, z + 0.2); })) { ok = false; reason = 'The doorway would be blocked'; }
  if (locks.size) bad(null, [...new Set([...locks].map(howToGet))].join('. '));
  return { items, zones, parts, rect, cost, ok, reason, locked: locks.size > 0 || items.some((i) => i.kind === 'wall' && !!tooTall(st, i.type)) };
}

/** Which way a piece should face at a point: back to the nearest outer wall, or null in open floor. */
export function facingFor(st: GameState, x: number, z: number, reach: number): number | null {
  let best = reach + 1, rot: number | null = null;
  // rot 0 backs on to z-, 1 on to x+, 2 on to z+, 3 on to x-
  for (const [r, dx, dz] of [[0, 0, -1], [1, 1, 0], [2, 0, 1], [3, -1, 0]]) {
    let d = 0;
    while (d <= reach && isOwned(st, x + dx * (d + 1), z + dz * (d + 1))) d++;
    if (d < best) { best = d; rot = r; }
  }
  return best <= reach ? rot : null;
}

/** Nudge a rectangle by up to `max` metres so it sits inside the building. */
export function snapInside(st: GameState, r: { x0: number; z0: number; x1: number; z1: number }, max = 4) {
  const inside = (dx: number, dz: number) => {
    for (const [x, z] of [[r.x0, r.z0], [r.x1 - 1, r.z0], [r.x0, r.z1 - 1], [r.x1 - 1, r.z1 - 1]]) if (!isOwned(st, x + dx, z + dz)) return false;
    return true;
  };
  let best: { dx: number; dz: number; c: number } | null = null;
  for (let dz = -max; dz <= max; dz++) for (let dx = -max; dx <= max; dx++) { const c = Math.abs(dx) + Math.abs(dz); if ((!best || c < best.c) && inside(dx, dz)) best = { dx, dz, c }; }
  return best ?? { dx: 0, dz: 0 };
}

/** offsets in order of distance, for finding the nearest place something fits */
const NEAR = Array.from({ length: 81 }, (_, i) => [(i % 9) - 4, Math.floor(i / 9) - 4]).sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));
function nearestFit(make: (dx: number, dz: number) => Plan, reach: number): Plan {
  let first: Plan | null = null;
  for (const [dx, dz] of NEAR) {
    if (Math.hypot(dx, dz) > reach) break;
    const p = make(dx, dz);
    if (p.ok) return p;
    first ??= p;
    if (p.locked) break;
  }
  return first!;
}

/** Lay a blueprint out in the world near a point, sliding it to the closest spot where it fits. */
export function planBlueprint(sim: Sim, b: Blueprint, px: number, pz: number, rot: number): Plan {
  return nearestFit((dx, dz) => layBlueprint(sim, b, px + dx, pz + dz, rot), 4);
}
function layBlueprint(sim: Sim, b: Blueprint, px: number, pz: number, rot: number): Plan {
  const st = sim.st, ws = worldSize({ rot, w: b.w, d: b.d });
  let x = Math.round(px - ws.w / 2), z = Math.round(pz - ws.d / 2);
  const s = snapInside(st, { x0: x, z0: z, x1: x + ws.w, z1: z + ws.d });
  x += s.dx; z += s.dz;
  const pl = { x, z, rot, w: b.w, d: b.d };
  const place = (ix: number, iz: number, ir: number, iw: number, id: number) => {
    const own = worldSize({ rot: ir, w: iw, d: id }), c = localToWorldXZ(pl, ix + own.w / 2, iz + own.d / 2);
    const r = (rot + ir) & 3, sz = worldSize({ rot: r, w: iw, d: id });
    return { x: Math.round(c.x - sz.w / 2), z: Math.round(c.z - sz.d / 2), rot: r };
  };
  const items: PlanItem[] = [];
  for (const w of b.walls) items.push({ kind: 'wall', type: w.t, ...place(w.x, w.z, w.r, w.w, wallFootprint(w.t, w.w).d), width: w.w, color: w.c, ok: true });
  for (const o of b.objs) items.push({ kind: 'object', type: o.t, ...place(o.x, o.z, o.r, OBJ_BY_ID[o.t].w, OBJ_BY_ID[o.t].d), ok: true });
  const zones: Plan['zones'] = [];
  for (const q of b.zones) for (let j = q.z0; j < q.z1; j++) for (let i = q.x0; i < q.x1; i++) { const c = localToWorldXZ(pl, i + 0.5, j + 0.5); zones.push({ zone: q.z, x: Math.floor(c.x), z: Math.floor(c.z) }); }
  const parts: Partition[] = [];
  for (const p of b.parts ?? []) {
    const a = localToWorldXZ(pl, p.x, p.z), e = localToWorldXZ(pl, p.x + (p.dir === 0 ? 1 : 0), p.z + (p.dir === 1 ? 1 : 0));
    const dir: 0 | 1 = Math.abs(a.z - e.z) < 0.01 ? 0 : 1, X = Math.round(Math.min(a.x, e.x)), Z = Math.round(Math.min(a.z, e.z));
    // no point building a partition where the outer wall already is
    if (!isOwned(st, X, Z) || !(dir === 0 ? isOwned(st, X, Z - 1) : isOwned(st, X - 1, Z))) continue;
    parts.push({ x: X, z: Z, dir, door: p.door || undefined, window: p.window || undefined });
  }
  return check(sim, items, zones, parts, { x0: x, z0: z, x1: x + ws.w, z1: z + ws.d });
}

/** A run of climbing wall drawn from one grid point to another, split into panels that fit. */
export function planRun(sim: Sim, type: string, color: string, a: { x: number; z: number }, b: { x: number; z: number }, flip: boolean): Plan {
  const st = sim.st, def = WALL_BY_ID[type];
  const alongX = Math.abs(b.x - a.x) >= Math.abs(b.z - a.z);
  const lo = Math.round(Math.min(alongX ? a.x : a.z, alongX ? b.x : b.z)), hi = Math.round(Math.max(alongX ? a.x : a.z, alongX ? b.x : b.z));
  const n = Math.max(Math.ceil(def.minW), hi - lo), k = Math.ceil(n / Math.floor(def.maxW)), line = Math.round(alongX ? a.z : a.x);
  const depth = wallFootprint(type, Math.min(n, def.maxW)).d;
  // face whichever side has more floor
  let room = [0, 0];
  for (const [i, s] of [[0, 1], [1, -1]]) for (let d = 0; d < 16; d++) {
    const m = lo + n / 2, q = line + (s > 0 ? d : -d - 1);
    if (!(alongX ? isOwned(st, m, q) : isOwned(st, q, m))) break;
    room[i]++;
  }
  const pos = (room[0] >= room[1]) !== flip;
  const rot = alongX ? (pos ? 0 : 2) : pos ? 3 : 1;
  const items: PlanItem[] = [];
  let at = lo;
  for (let i = 0; i < k; i++) {
    const wd = Math.floor(n / k) + (i < n % k ? 1 : 0), d = wallFootprint(type, wd).d, back = pos ? line : line - d;
    items.push({ kind: 'wall', type, x: alongX ? at : back, z: alongX ? back : at, rot, width: wd, color, ok: true });
    at += wd;
  }
  return check(sim, items, [], [], { x0: alongX ? lo : pos ? line : line - depth, z0: alongX ? (pos ? line : line - depth) : lo, x1: alongX ? lo + n : pos ? line + depth : line, z1: alongX ? (pos ? line + depth : line) : lo + n });
}

/** A single object, or a row of them from one drag. */
export function planRow(sim: Sim, type: string, rot: number, a: { x: number; z: number }, b: { x: number; z: number }): Plan {
  const def = OBJ_BY_ID[type], s = worldSize({ rot, w: def.w, d: def.d });
  const dx = b.x - a.x, dz = b.z - a.z, alongX = Math.abs(dx) / s.w >= Math.abs(dz) / s.d;
  const n = 1 + Math.min(24, Math.floor((alongX ? Math.abs(dx) : Math.abs(dz)) / (alongX ? s.w : s.d) + 0.35)), sg = (alongX ? dx : dz) < 0 ? -1 : 1;
  let x = Math.round(a.x - s.w / 2), z = Math.round(a.z - s.d / 2);
  const t = snapInside(sim.st, { x0: x, z0: z, x1: x + s.w, z1: z + s.d }, 2); x += t.dx; z += t.dz;
  const items: PlanItem[] = [];
  for (let i = 0; i < n; i++) items.push({ kind: 'object', type, x: x + (alongX ? i * s.w * sg : 0), z: z + (alongX ? 0 : i * s.d * sg), rot, ok: true });
  const l = items[n - 1];
  return check(sim, items, [], [], { x0: Math.min(x, l.x), z0: Math.min(z, l.z), x1: Math.max(x, l.x) + s.w, z1: Math.max(z, l.z) + s.d });
}

export function planWall(sim: Sim, type: string, color: string, width: number, rot: number, px: number, pz: number): Plan {
  return nearestFit((dx, dz) => layWall(sim, type, color, width, rot, px + dx, pz + dz), 2.9);
}
function layWall(sim: Sim, type: string, color: string, width: number, rot: number, px: number, pz: number): Plan {
  const d = wallFootprint(type, width).d, s = worldSize({ rot, w: width, d });
  let x = Math.round(px - s.w / 2), z = Math.round(pz - s.d / 2);
  const t = snapInside(sim.st, { x0: x, z0: z, x1: x + s.w, z1: z + s.d }, 3); x += t.dx; z += t.dz;
  return check(sim, [{ kind: 'wall', type, x, z, rot, width, color, ok: true }], [], [], { x0: x, z0: z, x1: x + s.w, z1: z + s.d });
}

/** Build everything in a plan as one purchase that can be undone. */
export function commitPlan(sim: Sim, p: Plan, label: string): Result {
  const st = sim.st;
  if (!p.items.length && !p.zones.length && !p.parts.length) return { ok: false, reason: 'Nothing to build' };
  if (!p.ok) return { ok: false, reason: p.reason };
  if (!sim.canAfford(p.cost)) return { ok: false, reason: 'Not enough money' };
  const zones = [...st.zones], partitions = [...st.partitions], ids: number[] = [], now = st.day * 1440 + st.minute;
  sim.expense('Construction', p.cost);
  for (const c of p.zones) st.zones[c.z * st.lot.w + c.x] = c.zone as any;
  for (const q of p.parts) if (!st.partitions.some((e) => e.x === q.x && e.z === q.z && e.dir === q.dir)) st.partitions.push(q);
  const setter = st.staff.find((s) => s.role === 'setter') ?? null;
  for (const i of p.items) {
    if (i.kind === 'object') { const o = newObject(st, i.type, i.x, i.z, i.rot); o.bought = st.day; o.placedAt = now; st.objects.push(o); ids.push(o.id); }
    else {
      const w = newWall(st, i.type, i.x, i.z, i.rot, i.width!, i.color ?? '#c8a57a'); w.bought = st.day; w.placedAt = now; w.holdsPaid = holdsPrice(st, i.type, i.width!);
      st.walls.push(w); ids.push(w.id);
      setWall(st, w, setter, new RNG(sim.rng.int(1, 1e9)), st.day);
      st.stats.routesSet += w.routes.length; sim.count('routesSet', w.routes.length);
    }
  }
  sim.rebuildLayout(); sim.routeVersion++;
  sim.sound('build', (p.rect.x0 + p.rect.x1) / 2, (p.rect.z0 + p.rect.z1) / 2);
  remember(sim, label, () => {
    const gone: number[] = [];
    for (const id of ids) {
      const oi = st.objects.findIndex((o) => o.id === id), wi = st.walls.findIndex((w) => w.id === id);
      if (oi >= 0) st.objects.splice(oi, 1);
      if (wi >= 0) { st.walls.splice(wi, 1); st.setterQueue = st.setterQueue.filter((q) => q !== id); gone.push(id); }
      for (const [k] of sim.reservations) if (k.startsWith(`o${id}:`)) sim.reservations.delete(k);
    }
    if (p.zones.length) st.zones.splice(0, st.zones.length, ...zones);
    if (p.parts.length) st.partitions = partitions;
    sim.unspend('Construction', p.cost);
    sim.rebuildLayout(); for (const id of gone) sim.offWall(id);
  });
  return { ok: true };
}

// ------------------------------------------------------------------ your own blueprints
const KEY = 'crux.blueprints';
export function myBlueprints(): Blueprint[] { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } }
export function saveBlueprints(l: Blueprint[]) { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, 30))); } catch { /* storage unavailable */ } }
/** Turn an area of the gym into a blueprint. The side nearest an outer wall becomes its back. */
export function captureBlueprint(sim: Sim, x0: number, z0: number, x1: number, z1: number, name: string): Blueprint | null {
  const st = sim.st, inside = (r: { x0: number; z0: number; x1: number; z1: number }) => r.x0 >= x0 && r.x1 <= x1 && r.z0 >= z0 && r.z1 <= z1;
  const W = x1 - x0, D = z1 - z0;
  const b: Blueprint = { id: 'my_' + Date.now().toString(36), name, group: 'My blueprints', desc: '', w: W, d: D, objs: [], walls: [], zones: [], parts: [], custom: true };
  for (const o of st.objects) if (inside(objWorldRect(o, OBJ_BY_ID[o.type]))) b.objs.push({ t: o.type, x: o.x - x0, z: o.z - z0, r: o.rot });
  for (const w of st.walls) if (inside(wallWorldRect(w))) b.walls.push({ t: w.type, x: w.x - x0, z: w.z - z0, r: w.rot, w: w.width, c: w.color });
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1;) {
    const q = st.zones[z * st.lot.w + x]; let e = x + 1;
    while (e < x1 && st.zones[z * st.lot.w + e] === q) e++;
    if (q !== 'none') b.zones.push({ z: q, x0: x - x0, z0: z - z0, x1: e - x0, z1: z + 1 - z0 });
    x = e;
  }
  for (const p of st.partitions) if (p.x >= x0 && p.x <= x1 && p.z >= z0 && p.z <= z1 && (p.dir === 0 ? p.x < x1 : p.z < z1)) b.parts!.push({ x: p.x - x0, z: p.z - z0, dir: p.dir, door: p.door, window: p.window });
  const n = b.objs.length + b.walls.length;
  if (!n) return null;
  b.desc = [b.walls.length && `${b.walls.length} wall${b.walls.length > 1 ? 's' : ''}`, b.objs.length && `${b.objs.length} item${b.objs.length > 1 ? 's' : ''}`].filter(Boolean).join(', ') + ` · ${W}×${D} m`;
  return b;
}
