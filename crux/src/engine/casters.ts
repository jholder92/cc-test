// The engine draws every shadow caster into every cascade. Each cascade covers only its own box of the
// world, so anything outside that box, or finer than a texel of it, is work that never shows.
import { InstancedMesh, Matrix, type AbstractMesh, type CascadedShadowGenerator, type Mesh, type SubMesh } from '@babylonjs/core';

/** People bend out of the box they were built in, so they get room to move. */
const SLACK = 0.35, BODY = 2.6;

export function cullCasters(g: CascadedShadowGenerator) {
  const state = { on: true, tested: 0, skipped: 0 };
  const inside = (m: AbstractMesh, t: Matrix, body: boolean) => {
    const b = m.getBoundingInfo().boundingSphere, c = b.centerWorld, q = t.m, r = b.radiusWorld + (body ? BODY : SLACK);
    // a parallel light, so the box is square on and w is always 1
    const x = c.x * q[0] + c.y * q[4] + c.z * q[8] + q[12], y = c.x * q[1] + c.y * q[5] + c.z * q[9] + q[13];
    const sx = Math.hypot(q[0], q[4], q[8]), sy = Math.hypot(q[1], q[5], q[9]);
    if (Math.abs(x) - r * sx > 1 || Math.abs(y) - r * sy > 1) return false;
    return body || b.radiusWorld * sx * g.mapSize > 1.2; // clip space is two wide: this is the width in texels
  };
  g.customAllowRendering = (sub: SubMesh) => {
    if (!state.on) return true;
    const t = g.getCascadeTransformMatrix((g as unknown as { _currentLayer: number })._currentLayer), m = sub.getRenderingMesh() as Mesh, e = sub.getEffectiveMesh();
    if (!t) return true;
    state.tested++;
    if (m.hasThinInstances && !m.name.startsWith('hold_') && !m.metadata?.tight) return true; // their outline isn't kept up to date
    // a far stand-in is drawn wherever the mesh it stands in for is, and one draw covers every instance
    const own = (m as unknown as { _masterMesh?: Mesh })._masterMesh ?? m, body = !!m.skeleton || m.alwaysSelectAsActiveMesh || e.alwaysSelectAsActiveMesh || own.alwaysSelectAsActiveMesh;
    let ok = inside(own, t, body) || (e !== own && e !== m && inside(e, t, body));
    if (!ok) for (const i of own.instances as InstancedMesh[]) if (inside(i, t, body)) { ok = true; break; }
    if (!ok) state.skipped++;
    return ok;
  };
  return state;
}
