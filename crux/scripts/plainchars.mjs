// Turn public/chars/*/model.json (glTF with its geometry as embedded binary) into plain readable numbers.
// The page host reviews every file before a game can be shared publicly, and can't review embedded binary.
// One line per list of numbers; src/character/plain.ts puts them back together. npx node scripts/plainchars.mjs
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve('public/chars'), N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
// how finely each kind of number is kept: a hundredth of a millimetre for positions, or better
const STEP = { POSITION: 1e5, NORMAL: 1e4, TANGENT: 1e4, TEXCOORD_0: 1e5, WEIGHTS_0: 1e4 };
for (const id of fs.readdirSync(root)) {
  const f = path.join(root, id, 'model.json'); if (!fs.existsSync(f)) continue; const g = JSON.parse(fs.readFileSync(f, 'utf8')); if (g.lists) continue;
  const bin = Buffer.from(g.buffers[0].uri.split(',')[1], 'base64'), kind = new Map(), used = new Set();
  for (const m of g.meshes) for (const p of m.primitives) { delete p.attributes.COLOR_0; delete p.attributes.TEXCOORD_1; for (const [k, v] of Object.entries(p.attributes)) { kind.set(v, k); used.add(v); } used.add(p.indices); if (p.targets) throw new Error('targets'); }
  for (const s of g.skins ?? []) used.add(s.inverseBindMatrices); if (g.animations?.length) throw new Error('animations');
  const keep = [...used].sort((a, b) => a - b), to = new Map(keep.map((v, i) => [v, i])), lists = [];
  const accessors = keep.map((i) => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], n = a.count * N[a.type], at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), step = STEP[kind.get(i)], out = [];
    for (let k = 0; k < n; k++) { const x = a.componentType === 5126 ? bin.readFloatLE(at + k * 4) : a.componentType === 5123 ? bin.readUInt16LE(at + k * 2) : bin.readUInt32LE(at + k * 4); out.push(a.componentType !== 5126 ? x : step ? Math.round(x * step) / step + 0 : +x.toPrecision(8)); }
    lists.push(out); const { bufferView, byteOffset, ...rest } = a; return rest;
  });
  for (const m of g.meshes) for (const p of m.primitives) { for (const k in p.attributes) p.attributes[k] = to.get(p.attributes[k]); p.indices = to.get(p.indices); } for (const s of g.skins ?? []) s.inverseBindMatrices = to.get(s.inverseBindMatrices);
  delete g.buffers; delete g.bufferViews; g.accessors = accessors;
  // the real pictures are the .webp files beside this one, put on by avatars.ts
  delete g.images; delete g.textures; delete g.samplers; for (const m of g.materials) { for (const k of Object.keys(m)) if (/Texture$/.test(k)) delete m[k]; for (const q of [m.pbrMetallicRoughness, ...Object.values(m.extensions ?? {})]) for (const k of Object.keys(q ?? {})) if (/Texture$/.test(k)) delete q[k]; }
  fs.writeFileSync(f, JSON.stringify(g).slice(0, -1) + ',\n"lists":[\n' + lists.map((l) => JSON.stringify(l)).join(',\n') + '\n]}\n');
}
