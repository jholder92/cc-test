// Renders climbing walls: sculpted panel surfaces with thickness, structural
// sides, padding, anchors, quickdraws, idle ropes and all route holds (thin
// instances, coloured per route).
import { Color3, Matrix, Mesh, MeshBuilder, Quaternion, Scene, TransformNode, Vector3, VertexData, type ShadowGenerator } from '@babylonjs/core';
import { V3 } from '../util/math';
import { HOLD_COLORS, HOLD_SHAPES, type HoldShape } from '../content/walls';
import type { ClimbWall } from '../sim/types';
import { wallFrame, wallLocalToWorld, wallNormal, wallPoint, wallUp, type WallFrame } from '../climbing/wallFrame';
import { sampleProfile, surfaceLocal } from '../climbing/wallGeometry';
import type { MatLib } from '../engine/materials';
import { buildHoldMesh } from './holdMeshes';
import { computeNormals, flipWinding } from '../character/humanMesh';

interface WallVis { root: TransformNode; key: string; pick: Mesh }

const holdColorCache = HOLD_COLORS.map((c) => Color3.FromHexString(c.hex).toLinearSpace());

export class WallRenderer {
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
    const qd = MeshBuilder.CreateBox('qd', { width: 0.03, height: 0.16, depth: 0.03 }, scene);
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
      const key = f.key + '|' + w.color + '|' + w.routes.length;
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
    panel.material = this.mats.wall(w.color);
    panel.parent = root;
    panel.receiveShadows = true;
    if (this.shadow) this.shadow.addShadowCaster(panel);
    // ---------- structure: sides + back + top ----------
    const back = f.minZ - 0.25;
    const sp: number[] = [], si: number[] = [];
    const addQuad = (a: V3, b: V3, c: V3, d: V3) => {
      const k = sp.length / 3;
      sp.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
      si.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    const tmp = [new V3(), new V3(), new V3(), new V3()];
    for (const u of [0, W]) {
      for (let j = 0; j < sBreaks.length - 1; j++) {
        const s0 = sBreaks[j], s1 = sBreaks[j + 1];
        surfaceLocal(f.shape, u, s0, tmp[0]); surfaceLocal(f.shape, u, s1, tmp[1]);
        tmp[2].set(u, tmp[1].y, back); tmp[3].set(u, tmp[0].y, back);
        const q = tmp.map((t) => wallLocalToWorld(f, t.x, t.y, t.z, new V3()));
        addQuad(q[0], q[1], q[2], q[3]);
      }
    }
    // top cap & back face
    const top = sampleProfile(prof, L);
    {
      const a = wallLocalToWorld(f, 0, top.y, top.z, new V3()), b = wallLocalToWorld(f, W, top.y, top.z, new V3());
      const c = wallLocalToWorld(f, W, top.y, back, new V3()), d = wallLocalToWorld(f, 0, top.y, back, new V3());
      addQuad(a, b, c, d);
      const e = wallLocalToWorld(f, 0, 0, back, new V3()), g = wallLocalToWorld(f, W, 0, back, new V3());
      addQuad(d, c, g, e);
    }
    const sides = this.meshFrom('wallside' + w.id, sp, si, null, f, false);
    sides.material = this.mats.get(f.def.discipline === 'kids' ? 'white' : 'steel');
    sides.parent = root;
    sides.receiveShadows = true;
    // edge trim along panel border for a finished look
    const trimPts: Vector3[] = [];
    for (const s of sBreaks) { surfaceLocal(f.shape, 0, s, p); const q = wallLocalToWorld(f, p.x, p.y, p.z, new V3()); trimPts.push(new Vector3(q.x, q.y, q.z)); }
    for (const u of [0, W]) {
      const pts: Vector3[] = [];
      for (const s of sBreaks) { surfaceLocal(f.shape, u, s, p); const q = wallLocalToWorld(f, p.x, p.y, p.z, new V3()); pts.push(new Vector3(q.x, q.y, q.z)); }
      const t = MeshBuilder.CreateTube('trim', { path: pts, radius: 0.035, tessellation: 6 }, scene);
      t.material = this.mats.get('black'); t.parent = root; t.isPickable = false;
    }
    void trimPts;
    // ---------- floor padding ----------
    const matH = f.matH;
    const padFront = f.pl.d - f.baseZ;
    if (matH > 0.1) {
      const mat = MeshBuilder.CreateBox('mat' + w.id, { width: W - 0.04, height: matH, depth: padFront + Math.max(0, -f.minZ) * 0 - 0.04 }, scene);
      const c = wallLocalToWorld(f, W / 2, matH / 2, padFront / 2, new V3());
      mat.position.set(c.x, c.y, c.z);
      mat.rotation.y = [0, -Math.PI / 2, Math.PI, Math.PI / 2][w.rot & 3];
      mat.material = this.mats.get('mat');
      mat.receiveShadows = true;
      mat.parent = root;
      mat.isPickable = false;
      // UV scale for mat seams (2 m modules)
      const uvs = mat.getVerticesData('uv');
      if (uvs) { for (let i = 0; i < uvs.length; i += 2) { uvs[i] *= W / 2; uvs[i + 1] *= padFront / 2; } mat.setVerticesData('uv', uvs); }
    } else {
      const rub = MeshBuilder.CreateBox('rub' + w.id, { width: W, height: 0.03, depth: padFront }, scene);
      const c = wallLocalToWorld(f, W / 2, 0.015, padFront / 2, new V3());
      rub.position.set(c.x, c.y, c.z);
      rub.rotation.y = [0, -Math.PI / 2, Math.PI, Math.PI / 2][w.rot & 3];
      rub.material = this.mats.get('floor_rubber');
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
          const dev = MeshBuilder.CreateBox('ab', { width: 0.32, height: 0.36, depth: 0.2 }, scene);
          const dp = wallPoint(f, u, L + 0.05).addScaled(wallNormal(f, u, L), 0.18);
          dev.position.set(dp.x, dp.y, dp.z); dev.material = this.mats.get('black'); dev.parent = root; dev.isPickable = false;
        } else if (disc === 'toprope') {
          // idle rope hanging from the anchor
          const base = wallPoint(f, u, 0.0).addScaled(wallNormal(f, u, 0.5), 0.7);
          const path = [new Vector3(an.x, an.y, an.z), new Vector3(base.x, 1.2, base.z), new Vector3(base.x + 0.1, 0.05, base.z + 0.1)];
          const rope = MeshBuilder.CreateTube('idleRope', { path, radius: 0.0055, tessellation: 5 }, scene);
          rope.material = this.mats.get((r.id % 2) ? 'rope' : 'ropeBlue'); rope.parent = root; rope.isPickable = false;
          const path2 = [new Vector3(an.x, an.y, an.z), new Vector3(base.x - 0.12, 1.0, base.z - 0.05), new Vector3(base.x - 0.15, 0.05, base.z + 0.05)];
          const rope2 = MeshBuilder.CreateTube('idleRope2', { path: path2, radius: 0.0055, tessellation: 5 }, scene);
          rope2.material = rope.material; rope2.parent = root; rope2.isPickable = false;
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
      for (const r of w.routes) {
        const col = holdColorCache[r.color % holdColorCache.length];
        for (const h of r.holds) {
          wallPoint(f, h.u, h.s, p); wallNormal(f, h.u, h.s, n); wallUp(f, h.u, h.s, up);
          // rotate up around the normal by hold.rot
          const c = Math.cos(h.rot), s = Math.sin(h.rot);
          const right = V3.cross(up, n).normalize();
          const ux = up.x * c + right.x * s, uy = up.y * c + right.y * s, uz = up.z * c + right.z * s;
          const rx = right.x * c - up.x * s, ry = right.y * c - up.y * s, rz = right.z * c - up.z * s;
          Matrix.FromValuesToRef(rx, ry, rz, 0, ux, uy, uz, 0, n.x, n.y, n.z, 0, 0, 0, 0, 1, rot);
          rot.decompose(undefined, q);
          const k = h.shape === 'rung' ? 1 : h.size;
          sc.set(k, k, k);
          tr.set(p.x, p.y, p.z);
          Matrix.ComposeToRef(sc, q, tr, mtx);
          const b = buckets.get(h.shape)!;
          for (let i = 0; i < 16; i++) b.m.push(mtx.m[i]);
          if (h.shape === 'rung') b.c.push(0.75, 0.55, 0.35, 1);
          else if (h.volume) b.c.push(0.85, 0.85, 0.83, 1);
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
