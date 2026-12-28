import Foundation

/// A point or direction. The game's floor is x and z in metres, with y up.
public typealias V3 = SIMD3<Double>

public extension SIMD3 where Scalar == Double {
    static let up = V3(0, 1, 0)
    func dot(_ b: V3) -> Double { x * b.x + y * b.y + z * b.z }
    func cross(_ b: V3) -> V3 { V3(y * b.z - z * b.y, z * b.x - x * b.z, x * b.y - y * b.x) }
    var length: Double { dot(self).squareRoot() }
    var unit: V3 { let l = length; return l > 1e-9 ? self / l : self }
    /// What is left of this once the part along `axis` (a unit vector) is taken away.
    func without(_ axis: V3) -> V3 { self - axis * dot(axis) }
}

public func clamp(_ v: Double, _ a: Double, _ b: Double) -> Double { v < a ? a : v > b ? b : v }
public func mix(_ a: Double, _ b: Double, _ t: Double) -> Double { a + (b - a) * t }
public func mix(_ a: V3, _ b: V3, _ t: Double) -> V3 { a + (b - a) * t }
public func smooth(_ t: Double) -> Double { let k = clamp(t, 0, 1); return k * k * (3 - 2 * k) }
public func smoother(_ t: Double) -> Double { let k = clamp(t, 0, 1); return k * k * k * (k * (k * 6 - 15) + 10) }
public func damp(_ now: Double, _ to: Double, _ rate: Double, _ dt: Double) -> Double { mix(now, to, 1 - exp(-rate * dt)) }
public func turnBetween(_ a: Double, _ b: Double) -> Double { var d = (b - a).truncatingRemainder(dividingBy: .pi * 2); if d > .pi { d -= .pi * 2 }; if d < -.pi { d += .pi * 2 }; return d }

/// A rotation.
public struct Quat: Equatable {
    public var x = 0.0, y = 0.0, z = 0.0, w = 1.0
    public init() {}
    public init(_ x: Double, _ y: Double, _ z: Double, _ w: Double) { self.x = x; self.y = y; self.z = z; self.w = w }
    public init(axis: V3, angle: Double) { let s = sin(angle / 2); x = axis.x * s; y = axis.y * s; z = axis.z * s; w = cos(angle / 2) }
    /// From three axes at right angles to each other.
    public init(basis a: V3, _ b: V3, _ c: V3) {
        let t = a.x + b.y + c.z
        if t > 0 { let s = 0.5 / (t + 1).squareRoot(); w = 0.25 / s; x = (b.z - c.y) * s; y = (c.x - a.z) * s; z = (a.y - b.x) * s }
        else if a.x > b.y && a.x > c.z { let s = 2 * (1 + a.x - b.y - c.z).squareRoot(); w = (b.z - c.y) / s; x = 0.25 * s; y = (b.x + a.y) / s; z = (c.x + a.z) / s }
        else if b.y > c.z { let s = 2 * (1 + b.y - a.x - c.z).squareRoot(); w = (c.x - a.z) / s; x = (b.x + a.y) / s; y = 0.25 * s; z = (c.y + b.z) / s }
        else { let s = 2 * (1 + c.z - a.x - b.y).squareRoot(); w = (a.y - b.x) / s; x = (c.x + a.z) / s; y = (c.y + b.z) / s; z = 0.25 * s }
        self = unit
    }
    public var unit: Quat { let l = (x * x + y * y + z * z + w * w).squareRoot(); return l > 1e-12 ? Quat(x / l, y / l, z / l, w / l) : Quat() }
    public var back: Quat { Quat(-x, -y, -z, w) }
    public static func * (a: Quat, b: Quat) -> Quat {
        Quat(a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z)
    }
    public static func * (q: Quat, v: V3) -> V3 { let u = V3(q.x, q.y, q.z), t = u.cross(v) * 2; return v + t * q.w + u.cross(t) }
    public func eased(to b: Quat, _ t: Double) -> Quat {
        var c = x * b.x + y * b.y + z * b.z + w * b.w, o = b; if c < 0 { c = -c; o = Quat(-b.x, -b.y, -b.z, -b.w) }
        var i = 1 - t, j = t; if c < 0.9995 { let a = acos(min(1, c)), s = sin(a); i = sin((1 - t) * a) / s; j = sin(t * a) / s }
        return Quat(x * i + o.x * j, y * i + o.y * j, z * i + o.z * j, w * i + o.w * j).unit
    }
}

/// Repeatable chance: the same seed always gives the same gym.
public struct Dice: Codable, RandomNumberGenerator {
    public var state: UInt32
    public init(_ seed: Int) { state = UInt32(truncatingIfNeeded: seed); if state == 0 { state = 1 } }
    public mutating func roll() -> Double {
        state = state &+ 0x6d2b79f5; var t = state
        t = (t ^ (t >> 15)) &* (t | 1); t ^= t &+ ((t ^ (t >> 7)) &* (t | 61))
        return Double(t ^ (t >> 14)) / 4294967296
    }
    public mutating func next() -> UInt64 { UInt64(roll() * 4294967296) << 32 | UInt64(roll() * 4294967296) }
    public mutating func range(_ a: Double, _ b: Double) -> Double { a + (b - a) * roll() }
    public mutating func int(_ a: Int, _ b: Int) -> Int { min(b, a + Int(roll() * Double(b - a + 1))) }
    public mutating func chance(_ p: Double) -> Bool { roll() < p }
    public mutating func pick<T>(_ a: [T]) -> T { a[min(a.count - 1, Int(roll() * Double(a.count)))] }
    public mutating func bell(_ mean: Double, _ spread: Double) -> Double { let u = 1 - roll(), v = roll(); return mean + spread * (-2 * log(u)).squareRoot() * cos(2 * .pi * v) }
    public mutating func pick<T>(_ a: [T], weights: [Double]) -> T { var r = roll() * weights.reduce(0) { $0 + max(0, $1) }; for (i, w) in weights.enumerated() { r -= max(0, w); if r <= 0 { return a[i] } }; return a[a.count - 1] }
}
