// Sponsorship: brands offer you a deal, you hang their name on a wall, and they pay you every
// day for as long as you keep your side of it. Some of them can't stand each other.
import type { Sim } from './sim';
import type { ClimbWall, GameState } from './types';
import type { Result } from './actions';
import { BRANDS, BRAND_BY_ID, type Brand } from '../content/brands';
import { OBJ_BY_ID, type ShopItem } from '../content/objects';
import { WALL_BY_ID } from '../content/walls';
import { metric } from './progress';
import { giveClips, post, town } from './town';
import { clamp } from '../util/math';

export interface Deal { brand: string; since: number; until: number; pay: number; bad: number; good: number }
export interface SponsorState { deals: Deal[]; offers: { brand: string; until: number }[]; rested: Record<string, number>; next: number; done: number }
export function sponsors(st: GameState): SponsorState { const t = town(st); return (t.sponsors ??= { deals: [], offers: [], rested: {}, next: Math.max(2, st.day + 1), done: 0 }); }
export const sponsorSlots = (sim: Sim) => clamp(sim.st.grade, 1, 4) + (sim.has('r_sponsor') ? 1 : 0);
export const sponsoredBy = (st: GameState, id: string) => !!st.town?.sponsors?.deals.some((d) => d.brand === id);
export const dailyPay = (sim: Sim, b: Brand) => Math.round((b.sponsor!.pay * (0.8 + sim.st.reputation * 0.12) * (sim.has('r_sponsor') ? 1.2 : 1)) / 5) * 5;

/** Are you doing what they asked? */
export function keeping(sim: Sim, b: Brand, since = sim.st.day): { ok: boolean; now: string } {
  const st = sim.st, w = b.sponsor!.wants, provides = (tag: string) => st.objects.some((o) => OBJ_BY_ID[o.type].provides.includes(tag));
  const n = w.target ?? 0, num = (v: number) => ({ ok: v >= n, now: `${v} so far` }), pct = (v: number) => ({ ok: v >= n, now: `${Math.round(v * 100)}% now` });
  switch (w.kind) {
    case 'fresh': return pct(metric(st, 'freshness'));
    case 'clean': return pct(metric(st, 'cleanliness'));
    case 'drop': return num(st.walls.filter((q) => WALL_BY_ID[q.type].landing).length);
    case 'roped': return num(metric(st, 'walls_roped'));
    case 'ice': return num(st.walls.filter((q) => WALL_BY_ID[q.type].room).length);
    case 'hard': return num(st.walls.flatMap((q) => q.routes).filter((r) => r.grade >= 8.5).length);
    case 'kids': return num(st.walls.filter((q) => WALL_BY_ID[q.type].discipline === 'kids').length);
    case 'shop': return { ok: provides('buy') && st.objects.some((o) => OBJ_BY_ID[o.type].sells), now: provides('buy') ? 'Open' : 'No shop yet' };
    case 'food': return { ok: provides('coffee') || provides('pizza') || provides('snack'), now: 'A café, pizza or a vending machine' };
    case 'plant': return { ok: town(st).plant !== undefined, now: '' };
    // an event some time during the deal: nobody minds until the end
    case 'events': { const held = st.events.filter((e) => e.status === 'done' && e.day >= since).length; return { ok: held >= n, now: held ? 'Done' : 'Not yet' }; }
    default: return { ok: true, now: '' };
  }
}
export const lateOk = (b: Brand) => b.sponsor!.wants.kind === 'events';

export function signSponsor(sim: Sim, id: string): Result {
  const st = sim.st, s = sponsors(st), b = BRAND_BY_ID[id], d = b.sponsor!;
  if (!s.offers.some((o) => o.brand === id)) return { ok: false, reason: 'That offer has gone' };
  const foe = s.deals.find((q) => q.brand === d.rival || BRAND_BY_ID[q.brand].sponsor!.rival === id);
  if (!foe && s.deals.length >= sponsorSlots(sim)) return { ok: false, reason: 'You have as many sponsors as your grade allows' };
  if (foe) { end(sim, foe); post(sim, { who: BRAND_BY_ID[foe.brand].name, text: `We hear ${st.gymName} has found somebody new. We’re fine. We’re absolutely fine. ${b.name}, though? Really?`, tone: -1, likes: 90 }); }
  s.offers = s.offers.filter((o) => o.brand !== id);
  s.deals.push({ brand: id, since: st.day, until: st.day + d.days, pay: dailyPay(sim, b), bad: 0, good: 0 });
  sim.income('Sponsorship', d.signing); perkOn(sim, b, st.day + d.days); sim.routeVersion++; sim.count('sponsorsSigned');
  sim.notify('good', `${b.name} is sponsoring you`, `£${d.signing.toLocaleString()} to sign. ${d.quirk}`);
  post(sim, { who: b.name, text: `Delighted to be teaming up with ${st.gymName}. ${b.slogan}.`, tone: 1, likes: 60 + Math.round(st.reputation * 70) });
  return { ok: true };
}
function perkOn(sim: Sim, b: Brand, until: number) { const st = sim.st, d = b.sponsor!; st.modifiers = st.modifiers.filter((m) => m.id !== 'sp_' + b.id); if (d.demand) st.modifiers.push({ id: 'sp_' + b.id, label: `Sponsored by ${b.name}`, until, demand: d.demand }); }
function end(sim: Sim, q: Deal) { const s = sponsors(sim.st); s.deals = s.deals.filter((x) => x !== q); s.rested[q.brand] = sim.st.day + 12; sim.st.modifiers = sim.st.modifiers.filter((m) => m.id !== 'sp_' + q.brand); sim.routeVersion++; }
/** Leaving in the first half of a deal means giving back half of the signing fee. */
export const payBack = (sim: Sim, q: Deal) => { const d = BRAND_BY_ID[q.brand].sponsor!; return sim.st.day - q.since < d.days / 2 ? Math.round(d.signing / 2) : 0; };
export function dropSponsor(sim: Sim, id: string): Result {
  const q = sponsors(sim.st).deals.find((x) => x.brand === id); if (!q) return { ok: false, reason: 'Already gone' };
  const back = payBack(sim, q); end(sim, q); if (back) sim.expense('Sponsorship', back); sim.notify('info', `You’ve parted ways with ${BRAND_BY_ID[id].name}`, `${back ? `You’ve given back £${back.toLocaleString()} of the signing fee. ` : ''}The banner has been folded up very carefully by somebody who has clearly never folded a banner.`); return { ok: true };
}
export function turnDown(sim: Sim, id: string): Result { const s = sponsors(sim.st); s.offers = s.offers.filter((o) => o.brand !== id); s.rested[id] = sim.st.day + 8; return { ok: true }; }

export function sponsorsDaily(sim: Sim) {
  const st = sim.st, s = sponsors(st);
  for (const q of [...s.deals]) {
    const b = BRAND_BY_ID[q.brand], d = b.sponsor!, k = keeping(sim, b, q.since), late = lateOk(b), fine = k.ok || late;
    sim.income('Sponsorship', Math.round(q.pay * (fine ? 1 : 0.4)));
    if (fine) { q.good++; q.bad = Math.max(0, q.bad - 1); } else if (++q.bad === 2) sim.notify('warn', `${b.name} would like a word`, `They asked for one thing: ${d.wants.text.toLowerCase()}. They’re paying less until it’s sorted, and they’ll leave in four days.`);
    if (d.rep && fine) st.reputation = clamp(st.reputation + d.rep, 0, 5);
    if (d.staff) for (const x of st.staff) x.experience += 1;
    if (q.bad >= 6) { const back = payBack(sim, q); end(sim, q); if (back) sim.expense('Sponsorship', back); st.reputation = clamp(st.reputation - 0.03, 0, 5); sim.notify('bad', `${b.name} has pulled out`, `They took the banner, the free samples and one of the good pens.${back ? ` They’d also like £${back.toLocaleString()} of the signing fee back.` : ''}`); continue; }
    if (st.day >= q.until) {
      end(sim, q); s.done++;
      if (k.ok) { const bonus = Math.round((d.signing * 0.8) / 50) * 50; sim.income('Sponsorship', bonus); giveClips(sim, 1); s.offers.push({ brand: b.id, until: st.day + 6 }); sim.notify('good', `${b.name} got what they came for`, `A £${bonus.toLocaleString()} bonus and a gold carabiner. They’d like to sign again.`); }
      else sim.notify('info', `The ${b.name} deal is over`, `You didn’t quite manage it: ${d.wants.text.toLowerCase()}. No hard feelings, no bonus.`);
    } else if (sim.rng.chance(0.13)) post(sim, { who: b.name, text: sim.rng.pick(d.posts), tone: 1, likes: 80 + Math.round(st.reputation * sim.rng.range(30, 120)) });
  }
  s.offers = s.offers.filter((o) => o.until > st.day);
  if (st.day >= s.next && s.offers.length < 2) {
    const pool = BRANDS.filter((b) => b.sponsor && b.sponsor.stars <= st.reputation + 0.15 && !s.deals.some((q) => q.brand === b.id) && !s.offers.some((o) => o.brand === b.id) && (s.rested[b.id] ?? 0) <= st.day);
    if (pool.length) {
      // brands mostly get in touch when they can see you've already got what they want
      const b = sim.rng.weighted(pool, pool.map((q) => (keeping(sim, q).ok ? 1 : 0.35) * (0.6 + q.sponsor!.stars * 0.35)));
      s.offers.push({ brand: b.id, until: st.day + 6 }); sim.notify('info', `${b.name} would like to sponsor you`, `“${b.slogan}.” £${dailyPay(sim, b)} a day. See Town, Sponsors.`);
    }
    s.next = st.day + sim.rng.int(3, 5);
  }
}

/** Which wall carries whose name: big ones first, and a drop for whoever paid for a drop. */
export function wallBrands(st: GameState): Map<number, Brand> {
  const out = new Map<number, Brand>(), deals = st.town?.sponsors?.deals ?? []; if (!deals.length) return out;
  const ok = (w: ClimbWall) => { const d = WALL_BY_ID[w.type]; return !d.room && !d.game && d.discipline !== 'training' && d.discipline !== 'kids'; };
  const walls = st.walls.filter(ok).sort((a, b) => b.width * WALL_BY_ID[b.type].profile[0].len - a.width * WALL_BY_ID[a.type].profile[0].len || a.id - b.id);
  const rounds = walls.length >= deals.length * 3 ? 2 : 1;
  for (let r = 0; r < rounds; r++) for (const q of deals) {
    const b = BRAND_BY_ID[q.brand], k = b.sponsor!.wants.kind, free = walls.filter((w) => !out.has(w.id));
    const w = (k === 'drop' && free.find((x) => WALL_BY_ID[x.type].landing)) || (k === 'roped' && free.find((x) => ['toprope', 'lead', 'autobelay'].includes(WALL_BY_ID[x.type].discipline))) || free[0]; if (w) out.set(w.id, b);
  }
  return out;
}

// ---------------------------------------------------------------- the shop
export interface Range { brand: string; name: string; unit: number; price: number; want: number; note: string }
export function rangeOf(sim: Sim, item: ShopItem, brand: string | undefined, base: { cost: number; want: number }): Range {
  const b = brand ? BRAND_BY_ID[brand] : undefined, s = b?.stocks?.[item], mk = sim.st.prices.retailMarkup * 1.25;
  if (!b || !s) return { brand: '', name: '', unit: base.cost, price: Math.round(base.cost * mk), want: base.want, note: '' };
  const friend = sponsoredBy(sim.st, b.id) ? 0.75 : 1, scarper = item === 'shoes' && sponsoredBy(sim.st, 'scarper') ? 0.88 : 1;
  return { brand: b.id, name: s.name, unit: Math.max(1, Math.round(base.cost * s.cost * friend * scarper)), price: Math.round(base.cost * s.cost * mk), want: base.want * s.want, note: s.note };
}
