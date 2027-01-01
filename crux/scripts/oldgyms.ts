// Plays the original game for a few days and writes each gym's save code, for the new browser version's import test:
//   npx tsx scripts/oldgyms.ts <folder> arch local hackney …   then run testLegacy with OLD_GYMS=<folder>
import fs from 'node:fs';
import zlib from 'node:zlib';
import { newGame } from '../src/sim/create';
import { Sim } from '../src/sim/sim';

const [out, ...ids] = process.argv.slice(2);
for (const id of ids) {
  const { st } = newGame(id, { seed: 7, gymName: `Old ${id}` }), sim = new Sim(st), from = Date.now();
  while ((st.day < 9 || st.minute < 800) && Date.now() - from < 45000) sim.update(0.1);
  const json = JSON.stringify(st, (k, v) => (k.startsWith('_') ? undefined : v)), code = 'GYM1-' + zlib.gzipSync(json).toString('base64');
  fs.writeFileSync(`${out}/${id}.txt`, code); fs.writeFileSync(`${out}/${id}.json`, json);
  console.log(id, 'day', st.day, 'code', code.length, 'walls', st.walls.length, 'things', st.objects.length, 'people', st.people.length);
}
