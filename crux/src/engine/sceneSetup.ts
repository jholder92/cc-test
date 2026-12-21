// Scene lighting and the frame's render graph.
//
// Pass order each frame (Babylon schedules the GPU work; this file configures it):
//   1. Shadow depth: cascaded shadow maps fitted to the camera frustum (3 cascades,
//      stabilised, depth-clamped) with depth bias plus a texel-scaled normal offset.
//      Falls back to one fitted orthographic map when CSM is unavailable.
//   2. Forward PBR into a linear HDR target with MSAA. Sun key #FFF4E6, sky fill
//      #D6E4F0, and a shadowless upward bounce light #DFC6A6 standing in for the
//      plywood/floor bounce (fake GI).
//   3. Ambient occlusion: SSAO2 (depth + normal prepass) on medium and high.
//   4. Bloom: highlight-only, thresholded above lit plywood and chalk.
//   5. Image processing: ACES filmic tone map, exposure, contrast.
//   6. Miniature lens (finish.ts): separable tilt-shift on the far roofline and the
//      near corner, warm-highlight / cool-shadow grade, faint vignette.
// The HTML HUD composites on top and is never blurred.
import {
  CascadedShadowGenerator,
  Color3,
  Color4,
  DefaultRenderingPipeline,
  DirectionalLight,
  HemisphericLight,
  ImageProcessingConfiguration,
  SSAO2RenderingPipeline,
  Scene,
  ShadowGenerator,
  Vector3,
  type AbstractEngine,
  type Camera,
  type PostProcess,
} from '@babylonjs/core';
import { finish } from './finish';

export interface RenderCaps {
  api: 'webgpu' | 'webgl2' | 'webgl1';
  cascadedShadows: boolean;
  ssao: boolean;
  halfFloatTargets: boolean;
  floatTargets: boolean;
  msaa: number;
  notes: string[];
}

export interface SceneRig {
  scene: Scene;
  sun: DirectionalLight;
  hemi: HemisphericLight;
  bounce: DirectionalLight;
  shadow: ShadowGenerator;
  pipeline?: DefaultRenderingPipeline;
  caps: RenderCaps;
  frameShadows(x: number, z: number, span: number): void;
  /** Keep the cascades sized to what the camera can see. */
  fitShadows(cameraDistance: number): void;
  setQuality(q: 'low' | 'medium' | 'high', camera: Camera): void;
  setTimeOfDay(minute: number): void;
}

function probeCaps(engine: AbstractEngine): RenderCaps {
  const c = engine.getCaps();
  const api = engine.isWebGPU ? 'webgpu' : ((engine as any).webGLVersion ?? 2) >= 2 ? 'webgl2' : 'webgl1';
  const caps: RenderCaps = {
    api,
    cascadedShadows: CascadedShadowGenerator.IsSupported,
    ssao: SSAO2RenderingPipeline.IsSupported,
    halfFloatTargets: !!c.textureHalfFloatRender,
    floatTargets: !!c.textureFloatRender,
    msaa: c.maxMSAASamples ?? 1,
    notes: [],
  };
  if (!caps.cascadedShadows) caps.notes.push('Cascaded shadows unavailable: using one camera-fitted shadow map.');
  if (!caps.ssao) caps.notes.push('SSAO2 unavailable: contact grounding comes from baked occlusion decals only.');
  if (!caps.halfFloatTargets) caps.notes.push('No half-float render targets: HDR is clamped to 8-bit before tone mapping.');
  caps.notes.push('Bounce light is approximated with a shadowless warm fill light; there is no compute GI or ray-traced reflection.');
  return caps;
}

export function setupScene(engine: AbstractEngine): SceneRig {
  const scene = new Scene(engine);
  scene.skipPointerMovePicking = true;
  const caps = probeCaps(engine);

  const sky = Color3.FromHexString('#D6E4F0');
  const hemi = new HemisphericLight('skylight', Vector3.Up(), scene);
  hemi.groundColor = Color3.FromHexString('#B8A38A').scale(0.55);
  hemi.specular = Color3.Black();

  // Warm bounce from the plywood and floor: reaches undersides and overhangs only.
  const bounce = new DirectionalLight('bounce', new Vector3(-0.35, 1, 0.45).normalize(), scene);
  bounce.diffuse = Color3.FromHexString('#DFC6A6');
  bounce.specular = Color3.Black();
  bounce.intensity = 0.32;
  bounce.shadowEnabled = false;

  const sun = new DirectionalLight('sun', new Vector3(0.6, -0.8, -0.4).normalize(), scene);
  const noon = Color3.FromHexString('#FFF4E6');
  sun.shadowMinZ = 1;
  sun.shadowMaxZ = 160;
  sun.shadowFrustumSize = 35;
  const centre = new Vector3(10, 2, 8);

  const csm = caps.cascadedShadows;
  let shadow: ShadowGenerator;
  if (csm) {
    const g = new CascadedShadowGenerator(2048, sun);
    g.numCascades = 3;
    g.lambda = 0.82;
    g.stabilizeCascades = true;
    g.depthClamp = true;
    g.cascadeBlendPercentage = 0.12;
    g.shadowMaxZ = 120;
    shadow = g;
  } else {
    shadow = new ShadowGenerator(2048, sun);
  }
  shadow.usePercentageCloserFiltering = true;
  shadow.darkness = 0.02;
  shadow.transparencyShadow = false;
  // Depth bias plus a world-space normal offset scaled by the shadow texel
  // footprint: no acne on mats and walls, no peter-panning at contact.
  function bias(texel: number) {
    shadow.bias = csm ? 0.0016 : (0.85 * texel) / (sun.shadowMaxZ - sun.shadowMinZ);
    shadow.normalBias = (csm ? 1.1 : 1.55) * texel;
  }
  bias(35 / 2048);

  let occlusion: SSAO2RenderingPipeline | undefined;
  let last: PostProcess[] = [];
  const rig: SceneRig = {
    scene,
    sun,
    hemi,
    bounce,
    shadow,
    caps,
    frameShadows(x, z, span) {
      centre.set(x, 2, z);
      if (!csm) {
        sun.shadowFrustumSize = Math.max(24, span + 6);
        bias(sun.shadowFrustumSize / shadow.mapSize);
      }
    },
    fitShadows(distance) {
      if (!csm) return;
      const g = shadow as CascadedShadowGenerator;
      const want = Math.min(420, distance * 1.45 + 30);
      if (Math.abs(g.shadowMaxZ - want) > want * 0.06) g.shadowMaxZ = want;
      bias(want / 6 / shadow.mapSize);
    },
    setQuality(q, camera) {
      for (const p of last) p.dispose(camera);
      last = [];
      rig.pipeline?.dispose();
      occlusion?.dispose(true);
      occlusion = undefined;
      const high = q === 'high', low = q === 'low';
      const pixels = high ? 4096 : low ? 1024 : 2048;
      if (shadow.mapSize !== pixels) shadow.mapSize = pixels;
      if (csm) (shadow as CascadedShadowGenerator).numCascades = low ? 2 : 3;
      shadow.filteringQuality = high ? ShadowGenerator.QUALITY_HIGH : ShadowGenerator.QUALITY_MEDIUM;
      shadow.getShadowMap()!.refreshRate = low ? 2 : 1;
      engine.setHardwareScalingLevel((low ? 1.25 : 1) / Math.min(high ? 2 : 1.5, window.devicePixelRatio || 1));
      if (!low && caps.ssao) {
        occlusion = new SSAO2RenderingPipeline('ambient', scene, { ssaoRatio: high ? 0.75 : 0.5, blurRatio: high ? 1 : 0.5 }, [camera], true);
        occlusion.radius = 0.6;
        occlusion.samples = high ? 16 : 8;
        occlusion.totalStrength = 1.25;
        occlusion.base = 0.02;
        occlusion.maxZ = 420;
        occlusion.minZAspect = 0.5;
        occlusion.expensiveBlur = high;
        occlusion.textureSamples = high ? 4 : 1;
      }
      const p = new DefaultRenderingPipeline('Daylight', caps.halfFloatTargets, scene, [camera]);
      p.samples = low ? 1 : Math.max(1, Math.min(4, caps.msaa));
      p.fxaaEnabled = low;
      p.bloomEnabled = !low;
      if (p.bloomEnabled) {
        p.bloomThreshold = 0.92;
        p.bloomWeight = 0.18;
        p.bloomKernel = 48;
        p.bloomScale = 0.5;
      }
      p.imageProcessingEnabled = true;
      p.imageProcessing.toneMappingEnabled = true;
      p.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
      p.imageProcessing.exposure = 1.32;
      p.imageProcessing.contrast = 1.12;
      rig.pipeline = p;
      last = finish(camera, low ? 0.6 : 1);
    },
    setTimeOfDay(minute) {
      const t = Math.min(1, Math.max(0, (minute - 360) / 960));
      const day = Math.sin(Math.PI * t);
      const night = Math.min(1, Math.max(0, (minute - 1170) / 100, (414 - minute) / 60));
      // The diorama key stays near the art-directed (0.6, -0.8, -0.4), swinging gently.
      sun.direction.set(0.6 - 0.18 * Math.cos(Math.PI * t), -0.62 - 0.22 * day, -0.4 - 0.12 * Math.cos(Math.PI * t)).normalize();
      sun.position.copyFrom(centre).subtractInPlace(sun.direction.scale(80));
      sun.intensity = (1.25 + 0.65 * day) * (1 - 0.88 * night);
      sun.diffuse = Color3.Lerp(Color3.Lerp(new Color3(1, 0.78, 0.6), noon, day), sky, night);
      hemi.intensity = 0.62 - night * 0.1;
      hemi.diffuse = Color3.Lerp(sky, new Color3(0.73, 0.82, 1), night);
      bounce.intensity = (0.2 + 0.14 * day) * (1 - 0.7 * night);
      scene.clearColor = Color4.FromColor3(Color3.Lerp(sky, new Color3(0.06, 0.08, 0.15), night));
    },
  };
  rig.setTimeOfDay(810);
  (window as any).__renderCaps = caps;
  console.info('[render] ' + caps.api + ' · CSM ' + caps.cascadedShadows + ' · SSAO ' + caps.ssao + ' · half-float ' + caps.halfFloatTargets + ' · MSAA ' + caps.msaa);
  for (const n of caps.notes) console.info('[render] ' + n);
  return rig;
}
