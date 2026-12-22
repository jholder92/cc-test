// Engine bootstrap. The baked-light material plugin is GLSL and is what gives the gym
// its look, so WebGL2 is the default; ?webgpu opts in to WebGPU with flat ambient light.
import { packGeometry } from './device';
import { Engine, WebGPUEngine, type AbstractEngine } from '@babylonjs/core';

export async function createEngine(canvas: HTMLCanvasElement, prefer: 'auto' | 'webgl'): Promise<{ engine: AbstractEngine; kind: 'webgpu' | 'webgl2' | 'webgl' }> {
  const forceGL = prefer === 'webgl' || !new URLSearchParams(location.search).has('webgpu');
  if (!forceGL && 'gpu' in navigator) {
    try {
      const ok = await WebGPUEngine.IsSupportedAsync;
      if (ok) {
        const e = new WebGPUEngine(canvas, { antialias: true, stencil: true, adaptToDeviceRatio: true });
        await e.initAsync();
        return { engine: e, kind: 'webgpu' };
      }
    } catch (err) {
      console.warn('WebGPU init failed, falling back to WebGL', err);
    }
  }
  packGeometry();
  // the picture is smoothed before it reaches the canvas, so the canvas itself needn't pay for that again
  const e = new Engine(canvas, false, { stencil: true, preserveDrawingBuffer: true, powerPreference: 'high-performance', loseContextOnDispose: true }, true);
  return { engine: e, kind: e.webGLVersion >= 2 ? 'webgl2' : 'webgl' };
}
