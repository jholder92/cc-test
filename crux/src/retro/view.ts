// The game drawn flat, the way management games looked in the nineties: small pictures on a diamond
// grid. It stands in for GameView and answers the same questions, so every menu, tool and save works
// just as it does in 3D. Nothing here changes how the gym runs.
import type { Appearance } from '../character/appearance';
import { looksOf, looksOfPerson, outdoors } from '../game/looks';
import type { Ghost, Selection } from '../game/view';
import type { MapKind } from '../sim/footfall';
import { ZONE_BY_ID, OBJ_BY_ID } from '../content/objects';
import { WALL_BY_ID } from '../content/walls';
import { wallFootprint } from '../climbing/wallFrame';
import { frontDir, sampleProfile, localToWorldXZ } from '../climbing/wallGeometry';
import { solidsOf } from '../climbing/elbowRoom';
import type { CharacterWorld } from '../character/mover';
import { axeKey, playerOf } from '../content/acts';
import { canPlaceObject, canPlaceWall, entrancePoints, isOwned, objWorldRect, plotsW, wallWorldRect } from '../sim/layout';
import { GROUND_PHASES, type Agent } from '../sim/agentTypes';
import type { Plan } from '../sim/planning';
import type { Sim } from '../sim/sim';
import type { Person } from '../sim/types';
import { findGold, shoo } from '../sim/play';
import { V3, clamp } from '../util/math';
import { RetroCam } from './cam';
import { HX, HY, KD, VY, turnA, turnB } from './iso';
import { Live } from './live';
import { Bits } from './bits';
import { bustUrl } from './bust';
import { Lines } from './lines';
import { Moving } from './moving';
import { PixelRex } from './rex';
import { PixelTrouble } from './trouble';
import { PixelBird, PixelCat, PixelLamb } from './pets';
import { Show } from './show';
import { Sky, underfoot } from './sky';
import { town } from '../sim/town';
import { friendAgent } from '../sim/friends';
import { NAV_RES } from '../sim/nav';
import { petCat } from '../sim/play';
import { Puppet } from './people';
import { loadPics, pic } from './pics';
import { Room, facing } from './room';
import { Outskirts, PAINTS, carPic } from './town';
import { ROAD, kerbs } from '../sim/site';
import { hash2 } from '../util/math';

const V = new V3();
/** people move this often; between steps their pictures glide from one place to the next */
const TICK = 1 / 16;

export class RetroView {
  cam!: RetroCam; sim!: Sim; quality: 'low' | 'medium' | 'high' = 'high'; rig = true; views = new Map<number, Puppet>();
  selection: Selection = null; hover: Selection = null; ghost: Ghost | null = null; plan: Plan | null = null; rectPreview: { x0: number; z0: number; x1: number; z1: number; ok: boolean; h?: number } | null = null; overlayMode: 'none' | 'zones' | 'plots' = 'none'; map: MapKind | null = null; onFrame: (() => void) | null = null;
  private canvas!: HTMLCanvasElement; private g!: CanvasRenderingContext2D; private room = new Room(); private seen = ''; private time = 0; private raf = 0; private dead = false; private W = 0; private H = 0; private X = 0; private Y = 0;
  private live = new Live(); private trouble = new PixelTrouble(); private owed = 0; private stood = ''; private half = TICK / 2; private lines = new Lines(); private bits = new Bits(); private moving = new Moving(); private show = new Show(); private sky = new Sky(); private cat: PixelCat | null = null; private bird: PixelBird | null = null; private rex = new PixelRex(); private calm = matchMedia('(prefers-reduced-motion: reduce)').matches; private lamb: PixelLamb | null = null; private near = new Map<number, Puppet>(); private step = 0; private beat = 0; private clock = 0; private turned = true; private home = { x0: 0, x1: 20, z0: 0, z1: 16 }; private traffic: { gone?: boolean; ax: number; dir: number; seed: number; s: number; v: number; k: number; c: number }[] = []; private far!: Outskirts; private laid = -1;
  engine = { runRenderLoop: (fn: () => void) => { const go = () => { if (this.dead) return; this.raf = requestAnimationFrame(go); fn(); }; this.raf = requestAnimationFrame(go); } };
  toys = { poke: (sim: Sim, sx: number, sy: number, _s: unknown, touch: boolean) => { const near = (p: { x: number; y: number; z: number } | null, r: number) => { if (!p) return false; const q = this.screenPos(p.x, p.y, p.z); return Math.hypot(q.x - sx, q.y - sy) < r * (touch ? 1.5 : 1); }; if (sim.pigeon && !sim.pigeon.go && near(sim.pigeon, 26)) { shoo(sim); return true; } if (near(sim.gold, 20)) { findGold(sim); return true; } if (this.cat && near(this.cat.pos, 24)) { const c = this.cat.pos; this.cat.purr(); petCat(sim, c.x, c.z); this.bits.heart(c.x, c.y + 0.4, c.z); return true; } return false; } };

  async init(canvas: HTMLCanvasElement, sim: Sim, _r: unknown, quality: 'low' | 'medium' | 'high') {
    this.canvas = canvas; this.sim = sim; this.quality = quality; canvas.style.imageRendering = 'pixelated'; canvas.style.background = '#16202e';
    this.g = canvas.getContext('2d', { alpha: false })!; this.cam = new RetroCam(canvas); this.measure(); this.cam.rot = this.bestSide(); this.frameHome(); await loadPics();
  }
  async warm() { this.frame(0); }
  dispose() { this.dead = true; cancelAnimationFrame(this.raf); this.cam?.dispose(); this.views.clear(); }
  adapt(_dt: number) { /* cheap enough everywhere */ } setQuality(q: 'low' | 'medium' | 'high') { this.quality = q; }
  setSim(sim: Sim) { this.sim = sim; this.views.clear(); this.bits.all.length = 0; this.cat = this.bird = this.lamb = null; this.rex = new PixelRex(); this.trouble = new PixelTrouble(); this.show = new Show(); this.moving = new Moving(); this.seen = ''; this.measure(); this.cam.rot = this.bestSide(); this.frameHome(); }
  looksOfPerson(p: Person, out = false) { return looksOfPerson(p, out); }

  private eye = new V3();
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
  followAgent(id: number) { this.cam.follow = () => { const v = this.views.get(id); return v ? v.pelvisWorld(this.eye) : null; }; if (this.cam.radius > 28) this.cam.radius = 20; }
  screenPos(x: number, y: number, z: number) { const p = this.cam.toScreen(x, y, z); return { ...p, visible: p.x > -40 && p.y > -40 && p.x < this.canvas.clientWidth + 40 && p.y < this.canvas.clientHeight + 40 }; }
  groundAt(sx: number, sy: number) { return this.cam.toFloor(sx, sy); }
  pick(sx: number, sy: number): Selection {
    let best: { id: number; d: number } | null = null; const q = this.cam.zoom, near = Math.max(18, 15 * q);
    for (const [id, v] of this.views) { if (!v.on) continue; const h = v.pelvisWorld(V), a = this.cam.toScreen(h.x, h.y, h.z), k = v.headWorld(V), b = this.cam.toScreen(k.x, k.y, k.z), d = Math.min(Math.hypot(a.x - sx, a.y - sy), Math.hypot(b.x - sx, b.y - sy)); if (d < near && (!best || d < best.d)) best = { id, d }; }
    if (best) return { kind: 'agent', id: best.id };
    const x = Math.floor(sx / q) + this.X, y = Math.floor(sy / q) + this.Y, R = this.room; if (x < 0 || y < 0 || x >= R.w || y >= R.h) return null; const i = R.id[y * R.w + x]; return i > 0 ? { kind: 'object', id: i } : i < 0 && i > -1e9 ? { kind: 'wall', id: -i - 2 } : null;
  }

  // ------------------------------------------------------------ one frame
  frame(dt: number) {
    const { sim, cam, g } = this, st = sim.st; this.time += dt; cam.update(dt);
    const dirt = st.objects.reduce((m, o) => m + (o.dirt > 0.6 ? o.id : 0), 0), tilt = st.walls.reduce((m, w) => m + Math.round((w.angle ?? 0) / 4), 0), key = `${sim.layoutVersion}|${sim.routeVersion}|${cam.rot}|${dirt}|${tilt}|${st.lot.owned.length}|${underfoot(st)}`;
    if (key !== this.seen) { this.seen = key; this.measure(); this.room.build(st, cam.rot, (id) => st.objects.find((o) => o.id === id)?.dirt ?? 0, underfoot(st)); this.lines.lay(sim); this.moving.lay(sim); this.turned = true; }
    const cw = this.canvas.clientWidth || 1, ch = this.canvas.clientHeight || 1, W = Math.ceil(cw / cam.zoom), H = Math.ceil(ch / cam.zoom); if (W !== this.W || H !== this.H) { this.W = this.canvas.width = W; this.H = this.canvas.height = H; this.canvas.style.width = `${W * cam.zoom}px`; this.canvas.style.height = `${H * cam.zoom}px`; }
    const o = cam.toScreen(0, 0, 0), R = this.room; this.X = R.ox - Math.round(o.x / cam.zoom); this.Y = R.oy - Math.round(o.y / cam.zoom); if (sim.rex && !sim.paused && !this.calm) { const k = sim.rex.shake * 3; this.X += Math.round(k * 0.7 * Math.sin(this.time * 47)); this.Y += Math.round(k * Math.sin(this.time * 61)); }
    g.imageSmoothingEnabled = false; g.globalAlpha = 1; if (R.laid !== this.laid) { this.laid = R.laid; this.far = new Outskirts(R.town); } const box = { x0: -R.ox, y0: -R.oy, x1: R.w - R.ox, y1: R.h - R.oy }; this.far.draw(g, cam.rot, this.X - R.ox, this.Y - R.oy, W, H, box); g.drawImage(R.canvas, -this.X, -this.Y);
    this.floorMarks();
    // what moves is drawn thirty times a second: between those nobody has gone further than a pixel. If the view itself is moving, every frame
    this.owed += dt; const here = `${this.X}|${this.Y}|${W}|${H}`; if (this.turned || here !== this.stood || this.owed >= 1 / 36) { this.people(this.owed); this.owed = 0; this.stood = here; } else g.drawImage(this.live.canvas, 0, 0);
    this.marks(); this.building(); this.evening(st.minute); this.sky.light(g, W, H); this.onFrame?.();
  }
  /** a floor area as a path on the picture */
  private area(x0: number, z0: number, x1: number, z1: number, y = 0) { const g = this.g; g.beginPath(); ([[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const).forEach(([x, z], i) => { const p = this.room.px(x, y, z); if (i) g.lineTo(p.x - this.X, p.y - this.Y); else g.moveTo(p.x - this.X, p.y - this.Y); }); g.closePath(); }
  /** The metre grid, with the zones or the plots for sale if you're looking at those. It lies on the ground: anything standing up is in front of it. */
  private sheet: { key: string; k: HTMLCanvasElement } | null = null;
  private laidOut() {
    const R = this.room, st = this.sim.st, mode = this.overlayMode, key = `${this.seen}|${mode}|${mode === 'zones' ? st.zones.join('') : ''}|${st.lot.owned.map(Number).join('')}`; if (this.sheet?.key === key) return this.sheet.k;
    const k = this.sheet?.k ?? document.createElement('canvas'); k.width = R.w; k.height = R.h; const under = k.getContext('2d')!;
    const bare = new ImageData(R.w, R.h), a = new Uint32Array(bare.data.buffer); for (let y = 0, i = 0; y < R.h; y++) { const z = (KD * (y + 0.5 - R.oy)) / HY; for (let x = 0; x < R.w; x++, i++) { const id = R.id[i]; if (R.d[i] < z + (id < 0 && id > -1e9 ? 0.75 : 0.1)) a[i] = 0xffffffff; } } under.putImageData(bare, 0, 0); under.globalCompositeOperation = 'source-in';
    const top = document.createElement('canvas'); top.width = R.w; top.height = R.h; const g = top.getContext('2d')!, area = (x0: number, z0: number, x1: number, z1: number) => { g.beginPath(); for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) { const p = R.px(x, 0, z); g.lineTo(p.x, p.y); } g.closePath(); };
    if (mode === 'zones') { g.globalAlpha = 0.5; for (let z = 0; z < st.lot.h; z++) for (let x = 0; x < st.lot.w; x++) if (isOwned(st, x, z)) { g.fillStyle = ZONE_BY_ID[st.zones[z * st.lot.w + x]]?.color ?? '#999'; area(x, z, x + 1, z + 1); g.fill(); } g.globalAlpha = 1; }
    if (mode === 'plots') { const n = st.lot.plotSize, w = plotsW(st); g.fillStyle = 'rgba(255,236,120,.5)'; g.strokeStyle = '#fff'; g.lineWidth = 2; for (let i = 0; i < st.lot.owned.length; i++) if (!st.lot.owned[i] && !st.lot.locked[i]) { const x = (i % w) * n, z = Math.floor(i / w) * n; area(x + 0.15, z + 0.15, x + n - 0.15, z + n - 0.15); g.fill(); g.stroke(); } }
    g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; g.beginPath(); const { x0, x1, z0, z1 } = this.home, l = (a: number, b: number, c: number, d: number) => { const p = R.px(a, 0, b), q = R.px(c, 0, d); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); }; for (let x = x0; x <= x1; x++) l(x, z0, x, z1); for (let z = z0; z <= z1; z++) l(x0, z, x1, z); g.stroke();
    under.drawImage(top, 0, 0); under.globalCompositeOperation = 'source-over'; this.sheet = { key, k }; return k;
  }
  private floorMarks() {
    const { g, sim } = this, st = sim.st;
    const grid = this.overlayMode !== 'none' || !!this.ghost || !!this.plan || !!this.rectPreview; if (grid) g.drawImage(this.laidOut(), -this.X, -this.Y);
    const s = this.selection ?? this.hover; if (s && s.kind !== 'agent') { const r = this.rectOf(s.kind, s.id); if (r) { g.setLineDash([4, 4]); g.lineDashOffset = -Math.floor(this.time * 8) % 8; g.lineWidth = 2; g.strokeStyle = this.selection ? '#ffef5a' : '#ffffff'; this.area(r.x0 - 0.05, r.z0 - 0.05, r.x1 + 0.05, r.z1 + 0.05); g.stroke(); g.setLineDash([]); } }
  }
  private rectOf(kind: 'object' | 'wall', id: number) { const st = this.sim.st; if (kind === 'object') { const o = st.objects.find((q) => q.id === id); return o ? objWorldRect(o, OBJ_BY_ID[o.type]) : null; } const w = this.sim.wall(id); return w ? wallWorldRect(w) : null; }

  private people(dt: number) {
    const { sim, live: L } = this, R = this.room, flow = sim.paused ? 0 : sim.speed; L.begin(R, this.X, this.Y, this.W, this.H);
    for (const id of this.views.keys()) if (!sim.byId.has(id)) this.views.delete(id);
    // ---------- everybody moves in small even steps
    // climbers and belayers go with the ropes on one beat, everybody else half way to the next, so no frame has it all to do
    let go = 0, off = 0; this.step += dt; this.half += dt; this.clock += Math.min(dt, 0.12) * flow; if (this.step >= TICK) { go = Math.min(this.step, 0.12); this.step %= TICK; this.beat++; } if (this.half >= TICK) { off = Math.min(this.half, 0.12); this.half %= TICK; }
    const world: CharacterWorld = { wall: (id) => sim.wall(id), agent: (id) => sim.byId.get(id), hips: (id) => this.views.get(id)?.pelvisWorld(new V3()) ?? null, time: this.clock, floor: (x, z) => sim.nav.heightAt(x, z), layout: sim.layoutVersion, solid: (id) => solidsOf(sim.st, id, (x, z) => isOwned(sim.st, x, z)) };
    const beat = dt * flow; this.sky.step(Math.min(dt, 0.05), sim); this.sky.floor(L, R, dt, sim.footfall, this.map); this.sky.leak(L, R, sim); this.moving.step(Math.min(beat, 0.25), sim, this.views, this.bits); this.moving.under(L, R); this.moving.belts(L, R, sim);
    this.near.clear();
    for (const a of sim.agents) {
      let v = this.views.get(a.id); if (v && (v.swim !== !!a.swim || v.outdoors !== outdoors(a))) v = undefined;
      if (!v) { v = new Puppet(looksOf(sim, a), a.id); v.swim = !!a.swim; v.outdoors = outdoors(a); const g = playerOf(a.guest)?.axe, w = (a.ai as { person?: Person }).person; if (g) v.axe = axeKey(g); if (w) v.ability = Math.min(1, w.ability / 12); this.views.set(a.id, v); }
      v.on = a.visible && !a.curtain; if (!v.on) { if (v.spr) { v.away(); v.spr = null; } continue; }
      // people out of sight are only worked out now and then
      const p = R.px(a.x, a.y, a.z), seen = p.x > this.X - 90 && p.x < this.X + this.W + 90 && p.y > this.Y - 90 && p.y - 260 < this.Y + this.H, idle = v.spr && !seen, roped = !!a.climb || a.anim === 'belay', now = roped ? go : off, at = roped ? this.step : this.half;
      if (!v.spr || (now && (!idle || (this.beat + a.id) % 6 === 0))) { v.tick(v.spr ? now * flow * (idle ? 6 : 1) : 0, a, world); if (seen || !v.spr) v.paint(R.turn, a); } else if (this.turned && seen) v.paint(R.turn, a);
      if (!seen) continue; this.near.set(a.id, v); if (a.anim === 'munched') continue; // only their legs show, and those are drawn with the T. rex
      const k = flow ? Math.min(1, at / TICK) : 1, x = v.was.x + (v.pin.x - v.was.x) * k, y = v.was.y + (v.pin.y - v.was.y) * k, z = v.was.z + (v.pin.z - v.was.z) * k, q = R.px(x, y, z);
      const low = a.y < 0.6 && !(a.climb && !GROUND_PHASES.has(a.climb.phase)); if (low) L.under(R.px(x, a.y + 0.02, z), 8);
      L.put(v.spr!, Math.round(q.x), Math.round(q.y), q.d);
    }
    this.turned = false; if (go) this.lines.step(sim, this.near, go * flow);
    this.lines.draw(L, R, dt * (flow ? 1 : 0)); this.cars(dt * Math.min(3, flow)); this.pets(Math.min(beat, 0.2), dt); this.rex.draw(L, R, Math.min(beat, 0.2), sim, this.views, this.bits); this.trouble.draw(L, R, Math.min(beat, 0.2), sim, this.bits); this.show.step(Math.min(beat, 0.2), sim, this.views, this.bits); this.show.draw(L, R, sim, this.home);
    this.moving.over(L, R, dt); this.bits.step(Math.min(beat, 0.1)); this.bits.draw(L, R); this.sky.draw(L, R, this.home); L.end(this.g);
  }
  private pets(dt: number, real: number) {
    const { sim, live: L } = this, R = this.room, st = sim.st, t = town(st), { x0, x1, z0, z1 } = this.home;
    if (t.cat && !this.cat) { const c = sim.nav.nearestWalkable((x0 + x1) / 2, (z0 + z1) / 2, 14); if (c) this.cat = new PixelCat({ x: (c[0] + 0.5) * NAV_RES, z: (c[1] + 0.5) * NAV_RES }); } if (!t.cat) this.cat = null;
    if (this.cat) { this.cat.step(dt, sim); this.cat.draw(L, R, real); }
    const p = sim.pigeon; if (!p) this.bird = null; else { this.bird ??= new PixelBird(new V3((x0 + x1) / 2, 2.4, z1)); this.bird.step(dt, p); this.bird.draw(L, R, real); }
    if (t.lamb !== undefined && t.lamb >= st.day) { const lead = friendAgent(sim, 'puffer'); this.lamb ??= new PixelLamb(lead && lead.anim !== 'climb' ? { x: lead.x + 0.5, z: lead.z + 0.5 } : entrancePoints(st).inside); const l = this.lamb; l.step(dt, lead, (x, z) => sim.nav.heightAt(x, z), () => sim.sound('baa', l.x, l.z)); l.draw(L, R, real); } else this.lamb = null;
  }
  /** a golden carabiner waiting to be found, and an arrow over whoever is picked */
  private marks() {
    const { sim, g } = this, R = this.room;
    const dot = (p: { x: number; y: number; z: number }, rows: string[], pal: Record<string, string>) => { const q = R.px(p.x, p.y, p.z), x0 = Math.round(q.x) - this.X - (rows[0].length >> 1), y0 = Math.round(q.y) - this.Y - rows.length; rows.forEach((r, j) => [...r].forEach((k, i) => { if (pal[k]) { g.fillStyle = pal[k]; g.fillRect(x0 + i, y0 + j, 1, 1); } })); };
    if (sim.gold && (this.time * 2) % 1 < 0.8) dot(sim.gold, ['..kkkk..', '.kyyyyk.', 'kyk..kyk', 'kyk..kwk', 'kyk..kyk', '.kyyyyk.', '..kkkk..'], { k: '#6b4a08', y: '#ffd32e', w: '#fff7c8' });
    const s = this.selection?.kind === 'agent' ? this.views.get(this.selection.id) : null; if (s?.on) { const h = s.headWorld(V), q = R.px(h.x, h.y + 0.46, h.z), x = Math.round(q.x) - this.X, y = Math.round(q.y) - this.Y - Math.round(Math.abs(Math.sin(this.time * 5)) * 4); for (let i = 0; i < 6; i++) { g.fillStyle = '#7a4d00'; g.fillRect(x - 6 + i, y - 8 + i, 13 - i * 2, 1); if (i < 5) { g.fillStyle = '#ffe14a'; g.fillRect(x - 5 + i, y - 8 + i, 11 - i * 2, 1); } } }
  }
  /** traffic on the ring of roads; the side road gives way to anything about to cross in front of it */
  private cars(dt: number) {
    const { RX0, RX1, RZ0, RZ1, X0, Z0, Z1 } = kerbs(this.room.town.plot), h = ROAD / 2, T = this.traffic; if (!T.length) for (const [ax, dir, seed] of [[0, -1, 311], [0, 1, 402], [0, -1, 518], [1, 1, 640]]) T.push({ ax, dir, seed, s: hash2(seed, 2), v: 6.5 + 2.5 * hash2(seed, 3), k: Math.floor(hash2(seed, 12) * 4), c: PAINTS[Math.floor(hash2(seed, 14) * PAINTS.length)] });
    const line = [Z1 + h - 1.7, Z1 + h + 1.7, Z0 - h + 1.6, X0 - h - 1.6], from = (i: number) => (i < 3 ? RX0 : RZ0) - 60, to = (i: number) => (i < 3 ? RX1 : RZ1) + 60, pos = (i: number) => { const s = T[i].s, a = from(i), b = to(i); return T[i].dir > 0 ? a + s * (b - a) : b - s * (b - a); };
    // with a T. rex about, the road out front empties and nothing comes down it until it has gone
    const shut = this.sim.rex; T.forEach((c, i) => {
      if (i < 2) { if (shut) { const x = pos(i), o = c.dir > 0 ? to(i) - x : x - from(i); if (c.gone || o < 30 || [shut, shut.lorry].some((q) => q && Math.abs(q.z - line[i]) < 3 && (q.x - x) * c.dir > -8 && (q.x - x) * c.dir < 14)) { c.gone = true; c.s = 0; return; } } else c.gone = false; }
      const p = pos(i); if (!(c.ax && T.some((o, j) => { if (o.ax) return false; const gap = line[j] - p, away = (line[i] - pos(j)) * o.dir; return gap > 3.5 && gap < 6.5 && away > -5 && away < 16; }))) c.s = (c.s + (dt * c.v) / (to(i) - from(i))) % 1;
      const rot = c.ax ? 0 : c.dir > 0 ? 1 : 3, x = c.ax ? line[i] : p, z = c.ax ? p : line[i], f = frontDir(rot), t = (c.ax ? f.z : f.x) === c.dir ? rot : (rot + 2) % 4, s = carPic(c.k, facing(t, this.room.turn), c.c); if (!s) return; const q = this.room.px(x, 0, z); if (q.x + 120 < this.X || q.x - 120 > this.X + this.W || q.y + 90 < this.Y || q.y - 120 > this.Y + this.H) return; this.live.put(s, Math.round(q.x), Math.round(q.y), q.d);
    });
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
  /** dark comes down outside and the lamps, the windows across the road and the gym's own lights take over */
  private dusk = false;
  private evening(m: number) {
    const k = Math.min(1, clamp((m - 18.5 * 60) / 150, 0, 1) + clamp((7.2 * 60 - m) / 60, 0, 1)); if (k <= 0) { if (this.dusk) { this.dusk = false; this.far.day(); this.room.day(); } return; } this.dusk = true; const { g, room: R, W, H } = this; g.globalAlpha = k;
    this.far.draw(g, this.cam.rot, this.X - R.ox, this.Y - R.oy, W, H, { x0: -R.ox, y0: -R.oy, x1: R.w - R.ox, y1: R.h - R.oy }, true); g.drawImage(R.night, -this.X, -this.Y); g.globalAlpha = 1;
  }

  // ------------------------------------------------------------ pictures for the menus and the scrapbook
  studio = (() => {
    const done = new Map<string, string>(); return { have: (k: string) => done.get(k), step() { /* drawn at once */ }, dispose() { /* nothing to let go of */ },
      ask: (key: string, look: () => Appearance, mood: number, tell: (s: string) => void) => { let u = done.get(key); if (!u) { u = bustUrl(look(), mood); done.set(key, u); } const got = u; queueMicrotask(() => tell(got)); return () => { /* already told */ }; } };
  })();
  photo(s: { x: number; y: number; z: number }, w = 480, h = 300) { const c = this.cam, was = { t: { ...c.target }, r: c.radius }; c.target = { x: s.x, y: s.y - 0.6, z: s.z }; c.radius = 14; this.frame(0); const out = this.shoot(w, h); c.target = was.t; c.radius = was.r; this.frame(0); return out; }
  shoot(w = 480, h = 300) { const k = document.createElement('canvas'), s = this.canvas; k.width = w; k.height = h; const g = k.getContext('2d')!, r = Math.max(w / s.width, h / s.height), dw = s.width * r, dh = s.height * r; g.imageSmoothingEnabled = false; g.drawImage(s, (w - dw) / 2, (h - dh) / 2, dw, dh); return k.toDataURL('image/jpeg', 0.85); }
}

const KEEPSTILL: CharacterWorld = { wall: () => undefined, agent: () => undefined, time: 0.4 };
/** head and shoulders, for the menus */
