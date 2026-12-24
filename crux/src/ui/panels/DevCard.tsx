import { DEV_MODE } from '../../game/dev';
import { DISASTERS, notNow, setOff } from '../../sim/disasters';
import type { DisasterId } from '../../sim/crisis';
import { fetchRex } from '../../character/rexRig';
import { audio } from '../../audio/audio';
import { watchDisaster } from '../CrisisCard';
import type { Ctx } from '../GameScreen';

/** Things for testing the game with. */
export function DevCard({ ctx, title = true }: { ctx: Ctx; title?: boolean }) {
  if (!DEV_MODE) return null;
  const { sim } = ctx, st = sim.st, why = DISASTERS.map((d) => notNow(sim, d.id)), all = why.every((w) => w === why[0]) ? why[0] : null;
  const send = (id: DisasterId) => {
    if (id === 'rex') void fetchRex(); if (!setOff(sim, id)) { ctx.toast('warn', 'That didn’t work here', 'There’s nowhere for it to start. Try again in a moment.'); return; } audio.play('click'); ctx.openPanel(null); sim.paused = false; sim.speed = 1; watchDisaster(ctx);
  };
  return <div className="card col">
    {title && <h4>Dev mode</h4>}
    <b>Send a disaster</b>
    <div className="devgrid">{DISASTERS.map((d, i) => <button key={d.id} className="btn" disabled={!!why[i]} title={why[i] ?? ''} onClick={() => send(d.id)}>{d.button}{why[i] && !all && <small>{why[i]}</small>}</button>)}</div>
    <span className="dim" style={{ fontSize: 11 }}>{all ? `${all}.` : 'Left alone, one of these turns up every few weeks at most, and never in the first two.'}</span>
    <label className="row"><input type="checkbox" checked={!!st.cheatMoney} onChange={(e) => { st.cheatMoney = e.target.checked; if (e.target.checked) st.cheated = true; }} /> Unlimited money</label>
    <span className="dim" style={{ fontSize: 11 }}>Building and running costs are still recorded but never reduce your cash. A game that has used this doesn’t earn scenario stars.</span>
  </div>;
}
