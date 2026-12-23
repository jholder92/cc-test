// Tapping a first step takes you to the place where you do it.
import type { Ctx } from '../GameScreen';
const TO: Record<string, (c: Ctx) => void> = {
  drink: (c) => c.build({ object: 'water', cat: 'foryou' }),
  routes: (c) => { const w = c.sim.st.walls[0]; c.openPanel(null); if (w) c.select({ kind: 'wall', id: w.id }); },
  clean: (c) => c.openPanel('staff', 'hire:cleaner'),
  wall: (c) => c.build({ cat: 'boulder' }),
  reply: (c) => c.openPanel('town', 'feed'),
  class: (c) => c.openPanel('programme'),
  join: (c) => c.openPanel('people'),
};
export const canShow = (id: string) => id in TO;
export const showStep = (c: Ctx, id: string) => (TO[id] ?? ((x: Ctx) => x.openPanel('goals')))(c);
