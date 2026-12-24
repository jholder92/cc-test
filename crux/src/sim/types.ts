// Core persistent data model. Everything in GameState is plain JSON so that
// saves are simple and forward-compatible (see save.ts for migrations).
import type { Route } from '../climbing/routes';
import type { Appearance } from '../character/appearance';

import type { TownState } from './town';
export type ZoneType =
  | 'none' | 'lobby' | 'reception' | 'changing' | 'toilets' | 'cafe' | 'retail' | 'training' | 'staff'
  | 'storage' | 'office' | 'kids' | 'spectator' | 'social' | 'physio' | 'spa';

export interface PlacedObject {
  id: number;
  type: string;
  x: number; z: number; rot: number;   // grid cell of footprint origin, rotation 0..3
  condition: number;                   // 0..1
  dirt: number;                        // 0..1
  builtDay: number;
  broken?: boolean;
  /** a bench people sit on from the other side, because this one has no legroom */ flip?: boolean;
  uses: number;
  usesToday: number;
  /** day the player paid for it */ bought?: number;
  /** when it was put where it is, in minutes since the start: moving is free for a day after that */ placedAt?: number;
  revenue: number;
  stock?: number;                      // rental racks: pairs owned; shop fixtures: items on display
  brand?: string;                      // shop fixtures: whose range is on it (blank = plain)
}

export interface ClimbWall {
  id: number;
  type: string;
  x: number; z: number; rot: number;
  width: number;                       // metres (integer cells)
  color: string;                       // panel colour hex
  condition: number;                   // panels + mats
  safety: number;                      // inspections (ropes, auto-belays, padding)
  routes: Route[];
  /** boards on a motor: how far it leans now, where it's heading, and the angle you've fixed it at (climbers choose if you haven't) */
  angle?: number; toAngle?: number; lockAngle?: number;
  builtDay: number;
  closedUntil?: number;                // absolute minutes while resetting
  usesToday: number;
  /** day the player paid for it */ bought?: number;
  /** as for furniture */ placedAt?: number;
  /** paid for its first set of routes, and for a reset still waiting in the queue */ holdsPaid?: number; resetPaid?: number;
  lastInspectDay: number;
  /** where a T. rex has had a mouthful of it, until it is next set */
  bites?: { u: number; s: number; seed: number }[];
  /** the holds have walked out, until it is next set */ bare?: boolean;
}

export interface Partition { x: number; z: number; dir: 0 | 1; door?: boolean; window?: boolean }

export type StaffRole = 'reception' | 'manager' | 'setter' | 'instructor' | 'coach' | 'cleaner' | 'maintenance' | 'cafe' | 'chef' | 'retail';

export interface Staff {
  id: number;
  name: string;
  role: StaffRole;
  skill: number;          // 0..1
  speed: number;          // 0..1
  salary: number;         // per day
  experience: number;     // xp accumulated
  level: number;          // 1..5
  morale: number;         // 0..1
  fatigue: number;        // 0..1
  hiredDay: number;
  appearance: Appearance;
  shift: 'all' | 'early' | 'late';
  trainingUntil?: number;
  /** course being taken while away, and the ones passed */
  course?: string; certs?: string[];
  traits: string[];
  quitWarning?: boolean;
  /** breaks taken yesterday: with somewhere to sit, and without; and today's so far */
  rest?: { ok: number; no: number }; restToday?: { ok: number; no: number };
  /** share of yesterday they worked tired, and today's seconds at work */
  worn?: number; shiftT?: { all: number; tired: number };
}

export type MembershipKind = 'none' | 'member' | 'premium' | 'youth' | 'offpeak';

export interface Person {
  id: number;
  name: string;
  age: number;
  female: boolean;
  appearanceSeed: number;
  ability: number;           // difficulty units
  potential: number;         // ability ceiling
  prefBoulder: number; prefRope: number; prefTrain: number; // 0..1 weights
  social: number;            // 0..1 likes to chat / come with friends
  patience: number;          // 0..1
  fitness: number;           // 0..1
  spend: number;             // 0..1 spending propensity
  priceSens: number;         // 0..1
  membership: MembershipKind;
  memberSince: number;
  visitsPerWeek: number;
  loyalty: number;           // 0..1
  satisfaction: number;      // rolling 0..1
  lastVisit: number;
  visits: number;
  groupId: number;           // friends group id (0 none)
  kind: 'regular' | 'casual' | 'beginner' | 'family' | 'youth' | 'pro' | 'class';
  lapsed?: boolean;
  thoughts: string[];        // recent short thoughts
  favRoute?: number;
  sends: number;
  canLead: boolean;
  belayCert: boolean;
  /** one of your two friends (see friends.ts) */
  friend?: 'puffer' | 'flight';
}

export interface LedgerDay {
  day: number;
  income: Record<string, number>;
  expense: Record<string, number>;
  visitors: number;
  newMembers: number;
  cancellations: number;
  members: number;
  satisfaction: number;
  reputation: number;
  peakOccupancy: number;
}

export interface Prices {
  dayPass: number;
  member: number;      // monthly
  premium: number;     // monthly
  youth: number;       // monthly
  offpeak: number;     // monthly
  shoeHire: number;
  harnessHire: number;
  coffee: number;
  food: number;
  pizza: number;
  retailMarkup: number;
  classIntro: number;
  classKids: number;
  classCoaching: number;
}

export interface ContractReq { kind: string; target: number; param?: string; progress: number; base?: number }
export interface Contract {
  id: number;
  defId: string;
  org: string;
  title: string;
  desc: string;
  reqs: ContractReq[];
  reward: { money: number; rep: number; courses?: number; unlock?: string };
  penalty: number;
  deadlineDays: number;
  acceptedDay?: number;
  status: 'offer' | 'active' | 'done' | 'failed' | 'expired';
  offerExpires: number;
}

export interface ClassSlot {
  id: number;
  type: string;
  day: number;          // 0..6 weekday
  hour: number;
  instructorId: number | null;
  capacity: number;
  enabled: boolean;
}

export interface EventBooking {
  id: number;
  type: string;
  /** a particular pop act, when it isn't left to chance */
  act?: string;
  day: number;          // absolute day
  hour: number;
  status: 'booked' | 'running' | 'done' | 'cancelled';
  result?: { attendance: number; revenue: number; rep: number; rating: number };
  wallId?: number;
}

export interface GameMessage { id: number; day: number; minute: number; kind: 'info' | 'good' | 'bad' | 'warn' | 'milestone'; title: string; body: string; focus?: { x: number; z: number }; read?: boolean }

export interface Dilemma {
  id: number;
  defId: string;
  title: string;
  body: string;
  options: { label: string; effect: string; detail: string }[];
  expires: number;
  data?: Record<string, number | string>;
}

export interface Modifier { id: string; label: string; until: number; demand?: number; energy?: number; rep?: number; wage?: number }

export interface Objective { id: string; label: string; kind: string; target: number; param?: string; done?: boolean; star: number }

export interface Settings {
  /** how the gym is drawn: in 3D, or flat like the management games of the nineties */
  look?: '3d' | 'pixel';
  /** which menus to show; anything but 'classic' means the new ones */
  ui?: 'new' | 'classic';
  music: number; sfx: number; ambience: number; quality: 'low' | 'medium' | 'high'; /** the player (or a struggling phone) chose the graphics quality */ picked?: boolean;
  edgeScroll: boolean; scroll?: 'auto' | 'pan' | 'zoom'; autosave: boolean; showGrid: boolean; renderer: 'auto' | 'webgl'; /** news waits in its list instead of appearing as it happens */ newsFolded?: boolean;
}

export interface GameState {
  version: number;
  scenarioId: string;
  gymName: string;
  seed: number;
  rngState: number;
  day: number;                 // day number since start (0-based)
  minute: number;              // minute of day 0..1439
  money: number;
  loan: number;
  lot: { w: number; h: number; plotSize: number; plotCost: number[]; owned: boolean[]; locked: boolean[]; rentPerM2: number; buildingStyle: string; /** headroom under the roof in metres; unset = the roof goes up with whatever you build */ height?: number; entrance: { x: number; z: number; side: 0 | 1 | 2 | 3 } };
  zones: ZoneType[];           // per 1m cell (lot.w * lot.h)
  floors: string[];            // per zone type floor finish id
  objects: PlacedObject[];
  walls: ClimbWall[];
  partitions: Partition[];
  staff: Staff[];
  people: Person[];
  ledger: LedgerDay[];
  today: LedgerDay;
  prices: Prices;
  /** ids of everything opened up by grade, courses and improvements (see content/growth) */
  unlocks: string[];
  /** gym grade held, 1..5 */
  grade: number;
  inspection?: { day: number; grade: number };
  /** money towards courses, from contracts */
  courseCredit?: number;
  contracts: Contract[];
  milestones: string[];
  reputation: number;          // 0..5 stars (continuous)
  repFactors: Record<string, number>;
  satFactors: Record<string, number>;
  marketing: { budget: number; campaign?: { id: string; until: number } };
  classes: ClassSlot[];
  events: EventBooking[];
  messages: GameMessage[];
  dilemmas: Dilemma[];
  modifiers: Modifier[];
  objectives: Objective[];
  scenarioDone: boolean;
  stats: { totalVisitors: number; maxMembers: number; totalSends: number; compsHosted: number; profitableMonths: number; proVisits: number; routesSet: number; classesRun: number };
  nextId: number;
  setterQueue: number[];       // wall ids queued for resetting
  energyPrice: number;         // multiplier
  competitorPressure: number;  // 0..1
  sandbox?: { infiniteMoney: boolean; allUnlocked: boolean; difficulty: number };
  /** testing toggle: spending never reduces cash (the game is marked and earns no stars) */
  cheatMoney?: boolean;
  cheated?: boolean;
  difficulty: number;          // 0.75 easy .. 1.3 hard
  holdSet: string;
  /** shop assistants refill displays automatically (stock is bought at cost) */
  autoRestock?: boolean;
  settingPolicy: { cadenceDays: number; gradeMix: number[]; auto: boolean };
  floorDirt: number;           // 0..1 general floor/mat cleanliness
  counters: Record<string, number>;
  history: { members: number[]; rep: number[]; money: number[] };
  flags: Record<string, number>;
  /** first steps still to do, and overnight news waiting to be told (see pace.ts) */
  steps?: string[]; news?: Pick<GameMessage, 'kind' | 'title' | 'body' | 'focus'>[];
  /** weather, rivals, challenges, regulars and the rest (see sim/town.ts) */
  town?: TownState;
  buzz?: import('./play').Buzz;
}

export const DAY_OPEN = 7 * 60;
export const DAY_CLOSE = 22 * 60 + 30;
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
