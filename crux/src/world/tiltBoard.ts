// The adjustable board: a thin panel in steel side plates, hinged above a low kicker and
// pushed over by a pair of rams from two masts behind it.
import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, Texture, TransformNode, VertexData, type Scene, type ShadowGenerator } from '@babylonjs/core';
import { gearMetal, sculpted, type ModelName } from './models';
import { finishOf } from '../engine/gi';
import { wallLocalToWorld, type WallFrame } from '../climbing/wallFrame';
import { rotYaw } from '../climbing/wallGeometry';
import type { ClimbWall } from '../sim/types';

const PX = 256, THICK = 0.036, GREY = '#aeb4b7';
/** bare-wood finishes aren't offered on these: they come in grey */
const paintOf = (c: string) => (/^#(c8a57a|c9b08c|d9b98a)$/i.test(c) ? GREY : c);
/** where the foot of the ram sits on its mast, and where its head meets the panel (up the board, behind it) */
const FOOT = { y: 1.2, z: -0.34 }, HEAD = { y: 1.55, z: -0.16 }, INSET = 0.34;

const faces = new Map<string, PBRMaterial>();
function face(scene: Scene, W: number, H: number, color: string) {
  const key = `${W}|${H}|${color}`, had = faces.get(key); if (had && had.getScene() === scene) return had;
  const t = new DynamicTexture('board face', { width: Math.round(W * PX), height: Math.round(H * PX) }, scene, true), c = t.getContext() as unknown as CanvasRenderingContext2D, w = W * PX, h = H * PX;
  c.fillStyle = color; c.fillRect(0, 0, w, h);
  // the grain of a painted sheet, very faint
  for (let i = 0; i < 1500; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,.022)' : 'rgba(0,0,0,.026)'; c.fillRect((i * 131.7) % w, (i * 77.3) % h, 14 + (i % 40), 1.5); }
  // sheets meet every 1.2 m
  c.fillStyle = 'rgba(20,24,28,.5)'; for (let y = 1.2; y < H - 0.1; y += 1.2) c.fillRect(0, h - y * PX, w, 1.6); c.fillRect(w / 2, 0, 1.6, h);
  // a fixing hole between every hold, and the rows and columns numbered
  const gap = 0.2, nx = Math.floor((W - 0.24) / gap), u0 = (W - nx * gap) / 2, ny = Math.floor((H - 0.34) / gap);
  for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) { const x = w - (u0 + (i + 0.5) * gap) * PX, y = h - (0.16 + (j + 0.5) * gap) * PX; c.fillStyle = 'rgba(16,18,20,.8)'; c.beginPath(); c.arc(x, y, 2.1, 0, 7); c.fill(); }
  c.fillStyle = 'rgba(28,32,36,.75)'; c.font = `600 ${PX * 0.055}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let j = 0; j <= ny; j++) c.fillText(String(j + 1), 0.05 * PX, h - (0.16 + j * gap) * PX);
  for (let i = 0; i <= nx; i++) c.fillText(String.fromCharCode(65 + i), (u0 + i * gap) * PX, 0.045 * PX);
  t.update(true); t.anisotropicFilteringLevel = 8; t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE;
  const m = new PBRMaterial('board face', scene); m.albedoTexture = t; m.metallic = 0; m.roughness = 0.6; m.environmentIntensity = 0.85; finishOf(m, { macro: 0.1, polish: 0.12 });
  faces.set(key, m); m.onDisposeObservable.add(() => faces.delete(key)); return m;
}

export interface TiltBoard { /** everything that swings */ swing: TransformNode; panel: Mesh; lean(deg: number): void }

export function tiltBoard(scene: Scene, f: WallFrame, w: ClimbWall, root: TransformNode, shadow?: ShadowGenerator): TiltBoard {
  const W = w.width, hinge = f.shape.profile[0].len, H = f.shape.profile[1].len, color = paintOf(w.color);
  // local axes: x across (to the left as you face it), y up, z out towards the climber
  const base = new TransformNode('tilt board', scene), o = wallLocalToWorld(f, W, 0, 0); base.position.set(o.x, 0, o.z); base.rotation.y = rotYaw(w.rot); base.parent = root;
  const swing = new TransformNode('hinge', scene); swing.parent = base; swing.position.y = hinge;
  const steel = gearMetal(scene), dress = (m: Mesh, at: TransformNode, pick = false) => { m.parent = at; m.receiveShadows = true; m.isPickable = pick; if (pick) m.metadata = { kind: 'wall', id: w.id }; shadow?.addShadowCaster(m); return m; };
  const part = (n: ModelName, at: TransformNode, x: number, y: number, z: number) => { const m = dress(sculpted(scene, n), at); m.material = steel; m.position.set(x, y, z); return m; };
  const bar = (sx: number, sy: number, sz: number, x: number, y: number, z: number) => { const m = MeshBuilder.CreateBox('rail', { width: sx, height: sy, depth: sz }, scene); m.position.set(x, y, z); return m; };
  const black = new Color3(0.014, 0.016, 0.019), grey = new Color3(0.2, 0.215, 0.225);
  const weld = (list: Mesh[], at: TransformNode, c: Color3) => { const m = Mesh.MergeMeshes(list, true, true)!, n = m.getTotalVertices(), col = new Float32Array(n * 4); for (let i = 0; i < n; i++) { col[4 * i] = c.r; col[4 * i + 1] = c.g; col[4 * i + 2] = c.b; col[4 * i + 3] = 1; } m.setVerticesData('color', col); m.material = steel; return dress(m, at); };

  // ---------- the panel: one thin sheet, printed on the front
  const x0 = 0.012, x1 = W - 0.012, panel = new Mesh('panel' + w.id, scene), vd = new VertexData();
  vd.positions = [x0, 0, 0, x1, 0, 0, x1, H, 0, x0, H, 0]; vd.normals = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]; vd.uvs = [1, 0, 0, 0, 0, 1, 1, 1]; vd.indices = [0, 2, 1, 0, 3, 2]; vd.applyToMesh(panel);
  panel.material = face(scene, W, H, color); dress(panel, swing, true);
  const sheet = MeshBuilder.CreateBox('panel back', { width: x1 - x0, height: H, depth: THICK }, scene); sheet.position.set(W / 2, H / 2, -THICK / 2 - 0.002); weld([sheet], swing, grey).isPickable = false;
  // ribs across the back, and two spines the rams push on
  weld([...[0.12, 0.85, 1.55, 2.4, H - 0.12].map((y) => bar(W - 0.05, 0.07, 0.05, W / 2, y, -THICK - 0.027)), ...[INSET, W / 2, W - INSET].map((x) => bar(0.06, H - 0.1, 0.045, x, H / 2, -THICK - 0.074))], swing, black);
  for (const x of [0.007, W - 0.007]) { const m = part('tilt_side', swing, x, 0, 0); m.rotation.y = -Math.PI / 2; m.isPickable = true; m.metadata = { kind: 'wall', id: w.id }; }
  // ---------- the kicker it's hinged on
  const kick = MeshBuilder.CreateBox('kicker', { width: W - 0.03, height: hinge - 0.02, depth: 0.03 }, scene); kick.position.set(W / 2, (hinge - 0.02) / 2, -0.016);
  const paint = Color3.FromHexString(color).toLinearSpace(); weld([kick], base, paint.scale(0.85));
  weld([...[0.02, W - 0.02].map((x) => bar(0.03, hinge - 0.02, 0.3, x, (hinge - 0.02) / 2, -0.17)), bar(W - 0.02, 0.05, 0.05, W / 2, 0.03, -0.42), bar(W - 0.04, 0.045, 0.045, W / 2, hinge - 0.06, -0.06), ...[INSET, W - INSET].map((x) => bar(0.07, 0.05, 0.42, x, 0.03, -0.22))], base, black);
  // ---------- masts and rams
  const rams = [INSET, W - INSET].map((x) => { part('tilt_mast', base, x, 0, FOOT.z - 0.09); return { ram: part('tilt_ram', base, x, FOOT.y, FOOT.z), rod: part('tilt_rod', base, x, 0, 0) }; });
  part('tilt_box', base, 0.12, 1.12, FOOT.z - 0.06).rotation.y = -Math.PI / 2; weld([bar(0.03, 1.1, 0.03, 0.17, 0.55, FOOT.z - 0.06)], base, black);
  const lean = (deg: number) => {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); swing.rotation.x = a;
    const y = hinge + HEAD.y * c - HEAD.z * s, z = HEAD.y * s + HEAD.z * c, turn = Math.atan2(z - FOOT.z, y - FOOT.y);
    for (const { ram, rod } of rams) { ram.rotation.x = turn; rod.position.y = y; rod.position.z = z; rod.rotation.x = turn + Math.PI; }
  };
  return { swing, panel, lean };
}
