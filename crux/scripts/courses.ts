// Courses: somebody who is back in the gym has what they went for, in a running game and in a saved one.
// npx tsx scripts/courses.ts
import { newGame, makeStaff } from '../src/sim/create'; import { Sim } from '../src/sim/sim'; import { copyGame } from '../src/sim/save'; import { award, courseDays, courseDone, onCourse, sendOnCourse, wallSteps } from '../src/sim/growth'; import { COURSES, COURSE_BY_ID } from '../src/content/growth'; import * as A from '../src/sim/actions';
let bad = 0; const no = (...t: unknown[]) => { bad++; console.log('PROBLEM', ...t); }; const run = (s: Sim, until: () => boolean) => { let n = 0; while (!until() && n++ < 2e5) { s.step(0.1); s.st.dilemmas.length = 0; } };
for (const scen of ['local', 'hackney']) {
  const { st } = newGame(scen, { seed: 3 }); let s = new Sim(st); st.money = 1e7; st.lot.height = 15; for (let g = st.grade + 1; g <= 4; g++) award(s, g);
  for (const r of ['instructor', 'setter'] as const) if (!st.staff.some((q) => q.role === r)) A.hire(s, makeStaff(st, s.rng, r));
  for (const id of ['c_rope', 'c_lead', 'c_grade']) { const c = COURSE_BY_ID[id]; if (courseDone(st, c)) continue; run(s, () => st.minute > 600 && st.minute < 620);
    const p = st.staff.find((q) => q.role === c.role[0])!, from = st.day, days = courseDays(st, c), r = sendOnCourse(s, id, p.id); if (!r.ok) { no(scen, id, r.reason); continue; }
    run(s, () => st.day > from && !!s.staffAgent(p.id)); if (st.day - from !== days) no(scen, id, 'back after', st.day - from, 'not', days); if (!courseDone(st, c) || onCourse(st, id)) no(scen, id, 'back in the gym without it');
    console.log(scen, c.name, 'sent day', from, 'back day', st.day, 'has it', courseDone(st, c)); }
  for (const w of ['r_vertical']) { if (!A.unlockedWall(s, w).ok) no(scen, w, A.unlockedWall(s, w).reason); if (wallSteps(s, w).length) no(scen, w, wallSteps(s, w)); }
}
// a game saved while they were back but still marked as away
{ const { st } = newGame('local', { seed: 3 }); st.lot.height = 15; st.grade = 2; const p = makeStaff(st, new Sim(st).rng, 'instructor'); st.staff.push(p); st.day = 9; st.minute = 700; p.course = 'c_rope'; p.trainingUntil = 9; const s = new Sim(copyGame(st)); if (!A.unlockedWall(s, 'r_vertical').ok) no('old save still locked'); if (onCourse(s.st, 'c_rope')) no('old save still away'); if (!s.staffAgent(p.id)) no('old save: not in'); const q = s.st.staff.find((x) => x.id === p.id)!; if ((q as any).certs?.join() !== 'c_rope') no('certificate', (q as any).certs); }
// ordinary training
{ const { st } = newGame('local', { seed: 3 }), s = new Sim(st); st.money = 1e6; const p = st.staff[0], k = p.skill, d = st.day; if (!A.trainStaff(s, p.id).ok) no('training'); run(s, () => st.day > d && !!s.staffAgent(p.id)); if (st.day !== d + 2 || p.skill <= k || p.trainingUntil) no('training: back day', st.day, p.skill, k); }
console.log(COURSES.length, 'courses;', bad ? `${bad} problems` : 'all fine'); process.exit(bad ? 1 : 0);
