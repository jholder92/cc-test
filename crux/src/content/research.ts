export type Branch = 'Climbing' | 'Setting' | 'Training' | 'Business' | 'Experience';

export interface ResearchDef {
  id: string;
  name: string;
  branch: Branch;
  cost: number;
  days: number;
  req: string[];
  stars?: number;
  desc: string;
  unlocks: string[];   // human readable list (walls/objects/features)
  feature?: string;    // feature flag
  tier: number;        // column in the tree
}

export const RESEARCH: ResearchDef[] = [
  // ---------- Climbing infrastructure ----------
  { id: 'r_steep', name: 'Steep Wall Engineering', branch: 'Climbing', cost: 6000, days: 3, req: [], tier: 1, desc: 'Steel substructures for 45° caves.', unlocks: ['Steep Cave (45°)'] },
  { id: 'r_features', name: 'Feature Walls', branch: 'Climbing', cost: 7500, days: 4, req: [], tier: 1, desc: 'Arêtes and dihedrals add three-dimensional movement.', unlocks: ['Arête Feature', 'Corner / Dihedral'] },
  { id: 'r_ropes', name: 'Roped Climbing', branch: 'Climbing', cost: 12000, days: 5, req: [], tier: 1, stars: 1, desc: 'Tall walls, top anchors, belay training and harness hire.', unlocks: ['Top-Rope Wall', 'Top-Rope Slab', 'Rope & Harness Store', 'Belay Induction'], feature: 'ropes' },
  { id: 'r_autobelay', name: 'Auto-Belay Systems', branch: 'Climbing', cost: 14000, days: 5, req: ['r_ropes'], tier: 2, desc: 'Solo rope climbing on magnetic auto-belays.', unlocks: ['Auto-Belay Wall'] },
  { id: 'r_lead', name: 'Lead Climbing', branch: 'Climbing', cost: 18000, days: 6, req: ['r_ropes'], tier: 2, stars: 2, desc: 'Quickdraws, lead tests and steep sport routes.', unlocks: ['Feature Lead Wall', 'Lead Wall (Overhanging)', 'Lead Test'], feature: 'lead' },
  { id: 'r_roof', name: 'Roof Structures', branch: 'Climbing', cost: 16000, days: 6, req: ['r_steep'], tier: 2, stars: 2, desc: 'Cantilevered near-horizontal roof sections.', unlocks: ['Roof Section'] },
  { id: 'r_compwall', name: 'Competition Boulder Spec', branch: 'Climbing', cost: 24000, days: 7, req: ['r_features', 'r_volumes'], tier: 3, stars: 2, desc: 'Multi-angle walls built to competition standard.', unlocks: ['Competition Boulder Wall'] },
  { id: 'r_complead', name: 'Championship Lead Wall', branch: 'Climbing', cost: 42000, days: 9, req: ['r_lead', 'r_compwall'], tier: 4, stars: 3, desc: 'A 15 m championship wall for national events.', unlocks: ['Competition Lead Wall'] },
  { id: 'r_safety', name: 'Advanced Safety Systems', branch: 'Climbing', cost: 9000, days: 4, req: ['r_ropes'], tier: 2, desc: 'Inspection software and fall-arrest testing: safety decays 40% slower.', unlocks: ['Slower safety decay', 'Insurance discount'], feature: 'safety' },
  { id: 'r_padding', name: 'Next-Gen Padding', branch: 'Climbing', cost: 8000, days: 3, req: [], tier: 2, desc: 'Seamless matting reduces injuries and wears slower.', unlocks: ['Mat wear -40%', 'Fewer injuries'], feature: 'padding' },
  // ---------- Route setting ----------
  { id: 'r_holds2', name: 'Dual-Tex Holds', branch: 'Setting', cost: 5000, days: 2, req: [], tier: 1, desc: 'Slopers and pinches unlock more varied movement.', unlocks: ['Dual-Tex Collection'] },
  { id: 'r_volumes', name: 'Volumes & Macros', branch: 'Setting', cost: 9000, days: 4, req: ['r_holds2'], tier: 2, desc: 'Big wooden volumes transform wall geometry.', unlocks: ['Macro & Volume Pack'] },
  { id: 'r_settools', name: 'Setting Equipment', branch: 'Setting', cost: 6500, days: 3, req: [], tier: 1, desc: 'Impact drivers, cherry pickers and organised hold bins: resets 35% faster.', unlocks: ['Faster resets'], feature: 'settools' },
  { id: 'r_analytics', name: 'Route Analytics', branch: 'Setting', cost: 8000, days: 4, req: ['r_settools'], tier: 2, desc: 'Track ascents and ratings to set what customers want.', unlocks: ['Route feedback panel', 'Grade-gap warnings'], feature: 'analytics' },
  { id: 'r_holdwash', name: 'Hold Washing', branch: 'Setting', cost: 7000, days: 3, req: ['r_settools'], tier: 2, desc: 'Industrial hold washers keep friction high.', unlocks: ['Hold Washing Machine'] },
  { id: 'r_grades', name: 'Elite Grading', branch: 'Setting', cost: 15000, days: 5, req: ['r_analytics'], tier: 3, stars: 2, desc: 'Setters can produce consistent V10+ and 8a+ routes.', unlocks: ['Grades above V10 / 8a'], feature: 'elitegrades' },
  { id: 'r_compsetting', name: 'Competition Setting', branch: 'Setting', cost: 26000, days: 7, req: ['r_volumes', 'r_grades'], tier: 4, stars: 3, desc: 'World-cup setting techniques and hold collections.', unlocks: ['Competition Collection', 'Better event ratings'], feature: 'compsetting' },
  // ---------- Training ----------
  { id: 'r_fingerboard', name: 'Fingerboards', branch: 'Training', cost: 3000, days: 2, req: [], tier: 1, desc: 'Hangboard stations for finger strength.', unlocks: ['Hangboard Frame'] },
  { id: 'r_campus', name: 'Campus Training', branch: 'Training', cost: 4500, days: 2, req: ['r_fingerboard'], tier: 2, desc: 'Explosive power training on wooden rungs.', unlocks: ['Campus Board'] },
  { id: 'r_spray', name: 'Spray Walls', branch: 'Training', cost: 7000, days: 3, req: ['r_fingerboard'], tier: 2, desc: 'A dense wall of holds for limitless problems.', unlocks: ['Spray Wall'] },
  { id: 'r_strength', name: 'Strength & Conditioning', branch: 'Training', cost: 8000, days: 3, req: [], tier: 1, desc: 'Weights, rigs and conditioning programmes.', unlocks: ['Pull-up Rig', 'Weights Area'] },
  { id: 'r_boards', name: 'System Boards', branch: 'Training', cost: 12000, days: 4, req: ['r_campus'], tier: 3, stars: 2, desc: 'Standardised 40° training boards with a global community.', unlocks: ['Moon-Style System Board'] },
  { id: 'r_ledboard', name: 'LED Training Boards', branch: 'Training', cost: 20000, days: 6, req: ['r_boards'], tier: 4, stars: 3, desc: 'App-connected adjustable LED boards.', unlocks: ['Adjustable LED Board'] },
  { id: 'r_coaching', name: 'Coaching Programme', branch: 'Training', cost: 9000, days: 4, req: [], tier: 2, stars: 1, desc: 'Qualified coaches run technique and performance sessions.', unlocks: ['Coach role', 'Adult Coaching', 'Technique Masterclass'], feature: 'coaching' },
  { id: 'r_youth', name: 'Youth Squad', branch: 'Training', cost: 11000, days: 4, req: ['r_coaching'], tier: 3, desc: 'Competitive youth training builds future champions.', unlocks: ['Youth Squad sessions', 'Youth membership'], feature: 'youth' },
  { id: 'r_recovery', name: 'Recovery Science', branch: 'Training', cost: 14000, days: 5, req: ['r_strength'], tier: 3, stars: 2, desc: 'Massage, compression and physio facilities.', unlocks: ['Recovery Pod', 'Physio Room'] },
  { id: 'r_perf', name: 'Performance Centre', branch: 'Training', cost: 30000, days: 8, req: ['r_youth', 'r_boards'], tier: 4, stars: 3, desc: 'Become a national training base. Attracts professional athletes.', unlocks: ['Pro athlete visits', 'Elite Squad'], feature: 'perf' },
  // ---------- Business ----------
  { id: 'r_membership', name: 'Membership Platform', branch: 'Business', cost: 4000, days: 2, req: [], tier: 1, desc: 'Direct debits, freezes and tiered plans.', unlocks: ['Off-peak membership', 'Lower cancellations'], feature: 'membership' },
  { id: 'r_booking', name: 'Online Booking', branch: 'Business', cost: 7000, days: 3, req: ['r_membership'], tier: 2, desc: 'Book slots and classes online; self check-in kiosks.', unlocks: ['Self Check-in Kiosk', 'Class fill-rate +20%'], feature: 'booking' },
  { id: 'r_marketing', name: 'Digital Marketing', branch: 'Business', cost: 5000, days: 2, req: [], tier: 1, desc: 'Social media campaigns and targeted ads.', unlocks: ['Marketing campaigns'], feature: 'marketing' },
  { id: 'r_brand', name: 'Brand Identity', branch: 'Business', cost: 8000, days: 3, req: ['r_marketing'], tier: 2, desc: 'A recognisable brand. Reputation decays slower.', unlocks: ['Climbing Mural', 'Merch sales'], feature: 'brand' },
  { id: 'r_crm', name: 'Customer Analytics', branch: 'Business', cost: 9000, days: 4, req: ['r_membership'], tier: 2, desc: 'Understand who visits and why they leave.', unlocks: ['Churn predictions', 'Segment breakdowns'], feature: 'crm' },
  { id: 'r_hr', name: 'Staff Development', branch: 'Business', cost: 7000, days: 3, req: [], tier: 1, desc: 'Training plans and career paths: staff level up faster and stay happier.', unlocks: ['Staff training courses', 'Morale +10%'], feature: 'hr' },
  { id: 'r_energy', name: 'Energy Efficiency', branch: 'Business', cost: 12000, days: 5, req: [], tier: 2, desc: 'LED lighting, heat pumps and insulation.', unlocks: ['Energy costs -30%'], feature: 'energy' },
  { id: 'r_solar', name: 'Solar Roof', branch: 'Business', cost: 26000, days: 7, req: ['r_energy'], tier: 3, desc: 'Generate your own power. Hedge against energy shocks.', unlocks: ['Energy costs -25% more', 'Energy shock immunity'], feature: 'solar' },
  { id: 'r_sponsor', name: 'Sponsorship Deals', branch: 'Business', cost: 10000, days: 4, req: ['r_brand'], tier: 3, stars: 2, desc: 'Brand partnerships provide steady income.', unlocks: ['Sponsor contracts', 'Daily sponsor income'], feature: 'sponsor' },
  { id: 'r_finance', name: 'Financial Management', branch: 'Business', cost: 9000, days: 3, req: ['r_crm'], tier: 3, desc: 'Better lending terms and cost controls.', unlocks: ['Lower loan interest', 'Supply costs -10%'], feature: 'finance' },
  { id: 'r_events', name: 'Event Management', branch: 'Business', cost: 9000, days: 4, req: [], tier: 2, stars: 1, desc: 'Run socials, competitions and corporate events.', unlocks: ['Spectator Stand', 'Bouldering Competition', 'Social Nights', 'Corporate Events'], feature: 'events' },
  // ---------- Customer experience ----------
  { id: 'r_cafe', name: 'Café Operations', branch: 'Experience', cost: 6000, days: 3, req: [], tier: 1, desc: 'A proper café with barista coffee and food.', unlocks: ['Café Counter', 'Wood-Fired Pizza Counter', 'Café zone'] },
  { id: 'r_retail', name: 'Retail Store', branch: 'Experience', cost: 6000, days: 3, req: [], tier: 1, desc: 'Sell shoes, chalk and gear.', unlocks: ['Climbing Shoe Wall', 'Harness Display', 'Chalk & Accessories', 'Shop Till', 'Shop zone'] },
  { id: 'r_showers', name: 'Premium Changing', branch: 'Experience', cost: 7000, days: 3, req: [], tier: 1, desc: 'Showers and premium changing facilities.', unlocks: ['Shower Cubicle', 'Premium membership'], feature: 'premium' },
  { id: 'r_kids', name: 'Family Facilities', branch: 'Experience', cost: 6500, days: 3, req: [], tier: 2, desc: "Soft play, birthday parties and kids' clubs.", unlocks: ['Soft Play Area', "Kids' Club", 'Birthday Parties'], feature: 'kids' },
  { id: 'r_access', name: 'Accessibility', branch: 'Experience', cost: 8000, days: 4, req: [], tier: 2, desc: 'Step-free access, adaptive climbing equipment and sessions.', unlocks: ['Adaptive Climbing sessions', 'Community reputation'], feature: 'access' },
  { id: 'r_social', name: 'Community Programme', branch: 'Experience', cost: 7000, days: 3, req: ['r_events'], tier: 3, desc: 'Meetups, women-only sessions and outdoor trips.', unlocks: ['Community nights', 'Loyalty +'], feature: 'community' },
  { id: 'r_vip', name: 'Premium Lounge', branch: 'Experience', cost: 18000, days: 5, req: ['r_showers', 'r_recovery'], tier: 4, stars: 3, desc: 'A members-only lounge with sauna-level luxury.', unlocks: ['Premium price tolerance +30%'], feature: 'vip' },
];

export const RESEARCH_BY_ID: Record<string, ResearchDef> = Object.fromEntries(RESEARCH.map((r) => [r.id, r]));
export const BRANCHES: Branch[] = ['Climbing', 'Setting', 'Training', 'Business', 'Experience'];
