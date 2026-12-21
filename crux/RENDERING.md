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
| Simulation in progress | `?view=urban&webgpu&t=600&speed=1` |

Right-drag or use the orbit controls to inspect the models. Remove `&high` to use medium quality. Remove `&speed=0` to let pose animations run. Use `?bench` for moving climbing tests. The showcase holds people in assigned positions.

## Rendering notes

- The camera has an 18° field of view. A distance conversion preserves the zoom units used by the controls. The normal gameplay camera starts higher than the hall study to keep the building grid easy to read.
- The engine uses warm directional daylight, blue skylight and sand-coloured ground bounce. Shadow bias scales with the world size of a shadow texel. Medium uses a 2048² PCF map. High uses 4096² and enables SSAO2 when supported. Low reduces resolution and shadow refresh. The finishing shader applies a light grade, vignette and screen-edge blur after ACES. HTML controls remain sharp.
- Canvas generators supply mipmapped colour and linear roughness maps. The wood panels also have normal detail. Wall paint tints the birch and colours the perimeter trim. Hand and foot holds retain their simulation coordinates. Decorative volumes move or shrink to avoid covering usable holds and may be omitted where there is no clearance.
- The procedural characters use the existing joint hierarchy, animation states and inverse kinematics. Their smooth skinned meshes include tapered clothing, shaped faces, footwear and rounded hair. The fingerboard pose accounts for the larger head and new grip depth.
- Lighting, geometry and automatic cutaways are driven by the current layout. The street structures are decorative, have no gameplay footprint and cannot be picked.

## Verification

Run `npm run typecheck` and `npm run build`. The original balance script can be exercised with `npm run balance -- local balanced 3 7`. Visual checks used headless Chromium with software WebGPU. Test frame rate on the intended device, especially with High quality or a crowded gym. A desktop hardware GPU and every possible combination of layout, outfit and moving pose were outside the test coverage.
