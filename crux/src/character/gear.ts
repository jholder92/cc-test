// Things people wear, hold and carry. Each is one small instanced mesh; plain
// ones take a tint per person, the rest are painted with vertex colours.
import { Color3, Color4, DynamicTexture, Matrix, Mesh, MeshBuilder, PBRMaterial, Vector3, VertexBuffer, type Scene } from '@babylonjs/core';

type C = [number, number, number];
const lin = (h: number): C => [16, 8, 0].map((s) => (((h >> s) & 255) / 255) ** 2.2) as C;
let lib: Record<string, Mesh> | null = null;

export function gear(scene: Scene): Record<string, Mesh> {
  if (lib && lib.chalk.getScene() === scene) return lib;
  const out: Record<string, Mesh> = {};
  const paint = new PBRMaterial('gearPaint', scene); paint.roughness = 0.66; paint.metallic = 0; paint.albedoColor = Color3.White();
  const metal = new PBRMaterial('gearMetal', scene); metal.roughness = 0.34; metal.metallic = 0.85; metal.albedoColor = new Color3(0.72, 0.74, 0.77);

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

  // ---------- chalk bag: fleece rim, cylinder, cord
  const bag = cyl(0.14, 0.134, 0.113, 18), rim = ring(0.133, 0.021, 18); rim.position.y = 0.07;
  // a soft sack: rounded base, slight belly, a stitched band, a brush sleeve and a front pocket
  bag.dispose();
  const sack = MeshBuilder.CreateLathe('c', { shape: [[0, -0.075], [0.035, -0.074], [0.052, -0.064], [0.061, -0.04], [0.066, 0], [0.066, 0.04], [0.063, 0.07]].map(([r, y]) => new Vector3(r, y, 0)), tessellation: 20, sideOrientation: Mesh.DOUBLESIDE }, scene);
  const band = ring(0.134, 0.007, 20); band.position.y = 0.036; const hem = ring(0.128, 0.006, 20); hem.position.y = -0.03;
  const pocket = box(0.07, 0.06, 0.02); pocket.position.set(0, -0.006, -0.062); const sleeve = box(0.018, 0.09, 0.016); sleeve.position.set(0.068, 0.005, 0);
  tinted('chalk', Mesh.MergeMeshes([sack, rim, band, hem, pocket, sleeve], true)!, 0.9);
  make('chalkFill', [col(cyl(0.11, 0.008), 0xc79a5a, 0.068, 0.045, 0), col(box(0.013, 0.04, 0.02), 0x2b2f36, 0.068, 0.11, 0), col(cyl(0.004, 0.118), 0xf6f3ec, 0, 0.066, 0), col(ring(0.133, 0.0225, 18), 0xe8e2d6, 0, 0.071, 0)]);
  // a rolled towel slung round the neck
  { const pts: Vector3[] = []; for (let i = 0; i <= 26; i++) { const t = i / 26, e = Math.abs(t * 2 - 1), sd = t < 0.5 ? -1 : 1, d = Math.max(0, (e - 0.42) / 0.58); const an = Math.min(1, e / 0.42) * Math.PI * 0.62; pts.push(new Vector3(sd * (0.105 * Math.sin(an) + 0.012 * d) * 1.05, 0.035 - 0.03 * Math.min(1, e / 0.42) - 0.27 * d, -0.1 * Math.cos(an) + 0.09 * Math.min(1, d * 1.6) + (d > 0 ? 0.008 : 0))); }
    tinted('towel', MeshBuilder.CreateTube('towel', { path: pts, radiusFunction: (i) => 0.034 + 0.004 * Math.sin(i * 1.7), tessellation: 10, cap: Mesh.CAP_ALL }, scene), 0.96); }
  tinted('badge', box(0.065, 0.09, 0.006), 0.5);

  // ---------- harness: padded belt, buckle, gear loops, tie-in points and belay loop
  const belt = MeshBuilder.CreateLathe('belt', { shape: [[0.157, -0.027], [0.174, -0.027], [0.18, 0], [0.174, 0.027], [0.157, 0.027]].map(([r, y]) => new Vector3(r, y, 0)), tessellation: 26, sideOrientation: Mesh.DOUBLESIDE }, scene);
  const web = MeshBuilder.CreateLathe('web', { shape: [[0.181, -0.011], [0.1835, 0], [0.181, 0.011]].map(([r, y]) => new Vector3(r, y, 0)), tessellation: 26 }, scene);
  belt.scaling.z = web.scaling.z = 0.74;
  const loop = ring(0.062, 0.0135, 16); loop.scaling.set(0.62, 1, 1.25);
  const parts = [col(belt, 0x2b3038), col(web, 0xd0683a), col(box(0.034, 0.03, 0.012), 0xb9bec4, 0.052, 0, 0.13, 0, 0.32), col(loop, 0xd0683a, 0, -0.052, 0.137, 0, 0, Math.PI / 2), col(box(0.03, 0.1, 0.01), 0x2b3038, 0, -0.045, 0.121)];
  for (const s of [-1, 1]) for (const f of [0.35, 1.05]) parts.push(col(tube([0, 1, 2, 3, 4, 5, 6].map((k) => { const a = s * (f + 0.55 * (k / 6 - 0.5) * 1.5) + Math.PI / 2 * s, u = Math.sin((k / 6) * Math.PI); return [Math.sin(a) * (0.182 + u * 0.012), -0.012 - u * 0.052, Math.cos(a) * 0.135]; }), 0.0042), 0x8e959c));
  make('harness', parts);
  const strap = MeshBuilder.CreateLathe('strap', { shape: [[0.088, -0.022], [0.099, -0.022], [0.102, 0], [0.099, 0.022], [0.088, 0.022]].map(([r, y]) => new Vector3(r, y, 0)), tessellation: 20, sideOrientation: Mesh.DOUBLESIDE }, scene);
  strap.scaling.z = 1.1;
  const sweb = MeshBuilder.CreateLathe('sweb', { shape: [[0.1025, -0.008], [0.1045, 0], [0.1025, 0.008]].map(([r, y]) => new Vector3(r, y, 0)), tessellation: 20 }, scene); sweb.scaling.z = 1.1;
  make('strap', [col(strap, 0x2b3038), col(sweb, 0xd0683a)]);

  // ---------- rope work
  const eight = (r: number, off: number, c: number) => col(tube(Array.from({ length: 27 }, (_, k) => { const a = (k / 26) * Math.PI * 2; return [Math.sin(a * 2) * 0.021 + off, 0.034 + Math.cos(a) * 0.036, Math.sin(a) * 0.013 + off * 0.8]; }), r), c);
  const knot = (name: string, c: number) => make(name, [eight(0.0068, 0, c), eight(0.0068, 0.0095, c), col(tube([[0, -0.002, 0], [0.018, -0.022, 0.002], [0.012, -0.046, 0], [-0.006, -0.05, 0], [-0.012, -0.03, 0], [0, -0.002, 0]], 0.0066), c), col(tube([[0.01, 0.068, 0], [0.026, 0.1, 0.008], [0.036, 0.13, 0.004]], 0.0064), c)]);
  knot('knot', 0xc9502f); knot('knotBlue', 0x2f6f8f);
  const krab = () => { const m = ring(0.058, 0.0085, 16); m.scaling.set(0.68, 1, 1.35); return m; };
  make('biner', [col(krab(), 0xc8ccd0, 0, 0.036, 0, 0, 0, Math.PI / 2)], metal);
  make('device', [col(krab(), 0xc8ccd0, 0, 0.034, 0, 0, 0, Math.PI / 2), col(box(0.034, 0.046, 0.026), 0x3d6f94, 0, 0.094, 0.004), col(box(0.022, 0.03, 0.03), 0x23272c, 0, 0.098, 0.004)]);

  // ---------- ice: axe, helmet, crampons
  make('axe', [col(tube([[0, -0.05, 0], [0, 0.1, 0.004], [0, 0.26, -0.022], [0, 0.37, -0.026], [0, 0.44, -0.004]], 0.0135), 0x2a3f57), col(cyl(0.17, 0.036, 0.034, 10), 0x1b1d20, 0, 0.015, 0), col(box(0.05, 0.016, 0.03), 0x1b1d20, 0, -0.068, 0.004), col(box(0.022, 0.05, 0.05), 0xd8622c, 0, 0.44, 0),
    col(tube([[0, 0.452, 0.01], [0, 0.462, 0.07], [0, 0.45, 0.13], [0, 0.424, 0.185]], 0.0085), 0xb9c3cb), col(box(0.042, 0.008, 0.06), 0xb9c3cb, 0, 0.45, -0.045, 0.25)]);
  const dome = MeshBuilder.CreateSphere('s', { diameterX: 0.336, diameterY: 0.33, diameterZ: 0.352, segments: 18, slice: 0.5 }, scene), brim = ring(0.332, 0.018, 30); brim.scaling.z = 1.035;
  tinted('helmet', Mesh.MergeMeshes([dome, brim, ...[-0.06, 0, 0.06].map((x) => { const b = box(0.02, 0.02, 0.18); b.position.set(x, 0.157 - Math.abs(x) * 0.22, -0.01); return b; })], true)!, 0.32);
  make('crampon', [col(box(0.086, 0.012, 0.25), 0x8d979f, 0, 0, 0.02), ...[-1, 1].flatMap((x) => [-0.08, 0, 0.09].map((z) => col(cyl(0.03, 0.012, 0.002, 6), 0x8d979f, x * 0.034, -0.018, z))), ...[-1, 1].map((x) => col(cyl(0.06, 0.014, 0.003, 6), 0xaeb8c0, x * 0.02, -0.004, 0.17, -Math.PI / 2 - 0.25)), col(box(0.1, 0.05, 0.02), 0xd8622c, 0, 0.03, -0.09)], paint);

  // ---------- everyday
  make('phone', [col(box(0.076, 0.152, 0.009), 0x15171b), col(box(0.069, 0.14, 0.002), 0x9fd3ee, 0, 0, 0.0055)]);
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
  make('boom', [col(cyl(2.5, 0.024, 0.018, 10), 0x2a2d33, 0, 0, 0.95, Math.PI / 2), col(ball(0.095, 0.095, 0.3, 12), 0x8b8f94, 0, -0.045, 2.2), col(cyl(0.05, 0.02, 0.02, 8), 0x2a2d33, 0, -0.01, 2.16), col(box(0.05, 0.07, 0.03), 0x15171b, 0, -0.02, -0.2)]);
  make('trophy', [col(cyl(0.05, 0.12, 0.13), 0x3a2a1c, 0, -0.02, 0), col(cyl(0.09, 0.022, 0.05), 0xe0ac3a, 0, 0.05, 0), col(ball(0.15, 0.19, 0.15, 10), 0xe9b844, 0, 0.17, 0), col(cyl(0.02, 0.156), 0xf0c65a, 0, 0.225, 0), ...[-1, 1].map((s) => col(ring(0.085, 0.014, 14), 0xe0ac3a, s * 0.083, 0.18, 0, Math.PI / 2))]);
  make('box', [col(box(0.38, 0.27, 0.3), 0xb98a57), col(box(0.05, 0.272, 0.302), 0xd6b183), col(box(0.12, 0.07, 0.002), 0xf2ede2, 0.1, 0.02, 0.152)]);
  make('bag', [col(box(0.26, 0.29, 0.12), 0xd0683a, 0, -0.2, 0), col(box(0.12, 0.12, 0.122), 0xf4ead8, 0, -0.2, 0), ...[-1, 1].map((s) => col(tube([[-0.06, -0.06, s * 0.05], [-0.045, 0.01, s * 0.02], [0.045, 0.01, s * 0.02], [0.06, -0.06, s * 0.05]], 0.005), 0xf4ead8))]);
  const shoe = (x: number) => [col(ball(0.085, 0.075, 0.24, 8), 0xe0683a, x, 0, 0, 0.14), col(ball(0.082, 0.05, 0.21, 8), 0x22262a, x, -0.022, 0.012, 0.1), col(box(0.088, 0.02, 0.05), 0x22262a, x, 0.032, -0.02, 0.2)];
  make('shoes', [...shoe(-0.05), ...shoe(0.05)]);
  make('folded', [col(ring(0.24, 0.04, 18), 0x2b3038, 0, 0, 0, Math.PI / 2), col(ring(0.24, 0.016, 18), 0xd0683a, 0, 0, 0.018, Math.PI / 2), col(ring(0.13, 0.028, 14), 0x2b3038, -0.06, -0.16, 0, Math.PI / 2), col(ring(0.13, 0.028, 14), 0x2b3038, 0.06, -0.16, 0, Math.PI / 2)]);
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
  return (lib = out);
}
export function disposeGear() { lib = null; }
