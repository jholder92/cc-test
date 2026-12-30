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
    /// Every lamp in the gym, for the page to give a shadow of its own.
    static func lamps(_ raw: [LightField.Lamp]) { let l = raw.map { q -> LightField.Lamp in var q = q; q.power *= q.at.y > 6 ? 2.1 : 0.9; return q }; SCNView.glowers = l.map { q in let t = max(0.44, q.tight); return SCNView.Glower(p: SIMD3(Float(q.at.x), Float(q.at.y), Float(-q.at.z)), t: Float((1 - t * t).squareRoot() / t), far: Float(q.at.y) + 1.2) }; SCNView.casts = 0; let f = l.flatMap { q -> [Float] in [Float(q.at.x), Float(q.at.y), Float(-q.at.z), Float(q.power), q.tint.x, q.tint.y, q.tint.z, Float(q.tight)] }; f.withUnsafeBytes { js_fill(3, 0, $0.baseAddress, Int32(f.count * 4), Int32(l.count), 1) } }
    static func lit(_ m: F3) { SCNView.glowing = SIMD3(m.x, m.y, m.z) }
    static func halves(_ p: [F4]) -> [SIMD4<Float16>] { p.map { SIMD4<Float16>($0) } }
    static func fill(_ t: MTLTexture?, _ q: [SIMD4<Float16>], level: Int = 0) { guard let t = t as? Sheet else { return }; let w = max(1, t.width >> level), h = max(1, t.height >> level), g = LightField.grid; guard q.count >= w * h else { return }; q.withUnsafeBytes { js_fill(t.which, Int32(level), $0.baseAddress, Int32(w * h * 8), t.which == 2 ? Int32(g.px) : Int32(w), t.which == 2 ? Int32(g.py) : Int32(h)) } }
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
