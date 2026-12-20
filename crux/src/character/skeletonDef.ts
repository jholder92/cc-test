import { V3 } from '../util/math';

/** Bone indices of the shared human rig. */
export const enum B {
  root = 0, pelvis, spine, chest, neck, head,
  clavL, armL, foreL, handL,
  clavR, armR, foreR, handR,
  thighL, shinL, footL,
  thighR, shinR, footR,
}
export const BONE_COUNT = 20;
export const BONE_NAMES = [
  'root', 'pelvis', 'spine', 'chest', 'neck', 'head',
  'clavL', 'armL', 'foreL', 'handL', 'clavR', 'armR', 'foreR', 'handR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR',
];
export const PARENT: number[] = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 1, 14, 15, 1, 17, 18];

export interface BodyParams {
  height: number;      // metres
  female: boolean;
  build: number;       // 0 slim .. 1 heavy
  muscle: number;      // 0..1
  shoulder: number;    // width factor ~1
  hip: number;         // width factor ~1
  ape: number;         // arm span factor (ape index) 0.96..1.07
  legRatio: number;    // leg length factor ~1
  headScale: number;   // >1 for children
  age: number;
}

/** Joint layout for a given body. Returns bone head positions and tips. */
export interface JointLayout {
  joints: V3[];        // per bone head (model space, rest pose)
  handTipL: V3; handTipR: V3; toeL: V3; toeR: V3; headTop: V3; headCenter: V3;
  scaleY: number; scaleW: number;
}

export function computeJoints(p: BodyParams): JointLayout {
  const s = p.height / 1.75;
  const hs = Math.pow(s, 0.55) * p.headScale;           // head grows slower than body
  const sw = s * (p.female ? 0.93 : 1.0) * p.shoulder;   // shoulder width scale
  const hw = s * (p.female ? 1.04 : 0.97) * p.hip;
  const leg = p.legRatio;
  // vertical anchors (adult reference 1.75 m)
  const headTotal = 0.235 * hs;                          // chin-to-crown
  const crown = p.height;
  const neckTop = crown - headTotal + 0.015 * hs;
  const pelvisY = 0.97 * s * leg;
  const torsoTop = neckTop - 0.065 * s;                   // base of neck
  const tScale = (torsoTop - pelvisY) / (1.47 - 0.97);   // torso stretch factor
  const ty = (y: number) => pelvisY + (y - 0.97) * tScale;
  const lyScale = pelvisY / 0.97;
  const ly = (y: number) => y * lyScale;
  const J: V3[] = [];
  J[B.root] = new V3(0, 0, 0);
  J[B.pelvis] = new V3(0, pelvisY, 0);
  J[B.spine] = new V3(0, ty(1.08), -0.01 * s);
  J[B.chest] = new V3(0, ty(1.26), -0.015 * s);
  J[B.neck] = new V3(0, torsoTop, -0.03 * s);
  J[B.head] = new V3(0, neckTop, -0.012 * s);
  const shY = ty(1.425);
  const armLen = 0.275 * s * p.ape, foreLen = 0.255 * s * p.ape, handLen = 0.18 * s * Math.sqrt(p.ape);
  for (const side of [-1, 1]) {
    const c = side < 0 ? B.clavL : B.clavR;
    J[c] = new V3(0.025 * side * sw, ty(1.43), -0.005 * s);
    J[c + 1] = new V3(0.178 * side * sw, shY, -0.03 * s);
    J[c + 2] = new V3(J[c + 1].x + 0.022 * side * s, shY - armLen, -0.045 * s);
    J[c + 3] = new V3(J[c + 2].x + 0.015 * side * s, shY - armLen - foreLen, -0.02 * s);
  }
  const hipY = pelvisY - 0.045 * s;
  for (const side of [-1, 1]) {
    const t = side < 0 ? B.thighL : B.thighR;
    J[t] = new V3(0.088 * side * hw, hipY, 0);
    J[t + 1] = new V3(0.094 * side * hw, ly(0.515), 0.012 * s);
    J[t + 2] = new V3(0.098 * side * hw, 0.085 * s, -0.025 * s);
  }
  const handTip = (h: V3, side: number) => new V3(h.x + 0.004 * side, h.y - handLen, h.z + 0.01 * s);
  return {
    joints: J,
    handTipL: handTip(J[B.handL], -1), handTipR: handTip(J[B.handR], 1),
    toeL: new V3(J[B.footL].x, 0.018 * s, 0.135 * s), toeR: new V3(J[B.footR].x, 0.018 * s, 0.135 * s),
    headTop: new V3(0, crown, 0), headCenter: new V3(0, crown - headTotal * 0.47, 0.004),
    scaleY: s, scaleW: sw,
  };
}
