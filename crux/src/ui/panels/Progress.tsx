import { useState } from 'react';
import type { Ctx } from '../GameScreen';
import { RESEARCH, RESEARCH_BY_ID, BRANCHES } from '../../content/research';
import { canResearch, startResearch, acceptContract, declineContract, reqProgress } from '../../sim/progress';
import { money } from '../common';
import { audio } from '../../audio/audio';

const BRANCH_COLOR: Record<string, string> = { Climbing: '#338ced', Setting: '#e76624', Training: '#00a888', Business: '#d6a93a', Experience: '#a77bdb' };

export function ResearchPanel({ ctx }: { ctx: Ctx }) {
  const { sim } = ctx;
  const st = sim.st;
  const [sel, setSel] = useState<string | null>(st.research.active?.id ?? null);
  const a = st.research.active;
  const desks = st.objects.filter((o) => o.type === 'office_desk').length;
  const d = sel ? RESEARCH_BY_ID[sel] : null;
  const c = sel ? canResearch(sim, sel) : null;
  const maxTier = Math.max(...RESEARCH.map((r) => r.tier));
  return <>
    <div className="card row">
      {a ? <>
        <div className="col" style={{ flex: 1, gap: 4 }}>
          <div className="row"><span className="muted">Researching</span><b>{RESEARCH_BY_ID[a.id].name}</b><span className="spacer" /><span>{Math.round(a.progress * 100)}%</span></div>
          <div className="bar"><i style={{ width: `${a.progress * 100}%` }} /></div>
        </div>
      </> : <span className="muted">No active project. Choose one below — research unlocks new walls, facilities and features.</span>}
      {st.research.queue.length > 0 && <span className="tag">{st.research.queue.length} queued</span>}
    </div>
    <span className="dim" style={{ fontSize: 11.5 }}>Office desks speed up research (+30% each, up to 4). You have {desks}.</span>
    <div className="col" style={{ gap: 10 }}>
      {BRANCHES.map((b) => (
        <div key={b} className="col" style={{ gap: 5 }}>
          <h4 style={{ color: BRANCH_COLOR[b] }}>{b}</h4>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${maxTier}, 1fr)`, gap: 6 }}>
            {Array.from({ length: maxTier }, (_, t) => (
              <div key={t} className="col" style={{ gap: 6 }}>
                {RESEARCH.filter((r) => r.branch === b && r.tier === t + 1).map((r) => {
                  const done = st.research.done.includes(r.id);
                  const active = a?.id === r.id;
                  const ok = canResearch(sim, r.id).ok;
                  const queued = st.research.queue.includes(r.id);
                  return (
                    <div key={r.id} className={`rnode ${done ? 'done' : active ? 'active' : ok ? '' : 'locked'}`} style={{ borderLeft: `3px solid ${BRANCH_COLOR[b]}`, outline: sel === r.id ? '1px solid var(--accent)' : undefined }} onClick={() => setSel(r.id)}>
                      <span className="n">{done ? '✓ ' : ''}{r.name}</span>
                      <span className="u">{r.unlocks.slice(0, 2).join(', ')}</span>
                      <span className="dim" style={{ fontSize: 10.5, marginTop: 'auto' }}>{done ? 'Complete' : active ? `${Math.round(a!.progress * 100)}%` : queued ? 'Queued' : `${money(r.cost)} · ${r.days}d`}</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
    {d && <div className="card col" style={{ position: 'sticky', bottom: 0, boxShadow: '0 -10px 30px rgba(0,0,0,.4)' }}>
      <div className="row"><h3>{d.name}</h3><span className="tag" style={{ color: BRANCH_COLOR[d.branch] }}>{d.branch}</span><span className="spacer" /><b>{money(d.cost)}</b><span className="dim">{d.days} days</span></div>
      <span className="muted">{d.desc}</span>
      <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>{d.unlocks.map((u) => <span key={u} className="tag accent">{u}</span>)}</div>
      {d.req.length > 0 && <span className="dim" style={{ fontSize: 11.5 }}>Requires: {d.req.map((r) => RESEARCH_BY_ID[r].name).join(', ')}{d.stars ? ` · ${d.stars}★` : ''}</span>}
      <div className="row"><span className="spacer" />
        {c?.ok ? <button className="btn primary" onClick={() => { const r = startResearch(sim, d.id); if (!r.ok) ctx.toast('bad', r.reason!); else { audio.play('cash'); ctx.toast('good', r.reason === 'Queued' ? 'Research queued' : 'Research started', d.name); } }}>{a ? 'Add to queue' : `Research · ${money(d.cost)}`}</button> : <span className="muted">{c?.reason}</span>}
      </div>
    </div>}
  </>;
}

const REQ_LABEL: Record<string, (t: number, p?: string) => string> = {
  classes: (t, p) => `Run ${t} ${p ?? ''} classes`, routes_band: (t, p) => `Keep ${t} ${p} routes on the walls`, routes_set: (t) => `Set ${t} new routes`, sends: (t) => `${t} route sends`,
  visitors: (t) => `${t} visits`, members: (t) => `Reach ${t} members`, stars: (t) => `Reach ${t}★ reputation`, event: (t, p) => `Host ${t} ${p} event${t > 1 ? 's' : ''}`,
  satisfaction: (t) => `Average satisfaction ${Math.round(t * 100)}%`, cleanliness: (t) => `Cleanliness ${Math.round(t * 100)}%`, route_quality: (t) => `Route quality ${Math.round(t * 100)}%`,
  freshness: (t) => `Route freshness ${Math.round(t * 100)}%`, cafe_sales: (t) => `${t} café sales`, pro_visits: (t) => `${t} pro visits`, disciplines: (t) => `${t} climbing disciplines`, walls_disc: (t, p) => `${t} ${p} walls`,
};
const reqText = (k: string, t: number, p?: string) => (REQ_LABEL[k] ? REQ_LABEL[k](t, p) : `${k} ${t}`);

export function ContractsPanel({ ctx }: { ctx: Ctx }) {
  const { sim } = ctx;
  const st = sim.st;
  const offers = st.contracts.filter((c) => c.status === 'offer');
  const active = st.contracts.filter((c) => c.status === 'active');
  const past = st.contracts.filter((c) => c.status === 'done' || c.status === 'failed').slice(-6).reverse();
  const card = (c: (typeof st.contracts)[0]) => {
    const left = c.acceptedDay !== undefined ? c.acceptedDay + c.deadlineDays - st.day : c.deadlineDays;
    return (
      <div key={c.id} className="card col">
        <div className="row"><span className="dim">{c.org}</span><span className="spacer" />{c.status === 'offer' ? <span className="dim">Offer expires in {c.offerExpires - st.day}d</span> : c.status === 'active' ? <span className={`tag ${left < 3 ? 'warn' : ''}`}>{left} days left</span> : <span className={`tag ${c.status === 'done' ? 'good' : 'bad'}`}>{c.status === 'done' ? 'Completed' : 'Failed'}</span>}</div>
        <h3>{c.title}</h3>
        <span className="muted" style={{ fontSize: 12 }}>{c.desc}</span>
        {c.reqs.map((r, i) => {
          const v = c.status === 'active' ? reqProgress(st, r) : 0;
          const f = Math.min(1, v / r.target);
          return <div key={i} className="col" style={{ gap: 2 }}>
            <div className="row"><span>{reqText(r.kind, r.target, r.param)}</span><span className="spacer" />{c.status === 'active' && <span className="dim">{r.target < 2 ? `${Math.round(v * 100)}%` : `${Math.floor(v)} / ${r.target}`}</span>}</div>
            {c.status === 'active' && <div className="bar"><i style={{ width: `${f * 100}%`, background: f >= 1 ? 'var(--good)' : undefined }} /></div>}
          </div>;
        })}
        <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
          <span className="tag good">Reward {money(c.reward.money)}</span>{c.reward.rep > 0 && <span className="tag good">+{c.reward.rep.toFixed(2)}★</span>}{c.reward.unlock && <span className="tag accent">Unlocks {RESEARCH_BY_ID[c.reward.unlock]?.name ?? c.reward.unlock}</span>}
          {c.penalty > 0 && <span className="tag bad">Penalty {money(c.penalty)}</span>}<span className="tag">{c.deadlineDays} days</span>
        </div>
        {c.status === 'offer' && <div className="row"><span className="spacer" /><button className="btn small" onClick={() => declineContract(sim, c.id)}>Decline</button><button className="btn small primary" onClick={() => { if (acceptContract(sim, c.id)) audio.play('good'); else ctx.toast('bad', 'Could not accept'); }}>Accept</button></div>}
      </div>
    );
  };
  return <>
    <h4>Active ({active.length})</h4>
    {active.length ? active.map(card) : <span className="muted">No active contracts.</span>}
    <h4>Offers</h4>
    {offers.length ? offers.map(card) : <span className="muted">No offers right now. Organisations get in touch as your reputation grows.</span>}
    {past.length > 0 && <><h4>History</h4>{past.map(card)}</>}
  </>;
}
