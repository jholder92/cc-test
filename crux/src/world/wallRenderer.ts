import { Contact } from '../engine/contact';
// Renders climbing walls: sculpted panel surfaces with thickness, structural
// sides, padding, anchors, quickdraws, idle ropes and all route holds (thin
// instances, coloured per route).
import { Color3, Matrix, Mesh, MeshBuilder, Quaternion, Scene, TransformNode, Vector3, VertexData, type ShadowGenerator } from '@babylonjs/core';
import { V3 } from '../util/math';
import { HOLD_COLORS, HOLD_SHAPES, type HoldShape } from '../content/walls';
import type { ClimbWall } from '../sim/types';
import { wallFrame, wallLocalToWorld, wallNormal, wallPoint, wallUp, type WallFrame } from '../climbing/wallFrame';
import { surfaceLocal } from '../climbing/wallGeometry';
import type { MatLib } from '../engine/materials';
import { matField, belayDevice } from './padding';
import { buildHoldMesh } from './holdMeshes';
import { computeNormals, flipWinding } from '../character/humanMesh';

interface WallVis { root: TransformNode; key: string; pick: Mesh }

const resin: Record<string,string> = {
  pink:'#FF2A75',blue:'#1A73E8',yellow:'#F9D315',lime:'#52C41A',orange:'#FF6B1A',purple:'#722ED1',
};
const holdColorCache = HOLD_COLORS.map(c => Color3.FromHexString(resin[c.id] ?? c.hex).toLinearSpace());
const volumeColors = ['#3B6EA5','#C75438','#8A6D4B'].map(c => Color3.FromHexString(c).toLinearSpace());

export class WallRenderer {
  private gates = new Map<number,TransformNode>();
  setClipped(active: Set<number>) {
    for(const [id,gate] of this.gates) gate.setEnabled(!active.has(id));
  }
  private vis = new Map<number, WallVis>();
  private holdSrc = new Map<HoldShape, Mesh>();
  private qdSrc: Mesh;
  private holdsDirty = true;
  constructor(private scene: Scene, private mats: MatLib, private shadow?: ShadowGenerator) {
    for (const s of HOLD_SHAPES) {
      const m = buildHoldMesh(scene, s);
      m.material = s === 'volume' ? mats.get('volume') : mats.get('hold');
      m.isPickable = false;
      m.thinInstanceEnablePicking = false;
      m.receiveShadows = true;
      this.holdSrc.set(s, m);
      if (shadow) shadow.addShadowCaster(m);
    }
    const strap=MeshBuilder.CreateCylinder('sling',{height:0.132,diameter:0.023,tessellation:8},scene);
    const clips=[-1,1].map(d=>{
      const m=MeshBuilder.CreateTorus('carabiner',{diameter:0.061,thickness:0.012,tessellation:12},scene);
      m.position.y=d*0.094;m.rotation.x=Math.PI/2;m.scaling.z=1.42;return m;
    });
    const qd=Mesh.MergeMeshes([strap,...clips],true)!;
    qd.setEnabled(false);
    qd.material = mats.get('steelLight');
    qd.isPickable = false;
    this.qdSrc = qd;
  }

  markHoldsDirty() { this.holdsDirty = true; }

  sync(walls: ClimbWall[], ghostId = -1) {
    const seen = new Set<number>();
    for (const w of walls) {
      seen.add(w.id);
      const f = wallFrame(w);
      const key = f.key + '|' + w.color + '|' + w.routes.map(r=>r.id).join(',');
      const v = this.vis.get(w.id);
      if (v && v.key === key) continue;
      if (v) v.root.dispose();
      this.vis.set(w.id, this.build(w, f, key));
      this.holdsDirty = true;
    }
    for (const [id, v] of this.vis) if (!seen.has(id)) { v.root.dispose(); this.vis.delete(id); this.holdsDirty = true; }
    if (this.holdsDirty) { this.rebuildHolds(walls); this.holdsDirty = false; }
    void ghostId;
  }

  pickMesh(id: number) { return this.vis.get(id)?.pick; }

  private build(w: ClimbWall, f: WallFrame, key: string): WallVis {
    const scene = this.scene;
    const root = new TransformNode('wall' + w.id, scene);
    const W = w.width, L = f.length;
    // ---------- panel surface ----------
    const segU = Math.max(2, Math.round(W / 0.25));
    const sBreaks: number[] = [];
    let acc = 0;
    const prof = f.def.profile;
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
      wallLocalToWorld(f, p.x, p.y, p.z, p);
      pos.push(p.x, p.y, p.z);
      uv.push(u / 2.4, s / 2.4);
    }
    for (let j = 0; j < sBreaks.length - 1; j++) for (let i = 0; i < segU; i++) {
      const a = j * cols + i, b = a + 1, c = a + cols + 1, d = a + cols;
      idx.push(a, c, b, a, d, c);
    }
    const panel = this.meshFrom('panel' + w.id, pos, idx, uv, f, true);
    const ao:number[]=[];
    for(let i=0;i<uv.length;i+=2){
      const edge = Math.min(uv[i]*2.4, W-uv[i]*2.4, Math.max(0, pos[i/2*3+1]-f.matH));
      const k = 1-0.32*Math.exp(-edge*7);
      ao.push(k,k,k,1);
    }
    panel.setVerticesData('color',ao);
    panel.convertToFlatShadedMesh();
    panel.material = this.mats.wall(w.color);
    panel.parent = root;
    panel.receiveShadows = true;
    if (this.shadow) this.shadow.addShadowCaster(panel);
    // ---------- structure: sides + back + top ----------
    const back = f.minZ + Math.min(0,f.shape.fold) - 0.25;
    const sp: number[] = [], si: number[] = [], suv: number[] = [];
    const addQuad = (a: V3, b: V3, c: V3, d: V3) => {
      const k = sp.length / 3;
      sp.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
      const x = V3.sub(a,b).len()/2.4, y = V3.sub(a,d).len()/2.4;
      suv.push(0,0,x,0,x,y,0,y);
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
    const sides = this.meshFrom('wallside' + w.id, sp, si, suv, f, false);
    sides.material = this.mats.get('laminate');
    this.shadow?.addShadowCaster(sides);
    sides.parent = root;
    sides.receiveShadows = true;
    // edge trim along panel border for a finished look
    for (const u of [0, W]) {
      const pts: Vector3[] = [];
      for (const s of sBreaks) { surfaceLocal(f.shape, u, s, p); const q = wallLocalToWorld(f, p.x, p.y, p.z, new V3()); pts.push(new Vector3(q.x, q.y, q.z)); }
      const t = MeshBuilder.CreateTube('trim', { path: pts, radius: 0.035, tessellation: 6 }, scene);
      t.material = this.mats.get('trim_'+w.color); t.parent = root; t.isPickable = false;
    }

    // ---------- floor padding ----------
    const matH = f.matH;
    const padFront = f.pl.d - f.baseZ;
    if (matH > 0.1) {
      matField(f,root,this.mats,this.shadow);
    } else {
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
    // ---------- roped equipment ----------
    const disc = f.def.discipline;
    if (disc === 'toprope' || disc === 'lead' || disc === 'autobelay') {
      for (const r of w.routes) {
        const u = (r.lane[0] + r.lane[1]) / 2;
        const an = wallPoint(f, u, L - 0.15).addScaled(wallNormal(f, u, L - 0.15), 0.06);
        const anchor = MeshBuilder.CreateTorus('anc', { diameter: 0.08, thickness: 0.015, tessellation: 10 }, scene);
        anchor.position.set(an.x, an.y, an.z); anchor.material = this.mats.get('steelLight'); anchor.parent = root; anchor.isPickable = false;
        if (disc === 'autobelay') {
          const gate=belayDevice(f,u,root,this.mats,w.routes.indexOf(r),this.shadow);
          this.gates.set(r.id,gate);
          gate.onDisposeObservable.add(()=>this.gates.delete(r.id));
        } else if (disc === 'toprope') {
          const hanging=new TransformNode('idle lines',scene);
          hanging.parent=root;
          this.gates.set(r.id,hanging);
          hanging.onDisposeObservable.add(()=>this.gates.delete(r.id));
          const base = wallPoint(f, u, 0.0).addScaled(wallNormal(f, u, 0.5), 0.7);
          const path = [new Vector3(an.x, an.y, an.z), new Vector3(base.x, 1.2, base.z), new Vector3(base.x + 0.1, 0.05, base.z + 0.1)];
          const rope = MeshBuilder.CreateTube('idleRope', { path, radius: 0.0095, tessellation: 5 }, scene);
          rope.material = this.mats.get((r.id % 2) ? 'rope' : 'ropeBlue'); rope.parent = hanging; rope.isPickable = false;
          const path2 = [new Vector3(an.x, an.y, an.z), new Vector3(base.x - 0.12, 1.0, base.z - 0.05), new Vector3(base.x - 0.15, 0.05, base.z + 0.05)];
          const rope2 = MeshBuilder.CreateTube('idleRope2', { path: path2, radius: 0.0095, tessellation: 5 }, scene);
          rope2.material = rope.material; rope2.parent = hanging; rope2.isPickable = false;
        }
        if (disc === 'lead') {
          for (const s of r.quickdraws) {
            const q = this.qdSrc.createInstance('qd');
            const qp = wallPoint(f, u + 0.18, s).addScaled(wallNormal(f, u, s), 0.05);
            q.position.set(qp.x, qp.y - 0.06, qp.z); q.parent = root; q.isPickable = false;
          }
        }
      }
    }
    // pick proxy: the panel itself
    panel.isPickable = true;
    panel.metadata = { kind: 'wall', id: w.id };
    sides.isPickable = true;
    sides.metadata = { kind: 'wall', id: w.id };
    const dust=new Contact();
    let count=0;
    for (const route of w.routes) for (const h of route.holds) {
      if(h.volume || h.shape==='rung')continue;
      const n=wallNormal(f,h.u,h.s),up=wallUp(f,h.u,h.s), right=V3.cross(up,n).normalize();
      const p=wallPoint(f,h.u,h.s).addScaled(n,0.004);
      const size=h.size*(h.shape==='foot'?0.069:0.152);
      dust.imprint(p,right,up,size*1.16,size*0.82,0.58);
      if(++count%3===0 && size>0.084 && h.u>0.24 && h.u<W-0.24 && h.s<L-0.25){
        p.addScaled(up,size*0.67);
        dust.imprint(p,right,up,size*1.27,size*0.81,0.18,true);
        dust.imprint(p.addScaled(right,size*0.45),right,up,size*0.73,size*0.31,0.19,true);
      }
    }
    if(count)dust.build(root);
    return { root, key, pick: panel };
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

  private rebuildHolds(walls: ClimbWall[]) {
    const buckets = new Map<HoldShape, { m: number[]; c: number[] }>();
    for (const s of HOLD_SHAPES) buckets.set(s, { m: [], c: [] });
    const mtx = new Matrix(), q = new Quaternion(), sc = new Vector3(), tr = new Vector3();
    const rot = Matrix.Identity();
    const n = new V3(), up = new V3(), p = new V3();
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
      for (const r of w.routes) {
        const col = holdColorCache[r.color % holdColorCache.length];
        for (const h of r.holds) {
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
          const b = buckets.get(h.shape)!;
          for (let i = 0; i < 16; i++) b.m.push(mtx.m[i]);
          if (h.shape === 'rung') b.c.push(0.75, 0.55, 0.35, 1);
          else if (h.volume) {
            const v=volumeColors[(r.id+r.holds.indexOf(h))%3];
            b.c.push(v.r,v.g,v.b,1);
          }
          else b.c.push(col.r, col.g, col.b, 1);
        }
      }
    }
    for (const [s, b] of buckets) {
      const mesh = this.holdSrc.get(s)!;
      const count = b.m.length / 16;
      if (count === 0) { mesh.thinInstanceCount = 0; mesh.setEnabled(false); continue; }
      mesh.setEnabled(true);
      mesh.thinInstanceSetBuffer('matrix', new Float32Array(b.m), 16, true);
      mesh.thinInstanceSetBuffer('color', new Float32Array(b.c), 4, true);
      mesh.thinInstanceRefreshBoundingInfo(false);
    }
  }
}
