import {
  SSAO2RenderingPipeline,
  Color3,
  Color4,
  DefaultRenderingPipeline,
  DirectionalLight,
  HemisphericLight,
  ImageProcessingConfiguration,
  Scene,
  ShadowGenerator,
  Vector3,
  type AbstractEngine,
  type Camera,
  type PostProcess,
} from '@babylonjs/core';
import { finish } from './finish';

export interface SceneRig {
  scene: Scene;
  sun: DirectionalLight;
  hemi: HemisphericLight;
  shadow: ShadowGenerator;
  pipeline?: DefaultRenderingPipeline;
  frameShadows(x: number, z: number, span: number): void;
  setQuality(q: 'low' | 'medium' | 'high', camera: Camera): void;
  setTimeOfDay(minute: number): void;
}

export function setupScene(engine: AbstractEngine): SceneRig {
  const scene = new Scene(engine);
  scene.skipPointerMovePicking = true;
  const hemi = new HemisphericLight('skylight', Vector3.Up(), scene);
  const sky = Color3.FromHexString('#D6E4F0');
  hemi.groundColor = Color3.FromHexString('#D8BFA0').scale(0.35 / 0.65);
  hemi.specular = Color3.Black();
  const sun = new DirectionalLight('sun', new Vector3(0.55, -1, -0.7).normalize(), scene);
  const noon = Color3.FromHexString('#FFF4E6');
  sun.shadowMinZ = 1;
  sun.shadowMaxZ = 155;
  sun.shadowFrustumSize = 35;
  const centre = new Vector3(10, 2, 8);
  const shadow = new ShadowGenerator(2048, sun);
  shadow.usePercentageCloserFiltering = true;
  shadow.darkness = 0.015;
  shadow.transparencyShadow = false;
  // Bias in the shadow pass is in clip units, normalBias in world metres.
  // Scale both with the light texel footprint, independent of the camera.
  function bias() {
    const texel = sun.shadowFrustumSize / shadow.mapSize;
    shadow.bias = (0.85 * texel) / (sun.shadowMaxZ - sun.shadowMinZ);
    shadow.normalBias = 1.55 * texel;
  }
  let occlusion: SSAO2RenderingPipeline | undefined;
  let last: PostProcess | undefined;
  const rig: SceneRig = {
    scene,
    sun,
    hemi,
    shadow,
    frameShadows(x, z, span) {
      centre.set(x, 2, z);
      sun.shadowFrustumSize = Math.max(24, span + 6);
      bias();
    },
    setQuality(q, camera) {
      last?.dispose(camera);
      rig.pipeline?.dispose();
      occlusion?.dispose(true);
      occlusion = undefined;
      const high = q === 'high',
        low = q === 'low';
      const pixels = high ? 4096 : 2048;
      if (shadow.mapSize !== pixels) shadow.mapSize = pixels;
      // Babylon uses optimized 5x5 / 3x3 hardware comparison kernels.
      shadow.filteringQuality = high ? ShadowGenerator.QUALITY_HIGH : ShadowGenerator.QUALITY_MEDIUM;
      shadow.getShadowMap()!.refreshRate = low ? 2 : 1;
      bias();
      engine.setHardwareScalingLevel((low ? 1.25 : 1) / Math.min(high ? 2 : 1.5, window.devicePixelRatio || 1));
      if (high && SSAO2RenderingPipeline.IsSupported) {
        occlusion = new SSAO2RenderingPipeline('ambient', scene, { ssaoRatio: 0.75, blurRatio: 1 }, [camera], true);
        occlusion.radius = 0.55;
        occlusion.samples = 16;
        occlusion.totalStrength = 1.1;
        occlusion.base = 0.02;
        occlusion.maxZ = 310;
        occlusion.expensiveBlur = true;
        occlusion.textureSamples = 4;
      }
      const p = new DefaultRenderingPipeline('Daylight', true, scene, [camera]);
      p.samples = low ? 1 : 4;
      p.fxaaEnabled = low;
      p.imageProcessingEnabled = true;
      p.imageProcessing.toneMappingEnabled = true;
      p.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
      p.imageProcessing.exposure = 1.59;
      p.imageProcessing.contrast = 1.02;
      rig.pipeline = p;
      last = finish(camera);
    },
    setTimeOfDay(minute) {
      const t = Math.min(1, Math.max(0, (minute - 360) / 960));
      const day = Math.sin(Math.PI * t);
      const night = Math.min(1, Math.max(0, (minute - 1170) / 100, (414 - minute) / 60));
      sun.direction.set(0.49 - 0.22 * Math.cos(Math.PI * t), -0.65 - 0.35 * day, -1.03).normalize();
      sun.position.copyFrom(centre).subtractInPlace(sun.direction.scale(77));
      sun.intensity = (1.18 + 0.77 * day) * (1 - 0.88 * night);
      sun.diffuse = Color3.Lerp(Color3.Lerp(new Color3(1, 0.76, 0.57), noon, day), sky, night);
      hemi.intensity = 0.65 - night * 0.09;
      hemi.diffuse = Color3.Lerp(sky, new Color3(0.73, 0.82, 1), night);
      scene.clearColor = Color4.FromColor3(Color3.Lerp(sky, new Color3(0.06, 0.08, 0.15), night));
    },
  };
  rig.setTimeOfDay(810);
  return rig;
}
