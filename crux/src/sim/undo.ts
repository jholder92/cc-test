// Undo for building work. Each action leaves behind a function that reverses it.
import type { Sim } from './sim';

/** `clear` says whether the space it would go back to is still free: other things may have been built since. */
interface Step { label: string; undo: () => void; clear?: () => { ok: boolean; reason?: string } }
const history = new WeakMap<Sim, Step[]>();
export function remember(sim: Sim, label: string, undo: () => void, clear?: Step['clear']) {
  let h = history.get(sim); if (!h) history.set(sim, (h = []));
  h.push({ label, undo, clear }); if (h.length > 40) h.shift();
}
export const canUndo = (sim: Sim) => history.get(sim)?.at(-1)?.label ?? null;
export function undo(sim: Sim): { ok: boolean; reason?: string; label?: string } {
  const s = history.get(sim)?.pop();
  if (!s) return { ok: false, reason: 'Nothing to undo' };
  const c = s.clear?.(); if (c && !c.ok) return { ok: false, reason: `Can’t undo “${s.label}”: ${c.reason?.startsWith('you’ve') ? c.reason : 'something else is in the way'}` };
  s.undo(); sim.rebuildLayout(); sim.routeVersion++;
  return { ok: true, label: s.label };
}
