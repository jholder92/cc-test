import { DEV_MODE } from '../../game/dev';
import { rexReady, sendRex } from '../../sim/rex';
import { fetchRex } from '../../character/rexRig';
import { audio } from '../../audio/audio';
import type { Ctx } from '../GameScreen';

/** Things for testing the game with. */
export function DevCard({ ctx, title = true }: { ctx: Ctx; title?: boolean }) {
  if (!DEV_MODE) return null;
  const { sim, view } = ctx, st = sim.st, no = rexReady(sim);
  const send = () => {
    void fetchRex(); if (!sendRex(sim)) return; audio.play('click'); ctx.openPanel(null); sim.paused = false; if (sim.speed > 3) sim.speed = 1;
    const e = st.lot.entrance; view.cam.focus(e.x + 1, e.z + 5, Math.max(view.cam.radius, 30));
  };
  return <div className="card col">
    {title && <h4>Dev mode</h4>}
    <button className="btn" disabled={!!no} onClick={send}>Send in the T. rex</button>
    <span className="dim" style={{ fontSize: 11 }}>{no ? `${no}.` : 'Normally this happens about once in a very long while. It eats a few visitors, bites holds off the walls and costs you a little reputation.'}</span>
    <label className="row"><input type="checkbox" checked={!!st.cheatMoney} onChange={(e) => { st.cheatMoney = e.target.checked; if (e.target.checked) st.cheated = true; }} /> Unlimited money</label>
    <span className="dim" style={{ fontSize: 11 }}>Building and running costs are still recorded but never reduce your cash. A game that has used this doesn’t earn scenario stars.</span>
  </div>;
}
