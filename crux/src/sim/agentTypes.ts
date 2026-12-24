// Runtime (non-persistent) agent state shared between the simulation and the
// renderer. The simulation writes, the character views read.

export type AnimKind =
  | 'idle' | 'walk' | 'sit' | 'talk' | 'phone' | 'stretch' | 'shoes' | 'harness' | 'drink' | 'desk' | 'deskStaff'
  | 'climb' | 'belay' | 'matsit' | 'hang' | 'clean' | 'instruct' | 'cheer' | 'spectate' | 'barista' | 'strength' | 'pullup'
  | 'browse' | 'wait' | 'setting' | 'inspect' | 'eat' | 'toilet' | 'recover' | 'yoga'
  | 'mime' | 'mirror' | 'pizza' | 'selfie' | 'present' | 'wave' | 'podium' | 'highfive' | 'restock' | 'sign' | 'take' | 'wait_order'
  | 'chant' | 'film' | 'boom' | 'wash' | 'fill' | 'arcade' | 'foosball'
  | 'sing' | 'guitar' | 'drums' | 'routine' | 'dance' | 'bigsuit' | 'bow'
  | 'flee' | 'cower' | 'munched' | 'aim' | 'haul'
  | 'dangle' | 'slack' | 'slide' | 'ladder' | 'tread' | 'ring' | 'plunge';

export type ClimbPhase = 'approach' | 'mount' | 'move' | 'pause' | 'rest' | 'fall' | 'top' | 'down' | 'jump' | 'lower' | 'hang' | 'clip' | 'land'
  // on the ground, still attached to the climb
  | 'tiein' | 'check' | 'chalkup' | 'clipin' | 'untie' | 'clipout'
  // on the wall
  | 'chalk' | 'take';

/** Phases where the climber is standing at the base. */
export const GROUND_PHASES = new Set<ClimbPhase>(['approach', 'tiein', 'check', 'chalkup', 'clipin', 'untie', 'clipout']);
/** Phases where a partner rope is not yet, or no longer, tied to the climber. */
export const UNTIED = new Set<ClimbPhase>(['approach', 'chalkup', 'clipin', 'clipout']);

export interface ClimbSession {
  wallId: number;
  routeId: number;
  step: number;          // beta steps completed
  phase: ClimbPhase;
  t: number;             // seconds in phase
  dur: number;           // planned phase duration
  failAt: number;        // step index at which the climber will fall (-1 = none)
  attempt: number;
  effort: number;        // 0..1 how hard this feels right now
  belayerId: number;     // agent id or -1
  roped: boolean;
  auto: boolean;
  lowerS: number;        // current s position while lowering/hanging
  /** coming off high enough to need the pit, bag or pool rather than the deck */
  drop?: boolean;
  reverse?: boolean;     // moving downward (down-climb)
  topped?: boolean;
  /** populated by the view on release so the sim and other views can use it */
  releaseY?: number;
  /** where a falling climber came to rest, filled in by the view */
  landX?: number; landZ?: number;
  /** lead: quickdraws clipped so far */
  clips?: number;
  /** s position the climber came off at */
  fallFrom?: number;
  /** tempo multiplier on every movement (speed races) */
  tempo?: number;
  tied?: boolean;            // knot finished
  flash?: boolean;
  /** about to fall unless somebody shouts */
  shaky?: boolean; shouted?: boolean;
  setter?: boolean;      // route setter working on the wall
}

export interface Agent {
  id: number;
  kind: 'customer' | 'staff' | 'spectator';
  personId: number;      // for customers
  staffId: number;       // for staff
  x: number; z: number; y: number; yaw: number;
  vx: number; vz: number;
  speed: number;         // current speed m/s
  maxSpeed: number;
  /** squeezing past something: arms held in, 0 to 1 */
  snug?: number;
  path: number[];        // flattened world xz waypoints
  pathIdx: number;
  anim: AnimKind;
  animVar: number;
  animT: number;         // seconds in current anim (render time)
  seatH: number;
  look: { x: number; y: number; z: number } | null;
  climb: ClimbSession | null;
  carry: 'none' | 'cup' | 'phone' | 'mop' | 'drill' | 'plate' | 'bag' | 'clipboard' | 'pizza' | 'box' | 'shoes' | 'harness' | 'chalk' | 'trophy' | 'mic' | 'brush' | 'placard' | 'camera' | 'boom' | 'guitar' | 'sticks' | 'dartgun' | 'sprayer';
  shoes: 'street' | 'climb';
  harness: boolean;
  chalk: boolean;
  /** in swimwear, for the spa */
  swim?: boolean;
  /** behind a drawn curtain, getting changed */
  curtain?: boolean;
  /** the object a cleaner or repairer is seeing to */
  tending?: number;
  talking: number;       // agent id of conversation partner or -1
  bubble: string | null; // floating thought icon key
  bubbleT: number;
  want?: string;         // craving on show above their head
  wantT?: number;
  visible: boolean;
  belaying?: number;     // agent id of the climber on this agent's rope
  guest?: string;        // visiting star: a climber's id, or which act they're in
  tempo?: number;        // beats a minute, when they're playing or dancing to something
  star?: number;         // podium place 1..3
  ladder?: number;       // height of the step the agent is standing on
  selected?: boolean;
  /** picked up by the player: where they are being held, and where they came from */
  held?: { x: number; z: number; ox: number; oz: number };
  /** moved along by somebody else (rex.ts), often outside where people normally walk */
  led?: boolean;
  /** dressed for a particular job */
  outfit?: 'recovery' | 'hazmat';
  /** simulation-private behaviour state */
  ai: any;
}
