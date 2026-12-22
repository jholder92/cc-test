// Climbs a spread of problems with the real climbing pose and checks what the hands and feet do.
// npx tsx scripts/moves.ts [problems per wall] [detail]
import { WALL_TYPES, HOLD_SETS } from '../src/content/walls';
import { setRoute, contactsAt, type Route } from '../src/climbing/routes';
import { wallFrame, wallDirToWorld } from '../src/climbing/wallFrame';
import { ClimbAnimator, buildClimbGeom } from '../src/character/climbPose';
import { computeJoints, B } from '../src/character/skeletonDef';
import { Rig } from '../src/character/rig';
import { RNG, V3 } from '../src/util/math';
const N = +(process.argv[2] ?? 12), detail = process.argv[3];
const tot: Record<string, number> = {}, KEYS = ['footOff', 'handOff', 'handsCrossed', 'reachAcross', 'feetCrossed', 'handsStacked', 'jump'];
console.log('wall'.padEnd(16), 'poses', KEYS.join('  '), '  (% of still poses, limb by limb)');
let bad = 0;
for (const def of WALL_TYPES) {
  if (def.style === 'rungs') continue;
  const c: Record<string, number> = {}; let poses = 0, feet = 0, steps = 0;
  for (let i = 0; i < N; i++) {
    const rng = new RNG(i * 97 + def.id.length * 13 + 5), width = def.defW, wall = { id: 5000 + i, type: def.id, x: 0, z: 0, rot: 0, width, color: '#fff', routes: [], condition: 1 } as any, f = wallFrame(wall);
    const grade = def.gradeRange[0] + ((i + 0.5) / N) * (def.gradeRange[1] - def.gradeRange[0]), half = Math.min(1.1, width / 2);
    const lane: [number, number] = [width / 2 - half, width / 2 + half];
    const q = setRoute({ wall: def, shape: f.shape, lane, grade, setterSkill: 0.7, shapes: HOLD_SETS[i % 3].shapes, holdQuality: 0.1, rng, color: 1, seed: wall.id });
    const r = { id: i, lane, grade, color: 1, ...q } as unknown as Route, g = buildClimbGeom(f, r), kid = def.discipline === 'kids' as any || /kid/.test(def.id);
    const height = kid ? 1.3 : 1.56 + (i % 5) * 0.075;
    const rig = new Rig(computeJoints({ height, female: i % 2 > 0, build: 0.4, muscle: 0.5, shoulder: 1, hip: 1, ape: 0.98 + (i % 3) * 0.03, legRatio: 1, headScale: kid ? 1.1 : 1, age: 30 })), an = new ClimbAnimator(), s = rig.layout.scaleY;
    const sess: any = { wallId: 1, routeId: i, step: 0, phase: 'pause', t: 0, dur: 0.5, failAt: -1, attempt: 0, effort: 0.2, belayerId: -1, roped: false, auto: false, lowerS: 1, clips: 0 };
    const world = (b: number) => { const p = rig.wp[b], cy = Math.cos(g.yaw), sy = Math.sin(g.yaw); return new V3(p.x * cy + p.z * sy + g.root.x, p.y + g.root.y, -p.x * sy + p.z * cy + g.root.z); };
    const U = wallDirToWorld(f, new V3(1, 0, 0)); let time = 0; const last = [new V3(), new V3(), new V3(), new V3()]; let on = false;
    // is +u to the climber's right?
    const R = V3.cross(new V3(0, 1, 0), wallDirToWorld(f, new V3(0, 0, -1))).dot(U) > 0 ? 1 : -1;
    const run = (phase: string, dur: number) => { sess.phase = phase; sess.dur = dur; for (sess.t = 0; sess.t < dur - 1e-6;) { sess.t += 0.04; time += 0.04; rig.dt = 0.04; rig.reset(); an.pose(rig, sess, g, time, i, 0.5, 0.04);
      [B.handL, B.handR, B.footL, B.footR].forEach((b, k) => { const p = world(b); if (on && p.distTo(last[k]) > 0.3 * (phase === 'move' ? 1 : 0.5)) c.jump = (c.jump ?? 0) + 1; last[k].copy(p); }); on = true; } };
    run('pause', 0.8);
    for (;;) {
      const k = contactsAt(r, sess.step); poses++;
      const H = [world(B.handL), world(B.handR)], F = [world(B.footL), world(B.footR)], pel = world(B.pelvis);
      const note = (key: string, v = 1) => { c[key] = (c[key] ?? 0) + v; if (detail === def.id) console.log('  ', i, 'step', sess.step, key, k.map((h) => (h < 0 ? '-' : `${q.holds[h].u.toFixed(2)},${q.holds[h].s.toFixed(2)}`)).join('  ')); };
      for (const l of [0, 1]) {
        if (k[l] >= 0 && H[l].distTo((an as any).P?.[l] ?? an.handW[l]) > 0.05) note('handOff', 0.5);
        const ft = an.footTarget(g, Math.max(0, k[2 + l]), new V3(), s);
        if (k[2 + l] < 0 || F[l].distTo(ft) > 0.06) note('footOff', 0.5);
        if (V3.sub(H[l], pel, new V3()).dot(U) * R * (l ? 1 : -1) < -0.16) note('reachAcross', 0.5);
      }
      const hx = V3.sub(H[1], H[0], new V3()).dot(U) * R; if (hx < -0.03) note('handsCrossed');
      if (V3.sub(F[1], F[0], new V3()).dot(U) * R < -0.03) note('feetCrossed');
      if (H[0].distTo(H[1]) < 0.095 * s && def.style !== 'crack') note('handsStacked');
      if (sess.step >= r.beta.length) break;
      run('move', r.beta[sess.step].dyn ? 0.8 : 1.1); sess.step++; run('pause', 0.45);
    }
    steps += r.beta.length; feet += r.beta.filter((b) => b.limb > 1).length;
  }
  for (const k of KEYS) tot[k] = (tot[k] ?? 0) + (c[k] ?? 0) / poses;
  console.log(def.id.padEnd(16), String(poses).padStart(5), KEYS.map((k) => ((100 * (c[k] ?? 0)) / poses).toFixed(k === 'jump' ? 1 : 0).padStart(k.length)).join('  '), '  steps', (steps / N).toFixed(1), 'feet', (feet / N).toFixed(1));
}
const n = WALL_TYPES.length - 1; console.log('average'.padEnd(22), KEYS.map((k) => { const v = (100 * tot[k]) / n; if (v > 3) bad++; return v.toFixed(1).padStart(k.length); }).join('  ')); console.log(bad ? 'needs work' : 'all fine');
