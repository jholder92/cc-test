# Climbing Gym Tycoon

A climbing gym management game: Babylon.js, React, TypeScript, Vite. The simulation (`src/sim`) knows nothing about drawing.

## Every feature goes in both looks

The game has two looks, and players can switch at any time in Settings: **3D** (the default) and **pixel art**. Anything new that can be seen has to be made in both. It isn't finished until `npm run looks` passes and it has been looked at in each.

| What | Shared by both | 3D | Pixel art |
| --- | --- | --- | --- |
| How people move, stand, climb and hold things | `src/character/mover.ts` | `characterView.ts` | `src/retro/people.ts` |
| Heads, hair, hats, glasses and portraits | `src/character/appearance.ts` | the modelled heads, `game/studio.ts` | `src/retro/head.ts` (drawn by hand, one character per pixel, for five directions), `bust.ts`; a new hairstyle or hat needs all five drawings. `node scripts/facing.mjs` checks that nobody's head is on back to front |
| Ropes: sag, sway, clips, drops | `src/world/ropePhysics.ts` | `world/ropes.ts` | `retro/lines.ts` |
| Where the outer walls, windows, street, houses and shops are | `src/sim/site.ts` (numbers only) | `world/building.ts`, `street.ts` | `retro/shell.ts` (the building), `retro/town.ts` (street, garden, snow, puddles, parked cars) |
| Climbing walls, holds, mats, frames, freezer room, pools | `src/climbing` (`wallGeometry.ts`, `wallExtras.ts`) | `wallRenderer.ts`, `featureWalls.ts` … | `retro/walls.ts`, painted from the same measurements. Look at every new wall from the front **and** from behind |
| Floors, room partitions, furniture in place | `sim/layout.ts` | `world/building.ts` | `retro/room.ts` (puts the picture together), `retro/paint.ts` (the brushes), `retro/mini.ts` (tiny letters) |
| Furniture and cars | `world/props.ts` (the models) | drawn directly | baked to `retro/sprites.*`; signs, screens and anything with writing are drawn by hand in `scripts/skins.ts` |
| Freezer, drop landings, game wall, treadwall, doors | | `featureWalls.ts`, `dropZones.ts`, `extraProps.ts` | `retro/moving.ts` |
| Events, gigs, podium, bunting, mirrorball | `sim/events.ts` | `eventDressing.ts`, `toys.ts` | `retro/show.ts` |
| Cat, pigeon, lamb, penguin | | `toys.ts`, `occasions.ts`, `penguin.ts` | `retro/pets.ts` |
| Weather, leaks, floor maps | | `weather.ts`, `leak.ts`, `heatmap.ts` | `retro/sky.ts` |
| Chalk, dust, splashes, confetti | | `fx.ts` | `retro/bits.ts` |
| T. rex attack | `sim/rex.ts`, `character/rexRig.ts`, `character/rexScene.ts`, `climbing/bites.ts` | `rexView.ts`, `rexMouth.ts`, `wallRenderer.ts` | `retro/rex.ts`, `retro/solid.ts`, `retro/walls.ts` |
| Disasters (protest, runaway holds, chalknado, shoe stink, their clean-up crews) | `sim/disasters.ts`, `sim/crisis.ts` (the pay-or-wait card), `world/troubleScene.ts` | `world/troubleView.ts` | `retro/trouble.ts` |
| Interface | same components | `ui/fresh/fresh.css`, `*.webp` | `retro/retro.css`, `px-*.png` |

- New movement or a new thing to hold goes in `Mover`, never in one look's drawing.
- Interface pictures go through `art()`, `<Pic>` or `<Icon>`. Small signs go through `<Svg>` in `ui/look.tsx`, which turns them into pixels by itself. Don't write a bare `<svg>`.
- A new icon needs a drawing in `scripts/pixelicons.mjs` as well as the 3D one.

## Making the pictures again

- `node scripts/sprites.mjs`: after changing any furniture, held item, animal or icon.
- `npm run dev`, then `node scripts/pixelpics.mjs`: after adding a wall, room, role, guest or level.
- `npm run looks`: checks that nothing exists in only one look.

## Other rules

- The game opens in 3D on High graphics.
- No blur, no constant rain or snow noise, no furniture that places itself.
- Named guests and acts are parodies with made-up names. Friends' photos and reference photos never go in the repository.

## Dev mode

`DEV_MODE` in `src/game/dev.ts` shows the Dev mode card (a button for every disaster, unlimited money) in My gym and in Settings. Set it to false to hide it from players.

After changing the T. rex: `npx tsx scripts/rex.ts` (a visit to every gym), `npx tsx scripts/rexwalk.ts <gym> <fps> <speed>` (feet and tail, frame by frame; try 30 fps and 3x too) and `npx tsx scripts/rexodd.ts odd` / `events` / `often`. The model is `blender/rex.py`.

Every disaster is in the `DISASTERS` list in `src/sim/disasters.ts`, which also gives it its Dev mode button and its place in the schedule (never before day 12, at least 20 days apart). After changing one: `npx tsx scripts/disasters.ts <gym|all> <disaster|all> <pay|wait|other>`.

## Saves

Every browser gym has its own autosave (`src/game/`), so opening one never writes over another. A gym can be copied out as a code and pasted back in. `scripts/saves.ts` checks both; run it after touching saves.

## The iPhone game (`ios/`)

A native Swift app: SwiftUI menus and a SceneKit view. No web view and no JavaScript in it. It has its own copy of the rules, so a change to the browser game does not reach it by itself. For now it is The Railway Arch only, in 3D only.

- `Core/` rules, route setting, path finding, climbing movement. Plain Swift, no Apple frameworks, so it is tested on Linux too (`Package.swift`, `Tests/`).
- `App/` the 3D view (`World`, `People`, `Shapes`), the running game (`Game`) and the menus.
- `Data/` models, people, movement and scenery written out from the browser game by `node ios/tools/export.cjs [part]` with `npm run dev` running. Run it again when a model changes.
- Core works in the browser game's coordinates (left-handed). `Data/` is already turned round for SceneKit: a place (x, y, z) in Core is (x, y, -z) on screen, and a turn is negated.
- `.gym` files are compressed (raw deflate). `testClimbersHoldOn` needs `people` and `clips` unpacked as `.raw` in the folder named by `GYM_RAW`.
- New files in `Core/`, `App/` or `Data/` join the app without touching the Xcode project.
- Saves: one file per gym plus a spare, in Application Support. `Keep.open` fills in anything an older save is missing, so give every new property a default.
- There is no Mac here. `.github/workflows/ios.yml` builds the app, starts it on a simulated iPhone with `-tour` (`App/Tour.swift`: the game plays itself, debug builds only) and keeps the screenshots and the unsigned `ClimbingGym.ipa`. The owner also pulls the branch and runs it in Xcode, so never push something that might not compile without saying so. Look at the screenshots before calling anything finished.
