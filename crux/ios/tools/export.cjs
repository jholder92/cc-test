// Turns the models, people, animations and scenery made for the browser game into files the iPhone app loads.
// Nothing here ships in the app: it runs on a computer, against `npm run dev`, and writes ios/Data.
//   node ios/tools/export.cjs [part ...]      parts: content people clips props walls arch
// People come from finer models than the browser gets (furniture is made by blender/fitout.py, plants by blender/plants.py): ios/tools/fine.sh builds those and serves them, then
//   GYM_SITE=http://localhost:5180 node ios/tools/export.cjs people
// The street's trees and hedges come from blender/plants.py: GYM_FOLIAGE=<file it wrote> node ios/tools/export.cjs arch
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const OUT = path.join(__dirname, '..', 'Data'), PARTS = process.argv.slice(2), want = (p) => !PARTS.length || PARTS.includes(p);
const inPage = async () => {
  const V = window.__view, sc = V?.rig.scene, imp = (p) => import('/src/' + p + '.ts'), out = {};
  const pictures = {};
  class Pack {
    constructor() { this.chunks = []; this.n = 0; this.meshes = []; this.materials = {}; }
    put(a) { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), at = this.n; this.chunks.push(b); this.n += b.length; const pad = (4 - (this.n % 4)) % 4; if (pad) { this.chunks.push(new Uint8Array(pad)); this.n += pad; } return at; }
    /** positions etc. in the browser's left-handed space; written right-handed (z turned round) */
    mesh(name, mat, g, extra = {}) {
      const n = g.p.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], P = Float32Array.from(g.p), N = Float32Array.from(g.n || new Float32Array(n * 3));
      for (let i = 0; i < n; i++) { P[3 * i + 2] *= -1; N[3 * i + 2] *= -1; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[3 * i + k]); hi[k] = Math.max(hi[k], P[3 * i + k]); } }
      let I = Uint32Array.from(g.i), sign = 0;
      for (let f = 0; f < I.length; f += 3 * Math.max(1, Math.floor(I.length / 3000))) { const [a, b, c] = [I[f] * 3, I[f + 1] * 3, I[f + 2] * 3], u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k]); const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; sign += Math.sign(x[0] * N[a] + x[1] * N[a + 1] + x[2] * N[a + 2]); }
      const turn = (J) => { if (sign < 0) for (let f = 0; f < J.length; f += 3) { const t = J[f + 1]; J[f + 1] = J[f + 2]; J[f + 2] = t; } return n < 65536 ? Uint16Array.from(J) : J; };
      const q = new Uint16Array(n * 3), m = new Int8Array(n * 3);
      for (let i = 0; i < n * 3; i++) { const k = i % 3; q[i] = hi[k] > lo[k] ? Math.round(((P[i] - lo[k]) / (hi[k] - lo[k])) * 65535) : 0; m[i] = Math.max(-127, Math.min(127, Math.round(N[i] * 127))); }
      const e = { name, mat, n, lo, hi, p: this.put(q), m: this.put(m), i: this.put(turn(I)), k: I.length, wide: n >= 65536 || undefined, ...extra };
      if (g.c) { const c = new Uint8Array(n * 4); for (let i = 0; i < n * 4; i++) { const v = Math.max(0, Math.min(1, g.c[i] ?? 1)); c[i] = Math.round((i % 4 === 3 ? v : v ** (1 / 2.2)) * 255); } e.c = this.put(c); }
      if (!g.uv && /^(kerb|stone)$/.test(mat)) { const n = g.p.length / 3; g.uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = g.p[3 * i], y = g.p[3 * i + 1], z = g.p[3 * i + 2], a = Math.abs(g.n[3 * i]), b = Math.abs(g.n[3 * i + 1]), c = Math.abs(g.n[3 * i + 2]); g.uv[2 * i] = (b > 0.6 || c >= a ? x : z) / 2; g.uv[2 * i + 1] = (b > 0.6 ? z : y) / 2; } }
      if (g.uv) e.uv = this.put(Float32Array.from(g.uv));
      if (g.rest) { // where each point is on the body or across and along its lock of hair, and what it is made of: skin, hair (2 when combed), hard
        const w = 6, t = new Float32Array(n * w); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) t[w * i + k] = g.rest[3 * i + k] * (k === 2 ? -1 : 1); const [s, h, d, o] = g.kind.subarray(4 * i, 4 * i + 4); t[w * i + 3] = s; t[w * i + 4] = h ? (o === 0.5 ? 2 : 1) : 0; t[w * i + 5] = d;
          // cloth keeps its weave, its print and how near a seam it is below zero, where skin, hair and gloss would be; shoes keep theirs above one
          if (g.weave) { const [near, wov, art] = g.weave.subarray(3 * i, 3 * i + 3); if (d >= 1 && wov === 7) { t[w * i + 5] = 1 + near; } else if (!s && !h) { t[w * i + 3] = -wov; t[w * i + 4] = -art; if (!d) t[w * i + 5] = -near; } } }
        const a = Array(w).fill(1e9), b = Array(w).fill(-1e9); for (let i = 0; i < t.length; i++) { a[i % w] = Math.min(a[i % w], t[i]); b[i % w] = Math.max(b[i % w], t[i]); }
        const r = new Uint16Array(n * w); for (let i = 0; i < t.length; i++) { const k = i % w; r[i] = b[k] > a[k] ? Math.round(((t[i] - a[k]) / (b[k] - a[k])) * 65535) : 0; } e.t = this.put(r); e.tlo = a; e.thi = b;
      }
      if (g.bi) { e.bi = this.put(Uint8Array.from(g.bi)); e.bw = this.put(Uint8Array.from(g.bw, (x) => Math.round(x * 255))); }
      if (g.i2) { const J = turn(Uint32Array.from(g.i2)); e.i2 = this.put(J); e.k2 = J.length; }
      if (g.i3 && !g.i4) { e.i3 = this.put(turn(Uint32Array.from(g.i3))); e.k3 = g.i3.length; }
      else if (g.i3) { // most triangles are in both, so: only the first, both, only the second. Each is one run of the same list.
        const name = (J, f) => `${J[f]},${J[f + 1]},${J[f + 2]}`, set = (J) => { const s = new Set(); for (let f = 0; f < J.length; f += 3) s.add(name(J, f)); return s; }, A = set(g.i3), B = set(g.i4), one = [], both = [], two = [];
        for (let f = 0; f < g.i3.length; f += 3) (B.has(name(g.i3, f)) ? both : one).push(g.i3[f], g.i3[f + 1], g.i3[f + 2]);
        for (let f = 0; f < g.i4.length; f += 3) if (!A.has(name(g.i4, f))) two.push(g.i4[f], g.i4[f + 1], g.i4[f + 2]);
        const J = turn(Uint32Array.from([...one, ...both, ...two])); e.i3 = this.put(J); e.k3 = one.length + both.length; e.i4 = e.i3 + one.length * J.BYTES_PER_ELEMENT; e.k4 = both.length + two.length;
      }
      this.meshes.push(e); return this.meshes.length - 1;
    }
    done(extra) { const all = new Uint8Array(this.n); let at = 0; for (const c of this.chunks) { all.set(c, at); at += c.length; } let s = ''; for (let i = 0; i < all.length; i += 32768) s += String.fromCharCode.apply(null, all.subarray(i, i + 32768)); return { head: { meshes: this.meshes, materials: this.materials, ...extra }, blob: btoa(s) }; }
  }
  const picture = async (t) => {
    const url = t.url || t.name || '', m = /tex\/([\w-]+)\.webp/.exec(url); if (m) return m[1];
    const id = (t.name || 'pic').replace(/[^\w]+/g, '_') + '_' + (t.uniqueId < 12000 ? t.uniqueId : (t.gymName ??= 'n' + (globalThis.gymNamed = (globalThis.gymNamed || 0) + 1))); if (pictures[id]) return id;
    const s = t.getSize(), px = await t.readPixels(); if (!px) return undefined;
    const c = document.createElement('canvas'); c.width = s.width; c.height = s.height; const g = c.getContext('2d'), im = g.createImageData(s.width, s.height), row = s.width * 4;
    // pictures drawn on a canvas come back bottom row first
    for (let y = 0; y < s.height; y++) im.data.set(px.subarray((s.height - 1 - y) * row, (s.height - y) * row), y * row);
    g.putImageData(im, 0, 0); pictures[id] = c.toDataURL('image/webp', 0.92); return id;
  };
  const hex = (c) => (c ? [c.r, c.g, c.b].map((x) => +x.toFixed(4)) : undefined);
  const material = async (pack, m) => {
    if (!m) return 'none'; const key = m.name; if (pack.materials[key]) return key;
    const std = m.getClassName() !== 'PBRMaterial', col = m.albedoTexture || m.diffuseTexture, d = { rough: std ? 1 : m.roughness ?? 1, metal: m.metallic ?? 0, alpha: m.alpha, color: hex(m.albedoColor || m.diffuseColor), glow: hex(m.emissiveColor), unlit: (std && m.disableLighting) || undefined, two: !m.backFaceCulling || undefined };
    pack.materials[key] = d;
    if (col) { d.tex = await picture(col); if (m.useAlphaFromAlbedoTexture || col.hasAlpha) d.cut = true; }
    if (m.emissiveTexture) d.glowTex = await picture(m.emissiveTexture);
    if (m.bumpTexture) { d.nrm = await picture(m.bumpTexture); d.bump = m.bumpTexture.level; }
    if (m.metallicTexture) d.rgh = await picture(m.metallicTexture);
    return key;
  };
  const tiling = (m) => { const t = m && (m.albedoTexture || m.diffuseTexture || m.bumpTexture || m.emissiveTexture); return t ? { u: t.uScale, v: t.vScale, a: t.uOffset, b: t.vOffset } : null; };
  /** a mesh's shape, moved by `world` when given */
  const leaves = window.__leaves || {}, leafy = (m) => leaves[({ 'far tree': 'far' })[(m.sourceMesh || m).name] || (m.sourceMesh || m).name];
  const shape = (mesh, world, mat) => {
    const src = mesh.sourceMesh || mesh, own = leafy(mesh), p = Float32Array.from(own?.p || src.getVerticesData('position')), nn = Float32Array.from(own?.n || src.getVerticesData('normal') || new Float32Array(p.length)), n = p.length / 3, c = own?.c || src.getVerticesData('color'), u = src.getVerticesData('uv'), t = tiling(mat);
    if (world) { const M = world.m; for (let i = 0; i < n; i++) { const o = 3 * i, [x, y, z] = [p[o], p[o + 1], p[o + 2]], [a, b, d] = [nn[o], nn[o + 1], nn[o + 2]]; for (let k = 0; k < 3; k++) { p[o + k] = x * M[k] + y * M[4 + k] + z * M[8 + k] + M[12 + k]; nn[o + k] = a * M[k] + b * M[4 + k] + d * M[8 + k]; } const l = Math.hypot(nn[o], nn[o + 1], nn[o + 2]) || 1; nn[o] /= l; nn[o + 1] /= l; nn[o + 2] /= l; } }
    let col = null; if (c) { const w = c.length / n; col = new Float32Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) col[4 * i + k] = k < w ? c[w * i + k] : 1; }
    let uv = null; if (u && t) { uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { uv[2 * i] = u[2 * i] * t.u + t.a; uv[2 * i + 1] = 1 - (u[2 * i + 1] * t.v + t.b); } }
    const sub = src.subMeshes?.length === 1 ? src.subMeshes[0] : null, ix = own?.i || src.getIndices(), i = own ? ix : sub && sub.indexCount < ix.length ? ix.slice(sub.indexStart, sub.indexStart + sub.indexCount) : ix;
    // only the points that are used
    const map = new Int32Array(n).fill(-1), idx = new Uint32Array(i.length); let k = 0; if (own) for (; k < n; k++) map[k] = k; for (let f = 0; f < i.length; f++) { if (map[i[f]] < 0) map[i[f]] = k++; idx[f] = map[i[f]]; }
    const take = (a, w) => { if (!a) return null; const b = new Float32Array(k * w); for (let q = 0; q < n; q++) if (map[q] >= 0) for (let j = 0; j < w; j++) b[map[q] * w + j] = a[q * w + j]; return b; };
    return { p: take(p, 3), n: take(nn, 3), c: take(col, 4), uv: take(uv, 2), i: idx };
  };
  /** one plain colour all over, for a car */
  const painted = (src, c) => { const g = shape(src, null, null), q = new Float32Array(g.p.length / 3 * 4); for (let i = 0; i < q.length; i += 4) q.set([c.r, c.g, c.b, 1], i); return { c: q }; };
  const join = (list) => { const n = list.reduce((s, g) => s + g.p.length / 3, 0), any = (k) => list.some((g) => g[k]), o = { p: new Float32Array(n * 3), n: new Float32Array(n * 3), c: any('c') ? new Float32Array(n * 4).fill(1) : null, uv: any('uv') ? new Float32Array(n * 2) : null, i: new Uint32Array(list.reduce((s, g) => s + g.i.length, 0)) }; let v = 0, q = 0; for (const g of list) { o.p.set(g.p, v * 3); o.n.set(g.n, v * 3); if (g.c) o.c.set(g.c, v * 4); if (g.uv) o.uv.set(g.uv, v * 2); for (const i of g.i) o.i[q++] = i + v; v += g.p.length / 3; } return o; };
  const wanted = WANT, thin = await imp('world/thin');
  /** heavy furniture, brought down to a size a phone is happy with */
  const slim = (g, most) => {
    if (g.i.length / 3 <= most) return g; const J = thin.pieces(g.p, g.i, false); let best = g.i;
    for (let cell = 0.004; cell < 0.05 && best.length / 3 > most; cell *= 1.25) best = thin.sparse(g.p, g.i, J, cell);
    const n = g.p.length / 3, map = new Int32Array(n).fill(-1), idx = new Uint32Array(best.length); let k = 0; for (let f = 0; f < best.length; f++) { if (map[best[f]] < 0) map[best[f]] = k++; idx[f] = map[best[f]]; }
    const take = (a, w) => { if (!a) return null; const b = new Float32Array(k * w); for (let q = 0; q < n; q++) if (map[q] >= 0) for (let j = 0; j < w; j++) b[map[q] * w + j] = a[q * w + j]; return b; };
    return { p: take(g.p, 3), n: take(g.n, 3), c: take(g.c, 4), uv: take(g.uv, 2), i: idx };
  };
  if (window.__sim) __sim.paused = true;

  // ---------------------------------------------------------------- people
  const A = await imp('character/appearance'), H = await imp('character/humanMesh'), G = await imp('content/progression');
  const cast = [];
  { let seed = 11; const add = (tag, n, o = {}) => { for (let i = 0; i < n; i++) { seed += 17; cast.push({ tag, ap: A.generateAppearance(seed, o), ...o }); } };
    add('woman', 8, { female: true, age: 26 }); add('man', 8, { female: false, age: 29 }); add('girl', 1, { female: true, age: 9 }); add('boy', 1, { female: false, age: 10 }); add('olderwoman', 1, { female: true, age: 57 }); add('olderman', 1, { female: false, age: 58 });
    for (const r of ['reception', 'setter', 'cleaner', 'instructor', 'maintenance']) for (const f of r === 'reception' || r === 'setter' ? [true, false] : [r !== 'maintenance']) add(r, 1, { female: f, age: 31, staffColor: G.ROLE_BY_ID[r].color });
    for (const id of ['puffer', 'flight']) cast.push({ tag: id, ap: A.friendAppearance(id, false), female: false, age: 30 }); }
  // the famous climbers, in their jackets and ready to climb, and whoever is out front with each band
  const stars = []; if (wanted.includes('stars')) {
    await (await imp('character/starParts')).loadStars();
    for (const id of ['honnyoung', 'caldbad']) stars.push({ tag: id + '_out', ap: A.guestAppearance(id, true), age: 38 }); for (const id of ['honnyoung', 'topbo', 'caldbad']) stars.push({ tag: id, ap: A.guestAppearance(id, false), age: 38 });
    for (const id of ['woodworker', 'wontiams', 'nosea', 'lessissey', 'squirrel0', 'squirrel1', 'squirrel2', 'squirrel3', 'gallaghim', 'freeze']) { const ap = A.guestAppearance(id); stars.push({ tag: id, ap, female: ap.body.female, age: ap.body.age }); }
  }
  for (const [part, them] of [['people', cast], ['stars', stars]]) if (wanted.includes(part)) {
    const pack = new Pack(), people = [];
    for (const c of them) {
      const g = H.buildHuman(c.ap), near = H.shod(g, false), climb = H.shod(g, true), joined = thin.pieces(g.positions, g.indices, false), cell = thin.CELLS[0] * g.layout.scaleY * 1.35;
      // street shoes and climbing shoes, each with fewer triangles for far away (i, i2) and all of them for close up (i3, i4)
      const less = (I) => thin.sparse(g.positions, I, joined, cell);
      const col = Float32Array.from(g.colors); H.shoeColors(g, col, c.ap.streetShoe, [0.16, 0.17, 0.19], false);
      const own = (k) => { for (const q of g.pairs) if (q.climbing === k) return [q.from, q.to]; };
      const col2 = Float32Array.from(col); H.shoeColors(g, col2, c.ap.climbShoe, [0.16, 0.17, 0.19], true); for (const q of g.pairs) if (q.climbing) col.set(col2.subarray(q.from * 4, q.to * 4), q.from * 4);
      const mesh = pack.mesh(c.tag, 'fabric', { p: g.positions, n: g.normals, c: col, i: less(near), i2: less(climb), i3: near, i4: climb, bi: g.boneIdx, bw: g.boneW, rest: g.rest, kind: g.kind, weave: g.weave }), xyz = (p) => [p.x, p.y, -p.z].map((v) => +v.toFixed(5));
      people.push({ tag: c.tag, female: !!c.female, age: c.age, mesh, height: c.ap.body.height, scale: g.layout.scaleY, joints: g.layout.joints.map(xyz), extra: g.extra.map((e) => ({ parent: e.parent, pos: xyz(e.pos) })), tips: [g.layout.handTipL, g.layout.handTipR, g.layout.toeL, g.layout.toeR, g.layout.headTop].map(xyz), full: near.length / 3, few: pack.meshes[mesh].k / 3 });
      void own;
    }
    out[part] = pack.done({ people }); out.log = people.map((p) => `${p.tag} ${pack.meshes[p.mesh].n}v ${p.full}->${p.few}t`).join('; ');
  }

  // the same grown-ups dressed for the spa, with bare feet and rather fewer triangles
  if (wanted.includes('swim')) {
    const pack = new Pack(), people = [];
    for (const c of cast) {
      if (!/^(older)?(wo)?man$/.test(c.tag)) continue; const g = H.buildHuman(A.swimwear(c.ap)), all = H.shod(g, false), joined = thin.pieces(g.positions, g.indices, false), xyz = (p) => [p.x, p.y, -p.z].map((v) => +v.toFixed(5));
      // faces keep every triangle, and arms never join the side they hang beside: both are moved well apart before the thinning looks for neighbours
      const neck = g.layout.joints[4].y - 0.05, apart = Float32Array.from(g.positions); for (let v = 0; v < apart.length / 3; v++) { let top = 0; for (let k = 1; k < 4; k++) if (g.boneW[4 * v + k] > g.boneW[4 * v + top]) top = k; const far = apart[3 * v + 1] > neck; for (let k = 0; k < 3; k++) apart[3 * v + k] = apart[3 * v + k] * (far ? 6 : 1) + (k === 0 ? g.boneIdx[4 * v + top] * 20 : 0); }
      const near = thin.sparse(apart, all, joined, 0.0075 * g.layout.scaleY), few = thin.sparse(g.positions, near, joined, thin.CELLS[0] * g.layout.scaleY * 1.35), at = new Map(), old = []; for (const L of [near, few]) for (const v of L) if (!at.has(v)) { at.set(v, old.length); old.push(v); }
      const own = (l, w) => { if (!l) return l; const o = new l.constructor(old.length * w); old.forEach((v, i) => { for (let k = 0; k < w; k++) o[i * w + k] = l[v * w + k]; }); return o; }, less = (L) => Uint32Array.from(L, (v) => at.get(v));
      const mesh = pack.mesh('swim' + c.tag, 'fabric', { p: own(g.positions, 3), n: own(g.normals, 3), c: own(Float32Array.from(g.colors), 4), i: less(few), i3: less(near), bi: own(g.boneIdx, 4), bw: own(g.boneW, 4), rest: own(g.rest, 3), kind: own(g.kind, 4), weave: own(g.weave, 3) });
      people.push({ tag: 'swim' + c.tag, female: !!c.female, age: c.age, mesh, height: c.ap.body.height, scale: g.layout.scaleY, joints: g.layout.joints.map(xyz), extra: g.extra.map((e) => ({ parent: e.parent, pos: xyz(e.pos) })), tips: [g.layout.handTipL, g.layout.handTipR, g.layout.toeL, g.layout.toeR, g.layout.headTop].map(xyz), was: all.length / 3, full: near.length / 3, few: few.length / 3 });
    }
    out.swim = pack.done({ people }); out.log = people.map((p) => `${p.tag} ${pack.meshes[p.mesh].n}v ${p.was}->${p.full}->${p.few}t`).join('; ');
  }

  // ---------------------------------------------------------------- animations, sampled from the moving figure
  if (wanted.includes('clips')) {
    const { Mover } = await imp('character/mover'), gearMod = await imp('character/gear'), gearSet = gearMod.gear(sc), pack = new Pack(), clips = [], props = {};
    const FPS = 20, ap = A.generateAppearance(5, { female: false, age: 28 }); ap.body.height = 1.75; Object.assign(ap.body, { shoulder: 1, hip: 1, ape: 1, legRatio: 1, headScale: 1, build: 0.3, muscle: 0.4 });
    const layout = H.buildHuman(ap).layout, world = { wall: () => undefined, agent: () => undefined, time: 0 };
    const LIST = [['idle', 0, 6], ['idle', 1, 6], ['idle', 2, 6], ['idle', 3, 6], ['sit', 0, 6], ['sit', 1, 6], ['sit', 2, 6], ['sit', 10, 8], ['talk', 0, 6], ['talk', 1, 6], ['talk', 2, 6], ['talk', 10, 6], ['phone', 0, 6, 'phone'], ['drink', 0, 5, 'cup'], ['stretch', 0, 6], ['stretch', 1, 6], ['stretch', 2, 6], ['stretch', 3, 6], ['shoes', 0, 6], ['deskStaff', 0, 6], ['deskStaff', 1, 6], ['desk', 0, 5], ['clean', 0, 5, 'mop'], ['setting', 0, 5, 'drill'], ['inspect', 0, 6, 'clipboard'], ['cheer', 0, 4], ['spectate', 0, 6], ['eat', 0, 6], ['matsit', 0, 6], ['hang', 0, 7], ['pullup', 0, 6], ['dangle', 0, 4.8], ['pullup', 1, 6], ['strength', 0, 6], ['strength', 1, 6], ['strength', 2, 5], ['slack', 0, 8], ['tread', 0, 4.7], ['ring', 0, 4.2], ['mime', 0, 6], ['recover', 0, 5], ['wave', 0, 4], ['highfive', 0, 2], ['selfie', 0, 5, 'phone'], ['browse', 0, 6], ['wash', 0, 4], ['fill', 0, 4], ['instruct', 0, 6], ['present', 0, 5], ['yoga', 0, 28], ['ladder', 0, 4.8], ['slide', 0, 4], ['plunge', 0, 6],
      // disasters: protesters with placards, people in yellow suits, people with dart guns, and everybody else
      ['chant', 0, 6.1, 'placard'], ['matsit', 0, 6, 'placard', 'floorsit0'], ['aim', 0, 4, 'sprayer', 'spray0'], ['idle', 0, 6, 'sprayer', 'suitidle0'], ['aim', 0, 4, 'dartgun', 'aim0'], ['idle', 1, 6, 'dartgun', 'gunidle0'], ['cower', 0, 5], ['munched', 0, 3], ['haul', 0, 4],
      // on stage and in front of it. Everything danced or played is sampled at 120 beats a minute, a whole number of bars long
      ['sing', 0, 16, 'mic'], ['bow', 0, 4.6, 'mic', 'bowmic0'], ['bow', 0, 4.6], ['bow', 0, 4.6, 'guitar', 'bowaxe0'], ['guitar', 0, 16, 'guitar'], ['guitar', 1, 16, 'guitar'], ['guitar', 2, 16, 'guitar'], ['idle', 0, 6, 'guitar', 'axeidle0'], ['wave', 0, 4, 'guitar', 'axewave0'], ['bigsuit', 0, 26], ['routine', 0, 16], ['drums', 0, 8, 'sticks'], ['dance', 0, 8], ['dance', 1, 8], ['dance', 2, 8], ['dance', 3, 8], ['dance', 4, 8],
      ['podium', 0, 6, 'trophy'], ['podium', 1, 5.7], ['podium', 2, 5.7], ['sign', 0, 6], ['selfie', 1, 5], ['film', 0, 6, 'camera'], ['boom', 0, 6, 'boom'], ['spectate', 1, 6], ['spectate', 2, 6], ['spectate', 3, 6]];
    const TEMPO = 120, BEATS = new Set(['sing', 'guitar', 'bigsuit', 'routine', 'drums', 'dance']), { AXES, axeKey } = await imp('content/acts'), starKits = await imp('character/starParts'); await starKits.loadStars();
    const straps = [], axe0 = axeKey(AXES[0]); gearMod.guitar(sc, axe0);
    // whichever way somebody dances, all five are wanted: look for a person who does each one for long enough
    const dancer = (v) => { for (let q = 0.01; q < 27; q += 0.013) { const n = q * 5.3, late = (q % 1) * 0.12; if ([4.9, 23].every((b) => (Math.floor(q * 7) + Math.floor((b + late + n * 4) / 24)) % 5 === v)) return q; } throw new Error('nobody dances ' + v); };
    // a guitar strap laid over whoever wears it: their own coat, or an ordinary shirt
    { const K = await imp('character/stagePoses'), { B } = await imp('character/skeletonDef'), WHO = { 4: 'squirrel0', 5: 'squirrel1', 3: 'squirrel2', 6: 'gallaghim' }, V = (await imp('util/math')).V3;
      AXES.forEach((axe, k) => { const body = H.buildHuman(WHO[k] ? A.guestAppearance(WHO[k]) : A.backingAppearance('player', 31, 0x808080)), s = body.layout.scaleY, on = new Uint8Array(body.positions.length / 3); for (let i = 0; i < on.length; i++) { let q = 0; for (let j = 1; j < 4; j++) if (body.boneW[4 * i + j] > body.boneW[4 * i + q]) q = j; const b = body.boneIdx[4 * i + q]; on[i] = b >= B.pelvis && b <= B.chest ? 1 : 0; }
        const out = new V().copy(K.SLUNG.pos).scale(s); if (WHO[k] === 'squirrel2' || WHO[k] === 'gallaghim') out.z += 0.03 * s; const pin = (p) => p.clone().scale(s).applyQ(K.SLUNG.rot).add(out), [h, t] = gearMod.PINS[axe[0]], m = gearMod.strapFor(sc, 'strap' + k, body.positions, on, body.layout.joints[B.chest], s, pin(h), pin(t)); straps.push([m, s]); }); }
    const quat = (q) => [-q.x, -q.y, q.z, q.w]; // turned round with everything else
    const record = (name, frames, m, loop) => {
      const F = frames.length, B = 20, q = new Int16Array(F * B * 4), root = new Float32Array(F * 3); let prev = null;
      frames.forEach((f, i) => { for (let b = 0; b < B; b++) { let a = f.q[b]; if (prev && a[0] * prev[b][0] + a[1] * prev[b][1] + a[2] * prev[b][2] + a[3] * prev[b][3] < 0) a = a.map((x) => -x); f.q[b] = a; for (let k = 0; k < 4; k++) q[(i * B + b) * 4 + k] = Math.round(a[k] * 32767); } prev = f.q; root.set(f.p, i * 3); });
      const held = []; for (const key of frames[0].g.keys()) { if (!frames.every((f) => f.g.has(key))) continue; const t = new Float32Array(F * 7); frames.forEach((f, i) => t.set(f.g.get(key).at, i * 7)); const g0 = frames[0].g.get(key); props[g0.src] = 1; held.push({ src: g0.src, size: g0.size, track: pack.put(t) }); }
      clips.push({ name, frames: F, fps: FPS, loop, q: pack.put(q), p: pack.put(root), held });
    };
    const V3 = (await imp('util/math')).V3, Q = (await imp('util/math')).Q;
    const snap = (m) => { const g = new Map(); if (m.axe) { const v = new V3(), q = new Q(), p = m.gear.get('axe'); if (p?.on && m.playing) { m.gearAt({ ...p, pos: new V3(), rot: new Q() }, v, q); g.set('strap', { src: 'strap0', size: [1, 1, 1], at: [v.x, v.y, -v.z, ...quat(q)] }); } } for (const [key, p] of m.gear) if (p.on && gearSet[p.src]) { const v = new V3(), q = new Q(); m.gearAt(p, v, q); g.set(key, { src: key === 'axe' ? 'guitar' : p.src, size: p.size, at: [v.x, v.y, -v.z, ...quat(q)] }); } return { q: m.rig.local.map(quat).map((a) => [...a]), p: [m.rig.pelvisPos.x, m.rig.pelvisPos.y, -m.rig.pelvisPos.z], g }; };
    const agent = (anim, animVar, carry) => ({ id: 2, kind: 'customer', x: 0, z: 0, y: 0, yaw: 0, vx: 0, vz: 0, speed: 0, maxSpeed: 1.3, anim, animVar, animT: 0, seatH: 0.45, look: null, climb: null, carry: carry || 'none', shoes: 'street', harness: false, chalk: false, talking: -1, bubble: null, bubbleT: 0, visible: true, tempo: TEMPO, ai: {} });
    for (const [anim, v, sec, carry, called] of LIST) {
      const m = new Mover(ap, 2, layout), a = agent(anim, v, carry), dt = 1 / 60; if (anim === 'dance') m.seed = dancer(v); if (carry === 'guitar') { m.axe = axe0; m.playing = anim === 'guitar' || anim === 'bow'; } let t = 0; const step = () => { t += dt; a.animT = t; world.time = t; m.update(dt, a, world); };
      const lead = anim === 'highfive' ? 1 : 150, ease = anim === 'highfive' ? 0 : 0.6; for (let i = 0; i < lead; i++) step();
      const fr = [snap(m)], total = Math.round((sec + ease) * FPS); for (let i = 1; i < total; i++) { step(); step(); step(); fr.push(snap(m)); }
      // the end is eased into the beginning so it goes round without a jump
      const E = Math.round(ease * FPS), n = total - E; for (let i = 0; i < E; i++) { const k0 = (i + 1) / (E + 1), k = k0 * k0 * (3 - 2 * k0), x = fr[n + i], y = fr[i]; const mix = (u, w, quatN) => { let s = 1; if (quatN) { let d = 0; for (let j = 0; j < 4; j++) d += u[u.length - 4 + j] * w[w.length - 4 + j]; if (d < 0) s = -1; } const r = u.map((q, j) => q * (1 - k) * (quatN && j >= u.length - 4 ? s : 1) + w[j] * k); if (quatN) { const o = r.length - 4, l = Math.hypot(r[o], r[o + 1], r[o + 2], r[o + 3]); for (let j = o; j < r.length; j++) r[j] /= l; } return r; }; y.q = y.q.map((q, b) => mix(x.q[b], q, true)); y.p = mix(x.p, y.p); for (const [key, h] of y.g) { const w = x.g.get(key); if (w) h.at = mix(w.at, h.at, true); } }
      record(called || anim + v, fr.slice(0, n), m, anim !== 'highfive');
    }
    // walking: one full stride, by where the legs are rather than by the clock
    for (const [name, speed, anim = 'walk', carry, id = 2] of [['walk', 1.25], ['stroll', 0.7], ['march', 1.45, 'walk', 'placard'], ['suitwalk', 2, 'walk', 'sprayer'], ['gunwalk', 1.5, 'walk', 'dartgun'], ['axewalk', 1.25, 'walk', 'guitar'], ['filmwalk', 1.25, 'walk', 'camera'], ['boomwalk', 1.25, 'walk', 'boom'], ['run0', 2.9, 'flee', undefined, 2], ['run1', 2.9, 'flee', undefined, 3], ['run2', 2.9, 'flee', undefined, 4]]) {
      const m = new Mover(ap, id, layout), a = agent(anim, 0, carry), dt = 1 / 240, seen = []; if (carry === 'guitar') m.axe = axe0; let t = 0; a.maxSpeed = speed;
      for (let i = 0; i < 240 * 6; i++) { t += dt; a.animT = t; world.time = t; a.z += speed * dt; a.speed = a.vz = speed; m.update(dt, a, world); if (i > 240 * 3) seen.push({ ph: m.phase, f: snap(m), z: a.z }); }
      let from = seen.findIndex((s, i) => i && s.ph < seen[i - 1].ph), to = seen.findIndex((s, i) => i > from + 5 && s.ph < seen[i - 1].ph); const F = 24, fr = []; for (let k = 0; k < F; k++) { const w = (k / F) * Math.PI * 2; let best = seen[from]; for (let i = from; i < to; i++) if (Math.abs(seen[i].ph - w) < Math.abs(best.ph - w)) best = seen[i]; fr.push(best.f); }
      record(name, fr, m, true); clips[clips.length - 1].stride = +(seen[to].z - seen[from].z).toFixed(4);
    }
    for (const [m, s] of straps) { for (const k of ['position']) { const p = m.getVerticesData(k); for (let i = 0; i < p.length; i++) p[i] /= s; m.updateVerticesData ? m.setVerticesData(k, p) : 0; } props[m.name] = pack.mesh(m.name, await material(pack, m.material), shape(m, null, m.material)); }
    delete props.guitar;
    for (const src of Object.keys(props)) { if (typeof props[src] === 'number' && src.startsWith('strap')) continue; const g = gearSet[src], mesh = pack.mesh(src, await material(pack, g.material), shape(g, null, g.material)); props[src] = mesh; }
    for (const src of ['chalk', 'chalkBelt', 'cup', 'phone']) if (gearSet[src] && props[src] === undefined) props[src] = pack.mesh(src, await material(pack, gearSet[src].material), shape(gearSet[src], null, gearSet[src].material));
    out.clips = pack.done({ clips, props, standard: layout.scaleY }); out.gear = Object.keys(gearSet).join(' ');
  }

  // ---------------------------------------------------------------- furniture and holds
  const O = await imp('content/objects'), W = await imp('content/walls');
  const LATER = ['local', 'hackney', 'urban', 'mega', 'comp', 'community', 'sandbox', 'sandbox_empty'];
  const DROP = ['lead', 'toprope', 'autobelay'], arch = (d) => !d.unlock || ['r_holds2', 'r_fingerboard', 'r_campus', 'r_strength', 'r_cafe', 'r_retail', 'r_showers', 'r_ropes', 'r_kids', 'r_events', 'r_taps', 'r_wellness', 'r_recovery', 'r_booking', 'r_brand', 'r_holdwash', 'g_cat', 'g_neon', 'g_ball', 'g_tank', 'g_rock', 'g_biner'].includes(d.unlock);
  const objs = O.OBJECTS.filter((d) => arch(d));
  const parts = async (pack, meshes, origin) => { const by = new Map(); for (const m of meshes) { const mat = m.material, key = await material(pack, mat); if (!by.has(key)) by.set(key, []); by.get(key).push(shape(m, origin ? m.computeWorldMatrix(true).multiply(origin) : m.computeWorldMatrix(true), mat)); } return [...by].map(([key, l]) => ({ key, g: join(l) })); };
  if (wanted.includes('props')) {
    const pack = new Pack(), items = {};
    const st = __sim.st, keep = [st.objects, st.walls]; st.walls = []; const create = await imp('sim/create'), Mx = V.cam.cam.getViewMatrix().constructor; __sim.agents.length = 0; __sim.byId.clear(); __sim.paused = true;
    for (const d of objs) {
      const o = create.newObject(st, d.id, 12, 12, 0); o.bought = 0; o.stock = d.sells ? d.sells.slots : d.id === 'shoe_rack' ? 14 : undefined; st.objects = [o];
      const before = new Set(sc.meshes); V.props.reset(); V.props.sync(st.objects); V.props.restock(st.objects); V.frame(0.02); V.frame(0.5); for (let i = 0; i < 6; i++) V.frame(0.1);
      const root = V.props.inst.get(o.id), kin = sc.meshes.filter((m) => { if (!m.isEnabled() || m.isVisible === false && m !== root) return false; if (!(m.sourceMesh || m).getTotalVertices()) return false; let p = m; while (p) { if (p === root) return true; p = p.parent; } return !before.has(m) && /^goods|stock|obj/.test(m.name); });
      if (!root) { out.miss = (out.miss || '') + ' ' + d.id; continue; }
      const back = Mx.Invert(root.computeWorldMatrix(true)), list = await parts(pack, kin, back); items[d.id] = list.map((q) => { const g = slim(q.g, 42000); if (g.i.length < 7500) return pack.mesh(d.id, q.key, g); const J = thin.pieces(g.p, g.i, false); let few = g.i; for (let cell = 0.006; cell < 0.09 && few.length > g.i.length / 5; cell *= 1.25) few = thin.sparse(g.p, g.i, J, cell); return pack.mesh(d.id, q.key, { ...g, i: few, i3: g.i, i4: g.i }); });
    }
    // sitting where the object's middle is; the app needs to know where the browser put that
    out.anchor = [V.props.inst.size];
    st.objects = keep[0]; st.walls = keep[1];
    const holds = {}, M = await imp('world/models'), hm = V.walls.holdSrc; for (const [name, all] of hm) { const m = all[Math.min(1, all.length - 1)]; holds[name] = pack.mesh('hold_' + name, await material(pack, m.material), shape(m, null, m.material)); }
    for (const n of ['bolt', 'plant', 'chalkpot']) { try { const m = M.sculpted(sc, n); m.material = V.mats.get('joinery'); holds['_' + n] = pack.mesh(n, await material(pack, m.material), shape(m, null, m.material)); m.dispose(); } catch (e) { out.miss = (out.miss || '') + ' ' + n; } }
    out.props = pack.done({ items, holds });
  }

  // ---------------------------------------------------------------- climbing walls, one for each width you can build
  const WALLS = { b_vertical: [3, 4, 5, 6, 7, 8], b_slab: [3, 4, 5, 6, 7], b_overhang: [3, 4, 5, 6, 7, 8], b_steep: [3, 4, 5, 6], b_arete: [3, 4, 5], b_dihedral: [3, 4, 5], b_wave: [5, 6, 8], k_kids: [3, 4, 5, 6],
    b_feature: [6, 8, 10, 12], r_vertical: [4, 5, 6, 7, 8], r_slab: [4, 5, 6, 7, 8], r_feature: [4, 5, 6, 7, 8, 9], r_auto8: [3, 5, 7], r_auto: [3, 5, 7], l_lead: [5, 8, 10], l_feature: [4, 6, 8], l_comp: [8, 10], a_speed: [6],
    b_pit: [5, 7, 9], b_bag: [6, 8, 10], b_pool: [6, 8, 10], b_game: [4, 5, 6, 8], r_crack: [4, 6, 8, 10], r_ice: [5, 6, 8], b_roof: [3, 4, 5, 6], b_comp: [8, 10, 12], t_spray: [3, 4, 5, 6], t_board: [3, 4], t_kilter: [3, 4], t_campus: [2, 3, 4] };
  if (wanted.includes('walls')) {
    const pack = new Pack(), walls = {}, st = __sim.st, keep = [st.objects, st.walls], create = await imp('sim/create'); st.objects = []; __sim.agents.length = 0; __sim.byId.clear();
    for (const [type, widths] of Object.entries(WALLS)) for (const width of widths) {
      const w = create.newWall(st, type, 0, 0, 0, width, '#c8a57a'); if (type === 't_campus') (await imp('sim/setting')).setWall(st, w, null, new (await imp('util/math')).RNG(1)); st.walls = [w]; V.walls.reset(); V.walls.markHoldsDirty(); V.walls.sync(st.walls); for (let i = 0; i < 12; i++) V.walls.step(0.1);
      const kin = sc.meshes.filter((m) => { if (!m.isEnabled() || m.isVisible === false || !(m.sourceMesh || m).getTotalVertices() || m.name === 'card') return false; let p = m; while (p) { if (p.name === 'drop zone' || p.name === 'game wall' || p.name === 'crack face' || p.name === 'freezer') return false; if (p.name === 'wall' + w.id) return true; p = p.parent; } return false; });
      for (const m of kin) if (m.material && /^wall_/.test(m.material.name)) m.material.name = 'panel'; else if (m.material && m.material.name === 'board face') m.material.name = 'board face ' + width;
      // whatever tips over with an adjustable board goes in a list of its own, stood up straight, with its hinge at nothing
      const swing = kin.map((m) => { let p = m; while (p && p.name !== 'hinge') p = p.parent; return p; }).find(Boolean), under = (m) => { let p = m; while (p) { if (p === swing) return true; p = p.parent; } return false; };
      if (swing) { swing.rotation.x = 0; for (const m of kin) if (/^tilt_r/.test(m.name)) m.setEnabled(false); swing.computeWorldMatrix(true); for (const m of kin) m.computeWorldMatrix(true); }
      // a campus board's rungs are bolted on for good, so they come with the wall
      const rungs = []; if (type === 't_campus') {
        const B = await imp('climbing/boards'), WF = await imp('climbing/wallFrame'), f = WF.wallFrame(w), all = V.walls.holdSrc.get('rung'), src = all[0], { V3 } = await imp('util/math'), Mx = V.cam.cam.getViewMatrix().constructor;
        const put = (u, s, sx, sy, sz, c) => { const q = WF.wallPoint(f, u, s), n = WF.wallNormal(f, u, s), up = WF.wallUp(f, u, s), right = V3.cross(up, n).normalize(), g = shape(src, Mx.FromArray([right.x * sx, right.y * sx, right.z * sx, 0, up.x * sy, up.y * sy, up.z * sy, 0, n.x * sz, n.y * sz, n.z * sz, 0, q.x, q.y, q.z, 1]), null); const raw = shape(src, null, null).p; g.uv = new Float32Array((g.p.length / 3) * 2); for (let i = 0; i < g.uv.length / 2; i++) { g.uv[2 * i] = (raw[3 * i + 1] * sy + raw[3 * i + 2] * sz) * 1.4 + s * 3.7; g.uv[2 * i + 1] = raw[3 * i] * sx * 1.4 + u + s * 1.3; } g.c = new Float32Array((g.p.length / 3) * 4); for (let i = 0; i < g.c.length; i++) g.c[i] = i % 4 === 3 ? 1 : c[i % 4]; rungs.push(g); };
        const wood = [0.36, 0.19, 0.08], pale = [0.5, 0.31, 0.15]; for (const r of w.routes.length ? w.routes : [{ lane: [0, width] }]) { const c = (r.lane[0] + r.lane[1]) / 2, half = (r.lane[1] - r.lane[0]) / 2; for (let i = 0; i < B.RUNGS; i++) { put(c, B.rungS(i), 1, 1, 1, wood); if (half > 0.9) { put(c - half + 0.3, B.rungS(i), 0.72, 0.8, 0.68, pale); put(c + half - 0.3, B.rungS(i), 0.72, 0.62, 0.5, pale); } } for (const k of [0.62, 0.95]) put(c, k, 1.6, 1.3, 1.1, wood); }
      }
      const save = async (name, ms) => { const list = await parts(pack, ms); walls[name] = list.map((q) => pack.mesh(name, q.key, q.g)); };
      await save(type + '_' + width, swing ? kin.filter((m) => !under(m) && m.isEnabled()) : kin); if (rungs.length) walls[type + '_' + width].push(pack.mesh('rungs' + width, await material(pack, V.mats.get('joinery')), join(rungs))); if (swing) { await save(type + '_' + width + '~', kin.filter(under)); for (const k of ['ram', 'rod']) { const m = sc.meshes.find((q) => q.name === 'tilt_' + k && kin.includes(q)); if (!m) { out.miss = (out.miss || '') + ' ' + k; continue; } walls[type + '_' + width + '~' + k] = [pack.mesh(k + width, await material(pack, m.material), shape(m, null, m.material))]; } }
    }
    st.objects = keep[0]; st.walls = keep[1]; V.walls.reset(); out.walls = pack.done({ walls });
  }

  /** Where everything out of doors stands: houses, shops, lamps, cars. Shapes are in town.gym; the plan of the streets is the game's own. */
  const street = async (st) => {
    const { plotOf, kerbs, terrace, kerbside, PAVE, ROAD, FAR_PAVE, GARDEN } = await imp('sim/site'), { hash2, RNG } = await imp('util/math'), p = plotOf(st), { X0, X1, Z0, Z1, RX0, RX1, RZ0, RZ1 } = kerbs(p), K = 0.13, town = [], traffic = [], S = p.slab, down = sc.getTransformNodeByName('neighbourhood').position.y;
    const PAINT = ['#b3241d', '#23507f', '#d9d5cb', '#f1efe9', '#7d868d', '#3f6f63', '#c99a28', '#2a2e33', '#a9a59a', '#a84a22', '#3d5f80', '#14171b'], r3 = (v) => Math.round(v * 1000) / 1000;
    const put = (i, x, y, z, yaw = 0, more = {}) => town.push({ i, at: [r3(x), r3(y), r3(z)], yaw: r3(yaw), ...more });
    const seen = (nx, nz) => { let m = 0; for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; if (nx * Math.cos(a) + nz * Math.sin(a) > 0.12) m |= 1 << k; } return m; };
    const car = (x, z, yaw, seed, more) => { const r = new RNG(seed * 7 + 3); return { i: ['hatch', 'suv', 'saloon', 'van'][r.weighted([0, 1, 2, 3], [4, 3, 3, 1])], at: [r3(x), 0, r3(z)], yaw: r3(-yaw), tint: r.pick(PAINT), ...more }; };
    for (const [ox, oz] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) {
      const { face, homes } = terrace(p, ox, oz), o = ox + oz, mask = seen(-ox, -oz), low = oz === -1 || ox === 1, yaw = oz === -1 ? 0 : oz === 1 ? Math.PI : ox === 1 ? Math.PI / 2 : -Math.PI / 2;
      const at = (u, d) => (ox ? [face + o * d, u] : [u, face + o * d]), away = seen(ox, oz); void away; const mid = ox ? (Z0 + Z1) / 2 : (X0 + X1) / 2; let last = -1;
      for (const { u, w, id, shop } of homes) {
        const [x, z] = at(low ? u : u + w, 0), left = (id % 2 === 0) === low; let k = Math.floor(hash2(id, 3) * 4) * 2 + (left ? 0 : 1); if (k === last) k = (k + 2) % 8; last = k;
        put(shop >= 0 ? 'shop' + (shop % 8) : 'house' + k, x, K, z, yaw, { sx: r3(w / 5.5), mask, still: Math.abs(u + w / 2 - mid) > 34 || undefined });
      }
      const lo = ox ? Z0 + 1 : RX0 - 46, hi = ox ? Z1 - 1 : RX1 + 46, wide = ox ? [Z0 - ROAD - 4, Z1 + ROAD + 4] : [RX0 - 80, RX1 + 80];
      for (let u = lo + 2.75; u < hi; u += 5.5) { const [x, z] = at(u, 19); put('fence', x, K, z, yaw, { mask, still: true }); }
      for (const [d0, g] of [[27, 0], [44, 1], [62, 2], [84, 3]]) for (let u = wide[0] + g * 3.7, q = 0; u < wide[1] - 10; u += 34.5, q++) { const [x, z] = at(low ? u : u + 32.4, d0); put('row' + ((q + g + o + 1) % 4), x, 0, z, yaw, { mask, still: true }); }
      // lamps between the trees; their arms reach over the road
      const P = -GARDEN - FAR_PAVE; let k = Math.round(o * 5 + ox * 3 + 20);
      for (let u = (ox ? Z0 : RX0 - 40) + 4; u < (ox ? Z1 : RX1 + 40) - 2; u += 6.6, k++) { const A = ox ? Z0 - ROAD : X0; if (u > A - 2 && u < A + 2) continue; if (!ox && ((u > RX0 - 1.5 && u < X0 + 2) || (u > X1 - 2 && u < RX1 + 1.5))) continue; if (k % 2) { const [x, z] = at(u, P + 0.45); put('lamp', x, K, z, yaw); } }
    }
    const G0 = p.gate - 8.5; put('postbox', p.gate + 5.2, K, Z1 - 0.7); for (const x of [p.gate - 3.6, p.gate + 3.6]) put('bollard', x, K, Z1 - 0.4); put('litter', X0 + 5, K, Z1 - 0.8); put('litter', X1 - 1, K, Z0 + 6);
    put('bench', Math.max(X0 + 4, p.gate - 13), K, Z1 - 1.3); if (X1 - p.gate > 14) put('bench', p.gate + 11, K, Z1 - 1.3); put('beacon', G0 - 1.9, K, Z1 - 0.45); put('beacon', G0 + 1.9, K, RZ1 + 0.45);
    const midX = [X0 - ROAD / 2, X1 + ROAD / 2], midZ = [Z0 - ROAD / 2, Z1 + ROAD / 2]; for (let i = 0; i < 10; i++) { const v = i % 4; put('cover', v < 2 ? X0 + (X1 - X0) * hash2(i, 3) : midX[v - 2] + 1.6, 0.004, v < 2 ? midZ[v] - 1.4 : Z0 + (Z1 - Z0) * hash2(i, 4), 0, { still: true }); }
    // the car park, cycle stands and tubs by the door
    if (p.z1 - S.z1 > 11) {
      const zb = p.z1 - 1.35, za = zb - 4.9; let n = 0;
      for (const [a, b] of [[p.x0 + 1.6, p.gate - 4.6], [p.gate + 4.6, p.x1 - 1.6]]) { const k = Math.floor((b - a) / 2.65); if (k < 1) continue; const w = (b - a) / k; for (let i = 0; i < k; i++, n++) { const x = a + (i + 0.5) * w; if (n === 0) continue; if (n === 1) put('charger', x + 1, 0, zb, Math.PI); if (Math.abs(x - p.gate) > 5 && hash2(i * 7 + (a > p.gate ? 40 : 0), 21) < 0.56) town.push(car(x + 0.16 * hash2(i, 8) - 0.08, (za + zb) / 2 - 0.1, (hash2(i, 5) > 0.72 ? Math.PI : 0) + 0.04 * hash2(i, 9) - 0.02, i * 131 + (a > p.gate ? 17 : 3), {})); } }
      const right = p.x1 - p.door.x > p.door.x - p.x0, bx = right ? p.door.x + 4.4 : p.door.x - 8.6; for (let i = 0; i < 5; i++) put(['hoopbike', 'hoop', 'hoopbike2', 'hoopbike', 'hoop'][i], bx + i * 0.95, 0, S.z1 + 1.7);
      for (const s of [-1, 1]) put('planter', p.door.x + s * 2.5, 0, S.z1 + 1.35);
    }
    for (const c of kerbside(p)) if (hash2(c.i, c.seed) < 0.62) town.push(car(c.x, c.z, c.yaw + (hash2(c.i, c.seed + 5) - 0.5) * 0.03, c.i * 77 + c.seed, {}));
    const bz = Math.max(Z0 + 8, Math.min(Z1 - 9, S.z0 + 6)); put('bus', X1 + 1.45, 0, bz, 0); put('shelter', X1 - 1.5, K, bz - 1, -Math.PI / 2);
    const drive = (axis, line, dir, seed, from, to) => { const c = car(0, 0, axis === 'x' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : dir > 0 ? 0 : Math.PI, seed); traffic.push({ i: c.i, tint: c.tint, yaw: c.yaw, along: axis === 'x', line: r3(line), dir, from: r3(from), to: r3(to), start: r3(hash2(seed, 2)), speed: r3(6.5 + 2.5 * hash2(Math.round(line * 3), 3)) }); };
    drive('x', midZ[1] - 1.7, -1, 311, RX0 - 100, RX1 + 100); drive('x', midZ[1] + 1.7, 1, 402, RX0 - 100, RX1 + 100); drive('x', midZ[0] + 1.6, -1, 518, RX0 - 100, RX1 + 100); drive('z', midX[0] - 1.6, 1, 640, RZ0 - 100, RZ1 + 100); void PAVE;
    for (const t of town) t.at[1] = r3(t.at[1] + down);
    return { town, traffic, down: r3(down) };
  };

  // ---------------------------------------------------------------- the arch and its street
  for (const place of ['arch', ...LATER].filter((x) => wanted.includes(x))) {
    // the arch's own shell comes along with its street; later buildings are modelled in Blender (blender/shed.py) and only need the ground they stand on
    const pack = new Pack(), st = __sim.st; st.objects = []; st.walls = []; __sim.agents.length = 0; __sim.byId.clear(); st.events = []; V.building.fullStreet = true; __sim.rebuildLayout(); for (let i = 0; i < 6; i++) V.frame(0.05);
    const skip = /^(sky|partitions|partGlass|room trim|dado|partition|route card|hold_|bolt|hooks|quickdraw|prop_|occlusion$|light pools|lit windows|clutter|glow|house |shop signs|blinds|street round|street iron|street bulbs|beacon|bulb$)/, places = [];
    const DIR = 16, masks = new Map(); for (let k = 0; k < DIR; k++) { const a = (k / DIR) * Math.PI * 2; V.building.applyCutaway(Math.cos(a), Math.sin(a)); for (const m of sc.meshes) if (m.isEnabled()) masks.set(m, (masks.get(m) || 0) | (1 << k)); }
    const list = sc.meshes.filter((m) => { if (!masks.get(m) || skip.test(m.name) || m.isVisible === false || !m.material || !(m.sourceMesh || m).getTotalVertices()) return false; let p = m; while (p.parent) p = p.parent; return ['neighbourhood', 'building', 'dressing'].includes(p.name) && !/doubleDecker|bus/i.test(m.name) && !(m.parent && /bus/i.test(m.parent.name)); });
    const own = (await imp('sim/site')).plotOf(st).slab, mx = (x0, z0) => Math.hypot(x0 - (own.x0 + own.x1) / 2, z0 - (own.z0 + own.z1) / 2), groups = new Map(), shared = new Map();
    for (const m of list) {
      let top = m; while (top.parent) top = top.parent; if (place !== 'arch' && top.name !== 'neighbourhood' && (masks.get(m) !== 0xffff || /web|awning/i.test(m.material.name))) continue; const mat = await material(pack, m.material), mask = masks.get(m), inst = m.thinInstanceCount || 0, wm = m.computeWorldMatrix(true);
      let chain = ''; for (let p = m; p; p = p.parent) chain = p.name + '/' + chain; const car = /car/.test(chain) && m.sourceMesh;
      if (car || (m.sourceMesh && /tree/.test(chain))) { const src = m.sourceMesh, t = [...wm.m]; if (mx(t[12], t[14]) > (car ? 34 : 60)) continue; const paint = car && m.instancedBuffers?.color, as = paint ? src.name + [paint.r, paint.g, paint.b].map((v) => v.toFixed(3)) : src; let id = shared.get(as); if (id === undefined) shared.set(as, (id = pack.mesh(src.name, mat, { ...shape(src, null, m.material), ...(paint && painted(src, paint)), ...(leafy(src)?.near && { i: leafy(src).few, i2: leafy(src).mid, i3: leafy(src).near }) }))); places.push({ mesh: id, at: t, car: car ? m.parent?.uniqueId : undefined, mask }); continue; }
      const key = mat + '|' + mask; if (!groups.has(key)) groups.set(key, { mat, mask, l: [] });
      if (inst) { const T = m.thinInstanceGetWorldMatrices(); let n = 0; const g = groups.get(key); for (const t of T.slice(0, inst)) { const w = t.multiply(wm); if (mx(w.m[12], w.m[14]) > 34) continue; g.l.push(shape(m, w, m.material)); n++; } } else groups.get(key).l.push(shape(m, wm, m.material));
    }
    const fixed = []; for (const g of groups.values()) if (g.l.length) fixed.push({ mesh: pack.mesh(place, g.mat, join(g.l)), mask: g.mask });
    // scanned surfaces for the walls and the ground (tools: blender/town.py)
    for (const [m, t, c] of [['townBrick', 't_red', [0.98, 1.1, 1.2]], ['asphalt', 't_tarmac', [0.8, 0.82, 0.86]], ['flags', 't_paving', [1.12, 1.13, 1.13]]]) if (pack.materials[m]) Object.assign(pack.materials[m], { tex: t, nrm: t + '_n', rgh: t + '_r', color: c, bump: 1 });
    for (const m of ['kerb', 'stone']) if (pack.materials[m]) Object.assign(pack.materials[m], { tex: 't_ashlar', nrm: 't_ashlar_n', bump: 0.8 });
    out[place] = pack.done({ fixed, places, ...(await street(st)), height: V.building.height, sun: (() => { const s = V.rig.sun; return s ? { dir: [s.direction.x, s.direction.y, -s.direction.z], power: s.intensity } : null; })() });
  }

  // ---------------------------------------------------------------- the rules: names, prices, sizes
  if (wanted.includes('content')) {
    const GR = await imp('content/growth'), C = await imp('sim/create'), L = await imp('sim/layout'), F = await imp('climbing/wallFrame'), T = await imp('content/town'), ACT = await imp('content/acts'), SO = await imp('content/songs'), hex6 = (n) => '#' + n.toString(16).padStart(6, '0'), { st } = C.newGame('arch', { seed: 7 }), clean = (o) => JSON.parse(JSON.stringify(o));
    const site = (id) => { const { st } = C.newGame(id, { seed: 7 }), s = G.SCENARIO_BY_ID[id], has = new Set(objs.map((o) => o.id)); return {
      id, sub: s.subtitle, grade: s.grade, unlocks: s.unlocks, roof: s.roof ?? [], side: !!s.side || !!s.sandbox, free: !!s.sandbox, arch: { money: s.money, rep: s.rep, members: s.members, difficulty: s.difficulty, objectives: s.objectives.map((o) => o.kind === 'contracts_tag' ? { ...o, label: 'Help 3 local groups: schools, clubs and beginners', kind: 'groups' } : o), catchment: s.catchment, demand: s.marketDemand, abilityMix: s.abilityMix, name: s.name, desc: s.desc, height: st.lot.height ?? 16, rent: st.lot.rentPerM2 },
      lot: { w: st.lot.w, h: st.lot.h, plot: st.lot.plotSize, owned: st.lot.owned, entrance: st.lot.entrance }, partitions: st.partitions, team: st.staff.map((p) => ({ role: p.role, skill: +p.skill.toFixed(2) })),
      startWalls: st.walls.map(({ type, x, z, rot, width, color }) => ({ type, x, z, rot, width, color })), startObjects: st.objects.filter((o) => has.has(o.type)).map(({ type, x, z, rot }) => ({ type, x, z, rot })), landCost: s.lot.plotCost }; };
    // ready-made rooms, with a floor in place of each kind of zone
    const BP = await imp('content/blueprints'), lays = { retail: 'oak', social: 'oak', training: 'rubber', physio: 'oak', toilets: 'tile', changing: 'tile', staff: 'check', kids: 'rubber', spa: 'slate', cafe: 'terrazzo', office: 'carpet' }, known = new Set(objs.map((o) => o.id));
    const rooms = BP.BLUEPRINTS.filter((b) => b.objs.every((o) => known.has(o.t)) && b.walls.every((w) => WALLS[w.t]?.includes(w.w))).map((b) => ({ id: b.id, name: b.name, desc: b.desc, w: b.w, d: b.d, objs: b.objs.map(({ t, x, z, r }) => ({ t, x, z, r })), walls: b.walls.map(({ t, x, z, r, w, c }) => ({ t, x, z, r, w, c })), floors: b.zones.filter((z) => lays[z.z]).map(({ z, ...q }) => ({ k: lays[z], ...q })), parts: b.parts ?? [] }));
    // two walls can't share the same bit of floor
    for (const r of rooms) { if (r.id === 'bp_corner') { r.w = 11; r.walls[0].x = 5; } }
    console.log('rooms left out: ' + BP.BLUEPRINTS.filter((b) => !rooms.some((r) => r.id === b.id)).map((b) => b.id + ' ' + [...b.objs.filter((o) => !known.has(o.t)).map((o) => o.t), ...b.walls.filter((w) => !WALLS[w.t]?.includes(w.w)).map((w) => w.t + w.w)].join('/')).join(', '));
    out.content = clean({
      objects: objs.map(({ sells, ...d }) => ({ ...d, sells: sells && { item: sells.item.id ?? sells.item.name ?? 'thing', name: sells.item.name, price: sells.item.price, slots: sells.slots } })),
      walls: W.WALL_TYPES.filter((d) => WALLS[d.id]).map((d) => ({ ...d, widths: WALLS[d.id], foot: WALLS[d.id].map((w) => F.wallFootprint(d.id, w).d) })),
      roles: G.ROLES, grades: GR.GYM_GRADES, women: G.FIRST_NAMES_F, men: G.FIRST_NAMES_M, surnames: G.LAST_NAMES, traits: G.STAFF_TRAITS,
      ...site('arch'), gyms: ['arch', ...LATER].map(site), courses: GR.COURSES, improvements: GR.IMPROVEMENTS, prizes: T.PRIZES.map(({ id, cost, object }) => ({ id, cost, object })), nights: G.EVENT_TYPES.map(({ duration, format, ...d }) => ({ ...d, format: format ?? 'party' })), guests: Object.values(G.GUESTS), acts: ACT.POP_ACTS.map(({ players, color, ...a }) => ({ ...a, color: hex6(color), players: players.map(({ axe, ...q }) => ({ ...q, axe: axe && ACT.AXES.findIndex((x) => ACT.axeKey(x) === ACT.axeKey(axe)) })), set: SO.SONGS[a.id] })), rooms, prices: st.prices, palettes: W.WALL_PALETTES, holdColors: W.HOLD_COLORS, start: C.STEPS,
    });
    void L;
  }
  out.pictures = pictures; return out;
};
(async () => {
  const LATER = ['local', 'hackney', 'urban', 'mega', 'comp', 'community', 'sandbox', 'sandbox_empty'], NAMES = { local: 'Local Wall', hackney: 'Hackney', urban: 'Old Church', mega: 'Mega Gym', comp: 'Competition', community: 'Community', sandbox: 'Full Sandbox', sandbox_empty: 'Empty Sandbox' }, b = await chromium.launch({ args: ['--disable-dev-shm-usage'] }), p = await b.newPage({ viewport: { width: 320, height: 240 } }), all = ['content', 'people', 'stars', 'swim', 'clips', 'props', 'walls', 'arch', ...LATER].filter(want);
  p.on('pageerror', (e) => console.log('page:', e.message.slice(0, 200)));
  await p.addInitScript(() => { window.__fine = 2; }); await p.addInitScript(() => localStorage.setItem('crux.settings', JSON.stringify({ look: '3d', quality: 'low', picked: true })));
  await p.goto((process.env.GYM_SITE || 'http://localhost:5173') + '/?unlock'); const alone = all.every((x) => x === 'people' || x === 'stars' || x === 'swim'); // people are built without a gym round them
  if (alone) await p.locator('.scard h3').first().waitFor(); else { await p.locator('.scard h3', { hasText: NAMES[LATER.find((x) => all.includes(x))] ?? 'Railway' }).first().click(); await p.click('text=Open the doors'); }
  if (!alone) await p.waitForFunction(() => window.__sim && window.__view && !document.querySelector('.loading'), null, { timeout: 100000 });
  if (process.env.GYM_FOLIAGE) await p.evaluate((t) => { window.__leaves = JSON.parse(t); }, fs.readFileSync(process.env.GYM_FOLIAGE, 'utf8'));
  const r = await p.evaluate(`(${inPage.toString().replace('WANT', JSON.stringify(all))})()`); await b.close(); fs.mkdirSync(path.join(OUT, 'pics'), { recursive: true });
  for (const k of ['people', 'stars', 'swim', 'clips', 'props', 'walls', 'arch', ...LATER]) if (r[k]) {
    const head = Buffer.from(JSON.stringify(r[k].head)), pad = Buffer.alloc((4 - (head.length % 4)) % 4, 32), size = Buffer.alloc(4); size.writeUInt32LE(head.length + pad.length); const raw = Buffer.concat([size, head, pad, Buffer.from(r[k].blob, 'base64')]), z = zlib.deflateRawSync(raw, { level: 9 });
    fs.writeFileSync(path.join(OUT, k + '.gym'), z); console.log(k, r[k].head.meshes.length, 'meshes', (raw.length / 1e6).toFixed(1) + ' MB ->', (z.length / 1e6).toFixed(1) + ' MB;', r[k].head.meshes.reduce((s, m) => s + m.k / 3, 0), 'triangles');
  }
  // lighter bodies whose seams stay joined
  { const folk = ['people', 'stars', 'swim'].filter((k) => r[k]); if (folk.length) require('child_process').execFileSync('node', [path.join(__dirname, 'fewer.mjs'), ...folk], { stdio: 'inherit', env: { ...process.env, GYM_DATA: OUT, GYM_OUT: OUT } }); }
  if (r.content) fs.writeFileSync(path.join(OUT, 'content.json'), JSON.stringify(r.content, null, 1));
  for (const [n, u] of Object.entries(r.pictures)) fs.writeFileSync(path.join(OUT, 'pics', n + '.webp'), Buffer.from(u.split(',')[1], 'base64'));
  for (const k of ['log', 'miss', 'gear']) if (r[k]) console.log(k + ':', r[k]);
  console.log(Object.keys(r.pictures).join(' '));
})().catch((e) => { console.log(e.message.slice(0, 1500)); process.exit(1); });
