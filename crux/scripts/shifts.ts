// Do staff turn up for their hours, get straight to work and go home? npx tsx scripts/shifts.ts
import { newGame } from '../src/sim/create'; import { Sim } from '../src/sim/sim'; import { working } from '../src/sim/team'; import { setShift } from '../src/sim/actions';
let bad = 0; const no = (m: string) => { bad++; console.log('  PROBLEM', m); };
for (const [scen, seed] of [['hackney', 7], ['local', 3], ['sandbox', 5]] as const) {
  const { st } = newGame(scen, { seed }), s = new Sim(st); st.money = 9e5; st.staff.forEach((q, i) => setShift(s, q.id, (['late', 'early', 'all', 'late'] as const)[i % 4]));
  const coming = new Map<string, number>(), idle = new Map<number, number>(), seen = new Set<string>(); let tired = 0, longest = 0, swapped = false;
  while (st.day < 3) {
    s.step(0.1); st.dilemmas.length = 0; const m = st.minute;
    if (st.day === 1 && m > 11 * 60 && !swapped) { swapped = true; const q = st.staff.find((x) => x.shift === 'all'); if (q) setShift(s, q.id, 'late'); }
    for (const a of s.agents) {
      if (a.kind !== 'staff') continue; const ai = a.ai as any, q = ai.staff; seen.add(`${st.day}:${q.id}`);
      if (ai.task === 'Arriving for shift') { const k = `${st.day}:${q.name}`, n = (coming.get(k) ?? 0) + 0.1; coming.set(k, n); if (Math.abs(n - 40) < 0.05) no(`${scen}: ${q.name} (${q.shift}) has been arriving for 40s at ${Math.round(m)}`); }
      const w = a.anim === 'idle' && ai.task === 'Running reception' ? (idle.get(a.id) ?? 0) + 0.1 : 0; idle.set(a.id, w); longest = Math.max(longest, w); if (q.fatigue > 0.85) tired += 0.1;
    }
    if (Math.abs(m - 13 * 60) < 0.06) for (const q of st.staff) if (q.shift === 'late' && s.staffAgent(q.id)) no(`${scen}: ${q.name} is in at 13:00 on the late shift`);
    if (Math.abs(m - 16 * 60) < 0.06) for (const q of st.staff) { const here = !!s.staffAgent(q.id); if (here !== working(q, m) && !(q.trainingUntil && q.trainingUntil > st.day)) no(`${scen}: ${q.name} (${q.shift}) ${here ? 'still here' : 'missing'} at 16:00, day ${st.day}`); }
  }
  for (const q of st.staff) for (let d = 0; d < 3; d++) if (!seen.has(`${d}:${q.id}`) && q.hiredDay <= d && !q.trainingUntil) no(`${scen}: ${q.name} never came in on day ${d}`);
  if (longest > 12) no(`${scen}: a receptionist stood idle at the desk for ${Math.round(longest)}s`);
  console.log(scen, 'longest arrival', Math.max(...coming.values()).toFixed(0) + 's', 'idle at the desk', longest.toFixed(0) + 's', 'worn out', tired.toFixed(0) + 's');
}
console.log(bad ? `${bad} problems` : 'all fine'); process.exit(bad ? 1 : 0);
