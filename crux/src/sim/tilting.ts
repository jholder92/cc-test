// Boards on a motor. Climbers pick an angle, or you fix one, and the board leans over to it.
import { WALL_BY_ID } from '../content/walls';
import { leanOf, wallBase, wallFrame } from '../climbing/wallFrame';
import type { Sim } from './sim';

/** degrees a second: quick enough not to be a wait, slow enough to watch */
const SPEED = 5.5;
export function stepBoards(sim: Sim, dt: number) {
  for (const w of sim.st.walls) {
    if (w.toAngle === undefined) continue;
    const def = WALL_BY_ID[w.type]; if (!def.tilts) { w.toAngle = undefined; continue; }
    if (sim.agents.some((a) => a.climb?.wallId === w.id)) continue; // never with somebody on it
    const now = leanOf(w), to = Math.max(def.tilts[0], Math.min(def.tilts[1], w.toAngle)), d = to - now;
    if (!(w as any)._motor) { (w as any)._motor = true; const p = wallBase(wallFrame(w), w.width / 2); sim.sound('motor', p.x, p.z); }
    if (Math.abs(d) <= SPEED * dt) { w.angle = to; w.toAngle = undefined; (w as any)._motor = false; } else w.angle = now + Math.sign(d) * SPEED * dt;
  }
}
