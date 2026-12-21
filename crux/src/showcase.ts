// Deterministic render fixture for ?view=showcase. Use actual route setting,
// the live GameView and its animation/rope code. Never read or write a save.
import { newGame } from './sim/create';
import { Sim } from './sim/sim';
import { GameView } from './game/view';
import type { Agent, AnimKind } from './sim/agentTypes';
import { DOLLY } from './engine/camera';

export async function showcase(canvas: HTMLCanvasElement, q: URLSearchParams) {
  const { st } = newGame('hackney', { seed: 33 });
  const auto = st.walls[0], ropes = st.walls[1], cave = st.walls[2];
  const sim = new Sim(st);
  st.minute = 900;
  const person = (anim: AnimKind, x: number, z: number, yaw: number, extra: Partial<Agent> = {}) => {
    const id = sim.agents.length + 1;
    const a: Agent = {
      id,
      kind: 'customer',
      personId: id,
      staffId: -1,
      x: x + 4,
      y: 0,
      z: z + 4,
      yaw,
      vx: 0,
      vz: 0,
      speed: 0,
      maxSpeed: 1.3,
      path: [],
      pathIdx: 0,
      anim,
      animVar: id,
      animT: 1.5,
      seatH: 0.46,
      look: null,
      climb: null,
      carry: 'none',
      shoes: 'climb',
      harness: false,
      chalk: false,
      talking: -1,
      bubble: null,
      bubbleT: 0,
      visible: true,
      ai: { person: { appearanceSeed: 31 * id + 7, female: id % 3 === 0, age: 25, ability: 8 } },
      ...extra,
    };
    sim.agents.push(a);
    sim.byId.set(id, a);
    return a;
  };
  function climb(w: typeof auto, lane: number, fraction: number, belayerId = -1) {
    const r = w.routes[lane],
      roped = w === auto || w === ropes;
    person('climb', w.x, w.z, 0, {
      chalk: true,
      harness: roped,
      climb: {
        wallId: w.id,
        routeId: r.id,
        step: Math.floor(r.beta.length * fraction),
        phase: 'move',
        t: 0.47,
        dur: 1,
        failAt: -1,
        attempt: 0,
        effort: 0.3,
        roped,
        auto: w === auto,
        belayerId,
        lowerS: 0,
      },
    });
  }
  climb(auto, 0, 0.62);
  climb(auto, 2, 0.45);
  for (const [i, f] of [[1, 0.42], [3, 0.6]] as [number, number][]) {
    const a = person('belay', 15.6, 11 - 2.4 * i, Math.PI / 2, { harness: true, y: 0.34 });
    climb(ropes, i, f, a.id);
  }
  person('belay', 15.2, 3.4, Math.PI / 2, { harness: true, y: 0.34 });
  climb(cave, 1, 0.5);
  climb(cave, 5, 0.42);
  person('harness', 16.4, 17.6, 1.74, { harness: true, y: 0.03 });
  person('talk', 15.6, 15.4, 1.35, { harness: true, y: 0.03 });
  person('matsit', 11.6, 5.4, 0.35, { y: 0.34 });
  person('matsit', 10.1, 5.6, -0.45, { y: 0.34 });
  person('matsit', 7.4, 4.6, -0.3, { y: 0.34 });
  person('spectate', 10.2, 3.4, Math.PI, { y: 0.34 });
  person('inspect', 7.9, 2.9, 2.9, { y: 0.34 });
  person('drink', 12.7, 7.6, -0.6);
  person('drink', 11.9, 9.6, 0.3, { harness: true });
  for (const [x, z, y] of [[1.35, 3.86, 0], [3.35, 3.86, 0], [1.35, 0.76, 2.72], [3.35, 0.76, 2.72]]) {
    const a = person('hang', x, z, Math.PI, { y });
    a.animT = 11 + (x + y) * 0.9 - ((((a.ai.person.appearanceSeed % 1000) / 37) * 2) % 11) + 3;
  }
  person('deskStaff', 9.5, 15.54, 0);
  person('desk', 9.6, 17.4, Math.PI);
  person('barista', 4, 12.5, 0);
  person('phone', 5.6, 14.9, Math.PI);
  person('eat', 1, 15.85 - 0.7, 0);
  person('sit', 1.0 + 1.85, 16, -Math.PI / 2);
  person('eat', 0.15, 10, Math.PI / 2);
  person('sit', 1.85, 10, -Math.PI / 2);
  person('talk', 13.2, 11.4, 0.84, { speed: 0.8 });
  const view = new GameView();
  await view.init(canvas, sim, 'auto', q.has('high') ? 'high' : 'medium');
  const camera = view.cam;
  // Optional still-study angles use the regular orbit controls after load.
  const angles: Record<string, number[]> = {
    hall: [13.5, 4.0, 13.4, 36.5, 1.2, 2.32],
    iso: [13.5, 4.0, 13.4, 36.5, 1.2, 2.32],
    pads: [15.2, 0.6, 16.4, 11, 1.02, 2.5],
    climber: [10.45, 0.9, 10.4, 7.5, 1.18, 2.3],
    training: [3.15, 2.42, 2.6, 20.34, 1.265, 2.04],
    ropes: [16.4, 3.75, 12.54, 26, 1.41, 2.64],
    boulder: [10, 2.3, 2.4, 20, 1.36, 1.9],
  };
  const [x, y, z, distance, beta, alpha] = angles[q.get('shot') ?? 'hall'] ?? angles.hall;
  camera.alpha = alpha;
  camera.beta = beta;
  camera.radius = distance / DOLLY;
  camera.target.set(x, 0, z);
  camera.cam.alpha = alpha;
  camera.cam.beta = beta;
  camera.cam.radius = distance;
  camera.cam.target.set(x, y, z);
  camera.focusHeight = y;
  if (distance < 40) camera.closeHeight = y;
  sim.speed = +(q.get('speed') ?? 1);
  Object.assign(window, { __view: view, __sim: sim, __ready: true });
  view.engine.runRenderLoop(() => {
    const dt = Math.min(0.05, view.engine.getDeltaTime() / 1000);
    for (const a of sim.agents) a.animT += dt * sim.speed;
    view.frame(dt);
  });
}
