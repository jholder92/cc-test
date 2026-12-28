import SceneKit
import UIKit
import ImageIO

typealias F3 = SIMD3<Float>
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
    static func draw(_ w: Int, _ h: Int, _ f: (CGContext) -> Void) -> UIImage { let r = UIGraphicsImageRenderer(size: CGSize(width: w, height: h), format: { let f = UIGraphicsImageRendererFormat(); f.scale = 1; f.opaque = false; return f }()); return r.image { f($0.cgContext) } }
}

/// One of the packs of models, and the shapes and materials made from it so far.
final class Models {
    let pack: Pack; private var paints: [String: SCNMaterial] = [:], made: [Int: SCNGeometry] = [:]
    init(_ name: String) { pack = Models.open(name) }
    static func open(_ name: String) -> Pack { let u = Bundle.main.url(forResource: name, withExtension: "gym")!, d = try! Data(contentsOf: u); return try! Pack((d as NSData).decompressed(using: .zlib) as Data) }

    func paint(_ name: String) -> SCNMaterial {
        if let p = paints[name] { return p }; let p = SCNMaterial(); paints[name] = p; p.name = name; p.lightingModel = .physicallyBased; p.diffuse.contents = UIColor.white; p.metalness.contents = NSNumber(value: 0); p.roughness.contents = NSNumber(value: 0.8); guard let d = pack.head.materials[name] else { return p }
        let c = (d.color ?? [1, 1, 1]).map(Double.init), glow = (d.glow ?? [0, 0, 0]).map(Double.init), top = max(1, c.max()!); p.lightingModel = .physicallyBased; p.isDoubleSided = d.two == true
        func tile(_ q: SCNMaterialProperty, _ n: String) { q.contents = Picture.named(n); q.wrapS = .repeat; q.wrapT = .repeat; q.minificationFilter = .linear; q.magnificationFilter = .linear; q.mipFilter = .linear; q.maxAnisotropy = 8 }
        if d.unlit == true { p.lightingModel = .constant; if let t = d.glowTex ?? d.tex { tile(p.diffuse, t) } else { let g = glow.max()! > 0 ? glow : c; p.diffuse.contents = UIColor(light: g[0], g[1], g[2]) } }
        else {
            if let t = d.tex { tile(p.diffuse, t); p.multiply.contents = UIColor(light: c[0] / top, c[1] / top, c[2] / top); p.diffuse.intensity = CGFloat(top) } else { p.diffuse.contents = UIColor(light: c[0], c[1], c[2]) }
            if let t = d.nrm { tile(p.normal, t); p.normal.intensity = CGFloat(d.bump ?? 1) }
            if let t = d.rgh { tile(p.roughness, t); p.roughness.textureComponents = .green; p.roughness.intensity = CGFloat(d.rough ?? 1) } else { p.roughness.contents = NSNumber(value: d.rough ?? 0.8) }
            p.metalness.contents = NSNumber(value: d.metal ?? 0); if let t = d.glowTex { tile(p.emission, t); p.emission.intensity = 0.6 } else if glow.max()! > 0 { p.emission.contents = UIColor(light: glow[0], glow[1], glow[2]) }
        }
        if let a = d.alpha, a < 1 { p.transparency = CGFloat(a); p.blendMode = .alpha; p.writesToDepthBuffer = false; p.transparencyMode = .dualLayer }
        if d.cut == true { p.blendMode = .alpha }
        if name == "contact" { p.diffuse.contents = UIColor.white; p.blendMode = .alpha; p.writesToDepthBuffer = false; p.transparencyMode = .aOne }
        return p
    }

    static func source(_ v: [F3], _ s: SCNGeometrySource.Semantic) -> SCNGeometrySource { v.withUnsafeBufferPointer { SCNGeometrySource(data: Data(buffer: $0), semantic: s, vectorCount: v.count, usesFloatComponents: true, componentsPerVector: 3, bytesPerComponent: 4, dataOffset: 0, dataStride: MemoryLayout<F3>.stride) } }
    static func source4(_ v: [SIMD4<Float>], _ s: SCNGeometrySource.Semantic) -> SCNGeometrySource { v.withUnsafeBufferPointer { SCNGeometrySource(data: Data(buffer: $0), semantic: s, vectorCount: v.count, usesFloatComponents: true, componentsPerVector: 4, bytesPerComponent: 4, dataOffset: 0, dataStride: 16) } }
    static func source2(_ v: [Float]) -> SCNGeometrySource { v.withUnsafeBufferPointer { SCNGeometrySource(data: Data(buffer: $0), semantic: .texcoord, vectorCount: v.count / 2, usesFloatComponents: true, componentsPerVector: 2, bytesPerComponent: 4, dataOffset: 0, dataStride: 8) } }
    static func element(_ i: [UInt32]) -> SCNGeometryElement { i.withUnsafeBufferPointer { SCNGeometryElement(data: Data(buffer: $0), primitiveType: .triangles, primitiveCount: i.count / 3, bytesPerIndex: 4) } }
    static let toLight: [Float] = (0...255).map { pow(Float($0) / 255, 2.2) }

    func normals(_ m: Pack.Mesh) -> [F3] { let q = pack.numbers(m.m, m.n * 3, Int8.self); return (0..<m.n).map { (i: Int) -> F3 in let j = 3 * i, x = Float(q[j]), y = Float(q[j + 1]) + 1e-5, z = Float(q[j + 2]); return simd_normalize(F3(x, y, z)) } }
    func colours(_ m: Pack.Mesh) -> [SIMD4<Float>]? { m.c.map { let q = pack.numbers($0, m.n * 4, UInt8.self), l = Models.toLight; return (0..<m.n).map { (i: Int) -> SIMD4<Float> in let j = 4 * i, a = Float(q[j + 3]) / 255; return SIMD4<Float>(l[Int(q[j])], l[Int(q[j + 1])], l[Int(q[j + 2])], a) } } }
    func sources(_ m: Pack.Mesh) -> [SCNGeometrySource] {
        var s = [Models.source(pack.points(m), .vertex), Models.source(normals(m), .normal)]; if let c = colours(m) { s.append(Models.source4(c, .color)) }; if let u = m.uv { s.append(Models.source2(pack.numbers(u, m.n * 2, Float.self))) }; return s
    }
    func shape(_ i: Int, keep: ((F3) -> Bool)? = nil) -> SCNGeometry {
        if let g = made[i] { return g }; let m = pack.head.meshes[i]; var t = pack.triangles(m)
        if let keep { let p = pack.points(m); var o: [UInt32] = []; o.reserveCapacity(t.count); for f in stride(from: 0, to: t.count, by: 3) where keep(p[Int(t[f])]) { o += t[f..<f + 3] }; t = o }
        let g = SCNGeometry(sources: sources(m), elements: [Models.element(t)]); g.materials = [paint(m.mat)]; made[i] = g; return g
    }
}

/// Holds of every colour on one wall, joined into a single shape so the phone draws them all at once.
struct HoldMaker {
    struct Mould { var p: [F3], n: [F3], c: [F3], i: [UInt32] }
    private var moulds: [String: Mould] = [:]; let paint: SCNMaterial
    init(_ m: Models) {
        for (k, i) in m.pack.head.holds ?? [:] { let q = m.pack.head.meshes[i]; moulds[k] = Mould(p: m.pack.points(q), n: m.normals(q), c: m.colours(q)?.map { F3($0.x, $0.y, $0.z) } ?? Array(repeating: F3(1, 1, 1), count: q.n), i: m.pack.triangles(q)) }
        paint = SCNMaterial(); paint.lightingModel = .physicallyBased; paint.diffuse.contents = UIColor.white; paint.roughness.contents = NSNumber(value: 0.5); paint.metalness.contents = NSNumber(value: 0)
    }
    /// In the wall's own space, before it is stood in the room.
    func shape(_ w: PlacedWall, only: Int? = nil) -> SCNGeometry? {
        let sh = w.frame.shape, W = Double(w.width), base = w.frame.base, tints = Content.shared.holdColors.map { UIColor(hex: $0.value).light }; var P: [F3] = [], N: [F3] = [], C: [F3] = [], I: [UInt32] = []
        for r in w.routes where only == nil || r.id == only { let col = tints[r.color % tints.count]
            for h in r.holds {
                let kind = h.isVolume ? (h.rot > 1 ? "volume_wedge" : h.rot > 0.3 ? "volume_dome" : "volume") : h.shape.rawValue; guard let m = moulds[kind] ?? moulds["jug"] else { continue }
                // the wall is drawn mirrored: u runs right to left across its own floor plan
                func flat(_ v: V3) -> F3 { F3(Float(-v.x), Float(v.y), Float(-v.z)) }
                let q = sh.point(h.u, h.s), at = F3(Float(W - q.x), Float(q.y), Float(-(base + q.z))), n = flat(sh.outward(h.u, h.s)), up0 = flat(sh.upward(h.u, h.s)), right0 = simd_normalize(simd_cross(up0, n)), c = Float(cos(h.rot)), s = Float(sin(h.rot)), up = up0 * c - right0 * s, right = simd_cross(up, n), k = Float(h.size), from = UInt32(P.count)
                // moulds face away from the panel along their own -z
                for i in m.p.indices { let p = m.p[i] * k, d = m.n[i]; let px: F3 = right * (-p.x), py: F3 = up * p.y, pz: F3 = n * (-p.z), dx: F3 = right * (-d.x), dy: F3 = up * d.y, dz: F3 = n * (-d.z); P.append(at + px + py + pz); N.append(simd_normalize(dx + dy + dz)); C.append(m.c[i] * (h.isVolume ? mix(col, F3(0.6, 0.6, 0.6), 0.5) : col)) }
                I += m.i.map { $0 + from }
            } }
        guard !I.isEmpty else { return nil }; let g = SCNGeometry(sources: [Models.source(P, .vertex), Models.source(N, .normal), Models.source(C, .color)], elements: [Models.element(I)]); g.materials = [paint]; return g
    }
    private func mix(_ a: F3, _ b: F3, _ k: Float) -> F3 { a + (b - a) * k }
}
