import Foundation
import UIKit
import Bridge

/// The points of a shape, sent to the graphics chip the first time they're needed and then forgotten here.
final class Body {
    nonisolated(unsafe) static var last: Int32 = 0
    let id: Int32; var sources: [SCNGeometrySource], elements: [SCNGeometryElement], weights: SCNGeometrySource?, which: SCNGeometrySource?, sent = false, skinned = false, moving = false, lo = SIMD3<Float>(), hi = SIMD3<Float>(), points = 0
    init(_ s: [SCNGeometrySource], _ e: [SCNGeometryElement]) {
        Body.last += 1; id = Body.last; sources = []; elements = []; fill(s, e)
    }
    func fill(_ s: [SCNGeometrySource], _ e: [SCNGeometryElement]) {
        sources = s; elements = e
        if let v = s.first(where: { $0.semantic == .vertex }), v.vectorCount > 0 {
            points = v.vectorCount; lo = SIMD3(repeating: .infinity); hi = SIMD3(repeating: -.infinity)
            v.data.withUnsafeBytes { r in let b = r.baseAddress!, st = v.dataStride; for k in 0..<v.vectorCount { let p = (b + k * st).loadUnaligned(as: (Float, Float, Float).self), q = SIMD3(p.0, p.1, p.2); lo = pointwiseMin(lo, q); hi = pointwiseMax(hi, q) } }
        }
    }
    deinit { if sent || moving { js_mesh_free(id) } }
    func bind(_ w: SCNGeometrySource, _ i: SCNGeometrySource) { if sent || skinned { return }; weights = w; which = i; skinned = true }
    /// Everything about a point side by side: where, which way it faces, colour, picture, and for people what they're made of and which bones move them.
    func send() {
        if sent { return }; sent = true; guard points > 0, let e = elements.first, let at = sources.first(where: { $0.semantic == .vertex }) else { return }
        let n = points, face = sources.first { $0.semantic == .normal }, tint = sources.first { $0.semantic == .color }, maps = sources.filter { $0.semantic == .texcoord }, wide = maps.count > 1 || skinned, stride = wide ? 56 : 32
        let out = UnsafeMutableRawPointer.allocate(byteCount: n * stride, alignment: 8); defer { out.deallocate() }
        at.data.withUnsafeBytes { r in let b = r.baseAddress!; for k in 0..<n { let p = (b + k * at.dataStride).loadUnaligned(as: (Float, Float, Float).self); (out + k * stride).storeBytes(of: p, as: (Float, Float, Float).self) } }
        func snorm(_ v: Float) -> Int16 { Int16(max(-1, min(1, v)) * 32767) }
        if let face { face.data.withUnsafeBytes { r in let b = r.baseAddress!; for k in 0..<n { let p = (b + k * face.dataStride).loadUnaligned(as: (Float, Float, Float).self); let s = max(1e-9, abs(p.0) + abs(p.1) + abs(p.2)); var x = p.0 / s, y = p.1 / s; if p.2 < 0 { let a = (1 - abs(y)) * (x >= 0 ? 1 : -1), c = (1 - abs(x)) * (y >= 0 ? 1 : -1); x = a; y = c }; (out + k * stride + 12).storeBytes(of: snorm(x), as: Int16.self); (out + k * stride + 14).storeBytes(of: snorm(y), as: Int16.self) } } } else { for k in 0..<n { (out + k * stride + 12).storeBytes(of: 0, as: UInt32.self) } }
        if let tint, tint.usesFloatComponents { let four = tint.componentsPerVector == 4; tint.data.withUnsafeBytes { r in let b = r.baseAddress!; for k in 0..<n { let q = b + k * tint.dataStride, p = q.loadUnaligned(as: (Float, Float, Float).self), a = four ? (q + 12).loadUnaligned(as: Float.self) : 1; (out + k * stride + 16).storeBytes(of: SIMD4<Float16>(Float16(p.0), Float16(p.1), Float16(p.2), Float16(a)), as: SIMD4<Float16>.self) } } } else { for k in 0..<n { (out + k * stride + 16).storeBytes(of: SIMD4<Float16>(1, 1, 1, 1), as: SIMD4<Float16>.self) } }
        for c in 0..<(wide ? 3 : 1) { let to = [24, 32, 40][c]; if c < maps.count { let m = maps[c]; m.data.withUnsafeBytes { r in let b = r.baseAddress!; for k in 0..<n { (out + k * stride + to).storeBytes(of: (b + k * m.dataStride).loadUnaligned(as: UInt64.self), as: UInt64.self) } } } else { for k in 0..<n { (out + k * stride + to).storeBytes(of: 0, as: UInt64.self) } } }
        if wide {
            if let w = weights, let i = which { w.data.withUnsafeBytes { a in i.data.withUnsafeBytes { b in let p = a.baseAddress!, q = b.baseAddress!; for k in 0..<n {
                let v = (p + k * w.dataStride).loadUnaligned(as: (Float, Float, Float, Float).self), j = (q + k * i.dataStride).loadUnaligned(as: (UInt16, UInt16, UInt16, UInt16).self), o = out + k * stride
                o.storeBytes(of: (UInt8(truncatingIfNeeded: j.0), UInt8(truncatingIfNeeded: j.1), UInt8(truncatingIfNeeded: j.2), UInt8(truncatingIfNeeded: j.3)), toByteOffset: 48, as: (UInt8, UInt8, UInt8, UInt8).self)
                func u(_ f: Float) -> UInt8 { UInt8(max(0, min(255, (f * 255).rounded()))) }; o.storeBytes(of: (u(v.0), u(v.1), u(v.2), u(v.3)), toByteOffset: 52, as: (UInt8, UInt8, UInt8, UInt8).self) } } } }
            else { for k in 0..<n { (out + k * stride + 48).storeBytes(of: 0, as: UInt64.self) } }
        }
        e.data.withUnsafeBytes { r in js_mesh_set(id, out, Int32(n * stride), r.baseAddress, Int32(e.primitiveCount * (e.primitiveType == .point ? 1 : 3)), Int32(stride), moving ? 1 : 0) }
        sources = []; elements = []; weights = nil; which = nil
    }
}
open class SCNGeometry {
    var body: Body; public var materials: [SCNMaterial] = [SCNMaterial.plain], levelsOfDetail: [SCNLevelOfDetail]?, name: String?
    public var firstMaterial: SCNMaterial? { get { materials.first } set { if let n = newValue { materials = [n] } } }
    public init(sources: [SCNGeometrySource], elements: [SCNGeometryElement]?) { body = Body(sources, elements ?? []) }
    private init(_ g: SCNGeometry) { body = g.body; materials = g.materials; levelsOfDetail = g.levelsOfDetail }
    public func copy() -> Any { SCNGeometry(self) }
    /// The same place in memory with something new in it.
    public func renew(_ s: [SCNGeometrySource], _ e: [SCNGeometryElement]) { body.fill(s, e); body.sent = false }
    /// Changes every picture, so it's worth keeping its place in memory.
    public func moves() -> SCNGeometry { body.moving = true; return self }
    public var boundingBox: (min: SCNVector3, max: SCNVector3) { get { (SCNVector3(body.lo.x, body.lo.y, body.lo.z), SCNVector3(body.hi.x, body.hi.y, body.hi.z)) } set { body.lo = newValue.min.v; body.hi = newValue.max.v } }
    static func made(_ p: [SIMD3<Float>], _ n: [SIMD3<Float>], _ t: [Float], _ i: [UInt32]) -> Body {
        func three(_ v: [SIMD3<Float>], _ s: SCNGeometrySource.Semantic) -> SCNGeometrySource { let f = v.flatMap { [$0.x, $0.y, $0.z] }; return SCNGeometrySource(data: f.withUnsafeBufferPointer { Data(buffer: $0) }, semantic: s, vectorCount: v.count, usesFloatComponents: true, componentsPerVector: 3, bytesPerComponent: 4, dataOffset: 0, dataStride: 12) }
        return Body([three(p, .vertex), three(n, .normal), SCNGeometrySource(data: t.withUnsafeBufferPointer { Data(buffer: $0) }, semantic: .texcoord, vectorCount: p.count, usesFloatComponents: true, componentsPerVector: 2, bytesPerComponent: 4, dataOffset: 0, dataStride: 8)], [SCNGeometryElement(indices: i, primitiveType: .triangles)])
    }
    init(_ b: Body) { body = b }
    /// Something turned on a lathe.
    static func lathe(_ ring: [(r: Float, y: Float, nr: Float, ny: Float)], _ round: Int) -> Body {
        var p: [SIMD3<Float>] = [], n: [SIMD3<Float>] = [], t: [Float] = [], i: [UInt32] = []
        for (k, q) in ring.enumerated() { for a in 0...round { let u = Float(a) / Float(round), w = u * 2 * .pi, c = cos(w), s = sin(w); p.append(SIMD3(q.r * c, q.y, q.r * s)); n.append(SIMD3(q.nr * c, q.ny, q.nr * s)); t += [u, Float(k) / Float(max(1, ring.count - 1))]; if k > 0 && a > 0 { let m = UInt32(round + 1), z = UInt32(k) * m + UInt32(a); i += [z, z - m, z - m - 1, z, z - m - 1, z - 1] } } }; return made(p, n, t, i)
    }
}
extension SCNMaterial { nonisolated(unsafe) static let plain = SCNMaterial() }
public final class SCNPlane: SCNGeometry { public init(width: CGFloat, height: CGFloat) { let w = Float(width / 2), h = Float(height / 2); super.init(SCNGeometry.made([SIMD3(-w, -h, 0), SIMD3(w, -h, 0), SIMD3(w, h, 0), SIMD3(-w, h, 0)], Array(repeating: SIMD3(0, 0, 1), count: 4), [0, 1, 1, 1, 1, 0, 0, 0], [0, 1, 2, 0, 2, 3])) } }
public final class SCNSphere: SCNGeometry { let r: Float; public var segmentCount = 24 { didSet { body = SCNSphere.make(r, segmentCount) } }
    private static func make(_ r: Float, _ n: Int) -> Body { let m = max(6, n / 2); return SCNGeometry.lathe((0...m).map { k in let a = Float(k) / Float(m) * .pi, s = sin(a), c = cos(a); return (r * s, -r * c, s, -c) }, n) }
    public init(radius: CGFloat) { r = Float(radius); super.init(SCNSphere.make(Float(radius), 24)) } }
public final class SCNCylinder: SCNGeometry { let r: Float, h: Float; public var radialSegmentCount = 24 { didSet { body = SCNCylinder.make(r, h, radialSegmentCount) } }
    private static func make(_ r: Float, _ h: Float, _ n: Int) -> Body { SCNGeometry.lathe([(0, -h / 2, 0, -1), (r, -h / 2, 0, -1), (r, -h / 2, 1, 0), (r, h / 2, 1, 0), (r, h / 2, 0, 1), (0, h / 2, 0, 1)], n) }
    public init(radius: CGFloat, height: CGFloat) { r = Float(radius); h = Float(height); super.init(SCNCylinder.make(Float(radius), Float(height), 24)) } }
public final class SCNTorus: SCNGeometry { public init(ringRadius: CGFloat, pipeRadius: CGFloat) { let R = Float(ringRadius), r = Float(pipeRadius); super.init(SCNGeometry.lathe((0...12).map { k in let a = Float(k) / 12 * 2 * .pi; return (R - r * cos(a), -r * sin(a), -cos(a), -sin(a)) }, 48)) } }
public final class SCNBox: SCNGeometry { public init(width: CGFloat, height: CGFloat, length: CGFloat, chamferRadius: CGFloat) {
    let s = SIMD3<Float>(Float(width / 2), Float(height / 2), Float(length / 2)); var p: [SIMD3<Float>] = [], n: [SIMD3<Float>] = [], t: [Float] = [], i: [UInt32] = []
    for (d, u, v) in [(SIMD3<Float>(1, 0, 0), SIMD3<Float>(0, 0, -1), SIMD3<Float>(0, 1, 0)), (SIMD3(-1, 0, 0), SIMD3(0, 0, 1), SIMD3(0, 1, 0)), (SIMD3(0, 1, 0), SIMD3(1, 0, 0), SIMD3(0, 0, -1)), (SIMD3(0, -1, 0), SIMD3(1, 0, 0), SIMD3(0, 0, 1)), (SIMD3(0, 0, 1), SIMD3(1, 0, 0), SIMD3(0, 1, 0)), (SIMD3(0, 0, -1), SIMD3(-1, 0, 0), SIMD3(0, 1, 0))] { let b = UInt32(p.count); for (a, c) in [(-1, -1), (1, -1), (1, 1), (-1, 1)] as [(Float, Float)] { let q: SIMD3<Float> = d + u * a + v * c; p.append(q * s); n.append(d); t += [a / 2 + 0.5, 0.5 - c / 2] }; i += [b, b + 1, b + 2, b, b + 2, b + 3] }
    super.init(SCNGeometry.made(p, n, t, i)) } }
