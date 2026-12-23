// The gym growing up: grade inspections, staff courses, improvements and the roof.
import type { Sim } from './sim';
import type { GameState, Staff } from './types';
import { COURSES, COURSE_BY_ID, GYM_GRADES, IMP_BY_ID, gradeGives, howToGet, type Course } from '../content/growth';
import { SCENARIOS, SCENARIO_BY_ID } from '../content/progression';
import { OBJ_BY_ID } from '../content/objects';
import { metric } from './progress';
import type { Result } from './actions';
import { wallNeeds } from './layout';
import { WALL_BY_ID, WALL_TYPES } from '../content/walls';

const no = (reason: string): Result => ({ ok: false, reason });
const gain = (st: GameState, ids: string[]) => { for (const id of ids) if (!st.unlocks.includes(id)) st.unlocks.push(id); };

// ------------------------------------------------------------------ grade
export const gymGrade = (st: GameState) => GYM_GRADES[Math.max(1, st.grade) - 1];
export const nextGrade = (st: GameState) => GYM_GRADES[st.grade] ?? null;
export function gradeChecks(st: GameState) {
  return (nextGrade(st)?.checks ?? []).map((c) => { const v = metric(st, c.kind, c.param); return { ...c, v, ok: v >= c.target - 1e-6 }; });
}
export function bookInspection(sim: Sim): Result {
  const st = sim.st, g = nextGrade(st);
  if (!g) return no('You hold the top grade');
  if (st.inspection) return no('An inspection is already booked');
  if (gradeChecks(st).some((c) => !c.ok)) return no('Not everything on the list is ready');
  if (!sim.canAfford(g.fee)) return no('Not enough money');
  sim.expense('Inspections', g.fee);
  st.inspection = { day: st.day + 1, grade: g.n };
  sim.notify('info', 'Inspection booked', `The assessor visits tomorrow for ${g.name}. Keep the place clean.`);
  return { ok: true };
}
function inspectionDaily(sim: Sim) {
  const st = sim.st, i = st.inspection;
  if (!i || st.day < i.day) return;
  st.inspection = undefined;
  const g = GYM_GRADES[i.grade - 1], failed = gradeChecks(st).filter((c) => !c.ok);
  if (failed.length) {
    const back = Math.round(g.fee / 2);
    sim.income('Refunds', back);
    sim.notify('warn', 'Inspection: not quite', `Still to sort out: ${failed.map((c) => c.label.toLowerCase()).join(', ')}. Half the fee came back; book again when you’re ready.`);
    return;
  }
  award(sim, i.grade);
  // the Competition Centre is backed by the federation: passing the top grade brings its money for the big wall
  if (st.scenarioId === 'comp' && i.grade === 5) {
    sim.income('Milestones', CHAMP_GRANT);
    sim.notify('milestone', `The federation is chipping in £${CHAMP_GRANT.toLocaleString('en-GB')}`, 'It’s a grant towards a Competition Lead Wall, so you can host the National Lead Championship.');
  }
}
const CHAMP_GRANT = 35000;
export function award(sim: Sim, n: number) {
  const st = sim.st, g = GYM_GRADES[n - 1];
  st.grade = n; gain(st, gradeGives(n));
  st.reputation = Math.min(5, st.reputation + 0.1);
  sim.notify('milestone', `You’re a ${g.name}!`, `Now open to you: ${g.list.map((l) => l[0].toLowerCase() + l.slice(1)).join('; ')}.`);
}

// ------------------------------------------------------------------ courses
export const courseCost = (sim: Sim, c: Course) => Math.round(c.cost * (sim.has('r_hr') ? 0.75 : 1) / 50) * 50;
/** An office desk each means theory at home: a day less away. */
export const courseDays = (st: GameState, c: Course) => Math.max(1, c.days - (st.objects.some((o) => OBJ_BY_ID[o.type].provides.includes('admin')) ? 1 : 0));
export const courseDone = (st: GameState, c: Course) => c.gives.every((g) => st.unlocks.includes(g));
export const onCourse = (st: GameState, id: string) => st.staff.find((s) => s.course === id);
export const candidates = (st: GameState, c: Course) => st.staff.filter((s) => c.role.includes(s.role) && !(s.trainingUntil && s.trainingUntil > st.day));
export function courseBlock(sim: Sim, c: Course): string | null {
  const st = sim.st;
  if (courseDone(st, c)) return 'Done';
  if (onCourse(st, c.id)) return 'Somebody is on it now';
  if (st.grade < c.grade) return `Needs grade ${c.grade}: ${GYM_GRADES[c.grade - 1].name}`;
  if (c.after && !courseDone(st, COURSE_BY_ID[c.after])) return `After ${COURSE_BY_ID[c.after].name}`;
  return null;
}
export function sendOnCourse(sim: Sim, id: string, staffId: number): Result {
  const st = sim.st, c = COURSE_BY_ID[id], s = st.staff.find((x) => x.id === staffId);
  if (!c || !s) return no('Not found');
  const b = courseBlock(sim, c); if (b) return no(b);
  if (!candidates(st, c).includes(s)) return no(`${s.name} can’t take this course`);
  const cost = courseCost(sim, c), credit = Math.min(cost, st.courseCredit ?? 0);
  if (!sim.canAfford(cost - credit)) return no('Not enough money');
  if (credit) st.courseCredit = (st.courseCredit ?? 0) - credit;
  sim.expense('Training', cost - credit);
  s.trainingUntil = st.day + courseDays(st, c); s.course = id;
  const a = sim.staffAgent(s.id); if (a) (a.ai as { leaving?: boolean }).leaving = true;
  return { ok: true };
}
/** Called when someone comes back; returns false if it was only general training. */
export function finishCourse(sim: Sim, s: Staff) {
  const c = s.course ? COURSE_BY_ID[s.course] : null; s.course = undefined;
  if (!c) return false;
  (s.certs ??= []).push(c.id); gain(sim.st, c.gives);
  sim.notify('good', `${s.name} passed ${c.name}`, `Now open to you: ${c.list.map((l) => l[0].toLowerCase() + l.slice(1)).join(', ')}.`);
  return true;
}

// ------------------------------------------------------------------ improvements
export function improvementBlock(sim: Sim, id: string): string | null {
  const st = sim.st, d = IMP_BY_ID[id];
  if (st.unlocks.includes(id)) return 'Done';
  if (st.grade < d.grade) return `Needs grade ${d.grade}: ${GYM_GRADES[d.grade - 1].name}`;
  if (d.after && !st.unlocks.includes(d.after)) return `After ${IMP_BY_ID[d.after].name}`;
  return null;
}
export function buyImprovement(sim: Sim, id: string): Result {
  const d = IMP_BY_ID[id]; if (!d) return no('Not found');
  const b = improvementBlock(sim, id); if (b) return no(b);
  if (!sim.canAfford(d.cost)) return no('Not enough money');
  sim.expense('Improvements', d.cost);
  gain(sim.st, [id]);
  return { ok: true };
}

// ------------------------------------------------------------------ the building
export function nextRoof(st: GameState) {
  const h = st.lot.height; if (h === undefined) return null;
  return SCENARIO_BY_ID[st.scenarioId]?.roof?.find((r) => r.to > h + 0.01) ?? null;
}
export function raiseRoof(sim: Sim): Result {
  const r = nextRoof(sim.st); if (!r) return no('This building can’t go any higher');
  if (!sim.canAfford(r.cost)) return no('Not enough money');
  sim.expense('Construction', r.cost);
  sim.st.lot.height = r.to;
  sim.rebuildLayout();
  sim.notify('good', 'The roof is up', `You now have ${r.to} m of headroom.`);
  return { ok: true };
}

/** Where to go after this gym, and the deposit you'd bring: £5,000 for each star earned here. */
export function nextPremises(st: GameState) {
  const at = SCENARIOS.findIndex((s) => s.id === st.scenarioId), sc = SCENARIOS[at];
  const next = sc && !sc.sandbox && !sc.side ? SCENARIOS.slice(at + 1).find((s) => !s.side && !s.sandbox) : undefined;
  if (!next) return null;
  const stars = st.cheated ? 0 : st.objectives.filter((o) => o.done).length;
  return { next, stars, deposit: stars * 5000 };
}

/** Ropes are on the list, but this roof will never be high enough for them. */
export function tooLow(st: GameState, kind: string, param?: string) {
  const h = st.lot.height; if (h === undefined) return false;
  const kinds = kind === 'walls_roped' ? ['toprope', 'autobelay', 'lead'] : kind === 'walls_disc' && param && ['toprope', 'autobelay', 'lead'].includes(param) ? [param] : null;
  if (!kinds) return false;
  const top = Math.max(h, ...(SCENARIO_BY_ID[st.scenarioId]?.roof ?? []).map((r) => r.to));
  return Math.min(...WALL_TYPES.filter((w) => kinds.includes(w.discipline)).map((w) => wallNeeds(w.id))) > top;
}
/** What stands between you and a wall, in order, and the Grow tab that sorts each one out. */
export function wallSteps(sim: Sim, id: string): { text: string; tab?: 'grade' | 'courses' | 'improve' | 'building' }[] {
  const st = sim.st, d = WALL_BY_ID[id], h = st.lot.height, need = wallNeeds(id), out: ReturnType<typeof wallSteps> = [];
  if (h !== undefined && need > h + 1e-6) {
    const roofs = (SCENARIO_BY_ID[st.scenarioId]?.roof ?? []).filter((r) => r.to > h + 0.01), to = roofs.find((r) => r.to >= need - 1e-6);
    if (!to) return [{ text: `Needs ${need} m of height, and the roof here ${roofs.length ? 'only goes' : 'can’t go'} ${roofs.length ? `up to ${roofs[roofs.length - 1].to} m` : 'any higher'}. One for a later gym.` }];
    out.push({ text: `Raise the roof to ${to.to} m · £${roofs.filter((r) => r.to <= to.to).reduce((s, r) => s + r.cost, 0).toLocaleString()}`, tab: 'building' });
  }
  if (d.unlock && !sim.has(d.unlock)) {
    const c = COURSES.find((x) => x.gives.includes(d.unlock!)), away = c && onCourse(st, c.id);
    if (away) out.push({ text: `${away.name} is away on the course for this` });
    else if (c) out.push({ text: `Send your ${c.role[0]} on a course: ${c.name}`, tab: 'courses' });
    else out.push({ text: howToGet(d.unlock), tab: GYM_GRADES.some((g) => g.gives.includes(d.unlock!)) ? 'grade' : IMP_BY_ID[d.unlock] ? 'improve' : undefined });
  }
  return out;
}
/** This gym has given you what it can: time to think about a bigger one. */
export function moveOn(st: GameState) {
  const p = nextPremises(st); if (!p || !p.stars) return null;
  const low = gradeChecks(st).some((c) => !c.ok && tooLow(st, c.kind, c.param)), left = st.objectives.filter((o) => !o.done).length;
  return low || !left ? { ...p, low, left } : null;
}

export function growthDaily(sim: Sim) { inspectionDaily(sim); }
/** Something in the Grow panel is waiting to be pressed. */
export const growReady = (st: GameState) => !st.inspection && !!nextGrade(st) && gradeChecks(st).every((c) => c.ok);
