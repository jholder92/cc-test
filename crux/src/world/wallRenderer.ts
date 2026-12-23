import { ropeTint, stripNo, stripOf } from '../climbing/routes';
import { sponsorBoard, GameWall, IceRoom, SLAB, crackFace } from './featureWalls';
import { isSpecial } from '../climbing/special';
import { DropZone } from './dropZones';
import type { Brand } from '../content/brands';
import { ropeHeap } from './ropes';
import { Contact } from '../engine/contact';
// Renders climbing walls: sculpted panel surfaces with thickness, structural
// sides, padding, anchors, quickdraws, idle ropes and all route holds (thin
// instances, coloured per route).
import { Color3, DynamicTexture, PBRMaterial, Matrix, Mesh, MeshBuilder, Quaternion, Scene, StandardMaterial, TransformNode, Vector3, Vector4, VertexData, type ShadowGenerator } from '@babylonjs/core';
import { V3, RNG, easeOutBack } from '../util/math';
import { matCut, sharedMat, wallWorldRect } from '../sim/layout';
import { HOLD_COLORS, HOLD_SHAPES, type HoldShape } from '../content/walls';
import type { ClimbWall } from '../sim/types';
import { leanOf, wallDirToWorld, wallFrame, wallLocalToWorld, wallNormal, wallPoint, wallUp, type WallFrame } from '../climbing/wallFrame';
import { rotYaw, surfaceLocal } from '../climbing/wallGeometry';
import type { MatLib } from '../engine/materials';
import { dyed, gearMetal, mould, sculpted } from './models';
import { beam } from './timber';
import { dressTop } from './wallTops';
import { CELLS, farFor, lighterCopies, withFar } from './thin';
import { GATE, gatePose, onGate } from '../climbing/belayGate';
import type { ClimbSession } from '../sim/agentTypes';
import { matField, belayDevice, ropeAnchor } from './padding';
import { boltAt } from '../climbing/anchors';
import { buildHoldMesh, type Extra } from './holdMeshes';
import { boardLayout, RUNGS, rungS } from '../climbing/boards';
import { computeNormals, flipWinding } from '../character/humanMesh';

interface WallVis { root: TransformNode; key: string; pick: Mesh; lean?: number; shown?: number; bend?: { m: Mesh; p: Float32Array; n: Float32Array; P: Float32Array; N: Float32Array }[] }

const holdColorCache = HOLD_COLORS.map(c => Color3.FromHexString(c.hex).toLinearSpace());
const volumeColors = ['#2f6fa8', '#e8e2d3', '#c98a4a', '#3a4049', '#2f7d74', '#d7b98c', '#c9553a'].map(c => Color3.FromHexString(c).toLinearSpace());

/** fixed board holds: yellow, black, white, bare wood, then the two LED-board resins; 10 and up are ordinary hold colours */
const BOARD_TONES = ['#e2b52c', '#24262a', '#e9e6dc', '#c59a63', '#e8e3d2', '#d4593a'].map((c) => Color3.FromHexString(c).toLinearSpace());
const SPRAY = [0, 1, 2, 3, 4, 5, 6, 9];
const LEDS = { start: new Color3(0.1, 1.6, 0.35), hand: new Color3(0.12, 0.5, 2.6), foot: new Color3(1.9, 0.75, 0.1), top: new Color3(2.4, 0.12, 0.1) };

const EXTRAS: Extra[] = ['bean', 'volume_wedge', 'volume_dome'], VOLUMES = ['volume', 'volume_wedge', 'volume_dome'] as const;
const disciplineOf = (f: WallFrame) => f.def.discipline;

/** Chalk as it really gets on a wall: finger drags, palm dabs and speckle, not a cloud. */
function chalkMarks(scene: Scene) {
  const old = scene.getMaterialByName('chalk marks') as PBRMaterial | null; if (old) return old;
  const S = 512, H = S / 2, t = new DynamicTexture('chalk marks', { width: S, height: S }, scene, true), c = t.getContext() as unknown as CanvasRenderingContext2D;
  let q = 7; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  c.clearRect(0, 0, S, S); c.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    const X = (k & 1) * H + H / 2, Y = (k >> 1) * H + H / 2;
    const dot = (x: number, y: number, s: number, a: number) => { if (Math.hypot(x, y) > H * 0.47) return; c.fillStyle = `rgba(255,253,248,${a})`; c.beginPath(); c.ellipse(X + x, Y + y, s, s * (0.6 + r() * 0.5), r() * 3, 0, 7); c.fill(); };
    // four fingers drag down through grainy dabs, then the heel of the hand and a dusting
    for (let f = 0; f < 4; f++) { const x0 = (f - 1.5) * 25 + r() * 8, y0 = -34 - r() * 26 + Math.abs(f - 1.4) * 9, len = 34 + r() * 46, lean = (r() - 0.5) * 22; for (let i = 0; i < 230; i++) { const u = r() ** 1.5; dot(x0 + lean * u + (r() - 0.5) * 17, y0 + len * u + (r() - 0.5) * 8, 1 + r() * 3.4, 0.3 * (1 - u * 0.75)); } }
    for (let i = 0; i < 260; i++) { const a = r() * 6.283, d = Math.sqrt(r()); dot(Math.cos(a) * d * 50 + 4, 40 + Math.sin(a) * d * 22, 1 + r() * 3.2, 0.16); }
    for (let i = 0; i < 260; i++) { const a = r() * 6.283, d = r(); dot(Math.cos(a) * d * 112, Math.sin(a) * d * 104, 0.6 + r() * 1.3, 0.34 * (1 - d * 0.7)); }
  }
  t.update(); t.hasAlpha = true; t.anisotropicFilteringLevel = 8;
  const m = new PBRMaterial('chalk marks', scene); m.albedoTexture = t; m.useAlphaFromAlbedoTexture = true; m.transparencyMode = 2; m.alpha = 0.78; m.roughness = 1; m.metallic = 0; m.environmentIntensity = 0; m.backFaceCulling = false; m.disableDepthWrite = true; m.zOffset = -1;
  return m;
}

export class WallRenderer {
  private gates = new Map<number,TransformNode>();
  private belays = new Map<number, ReturnType<typeof belayDevice> & { low: number; high: number }>();
  /** Stand each belay gate up, or lay it down, to match whoever is using that line. */
  poseGates(using: Map<number, ClimbSession>, dt: number) {
    for (const [id, g] of this.belays) {
      const s = using.get(id), want = gatePose(s), step = Math.max(0.0001, dt * 7);
      g.upright.setEnabled(onGate(s));
      if (Math.abs(want.low - g.low) + Math.abs(want.high - g.high) < 1e-4) continue;
      g.low += Math.max(-step, Math.min(step, want.low - g.low)); g.high += Math.max(-step, Math.min(step, want.high - g.high));
      g.set(g);
    }
  }
  setClipped(active: Set<number>) {
    for(const [id,gate] of this.gates) gate.setEnabled(!active.has(id));
  }
  private vis = new Map<number, WallVis>();
  /** each hold's mesh, with its lighter stand-ins for far away */
  private holdSrc = new Map<HoldShape | Extra, Mesh[]>(); private holdStep = 0;
  /** Swap every hold for a lighter one when the whole wall is far off. */
  lookFrom(x: number, y: number, z: number, full = false) {
    let d = 1e9; for (const w of this.all) { const r = wallWorldRect(w); d = Math.min(d, Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(0, y - wallFrame(w).height), Math.max(r.z0 - z, 0, z - r.z1))); }
    const step = full ? 0 : CELLS.filter((c) => d > farFor(c) * (this.holdStep ? 0.97 : 1)).length; if (step === this.holdStep) return;
    this.holdStep = step; for (const all of this.holdSrc.values()) this.showHold(all);
  }
  private showHold(all: Mesh[]) { const k = Math.min(this.holdStep, all.length - 1); all.forEach((m, i) => m.setEnabled(i === k && m.thinInstanceCount > 0)); }
  private bolt: Mesh; private hooks: Mesh; private draws: Mesh[];
  private holdsDirty = true;
  private all: ClimbWall[] = [];
  constructor(private scene: Scene, private mats: MatLib, private shadow?: ShadowGenerator) {
    for (const s of [...HOLD_SHAPES, ...EXTRAS]) {
      const m = EXTRAS.includes(s as Extra) ? mould(scene, s as Extra) : buildHoldMesh(scene, s as HoldShape);
      m.material = s.startsWith('volume') ? mats.get('volume') : mats.get('hold');
      m.isPickable = false;
      m.thinInstanceEnablePicking = false;
      m.receiveShadows = true;
      const all = [m, ...(m.getTotalIndices() > 1500 ? lighterCopies(m) : [])];
      this.holdSrc.set(s, all);
      for (const h of all) { h.thinInstanceEnablePicking = false; shadow?.addShadowCaster(h); }
    }
    // bolts, quickdraws and lowering hooks, sculpted in Blender
    const metal = (m: Mesh) => { m.material = gearMetal(scene); m.isPickable = false; m.setEnabled(false); shadow?.addShadowCaster(m); return withFar(m); };
    this.bolt = metal(sculpted(scene, 'bolt')); shadow?.removeShadowCaster(this.bolt); this.hooks = metal(sculpted(scene, 'hooks'));
    this.draws = ([[0x2f3a4a, 0xe0702c], [0xd94a3d, 0x3b4048], [0x2a7fb8, 0xf0c24a], [0x3b8f63, 0x8b55d8]] as [number, number][]).map(([m, a]) => metal(dyed(scene, 'quickdraw', m, a)));
  }

  private cards: Mesh[] = [];
  private card(k: number) {
    if (this.cards[k]) return this.cards[k];
    const t = new DynamicTexture('route card', { width: 64, height: 96 }, this.scene, true);
    const c = t.getContext() as unknown as CanvasRenderingContext2D;
    c.fillStyle = '#f4f2ec'; c.fillRect(0, 0, 64, 96);
    c.fillStyle = '#39424c'; c.fillRect(10, 9, 44, 6); c.fillRect(16, 19, 32, 3);
    c.fillStyle = ['#cf4436', '#3b7cba', '#4c9b4e', '#cf4436'][k];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - ((k + j) % 2); i++) c.fillRect(11 + i * 11, 32 + j * 14, 8, 9);
    c.fillStyle = '#8b939b'; for (let j = 0; j < 3; j++) c.fillRect(11, 77 + j * 5, 38 - j * 7, 2);
    t.update(true);
    const m = new PBRMaterial('route card ' + k, this.scene);
    m.albedoTexture = t; m.roughness = 0.6; m.metallic = 0; m.backFaceCulling = false;
    const mesh = MeshBuilder.CreatePlane('route card', { width: 0.3, height: 0.44 }, this.scene);
    mesh.material = m; mesh.isVisible = false; mesh.isPickable = false; mesh.receiveShadows = true;
    return (this.cards[k] = mesh);
  }

  /** pits, bags and pools, by wall */
  readonly drops = new Map<number, DropZone>();
  readonly rooms = new Map<number, IceRoom>(); readonly games = new Map<number, GameWall>();
  brandFor: ((wallId: number) => Brand | null) | null = null;
  onHit: DropZone['onHit'] = null;

  markHoldsDirty() { this.holdsDirty = true; }

  sync(walls: ClimbWall[], ghostId = -1) {
    const seen = new Set<number>();
    this.all = walls;
    const layout = walls.map((w) => `${w.x},${w.z},${w.rot},${w.width}`).join(';');
    for (const w of walls) {
      seen.add(w.id);
      const f = wallFrame(w);
      const key = layout + f.spot + '|' + w.color + '|' + w.routes.map(r=>r.id).join(',') + '|' + (this.brandFor?.(w.id)?.id ?? '');
      const v = this.vis.get(w.id);
      if (v && v.key === key) continue;
      if (v) v.root.dispose();
      const made = this.build(w, f, key); made.lean = made.shown = f.def.tilts ? leanOf(w) : undefined;
      this.vis.set(w.id, made);
      this.holdsDirty = true;
      // brand-new walls go up from the floor; the holds follow once the panels are in
      const up = this.rising.get(w.id);
      if (v && up) { up.root = made.root; made.root.scaling.y = 0.02; }
      if (!v && !this.first) { this.rising.set(w.id, { root: made.root, t: -0.18 * this.rising.size }); made.root.scaling.y = 0.02; this.onBuilt?.(w); }
    }
    for (const [id, v] of this.vis) if (!seen.has(id)) { v.root.dispose(); this.vis.delete(id); this.drops.delete(id); this.rooms.delete(id); this.games.delete(id); this.holdsDirty = true; }
    if (this.holdsDirty) { this.rebuildHolds(walls.filter((w) => !this.rising.has(w.id))); this.holdsDirty = false; }
    this.first = false;
    void ghostId;
  }

  private first = true;
  private rising = new Map<number, { root: TransformNode; t: number }>();
  onBuilt: ((w: ClimbWall) => void) | null = null;
  reset() { this.first = true; }
  /** raise new walls; true when the holds need adding */
  step(dt: number) {
    this.tilt();
    this.syncLights();
    let done = false;
    for (const [id, r] of this.rising) {
      if (r.root.isDisposed()) { this.rising.delete(id); continue; }
      r.t += dt;
      const k = Math.max(0, Math.min(1, r.t / 0.95));
      r.root.scaling.y = Math.max(0.02, easeOutBack(k) * 0.35 + k * k * (3 - 2 * k) * 0.65);
      if (k >= 1) { r.root.scaling.y = 1; this.rising.delete(id); done = true; }
    }
    if (done) { this.holdsDirty = true; this.sync(this.all); }
  }

  /** A board on its motor. The panel, its sides and the frame behind are bent over from the shape they were built in, and the holds go with them. */
  private tilt() {
    for (const w of this.all) {
      const v = this.vis.get(w.id); if (!v || v.lean === undefined || this.rising.has(w.id)) continue;
      const to = leanOf(w); if (Math.abs(to - v.shown!) < 1e-3) continue;
      v.shown = to; const f = wallFrame(w), D = Math.PI / 180, a0 = v.lean * D, a1 = to * D, hinge = f.shape.profile[0].len, back = Math.min(f.minZ - 0.25, -f.baseZ + 0.02), O = wallLocalToWorld(f, 0, 0, 0), Z = wallDirToWorld(f, new V3(0, 0, 1)), X = wallDirToWorld(f, new V3(1, 0, 0));
      v.bend ??= (v.root.getChildMeshes(true).filter((m) => m instanceof Mesh && m.getTotalVertices() && m.position.lengthSquared() < 1e-9 && m.rotation.lengthSquared() < 1e-9) as Mesh[]).map((m) => {
        const p = new Float32Array(m.getVerticesData('position')!), n = new Float32Array(m.getVerticesData('normal')!); const P = p.slice(), N = n.slice(); m.setVerticesData('position', P, true); m.setVerticesData('normal', N, true); return { m, p, n, P, N };
      });
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), cd = Math.cos(a1 - a0), sd = Math.sin(a1 - a0);
      for (const { m, p, n, P, N } of v.bend) {
        let moved = false;
        for (let i = 0; i < p.length; i += 3) {
          const dx = p[i] - O.x, dz = p[i + 2] - O.z, y = p[i + 1] - hinge, z = dx * Z.x + dz * Z.z; if (y <= 0.002) continue;
          const s = y / c0, z0 = s * s0, k = (z - back) / (z0 - back), nz = z > z0 - 0.03 ? s * s1 + (z - z0) : back + k * (s * s1 - back), q = nz - z;
          P[i] = p[i] + Z.x * q; P[i + 2] = p[i + 2] + Z.z * q; P[i + 1] = hinge + s * c1; moved = true;
          if (z > z0 - 0.03) { const a = n[i] * Z.x + n[i + 2] * Z.z, b = n[i + 1], x = n[i] * X.x + n[i + 2] * X.z, A = a * cd + b * sd, B = b * cd - a * sd; N[i] = X.x * x + Z.x * A; N[i + 1] = B; N[i + 2] = X.z * x + Z.z * A; }
        }
        if (moved) { m.updateVerticesData('position', P); m.updateVerticesData('normal', N); m.refreshBoundingInfo(); }
      }
      // the holds are shared by every wall, so turn just this wall's share of them about the hinge
      const H = wallLocalToWorld(f, 0, hinge, 0), r = Quaternion.RotationAxis(new Vector3(X.x, X.y, X.z), 0), R = new Matrix(), M = new Matrix(), I = new Matrix();
      for (const { shape, from, count, base, lean } of this.share.get(w.id) ?? []) {
        const turn = (to - lean) * D * (V3.cross(X, new V3(0, 1, 0)).dot(Z) > 0 ? 1 : -1); Quaternion.RotationAxisToRef(new Vector3(X.x, X.y, X.z), turn, r); Matrix.FromQuaternionToRef(r, R);
        const T = Matrix.Translation(-H.x, -H.y, -H.z).multiply(R).multiply(Matrix.Translation(H.x, H.y, H.z)), buf = this.holdBuf.get(shape)!;
        for (let i = 0; i < count; i++) { if (base[i * 16 + 13] <= hinge) continue; Matrix.FromArrayToRef(base, i * 16, I); I.multiplyToRef(T, M); M.copyToArray(buf, (from + i) * 16); }
        const moving = this.loose.has(shape); this.loose.add(shape); // the first time, move them somewhere that can be rewritten
        for (const m of this.holdSrc.get(shape)!) if (m.thinInstanceCount) { if (moving) m.thinInstanceBufferUpdated('matrix'); else m.thinInstanceSetBuffer('matrix', buf, 16, false); }
      }
    }
  }
  /** which of the shared holds belong to a tilting board, and where they were put */
  private share = new Map<number, { shape: HoldShape | Extra; from: number; count: number; base: Float32Array; lean: number }[]>();
  private loose = new Set<HoldShape | Extra>();
  private holdBuf = new Map<HoldShape | Extra, Float32Array>();

  pickMesh(id: number) { return this.vis.get(id)?.pick; }


  private build(w: ClimbWall, f: WallFrame, key: string): WallVis {
    const scene = this.scene;
    const root = new TransformNode('wall' + w.id, scene);
    const W = w.width, L = f.length;
    // ---------- panel surface ----------
    const segU = Math.max(2, Math.round(W / 0.25));
    const sBreaks: number[] = [];
    let acc = 0;
    const prof = f.shape.profile;
    for (const seg of prof) {
      const n = Math.max(1, Math.round(seg.len / 0.25));
      for (let i = 0; i < n; i++) sBreaks.push(acc + (seg.len * i) / n);
      acc += seg.len;
    }
    sBreaks.push(acc);
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const p = new V3();
    const cols = segU + 1;
    for (let j = 0; j < sBreaks.length; j++) for (let i = 0; i <= segU; i++) {
      const u = (i / segU) * W, s = sBreaks[j];
      surfaceLocal(f.shape, u, s, p);
      wallLocalToWorld(f, p.x, p.y, p.z - (f.def.style === 'crack' ? SLAB : 0), p);
      pos.push(p.x, p.y, p.z);
      uv.push(u / 2.4, s / 2.4);
    }
    for (let j = 0; j < sBreaks.length - 1; j++) for (let i = 0; i < segU; i++) {
      const a = j * cols + i, b = a + 1, c = a + cols + 1, d = a + cols;
      idx.push(a, c, b, a, d, c);
    }
    const relief = f.shape.relief;
    if (relief) {
      // one flat triangle per facet, split along the same diagonals the climbers feel
      pos.length = uv.length = idx.length = 0;
      const put = (u: number, s: number) => { wallPoint(f, u, s, p); pos.push(p.x, p.y, p.z); uv.push(u / 2.4, s / 2.4); return uv.length / 2 - 1; };
      const { cols: C, rows: R } = relief;
      for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < C.length - 1; i++) {
        const a = put(C[i], R[j]), b = put(C[i + 1], R[j]), c = put(C[i + 1], R[j + 1]), d = put(C[i], R[j + 1]);
        if ((i + j) & 1) idx.push(a, d, b, b, d, c); else idx.push(a, c, b, a, d, c);
      }
    }
    const panel = this.meshFrom('panel' + w.id, pos, idx, uv, f, true);
    const ao:number[]=[];
    for(let i=0;i<uv.length;i+=2){
      const edge = Math.min(uv[i]*2.4, W-uv[i]*2.4, Math.max(0, pos[i/2*3+1]-f.matH));
      const k = relief ? 1 : 1-0.2*Math.exp(-edge*7);
      ao.push(k,k,k,1);
    }
    panel.setVerticesData('color',ao);
    panel.convertToFlatShadedMesh();
    if (relief) {
      // lean the tone of each facet by the way it tilts, as if raked by the skylights
      const nm = panel.getVerticesData('normal')!, col: number[] = [];
      const across = wallNormal(f, W / 2, 0.01), side = V3.cross(new V3(0, 1, 0), across).normalize();
      for (let i = 0; i < nm.length; i += 3) {
        const k = Math.max(0.6, Math.min(1.12, 1 + 0.62 * Math.min(0, nm[i + 1]) + 0.2 * Math.max(0, nm[i + 1]) - 0.34 * (nm[i] * side.x + nm[i + 2] * side.z)));
        col.push(k, k * (0.985 + 0.015 * k), k * (0.96 + 0.04 * k), 1);
      }
      panel.setVerticesData('color', col);
    }
    panel.material = f.def.style === 'rungs' ? this.mats.get('deckPly') : f.def.style === 'crack' ? this.mats.get('webbing') : f.def.room ? this.mats.get('coldPanel') : this.mats.wall(w.color);
    if (f.def.style === 'crack') crackFace(scene, this.mats, f, w, root, this.shadow);
    if (f.def.room) this.rooms.set(w.id, new IceRoom(scene, this.mats, f, root, this.shadow));
    if (f.def.game) this.games.set(w.id, new GameWall(scene, this.mats, f, w, root, this.shadow));
    panel.parent = root;
    panel.receiveShadows = true;
    if (this.shadow) this.shadow.addShadowCaster(panel);
    // ---------- structure: sides + back + top ----------
    const back = Math.min(f.minZ + Math.min(0,f.shape.fold) - 0.25, -f.baseZ + 0.02);
    const sp: number[] = [], si: number[] = [], suv: number[] = [];
    const addQuad = (a: V3, b: V3, c: V3, d: V3) => {
      const k = sp.length / 3;
      sp.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
      // lay the sheet flat: one grain running through, whatever shape each piece is cut to
      const e = V3.sub(b, a), t = V3.sub(d, a), nn = V3.cross(e, t), lies = Math.abs(nn.y) > 0.6 * nn.len(), ax = Math.abs(nn.x) > Math.abs(nn.z);
      for (const q of [a, b, c, d]) { const h = ax ? q.z : q.x; if (lies) suv.push(q.x / 2.4, q.z / 2.4); else suv.push(h / 2.4, q.y / 2.4); }
      si.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    const tmp = [new V3(), new V3(), new V3(), new V3()];
    for (const u of [0, W]) {
      for (let j = 0; j < sBreaks.length - 1; j++) {
        const s0 = sBreaks[j], s1 = sBreaks[j + 1];
        surfaceLocal(f.shape, u, s0, tmp[0]); surfaceLocal(f.shape, u, s1, tmp[1]);
        tmp[2].set(u, tmp[1].y, back); tmp[3].set(u, tmp[0].y, back);
        const q = tmp.map((t) => wallLocalToWorld(f, t.x, t.y, t.z, new V3()));
        if(u===0) addQuad(q[3],q[2],q[1],q[0]);
        else addQuad(q[0],q[1],q[2],q[3]);
      }
    }
    // top cap & back face
    
    for (let i=0; i<segU; i++) {
      const u=W*i/segU, v=W*(i+1)/segU;
      const a=wallPoint(f,u,L), b=wallPoint(f,v,L);
      const c=wallLocalToWorld(f,v,b.y,back), d=wallLocalToWorld(f,u,a.y,back);
      addQuad(d,c,b,a);
      addQuad(wallLocalToWorld(f,u,0,back),wallLocalToWorld(f,v,0,back),c,d);
    }
    // the carpentry you see from behind: studs, noggins, a sole plate and a steel tie every bay
    {
      const top = Math.min(wallPoint(f, 0, L).y, wallPoint(f, W, L).y), wood: Mesh[] = [], iron: Mesh[] = [];
      const bar = (list: Mesh[], u: number, y: number, wd: number, h: number, d: number, out = 0) => {
        const m = MeshBuilder.CreateBox('stud', { width: wd, height: h, depth: d }, scene), q = wallLocalToWorld(f, u, y, back - d / 2 - out);
        m.position.set(q.x, q.y, q.z); m.rotation.y = rotYaw(w.rot); list.push(m);
        const uv = m.getVerticesData('uv')!; for (let i = 0; i < uv.length; i += 2) { uv[i] *= Math.max(wd, d) / 1.2; uv[i + 1] *= h / 1.2; } m.setVerticesData('uv', uv);
      };
      const bays = Math.max(2, Math.round(W / 0.9)), rows = Math.max(2, Math.round(top / 1.22));
      for (let i = 0; i <= bays; i++) bar(wood, 0.05 + ((W - 0.1) * i) / bays, top / 2, 0.075, top, 0.055);
      for (let j = 0; j <= rows; j++) bar(wood, W / 2, 0.04 + ((top - 0.08) * j) / rows, W, 0.075, 0.04);
      for (let i = 0; i <= bays; i++) for (let j = 1; j < rows; j++) bar(iron, 0.05 + ((W - 0.1) * i) / bays, 0.04 + ((top - 0.08) * j) / rows, 0.15, 0.13, 0.008, 0.055);
      for (const [list, mat] of [[wood, 'post'], [iron, 'steel']] as const) if (list.length) {
        const m = Mesh.MergeMeshes(list as Mesh[], true, true)!; m.material = this.mats.get(mat); m.parent = root; m.isPickable = false; m.receiveShadows = true;
      }
    }
    const sides = this.meshFrom('wallside' + w.id, sp, si, suv, f, false);
    sides.material = this.mats.get(f.def.room ? 'coldPanel' : 'deckPly');
    this.shadow?.addShadowCaster(sides);
    sides.parent = root;
    sides.receiveShadows = true;
    if (!f.def.room && !f.def.landing) { const deck = dressTop(scene, f, w.id, back); if (deck) { deck.material = this.mats.get('joinery'); deck.parent = root; } }
    // ---------- corner returns: carry the plywood on to a wall standing at right angles
    for (const end of [0, W]) {
      const sg = end ? 1 : -1;
      const here = wallPoint(f, end, 0.2), dir = wallPoint(f, end, 0.2, new V3()), inner = wallPoint(f, W / 2, 0.2);
      dir.sub(inner); dir.y = 0; dir.normalize();
      let best = 5.2, top = 0;
      for (const o of this.all) {
        if (o === w || ((o.rot ^ w.rot) & 1) === 0) continue;
        const g = wallFrame(o), n = wallNormal(g, o.width / 2, 0.2);
        const p0 = wallPoint(g, 0, 0.2), den = n.x * dir.x + n.z * dir.z;
        if (den > -0.5) continue;
        const t = ((p0.x - here.x) * n.x + (p0.z - here.z) * n.z) / den;
        const p1 = wallPoint(g, o.width, 0.2), hx = here.x + dir.x * t, hz = here.z + dir.z * t;
        const along = ((hx - p0.x) * (p1.x - p0.x) + (hz - p0.z) * (p1.z - p0.z)) / (o.width * o.width);
        if (t > 0.05 && t < best && along > -0.1 && along < 1.1) { best = t; top = g.height; }
      }
      if (!top) continue;
      const fp: number[] = [], fi: number[] = [], fuv: number[] = [];
      const rows = [...new Set([0, ...f.def.profile.map((_, i, a) => a.slice(0, i + 1).reduce((q, x) => q + x.len, 0))])];
      const at = (s: number, t: number) => { const q = wallPoint(f, end, s); return new V3(q.x + dir.x * t, q.y, q.z + dir.z * t); };
      const push = (q: V3[]) => { const k = fp.length / 3; for (const v of q) { fp.push(v.x, v.y, v.z); fuv.push(((v.x + v.z) / 2.4), v.y / 2.4); } fi.push(k, k + 1, k + 2, k, k + 2, k + 3); };
      for (let j = 0; j < rows.length - 1; j++) push(sg > 0 ? [at(rows[j], 0), at(rows[j], best), at(rows[j + 1], best), at(rows[j + 1], 0)] : [at(rows[j], best), at(rows[j], 0), at(rows[j + 1], 0), at(rows[j + 1], best)]);
      const infill = this.meshFrom('return' + w.id, fp, fi, fuv, f, true);
      infill.material = this.mats.wall(w.color); infill.parent = root; infill.receiveShadows = true; infill.isPickable = false;
      this.shadow?.addShadowCaster(infill);
      const tb = wallLocalToWorld(f, end, 0, back), ta = at(L, 0);
      const capP: number[] = [], capI: number[] = [], capU: number[] = [];
      const quad = [ta, at(L, best), new V3(tb.x + dir.x * best, ta.y, tb.z + dir.z * best), new V3(tb.x, ta.y, tb.z)];
      for (const v of sg > 0 ? quad : quad.reverse()) { capP.push(v.x, v.y, v.z); capU.push(v.x / 2.4, v.z / 2.4); }
      capI.push(0, 1, 2, 0, 2, 3);
      const cap = this.meshFrom('return top' + w.id, capP, capI, capU, f, false);
      cap.material = this.mats.get('deckPly'); cap.parent = root; cap.receiveShadows = true; cap.isPickable = false;
    }
    // squared timber posts frame the rope walls
    if (disciplineOf(f) !== 'autobelay' && f.def.group === 'Roped') for (const u of [0, W]) {
      const q = wallLocalToWorld(f, u, f.height / 2 + 0.1, (back + 0.06) / 2), D = 0.12 - back;
      const post = beam(scene, 0.26, f.height + 0.2, D, 0.018, (w.id * 0.37 + u) % 1, 'post');
      post.position.set(q.x, q.y, q.z); post.rotation.y = rotYaw(w.rot);
      // bolted steel straps where it meets the floor, halfway up and at the head
      const iron: Mesh[] = [];
      for (const y of [f.matH + 0.32, f.height * 0.55, f.height - 0.12]) {
        const strap = beam(scene, 0.276, 0.13, D + 0.016, 0.02, 0, 'strap'); strap.position.y = y - f.height / 2 - 0.1; iron.push(strap);
        for (const bx of [-0.075, 0.075]) { const b = MeshBuilder.CreateSphere('coach bolt', { diameterX: 0.034, diameterY: 0.034, diameterZ: 0.02, segments: 6 }, scene); b.setVerticesData('color', new Array(b.getTotalVertices() * 4).fill(1)); b.position.set(bx, strap.position.y, D / 2 + 0.008); const b2 = b.clone('coach bolt'); b2.position.z *= -1; iron.push(b, b2); }
      }
      const steel = Mesh.MergeMeshes(iron, true, true)!; steel.material = this.mats.get('webbing'); steel.parent = root; steel.position.copyFrom(post.position); steel.rotation.y = post.rotation.y; steel.isPickable = false; steel.receiveShadows = true;
      post.material = this.mats.get('post'); post.parent = root; post.isPickable = false; post.receiveShadows = true;
      this.shadow?.addShadowCaster(post);
    }
    // edge trim along panel border for a finished look
    for (const u of [0, W]) {
      const pts: Vector3[] = [];
      for (const s of sBreaks) { surfaceLocal(f.shape, u, s, p); const q = wallLocalToWorld(f, p.x, p.y, p.z, new V3()); pts.push(new Vector3(q.x, q.y, q.z)); }
      const t = MeshBuilder.CreateTube('trim', { path: pts, radius: 0.022, tessellation: 6 }, scene);
      t.material = this.mats.get(f.def.room ? 'coldPanel' : 'laminate'); t.parent = root; t.isPickable = false;
    }

    const by = this.brandFor?.(w.id); if (by) sponsorBoard(scene, this.mats, f, by, root, this.shadow);
    // ---------- floor padding ----------
    const matH = f.matH;
    const padFront = f.pl.d - f.baseZ;
    if (f.def.landing) {
      const z = new DropZone(scene, this.mats, f, root, this.shadow, this.brandFor?.(w.id) ?? null); z.onHit = (k, x, y, q, n) => this.onHit?.(k, x, y, q, n); this.drops.set(w.id, z);
    } else if (matH > 0.1) {
      // chamfer only the corners that stand clear of a neighbouring mat
      const free = (u: number) => {
        const q = wallLocalToWorld(f, u, 0, padFront - 0.5, new V3());
        return !this.all.some((o) => { if (o === w) return false; const r = wallWorldRect(o); return q.x > r.x0 - 0.1 && q.x < r.x1 + 0.1 && q.z > r.z0 - 0.1 && q.z < r.z1 + 0.1; });
      };
      // two walls meeting in a corner: one lays the whole corner, the other stops at its edge
      const span: [number, number] = [0, W];
      for (const o of this.all) {
        const r = o === w ? null : sharedMat(w, o), mine = r && matCut(w, r); if (!r || !mine) continue;
        if (matCut(o, r) && w.id < o.id) continue;
        if (mine[0] <= 0) span[0] = Math.max(span[0], mine[1]); else span[1] = Math.min(span[1], mine[0]);
      }
      if (span[1] - span[0] > 0.2) matField(f, root, this.mats, this.shadow, free(W + 0.4) && span[1] === W, free(-0.4) && span[0] === 0, span);
    } else if (!f.def.autoBelay) {
      const rub = MeshBuilder.CreateBox('rub' + w.id, { width: W, height: 0.03, depth: padFront }, scene);
      const c = wallLocalToWorld(f, W / 2, 0.015, padFront / 2, new V3());
      rub.position.set(c.x, c.y, c.z);
      rub.rotation.y = [0, -Math.PI / 2, Math.PI, Math.PI / 2][w.rot & 3];
      rub.material = this.mats.get(f.def.autoBelay ? 'floor_concrete' : 'mat');
      const uv=rub.getVerticesData('uv')!;
      for(let i=0;i<uv.length;i+=2){uv[i]*=W/4.8;uv[i+1]*=padFront/4.8;}
      rub.setVerticesData('uv',uv);
      rub.receiveShadows = true; rub.parent = root; rub.isPickable = false;
    }
    if (f.def.discipline === 'toprope' || f.def.discipline === 'lead') {
      const r = new RNG(w.id * 7 + 1);
      for (let k = 0; k < Math.max(1, Math.round(W / 5)); k++) {
        const c = wallLocalToWorld(f, W * (k + 0.55) / Math.max(1, Math.round(W / 5)) + r.range(-0.4, 0.4), matH, padFront - 1.0, new V3());
        const path = ropeHeap(w.id * 1.7 + k * 2.9, 10, 0.19);
        const coil = MeshBuilder.CreateTube('rope coil', { path, radius: 0.013, tessellation: 6 }, scene); coil.position.set(c.x, c.y, c.z);
        coil.material = this.mats.get(k % 2 ? 'ropeBlue' : 'ropeDark'); coil.parent = root; coil.isPickable = false; coil.receiveShadows = true;
        this.shadow?.addShadowCaster(coil);
      }
    }
    // ---------- roped equipment ----------
    const disc = f.def.discipline;
    if (disc === 'toprope' || disc === 'lead' || disc === 'autobelay') {
      // one rope or auto belay to a strip, shared by every route on it
      for (const r of w.routes.filter((q, i) => w.routes.findIndex((o) => o.lane[0] === q.lane[0]) === i)) {
        const u = (r.lane[0] + r.lane[1]) / 2, strip = stripOf(r);
        const an = disc === 'toprope' ? ropeAnchor(f, u) : wallPoint(f, u, L - 0.15).addScaled(wallNormal(f, u, L - 0.15), 0.06);
        if (disc === 'toprope' && f.shape.relief) {
          const q = wallPoint(f, u, L - 0.1), arm = MeshBuilder.CreateTube('bracket', { path: [new Vector3(q.x, q.y + 0.06, q.z), new Vector3(an.x, an.y + 0.05, an.z)], radius: 0.028, tessellation: 6 }, scene);
          arm.material = this.mats.get('webbing'); arm.parent = root; arm.isPickable = false; this.shadow?.addShadowCaster(arm);
        }
        if (disc !== 'autobelay') { // a pair of steel lowering hooks: the rope lies in the bottom of them
          const nn = wallNormal(f, u, L - 0.15), anchor = this.hooks.createInstance('hooks'), yaw = Math.atan2(nn.x, nn.z);
          anchor.position.set(an.x - Math.sin(yaw) * 0.02, an.y + 0.068, an.z - Math.cos(yaw) * 0.02); anchor.rotation.y = yaw; anchor.parent = root; anchor.isPickable = false;
        }
        if (disc === 'autobelay') {
          const gate=belayDevice(f,u,root,this.mats,stripNo(r),this.shadow);
          this.belays.set(strip, { ...gate, low: GATE.up, high: GATE.up });
          gate.upright.onDisposeObservable.add(() => { if (this.belays.get(strip)?.upright === gate.upright) this.belays.delete(strip); });
        } else if (disc === 'toprope') {
          const hanging=new TransformNode('idle lines',scene);
          hanging.parent=root;
          this.gates.set(strip,hanging);
          hanging.onDisposeObservable.add(()=>this.gates.delete(strip));
          const base = wallPoint(f, u, 0.0).addScaled(wallNormal(f, u, 0.02), 0.85);
          const path = [new Vector3(an.x, an.y, an.z), new Vector3(base.x, 1.2, base.z), new Vector3(base.x + 0.1, matH + 0.02, base.z + 0.1)];
          const rope = MeshBuilder.CreateTube('idleRope', { path, radius: 0.013, tessellation: 5 }, scene);
          rope.material = this.mats.get(ropeTint(r) ? 'rope' : 'ropeBlue'); rope.parent = hanging; rope.isPickable = false;
          const path2 = [new Vector3(an.x, an.y, an.z), new Vector3(base.x - 0.12, 1.0, base.z - 0.05), new Vector3(base.x - 0.15, matH + 0.02, base.z + 0.05)];
          const rope2 = MeshBuilder.CreateTube('idleRope2', { path: path2, radius: 0.013, tessellation: 5 }, scene);
          rope2.material = rope.material; rope2.parent = hanging; rope2.isPickable = false;
        }
        if (disc === 'lead') {
          for (const s of w.routes.filter((q) => q.lane[0] === r.lane[0]).map((q) => q.quickdraws).sort((a, b) => b.length - a.length)[0]) {
            const b = boltAt(f, u + 0.18, s), h = this.bolt.createInstance('bolt'), q = this.draws[r.id % this.draws.length].createInstance('quickdraw');
            h.position.set(b.bolt.x, b.bolt.y, b.bolt.z); h.rotation.set(-Math.asin(Math.max(-1, Math.min(1, b.n.y))), b.yaw, 0);
            q.position.set(b.eye.x, b.eye.y, b.eye.z); q.rotation.set(0, b.yaw + (((r.id * 7 + s * 31) % 5) - 2) * 0.06, 0);
            for (const i of [h, q]) { i.parent = root; i.isPickable = false; }
          }
        }
      }
    }
    if (f.def.style === 'rungs') this.numbers(w, f, root);
    if (f.def.style === 'board') this.tablet(w, f, root);
    // laminated route cards at reading height
    if (f.def.style === 'free') for (const r of w.routes.filter((q) => !q.slot)) {
      const u = Math.max(0.35, Math.min(W - 0.35, r.lane[0] + 0.3 + ((r.id * 7) % 5) * 0.12)), sc = disc === 'boulder' || disc === 'kids' ? 0.95 : 1.15;
      const q = wallPoint(f, u, sc + matH).addScaled(wallNormal(f, u, sc + matH), 0.012);
      const card = this.card(r.id % 4).createInstance('card');
      card.position.set(q.x, q.y, q.z);
      const nn = wallNormal(f, u, sc + matH);
      card.rotation.set(Math.asin(Math.max(-1, Math.min(1, nn.y))), Math.atan2(-nn.x, -nn.z), 0);
      card.parent = root; card.isPickable = false;
    }
    // pick proxy: the panel itself
    panel.isPickable = true;
    panel.metadata = { kind: 'wall', id: w.id };
    sides.isPickable = true;
    sides.metadata = { kind: 'wall', id: w.id };
    const dust=new Contact(), marks={pos:[] as number[],idx:[] as number[],uv:[] as number[],nor:[] as number[]};
    let count=0;
    for (const h of f.def.style === 'board' || f.def.style === 'spray' ? boardLayout(f.def, W, w.id) : isSpecial(f.def) ? [] : w.routes.flatMap((r) => r.holds)) {
      if(h.volume || h.shape==='rung')continue;
      const n=wallNormal(f,h.u,h.s),up=wallUp(f,h.u,h.s), right=V3.cross(up,n).normalize();
      const p=wallPoint(f,h.u,h.s).addScaled(n,0.004);
      const size=h.size*(h.shape==='foot'?0.069:0.152);
      dust.imprint(p,right,up,size*1.16,size*0.82,0.28);
      if(++count%3===0 && size>0.084 && h.u>0.24 && h.u<W-0.24 && h.s<L-0.25){
        this.smear(marks, p.addScaled(up,size*0.42).addScaled(n,0.003), right, up, size*1.25, count);
      }
    }
    if(count)dust.build(root);
    if(marks.idx.length){ const m=new Mesh('chalk marks',this.scene),v=new VertexData(); v.positions=marks.pos; v.indices=marks.idx; v.uvs=marks.uv; v.normals=marks.nor; v.applyToMesh(m); m.material=chalkMarks(this.scene); m.isPickable=false; m.receiveShadows=true; m.parent=root; }
    return { root, key, pick: panel };
  }

  /** a hand's worth of chalk on the panel above a hold, one of four, turned a little each time */
  private smear(q: { pos: number[]; idx: number[]; uv: number[]; nor: number[] }, p: V3, right: V3, up: V3, r: number, i: number) {
    const a = ((i * 37) % 11 - 5) * 0.07, c = Math.cos(a) * r, s = Math.sin(a) * r, n = V3.cross(right, up).normalize(), o = q.pos.length / 3, k = (i * 7) % 4, flip = i % 2;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const X = x * c - y * s, Y = x * s + y * c; q.pos.push(p.x + right.x * X + up.x * Y, p.y + right.y * X + up.y * Y, p.z + right.z * X + up.z * Y); q.nor.push(n.x, n.y, n.z);
      q.uv.push(((k & 1) + ((flip ? -x : x) * 0.98 + 1) / 2) / 2, ((k >> 1) + (y * 0.98 + 1) / 2) / 2);
    }
    q.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }

  private meshFrom(name: string, pos: number[], idx: number[], uv: number[] | null, f: WallFrame, panel: boolean) {
    const m = new Mesh(name, this.scene);
    const p = new Float32Array(pos), ind = new Uint32Array(idx), n = new Float32Array(p.length);
    computeNormals(p, ind, n);
    // orient panel normals toward the climbing side
    if (panel && p.length >= 9) {
      const nn = wallNormal(f, f.pl.w / 2, 1);
      let mid = Math.floor(p.length / 6) * 3;
      mid -= mid % 3;
      if (n[mid] * nn.x + n[mid + 1] * nn.y + n[mid + 2] * nn.z < 0) {
        for (let i = 0; i < ind.length; i += 3) { const t = ind[i + 1]; ind[i + 1] = ind[i + 2]; ind[i + 2] = t; }
        computeNormals(p, ind, n);
      }
    }
    flipWinding(ind);
    const vd = new VertexData();
    vd.positions = p; vd.indices = ind; vd.normals = n;
    if (uv) vd.uvs = new Float32Array(uv);
    vd.applyToMesh(m);
    if (!panel) m.material && (m.material.backFaceCulling = false);
    return m;
  }

  private ledSrc: Mesh | null = null;
  private ledKey = '';
  /** the lights under the holds of whatever problem is up on each board */
  syncLights() {
    let key = '';
    for (const w of this.all) if (wallFrame(w).def.style === 'board') for (const r of w.routes) key += `${r.id}.${r.rev ?? 0}@${w.x},${w.z},${w.rot},${w.angle ?? ''};`;
    if (key === this.ledKey) return;
    this.ledKey = key;
    if (!this.ledSrc) {
      if (!key) return;
      const m = MeshBuilder.CreateSphere('board led', { diameterX: 0.034, diameterY: 0.034, diameterZ: 0.016, segments: 6 }, this.scene), mat = new StandardMaterial('board led', this.scene);
      mat.disableLighting = true; mat.emissiveColor = Color3.White(); m.material = mat; m.isPickable = false; this.ledSrc = m;
    }
    const mm: number[] = [], cc: number[] = [], q = new Quaternion(), rot = Matrix.Identity(), mtx = new Matrix(), one = new Vector3(1, 1, 1);
    for (const w of this.all) {
      const f = wallFrame(w); if (f.def.style !== 'board') continue;
      for (const r of w.routes) {
        const used = new Set<number>([...r.startContacts.filter((i) => i >= 0), ...r.beta.map((b) => b.hold)]);
        for (const i of used) {
          const h = r.holds[i], n = wallNormal(f, h.u, h.s), up = wallUp(f, h.u, h.s), p = wallPoint(f, h.u, h.s - 0.093).addScaled(n, 0.008), right = V3.cross(up, n).normalize();
          Matrix.FromValuesToRef(right.x, right.y, right.z, 0, up.x, up.y, up.z, 0, n.x, n.y, n.z, 0, 0, 0, 0, 1, rot);
          rot.decompose(undefined, q); Matrix.ComposeToRef(one, q, new Vector3(p.x, p.y, p.z), mtx);
          for (let k = 0; k < 16; k++) mm.push(mtx.m[k]);
          const c = h.top ? LEDS.top : h.start ? LEDS.start : h.foot ? LEDS.foot : LEDS.hand; cc.push(c.r, c.g, c.b, 1);
        }
      }
    }
    this.ledSrc.setEnabled(mm.length > 0); this.ledSrc.thinInstanceCount = 0;
    if (mm.length) { this.ledSrc.thinInstanceSetBuffer('matrix', new Float32Array(mm), 16, true); this.ledSrc.thinInstanceSetBuffer('color', new Float32Array(cc), 4, true); this.ledSrc.thinInstanceRefreshBoundingInfo(false); }
  }

  private nums: PBRMaterial | null = null;
  /** rung numbers, stencilled beside the ladder */
  private numbers(w: ClimbWall, f: WallFrame, root: TransformNode) {
    if (!this.nums) {
      const t = new DynamicTexture('rung numbers', { width: 640, height: 64 }, this.scene, true), c = t.getContext() as unknown as CanvasRenderingContext2D;
      c.clearRect(0, 0, 640, 64); c.fillStyle = '#23272c'; c.font = '700 50px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let i = 0; i < RUNGS; i++) c.fillText(String(i + 1), 32 + i * 64, 35);
      t.update(true); t.hasAlpha = true;
      const m = new PBRMaterial('rung numbers', this.scene); m.albedoTexture = t; m.roughness = 0.8; m.metallic = 0; m.transparencyMode = 1; m.alphaCutOff = 0.4; m.backFaceCulling = false; this.nums = m;
    }
    for (const r of w.routes) for (let i = 0; i < RUNGS; i++) {
      const c = (r.lane[0] + r.lane[1]) / 2, u = c - 0.375, s = rungS(i), q = wallPoint(f, u, s).addScaled(wallNormal(f, u, s), 0.004), nn = wallNormal(f, u, s);
      const pl = MeshBuilder.CreatePlane('rung no', { width: 0.075, height: 0.075, frontUVs: new Vector4(i / RUNGS, 0, (i + 1) / RUNGS, 1) }, this.scene);
      pl.position.set(q.x, q.y, q.z); pl.rotation.set(Math.asin(Math.max(-1, Math.min(1, nn.y))), Math.atan2(-nn.x, -nn.z), 0);
      pl.material = this.nums; pl.parent = root; pl.isPickable = false;
    }
  }
  /** the phone holder people pick a problem on */
  private tablet(w: ClimbWall, f: WallFrame, root: TransformNode) {
    const q = wallLocalToWorld(f, w.width + 0.07, 1.36, 0.16), b = MeshBuilder.CreateBox('board tablet', { width: 0.028, height: 0.24, depth: 0.17 }, this.scene), g = MeshBuilder.CreateBox('board tablet', { width: 0.03, height: 0.2, depth: 0.135 }, this.scene);
    for (const [m, x, mat] of [[b, 0, 'black'], [g, 0.003, 'led']] as const) { const a = wallLocalToWorld(f, w.width + 0.05 + x, 1.36, 0.16); m.position.set(a.x, q.y, a.z); m.rotation.y = rotYaw(w.rot); m.material = this.mats.get(mat) ?? this.mats.get('ropeDark'); m.parent = root; m.isPickable = false; }
  }

  private rebuildHolds(walls: ClimbWall[]) {
    const buckets = new Map<HoldShape | Extra, { m: number[]; c: number[] }>();
    for (const s of [...HOLD_SHAPES, ...EXTRAS]) buckets.set(s, { m: [], c: [] });
    const mtx = new Matrix(), q = new Quaternion(), sc = new Vector3(), tr = new Vector3();
    const rot = Matrix.Identity();
    const n = new V3(), up = new V3(), p = new V3();
    this.share.clear(); this.loose.clear();
    for (const w of walls) {
      const f = wallFrame(w);
      // Only the extra, decorative volumes can move. Keep every hand and
      // foot point exactly aligned to the setting and the IK targets.
      const extras=w.routes.some(r=>r.holds.some(h=>h.volume));
      const occupied=extras?w.routes.flatMap(r=>r.holds.filter(h=>!h.volume).map(h=>({
        u:h.u,s:h.s,r:h.size*(h.foot?0.064:0.134)
      }))):[];
      const folds=[0,f.length];
      let height=0;
      for (const seg of f.shape.profile)folds.push(height+=seg.len);
      if (isSpecial(f.def)) continue;
      if (f.def.style !== 'free') {
        const was = new Map([...buckets].map(([s, b]) => [s, b.m.length]));
        const put = (shape: HoldShape, u: number, t: number, a: number, x: number, y: number, z: number, col: Color3) => {
          wallPoint(f, u, t, p); wallNormal(f, u, t, n); wallUp(f, u, t, up);
          const c = Math.cos(a), sn = Math.sin(a), right = V3.cross(up, n).normalize();
          Matrix.FromValuesToRef(right.x * c - up.x * sn, right.y * c - up.y * sn, right.z * c - up.z * sn, 0, up.x * c + right.x * sn, up.y * c + right.y * sn, up.z * c + right.z * sn, 0, n.x, n.y, n.z, 0, 0, 0, 0, 1, rot);
          rot.decompose(undefined, q); sc.set(x, y, z); tr.set(p.x, p.y, p.z);
          Matrix.ComposeToRef(sc, q, tr, mtx);
          const b = buckets.get(shape)!;
          for (let i = 0; i < 16; i++) b.m.push(mtx.m[i]);
          b.c.push(col.r, col.g, col.b, 1);
        };
        if (f.def.style === 'rungs') {
          const wood = new Color3(0.62, 0.4, 0.2), pale = new Color3(0.74, 0.53, 0.3);
          for (const r of w.routes) {
            const c = (r.lane[0] + r.lane[1]) / 2, half = (r.lane[1] - r.lane[0]) / 2;
            for (let i = 0; i < RUNGS; i++) {
              put('rung', c, rungS(i), 0, 1, 1, 1, wood);
              // finer rungs either side, where there's room
              if (half > 0.9) { put('rung', c - half + 0.3, rungS(i), 0, 0.72, 0.8, 0.68, pale); put('rung', c + half - 0.3, rungS(i), 0, 0.72, 0.62, 0.5, pale); }
            }
            for (const k of [0.62, 0.95]) put('rung', c, k, 0, 1.6, 1.3, 1.1, wood);
          }
        } else for (const h of boardLayout(f.def, w.width, w.id)) put(h.shape, h.u, h.s, h.rot, h.size, h.size, h.size, h.tone >= 10 ? holdColorCache[SPRAY[h.tone - 10]] : BOARD_TONES[h.tone]);
        if (f.def.tilts) this.share.set(w.id, [...buckets].filter(([s, b]) => b.m.length > (was.get(s) ?? 0)).map(([shape, b]) => { const from = (was.get(shape) ?? 0) / 16; return { shape, from, count: b.m.length / 16 - from, base: new Float32Array(b.m.slice(from * 16)), lean: leanOf(w) }; }));
        continue;
      }
      for (const r of w.routes) {
        const col = holdColorCache[r.color % holdColorCache.length];
        for (const h of r.holds) {
          if (h.volume && f.def.discipline !== 'boulder') continue; // the folded panels do this job on rope walls
          let u=h.u,t=h.s, k=h.shape==='rung'?1:h.size;
          if(h.volume){
            let best=-Infinity,room=0;
            for(let j=0;j<38;j++){
              const dx=0.145*Math.sqrt(j)*Math.sin(j*2.4),dy=0.145*Math.sqrt(j)*Math.cos(j*2.4);
              const x=h.u+dx,y=h.s+dy;
              let gap=Math.min(x,w.width-x,y-f.matH);
              if(f.shape.fold)gap=Math.min(gap,Math.abs(x-w.width/2));
              for(const z of folds)gap=Math.min(gap,Math.abs(y-z));
              for(const a of occupied){
                if(Math.abs(x-a.u)>1.3 || Math.abs(y-a.s)>1.3)continue;
                gap=Math.min(gap,Math.hypot(x-a.u,y-a.s)-a.r);
              }
              const score=Math.min(0.34*k,gap)-0.002*j;
              if(score>best){best=score;u=x;t=y;room=gap;}
            }
            if(room<0.17)continue;
            k=Math.min(k,room/0.34);
            occupied.push({u,s:t,r:0.34*k});
          }
          wallPoint(f,u,t,p); wallNormal(f,u,t,n); wallUp(f,u,t,up);
          // rotate up around the normal by hold.rot
          const c = Math.cos(h.rot), s = Math.sin(h.rot);
          const right = V3.cross(up, n).normalize();
          const ux = up.x * c + right.x * s, uy = up.y * c + right.y * s, uz = up.z * c + right.z * s;
          const rx = right.x * c - up.x * s, ry = right.y * c - up.y * s, rz = right.z * c - up.z * s;
          Matrix.FromValuesToRef(rx, ry, rz, 0, ux, uy, uz, 0, n.x, n.y, n.z, 0, 0, 0, 0, 1, rot);
          rot.decompose(undefined, q);
          sc.set(k, k, k);
          tr.set(p.x, p.y, p.z);
          Matrix.ComposeToRef(sc, q, tr, mtx);
          const kind = r.id * 5 + r.holds.indexOf(h), b = buckets.get(h.volume ? VOLUMES[kind % 3] : h.shape)!;
          for (let i = 0; i < 16; i++) b.m.push(mtx.m[i]);
          if (h.shape === 'rung') b.c.push(0.75, 0.55, 0.35, 1);
          else if (h.volume) {
            const v = volumeColors[(kind * 3 + w.id) % volumeColors.length];
            b.c.push(v.r,v.g,v.b,1);
          }
          else b.c.push(col.r, col.g, col.b, 1);
        }
      }
    }
    // The projector wall has holds of every colour to slap. Everywhere else, every hold on
    // the wall belongs to a route, so a colour always means something.
    const mixed = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'teal'].map((id) => holdColorCache[HOLD_COLORS.findIndex((c) => c.id === id)]);
    for (const w of walls) {
      const f = wallFrame(w), disc = f.def.discipline;
      if (!f.def.game || !w.routes.length) continue;
      const boulder = disc === 'boulder' || disc === 'kids';
      const rng = new RNG(w.id * 977 + 11);
      const taken = w.routes.flatMap((r) => r.holds.map((h) => ({ u: h.u, s: h.s, r: h.volume ? 0.42 : h.foot ? 0.08 : 0.15 * h.size, chip: h.foot && !h.volume })));
      const tries = Math.round(w.width * f.length * (boulder ? 9 : 7));
      for (let k = 0; k < tries; k++) {
        const u = rng.range(0.25, w.width - 0.25), t = rng.range(f.matH + 0.35, f.length - 0.3);
        const macro = boulder && k < tries * 0.45;
        const size = macro ? rng.range(1.15, 1.95) : rng.range(0.75, 1.3);
        const rad = 0.17 * size + (macro ? 0.07 : 0.2);
        if (taken.some((o) => Math.hypot(o.u - u, o.s - t) < o.r + (o.chip ? rad - (macro ? 0.04 : 0.1) : rad))) continue;
        taken.push({ u, s: t, r: 0.17 * size, chip: false });
        const shape = macro ? 'bean' as const : rng.pick(['jug', 'edge', 'pocket', 'sloper', 'pinch', 'crimp'] as HoldShape[]);
        wallPoint(f, u, t, p); wallNormal(f, u, t, n); wallUp(f, u, t, up);
        const right = V3.cross(up, n).normalize();
        const a = rng.range(-0.9, 0.9), c = Math.cos(a), sn = Math.sin(a);
        Matrix.FromValuesToRef(right.x * c - up.x * sn, right.y * c - up.y * sn, right.z * c - up.z * sn, 0, up.x * c + right.x * sn, up.y * c + right.y * sn, up.z * c + right.z * sn, 0, n.x, n.y, n.z, 0, 0, 0, 0, 1, rot);
        rot.decompose(undefined, q);
        sc.set(size, size, size); tr.set(p.x, p.y, p.z);
        Matrix.ComposeToRef(sc, q, tr, mtx);
        const b = buckets.get(shape)!;
        for (let i = 0; i < 16; i++) b.m.push(mtx.m[i]);
        const col = rng.pick(mixed);
        b.c.push(col.r, col.g, col.b, 1);
      }
    }
    for (const [s, b] of buckets) {
      const all = this.holdSrc.get(s)!, m = new Float32Array(b.m), c = new Float32Array(b.c); this.holdBuf.set(s, m);
      for (const mesh of all) {
        if (!m.length) { mesh.thinInstanceCount = 0; continue; }
        mesh.thinInstanceSetBuffer('matrix', m, 16, true);
        mesh.thinInstanceSetBuffer('color', c, 4, true);
        mesh.thinInstanceRefreshBoundingInfo(false);
      }
      this.showHold(all);
    }
  }
}
