// Floor maps: how busy or happy each part of the gym is, laid over the room as a
// soft coloured film just above the mats.
import { Color3, Constants, Mesh, MeshBuilder, RawTexture, StandardMaterial, Texture, type Scene } from '@babylonjs/core';
import { CELL, type Footfall, type MapKind } from '../sim/footfall';

type RGB = [number, number, number];
/** One hue getting stronger for amounts; two hues either side of clear for good and bad. */
export const RAMPS: Record<MapKind, { name: string; low: string; high: string; css: string; at: (v: number) => [RGB, number] }> = {
  busy: { name: 'Where people go', low: 'Quiet', high: 'Busy', css: 'linear-gradient(90deg,rgba(20,120,140,.08),rgb(20,120,140))', at: (v) => [[20, 120, 140], v * 0.85] },
  mood: { name: 'Mood', low: 'Fed up', high: 'Pleased', css: 'linear-gradient(90deg,rgb(212,74,30),rgba(200,200,200,.35),rgb(38,110,214))', at: (v) => (v < 0 ? [[212, 74, 30], Math.min(0.85, -v * 1.1)] : [[38, 110, 214], Math.min(0.85, v * 1.1)]) },
};
export class HeatMap {
  private mesh: Mesh | null = null; private tex: RawTexture | null = null; private t = 0; private kind: MapKind | null = null; private px = new Uint8Array(0);
  constructor(private scene: Scene) {}
  step(dt: number, air: Footfall, kind: MapKind | null) {
    if (!kind) { if (this.mesh) { this.mesh.dispose(false, true); this.tex?.dispose(); this.mesh = this.tex = null; this.kind = null; } return; }
    if (!this.mesh) {
      this.px = new Uint8Array(air.w * air.h * 4);
      this.tex = new RawTexture(this.px, air.w, air.h, Constants.TEXTUREFORMAT_RGBA, this.scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
      this.tex.wrapU = this.tex.wrapV = Texture.CLAMP_ADDRESSMODE; this.tex.hasAlpha = true;
      const m = new StandardMaterial('heatmap', this.scene); m.disableLighting = true; m.emissiveTexture = this.tex; m.opacityTexture = this.tex; m.emissiveColor = Color3.White(); m.diffuseColor = Color3.Black(); m.specularColor = Color3.Black(); m.backFaceCulling = false; m.disableDepthWrite = true;
      const g = this.mesh = MeshBuilder.CreateGround('heatmap', { width: air.w * CELL, height: air.h * CELL }, this.scene);
      g.position.set((air.w * CELL) / 2, 0.44, (air.h * CELL) / 2); g.material = m; g.isPickable = false; g.alphaIndex = 40; g.applyFog = false;
    }
    this.t -= dt; if (this.t > 0 && kind === this.kind) return; this.t = 0.5; this.kind = kind;
    for (let i = 0; i < air.w * air.h; i++) {
      const [c, a] = RAMPS[kind].at(air.value(kind, i)), own = air.owned(i);
      this.px[i * 4] = c[0]; this.px[i * 4 + 1] = c[1]; this.px[i * 4 + 2] = c[2]; this.px[i * 4 + 3] = own ? Math.round(a * 205) : 0;
    }
    this.tex!.update(this.px);
  }
}
