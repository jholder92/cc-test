import SceneKit
import Bridge

/// The browser's half of App/Look.swift: the same facts about each surface, handed to the page's own shaders (js/shade.wgsl) instead of Apple's.
enum Look {
    static let device: MTLDevice? = nil, crowd = 40, film = ""
    final class Sheet: MTLTexture { let which: Int32, width: Int, height: Int; init(_ k: Int32, _ w: Int, _ h: Int) { which = k; width = w; height = h } }
    static let table: MTLTexture? = Sheet(0, crowd, 4), mirror: MTLTexture? = Sheet(1, LightField.around.w, LightField.around.h)
    static private(set) var glow: MTLTexture? = room()
    private static func room() -> MTLTexture? { let g = LightField.grid; return Sheet(2, g.px * g.py, g.pz * 4) }
    static func measure() { sizes = room5(); glow = room() }
    static private(set) var sizes = room5()
    private static func room5() -> [F4] { let g = LightField.grid, b = Gym.bounds, H = Content.shared.arch.height, e = LightField.eye; func q(_ x: Double, _ y: Double, _ z: Double) -> F4 { F4(Float(x), Float(y), Float(z), 0) }; return [q(g.x, g.y, g.z), q(Double(g.px), Double(g.py), Double(g.pz)), q(b.x0, 0, b.z0), q(b.x1, H + 1.5, b.z1), q(e.x, e.y, e.z)] }
    /// Every lamp in the gym, for the page to give a shadow of its own. Buildings differ wildly in height, so the lamps are turned up or down until the floor gets about as much light in each.
    static func lamps(_ raw: [LightField.Lamp]) {
        let b = Gym.bounds; var sum = 0.0, n = 0.0; for x in stride(from: b.x0 + 1, to: b.x1, by: 2) { for z in stride(from: b.z0 + 1, to: b.z1, by: 2) where Gym.owns(Int(x), Int(z)) { n += 1; var here: [Double] = []; for l in raw { let d = l.at - V3(x, 0.1, z), r2 = d.dot(d), c = clamp((d.y / r2.squareRoot() - l.tight) / (0.94 - l.tight), 0, 1), k = c * c * (3 - 2 * c); if k > 0 { here.append(l.power * (0.62 * k + 0.5 * k * k * k) / (r2 + 2.5)) } }; sum += here.sorted(by: >).prefix(12).reduce(0, +) } }
        let k = clamp(0.96 / max(0.05, sum / max(1, n)), 0.35, 3); house = raw.map { q in var q = q; q.power *= k; return q }; print("lamps", raw.count, "floor", String(format: "%.2f", sum / max(1, n)), "so", String(format: "%.2f", k)); hang()
    }
    private static var sent: [Float] = [], house: [LightField.Lamp] = [], stage: [LightField.Lamp] = []
    /// While a band is on, the house lights go down and coloured ones come up over the stage. The page swings them about.
    static private(set) var hushed = false
    static func show(_ v: Venue?) {
        hushed = v != nil; stage = []; if let v { let y = min(4.6, Content.shared.arch.height - 0.5), w = max(1.2, v.wide * 0.42); for (a, o, c, p) in [(-w, 0.3, F3(1, 0.2, 0.52), 84.0), (0, 0.6, F3(1, 0.8, 0.55), 120), (w, 0.3, F3(0.2, 0.46, 1), 100), (-w * 0.7, 2.4, F3(0.5, 0.2, 1), 40), (w * 0.7, 2.4, F3(0.1, 0.85, 0.75), 36)] { let q = v.at(a, o); stage.append(LightField.Lamp(at: V3(q.x, y, q.z), power: p, tight: 0.84, tint: c)) } }; hang()
    }
    private static func hang() {
        let l = house + stage, n = house.count, f = l.flatMap { q -> [Float] in [Float(q.at.x), Float(q.at.y), Float(-q.at.z), Float(q.power), q.tint.x, q.tint.y, q.tint.z, Float(q.tight)] }; if f == sent, SCNView.houses == n { return }; let had = SCNView.houses == n ? sent : []; sent = f; SCNView.houses = n
        SCNView.glowers = l.enumerated().map { i, q in let t = max(0.44, q.tight), wide = Float((1 - t * t).squareRoot() / t); return SCNView.Glower(p: SIMD3(Float(q.at.x), Float(q.at.y), Float(-q.at.z)), t: i < n ? wide : wide + 0.3, far: Float(q.at.y) + 1.2) }
        if had.isEmpty { SCNView.relamp() } else { for i in 0..<n where had[i * 8] != f[i * 8] || had[i * 8 + 1] != f[i * 8 + 1] || had[i * 8 + 2] != f[i * 8 + 2] || had[i * 8 + 7] != f[i * 8 + 7] { SCNView.relamp(i) } }
        f.withUnsafeBytes { js_fill(3, Int32(n), $0.baseAddress, Int32(f.count * 4), Int32(l.count), 1) }
    }
    static func lit(_ m: F3) { SCNView.glowing = SIMD3(m.x, m.y, m.z) }
    /// Rounded to short numbers four at a time: a browser has no quick way to do it one by one. Light is never below nothing.
    static func halves(_ p: [F4]) -> [Half] { p.map { v in
        let q = v.clamped(lowerBound: F4(repeating: 0), upperBound: F4(repeating: 65000)), b = SIMD4<UInt32>(q.x.bitPattern, q.y.bitPattern, q.z.bitPattern, q.w.bitPattern) &+ 0x1000, low: SIMD4<UInt32> = SIMD4(repeating: 0x3880_0000)
        return Half(truncatingIfNeeded: ((b &- 0x3800_0000) &>> 13).replacing(with: 0, where: b .< low)) } }
    /// The same bits as four short floats; as those, the compiler would unpack and repack every one.
    typealias Half = SIMD4<UInt16>
    static func fill(_ t: MTLTexture?, _ q: [Half], level: Int = 0) { guard let t = t as? Sheet else { return }; let w = max(1, t.width >> level), h = max(1, t.height >> level), g = LightField.grid; guard q.count >= w * h else { return }; q.withUnsafeBytes { js_fill(t.which, Int32(level), $0.baseAddress, Int32(w * h * 8), t.which == 2 ? Int32(g.px) : Int32(w), t.which == 2 ? Int32(g.py) : Int32(h)) } }
    static func fill(_ t: MTLTexture?, _ p: [F4], level: Int = 0, half: Bool = true) { guard let t = t as? Sheet else { return }; if half { fill(t, halves(p), level: level); return }; p.withUnsafeBytes { js_fill(t.which, Int32(level), $0.baseAddress, Int32(p.count * 16), Int32(t.width), Int32(t.height)) } }
    static func dress(_ m: SCNMaterial, _ f: Finish, glows: Bool = false, tint: Bool = false) {
        var s: SCNMaterial.Sort = .dressed; if m.lightingModel == .constant { m.sort = s; return }
        m.finish = SIMD8(Float(f.macro), Float(f.polish), Float(f.coat), Float(f.grit), Float(f.thin), 0, 0, 0)
        if f.folk { s.insert(.folk) }; if f.pad { s.insert(.pad) }; if f.mould { s.insert(.mould) }; if f.leaf { s.insert(.leaf) }; if glows { s.insert(.glows) }
        if f.folk || f.pad || f.mould { m.diffuse.contents = UIColor.white }; m.sort = s
    }
    static func sky() -> SCNMaterial { let m = SCNMaterial(); m.name = "sky"; m.lightingModel = .constant; m.isDoubleSided = true; m.writesToDepthBuffer = false; m.sort = .sky; return m }
    static func beams(_ tint: F3) -> SCNMaterial { let m = SCNMaterial(); m.name = "beam"; m.lightingModel = .constant; m.blendMode = .add; m.writesToDepthBuffer = false; m.sort = .beam; m.setValue(NSValue(scnVector3: SCNVector3(0, 0, 0)), forKey: "gymShaft"); return m }
}
/// A shape that changes in every picture.
final class Loom {
    private let paint: SCNMaterial, shape: SCNGeometry
    init(_ m: SCNMaterial) { paint = m; shape = SCNGeometry(sources: [], elements: []).moves(); shape.materials = [m] }
    func weave(_ s: Shape) -> SCNGeometry? { weave(s.p, s.n, s.c, s.t, s.i) }
    func weave(_ p: [F3], _ n: [F3], _ c: [F3], _ t: [Float], _ i: [UInt32]) -> SCNGeometry? {
        if i.isEmpty || p.isEmpty { return nil }; func three(_ v: [F3], _ s: SCNGeometrySource.Semantic) -> SCNGeometrySource { v.withUnsafeBufferPointer { SCNGeometrySource(data: Data(buffer: $0), semantic: s, vectorCount: v.count, usesFloatComponents: true, componentsPerVector: 3, bytesPerComponent: 4, dataOffset: 0, dataStride: 16) } }
        shape.renew([three(p, .vertex), three(n, .normal), three(c, .color), Models.source2(t)], [Models.element(i)]); return shape
    }
}
/// A browser looks after its own memory.
enum Weight { static let left = 0; static func line(_ g: Game) -> String { "\(g.world.address), day \(g.sim.gym.day + 1), \(g.world.crowd) people, \(g.world.nearby) in detail" } }
