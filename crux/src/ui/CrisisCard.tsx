// What's going wrong, and what you can do about it. The game carries on behind it, so it sits to one side.
import { useEffect } from 'react';
import { audio } from '../audio/audio';
import { choose } from '../sim/crisis';
import { DISASTER, disasterOn } from '../sim/disasters';
import { money } from './common';
import type { Ctx } from './GameScreen';

/** Point the camera at it. */
export function watchDisaster(ctx: Ctx) {
  const { sim, view } = ctx, first = sim.rex ?? sim.trouble; if (!first) return;
  view.cam.focus(first.x, first.z, Math.min(Math.max(view.cam.radius, 20), 34));
  // stay with it, gently, until it's over or the player moves the camera
  const p = { x: first.x, y: 0, z: first.z }; let was = performance.now();
  view.cam.follow = (() => {
    const q = sim.rex ?? sim.trouble; if (q !== first) return null;
    const now = performance.now(), k = 1 - Math.exp(-Math.min(0.1, (now - was) / 1000) * 2.2); was = now; p.x += (q.x - p.x) * k; p.z += (q.z - p.z) * k; return p;
  }) as unknown as typeof view.cam.follow;
}
export function CrisisCard({ ctx, hide }: { ctx: Ctx; hide?: boolean }) {
  const { sim } = ctx, c = sim.crisis, on = disasterOn(sim), at = c?.since ?? -1;
  // it needs watching, and there may be a choice to make, so time goes back to normal
  useEffect(() => { if (on || at >= 0) { if (sim.speed > 1) sim.speed = 1; if (at >= 0) audio.play('warn'); } }, [on, at, sim]);
  if (hide || (!c && !on)) return null; const id = c?.id ?? on!;
  if (!c) return <div className="crisis small"><i className="hazard" /><button className="cw" onClick={() => { watchDisaster(ctx); audio.play('click'); }}><b>{DISASTER[id].name}</b><span>{sim.trouble?.note ?? 'It’s in the gym'}</span><u>Watch</u></button></div>;
  return <div className="crisis" role="dialog" aria-label={c.title}><i className="hazard" />
    <div className="cb"><h3>{c.title}</h3><p>{c.body}</p>
      {c.choices.map((q, i) => { const poor = !!q.cost && !sim.canAfford(q.cost), no = q.no ?? (poor ? 'You can’t afford this just now.' : undefined); return <button key={i} className="opt" disabled={!!no} onClick={() => { if (choose(sim, i)) audio.play('click'); }}><b>{q.label}{q.cost ? <em>{money(q.cost)}</em> : null}</b><span className="d">{no ?? q.detail}</span></button>; })}
      {on && <button className="cl" onClick={() => { watchDisaster(ctx); audio.play('click'); }}>Show me where</button>}
    </div></div>;
}
