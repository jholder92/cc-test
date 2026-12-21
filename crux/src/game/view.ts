// GameView: connects the simulation to the 3D scene. Owns the engine, camera,
// world renderers, character views (with distance LOD), ropes, selection
// highlights, build ghosts and input picking.
import { Color3, Matrix, Mesh, MeshBuilder, PBRMaterial, StandardMaterial, TransformNode, Vector3, type AbstractEngine, type InstancedMesh, type AbstractMesh } from '@babylonjs/core';
import { Contact } from '../engine/contact';
import { createEngine } from '../engine/engine';
import { setupScene, type SceneRig } from '../engine/sceneSetup';
import { CameraController, DOLLY } from '../engine/camera';
import { createMaterials, type MatLib } from '../engine/materials';
import { autoAnchor, ropeAnchor } from '../world/padding';
import { WallRenderer } from '../world/wallRenderer';
import { BuildingRenderer } from '../world/building';
import { PropRenderer } from '../world/props';
import { CharacterView } from '../character/characterView';
import { generateAppearance } from '../character/appearance';
import type { Sim } from '../sim/sim';
import type { Agent } from '../sim/agentTypes';
import { OBJ_BY_ID } from '../content/objects';
import { WALL_BY_ID } from '../content/walls';
import { wallFootprint, wallFrame, wallPoint, wallNormal, wallBase } from '../climbing/wallFrame';
import { localToWorldXZ, rotYaw, worldSize } from '../climbing/wallGeometry';
import { canPlaceObject, canPlaceWall, objWorldRect, wallWorldRect } from '../sim/layout';
import { DAY_CLOSE } from '../sim/types';
import { V3 } from '../util/math';
import { voxelise } from '../world/lightScene';
import { ROLE_BY_ID } from '../content/progression';

export type Selection = { kind: 'agent'; id: number } | { kind: 'object'; id: number } | { kind: 'wall'; id: number } | null;

export interface Ghost { kind: 'object' | 'wall'; type: string; x: number; z: number; rot: number; width?: number; moveId?: number }

const HERO_TILT = 1.2;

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
  private ghostMesh: AbstractMesh | null = null;
  private ghostKey = '';
  private ghostOk!: StandardMaterial;
  private ghostBad!: StandardMaterial;
  private layoutSeen = -1;
  private routeSeen = -1;
  private ropeSrc!: Mesh;
  private tapeSrc!: Mesh;
  private tapes: InstancedMesh[] = [];
  private biner!: Mesh;
  private biners: InstancedMesh[] = [];
  private ropes: InstancedMesh[] = [];
  /** soft contact shadow under every grounded person (one thin-instanced draw) */
  private feet: Mesh | null = null;
  private feetBuf = new Float32Array(16 * 64);
  private footTmp = new V3();
  private selBox: Mesh | null = null;
  quality: 'low' | 'medium' | 'high' = 'medium';
  kind: string = '';
  fps = 60;
  onFrame: (() => void) | null = null;
  private time = 0;
  private createdThisFrame = 0;
  overlayMode: 'none' | 'zones' | 'plots' = 'none';
  /** flat rectangle preview (zone painting, partition edges, plot purchase) */
  rectPreview: { x0: number; z0: number; x1: number; z1: number; ok: boolean; h?: number } | null = null;
  private rectMesh: Mesh | null = null;
  private overlaySeen = '';
  private litSeen = '';

  async init(canvas: HTMLCanvasElement, sim: Sim, prefer: 'auto' | 'webgl', quality: 'low' | 'medium' | 'high') {
    const { engine, kind } = await createEngine(canvas, prefer);
    this.engine = engine; this.kind = kind;
    this.rig = setupScene(engine);
    const scene = this.rig.scene;
    this.cam = new CameraController(scene, canvas);
    this.mats = createMaterials(scene);
    this.walls = new WallRenderer(scene, this.mats, this.rig.shadow);
    this.building = new BuildingRenderer(scene, this.mats, this.rig.shadow);
    this.props = new PropRenderer(scene, this.rig.shadow, this.mats);
    this.quality = quality;
    this.rig.setQuality(quality, this.cam.cam);
    this.ghostOk = new StandardMaterial('ghostOk', scene); this.ghostOk.diffuseColor = new Color3(0.3, 0.9, 0.5); this.ghostOk.emissiveColor = new Color3(0.1, 0.4, 0.2); this.ghostOk.alpha = 0.45;
    this.ghostBad = new StandardMaterial('ghostBad', scene); this.ghostBad.diffuseColor = new Color3(0.95, 0.3, 0.25); this.ghostBad.emissiveColor = new Color3(0.5, 0.1, 0.1); this.ghostBad.alpha = 0.45;
    this.ropeSrc = MeshBuilder.CreateCylinder('rope', { height: 1, diameter: 0.03, tessellation: 5 }, scene);
    this.ropeSrc.material = this.mats.get('rope');
    this.ropeSrc.isPickable = false;
    this.ropeSrc.setEnabled(false);
    this.tapeSrc=MeshBuilder.CreateCylinder('auto line',{height:1, diameter:0.028,tessellation:8},scene);
    this.tapeSrc.material=this.mats.get('webbing');
    this.tapeSrc.isPickable=false;
    this.tapeSrc.setEnabled(false);
    // carabiner on the belay loop: a stretched ring with a straight spine
    this.biner = MeshBuilder.CreateTorus('carabiner', { diameter: 0.06, thickness: 0.009, tessellation: 14 }, scene);
    this.biner.scaling.set(0.72, 1, 1.25);
    this.biner.bakeCurrentTransformIntoVertices();
    this.biner.material = this.mats.get('steelLight');
    this.biner.isPickable = false;
    this.biner.setEnabled(false);
    this.setSim(sim);
    window.addEventListener('resize', () => engine.resize());
  }

  setSim(sim: Sim) {
    this.sim = sim;
    for (const v of this.views.values()) v.dispose();
    this.views.clear();
    this.layoutSeen = -1; this.routeSeen = -1; this.litSeen = '';
    const st = sim.st;
    this.cam.bounds = { minX: 0, maxX: st.lot.w, minZ: 0, maxZ: st.lot.h };
    let x0 = st.lot.w, x1 = 0, z0 = st.lot.h, z1 = 0;
    for (let z = 0; z < st.lot.h; z++) for (let x = 0; x < st.lot.w; x++) if (st.lot.owned[Math.floor(z / st.lot.plotSize) * Math.floor(st.lot.w / st.lot.plotSize) + Math.floor(x / st.lot.plotSize)]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z0 = Math.min(z0, z); z1 = Math.max(z1, z + 1); }
    // Hero framing: low three-quarter view into the far corner, building filling the frame.
    this.cam.alpha = 2.32; this.cam.beta = HERO_TILT;
    this.cam.fitBox(x0, x1, z0, z1, 9, this.engine.getAspectRatio(this.cam.cam), x1 - x0 > 22 ? 0.93 : 0.84);
    this.cam.focusHeight = 4.7;
    this.cam.cam.alpha = this.cam.alpha; this.cam.cam.beta = this.cam.beta; this.cam.cam.radius = this.cam.radius * DOLLY;
    this.cam.cam.target.copyFrom(this.cam.target); this.cam.cam.target.y = this.cam.focusHeight;
  }

  setQuality(q: 'low' | 'medium' | 'high') { this.quality = q; this.rig.setQuality(q, this.cam.cam); }

  frame(dt: number) {
    const sim = this.sim;
    const st = sim.st;
    this.time += dt * sim.speed * (sim.paused ? 0 : 1);
    if (this.layoutSeen !== sim.layoutVersion) {
      this.layoutSeen = sim.layoutVersion;
      this.building.rebuild(st);
      const { x, z, span } = this.building.shadowBounds;
      this.rig.frameShadows(x, z, span);
      this.props.sync(st.objects);
      this.walls.markHoldsDirty();
      this.walls.sync(st.walls);
      this.overlaySeen = '';
    }
    if (this.routeSeen !== sim.routeVersion) { this.routeSeen = sim.routeVersion; this.walls.markHoldsDirty(); this.walls.sync(st.walls); }
    const ov = this.overlayMode + sim.layoutVersion + (this.ghost || this.rectPreview ? 'g' : '');
    if (ov !== this.overlaySeen) {
      this.overlaySeen = ov;
      this.building.showZones(st, this.overlayMode === 'zones');
      this.building.showPlots(st, this.overlayMode === 'plots');
      this.building.showGrid(st, this.overlayMode !== 'none' || !!this.ghost || !!this.rectPreview);
    }
    // camera & cutaway
    this.cam.update(dt);
    const c = this.cam.cam;
    this.rig.fitShadows(c.radius);
    this.building.applyCutaway(Math.cos(c.alpha), Math.sin(c.alpha));
    // bounced light follows the layout and whichever walls are standing
    const lit = sim.layoutVersion + '|' + this.building.shellKey;
    if (this.rig.gi && lit !== this.litSeen) { this.litSeen = lit; this.rig.relight(voxelise(st, this.building.height, this.building.shellKey)); }
    this.rig.gi?.step(5);
    // time of day
    const minute = st.minute;
    this.rig.setTimeOfDay(Math.min(minute, DAY_CLOSE + 60));
    const night = Math.max(0, Math.min(1, (minute - 18 * 60) / 180));
    this.building.setNight(night);
    // characters
    this.syncCharacters(dt * (sim.paused ? 0 : sim.speed));
    this.updateRopes();
    this.updateGhost();
    this.updateSelection();
    this.updateRect();
    this.onFrame?.();
    this.rig.scene.render();
    this.fps = this.engine.getFps();
  }

  private syncCharacters(dt: number) {
    const sim = this.sim;
    const camPos = this.cam.cam.position;
    const world = { wall: (id: number) => sim.wall(id), time: this.time, shadow: this.rig.shadow };
    this.createdThisFrame = 0;
    const seen = new Set<number>();
    for (const a of sim.agents) {
      seen.add(a.id);
      let v = this.views.get(a.id);
      if (!v) {
        if (this.createdThisFrame >= 3) continue;
        const nv = this.makeView(a);
        if (!nv) continue;
        v = nv;
        this.views.set(a.id, v);
        this.createdThisFrame++;
      }
      const d = Math.hypot(a.x - camPos.x, a.y - camPos.y, a.z - camPos.z);
      const lod = d > 60 * DOLLY ? 2 : d > 30 * DOLLY ? 1 : 0;
      v.root.setEnabled(a.visible);
      if (!a.visible) continue;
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
      if (a.anim === 'climb' && a.climb && a.climb.phase !== 'approach') continue; // on the wall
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
    const sim = this.sim;
    const ai = a.ai as any;
    let ap;
    if (ai.staff) ap = ai.staff.appearance ?? generateAppearance(ai.staff.id * 13 + 5, { staffColor: ROLE_BY_ID[ai.staff.role].color });
    else {
      const p = ai.person;
      ap = generateAppearance(p.appearanceSeed, { female: p.female, age: p.age });
    }
    const v = new CharacterView(this.rig.scene, ap, a.id, this.rig.shadow);
    v.ability = ai.person ? Math.min(1, ai.person.ability / 12) : 0.6;
    void sim;
    return v;
  }

  private updateRopes() {
    const sim = this.sim;
    const inUse = new Set<number>();
    let ropes=0,tapes=0,biners=0;
    const clip = (at: V3, toward: V3, nrm: V3) => {
      let m = this.biners[biners++];
      if (!m) { m = this.biner.createInstance('biner' + biners); m.isPickable = false; this.biners.push(m); }
      m.setEnabled(true);
      // long axis along the rope, gate facing out from the climber
      const d = V3.sub(toward, at, new V3()).normalize();
      m.position.set(at.x + d.x * 0.03, at.y + d.y * 0.03, at.z + d.z * 0.03);
      m.lookAt(new Vector3(toward.x, toward.y, toward.z), 0, 0, 0);
      m.rotate(new Vector3(0, 0, 1), Math.atan2(nrm.x, nrm.z) * 0 + Math.PI / 2);
    };
    /** Rope from the belay loop to the anchor, bent around the chest and past the head instead of through them. */
    const route = (h: V3, anchor: V3, v: CharacterView, f: ReturnType<typeof wallFrame>, u: number, base: V3) => {
      const s = (v as any).rig?.layout?.scaleY ?? 1;
      const at = (y: number) => wallNormal(f, u, Math.max(0, Math.min(f.length, y - base.y)));
      const chest = v.jointWorld(3, new V3());
      const head = v.jointWorld(5, new V3()).addScaled(new V3(0, 1, 0), 0.12 * s);
      const pts: V3[] = [h];
      const bodies: [V3, number, boolean][] = [[chest, 0.17 * s, false], [head, 0.27 * s, true]];
      for (const [c, r, side] of bodies) {
        if (c.y <= pts[pts.length - 1].y + 0.05 || c.y >= anchor.y) continue;
        const a0 = pts[pts.length - 1];
        // distance from the body to the straight rope
        const ab = V3.sub(anchor, a0, new V3()); const t = Math.max(0, Math.min(1, V3.sub(c, a0, new V3()).dot(ab) / Math.max(1e-6, ab.dot(ab))));
        const q = a0.clone().addScaled(ab, t);
        if (Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z) > r + 0.02) continue;
        const n = at(c.y);
        const wp = c.clone().addScaled(n, -(side ? r * 0.55 : r + 0.025));
        if (side) { const right = new V3(n.z, 0, -n.x).normalize(); wp.addScaled(right, r * 0.85); }
        pts.push(wp);
      }
      pts.push(anchor);
      return pts;
    };
    const seg = (a: V3, b: V3, tape=false) => {
      const pool=tape?this.tapes:this.ropes;
      const index=tape?tapes++:ropes++;
      let m = pool[index];
      if (!m) {
        m=(tape?this.tapeSrc:this.ropeSrc).createInstance('line'+index);
        m.isPickable=false;
        this.rig.shadow.addShadowCaster(m);
        pool.push(m);
      }
      m.setEnabled(true);
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      const len = Math.hypot(dx, dy, dz) || 0.001;
      m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      m.scaling.set(1, len, 1);
      // align +Y with the segment
      const yaw = Math.atan2(dx, dz);
      const pitch = Math.acos(Math.max(-1, Math.min(1, dy / len)));
      m.rotation.set(pitch, yaw, 0);
    };
    for (const a of sim.agents) {
      const c = a.climb;
      if (!c || !c.roped || a.anim !== 'climb') continue;
      const v = this.views.get(a.id);
      const w = sim.wall(c.wallId);
      const rr = sim.routeById(c.routeId);
      if (!v || !w || !rr) continue;
      const f = wallFrame(w);
      const u = (rr.r.lane[0] + rr.r.lane[1]) / 2;
      const anchor = c.auto ? autoAnchor(f,u) : ropeAnchor(f, u);
      const h = v.harnessWorld.lenSq() > 0 ? v.harnessWorld.clone() : wallBase(f, u, new V3(), 0.42).addScaled(new V3(0, 1, 0), 1);
      const foot = wallBase(f, u, new V3(), 0.42);
      // before the pose has caught up (first frame, or a stale value from the last climb)
      // the harness can be metres away: keep the rope on this lane instead of swinging wide
      let near = 1e9;
      for (let k = 0; k <= 10; k++) { const p = wallPoint(f, u, (f.length * k) / 10); near = Math.min(near, Math.hypot(h.x - p.x, h.y - p.y, h.z - p.z)); }
      const far = near > 2.2;
      if (c.phase === 'approach' || c.phase === 'mount' || far) { h.copy(foot); h.y += 0.95; }
      if (WALL_BY_ID[w.type].discipline === 'lead' && !c.topped && c.phase !== 'lower' && c.phase !== 'land') {
        // lead: rope runs up through clipped quickdraws only
        const clipped = rr.r.beta.slice(0, c.step).filter((b) => b.clip !== undefined).length;
        let last = h;
        const qds = rr.r.quickdraws.slice(0, clipped).map((s) => wallPoint(f, u + 0.18, s).addScaled(wallNormal(f, u, s), 0.06)).reverse();
        clip(h, qds[0] ?? anchor, wallNormal(f, u, Math.max(0, h.y - foot.y)));
        for (const q of qds) { seg(last, q); last = q; }
        const b = sim.byId.get(c.belayerId);
        if (b) { const bv = this.views.get(b.id); if (bv) seg(last, bv.jointWorld(13, new V3())); }
        continue;
      }
      const path = route(h, anchor, v, f, u, foot);
      for (let k = 0; k + 1 < path.length; k++) seg(path[k], path[k + 1], c.auto);
      clip(h, path[1], wallNormal(f, u, Math.max(0, h.y - foot.y)));
      inUse.add(rr.r.id);
      if (!c.auto) {
        const b = sim.byId.get(c.belayerId);
        const bv = b ? this.views.get(b.id) : null;
        if (bv) seg(anchor, bv.jointWorld(13, new V3()).addScaled(new V3(0, 0, 0), 0));
      }
    }
    this.walls.setClipped(inUse);
    for (let i = ropes; i < this.ropes.length; i++) this.ropes[i].setEnabled(false);
    for (let i=tapes;i<this.tapes.length;i++) this.tapes[i].setEnabled(false);
    for (let i = biners; i < this.biners.length; i++) this.biners[i].setEnabled(false);
  }

  // ------------------------------------------------------------ build ghost
  private updateGhost() {
    const g = this.ghost;
    const key = g ? `${g.kind}|${g.type}|${g.width ?? 0}` : '';
    if (key !== this.ghostKey) {
      this.ghostMesh?.dispose(); this.ghostMesh = null;
      this.ghostKey = key;
      if (g?.kind === 'object') this.ghostMesh = this.props.ghost(g.type);
      else if (g?.kind === 'wall') {
        const fp = wallFootprint(g.type, g.width!);
        const def = WALL_BY_ID[g.type];
        const h = Math.max(2.5, Math.min(14, def.profile.reduce((s, p) => s + p.len * Math.cos((p.angle * Math.PI) / 180), 0)));
        const base = MeshBuilder.CreateBox('gw', { width: g.width!, height: 0.1, depth: fp.d }, this.rig.scene);
        base.position.set(g.width! / 2, 0.05, fp.d / 2);
        const wall = MeshBuilder.CreateBox('gw2', { width: g.width!, height: h, depth: Math.max(0.3, fp.baseZ) }, this.rig.scene);
        wall.position.set(g.width! / 2, h / 2, Math.max(0.3, fp.baseZ) / 2);
        base.bakeCurrentTransformIntoVertices(); wall.bakeCurrentTransformIntoVertices();
        this.ghostMesh = Mesh.MergeMeshes([base, wall], true)!;
      }
      if (this.ghostMesh) this.ghostMesh.isPickable = false;
    }
    if (!g || !this.ghostMesh) return;
    const st = this.sim.st;
    let ok: boolean, pl;
    if (g.kind === 'object') {
      const def = OBJ_BY_ID[g.type];
      ok = canPlaceObject(st, g.type, g.x, g.z, g.rot, g.moveId ?? -1).ok;
      pl = { x: g.x, z: g.z, rot: g.rot, w: def.w, d: def.d };
    } else {
      const fp = wallFootprint(g.type, g.width!);
      ok = canPlaceWall(st, g.type, g.x, g.z, g.rot, g.width!, g.moveId ?? -1).ok;
      pl = { x: g.x, z: g.z, rot: g.rot, w: g.width!, d: fp.d };
    }
    const p = localToWorldXZ(pl, 0, 0);
    this.ghostMesh.position.set(p.x, 0.02, p.z);
    this.ghostMesh.rotation.y = rotYaw(g.rot);
    (this.ghostMesh as Mesh).material = ok ? this.ghostOk : this.ghostBad;
    void worldSize;
  }

  private updateRect() {
    const r = this.rectPreview;
    if (!r) { this.rectMesh?.setEnabled(false); return; }
    if (!this.rectMesh) { this.rectMesh = MeshBuilder.CreateBox('rectPrev', { size: 1 }, this.rig.scene); this.rectMesh.isPickable = false; }
    this.rectMesh.setEnabled(true);
    this.rectMesh.material = r.ok ? this.ghostOk : this.ghostBad;
    const h = r.h ?? 0.06;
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

  followAgent(id: number) {
    this.cam.follow = () => {
      const v = this.views.get(id);
      if (!v) return null;
      const p = v.pelvisWorld(new V3());
      return new Vector3(p.x, p.y, p.z);
    };
    this.cam.radius = Math.min(this.cam.radius, 9);
  }

  dispose() { this.engine.stopRenderLoop(); this.rig.scene.dispose(); this.engine.dispose(); }
}

export { PBRMaterial };
