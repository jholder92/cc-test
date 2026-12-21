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

## Render graph

`src/engine/sceneSetup.ts` builds the passes in this order:

1. **Shadows.** A 3-cascade `CascadedShadowGenerator` (2 on Low) with stabilised cascades, depth clamp, a 12% blend band and PCF filtering. Bias is slope-scaled and normal-offset from the world size of a shadow texel. `fitShadows()` follows the camera distance so close-ups keep sharp shadows. A single PCF `ShadowGenerator` is the fallback where CSM is unsupported.
2. **Forward PBR.** Architecture, walls and volumes are flat-faceted. Characters and props use smooth normals. Holds, mats and furniture are instanced.
3. **Ambient occlusion.** SSAO2 at half (Medium) or three-quarter (High) resolution. It sits on top of the baked seam and contact darkening in the procedural textures and the `Contact` decals. Foot contact ovals are drawn as one thin-instanced mesh under every standing or sitting visitor.
4. **Fake global illumination.** Sun #FFF4E6 from (0.6, −0.8, −0.4), sky hemisphere #D6E4F0 with a warm ground colour, and a shadowless warm bounce light (#DFC6A6) from below the floor plane. All three follow the time of day.
5. **Ropes and cables.** These are drawn as geometry by the wall renderer. There is no separate line pass.
6. **Post chain.** MSAA ×4 and a half-float HDR target where available. Next come highlight-only bloom (threshold 0.92) and ACES tone mapping at exposure 1.32 and contrast 1.12. Last is the `miniLens` shader in `src/engine/finish.ts`, written in WGSL and GLSL: a split-tone grade, ×1.08 saturation and a faint vignette. Its separable tilt-shift blur is off by default; pass `tiltShift = true` to `finish()` to turn it back on. Its uniforms are `dir`, `strength` and `grade`. Babylon creates the bind groups; there are no hand-written bind group layouts.
7. **HUD.** React DOM layered above the canvas, so text is never blurred. The objectives card can be collapsed, and its state is remembered.

The probed capabilities are logged as `[render] …` and exposed as `window.__renderCaps`. They cover API, CSM, SSAO, half-float and float targets, MSAA, and notes on any fallback taken.

## Rendering notes

- The camera has an 18° field of view and a 0.84 rad tilt. The gameplay camera calls `fitBox()` on the owned lot, so the gym fills the frame and the street stays a thin margin. Unowned land is light paving with a few parked cars rather than open tarmac.
- Canvas generators supply mipmapped colour and linear roughness maps. The wood panels also have normal detail. Wall paint tints the birch and colours the perimeter trim. Hand and foot holds retain their simulation coordinates. Decorative volumes move or shrink to avoid covering usable holds and may be omitted where there is no clearance.
- The procedural characters use the existing joint hierarchy, animation states and inverse kinematics. Their smooth skinned meshes include tapered clothing, shaped faces, footwear and rounded hair.

## Known limitations

- Global illumination is approximated with a fill light. There are no light probes, compute GI or ray-traced reflections.
- AO is SSAO2 rather than GTAO, and soft shadows are PCF rather than PCSS.
- The pipeline is built on Babylon's engine-agnostic post-process API. It runs on WebGPU when the browser exposes an adapter and on WebGL2 otherwise. The WebGPU pixel output was not captured in testing (see below).

## Verification

Run `npm run typecheck` and `npm run build`. The original balance script can be exercised with `npm run balance -- local balanced 3 7`. Visual checks used headless Chromium on WebGL2 (SwiftShader). Software WebGPU crashes the headless browser in the test container, so WebGPU frames still need a check on real hardware. Test frame rate on the intended device, especially with High quality or a crowded gym. A desktop hardware GPU and every possible combination of layout, outfit and moving pose were outside the test coverage.
