import type { Ctx } from '../GameScreen';
import { acceptContract, declineContract, reqProgress } from '../../sim/progress';
import { money } from '../common';
import { audio } from '../../audio/audio';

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
          <span className="tag good">Reward {money(c.reward.money)}</span>{c.reward.rep > 0 && <span className="tag good">+{c.reward.rep.toFixed(2)}★</span>}{!!c.reward.courses && <span className="tag accent">{money(c.reward.courses)} of course funding</span>}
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
