// Progression: research, contracts, milestones, scenario objectives and
// systemic events (dilemmas with trade-offs).
import type { Sim } from './sim';
import type { GameState, Contract, Dilemma } from './types';
import { RESEARCH_BY_ID } from '../content/research';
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
    case 'totalVisitors': return st.stats.totalVisitors;
    case 'totalSends': return st.stats.totalSends;
    case 'routesSet': return st.stats.routesSet;
    case 'compsHosted': return st.stats.compsHosted;
    case 'proVisits': return st.stats.proVisits;
    case 'classesRun': return st.stats.classesRun;
    case 'staff': return st.staff.length;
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

// ------------------------------------------------------------------ research
export function canResearch(sim: Sim, id: string): { ok: boolean; reason?: string } {
  const st = sim.st;
  const def = RESEARCH_BY_ID[id];
  if (!def) return { ok: false, reason: 'Unknown' };
  if (st.research.done.includes(id)) return { ok: false, reason: 'Already researched' };
  if (st.research.active?.id === id) return { ok: false, reason: 'In progress' };
  for (const r of def.req) if (!st.research.done.includes(r)) return { ok: false, reason: `Requires ${RESEARCH_BY_ID[r].name}` };
  if (def.stars && st.reputation < def.stars) return { ok: false, reason: `Requires ${def.stars}★ reputation` };
  return { ok: true };
}

export function startResearch(sim: Sim, id: string) {
  const st = sim.st;
  const c = canResearch(sim, id);
  if (!c.ok) return c;
  if (st.research.active) { if (!st.research.queue.includes(id)) st.research.queue.push(id); return { ok: true, reason: 'Queued' }; }
  const def = RESEARCH_BY_ID[id];
  if (!sim.canAfford(def.cost)) return { ok: false, reason: 'Not enough money' };
  sim.expense('Research', def.cost);
  st.research.active = { id, progress: 0 };
  return { ok: true };
}

function researchDaily(sim: Sim) {
  const st = sim.st;
  const a = st.research.active;
  if (!a) {
    // pull from queue
    while (st.research.queue.length) {
      const id = st.research.queue.shift()!;
      const r = startResearch(sim, id);
      if (r.ok) break;
    }
    return;
  }
  const def = RESEARCH_BY_ID[a.id];
  const desks = st.objects.filter((o) => OBJ_BY_ID[o.type].provides.includes('research')).length;
  const speed = 1 + Math.min(desks, 4) * 0.3 + (st.staff.some((s) => s.role === 'manager') ? 0.15 : 0);
  a.progress += speed / def.days;
  if (a.progress >= 1) {
    st.research.done.push(a.id);
    st.research.active = null;
    sim.notify('good', 'Research complete', `${def.name}: ${def.unlocks.join(', ')}.`);
    researchDaily(sim);
  }
}

// ------------------------------------------------------------------ contracts
function contractOffers(sim: Sim) {
  const st = sim.st;
  st.contracts = st.contracts.filter((c) => !(c.status === 'offer' && c.offerExpires < st.day));
  const offers = st.contracts.filter((c) => c.status === 'offer').length;
  if (offers >= 3 || (st.day % 4 !== 1 && offers > 0)) return;
  const pool = CONTRACTS.filter((d) => d.minStars <= st.reputation + 0.25 && !st.contracts.some((c) => c.defId === d.id && (c.status === 'offer' || c.status === 'active')));
  if (!pool.length) return;
  const d = sim.rng.weighted(pool, pool.map((p) => p.weight));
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
      if (c.reward.research && st.research.active) st.research.active.progress += c.reward.research / RESEARCH_BY_ID[st.research.active.id].cost;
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
function milestonesDaily(sim: Sim) {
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
      o.done = true;
      sim.notify('milestone', `Objective complete (${o.star}★)`, o.label);
    }
  }
  if (st.objectives.length && st.objectives.every((o) => o.done) && !st.scenarioDone) {
    st.scenarioDone = true;
    sim.notify('milestone', 'Scenario complete — 5 stars!', `${st.gymName} has achieved every objective. You can keep playing.`);
  }
}

// ------------------------------------------------------------------ dilemmas
interface DilemmaDef { id: string; weight: (s: Sim) => number; make: (s: Sim) => Omit<Dilemma, 'id' | 'defId' | 'expires'> | null }
const DILEMMAS: DilemmaDef[] = [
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
  {
    id: 'leak', weight: (s) => s.st.day > 10 ? 0.35 : 0,
    make: () => ({ title: 'Roof leak!', body: 'Heavy rain has found a gap in the roof above the climbing hall. Water is dripping near the mats.', options: [
      { label: 'Emergency repair', effect: 'repair', detail: '£3,200, fixed today' },
      { label: 'Patch it cheaply', effect: 'patch', detail: '£600; cleanliness & mat condition suffer for a while' },
    ] }),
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

function dilemmasDaily(sim: Sim) {
  const st = sim.st;
  st.dilemmas = st.dilemmas.filter((d) => d.expires > st.day);
  if (st.dilemmas.length || st.day < 3 || !sim.rng.chance(0.16)) return;
  const pool = DILEMMAS.filter((d) => d.weight(sim) > 0 && (st.flags['dl_' + d.id] ?? -99) < st.day - 20);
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
    case 'leak':
      if (eff === 'repair') sim.expense('Repairs', 3200);
      else { sim.expense('Repairs', 600); st.floorDirt = clamp(st.floorDirt + 0.25, 0, 1); for (const w of st.walls) w.condition = clamp(w.condition - 0.1, 0, 1); }
      break;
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
  researchDaily(sim);
  contractOffers(sim);
  contractsDaily(sim);
  milestonesDaily(sim);
  dilemmasDaily(sim);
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
