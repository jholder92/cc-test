import type { ZoneType } from '../sim/types';

export type ObjCategory = 'Reception' | 'Changing' | 'Hygiene' | 'Café' | 'Retail' | 'Seating' | 'Training' | 'Staff' | 'Kids' | 'Spa' | 'Extras' | 'Events' | 'Decor' | 'Safety' | 'Rewards';

/** A use-spot is where an agent stands/sits to use an object, in local footprint coords. */
export interface UseSpot { x: number; z: number; yaw: number; kind: 'stand' | 'sit' | 'staff' | 'lie'; h?: number; /** height of an upper tier the spot is on */ y?: number }

export interface ObjDef {
  id: string;
  name: string;
  cat: ObjCategory;
  w: number; d: number;            // footprint in cells (1 m)
  cost: number;
  upkeep: number;                  // per day
  zone?: ZoneType[];               // allowed zones (undefined = anywhere indoors)
  unlock?: string;
  stars?: number;
  walkable?: boolean;
  spots: UseSpot[];
  provides: string[];              // service tags
  capacity?: number;
  comfort?: number;                // contributes to facility quality
  appeal?: number;                 // decor / reputation
  desc: string;
  staffRole?: string;              // needs this staff role on duty to function
  energy?: number;                 // daily energy units
  water?: number;
  height?: number;
  /** retail fixtures: what they sell and how many fit on display */
  sells?: { item: ShopItem; slots: number };
}

const s = (x: number, z: number, yaw: number, kind: UseSpot['kind'] = 'stand', h?: number, y?: number): UseSpot => ({ x, z, yaw, kind, h, y: y || undefined });
// yaw convention: 0 faces local +z (front)

export const OBJECTS: ObjDef[] = [
  // Reception
  { id: 'desk', name: 'Reception Desk', cat: 'Reception', w: 3, d: 2, cost: 2400, upkeep: 4, zone: ['reception', 'lobby'], spots: [s(1.05, 2.35, Math.PI), s(1.3, 0.8, 0, 'staff'), s(2.24, 2.35, Math.PI), s(2.24, 0.8, 0, 'staff')], provides: ['checkin'], capacity: 1, staffRole: 'reception', appeal: 0.3, desc: 'Customers check in and buy passes here. Room for two receptionists side by side, which halves the wait.', energy: 2 },
  { id: 'kiosk', name: 'Self Check-in Kiosk', cat: 'Reception', w: 1, d: 1, cost: 1800, upkeep: 3, zone: ['reception', 'lobby'], unlock: 'r_booking', spots: [s(0.5, 1.4, Math.PI)], provides: ['checkin_self'], capacity: 1, desc: 'Members, returning visitors and anyone who booked ahead can check themselves in. No receptionist needed.', energy: 1 },
  { id: 'shoe_rack', name: 'Rental Shoe Rack', cat: 'Reception', w: 2, d: 1, cost: 1300, upkeep: 2, spots: [s(0.5, 1.4, Math.PI), s(1.5, 1.4, Math.PI)], provides: ['shoehire'], desc: 'Rental climbing shoes and harnesses. Comes with 10 pairs; buy more from its panel as you get busier. Casual visitors need this to climb.' },
  { id: 'plant', name: 'Large Plant', cat: 'Decor', w: 1, d: 1, cost: 180, upkeep: 0.3, spots: [], provides: [], appeal: 0.25, desc: 'Greenery makes the space feel welcoming.' },
  { id: 'noticeboard', name: 'Notice Board', cat: 'Decor', w: 2, d: 1, cost: 160, upkeep: 0.1, spots: [], provides: [], appeal: 0.15, desc: 'Community notices, partner finder and new-set announcements.' },
  { id: 'mural', name: 'Climbing Mural', cat: 'Decor', w: 3, d: 1, cost: 900, upkeep: 0, spots: [], provides: [], appeal: 0.6, desc: 'Large artwork panel celebrating climbing culture.', unlock: 'r_brand' },
  { id: 'trophy', name: 'Trophy Cabinet', cat: 'Decor', w: 2, d: 1, cost: 1400, upkeep: 0, spots: [s(1, 1.5, Math.PI)], provides: ['view'], appeal: 0.5, stars: 2, desc: 'Displays your competition history. Boosts prestige.' },
  // Changing
  { id: 'bench', name: 'Changing Bench', cat: 'Changing', w: 2, d: 1, cost: 320, upkeep: 0.4, spots: [s(0.5, 0.63, 0, 'sit', 0.45), s(1.5, 0.63, 0, 'sit', 0.45)], provides: ['change', 'seat'], capacity: 2, comfort: 0.3, desc: 'Somewhere to sit and swap into climbing shoes.' },
  { id: 'lockers', name: 'Lockers', cat: 'Changing', w: 2, d: 1, cost: 900, upkeep: 0.6, zone: ['changing', 'lobby', 'reception'], spots: [s(0.5, 1.3, Math.PI), s(1.5, 1.3, Math.PI)], provides: ['locker'], capacity: 2, comfort: 0.4, desc: 'Ten cubbies, two bags in each, so 20 people’s things. Customers dislike leaving belongings in the open.' },
  { id: 'shower', name: 'Shower Cubicle', cat: 'Hygiene', w: 1, d: 2, cost: 1900, upkeep: 2, zone: ['changing', 'toilets', 'spa'], unlock: 'r_showers', spots: [s(0.5, 0.8, Math.PI)], provides: ['shower'], capacity: 1, comfort: 0.8, desc: 'Post-session showers. Strongly valued by members and commuters.', energy: 4, water: 6 },
  { id: 'toilet', name: 'Toilet Cubicle', cat: 'Hygiene', w: 1, d: 2, cost: 1100, upkeep: 1, zone: ['toilets'], spots: [s(0.5, 0.75, Math.PI)], provides: ['toilet'], capacity: 1, comfort: 0.4, desc: 'Essential. Too few cause queues and complaints.', water: 3 },
  { id: 'sink', name: 'Wash Basins', cat: 'Hygiene', w: 2, d: 1, cost: 700, upkeep: 0.6, zone: ['toilets', 'changing'], spots: [s(0.5, 1.06, Math.PI), s(1.5, 1.06, Math.PI)], provides: ['wash'], comfort: 0.3, desc: 'Hand washing for toilets and changing rooms.', water: 1 },
  { id: 'fountain', name: 'Water Fountain', cat: 'Hygiene', w: 1, d: 1, cost: 450, upkeep: 0.3, spots: [s(0.5, 1.07, Math.PI)], provides: ['water'], comfort: 0.3, desc: 'Free water refills. Climbers get thirsty.', water: 1 },
  // Café
  { id: 'cafe_counter', name: 'Café Counter', cat: 'Café', w: 4, d: 2, cost: 4800, upkeep: 6, zone: ['cafe'], unlock: 'r_cafe', spots: [s(1.2, 2.4, Math.PI), s(2.8, 2.4, Math.PI), s(2, 0.74, 0, 'staff')], provides: ['coffee', 'food'], capacity: 2, staffRole: 'cafe', appeal: 0.4, desc: 'Coffee, smoothies and snacks. Needs café staff. Big secondary revenue.', energy: 8 },
  { id: 'pizza_counter', name: 'Wood-Fired Pizza Counter', cat: 'Café', w: 4, d: 2, cost: 7800, upkeep: 8, zone: ['cafe'], unlock: 'r_cafe', spots: [s(1.1, 2.4, Math.PI), s(2.7, 2.4, Math.PI), s(2.1, 0.62, 0, 'staff')], provides: ['pizza'], capacity: 2, staffRole: 'chef', appeal: 0.7, energy: 4, desc: 'A domed oven and prep counter. The pizza chef stretches, tops and bakes to order. Needs a pizza chef and tables nearby.' },
  { id: 'vending', name: 'Vending Machine', cat: 'Café', w: 1, d: 1, cost: 1500, upkeep: 1, spots: [s(0.5, 1.3, Math.PI)], provides: ['snack'], capacity: 1, desc: 'Drinks and snacks without staff. Lower margin than a café.', energy: 2 },
  { id: 'table', name: 'Café Table', cat: 'Café', w: 2, d: 2, cost: 520, upkeep: 0.4, zone: ['cafe', 'social', 'lobby', 'spectator'], spots: [s(1, 0.15, 0, 'sit', 0.46), s(1, 1.85, Math.PI, 'sit', 0.46), s(0.15, 1, Math.PI / 2, 'sit', 0.46), s(1.85, 1, -Math.PI / 2, 'sit', 0.46)], provides: ['eat', 'seat', 'social'], capacity: 4, comfort: 0.5, desc: 'Four seats around a table for eating and socialising.' },
  { id: 'sofa', name: 'Lounge Sofa', cat: 'Seating', w: 3, d: 1, cost: 1100, upkeep: 0.5, spots: [s(0.6, 0.56, 0, 'sit', 0.5), s(1.5, 0.56, 0, 'sit', 0.5), s(2.4, 0.56, 0, 'sit', 0.5)], provides: ['seat', 'social'], capacity: 3, comfort: 0.8, appeal: 0.2, desc: 'Comfortable social seating. Great near the bouldering for spectating friends.' },
  { id: 'beanbags', name: 'Beanbags & Rug', cat: 'Seating', w: 3, d: 2, cost: 460, upkeep: 0.3, spots: [s(0.65, 0.75, 0.3, 'sit', 0.24), s(1.6, 0.6, 0, 'sit', 0.24), s(2.45, 0.8, -0.4, 'sit', 0.24)], provides: ['seat', 'social'], capacity: 3, comfort: 0.6, appeal: 0.25, desc: 'Three beanbags on a big rug. Where sessions go to end.' },
  { id: 'cowork', name: 'Co-working Table', cat: 'Seating', w: 3, d: 2, cost: 980, upkeep: 0.5, unlock: 'r_wellness', spots: [s(0.8, 0.15, 0, 'sit', 0.46), s(2.2, 0.15, 0, 'sit', 0.46), s(0.8, 1.85, Math.PI, 'sit', 0.46), s(2.2, 1.85, Math.PI, 'sit', 0.46)], provides: ['work'], capacity: 4, comfort: 0.4, appeal: 0.25, desc: 'Power, wifi and a view of the walls. Fills the gym on quiet weekday mornings.', energy: 1 },
  { id: 'foosball', name: 'Table Football', cat: 'Seating', w: 2, d: 3, cost: 780, upkeep: 0.4, spots: [s(1, 0.25, 0), s(1, 2.75, Math.PI)], provides: ['play'], capacity: 2, comfort: 0.4, appeal: 0.3, desc: 'Two at a time. Friends stay longer and leave happier.' },
  { id: 'arcade', name: 'Arcade Cabinet', cat: 'Seating', w: 1, d: 1, cost: 1250, upkeep: 0.8, spots: [s(0.5, 1.19, Math.PI)], provides: ['play'], capacity: 1, comfort: 0.3, appeal: 0.25, desc: 'A retro cabinet for rest days.', energy: 1 },
  { id: 'bookshelf', name: 'Guidebook Library', cat: 'Decor', w: 2, d: 1, cost: 420, upkeep: 0.1, spots: [], provides: [], appeal: 0.35, desc: 'Guidebooks, magazines and a few trailing plants.' },
  { id: 'tree', name: 'Indoor Tree', cat: 'Decor', w: 1, d: 1, cost: 360, upkeep: 0.4, spots: [], provides: [], appeal: 0.45, desc: 'A tall fig in a woven basket. Softens a big room.' },
  { id: 'lamp', name: 'Floor Lamp', cat: 'Decor', w: 1, d: 1, cost: 140, upkeep: 0.2, spots: [], provides: [], appeal: 0.2, desc: 'An arc lamp with a warm glow.' },
  { id: 'planter', name: 'Planter Divider', cat: 'Decor', w: 3, d: 1, cost: 380, upkeep: 0.4, spots: [], provides: [], appeal: 0.4, desc: 'A long timber planter for splitting up open floor.' },
  { id: 'rug', name: 'Woven Rug', cat: 'Decor', w: 3, d: 2, cost: 220, upkeep: 0.1, walkable: true, spots: [], provides: [], appeal: 0.2, desc: 'Warms up bare concrete. People walk over it.' },
  { id: 'crash_pads', name: 'Stack of Crash Pads', cat: 'Decor', w: 2, d: 1, cost: 260, upkeep: 0.1, spots: [], provides: [], appeal: 0.15, desc: 'Folded pads, ready to hire out for a trip to the rocks.' },
  { id: 'hold_crates', name: 'Crates of Holds', cat: 'Decor', w: 2, d: 1, cost: 240, upkeep: 0.1, spots: [], provides: [], appeal: 0.15, desc: 'Timber crates of holds waiting for the next set.' },
  { id: 'set_trolley', name: "Setter's Trolley", cat: 'Decor', w: 2, d: 1, cost: 300, upkeep: 0.1, spots: [], provides: [], appeal: 0.15, desc: 'Drivers, bolts and holds on wheels.' },
  { id: 'bike_rack', name: 'Bike Rack', cat: 'Decor', w: 2, d: 1, cost: 340, upkeep: 0.1, spots: [], provides: [], comfort: 0.2, appeal: 0.15, desc: 'Lots of climbers ride in. Somewhere safe to leave a bike.' },
  { id: 'stools', name: 'Timber Stools', cat: 'Decor', w: 2, d: 1, cost: 160, upkeep: 0.1, spots: [], provides: [], appeal: 0.15, desc: 'Three mismatched stools.' },
  { id: 'pots', name: 'Potted Plants', cat: 'Decor', w: 1, d: 1, cost: 120, upkeep: 0.3, spots: [], provides: [], appeal: 0.2, desc: 'A little cluster of pots for a corner.' },
  { id: 'bleacher', name: 'Spectator Stand', cat: 'Events', w: 4, d: 3, cost: 3600, upkeep: 1, unlock: 'r_events', spots: [...[0.6, 1.6, 2.6, 3.5].map((x) => s(x, 2.63, 0, 'sit', 0.49, 0)), ...[0.6, 1.6, 2.6, 3.5].map((x) => s(x, 1.73, 0, 'sit', 0.49, 0.45)), ...[0.8, 2, 3.2].map((x) => s(x, 0.83, 0, 'sit', 0.49, 0.9))], provides: ['spectate', 'seat'], capacity: 11, desc: 'Tiered seating for competitions and events.' },
  // Retail
  { id: 'shop_shelf', name: 'Climbing Shoe Wall', cat: 'Retail', w: 2, d: 1, cost: 1600, upkeep: 0.5, zone: ['retail'], unlock: 'r_retail', spots: [s(0.6, 1.4, Math.PI), s(1.4, 1.4, Math.PI)], provides: ['browse', 'sell_shoes'], capacity: 2, appeal: 0.25, sells: { item: 'shoes', slots: 15 }, desc: 'Fifteen pairs on display. Shoppers take a pair, try them on and buy them at the till. Needs a shop counter.' },
  { id: 'shop_harness', name: 'Harness Display', cat: 'Retail', w: 2, d: 1, cost: 1400, upkeep: 0.4, zone: ['retail'], unlock: 'r_retail', spots: [s(0.6, 1.4, Math.PI), s(1.4, 1.4, Math.PI)], provides: ['browse', 'sell_harness'], capacity: 2, appeal: 0.25, sells: { item: 'harness', slots: 10 }, desc: 'Ten harnesses on pegs. People step into one, check the fit in the mirror and take it to the till.' },
  { id: 'shop_chalk', name: 'Chalk & Accessories', cat: 'Retail', w: 2, d: 1, cost: 900, upkeep: 0.3, zone: ['retail'], unlock: 'r_retail', spots: [s(0.6, 1.4, Math.PI), s(1.4, 1.4, Math.PI)], provides: ['browse', 'sell_chalk'], capacity: 2, appeal: 0.2, sells: { item: 'chalk', slots: 24 }, desc: 'Chalk bags, chalk balls, brushes and tape. Cheap, quick to sell and always needed.' },
  { id: 'shop_clothes', name: 'Clothing Rail', cat: 'Retail', w: 2, d: 1, cost: 1100, upkeep: 0.3, zone: ['retail'], unlock: 'r_retail', spots: [s(0.6, 1.4, Math.PI), s(1.4, 1.4, Math.PI)], provides: ['browse', 'sell_clothes'], capacity: 2, appeal: 0.3, sells: { item: 'clothes', slots: 12 }, desc: 'Fleeces, hoodies and very serious jackets. Pick whose name is on them: click the rail once it’s built.' },
  { id: 'shop_counter', name: 'Shop Till', cat: 'Retail', w: 2, d: 2, cost: 1900, upkeep: 1, zone: ['retail'], unlock: 'r_retail', spots: [s(1, 2.35, Math.PI), s(0.6, 0.59, 0, 'staff')], provides: ['buy'], capacity: 1, staffRole: 'retail', desc: 'Sells climbing gear. Needs a retail assistant.', energy: 1 },
  // Training
  { id: 'fingerboard', name: 'Hangboard Frame', cat: 'Training', w: 2, d: 2, cost: 650, upkeep: 0.4, unlock: 'r_fingerboard', spots: [s(1, 1.0, Math.PI)], provides: ['hang'], capacity: 1, desc: 'Two wooden hangboards on a timber frame. Regulars do timed hangs; newcomers dangle off it and laugh.' },
  { id: 'pullup', name: 'Pull-up Rig', cat: 'Training', w: 3, d: 2, cost: 1400, upkeep: 0.6, unlock: 'r_strength', spots: [s(0.75, 1, Math.PI), s(2.25, 1, Math.PI)], provides: ['hang', 'strength'], capacity: 2, desc: 'A bar for pull-ups and a pair of wooden rings. Two people at once.' },
  { id: 'weights', name: 'Weights Area', cat: 'Training', w: 3, d: 2, cost: 2600, upkeep: 1, unlock: 'r_strength', spots: [s(0.65, 0.72, 0, 'sit', 0.455), s(2.2, 1.2, 0)], provides: ['strength'], capacity: 2, desc: 'Dumbbells, kettlebells and a bench. Two people at once.' },
  { id: 'stretch_mat', name: 'Stretching Mats', cat: 'Training', w: 2, d: 2, cost: 240, upkeep: 0.2, walkable: true, spots: [s(0.5, 1, 0, 'stand'), s(1.5, 1, 0, 'stand')], provides: ['warmup'], capacity: 2, desc: 'A dedicated warm-up space. Reduces injuries and congestion on the walls.' },
  { id: 'recovery', name: 'Recovery Pod', cat: 'Training', w: 2, d: 2, cost: 5200, upkeep: 2, unlock: 'r_recovery', spots: [s(1, 1, 0, 'sit', 0.42)], provides: ['recover'], capacity: 1, comfort: 1, appeal: 0.4, desc: 'Massage chair and compression boots. Premium members love it.', energy: 3 },
  { id: 'yoga', name: 'Yoga Studio', cat: 'Training', w: 5, d: 4, cost: 1900, upkeep: 0.6, unlock: 'r_wellness', walkable: true, spots: [s(2.5, 0.75, 0), ...[0.8, 2.5, 4.2].map((x) => s(x, 2.1, Math.PI)), ...[1.65, 3.35].map((x) => s(x, 3.3, Math.PI))], provides: ['warmup', 'yoga'], capacity: 5, comfort: 0.5, appeal: 0.4, desc: 'Mats, blocks and a mirror. Climbers stretch here all day, and you can timetable yoga classes.' },
  // The spa: nobody goes in without getting changed first
  { id: 'spa_change', name: 'Changing Cubicles', cat: 'Spa', w: 2, d: 2, cost: 1900, upkeep: 0.8, zone: ['spa'], unlock: 'r_wellness', spots: [s(0.52, 0.86, 0), s(1.48, 0.86, 0)], provides: ['spachange'], capacity: 2, comfort: 0.4, appeal: 0.2, desc: 'Two curtained cubicles where people swap climbing kit for swimwear and a towel. The sauna and plunge stay empty without them.' },
  { id: 'sauna', name: 'Sauna', cat: 'Spa', w: 3, d: 2, cost: 8800, upkeep: 4, zone: ['spa'], unlock: 'r_wellness', spots: [s(1.1, 0.66, 0, 'sit', 0.5), s(1.9, 0.66, 0, 'sit', 0.5)], provides: ['sauna'], capacity: 2, comfort: 1.2, appeal: 0.6, desc: 'A cedar cabin for after the session. Members stay longer and talk about it.', energy: 6 },
  { id: 'cold_plunge', name: 'Cold Plunge', cat: 'Spa', w: 2, d: 2, cost: 4600, upkeep: 2, zone: ['spa'], unlock: 'r_wellness', spots: [s(1, 1, 0, 'sit', 0.2)], provides: ['plunge'], capacity: 1, comfort: 0.9, appeal: 0.6, desc: 'A cedar barrel of very cold water with ice bobbing in it, for straight after the sauna. People pay to be this uncomfortable.', energy: 4, water: 2 },
  { id: 'spa_lounger', name: 'Spa Loungers', cat: 'Spa', w: 3, d: 2, cost: 2400, upkeep: 1, zone: ['spa'], unlock: 'r_wellness', spots: [s(0.75, 0.98, 0, 'sit', 0.4), s(2.25, 0.98, 0, 'sit', 0.4)], provides: ['lounge'], capacity: 2, comfort: 0.9, appeal: 0.4, desc: 'Two warm loungers and a jug of cucumber water, for people who have been very hot and then very cold.', energy: 2 },
  // The things people travel for
  { id: 'slackline', name: 'Slackline', cat: 'Extras', w: 6, d: 2, cost: 780, upkeep: 0.3, spots: [s(0.85, 1.5, Math.PI / 2)], provides: ['fun'], capacity: 1, appeal: 0.45, desc: 'Five metres of webbing at knee height. Harder than it looks, which is why everybody has another go.' },
  { id: 'slide', name: 'The Slide', cat: 'Extras', w: 6, d: 3, cost: 3400, upkeep: 0.8, unlock: 'r_kids', spots: [s(0.575, 2.3, Math.PI)], provides: ['fun', 'kidsplay'], capacity: 1, appeal: 0.8, desc: 'A big lift in mood for whoever has a go, most of all children. Earns nothing itself, but happy people come back.' },
  { id: 'treadwall', name: 'Treadwall', cat: 'Extras', w: 3, d: 2, cost: 5800, upkeep: 1.6, unlock: 'r_strength', spots: [s(1.5, 1.0, Math.PI)], provides: ['fun'], capacity: 1, appeal: 0.5, desc: 'A climbing wall on a belt. Climb for as long as you like and never leave the ground.', energy: 2 },
  { id: 'send_bell', name: 'The Send Bell', cat: 'Extras', w: 1, d: 1, cost: 190, upkeep: 0.1, spots: [s(0.5, 1.2, Math.PI)], provides: ['bell'], appeal: 0.35, desc: 'Finish your project, ring the bell, and the whole gym knows about it.' },
  { id: 'taproom', name: 'Pour-Your-Own Taproom', cat: 'Extras', w: 4, d: 2, cost: 6900, upkeep: 6, zone: ['cafe', 'social', 'lobby'], unlock: 'r_taps', spots: [s(1.1, 2.35, Math.PI), s(2.9, 2.35, Math.PI)], provides: ['taps'], capacity: 2, appeal: 0.9, desc: 'Six self-serve taps, £6 a glass, with 0% and kombucha too. Adults stop for one after climbing, then stay and chat, which cheers them up.', energy: 3 },
  { id: 'resole', name: 'Shoe Hospital', cat: 'Extras', w: 2, d: 1, cost: 1500, upkeep: 0.6, unlock: 'r_retail', spots: [s(1, 1.35, Math.PI)], provides: ['resole'], capacity: 1, appeal: 0.3, desc: 'A cobbler’s bench for worn-out toes. Members drop their shoes off for £38 of new rubber.' },
  // Staff & operations
  { id: 'staff_table', name: 'Staff Room Table', cat: 'Staff', w: 2, d: 2, cost: 600, upkeep: 0.3, zone: ['staff'], spots: [s(1, 0.15, 0, 'sit', 0.46), s(1, 1.85, Math.PI, 'sit', 0.46)], provides: ['staffrest'], capacity: 2, desc: 'Staff need somewhere to take breaks. Improves morale.' },
  { id: 'office_desk', name: 'Office Desk', cat: 'Staff', w: 2, d: 2, cost: 1200, upkeep: 1, zone: ['office'], spots: [s(1, 0.4, 0, 'sit', 0.46)], provides: ['admin'], capacity: 1, desc: 'Paperwork and course theory in peace: staff courses take a day less.', energy: 1 },
  { id: 'hold_rack', name: 'Hold Storage Rack', cat: 'Staff', w: 2, d: 1, cost: 800, upkeep: 0.2, zone: ['storage'], spots: [s(1, 1.3, Math.PI)], provides: ['holds'], desc: 'Route setters work faster with organised hold storage.' },
  { id: 'washer', name: 'Hold Washing Machine', cat: 'Staff', w: 2, d: 2, cost: 3200, upkeep: 1.5, zone: ['storage'], unlock: 'r_holdwash', spots: [s(1, 2.3, Math.PI)], provides: ['holdwash'], desc: 'Washed holds stay grippy: routes wear out 35% slower.', energy: 3, water: 3 },
  { id: 'first_aid', name: 'First Aid Station', cat: 'Safety', w: 1, d: 1, cost: 400, upkeep: 0.3, spots: [s(0.5, 1.3, Math.PI)], provides: ['firstaid'], desc: 'Required for safety ratings and roped climbing insurance discounts.' },
  { id: 'rope_store', name: 'Rope & Harness Store', cat: 'Safety', w: 2, d: 1, cost: 1500, upkeep: 0.8, unlock: 'r_ropes', spots: [s(1, 1.3, Math.PI)], provides: ['harness', 'ropecare'], desc: 'Harness hire and rope maintenance. Needed for roped climbing.' },
  // Kids
  { id: 'softplay', name: 'Soft Play Area', cat: 'Kids', w: 3, d: 3, cost: 2800, upkeep: 1.2, zone: ['kids'], unlock: 'r_kids', walkable: true, spots: [s(1, 1.5, 0), s(2, 1.5, 0)], provides: ['kidsplay'], capacity: 4, appeal: 0.3, desc: 'Padded play structures for younger children. Attracts families.' },
  // Air and heat: reach and strength are in sim/air.ts
  // Bought with gold carabiners; free to place, and one of a kind
  { id: 'gym_cat', name: 'The Gym Cat', cat: 'Rewards', w: 1, d: 1, cost: 0, upkeep: 1.5, unlock: 'g_cat', spots: [], provides: [], appeal: 0.9, desc: 'A basket, a cushion, a cat. Everybody leaves a little happier.' },
  { id: 'neon', name: 'Neon Sign', cat: 'Rewards', w: 3, d: 1, cost: 0, upkeep: 0.4, unlock: 'g_neon', spots: [], provides: [], appeal: 1.1, energy: 1, desc: 'SEND IT, in glowing tubes on a timber frame.' },
  { id: 'mirrorball', name: 'Mirrorball', cat: 'Rewards', w: 1, d: 1, cost: 0, upkeep: 0.4, unlock: 'g_ball', spots: [], provides: [], appeal: 0.9, energy: 1, desc: 'On a tall stand, turning slowly. Evenings feel like a party.' },
  { id: 'reef', name: 'Reef Tank', cat: 'Rewards', w: 2, d: 1, cost: 0, upkeep: 1.5, unlock: 'g_tank', spots: [], provides: [], appeal: 1.2, energy: 2, desc: 'A softly lit aquarium. Waiting feels shorter with something to look at.' },
  { id: 'old_boulder', name: 'The Old Boulder', cat: 'Rewards', w: 3, d: 3, cost: 0, upkeep: 0, unlock: 'g_rock', spots: [], provides: [], appeal: 1.6, desc: 'Real gritstone, craned in through the roof. A landmark.' },
  { id: 'gold_biner', name: 'Golden Carabiner', cat: 'Rewards', w: 2, d: 1, cost: 0, upkeep: 0, unlock: 'g_biner', spots: [], provides: [], appeal: 2, desc: 'Two metres tall and very shiny.' },
];

export const OBJ_BY_ID: Record<string, ObjDef> = Object.fromEntries(OBJECTS.map((o) => [o.id, o]));

export interface ZoneDef { id: ZoneType; name: string; color: string; floor: string; desc: string; unlock?: string }
export const ZONES: ZoneDef[] = [
  { id: 'lobby', name: 'Lobby', color: '#c9b79c', floor: 'concrete', desc: 'Entrance and circulation space.' },
  { id: 'reception', name: 'Reception', color: '#e2a33b', floor: 'concrete', desc: 'Check-in and rentals.' },
  { id: 'changing', name: 'Changing Room', color: '#6c8ebf', floor: 'tile', desc: 'Benches, lockers and showers.' },
  { id: 'toilets', name: 'Toilets', color: '#56ccf2', floor: 'tile', desc: 'Toilet cubicles and basins.' },
  { id: 'spa', name: 'Spa', color: '#2f9c95', floor: 'spa', desc: 'Sauna, cold plunge and loungers, with cubicles to get changed in.', unlock: 'r_wellness' },
  { id: 'cafe', name: 'Café', color: '#c7653b', floor: 'concrete', desc: 'Food and drink service.', unlock: 'r_cafe' },
  { id: 'social', name: 'Social Lounge', color: '#9b51e0', floor: 'wood', desc: 'Relaxing between sessions.' },
  { id: 'retail', name: 'Shop', color: '#27ae60', floor: 'wood', desc: 'Sell climbing gear.', unlock: 'r_retail' },
  { id: 'training', name: 'Training Area', color: '#eb5757', floor: 'wood', desc: 'Strength and conditioning.' },
  { id: 'kids', name: "Kids' Zone", color: '#f2c94c', floor: 'rubber', desc: 'Family-friendly area.' },
  { id: 'spectator', name: 'Spectator Area', color: '#828282', floor: 'concrete', desc: 'Viewing space for events.' },
  { id: 'staff', name: 'Staff Room', color: '#8d6e63', floor: 'tile', desc: 'Breaks for employees.' },
  { id: 'office', name: 'Office', color: '#4f4f4f', floor: 'carpet', desc: 'Paperwork, rotas and course theory.' },
  { id: 'storage', name: 'Storage', color: '#5d6d7e', floor: 'concrete', desc: 'Holds, tools and supplies.' },
  { id: 'physio', name: 'Physio Room', color: '#2f6f73', floor: 'wood', desc: 'Recovery and treatment.', unlock: 'r_recovery' },
];
export const ZONE_BY_ID: Record<string, ZoneDef> = Object.fromEntries(ZONES.map((z) => [z.id, z]));

export type ShopItem = 'shoes' | 'harness' | 'chalk' | 'clothes';
export const SHOP_ITEMS: Record<ShopItem, { name: string; cost: number; want: number }> = {
  shoes: { name: 'Climbing shoes', cost: 62, want: 1 },
  harness: { name: 'Harness', cost: 38, want: 0.9 },
  chalk: { name: 'Chalk & accessories', cost: 8, want: 2.2 },
  clothes: { name: 'Clothes', cost: 26, want: 1.4 },
};
/** Items a fixture is showing right now. */
export const onShelf = (o: { type: string; stock?: number }) => { const d = OBJ_BY_ID[o.type]?.sells; return d ? Math.max(0, Math.min(d.slots, o.stock ?? d.slots)) : 0; };
