// Signs every sponsor that will have you and answers every happening, to see what it does to a
// gym's money: npx tsx scripts/sponsors.ts scenario days seed [0 = turn everyone down]
import { newGame } from '../src/sim/create';
import { Sim } from '../src/sim/sim';
import { resolveDilemma } from '../src/sim/progress';
import { signSponsor, sponsors, sponsorSlots, wallBrands } from '../src/sim/sponsors';
import { setBrand } from '../src/sim/actions';
import { OBJ_BY_ID } from '../src/content/objects';
import { BRANDS } from '../src/content/brands';
const [scen = 'hackney', days = '20', seed = '3', take = '1'] = process.argv.slice(2);
const { st } = newGame(scen, { seed: +seed }); let errs = 0; const ce = console.error; console.error = (...a) => { if (errs++ < 5) ce(...a); };
const sim = new Sim(st), log: string[] = [], got: Record<string, number> = {}; let day = -1; const t0 = Date.now(), m0 = st.money;
sim.listeners.push({ message: (m) => { if (take !== '0' && !/routes|level|Challenge/i.test(m.title)) log.push(`D${m.day + 1} ${m.title}`); } });
const inc = sim.income.bind(sim); sim.income = ((c: string, n: number, o?: never) => { got[c] = (got[c] ?? 0) + n; inc(c, n, o); }) as never;
for (const o of st.objects) { const s = OBJ_BY_ID[o.type].sells; if (s && take !== '0') { const b = BRANDS.filter((x) => x.stocks?.[s.item]); setBrand(sim, o.id, b[o.id % b.length].id); } }
while (st.day < +days && Date.now() - t0 < 50000) {
  sim.update(0.15);
  if (st.day !== day) { day = st.day; if (take !== '0') for (const o of [...sponsors(st).offers]) if (sponsors(st).deals.length < sponsorSlots(sim)) signSponsor(sim, o.brand); for (const d of [...st.dilemmas]) { log.push(`   -> ${d.title}: ${d.options[day % d.options.length].label}`); resolveDilemma(sim, d.id, day % d.options.length); } }
}
if (take !== '0') console.log(log.slice(-46).join('\n'));
console.log(scen, 'take', take, 'day', st.day, 'errors', errs, 'money', Math.round(m0), '->', Math.round(st.money), 'rep', st.reputation.toFixed(2), 'grade', st.grade, 'deals', sponsors(st).deals.map((d) => `${d.brand}:${d.pay}`), [...wallBrands(st)].map(([w, b]) => w + b.id));
console.log(Object.fromEntries(Object.entries(got).map(([k, v]) => [k, Math.round(v / +days)])));
process.exit(errs ? 1 : 0);
