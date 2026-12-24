// The rule: every feature works in both looks. This fails when something is only in one of them.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { NullEngine, Scene } from '@babylonjs/core';
import { gear } from '../src/character/gear';
import { AXES, axeKey } from '../src/content/acts';
import { BLUEPRINTS } from '../src/content/blueprints';
import { OBJECTS } from '../src/content/objects';
import { SCENARIOS } from '../src/content/progression';
import { WALL_TYPES } from '../src/content/walls';
import { ATLAS } from '../src/ui/fresh/atlas';
import { drawn } from '../src/retro/people';
import SPRITES from '../src/retro/sprites.json';
import { ICONS } from './pixelicons.mjs';

/** Every file that draws something in 3D, and where the pixel look does the same job. A new file has to be added here. */
const TWIN: Record<string, string> = {
  'world/building.ts': 'room.ts', 'world/cars.ts': 'view.ts', 'world/clutter.ts': 'room.ts', 'world/dressing.ts': 'room.ts', 'world/dropZones.ts': 'moving.ts', 'world/eventDressing.ts': 'show.ts', 'world/extraProps.ts': 'moving.ts', 'world/featureWalls.ts': 'moving.ts', 'world/foliage.ts': 'room.ts', 'world/fx.ts': 'bits.ts', 'world/heatmap.ts': 'sky.ts', 'world/holdMeshes.ts': 'room.ts', 'world/leak.ts': 'sky.ts', 'world/logos.ts': 'room.ts', 'world/occasions.ts': 'pets.ts', 'world/padding.ts': 'room.ts', 'world/penguin.ts': 'pets.ts', 'world/props.ts': 'pics.ts', 'world/ropes.ts': 'lines.ts', 'world/shell.ts': 'room.ts', 'world/street.ts': 'room.ts', 'world/tiltBoard.ts': 'room.ts', 'world/toys.ts': 'pets.ts', 'world/wallRenderer.ts': 'room.ts', 'world/wallTops.ts': 'room.ts', 'world/warehouse.ts': 'room.ts', 'world/weather.ts': 'sky.ts',
  'character/characterView.ts': 'people.ts', 'game/view.ts': 'view.ts', 'game/studio.ts': 'bust.ts', 'world/rexView.ts': 'rex.ts', 'world/troubleView.ts': 'trouble.ts', 'world/rexMouth.ts': 'rex.ts',
  // used by both, or only about how 3D is lit and stored
  'world/ropePhysics.ts': '', 'world/troubleScene.ts': '', 'world/models.ts': '', 'world/fuse.ts': '', 'world/thin.ts': '', 'world/lightScene.ts': '', 'world/sunbeams.ts': '', 'world/timber.ts': '', 'game/looks.ts': '', 'game/dev.ts': '', 'character/rexRig.ts': '', 'character/rexScene.ts': '', 'character/rexShape.ts': '', 'character/rexPoses.ts': '',
  ...Object.fromEntries(['appearance', 'avatars', 'climbPose', 'faces', 'figure', 'funPoses', 'gear', 'handwork', 'humanMesh', 'kitColours', 'motion', 'mover', 'plain', 'poses', 'rig', 'rituals', 'skeletonDef', 'stagePoses', 'starParts', 'training'].map((f) => [`character/${f}.ts`, ''])),
};
const bad: string[] = [], S = SPRITES as Record<string, unknown[]>;
for (const d of ['world', 'character', 'game']) for (const f of readdirSync(`src/${d}`)) { const k = `${d}/${f}`, t = TWIN[k]; if (t === undefined) bad.push(`src/${k} draws in 3D only: do the same in src/retro, then list it in scripts/looks.ts`); else if (t && !existsSync(`src/retro/${t}`)) bad.push(`src/retro/${t} (twin of ${k}) has gone`); }
for (const o of OBJECTS) { if (S[o.id]?.length !== 4) bad.push(`object ${o.id} has no pixel pictures: node scripts/sprites.mjs`); if (!ATLAS.objects.ids.includes(o.id)) bad.push(`object ${o.id} has no picture on the build shelf`); }
for (const w of WALL_TYPES) if (!ATLAS.walls.ids.includes(w.id)) bad.push(`wall ${w.id} has no picture on the build shelf`);
for (const b of BLUEPRINTS) if (!ATLAS.rooms.ids.includes(b.id)) bad.push(`room ${b.id} has no picture on the build shelf`);
for (const i of ATLAS.icons.ids) if (!(i in ICONS)) bad.push(`icon ${i} has no pixel version in scripts/pixelicons.mjs`);
const none = new Proxy({}, { get: (t: any, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: (t: any, k, v) => ((t[k] = v), true) }); (globalThis as any).OffscreenCanvas ??= class { constructor(public width: number, public height: number) {} getContext() { return none; } };
for (const k of [...Object.keys(gear(new Scene(new NullEngine()))), ...AXES.map(axeKey)]) if (!drawn(k) && k !== 'backpack' && !k.includes('far')) bad.push(`people can hold "${k}" but the pixel look can't draw it: node scripts/sprites.mjs`);
/** a sheet's size and whether each cell has anything in it */
const sheet = (f: string, cols: number, rows: number, ids: string[]) => {
  if (!existsSync(f)) return bad.push(`${f} is missing: npm run dev, then node scripts/pixelpics.mjs`); const b = readFileSync(f), W = b.readUInt32BE(16), H = b.readUInt32BE(20), ch = b[25] === 6 ? 4 : 3, parts: Buffer[] = []; for (let i = 8; i < b.length;) { const n = b.readUInt32BE(i); if (b.toString('latin1', i + 4, i + 8) === 'IDAT') parts.push(b.subarray(i + 8, i + 8 + n)); i += n + 12; }
  if (W % cols || H % rows) return bad.push(`${f} is the wrong shape for the list in atlas.ts`); const raw = inflateSync(Buffer.concat(parts)), px = new Uint8Array(W * H * ch), line = W * ch;
  for (let y = 0; y < H; y++) { const t = raw[y * (line + 1)]; for (let x = 0; x < line; x++) { const a = x >= ch ? px[y * line + x - ch] : 0, u = y ? px[(y - 1) * line + x] : 0, c = y && x >= ch ? px[(y - 1) * line + x - ch] : 0, p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c); px[y * line + x] = raw[y * (line + 1) + 1 + x] + (t === 1 ? a : t === 2 ? u : t === 3 ? (a + u) >> 1 : t === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? u : c) : 0); } }
  const w = W / cols, h = H / rows; ids.forEach((id, n) => { const X = (n % cols) * w, Y = Math.floor(n / cols) * h; let k = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (ch === 3 || px[(Y + y) * line + (X + x) * ch + 3]) k++; if (k < w * h * 0.05) bad.push(`${f}: ${id} is blank`); });
};
for (const [k, a] of Object.entries(ATLAS)) sheet(`public/ui/px-${k}.png`, a.cols, a.rows, a.ids);
for (const s of [...SCENARIOS.map((q) => q.id), 'hero']) for (const f of [`public/menu/${s}.webp`, `public/menu/px-${s}.png`]) if (!existsSync(f)) bad.push(`${f} is missing`);
console.log(bad.length ? 'ONLY IN ONE LOOK:\n  ' + bad.join('\n  ') : `Both looks have everything: ${OBJECTS.length} objects, ${WALL_TYPES.length} walls, ${BLUEPRINTS.length} rooms, ${ATLAS.icons.ids.length} icons, ${SCENARIOS.length} gyms.`);
export const ok = !bad.length;
