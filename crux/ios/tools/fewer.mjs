// The lighter bodies, for anybody who isn't right up close. Made again from the full ones already in the pack.
//   node ios/tools/fewer.mjs people stars swim
// Skin and cloth meet along a shared line of points, and that line has to be thinned the same way on both sides, or
// holes open at armholes and necklines. Arms are lifted first, so that nobody's armpit gets joined to their ribs.
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier as Thin } from 'meshoptimizer/simplifier';
await Thin.ready;
const here = path.dirname(fileURLToPath(import.meta.url)), DATA = process.env.GYM_DATA || path.join(here, '../Data'), OUT = process.env.GYM_OUT || DATA, MOST = +(process.env.MOST || 11000);
const PARTS = ['p', 'm', 'i', 'c', 'uv', 't', 'bi', 'bw', 'i2', 'i3', 'i4'];
for (const part of process.argv.slice(2)) {
  const raw = zlib.inflateRawSync(fs.readFileSync(path.join(DATA, part + '.gym'))), n0 = raw.readUInt32LE(0), head = JSON.parse(raw.subarray(4, 4 + n0)), body = raw.subarray(4 + n0);
  const starts = [...new Set(head.meshes.flatMap((m) => PARTS.filter((k) => m[k] != null).map((k) => m[k])))].sort((a, b) => a - b), size = new Map(starts.map((s, i) => [s, (starts[i + 1] ?? body.length) - s]));
  const chunks = []; let at = 0; const put = (b) => { const s = at; chunks.push(b); at += b.length; if (at % 4) { chunks.push(Buffer.alloc(4 - at % 4)); at += 4 - at % 4; } return s; };
  const all = head.meshes.map((m) => {
    const n = m.n, view = (T, s, k) => new T(body.buffer.slice(body.byteOffset + s, body.byteOffset + s + k * T.BYTES_PER_ELEMENT)), q = view(Uint16Array, m.p, n * 3), who = head.people.find((h) => head.meshes[h.mesh] === m), made = {};
    if (m.i3 == null || !who) return made;
    const nor = view(Int8Array, m.m, n * 3), col = view(Uint8Array, m.c, n * 4), bi = view(Uint8Array, m.bi, n * 4), bw = view(Uint8Array, m.bw, n * 4), P = new Float32Array(n * 3), J = who.joints, up = who.extra.map((e) => e.parent), shoulder = (b) => { while (b >= 20) b = up[b - 20]; return b >= 7 && b <= 9 ? 7 : b >= 11 && b <= 13 ? 11 : 0; }, side = Array.from({ length: 64 }, (_, b) => b < 20 + up.length ? shoulder(b) : 0);
    const LIFT = 1.15, neck = J[4][1] + 0.02, face = 1.7;
    for (let i = 0; i < n; i++) {
      const p = [0, 1, 2].map((k) => m.lo[k] + q[3 * i + k] / 65535 * (m.hi[k] - m.lo[k])), o = [0, 0, 0]; let t = 0;
      for (let k = 0; k < 4; k++) { const w = bw[4 * i + k]; if (!w) continue; t += w; let [x, y] = p; const s = side[bi[4 * i + k]]; if (s) { const [a, b] = J[s], r = a < 0 ? -LIFT : LIFT, c = Math.cos(r), d = Math.sin(r); [x, y] = [a + (x - a) * c - (y - b) * d, b + (x - a) * d + (y - b) * c]; } o[0] += x * w; o[1] += y * w; o[2] += p[2] * w; }
      // heads count for more, so faces keep their shape
      const h = Math.max(0, Math.min(1, (p[1] - neck) / 0.1)), g = 1 + (face - 1) * h * h * (3 - 2 * h);
      P[3 * i] = o[0] / t * g; P[3 * i + 1] = neck + (o[1] / t - neck) * g; P[3 * i + 2] = (o[2] / t - J[5][2]) * g;
    }
    // what a point looks like: which way it faces and its colour
    const A = new Float32Array(n * 6); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { A[6 * i + k] = nor[3 * i + k] / 127; A[6 * i + 3 + k] = col[4 * i + k] / 255; }
    for (const [to, from] of [['i', 'i3'], ['i2', 'i4']]) {
      if (m[from] == null || m[to] == null) continue; const T = m.wide ? Uint32Array : Uint16Array, full = Uint32Array.from(view(T, m[from], m['k' + from[1]])), want = Math.min(full.length, part === 'stars' ? Math.max(66000, Math.min(120000, m[to === 'i' ? 'k' : 'k2'])) : 3 * MOST); // performers keep their sequins and fringes
      const [less] = Thin.simplifyWithAttributes(full, P, 3, A, 6, [0.25, 0.25, 0.25, 1.2, 1.2, 1.2], null, want, 1, part === 'stars' ? ['RegularizeLight'] : ['RegularizeLight', 'Prune']); made[to] = T.from(less);
    }
    console.log(part, m.name, Object.entries(made).map(([k, v]) => `${k} ${(m[k === 'i' ? 'k' : 'k2'] / 3) | 0}->${v.length / 3}`).join(' ')); return made;
  });
  const done = new Map(); head.meshes.forEach((m, j) => { for (const k of PARTS) { if (m[k] == null) continue; const nu = all[j][k]; if (nu) { m[k] = put(Buffer.from(nu.buffer, nu.byteOffset, nu.byteLength)); m[k === 'i' ? 'k' : 'k2'] = nu.length; continue; } const s = m[k]; if (!done.has(s)) done.set(s, put(body.subarray(s, s + size.get(s)))); m[k] = done.get(s); } });
  let j = Buffer.from(JSON.stringify(head)); if (j.length % 4) j = Buffer.concat([j, Buffer.alloc(4 - j.length % 4, 32)]); const len = Buffer.alloc(4); len.writeUInt32LE(j.length);
  const out = zlib.deflateRawSync(Buffer.concat([len, j, ...chunks]), { level: 9 }); fs.writeFileSync(path.join(OUT, part + '.gym'), out); console.log(part, 'saved', (out.length / 1e6).toFixed(1) + ' MB');
}
