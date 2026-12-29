import SceneKit
import UIKit
import ImageIO


func vec(_ v: V3) -> SCNVector3 { SCNVector3(Float(v.x), Float(v.y), Float(v.z)) }
func spot(_ v: SCNVector3) -> V3 { V3(Double(v.x), Double(v.y), Double(v.z)) }
/// From the game's floor plan to the phone's graphics, where z runs the other way.
func scene(_ x: Double, _ y: Double, _ z: Double) -> SCNVector3 { SCNVector3(Float(x), Float(y), Float(-z)) }
func scene(_ v: V3) -> SCNVector3 { scene(v.x, v.y, v.z) }

extension UIColor {
    /// A colour given as amounts of light rather than as it looks on a screen.
    convenience init(light r: Double, _ g: Double, _ b: Double, _ a: Double = 1) { func s(_ v: Double) -> CGFloat { let c = clamp(v, 0, 1); return CGFloat(c <= 0.0031308 ? c * 12.92 : 1.055 * pow(c, 1 / 2.4) - 0.055) }; self.init(red: s(r), green: s(g), blue: s(b), alpha: CGFloat(a)) }
    convenience init(hex: String) { let v = UInt32(hex.dropFirst(), radix: 16) ?? 0x888888; self.init(red: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1) }
    var light: F3 { var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0; getRed(&r, green: &g, blue: &b, alpha: &a); func l(_ c: CGFloat) -> Float { Float(c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4)) }; return F3(l(r), l(g), l(b)) }
}

enum Picture {
    private static var kept: [String: CGImage] = [:]
    static func named(_ n: String) -> CGImage? {
        if let i = kept[n] { return i }; guard let u = Bundle.main.url(forResource: n, withExtension: "webp"), let s = CGImageSourceCreateWithURL(u as CFURL, nil), let i = CGImageSourceCreateImageAtIndex(s, 0, [kCGImageSourceShouldCacheImmediately: true] as CFDictionary) else { return nil }
        // straight copies in a plain format, which every graphics chip reads quickly
        guard let c = CGContext(data: nil, width: i.width, height: i.height, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return i }
        c.draw(i, in: CGRect(x: 0, y: 0, width: i.width, height: i.height)); let out = c.makeImage() ?? i; kept[n] = out; return out
    }
    static func draw(_ w: Int, _ h: Int, _ f: (CGContext) -> Void) -> UIImage { let r = UIGraphicsImageRenderer(size: CGSize(width: w, height: h), format: { let f = UIGraphicsImageRendererFormat(); f.scale = 1; f.opaque = false; f.preferredRange = .standard; return f }()); return r.image { f($0.cgContext) } }
}

/// One of the packs of models, and the shapes and materials made from it so far.
final class Models {
    let pack: Pack; private var paints: [String: SCNMaterial] = [:], made: [Int: SCNGeometry] = [:]
    init(_ name: String) { pack = Models.open(name) }
    private static var read: [String: Pack] = [:]
    static func forget(_ name: String) { read[name] = nil }
    /// The buildings are let go of when you leave them; everything else is used in all of them.
    static func open(_ name: String) -> Pack { if let p = read[name] { return p }; let p = unpack(name); if !Content.shared.gyms.contains(where: { $0.id == name || Content.shell($0.id) == name }) { read[name] = p }; return p }
    /// Read something big without holding anything up, and say when it's here.
    static func fetch(_ name: String, then: @escaping () -> Void) { if read[name] != nil { then(); return }; DispatchQueue.global(qos: .userInitiated).async { let p = unpack(name); DispatchQueue.main.async { read[name] = p; then() } } }
    private static func unpack(_ name: String) -> Pack { let u = Bundle.main.url(forResource: name, withExtension: "gym")!, d = try! Data(contentsOf: u); return try! Pack((d as NSData).decompressed(using: .zlib) as Data) }

    func paint(_ name: String) -> SCNMaterial {
        if let p = paints[name] { return p }; let p = SCNMaterial(); paints[name] = p; p.name = name; p.lightingModel = .physicallyBased; p.diffuse.contents = UIColor.white; p.metalness.contents = NSNumber(value: 0); p.roughness.contents = NSNumber(value: 0.8); guard let d = pack.head.materials[name] else { Look.dress(p, Finish.all[name] ?? Finish()); return p }
        let c = (d.color ?? [1, 1, 1]).map(Double.init), glow = (d.glow ?? [0, 0, 0]).map(Double.init), top = max(1, c.max()!); p.lightingModel = .physicallyBased; p.isDoubleSided = d.two == true
        func tile(_ q: SCNMaterialProperty, _ n: String) { q.contents = Picture.named(n); q.wrapS = .repeat; q.wrapT = .repeat; q.minificationFilter = .linear; q.magnificationFilter = .linear; q.mipFilter = .linear; q.maxAnisotropy = 8 }
        if d.unlit == true { p.lightingModel = .constant; if let t = d.glowTex ?? d.tex { tile(p.diffuse, t) } else { let g = glow.max()! > 0 ? glow : c; p.diffuse.contents = UIColor(light: g[0], g[1], g[2]) } }
        else {
            if let t = d.tex { tile(p.diffuse, t); p.multiply.contents = UIColor(light: c[0] / top, c[1] / top, c[2] / top); p.diffuse.intensity = CGFloat(top) } else { p.diffuse.contents = UIColor(light: c[0], c[1], c[2]) }
            if let t = d.nrm { tile(p.normal, t); p.normal.intensity = CGFloat(d.bump ?? 1) }
            if let t = d.rgh { tile(p.roughness, t); p.roughness.textureComponents = .green; p.roughness.intensity = CGFloat(d.rough ?? 1) } else { p.roughness.contents = NSNumber(value: d.rough ?? 0.8) }
            p.metalness.contents = NSNumber(value: d.metal ?? 0); if let t = d.glowTex { tile(p.emission, t); p.emission.intensity = 0.6 } else if glow.max()! > 0 { p.emission.contents = UIColor(light: glow[0], glow[1], glow[2]) }
        }
        var finish = Finish.all[name] ?? Finish(); if d.leaf == true { finish.leaf = true }; Look.dress(p, finish, glows: d.glowTex != nil || glow.max()! > 0.002, tint: d.tex != nil)
        if let a = d.alpha, a < 1 { p.transparency = CGFloat(a); p.blendMode = .alpha; p.writesToDepthBuffer = false; p.transparencyMode = .dualLayer }
        if d.cut == true && d.leaf != true { p.blendMode = .alpha }
        // soft shadows darken whatever is under them. Never see-through: SceneKit draws anything it takes for solid without blending, hard edges and all
        if name == "contact" { let q = SCNMaterial(); q.name = name; q.lightingModel = .constant; q.diffuse.contents = UIColor.white; q.blendMode = .multiply; q.writesToDepthBuffer = false; q.transparency = 0.999; paints[name] = q; return q }
        return p
    }

    static func source(_ v: [F3], _ s: SCNGeometrySource.Semantic) -> SCNGeometrySource { v.withUnsafeBufferPointer { SCNGeometrySource(data: Data(buffer: $0), semantic: s, vectorCount: v.count, usesFloatComponents: true, componentsPerVector: 3, bytesPerComponent: 4, dataOffset: 0, dataStride: MemoryLayout<F3>.stride) } }
    static func source4(_ v: [SIMD4<Float>], _ s: SCNGeometrySource.Semantic) -> SCNGeometrySource { v.withUnsafeBufferPointer { SCNGeometrySource(data: Data(buffer: $0), semantic: s, vectorCount: v.count, usesFloatComponents: true, componentsPerVector: 4, bytesPerComponent: 4, dataOffset: 0, dataStride: 16) } }
    static func source2(_ v: [Float]) -> SCNGeometrySource { v.withUnsafeBufferPointer { SCNGeometrySource(data: Data(buffer: $0), semantic: .texcoord, vectorCount: v.count / 2, usesFloatComponents: true, componentsPerVector: 2, bytesPerComponent: 4, dataOffset: 0, dataStride: 8) } }
    static func element(_ i: [UInt32]) -> SCNGeometryElement { i.withUnsafeBufferPointer { SCNGeometryElement(data: Data(buffer: $0), primitiveType: .triangles, primitiveCount: i.count / 3, bytesPerIndex: 4) } }
    func sources(_ m: Pack.Mesh) -> [SCNGeometrySource] {
        var s = [Models.source(pack.points(m), .vertex), Models.source(pack.normals(m), .normal)]; if let c = pack.colours(m) { s.append(Models.source4(c, .color)) }; if let u = m.uv { s.append(Models.source2(pack.numbers(u, m.n * 2, Float.self))) } else if m.t == nil { s.append(Models.source2([Float](repeating: 0, count: m.n * 2))) }; for t in pack.makings(m) ?? [] { s.append(Models.source2(t)) }; return s
    }
    /// The same with holes through it. Leaves and such are only thinned out; anything solid is cut cleanly.
    func cut(_ i: Int, _ holes: [LightField.Box]) -> SCNGeometry {
        let m = pack.head.meshes[i]; if m.k2 != nil || m.k3 != nil { return shape(i, keep: { v in let x = Double(v.x), y = Double(v.y), z = Double(-v.z); return !holes.contains { b in x > b.lo.x && x < b.hi.x && y > b.lo.y && y < b.hi.y && z > b.lo.z && z < b.hi.z } }) }
        let c = Cut(pack, m, holes); var s = [Models.source(c.p, .vertex), Models.source(c.n, .normal)]; if let q = c.c { s.append(Models.source4(q, .color)) }; s.append(Models.source2(c.uv ?? [Float](repeating: 0, count: c.p.count * 2))); let g = SCNGeometry(sources: s, elements: [Models.element(c.i)]); g.materials = [paint(m.mat)]; return g
    }
    func shape(_ i: Int, keep: ((F3) -> Bool)? = nil) -> SCNGeometry {
        if let g = made[i] { return g }; let m = pack.head.meshes[i], from = sources(m); func lay(full: Bool, second: Bool = false) -> SCNGeometry {
        var t = pack.triangles(m, second: second, full: full); if let keep { let p = pack.points(m); var o: [UInt32] = []; o.reserveCapacity(t.count); for f in stride(from: 0, to: t.count, by: 3) where keep(p[Int(t[f])]) { o += t[f..<f + 3] }; t = o }
        let g = SCNGeometry(sources: from, elements: [Models.element(t)]); g.materials = [paint(m.mat)]; return g }
        // finely made things have a lighter copy for across the room
        let g = lay(full: true); if m.k2 != nil { g.levelsOfDetail = [SCNLevelOfDetail(geometry: lay(full: false, second: true), worldSpaceDistance: CGFloat(Town.leaves.0)), SCNLevelOfDetail(geometry: lay(full: false), worldSpaceDistance: CGFloat(Town.leaves.1))] } else if m.k3 != nil { g.levelsOfDetail = [SCNLevelOfDetail(geometry: lay(full: false), worldSpaceDistance: 11)] }; made[i] = g; return g
    }
}

/// Furniture and plants.
final class Things {
    private var packs = [Models("fitout"), Models("extras"), Models("scans")]
    /// Something that wasn't needed until now.
    func add(_ m: Models) { if !packs.contains(where: { $0.pack === m.pack }) { packs.append(m) } }
    var kit: Models { packs[0] }
    func parts(_ type: String) -> [(models: Models, mesh: Int)] { for p in packs { if let l = p.pack.head.items?[type] { return l.map { (p, $0) } } }; return [] }
}

/// Holds of every colour on one wall, in one shape.
struct HoldMaker {
    let moulds: Moulds, paint: SCNMaterial
    init() { moulds = Moulds(Models.open("moulds")); paint = SCNMaterial(); paint.name = "hold"; paint.lightingModel = .physicallyBased; paint.diffuse.contents = UIColor.white; paint.roughness.contents = NSNumber(value: 0.5); paint.metalness.contents = NSNumber(value: 0); Look.dress(paint, Finish(coat: 0.8, grit: 0.5, mould: true)) }
    func shape(_ w: PlacedWall, only: Int? = nil, today: Int = 0) -> SCNGeometry? {
        guard let g = made(w, only, false, today) else { return nil }
        // from across the room, a tenth of the triangles looks the same
        if let less = made(w, only, true, today) { g.levelsOfDetail = [SCNLevelOfDetail(geometry: less, worldSpaceDistance: 13)] }; return g
    }
    private func made(_ w: PlacedWall, _ only: Int?, _ small: Bool, _ today: Int) -> SCNGeometry? {
        guard let s = moulds.shape(w, tints: Content.shared.holdColors.map { UIColor(hex: $0.value).light }, only: only, small: small, today: today) else { return nil }
        let g = SCNGeometry(sources: [Models.source(s.p, .vertex), Models.source(s.n, .normal), Models.source(s.c, .color), Models.source2(s.t)], elements: [Models.element(s.i)]); g.materials = [paint]; return g
    }
}

/// Metalwork, ropes and webbing, made as they're needed.
extension Models {
    static let cords: [Cord.Kind: String] = [.red: "f_cordred", .blue: "f_cordblue", .tape: "f_cordtape"]
    func made(_ s: Shape, _ mat: String) -> SCNGeometry? {
        if s.i.isEmpty { return nil }
        let g = SCNGeometry(sources: [Models.source(s.p, .vertex), Models.source(s.n, .normal), Models.source(s.c, .color), Models.source2(s.t)], elements: [Models.element(s.i)]); g.materials = [paint(mat)]; return g
    }
    /// Many pieces of metalwork as one node, with a plainer copy for across the room. `mid` is where the node stands.
    func rigging(_ all: [Hung], mid: F3) -> SCNNode {
        let n = SCNNode(); n.position = SCNVector3(mid.x, mid.y, mid.z); let full = pack.gather(all, few: false), less = pack.gather(all, few: true)
        for (mat, shape) in full {
            var s = shape; s.p = s.p.map { $0 - mid }; guard let g = made(s, mat) else { continue }
            if var f = less[mat] { f.p = f.p.map { $0 - mid }; if let far = made(f, mat) { g.levelsOfDetail = [SCNLevelOfDetail(geometry: far, worldSpaceDistance: 9)] } }
            n.addChildNode(SCNNode(geometry: g))
        }
        return n
    }
    func ropes(_ all: [Cord], eye: V3) -> [(Cord.Kind, SCNGeometry)] {
        Cord.Kind.allCases.compactMap { k in var s = Shape(); for c in all where c.kind == k { c.tube(into: &s, eye: eye) }; return made(s, Models.cords[k]!).map { (k, $0) } }
    }
}
