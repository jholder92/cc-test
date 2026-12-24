// Watch the T. rex's feet and tail, frame by frame, all the way through an attack: no foot is ever left out in
// front or hauled along behind, it never has both off the floor at a walk for long, and the tail never flickers.
//   npx tsx scripts/rexwalk.ts [level] [frames a second] [speed]
import { newGame } from '../src/sim/create';
import { Sim } from '../src/sim/sim';
import { sendRex } from '../src/sim/rex';
import { RexRig } from '../src/character/rexRig';
import { BONE } from '../src/character/rexShape';
import { choose } from '../src/sim/crisis';

const [, , id = 'arch', fps = '60', speed = '1'] = process.argv, dt = 1 / +fps, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const s = new Sim(newGame(id, { seed: 5 } as never).st); while (s.st.minute < 800) { s.step(1 / 15); s.st.dilemmas.length = 0; } s.paused = false; s.speed = +speed as never; sendRex(s);
const rig = new RexRig(), n = { frames: 0, ahead: 0, far: 0, air: 0, flips: 0 }; /** more than this one way and then the other is a twitch; the swing of its stride covers more ground in a longer frame */
const most = 0.03 * Math.max(1, dt * +speed * 20) ** 2; let was: number[] = [], turn: number[] = [], jump = 0;
while (s.rex && !s.rex.down && n.frames < 60000) {
  s.update(dt); s.st.dilemmas.length = 0; if (s.crisis && s.time - s.crisis.since > 60) choose(s, 0); const r = s.rex; if (!r || r.down) break; rig.update(Math.min(dt * +speed, 0.2), r, (x, z) => s.nav.heightAt(x, z)); n.frames++;
  const S = Math.sin(r.yaw), C = Math.cos(r.yaw), f = rig.feet.map((q) => (q.x - r.x) * S + (q.z - r.z) * C);
  if (Math.min(...f) > 0.55 || Math.max(...f) < -0.55) n.ahead++; if (Math.max(...f) > 1.4 || Math.min(...f) < -1.4) n.far++; if (rig.feet.every((q) => q.up) && r.speed < 3) n.air++;
  const tail = [1, 2, 3, 4, 5].map((k) => { const p = rig.pos[BONE['tail' + k]], q = rig.pos[BONE['tail' + (k + 1)]]; return Math.atan2(q.x - p.x, q.z - p.z); }), d = was.length ? tail.map((v, i) => wrap(v - was[i])) : [];
  d.forEach((v, i) => { jump = Math.max(jump, Math.abs(v)); if (turn.length && Math.abs(v) > most && Math.abs(turn[i]) > most && v * turn[i] < 0) n.flips++; }); turn = d; was = tail;
}
const ok = n.ahead < n.frames * 0.03 && n.far < n.frames * 0.01 && n.air < n.frames * 0.04 && n.flips < n.frames * 0.012 && jump < 6 * dt * +speed + 0.05;
console.log(`${ok ? 'fine' : 'LOOK'} ${id} ${fps}fps x${speed}: ${n.frames} frames, both feet on one side ${n.ahead}, too far ${n.far}, both in the air ${n.air}, tail flickers ${n.flips}, biggest tail jump ${jump.toFixed(2)}`); if (!ok) process.exitCode = 1;
