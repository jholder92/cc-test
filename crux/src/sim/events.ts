// Events as shows. A director coroutine moves each event through its phases (doors,
// welcome, demo, qualifying, final, podium ...) while guests, competitors and the
// crowd run behaviours that react to the current phase.
import { BRAND_BY_ID } from '../content/brands';
import { sponsoredBy } from './sponsors';
import { post } from './town';
import { standBase } from '../climbing/clearance';
import type { Agent } from './agentTypes';
import type { Sim, AgentAI, Visit, Gen } from './sim';
import type { ClimbWall, EventBooking, Person } from './types';
import { DAY_CLOSE } from './types';
import { OBJ_BY_ID } from '../content/objects';
import { WALL_BY_ID } from '../content/walls';
import { EVENT_BY_ID, GUESTS, type EventDef, type GuestDef } from '../content/progression';
import { makePerson } from './create';
import { entrancePoints, isOwned, objWorldRect, spotWorld, wallWorldRect } from './layout';
import { solidsOf } from '../climbing/elbowRoom';
import { wallBase, wallFrame, wallLocalToWorld, wallPoint } from '../climbing/wallFrame';
import { GATE_CLEAR } from '../climbing/belayGate';
import { routeFreshness, routeU, stripOf, type Route } from '../climbing/routes';
import { activeMembers } from './progress';
import { V3, clamp } from '../util/math';
import { act, chooseRoute, climbRoute, elbowRoom, faceTo, gymCapacity, joinMembership, leave, marketPotential, rest, roomAt, setAnim, stays, wait, waitUntil, walkTo, warmUp, type G } from './behaviours';
import { filmGuest } from './visitors';
import { mingle, pizza, LAUGH, LISTEN, SPEAK } from './social';
import { shop } from './shop';
import { newVisit } from './daily';
import { ACT_BY_ID, gigTempo, POP_ACTS, type Part, type PopAct } from '../content/acts';

export interface Venue { wallId: number; x: number; z: number; nx: number; nz: number; w: number; /** set further out from the wall, with a band behind */ deep?: boolean }
export interface StageSpot { part: Part; x: number; z: number; y: number }
export interface EventRT {
  bookingId: number; type: string; name: string; format: 'guest' | 'comp' | 'speed' | 'pop' | 'party';
  startMin: number; endMin: number;
  competitors: number[]; spectators: number[]; scores: Map<number, number>;
  phase: string; label: string; until: number;
  venue: Venue | null;
  guest: number; guestId?: string;
  finalists: number[]; podium: { id: number; name: string }[];
  /** who everyone should be looking at */
  star: number;
  now: string;
  cheerUntil: number; laughUntil: number;
  /** bumped for each confetti burst */
  confetti: number;
  photo: number;                 // agent having their picture taken
  /** a live act: who, where each of them plays, and whether a song is on right now */
  act?: string; stage?: StageSpot[]; song?: string; playing?: boolean;
  /** walls that come down among the band or the crowd: closed for the show. lastCall: anybody still up there should come down */
  nearStage?: number[]; lastCall?: boolean;
  revenue: number; attendance: number;
  gen: Gen | null; done: boolean;
  seats: { x: number; z: number }[];
  /** floor walked round while the stage is up, with what it cost to cross before */
  kept?: { version: number; cells: [number, number][] };
}

export function stepEvent(sim: Sim, e: EventRT, _dt: number) {
  if (!e.gen) return;
  let r: IteratorResult<void>;
  try { r = e.gen.next(); } catch (err) { console.error('event director error', err); r = { done: true, value: undefined }; }
  if (r.done || sim.st.minute > Math.min(e.endMin + 70, DAY_CLOSE + 4)) { e.gen = null; finishEvent(sim, e); }
}

// ------------------------------------------------------------------ venue
/** Furniture nobody can see over. */
const TALL = new Set(['lockers', 'shower', 'toilet', 'vending', 'bookshelf', 'tree', 'shop_shelf', 'shop_harness', 'shop_clothes', 'pizza_counter', 'fingerboard', 'recovery', 'sauna', 'softplay', 'old_boulder', 'slide', 'rope_store', 'reef', 'arcade', 'spa_change', 'taproom']);
/** Could somebody standing at one place see somebody standing at the other? Not through a climbing wall, a room wall or a bank of lockers. */
export function sightline(sim: Sim) {
  const st = sim.st, solid = solidsOf(st, -1, (x, z) => isOwned(st, x, z)), tall = st.objects.filter((o) => TALL.has(o.type)).map((o) => objWorldRect(o, OBJ_BY_ID[o.type]));
  return (ax: number, az: number, bx: number, bz: number) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.12));
    for (let i = 1; i < n; i++) {
      const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n;
      if (solid(x, 1.5, z) || tall.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)) return false;
    }
    return true;
  };
}
type Sees = ReturnType<typeof sightline>;

/** Where everybody in the band goes: the singer at the front, players either side, drums behind if there's floor for them. */
export function bandSpots(sim: Sim, v: Venue, parts: Part[]): StageSpot[] {
  const out: StageSpot[] = [], at = (a: number, o: number) => ({ x: v.x + v.nz * a + v.nx * o, z: v.z - v.nx * a + v.nz * o });
  const TRY: Record<'side' | 'drums', [number, number][]> = {
    side: [[-1.55, -0.45], [1.55, -0.45], [-1.5, 0.05], [1.5, 0.05], [-1.2, -1], [1.2, -1], [-2.3, -0.2], [2.3, -0.2], [-1.15, 0.2], [1.15, 0.2], [0, -1.2]],
    drums: [[0, -2.1], [0, -1.8], [0.5, -1.9], [-0.5, -1.9], [2.6, -0.9], [-2.6, -0.9], [2.6, -0.2], [-2.6, -0.2], [3, 0.3], [-3, 0.3]],
  };
  const gate = overGate(sim), seats = sim.st.objects.filter((o) => Math.hypot(o.x - v.x, o.z - v.z) < 9).flatMap((o) => OBJ_BY_ID[o.type].spots.map((_, i) => spotWorld(o, i)));
  // clear of the auto belays if possible, and on the mats only if there's nowhere else
  for (const [flat, open] of [[true, true], [true, false], [false, false]]) parts.forEach((part, i) => {
    if (out[i]) return;
    const drums = part === 'drums', list = i === 0 ? [[0, 0]] as [number, number][] : TRY[drums ? 'drums' : 'side'], gap = drums ? 1.25 : 1.05, need = drums ? 0.8 : 0.42;
    for (const [a, o] of list) {
      const q = at(a, o), h = sim.nav.heightAt(q.x, q.z);
      if ((flat && h > 0.05) || (open && i > 0 && gate(q.x, q.z)) || (i > 0 && seats.some((s) => Math.hypot(s.x - q.x, s.z - q.z) < need + 0.45)) || !isOwned(sim.st, q.x, q.z) || (i > 0 && (!sim.nav.walkableW(q.x, q.z) || !elbowRoom(sim, q.x, q.z, need)))) continue;
      if (out.some((b) => b && Math.hypot(b.x - q.x, b.z - q.z) < (b.part === 'drums' ? 1.25 : gap))) continue;
      out[i] = { part, ...q, y: h }; return;
    }
  });
  return out.map((s, i) => s && { ...s, part: parts[i] });
}
/** Is this spot where an auto belay's gate folds down, or where somebody on the wall would land? */
function overGate(sim: Sim) {
  const L = sim.st.walls.filter((w) => WALL_BY_ID[w.type].discipline === 'autobelay').map((w) => ({ f: wallFrame(w), w: w.width }));
  return (x: number, z: number) => L.some(({ f, w }) => { const a = wallLocalToWorld(f, 0, 0, 0), b = wallLocalToWorld(f, 1, 0, 0), n = wallLocalToWorld(f, 0, 0, 1), u = (x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z), o = (x - a.x) * (n.x - a.x) + (z - a.z) * (n.z - a.z); return u > -0.3 && u < w + 0.3 && o > -0.3 && o < GATE_CLEAR + 0.35; });
}
/** Every wall whose climbers would come down among the band or the people watching. */
function wallsNear(sim: Sim, e: EventRT) {
  const v = e.venue!, pts = [...(e.stage ?? []).filter(Boolean).map((q) => ({ x: q.x, z: q.z, r: 1.7 })), { x: v.x, z: v.z, r: 2.2 }, ...e.seats.map((q) => ({ x: q.x, z: q.z, r: 0.9 }))];
  return sim.st.walls.filter((w) => { const r = wallWorldRect(w); return w.id === v.wallId || pts.some((p) => Math.hypot(Math.max(r.x0 - p.x, 0, p.x - r.x1), Math.max(r.z0 - p.z, 0, p.z - r.z1)) < p.r); }).map((w) => w.id);
}
const BAND: Part[] = ['sing', 'guitar', 'bass', 'drums'];
/** Playing the drums means sitting behind them. */
const drumSeat = (v: Venue, s: StageSpot) => ({ x: s.x - v.nx * 0.72, z: s.z - v.nz * 0.72 });

/** Lights, speakers and flags either side of the stage, pulled in where something is in the way. */
export function stageKit(sim: Sim, v: Venue) {
  const band = v.deep ? bandSpots(sim, v, BAND).filter(Boolean) : [];
  const half = v.w / 2 + 0.7, clear = (x: number, z: number) => !band.some((q) => Math.hypot(q.x - x, q.z - z) < (q.part === 'drums' ? 1.5 : 1)) && sim.nav.walkableW(x, z) && sim.nav.heightAt(x, z) < 0.1 && isOwned(sim.st, x, z) && elbowRoom(sim, x, z, 0.4);
  const fit = (a: number, out: number) => {
    for (let k = 0; k < 14; k++) { const b = a * 0.93 ** k, x = v.x + v.nz * b + v.nx * out, z = v.z - v.nx * b + v.nz * out; if (Math.abs(b) > 1.2 && clear(x, z)) return { x, z }; }
    return null;
  };
  return [-1, 1].map((s) => ({ s, light: fit(s * half, 0.1), speaker: fit(s * (half - 0.75), 0.25), flag: fit(s * (half + 0.9), 1.1) }));
}

/** Standing room with a clear view: arcs of the floor around the stage point, nearest first. */
export function standingRoom(sim: Sim, v: Venue, n: number, sees: Sees = sightline(sim)) {
  const out: { x: number; z: number }[] = [], yaw = Math.atan2(v.nx, v.nz);
  const kit = stageKit(sim, v).flatMap((k) => [k.light, k.speaker, k.flag]).filter((q) => q !== null);
  const band = v.deep ? bandSpots(sim, v, BAND).filter(Boolean) : [];
  for (let row = 0; row < 11 && out.length < n; row++) {
    const r = 2.5 + row * 0.85, m = Math.floor((r * 2.5) / 0.78);
    for (let i = 0; i < m && out.length < n; i++) {
      const k = (i % 2 ? 1 : -1) * Math.ceil(i / 2), a = yaw + (k * 0.78 + (row % 2) * 0.39) / r;
      const x = v.x + Math.sin(a) * r, z = v.z + Math.cos(a) * r;
      if (!isOwned(sim.st, x, z) || !sim.nav.walkableW(x, z) || sim.nav.heightAt(x, z) > 0.1 || !elbowRoom(sim, x, z, 0.55)) continue;
      if (!sim.nav.walkableW(x + 0.3, z) || !sim.nav.walkableW(x - 0.3, z)) continue;
      if (band.some((q) => Math.hypot(q.x - x, q.z - z) < 1.35)) continue;
      if (kit.some((q) => Math.hypot(q.x - x, q.z - z) < 0.6) || !sees(x, z, v.x, v.z)) continue;
      // people shuffle about, so half a pace either way has to be fine too
      const c = Math.cos(a) * 0.45, d = Math.sin(a) * 0.45; if (!sees(x + c, z - d, v.x, v.z) || !sees(x - c, z + d, v.x, v.z)) continue;
      out.push({ x, z });
    }
  }
  return out;
}

/** People walk round the stage and its lights rather than through them. */
export function keepStageClear(sim: Sim, e: EventRT) {
  const v = e.venue, nav = sim.nav; if (!v || e.format === 'party') return;
  e.kept = { version: nav.version, cells: [] };
  for (const [q, r] of [[{ x: v.x + v.nx * 0.3, z: v.z + v.nz * 0.3 }, 1.1], ...(e.stage ?? []).filter(Boolean).map((k) => [k, k.part === 'drums' ? 1.15 : 0.7]), ...stageKit(sim, v).flatMap((k) => [k.light, k.speaker, k.flag]).filter((k) => k !== null).map((k) => [k, 0.45])] as [{ x: number; z: number }, number][])
    for (let z = Math.floor((q.z - r) * 2); z <= (q.z + r) * 2; z++) for (let x = Math.floor((q.x - r) * 2); x <= (q.x + r) * 2; x++)
      if (nav.inside(x, z) && Math.hypot(x / 2 + 0.25 - q.x, z / 2 + 0.25 - q.z) < r + 0.1) { const i = z * nav.w + x; e.kept.cells.push([i, nav.cost[i]]); nav.cost[i] = Math.max(nav.cost[i], e.act ? 30 : 4); }
}

const CROWD_MAX = 58;
export interface VenueChoice { wall: ClimbWall; venue: Venue; room: number; score: number; /** the right kind of climbing for it */ fits: boolean }
/** Every wall an event could use, best first: the right kind of climbing for whoever is coming, and floor in front for people to watch from. */
export function venueChoices(sim: Sim, type: string): VenueChoice[] {
  const def = EVENT_BY_ID[type], guest = def.guest ? GUESTS[def.guest] : undefined, sees = sightline(sim), gate = overGate(sim), want = Math.min(CROWD_MAX, def.attendance);
  const suits = (w: ClimbWall) => {
    const d = WALL_BY_ID[w.type], disc = d.discipline;
    let s = w.width * 0.2 + d.appeal;
    if (def.format === 'speed') s += d.speed ? 140 : disc === 'autobelay' ? 100 : 0;
    else if (def.id.startsWith('lead')) s += disc === 'lead' ? 100 : 0;
    else if (def.id.startsWith('bloc')) s += disc === 'boulder' ? 100 : 0;
    else if (def.format === 'pop') s += (disc === 'boulder' ? 12 : 0) + wallFrame(w).height * 0.3; // a good backdrop; it's the floor that counts
    else if (guest?.style === 'power') s += disc === 'boulder' ? 50 : disc === 'training' ? 5 : 0;
    else if (guest) s += (disc === 'lead' ? 40 : disc === 'toprope' ? 25 : disc === 'autobelay' ? 18 : 0) + wallFrame(w).height * 0.6;
    if (def.id.startsWith('drop')) s += d.landing ? 200 : 0;
    else if (d.landing) s -= 40; // nobody can stand in front of a swimming pool
    if (d.room || disc === 'kids') s -= 60;
    if (d.comp) s += 8;
    return s;
  };
  const fits = (w: ClimbWall) => {
    const d = WALL_BY_ID[w.type], disc = d.discipline;
    if (def.format === 'speed') return !!d.speed || disc === 'autobelay';
    if (def.id.startsWith('drop')) return !!d.landing;
    if (d.landing || d.room || disc === 'kids') return false;
    return def.id.startsWith('lead') ? disc === 'lead' : def.id.startsWith('bloc') ? disc === 'boulder' : guest?.style === 'power' ? disc === 'boulder' || disc === 'training' : true;
  };
  return sim.st.walls.filter((q) => q.routes.some((r) => !r.broken) && sim.wallOpen(q)).map((w) => {
    const f = wallFrame(w), base = suits(w); let best: VenueChoice | null = null;
    // usually the middle of the wall, or towards one end if that's where the floor is
    const pop = def.format === 'pop';
    for (const k of w.width > 5 ? [0.5, 0.35, 0.65, 0.22, 0.78] : [0.5]) for (const out of pop ? [3.1, 2.2, 0.9] : [0.9]) {
      const u = w.width * k, p = wallBase(f, u, new V3(), f.pl.d - f.baseZ + out), q = wallBase(f, u, new V3(), 0), l = Math.hypot(p.x - q.x, p.z - q.z) || 1;
      const venue: Venue = { wallId: w.id, x: p.x, z: p.z, nx: (p.x - q.x) / l, nz: (p.z - q.z) / l, w: pop ? Math.max(5, 2 * Math.min(u, w.width - u)) : 2 * Math.min(u, w.width - u), ...(pop ? { deep: true } : {}) };
      const ok = isOwned(sim.st, p.x, p.z) && sim.nav.walkableW(p.x, p.z) && elbowRoom(sim, p.x, p.z, 0.5), room = ok ? standingRoom(sim, venue, want, sees).length : 0;
      const score = base + 70 * Math.min(1, room / want) - (room < 12 ? 60 : 0) - Math.abs(k - 0.5) * 12 + (pop && ok ? bandSpots(sim, venue, BAND).filter((b) => b && b.y < 0.05 && !gate(b.x, b.z)).length * 14 : 0);
      if (!best || score > best.score) best = { wall: w, venue, room, score, fits: fits(w) };
      if (k === 0.5 && room >= want && !pop) break;
    }
    return best!;
  }).sort((a, b) => b.score - a.score);
}

// ------------------------------------------------------------------ launch
export function launchEvent(sim: Sim, id: number) {
  const st = sim.st;
  const ev = st.events.find((x) => x.id === id)!;
  const def = EVENT_BY_ID[ev.type];
  ev.status = 'running';
  const guest = def.guest ? GUESTS[def.guest] : undefined, act = def.format === 'pop' ? whoTurnsUp(sim, ev.act) : undefined;
  const startMin = Math.max(st.minute, ev.hour * 60);
  const choices = venueChoices(sim, ev.type), pick = choices.find((c) => c.wall.id === ev.wallId) ?? choices[0];
  const e: EventRT = {
    bookingId: id, type: ev.type, name: act ? act.name : def.name, act: act?.id, format: def.format ?? 'party', startMin, endMin: startMin + def.duration, competitors: [], spectators: [], scores: new Map(),
    phase: 'doors', label: 'Doors open', until: startMin, venue: pick?.venue ?? null, guest: -1, guestId: def.guest, finalists: [], podium: [], star: -1, now: '',
    cheerUntil: 0, laughUntil: 0, confetti: 0, photo: -1, revenue: 0, attendance: 0, gen: null, done: false, seats: [],
  };
  if (act && e.venue) e.stage = bandSpots(sim, e.venue, act.players.map((q) => q.part));
  const att = Math.round(def.attendance * clamp(0.45 + st.reputation * 0.15, 0.3, 1.2) * sim.rng.range(0.85, 1.1));
  // the people we can see; the rest are in the queue, on the stream or at the bar
  const room = Math.max(8, 172 - sim.agents.length);
  let visible = Math.min(room, e.format === 'party' ? Math.min(40, att) : Math.min(CROWD_MAX, att));
  e.attendance = att;
  e.revenue = att * def.ticket + (ev.type === 'corporate' ? 2800 : 0);
  sim.income('Events', e.revenue);
  let tight = '';
  if (e.venue && e.format !== 'party') {
    e.seats = standingRoom(sim, e.venue, visible).map((q) => ({ x: q.x + sim.rng.range(-0.1, 0.1), z: q.z + sim.rng.range(-0.1, 0.1) }));
    // nobody is let in to stand behind a wall: if the floor is full, the rest watch on the big screen at the pub
    if (e.seats.length < visible * 0.65) tight = ` There’s only room for ${e.seats.length} to watch at the ${WALL_BY_ID[pick.wall.type].name}, so a bit more clear floor in front of it would help next time.`;
    visible = Math.max(Math.min(8, visible), Math.min(visible, e.seats.length));
  }
  if (act && e.venue) e.nearStage = wallsNear(sim, e);
  e.gen = e.format === 'guest' ? guestNight(sim, e, guest!, visible) : e.format === 'comp' ? competition(sim, e, def, visible) : e.format === 'speed' ? speedNight(sim, e, visible) : act ? popNight(sim, e, act, visible) : party(sim, e, visible);
  sim.events.push(e); keepStageClear(sim, e);
  sim.notify('good', `${def.name} is about to start`, `${att} people have tickets. Doors are open!${tight}`, e.venue ? { x: e.venue.x, z: e.venue.z } : undefined);
  void (ev as EventBooking);
}

function setPhase(sim: Sim, e: EventRT, phase: string, label: string, mins: number) {
  e.phase = phase; e.label = label; e.until = sim.st.minute + mins; e.now = '';
}
const phaseOver = (sim: Sim, e: EventRT) => sim.st.minute >= e.until;

function spawn(sim: Sim, e: EventRT, kind: Person['kind'], ability: number | null, life: (a: Agent) => Gen, keep = true) {
  const st = sim.st;
  const p = makePerson(st, sim.rng, kind, { groupId: -e.bookingId });
  if (ability !== null) { p.ability = clamp(ability, 1, 16.5); p.potential = Math.max(p.potential, p.ability); }
  p.belayCert = true;
  if (p.ability > 4) p.canLead = true;
  if (keep) st.people.push(p);
  sim.persons.set(p.id, p);
  const v = newVisit(sim, p, st.minute, { event: e.type, budget: 400, paid: true });
  v.hunger = sim.rng.range(0.3, 0.8); v.energy = 1;
  const a = sim.spawnCustomer(p, v);
  a.ai.gen = life(a);
  return a;
}

/** Let the crowd in a few at a time. */
function* fillCrowd(sim: Sim, e: EventRT, n: number): G {
  for (let i = 0; i < n && sim.agents.length < 176; i++) {
    const a = spawn(sim, e, sim.rng.chance(0.55) ? 'casual' : 'regular', null, (b) => fanLife(sim, b, e, i));
    e.spectators.push(a.id);
    let t = 0; while (t < 0.55) { yield; t += sim.dt; }
  }
}

// ------------------------------------------------------------------ directors
function* guestNight(sim: Sim, e: EventRT, g: GuestDef, crowd: number): Gen {
  setPhase(sim, e, 'doors', 'Doors open', 40);
  yield* fillCrowd(sim, e, crowd);
  while (!phaseOver(sim, e) && sim.st.minute < e.startMin + 12) yield;
  // ---------- the guest arrives
  const a = spawn(sim, e, 'pro', g.ability, (b) => guestLife(sim, b, e, g), false);
  const p = (a.ai as AgentAI).person!;
  p.name = g.name; p.canLead = true; p.belayCert = true;
  (a.ai as AgentAI).vip = true;
  a.guest = g.id; a.maxSpeed = 1.3; a.chalk = true;
  e.guest = a.id; e.star = a.id;
  setPhase(sim, e, 'welcome', `${g.name} arrives`, 45);
  e.cheerUntil = sim.time + 14;
  filmGuest(sim, e);
  if (g.sponsor) {
    const b = BRAND_BY_ID[g.sponsor], foe = b.sponsor?.rival;
    post(sim, { who: b.name, text: g.sponsor === 'southface' ? `${g.name} is at ${sim.st.gymName} tonight. One of us goes up mountains. The other lies on the sunny side of them.` : `${g.name} is at ${sim.st.gymName} tonight. Please come. Please don’t buy anything.`, tone: 1, likes: 900 });
    if (foe && sponsoredBy(sim.st, foe)) sim.notify('info', `${BRAND_BY_ID[foe].name} have noticed the guest list`, `Their rep has turned up in dark glasses and is standing behind a plant, counting ${b.short} jackets.`);
  }
  yield* waitUntil(sim, () => (a.ai as any).onStage || !sim.byId.has(a.id), 45);
  setPhase(sim, e, 'talk', 'Stories from the wall', 30);
  while (!phaseOver(sim, e)) {
    if (sim.rng.chance(0.006)) e.laughUntil = sim.time + 2.6;
    if (sim.rng.chance(0.004)) e.cheerUntil = sim.time + 2.5;
    yield;
  }
  setPhase(sim, e, 'demo', 'Climbing demo', 110);
  (a.ai as any).demoDone = false;
  yield* waitUntil(sim, () => (a.ai as any).demoDone || !sim.byId.has(a.id), 130);
  e.confetti++; e.cheerUntil = sim.time + 8;
  sim.sound('crowd', e.venue?.x ?? a.x, e.venue?.z ?? a.z);
  yield* wait(sim, 6);
  setPhase(sim, e, 'photos', 'Photos and signing', 60);
  const queue = e.spectators.filter((id) => sim.byId.has(id)).slice(0, 12);
  for (const id of queue) {
    if (phaseOver(sim, e) || !sim.byId.has(a.id)) break;
    if (!sim.byId.has(id)) continue;
    e.photo = id;
    yield* waitUntil(sim, () => e.photo !== id || !sim.byId.has(id), 16);
  }
  e.photo = -1;
  setPhase(sim, e, 'open', 'Climb with the crowd', 40);
  while (!phaseOver(sim, e) && sim.st.minute < DAY_CLOSE - 25) yield;
}

/** Which act the agency sends. Nobody comes back until everybody else has had a turn. */
function whoTurnsUp(sim: Sim, asked?: string): PopAct {
  if (asked && ACT_BY_ID[asked]) return ACT_BY_ID[asked];
  const f = sim.st.flags; let been = f.actsSeen ?? 0, left = POP_ACTS.filter((_, i) => !(been & (1 << i)));
  if (!left.length) { const last = f.lastAct ?? -1; been = 0; left = POP_ACTS.filter((_, i) => i !== last); }
  const act = sim.rng.pick(left), i = POP_ACTS.indexOf(act); f.actsSeen = been | (1 << i); f.lastAct = i;
  return act;
}
/** Doors, four songs with the crowd dancing, then photos. No climbing required. */
function* popNight(sim: Sim, e: EventRT, act: PopAct, crowd: number): Gen {
  setPhase(sim, e, 'doors', 'Doors open', 40);
  sim.notify('good', `Tonight: ${act.name}`, act.arrives);
  post(sim, { who: sim.st.gymName, text: `It’s ${act.name}! Four songs, one gym floor. Trainers are fine.`, tone: 1, likes: 700 });
  yield* fillCrowd(sim, e, crowd);
  while (!phaseOver(sim, e) && sim.st.minute < e.startMin + 12) yield;
  // last climbers down before anybody plugs in
  e.lastCall = true;
  yield* waitUntil(sim, () => !sim.agents.some((a) => a.climb && sim.calledDown(a.climb.wallId)), 45);
  const band: Agent[] = [];
  for (let i = 0; i < act.players.length; i++) {
    const pl = act.players[i], spot = e.stage?.[i]; if (i && !spot) continue; // no floor for them: they mind the van
    const a = spawn(sim, e, 'pro', 2, (b) => bandLife(sim, b, e, act, i), false), p = (a.ai as AgentAI).person!;
    p.name = pl.name; (a.ai as AgentAI).vip = true; a.guest = `act:${act.id}:${i}`; a.maxSpeed = 1.3; a.shoes = 'street'; a.tempo = act.tempo;
    a.carry = pl.axe ? 'guitar' : pl.part === 'drums' ? 'sticks' : 'none';
    if (!i) { e.guest = a.id; e.star = a.id; }
    band.push(a); yield* wait(sim, 1.1);
  }
  const lead = band[0], here = () => sim.byId.has(lead.id);
  setPhase(sim, e, 'welcome', `${act.name} arrive${act.players.length > 3 && act.id === 'squirrels' ? '' : 's'}`, 45);
  e.cheerUntil = sim.time + 14;
  filmGuest(sim, e);
  yield* waitUntil(sim, () => band.every((a) => (a.ai as any).onStage || !sim.byId.has(a.id)), 50);
  yield* wait(sim, 2);
  // ---------- the songs: a pause for breath and a lot of noise between each
  for (let k = 0; k < act.songs.length && here(); k++) {
    e.song = act.songs[k]; setPhase(sim, e, 'songs', `“${e.song}”`, 24); e.now = `♪ ${e.song} (${k + 1} of ${act.songs.length})`; e.playing = true;
    if (!k || k === act.songs.length - 1) e.confetti++;
    while (!phaseOver(sim, e) && here()) yield;
    e.playing = false; e.now = k < act.songs.length - 1 ? 'Getting their breath back' : 'That’s all, thank you!'; e.cheerUntil = sim.time + (k < act.songs.length - 1 ? 4.5 : 9);
    sim.sound('crowd', lead.x, lead.z); yield* wait(sim, k < act.songs.length - 1 ? 5 : 9);
  }
  e.song = undefined; e.confetti++;
  setPhase(sim, e, 'photos', 'Photos and signing', 55);
  for (const id of e.spectators.filter((q) => sim.byId.has(q)).slice(0, 12)) {
    if (phaseOver(sim, e) || !here()) break;
    if (!sim.byId.has(id)) continue;
    e.photo = id; yield* waitUntil(sim, () => e.photo !== id || !sim.byId.has(id), 16);
  }
  e.photo = -1;
  setPhase(sim, e, 'open', 'Hanging about after the show', 30);
  while (!phaseOver(sim, e) && sim.st.minute < DAY_CLOSE - 25) yield;
}
function* bandLife(sim: Sim, a: Agent, e: EventRT, who: PopAct, i: number): Gen {
  const ai = a.ai as AgentAI, v = ai.visit!, pl = who.players[i], n = e.venue!, s = e.stage?.[i] ?? { part: pl.part, x: n.x, z: n.z, y: 0 }, front = Math.atan2(n.nx, n.nz), drums = pl.part === 'drums', kit = a.carry;
  ai.task = 'Making an entrance';
  const spot = drums ? drumSeat(n, s) : s, place = () => { a.x = spot.x; a.z = spot.z; a.yaw = front; if (drums) { a.seatH = 0.52 + s.y; ai.lockY = s.y; } };
  yield* walkTo(sim, a, spot.x, spot.z, 70);
  if (Math.hypot(a.x - spot.x, a.z - spot.z) < 2.5) place();
  a.yaw = front; (ai as any).onStage = true;
  if (!i) { e.cheerUntil = sim.time + 6; yield* act(sim, a, 'wave', 4); if (pl.part === 'sing') a.carry = 'mic'; }
  const look = () => ({ x: n.x + n.nx * 4 + Math.sin(sim.time * 0.5 + i) * 2.5, y: 1.5, z: n.z + n.nz * 4 });
  while ((e.phase === 'welcome' || e.phase === 'songs') && !e.done) {
    a.yaw = front; ai.task = e.song ? `Playing “${e.song}”` : 'On stage'; a.look = null;
    if (e.playing) {
      a.tempo = gigTempo(e);
      if (pl.part === 'sing') { setAnim(a, 'sing'); a.look = look(); }
      else if (pl.part === 'bigsuit') setAnim(a, 'bigsuit');
      else if (pl.part === 'dancer') setAnim(a, 'routine');
      else if (drums) setAnim(a, 'drums');
      else setAnim(a, 'guitar', (pl.part === 'bass' ? 1 : 0) + (pl.part === 'stand' ? 2 : 0));
    } else if (drums) setAnim(a, 'sit', 0);
    else if (e.phase === 'songs') setAnim(a, 'bow');
    else setAnim(a, 'idle');
    yield;
  }
  a.look = null; a.carry = i && kit === 'guitar' ? 'guitar' : 'none'; if (drums) { ai.lockY = null; a.carry = 'none'; }
  ai.task = 'Meeting everyone';
  while (e.phase === 'photos' && !e.done && !ai.leaving) {
    const f = sim.byId.get(e.photo); a.yaw = front;
    if (i) { if ((sim.time + i * 3) % 9 < 5) setAnim(a, 'idle'); else setAnim(a, 'wave'); }
    else if (f && f.anim === 'selfie') setAnim(a, 'selfie', 1);
    else if (f && f.anim === 'highfive') { faceTo(a, f.x, f.z); setAnim(a, 'highfive'); }
    else setAnim(a, 'sign');
    yield;
  }
  a.carry = 'none'; ai.task = 'Having a look round';
  while (!e.done && !ai.leaving) { if (sim.rng.chance(0.5) && sim.hasService('pizza')) { v.hunger = 1; yield* pizza(sim, a, ai.person!, v); } else yield* mingle(sim, a, v); }
  yield* act(sim, a, 'wave', 3);
  const ep = entrancePoints(sim.st);
  yield* walkTo(sim, a, ep.inside.x, ep.inside.z, 60, 1);
  yield* walkTo(sim, a, ep.outside.x, ep.outside.z, 30);
  sim.persons.delete(ai.person!.id);
}

function* competition(sim: Sim, e: EventRT, def: EventDef, visible: number): Gen {
  const lead = def.id.startsWith('lead');
  const nComp = clamp(Math.round(visible * 0.32), 6, 18);
  const level = def.id === 'lead_national' ? 13 : def.id === 'bloc_regional' ? 9 : 6;
  setPhase(sim, e, 'doors', 'Registration and warm-up', 26);
  for (let i = 0; i < nComp; i++) {
    const a = spawn(sim, e, 'regular', sim.rng.gauss(level, 2), (b) => competitorLife(sim, b, e));
    a.chalk = true;
    e.competitors.push(a.id); e.scores.set(a.id, 0);
    if (i % 2) { const q = e.competitors[i - 1]; (a.ai as AgentAI).group = [q]; const b = sim.byId.get(q); if (b) (b.ai as AgentAI).group = [a.id]; }
    yield* wait(sim, 0.5);
  }
  yield* fillCrowd(sim, e, visible - nComp);
  while (!phaseOver(sim, e)) yield;
  setPhase(sim, e, 'qualifying', 'Qualifying', lead ? 74 : 62);
  while (!phaseOver(sim, e)) yield;
  // ---------- final: one at a time, worst qualifier first
  const alive = e.competitors.filter((id) => sim.byId.has(id));
  e.finalists = alive.sort((a, b) => (e.scores.get(b) ?? 0) - (e.scores.get(a) ?? 0)).slice(0, Math.min(lead ? 3 : 4, alive.length)).reverse();
  setPhase(sim, e, 'final', 'The final', (lead ? 65 : 38) * Math.max(1, e.finalists.length) + 15);
  e.cheerUntil = sim.time + 4;
  // whoever is off the wall goes first
  const queue = [...e.finalists], ready = () => queue.findIndex((id) => sim.byId.has(id) && !sim.byId.get(id)!.climb);
  yield* waitUntil(sim, () => ready() >= 0, 45);
  const w = e.venue ? sim.wall(e.venue.wallId) : undefined;
  // wait for the wall to clear, then use a problem nobody is still on
  const free = (r: Route) => !sim.routeUse.has(stripOf(r)) || !sim.byId.has(sim.routeUse.get(stripOf(r))!);
  const ideal = w && finalRoute(w, level + 1.5);
  if (ideal) yield* waitUntil(sim, () => free(ideal), 22);
  const route = w && (finalRoute({ ...w, routes: w.routes.filter(free) }, level + 1.5) ?? ideal);
  const lastCall = Math.min(e.endMin + 70, DAY_CLOSE + 4) - 40;
  const marks: { id: number; m: number }[] = [];
  if (w && route) while (queue.length) {
    yield* waitUntil(sim, () => ready() >= 0, 40);
    const id = queue.splice(Math.max(0, ready()), 1)[0];
    const a = sim.byId.get(id); if (!a) continue;
    const name = (a.ai as AgentAI).person!.name;
    e.star = id; e.now = `${name} on ${route.name}`;
    const run = { done: false, best: 0, n: route.beta.length, topped: false, route };
    (a.ai as any).finalRun = run;
    yield* waitUntil(sim, () => run.done || !sim.byId.has(id) || sim.st.minute > lastCall, lead ? 170 : 110);
    run.done = true;
    marks.push({ id, m: run.topped ? 1000 : Math.round((run.best / run.n) * 900) });
    e.scores.set(id, (e.scores.get(id) ?? 0) * 0.1 + marks[marks.length - 1].m);
    e.cheerUntil = sim.time + (run.topped ? 6 : 3);
    if (run.topped) { e.confetti++; sim.sound('crowd', e.venue!.x, e.venue!.z); }
    yield* wait(sim, 2.5);
    if (sim.st.minute > lastCall) break;
  }
  yield* podium(sim, e, marks.length ? marks.sort((p, q) => q.m - p.m || (e.scores.get(q.id)! - e.scores.get(p.id)!)).map((q) => q.id) : [...e.finalists].reverse());
}

function finalRoute(w: ClimbWall, grade: number): Route | undefined {
  return w.routes.filter((r) => !r.broken).sort((a, b) => Math.abs(a.grade - grade) - Math.abs(b.grade - grade))[0];
}

function* speedNight(sim: Sim, e: EventRT, visible: number): Gen {
  setPhase(sim, e, 'doors', 'Warm-up laps', 26);
  for (let i = 0; i < 8; i++) {
    const a = spawn(sim, e, 'regular', sim.rng.gauss(8, 2), (b) => competitorLife(sim, b, e));
    a.harness = true;
    e.competitors.push(a.id); e.scores.set(a.id, 0);
    yield* wait(sim, 0.5);
  }
  yield* fillCrowd(sim, e, visible - 8);
  while (!phaseOver(sim, e)) yield;
  const w = e.venue && sim.wall(e.venue.wallId);
  if (!w || w.routes.length < 2) return;
  const lanes = [...w.routes].sort((a, b) => a.lane[0] - b.lane[0]).filter((r, i, l) => !i || r.lane[0] !== l[i - 1].lane[0]).slice(0, 2);
  if (lanes.length < 2) return;
  let field = e.competitors.filter((id) => sim.byId.has(id));
  const out: number[] = [];
  const names = ['Quarter-final', 'Semi-final', 'Grand final'];
  let round = field.length > 4 ? 0 : field.length > 2 ? 1 : 2;
  while (field.length > 1 && round < 3) {
    const next: number[] = [];
    for (let i = 0; i + 1 < field.length; i += 2) {
      const pair = [field[i], field[i + 1]].filter((id) => sim.byId.has(id));
      if (pair.length < 2) { next.push(...pair); continue; }
      const nm = pair.map((id) => (sim.byId.get(id)!.ai as AgentAI).person!.name.split(' ')[0]);
      setPhase(sim, e, 'race', names[round], 40);
      e.now = `${nm[0]} v ${nm[1]}`;
      e.finalists = pair;
      const race = { ready: 0, go: false, winner: -1, done: 0 };
      pair.forEach((id, k) => { (sim.byId.get(id)!.ai as any).race = { race, route: lanes[k] }; });
      yield* waitUntil(sim, () => race.ready >= 2, 28);
      yield* wait(sim, 1.8);
      race.go = true; e.star = pair[0];
      sim.sound('horn', e.venue!.x, e.venue!.z);
      e.cheerUntil = sim.time + 9;
      yield* waitUntil(sim, () => race.winner >= 0, 30);
      const win = race.winner >= 0 ? race.winner : pair[sim.rng.int(0, 1)], lose = pair.find((id) => id !== win)!;
      e.scores.set(win, (e.scores.get(win) ?? 0) + 100 * (round + 1));
      e.star = win; e.cheerUntil = sim.time + 4;
      next.push(win); out.unshift(lose);
      yield* waitUntil(sim, () => race.done >= 2, 18);
      for (const id of pair) { const b = sim.byId.get(id); if (b) (b.ai as any).race = undefined; }
    }
    if (field.length % 2) next.push(field[field.length - 1]);
    field = next; round++;
  }
  yield* podium(sim, e, [...field, ...out]);
}

function* podium(sim: Sim, e: EventRT, order: number[]): Gen {
  setPhase(sim, e, 'podium', 'Podium', 30);
  const top = order.filter((id) => sim.byId.has(id)).slice(0, 3);
  e.podium = top.map((id) => ({ id, name: (sim.byId.get(id)!.ai as AgentAI).person!.name }));
  e.star = top[0] ?? -1;
  e.now = e.podium[0] ? `${e.podium[0].name} wins!` : '';
  yield* waitUntil(sim, () => top.every((id) => { const a = sim.byId.get(id); return !a || a.anim === 'podium'; }), 25);
  e.cheerUntil = sim.time + 16;
  for (let i = 0; i < 4; i++) { e.confetti++; if (e.venue) sim.sound('crowd', e.venue.x, e.venue.z); yield* wait(sim, 3.6); }
}

function* party(sim: Sim, e: EventRT, visible: number): Gen {
  setPhase(sim, e, 'open', 'In full swing', Math.max(60, e.endMin - e.startMin - 20));
  for (let i = 0; i < visible && sim.agents.length < 176; i++) {
    const a = spawn(sim, e, 'casual', null, (b) => partyLife(sim, b, e));
    e.spectators.push(a.id);
    yield* wait(sim, 0.8);
  }
  while (!phaseOver(sim, e) && sim.st.minute < DAY_CLOSE - 25) yield;
}

// ------------------------------------------------------------------ people
const CROWD = new Set(['doors', 'welcome', 'talk', 'demo', 'qualifying', 'final', 'race', 'podium', 'photos', 'songs']);

/** Watch the show from a place in the crowd until `over`. Can be pulled away to belay. */
function* watch(sim: Sim, a: Agent, e: EventRT, i: number, over: () => boolean): G {
  const ai = a.ai as AgentAI;
  const v = e.venue;
  const sees = v ? sightline(sim) : null;
  // seats count only if they're close, facing the right way and nothing is in between
  const seat = i % 3 === 0 && v && sees ? sim.findSpot('spectate', a, ['sit'], (o, k) => {
    const w = spotWorld(o, k), dx = v.x - w.x, dz = v.z - w.z, d = Math.hypot(dx, dz);
    return d > 1.5 && d < 13 && dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw) > d * 0.35 && -(dx * v.nx + dz * v.nz) > d * 0.3 && sees(w.x, w.z, v.x, v.z);
  }) : null;
  if (seat) {
    const key = sim.spotKey(seat.o, seat.i);
    if (sim.reserve(key, a.id)) {
      const w = spotWorld(seat.o, seat.i), still = stays(sim, seat.o);
      yield* walkTo(sim, a, w.x + Math.sin(w.yaw) * 0.6, w.z + Math.cos(w.yaw) * 0.6, 40);
      if (still()) { a.x = w.x; a.z = w.z; a.yaw = w.yaw; a.seatH = w.h; ai.lockY = sim.nav.heightAt(w.x, w.z); }
      while (still() && !over() && !ai.leaving) { setAnim(a, e.cheerUntil > sim.time ? 'cheer' : 'sit', e.cheerUntil > sim.time ? undefined : 0); a.look = starPos(sim, e); yield; }
      ai.lockY = null; sim.release(key, a.id); a.look = null;
      if (still()) return; // if the seats have gone, they stand and watch
    }
  }
  // a room wall may have gone up next to somebody's place since the doors opened
  const own = e.seats[i % e.seats.length], fine = (q: { x: number; z: number }) => elbowRoom(sim, q.x, q.z, 0.55) && (!v || !sees || sees(q.x, q.z, v.x, v.z));
  const s = i < e.seats.length && fine(own) ? own : e.seats.find((q) => fine(q) && roomAt(sim, a, q.x, q.z, 0.6));
  if (!s) { yield* mingle(sim, a, ai.visit!); return; } // full up: they have a wander and try again
  // (a long way round can take more than one go, and somewhere they can't get to is no use at all)
  const there = () => Math.hypot(a.x - s.x, a.z - s.z) < 0.6;
  const go = function* (): G { for (let k = 0; k < 2 && !there() && !over(); k++) yield* walkTo(sim, a, s.x, s.z, 45); };
  yield* go();
  if (!there()) { if (!over()) yield* mingle(sim, a, ai.visit!); return; }
  const offs = sim.rng.range(0, 0.7), talker = a.id % 3, keen = a.id % 9 > 0;
  (ai as any).interruptible = true;
  while (!over() && !ai.leaving) {
    if (ai.resumed) { ai.resumed = false; (ai as any).interruptible = false; yield* go(); if (!there()) return; (ai as any).interruptible = true; }
    if (v) faceTo(a, v.x - v.nx, v.z - v.nz);
    const t = sim.time;
    const busy = e.phase === 'doors' || e.phase === 'photos' || (e.phase === 'qualifying' && !e.now);
    if (e.cheerUntil > t + offs) { setAnim(a, 'cheer', 1); a.look = starPos(sim, e); }
    else if (e.playing) { a.tempo = e.act ? gigTempo(e) : undefined; if (keen) setAnim(a, 'dance'); else setAnim(a, 'spectate', a.id % 4); a.look = starPos(sim, e); }
    else if (e.laughUntil > t + offs * 0.4) setAnim(a, 'talk', LAUGH);
    else if (busy) {
      // chat with whoever is standing next to you
      setAnim(a, 'talk', (Math.floor(t / 4) + a.id) % 3 === talker ? SPEAK : LISTEN);
      const n = nearest(sim, a);
      if (n) { faceTo(a, n.x, n.z); a.look = { x: n.x, y: n.y + 1.55, z: n.z }; }
    } else { setAnim(a, 'spectate', a.id % 4); a.look = starPos(sim, e); }
    yield;
  }
  (ai as any).interruptible = false;
  a.look = null; a.tempo = undefined;
}
function nearest(sim: Sim, a: Agent) {
  let b: Agent | null = null, d = 1.6;
  for (const q of sim.agents) { if (q === a || q.climb) continue; const r = Math.hypot(q.x - a.x, q.z - a.z); if (r < d) { d = r; b = q; } }
  return b;
}
function starPos(sim: Sim, e: EventRT) {
  const s = sim.byId.get(e.star);
  if (!s) { const w = e.venue && sim.wall(e.venue.wallId); return w ? wallPoint(wallFrame(w), w.width / 2, 2.4) : null; }
  if (s.climb) {
    const w = sim.wall(s.climb.wallId), r = sim.routeById(s.climb.routeId)?.r;
    if (w && r) { const f = wallFrame(w); return wallPoint(f, routeU(r), s.climb.phase === 'lower' ? s.climb.lowerS : Math.min(f.length, 1.3 + (s.climb.step / r.beta.length) * (f.length - 1.3))); }
  }
  return { x: s.x, y: s.y + 1.5, z: s.z };
}

function* fanLife(sim: Sim, a: Agent, e: EventRT, i: number): Gen {
  const ai = a.ai as AgentAI, v = ai.visit!, p = ai.person!;
  const ep = entrancePoints(sim.st);
  ai.task = `Here for ${e.name}`;
  yield* walkTo(sim, a, ep.inside.x + sim.rng.range(-0.8, 0.8), ep.inside.z, 60, 0.9);
  if (e.phase === 'doors' && sim.rng.chance(0.3) && sim.hasService('pizza')) yield* pizza(sim, a, p, v);
  while (!e.done && !ai.leaving) {
    if (e.photo === a.id) { yield* photo(sim, a, e); continue; }
    if (CROWD.has(e.phase)) {
      // once their picture is taken people drift off to the bar and the shop
      if (e.phase === 'photos' && ((v as any).snapped || i >= 12)) { yield* drift(sim, a, p, v); continue; }
      ai.task = e.phase === 'photos' ? 'Queuing for a photo' : `Watching ${e.name}`;
      yield* watch(sim, a, e, i, () => e.done || !CROWD.has(e.phase) || e.photo === a.id || (e.phase === 'photos' && (!!(v as any).snapped || i >= 12)));
    } else yield* drift(sim, a, p, v);
  }
  if (!ai.leaving && sim.rng.chance(0.35)) yield* drift(sim, a, p, v);
  yield* leave(sim, a, p, v);
}
function* drift(sim: Sim, a: Agent, p: Person, v: Visit): G {
  const k = sim.rng.next();
  if (k < 0.24 && sim.hasService('pizza') && v.hunger > 0.2) yield* pizza(sim, a, p, v);
  else if (k < 0.42 && sim.hasService('browse') && !(v as any).shopped) { (v as any).shopped = true; yield* shop(sim, a, p, v); }
  else if (k < 0.62 && p.ability > 1) {
    a.shoes = 'climb';
    const r = chooseRoute(sim, a, p, v);
    if (r) yield* climbRoute(sim, a, p, v, r.w, r.r, { maxAttempts: 2 }); else yield* rest(sim, a, v, 6);
  } else yield* mingle(sim, a, v);
}
function* partyLife(sim: Sim, a: Agent, e: EventRT): Gen {
  const ai = a.ai as AgentAI, v = ai.visit!, p = ai.person!;
  const ep = entrancePoints(sim.st);
  yield* walkTo(sim, a, ep.inside.x, ep.inside.z, 60, 1);
  while (!e.done && !ai.leaving) { v.energy = Math.max(v.energy, 0.5); v.hunger += 0.12; yield* drift(sim, a, p, v); }
  yield* leave(sim, a, p, v);
}

function* photo(sim: Sim, a: Agent, e: EventRT): G {
  const g = sim.byId.get(e.guest);
  const v = (a.ai as AgentAI).visit!;
  (v as any).snapped = true;
  if (g && e.venue) {
    const n = e.venue, side = a.id % 2 ? 1 : -1;
    (a.ai as AgentAI).task = 'Getting a photo';
    yield* walkTo(sim, a, g.x + n.nz * 0.62 * side, g.z - n.nx * 0.62 * side, 14);
    a.yaw = Math.atan2(n.nx, n.nz);
    yield* act(sim, a, 'selfie', 4.2);
    if (sim.rng.chance(0.4)) { a.yaw = Math.atan2(g.x - a.x, g.z - a.z); yield* act(sim, a, 'highfive', 1.8); }
  }
  if (e.photo === a.id) e.photo = -1;
}

function* guestLife(sim: Sim, a: Agent, e: EventRT, g: GuestDef): Gen {
  const ai = a.ai as AgentAI, p = ai.person!, v = ai.visit!;
  const n = e.venue!;
  ai.task = 'Making an entrance';
  yield* walkTo(sim, a, n.x, n.z, 70);
  a.yaw = Math.atan2(n.nx, n.nz);
  (ai as any).onStage = true;
  e.cheerUntil = sim.time + 6;
  yield* act(sim, a, 'wave', 5);
  ai.task = 'Telling stories';
  a.carry = 'mic';
  while (e.phase === 'welcome' || e.phase === 'talk') { setAnim(a, 'present'); a.look = { x: n.x + n.nx * 4 + Math.sin(sim.time * 0.5) * 2.5, y: 1.5, z: n.z + n.nz * 4 }; yield; }
  a.carry = 'none'; a.look = null;
  a.shoes = 'climb';
  // ---------- demo
  const w = sim.wall(n.wallId);
  if (w) {
    const disc = WALL_BY_ID[w.type].discipline;
    const routes = w.routes.filter((r) => !r.broken).sort((x, y) => y.grade - x.grade);
    const laps = !routes.length ? 0 : disc === 'boulder' ? 3 : 1;
    if (disc === 'toprope' || disc === 'lead') {
      const fan = e.spectators.map((id) => sim.byId.get(id)).find((b) => b && !b.climb && (b.ai as any).interruptible);
      if (fan) { ai.group = [fan.id]; (fan.ai as AgentAI).person!.belayCert = true; e.now = `${(fan.ai as AgentAI).person!.name} is on belay`; }
    }
    for (let k = 0; k < laps; k++) {
      const r = routes[Math.min(k, routes.length - 1)];
      if (!e.now || k) e.now = `On ${r.name}`;
      ai.task = `Demo: ${r.name}`;
      v.energy = 1;
      const ok = yield* climbRoute(sim, a, p, v, w, r, { sure: true, maxAttempts: 1, tempo: g.style === 'power' ? 0.75 : 0.58 });
      if (ok) { e.cheerUntil = sim.time + 5; e.confetti += k === laps - 1 ? 0 : 1; }
    }
    yield* walkTo(sim, a, n.x, n.z, 25);
    a.yaw = Math.atan2(n.nx, n.nz);
    yield* act(sim, a, 'wave', 4);
  }
  (ai as any).demoDone = true;
  // ---------- photos
  yield* waitUntil(sim, () => e.phase === 'photos' || e.done, 20);
  ai.task = 'Meeting everyone';
  while (e.phase === 'photos' && !e.done && !ai.leaving) {
    const f = sim.byId.get(e.photo);
    a.yaw = Math.atan2(n.nx, n.nz);
    if (f && f.anim === 'selfie') { setAnim(a, 'selfie', 1); a.look = null; }
    else if (f && f.anim === 'highfive') { faceTo(a, f.x, f.z); setAnim(a, 'highfive'); }
    else { setAnim(a, 'sign'); }
    yield;
  }
  while (!e.done && !ai.leaving) { if (sim.rng.chance(0.4) && sim.hasService('pizza')) { v.hunger = 1; yield* pizza(sim, a, p, v); } else yield* mingle(sim, a, v); }
  yield* act(sim, a, 'wave', 3);
  const ep = entrancePoints(sim.st);
  yield* walkTo(sim, a, ep.inside.x, ep.inside.z, 60, 1);
  yield* walkTo(sim, a, ep.outside.x, ep.outside.z, 30);
  sim.persons.delete(p.id);
}

/** Is there still time to start and finish another qualifying climb? */
const timeToQualify = (sim: Sim, e: EventRT) => e.phase === 'qualifying' && e.format === 'comp' && e.until - sim.st.minute > (e.type.startsWith('lead') ? 42 : 12);

function* competitorLife(sim: Sim, a: Agent, e: EventRT): Gen {
  const ai = a.ai as AgentAI, p = ai.person!, v = ai.visit!;
  const ep = entrancePoints(sim.st);
  const idx = e.competitors.length;
  yield* walkTo(sim, a, ep.inside.x, ep.inside.z, 60, 1);
  a.shoes = 'climb';
  ai.task = 'Warming up';
  yield* warmUp(sim, a, v);
  while (!e.done && !ai.leaving) {
    const run = (ai as any).finalRun as { done: boolean; best: number; n: number; topped: boolean; route: Route } | undefined;
    const rc = (ai as any).race as { race: { ready: number; go: boolean; winner: number; done: number }; route: Route } | undefined;
    ai.vip = !!(run && !run.done) || !!rc || e.podium.some((q) => q.id === a.id);
    if (run && !run.done) {
      const w = sim.wall(e.venue!.wallId);
      ai.task = 'In the final';
      v.energy = 1;
      // keep trying to get on if the start is briefly blocked
      for (let k = 0; w && k < 3 && !run.done; k++) {
        run.topped = yield* climbRoute(sim, a, p, v, w, run.route, { comp: true, maxAttempts: 1, tempo: e.type.startsWith('lead') ? 0.5 : 0.65, onStep: (s) => { run.best = Math.max(run.best, s); } });
        if (run.topped || run.best > 0) break;
        yield* wait(sim, 2);
      }
      run.done = true;
      continue;
    }
    if (rc) {
      const w = sim.wall(e.venue!.wallId)!;
      const f = wallFrame(w), b = standBase(f, routeU(rc.route));
      ai.task = 'Racing';
      yield* walkTo(sim, a, b.x, b.z, 24);
      faceTo(a, b.x - e.venue!.nx, b.z - e.venue!.nz);
      setAnim(a, 'idle', 1);
      rc.race.ready++;
      yield* waitUntil(sim, () => rc.race.go || (ai as any).race !== rc, 40);
      if (rc.race.go) {
        const top = rc.route.beta.length;
        yield* climbRoute(sim, a, p, v, w, rc.route, { noRitual: true, maxAttempts: 1, sure: sim.rng.chance(0.93), tempo: clamp(0.27 - p.ability * 0.008 + sim.rng.range(-0.02, 0.02), 0.14, 0.27), onStep: (s) => { if (s >= top && rc.race.winner < 0) rc.race.winner = a.id; } });
      }
      rc.race.done++;
      yield* waitUntil(sim, () => (ai as any).race !== rc, 90);
      continue;
    }
    const place = e.podium.findIndex((q) => q.id === a.id);
    if (e.phase === 'podium' && place >= 0) {
      const n = e.venue!, off = [0, -0.85, 0.85][place];
      ai.task = ['Winner!', 'Second place', 'Third place'][place];
      yield* walkTo(sim, a, n.x + n.nz * off, n.z - n.nx * off, 24);
      a.x = n.x + n.nz * off; a.z = n.z - n.nx * off; a.yaw = Math.atan2(n.nx, n.nz);
      a.star = place + 1; ai.lockY = [0.52, 0.36, 0.24][place]; a.carry = place === 0 ? 'trophy' : 'none';
      while (!e.done && e.phase === 'podium' && !ai.leaving) { setAnim(a, 'podium', place); yield; }
      ai.lockY = null; a.star = undefined; a.carry = 'none';
      continue;
    }
    if (timeToQualify(sim, e)) {
      v.energy = Math.max(v.energy, 0.55);
      const want = e.type.startsWith('lead') ? 'lead' : 'boulder';
      const pick = chooseRoute(sim, a, { ...p, kind: 'regular' } as Person, v, undefined, (q) => WALL_BY_ID[q.type].discipline === want);
      ai.task = 'Qualifying';
      if (pick) {
        const sent = yield* climbRoute(sim, a, p, v, pick.w, pick.r, { comp: true, maxAttempts: e.type.startsWith('lead') ? 1 : 2, tempo: 0.85 });
        if (sent) { e.scores.set(a.id, (e.scores.get(a.id) ?? 0) + Math.round(100 + pick.r.grade * 40)); if (sim.rng.chance(0.4)) e.cheerUntil = sim.time + 2.5; }
        else e.scores.set(a.id, (e.scores.get(a.id) ?? 0) + 10);
      }
      if (e.phase === 'qualifying') yield* rest(sim, a, v, sim.rng.range(5, 10));
      continue;
    }
    ai.task = 'Watching the others';
    yield; // never spin if the watch ends straight away
    yield* watch(sim, a, e, Math.max(0, e.seats.length - 1 - idx), () => e.done || !!(ai as any).race || ((ai as any).finalRun && !(ai as any).finalRun.done) || (e.phase === 'podium' && e.podium.some((q) => q.id === a.id)) || timeToQualify(sim, e));
  }
  yield* leave(sim, a, p, v);
}

// ------------------------------------------------------------------ wrap-up
export function finishEvent(sim: Sim, e: EventRT) {
  if (e.done) return;
  e.done = true;
  const st = sim.st;
  sim.events = sim.events.filter((x) => x !== e);
  if (e.kept && e.kept.version === sim.nav.version) for (const [i, c] of e.kept.cells.reverse()) sim.nav.cost[i] = c;
  const ev = st.events.find((x) => x.id === e.bookingId);
  if (!ev || ev.status !== 'running') return;
  const def = EVENT_BY_ID[e.type];
  const big = e.format !== 'party', what = e.act ? ACT_BY_ID[e.act].name : def.name, comp = e.format === 'comp' || e.format === 'speed';
  const routes = st.walls.flatMap((w) => w.routes);
  const q = routes.length ? routes.reduce((s, r) => s + r.quality * (0.5 + routeFreshness(r, st.day) * 0.5), 0) / routes.length : 0.3;
  const seats = st.objects.filter((o) => OBJ_BY_ID[o.type].provides.includes('spectate')).reduce((s, o) => s + (OBJ_BY_ID[o.type].capacity ?? 0), 0);
  // seating helps any show; toilets, food and a clean floor count too
  const comfort = clamp(0.8 + Math.min(0.2, seats * 0.012) + (sim.hasService('toilet') ? 0.08 : -0.1) + (sim.hasService('pizza') || sim.hasService('coffee') ? 0.08 : 0) - st.floorDirt * 0.2, 0.3, 1.1);
  const setF = sim.has('r_compsetting') ? 1.12 : 1;
  const rating = clamp((0.5 + q * 0.5) * comfort * setF * sim.rng.range(0.92, 1.1), 0.1, 1);
  const last = (st.flags as any)['lastEv:' + e.type] as number | undefined;
  const novelty = last === undefined ? 1 : clamp((st.day - last) / 28, 0.15, 1);
  (st.flags as any)['lastEv:' + e.type] = st.day;
  const base = def.rep * (rating - 0.32) * 1.6;
  const rep = base > 0 ? base * novelty : base;
  st.reputation = clamp(st.reputation + rep, 0, 5);
  ev.status = 'done';
  ev.result = { attendance: e.attendance, revenue: e.revenue, rep, rating };
  sim.count('event:' + e.type);
  if (big) sim.count('bigEvents');
  if (comp && rating > 0.4) st.stats.compsHosted++;
  let extra = '';
  if (big) {
    // word gets round, and some of the crowd sign up on the way out
    st.modifiers.push({ id: 'buzz' + e.bookingId, label: `Buzz from ${what}`, until: st.day + 6, demand: 1 + 0.28 * rating * novelty });
    const room = clamp(1 - activeMembers(st) / marketPotential(sim), 0, 1);
    let joined = 0;
    for (const id of e.spectators) { const p = sim.byId.get(id) && (sim.byId.get(id)!.ai as AgentAI).person; if (p && p.membership === 'none' && sim.rng.next() < 0.2 * rating * room * novelty) { joinMembership(sim, p); joined++; } }
    if (joined) extra = ` ${joined} of the crowd joined up.`;
  }
  const winner = e.podium[0] ? ` Winner: ${e.podium[0].name}.` : '';
  const fall = def.id.startsWith('drop') ? sim.agents.filter((a) => a.kind === 'customer' && a.ai.person && a.ai.person.id > 0) : [];
  const fell = fall.length ? ` Best fall: ${sim.rng.pick(fall).ai.person!.name}, for ${sim.rng.pick(['a full turn, a scream and a wave to their mum', 'apologising on the way down', 'keeping hold of the hold', 'landing exactly like a dropped lasagne', 'finishing their sentence in mid-air'])}.` : '';
  sim.notify(rating > 0.5 ? 'good' : 'warn', `${what}: ${Math.round(rating * 100)}% rating`, `${e.attendance} people came. Reputation ${rep >= 0 ? '+' : ''}${rep.toFixed(2)}★.${winner}${fell}${extra}${e.act ? ' ' + ACT_BY_ID[e.act].after : ''}`);
  void gymCapacity;
}
