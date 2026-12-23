// What turns the gym into a venue for the night: stage lights with visible beams,
// feather flags with the event's name, bunting, speakers, and a podium for the finish.
import { BRAND_BY_ID, type Brand } from '../content/brands';
import { EVENT_BY_ID, GUESTS } from '../content/progression';
import { ACT_BY_ID, gigTempo } from '../content/acts';
import { drawLogo } from './logos';
import { dyed } from './models';
import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, StandardMaterial, TransformNode, Vector3, VertexBuffer, VertexData, type Scene, type ShadowGenerator } from '@babylonjs/core';
import type { MatLib } from '../engine/materials';
import { stageKit, type EventRT } from '../sim/events';
import type { Sim } from '../sim/sim';
import { wallFrame } from '../climbing/wallFrame';
import { isOwned } from '../sim/layout';
import { clamp, easeOutBack } from '../util/math';

const FLAGS = ['#e07a3a', '#f1e6cf', '#2f7f86', '#e8b04a', '#c94f38'];
interface Beam { pivot: TransformNode; mat: StandardMaterial; side: number; at: Vector3 }
interface Set { root: TransformNode; beams: Beam[]; podium: TransformNode; podT: number; mats: { dispose(): void }[]; t: number; stands: TransformNode[] }

const sponsorOf = (type: string): Brand | undefined => { const g = EVENT_BY_ID[type]?.guest; return BRAND_BY_ID[g ? GUESTS[g].sponsor ?? '' : type === 'drop_night' ? 'tamebull' : '']; };
export class EventDressing {
  private sets = new Map<EventRT, Set>();
  constructor(private scene: Scene, private mats: MatLib, private shadow: ShadowGenerator) {}

  update(sim: Sim, dt: number, starAt: (id: number) => { x: number; y: number; z: number } | null) {
    for (const e of sim.events) if (e.venue && !this.sets.has(e)) this.sets.set(e, this.build(sim, e));
    for (const [e, s] of this.sets) {
      if (!sim.events.includes(e)) { s.root.dispose(); s.mats.forEach((m) => m.dispose()); this.sets.delete(e); continue; }
      s.t += dt;
      s.stands.forEach((n, i) => { const k = clamp((s.t - i * 0.12) / 0.6, 0, 1); n.scaling.setAll(Math.max(0.001, easeOutBack(k))); });
      const v = e.venue!, live = ['welcome', 'talk', 'demo', 'final', 'race', 'podium', 'songs'].includes(e.phase), gig = e.act ? (sim.time * gigTempo(e)) / 60 : 0;
      const star = live ? starAt(e.star) : null;
      for (const b of s.beams) {
        const roam = e.playing && Math.abs(b.side) > 1; // half the lights stay on the singer, the rest sweep the crowd
        if (roam) { const a = gig * 0.4 * Math.sign(b.side), v0 = v; b.at.x += (v0.x + v0.nx * (3 + Math.sin(a) * 2.5) + v0.nz * Math.sin(a * 0.7) * 3 - b.at.x) * (1 - Math.exp(-dt * 6)); b.at.z += (v0.z + v0.nz * (3 + Math.sin(a) * 2.5) - v0.nx * Math.sin(a * 0.7) * 3 - b.at.z) * (1 - Math.exp(-dt * 6)); b.at.y = 0.5; }
        const w = sim.time * 0.5 + b.side * 1.7;
        const tx = star ? star.x : v.x - v.nx * 1.5 + Math.sin(w) * v.w * 0.35 * Math.abs(v.nz), tz = star ? star.z : v.z - v.nz * 1.5 + Math.sin(w) * v.w * 0.35 * Math.abs(v.nx), ty = star ? star.y : 2 + Math.cos(w * 0.7);
        const p = b.pivot.getAbsolutePosition(), k = roam ? 0 : 1 - Math.exp(-dt * 4);
        b.at.x += (tx - b.at.x) * k; b.at.y += (ty - b.at.y) * k; b.at.z += (tz - b.at.z) * k;
        const dx = b.at.x - p.x, dy = b.at.y - p.y, dz = b.at.z - p.z, l = Math.hypot(dx, dy, dz) || 1;
        b.pivot.rotation.y = Math.atan2(dx, dz); b.pivot.rotation.x = Math.acos(clamp(dy / l, -1, 1));
        b.pivot.getChildMeshes(true).forEach((m) => { if (m.name === 'beam') m.scaling.y = l * 1.02; });
        b.mat.alpha = (live ? 0.13 : 0.07) * (e.playing ? 0.8 + 0.7 * Math.pow(0.5 + 0.5 * Math.cos(gig * Math.PI), 3) : 0.9 + 0.1 * Math.sin(sim.time * 2 + b.side));
      }
      const up = e.phase === 'podium';
      s.podT = clamp(s.podT + (up ? dt / 0.7 : -dt / 0.4), 0, 1);
      s.podium.setEnabled(s.podT > 0.01);
      s.podium.scaling.y = Math.max(0.01, easeOutBack(s.podT));
    }
  }

  private paint(m: Mesh, name: string, parent: TransformNode) { m.material = this.mats.get(name); m.parent = parent; m.isPickable = false; m.receiveShadows = true; this.shadow.addShadowCaster(m); return m; }

  private build(sim: Sim, e: EventRT): Set {
    const sc = this.scene, v = e.venue!, root = new TransformNode('event', sc), own: { dispose(): void }[] = [];
    const wall = sim.wall(v.wallId), h = wall ? wallFrame(wall).height : 5;
    // stage axes: r along the wall, n out into the room
    const r = { x: v.nz, z: -v.nx }, yaw = Math.atan2(v.nx, v.nz);
    const at = (a: number, out: number) => ({ x: v.x + r.x * a + v.nx * out, z: v.z + r.z * a + v.nz * out });
    const kit = stageKit(sim, v), act = e.act ? ACT_BY_ID[e.act] : undefined;
    const beams: Beam[] = [], stands: TransformNode[] = [], tips: Vector3[] = [];

    // ---------- lighting stands
    const H = 3.7;
    for (const { s, light: q, speaker: sp } of kit) {
      if (!q) continue;
      const g = new TransformNode('stand', sc); g.parent = root; g.position.set(q.x, 0, q.z); stands.push(g);
      const pole = MeshBuilder.CreateCylinder('pole', { height: H, diameter: 0.055, tessellation: 10 }, sc); pole.position.y = H / 2; this.paint(pole, 'steel', g);
      for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5, l = MeshBuilder.CreateCylinder('leg', { height: 0.95, diameter: 0.035, tessellation: 8 }, sc); l.position.set(Math.sin(a) * 0.29, 0.36, Math.cos(a) * 0.29); l.rotation.set(Math.cos(a) * -0.72, 0, Math.sin(a) * 0.72); this.paint(l, 'steel', g); }
      const bar = MeshBuilder.CreateBox('tee', { width: 1.1, height: 0.05, depth: 0.05 }, sc); bar.position.y = H - 0.05; bar.rotation.y = yaw; this.paint(bar, 'steel', g);
      for (const o of [-0.42, 0.42]) {
        const pivot = new TransformNode('head', sc); pivot.parent = g; pivot.position.set(r.x * o, H - 0.2, r.z * o);
        const can = MeshBuilder.CreateCylinder('can', { height: 0.3, diameterTop: 0.25, diameterBottom: 0.17, tessellation: 14 }, sc); can.position.y = 0.05; this.paint(can, 'steel', pivot);
        const warm = (s > 0) === (o > 0), c = act && !warm ? Color3.Lerp(Color3.FromInts((act.color >> 16) & 255, (act.color >> 8) & 255, act.color & 255), Color3.White(), 0.25) : warm ? new Color3(1, 0.72, 0.38) : new Color3(0.45, 0.85, 0.95);
        const lens = MeshBuilder.CreateDisc('lens', { radius: 0.112, tessellation: 16, sideOrientation: Mesh.DOUBLESIDE }, sc); lens.rotation.x = Math.PI / 2; lens.position.y = 0.205; lens.parent = pivot; lens.isPickable = false;
        const lm = new StandardMaterial('lens', sc); lm.disableLighting = true; lm.emissiveColor = c; lens.material = lm; own.push(lm);
        // light hanging in the haze: soft-edged sheets fanned round the middle of the beam, brightest at the lamp
        const cone = new Mesh('beam', sc), bp: number[] = [], bc: number[] = [], bi: number[] = [], Q = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1], T = [0, 0.06, 0.2, 0.45, 0.72, 1], FAN = 9;
        for (let f = 0; f < FAN; f++) {
          const a = (f / FAN) * Math.PI, base = bp.length / 3;
          for (const t of T) for (const q of Q) { const w = (0.1 + 0.62 * t) * q; bp.push(Math.cos(a) * w, t, Math.sin(a) * w); bc.push(1, 1, 1, ((1 - q * q) ** 1.6 * (1 - t) ** 1.25 * 3.2) / FAN); }
          for (let i = 0; i < T.length - 1; i++) for (let k = 0; k < Q.length - 1; k++) { const A = base + i * Q.length + k, C = A + Q.length; bi.push(A, C, A + 1, A + 1, C, C + 1); }
        }
        const bd = new VertexData(); bd.positions = bp; bd.colors = bc; bd.indices = bi; bd.applyToMesh(cone); cone.hasVertexAlpha = true; cone.parent = pivot; cone.isPickable = false; cone.alphaIndex = 60;
        const bm = new StandardMaterial('beam', sc); bm.disableLighting = true; bm.emissiveColor = c; bm.alpha = 0.1; bm.alphaMode = 1; bm.disableDepthWrite = true; bm.backFaceCulling = false; cone.material = bm; own.push(bm);
        beams.push({ pivot, mat: bm, side: s * (warm ? 1 : 2), at: new Vector3(v.x, 1.5, v.z) });
      }
      tips.push(new Vector3(q.x, H, q.z));
      // speaker on a pole just inside the lights
      if (!sp || Math.hypot(sp.x - q.x, sp.z - q.z) < 0.5) continue; // no room for both
      const t = new TransformNode('pa', sc); t.parent = root; t.position.set(sp.x, 0, sp.z); t.rotation.y = yaw; stands.push(t);
      const sub = MeshBuilder.CreateBox('sub', { width: 0.55, height: 0.62, depth: 0.5 }, sc); sub.position.y = 0.31; this.paint(sub, 'webbing', t);
      const topBox = MeshBuilder.CreateBox('top', { width: 0.42, height: 0.72, depth: 0.38 }, sc); topBox.position.y = 1.55; this.paint(topBox, 'webbing', t);
      const st = MeshBuilder.CreateCylinder('st', { height: 0.6, diameter: 0.05 }, sc); st.position.y = 0.92; this.paint(st, 'steel', t);
      for (const [y, d, z] of [[0.31, 0.42, 0.252], [1.42, 0.3, 0.192], [1.74, 0.14, 0.192]]) { const c = MeshBuilder.CreateCylinder('cone', { height: 0.012, diameter: d, tessellation: 20 }, sc); c.rotation.x = Math.PI / 2; c.position.set(0, y, z); this.paint(c, 'steel', t); }
    }

    // ---------- a live act: drums, amplifiers, a stand for the microphone, and somebody's living-room rug
    if (act && e.stage) {
      const dark = [0.299, 0.587, 0.114].reduce((q, k, i) => q + k * ((act.color >> (16 - 8 * i)) & 255), 0) < 60, main = dark ? 0xb8b2a6 : act.color;
      const put = (name: 'drumkit' | 'amp' | 'micstand', x: number, z: number, y: number, turn: number, a: number, b: number) => { const g = new TransformNode(name, sc), m = dyed(sc, name, a, b); g.parent = root; g.position.set(x, y, z); g.rotation.y = yaw + turn; this.paint(m, 'joinery', g); stands.push(g); };
      const free = (x: number, z: number) => isOwned(sim.st, x, z) && sim.nav.walkableW(x, z) && sim.nav.heightAt(x, z) < 0.05 && !e.stage!.some((q) => q && Math.hypot(q.x - x, q.z - z) < (q.part === 'drums' ? 1.15 : 0.62));
      e.stage.forEach((q, i) => {
        if (!q) return; const side = Math.sign((q.x - v.x) * r.x + (q.z - v.z) * r.z) || 1;
        if (q.part === 'drums') put('drumkit', q.x, q.z, q.y, 0, main, 0x2c2e33);
        if (q.part === 'stand' || q.part === 'bigsuit') { const o = q.part === 'stand' ? 0.4 : 0.62, sd = q.part === 'stand' ? 0 : 0.5; put('micstand', q.x + v.nx * o + r.x * sd, q.z + v.nz * o + r.z * sd, q.y, 0, 0, 0); }
        if (q.part === 'guitar' || q.part === 'bass') for (const [a, o] of [[side * 0.35, -0.95], [side * 0.95, -0.55], [side * 1.05, 0]]) { const x = q.x + r.x * a + v.nx * o, z = q.z + r.z * a + v.nz * o; if (free(x, z)) { put('amp', x, z, 0, 0, 0, i % 2 ? 0x8f8a7e : 0x4d4a45); break; } }
      });
      const flat = [-1, 1].every((a) => [-1, 1].every((o) => sim.nav.heightAt(v.x + r.x * a + v.nx * (o * 0.7 - 0.1), v.z + r.z * a + v.nz * (o * 0.7 - 0.1)) < 0.05));
      if (flat) {
        const t = this.rug(act.color), m = new PBRMaterial('rug', sc); m.albedoTexture = t; m.roughness = 0.95; m.metallic = 0; own.push(t, m);
        const p = MeshBuilder.CreateBox('rug', { width: 2.5, height: 0.014, depth: 1.8 }, sc), g = new TransformNode('rug', sc); g.parent = root; g.position.set(v.x - v.nx * 0.12, 0.007, v.z - v.nz * 0.12); g.rotation.y = yaw; p.parent = g; p.material = m; p.isPickable = false; p.receiveShadows = true; stands.push(g);
      }
    }

    // ---------- feather flags with the event name
    const tex = this.flagTexture(e.name, e.format, sponsorOf(e.type)); own.push(tex);
    const fm = new PBRMaterial('flag', sc); fm.albedoTexture = tex; fm.roughness = 0.85; fm.metallic = 0; own.push(fm);
    for (const { s, flag: q } of kit) {
      if (!q) continue;
      const g = new TransformNode('flag', sc); g.parent = root; g.position.set(q.x, 0, q.z); g.rotation.y = yaw; stands.push(g);
      const N = 16, p: number[] = [], uv: number[] = [], ix: number[] = [];
      for (let i = 0; i <= N; i++) { const y = i / N, wd = 0.78 * (y < 0.8 ? 0.86 + y * 0.17 : Math.sqrt(Math.max(0, 1 - ((y - 0.8) / 0.2) ** 2))), z = 0.05 * Math.sin(y * 7); p.push(0, 0.35 + y * 2.85, z, s * wd, 0.35 + y * 2.85, z + 0.05 * Math.sin(y * 9 + 1)); uv.push(s > 0 ? 0 : 1, y, s > 0 ? wd / 0.78 : 1 - wd / 0.78, y); if (i) { const k = i * 2; ix.push(k - 2, k, k - 1, k - 1, k, k + 1); } }
      // the name reads the right way round from behind as well
      for (let i = 0, n = p.length / 3, t = ix.length; i < n; i++) { p.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); uv.push(1 - uv[i * 2], uv[i * 2 + 1]); if (i === n - 1) for (let k = 0; k < t; k += 3) ix.push(ix[k] + n, ix[k + 2] + n, ix[k + 1] + n); }
      const m = new Mesh('feather', sc), d = new VertexData(); d.positions = p; d.uvs = uv; d.indices = ix; const nn: number[] = []; VertexData.ComputeNormals(p, ix, nn); d.normals = nn; d.applyToMesh(m);
      m.material = fm; m.parent = g; m.isPickable = false; this.shadow.addShadowCaster(m);
      const pole = MeshBuilder.CreateCylinder('fp', { height: 3.25, diameter: 0.03 }, sc); pole.position.y = 1.62; this.paint(pole, 'steel', g);
      const foot = MeshBuilder.CreateBox('ff', { width: 0.5, height: 0.05, depth: 0.5 }, sc); foot.position.y = 0.025; this.paint(foot, 'steel', g);
    }

    // ---------- bunting: over the stage, and back up to the wall
    const w0 = wall ? at(-v.w / 2, -((wallFrame(wall).pl.d - wallFrame(wall).baseZ) + 0.7)) : at(-3, -3), w1 = wall ? at(v.w / 2, -((wallFrame(wall).pl.d - wallFrame(wall).baseZ) + 0.7)) : at(3, -3), wy = Math.min(h - 0.2, 5.2);
    if (tips.length === 2) {
      this.bunting(root, tips[0], tips[1], 0.75, own);
      this.bunting(root, tips[0], new Vector3(w0.x, wy, w0.z), 0.4, own);
      this.bunting(root, tips[1], new Vector3(w1.x, wy, w1.z), 0.4, own);
    }

    // ---------- podium
    const podium = new TransformNode('podium', sc); podium.parent = root; podium.setEnabled(false);
    for (const [off, ph, n, c] of [[0, 0.52, '1', '#e9b544'], [-0.85, 0.36, '2', '#b9c0c6'], [0.85, 0.24, '3', '#c98a55']] as [number, number, string, string][]) {
      const q = at(off, 0), b = MeshBuilder.CreateBox('step', { width: 0.82, height: ph, depth: 0.78 }, sc);
      b.position.set(q.x, ph / 2, q.z); b.rotation.y = yaw; this.paint(b, 'laminate', podium);
      const t = new DynamicTexture('num', { width: 128, height: 64 }, sc, true), x = t.getContext() as CanvasRenderingContext2D; x.fillStyle = c; x.fillRect(0, 0, 128, 64); x.fillStyle = '#fff9ec'; x.font = '700 50px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 64, 35); t.update();
      const m = new PBRMaterial('num', sc); m.albedoTexture = t; m.roughness = 0.7; m.metallic = 0; own.push(t, m);
      const f = MeshBuilder.CreatePlane('face', { width: 0.82, height: ph, sideOrientation: Mesh.DOUBLESIDE }, sc); f.position.set(q.x + v.nx * 0.393, ph / 2, q.z + v.nz * 0.393); f.rotation.y = yaw + Math.PI; f.material = m; f.parent = podium; f.isPickable = false;
    }
    return { root, beams, podium, podT: 0, mats: own, t: 0, stands };
  }

  private bunting(root: TransformNode, a: Vector3, b: Vector3, sag: number, own: { dispose(): void }[]) {
    const sc = this.scene, n = Math.max(4, Math.round(Vector3.Distance(a, b) / 0.36));
    const P = (u: number) => { const q = Vector3.Lerp(a, b, u); q.y -= sag * 4 * u * (1 - u); return q; };
    const path = Array.from({ length: n + 1 }, (_, i) => P(i / n));
    const string = MeshBuilder.CreateTube('string', { path, radius: 0.008, tessellation: 4 }, sc); string.material = this.mats.get('laminate'); string.parent = root; string.isPickable = false;
    const p: number[] = [], c: number[] = [], ix: number[] = [], nn: number[] = [];
    for (let i = 0; i < n; i++) {
      const u = P((i + 0.12) / n), v = P((i + 0.88) / n), m = P((i + 0.5) / n), k = p.length / 3, col = Color3.FromHexString(FLAGS[i % FLAGS.length]).toLinearSpace();
      p.push(u.x, u.y, u.z, v.x, v.y, v.z, m.x, m.y - 0.3, m.z); for (let q = 0; q < 3; q++) c.push(col.r, col.g, col.b, 1); ix.push(k, k + 1, k + 2);
    }
    VertexData.ComputeNormals(p, ix, nn);
    const m = new Mesh('bunting', sc), d = new VertexData(); d.positions = p; d.colors = c; d.indices = ix; d.normals = nn; d.applyToMesh(m);
    const mat = new PBRMaterial('bunting', sc); mat.roughness = 0.9; mat.metallic = 0; mat.backFaceCulling = false; mat.twoSidedLighting = true; own.push(mat);
    m.material = mat; m.parent = root; m.isPickable = false;
  }

  private rug(color: number) {
    const t = new DynamicTexture('rugTex', { width: 640, height: 460 }, this.scene, true), x = t.getContext() as CanvasRenderingContext2D, W = 640, H = 460, main = '#' + color.toString(16).padStart(6, '0');
    x.fillStyle = '#6d2420'; x.fillRect(0, 0, W, H); x.fillStyle = '#e4cfa4'; x.fillRect(22, 22, W - 44, H - 44); x.fillStyle = '#22384a'; x.fillRect(30, 30, W - 60, H - 60); x.fillStyle = '#8c2f28'; x.fillRect(74, 74, W - 148, H - 148);
    const dia = (cx: number, cy: number, a: number, b: number, c: string) => { x.fillStyle = c; x.beginPath(); x.moveTo(cx, cy - b); x.lineTo(cx + a, cy); x.lineTo(cx, cy + b); x.lineTo(cx - a, cy); x.fill(); };
    for (let i = 0; i < 13; i++) for (const y of [52, H - 52]) { dia(52 + i * 44.7, y, 17, 14, i % 2 ? '#d9a552' : '#c2503c'); dia(52 + i * 44.7, y, 7, 6, '#efe0bd'); }
    for (let i = 1; i < 8; i++) for (const y of [52, W - 52]) { dia(y, 52 + i * 44.5, 14, 17, i % 2 ? '#c2503c' : '#d9a552'); dia(y, 52 + i * 44.5, 6, 7, '#efe0bd'); }
    dia(W / 2, H / 2, 190, 128, '#e4cfa4'); dia(W / 2, H / 2, 176, 118, '#22384a'); dia(W / 2, H / 2, 112, 76, main); dia(W / 2, H / 2, 56, 38, '#efe0bd'); dia(W / 2, H / 2, 32, 22, '#8c2f28');
    for (const a of [-1, 1]) for (const b of [-1, 1]) { dia(W / 2 + a * 190, H / 2 + b * 108, 40, 32, '#d9a552'); dia(W / 2 + a * 190, H / 2 + b * 108, 22, 17, '#22384a'); }
    x.globalAlpha = 0.06; for (let i = 0; i < H; i += 3) { x.fillStyle = i % 2 ? '#000' : '#fff'; x.fillRect(0, i, W, 1); } x.globalAlpha = 1; t.update(); t.anisotropicFilteringLevel = 8; return t;
  }

  private flagTexture(name: string, format: string, by?: Brand) {
    const t = new DynamicTexture('flagTex', { width: 256, height: 1024 }, this.scene, true), x = t.getContext() as CanvasRenderingContext2D;
    const [bg, fg, hi] = format === 'pop' ? ['#7d2f5c', '#fff1e2', '#f2b24a'] : format === 'guest' ? ['#1f4a56', '#f6ead2', '#e8a13a'] : format === 'speed' ? ['#c9502f', '#fff3dc', '#ffd27a'] : format === 'comp' ? ['#e0a03a', '#26323c', '#c9502f'] : ['#2f7f86', '#f6ead2', '#f0a35a'];
    x.fillStyle = bg; x.fillRect(0, 0, 256, 1024);
    x.fillStyle = hi; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(0, 860 + i * 34); x.lineTo(256, 780 + i * 34); x.lineTo(256, 796 + i * 34); x.lineTo(0, 876 + i * 34); x.fill(); }
    // whoever is paying, or some peaks
    if (by) { x.fillStyle = by.bg; x.fillRect(0, 64, 256, 200); drawLogo(x, by, 128, 164, 216, 168); x.fillStyle = hi; } else {
    x.beginPath(); x.moveTo(40, 235); x.lineTo(110, 120); x.lineTo(140, 165); x.lineTo(165, 130); x.lineTo(222, 235); x.closePath(); x.fill(); }
    x.save(); x.translate(150, 760); x.rotate(-Math.PI / 2); x.fillStyle = fg; x.textBaseline = 'middle';
    const words = name.replace(/^An Evening with /, '').toUpperCase(); let size = 74; x.font = `800 ${size}px system-ui, sans-serif`;
    while (x.measureText(words).width > 500 && size > 26) { size -= 2; x.font = `800 ${size}px system-ui, sans-serif`; }
    x.fillText(words, 0, 0); x.restore();
    t.update(); return t;
  }
  dispose() { for (const s of this.sets.values()) { s.root.dispose(); s.mats.forEach((m) => m.dispose()); } this.sets.clear(); }
}
