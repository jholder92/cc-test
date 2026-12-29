import SceneKit
import Metal

/// A shape that changes in every picture: a beam of light, a sparkle, a swirl of chalk. Not for anything with a bump picture (see Models.settled). It's written into the same memory over and over.
/// Handing SceneKit a new shape sixty times a second instead means that it's forever setting memory aside.
final class Loom {
    private struct Bolt { let shape: SCNGeometry, p: MTLBuffer, n: MTLBuffer, c: MTLBuffer, t: MTLBuffer, i: MTLBuffer }
    private let paint: SCNMaterial; private var bolts: [Bolt] = [], used = [0, 0, 0], points = 0, corners = 0, turn = 0
    init(_ m: SCNMaterial) { paint = m }

    func weave(_ s: Shape) -> SCNGeometry? { weave(s.p, s.n, s.c, s.t, s.i) }
    /// Three are kept and used in turn, so that nothing is written while it's being drawn.
    func weave(_ p: [F3], _ n: [F3], _ c: [F3], _ t: [Float], _ i: [UInt32]) -> SCNGeometry? {
        if i.isEmpty || p.isEmpty { return nil }
        if p.count > points || i.count > corners { points = max(points, p.count * 3 / 2, 256); corners = max(corners, (i.count * 3 / 2 + 2) / 3 * 3, 768); bolts = (0..<3).compactMap { _ in bolt() }; used = [0, 0, 0] }
        if bolts.count < 3 { return nil }; turn = (turn + 1) % 3; let b = bolts[turn]; Loom.fill(b.p, p); Loom.fill(b.n, n); Loom.fill(b.c, c); t.withUnsafeBytes { q in b.t.contents().copyMemory(from: q.baseAddress!, byteCount: min(q.count, points * 8)) }
        i.withUnsafeBytes { q in b.i.contents().copyMemory(from: q.baseAddress!, byteCount: q.count) }
        // whatever is left over from last time folds away to nothing
        if used[turn] > i.count { memset(b.i.contents() + i.count * 4, 0, (used[turn] - i.count) * 4) }; used[turn] = i.count
        var lo = p[0], hi = p[0]; for q in p { lo = simd_min(lo, q); hi = simd_max(hi, q) }; b.shape.boundingBox = (min: SCNVector3(lo.x, lo.y, lo.z), max: SCNVector3(hi.x, hi.y, hi.z)); return b.shape
    }
    private func bolt() -> Bolt? {
        guard let d = Look.device, let p = d.makeBuffer(length: points * 16), let n = d.makeBuffer(length: points * 16), let c = d.makeBuffer(length: points * 16), let t = d.makeBuffer(length: points * 8), let i = d.makeBuffer(length: corners * 4) else { return nil }
        func three(_ b: MTLBuffer, _ s: SCNGeometrySource.Semantic) -> SCNGeometrySource { SCNGeometrySource(buffer: b, vertexFormat: .float3, semantic: s, vertexCount: points, dataOffset: 0, dataStride: 16) }
        let g = SCNGeometry(sources: [three(p, .vertex), three(n, .normal), three(c, .color), SCNGeometrySource(buffer: t, vertexFormat: .float2, semantic: .texcoord, vertexCount: points, dataOffset: 0, dataStride: 8)], elements: [SCNGeometryElement(buffer: i, primitiveType: .triangles, primitiveCount: corners / 3, bytesPerIndex: 4)])
        g.materials = [paint]; return Bolt(shape: g, p: p, n: n, c: c, t: t, i: i)
    }
    private static func fill(_ b: MTLBuffer, _ v: [F3]) { v.withUnsafeBytes { q in b.contents().copyMemory(from: q.baseAddress!, byteCount: min(q.count, b.length)) } }
}
