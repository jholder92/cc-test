// The building shell and its surroundings: outdoor site, floors per zone,
// exterior walls with camera-aware cutaway, partitions, doors, windows,
// roof structure, lighting rigs, entrance and signage.
import { Color3, DynamicTexture, InstancedMesh, Mesh, MeshBuilder, PBRMaterial, Scene, StandardMaterial, TransformNode, Vector3, VertexBuffer, VertexData, type ShadowGenerator } from '@babylonjs/core';
import { Faces, IRON, ROOF_D, WALL_T, buildRun, runsOf, type RunMeshes } from './shell';
import { Dressing, type WallInfo } from './dressing';
import { Neighbourhood } from './street';
import { Sunbeams, type Opening } from './sunbeams';
import type { GameState } from '../sim/types';
import { exteriorEdges, entrancePoints, isOwned, objWorldRect, plotsW, wallWorldRect } from '../sim/layout';
import { OBJ_BY_ID, ZONE_BY_ID } from '../content/objects';
import type { MatLib } from '../engine/materials';
import { WALL_BY_ID } from '../content/walls';
import { wallFrame } from '../climbing/wallFrame';

/** Collects axis-aligned boxes & quads with world-space UVs into one mesh. */
class Batch {
  p: number[] = []; n: number[] = []; uv: number[] = []; i: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], nx: number, ny: number, nz: number, uvScale = 1) {
    const k = this.p.length / 3;
    for (const v of [a, b, c, d]) {
      this.p.push(v[0], v[1], v[2]);
      this.n.push(nx, ny, nz);
      // planar projection by dominant axis
      if (Math.abs(ny) > 0.5) this.uv.push(v[0] * uvScale, v[2] * uvScale);
      else if (Math.abs(nx) > 0.5) this.uv.push(v[2] * uvScale, v[1] * uvScale);
      else this.uv.push(v[0] * uvScale, v[1] * uvScale);
    }
    // Babylon front faces are clockwise in this setup
    this.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, uv = 1, faces = 0b111111) {
    if (faces & 1) this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], 0, 1, 0, uv);       // top
    if (faces & 2) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0, uv);      // bottom
    if (faces & 4) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1, uv);       // +z
    if (faces & 8) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, -1, uv);      // -z
    if (faces & 16) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0, 0, uv);      // +x
    if (faces & 32) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0, uv);     // -x
  }
  build(name: string, scene: Scene, parent?: TransformNode) {
    const m = new Mesh(name, scene);
    if (!this.p.length) return m;
    const vd = new VertexData();
    vd.positions = this.p; vd.normals = this.n; vd.uvs = this.uv; vd.indices = this.i;
    vd.applyToMesh(m);
    if (parent) m.parent = parent;
    return m;
  }
}

/** The gym floor is a raised slab; the yard and streets sit this far below it. */
export const DROP = 0.34;
const LIP = WALL_T + 0.35;

const FLOOR_OF: Record<string, string> = { none: 'concrete' };

export class BuildingRenderer {
  root: TransformNode;
  private meshes: (Mesh|InstancedMesh)[] = [];
  private cutGroups: { nx: number; nz: number; meshes: Mesh[] }[] = [];
  private runs: RunMeshes[] = [];
  /** faces of the shell currently standing, e.g. for the light bake */
  shellKey = '';
  height = 7;
  shadowBounds = { x: 0, z: 0, span: 35 };
  private zoneOverlay: Mesh | null = null;
  private gridOverlay: Mesh | null = null;
  private plotOverlay: Mesh | null = null;
  private signTex: DynamicTexture | null = null;
  roofVisible = false;
  cutaway = true;
  private lights: Mesh | null = null;
  readonly street: Neighbourhood;
  readonly beams: Sunbeams;
  /** all the far rows of roofs, or a shorter view for slower machines */
  fullStreet = true;
  dressing: Dressing;
  constructor(private scene: Scene, private mats: MatLib, private shadow?: ShadowGenerator) {
    this.root = new TransformNode('building', scene);
    this.street = new Neighbourhood(scene, mats, shadow);
    this.beams = new Sunbeams(scene);
    this.dressing = new Dressing(scene, mats, shadow);
  }

  rebuild(st: GameState) {
    this.st = st;
    for (const m of this.meshes) m.dispose();
    this.meshes = [];
    this.cutGroups = [];
    const s = this.scene;
    const W = st.lot.w, H = st.lot.h;
    // building height from tallest wall
    let tallest = 0;
    for (const w of st.walls) tallest = Math.max(tallest, wallFrame(w).height);
    this.height = st.lot.height ?? Math.max(6.4, Math.ceil((tallest + 0.55) * 2) / 2);
    const BH = this.height;
    const edges = exteriorEdges(st);
    const xs = edges.map(e => e.x), zs = edges.map(e => e.z);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    this.shadowBounds = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, span: Math.hypot(x1 - x0, z1 - z0, BH) };
    const keep = (m: Mesh, y = 0) => { m.parent = this.root; m.position.y = y; m.receiveShadows = true; m.isPickable = false; this.meshes.push(m); return m; };
    // ---------- the neighbourhood, and the ground the pointer can land on
    const door = entrancePoints(st), LX0 = Math.min(x0 - 1.5, Math.max(0, x0 - 3)), LX1 = Math.max(x1 + 1.5, Math.min(W, x1 + 3)), LZ0 = Math.min(0, z0 - 1.5), LZ1 = Math.max(H, z1 + 12.5);
    this.street.rebuild({ x0: LX0, x1: LX1, z0: LZ0, z1: LZ1, gate: Math.max(LX0 + 5, Math.min(LX1 - 5, door.door.x)), slab: { x0: x0 - LIP, x1: x1 + LIP, z0: z0 - LIP, z1: z1 + LIP }, door: door.door }, -DROP, this.fullStreet);
    const yard = new Batch();
    yard.quad([0, 0, 0], [0, 0, H], [W, 0, H], [W, 0, 0], 0, 1, 0, 0.25);
    const ym = keep(yard.build('lot', s), -DROP - 0.05);
    ym.material = this.mats.get('ground'); ym.isPickable = true; ym.metadata = { kind: 'ground' };
    // ---------- raised slab with a dark steel edge, and a ramp at the door
    const slab = new Faces(), edge = new Faces();
    for (const r of runsOf(edges)) {
      const nx = r.dir === 1 ? r.side : 0, nz = r.dir === 0 ? r.side : 0;
      const a = r.a - LIP, b = r.b + LIP;
      const q = (t: number, y: number, d: number): [number, number, number] => (r.dir === 0 ? [t, y, r.line + nz * d] : [r.line + nx * d, y, t]);
      slab.poly([q(a, 0.007, -0.3), q(b, 0.007, -0.3), q(b, 0.007, LIP - 0.11), q(a, 0.007, LIP - 0.11)], [0, 1, 0], 0.5);
      edge.poly([q(a, -DROP, LIP), q(b, -DROP, LIP), q(b, 0.004, LIP), q(a, 0.004, LIP)], [nx, 0, nz], 0.5);
      edge.poly([q(a, 0.0095, LIP - 0.11), q(b, 0.0095, LIP - 0.11), q(b, 0.0095, LIP), q(a, 0.0095, LIP)], [0, 1, 0], 0.5, 1.25);
      if (r.doors.length) {
        const c = (Math.min(...r.doors) + Math.max(...r.doors) + 1) / 2, hw = 2, L = 2.3;
        slab.poly([q(c - hw, 0.02, LIP - 0.12), q(c + hw, 0.02, LIP - 0.12), q(c + hw, -DROP + 0.03, LIP + L), q(c - hw, -DROP + 0.03, LIP + L)], [nx * 0.15, 1, nz * 0.15], 0.5, 1.12);
        for (const e of [c - hw, c + hw]) edge.poly([q(e, -DROP, LIP), q(e, 0.01, LIP), q(e, -DROP + 0.03, LIP + L), q(e, -DROP, LIP + L)], r.dir === 0 ? [e < c ? -1 : 1, 0, 0] : [0, 0, e < c ? -1 : 1], 0.5, 1.2);
      }
    }
    this.meshes.push(slab.build('slab lip', s, this.root, this.mats.get('floor_concrete')), edge.build('slab edge', s, this.root, this.mats.get('slabEdge')));
    // ---------- floors per zone material
    const batches = new Map<string, Batch>();
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      if (!isOwned(st, x, z)) continue;
      const zone = st.zones[z * W + x];
      const fid = zone === 'none' ? FLOOR_OF.none : ZONE_BY_ID[zone]?.floor ?? 'concrete';
      let b = batches.get(fid); if (!b) batches.set(fid, (b = new Batch()));
      b.quad([x, 0.01, z], [x, 0.01, z + 1], [x + 1, 0.01, z + 1], [x + 1, 0.01, z], 0, 1, 0, 0.5);
    }
    for (const [fid, b] of batches) {
      const m = b.build('floor_' + fid, s, this.root);
      m.material = this.mats.floor(fid);
      m.receiveShadows = true; m.isPickable = true; m.metadata = { kind: 'ground' };
      this.meshes.push(m);
    }
    // ---------- exterior walls and roof
    this.runs = [];
    const info: WallInfo[] = [];
    const solid = st.walls.map((w) => wallWorldRect(w)).concat(st.objects.filter((o) => ['lockers', 'shop_shelf', 'mural', 'toilet', 'shower', 'hold_rack', 'trophy', 'shoe_rack', 'sink'].includes(o.type)).map((o) => objWorldRect(o, OBJ_BY_ID[o.type])));
    for (const r of runsOf(edges)) {
      const blocked = (t0: number, t1: number) => {
        const a = r.dir === 0 ? [t0, r.line - (r.side > 0 ? 1.4 : 0), t1, r.line + (r.side > 0 ? 0 : 1.4)] : [r.line - (r.side > 0 ? 1.4 : 0), t0, r.line + (r.side > 0 ? 0 : 1.4), t1];
        return solid.some((q) => q.x0 < a[2] && q.x1 > a[0] && q.z0 < a[3] && q.z1 > a[1]) || st.partitions.some((p) => p.dir !== r.dir && (r.dir === 0 ? p.x > a[0] && p.x < a[2] && p.z >= a[1] && p.z <= a[3] : p.z > a[1] && p.z < a[3] && p.x >= a[0] && p.x <= a[2]));
      };
      const rm = buildRun(r, BH, s, this.root, this.mats, blocked, st.lot.buildingStyle);
      this.runs.push(rm);
      info.push({ dir: r.dir, line: r.line, side: r.side, a: r.a, b: r.b, holes: rm.holes.concat(r.doors.length ? [{ t0: Math.min(...r.doors) - 1, t1: Math.max(...r.doors) + 2 }] : []), trusses: rm.trusses, course: rm.course, drop: ROOF_D - 0.35 });
      this.meshes.push(...rm.always, ...rm.ends.flatMap((e) => [...e.open, ...e.mitred]));
      if (this.shadow) for (const m of rm.solid) if (m.getTotalVertices()) this.shadow.addShadowCaster(m);
    }
    this.dressing.rebuild(st, BH, info);
    const panes: Opening[] = [];
    this.runs.forEach((rm, i) => {
      const r = info[i], at = (t: number): [number, number] => (r.dir === 0 ? [t, r.line] : [r.line, t]);
      for (const h of rm.holes) if (h.y0) panes.push({ a: at(h.t0 + 0.1), b: at(h.t1 - 0.1), y0: h.y0, y1: (h.spring ?? 3) + 0.2, nx: rm.nx, nz: rm.nz });
    });
    this.beams.rebuild(panes, this.root);
    // ---------- partitions (interior walls)
    const part = new Batch(), partGlass = new Batch(), dado = new Batch(), frames = new Batch(), trims = new Batch();
    const PT = 0.1, PH = 2.7;
    for (const p of st.partitions) {
      let x0: number, x1: number, z0: number, z1: number;
      if (p.dir === 0) { x0 = p.x; x1 = p.x + 1; z0 = p.z - PT / 2; z1 = p.z + PT / 2; } else { z0 = p.z; z1 = p.z + 1; x0 = p.x - PT / 2; x1 = p.x + PT / 2; }
      const ax = p.dir === 0 ? 0 : 0.018, az = p.dir === 0 ? 0.018 : 0;
      trims.box(x0 - ax * 1.6, PH, z0 - az * 1.6, x1 + ax * 1.6, PH + 0.045, z1 + az * 1.6);
      // painted to waist height, with a rail along the top of the paint
      if (!p.door) { const e = p.window ? 0.9 : 1.12; dado.box(x0 - ax * 0.35, 0.1, z0 - az * 0.35, x1 + ax * 0.35, e, z1 + az * 0.35); trims.box(x0 - ax, e, z0 - az, x1 + ax, e + 0.045, z1 + az); }
      if (!p.door) trims.box(x0 - ax, 0, z0 - az, x1 + ax, 0.11, z1 + az);
      else if (p.dir === 0) trims.box(x0, 2.15, z0 - 0.02, x1, 2.21, z1 + 0.02); else trims.box(x0 - 0.02, 2.15, z0, x1 + 0.02, 2.21, z1);
      if (p.door) {
        part.box(x0, 2.15, z0, x1, PH, z1, 0.5);
        const fw = 0.06;
        if (p.dir === 0) { frames.box(x0, 0, z0 - 0.01, x0 + fw, 2.15, z1 + 0.01); frames.box(x1 - fw, 0, z0 - 0.01, x1, 2.15, z1 + 0.01); }
        else { frames.box(x0 - 0.01, 0, z0, x1 + 0.01, 2.15, z0 + fw); frames.box(x0 - 0.01, 0, z1 - fw, x1 + 0.01, 2.15, z1); }
      } else if (p.window) {
        part.box(x0, 0, z0, x1, 0.95, z1, 0.5); part.box(x0, 2.3, z0, x1, PH, z1, 0.5);
        partGlass.box(x0 + (p.dir === 0 ? 0 : PT * 0.3), 0.95, z0 + (p.dir === 1 ? 0 : PT * 0.3), x1 - (p.dir === 0 ? 0 : PT * 0.3), 2.3, z1 - (p.dir === 1 ? 0 : PT * 0.3));
      } else part.box(x0, 0, z0, x1, PH, z1, 0.5);
    }
    const pm2 = part.build('partitions', s, this.root); pm2.material = this.mats.get('plaster'); pm2.receiveShadows = true; pm2.isPickable = false; this.meshes.push(pm2); this.shadow?.addShadowCaster(pm2);
    const da = dado.build('dado', s, this.root); da.material = this.mats.get('dado'); da.receiveShadows = true; da.isPickable = false; this.meshes.push(da);
    const tr = trims.build('room trim', s, this.root); tr.material = this.mats.get('woodDark'); tr.receiveShadows = true; tr.isPickable = false; this.meshes.push(tr);
    const pg = partGlass.build('partGlass', s, this.root); pg.material = this.mats.get('glass'); pg.isPickable = false; this.meshes.push(pg);
    const fr = frames.build('frames', s, this.root); fr.material = this.mats.get('black'); fr.isPickable = false; this.meshes.push(fr);

    let bx0 = W, bx1 = 0, bz0 = H, bz1 = 0;
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (isOwned(st, x, z)) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x + 1); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z + 1); }
    // roof (hidden while the cutaway is active)
    const roof = new Batch();
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (isOwned(st, x, z)) roof.box(x, BH, z, x + 1, BH + 0.25, z + 1, 0.25, 0b000001);
    const rf = roof.build('roof', s, this.root); rf.material = this.mats.get('cladding'); rf.isPickable = false; this.meshes.push(rf);
    rf.setEnabled(this.roofVisible);
    (this as any)._roof = rf;
    // ---------- entrance: canopy, glass doors and sign
    const ep = entrancePoints(st);
    const e = st.lot.entrance;
    const along = e.side === 0 || e.side === 2 ? [1, 0] : [0, 1];
    const cx = e.x + 0.5 + along[0] * 0.5, cz = e.z + 0.5 + along[1] * 0.5;
    const n = ep.normal;
    const dx = cx + n.x * 0.5, dz = cz + n.z * 0.5;
    const canopy = MeshBuilder.CreateBox('canopy', { width: along[0] ? 4 : 1.6, height: 0.15, depth: along[1] ? 4 : 1.6 }, s);
    canopy.position.set(dx + n.x * 0.98, 3.0, dz + n.z * 0.98); canopy.material = this.mats.get('webbing'); canopy.parent = this.root; canopy.isPickable = false;
    this.meshes.push(canopy); this.shadow?.addShadowCaster(canopy);
    const doors = MeshBuilder.CreateBox('doors', { width: along[0] ? 1.9 : 0.06, height: 2.5, depth: along[1] ? 1.9 : 0.06 }, s);
    doors.position.set(dx + n.x * 0.12, 1.25, dz + n.z * 0.12); doors.material = this.mats.get('glass'); doors.parent = this.root; doors.isPickable = false;
    doors.visibility = 0.6;
    this.meshes.push(doors);
    // sign
    const sign = MeshBuilder.CreatePlane('sign', { width: 5, height: 1.1 }, s);
    const yaw = Math.atan2(n.x, n.z);
    sign.rotation.y = yaw + Math.PI;
    sign.position.set(dx + n.x * 0.32, Math.min(BH - 0.8, 4.4), dz + n.z * 0.32);
    this.signTex?.dispose();
    const tex = new DynamicTexture('signTex', { width: 1024, height: 224 }, s, true);
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = '#1c1f24'; ctx.fillRect(0, 0, 1024, 224);
    ctx.fillStyle = '#f07c2a'; ctx.fillRect(0, 196, 1024, 28);
    ctx.font = 'bold 104px "Segoe UI", Arial, sans-serif'; ctx.fillStyle = '#f5f2ea'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(st.gymName.toUpperCase(), 512, 100, 980);
    tex.update();
    this.signTex = tex;
    const sm = new StandardMaterial('signMat', s); sm.diffuseTexture = tex; sm.emissiveTexture = tex; sm.emissiveColor = new Color3(0.6, 0.6, 0.6); sm.specularColor = new Color3(0, 0, 0);
    sign.material = sm; sign.parent = this.root; sign.isPickable = false;
    this.meshes.push(sign);
    this.cutGroups.push({ nx: n.x, nz: n.z, meshes: [sign, doors, canopy] });
    this.applyCutaway(this.lastCam.x, this.lastCam.z);
  }

  private st: GameState | null = null;
  /** How far below the gym floor the ground lies at a point (0 indoors, sloping down the ramp). */
  dropAt(x: number, z: number) {
    const st = this.st;
    if (!st || isOwned(st, Math.floor(x), Math.floor(z))) return 0;
    const e = st.lot.entrance;
    const d = e.side === 0 ? e.z - z : e.side === 2 ? z - e.z - 1 : e.side === 3 ? e.x - x : x - e.x - 1;
    // only the ramp slopes; to either side of it you're down on the pavement
    const c = e.side === 0 || e.side === 2 ? x - e.x - 1 : z - e.z - 1, off = Math.max(0, Math.min(1, (Math.abs(c) - 1.9) / 0.35));
    return DROP * Math.max(off, Math.min(1, Math.max(0, (d - LIP) / 2.3)));
  }

  private lastCam = { x: 0, z: 1 };
  /** Lower the walls that face the camera so the interior stays visible. */
  applyCutaway(camDirX: number, camDirZ: number) {
    this.lastCam = { x: camDirX, z: camDirZ };
    this.street.cutaway(camDirX, camDirZ);
    const stands = (nx: number, nz: number) => !this.cutaway || nx * camDirX + nz * camDirZ <= 0.15;
    for (const g of this.cutGroups) for (const m of g.meshes) m.setEnabled(stands(g.nx, g.nz));
    for (const r of this.runs) {
      const up = stands(r.nx, r.nz);
      for (const m of r.always) m.setEnabled(up);
      for (const e of r.ends) {
        const joined = stands(e.nx, e.nz);
        for (const m of e.open) m.setEnabled(up && !joined);
        for (const m of e.mitred) m.setEnabled(up && joined);
      }
    }
    this.dressing.cutaway(stands);
    this.beams.cutaway(stands);
    this.shellKey = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => (stands(x, z) ? 1 : 0)).join('');
    const roof = (this as any)._roof as Mesh | undefined;
    roof?.setEnabled(this.roofVisible && !this.cutaway);
  }

  setNight(k: number) {
    const led = this.mats.get('led');
    led.emissiveIntensity = 1.2 + k * 1.4;
    this.dressing.setNight(k);
    this.street.setNight(k);
  }

  showZones(st: GameState, on: boolean) {
    this.zoneOverlay?.dispose(); this.zoneOverlay = null;
    if (!on) return;
    const cols = new Map<string, Batch>();
    for (let z = 0; z < st.lot.h; z++) for (let x = 0; x < st.lot.w; x++) {
      const zn = st.zones[z * st.lot.w + x];
      if (zn === 'none' || !isOwned(st, x, z)) continue;
      let b = cols.get(zn); if (!b) cols.set(zn, (b = new Batch()));
      b.quad([x + 0.04, 0.04, z + 0.04], [x + 0.04, 0.04, z + 0.96], [x + 0.96, 0.04, z + 0.96], [x + 0.96, 0.04, z + 0.04], 0, 1, 0);
    }
    const root = new Mesh('zones', this.scene);
    for (const [zn, b] of cols) {
      const m = b.build('zone_' + zn, this.scene);
      const mat = new StandardMaterial('zm' + zn, this.scene);
      mat.diffuseColor = Color3.FromHexString(ZONE_BY_ID[zn].color); mat.emissiveColor = mat.diffuseColor.scale(0.6); mat.alpha = 0.45; mat.specularColor = new Color3(0, 0, 0);
      m.material = mat; m.isPickable = false; m.parent = root;
    }
    this.zoneOverlay = root;
  }

  showGrid(st: GameState, on: boolean) {
    this.gridOverlay?.dispose(); this.gridOverlay = null;
    if (!on) return;
    const lines: { x: number; y: number; z: number }[][] = [];
    for (let z = 0; z <= st.lot.h; z++) for (let x = 0; x < st.lot.w; x++) if (isOwned(st, x, z) || isOwned(st, x, z - 1)) lines.push([{ x, y: 0.03, z }, { x: x + 1, y: 0.03, z }]);
    for (let x = 0; x <= st.lot.w; x++) for (let z = 0; z < st.lot.h; z++) if (isOwned(st, x, z) || isOwned(st, x - 1, z)) lines.push([{ x, y: 0.03, z }, { x, y: 0.03, z: z + 1 }]);
    const ls = MeshBuilder.CreateLineSystem('grid', { lines: lines.map((l) => l.map((p) => new Vector3(p.x, p.y, p.z))) }, this.scene);
    ls.color = new Color3(1, 1, 1); ls.alpha = 0.18; ls.isPickable = false;
    this.gridOverlay = ls;
  }

  showPlots(st: GameState, on: boolean) {
    this.plotOverlay?.dispose(); this.plotOverlay = null;
    if (!on) return;
    const b = new Batch();
    const ps = st.lot.plotSize, pw = plotsW(st), ph = Math.floor(st.lot.h / ps);
    for (let pz = 0; pz < ph; pz++) for (let px = 0; px < pw; px++) {
      const i = pz * pw + px;
      if (st.lot.owned[i] || st.lot.locked[i]) continue;
      const x0 = px * ps + 0.15, z0 = pz * ps + 0.15, x1 = (px + 1) * ps - 0.15, z1 = (pz + 1) * ps - 0.15;
      b.quad([x0, 0.05, z0], [x0, 0.05, z1], [x1, 0.05, z1], [x1, 0.05, z0], 0, 1, 0);
    }
    const m = b.build('plots', this.scene);
    const mat = new StandardMaterial('plotMat', this.scene);
    mat.diffuseColor = new Color3(0.3, 0.8, 0.5); mat.emissiveColor = new Color3(0.15, 0.45, 0.3); mat.alpha = 0.35; mat.specularColor = new Color3(0, 0, 0);
    m.material = mat; m.isPickable = false;
    this.plotOverlay = m;
  }

  wallTypeHeights(st: GameState) { return st.walls.map((w) => WALL_BY_ID[w.type].name); }
}
