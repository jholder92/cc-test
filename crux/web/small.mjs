// The phone's own model files: the same shapes with far fewer points, so they arrive sooner and take a fraction of the memory.
//   node small.mjs <folder> [name ...] writes <folder>/<name>.gym for every pack, or just these. js/host.ts asks for them on touch screens.
// Each pack already holds lighter copies of anything detailed. Here the light copy becomes the near one, a lighter one still is made for across the room, and points nobody uses are left out.
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier as Thin } from 'meshoptimizer/simplifier'; import { pack } from './pack.mjs'; await Thin.ready;
const here = path.dirname(fileURLToPath(import.meta.url)), D = here + '/../ios/Data/', OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true });
/** What's kept for each point: how many of what. */
const EACH = { p: [Uint16Array, 3], m: [Int8Array, 3], c: [Uint8Array, 4], uv: [Float32Array, 2], t: [Uint16Array, 6], bi: [Uint8Array, 4], bw: [Uint8Array, 4] }, LISTS = [['i', 'k'], ['i2', 'k2'], ['i3', 'k3'], ['i4', 'k4']];
/** These are tiny, or are read in their own way. */
const whole = new Set(['moulds', 'clips']);
const names = process.argv.length > 3 ? process.argv.slice(3) : fs.readdirSync(D).filter(f => /\.gym$/.test(f) && !/_try\./.test(f)).map(f => f.slice(0, -4));
for (const name of names) {
  const file = fs.readFileSync(D + name + '.gym'); if (whole.has(name)) { fs.writeFileSync(`${OUT}/${name}.gym`, pack(file).packed); continue; }
  const raw = zlib.inflateRawSync(file), h = raw.readUInt32LE(0), head = JSON.parse(raw.toString('utf8', 4, 4 + h)), body = raw.subarray(4 + h), chunks = []; let at = 0, was = 0, now = 0;
  const put = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), s = at; chunks.push(b); at += b.length; if (at % 4) { chunks.push(Buffer.alloc(4 - at % 4)); at += 4 - at % 4; } return s; }, view = (T, s, k) => new T(body.buffer.slice(body.byteOffset + s, body.byteOffset + s + k * T.BYTES_PER_ELEMENT));
  if (head.clips?.length) throw new Error(name + ' has movement in it');
  for (const m of head.meshes) {
    const n = m.n, data = {}; for (const [k, [T, c]] of Object.entries(EACH)) if (m[k] != null) data[k] = view(T, m[k], n * c); const lists = {}; for (const [i, k] of LISTS) if (m[i] != null && m[k]) lists[i] = Uint32Array.from(view(m.wide ? Uint32Array : Uint16Array, m[i], m[k])); was += n;
    const P = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) P[i] = m.lo[i % 3] + data.p[i] / 65535 * (m.hi[i % 3] - m.lo[i % 3]);
    const who = head.people?.find(q => head.meshes[q.mesh] === m), leaf = !who && (head.materials[m.mat]?.leaf || /leaf|leaves|ivy|fern|grass/.test(m.mat)), size = Math.max(...m.hi.map((v, i) => v - m.lo[i]), 0.01);
    // what a point looks like counts too: which way it faces, its colour and its place on the picture
    const W = 6 + (data.uv ? 2 : 0), A = new Float32Array(n * W), weight = [who ? 0.25 : 0.12, who ? 0.25 : 0.12, who ? 0.25 : 0.12, who ? 1.2 : 0.2, who ? 1.2 : 0.2, who ? 1.2 : 0.2, ...(data.uv ? [0.25, 0.25] : [])]; for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { A[W * i + k] = data.m[3 * i + k] / 127; A[W * i + 3 + k] = data.c ? data.c[4 * i + k] / 255 : 1; } if (data.uv) { A[W * i + 6] = data.uv[2 * i]; A[W * i + 7] = data.uv[2 * i + 1]; } }
    const Q = who ? lifted(P, n, data, who) : P, thin = (l, want, error, flags = []) => l.length <= Math.max(12, want) ? l : Thin.simplifyWithAttributes(l, Q, 3, A, W, weight, null, Math.max(12, Math.floor(want / 3) * 3), error, flags)[0]; let out = {};
    if (who) { out.i3 = lists.i; if (lists.i2) out.i4 = lists.i2; const far = name === 'stars' ? 15000 : 9000; out.i = thin(lists.i, far, 1, ['RegularizeLight', 'Prune']); if (lists.i2) out.i2 = thin(lists.i2, far, 1, ['RegularizeLight', 'Prune']); }
    else if (leaf) { const near = lists.i2 ?? lists.i3 ?? lists.i, k = near.length > 200000 ? 0.3 : near.length > 60000 ? 0.45 : near.length > 9000 ? 0.7 : 1; out.i = k < 1 ? fewer(near, P, n, k) : near; if (lists.i !== near && lists.i) { out.i3 = out.i; out.i = lists.i.length > out.i3.length * 0.6 ? fewer(lists.i, null, n, 0.5) : lists.i; } }
    else if (lists.i3) { const near = thin(lists.i3, Math.max(lists.i.length, lists.i3.length * 0.3), 0.004 * Math.min(1, 1 / size)); if (near.length > lists.i.length * 1.25) { out.i3 = near; out.i = thin(lists.i, lists.i3.length * 0.06, 0.02); } else out.i = lists.i; }
    else out.i = lists.i.length > 300 ? thin(lists.i, lists.i.length * 0.2, 0.012 / Math.max(1, size), ['LockBorder']) : lists.i;
    // only the points that are left
    const to = new Int32Array(n).fill(-1), used = []; for (const l of Object.values(out)) for (const v of l) if (to[v] < 0) { to[v] = used.length; used.push(v); }
    m.n = used.length; now += m.n; for (const [k, [T, c]] of Object.entries(EACH)) if (data[k]) { if (k === 'uv') for (let i = 0; i < n * 2; i++) data.uv[i] = Math.round(data.uv[i] * 8192) / 8192; const a = new T(used.length * c); used.forEach((v, i) => { for (let j = 0; j < c; j++) a[i * c + j] = data[k][v * c + j]; }); m[k] = put(a); }
    for (const [i, k] of LISTS) { delete m[i]; delete m[k]; } const T = used.length > 65535 ? Uint32Array : Uint16Array; if (T === Uint32Array) m.wide = true; else delete m.wide; for (const [i, k] of LISTS) if (out[i]) { m[i] = put(T.from(out[i], v => to[v])); m[k] = out[i].length; }
  }
  let j = Buffer.from(JSON.stringify(head)); if (j.length % 4) j = Buffer.concat([j, Buffer.alloc(4 - j.length % 4, 32)]); const len = Buffer.alloc(4); len.writeUInt32LE(j.length); const all = Buffer.concat([len, j, ...chunks]), packed = pack(zlib.deflateRawSync(all, { level: 1 })).packed;
  fs.writeFileSync(`${OUT}/${name}.gym`, packed); console.log(name.padEnd(16), `${was} -> ${now} points, ${(raw.length / 1e6).toFixed(1)} -> ${(all.length / 1e6).toFixed(1)} MB open, ${(packed.length / 1e6).toFixed(2)} MB to fetch`);
}
/** Arms out to the sides, so that nobody's armpit gets joined to their ribs, and heads a little bigger, so that faces keep their shape (ios/tools/fewer.mjs). */
function lifted(P, n, d, who) {
  const o = new Float32Array(n * 3), J = who.joints, up = who.extra.map(e => e.parent), arm = b => { while (b >= 20) b = up[b - 20]; return b >= 7 && b <= 9 ? 7 : b >= 11 && b <= 13 ? 11 : 0; }, neck = J[4][1] + 0.02;
  for (let i = 0; i < n; i++) { let x0 = 0, y0 = 0, t = 0; for (let k = 0; k < 4; k++) { const w = d.bw[4 * i + k]; if (!w) continue; t += w; let x = P[3 * i], y = P[3 * i + 1]; const s = arm(d.bi[4 * i + k]); if (s) { const [a, b] = J[s], r = a < 0 ? -1.15 : 1.15, c = Math.cos(r), e = Math.sin(r); [x, y] = [a + (x - a) * c - (y - b) * e, b + (x - a) * e + (y - b) * c]; } x0 += x * w; y0 += y * w; }
    const h = Math.max(0, Math.min(1, (P[3 * i + 1] - neck) / 0.1)), g = 1 + 0.7 * h * h * (3 - 2 * h); o[3 * i] = x0 / (t || 1) * g; o[3 * i + 1] = neck + (y0 / (t || 1) - neck) * g; o[3 * i + 2] = (P[3 * i + 2] - J[5][2]) * g; } return o;
}
/** Some of the leaves, a little bigger, instead of all of them. */
function fewer(l, P, n, keep) {
  const up = new Int32Array(n).map((_, i) => i), root = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }; for (let k = 0; k < l.length; k += 3) { const a = root(l[k]); up[root(l[k + 1])] = a; up[root(l[k + 2])] = a; }
  const odd = i => { let x = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ x >>> 16) >>> 0) / 4294967296; }, out = []; for (let k = 0; k < l.length; k += 3) if (odd(root(l[k])) < keep) out.push(l[k], l[k + 1], l[k + 2]);
  return Uint32Array.from(out);
}
