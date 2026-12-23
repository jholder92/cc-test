// Library of scanned-quality human avatars (Microsoft Rocketbox, MIT licence).
// Each avatar is a skinned glTF with a 3ds Max Biped skeleton. The library
// loads them once per scene, assigns their high-resolution textures, and
// extracts the rest pose in character space so the procedural rig can be
// built with the avatar's real proportions and retargeted onto it.
import { pack } from './plain';
import {
  AssetContainer, LoadAssetContainerAsync, PBRMaterial, Scene, Texture, type TransformNode, Constants,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF/2.0';
import { V3, Q, RNG } from '../util/math';
import { B, type JointLayout } from './skeletonDef';

export interface AvatarDef { id: string; female: boolean; child: boolean; hasOpacity: boolean }

export const AVATARS: AvatarDef[] = [
  ...['Female_Adult_01', 'Female_Adult_03', 'Female_Adult_05', 'Female_Adult_08', 'Female_Adult_12', 'Female_Adult_13', 'Female_Adult_17', 'Female_Party_02', 'Sports_Female_02']
    .map((id) => ({ id, female: true, child: false, hasOpacity: true })),
  ...['Female_Child_01', 'Female_Child_02'].map((id) => ({ id, female: true, child: true, hasOpacity: false })),
  ...['Male_Adult_02', 'Male_Adult_07', 'Male_Adult_08', 'Male_Adult_09'].map((id) => ({ id, female: false, child: false, hasOpacity: true })),
  ...['Male_Adult_11', 'Male_Adult_16', 'Male_Adult_17', 'Male_Adult_20', 'Sports_Male_04'].map((id) => ({ id, female: false, child: false, hasOpacity: false })),
  ...['Male_Child_01', 'Male_Child_02'].map((id) => ({ id, female: false, child: true, hasOpacity: false })),
];

/** Rig bones that drive Biped nodes. Spine1 is driven by a blend of spine and chest. */
const MAP: [string, number][] = [
  ['Pelvis', B.pelvis], ['Spine', B.spine], ['Spine2', B.chest], ['Neck', B.neck], ['Head', B.head],
  ['L Clavicle', B.clavL], ['L UpperArm', B.armL], ['L Forearm', B.foreL], ['L Hand', B.handL],
  ['R Clavicle', B.clavR], ['R UpperArm', B.armR], ['R Forearm', B.foreR], ['R Hand', B.handR],
  ['L Thigh', B.thighL], ['L Calf', B.shinL], ['L Foot', B.footL],
  ['R Thigh', B.thighR], ['R Calf', B.shinR], ['R Foot', B.footR],
];
export const SPINE1 = -2;

/** A node on the path from the scene root to a driven bone. */
export interface ChainNode {
  name: string;
  parent: number;          // index into chain, -1 = scene root
  bone: number;            // rig bone, SPINE1, or -1 for passive
  restLocalQ: Q;           // character space
  restLocalP: V3;          // character space
  restWorldQ: Q;
  restWorldP: V3;
  align: Q;                // A_t: maps rig-rest frame to this node's rest frame
}

export interface AvatarAsset {
  def: AvatarDef;
  container: AssetContainer;
  prefix: string;
  chain: ChainNode[];
  layout: JointLayout;     // unscaled (avatar's own size), arms hanging down
  height: number;
}

// glTF space -> character space is a mirror of X (the loader's __root__ does
// a 180° yaw and a Z flip). Positions: (-x, y, z). Rotations: (x, -y, -z, w).
const mirP = (x: number, y: number, z: number) => new V3(-x, y, z);
const mirQ = (x: number, y: number, z: number, w: number) => new Q(x, -y, -z, w);

function buildChain(container: AssetContainer, prefix: string) {
  const byName = new Map<string, TransformNode>();
  for (const t of container.transformNodes) byName.set(t.name, t);
  const wanted = new Set<TransformNode>();
  const driven = new Map<TransformNode, number>();
  for (const [n, b] of MAP) {
    const t = byName.get(prefix + ' ' + n);
    if (!t) throw new Error('avatar missing bone ' + n);
    driven.set(t, b);
  }
  const sp1 = byName.get(prefix + ' Spine1');
  if (sp1) driven.set(sp1, SPINE1);
  // reference points used only to measure the layout
  const refs = ['L Toe0', 'R Toe0', 'L Finger2', 'R Finger2'].map((n) => byName.get(prefix + ' ' + n)).filter((t): t is TransformNode => !!t);
  for (const t of [...driven.keys(), ...refs]) {
    let p: TransformNode | null = t;
    while (p && p.name !== '__root__') { wanted.add(p); p = p.parent as TransformNode | null; }
  }
  // order by depth so parents precede children
  const depth = (t: TransformNode) => { let d = 0; let p = t.parent; while (p && p.name !== '__root__') { d++; p = p.parent; } return d; };
  const list = [...wanted].sort((a, b) => depth(a) - depth(b));
  const idx = new Map<TransformNode, number>();
  const chain: ChainNode[] = [];
  for (const t of list) {
    const rq = t.rotationQuaternion!;
    const lq = mirQ(rq.x, rq.y, rq.z, rq.w);
    const lp = mirP(t.position.x, t.position.y, t.position.z);
    const pi = t.parent && idx.has(t.parent as TransformNode) ? idx.get(t.parent as TransformNode)! : -1;
    const wq = pi < 0 ? lq.clone() : new Q().mulQ(chain[pi].restWorldQ, lq);
    const wp = pi < 0 ? lp.clone() : lp.clone().applyQ(chain[pi].restWorldQ).add(chain[pi].restWorldP);
    idx.set(t, chain.length);
    chain.push({ name: t.name, parent: pi, bone: driven.get(t) ?? -1, restLocalQ: lq, restLocalP: lp, restWorldQ: wq, restWorldP: wp, align: new Q() });
  }
  return chain;
}

function computeLayout(chain: ChainNode[], prefix: string, height: number) {
  const P = (n: string) => chain.find((c) => c.name === prefix + ' ' + n)!.restWorldP.clone();
  const J: V3[] = [];
  J[B.root] = new V3(0, 0, 0);
  J[B.pelvis] = P('Pelvis');
  J[B.spine] = P('Spine');
  J[B.chest] = P('Spine2');
  J[B.neck] = P('Neck');
  J[B.head] = P('Head');
  // the actual (A-pose) arm joints, used to measure bone lengths and directions
  const actual: Record<string, V3> = {};
  for (const s of ['L', 'R']) for (const n of ['Clavicle', 'UpperArm', 'Forearm', 'Hand']) actual[s + n] = P(s + ' ' + n);
  const s = height / 1.75;
  const handTipA: Record<string, V3> = {};
  for (const side of [-1, 1]) {
    const S = side < 0 ? 'L' : 'R';
    const c = side < 0 ? B.clavL : B.clavR;
    const sh = actual[S + 'UpperArm'], el = actual[S + 'Forearm'], wr = actual[S + 'Hand'];
    const armLen = V3.sub(el, sh, new V3()).len(), foreLen = V3.sub(wr, el, new V3()).len();
    // hand length: from wrist to the middle fingertip, estimated from the Finger2 base
    const f2 = chain.find((x) => x.name === prefix + ' ' + S + ' Finger2');
    const handLen = f2 ? V3.sub(f2.restWorldP, wr, new V3()).len() * 1.85 : 0.18 * s;
    handTipA[S] = wr.clone().add(V3.sub(wr, el, new V3()).normalize().scale(handLen));
    J[c] = actual[S + 'Clavicle'];
    J[c + 1] = sh.clone();
    // arms re-posed to hang at the sides (the rig's rest convention)
    const dA = new V3(0.022 * side * s, -1, -0.015).normalize();
    J[c + 2] = sh.clone().addScaled(dA, armLen);
    const dF = new V3(0.015 * side * s, -1, 0.025).normalize();
    J[c + 3] = J[c + 2].clone().addScaled(dF, foreLen);
    (J as any)['tip' + S] = J[c + 3].clone().addScaled(new V3(0.004 * side, -1, 0.01).normalize(), handLen);
  }
  J[B.thighL] = P('L Thigh'); J[B.shinL] = P('L Calf'); J[B.footL] = P('L Foot');
  J[B.thighR] = P('R Thigh'); J[B.shinR] = P('R Calf'); J[B.footR] = P('R Foot');
  const toeL = P('L Toe0'), toeR = P('R Toe0');
  // Toe0 sits at the ball of the foot; push the tip forward a little
  toeL.z += 0.04 * s; toeR.z += 0.04 * s;
  const headTop = new V3(0, height, J[B.head].z + 0.01);
  const layout: JointLayout = {
    joints: J,
    handTipL: (J as any).tipL, handTipR: (J as any).tipR,
    toeL, toeR, headTop,
    headCenter: new V3(0, height - 0.11 * s, J[B.head].z + 0.02),
    scaleY: s, scaleW: Math.abs(J[B.armL].x) / 0.178,
  };
  return { layout, handTipA };
}

/** Child joint (in the rig's sense) of each driven bone, for direction alignment. */
function childOf(b: number, L: JointLayout): V3 {
  const J = L.joints;
  switch (b) {
    case B.pelvis: return J[B.spine];
    case B.spine: return J[B.chest];
    case B.chest: return J[B.neck];
    case B.neck: return J[B.head];
    case B.head: return L.headTop;
    case B.handL: return L.handTipL;
    case B.handR: return L.handTipR;
    case B.footL: return L.toeL;
    case B.footR: return L.toeR;
    default: return J[b + 1];
  }
}

function computeAlign(chain: ChainNode[], prefix: string, layout: JointLayout, handTipA: Record<string, V3>) {
  // actual (avatar rest) child positions differ from the rig layout only for the arms
  const actualLayout: JointLayout = { ...layout, joints: layout.joints.slice() };
  const P = (n: string) => chain.find((c) => c.name === prefix + ' ' + n)!.restWorldP;
  for (const S of ['L', 'R']) {
    const c = S === 'L' ? B.clavL : B.clavR;
    actualLayout.joints[c + 2] = P(S + ' Forearm');
    actualLayout.joints[c + 3] = P(S + ' Hand');
  }
  actualLayout.handTipL = handTipA.L; actualLayout.handTipR = handTipA.R;
  for (const n of chain) {
    if (n.bone < 0) { n.align.copy(n.restWorldQ); continue; }
    const b = n.bone;
    const from = V3.sub(childOf(b, actualLayout), actualLayout.joints[b], new V3()).normalize();
    const to = V3.sub(childOf(b, layout), layout.joints[b], new V3()).normalize();
    const swing = new Q().setFromUnitVectors(from, to);
    n.align.mulQ(swing, n.restWorldQ);
  }
}

class Library {
  scene: Scene | null = null;
  assets = new Map<string, AvatarAsset>();
  loading: Promise<void> | null = null;
  progress = 0;
  total = AVATARS.length;
  listeners = new Set<() => void>();

  ensure(scene: Scene, base = 'chars/') {
    if (this.scene === scene && this.loading) return this.loading;
    this.scene = scene;
    this.assets.clear();
    this.progress = 0;
    const tex = new Map<string, Texture>();
    const T = (url: string, alpha = false) => {
      let t = tex.get(url);
      if (!t) {
        t = new Texture(url, scene, { noMipmap: false, invertY: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE });
        t.anisotropicFilteringLevel = 8;
        if (alpha) t.hasAlpha = true;
        tex.set(url, t);
      }
      return t;
    };
    const one = async (def: AvatarDef) => {
      const dir = base + def.id + '/';
      const r = await fetch(dir + 'model.json'); if (!r.ok) throw new Error(`${def.id}: ${r.status}`);
      const c = await LoadAssetContainerAsync(pack(await r.json()), scene, { pluginExtension: '.glb' });
      if (this.scene !== scene) { c.dispose(); return; }
      for (const m of c.materials) {
        const mat = m as PBRMaterial;
        const kind = /_body$/.test(m.name) ? 'body' : /_head$/.test(m.name) ? 'head' : 'opacity';
        mat.metallic = 0;
        mat.roughness = kind === 'opacity' ? 0.75 : 0.62;
        mat.environmentIntensity = 0.55;
        mat.albedoColor.set(1, 1, 1);
        mat.albedoTexture = T(dir + kind + '.webp', kind === 'opacity');
        if (kind !== 'opacity') {
          mat.bumpTexture = T(dir + kind + '_n.webp');
          mat.bumpTexture.level = 0.9;
          mat.sheen.isEnabled = kind === 'head';
          mat.sheen.intensity = 0.08;
        } else {
          mat.bumpTexture = null;
          mat.useAlphaFromAlbedoTexture = true;
          mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
          mat.alphaCutOff = 0.45;
          mat.backFaceCulling = false;
          mat.forceDepthWrite = true;
        }
        mat.alphaMode = Constants.ALPHA_COMBINE;
      }
      for (const mesh of c.meshes) { mesh.isPickable = false; mesh.receiveShadows = true; mesh.useVertexColors = false; }
      const pelvis = c.transformNodes.find((t) => / Pelvis$/.test(t.name))!;
      const prefix = pelvis.name.replace(/ Pelvis$/, '');
      // height from mesh bounds in rest pose
      let maxY = 0;
      for (const m of c.meshes) {
        const pos = m.getVerticesData?.('position');
        if (!pos) continue;
        for (let i = 2; i < pos.length; i += 3) if (pos[i] > maxY) maxY = pos[i]; // bind pose is Z-up
      }
      const chain = buildChain(c, prefix);
      // the mesh node carries a Z-up correction; vertices are Y-up once skinned, so use
      // the head joint as a fallback if the bounds look wrong
      const headY = chain.find((x) => x.name === prefix + ' Head')!.restWorldP.y;
      const height = maxY > headY + 0.08 && maxY < headY + 0.35 ? maxY : headY + 0.17;
      const { layout, handTipA } = computeLayout(chain, prefix, height);
      computeAlign(chain, prefix, layout, handTipA);
      this.assets.set(def.id, { def, container: c, prefix, chain, layout, height });
      this.progress++;
      for (const l of this.listeners) l();
    };
    this.loading = (async () => {
      // a few at a time so the first characters can appear early
      const queue = AVATARS.slice();
      const worker = async () => { while (queue.length) { const d = queue.shift()!; try { await one(d); } catch (e) { console.warn('avatar load failed', d.id, e); this.progress++; } } };
      await Promise.all([worker(), worker(), worker(), worker()]);
    })();
    return this.loading;
  }

  /** Deterministic avatar choice for a person. Returns null if not loaded yet. */
  pick(seed: number, female: boolean, age: number): AvatarAsset | null {
    const child = age < 15;
    const pool = AVATARS.filter((a) => a.female === female && a.child === child);
    const r = new RNG(seed * 31 + 7);
    return this.assets.get(r.pick(pool).id) ?? null;
  }
}

export const avatarLib = new Library();
(globalThis as any).__avatarLib = avatarLib;
