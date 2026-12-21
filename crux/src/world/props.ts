// Procedural furniture and fixtures. Each object type is modelled once from
// coloured primitives merged into a single vertex-coloured mesh, then drawn
// with instances, so even large gyms stay cheap to render.
import { Mesh, MeshBuilder, PBRMaterial, Color3, Scene, VertexBuffer, type InstancedMesh, type ShadowGenerator } from '@babylonjs/core';
import type { MatLib } from '../engine/materials';
import { OBJ_BY_ID } from '../content/objects';
import type { PlacedObject } from '../sim/types';
import { localToWorldXZ, rotYaw } from '../climbing/wallGeometry';

type C = [number, number, number];
const WOOD: C = [0.72, 0.53, 0.35], WOOD_D: C = [0.42, 0.29, 0.19], STEEL: C = [0.22, 0.23, 0.25], STEEL_L: C = [0.62, 0.64, 0.67], WHITE: C = [0.92, 0.92, 0.9];
const BRAND: C = [0.94, 0.45, 0.2], BLACK: C = [0.07, 0.07, 0.08], GLASS: C = [0.55, 0.7, 0.78], GREEN: C = [0.22, 0.45, 0.2], TEAL: C = [0.17, 0.44, 0.45];
const FABRIC: C = [0.28, 0.33, 0.42], FABRIC_W: C = [0.62, 0.38, 0.26], CHROME: C = [0.78, 0.79, 0.8], TILE: C = [0.86, 0.88, 0.88];

class PB {
  parts: Mesh[] = [];
  constructor(private scene: Scene) {}
  private col(m: Mesh, c: C, a = 1) {
    const n = m.getTotalVertices();
    const cols = new Float32Array(n * 4);
    const pos=m.getVerticesData('position')!;
    const color=Color3.FromArray(c).toLinearSpace();
    for (let i=0;i<n;i++) {
      const shade=1-0.39*Math.exp(-Math.max(0,pos[3*i+1])*5);
      cols.set([color.r*shade,color.g*shade,color.b*shade,a],4*i);
    }
    m.setVerticesData(VertexBuffer.ColorKind, cols);
    this.parts.push(m);
    return m;
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: C) {
    const m = MeshBuilder.CreateBox('p', { width: Math.abs(x1 - x0), height: Math.abs(y1 - y0), depth: Math.abs(z1 - z0) }, this.scene);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.bakeCurrentTransformIntoVertices();
    return this.col(m, c);
  }
  cyl(cx: number, cz: number, y0: number, y1: number, r: number, c: C, tess = 14, rTop?: number) {
    const m = MeshBuilder.CreateCylinder('p', { height: y1 - y0, diameterBottom: r * 2, diameterTop: (rTop ?? r) * 2, tessellation: tess }, this.scene);
    m.position.set(cx, (y0 + y1) / 2, cz);
    m.bakeCurrentTransformIntoVertices();
    return this.col(m, c);
  }
  /** horizontal cylinder along x */
  bar(x0: number, x1: number, y: number, z: number, r: number, c: C, tess = 10) {
    const m = MeshBuilder.CreateCylinder('p', { height: Math.abs(x1 - x0), diameter: r * 2, tessellation: tess }, this.scene);
    m.rotation.z = Math.PI / 2;
    m.position.set((x0 + x1) / 2, y, z);
    m.bakeCurrentTransformIntoVertices();
    return this.col(m, c);
  }
  sphere(x: number, y: number, z: number, r: number, c: C, sy = 1, seg = 8) {
    const m = MeshBuilder.CreateSphere('p', { diameter: r * 2, segments: seg }, this.scene);
    m.scaling.y = sy;
    m.position.set(x, y, z);
    m.bakeCurrentTransformIntoVertices();
    return this.col(m, c);
  }
  torus(x: number, y: number, z: number, d: number, t: number, c: C) {
    const m = MeshBuilder.CreateTorus('p', { diameter: d, thickness: t, tessellation: 16 }, this.scene);
    m.rotation.x = Math.PI / 2;
    m.position.set(x, y, z);
    m.bakeCurrentTransformIntoVertices();
    return this.col(m, c);
  }
  oval(x:number,y:number,z:number,w:number,h:number,d:number,color:C,tilt=0,yaw=0) {
    const m=MeshBuilder.CreateSphere('detail',{segments:5,diameterX:w,diameterY:h,diameterZ:d},this.scene);
    m.position.set(x,y,z); m.rotation.set(tilt,yaw,0); m.bakeCurrentTransformIntoVertices();
    this.col(m,color);
  }
  chair(x: number, z: number, yaw: number, seatH = 0.46, c: C = STEEL, seat: C = WOOD) {
    // simple chair facing yaw (0 = +z), positioned around (x,z)
    const s = new PB(this.scene);
    s.box(-0.22, seatH - 0.04, -0.22, 0.22, seatH, 0.2, seat);
    s.box(-0.22, seatH, -0.24, 0.22, seatH + 0.42, -0.2, seat);
    for (const [lx, lz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.17], [0.19, 0.17]]) s.cyl(lx, lz, 0, seatH - 0.04, 0.016, c, 6);
    for (const m of s.parts) {
      m.rotation.y = yaw; m.position.set(x, 0, z);
      m.bakeCurrentTransformIntoVertices();
      this.parts.push(m);
    }
  }
  build(name: string) {
    const m = Mesh.MergeMeshes(this.parts, true, true, undefined, false, false)!;
    m.name = name;
    return m;
  }
}

function model(pb: PB, id: string) {
  const d = OBJ_BY_ID[id];
  const W = d.w, D = d.d;
  switch (id) {
    case 'desk': {
      // front counter with brand panel; staff side behind
      pb.box(0.05, 0, 1.0, W - 0.05, 1.02, 1.85, WOOD_D);
      for(let x=0.06;x<W-0.18;x+=0.14)pb.box(x,0.12,1.84,x+0.134,0.998,1.9,WOOD);
      pb.box(0.12,1.08,1.38,0.65,1.43,1.435,STEEL);
      pb.box(0.31,1.08,1.29,0.46,1.24,1.4,BLACK);
      pb.cyl(W-0.28,1.23,1.08,1.25,0.09,WHITE,12,0.116);
      for(let j=0;j<7;j++)pb.oval(W-0.28,1.31,1.23,0.07,0.27,0.05,GREEN,0.7,j*2.4);
      pb.box(0, 1.02, 0.95, W, 1.08, 1.95, WOOD);
      pb.box(0.2, 0.72, 0.6, W - 0.2, 0.76, 1.0, WOOD_D);
      pb.box(0.9, 0.76, 0.75, 1.35, 1.1, 0.79, BLACK); pb.box(1.05, 0.76, 0.8, 1.2, 0.8, 0.9, BLACK);
      pb.box(2.0, 1.08, 1.5, 2.3, 1.13, 1.7, BLACK);
      pb.box(0.15, 0, 0.05, 0.6, 1.0, 0.45, WOOD_D); // cabinet
      pb.cyl(2.5, 1.7, 1.08, 1.2, 0.05, CHROME); // bell
      break;
    }
    case 'kiosk':
      pb.box(0.32, 0, 0.32, 0.68, 0.06, 0.68, STEEL);
      pb.box(0.45, 0.06, 0.45, 0.55, 1.05, 0.55, STEEL);
      pb.box(0.25, 1.0, 0.42, 0.75, 1.42, 0.5, BLACK);
      pb.box(0.28, 1.03, 0.5, 0.72, 1.39, 0.51, [0.25, 0.55, 0.85]);
      break;
    case 'shoe_rack': {
      pb.box(0.05, 0, 0.1, W - 0.05, 1.72, 0.14, WOOD_D);
      pb.box(0.04,1.72,0.08,W-0.04,1.76,0.61,WOOD);
      for (const x of [0.05, W - 0.1]) pb.box(x, 0, 0.1, x + 0.05, 1.72, 0.6, WOOD_D);
      for (let k = 0; k < 4; k++) {
        const y = 0.2 + k * 0.38;
        pb.box(0.1, y, 0.14, W - 0.1, y + 0.03, 0.58, WOOD);
        for (let i = 0; i < 6; i++) {
          const cc: C = [[0.85, 0.2, 0.2], [0.2, 0.5, 0.85], [0.95, 0.75, 0.2], [0.2, 0.2, 0.2], [0.3, 0.7, 0.35]][(i + k) % 5] as C;
          const x=0.235+i*0.298;
          pb.box(x-0.145,y,0.14,x-0.123,y+0.38,0.58,WOOD);
          for(const dx of [-0.06,0.06]){
            pb.oval(x+dx,y+0.069,0.38,0.116,0.071,0.31,BLACK);
            pb.oval(x+dx,y+0.108,0.35,0.112,0.098,0.234,cc);
          }
        }
      }
      break;
    }
    case 'plant':
      pb.cyl(0.5, 0.5, 0, 0.42, 0.2, [0.85, 0.83, 0.78], 14, 0.24);
      pb.cyl(0.5, 0.5, 0.42, 0.44, 0.22, [0.25, 0.18, 0.12]);
      for(let i=0;i<17;i++){
        const a=i*2.4, t=i/17, r=0.19-0.12*t;
        pb.oval(0.5+Math.sin(a)*r,0.61+t*0.6,0.5+Math.cos(a)*r,0.159,0.54,0.051,
          i%2?GREEN:[0.44,0.61,0.24],1.03-t*0.69,a);
      }
      pb.cyl(0.5, 0.5, 0.44, 1.1, 0.025, WOOD_D, 6);
      break;
    case 'mural': {
      pb.box(0.05, 0.3, 0.05, W - 0.05, 2.9, 0.12, [0.95, 0.9, 0.8]);
      const cols: C[] = [[0.18, 0.3, 0.45], [0.94, 0.45, 0.2], [0.95, 0.75, 0.25], [0.2, 0.55, 0.5]];
      for (let i = 0; i < 5; i++) {
        const x = 0.2 + i * 0.55;
        pb.box(x, 0.4, 0.12, x + 0.6, 0.6 + ((i * 37) % 7) * 0.28, 0.14, cols[i % 4]);
      }
      pb.box(0.15, 2.3, 0.12, W - 0.15, 2.45, 0.14, BLACK);
      break;
    }
    case 'trophy':
      pb.box(0.05, 0, 0.1, W - 0.05, 0.8, 0.6, WOOD_D);
      pb.box(0.05, 0.8, 0.1, W - 0.05, 1.9, 0.6, GLASS);
      for (let i = 0; i < 4; i++) { pb.cyl(0.35 + i * 0.43, 0.35, 0.82, 1.0 + (i % 2) * 0.12, 0.06, [0.95, 0.75, 0.25], 10, 0.09); }
      pb.box(0.05, 1.9, 0.1, W - 0.05, 1.95, 0.6, WOOD_D);
      break;
    case 'bench':
      pb.box(0.05, 0.4, 0.3, W - 0.05, 0.45, 0.72, WOOD);
      for (const x of [0.15, W - 0.2]) pb.box(x, 0, 0.35, x + 0.05, 0.4, 0.67, STEEL);
      pb.box(0.05, 0.95, 0.02, W - 0.05, 1.7, 0.08, WOOD_D);
      for (let i = 0; i < 4; i++) pb.cyl(0.3 + i * 0.47, 0.12, 1.5, 1.54, 0.025, CHROME, 6);
      break;
    case 'lockers': {
      pb.box(0.02, 0, 0.02, W - 0.02, 1.95, 0.52, [0.3, 0.33, 0.38]);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) {
        const x = 0.06 + c * 0.48, y = 0.06 + r * 0.63;
        pb.box(x, y, 0.52, x + 0.44, y + 0.58, 0.54, r === 1 ? TEAL : [0.24, 0.52, 0.6]);
        pb.box(x + 0.34, y + 0.25, 0.54, x + 0.38, y + 0.33, 0.56, CHROME);
      }
      break;
    }
    case 'shower':
      pb.box(0, 0, 0, 1, 0.04, 2, TILE);
      pb.box(0, 0, 0, 0.05, 2.1, 1.6, TILE); pb.box(0.95, 0, 0, 1, 2.1, 1.6, TILE); pb.box(0, 0, 0, 1, 2.1, 0.05, TILE);
      pb.box(0.05, 0.1, 1.55, 0.95, 2.0, 1.58, GLASS);
      pb.cyl(0.5, 0.25, 1.9, 1.95, 0.1, CHROME);
      break;
    case 'toilet':
      pb.box(0, 0.12, 0, 0.04, 2.0, 1.6, [0.75, 0.78, 0.8]); pb.box(0.96, 0.12, 0, 1, 2.0, 1.6, [0.75, 0.78, 0.8]);
      pb.box(0, 0.12, 0, 1, 2.0, 0.04, TILE);
      pb.box(0.04, 0.12, 1.56, 0.5, 2.0, 1.6, [0.68, 0.72, 0.76]); // half-open door
      pb.cyl(0.5, 0.35, 0, 0.42, 0.2, WHITE, 16); pb.box(0.3, 0.42, 0.05, 0.7, 0.8, 0.22, WHITE);
      break;
    case 'sink':
      pb.box(0.02, 0.78, 0.05, W - 0.02, 0.86, 0.6, [0.2, 0.22, 0.25]);
      pb.box(0.1, 0, 0.1, W - 0.1, 0.78, 0.5, WOOD_D);
      for (const x of [0.5, 1.5]) { pb.cyl(x, 0.32, 0.8, 0.87, 0.18, WHITE); pb.cyl(x, 0.1, 0.86, 1.05, 0.02, CHROME, 6); }
      pb.box(0.1, 1.15, 0.02, W - 0.1, 1.95, 0.05, [0.75, 0.82, 0.86]);
      break;
    case 'fountain':
      pb.box(0.3, 0, 0.1, 0.7, 0.95, 0.5, STEEL_L);
      pb.box(0.25, 0.95, 0.1, 0.75, 1.0, 0.58, CHROME);
      pb.cyl(0.5, 0.45, 1.0, 1.08, 0.02, CHROME, 6);
      pb.box(0.32, 1.0, 0.1, 0.68, 1.6, 0.18, [0.3, 0.6, 0.85]);
      break;
    case 'cafe_counter': {
      pb.box(0.05, 0, 1.05, W - 0.05, 1.05, 1.9, [0.36,0.47,0.4]);
      pb.box(0.05, 1.05, 1.0, W - 0.05, 1.1, 1.95, [0.85,0.7,0.52]);
      // Fluted island counter, espresso machine and grinder.
      for(let i=0;i<24;i++) {
        const x=0.07+i*(W-0.14)/24;
        pb.box(x,0.08,1.9,x+0.018,1.05,1.921,[0.32,0.414,0.35]);
      }
      pb.box(0.08,0.07,1.916,W-0.08,0.12,1.944,WOOD_D);
      pb.box(1.47,1.1,1.2,2.59,1.19,1.85,STEEL);
      pb.box(1.5,1.16,1.29,2.56,1.52,1.45,STEEL_L);
      pb.box(1.46,1.43,1.26,2.6,1.64,1.82,CHROME);
      pb.box(1.5,1.46,1.815,2.56,1.59,1.84,STEEL);
      for(const x of [1.74,2.33]){
        pb.cyl(x,1.68,1.38,1.43,0.087,STEEL);
        pb.bar(x-0.04,x+0.17,1.4,1.716,0.02,BLACK);
        pb.cyl(x,1.68,1.19,1.31,0.048,WHITE,16,0.07);
        pb.cyl(x,1.68,1.31,1.312,0.056,WOOD_D);
        pb.sphere(x,1.52,1.836,0.038,CHROME);
      }
      for(let i=0;i<6;i++)pb.cyl(1.59+i*0.168,1.43,1.643,1.72,0.059,WHITE,12,0.039);
      pb.cyl(1.08,1.53,1.1,1.42,0.105,STEEL);
      pb.cyl(1.08,1.53,1.42,1.62,0.074,WOOD_D,16,0.143);
      pb.cyl(1.08,1.53,1.62,1.65,0.15,BLACK);
      for(const x of [0.4,0.63,3.18])pb.cyl(x,1.56,1.1,1.26,0.057,WHITE,12,0.08);
      pb.box(0.05,0,0.05,W-0.05,0.87,0.41,[0.39,0.49,0.415]);
      pb.box(0.025,0.87,0.01,W-0.025,0.93,0.45,WOOD);
      break;
    }
    case 'vending':
      pb.box(0.05, 0, 0.05, 0.95, 1.85, 0.75, [0.75, 0.15, 0.15]);
      pb.box(0.12,0.6,0.75,0.7,1.75,0.77,STEEL);
      for(let i=0;i<4;i++) pb.box(0.13,0.65+i*0.27,0.77,0.7,0.678+i*0.27,0.806,STEEL_L);
      pb.box(0.16,0.19,0.75,0.83,0.41,0.781,BLACK);
      pb.box(0.76,1.26,0.776,0.89,1.37,0.793,TEAL);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) pb.box(0.16 + c * 0.13, 0.68 + r * 0.27, 0.77, 0.25 + c * 0.13, 0.85 + r * 0.27, 0.795, [[0.9, 0.2, 0.2], [0.2, 0.6, 0.9], [0.95, 0.8, 0.2], [0.3, 0.8, 0.4]][(r + c) % 4] as C);
      pb.box(0.75, 0.9, 0.75, 0.9, 1.4, 0.78, BLACK);
      break;
    case 'table':
      pb.cyl(1, 1, 0.72, 0.76, 0.48, WOOD, 20);
      pb.cyl(1, 1, 0, 0.72, 0.04, STEEL, 8); pb.cyl(1, 1, 0, 0.03, 0.25, STEEL, 12);
      pb.chair(1, 0.2, 0); pb.chair(1, 1.8, Math.PI); pb.chair(0.2, 1, Math.PI / 2); pb.chair(1.8, 1, -Math.PI / 2);
      break;
    case 'sofa':
      pb.box(0.05, 0.12, 0.08, W - 0.05, 0.42, 0.85, FABRIC_W);
      pb.box(0.05, 0.42, 0.05, W - 0.05, 0.85, 0.28, FABRIC_W);
      pb.box(0.0, 0.12, 0.05, 0.18, 0.62, 0.88, FABRIC_W); pb.box(W - 0.18, 0.12, 0.05, W, 0.62, 0.88, FABRIC_W);
      for (let i = 0; i < 3; i++) pb.box(0.22 + i * 0.86, 0.42, 0.3, 1.04 + i * 0.86, 0.5, 0.82, [0.68, 0.42, 0.29]);
      for (const [x, z] of [[0.1, 0.12], [W - 0.1, 0.12], [0.1, 0.8], [W - 0.1, 0.8]]) pb.cyl(x, z, 0, 0.12, 0.03, BLACK, 6);
      break;
    case 'bleacher':
      for (let t = 0; t < 3; t++) {
        pb.box(0, 0, 0.1 + t * 0.9, W, 0.45 * (t + 1), 1.0 + t * 0.9, [0.35, 0.37, 0.4]);
        pb.box(0.05, 0.45 * (t + 1), 0.15 + t * 0.9, W - 0.05, 0.45 * (t + 1) + 0.04, 0.6 + t * 0.9, [0.2, 0.45, 0.75]);
      }
      pb.bar(0, W, 1.75, D - 0.05, 0.025, STEEL_L);
      break;
    case 'shop_shelf':
      pb.box(0.05, 0, 0.05, W - 0.05, 1.9, 0.12, WOOD_D);
      for (let k = 0; k < 4; k++) {
        const y = 0.25 + k * 0.42;
        pb.box(0.08, y, 0.12, W - 0.08, y + 0.03, 0.5, WHITE);
        for (let i = 0; i < 5; i++) pb.box(0.15 + i * 0.36, y + 0.03, 0.18, 0.4 + i * 0.36, y + 0.12 + (i % 2) * 0.12, 0.45, [[0.9, 0.3, 0.2], [0.2, 0.3, 0.6], [0.95, 0.85, 0.3], [0.2, 0.6, 0.4], [0.1, 0.1, 0.1]][(i + k) % 5] as C);
      }
      break;
    case 'shop_counter':
      pb.box(0.05, 0, 0.1, W - 0.05, 1.0, 0.8, WOOD);
      pb.box(0.0, 1.0, 0.05, W, 1.05, 0.85, [0.2, 0.2, 0.22]);
      pb.box(1.3, 1.05, 0.25, 1.7, 1.3, 0.5, BLACK);
      pb.box(0.1, 0.15, 0.8, W - 0.1, 0.9, 0.82, [0.15, 0.55, 0.4]);
      break;
    case 'fingerboard': {
      // Both tiers stay inside the existing 2 m training footprint.
      // The usable lower rail retains the original hang target at 2.25 m.
      for(const x of [0.08,1.92])for(const z of [0.12,1.84]){
        pb.box(x-0.063,0,z-0.063,x+0.063,4.89,z+0.063,WOOD_D);
        pb.box(x-0.074,0,z-0.074,x+0.074,0.19,z+0.074,STEEL);
      }
      for(const x of [0.08,1.92]){
        pb.box(x-0.046,3.39,0.08,x+0.046,3.46,1.88,WOOD);
        pb.box(x-0.058,4.83,0.08,x+0.058,4.96,1.88,WOOD_D);
      }
      for(const z of [0.12,1.84]){
        for(const y of [2.43,4.83])pb.box(0,y,z-0.071,W,y+0.13,z+0.071,WOOD_D);
        for(const y of [2.97,3.39])pb.box(0.05,y,z-0.035,1.95,y+0.075,z+0.035,WOOD);
        pb.box(0.95,2.5,z-0.04,1.04,3.45,z+0.04,WOOD_D);
      }
      for(let i=0;i<12;i++)pb.box(0.01,2.54,0.055+i*0.154,1.99,2.64,0.202+i*0.154,WOOD);
      for(let i=0;i<10;i++) pb.bar(0.125,1.87,0.31+0.226*i,0.125,0.033,WOOD);
      for(const y of [0,2.53]){
        pb.box(0.08,2.29+y,0.565,1.92,2.445+y,0.715,WOOD_D);
        pb.box(0.3,2.048+y,0.628,1.70,2.34+y,0.757,[0.85,0.68,0.47]);
        for(let j=0;j<3;j++) for(let i=0;i<5;i++){
          const x=0.448+0.277*i;
          pb.oval(x,2.1+y+0.088*j,0.763,0.206,0.048,0.018,WOOD_D);
        }
      }
      pb.box(0.2,0,0.37,1.8,0.04,1.71,FABRIC);
      break;
    }
    case 'pullup':
      for (const x of [0.1, W / 2 - 0.04, W - 0.18]) pb.box(x, 0, 0.9, x + 0.08, 2.6, 1.0, STEEL);
      pb.bar(0.1, W - 0.1, 2.35, 0.95, 0.025, CHROME);
      pb.torus(2.0, 1.9, 0.95, 0.2, 0.03, BLACK); pb.torus(2.5, 1.9, 0.95, 0.2, 0.03, BLACK);
      pb.box(0, 0, 0.2, W, 0.03, 1.8, [0.15, 0.15, 0.16]);
      break;
    case 'weights':
      pb.box(0.4, 0, 0.6, 1.3, 0.45, 1.4, BLACK); pb.box(0.4, 0.45, 0.6, 1.3, 0.52, 1.4, [0.6, 0.15, 0.15]);
      pb.box(1.8, 0, 0.1, 2.9, 0.8, 0.5, STEEL);
      for (let i = 0; i < 5; i++) { pb.bar(1.85 + i * 0.2, 2.0 + i * 0.2, 0.86, 0.3, 0.05, BLACK, 8); }
      for (let i = 0; i < 3; i++) pb.sphere(2.0 + i * 0.35, 0.12, 1.4, 0.12, [0.15, 0.15, 0.15]);
      pb.box(0, 0, 0, W, 0.02, D, [0.17, 0.17, 0.18]);
      break;
    case 'stretch_mat':
      pb.box(0.1, 0, 0.2, 0.9, 0.03, 1.8, [0.25, 0.45, 0.7]); pb.box(1.1, 0, 0.2, 1.9, 0.03, 1.8, [0.7, 0.3, 0.35]);
      pb.cyl(1.0, 0.1, 0, 0.15, 0.075, [0.2, 0.2, 0.2], 10);
      break;
    case 'recovery':
      pb.box(0.4, 0, 0.3, 1.6, 0.42, 1.4, BLACK); pb.box(0.45, 0.42, 0.2, 1.55, 1.2, 0.45, BLACK);
      pb.box(0.35, 0.42, 0.4, 0.5, 0.75, 1.3, [0.3, 0.3, 0.32]); pb.box(1.5, 0.42, 0.4, 1.65, 0.75, 1.3, [0.3, 0.3, 0.32]);
      pb.box(0.6, 0, 1.4, 1.4, 0.3, 1.9, BLACK);
      break;
    case 'staff_table':
      pb.box(0.4, 0.72, 0.5, 1.6, 0.76, 1.5, WHITE); for (const [x, z] of [[0.5, 0.6], [1.5, 0.6], [0.5, 1.4], [1.5, 1.4]]) pb.cyl(x, z, 0, 0.72, 0.025, STEEL, 6);
      pb.chair(1, 0.2, 0); pb.chair(1, 1.8, Math.PI);
      pb.cyl(0.8, 1.0, 0.76, 0.86, 0.04, WHITE); pb.cyl(1.25, 1.1, 0.76, 0.86, 0.04, BRAND);
      break;
    case 'office_desk':
      pb.box(0.1, 0.72, 0.8, 1.9, 0.76, 1.6, WOOD); pb.box(0.15, 0, 0.85, 0.2, 0.72, 1.55, STEEL); pb.box(1.8, 0, 0.85, 1.85, 0.72, 1.55, STEEL);
      pb.box(0.7, 0.76, 1.35, 1.3, 1.15, 1.38, BLACK); pb.box(0.95, 0.76, 1.38, 1.05, 0.95, 1.45, BLACK);
      pb.box(0.75, 0.76, 1.0, 1.2, 0.78, 1.15, [0.2, 0.2, 0.2]);
      pb.chair(1, 0.4, 0, 0.46, BLACK, BLACK);
      break;
    case 'hold_rack':
      pb.box(0.05, 0, 0.05, W - 0.05, 1.9, 0.1, STEEL);
      for (let k = 0; k < 4; k++) {
        const y = 0.15 + k * 0.45;
        pb.box(0.05, y, 0.1, W - 0.05, y + 0.03, 0.62, STEEL_L);
        for (let i = 0; i < 7; i++) pb.sphere(0.2 + i * 0.26, y + 0.1, 0.35, 0.09 + (i % 3) * 0.02, [[0.85, 0.2, 0.2], [0.2, 0.5, 0.85], [0.95, 0.8, 0.2], [0.3, 0.7, 0.35], [0.6, 0.3, 0.8], [0.95, 0.5, 0.2], [0.1, 0.1, 0.1]][(i + k) % 7] as C, 0.6, 6);
      }
      break;
    case 'washer':
      pb.box(0.2, 0, 0.3, 1.8, 1.3, 1.7, STEEL_L);
      pb.cyl(1.0, 1.7, 0.4, 0.95, 0.35, [0.3, 0.35, 0.4], 18);
      pb.box(0.3, 1.1, 1.7, 0.8, 1.25, 1.72, BLACK);
      break;
    case 'first_aid':
      pb.box(0.45, 0, 0.1, 0.55, 1.2, 0.2, STEEL);
      pb.box(0.2, 1.2, 0.05, 0.8, 1.75, 0.3, [0.15, 0.6, 0.3]);
      pb.box(0.45, 1.33, 0.3, 0.55, 1.62, 0.31, WHITE); pb.box(0.36, 1.43, 0.3, 0.64, 1.52, 0.31, WHITE);
      break;
    case 'rope_store':
      pb.box(0.05, 0, 0.05, W - 0.05, 2.0, 0.1, WOOD_D);
      for (let i = 0; i < 5; i++) { pb.cyl(0.25 + i * 0.37, 0.2, 1.6, 1.66, 0.02, CHROME, 6); pb.torus(0.25 + i * 0.37, 1.35, 0.25, 0.3, 0.04, [[0.9, 0.3, 0.2], [0.2, 0.4, 0.85], [0.2, 0.2, 0.2], [0.95, 0.75, 0.2], [0.3, 0.7, 0.4]][i] as C); }
      pb.box(0.1, 0, 0.1, W - 0.1, 0.5, 0.6, WOOD);
      for (let i = 0; i < 3; i++) pb.cyl(0.4 + i * 0.6, 0.35, 0.5, 0.68, 0.22, [0.85 - i * 0.2, 0.3 + i * 0.15, 0.25 + i * 0.25], 14);
      break;
    case 'softplay':
      pb.box(0, 0, 0, W, 0.08, D, [0.95, 0.75, 0.25]);
      pb.box(0.2, 0.08, 0.2, 1.2, 0.6, 1.2, [0.2, 0.55, 0.85]); pb.box(1.3, 0.08, 0.3, 2.0, 0.4, 1.0, [0.9, 0.3, 0.3]);
      pb.box(0.3, 0.08, 1.8, 2.7, 0.3, 2.6, [0.3, 0.75, 0.4]);
      pb.cyl(2.3, 0.6, 0.08, 1.0, 0.35, [0.9, 0.45, 0.2], 14);
      pb.box(2.0, 0.08, 1.2, 2.8, 0.15, 1.6, [0.6, 0.3, 0.8]);
      break;
    default:
      pb.box(0.05, 0, 0.05, W - 0.05, 0.9, D - 0.05, [0.6, 0.6, 0.6]);
  }
}

export class PropRenderer {
  private src = new Map<string, Mesh>();
  private inst = new Map<number, InstancedMesh>();
  private mat: PBRMaterial;
  private sig = new Map<number, string>();
  constructor(private scene: Scene, private shadow: ShadowGenerator, mats:MatLib) {
    this.mat = mats.get('joinery');
  }
  source(type: string) {
    let s = this.src.get(type);
    if (!s) {
      const pb = new PB(this.scene);
      model(pb, type);
      s = pb.build('prop_' + type);
      s.material = this.mat;
      s.receiveShadows = true;
      s.isPickable = true;
      s.setEnabled(false);

      this.src.set(type, s);
    }
    return s;
  }
  sync(objs: PlacedObject[]) {
    const keep = new Set<number>();
    for (const o of objs) {
      keep.add(o.id);
      const sig = `${o.type}|${o.x}|${o.z}|${o.rot}`;
      let m = this.inst.get(o.id);
      if (m && this.sig.get(o.id) === sig) continue;
      if (!m) {
        m = this.source(o.type).createInstance('obj' + o.id);
        m.metadata = { kind: 'object', id: o.id };
        m.isPickable = true;
        this.shadow.addShadowCaster(m,false);
        this.inst.set(o.id, m);
      }
      const def = OBJ_BY_ID[o.type];
      const p = localToWorldXZ({ x: o.x, z: o.z, rot: o.rot, w: def.w, d: def.d }, 0, 0);
      m.position.set(p.x, 0, p.z);
      m.rotation.y = rotYaw(o.rot);
      m.setEnabled(true);
      this.sig.set(o.id, sig);
    }
    for (const [id, m] of this.inst) if (!keep.has(id)) { m.dispose(); this.inst.delete(id); this.sig.delete(id); }
  }
  mesh(id: number) { return this.inst.get(id); }
  /** Ghost preview mesh (non-instanced clone). */
  ghost(type: string) {
    const g = this.source(type).clone('ghost_' + type, null, true)!;
    g.setEnabled(true);
    g.isPickable = false;
    return g;
  }
}

// One merged street prop, parked outside the buildable footprint.
export function doubleDecker(scene:Scene,mats:MatLib) {
  const pb=new PB(scene);
  const paint:C=[0.79,0.135,0.105], pane:C=[0.19,0.255,0.302];
  const belt:C=[0.94,0.81,0.61];
  pb.box(-1.16,0.34,-4.68,1.16,4.05,4.68,paint);
  pb.box(-1.09,4.05,-4.61,1.09,4.17,4.61,paint);
  pb.box(-0.96,4.17,-4.48,0.96,4.24,4.48,paint);
  for(const d of [-1,1]){
    for(const z of [-2.94,2.93]) {
      pb.bar(1.057*d,1.197*d,0.463,z,0.464,BLACK,18);
      pb.bar(1.196*d,1.21*d,0.463,z,0.267,STEEL_L,16);
      pb.bar(1.209*d,1.217*d,0.463,z,0.158,STEEL,16);
    }
    const side=(y:number,h:number,z:number,l:number,c:C,offset=0)=>{
      pb.box(d*(1.157+offset),y,z,d*(1.173+offset),y+h,z+l,c);
    };
    for(const y of [1.03,2.83]){
      side(y,1.052,-4.48,8.96,STEEL);
      for(let j=0;j<8;j++)side(y+0.07,0.92,-4.41+1.116*j,1.031,pane,0.015);
    }
    side(2.58,0.067,-4.62,9.24,belt);
    side(0.47,1.62,3.46,1.06,BLACK,0.024);
    for(const z of [3.53,4.03])side(0.63,1.36,z,0.43,pane,0.039);
    const end=(x:number,y:number,w:number,h:number,c:C,offset=0)=>{
      pb.box(x,y,d*(4.676+offset),x+w,y+h,d*(4.707+offset),c);
    };
    end(-1.12,0.36,2.24,0.17,STEEL);
    for(const y of [1.04,2.83]){
      end(-1.07,y,2.14,1.075,BLACK);
      for(const x of [-1.01,0.025]) end(x,y+0.058,0.984,0.957,pane,0.028);
    }
    end(-0.76,2.19,1.52,0.35,BLACK);
    end(-0.62,2.34,0.82,0.049,belt,0.032);
    end(-0.62,2.26,0.45,0.038,belt,0.032);
    for(const x of [-0.94,0.74]) end(x,0.69,0.2,0.13,d>0?WHITE:BRAND);
    end(-0.25,0.58,0.5,0.129,belt);
  }
  const bus=pb.build('Hackney bus');
  bus.material=mats.get('joinery');
  bus.isPickable=false;
  bus.receiveShadows=true;
  return bus;
}
