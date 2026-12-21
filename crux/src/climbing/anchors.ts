// Where ropes turn at the top of a wall. Shared by the renderer and the animation.
import { wallLocalToWorld, wallNormal, wallPoint, type WallFrame } from './wallFrame';

export function ropeAnchor(f: WallFrame, u: number) {
  const top = wallPoint(f, u, f.length - 0.15), n = wallNormal(f, u, f.length - 0.15);
  return top.addScaled(n, f.shape.relief ? 0.42 : 0.1);
}
export function autoAnchor(f: WallFrame, u: number) {
  return wallLocalToWorld(f, u, f.height - 0.76, 0.32);
}
