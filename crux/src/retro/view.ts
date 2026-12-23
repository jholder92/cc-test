// The game drawn flat, the way management games looked in the nineties: small pictures on a diamond
// grid. It stands in for GameView and answers the same questions, so every menu, tool and save works
// just as it does in 3D. Nothing here changes how the gym runs.
import type { Appearance } from '../character/appearance';
import { looksOf, looksOfPerson, outdoors } from '../game/looks';
import type { Ghost, Selection } from '../game/view';
import type { MapKind } from '../sim/footfall';
import { ZONE_BY_ID, OBJ_BY_ID } from '../content/objects';
import { WALL_BY_ID } from '../content/walls';
import { wallFacingYaw, wallFootprint, wallFrame, wallNormal, wallPoint } from '../climbing/wallFrame';
import { frontDir, sampleProfile, localToWorldXZ } from '../climbing/wallGeometry';
import { contactsAt, routeU } from '../climbing/routes';
import { autoAnchor, ropeAnchor } from '../climbing/anchors';
import { canPlaceObject, canPlaceWall, entrancePoints, isOwned, objWorldRect, plotsW, wallWorldRect } from '../sim/layout';
import { GROUND_PHASES, UNTIED, type Agent } from '../sim/agentTypes';
import type { Plan } from '../sim/planning';
import type { Sim } from '../sim/sim';
import type { Person } from '../sim/types';
import { findGold, shoo } from '../sim/play';
import { V3, clamp, smooth } from '../util/math';
import { RetroCam } from './cam';
import { HX, HY, VY, ink, turnA, turnB, type Spr } from './iso';
import { drawPerson, kitOf, poseFor, type P3, type Pose } from './people';
import { loadPics, pic } from './pics';
import { Room, facing } from './room';

const TICK = 1 / 10; // the little people move ten times a second, as they did then
class Body {
  on = true; root = { isEnabled: () => this.on }; spr: Spr | null = null; at = Math.random() * TICK; walk = Math.random(); yaw = 0; kit; swim: boolean; out: boolean; climbing = false; harness = false;
  /** where the picture is pinned, and where the hips and head are */
  pin = new V3(); hips = new V3(); head = new V3(); rope: V3 | null = null;
  constructor(public ap: Appearance, a: Agent) { this.kit = kitOf(ap, false, false); this.swim = !!a.swim; this.out = outdoors(a); this.yaw = a.yaw; }
  pelvisWorld(o: V3) { return o.copy(this.hips); } headWorld(o: V3) { return o.copy(this.head); }
}
const CELL_W = 88, CELL_H = 120, COLS = 14, ROWS = 14;

export class RetroView {
  cam!: RetroCam; sim!: Sim; quality: 'low' | 'medium' | 'high' = 'high'; rig = true; views = new Map<number, Body>();
  selection: Selection = null; hover: Selection = null; ghost: Ghost | null = null; plan: Plan | null = null; rectPreview: { x0: number; z0: number; x1: number; z1: number; ok: boolean; h?: number } | null = null; overlayMode: 'none' | 'zones' | 'plots' = 'none'; map: MapKind | null = null; onFrame: (() => void) | null = null;
  private canvas!: HTMLCanvasElement; private g!: CanvasRenderingContext2D; private room = new Room(); private seen = ''; private time = 0; private raf = 0; private dead = false; private W = 0; private H = 0; private X = 0; private Y = 0;
  private sheet = document.createElement('canvas'); private sg!: CanvasRenderingContext2D; private cells = new ImageData(CELL_W * COLS, CELL_H * ROWS); private cell32 = new Uint32Array(this.cells.data.buffer); private used = 0; private home = { x0: 0, x1: 20, z0: 0, z1: 16 }; private traffic = [{ k: 0, s: 0, v: 5.2, w: 3 }, { k: 2, s: 31, v: 4.4, w: 7 }];
  engine = { runRenderLoop: (fn: () => void) => { const go = () => { if (this.dead) return; this.raf = requestAnimationFrame(go); fn(); }; this.raf = requestAnimationFrame(go); } };
  toys = { poke: (sim: Sim, sx: number, sy: number, _s: unknown, touch: boolean) => { const near = (p: { x: number; y: number; z: number } | null, r: number) => { if (!p) return false; const q = this.screenPos(p.x, p.y, p.z); return Math.hypot(q.x - sx, q.y - sy) < r * (touch ? 1.5 : 1); }; if (sim.pigeon && !sim.pigeon.go && near(sim.pigeon, 26)) { shoo(sim); return true; } if (near(sim.gold, 20)) { findGold(sim); return true; } return false; } };

  async init(canvas: HTMLCanvasElement, sim: Sim, _r: unknown, quality: 'low' | 'medium' | 'high') {
    this.canvas = canvas; this.sim = sim; this.quality = quality; canvas.style.imageRendering = 'pixelated'; canvas.style.background = '#16202e';
    this.g = canvas.getContext('2d', { alpha: false })!; this.sheet.width = this.cells.width; this.sheet.height = this.cells.height; this.sg = this.sheet.getContext('2d')!; this.cam = new RetroCam(canvas); this.measure(); this.cam.rot = this.bestSide(); this.frameHome(); await loadPics();
  }
  async warm() { this.frame(0); }
  dispose() { this.dead = true; cancelAnimationFrame(this.raf); this.cam?.dispose(); this.views.clear(); }
  adapt(_dt: number) { /* cheap enough everywhere */ } setQuality(q: 'low' | 'medium' | 'high') { this.quality = q; }
  setSim(sim: Sim) { this.sim = sim; this.views.clear(); this.seen = ''; this.measure(); this.cam.rot = this.bestSide(); this.frameHome(); }
  looksOfPerson(p: Person, out = false) { return looksOfPerson(p, out); }

  private measure() {
    const st = this.sim.st; let x0 = st.lot.w, x1 = 0, z0 = st.lot.h, z1 = 0; for (let z = 0; z < st.lot.h; z++) for (let x = 0; x < st.lot.w; x++) if (isOwned(st, x, z)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z0 = Math.min(z0, z); z1 = Math.max(z1, z + 1); }
    this.home = { x0, x1, z0, z1 }; this.cam.bounds = { minX: 0, maxX: st.lot.w, minZ: 0, maxZ: st.lot.h };
  }
  /** the way round that shows the most climbing, with the street in front if it's a close thing */
  private bestSide() {
    const st = this.sim.st, n = entrancePoints(st).normal, near = (v: number, x: number, z: number) => turnA(v, x, z) + turnB(v, x, z) > 0; let best = 0, most = -1;
    for (let v = 0; v < 4; v++) { let m = near(v, n.x, n.z) ? 4.5 : 0; for (const w of st.walls) { const f = frontDir(w.rot); if (near(v, f.x, f.z)) m += w.width; } if (m > most) { most = m; best = v; } }
    return best;
  }
  frameHome() {
    const { x0, x1, z0, z1 } = this.home, n = x1 - x0 + z1 - z0, w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, across = w / (n * HX + 40), down = (h - 120) / (n * HY + 150), fit = w < h ? Math.min(across * 1.9, down) : Math.max(across, down), d = this.cam.dpr;
    // the biggest whole pixel that still shows most of the gym
    const k = clamp(Math.floor(fit * d * 1.12), 1, 3 * d); this.cam.radius = (40 * d) / k; const up = 1.6; this.cam.focus((x0 + x1) / 2, (z0 + z1) / 2); const v = this.cam.rot, s = v === 0 ? [-1, 1] : v === 1 ? [1, 1] : v === 2 ? [1, -1] : [-1, -1]; this.cam.target.x += s[0] * up; this.cam.target.z += s[1] * up;
  }
  followAgent(id: number) { this.cam.follow = () => this.views.get(id)?.hips ?? null; if (this.cam.radius > 28) this.cam.radius = 20; }
  screenPos(x: number, y: number, z: number) { const p = this.cam.toScreen(x, y, z); return { ...p, visible: p.x > -40 && p.y > -40 && p.x < this.canvas.clientWidth + 40 && p.y < this.canvas.clientHeight + 40 }; }
  groundAt(sx: number, sy: number) { return this.cam.toFloor(sx, sy); }
  pick(sx: number, sy: number): Selection {
    let best: { id: number; d: number } | null = null; const q = this.cam.zoom, near = Math.max(18, 15 * q);
    for (const [id, v] of this.views) { if (!v.on) continue; const a = this.cam.toScreen(v.hips.x, v.hips.y, v.hips.z), b = this.cam.toScreen(v.head.x, v.head.y, v.head.z), d = Math.min(Math.hypot(a.x - sx, a.y - sy), Math.hypot(b.x - sx, b.y - sy)); if (d < near && (!best || d < best.d)) best = { id, d }; }
    if (best) return { kind: 'agent', id: best.id };
    const x = Math.floor(sx / q) + this.X, y = Math.floor(sy / q) + this.Y, R = this.room; if (x < 0 || y < 0 || x >= R.w || y >= R.h) return null; const i = R.id[y * R.w + x]; return i > 0 ? { kind: 'object', id: i } : i < 0 ? { kind: 'wall', id: -i - 2 } : null;
  }

  // ------------------------------------------------------------ one frame
  frame(dt: number) {
    const { sim, cam, g } = this, st = sim.st; this.time += dt; cam.update(dt);
    const dirt = st.objects.reduce((m, o) => m + (o.dirt > 0.6 ? o.id : 0), 0), tilt = st.walls.reduce((m, w) => m + Math.round((w.angle ?? 0) / 4), 0), key = `${sim.layoutVersion}|${sim.routeVersion}|${cam.rot}|${dirt}|${tilt}|${st.lot.owned.length}`;
    if (key !== this.seen) { this.seen = key; this.measure(); this.room.build(st, cam.rot, (id) => st.objects.find((o) => o.id === id)?.dirt ?? 0); for (const v of this.views.values()) v.at = 9; }
    const cw = this.canvas.clientWidth || 1, ch = this.canvas.clientHeight || 1, W = Math.ceil(cw / cam.zoom), H = Math.ceil(ch / cam.zoom); if (W !== this.W || H !== this.H) { this.W = this.canvas.width = W; this.H = this.canvas.height = H; this.canvas.style.width = `${W * cam.zoom}px`; this.canvas.style.height = `${H * cam.zoom}px`; }
    const o = cam.toScreen(0, 0, 0), R = this.room; this.X = R.ox - Math.round(o.x / cam.zoom); this.Y = R.oy - Math.round(o.y / cam.zoom);
    g.imageSmoothingEnabled = false; g.globalAlpha = 1; g.fillStyle = '#16202e'; g.fillRect(0, 0, W, H); g.drawImage(R.canvas, -this.X, -this.Y);
    this.floorMarks(); this.people(dt); this.building(); this.evening(st.minute); this.onFrame?.();
  }
  /** a floor area as a path on the picture */
  private area(x0: number, z0: number, x1: number, z1: number, y = 0) { const g = this.g; g.beginPath(); ([[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const).forEach(([x, z], i) => { const p = this.room.px(x, y, z); if (i) g.lineTo(p.x - this.X, p.y - this.Y); else g.moveTo(p.x - this.X, p.y - this.Y); }); g.closePath(); }
  private floorMarks() {
    const { g, sim } = this, st = sim.st;
    if (this.overlayMode === 'zones') { g.globalAlpha = 0.5; for (let z = 0; z < st.lot.h; z++) for (let x = 0; x < st.lot.w; x++) if (isOwned(st, x, z)) { g.fillStyle = ZONE_BY_ID[st.zones[z * st.lot.w + x]]?.color ?? '#999'; this.area(x, z, x + 1, z + 1); g.fill(); } g.globalAlpha = 1; }
    if (this.overlayMode === 'plots') { const n = st.lot.plotSize, w = plotsW(st); g.fillStyle = 'rgba(255,236,120,.5)'; g.strokeStyle = '#fff'; g.lineWidth = 1; for (let i = 0; i < st.lot.owned.length; i++) if (!st.lot.owned[i] && !st.lot.locked[i]) { const x = (i % w) * n, z = Math.floor(i / w) * n; this.area(x + 0.15, z + 0.15, x + n - 0.15, z + n - 0.15); g.fill(); g.stroke(); } }
    if (this.overlayMode !== 'none' || this.ghost || this.plan || this.rectPreview) { g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; g.beginPath(); const { x0, x1, z0, z1 } = this.home, l = (a: number, b: number, c: number, d: number) => { const p = this.room.px(a, 0, b), q = this.room.px(c, 0, d); g.moveTo(p.x - this.X, p.y - this.Y); g.lineTo(q.x - this.X, q.y - this.Y); }; for (let x = x0; x <= x1; x++) l(x, z0, x, z1); for (let z = z0; z <= z1; z++) l(x0, z, x1, z); g.stroke(); }
    const s = this.selection ?? this.hover; if (s && s.kind !== 'agent') { const r = this.rectOf(s.kind, s.id); if (r) { g.setLineDash([4, 4]); g.lineDashOffset = -Math.floor(this.time * 8) % 8; g.lineWidth = 2; g.strokeStyle = this.selection ? '#ffef5a' : '#ffffff'; this.area(r.x0 - 0.05, r.z0 - 0.05, r.x1 + 0.05, r.z1 + 0.05); g.stroke(); g.setLineDash([]); } }
  }
  private rectOf(kind: 'object' | 'wall', id: number) { const st = this.sim.st; if (kind === 'object') { const o = st.objects.find((q) => q.id === id); return o ? objWorldRect(o, OBJ_BY_ID[o.type]) : null; } const w = this.sim.wall(id); return w ? wallWorldRect(w) : null; }

  /** Put a picture into the next cell, leaving out whatever is hidden behind the room, and return where to draw it. */
  private mask(s: Spr, x: number, y: number, z: number) {
    if (this.used >= COLS * ROWS || s.w > CELL_W || s.h > CELL_H) return null; const n = this.used++, cx = (n % COLS) * CELL_W, cy = Math.floor(n / COLS) * CELL_H, R = this.room, SW = CELL_W * COLS, x0 = x - s.ax, y0 = y - s.ay, D = this.cell32; let any = false;
    for (let j = 0; j < CELL_H; j++) { const q = (cy + j) * SW + cx; D.fill(0, q, q + CELL_W); if (j >= s.h) continue; const Y = y0 + j; if (Y < 0 || Y >= R.h) continue; for (let i = 0; i < s.w; i++) { const k = s.c[j * s.w + i], X = x0 + i; if (!k || X < 0 || X >= R.w || z + s.d[j * s.w + i] < R.d[Y * R.w + X]) continue; D[q + i] = k; any = true; } }
    return any ? { cx, cy, x: x0 - this.X, y: y0 - this.Y, w: s.w, h: s.h, z } : null;
  }
  private people(dt: number) {
    const { sim, g } = this, R = this.room; this.used = 0; const out: NonNullable<ReturnType<RetroView['mask']>>[] = [], ropes: { a: V3; b: V3; z: number; c: string }[] = [], see = (x: number, y: number) => x > this.X - 60 && x < this.X + this.W + 60 && y > this.Y - 60 && y < this.Y + this.H + 110;
    for (const id of this.views.keys()) if (!sim.byId.has(id)) this.views.delete(id);
    const flow = sim.paused ? 0 : Math.min(3, sim.speed);
    for (const a of sim.agents) {
      let v = this.views.get(a.id); if (v && (v.swim !== !!a.swim || v.out !== outdoors(a))) v = undefined; if (!v) { v = new Body(looksOf(sim, a), a); this.views.set(a.id, v); }
      v.on = a.visible && !a.curtain; if (!v.on) continue;
      const cl = !!a.climb && !GROUND_PHASES.has(a.climb.phase), hv = a.held; v.at += dt; if (a.speed > 0.1) v.walk = (v.walk + (a.speed * dt * flow) / 1.25) % 1;
      let dy = a.yaw - v.yaw; dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2; v.yaw += dy * Math.min(1, dt * 12);
      const climbing = a.shoes === 'climb'; if (v.climbing !== climbing || v.harness !== a.harness) { v.climbing = climbing; v.harness = a.harness; v.kit = kitOf(v.ap, climbing, a.harness); v.at = 9; }
      const redo = v.at >= TICK || !v.spr; v.rope = null;
      if (cl) this.onWall(a, v, redo);
      else {
        const x = hv ? hv.x : a.x, z = hv ? hv.z : a.z, y = (hv ? 0.5 : 0) + a.y + (a.ladder ?? 0); v.pin.set(x, y, z);
        if (redo) { v.at = v.at > 1 ? 0 : v.at % TICK; const moving = a.speed > 0.12 && !hv, p = poseFor(hv ? 'dangle' : moving ? 'walk' : a.anim === 'walk' ? 'idle' : a.anim, this.time + a.id * 1.7, Math.floor(v.walk * 8) / 8, v.kit.h, moving ? 0 : a.seatH, a.id % 7 + a.animVar, a.carry); v.spr = drawPerson(v.kit, p, v.yaw, R.turn); v.hips.set(p.hip[0], p.hip[1], p.hip[2]); v.head.set(p.head[0], p.head[1], p.head[2]); v.rel = [p.hip[1], p.head[1]]; }
        v.hips.set(x, y + v.rel[0], z); v.head.set(x, y + v.rel[1], z);
      }
      const p = R.px(v.pin.x, v.pin.y, v.pin.z), X = Math.round(p.x), Y = Math.round(p.y); if (!see(X, Y)) continue;
      if (!cl && !hv && a.y < 0.6) { g.globalAlpha = 0.28; g.fillStyle = '#10151f'; const i = Y * R.w + X; if (R.d[i] < p.d + 0.12) { g.fillRect(X - this.X - 7, Y - this.Y - 1, 14, 4); g.fillRect(X - this.X - 5, Y - this.Y - 2, 10, 6); } g.globalAlpha = 1; }
      const m = this.mask(v.spr!, X, Y, p.d + (cl ? 0.38 : 0.1)); if (m) { m.z = p.d; out.push(m); }
      if (v.rope) ropes.push({ a: v.rope, b: v.hips, z: p.d, c: a.climb?.auto ? '#ff5a48' : a.id & 1 ? '#8be05a' : '#ffb43c' });
    }
    this.cars(dt * flow);
    this.sg.putImageData(this.cells, 0, 0, 0, 0, this.cells.width, Math.ceil(this.used / COLS) * CELL_H);
    for (const r of ropes) this.line(r.a, r.b, r.c);
    out.sort((a, b) => a.z - b.z); for (const m of out) g.drawImage(this.sheet, m.cx, m.cy, m.w, m.h, m.x, m.y, m.w, m.h);
    // a bird on the wall, a golden carabiner waiting to be found
    const dot = (p: { x: number; y: number; z: number }, rows: string[], pal: Record<string, string>) => { const q = R.px(p.x, p.y, p.z), x0 = Math.round(q.x) - this.X - (rows[0].length >> 1), y0 = Math.round(q.y) - this.Y - rows.length; rows.forEach((r, j) => [...r].forEach((k, i) => { if (pal[k]) { g.fillStyle = pal[k]; g.fillRect(x0 + i, y0 + j, 1, 1); } })); };
    if (sim.pigeon) dot(sim.pigeon, ['....kkk...', '...kgggk..', '..okgwgk..', '....kggk..', '...kbbggk.', '..kbbbbggk', '..kbbbbbgk', '...kkkkkk.', '....r.r...'], { k: '#262b38', g: '#8f9bb4', b: '#b9c3d6', w: '#ff9a3c', o: '#ffc04a', r: '#ff6a5a' });
    if (sim.gold && (this.time * 2) % 1 < 0.8) dot(sim.gold, ['..kkkk..', '.kyyyyk.', 'kyk..kyk', 'kyk..kwk', 'kyk..kyk', '.kyyyyk.', '..kkkk..'], { k: '#6b4a08', y: '#ffd32e', w: '#fff7c8' });
    const s = this.selection?.kind === 'agent' ? this.views.get(this.selection.id) : null; if (s?.on) { const q = R.px(s.head.x, s.head.y + 0.42, s.head.z), x = Math.round(q.x) - this.X, y = Math.round(q.y) - this.Y - Math.round(Math.abs(Math.sin(this.time * 5)) * 4); for (let i = 0; i < 6; i++) { g.fillStyle = '#7a4d00'; g.fillRect(x - 6 + i, y - 8 + i, 13 - i * 2, 1); if (i < 5) { g.fillStyle = '#ffe14a'; g.fillRect(x - 5 + i, y - 8 + i, 11 - i * 2, 1); } } }
  }
  private line(a: V3, b: V3, c: string) { const g = this.g, R = this.room, p = R.px(a.x, a.y, a.z), q = R.px(b.x, b.y, b.z), n = Math.max(1, Math.ceil(Math.max(Math.abs(q.y - p.y), Math.abs(q.x - p.x)))); g.fillStyle = c; for (let i = 0; i <= n; i++) { const t = i / n, x = Math.round(p.x + (q.x - p.x) * t), y = Math.round(p.y + (q.y - p.y) * t), z = p.d + (q.d - p.d) * t + 0.25; if (x < 0 || y < 0 || x >= R.w || y >= R.h || R.d[y * R.w + x] > z) continue; g.fillRect(x - this.X, y - this.Y, 1, 1); } }
  private cars(dt: number) {
    const st = this.sim.st, ep = entrancePoints(st), n = ep.normal, P = this.room.plot, L = (n.x ? P.z1 - P.z0 : P.x1 - P.x0) + 22;
    for (const [i, c] of this.traffic.entries()) {
      c.s = (c.s + dt * c.v) % (L + 26); const s = (i ? L - c.s : c.s) - 11, off = i ? 9 : 5.9; if (s < -8.5 || s > L - 13.5) continue; const x = n.x > 0 ? P.x1 + off : n.x < 0 ? P.x0 - off : P.x0 + s, z = n.z > 0 ? P.z1 + off : n.z < 0 ? P.z0 - off : P.z0 + s, dir = i ? -1 : 1, dx = n.x ? 0 : dir, dz = n.x ? dir : 0;
      let turn = 0; for (let k = 0; k < 4; k++) { const f = frontDir(k); if (f.x === dx && f.z === dz) turn = facing(k, this.room.turn); } const s2 = pic('car' + c.k, turn); if (!s2) continue; this.big(s2, this.room.px(x, 0, z));
    }
  }
  private bigC = document.createElement('canvas');
  private big(s: Spr, p: { x: number; y: number; d: number }) { const k = this.bigC, R = this.room; if (k.width < s.w || k.height < s.h) { k.width = Math.max(k.width, s.w); k.height = Math.max(k.height, s.h); } const im = new ImageData(s.w, s.h), D = new Uint32Array(im.data.buffer), x0 = Math.round(p.x) - s.ax, y0 = Math.round(p.y) - s.ay; for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) { const X = x0 + i, Y = y0 + j, q = s.c[j * s.w + i]; if (q && X >= 0 && Y >= 0 && X < R.w && Y < R.h && p.d + s.d[j * s.w + i] > R.d[Y * R.w + X]) D[j * s.w + i] = q; } k.getContext('2d')!.putImageData(im, 0, 0); this.g.drawImage(k, 0, 0, s.w, s.h, x0 - this.X, y0 - this.Y, s.w, s.h); }

  // ------------------------------------------------------------ somebody on a wall: hands and feet on the real holds
  private geo = new Map<number, { key: string; p: V3[]; n: V3[] }>(); private c0 = [0, 0, 0, 0];
  private onWall(a: Agent, v: Body, redo: boolean) {
    const s = a.climb!, w = this.sim.wall(s.wallId), r = w?.routes.find((q) => q.id === s.routeId); if (!w || !r) { v.pin.set(a.x, a.y, a.z); v.hips.set(a.x, a.y + 0.8, a.z); v.head.set(a.x, a.y + 1.5, a.z); if (!v.spr) v.spr = drawPerson(v.kit, poseFor('idle', 0, 0, v.kit.h, 0, 0, 'none'), a.yaw, this.room.turn); return; }
    const f = wallFrame(w), key = `${r.rev ?? 0}|${f.key}`; let G = this.geo.get(r.id); if (!G || G.key !== key) { G = { key, p: r.holds.map((h) => wallPoint(f, h.u, h.s).addScaled(wallNormal(f, h.u, h.s), 0.09)), n: r.holds.map((h) => wallNormal(f, h.u, h.s)) }; this.geo.set(r.id, G); if (this.geo.size > 400) this.geo.delete(this.geo.keys().next().value!); }
    const face = wallFacingYaw(f), h = v.kit.h, u = routeU(r), hips = v.hips, ph = s.phase, back = frontDir(w.rot), rx = Math.cos(face), rz = -Math.sin(face); let hands: V3[], feet: V3[], look = face;
    if (s.roped && !UNTIED.has(ph)) v.rope = f.def.discipline === 'autobelay' ? autoAnchor(f, u) : ropeAnchor(f, u);
    const side = (d: number, up: number, out = 0) => new V3(hips.x + rx * d + back.x * out, hips.y + up, hips.z + rz * d + back.z * out);
    if (ph === 'fall' || ph === 'jump' || ph === 'land') {
      const y0 = (s.releaseY ??= Math.max(1, hips.y)), g = f.matH + 0.45, y = ph === 'land' ? g : Math.max(g, y0 - 4.9 * s.t * s.t), q = wallPoint(f, u, 0.3); const o = 0.75 + (ph === 'land' ? 0.2 : Math.min(0.2, s.t * 0.4)); hips.set(q.x + back.x * o, y, q.z + back.z * o);
      hands = ph === 'land' ? [side(-0.3, 0.05, -0.05), side(0.3, 0.05, -0.05)] : [side(-0.42, 0.6), side(0.42, 0.6)]; feet = ph === 'land' ? [side(-0.14, -0.38, 0.45), side(0.14, -0.38, 0.45)] : [side(-0.16, -0.62, 0.1), side(0.16, -0.62, -0.05)]; if (ph === 'land') look = face + Math.PI;
    } else if (ph === 'lower' || ph === 'hang' || ph === 'take') {
      const q = wallPoint(f, u, clamp(ph === 'take' ? f.length - 0.4 : s.lowerS, 0.4, f.length)), n = wallNormal(f, u, clamp(s.lowerS, 0.4, f.length)); hips.set(q.x + n.x * 0.5 + back.x * 0.12, Math.max(f.matH + 0.55, q.y - 0.3), q.z + n.z * 0.5 + back.z * 0.12); const k = Math.sin(this.time * 5) * 0.09;
      hands = [side(-0.06, 0.62, -0.12), side(0.07, 0.5, -0.12)]; feet = [side(-0.16, -0.3 + k, -0.5), side(0.16, -0.3 - k, -0.5)];
    } else {
      s.releaseY = undefined; const c = contactsAt(r, s.step, this.c0), t = s.dur > 0 ? clamp(s.t / s.dur, 0, 1) : 1, rev = !!s.reverse, st = ph === 'move' ? r.beta[rev ? s.step - 1 : s.step] : undefined, pts: (V3 | null)[] = c.map((i) => (i >= 0 && G!.p[i] ? G!.p[i] : null));
      if (st) { let to = st.hold; if (rev) to = contactsAt(r, s.step - 1, [0, 0, 0, 0])[st.limb]; const A = pts[st.limb], B = to >= 0 ? G.p[to] : null, e = smooth(t); if (A && B) { const m = new V3(A.x + (B.x - A.x) * e, A.y + (B.y - A.y) * e, A.z + (B.z - A.z) * e), o = Math.sin(e * Math.PI) * 0.16; m.x += back.x * o; m.z += back.z * o; pts[st.limb] = m; } else pts[st.limb] = e > 0.5 ? B : A; }
      const H = [pts[0], pts[1]].filter((q): q is V3 => !!q), F = [pts[2], pts[3]].filter((q): q is V3 => !!q), avg = (q: V3[]) => q.reduce((m, p) => m.add(p), new V3()).scale(1 / q.length);
      const hi = H.length ? avg(H) : new V3(hips.x, hips.y + 0.7, hips.z), lo = F.length ? avg(F) : new V3(hi.x, hi.y - 1.5, hi.z), n = G.n[Math.max(0, c[0])] ?? new V3(back.x, 0, back.z), px = hi.x * 0.45 + lo.x * 0.55, pz = hi.z * 0.45 + lo.z * 0.55, py = clamp(hi.y * 0.42 + lo.y * 0.58, hi.y - h * 0.62, hi.y - h * 0.3);
      const over = Math.max(0, -n.y), O = 0.24 + over * 0.12; hips.set(px + n.x * O, py + n.y * O * 0.5, pz + n.z * O); if (hips.y < f.matH + 0.35) hips.y = f.matH + 0.35;
      hands = [pts[0] ?? side(-0.26, 0.05), pts[1] ?? side(0.26, 0.05)]; feet = [pts[2] ?? side(-0.12, -0.72, 0.1), pts[3] ?? side(0.12, -0.72, 0.1)]; if (ph === 'chalk' || ph === 'rest') hands[1] = side(0.14, -0.02, 0.2);
      const lk = st && st.limb < 2 ? pts[st.limb]! : hi; look = face + clamp(((lk.x - hips.x) * rx + (lk.z - hips.z) * rz) * 0.9, -0.7, 0.7);
      // the back lies along the wall, however far it leans, a little further out at the shoulders
      const tx = -n.x * n.y, ty = 1 - n.y * n.y, tz = -n.z * n.y, tl = Math.hypot(tx, ty, tz) || 1, up = (h * 0.285) / tl, lean = ((hi.x - hips.x) * rx + (hi.z - hips.z) * rz) * 0.3;
      v.neck = new V3(hips.x + tx * up + rx * lean + n.x * 0.06, hips.y + ty * up + n.y * 0.06, hips.z + tz * up + rz * lean + n.z * 0.06);
    }
    const nk = ph === 'fall' || ph === 'jump' || ph === 'land' || ph === 'lower' || ph === 'hang' || ph === 'take' || !v.neck ? new V3(hips.x + back.x * (ph === 'lower' || ph === 'hang' ? 0.16 : 0), hips.y + h * 0.29, hips.z + back.z * (ph === 'lower' || ph === 'hang' ? 0.16 : 0)) : v.neck;
    v.pin.set(hips.x, hips.y - 0.8, hips.z); v.head.set(nk.x, nk.y + 0.2, nk.z); if (!redo) return; v.at = v.at > 1 ? 0 : v.at % TICK;
    const rel = (q: V3): P3 => [q.x - v.pin.x, q.y - v.pin.y, q.z - v.pin.z], pose: Pose = { hip: rel(hips), neck: rel(nk), head: rel(v.head), hands: [rel(hands[0]), rel(hands[1])], feet: [rel(feet[0]), rel(feet[1])], knee: [0, 0, 1], elbow: [0, -1, 0] }; v.spr = drawPerson(v.kit, pose, 0, this.room.turn, true, look);
  }

  // ------------------------------------------------------------ what's about to be built
  private building() {
    const { g, sim } = this, st = sim.st, list: { kind: 'object' | 'wall'; type: string; x: number; z: number; rot: number; width?: number; ok: boolean }[] = [];
    if (this.plan) for (const i of this.plan.items) list.push({ ...i, ok: i.ok && this.plan.ok }); const gh = this.ghost; if (gh) list.push({ ...gh, ok: (gh.kind === 'wall' ? canPlaceWall(st, gh.type, gh.x, gh.z, gh.rot, gh.width!, gh.moveId) : canPlaceObject(st, gh.type, gh.x, gh.z, gh.rot, gh.moveId)).ok });
    for (const i of list) {
      const r = i.kind === 'wall' ? wallWorldRect({ x: i.x, z: i.z, rot: i.rot, type: i.type, width: i.width! }) : objWorldRect(i, OBJ_BY_ID[i.type]); g.fillStyle = i.ok ? 'rgba(90,240,110,.45)' : 'rgba(255,70,60,.5)'; g.strokeStyle = i.ok ? '#caffc8' : '#ffd0c8'; g.lineWidth = 1; this.area(r.x0, r.z0, r.x1, r.z1); g.fill(); g.stroke(); g.globalAlpha = 0.8;
      if (i.kind === 'object') { const s = pic(i.type, facing(i.rot, this.room.turn)), p = this.room.px((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2); if (s) { const k = document.createElement('canvas'); k.width = s.w; k.height = s.h; k.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(s.c.buffer as ArrayBuffer), s.w, s.h), 0, 0); g.drawImage(k, Math.round(p.x) - s.ax - this.X, Math.round(p.y) - s.ay - this.Y); } }
      else { const def = WALL_BY_ID[i.type], fp = wallFootprint(i.type, i.width!), pl = { x: i.x, z: i.z, rot: i.rot, w: i.width!, d: fp.d }; let s = 0; const at = (u: number, q: number) => { const e = sampleProfile(def.profile, q), o = localToWorldXZ(pl, u, fp.baseZ + e.z), p = this.room.px(o.x, e.y, o.z); return [p.x - this.X, p.y - this.Y]; }; for (const seg of def.profile) { const a = at(0, s), b = at(i.width!, s), c = at(i.width!, s + seg.len), d = at(0, s + seg.len); s += seg.len; g.beginPath(); [a, b, c, d].forEach((q, k) => (k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); g.fillStyle = i.ok ? '#9be8a0' : '#ff9a8c'; g.fill(); g.stroke(); } }
      g.globalAlpha = 1;
    }
    const p = this.rectPreview; if (p) { g.fillStyle = p.ok ? 'rgba(255,240,110,.5)' : 'rgba(255,70,60,.5)'; g.strokeStyle = '#fff'; g.lineWidth = 1; this.area(p.x0, p.z0, p.x1, p.z1); g.fill(); g.stroke(); if (p.h) { for (const [a, b, c, d] of [[p.x0, p.z0, p.x1, p.z1]] as const) { const q = [this.room.px(a, 0, b), this.room.px(c, 0, d), this.room.px(c, 1.45, d), this.room.px(a, 1.45, b)]; g.beginPath(); q.forEach((k, i) => (i ? g.lineTo(k.x - this.X, k.y - this.Y) : g.moveTo(k.x - this.X, k.y - this.Y))); g.closePath(); g.fill(); g.stroke(); } } }
  }
  private evening(m: number) { const k = clamp((m - 18.5 * 60) / 150, 0, 1) + clamp((7.2 * 60 - m) / 60, 0, 1); if (k <= 0) return; const g = this.g, q = (d: number) => Math.round(255 - d * Math.min(1, k)); g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${q(96)},${q(80)},${q(28)})`; g.fillRect(0, 0, this.W, this.H); g.globalCompositeOperation = 'source-over'; }

  // ------------------------------------------------------------ pictures for the menus and the scrapbook
  studio = (() => {
    const done = new Map<string, string>(); return { have: (k: string) => done.get(k), step() { /* drawn at once */ }, dispose() { /* nothing to let go of */ },
      ask: (key: string, look: () => Appearance, mood: number, tell: (s: string) => void) => { let u = done.get(key); if (!u) { const ap = look(), kit = kitOf(ap, false, false), p = poseFor(mood > 0.75 ? 'wave' : 'stand', 0.1, 0, kit.h, 0, 0, 'none'); p.shut = false; const s = drawPerson(kit, p, 2.05, 0), k = document.createElement('canvas'), N = 34; k.width = k.height = N * 4; const c = document.createElement('canvas'); c.width = s.w; c.height = s.h; c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(s.c.buffer as ArrayBuffer), s.w, s.h), 0, 0); const g = k.getContext('2d')!; g.imageSmoothingEnabled = false; const hd = s.ay - (kit.h * 0.74 + 0.2) * VY; g.drawImage(c, (N / 2 - s.ax) * 4, (N * 0.44 - hd) * 4, s.w * 4, s.h * 4); u = k.toDataURL('image/png'); done.set(key, u); } const got = u; queueMicrotask(() => tell(got)); return () => { /* already told */ }; } };
  })();
  photo(s: { x: number; y: number; z: number }, w = 480, h = 300) { const c = this.cam, was = { t: { ...c.target }, r: c.radius }; c.target = { x: s.x, y: s.y - 0.6, z: s.z }; c.radius = 14; this.frame(0); const out = this.shoot(w, h); c.target = was.t; c.radius = was.r; this.frame(0); return out; }
  shoot(w = 480, h = 300) { const k = document.createElement('canvas'), s = this.canvas; k.width = w; k.height = h; const g = k.getContext('2d')!, r = Math.max(w / s.width, h / s.height), dw = s.width * r, dh = s.height * r; g.imageSmoothingEnabled = false; g.drawImage(s, (w - dw) / 2, (h - dh) / 2, dw, dh); return k.toDataURL('image/jpeg', 0.85); }
}

interface Body { rel: [number, number]; neck?: V3 }
Body.prototype.rel = [0.8, 1.5];
