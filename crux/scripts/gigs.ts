// Every pop act in every kind of gym: nobody climbs, falls, belays or stands among the band.
//   npx tsx scripts/gigs.ts [scenario]   (autos: a gym that only has auto belays)
import { newGame } from '../src/sim/create';
import { Sim } from '../src/sim/sim';
import { POP_ACTS } from '../src/content/acts';
import { WALL_BY_ID } from '../src/content/walls';

let bad = 0;
for (const scen of process.argv[2] ? [process.argv[2]] : ['sandbox', 'hackney', 'local', 'arch', 'autos']) for (const [n, act] of POP_ACTS.entries()) {
  if (scen !== 'sandbox' && n % 3) continue;
  const { st } = newGame(scen === 'autos' ? 'sandbox' : scen, { seed: 5 + n, sandbox: { infiniteMoney: true, allUnlocked: true, difficulty: 1 } }), sim = new Sim(st);
  if (scen === 'autos') { st.walls = st.walls.filter((w) => WALL_BY_ID[w.type].discipline === 'autobelay'); sim.layoutVersion++; (sim as any).rebuildNav?.(); } // a gym with nowhere to play but the auto belays
  st.minute = 900; for (let i = 0; i < 1500; i++) sim.update(0.1);
  st.events.push({ id: st.nextId++, type: 'pop_act', act: act.id, day: st.day, hour: Math.floor(st.minute / 60), status: 'booked' } as never);
  let clash = 0, near = 0, climbs = 0, songs = 0, prev = '', up = 0; const who = new Map<string, number>(); let e = sim.events[0];
  for (let i = 0; i < 9000; i++) {
    sim.update(0.1); e = sim.events[0] ?? e; if (!e) continue; if (e.done || e.phase === 'open') break;
    if (e.song && e.song !== prev) { songs++; prev = e.song; }
    if (i % 5 || !(e.phase === 'songs' || e.phase === 'photos')) continue;
    const band = sim.agents.filter((a) => a.guest?.startsWith('act:') && (a.ai as any).onStage), others = sim.agents.filter((a) => a.visible && !a.guest);
    for (const o of others) {
      if (o.climb && e.nearStage?.includes(o.climb.wallId)) { climbs++; up = o.id; }
      const d = Math.min(...band.map((b) => Math.hypot(b.x - o.x, b.z - o.z))); if (d < 0.6) { if (e.phase === 'photos') continue; clash++; const k = o.anim + '/' + (o.ai as any).task; who.set(k, (who.get(k) ?? 0) + 1); } else if (d < 0.9) near++;
    }
  }
  const w = e && st.walls.find((q) => q.id === e.venue?.wallId), ok = songs === 4 && !climbs && clash < 5; if (!ok) bad++;
  console.log(ok ? 'ok ' : 'BAD', scen, act.id, w && WALL_BY_ID[w.type].name, 'songs', songs, 'closed', e?.nearStage?.length, 'of', st.walls.length, 'climbing', climbs, up || '', 'in the band', clash, 'close', near, [...who].slice(0, 4).map((q) => q.join(':')).join(' '));
}
console.log(bad ? `${bad} with problems` : 'all fine'); process.exit(bad ? 1 : 0);
