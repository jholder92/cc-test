import { DECK, WALK } from '../climbing/landing';
// Spatial rules of the building: owned plots, occupancy, placement validation,
// navigation grid construction and world positions of use-spots.
import type { GameState, PlacedObject, ClimbWall, ZoneType } from './types';
import { OBJ_BY_ID, type ObjDef, type UseSpot } from '../content/objects';
import { WALL_BY_ID } from '../content/walls';
import { localToWorldXZ, profileExtents, rotYaw, worldSize } from '../climbing/wallGeometry';
import { matHeightFor, wallFootprint, wallFrame, wallBase } from '../climbing/wallFrame';
import { headroom } from '../climbing/clearance';
import { PROP_SIZE, standing } from './dressing';
import { NAV_RES, NavGrid } from './nav';

export function plotsW(st: GameState) { return Math.floor(st.lot.w / st.lot.plotSize); }
export function plotOf(st: GameState, x: number, z: number) {
  const ps = st.lot.plotSize;
  return Math.floor(z / ps) * plotsW(st) + Math.floor(x / ps);
}
export function inLot(st: GameState, x: number, z: number) { return x >= 0 && z >= 0 && x < st.lot.w && z < st.lot.h; }
export function isOwned(st: GameState, x: number, z: number) {
  return inLot(st, x, z) && st.lot.owned[plotOf(st, Math.floor(x), Math.floor(z))];
}
export function zoneAt(st: GameState, x: number, z: number): ZoneType {
  x = Math.floor(x); z = Math.floor(z);
  if (!inLot(st, x, z)) return 'none';
  return st.zones[z * st.lot.w + x];
}

export function objPlacement(o: { x: number; z: number; rot: number }, def: { w: number; d: number }) {
  return { x: o.x, z: o.z, rot: o.rot, w: def.w, d: def.d };
}
export function objWorldRect(o: { x: number; z: number; rot: number }, def: { w: number; d: number }) {
  const ws = worldSize({ rot: o.rot, w: def.w, d: def.d });
  return { x0: o.x, z0: o.z, x1: o.x + ws.w, z1: o.z + ws.d };
}
export function wallWorldRect(w: { x: number; z: number; rot: number; type: string; width: number }) {
  const fp = wallFootprint(w.type, w.width);
  const ws = worldSize({ rot: w.rot, w: w.width, d: fp.d });
  return { x0: w.x, z0: w.z, x1: w.x + ws.w, z1: w.z + ws.d };
}

type WallAt = { x: number; z: number; rot: number; type: string; width: number };
/** Just the padding in front of a wall, in world metres. */
function matRect(w: WallAt): Rect {
  const fp = wallFootprint(w.type, w.width), pl = { x: w.x, z: w.z, rot: w.rot, w: w.width, d: fp.d };
  const a = localToWorldXZ(pl, 0, Math.ceil(fp.baseZ)), b = localToWorldXZ(pl, w.width, fp.d);
  return { x0: Math.min(a.x, b.x), z0: Math.min(a.z, b.z), x1: Math.max(a.x, b.x), z1: Math.max(a.z, b.z) };
}
/** Two bouldering walls that meet in a corner may share the mat between them. Returns the shared part. */
export function sharedMat(a: WallAt, b: WallAt): Rect | null {
  const plain = (w: WallAt) => { const d = WALL_BY_ID[w.type]; return d.discipline === 'boulder' && !d.landing && !d.room; };
  if (!((a.rot ^ b.rot) & 1) || !plain(a) || !plain(b) || matHeightFor(WALL_BY_ID[a.type]) !== matHeightFor(WALL_BY_ID[b.type])) return null;
  const meet = (p: Rect, q: Rect): Rect => ({ x0: Math.max(p.x0, q.x0), z0: Math.max(p.z0, q.z0), x1: Math.min(p.x1, q.x1), z1: Math.min(p.z1, q.z1) });
  const all = meet(wallWorldRect(a), wallWorldRect(b)), m = meet(matRect(a), matRect(b));
  if (all.x1 <= all.x0 || all.z1 <= all.z0) return null;
  // nothing but padding may overlap, and the shared part reaches right across at least one of the mats
  if (m.x0 !== all.x0 || m.z0 !== all.z0 || m.x1 !== all.x1 || m.z1 !== all.z1) return null;
  return matCut(a, all) || matCut(b, all) ? all : null;
}
/** Which stretch of a wall's own mat a shared part replaces, measured along the wall. Null unless it runs the full depth at one end. */
export function matCut(w: WallAt, r: Rect): [number, number] | null {
  const m = matRect(w), alongX = !(w.rot & 1);
  if (alongX ? r.z0 > m.z0 || r.z1 < m.z1 : r.x0 > m.x0 || r.x1 < m.x1) return null;
  const lo = alongX ? r.x0 - w.x : r.z0 - w.z, hi = alongX ? r.x1 - w.x : r.z1 - w.z;
  if (lo > 0 && hi < w.width) return null;
  const flip = (w.rot & 3) >= 2; // turned round, the wall counts from its far end
  return flip ? [w.width - hi, w.width - lo] : [lo, hi];
}

export interface SpotW { x: number; z: number; yaw: number; h: number; kind: UseSpot['kind']; y?: number }
export function spotWorld(o: PlacedObject, i: number): SpotW {
  const def = OBJ_BY_ID[o.type];
  const sp = def.spots[i];
  const p = localToWorldXZ(objPlacement(o, def), sp.x, o.flip ? def.d - sp.z : sp.z);
  return { x: p.x, z: p.z, yaw: rotYaw(o.rot) + sp.yaw + (o.flip ? Math.PI : 0), h: sp.h ?? 0, kind: sp.kind, y: sp.y };
}
export function objCenter(o: PlacedObject) {
  const def = OBJ_BY_ID[o.type];
  const r = objWorldRect(o, def);
  return { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 };
}

/** Occupancy per 1 m cell: 0 empty, else id of object/wall. */
export function buildOccupancy(st: GameState, ignoreId = -1) {
  const occ = new Int32Array(st.lot.w * st.lot.h);
  const mark = (r: { x0: number; z0: number; x1: number; z1: number }, id: number) => {
    for (let z = Math.max(0, r.z0); z < Math.min(st.lot.h, r.z1); z++) for (let x = Math.max(0, r.x0); x < Math.min(st.lot.w, r.x1); x++) occ[z * st.lot.w + x] = id;
  };
  for (const o of st.objects) if (o.id !== ignoreId) mark(objWorldRect(o, OBJ_BY_ID[o.type]), o.id);
  for (const w of st.walls) if (w.id !== ignoreId) mark(wallWorldRect(w), w.id);
  return occ;
}

const wallTop = (type: string) => { const d = WALL_BY_ID[type]; return profileExtents(d.tilts ? [d.profile[0], { ...d.profile[1], angle: d.tilts[0] }] : d.profile).height; };

export interface PlaceCheck { ok: boolean; reason?: string }

function rectFree(st: GameState, occ: Int32Array, r: { x0: number; z0: number; x1: number; z1: number }, share?: Set<number>): PlaceCheck {
  for (let z = r.z0; z < r.z1; z++) for (let x = r.x0; x < r.x1; x++) {
    if (!isOwned(st, x, z)) return { ok: false, reason: 'Outside your building — buy more land' };
    const id = occ[z * st.lot.w + x]; if (id && !share?.has(id)) return { ok: false, reason: 'Space is occupied' };
  }
  // keep the entrance clear
  const e = entranceCells(st);
  for (const c of e) if (c.x >= r.x0 && c.x < r.x1 && c.z >= r.z0 && c.z < r.z1) return { ok: false, reason: 'Keep the entrance clear' };
  return { ok: true };
}

type Rect = { x0: number; z0: number; x1: number; z1: number };
/** Does this bit of room wall run through the middle of a rectangle, rather than along its edge? */
export const cutsThrough = (p: { x: number; z: number; dir: number }, r: Rect) => (p.dir === 0 ? p.z > r.z0 && p.z < r.z1 && p.x >= r.x0 && p.x < r.x1 : p.x > r.x0 && p.x < r.x1 && p.z >= r.z0 && p.z < r.z1);
/** Is a bit of room wall between a spot and the thing it belongs to? */
const between = (q: { x: number; z: number; dir: number }, p: { x: number; z: number }, r: Rect) => {
  const nx = Math.max(r.x0 + 0.01, Math.min(r.x1 - 0.01, p.x)), nz = Math.max(r.z0 + 0.01, Math.min(r.z1 - 0.01, p.z));
  return q.dir === 0 ? p.x >= q.x && p.x < q.x + 1 && (nz - q.z) * (p.z - q.z) < 0 : p.z >= q.z && p.z < q.z + 1 && (nx - q.x) * (p.x - q.x) < 0;
};
const roomWall = (st: GameState, r: Rect): PlaceCheck => (st.partitions.some((p) => cutsThrough(p, r)) ? { ok: false, reason: 'There’s a room wall in the way' } : { ok: true });

export function canPlaceObject(st: GameState, type: string, x: number, z: number, rot: number, ignoreId = -1): PlaceCheck {
  const def = OBJ_BY_ID[type];
  if (!def) return { ok: false, reason: 'Unknown object' };
  const r = objWorldRect({ x, z, rot }, def);
  const occ = buildOccupancy(st, ignoreId);
  const c = rectFree(st, occ, r);
  if (!c.ok) return c;
  // and room to get past just inside it
  const e = st.lot.entrance, n = [[0, 1], [-1, 0], [0, -1], [1, 0]][e.side];
  if (!def.walkable && entranceCells(st).some((q) => q.x + n[0] >= r.x0 && q.x + n[0] < r.x1 && q.z + n[1] >= r.z0 && q.z + n[1] < r.z1)) return { ok: false, reason: 'Keep the entrance clear' };
  const cut = roomWall(st, r); if (!cut.ok) return cut;
  if (def.zone) {
    let okZone = false;
    for (let zz = r.z0; zz < r.z1; zz++) for (let xx = r.x0; xx < r.x1; xx++) if (def.zone.includes(st.zones[zz * st.lot.w + xx])) okZone = true;
    if (!okZone) return { ok: false, reason: `Must be placed in: ${def.zone.join(' / ')}` };
  }
  // use-spots must be inside the building, on this side of any room wall, and not blocked
  for (let i = 0; i < def.spots.length; i++) {
    const p = localToWorldXZ(objPlacement({ x, z, rot }, def), def.spots[i].x, def.spots[i].z);
    if (!isOwned(st, p.x, p.z)) return { ok: false, reason: 'Access side is blocked by the outer wall' };
    if (st.partitions.some((q) => between(q, p, r))) return { ok: false, reason: 'A room wall is in the way of the side people use' };
    const cx = Math.floor(p.x), cz = Math.floor(p.z);
    const id = occ[cz * st.lot.w + cx];
    if (id && !(cx >= r.x0 && cx < r.x1 && cz >= r.z0 && cz < r.z1)) {
      const other = st.objects.find((o) => o.id === id);
      if (!other || !OBJ_BY_ID[other.type].walkable) return { ok: false, reason: 'Access side is blocked' };
    }
  }
  return { ok: true };
}

/** Space a wall needs under the roof, for its anchors and the beam above. */
export const wallNeeds = (type: string) => Math.ceil((wallTop(type) + 0.5) * 10) / 10;
/** Why a wall won't fit under this roof, or null if it does. */
export function tooTall(st: GameState, type: string): string | null {
  const h = st.lot.height; if (h === undefined) return null;
  const need = wallNeeds(type);
  return need > h + 1e-6 ? `Needs ${need} m under the roof; this building has ${h} m` : null;
}

export function canPlaceWall(st: GameState, type: string, x: number, z: number, rot: number, width: number, ignoreId = -1): PlaceCheck {
  const def = WALL_BY_ID[type];
  if (!def) return { ok: false, reason: 'Unknown wall' };
  const tall = tooTall(st, type); if (tall) return { ok: false, reason: tall };
  if (width < def.minW || width > def.maxW) return { ok: false, reason: `Width must be ${def.minW}–${def.maxW} m` };
  const r = wallWorldRect({ x, z, rot, type, width });
  const occ = buildOccupancy(st, ignoreId);
  const share = new Set(st.walls.filter((o) => o.id !== ignoreId && sharedMat({ x, z, rot, type, width }, o)).map((o) => o.id));
  const c = rectFree(st, occ, r, share);
  if (!c.ok) return c;
  const cut = roomWall(st, r); if (!cut.ok) return cut;
  // a strip in front of the fall zone must be reachable
  let reachable = 0;
  const total = width;
  const fp = wallFootprint(type, width);
  for (let i = 0; i < width; i++) {
    const p = localToWorldXZ({ x, z, rot, w: width, d: fp.d }, i + 0.5, fp.d + 0.5);
    const id = isOwned(st, p.x, p.z) ? occ[Math.floor(p.z) * st.lot.w + Math.floor(p.x)] : -1;
    if (!id || share.has(id)) reachable++;
  }
  if (def.landing || def.room) {
    const p = localToWorldXZ({ x, z, rot, w: width, d: fp.d }, width - 0.5, fp.d + 0.5);
    if (!isOwned(st, p.x, p.z) || occ[Math.floor(p.z) * st.lot.w + Math.floor(p.x)]) return { ok: false, reason: def.room ? 'The freezer door needs open floor in front of it' : 'The walkway beside the landing needs open floor at the end of it' };
  }
  if (reachable < Math.min(2, total)) return { ok: false, reason: 'The fall zone needs open floor in front of it' };
  return { ok: true };
}

/** Can something go back where it stood a moment ago? Only the floor itself has to be free: it was allowed there before. */
export function stillFree(st: GameState, t: { id: number; type: string; width?: number }, x: number, z: number, rot: number): PlaceCheck {
  const occ = buildOccupancy(st, t.id), width = t.width;
  if (width === undefined) { const r = objWorldRect({ x, z, rot }, OBJ_BY_ID[t.type]), c = rectFree(st, occ, r); return c.ok ? roomWall(st, r) : c; }
  const w = { x, z, rot, type: t.type, width }, r = wallWorldRect(w);
  const c = rectFree(st, occ, r, new Set(st.walls.filter((o) => o.id !== t.id && sharedMat(w, o)).map((o) => o.id))); return c.ok ? roomWall(st, r) : c;
}

export function entranceCells(st: GameState) {
  const e = st.lot.entrance;
  const along = e.side === 0 || e.side === 2 ? { x: 1, z: 0 } : { x: 0, z: 1 };
  return [{ x: e.x, z: e.z }, { x: e.x + along.x, z: e.z + along.z }];
}
/** Points outside and just inside the main door (world). */
export function entrancePoints(st: GameState) {
  const e = st.lot.entrance;
  const n = [{ x: 0, z: -1 }, { x: 1, z: 0 }, { x: 0, z: 1 }, { x: -1, z: 0 }][e.side];
  const along = e.side === 0 || e.side === 2 ? { x: 1, z: 0 } : { x: 0, z: 1 };
  const cx = e.x + 0.5 + along.x * 0.5, cz = e.z + 0.5 + along.z * 0.5;
  return {
    inside: { x: cx - n.x * 1.1, z: cz - n.z * 1.1 },
    door: { x: cx + n.x * 0.5, z: cz + n.z * 0.5 },
    outside: { x: cx + n.x * 4, z: cz + n.z * 4 },
    normal: n,
  };
}

/** Building outline edges on the 1 m grid: [x, z, dir, isDoor] (dir 0 = edge along x at z). */
export function exteriorEdges(st: GameState) {
  const out: { x: number; z: number; dir: 0 | 1; door: boolean; outsideSide: number }[] = [];
  const W = st.lot.w, H = st.lot.h;
  const doors = new Set<string>();
  const e = st.lot.entrance;
  for (const c of entranceCells(st)) {
    if (e.side === 0) doors.add(`${c.x},${c.z},0`);
    else if (e.side === 2) doors.add(`${c.x},${c.z + 1},0`);
    else if (e.side === 3) doors.add(`${c.x},${c.z},1`);
    else doors.add(`${c.x + 1},${c.z},1`);
  }
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    if (!isOwned(st, x, z)) continue;
    if (!isOwned(st, x, z - 1)) out.push({ x, z, dir: 0, door: doors.has(`${x},${z},0`), outsideSide: -1 });
    if (!isOwned(st, x, z + 1)) out.push({ x, z: z + 1, dir: 0, door: doors.has(`${x},${z + 1},0`), outsideSide: 1 });
    if (!isOwned(st, x - 1, z)) out.push({ x, z, dir: 1, door: doors.has(`${x},${z},1`), outsideSide: -1 });
    if (!isOwned(st, x + 1, z)) out.push({ x: x + 1, z, dir: 1, door: doors.has(`${x + 1},${z},1`), outsideSide: 1 });
  }
  return out;
}

/** furniture with a floor of its own to step up on to */
const FLOORED: Record<string, number> = { shower: 0.076, stretch_mat: 0.05, softplay: 0.06 };
/** Where people dump their bags: on the front corners of each mat, square with the floor grid so everybody walks round them. */
export function bagSpots(st: GameState) {
  const out: { x: number; y: number; z: number; yaw: number; k: number }[] = [];
  for (const w of st.walls) {
    const f = wallFrame(w); if (f.matH < 0.1 || f.def.landing) continue;
    for (const [i, u] of (w.width < 5 ? [1] : [1, w.width - 1]).entries()) {
      const p = wallBase(f, u, undefined, f.pl.d - f.baseZ - 0.78), x = (Math.floor(p.x / NAV_RES) + 0.5) * NAV_RES, z = (Math.floor(p.z / NAV_RES) + 0.5) * NAV_RES;
      // corners shared with another wall's mat stay clear
      if (st.walls.some((o) => { if (o === w) return false; const r = wallWorldRect(o); return x > r.x0 - 0.8 && x < r.x1 + 0.8 && z > r.z0 - 0.8 && z < r.z1 + 0.8; })) continue;
      out.push({ x, y: f.matH, z, yaw: w.id * 1.7 + i * 2.1, k: (w.id * 7 + i * 3) % 60 });
    }
  }
  return out;
}
/** Rebuild navigation from the current layout. Outside the building is walkable only near the entrance. */
/** The parts of an object nobody can stand in, in its own coordinates. Counters leave the strip behind them for whoever serves. */
function solidParts(def: ObjDef): [number, number, number, number][] {
  const at = def.spots.find((q) => q.kind === 'staff'), m = 0.05;
  if (!at) return [[m, m, def.w - m, def.d - m]];
  const front: [number, number, number, number] = [m, Math.min(def.d - 0.3, at.z + 0.24), def.w - m, def.d - m];
  // the oven, the prep bench and the back bar
  if (def.id === 'pizza_counter') return [front, [m, m, at.x - 0.55, def.d - m], [at.x - 0.05, 0.02, def.w - m, 0.4]];
  return def.id === 'cafe_counter' ? [front, [m, 0.02, def.w - m, 0.44]] : [front];
}

/** Where to stand just before taking a place, and just after leaving it: in front of a bench, beside a chair that's
 *  pulled up to a table, behind whoever is using a machine. Null if the place is out in the open anyway. */
export const CHAIRS = new Set(['table', 'cowork', 'staff_table', 'office_desk']);
export function spotEntry(nav: NavGrid, o: PlacedObject, i: number): { x: number; z: number; chair?: boolean } | null {
  const w = spotWorld(o, i), fx = Math.sin(w.yaw), fz = Math.cos(w.yaw), sx = fz, sz = -fx;
  if (w.kind !== 'sit' && nav.walkableW(w.x, w.z)) return null;
  const at = (f: number, s: number) => ({ x: w.x + fx * f + sx * s, z: w.z + fz * f + sz * s });
  const seat = w.kind === 'sit', ways = CHAIRS.has(o.type) ? [at(-0.24, 0.66), at(-0.24, -0.66), at(-0.62, 0.3), at(-0.62, -0.3)]
    : seat ? [at(0.56, 0), at(0.75, 0), at(0.95, 0), at(1.2, 0)]
      : [...[0.7, 0.95, 1.2, 1.5].map((d) => at(-d, 0)), ...[0.7, 0.95, 1.2].flatMap((d) => [at(0, d), at(0, -d)]), ...[0.7, 1, 1.4].map((d) => at(d, 0))];
  const p = ways.find((q) => nav.walkableW(q.x, q.z) && !nav.cuts(w.x, w.z, q.x, q.z)); return p ? { ...p, chair: CHAIRS.has(o.type) } : null;
}

export function buildNav(st: GameState, nav: NavGrid) {
  nav.clear();
  const W = st.lot.w, H = st.lot.h;
  const ep = entrancePoints(st);
  // outdoors: walkable apron in front of the entrance (a path to the street)
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    if (isOwned(st, x, z)) continue;
    const dx = x + 0.5 - ep.outside.x, dz = z + 0.5 - ep.outside.z;
    const out = dx * ep.normal.x + dz * ep.normal.z, along = dx * ep.normal.z + dz * ep.normal.x;
    // the way in, and a strip of pavement along the front where a long line can wait
    const near = (Math.abs(dx) < 3.6 && Math.abs(dz) < 3.6) || (out > -1.6 && out < 1.1 && Math.abs(along) < 15);
    if (!near) nav.blockRectW(x, z, x + 1, z + 1);
  }
  const panel = (x: number, z: number, dir: 0 | 1, t: number) => nav.addSolid(dir ? x - t : x, dir ? z : z - t, dir ? x + t : x + 1, dir ? z + 1 : z + t);
  for (const ed of exteriorEdges(st)) if (!ed.door) { nav.blockEdge1m(ed.x, ed.z, ed.dir); panel(ed.x, ed.z, ed.dir, 0.1); }
  for (const p of st.partitions) if (!p.door) { nav.blockEdge1m(p.x, p.z, p.dir); panel(p.x, p.z, p.dir, 0.07); }
  for (const o of st.objects) {
    const def = OBJ_BY_ID[o.type];
    const r = objWorldRect(o, def);
    if (FLOORED[o.type]) nav.setRectW(nav.floorY, r.x0, r.z0, r.x1, r.z1, FLOORED[o.type]);
    if (def.walkable) {
      nav.setRectW(nav.cost, r.x0, r.z0, r.x1, r.z1, 0.4);
      // round the soft play blocks, not through them: across the middle, and in from the front between the arch and the ball pit
      if (o.type === 'softplay') for (const [u0, v0, u1, v1] of [[0, 0, 3, 1], [0, 2, 1, 3], [1.5, 2, 3, 3]]) { const p = localToWorldXZ(objPlacement(o, def), u0, v0), q = localToWorldXZ(objPlacement(o, def), u1, v1); nav.blockRectW(Math.min(p.x, q.x), Math.min(p.z, q.z), Math.max(p.x, q.x), Math.max(p.z, q.z)); }
      continue;
    }
    // shrink slightly so agents can brush past edges
    nav.blockRectW(r.x0 + 0.05, r.z0 + 0.05, r.x1 - 0.05, r.z1 - 0.05);
    for (const [u0, v0, u1, v1] of solidParts(def)) { const p = localToWorldXZ(objPlacement(o, def), u0, v0), q = localToWorldXZ(objPlacement(o, def), u1, v1); nav.addSolid(p.x, p.z, q.x, q.z); }
  }
  for (const p of standing(st)) {
    const [w, d] = PROP_SIZE[p.kind], hx = p.nz ? w / 2 : 0, hz = p.nx ? w / 2 : 0;
    nav.blockRectW(Math.min(p.x - hx, p.x + p.nx * d), Math.min(p.z - hz, p.z + p.nz * d), Math.max(p.x + hx, p.x + p.nx * d), Math.max(p.z + hz, p.z + p.nz * d));
  }
  for (const w of st.walls) {
    const f = wallFrame(w);
    const def = WALL_BY_ID[w.type];
    const r = wallWorldRect(w);
    // structure behind the base line is solid
    // and so is the floor under an overhang lower than head height
    const solidDepth = f.baseZ + Math.max(0.05, headroom(w));
    const a = localToWorldXZ(f.pl, 0, 0), b = localToWorldXZ(f.pl, f.pl.w, solidDepth);
    nav.blockRectW(Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z)); nav.addSolid(a.x, a.z, b.x, b.z);
    // padding: higher floor, people avoid crossing it casually
    const c = localToWorldXZ(f.pl, 0, solidDepth), d = localToWorldXZ(f.pl, f.pl.w, f.pl.d);
    const rx0 = Math.min(c.x, d.x), rx1 = Math.max(c.x, d.x), rz0 = Math.min(c.z, d.z), rz1 = Math.max(c.z, d.z);
    nav.setRectW(nav.cost, rx0, rz0, rx1, rz1, def.discipline === 'boulder' || def.discipline === 'training' || def.discipline === 'autobelay' ? 0.9 : 0.2);
    nav.setRectW(nav.floorY, rx0, rz0, rx1, rz1, f.matH);
    if (def.landing) {
      const p = localToWorldXZ(f.pl, 0, f.baseZ + DECK), q = localToWorldXZ(f.pl, f.pl.w - WALK, f.pl.d);
      nav.blockRectW(Math.min(p.x, q.x), Math.min(p.z, q.z), Math.max(p.x, q.x), Math.max(p.z, q.z));
    }
    if (def.room) {
      // solid all the way round but for the doorway
      const side = (lx0: number, lz0: number, lx1: number, lz1: number) => {
        const p = localToWorldXZ(f.pl, lx0, lz0), q = localToWorldXZ(f.pl, lx1, lz1), n = Math.round(Math.abs(p.x - q.x) + Math.abs(p.z - q.z));
        for (let i = 0; i < n; i++) if (Math.abs(p.x - q.x) > 0.5) nav.blockEdge1m(Math.round(Math.min(p.x, q.x)) + i, Math.round(p.z), 0); else nav.blockEdge1m(Math.round(p.x), Math.round(Math.min(p.z, q.z)) + i, 1);
      };
      side(0, 0, 0, f.pl.d); side(f.pl.w, 0, f.pl.w, f.pl.d); side(0, f.pl.d, f.pl.w - 1, f.pl.d);
    }
    void r;
  }
  for (const b of bagSpots(st)) nav.blockRectW(b.x - 0.2, b.z - 0.2, b.x + 0.2, b.z + 0.2);
  return nav;
}

/** Standing spot at the base of a route. */
export function routeBase(w: ClimbWall, laneU: number, outward = 0.42) {
  return wallBase(wallFrame(w), laneU, undefined, outward);
}

export function objectsProviding(st: GameState, tag: string) {
  return st.objects.filter((o) => !o.broken && OBJ_BY_ID[o.type].provides.includes(tag));
}
export function countZoneCells(st: GameState, zone: ZoneType) {
  let n = 0; for (const z of st.zones) if (z === zone) n++; return n;
}
export function ownedArea(st: GameState) {
  let n = 0; const ps = st.lot.plotSize;
  for (const o of st.lot.owned) if (o) n += ps * ps;
  return n;
}
export type { ObjDef };
