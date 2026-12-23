// Headless balance check: a scripted "player" runs each scenario on the full
// simulation (every customer is a simulated agent) and records the day each
// scenario objective is reached. Run with:
//   npx tsx scripts/balance.ts [scenario] [strategy] [seed] [days]
import { newGame, applicants } from '../src/sim/create';
import { Sim } from '../src/sim/sim';
import * as A from '../src/sim/actions';
import { acceptContract, metric, activeMembers } from '../src/sim/progress';
import { tooTall, canPlaceWall, canPlaceObject, isOwned, wallWorldRect, objWorldRect, buildOccupancy, plotsW } from '../src/sim/layout';
import { WALL_BY_ID } from '../src/content/walls';
import { OBJ_BY_ID } from '../src/content/objects';
import { COURSES } from '../src/content/growth';
import { bookInspection, buyImprovement, candidates, courseBlock, courseCost, gradeChecks, growReady, improvementBlock, nextGrade, nextRoof, raiseRoof, sendOnCourse } from '../src/sim/growth';
import { IMP_BY_ID } from '../src/content/growth';
import { CONTRACT_BY_ID } from '../src/content/progression';
import { localToWorldXZ } from '../src/climbing/wallGeometry';
import { wallFootprint } from '../src/climbing/wallFrame';
import { dailyCosts } from '../src/sim/daily';
import { gymCapacity } from '../src/sim/behaviours';
import type { StaffRole, ZoneType, GameState } from '../src/sim/types';

interface Strategy {
  name: string;
  reserve: number;            // cash kept back before spending on growth
  marketing: number;          // daily marketing budget once income allows
  priceMul: number;           // multiplier on default prices
  loan: boolean;              // borrow early to build faster
  wallsPerPlot: number;       // how densely to fill the floor with walls
}
const STRATS: Record<string, Strategy> = {
  balanced: { name: 'balanced', reserve: 12000, marketing: 120, priceMul: 1, loan: false, wallsPerPlot: 0.9 },
  frugal: { name: 'frugal', reserve: 25000, marketing: 40, priceMul: 1.05, loan: false, wallsPerPlot: 0.7 },
  goals: { name: 'goals', reserve: 5000, marketing: 120, priceMul: 1, loan: false, wallsPerPlot: 0.9 }, // plays to the objectives, like most people do
  aggressive: { name: 'aggressive', reserve: 5000, marketing: 250, priceMul: 0.92, loan: true, wallsPerPlot: 1.1 },
};

// improvements and courses the bot pays for, in order
const IMP_PLAN = ['r_membership', 'r_marketing', 'r_social', 'r_settools', 'r_brand', 'r_padding', 'r_hr'];
const COURSE_PLAN = ['c_rope', 'c_lead', 'c_adaptive', 'c_coach', 'c_grade', 'c_youth'];
// wall types to cycle through when building, per scenario
const WALL_PLAN: Record<string, string[]> = {
  arch: ['b_slab', 'b_vertical', 'b_overhang', 'b_steep', 'b_arete'],
  hackney: ['l_feature', 'b_overhang', 'r_feature', 'b_steep', 'b_slab', 't_board'],
  local: ['b_vertical', 'b_slab', 'b_overhang', 'r_vertical', 'k_kids', 'r_auto', 'b_arete', 'b_steep', 'r_slab', 'b_dihedral'],
  urban: ['b_overhang', 'b_slab', 'b_vertical', 'b_arete', 'b_steep', 'b_dihedral', 'b_roof', 'l_lead', 'r_auto', 'k_kids', 't_spray'],
  mega: ['b_vertical', 'b_slab', 'r_vertical', 'b_overhang', 'k_kids', 'r_slab', 'b_arete', 'l_lead', 'b_steep', 'r_auto', 'b_dihedral', 't_spray', 'r_vertical', 'b_roof', 'l_lead', 't_campus'],
  comp: ['b_steep', 'b_overhang', 'b_comp', 'b_roof', 'l_lead', 't_board', 'l_comp', 'b_arete', 'b_dihedral', 't_campus'],
  community: ['b_slab', 'b_vertical', 'k_kids', 'b_vertical', 'r_slab', 'b_overhang', 'k_kids'],
  sandbox: ['b_vertical', 'b_slab', 'b_overhang', 'r_vertical'],
};

const scen = process.argv[2] ?? 'local';
const strat = STRATS[process.argv[3] ?? 'balanced'];
const seed = +(process.argv[4] ?? 1);
const DAYS = +(process.argv[5] ?? 336);
const quiet = !!process.env.QUIET;

const { st } = newGame(scen, { seed, sandbox: process.env.SANDBOX ? { infiniteMoney: true, allUnlocked: true, difficulty: 1 } : undefined });
const sim = new Sim(st);
let quits = 0; const origNotify = sim.notify.bind(sim); (sim as any).notify = (k: any, t: string, ...r: any[]) => { if (/ quit$/.test(t)) quits++; return (origNotify as any)(k, t, ...r); };
for (const k of Object.keys(st.prices) as (keyof GameState['prices'])[]) st.prices[k] = Math.round(st.prices[k] * strat.priceMul);

let peakToday = 0, peakWeek: number[] = [], minMoney = st.money, failedBuild = 0, contractsDone: Record<string, number> = {};
const log = (s: string) => { if (!quiet) console.log(`d${st.day} ${s}`); };

// ---------------------------------------------------------------- placement helpers
const W = st.lot.w, H = st.lot.h;
function backScore(x: number, z: number, rot: number, w: number, d: number, occ: Int32Array) {
  // how much of the object's back edge sits against the outer wall or another fixture
  let s = 0;
  for (let i = 0; i < w; i++) {
    const p = localToWorldXZ({ x, z, rot, w, d }, i + 0.5, -0.5);
    const cx = Math.floor(p.x), cz = Math.floor(p.z);
    if (!isOwned(st, cx, cz)) s += 1; else if (occ[cz * W + cx]) s += 0.5;
  }
  return s / w;
}
function entDist(x: number, z: number) { const e = st.lot.entrance; return Math.hypot(x - e.x, z - e.z); }
function findWallSpot(type: string, width: number) {
  const fp = wallFootprint(type, width);
  const occ = buildOccupancy(st);
  let best: { x: number; z: number; rot: number; s: number } | null = null;
  for (let rot = 0; rot < 4; rot++) for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    if (!isOwned(st, x, z) || occ[z * W + x]) continue;
    const s0 = backScore(x, z, rot, width, fp.d, occ);
    if (s0 < 0.99 || (best && s0 < best.s - 0.5)) continue;
    if (!canPlaceWall(st, type, x, z, rot, width).ok) continue;
    // keep the zoned service areas and a corridor from the door free
    const r = wallWorldRect({ x, z, rot, type, width });
    let zoned = 0;
    for (let zz = r.z0; zz < r.z1; zz++) for (let xx = r.x0; xx < r.x1; xx++) if (st.zones[zz * W + xx] !== 'none') zoned++;
    if (zoned) continue;
    const s = s0 * 10 - entDist((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2) * 0.01;
    if (!best || s > best.s) best = { x, z, rot, s };
  }
  return best;
}
function findObjSpot(type: string, near?: { x: number; z: number }, zone?: ZoneType[]) {
  const def = OBJ_BY_ID[type];
  const occ = buildOccupancy(st);
  let best: { x: number; z: number; rot: number; s: number } | null = null;
  for (let rot = 0; rot < 4; rot++) for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    if (!isOwned(st, x, z) || occ[z * W + x]) continue;
    if (zone && !zone.includes(st.zones[z * W + x])) continue;
    if (!canPlaceObject(st, type, x, z, rot).ok) continue;
    const r = objWorldRect({ x, z, rot }, def);
    if (!zone && !def.zone) { // don't litter service zones with generic objects
      let zoned = 0;
      for (let zz = r.z0; zz < r.z1; zz++) for (let xx = r.x0; xx < r.x1; xx++) if (st.zones[zz * W + xx] !== 'none' && st.zones[zz * W + xx] !== 'lobby') zoned++;
      if (zoned) continue;
    }
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    const s = backScore(x, z, rot, def.w, def.d, occ) * 4 - (near ? Math.hypot(cx - near.x, cz - near.z) * 0.15 : 0);
    if (!best || s > best.s) best = { x, z, rot, s };
  }
  return best;
}
/** Find a free, unzoned rectangle against the outer wall and paint it as a zone. */
function makeZone(zone: ZoneType, w: number, d: number) {
  const occ = buildOccupancy(st);
  let best: { x: number; z: number; w: number; d: number; s: number } | null = null;
  for (const [ww, dd] of [[w, d], [d, w]]) for (let z = 0; z + dd <= H; z++) for (let x = 0; x + ww <= W; x++) {
    let ok = true;
    for (let zz = z; zz < z + dd && ok; zz++) for (let xx = x; xx < x + ww && ok; xx++) if (!isOwned(st, xx, zz) || occ[zz * W + xx] || st.zones[zz * W + xx] !== 'none') ok = false;
    if (!ok) continue;
    // must touch the outer wall on at least one full side
    let edge = 0;
    for (let xx = x; xx < x + ww; xx++) { if (!isOwned(st, xx, z - 1)) edge++; if (!isOwned(st, xx, z + dd)) edge++; }
    for (let zz = z; zz < z + dd; zz++) { if (!isOwned(st, x - 1, zz)) edge++; if (!isOwned(st, x + ww, zz)) edge++; }
    if (edge < Math.min(ww, dd)) continue;
    const s = edge - entDist(x + ww / 2, z + dd / 2) * 0.05;
    if (!best || s > best.s) best = { x, z, w: ww, d: dd, s };
  }
  if (!best) return null;
  const r = A.paintZone(sim, zone, best.x, best.z, best.x + best.w - 1, best.z + best.d - 1);
  return r.ok ? best : null;
}
function zoneCells(zone: ZoneType) { let n = 0; for (const z of st.zones) if (z === zone) n++; return n; }
function count(type: string) { return st.objects.filter((o) => o.type === type).length; }
let earmark = 0; // put by for the next goal
function avail() { return st.money - strat.reserve - earmark; }
let savingNow = false;
const OPTIONAL = new Set(['plant', 'mural', 'sofa', 'fingerboard', 'pullup', 'vending', 'stretch_mat', 'table', 'shower', 'softplay', 'shop_shelf', 'shop_counter', 'office_desk', 'hold_rack']);
function place(type: string, zone?: ZoneType[], near?: { x: number; z: number }) {
  const def = OBJ_BY_ID[type];
  if (savingNow && OPTIONAL.has(type) && count(type) > 0) return false;
  if (!A.unlockedObject(sim, type).ok || avail() < def.cost) return false;
  const p = findObjSpot(type, near, zone);
  if (!p) return false;
  const r = A.buildObject(sim, type, p.x, p.z, p.rot);
  if (r.ok) log(`built ${type}`);
  return r.ok;
}
function ensureZoned(zone: ZoneType, w: number, d: number, objs: [string, number][]) {
  if (!zoneCells(zone)) { if (avail() < 4000) return; if (!makeZone(zone, w, d)) return; log(`zoned ${zone}`); }
  for (const [t, n] of objs) while (count(t) < n) if (!place(t, [zone])) break;
}

// ---------------------------------------------------------------- staff
let applSeed = seed * 1000;
function essentialRole(r: StaffRole) { return r === 'reception' || r === 'setter' || r === 'cleaner' || (r === 'maintenance' && st.walls.length >= 3); }
function staffCount(role: StaffRole) { return st.staff.filter((s) => s.role === role).length; }
function hireRole(role: StaffRole) {
  const list = applicants(st, role, 3, applSeed++).sort((a, b) => b.skill - a.skill);
  const s = list[0];
  if ((essentialRole(role) ? st.money : avail()) < s.salary * 3 + 2000) return false;
  const r = A.hire(sim, s);
  if (r.ok) log(`hired ${role}`);
  return r.ok;
}

// ---------------------------------------------------------------- playing to the goals
const ROPED = ['toprope', 'lead', 'autobelay'];
const FOR_DISC: Record<string, string[]> = { boulder: ['b_vertical', 'b_overhang', 'b_slab'], toprope: ['r_vertical'], autobelay: ['r_auto'], lead: ['l_lead'], kids: ['k_kids'], training: ['t_spray', 't_campus'] };
/** no floor left for what the goal needs: the cheapest plot next door, or save for it */
function buyRoom() {
  const price = A.nextPlot(sim); if (price === null) return;
  if (st.money < price + 4000) { earmark = price; return; }
  const pw = plotsW(st), byPrice = st.lot.plotCost.map((c, i) => [c, i]).filter(([, i]) => !st.lot.owned[i] && !st.lot.locked[i]).sort((a, b) => a[0] - b[0]);
  for (const [, i] of byPrice) if (A.buyPlot(sim, i % pw, Math.floor(i / pw)).ok) { log(`bought plot ${i % pw},${Math.floor(i / pw)} (goal)`); lastWallFail = -99; return; }
}
function buildFor(types: string[]) {
  for (const t of types) {
    if (tooTall(st, t)) { const r = nextRoof(st); if (r) { earmark = r.cost; if (st.money > r.cost + 3000 && raiseRoof(sim).ok) { log(`roof ${r.to} (goal)`); lastWallFail = -99; earmark = 0; } return true; } continue; }
    if (!A.unlockedWall(sim, t).ok) {
      const c = COURSES.find((x) => x.gives.includes(WALL_BY_ID[t].unlock ?? '')); if (!c || st.grade < c.grade) continue;
      if (st.staff.some((x) => x.course)) return true;
      if (!staffCount(c.role[0])) hireRole(c.role[0]);
      const pre = c.after ? COURSES.find((x) => x.id === c.after)! : null, go = pre && courseBlock(sim, pre) === null ? pre : c;
      const who = candidates(st, go)[0]; if (!courseBlock(sim, go) && who && st.money > courseCost(sim, go) + 2000 && sendOnCourse(sim, go.id, who.id).ok) log(`course ${go.id} (goal)`);
      return true;
    }
    const d = WALL_BY_ID[t], width = t === 'l_comp' ? d.minW : Math.min(d.maxW, Math.max(d.minW, d.defW)), cost = A.wallCost(t, width);
    if (st.money < cost + 2500) { earmark = cost; return true; }
    const p = findWallSpot(t, width) ?? (d.minW < width ? findWallSpot(t, d.minW) : null);
    if (!p) { buyRoom(); if (earmark) return true; continue; }
    if (A.buildWall(sim, t, p.x, p.z, p.rot, width, '#8b9096').ok) { log(`built wall ${t} (goal)`); return true; }
  }
  return false;
}
function pursue(kind: string, target: number, param?: string) {
  if (metric(st, kind, param) >= target) return;
  if (kind === 'walls_roped') buildFor(['r_vertical', 'r_auto', 'l_lead']);
  else if (kind === 'walls_disc') buildFor(FOR_DISC[param!] ?? []);
  else if (kind === 'disciplines') { const have = new Set(st.walls.map((w) => WALL_BY_ID[w.type].discipline as string)); for (const k of ['boulder', 'toprope', 'autobelay', 'lead', 'training', 'kids']) if (!have.has(k) && buildFor(FOR_DISC[k])) break; }
  else if (kind === 'routes_band') {
    const i = ['beginner', 'novice', 'intermediate', 'advanced', 'elite'].indexOf(param!); st.settingPolicy.gradeMix = [0, 1, 2, 3, 4].map((k) => (k === i ? 3 : param === 'elite' ? 0.7 : 1));
    if (param === 'elite') { const c = COURSES.find((x) => x.id === 'c_grade')!, who = candidates(st, c)[0]; if (!courseBlock(sim, c) && who && st.money > courseCost(sim, c) + 2000) sendOnCourse(sim, 'c_grade', who.id); }
    if (st.setterQueue.length < 1) { const w = st.walls.filter((x) => param !== 'elite' || WALL_BY_ID[x.type].gradeRange[1] >= 13).sort((a, b) => Math.min(...a.routes.map((r) => r.setDay)) - Math.min(...b.routes.map((r) => r.setDay)))[0]; if (w && Math.min(...w.routes.map((r) => r.setDay)) < st.day - 3) A.queueReset(sim, w.id); }
  } else if (kind === 'objects') while (count(param!) < target && place(param!));
  else if (kind === 'staff_role' && !staffCount(param as StaffRole)) hireRole(param as StaffRole);
  else if (kind === 'event' && param === 'bloc_regional') { if (!st.walls.some((w) => w.type === 'b_comp')) buildFor(['b_comp']); }
  else if (kind === 'event' && param === 'lead_national') { if (!st.walls.some((w) => w.type === 'l_comp')) buildFor(['l_comp']); }
}
function goals() {
  earmark = 0;
  for (const o of st.objectives) if (!o.done) { if (o.kind === 'grade') { for (const c of gradeChecks(st)) if (!c.ok) pursue(c.kind, c.target, c.param); } else pursue(o.kind, o.target, o.param); if (earmark) break; }
}

// ---------------------------------------------------------------- daily decisions
let wallIdx = 0, lastWallFail = -99;
function decide() {
  // a player who wants ropes saves for the roof before filling the floor
  const roofGoal = strat.name !== 'goals' && scen === 'local' && !!nextRoof(st);
  if (strat.name === 'goals') goals();
  const occ = Math.max(...peakWeek, 1);
  const members = activeMembers(st);
  const dailyCost = Object.values(dailyCosts(sim)).reduce((a, b) => a + b, 0);
  const recent = st.ledger.slice(-7);
  const income = recent.length ? recent.reduce((s, d) => s + Object.values(d.income).reduce((a, b) => a + b, 0), 0) / recent.length : 0;

  // loans
  if (strat.loan && st.day === 1) A.takeLoan(sim, 20000 + st.reputation * 20000 - 1000);
  if (st.loan > 0 && st.money > strat.reserve * 3 + st.loan) A.repayLoan(sim, st.loan);
  if (st.money < 2000 && st.loan < 20000 + st.reputation * 20000 - 5000) A.takeLoan(sim, 5000);

  // walls: grow while the floor allows and customers are coming
  const plots = st.lot.owned.filter(Boolean).length;
  const wantWalls = Math.ceil(plots * strat.wallsPerPlot * (st.lot.plotSize / 8) ** 2 * 0.9);
  // only the championship left to host: everything goes towards its wall and its fee
  const bigOne = strat.name === 'goals' && st.objectives.every((o) => o.done || o.param === 'lead_national') && st.objectives.some((o) => !o.done);
  if (!roofGoal && !bigOne && st.walls.length < wantWalls && st.day - lastWallFail > 3) {
    const plan = process.env.WALLS ? process.env.WALLS.split(',') : WALL_PLAN[scen] ?? WALL_PLAN.local;
    for (let tries = 0; tries < plan.length; tries++) {
      const t = plan[(wallIdx + tries) % plan.length];
      if (!A.unlockedWall(sim, t).ok) continue;
      if (tooTall(st, t)) continue;
      const def = WALL_BY_ID[t];
      const width = Math.min(def.maxW, Math.max(def.minW, def.defW));
      if (avail() < A.wallCost(t, width) + 1500) break;
      const p = findWallSpot(t, width);
      if (!p) { lastWallFail = st.day; failedBuild++; break; }
      const r = A.buildWall(sim, t, p.x, p.z, p.rot, width, '#8b9096');
      if (r.ok) { log(`built wall ${t} (${st.walls.length})`); wallIdx = (wallIdx + tries + 1) % plan.length; }
      break;
    }
  }
  const saving = savingNow = st.walls.length < wantWalls && st.day - lastWallFail > 3 && st.walls.length < 4 + st.day / 10;
  // basic services: every gym needs these
  if (count('desk') < Math.max(1, staffCount('reception'))) place('desk', ['reception', 'lobby'], st.lot.entrance);
  ensureZoned('toilets', 4, 3, [['toilet', 2 + Math.floor(occ / 40)], ['sink', 1]]);
  ensureZoned('changing', 5, 4, [['bench', 2 + Math.floor(occ / 35)], ['lockers', 1 + Math.floor(occ / 50)]]);
  if (count('fountain') < 1 + Math.floor(occ / 60)) place('fountain');
  if (count('first_aid') < 1) place('first_aid');
  if (count('shoe_rack') < 1) place('shoe_rack', undefined, st.lot.entrance);
  if (count('stretch_mat') < 1 + Math.floor(occ / 40)) place('stretch_mat');
  if (count('sofa') < 1 + Math.floor(occ / 50)) place('sofa');
  if (count('vending') < 1) place('vending');
  if (st.day > 10 && count('plant') < 4) place('plant');
  if (sim.has('r_cafe')) ensureZoned('cafe', 6, 5, [['cafe_counter', 1], ['table', 2 + Math.floor(occ / 40)]]);
  if (sim.has('r_showers') && (scen !== 'arch')) ensureZoned('changing', 5, 4, [['shower', 2]]);
  if (sim.has('r_brand') && count('mural') < 2) place('mural');
  if (sim.has('r_fingerboard') && count('fingerboard') < 2) place('fingerboard');
  if (sim.has('r_strength') && count('pullup') < 1) place('pullup');
  if (sim.has('r_kids') && (scen === 'community' || scen === 'mega')) ensureZoned('kids', 4, 4, [['softplay', 1]]);
  if (sim.has('r_retail') && scen === 'mega') ensureZoned('retail', 4, 3, [['shop_shelf', 1], ['shop_counter', 1]]);
  if (st.staff.length >= 3) ensureZoned('staff', 3, 3, [['staff_table', 1]]);
  if (sim.has('r_ropes') && st.walls.some((w) => ['toprope', 'lead', 'autobelay'].includes(WALL_BY_ID[w.type].discipline)) && count('rope_store') < 1) place('rope_store');
  if (scen === 'comp' && sim.has('r_events')) { if (count('bleacher') < (sim.has('r_complead') ? 4 : 2)) place('bleacher'); }
  if (st.day > 20) ensureZoned('office', 3, 3, [['office_desk', 1]]);
  if (st.day > 14) ensureZoned('storage', 3, 3, [['hold_rack', 1]]);

  // shoe stock: keep ~35% of peak occupancy as pairs
  for (const r of st.objects.filter((o) => o.type === 'shoe_rack')) {
    const want = Math.min(60, Math.ceil(occ * 0.35 / count('shoe_rack')));
    if ((r.stock ?? 10) < want && avail() > 2000) A.buyShoes(sim, r.id, want - (r.stock ?? 10));
  }

  // grow: inspection, courses, improvements, roof
  if (growReady(st) && st.money > (nextGrade(st)?.fee ?? 0) + 4000 && bookInspection(sim).ok) log('inspection booked');
  for (const id of COURSE_PLAN) {
    const c = COURSES.find((x) => x.id === id)!;
    if (courseBlock(sim, c) || (id === 'c_rope' ? st.money - 6000 : avail()) < courseCost(sim, c) || st.staff.some((x) => x.course)) continue;
    const who = candidates(st, c)[0]; if (who && sendOnCourse(sim, id, who.id).ok) log(`course ${id}`);
  }
  if (!saving || avail() > 40000) for (const id of IMP_PLAN) { if (improvementBlock(sim, id)) continue; if (avail() < IMP_BY_ID[id].cost + 4000) break; if (buyImprovement(sim, id).ok) { log(`bought ${id}`); break; } }
  { const r = nextRoof(st); if (r && sim.has('r_ropes') && st.money > r.cost + 9000 && raiseRoof(sim).ok) { log(`roof ${r.to}`); lastWallFail = -99; } }
  // expand when the floor is full and the money is there
  const crowded = !bigOne && occ > gymCapacity(sim) * 0.85 && st.walls.length >= wantWalls;
  if (!bigOne && (st.day - lastWallFail <= 3 || crowded) && st.walls.length < wantWalls + 40) {
    const pw = plotsW(st), ph = Math.floor(st.lot.h / st.lot.plotSize);
    const opts: { px: number; pz: number; c: number }[] = [];
    for (let pz = 0; pz < ph; pz++) for (let px = 0; px < pw; px++) if (!st.lot.owned[pz * pw + px] && !st.lot.locked[pz * pw + px]) opts.push({ px, pz, c: st.lot.plotCost[pz * pw + px] });
    opts.sort((a, b) => a.c - b.c);
    for (const o of opts) {
      if (avail() < o.c + 15000 || income < dailyCost * 1.05) break;
      if (A.buyPlot(sim, o.px, o.pz).ok) { log(`bought plot ${o.px},${o.pz}`); lastWallFail = -99; break; }
    }
  }

  // staff levels
  const area = st.lot.owned.filter(Boolean).length * st.lot.plotSize ** 2;
  const want: [StaffRole, number][] = [
    ['reception', 1 + Math.floor(occ / 45)],
    ['setter', Math.max(1, Math.ceil(st.walls.length / 7))],
    ['cleaner', 1 + Math.floor(area / 900) + Math.floor(occ / 70)],
    ['maintenance', st.walls.length >= 3 ? 1 + Math.floor(st.walls.length / 14) : 0],
    ['instructor', (scen === 'community' || st.walls.length >= 3 || st.classes.length) ? 1 + Math.floor(st.classes.length / 6) : 0],
    ['cafe', count('cafe_counter') ? 1 + Math.floor(occ / 70) : 0],
    ['retail', count('shop_counter') ? 1 : 0],
    ['coach', sim.has('r_coaching') ? 1 : 0],
    ['manager', st.staff.length >= 7 ? 1 : 0],
  ];
  if (scen === 'comp') want[1][1] = Math.max(want[1][1], 3);
  const essential = new Set<StaffRole>(['reception', 'setter', 'cleaner', 'maintenance']);
  for (const [role, n] of want) if (staffCount(role) < n && (essential.has(role) || !roofGoal && income > dailyCost * 0.9 || st.day < 5)) hireRole(role);
  // keep morale up: small raises when unhappy
  const BASE: Record<string, number> = { reception: 95, setter: 135, instructor: 110, coach: 160, cleaner: 80, maintenance: 120, cafe: 85, retail: 85, manager: 190 };
  for (const s of st.staff) if (s.morale < 0.35 && s.salary < BASE[s.role] * (0.85 + s.skill * 0.6) * 1.2) A.setSalary(sim, s.id, s.salary * 1.06);

  // classes (weekly slots): intro sessions on weekday evenings and weekend mornings
  if (staffCount('instructor') && st.classes.length < (scen === 'community' ? 8 : 4)) {
    const slots: [string, number, number][] = [['intro', 1, 18], ['kids', 5, 10], ['intro', 3, 18], ['kids', 6, 10], ['intro', 5, 14], ['kids', 2, 16], ['intro', 6, 14], ['kids', 4, 16]];
    for (const [t, d, h] of slots) if (st.classes.length < (scen === 'community' ? 8 : 4)) A.addClass(sim, t, d, h);
  }
  if (sim.has('r_coaching') && staffCount('coach') && !st.classes.some((c) => c.type === 'technique')) A.addClass(sim, 'technique', 2, 19);
  if (sim.has('r_access') && !st.classes.some((c) => c.type === 'adaptive')) A.addClass(sim, 'adaptive', 3, 11);
  if (sim.has('r_youth') && !st.classes.some((c) => c.type === 'youth')) A.addClass(sim, 'youth', 4, 17);

  // marketing
  if (income > dailyCost * 1.1 || st.day < 30) A.setMarketing(sim, strat.marketing); else A.setMarketing(sim, strat.marketing / 3);
  if (sim.has('r_marketing') && avail() > 15000 && st.day % 30 === 5) A.runCampaign(sim);

  // events
  const booked = st.events.filter((e) => e.status === 'booked').length;
  if (!booked) {
    for (const t of ['lead_national', 'bloc_regional', 'guest_midtbo', 'bloc_local', 'social']) {
      if (bigOne && t !== 'lead_national') continue;
      if (!A.eventRequirements(sim, t).ok) continue;
      const lastT = [...st.events].reverse().find((e) => e.type === t);
      if (lastT && st.day - lastT.day < (t === 'social' ? 21 : 28)) continue;
      if (A.bookEvent(sim, t, 5, 18).ok) { log(`booked event ${t}`); break; }
    }
  }

  // contracts: take what looks doable
  for (const c of st.contracts.filter((x) => x.status === 'offer')) {
    const def = CONTRACT_BY_ID[c.defId];
    const feasible = def.reqs.every((r) => {
      if (r.kind === 'event') return A.eventRequirements(sim, r.param!).ok;
      if (r.kind === 'walls_disc') return metric(st, r.kind, r.param) >= r.target || A.unlockedWall(sim, r.param === 'toprope' ? 'r_vertical' : 'l_lead').ok;
      if (r.kind === 'members') return metric(st, r.kind) > r.target * 0.75;
      if (r.kind === 'classes') return !!staffCount('instructor');
      if (r.kind === 'pro_visits') return st.reputation > 3;
      return true;
    });
    if (feasible && c.penalty <= Math.max(0, st.money) * 0.2) if (acceptContract(sim, c.id)) log(`accepted contract ${c.defId}`);
  }
}

// ---------------------------------------------------------------- run
const t0 = Date.now();
const doneDay: Record<string, number> = {};
let lastDay = -1;
const climbTally: Record<string, number> = {}; const seenAg = new Set<number>(); const grp = { solo: 0, grouped: 0, withCert: 0, kids: 0 };
const dbgTasks = new Map<string, number>(); const dbgDone = new Set<number>();
const track: string[] = [];
while (st.day < DAYS && !(strat.name === 'goals' && st.objectives.length && st.objectives.every((o) => o.done))) {
  if (st.day !== lastDay) {
    if (lastDay >= 0) { peakWeek.push(peakToday); if (peakWeek.length > 7) peakWeek.shift(); }
    peakToday = 0; lastDay = st.day; if (st.day % 5 === 0) track.push(`${st.day}:${activeMembers(st)}m ${Math.round(st.money / 1000)}k ${st.reputation.toFixed(1)}*`);
    decide();
    for (const o of st.objectives) if (o.done && doneDay[o.id] === undefined) { doneDay[o.id] = st.day; log(`OBJECTIVE ★${o.star} ${o.label}`); }
    if (st.day % 28 === 0) console.error(`d${st.day} g${st.grade} h=${st.lot.height} [${gradeChecks(st).filter((c) => !c.ok).map((c) => c.label + ' ' + c.v.toFixed(1)).join('; ')}] money=${Math.round(st.money)} loan=${st.loan} members=${activeMembers(st)} rep=${st.reputation.toFixed(2)} walls=${st.walls.length} staff=${st.staff.length} peak=${Math.max(...peakWeek, 0)} plots=${st.lot.owned.filter(Boolean).length}`);
  }
  sim.update(0.1);
  if (process.env.DEBUG_TASKS) for (const a of sim.agents) if (a.kind === 'staff') { const k = (a.ai as any).staff.role + ': ' + String((a.ai as any).task).replace(/ [A-Z].*$/, '') + ' ' + a.anim; dbgTasks.set(k, (dbgTasks.get(k) ?? 0) + 1); }
  if (process.env.DEBUG_TASKS && st.day % 14 === 0 && st.minute < 400 && !dbgDone.has(st.day)) {
    dbgDone.add(st.day);
    console.error(`d${st.day} dirt=${st.floorDirt.toFixed(2)} morale=${(st.staff.reduce((a, s) => a + s.morale, 0) / Math.max(1, st.staff.length)).toFixed(2)} fatigue=${(st.staff.reduce((a, s) => a + s.fatigue, 0) / Math.max(1, st.staff.length)).toFixed(2)} pay=${st.staff.map((s) => s.role[0] + s.salary).join(',')}`);
    console.error('  ', [...dbgTasks.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => k + '=' + v).join(' | '));
    dbgTasks.clear();
  }
  if (process.env.DEBUG_CLIMB) for (const a of sim.agents) if (a.kind === 'customer' && !seenAg.has(a.id)) { seenAg.add(a.id); const ai = a.ai as any; const pp = ai.person; if (!pp) continue; if (pp.age < 13) { grp.kids++; continue; } if (!ai.group?.length) grp.solo++; else { grp.grouped++; if (ai.group.some((id: number) => sim.byId.get(id) && (sim.byId.get(id)!.ai as any).person?.belayCert)) grp.withCert++; } }
  if (process.env.DEBUG_CLIMB) for (const a of sim.agents) { const c = a.climb as any; if (c && !c._n) { c._n = 1; const w = st.walls.find((x) => x.id === c.wallId); const d = w ? WALL_BY_ID[w.type].discipline : '?'; climbTally[d] = (climbTally[d] ?? 0) + 1; } }
  peakToday = Math.max(peakToday, sim.occupancyNow);
  minMoney = Math.min(minMoney, st.money);
}
for (const o of st.objectives) if (o.done && doneDay[o.id] === undefined) doneDay[o.id] = st.day;
const res = {
  scen, strat: strat.name, seed, days: st.day, secs: Math.round((Date.now() - t0) / 1000),
  objectives: st.objectives.map((o) => ({ star: o.star, label: o.label, day: doneDay[o.id] ?? null, value: +metric(st, o.kind, o.param).toFixed(2), target: o.target })),
  track,
  stars: st.objectives.filter((o) => o.done).length,
  roles: Object.fromEntries(['reception', 'setter', 'cleaner', 'maintenance', 'instructor', 'cafe', 'retail', 'coach', 'manager'].map((r) => [r, st.staff.filter((s) => s.role === r).length + '@' + Math.round(st.staff.filter((s) => s.role === r).reduce((a, s) => a + s.salary, 0) / Math.max(1, staffCount(r as StaffRole)))])),
  wallFails: failedBuild, quits, staffRoom: count('staff_table'),
  final: { money: Math.round(st.money), loan: st.loan, minMoney: Math.round(minMoney), members: activeMembers(st), maxMembers: st.stats.maxMembers, rep: +st.reputation.toFixed(2), repTarget: +(st.flags.repTarget ?? 0).toFixed(2), walls: st.walls.length, staff: st.staff.length, plots: st.lot.owned.filter(Boolean).length, peak: Math.max(...peakWeek, 0) },
  repFactors: Object.fromEntries(Object.entries(st.repFactors).map(([k, v]) => [k, +(+v).toFixed(2)])),
  contracts: st.counters,
  sat: Object.fromEntries(Object.entries(st.satFactors).map(([k, v]) => [k, +(+v).toFixed(2)])),
  month: (() => { const m = st.ledger.slice(-28); const inc: Record<string, number> = {}, exp: Record<string, number> = {};
    for (const d of m) { for (const k in d.income) inc[k] = (inc[k] ?? 0) + d.income[k]; for (const k in d.expense) exp[k] = (exp[k] ?? 0) + d.expense[k]; }
    const r = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]).sort((a, b) => (b[1] as number) - (a[1] as number)));
    return { income: r(inc), expense: r(exp), visitorsPerDay: Math.round(m.reduce((s, d) => s + d.visitors, 0) / Math.max(1, m.length)) }; })(),
};
if (process.env.DEBUG_CLIMB) console.error('CLIMBS', JSON.stringify(climbTally), JSON.stringify(grp), 'walls', JSON.stringify(st.walls.map((w) => w.type)));
console.log('RESULT ' + JSON.stringify(res));
void contractsDone;
