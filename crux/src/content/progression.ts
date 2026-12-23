import type { StaffRole } from '../sim/types';

// ---------------- Staff ----------------
export interface RoleDef { id: StaffRole; name: string; baseSalary: number; color: [number, number, number]; desc: string; unlock?: string }
export const ROLES: RoleDef[] = [
  { id: 'reception', name: 'Receptionist', baseSalary: 95, color: [0.95, 0.48, 0.24], desc: 'Checks customers in, sells passes and handles rentals. Too few = queues.' },
  { id: 'setter', name: 'Route Setter', baseSalary: 135, color: [0.18, 0.47, 0.83], desc: 'Strips and sets routes. Skill determines route quality and grade accuracy.' },
  { id: 'instructor', name: 'Instructor', baseSalary: 110, color: [0.15, 0.68, 0.38], desc: 'Runs beginner, kids and school sessions. Supervises roped climbing.' },
  { id: 'coach', name: 'Coach', baseSalary: 160, color: [0.6, 0.32, 0.88], desc: 'Delivers coaching and squad sessions. Improves climbers over time.', unlock: 'r_coaching' },
  { id: 'cleaner', name: 'Cleaner', baseSalary: 80, color: [0.34, 0.8, 0.95], desc: 'Keeps floors, toilets and changing rooms clean.' },
  { id: 'maintenance', name: 'Maintenance Tech', baseSalary: 120, color: [0.95, 0.79, 0.3], desc: 'Repairs facilities, inspects walls and safety equipment.' },
  { id: 'cafe', name: 'Barista', baseSalary: 85, color: [0.78, 0.4, 0.23], desc: 'Runs the café counter.', unlock: 'r_cafe' },
  { id: 'chef', name: 'Pizza Chef', baseSalary: 95, color: [0.93, 0.92, 0.88], desc: 'Stretches dough and runs the wood-fired oven.', unlock: 'r_cafe' },
  { id: 'retail', name: 'Retail Assistant', baseSalary: 85, color: [0.15, 0.68, 0.5], desc: 'Runs the till and restocks the shelves.', unlock: 'r_retail' },
  { id: 'manager', name: 'Duty Manager', baseSalary: 190, color: [0.25, 0.25, 0.3], desc: 'Boosts all staff efficiency and morale, and handles incidents.' },
];
export const ROLE_BY_ID: Record<string, RoleDef> = Object.fromEntries(ROLES.map((r) => [r.id, r]));

export const STAFF_TRAITS = [
  { id: 'hardworking', name: 'Hard-working', desc: '+15% work speed' },
  { id: 'friendly', name: 'Friendly', desc: 'Customers like interacting with them' },
  { id: 'creative', name: 'Creative', desc: 'Routes are more varied and popular (setters)' },
  { id: 'meticulous', name: 'Meticulous', desc: 'Inspections and cleaning are more thorough' },
  { id: 'ambitious', name: 'Ambitious', desc: 'Levels up faster but wants raises' },
  { id: 'laidback', name: 'Laid-back', desc: 'Morale drops slowly; works a bit slower' },
  { id: 'crusher', name: 'Crusher', desc: 'Strong climber: can set and forerun hard routes' },
];

// ---------------- Classes & events ----------------
export interface ClassDef { id: string; name: string; priceKey: string; duration: number; capacity: number; role: StaffRole; gradeMax: number; unlock?: string; ages: 'kids' | 'adult' | 'youth' | 'any'; rep: number; desc: string; wallPref: string[]; /** taught in the yoga studio, not at a wall */ mats?: boolean }
export const CLASS_TYPES: ClassDef[] = [
  { id: 'intro', name: 'Intro to Bouldering', priceKey: 'classIntro', duration: 75, capacity: 8, role: 'instructor', gradeMax: 2, ages: 'adult', rep: 0.02, desc: 'Beginners learn falling, footwork and their first problems. Converts visitors into members.', wallPref: ['boulder'] },
  { id: 'kids', name: "Kids' Club", priceKey: 'classKids', duration: 60, capacity: 10, role: 'instructor', gradeMax: 2, ages: 'kids', rep: 0.02, desc: 'Games and climbing for 6-12 year olds.', wallPref: ['kids', 'boulder'] },
  { id: 'belay', name: 'Belay Induction', priceKey: 'classIntro', duration: 90, capacity: 6, role: 'instructor', gradeMax: 3, ages: 'adult', rep: 0.02, unlock: 'r_ropes', desc: 'Teaches top-rope belaying. Graduates can rope climb unsupervised.', wallPref: ['toprope'] },
  { id: 'technique', name: 'Technique Masterclass', priceKey: 'classCoaching', duration: 90, capacity: 8, role: 'coach', gradeMax: 9, ages: 'adult', rep: 0.04, unlock: 'r_coaching', desc: 'Footwork, body positioning and reading routes. Improves ability.', wallPref: ['boulder'] },
  { id: 'youth', name: 'Youth Squad', priceKey: 'classCoaching', duration: 120, capacity: 10, role: 'coach', gradeMax: 12, ages: 'youth', rep: 0.06, unlock: 'r_youth', desc: 'Competitive training for 11-17s. Builds community and future champions.', wallPref: ['boulder', 'training', 'lead'] },
  { id: 'lead_course', name: 'Lead Course', priceKey: 'classCoaching', duration: 120, capacity: 6, role: 'instructor', gradeMax: 6, ages: 'adult', rep: 0.03, unlock: 'r_lead', desc: 'Learn to lead climb. Unlocks lead walls for graduates.', wallPref: ['lead'] },
  { id: 'yoga', name: 'Yoga for Climbers', priceKey: 'classIntro', duration: 60, capacity: 5, role: 'instructor', gradeMax: 0, ages: 'adult', rep: 0.03, unlock: 'r_wellness', desc: 'An hour on the mats. Loosens up tight shoulders and brings in people who don’t climb yet. Needs a yoga studio.', wallPref: [], mats: true },
  { id: 'adaptive', name: 'Adaptive Climbing', priceKey: 'classIntro', duration: 75, capacity: 6, role: 'instructor', gradeMax: 3, ages: 'any', rep: 0.08, unlock: 'r_access', desc: 'Inclusive sessions for disabled climbers. Big community reputation.', wallPref: ['boulder', 'toprope'] },
];
export const CLASS_BY_ID: Record<string, ClassDef> = Object.fromEntries(CLASS_TYPES.map((c) => [c.id, c]));

export interface EventDef { id: string; name: string; cost: number; ticket: number; duration: number; needs: string[]; unlock?: string; stars?: number; rep: number; attendance: number; desc: string; format?: 'guest' | 'comp' | 'speed'; guest?: string }
/** Visiting climbers. Stylised cameos of public figures, kept in one place so names
 *  and looks are easy to change. They never speak in quotes attributed to them. */
export interface GuestDef { id: string; name: string; title: string; ability: number; style: 'solo' | 'power' | 'bigwall' | 'fun'; look: 'honnold' | 'midtbo' | 'caldwell' | 'carpenter'; sponsor?: string }
export const GUESTS: Record<string, GuestDef> = {
  honnold: { id: 'honnold', name: 'Alex Honnold', title: 'Big-wall free soloist', ability: 15, style: 'solo', look: 'honnold', sponsor: 'southface' },
  midtbo: { id: 'midtbo', name: 'Magnus Midtbø', title: 'Former competition climber and film-maker', ability: 15.5, style: 'power', look: 'midtbo' },
  caldwell: { id: 'caldwell', name: 'Tommy Caldwell', title: 'Yosemite free climber', ability: 15, style: 'bigwall', look: 'caldwell', sponsor: 'pantagonia' },
  carpenter: { id: 'carpenter', name: 'Sabrina Carpenter', title: 'Pop star, trying something new', ability: 4.5, style: 'fun', look: 'carpenter' },
};

export const EVENT_TYPES: EventDef[] = [
  { id: 'guest_honnold', name: 'An Evening with Alex Honnold', format: 'guest', guest: 'honnold', cost: 6500, ticket: 24, duration: 200, needs: ['roped:1'], unlock: 'r_events', stars: 2, rep: 0.35, attendance: 95, desc: 'A talk, then laps on your tallest roped wall with the crowd watching, and a queue for photos.' },
  { id: 'guest_midtbo', name: 'Magnus Midtbø Strength Night', format: 'guest', guest: 'midtbo', cost: 5200, ticket: 20, duration: 200, needs: ['boulder:1'], unlock: 'r_events', stars: 1.5, rep: 0.3, attendance: 85, desc: 'Power demos on your hardest boulder problems, then members try to keep up.' },
  { id: 'guest_caldwell', name: 'Tommy Caldwell Big Wall Night', format: 'guest', guest: 'caldwell', cost: 5800, ticket: 22, duration: 200, needs: ['lead:1'], unlock: 'r_events', stars: 2.2, rep: 0.34, attendance: 90, desc: 'Stories from the big walls and a lead climbing demo with a lucky member on belay.' },
  { id: 'guest_carpenter', name: 'Sabrina Carpenter Climbs', format: 'guest', guest: 'carpenter', cost: 7500, ticket: 26, duration: 200, needs: ['boulder:1'], unlock: 'r_events', stars: 1, rep: 0.35, attendance: 110, desc: 'The pop star swaps the stage for climbing shoes. A big hello, a few boulder problems with the whole gym cheering, then photos. Expect a long queue.' },
  { id: 'drop_night', name: 'The Big Drop', format: 'comp', cost: 2600, ticket: 20, duration: 240, needs: ['drop:1'], unlock: 'r_events', stars: 1.5, rep: 0.24, attendance: 80, desc: 'A highball comp above your pit, airbag or pool. The best climber wins; the best fall gets the biggest cheer.' },
  { id: 'bloc_local', name: 'Local Bouldering Comp', format: 'comp', cost: 2500, ticket: 18, duration: 260, needs: ['boulder:1', 'setter'], unlock: 'r_events', rep: 0.18, attendance: 70, desc: 'Qualifying for everyone, then the top four climb one at a time in a final in front of the crowd. Podium and trophies.' },
  { id: 'lead_open', name: 'Lead Climbing Open', format: 'comp', cost: 3200, ticket: 18, duration: 280, needs: ['lead:1', 'setter'], unlock: 'r_events', stars: 1.5, rep: 0.22, attendance: 65, desc: 'Highest point wins. Qualifiers all afternoon and a tense final on the sharp end.' },
  { id: 'speed_night', name: 'Speed Climbing Knockout', format: 'speed', cost: 1800, ticket: 14, duration: 200, needs: ['autobelay:2'], unlock: 'r_events', rep: 0.16, attendance: 60, desc: 'Two climbers, two auto-belays, one winner. Head-to-head races through to a grand final.' },
  { id: 'social', name: 'Social Climbing Night', cost: 600, ticket: 12, duration: 180, needs: [], unlock: 'r_events', rep: 0.05, attendance: 40, desc: 'Music, pizza and a fun circuit. Great for loyalty and new faces.' },
  { id: 'corporate', name: 'Corporate Team Building', cost: 400, ticket: 0, duration: 150, needs: ['instructor'], unlock: 'r_events', rep: 0.02, attendance: 16, desc: 'A company hires the gym for team-building. Flat fee £2,800.' },
  { id: 'bloc_regional', name: 'Regional Bouldering Championship', format: 'comp', cost: 9000, ticket: 25, duration: 300, needs: ['comp_boulder', 'spectator:11', 'setter:2'], unlock: 'r_compwall', stars: 2.5, rep: 0.45, attendance: 140, desc: 'Federation-sanctioned. Needs a competition boulder wall and spectator seating.' },
  { id: 'lead_national', name: 'National Lead Championship', format: 'comp', cost: 22000, ticket: 35, duration: 360, needs: ['comp_lead', 'spectator:22', 'setter:3'], unlock: 'r_complead', stars: 3.5, rep: 0.9, attendance: 260, desc: 'The big one. Needs a championship lead wall, large seating and an elite setting team.' },
];
export const EVENT_BY_ID: Record<string, EventDef> = Object.fromEntries(EVENT_TYPES.map((e) => [e.id, e]));

// ---------------- Contracts ----------------
export interface ContractDef {
  id: string; org: string; title: string; desc: string;
  reqs: { kind: string; target: number; param?: string }[];
  reward: { money: number; rep: number; courses?: number; unlock?: string };
  penalty: number; days: number; minStars: number; weight: number; tag: string;
}
export const CONTRACTS: ContractDef[] = [
  { id: 'school_intro', org: 'Riverside Academy', title: 'School Climbing Sessions', desc: 'A local school wants its pupils to try climbing. Run beginner sessions and keep easy routes available.', reqs: [{ kind: 'classes', target: 3, param: 'kids' }, { kind: 'routes_band', target: 12, param: 'beginner' }], reward: { money: 3500, rep: 0.08 }, penalty: 800, days: 14, minStars: 0, weight: 3, tag: 'Community' },
  { id: 'gear_showcase', org: 'Grip Happens Holds', title: 'Showcase New Holds', desc: 'A hold manufacturer will pay you to feature their range. Set fresh routes and get them climbed.', reqs: [{ kind: 'routes_set', target: 16 }, { kind: 'sends', target: 120 }], reward: { money: 6000, rep: 0.05, unlock: 'holds_discount' }, penalty: 1500, days: 10, minStars: 0.5, weight: 3, tag: 'Industry' },
  { id: 'council_access', org: 'City Council', title: 'Accessible Climbing Grant', desc: 'Funding for inclusive community facilities. Build accessible routes and run adaptive sessions.', reqs: [{ kind: 'routes_band', target: 20, param: 'beginner' }, { kind: 'satisfaction', target: 0.7 }, { kind: 'visitors', target: 300 }], reward: { money: 12000, rep: 0.12 }, penalty: 0, days: 21, minStars: 1, weight: 2, tag: 'Community' },
  { id: 'corporate_day', org: 'Parcel Farce', title: 'Corporate Away Day', desc: 'A logistics firm wants a team-building event. Host a corporate event.', reqs: [{ kind: 'event', target: 1, param: 'corporate' }], reward: { money: 4500, rep: 0.04 }, penalty: 1000, days: 10, minStars: 1, weight: 2, tag: 'Corporate' },
  { id: 'club_partner', org: 'Peak District Mountaineers', title: 'Club Partnership', desc: 'A climbing club will bring members if you offer roped climbing and harder routes.', reqs: [{ kind: 'walls_disc', target: 1, param: 'toprope' }, { kind: 'routes_band', target: 6, param: 'intermediate' }, { kind: 'members', target: 120 }], reward: { money: 5000, rep: 0.1, courses: 3000 }, penalty: 0, days: 28, minStars: 1, weight: 2, tag: 'Club' },
  { id: 'fed_local_comp', org: 'Regional Climbing Federation', title: 'Host a Local Competition', desc: 'The federation wants a grassroots bouldering competition in your area.', reqs: [{ kind: 'event', target: 1, param: 'bloc_local' }], reward: { money: 7000, rep: 0.15 }, penalty: 2000, days: 21, minStars: 1.5, weight: 2, tag: 'Federation' },
  { id: 'fed_regional', org: 'Regional Climbing Federation', title: 'Regional Championship', desc: 'Host the regional bouldering championship. A big step for your reputation.', reqs: [{ kind: 'event', target: 1, param: 'bloc_regional' }], reward: { money: 18000, rep: 0.35, unlock: 'fed_partner' }, penalty: 6000, days: 35, minStars: 2.5, weight: 1.5, tag: 'Federation' },
  { id: 'sponsor_pro', org: 'Arc’terrific', title: 'Attract Pro Climbers', desc: 'A clothing brand will sponsor you if professional climbers train at your gym.', reqs: [{ kind: 'routes_band', target: 12, param: 'elite' }, { kind: 'pro_visits', target: 2 }], reward: { money: 20000, rep: 0.2 }, penalty: 0, days: 35, minStars: 2.5, weight: 1.5, tag: 'Sponsor' },
  { id: 'youth_dev', org: 'National Youth Climbing', title: 'Youth Development Hub', desc: 'Become a youth development centre: run regular squad sessions.', reqs: [{ kind: 'classes', target: 6, param: 'youth' }, { kind: 'satisfaction', target: 0.72 }], reward: { money: 9000, rep: 0.18 }, penalty: 1500, days: 28, minStars: 2, weight: 1.5, tag: 'Federation' },
  { id: 'busy_month', org: 'Dragons’ Crag', title: 'Growth Target', desc: 'Your investors want to see growth. Reach a membership target.', reqs: [{ kind: 'members', target: 250 }], reward: { money: 15000, rep: 0.05 }, penalty: 0, days: 28, minStars: 1, weight: 2, tag: 'Business' },
  { id: 'clean_award', org: 'Health & Leisure Awards', title: 'Spotless Facilities', desc: 'Keep cleanliness high to win a facilities award.', reqs: [{ kind: 'cleanliness', target: 0.85 }, { kind: 'days_running', target: 7 }], reward: { money: 3000, rep: 0.12 }, penalty: 0, days: 14, minStars: 0.5, weight: 2, tag: 'Award' },
  { id: 'cafe_partner', org: 'Costa Packet Coffee', title: 'Café Partnership', desc: 'A roastery wants to supply your café. Sell enough coffee to qualify.', reqs: [{ kind: 'cafe_sales', target: 250 }], reward: { money: 4000, rep: 0.03, unlock: 'coffee_deal' }, penalty: 0, days: 14, minStars: 0.5, weight: 2, tag: 'Industry' },
  { id: 'national_lead', org: 'British Climbing Federation', title: 'National Lead Championship', desc: 'Host the national lead championship. The pinnacle of indoor climbing.', reqs: [{ kind: 'event', target: 1, param: 'lead_national' }], reward: { money: 45000, rep: 0.7 }, penalty: 12000, days: 42, minStars: 3.5, weight: 1, tag: 'Federation' },
  { id: 'setter_cert', org: 'Route Setters Guild', title: 'Setting Excellence', desc: 'Maintain high-quality, fresh routes across the gym.', reqs: [{ kind: 'route_quality', target: 0.7 }, { kind: 'freshness', target: 0.6 }], reward: { money: 5000, rep: 0.1, courses: 2000 }, penalty: 0, days: 21, minStars: 1.5, weight: 1.5, tag: 'Industry' },
];
export const CONTRACT_BY_ID: Record<string, ContractDef> = Object.fromEntries(CONTRACTS.map((c) => [c.id, c]));

// ---------------- Milestones ----------------
export interface MilestoneDef { id: string; name: string; desc: string; kind: string; target: number; param?: string; reward: number; icon: string }
export const MILESTONES: MilestoneDef[] = [
  { id: 'm_first50', name: 'Open for Business', desc: 'Welcome 50 customers in total.', kind: 'totalVisitors', target: 50, reward: 1000, icon: 'door' },
  { id: 'm_send100', name: 'Send Train', desc: 'Customers complete 100 routes.', kind: 'totalSends', target: 100, reward: 1500, icon: 'flag' },
  { id: 'm_members100', name: 'A Real Community', desc: 'Reach 100 active members.', kind: 'members', target: 100, reward: 3000, icon: 'people' },
  { id: 'm_profit', name: 'In the Black', desc: 'Complete your first profitable month.', kind: 'profitableMonths', target: 1, reward: 2500, icon: 'coin' },
  { id: 'm_rope', name: 'Rope Up', desc: 'Build your first roped climbing wall.', kind: 'walls_roped', target: 1, reward: 2000, icon: 'rope' },
  { id: 'm_lead', name: 'Sharp End', desc: 'Build your first lead wall.', kind: 'walls_disc', target: 1, param: 'lead', reward: 4000, icon: 'rope' },
  { id: 'm_routes50', name: 'Prolific Setters', desc: 'Set 100 routes.', kind: 'routesSet', target: 100, reward: 2000, icon: 'hold' },
  { id: 'm_comp', name: 'Game On', desc: 'Host your first successful competition.', kind: 'compsHosted', target: 1, reward: 5000, icon: 'trophy' },
  { id: 'm_pro', name: 'Pro Visit', desc: 'A professional athlete trains at your gym.', kind: 'proVisits', target: 1, reward: 4000, icon: 'star' },
  { id: 'm_expand', name: 'Growing Up', desc: 'Purchase your first expansion plot.', kind: 'plots', target: 1, reward: 2000, icon: 'expand' },
  { id: 'm_members500', name: 'Local Institution', desc: 'Reach 500 active members.', kind: 'members', target: 500, reward: 10000, icon: 'people' },
  { id: 'm_3star', name: 'Regional Destination', desc: 'Reach a 3-star reputation.', kind: 'stars', target: 3, reward: 8000, icon: 'star' },
  { id: 'm_members1000', name: 'The Thousand Club', desc: 'Reach 1,000 active members.', kind: 'members', target: 1000, reward: 25000, icon: 'people' },
  { id: 'm_5star', name: 'National Treasure', desc: 'Reach a 5-star reputation.', kind: 'stars', target: 5, reward: 40000, icon: 'crown' },
];

// ---------------- Scenarios ----------------
export interface ScenarioDef {
  id: string; name: string; subtitle: string; desc: string;
  lot: { w: number; h: number; plot: number; startPlots: [number, number][]; locked?: [number, number][]; plotCost: number; rent: number };
  money: number; rep: number; members: number; difficulty: number;
  preset: string;    // starting layout id
  /** gym grade held on day one, and anything extra already sorted (courses passed, improvements) */
  grade: number; unlocks: string[];
  /** headroom under the roof in metres (unset = goes up with what you build), and how far it can be raised */
  height?: number; roof?: { to: number; cost: number }[];
  objectives: { label: string; kind: string; target: number; param?: string; star: number }[];
  marketDemand: number; priceTolerance: number; abilityMix: number; // >1 skews experienced
  catchment: number; // how many people nearby could ever become members (scaled by reputation)
  sandbox?: boolean;
  unlockAfter?: string;
  /** off the main path */
  side?: boolean;
  style: string;
}

export const SCENARIOS: ScenarioDef[] = [
  {
    id: 'arch', name: 'The Railway Arch', subtitle: 'Level 1', style: 'industrial', grade: 1, unlocks: [], height: 5.6,
    desc: 'One arch under the line, two walls and a dozen regulars. The roof is far too low for ropes, so this is a bouldering gym. Make it a good one.',
    lot: { w: 36, h: 36, plot: 4, startPlots: [2, 3, 4, 5, 6].flatMap((z) => [2, 3, 4, 5].map((x) => [x, z] as [number, number])), plotCost: 1200, rent: 0.3 },
    money: 30000, rep: 1.0, members: 14, difficulty: 0.95, preset: 'arch',
    objectives: [
      { label: 'Have 3 bouldering walls', kind: 'walls_disc', target: 3, param: 'boulder', star: 1 },
      { label: 'Reach 40 active members', kind: 'members', target: 40, star: 2 },
      { label: 'Pass your inspection: Bouldering Gym', kind: 'grade', target: 2, star: 3 },
      { label: 'Host your first big night', kind: 'bigEvents', target: 1, star: 4 },
      { label: 'Reach 120 active members', kind: 'members', target: 120, star: 5 },
    ],
    catchment: 300, marketDemand: 1.5, priceTolerance: 1, abilityMix: 0.9,
  },
  {
    id: 'local', name: 'The Local Wall', subtitle: 'Level 2', style: 'industrial', unlockAfter: 'arch', grade: 2, unlocks: [], height: 6.8, roof: [{ to: 10, cost: 15000 }],
    desc: 'A tired bouldering centre on an industrial estate. The shed is low, but the frame will take a taller roof, and that means your first ropes.',
    lot: { w: 64, h: 40, plot: 8, startPlots: [[1, 1], [2, 1], [3, 1], [4, 1], [1, 2], [2, 2], [3, 2], [4, 2], [1, 3], [2, 3], [3, 3], [4, 3]], plotCost: 11000, rent: 0.18 },
    money: 56000, rep: 1.4, members: 55, difficulty: 1, preset: 'local',
    objectives: [
      { label: 'Reach 80 active members', kind: 'members', target: 80, star: 1 },
      { label: 'Raise the roof and open a roped wall', kind: 'walls_roped', target: 1, star: 2 },
      { label: 'Pay your way for 3 weeks', kind: 'profitWeeks', target: 3, star: 3 },
      { label: 'Pass your inspection: Climbing Centre', kind: 'grade', target: 3, star: 4 },
      { label: 'Reach 200 active members', kind: 'members', target: 200, star: 5 },
    ],
    catchment: 560, marketDemand: 1.6, priceTolerance: 1, abilityMix: 1,
  },
  {
    id: 'hackney', name: 'Hackney, East London', subtitle: 'Level 3', style: 'industrial', grade: 3, unlocks: ['r_ropes', 'r_autobelay', 'r_lead'], height: 10.5, roof: [{ to: 13.6, cost: 38000 }],
    desc: 'A tall brick warehouse off the high street, freshly fitted out with auto-belays, top ropes, a lead wall, a big bouldering wall, a pizza oven and a gear shop. The crowd loves it. Now make it pay.',
    lot: { w: 40, h: 32, plot: 4, startPlots: [1, 2, 3, 4, 5].flatMap((z) => [1, 2, 3, 4, 5, 6].map((x) => [x, z] as [number, number])), plotCost: 9000, rent: 0.55 },
    money: 42150, rep: 2.4, members: 85, difficulty: 1, preset: 'hackney',
    objectives: [
      { label: 'Fit 2 customer toilets', kind: 'objects', target: 2, param: 'toilet', star: 1 },
      { label: 'Reach 130 active members', kind: 'members', target: 130, star: 2 },
      { label: 'Host 3 guest nights or comps', kind: 'bigEvents', target: 3, star: 3 },
      { label: 'Pay your way for 5 weeks', kind: 'profitWeeks', target: 5, star: 4 },
      { label: 'Reach a 4-star reputation', kind: 'stars', target: 4, star: 5 },
    ],
    catchment: 520, marketDemand: 1.3, priceTolerance: 1.2, abilityMix: 1.1,
  },
  {
    id: 'urban', name: 'The Old Church', subtitle: 'Level 4', style: 'church', unlockAfter: 'hackney', grade: 3, unlocks: ['r_ropes', 'r_autobelay', 'r_lead'], height: 14,
    desc: 'A Victorian church in the city centre with fourteen metres of nave: finally room for full-height lead. The rent is steep and the floor is tight, but people will pay to climb here.',
    lot: { w: 40, h: 40, plot: 8, startPlots: [[1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [3, 2], [1, 3], [2, 3], [3, 3]], locked: [[0, 0], [4, 0], [0, 4], [4, 4]], plotCost: 38000, rent: 0.95 },
    money: 110000, rep: 1.8, members: 40, difficulty: 1.1, preset: 'urban',
    objectives: [
      { label: 'Open a lead wall', kind: 'walls_disc', target: 1, param: 'lead', star: 1 },
      { label: 'Reach 250 active members', kind: 'members', target: 250, star: 2 },
      { label: 'Sell 3,000 café orders', kind: 'cafe_total', target: 3000, star: 3 },
      { label: 'Pass your inspection: Regional Centre', kind: 'grade', target: 4, star: 4 },
      { label: 'Reach 450 active members', kind: 'members', target: 450, star: 5 },
    ],
    catchment: 800, marketDemand: 1.6, priceTolerance: 1.45, abilityMix: 1.1,
  },
  {
    id: 'mega', name: 'The Mega Gym', subtitle: 'Level 5', style: 'modern', unlockAfter: 'urban', grade: 2, unlocks: ['r_ropes', 'r_autobelay'], height: 14, roof: [{ to: 18, cost: 60000 }],
    desc: 'A brand new shed on the ring road: tall, huge and completely empty. Room for everything, if you can keep on top of it.',
    lot: { w: 84, h: 60, plot: 12, startPlots: [[1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [3, 2], [1, 3], [2, 3], [3, 3]], plotCost: 30000, rent: 0.2 },
    money: 240000, rep: 1.0, members: 0, difficulty: 1.15, preset: 'empty',
    objectives: [
      { label: 'Build 3 different wall disciplines', kind: 'disciplines', target: 3, star: 1 },
      { label: 'Reach 250 active members', kind: 'members', target: 250, star: 2 },
      { label: 'Pass your inspection: Regional Centre', kind: 'grade', target: 4, star: 3 },
      { label: 'Reach a 3.8-star reputation', kind: 'stars', target: 3.8, star: 4 },
      { label: 'Reach 500 active members', kind: 'members', target: 500, star: 5 },
    ],
    catchment: 1300, marketDemand: 1.75, priceTolerance: 1.05, abilityMix: 1,
  },
  {
    id: 'comp', name: 'Competition Centre', subtitle: 'Level 6', style: 'modern', unlockAfter: 'mega', grade: 4, unlocks: ['r_ropes', 'r_autobelay', 'r_lead', 'r_coaching'], height: 16,
    desc: 'Backed by the federation, with sixteen metres of headroom. Attract elite athletes, employ specialist coaches and bring the National Championship home. Pass the Elite Centre inspection and the federation helps pay for the championship wall.',
    lot: { w: 72, h: 48, plot: 8, startPlots: [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3]], plotCost: 20000, rent: 0.24 },
    money: 210000, rep: 2.0, members: 60, difficulty: 1.2, preset: 'comp',
    objectives: [
      { label: 'Have 16 elite-grade routes', kind: 'routes_band', target: 16, param: 'elite', star: 1 },
      { label: 'Host a Regional Bouldering Championship', kind: 'event', target: 1, param: 'bloc_regional', star: 2 },
      { label: 'Pass your inspection: Elite Centre', kind: 'grade', target: 5, star: 3 },
      { label: 'Two professional athlete visits', kind: 'proVisits', target: 2, star: 4 },
      { label: 'Host the National Lead Championship', kind: 'event', target: 1, param: 'lead_national', star: 5 },
    ],
    catchment: 700, marketDemand: 1, priceTolerance: 1.15, abilityMix: 1.8,
  },
  {
    id: 'community', name: 'Community Project', subtitle: 'Side project', style: 'scandi', unlockAfter: 'arch', side: true, grade: 1, unlocks: [], height: 6.6, roof: [{ to: 10, cost: 15000 }],
    desc: 'A charity-backed centre in a town without a climbing wall. Tight budget, but grants reward inclusive programmes for beginners, schools and families.',
    lot: { w: 56, h: 40, plot: 8, startPlots: [[1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [3, 2]], plotCost: 9000, rent: 0.2 },
    money: 34000, rep: 1.0, members: 10, difficulty: 0.95, preset: 'community',
    objectives: [
      { label: 'Run 10 classes', kind: 'classesRun', target: 10, star: 1 },
      { label: 'Have 16 beginner routes', kind: 'routes_band', target: 16, param: 'beginner', star: 2 },
      { label: 'Average satisfaction 70%', kind: 'satisfaction', target: 0.7, star: 3 },
      { label: 'Reach 150 active members', kind: 'members', target: 150, star: 4 },
      { label: 'Complete 3 community contracts', kind: 'contracts_tag', target: 3, param: 'Community', star: 5 },
    ],
    catchment: 360, marketDemand: 1.25, priceTolerance: 0.75, abilityMix: 0.55,
  },
  {
    id: 'sandbox_empty', name: 'Empty Sandbox', subtitle: 'Free build', style: 'industrial', sandbox: true, grade: 1, unlocks: [],
    desc: 'A bare hall with a front door, and the roof goes up with whatever you build. Start from nothing and go as big as you like.',
    lot: { w: 80, h: 56, plot: 8, startPlots: [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3]], plotCost: 10000, rent: 0.27 },
    money: 500000, rep: 2, members: 0, difficulty: 1, preset: 'bare',
    objectives: [],
    catchment: 1000, marketDemand: 1.2, priceTolerance: 1.1, abilityMix: 1,
  },
  {
    id: 'sandbox', name: 'Full Sandbox', subtitle: 'Free build', style: 'industrial', sandbox: true, grade: 1, unlocks: [],
    desc: 'A finished gym with one of everything, up and running. Rearrange it, add to it or just watch.',
    lot: { w: 80, h: 56, plot: 8, startPlots: [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [6, 3]], plotCost: 10000, rent: 0.27 },
    money: 500000, rep: 2, members: 40, difficulty: 1, preset: 'grand',
    objectives: [],
    catchment: 1000, marketDemand: 1.2, priceTolerance: 1.1, abilityMix: 1,
  },
];
export const SCENARIO_BY_ID: Record<string, ScenarioDef> = Object.fromEntries(SCENARIOS.map((s) => [s.id, s]));

export const FIRST_NAMES_F = ['Amelia', 'Olivia', 'Isla', 'Ava', 'Mia', 'Freya', 'Lily', 'Grace', 'Sophie', 'Chloe', 'Ella', 'Ruby', 'Zara', 'Priya', 'Aisha', 'Mei', 'Yuki', 'Leah', 'Hannah', 'Nadia', 'Ines', 'Sofia', 'Maya', 'Tara', 'Niamh', 'Eilidh', 'Fatima', 'Jess', 'Kat', 'Lena', 'Rosa', 'Imani', 'Anya', 'Bea', 'Cleo', 'Dani', 'Erin', 'Holly', 'Jade', 'Keira'];
export const FIRST_NAMES_M = ['Oliver', 'Jack', 'Harry', 'George', 'Noah', 'Leo', 'Oscar', 'Arthur', 'Finn', 'Sam', 'Tom', 'Ben', 'Max', 'Raj', 'Omar', 'Kenji', 'Luca', 'Mateo', 'Kwame', 'Ethan', 'Dan', 'Will', 'Joe', 'Alex', 'Rory', 'Callum', 'Ewan', 'Hamza', 'Ibrahim', 'Jonas', 'Kai', 'Liam', 'Marcus', 'Nico', 'Pablo', 'Reece', 'Seb', 'Theo', 'Yusuf', 'Zane'];
export const LAST_NAMES = ['Smith', 'Jones', 'Taylor', 'Brown', 'Wilson', 'Evans', 'Thomas', 'Roberts', 'Walker', 'Wright', 'Patel', 'Khan', 'Singh', 'Chen', 'Nguyen', 'Murphy', "O'Brien", 'Campbell', 'Stewart', 'Hughes', 'Green', 'Hall', 'Wood', 'Clarke', 'Okafor', 'Mensah', 'Novak', 'Rossi', 'Garcia', 'Silva', 'Kowalski', 'Andersen', 'Moreau', 'Tanaka', 'Sato', 'Ahmed', 'Hussain', 'Baker', 'Price', 'Fraser'];
