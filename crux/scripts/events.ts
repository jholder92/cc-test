// Run events of every kind and check that the audience can always see the stage: nobody behind a climbing wall, a room wall or a bank of lockers.
//   npx tsx scripts/events.ts [scenario] [seed]
import { newGame, makeStaff } from '../src/sim/create'; import { Sim } from '../src/sim/sim'; import * as A from '../src/sim/actions'; import { EVENT_TYPES, EVENT_BY_ID } from '../src/content/progression'; import { WALL_BY_ID, WALL_TYPES } from '../src/content/walls';
import { sightline, venueChoices } from '../src/sim/events'; import { OBJECTS } from '../src/content/objects';
const scen = process.argv[2] ?? 'sandbox', seed = +(process.argv[3] ?? 7), T = Date.now(); let looks = 0, blind = 0, far = 0, runs = 0, tight = 0, thin = 0; const by = new Map<string, number[]>(), bad: string[] = [];
for (let game = 0; Date.now() - T < 50000; game++) {
  const { st } = newGame(scen, { seed: seed + game }), s = new Sim(st); st.money = 5e6; st.reputation = 4; while (st.staff.filter((q) => q.role === 'reception').length < 2) A.hire(s, makeStaff(st, s.rng, 'reception'));
  // cram in extra walls and furniture so the floor gets awkward
  const cram = game % 3 ? 14 * (game % 3) : 0, R = (n: number) => s.rng.int(1, n - 2);
  for (let k = 0; k < cram * 25; k++) { if (k % 3) { const o = OBJECTS[s.rng.int(0, OBJECTS.length - 1)]; A.buildObject(s, o.id, R(st.lot.w), R(st.lot.h), s.rng.int(0, 3)); } else { const w = WALL_TYPES[s.rng.int(0, WALL_TYPES.length - 1)]; A.buildWall(s, w.id, R(st.lot.w), R(st.lot.h), s.rng.int(0, 3), w.defW, '#d8cfc0'); } if (st.objects.length > 60 + cram * 4) break; }
  const type = EVENT_TYPES.filter((e) => e.format)[(game + seed) % EVENT_TYPES.filter((e) => e.format).length].id;
  const go = (sec: number) => { for (let i = 0; i < sec * 10; i++) { s.step(0.1); st.dilemmas.length = 0; } };
  while (st.minute < 840) go(10); if (!st.walls.length) break;
  st.events.push({ id: st.nextId++, type, day: st.day, hour: 14, status: 'booked' }); go(2); const e = s.events[0]; if (!e?.venue) continue; runs++;
  const best = venueChoices(s, type), n = e.seats.length; if (n < Math.min(58, EVENT_BY_ID[type].attendance) * 0.65) { tight++; if (best.some((c) => c.fits && c.room > n + 15)) thin++; }
  const w = s.wall(e.venue.wallId)!; const g = by.get(EVENT_BY_ID[type].name + ' @ ' + WALL_BY_ID[w.type].name) ?? []; g.push(n); by.set(EVENT_BY_ID[type].name + ' @ ' + WALL_BY_ID[w.type].name, g);
  for (let k = 0; k < 34 && !e.done; k++) {
    go(6); if (!['welcome', 'talk', 'demo', 'final', 'race', 'podium'].includes(e.phase)) continue; const sees = sightline(s), v = e.venue;
    for (const id of [...e.spectators, ...e.competitors]) { const a = s.byId.get(id); if (!a || a.climb || !['spectate', 'cheer'].includes(a.anim) || !(a.ai.task ?? '').startsWith('Watching')) continue; looks++;
      if (!sees(a.x, a.z, v.x, v.z)) { blind++; if (bad.length < 6) bad.push(`${scen} ${seed + game} ${type} ${e.phase} ${a.x.toFixed(1)},${a.z.toFixed(1)} -> ${v.x.toFixed(1)},${v.z.toFixed(1)}`); }
      if (Math.hypot(a.x - v.x, a.z - v.z) > 13.5) far++; }
  }
}
console.log(scen, 'events', runs, 'people checked', looks, "can't see", blind, 'too far', far, 'small crowds', tight, 'with a roomier wall going spare', thin); for (const b of bad) console.log('  ', b); if (process.argv[4]) for (const [k, v] of by) console.log('  ', k, v.join(' '));
process.exit(blind ? 1 : 0);
