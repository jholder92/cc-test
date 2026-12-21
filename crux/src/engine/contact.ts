import type { V3 } from '../util/math';
import { Color3, Mesh, StandardMaterial, VertexData, type TransformNode } from '@babylonjs/core';

// Soft vertex-alpha occlusion. All stamps on a surface share one draw.
export class Contact {
  private positions: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];
  point(x: number, y: number, z: number, alpha: number, white = false) {
    const c = white ? 1 : 0.007;
    this.colors.push(c, c, c, alpha);
    this.positions.push(x, y, z);
    return this.positions.length / 3 - 1;
  }
  strip(a: number, b: number, c: number, d: number) {
    this.indices.push(a, b, c, a, c, d);
  }
  oval(x: number, y: number, z: number, w: number, d: number, alpha: number, white = false) {
    const center = this.point(x, y, z, alpha, white);
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      this.point(x + w * Math.sin(a), y, z + d * Math.cos(a), 0, white);
      this.indices.push(center, center + i + 1, center + 1 + ((i + 1) % 16));
    }
  }
  // Follow the two tangent axes, including overhangs and folded panels.
  imprint(p: V3, right: V3, up: V3, w: number, h: number, alpha: number, white = false) {
    const center = this.point(p.x, p.y, p.z, alpha, white);
    for (let i = 0; i < 12; i++) {
      const x = w * Math.cos((i * Math.PI) / 6),
        y = h * Math.sin((i * Math.PI) / 6);
      this.point(p.x + right.x * x + up.x * y, p.y + right.y * x + up.y * y, p.z + right.z * x + up.z * y, 0, white);
      this.indices.push(center, center + i + 1, center + 1 + ((i + 1) % 12));
    }
  }
  build(root: TransformNode) {
    const scene = root.getScene();
    let m = scene.getMaterialByName('contact') as StandardMaterial | null;
    if (!m) {
      m = new StandardMaterial('contact', scene);
      m.disableLighting = true;
      m.backFaceCulling = false;
      m.emissiveColor = Color3.White();
      m.disableDepthWrite = true;
    }
    const mesh = new Mesh('occlusion', scene);
    const v = new VertexData();
    v.positions = this.positions;
    v.indices = this.indices;
    v.colors = this.colors;
    v.applyToMesh(mesh);
    mesh.hasVertexAlpha = true;
    mesh.material = m;
    mesh.isPickable = false;
    mesh.parent = root;
    return mesh;
  }
}
