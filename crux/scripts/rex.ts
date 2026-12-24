// Send a T. rex into every kind of gym and see that it all goes to plan: it gets in, bites, eats and is taken
// away; nobody is left frozen or in the wrong place; nothing walks through a wall.
//   npx tsx scripts/rex.ts [level] [visits]
import { newGame } from '../src/sim/create';
import { SCENARIOS } from '../src/content/progression';
import { Sim } from '../src/sim/sim';
import { inSolid, rexNear, sendRex } from '../src/sim/rex';
import { choose } from '../src/sim/crisis';
import { isOwned } from '../src/sim/layout';
import { queueReset } from '../src/sim/actions';

const only = process.argv[2] && process.argv[2] !== 'all' ? [process.argv[2]] : [...SCENARIOS.map((s) => s.id)], visits = +(process.argv[3] ?? 3); let bad = 0;
const real = console.error; let errs: string[] = []; console.error = (...a) => { errs.push(a.map((x) => (x instanceof Error ? x.stack?.split('\n').slice(0, 3).join(' ') : String(x))).join(' ')); };
for (const id of only) for (let n = 0; n < visits; n++) {
  errs = []; const { st } = newGame(id, { seed: 11 + n * 7, sandbox: id === 'sandbox' ? { infiniteMoney: true, allUnlocked: true, difficulty: 1 } : undefined } as never), sim = new Sim(st); st.money += 200000;
  const at = [13, 17.5, 11, 21][n % 4] * 60; while (st.day < 1 + (n % 2) || st.minute < at) { sim.update(0.1); st.dilemmas.length = 0; }
  const rep = st.reputation, ppl = st.people.length, here = sim.agents.length; if (!sendRex(sim)) { console.log(id, 'would not come'); bad++; continue; }
  const r = sim.rex!, marks: string[] = []; let stage = '', inWall = 0, walled = 0, through = 0, inside = 0, stuck = 0, jump = 0, tail = 0, nose = 0, bump = 0; const why = new Map<string, number>(), hits = new Map<string, number>(), where = new Map<number, [number, number]>();
  const day = st.day; let t = 0; for (; sim.rex && t < 700; t += 0.05) {
    sim.update(0.05); st.dilemmas.length = 0; if (sim.crisis && n % 3 < 2 && sim.time - sim.crisis.since > 20) choose(sim, 0); /* every third visit nobody pays */ if (!sim.rex) break; if (r.stage !== stage) { stage = r.stage; marks.push(`${stage}@${r.t.toFixed(0)}`); }
    if (Math.round(t * 20) % 4) continue; const h = r.body; if (r.stage === 'haul') for (const i of [6, 7, 8]) if (h[i].z < st.lot.entrance.z + 0.5 && !sim.nav.walkableW(h[i].x, h[i].z)) bump++;
    for (const i of [8, 9, 10]) if (isOwned(st, h[i].x, h[i].z) && r.act !== 'bite' && r.act !== 'snap' && inSolid(sim, h[i].x, h[i].z)) { nose++; const k = `${['neck', 'head', 'nose'][i - 8]} ${r.stage}/${r.act} at ${h[i].x.toFixed(0)},${h[i].z.toFixed(0)}`; hits.set(k, (hits.get(k) ?? 0) + 1); }
    // the trunk of it, not the last of the tail
    for (let i = 3; i < h.length - 1; i++) { const p = h[i], q = h[i + 1]; if (!isOwned(st, p.x, p.z) && !isOwned(st, q.x, q.z)) continue; const nearDoor = Math.abs(p.z - (st.lot.entrance.z + 1)) < 0.7 && Math.abs(p.x - st.lot.entrance.x - 1) < 0.8; if (sim.nav.cuts(p.x, p.z, q.x, q.z) && !nearDoor) { if (i > 5) { walled++; const k = `body ${r.stage}/${r.act} near ${p.x.toFixed(0)},${p.z.toFixed(0)}`; hits.set(k, (hits.get(k) ?? 0) + 1); } else tail++; } }
    if (isOwned(st, r.x, r.z) && !sim.nav.walkableW(r.x, r.z)) { inWall++; const k = `hips ${r.stage}/${r.act} at ${r.x.toFixed(0)},${r.z.toFixed(0)}`; hits.set(k, (hits.get(k) ?? 0) + 1); }
    for (const a of sim.agents) {
      const w = where.get(a.id); if (w && Math.hypot(w[0] - a.x, w[1] - a.z) > 1.6 && a !== r.mouth) jump++; where.set(a.id, [a.x, a.z]);
      if (a.climb || !a.visible || a.outfit || a === r.mouth || r.stage === 'away') continue; const d = rexNear(r, a.x, a.z); if (d < 0.55 && a.y < 0.8) { inside++; const k = `${(a.ai as any).task}/${a.anim}/${r.stage}`; why.set(k, (why.get(k) ?? 0) + 1); }
    }
  }
  if (sim.rex) { stuck = 1; bad++; } const T = t, broke = st.walls.reduce((k, w) => k + w.routes.filter((q) => q.broken?.length).length, 0), walls = st.walls.filter((w) => w.bites?.length).length;
  // the rest of the day, and the next one, go on as usual
  for (const w of st.walls) if (w.bites) queueReset(sim, w.id); const climbs = st.stats.totalSends; let lost = 0; for (let k = 0; k < 12000 && st.day < day + 2; k++) { sim.update(0.1); st.dilemmas.length = 0; lost = Math.max(lost, sim.agents.filter((a) => (a.ai as any).fright).length * +(k > 900)); }
  /* one that nobody pays for stays longer */ const long = Math.max(1, T / 130), left = st.walls.filter((w) => w.bites?.length).length, ok = !stuck && !errs.length && inWall < 4 && !lost && (!left || !st.staff.some((q) => q.role === 'setter')) && walled < 40 * long && inside < 60 * long && jump < 3 && (walls > 0 || !st.walls.length); if (!ok) bad++;
  console.log(`${ok ? 'fine' : 'LOOK'} ${id} ${n} day ${day} here ${here} | ${marks.join(' ')} gone@${T.toFixed(0)} | ate ${r.eaten.length}, ${broke} routes on ${walls} walls, rep ${(st.reputation - rep).toFixed(2)}, people ${ppl}>${st.people.length} | hips in wall ${inWall}, body ${walled}, tail ${tail}, head in solid ${nose}, dragged through ${bump}, people in it ${inside}, jumps ${jump}, still scared ${lost}, unset ${left}, sends after ${st.stats.totalSends - climbs}, day ${st.day}`);
  if (inWall || nose || walled >= 12) console.log('   ', `door ${st.lot.entrance.x},${st.lot.entrance.z}`, [...hits].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k, v]) => `${v} ${k}`).join('; '));
  if (inside >= 60) console.log('   ', [...why].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${v} ${k}`).join('; ')); for (const e of [...new Set(errs)].slice(0, 3)) console.log('    !', e.slice(0, 400));
}
console.error = real; console.log(bad ? `${bad} to look at` : 'all fine'); process.exit(bad ? 1 : 0);
