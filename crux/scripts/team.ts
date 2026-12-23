// Does looking after people work, and is leaving them to it survivable? Mood, tiredness and who quits.
// npx tsx scripts/team.ts [days] [scenario]
import { newGame, makeStaff } from '../src/sim/create';
import { Sim } from '../src/sim/sim';
import { resolveDilemma } from '../src/sim/progress';
import * as A from '../src/sim/actions';
import { askingRate, asks, feelings, moodAhead, staffSeats } from '../src/sim/team';
import type { StaffRole } from '../src/sim/types';
const days = +(process.argv[2] ?? 10), scens = process.argv[3] ? [process.argv[3]] : ['arch', 'community']; let bad = 0;
const ok = (c: boolean, t: string) => { if (!c) { bad++; console.log('  WRONG:', t); } };
const res: Record<string, { mood: number; worn: number; quit: number }> = {};
for (const scen of scens) for (const how of ['cared for', 'no staff room', 'underpaid 12%', 'both']) {
  const { st } = newGame(scen, { seed: 5 }), sim = new Sim(st); st.money += 400000;
  const put = (t: string) => { for (let y = 1; y < st.lot.h - 3; y++) for (let x = 1; x < st.lot.w - 3; x++) { if (st.objects.some((o) => o.x < x + 5 && o.z < y + 5 && o.x + 3 > x && o.z + 3 > y)) continue; if (A.paintZone(sim, 'staff', x, y, x + 3, y + 3).ok && A.buildObject(sim, t, x, y, 0).ok) return true; } return false; };
  for (const r of ['cleaner', 'instructor', 'cafe'] as StaffRole[]) if (!st.staff.some((s) => s.role === r)) A.hire(sim, makeStaff(st, sim.rng, r));
  const room = how === 'cared for' || how.startsWith('under'), cut = how === 'both' || how.startsWith('under');
  st.objects = st.objects.filter((o) => !/^staff_/.test(o.type)); sim.rebuildLayout();
  if (room) for (let i = 0; i < 6 && staffSeats(st) < 4; i++) put('staff_table');
  const pay = () => { for (const s of st.staff) s.salary = Math.round(askingRate(s) * (cut ? 0.88 : 1)); };
  pay(); const before = new Set(st.staff.map((s) => s.id)), n = st.staff.length; let bubbles = 0, day = 0; const seen = new Set<string>();
  while (st.day < days) { sim.step(0.1); if (st.dilemmas[0]) resolveDilemma(sim, st.dilemmas[0].id, 0); for (const a of sim.agents) if (a.want?.startsWith('s_')) { const k = a.id + ':' + Math.floor(st.minute / 30) + ':' + st.day; if (!seen.has(k)) { seen.add(k); bubbles++; } } if (st.day !== day) { day = st.day; pay(); } }
  const mine = st.staff.filter((s) => before.has(s.id)), avg = (f: (s: (typeof mine)[0]) => number) => mine.reduce((m, s) => m + f(s), 0) / Math.max(1, mine.length), quit = n - mine.length;
  res[scen + how] = { mood: avg((s) => s.morale), worn: avg((s) => s.worn ?? 0), quit };
  console.log(`${scen.padEnd(10)} ${how.padEnd(15)} seats ${staffSeats(st)} mood ${avg((s) => s.morale).toFixed(2)} (heading ${avg((s) => moodAhead(st, s)).toFixed(2)}) worn ${avg((s) => s.worn ?? 0).toFixed(2)} left ${quit}/${n} bubbles ${bubbles} asking ${mine.map((s) => asks(st, s)?.need ?? '-').join(' ')}`);
  if (how === 'cared for') console.log('   ', mine.slice(0, 3).map((s) => `${s.role}: ${feelings(st, s).map((f) => `${f.text} ${f.v.toFixed(2)}`).join('; ')}`).join('\n     '));
}
for (const s of scens) { const g = (h: string) => res[s + h]; ok(g('cared for').mood > 0.65, `${s}: looked-after people should be happy`); ok(g('cared for').quit === 0, `${s}: nobody looked after should leave`); ok(g('no staff room').quit === 0, `${s}: missing a staff room alone shouldn't cost you people`); ok(g('no staff room').mood < g('cared for').mood - 0.1, `${s}: a staff room should be felt`); ok(g('both').mood < g('no staff room').mood, `${s}: pay should be felt`); }
console.log(bad ? `${bad} wrong` : 'fine'); process.exit(bad ? 1 : 0);
