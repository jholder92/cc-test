// What the town systems do over time: npx tsx scripts/town.ts [scenario] [days]
import { newGame } from '../src/sim/create';
import { resolveDilemma } from '../src/sim/progress';
import { Sim } from '../src/sim/sim';
import { answerChallenge, needScore, town } from '../src/sim/town';
const [scen = 'local', days = '20', seed = '11'] = process.argv.slice(2);
const { st } = newGame(scen, { seed: +seed });
let errors = 0; const ce = console.error; console.error = (...a) => { errors++; if (errors < 6) ce(...a); };
const sim = new Sim(st), t = town(st); let day = -1, wants = 0, people = 0, kinds = new Set<string>();
const say: string[] = []; sim.listeners.push({ message: (m) => { if (/Challenge|came to see|Crimps|getting on|!$|reviewer/i.test(m.title)) say.push(`${m.title} | ${m.body}`); } });
const mon: number[] = [];
while (st.day < +days) {
  const dl = st.dilemmas[0]; if (dl) { say.push(`? ${dl.title}`); resolveDilemma(sim, dl.id, sim.rng.int(0, dl.options.length - 1)); }
  if (t.challenge?.status === 'offer') answerChallenge(sim, true);
  sim.update(0.1);
  for (const a of sim.agents) if (a.kind === 'customer') { people++; if (a.want) { wants++; kinds.add(a.want); } }
  if (st.day !== day) {
    const l = st.ledger.at(-1); mon.push(Math.round(st.money));
    if (l) console.log(`D${day + 1} vis ${l.visitors} sat ${l.satisfaction.toFixed(2)} rep ${st.reputation.toFixed(2)} £${Math.round(st.money)} bubbles ${(100 * wants / Math.max(1, people)).toFixed(1)}% [${[...kinds]}] themes [${t.themes}] needs ${Object.entries(t.needs).map(([k, n]) => k + ':' + needScore(n).toFixed(0)).join(' ')}`);
    say.splice(0).forEach((s) => console.log('   · ' + s)); console.log(`   next: ${t.weather[0]}${t.leak ? ` LEAK worse ${t.leak.worse}` : ''}`);
    day = st.day; wants = people = 0; kinds = new Set();
  }
}
console.log('feed', t.feed.slice(-14).map((f) => `${f.who}: ${f.text}`)); console.log('clips', t.clips, t.earned, 'reviews', t.reviews.map((r) => r.overall), 'rivals', t.rivals.map((r) => `${r.name} ${r.rep.toFixed(2)} ${r.members}`));
console.log('bonds', t.bonds, 'faces', t.faces); console.log('awards', JSON.stringify(t.awards.at(-1)?.results.map((r) => r.list.map((x) => x.name + ' ' + x.score.toFixed(2))))); console.log('errors', errors);
if (errors) process.exit(1);
