// How a gym grows up. There is nothing to "research" about a lead wall, so nothing here is
// a research tree. Four things decide what you can offer:
//   1. the building: a wall has to fit under the roof (heights live on the scenario)
//   2. the gym's grade, awarded after an inspection
//   3. courses your own staff go away on
//   4. improvements you simply pay for
// Everything that can be locked has an `r_…` id; `sim.has(id)` says whether you have it.
import type { StaffRole } from '../sim/types';

// ---------------------------------------------------------------- gym grade
import { PRIZES } from './town';
export interface GradeCheck { label: string; kind: string; target: number; param?: string }
export interface GymGrade { n: number; name: string; short: string; fee: number; blurb: string; checks: GradeCheck[]; gives: string[]; list: string[] }
export const GYM_GRADES: GymGrade[] = [
  {
    n: 1, name: 'Bouldering Room', short: 'Room', fee: 0, blurb: 'Mats, plywood and a kettle. Everybody starts here.', checks: [],
    gives: ['r_holds2', 'r_fingerboard'], list: ['Bouldering walls', 'Hangboards and pull-up rig', 'Dual-texture holds'],
  },
  {
    n: 2, name: 'Bouldering Gym', short: 'Boulder', fee: 1500, blurb: 'A proper gym with room to change, somewhere to eat and walls for strong climbers.',
    checks: [
      { label: '3 bouldering walls', kind: 'walls_disc', param: 'boulder', target: 3 },
      { label: '2 customer toilets', kind: 'objects', param: 'toilet', target: 2 },
      { label: 'First aid station', kind: 'objects', param: 'first_aid', target: 1 },
      { label: '30 active members', kind: 'members', target: 30 },
      { label: 'Cleanliness 65%', kind: 'cleanliness', target: 0.65 },
    ],
    gives: ['r_steep', 'r_pit', 'r_game', 'r_features', 'r_volumes', 'r_campus', 'r_spray', 'r_strength', 'r_cafe', 'r_retail', 'r_showers', 'r_kids', 'r_events'],
    list: ['Steep cave, arête, corner and wave walls', 'Highball wall over a foam pit', 'Projector game wall', 'Spray wall, campus board and weights', 'Café, pizza and gear shop', 'Showers, kids’ zone and a slide', 'Treadwall, DJ booth and shoe hospital', 'Comps, socials and guest nights'],
  },
  {
    n: 3, name: 'Climbing Centre', short: 'Centre', fee: 4000, blurb: 'Ropes as well as boulders. This is where a building’s height starts to matter.',
    checks: [
      { label: 'A roped wall', kind: 'walls_roped', target: 1 },
      { label: '6 staff', kind: 'staff', target: 6 },
      { label: '120 active members', kind: 'members', target: 120 },
      { label: '2.4★ reputation', kind: 'stars', target: 2.4 },
      { label: 'Average satisfaction 60%', kind: 'satisfaction', target: 0.6 },
    ],
    gives: ['r_roof', 'r_bag', 'r_crack', 'r_ice', 'r_taps', 'r_boards', 'r_wellness'],
    list: ['Roof sections', 'Highball wall over a giant airbag', 'Ice wall in its own freezer room', 'Crack wall', '40° system board', 'A spa: changing cubicles, sauna, cold plunge and loungers', 'Yoga studio, co-working tables and a taproom', 'Your instructors can train to teach lead'],
  },
  {
    n: 4, name: 'Regional Centre', short: 'Regional', fee: 12000, blurb: 'People drive past other gyms to get to yours, and the federation knows your name.',
    checks: [
      { label: '4 kinds of climbing', kind: 'disciplines', target: 4 },
      { label: '250 active members', kind: 'members', target: 250 },
      { label: '3.2★ reputation', kind: 'stars', target: 3.2 },
      { label: 'Host 2 comps or guest nights', kind: 'bigEvents', target: 2 },
      { label: 'Showers', kind: 'objects', param: 'shower', target: 1 },
    ],
    gives: ['r_pool', 'r_compwall', 'r_ledboard', 'r_recovery', 'r_speed'],
    list: ['Deep-water wall over a pool', 'Competition boulder wall', '15 m speed wall', 'LED training board', 'Recovery pod and physio room', 'Regional championships'],
  },
  {
    n: 5, name: 'Elite Centre', short: 'Elite', fee: 30000, blurb: 'A national training base with championship walls.',
    checks: [
      { label: '450 active members', kind: 'members', target: 450 },
      { label: '4★ reputation', kind: 'stars', target: 4 },
      { label: '8 elite-grade routes', kind: 'routes_band', param: 'elite', target: 8 },
      { label: 'A coach on the team', kind: 'staff_role', param: 'coach', target: 1 },
      { label: 'Host 5 comps or guest nights', kind: 'bigEvents', target: 5 },
    ],
    gives: ['r_complead', 'r_perf'], list: ['15 m championship lead wall', 'National championships', 'Professional athletes train here'],
  },
];
/** Everything a gym of this grade can offer. */
export const gradeGives = (n: number) => GYM_GRADES.filter((g) => g.n <= n).flatMap((g) => g.gives);

// ---------------------------------------------------------------- courses
export interface Course { id: string; name: string; role: StaffRole[]; days: number; cost: number; grade: number; after?: string; gives: string[]; desc: string; list: string[] }
export const COURSES: Course[] = [
  { id: 'c_rope', name: 'Climbing Wall Instructor', role: ['instructor'], days: 3, cost: 2200, grade: 2, gives: ['r_ropes', 'r_autobelay'], desc: 'Two days of rope work and an assessment. Somebody on the team has to hold this before you can open ropes.', list: ['Top-rope walls', 'Auto-belays', 'Rope and harness store', 'Belay inductions'] },
  { id: 'c_lead', name: 'Lead Climbing Instructor', role: ['instructor'], days: 4, cost: 3600, grade: 3, after: 'c_rope', gives: ['r_lead'], desc: 'The next award up: teaching people to climb above their last clip, and to catch each other.', list: ['Lead walls', 'Lead courses'] },
  { id: 'c_adaptive', name: 'Adaptive Climbing', role: ['instructor', 'coach'], days: 2, cost: 1400, grade: 1, gives: ['r_access'], desc: 'Coaching and rigging for disabled climbers, taught alongside them.', list: ['Adaptive climbing sessions', 'Community reputation'] },
  { id: 'c_coach', name: 'Performance Coach', role: ['instructor', 'manager'], days: 4, cost: 3200, grade: 2, gives: ['r_coaching'], desc: 'Movement, training load and how to watch a climber properly. Once one person has done it, you can hire coaches.', list: ['Coaches can be hired', 'Adult coaching', 'Technique masterclass'] },
  { id: 'c_youth', name: 'Youth Squad Coach', role: ['coach', 'instructor'], days: 3, cost: 2600, grade: 2, after: 'c_coach', gives: ['r_youth'], desc: 'Safeguarding, growth plates and keeping it fun.', list: ['Youth squad sessions', 'Youth membership'] },
  { id: 'c_grade', name: 'Advanced Route Setting', role: ['setter'], days: 4, cost: 4200, grade: 3, gives: ['r_grades'], desc: 'A week with setters who do it for a living at the top grades.', list: ['Routes above V10 and 8a'] },
  { id: 'c_compset', name: 'Competition Setting', role: ['setter'], days: 5, cost: 7500, grade: 4, after: 'c_grade', gives: ['r_compsetting'], desc: 'Setting for a crowd and a clock, with the hold sets to match.', list: ['Competition hold collection', 'Better event ratings'] },
];
export const COURSE_BY_ID: Record<string, Course> = Object.fromEntries(COURSES.map((c) => [c.id, c]));

// ---------------------------------------------------------------- improvements
export type ImpGroup = 'On the walls' | 'For customers' | 'The business' | 'The building';
export interface Improvement { id: string; name: string; group: ImpGroup; cost: number; grade: number; after?: string; desc: string }
export const IMPROVEMENTS: Improvement[] = [
  { id: 'r_settools', name: 'Setting Kit', group: 'On the walls', cost: 5500, grade: 1, desc: 'Impact drivers, ladders and a proper platform. Resets are 35% faster.' },
  { id: 'r_padding', name: 'Seamless Matting', group: 'On the walls', cost: 7000, grade: 1, desc: 'Fewer injuries, and mats wear 40% slower.' },
  { id: 'r_holdwash', name: 'Hold Washing', group: 'On the walls', cost: 4500, grade: 1, desc: 'Lets you install a hold washer, which keeps routes grippy for longer.' },
  { id: 'r_safety', name: 'Rope Safety Programme', group: 'On the walls', cost: 7500, grade: 3, desc: 'Inspection logs and drop tests. Rope safety decays 40% slower and insurance is cheaper.' },
  { id: 'r_analytics', name: 'Route Feedback Cards', group: 'On the walls', cost: 4000, grade: 1, desc: 'Climbers rate routes by QR code, so you can see what to set next.' },
  { id: 'r_membership', name: 'Membership Plans', group: 'For customers', cost: 3500, grade: 1, desc: 'Off-peak plans, freezes and direct debit. Fewer people cancel.' },
  { id: 'r_booking', name: 'Online Booking', group: 'For customers', cost: 3000, grade: 1, desc: 'People pay and sign the waiver at home, so checking in is a third quicker. You can also install self check-in kiosks, and classes fill better.' },
  { id: 'r_social', name: 'Social Calendar', group: 'For customers', cost: 5000, grade: 1, desc: 'Women’s nights, LGBTQ+ socials, partner-finding and trips to the rocks. Members stay longer and the community notices.' },
  { id: 'r_vip', name: 'Members’ Lounge', group: 'For customers', cost: 16000, grade: 4, after: 'r_membership', desc: 'Premium members will happily pay about 30% more.' },
  { id: 'r_marketing', name: 'Social Media', group: 'The business', cost: 4000, grade: 1, desc: 'Run campaigns, and get more out of what you spend on marketing.' },
  { id: 'r_brand', name: 'Your Own Brand', group: 'The business', cost: 7000, grade: 2, after: 'r_marketing', desc: 'T-shirts at the desk, a mural for the wall, and a reputation that fades more slowly.' },
  { id: 'r_sponsor', name: 'Sponsorship Manager', group: 'The business', cost: 9000, grade: 3, after: 'r_brand', desc: 'Somebody who enjoys long lunches. Room for one more sponsor at a time, and every new deal pays 20% more.' },
  { id: 'r_hr', name: 'Career Ladder', group: 'The business', cost: 6000, grade: 1, desc: 'Staff learn faster and are happier. Courses cost 25% less.' },
  { id: 'r_crm', name: 'Member Surveys', group: 'The business', cost: 6000, grade: 2, after: 'r_membership', desc: 'Find out who is thinking of leaving, and why.' },
  { id: 'r_finance', name: 'A Good Accountant', group: 'The business', cost: 7000, grade: 2, desc: 'Cheaper loans and tighter costs.' },
  { id: 'r_energy', name: 'Insulation and LEDs', group: 'The building', cost: 11000, grade: 1, desc: 'Energy bills drop 30%.' },
  { id: 'r_solar', name: 'Solar Roof', group: 'The building', cost: 24000, grade: 2, after: 'r_energy', desc: 'Another 25% off energy, and price shocks stop mattering.' },
];
export const IMP_BY_ID: Record<string, Improvement> = Object.fromEntries(IMPROVEMENTS.map((i) => [i.id, i]));
export const IMP_GROUPS: ImpGroup[] = ['On the walls', 'For customers', 'The business', 'The building'];

/** Short answer to "how do I get this?", for locked items. */
export function howToGet(id: string): string {
  const g = GYM_GRADES.find((x) => x.gives.includes(id)); if (g) return `Needs grade ${g.n}: ${g.name}`;
  const c = COURSES.find((x) => x.gives.includes(id)); if (c) return `Needs a course: ${c.name}`;
  const i = IMP_BY_ID[id]; if (i) return `Needs an improvement: ${i.name}`;
  const p = PRIZES.find((x) => x.id === id); if (p) return `Costs ${p.cost} gold carabiners (see Your town)`;
  return 'Not available yet';
}
