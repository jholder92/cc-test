// Money: where you stand, what you charge, and ways to get more of it.
import { useState } from 'react';
import type { Ctx } from '../GameScreen';
import type { Prices } from '../../sim/types';
import * as A from '../../sim/actions';
import { defaultPrices } from '../../sim/create';
import { objectsProviding } from '../../sim/layout';
import { SCENARIO_BY_ID } from '../../content/progression';
import { WALL_BY_ID } from '../../content/walls';
import { audio } from '../../audio/audio';
import { BarPair, Breakdown } from '../charts';
import { money, sumVals } from '../common';
import { Icon, Pic, type PicKind } from './art';
import { Seg, Step, tap } from './bits';

type P = { k: keyof Prices; name: string; per?: string; min: number; max: number; step: number; pic: [PicKind, string]; on?: (ctx: Ctx) => boolean };
const has = (tag: string) => (c: Ctx) => objectsProviding(c.sim.st, tag).length > 0, roped = (c: Ctx) => c.sim.st.walls.some((w) => ['toprope', 'lead', 'autobelay'].includes(WALL_BY_ID[w.type].discipline));
const GROUPS: [string, P[]][] = [
  ['At the door', [{ k: 'dayPass', name: 'Day pass', min: 4, max: 30, step: 0.5, pic: ['objects', 'desk'] }, { k: 'shoeHire', name: 'Shoe hire', min: 0, max: 10, step: 0.5, pic: ['objects', 'shoe_rack'] }, { k: 'harnessHire', name: 'Harness hire', min: 0, max: 10, step: 0.5, pic: ['objects', 'shop_harness'], on: roped }]],
  ['Every month', [{ k: 'member', name: 'Membership', min: 20, max: 110, step: 1, pic: ['objects', 'lockers'] }, { k: 'premium', name: 'Premium', min: 30, max: 160, step: 1, pic: ['objects', 'gold_biner'] }, { k: 'offpeak', name: 'Off-peak', min: 15, max: 90, step: 1, pic: ['objects', 'lamp'] }, { k: 'youth', name: 'Youth', min: 10, max: 80, step: 1, pic: ['objects', 'softplay'] }]],
  ['Food and drink', [{ k: 'coffee', name: 'Coffee', min: 1, max: 6, step: 0.1, pic: ['objects', 'cafe_counter'], on: has('coffee') }, { k: 'food', name: 'Food', min: 2, max: 12, step: 0.25, pic: ['objects', 'table'], on: has('coffee') }, { k: 'pizza', name: 'Pizza', min: 4, max: 18, step: 0.5, pic: ['objects', 'pizza_counter'], on: has('pizza') }]],
  ['Classes and shop', [{ k: 'classIntro', name: 'Intro class', min: 10, max: 60, step: 1, pic: ['walls', 'b_slab'] }, { k: 'classKids', name: 'Kids’ class', min: 5, max: 40, step: 1, pic: ['walls', 'k_kids'] }, { k: 'classCoaching', name: 'Coaching', min: 10, max: 80, step: 1, pic: ['objects', 'fingerboard'], on: (c) => c.sim.has('r_coaching') }, { k: 'retailMarkup', name: 'Shop markup', min: 1, max: 2.5, step: 0.05, pic: ['objects', 'shop_counter'], on: (c) => c.sim.has('r_retail') }]],
];
export function Money({ ctx, tab }: { ctx: Ctx; tab?: string }) {
  const { sim } = ctx, st = sim.st, [view, setView] = useState<'how' | 'prices' | 'more'>((tab as 'prices') ?? 'how');
  const L = st.ledger.slice(-14), net = st.ledger.slice(-7).reduce((s, d) => s + sumVals(d.income) - sumVals(d.expense), 0), today = sumVals(st.today.income), spent = sumVals(st.today.expense);
  const add = (k: 'income' | 'expense') => { const m: Record<string, number> = {}; for (const d of [...st.ledger.slice(-7), st.today]) for (const [c, v] of Object.entries(d[k])) m[c] = (m[c] ?? 0) + v; return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 7); };
  const base = defaultPrices(SCENARIO_BY_ID[st.scenarioId]), say = (r: A.Result, title?: string) => { if (r.ok) { audio.play('cash'); if (title) ctx.toast('good', title); } else { audio.play('bad'); ctx.toast('bad', r.reason ?? 'Not possible'); } };
  const camp = st.marketing.campaign && st.marketing.campaign.until > st.day ? st.marketing.campaign.until - st.day : 0, lim = 20000 + st.reputation * 20000;
  return <>
    <div className="f-cash"><div><small>In the bank</small><b>{st.sandbox?.infiniteMoney || st.cheatMoney ? 'Unlimited' : money(st.money)}</b></div><div><small>Taken today</small><b>{money(today)}</b></div><div><small>Last 7 days</small><b className={net < 0 ? 'bad' : 'good'}>{st.ledger.length ? (net > 0 ? '+' : '') + money(net) : 'Too soon'}</b></div></div>
    <Seg on={view} set={setView} items={[['how', 'How it’s going', 'chart'], ['prices', 'Prices', 'tag'], ['more', 'Adverts & bank', 'megaphone']]} />
    {view === 'how' && <>
      {L.length > 0 && <div className="card col"><h4>In and out, each day</h4><BarPair a={L.map((d) => sumVals(d.income))} b={L.map((d) => sumVals(d.expense))} labels={L.map((d) => `Day ${d.day + 1}`)} names={['In', 'Out']} /></div>}
      <div className="card col"><h4>What brings it in</h4>{today || L.length ? <Breakdown items={add('income')} color="var(--s1)" /> : <span className="muted">Nothing yet. The first day passes will show up here.</span>}</div>
      <div className="card col"><h4>Where it goes</h4>{spent || L.length ? <Breakdown items={add('expense')} color="var(--s2)" /> : <span className="muted">Nothing yet. Wages and bills are paid when you close.</span>}</div>
    </>}
    {view === 'prices' && <>{GROUPS.map(([g, rows]) => { const l = rows.filter((p) => !p.on || p.on(ctx)); return l.length > 0 && <section key={g} className="f-sec"><h4>{g}</h4><div className="f-prices">{l.map((p) => {
      const v = st.prices[p.k], r = v / (base[p.k] || 1), word = v === 0 ? 'Free' : r < 0.85 ? 'A bargain' : r < 1.12 ? 'Fair' : r < 1.35 ? 'A bit steep' : 'Expensive', cls = r > 1.35 ? 'b' : r > 1.12 ? 'm' : 'g', set = (d: number) => A.setPrice(sim, p.k, Math.round(Math.max(p.min, Math.min(p.max, v + d)) * 100) / 100);
      return <div key={p.k}><Pic kind={p.pic[0]} id={p.pic[1]} /><span><b>{p.name}</b><small className={cls}>{word}</small></span><Step label={p.name} value={p.k === 'retailMarkup' ? `×${v.toFixed(2)}` : `£${v % 1 ? v.toFixed(2) : v}`} noDown={v <= p.min} noUp={v >= p.max} down={() => set(-p.step)} up={() => set(p.step)} /></div>; })}</div></section>; })}
      <p className="muted">Steeper prices earn more from each visit, but fewer people join and more of them grumble.</p></>}
    {view === 'more' && <>
      <div className="card col"><h4><Icon n="megaphone" />Adverts</h4><div className="row"><span>Spend each day</span><span className="spacer" /><Step label="adverts" value={money(st.marketing.budget)} noDown={st.marketing.budget <= 0} noUp={st.marketing.budget >= 1500} down={() => A.setMarketing(sim, Math.max(0, st.marketing.budget - 20))} up={() => A.setMarketing(sim, Math.min(1500, st.marketing.budget + 20))} /></div><span className="muted">More people hear about you. It’s most useful once there’s room for them.</span>
        <div className="row wrap"><span style={{ flex: 1, minWidth: 150 }}><b>Big social media push</b><br /><span className="muted">A busier ten days</span></span>{camp ? <span className="tag good">{camp} days left</span> : <button className="btn primary" onClick={() => say(A.runCampaign(sim), 'Your campaign is live')}>Launch, £3,000</button>}</div></div>
      <div className="card col"><h4><Icon n="bank" />The bank</h4><div className="row"><span>You owe</span><span className="spacer" /><b>{money(st.loan)}</b></div><span className="muted">They’ll lend you up to {money(lim)}. A better reputation raises that. Interest is about 1% a month.</span>
        <div className="row wrap">{[5000, 10000, 25000].map((v) => <button key={v} className="btn" disabled={st.loan + v > lim} onClick={() => say(A.takeLoan(sim, v))}>Borrow {money(v)}</button>)}</div>
        {st.loan > 0 && <div className="row wrap"><button className="btn" onClick={() => say(A.repayLoan(sim, Math.min(5000, st.loan)))}>Pay back {money(Math.min(5000, st.loan))}</button><button className="btn" onClick={() => say(A.repayLoan(sim, st.loan))}>Pay it all back</button></div>}</div>
      <button className="f-row" onClick={tap(() => ctx.openPanel('town', 'sponsors'))}><Icon n="sponsors" /><span><b>Sponsors</b><small>Brands pay you to hang their name on a wall</small></span></button>
      <button className="f-row" onClick={tap(() => ctx.openPanel('contracts'))}><Icon n="contracts" /><span><b>Contracts</b><small>Schools and companies with a job for you</small></span></button>
    </>}
  </>;
}
