// A hole in the roof: drops falling from the rafters, a spreading puddle with ripples, and the
// bucket and yellow sign somebody has put out. Only built while the roof is leaking.
import { Color3, Mesh, MeshBuilder, PBRMaterial, StandardMaterial, TransformNode, type Scene, type ShadowGenerator } from '@babylonjs/core';
import { finishOf } from '../engine/gi';

export class LeakView {
  private root: TransformNode | null = null; private own: { dispose(): void }[] = [];
  private drops: Mesh[] = []; private rings: Mesh[] = []; private pool!: Mesh; private t = 0; private wet = 0; private key = '';
  constructor(private scene: Scene, private shadow: ShadowGenerator) {}
  private build(x: number, y: number, z: number, bucket: boolean) {
    const s = this.scene, root = this.root = new TransformNode('leak', s); root.position.set(x, y, z);
    const mat = (n: string, r: number, g: number, b: number, rough: number, metal = 0) => { const m = new PBRMaterial(n, s); m.albedoColor = new Color3(r, g, b); m.roughness = rough; m.metallic = metal; this.own.push(m); return m; };
    const add = (m: Mesh, k: PBRMaterial | StandardMaterial, cast = true) => { m.parent = root; m.material = k; m.isPickable = false; if (cast) { m.receiveShadows = true; this.shadow.addShadowCaster(m, false); } return m; };
    // an uneven pool, not a perfect circle
    const water = mat('puddle', 0.012, 0.016, 0.02, 0.05); water.alpha = 0.42; finishOf(water, { coat: 1 });
    const N = 40, path = Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2, r = 0.62 + 0.13 * Math.sin(a * 2 + 1) + 0.08 * Math.sin(a * 5 + 2) + 0.05 * Math.sin(a * 7); return [Math.cos(a) * r * 1.25, Math.sin(a) * r] as const; });
    this.pool = add(MeshBuilder.CreateDisc('puddle', { radius: 1, tessellation: N }, s), water, false); this.pool.rotation.x = Math.PI / 2;
    const p = this.pool.getVerticesData('position')!; for (let i = 0; i < p.length / 3; i++) { const l = Math.hypot(p[3 * i], p[3 * i + 1]); if (l < 0.5) continue; const q = path[Math.round((Math.atan2(p[3 * i + 1], p[3 * i]) / (Math.PI * 2)) * N + N) % N]; p[3 * i] = q[0]; p[3 * i + 1] = q[1]; } this.pool.setVerticesData('position', p); this.pool.position.y = 0.012;
    const drop = new StandardMaterial('drip', s); drop.disableLighting = true; drop.emissiveColor = new Color3(0.78, 0.88, 0.95); drop.alpha = 0.8; this.own.push(drop);
    for (let i = 0; i < 3; i++) this.drops.push(add(MeshBuilder.CreateSphere('drip', { diameterX: 0.022, diameterZ: 0.022, diameterY: 0.12, segments: 6 }, s), drop, false));
    const rm = new StandardMaterial('ripple', s); rm.disableLighting = true; rm.emissiveColor = new Color3(0.8, 0.88, 0.92); rm.alpha = 0.3; this.own.push(rm);
    for (let i = 0; i < 3; i++) { const r = add(MeshBuilder.CreateTorus('ripple', { diameter: 1, thickness: 0.018, tessellation: 28 }, s), rm, false); r.position.y = 0.016; r.scaling.y = 0.1; this.rings.push(r); }
    if (bucket) {
      const blue = mat('bucket', 0.05, 0.22, 0.42, 0.5), steel = mat('bucketHandle', 0.6, 0.62, 0.64, 0.35, 0.8);
      const b = add(MeshBuilder.CreateLathe('bucket', { shape: [[0, 0.01], [0.13, 0.01], [0.175, 0.31], [0.19, 0.31], [0.19, 0.325], [0.165, 0.325], [0.12, 0.03], [0, 0.03]].map(([a, h]) => ({ x: a, y: h, z: 0 })) as never, tessellation: 26, sideOrientation: Mesh.DOUBLESIDE }, s), blue); void b;
      const w = add(MeshBuilder.CreateDisc('bucketWater', { radius: 0.155, tessellation: 24 }, s), water, false); w.rotation.x = Math.PI / 2; w.position.y = 0.24;
      const h = add(MeshBuilder.CreateTorus('bucketHandle', { diameter: 0.36, thickness: 0.012, tessellation: 24 }, s), steel); h.position.y = 0.3; h.rotation.x = 1.25;
    }
    const yellow = mat('wetSign', 0.9, 0.62, 0.04, 0.55), ink = mat('wetInk', 0.03, 0.03, 0.03, 0.7);
    for (const k of [-1, 1]) { const g = add(MeshBuilder.CreateBox('wetSign', { width: 0.3, height: 0.62, depth: 0.018 }, s), yellow); g.position.set(1.02, 0.3, k * 0.085); g.rotation.x = k * -0.27; const t = add(MeshBuilder.CreateDisc('wetInk', { radius: 0.085, tessellation: 3, sideOrientation: Mesh.DOUBLESIDE }, s), ink, false); t.parent = g; t.position.set(0, 0.08, k * 0.011); t.rotation.z = Math.PI / 2; const u = add(MeshBuilder.CreateBox('wetInk', { width: 0.2, height: 0.022, depth: 0.004 }, s), ink, false); u.parent = g; u.position.set(0, -0.08, k * 0.01); }
  }
  /** at: where it's coming in, or null; dripping: is it raining right now? */
  step(dt: number, at: { x: number; y: number; z: number; bucket: boolean } | null, dripping: boolean) {
    const key = at ? `${at.x}|${at.y}|${at.z}|${at.bucket}` : '';
    if (key !== this.key) { this.clear(); this.key = key; if (at) { this.build(at.x, at.y, at.z, at.bucket); this.wet = Math.max(this.wet, 0.35); } }
    if (!at || !this.root) return;
    this.t += dt; this.wet += ((dripping ? 1 : 0.55) - this.wet) * Math.min(1, dt * 0.15); this.pool.scaling.setAll(this.wet);
    const H = 6.5, fall = Math.sqrt((2 * H) / 9.8);
    this.drops.forEach((d, i) => { const q = (this.t * 0.62 + i / 3) % 1, u = Math.min(1, (q * 1.6) / fall), y = H - 0.5 * 9.8 * (u * fall) ** 2, end = at.bucket ? 0.24 : 0.02; d.setEnabled(dripping && y > end && q * 1.6 < fall); d.position.y = y;
      const r = this.rings[i], e = (q * 1.6 - fall) / 0.5; r.setEnabled(dripping && e > 0 && e < 1); const k = 0.06 + e * (at.bucket ? 0.24 : 0.7); r.scaling.set(k, 0.1, k); r.position.y = at.bucket ? 0.245 : 0.016; r.visibility = 1 - e; });
  }
  private clear() { this.root?.dispose(); for (const m of this.own) m.dispose(); this.own = []; this.drops = []; this.rings = []; this.root = null; }
}
