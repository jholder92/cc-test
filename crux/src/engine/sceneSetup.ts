// Scene lighting and the frame's render graph.
//
// Pass order each frame (Babylon schedules the GPU work; this file configures it):
//   0. Light bake (gi.ts), only when the layout changes: a two-bounce probe volume
//      traced through a voxel copy of the gym, sampled by every PBR material.
//   1. Shadow depth: cascaded shadow maps fitted to the camera frustum, filtered with
//      contact-hardening (PCSS) so shadows soften with distance from the caster.
//      Falls back to one fitted PCF map when CSM is unavailable.
//   2. Forward PBR into a linear HDR target with MSAA: warm sun plus the baked volume.
//   3. Ambient occlusion: SSAO2 (depth + normal prepass) for creases on medium and high.
//   4. Bloom: highlight-only.
//   5. Image processing: Khronos neutral tone map, which keeps plywood and holds true
//      to their authored colours.
//   6. Finish (finish.ts): soft grade and faint vignette. No blur.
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
import { GlobalLight, installGI, type Voxels } from './gi';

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
  gi: GlobalLight | null;
  /** Re-bake the bounced light for a new layout. */
  relight(v: Voxels): void;
  frameShadows(x: number, z: number, span: number): void;
  /** Keep the cascades sized to what the camera can see. */
  fitShadows(cameraDistance: number): void;
  setQuality(q: 'low' | 'medium' | 'high', camera: Camera): void;
  setTimeOfDay(minute: number): void;
}

// From over the viewer's right shoulder: rakes the long rope wall, leaves the
// bouldering wall in soft bounced light, throws shadows down and to the left.
const SUN = new Vector3(0.62, -0.76, 0.4).normalize();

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
  if (engine.isWebGPU) caps.notes.push('Baked bounce light is WebGL2 only: using a flat sky and warm fill instead.');
  return caps;
}

export function setupScene(engine: AbstractEngine): SceneRig {
  const scene = new Scene(engine);
  scene.skipPointerMovePicking = true;
  const caps = probeCaps(engine);
  const baked = !engine.isWebGPU && caps.halfFloatTargets;
  if (baked) installGI();
  const gi = baked ? new GlobalLight(scene) : null;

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

  const sun = new DirectionalLight('sun', SUN.clone(), scene);
  const noon = Color3.FromHexString('#FFEFD8');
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
    gi,
    relight(v) {
      gi?.start(v, { dir: [SUN.x, SUN.y, SUN.z], sun: [1.5, 1.36, 1.14], sky: [0.93, 0.95, 0.99], horizon: [0.94, 0.9, 0.84] });
    },
    frameShadows(x, z, span) {
      centre.set(x, 2, z);
      if (!csm) {
        sun.shadowFrustumSize = Math.max(24, span + 6);
        bias(sun.shadowFrustumSize / shadow.mapSize);
      }
    },
    fitShadows(distance) {
      scene.fogStart = distance + 14;
      scene.fogEnd = distance + 105;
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
        occlusion.radius = 0.9;
        occlusion.samples = high ? 16 : 8;
        occlusion.totalStrength = 1.15;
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
      p.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL;
      p.imageProcessing.exposure = 1;
      p.imageProcessing.contrast = 1;
      rig.pipeline = p;
      last = finish(camera, low ? 0.6 : 1);
    },
    setTimeOfDay(minute) {
      const t = Math.min(1, Math.max(0, (minute - 360) / 960));
      const day = Math.sin(Math.PI * t);
      const night = Math.min(1, Math.max(0, (minute - 1170) / 100, (414 - minute) / 60));
      const swing = Math.cos(Math.PI * t);
      sun.direction.set(SUN.x - 0.12 * swing, SUN.y + 0.1 * (1 - day), SUN.z - 0.1 * swing).normalize();
      sun.position.copyFrom(centre).subtractInPlace(sun.direction.scale(80));
      // after dark the key becomes the gym's own warm high-bay lighting
      const key = (0.72 + 0.28 * day) * (1 - 0.62 * night);
      sun.intensity = 2.0 * key;
      sun.diffuse = Color3.Lerp(Color3.Lerp(new Color3(1, 0.8, 0.62), noon, day), new Color3(1, 0.86, 0.68), night);
      if (gi) {
        // the volume carries all fill light; dusk dims and cools it
        const k = 0.88 * (0.86 + 0.14 * day) * (1 - 0.3 * night);
        gi.setTint([k * (1 + 0.02 * night), k * (1 - 0.04 * night), k * (1 - 0.08 * night)]);
        hemi.intensity = 0; bounce.intensity = 0;
      } else {
        hemi.intensity = 0.62 - night * 0.1;
        hemi.diffuse = Color3.Lerp(sky, new Color3(0.73, 0.82, 1), night);
        bounce.intensity = (0.2 + 0.14 * day) * (1 - 0.7 * night);
      }
      const haze = Color3.Lerp(new Color3(0.72, 0.79, 0.83), new Color3(0.16, 0.22, 0.34), night).toLinearSpace();
      scene.fogMode = Scene.FOGMODE_LINEAR;
      scene.fogColor = haze;
      scene.clearColor = Color4.FromColor3(haze);
    },
  };
  rig.setTimeOfDay(810);
  (window as any).__renderCaps = caps;
  console.info('[render] ' + caps.api + ' · CSM ' + caps.cascadedShadows + ' · SSAO ' + caps.ssao + ' · half-float ' + caps.halfFloatTargets + ' · MSAA ' + caps.msaa);
  for (const n of caps.notes) console.info('[render] ' + n);
  return rig;
}
