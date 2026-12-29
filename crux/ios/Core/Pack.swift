import Foundation

/// A file of shapes made by tools/export.cjs: a description in JSON followed by the numbers.
public final class Pack {
    public struct Mesh: Decodable { public var name: String, mat: String, n: Int, lo: [Float], hi: [Float], p: Int, m: Int, i: Int, k: Int, wide: Bool?, c: Int?, uv: Int?, bi: Int?, bw: Int?, i2: Int?, k2: Int?, i3: Int?, k3: Int?, i4: Int?, k4: Int?, t: Int?, tlo: [Float]?, thi: [Float]? }
    public struct Material: Decodable { public var rough: Float?, metal: Float?, alpha: Float?, color: [Float]?, glow: [Float]?, unlit: Bool?, two: Bool?, tex: String?, nrm: String?, rgh: String?, glowTex: String?, bump: Float?, cut: Bool?, leaf: Bool? }
    public struct Human: Decodable { public struct Extra: Decodable { public var parent: Int, pos: [Double] }; public var tag: String, female: Bool, age: Int, mesh: Int, height: Double, scale: Double, joints: [[Double]], extra: [Extra], tips: [[Double]] }
    public struct Held: Decodable { public var src: String, size: [Float]?, track: Int }
    public struct Clip: Decodable { public var name: String, frames: Int, fps: Double, loop: Bool, q: Int, p: Int, held: [Held], stride: Double? }
    /// `tall`: only while the roof has been raised this many times.
    public struct Fixed: Decodable { public var mesh: Int, mask: Int, tall: Int? }
    public struct Placed: Decodable { public var mesh: Int, at: [Float], car: Int?, mask: Int }
    public struct Sun: Decodable { public var dir: [Double], power: Double }
    public struct Head: Decodable { public var meshes: [Mesh], materials: [String: Material], people: [Human]?, clips: [Clip]?, props: [String: Int]?, items: [String: [Int]]?, holds: [String: Int]?, walls: [String: [Int]]?, fixed: [Fixed]?, places: [Placed]?, sun: Sun?, town: [Standing]?, traffic: [Lane]?, down: Double? }
    public let head: Head, data: Data, base: Int
    public init(_ raw: Data) throws { let n = raw.withUnsafeBytes { Int($0.loadUnaligned(as: UInt32.self)) }; head = try JSONDecoder().decode(Head.self, from: raw.subdata(in: 4..<4 + n)); base = 4 + n; data = raw }
    public func numbers<T>(_ at: Int, _ n: Int, _: T.Type) -> [T] { data.withUnsafeBytes { r in Array(UnsafeRawBufferPointer(rebasing: r[(base + at)..<(base + at + n * MemoryLayout<T>.stride)]).bindMemory(to: T.self)) } }
    public func points(_ m: Mesh) -> [SIMD3<Float>] { let q = numbers(m.p, m.n * 3, UInt16.self), s = SIMD3<Float>(m.hi[0] - m.lo[0], m.hi[1] - m.lo[1], m.hi[2] - m.lo[2]) / 65535, o = SIMD3<Float>(m.lo[0], m.lo[1], m.lo[2]); return (0..<m.n).map { SIMD3<Float>(Float(q[3 * $0]), Float(q[3 * $0 + 1]), Float(q[3 * $0 + 2])) * s + o } }
    /// Three pairs of numbers for each point of a body: where it is, and what it is made of.
    public func makings(_ m: Mesh) -> [[Float]]? { guard let at = m.t, let a = m.tlo, let b = m.thi else { return nil }; let q = numbers(at, m.n * 6, UInt16.self); return (0..<3).map { s in var o = [Float](repeating: 0, count: m.n * 2); for i in 0..<m.n { for k in 0..<2 { let c = 2 * s + k; o[2 * i + k] = a[c] + Float(q[6 * i + c]) / 65535 * (b[c] - a[c]) } }; return o } }
    /// How big a helmet has to be to cover the top of somebody's head and hair, or nothing if none would.
    public func lid(_ h: Human) -> Double? {
        let j = h.joints[5], s = h.scale, y0 = j[1] + Pack.brow.up * s, z0 = j[2] + Pack.brow.back * s; var most: [Double] = []
        for p in points(head.meshes[h.mesh]) where Double(p.y) > y0 + 0.02 * s { let x = (Double(p.x) - j[0]) / s / 0.156, y = (Double(p.y) - y0) / s / 0.166, z = (Double(p.z) - z0) / s / 0.173; if abs(x) < 4 { most.append((x * x + y * y + z * z).squareRoot()) } }
        most.sort(); guard most.count > 20 else { return nil }; let k = most[most.count * 99 / 100]; return k > 1.22 ? nil : max(0.96, k)
    }
    /// Where the middle of a helmet sits, from the bottom of the head.
    static let brow = (up: 0.195, back: -0.022)
    /// `second`: the other pair of shoes. `full`: every triangle, for close up.
    public func triangles(_ m: Mesh, second: Bool = false, full: Bool = false) -> [UInt32] { var at = second ? m.i2 ?? m.i : m.i, n = second ? m.k2 ?? m.k : m.k; if full, let a = second ? m.i4 ?? m.i3 : m.i3, let k = second ? m.k4 ?? m.k3 : m.k3 { at = a; n = k }; return m.wide == true ? numbers(at, n, UInt32.self) : numbers(at, n, UInt16.self).map(UInt32.init) }
}

/// Movement worked out ahead of time, played back smoothly.
public final class Moves {
    public struct Clip { public let frames: Int, fps: Double, loop: Bool, stride: Double?, q: [Int16], p: [Float], held: [(src: String, size: [Float], track: [Float])] }
    public private(set) var clips: [String: Clip] = [:]
    public init(_ pack: Pack) { for c in pack.head.clips ?? [] { clips[c.name] = Clip(frames: c.frames, fps: c.fps, loop: c.loop, stride: c.stride, q: pack.numbers(c.q, c.frames * 80, Int16.self), p: pack.numbers(c.p, c.frames * 3, Float.self), held: c.held.map { ($0.src, $0.size ?? [1, 1, 1], pack.numbers($0.track, c.frames * 7, Float.self)) }) } }
    /// The pose `at` frames in, written into `out`. Already facing the way the phone's graphics like.
    public func pose(_ name: String, at f: Double, into out: inout Pose) {
        guard let c = clips[name] ?? clips["idle0"] else { return }; let n = Double(c.frames), t = c.loop ? f - (f / n).rounded(.down) * n : min(f, n - 1.001), i = min(c.frames - 1, Int(t)), j = c.loop ? (i + 1) % c.frames : min(c.frames - 1, i + 1), k = t - Double(i)
        for b in 0..<20 { func at(_ f: Int) -> Quat { let o = (f * 20 + b) * 4; return Quat(Double(c.q[o]), Double(c.q[o + 1]), Double(c.q[o + 2]), Double(c.q[o + 3])).unit }; let a = at(i), e = at(j), d = a.x * e.x + a.y * e.y + a.z * e.z + a.w * e.w, s = d < 0 ? -k : k; out.q[b] = Quat(a.x * (1 - k) + e.x * s, a.y * (1 - k) + e.y * s, a.z * (1 - k) + e.z * s, a.w * (1 - k) + e.w * s).unit }
        out.pelvis = V3(mix(Double(c.p[i * 3]), Double(c.p[j * 3]), k), mix(Double(c.p[i * 3 + 1]), Double(c.p[j * 3 + 1]), k), mix(Double(c.p[i * 3 + 2]), Double(c.p[j * 3 + 2]), k))
    }
}
/// How a body is bent: a turn for each of the twenty joints, and where the hips are.
public struct Pose { public var q = Array(repeating: Quat(), count: 20), pelvis = V3(0, 0.95, 0), grip = (0.25, 0.25); public init() {}
    public mutating func ease(from a: Pose, _ k: Double) { for b in 0..<20 { q[b] = a.q[b].eased(to: q[b], k) }; pelvis = mix(a.pelvis, pelvis, k); grip = (mix(a.grip.0, grip.0, k), mix(a.grip.1, grip.1, k)) } }
