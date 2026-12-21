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

Append a query to the local root URL. The reference hall is a staged scene made with the actual wall setter, character rig, animation driver, building tools and game renderer. Its layout, visitors and upper-deck poses are illustrative. It never opens or writes a save. Regular games use the new assets on the layout the player builds. The fingerboard retains one usable spot on its lower level.

| View | Query |
| --- | --- |
| Furnished warehouse | `?view=showcase&high&speed=0` |
| Mezzanine | `?view=showcase&shot=training&high&speed=0` |
| Belay lines | `?view=showcase&shot=ropes&high&speed=0` |
| Bouldering | `?view=showcase&shot=boulder&high&speed=0` |
| Character lineup | `?bench&solo=idle&n=5&seed=4&speed=0&tx=4.62&ty=0.91&tz=8&r=3.25&b=1.4&a=1.39` |
| Gate and pads | `?bench&auto&solo=idle&speed=0&tx=21.52&ty=0.55&tz=2.52&r=4.76&b=1.04&a=1.15` |
| Pad stitching and chalk | `?bench&solo=idle&speed=0&tx=10.15&ty=0.24&tz=4.61&r=4.22&b=1.01&a=1.98` |
| Main isometric study | `?view=showcase&shot=iso&speed=0` |
| Triangle pads and auto-belay | `?view=showcase&shot=pads&speed=0` |
| Climber close-up | `?view=showcase&shot=climber&speed=0` |
| Simulation in progress | `?view=urban&webgpu&t=600&speed=1` |

Add `&webgl` to any query to force the WebGL2 path.

Right-drag or use the orbit controls to inspect the models. Remove `&high` to use medium quality. Remove `&speed=0` to let pose animations run. Use `?bench` for moving climbing tests. The showcase holds people in assigned positions.

## How a frame is made

Art direction follows the supplied Hackney concept image. Level 1 (`hackney` in `src/content/progression.ts`) opens on that layout, and `?view=showcase&speed=0` stages people in it for side-by-side checks.

0. **Light bake** (`src/engine/gi.ts`, `src/world/lightScene.ts`). When the layout or cutaway changes, the gym is copied into 0.5 m voxels and a 1 m lattice of probes traces 96 rays each, two bounces. Results are first-order spherical harmonics in three half-float 3D textures. The `GymGI` material plugin reads them in every PBR material as `giR/giG/giB` with uniforms `giMin`, `giInv`, `giTint`. The first bake runs before the first frame; later ones are spread over frames.
1. **Shadows.** Three stabilised cascades with PCF and texel-scaled bias.
2. **Forward PBR** with MSAA into a half-float target: sun plus the baked volume.
3. **SSAO2** for creases (medium and high).
4. **Bloom** on highlights only, then Khronos neutral tone mapping.
5. **Finish** (`finish.ts`): slight lift and warm tint, faint vignette. No blur.

## Modelling

- `world/shell.ts`: walls, arched windows, pitched roof, skylights and trusses, built per straight run so corners mitre and camera-side walls cut away.
- `climbing/wallGeometry.ts` `Relief`: faceted panels. Holds, climbers and ropes all use the same surface function, so they follow the folds.
- `world/wallRenderer.ts`: plywood corner returns, mixed-colour scatter holds (decorative, never on a route), route cards, rope coils.
- `character/humanMesh.ts`: figures about six heads tall.

## Known limitations

- The bake is GLSL, so WebGL2 is the default renderer. `?webgpu` opts in to WebGPU with flat ambient light, and that path is untested here.
- Bounce light is baked for the layout, not for moving people. Its colour follows the time of day but its direction does not.
- Frame rate has only been measured on a software renderer. Use Medium or Low on older laptops.

## Verification

Run `npm run typecheck` and `npm run build`. The original balance script can be exercised with `npm run balance -- local balanced 3 7`. Visual checks used headless Chromium on WebGL2 (SwiftShader). Software WebGPU crashes the headless browser in the test container, so WebGPU frames still need a check on real hardware. Test frame rate on the intended device, especially with High quality or a crowded gym. A desktop hardware GPU and every possible combination of layout, outfit and moving pose were outside the test coverage.
