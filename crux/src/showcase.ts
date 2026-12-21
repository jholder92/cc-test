// Deterministic render fixture for ?view=showcase. Use actual route setting,
// the live GameView and its animation/rope code. Never read or write a save.
import { newGame, newObject, newWall } from './sim/create';
import { setLane, wallLanes } from './sim/setting';
import { Sim } from './sim/sim';
import { GameView } from './game/view';
import type { Agent, AnimKind } from './sim/agentTypes';
import { RNG } from './util/math';
import { DOLLY } from './engine/camera';

export async function showcase(canvas: HTMLCanvasElement, q: URLSearchParams) {
  const { st } = newGame('local', { seed: 33 });
  const rng = new RNG(515);
  Object.assign(st.lot, { w: 20, h: 20, plotSize: 4, owned: Array(25).fill(true), entrance: { x: 8, z: 19, side: 2 } });
  st.partitions = [];
  st.zones = Array(400).fill('none');
  st.walls = [];
  st.objects = [];
  st.minute = 0;
  const wall = (type: string, x: number, z: number, rot: number, width: number, colors: number[]) => {
    const w = newWall(st, type, x, z, rot, width, '#c8a57a');
    st.walls.push(w);
    st.holdSet = type.startsWith('b_') ? 'macro' : 'basic';
    wallLanes(w).forEach((_, i) => setLane(st, w, i, null, rng, { grade: 2 + i, color: colors[i % colors.length] }));
    return w;
  };
  const auto = wall('r_auto', 16, 13, 1, 7, [1, 2, 6]);
  const ropes = wall('r_vertical', 16, 6, 1, 7, [4, 5, 0]);
  const cave = wall('b_overhang', 9, 0, 0, 7, [6, 4, 2, 3]);
  const slab = wall('b_slab', 4, 0, 0, 5, [5, 6, 1]);
  const ar = wall('b_arete', 16, 0, 1, 6, [2, 3, 5]);
  const object = (type: string, x: number, z: number, r = 0) => st.objects.push(newObject(st, type, x, z, r));
  for (const x of [0, 2]) object('fingerboard', x, 1);
  object('pullup', 0, 4);
  object('weights', 0, 7);
  object('desk', 9, 16);
  object('shoe_rack', 12, 15);
  object('shoe_rack', 14, 15);
  object('rope_store', 12, 13);
  object('shop_shelf', 6, 18);
  object('plant', 5, 18);
  object('plant', 18, 19);
  object('cafe_counter', 5, 12);
  object('table', 1, 11);
  object('table', 1, 15);
  object('plant', 0, 14);
  object('bench', 10, 9, 2);
  object('plant', 4, 1);
  object('plant', 4, 12);
  object('plant', 3, 17);
  for (let z = 0; z < 10; z++) for (let x = 0; x < 4; x++) st.zones[z * 20 + x] = 'social';
  const sim = new Sim(st);
  st.minute = 900;
  const person = (anim: AnimKind, x: number, z: number, yaw: number, extra: Partial<Agent> = {}) => {
    const id = sim.agents.length + 1;
    const a: Agent = {
      id,
      kind: 'customer',
      personId: id,
      staffId: -1,
      x,
      y: 0,
      z,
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
  climb(auto, 1, 0.42);
  for (const i of [0, 2]) {
    const a = person('belay', 16.6, 11.76 - 2.32 * i, Math.PI / 2, { harness: true, y: 0.03 });
    climb(ropes, i, i ? 0.61 : 0.31, a.id);
  }
  climb(cave, 1, 0.48);
  climb(cave, 3, 0.27);
  climb(slab, 2, 0.14);
  climb(ar, 1, 0.42);
  person('harness', 17.85, 18.4, 1.74, { harness: true, y: 0.03 });
  person('talk', 16.5, 17.8, 1.35, { y: 0.03 });
  person('matsit', 11.3, 5.3, 0.35, { y: 0.28 });
  person('matsit', 10.1, 5.3, -0.45, { y: 0.28 });
  person('stretch', 7.4, 4, -0.6, { y: 0.28 });
  person('inspect', 8.75, 6.1, 2.5);
  person('spectate', 13.2, 7.2, 2.88);
  person('drink', 12.1, 8.1, -1.43);
  person('talk', 10.9, 8, 1.59);
  for (const [x, y] of [
    [1, 0.04],
    [3, 2.64],
    [1, 2.64],
  ]) {
    const a = person('hang', x, 2, Math.PI, { y });
    a.animT = 11 + (y < 1 ? 4.8 : x === 1 ? 1.15 : 2.4) - ((((a.ai.person.appearanceSeed % 1000) / 37) * 2) % 11);
  }
  person('deskStaff', 10.5, 16.54, 0);
  person('desk', 10.5, 18.4, Math.PI);
  person('barista', 7, 12.57, 0);
  person('phone', 8, 14.7, Math.PI);
  for (const z of [12, 16]) {
    person('eat', 2, z - 0.82, 0);
    person('sit', 2, z + 0.82, Math.PI);
  }
  person('talk', 14, 11.87, 0.84, { speed: 0.8 });
  person('talk', 15.1, 12.35, -1.8);
  person('phone', 5.12, 7.5, -2.4);
  person('sit', 10.46, 9.46, Math.PI);
  person('spectate', 10.44, 11.45, 2.2);
  const view = new GameView();
  await view.init(canvas, sim, 'auto', q.has('high') ? 'high' : 'medium');
  const camera = view.cam;
  // Optional still-study angles use the regular orbit controls after load.
  const angles: Record<string, number[]> = {
    hall: [10, 4.9, 10, 60.84, 1.29, 2.34],
    iso: [10.2, 2.2, 10.4, 74, 0.82, 2.2],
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
