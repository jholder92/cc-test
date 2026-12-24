// Keeps the days lively: first steps with a small reward, moments worth stopping to watch, and
// news that arrives through the day instead of all at once in the morning.
import type { Sim } from './sim';
import type { Agent } from './agentTypes';
import type { GameMessage, GameState, Person } from './types';
import { DAY_CLOSE, DAY_OPEN } from './types';
import { CRAVING_BY_ID } from '../content/town';
import { gradeLabel } from '../climbing/grades';
import type { Route } from '../climbing/routes';
import { activeMembers, checkGoals, raiseDilemma } from './progress';
import { playTick, snap, stoke } from './play';
import { friendAgent, friendName } from './friends';
import { giveClips, needScore, town } from './town';
import { disasterOn, disasterTick, planDisaster } from './disasters';
import { objectsProviding } from './layout';

// ---------------------------------------------------------------- first steps
export interface Step { id: string; label: string; tip: string; /** the same in the words of the classic menus */ old?: string; pay: number; done: (s: Sim) => boolean }
export const STEPS: Step[] = [
  { id: 'top', label: 'Watch a climber top out', tip: 'Follow a climber up. They’ll get there.', pay: 100, done: (s) => s.st.stats.totalSends > 0 },
  { id: 'drink', label: 'Give people a drink', tip: 'A water fountain is the quickest answer.', old: 'Build, then Services: a water fountain is the quickest answer.', pay: 250, done: (s) => objectsProviding(s.st, 'water').length + objectsProviding(s.st, 'coffee').length > 0 },
  { id: 'routes', label: 'Set some fresh routes', tip: 'Click a wall and choose “Reset”. Your setter does the rest.', pay: 300, done: (s) => s.st.stats.routesSet > 0 || s.st.setterQueue.length > 0 },
  { id: 'clean', label: 'Hire a cleaner', tip: 'Chalk gets everywhere.', old: 'Staff, then Hire. Chalk gets everywhere.', pay: 250, done: (s) => s.st.staff.some((x) => x.role === 'cleaner') },
  { id: 'v25', label: 'Welcome 25 visitors', tip: 'They’ll come. Keep the doors open.', pay: 300, done: (s) => s.st.stats.totalVisitors >= 25 },
  { id: 'wall', label: 'Build another wall', tip: 'More walls, more climbing, happier people.', old: 'Wall Editor, bottom left.', pay: 600, done: (s) => s.st.walls.length > (s.st.flags.startWalls ?? 0) },
  { id: 'reply', label: 'Reply to a complaint on Instagrip', tip: 'Press Reply under a grumble. If there isn’t one yet, check back later.', old: 'Open Your town, then the Instagrip tab, and press Reply on a complaint. If there isn’t one yet, check back later.', pay: 150, done: (s) => (s.st.counters.replies ?? 0) > 0 },
  { id: 's100', label: 'See 100 routes finished', tip: 'More walls means more climbing.', pay: 400, done: (s) => s.st.stats.totalSends >= 100 },
  { id: 'class', label: 'Book a class or an event', tip: 'Classes turn visitors into members. Events fill the room.', old: 'Manage, then Classes or Events.', pay: 400, done: (s) => s.st.classes.length + s.st.events.length > 0 },
  { id: 'join', label: 'Sign up 5 new members', tip: 'Happy visitors join on their way out.', pay: 500, done: (s) => activeMembers(s.st) >= (s.st.flags.startMembers ?? 0) + 5 },
];
export const STEP_BY_ID: Record<string, Step> = Object.fromEntries(STEPS.map((s) => [s.id, s]));
/** The three to show at the moment. */
export const stepsNow = (st: GameState) => (st.steps ?? []).slice(0, 3).map((id) => STEP_BY_ID[id]).filter(Boolean);
export function startSteps(st: GameState) {
  st.flags.startWalls = st.walls.length; st.flags.startMembers = activeMembers(st);
  const s = { st } as unknown as Sim; st.steps = STEPS.filter((x) => !x.done(s)).map((x) => x.id);
}
function stepTick(sim: Sim) {
  const st = sim.st; if (!st.steps?.length) return;
  for (const s of stepsNow(st)) {
    if (!s.done(sim)) continue;
    st.steps = st.steps.filter((id) => id !== s.id); st.flags.stepsDone = (st.flags.stepsDone ?? 0) + 1;
    const clip = st.flags.stepsDone % 3 === 0; if (clip) giveClips(sim, 1);
    sim.income('Milestones', s.pay);
    sim.notify('milestone', `Done: ${s.label[0].toLowerCase()}${s.label.slice(1)}`, `£${s.pay}${clip ? ' and a gold carabiner' : ''} for you.${st.steps.length ? ` Next up: ${STEP_BY_ID[st.steps[0]].label.toLowerCase()}.` : ' That’s the basics done. It’s all yours now.'}`);
    return; // one at a time, so each gets its moment
  }
}

// ---------------------------------------------------------------- news through the day
type News = Pick<GameMessage, 'kind' | 'title' | 'body' | 'focus'>;
/** Overnight news waits here. True if it was kept back. */
export function keepBack(sim: Sim, n: News) { if (!sim.night || n.kind === 'bad' || n.kind === 'warn') return false; (sim.st.news ??= []).push(n); return true; }
function newsTick(sim: Sim) {
  const st = sim.st, q = st.news; if (!q?.length || st.minute < sim.nextNews) return;
  if (st.minute < DAY_OPEN + 40 && st.day > 0) return;
  const n = q.shift()!; sim.notify(n.kind, n.title, n.body, n.focus);
  sim.nextNews = st.minute + Math.max(12, Math.min(95, (DAY_CLOSE - 120 - st.minute) / Math.max(1, q.length)) * sim.rng.range(0.75, 1.1));
}

// ---------------------------------------------------------------- moments
const early = (st: GameState) => st.day < 10;
/** Something small and true just happened. Shown if it hasn't been busy. */
export function moment(sim: Sim, key: string, title: string, body: string, at?: { x: number; z: number }, every = 240) {
  const st = sim.st, now = st.day * 1440 + st.minute;
  if (now < (sim.momentAt.get(key) ?? -1) || now < sim.lastNews + (early(st) ? 22 : 60)) return false;
  sim.momentAt.set(key, now + every * (early(st) ? 1 : 3)); sim.notify('good', title, body, at); return true;
}
export function onTop(sim: Sim, a: Agent, p: Person, r: Route, hard: number) {
  const at = { x: a.x, z: a.z }, name = gradeLabel(r.grade, r.discipline);
  if (sim.dayTop !== sim.st.day) { sim.dayTop = sim.st.day; if (moment(sim, 'first', `First to the top today: ${p.name}`, `${r.name}, ${name}. The day has properly started.`, at, 600)) return; }
  if (hard > 1 && p.ability > 3) snap(sim, `${p.name}, ${name}`, a.x, 2, a.z, 6);
  if (hard > 0.5) moment(sim, 'best', `${p.name} just did their hardest climb`, `${r.name}, ${name}. They’re going to be talking about it all week.`, at, 200);
  else if (p.friend) moment(sim, 'friend' + p.friend, `${p.name} finished ${r.name}`, p.friend === 'puffer' ? 'And is grinning about it, obviously.' : 'And is now asking about lunch.', at, 420);
}
export function onJoin(sim: Sim, p: Person, at?: { x: number; z: number }) {
  stoke(sim, 0.05);
  const n = activeMembers(sim.st); moment(sim, 'join', `${p.name} has joined`, `That’s ${n} members. ${sim.rng.pick(['They’ve already asked for a locker.', 'They took a photo of the membership card.', 'They want to know what time you open tomorrow.', 'They’re bringing a friend next week.'])}`, at, 100);
}
/** If nothing has happened for a while, look around the room and mention something useful. */
function lookAround(sim: Sim) {
  const st = sim.st, now = st.day * 1440 + st.minute, quiet = now - sim.lastNews;
  if (sim.occupancyNow < 1 || quiet < (early(st) ? 75 : 260)) return;
  const t = town(st), top = Object.entries(t.needs).filter(([, n]) => needScore(n) >= 2).sort((a, b) => needScore(b[1]) - needScore(a[1]));
  const ways: (() => boolean)[] = [];
  for (const [id, n] of top.slice(0, 3)) { const c = CRAVING_BY_ID[id]; if (c && n.today > 1) ways.push(() => moment(sim, 'want' + id, `${n.today} people have asked: ${c.name.toLowerCase()}`, c.fix, undefined, 900)); }
  const hot = st.walls.flatMap((w) => w.routes.map((r) => ({ w, r }))).sort((a, b) => b.r.stats.climbsToday - a.r.stats.climbsToday)[0];
  if (hot && hot.r.stats.climbsToday >= 4) ways.push(() => moment(sim, 'hot', `Everybody wants a go on ${hot.r.name}`, `${hot.r.stats.climbsToday} tries today at ${gradeLabel(hot.r.grade, hot.r.discipline)}. Your setter is pretending not to be pleased.`, { x: hot.w.x + 1, z: hot.w.z + 1 }, 900));
  const people = sim.agents.filter((a) => a.kind === 'customer' && a.visible), newbie = people.find((a) => { const p = sim.persons.get(a.personId); return p && p.kind === 'beginner' && p.visits <= 1; });
  if (newbie) ways.push(() => moment(sim, 'newbie', `${sim.persons.get(newbie.personId)!.name} has never climbed before`, sim.rng.pick(['They’re very excited, and their shoes are on the wrong feet.', 'They’ve read the safety sign twice and photographed it once.', 'They asked which wall is “the easy one”. Somebody kind showed them.']), { x: newbie.x, z: newbie.z }, 700));
  const kids = people.filter((a) => (sim.persons.get(a.personId)?.age ?? 99) < 13); if (kids.length > 1) ways.push(() => moment(sim, 'kids', 'The small people have taken over', `${kids.length} children, one wall, no fear at all.`, { x: kids[0].x, z: kids[0].z }, 900));
  const a = friendAgent(sim, 'puffer'), b = friendAgent(sim, 'flight');
  if (a && b) ways.push(() => moment(sim, 'pals', ...sim.rng.pick<[string, string]>([[`${friendName(st, 'flight')} is telling a story`, 'It has been going for an hour and there’s a boat in it now.'], [`${friendName(st, 'puffer')} has made a new friend`, 'It’s a dog, outside. They’re very happy together.'], ['Your friends are having a lovely time', 'They’ve been here for ages and show no sign of leaving.'], [`${friendName(st, 'puffer')} and ${friendName(st, 'flight')} have a bet on`, 'Whoever falls off first is buying lunch.']]), { x: a.x, z: a.z }, 500));
  const up = people.filter((q) => q.climb && q.anim === 'climb').map((q) => ({ q, r: sim.routeById(q.climb!.routeId)?.r })).filter((x) => x.r).sort((x, y) => y.r!.grade - x.r!.grade)[0];
  if (up && up.r!.grade > 3) ways.push(() => moment(sim, 'watch', `${sim.persons.get(up.q.personId)?.name ?? 'Somebody'} is on ${up.r!.name}`, `${gradeLabel(up.r!.grade, up.r!.discipline)}, and the whole mat has gone quiet to watch.`, { x: up.q.x, z: up.q.z }, 420));
  const desk = sim.staffOnDuty('reception')[0]; if (desk && people.length > 3) ways.push(() => moment(sim, 'desk', `${st.staff.find((x) => x.id === desk.staffId)?.name ?? 'Reception'} has learned another ${sim.rng.int(4, 9)} names`, 'Regulars have started leaving biscuits on the desk.', undefined, 1600));
  const regular = people.map((q) => sim.persons.get(q.personId)).find((p) => p && !p.friend && p.membership !== 'none' && p.visits > 30); if (regular) ways.push(() => moment(sim, 'regular', `${regular.name} is in again`, `Visit number ${regular.visits}. They have a favourite hook for their coat.`, undefined, 700));
  const pair = people.filter((q) => q.anim === 'talk'); if (pair.length > 1) ways.push(() => moment(sim, 'chat', 'Two people are explaining a move to each other', 'There’s a lot of pointing, and one of them is miming a heel hook.', { x: pair[0].x, z: pair[0].z }, 700));
  if (st.floorDirt > 0.22 && !st.staff.some((s) => s.role === 'cleaner')) ways.push(() => moment(sim, 'chalk', 'You can write your name in the chalk', 'Somebody has. A cleaner would sort this out.', undefined, 1500));
  // smaller things, so a quiet afternoon still has something to look at
  const puff = friendAgent(sim, 'puffer'), nm = (q: (typeof people)[number]) => sim.persons.get(q.personId)?.name ?? 'Somebody', at = (q: (typeof people)[number]) => ({ x: q.x, z: q.z });
  if (t.lamb !== undefined && t.lamb >= st.day && puff) ways.push(() => moment(sim, 'lamb', 'The lamb is watching the climbing', sim.rng.pick(['It has seen goats do this and isn’t impressed.', 'It’s keeping to the edge of the mat, which is more than some people manage.', 'It has eaten part of a leaflet about membership.']), at(puff), 300));
  const sitting = people.find((q) => q.anim === 'sit'); if (sitting) ways.push(() => moment(sim, 'rest', `${nm(sitting)} is having one last go`, 'They said that three goes ago.', at(sitting), 500));
  const climber = people.find((q) => q.anim === 'climb'); if (climber) ways.push(() => moment(sim, 'talking', `${nm(climber)} is talking to the wall`, 'It’s mostly encouragement. The wall hasn’t answered.', at(climber), 600));
  if (people.length && people.length <= 4) ways.push(() => moment(sim, 'calm', 'A quiet spell', 'A good time to set a route or move the furniture. The evening crowd usually turns up from five.', undefined, 800));
  if (st.scenarioId === 'arch') ways.push(() => moment(sim, 'train', 'A train went over the arch', 'Everything rattled a bit. Nobody let go.', undefined, 500));
  while (ways.length) { const i = sim.rng.int(0, ways.length - 1); if (ways.splice(i, 1)[0]()) return; }
}
function record(sim: Sim) {
  const st = sim.st, n = sim.occupancyNow, was = st.flags.busiest ?? 9;
  if (n >= was + 4 && moment(sim, 'busy', `Busiest yet: ${n} people in`, n > 25 ? 'It’s properly buzzing in here.' : 'It’s starting to feel like a real place.', undefined, 60)) st.flags.busiest = n;
}

// ---------------------------------------------------------------- decisions
/** Which decision turns up today, and when. The first few days on level one are planned. */
export function planDay(sim: Sim) {
  planDisaster(sim); const st = sim.st; st.flags.dlMin = 0; st.flags.dlId = 0; sim.nextNews = 0;
  const from = Math.max(st.minute, DAY_OPEN);
  if (st.scenarioId === 'arch' && st.day === 0) st.flags.dlMin = Math.round(DAY_OPEN + sim.rng.range(120, 250));
  else if (st.day === 1) st.flags.dlMin = Math.round(sim.rng.range(11 * 60, 18 * 60));
  else if (sim.rng.chance(st.day < 4 ? 0.8 : st.day < 14 ? 0.42 : 0.26)) st.flags.dlMin = Math.round(sim.rng.range(Math.max(from + 60, 10 * 60), 19 * 60));
}
function decisionTick(sim: Sim) {
  const st = sim.st; if (!st.flags.dlMin || st.minute < st.flags.dlMin || st.minute > DAY_CLOSE - 60) return;
  // the first day has two: whatever turns up, turns up
  const again = st.day === 0 && !st.flags.dl2; if (st.day === 0) st.flags.dl2 = 1;
  st.flags.dlMin = again ? Math.round(sim.rng.range(14.5 * 60, 17 * 60)) : 0; raiseDilemma(sim);
}

/** The lamb is petted by whoever is near it. */
function visitors(sim: Sim) {
  const st = sim.st, t = town(st);
  for (const id of ['puffer', 'flight'] as const) {
    const key = 'met_' + id, a = !st.flags[key] ? friendAgent(sim, id) : undefined; if (!a) continue; st.flags[key] = 1;
    const other = id === 'puffer' && !st.flags.met_flight ? friendAgent(sim, 'flight') : undefined; if (other) st.flags.met_flight = 1;
    sim.notify('good', `${friendName(st, id)}${other ? ` and ${friendName(st, 'flight')} have` : ' has'} dropped in`, `${other ? 'Two old friends' : 'An old friend'}, just passing. Click on them to say hello, or to change their name${other ? 's' : ''}.`, { x: a.x, z: a.z });
  }
  if (t.lamb === undefined || t.lamb < st.day) return;
  const a = friendAgent(sim, 'puffer'); if (!a || !sim.rng.chance(0.3)) return;
  const near = sim.agents.filter((b) => b.kind === 'customer' && !b.climb && !b.bubble && b.visible && Math.hypot(b.x - a.x, b.z - a.z) < 4.5);
  if (near.length) { const b = sim.rng.pick(near), v = (b.ai as any).visit; b.bubble = 'love'; b.bubbleT = 4; if (v) v.sat.atmosphere = Math.min(0.2, (v.sat.atmosphere ?? 0) + 0.02); }
}

export function paceTick(sim: Sim) {
  const m = Math.floor(sim.st.minute);
  disasterTick(sim); const on = disasterOn(sim); if (sim.alarm) return;
  stepTick(sim); playTick(sim); if (!on && !sim.crisis) decisionTick(sim); newsTick(sim); visitors(sim); record(sim);
  if (m % 10 === 0) checkGoals(sim);
  if (m % 5 === 0) lookAround(sim);
}
