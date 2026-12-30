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
    private static var squashed: [String: MTLTexture] = [:]
    /// In the form the graphics chip reads directly, which takes a quarter of the memory or less (tools/pix.py). Only computers without one of Apple's chips need the plain picture.
    static func named(_ n: String) -> Any? {
        if let t = squashed[n] { return t }; if let t = chip(n) { squashed[n] = t; return t }; return plain(n)
    }
    #if os(WASI)
    // in a browser the page looks after pictures, and only needs to know which
    private static func chip(_ n: String) -> MTLTexture? { nil }
    private static func plain(_ n: String) -> CGImage? { CGImage(name: n) }
    static func forget() {}
    #else
    private static func chip(_ n: String) -> MTLTexture? {
        guard let g = Look.device, g.supportsFamily(.apple2), let u = Bundle.main.url(forResource: n, withExtension: "pix"), let d = try? Data(contentsOf: u, options: .alwaysMapped), d.count > 20 else { return nil }
        let h: [Int] = d.withUnsafeBytes { r in (0..<5).map { Int(r.loadUnaligned(fromByteOffset: $0 * 4, as: UInt32.self)) } }, block = h[2], form: MTLPixelFormat = h[3] == 1 ? (block == 4 ? .astc_4x4_srgb : .astc_5x5_srgb) : (block == 4 ? .astc_4x4_ldr : .astc_5x5_ldr)
        guard let raw = try? (d.subdata(in: 20..<d.count) as NSData).decompressed(using: .zlib) else { return nil }
        let q = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: form, width: h[0], height: h[1], mipmapped: true); q.mipmapLevelCount = h[4]; q.usage = .shaderRead; q.storageMode = .shared; guard let t = g.makeTexture(descriptor: q) else { return nil }
        var at = 0; for l in 0..<h[4] { let w = max(1, h[0] >> l), y = max(1, h[1] >> l), row = (w + block - 1) / block * 16, all = row * ((y + block - 1) / block); if at + all > raw.length { return nil }; t.replace(region: MTLRegionMake2D(0, 0, w, y), mipmapLevel: l, withBytes: raw.bytes + at, bytesPerRow: row); at += all }
        t.label = n; return t
    }
    private static func plain(_ n: String) -> CGImage? {
        if let i = kept[n] { return i }; guard let u = Bundle.main.url(forResource: n, withExtension: "webp"), let s = CGImageSourceCreateWithURL(u as CFURL, nil), let p = CGImageSourceCopyPropertiesAtIndex(s, 0, nil) as? [CFString: Any], let w = p[kCGImagePropertyPixelWidth] as? Int, let h = p[kCGImagePropertyPixelHeight] as? Int, w > 0, h > 0 else { return nil }
        let film = Film(u, w, h); var calls = CGDataProviderDirectCallbacks(version: 0, getBytePointer: { info in info.flatMap { Unmanaged<Film>.fromOpaque($0).takeUnretainedValue().develop() } }, releaseBytePointer: { _, at in free(UnsafeMutableRawPointer(mutating: at)) }, getBytesAtPosition: nil, releaseInfo: { info in if let info { Unmanaged<Film>.fromOpaque(info).release() } })
        let held = Unmanaged.passRetained(film); guard let d = CGDataProvider(directInfo: held.toOpaque(), size: off_t(w * h * 4), callbacks: &calls) else { held.release(); return nil }
        // straight copies in a plain format, which every graphics chip reads quickly
        let out = CGImage(width: w, height: h, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue), provider: d, decode: nil, shouldInterpolate: true, intent: .defaultIntent); kept[n] = out; return out
    }
    static func forget() { kept = [:]; squashed = [:] }
    /// A picture that is only unpacked while the graphics chip is taking its copy. Keeping every one unpacked as well would use hundreds of megabytes.
    private final class Film { let url: URL, w: Int, h: Int; init(_ u: URL, _ w: Int, _ h: Int) { url = u; self.w = w; self.h = h }
        func develop() -> UnsafeRawPointer? {
            guard let m = calloc(w * h, 4) else { return nil }
            autoreleasepool { if let s = CGImageSourceCreateWithURL(url as CFURL, nil), let i = CGImageSourceCreateImageAtIndex(s, 0, [kCGImageSourceShouldCache: false] as CFDictionary), let c = CGContext(data: m, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) { c.draw(i, in: CGRect(x: 0, y: 0, width: w, height: h)) } }
            return UnsafeRawPointer(m)
        }
    }
    #endif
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
    static func fetch(_ name: String, then: @escaping () -> Void) { if read[name] != nil { then(); return }
        #if os(WASI)
        if !Bundle.arrived([name]) { DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { fetch(name, then: then) }; return }
        #endif
        DispatchQueue.global(qos: .userInitiated).async { let p = unpack(name); DispatchQueue.main.async { read[name] = p; then() } } }
    /// Unpacked once into a file the phone can read bits of as they're needed. Held in memory, all of them together come to half a gigabyte.
    private static func unpack(_ name: String) -> Pack {
        #if os(WASI)
        return try! Pack(Data(contentsOf: Bundle.main.url(forResource: name, withExtension: "gym")!))
        #else
        let u = Bundle.main.url(forResource: name, withExtension: "gym")!, d = try! Data(contentsOf: u, options: .alwaysMapped), files = FileManager.default
        var mark: UInt64 = 0xcbf29ce484222325; d.withUnsafeBytes { r in for i in 0..<(r.count / 8) { mark = (mark ^ r.loadUnaligned(fromByteOffset: i * 8, as: UInt64.self)) &* 0x100000001b3 } }
        let home = files.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("Models", isDirectory: true), file = home.appendingPathComponent("\(name).\(String(mark, radix: 16)).\(d.count)")
        if let q = try? Data(contentsOf: file, options: .alwaysMapped), let p = try? Pack(q) { return p }
        let raw = try! (d as NSData).decompressed(using: .zlib) as Data; try? files.createDirectory(at: home, withIntermediateDirectories: true); for old in (try? files.contentsOfDirectory(atPath: home.path)) ?? [] where old.hasPrefix(name + ".") { try? files.removeItem(at: home.appendingPathComponent(old)) }
        if (try? raw.write(to: file, options: .atomic)) != nil, let q = try? Data(contentsOf: file, options: .alwaysMapped), let p = try? Pack(q) { return p }; return try! Pack(raw)
        #endif
    }
    /// Let go of every shape and material made so far.
    func clear() { made = [:]; paints = [:] }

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

    /// Three numbers for each point, without the empty fourth one Swift keeps beside them.
    static func source(_ v: [F3], _ s: SCNGeometrySource.Semantic) -> SCNGeometrySource {
        let n = v.count, tight = [Float](unsafeUninitializedCapacity: n * 3) { b, c in for i in 0..<n { let q = v[i]; b[3 * i] = q.x; b[3 * i + 1] = q.y; b[3 * i + 2] = q.z }; c = n * 3 }
        return tight.withUnsafeBufferPointer { SCNGeometrySource(data: Data(buffer: $0), semantic: s, vectorCount: n, usesFloatComponents: true, componentsPerVector: 3, bytesPerComponent: 4, dataOffset: 0, dataStride: 12) }
    }
    /// Something that never changes, kept in one piece of memory that the graphics chip reads directly. SceneKit otherwise keeps a copy for itself and gives the chip another.
    /// Only for materials without a bump picture. SceneKit can't work out which way bumps face on a shape it has no copy of, and draws the whole thing black.
    #if os(WASI)
    static func settled(_ from: [SCNGeometrySource], _ e: SCNGeometryElement) -> SCNGeometry { SCNGeometry(sources: from, elements: [e]) }
    #else
    static func settled(_ from: [SCNGeometrySource], _ e: SCNGeometryElement) -> SCNGeometry {
        guard let d = Look.device, let first = from.first(where: { $0.semantic == .vertex }), first.vectorCount > 0, e.primitiveCount > 0, e.bytesPerIndex == 4 else { return SCNGeometry(sources: from, elements: [e]) }
        var shared: [SCNGeometrySource] = []
        for s in from {
            let form: MTLVertexFormat = s.componentsPerVector == 2 ? .float2 : s.componentsPerVector == 3 ? .float3 : .float4
            guard s.usesFloatComponents, s.bytesPerComponent == 4, s.dataOffset == 0, let b = buffer(d, s.data) else { return SCNGeometry(sources: from, elements: [e]) }
            shared.append(SCNGeometrySource(buffer: b, vertexFormat: form, semantic: s.semantic, vertexCount: s.vectorCount, dataOffset: 0, dataStride: s.dataStride))
        }
        guard let i = buffer(d, e.data) else { return SCNGeometry(sources: from, elements: [e]) }
        let g = SCNGeometry(sources: shared, elements: [SCNGeometryElement(buffer: i, primitiveType: .triangles, primitiveCount: e.primitiveCount, bytesPerIndex: 4)])
        // SceneKit doesn't look inside, so it has to be told how big the thing is
        var lo = F3(repeating: .infinity), hi = F3(repeating: -.infinity); let step = first.dataStride, count = first.vectorCount
        first.data.withUnsafeBytes { r in for k in 0..<count { let q = F3(r.loadUnaligned(fromByteOffset: k * step, as: Float.self), r.loadUnaligned(fromByteOffset: k * step + 4, as: Float.self), r.loadUnaligned(fromByteOffset: k * step + 8, as: Float.self)); lo = simd_min(lo, q); hi = simd_max(hi, q) } }
        g.boundingBox = (min: SCNVector3(lo.x, lo.y, lo.z), max: SCNVector3(hi.x, hi.y, hi.z)); return g
    }
    private static func buffer(_ d: MTLDevice, _ v: Data) -> MTLBuffer? { v.withUnsafeBytes { r in r.count == 0 ? nil : d.makeBuffer(bytes: r.baseAddress!, length: r.count, options: .storageModeShared) } }
    #endif
    /// Only the points these triangles use. The plainer copy of something for across the room would otherwise carry every point of the fine one.
    static func thin(_ from: [SCNGeometrySource], _ t: [UInt32]) -> (sources: [SCNGeometrySource], triangles: [UInt32]) {
        guard let all = from.first?.vectorCount, !t.isEmpty, !from.contains(where: { $0.vectorCount != all || $0.dataOffset != 0 }) else { return (from, t) }
        var place = [UInt32](repeating: .max, count: all), used: [Int] = [], to = t; for i in 0..<t.count { let v = Int(t[i]); if place[v] == .max { place[v] = UInt32(used.count); used.append(v) }; to[i] = place[v] }
        if used.count * 10 > all * 7 { return (from, t) }
        let less = from.map { s -> SCNGeometrySource in
            let step = s.dataStride, was = s.data; var d = Data(count: used.count * step)
            d.withUnsafeMutableBytes { (q: UnsafeMutableRawBufferPointer) in was.withUnsafeBytes { (p: UnsafeRawBufferPointer) in for i in 0..<used.count { (q.baseAddress! + i * step).copyMemory(from: p.baseAddress! + used[i] * step, byteCount: step) } } }
            return SCNGeometrySource(data: d, semantic: s.semantic, vectorCount: used.count, usesFloatComponents: s.usesFloatComponents, componentsPerVector: s.componentsPerVector, bytesPerComponent: s.bytesPerComponent, dataOffset: 0, dataStride: step)
        }
        return (less, to)
    }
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
        let q = Models.thin(from, t), g = SCNGeometry(sources: q.sources, elements: [Models.element(q.triangles)]); g.materials = [paint(m.mat)]; return g }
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
    func clear() { packs.forEach { $0.clear() } }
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
        let g = Models.settled([Models.source(s.p, .vertex), Models.source(s.n, .normal), Models.source(s.c, .color), Models.source2(s.t)], Models.element(s.i)); g.materials = [paint]; return g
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
