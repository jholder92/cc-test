// The companies of this world. They're affectionate jokes about outdoor marketing, with
// names, logos and slogans made up for this game; no real company is involved.
export interface Brand {
  id: string; name: string; short: string; lines?: string[]; bg: string; ink: string; mark: string; font: 'heavy' | 'slab' | 'hand' | 'mono' | 'light';
  slogan: string; makes: string;
  /** what the shop can stock from them: price against the usual, and how much people want it */
  stocks?: Partial<Record<'shoes' | 'harness' | 'chalk' | 'clothes', { name: string; cost: number; want: number; note: string }>>;
  sponsor?: SponsorDef;
}
export interface SponsorDef {
  /** £ a day at 1 star; grows with reputation */
  pay: number; signing: number; stars: number; days: number;
  wants: { text: string; kind: 'none' | 'fresh' | 'clean' | 'drop' | 'events' | 'roped' | 'shop' | 'plant' | 'hard' | 'kids' | 'food' | 'ice'; target?: number };
  perk: string; demand?: number; rep?: number; staff?: number; setting?: number;
  /** they won't share a wall with these people */
  rival?: string; quirk: string;
  posts: string[];
}
export const BRANDS: Brand[] = [
  {
    id: 'southface', name: 'The South Face', short: 'South Face', lines: ['THE', 'SOUTH', 'FACE'], bg: '#b3282d', ink: '#fff7ea', mark: 'south', font: 'heavy', slogan: 'Never Stop Napping', makes: 'Enormous jackets for the sunny side of the mountain',
    stocks: { clothes: { name: 'Mildly Chilly Puffer', cost: 1.35, want: 1.3, note: 'Rated to minus forty. Mostly worn to brunch.' } },
    sponsor: { pay: 120, signing: 1500, stars: 2.2, days: 28, wants: { text: 'Host one event during the deal', kind: 'events', target: 1 }, perk: 'More visitors, and Alex Honnyoung’s fee is halved', demand: 1.08, rival: 'pantagonia', quirk: 'They have sent forty puffer jackets for the staff. It is 24 degrees in here.', posts: ['Proud to support the sunny side of indoor climbing.', 'Our jackets were tested at this gym. It was much too warm. They passed.'] },
  },
  {
    id: 'pantagonia', name: 'Pantagonia', short: 'Pantagonia', bg: '#1f3f5c', ink: '#f3e6c8', mark: 'pants', font: 'slab', slogan: 'Please Don’t Buy These Trousers', makes: 'Trousers with a conscience',
    stocks: { clothes: { name: 'Sorry-Not-Sorry Fleece', cost: 1.2, want: 1.25, note: 'Comes with a leaflet asking you to put it back.' } },
    sponsor: { pay: 95, signing: 800, stars: 1.8, days: 28, wants: { text: 'Keep the gym 70% clean', kind: 'clean', target: 0.7 }, perk: 'Reputation climbs, and protesters leave you alone', rep: 0.012, rival: 'southface', quirk: 'They’d like you to sell fewer of their fleeces. This has doubled sales.', posts: ['We asked this gym to sell less of our stuff. They sold out. We are furious and delighted.', 'Mend your trousers. Then come and climb in them.'] },
  },
  {
    id: 'arcterrific', name: 'Arc’terrific', short: 'Arc’terrific', bg: '#17191c', ink: '#d9dfe2', mark: 'bird', font: 'light', slogan: 'You Can’t Afford Not To. You Also Can’t Afford To.', makes: 'Waterproofs for walking to the bakery',
    stocks: { clothes: { name: 'Bakery-Run Hardshell', cost: 2.1, want: 0.9, note: 'Costs more than the car park.' } },
    sponsor: { pay: 210, signing: 3000, stars: 3.4, days: 28, wants: { text: 'Keep the gym 80% clean', kind: 'clean', target: 0.8 }, perk: 'The shop’s customers spend 15% more', demand: 1.04, rival: 'goammo', quirk: 'Their lead designer asked for the brick to be “a quieter brick”.', posts: ['Seen indoors: a jacket built for storms, protecting its owner from a light air conditioner.'] },
  },
  {
    id: 'scarper', name: 'Scarper', short: 'Scarper', bg: '#e9b221', ink: '#1d2a33', mark: 'run', font: 'hand', slogan: 'Shoes For Leaving Quickly', makes: 'Climbing shoes, one size too small as standard',
    stocks: { shoes: { name: 'Scarper Instant Regrets', cost: 1.15, want: 1.25, note: 'So tight your toes will write to you.' } },
    sponsor: { pay: 80, signing: 600, stars: 1.2, days: 21, wants: { text: 'Have the gear shop open', kind: 'shop', target: 1 }, perk: 'Cheaper shoe stock', quirk: 'Their rep demonstrated how fast the shoes come off. One is still on the roof.', posts: ['Try our new model. If they feel comfortable, they’re on the wrong feet.'] },
  },
  {
    id: 'lasportivo', name: 'La Sportyvo', short: 'La Sportyvo', bg: '#f0e4c4', ink: '#b3361f', mark: 'run', font: 'slab', slogan: 'Built By Hand, Broken In By Tears', makes: 'Italian shoes with feelings',
    stocks: { shoes: { name: 'La Sportyvo Problema', cost: 1.35, want: 1.45, note: 'Beautiful. Painful. Basically opera.' } },
  },
  {
    id: 'beige', name: 'Beige Diamond', short: 'Beige Diamond', lines: ['BEIGE', 'DIAMOND'], bg: '#3b3a37', ink: '#d9c39a', mark: 'beige', font: 'heavy', slogan: 'Extremely Reliable. Not Exciting.', makes: 'Harnesses, axes and hardware in several shades of oatmeal',
    stocks: { harness: { name: 'Beige Diamond Sensible', cost: 1.0, want: 1.15, note: 'Three and a half stars. Would be alive again.' }, chalk: { name: 'Off-White Chalk', cost: 1.0, want: 1.1, note: 'Slightly less white, for the understated climber.' } },
    sponsor: { pay: 100, signing: 900, stars: 2, days: 28, wants: { text: 'Have a roped wall or an ice wall', kind: 'roped', target: 1 }, perk: 'Rope walls wear more slowly', quirk: 'Everything they sent is beige. The boxes are beige. The invoice was beige.', posts: ['A good session was had. No further comment.'] },
  },
  {
    id: 'pretzl', name: 'Pretzl', short: 'Pretzl', bg: '#f26a1b', ink: '#fff8ea', mark: 'pretzel', font: 'heavy', slogan: 'Tested. Trusted. Lightly Salted.', makes: 'Belay devices, and now also snacks',
    stocks: { harness: { name: 'Pretzl Twist', cost: 1.2, want: 1.35, note: 'The manual is 900 pages and mostly crossed-out drawings.' } },
    sponsor: { pay: 115, signing: 1000, stars: 2.4, days: 28, wants: { text: 'Have two roped walls', kind: 'roped', target: 2 }, perk: 'Staff learn faster', staff: 0.01, quirk: 'Their safety posters show nine ways to do it wrong and leave you to work out the tenth.', posts: ['Remember: always check your partner. Then check your pretzel.'] },
  },
  {
    id: 'tamebull', name: 'Tame Bull', short: 'Tame Bull', lines: ['TAME', 'BULL'], bg: '#1c3f8f', ink: '#ffffff', mark: 'bull', font: 'heavy', slogan: 'Gives You A Bit Of A Sit Down', makes: 'A drink with slightly too much in it',
    sponsor: { pay: 190, signing: 2500, stars: 2.4, days: 21, wants: { text: 'Have a big drop: foam pit, airbag or pool', kind: 'drop', target: 1 }, perk: 'Pays for half of the Big Drop, and brings the crowd', demand: 1.12, quirk: 'They wanted to land a plane in the car park. You have talked them down to a banner.', posts: ['Someone just did a backflip into the foam. We did not ask them to. We are thrilled.'] },
  },
  {
    id: 'mike', name: 'Mike', short: 'Mike', bg: '#101214', ink: '#ffffff', mark: 'shrug', font: 'hand', slogan: 'Just Do It Later', makes: 'Sportswear, eventually',
    stocks: { clothes: { name: 'Mike Rest Day Tee', cost: 1.05, want: 1.1, note: 'Moisture-wicking. In case you think hard.' } },
    sponsor: { pay: 160, signing: 2000, stars: 2.8, days: 28, wants: { text: 'Reach 60% on route freshness', kind: 'fresh', target: 0.6 }, perk: 'Steady stream of beginners', demand: 1.07, quirk: 'Mike is a real person. He’s lovely. He’s running late.', posts: ['We were going to post something inspiring here. Tomorrow.'] },
  },
  {
    id: 'decathlong', name: 'Decathlong', short: 'Decathlong', bg: '#2a6fb8', ink: '#ffffff', mark: 'tent', font: 'heavy', slogan: 'You Came In For Socks', makes: 'Everything, in one very long shop',
    stocks: { clothes: { name: 'Nine Pound Everything Jacket', cost: 0.5, want: 0.95, note: 'Alarmingly good. Nobody knows how.' }, chalk: { name: 'Bucket of Chalk', cost: 0.7, want: 1.05, note: 'It is a bucket. It is chalk.' }, shoes: { name: 'Nineteen Pound Slippers', cost: 0.5, want: 0.9, note: 'Your first pair and, somehow, also your fifth.' }, harness: { name: 'Harness, One Of', cost: 0.6, want: 0.9, note: 'Does what it says on the enormous tag.' } },
    sponsor: { pay: 70, signing: 500, stars: 0.8, days: 21, wants: { text: 'Nothing. They’re just happy to be here', kind: 'none' }, perk: 'Families turn up', demand: 1.05, quirk: 'Their rep came in for one signature and left with a kayak.', posts: ['Our local gym! Follow the arrows on the floor. There are many arrows.'] },
  },
  {
    id: 'cliffedge', name: 'Cliff Edge Bar', short: 'Cliff Edge', lines: ['CLIFF', 'EDGE'], bg: '#7a4a22', ink: '#f8dfae', mark: 'bar', font: 'heavy', slogan: 'Technically Food', makes: 'Energy bars that double as holds',
    sponsor: { pay: 60, signing: 400, stars: 0.6, days: 21, wants: { text: 'Sell food: café, pizza or a vending machine', kind: 'food', target: 1 }, perk: 'People get hungry less often', quirk: 'A box was left on the setting trolley and four of the bars are now on the wall as holds. Nobody has noticed.', posts: ['Our new flavour is Beige. Not to be confused with the diamond people.'] },
  },
  {
    id: 'offkilter', name: 'Off-Kilter', short: 'Off-Kilter', bg: '#231a3a', ink: '#7ef0c5', mark: 'tilt', font: 'mono', slogan: 'It’s Not You, It’s The Angle', makes: 'Training boards that light up and judge you',
    sponsor: { pay: 105, signing: 800, stars: 2, days: 28, wants: { text: 'Have two hard routes (V8 or 7c and up)', kind: 'hard', target: 2 }, perk: 'Strong climbers come from further away', demand: 1.05, quirk: 'The app needs an update. The update needs an app.', posts: ['The board gave someone’s warm-up V11 today. The board stands by it.'] },
  },
  {
    id: 'goammo', name: 'GoAmmo', short: 'GoAmmo', bg: '#e6eef2', ink: '#1a7fb5', mark: 'camera', font: 'heavy', slogan: 'Nobody Asked To See It, Here’s The Footage', makes: 'Tiny cameras for foreheads',
    sponsor: { pay: 130, signing: 1200, stars: 2.6, days: 21, wants: { text: 'Host one event during the deal', kind: 'events', target: 1 }, perk: 'Videos of your gym bring people in', demand: 1.09, rival: 'arcterrific', quirk: 'Eleven of the staff now have cameras on their heads. The footage is mostly mops.', posts: ['Four hours of raw footage from today’s session. Three hours of it is a thumb.'] },
  },
];
export const BRAND_BY_ID: Record<string, Brand> = Object.fromEntries(BRANDS.map((b) => [b.id, b]));
/** What each shelf sells before you choose a brand for it. */
export const OWN_LABEL = { shoes: 'Plain climbing shoes', harness: 'Plain harness', chalk: 'Chalk and bits', clothes: 'T-shirts and hoodies' };
export const NEWS = { campaign: 'Just Halt Oil', channel: 'Irrational Geographic', feed: 'Instagrip' };
