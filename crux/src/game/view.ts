// GameView: connects the simulation to the 3D scene. Owns the engine, camera,
// world renderers, character views (with distance LOD), ropes, selection
// highlights, build ghosts and input picking.
import { lidOpening, lidShutting } from '../content/laptop';
import { stripOf } from '../climbing/routes';
import { forgetModels } from '../world/models';
import { forgetGloss, setGloss } from '../engine/bounce';
import { wallBrands } from '../sim/sponsors';
import type { Body } from '../world/dropZones';
import { HeatMap } from '../world/heatmap';
import { LeakView } from '../world/leak';
import { Falling } from '../world/weather';
import { forgetLight, ground } from '../engine/gi';
import { WEATHER } from '../content/town';
import { town } from '../sim/town';
import type { MapKind } from '../sim/footfall';
import { Color3, Matrix, Mesh, MeshBuilder, PBRMaterial, StandardMaterial, TransformNode, Vector3, type AbstractEngine } from '@babylonjs/core';
import { Contact } from '../engine/contact';
import { createEngine } from '../engine/engine';
import { setupScene, type SceneRig } from '../engine/sceneSetup';
import { CameraController, DOLLY } from '../engine/camera';
import { CELLS, farFor } from '../world/thin';
import { createMaterials, type MatLib } from '../engine/materials';
import { Ropes } from '../world/ropes';
import { Effects } from '../world/fx';
import { EventDressing } from '../world/eventDressing';
import { Occasions } from '../world/occasions';
import { Toys } from '../world/toys';
import { theme } from '../sim/play';
import { WallRenderer } from '../world/wallRenderer';
import { BuildingRenderer } from '../world/building';
import { PropRenderer, clutter } from '../world/props';
import { Studio } from './studio';
import { CharacterView } from '../character/characterView';
import { dressUp, hiVis, friendAppearance, generateAppearance, swimwear } from '../character/appearance';
import type { Sim } from '../sim/sim';
import type { Person } from '../sim/types';
import { GROUND_PHASES, type Agent } from '../sim/agentTypes';
import type { ClimbSession } from '../sim/agentTypes';
import { OBJ_BY_ID } from '../content/objects';
import { WALL_BY_ID } from '../content/walls';
import { wallBase, wallFootprint, wallFrame } from '../climbing/wallFrame';
import { localToWorldXZ, rotYaw } from '../climbing/wallGeometry';
import type { Plan } from '../sim/planning';
import { worldToLocalXZ } from '../climbing/wallGeometry';
import { solidsOf } from '../climbing/elbowRoom';
import { bagSpots, canPlaceObject, canPlaceWall, isOwned, objWorldRect, wallWorldRect } from '../sim/layout';
import { DAY_CLOSE } from '../sim/types';
import { V3 } from '../util/math';
import { lampsOf, glossOf, voxelise } from '../world/lightScene';
import { ACT_BY_ID, actFiles, axeKey, playerOf, starAppearance } from '../content/acts';
import { loadStars, starKit } from '../character/starParts';
import { GUESTS, ROLE_BY_ID } from '../content/progression';

export type Selection = { kind: 'agent'; id: number } | { kind: 'object'; id: number } | { kind: 'wall'; id: number } | null;

export interface Ghost { kind: 'object' | 'wall'; type: string; x: number; z: number; rot: number; width?: number; moveId?: number }

const HERO_TILT = 1.2;

/** still dressed for the street: jackets come off with the shoes */
/** friends and famous climbers keep their jackets on until it is time to climb */
const outdoors = (a: Agent) => !!((a.ai as any).person?.friend || (a.guest && GUESTS[a.guest])) && a.shoes === 'street' && !a.climb;

export class GameView {
  engine!: AbstractEngine;
  rig!: SceneRig;
  cam!: CameraController;
  mats!: MatLib;
  walls!: WallRenderer;
  building!: BuildingRenderer;
  props!: PropRenderer;
  views = new Map<number, CharacterView>();
  sim!: Sim;
  selection: Selection = null;
  hover: { x: number; z: number } | null = null;
  ghost: Ghost | null = null;
  /** a whole plan being positioned: blueprint, wall run or row */
  plan: Plan | null = null;
  private ghostOk!: StandardMaterial;
  private ghostBad!: StandardMaterial;
  private layoutSeen = -1;
  private routeSeen = -1;
  private stockSeen = -1;
  ropes!: Ropes;
  fx!: Effects;
  private dressing!: EventDressing; occasions!: Occasions; toys!: Toys;
  private fxSeen = new Map<number, string>();
  private partySeen = new WeakMap<object, number>();
  /** soft contact shadow under every grounded person (one thin-instanced draw) */
  private feet: Mesh | null = null;
  private feetBuf = new Float32Array(16 * 64);
  private footTmp = new V3();
  private selBox: Mesh | null = null;
  quality: 'low' | 'medium' | 'high' = 'medium';
  kind: string = '';
  fps = 60;
  /** advance everything but skip drawing (used when stepping through animation by hand) */
  dry = false;
  fullDetail = false;
  onFrame: (() => void) | null = null;
  private time = 0;
  private createdThisFrame = 0;
  overlayMode: 'none' | 'zones' | 'plots' = 'none';
  /** coloured floor map on show, if any */
  map: MapKind | null = null;
  private heat!: HeatMap; private falling!: Falling; private leak!: LeakView; private partyN = 0;
  /** flat rectangle preview (zone painting, partition edges, plot purchase) */
  rectPreview: { x0: number; z0: number; x1: number; z1: number; ok: boolean; h?: number } | null = null;
  private rectMesh: Mesh | null = null;
  private overlaySeen = '';
  private litSeen = '';

  async init(canvas: HTMLCanvasElement, sim: Sim, prefer: 'auto' | 'webgl', quality: 'low' | 'medium' | 'high') {
    const { engine, kind } = await createEngine(canvas, prefer);
    this.engine = engine; this.kind = kind; this.studio = new Studio(engine);
    this.rig = setupScene(engine);
    const scene = this.rig.scene;
    this.cam = new CameraController(scene, canvas);
    this.mats = createMaterials(scene);
    this.walls = new WallRenderer(scene, this.mats, this.rig.shadow);
    this.building = new BuildingRenderer(scene, this.mats, this.rig.shadow);
    this.props = new PropRenderer(scene, this.rig.shadow, this.mats);
    this.quality = quality;
    this.rig.setQuality(quality, this.cam.cam);
    this.building.fullStreet = quality !== 'low';
    this.ghostOk = new StandardMaterial('ghostOk', scene); this.ghostOk.diffuseColor = new Color3(0.3, 0.9, 0.5); this.ghostOk.emissiveColor = new Color3(0.1, 0.4, 0.2); this.ghostOk.alpha = 0.45;
    this.ghostBad = new StandardMaterial('ghostBad', scene); this.ghostBad.diffuseColor = new Color3(0.95, 0.3, 0.25); this.ghostBad.emissiveColor = new Color3(0.5, 0.1, 0.1); this.ghostBad.alpha = 0.45;
    this.ropes = new Ropes(scene, this.rig.shadow);
    this.fx = new Effects(scene);
    this.heat = new HeatMap(scene); this.falling = new Falling(scene); this.leak = new LeakView(scene, this.rig.shadow);
    this.dressing = new EventDressing(scene, this.mats, this.rig.shadow);
    this.toys = new Toys(scene, this.mats, this.rig.shadow, (x, y, z) => this.fx.puff(x, y, z, 4, 0.12, 0.5));
    this.occasions = new Occasions(scene, this.mats, this.rig.shadow, (x, y, z) => this.fx.puff(x, y, z, 3, 0.25, 0.7));
    this.walls.brandFor = (id) => wallBrands(this.sim.st).get(id) ?? null;
    this.walls.onHit = (kind, x, y, z, k) => { if (kind === 'pool') this.fx.splash(x, y, z, k); else if (kind === 'pit') this.fx.puff(x, y + 0.2, z, 10, 0.8, 0.4); };
    this.props.lid = (id, side) => {
      const d = this.sim.desks.get(id), a = this.sim.byId.get((side ? d?.b : d)?.staff ?? -1); if (a?.anim !== 'deskStaff') return 0;
      return a.animVar === 2 ? lidOpening(a.animT) : a.animVar === 3 ? lidShutting(a.animT) : 1;
    };
    this.props.busy = (id, spot = 0) => { const o = this.sim.st.objects.find((q) => q.id === id), who = o && this.sim.reservations.get(this.sim.spotKey(o, spot)), a = who !== undefined ? this.sim.byId.get(who) : undefined; return !!a && (a.anim === 'tread' || a.anim === 'ring' || !!a.curtain); };
    this.walls.onBuilt = (w) => { const r = wallWorldRect(w); for (let i = 0; i < 7; i++) this.fx.puff(r.x0 + ((i + 0.5) / 7) * (r.x1 - r.x0), 0.2, r.z0 + ((i * 3 % 7 + 0.5) / 7) * (r.z1 - r.z0), 12, 1, 0.5); };
    this.props.onBuilt = (x, z, w, d) => { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.fx.puff(x + i * w * 0.45, 0.1, z + j * d * 0.45, 9, 0.5, 0.3); };
    this.setSim(sim);
    const fit = () => { engine.resize(); this.cam.fitScreen(); };
    window.addEventListener('resize', fit); window.visualViewport?.addEventListener('resize', fit);
    fit(); this.frameHome();
  }

  /** The building's outline: what "home" frames, and how far the camera may roam. */
  private measure() {
    const st = this.sim.st;
    let x0 = st.lot.w, x1 = 0, z0 = st.lot.h, z1 = 0;
    for (let z = 0; z < st.lot.h; z++) for (let x = 0; x < st.lot.w; x++) if (st.lot.owned[Math.floor(z / st.lot.plotSize) * Math.floor(st.lot.w / st.lot.plotSize) + Math.floor(x / st.lot.plotSize)]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z0 = Math.min(z0, z); z1 = Math.max(z1, z + 1); }
    this.home = { x0, x1, z0, z1 };
    this.cam.bounds = { minX: x0, maxX: x1, minZ: z0, maxZ: z1 };
  }

  setSim(sim: Sim) {
    this.sim = sim;
    for (const v of this.views.values()) v.dispose();
    this.views.clear();
    this.dressing?.dispose(); this.occasions?.reset(); this.toys?.reset();
    this.layoutSeen = -1; this.routeSeen = -1; this.litSeen = ''; this.props.reset(); this.walls.reset(); this.building.dressing.reset();
    const st = sim.st;
    this.measure();
    this.frameHome();
  }

  private home = { x0: 0, x1: 20, z0: 0, z1: 16 };
  /** Hero framing: low three-quarter view into the far corner, building filling the frame. */
  frameHome() {
    const { x0, x1, z0, z1 } = this.home, tall = this.engine.getAspectRatio(this.cam.cam) < 0.9;
    this.cam.alpha = 2.32; this.cam.beta = tall ? 1.02 : HERO_TILT;
    this.cam.fitBox(x0, x1, z0, z1, 9, this.engine.getAspectRatio(this.cam.cam), tall ? 0.9 : x1 - x0 > 22 ? 0.93 : 0.84);
    this.cam.focusHeight = 4.7;
    this.cam.cam.alpha = this.cam.alpha; this.cam.cam.beta = this.cam.beta; this.cam.cam.radius = this.cam.radius * DOLLY;
    this.cam.cam.target.copyFrom(this.cam.target); this.cam.cam.target.y = this.cam.focusHeight;
  }

  setQuality(q: 'low' | 'medium' | 'high') { this.quality = q; this.rig.setQuality(q, this.cam.cam); }

  /** Draw quietly until every material and texture is in, so the loading screen lifts on a finished picture. */
  async warm(limit = 15000) {
    const t = performance.now(), sc = this.rig.scene;
    for (let n = 0; performance.now() - t < limit; ) {
      this.frame(0);
      await new Promise((r) => setTimeout(r, 30));
      if (this.engine.isDisposed) return;
      n = sc.isReady(false) && !sc.isLoading && !this.rig.gi?.busy ? n + 1 : 0;
      if (n > 3) break;
    }
    forgetModels();
  }

  private slow = 0; private quick = 0; private retries = 2;
  /** If the machine can't keep up, draw a little coarser rather than stutter, and sharpen again once it can. */
  adapt(dt: number) {
    const fps = this.engine.getFps(), base = this.rig.baseScale, now = this.rig.scale, cam = this.cam.cam;
    this.slow = document.hidden || fps > 32 ? 0 : fps < 26 ? this.slow + dt : this.slow;
    this.quick = !document.hidden && fps > 52 && now < base - 0.01 ? this.quick + dt : 0;
    if (this.slow > 4 && this.rig.lighten(this.cam.cam)) this.slow = 0;
    else if (this.slow > 4 && now > base / 1.3 + 0.01) { this.slow = 0; this.rig.setScale(Math.max(base / 1.3, now / 1.1), cam); }
    else if (this.quick > 12 && this.retries > 0) { this.quick = 0; this.retries--; this.rig.setScale(Math.min(base, now * 1.1), cam); }
  }

  frame(dt: number) {
    const sim = this.sim;
    const st = sim.st;
    this.time += dt * sim.speed * (sim.paused ? 0 : 1);
    if (this.layoutSeen !== sim.layoutVersion) {
      this.layoutSeen = sim.layoutVersion;
      this.measure();
      this.building.rebuild(st);
      const { x, z, span } = this.building.shadowBounds;
      this.rig.frameShadows(x, z, span);
      this.props.sync(st.objects);
      this.walls.markHoldsDirty();
      this.walls.sync(st.walls);
      this.scatter();
      this.overlaySeen = '';
    }
    if (this.stockSeen !== sim.stockVersion) { this.stockSeen = sim.stockVersion; this.props.restock(st.objects); }
    this.props.step(Math.min(dt, 0.05));
    this.walls.step(Math.min(dt, 0.05));
    if (this.routeSeen !== sim.routeVersion) { this.routeSeen = sim.routeVersion; this.walls.markHoldsDirty(); this.walls.sync(st.walls); }
    const ov = this.overlayMode + sim.layoutVersion + (this.ghost || this.plan || this.rectPreview ? 'g' : '');
    if (ov !== this.overlaySeen) {
      this.overlaySeen = ov;
      this.building.showZones(st, this.overlayMode === 'zones');
      this.building.showPlots(st, this.overlayMode === 'plots');
      this.building.showGrid(st, this.overlayMode !== 'none' || !!this.ghost || !!this.plan || !!this.rectPreview);
    }
    // camera & cutaway
    this.cam.update(dt);
    const c = this.cam.cam;
    this.rig.fitShadows(c.radius);
    this.building.applyCutaway(Math.cos(c.alpha), Math.sin(c.alpha));
    // bounced light follows the layout and whichever walls are standing
    const lit = sim.layoutVersion + '|' + this.building.shellKey;
    if (this.rig.gi && lit !== this.litSeen) { this.litSeen = lit; this.rig.relight(voxelise(st, this.building.height, this.building.shellKey), lampsOf(st, this.building.height)); setGloss(this.rig.scene, st.lot.w, st.lot.h, glossOf(st)); }
    this.rig.gi?.step(5);
    this.reflect();
    // time of day
    const minute = st.minute;
    this.weather(dt);
    this.rig.setTimeOfDay(Math.min(minute, DAY_CLOSE + 60));
    const night = this.rig.night;
    this.building.setNight(night);
    this.building.beams.set(this.rig.beam);
    this.building.street.update(dt * (sim.paused ? 0 : Math.min(3, sim.speed)));
    // characters
    this.syncCharacters(dt * (sim.paused ? 0 : sim.speed));
    const step = dt * (sim.paused ? 0 : sim.speed);
    this.updateRopes(step);
    this.updateEffects(step);
    this.occasions.step(step, sim);
    this.toys.step(step, sim, { ...this.home, h: this.building.height - 0.35 });
    this.dressing.update(sim, step, (id) => { const v = this.views.get(id); return v && v.root.isEnabled() ? v.pelvisWorld(new V3()) : null; });
    this.updateGhost();
    this.updateSelection();
    this.updateRect();
    this.onFrame?.();
    if (!this.dry) { this.studio.step(); this.rig.scene.render(); }
    this.fps = this.engine.getFps();
  }

  /** Sky, wet ground, rain and snow ease towards today's weather. */
  private weather(dt: number) {
    const w = WEATHER[town(this.sim.st).weather[0]], snow = w.id === 'snow', first = this.time === 0 || dt === 0, k = first ? 1 : Math.min(1, dt * 0.6);
    const to = (a: number, b: number) => a + (b - a) * k;
    this.rig.grey = to(this.rig.grey, w.grey); ground.wet = to(ground.wet, snow ? 0.55 : w.wet); ground.snow = to(ground.snow, snow ? 0.92 : w.id === 'frost' ? 0.3 : 0);
    this.falling.step(Math.min(dt, 0.05), w.wet ? (w.id === 'storm' ? 1 : 0.75) : 0, snow, this.rig.night, this.home);
    const l = town(this.sim.st).leak; this.leak.step(Math.min(dt, 0.05), l ? { x: l.x, y: this.sim.nav.heightAt(l.x, l.z), z: l.z, bucket: !!l.bucket } : null, w.wet === 1);
    this.heat.step(dt, this.sim.footfall, this.map);
    const p = this.sim.party; if (p && p.n !== this.partyN) { this.partyN = p.n; this.fx.confetti(p.x, 2.2, p.z, 200); }
  }

  private mirrorSeen = '';
  /** Refresh what shiny surfaces reflect when the layout settles, and again as day turns to night. */
  private reflect() {
    if (!this.rig.gi || this.rig.gi.busy) return;
    const key = this.litSeen + '|' + Math.round(this.rig.night * 2) + Math.round(this.rig.grey * 2) + this.quality;
    if (key === this.mirrorSeen) return;
    this.mirrorSeen = key;
    const { x0, x1, z0, z1 } = this.home, H = this.building.height;
    const people = new Set([...this.views.values()].map((v) => v.root));
    const list = () => this.rig.scene.meshes.filter((m) => {
      if (!m.isEnabled() || !m.isVisible || !m.material || m.name === 'sky' || m.name === 'mirrorOnly' || m.material.name === 'contact' || m.material.disableDepthWrite) return false;
      let p: any = m; while (p.parent) p = p.parent;
      return !people.has(p) && m.getTotalVertices() > 0;
    });
    this.rig.sky.capture(this.quality === 'low' ? 64 : this.quality === 'high' ? 256 : 128, [(x0 + x1) / 2, 2.2, (z0 + z1) / 2], [x0, 0, z0], [x1, H, z1], list);
  }

  private syncCharacters(dt: number) {
    const sim = this.sim;
    const camPos = this.cam.cam.position;
    const world = { wall: (id: number) => sim.wall(id), agent: (id: number) => sim.byId.get(id), hips: (id: number) => this.views.get(id)?.pelvisWorld(new V3()) ?? null, time: this.time, shadow: this.rig.shadow, floor: (x: number, z: number) => sim.nav.heightAt(x, z), layout: sim.layoutVersion, solid: (id: number) => solidsOf(sim.st, id, (x, z) => isOwned(sim.st, x, z)) };
    this.createdThisFrame = 0;
    // everyone moves every frame unless the gym is very busy or the machine is struggling
    const far = (this.quality === 'low' ? 34 : this.fps < 38 ? 30 : sim.agents.length > 110 ? 45 : 70) * DOLLY;
    this.walls.lookFrom(camPos.x, camPos.y, camPos.z, this.fullDetail);
    for (const e of sim.events) if (e.guestId) void loadStars([e.guestId]);
    for (const e of sim.events) if (e.act && ACT_BY_ID[e.act]) void loadStars(actFiles(ACT_BY_ID[e.act])); // tonight's act: fetched once, while the doors open
    const seen = new Set<number>();
    for (const a of sim.agents) {
      seen.add(a.id);
      let v = this.views.get(a.id);
      if (v && (v.swim !== !!a.swim || v.outdoors !== outdoors(a) || (v.plain && starKit(v.plain)))) { v.dispose(); this.views.delete(a.id); v = undefined; } // back out of the cubicle in something else
      if (!v) {
        // one new arrival a frame, so a crowd at the door never causes a stutter (a few at once while the gym is loading)
        if (this.createdThisFrame >= (this.time < 1.5 || this.dry ? 3 : 1)) continue;
        const nv = this.makeView(a);
        if (!nv) continue;
        v = nv;
        this.views.set(a.id, v);
        this.createdThisFrame++;
      }
      const d = Math.hypot(a.x - camPos.x, a.y - camPos.y, a.z - camPos.z);
      const lod = this.fullDetail ? 0 : d > far * 1.8 ? 2 : d > far ? 1 : 0;
      v.root.setEnabled(a.visible);
      if (!a.visible) { v.away(); continue; }
      v.detail(this.fullDetail || this.selection?.kind === 'agent' && this.selection.id === a.id ? 0 : d > farFor(CELLS[1]) ? 2 : d > farFor(CELLS[0]) ? 1 : 0);
      v.update(dt, a, world, lod);
      v.root.position.y -= this.building.dropAt(a.x, a.z);
      v.setOutline(this.selection?.kind === 'agent' && this.selection.id === a.id);
    }
    for (const [id, v] of this.views) if (!seen.has(id)) { v.dispose(); this.views.delete(id); }
    this.updateFootShadows();
  }

  private updateFootShadows() {
    if (!this.feet) {
      const c = new Contact();
      c.oval(0, 0, 0, 1, 1, 0.5);
      const holder = new TransformNode('footShadows', this.rig.scene);
      const m = c.build(holder);
      const mat = new StandardMaterial('footShadowMat', this.rig.scene);
      mat.disableLighting = true; mat.backFaceCulling = false; mat.emissiveColor = Color3.White();
      mat.disableDepthWrite = true; mat.zOffset = -2;
      m.material = mat;
      m.alwaysSelectAsActiveMesh = true;
      this.feet = m;
    }
    let n = 0;
    const p = this.footTmp;
    for (const a of this.sim.agents) {
      if (!a.visible) continue;
      const v = this.views.get(a.id);
      if (!v) continue;
      if (a.anim === 'climb' && a.climb && !GROUND_PHASES.has(a.climb.phase)) continue; // on the wall
      v.pelvisWorld(p);
      const sitting = a.anim === 'sit' || a.anim === 'eat' || a.anim === 'matsit' || a.anim === 'desk';
      const k = sitting ? 0.42 : 0.3;
      if ((n + 1) * 16 > this.feetBuf.length) { const b = new Float32Array(this.feetBuf.length * 2); b.set(this.feetBuf); this.feetBuf = b; }
      const o = n * 16, f = this.feetBuf;
      f.fill(0, o, o + 16);
      f[o] = k; f[o + 5] = 1; f[o + 10] = k * 0.85; f[o + 15] = 1;
      f[o + 12] = p.x; f[o + 13] = Math.max(0, a.y) + 0.018 - this.building.dropAt(a.x, a.z); f[o + 14] = p.z;
      n++;
    }
    this.feet.thinInstanceSetBuffer('matrix', this.feetBuf.subarray(0, Math.max(1, n) * 16), 16, false);
    this.feet.thinInstanceCount = n;
  }

  private makeView(a: Agent) {
    const ai = a.ai as any;
    const ap = this.looksOf(a), v = new CharacterView(this.rig.scene, ap, a.id, this.rig.shadow);
    { const axe = playerOf(a.guest)?.axe; if (axe) v.axe = axeKey(axe); }
    if (ap.star && !starKit(ap.star)) { v.plain = ap.star; void loadStars([ap.star]); } // here before their own model was: they change as soon as it arrives
    v.swim = !!a.swim; v.outdoors = outdoors(a);
    v.ability = ai.person ? Math.min(1, ai.person.ability / 12) : 0.6;
    return v;
  }
  looksOfPerson(p: Person, out = false) { return p.friend ? friendAppearance(p.friend, out) : generateAppearance(p.appearanceSeed, { female: p.female, age: p.age }); }
  /** What somebody in the gym looks like today. */
  looksOf(a: Agent) {
    const sim = this.sim, ai = a.ai as any;
    let ap;
    const famous = a.guest ? starAppearance(a.guest, outdoors(a)) : null;
    if (famous) ap = famous;
    else if (ai.staff) ap = ai.staff.appearance ?? generateAppearance(ai.staff.id * 13 + 5, { staffColor: ROLE_BY_ID[ai.staff.role].color });
    else ap = this.looksOfPerson(ai.person, outdoors(a));
    const day = a.kind === 'customer' && !a.guest && !ai.person?.friend ? theme(sim.st) : undefined;
    if (day) ap = dressUp(ap, day, ai.person?.age ?? 30);
    if (ai.visit?.trip && (ai.person?.age ?? 99) < 13) ap = hiVis(ap);
    if (a.swim) ap = swimwear(ap);
    return ap;
  }

  /** kit left lying at the front corners of each mat */
  private mess: Mesh | null = null;
  private scatter() {
    this.mess?.dispose();
    const spots = bagSpots(this.sim.st);
    this.mess = clutter(this.rig.scene, this.mats, spots);
    if (this.mess) this.rig.shadow.addShadowCaster(this.mess);
  }

  private updateRopes(dt: number) {
    this.walls.setClipped(this.ropes.update(this.sim, this.views, dt));
    const using = new Map<number, ClimbSession>();
    for (const a of this.sim.agents) if (a.climb?.auto && a.anim === 'climb') { const q = this.sim.routeById(a.climb.routeId); if (q) using.set(stripOf(q.r), a.climb); }
    this.walls.poseGates(using, dt);
  }

  private breathT = 0;
  /** curtains and frosty breath in the freezer; whoever is playing on the game wall */
  private stepFeatureWalls(dt: number) {
    const sim = this.sim, d = Math.min(dt, 0.1), t0 = this.breathT; this.breathT += dt;
    for (const w of sim.st.walls) {
      const room = this.walls.rooms.get(w.id), game = this.walls.games.get(w.id); if (!room && !game) continue;
      const f = wallFrame(w), loc = { x: 0, z: 0 };
      if (room) {
        const r = wallWorldRect(w), near = sim.agents.filter((a) => a.visible && a.x > r.x0 - 1 && a.x < r.x1 + 1 && a.z > r.z0 - 1 && a.z < r.z1 + 1); room.step(d, near, sim.st.town?.penguin !== undefined);
        for (const a of near) if (a.x > r.x0 && a.x < r.x1 && a.z > r.z0 && a.z < r.z1 && Math.floor(this.breathT * 0.42 + a.id * 0.37) !== Math.floor(t0 * 0.42 + a.id * 0.37)) { const v = this.views.get(a.id); if (!v) continue; const q = v.headWorld(new V3()); this.fx.puff(q.x, q.y, q.z, 5, 0.03, 0.12); }
      }
      if (game) {
        if (!game.onPop) game.onPop = () => { const b = wallBase(f, w.width / 2); this.sim.sound('pop', b.x, b.z); };
        game.step(d, sim.agents.filter((a) => a.climb?.wallId === w.id && a.visible).flatMap((a) => {
          const v = this.views.get(a.id); if (!v) return []; const uv = (q: V3) => { worldToLocalXZ(f.pl, q.x, q.z, loc); return { u: f.pl.w - loc.x, s: q.y }; };
          return [{ id: a.id, ...uv(v.pelvisWorld(new V3())), hands: [uv(v.palmWorld(-1)), uv(v.palmWorld(1))] }];
        }));
      }
    }
  }

  /** Chalk clouds, mat dust and confetti follow what people are doing. */
  private updateEffects(dt: number) {
    const sim = this.sim, p = this.footTmp;
    this.fx.step(dt);
    if (this.walls.drops.size) {
      const down = new Map<number, Body[]>();
      for (const a of sim.agents) { const c = a.climb, v = c?.drop && (c.phase === 'fall' || c.phase === 'jump') ? this.views.get(a.id) : null; if (!v) continue; const q = v.pelvisWorld(new V3()), l = down.get(c!.wallId) ?? []; l.push({ id: a.id, x: q.x, y: q.y, z: q.z }); down.set(c!.wallId, l); }
      for (const [id, z] of this.walls.drops) z.step(Math.min(dt, 0.1), down.get(id) ?? []);
    }
    this.stepFeatureWalls(dt);
    if (dt > 0) for (const a of sim.agents) {
      const c = a.climb;
      if (!c || !a.visible || a.anim !== 'climb') continue;
      const v = this.views.get(a.id);
      if (!v) continue;
      const k = c.t / Math.max(0.05, c.dur), mark = c.phase === 'chalkup' ? (k > 0.82 ? 3 : k > 0.7 ? 2 : k > 0.63 ? 1 : 0) : c.phase === 'chalk' ? (k > 0.64 ? 1 : 0) : !c.drop && (c.phase === 'fall' || c.phase === 'jump') ? (v.pelvisWorld(p).y < 0.95 && c.t > 0.2 ? 1 : 0) : 0;
      const id = c.phase + mark;
      if (this.fxSeen.get(a.id) === id) continue;
      this.fxSeen.set(a.id, id);
      if (!mark) continue;
      if (c.phase === 'chalkup') { v.palmWorld(1, p); this.fx.puff(p.x, p.y + 0.04, p.z, 9, 0.09, 0.4); }
      else if (c.phase === 'chalk') { v.palmWorld(-1, p); const q = v.palmWorld(1); if (q.distTo(v.pelvisWorld()) < p.distTo(v.pelvisWorld())) p.copy(q); this.fx.puff(p.x, p.y, p.z, 6, 0.07, 0.1); }
      else this.fx.puff(p.x, 0.4, p.z, 14, 0.7, 0.3);
    }
    for (const e of sim.events) if (e.venue) {
      const n = this.partySeen.get(e) ?? 0;
      if (e.confetti > n) { this.partySeen.set(e, e.confetti); for (const s of [-1, 1]) this.fx.confetti(e.venue.x + e.venue.nz * s * 2.6, 0.6, e.venue.z - e.venue.nx * s * 2.6); }
    }
  }

  // ------------------------------------------------------------ build preview
  /** translucent stand-in for one item */
  private ghostFor(kind: 'object' | 'wall', type: string, width: number): Mesh {
    if (kind === 'object') return this.props.ghost(type) as Mesh;
    const fp = wallFootprint(type, width), def = WALL_BY_ID[type], scene = this.rig.scene;
    const base = MeshBuilder.CreateBox('gw', { width, height: 0.1, depth: fp.d }, scene);
    base.position.set(width / 2, 0.05, fp.d / 2); base.bakeCurrentTransformIntoVertices();
    // the climbing surface in profile, so it's clear which way it leans
    const at = [new Vector3(0, 0, fp.baseZ)]; let y = 0, z = fp.baseZ;
    for (const q of def.profile) { const a = (q.angle * Math.PI) / 180; y += Math.cos(a) * q.len; z += Math.sin(a) * q.len; at.push(new Vector3(0, y, z)); }
    const face = MeshBuilder.CreateRibbon('gw2', { pathArray: [at, at.map((v) => new Vector3(width, v.y, v.z))], sideOrientation: Mesh.DOUBLESIDE }, scene);
    const rear = MeshBuilder.CreateBox('gw3', { width, height: y, depth: 0.08 }, scene);
    rear.position.set(width / 2, y / 2, 0.1); rear.bakeCurrentTransformIntoVertices();
    return Mesh.MergeMeshes([base, face, rear], true)!;
  }

  private ghosts: { key: string; mesh: Mesh }[] = [];
  private updateGhost() {
    const st = this.sim.st, g = this.ghost;
    let items: { kind: 'object' | 'wall'; type: string; x: number; z: number; rot: number; width?: number; ok: boolean }[] = this.plan?.items ?? [];
    if (g) items = [{ ...g, ok: (g.kind === 'object' ? canPlaceObject(st, g.type, g.x, g.z, g.rot, g.moveId ?? -1) : canPlaceWall(st, g.type, g.x, g.z, g.rot, g.width!, g.moveId ?? -1)).ok }];
    for (let i = 0; i < Math.max(items.length, this.ghosts.length); i++) {
      const it = items[i], have = this.ghosts[i];
      const key = it ? `${it.kind}|${it.type}|${it.width ?? 0}` : '';
      if (have && have.key !== key) { have.mesh.dispose(); }
      if (!it) continue;
      if (!have || have.key !== key) { const m = this.ghostFor(it.kind, it.type, it.width ?? 0); m.isPickable = false; this.ghosts[i] = { key, mesh: m }; }
      const def = it.kind === 'object' ? OBJ_BY_ID[it.type] : { w: it.width!, d: wallFootprint(it.type, it.width!).d };
      const p = localToWorldXZ({ x: it.x, z: it.z, rot: it.rot, w: def.w, d: def.d }, 0, 0), m = this.ghosts[i].mesh;
      m.position.set(p.x, 0.02, p.z);
      m.rotation.y = rotYaw(it.rot);
      m.material = it.ok ? this.ghostOk : this.ghostBad;
    }
    this.ghosts.length = items.length;
    if (this.plan) { const r = this.plan.rect; this.rectPreview = { ...r, ok: this.plan.ok }; }
  }

  private updateRect() {
    const r = this.rectPreview;
    if (!r) { this.rectMesh?.setEnabled(false); return; }
    if (!this.rectMesh) { this.rectMesh = MeshBuilder.CreateBox('rectPrev', { size: 1 }, this.rig.scene); this.rectMesh.isPickable = false; }
    this.rectMesh.setEnabled(true);
    this.rectMesh.material = r.ok ? this.ghostOk : this.ghostBad;
    const h = r.h ?? 0.06;
    this.rectMesh.visibility = this.plan ? 0.55 : 1;
    this.rectMesh.scaling.set(Math.max(0.05, r.x1 - r.x0), h, Math.max(0.05, r.z1 - r.z0));
    this.rectMesh.position.set((r.x0 + r.x1) / 2, h / 2 + 0.02, (r.z0 + r.z1) / 2);
  }

  private updateSelection() {
    const s = this.selection;
    const sim = this.sim;
    let rect: { x0: number; z0: number; x1: number; z1: number } | null = null;
    if (s?.kind === 'object') { const o = sim.st.objects.find((x) => x.id === s.id); if (o) rect = objWorldRect(o, OBJ_BY_ID[o.type]); }
    if (s?.kind === 'wall') { const w = sim.wall(s.id); if (w) rect = wallWorldRect(w); }
    if (!rect) { if (this.selBox) this.selBox.setEnabled(false); return; }
    if (!this.selBox) {
      this.selBox = MeshBuilder.CreateBox('sel', { size: 1 }, this.rig.scene);
      const m = new StandardMaterial('selMat', this.rig.scene);
      m.diffuseColor = new Color3(1, 0.6, 0.2); m.emissiveColor = new Color3(0.9, 0.45, 0.1); m.alpha = 0.18;
      this.selBox.material = m; this.selBox.isPickable = false;
      this.selBox.enableEdgesRendering(); this.selBox.edgesWidth = 2.5; this.selBox.edgesColor.set(1, 0.6, 0.2, 1);
    }
    this.selBox.setEnabled(true);
    this.selBox.scaling.set(rect.x1 - rect.x0 + 0.1, 0.08, rect.z1 - rect.z0 + 0.1);
    this.selBox.position.set((rect.x0 + rect.x1) / 2, 0.06, (rect.z0 + rect.z1) / 2);
  }

  // ------------------------------------------------------------ picking
  groundAt(sx: number, sy: number): { x: number; z: number } | null {
    const scene = this.rig.scene;
    const ray = scene.createPickingRay(sx, sy, Matrix.Identity(), this.cam.cam);
    if (Math.abs(ray.direction.y) < 1e-4) return null;
    const t = -ray.origin.y / ray.direction.y;
    if (t < 0) return null;
    return { x: ray.origin.x + ray.direction.x * t, z: ray.origin.z + ray.direction.z * t };
  }

  pick(sx: number, sy: number): Selection {
    // characters: nearest projected head/torso within a radius
    const scene = this.rig.scene;
    const eng = this.engine;
    const vp = this.cam.cam.viewport.toGlobal(eng.getRenderWidth(), eng.getRenderHeight());
    const tm = scene.getTransformMatrix();
    const scaleX = eng.getRenderWidth() / (eng.getRenderingCanvas()!.clientWidth || 1);
    let best: { id: number; d: number } | null = null;
    for (const [id, v] of this.views) {
      if (!v.root.isEnabled()) continue;
      const p = v.pelvisWorld(new V3());
      for (const yo of [0, 0.45]) {
        const sp = Vector3.Project(new Vector3(p.x, p.y + yo, p.z), Matrix.Identity(), tm, vp);
        if (sp.z < 0 || sp.z > 1) continue;
        const d = Math.hypot(sp.x / scaleX - sx, sp.y / scaleX - sy);
        if (d < 26 && (!best || d < best.d)) best = { id, d };
      }
    }
    if (best) return { kind: 'agent', id: best.id };
    const hit = scene.pick(sx, sy, (m) => !!m.metadata && (m.metadata.kind === 'object' || m.metadata.kind === 'wall'));
    if (hit?.hit && hit.pickedMesh?.metadata) {
      const md = hit.pickedMesh.metadata;
      return { kind: md.kind, id: md.id };
    }
    return null;
  }

  screenPos(x: number, y: number, z: number) {
    const scene = this.rig.scene;
    const eng = this.engine;
    const vp = this.cam.cam.viewport.toGlobal(eng.getRenderWidth(), eng.getRenderHeight());
    const sp = Vector3.Project(new Vector3(x, y, z), Matrix.Identity(), scene.getTransformMatrix(), vp);
    const scale = eng.getRenderWidth() / (eng.getRenderingCanvas()!.clientWidth || 1);
    return { x: sp.x / scale, y: sp.y / scale, visible: sp.z > 0 && sp.z < 1 };
  }

  /** Take a picture of something without disturbing the player's own view. */
  photo(s: { x: number; y: number; z: number; d: number }, w = 480, h = 300): string {
    const c = this.cam.cam, was = { t: c.target.clone(), r: c.radius, a: c.alpha, b: c.beta }, sel = this.selection, hover = this.hover; this.selection = null; this.hover = null;
    c.target.set(s.x, s.y, s.z); c.radius = s.d; c.beta = 1.12;
    // stand on the inside of the room, looking at them
    const H = this.home; c.alpha = Math.atan2((H.z0 + H.z1) / 2 - s.z, (H.x0 + H.x1) / 2 - s.x) + 0.35; const out = this.shoot(w, h);
    c.target.copyFrom(was.t); c.radius = was.r; c.alpha = was.a; c.beta = was.b; this.selection = sel; this.hover = hover; this.rig.scene.render(); return out;
  }
  /** The view as it is now, as a small picture. */
  shoot(w = 480, h = 300): string {
    this.rig.scene.render(); const src = this.engine.getRenderingCanvas()!, k = document.createElement('canvas'); k.width = w; k.height = h;
    const r = Math.max(w / src.width, h / src.height), dw = src.width * r, dh = src.height * r; k.getContext('2d')!.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh); return k.toDataURL('image/jpeg', 0.82);
  }

  followAgent(id: number) {
    this.cam.follow = () => {
      const v = this.views.get(id);
      if (!v) return null;
      const p = v.pelvisWorld(new V3());
      return new Vector3(p.x, p.y, p.z);
    };
    this.cam.radius = Math.min(this.cam.radius, 9);
  }

  /** portraits for the menus */
  studio!: Studio;
  dispose() { this.engine.stopRenderLoop(); this.studio.dispose(); forgetLight(); forgetGloss(); this.rig.scene.dispose(); this.engine.dispose(); }
}

export { PBRMaterial };
