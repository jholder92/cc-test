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
  Constants,
  DefaultRenderingPipeline,
  DirectionalLight,
  GeometryBufferRenderer,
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
import { ShaderStore } from '@babylonjs/core';
import { geometryVertexShader } from '@babylonjs/core/Shaders/geometry.vertex';
import { bounceLight, room } from './bounce';
import { cullCasters } from './casters';
import { canUpscale, InnerSize, upscale } from './upscale';
import { finish } from './finish';
import { handheld } from './device';
import { GlobalLight, installGI, type Lamp, type Voxels, ground } from './gi';
import { Sky } from './sky';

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
  sky: Sky;
  /** Re-bake the bounced light for a new layout. */
  relight(v: Voxels, lamps: Lamp[]): void;
  /** 0 by day, 1 after dark */
  night: number;
  /** strength and colour of daylight coming through the windows */
  beam: Color3;
  /** how much of the screen's own resolution the quality setting draws at, and how much is drawn now: less than 1 is brought up to size by the upscaler */
  baseScale: number; scale: number;
  setScale(k: number, camera: Camera): void;
  /** leaves casters out of the shadow maps they can't reach; off only to compare */
  culling?: { on: boolean };
  frameShadows(x: number, z: number, span: number): void;
  /** Keep the cascades sized to what the camera can see. */
  fitShadows(cameraDistance: number): void;
  setQuality(q: 'low' | 'medium' | 'high', camera: Camera): void;
  setTimeOfDay(minute: number): void;
  /** Drop the traced lamp shadows and reflections to win back speed. False if there was nothing to drop. */
  lighten(camera: Camera): boolean;
  /** overcast 0..1; eases across so the light never jumps */
  grey: number;
}

// From over the viewer's right shoulder: rakes the long rope wall, leaves the
// bouldering wall in soft bounced light, throws shadows down and to the left.
export const SUN = new Vector3(0.62, -0.76, 0.4).normalize();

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

/**
 * Babylon's geometry pass takes a normal-mapped surface's world-space normal and turns it by
 * the object's own rotation a second time, so ambient occlusion lands on the wrong side of
 * anything that isn't facing its default way (the back of a sofa went black). The view matrix
 * alone is what's needed there.
 */
geometryVertexShader.shader = geometryVertexShader.shader.replace('vWorldView=view*finalWorld;', 'vWorldView=view;');
ShaderStore.ShadersStore.geometryVertexShader = geometryVertexShader.shader;

/** dots per CSS pixel worth filling: past two nobody can tell */
const dots = () => Math.min(2, window.devicePixelRatio || 1);

export function setupScene(engine: AbstractEngine): SceneRig {
  const scene = new Scene(engine);
  scene.skipPointerMovePicking = true;
  const caps = probeCaps(engine);
  const baked = !engine.isWebGPU && caps.halfFloatTargets;
  if (baked) installGI();
  const gi = baked ? new GlobalLight(scene) : null;

  const dome = new Sky(scene, baked);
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
  let shadow: ShadowGenerator, culling: { on: boolean } | undefined;
  if (csm) {
    const g = new CascadedShadowGenerator(2048, sun);
    g.numCascades = 3;
    g.lambda = 0.82;
    g.stabilizeCascades = true;
    g.depthClamp = true;
    g.cascadeBlendPercentage = 0.12;
    g.shadowMaxZ = 120;
    shadow = g; culling = cullCasters(g);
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
  let last: PostProcess[] = [], traced: PostProcess[] = [], sharpen = 0.5;
  const inner = new InnerSize(engine), fsr = canUpscale(engine);
  const rig: SceneRig = {
    scene,
    sun,
    hemi,
    bounce,
    shadow,
    caps,
    gi,
    sky: dome,
    night: 0, grey: 0,
    beam: new Color3(1, 1, 1),
    baseScale: 1, scale: 1, culling,
    setScale(k, camera) {
      const small = k < 0.99, was = last.length > 1;
      rig.scale = k = small ? k : 1;
      if (!fsr) { engine.setHardwareScalingLevel(1 / (dots() * k)); return; }
      inner.k = k;
      // the depth picture is measured apart from the rest
      const g = scene.geometryBufferRenderer as any; if (g) { g._ratioOrDimensions = k; g._multiRenderTarget.resize(g._getRenderTargetDimensions()); }
      if (last.length && small === was) return;
      for (const p of last) p.dispose(camera);
      last = [...(small ? [upscale(camera)] : []), ...finish(camera, () => (rig.scale < 1 ? 0.95 : sharpen)).map((p) => inner.full(p))];
    },
    relight(v, lamps) {
      gi?.start(v, { dir: [SUN.x, SUN.y, SUN.z], sun: [1.7, 1.52, 1.24], sky: [0.86, 0.94, 1.06], horizon: [0.9, 0.89, 0.86] }, lamps);
    },
    frameShadows(x, z, span) {
      centre.set(x, 2, z);
      if (!csm) {
        sun.shadowFrustumSize = Math.max(24, span + 6);
        bias(sun.shadowFrustumSize / shadow.mapSize);
      }
    },
    fitShadows(distance) {
      scene.fogStart = distance + 26;
      scene.fogEnd = distance + 190;
      // creases keep their weight on screen: a wider reach when the whole gym is in view
      if (occlusion) occlusion.radius = Math.min(2.3, Math.max(0.75, distance / 38));
      if (!csm) return;
      const g = shadow as CascadedShadowGenerator;
      const want = Math.min(420, distance * 1.45 + 30);
      if (Math.abs(g.shadowMaxZ - want) > want * 0.06) g.shadowMaxZ = want;
      bias(want / 6 / shadow.mapSize);
    },
    lighten(camera) {
      if (!traced.length) return false;
      for (const p of traced) p.dispose(camera);
      traced = [];
      return true;
    },
    setQuality(q, camera) {
      for (const p of [...last, ...traced]) p.dispose(camera);
      last = []; traced = [];
      rig.pipeline?.dispose();
      occlusion?.dispose(true);
      occlusion = undefined;
      const high = q === 'high', low = q === 'low';
      const pixels = low ? 1024 : handheld ? (high ? 2048 : 1536) : high ? 4096 : 2048;
      if (shadow.mapSize !== pixels) shadow.mapSize = pixels;
      if (csm) (shadow as CascadedShadowGenerator).numCascades = low ? 2 : 3;
      shadow.filteringQuality = high ? ShadowGenerator.QUALITY_HIGH : ShadowGenerator.QUALITY_MEDIUM;
      shadow.getShadowMap()!.refreshRate = low ? 2 : 1;
      rig.baseScale = Math.min(1, (low ? 1.3 : high ? 2 : 1.5) / dots(), low ? 0.8 : 1);
      engine.setHardwareScalingLevel(1 / dots()); inner.k = 1;
      if (!low && caps.ssao) {
        // one number for depth instead of four, and half precision for the facing
        if (caps.floatTargets) scene.enableGeometryBufferRenderer(1, Constants.TEXTUREFORMAT_DEPTH24_STENCIL8, { [GeometryBufferRenderer.DEPTH_TEXTURE_TYPE]: { textureType: Constants.TEXTURETYPE_FLOAT, textureFormat: Constants.TEXTUREFORMAT_R }, [GeometryBufferRenderer.NORMAL_TEXTURE_TYPE]: { textureType: Constants.TEXTURETYPE_HALF_FLOAT, textureFormat: Constants.TEXTUREFORMAT_RGBA } });
        occlusion = new SSAO2RenderingPipeline('ambient', scene, { ssaoRatio: high ? 0.75 : 0.5, blurRatio: high ? 1 : 0.5 }, [camera], true);
        occlusion.radius = 0.9;
        occlusion.samples = high ? 16 : 8;
        occlusion.totalStrength = 1.15;
        occlusion.base = 0.02;
        occlusion.maxZ = 420;
        occlusion.minZAspect = 0.5;
        occlusion.expensiveBlur = high;
        occlusion.textureSamples = high && !handheld ? 4 : 1;
      }
      traced = occlusion && caps.halfFloatTargets && !engine.isWebGPU ? bounceLight(scene, camera, high) : [];
      const p = new DefaultRenderingPipeline('Daylight', caps.halfFloatTargets, scene, [camera]);
      p.samples = Math.max(1, Math.min(4, caps.msaa)); // the upscaler needs clean edges to work from
      p.fxaaEnabled = true;
      p.bloomEnabled = !low;
      if (p.bloomEnabled) {
        p.bloomThreshold = 0.95;
        p.bloomWeight = 0.22;
        p.bloomKernel = 56;
        p.bloomScale = 0.5;
      }
      p.imageProcessingEnabled = true;
      p.imageProcessing.toneMappingEnabled = true;
      p.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL;
      p.imageProcessing.exposure = 1.1;
      p.imageProcessing.contrast = 1;
      rig.pipeline = p;
      sharpen = low ? 0.35 : 0.5; rig.setScale(rig.baseScale, camera);
    },
    setTimeOfDay(minute) {
      const ease = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
      // low golden sun early and late, high and clean through the middle of the day, then dusk
      const golden = Math.max(1 - ease(400, 560, minute), ease(960, 1090, minute));
      const night = Math.max(ease(1100, 1200, minute), 1 - ease(330, 400, minute));
      rig.night = night;
      const grey = rig.grey;
      const swing = Math.cos(Math.PI * Math.min(1, Math.max(0, (minute - 360) / 960)));
      sun.direction.set(SUN.x - 0.12 * swing, SUN.y + 0.3 * golden * (1 - night), SUN.z - 0.1 * swing).normalize();
      sun.position.copyFrom(centre).subtractInPlace(sun.direction.scale(80));
      const warm = Color3.Lerp(noon, new Color3(1, 0.7, 0.42), golden);
      // after dark the key is a faint cool moon; the gym lights itself
      sun.diffuse = Color3.Lerp(warm, new Color3(0.55, 0.7, 1), night);
      rig.beam = warm.scale((0.8 + 0.5 * golden) * (1 - night) * (1 - grey));
      sun.intensity = 3.15 * (1 - 0.12 * golden) * (1 - 0.9 * night) * (1 - 0.78 * grey);
      const L = (a: Color3, b: Color3, c: Color3) => Color3.Lerp(Color3.Lerp(a, b, golden), c, night);
      const dull = (c: Color3, to: Color3) => Color3.Lerp(c, to, grey * (1 - night) * 0.85);
      const haze = dull(L(new Color3(0.6, 0.71, 0.82), new Color3(0.82, 0.71, 0.61), new Color3(0.035, 0.055, 0.115)), new Color3(0.56, 0.61, 0.67));
      const top = dull(L(new Color3(0.13, 0.31, 0.66), new Color3(0.2, 0.32, 0.56), new Color3(0.008, 0.014, 0.045)), new Color3(0.36, 0.42, 0.5));
      dome.set(top, haze, L(new Color3(1, 0.9, 0.7), new Color3(1, 0.55, 0.22), new Color3(0.02, 0.03, 0.05)).scale(1 - 0.85 * grey * (1 - night)), sun.direction, (0.85 - 0.5 * night) * (1 - 0.3 * grey));
      if (gi) {
        const k = (0.7 - 0.07 * golden) * (1 - 0.12 * grey);
        const day: [number, number, number] = [k * (1 + 0.05 * golden - 0.05 * grey), k * (1 - 0.03 * golden), k * (1 - 0.1 * golden + 0.05 * grey)];
        gi.setTint([day[0] + (0.1 - day[0]) * night, day[1] + (0.125 - day[1]) * night, day[2] + (0.19 - day[2]) * night]);
        const lamp = 0.34 + Math.max(0.18 * golden, 0.24 * grey * (1 - night)) + 0.36 * night;
        gi.setLamps([lamp, lamp * (0.88 - 0.05 * night), lamp * (0.71 - 0.1 * night)]);
        room.lamps = Math.min(1, lamp / 0.68); room.wet = ground.wet * (1 - ground.snow);
        const up = L(new Color3(0.72, 0.77, 0.86), new Color3(0.58, 0.58, 0.66), new Color3(0.17, 0.205, 0.32));
        const down = L(new Color3(0.36, 0.36, 0.36), new Color3(0.36, 0.31, 0.27), new Color3(0.09, 0.09, 0.11));
        gi.setOpenAir([up.r, up.g, up.b], [down.r, down.g, down.b]);
        hemi.intensity = 0; bounce.intensity = 0;
      } else {
        hemi.intensity = 0.62 - night * 0.3;
        hemi.diffuse = Color3.Lerp(sky, new Color3(0.73, 0.82, 1), night);
        bounce.intensity = 0.32 * (1 - 0.7 * night);
      }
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
