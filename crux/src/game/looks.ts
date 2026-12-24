// What somebody in the gym looks like today: their own face and clothes, the day's theme, hi-vis for
// school trips, swimwear for the spa. Both ways of drawing the game ask here.
import type { Agent } from '../sim/agentTypes';
import type { Sim } from '../sim/sim';
import type { Person } from '../sim/types';
import { dressUp, friendAppearance, generateAppearance, hazmat, hiVis, recovery, swimwear } from '../character/appearance';
import { starAppearance } from '../content/acts';
import { GUESTS, ROLE_BY_ID } from '../content/progression';
import { theme } from '../sim/play';

export const outdoors = (a: Agent) => !!((a.ai as any).person?.friend || (a.guest && GUESTS[a.guest])) && a.shoes === 'street' && !a.climb;
export const looksOfPerson = (p: Person, out = false) => (p.friend ? friendAppearance(p.friend, out) : generateAppearance(p.appearanceSeed, { female: p.female, age: p.age }));
export function looksOf(sim: Sim, a: Agent) {
  const ai = a.ai as any;
  let ap;
  const famous = a.guest ? starAppearance(a.guest, outdoors(a)) : null;
  if (famous) ap = famous;
  else if (ai.staff) ap = ai.staff.appearance ?? generateAppearance(ai.staff.id * 13 + 5, { staffColor: ROLE_BY_ID[ai.staff.role].color });
  else ap = looksOfPerson(ai.person, outdoors(a));
  const day = a.kind === 'customer' && !a.guest && !ai.person?.friend ? theme(sim.st) : undefined;
  if (day) ap = dressUp(ap, day, ai.person?.age ?? 30);
  if (ai.visit?.trip && (ai.person?.age ?? 99) < 13) ap = hiVis(ap);
  if (a.outfit === 'recovery') ap = recovery(ap); else if (a.outfit === 'hazmat') ap = hazmat(ap);
  if (a.swim) ap = swimwear(ap);
  return ap;
}
