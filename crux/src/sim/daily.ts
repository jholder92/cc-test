// Day cycle: demand & arrivals, staff shifts, classes and events, and the
// end-of-day close (economy, memberships, reputation, progression).
import type { Sim, Visit, ClassRT, EventRT } from './sim';
import type { Person, GameState } from './types';
import { DAY_OPEN, DAY_CLOSE } from './types';
import { emptyDay, makePerson } from './create';
import { OBJ_BY_ID } from '../content/objects';
import { WALL_BY_ID } from '../content/walls';
import { CLASS_BY_ID, EVENT_BY_ID, SCENARIO_BY_ID } from '../content/progression';
import { clamp } from '../util/math';
import { ownedArea } from './layout';
import { routeFreshness } from '../climbing/routes';
import { bandOf } from '../climbing/grades';
import { competitorLife, spectatorLife, gymCapacity } from './behaviours';
import { dailyProgress } from './progress';
import { wallLanes, settingCost } from './setting';
import { RNG } from '../util/math';

export interface Arrival { minute: number; people: { p: Person; visit: Visit }[] }

const WEEKDAY_PROFILE = [0, 0, 0, 0, 0, 0, 0, 0.5, 0.7, 0.6, 0.7, 0.8, 1.2, 1.1, 0.8, 0.8, 1.2, 2.2, 2.8, 2.6, 2.0, 1.1, 0.4, 0];
const WEEKEND_PROFILE = [0, 0, 0, 0, 0, 0, 0, 0.2, 0.8, 1.5, 1.9, 2.0, 1.9, 1.9, 2.0, 1.9, 1.7, 1.4, 1.1, 0.9, 0.6, 0.4, 0.2, 0];

export function weekday(day: number) { return day % 7; }
export function isWeekend(day: number) { return weekday(day) >= 5; }

function sampleMinute(rng: RNG, day: number, from: number) {
  const prof = isWeekend(day) ? WEEKEND_PROFILE : WEEKDAY_PROFILE;
  const hs: number[] = [], ws: number[] = [];
  for (let h = 7; h < 22; h++) {
    const lo = Math.max(h * 60, DAY_OPEN), hi = Math.min((h + 1) * 60, DAY_CLOSE - 60);
    if (hi <= Math.max(lo, from)) continue;
    hs.push(h); ws.push(prof[h] * (hi - Math.max(lo, from)) / 60);
  }
  if (!hs.length) return -1;
  const h = rng.weighted(hs, ws);
  return clamp(h * 60 + rng.range(0, 60), Math.max(DAY_OPEN, from), DAY_CLOSE - 60);
}

export function modValue(st: GameState, key: 'demand' | 'energy' | 'rep' | 'wage') {
  let v = 1;
  for (const m of st.modifiers) if (m.until > st.day && m[key] !== undefined) v *= m[key]!;
  return v;
}

/** Expected casual demand and its drivers (also shown in the finance panel). */
export function demandModel(sim: Sim) {
  const st = sim.st;
  const sc = SCENARIO_BY_ID[st.scenarioId];
  const rep = clamp(st.reputation, 0, 5);
  const repF = 0.4 + rep * 0.34;
  const tol = sc.priceTolerance;
  const ref = 14 * tol * (0.85 + rep * 0.08);
  const priceF = clamp(Math.exp(-(st.prices.dayPass / ref - 1) * 1.7), 0.15, 1.6);
  const dow = isWeekend(st.day) ? 1.55 : weekday(st.day) === 4 ? 1.1 : 0.9;
  const season = 1 + 0.15 * Math.cos(((st.day % 112) / 112) * Math.PI * 2);
  const mkt = 1 + Math.sqrt(st.marketing.budget / 50) * 0.12 * (sim.has('r_marketing') ? 1.4 : 1) + (st.marketing.campaign && st.marketing.campaign.until > st.day ? 0.35 : 0);
  const comp = 1 - st.competitorPressure * 0.55;
  const variety = clamp(st.walls.length / 3, 0.35, 1.5);
  const base = 34 * sc.marketDemand / st.difficulty;
  const casual = base * repF * priceF * dow * season * mkt * comp * variety * modValue(st, 'demand');
  return { casual, factors: { reputation: repF, price: priceF, weekday: dow, season, marketing: mkt, competition: comp, variety, base } };
}

function newVisit(sim: Sim, p: Person, minute: number, extra: Partial<Visit> = {}): Visit {
  const budget = p.membership !== 'none' ? sim.rng.range(130, 230) : sim.rng.range(100, 175);
  return {
    arriveMin: minute, budget, energy: 0.6 + p.fitness * 0.4, thirst: sim.rng.range(0, 0.3), bladder: sim.rng.range(0, 0.4), hunger: sim.rng.range(0, 0.4),
    sat: {}, climbed: new Map(), sends: 0, falls: 0, spent: 0, group: p.groupId, firstVisit: p.visits === 0, paid: false, waited: 0, thoughts: [], ...extra,
  };
}

export function scheduleArrivals(sim: Sim, from: number) {
  const st = sim.st;
  const rng = sim.rng;
  const out: Arrival[] = [];
  const dm = demandModel(sim);
  const frac = clamp((DAY_CLOSE - 60 - from) / (DAY_CLOSE - 60 - DAY_OPEN), 0, 1);
  // members
  for (const p of st.people) {
    if (p.membership === 'none') continue;
    let prob = (p.visitsPerWeek / 7) * (isWeekend(st.day) ? 1.2 : 0.95) * clamp(0.55 + p.satisfaction * 0.6, 0.4, 1.2) * frac;
    if (p.membership === 'offpeak') prob *= 0.9;
    if (st.day - p.lastVisit < 1) prob *= 0.35;
    if (rng.next() > prob) continue;
    let m = sampleMinute(rng, st.day, from);
    if (p.membership === 'offpeak' && !isWeekend(st.day) && m > 16 * 60) m = rng.range(Math.max(from, DAY_OPEN), 15.5 * 60);
    if (m < 0) continue;
    out.push({ minute: m, people: [{ p, visit: newVisit(sim, p, m) }] });
  }
  // casual visitors (returning or new), in groups
  let n = Math.round(dm.casual * frac * rng.range(0.85, 1.15));
  const pool = st.people.filter((p) => p.membership === 'none' && !p.lapsed && p.kind !== 'class' && st.day - p.lastVisit > 2);
  while (n > 0) {
    const m = sampleMinute(rng, st.day, from);
    if (m < 0) break;
    const groupKind = rng.weighted(['solo', 'friends', 'family', 'beginners'], [3, 3, isWeekend(st.day) ? 2.2 : 0.8, 1.2]);
    const people: { p: Person; visit: Visit }[] = [];
    const gid = st.nextId++;
    const size = groupKind === 'solo' ? 1 : groupKind === 'family' ? rng.int(2, 4) : rng.int(2, 3);
    for (let i = 0; i < size; i++) {
      let p: Person;
      const reuse = pool.length && rng.chance(clamp(pool.length / 200, 0, 0.55)) && groupKind !== 'family';
      if (reuse) { p = pool.splice(rng.int(0, pool.length - 1), 1)[0]; }
      else {
        const kind: Person['kind'] = groupKind === 'family' ? 'family' : groupKind === 'beginners' ? 'beginner' : rng.chance(0.25) ? 'regular' : 'casual';
        p = makePerson(st, rng, kind, { abilityMix: SCENARIO_BY_ID[st.scenarioId].abilityMix, age: groupKind === 'family' && i > 0 ? rng.int(6, 13) : undefined, groupId: gid });
        if (groupKind === 'family' && i > 0) { p.ability = rng.range(0, 1.5); p.kind = 'family'; }
        st.people.push(p); sim.persons.set(p.id, p);
      }
      p.groupId = gid;
      people.push({ p, visit: newVisit(sim, p, m) });
      n--;
    }
    // some groups of friends come specifically to rope climb together
    if (groupKind === 'friends' && rng.chance(0.4)) for (const { p } of people) if (p.age >= 13 && p.ability > 1) { p.belayCert = true; p.prefRope = Math.max(p.prefRope, rng.range(0.5, 1)); if (p.ability > 3 && rng.chance(0.5)) p.canLead = true; }
    out.push({ minute: m, people });
  }
  // pair up members who climb with friends (roped partners)
  const memArr = out.filter((a) => a.people.length === 1 && a.people[0].p.membership !== 'none' && a.people[0].p.prefRope > 0.35 && a.people[0].p.belayCert);
  for (let i = 0; i + 1 < memArr.length; i += 2) {
    if (!rng.chance(0.8)) continue;
    const a = memArr[i], b = memArr[i + 1];
    b.minute = a.minute + rng.range(0, 3);
    a.people.push(...b.people);
    b.people = [];
  }
  // professional athlete visits
  if (sim.has('r_perf') || st.walls.some((w) => w.routes.some((r) => bandOf(r.grade) === 'elite'))) {
    const elite = st.walls.reduce((s, w) => s + w.routes.filter((r) => bandOf(r.grade) === 'elite').length, 0);
    const chance = clamp(elite * 0.012 + (sim.has('r_perf') ? 0.08 : 0), 0, 0.25) * (st.reputation / 5);
    if (rng.next() < chance * frac) {
      const p = makePerson(st, rng, 'pro');
      st.people.push(p); sim.persons.set(p.id, p);
      const m = sampleMinute(rng, st.day, from);
      if (m > 0) {
        out.push({ minute: m, people: [{ p, visit: newVisit(sim, p, m, { pro: true, budget: 180 }) }] });
        (st.flags as any)['proToday'] = 1;
      }
    }
  }
  return out.filter((a) => a.people.length).sort((a, b) => a.minute - b.minute);
}

export function startDay(sim: Sim, resume: boolean) {
  const st = sim.st;
  if (!resume) {
    st.today = emptyDay(st.day);
    for (const w of st.walls) { w.usesToday = 0; for (const r of w.routes) r.stats.climbsToday = 0; }
    for (const o of st.objects) o.usesToday = 0;
    (st.flags as any).satAcc = 0; (st.flags as any).satN = 0;
    sim.turnedAway = 0; sim.todayQueueWait = 0;
    // weekly reset
    if (weekday(st.day) === 0) for (const w of st.walls) for (const r of w.routes) r.stats.climbsWeek = 0;
    // automatic setting policy
    if (st.settingPolicy.auto && st.staff.some((s) => s.role === 'setter')) {
      const due = st.walls
        .filter((w) => !st.setterQueue.includes(w.id) && w.routes.length && w.routes.reduce((s, r) => s + (st.day - r.setDay), 0) / w.routes.length > st.settingPolicy.cadenceDays)
        .sort((a, b) => avgAge(st, b) - avgAge(st, a));
      const setters = st.staff.filter((s) => s.role === 'setter').length;
      for (const w of due.slice(0, Math.max(0, setters - st.setterQueue.length))) {
        const cost = settingCost(st, wallLanes(w).length);
        if (!sim.canAfford(cost)) break;
        sim.expense('Holds & setting', cost);
        st.setterQueue.push(w.id);
      }
    }
  }
  sim.classes = sim.classes.filter((c) => c.phase !== 'done');
  sim.events = [];
  // staff arrive
  for (const s of st.staff) {
    if (s.trainingUntil && s.trainingUntil > st.day) continue;
    if (sim.agents.some((a) => a.staffId === s.id)) continue;
    sim.spawnStaff(s);
  }
  sim.arrivals = scheduleArrivals(sim, Math.max(DAY_OPEN, st.minute));
  if (!resume) {
    const dm = demandModel(sim);
    st.flags.expectedVisitors = Math.round(dm.casual + st.people.filter((p) => p.membership !== 'none').reduce((s, p) => s + p.visitsPerWeek / 7, 0));
  }
}

function avgAge(st: GameState, w: { routes: { setDay: number }[] }) {
  return w.routes.reduce((s, r) => s + (st.day - r.setDay), 0) / Math.max(1, w.routes.length);
}

/** Called once per game minute. */
export function minuteTick(sim: Sim) {
  const st = sim.st;
  const m = st.minute;
  const wd = weekday(st.day);
  // classes start ~20 minutes before their slot
  for (const slot of st.classes) {
    if (!slot.enabled || slot.day !== wd) continue;
    const start = slot.hour * 60;
    if (m < start - 22 || m > start - 20) continue;
    if (sim.classes.some((c) => c.slotId === slot.id)) continue;
    launchClass(sim, slot.id);
  }
  // events
  for (const ev of st.events) {
    if (ev.day !== st.day || ev.status !== 'booked') continue;
    if (m < ev.hour * 60 - 25) continue;
    launchEvent(sim, ev.id);
  }
  for (const e of sim.events) {
    if (m >= e.endMin) finishEvent(sim, e);
  }
}

function launchClass(sim: Sim, slotId: number) {
  const st = sim.st;
  const slot = st.classes.find((c) => c.id === slotId)!;
  const def = CLASS_BY_ID[slot.type];
  // instructor
  const pool = sim.agents.filter((a) => a.kind === 'staff' && (a.ai as any).staff.role === def.role && !sim.classes.some((c) => c.instructor === a.id && c.phase !== 'done'));
  const inst = pool.find((a) => a.staffId === slot.instructorId) ?? pool[0];
  if (!inst) {
    sim.notify('warn', `${def.name} cancelled`, `No ${def.role} was available to run the ${slot.hour}:00 class. Hire one or assign an instructor.`);
    st.reputation = clamp(st.reputation - 0.01, 0, 5);
    return;
  }
  // wall
  const walls = st.walls.filter((w) => def.wallPref.includes(WALL_BY_ID[w.type].discipline) && sim.wallOpen(w));
  const wall = walls.sort((a, b) => b.routes.filter((r) => r.grade <= def.gradeMax).length - a.routes.filter((r) => r.grade <= def.gradeMax).length)[0];
  if (!wall) { sim.notify('warn', `${def.name} cancelled`, `There's no suitable ${def.wallPref.join('/')} wall for this class.`); return; }
  // enrolment
  const price = (st.prices as any)[def.priceKey] as number;
  const ref = ({ classIntro: 28, classKids: 16, classCoaching: 35 } as Record<string, number>)[def.priceKey] ?? 30;
  const fill = clamp(0.25 + st.reputation * 0.14 + (sim.has('r_booking') ? 0.2 : 0), 0.15, 1) * clamp(Math.exp(-(price / ref - 1) * 1.5), 0.1, 1.3) * (isWeekend(st.day) && def.ages === 'kids' ? 1.3 : 1);
  const n = clamp(Math.round(slot.capacity * fill * sim.rng.range(0.7, 1.1)), 0, slot.capacity);
  if (n === 0) { sim.notify('info', `${def.name}: no bookings`, 'Nobody signed up this time. Reputation and lower prices fill classes.'); return; }
  const cl: ClassRT = { slotId, type: slot.type, instructor: inst.id, wallId: wall.id, students: [], phase: 'gather', startMin: slot.hour * 60, endMin: slot.hour * 60 + def.duration, revenue: 0 };
  sim.classes.push(cl);
  const gid = st.nextId++;
  for (let i = 0; i < n; i++) {
    const kind: Person['kind'] = def.ages === 'kids' ? 'family' : def.ages === 'youth' ? 'youth' : slot.type === 'intro' ? 'beginner' : 'casual';
    const existing = slot.type !== 'intro' && def.ages !== 'kids' ? st.people.find((p) => p.membership !== 'none' && !sim.agents.some((a) => a.personId === p.id) && (def.ages !== 'youth' || p.age < 18) && sim.rng.chance(0.08)) : undefined;
    const p = existing ?? makePerson(st, sim.rng, kind, { age: def.ages === 'kids' ? sim.rng.int(6, 12) : undefined, groupId: gid });
    if (!existing) { if (def.ages === 'kids') p.ability = sim.rng.range(0, 1.2); p.kind = existing ? p.kind : (def.ages === 'kids' ? 'family' : kind); st.people.push(p); sim.persons.set(p.id, p); }
    const minute = cl.startMin - sim.rng.range(5, 18);
    const v = newVisit(sim, p, minute, { classId: slotId, budget: def.duration + 30 });
    const a = sim.spawnCustomer(p, v);
    cl.students.push(a.id);
  }
  for (const id of cl.students) { const a = sim.byId.get(id); if (a) (a.ai as any).group = cl.students.filter((x) => x !== id); }
}

function launchEvent(sim: Sim, id: number) {
  const st = sim.st;
  const ev = st.events.find((e) => e.id === id)!;
  const def = EVENT_BY_ID[ev.type];
  ev.status = 'running';
  const startMin = Math.max(st.minute, ev.hour * 60);
  const rt: EventRT = { bookingId: id, type: ev.type, startMin, endMin: startMin + def.duration, competitors: [], spectators: [], scores: new Map() };
  sim.events.push(rt);
  const comp = ev.type.startsWith('bloc') || ev.type.startsWith('lead');
  const att = Math.round(def.attendance * clamp(0.45 + st.reputation * 0.15, 0.3, 1.2) * sim.rng.range(0.85, 1.1));
  const competitors = comp ? Math.min(28, Math.round(att * 0.3)) : Math.min(40, att);
  const spectators = comp ? Math.min(45, att - competitors) : 0;
  const gid = st.nextId++;
  const level = ev.type === 'lead_national' ? 13 : ev.type === 'bloc_regional' ? 9 : 5;
  for (let i = 0; i < competitors; i++) {
    const p = makePerson(st, sim.rng, 'regular', { groupId: gid });
    p.ability = clamp(sim.rng.gauss(level, 2), 2, 16.5);
    p.belayCert = true; p.canLead = true;
    st.people.push(p); sim.persons.set(p.id, p);
    const v = newVisit(sim, p, startMin, { event: ev.type, budget: def.duration, paid: true });
    const a = sim.spawnCustomer(p, v);
    if (comp) a.ai.gen = competitorLife(sim, a, rt.endMin - 10, id);
    rt.competitors.push(a.id);
    if (sim.agents.length > 165) break;
  }
  for (let i = 0; i < spectators && sim.agents.length < 168; i++) {
    const p = makePerson(st, sim.rng, 'casual', { groupId: gid });
    st.people.push(p); sim.persons.set(p.id, p);
    const v = newVisit(sim, p, startMin, { event: ev.type, budget: def.duration, paid: true });
    const a = sim.spawnCustomer(p, v);
    a.ai.gen = spectatorLife(sim, a, rt.endMin);
    rt.spectators.push(a.id);
  }
  const ticketRev = (competitors + spectators) * def.ticket + (ev.type === 'corporate' ? 2800 : 0);
  sim.income('Events', ticketRev);
  (rt as any).revenue = ticketRev;
  (rt as any).attendance = att;
  sim.notify('good', `${def.name} has started`, `${att} people are taking part. Doors are open!`);
}

function finishEvent(sim: Sim, e: EventRT) {
  const st = sim.st;
  const ev = st.events.find((x) => x.id === e.bookingId);
  if (!ev || ev.status !== 'running') { sim.events = sim.events.filter((x) => x !== e); return; }
  const def = EVENT_BY_ID[e.type];
  const comp = e.type.startsWith('bloc') || e.type.startsWith('lead');
  // rating from route quality, crowding and facilities
  const routes = st.walls.flatMap((w) => w.routes);
  const q = routes.length ? routes.reduce((s, r) => s + r.quality * (0.5 + routeFreshness(r, st.day) * 0.5), 0) / routes.length : 0.3;
  const seats = st.objects.filter((o) => OBJ_BY_ID[o.type].provides.includes('spectate')).reduce((s, o) => s + (OBJ_BY_ID[o.type].capacity ?? 0), 0);
  const seatF = comp ? clamp(seats / Math.max(10, e.spectators.length), 0.3, 1) : 1;
  const setF = sim.has('r_compsetting') ? 1.15 : 1;
  const rating = clamp((0.45 + q * 0.5) * seatF * setF * sim.rng.range(0.9, 1.1), 0.1, 1);
  // the same kind of event again soon after excites people less
  const last = (st.flags as any)['lastEv:' + e.type] as number | undefined;
  const novelty = last === undefined ? 1 : clamp((st.day - last) / 28, 0.15, 1);
  (st.flags as any)['lastEv:' + e.type] = st.day;
  const repBase = def.rep * (rating - 0.35) * 1.6;
  const repGain = repBase > 0 ? repBase * novelty : repBase;
  st.reputation = clamp(st.reputation + repGain, 0, 5);
  ev.status = 'done';
  ev.result = { attendance: (e as any).attendance ?? 0, revenue: (e as any).revenue ?? 0, rep: repGain, rating };
  sim.count('event:' + e.type);
  if (comp && rating > 0.4) { st.stats.compsHosted++; }
  let winner = '';
  if (e.scores.size) {
    const best = [...e.scores.entries()].sort((a, b) => b[1] - a[1])[0];
    const wa = sim.byId.get(best[0]);
    winner = wa ? ` Winner: ${(wa.ai as any).person?.name} (${best[1]} pts).` : '';
  }
  sim.notify(rating > 0.55 ? 'good' : 'warn', `${def.name} finished`, `Rated ${Math.round(rating * 100)}%. Reputation ${repGain >= 0 ? '+' : ''}${repGain.toFixed(2)}★.${winner}`);
  sim.events = sim.events.filter((x) => x !== e);
}

// ------------------------------------------------------------------ end of day
export const MEMBER_PRICE_KEY: Record<string, 'member' | 'premium' | 'youth' | 'offpeak'> = { member: 'member', premium: 'premium', youth: 'youth', offpeak: 'offpeak' };

export function dailyCosts(sim: Sim) {
  const st = sim.st;
  const area = ownedArea(st);
  const out: Record<string, number> = {};
  out['Rent'] = area * st.lot.rentPerM2;
  out['Salaries'] = st.staff.reduce((s, x) => s + x.salary, 0) * modValue(st, 'wage');
  let up = 0, energy = area * 0.055, water = 0;
  for (const o of st.objects) { const d = OBJ_BY_ID[o.type]; up += d.upkeep; energy += (d.energy ?? 0) * 0.9; water += (d.water ?? 0) * 0.45; }
  for (const w of st.walls) { const d = WALL_BY_ID[w.type]; up += d.upkeepPerM * w.width; energy += w.width * 0.25; }
  out['Upkeep'] = up;
  let ef = st.energyPrice * modValue(st, 'energy');
  if (sim.has('r_energy')) ef *= 0.7;
  if (sim.has('r_solar')) ef *= 0.75;
  out['Energy'] = energy * ef;
  out['Water'] = water;
  const roped = st.walls.filter((w) => ['toprope', 'lead', 'autobelay'].includes(WALL_BY_ID[w.type].discipline)).length;
  out['Insurance'] = (8 + roped * 9 + st.walls.length * 2) * (st.objects.some((o) => o.type === 'first_aid') ? 0.85 : 1) * (sim.has('r_safety') ? 0.85 : 1);
  out['Marketing'] = st.marketing.budget;
  if (st.loan > 0) out['Loan interest'] = st.loan * (sim.has('r_finance') ? 0.00025 : 0.0004);
  return out;
}

export function endDay(sim: Sim) {
  const st = sim.st;
  const t = st.today;
  // membership dues accrue daily
  let dues = 0;
  for (const p of st.people) if (p.membership !== 'none') dues += st.prices[MEMBER_PRICE_KEY[p.membership]] / 30;
  sim.income('Memberships', dues);
  if (sim.has('r_sponsor')) sim.income('Sponsorship', Math.round(st.reputation * 70));
  if (sim.has('r_brand')) sim.income('Merchandise', Math.round(st.today.visitors * 0.4));
  const costs = dailyCosts(sim);
  for (const k in costs) sim.expense(k, costs[k]);
  // ---------- memberships: cancellations
  const sc = SCENARIO_BY_ID[st.scenarioId];
  let members = 0;
  for (const p of st.people) {
    if (p.membership === 'none') continue;
    const price = st.prices[MEMBER_PRICE_KEY[p.membership]];
    const ref = ({ member: 58, premium: 85, youth: 38, offpeak: 42 } as Record<string, number>)[p.membership] * sc.priceTolerance * (sim.has('r_vip') && p.membership === 'premium' ? 1.3 : 1);
    const priceF = Math.exp(Math.max(0, price / ref - 1) * 2.4 * p.priceSens);
    const sF = 1 + 4 * Math.max(0, 0.66 - p.satisfaction) - Math.max(0, p.satisfaction - 0.75);
    const absent = st.day - p.lastVisit > 21 ? 2.2 : 1;
    let pc = 0.0022 * priceF * sF * absent * (1 + st.competitorPressure) * (1.2 - p.loyalty * 0.5) * (sim.has('r_membership') ? 0.8 : 1) * (sim.has('r_social') ? 0.9 : 1);
    if (sim.rng.next() < pc) {
      p.membership = 'none'; p.lapsed = p.satisfaction < 0.55; t.cancellations++;
      if (sim.rng.chance(0.35)) p.thoughts.unshift(p.satisfaction < 0.55 ? 'Cancelled — the gym wasn\'t worth it.' : priceF > 1.3 ? 'Cancelled — membership is too expensive.' : 'Cancelled — moving on.');
      pc = 0;
    } else members++;
  }
  t.members = members;
  st.stats.maxMembers = Math.max(st.stats.maxMembers, members);
  // ---------- satisfaction & reputation
  const satN = (st.flags as any).satN ?? 0;
  t.satisfaction = satN ? (st.flags as any).satAcc / satN : (st.ledger.length ? st.ledger[st.ledger.length - 1].satisfaction : 0.6);
  updateReputation(sim, t.satisfaction, satN);
  t.reputation = st.reputation;
  // ---------- wear & decay
  for (const o of st.objects) {
    o.condition = clamp(o.condition - 0.003 - o.usesToday * 0.0008, 0, 1);
    if (!o.broken && OBJ_BY_ID[o.type].spots.length && o.condition < 0.3 && sim.rng.chance(0.08 + (0.3 - o.condition))) {
      o.broken = true;
      sim.notify('warn', `${OBJ_BY_ID[o.type].name} broken`, 'It can\'t be used until a maintenance technician repairs it.', { x: o.x, z: o.z });
    }
    o.dirt = clamp(o.dirt + 0.02, 0, 1);
  }
  for (const w of st.walls) {
    w.condition = clamp(w.condition - 0.002, 0, 1);
    w.safety = clamp(w.safety - 0.006 * (sim.has('r_safety') ? 0.6 : 1), 0, 1);
    for (const r of w.routes) r.wear = clamp(r.wear + 0.004, 0, 1);
  }
  st.floorDirt = clamp(st.floorDirt + 0.03 + t.visitors * 0.0008, 0, 1);
  // ---------- staff
  staffDaily(sim);
  // ---------- people pool housekeeping
  if (st.people.length > 1600) {
    st.people = st.people.filter((p) => p.membership !== 'none' || st.day - p.lastVisit < 45 || p.visits > 4);
    sim.persons.clear(); for (const p of st.people) sim.persons.set(p.id, p);
  }
  // ---------- progression
  dailyProgress(sim);
  // ---------- ledger & history
  st.ledger.push(t);
  if (st.ledger.length > 400) st.ledger.splice(0, st.ledger.length - 400);
  st.history.members.push(members); st.history.rep.push(st.reputation); st.history.money.push(Math.round(st.money));
  for (const k of ['members', 'rep', 'money'] as const) if (st.history[k].length > 400) st.history[k].splice(0, 1);
  // monthly summary
  if ((st.day + 1) % 28 === 0) {
    const month = st.ledger.slice(-28);
    const inc = month.reduce((s, d) => s + Object.values(d.income).reduce((a, b) => a + b, 0), 0);
    const exp = month.reduce((s, d) => s + Object.values(d.expense).reduce((a, b) => a + b, 0), 0);
    const profit = inc - exp;
    if (profit > 0) st.stats.profitableMonths++;
    sim.notify(profit >= 0 ? 'good' : 'warn', `Month ${Math.floor((st.day + 1) / 28)} report`, `Income £${Math.round(inc).toLocaleString()}, expenses £${Math.round(exp).toLocaleString()} — ${profit >= 0 ? 'profit' : 'loss'} of £${Math.abs(Math.round(profit)).toLocaleString()}. Members: ${members}.`);
  }
  if (st.money < 0 && !st.sandbox?.infiniteMoney) {
    if (st.money < -5000 && (st.flags.debtDays ?? 0) > 7) sim.notify('bad', 'The bank is worried', 'You\'ve been in debt for over a week. Take a loan, cut costs, or raise revenue quickly.');
    st.flags.debtDays = (st.flags.debtDays ?? 0) + 1;
  } else st.flags.debtDays = 0;
  st.day++;
  st.rngState = sim.rng.state;
  void DAY_OPEN;
}

function updateReputation(sim: Sim, satToday: number, n: number) {
  const st = sim.st;
  const f: Record<string, number> = {};
  f.satisfaction = n ? satToday : (st.repFactors.satisfaction ?? 0.6);
  const routes = st.walls.flatMap((w) => w.routes);
  const bands = new Set(routes.map((r) => bandOf(r.grade)));
  f.variety = clamp(bands.size / 5 * 0.6 + clamp(routes.length / 40, 0, 0.4), 0, 1);
  f.routes = routes.length ? routes.reduce((s, r) => s + r.quality * 0.5 + routeFreshness(r, st.day) * 0.5 - r.wear * 0.2, 0) / routes.length : 0;
  const discs = new Set(st.walls.map((w) => WALL_BY_ID[w.type].discipline));
  const services = ['toilet', 'change', 'locker', 'water', 'coffee', 'shower', 'browse', 'warmup', 'hang', 'seat', 'firstaid'].filter((s) => sim.hasService(s)).length;
  f.facilities = clamp(discs.size / 5 * 0.45 + services / 11 * 0.55, 0, 1);
  const appeal = st.objects.reduce((s, o) => s + (OBJ_BY_ID[o.type].appeal ?? 0), 0) + st.walls.reduce((s, w) => s + WALL_BY_ID[w.type].appeal, 0) * 0.3;
  f.prestige = clamp(appeal / 12 + st.stats.compsHosted * 0.06 + st.stats.proVisits * 0.03, 0, 1);
  f.safety = st.walls.length ? st.walls.reduce((s, w) => s + w.safety * 0.6 + w.condition * 0.4, 0) / st.walls.length : 0.7;
  f.cleanliness = 1 - st.floorDirt * 0.7 - (st.objects.length ? st.objects.reduce((s, o) => s + o.dirt, 0) / st.objects.length * 0.3 : 0);
  f.community = clamp(st.stats.classesRun / 40 + (sim.has('r_social') ? 0.2 : 0) + (sim.has('r_access') ? 0.15 : 0), 0, 1);
  st.repFactors = f;
  const score = f.satisfaction * 0.36 + f.routes * 0.14 + f.variety * 0.1 + f.facilities * 0.12 + f.prestige * 0.1 + f.safety * 0.08 + f.cleanliness * 0.06 + f.community * 0.04;
  const target = clamp((score - 0.3) / 0.6 * 5, 0, 5) * modValue(st, 'rep');
  const rate = target > st.reputation ? 0.035 : 0.05 * (sim.has('r_brand') ? 0.6 : 1);
  st.reputation = clamp(st.reputation + (target - st.reputation) * rate, 0, 5);
  st.flags.repTarget = target;
}

function staffDaily(sim: Sim) {
  const st = sim.st;
  const hasRoom = sim.hasService('staffrest');
  const manager = st.staff.some((s) => s.role === 'manager');
  const hr = sim.has('r_hr');
  for (const s of [...st.staff]) {
    const market = 0.75 + s.skill * 0.6 + (s.level - 1) * 0.08;
    const pay = s.salary / (({ reception: 95, setter: 135, instructor: 110, coach: 160, cleaner: 80, maintenance: 120, cafe: 85, retail: 85, manager: 190 } as Record<string, number>)[s.role] * market);
    let dm = (pay - 1) * 0.04 + (hasRoom ? 0.004 : -0.0065) + (manager ? 0.006 : 0) + (hr ? 0.006 : 0) - Math.max(0, s.fatigue - 0.6) * 0.03 + (st.reputation - 2.5) * 0.002 + (0.68 - s.morale) * 0.015;
    if (s.traits.includes('laidback')) dm = dm > 0 ? dm : dm * 0.5;
    if (s.traits.includes('ambitious') && pay < 1.05) dm -= 0.006;
    s.morale = clamp(s.morale + dm, 0, 1);
    s.fatigue = clamp(s.fatigue * 0.3, 0, 1);
    const xpRate = (hr ? 1.3 : 1) * (s.traits.includes('ambitious') ? 1.25 : 1);
    s.experience += 6 * xpRate;
    const need = 120 * s.level * s.level;
    if (s.level < 5 && s.experience >= need) {
      s.level++;
      s.skill = clamp(s.skill + 0.06, 0, 1);
      sim.notify('good', `${s.name} levelled up`, `Now level ${s.level}. They may expect a raise.`);
    }
    if (s.trainingUntil && s.trainingUntil <= st.day) { s.trainingUntil = undefined; s.skill = clamp(s.skill + 0.1, 0, 1); sim.notify('good', 'Training complete', `${s.name} finished their course (+skill).`); }
    if (s.morale < 0.3 && !s.quitWarning) { s.quitWarning = true; sim.notify('warn', `${s.name} is unhappy`, 'Low morale: consider a raise, a staff room, or fewer hours. They may quit.'); }
    if (s.morale < 0.18 && sim.rng.chance(0.25)) {
      st.staff.splice(st.staff.indexOf(s), 1);
      sim.notify('bad', `${s.name} quit`, `Your ${s.role} has left the gym.`);
      if (s.role === 'setter') st.setterQueue = st.setterQueue.slice(0, st.staff.filter((x) => x.role === 'setter').length);
    }
    if (s.morale > 0.4) s.quitWarning = false;
  }
}

export { gymCapacity };
