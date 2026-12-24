// Set off a disaster in a gym and see it through: npx tsx scripts/disasters.ts <gym|all> <disaster|all> <pay|wait|other> [seed]
// Checks that it ends, that nobody and nothing is left over, and what it cost.
import { newGame } from '../src/sim/create'; import { Sim } from '../src/sim/sim'; import { DISASTERS, disasterOn, notNow, setOff } from '../src/sim/disasters'; import { choose } from '../src/sim/crisis'; import { isOwned } from '../src/sim/layout';
const [g = 'all', d = 'all', how = 'pay', seed = '5'] = process.argv.slice(2), gyms = g === 'all' ? ['arch', 'local', 'hackney', 'urban', 'comp', 'community', 'sandbox'] : g.split(','); let bad = 0;
const err = console.error; let threw = ''; console.error = (...a: unknown[]) => { threw = a.map((q) => (q instanceof Error ? q.stack?.split('\n').slice(0, 3).join(' ') : String(q))).join(' '); err(...a); };
for (const id of gyms) for (const def of DISASTERS.filter((q) => d === 'all' || d.split(',').includes(q.id))) {
  const s = new Sim(newGame(id, { seed: +seed } as never).st), st = s.st; for (let k = 0; k < 24000 && st.minute < 800; k++) { s.update(0.1); st.dilemmas.length = 0; } threw = '';
  const no = notNow(s, def.id); if (no) { console.log(`${id} ${def.id}: ${no}`); continue; } const m0 = st.money, rep = st.reputation, n0 = s.agents.filter((a) => a.kind === 'customer').length, day = st.day; setOff(s, def.id);
  const log: string[] = []; let asked = 0, t = 0, worst = 0, stuck = 0; const paid: number[] = [], spent = st.today.expense; let b0 = Object.values(spent).reduce((a, b) => a + b, 0);
  for (; (disasterOn(s) || s.crisis) && t < 1500; t += 0.05) {
    if (s.crisis && s.crisis.since !== asked) { asked = s.crisis.since; const c = s.crisis; log.push(`${t.toFixed(0)}s "${c.title}" [${c.choices.map((q) => q.cost ?? 0).join('/')}]`); const i = how === 'pay' ? 0 : how === 'wait' ? c.choices.length - 1 : Math.min(1, c.choices.length - 1), cost = c.choices[i].cost ?? 0; if (choose(s, i)) { if (cost) paid.push(cost); } else { log.push(`(couldn’t pick ${i})`); choose(s, c.choices.length - 1); } }
    const t0 = performance.now(); s.update(0.05); worst = Math.max(worst, performance.now() - t0); st.dilemmas.length = 0; const T = s.trouble; if (T) for (const q of T.runners) if (!Number.isFinite(q.x + q.y + q.z)) stuck++;
  }
  const left = disasterOn(s), crew = s.agents.filter((a) => a.outfit || a.led).length, holds = s.trouble?.runners.length ?? 0, brokenO = st.objects.filter((o) => o.broken).length, brokenW = st.walls.filter((w) => w.routes.some((r) => r.broken?.length)).length, out = Object.values(spent).reduce((a, b) => a + b, 0) - b0;
  // then the rest of the day, and the next one
  let n = 0; for (; st.day < day + 2 && n < 200000 && !(st.day === day + 1 && st.minute > 700); n++) { s.update(0.1); st.dilemmas.length = 0; if (s.crisis) choose(s, s.crisis.choices.length - 1); }
  const fright = s.agents.filter((a) => (a.ai as { fright?: unknown }).fright).length;
  const ok = !left && !crew && !holds && !threw && !stuck && !fright && st.day === day + 1; if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${id} ${def.id} ${how}: ${t.toFixed(0)}s, cost £${paid.join('+') || 0} (all in ${out.toFixed(0)}), rep ${(st.reputation - rep).toFixed(2)}, ${n0} in, broken ${brokenO} things ${brokenW} walls, next day ${st.objects.filter((o) => o.broken).length}/${st.walls.filter((w) => w.routes.some((r) => r.broken?.length)).length}, worst step ${worst.toFixed(0)}ms${left ? ` STILL ${left} ${s.rex?.stage ?? ''}` : ''}${crew ? ` ${crew} crew left` : ''}${fright ? ` ${fright} still frightened` : ''}${threw ? ' THREW ' + threw : ''}\n      ${log.join(' | ')}`); void isOwned; void m0;
}
process.exit(bad ? 1 : 0);
