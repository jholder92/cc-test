// The people who work here. Three numbers, one job each:
//   skill   how good their work is (training and experience raise it)
//   energy  how tired they are (breaks, somewhere to sit, and shorter days bring it back)
//   mood    how they feel about the job; it drifts towards the sum of the reasons below,
//           and happy people simply get more done
import type { GameState, Staff, StaffRole } from './types';
import type { Sim } from './sim';
import type { Agent } from './agentTypes';
import { ROLE_BY_ID } from '../content/progression';
import { clamp } from '../util/math';
import { bondsOf, together } from './town';
import { OBJ_BY_ID } from '../content/objects';

export type Need = 'pay' | 'break' | 'rest' | 'clash';
export interface Feeling { id: string; v: number; text: string; need?: Need }

/** What somebody this good would be paid elsewhere. */
export const goingRate = (s: Staff, skill = s.skill) => Math.round(ROLE_BY_ID[s.role].baseSalary * (0.75 + skill * 0.6));
/** What would keep them happy: ambitious people expect a little more. */
export const askingRate = (s: Staff) => Math.round(goingRate(s) * (s.traits.includes('ambitious') ? 1.05 : 1));

const seats = (st: GameState) => st.objects.reduce((n, o) => n + (OBJ_BY_ID[o.type].provides.includes('staffrest') ? OBJ_BY_ID[o.type].capacity ?? 2 : 0), 0);
export const staffSeats = seats;
export const boss = (st: GameState) => st.staff.filter((s) => s.role === 'manager' && !(s.trainingUntil && s.trainingUntil > st.day)).sort((a, b) => b.skill - a.skill)[0];

const BASE = 0.64;
/** Everything that makes up somebody's mood, biggest first. What's left over is an ordinary day at work. */
export function feelings(st: GameState, s: Staff): Feeling[] {
  const out: Feeling[] = [], add = (id: string, v: number, text: string, need?: Need) => out.push({ id, v: v < 0 && s.traits.includes('laidback') ? v * 0.6 : v, text, need });
  const ask = askingRate(s), k = s.salary / ask - 1, gap = Math.abs(ask - s.salary);
  if (k < -0.03) add('pay', Math.max(-0.32, k * 1.3 - 0.04), `Paid £${gap} a day under the going rate`, 'pay');
  else if (k > 0.03) add('pay', Math.min(0.12, k * 1.2), `Paid £${gap} a day over the going rate`);
  else add('pay', 0, 'Paid fairly');
  const rest = s.rest ?? { ok: 0, no: 0 };
  if (!seats(st)) add('break', -0.16, 'Nowhere to sit down for a break', 'break');
  else if (rest.no > rest.ok) add('break', -0.11, 'The staff room was full at break time', 'break');
  else add('break', 0.1, 'Proper breaks in the staff room');
  const worn = s.worn ?? 0;
  if (worn > 0.25) add('tired', -0.08 - 0.16 * clamp((worn - 0.25) * 1.8, 0, 1), worn > 0.55 ? 'Worn out for most of the day' : 'Tired for a good part of the day', 'rest');
  const near = bondsOf(st, s).filter((b) => together(s, b.s)), pals = near.filter((b) => b.v > 0), foes = near.filter((b) => b.v < 0);
  if (pals.length) add('friends', Math.min(0.1, pals.length * 0.06), `Works with a friend, ${pals[0].s.name}`);
  if (foes.length) add('clash', Math.max(-0.2, foes.length * -0.12), `Doesn’t get on with ${foes[0].s.name}`, 'clash');
  const m = s.role === 'manager' ? undefined : boss(st);
  if (m) add('boss', 0.03 + m.skill * 0.07, `${m.name} is a good manager`);
  if (st.unlocks.includes('r_hr')) add('career', 0.06, 'Can see a career here');
  const name = clamp((st.reputation - 2) * 0.03, -0.04, 0.09);
  if (name > 0.015) add('gym', name, 'Proud to work here'); else if (name < -0.015) add('gym', name, 'Hoping the gym makes a name for itself');
  return out.sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
}
/** Where their mood is heading if nothing changes. */
export const moodAhead = (st: GameState, s: Staff) => clamp(BASE + feelings(st, s).reduce((m, f) => m + f.v, 0), 0, 1);
/** The one thing they'd ask for, if there is one. */
/** When people on a part day come in and go home. They set off for work a little early. */
export const LATE_IN = 14 * 60 + 30, EARLY_OUT = 15 * 60;
export const working = (s: Staff, minute: number) => (s.shift === 'late' ? minute >= LATE_IN - 10 : s.shift !== 'early' || minute < EARLY_OUT);
/** Anybody whose hours have come round, and who isn't here or on a course, comes in. */
export function clockIn(sim: Sim) {
  const st = sim.st; if (st.minute > 22 * 60) return;
  for (const s of st.staff) if (working(s, st.minute) && !(s.trainingUntil && s.trainingUntil > st.day) && !sim.staffAgent(s.id)) sim.spawnStaff(s);
}
export const asks = (st: GameState, s: Staff): Feeling | undefined => (s.trainingUntil && s.trainingUntil > st.day ? undefined : feelings(st, s).find((f) => f.need && f.v <= -0.07));
export const moodWord = (m: number) => (m > 0.8 ? 'Loves it here' : m > 0.6 ? 'Happy' : m > 0.42 ? 'Getting by' : m > 0.3 ? 'Fed up' : 'Thinking of leaving');

/** How much gets done, next to an ordinary day: mood, tiredness, and whether anybody is in charge. */
export function drive(sim: Sim, s: Staff, tired = true) {
  const m = s.role === 'manager' ? undefined : boss(sim.st);
  return (0.82 + 0.3 * s.morale) * (tired ? 1 - 0.22 * s.fatigue : 1) * (m ? 1.03 + m.skill * 0.05 : 1);
}

// ------------------------------------------------------------------ what skill buys
/** Everyone's work goes through one of these, so the same sums that run the gym can explain it. */
export const deskSkill = (skill: number) => 0.55 + skill * 0.6;
export const handSkill = (skill: number) => 0.6 + skill * 0.5;
export const teachSkill = (skill: number) => 0.6 + skill * 0.8;
const WORK: Record<StaffRole, { f: (k: number) => number; quick: string; what: string }> = {
  reception: { f: deskSkill, quick: 'quicker at checking people in', what: 'Check-in is quicker, so the queue at the door is shorter' },
  cafe: { f: deskSkill, quick: 'quicker at making drinks', what: 'Drinks come quicker, and people enjoy them more' },
  chef: { f: deskSkill, quick: 'quicker at making pizza', what: 'Pizzas come out quicker, so fewer people give up waiting' },
  retail: { f: deskSkill, quick: 'quicker at the till', what: 'The till moves quicker, so more people buy' },
  cleaner: { f: handSkill, quick: 'more cleaning done', what: 'More gets cleaned each day' },
  maintenance: { f: handSkill, quick: 'more mended and checked', what: 'Repairs and safety checks are quicker and last longer' },
  setter: { f: (k) => 0.7 + k * 0.5, quick: 'better routes', what: 'Routes are better to climb, and the grades are nearer the truth' },
  instructor: { f: teachSkill, quick: 'more out of every class', what: 'People enjoy classes more and improve faster' },
  coach: { f: teachSkill, quick: 'more out of every session', what: 'People enjoy sessions more and improve faster' },
  manager: { f: (k) => 1.03 + k * 0.05 + (0.03 + k * 0.07) * 0.3, quick: 'more done by everybody', what: 'The whole team works faster and is happier' },
};
export const skillDoes = (role: StaffRole) => WORK[role].what;
/** "9% quicker at checking people in", going from one skill to another. */
export function skillGain(role: StaffRole, from: number, to: number) { const w = WORK[role], p = Math.max(1, Math.round((w.f(to) / w.f(from) - 1) * 100)); return `${p}% ${w.quick}`; }
export const TRAIN_GAIN = 0.1;
export const canImprove = (s: Staff) => s.skill < 0.97;

// ------------------------------------------------------------------ day by day
/** Somebody got a break, or tried to. */
export function tookBreak(sim: Sim, a: Agent, s: Staff, seated: boolean) {
  const r = (s.restToday ??= { ok: 0, no: 0 });
  if (seated) { r.ok++; return; }
  r.no++; a.want = 's_break'; a.wantT = 14;
  const st = sim.st, last = st.flags.breakTold ?? -9;
  if (st.day - last >= 4) { st.flags.breakTold = st.day; sim.notify('info', `${s.name} had nowhere to sit`, seats(st) ? 'The staff room was full at break time. Another table would sort it.' : 'Staff get tired and slow down. A staff room with a table gives them a proper break.', { x: a.x, z: a.z }); }
}
export function worked(s: Staff, sec: number) { const w = (s.shiftT ??= { all: 0, tired: 0 }); w.all += sec; if (s.fatigue > 0.62) w.tired += sec; }
/** Close of play: yesterday's breaks and tiredness become how they feel about it. */
export function moodDaily(sim: Sim, s: Staff) {
  const st = sim.st;
  if (s.restToday && s.restToday.ok + s.restToday.no > 0) s.rest = s.restToday; s.restToday = undefined;
  if (s.shiftT && s.shiftT.all > 60) s.worn = clamp(s.shiftT.tired / s.shiftT.all, 0, 1); s.shiftT = undefined;
  s.morale = clamp(s.morale + (moodAhead(st, s) - s.morale) * 0.22, 0, 1);
}
/** Now and then somebody shows what's bothering them: one picture, their biggest thing. */
const shown = new WeakMap<Agent, number>();
export function teamTick(sim: Sim) {
  const now = sim.st.day * 1440 + sim.st.minute;
  for (const a of sim.agents) {
    if (a.kind !== 'staff' || a.want || !a.visible || a.ai?.leaving || now < (shown.get(a) ?? -1) || !sim.rng.chance(0.03)) continue;
    const s = sim.st.staff.find((x) => x.id === a.staffId), q = s && asks(sim.st, s); if (q) { a.want = 's_' + q.need; a.wantT = 10; shown.set(a, now + 150); }
  }
}
