// Scene, lighting, shadows and post-processing.
import {
  Color3, Color4, CubeTexture, DefaultRenderingPipeline, DirectionalLight, HemisphericLight, ImageProcessingConfiguration,
  Scene, ShadowGenerator, Vector3, type AbstractEngine, type Camera, RawCubeTexture, Constants, SSAO2RenderingPipeline,
} from '@babylonjs/core';

export interface SceneRig {
  scene: Scene;
  sun: DirectionalLight;
  hemi: HemisphericLight;
  shadow: ShadowGenerator;
  pipeline?: DefaultRenderingPipeline;
  ssao?: SSAO2RenderingPipeline;
  setQuality(q: 'low' | 'medium' | 'high', camera: Camera): void;
  setTimeOfDay(minute: number): void;
}

/** A tiny procedural studio environment for PBR reflections. */
function makeEnv(scene: Scene) {
  const size = 32;
  const faces: Uint8Array[] = [];
  const top = [250, 244, 232], hor = [205, 200, 192], bot = [70, 66, 62];
  for (let f = 0; f < 6; f++) {
    const d = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let c: number[];
      if (f === 2) c = top; else if (f === 3) c = bot;
      else { const t = y / (size - 1); c = t < 0.5 ? hor.map((v, i) => v + (top[i] - v) * (0.5 - t) * 2 * 0.6) : hor.map((v, i) => v + (bot[i] - v) * (t - 0.5) * 2); }
      // bright light strips
      if (f === 2 && (x % 8 === 3) && y > 4 && y < size - 4) c = [255, 255, 255];
      const i = (y * size + x) * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
    faces.push(d);
  }
  const tex = new RawCubeTexture(scene, faces, size, Constants.TEXTUREFORMAT_RGBA, Constants.TEXTURETYPE_UNSIGNED_BYTE, false, false, Constants.TEXTURE_LINEAR_LINEAR);
  return tex;
}

export function setupScene(engine: AbstractEngine): SceneRig {
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.62, 0.68, 0.74, 1);
  scene.ambientColor = new Color3(0.3, 0.3, 0.3);
  scene.skipPointerMovePicking = true;
  scene.performancePriority = 0;
  try { scene.environmentTexture = makeEnv(scene); } catch (e) { console.warn('env', e); }
  scene.environmentIntensity = 0.9;
  void CubeTexture;

  const hemi = new HemisphericLight('hemi', new Vector3(0.2, 1, 0.1), scene);
  hemi.intensity = 0.75;
  hemi.diffuse = new Color3(1, 0.97, 0.92);
  hemi.groundColor = new Color3(0.42, 0.4, 0.38);
  hemi.specular = new Color3(0.1, 0.1, 0.1);

  const sun = new DirectionalLight('sun', new Vector3(-0.45, -1, -0.35).normalize(), scene);
  sun.position = new Vector3(40, 60, 40);
  sun.intensity = 2.4;
  sun.diffuse = new Color3(1, 0.95, 0.86);
  sun.shadowMinZ = 1; sun.shadowMaxZ = 160;
  sun.autoUpdateExtends = true;

  const shadow = new ShadowGenerator(2048, sun);
  shadow.usePercentageCloserFiltering = true;
  shadow.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  shadow.bias = 0.0008;
  shadow.normalBias = 0.02;
  shadow.darkness = 0.25;
  shadow.transparencyShadow = false;

  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  scene.imageProcessingConfiguration.exposure = 1.05;
  scene.imageProcessingConfiguration.contrast = 1.12;

  const rig: SceneRig = {
    scene, sun, hemi, shadow,
    setQuality(q, camera) {
      rig.pipeline?.dispose(); rig.pipeline = undefined;
      rig.ssao?.dispose(); rig.ssao = undefined;
      shadow.getShadowMap()!.refreshRate = q === 'low' ? 4 : 1;
      shadow.filteringQuality = q === 'high' ? ShadowGenerator.QUALITY_HIGH : ShadowGenerator.QUALITY_MEDIUM;
      engine.setHardwareScalingLevel(q === 'low' ? 1.4 / Math.min(2, window.devicePixelRatio || 1) : 1 / Math.min(q === 'high' ? 2 : 1.5, window.devicePixelRatio || 1));
      const p = new DefaultRenderingPipeline('pp', true, scene, [camera]);
      p.samples = q === 'low' ? 1 : 4;
      p.fxaaEnabled = q === 'low';
      p.bloomEnabled = q !== 'low';
      p.bloomThreshold = 0.85; p.bloomWeight = 0.25; p.bloomKernel = 48; p.bloomScale = 0.5;
      p.imageProcessingEnabled = true;
      p.imageProcessing.toneMappingEnabled = true;
      p.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
      p.imageProcessing.exposure = 1.05;
      p.imageProcessing.contrast = 1.12;
      p.imageProcessing.vignetteEnabled = true;
      p.imageProcessing.vignetteWeight = 1.6;
      p.imageProcessing.vignetteColor = new Color4(0.1, 0.08, 0.06, 0);
      p.sharpenEnabled = q === 'high';
      if (p.sharpenEnabled) p.sharpen.edgeAmount = 0.2;
      rig.pipeline = p;
      if (q === 'high') {
        try {
          const ssao = new SSAO2RenderingPipeline('ssao', scene, { ssaoRatio: 0.5, blurRatio: 0.5 }, [camera], true);
          ssao.radius = 1.2; ssao.totalStrength = 0.9; ssao.base = 0.15; ssao.samples = 12; ssao.maxZ = 120;
          rig.ssao = ssao;
        } catch (e) { console.warn('SSAO unavailable', e); }
      }
    },
    setTimeOfDay(minute) {
      // sun sweeps across the sky; evenings get warmer and dimmer, interiors stay lit
      const t = (minute - 6 * 60) / (16 * 60);
      const a = Math.PI * Math.min(1, Math.max(0, t));
      const elev = Math.sin(a);
      sun.direction = new Vector3(-Math.cos(a) * 0.8, -0.55 - elev * 0.6, -0.35).normalize();
      sun.intensity = 0.6 + elev * 1.9;
      const warm = 1 - elev;
      sun.diffuse = new Color3(1, 0.93 - warm * 0.2, 0.84 - warm * 0.35);
      hemi.intensity = 0.62 + elev * 0.18;
      let sky = new Color3(0.62, 0.68, 0.74).scale(0.4 + elev * 0.6).add(new Color3(0.25 * warm, 0.12 * warm, 0.05 * warm));
      // dusk → night: the sun fades, the sky turns deep blue, interiors rely on the LED strips
      const night = Math.min(1, Math.max(0, (minute - 19.5 * 60) / 100)) + Math.min(1, Math.max(0, (6.9 * 60 - minute) / 60));
      const k = Math.min(1, night);
      if (k > 0) {
        sun.intensity *= 1 - 0.85 * k;
        sun.diffuse = Color3.Lerp(sun.diffuse, new Color3(0.6, 0.7, 1), k);
        hemi.intensity = hemi.intensity * (1 - k) + 0.5 * k;
        sky = Color3.Lerp(sky, new Color3(0.05, 0.07, 0.12), k);
      }
      hemi.diffuse = Color3.Lerp(new Color3(1, 0.98, 0.95), new Color3(0.82, 0.86, 1), k);
      scene.clearColor = new Color4(sky.r, sky.g, sky.b, 1);
    },
  };
  return rig;
}
