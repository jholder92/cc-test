// Does the reception line work in every level? npx tsx scripts/lines.ts
import { newGame } from '../src/sim/create';
import { Sim } from '../src/sim/sim';
import { SCENARIOS } from '../src/content/progression';
import { OBJ_BY_ID } from '../src/content/objects';
import { queueLine } from '../src/sim/behaviours';
import { spotWorld, zoneAt, entrancePoints, isOwned } from '../src/sim/layout';
let bad = 0;
for (const sc of SCENARIOS) {
  const sim = new Sim(newGame(sc.id, { seed: 5 }).st), st = sim.st, e = entrancePoints(st).outside;
  for (const o of st.objects.filter((q) => /^(desk|kiosk)$/.test(q.type))) {
    const pts = queueLine(sim, o), rooms: Record<string, number> = {}; for (const p of pts) { const r = isOwned(st, p.x, p.z) ? zoneAt(st, p.x, p.z) : 'outside'; rooms[r] = (rooms[r] ?? 0) + 1; }
    const lost = OBJ_BY_ID[o.type].spots.map((_, i) => { const w = spotWorld(o, i), p = sim.nav.findPath(e.x, e.z, w.x, w.z), n = p?.length ?? 0; return p && Math.hypot(p[n - 2] - w.x, p[n - 1] - w.z) < 0.8 ? '' : i; }).filter((x) => x !== '');
    const tight = pts.filter((p) => [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([x, z]) => sim.nav.cuts(p.x, p.z, p.x + x, p.z + z))).length;
    const wrong = tight > 2 || lost.length || rooms.toilets || rooms.changing || pts.length < 14; if (wrong) bad++;
    console.log(`${sc.id.padEnd(12)} ${o.type.padEnd(6)} ${pts.length} places`, JSON.stringify(rooms), lost.length ? `CAN'T REACH ${lost}` : '', tight ? `${tight} against a wall` : '', wrong ? '  <-- look' : '');
  }
}
console.log(bad ? `${bad} to look at` : 'all fine');
