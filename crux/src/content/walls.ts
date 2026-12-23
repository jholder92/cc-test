import type { ProfileSeg } from '../climbing/wallGeometry';
import type { Discipline } from '../climbing/grades';

export interface WallTypeDef {
  id: string;
  name: string;
  discipline: Discipline;
  group: 'Bouldering' | 'The big drop' | 'Show-stoppers' | 'Roped' | 'Training' | 'Kids';
  profile: ProfileSeg[];
  fold?: number;
  /** faceted relief: heights (m) at profile stations `rows`, repeated every `tile` metres */
  relief?: { tile: number; rows: number[]; h: number[][] };
  minW: number; maxW: number; defW: number;
  fallZone: number;           // metres of matting / belay space in front
  costPerM: number;           // construction cost per metre width
  upkeepPerM: number;         // daily maintenance cost per metre
  laneWidth: number;          // metres per route
  appeal: number;             // general attractiveness 0..2
  gradeRange: [number, number]; // natural difficulty range of routes on this geometry
  unlock?: string;          // what has to be earned first (content/growth)
  stars?: number;             // reputation stars needed
  minAbility?: number;        // training boards: how strong you need to be to enjoy it
  /** a motor changes how steep it is, between these two angles */
  tilts?: [number, number];
  style: 'free' | 'board' | 'rungs' | 'spray' | 'crack' | 'ice';
  desc: string;
  autoBelay?: boolean;
  comp?: boolean;
  /** standard speed route: the same red holds in both lanes */
  speed?: boolean;
  /** tall and unroped: what you drop on to (see climbing/landing) */
  landing?: 'pit' | 'bag' | 'pool';
  /** a projector throws a game on to it */
  game?: boolean;
  /** built as a closed room with one door at the low end (see climbing/special) */
  room?: boolean;
  /** kit people hire to use it */
  hire?: { price: number; what: string };
  /** daily energy per metre, on top of lighting */
  energyPerM?: number;
}

const v = (len: number, angle = 0): ProfileSeg => ({ len, angle });

export const WALL_TYPES: WallTypeDef[] = [
  {
    id: 'b_vertical', name: 'Vertical Boulder Wall', discipline: 'boulder', group: 'Bouldering',
    profile: [v(4.3, 0)], minW: 3, maxW: 16, defW: 6, fallZone: 2.5, costPerM: 1800, upkeepPerM: 2.2, laneWidth: 1.5,
    appeal: 0.8, gradeRange: [0, 9], style: 'free',
    desc: 'A straight-up vertical panel. Friendly for beginners and great for technical footwork problems.',
  },
  {
    id: 'b_slab', name: 'Slab Wall', discipline: 'boulder', group: 'Bouldering',
    profile: [v(4.6, -18)], minW: 3, maxW: 12, defW: 5, fallZone: 2.5, costPerM: 1900, upkeepPerM: 2.2, laneWidth: 1.6,
    appeal: 0.9, gradeRange: [0, 10], style: 'free',
    desc: 'A less-than-vertical slab. Rewards balance, trust in feet and precise weight shifts.',
  },
  {
    id: 'b_overhang', name: 'Overhang (25°)', discipline: 'boulder', group: 'Bouldering',
    relief: { tile: 1.9, rows: [0, 0.9, 2.7, 4.7], h: [[0, 0, 0], [0, 0, 0], [0.34, 0, 0.2], [0, 0.22, 0]] },
    profile: [v(0.9, 0), v(3.8, 25)], minW: 3, maxW: 14, defW: 6, fallZone: 3, costPerM: 2600, upkeepPerM: 2.8, laneWidth: 1.5,
    appeal: 1.15, gradeRange: [1, 13], style: 'free',
    desc: 'A moderate overhang. Powerful pulling, body tension and big moves between good holds.',
  },
  {
    id: 'b_steep', name: 'Steep Cave (45°)', discipline: 'boulder', group: 'Bouldering',
    profile: [v(0.8, 0), v(3.9, 45)], minW: 3, maxW: 12, defW: 5, fallZone: 3.5, costPerM: 3400, upkeepPerM: 3.4, laneWidth: 1.6,
    appeal: 1.3, gradeRange: [3, 16], unlock: 'r_steep', style: 'free',
    desc: 'A steep cave for strong climbers. Heel hooks, toe hooks and athletic movement.',
  },
  {
    id: 'b_roof', name: 'Roof Section', discipline: 'boulder', group: 'Bouldering',
    profile: [v(1.0, 0), v(1.4, 30), v(2.2, 82), v(1.0, 35)], minW: 3, maxW: 10, defW: 4, fallZone: 4, costPerM: 4200, upkeepPerM: 4,
    laneWidth: 1.7, appeal: 1.5, gradeRange: [5, 17], unlock: 'r_roof', style: 'free',
    desc: 'A near-horizontal roof. Climbers hang upside down, cutting feet and pulling over the lip.',
  },
  {
    id: 'b_arete', name: 'Arête Feature', discipline: 'boulder', group: 'Bouldering',
    profile: [v(4.4, 5)], fold: 0.9, minW: 3, maxW: 6, defW: 4, fallZone: 2.5, costPerM: 2900, upkeepPerM: 2.6, laneWidth: 2,
    appeal: 1.2, gradeRange: [1, 12], unlock: 'r_features', style: 'free',
    desc: 'A sharp protruding prow. Slapping, squeezing and balancy movement around the edge.',
  },
  {
    id: 'b_dihedral', name: 'Corner / Dihedral', discipline: 'boulder', group: 'Bouldering',
    profile: [v(4.4, 0)], fold: -0.9, minW: 3, maxW: 6, defW: 4, fallZone: 2.5, costPerM: 2700, upkeepPerM: 2.6, laneWidth: 2,
    appeal: 1.05, gradeRange: [0, 11], unlock: 'r_features', style: 'free',
    desc: 'An open-book corner for bridging, stemming and creative use of both planes.',
  },
  {
    id: 'b_comp', name: 'Competition Boulder Wall', discipline: 'boulder', group: 'Bouldering',
    relief: { tile: 2, rows: [0, 1, 2.8, 4.8], h: [[0, 0, 0, 0], [0.1, 0, 0.3, 0], [0.42, 0.04, 0, 0.36], [0, 0.3, 0.1, 0]] },
    profile: [v(1.0, 0), v(1.8, 15), v(2.0, 35)], minW: 8, maxW: 18, defW: 10, fallZone: 4, costPerM: 5200, upkeepPerM: 5,
    laneWidth: 2.4, appeal: 1.7, gradeRange: [3, 17], unlock: 'r_compwall', stars: 2, style: 'free', comp: true,
    desc: 'Multi-angle, volume-heavy wall built to IFSC-style spec. Required for bouldering competitions.',
  },
  {
    id: 'b_feature', name: 'Feature Boulder Wall', discipline: 'boulder', group: 'Bouldering',
    relief: { tile: 2, rows: [0, 1.9, 3.7, 6.3], h: [[0, 0, 0, 0], [0, 0.3, 0, 0.12], [0.08, 0.8, 0, 0.56], [0.62, 0.1, 0.5, 0]] },
    profile: [v(1.9, 0), v(1.8, 34), v(2.6, 3)], minW: 6, maxW: 16, defW: 10, fallZone: 3.5, costPerM: 3100, upkeepPerM: 3, laneWidth: 1.6,
    appeal: 1.3, gradeRange: [0, 13], style: 'free',
    desc: 'Tall faceted plywood wall with an undercut belly, big macros and volumes. The centrepiece of a modern bouldering gym.',
  },
  {
    id: 'b_wave', name: 'The Wave', discipline: 'boulder', group: 'Bouldering',
    profile: [v(0.6, -6), v(0.5, 2), v(0.5, 12), v(0.5, 23), v(0.5, 33), v(0.5, 39), v(0.5, 35), v(0.5, 24), v(0.45, 11), v(0.45, -2), v(0.45, -13)], minW: 5, maxW: 16, defW: 8, fallZone: 3.5, costPerM: 3900, upkeepPerM: 3.2, laneWidth: 1.6,
    appeal: 1.45, gradeRange: [1, 14], unlock: 'r_features', style: 'free',
    desc: 'One long swooping curve, slab at the foot, belly in the middle, and a rounded lip to surf over at the top.',
  },
  {
    id: 'b_pit', name: 'Foam Pit Highball', discipline: 'boulder', group: 'The big drop', landing: 'pit',
    profile: [v(2.3, 0), v(3.9, 8)], minW: 5, maxW: 14, defW: 7, fallZone: 4.5, costPerM: 4300, upkeepPerM: 5, laneWidth: 1.9,
    appeal: 1.6, gradeRange: [0, 12], unlock: 'r_pit', style: 'free',
    desc: 'Six metres with no rope and a pit full of foam cubes at the bottom. Getting to the top is half of it. Getting out of the foam is the other half.',
  },
  {
    id: 'b_bag', name: 'Airbag Highball', discipline: 'boulder', group: 'The big drop', landing: 'bag',
    profile: [v(2.4, 0), v(6, 10)], minW: 6, maxW: 14, defW: 8, fallZone: 5, costPerM: 5900, upkeepPerM: 7, laneWidth: 2.1,
    appeal: 1.85, gradeRange: [1, 14], unlock: 'r_bag', stars: 2, style: 'free',
    desc: 'Eight metres up, then a very large cushion. Everybody lands on their back looking delighted. Sponsors like the size of it.',
  },
  {
    id: 'b_pool', name: 'Deep-Water Wall', discipline: 'boulder', group: 'The big drop', landing: 'pool',
    profile: [v(2.2, 0), v(3, 12), v(3.3, 22)], minW: 6, maxW: 14, defW: 8, fallZone: 5, costPerM: 8800, upkeepPerM: 12, laneWidth: 2.2,
    appeal: 2, gradeRange: [2, 16], unlock: 'r_pool', stars: 3, style: 'free',
    desc: 'An overhanging wall over a heated pool, like the sea cliffs without the jellyfish. Comes with a rubber duck.',
  },
  {
    id: 'r_ice', name: 'Ice Wall & Freezer Room', discipline: 'autobelay', group: 'Show-stoppers', autoBelay: true, room: true, hire: { price: 9, what: 'Axes and crampons' }, energyPerM: 9,
    profile: [v(3.2, -4), v(4.4, 0)], minW: 5, maxW: 10, defW: 6, fallZone: 3.5, costPerM: 13500, upkeepPerM: 11, laneWidth: 2.1,
    appeal: 2.1, gradeRange: [1, 11], unlock: 'r_ice', stars: 2, style: 'ice',
    desc: 'A frozen waterfall in its own glass-fronted cold room, held at −12°C. Climbers hire axes, a helmet and crampons and clip into an auto-belay. It melts back and re-freezes overnight, so it never needs a setter, but it is hungry for electricity.',
  },
  {
    id: 'r_crack', name: 'Crack Wall', discipline: 'toprope', group: 'Show-stoppers',
    profile: [v(8.4, 0)], minW: 4, maxW: 12, defW: 6, fallZone: 3, costPerM: 6400, upkeepPerM: 2.6, laneWidth: 2,
    appeal: 1.5, gradeRange: [2, 14], unlock: 'r_crack', style: 'crack',
    desc: 'Sculpted rock split by finger, hand and fist cracks. There are no holds at all: you wedge your hands in and trust them. Beloved by people who own tape gloves.',
  },
  {
    id: 'b_game', name: 'Projector Game Wall', discipline: 'boulder', group: 'Show-stoppers', game: true, energyPerM: 0.8,
    profile: [v(3.9, 0)], minW: 4, maxW: 8, defW: 5, fallZone: 2.5, costPerM: 4600, upkeepPerM: 4, laneWidth: 1.6,
    appeal: 1.55, gradeRange: [0, 6], unlock: 'r_game', style: 'free',
    desc: 'A projector turns the wall into an arcade game: slap the dots, catch the ghostlets, beat the high score. Families and first-timers queue for it.',
  },
  {
    id: 'k_kids', name: 'Kids Wall', discipline: 'kids', group: 'Kids',
    profile: [v(2.6, 0)], minW: 3, maxW: 8, defW: 4, fallZone: 2, costPerM: 1100, upkeepPerM: 1.4, laneWidth: 1.3,
    appeal: 0.6, gradeRange: [0, 2], style: 'free',
    desc: 'Low, colourful wall with big friendly holds. Essential for children and family visits.',
  },
  {
    id: 'r_vertical', name: 'Top-Rope Wall', discipline: 'toprope', group: 'Roped',
    relief: { tile: 2.2, rows: [0, 4, 9.6], h: [[0, 0, 0], [0.12, 0, 0], [0.75, 0, 0.3]] },
    profile: [v(9.2, 0)], minW: 4, maxW: 16, defW: 6, fallZone: 3, costPerM: 5200, upkeepPerM: 4.5, laneWidth: 2.2,
    appeal: 1.1, gradeRange: [0, 10], unlock: 'r_ropes', style: 'free',
    desc: 'A 9 m vertical wall with fixed top anchors. Climbers need a belay partner and harness.',
  },
  {
    id: 'r_slab', name: 'Top-Rope Slab', discipline: 'toprope', group: 'Roped',
    profile: [v(9.4, -8)], minW: 4, maxW: 12, defW: 6, fallZone: 3, costPerM: 5000, upkeepPerM: 4.2, laneWidth: 2.2,
    appeal: 1.0, gradeRange: [0, 9], unlock: 'r_ropes', style: 'free',
    desc: 'A tall slab for steady, technical climbing. Popular with learners and older climbers.',
  },
  {
    id: 'r_feature', name: 'Feature Top-Rope Wall', discipline: 'toprope', group: 'Roped',
    relief: { tile: 2.2, rows: [0, 3.4, 8.2], h: [[0, 0, 0, 0], [0, 0.12, 0, 0], [0, 1.05, 0, 0.5]] },
    profile: [v(8.2, 0)], minW: 4, maxW: 16, defW: 9, fallZone: 3, costPerM: 4600, upkeepPerM: 4.2, laneWidth: 2.2,
    appeal: 1.2, gradeRange: [0, 11], unlock: 'r_ropes', style: 'free',
    desc: 'An 8 m top-rope wall with folded prows and corners. Climbers need a belay partner and harness.',
  },
  {
    id: 'r_auto8', name: 'Auto-Belay Wall (8 m)', discipline: 'autobelay', group: 'Roped',
    profile: [v(7.7, 0)], minW: 3, maxW: 10, defW: 7, fallZone: 3, costPerM: 5400, upkeepPerM: 5.4, laneWidth: 2.2, autoBelay: true,
    appeal: 1.0, gradeRange: [0, 7], unlock: 'r_autobelay', style: 'free',
    desc: 'A shorter solo rope wall for lower ceilings. Self-retracting devices need regular safety inspections.',
  },
  {
    id: 'r_auto', name: 'Auto-Belay Wall', discipline: 'autobelay', group: 'Roped',
    profile: [v(9, 0)], minW: 3, maxW: 10, defW: 4.5, fallZone: 3, costPerM: 6200, upkeepPerM: 6, laneWidth: 2.2, autoBelay: true,
    appeal: 1.05, gradeRange: [0, 7], unlock: 'r_autobelay', style: 'free',
    desc: 'Self-retracting belay devices let people rope-climb alone. Needs regular safety inspections.',
  },
  {
    id: 'l_lead', name: 'Lead Wall (Overhanging)', discipline: 'lead', group: 'Roped',
    relief: { tile: 2.5, rows: [0, 3.5, 9.5, 13.5], h: [[0, 0], [0, 0.2], [0.45, 0], [0, 0.3]] },
    profile: [v(3.5, 0), v(6, 15), v(4, 28)], minW: 5, maxW: 16, defW: 7.5, fallZone: 3.5, costPerM: 7800, upkeepPerM: 6.5, laneWidth: 2.5,
    appeal: 1.35, gradeRange: [2, 15], unlock: 'r_lead', style: 'free',
    desc: 'Steepening 13 m lead wall with quickdraws. Attracts serious sport climbers.',
  },
  {
    id: 'l_feature', name: 'Feature Lead Wall', discipline: 'lead', group: 'Roped',
    relief: { tile: 2.4, rows: [0, 2.4, 6.6, 10], h: [[0, 0, 0], [0.1, 0, 0.2], [0, 0.6, 0.1], [0.4, 0, 0.25]] },
    profile: [v(2.4, 0), v(4.2, 12), v(3.4, 21)], minW: 4, maxW: 14, defW: 6, fallZone: 3, costPerM: 5600, upkeepPerM: 5, laneWidth: 2.0,
    appeal: 1.4, gradeRange: [1.5, 13], unlock: 'r_lead', style: 'free',
    desc: 'A steepening lead wall, a good metre taller than the top ropes, that fits a tall warehouse. Quickdraws, real falls and routes from gentle to fierce.',
  },
  {
    id: 'l_comp', name: 'Competition Lead Wall', discipline: 'lead', group: 'Roped',
    relief: { tile: 2.6, rows: [0, 3, 8, 12, 15.5], h: [[0, 0], [0.25, 0], [0, 0.6], [0.5, 0], [0, 0.3]] },
    profile: [v(3, 0), v(5, 12), v(4, 30), v(3.5, 12)], minW: 8, maxW: 18, defW: 10, fallZone: 4, costPerM: 7200, upkeepPerM: 9, laneWidth: 2.6,
    appeal: 1.8, gradeRange: [3.5, 17], unlock: 'r_complead', stars: 3, style: 'free', comp: true,
    desc: 'A 15 m championship wall. Required to host lead competitions and national events.',
  },
  {
    id: 'a_speed', name: 'Speed Wall', discipline: 'autobelay', group: 'Roped',
    profile: [v(15, 5)], minW: 6, maxW: 6, defW: 6, fallZone: 3.5, costPerM: 9800, upkeepPerM: 7, laneWidth: 3, autoBelay: true,
    appeal: 1.5, gradeRange: [1, 3.5], unlock: 'r_speed', style: 'free', speed: true,
    desc: 'Fifteen metres at five degrees with two identical lanes, just like the Olympics. Race a friend, or race yourself.',
  },
  {
    id: 't_spray', name: 'Spray Wall', discipline: 'training', group: 'Training',
    profile: [v(0.4, 0), v(3.8, 40)], minW: 3, maxW: 8, defW: 4, fallZone: 2.5, costPerM: 3000, upkeepPerM: 2.5, laneWidth: 1.4,
    appeal: 0.9, minAbility: 2.2, gradeRange: [2, 15], unlock: 'r_spray', style: 'spray',
    desc: 'Densely covered 40° wall where climbers invent their own problems. Loved by strong regulars.',
  },
  {
    id: 't_board', name: 'System Board', discipline: 'training', group: 'Training',
    profile: [v(0.35, 0), v(3.2, 40)], minW: 2.5, maxW: 4, defW: 2.5, fallZone: 2.5, costPerM: 4800, upkeepPerM: 2, laneWidth: 2.5,
    appeal: 1.2, minAbility: 2.8, gradeRange: [3, 16], unlock: 'r_boards', style: 'board',
    desc: 'Standardised grid of holds on a 40° board. Climbers worldwide share problems — big appeal to elites.',
  },
  {
    id: 't_kilter', name: 'Adjustable LED Board', discipline: 'training', group: 'Training',
    profile: [v(0.35, 0), v(3.6, 35)], minW: 3, maxW: 4, defW: 3.5, fallZone: 2.5, costPerM: 7200, upkeepPerM: 3, laneWidth: 3.5,
    appeal: 1.45, minAbility: 1, gradeRange: [0, 16], unlock: 'r_ledboard', style: 'board', tilts: [20, 50],
    desc: 'Pick a problem on your phone, choose how steep you want it, and the whole board tilts to suit. The holds light up to show the way. Something for every level.',
  },
  {
    id: 't_campus', name: 'Campus Board', discipline: 'training', group: 'Training',
    profile: [v(1.72, 0), v(2.48, 15)], minW: 1.5, maxW: 4, defW: 2, fallZone: 2, costPerM: 1600, upkeepPerM: 0.8, laneWidth: 1.5,
    appeal: 0.95, minAbility: 2.6, gradeRange: [3, 15], unlock: 'r_campus', style: 'rungs',
    desc: 'Ten numbered wooden rungs on a slight overhang, climbed hand over hand with the feet off. Strong regulars use it for power.',
  },
];

export const WALL_BY_ID: Record<string, WallTypeDef> = Object.fromEntries(WALL_TYPES.map((w) => [w.id, w]));

/** Panel colours (climbing walls are usually painted plywood). */
export const WALL_PALETTES = [
  { id: 'grey', name: 'Concrete Grey', color: '#8b9096' },
  { id: 'white', name: 'Chalk White', color: '#e4e2dc' },
  { id: 'charcoal', name: 'Charcoal', color: '#3b3f46' },
  { id: 'teal', name: 'Deep Teal', color: '#2f6f73' },
  { id: 'sand', name: 'Sandstone', color: '#c9b08c' },
  { id: 'navy', name: 'Navy', color: '#2b3a55' },
  { id: 'plywood', name: 'Raw Plywood', color: '#c8a57a' },
  { id: 'coral', name: 'Coral', color: '#d9725b' },
];

export const HOLD_COLORS = [
  { id: 'red', name: 'Red', hex: '#cf4436' },
  { id: 'orange', name: 'Orange', hex: '#e4702f' },
  { id: 'yellow', name: 'Yellow', hex: '#e8c53a' },
  { id: 'green', name: 'Green', hex: '#4c9b4e' },
  { id: 'blue', name: 'Blue', hex: '#3b7cba' },
  { id: 'purple', name: 'Purple', hex: '#7a5cb4' },
  { id: 'pink', name: 'Pink', hex: '#dc4a8f' },
  { id: 'black', name: 'Black', hex: '#202124' },
  { id: 'white', name: 'White', hex: '#f1f0ec' },
  { id: 'teal', name: 'Teal', hex: '#3a9a92' },
  { id: 'lime', name: 'Lime', hex: '#9cc04a' },
];

export type HoldShape = 'jug' | 'crimp' | 'sloper' | 'pinch' | 'pocket' | 'edge' | 'foot' | 'rung' | 'volume';
export const HOLD_SHAPES: HoldShape[] = ['jug', 'crimp', 'sloper', 'pinch', 'pocket', 'edge', 'foot', 'rung', 'volume'];

export interface HoldSetDef { id: string; name: string; shapes: HoldShape[]; quality: number; unlock?: string; costPerRoute: number; desc: string }
export const HOLD_SETS: HoldSetDef[] = [
  { id: 'basic', name: 'Basic Resin Set', shapes: ['jug', 'crimp', 'edge', 'foot', 'pocket'], quality: 0.0, costPerRoute: 60, desc: 'Standard polyurethane holds.' },
  { id: 'dual', name: 'Dual-Tex Collection', shapes: ['jug', 'crimp', 'sloper', 'pinch', 'edge', 'foot', 'pocket'], quality: 0.08, unlock: 'r_holds2', costPerRoute: 95, desc: 'Modern dual-texture holds: slopers and pinches open up new movement.' },
  { id: 'macro', name: 'Macro & Volume Pack', shapes: ['jug', 'crimp', 'sloper', 'pinch', 'edge', 'foot', 'volume'], quality: 0.14, unlock: 'r_volumes', costPerRoute: 150, desc: 'Big wooden volumes and macros for competition-style setting.' },
  { id: 'comp', name: 'Competition Collection', shapes: ['jug', 'crimp', 'sloper', 'pinch', 'edge', 'foot', 'volume', 'pocket'], quality: 0.22, unlock: 'r_compsetting', costPerRoute: 230, desc: 'World-cup grade shapes. Highest route quality and appeal.' },
];
