// Life around the gym: weather, house rules, cravings, one-off challenges, rivals, reviewers,
// awards, and the things gold carabiners buy. Rules and numbers live here; sim/town.ts runs them.

// ---------------------------------------------------------------- weather
export type WeatherId = 'sunny' | 'fair' | 'cloudy' | 'rain' | 'storm' | 'heat' | 'frost' | 'snow';
export interface WeatherDef { id: WeatherId; name: string; icon: string; demand: number; temp: number; grey: number; wet: number; note: string }
export const WEATHER: Record<WeatherId, WeatherDef> = {
  sunny: { id: 'sunny', name: 'Sunny', icon: '☀️', demand: 0.9, temp: 3, grey: 0, wet: 0, note: 'Some of your climbers head for real rock.' },
  fair: { id: 'fair', name: 'Fair', icon: '🌤️', demand: 1, temp: 1, grey: 0.15, wet: 0, note: 'An ordinary day.' },
  cloudy: { id: 'cloudy', name: 'Cloudy', icon: '☁️', demand: 1.03, temp: -1, grey: 0.6, wet: 0, note: 'A good day to be indoors.' },
  rain: { id: 'rain', name: 'Rain', icon: '🌧️', demand: 1.16, temp: -2, grey: 0.85, wet: 1, note: 'The crags are wet, so everyone comes to you.' },
  storm: { id: 'storm', name: 'Storm', icon: '⛈️', demand: 1.06, temp: -2, grey: 1, wet: 1, note: 'Busy for those who make it, and muddy shoes at the door.' },
  heat: { id: 'heat', name: 'Heatwave', icon: '🥵', demand: 0.88, temp: 11, grey: 0, wet: 0, note: 'Holds feel greasy and the beach is winning.' },
  frost: { id: 'frost', name: 'Hard frost', icon: '🥶', demand: 1.06, temp: -7, grey: 0.3, wet: 0, note: 'Great friction for anyone who makes it past the ice.' },
  snow: { id: 'snow', name: 'Snow', icon: '🌨️', demand: 0.82, temp: -7, grey: 0.75, wet: 0.4, note: 'Fewer people get here, but they are in a lovely mood.' },
};
/** Chance of each kind of day in deepest winter and in high summer; the days between blend the two. */
export const WINTER: Record<WeatherId, number> = { sunny: 1.6, fair: 2.2, cloudy: 3, rain: 2.8, storm: 0.8, heat: 0, frost: 1.6, snow: 0.9 };
export const SUMMER: Record<WeatherId, number> = { sunny: 4, fair: 3, cloudy: 1.6, rain: 1.5, storm: 0.6, heat: 1.2, frost: 0, snow: 0 };

// ---------------------------------------------------------------- cravings
// What people want and can't get. Everything is counted, but only the few shortages shared by
// the most people ever appear as bubbles, so a glance across the room says what to fix first.
export const MAX_THEMES = 3;
export interface CravingDef { id: string; name: string; say: string; /** what to build */ build?: string[]; walls?: string; panel?: 'routes' | 'staff' | 'finance'; fix: string; /** what happens if you leave it */ cost: string }
export const CRAVINGS: CravingDef[] = [
  { id: 'food', name: 'Something to eat or drink', say: 'I’d love a coffee and something to eat.', build: ['cafe_counter', 'pizza_counter', 'vending'], fix: 'A café or pizza counter with somebody to run it. A vending machine helps too.', cost: 'Hungry people go home a bit sooner. You’re also missing out on the sales.' },
  { id: 'water', name: 'Water', say: 'Could really use a water fountain.', build: ['fountain'], fix: 'Water fountains are cheap. One near the walls gets used the most.', cost: 'A small grumble. Nobody leaves over it.' },
  { id: 'toilet', name: 'A free toilet', say: 'I couldn’t find a toilet!', build: ['toilet'], fix: 'Add another cubicle. People wait a little while for one before they give up.', cost: 'People really mind this one, and it puts them off joining.' },
  { id: 'seat', name: 'Somewhere to sit', say: 'I’d love somewhere comfy to sit down.', build: ['bench', 'sofa', 'beanbags'], fix: 'They want this just after check-in, to put their shoes on, so a changing bench near reception works best. Sofas and beanbags by the walls are for resting.', cost: 'A small grumble. They’ll change standing up instead.' },
  { id: 'locker', name: 'A locker', say: 'Wish there were lockers for my stuff.', build: ['lockers'], fix: 'One bank of lockers holds 20 people’s bags. When they’re all full, add another in reception or the changing room.', cost: 'A small grumble. They’ll leave their bag by the wall.' },
  { id: 'shoes', name: 'Rental shoes', say: 'There were no rental shoes in my size.', build: ['shoe_rack'], fix: 'All your pairs are out on people’s feet. Buy a few more: each pair pays for itself quickly.', cost: 'New visitors have a noticeably worse time, and you lose the hire fee.' },
  { id: 'shower', name: 'A shower', say: 'I’d stay longer if there was a shower.', build: ['shower'], fix: 'Add showers in the changing room.', cost: 'A small grumble, mostly from members.' },
  { id: 'spachange', name: 'Somewhere to get changed', say: 'I’d use the sauna if there was somewhere to get changed.', build: ['spa_change'], fix: 'Put changing cubicles in the spa. Nobody uses the sauna or plunge without them.', cost: 'The spa sits empty until you do.' },
  { id: 'easier', name: 'Easier routes', say: 'Not enough easy routes for me.', panel: 'routes', fix: 'Shift your grade mix down and reset a wall.', cost: 'Beginners who can’t get up anything don’t come back.' },
  { id: 'harder', name: 'Harder routes', say: 'Nothing hard enough to challenge me.', panel: 'routes', fix: 'Shift your grade mix up and reset a wall.', cost: 'Your strongest regulars get bored and drift off.' },
  { id: 'fresh', name: 'New routes', say: 'Some of these routes have been up forever.', panel: 'routes', fix: 'Reset the oldest wall.', cost: 'Regulars get bored and drift off.' },
  { id: 'space', name: 'A free wall', say: 'The walls are too crowded.', walls: 'Bouldering', fix: 'Another wall is the big answer, but it can wait until you can afford it. No room left? Buy a plot or two next door with Expand. Cheaper: make a wall a metre or two wider, or add a hangboard or pull-up bar so there’s something to do in between.', cost: 'They wait a bit longer between climbs. Nobody leaves over it.' },
  { id: 'staff', name: 'Someone at the desk', say: 'I waited ages at reception.', panel: 'staff', fix: 'A second receptionist can work at the same desk, which halves the wait. Online Booking makes every check-in quicker, and self check-in kiosks need no staff.', cost: 'Long waits make a bad first impression, and some people give up and go home.' },
];
export const CRAVING_BY_ID: Record<string, CravingDef> = Object.fromEntries(CRAVINGS.map((c) => [c.id, c]));

// ---------------------------------------------------------------- house rules
export interface RuleDef { id: string; name: string; good: string; bad: string }
export const RULES: RuleDef[] = [
  { id: 'liquid', name: 'Liquid chalk only', good: 'A cleaner gym, with far less chalk on the floor', bad: 'Strong climbers miss their loose chalk' },
  { id: 'quiet', name: 'Quiet mornings', good: 'Music off before noon: calmer regulars and more morning visits', bad: 'Sociable people find it a bit flat' },
  { id: 'playlist', name: 'Loud playlist after six', good: 'Evenings feel like an event for sociable climbers', bad: 'People who came to concentrate don’t love it' },
  { id: 'student', name: 'Student rate', good: 'More students come in', bad: 'Ages 18 to 24 pay 30% less for a day pass' },
  { id: 'firstfree', name: 'First visit free', good: 'More new faces, and more of them join', bad: 'First-timers don’t pay for a day pass' },
  { id: 'packed', name: 'Bring your own food', good: 'Everybody feels looked after', bad: 'A third less food sold, and more mess' },
  { id: 'shoes', name: 'No climbing shoes in the toilets', good: 'Floors get dirty 35% slower', bad: 'Some people grumble about changing shoes' },
  { id: 'brush', name: 'Brush your holds', good: 'Routes wear out 35% slower', bad: 'Newcomers feel slightly told off' },
  { id: 'phones', name: 'Phones away on the mats', good: 'People talk to each other more', bad: 'Fewer posts about you, so slightly fewer visitors' },
  { id: 'community', name: 'Pay-what-you-can Mondays', good: 'Busy Mondays and a better community score', bad: 'Monday day passes bring in half as much' },
];
export const ruleSlots = (grade: number) => 1 + Math.max(1, grade);

// ---------------------------------------------------------------- menu quality
export const MENU = {
  coffee: [['House blend', 0, 0], ['Local roastery', 0.45, 0.018], ['Single origin', 1.1, 0.034]],
  pizza: [['Classic', 0, 0], ['Good flour, good cheese', 1.1, 0.02], ['48-hour sourdough', 2.4, 0.04]],
} as Record<'coffee' | 'pizza', [string, number, number][]>;

// ---------------------------------------------------------------- challenges
export type ChallengeKind = 'coach' | 'school' | 'club' | 'crew' | 'feast';
export interface ChallengeDef { id: ChallengeKind; title: string; who: string; body: (n: number, t: string) => string; goal: (n: number) => string; minutes: number }
export const CHALLENGES: Record<ChallengeKind, ChallengeDef> = {
  coach: { id: 'coach', title: 'Coach party', who: 'A walking group', body: (n, t) => `A walking group’s hill day is off and their coach needs somewhere to stop. ${n} people, all at once, at ${t}.`, goal: (n) => `Get ${n} of them checked in`, minutes: 45 },
  school: { id: 'school', title: 'School trip', who: 'A local primary school', body: (n, t) => `A class of children is coming at ${t}. Their teacher would like everybody to get to the top of something.`, goal: (n) => `${n} finished climbs between them`, minutes: 150 },
  club: { id: 'club', title: 'University club', who: 'The university climbing club', body: (n, t) => `The club is choosing its training gym for the year and is sending a crew at ${t}. They want plenty to go at.`, goal: (n) => `${n} finished climbs between them`, minutes: 150 },
  crew: { id: 'crew', title: 'Film crew', who: 'A regional TV programme', body: (_n, t) => `A small crew wants to film here at ${t}. It has to look its best on camera.`, goal: () => 'Be at least 80% clean when they arrive', minutes: 1 },
  feast: { id: 'feast', title: 'Birthday tables', who: 'A birthday party', body: (n, t) => `Somebody is turning thirty and has invited everyone they know for food at ${t}.`, goal: (n) => `Serve ${n} orders in time`, minutes: 120 },
};

// ---------------------------------------------------------------- reviewers, rivals, awards
export const MAGAZINES = ['Rest Day', 'Sidepull Quarterly', 'The Weekend Rack', 'Chalk & Cheese', 'Good Skin'];
export const RIVAL_NAMES: [string, string][] = [
  ['Slab Happy', 'setting'], ['Volume One', 'setting'], ['The Heel Hook', 'welcome'], ['Big Jug & Co', 'welcome'], ['Matchstick Boulders', 'clean'], ['Undercling House', 'community'], ['The Barn Door', 'community'],
];
export interface AwardDef { id: string; name: string; why: string }
export const AWARDS: AwardDef[] = [
  { id: 'setting', name: 'Best Setting', why: 'Route quality and how fresh they are' },
  { id: 'welcome', name: 'Warmest Welcome', why: 'How happy your visitors were' },
  { id: 'clean', name: 'Cleanest Gym', why: 'Cleanliness and clear air' },
  { id: 'community', name: 'Heart of the Community', why: 'Classes, regulars you helped and local jobs' },
  { id: 'gym', name: 'Gym of the Season', why: 'Overall reputation' },
];
export const AWARD_EVERY = 14;
export const AWARD_NAME = 'The Golden Crimps';
export const seasonName = (day: number) => { const q = Math.floor((day % 112) / 14); return ['Midwinter', 'Late winter', 'Spring', 'Late spring', 'Midsummer', 'Late summer', 'Autumn', 'Early winter'][q]; };

// ---------------------------------------------------------------- gold carabiners
export interface PrizeDef { id: string; name: string; cost: number; desc: string; object?: string }
export const PRIZES: PrizeDef[] = [
  { id: 'g_cat', name: 'The Gym Cat', cost: 2, object: 'gym_cat', desc: 'Turned up one day and stayed. Has a basket, and opinions. Everyone nearby is a little happier.' },
  { id: 'g_neon', name: 'Neon Sign', cost: 2, object: 'neon', desc: 'SEND IT, in glowing tubes. The most photographed thing in the building.' },
  { id: 'g_ball', name: 'Mirrorball', cost: 3, object: 'mirrorball', desc: 'For the evening sessions. Sociable people love it.' },
  { id: 'g_tank', name: 'Reef Tank', cost: 3, object: 'reef', desc: 'A softly lit aquarium. Queues feel shorter beside it.' },
  { id: 'g_rock', name: 'The Old Boulder', cost: 4, object: 'old_boulder', desc: 'A real gritstone boulder, craned in through the roof. A landmark.' },
  { id: 'g_biner', name: 'Golden Carabiner', cost: 5, object: 'gold_biner', desc: 'Two metres tall and very shiny. Nothing says you have arrived quite like it.' },
];
export interface PerkDef { id: string; name: string; cost: number; desc: string }
export const PERKS: PerkDef[] = [
  { id: 'dayout', name: 'Staff day out', cost: 1, desc: 'A trip to the crag for the whole team. Morale up, and people get on better.' },
  { id: 'openday', name: 'Open day', cost: 1, desc: 'Word goes round. Far more visitors for the next two days.' },
  { id: 'setterguest', name: 'Guest setter', cost: 2, desc: 'A visiting setter reworks every route: better quality and fresh again.' },
];

// ---------------------------------------------------------------- what people post
/** Things a visitor might write, keyed by what was on their mind. */
export const POSTS: Record<string, string[]> = {
  food: ['Great walls. Would trade a kidney for a flat white though.', 'Day 40 of asking this gym for coffee.', 'Climbed for two hours, now eating a cereal bar in the car park.', 'Someone put an oven in this place, I beg.'],
  water: ['Is there a secret fountain nobody has told me about?', 'Thirsty work, that. Literally.'],
  toilet: ['Longest rest between attempts today was the toilet queue.', 'Two toilets, forty climbers. You do the maths.'],
  seat: ['Lovely gym. I have been standing up in it for three hours.', 'My review of the seating: what seating?', 'Hopping about on one leg to get my shoes on. Core session done.'],
  locker: ['Whoever has my grey hoodie, I also have your grey hoodie.'],
  shoes: ['No rental shoes left in my size. Climbed in trainers. Would not recommend.'],
  shower: ['To everyone on the 18:40 bus: I am sorry.'],
  easier: ['Took my sister for her first go and there was hardly anything for her to try.'],
  harder: ['Ran out of things to fail on. Set something horrible, please.'],
  fresh: ['I could climb that corner blindfolded by now.', 'That purple one has been up so long it should pay rent.'],
  space: ['Spent more time queuing than climbing tonight.'],
  staff: ['Finally got past reception. I have grown a beard.'],
  send: ['Got it! Got it! Got it!', 'Three sessions, one route, very happy.', 'My forearms are finished and I regret nothing.'],
  happy: ['That was a really good session.', 'Best couple of hours of my week, that.', 'Came for an hour, stayed for three.', 'Everyone in there is so nice?'],
  staffgood: ['The person on the desk remembered my name.'],
  cat: ['I came to climb. I spent an hour with the cat.'],
  meh: ['It was fine. A bit of a scruffy day for them.', 'Good routes, tired gym.'],
};
/** Which old free-text thoughts count as which craving. */
export const THOUGHT_KEYS: [RegExp, string][] = [
  [/toilets were filthy/i, 'meh'], [/Twisted my ankle/i, 'meh'], [/pricey|costs a lot/i, 'meh'], [/tips!|Lovely welcome/i, 'staffgood'], [/Finally sent/i, 'send'],
];

// ---------------------------------------------------------------- over the speakers
export const TANNOY = {
  any: [
    'If you own the blue water bottle: which one of you owns the blue water bottle?',
    'A reminder that the floor is not a hold. Thank you.',
    'Would whoever left a single sock on the top of the boulder please explain how.',
    'Lost property now contains eleven hoodies. We are considering opening a shop.',
    'Please brush your holds. They have feelings too.',
    'The person doing pull-ups by the door: we have all seen them. They are very good.',
    'Beta is free. Unasked-for beta is a pound.',
    'Would the owner of a very small dog in a very large rucksack please come to reception.',
  ],
  rain: ['It is raining outside. You have made an excellent decision.'],
  heat: ['It is thirty degrees outside. The chalk is doing its best.'],
  snow: ['It is snowing. Please finish your climb before you look out of the window.'],
  busy: ['We are pleasantly full. Please share the mats, and nicely.'],
  close: ['We close in half an hour. One more go means one more go.'],
};
