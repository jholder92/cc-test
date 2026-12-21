// The building shell and its surroundings: outdoor site, floors per zone,
// exterior walls with camera-aware cutaway, partitions, doors, windows,
// roof structure, lighting rigs, entrance and signage.
import { Color3, DynamicTexture, InstancedMesh, Mesh, MeshBuilder, PBRMaterial, Scene, StandardMaterial, TransformNode, Vector3, VertexBuffer, VertexData, type ShadowGenerator } from '@babylonjs/core';
import { Joinery, bay, terrace } from './warehouse';
import { doubleDecker } from './props';
import { CarPark } from './cars';
import { RNG } from '../util/math';
import type { GameState } from '../sim/types';
import { exteriorEdges, entrancePoints, isOwned, plotsW } from '../sim/layout';
import { ZONE_BY_ID } from '../content/objects';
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

const FLOOR_OF: Record<string, string> = { none: 'concrete' };

export class BuildingRenderer {
  root: TransformNode;
  private meshes: (Mesh|InstancedMesh)[] = [];
  private streets: {m:Mesh|InstancedMesh,nx:number,nz:number}[]=[];
  private cutGroups: { full: Mesh; cut: Mesh; frame: Mesh; roof: Mesh; glazing: Mesh; nx: number; nz: number }[] = [];
  height = 7;
  shadowBounds = { x: 0, z: 0, span: 35 };
  private zoneOverlay: Mesh | null = null;
  private gridOverlay: Mesh | null = null;
  private plotOverlay: Mesh | null = null;
  private signTex: DynamicTexture | null = null;
  roofVisible = false;
  cutaway = true;
  private lights: Mesh | null = null;
  private cars: CarPark;
  private trees: InstancedMesh[] = [];
  private treeSrc: Mesh | null = null;
  constructor(private scene: Scene, private mats: MatLib, private shadow?: ShadowGenerator) {
    this.root = new TransformNode('building', scene);
    this.cars = new CarPark(scene, shadow);
    this.buildSite();
  }

  /** Static surroundings: street, pavements, terraces, trees and parked cars. */
  private buildSite() {
    const s = this.scene;
    const g = MeshBuilder.CreateGround('site', { width: 400, height: 400 }, s);
    g.position.set(40, -0.02, 30);
    // Match the road's UV density across the 400 m backdrop.
    const uv=g.getVerticesData(VertexBuffer.UVKind)!;
    g.setVerticesData(VertexBuffer.UVKind,Array.from(uv,x=>x*100));
    g.material = this.mats.get('road');
    g.receiveShadows = true; g.isPickable = false;
  }

  /** A street tree: tapered trunk and a canopy of jittered, overlapping leaf clumps. */
  private treeTemplate() {
    if (this.treeSrc) return this.treeSrc;
    const s = this.scene;
    const parts: Mesh[] = [];
    const trunk = MeshBuilder.CreateCylinder('trunk', { height: 2.8, diameterTop: 0.14, diameterBottom: 0.26, tessellation: 10 }, s);
    trunk.position.y = 1.4;
    const r = new RNG(77);
    const clumps: Mesh[] = [];
    for (let i = 0; i < 9; i++) {
      const c = MeshBuilder.CreateIcoSphere('clump', { radius: 0.75 + r.next() * 0.45, subdivisions: 2 }, s);
      const pos = c.getVerticesData(VertexBuffer.PositionKind)!;
      for (let v = 0; v < pos.length; v += 3) {
        const j = 0.966 + r.next() * 0.056;
        pos[v] *= j; pos[v + 1] *= j * 0.85; pos[v + 2] *= j;
      }
      c.updateVerticesData(VertexBuffer.PositionKind, pos);
      const a = (i / 9) * Math.PI * 2 + r.next() * 0.5, d = i === 0 ? 0 : 0.55 + r.next() * 0.45;
      c.position.set(Math.cos(a) * d, 3.3 + r.next() * 0.9 + (i === 0 ? 0.6 : 0), Math.sin(a) * d);
      c.convertToFlatShadedMesh();
      const n = c.getTotalVertices();
      const col: number[] = [];
      for (let v = 0; v < n; v++) { const l = 0.75 + r.next() * 0.35; col.push(0.2 * l, 0.33 * l, 0.13 * l, 1); }
      c.setVerticesData(VertexBuffer.ColorKind, col);
      clumps.push(c);
    }
    const tc: number[] = [];
    for (let v = 0; v < trunk.getTotalVertices(); v++) tc.push(0.3, 0.24, 0.18, 1);
    trunk.setVerticesData(VertexBuffer.ColorKind, tc);
    parts.push(trunk, ...clumps);
    const t = Mesh.MergeMeshes(parts, true, true)!;
    const m = new PBRMaterial('treeMat', s); m.albedoColor = new Color3(1, 1, 1); m.roughness = 0.85; m.metallic = 0; m.environmentIntensity = 0.3;
    t.material = m; t.useVertexColors = true; t.isPickable = false; t.receiveShadows = true;
    t.setEnabled(false);
    this.treeSrc = t;
    return t;
  }

  rebuild(st: GameState) {
    for (const m of this.meshes) m.dispose();
    this.meshes = [];
    this.cutGroups = [];
    this.streets=[];
    const s = this.scene;
    const W = st.lot.w, H = st.lot.h;
    // building height from tallest wall
    let tallest = 0;
    for (const w of st.walls) tallest = Math.max(tallest, wallFrame(w).height);
    this.height = Math.max(6.5, Math.ceil(tallest + 0.96));
    const BH = this.height;
    // ---------- lot paving & car park
    for(const [x,z,nx,nz,count] of [[-12,-4,0,1,Math.ceil((W+17)/5.4)],[W+4,0,-1,0,Math.ceil((H+5)/5.4)]]){
      const m=terrace(x,z,nx,nz,count).build('terraces',s,this.root,this.mats);
      this.meshes.push(m); this.streets.push({m,nx,nz});
    }
    const bus=doubleDecker(s,this.mats);
    bus.position.set(W+2,0,H-4.93);
    bus.parent=this.root;
    this.meshes.push(bus);
    this.streets.push({m:bus,nx:-1,nz:0});
    this.shadow?.addShadowCaster(bus);
    const pave = new Batch();
    pave.quad([0, 0, 0], [0, 0, H], [W, 0, H], [W, 0, 0], 0, 1, 0, 0.25);
    const pm = pave.build('lot', s, this.root);
    pm.position.y = -0.005;
    // unbuilt plots read as a pale paved yard so the warehouse carries the frame
    pm.material = this.mats.get('paving');
    pm.receiveShadows = true; pm.isPickable = true; pm.metadata = { kind: 'ground' };
    this.meshes.push(pm);
    // road along the front of the lot, with a pavement between it and the lot
    const road = new Batch();
    road.quad([-60, 0, H + 1.6], [-60, 0, H + 10.5], [W + 60, 0, H + 10.5], [W + 60, 0, H + 1.6], 0, 1, 0, 0.25);
    const rm = road.build('road', s, this.root); rm.position.y = -0.012; rm.material = this.mats.get('road');
    rm.receiveShadows = true; rm.isPickable = false; this.meshes.push(rm);
    const walk = new Batch();
    walk.box(-60, -0.02, H, W + 60, 0.08, H + 1.6, 0.5);
    const wm = walk.build('pavement', s, this.root); wm.material = this.mats.get('paving'); wm.receiveShadows = true; wm.isPickable = false; this.meshes.push(wm);
    const lanes = new Batch();
    for (let x = -50; x < W + 60; x += 6) lanes.box(x - 1.3, -0.008, H + 6 - 0.075, x + 1.3, 0.0, H + 6 + 0.075, 1);
    const lm = lanes.build('lanes', s, this.root); lm.material = this.mats.get('white'); lm.isPickable = false; this.meshes.push(lm);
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
    // ---------- exterior walls, grouped by facing for cutaway
    const groups = new Map<string, { full: Batch; cut: Batch; glass: Batch; inner: Batch; innerCut: Batch; frame:Joinery; roof:Joinery; glazing:Batch; nx: number; nz: number }>();
    const T = 0.3;
    const edges = exteriorEdges(st);
    const xs = edges.map(e => e.x), zs = edges.map(e => e.z);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    this.shadowBounds = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, span: Math.hypot(x1 - x0, z1 - z0, BH) };

    for (const e of edges) {
      const nx = e.dir === 1 ? e.outsideSide : 0, nz = e.dir === 0 ? e.outsideSide : 0;
      const key = `${nx},${nz}`;
      let g = groups.get(key); if (!g) groups.set(key, (g = { full: new Batch(), cut: new Batch(), glass: new Batch(), inner: new Batch(), innerCut: new Batch(), frame:new Joinery(), roof:new Joinery(), glazing:new Batch(), nx, nz }));
      // faces: bit 4 +z, 8 -z, 16 +x, 32 -x ; the inward face goes to the interior finish batch
      const inwardBit = nz > 0 ? 8 : nz < 0 ? 4 : nx > 0 ? 32 : 16;
      const outer = 0b111111 & ~inwardBit;
      const fullBox = (b: Batch, ib: Batch, ax0: number, ay0: number, az0: number, ax1: number, ay1: number, az1: number) => { b.box(ax0, ay0, az0, ax1, ay1, az1, 0.5, outer); ib.box(ax0, ay0, az0, ax1, ay1, az1, 0.5, inwardBit); };
      // segment box: centred on the edge line, offset outward by half thickness
      let x0: number, x1: number, z0: number, z1: number;
      if (e.dir === 0) { x0 = e.x; x1 = e.x + 1; z0 = e.z + (nz > 0 ? 0 : -T); z1 = e.z + (nz > 0 ? T : 0); }
      else { z0 = e.z; z1 = e.z + 1; x0 = e.x + (nx > 0 ? 0 : -T); x1 = e.x + (nx > 0 ? T : 0); }
      const win = !e.door && ((e.dir===0?e.x:e.z)%4 === 2) && BH > 5;
      const upper=BH>9 && (nz?e.x:e.z)%4!==0;
      const top=upper?BH-3.65:BH;
      if(upper){
        fullBox(g.full,g.inner,x0,BH-0.8,z0,x1,BH,z1);
        g.glass.box(x0+Math.abs(nx)*0.12,top,z0+Math.abs(nz)*0.12,x1-Math.abs(nx)*0.12,BH-0.8,z1-Math.abs(nz)*0.12);
      }
      bay(g.frame,g.roof,win,e.x,e.z,nx,nz,BH);
      const point=(u:number,d:number)=>[e.x+(nz?u:0)-nx*d,BH+0.53*d-0.013,e.z+(nx?u:0)-nz*d];
      g.glazing.quad(point(0,0),point(0,4.1),point(1,4.1),point(1,0),nx*0.39,0.92,nz*0.39);
      if (e.door) {
        fullBox(g.full, g.inner, x0, 2.6, z0, x1, top, z1); 
        continue;
      }

      if (win) {
        fullBox(g.full, g.inner, x0, 0, z0, x1, 1.45, z1);
        fullBox(g.full,g.inner,x0,4.79,z0,x1,top,z1);
        for(let j=0;j<12;j++){
          const a=j/12,b=(j+1)/12,h=4.28+Math.sqrt(0.25-((a+b)/2-0.5)**2);
          fullBox(g.full,g.inner,x0+(nz?a:0),h,z0+(nx?a:0),nz?x0+b:x1,4.79,nx?z0+b:z1);
        }
        const gx0 = x0 + (e.dir === 0 ? 0.05 : T * 0.4), gx1 = x1 - (e.dir === 0 ? 0.05 : T * 0.4);
        const gz0 = z0 + (e.dir === 1 ? 0.05 : T * 0.4), gz1 = z1 - (e.dir === 1 ? 0.05 : T * 0.4);
        g.glass.box(gx0, 1.45, gz0, gx1, 4.77, gz1, 0.5);
      } else fullBox(g.full, g.inner, x0, 0, z0, x1, top, z1);
      fullBox(g.cut, g.innerCut, x0, 0, z0, x1, 0.14, z1);
    }
    for (const g of groups.values()) {
      const full = g.full.build('extFull', s, this.root);
      const cut = g.cut.build('extCut', s, this.root);
      const glass = g.glass.build('extGlass', s, this.root);
      const inner = g.inner.build('extInner', s, this.root);
      const innerCut = g.innerCut.build('extInnerCut', s, this.root);
      full.material = this.mats.get('brick');
      cut.material = full.material;
      inner.material = this.mats.get('stock');
      innerCut.material = inner.material;
      glass.material = this.mats.get('glass');
      for (const m of [full, cut, glass, inner, innerCut]) { m.receiveShadows = true; m.isPickable = false; this.meshes.push(m); }
      this.shadow?.addShadowCaster(full);
      (full as any)._glass = glass; (full as any)._inner = inner; (cut as any)._inner = innerCut;
      const frame=g.frame.build('steel sashes',s,this.root,this.mats);
      const roof=g.roof.build('queen post trusses',s,this.root,this.mats);
      const glazing=g.glazing.build('skylights',s,this.root);
      glazing.material=this.mats.get('glass'); glazing.isPickable=false;
      this.shadow?.addShadowCaster(frame); this.shadow?.addShadowCaster(roof);
      this.meshes.push(frame,roof,glazing);
      this.cutGroups.push({ full, cut, frame,roof,glazing,nx: g.nx, nz: g.nz });
    }
    // The open section still catches broken bands of skylight from the
    // overhead purlins. Restrict the shadow proxy to owned floor cells.
    const rafters=new Batch();
    for(let z=0;z<H;z++) for(let x=0;x<W;x++) if(isOwned(st,x,z)){
      if(x%6===0) rafters.box(x,BH,z,x+0.135,BH+0.16,z+1);

    }
    const mask=rafters.build('skylight shadows',s,this.root);
    mask.material=this.mats.get('wood'); mask.layerMask=0; mask.isPickable=false;
    this.meshes.push(mask); this.shadow?.addShadowCaster(mask);
    // ---------- partitions (interior walls)
    const part = new Batch(), partGlass = new Batch(), frames = new Batch();
    const PT = 0.1, PH = 2.7;
    for (const p of st.partitions) {
      let x0: number, x1: number, z0: number, z1: number;
      if (p.dir === 0) { x0 = p.x; x1 = p.x + 1; z0 = p.z - PT / 2; z1 = p.z + PT / 2; } else { z0 = p.z; z1 = p.z + 1; x0 = p.x - PT / 2; x1 = p.x + PT / 2; }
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
    canopy.position.set(dx + n.x * 0.8, 3.0, dz + n.z * 0.8); canopy.material = this.mats.get('steel'); canopy.parent = this.root; canopy.isPickable = false;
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
    const entranceGroup=this.cutGroups.find(g=>g.nx===n.x && g.nz===n.z);
    if(entranceGroup) for(const m of [sign,doors,canopy]) m.parent=entranceGroup.full;
    // ---------- outdoor dressing: street trees and parked cars beside the building
    this.cars.clear();
    for (const t of this.trees) t.dispose();
    this.trees = [];
    let k = 0;
    const tree = this.treeTemplate();
    for (let x = 2; x < W - 2; x += 7) {
      if (Math.abs(x - dx) < 4) continue;
      const t = tree.createInstance('tree' + k);
      t.position.set(x, 0, H + 1.0); t.rotation.y = k * 1.7; t.scaling.setAll(0.85 + ((k * 37) % 10) / 30);
      t.isPickable = false; this.trees.push(t); this.shadow?.addShadowCaster(t);
      k++;
    }
    for (const x of [-2.1,W+1.7,W*0.47]){
      const treeBack = tree.createInstance('rear tree');
      treeBack.position.set(x,0,-1.97);
      treeBack.scaling.setAll(1.14);
      treeBack.isPickable=false;
      treeBack.parent=this.root;
      this.streets.push({m:treeBack,nx:0,nz:1});
      this.meshes.push(treeBack);
      this.shadow?.addShadowCaster(treeBack);
    }
    let ci = 0;
    const lines = new Batch();
    for (let z = 1.5; z < H - 5; z += 6) for (let x = 1; x < W - 2; x += 2.7) {
      const fx = Math.floor(x), fz = Math.floor(z);
      let blocked = false;
      for (let ddz = -1; ddz <= 6; ddz++) for (let ddx = -1; ddx <= 3; ddx++) if (isOwned(st, fx + ddx, fz + ddz)) blocked = true;
      if (blocked || Math.hypot(x - ep.outside.x, z - ep.outside.z) < 7) continue;
      // sparse parking: a few cars by the street, not a sea of them
      if (z < H - 14 || ((fx * 7 + fz * 13 + ci) % 3) !== 0) { ci++; continue; }
      lines.box(x - 0.05, 0.005, z, x + 0.05, 0.012, z + 5, 1);
      // nose in or reversed in, slightly off-centre like real parking
      const flip = ((fx * 3 + fz) % 4) === 0;
      this.cars.add(x + 1.35 + (((fx * 13) % 7) - 3) * 0.03, z + 2.5 + (flip ? -0.15 : 0.15), (flip ? Math.PI : 0) + (((fx + fz) % 5) - 2) * 0.012, fx * 131 + fz * 17);
      ci++;
    }
    const lmesh = lines.build('bays', s, this.root); lmesh.material = this.mats.get('white'); lmesh.isPickable = false; this.meshes.push(lmesh);
    void k; void plotsW;
    this.applyCutaway(this.lastCam.x, this.lastCam.z);
  }

  private lastCam = { x: 0, z: 1 };
  /** Lower the walls that face the camera so the interior stays visible. */
  applyCutaway(camDirX: number, camDirZ: number) {
    this.lastCam = { x: camDirX, z: camDirZ };
    for(const tree of this.trees) tree.setEnabled(!this.cutaway || camDirZ<0.15);
    for(const {m,nx,nz} of this.streets) m.setEnabled(nx*camDirX+nz*camDirZ>0.1);
    for (const g of this.cutGroups) {
      const facing = g.nx * camDirX + g.nz * camDirZ > 0.15;
      const cut = this.cutaway && facing;
      g.frame.setEnabled(!cut);
      g.roof.setEnabled(!cut);
      g.glazing.setEnabled(!cut);
      g.full.setEnabled(!cut);
      ((g.full as any)._glass as Mesh).setEnabled(!cut);
      ((g.full as any)._inner as Mesh).setEnabled(!cut);
      g.cut.setEnabled(cut);
      ((g.cut as any)._inner as Mesh).setEnabled(cut);
    }
    const roof = (this as any)._roof as Mesh | undefined;
    roof?.setEnabled(this.roofVisible && !this.cutaway);
  }

  setNight(k: number) {
    const led = this.mats.get('led');
    led.emissiveIntensity = 1.2 + k * 1.4;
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
