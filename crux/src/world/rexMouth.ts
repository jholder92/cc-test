// Whoever is being eaten goes down head first with their feet in the air. People are normally only ever
// stood upright, so while it's happening their whole body is turned to match its head.
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import type { CharacterView } from '../character/characterView';
import type { RexRig } from '../character/rexRig';
import type { RexRT } from '../sim/rex';
import { V3 } from '../util/math';

export class MeshStandIn {
  private who: CharacterView | null = null;
  free() { if (this.who && !this.who.root.isDisposed()) { this.who.root.rotationQuaternion = null; this.who.root.scaling.setAll(1); this.who.swallowed(false); } this.who = null; }
  hold(v: CharacterView | null, r: RexRT, rig: RexRig) {
    if (v !== this.who) { this.free(); this.who = v; } if (!v) return; v.swallowed(true);
    const m = rig.morsel(r), y = m.out.clone().scale(-1), z = m.up.clone().scale(-1), x = V3.cross(y, z).normalize(), hip = v.rig.restPelvis.y, k = Math.max(0.55, 1 - m.into * 0.3), o = m.at.clone().addScaled(y, -hip * k);
    const M = new Matrix(); Matrix.FromValuesToRef(x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, 0, 0, 0, 1, M); v.root.rotationQuaternion = Quaternion.FromRotationMatrix(M); v.root.position.copyFrom(new Vector3(o.x, o.y, o.z)); v.root.scaling.setAll(k);
  }
}
