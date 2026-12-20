// Engine bootstrap: WebGPU when available (and not disabled), WebGL2 otherwise.
import { Engine, WebGPUEngine, type AbstractEngine } from '@babylonjs/core';

export async function createEngine(canvas: HTMLCanvasElement, prefer: 'auto' | 'webgl'): Promise<{ engine: AbstractEngine; kind: 'webgpu' | 'webgl2' | 'webgl' }> {
  const forceGL = prefer === 'webgl' || new URLSearchParams(location.search).has('webgl');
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
  const e = new Engine(canvas, true, { stencil: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' }, true);
  return { engine: e, kind: e.webGLVersion >= 2 ? 'webgl2' : 'webgl' };
}
