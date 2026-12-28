import { canShow, showStep } from '../fresh/steps';
import { stepsNow } from '../../sim/pace';
import { useState } from 'react';
import type { Ctx } from '../GameScreen';
import type { PanelId } from '../hud';
import type { Prices } from '../../sim/types';
import { DAYS } from '../../sim/types';
import { LineChart, BarPair, Breakdown } from '../charts';
import { DeleteSave, money, pct, sumVals, Slider, Stars, StatLine, clock } from '../common';
import * as A from '../../sim/actions';
import { activeMembers, metric } from '../../sim/progress';
import { MILESTONES, SCENARIO_BY_ID } from '../../content/progression';
import { saveGame, listSaves, loadGame, deleteSave, isAuto } from '../../sim/save';
import { BringIn, CodeBox, SendSave } from '../SaveCodes';
import { StaffPanel, PeoplePanel, RoutesPanel, ProgrammePanel } from './Manage';
import { ContractsPanel } from './Progress';
import { GrowPanel, MoveOnCard } from './Grow';
import { tooLow } from '../../sim/growth';
import { WallSteps } from '../BuildDrawer';
import { TownPanel } from './Town';
import { SettingsBody, UiCard } from './SettingsPanel';
import { DevCard } from './DevCard';

const TITLES: Record<PanelId, string> = { town: 'Your town', finance: 'Finances', staff: 'Staff', people: 'Climbers & members', grow: 'Grow your gym', contracts: 'Contracts', routes: 'Route setting', rep: 'Reputation & satisfaction', programme: 'Classes & events', goals: 'Goals & milestones', messages: 'Messages', settings: 'Settings', save: 'Save & load' };
const WIDE = new Set<PanelId>(['finance', 'staff', 'people', 'routes', 'town']);

/** What's inside a panel, without its frame, so either set of menus can use it. */
export function PanelBody({ ctx, id, tab }: { ctx: Ctx; id: PanelId; tab?: string }) {
  let body = null;
  switch (id) {
    case 'town': body = <TownPanel key={tab} ctx={ctx} tab={tab} />; break;
    case 'finance': body = <FinancePanel ctx={ctx} />; break;
    case 'staff': body = <StaffPanel ctx={ctx} />; break;
    case 'people': body = <PeoplePanel ctx={ctx} />; break;
    case 'grow': body = <GrowPanel key={tab} ctx={ctx} tab={tab} />; break;
    case 'contracts': body = <ContractsPanel ctx={ctx} />; break;
    case 'routes': body = <RoutesPanel ctx={ctx} />; break;
    case 'programme': body = <ProgrammePanel ctx={ctx} />; break;
    case 'rep': body = <RepPanel ctx={ctx} />; break;
    case 'goals': body = <GoalsPanel ctx={ctx} />; break;
    case 'messages': body = <MessagesPanel ctx={ctx} />; break;
    case 'settings': body = <><SettingsBody settings={ctx.settings} setSettings={ctx.setSettings} st={ctx.sim.st} />
      <UiCard settings={ctx.settings} setSettings={ctx.setSettings} />
      <DevCard ctx={ctx} />
      <div className="row"><span className="spacer" /><button className="btn danger" onClick={ctx.exit}>Save & quit to menu</button></div></>; break;
    case 'save': body = <SavePanel ctx={ctx} />; break;
  }
  return body;
}

export function Panel({ ctx, id, tab, close }: { ctx: Ctx; id: PanelId; tab?: string; close: () => void }) {
  return (
    <div className={`panel ${WIDE.has(id) ? 'wide' : ''}`}>
      <div className="phead"><h2>{TITLES[id]}</h2><span className="spacer" /><button className="btn small ghost" onClick={close}>✕</button></div>
      <div className="pbody"><PanelBody ctx={ctx} id={id} tab={tab} /></div>
    </div>
  );
}

// ------------------------------------------------------------------ finance
const PRICE_ROWS: [keyof Prices, string, number, number, number][] = [
  ['dayPass', 'Day pass', 4, 30, 0.5], ['member', 'Membership / month', 20, 110, 1], ['premium', 'Premium / month', 30, 160, 1], ['offpeak', 'Off-peak / month', 15, 90, 1], ['youth', 'Youth / month', 10, 80, 1],
  ['shoeHire', 'Shoe hire', 0, 10, 0.5], ['harnessHire', 'Harness hire', 0, 10, 0.5], ['coffee', 'Coffee', 1, 6, 0.1], ['food', 'Food', 2, 12, 0.25], ['pizza', 'Pizza', 4, 18, 0.5],
  ['classIntro', 'Intro class', 10, 60, 1], ['classKids', 'Kids class', 5, 40, 1], ['classCoaching', 'Coaching session', 10, 80, 1], ['retailMarkup', 'Shop markup', 1, 2.5, 0.05],
];

function FinancePanel({ ctx }: { ctx: Ctx }) {
  const { sim } = ctx;
  const st = sim.st;
  const [tab, setTab] = useState<'overview' | 'pnl' | 'prices' | 'loans'>('overview');
  const L = st.ledger.slice(-28);
  const inc = L.map((d) => sumVals(d.income)), exp = L.map((d) => sumVals(d.expense));
  const labels = L.map((d) => `D${d.day + 1}`);
  const last7 = st.ledger.slice(-7);
  const prev7 = st.ledger.slice(-14, -7);
  const net7 = last7.reduce((s, d) => s + sumVals(d.income) - sumVals(d.expense), 0);
  const netPrev = prev7.reduce((s, d) => s + sumVals(d.income) - sumVals(d.expense), 0);
  const vis7 = last7.reduce((s, d) => s + d.visitors, 0);
  const todayNet = sumVals(st.today.income) - sumVals(st.today.expense);
  const agg = (k: 'income' | 'expense') => { const m: Record<string, number> = {}; for (const d of L) for (const [c, v] of Object.entries(d[k])) m[c] = (m[c] ?? 0) + v; return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const creditLimit = 20000 + st.reputation * 20000;
  return <>
    <div className="tabs">{(['overview', 'pnl', 'prices', 'loans'] as const).map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'pnl' ? 'Income & costs' : t === 'loans' ? 'Marketing & loans' : t[0].toUpperCase() + t.slice(1)}</button>)}</div>
    {tab === 'overview' && <>
      <div className="kpis">
        <div className="kpi"><div className="l">Cash</div><div className={`v ${st.money < 0 ? 'bad' : ''}`}>{money(st.money)}</div><div className="d dim">Loan {money(st.loan)}</div></div>
        <div className="kpi"><div className="l">Net · last 7 days</div><div className={`v ${net7 < 0 ? 'bad' : 'good'}`}>{money(net7)}</div><div className="d dim">{prev7.length ? `${net7 >= netPrev ? '▲' : '▼'} vs ${money(netPrev)} prior week` : 'First week'}</div></div>
        <div className="kpi"><div className="l">Today so far</div><div className={`v ${todayNet < 0 ? 'bad' : ''}`}>{money(todayNet)}</div><div className="d dim">costs settle at close</div></div>
        <div className="kpi"><div className="l">Visits · 7 days</div><div className="v">{vis7}</div><div className="d dim">{activeMembers(st)} members</div></div>
      </div>
      <div className="card col"><h4>Daily income vs expenses</h4><BarPair a={inc} b={exp} labels={labels} names={['Income', 'Expenses']} /></div>
      <div className="card col"><h4>Cash balance</h4><LineChart data={st.history.money.slice(-60)} labels={st.history.money.slice(-60).map((_, i, a) => `D${st.day - a.length + i + 1}`)} money name="Cash" zero={false} /></div>
    </>}
    {tab === 'pnl' && <>
      <div className="grid2">
        <div className="card col"><h4>Income · last 28 days</h4><Breakdown items={agg('income')} color="var(--s1)" /></div>
        <div className="card col"><h4>Expenses · last 28 days</h4><Breakdown items={agg('expense')} color="var(--s2)" /></div>
      </div>
      <div className="card col"><h4>Today</h4>
        <div className="grid2">
          <div className="kv">{Object.entries(st.today.income).map(([k, v]) => [<span key={k + 'a'}>{k}</span>, <span key={k + 'b'}>{money(v)}</span>])}</div>
          <div className="kv">{Object.entries(st.today.expense).map(([k, v]) => [<span key={k + 'a'}>{k}</span>, <span key={k + 'b'}>{money(v)}</span>])}</div>
        </div>
      </div>
    </>}
    {tab === 'prices' && <div className="card col">
      <span className="muted">Higher prices earn more per visit but reduce conversions and satisfaction for price-sensitive climbers.</span>
      <div className="grid2" style={{ gap: '8px 20px' }}>
        {PRICE_ROWS.map(([k, label, min, max, step]) => <Slider key={k} label={label} value={st.prices[k]} min={min} max={max} step={step} onChange={(v) => A.setPrice(sim, k, v)} fmt={(v) => (k === 'retailMarkup' ? `×${v.toFixed(2)}` : `£${v % 1 ? v.toFixed(2) : v}`)} />)}
      </div>
    </div>}
    {tab === 'loans' && <>
      <div className="card col">
        <h4>Marketing</h4>
        <Slider label="Daily marketing budget" value={st.marketing.budget} min={0} max={1500} step={10} onChange={(v) => A.setMarketing(sim, v)} fmt={(v) => `${money(v)}/day`} />
        <div className="row"><span className="muted">Social media campaign · {money(3000)} · +demand for 10 days</span><span className="spacer" />
          {st.marketing.campaign && st.marketing.campaign.until > st.day ? <span className="tag good">Running · {st.marketing.campaign.until - st.day} days left</span> : <button className="btn small" onClick={() => { const r = A.runCampaign(sim); if (!r.ok) ctx.toast('bad', r.reason!); }}>Launch</button>}
        </div>
      </div>
      <div className="card col">
        <h4>Bank loan</h4>
        <div className="kv"><span>Outstanding</span><span>{money(st.loan)}</span><span>Credit limit</span><span>{money(creditLimit)} <span className="dim">(rises with reputation)</span></span><span>Interest</span><span>~0.03% per day</span></div>
        <div className="row">
          {[5000, 10000, 25000].map((v) => <button key={v} className="btn small" onClick={() => { const r = A.takeLoan(sim, v); if (!r.ok) ctx.toast('bad', r.reason!); }}>Borrow {money(v)}</button>)}
          <span className="spacer" />
          <button className="btn small" disabled={!st.loan} onClick={() => A.repayLoan(sim, 5000)}>Repay £5,000</button>
          <button className="btn small" disabled={!st.loan} onClick={() => A.repayLoan(sim, st.loan)}>Repay all</button>
        </div>
      </div>
    </>}
  </>;
}

// ------------------------------------------------------------------ reputation
const REP_LABEL: Record<string, [string, number]> = { satisfaction: ['Customer satisfaction', 0.36], routes: ['Route quality & freshness', 0.14], variety: ['Grade & route variety', 0.1], facilities: ['Facilities & disciplines', 0.12], prestige: ['Prestige & events', 0.1], safety: ['Safety & maintenance', 0.08], cleanliness: ['Cleanliness', 0.06], community: ['Community & classes', 0.04] };
const SAT_LABEL: Record<string, string> = { routes: 'Routes', fun: 'Fun & challenge', queue: 'Queues', crowding: 'Crowding', facilities: 'Facilities', cleanliness: 'Cleanliness', price: 'Value for money', staff: 'Staff', safety: 'Safety', social: 'Social', atmosphere: 'Atmosphere' };

function RepPanel({ ctx }: { ctx: Ctx }) {
  const st = ctx.sim.st;
  const target = st.flags.repTarget ?? st.reputation;
  const sat = metric(st, 'satisfaction');
  const satF = Object.entries(st.satFactors).filter(([k]) => SAT_LABEL[k]).sort((a, b) => a[1] - b[1]);
  const maxAbs = Math.max(0.01, ...satF.map(([, v]) => Math.abs(v)));
  return <>
    <div className="kpis" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}>
      <div className="kpi"><div className="l">Reputation</div><div className="v"><Stars v={st.reputation} size={18} /></div><div className="d dim">{st.reputation.toFixed(2)} → trending to {target.toFixed(2)}</div></div>
      <div className="kpi"><div className="l">Satisfaction · 7 days</div><div className={`v ${sat > 0.66 ? 'good' : sat < 0.45 ? 'bad' : ''}`}>{pct(sat)}</div></div>
      <div className="kpi"><div className="l">Competitor pressure</div><div className="v">{pct(st.competitorPressure)}</div></div>
    </div>
    <div className="card col"><h4>What drives your reputation</h4>
      {Object.entries(REP_LABEL).map(([k, [label, w]]) => <StatLine key={k} label={`${label}`} v={st.repFactors[k] ?? 0} text={`${pct(st.repFactors[k] ?? 0)}`} />)}
      <span className="dim" style={{ fontSize: 11 }}>Weighting: {Object.values(REP_LABEL).map(([l, w]) => `${l.split(' ')[0]} ${Math.round(w * 100)}%`).join(' · ')}</span>
    </div>
    <div className="card col"><h4>What climbers say (recent visits)</h4>
      {satF.length ? satF.map(([k, v]) => (
        <div key={k} style={{ display: 'grid', gridTemplateColumns: '120px 1fr 1fr', alignItems: 'center', gap: 4 }} title={`${SAT_LABEL[k]}: ${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}`}>
          <span className="muted" style={{ fontSize: 12 }}>{SAT_LABEL[k]}</span>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>{v < 0 && <div style={{ height: 8, width: `${(-v / maxAbs) * 100}%`, background: 'var(--bad)', borderRadius: 4 }} />}</div>
          <div>{v > 0 && <div style={{ height: 8, width: `${(v / maxAbs) * 100}%`, background: 'var(--good)', borderRadius: 4 }} />}</div>
        </div>
      )) : <span className="muted">No visits recorded yet.</span>}
      <span className="dim" style={{ fontSize: 11 }}>Left of centre = complaints, right = praise.</span>
    </div>
    <div className="card col"><h4>Reputation over time</h4><LineChart data={st.history.rep.slice(-60)} labels={st.history.rep.slice(-60).map((_, i, a) => `D${st.day - a.length + i + 1}`)} name="Stars" zero={false} color="var(--s3)" /></div>
    {st.modifiers.length > 0 && <div className="card col"><h4>Active effects</h4>{st.modifiers.map((m) => <div key={m.id} className="row"><span>{m.label}</span><span className="spacer" /><span className="dim">{m.until - st.day} days</span></div>)}</div>}
  </>;
}

// ------------------------------------------------------------------ goals
function GoalsPanel({ ctx }: { ctx: Ctx }) {
  const st = ctx.sim.st;
  const sc = SCENARIO_BY_ID[st.scenarioId];
  const prog = (kind: string, target: number, param?: string) => Math.min(1, metric(st, kind, param) / target);
  const steps = stepsNow(st), fresh = ctx.settings.ui !== 'classic';
  return <>
    <MoveOnCard ctx={ctx} />
    {steps.length > 0 && <div className="card col"><h3>First steps</h3>{steps.map((s) => <div key={s.id} className="col" style={{ gap: 2 }}><div className="row"><b>{s.label}</b><span className="spacer" /><b className="good">£{s.pay}</b></div><div className="row"><span className="muted">{fresh ? s.tip : s.old ?? s.tip}</span>{fresh && canShow(s.id) && <><span className="spacer" /><button className="btn small" onClick={() => showStep(ctx, s.id)}>Show me</button></>}</div></div>)}</div>}
    {st.objectives.length > 0 && <div className="card col">
      <div className="row"><h3>{sc?.name}</h3><span className="spacer" /><Stars v={st.objectives.filter((o) => o.done).reduce((m, o) => Math.max(m, o.star), 0)} /></div>
      {st.objectives.map((o) => (
        <div key={o.id} className="col" style={{ gap: 3 }}>
          <div className="row"><span className="stars" style={{ minWidth: 70 }}>{'★'.repeat(o.star)}</span><span className={o.done ? 'good' : ''}>{o.done ? '✓ ' : ''}{o.label}</span><span className="spacer" /><span className="dim">{o.kind === 'stars' ? metric(st, o.kind).toFixed(2) : Math.floor(metric(st, o.kind, o.param))} / {o.target}</span></div>
          <div className="bar"><i style={{ width: `${(o.done ? 1 : prog(o.kind, o.target, o.param)) * 100}%`, background: o.done ? 'var(--good)' : 'var(--accent)' }} /></div>
          {!o.done && o.kind === 'walls_roped' && <WallSteps ctx={ctx} id="r_vertical" />}
        </div>
      ))}
    </div>}
    <div className="card col"><h4>Milestones</h4>
      {MILESTONES.map((m) => {
        const done = st.milestones.includes(m.id);
        return <div key={m.id} className="row" style={{ opacity: done ? 1 : 0.8 }}>
          <span style={{ width: 18 }} className={done ? 'good' : 'dim'}>{done ? '✓' : '○'}</span>
          <div className="col" style={{ gap: 0, flex: 1 }}><b>{m.name}</b><span className="dim" style={{ fontSize: 11.5 }}>{m.desc}{!done && tooLow(st, m.kind, m.param) ? ' For a later gym: the roof here is too low.' : ''}</span></div>
          {!done && <div style={{ width: 80 }}><div className="bar"><i style={{ width: `${prog(m.kind, m.target, m.param) * 100}%` }} /></div></div>}
          <span className="dim" style={{ width: 70, textAlign: 'right' }}>{money(m.reward)}</span>
        </div>;
      })}
    </div>
  </>;
}

function MessagesPanel({ ctx }: { ctx: Ctx }) {
  const st = ctx.sim.st;
  for (const m of st.messages) m.read = true;
  return <div className="col">
    {[...st.messages].reverse().map((m) => (
      <div key={m.id} className={`toast ${m.kind}`} style={{ animation: 'none', cursor: m.focus ? 'pointer' : 'default' }} onClick={() => m.focus && ctx.view.cam.focus(m.focus.x, m.focus.z)}>
        <div className="t">{m.title}<span className="spacer" /><span className="dim" style={{ fontWeight: 400, fontSize: 11 }}>{DAYS[m.day % 7]} D{m.day + 1} {clock(m.minute)}</span></div>
        {m.body && <div className="b">{m.body}</div>}
      </div>
    ))}
    {!st.messages.length && <span className="muted">No messages yet.</span>}
  </div>;
}

function SavePanel({ ctx }: { ctx: Ctx }) {
  const [saves, setSaves] = useState(listSaves);
  const [name, setName] = useState(ctx.sim.st.gymName), [code, setCode] = useState('');
  const save = (slot: string) => { if (saveGame(ctx.sim.st, slot)) { ctx.toast('good', 'Game saved', slot); setSaves(listSaves()); } else ctx.toast('bad', 'Could not save', 'Browser storage is full.'); };
  return <>
    <div className="card col">
      <h4>Save</h4>
      <div className="row"><input type="text" value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1 }} /><button className="btn primary" onClick={() => save(name.trim() || 'Save')}>Save</button></div>
      <span className="dim" style={{ fontSize: 11 }}>Every gym has its own autosave, made at the end of each day and whenever you leave{ctx.settings.autosave ? '' : ' (currently off)'}.</span>
    </div>
    {code && <CodeBox code={code} onClose={() => setCode('')} />}
    <BringIn onSaved={(slot) => { setSaves(listSaves()); ctx.toast('good', 'Gym added', slot); }} />
    <div className="card col" style={{ padding: 0 }}>
      <table>
        <thead><tr><th>Slot</th><th>Day</th><th>Cash</th><th>Saved</th><th /></tr></thead>
        <tbody>{saves.sort((a, b) => b.savedAt - a.savedAt).map((m) => (
          <tr key={m.slot}>
            <td><b>{isAuto(m.slot) ? 'Autosave' : m.slot}</b><div className="dim" style={{ fontSize: 11 }}>{m.gymName}</div></td><td>{m.day + 1}</td><td>{money(m.money)}</td><td className="dim">{new Date(m.savedAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
            <td><div className="row" style={{ justifyContent: 'flex-end' }}>
              {!isAuto(m.slot) && <button className="btn small" onClick={() => save(m.slot)}>Overwrite</button>}
              <SendSave slot={m.slot} onCode={setCode} />
              <button className="btn small" onClick={() => { const st = loadGame(m.slot); if (st) ctx.load(st); }}>Load</button>
              <DeleteSave onDelete={() => { deleteSave(m.slot); setSaves(listSaves()); }} />
            </div></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  </>;
}
