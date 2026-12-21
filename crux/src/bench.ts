// Visual benchmark scene for characters and climbing (open with ?bench).
import { MeshBuilder, Vector3 } from '@babylonjs/core';
import { createEngine } from './engine/engine';
import { setupScene } from './engine/sceneSetup';
import { CameraController, DOLLY } from './engine/camera';
import { createMaterials } from './engine/materials';
import { WallRenderer } from './world/wallRenderer';
import { CharacterView } from './character/characterView';
import { generateAppearance } from './character/appearance';
import type { ClimbWall } from './sim/types';
import type { Agent, AnimKind } from './sim/agentTypes';
import { setRoute, emptyStats, type Route } from './climbing/routes';
import { WALL_BY_ID, HOLD_SETS } from './content/walls';
import { wallFrame } from './climbing/wallFrame';
import { RNG } from './util/math';

export async function runBench(canvas: HTMLCanvasElement) {
  const { engine } = await createEngine(canvas, 'auto');
  const rig = setupScene(engine);
  const scene = rig.scene;
  const cam = new CameraController(scene, canvas);
  const q = new URLSearchParams(location.search);
  cam.target.set(+(q.get('tx') ?? 8), +(q.get('ty') ?? 0), +(q.get('tz') ?? 6));
  cam.radius = +(q.get('r') ?? 11); cam.beta = +(q.get('b') ?? 1.2); cam.alpha = +(q.get('a') ?? 1.65);
  rig.setQuality(q.has('high')?'high':'medium', cam.cam);
  if (q.has('ty')) {
    cam.target.y=0;
    cam.closeHeight=cam.focusHeight=+q.get('ty')!;
  }
  cam.cam.target.set(cam.target.x,cam.closeHeight,cam.target.z);
  cam.cam.radius=cam.radius*DOLLY;
  cam.cam.alpha=cam.alpha;cam.cam.beta=cam.beta;
  rig.frameShadows(13,3,31);
  const mats = createMaterials(scene);
  const floor = MeshBuilder.CreateGround('floor', { width: 30, height: 30 }, scene);
  floor.position.set(10, 0, 10);
  floor.setVerticesData('uv',Array.from(floor.getVerticesData('uv')!,x=>x*15));
  floor.material = mats.floor('concrete');
  floor.receiveShadows = true;
  const rng = new RNG(5);
  const walls: ClimbWall[] = [];
  const mkWall = (id: number, type: string, x: number, z: number, rot: number, width: number, color: string) => {
    const def = WALL_BY_ID[type];
    const w: ClimbWall = { id, type, x, z, rot, width, color, condition: 1, safety: 1, routes: [], builtDay: 0, usesToday: 0, lastInspectDay: 0 };
    const f = wallFrame(w);
    const lanes = Math.floor(width / def.laneWidth);
    for (let i = 0; i < lanes; i++) {
      const lane: [number, number] = [i * def.laneWidth, (i + 1) * def.laneWidth];
      const grade = rng.range(def.gradeRange[0], Math.min(def.gradeRange[1], 8));
      const res = setRoute({ wall: def, shape: f.shape, lane, grade, setterSkill: 0.7, shapes: HOLD_SETS[2].shapes, holdQuality: 0.1, rng, color: (id * 3 + i) % 11 });
      const r: Route = { id: id * 100 + i, wallId: id, name: 'r', lane, grade, color: (id * 3 + i) % 11, setterId: null, setterName: '', setDay: 0, quality: res.quality, holdSet: 'macro', styles: res.styles, holds: res.holds, beta: res.beta, startContacts: res.startContacts, quickdraws: res.quickdraws, stats: emptyStats(), wear: 0, discipline: def.discipline };
      w.routes.push(r);
    }
    walls.push(w);
  };
  mkWall(1, 'b_vertical', 0, 0, 0, 6, '#8b9096');
  mkWall(2, 'b_overhang', 6, 0, 0, 6, '#2f6f73');
  mkWall(3, 'b_slab', 12, 0, 0, 5, '#e4e2dc');
  mkWall(4, 'b_roof', 17, 0, 0, 4, '#3b3f46');
  if(q.has('auto')) mkWall(5, 'r_auto', 21, 0, 0, 7, '#c8a57a');
  const wr = new WallRenderer(scene, mats, rig.shadow);
  wr.sync(walls);
  const agents: Agent[] = [];
  const views: CharacterView[] = [];
  const mkAgent = (id: number, anim: AnimKind, x: number, z: number, yaw: number, extra: Partial<Agent> = {}) => {
    const a: Agent = { id, kind: 'customer', personId: id, staffId: -1, x, z, y: 0, yaw, vx: 0, vz: 0, speed: 0, maxSpeed: 1.3, path: [], pathIdx: 0, anim, animVar: id, animT: 0, seatH: 0.45, look: null, climb: null, carry: 'none', shoes: 'climb', harness: false, chalk: true, talking: -1, bubble: null, bubbleT: 0, visible: true, ai: {}, ...extra };
    agents.push(a);
    const ap = generateAppearance(id * 31 + 7, q.get('female') ? { female: q.get('female') === '1' } : {});
    const v = new CharacterView(scene, ap, id, rig.shadow);
    v.ability = 0.6;
    views.push(v);
    return a;
  };
  let id = 1;
  const climbers: Agent[] = [];
  if (q.get('solo')) {
    const n = +(q.get('n') ?? 1);
    for (let i = 0; i < n; i++) mkAgent(100 + i + +(q.get('seed') ?? 0), q.get('solo') as AnimKind, 3 + i * 0.8, 8, +(q.get('yaw') ?? 0), { shoes: 'street', chalk: true, animVar: +(q.get('v') ?? 0) });
  }
  for (const w of q.get('solo') ? [] : walls) {
    for (const r of w.routes.slice(0, 2)) {
      const a = mkAgent(id++, 'climb', 0, 0, 0);
      a.climb = { wallId: w.id, routeId: r.id, step: Math.floor(rng.range(0, r.beta.length * 0.6)), phase: 'move', t: 0, dur: 1.2, failAt: -1, attempt: 0, effort: 0.3, belayerId: -1, roped: false, auto: false, lowerS: 0 };
      climbers.push(a);
    }
  }
  if (!q.get('solo')) {
  mkAgent(id++, 'walk', 4, 7, Math.PI / 2, { speed: 1.25, shoes: 'street', chalk: false });
  mkAgent(id++, 'matsit', 3, 3.5, Math.PI, { y: 0.28 });
  mkAgent(id++, 'matsit', 8.5, 4.2, Math.PI + 0.4, { y: 0.28, animVar: 1 });
  mkAgent(id++, 'talk', 10, 7.5, -Math.PI / 2);
  mkAgent(id++, 'stretch', 14, 7, Math.PI, { animVar: 1 });
  mkAgent(id++, 'phone', 12, 8.5, Math.PI);
  }
  const walker = agents.find((a) => a.anim === 'walk') ?? agents[0];
  let time = 0;
  const world = { agent: (_: number) => undefined, wall: (i: number) => walls.find((w) => w.id === i), time: 0 };
  const speed = +(q.get('speed') ?? 1);
  engine.runRenderLoop(() => {
    const dt = Math.min(0.05, engine.getDeltaTime() / 1000) * speed;
    time += dt; world.time = time;
    for (const a of climbers) {
      const c = a.climb!;
      c.t += dt;
      const r = walls.find((w) => w.id === c.wallId)!.routes.find((r) => r.id === c.routeId)!;
      if (c.phase === 'move' && c.t >= c.dur) { c.step++; c.t = 0; c.phase = 'pause'; c.dur = 0.4 + Math.random() * 0.6; if (c.step >= r.beta.length) { c.phase = 'top'; c.dur = 1.5; } }
      else if (c.phase === 'pause' && c.t >= c.dur) { c.phase = 'move'; c.t = 0; c.dur = r.beta[c.step]?.dyn ? 0.8 : 1.1; }
      else if (c.phase === 'top' && c.t >= c.dur) { c.phase = 'jump'; c.t = 0; c.dur = 2; }
      else if (c.phase === 'jump' && c.t >= c.dur) { c.phase = 'mount'; c.step = 0; c.t = 0; c.dur = 1; }
      else if (c.phase === 'mount' && c.t >= c.dur) { c.phase = 'move'; c.t = 0; c.dur = 1.1; }
    }
    if (walker?.anim === 'walk' && !q.get('solo')) { walker.x = 6 + Math.cos(time * 0.25) * 4; walker.z = 8 + Math.sin(time * 0.25) * 1.5;
    walker.yaw = Math.atan2(-Math.sin(time * 0.25) * 4, Math.cos(time * 0.25) * 1.5);
    }
    const tk = agents.find((a) => a.anim === 'talk'); if (tk) tk.look = { x: 12, y: 1.6, z: 8.5 };
    for (let i = 0; i < agents.length; i++) { agents[i].animT += dt; views[i].update(dt, agents[i], world, 0); }
    cam.update(dt);
    scene.render();
  });
  (window as any).__ready = true; (window as any).__scene = scene;
  (window as any).__view = {engine,rig,cam,views,walls:wr};
  (window as any).__sim = {agents, st: {walls}};
  void Vector3;
}
