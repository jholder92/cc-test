// The simulation runtime: owns the GameState plus non-persistent agents, runs
// behaviour coroutines, movement and the day cycle, and exposes player actions.
import type { GameState, Person, Staff, PlacedObject, ClimbWall, GameMessage } from './types';
import { deskSkill, drive } from './team';
import { DAY_OPEN, DAY_CLOSE } from './types';
import type { Agent } from './agentTypes';
import { NavGrid, NAV_RES } from './nav';
import { buildNav, entrancePoints, spotWorld, objectsProviding, objCenter, objPlacement, isOwned } from './layout';
import { localToWorldXZ } from '../climbing/wallGeometry';
import { OBJ_BY_ID } from '../content/objects';
import { RNG, clamp, dampAngle } from '../util/math';
import { customerLife, staffLife } from './behaviours';
import { Footfall } from './footfall';
import { keepBack } from './pace';
import { makePerson } from './create';
import { shoo, stepRex, type RexRT } from './rex';
import { holdsTheDay, stepTrouble, type Trouble } from './disasters';
import type { Crisis } from './crisis';
import { PUT_DOWN, type Gold, type Pigeon, type Pop } from './play';
import { newVisit, startDay, endDay, minuteTick, type Arrival } from './daily';
import { keepStageClear, stepEvent } from './events';
import { stepBoards } from './tilting';
import type { Route } from '../climbing/routes';
import type { Huddle } from './social';
import type { EventRT } from './events';

export const MIN_PER_SEC = 1;       // game minutes per simulated second at 1x
export const MAX_AGENTS = 180;

export type Gen = Generator<void, any, void>;

export interface AgentAI {
  tagline?: number;
  gen: Gen | null;
  interrupt: Gen | null;
  /** running from a T. rex: everything else waits until it's over */
  fright?: Gen | null;
  resumed: boolean;
  role: 'customer' | 'staff';
  person?: Person;
  staff?: Staff;
  visit?: Visit;
  task: string;           // human readable current activity
  stuck: number;
  arrived: boolean;
  goal: { x: number; z: number } | null;
  /** shuffling apart from somebody standing in the same place */
  shuffle?: boolean;
  /** in a seat or on a machine: where to step out to */
  exit?: { x: number; z: number; fx: number; fz: number; chair?: boolean } | null;
  stepping: { fx: number; fz: number; tx: number; tz: number; t: number; dur: number; ty: number; fy: number } | null;
  lockY: number | null;   // fixed y (seats)
  group: number[];
  climbDone?: boolean;
  busyWith?: number;
  leaving?: boolean;
  noProgress?: number;     // seconds spent walking without getting anywhere
  graze?: number;          // seconds spent sliding along a wall
  vip?: boolean;           // event performer: the crowd makes way
  arriveR?: number;        // how close counts as arrived
  walkFails?: number;      // consecutive failed walks
}

export interface Visit {
  arriveMin: number; budget: number;
  energy: number; thirst: number; bladder: number; hunger: number;
  sat: Record<string, number>;
  climbed: Map<number, number>;   // route id -> attempts
  sends: number; falls: number; spent: number;
  group: number;
  classId?: number;
  event?: string;
  pro?: boolean;
  firstVisit: boolean;
  paid: boolean;
  waited: number;
  thoughts: string[];
  locker?: number;       // lockers their bag is in
  rentedFrom?: number;   // rack the visitor's hire shoes came from
  craves?: string[];     // things they wanted and couldn't have
  critic?: boolean;      // writing a review, and not saying so
  party?: number;        // challenge this visitor belongs to
  feast?: boolean;       // here for the food
  /** one go each on the big extras, and a send to ring the bell for */
  done?: string[]; ring?: string;
  /** a wall they were put down next to, and whether they came with the school */
  nudge?: number; trip?: boolean;
  wet?: boolean; iced?: boolean;         // been in the pool
}

export interface DeskRT { staff: number; queue: number[]; serving: number; serveT: number; /** which customer and staff spots go with it */ at: number; /** the other end of a reception desk, serving the same line */ b?: DeskRT }

export interface ClassRT {
  slotId: number; type: string; instructor: number; wallId: number; /** yoga studio, for classes on the mats */ matsId?: number; students: number[];
  phase: 'gather' | 'brief' | 'climb' | 'done'; startMin: number; endMin: number; revenue: number;
}
export type { EventRT } from './events';

export interface SimListener {
  message?(m: GameMessage): void;
  layout?(): void;
  dayEnd?(day: number): void;
  sound?(kind: string, x: number, z: number): void;
}

/** standing about, and able to shuffle over a bit */
const ELBOW = new Set(['idle', 'inspect', 'phone', 'wait', 'wait_order', 'talk', 'drink', 'cheer', 'spectate']);
export class Sim {
  st: GameState;
  rng: RNG;
  nav: NavGrid;
  agents: Agent[] = [];
  byId = new Map<number, Agent>();
  persons = new Map<number, Person>();
  time = 0;
  dt = 0;
  speed = 1;
  paused = false;
  layoutVersion = 0;
  routeVersion = 0;
  private nextAgentId = 1;
  reservations = new Map<string, number>();
  routeUse = new Map<number, number>();     // strip of wall (stripOf) -> climber agent id (incl. walking to it)
  routeQueue = new Map<number, number[]>();
  desks = new Map<number, DeskRT>();       // obj id -> desk/counter runtime
  classes: ClassRT[] = [];
  events: EventRT[] = [];
  huddles: Huddle[] = [];
  /** bumped whenever something leaves or returns to a shop shelf */
  stockVersion = 0;
  /** play.ts: words floating in the room, the next photograph, and things to click */
  pops: Pop[] = []; shot: { title: string; x: number; y: number; z: number; d: number; at: number; n: number } | null = null; pigeon: Pigeon | null = null; gold: Gold | null = null;
  arrivals: Arrival[] = [];
  listeners: SimListener[] = [];
  occupancyNow = 0;
  todayQueueWait = 0;
  turnedAway = 0;
  nightFade = 0;
  footfall!: Footfall;
  /** what the speakers just said; n goes up each time */
  tannoy: { text: string; n: number } | null = null;
  nextTannoy = 0; closing = -1;
  /** pacing (see pace.ts): when something was last said, and when each sort of moment may come round again */
  lastNews = -999; nextNews = 0; momentAt = new Map<string, number>(); dayTop = -1; night = false;
  /** a T. rex, while there is one (see rex.ts) */
  rex: RexRT | null = null;
  /** any other sort of disaster, and the choice it has left you with (see disasters.ts and crisis.ts) */
  trouble: Trouble | null = null; crisis: Crisis | null = null;
  /** somewhere to throw confetti; n goes up each time */
  party: { x: number; z: number; n: number } | null = null;
  private hash = new Map<number, number[]>();
  private dayEnded = false;
  constructor(st: GameState) {
    this.st = st;
    this.rng = new RNG(1);
    this.rng.state = st.rngState || st.seed;
    this.nav = new NavGrid(st.lot.w, st.lot.h);
    for (const p of st.people) this.persons.set(p.id, p);
    this.rebuildLayout();
    this.footfall = new Footfall(this);
    if (st.minute >= DAY_OPEN - 20 && st.minute < DAY_CLOSE) {
      startDay(this, true);
    }
  }

  // ---------------------------------------------------------------- layout
  rebuildLayout() {
    buildNav(this.st, this.nav);
    for (const o of this.st.objects) if (o.type === 'bench') {
      // backless, so it works from either side: use whichever has room for people's legs
      const tight = (flip: boolean) => { o.flip = flip || undefined; return OBJ_BY_ID.bench.spots.reduce((n, _, i) => { const w = spotWorld(o, i), x = w.x + Math.sin(w.yaw) * 0.75, z = w.z + Math.cos(w.yaw) * 0.75; return n + (this.nav.cuts(w.x, w.z, x, z) ? 4 : !this.nav.walkableW(x, z) ? 2 : this.nav.heightAt(x, z) > 0.1 ? 1 : 0); }, 0); };
      const front = tight(false); if (front && tight(true) >= front) o.flip = undefined;
    }
    // unblock staff positions that sit inside an object footprint (behind counters)
    for (const o of this.st.objects) {
      const def = OBJ_BY_ID[o.type];
      def.spots.forEach((sp) => {
        if (sp.kind !== 'staff') return;
        // the strip behind the counter, open at its ends whichever way it's turned
        for (let u = o.type === 'pizza_counter' ? sp.x - 0.5 : 0.2; u < def.w; u += 0.25) {
          for (let v = sp.z; v > 0.1; v -= 0.5) { const w = localToWorldXZ(objPlacement(o, def), u, v), x = Math.floor(w.x / 0.5), z = Math.floor(w.z / 0.5);
          if (this.nav.inside(x, z) && isOwned(this.st, w.x, w.z)) { this.nav.blocked[z * this.nav.w + x] = 0; this.nav.staffOnly[z * this.nav.w + x] = 1; } }
        }
      });
    }
    for (const o of this.st.objects) {
      const def = OBJ_BY_ID[o.type];
      if (def.provides.includes('checkin') || def.provides.includes('coffee') || def.provides.includes('pizza') || def.provides.includes('buy') || def.provides.includes('checkin_self')) {
        if (!this.desks.has(o.id)) {
          const d: DeskRT = { staff: -1, queue: [], serving: -1, serveT: 0, at: 0 };
          if (def.provides.includes('checkin')) d.b = { ...d, at: 2 }; // two can work side by side, with one line between them
          this.desks.set(o.id, d);
        }
      }
    }
    for (const id of [...this.desks.keys()]) if (!this.st.objects.some((o) => o.id === id)) this.desks.delete(id);
    for (const e of this.events) keepStageClear(this, e);
    this.layoutVersion++;
    for (const l of this.listeners) l.layout?.();
  }

  // ---------------------------------------------------------------- messages
  notify(kind: GameMessage['kind'], title: string, body: string, focus?: { x: number; z: number }) {
    if (keepBack(this, { kind, title, body, focus })) return;
    const m: GameMessage = { id: this.st.nextId++, day: this.st.day, minute: Math.floor(this.st.minute), kind, title, body, focus };
    this.lastNews = this.st.day * 1440 + this.st.minute;
    this.st.messages.push(m);
    if (this.st.messages.length > 120) this.st.messages.splice(0, this.st.messages.length - 120);
    for (const l of this.listeners) l.message?.(m);
  }
  sound(kind: string, x: number, z: number) { for (const l of this.listeners) l.sound?.(kind, x, z); }

  // ---------------------------------------------------------------- money
  income(cat: string, v: number, obj?: PlacedObject) {
    if (v <= 0) return;
    this.st.money += v;
    this.st.today.income[cat] = (this.st.today.income[cat] ?? 0) + v;
    if (obj) obj.revenue += v;
  }
  expense(cat: string, v: number) {
    if (v <= 0) return;
    if (this.st.sandbox?.infiniteMoney || this.st.cheatMoney) { this.st.today.expense[cat] = (this.st.today.expense[cat] ?? 0) + v; return; }
    this.st.money -= v;
    this.st.today.expense[cat] = (this.st.today.expense[cat] ?? 0) + v;
  }
  /** Hand back something that was paid for, as when building work is undone. */
  unspend(cat: string, v: number) {
    if (v <= 0) return; const E = this.st.today.expense, off = Math.min(v, E[cat] ?? 0);
    if (!this.st.sandbox?.infiniteMoney && !this.st.cheatMoney) this.st.money += v;
    if (off) E[cat] -= off; if (v > off) this.st.today.income.Refunds = (this.st.today.income.Refunds ?? 0) + v - off;
  }
  /** Take back money that was given, as when a sale is undone. */
  unearn(cat: string, v: number) {
    if (v <= 0) return; const I = this.st.today.income, off = Math.min(v, I[cat] ?? 0);
    this.st.money -= v; if (off) I[cat] -= off; if (v > off) this.st.today.expense.Construction = (this.st.today.expense.Construction ?? 0) + v - off;
  }
  canAfford(v: number) { return !!(this.st.sandbox?.infiniteMoney || this.st.cheatMoney) || this.st.money >= v; }
  count(key: string, n = 1) { this.st.counters[key] = (this.st.counters[key] ?? 0) + n; }
  has(feature: string) { return !!this.st.sandbox?.allUnlocked || this.st.unlocks.includes(feature); }

  // ---------------------------------------------------------------- agents
  spawnAgent(kind: Agent['kind'], x: number, z: number, ai: Partial<AgentAI>): Agent {
    const a: Agent = {
      id: this.nextAgentId++, kind, personId: ai.person?.id ?? -1, staffId: ai.staff?.id ?? -1,
      x, z, y: 0, yaw: 0, vx: 0, vz: 0, speed: 0, maxSpeed: 1.25 + this.rng.range(-0.15, 0.2), path: [], pathIdx: 0,
      anim: 'idle', animVar: this.rng.int(0, 7), animT: 0, seatH: 0.45, look: null, climb: null, carry: 'none',
      shoes: 'street', harness: false, chalk: false, talking: -1, bubble: null, bubbleT: 0, visible: true,
      ai: { gen: null, interrupt: null, resumed: false, role: kind === 'staff' ? 'staff' : 'customer', task: 'Arriving', stuck: 0, arrived: false, goal: null, stepping: null, lockY: null, group: [], ...ai } as AgentAI,
    };
    if (ai.person && ai.person.age < 14) a.maxSpeed *= 0.9;
    this.agents.push(a);
    this.byId.set(a.id, a);
    return a;
  }
  removeAgent(a: Agent) {
    const i = this.agents.indexOf(a);
    if (i >= 0) this.agents.splice(i, 1);
    this.byId.delete(a.id);
    this.letGo(a);
  }
  /** Give up every place, route and queue somebody was holding. */
  letGo(a: Agent) {
    for (const h of this.huddles) { const j = h.members.indexOf(a.id); if (j >= 0) h.members.splice(j, 1); }
    for (const [k, v] of this.reservations) if (v === a.id) this.reservations.delete(k);
    for (const [k, v] of this.routeUse) if (v === a.id) this.routeUse.delete(k);
    for (const q of this.routeQueue.values()) { const j = q.indexOf(a.id); if (j >= 0) q.splice(j, 1); }
    for (const d of this.posts()) { const j = d.queue.indexOf(a.id); if (j >= 0) d.queue.splice(j, 1); if (d.staff === a.id) d.staff = -1; if (d.serving === a.id) d.serving = -1; }
  }
  /** The wall has been sold, moved or rebuilt: everyone on it lands on the floor and thinks again. */
  offWall(wallId: number) {
    for (const a of [...this.agents]) {
      const c = a.climb; if (!c || c.wallId !== wallId) continue;
      const ai = a.ai as AgentAI, b = this.byId.get(c.belayerId); if (b) (b.ai as AgentAI).climbDone = true;
      a.climb = null; a.anim = 'idle'; a.animT = 0; a.path = []; ai.goal = null; ai.stepping = null; ai.lockY = null; ai.stuck = 0; this.letGo(a);
      const p = this.nav.walkableW(a.x, a.z) ? null : this.nav.nearestWalkable(a.x, a.z, 12); if (p) { a.x = (p[0] + 0.5) * NAV_RES; a.z = (p[1] + 0.5) * NAV_RES; }
      a.y = this.nav.heightAt(a.x, a.z); a.bubble = 'angry'; a.bubbleT = 2;
      ai.visit?.thoughts.push('I was halfway up that!');
      try { ai.gen?.throw(PUT_DOWN); } catch (e) { if (e !== PUT_DOWN) console.error(e); this.removeAgent(a); }
    }
  }
  ai(a: Agent) { return a.ai as AgentAI; }

  spawnCustomer(p: Person, visit: Visit) {
    const ep = entrancePoints(this.st);
    const off = this.rng.range(-1.2, 1.2);
    const a = this.spawnAgent('customer', ep.outside.x + (ep.normal.z ? off : 0), ep.outside.z + (ep.normal.x ? off : 0), { person: p, visit });
    a.yaw = Math.atan2(-ep.normal.x, -ep.normal.z);
    a.chalk = p.kind !== 'beginner' && p.kind !== 'family' && p.ability > 2 && p.membership !== 'none';
    a.ai.gen = customerLife(this, a);
    return a;
  }
  spawnStaff(s: Staff) {
    const ep = entrancePoints(this.st);
    const a = this.spawnAgent('staff', ep.outside.x, ep.outside.z, { staff: s });
    a.maxSpeed = 1.3 + s.speed * 0.2;
    a.ai.gen = staffLife(this, a);
    return a;
  }

  // ---------------------------------------------------------------- reservations
  /** Spots a cleaner or a repairer is waiting for: nobody new takes them. */
  saved = new Map<string, number>();
  private spoken(key: string, id = -1) { const s = this.saved.get(key); return s !== undefined && s !== id && this.byId.has(s); }
  reserve(key: string, id: number) { const c = this.reservations.get(key); if ((c !== undefined && c !== id && this.byId.has(c)) || this.spoken(key, id)) return false; this.reservations.set(key, id); return true; }
  release(key: string, id: number) { if (this.reservations.get(key) === id) this.reservations.delete(key); }
  spotKey(o: PlacedObject, i: number) { return `o${o.id}:${i}`; }

  /** Nearest free use-spot providing `tag`. */
  findSpot(tag: string, from: { x: number; z: number }, kinds: string[] = ['stand', 'sit', 'lie'], filter?: (o: PlacedObject, i: number) => boolean) {
    let best: { o: PlacedObject; i: number; d: number } | null = null;
    for (const o of objectsProviding(this.st, tag)) {
      const def = OBJ_BY_ID[o.type];
      for (let i = 0; i < def.spots.length; i++) {
        if (!kinds.includes(def.spots[i].kind)) continue;
        const r = this.reservations.get(this.spotKey(o, i));
        if ((r !== undefined && this.byId.has(r)) || this.spoken(this.spotKey(o, i)) || (filter && !filter(o, i))) continue;
        const w = spotWorld(o, i);
        const d = Math.hypot(w.x - from.x, w.z - from.z) + o.dirt * 4 + (1 - o.condition) * 3;
        if (!best || d < best.d) best = { o, i, d };
      }
    }
    return best;
  }
  hasService(tag: string) { return objectsProviding(this.st, tag).length > 0; }

  staffOnDuty(role: string) { return this.agents.filter((a) => a.kind === 'staff' && this.ai(a).staff!.role === role && !this.ai(a).leaving && this.ai(a).arrived); }

  wall(id: number) { return this.st.walls.find((w) => w.id === id); }
  routeById(id: number): { w: ClimbWall; r: Route } | null {
    for (const w of this.st.walls) { const r = w.routes.find((x) => x.id === id); if (r) return { w, r }; }
    return null;
  }
  wallOpen(w: ClimbWall) { return this.st.walls.includes(w) && !(w.closedUntil && w.closedUntil > this.absMinute()); }
  /** Walls are kept clear while an event is using them. */
  heldForEvent(wallId: number, visitor?: string) {
    if (this.events.some((e) => e.nearStage?.includes(wallId) && e.phase !== 'open' && !e.done)) return true;
    return this.events.some((e) => e.venue?.wallId === wallId && (['final', 'race', 'demo', 'podium'].includes(e.phase) || (e.phase === 'qualifying' && visitor !== e.type) || (e.phase === 'welcome' || e.phase === 'talk')));
  }
  /** The band is about to walk on: time for anybody still up there to come down. */
  /** everybody has dropped what they were doing */
  get alarm() { return !!this.rex?.alarm || !!this.trouble?.menace?.alarm; }
  calledDown(wallId: number) { return this.alarm || !!this.trouble?.shut.has(wallId) || this.events.some((e) => e.lastCall && e.nearStage?.includes(wallId) && e.phase !== 'open' && !e.done); }
  absMinute() { return this.st.day * 1440 + this.st.minute; }

  // ---------------------------------------------------------------- main loop
  update(realDt: number) {
    if (this.paused) return;
    let total = Math.min(realDt, 0.1) * this.speed;
    while (total > 1e-6) {
      const d = Math.min(total, 0.1);
      total -= d;
      this.step(d);
    }
  }

  private step(dt: number) {
    this.dt = dt;
    this.time += dt;
    const st = this.st;
    const prevMin = Math.floor(st.minute);
    if (!holdsTheDay(this) || st.minute < DAY_CLOSE + 40) st.minute += dt * MIN_PER_SEC; // the day waits for it to go home
    if (Math.floor(st.minute) !== prevMin) minuteTick(this);
    // arrivals
    if (this.alarm) for (const q of this.arrivals) { if (q.minute > st.minute + 3) break; q.minute += 12 + (q.minute % 9); } // nobody walks in on that
    while (this.arrivals.length && this.arrivals[0].minute <= st.minute) {
      const ar = this.arrivals.shift()!;
      if (!st.walls.length) continue; // nobody turns up to an empty hall
      if (st.minute < DAY_CLOSE - 30) this.admit(ar);
    }
    // behaviours
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      const ai = a.ai as AgentAI;
      a.animT += dt;
      if (a.held) continue;
      if (ai.fright) { let over = true; try { over = !!ai.fright.next().done; } catch (e) { console.error('running away', e); } if (over) ai.fright = null; if (a.bubble) { a.bubbleT -= dt; if (a.bubbleT <= 0) a.bubble = null; } continue; }
      if (a.climb) a.climb.t += dt;
      if (a.bubble) { a.bubbleT -= dt; if (a.bubbleT <= 0) a.bubble = null; }
      if (a.want) { a.wantT = (a.wantT ?? 0) - dt; if (a.wantT <= 0 || a.climb) a.want = undefined; }
      const g = ai.interrupt ?? ai.gen;
      if (g) {
        let r: IteratorResult<void, any>;
        try { r = g.next(); } catch (e) {
          console.error('agent behaviour error', e);
          if (ai.interrupt) { ai.interrupt = null; ai.resumed = true; continue; }
          r = { done: true, value: undefined };
          a.climb = null;
        }
        if (r.done) {
          if (ai.interrupt) { ai.interrupt = null; ai.resumed = true; }
          else { ai.gen = null; this.removeAgent(a); i--; continue; }
        }
      }
    }
    if (this.rex) stepRex(this, dt);
    if (this.trouble) stepTrouble(this, dt);
    if (!this.alarm) for (const e of [...this.events]) stepEvent(this, e, dt);
    stepBoards(this, dt);
    this.move(dt);
    if (!this.alarm) this.serveDesks(dt);
    this.occupancyNow = this.agents.filter((a) => a.kind === 'customer').length;
    if (this.occupancyNow > st.today.peakOccupancy) st.today.peakOccupancy = this.occupancyNow;
    // density for path costs (every ~0.5 s)
    if (((this.time * 2) | 0) !== (((this.time - dt) * 2) | 0)) this.updateDensity();
    // closing time: finish what you're doing and head home (an event sees itself out)
    if (st.minute >= DAY_CLOSE - 2) for (const a of this.agents) if (a.kind === 'customer') { const i = this.ai(a); if (!i.visit?.event || !this.events.some((e) => !e.done)) i.leaving = true; }
    // end of day
    if (st.minute >= DAY_CLOSE + 25 || (st.minute >= DAY_CLOSE + 2 && !this.agents.some((a) => a.kind !== 'staff'))) {
      for (const a of this.agents) this.ai(a).leaving = true;
    }
    if (!this.dayEnded && !holdsTheDay(this) && st.minute >= DAY_CLOSE + 8 && (this.agents.length === 0 || st.minute >= DAY_CLOSE + 70)) {
      for (const a of [...this.agents]) this.removeAgent(a);
      this.dayEnded = true;
      this.night = true; endDay(this); this.night = false;
      for (const l of this.listeners) l.dayEnd?.(st.day - 1);
      st.minute = DAY_OPEN - 25;
      this.dayEnded = false;
      startDay(this, false);
    }
  }

  /** Bring an arrival (one person or a group) into the gym. */
  private admit(ar: Arrival) {
    const cust = this.agents.length;
    if (cust + ar.people.length > MAX_AGENTS) {
      // the gym is full: members who were turned away remember it
      this.turnedAway += ar.people.length;
      for (const v of ar.people) { v.p.satisfaction = clamp(v.p.satisfaction - 0.08, 0, 1); v.p.lastVisit = this.st.day; if (v.p.thoughts) v.p.thoughts.unshift('The gym was full, so I couldn\'t get in.'); }
      return;
    }
    const ids: number[] = [];
    const ags: Agent[] = [];
    // on show nights most regulars either have a ticket or stay away
    const show = this.st.events.find((e) => e.day === this.st.day && (e.status === 'booked' || e.status === 'running'));
    if (show && this.st.minute > show.hour * 60 - 70 && this.rng.chance(0.72)) return;
    for (const v of ar.people) {
      const a = this.spawnCustomer(v.p, v.visit);
      ids.push(a.id); ags.push(a);
    }
    for (const a of ags) this.ai(a).group = ids.filter((i) => i !== a.id);
  }

  /** A class of children in hi-vis, and one teacher. */
  admitTrip() {
    const st = this.st, n = Math.min(9, MAX_AGENTS - this.agents.length - 2); if (n < 4 || !st.walls.length) return 0;
    const gid = st.nextId++, people = Array.from({ length: n + 1 }, (_, i) => { const p = makePerson(st, this.rng, i ? 'family' : 'casual', { age: i ? this.rng.int(8, 11) : 38, groupId: gid }); if (i) p.ability = this.rng.range(0.2, 1.8); st.people.push(p); this.persons.set(p.id, p); return { p, visit: newVisit(this, p, st.minute, { budget: 130, trip: true }) }; });
    this.admit({ minute: st.minute, people }); return n;
  }

  /** Every place behind a counter where somebody can serve. */
  *posts() { for (const d of this.desks.values()) { yield d; if (d.b) yield d.b; } }

  private serveDesks(dt: number) {
    for (const [oid, d] of this.desks) if (d.b || OBJ_BY_ID[this.st.objects.find((o) => o.id === oid)?.type ?? '']?.provides.includes('checkin_self')) this.serveLine(oid, d, dt); else this.serveCounter(oid, d, dt);
  }
  /** Check-in: whoever is next gets called forward to the first free place. */
  private serveLine(oid: number, desk: DeskRT, dt: number) {
    const o = this.st.objects.find((x) => x.id === oid)!, self = !desk.b;
    for (const d of desk.b ? [desk, desk.b] : [desk]) {
      if (d.serving >= 0 && !this.byId.has(d.serving)) d.serving = -1;
      if (d.staff >= 0 && !this.byId.has(d.staff)) d.staff = -1;
      const w = spotWorld(o, d.at), who = d.staff >= 0 ? this.byId.get(d.staff)! : null;
      if (d.serving < 0 && desk.queue.length && (self || (who && this.ai(who).arrived))) {
        const near = (id: number) => { const a = this.byId.get(id); return !!a && Math.hypot(a.x - w.x, a.z - w.z) < 3.2; };
        // if the first in line is still walking up, whoever is already standing there goes ahead
        if (!this.byId.has(desk.queue[0])) desk.queue.shift();
        else { const i = near(desk.queue[0]) ? 0 : desk.queue.slice(0, 5).findIndex(near); if (i >= 0) { d.serving = desk.queue.splice(i, 1)[0]; d.serveT = 0; } }
      }
      const c = d.serving >= 0 ? this.byId.get(d.serving)! : null;
      if (c && Math.hypot(c.x - w.x, c.z - w.z) < 0.6) d.serveT += dt * this.pace(d);
    }
  }
  private pace(d: DeskRT) {
    const s = d.staff >= 0 ? this.ai(this.byId.get(d.staff)!).staff : undefined;
    return s ? (deskSkill(s.skill) + (s.traits.includes('hardworking') ? 0.15 : 0) - s.fatigue * 0.3) * drive(this, s, false) : 0.9;
  }
  private serveCounter(oid: number, d: DeskRT, dt: number) {
    {
      if (d.serving >= 0 && !this.byId.has(d.serving)) d.serving = -1;
      if (d.staff >= 0 && !this.byId.has(d.staff)) d.staff = -1;
      if (d.serving < 0 && d.queue.length) {
        const o = this.st.objects.find((x) => x.id === oid);
        const staffed = d.staff >= 0 && this.ai(this.byId.get(d.staff)!).arrived;
        const head = this.byId.get(d.queue[0]);
        const at = o && spotWorld(o, 0);
        if (staffed && head && (this.ai(head).arrived || (at && Math.hypot(head.x - at.x, head.z - at.z) < 2))) { d.serving = d.queue[0]; d.serveT = 0; }
      }
      if (d.serving >= 0) d.serveT += dt * this.pace(d);
    }
  }

  private updateDensity() {
    const n = this.nav;
    n.density.fill(0);
    for (const a of this.agents) {
      if (a.anim === 'climb') continue;
      const cx = Math.floor(a.x / 0.5), cz = Math.floor(a.z / 0.5);
      if (cx >= 0 && cz >= 0 && cx < n.w && cz < n.h) n.density[cz * n.w + cx] += 1;
    }
    if (this.rex) for (const p of this.rex.body) for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) { const X = Math.floor(p.x / 0.5) + x, Z = Math.floor(p.z / 0.5) + z; if (X >= 0 && Z >= 0 && X < n.w && Z < n.h) n.density[Z * n.w + X] = Math.max(n.density[Z * n.w + X], 14); } // round it, not through it
  }

  // ---------------------------------------------------------------- movement
  private move(dt: number) {
    const H = this.hash; H.clear();
    for (const a of this.agents) {
      if (!a.visible || a.anim === 'climb') continue;
      const k = (Math.floor(a.x) << 16) ^ Math.floor(a.z);
      let l = H.get(k); if (!l) H.set(k, (l = [])); l.push(a.id);
    }
    for (const a of this.agents) {
      const ai = a.ai as AgentAI;
      if (a.held || a.led) continue;
      if (this.rex) shoo(this, a);
      if (ai.stepping) {
        const s = ai.stepping;
        s.t += dt;
        const k = clamp(s.t / s.dur, 0, 1);
        const e = k * k * (3 - 2 * k);
        a.x = s.fx + (s.tx - s.fx) * e; a.z = s.fz + (s.tz - s.fz) * e; a.y = s.fy + (s.ty - s.fy) * e;
        a.speed = k < 1 ? 0.5 : 0;
        if (k >= 1) ai.stepping = null;
        continue;
      }
      if (a.path.length && a.pathIdx * 2 < a.path.length) {
        const tx = a.path[a.pathIdx * 2], tz = a.path[a.pathIdx * 2 + 1];
        let dx = tx - a.x, dz = tz - a.z;
        const d = Math.hypot(dx, dz);
        const last = (a.pathIdx + 1) * 2 >= a.path.length;
        // turn a little before each corner, but not while there's still a wall in the way
        if (d < (last ? ai.arriveR ?? 0.12 : 0.45) && (last || d < 0.12 || !this.nav.cuts(a.x, a.z, a.path[a.pathIdx * 2 + 2], a.path[a.pathIdx * 2 + 3]))) {
          a.pathIdx++;
          if (a.pathIdx * 2 >= a.path.length) { a.path = []; a.pathIdx = 0; ai.arrived = true; }
          continue;
        }
        dx /= d; dz /= d;
        // separation from neighbours
        let sx = 0, sz = 0;
        const cx = Math.floor(a.x), cz = Math.floor(a.z);
        let crowd = 0;
        // performers get waved through; the crowd makes way
        if (!ai.vip) for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
          const l = this.hash.get(((cx + ox) << 16) ^ (cz + oz));
          if (!l) continue;
          for (const id of l) {
            if (id === a.id) continue;
            const b = this.byId.get(id)!;
            const ex = a.x - b.x, ez = a.z - b.z;
            const dd = ex * ex + ez * ez;
            if (dd < 0.55 * 0.55 && dd > 1e-6) {
              const r = Math.sqrt(dd);
              const w = (0.55 - r) / 0.55;
              // only steer away from people ahead of us
              if (ex * dx + ez * dz < 0.1) { sx += (ex / r) * w; sz += (ez / r) * w; crowd += w; }
            }
          }
        }
        let vx = dx + sx * 0.9, vz = dz + sz * 0.9;
        const vl = Math.hypot(vx, vz) || 1;
        vx /= vl; vz /= vl;
        const target = a.maxSpeed * (last ? clamp(d / 0.6, 0.35, 1) : 1) * (1 - clamp(crowd * 0.35, 0, 0.6));
        a.speed += (target - a.speed) * clamp(dt * 4, 0, 1);
        const nx = a.x + vx * a.speed * dt, nz = a.z + vz * a.speed * dt;
        const px = a.x, pz = a.z;
        const free = (x: number, z: number) => this.nav.walkableW(x, z) && !this.nav.cuts(px, pz, x, z);
        let blocked = false;
        if (free(nx, nz) || (!this.nav.walkableW(a.x, a.z) && !this.nav.cuts(px, pz, nx, nz))) { a.x = nx; a.z = nz; }
        else if (Math.abs(vx) > 0.35 && free(nx, a.z)) a.x = nx;
        else if (Math.abs(vz) > 0.35 && free(a.x, nz)) a.z = nz;
        else {
          // blocked head-on (a path hugging a cell edge, or pushed by the crowd): slide sideways
          // toward whichever side is free, so the walker eases around the corner instead of stalling
          blocked = true;
          const step = Math.max(0.3, a.speed) * dt;
          for (const side of [1, -1]) {
            const px2 = a.x + (-vz * side) * step, pz2 = a.z + (vx * side) * step;
            if (free(px2, pz2) && this.nav.walkableW(px2 + vx * 0.1 - vz * side * 0.1, pz2 + vz * 0.1 + vx * side * 0.1)) { a.x = px2; a.z = pz2; blocked = false; break; }
          }
          if (blocked) ai.stuck += dt;
        }
        // shoulders have width: keep them clear of furniture and walls (but let people reach the spot they're going to)
        if (!last || d > 0.45) {
          const [ex, ez] = ai.vip ? [a.x, a.z] : this.elbows(a, dt), [qx, qz] = this.nav.clearOf(ex, ez, 0.33), m = Math.hypot(qx - a.x, qz - a.z), most = Math.min(1, (1.6 * dt) / Math.max(1e-6, m));
          const wx = a.x + (qx - a.x) * most, wz = a.z + (qz - a.z) * most;
          if (m > 1e-4 && free(wx, wz)) { a.x = wx; a.z = wz; }
        }
        { const [cx, cz] = this.nav.clearOf(a.x, a.z, 0.47); a.snug = clamp((a.snug ?? 0) + (Math.abs(cx - a.x) + Math.abs(cz - a.z) > 0.02 ? 5 : -2.5) * dt, 0, 1); }
        a.yaw = dampAngle(a.yaw, Math.atan2(vx, vz), 9, dt);
        // pushed off course and sliding along a wall: plan again from here
        if (this.nav.cuts(px, pz, nx, nz)) { ai.graze = (ai.graze ?? 0) + dt; if (ai.graze > 0.5) { ai.graze = 0; const n = a.path.length, p = this.nav.findPath(a.x, a.z, a.path[n - 2], a.path[n - 1], undefined, a.kind === 'staff'); if (p) { a.path = p; a.pathIdx = 0; } } }
        if (blocked || a.speed < 0.15) ai.stuck += dt; else ai.stuck = Math.max(0, ai.stuck - dt);
        if (a.anim !== 'walk') { a.anim = 'walk'; }
        // watchdog: walking but not getting anywhere (wedged on a corner or in a crowd)
        const moved = Math.hypot(a.x - px, a.z - pz);
        ai.noProgress = moved < 0.15 * dt ? (ai.noProgress ?? 0) + dt : Math.max(0, (ai.noProgress ?? 0) - dt * 2);
        if (ai.noProgress > 4) { ai.noProgress = 0; this.unstick(a); }
      } else {
        a.speed += (0 - a.speed) * clamp(dt * 6, 0, 1);
        if (a.speed < 0.02) a.speed = 0;
        if (a.visible && ELBOW.has(a.anim) && ai.lockY === null && !ai.vip) {
          // something has just been built where they stand: shuffle out of it
          const [qx, qz] = this.nav.clearOf(a.x, a.z, 0.12), m = Math.hypot(qx - a.x, qz - a.z);
          if (m > 0.02) { const s = Math.min(1, (1.4 * dt) / m); a.x += (qx - a.x) * s; a.z += (qz - a.z) * s; if (m > 0.6 && !this.nav.walkableW(qx, qz)) this.unstick(a); } else this.makeRoom(a, dt);
        }
      }
      if (ai.lockY !== null) a.y = ai.lockY;
      else if (a.anim !== 'climb') { const fy = this.nav.heightAt(a.x, a.z); a.y += (fy - a.y) * clamp(dt * 10, 0, 1); }
    }
  }

  /** Walking right through somebody isn't on: ease past them instead. */
  private elbows(a: Agent, dt: number): [number, number] {
    const cx = Math.floor(a.x), cz = Math.floor(a.z); let px = 0, pz = 0;
    for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) for (const id of this.hash.get(((cx + ox) << 16) ^ (cz + oz)) ?? []) {
      if (id === a.id) continue; const b = this.byId.get(id)!, ex = a.x - b.x, ez = a.z - b.z, d = Math.hypot(ex, ez); if (d > 0.42 || d < 1e-3 || Math.abs(b.y - a.y) > 0.6) continue;
      // round them, always to the same side, so nobody dances
      const w = (0.42 - d) / 0.42; px += (ex / d - ez / d * 0.7) * w; pz += (ez / d + ex / d * 0.7) * w;
    }
    const l = Math.hypot(px, pz); if (l < 1e-3) return [a.x, a.z];
    const s = Math.min(1, l * 2.4) * 0.9 * dt / l; return [a.x + px * s, a.z + pz * s];
  }
  /** Two people standing on the same spot shuffle apart. */
  private makeRoom(a: Agent, dt: number) {
    const ai = a.ai as AgentAI, want = ai.shuffle ? 0.56 : 0.4;
    let px = 0, pz = 0;
    const cx = Math.floor(a.x), cz = Math.floor(a.z);
    for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) for (const id of this.hash.get(((cx + ox) << 16) ^ (cz + oz)) ?? []) {
      const b = id === a.id ? null : this.byId.get(id)!; if (!b || b.anim === 'walk' || b.path.length || Math.abs(b.y - a.y) > 0.5) continue;
      let ex = a.x - b.x, ez = a.z - b.z, d = Math.hypot(ex, ez); if (d > want) continue;
      if (d < 0.02) { const t = a.id * 2.4; ex = Math.cos(t); ez = Math.sin(t); d = 1; }
      px += ex / d; pz += ez / d;
    }
    const l = Math.hypot(px, pz); if (l < 0.05) { ai.shuffle = false; return; }
    ai.shuffle = true;
    const s = (0.42 * dt) / l, [nx, nz] = this.nav.clearOf(a.x + px * s, a.z + pz * s, 0.23);
    if (Math.hypot(nx - a.x, nz - a.z) < 0.1 && this.nav.walkableW(nx, nz) && !this.nav.cuts(a.x, a.z, nx, nz)) { a.x = nx; a.z = nz; }
  }

  /** Step a wedged agent to the centre of the nearest free nav cell and drop its path so it re-plans. */
  unstick(a: Agent) {
    const ai = a.ai as AgentAI;
    const c = this.nav.nearestWalkable(a.x, a.z, 10);
    if (!c) return;
    let [cx, cz] = c;
    // if already in a free cell, try a neighbour in a random direction to break symmetric jams
    if (Math.floor(a.x / NAV_RES) === cx && Math.floor(a.z / NAV_RES) === cz) {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const d = dirs[this.rng.int(0, 3)];
      if (this.nav.canStep(cx, cz, d[0], d[1])) { cx += d[0]; cz += d[1]; }
    }
    const tx = (cx + 0.5) * NAV_RES, tz = (cz + 0.5) * NAV_RES;
    const dist = Math.hypot(tx - a.x, tz - a.z);
    ai.stepping = { fx: a.x, fz: a.z, fy: a.y, tx, tz, ty: this.nav.heightAt(tx, tz), t: 0, dur: clamp(dist / 0.8, 0.2, 1.5) };
    a.path = []; a.pathIdx = 0;
  }

  // ---------------------------------------------------------------- queries for UI
  personOf(a: Agent) { return this.ai(a).person; }
  staffAgent(staffId: number) { return this.agents.find((a) => a.staffId === staffId); }
  customersInGym() { return this.agents.filter((a) => a.kind === 'customer'); }
  objectCenter(o: PlacedObject) { return objCenter(o); }
}
