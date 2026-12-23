// Player commands. Every UI interaction that changes the game goes through here
// so costs, validation and messaging are consistent.
import { canImprove } from './team';
import { rangeOf, sponsoredBy } from './sponsors';
import type { Sim } from './sim';
import type { GameState, ClimbWall, PlacedObject, StaffRole, ZoneType, Staff, Prices, ClassSlot } from './types';
import { OBJ_BY_ID, SHOP_ITEMS, onShelf } from '../content/objects';
import { WALL_BY_ID, HOLD_SETS } from '../content/walls';
import { CLASS_BY_ID, EVENT_BY_ID, GUESTS, ROLE_BY_ID } from '../content/progression';
import { ZONE_BY_ID } from '../content/objects';
import { tooTall, canPlaceObject, stillFree, canPlaceWall, isOwned, plotsW, entranceCells, cutsThrough, objWorldRect, wallWorldRect } from './layout';
import { newObject, newWall } from './create';
import { setWall, settingCost, wallLanes } from './setting';
import { clamp } from '../util/math';
import { RNG } from '../util/math';
import { wallFootprint } from '../climbing/wallFrame';
import { remember } from './undo';
import { howToGet } from '../content/growth';

export interface Result { ok: boolean; reason?: string }
const fail = (reason: string): Result => ({ ok: false, reason });

export function unlockedWall(sim: Sim, id: string) {
  const d = WALL_BY_ID[id];
  if (!d) return fail('Unknown');
  if (d.unlock && !sim.has(d.unlock)) return fail(howToGet(d.unlock));
  const tall = tooTall(sim.st, id); if (tall) return fail(tall);
  return { ok: true };
}
export function unlockedObject(sim: Sim, id: string) {
  const d = OBJ_BY_ID[id];
  if (!d) return fail('Unknown');
  if (d.unlock && !sim.has(d.unlock)) return fail(howToGet(d.unlock));
  if (d.stars && sim.st.reputation < d.stars && !sim.st.sandbox?.allUnlocked) return fail(`Requires ${d.stars}★`);
  return { ok: true };
}
export function wallCost(type: string, width: number) { return Math.round(WALL_BY_ID[type].costPerM * width); }

export function buildObject(sim: Sim, type: string, x: number, z: number, rot: number): Result {
  const u = unlockedObject(sim, type); if (!u.ok) return u;
  const def = OBJ_BY_ID[type];
  if (def.cat === 'Rewards' && sim.st.objects.some((o) => o.type === type)) return fail('There’s only one of these');
  const c = canPlaceObject(sim.st, type, x, z, rot); if (!c.ok) return c;
  if (!sim.canAfford(def.cost)) return fail('Not enough money');
  sim.expense('Construction', def.cost);
  sim.st.objects.push({ ...newObject(sim.st, type, x, z, rot), bought: sim.st.day, placedAt: clockOf(sim.st) });
  sim.rebuildLayout();
  sim.sound('build', x, z);
  return { ok: true };
}

export function buildWall(sim: Sim, type: string, x: number, z: number, rot: number, width: number, color: string): Result {
  const u = unlockedWall(sim, type); if (!u.ok) return u;
  const c = canPlaceWall(sim.st, type, x, z, rot, width); if (!c.ok) return c;
  const holds = settingCost(sim.st, Math.max(1, Math.floor(width / WALL_BY_ID[type].laneWidth))), cost = wallCost(type, width) + holds;
  if (!sim.canAfford(cost)) return fail('Not enough money');
  sim.expense('Construction', cost);
  const w = newWall(sim.st, type, x, z, rot, width, color); w.bought = sim.st.day; w.placedAt = clockOf(sim.st); w.holdsPaid = holds;
  sim.st.walls.push(w);
  const setter = sim.st.staff.find((s) => s.role === 'setter') ?? null;
  setWall(sim.st, w, setter, new RNG(sim.rng.int(1, 1e9)), sim.st.day);
  sim.st.stats.routesSet += w.routes.length;
  sim.count('routesSet', w.routes.length);
  sim.rebuildLayout();
  sim.routeVersion++;
  sim.sound('build', x, z);
  sim.notify('good', `${WALL_BY_ID[type].name} built`, `${w.routes.length} opening routes are ready to climb.`, { x, z });
  return { ok: true };
}

/** Everything back if it was only bought today, otherwise 40% of the price. */
export function refundOf(sim: Sim, t: PlacedObject | ClimbWall) {
  const price = 'routes' in t ? wallCost(t.type, t.width) : OBJ_BY_ID[t.type].cost, today = t.bought === sim.st.day;
  // a reset that was paid for but never started comes back too
  return (today ? price : price * 0.4) + ('routes' in t ? (today ? t.holdsPaid ?? 0 : 0) + (sim.st.setterQueue.includes(t.id) ? t.resetPaid ?? 0 : 0) : 0);
}
export function removeThing(sim: Sim, id: number): Result {
  const st = sim.st;
  const o = st.objects.find((x) => x.id === id);
  if (o) {
    st.objects.splice(st.objects.indexOf(o), 1);
    const back = refundOf(sim, o);
    sim.income('Refunds', back);
    kickUsers(sim, id);
    remember(sim, `Removed ${OBJ_BY_ID[o.type].name}`, () => { st.objects.push(o); sim.unearn('Refunds', back); }, () => (sim.canAfford(back) ? stillFree(st, o, o.x, o.z, o.rot) : fail('you’ve spent the money it sold for')));
    sim.rebuildLayout();
    return { ok: true };
  }
  const w = st.walls.find((x) => x.id === id);
  if (w) {
    st.walls.splice(st.walls.indexOf(w), 1);
    const back = refundOf(sim, w), queued = st.setterQueue.includes(id);
    sim.income('Refunds', back);
    remember(sim, `Removed ${WALL_BY_ID[w.type].name}`, () => { st.walls.push(w); if (queued) st.setterQueue.push(id); sim.unearn('Refunds', back); }, () => (sim.canAfford(back) ? stillFree(st, w, w.x, w.z, w.rot) : fail('you’ve spent the money it sold for')));
    st.setterQueue = st.setterQueue.filter((x) => x !== id);
    sim.rebuildLayout(); sim.offWall(id);
    sim.routeVersion++;
    return { ok: true };
  }
  return fail('Nothing to remove');
}

function kickUsers(sim: Sim, objId: number) {
  for (const [k, v] of sim.reservations) if (k.startsWith(`o${objId}:`)) { sim.reservations.delete(k); const a = sim.byId.get(v); if (a) { (a.ai as any).lockY = null; } }
}

export const clockOf = (st: GameState) => st.day * 1440 + st.minute;
export const MOVE_SHARE = 0.15;
/** Moving is free for a day after something is put down, then costs a small share of its price. Paying for a move starts a new free day, so it can be nudged into place. */
export function moveCost(sim: Sim, t: PlacedObject | ClimbWall): number {
  if (clockOf(sim.st) - (t.placedAt ?? t.builtDay * 1440) < 1440) return 0;
  return Math.round(('routes' in t ? wallCost(t.type, t.width) : OBJ_BY_ID[t.type].cost) * MOVE_SHARE / 5) * 5;
}
/** Settle up for a move. Hands back what undoing it should do. */
function payToMove(sim: Sim, t: PlacedObject | ClimbWall, cost: number) {
  const was = t.placedAt; if (!cost) return () => {};
  sim.expense('Construction', cost); t.placedAt = clockOf(sim.st);
  return () => { sim.unspend('Construction', cost); t.placedAt = was; };
}
export function moveThing(sim: Sim, id: number, x: number, z: number, rot: number): Result {
  const st = sim.st;
  const o = st.objects.find((q) => q.id === id);
  if (o) {
    const c = canPlaceObject(st, o.type, x, z, rot, id); if (!c.ok) return c;
    const was = { x: o.x, z: o.z, rot: o.rot }; if (was.x === x && was.z === z && was.rot === rot) return { ok: true };
    const cost = moveCost(sim, o); if (cost && !sim.canAfford(cost)) return fail('Not enough money');
    const unpay = payToMove(sim, o, cost);
    remember(sim, `Moved ${OBJ_BY_ID[o.type].name}`, () => { Object.assign(o, was); unpay(); kickUsers(sim, id); }, () => (st.objects.includes(o) ? stillFree(st, o, was.x, was.z, was.rot) : fail('It’s been sold')));
    o.x = x; o.z = z; o.rot = rot;
    kickUsers(sim, id);
    sim.rebuildLayout();
    return { ok: true };
  }
  const w = st.walls.find((q) => q.id === id);
  if (w) {
    const c = canPlaceWall(st, w.type, x, z, rot, w.width, id); if (!c.ok) return c;
    const was = { x: w.x, z: w.z, rot: w.rot }; if (was.x === x && was.z === z && was.rot === rot) return { ok: true };
    const cost = moveCost(sim, w); if (cost && !sim.canAfford(cost)) return fail('Not enough money');
    const unpay = payToMove(sim, w, cost);
    remember(sim, `Moved ${WALL_BY_ID[w.type].name}`, () => { Object.assign(w, was); unpay(); sim.rebuildLayout(); sim.offWall(id); }, () => (st.walls.includes(w) ? stillFree(st, w, was.x, was.z, was.rot) : fail('It’s been sold')));
    w.x = x; w.z = z; w.rot = rot;
    sim.rebuildLayout(); sim.offWall(id);
    sim.routeVersion++;
    return { ok: true };
  }
  return fail('Not found');
}

export function resizeWall(sim: Sim, id: number, width: number): Result {
  const st = sim.st;
  const w = st.walls.find((q) => q.id === id); if (!w) return fail('Not found');
  const c = canPlaceWall(st, w.type, w.x, w.z, w.rot, width, id); if (!c.ok) return c;
  const delta = width - w.width;
  const cost = delta > 0 ? wallCost(w.type, delta) : 0;
  if (!sim.canAfford(cost)) return fail('Not enough money');
  sim.expense('Construction', cost);
  if (delta < 0) sim.income('Refunds', wallCost(w.type, -delta) * (w.bought === st.day ? 1 : 0.4));
  w.width = width;
  setWall(st, w, st.staff.find((s) => s.role === 'setter') ?? null, new RNG(sim.rng.int(1, 1e9)));
  sim.rebuildLayout(); sim.offWall(id);
  sim.routeVersion++;
  return { ok: true };
}

/** Only floor that changes is charged for. */
export function zoneCost(st: GameState, zone: ZoneType, x0: number, z0: number, x1: number, z1: number) {
  let n = 0; if (zone === 'none') return 0;
  for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (isOwned(st, x, z) && st.zones[z * st.lot.w + x] !== zone) n++;
  return n * 12;
}
export function paintZone(sim: Sim, zone: ZoneType, x0: number, z0: number, x1: number, z1: number): Result {
  const st = sim.st;
  if (zone !== 'none' && ZONE_BY_ID[zone]?.unlock && !sim.has(ZONE_BY_ID[zone].unlock!)) return fail(howToGet(ZONE_BY_ID[zone].unlock!));
  const was = [...st.zones];
  const cost = zoneCost(st, zone, x0, z0, x1, z1); if (!sim.canAfford(cost)) return fail('Not enough money');
  let n = 0;
  for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
    if (!isOwned(st, x, z)) continue;
    st.zones[z * st.lot.w + x] = zone; n++;
  }
  sim.expense('Construction', cost);
  if (n) remember(sim, 'Painted a room', () => { st.zones.splice(0, st.zones.length, ...was); sim.unspend('Construction', cost); });
  sim.rebuildLayout();
  return n ? { ok: true } : fail('Paint inside your building');
}

/** The way in has to stay open: two metres in from the front door, all the way across it. */
function atDoor(st: GameState, x: number, z: number, dir: 0 | 1) {
  const e = st.lot.entrance, n = [[0, 1], [-1, 0], [0, -1], [1, 0]][e.side], cells = entranceCells(st).flatMap((c) => [0, 1, 2].map((k) => [c.x + n[0] * k, c.z + n[1] * k]));
  const has = (cx: number, cz: number) => cells.some((c) => c[0] === cx && c[1] === cz), other = dir === 0 ? has(x, z - 1) : has(x - 1, z);
  return has(x, z) && other;
}
const inTheWay = (st: GameState, p: { x: number; z: number; dir: 0 | 1 }) => [...st.walls.map((w) => wallWorldRect(w)), ...st.objects.map((o) => objWorldRect(o, OBJ_BY_ID[o.type]))].some((r) => cutsThrough(p, r));
/** Toggle a partition on a 1 m edge: none → wall → door → window → none. */
export function cyclePartition(sim: Sim, x: number, z: number, dir: 0 | 1, mode: 'wall' | 'door' | 'window' | 'remove'): Result {
  const st = sim.st;
  const i = st.partitions.findIndex((p) => p.x === x && p.z === z && p.dir === dir);
  // anything since built across where a room wall stood stops it going back
  const back = (was: typeof st.partitions) => () => (was.some((p) => !st.partitions.some((q) => q.x === p.x && q.z === p.z && q.dir === p.dir) && (atDoor(st, p.x, p.z, p.dir) || inTheWay(st, p))) ? fail('Something is in the way') : { ok: true });
  if (mode === 'remove') {
    if (i >= 0) { const was = [...st.partitions]; st.partitions.splice(i, 1); remember(sim, 'Took out a room wall', () => { st.partitions = was; }, back(was)); }
    sim.rebuildLayout(); return { ok: true };
  }
  // must be inside the building on both sides
  const a = dir === 0 ? [x, z - 1] : [x - 1, z];
  if (!isOwned(st, x, z) || !isOwned(st, a[0], a[1])) return fail('Partitions go inside the building');
  if (atDoor(st, x, z, dir)) return fail('That would block the front door');
  if (i < 0 && inTheWay(st, { x, z, dir })) return fail('Something is in the way');
  const cost = mode === 'window' ? 160 : mode === 'door' ? 220 : 90;
  if (!sim.canAfford(cost)) return fail('Not enough money');
  sim.expense('Construction', cost);
  const p = { x, z, dir, door: mode === 'door' || undefined, window: mode === 'window' || undefined };
  const was = [...st.partitions];
  remember(sim, 'Partition', () => { st.partitions = was; sim.unspend('Construction', cost); }, back(was));
  if (i >= 0) st.partitions[i] = p; else st.partitions.push(p);
  sim.rebuildLayout();
  return { ok: true };
}

export const SHOE_PAIR_COST = 45;
/** Add rental pairs to a shoe rack (up to 60 per rack). */
export function buyShoes(sim: Sim, id: number, pairs: number): Result {
  const o = sim.st.objects.find((x) => x.id === id);
  if (!o || o.type !== 'shoe_rack') return fail('Not a shoe rack');
  const cur = o.stock ?? 10;
  const n = Math.min(pairs, 60 - cur);
  if (n <= 0) return fail('This rack is full (60 pairs)');
  const cost = n * SHOE_PAIR_COST;
  if (!sim.canAfford(cost)) return fail('Not enough money');
  sim.expense('Equipment', cost);
  o.stock = cur + n;
  return { ok: true };
}

/** Is there anywhere left for even a small bouldering wall? */
const fits = new WeakMap<Sim, { v: number; yes: boolean }>();
export function roomForWall(sim: Sim) {
  const c = fits.get(sim); if (c?.v === sim.layoutVersion) return c.yes;
  const st = sim.st; let yes = false;
  for (let z = 0; z < st.lot.h && !yes; z++) for (let x = 0; x < st.lot.w && !yes; x++) if (isOwned(st, x, z)) for (let r = 0; r < 4 && !yes; r++) yes = canPlaceWall(st, 'b_vertical', x, z, r, 4).ok;
  fits.set(sim, { v: sim.layoutVersion, yes }); return yes;
}
/** The cheapest plot next door that's for sale, or null. */
export function nextPlot(sim: Sim): number | null {
  const L = sim.st.lot, W = plotsW(sim.st), next = (i: number) => (i % W > 0 && L.owned[i - 1]) || (i % W < W - 1 && L.owned[i + 1]) || L.owned[i - W] || L.owned[i + W];
  const prices = L.plotCost.filter((_, i) => !L.owned[i] && !L.locked[i] && next(i));
  return prices.length ? Math.min(...prices) : null;
}
export function buyPlot(sim: Sim, px: number, pz: number): Result {
  const st = sim.st;
  const i = pz * plotsW(st) + px;
  if (st.lot.owned[i]) return fail('Already owned');
  if (st.lot.locked[i]) return fail('This plot is not for sale');
  const pw = plotsW(st), ph = Math.floor(st.lot.h / st.lot.plotSize);
  const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => { const x = px + dx, z = pz + dz; return x >= 0 && z >= 0 && x < pw && z < ph && st.lot.owned[z * pw + x]; });
  if (!adj) return fail('Must border your building');
  // the entrance must stay on the outside wall
  const cost = st.lot.plotCost[i];
  if (!sim.canAfford(cost)) return fail('Not enough money');
  st.lot.owned[i] = true;
  const ent = entranceCells(st);
  const e = st.lot.entrance;
  const n = [[0, -1], [1, 0], [0, 1], [-1, 0]][e.side];
  if (ent.some((c) => isOwned(st, c.x + n[0], c.z + n[1]))) { st.lot.owned[i] = false; return fail('That would block the main entrance'); }
  sim.expense('Land', cost);
  sim.rebuildLayout();
  sim.notify('good', 'Building expanded', `Plot purchased for £${cost.toLocaleString()}. Rent increases with floor area.`);
  return { ok: true };
}

// ------------------------------------------------------------------ staff
export function hire(sim: Sim, s: Staff): Result {
  const role = ROLE_BY_ID[s.role];
  if (role.unlock && !sim.has(role.unlock)) return fail(howToGet(role.unlock));
  const fee = Math.round(s.salary * 3);
  if (!sim.canAfford(fee)) return fail('Not enough money for the hiring fee');
  sim.expense('Recruitment', fee);
  s.id = sim.st.nextId++;
  s.hiredDay = sim.st.day;
  sim.st.staff.push(s);
  if (sim.st.minute < 22 * 60) sim.spawnStaff(s);
  sim.notify('good', `${s.name} hired`, `Your new ${role.name} starts right away.`);
  return { ok: true };
}
/** Five days' pay in lieu. */
export const severance = (s: Staff) => s.salary * 5;
export const trainCost = (sim: Sim, s: Staff) => Math.round((600 + s.level * 250) * (sim.has('r_hr') ? 0.75 : 1));
export function fire(sim: Sim, id: number): Result {
  const st = sim.st;
  const s = st.staff.find((x) => x.id === id); if (!s) return fail('Not found');
  st.staff.splice(st.staff.indexOf(s), 1);
  sim.expense('Severance', severance(s));
  const a = sim.staffAgent(id);
  if (a) (a.ai as any).leaving = true;
  for (const o of st.staff) o.morale = clamp(o.morale - 0.03, 0, 1);
  return { ok: true };
}
export function setSalary(sim: Sim, id: number, salary: number): Result {
  const s = sim.st.staff.find((x) => x.id === id); if (!s) return fail('Not found');
  salary = Math.round(clamp(salary, 40, 600));
  const raise = salary - s.salary; if (!raise) return fail(raise === 0 && salary >= 600 ? 'That’s the most anyone is paid here' : 'That’s the least you can pay');
  s.morale = clamp(s.morale + clamp(raise / s.salary, -0.5, 0.5) * 0.9, 0, 1);
  s.salary = salary;
  return { ok: true };
}
export function trainStaff(sim: Sim, id: number): Result {
  const s = sim.st.staff.find((x) => x.id === id); if (!s) return fail('Not found');
  if (s.trainingUntil && s.trainingUntil > sim.st.day) return fail('Already training');
  if (!canImprove(s)) return fail('There’s nothing left to teach them');
  const cost = trainCost(sim, s);
  if (!sim.canAfford(cost)) return fail('Not enough money');
  sim.expense('Training', cost);
  s.trainingUntil = sim.st.day + 2;
  s.morale = clamp(s.morale + 0.08, 0, 1);
  const a = sim.staffAgent(id); if (a) (a.ai as any).leaving = true;
  return { ok: true };
}
export function setShift(sim: Sim, id: number, shift: Staff['shift']) { const s = sim.st.staff.find((x) => x.id === id); if (s) s.shift = shift; }
export function setRole(sim: Sim, id: number, role: StaffRole) { void sim; void id; void role; }

// ------------------------------------------------------------------ routes
export function queueReset(sim: Sim, wallId: number): Result {
  const st = sim.st;
  const w = st.walls.find((x) => x.id === wallId); if (!w) return fail('Not found');
  if (st.setterQueue.includes(wallId)) return fail('Already queued');
  if (!st.staff.some((s) => s.role === 'setter')) return fail('Hire a route setter first');
  const cost = settingCost(st, wallLanes(w).length);
  if (!sim.canAfford(cost)) return fail('Not enough money');
  sim.expense('Holds & setting', cost);
  st.setterQueue.push(wallId); w.resetPaid = cost;
  return { ok: true };
}
/** Call off a reset and get the money back, unless somebody is already up there stripping it. */
export function cancelReset(sim: Sim, wallId: number): Result {
  const st = sim.st, w = sim.wall(wallId); if (!st.setterQueue.includes(wallId)) return fail('Not in the queue');
  if (sim.agents.some((a) => (a.ai as any).settingWall === wallId)) return fail('Your setter has already started');
  st.setterQueue = st.setterQueue.filter((x) => x !== wallId);
  if (w?.resetPaid) { sim.unspend('Holds & setting', w.resetPaid); w.resetPaid = undefined; }
  return { ok: true };
}
export function setHoldSet(sim: Sim, id: string): Result {
  const h = HOLD_SETS.find((x) => x.id === id); if (!h) return fail('Unknown');
  if (h.unlock && !sim.has(h.unlock)) return fail(howToGet(h.unlock));
  sim.st.holdSet = id; return { ok: true };
}
export function setWallColor(sim: Sim, wallId: number, color: string) { const w = sim.wall(wallId); if (w) { w.color = color; sim.routeVersion++; sim.layoutVersion++; } }

// ------------------------------------------------------------------ prices & business
export function setPrice(sim: Sim, key: keyof Prices, v: number) { (sim.st.prices as any)[key] = Math.max(0, v); }
export function setMarketing(sim: Sim, budget: number) { sim.st.marketing.budget = clamp(Math.round(budget), 0, 1500); }
export function runCampaign(sim: Sim): Result {
  if (!sim.has('r_marketing')) return fail(howToGet('r_marketing'));
  const st = sim.st;
  if (st.marketing.campaign && st.marketing.campaign.until > st.day) return fail('A campaign is already running');
  const cost = 3000;
  if (!sim.canAfford(cost)) return fail('Not enough money');
  sim.expense('Marketing', cost);
  st.marketing.campaign = { id: 'social', until: st.day + 10 };
  return { ok: true };
}
export function takeLoan(sim: Sim, amount: number): Result {
  const st = sim.st;
  const limit = 20000 + st.reputation * 20000;
  if (st.loan + amount > limit) return fail(`Your credit limit is £${Math.round(limit).toLocaleString()}`);
  st.loan += amount; st.money += amount;
  return { ok: true };
}
export function repayLoan(sim: Sim, amount: number): Result {
  const st = sim.st;
  const a = Math.min(amount, st.loan, Math.max(0, st.money));
  st.loan -= a; st.money -= a;
  return { ok: true };
}

// ------------------------------------------------------------------ classes & events
export function addClass(sim: Sim, type: string, day: number, hour: number): Result {
  const def = CLASS_BY_ID[type];
  if (def.unlock && !sim.has(def.unlock)) return fail(howToGet(def.unlock));
  const st = sim.st;
  if (st.classes.some((c) => c.day === day && c.hour === hour)) return fail('That slot is taken');
  const slot: ClassSlot = { id: st.nextId++, type, day, hour, instructorId: null, capacity: def.capacity, enabled: true };
  st.classes.push(slot);
  return { ok: true };
}
export function removeClass(sim: Sim, id: number) { sim.st.classes = sim.st.classes.filter((c) => c.id !== id); }

export function eventRequirements(sim: Sim, type: string): { ok: boolean; missing: string[] } {
  const def = EVENT_BY_ID[type];
  const st = sim.st;
  const missing: string[] = [];
  if (def.unlock && !sim.has(def.unlock)) missing.push(howToGet(def.unlock));
  if (def.stars && st.reputation < def.stars && !st.sandbox?.allUnlocked) missing.push(`${def.stars}★ reputation`);
  for (const n of def.needs) {
    const [k, v] = n.split(':');
    const num = +(v ?? 1);
    if (k === 'boulder' && st.walls.filter((w) => WALL_BY_ID[w.type].discipline === 'boulder').length < num) missing.push(num > 1 ? `${num} bouldering walls` : 'A bouldering wall');
    const disc = (d: string[]) => st.walls.filter((w) => d.includes(WALL_BY_ID[w.type].discipline));
    if (k === 'roped' && !disc(['toprope', 'lead', 'autobelay']).length) missing.push('A roped wall');
    if (k === 'lead' && !disc(['lead']).length) missing.push('A lead wall');
    if (k === 'autobelay' && disc(['autobelay']).reduce((n, w) => n + wallLanes(w).length, 0) < num) missing.push(`${num} auto-belay lines`);
    if (k === 'drop' && !st.walls.some((w) => WALL_BY_ID[w.type].landing)) missing.push('A foam pit, airbag or pool wall');
    if (k === 'setter' && st.staff.filter((s) => s.role === 'setter').length < num) missing.push(`${num} route setter${num > 1 ? 's' : ''}`);
    if (k === 'instructor' && !st.staff.some((s) => s.role === 'instructor')) missing.push('An instructor');
    if (k === 'comp_boulder' && !st.walls.some((w) => w.type === 'b_comp')) missing.push('Competition Boulder Wall');
    if (k === 'comp_lead' && !st.walls.some((w) => w.type === 'l_comp')) missing.push('Competition Lead Wall');
    if (k === 'spectator') {
      const seats = st.objects.filter((o) => OBJ_BY_ID[o.type].provides.includes('spectate')).reduce((s, o) => s + (OBJ_BY_ID[o.type].capacity ?? 0), 0);
      if (seats < num) missing.push(`${num} spectator seats`);
    }
  }
  return { ok: !missing.length, missing };
}
/** Sponsors look after their own: some events cost half when the right name is on the wall. */
export function eventCost(sim: Sim, type: string) {
  const d = EVENT_BY_ID[type], by = d.guest ? GUESTS[d.guest].sponsor : type === 'drop_night' ? 'tamebull' : undefined;
  return Math.round(d.cost * (by && sponsoredBy(sim.st, by) ? 0.5 : 1));
}
export function bookEvent(sim: Sim, type: string, daysAhead: number, hour: number, wallId?: number): Result {
  const def = EVENT_BY_ID[type];
  const req = eventRequirements(sim, type);
  if (!req.ok) return fail('Missing: ' + req.missing.join(', '));
  const st = sim.st;
  const day = st.day + Math.max(1, daysAhead);
  if (st.events.some((e) => e.day === day && e.status === 'booked')) return fail('Another event is booked that day');
  const cost = eventCost(sim, type); if (!sim.canAfford(cost)) return fail('Not enough money');
  sim.expense('Events', cost);
  st.events.push({ id: st.nextId++, type, day, hour, status: 'booked', wallId });
  return { ok: true };
}

/** Fix a tilting board at one angle, or leave it to whoever's climbing. */
export function setAngle(sim: Sim, id: number, angle?: number) {
  const w = sim.wall(id), t = w && WALL_BY_ID[w.type].tilts; if (!w || !t) return;
  w.lockAngle = angle; if (angle !== undefined) w.toAngle = Math.max(t[0], Math.min(t[1], angle));
}

/** Choose whose range goes on a shelf. What's already on it is sent back. */
export function setBrand(sim: Sim, id: number, brand: string) {
  const o = sim.st.objects.find((x) => x.id === id), sells = o && OBJ_BY_ID[o.type].sells; if (!o || !sells || (o.brand ?? '') === brand) return;
  sim.income('Stock returned', Math.round(onShelf(o) * rangeOf(sim, sells.item, o.brand, SHOP_ITEMS[sells.item]).unit * 0.8)); o.stock = 0; o.brand = brand || undefined; sim.stockVersion++; sim.layoutVersion++;
}
/** Player tops up a shop fixture straight away. */
export function restockShelf(sim: Sim, id: number): Result {
  const o = sim.st.objects.find((x) => x.id === id), sells = o && OBJ_BY_ID[o.type].sells;
  if (!o || !sells) return fail('Nothing to restock');
  const n = sells.slots - onShelf(o), cost = n * rangeOf(sim, sells.item, o.brand, SHOP_ITEMS[sells.item]).unit;
  if (n <= 0) return fail('Already full');
  if (!sim.canAfford(cost)) return fail('Not enough money');
  sim.expense('Stock', cost);
  o.stock = sells.slots; sim.stockVersion++;
  return { ok: true };
}

export function setFootprintPreview(type: string, width: number) { return wallFootprint(type, width); }
