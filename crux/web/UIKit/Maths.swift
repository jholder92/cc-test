@_exported import Foundation

public typealias simd_float3 = SIMD3<Float>
public typealias simd_float4 = SIMD4<Float>
public func simd_min(_ a: SIMD3<Float>, _ b: SIMD3<Float>) -> SIMD3<Float> { pointwiseMin(a, b) }
public func simd_max(_ a: SIMD3<Float>, _ b: SIMD3<Float>) -> SIMD3<Float> { pointwiseMax(a, b) }
@inline(__always) public func simd_dot(_ a: SIMD3<Float>, _ b: SIMD3<Float>) -> Float { a.x * b.x + a.y * b.y + a.z * b.z }
@inline(__always) public func simd_cross(_ a: SIMD3<Float>, _ b: SIMD3<Float>) -> SIMD3<Float> { SIMD3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x) }
@inline(__always) public func simd_length(_ a: SIMD3<Float>) -> Float { simd_dot(a, a).squareRoot() }
@inline(__always) public func simd_normalize(_ a: SIMD3<Float>) -> SIMD3<Float> { let l = simd_length(a); return l > 1e-12 ? a / l : a }

public struct simd_float4x4 {
    public var columns: (SIMD4<Float>, SIMD4<Float>, SIMD4<Float>, SIMD4<Float>)
    @inline(__always) public init(columns c: (SIMD4<Float>, SIMD4<Float>, SIMD4<Float>, SIMD4<Float>)) { columns = c }
    @inline(__always) public init(_ a: SIMD4<Float>, _ b: SIMD4<Float>, _ c: SIMD4<Float>, _ d: SIMD4<Float>) { columns = (a, b, c, d) }
    public static let one = simd_float4x4(SIMD4(1, 0, 0, 0), SIMD4(0, 1, 0, 0), SIMD4(0, 0, 1, 0), SIMD4(0, 0, 0, 1))
    @inline(__always) public static func * (m: simd_float4x4, v: SIMD4<Float>) -> SIMD4<Float> { let a: SIMD4<Float> = m.columns.0 * v.x, b: SIMD4<Float> = m.columns.1 * v.y, c: SIMD4<Float> = m.columns.2 * v.z, d: SIMD4<Float> = m.columns.3 * v.w; return (a + b) + (c + d) }
    @inline(__always) public static func * (a: simd_float4x4, b: simd_float4x4) -> simd_float4x4 { simd_float4x4(a * b.columns.0, a * b.columns.1, a * b.columns.2, a * b.columns.3) }
    public var inverse: simd_float4x4 {
        let m = [columns.0, columns.1, columns.2, columns.3].flatMap { [$0.x, $0.y, $0.z, $0.w] }.map(Double.init); var o = [Double](repeating: 0, count: 16)
        let b00 = m[0] * m[5] - m[1] * m[4], b01 = m[0] * m[6] - m[2] * m[4], b02 = m[0] * m[7] - m[3] * m[4], b03 = m[1] * m[6] - m[2] * m[5], b04 = m[1] * m[7] - m[3] * m[5], b05 = m[2] * m[7] - m[3] * m[6]
        let b06 = m[8] * m[13] - m[9] * m[12], b07 = m[8] * m[14] - m[10] * m[12], b08 = m[8] * m[15] - m[11] * m[12], b09 = m[9] * m[14] - m[10] * m[13], b10 = m[9] * m[15] - m[11] * m[13], b11 = m[10] * m[15] - m[11] * m[14]
        let p1 = b00 * b11 - b01 * b10 + b02 * b09, p2 = b03 * b08 - b04 * b07 + b05 * b06, det = p1 + p2; if abs(det) < 1e-30 { return .one }; let k = 1 / det
        func t(_ a: Double, _ x: Double, _ b: Double, _ y: Double, _ c: Double, _ z: Double) -> Double { (a * x - b * y + c * z) * k }
        o[0] = t(m[5], b11, m[6], b10, m[7], b09); o[1] = -t(m[1], b11, m[2], b10, m[3], b09); o[2] = t(m[13], b05, m[14], b04, m[15], b03); o[3] = -t(m[9], b05, m[10], b04, m[11], b03)
        o[4] = -t(m[4], b11, m[6], b08, m[7], b07); o[5] = t(m[0], b11, m[2], b08, m[3], b07); o[6] = -t(m[12], b05, m[14], b02, m[15], b01); o[7] = t(m[8], b05, m[10], b02, m[11], b01)
        o[8] = t(m[4], b10, m[5], b08, m[7], b06); o[9] = -t(m[0], b10, m[1], b08, m[3], b06); o[10] = t(m[12], b04, m[13], b02, m[15], b00); o[11] = -t(m[8], b04, m[9], b02, m[11], b00)
        o[12] = -t(m[4], b09, m[5], b07, m[6], b06); o[13] = t(m[0], b09, m[1], b07, m[2], b06); o[14] = -t(m[12], b03, m[13], b01, m[14], b00); o[15] = t(m[8], b03, m[9], b01, m[10], b00)
        func c(_ i: Int) -> SIMD4<Float> { SIMD4(Float(o[i]), Float(o[i + 1]), Float(o[i + 2]), Float(o[i + 3])) }; return simd_float4x4(c(0), c(4), c(8), c(12))
    }
}

public struct simd_quatf {
    public var vector: SIMD4<Float>
    public init(ix: Float, iy: Float, iz: Float, r: Float) { vector = SIMD4(ix, iy, iz, r) }
    public init(vector v: SIMD4<Float>) { vector = v }
    public static func * (a: simd_quatf, b: simd_quatf) -> simd_quatf { let p = a.vector, q = b.vector; return simd_quatf(ix: p.w * q.x + p.x * q.w + p.y * q.z - p.z * q.y, iy: p.w * q.y - p.x * q.z + p.y * q.w + p.z * q.x, iz: p.w * q.z + p.x * q.y - p.y * q.x + p.z * q.w, r: p.w * q.w - p.x * q.x - p.y * q.y - p.z * q.z) }
}
public func simd_slerp(_ a: simd_quatf, _ b: simd_quatf, _ t: Float) -> simd_quatf {
    let p = a.vector; var q = b.vector, d = (p * q).sum(); if d < 0 { q = -q; d = -d }
    var v: SIMD4<Float>; if d > 0.9995 { v = p + (q - p) * t } else { let o = acos(min(1, d)), s = sin(o); v = p * (sin((1 - t) * o) / s) + q * (sin(t * o) / s) }
    v /= max(1e-12, (v * v).sum().squareRoot()); return simd_quatf(vector: v)
}

extension simd_quatf {
    public init(angle: Float, axis: SIMD3<Float>) { let k = Float(sin(Double(angle) / 2)); self.init(ix: axis.x * k, iy: axis.y * k, iz: axis.z * k, r: Float(cos(Double(angle) / 2))) }
    /// The shortest turn from one direction to another.
    public init(from a: SIMD3<Float>, to b: SIMD3<Float>) { let c = SIMD3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x), w = 1 + a.x * b.x + a.y * b.y + a.z * b.z, n = max(1e-6, (c.x * c.x + c.y * c.y + c.z * c.z + w * w).squareRoot()); self.init(ix: c.x / n, iy: c.y / n, iz: c.z / n, r: w / n) }
}
