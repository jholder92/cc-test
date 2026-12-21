// Convert public/chars/*/model.glb to self-contained glTF JSON (model.json):
// the artifact host can serve .json but not .glb.
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve('public/chars');
for (const id of fs.readdirSync(root)) {
  const f = path.join(root, id, 'model.glb');
  if (!fs.existsSync(f)) continue;
  const b = fs.readFileSync(f);
  let off = 12, json = null, bin = null;
  while (off < b.length) {
    const len = b.readUInt32LE(off), type = b.readUInt32LE(off + 4);
    const chunk = b.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(chunk.toString('utf8').replace(/\0+$/, '').trimEnd());
    else if (type === 0x004e4942) bin = chunk;
    off += 8 + len;
  }
  json.buffers[0].uri = 'data:application/octet-stream;base64,' + bin.toString('base64');
  fs.writeFileSync(path.join(root, id, 'model.json'), JSON.stringify(json));
  fs.unlinkSync(f);
}
console.log('done');
