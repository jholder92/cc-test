// Undo for building work. Each action leaves behind a function that reverses it.
import type { Sim } from './sim';

interface Step { label: string; undo: () => void }
const history = new WeakMap<Sim, Step[]>();
export function remember(sim: Sim, label: string, undo: () => void) {
  let h = history.get(sim); if (!h) history.set(sim, (h = []));
  h.push({ label, undo }); if (h.length > 40) h.shift();
}
export const canUndo = (sim: Sim) => history.get(sim)?.at(-1)?.label ?? null;
export function undo(sim: Sim): { ok: boolean; reason?: string; label?: string } {
  const s = history.get(sim)?.pop();
  if (!s) return { ok: false, reason: 'Nothing to undo' };
  s.undo(); sim.rebuildLayout(); sim.routeVersion++;
  return { ok: true, label: s.label };
}
