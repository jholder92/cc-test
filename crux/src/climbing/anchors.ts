// Where ropes turn at the top of a wall. Shared by the renderer and the animation.
import { V3 } from '../util/math';
import { sampleProfile } from './wallGeometry';
import { wallLocalToWorld, wallNormal, wallPoint, wallUp, type WallFrame } from './wallFrame';

export function ropeAnchor(f: WallFrame, u: number) {
  const top = wallPoint(f, u, f.length - 0.15), n = wallNormal(f, u, f.length - 0.15);
  return top.addScaled(n, f.shape.relief ? 0.42 : 0.1);
}
/** How far the top of a leaning wall has come forward from its foot, so an auto belay hangs in front of it. */
export const autoOut = (f: WallFrame) => Math.max(0, sampleProfile(f.shape.profile, f.length - 0.5).z);
export function autoAnchor(f: WallFrame, u: number) {
  return wallLocalToWorld(f, u, f.height - 0.76, autoOut(f) + 0.32);
}
/** A bolt on a lead wall: where its hanger sits, where the quickdraw swings from, and where the rope runs through it. */
export function boltAt(f: WallFrame, u: number, s: number) {
  const at = Math.min(s + 0.14, f.length - 0.2), n = wallNormal(f, u, at), up = wallUp(f, u, at), bolt = wallPoint(f, u, at);
  const eye = bolt.clone().addScaled(up, -0.036).addScaled(n, 0.012), flat = Math.max(0.2, Math.hypot(n.x, n.z));
  return { bolt, n, eye, yaw: Math.atan2(n.x, n.z), rope: new V3(eye.x + (n.x / flat) * 0.006, eye.y - 0.252, eye.z + (n.z / flat) * 0.006) };
}
