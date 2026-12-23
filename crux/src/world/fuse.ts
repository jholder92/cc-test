// Joins the small fixed parts of something into as few meshes as it has materials. The picture is the
// same; there is just far less to keep track of and to hand to the graphics card.
import { InstancedMesh, Mesh, type Node, type ShadowGenerator, type TransformNode } from '@babylonjs/core';

/** parts that move, or come and go, while the wall stands */
const LOOSE = /^(gate|gate low|gate high|idle lines|hinge)$/;

export function fuse(root: TransformNode, shadow?: ShadowGenerator) {
  const casts = new Set(shadow?.getShadowMap()?.renderList ?? []), sets = new Map<string, Mesh[]>();
  for (const m of root.getChildMeshes(false)) {
    if (m instanceof InstancedMesh || !(m instanceof Mesh) || m.isPickable || m.skeleton || m.instances.length || m.hasThinInstances || m.hasLODLevels || !m.isEnabled(false) || !m.getTotalIndices() || m.visibility !== 1) continue;
    if (m.material?.needAlphaBlendingForMesh(m)) continue; // see-through layers keep their own place in the order
    if (m.onDisposeObservable.hasObservers() || m.getChildren().length) continue;
    let up: Node | null = m.parent, loose = false; while (up && up !== root) { loose ||= LOOSE.test(up.name) || !up.isEnabled(false); up = up.parent; }
    if (loose) continue;
    const key = [m.material?.uniqueId, m.getVerticesDataKinds().sort().join(), m.receiveShadows, casts.has(m), m.alphaIndex, m.renderingGroupId].join('|');
    const q = sets.get(key); if (q) q.push(m); else sets.set(key, [m]);
  }
  for (const list of sets.values()) {
    if (list.length < 2) continue;
    const { name, material, receiveShadows, alphaIndex, renderingGroupId } = list[0], cast = casts.has(list[0]);
    const one = Mesh.MergeMeshes(list, true, true); if (!one) continue;
    one.name = name; one.material = material; one.receiveShadows = receiveShadows; one.alphaIndex = alphaIndex; one.renderingGroupId = renderingGroupId; one.isPickable = false; one.parent = root;
    if (cast) shadow!.addShadowCaster(one);
  }
}
