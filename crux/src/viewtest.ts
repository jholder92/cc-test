// Developer harness: ?view=<scenario>&t=<minute>&a=&b=&r=&tx=&tz=
import { newGame } from './sim/create';
import { Sim } from './sim/sim';
import { GameView } from './game/view';

export async function runViewTest(canvas: HTMLCanvasElement, q: URLSearchParams) {
  if(q.get('view')==='showcase') return (await import('./showcase')).showcase(canvas,q);
  const { st } = newGame(q.get('view') || 'local', { seed: 3 });
  const sim = new Sim(st);
  const until = +(q.get('t') ?? 600);
  while (st.minute < until && st.day === 0) sim.update(0.1);
  const view = new GameView();
  await view.init(canvas, sim, q.has('webgpu') ? 'auto' : 'webgl', (q.get('q') as any) ?? 'medium');
  if (q.get('a')) view.cam.alpha = +q.get('a')!;
  if (q.get('b')) view.cam.beta = +q.get('b')!;
  if (q.get('r')) view.cam.radius = +q.get('r')!;
  if (q.get('tx')) view.cam.target.set(+q.get('tx')!, 0, +q.get('tz')!);
  if (q.get('zones')) view.overlayMode = 'zones';
  const speed = +(q.get('speed') ?? 1);
  sim.speed = speed;
  (window as any).__sim = sim; (window as any).__view = view;
  if (q.has('manual')) {
    // step by hand from the console: __step(frames, dt)
    (window as any).__step = (n: number, dt = 1 / 30, run = true) => { for (let i = 0; i < n; i++) { if (run) sim.update(dt); else for (const a of sim.agents) a.animT += dt; view.dry = i < n - 1; view.frame(dt); } };
    (window as any).__ready = true;
    return;
  }
  let last = performance.now();
  view.engine.runRenderLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    sim.update(dt);
    view.frame(dt);
  });
  (window as any).__ready = true;
}
