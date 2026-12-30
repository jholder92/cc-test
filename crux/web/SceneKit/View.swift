import Foundation
import UIKit
import Bridge

/// The picture: finds what's in sight, how finely to draw it, and hands the browser one short list for each pass.
public final class SCNView: UIView {
    public var scene: SCNScene?, pointOfView: SCNNode?, isPlaying = true, rendersContinuously = true, device: MTLDevice?, clock = 0.0, counts = (draws: 0, things: 0, triangles: 0)
    /// How far apart the lamps' light is felt, and anything else the game wants to tell the shaders.
    public var extra = [Float](repeating: 0, count: 32)
    public func prepare(_ l: [Any], completionHandler: ((Bool) -> Void)?) { completionHandler?(true) }

    private var toClip = simd_float4x4.one, fromClip = simd_float4x4.one, toView = simd_float4x4.one, near: Float = 0.4, far: Float = 420, ortho = false, half = SIMD2<Float>(1, 1)
    /// Where the eye is and what it can see. Kept from the last picture, for fingers.
    private func aim() {
        guard let n = pointOfView, let c = n.camera else { return }; let w = n.simdWorldTransform; toView = w.inverse; near = Float(c.zNear); far = Float(c.zFar); ortho = c.usesOrthographicProjection
        let a = Float(max(1, bounds.width) / max(1, bounds.height)), t = ortho ? Float(c.orthographicScale) : tan(Float(c.fieldOfView) * .pi / 360); half = SIMD2(t * a, t)
        // nearest is one and furthest is nothing, which keeps distant things from flickering
        let p = ortho ? simd_float4x4(SIMD4(1 / half.x, 0, 0, 0), SIMD4(0, 1 / half.y, 0, 0), SIMD4(0, 0, 1 / (far - near), 0), SIMD4(0, 0, far / (far - near), 1)) : simd_float4x4(SIMD4(1 / half.x, 0, 0, 0), SIMD4(0, 1 / half.y, 0, 0), SIMD4(0, 0, near / (far - near), -1), SIMD4(0, 0, near * far / (far - near), 0))
        toClip = p * toView; fromClip = toClip.inverse
    }
    public func projectPoint(_ p: SCNVector3) -> SCNVector3 { let q = toClip * SIMD4(p.v, 1); if q.w <= 0 { return SCNVector3(-1e4, -1e4, 2) }; let z = 1 - q.z / q.w; return SCNVector3((q.x / q.w * 0.5 + 0.5) * Float(bounds.width), (0.5 - q.y / q.w * 0.5) * Float(bounds.height), z) }
    public func unprojectPoint(_ p: SCNVector3) -> SCNVector3 { let q = fromClip * SIMD4(p.x / Float(max(1, bounds.width)) * 2 - 1, 1 - p.y / Float(max(1, bounds.height)) * 2, 1 - p.z, 1); return SCNVector3(q.x / q.w, q.y / q.w, q.z / q.w) }

    /// A photo from somewhere else in the same scene. The page develops it in its own time.
    private static var taken = 0
    public static func photo(_ s: SCNScene, _ from: SCNNode, _ w: Int, _ h: Int) -> UIImage { taken += 1; let v = SCNView(); v.aside = true; v.frame = CGRect(x: 0, y: 0, width: w, height: h); v.scene = s; v.pointOfView = from; v.clock = 1; from.stale = true; from.world = from.simdWorldTransform; said("snap:\(taken)") { js_tell(6, $0, $1, Double(w), Double(h)) }; v.draw(0); return UIImage(cgImage: CGImage(name: "snap:\(taken)")) }

    // ---------------------------------------------------------------- lamps with shadows of their own
    /// A lamp that shines down: where it hangs, how wide its light is and how far down it goes.
    public struct Glower { var p: SIMD3<Float>, t: Float, far: Float; public init(p: SIMD3<Float>, t: Float, far: Float) { self.p = p; self.t = t; self.far = far } }
    nonisolated(unsafe) public static var glowers: [Glower] = [], houses = 0, glowing = SIMD3<Float>()
    /// Stained windows, which colour the sun on its way in.
    nonisolated(unsafe) public static var panes: [SCNNode] = []
    private var live: [Bool] = [], close: [Float] = [], still: [Draw] = [], stirring: [Draw] = [], shining = false, held: Int32 = 0, redone: [Int32] = [], aside = false
    private var lampsOn: Bool { !SCNView.glowers.isEmpty && SCNView.glowing.x + SCNView.glowing.y + SCNView.glowing.z > 0.01 }
    /// Which lamps light something you can see.
    private func waken() { live = SCNView.glowers.map { l in let h = l.p.y, r = max(1, h * l.t * 0.85), c = SIMD3(l.p.x, 0.6, l.p.z); if simd_length(c - eye) > 60 { return false }; for q in sides { if q.x * c.x + q.y * c.y + q.z * c.z + q.w < -r { return false } }; return true } }
    /// Put something in the shadow lists of the lamps it's under.
    private func cast(_ n: SCNNode, _ whole: SCNGeometry, _ paint: SCNMaterial, _ w: simd_float4x4, _ mid: SIMD3<Float>, _ r: Float, _ into: inout [Draw], all: Bool, _ which: Range<Int>) {
        var at: Int32 = -1, skin: Int32 = -1, g = whole, flip = false, least: Float = 1e9
        // somebody walking about only needs the few lamps that light them most: the rest are too faint to see a shadow from
        if !all { close.removeAll(keepingCapacity: true); for i in which where i < SCNView.houses && live[i] { let q = SCNView.glowers[i].p - mid, d: Float = q.x * q.x + q.z * q.z + q.y * q.y * 0.5; close.append(d) }; if close.count > 5 { close.sort(); least = close[4] } }
        for i in which where all || live[i] { let l = SCNView.glowers[i]
            let x = l.p.x - mid.x, y = l.p.y - mid.y, z = l.p.z - mid.z; if y + r < 0.3 || y - r > l.far { continue }; let wide = l.t * (y + r) + r; if abs(x) > wide || abs(z) > wide || (i < SCNView.houses && x * x + z * z + y * y * 0.5 > least) { continue }
            if at < 0 {
                if let q = whole.levelsOfDetail { for e in q where e.worldSpaceDistance <= 14 { if let h = e.geometry { g = h } } }; if g.body.points == 0 { return }; if !g.body.sent { g.body.send() }; if paint.dirty { send(paint) }
                var m = w; if let k = n.skinner { skin = pose(k); m = .one } else { let a = SIMD3(w.columns.0.x, w.columns.0.y, w.columns.0.z), b = SIMD3(w.columns.1.x, w.columns.1.y, w.columns.1.z), c = SIMD3(w.columns.2.x, w.columns.2.y, w.columns.2.z); flip = simd_dot(simd_cross(a, b), c) < 0 }; places.append(m); at = Int32(places.count - 1)
            }
            into.append(Draw(key: UInt64(UInt32(bitPattern: g.body.id)) << 32 | UInt64(UInt32(bitPattern: paint.id)) << 1 | (flip ? 1 : 0), mesh: g.body.id, mat: paint.id, at: at, skin: skin, seen: 0, flip: flip, shade: r > 9 ? 0 : 1, far: Float(i), order: 0))
        }
    }
    // Everything that isn't moving is drawn once for each lamp and kept. When something is built, moved or taken away, only the lamps above it are drawn again, a few in each picture: a big gym has over a hundred, and doing the lot at once holds everything up.
    private struct Laid { let n: SCNNode, body: Int32, mid: SIMD3<Float>, r: Float }
    nonisolated(unsafe) private static var laid: [Laid] = [], due: [Bool] = [], shot: UInt32 = 0
    /// Every lamp, or just this one, has to be drawn again.
    public static func relamp(_ i: Int? = nil) { if due.count != houses { due = [Bool](repeating: true, count: houses) }; if let i { if i < houses { due[i] = true } } else { for k in due.indices { due[k] = true } } }
    private static func touch(_ mid: SIMD3<Float>, _ r: Float) { for i in 0..<min(houses, due.count, glowers.count) where !due[i] { let l = glowers[i], y = l.p.y - mid.y; if y + r < 0.3 || y - r > l.far { continue }; let wide = l.t * (y + r) + r; if abs(l.p.x - mid.x) <= wide && abs(l.p.z - mid.z) <= wide { due[i] = true } } }
    @inline(__always) private func keep(_ n: SCNNode, _ body: Int32, _ mid: SIMD3<Float>, _ r: Float) {
        if aside { return }; if n.laid != body { if n.laid == 0 { SCNView.laid.append(Laid(n: n, body: body, mid: mid, r: r)); n.laid = body; SCNView.touch(mid, r) } else { return } }; if n.stamp != SCNView.shot { n.stamp = SCNView.shot; held += 1 }
    }
    /// What went away since last time, and then the lamps whose turn it is.
    private func settle() {
        redone.removeAll(keepingCapacity: true); if aside { return }; if SCNView.due.count != SCNView.houses { SCNView.relamp() }
        if Int(held) != SCNView.laid.count { let now = SCNView.shot; SCNView.laid.removeAll { q in if q.n.stamp == now { return false }; q.n.laid = 0; q.n.need = min(20_000, q.n.need * 3); SCNView.touch(q.mid, q.r); return true } }
        guard SCNView.due.contains(true) else { return }
        let l = SCNView.due.indices.filter { SCNView.due[$0] }.map { i -> (Int, Float) in let p = SCNView.glowers[i].p - eye; return (i, simd_length(p) + (live[i] ? 0 : 1000)) }.sorted { $0.1 < $1.1 }; var spent = 0
        for (i, _) in l { if redone.count == 8 || spent > 500_000 { break }; SCNView.due[i] = false; redone.append(Int32(i)); let was = still.count
            for q in SCNView.laid { guard let g = q.n.geometry, let paint = g.materials.first, !(paint.blends && !paint.hidden), g.body.points > 0 else { continue }; cast(q.n, g, paint, q.n.world, q.mid, q.r, &still, all: true, i..<(i + 1)); if still.count > was, still.last!.far == Float(i), spent >= 0 { spent += still.last!.mesh == g.body.id ? g.body.points : 200 } }
        }
    }
    @inline(__always) private func reach(_ w: simd_float4x4, _ lo: SIMD3<Float>, _ hi: SIMD3<Float>) -> (SIMD3<Float>, Float) { let c = (lo + hi) * 0.5, h = (hi - lo) * 0.5, q = w * SIMD4(c, 1); return (SIMD3(q.x, q.y, q.z), simd_length(simd_abs3(w.columns.0) * h.x + simd_abs3(w.columns.1) * h.y + simd_abs3(w.columns.2) * h.z)) }

    // ---------------------------------------------------------------- one picture
    private struct Draw { var key: UInt64, mesh: Int32, mat: Int32, at: Int32, skin: Int32, seen: UInt8, flip: Bool, shade: Float, far: Float, order: Int32 }
    private var draws: [Draw] = [], places: [simd_float4x4] = [], bones: [Float] = [], bare: [(SCNSkinner, Int32)] = [], sides: [SIMD4<Float>] = [], suns: [(m: simd_float4x4, mid: SIMD3<Float>, x: SIMD3<Float>, y: SIMD3<Float>, z: SIMD3<Float>, r: Float)] = [], lamps: [(SIMD4<Float>, SIMD4<Float>)] = []
    private var eye = SIMD3<Float>(), skins: [ObjectIdentifier: Int32] = [:], instances: [Float] = [], out: [UInt32] = [], dots: [Float] = []

    public func draw(_ dt: Double) {
        guard let s = scene, pointOfView != nil else { return }; clock += dt; SCNAction.step(dt); s.step(dt); walk(s.rootNode, simd_float4x4.one, 1, false, true); aim(); let c = pointOfView!.world.columns.3; eye = SIMD3(c.x, c.y, c.z)
        draws.removeAll(keepingCapacity: true); places.removeAll(keepingCapacity: true); bones.removeAll(keepingCapacity: true); skins.removeAll(keepingCapacity: true); lamps.removeAll(keepingCapacity: true); dots.removeAll(keepingCapacity: true)
        let m = toClip, r0 = SIMD4(m.columns.0.x, m.columns.1.x, m.columns.2.x, m.columns.3.x), r1 = SIMD4(m.columns.0.y, m.columns.1.y, m.columns.2.y, m.columns.3.y), r3 = SIMD4(m.columns.0.w, m.columns.1.w, m.columns.2.w, m.columns.3.w)
        sides = [r3 + r0, r3 - r0, r3 + r1, r3 - r1].map { $0 / max(1e-9, simd_length(SIMD3($0.x, $0.y, $0.z))) }
        var sun: SCNNode?; find(s.rootNode, &sun); shadows(sun); let lamps = lampsOn; still.removeAll(keepingCapacity: true); stirring.removeAll(keepingCapacity: true); shining = lamps; if lamps { waken(); held = 0; if !aside { SCNView.shot &+= 1 } }; gather(s.rootNode, 1); if lamps { settle() }; finish(s, sun)
    }
    private func find(_ n: SCNNode, _ sun: inout SCNNode?) { for c in n.childNodes { if c.light?.type == .directional { sun = c; return } } }
    /// Bring every node's place up to date.
    private func walk(_ n: SCNNode, _ above: simd_float4x4, _ depth: Int, _ moved: Bool, _ root: Bool) {
        if n.isHidden { return }; if n.stale { n.place() }; let new = moved || n.moved; if new { n.world = root ? n.local : above * n.local; n.moved = false; n.calm = 0 } else if n.calm < 100_000 { n.calm += 1 }
        for c in n.childNodes { if c.isHidden { if new { c.moved = true }; continue }; walk(c, n.world, depth + 1, new, false) }
    }
    /// Three squares of shadow, each covering more of the street than the last.
    private func shadows(_ sun: SCNNode?) {
        suns.removeAll(keepingCapacity: true); guard let sun, let l = sun.light, l.castsShadow else { return }; let w = sun.simdWorldTransform, x = simd_normalize(SIMD3(w.columns.0.x, w.columns.0.y, w.columns.0.z)), y = simd_normalize(SIMD3(w.columns.1.x, w.columns.1.y, w.columns.1.z)), z = simd_normalize(SIMD3(w.columns.2.x, w.columns.2.y, w.columns.2.z)), mid = SIMD3(w.columns.3.x, w.columns.3.y, w.columns.3.z) - z * 45
        let size = Float(l.orthographicScale)
        for r in [size * 0.42, size, 62] as [Float] {
            // whole steps, so that edges hold still while you move
            let step = 2 * r / 2048, u = (simd_dot(mid, x) / step).rounded() * step, v = (simd_dot(mid, y) / step).rounded() * step, d = simd_dot(mid, z), at: SIMD3<Float> = x * u + y * v + z * d, deep: Float = max(48, r * 1.6)
            let m = simd_float4x4(SIMD4(x.x / r, y.x / r, z.x / (2 * deep), 0), SIMD4(x.y / r, y.y / r, z.y / (2 * deep), 0), SIMD4(x.z / r, y.z / r, z.z / (2 * deep), 0), SIMD4(-simd_dot(at, x) / r, -simd_dot(at, y) / r, 0.5 - simd_dot(at, z) / (2 * deep), 1)); suns.append((m, at, x, y, z, r))
        }
    }
    private func gather(_ n: SCNNode, _ shade: Float) {
        if n.isHidden { return }; let shade = shade * Float(n.opacity); if shade < 0.01 { return }
        if let g = n.geometry { add(n, g, shade) }; if let l = n.light, l.type == .omni || l.type == .spot { let c = (l.color as? UIColor)?.linear ?? SIMD4(1, 1, 1, 1), p = n.world.columns.3, k = Float(l.intensity) / 1000; lamps.append((SIMD4(p.x, p.y, p.z, Float(l.attenuationEndDistance)), SIMD4(c.x * k, c.y * k, c.z * k, 0))) }
        for c in n.childNodes { gather(c, shade) }
    }
    private func add(_ n: SCNNode, _ whole: SCNGeometry, _ shade: Float) {
        guard let paint = whole.materials.first else { return }; var w = n.world, mid: SIMD3<Float>, r: Float; let k = n.skinner
        if n.constraints != nil { let e = pointOfView!.world, s = SIMD3(simd_length(SIMD3(w.columns.0.x, w.columns.0.y, w.columns.0.z)), simd_length(SIMD3(w.columns.1.x, w.columns.1.y, w.columns.1.z)), Float(1)); w = simd_float4x4(e.columns.0 * s.x, e.columns.1 * s.y, e.columns.2, w.columns.3) }
        if let k, let b = k.bones.first { let c = b.world.columns.3; mid = SIMD3(c.x, c.y, c.z); if let o = n.ownBox { r = simd_length(o.1.v - o.0.v) / 2 } else { r = 1.7; if k.bones.count > 1 { let h = k.bones[1].world.columns.3; mid = SIMD3(h.x, h.y, h.z) } } }
        else { let o = n.ownBox, lo = o?.0.v ?? whole.body.lo, hi = o?.1.v ?? whole.body.hi; if whole.body.points == 0 { return }; let c = (lo + hi) * 0.5, h = (hi - lo) * 0.5, q = w * SIMD4(c, 1); mid = SIMD3(q.x, q.y, q.z)
            let ax = simd_abs3(w.columns.0) * h.x, ay = simd_abs3(w.columns.1) * h.y, az = simd_abs3(w.columns.2) * h.z; r = simd_length(ax + ay + az) }
        var seen: UInt8 = 0; if !paint.hidden { var ok = true; for p in sides { if p.x * mid.x + p.y * mid.y + p.z * mid.z + p.w < -r { ok = false; break } }; if ok { seen = 1 } }
        let away = simd_length(mid - eye), blends = paint.blends; if n.castsShadow && !(blends && !paint.hidden) { for (i, s) in suns.enumerated() { let d = mid - s.mid; if abs(simd_dot(d, s.x)) < s.r + r && abs(simd_dot(d, s.y)) < s.r + r && (i == 0 || r > 0.05 * Float(i * i)) && !(i > 0 && inside(d, suns[i - 1], r)) { seen |= 2 << UInt8(i) } } }
        if shining, n.castsShadow, !(blends && !paint.hidden), r < 40 { if k != nil || n.calm < n.need || whole.body.moving { if r < 14 { cast(n, whole, paint, w, mid, r, &stirring, all: false, 0..<SCNView.glowers.count) } } else { if SCNView.houses < SCNView.glowers.count, r < 6 { cast(n, whole, paint, w, mid, r, &stirring, all: false, SCNView.houses..<SCNView.glowers.count) }; keep(n, whole.body.id, mid, r) } }
        if seen == 0 { return }; var g = whole; if let l = whole.levelsOfDetail { for q in l { if Double(away) >= Double(q.worldSpaceDistance), let h = q.geometry { g = h } } }; if g.body.points == 0 { return }
        if !g.body.sent { g.body.send() }; if paint.dirty { send(paint) }
        var skin: Int32 = -1; if let k { skin = pose(k) | n.dye << 20; w = .one }
        let a = SIMD3(w.columns.0.x, w.columns.0.y, w.columns.0.z), b = SIMD3(w.columns.1.x, w.columns.1.y, w.columns.1.z), c = SIMD3(w.columns.2.x, w.columns.2.y, w.columns.2.z), flip = simd_dot(simd_cross(a, b), c) < 0
        let pass: UInt64 = paint.hidden ? 0 : paint.overlay ? 2 : blends ? 1 : 0, key: UInt64 = pass << 62 | (pass == 0 ? UInt64(UInt32(bitPattern: paint.id) & 0xfffff) << 40 | UInt64(UInt32(bitPattern: g.body.id) & 0xffffff) << 8 | (flip ? 1 : 0) : UInt64(max(0, min(1000, n.renderingOrder + 200))) << 50 | UInt64(max(0, 100_000_000 - Int(away * 1000))) << 8)
        places.append(w); draws.append(Draw(key: key, mesh: g.body.id, mat: paint.id, at: Int32(places.count - 1), skin: skin, seen: seen, flip: flip, shade: shade, far: away, order: Int32(pass)))
    }
    /// Wholly covered by a sharper square already.
    @inline(__always) private func inside(_ d0: SIMD3<Float>, _ s: (m: simd_float4x4, mid: SIMD3<Float>, x: SIMD3<Float>, y: SIMD3<Float>, z: SIMD3<Float>, r: Float), _ r: Float) -> Bool { let e = s.r * 0.96 - r; return e > 0 && abs(simd_dot(d0, s.x)) < e && abs(simd_dot(d0, s.y)) < e }
    private func pose(_ k: SCNSkinner) -> Int32 {
        let id = ObjectIdentifier(k.bones[0]); if let at = skins[id] { return at }; let at = Int32(bones.count / 12); skins[id] = at
        for (b, o) in zip(k.bones, k.inverse) { let m = b.world, t = m * SIMD4(o, 1); bones.append(contentsOf: [m.columns.0.x, m.columns.1.x, m.columns.2.x, t.x, m.columns.0.y, m.columns.1.y, m.columns.2.y, t.y, m.columns.0.z, m.columns.1.z, m.columns.2.z, t.z]) }; return at
    }
    private func finish(_ s: SCNScene, _ sun: SCNNode?) {
        // hidden parts of the building are only ever in the shadow lists
        instances.removeAll(keepingCapacity: true); out.removeAll(keepingCapacity: true); var counts = [Int32](repeating: 0, count: 20), drawn = 0
        func put(_ d: Draw) { let m = places[Int(d.at)]; instances.append(contentsOf: [m.columns.0.x, m.columns.1.x, m.columns.2.x, m.columns.3.x, m.columns.0.y, m.columns.1.y, m.columns.2.y, m.columns.3.y, m.columns.0.z, m.columns.1.z, m.columns.2.z, m.columns.3.z, d.shade, Float(bitPattern: UInt32(bitPattern: d.skin)), d.far, Float(bitPattern: UInt32(bitPattern: d.mat))]) }
        func pass(_ k: Int, _ l: [Draw], shadow: Bool) {
            var i = 0; while i < l.count { let d = l[i], first = UInt32(instances.count / 16); var n: UInt32 = 0; while i < l.count, l[i].mesh == d.mesh, shadow || l[i].mat == d.mat, l[i].flip == d.flip { put(l[i]); n += 1; i += 1 }; out.append(contentsOf: [UInt32(d.mesh), UInt32(d.mat), first, n | (d.flip ? 1 << 31 : 0)]); counts[k] += 1; drawn += 1 }
        }
        draws.sort { $0.key < $1.key }
        for p in 0..<3 { pass(p, draws.filter { $0.seen & 1 == 1 && $0.order == Int32(p) }, shadow: false) }
        let cast = draws.filter { $0.seen > 1 }.sorted { ($0.mesh, $0.flip ? 1 : 0) < ($1.mesh, $1.flip ? 1 : 0) }; for i in 0..<3 { pass(3 + i, cast.filter { $0.seen & (2 << UInt8(i)) != 0 }, shadow: true) }
        if shining { still.sort { $0.key < $1.key }; stirring.sort { $0.key < $1.key }; pass(8, still, shadow: true); pass(9, stirring, shadow: true); counts[10] = Int32(redone.count); for (i, k) in redone.enumerated() { counts[12 + i] = k }; counts[11] = 1; extra[0] = SCNView.glowing.x; extra[1] = SCNView.glowing.y; extra[2] = SCNView.glowing.z } else { extra[0] = 0; extra[1] = 0; extra[2] = 0 }
        if !suns.isEmpty && !SCNView.panes.isEmpty { var l: [Draw] = []; for n in SCNView.panes { guard let g = n.geometry, let paint = g.materials.first else { continue }; if !g.body.sent { g.body.send() }; if paint.dirty { send(paint) }; places.append(n.simdWorldTransform); l.append(Draw(key: 0, mesh: g.body.id, mat: paint.id, at: Int32(places.count - 1), skin: -1, seen: 0, flip: false, shade: 1, far: 0, order: 0)) }; pass(7, l, shadow: false) }
        for m in s.motes { let t = m.age / m.life, k = m.of.propertyControllers?[.opacity]?.at(t) ?? 1, size = m.of.propertyControllers?[.size].map { $0.at(t) * m.size / max(0.001, Float(m.of.particleSize)) } ?? m.size, id = picture(m.of.particleImage as? UIImage); dots.append(contentsOf: [m.p.x, m.p.y, m.p.z, size, m.c.x, m.c.y, m.c.z, m.c.w * k, m.turn, Float(id), m.of.blendMode == .add ? 1 : 0, 0]) }
        var g: [Float] = []; func mat(_ m: simd_float4x4) { for c in [m.columns.0, m.columns.1, m.columns.2, m.columns.3] { g += [c.x, c.y, c.z, c.w] } }
        mat(toView); mat(toClip); mat(fromClip); let d = sun.map { $0.world.columns.2 } ?? SIMD4(0, 1, 0, 0), l = sun?.light, c = (l?.color as? UIColor)?.linear ?? SIMD4(0, 0, 0, 0), k = Float((l?.intensity ?? 0) / 1000), f = (s.fogColor as? UIColor)?.linear ?? SIMD4(0, 0, 0, 1)
        g += [eye.x, eye.y, eye.z, Float(clock.truncatingRemainder(dividingBy: 3600))]; g += [d.x, d.y, d.z, Float(l?.shadowRadius ?? 0)]; g += [c.x * k, c.y * k, c.z * k, Float(suns.count)]; g += [f.x, f.y, f.z, 1]; g += [Float(s.fogStartDistance), Float(s.fogEndDistance), near, far]; g += [half.x, half.y, ortho ? 1 : 0, Float(min(8, lamps.count))]
        for i in 0..<3 { mat(i < suns.count ? suns[i].m : .one) }; g += [suns.first?.r ?? 1, suns.count > 1 ? suns[1].r : 1, suns.count > 2 ? suns[2].r : 1, 0]
        for i in 0..<8 { let q = i < lamps.count ? lamps[i] : (SIMD4(), SIMD4()); g += [q.0.x, q.0.y, q.0.z, q.0.w, q.1.x, q.1.y, q.1.z, q.1.w] }; g += extra
        self.counts = (drawn, draws.count, 0); counts[6] = Int32(dots.count / 12)
        g.withUnsafeBufferPointer { a in instances.withUnsafeBufferPointer { b in bones.withUnsafeBufferPointer { q in out.withUnsafeBufferPointer { o in counts.withUnsafeBufferPointer { n in dots.withUnsafeBufferPointer { p in js_frame(a.baseAddress, Int32(a.count), b.baseAddress, Int32(b.count), q.baseAddress, Int32(q.count), o.baseAddress, Int32(o.count), n.baseAddress, Int32(n.count), p.baseAddress, Int32(p.count)) } } } } } }
    }

    // ---------------------------------------------------------------- surfaces
    private static var named: [String: Int32] = [:]
    private func picture(_ i: UIImage?) -> Int32 { i?.cgImage.map { picture($0, false) } ?? 0 }
    private func picture(_ i: CGImage, _ linear: Bool) -> Int32 { if i.canvas >= 0 { return i.canvas }; let n = i.name!, k = linear ? "~" + n : n; if let t = SCNView.named[k] { return t }; var s = n; let t = s.withUTF8 { b in b.withMemoryRebound(to: CChar.self) { js_tex_named($0.baseAddress, Int32($0.count), linear ? 1 : 0) } }; SCNView.named[k] = t; return t }
    private func send(_ m: SCNMaterial) {
        m.dirty = false; func pic(_ p: SCNMaterialProperty, _ linear: Bool = false) -> Int32 { p.picture.map { picture($0, linear) } ?? 0 }
        let tex = [pic(m.diffuse), pic(m.normal, true), pic(m.roughness, true), pic(m.emission), pic(m.metalness, true)], lit = m.lightingModel != .constant, d = m.diffuse.light, x = m.multiply.contents == nil ? SIMD4<Float>(1, 1, 1, 1) : m.multiply.light, e = m.sort.contains(.beam) ? SIMD4(m.shaft, 1) : m.emission.contents == nil ? SIMD4<Float>(0, 0, 0, 0) : m.emission.light
        var f: Int32 = lit ? 1 : 0; if m.isDoubleSided { f |= 2 }; if m.blends { f |= m.blendMode == .add ? 8 : m.blendMode == .multiply ? 12 : 4 }; if m.writesToDepthBuffer { f |= 16 }; if m.readsFromDepthBuffer { f |= 32 }; if m.hidden { f |= 64 }; if m.diffuse.wrapS == .repeat { f |= 128 }; if m.shaderModifiers != nil || m.sort.contains(.dressed) { f |= 256 }; if m.transparencyMode == .dualLayer { f |= 512 }
        let r = m.roughness.picture == nil ? (m.roughness.contents == nil ? 0.8 : m.roughness.light.x) : Float(m.roughness.intensity), w = m.finish, v: [Float] = [d.x * x.x, d.y * x.y, d.z * x.z, d.w * Float(m.transparency), r, m.metalness.contents == nil ? 0 : m.metalness.light.x, Float(m.normal.intensity), m.clock, e.x, e.y, e.z, 0, w[0], w[1], w[2], w[3], w[4], w[5], w[6], w[7]]
        v.withUnsafeBufferPointer { a in tex.withUnsafeBufferPointer { t in js_material_set(m.id, m.sort.rawValue | (m.name == "rain" ? 64 : m.name == "snow" ? 128 : 0), f, a.baseAddress, Int32(a.count), t.baseAddress, Int32(t.count)) } }
    }
}
@inline(__always) func simd_abs3(_ v: SIMD4<Float>) -> SIMD3<Float> { SIMD3(abs(v.x), abs(v.y), abs(v.z)) }
