// Progression: contracts, milestones, scenario objectives and
// systemic events (dilemmas with trade-offs).
import { HAPPENINGS, HAPPENING_BY_ID } from './happenings';
import { CAMPAIGN, answerProtest, answerTv, tvOffer } from './visitors';
import { easeBond, fixRoof, giveClips, worstPair } from './town';
import type { Sim } from './sim';
import type { GameState, Contract, Dilemma } from './types';
import { growthDaily, moveOn } from './growth';
import { CONTRACTS, CONTRACT_BY_ID, MILESTONES } from '../content/progression';
import { WALL_BY_ID } from '../content/walls';
import { OBJ_BY_ID } from '../content/objects';
import { bandOf } from '../climbing/grades';
import { routeFreshness } from '../climbing/routes';
import { clamp } from '../util/math';

export function activeMembers(st: GameState) { return st.people.reduce((s, p) => s + (p.membership !== 'none' ? 1 : 0), 0); }

/** Current value of a measurable quantity used by contracts, milestones and objectives. */
export function metric(st: GameState, kind: string, param?: string): number {
  const routes = () => st.walls.flatMap((w) => w.routes);
  switch (kind) {
    case 'members': return activeMembers(st);
    case 'stars': return st.reputation;
    case 'money': return st.money;
    case 'profitableMonths': return st.stats.profitableMonths;
    case 'profitWeeks': return st.counters.profitWeeks ?? 0;
    case 'totalVisitors': return st.stats.totalVisitors;
    case 'totalSends': return st.stats.totalSends;
    case 'routesSet': return st.stats.routesSet;
    case 'compsHosted': return st.stats.compsHosted;
    case 'proVisits': return st.stats.proVisits;
    case 'classesRun': return st.stats.classesRun;
    case 'staff': return st.staff.length;
    case 'staff_role': return st.staff.filter((s) => s.role === param).length;
    case 'grade': return st.grade;
    case 'height': return st.lot.height ?? 0;
    case 'cafe_total': return st.counters.cafeSales ?? 0;
    case 'disciplines': return new Set(st.walls.map((w) => WALL_BY_ID[w.type].discipline)).size;
    case 'walls_roped': return st.walls.filter((w) => ['toprope', 'lead', 'autobelay'].includes(WALL_BY_ID[w.type].discipline)).length;
    case 'walls_disc': return st.walls.filter((w) => WALL_BY_ID[w.type].discipline === param).length;
    case 'bigEvents': return st.counters.bigEvents ?? 0;
    case 'objects': return st.objects.filter((o) => o.type === param).length;
    case 'routes_band': return routes().filter((r) => bandOf(r.grade) === param).length;
    case 'satisfaction': { const l = st.ledger.slice(-7).filter((d) => d.visitors > 0); return l.length ? l.reduce((s, d) => s + d.satisfaction, 0) / l.length : 0; }
    case 'contracts_tag': return st.counters['contracts:' + param] ?? 0;
    case 'plots': { let n = 0; st.lot.owned.forEach((o) => (n += o ? 1 : 0)); return n - (st.flags.startPlots ?? n); }
    case 'cleanliness': return clamp(1 - st.floorDirt * 0.7 - (st.objects.length ? st.objects.reduce((s, o) => s + o.dirt, 0) / st.objects.length * 0.3 : 0), 0, 1);
    case 'route_quality': { const r = routes(); return r.length ? r.reduce((s, x) => s + x.quality, 0) / r.length : 0; }
    case 'freshness': { const r = routes(); return r.length ? r.reduce((s, x) => s + routeFreshness(x, st.day), 0) / r.length : 0; }
    // cumulative counters (contracts store a baseline when accepted)
    case 'classes': return st.counters['class:' + param] ?? 0;
    case 'routes_set': return st.counters.routesSet ?? 0;
    case 'sends': return st.counters.sends ?? 0;
    case 'visitors': return st.counters.visitors ?? 0;
    case 'event': return st.counters['event:' + param] ?? 0;
    case 'pro_visits': return st.stats.proVisits;
    case 'cafe_sales': return st.counters.cafeSales ?? 0;
    case 'days_running': return st.day;
  }
  return 0;
}
const CUMULATIVE = new Set(['classes', 'routes_set', 'sends', 'visitors', 'event', 'pro_visits', 'cafe_sales', 'days_running']);

export function reqProgress(st: GameState, r: { kind: string; param?: string; base?: number }) {
  const v = metric(st, r.kind, r.param);
  return CUMULATIVE.has(r.kind) ? v - (r.base ?? 0) : v;
}

// ------------------------------------------------------------------ contracts
function contractOffers(sim: Sim) {
  const st = sim.st;
  st.contracts = st.contracts.filter((c) => !(c.status === 'offer' && c.offerExpires < st.day));
  const offers = st.contracts.filter((c) => c.status === 'offer').length;
  if (offers >= 3 || (st.day % 4 !== 1 && offers > 0)) return;
  const pool = CONTRACTS.filter((d) => d.minStars <= st.reputation + 0.25 && !st.contracts.some((c) => c.defId === d.id && (c.status === 'offer' || c.status === 'active')));
  if (!pool.length) return;
  const d = sim.rng.weighted(pool, pool.map((p) => p.weight * (st.objectives.some((o) => !o.done && o.kind === 'contracts_tag' && o.param === p.tag) ? 4 : 1)));
  const scale = clamp(0.8 + st.reputation * 0.15, 0.8, 1.6);
  const c: Contract = {
    id: st.nextId++, defId: d.id, org: d.org, title: d.title, desc: d.desc,
    reqs: d.reqs.map((r) => ({ ...r, progress: 0 })),
    reward: { ...d.reward, money: Math.round(d.reward.money * scale / 100) * 100 }, penalty: d.penalty, deadlineDays: d.days, status: 'offer', offerExpires: st.day + 6,
  };
  st.contracts.push(c);
  sim.notify('info', 'New contract offer', `${d.org}: ${d.title}`);
}

export function acceptContract(sim: Sim, id: number) {
  const st = sim.st;
  const c = st.contracts.find((x) => x.id === id);
  if (!c || c.status !== 'offer') return false;
  if (st.contracts.filter((x) => x.status === 'active').length >= 3) return false;
  c.status = 'active';
  c.acceptedDay = st.day;
  for (const r of c.reqs) r.base = metric(st, r.kind, r.param);
  return true;
}
export function declineContract(sim: Sim, id: number) {
  const st = sim.st;
  st.contracts = st.contracts.filter((c) => !(c.id === id && c.status === 'offer'));
}

function contractsDaily(sim: Sim) {
  const st = sim.st;
  for (const c of st.contracts) {
    if (c.status !== 'active') continue;
    let all = true;
    for (const r of c.reqs) {
      r.progress = reqProgress(st, r);
      if (r.progress < r.target) all = false;
    }
    if (all) {
      c.status = 'done';
      sim.income('Contracts', c.reward.money);
      st.reputation = clamp(st.reputation + c.reward.rep, 0, 5);
      if (c.reward.courses) st.courseCredit = (st.courseCredit ?? 0) + c.reward.courses;
      if (c.reward.unlock) st.milestones.push(c.reward.unlock);
      const tag = CONTRACT_BY_ID[c.defId]?.tag;
      if (tag) sim.count('contracts:' + tag);
      sim.notify('good', 'Contract complete!', `${c.org} paid £${c.reward.money.toLocaleString()} (+${c.reward.rep.toFixed(2)}★).`);
    } else if (st.day - (c.acceptedDay ?? st.day) > c.deadlineDays) {
      c.status = 'failed';
      sim.expense('Contract penalties', c.penalty);
      st.reputation = clamp(st.reputation - 0.05, 0, 5);
      sim.notify('bad', 'Contract failed', `${c.org}: "${c.title}" missed its deadline.${c.penalty ? ` Penalty £${c.penalty.toLocaleString()}.` : ''}`);
    }
  }
  if (st.contracts.length > 40) st.contracts = st.contracts.filter((c) => c.status === 'offer' || c.status === 'active' || st.day - (c.acceptedDay ?? 0) < 60);
}

// ------------------------------------------------------------------ milestones & objectives
export function checkGoals(sim: Sim) {
  const st = sim.st;
  for (const m of MILESTONES) {
    if (st.milestones.includes(m.id)) continue;
    if (metric(st, m.kind, m.param) >= m.target) {
      st.milestones.push(m.id);
      sim.income('Milestones', m.reward);
      sim.notify('milestone', `Milestone: ${m.name}`, `${m.desc} Reward: £${m.reward.toLocaleString()}.`);
    }
  }
  for (const o of st.objectives) {
    if (o.done) continue;
    if (metric(st, o.kind, o.param) >= o.target) {
      o.done = true; giveClips(sim, 1);
      sim.notify('milestone', `Objective complete (${o.star}★)`, `${o.label}. You earned a gold carabiner.`);
    }
  }
  if (st.objectives.length && st.objectives.every((o) => o.done) && !st.scenarioDone) {
    st.scenarioDone = true;
    sim.notify('milestone', 'Scenario complete — 5 stars!', `${st.gymName} has achieved every objective. You can keep playing.`);
  }
  const m = st.flags.moveOn ? null : moveOn(st);
  if (m) { st.flags.moveOn = 1; sim.notify('milestone', 'You’re ready for a bigger gym', `${m.next.name} is available. Open Grow, then Building, to take the keys. You’d bring £${m.deposit.toLocaleString()} with you, and this gym stays saved.`); }
}

// ------------------------------------------------------------------ dilemmas
interface DilemmaDef { id: string; weight: (s: Sim) => number; make: (s: Sim) => Omit<Dilemma, 'id' | 'defId' | 'expires'> | null }
const DILEMMAS: DilemmaDef[] = [
  {
    id: 'payround', weight: (s) => s.st.staff.length >= 4 && s.st.day > 20 ? 0.6 : 0,
    make: (s) => {
      const bill = s.st.staff.reduce((x, y) => x + y.salary, 0);
      return { title: 'The team would like a pay rise', body: 'Everybody has been working hard and they’ve asked, politely and all together, for a pay review.', options: [
        { label: 'Give 6% across the board', effect: 'full', detail: `Costs £${Math.round(bill * 0.06)} more a day. Everyone is delighted.` },
        { label: 'Meet in the middle at 3%', effect: 'half', detail: `Costs £${Math.round(bill * 0.03)} more a day. They’ll take it.` },
        { label: 'Not this year', effect: 'no', detail: 'Nothing changes except the mood' },
      ] };
    },
  },
  {
    id: 'clash', weight: (s) => worstPair(s.st) ? 1.4 : 0,
    make: (s) => {
      const w = worstPair(s.st); if (!w) return null;
      return { title: `${w.a.name} and ${w.b.name} have fallen out`, body: 'It started with somebody’s sandwich and now nobody will say which one of them labelled the fridge.', options: [
        { label: 'Sit them down together', effect: 'talk', detail: '£250 for a mediator. It usually helps.' },
        { label: 'Put them on different shifts', effect: 'split', detail: 'One works mornings, the other evenings' },
        { label: 'Leave them to it', effect: 'no', detail: 'It might blow over. Morale will dip.' },
      ], data: { a: w.a.id, b: w.b.id, k: w.k } };
    },
  },
  {
    id: 'poach', weight: (s) => s.st.staff.some((x) => x.role === 'setter' && x.level >= 2) ? 0.6 : 0,
    make: (s) => {
      const setter = s.st.staff.filter((x) => x.role === 'setter').sort((a, b) => b.skill - a.skill)[0];
      if (!setter) return null;
      return { title: 'A rival gym wants your setter', body: `${setter.name} has an offer from a competitor paying 25% more. They'd rather stay, but they need a reason.`, options: [
        { label: 'Match the offer', effect: 'raise', detail: `+25% salary (£${Math.round(setter.salary * 0.25)}/day)` },
        { label: 'One-off retention bonus', effect: 'bonus', detail: '£1,500 now, morale boost; they may be tempted again' },
        { label: 'Let them go', effect: 'leave', detail: 'They leave the gym' },
      ], data: { staff: setter.id } };
    },
  },
  {
    id: 'energy', weight: (s) => s.has('r_solar') ? 0 : 0.5,
    make: () => ({ title: 'Energy price shock', body: 'Wholesale energy prices have spiked. Your supplier offers a fixed-rate contract.', options: [
      { label: 'Fix the rate for 60 days', effect: 'fix', detail: 'Energy +15% for 60 days, protected from the spike' },
      { label: 'Ride it out', effect: 'ride', detail: 'Energy +60% for ~21 days' },
    ] }),
  },
  {
    id: 'competitor', weight: (s) => s.st.competitorPressure < 0.6 ? 0.45 : 0,
    make: () => ({ title: 'A new gym is opening nearby', body: 'A competitor is opening a shiny new bouldering centre 2 km away. Some of your customers are curious.', options: [
      { label: 'Launch a loyalty promotion', effect: 'promo', detail: '£2,500: limits member losses, demand +10% for 14 days' },
      { label: 'Price match day passes', effect: 'pricecut', detail: 'Day pass -15% (permanently adjustable)' },
      { label: 'Focus on quality', effect: 'ignore', detail: 'Competitor pressure increases' },
    ] }),
  },
  {
    id: 'influencer', weight: (s) => s.st.reputation > 1 ? 0.45 : 0,
    make: () => ({ title: 'Climbing influencer visit', body: 'A popular climbing creator wants to film at your gym for free in exchange for a feature video.', options: [
      { label: 'Welcome them', effect: 'yes', detail: 'Big demand boost if your routes are fresh; risky if they\'re stale' },
      { label: 'Politely decline', effect: 'no', detail: 'No effect' },
    ] }),
  },
  { id: 'tv', weight: (s) => s.st.reputation > 1.8 && s.st.day > 7 && s.st.walls.length > 1 && !s.st.town?.tv ? 0.9 : 0, make: (s) => tvOffer(s) },
  {
    id: 'pigeon', weight: (s) => s.st.day > 5 ? 0.5 : 0,
    make: () => ({ title: 'A pigeon has moved in', body: 'It got in with a delivery and has taken the best ledge on the tallest wall. Technically it is the only one here who can free solo it.', options: [
      { label: 'Hire a hawk for the morning', effect: 'hawk', detail: '£280. The pigeon will reconsider.' },
      { label: 'Name it and print the T-shirt', effect: 'shirt', detail: '£160 for a run of shirts. People love a mascot.' },
      { label: 'Ignore it', effect: 'no', detail: 'It will not ignore your floor' },
    ] }),
  },
  {
    id: 'proposal', weight: (s) => s.st.day > 9 && s.st.people.some((p) => p.membership !== 'none') ? 0.45 : 0,
    make: (s) => { const p = s.rng.pick(s.st.people.filter((q) => q.membership !== 'none' && q.age >= 21)); return p ? { title: `${p.name} wants to propose`, body: 'They’d like the ring to be waiting on the finish hold. They have asked whether you have a route that spells it out, and whether it could be easy, because their hands will be sweaty.', options: [
      { label: 'Set a special route', effect: 'set', detail: '£220 and a setter sworn to secrecy' },
      { label: 'Lend them a roll of tape', effect: 'tape', detail: 'Free. It could still be lovely.' },
    ], data: { p: p.id } } : null; },
  },
  {
    id: 'supplier', weight: (s) => s.st.walls.length > 2 ? 0.4 : 0,
    make: (s) => ({ title: 'Hold supplier deal', body: 'A hold manufacturer offers a bulk deal on their newest range.', options: [
      { label: 'Buy the bulk pack', effect: 'buy', detail: `£${Math.round(2000 + s.st.walls.length * 300).toLocaleString()}: route quality +, setting costs -20% for 30 days` },
      { label: 'No thanks', effect: 'no', detail: 'No effect' },
    ] }),
  },
  {
    id: 'school', weight: () => 0.35,
    make: () => ({ title: 'School trip request', body: 'A local school asks for a discounted group session for 20 pupils next week.', options: [
      { label: 'Accept at a discount', effect: 'yes', detail: '+£450 now, community reputation +' },
      { label: 'Decline', effect: 'no', detail: 'No effect' },
    ] }),
  },
  {
    id: 'injury_claim', weight: (s) => (s.st.flags.injuries ?? 0) > 0 ? 0.8 : 0,
    make: (s) => ({ title: 'Injury complaint', body: 'An injured customer is threatening to make a public complaint about your matting.', options: [
      { label: 'Offer compensation', effect: 'pay', detail: '£1,200, avoids bad press' },
      { label: 'Commission a safety review', effect: 'review', detail: `£${(800 + s.st.walls.length * 150).toLocaleString()}: all walls fully inspected & re-padded` },
      { label: 'Dispute it', effect: 'dispute', detail: '50% chance of a reputation hit' },
    ] }),
  },
];

/** Put a decision on the desk: a particular one, or whatever suits the gym today. */
export function raiseDilemma(sim: Sim, want?: string) {
  const st = sim.st;
  st.dilemmas = st.dilemmas.filter((d) => d.expires > st.day);
  if (st.dilemmas.length) return;
  const heavy = st.day < 8 ? ['energy', 'competitor', 'poach'] : []; // nothing unkind in the first week
  // the first two days are for the light-hearted ones
  const pool = [...(st.day < 2 ? [] : DILEMMAS), ...HAPPENINGS].filter((d) => (want ? d.id === want : !heavy.includes(d.id)) && d.weight(sim) > 0 && (st.flags['dl_' + d.id] ?? -99) < st.day - 20);
  if (!pool.length) return;
  const d = sim.rng.weighted(pool, pool.map((p) => p.weight(sim)));
  const made = d.make(sim);
  if (!made) return;
  st.flags['dl_' + d.id] = st.day;
  st.dilemmas.push({ id: st.nextId++, defId: d.id, expires: st.day + 3, ...made });
  sim.notify('warn', made.title, 'A decision is waiting for you.');
}

export function resolveDilemma(sim: Sim, id: number, opt: number) {
  const st = sim.st;
  const d = st.dilemmas.find((x) => x.id === id);
  if (!d) return;
  const eff = d.options[opt]?.effect;
  st.dilemmas = st.dilemmas.filter((x) => x !== d);
  const mod = (m: { id: string; label: string; days: number; demand?: number; energy?: number; rep?: number }) => st.modifiers.push({ id: m.id, label: m.label, until: st.day + m.days, demand: m.demand, energy: m.energy, rep: m.rep });
  switch (d.defId) {
    case 'payround': {
      const k = eff === 'full' ? 0.06 : eff === 'half' ? 0.03 : 0;
      for (const s of st.staff) { s.salary = Math.round(s.salary * (1 + k)); s.morale = clamp(s.morale + (k === 0.06 ? 0.14 : k ? 0.05 : -0.12), 0, 1); }
      break;
    }
    case 'clash': {
      const a = st.staff.find((x) => x.id === d.data?.a), b = st.staff.find((x) => x.id === d.data?.b), k = d.data?.k as string;
      if (!a || !b) break;
      if (eff === 'talk') { sim.expense('Bonuses', 250); easeBond(st, k, sim.rng.chance(0.75) ? 0.1 : -0.35); }
      else if (eff === 'split') { a.shift = 'early'; b.shift = 'late'; easeBond(st, k, -0.4); }
      else { for (const s of [a, b]) s.morale = clamp(s.morale - 0.1, 0, 1); if (sim.rng.chance(0.4)) easeBond(st, k, 0); }
      break;
    }
    case 'poach': {
      const s = st.staff.find((x) => x.id === d.data?.staff);
      if (!s) break;
      if (eff === 'raise') { s.salary = Math.round(s.salary * 1.25); s.morale = clamp(s.morale + 0.25, 0, 1); }
      else if (eff === 'bonus') { sim.expense('Bonuses', 1500); s.morale = clamp(s.morale + 0.15, 0, 1); }
      else { st.staff.splice(st.staff.indexOf(s), 1); sim.notify('bad', `${s.name} left`, 'They joined the competitor.'); }
      break;
    }
    case 'energy':
      if (eff === 'fix') mod({ id: 'energyfix', label: 'Fixed energy rate', days: 60, energy: 1.15 });
      else mod({ id: 'energyshock', label: 'Energy price spike', days: 21, energy: 1.6 });
      break;
    case 'competitor':
      if (eff === 'promo') { sim.expense('Marketing', 2500); mod({ id: 'promo', label: 'Loyalty promotion', days: 14, demand: 1.1 }); st.competitorPressure = clamp(st.competitorPressure + 0.05, 0, 1); }
      else if (eff === 'pricecut') { st.prices.dayPass = Math.round(st.prices.dayPass * 0.85); st.competitorPressure = clamp(st.competitorPressure + 0.08, 0, 1); }
      else st.competitorPressure = clamp(st.competitorPressure + 0.15, 0, 1);
      break;
    case 'influencer': {
      if (eff !== 'yes') break;
      const routes = st.walls.flatMap((w) => w.routes);
      const fresh = routes.length ? routes.reduce((s, r) => s + routeFreshness(r, st.day), 0) / routes.length : 0;
      if (fresh > 0.45) { mod({ id: 'influencer', label: 'Viral video', days: 14, demand: 1.35 }); st.reputation = clamp(st.reputation + 0.08, 0, 5); sim.notify('good', 'The video went viral!', 'Your fresh setting impressed. Expect more visitors.'); }
      else { st.reputation = clamp(st.reputation - 0.06, 0, 5); sim.notify('bad', 'Lukewarm review', 'The creator called your routes "a bit tired".'); }
      break;
    }
    case 'leak': { const r = fixRoof(sim, eff ?? 'bucket'); if (!r.ok && r.reason) sim.notify('warn', 'The roof', r.reason); break; }
    case 'protest': { const r = answerProtest(sim, eff ?? 'wait'); if (!r.ok) { sim.notify('warn', CAMPAIGN, r.reason ?? ''); answerProtest(sim, 'wait'); } break; }
    case 'tv': answerTv(sim, eff ?? 'no', Number(d.data?.fee ?? 1500)); break;
    case 'pigeon':
      if (eff === 'hawk') { sim.expense('Repairs', 280); sim.notify('info', 'The pigeon has reconsidered', 'The hawk’s name was Susan. Several people asked for a photo with her.'); }
      else if (eff === 'shirt') { sim.expense('Marketing', 160); sim.income('Retail', 420); mod({ id: 'pigeon', label: 'Everyone loves the pigeon', days: 12, demand: 1.05 }); sim.notify('good', 'The pigeon shirts sold out', 'It has been named Crimpy. It has not commented.'); }
      else st.floorDirt = clamp(st.floorDirt + 0.12, 0, 1);
      break;
    case 'proposal': {
      if (eff === 'set') sim.expense('Holds & setting', 220);
      const p = st.people.find((q) => q.id === d.data?.p), yes = sim.rng.chance(eff === 'set' ? 0.95 : 0.8);
      if (p) p.loyalty = clamp(p.loyalty + (yes ? 0.4 : -0.1), 0, 1);
      if (yes) { st.reputation = clamp(st.reputation + (eff === 'set' ? 0.05 : 0.02), 0, 5); sim.notify('good', 'They said yes', 'From the top of the wall, quite loudly. Everyone clapped, including the person on the auto belay who couldn’t.'); const w = st.walls[0]; if (w) sim.party = { x: w.x + 1, z: w.z + 1, n: (sim.party?.n ?? 0) + 1 }; }
      else sim.notify('info', 'They said “let’s talk at the bottom”', 'They’re fine. They’re having a coffee.');
      break;
    }
    default: HAPPENING_BY_ID[d.defId]?.answer(sim, eff ?? '', d.data ?? {}); break;
    case 'supplier':
      if (eff === 'buy') { sim.expense('Holds & setting', Math.round(2000 + st.walls.length * 300)); for (const w of st.walls) for (const r of w.routes) r.quality = clamp(r.quality + 0.04, 0, 1); }
      break;
    case 'school':
      if (eff === 'yes') { sim.income('Classes', 450); st.reputation = clamp(st.reputation + 0.03, 0, 5); sim.count('contracts:Community', 0); }
      break;
    case 'injury_claim':
      st.flags.injuries = 0;
      if (eff === 'pay') sim.expense('Compensation', 1200);
      else if (eff === 'review') { sim.expense('Safety review', 800 + st.walls.length * 150); for (const w of st.walls) { w.safety = 1; w.condition = Math.max(w.condition, 0.9); w.lastInspectDay = st.day; } }
      else if (sim.rng.chance(0.5)) { st.reputation = clamp(st.reputation - 0.15, 0, 5); sim.notify('bad', 'Bad press', 'A local paper ran the injury story.'); }
      break;
  }
}

export function dailyProgress(sim: Sim) {
  const st = sim.st;
  if (st.flags.startPlots === undefined) { let n = 0; st.lot.owned.forEach((o) => (n += o ? 1 : 0)); st.flags.startPlots = n; }
  if (st.flags.proToday) { st.stats.proVisits++; st.flags.proToday = 0; sim.notify('good', 'A pro climber visited!', 'A professional athlete trained here today. Word gets around.'); }
  growthDaily(sim);
  contractOffers(sim);
  contractsDaily(sim);
  checkGoals(sim);
  st.dilemmas = st.dilemmas.filter((d) => d.expires > st.day);
  st.modifiers = st.modifiers.filter((m) => m.until > st.day);
  st.competitorPressure = clamp(st.competitorPressure - 0.002, 0.05, 1);
  // energy market drift
  st.energyPrice = clamp(st.energyPrice + sim.rng.gauss(0, 0.01), 0.8, 1.3);
  // stale-route nudges
  const stale = st.walls.filter((w) => w.routes.length && w.routes.every((r) => routeFreshness(r, st.day) < 0.15));
  if (stale.length && st.day % 5 === 0) sim.notify('warn', 'Routes are getting stale', `${stale.length} wall${stale.length > 1 ? 's have' : ' has'} routes over 5 weeks old. Customers notice — queue a reset.`);
  const dirtyToilets = st.objects.filter((o) => OBJ_BY_ID[o.type].provides.includes('toilet') && o.dirt > 0.6);
  if (dirtyToilets.length && !st.staff.some((s) => s.role === 'cleaner')) sim.notify('warn', 'Toilets need cleaning', 'Hire a cleaner — dirty facilities hurt satisfaction.');
}
