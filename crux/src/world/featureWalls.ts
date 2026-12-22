// The unusual walls: a sculpted block with hand cracks running up it, a refrigerated room with a
// frozen waterfall inside, and a plain wall that a projector turns into an arcade game.
// Room-local axes match the drop zones: x along the wall from the far end, z out into the gym.
import { Color3, Constants, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, StandardMaterial, TransformNode, Vector3, VertexData, type Scene, type ShadowGenerator } from '@babylonjs/core';
import type { MatLib } from '../engine/materials';
import { Contact } from '../engine/contact';
import { wallLocalToWorld, wallNormal, wallPoint, type WallFrame } from '../climbing/wallFrame';
import { rotYaw } from '../climbing/wallGeometry';
import { ROOM, crackAt, iceBump } from '../climbing/special';
import type { ClimbWall } from '../sim/types';
import { V3, RNG, clamp, hash2, smooth } from '../util/math';
import type { Brand } from '../content/brands';
import { finishOf } from '../engine/gi';
import { drawLogo } from './logos';
import { Penguin } from './penguin';

interface Geo { p: number[]; n: number[]; c: number[]; i: number[] }
const geo = (): Geo => ({ p: [], n: [], c: [], i: [] });
const frameNode = (scene: Scene, f: WallFrame, parent: TransformNode, name: string) => {
  const o = wallLocalToWorld(f, f.pl.w, 0, 0), t = new TransformNode(name, scene);
  t.parent = parent; t.position.set(o.x, 0, o.z); t.rotation.y = rotYaw(f.pl.rot); return t;
};
/** `face` is the axis the sheet should look along: 1 up, 2 out into the room */
const toMesh = (g: Geo, name: string, scene: Scene, uv?: number[], face = 2) => {
  const P = g.p, I = g.i; let sum = 0, q = (face + 1) % 3, r = (face + 2) % 3;
  for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; sum += (P[b + q] - P[a + q]) * (P[c + r] - P[a + r]) - (P[b + r] - P[a + r]) * (P[c + q] - P[a + q]); }
  if (sum > 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
  const m = new Mesh(name, scene), v = new VertexData(); v.positions = g.p; v.indices = g.i; v.colors = g.c;
  if (g.n.length) v.normals = g.n; else { const n: number[] = []; VertexData.ComputeNormals(g.p, g.i, n); v.normals = n; }
  if (uv) v.uvs = uv; v.applyToMesh(m); m.isPickable = false; m.receiveShadows = true; return m;
};

// ------------------------------------------------------------------ cracks
/** How far the carved face stands in front of the dark board behind it. */
export const SLAB = 0.24;
export function crackFace(scene: Scene, mats: MatLib, f: WallFrame, w: ClimbWall, parent: TransformNode, shadow?: ShadowGenerator) {
  const node = frameNode(scene, f, parent, 'crack face'), W = f.pl.w, L = f.length, g = geo(), uv: number[] = [], X = (u: number) => W - u;
  const rng = new RNG(w.id * 17 + 5), rows = Math.round(L / 0.11), cs = w.routes.map((r) => (r.lane[0] + r.lane[1]) / 2).sort((a, b) => a - b);
  // one block between each pair of cracks, a little proud or shy of its neighbour
  for (let b = 0; b <= cs.length; b++) {
    const off = b ? rng.range(-0.02, 0.035) : 0, cols = 9, base = g.p.length / 3, tone = rng.range(0.93, 1.05);
    for (let j = 0; j <= rows; j++) {
      const s = (j / rows) * L, l = b ? crackAt(cs[b - 1], s) : null, r = b < cs.length ? crackAt(cs[b], s) : null;
      const a = l ? l.u + l.half : 0, z = r ? r.u - r.half : W;
      // the lips are worn round, so each edge is two rings: in the crack, then on the face
      for (let k = 0; k <= cols + 2; k++) {
        const edge = k === 0 || k === cols + 2, t = clamp((k - 1) / cols, 0, 1), near = Math.min(k - 1, cols + 1 - k);
        const u = edge ? (k ? z : a) : a + 0.016 + (z - a - 0.032) * t;
        const rough = 0.018 * (hash2(Math.round(u * 9), Math.round(s * 6)) - 0.5) + (0.075 * Math.sin(u * 2.3 + s * 0.7 + w.id) * Math.sin(s * 1.1 + 2) + 0.035 * Math.sin(s * 3.1 + 1.3 * Math.sin(u * 1.7))) * Math.min(1, Math.max(0, near) / 3);
        g.p.push(X(u), s, edge ? -SLAB : off + (near <= 0 ? -0.012 : rough));
        const q = edge ? 0.12 : near <= 0 ? 0.72 : tone;
        const st = s * 2.6 + 0.5 * Math.sin(u * 1.4 + b) + 0.3 * Math.sin(s * 9), band = edge ? 1 : 0.94 + 0.09 * Math.sin(st) + 0.05 * Math.sin(st * 3.7 + 1);
        g.c.push(q * band, q * band * (0.94 + 0.06 * band), q * band * (0.86 + 0.14 * band), 1); uv.push(u / 2, s / 2);
      }
    }
    const n = cols + 3; for (let j = 0; j < rows; j++) for (let k = 0; k < n - 1; k++) { const a = base + j * n + k; g.i.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  }
  const m = toMesh(g, 'crack blocks', scene, uv); m.parent = node; m.material = mats.get('sandstone'); shadow?.addShadowCaster(m);
  // a lid so the top doesn't show the gap behind
  const lid = MeshBuilder.CreateBox('lid', { width: W, height: 0.05, depth: SLAB + 0.12 }, scene); lid.position.set(W / 2, L + 0.02, -SLAB / 2); lid.material = mats.get('webbing'); lid.parent = node; lid.isPickable = false; shadow?.addShadowCaster(lid);
  return m;
}

// ------------------------------------------------------------------ ice
let frost: PBRMaterial | null = null;
/** Triple glazing with ice creeping in from the edges of every pane. */
function frostGlass(scene: Scene) {
  if (frost && frost.getScene() === scene) return frost;
  const S = 256, t = new DynamicTexture('frost', { width: S, height: S }, scene, true), c = t.getContext() as unknown as CanvasRenderingContext2D, im = c.createImageData(S, S), d = im.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const e = Math.min(x, y, S - x, S - y) / S, n = hash2(x >> 1, y >> 1) * 0.35 + hash2(x >> 3, y >> 3) * 0.35 + hash2(x >> 5, y >> 4) * 0.3, k = clamp(1 - e / (0.04 + 0.13 * n), 0, 1), i = (y * S + x) * 4;
    d[i] = 214 + 30 * k; d[i + 1] = 233 + 16 * k; d[i + 2] = 244 + 8 * k; d[i + 3] = 255 * (0.02 + 0.55 * k * k + 0.02 * n);
  }
  c.putImageData(im, 0, 0); t.update(); t.hasAlpha = true;
  const m = new PBRMaterial('frost glass', scene); m.albedoTexture = t; m.useAlphaFromAlbedoTexture = true; m.transparencyMode = 2; m.roughness = 0.08; m.metallic = 0; m.environmentIntensity = 0.8; m.backFaceCulling = false; m.forceDepthWrite = false; m.useRadianceOverAlpha = m.useSpecularOverAlpha = false;
  return (frost = m);
}

export class IceRoom {
  readonly root: TransformNode; private strips: { m: Mesh; x: number; v: number; a: number }[] = []; private fans: Mesh[] = []; private D: number; readonly W: number;
  constructor(private scene: Scene, private mats: MatLib, private f: WallFrame, parent: TransformNode, private shadow?: ShadowGenerator) {
    this.root = frameNode(scene, f, parent, 'freezer'); this.W = f.pl.w; this.D = f.pl.d - f.baseZ;
    this.ice(); this.shell(); this.snow();
  }
  private put(m: Mesh, mat: string | PBRMaterial, cast = true) { m.material = typeof mat === 'string' ? this.mats.get(mat) : mat; m.parent = this.root; m.isPickable = false; m.receiveShadows = true; if (cast) this.shadow?.addShadowCaster(m); return m; }
  private box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: string | PBRMaterial, cast = true) { const m = MeshBuilder.CreateBox('b', { width: x1 - x0, height: y1 - y0, depth: z1 - z0 }, this.scene); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return this.put(m, mat, cast); }

  private ice() {
    const { W, f } = this, L = f.length, nu = Math.round((W - 0.3) / 0.075), ns = Math.round(L / 0.085), g = geo(), p = new V3(), n = new V3(), o = wallLocalToWorld(f, W, 0, 0), a = rotYaw(f.pl.rot), ca = Math.cos(a), sa = Math.sin(a);
    const local = (u: number, s: number, out: number) => { wallPoint(f, u, s, p); wallNormal(f, u, s, n); p.addScaled(n, out); const x = p.x - o.x, z = p.z - o.z; return [x * ca - z * sa, p.y, x * sa + z * ca]; };
    for (let j = 0; j <= ns; j++) for (let i = 0; i <= nu; i++) {
      const u = 0.15 + ((W - 0.3) * i) / nu, s = (j / ns) * L, b = iceBump(u, s);
      g.p.push(...local(u, s, b));
      // deep blue where it's thick and hollow, milky where it has frozen in layers
      const milk = clamp((b - 0.075) * 8 + 0.3 * Math.sin(u * 2.7 + Math.sin(s * 0.8) * 1.4), 0, 1), k = 0.62 + 0.38 * milk;
      g.c.push((0.16 + 0.62 * milk) * k, (0.5 + 0.38 * milk) * k, (0.74 + 0.2 * milk) * k, 1);
    }
    for (let j = 0; j < ns; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; g.i.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2); }
    this.put(toMesh(g, 'ice', this.scene), 'ice');
    // icicles along the lip and a free-standing curtain or two
    const spikes: Mesh[] = [], r = new RNG(Math.round(W * 31));
    const spike = (x: number, y: number, z: number, h: number, w: number) => { const m = MeshBuilder.CreateLathe('i', { shape: [[w, 0], [w * 0.86, -h * 0.12], [w * 0.62, -h * 0.4], [w * 0.4, -h * 0.68], [w * 0.16, -h * 0.92], [0.001, -h]].map(([q, y]) => new Vector3(q, y, 0)), tessellation: 7 }, this.scene); m.position.set(x, y, z); m.bakeCurrentTransformIntoVertices(); spikes.push(m); };
    for (let i = 0; i < W * 7; i++) { const u = r.range(0.2, W - 0.2), s = r.chance(0.55) ? L - 0.02 : r.range(2.2, L - 0.5), q = local(u, s, iceBump(u, s) + 0.02); spike(q[0], q[1], q[2], r.range(0.18, 0.75) * (s > L - 0.1 ? 1.25 : 0.7), r.range(0.02, 0.05)); }
    for (let i = 0; i < W * 5; i++) spike(r.range(0.2, W - 0.2), f.height + ROOM.over - 0.1, this.D - r.range(0.16, 0.3), r.range(0.08, 0.34), r.range(0.012, 0.026));
    const m = Mesh.MergeMeshes(spikes, true, true)!, c = new Float32Array(m.getTotalVertices() * 4); for (let i = 0; i < c.length; i += 4) { c[i] = 0.72; c[i + 1] = 0.88; c[i + 2] = 0.96; c[i + 3] = 1; }
    m.setVerticesData('color', c); this.put(m, 'ice');
  }

  /** Thick white panels to waist height, frosted glazing above, chillers on the roof. */
  private shell() {
    const { W, D, f, scene } = this, H = f.height + ROOM.over, T = ROOM.wall, z0 = -f.baseZ + 0.03, dw = ROOM.door, kick = 0.62, glass = frostGlass(scene), F = 'webbing', P = 'coldPanel';
    const pane = (w: number, h: number, x: number, y: number, z: number, ry: number, rx = 0) => { const m = MeshBuilder.CreatePlane('pane', { width: w, height: h, sideOrientation: Mesh.DOUBLESIDE }, scene); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); this.put(m, glass, false); m.receiveShadows = false; return m; };
    const midH = kick + (H - kick) * 0.48;
    // sides
    for (const x of [0, W - T]) {
      this.box(x ? x : -0.015, 0, z0 - 0.02, x ? W + 0.015 : T, H, 0.1, P);                       // behind the ice
      this.box(x, 0, 0.1, x + T, kick, D - T, P);
      const n = Math.max(1, Math.round((D - 0.1) / 1.5));
      for (let i = 0; i <= n; i++) { const z = 0.1 + ((D - T - 0.1) * i) / n; if (i) this.box(x + 0.02, kick, z - 0.035, x + T - 0.02, H, z + 0.035, F); if (i < n) for (const [a, b] of [[kick, midH], [midH, H]]) pane((D - T - 0.1) / n - 0.07, b - a - 0.06, x + T / 2, (a + b) / 2, 0.1 + ((D - T - 0.1) * (i + 0.5)) / n, Math.PI / 2); }
      this.box(x + 0.02, midH - 0.03, 0.1, x + T - 0.02, midH + 0.03, D - T, F);
      this.box(x, kick, 0.1, x + T, kick + 0.05, D, F);
    }
    // front: glazing, then the doorway at the far x end
    const fx1 = W - dw - T, n = Math.max(1, Math.round((fx1 - T) / 1.35));
    this.box(T, 0, D - T, fx1, kick, D, P); this.box(T, kick, D - T, fx1, kick + 0.05, D, F);
    for (let i = 0; i <= n; i++) { const x = T + ((fx1 - T) * i) / n; this.box(x - 0.035, i === n ? 0 : kick, D - T + 0.02, x + 0.035, H, D - 0.02, F); if (i < n) for (const [a, b] of [[kick, midH], [midH, H]]) pane((fx1 - T) / n - 0.07, b - a - 0.06, T + ((fx1 - T) * (i + 0.5)) / n, (a + b) / 2, D - T / 2, 0); }
    this.box(T, midH - 0.03, D - T + 0.02, W - T, midH + 0.03, D - 0.02, F);
    this.box(fx1 + 0.03, ROOM.doorH, D - T, W - T, ROOM.doorH + 0.42, D, P);
    pane(dw - 0.06, midH - ROOM.doorH - 0.48, W - T - dw / 2, (ROOM.doorH + 0.42 + midH) / 2, D - T / 2, 0); pane(dw - 0.06, H - midH - 0.06, W - T - dw / 2, (H + midH) / 2, D - T / 2, 0);
    // roof
    const cx = Math.max(2, Math.round(W / 1.6)), cz = 2;
    this.box(0, H, z0, W, H + 0.1, 0.12, P); for (const z of [0.12, D - T]) this.box(0, H, z, W, H + 0.1, z + T, F); for (const x of [0, W - T]) this.box(x, H, 0.1, x + T, H + 0.1, D, F);
    for (let i = 1; i < cx; i++) this.box((W * i) / cx - 0.03, H + 0.01, 0.1, (W * i) / cx + 0.03, H + 0.09, D - T, F);
    for (let i = 0; i < cx; i++) for (let j = 0; j < cz; j++) pane(W / cx - 0.08, (D - 0.1) / cz - 0.08, (W * (i + 0.5)) / cx, H + 0.05, 0.1 + ((D - 0.1) * (j + 0.5)) / cz, 0, Math.PI / 2);
    // cold strip lights in the corners of the ceiling
    for (const x of [T + 0.05, W - T - 0.05]) this.box(x - 0.025, H - 0.08, 0.35, x + 0.025, H - 0.045, D - T - 0.1, 'iceLight', false);
    this.box(T + 0.05, H - 0.08, D - T - 0.07, W - T - 0.05, H - 0.045, D - T - 0.03, 'iceLight', false);
    // two chillers with fans, and lagged pipes down into the back
    const q = Math.max(1, Math.round(W / 3.2));
    for (let i = 0; i < q; i++) {
      const x = (W * (i + 0.5)) / q, z = z0 + 0.55; this.box(x - 0.62, H + 0.14, z - 0.4, x + 0.62, H + 0.82, z + 0.4, 'coldPanel'); this.box(x - 0.64, H + 0.1, z - 0.42, x + 0.64, H + 0.16, z + 0.42, F);
      for (const d of [-0.3, 0.3]) {
        const ring = MeshBuilder.CreateTorus('r', { diameter: 0.5, thickness: 0.035, tessellation: 24 }, scene); ring.rotation.x = Math.PI / 2; ring.position.set(x + d, H + 0.5, z + 0.41); this.put(ring, F, false);
        const back = MeshBuilder.CreateDisc('d', { radius: 0.24, tessellation: 20, sideOrientation: Mesh.DOUBLESIDE }, scene); back.position.set(x + d, H + 0.5, z + 0.404); this.put(back, 'black', false);
        const bl = Mesh.MergeMeshes([0, 1, 2, 3].map((k) => { const b = MeshBuilder.CreateBox('b', { width: 0.085, height: 0.2, depth: 0.012 }, scene); b.position.y = 0.115; b.rotation.y = 0.35; b.bakeCurrentTransformIntoVertices(); b.rotation.z = (k * Math.PI) / 2; b.bakeCurrentTransformIntoVertices(); return b; }), true)!;
        bl.position.set(x + d, H + 0.5, z + 0.418); this.put(bl, 'steelLight', false); this.fans.push(bl);
      }
      const pipe = MeshBuilder.CreateTube('p', { path: [new Vector3(x + 0.5, H + 0.3, z - 0.2), new Vector3(x + 0.8, H + 0.3, z - 0.2), new Vector3(x + 0.8, H - 0.1, z - 0.2)], radius: 0.045, tessellation: 10 }, scene); this.put(pipe, 'black');
    }
    // sign and thermometer over the door
    const sg = (w: number, h: number, x: number, y: number, draw: (c: CanvasRenderingContext2D, A: number, B: number) => void) => {
      const B = 160, A = Math.round((B * w) / h), t = new DynamicTexture('freezer sign', { width: A, height: B }, scene, true); draw(t.getContext() as unknown as CanvasRenderingContext2D, A, B); t.update(); t.anisotropicFilteringLevel = 8;
      const m = new PBRMaterial('freezer sign', scene); m.albedoTexture = t; m.emissiveTexture = t; m.emissiveColor = new Color3(0.55, 0.55, 0.55); m.roughness = 0.5; m.metallic = 0;
      const pl = MeshBuilder.CreatePlane('sign', { width: w, height: h }, scene); pl.rotation.y = Math.PI; pl.position.set(x, y, D + 0.008); this.put(pl, m, false); pl.onDisposeObservable.add(() => { t.dispose(); m.dispose(); });
    };
    sg(dw - 0.12, 0.34, W - T - dw / 2, ROOM.doorH + 0.21, (c, A, B) => { c.fillStyle = '#0e3a56'; c.fillRect(0, 0, A, B); c.fillStyle = '#c9f0ff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 66px system-ui, sans-serif'; c.fillText('THE FREEZER', A / 2, B * 0.36, A * 0.9); c.font = '800 48px system-ui, sans-serif'; c.fillStyle = '#ffd27a'; c.fillText('−12°C  ·  bring a coat', A / 2, B * 0.76, A * 0.88); });
    // the strip curtain that keeps the cold in
    const sm = this.mats.get('stripCurtain'), ns = Math.round(dw / 0.13);
    for (let i = 0; i < ns; i++) { const m = MeshBuilder.CreateBox('strip', { width: dw / ns + 0.02, height: ROOM.doorH - 0.04, depth: 0.006 }, scene); m.setPivotPoint(new Vector3(0, ROOM.doorH / 2, 0)); const x = W - T - dw + (dw * (i + 0.5)) / ns; m.position.set(x, ROOM.doorH / 2 + 0.03, D - T / 2 + (i % 2) * 0.012); this.put(m, sm, false); m.receiveShadows = false; this.strips.push({ m, x, v: 0, a: 0 }); }
    // spare axes and a shovel hung by the door, where you'd hire them
    for (let i = 0; i < 3; i++) { const x = fx1 - 0.35 - i * 0.22; const sh = this.box(x - 0.012, 0.14, D + 0.012, x + 0.012, 0.56, D + 0.036, ['orange', 'gold', 'poolTile'][i]); sh.receiveShadows = true; const hd = this.box(x - 0.13, 0.54, D + 0.014, x + 0.05, 0.565, D + 0.034, 'steelLight'); hd.rotation.z = 0.2; }
    const c = new Contact(), pts: [number, number][] = [[0, z0], [0, D], [W, D], [W, z0]];
    pts.forEach(([x, z], i) => { const sx = x < 1 ? -1 : 1, k = c.point(x - sx * 0.03, 0.015, z - 0.03, 0.5); c.point(x + sx * 0.22, 0.015, z + 0.22, 0); if (i) c.strip(k - 2, k - 1, k + 1, k); }); c.build(this.root);
  }
  /** packed snow, drifted against the foot of the ice and into the corners */
  private snow() {
    const { W, D } = this, T = ROOM.wall, nx = Math.round(W / 0.14), nz = Math.round(D / 0.14), g = geo();
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = T + ((W - 2 * T) * i) / nx, z = 0.02 + ((D - T - 0.02) * j) / nz, e = Math.min(x - T, W - T - x), foot = smooth(1 - z / 0.55), path = smooth((x - (W - T - ROOM.door)) / 0.4) * smooth((z - 1) / 0.6);
      const n = hash2(Math.round(x * 2.2), Math.round(z * 2.2)) * 0.5 + 0.5 * Math.sin(x * 3.1 + z * 2.3);
      g.p.push(x, 0.03 + 0.014 * n * (1 - path) + 0.2 * foot + 0.13 * smooth(1 - e / 0.45) * (1 - path), z);
      const k = 0.93 + 0.05 * n - 0.1 * path; g.c.push(k * 0.97, k, k * 1.03, 1);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; g.i.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
    const uv: number[] = []; for (let i = 0; i < g.p.length; i += 3) uv.push(g.p[i], g.p[i + 2]);
    this.put(toMesh(g, 'snow', this.scene, uv, 1), 'snow', false);
  }
  /** curtains part for whoever walks through; the fans never stop */
  private pet: Penguin | null = null;
  step(dt: number, near: { x: number; z: number }[], penguin = false) {
    if (penguin !== !!this.pet) { this.pet?.dispose(); this.pet = penguin ? new Penguin(this.scene, this.mats, this.root, this.W, this.D, this.shadow) : null; }
    for (const f of this.fans) f.rotation.z += dt * 14;
    const o = this.root.position, a = this.root.rotation.y, ca = Math.cos(a), sa = Math.sin(a), T = ROOM.wall;
    const loc = near.map((q) => { const x = q.x - o.x, z = q.z - o.z; return { x: x * ca - z * sa, z: x * sa + z * ca - (this.D - T / 2) }; }).filter((q) => Math.abs(q.z) < 0.55);
    if (this.pet) this.pet.step(dt, near.map((q) => { const x = q.x - o.x, z = q.z - o.z; return { x: x * ca - z * sa, z: x * sa + z * ca }; }));
    for (const s of this.strips) {
      let push = 0; for (const q of loc) { const d = Math.abs(q.x - s.x); if (d < 0.36) push += (1 - d / 0.36) * (q.z > 0 ? -1 : 1) * (0.62 - Math.abs(q.z)) * 1.5; }
      s.v += (-s.a * 34 - s.v * 3.4 + push * 40) * dt; s.a = clamp(s.a + s.v * dt, -1.2, 1.2); s.m.rotation.x = s.a;
    }
  }
}

// ------------------------------------------------------------------ the game wall
const NEON = ['#ff5f8a', '#ffd34d', '#4df0c0', '#5fb7ff', '#c08bff'];
export interface Player { id: number; u: number; s: number; hands: { u: number; s: number }[] }
/** Moving targets thrown on to the wall by a projector; hands that reach one pop it. */
export class GameWall {
  readonly root: TransformNode; private t = 0; private wait = 0; private tex: DynamicTexture; private mode = 0; private left = 45; score = 0; best = 40; onPop: ((x: number, y: number, z: number) => void) | null = null;
  private dots: { u: number; s: number; r: number; c: number; age: number; vu: number; vs: number }[] = []; private pops: { u: number; s: number; age: number; c: number }[] = []; private A: number; private B: number; private k: number; private L: number; private W: number; private spots: { u: number; s: number }[];
  constructor(scene: Scene, mats: MatLib, private f: WallFrame, w: ClimbWall, parent: TransformNode, shadow?: ShadowGenerator) {
    this.root = frameNode(scene, f, parent, 'game wall'); const W = (this.W = f.pl.w), L = (this.L = f.length); this.k = Math.min(112, 1024 / W); this.A = Math.round(W * this.k); this.B = Math.round(L * this.k);
    this.spots = w.routes.flatMap((r) => r.holds.filter((h) => !h.foot && h.s > 1.1).map((h) => ({ u: h.u, s: h.s })));
    this.tex = new DynamicTexture('game', { width: this.A, height: this.B }, scene, true); this.tex.anisotropicFilteringLevel = 4;
    const m = new StandardMaterial('projection', scene); m.disableLighting = true; m.emissiveTexture = this.tex; m.diffuseColor = m.specularColor = Color3.Black(); m.alphaMode = Constants.ALPHA_ADD; m.alpha = 0.86; m.backFaceCulling = false; m.disableDepthWrite = true;
    const p = MeshBuilder.CreatePlane('projection', { width: W, height: L }, scene); p.rotation.y = Math.PI; p.position.set(W / 2, L / 2, 0.012); p.material = m; p.parent = this.root; p.isPickable = false; p.onDisposeObservable.add(() => { this.tex.dispose(); m.dispose(); });
    // the projector on its arm, reaching out over the mats
    const box = (x: number, y: number, z: number, a: number, b: number, d: number, mat: string) => { const q = MeshBuilder.CreateBox('b', { width: a, height: b, depth: d }, scene); q.position.set(x, y, z); q.material = mats.get(mat); q.parent = this.root; q.isPickable = false; q.receiveShadows = true; shadow?.addShadowCaster(q); return q; };
    const y = L + 0.32, z = 2.35; for (const x of [W / 2 - 0.3, W / 2 + 0.3]) { box(x, y, z / 2 - 0.1, 0.05, 0.05, z + 0.2, 'webbing'); box(x, L + 0.12, -0.1, 0.05, 0.44, 0.05, 'webbing'); }
    const body = box(W / 2, y - 0.15, z, 0.62, 0.2, 0.44, 'ceramic'); body.rotation.x = -0.62; const lens = MeshBuilder.CreateCylinder('lens', { diameter: 0.15, height: 0.08, tessellation: 20 }, scene); lens.position.set(W / 2, y - 0.3, z - 0.2); lens.rotation.x = Math.PI / 2 - 0.62; lens.material = mats.get('glassDark'); lens.parent = this.root; lens.isPickable = false;
    // light in the dusty air
    const g = geo(), o = [W / 2, y - 0.3, z - 0.24], c4 = [[0, L], [W, L], [W, 0.4], [0, 0.4]]; g.p.push(...o); g.c.push(0.42, 0.72, 1, 0.13); for (const [x, yy] of c4) { g.p.push(x, yy, 0.03); g.c.push(0.42, 0.72, 1, 0); } for (let i = 0; i < 4; i++) g.i.push(0, 1 + i, 1 + ((i + 1) % 4));
    const beam = toMesh(g, 'beam', scene), bm = new StandardMaterial('beam', scene); bm.disableLighting = true; bm.emissiveColor = Color3.White(); bm.alphaMode = Constants.ALPHA_ADD; bm.backFaceCulling = false; bm.disableDepthWrite = true; bm.alpha = 0.99; beam.hasVertexAlpha = true; beam.material = bm; beam.parent = this.root; beam.receiveShadows = false; beam.onDisposeObservable.add(() => bm.dispose());
    for (let i = 0; i < 5; i++) this.spawn(); this.draw([]);
  }
  private spawn() { const q = this.spots.length ? this.spots[Math.floor(Math.random() * this.spots.length)] : { u: this.W / 2, s: 2 }, drift = this.mode === 1; this.dots.push({ u: drift ? Math.random() * this.W : q.u, s: drift ? 1 + Math.random() * (this.L - 1.4) : q.s, r: 0.17 + Math.random() * 0.09, c: Math.floor(Math.random() * 5), age: -Math.random() * 1.5, vu: drift ? (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.3) : 0, vs: 0 }); }
  step(dt: number, players: Player[]) {
    this.t += dt; this.left -= dt; if (this.left < 0) { this.best = Math.max(this.best, this.score); this.score = 0; this.left = 45; this.mode = 1 - this.mode; this.dots = []; }
    for (const d of this.dots) { d.age += dt; d.u += d.vu * dt; if (d.u < 0.25 || d.u > this.W - 0.25) d.vu *= -1; }
    for (const p of this.pops) p.age += dt; this.pops = this.pops.filter((p) => p.age < 0.7);
    this.dots = this.dots.filter((d) => {
      if (d.age < 0.1) return true;
      const hit = players.some((p) => p.hands.some((h) => Math.hypot(h.u - d.u, h.s - d.s) < d.r + 0.13));
      if (hit) { this.pops.push({ u: d.u, s: d.s, age: 0, c: d.c }); this.score += 5; const q = wallPoint(this.f, d.u, d.s); this.onPop?.(q.x, q.y, q.z); }
      return !hit && d.age < 9;
    });
    while (this.dots.length < 4 + players.length * 2) this.spawn();
    if ((this.wait -= dt) > 0) return; this.wait = 1 / 14; this.draw(players);
  }
  private draw(players: Player[]) {
    const c = this.tex.getContext() as unknown as CanvasRenderingContext2D, { A, B, k, L, t } = this, X = (u: number) => u * k, Y = (s: number) => (L - s) * k;
    c.globalCompositeOperation = 'source-over'; const bg = c.createLinearGradient(0, 0, 0, B); bg.addColorStop(0, '#161a4a'); bg.addColorStop(0.6, '#241545'); bg.addColorStop(1, '#0a0716'); c.fillStyle = bg; c.fillRect(0, 0, A, B); c.globalCompositeOperation = 'lighter';
    c.lineWidth = 1.5; c.strokeStyle = 'rgba(96,120,255,.22)'; const cell = 0.5 * k, sh = (t * 12) % cell; for (let x = 0; x < A; x += cell) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, B); c.stroke(); } for (let y = sh; y < B; y += cell) { c.beginPath(); c.moveTo(0, y); c.lineTo(A, y); c.stroke(); }
    for (const p of players) { const g = c.createRadialGradient(X(p.u), Y(p.s), 10, X(p.u), Y(p.s), 0.95 * k); g.addColorStop(0, 'rgba(90,255,220,.34)'); g.addColorStop(1, 'rgba(90,255,220,0)'); c.fillStyle = g; c.fillRect(0, 0, A, B); }
    for (const d of this.dots) if (d.age > 0) {
      const pop = Math.min(1, d.age * 4), r = d.r * k * pop * (1 + 0.07 * Math.sin(t * 6 + d.u * 5)), x = X(d.u), y = Y(d.s) + Math.sin(t * 2 + d.u * 3) * 3; c.strokeStyle = c.fillStyle = NEON[d.c]; c.lineWidth = 5; c.globalAlpha = 0.95; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.globalAlpha = 0.42; c.beginPath(); c.arc(x, y, r * 0.72, 0, 7); c.fill();
      // time left, as a ring that runs down
      c.globalAlpha = 0.8; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r + 7, -1.57, -1.57 + 6.283 * Math.max(0, 1 - d.age / 9)); c.stroke();
      if (this.mode) { c.globalAlpha = 1; c.fillStyle = '#fff'; for (const e of [-1, 1]) { c.beginPath(); c.arc(x + e * r * 0.3, y - r * 0.1, r * 0.17, 0, 7); c.fill(); } }
    }
    for (const p of this.pops) { const q = p.age / 0.7; c.globalAlpha = 1 - q; c.strokeStyle = c.fillStyle = NEON[p.c]; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 + p.u, r = (0.15 + smooth(q) * 0.55) * k; c.beginPath(); c.arc(X(p.u) + Math.cos(a) * r, Y(p.s) + Math.sin(a) * r, 6 * (1 - q) + 1.5, 0, 7); c.fill(); } c.font = `900 ${0.26 * k}px system-ui, sans-serif`; c.textAlign = 'center'; c.fillText('+5', X(p.u), Y(p.s + 0.2 + q * 0.4)); }
    c.globalAlpha = 1; c.textBaseline = 'top'; c.fillStyle = '#ffffff'; c.font = `900 ${0.3 * k}px system-ui, sans-serif`; c.textAlign = 'left'; c.fillText(String(this.score).padStart(3, '0'), 0.18 * k, 0.12 * k); c.textAlign = 'right'; c.fillText(`${Math.ceil(this.left)}s`, A - 0.18 * k, 0.12 * k);
    c.textAlign = 'center'; c.font = `800 ${0.17 * k}px system-ui, sans-serif`; c.fillStyle = 'rgba(255,255,255,.75)'; c.fillText(this.mode ? 'GRAB THE GHOSTLETS' : 'DOT DASH', A / 2, 0.16 * k); c.fillText(`BEST ${this.best}`, A / 2, 0.38 * k);
    this.tex.update(true);
  }
}

/** A sponsor's name along the top of a wall, on a timber frame, the way competitions do it. */
export function sponsorBoard(scene: Scene, mats: MatLib, f: WallFrame, b: Brand, parent: TransformNode, shadow?: ShadowGenerator) {
  const root = frameNode(scene, f, parent, 'sponsor'), W = f.pl.w, p = new V3(), o = wallLocalToWorld(f, W, 0, 0), a = rotYaw(f.pl.rot), ca = Math.cos(a), sa = Math.sin(a);
  wallPoint(f, W / 2, f.length, p); const x = p.x - o.x, z = p.z - o.z, tz = x * sa + z * ca, h = 0.66, w = Math.min(W - 0.24, 9), y0 = p.y + 0.09;
  const put = (m: Mesh, k: string | PBRMaterial) => { m.material = typeof k === 'string' ? mats.get(k) : k; m.parent = root; m.isPickable = false; m.receiveShadows = true; shadow?.addShadowCaster(m); return m; };
  const box = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, k: string | PBRMaterial) => { const m = MeshBuilder.CreateBox('sb', { width: sx, height: sy, depth: sz }, scene); m.position.set(cx, cy, cz); return put(m, k); };
  box(W / 2, y0 + h / 2, tz - 0.055, w + 0.08, h + 0.08, 0.05, 'laminate'); for (let i = 0; i <= Math.ceil(w / 2); i++) box(W / 2 - w / 2 + 0.15 + ((w - 0.3) * i) / Math.ceil(w / 2), y0 + 0.05, tz - 0.12, 0.07, h + 0.35, 0.08, 'laminate');
  const H = 160, T = Math.min(2048, Math.round((H * w) / h)), t = new DynamicTexture('sponsor', { width: T, height: H }, scene, true), c = t.getContext() as unknown as CanvasRenderingContext2D;
  c.fillStyle = b.bg; c.fillRect(0, 0, T, H); const n = Math.max(1, Math.round(w / 2.9)), cell = T / n;
  for (let i = 0; i < n; i++) if (n > 2 && i % 2) { c.fillStyle = b.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; let q = 52; do { c.font = `italic 700 ${q}px Georgia, serif`; q -= 2; } while (c.measureText(b.slogan).width > cell * 0.86 && q > 12); c.fillText(b.slogan, cell * (i + 0.5), H * 0.52); } else drawLogo(c, b, cell * (i + 0.5), H / 2, cell * 0.84, H * 0.72);
  t.update(); t.anisotropicFilteringLevel = 8; const m = new PBRMaterial('sponsor', scene); m.albedoTexture = t; m.roughness = 0.62; m.metallic = 0; finishOf(m, { macro: 0.4 });
  const face = MeshBuilder.CreatePlane('sponsor', { width: w, height: h }, scene); face.rotation.y = Math.PI; face.position.set(W / 2, y0 + h / 2, tz - 0.028); put(face, m); face.onDisposeObservable.add(() => { t.dispose(); m.dispose(); });
}
