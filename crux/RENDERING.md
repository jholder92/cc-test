# Climbing Gym Tycoon · Hackney rendering update

## Launch

Use Node 22.12+ or 24 and a recent browser. Run these commands from the project directory.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The root route is the normal game, including its original menus, scenario layouts and save handling. WebGPU needs a secure context such as localhost or HTTPS. The game falls back to WebGL when WebGPU cannot start. Use `?webgl` to force that path.

For a production build run `npm run build` and serve `dist/` over HTTP on localhost or HTTPS. The included Vite preview command is `npm run preview`. The original avatar assets are still in `public/chars` for compatibility with the supplied project. The live character renderer does not fetch them.

## Inspect the art

Append a query to the local root URL.

| View | Query |
| --- | --- |
| Simulation in progress | `?view=hackney&t=1000&speed=1` |
| Step by hand | `?view=hackney&t=1000&manual`, then `__step(frames, dt)` in the console |
| Character line-up | `?bench&solo=idle&n=5&seed=4&speed=0&tx=4.62&ty=0.91&tz=8&r=3.25&b=1.4&a=1.39` |
| Moving climbing test | `?bench` |

`t` is the minute of the day (1000 is 16:40). `q=low|medium|high` sets the quality.

## How a frame is made

Art direction follows the supplied Hackney concept image. Level 1 (`hackney` in `src/sim/create.ts`) opens on that layout.

0. **Light bake** (`src/engine/gi.ts`, `src/world/lightScene.ts`). When the layout or cutaway changes, the gym is copied into 0.5 m voxels and a 1 m lattice of probes traces 96 rays each, two bounces. Results are first-order spherical harmonics in three half-float 3D textures. The `GymGI` material plugin reads them in every PBR material as `giR/giG/giB` with uniforms `giMin`, `giInv`, `giTint`. The first bake runs before the first frame; later ones are spread over frames. A fourth volume holds the gym's own lamps, so evenings dim the sun and bring up the lamps without rebaking.
1. **Shadows.** Three stabilised cascades with PCF and texel-scaled bias.
2. **Forward PBR** with MSAA into a half-float target: sun plus the baked volume.
3. **SSAO2** for creases (medium and high).
4. **Bloom** on highlights only, then Khronos neutral tone mapping.
5. **Finish** (`finish.ts`): FXAA, then contrast-adaptive sharpening, a gentle S-curve, split tone, faint vignette and dither. No blur.

## Modelling

- `world/shell.ts`: walls, arched windows, pitched roof, skylights and trusses, built per straight run so corners mitre and camera-side walls cut away.
- `world/street.ts`: the neighbourhood around the plot (roads, pavements, terraces, shops, gardens, car park, lamps, bus and traffic). Houses on the camera's side step aside for a small park.
- `world/foliage.ts`: trees, hedges and shrubs with real leaf geometry and a breeze.
- `world/sunbeams.ts`: faint shafts of daylight behind sunlit windows.
- `engine/sky.ts`: the sky dome, and a one-off reflection cube of the room re-taken when the layout or time of day changes. `finishOf()` in `gi.ts` sets each material's polish, clear coat, grit and large-scale variation.
- `climbing/wallGeometry.ts` `Relief`: faceted panels. Holds, climbers and ropes all use the same surface function, so they follow the folds.
- `world/wallRenderer.ts`: plywood corner returns, mixed-colour scatter holds (decorative, never on a route), route cards, rope coils.
- `character/humanMesh.ts`: figures about six heads tall.

## Movement

- `character/motion.ts`: when an activity changes, the new pose takes over at once and the difference from the old one, including its speed, settles as a critically damped spring. The same spring catches any limb whose target skips within a frame.
- `character/rituals.ts`: hand-keyed actions (figure-of-eight, partner check, chalking, clipping in, untying, pizza, restocking and so on). Hands follow keyed paths and IK works out the arms.
- `character/climbPose.ts`: hips, chest and hands track the holds through second-order followers. On a rope the climber is a weight on a spring: falls run out, catch, and swing into the wall feet first.
- `character/humanMesh.ts` adds helper bones for fingers, thumbs, eyelids, brows and mouth. `character/gear.ts` holds everything worn or carried.
- `world/ropes.ts`: every strand is a Verlet chain with slack, wall contact and body contact, drawn as one mesh. Lead ropes run through the draws that have been clipped (`session.clips`).

## Building and events

- `content/blueprints.ts` and `sim/planning.ts`: room blueprints, wall runs, rows, nearest-fit placement, saved blueprints (localStorage). `sim/undo.ts` reverses any building action.
- `sim/events.ts` directs guest nights, comps and speed nights; `world/eventDressing.ts` stages them. Guest names and looks are in `GUESTS` in `content/progression.ts` and `guestAppearance`. They are cameos of real people, so a public or commercial release needs their permission.

## Known limitations

- The bake is GLSL, so WebGL2 is the default renderer. `?webgpu` opts in to WebGPU with flat ambient light, and that path is untested here.
- Bounce light is baked for the layout, not for moving people. Its colour follows the time of day but its direction does not.
- Frame rate has only been measured on a software renderer. Use Medium or Low on older laptops.

## Verification

Run `npm run typecheck` and `npm run build`. `npx tsx scripts/soak.ts hackney 7 bloc_local lead_open` runs a week headless and fails on any behaviour error. `npx tsx scripts/blueprints.ts` places every blueprint in all four directions and undoes it. The original balance script can be exercised with `npm run balance -- local balanced 3 7`. Visual checks used headless Chromium on WebGL2 (SwiftShader). Software WebGPU crashes the headless browser in the test container, so WebGPU frames still need a check on real hardware. Test frame rate on the intended device, especially with High quality or a crowded gym. A desktop hardware GPU and every possible combination of layout, outfit and moving pose were outside the test coverage.

## Scanned surfaces and dressing

- `public/tex/gym_*.webp` are CC0 scans from Poly Haven (concrete_floor_worn_001, factory_brick, plywood,
  oak_wood_planks, oak_veneer_01, leather_white, white_planks_clean), recoloured to the game's palette: the
  scan supplies relief and fine contrast, the palette supplies the colour. `scan()` in `engine/materials.ts` loads them.
- Furniture is one mesh per object with vertex colours. Only timber-coloured parts are mapped on to the wood
  grain; fabric, metal and ceramics sit on a single plain texel (`PB.col`).
- `sim/dressing.ts` decides what stands along free outer wall (pads, crates, bikes, radiators…) from the layout
  alone, so people walk round it and it gives way when something is built there. `world/dressing.ts` draws it, along
  with lamps, ducting, prints, the mural, floor strips and the studwork on the open backs of climbing walls.
- `sim/furnish.ts` settles seating, planters and warm-up areas into the large gaps of a starting layout.
