// Things people wear, hold and carry. Each is one small instanced mesh; plain
// ones take a tint per person, the rest are painted with vertex colours.
import { BAGS, KIT } from './kitColours';
import { addModels, dyed, gearMetal, type ModelName } from '../world/models';
import { V3 } from '../util/math';
import { guitarModels } from './starParts';
import { withFar } from '../world/thin';
import { Color3, Color4, DynamicTexture, Matrix, Mesh, MeshBuilder, PBRMaterial, Vector3, VertexBuffer, VertexData, type Scene } from '@babylonjs/core';

import { AXES, axeKey } from '../content/acts';

type C = [number, number, number];
const lin = (h: number): C => [16, 8, 0].map((s) => (((h >> s) & 255) / 255) ** 2.2) as C;
/** harness colourways and chalk-bag colours: main, accent */
/** one set for each scene: the gym, and the portrait studio */
let libs = new Map<Scene, Record<string, Mesh>>();

export function gear(scene: Scene): Record<string, Mesh> {
  const had = libs.get(scene); if (had) return had;
  const out: Record<string, Mesh> = {};
  const paint = new PBRMaterial('gearPaint', scene); paint.roughness = 0.66; paint.metallic = 0; paint.albedoColor = Color3.White();
  const metal = gearMetal(scene);

  const col = (m: Mesh, h: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    m.rotation.set(rx, ry, rz); m.position.set(x, y, z); m.bakeCurrentTransformIntoVertices();
    const n = m.getTotalVertices(), c = lin(h), a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { a[i * 4] = c[0]; a[i * 4 + 1] = c[1]; a[i * 4 + 2] = c[2]; a[i * 4 + 3] = 1; }
    m.setVerticesData(VertexBuffer.ColorKind, a); return m;
  };
  const box = (w: number, h: number, d: number) => MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, scene);
  const cyl = (h: number, a: number, b = a, t = 14) => MeshBuilder.CreateCylinder('c', { height: h, diameterTop: a, diameterBottom: b, tessellation: t }, scene);
  const ring = (d: number, th: number, t = 16) => MeshBuilder.CreateTorus('t', { diameter: d, thickness: th, tessellation: t }, scene);
  const ball = (x: number, y: number, z: number, seg = 8) => MeshBuilder.CreateSphere('s', { diameterX: x, diameterY: y, diameterZ: z, segments: seg }, scene);
  const tube = (pts: number[][], r: number) => MeshBuilder.CreateTube('p', { path: pts.map((p) => new Vector3(p[0], p[1], p[2])), radius: r, tessellation: 7, cap: Mesh.CAP_ALL }, scene);
  const make = (name: string, parts: Mesh[], mat: PBRMaterial = paint) => {
    const m = parts.length > 1 ? Mesh.MergeMeshes(parts, true, true)! : parts[0];
    m.name = name; m.material = mat; m.isPickable = false; m.setEnabled(false); out[name] = m; return m;
  };
  const tinted = (name: string, m: Mesh, rough: number) => {
    const mat = new PBRMaterial(name + 'Mat', scene); mat.albedoColor = Color3.White(); mat.roughness = rough; mat.metallic = 0;
    m.name = name; m.material = mat; m.isPickable = false;
    m.registerInstancedBuffer(VertexBuffer.ColorKind, 4); m.instancedBuffers.color = new Color4(1, 1, 1, 1);
    m.setEnabled(false); out[name] = m;
  };

  // ---------- sculpted in Blender: harnesses and chalk bags in several colourways, and the metalwork
  const own = (name: string, m: Mesh, mat = paint) => withFar(make(name, [m], mat));
  KIT.forEach(([main, accent], i) => { own('harness' + i, dyed(scene, 'harness', main, accent)); own('legR' + i, dyed(scene, 'legloop', main, accent)); own('legL' + i, dyed(scene, 'legloop', main, accent, true)); own('hung' + i, dyed(scene, 'harness_hung', main, accent)); });
  BAGS.forEach(([main, accent], i) => own('chalk' + i, dyed(scene, 'chalkbag', main, accent)));
  own('chalkBelt', dyed(scene, 'chalkbelt', 0x2b3038, 0xd0683a)); own('biner', dyed(scene, 'krab', 0xc8ccd0, 0xd0683a), metal);
  own('device', dyed(scene, 'device', 0x3d7f9f, 0xd0683a), metal); own('racked', dyed(scene, 'racked', 0x3d7f9f, 0xd0683a), metal);
  // a rolled towel slung round the neck
  { const pts: Vector3[] = []; for (let i = 0; i <= 26; i++) { const t = i / 26, e = Math.abs(t * 2 - 1), sd = t < 0.5 ? -1 : 1, d = Math.max(0, (e - 0.42) / 0.58); const an = Math.min(1, e / 0.42) * Math.PI * 0.62; pts.push(new Vector3(sd * (0.105 * Math.sin(an) + 0.012 * d) * 1.05, 0.035 - 0.03 * Math.min(1, e / 0.42) - 0.27 * d, -0.1 * Math.cos(an) + 0.09 * Math.min(1, d * 1.6) + (d > 0 ? 0.008 : 0))); }
    tinted('towel', MeshBuilder.CreateTube('towel', { path: pts, radiusFunction: (i) => 0.034 + 0.004 * Math.sin(i * 1.7), tessellation: 10, cap: Mesh.CAP_ALL }, scene), 0.96); }
  tinted('badge', box(0.065, 0.09, 0.006), 0.5);

  // ---------- rope work
  const eight = (r: number, off: number, c: number) => col(tube(Array.from({ length: 27 }, (_, k) => { const a = (k / 26) * Math.PI * 2; return [Math.sin(a * 2) * 0.021 + off, 0.034 + Math.cos(a) * 0.036, Math.sin(a) * 0.013 + off * 0.8]; }), r), c);
  const knot = (name: string, c: number) => make(name, [eight(0.0068, 0, c), eight(0.0068, 0.0095, c), col(tube([[0, -0.002, 0], [0.018, -0.022, 0.002], [0.012, -0.046, 0], [-0.006, -0.05, 0], [-0.012, -0.03, 0], [0, -0.002, 0]], 0.0066), c), col(tube([[0.01, 0.068, 0], [0.026, 0.1, 0.008], [0.036, 0.13, 0.004]], 0.0064), c)]);
  knot('knot', 0xc9502f); knot('knotBlue', 0x2f6f8f);

  // ---------- ice: axe, helmet, crampons
  make('axe', [col(tube([[0, -0.05, 0], [0, 0.1, 0.004], [0, 0.26, -0.022], [0, 0.37, -0.026], [0, 0.44, -0.004]], 0.0135), 0x2a3f57), col(cyl(0.17, 0.036, 0.034, 10), 0x1b1d20, 0, 0.015, 0), col(box(0.05, 0.016, 0.03), 0x1b1d20, 0, -0.068, 0.004), col(box(0.022, 0.05, 0.05), 0xd8622c, 0, 0.44, 0),
    col(tube([[0, 0.452, 0.01], [0, 0.462, 0.07], [0, 0.45, 0.13], [0, 0.424, 0.185]], 0.0085), 0xb9c3cb), col(box(0.042, 0.008, 0.06), 0xb9c3cb, 0, 0.45, -0.045, 0.25)]);
  const dome = MeshBuilder.CreateSphere('s', { diameterX: 0.336, diameterY: 0.33, diameterZ: 0.352, segments: 18, slice: 0.5 }, scene), brim = ring(0.332, 0.018, 30); brim.scaling.z = 1.035;
  tinted('helmet', Mesh.MergeMeshes([dome, brim, ...[-0.06, 0, 0.06].map((x) => { const b = box(0.02, 0.02, 0.18); b.position.set(x, 0.157 - Math.abs(x) * 0.22, -0.01); return b; })], true)!, 0.32);
  // a hood with a round hole for the face, for people who clean up things they'd rather not breathe
  { const h = MeshBuilder.CreateSphere('s', { diameter: 2, segments: 26 }, scene), p = h.getVerticesData('position')!, idx = h.getIndices()!, keep: number[] = [], open = (i: number) => { const l = Math.hypot(p[3 * i], p[3 * i + 1], p[3 * i + 2]) || 1; return p[3 * i + 2] / l - Math.abs(p[3 * i + 1] + 0.1) * 0.02 > 0.66; };
    for (let i = 0; i < idx.length; i += 3) if (!(open(idx[i]) && open(idx[i + 1]) && open(idx[i + 2])) && p[3 * idx[i] + 1] > -0.92) keep.push(idx[i], idx[i + 1], idx[i + 2]); h.setIndices(keep); h.scaling.set(0.181, 0.196, 0.187); h.bakeCurrentTransformIntoVertices();
    const rim = ring(0.272, 0.022, 34); rim.rotation.x = Math.PI / 2; rim.scaling.z = 1.08; rim.position.z = 0.124; make('hood', [col(h, 0xf6cc1f), col(rim, 0x2f8f5b)]); }
  make('crampon', [col(box(0.086, 0.012, 0.25), 0x8d979f, 0, 0, 0.02), ...[-1, 1].flatMap((x) => [-0.08, 0, 0.09].map((z) => col(cyl(0.03, 0.012, 0.002, 6), 0x8d979f, x * 0.034, -0.018, z))), ...[-1, 1].map((x) => col(cyl(0.06, 0.014, 0.003, 6), 0xaeb8c0, x * 0.02, -0.004, 0.17, -Math.PI / 2 - 0.25)), col(box(0.1, 0.05, 0.02), 0xd8622c, 0, 0.03, -0.09)], paint);

  // ---------- everyday
  make('phone', [col(box(0.076, 0.152, 0.009), 0x15171b), col(box(0.069, 0.14, 0.002), 0x9fd3ee, 0, 0, 0.0055)]);
  make('bottle', [col(cyl(0.17, 0.066, 0.066, 16), 0x2d7f80, 0, 0.01, 0), col(cyl(0.03, 0.044, 0.062, 16), 0x2d7f80, 0, 0.11, 0), col(cyl(0.024, 0.04, 0.042, 14), 0x23272d, 0, 0.137, 0), col(cyl(0.03, 0.0675, 0.0675, 16), 0xf1ede4, 0, -0.03, 0)]);
  make('cup', [col(cyl(0.112, 0.086, 0.066), 0xf2ede2), col(cyl(0.05, 0.081, 0.073), 0xa9683f, 0, 0.002, 0), col(cyl(0.012, 0.09), 0x5b4632, 0, 0.06, 0)]);
  make('mop', [col(cyl(1.35, 0.03, 0.03, 7), 0x4f86b8), col(box(0.4, 0.05, 0.12), 0xe6e1d5, 0, -0.68, 0)]);
  make('drill', [col(box(0.045, 0.13, 0.05), 0x25292e, 0, -0.03, 0), col(cyl(0.17, 0.06, 0.066, 12), 0xe09a2a, 0, 0.055, 0.03, Math.PI / 2), col(cyl(0.05, 0.02, 0.04, 10), 0x2a2d31, 0, 0.055, 0.135, Math.PI / 2), col(box(0.062, 0.045, 0.09), 0xe09a2a, 0, -0.115, 0.01)]);
  make('clipboard', [col(box(0.22, 0.3, 0.012), 0x8c6239), col(box(0.196, 0.262, 0.003), 0xf4f0e6, 0, -0.01, 0.008), col(box(0.07, 0.022, 0.014), 0xb9bec4, 0, 0.136, 0.008), ...[0, 1, 2, 3].map((k) => col(box(0.14, 0.006, 0.001), 0x8b8f94, -0.012, 0.07 - k * 0.04, 0.0101))]);
  make('brush', [col(cyl(0.16, 0.018, 0.018, 8), 0xc79b5b), col(box(0.022, 0.03, 0.022), 0x3a3f45, 0, 0.09, 0.012)]);
  // ---------- weights: the handle runs across the palm
  make('kettle', [col(tube([[-0.05, -0.075, 0], [-0.062, -0.03, 0], [-0.045, 0.004, 0], [0.045, 0.004, 0], [0.062, -0.03, 0], [0.05, -0.075, 0]], 0.013), 0x2a2d31), col(ball(0.19, 0.19, 0.19, 12), 0x2a2d31, 0, -0.155, 0), col(cyl(0.012, 0.11, 0.11, 18), 0x1d2023, 0, -0.246, 0), col(cyl(0.036, 0.194, 0.194, 20), 0xd0683a, 0, -0.155, 0)]);
  make('dumbbell', [col(cyl(0.15, 0.028, 0.028, 10), 0xb9bec4, 0, 0, 0, Math.PI / 2), ...[-1, 1].flatMap((d) => [col(cyl(0.062, 0.115, 0.115, 6), 0x2a2d31, 0, 0, d * 0.098, Math.PI / 2), col(cyl(0.004, 0.07, 0.07, 14), 0xd0683a, 0, 0, d * 0.131, Math.PI / 2)])]);
  // ---------- pizza
  const slice = (r: number, h: number, y: number, c: number) => { const m = MeshBuilder.CreateCylinder('sl', { height: h, diameter: r * 2, tessellation: 5, arc: 0.13, enclose: true }, scene); return col(m, c, 0, y, -r * 0.4, 0, 2.0); };
  make('slice', [slice(0.13, 0.012, 0, 0xd59a4f), slice(0.118, 0.006, 0.008, 0xf0c35a), col(cyl(0.004, 0.03), 0xb2351f, 0.0, 0.012, 0.01), col(cyl(0.004, 0.026), 0xb2351f, 0.018, 0.012, 0.04)]);
  make('plate', pizzaParts(0, true));
  make('dough', [col(ball(0.3, 0.022, 0.3, 10), 0xf1dfbd)]);
  make('peel', [col(cyl(0.95, 0.024, 0.024, 8), 0x9a6c3d, 0, 0, -0.42, Math.PI / 2), col(box(0.3, 0.012, 0.3), 0xc08d52, 0, 0, 0.18), ...pizzaParts(0.012, false, 0.18)]);
  // ---------- stage and shop
  make('stick', [col(cyl(0.4, 0.009, 0.015, 8), 0xd9b27a, 0, 0.12, 0), col(ball(0.014, 0.022, 0.014, 8), 0xe6c48e, 0, 0.325, 0)]);
  make('mic', [col(cyl(0.15, 0.034, 0.024, 12), 0x202327), col(ball(0.052, 0.056, 0.052), 0x8f959b, 0, 0.09, 0), col(cyl(0.012, 0.042), 0xd0683a, 0, 0.064, 0)]);
  // ---------- placards, and a film crew's kit
  make('placard', [col(box(0.03, 1.25, 0.022), 0xc9a06a, 0, 0.22, 0), col(box(0.66, 0.47, 0.014), 0xefe6d2, 0, 0.98, 0.012)]);
  const says = [['HOLDS ARE', 'MADE OF OIL'], ['JUST HALT', 'OIL (AND RESIN)'], ['REAL ROCK', 'NOW!'], ['SEND IT', 'PLASTIC FREE'], ['CRIMP', 'DON’T PUMP'], ['THIS ROUTE', 'IS CRUDE']];
  const inks = ['#1d3f2c', '#c2401f', '#183a5c', '#1f7a4d', '#7a2350', '#222222'];
  says.forEach((l, i) => {
    const t = new DynamicTexture('placard', { width: 512, height: 356 }, scene, true), k = t.getContext() as CanvasRenderingContext2D;
    k.fillStyle = i % 3 === 1 ? '#f6cf4a' : '#fbf6ea'; k.fillRect(0, 0, 512, 356); k.fillStyle = inks[i]; k.textAlign = 'center'; k.textBaseline = 'middle';
    l.forEach((q, j) => { let f = 120; do { k.font = `900 ${f}px "Comic Sans MS", "Chalkboard SE", system-ui, sans-serif`; f -= 4; } while (k.measureText(q).width > 456); k.save(); k.translate(256, 112 + j * 132); k.rotate((j ? 1 : -1) * 0.02); k.fillText(q, 0, 0); k.restore(); });
    t.update(); t.anisotropicFilteringLevel = 8;
    const mat = new PBRMaterial('placard' + i, scene); mat.albedoTexture = t; mat.roughness = 0.9; mat.metallic = 0;
    const p = MeshBuilder.CreatePlane('p', { width: 0.63, height: 0.44, sideOrientation: Mesh.BACKSIDE }, scene); { const u = p.getVerticesData('uv')!; for (let q = 0; q < u.length; q += 2) u[q] = 1 - u[q]; p.setVerticesData('uv', u); } p.position.set(0, 0.98, 0.021); p.bakeCurrentTransformIntoVertices(); make('placardT' + i, [p], mat);
  });
  make('camera', [col(box(0.105, 0.15, 0.3), 0x22252b, 0, 0.07, 0.03), col(box(0.112, 0.05, 0.12), 0x3a3f48, 0, 0.0, -0.06), col(cyl(0.16, 0.085, 0.1, 18), 0x15171b, 0, 0.07, 0.25, Math.PI / 2), col(cyl(0.05, 0.13, 0.115, 18), 0x2c3037, 0, 0.07, 0.35, Math.PI / 2), col(cyl(0.006, 0.1, 0.1, 18), 0x5c86a8, 0, 0.07, 0.377, Math.PI / 2), col(box(0.02, 0.03, 0.22), 0x2c3037, 0, 0.19, 0.03), col(box(0.02, 0.05, 0.02), 0x2c3037, 0, 0.165, 0.12), col(box(0.02, 0.05, 0.02), 0x2c3037, 0, 0.165, -0.06), col(cyl(0.2, 0.034, 0.034, 10), 0x4a4f58, 0.06, 0.18, 0.16, Math.PI / 2), col(box(0.05, 0.045, 0.1), 0x15171b, -0.08, 0.1, 0.05), col(ball(0.02, 0.02, 0.02, 8), 0xff3020, 0.04, 0.16, 0.18), col(box(0.09, 0.1, 0.07), 0x3a3f48, 0, 0.07, -0.15)]);
  make('dartgun', [col(cyl(0.62, 0.03, 0.026, 12), 0x2b3036, 0, 0.012, 0.3, Math.PI / 2), col(cyl(0.05, 0.046, 0.046, 12), 0xf08a3c, 0, 0.012, 0.6, Math.PI / 2), col(box(0.05, 0.07, 0.26), 0x1f8f8a, 0, 0, 0.04), col(box(0.044, 0.06, 0.18), 0x1f8f8a, 0, -0.012, -0.14, -0.12), col(box(0.048, 0.11, 0.035), 0x22262b, 0, -0.018, -0.235), col(box(0.036, 0.1, 0.045), 0x22262b, 0, -0.075, -0.035, 0.3), col(cyl(0.15, 0.052, 0.052, 14), 0xf0e6cc, 0, -0.045, 0.2, Math.PI / 2), col(cyl(0.16, 0.036, 0.036, 12), 0x22262b, 0, 0.072, 0.06, Math.PI / 2), col(cyl(0.02, 0.046, 0.046, 12), 0x9fd3ee, 0, 0.072, 0.145, Math.PI / 2)]);
  // a lance and the tank that feeds it
  make('sprayer', [col(cyl(0.56, 0.02, 0.02, 10), 0xb9c2c9, 0, 0.0, 0.34, Math.PI / 2), col(cyl(0.05, 0.03, 0.052, 12), 0x2f8f5b, 0, 0, 0.63, Math.PI / 2), col(cyl(0.24, 0.042, 0.038, 12), 0x24282d, 0, 0, -0.03, Math.PI / 2), col(box(0.022, 0.03, 0.09), 0x2f8f5b, 0, 0.03, 0.03)]);
  make('tank', [col(cyl(0.36, 0.2, 0.2, 18), 0x3f9f68, 0, 0, 0), col(ball(0.2, 0.09, 0.2, 12), 0x3f9f68, 0, 0.18, 0), col(cyl(0.06, 0.07, 0.07, 12), 0x24282d, 0, 0.23, 0), col(cyl(0.1, 0.204, 0.204, 18), 0xf4efdf, 0, 0.02, 0), ...[-1, 1].map((s) => col(box(0.035, 0.34, 0.02), 0x24282d, s * 0.075, 0.02, 0.1))]);
  make('boom', [col(cyl(2.5, 0.024, 0.018, 10), 0x2a2d33, 0, 0, 0.95, Math.PI / 2), col(ball(0.095, 0.095, 0.3, 12), 0x8b8f94, 0, -0.045, 2.2), col(cyl(0.05, 0.02, 0.02, 8), 0x2a2d33, 0, -0.01, 2.16), col(box(0.05, 0.07, 0.03), 0x15171b, 0, -0.02, -0.2)]);
  make('trophy', [col(cyl(0.05, 0.12, 0.13), 0x3a2a1c, 0, -0.02, 0), col(cyl(0.09, 0.022, 0.05), 0xe0ac3a, 0, 0.05, 0), col(ball(0.15, 0.19, 0.15, 10), 0xe9b844, 0, 0.17, 0), col(cyl(0.02, 0.156), 0xf0c65a, 0, 0.225, 0), ...[-1, 1].map((s) => col(ring(0.085, 0.014, 14), 0xe0ac3a, s * 0.083, 0.18, 0, Math.PI / 2))]);
  make('box', [col(box(0.38, 0.27, 0.3), 0xb98a57), col(box(0.05, 0.272, 0.302), 0xd6b183), col(box(0.12, 0.07, 0.002), 0xf2ede2, 0.1, 0.02, 0.152)]);
  make('bag', [col(box(0.26, 0.29, 0.12), 0xd0683a, 0, -0.2, 0), col(box(0.12, 0.12, 0.122), 0xf4ead8, 0, -0.2, 0), ...[-1, 1].map((s) => col(tube([[-0.06, -0.06, s * 0.05], [-0.045, 0.01, s * 0.02], [0.045, 0.01, s * 0.02], [0.06, -0.06, s * 0.05]], 0.005), 0xf4ead8))]);
  const shoe = (x: number) => [col(ball(0.085, 0.075, 0.24, 8), 0xe0683a, x, 0, 0, 0.14), col(ball(0.082, 0.05, 0.21, 8), 0x22262a, x, -0.022, 0.012, 0.1), col(box(0.088, 0.02, 0.05), 0x22262a, x, 0.032, -0.02, 0.2)];
  make('shoes', [...shoe(-0.05), ...shoe(0.05)]);
  make('pouch', [col(cyl(0.13, 0.12, 0.105), 0x2f7f86), col(ring(0.12, 0.018, 16), 0xf4ead8, 0, 0.065, 0)]);
  make('backpack', [col(ball(0.31, 0.44, 0.2, 10), 0x4d6f63), col(ball(0.24, 0.2, 0.12, 8), 0x3d5a50, 0, -0.07, -0.085), col(cyl(0.3, 0.09, 0.09, 12), 0xc9502f, 0, 0.23, 0, 0, 0, Math.PI / 2), ...[-1, 1].map((s) => col(tube([[s * 0.095, 0.17, 0.07], [s * 0.115, 0.2, 0.15], [s * 0.125, 0.1, 0.245], [s * 0.12, -0.05, 0.22], [s * 0.1, -0.14, 0.08]], 0.014), 0x2c3e38))]);

  function pizzaParts(y: number, plate: boolean, z = 0): Mesh[] {
    const p: Mesh[] = plate ? [col(cyl(0.012, 0.3, 0.2, 22), 0xf4f0e6, 0, y - 0.012, z)] : [];
    p.push(col(ring(0.215, 0.026, 22), 0xc98a43, 0, y + 0.008, z), col(cyl(0.012, 0.21, 0.21, 22), 0xefc15a, 0, y + 0.005, z), col(cyl(0.013, 0.2, 0.2, 9), 0xd9642f, 0, y + 0.0035, z));
    for (let k = 0; k < 6; k++) p.push(col(cyl(0.005, 0.034, 0.034, 9), 0xad321e, Math.cos(k * 1.9) * (0.03 + (k % 3) * 0.024), y + 0.013, z + Math.sin(k * 1.9) * (0.03 + (k % 3) * 0.024)));
    for (let k = 0; k < 4; k++) p.push(col(ball(0.022, 0.006, 0.012, 5), 0x4c7a34, Math.cos(k * 2.6 + 1) * 0.05, y + 0.015, z + Math.sin(k * 2.6 + 1) * 0.05, 0, k));
    return p;
  }
  void Matrix;
  libs.set(scene, out); return out;
}
/** One of the band's guitars, finished in lacquer. They are only made when somebody straps one on, and only once they have been fetched. */
export function guitar(scene: Scene, key: string): Mesh | null {
  const set = gear(scene), had = set[key]; if (had) return had;
  const a = AXES.find((q) => axeKey(q) === key), models = guitarModels(); if (!a || !models) return null;
  addModels(models);
  let gloss = scene.getMaterialByName('lacquer') as PBRMaterial | null;
  if (!gloss) { gloss = new PBRMaterial('lacquer', scene); gloss.albedoColor = Color3.White(); gloss.roughness = 0.27; gloss.metallic = 0.08; }
  const m = dyed(scene, a[0] as ModelName, a[1], a[2]); m.name = key; m.material = gloss; m.isPickable = false; m.setEnabled(false); return (set[key] = withFar(m));
}
/** Where a strap fastens to each guitar: the button on the horn (or behind the neck), and the one at the tail. */
export const PINS: Record<string, [V3, V3]> = {
  guitar_semi: [new V3(0, 0.155, -0.03), new V3(0, -0.264, 0)], guitar_solid: [new V3(0.124, 0.244, 0), new V3(0, -0.234, 0)], guitar_offset: [new V3(0.132, 0.214, 0), new V3(0.02, -0.258, 0)],
  guitar_single: [new V3(0.108, 0.195, 0), new V3(0, -0.253, 0)], bass_guitar: [new V3(0.14, 0.269, 0), new V3(0, -0.25, 0)],
};
/** A leather strap from one button up over the left shoulder and round to the other, laid on whatever this person is
 *  wearing. `body` is their shape at rest, `on` says which points belong to the trunk; a and b are measured from the chest. */
export function strapFor(scene: Scene, name: string, body: Float32Array, on: Uint8Array, chest: V3, s: number, a: V3, b: V3): Mesh {
  const knots = [a, new V3(-0.1, 0.06, 0.11).scale(s), new V3(-0.1, 0.15, 0.05).scale(s), new V3(-0.098, 0.17, -0.03).scale(s), new V3(-0.075, 0.09, -0.1).scale(s), new V3(0, -0.05, -0.12).scale(s), new V3(0.09, -0.17, -0.1).scale(s), new V3(0.16, -0.235, -0.02).scale(s), b];
  const N = 44, line: V3[] = [], out: V3[] = [], away: number[] = [];
  for (let i = 0; i <= N; i++) {
    const u = (i / N) * (knots.length - 1), k = Math.min(knots.length - 2, Math.floor(u)), t = u - k, [p, q, r, w] = [-1, 0, 1, 2].map((d) => knots[Math.min(knots.length - 1, Math.max(0, k + d))]);
    const at = (x: 'x' | 'y' | 'z') => 0.5 * (2 * q[x] + (r[x] - p[x]) * t + (2 * p[x] - 5 * q[x] + 4 * r[x] - w[x]) * t * t + (3 * q[x] - p[x] - 3 * r[x] + w[x]) * t ** 3);
    const c = new V3(at('x'), at('y'), at('z')), core = new V3(c.x * 0.35, Math.min(c.y, 0.03 * s), -0.01 * s), d = V3.sub(c, core, new V3()), own = d.len(); d.scale(1 / own);
    let far = 0; for (let v = 0; v < on.length; v++) { if (!on[v]) continue; const x = body[3 * v] - chest.x - core.x, y = body[3 * v + 1] - chest.y - core.y, z = body[3 * v + 2] - chest.z - core.z, l = x * d.x + y * d.y + z * d.z; if (l > far && x * x + y * y + z * z - l * l < 0.0009 * s * s) far = l; }
    line.push(core); out.push(d); away.push(i && i < N ? Math.max(own, far + 0.006 * s) : own);
  }
  // it bridges the dips, the way leather does
  for (let n = 0; n < 3; n++) for (let i = 1; i < N; i++) away[i] = Math.max(away[i], (away[i - 1] + away[i + 1]) / 2);
  const pts = line.map((c, i) => new V3(c.x + out[i].x * away[i], c.y + out[i].y * away[i], c.z + out[i].z * away[i]));
  const P: number[] = [], C: number[] = [], I: number[] = [], NN: number[] = [], brown = lin(0x5b3620), edge = lin(0x3a2013), stitch = lin(0xb98a58);
  pts.forEach((p, i) => {
    const t = V3.sub(pts[Math.min(N, i + 1)], pts[Math.max(0, i - 1)], new V3()).normalize(), o = out[i], side = V3.cross(t, o).normalize(), n = V3.cross(side, t).normalize(), end = Math.min(i, N - i), w = (end < 3 ? 0.011 + end * 0.005 : 0.026) * s, h = 0.0022 * s;
    for (const [x, y, c] of [[-1, -1, edge], [-1, 1, edge], [-0.86, 1.3, stitch], [-0.8, 1.3, brown], [0.8, 1.3, brown], [0.86, 1.3, stitch], [1, 1, edge], [1, -1, edge]] as [number, number, C][]) { P.push(p.x + side.x * w * x + n.x * h * y, p.y + side.y * w * x + n.y * h * y, p.z + side.z * w * x + n.z * h * y); C.push(...c, 1); }
  });
  for (let i = 0; i < N; i++) for (let j = 0; j < 8; j++) { const q = i * 8 + j, r = i * 8 + ((j + 1) % 8); I.push(q, r, q + 8, r, r + 8, q + 8, q, q + 8, r, r, q + 8, r + 8); }
  VertexData.ComputeNormals(P, I.filter((_, k) => k % 12 < 6), NN);
  { let dot = 0; for (let i = 0; i <= N; i++) for (const j of [3, 4]) { const k = 3 * (i * 8 + j); dot += NN[k] * out[i].x + NN[k + 1] * out[i].y + NN[k + 2] * out[i].z; } if (dot < 0) for (let k = 0; k < NN.length; k++) NN[k] = -NN[k]; }
  const v = new VertexData(), m = new Mesh(name, scene); v.positions = P; v.normals = NN; v.colors = C; v.indices = I; v.applyToMesh(m);
  m.material = scene.getMaterialByName('gearPaint'); m.isPickable = false; m.setEnabled(false); gear(scene)[name] = m; return m;
}
export function dropStrap(scene: Scene, name: string) { const set = libs.get(scene), m = set?.[name]; if (m) { m.dispose(); delete set![name]; } }
export function disposeGear() { libs = new Map(); }
