// Life around the gym: weather, cravings, house rules, the feed, challenges, mystery reviewers,
// rival gyms and awards, regulars with something to aim for, and who gets on with whom.
// All of it is plain data on GameState.town, created the first time it's needed so older saves
// pick it up without a migration.
import { visitorsDaily, visitorsTick } from './visitors';
import { sponsorsDaily, type SponsorState } from './sponsors';
import { happeningsDaily } from './happenings';
import type { Sim, AgentAI, Visit } from './sim';
import type { Agent } from './agentTypes';
import { DAY_CLOSE, type GameState, type Person, type Staff } from './types';
import type { Result } from './actions';
import { AWARDS, AWARD_EVERY, AWARD_NAME, CHALLENGES, CRAVINGS, CRAVING_BY_ID, MAGAZINES, MAX_THEMES, MENU, PERKS, POSTS, PRIZES, RIVAL_NAMES, RULES, SUMMER, TANNOY, THOUGHT_KEYS, WEATHER, WINTER, ruleSlots, seasonName, type ChallengeKind, type WeatherId } from '../content/town';
import { OBJ_BY_ID } from '../content/objects';
import { ROLE_BY_ID } from '../content/progression';
import { gradeLabel } from '../climbing/grades';
import { WALL_BY_ID } from '../content/walls';
import { gymCapacity, sat, thought } from './behaviours';
import { makePerson } from './create';
import { newVisit, isWeekend } from './daily';
import { metric } from './progress';
import { routeFreshness } from '../climbing/routes';
import { RNG, clamp } from '../util/math';

export interface Post { id: number; day: number; minute: number; who: string; pid?: number; text: string; tone: -1 | 0 | 1; likes: number; at?: { x: number; z: number }; replied?: boolean }
export interface Challenge { id: number; kind: ChallengeKind; day: number; minute: number; n: number; need: number; done: number; base: number; money: number; /** target counted in people who climb */ fair?: number; status: 'offer' | 'booked' | 'running' | 'won' | 'lost' }
export interface Review { day: number; mag: string; scores: [string, number][]; overall: number; text: string }
export interface Rival { id: number; name: string; style: string; rep: number; aim: number; price: number; members: number; friend: number; met: number; news: string }
export interface AwardNight { day: number; season: string; results: { id: string; list: { name: string; score: number; you?: boolean }[] }[]; clips: number; money: number }
export interface Face { pid: number; name: string; goal: 'grade' | 'people' | 'lead' | 'steady'; target: number; n: number; since: number; line: string; done?: number; gone?: boolean }
export interface Need { today: number; before: number; had: number; /** where people were when they last wanted it */ at?: { x: number; z: number }; /** when that was, and how much it still counts: a shortage nobody has mentioned for hours fades */ last?: number; fade?: number }
export interface TownState {
  weather: WeatherId[];
  needs: Record<string, Need>; themes: string[];
  rules: { id: string; since: number }[];
  feed: Post[]; clips: number; earned: number;
  challenge?: Challenge; nextChallenge: number; past: Challenge[];
  critic: { next: number; who?: number; mag: string; told?: boolean }; draft?: Review; reviews: Review[];
  rivals: Rival[]; awards: AwardNight[]; show?: boolean;
  faces: Face[]; bonds: Record<string, number>;
  menu: { coffee: number; pizza: number };
  /** a hole in the roof: where it's coming in, how many wet days it's had, and whether there's a bucket under it */
  leak?: { x: number; z: number; since: number; worse: number; bucket?: boolean };
  /** patched: a cheap repair that may not last. sound: no new leaks before this day */
  roof?: { patched?: boolean; sound: number };
  /** the plastic-holds protest, the nature channel, and the day the holds went plant-based */
  protest?: { minute: number; until: number; on?: number; told?: boolean; convert?: boolean }; quiet?: number; plant?: number;
  sponsors?: SponsorState; /** the penguin goes home on this day */ penguin?: number; /** the lamb stays until this day; lunch is outside on this one */ lamb?: number; paella?: number;
  tv?: { day: number; fee: number; on?: boolean; done?: boolean };
  /** today's surprise, the last few, and the cat */
  surprise?: { id: string; day: number; minute: number; told?: boolean }; had?: string[]; cat?: { name: string; since: number; pet?: number };
}

export function town(st: GameState): TownState {
  if (st.town) return st.town;
  const rng = new RNG((st.seed ^ 0x51ab) >>> 0 || 7);
  const names = [...RIVAL_NAMES].sort(() => rng.next() - 0.5).slice(0, 4);
  const rivals = names.map(([name, style], i): Rival => {
    const rep = clamp(st.reputation + [-0.5, 0.25, 0.8, 1.4][i] + rng.range(-0.2, 0.2), 0.7, 4.5);
    return { id: i + 1, name, style, rep, aim: clamp(rep + rng.range(-0.1, 0.5), 0.8, 4.6), price: 10 + Math.round(rep * 1.6 + rng.range(-1, 1)), members: Math.round(40 + rep * rep * 42 + rng.range(-15, 15)), friend: 0, met: -99, news: 'Nothing new' };
  });
  const t: TownState = {
    weather: [], needs: {}, themes: [], rules: [], feed: [], clips: 0, earned: 0, nextChallenge: st.day + 2, past: [],
    critic: { next: st.day + 5 + rng.int(0, 3), mag: rng.pick(MAGAZINES) }, reviews: [], rivals, awards: [], faces: [], bonds: {}, menu: { coffee: 0, pizza: 0 },
  };
  for (let i = 0; i < 4; i++) t.weather.push(rollWeather(st.day + i, rng, t.weather.at(-1)));
  return (st.town = t);
}

// ---------------------------------------------------------------- weather
const summer = (day: number) => 0.5 - 0.5 * Math.cos(((day % 112) / 112) * Math.PI * 2);
function rollWeather(day: number, rng: RNG, before?: WeatherId): WeatherId {
  const k = summer(day), ids = Object.keys(WEATHER) as WeatherId[];
  // weather comes in spells: yesterday's is a little likelier again
  return rng.weighted(ids, ids.map((w) => (WINTER[w] * (1 - k) + SUMMER[w] * k) * (w === before ? 1.5 : 1)));
}
export const seasonTemp = (day: number) => 5 + 14 * summer(day);
export const outside = (st: GameState) => seasonTemp(st.day) + WEATHER[town(st).weather[0]].temp + 2 * Math.sin(((st.minute - 540) / 720) * Math.PI);

// ---------------------------------------------------------------- rules & menu
export const rule = (sim: Sim, id: string) => town(sim.st).rules.some((r) => r.id === id);
export function toggleRule(sim: Sim, id: string): Result {
  const t = town(sim.st), on = t.rules.find((r) => r.id === id);
  if (on) {
    const left = on.since + 3 - sim.st.day;
    if (left > 0 && on.since < sim.st.day) return { ok: false, reason: `Give it a chance: ${left} more day${left > 1 ? 's' : ''}` };
    t.rules = t.rules.filter((r) => r !== on); return { ok: true };
  }
  if (t.rules.length >= ruleSlots(sim.st.grade)) return { ok: false, reason: 'No room for another rule at this grade' };
  t.rules.push({ id, since: sim.st.day }); return { ok: true };
}
export function setMenu(sim: Sim, what: 'coffee' | 'pizza', q: number) { town(sim.st).menu[what] = clamp(q, 0, 2); }
/** Somebody has bought a coffee or a pizza: pay for what went into it. */
export function served(sim: Sim, v: Visit, what: 'coffee' | 'pizza') {
  const [, cost, nice] = MENU[what][town(sim.st).menu[what]];
  if (cost) sim.expense('Ingredients', cost);
  if (nice) sat(v, 'facilities', nice);
}
/** How much more people will pay for the good stuff. */
export const menuWorth = (sim: Sim, what: 'coffee' | 'pizza') => 1 + 0.13 * town(sim.st).menu[what];
/** What this person pays at the desk. */
export function dayPassFor(sim: Sim, p: Person, v: Visit) {
  let k = 1;
  if (rule(sim, 'firstfree') && v.firstVisit) return 0;
  if (rule(sim, 'student') && p.age >= 18 && p.age <= 24) k *= 0.7;
  if (rule(sim, 'community') && sim.st.day % 7 === 0) k *= 0.5;
  return sim.st.prices.dayPass * k;
}
/** Everything here that changes how many people turn up. */
export function townDemand(sim: Sim) {
  let k = WEATHER[town(sim.st).weather[0]].demand;
  if (rule(sim, 'quiet')) k *= 1.03; if (rule(sim, 'student')) k *= 1.07; if (rule(sim, 'firstfree')) k *= 1.12; if (rule(sim, 'phones')) k *= 0.97;
  if (rule(sim, 'community') && sim.st.day % 7 === 0) k *= 1.3;
  return k;
}

// ---------------------------------------------------------------- cravings
/** Somebody wants something they can't have. It's counted once per visit. */
export function crave(sim: Sim, a: Agent, v: Visit, id: string) {
  const c = CRAVING_BY_ID[id], t = town(sim.st); if (!c) return;
  v.craves ??= [];
  if (v.craves.includes(id)) return;
  v.craves.push(id);
  thought(a, v, c.say);
  const n = need(sim, id); n.today++; n.last = sim.absMinute(); n.fade = Math.min(1, (n.fade ?? 1) + 0.25);
  n.at = n.at ? { x: n.at.x * 0.7 + a.x * 0.3, z: n.at.z * 0.7 + a.z * 0.3 } : { x: a.x, z: a.z };
  sim.footfall.mark(a.x, a.z, -0.7);
  if (t.themes.includes(id)) { a.want = id; a.wantT = 9; }
}
export function uncrave(a: Agent, v: Visit, id: string) { if (v.craves) v.craves = v.craves.filter((c) => c !== id); if (a.want === id) a.want = undefined; }
/** How much of the answer already exists, so building more of it settles the matter. */
function supply(sim: Sim, id: string) {
  const st = sim.st, n = (...types: string[]) => st.objects.filter((o) => types.includes(o.type)).length;
  switch (id) {
    case 'food': return n('cafe_counter', 'pizza_counter', 'vending') * 10 + st.staff.filter((s) => s.role === 'cafe' || s.role === 'chef').length;
    case 'seat': return n('bench', 'sofa', 'beanbags', 'table', 'bleacher');
    case 'shoes': return st.objects.reduce((s, o) => s + (o.type === 'shoe_rack' ? o.stock ?? 10 : 0), 0);
    case 'easier': case 'harder': case 'fresh': return st.counters.routesSet ?? 0;
    case 'space': return st.walls.reduce((s, w) => s + w.width, 0);
    case 'staff': return st.staff.filter((s) => s.role === 'reception').length + n('desk', 'kiosk') * 10;
    default: return n(CRAVING_BY_ID[id]?.build?.[0] ?? '');
  }
}
function need(sim: Sim, id: string): Need { return (town(sim.st).needs[id] ??= { today: 0, before: 0, had: supply(sim, id) }); }
export const needScore = (n: Need) => (n.today + n.before * 0.6) * (n.fade ?? 1);
/** How much going without knocks off a visit, out of 1. */
const HURT: Record<string, number> = { staff: 0.14, toilet: 0.1, shoes: 0.08, easier: 0.05, harder: 0.05, fresh: 0.05, seat: 0.04, food: 0.03, water: 0.03, space: 0.03, spachange: 0.03, locker: 0.02, shower: 0.02 };
export type Weight = 'now' | 'soon' | 'nice';
/** Is a shortage a real problem? Weighs how many people mention it against how much they mind. */
export function weigh(st: GameState, id: string, n: Need): { level: Weight; share: number } {
  const share = Math.min(1, needScore(n) / Math.max(12, st.today.visitors + (st.ledger.at(-1)?.visitors ?? 0) * 0.6)), hurt = share * (HURT[id] ?? 0.03);
  // the small grumbles never become urgent, however many people share them
  return { level: hurt >= 0.018 && HURT[id] >= 0.05 ? 'now' : hurt >= 0.006 ? 'soon' : 'nice', share };
}
/** Pick the few shortages worth showing, and notice when the player has dealt with one. */
function reviewNeeds(sim: Sim) {
  const st = sim.st, t = town(st), bar = Math.max(3, st.today.visitors * 0.05);
  for (const [id, n] of Object.entries(t.needs)) {
    const now = supply(sim, id);
    if (sim.absMinute() - (n.last ?? 0) > 100 && sim.occupancyNow > 3) n.fade = Math.max(0, (n.fade ?? 1) - 0.08); // it seems to have sorted itself out
    if (now > n.had) {
      const was = t.themes.includes(id), k = ['easier', 'harder', 'fresh'].includes(id) ? 0.5 : 0;
      n.today = Math.floor(n.today * k); n.before = Math.floor(n.before * k); t.themes = t.themes.filter((q) => q !== id);
      for (const a of sim.agents) { const v = (a.ai as AgentAI).visit; if (!v?.craves?.includes(id)) continue; uncrave(a, v, id); if (was) { a.bubble = 'happy'; a.bubbleT = 5; } }
    }
    n.had = now;
  }
  t.themes = Object.entries(t.needs).filter(([id, n]) => needScore(n) >= bar * (t.themes.includes(id) ? 0.7 : 1)).sort((p, q) => needScore(q[1]) - needScore(p[1])).slice(0, MAX_THEMES).map(([id]) => id);
}

// ---------------------------------------------------------------- the feed
export function post(sim: Sim, p: { who: string; pid?: number; text: string; tone: -1 | 0 | 1; likes?: number; at?: { x: number; z: number } }) {
  const t = town(sim.st);
  t.feed.push({ id: sim.st.nextId++, day: sim.st.day, minute: Math.floor(sim.st.minute), likes: p.likes ?? Math.round(2 + sim.st.reputation * sim.rng.range(1, 9)), who: p.who, pid: p.pid, text: p.text, tone: p.tone, at: p.at });
  if (t.feed.length > 50) t.feed.splice(0, t.feed.length - 50);
}
function postAfterVisit(sim: Sim, a: Agent, p: Person, v: Visit, s: number) {
  const t = town(sim.st), last = t.feed.filter((f) => f.pid !== undefined).at(-1);
  if (last && last.day === sim.st.day && sim.st.minute - last.minute < 35) return;
  if (p.age < 16 || !sim.rng.chance(0.4)) return;
  const want = v.craves?.find((c) => t.themes.includes(c));
  const other = THOUGHT_KEYS.find(([re]) => v.thoughts.some((q) => re.test(q)))?.[1];
  const cat = sim.st.objects.some((o) => o.type === 'gym_cat') && sim.rng.chance(0.15);
  const key = cat ? 'cat' : want && sim.rng.chance(0.7) ? want : other && sim.rng.chance(0.6) ? other : s > 0.66 ? 'happy' : s < 0.5 ? 'meh' : null;
  const fresh = (key ? POSTS[key] ?? [] : []).filter((q) => !t.feed.slice(-14).some((f) => f.text === q));
  if (!key || !fresh.length) return;
  post(sim, { who: p.name, pid: p.id, text: sim.rng.pick(fresh), tone: want === key || key === 'meh' ? -1 : 1, at: { x: a.x, z: a.z } });
}
export const REPLY_COST = 15;
export function replyTo(sim: Sim, id: number): Result {
  const f = town(sim.st).feed.find((x) => x.id === id), p = f?.pid !== undefined ? sim.persons.get(f.pid) : undefined;
  if (!f || f.replied) return { ok: false, reason: 'Already answered' };
  if (!p) return { ok: false, reason: 'They’ve moved away' };
  if (!sim.canAfford(REPLY_COST)) return { ok: false, reason: 'Not enough money' };
  sim.expense('Goodwill', REPLY_COST);
  f.replied = true; sim.count('replies'); p.satisfaction = clamp(p.satisfaction + 0.2, 0, 1); p.lapsed = false; p.loyalty = clamp(p.loyalty + 0.1, 0, 1);
  return { ok: true };
}

// ---------------------------------------------------------------- gold carabiners
export function giveClips(sim: Sim, n: number) { const t = town(sim.st); t.clips += n; t.earned += n; }
export function buyPrize(sim: Sim, id: string): Result {
  const d = PRIZES.find((p) => p.id === id), t = town(sim.st);
  if (!d || sim.st.unlocks.includes(id)) return { ok: false, reason: 'Already yours' };
  if (t.clips < d.cost) return { ok: false, reason: `Needs ${d.cost} gold carabiners` };
  t.clips -= d.cost; sim.st.unlocks.push(id); return { ok: true };
}
export function buyPerk(sim: Sim, id: string): Result {
  const d = PERKS.find((p) => p.id === id), st = sim.st, t = town(st);
  if (!d) return { ok: false, reason: 'Not found' };
  if (t.clips < d.cost) return { ok: false, reason: `Needs ${d.cost} gold carabiner${d.cost > 1 ? 's' : ''}` };
  if (id === 'dayout') {
    if (st.staff.length < 2) return { ok: false, reason: 'You need a team first' };
    for (const s of st.staff) { s.morale = clamp(s.morale + 0.22, 0, 1); s.fatigue = 0; }
    pairs(st, (a, b, k) => { t.bonds[k] = clamp((t.bonds[k] ?? 0) + 0.3, -1, 1); void a; void b; });
    post(sim, { who: st.gymName, text: 'Staff day out at the crag! Nobody fell in the stream. Almost nobody.', tone: 1 });
  } else if (id === 'openday') {
    st.modifiers.push({ id: 'openday', label: 'Open day', until: st.day + 3, demand: 1.55 });
    post(sim, { who: st.gymName, text: 'Open day tomorrow! Bring somebody who has never tried it.', tone: 1 });
  } else if (id === 'setterguest') {
    if (!st.walls.length) return { ok: false, reason: 'You need a wall first' };
    for (const w of st.walls) for (const r of w.routes) { r.quality = clamp(r.quality + 0.12, 0, 1); r.setDay = Math.max(r.setDay, st.day - 1); r.wear *= 0.3; }
    sim.count('routesSet', 0); post(sim, { who: st.gymName, text: 'We had a guest setter in. Everything feels new. Go easy on your skin.', tone: 1 });
  }
  t.clips -= d.cost; return { ok: true };
}

// ---------------------------------------------------------------- challenges
const hhmm = (m: number) => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`;
export const challengeText = (c: Challenge) => ({ body: CHALLENGES[c.kind].body(c.n, hhmm(c.minute)), goal: CHALLENGES[c.kind].goal(c.need) });
const sales = (st: GameState) => (st.counters.cafeSales ?? 0) + (st.counters.pizzas ?? 0);
/** How many it takes. Set from what a well-run gym really manages: most of the group, never every last one. */
const needFor = (kind: ChallengeKind, n: number) => kind === 'crew' ? 1 : Math.max(4, Math.round(n * (kind === 'coach' ? 0.85 : kind === 'school' ? 0.7 : kind === 'club' ? 0.75 : 0.8)));
function offerChallenge(sim: Sim) {
  const st = sim.st, t = town(st), today = st.day + 1;
  if (t.challenge?.status === 'offer' && t.challenge.day <= today) t.challenge = undefined;
  if (t.challenge || today < t.nextChallenge || !st.walls.length) return;
  const day = today + 1;
  if (st.events.some((e) => e.day === day)) return;
  const food = sim.hasService('coffee') || sim.hasService('pizza');
  const easy = st.walls.some((w) => w.routes.filter((r) => r.grade < 2.5).length > 1);
  const kinds: ChallengeKind[] = ['coach', 'crew', 'club']; if (easy) kinds.push('school'); if (food) kinds.push('feast', 'feast');
  const kind = sim.rng.pick(kinds.filter((k) => k !== t.past.at(-1)?.kind)), cap = gymCapacity(sim), rng = sim.rng;
  const n = clamp(Math.round(cap * (kind === 'coach' ? 0.17 : 0.2) * rng.range(0.85, 1.15)), 5, kind === 'coach' ? 16 : 20);
  const minute = kind === 'club' ? 17.5 * 60 : kind === 'feast' ? 13 * 60 : kind === 'school' ? 10 * 60 : rng.pick([11, 13, 14.5]) * 60;
  t.challenge = {
    id: st.nextId++, kind, day, minute, n, done: 0, base: 0, status: 'offer',
    need: needFor(kind, n), fair: 1,
    money: Math.round((350 + n * 45 + st.grade * 150) / 50) * 50,
  };
  t.nextChallenge = day + rng.int(3, 5);
  sim.notify('info', `Challenge: ${CHALLENGES[kind].title}`, `${CHALLENGES[kind].who} would like to come the day after tomorrow. Have a look and decide today.`);
}
export function answerChallenge(sim: Sim, yes: boolean) {
  const t = town(sim.st), c = t.challenge; if (c?.status !== 'offer') return;
  if (yes) c.status = 'booked'; else t.challenge = undefined;
}
function challengeTick(sim: Sim) {
  const st = sim.st, t = town(st), c = t.challenge;
  if (c && !c.fair) { c.need = needFor(c.kind, c.n); c.fair = 1; } // agreed under the old, much harder targets
  if (!c || c.day !== st.day || (c.status !== 'booked' && c.status !== 'running')) return;
  if (c.status === 'booked' && st.minute >= c.minute) {
    c.status = 'running'; c.base = sales(st);
    announce(sim, c.kind === 'crew' ? 'The film crew has arrived. Act natural.' : `Would the team please get ready: ${CHALLENGES[c.kind].who.toLowerCase()} has just arrived.`);
    if (c.kind !== 'crew') {
      const gid = st.nextId++;
      for (let i = 0; i < c.n; i += 2) {
        const people = [i, i + 1].filter((k) => k < c.n).map(() => {
          const kid = c.kind === 'school', p = makePerson(st, sim.rng, kid ? 'family' : c.kind === 'club' ? 'regular' : c.kind === 'coach' ? 'beginner' : 'casual', { age: kid ? sim.rng.int(8, 11) : c.kind === 'club' ? sim.rng.int(18, 23) : undefined, groupId: gid });
          if (kid) p.ability = sim.rng.range(0.6, 2); if (c.kind === 'club') p.ability = clamp(p.ability, 1.5, 7);
          st.people.push(p); sim.persons.set(p.id, p);
          const v = newVisit(sim, p, st.minute, { party: c.id, budget: CHALLENGES[c.kind].minutes + 30 });
          if (c.kind === 'feast') { v.hunger = 0.95; v.feast = true; }
          return { p, visit: v };
        });
        sim.arrivals.push({ minute: st.minute + i * 0.35, people });
      }
      sim.arrivals.sort((a, b) => a.minute - b.minute);
    }
  }
  if (c.status !== 'running') return;
  if (c.kind === 'feast') c.done = sales(st) - c.base;
  if (c.kind === 'crew' && st.minute >= c.minute + 1) c.done = metric(st, 'cleanliness') >= 0.8 ? 1 : 0;
  if (c.done >= c.need) finishChallenge(sim, c, true);
  else if (st.minute >= c.minute + CHALLENGES[c.kind].minutes) finishChallenge(sim, c, false);
}
function finishChallenge(sim: Sim, c: Challenge, won: boolean) {
  const st = sim.st, t = town(st), d = CHALLENGES[c.kind];
  c.status = won ? 'won' : 'lost'; t.past.push(c); if (t.past.length > 12) t.past.shift(); t.challenge = undefined;
  if (won) {
    sim.income('Challenges', c.money); giveClips(sim, 1); st.reputation = clamp(st.reputation + 0.03, 0, 5);
    if (c.kind === 'crew') st.modifiers.push({ id: 'tv', label: 'Seen on television', until: st.day + 8, demand: 1.15 });
    sim.notify('milestone', `${d.title}: you did it!`, `£${c.money.toLocaleString()} and a gold carabiner.${c.kind === 'crew' ? ' The piece goes out tonight.' : ''}`);
    post(sim, { who: d.who, text: { coach: 'Rained off the hill, had a better time at the climbing gym.', school: 'Every single one of them wants to go back.', club: 'We have found our home for the year.', crew: 'Lovely place, lovely people, one very keen cat? No? Our mistake.', feast: 'Thirty is not so bad with this much food.' }[c.kind], tone: 1, likes: 40 + Math.round(st.reputation * 20) });
  } else {
    st.reputation = clamp(st.reputation - 0.01, 0, 5);
    sim.notify('warn', `${d.title}: not this time`, c.kind === 'crew' ? 'It was too untidy to film. A cleaner or two on shift would help next time.' : `${Math.min(c.done, c.need)} of ${c.need}. They still had a good day out.`);
  }
}
/** Progress from things the party's own members do. */
export function partyDid(sim: Sim, v: Visit | undefined, what: 'in' | 'climb') {
  const c = town(sim.st).challenge;
  if (!v || c?.status !== 'running' || v.party !== c.id) return;
  if ((what === 'in' && c.kind === 'coach') || (what === 'climb' && (c.kind === 'school' || c.kind === 'club'))) c.done++;
}

// ---------------------------------------------------------------- mystery reviewers
function reviewerLeaves(sim: Sim, p: Person, v: Visit) {
  const st = sim.st, t = town(st), ten = (x: number) => Math.round(clamp(x, 1, 10) * 2) / 2, s = v.sat, g = (k: string) => s[k] ?? 0;
  const climbed = [...v.climbed.keys()].map((id) => sim.routeById(id)?.r).filter((r) => !!r);
  const q = climbed.length ? climbed.reduce((m, r) => m + r!.quality * 0.65 + routeFreshness(r!, st.day) * 0.35, 0) / climbed.length : 0.25;
  const extras = ['coffee', 'pizza', 'shower', 'browse', 'recover', 'play'].filter((k) => sim.hasService(k)).length, decor = st.objects.reduce((m, o) => m + (OBJ_BY_ID[o.type].appeal ?? 0), 0);
  const scores: [string, number][] = [
    ['Welcome', ten(7.4 + g('staff') * 28 + g('queue') * 26)], ['Routes', ten(1.8 + q * 9.2)], ['Comfort', ten(8 + g('crowding') * 16 + g('facilities') * 8)],
    ['Cleanliness', ten(metric(st, 'cleanliness') * 10.4 - 0.4)], ['Extras', ten(3.2 + extras * 0.9 + Math.min(2, decor / 5) - (v.craves?.length ?? 0) * 0.5)],
  ];
  const overall = ten(scores.reduce((m, x) => m + x[1], 0) / 5), sorted = [...scores].sort((a, b) => b[1] - a[1]), best = sorted[0], worst = sorted[4];
  const praise: Record<string, string> = { Welcome: 'I was looked after from the moment I came through the door', Routes: 'The setting is a joy', Comfort: 'It’s simply a nice room to be in', Cleanliness: 'You could eat off the mats, though please don’t', Extras: 'There is plenty to do between climbs' };
  const moan: Record<string, string> = { Welcome: 'getting past reception took patience', Routes: 'the routes could do with a refresh', Comfort: 'it gets very crowded', Cleanliness: 'somebody should introduce it to a mop', Extras: 'there isn’t much besides the climbing' };
  t.draft = { day: st.day, mag: t.critic.mag, scores, overall, text: `${praise[best[0]]}. ${worst[1] >= 7.5 ? 'I looked hard for something to complain about and came up short.' : `My one gripe: ${moan[worst[0]]}.`}` };
  void p;
}
function publishReview(sim: Sim) {
  const st = sim.st, t = town(st), r = t.draft, c = t.critic, today = st.day + 1;
  if (r) {
    t.draft = undefined; t.reviews.push(r); if (t.reviews.length > 8) t.reviews.shift();
    const clips = r.overall >= 8 ? 2 : r.overall >= 6.5 ? 1 : 0; if (clips) giveClips(sim, clips);
    const demand = r.overall >= 8 ? 1.18 : r.overall >= 6.5 ? 1.08 : r.overall < 5 ? 0.93 : 0;
    if (demand) st.modifiers.push({ id: 'review', label: `${r.mag} review`, until: today + 9, demand });
    st.reputation = clamp(st.reputation + (r.overall - 6) * 0.02, 0, 5);
    sim.notify(r.overall >= 6.5 ? 'milestone' : r.overall < 5 ? 'warn' : 'info', `${r.mag} came to see you: ${r.overall}/10`, `“${r.text}”${clips ? ` You earned ${clips} gold carabiner${clips > 1 ? 's' : ''}.` : ''}`);
    t.critic = { next: today + sim.rng.int(8, 12), mag: sim.rng.pick(MAGAZINES.filter((m) => m !== r.mag)) };
  } else if (c.next < today) { c.next = today; c.who = undefined; }
  else if (!c.told && c.next - today <= 2) { c.told = true; sim.notify('info', 'A reviewer is about', `Word is that ${c.mag} is sending somebody in the next few days. They won’t say who they are.`); }
}

// ---------------------------------------------------------------- regulars with a goal
const FACE_LINES: Record<Face['goal'], (p: Person, x: string) => string> = {
  grade: (_p, x) => `Has been stuck for months. Wants to finish a ${x}, just once.`,
  people: () => 'New in town and doesn’t know a soul. Would like to make some friends here.',
  lead: () => 'Watches the lead wall every week. Would love to learn.',
  steady: () => 'Coming back after a long injury. Wants ten good, steady sessions.',
};
function newFace(sim: Sim) {
  const st = sim.st, t = town(st), open = t.faces.filter((f) => !f.done && !f.gone);
  if (open.length >= 3 || (open.length && !sim.rng.chance(0.22))) return;
  const pool = st.people.filter((p) => p.membership !== 'none' && p.age >= 16 && p.kind !== 'pro' && p.visits > 1 && !t.faces.some((f) => f.pid === p.id));
  if (!pool.length) return;
  const p = sim.rng.pick(pool), leadOk = !p.canLead && sim.has('r_lead') && st.walls.some((w) => WALL_BY_ID[w.type].discipline === 'lead');
  const goals: Face['goal'][] = ['grade', 'grade', 'people', 'steady']; if (leadOk) goals.push('lead', 'lead');
  const goal = sim.rng.pick(goals.filter((g) => !open.some((f) => f.goal === g)));
  const target = goal === 'grade' ? Math.max(2, Math.round(p.ability + 0.8)) : goal === 'people' ? 6 : goal === 'steady' ? 10 : 1;
  p.visitsPerWeek = Math.max(p.visitsPerWeek, 2.6);
  t.faces.push({ pid: p.id, name: p.name, goal, target, n: 0, since: st.day + 1, line: FACE_LINES[goal](p, gradeLabel(target, 'boulder')) });
}
export const faceOf = (sim: Sim, pid: number) => town(sim.st).faces.find((f) => f.pid === pid && !f.done && !f.gone);
export function faceDid(sim: Sim, p: Person | undefined, what: Face['goal'], x = 1) {
  const f = p && faceOf(sim, p.id); if (!f || f.goal !== what) return;
  if (what === 'grade') { if (x < f.target - 0.25) return; f.n = f.target; } else f.n += x;
  if (f.n < f.target) return;
  f.done = sim.st.day; p!.loyalty = 1; p!.satisfaction = clamp(p!.satisfaction + 0.25, 0, 1);
  giveClips(sim, 1); sim.st.reputation = clamp(sim.st.reputation + 0.03, 0, 5);
  const a = sim.agents.find((b) => b.personId === p!.id); if (a) { a.bubble = 'happy'; a.bubbleT = 8; sim.party = { x: a.x, z: a.z, n: (sim.party?.n ?? 0) + 1 }; }
  const how = { grade: `finished their ${gradeLabel(f.target, 'boulder')}`, people: 'has found their people', lead: 'has learned to lead', steady: 'is properly back' }[what];
  sim.notify('milestone', `${p!.name} ${how}!`, 'You helped a regular get there, and earned a gold carabiner.', a ? { x: a.x, z: a.z } : undefined);
  post(sim, { who: p!.name, pid: p!.id, text: { grade: 'IT WENT. I have told everyone I know and several people I don’t.', people: 'Six months ago I knew nobody here. Tonight we needed a bigger table.', lead: 'First lead! My knees are still going.', steady: 'Ten sessions, no pain. Thank you, all of you.' }[what], tone: 1, likes: 60 });
}

// ---------------------------------------------------------------- who gets on
const bondKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
function pairs(st: GameState, f: (a: Staff, b: Staff, k: string) => void) { for (let i = 0; i < st.staff.length; i++) for (let j = i + 1; j < st.staff.length; j++) f(st.staff[i], st.staff[j], bondKey(st.staff[i].id, st.staff[j].id)); }
export const together = (a: Staff, b: Staff) => a.shift === 'all' || b.shift === 'all' || a.shift === b.shift;
/** Some people simply click. It never changes, and it can't be seen, only noticed. */
function chemistry(a: Staff, b: Staff) {
  const [p, q] = a.id < b.id ? [a.id, b.id] : [b.id, a.id], h = Math.sin(p * 127.1 + q * 311.7) * 43758.5453, r = (h - Math.floor(h)) * 2 - 0.85, has = (t: string) => +a.traits.includes(t) + +b.traits.includes(t);
  let c = r * 0.75 + has('friendly') * 0.3; if (has('ambitious') === 2) c -= 0.5; if (has('meticulous') && has('laidback')) c -= 0.45; if (has('hardworking') && has('laidback')) c -= 0.2; if (has('laidback') === 2) c += 0.4;
  return clamp(c, -1, 1);
}
export function bondsOf(st: GameState, s: Staff) {
  const t = town(st), out: { s: Staff; v: number }[] = [];
  for (const o of st.staff) if (o !== s) { const v = t.bonds[bondKey(s.id, o.id)] ?? 0; if (Math.abs(v) >= 0.45) out.push({ s: o, v }); }
  return out.sort((a, b) => b.v - a.v);
}
/** Added to daily morale: working beside friends helps, working beside someone you can't stand doesn't. */
export const bondMorale = (st: GameState, s: Staff) => clamp(bondsOf(st, s).filter((b) => together(s, b.s)).reduce((m, b) => m + (b.v > 0 ? 0.004 : -0.006), 0), -0.012, 0.01);
function bondsDaily(sim: Sim) {
  const st = sim.st, t = town(st), live = new Set<string>();
  pairs(st, (a, b, k) => {
    live.add(k); const was = t.bonds[k] ?? 0;
    if (a.trainingUntil || b.trainingUntil) return;
    const v = t.bonds[k] = clamp(together(a, b) ? was + (chemistry(a, b) - was) * 0.09 : was * 0.985, -1, 1);
    if (was < 0.45 && v >= 0.45) post(sim, { who: st.gymName, text: `${a.name} (${ROLE_BY_ID[a.role].name.toLowerCase()}) and ${b.name} have started a very competitive lunchtime chess league.`, tone: 1 });
    if (was > -0.45 && v <= -0.45) sim.notify('warn', `${a.name} and ${b.name} aren’t getting on`, 'Different shifts would keep the peace. You can see who gets on by selecting somebody.');
  });
  for (const k of Object.keys(t.bonds)) if (!live.has(k)) delete t.bonds[k];
}
export function worstPair(st: GameState) {
  let w: { a: Staff; b: Staff; k: string; v: number } | null = null;
  pairs(st, (a, b, k) => { const v = town(st).bonds[k] ?? 0; if (v <= -0.45 && together(a, b) && (!w || v < w.v)) w = { a, b, k, v }; });
  return w as { a: Staff; b: Staff; k: string; v: number } | null;
}
export function easeBond(st: GameState, k: string, to: number) { town(st).bonds[k] = to; }

// ---------------------------------------------------------------- rivals & awards
export const threat = (st: GameState) => town(st).rivals.reduce((s, r) => s + Math.max(0, r.rep - st.reputation) * 0.035 * (1 - r.friend / 3), 0);
function rivalsDaily(sim: Sim) {
  const st = sim.st, t = town(st), rng = sim.rng;
  for (const r of t.rivals) { r.rep = clamp(r.rep + (r.aim - r.rep) * 0.04 + rng.gauss(0, 0.008), 0.5, 4.8); r.members = Math.round(r.members + (40 + r.rep * r.rep * 42 - r.members) * 0.05); }
  const want = 0.05 + threat(st); if (st.competitorPressure < want) st.competitorPressure = Math.min(want, st.competitorPressure + 0.006);
  if (!rng.chance(0.13)) return;
  const r = rng.pick(t.rivals), say = (news: string, tone: -1 | 0 | 1 = 0) => { r.news = news; post(sim, { who: r.name, text: news, tone }); };
  switch (rng.pick(['wall', 'cut', 'set', 'leak', 'hire'])) {
    case 'wall': r.aim = clamp(r.aim + 0.3, 0.8, 4.7); say('Our new wall is open. It leans quite a lot.'); break;
    case 'cut': if (r.price > 9) { r.price -= 2; if (r.friend < 2) st.competitorPressure = clamp(st.competitorPressure + 0.04, 0, 1); say(`Day passes now £${r.price}. Yes, really.`); } break;
    case 'set': r.aim = clamp(r.aim + 0.12, 0.8, 4.7); say('Full reset this weekend. Bring your good shoes.'); break;
    case 'leak': r.aim = clamp(r.aim - 0.35, 0.8, 4.7); say('Closed today: there is a puddle where the warm-up area was.'); st.modifiers.push({ id: 'rivalshut', label: `${r.name} is closed for repairs`, until: st.day + 3, demand: 1.08 }); break;
    case 'hire': r.price += 1; say('We’ve hired three new setters and a man who only does volumes.'); break;
  }
}
export const MEET_COST = 400;
/** Invite another gym over: a friendly evening, and one fewer place to worry about. */
export function meetRival(sim: Sim, id: number): Result {
  const st = sim.st, r = town(st).rivals.find((x) => x.id === id);
  if (!r) return { ok: false, reason: 'Not found' };
  if (st.day - r.met < 10) return { ok: false, reason: `You met up recently: try again in ${10 - (st.day - r.met)} days` };
  if (!sim.canAfford(MEET_COST)) return { ok: false, reason: 'Not enough money' };
  sim.expense('Marketing', MEET_COST); r.met = st.day; r.friend = Math.min(3, r.friend + 1);
  st.reputation = clamp(st.reputation + 0.02, 0, 5); st.modifiers.push({ id: 'meet', label: `Friendly with ${r.name}`, until: st.day + 4, demand: 1.07 });
  post(sim, { who: r.name, text: `Great evening with ${st.gymName}. They won the pull-up contest. We won the snacks.`, tone: 1, likes: 30 });
  return { ok: true };
}
function awardsNight(sim: Sim) {
  const st = sim.st, t = town(st), rng = sim.rng;
  if ((st.day + 1) % AWARD_EVERY !== 0) return;
  const helped = t.faces.filter((f) => f.done !== undefined && f.done > st.day - 28).length;
  const mine: Record<string, number> = {
    setting: metric(st, 'route_quality') * 0.55 + metric(st, 'freshness') * 0.45, welcome: metric(st, 'satisfaction'), clean: metric(st, 'cleanliness') * 0.82,
    community: clamp(0.3 + (st.repFactors.community ?? 0) * 0.45 + helped * 0.09 + (rule(sim, 'community') ? 0.06 : 0), 0, 1), gym: 0.14 + (st.reputation / 5) * 0.78,
  };
  const night: AwardNight = { day: st.day + 1, season: seasonName(st.day), results: [], clips: 0, money: 0 };
  for (const a of AWARDS) {
    const list = [{ name: st.gymName, score: clamp(mine[a.id], 0, 1), you: true }, ...t.rivals.map((r) => ({ name: r.name, score: clamp(0.14 + (r.rep / 5) * 0.72 + (r.style === a.id ? 0.09 : 0) + (a.id === 'gym' ? 0.03 : rng.range(-0.05, 0.05)), 0, 0.97), you: undefined as boolean | undefined }))].sort((x, y) => y.score - x.score);
    night.results.push({ id: a.id, list });
    if (list[0].you) { night.clips += a.id === 'gym' ? 2 : 1; night.money += (a.id === 'gym' ? 800 : 400) * st.grade; if (a.id === 'gym') st.modifiers.push({ id: 'gymofseason', label: 'Gym of the Season', until: st.day + AWARD_EVERY + 1, demand: 1.1 }); }
  }
  if (night.money) sim.income('Awards', night.money); if (night.clips) giveClips(sim, night.clips);
  t.awards.push(night); if (t.awards.length > 6) t.awards.shift(); t.show = true;
  const won = night.results.filter((r) => r.list[0].you).length;
  sim.notify(won ? 'milestone' : 'info', AWARD_NAME, won ? `You won ${won} award${won > 1 ? 's' : ''}!` : 'No wins this time. The results show how close you came.');
}

// ---------------------------------------------------------------- speakers
export function announce(sim: Sim, text: string) { sim.tannoy = { text, n: (sim.tannoy?.n ?? 0) + 1 }; sim.sound('chime', 0, 0); }
function tannoyTick(sim: Sim) {
  const st = sim.st, t = town(st);
  if (st.minute >= DAY_CLOSE - 30) { if (sim.closing !== st.day && sim.occupancyNow) { sim.closing = st.day; announce(sim, TANNOY.close[0]); } return; }
  if (st.minute < sim.nextTannoy || !sim.staffOnDuty('reception').length || !sim.occupancyNow) return;
  if (sim.nextTannoy) {
    const w = t.weather[0], extra = [...(w === 'rain' || w === 'storm' ? TANNOY.rain : w === 'heat' ? TANNOY.heat : w === 'snow' ? TANNOY.snow : []), ...(sim.occupancyNow > gymCapacity(sim) * 0.8 ? TANNOY.busy : [])];
    announce(sim, extra.length && sim.rng.chance(0.4) ? sim.rng.pick(extra) : sim.rng.pick(TANNOY.any.filter((q) => q !== sim.tannoy?.text)));
  }
  sim.nextTannoy = st.minute + sim.rng.range(150, 260);
}

// ---------------------------------------------------------------- hooks
/** A visitor walks in: one of them, now and then, is writing about it. */
export function greet(sim: Sim, p: Person, v: Visit) {
  const c = town(sim.st).critic;
  if (c.next === sim.st.day && c.who === undefined && p.age >= 22 && v.classId === undefined && !v.event && !v.pro && !v.party && sim.st.minute > 10 * 60) { c.who = p.id; v.critic = true; v.budget = Math.max(v.budget, 120); }
}
/** The visit is over: house rules and rewards are felt here, then maybe written about. */
export function beforeScore(sim: Sim, a: Agent, p: Person, v: Visit) {
  const st = sim.st, has = (o: string) => st.objects.some((x) => x.type === o);
  if (rule(sim, 'liquid')) sat(v, 'cleanliness', 0.012);
  const early = v.arriveMin < 720, late = v.arriveMin > 1020;
  if (rule(sim, 'liquid') && p.ability > 6) sat(v, 'fun', -0.02);
  if (rule(sim, 'quiet') && early) sat(v, 'atmosphere', p.social > 0.65 ? -0.02 : 0.025);
  if (rule(sim, 'playlist') && late) sat(v, 'atmosphere', p.social > 0.5 ? 0.03 : -0.02);
  if (rule(sim, 'packed')) sat(v, 'facilities', 0.02); if (rule(sim, 'shoes')) sat(v, 'facilities', -0.006); if (rule(sim, 'phones')) sat(v, 'social', 0.02);
  if (rule(sim, 'brush') && (p.kind === 'beginner' || p.kind === 'family')) sat(v, 'fun', -0.012);
  if (has('gym_cat')) sat(v, 'atmosphere', 0.015); if (has('mirrorball') && late && p.social > 0.5) sat(v, 'atmosphere', 0.02); if (has('reef') && (v.sat.queue ?? 0) < 0) sat(v, 'queue', -v.sat.queue! * 0.35);
  if (st.town?.protest?.on === st.day && !st.town.protest.convert) sat(v, 'atmosphere', -0.02);
  if (st.town?.leak) sat(v, 'cleanliness', -0.02 - 0.01 * Math.min(3, st.town.leak.worse));
  if (st.town?.weather[0] === 'snow') sat(v, 'atmosphere', 0.03);
  void a;
}
export function afterVisit(sim: Sim, a: Agent, p: Person, v: Visit, s: number) {
  if (v.critic) reviewerLeaves(sim, p, v);
  if (s > 0.6) faceDid(sim, p, 'steady');
  sim.footfall.mark(a.x, a.z, s > 0.68 ? 0.2 : s < 0.5 ? -0.3 : 0);
  postAfterVisit(sim, a, p, v, s);
}
// ---------------------------------------------------------------- the roof
const wetDay = (st: GameState) => WEATHER[town(st).weather[0]].wet === 1;
/** Bigger roofs cost more to mend, and so do holes that have been left. */
export function roofCosts(st: GameState) {
  const area = st.lot.owned.filter(Boolean).length * st.lot.plotSize ** 2, k = 1 + 0.3 * (town(st).leak?.worse ?? 0), r = (v: number) => Math.round((v * k) / 50) * 50;
  return { repair: r(1200 + area * 2.2), patch: r(300 + area * 0.45) };
}
function springLeak(sim: Sim) {
  const st = sim.st, t = town(st), nav = sim.nav, spots: { x: number; z: number; b: number }[] = [];
  for (let i = 0; i < 160 && spots.length < 14; i++) {
    const x = sim.rng.int(2, st.lot.w - 3) + 0.5, z = sim.rng.int(2, st.lot.h - 3) + 0.5, f = sim.footfall.at(x, z);
    if (!sim.footfall.owned(f)) continue;
    let ok = true; for (let dx = -1.5; dx <= 1.5 && ok; dx += 0.5) for (let dz = -1.5; dz <= 1.5; dz += 0.5) if (!nav.walkableW(x + dx, z + dz) || nav.heightAt(x + dx, z + dz) !== nav.heightAt(x, z)) { ok = false; break; }
    if (ok) spots.push({ x, z, b: sim.footfall.busy[f] });
  }
  if (!spots.length) return;
  const at = spots.sort((p, q) => p.b - q.b)[0], again = t.roof?.patched, c = (t.leak = { x: at.x, z: at.z, since: st.day, worse: 0 }, roofCosts(st)); t.roof = { sound: 0 };
  st.dilemmas = st.dilemmas.filter((d) => d.defId !== 'leak');
  st.dilemmas.unshift({ id: st.nextId++, defId: 'leak', expires: st.day + 2, title: again ? 'The patch has given way' : 'The roof is leaking', body: again ? 'Last time’s repair has met a proper downpour and lost. Water is coming through again.' : 'The rain has found its way in, and there’s a puddle spreading across the floor.', options: [
    { label: 'Get the roofers in', effect: 'repair', detail: `£${c.repair.toLocaleString()}. Done properly, and good for a long while.` },
    { label: 'Patch it', effect: 'patch', detail: `£${c.patch.toLocaleString()}. Stops the drip, but it may not survive the next heavy rain.` },
    { label: 'Put a bucket under it', effect: 'bucket', detail: 'Free. Floors get dirty, people notice, and the hole gets bigger every wet day.' },
  ] });
  sim.notify('warn', 'The roof is leaking', 'Water is coming in. Have a look and decide what to do about it.', { x: at.x, z: at.z });
}
export function fixRoof(sim: Sim, how: string) {
  const st = sim.st, t = town(st); if (!t.leak) return { ok: false, reason: 'The roof is fine' };
  if (how === 'repair' || how === 'patch') {
    const cost = roofCosts(st)[how]; if (!sim.canAfford(cost)) { t.leak.bucket = true; return { ok: false, reason: 'You can’t afford that yet, so there’s a bucket under it for now' }; }
    sim.expense('Repairs', cost); t.leak = undefined; t.roof = how === 'repair' ? { sound: st.day + 60 } : { patched: true, sound: st.day + 2 };
    sim.notify('good', how === 'repair' ? 'The roof is sound again' : 'Patched, for now', how === 'repair' ? 'The roofers have gone and the floor is drying out.' : 'It’s holding. Keep an eye on the forecast.');
  } else t.leak.bucket = true;
  st.dilemmas = st.dilemmas.filter((d) => d.defId !== 'leak');
  return { ok: true };
}
function roofTick(sim: Sim) {
  const st = sim.st, t = town(st); if (!wetDay(st)) return;
  if (t.leak) {
    if (Math.floor(st.minute) % 15 === 0) { st.floorDirt = clamp(st.floorDirt + (t.leak.bucket ? 0.0015 : 0.004), 0, 1); if (sim.occupancyNow > 3) sim.footfall.mark(t.leak.x, t.leak.z, -0.25); }
    return;
  }
  // once per opening day at most, some time between mid-morning and early evening
  if (st.day < 5 || st.day < (t.roof?.sound ?? 0) || st.minute < 600 || st.minute > 1080 || sim.occupancyNow < 2) return;
  const odds = t.weather[0] === 'storm' ? 0.26 : 0.09; if (sim.rng.chance((t.roof?.patched ? odds * 1.8 : odds) / 480)) springLeak(sim);
}
export function townTick(sim: Sim) {
  const st = sim.st, m = Math.floor(st.minute), t = town(st);
  sim.footfall.tick(); challengeTick(sim); tannoyTick(sim); roofTick(sim); visitorsTick(sim);
  for (const a of sim.agents) {
    const v = (a.ai as AgentAI).visit; if (!v || a.kind !== 'customer') continue;
    // remind the player now and then, but only about what the whole room is asking for
    if (!a.want && v.craves?.length && !a.climb && !a.bubble && sim.rng.chance(0.055)) { const w = t.themes.find((q) => v.craves!.includes(q)); if (w) { a.want = w; a.wantT = 9; } }
  }
  if (m % 10 === 0) reviewNeeds(sim);
  // people walk the weather in with them
  if (m % 30 === 0 && WEATHER[t.weather[0]].wet) st.floorDirt = clamp(st.floorDirt + 0.0045 * WEATHER[t.weather[0]].wet, 0, 1);
}
/** Last thing at night, before the calendar turns. */
export function townDaily(sim: Sim) {
  const st = sim.st, t = town(st);
  if (rule(sim, 'packed')) st.floorDirt = clamp(st.floorDirt + 0.012, 0, 1);
  for (const [id, n] of Object.entries(t.needs)) { n.before = Math.round(n.before * 0.3 + n.today); n.today = 0; if (!n.before) delete t.needs[id]; }
  for (const f of t.faces) if (!f.done && !f.gone && sim.persons.get(f.pid)?.membership === 'none') { f.gone = true; }
  t.faces = t.faces.filter((f) => !f.gone); if (t.faces.length > 16) t.faces.splice(t.faces.findIndex((f) => f.done), 1);
  if (sim.persons.size && t.critic.next === st.day && !t.draft) t.critic.who = undefined;
  bondsDaily(sim); publishReview(sim); rivalsDaily(sim); newFace(sim); awardsNight(sim); offerChallenge(sim); visitorsDaily(sim); sponsorsDaily(sim); happeningsDaily(sim);
  if (t.leak) { if (wetDay(st)) t.leak.worse = Math.min(4, t.leak.worse + 1); if (!st.dilemmas.some((d) => d.defId === 'leak')) t.leak.bucket = true; }
  t.weather.shift(); while (t.weather.length < 4) t.weather.push(rollWeather(st.day + 1 + t.weather.length, sim.rng, t.weather.at(-1)));
  sim.footfall.night(); sim.nextTannoy = 0;
  void isWeekend; void RULES; void CRAVINGS;
}
