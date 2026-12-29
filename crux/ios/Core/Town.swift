import Foundation

/// Something out of doors, and where it stands. `i` names its shape in the town pack; the same name with a ~ is a lighter copy for further away.
public struct Standing: Decodable { public var i: String, at: [Double], yaw: Double, sx: Double?, mask: Int?, tint: String?, still: Bool? }
/// A car that goes up and down a street all day.
public struct Lane: Decodable { public var i: String, tint: String, yaw: Double, along: Bool, line: Double, dir: Double, from: Double, to: Double, start: Double, speed: Double }

public enum Town {
    /// One material's part of everything in one direction, joined into a single shape.
    public struct Joined { public var mat: String, mask: Int, p: [SIMD3<Float>] = [], n: [SIMD3<Float>] = [], c: [SIMD4<Float>] = [], uv: [Float] = [], i: [UInt32] = [] }
    public static func light(_ hex: String) -> SIMD3<Float> { let v = UInt32(hex.dropFirst(), radix: 16) ?? 0x888888; func l(_ b: UInt32) -> Float { Float(pow(Double(b & 255) / 255, 2.2)) }; return SIMD3<Float>(l(v >> 16), l(v >> 8), l(v)) }
    /// From something's own measurements to where it stands, for points and for directions.
    public static func stand(_ s: Standing) -> (at: (SIMD3<Float>) -> SIMD3<Float>, turn: (SIMD3<Float>) -> SIMD3<Float>) {
        let c = Float(cos(s.yaw)), q = Float(sin(s.yaw)), k = Float(s.sx ?? 1), o = SIMD3<Float>(Float(s.at[0]), Float(s.at[1]), Float(-s.at[2]))
        func turn(_ v: SIMD3<Float>) -> SIMD3<Float> { let x = v.x * c + v.z * q, z = v.z * c - v.x * q; return SIMD3<Float>(x, v.y, z) }
        return ({ (v: SIMD3<Float>) -> SIMD3<Float> in turn(SIMD3<Float>(v.x * k, v.y, v.z)) + o }, turn)
    }
    /// Colours of one mesh, with a car's own paint on its bodywork.
    public static func colours(_ m: Pack.Mesh, _ k: Pack, tint: String?) -> [SIMD4<Float>] {
        let c = k.colours(m) ?? [SIMD4<Float>](repeating: SIMD4<Float>(1, 1, 1, 1), count: m.n); guard let t = tint, m.mat.hasPrefix("t_carbody") else { return c }
        let l = light(t), f = SIMD4<Float>(l.x, l.y, l.z, 1); return c.map { $0 * f }
    }
    /// Everything that is only ever seen from far away, in as few shapes as possible.
    public static func joined(_ all: [Standing], _ k: Pack) -> [Joined] {
        var out: [String: Joined] = [:]
        for s in all { let (at, turn) = stand(s), mask = s.mask ?? 0xffff
            for i in k.head.items?[s.i + "~"] ?? [] { let m = k.head.meshes[i], key = m.mat + "/\(mask)"; var j = out[key] ?? Joined(mat: m.mat, mask: mask); out[key] = nil; let o = UInt32(j.p.count)
                j.p.append(contentsOf: k.points(m).map(at)); j.n.append(contentsOf: k.normals(m).map(turn)); j.c.append(contentsOf: colours(m, k, tint: s.tint)); j.uv.append(contentsOf: m.uv.map { k.numbers($0, m.n * 2, Float.self) } ?? [Float](repeating: 0, count: m.n * 2)); j.i.append(contentsOf: k.triangles(m).map { $0 + o }); out[key] = j } }
        return out.values.sorted { ($0.mat, $0.mask) < ($1.mat, $1.mask) }
    }
    /// Lamplight on the ground after dark, and light spilling out of the shops. The last number of each colour is how much there is.
    public static func pools(_ all: [Standing]) -> Joined {
        var j = Joined(mat: "t_pool", mask: 0xffff); let rings: [(Float, Float)] = [(0.22, 0.8), (0.5, 0.4), (0.78, 0.12), (1, 0)], n = 28
        for s in all where s.i == "lamp" || s.i.hasPrefix("shop") {
            let (at, _) = stand(s), shop = s.i != "lamp", o = UInt32(j.p.count), mid = shop ? SIMD3<Float>(2.75, 0.04, -1.1) : SIMD3<Float>(0, 0.03, -1.2), rx: Float = shop ? 3.1 : 4.6, rz: Float = shop ? 2.6 : 4.6, strong: Float = shop ? 0.2 : 0.24, tone = shop ? SIMD3<Float>(1, 0.66, 0.34) : SIMD3<Float>(1, 0.74, 0.44)
            func put(_ v: SIMD3<Float>, _ a: Float) { j.p.append(at(v)); j.n.append(SIMD3<Float>(0, 1, 0)); j.c.append(SIMD4<Float>(tone.x, tone.y, tone.z, a * strong)); j.uv += [0, 0] }
            put(mid, 1)
            for (r, a) in rings { for k in 0..<n { let t = Float(k) / Float(n) * 2 * Float.pi; put(mid + SIMD3<Float>(cos(t) * r * rx, 0, sin(t) * r * rz), a) } }
            for k in 0..<n { let a = o + 1 + UInt32(k), b = o + 1 + UInt32((k + 1) % n); j.i += [o, b, a]; for q in 0..<3 { let u = UInt32(q * n), w = UInt32((q + 1) * n); j.i += [a + u, b + u, b + w, a + u, b + w, a + w] } }
        }
        return j
    }
    /// Trees have every leaf in its proper shape up to the first distance, and every leaf in a simpler shape up to the second.
    public static let leaves = (15.0, 42.0)
    /// How close you have to be before something is drawn in full.
    public static func close(_ i: String) -> Double { i.hasPrefix("house") || i.hasPrefix("shop") ? 27 : i == "bus" ? 24 : 17 }
}

/// The cars going by.
public struct Traffic {
    public let lanes: [Lane]; public private(set) var at: [Double]; private var pace: [Double]
    /// A stretch of road that's shut, and things standing in it. Cars that are already there drive on out; the rest wait their turn.
    public var shut: (line: ClosedRange<Double>, x: ClosedRange<Double>)?, dangers: [(x: Double, z: Double)] = []
    public init(_ l: [Lane]) { lanes = l; at = l.map { $0.from + ($0.to - $0.from) * $0.start }; pace = l.map(\.speed) }
    public mutating func step(_ dt: Double) {
        for i in lanes.indices { let c = lanes[i]; var clear = 1e9
            // the side road gives way to anything about to cross in front of it
            if !c.along { let wait = lanes.indices.contains { j in let o = lanes[j]; if !o.along { return false }; let gap = (o.line - at[i]) * c.dir, away = (c.line - at[j]) * o.dir; return gap > 3.5 && gap < 6.5 && away > -5 && away < 16 }; if wait { continue } }
            if let s = shut, c.along, s.line.contains(c.line) {
                let edge = c.dir > 0 ? s.x.lowerBound : s.x.upperBound, gap = (edge - at[i]) * c.dir; if gap > 0 { clear = gap }
                for d in dangers where abs(d.z - c.line) < 3 { let g = (d.x - at[i]) * c.dir - 9; if g > -7 { clear = min(clear, g) } }
                for j in lanes.indices where j != i && lanes[j].along && lanes[j].line == c.line { let g = (at[j] - at[i]) * c.dir - 7.5; if g > -5 { clear = min(clear, g) } }
            }
            let most = clear > 1e8 ? c.speed : min(c.speed, max(0, clear) * 0.9); pace[i] = most < pace[i] ? max(most, pace[i] - 14 * dt) : min(most, pace[i] + 3 * dt); if clear <= 0 { pace[i] = 0 }
            at[i] += c.dir * pace[i] * dt; if at[i] > c.to { at[i] = c.from }; if at[i] < c.from { at[i] = c.to } }
    }
    public func spot(_ i: Int) -> (x: Double, z: Double) { let c = lanes[i]; return c.along ? (at[i], c.line) : (c.line, at[i]) }
}
