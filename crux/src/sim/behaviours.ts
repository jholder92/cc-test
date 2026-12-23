// Behaviour coroutines for customers, staff, classes and events. Each agent
// runs a generator; `yield` hands control back for one simulation step.
import { drive, handSkill, teachSkill, tookBreak, worked as putIn, working } from './team';
import { LID_OPEN, LID_SHUT } from '../content/laptop';
import { PUT_DOWN, buzzing, shoutPaid, stoke } from './play';
import { panAt } from './friends';
import { onJoin, onTop } from './pace';
import { dressAgain, spa } from './spa';
import { sponsoredBy } from './sponsors';
import { extra, extrasFor, pint, ringBell } from './extras';
import { CLIP_IN, CLIP_OUT, GATE_NEAR } from '../climbing/belayGate';
import { standBase, standOff } from '../climbing/clearance';
import { dropSeconds, exitPoint } from '../climbing/landing';
import { GROUND_PHASES, type Agent, type AnimKind, type ClimbSession } from './agentTypes';
import type { Sim, AgentAI, Visit, Gen, DeskRT, ClassRT } from './sim';
import type { ClimbWall, Person, PlacedObject } from './types';
import { DAY_CLOSE } from './types';
import { OBJ_BY_ID, onShelf } from '../content/objects';
import { WALL_BY_ID } from '../content/walls';
import { CLASS_BY_ID, SCENARIO_BY_ID } from '../content/progression';
import { activeMembers } from './progress';
import { CHAIRS, isOwned, spotEntry, spotWorld, entrancePoints, zoneAt, type SpotW } from './layout';
import { mingle, pizza } from './social';
import { afterVisit, beforeScore, crave, dayPassFor, faceDid, greet, menuWorth, partyDid, rule, served, uncrave, town } from './town';
import { restock, shop } from './shop';
import { leanOf, wallFrame, wallBase, wallLocalToWorld, wallPoint, wallNormal } from '../climbing/wallFrame';
import { moveSuccessChance, routeFreshness, contactsAt, routeU, stripOf, type Route } from '../climbing/routes';
import { perceivedGrade, pickProblem, setWall, wallLanes } from './setting';
import { clamp, angleDiff } from '../util/math';
import { V3 } from '../util/math';
import { NAV_RES } from './nav';

export type G<T = void> = Generator<void, T, void>;

// ============================================================ primitives
export function* wait(sim: Sim, sec: number): G {
  let t = 0;
  while (t < sec) { yield; t += sim.dt; }
}
export function* waitUntil(sim: Sim, cond: () => boolean, timeout: number): G<boolean> {
  let t = 0;
  while (!cond()) { if (t > timeout) return false; yield; t += sim.dt; }
  return true;
}
export function setAnim(a: Agent, anim: AnimKind, v?: number) {
  if (a.anim !== anim) { a.anim = anim; a.animT = 0; }
  if (v !== undefined) a.animVar = v;
}
export function faceTo(a: Agent, x: number, z: number) { a.yaw = Math.atan2(x - a.x, z - a.z); }

/** tol: how close counts as there. Doorways use a wide one so crowds flow through. */
export function* walkTo(sim: Sim, a: Agent, x: number, z: number, timeout = 90, tol = 0.12, until?: () => boolean): G<boolean> {
  const ai = a.ai as AgentAI;
  ai.arriveR = tol;
  ai.lockY = null; ai.stepping = null; a.climb = null;
  if (Math.hypot(a.x - x, a.z - z) < Math.max(0.2, tol)) { ai.arrived = true; return true; }
  ai.arrived = false;
  ai.goal = { x, z };
  if (ai.exit) yield* getUp(sim, a);
  if (!sim.nav.walkableW(a.x, a.z)) sim.unstick(a);
  const staff = a.kind === 'staff', path = sim.nav.findPath(a.x, a.z, x, z, undefined, staff);
  if (!path) { ai.goal = null; return walkFailed(sim, a, x, z); }
  a.path = path; a.pathIdx = 0;
  setAnim(a, 'walk');
  let t = 0, repaths = 0;
  while (!ai.arrived) {
    yield;
    t += sim.dt;
    if (until?.()) { a.path = []; ai.goal = null; setAnim(a, 'idle'); return true; }
    if (ai.stuck > 2.2 || (!a.path.length && !ai.arrived)) {
      ai.stuck = 0;
      repaths++;
      const p2 = sim.nav.findPath(a.x, a.z, x, z, undefined, staff);
      if (!p2 || repaths > 6) { a.path = []; ai.goal = null; setAnim(a, 'idle'); return walkFailed(sim, a, x, z); }
      a.path = p2; a.pathIdx = 0;
    }
    if (t > timeout) { a.path = []; ai.goal = null; setAnim(a, 'idle'); return walkFailed(sim, a, x, z); }
  }
  ai.goal = null;
  ai.walkFails = 0;
  setAnim(a, 'idle');
  return true;
}

export const RACK_DEFAULT_PAIRS = 10;
/** Pairs out are the ones on the feet of people who are here, so none can go missing when the gym shuts or a game is loaded. */
export const rackOut = (sim: Sim, o: PlacedObject) => sim.agents.reduce((n, a) => n + +((a.ai as AgentAI).visit?.rentedFrom === o.id), 0);
export const rackFree = (sim: Sim, o: PlacedObject) => (o.stock ?? RACK_DEFAULT_PAIRS) - rackOut(sim, o);

/** Repeated failures mean the agent is boxed in: hop it to a free cell near the goal, and send customers home. */
function walkFailed(sim: Sim, a: Agent, x: number, z: number): false {
  const ai = a.ai as AgentAI;
  ai.walkFails = (ai.walkFails ?? 0) + 1;
  if (a.kind === 'customer' && ai.walkFails >= 4) ai.leaving = true;
  if (ai.walkFails >= 3) {
    const here = sim.nav.findPath(a.x, a.z, x, z);
    if (!here) {
      const c = sim.nav.nearestWalkable(x, z, 12) ?? sim.nav.nearestWalkable(a.x, a.z, 20);
      if (c) { a.x = (c[0] + 0.5) * NAV_RES; a.z = (c[1] + 0.5) * NAV_RES; a.y = sim.nav.heightAt(a.x, a.z); }
    }
    ai.walkFails = 0;
  }
  return false;
}

/** Walk to (near) a spot then step into it precisely. */
/** Cabins you can only walk into from the front: how far out their doorway is. */
const DOORWAY: Record<string, number> = { sauna: 1.7, spa_change: 1.4 };
export function* goSpot(sim: Sim, a: Agent, w: SpotW, opts: { approach?: number } = {}): G<boolean> {
  const ap = opts.approach ?? 0;
  const fx = w.x - Math.sin(w.yaw) * ap, fz = w.z - Math.cos(w.yaw) * ap;
  // destination: the spot itself if walkable, else nearest walkable cell
  const ok = yield* walkTo(sim, a, fx, fz);
  if (!ok) return false;
  yield* stepTo(sim, a, w.x, w.z, w.yaw, w.y);
  return true;
}
/** Turn on the spot to face a new way before doing anything else. */
function* turnTo(sim: Sim, a: Agent, yaw: number): G {
  const d = Math.abs(angleDiff(a.yaw, yaw)); a.yaw = yaw; setAnim(a, 'idle');
  if (d > 0.35) for (let t = 0; t < d / 3.6 + 0.12; t += sim.dt) yield;
}
/** Out of a seat, or off a machine, the way they came. */
function* getUp(sim: Sim, a: Agent): G {
  const ai = a.ai as AgentAI, e = ai.exit!; ai.exit = null;
  if (Math.hypot(a.x - e.fx, a.z - e.fz) > 0.45) return; // picked up and put down somewhere else
  ai.lockY = null; ai.stepping = { fx: a.x, fz: a.z, fy: a.y, tx: e.x, tz: e.z, ty: sim.nav.heightAt(e.x, e.z), t: 0, dur: clamp(Math.hypot(e.x - a.x, e.z - a.z) / 0.8, 0.45, 1.4) };
  // off a chair that's pulled in to a table, slide out sideways before standing up
  const slide = e.chair ? ai.stepping.dur * 0.55 : 0; if (!slide) setAnim(a, 'idle'); a.speed = 0.5;
  while (ai.stepping) { if (slide && ai.stepping.t > slide) setAnim(a, 'idle'); yield; }
  setAnim(a, 'idle');
}
/** Stand at a counter until served: two places at the front, then others behind, moving up as they free. */
export function* atCounter(sim: Sim, a: Agent, o: PlacedObject, anim: AnimKind, done: () => boolean, timeout: number, look = false): G<boolean> {
  const ai = a.ai as AgentAI, key = (k: number) => `o${o.id}:w${k}`, end = sim.time + timeout;
  let at = -1, still = stays(sim, o);
  const place = (k: number) => { const w = spotWorld(o, k % 2), b = Math.floor(k / 2) * 0.72; return { x: w.x - Math.sin(w.yaw) * b, z: w.z - Math.cos(w.yaw) * b, yaw: w.yaw }; };
  const free = (k: number) => { const r = sim.reservations.get(key(k)), p = place(k); return (r === undefined || r === a.id || !sim.byId.has(r)) && sim.nav.walkableW(p.x, p.z); };
  while (!done()) {
    if (sim.time > end || !sim.st.objects.includes(o)) break;
    if (!still()) { if (at >= 0) sim.release(key(at), a.id); at = -1; still = stays(sim, o); } // follow it to its new place
    let k = 0; while (k < 10 && k !== at && !free(k)) k++;
    if (k !== at) {
      if (at >= 0) sim.release(key(at), a.id); at = k; sim.reserve(key(k), a.id);
      const p = place(k); a.look = null; yield* walkTo(sim, a, p.x, p.z, 40);
      a.yaw = p.yaw; ai.arrived = true; continue;
    }
    setAnim(a, anim); if (look) a.look = { x: a.x + Math.sin(a.yaw) * 2, y: 1.4, z: a.z + Math.cos(a.yaw) * 2 };
    yield;
  }
  a.look = null; if (at >= 0) sim.release(key(at), a.id);
  return done();
}
/** Lower themselves into a seat (or step up to a machine) from the place beside it, already facing the right way. */
function* takePlace(sim: Sim, a: Agent, w: SpotW, e: { x: number; z: number; chair?: boolean }, anim: AnimKind, variant?: number): G<boolean> {
  if (!(yield* walkTo(sim, a, e.x, e.z))) return false;
  const ai = a.ai as AgentAI, sit = w.kind === 'sit';
  yield* turnTo(sim, a, w.yaw);
  const d = Math.hypot(w.x - a.x, w.z - a.z);
  ai.stepping = { fx: a.x, fz: a.z, fy: a.y, tx: w.x, tz: w.z, ty: w.y ?? (sit ? sim.nav.heightAt(w.x, w.z) : sim.nav.heightAt(w.x, w.z)), t: 0, dur: clamp(d / 0.8, 0.45, 1.4) };
  a.speed = 0.5; if (!sit) setAnim(a, 'walk');
  while (ai.stepping) { if (sit && ai.stepping.t > ai.stepping.dur - 0.5 && a.anim !== anim) { a.seatH = w.h; setAnim(a, anim, variant); } yield; }
  a.speed = 0; ai.exit = { ...e, fx: w.x, fz: w.z };
  return true;
}
export function* stepTo(sim: Sim, a: Agent, x: number, z: number, yaw: number, y?: number): G {
  const ai = a.ai as AgentAI;
  const d = Math.hypot(x - a.x, z - a.z);
  const ty = y ?? sim.nav.heightAt(x, z);
  if (d > 0.02 || Math.abs(ty - a.y) > 0.02) {
    ai.stepping = { fx: a.x, fz: a.z, fy: a.y, tx: x, tz: z, ty, t: 0, dur: clamp(d / 0.7, 0.25, 1.4) };
    setAnim(a, 'walk');
    a.speed = 0.5;
    while (ai.stepping) {
      a.yaw += angleDiff(a.yaw, d > 0.15 && ai.stepping.t < ai.stepping.dur * 0.6 ? Math.atan2(x - a.x, z - a.z) : yaw) * clamp(sim.dt * 8, 0, 1);
      yield;
    }
  }
  a.yaw = yaw; a.speed = 0;
  setAnim(a, 'idle');
}

/** Is it still standing where it was a moment ago? The player can sell it or carry it off while somebody is using it. */
export function stays(sim: Sim, o: PlacedObject) {
  const { x, z, rot } = o; return () => o.x === x && o.z === z && o.rot === rot && sim.st.objects.includes(o);
}
/** It has been whisked away from under them. */
function whisked(sim: Sim, a: Agent, o: PlacedObject) {
  const ai = a.ai as AgentAI; ai.lockY = null; ai.exit = null; setAnim(a, 'idle'); a.bubble = 'angry'; a.bubbleT = 2;
  ai.visit?.thoughts.push(sim.st.objects.includes(o) ? 'I was using that! Oh, it’s over there now.' : 'I was using that!');
}
/** Interruptible idle/rest activity. Returns false if interrupted. */
export function* act(sim: Sim, a: Agent, anim: AnimKind, sec: number, opts: { look?: () => { x: number; y: number; z: number } | null; variant?: number; carry?: Agent['carry']; task?: string; interruptible?: boolean; /** stop as soon as this isn't so */ still?: () => boolean } = {}): G<boolean> {
  const ai = a.ai as AgentAI;
  setAnim(a, anim, opts.variant);
  if (opts.carry) a.carry = opts.carry;
  if (opts.task) ai.task = opts.task;
  (ai as any).interruptible = !!opts.interruptible;
  let t = 0;
  let ok = true;
  while (t < sec) {
    yield;
    if (ai.resumed) { ai.resumed = false; ok = false; break; }
    if (opts.still && !opts.still()) { ok = false; break; }
    if (ai.leaving && a.kind === 'customer' && t > 2) break;
    t += sim.dt;
    if (opts.look) a.look = opts.look();
  }
  (ai as any).interruptible = false;
  a.look = null;
  if (opts.carry) a.carry = 'none';
  return ok;
}

/** Reserve, walk to, use and release a spot of an object. */
export function* useSpot(sim: Sim, a: Agent, o: PlacedObject, i: number, anim: AnimKind, sec: number, opts: { variant?: number; carry?: Agent['carry']; task?: string; interruptible?: boolean; onStart?: () => void } = {}): G<boolean> {
  const key = sim.spotKey(o, i);
  if (!sim.reserve(key, a.id)) return false;
  const w = spotWorld(o, i), still = stays(sim, o);
  const ai = a.ai as AgentAI;
  if (opts.task) ai.task = opts.task;
  const shut = o.type === 'toilet' || o.type === 'shower';
  const door = DOORWAY[o.type] ?? 0, entry = door ? null : spotEntry(sim.nav, o, i), ok = entry ? yield* takePlace(sim, a, w, entry, shut ? 'idle' : anim, opts.variant) : yield* goSpot(sim, a, w, { approach: -door });
  if (!ok || !still()) { sim.release(key, a.id); if (ok) whisked(sim, a, o); return false; }
  if (w.kind === 'sit') { a.seatH = w.h; ai.lockY = sim.nav.heightAt(w.x, w.z); }
  if (w.y !== undefined) ai.lockY = w.y;
  o.uses++; o.usesToday++;
  o.dirt = clamp(o.dirt + 0.012, 0, 1);
  o.condition = clamp(o.condition - 0.0015, 0, 1);
  opts.onStart?.();
  if (shut) {   // the door swings to behind them, and they come out facing the way they're going
    ai.lockY = sim.nav.heightAt(w.x, w.z); a.curtain = true; yield* act(sim, a, 'idle', 0.75, {}); a.visible = false;
  }
  const done = yield* act(sim, a, shut ? 'idle' : anim, sec, { ...opts, still });
  if (shut) { a.yaw = w.yaw + Math.PI; a.visible = true; yield* act(sim, a, 'idle', 0.15, {}); a.curtain = false; yield* act(sim, a, 'idle', 0.45, {}); }
  ai.lockY = null;
  sim.release(key, a.id);
  if (!still()) { whisked(sim, a, o); return false; }
  if (done && ai.exit) yield* getUp(sim, a);
  else if (done && Math.hypot(a.x - w.x, a.z - w.z) < 0.4) {
    // step back out to a walkable cell
    const back = sim.nav.nearestWalkable(w.x + Math.sin(w.yaw) * (door || 0.45), w.z + Math.cos(w.yaw) * (door || 0.45), 4);
    if (back) yield* stepTo(sim, a, (back[0] + 0.5) * 0.5, (back[1] + 0.5) * 0.5, a.yaw);
  }
  return done;
}

/** Bags one bank of lockers holds: ten cubbies, two to a cubby. */
export const LOCKER_BAGS = 20;
export const lockerRoom = (sim: Sim, o: PlacedObject) => LOCKER_BAGS - sim.agents.reduce((n, a) => n + +((a.ai as AgentAI).visit?.locker === o.id), 0);

/** The nearest free place, giving whoever is there a little while to finish. Null if there's none, or nobody budged. */
export function* waitSpot(sim: Sim, a: Agent, tag: string, sec: number, opts: { kinds?: string[]; filter?: (o: PlacedObject) => boolean; task?: string; /** something else that will do if it's busy */ also?: string } = {}): Generator<void, ReturnType<Sim['findSpot']>, void> {
  const look = () => sim.findSpot(tag, a, opts.kinds, opts.filter) ?? (opts.also ? sim.findSpot(opts.also, a, opts.kinds) : null);
  let sp = look(); if (sp) return sp;
  // stand nearby, out of the way of whoever is using it
  let near: { x: number; z: number; yaw: number } | null = null, bd = 1e9;
  for (const o of sim.st.objects) if (OBJ_BY_ID[o.type].provides.includes(tag) && (!opts.filter || opts.filter(o))) { const w = spotWorld(o, 0), d = Math.hypot(w.x - a.x, w.z - a.z); if (d < bd) { bd = d; near = w; } }
  if (!near) return null;
  if (opts.task) (a.ai as AgentAI).task = opts.task;
  if (tag !== 'toilet' && bd > 2.5) {
    // out of the way: not on top of anybody, nor in a place somebody else is about to need
    const s = tag === 'change' ? 1 : -1, spots = sim.st.objects.flatMap((o) => OBJ_BY_ID[o.type].spots.map((_, i) => spotWorld(o, i))).filter((q) => Math.hypot(q.x - near!.x, q.z - near!.z) < 4.5);
    let c: [number, number] | null = null;
    for (let k = 0; k < 28; k++) {
      const r = 0.8 + k * 0.07, x = near.x + Math.sin(near.yaw) * s * 1.3 + sim.rng.range(-r, r), z = near.z + Math.cos(near.yaw) * s * 1.3 + sim.rng.range(-r, r), q = sim.nav.nearestWalkable(x, z, 4) as [number, number] | null;
      if (!q) continue; const qx = (q[0] + 0.5) * 0.5, qz = (q[1] + 0.5) * 0.5; if (sim.nav.cuts(near.x, near.z, qx, qz)) continue;
      c ??= q; if (roomAt(sim, a, qx, qz, 0.6) && elbowRoom(sim, qx, qz, 0.5) && !spots.some((p) => Math.hypot(p.x - qx, p.z - qz) < 0.6)) { c = q; break; }
    }
    if (c) yield* walkTo(sim, a, (c[0] + 0.5) * 0.5, (c[1] + 0.5) * 0.5, 20, 0.4);
  }
  for (let t = 0; t < sec && !(a.ai as AgentAI).leaving;) { if ((sp = look())) return sp; setAnim(a, t > 6 ? 'phone' : 'wait'); yield; t += sim.dt; }
  return null;
}

export function thought(a: Agent, v: Visit, text: string, bubble?: string) {
  if (!v.thoughts.includes(text)) v.thoughts.push(text);
  if (bubble) { a.bubble = bubble; a.bubbleT = 4; }
}
export function sat(v: Visit, key: string, d: number) { v.sat[key] = (v.sat[key] ?? 0) + d; }

// ============================================================ customers
export function* customerLife(sim: Sim, a: Agent): Gen {
  const ai = a.ai as AgentAI;
  const p = ai.person!;
  const v = ai.visit!;
  ai.task = 'Arriving';
  // ---------- check in
  const checked = yield* checkIn(sim, a, p, v);
  if (!checked) { yield* leave(sim, a, p, v); return; }
  // ---------- rentals
  const ownGear = p.membership !== 'none' || p.visits > 6 || p.kind === 'pro';
  if (!ownGear) {
    const racks = sim.st.objects.filter((o) => o.type === 'shoe_rack');
    const inStock = racks.some((o) => rackFree(sim, o) > 0);
    const sp = inStock ? yield* waitSpot(sim, a, 'shoehire', 20, { filter: (o) => rackFree(sim, o) > 0, task: 'Waiting for hire shoes' }) : null;
    if (inStock) {
      if (sp) yield* useSpot(sim, a, sp.o, sp.i, 'browse', 3, { task: 'Renting shoes' });
      // take a pair from whichever rack still has one
      const rack = sp && rackFree(sim, sp.o) > 0 ? sp.o : racks.find((o) => rackFree(sim, o) > 0);
      if (rack) {
        v.rentedFrom = rack.id;
        sim.income('Shoe hire', sim.st.prices.shoeHire, rack);
        v.spent += sim.st.prices.shoeHire;
      } else { sat(v, 'facilities', -0.08); crave(sim, a, v, 'shoes'); }
    } else if (racks.length) { sat(v, 'facilities', -0.08); crave(sim, a, v, 'shoes'); }
    else { sat(v, 'facilities', -0.08); crave(sim, a, v, 'shoes'); }
  }
  // ---------- changing
  ai.task = 'Getting changed';
  const roomy = (o: PlacedObject) => lockerRoom(sim, o) > 0, holds = sim.st.objects.find((o) => OBJ_BY_ID[o.type].provides.includes('locker') && roomy(o));
  if (holds) {
    const lock = yield* waitSpot(sim, a, 'locker', 14, { filter: roomy, task: 'Waiting to reach the lockers' });
    v.locker = (lock?.o ?? holds).id;
    if (lock) yield* useSpot(sim, a, lock.o, lock.i, 'browse', 1.6, { task: 'Putting their bag away' });
  } else if (sim.rng.chance(0.6)) { sat(v, 'facilities', -0.02); crave(sim, a, v, 'locker'); }
  const bench = (yield* waitSpot(sim, a, 'change', 15, { kinds: ['sit'], task: 'Waiting for a seat to change shoes', also: 'seat', filter: (o) => !CHAIRS.has(o.type) }));
  if (bench) {
    yield* useSpot(sim, a, bench.o, bench.i, 'shoes', sim.rng.range(5, 8), { task: 'Putting on climbing shoes', onStart: () => sat(v, 'cleanliness', -bench.o.dirt * 0.04) });
  } else {
    sat(v, 'facilities', -0.04); crave(sim, a, v, 'seat');
    yield* act(sim, a, 'idle', 4, { task: 'Putting on climbing shoes' });
  }
  a.shoes = 'climb';
  if (a.chalk === false && p.kind !== 'family' && p.age > 12) a.chalk = sim.rng.chance(0.4);
  // ---------- toilets first?
  if (sim.rng.chance(0.25)) yield* toilet(sim, a, v);
  // ---------- class attendees go straight to their class
  if (v.classId !== undefined) {
    yield* attendClass(sim, a, p, v);
  } else {
    // ---------- warm up
    yield* warmUp(sim, a, v);
    // ---------- main session loop
    let guard = 0;
    (ai as any).free = true;
    while (guard++ < 60) try {
      if (ai.leaving || sim.st.minute > v.arriveMin + v.budget || sim.st.minute > DAY_CLOSE - 12) break;
      if (v.energy < 0.12) { thought(a, v, 'That was a solid session.'); break; }
      v.thirst += 0.16; v.bladder += 0.05; v.hunger += sponsoredBy(sim.st, 'cliffedge') ? 0.028 : 0.04;
      // a friend is waiting at a roped wall: make ourselves available to belay them
      if (p.belayCert && partnerWaiting(sim, a)) {
        (ai as any).interruptible = true;
        ai.task = 'Going to belay';
        let t = 0;
        while (t < 1.5) { yield; t += sim.dt; if (ai.resumed) { ai.resumed = false; break; } }
        (ai as any).interruptible = false;
      }
      if (sim.st.town?.paella === sim.st.day && !(v as any).lunch && p.age > 5 && !v.party) yield* lunchOutside(sim, a, p, v);
      // hungry with nothing to eat: a vending machine will do, otherwise they start dreaming of lunch
      if (v.hunger > 0.72 && !sim.hasService('coffee') && !sim.hasService('pizza')) yield* snack(sim, a, v);
      const choice = chooseActivity(sim, a, p, v);
      switch (choice) {
        case 'climb': {
          const to = v.nudge; v.nudge = undefined;
          const pick = (to !== undefined ? chooseRoute(sim, a, p, v, to) : null) ?? chooseRoute(sim, a, p, v);
          if (!pick) { yield* rest(sim, a, v, 8); break; }
          const hard = pick.r.grade - p.ability > -0.4 && !(pick.r as any)._sentBy?.includes(p.id);
          if ((yield* climbRoute(sim, a, p, v, pick.w, pick.r)) && hard && p.age > 8 && sim.hasService('bell') && sim.rng.chance(0.55)) { v.ring = pick.r.name; yield* ringBell(sim, a, v); }
          break;
        }
        case 'rest': yield* rest(sim, a, v, sim.rng.range(8, 18)); break;
        case 'water': yield* drinkWater(sim, a, v); break;
        case 'toilet': yield* toilet(sim, a, v); break;
        case 'train': yield* train(sim, a, p, v); break;
        case 'cafe': yield* cafe(sim, a, p, v); break;
        case 'shop': (v as any).shopped = sim.rng.chance(0.75); yield* shop(sim, a, p, v); break;
        case 'social': yield* mingle(sim, a, v); break;
        case 'pizza': yield* pizza(sim, a, p, v); break;
        case 'play': yield* play(sim, a, v); break;
        case 'work': yield* work(sim, a, v); break;
        case 'extra': yield* extra(sim, a, p, v); break;
        case 'watch': yield* watchClimbing(sim, a, v); break;
      }
    } catch (e) { if (e !== PUT_DOWN) throw e; yield* act(sim, a, 'idle', 1.6, { task: 'Wondering how they got here' }); }
    (ai as any).free = false;
  }
  // ---------- wind down
  if (!ai.leaving && v.classId === undefined && v.thirst > 0.3 && sim.hasService('water') && sim.rng.chance(0.7)) yield* drinkWater(sim, a, v);
  if (!ai.leaving && v.classId === undefined && p.age > 17 && sim.st.minute > 12 * 60 && sim.hasService('taps') && sim.rng.chance(0.2 + p.social * 0.4) && (yield* pint(sim, a, p, v))) { yield* mingle(sim, a, v); if (a.carry === 'cup') a.carry = 'none'; }
  if (!ai.leaving && v.classId === undefined && sim.hasService('pizza') && sim.rng.chance(0.2 + p.social * 0.25)) yield* pizza(sim, a, p, v);
  else if (!ai.leaving && sim.rng.chance(0.22 + p.spend * 0.3) && sim.hasService('coffee')) yield* cafe(sim, a, p, v);
  if (!ai.leaving && sim.st.minute < LAST_ORDERS && sim.rng.chance(0.25 + p.social * 0.3)) yield* mingle(sim, a, v);
  ai.task = 'Changing back';
  const bench2 = sim.findSpot('change', a, ['sit']);
  if (bench2 && !ai.leaving) yield* useSpot(sim, a, bench2.o, bench2.i, 'shoes', sim.rng.range(4, 6), { task: 'Changing shoes' });
  if (v.locker !== undefined) {
    const l = ai.leaving ? null : yield* waitSpot(sim, a, 'locker', 6, { filter: (o) => o.id === v.locker, task: 'Waiting to reach the lockers' });
    if (l) yield* useSpot(sim, a, l.o, l.i, 'browse', 1.4, { task: 'Getting their bag' });
    v.locker = undefined;
  }
  a.shoes = 'street'; a.harness = false;
  if (!ai.leaving && v.classId === undefined && p.age > 17 && sim.hasService('recover') && sim.rng.chance(p.membership === 'premium' ? 0.6 : 0.3)) {
    const r = sim.findSpot('recover', a, ['sit']);
    if (r && (yield* useSpot(sim, a, r.o, r.i, 'sit', sim.rng.range(12, 20), { variant: 1, task: 'In the recovery pod', interruptible: true }))) { sat(v, 'facilities', 0.05); thought(a, v, 'My forearms feel human again', 'happy'); }
  }
  if (!ai.leaving && v.classId === undefined && p.age > 17 && !p.friend && (sim.hasService('sauna') || sim.hasService('plunge')) && sim.rng.chance(p.membership === 'premium' ? 0.75 : 0.42)) yield* spa(sim, a, p, v);
  if (!ai.leaving && sim.hasService('shower') && sim.rng.chance(p.membership === 'premium' ? 0.6 : 0.25)) {
    const sh = sim.findSpot('shower', a);
    if (sh) { yield* useSpot(sim, a, sh.o, sh.i, 'toilet', 10, { task: 'Showering' }); sat(v, 'facilities', 0.03); a.visible = true; }
  } else if (!ai.leaving && p.membership !== 'none' && sim.rng.chance(0.25) && !sim.hasService('shower') && sim.has('r_showers')) {
    sat(v, 'facilities', -0.02); crave(sim, a, v, 'shower');
  }
  yield* leave(sim, a, p, v);
}

/** Places to stand in line: a few back from the counter, then round to the door, out, and along the front of the building. */
const LINE_STEP = 0.72, LINE_MAX = 46;
/** Rooms people are happy to queue in. Nobody waits for reception in the toilets. */
const LINE_ROOMS = ['reception', 'lobby', 'none', 'spectator', 'social'];
const lineCache = new WeakMap<PlacedObject, { v: number; pts: { x: number; z: number; yaw: number }[] }>();
export function queueLine(sim: Sim, o: PlacedObject) {
  const c = lineCache.get(o);
  if (c && c.v === sim.layoutVersion) return c.pts;
  // keep people out from under the climbers, unless the room leaves no other way to line up
  const clear = layLine(sim, o, true), pts = clear.length >= 12 ? clear : [clear, layLine(sim, o, false)].sort((a, b) => b.length - a.length)[0];
  lineCache.set(o, { v: sim.layoutVersion, pts });
  return pts;
}
function layLine(sim: Sim, o: PlacedObject, clear: boolean) {
  const nav = sim.nav, ep = entrancePoints(sim.st), n = ep.normal, al = { x: Math.abs(n.z), z: Math.abs(n.x) };
  const under = clear ? sim.st.walls.map((w) => { const f = wallFrame(w), a = wallLocalToWorld(f, -0.3, 0, 0, new V3()), b = wallLocalToWorld(f, w.width + 0.3, 0, Math.max(2.4, f.pl.d - f.baseZ + 0.2), new V3()); return [Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z)]; }) : [];
  const own = zoneAt(sim.st, o.x, o.z), at = (out: number, along: number) => ({ x: ep.door.x + n.x * out + al.x * along, z: ep.door.z + n.z * out + al.z * along });
  const outside = (x: number, z: number) => (x - ep.door.x) * n.x + (z - ep.door.z) * n.z > 0.2;
  const ok = (x: number, z: number, pts: { x: number; z: number }[], last: { x: number; z: number }) => {
    if (!nav.walkableW(x, z) || nav.cuts(last.x, last.z, x, z) || pts.some((q) => Math.hypot(q.x - x, q.z - z) < 0.6)) return false;
    if (outside(x, z)) return true;
    const room = zoneAt(sim.st, x, z);
    return (room === own || LINE_ROOMS.includes(room)) && !under.some((r) => x > r[0] && z > r[1] && x < r[2] && z < r[3]);
  };
  /** Shoulder room: nobody stands with an arm through the wall. */
  const off = (x: number, z: number) => {
    const push = (dx: number, dz: number) => { for (let r = 0.1; r <= 0.5; r += 0.1) if (nav.cuts(x, z, x + dx * r, z + dz * r)) return 0.55 - r; return 0; };
    return { x: x + push(-1, 0) - push(1, 0), z: z + push(0, -1) - push(0, 1) };
  };
  // the front of the line stands a step back from the counter, between the places where people are served
  const fronts = OBJ_BY_ID[o.type].spots.map((s, i) => (s.kind === 'staff' ? null : spotWorld(o, i))).filter((s) => !!s), f0 = fronts[0]!;
  const bx = -Math.sin(f0.yaw), bz = -Math.cos(f0.yaw), mx = fronts.reduce((s, q) => s + q.x, 0) / fronts.length, mz = fronts.reduce((s, q) => s + q.z, 0) / fronts.length;
  const head = [0.85, 0.5, 0].map((k) => ({ x: mx + bx * k, z: mz + bz * k })).find((q) => nav.walkableW(q.x, q.z) && !nav.cuts(mx, mz, q.x, q.z)) ?? { x: f0.x, z: f0.z };
  // out by one side of the doorway, so people going home can still get past
  const front = (s: number, k: number) => { const q = at(3.15, s * k), w = at(-1, s * k); return nav.walkableW(q.x, q.z) && isOwned(sim.st, w.x, w.z); }; // as far as the corner of the building
  const room = (s: number) => { let k = 2; while (k < 14 && front(s, k)) k++; return k; };
  const side = room(1) >= 7 || room(1) >= room(-1) ? 1 : -1, far = room(side) - 0.6;
  let best: { x: number; z: number }[] = [head];
  for (let back = 7; back >= 0; back--) {
    const pts = [head]; let good = true;
    for (let i = 0; i < back && good; i++) { const l = pts[pts.length - 1], { x, z } = off(l.x + bx * LINE_STEP, l.z + bz * LINE_STEP); if (ok(x, z, pts, l)) pts.push({ x, z }); else good = false; }
    if (!good) continue;
    const from = pts[pts.length - 1], door = at(-0.5, side * 0.5), path = nav.findPath(from.x, from.z, door.x, door.z);
    if (!path) { if (pts.length > best.length) best = pts; continue; }
    for (const q of [at(3.15, side * 0.6), at(3.15, side * far), at(3.95, side * far), at(3.95, side * 2.4)]) path.push(q.x, q.z);
    // walk the route, leaving somebody every so often
    let px = from.x, pz = from.z, need = LINE_STEP;
    walk: for (let i = 0; i < path.length; i += 2) {
      let d = Math.hypot(path[i] - px, path[i + 1] - pz);
      while (d >= need) {
        const k = need / d; px += (path[i] - px) * k; pz += (path[i + 1] - pz) * k; d -= need; need = LINE_STEP;
        const l = pts[pts.length - 1], q = off(px, pz);
        if (ok(q.x, q.z, pts, l)) pts.push(q); else if (Math.hypot(px - l.x, pz - l.z) < 0.7) need = 0.12; else break walk;
        if (pts.length >= LINE_MAX) break walk;
      }
      need -= d; px = path[i]; pz = path[i + 1];
    }
    if (pts.length > best.length) best = pts;
  }
  return best.map((q, i) => { const p = i ? best[i - 1] : { x: q.x - bx, z: q.z - bz }; return { ...q, yaw: Math.atan2(p.x - q.x, p.z - q.z) }; });
}

/** Reception and the kitchen stop taking people half an hour before the doors shut. */
export const LAST_ORDERS = DAY_CLOSE - 28;
function* checkIn(sim: Sim, a: Agent, p: Person, v: Visit): G<boolean> {
  const ai = a.ai as AgentAI;
  ai.task = 'Queuing to check in';
  // kiosks are for members, anyone who has been before, and first-timers who booked ahead
  const online = sim.has('r_booking'), alone = v.classId === undefined && (p.membership !== 'none' || !v.firstVisit || (online && p.id % 5 < 3));
  const desks = sim.st.objects.filter((o) => !o.broken && (OBJ_BY_ID[o.type].provides.includes('checkin') || (alone && OBJ_BY_ID[o.type].provides.includes('checkin_self'))));
  if (!desks.length) {
    const ep = entrancePoints(sim.st);
    yield* walkTo(sim, a, ep.inside.x + sim.rng.range(-0.8, 0.8), ep.inside.z + sim.rng.range(-0.5, 0.5));
    sat(v, 'staff', -0.15); thought(a, v, "There's no reception desk!", 'angry');
    return sim.rng.chance(0.4);
  }
  // shortest queue weighted by distance
  let best: PlacedObject = desks[0], bs = 1e9;
  for (const o of desks) {
    const d = sim.desks.get(o.id); if (!d) continue;
    const w = spotWorld(o, 0);
    const open = OBJ_BY_ID[o.type].provides.includes('checkin_self') ? 1 : +(d.staff >= 0) + +((d.b?.staff ?? -1) >= 0), staffed = open > 0;
    const sc = ((d.queue.length + +(d.serving >= 0)) * 6) / Math.max(1, open) + Math.hypot(w.x - a.x, w.z - a.z) * 0.3 + (staffed ? 0 : 30);
    if (sc < bs) { bs = sc; best = o; }
  }
  const d = sim.desks.get(best.id)!;
  d.queue.push(a.id);
  let waited = 0;
  let lastPos = -1;
  let post: DeskRT | null = null, still = stays(sim, best); // the place we've been called to
  // a school or a club sends its forms ahead, and the group waits for each other
  const booked = v.party !== undefined && town(sim.st).challenge?.kind !== 'coach';
  const svc = (1.8 + (v.firstVisit ? 2.2 : 0) + (v.classId !== undefined ? 0.8 : 0)) * (online ? 0.67 : 1) * (booked ? 0.5 : 1);
  while (true) {
    if (!still()) { // the desk has gone: follow it, or find another
      if (!sim.st.objects.includes(best)) return yield* checkIn(sim, a, p, v);
      still = stays(sim, best); post = null; lastPos = -1;
    }
    const pos = d.queue.indexOf(a.id), mine: DeskRT | null = d.serving === a.id ? d : d.b?.serving === a.id ? d.b : null, t0 = sim.time;
    if (mine && !post) {
      post = mine; ai.task = 'Checking in';
      // the line lets whoever has been called go past
      const vip = ai.vip; ai.vip = true;
      if (!(yield* goSpot(sim, a, spotWorld(best, mine.at)))) yield* goSpot(sim, a, spotWorld(best, mine.at));
      ai.vip = vip;
      if (post.serving !== a.id) return false;
    } else if (!mine && pos < 0) return false;
    else if (!mine && pos !== lastPos) {
      lastPos = pos;
      const line = queueLine(sim, best), q = line[Math.min(pos, line.length - 1)];
      yield* walkTo(sim, a, q.x, q.z, 60, pos >= line.length ? 1.6 : 0.25, () => d.serving === a.id || d.b?.serving === a.id || d.queue.indexOf(a.id) !== pos); a.yaw = q.yaw;
      (a.ai as AgentAI).arrived = true;
      waited += Math.max(0, sim.time - t0) * 0.4; // shuffling forward still counts, a bit
      continue;
    }
    setAnim(a, post ? 'talk' : (waited > 8 ? 'phone' : 'wait'));
    if (post && post.serveT >= svc) break;
    yield;
    waited += sim.dt;
    const limit = (40 + p.patience * 80) * (booked ? 1.5 : 1);
    if (sim.st.minute > LAST_ORDERS && !post) {
      // too late to start: they put their phone away and head home
      const i = d.queue.indexOf(a.id); if (i >= 0) d.queue.splice(i, 1);
      sat(v, 'queue', -0.12); thought(a, v, 'They’ll be closing soon. Another day.'); sim.todayQueueWait += waited; return false;
    }
    if (waited > limit && !post) {
      const i = d.queue.indexOf(a.id); if (i >= 0) d.queue.splice(i, 1);
      sat(v, 'queue', -0.25); thought(a, v, 'Gave up waiting at reception.', 'angry'); crave(sim, a, v, 'staff');
      sim.todayQueueWait += waited;
      return false;
    }
  }
  post.serving = -1;
  sim.todayQueueWait += waited;
  v.waited += waited;
  if (waited > 20) { sat(v, 'queue', -clamp((waited - 20) * 0.004, 0, 0.18)); if (waited > 34) crave(sim, a, v, 'staff'); }
  else sat(v, 'queue', 0.02);
  const recep = post.staff >= 0 && sim.byId.has(post.staff) ? sim.ai(sim.byId.get(post.staff)!).staff : undefined;
  if (recep?.traits.includes('friendly')) { sat(v, 'staff', 0.04); thought(a, v, 'Lovely welcome at the desk.'); }
  else if (recep) sat(v, 'staff', 0.01 + recep.skill * 0.02);
  // payment
  const pr = sim.st.prices;
  if (v.classId !== undefined) {
    const cl = sim.classes.find((c) => c.slotId === v.classId);
    const def = cl ? CLASS_BY_ID[cl.type] : null;
    const price = def ? (pr as any)[def.priceKey] as number : pr.classIntro;
    sim.income('Classes', price, best); v.spent += price; if (cl) cl.revenue += price;
  } else if (v.event) {
    // ticket paid on booking
  } else if (p.membership === 'none' && !v.pro) {
    const pay = dayPassFor(sim, p, v); if (pay) sim.income('Day passes', pay, best); v.spent += pay;
    const ref = 14 * sim.st.difficulty * (0.85 + sim.st.reputation * 0.08) * priceTol(sim);
    sat(v, 'price', clamp(-(pay - ref) / ref * 0.25 * (0.4 + p.priceSens), -0.2, 0.06));
  } else if (p.membership !== 'none') {
    sat(v, 'price', 0.02);
  }
  v.paid = true;
  greet(sim, p, v); partyDid(sim, v, 'in');
  sim.st.today.visitors++;
  sim.st.stats.totalVisitors++;
  sim.count('visitors');
  return true;
}
/** How many members this gym's catchment can support at its current reputation. */
export function marketPotential(sim: Sim) {
  const st = sim.st;
  return SCENARIO_BY_ID[st.scenarioId].catchment * (0.55 + clamp(st.reputation, 0, 5) * 0.13) * (sim.has('r_marketing') ? 1.05 : 1) * (1 - st.competitorPressure * 0.3);
}
function priceTol(sim: Sim) {
  const sc = sim.st.scenarioId;
  return ({ urban: 1.45, comp: 1.15, community: 0.75, mega: 1.05 } as Record<string, number>)[sc] ?? 1;
}

/** Can you swing your arms here without putting one through a room wall? */
export function elbowRoom(sim: Sim, x: number, z: number, r = 0.85) {
  for (let k = 0; k < 8; k++) if (sim.nav.cuts(x, z, x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r)) return false;
  return true;
}
/** Is there room for another person here, counting anyone already on their way? */
export function roomAt(sim: Sim, a: Agent, x: number, z: number, r = 0.85) {
  for (const b of sim.agents) {
    if (b === a || !b.visible) continue;
    if (Math.hypot(b.x - x, b.z - z) < r && b.anim !== 'walk') return false;
    const g = (b.ai as AgentAI).goal; if (g && Math.hypot(g.x - x, g.z - z) < r) return false;
  }
  return true;
}
/** Somewhere along the foot of a wall that isn't taken. */
function alongWall(sim: Sim, a: Agent, w: ClimbWall, out: number) {
  const f = wallFrame(w); let pt = wallBase(f, sim.rng.range(0.5, w.width - 0.5), new V3(), f.pl.d - f.baseZ + out);
  for (let k = 0; k < 10 && !(roomAt(sim, a, pt.x, pt.z) && elbowRoom(sim, pt.x, pt.z)); k++) pt = wallBase(f, sim.rng.range(0.4, w.width - 0.4), new V3(), f.pl.d - f.baseZ + out + (k > 4 ? sim.rng.range(0, 0.9) : 0));
  return pt;
}
/** Staff get to an object's working side: whoever is using it finishes first, and nobody else steps in. Returns the spot they hold. */
function* attend(sim: Sim, a: Agent, o: PlacedObject): G<number> {
  const n = OBJ_BY_ID[o.type].spots.length, at = (i: number) => { const w = spotWorld(o, i); return { x: w.x + Math.sin(w.yaw) * 0.3, z: w.z + Math.cos(w.yaw) * 0.3, w }; };
  let i = -1; for (let k = 0; k < n && i < 0; k++) if (sim.reserve(sim.spotKey(o, k), a.id)) i = k;
  if (i < 0) {
    // occupied: wait a step back for it to come free
    const key = sim.spotKey(o, 0), q = spotWorld(o, 0), s = Math.sin(q.yaw), c = Math.cos(q.yaw), side = a.id % 2 ? 0.9 : -0.9;
    if (sim.saved.has(key) && sim.byId.has(sim.saved.get(key)!)) return -1;
    sim.saved.set(key, a.id);
    const by = [[1.2, 0], [0.9, side], [0.9, -side], [-1.2, 0]].map(([d, e]) => ({ x: q.x + s * d + c * e, z: q.z + c * d - s * e })).find((p) => sim.nav.walkableW(p.x, p.z) && !sim.nav.cuts(q.x, q.z, p.x, p.z) && roomAt(sim, a, p.x, p.z, 0.5));
    if (by) { yield* walkTo(sim, a, by.x, by.z, 40); faceTo(a, q.x, q.z); }
    setAnim(a, 'wait'); const here = () => sim.st.objects.includes(o), ok = (yield* waitUntil(sim, () => !here() || sim.reserve(key, a.id), 25)) && here(); sim.saved.delete(key); if (!ok) return -1; i = 0;
  }
  const p = at(i); if ((yield* walkTo(sim, a, p.x, p.z, 60)) && sim.st.objects.includes(o)) { faceTo(a, p.w.x - Math.sin(p.w.yaw), p.w.z - Math.cos(p.w.yaw)); return i; }
  sim.release(sim.spotKey(o, i), a.id); if (sim.st.objects.includes(o)) markUnreachable(sim, o); return -1;
}

export function* warmUp(sim: Sim, a: Agent, v: Visit): G {
  const ai = a.ai as AgentAI;
  const p = ai.person!;
  if (p.kind === 'family' && p.age < 13) return;
  if (sim.rng.chance(p.kind === 'regular' || p.kind === 'pro' ? 0.85 : 0.35)) {
    const sp = sim.findSpot('warmup', a);
    if (sp) { yield* useSpot(sim, a, sp.o, sp.i, 'stretch', sim.rng.range(8, 14), { task: 'Warming up', variant: sim.rng.int(0, 4) }); return; }
    // otherwise stretch on open floor near the walls
    const w = sim.st.walls[sim.rng.int(0, sim.st.walls.length - 1)];
    if (w) {
      const f = wallFrame(w);
      const pt = alongWall(sim, a, w, 0.6);
      if (yield* walkTo(sim, a, pt.x, pt.z, 40)) {
        faceTo(a, wallBase(f, w.width / 2).x, wallBase(f, w.width / 2).z);
        yield* act(sim, a, 'stretch', sim.rng.range(6, 10), { task: 'Warming up', variant: sim.rng.int(0, 4) });
      }
    }
  }
}

/** An hour's email with a view of the walls. */
function* work(sim: Sim, a: Agent, v: Visit): G {
  (v as any).worked = true;
  const sp = sim.findSpot('work', a, ['sit']);
  if (sp && (yield* useSpot(sim, a, sp.o, sp.i, 'sit', sim.rng.range(18, 40), { variant: 10, task: 'Working', interruptible: true }))) { sat(v, 'facilities', 0.03); v.energy = clamp(v.energy + 0.12, 0, 1); }
}

/** A game of table football or a go on the arcade machine. */
function* play(sim: Sim, a: Agent, v: Visit): G {
  const sp = sim.findSpot('play', a, ['stand']);
  if (!sp) { yield* mingle(sim, a, v); return; }
  const n = OBJ_BY_ID[sp.o.type].name.toLowerCase();
  if (yield* useSpot(sim, a, sp.o, sp.i, sp.o.type === 'arcade' ? 'arcade' : 'foosball', sim.rng.range(9, 18), { task: `Playing ${n}`, interruptible: true })) { sat(v, 'fun', 0.03); sat(v, 'social', 0.02); v.energy = clamp(v.energy + 0.06, 0, 1); }
}

function chooseActivity(sim: Sim, a: Agent, p: Person, v: Visit) {
  if (v.nudge !== undefined) return 'climb';
  const opts: string[] = [], w: number[] = [];
  const add = (k: string, x: number) => { if (x > 0) { opts.push(k); w.push(x); } };
  const ai = a.ai as AgentAI;
  add('climb', 3.2 * clamp(v.energy * 1.4, 0.2, 1.2));
  add('rest', 1.3 * (1 - v.energy) + 0.3);
  add('water', v.thirst > 0.35 ? v.thirst * 3.4 : 0);
  add('toilet', v.bladder > 0.55 ? v.bladder * 2 : 0);
  if (p.age > 12) {
    // regulars come in with a plan; newcomers have one go because it looks fun
    const did = Object.keys((v as any).trainedOn ?? {}).length, w = p.ability > 2 ? 1 + p.prefTrain * 2.4 : 0.7;
    if (!(p.ability <= 2 && did) && trainingChoices(sim, a, p, v).length) add('train', w / (1 + did * 0.45));
  }
  if (sim.hasService('coffee') && v.hunger > 0.3) add('cafe', v.hunger * p.spend * 1.6);
  if (sim.hasService('pizza') && v.hunger > 0.35) add('pizza', v.hunger * (0.7 + p.spend) * 1.5);
  if (sim.hasService('browse') && !(v as any).shopped) add('shop', 0.12 + p.spend * 0.55);
  add('social', 0.25 + p.social * (ai.group.length ? 1.0 : 0.65));
  if (sim.hasService('play')) add('play', 0.22 + p.social * 0.35);
  if (sim.hasService('work') && p.age > 19 && p.age < 60 && !(v as any).worked) add('work', sim.st.minute < 17 * 60 ? 0.5 : 0.12);
  add('watch', 0.25);
  add('extra', Math.min(1.5, extrasFor(sim, p, v).reduce((s, x) => s + x.w, 0)));
  return sim.rng.weighted(opts, w);
}

// ------------------------------------------------------------ route choice
interface Pick { w: ClimbWall; r: Route; score: number }
/** Someone free to belay: a friend first, otherwise another certified climber who likes ropes. */
export function groupPartner(sim: Sim, a: Agent): Agent | null {
  const ai = a.ai as AgentAI;
  const free = (b: Agent | undefined) => {
    if (!b || b.climb || b.id === a.id) return false;
    const bi = b.ai as AgentAI;
    return !!(bi as any).interruptible && !b.swim && b.visible && !!bi.person?.belayCert && !bi.interrupt && !bi.leaving;
  };
  for (const id of ai.group) { const b = sim.byId.get(id); if (free(b)) return b!; }
  let best: Agent | null = null, bd = 16;
  for (const b of sim.agents) {
    if (b.kind !== 'customer' || !free(b)) continue;
    const bi = b.ai as AgentAI;
    if (bi.person!.prefRope < 0.3 || bi.visit?.classId !== undefined || bi.visit?.event !== ai.visit?.event) continue;
    const d = Math.hypot(b.x - a.x, b.z - a.z) - (bi.task === 'Waiting for a belay partner' ? 8 : 0);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

/** Someone in this agent's group is standing at a roped wall waiting for a belayer. */
function partnerWaiting(sim: Sim, a: Agent): boolean {
  const ai = a.ai as AgentAI;
  return sim.agents.some((b) => b !== a && (b.ai as AgentAI).task === 'Waiting for a belay partner' && (ai.group.includes(b.id) || (ai.person!.prefRope > 0.45 && Math.hypot(b.x - a.x, b.z - a.z) < 12)));
}

/** A belay-certified member of the climber's group who is still in the gym, free or not. */
function hasBelayPartner(sim: Sim, a: Agent): boolean {
  const ai = a.ai as AgentAI;
  for (const id of ai.group) {
    const b = sim.byId.get(id);
    if (b && (b.ai as AgentAI).person?.belayCert && !(b.ai as AgentAI).leaving) return true;
  }
  // or another rope climber in the building to team up with
  return !!ai.person?.belayCert && sim.agents.some((b) => b !== a && b.kind === 'customer' && !(b.ai as AgentAI).leaving && !!(b.ai as AgentAI).person?.belayCert && (b.ai as AgentAI).person!.prefRope > 0.3 && (b.ai as AgentAI).visit?.classId === undefined);
}

const iced = (v: Visit, w: ClimbWall) => !!v.iced && w.routes.filter((r) => v.climbed.has(r.id)).length >= 2;
export function chooseRoute(sim: Sim, a: Agent, p: Person, v: Visit, onlyWall?: number, allow?: (w: ClimbWall) => boolean): Pick | null {
  const ai = a.ai as AgentAI;
  let best: Pick | null = null;
  const A = p.ability;
  const kid = p.age < 13;
  const projecting = p.kind === 'regular' || p.kind === 'pro' ? 0.6 : 0;
  let anyFit = false;
  for (const w of sim.st.walls) {
    if (onlyWall !== undefined && w.id !== onlyWall) continue;
    if (!sim.wallOpen(w) || (allow && !allow(w)) || sim.heldForEvent(w.id, v.event)) continue;
    const def = WALL_BY_ID[w.type];
    const disc = def.discipline;
    let dw = 1;
    if (disc === 'kids') dw = kid ? 2.2 : (A < 1.2 ? 0.15 : 0);
    else if (disc === 'boulder') dw = 0.4 + p.prefBoulder;
    else if (disc === 'training') dw = A >= (def.minAbility ?? 0) ? 0.3 + p.prefTrain * 0.9 : 0;
    else if (disc === 'autobelay') dw = kid ? 0.5 : 0.25 + p.prefRope * 0.9;
    else if (disc === 'toprope') dw = hasBelayPartner(sim, a) || onlyWall !== undefined ? 0.4 + p.prefRope * 1.3 : 0;
    else if (disc === 'lead') dw = p.canLead && (hasBelayPartner(sim, a) || onlyWall !== undefined) ? 1.0 + p.prefRope * 2.6 : 0;
    if (kid && disc !== 'kids' && disc !== 'boulder' && disc !== 'autobelay') dw = 0;
    if (def.speed) dw = A < 1.2 ? 0 : (0.9 + p.prefRope * 0.6) * (w.routes.some((q) => v.climbed.has(q.id)) ? 1 : 1.7); // everybody fancies one race up it
    if (def.game) dw *= kid ? 2 : A < 3 ? 1.7 : 0.8;
    if (def.style === 'crack' && A < 1.5) dw *= 0.3;
    if (def.style === 'ice') dw = p.age < 11 || iced(v, w) ? 0 : 0.75 + p.prefRope * 0.8 + p.spend * 0.4; // everybody is curious; once is usually plenty
    if (def.landing) dw *= p.age < 11 ? 0 : v.climbed.size && [...v.climbed.keys()].some((id) => w.routes.some((q) => q.id === id)) ? 1 : 1.5; // everybody wants a go
    if (dw <= 0) continue;
    if ((disc === 'autobelay' || disc === 'toprope' || disc === 'lead') && !a.harness && !sim.hasService('harness') && p.membership === 'none') continue;
    for (const r of w.routes) {
      const g = perceivedGrade(r);
      const diff = disc === 'training' ? -0.8 : def.speed ? Math.max(-1.4, g - A) : g - A; // on a board you choose your own problem
      const pref = -1.2 + projecting * (sim.rng.next() * 1.8);
      let fit = Math.exp(-((diff - pref) ** 2) / (2 * 1.3 * 1.3));
      if (diff > 2.5) fit *= 0.2;
      if (fit > 0.35) anyFit = true;
      const att = v.climbed.get(r.id) ?? 0;
      const sent = att > 0 && (r as any)._sentBy?.includes?.(p.id);
      const repeat = att ? (diff > 0 && att < 4 && projecting ? 0.7 : 0.25) : 1;
      const fresh = routeFreshness(r, sim.st.day);
      const busy = sim.routeUse.has(stripOf(r));
      const q = sim.routeQueue.get(stripOf(r))?.length ?? 0;
      const base = wallBase(wallFrame(w), routeU(r));
      const dist = Math.hypot(base.x - a.x, base.z - a.z);
      let s = fit * dw * (0.55 + r.quality * 0.8) * (0.55 + fresh * 0.7) * repeat * (busy ? 0.12 / (1 + q) : 1) * (1 / (1 + dist * 0.03)) * sim.rng.range(0.7, 1.3);
      s *= 1 - r.wear * 0.4;
      if (sent) s *= 0.4;
      if (!best || s > best.score) best = { w, r, score: s };
    }
  }
  if (!anyFit && sim.st.walls.length && !(ai as any).noFitNoted && !sim.st.walls.some((w) => sim.heldForEvent(w.id, v.event))) { // (a wall closed for a show isn't the wrong grade)
    (ai as any).noFitNoted = true;
    sat(v, 'routes', -0.07);
    crave(sim, a, v, A < 5 ? 'easier' : 'harder');
  }
  return best && best.score > 0.02 ? best : null;
}

// ------------------------------------------------------------ climbing
export function* climbRoute(sim: Sim, a: Agent, p: Person, v: Visit, w: ClimbWall, r: Route, opts: { comp?: boolean; maxAttempts?: number; tempo?: number; noRitual?: boolean; sure?: boolean; onStep?: (step: number, n: number) => void } = {}): G<boolean> {
  const ai = a.ai as AgentAI;
  const def = WALL_BY_ID[w.type];
  const roped = def.discipline === 'toprope' || def.discipline === 'lead' || def.discipline === 'autobelay';
  const auto = def.discipline === 'autobelay';
  const lead = def.discipline === 'lead';
  const f = wallFrame(w);
  const laneU = routeU(r);
  const base = standBase(f, laneU);
  // partnered roped routes: wait at the wall for the belayer to come free.
  // While waiting this climber can be pulled away to belay their partner first.
  // The belayer is claimed as soon as they are free, so nobody else takes them.
  let belayer: Agent | null = null;
  const partnered = roped && !auto && !(ai as any).instructorBelay;
  const release = () => { if (belayer && !(ai as any).instructorBelay) (belayer.ai as AgentAI).climbDone = true; };
  if (partnered) {
    if (!groupPartner(sim, a)) {
      ai.task = 'Waiting for a belay partner';
      const wp = wallBase(f, laneU + (sim.rng.chance(0.5) ? -1.2 : 1.2), new V3(), 2.3);
      if (!(yield* walkTo(sim, a, wp.x, wp.z, 40))) return false;
      faceTo(a, base.x, base.z);
      setAnim(a, 'idle');
      (ai as any).interruptible = true;
      const got = yield* waitUntil(sim, () => !!groupPartner(sim, a), 90);
      (ai as any).interruptible = false;
      if (!got) { return false; }
    }
    belayer = groupPartner(sim, a);
    if (!belayer) { return false; }
    const bi = belayer.ai as AgentAI;
    // climbing together makes you partners for the rest of the session
    if (!ai.group.includes(belayer.id)) { ai.group.push(belayer.id); if (!bi.group.includes(a.id)) bi.group.push(a.id); }
    bi.climbDone = false;
    bi.interrupt = belayFor(sim, belayer, a, w, r);
  }
  // queue behind someone already on it
  const what = def.style === 'rungs' ? 'the campus board' : def.style === 'spray' ? 'the spray wall' : r.name;
  ai.task = `Heading to ${what}`;
  if (sim.routeUse.has(stripOf(r)) && sim.routeUse.get(stripOf(r)) !== a.id) {
    let q = sim.routeQueue.get(stripOf(r)); if (!q) sim.routeQueue.set(stripOf(r), (q = []));
    if (q.length >= 2) { release(); return false; }
    q.push(a.id);
    const wp = wallBase(f, laneU + (sim.rng.chance(0.5) ? -0.9 : 0.9), new V3(), 2.1);
    yield* walkTo(sim, a, wp.x, wp.z, 40);
    faceTo(a, base.x, base.z);
    ai.task = `Waiting for ${r.name}`;
    const got = yield* waitUntil(sim, () => { a.look = wallPoint(f, laneU, 2.2); setAnim(a, a.animVar % 3 === 0 ? 'phone' : 'idle'); return !sim.routeUse.has(stripOf(r)) || !sim.byId.has(sim.routeUse.get(stripOf(r))!); }, 25 + p.patience * 25);
    a.look = null;
    const i = q.indexOf(a.id); if (i >= 0) q.splice(i, 1);
    // taking turns is part of bouldering: once is fine, it's only a crowd when it keeps happening
    if (!got) { release(); if (((v as any).missed = ((v as any).missed ?? 0) + 1) > 1) { sat(v, 'crowding', -0.03); crave(sim, a, v, 'space'); } return false; }
  }
  const called = () => sim.calledDown(w.id); // a band is about to play right here
  if (!sim.wallOpen(w) || !w.routes.includes(r) || called()) { release(); return false; }
  sim.routeUse.set(stripOf(r), a.id);
  // an auto belay starts at arm's length from its gate, not in among the footholds
  const near = auto ? wallBase(f, laneU, new V3(), GATE_NEAR) : base;
  const ok = yield* walkTo(sim, a, near.x, near.z, 60, auto ? 0.12 : undefined);
  if (auto) faceTo(a, base.x, base.z);
  if (!ok || !w.routes.includes(r) || !sim.wallOpen(w) || called()) { release(); sim.routeUse.delete(stripOf(r)); return false; }
  // harness for roped routes
  if (roped) {
    if (!a.harness) {
      if (p.membership === 'none' && sim.hasService('harness')) sim.income('Harness hire', sim.st.prices.harnessHire);
      yield* act(sim, a, 'harness', 4, { task: 'Putting on a harness' });
      a.harness = true;
    }
    if (!auto) {
      if ((ai as any).instructorBelay) belayer = sim.byId.get((ai as any).instructorBelay) ?? null;
      if (!belayer || !sim.byId.has(belayer.id)) { sim.routeUse.delete(stripOf(r)); return false; }
      const bi = belayer.ai as AgentAI;
      const ready = yield* waitUntil(sim, () => (bi as any).belayReady === a.id, 40);
      if (!ready) { bi.climbDone = true; sim.routeUse.delete(stripOf(r)); return false; }
    }
  }
  if (def.tilts && !opts.noRitual) yield* setTheBoard(sim, a, p, w, laneU);
  // ---------- the climb itself
  if (def.discipline === 'training') pickProblem(w, r, p.ability, sim.rng);
  const tempo = opts.tempo ?? (def.speed ? 0.65 : 1);
  const session: ClimbSession = { wallId: w.id, routeId: r.id, step: 0, phase: 'approach', t: 0, dur: 1, failAt: -1, attempt: 0, effort: 0, belayerId: belayer?.id ?? -1, roped, auto, lowerS: 0, clips: 0, tempo, tied: roped && !!opts.noRitual };
  const phase = function* (ph: ClimbSession['phase'], dur: number): G {
    session.phase = ph; session.t = 0; session.dur = dur * tempo;
    while (session.t < session.dur) yield;
  };
  /** a longer phase with sounds along the way */
  const ritual = function* (ph: ClimbSession['phase'], dur: number, cues: [number, string][]): G {
    session.phase = ph; session.t = 0; session.dur = dur * tempo; let i = 0;
    while (session.t < session.dur) { if (i < cues.length && session.t >= cues[i][0] * session.dur) sim.sound(cues[i++][1], a.x, a.z); yield; }
  };
  // the wall may have been sold, moved or reset while they were getting ready
  if (!sim.st.walls.includes(w) || !w.routes.includes(r) || called()) { release(); if (belayer) (belayer.ai as AgentAI).climbDone = true; sim.routeUse.delete(stripOf(r)); return false; }
  a.climb = session;
  a.x = base.x; a.z = base.z; a.y = base.y;
  setAnim(a, 'climb');
  // ---------- ritual at the base: tie in, partner check, chalk
  if (roped && !opts.noRitual) {
    if (auto) { ai.task = 'Clipping into the auto-belay'; yield* ritual('clipin', 6.4, [[CLIP_IN.off, 'clip'], [CLIP_IN.down - 0.03, 'flop'], [CLIP_IN.on, 'clip']]); session.tied = true; }
    else {
      ai.task = 'Tying in with a figure-of-eight';
      yield* phase('tiein', sim.rng.range(8.5, 11));
      session.tied = true;
      ai.task = 'Partner check';
      yield* phase('check', 3.4);
    }
  }
  if (def.style === 'ice') {
    if (!v.iced) { v.iced = true; if (def.hire) { sim.income('Ice kit hire', def.hire.price, undefined); v.spent += def.hire.price; } }
    if (!opts.noRitual) { ai.task = 'Picking up the axes'; yield* phase('approach', 2.4); }
  } else if (a.chalk && !opts.noRitual) { ai.task = 'Chalking up'; yield* phase('chalkup', auto ? 4 : 2.6); }
  // no chalk: still walk in across the gate, now lying flat, to reach the first holds
  else if (auto && !opts.noRitual) yield* phase('approach', 2.4);
  ai.task = `Climbing ${r.name}`;
  const fatigue0 = 1 - v.energy;
  // a shout from the floor can save them: not in competitions, and not on a training board
  const cheerable = !opts.comp && !opts.sure && !v.event && tempo > 0.6 && def.discipline !== 'training';
  const maxAtt = opts.maxAttempts ?? (def.style === 'rungs' ? 3 : undefined) ?? (p.patience > 0.6 ? 3 : 2);
  let sent = false;
  let falls = 0;
  r.stats.attempts++;
  if (def.discipline === 'training') (w as any)._lastOn = sim.absMinute();
  r.stats.climbsToday++; r.stats.climbsWeek++; r.stats.lastClimbedDay = sim.st.day;
  w.usesToday++;
  if (!v.climbed.size) partyDid(sim, v, 'climb'); // everybody counts once, whether or not they get to the top
  v.climbed.set(r.id, (v.climbed.get(r.id) ?? 0) + 1);
  const effortBase = clamp((r.grade - p.ability + 3) / 5, 0.05, 1);
  session.effort = effortBase;
  for (let attempt = 0; attempt < maxAtt; attempt++) {
    session.attempt = attempt;
    ai.task = def.style === 'rungs' ? 'Campusing' : def.style === 'spray' ? 'On the spray wall' : def.style === 'board' ? `Board problem: ${r.name}` : `Climbing ${r.name}`;
    session.step = 0; session.failAt = -1; session.reverse = false; session.topped = false;
    session.clips = 0; session.shaky = false; session.shouted = false;
    if (!roped) yield* phase('approach', attempt === 0 ? sim.rng.range(1.8, 3.4) : 1);
    yield* phase('mount', 0.9);
    let fell = false;
    const margin = p.ability - r.grade;
    // decide failure point: it's the hands that come off, with the footwork in between counted in
    const pulls = r.beta.reduce((n, b) => n + +(b.limb < 2), 0), share = def.style === 'rungs' ? 1 : ((def.speed ? 0.3 : 0.84) * r.beta.length) / Math.max(1, pulls); // big friendly holds on a speed wall
    for (let i = 0; i < r.beta.length; i++) {
      const st = r.beta[i];
      const pS = moveSuccessChance(p.ability + attempt * 0.25 + (buzzing(sim) ? 0.7 : 0), r, !!st.crux, fatigue0 + i / Math.max(8, r.beta.length) * 0.25, w.condition);
      if (st.limb < 2 && !opts.sure && sim.rng.next() > pS ** share) { session.failAt = i; break; }
    }
    // leaders are careful until the rope is through a couple of draws
    if (lead && session.failAt >= 0) { let seen = 0, at = 0; for (; at < r.beta.length && seen < 2; at++) if (r.beta[at].clip !== undefined) seen++; session.failAt = Math.max(session.failAt, Math.min(at + 1, r.beta.length - 1)); }
    while (session.step < r.beta.length) {
      if (session.failAt < 0 && called()) session.failAt = session.step;
      const st = r.beta[session.step];
      const step = st.limb > 1 ? (tempo < 0.6 ? 0.93 : 0.5) : 1; // feet are quick
      const thinking = def.style === 'rungs' ? 0.12 : st.crux ? sim.rng.range(0.6, 1.8) : sim.rng.range(0.15, 0.7) * (margin < 1 ? 1.6 : 1);
      // about to come off: they hang on for a moment first, legs going like a sewing machine
      const wobbly = cheerable && session.failAt === session.step && session.step > 1 && !session.shouted;
      if (wobbly) session.shaky = true;
      session.phase = 'pause'; session.t = 0; session.dur = thinking * step * (tempo < 0.6 ? 0.1 : 1) + (wobbly ? 3.6 : 0);
      while (session.t < session.dur && !(wobbly && session.shouted)) yield;
      session.shaky = false;
      session.phase = 'move'; session.t = 0; session.dur = def.style === 'rungs' ? sim.rng.range(0.66, 0.8) : (st.dyn ? 0.85 : clamp(1.3 - margin * 0.045, 0.85, 1.65)) * sim.rng.range(0.9, 1.15) * tempo * step;
      if (session.failAt === session.step) {
        while (session.t < session.dur * 0.85) yield;
        fell = true; session.shaky = false; break;
      }
      while (session.t < session.dur) yield;
      if (def.style === 'ice') sim.sound('ice', a.x, a.z);
      session.step++;
      opts.onStep?.(session.step, r.beta.length);
      if (st.clip !== undefined) {
        // pull up slack, clip, let go
        session.phase = 'clip'; session.t = 0; session.dur = 2.1 * tempo;
        while (session.t < session.dur * 0.72) yield;
        session.clips = st.clip + 1;
        sim.sound('clip', a.x, a.z);
        while (session.t < session.dur) yield;
      }
      const next = r.beta[session.step];
      if (tempo > 0.6 && next && next.limb < 2) {
        if (def.style === 'rungs') continue;
        if (a.chalk && def.style !== 'ice' && sim.rng.chance(next.crux ? 0.65 : 0.1)) yield* phase('chalk', 2.5);
        else if (roped && session.step % 9 === 0 && sim.rng.chance(0.4)) yield* phase('rest', sim.rng.range(2.5, 4.5));
      }
    }
    if (!fell) {
      sent = true;
      session.topped = true;
      yield* phase('top', lead ? 2.6 : 1.7);
      break;
    }
    // fall
    falls++;
    r.stats.falls++;
    if (roped) {
      session.phase = 'hang'; session.t = 0; session.dur = sim.rng.range(2.5, 4);
      const c = contactsAt(r, session.step, [0, 0, 0, 0]);
      const hs = Math.max(r.holds[c[0]]?.s ?? 1, r.holds[c[1]]?.s ?? 1);
      session.fallFrom = hs;
      // a lead fall drops below the last draw by about as far as the climber was above it
      const last = lead ? r.quickdraws[(session.clips ?? 0) - 1] ?? 0 : 0;
      session.lowerS = lead ? Math.max(1.7, last - Math.max(0, hs - last) * 0.75 - 0.9) : auto ? Math.max(1.2, hs - 0.7) : hs - 0.55;
      session.dur = lead ? sim.rng.range(4, 6) : session.dur;
      sim.sound('rope', a.x, a.z);
      while (session.t < session.dur) yield;
      // lower off after a fall
      yield* lowerOff(sim, session, f.length, session.lowerS);
      sim.sound('rope', a.x, a.z);
    } else {
      const c = contactsAt(r, session.step, [0, 0, 0, 0]);
      session.drop = !!def.landing && Math.max(r.holds[c[0]]?.s ?? 1, r.holds[c[1]]?.s ?? 1) > 2.7;
      if (session.drop) yield* dropOff(sim, a, p, v, session, f, laneU, 'fall');
      else {
        session.phase = 'fall'; session.t = 0; session.dur = 2.2;
        sim.sound('thud', a.x, a.z);
        while (session.t < session.dur) yield;
        injuryCheck(sim, a, v, w, session.releaseY ?? 2);
      }
    }
    if (attempt + 1 < maxAtt) {
      if (margin < -2.5 || v.energy < 0.2 || ai.leaving || called()) break;
      // shake out before trying again
      session.phase = 'approach'; session.t = 0; session.dur = sim.rng.range(3, 6);
      ai.task = `Resting before another go on ${r.name}`;
      if (session.drop) {
        // out at the front: get their breath back, then walk round to the deck again
        const e = exitPoint(f, laneU); session.landX = undefined; session.drop = false;
        a.climb = null; a.x = e.x; a.z = e.z; a.y = 0; faceTo(a, base.x, base.z);
        yield* act(sim, a, 'idle', sim.rng.range(1.5, 3.5), { look: () => wallPoint(f, laneU, f.length * 0.8) });
        const there = yield* walkTo(sim, a, base.x, base.z, 40);
        if (!there || !w.routes.includes(r) || !sim.wallOpen(w)) { sim.routeUse.delete(stripOf(r)); return false; }
        a.x = base.x; a.z = base.z; a.y = base.y; a.climb = session; session.phase = 'approach'; session.t = 0; session.dur = 1; setAnim(a, 'climb');
      }
      while (session.t < session.dur) yield;
      r.stats.attempts++;
    }
  }
  if (sent) {
    if (roped) { yield* phase('take', auto ? 0.6 : 1.4); yield* lowerOff(sim, session, f.length, f.length - 0.35); }
    else if (def.landing) { session.drop = true; yield* dropOff(sim, a, p, v, session, f, laneU, 'jump'); }
    else { session.phase = 'jump'; session.t = 0; session.dur = 2; while (session.t < session.dur) yield; }
    r.stats.sends++;
    v.sends++;
    p.sends++;
    sim.st.stats.totalSends++;
    sim.count('sends');
    faceDid(sim, p, 'grade', r.grade);
    const firstSend = !((r as any)._sentBy ??= []).includes(p.id);
    if (firstSend) (r as any)._sentBy.push(p.id);
    if ((r as any)._sentBy.length > 400) (r as any)._sentBy.splice(0, 200);
    const hard = r.grade - p.ability;
    onTop(sim, a, p, r, firstSend ? hard : 0);
    stoke(sim, firstSend && hard > 0.5 ? 0.09 : 0.028); if (session.shouted) shoutPaid(sim, a, p);
    sat(v, 'fun', hard > 0.5 ? 0.05 : 0.025);
    if (hard > 0.5) { thought(a, v, `Finally sent ${r.name}!`, 'happy'); p.ability = clamp(p.ability + 0.04 * (p.potential > p.ability ? 1 : 0.2), 0, 17); }
    a.bubble = 'happy'; a.bubbleT = 2.5;
    sim.sound('cheer', a.x, a.z);
  } else {
    v.falls += falls;
    if (r.grade - p.ability < 1) sat(v, 'fun', -0.01);
  }
  // rating
  const fresh = routeFreshness(r, sim.st.day);
  const rating = clamp(2.2 + r.quality * 2 + fresh * 0.8 - r.wear * 1.1 + (sent ? 0.3 : -0.2) + sim.rng.gauss(0, 0.4), 1, 5);
  r.stats.ratingSum += rating; r.stats.ratings++;
  if (rating < 2) r.stats.complaints++;
  sat(v, 'routes', (rating - 3) * 0.012);
  if (fresh < 0.25 && sim.rng.chance(0.3)) crave(sim, a, v, 'fresh');
  r.wear = clamp(r.wear + 0.0025 * (sim.has('r_holdwash') && sim.hasService('holdwash') ? 0.65 : 1) * (rule(sim, 'brush') ? 0.65 : 1) * (w && WALL_BY_ID[w.type].discipline !== 'boulder' && sponsoredBy(sim.st, 'beige') ? 0.6 : 1), 0, 1);
  w.condition = clamp(w.condition - 0.0006 * (sim.has('r_padding') ? 0.6 : 1), 0, 1);
  if (roped) w.safety = clamp(w.safety - 0.0012 * (sim.has('r_safety') ? 0.6 : 1), 0, 1);
  sim.st.floorDirt = clamp(sim.st.floorDirt + 0.0007, 0, 1);
  v.energy -= (0.035 + session.effort * 0.07) * (roped ? 1.6 : 1) * (1.4 - p.fitness * 0.6) * (1 + falls * 0.2);
  // finish: untie or unclip before stepping away
  if (roped && !opts.noRitual) {
    ai.task = auto ? 'Unclipping' : 'Untying';
    if (auto) yield* ritual('clipout', 6.6, [[CLIP_OUT.off, 'clip'], [CLIP_OUT.on, 'clip']]);
    else yield* phase('untie', sim.rng.range(5, 6.5));
  }
  a.climb = null;
  const five = !!belayer && sent && !(ai as any).instructorBelay && tempo > 0.6;
  if (belayer) { (belayer.ai as any).five = five ? a.id : undefined; (belayer.ai as AgentAI).climbDone = true; }
  sim.routeUse.delete(stripOf(r));
  a.x = auto && !opts.noRitual ? near.x : base.x; a.z = auto && !opts.noRitual ? near.z : base.z;
  // carry on from wherever they landed
  if (session.landX !== undefined && !auto) {
    const [lx, lz] = sim.nav.clearOf(session.landX, session.landZ!, 0.2);
    if (sim.nav.walkableW(lx, lz) && !sim.nav.cuts(base.x, base.z, lx, lz)) { a.x = lx; a.z = lz; }
  }
  setAnim(a, 'idle');
  if (five) { const b = belayer!; faceTo(a, b.x, b.z); yield* act(sim, a, 'highfive', 2, { look: () => ({ x: b.x, y: b.y + 1.55, z: b.z }) }); }
  if (session.drop) { const e = exitPoint(f, laneU); a.x = e.x; a.z = e.z; a.y = 0; const n = wallNormal(f, laneU, 0.5); faceTo(a, a.x + n.x, a.z + n.z); return sent; }
  // step back off the base so the next climber can start
  const back = wallBase(f, laneU + sim.rng.range(-0.4, 0.4), new V3(), 1.3);
  yield* walkTo(sim, a, back.x, back.z, 10);
  // swap over: stay tied in for a moment so the belayer can take a turn
  if (belayer && !(ai as any).instructorBelay && p.belayCert) {
    ai.task = 'Swapping over';
    faceTo(a, base.x, base.z);
    (ai as any).interruptible = true;
    let t = 0;
    while (t < 14) { yield; t += sim.dt; if (ai.resumed) { ai.resumed = false; break; } }
    (ai as any).interruptible = false;
  }
  return sent;
}

/** Let go up high: down into the foam, bag or water, and out over the side. */
function* dropOff(sim: Sim, a: Agent, p: Person, v: Visit, session: ClimbSession, f: ReturnType<typeof wallFrame>, u: number, how: 'fall' | 'jump'): G {
  const kind = f.def.landing!;
  session.phase = how; session.t = 0; session.dur = dropSeconds(f);
  const e = exitPoint(f, u); let hit = false;
  while (session.t < session.dur) {
    if (!hit && session.t > 0.85) { hit = true; sim.sound(kind === 'pool' ? 'splash' : 'flop', a.x, a.z); }
    yield;
  }
  if (!hit) sim.sound('flop', e.x, e.z);
  sim.count('drops');
  sat(v, 'fun', how === 'jump' ? 0.035 : 0.022);
  if (kind === 'pool') v.wet = true;
  if (sim.rng.chance(0.14)) thought(a, v, sim.rng.pick(kind === 'pit' ? ['I live in the foam now.', 'I have lost a sock in there. I am at peace with it.', 'Falling off is the best bit!'] : kind === 'bag' ? ['Again! Again!', 'Best nap of the week.', 'I would like one of those at home.'] : ['It is warm! It is actually warm!', 'There is a duck.', 'Up my nose. Worth it.']), 'happy');
  void p;
}

function* lowerOff(sim: Sim, session: ClimbSession, length: number, from: number): G {
  session.phase = 'lower';
  session.t = 0;
  session.lowerS = from;
  const speed = (session.auto ? 1.6 : 1.2) / Math.min(1, session.tempo ?? 1);
  session.dur = from / speed;
  while (session.lowerS > 0.95) {
    // ease away from the top and slow for the floor
    session.lowerS -= speed * clamp(session.t * 0.8 + 0.1, 0, 1) * clamp((session.lowerS - 0.7) * 0.55, 0.3, 1) * sim.dt;
    yield;
  }
  session.phase = 'land'; session.t = 0; session.dur = 0.8;
  while (session.t < session.dur) yield;
  void length;
}

function injuryCheck(sim: Sim, a: Agent, v: Visit, w: ClimbWall, h: number) {
  const pad = w.condition;
  const risk = clamp((h - 2.4) * 0.0015 + (1 - pad) * 0.004, 0, 0.015) * (sim.has('r_padding') ? 0.5 : 1);
  if (sim.rng.next() < risk) {
    sat(v, 'safety', -0.25);
    thought(a, v, 'Twisted my ankle on a bad landing.', 'hurt');
    v.energy = 0;
    sim.st.flags.injuries = (sim.st.flags.injuries ?? 0) + 1;
    sim.notify('bad', 'Customer injured', `${(a.ai as AgentAI).person?.name} hurt their ankle falling from ${WALL_BY_ID[w.type].name}. Worn padding increases injury risk.`, { x: a.x, z: a.z });
    if (!sim.hasService('firstaid')) sat(v, 'safety', -0.15);
  }
}

/** Partner belays a climber on a roped route. Runs as an interrupt on the partner. */
export function* belayFor(sim: Sim, b: Agent, climber: Agent, w: ClimbWall, r: Route): Gen {
  const bi = b.ai as AgentAI;
  const f = wallFrame(w);
  const laneU = routeU(r);
  const side = 0.55; // always the same side, so two belayers on neighbouring strips never share a spot
  const spot = wallBase(f, laneU + side, new V3(), Math.min(f.pl.d - f.baseZ - 0.3, standOff(f, laneU + side) + (WALL_BY_ID[w.type].discipline === 'lead' ? 0.95 : 0.65)));
  bi.task = `Belaying ${(climber.ai as AgentAI).person?.name ?? ''}`;
  b.carry = 'none'; if (bi.exit) yield* getUp(sim, b); // up from the table first
  // the pair before us may still be on this strip: hang back until they've cleared off
  const strip = stripOf(r), free = () => { const u = sim.routeUse.get(strip); return (u === undefined || u === climber.id || !sim.byId.has(u)) && !sim.agents.some((q) => q !== b && q !== climber && q.visible && q.anim !== 'walk' && !q.climb && Math.hypot(q.x - spot.x, q.z - spot.z) < 0.5); };
  if (!free() || !b.harness) {
    const back = wallBase(f, clamp(laneU + side + 0.5, 0.3, w.width - 0.3), new V3(), f.pl.d - f.baseZ + 0.5);
    yield* walkTo(sim, b, back.x, back.z, 30, 0.3); let t = 0;
    if (!b.harness) { yield* act(sim, b, 'harness', 3); b.harness = true; }
    while (!bi.climbDone && sim.byId.has(climber.id) && !free()) { setAnim(b, 'wait'); faceTo(b, spot.x, spot.z); yield; t += sim.dt; if (t > 8 && sim.routeUse.get(strip) === climber.id) break; }
  }
  if (bi.climbDone || !(yield* walkTo(sim, b, spot.x, spot.z, 40))) { bi.climbDone = true; return; }
  (bi as any).belayReady = climber.id;
  b.belaying = climber.id; b.carry = 'none'; // whatever they were eating gets finished first
  setAnim(b, 'belay', 1);
  const anchor = wallPoint(f, laneU, f.length * 0.5);
  while (!bi.climbDone && sim.byId.has(climber.id)) {
    const c = climber.climb;
    // 1 = rigging the device, 2 = partner check, 3 = lowering, 0 = belaying
    setAnim(b, 'belay', !c || c.phase === 'tiein' || c.phase === 'untie' ? 1 : c.phase === 'check' ? 2 : c.phase === 'lower' ? 3 : 0);
    if (c && GROUND_PHASES.has(c.phase)) {
      b.look = c.phase === 'check' ? { x: climber.x, y: climber.y + 1.2, z: climber.z } : null;
      faceTo(b, climber.x, climber.z);
      yield; continue;
    }
    const s = c ? (c.phase === 'lower' || c.phase === 'hang' ? c.lowerS : Math.min(f.length, 1 + c.step * 0.45)) : 1;
    const p = wallPoint(f, laneU, s);
    b.look = { x: p.x, y: p.y, z: p.z };
    faceTo(b, anchor.x, anchor.z);
    yield;
  }
  (bi as any).belayReady = -1;
  b.belaying = undefined;
  b.look = null;
  setAnim(b, 'idle');
  if ((bi as any).five === climber.id && sim.byId.has(climber.id)) { faceTo(b, climber.x, climber.z); yield* act(sim, b, 'highfive', 2, { look: () => ({ x: climber.x, y: climber.y + 1.55, z: climber.z }) }); }
  (bi as any).five = undefined;
}

export function* rest(sim: Sim, a: Agent, v: Visit, sec: number): G {
  const ai = a.ai as AgentAI;
  const p = ai.person!;
  ai.task = 'Resting';
  const recover = () => { v.energy = clamp(v.energy + 0.012 * sim.dt, 0, 1); };
  // sit on a nearby seat, or on the edge of the mats
  const seat = sim.rng.chance(0.55) ? sim.findSpot('seat', a, ['sit'], (o) => zoneAt(sim.st, o.x, o.z) === 'none' || zoneAt(sim.st, o.x, o.z) === 'spectator' || zoneAt(sim.st, o.x, o.z) === 'social') : null;
  if (seat && Math.hypot(spotWorld(seat.o, seat.i).x - a.x, spotWorld(seat.o, seat.i).z - a.z) < 14) {
    const sitting = sim.rng.chance(0.4) ? 'phone' : 'none';
    const t0 = sim.time;
    yield* useSpot(sim, a, seat.o, seat.i, 'sit', sec, { variant: sitting === 'phone' ? 1 : sim.rng.int(0, 3) * 5, task: 'Resting', interruptible: true });
    v.energy = clamp(v.energy + 0.012 * (sim.time - t0), 0, 1);
    sat(v, 'facilities', 0.005);
    return;
  }
  if (!sim.hasService('seat') && sim.rng.chance(0.3)) crave(sim, a, v, 'seat');
  // mat sit near the wall they just climbed
  const w = sim.st.walls.length ? sim.st.walls.reduce((best, x) => {
    const b = wallBase(wallFrame(x), x.width / 2); const d = Math.hypot(b.x - a.x, b.z - a.z);
    return d < best.d ? { w: x, d } : best;
  }, { w: sim.st.walls[0], d: 1e9 }).w : null;
  if (w && WALL_BY_ID[w.type].discipline !== 'toprope' && WALL_BY_ID[w.type].discipline !== 'lead' && sim.rng.chance(0.75)) {
    const f = wallFrame(w);
    // a place along the edge of the mat to themselves, clear of the bags people leave near each end
    const n = Math.max(1, Math.floor((w.width - 3.3) / 0.85)), at0 = sim.rng.int(0, n - 1), key = (k: number) => `mat${w.id}:${k}`; let place = -1;
    for (let k = 0; k < n && place < 0; k++) { const q = (at0 + k) % n; if (sim.reserve(key(q), a.id)) place = q; }
    const pt = wallBase(f, w.width / 2 + (Math.max(0, place) - (n - 1) / 2) * 0.85, new V3(), f.pl.d - f.baseZ - 0.55);
    if (place >= 0 && (yield* walkTo(sim, a, pt.x, pt.z, 30))) {
      const c = wallBase(f, w.width / 2, new V3(), 0.2);
      faceTo(a, c.x, c.z);
      setAnim(a, 'matsit', sim.rng.int(0, 2));
      let t = 0;
      (ai as any).interruptible = true;
      while (t < sec) { yield; t += sim.dt; recover(); if (ai.resumed) { ai.resumed = false; break; } a.look = wallPoint(f, w.width / 2 + Math.sin(sim.time * 0.3 + a.id) * 1.5, 2); }
      sim.release(key(place), a.id); (ai as any).interruptible = false;
      a.look = null;
      return;
    }
  }
  setAnim(a, p.social > 0.5 ? 'talk' : 'idle');
  let t = 0;
  (ai as any).interruptible = true;
  while (t < sec) { yield; t += sim.dt; recover(); if (ai.resumed) { ai.resumed = false; break; } }
  (ai as any).interruptible = false;
}

function* drinkWater(sim: Sim, a: Agent, v: Visit): G {
  const sp = yield* waitSpot(sim, a, 'water', 10, { task: 'Waiting for the fountain' });
  if (!sp && sim.hasService('water')) return; // somebody's filling a very large bottle: they'll come back
  if (sp) {
    yield* useSpot(sim, a, sp.o, sp.i, 'fill', sim.rng.range(5, 6.5), { task: 'Getting water' });
    v.thirst = 0; uncrave(a, v, 'water');
    sat(v, 'facilities', 0.01);
    return;
  }
  const vend = sim.findSpot('snack', a);
  if (vend) {
    yield* useSpot(sim, a, vend.o, vend.i, 'browse', 3, { task: 'Buying a drink' });
    sim.income('Vending', 2.2, vend.o); v.spent += 2.2;
    yield* act(sim, a, 'drink', 5, { carry: 'cup' });
    v.thirst = 0;
    return;
  }
  sat(v, 'facilities', -0.03);
  crave(sim, a, v, 'water');
  v.thirst = 0.2;
}

function* snack(sim: Sim, a: Agent, v: Visit): G {
  const vend = sim.findSpot('snack', a);
  if (!vend) { crave(sim, a, v, 'food'); v.hunger = 0.4; return; }
  yield* useSpot(sim, a, vend.o, vend.i, 'browse', 3, { task: 'Buying a snack' });
  sim.income('Vending', 2.6, vend.o); v.spent += 2.6; v.hunger = 0.1;
}

function* toilet(sim: Sim, a: Agent, v: Visit): G {
  const sp = yield* waitSpot(sim, a, 'toilet', 24, { task: 'Waiting for the toilet' });
  if (!sp) { sat(v, 'facilities', -0.1); crave(sim, a, v, 'toilet'); v.bladder = 0; return; }
  const dirt = sp.o.dirt;
  yield* useSpot(sim, a, sp.o, sp.i, 'toilet', sim.rng.range(5, 8), { task: 'Using the toilet' });
  v.bladder = 0; uncrave(a, v, 'toilet');
  sat(v, 'cleanliness', dirt > 0.5 ? -0.08 : dirt > 0.25 ? -0.03 : 0.01);
  if (dirt > 0.5) thought(a, v, 'The toilets were filthy.', 'disgust');
  const sink = sim.findSpot('wash', a);
  if (sink) yield* useSpot(sim, a, sink.o, sink.i, 'wash', 3, { task: 'Washing hands' });
}

/** Somewhere to train that this person would enjoy, with how much they'd fancy it. */
/** On a board that tilts: step back, pick an angle on the phone, and watch it move. */
function* setTheBoard(sim: Sim, a: Agent, p: Person, w: ClimbWall, u: number): G {
  const [lo, hi] = WALL_BY_ID[w.type].tilts!, now = leanOf(w);
  // stronger climbers want it steeper
  const want = w.lockAngle ?? clamp(Math.round((lo + 4 + p.ability * 2.9 + sim.rng.gauss(0, 5)) / 5) * 5, lo, hi);
  if (Math.abs(want - now) < 4 && w.toAngle === undefined) return;
  const ai = a.ai as AgentAI, f = wallFrame(w), q = wallBase(f, clamp(u + (a.id % 2 ? 0.5 : -0.5), 0.3, w.width - 0.3), new V3(), 3.3);
  if (!(yield* walkTo(sim, a, q.x, q.z, 20))) return;
  const foot = wallBase(f, u); faceTo(a, foot.x, foot.z);
  const held = a.carry; a.carry = 'phone';
  yield* act(sim, a, 'phone', 2.6, { task: `Setting the board to ${want}°` });
  a.carry = held; w.toAngle = want; ai.task = `Watching the board tilt to ${want}°`;
  setAnim(a, 'idle', a.id % 4);
  yield* waitUntil(sim, () => { a.look = wallPoint(wallFrame(w), u, 2.9); return w.toAngle === undefined || !sim.st.walls.includes(w); }, 14);
  a.look = null;
  const b = standBase(wallFrame(w), u); yield* walkTo(sim, a, b.x, b.z, 20);
}
function trainingChoices(sim: Sim, a: Agent, p: Person, v: Visit) {
  const done = ((v as any).trainedOn ??= {}) as Record<string, number>;
  const out: { k: string; w: number; go: () => G }[] = [];
  const add = (k: string, w: number, go: () => G) => { const n = done[k] ?? 0; if (w > 0) out.push({ k, w: w / (1 + n * 2.5), go }); };
  const strong = p.ability > 2;
  const spot = (type: string, w: number, anim: AnimKind, label: string, variant: (i: number) => number, sec: number) => {
    let near: { o: PlacedObject; i: number } | null = null, bd = 1e9;
    for (const o of sim.st.objects) if (o.type === type && !o.broken) for (let i = 0; i < OBJ_BY_ID[type].spots.length; i++) {
      const rk = sim.reservations.get(sim.spotKey(o, i)); if (rk !== undefined && rk !== a.id && sim.byId.has(rk)) continue;
      const q = spotWorld(o, i), d = Math.hypot(q.x - a.x, q.z - a.z); if (d < bd) { bd = d; near = { o, i }; }
    }
    if (near) { const n = near; add(type, w, () => useSpot(sim, a, n.o, n.i, anim, sec, { task: label, variant: variant(n.i) }) as unknown as G); }
  };
  spot('fingerboard', strong ? 1.5 : 0.55, 'hang', strong ? 'Hangboard sets' : 'Having a go on the hangboard', () => !strong ? 2 : p.ability > 7 && sim.rng.chance(0.4) ? 1 : sim.rng.chance(0.3) ? 3 : 0, strong ? sim.rng.range(24, 37) : 9);
  spot('pullup', strong ? 1.2 : 0.35, 'pullup', 'Pull-ups', (i) => i, strong ? 38 : 19);
  spot('weights', 0.9, 'strength', 'Strength work', (i) => (i === 0 ? 2 : sim.rng.chance(0.5) ? 0 : 1), 33);
  for (const w of sim.st.walls) {
    const d = WALL_BY_ID[w.type];
    if (d.discipline !== 'training' || p.ability < (d.minAbility ?? 0) || !sim.wallOpen(w) || sim.heldForEvent(w.id, v.event)) continue;
    const r = w.routes.find((x) => !sim.routeUse.has(stripOf(x))); if (!r) continue;
    // an empty board is an invitation, and a strong climber can't walk past one
    const last = (w as any)._lastOn as number | undefined, idle = last === undefined || sim.absMinute() - last > 18;
    add(w.type, d.appeal * (d.style === 'rungs' ? 1.5 + clamp((p.ability - 2.5) * 0.35, 0, 1.4) : 2.2) * (idle ? 2.4 : 1), () => climbRoute(sim, a, p, v, w, r) as unknown as G);
  }
  return out;
}

/** A training block: a couple of stations with a breather in between. */
function* train(sim: Sim, a: Agent, p: Person, v: Visit): G {
  const rounds = p.ability > 3 ? sim.rng.int(2, 3) : 1;
  for (let n = 0; n < rounds; n++) {
    const opts = trainingChoices(sim, a, p, v);
    if (!opts.length || (a.ai as AgentAI).leaving) return;
    const c = sim.rng.weighted(opts, opts.map((o) => o.w));
    (v as any).trainedOn[c.k] = ((v as any).trainedOn[c.k] ?? 0) + 1;
    yield* c.go();
    v.energy -= 0.05; v.thirst += 0.05;
    sat(v, 'facilities', 0.03);
    p.ability = clamp(p.ability + 0.01, 0, Math.max(p.ability, p.potential));
    sim.count('training');
    if (n < rounds - 1) yield* act(sim, a, sim.rng.chance(0.5) ? 'drink' : 'phone', sim.rng.range(3, 6), { task: 'Between sets' });
  }
}

function* cafe(sim: Sim, a: Agent, p: Person, v: Visit): G {
  if (sim.st.minute > LAST_ORDERS) return;
  const ai = a.ai as AgentAI;
  const counters = sim.st.objects.filter((o) => OBJ_BY_ID[o.type].provides.includes('coffee') && !o.broken);
  if (!counters.length) return;
  const o = counters[sim.rng.int(0, counters.length - 1)];
  const d = sim.desks.get(o.id);
  if (!d) return;
  if (d.staff < 0) { sat(v, 'facilities', -0.03); crave(sim, a, v, 'food'); v.hunger = 0; return; }
  if (d.queue.length > 4) { sat(v, 'queue', -0.02); v.hunger = 0.1; return; }
  ai.task = 'Queuing at the café';
  d.queue.push(a.id);
  const ok = yield* atCounter(sim, a, o, 'wait', () => d.serving === a.id && d.serveT >= 4, 50);
  const qi = d.queue.indexOf(a.id); if (qi >= 0) d.queue.splice(qi, 1);
  if (d.serving === a.id) d.serving = -1;
  if (!ok) { sat(v, 'queue', -0.05); return; }
  const pr = sim.st.prices;
  const food = v.hunger > 0.45 && sim.rng.chance(0.6);
  let spend = pr.coffee * (sim.rng.chance(0.4) ? 2 : 1);
  if (food) spend += pr.food;
  const demand = Math.exp(-Math.max(0, pr.coffee / (3 * menuWorth(sim, 'coffee')) - 1) * 1.2 * p.priceSens);
  if (sim.rng.next() > demand) { thought(a, v, 'The café is pricey.'); v.hunger = 0; return; }
  if (rule(sim, 'packed') && sim.rng.chance(0.33)) { v.hunger = 0; return; }
  sim.income('Café', spend, o); v.spent += spend; served(sim, v, 'coffee'); uncrave(a, v, 'food');
  sim.count('cafeSales');
  const bar = d.staff >= 0 ? sim.ai(sim.byId.get(d.staff)!).staff : undefined;
  sat(v, 'facilities', 0.03 + (bar ? bar.skill * 0.03 : 0));
  v.hunger = 0; v.thirst = 0;
  // sit at a table
  const t = sim.findSpot('eat', a, ['sit']);
  if (t) {
    yield* useSpot(sim, a, t.o, t.i, food ? 'eat' : 'sit', sim.rng.range(12, 24), { carry: 'cup', variant: food ? 2 : 0, task: food ? 'Eating' : 'Having a coffee', interruptible: true });
    sat(v, 'cleanliness', -t.o.dirt * 0.04);
  } else {
    yield* act(sim, a, 'drink', 10, { carry: 'cup', task: 'Having a coffee' });
    sat(v, 'facilities', -0.02);
  }
  v.energy = clamp(v.energy + 0.1, 0, 1);
}

function* watchClimbing(sim: Sim, a: Agent, v: Visit): G {
  const climbers = sim.agents.filter((b) => b.climb && b.id !== a.id);
  if (!climbers.length) { yield* rest(sim, a, v, 6); return; }
  const c = climbers[sim.rng.int(0, climbers.length - 1)];
  const w = sim.wall(c.climb!.wallId);
  if (!w) return;
  const f = wallFrame(w);
  const pt = wallBase(f, sim.rng.range(0.4, w.width - 0.4), new V3(), f.pl.d - f.baseZ + 0.4);
  if (!(yield* walkTo(sim, a, pt.x, pt.z, 30))) return;
  const ai = a.ai as AgentAI;
  ai.task = 'Watching the climbing';
  faceTo(a, c.x, c.z);
  let t = 0;
  setAnim(a, 'idle');
  (ai as any).interruptible = true;
  while (t < 10 && c.climb) {
    yield; t += sim.dt;
    if (ai.resumed) { ai.resumed = false; break; }
    const cs = c.climb;
    if (!cs) break;
    const p = wallPoint(f, (sim.routeById(cs.routeId)?.r.lane[0] ?? 0) + 0.7, 1.2 + cs.step * 0.35);
    a.look = { x: p.x, y: p.y, z: p.z };
    if (cs.topped && a.anim !== 'cheer') setAnim(a, 'cheer');
    v.energy = clamp(v.energy + 0.008 * sim.dt, 0, 1);
  }
  (ai as any).interruptible = false;
  a.look = null;
}

export function* leave(sim: Sim, a: Agent, p: Person, v: Visit): G {
  const ai = a.ai as AgentAI;
  ai.task = 'Leaving';
  a.shoes = 'street'; a.harness = false; a.carry = (v as any).bag ? 'bag' : 'none'; a.climb = null;
  if (a.swim) yield* dressAgain(sim, a);
  const ep = entrancePoints(sim.st);
  yield* walkTo(sim, a, ep.inside.x + sim.rng.range(-0.5, 0.5), ep.inside.z, 60, 1.1);
  yield* walkTo(sim, a, ep.outside.x + sim.rng.range(-1, 1), ep.outside.z, 30, 0.6);
  finishVisit(sim, a, p, v);
}

/** Visit is over: turn the experience into satisfaction, loyalty and memberships. */
export function finishVisit(sim: Sim, a: Agent, p: Person, v: Visit) {
  if ((v as any).finished) return;
  (v as any).finished = true;
  const st = sim.st;
  v.rentedFrom = undefined;
  // environmental factors measured at exit
  sat(v, 'cleanliness', -st.floorDirt * 0.12);
  const appeal = st.objects.reduce((s, o) => s + (OBJ_BY_ID[o.type].appeal ?? 0), 0) + st.walls.reduce((s, w) => s + WALL_BY_ID[w.type].appeal * 0.1, 0);
  sat(v, 'atmosphere', clamp(appeal * 0.012, 0, 0.08));
  if (sim.occupancyNow > gymCapacity(sim) * 0.9) { sat(v, 'crowding', -0.06); thought(a, v, 'It was rammed in there.'); }
  if (v.paid) beforeScore(sim, a, p, v);
  const total = Object.values(v.sat).reduce((x, y) => x + y, 0);
  const s = clamp(0.64 + total, 0, 1);
  if (!v.paid) { p.lastVisit = st.day; return; }
  p.satisfaction = p.visits ? p.satisfaction * 0.7 + s * 0.3 : s;
  p.visits++;
  p.lastVisit = st.day;
  p.loyalty = clamp(p.loyalty + (s - 0.6) * 0.08, 0, 1);
  p.thoughts = [...v.thoughts.slice(-3), ...p.thoughts].slice(0, 5);
  st.flags.satAcc = (st.flags.satAcc ?? 0) + s;
  st.flags.satN = (st.flags.satN ?? 0) + 1;
  for (const k in v.sat) st.satFactors[k] = (st.satFactors[k] ?? 0) * 0.97 + v.sat[k] * 0.03;
  // membership conversion
  if (p.membership === 'none' && p.kind !== 'pro' && v.classId === undefined && !v.event) {
    const price = st.prices.member;
    const attract = Math.exp(-Math.max(0, price / (58 * priceTol(sim)) - 1) * 2.2 * p.priceSens);
    // the local market saturates: most nearby climbers who'd join already have
    const room = clamp(1 - activeMembers(st) / marketPotential(sim), 0, 1);
    let chance = clamp((s - 0.58) * 0.5, 0, 0.2) * attract * room * (p.visits > 1 ? 1.5 : 0.7) * (sim.has('r_membership') ? 1.2 : 1);
    if (p.kind === 'family') chance *= 0.5;
    // the first fortnight at a new gym: anyone who has a decent time wants to be a founding member
    if (st.scenarioId === 'arch' && st.day < 14 && !st.scenarioDone) chance = Math.max(chance, clamp((s - 0.535) * 0.92, 0, 0.22) * attract * room);
    if (sim.rng.next() < chance) joinMembership(sim, p);
  }
  if (v.classId !== undefined) {
    const cl = sim.classes.find((c) => c.slotId === v.classId);
    if (cl?.type === 'intro' && p.membership === 'none' && sim.rng.next() < clamp((s - 0.5) * 0.8, 0, 0.35) * clamp(1 - activeMembers(st) / marketPotential(sim), 0, 1)) joinMembership(sim, p);
    if (cl?.type === 'belay') p.belayCert = true;
    if (cl?.type === 'lead_course') { p.canLead = true; faceDid(sim, p, 'lead'); }
  }
  if (rule(sim, 'firstfree') && v.firstVisit && p.membership === 'none' && s > 0.6 && sim.rng.chance(0.06)) joinMembership(sim, p);
  if (p.membership === 'none' && s < 0.45) p.lapsed = true;
  afterVisit(sim, a, p, v, s);
}

export function joinMembership(sim: Sim, p: Person) {
  const st = sim.st;
  const premiumOk = sim.has('r_showers') && sim.hasService('shower');
  if (p.age < 18 && sim.has('r_youth')) p.membership = 'youth';
  else if (premiumOk && p.spend > 0.75 && sim.rng.chance(0.5)) p.membership = 'premium';
  else if (sim.has('r_membership') && p.priceSens > 0.7 && sim.rng.chance(0.5)) p.membership = 'offpeak';
  else p.membership = 'member';
  p.memberSince = st.day;
  p.visitsPerWeek = clamp(sim.rng.gauss(2, 0.7), 0.7, 4.5);
  p.kind = p.kind === 'beginner' || p.kind === 'casual' ? 'regular' : p.kind;
  st.today.newMembers++;
  p.lapsed = false;
  const me = sim.agents.find((a) => a.personId === p.id); onJoin(sim, p, me && { x: me.x, z: me.z });
}

/** The big pan is on outside: the cook looks after it, and people wander out for a plate. */
function* lunchOutside(sim: Sim, a: Agent, p: Person, v: Visit): G {
  const cook = p.friend === 'flight', pan = panAt(sim.st);
  if (!cook && !p.friend && !sim.rng.chance(0.6)) { (v as any).lunch = true; return; }
  let i = 0; if (!cook) { i = 1; while (i < 7 && !sim.reserve(`pan:${i}`, a.id)) i++; if (i >= 7) return; }
  (v as any).lunch = true; const at = pan.place(i), shoes = a.shoes; a.ai.task = cook ? 'Stirring the paella' : 'Going for paella';
  if (yield* walkTo(sim, a, at.x, at.z, 40, 0.25)) {
    a.shoes = 'street'; yield* stepTo(sim, a, at.x, at.z, at.yaw, 0);
    const look = () => (cook || sim.rng.chance(0.5) ? { x: pan.x, y: 0.8, z: pan.z } : null);
    if (cook) for (let k = 0; k < 7; k++) { yield* act(sim, a, 'clean', 5, { variant: 2, look, task: 'Stirring the paella' }); yield* act(sim, a, 'talk', 4, { task: 'Handing out prawns' }); }
    else for (let k = 0; k < 3; k++) { yield* act(sim, a, 'idle', sim.rng.range(4, 7), { look, carry: 'plate', task: 'Eating paella' }); yield* act(sim, a, 'talk', sim.rng.range(3, 5), { carry: 'plate', task: 'Eating paella' }); }
    v.hunger = 0; v.energy = Math.min(1, v.energy + 0.2); sat(v, 'food', 0.06); sat(v, 'social', 0.04); a.bubble = 'love'; a.bubbleT = 4;
  }
  a.carry = 'none'; if (!cook) sim.release(`pan:${i}`, a.id); a.shoes = shoes;
}

export function gymCapacity(sim: Sim) {
  let c = 6;
  for (const w of sim.st.walls) c += wallLanes(w).length * 2.6;
  for (const o of sim.st.objects) c += (OBJ_BY_ID[o.type].capacity ?? 0) * 0.6;
  return c;
}

// ============================================================ classes
/** A class on the mats: everyone takes a spot and follows the teacher at the front. */
function* onTheMats(sim: Sim, a: Agent, cl: ClassRT, spot: number, teach: boolean): G {
  const ai = a.ai as AgentAI, o = sim.st.objects.find((x) => x.id === cl.matsId), name = CLASS_BY_ID[cl.type].name;
  if (!o) { if (teach) cl.phase = 'done'; return; }
  ai.task = teach ? `Teaching ${name}` : name;
  let w = spotWorld(o, spot), still = stays(sim, o); const key = sim.spotKey(o, spot);
  if (!sim.reserve(key, a.id) || !(yield* goSpot(sim, a, w))) { sim.release(key, a.id); if (teach) cl.phase = 'done'; return; }
  while (cl.phase !== 'done' && sim.st.objects.includes(o)) {
    if (teach) { if (sim.st.minute >= cl.startMin) cl.phase = 'climb'; if (sim.st.minute >= cl.endMin || !cl.students.some((id) => sim.byId.has(id))) break; }
    if (!still()) { still = stays(sim, o); w = spotWorld(o, spot); sim.reserve(key, a.id); yield* goSpot(sim, a, w); }
    a.yaw = w.yaw; setAnim(a, cl.phase === 'climb' ? 'yoga' : 'idle');
    yield;
    if (ai.resumed) ai.resumed = false;
  }
  setAnim(a, 'idle'); sim.release(key, a.id);
}

function* attendClass(sim: Sim, a: Agent, p: Person, v: Visit): G {
  const ai = a.ai as AgentAI;
  const cl = sim.classes.find((c) => c.slotId === v.classId);
  if (!cl) return;
  if (cl.matsId !== undefined) { yield* onTheMats(sim, a, cl, 1 + cl.students.indexOf(a.id), false); sat(v, 'fun', 0.07); v.energy = clamp(v.energy + 0.1, 0, 1); v.budget = 0; return; }
  const w = sim.wall(cl.wallId);
  if (!w) return;
  const f = wallFrame(w);
  const idx = cl.students.indexOf(a.id);
  const n = Math.max(1, cl.students.length);
  const ang = (idx / Math.max(1, n - 1) - 0.5) * 1.6;
  const centerU = w.width / 2;
  const c = wallBase(f, centerU, new V3(), 1.4);
  const out = wallNormal(f, centerU, 0.5);
  const right = { x: -out.z, z: out.x };
  const gx = c.x + out.x * (1.6 + Math.cos(ang) * 0.6) + right.x * Math.sin(ang) * 2.2;
  const gz = c.z + out.z * (1.6 + Math.cos(ang) * 0.6) + right.z * Math.sin(ang) * 2.2;
  ai.task = `${CLASS_BY_ID[cl.type].name}`;
  yield* walkTo(sim, a, gx, gz, 60);
  const inst = () => sim.byId.get(cl.instructor);
  const taught = () => { const t = (inst()?.ai as AgentAI | undefined)?.staff; return t ? teachSkill(t.skill) * drive(sim, t) : 0.9; };
  while (cl.phase === 'gather' || cl.phase === 'brief') {
    const i = inst();
    if (i) { faceTo(a, i.x, i.z); a.look = { x: i.x, y: i.y + 1.5, z: i.z }; }
    setAnim(a, 'idle');
    (ai as any).interruptible = true;
    yield;
    if (ai.resumed) ai.resumed = false;
  }
  (ai as any).interruptible = false;
  a.look = null;
  let guard = 0;
  while (cl.phase === 'climb' && guard++ < 20) {
    const roped = WALL_BY_ID[w.type].discipline === 'toprope';
    if (roped && !groupPartner(sim, a)) (ai as any).instructorBelay = cl.instructor;
    const pick = chooseRoute(sim, a, { ...p, belayCert: true, canLead: true, ability: Math.max(p.ability, 1) } as Person, v, w.id);
    if (pick && !sim.routeUse.has(stripOf(pick.r))) {
      yield* climbRoute(sim, a, p, v, pick.w, pick.r, { maxAttempts: 2 });
      p.ability = clamp(p.ability + 0.05 * taught(), 0, p.potential);
    }
    (ai as any).instructorBelay = undefined;
    // back to the group, watch others
    yield* walkTo(sim, a, gx, gz, 30);
    const t0 = sim.time;
    (ai as any).interruptible = true;
    while (sim.time - t0 < sim.rng.range(5, 10) && cl.phase === 'climb') {
      const cs = sim.agents.find((b) => b.climb && b.climb.wallId === w.id);
      if (cs) a.look = { x: cs.x, y: cs.y + 1.8, z: cs.z };
      setAnim(a, a.animVar % 2 ? 'talk' : 'idle');
      yield;
      if (ai.resumed) ai.resumed = false;
    }
    (ai as any).interruptible = false;
    a.look = null;
  }
  sat(v, 'fun', 0.06 * taught());
  const inst2 = inst();
  if (inst2 && (inst2.ai as AgentAI).staff?.traits.includes('friendly')) sat(v, 'staff', 0.05);
  v.budget = 0;
}

function* runClass(sim: Sim, a: Agent, cl: ClassRT): G {
  const ai = a.ai as AgentAI;
  if (cl.matsId !== undefined) { yield* onTheMats(sim, a, cl, 0, true); endClass(sim, ai, cl); return; }
  const w = sim.wall(cl.wallId);
  if (!w) { cl.phase = 'done'; return; }
  const f = wallFrame(w);
  const c = wallBase(f, w.width / 2, new V3(), 1.3);
  ai.task = `Teaching ${CLASS_BY_ID[cl.type].name}`;
  a.carry = 'clipboard';
  yield* walkTo(sim, a, c.x, c.z, 60);
  const out = wallNormal(f, w.width / 2, 0.5);
  while (sim.st.minute < cl.startMin) { faceTo(a, a.x + out.x, a.z + out.z); setAnim(a, 'idle'); yield; }
  cl.phase = 'brief';
  a.carry = 'none';
  yield* act(sim, a, 'instruct', 14, { task: `Teaching ${CLASS_BY_ID[cl.type].name}` });
  cl.phase = 'climb';
  const roped = WALL_BY_ID[w.type].discipline === 'toprope';
  while (sim.st.minute < cl.endMin && cl.students.some((id) => sim.byId.has(id))) {
    const climber = sim.agents.find((b) => b.climb && b.climb.wallId === w.id && cl.students.includes(b.id));
    if (roped && climber && climber.climb && climber.climb.belayerId === -1 && (climber.ai as any).instructorBelay === a.id) {
      // belay the student
      (ai as any).belayReady = climber.id;
      const lane = sim.routeById(climber.climb.routeId)?.r.lane ?? [0, 1];
      const u = (lane[0] + lane[1]) / 2;
      const spot = wallBase(f, u + (u > w.width / 2 ? -0.75 : 0.75), new V3(), standOff(f, u) + 0.65);
      yield* walkTo(sim, a, spot.x, spot.z, 20);
      (ai as any).belayReady = climber.id;
      setAnim(a, 'belay');
      while (climber.climb && sim.byId.has(climber.id)) {
        const cs = climber.climb;
        const pt = wallPoint(f, u, cs.phase === 'lower' || cs.phase === 'hang' ? cs.lowerS : 1 + cs.step * 0.45);
        a.look = { x: pt.x, y: pt.y, z: pt.z };
        yield;
      }
      (ai as any).belayReady = -1;
      a.look = null;
      continue;
    }
    if (climber) a.look = { x: climber.x, y: climber.y + 1.6, z: climber.z }; else a.look = null;
    setAnim(a, (Math.floor(sim.time / 6) + a.id) % 3 === 0 ? 'instruct' : 'idle');
    if (climber) faceTo(a, climber.x, climber.z);
    yield;
    if (roped) (ai as any).belayReady = sim.agents.find((b) => (b.ai as any).instructorBelay === a.id && !b.climb)?.id ?? -1;
  }
  a.look = null;
  endClass(sim, ai, cl);
}

function endClass(sim: Sim, ai: AgentAI, cl: ClassRT) {
  cl.phase = 'done';
  sim.st.stats.classesRun++;
  sim.count('class:' + cl.type);
  for (const id of cl.students) { const s = sim.byId.get(id); if (s) (s.ai as AgentAI).visit!.budget = 0; }
  const s = ai.staff!;
  s.experience += 12;
}

// ============================================================ staff
export function* staffLife(sim: Sim, a: Agent): Gen {
  const ai = a.ai as AgentAI;
  const s = ai.staff!;
  const ep = entrancePoints(sim.st);
  ai.task = 'Arriving for shift';
  yield* walkTo(sim, a, ep.inside.x, ep.inside.z, 60, 1.1); // a wide mark, so nobody waits for the exact spot
  ai.arrived = true;
  a.shoes = s.role === 'setter' || s.role === 'instructor' || s.role === 'coach' ? 'climb' : 'street';
  a.chalk = s.role === 'setter';
  let guard = 0;
  while (!ai.leaving && guard++ < 100000) {
    if (!working(s, sim.st.minute)) break; // home time, or their hours have been changed
    if ((s.fatigue > 0.85 || (s.fatigue > 0.6 && sim.rng.chance(0.02))) && !deskNeeds(sim, a)) { yield* staffBreak(sim, a); continue; }
    const before = sim.time; (ai as any).free = true;
    try { switch (s.role) {
      case 'reception': yield* counterShift(sim, a, 'checkin', 'deskStaff'); break;
      case 'cafe': yield* counterShift(sim, a, 'coffee', 'barista'); break;
      case 'chef': yield* counterShift(sim, a, 'pizza', 'pizza'); break;
      case 'retail': {
        const till = [...sim.posts()].find((d) => d.staff === a.id);
        if (!till?.queue.length && (yield* restock(sim, a))) break;
        yield* counterShift(sim, a, 'buy', 'deskStaff'); break;
      }
      case 'setter': yield* setterWork(sim, a); break;
      case 'cleaner': yield* cleanerWork(sim, a); break;
      case 'maintenance': yield* maintenanceWork(sim, a); break;
      case 'instructor': case 'coach': yield* instructorWork(sim, a); break;
      case 'manager': yield* managerWork(sim, a); break;
    } } catch (e) { if (e !== PUT_DOWN) throw e; yield* act(sim, a, 'idle', 1.2, { task: 'Getting their bearings' }); }
    (ai as any).free = false;
    // seeing a line through on their last legs: they hold steady until they can sit down
    const worked = sim.time - before, holding = s.fatigue > 0.85 && deskNeeds(sim, a); if (!holding) putIn(s, worked);
    if (!holding) s.fatigue = clamp(s.fatigue + worked * 0.0009 * (1.3 - s.speed * 0.5) * (s.traits.includes('laidback') ? 0.8 : 1), 0, 1);
    if (worked < 0.5) yield* act(sim, a, 'idle', 2);
  }
  yield* leavePost(sim, a);
  ai.task = 'Going home';
  a.carry = 'none';
  yield* walkTo(sim, a, ep.inside.x, ep.inside.z, 60, 1.1);
  yield* walkTo(sim, a, ep.outside.x, ep.outside.z, 30, 0.6);
}

/** Nobody puts the kettle on while a line is building at their desk, or with a group due through the door. */
function deskNeeds(sim: Sim, a: Agent) {
  if ((a.ai as AgentAI).staff!.role !== 'reception') return false;
  for (const [id, d] of sim.desks) {
    if (d.staff !== a.id && d.b?.staff !== a.id) continue;
    const o = sim.st.objects.find((x) => x.id === id); if (!o || !OBJ_BY_ID[o.type].provides.includes('checkin')) return false;
    const c = town(sim.st).challenge, now = sim.st.minute;
    if (c && c.kind !== 'crew' && c.day === sim.st.day && (c.status === 'booked' || c.status === 'running') && now > c.minute - 40 && now < c.minute + 40) return true;
    return d.queue.length > 1 && !(d.staff >= 0 && (d.b?.staff ?? -1) >= 0);
  }
  return false;
}
function* staffBreak(sim: Sim, a: Agent): G {
  const ai = a.ai as AgentAI;
  const s = ai.staff!;
  yield* leavePost(sim, a);
  const sp = sim.findSpot('staffrest', a, ['sit']);
  if (sp) {
    yield* useSpot(sim, a, sp.o, sp.i, 'sit', 25, { task: 'On a break', variant: sim.rng.chance(0.5) ? 1 : 0 });
    s.fatigue = 0.1; tookBreak(sim, a, s, true);
  } else {
    tookBreak(sim, a, s, false);
    const q = Array.from({ length: 12 }, () => randomFloorPoint(sim)).find((q) => q && Math.hypot(q.x - a.x, q.z - a.z) < 12 && roomAt(sim, a, q.x, q.z, 1)); if (q) yield* walkTo(sim, a, q.x, q.z, 20);
    yield* act(sim, a, 'phone', 18, { task: 'On a break (no staff room)' });
    s.fatigue = 0.35;
  }
}

/** Lifting the laptop's lid (2) or pressing it shut (3). */
function* lid(a: Agent, which: 2 | 3, sec: number): G {
  a.look = null; setAnim(a, 'deskStaff', which); a.animT = 0;
  while (a.animT < sec) yield;
}
/** Leave the counter free for somebody else, shutting the laptop first. */
function* leavePost(sim: Sim, a: Agent): G {
  for (const [id, d] of sim.desks) for (const p of d.b ? [d, d.b] : [d]) {
    if (p.staff !== a.id) continue;
    if (a.anim === 'deskStaff' && sim.st.objects.find((o) => o.id === id)?.type === 'desk') yield* lid(a, 3, LID_SHUT);
    p.staff = -1;
  }
}
function* counterShift(sim: Sim, a: Agent, tag: string, anim: AnimKind): G {
  const ai = a.ai as AgentAI;
  // pick a counter without staff (prefer the one I'm already on)
  let target: { o: PlacedObject; d: DeskRT } | null = null;
  for (const o of sim.st.objects) {
    if (!OBJ_BY_ID[o.type].provides.includes(tag)) continue;
    const d = sim.desks.get(o.id);
    if (!d) continue;
    if (d.staff === a.id || d.b?.staff === a.id) { target = { o, d: d.staff === a.id ? d : d.b! }; break; }
    // an empty desk first, then the second chair at one that's already open
    if (d.staff < 0 ? !target || target.d.at > 0 : d.b && d.b.staff < 0 && !target) target = { o, d: d.staff < 0 ? d : d.b! };
  }
  if (!target) {
    // nothing to staff: help on the floor
    ai.task = 'Helping customers';
    const pt = randomFloorPoint(sim);
    if (pt) yield* walkTo(sim, a, pt.x, pt.z, 40);
    yield* act(sim, a, 'idle', 8);
    return;
  }
  const { o, d } = target;
  const def = OBJ_BY_ID[o.type];
  const si = def.spots.findIndex((sp, i) => sp.kind === 'staff' && i >= d.at);
  if (si < 0) return;
  const fresh = d.staff !== a.id;
  if (fresh) {
    d.staff = a.id;
    ai.task = 'Heading to the counter'; ai.arrived = false;
    const w = spotWorld(o, si), there = stays(sim, o);
    const ok = yield* goSpot(sim, a, w);
    if (ok && !there()) { d.staff = -1; return; } // it moved on the way over: set off again
    if (!ok) { d.staff = -1; yield* act(sim, a, 'idle', 5); return; }
  }
  ai.arrived = true; const still = stays(sim, o);
  if (o.type === 'desk' && fresh) { ai.task = 'Opening up'; yield* lid(a, 2, LID_OPEN); }
  ai.task = tag === 'checkin' ? 'Running reception' : tag === 'coffee' ? 'Making coffee' : tag === 'pizza' ? 'Making pizza' : 'Running the shop';
  let t = 0;
  while (t < 30 && !ai.leaving) {
    if (!still()) { d.staff = -1; ai.arrived = false; setAnim(a, 'idle'); break; }
    const serving = d.serving >= 0;
    setAnim(a, serving && anim === 'deskStaff' ? 'deskStaff' : anim, serving ? 1 : 0);
    const cust = serving ? sim.byId.get(d.serving) : null;
    a.look = cust ? { x: cust.x, y: cust.y + 1.55, z: cust.z } : null;
    yield; t += sim.dt;
    if (ai.staff!.fatigue > 0.85 && !deskNeeds(sim, a)) break; // see the line through, then a break
    // leave the till to refill shelves when it's quiet
    if (tag === 'buy' && t > 6 && !d.queue.length && sim.st.autoRestock !== false && sim.st.objects.some((q) => OBJ_BY_ID[q.type].sells && onShelf(q) < OBJ_BY_ID[q.type].sells!.slots * 0.55)) { d.staff = -1; break; }
    if (serving) ai.staff!.experience += sim.dt * 0.02;
  }
  a.look = null;
}

export function randomFloorPoint(sim: Sim): { x: number; z: number } | null {
  for (let k = 0; k < 30; k++) {
    const x = sim.rng.range(0, sim.st.lot.w), z = sim.rng.range(0, sim.st.lot.h);
    if (!sim.nav.walkableW(x, z) || !elbowRoom(sim, x, z, 0.6) || sim.events.some((e) => e.stage?.some((q) => q && Math.hypot(q.x - x, q.z - z) < 2))) continue; // not among the band
    const zn = zoneAt(sim.st, x, z);
    if (zn !== 'none' && zn !== 'lobby' && zn !== 'reception' && zn !== 'spectator' && zn !== 'social') continue;
    if (sim.st.lot.owned[Math.floor(z / sim.st.lot.plotSize) * Math.floor(sim.st.lot.w / sim.st.lot.plotSize) + Math.floor(x / sim.st.lot.plotSize)]) return { x, z };
  }
  return null;
}

function* setterWork(sim: Sim, a: Agent): G {
  const ai = a.ai as AgentAI;
  const s = ai.staff!;
  const st = sim.st;
  // claim a wall from the queue
  const wid = st.setterQueue.find((id) => !sim.agents.some((b) => b !== a && (b.ai as any).settingWall === id));
  const w = wid !== undefined ? sim.wall(wid) : undefined;
  if (!w) {
    if (wid !== undefined) st.setterQueue.splice(st.setterQueue.indexOf(wid), 1);
    // idle: tidy holds or watch routes being climbed for feedback
    const rack = sim.findSpot('holds', a);
    if (rack && sim.rng.chance(0.5)) { yield* useSpot(sim, a, rack.o, rack.i, 'browse', 10, { task: 'Sorting holds' }); return; }
    const walls = st.walls.filter((w) => !sim.heldForEvent(w.id));
    if (walls.length) {
      const ww = walls[sim.rng.int(0, walls.length - 1)];
      const f = wallFrame(ww);
      const pt = alongWall(sim, a, ww, 0.4);
      if (yield* walkTo(sim, a, pt.x, pt.z, 40)) {
        faceTo(a, wallBase(f, ww.width / 2).x, wallBase(f, ww.width / 2).z);
        yield* act(sim, a, 'inspect', 8, { task: 'Checking routes for feedback', look: () => wallPoint(f, ww.width / 2, 2.4) });
      }
    }
    return;
  }
  (ai as any).settingWall = w.id; w.resetPaid = undefined;
  const lanes = wallLanes(w).length;
  const speed = (0.6 + s.speed * 0.5 + s.level * 0.06) * (sim.has('r_settools') ? 1.35 : 1) * (sim.hasService('holds') ? 1.15 : 0.9) * (s.traits.includes('hardworking') ? 1.15 : 1) * drive(sim, s);
  const dur = (lanes * 34) / speed;
  w.closedUntil = sim.absMinute() + dur * 1.15 + 30;
  sim.notify('info', 'Route setting', `${s.name} is resetting ${WALL_BY_ID[w.type].name}. It's closed while routes are stripped and set.`, { x: w.x, z: w.z });
  const f = wallFrame(w);
  ai.task = `Resetting ${WALL_BY_ID[w.type].name}`;
  a.carry = 'drill';
  let t = 0;
  let lane = 0;
  while (t < dur && !ai.leaving) {
    const u = (lane + 0.5) * (w.width / lanes);
    const pt = wallBase(f, u, new V3(), Math.max(0.75, standOff(f, u) + 0.15));
    yield* walkTo(sim, a, pt.x, pt.z, 30);
    faceTo(a, wallBase(f, u, new V3(), 0).x, wallBase(f, u, new V3(), 0).z);
    const seg = dur / lanes;
    const t0 = sim.time;
    while (sim.time - t0 < seg) {
      setAnim(a, 'setting');
      a.look = wallPoint(f, u + Math.sin(sim.time * 0.7) * 0.4, 1.8 + Math.sin(sim.time * 0.4) * 0.8);
      yield;
    }
    t += sim.time - t0;
    lane = (lane + 1) % lanes;
  }
  a.look = null; a.carry = 'none';
  if (t >= dur * 0.95) {
    setWall(st, w, s, sim.rng, st.day);
    st.stats.routesSet += w.routes.length;
    sim.count('routesSet', w.routes.length);
    s.experience += lanes * 6;
    w.closedUntil = undefined;
    sim.routeVersion++;
    const qi = st.setterQueue.indexOf(w.id); if (qi >= 0) st.setterQueue.splice(qi, 1);
    sim.notify('good', 'Fresh routes!', `${s.name} set ${w.routes.length} new routes on the ${WALL_BY_ID[w.type].name}.`, { x: w.x, z: w.z });
    sim.sound('drill', w.x, w.z);
  }
  (ai as any).settingWall = undefined;
}

// staff skip objects they couldn't walk to for a while, instead of retrying forever
const unreachableUntil = new WeakMap<PlacedObject, number>();
function unreachable(sim: Sim, o: PlacedObject) { return (unreachableUntil.get(o) ?? -1) > sim.time; }
function markUnreachable(sim: Sim, o: PlacedObject) {
  const first = !unreachableUntil.has(o);
  unreachableUntil.set(o, sim.time + 900);
  if (first) sim.notify('warn', `Staff can't reach the ${OBJ_BY_ID[o.type].name}`, 'Something is blocking its access side, so it can\'t be cleaned or repaired. Move it or clear the way.', objCenterXZ(o));
}
function objCenterXZ(o: PlacedObject) { const w = spotWorld(o, 0); return { x: w.x, z: w.z }; }

function* cleanerWork(sim: Sim, a: Agent): G {
  const ai = a.ai as AgentAI;
  const s = ai.staff!;
  const st = sim.st;
  a.tending = undefined; let worst: PlacedObject | null = null;
  for (const o of st.objects) if (OBJ_BY_ID[o.type].spots.length && !unreachable(sim, o) && (!worst || o.dirt > worst.dirt) && !sim.agents.some((b) => b !== a && b.tending === o.id)) worst = o;
  const eff = handSkill(s.skill) * (s.traits.includes('meticulous') ? 1.2 : 1) * drive(sim, s);
  if (worst && worst.dirt > 0.22 && worst.dirt > st.floorDirt) {
    ai.task = `Cleaning ${OBJ_BY_ID[worst.type].name}`; a.tending = worst.id;
    const i = yield* attend(sim, a, worst);
    if (i >= 0) {
      // surfaces are wiped down by hand; the mop is only for floors
      yield* act(sim, a, 'clean', 7 / eff, { carry: 'none', variant: 1 });
      worst.dirt = clamp(worst.dirt - 0.7 * eff, 0, 1);
      s.experience += 2; sim.release(sim.spotKey(worst, i), a.id);
    } else yield* act(sim, a, 'idle', 1);
    a.tending = undefined;
    return;
  }
  if (st.floorDirt > 0.08) {
    const pt = randomFloorPoint(sim);
    if (pt) {
      ai.task = 'Mopping the floor';
      if (yield* walkTo(sim, a, pt.x, pt.z, 50)) {
        // mop in overlapping passes, stepping backwards between them
        a.carry = 'mop';
        for (let pass = 0; pass < 3; pass++) {
          yield* act(sim, a, 'clean', 2.6, { carry: 'mop', variant: 0 });
          const bx = a.x - Math.sin(a.yaw) * 0.6, bz = a.z - Math.cos(a.yaw) * 0.6;
          if (!sim.nav.walkableW(bx, bz)) break;
          const yaw = a.yaw;
          yield* walkTo(sim, a, bx, bz, 8);
          a.yaw = yaw;
        }
        st.floorDirt = clamp(st.floorDirt - 0.045 * eff, 0, 1);
        s.experience += 1.5;
      }
      return;
    }
  }
  ai.task = 'Tidying up';
  const pt = randomFloorPoint(sim);
  if (pt) yield* walkTo(sim, a, pt.x, pt.z, 40);
  yield* act(sim, a, 'idle', 6);
}

function* maintenanceWork(sim: Sim, a: Agent): G {
  const ai = a.ai as AgentAI;
  const s = ai.staff!;
  const st = sim.st;
  const eff = handSkill(s.skill) * (s.traits.includes('meticulous') ? 1.2 : 1) * drive(sim, s);
  // decor with no use-spot (plants, murals) is fixed in place without a visit
  for (const o of st.objects) if (!OBJ_BY_ID[o.type].spots.length && (o.broken || o.condition < 0.7)) { o.broken = false; o.condition = 1; }
  const broken = st.objects.find((o) => o.broken && !unreachable(sim, o)) ?? st.objects.filter((o) => o.condition < 0.7 && !unreachable(sim, o)).sort((x, y) => x.condition - y.condition)[0];
  const wallDue = st.walls.filter((w) => w.safety < 0.85 || st.day - w.lastInspectDay >= 7 || w.condition < 0.7).sort((x, y) => x.safety - y.safety)[0];
  if (wallDue && (!broken || wallDue.safety < 0.75)) {
    const f = wallFrame(wallDue);
    const pt = wallBase(f, wallDue.width / 2, new V3(), 0.8);
    ai.task = `Inspecting ${WALL_BY_ID[wallDue.type].name}`;
    if (yield* walkTo(sim, a, pt.x, pt.z, 60)) {
      faceTo(a, wallBase(f, wallDue.width / 2, new V3(), 0).x, wallBase(f, wallDue.width / 2, new V3(), 0).z);
      yield* act(sim, a, 'inspect', 12 / eff, { carry: 'clipboard', look: () => wallPoint(f, wallDue.width / 2, 3) });
      wallDue.safety = clamp(wallDue.safety + 0.5 * eff, 0, 1);
      wallDue.condition = clamp(wallDue.condition + 0.12 * eff, 0, 1);
      wallDue.lastInspectDay = st.day;
      s.experience += 3;
    }
    return;
  }
  if (broken) {
    ai.task = `Repairing ${OBJ_BY_ID[broken.type].name}`; a.tending = broken.id;
    const i = yield* attend(sim, a, broken);
    if (i >= 0) {
      yield* act(sim, a, 'setting', 12 / eff, { carry: 'drill' });
      broken.broken = false;
      broken.condition = clamp(broken.condition + 0.45 * eff, 0, 1);
      s.experience += 3; sim.release(sim.spotKey(broken, i), a.id);
    } else yield* act(sim, a, 'idle', 1);
    a.tending = undefined;
    return;
  }
  ai.task = 'Routine checks';
  const pt = randomFloorPoint(sim);
  if (pt) yield* walkTo(sim, a, pt.x, pt.z, 40);
  yield* act(sim, a, 'inspect', 6, { carry: 'clipboard' });
}

function* instructorWork(sim: Sim, a: Agent): G {
  const ai = a.ai as AgentAI;
  const cl = sim.classes.find((c) => c.instructor === a.id && c.phase !== 'done');
  if (cl) { yield* runClass(sim, a, cl); return; }
  // supervise: find a beginner and give some tips
  const beginner = sim.agents.find((b) => b.kind === 'customer' && (b.ai as AgentAI).person && (b.ai as AgentAI).person!.ability < 2 && !b.climb && (b.ai as any).interruptible);
  if (beginner && sim.rng.chance(0.6)) {
    ai.task = 'Giving tips to a beginner';
    // stand to one side of them, where there's room
    const by = Array.from({ length: 10 }, (_, k) => ({ x: beginner.x + Math.cos(k * 0.628) * 1.05, z: beginner.z + Math.sin(k * 0.628) * 1.05 }))
      .filter((q) => sim.nav.walkableW(q.x, q.z) && elbowRoom(sim, q.x, q.z, 0.6) && !sim.nav.cuts(q.x, q.z, beginner.x, beginner.z) && roomAt(sim, a, q.x, q.z, 0.75)).sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[0];
    if (by && (yield* walkTo(sim, a, by.x, by.z, 30)) && Math.hypot(beginner.x - a.x, beginner.z - a.z) < 1.7) {
      faceTo(a, beginner.x, beginner.z);
      yield* act(sim, a, 'instruct', 8, { look: () => ({ x: beginner.x, y: beginner.y + 1.5, z: beginner.z }) });
      const bv = (beginner.ai as AgentAI).visit;
      if (bv) { bv.sat.staff = (bv.sat.staff ?? 0) + 0.03; thought(beginner, bv, 'An instructor gave me some great tips!'); }
      const bp = (beginner.ai as AgentAI).person; if (bp) bp.ability = clamp(bp.ability + 0.05, 0, bp.potential);
      ai.staff!.experience += 2;
    }
    return;
  }
  ai.task = 'Supervising the floor';
  const ws = sim.st.walls;
  if (ws.length) {
    const w = ws[sim.rng.int(0, ws.length - 1)];
    const f = wallFrame(w);
    const pt = wallBase(f, sim.rng.range(0.5, w.width - 0.5), new V3(), f.pl.d - f.baseZ + 0.5);
    if (yield* walkTo(sim, a, pt.x, pt.z, 40)) {
      faceTo(a, wallBase(f, w.width / 2).x, wallBase(f, w.width / 2).z);
      yield* act(sim, a, 'idle', 8, { look: () => wallPoint(f, w.width / 2, 2) });
    }
  } else yield* act(sim, a, 'idle', 6);
}

function* managerWork(sim: Sim, a: Agent): G {
  const ai = a.ai as AgentAI;
  if (sim.rng.chance(0.4)) {
    const d = sim.findSpot('admin', a, ['sit']);
    if (d) { yield* useSpot(sim, a, d.o, d.i, 'desk', 25, { task: 'Doing admin' }); return; }
  }
  ai.task = 'Walking the floor';
  const pt = randomFloorPoint(sim);
  if (pt) yield* walkTo(sim, a, pt.x, pt.z, 40);
  yield* act(sim, a, 'inspect', 6, { carry: 'clipboard' });
}

export type { Gen };
