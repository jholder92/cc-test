import SceneKit
import UIKit

/// What a finger landed on.
enum Pick: Equatable { case person(Int), object(Int), wall(Int) }

/// Something being put down or moved.
struct Plan: Equatable { var type: String, wall: Bool, width: Int, color: String, x: Int, z: Int, rot: Int, moving: Int?, trouble: String? = nil
    var size: (w: Double, d: Double) { if wall { let f = WallFrame(Content.wall(type), x: 0, z: 0, rot: rot, width: width); return Placement(x: 0, z: 0, rot: rot, w: Double(width), d: f.depth).size }; let o = Content.object(type); return Placement(x: 0, z: 0, rot: rot, w: Double(o.w), d: Double(o.d)).size }
    static func == (a: Plan, b: Plan) -> Bool { a.type == b.type && a.width == b.width && a.color == b.color && a.x == b.x && a.z == b.z && a.rot == b.rot && a.moving == b.moving && a.trouble == b.trouble } }

/// The gym as you see it.
final class World {
    let scene = SCNScene(), camera = SCNNode(), orbit = Orbit(), arch = Models("arch"), items = Models("props"), shapes = Models("walls"), cast = Cast(), holds: HoldMaker
    private var hides: [(SCNNode, Int)] = [], side = -1, walls: [Int: (key: String, node: SCNNode, holds: SCNNode, set: String)] = [:], things: [Int: (key: String, node: SCNNode)] = [:], people: [Int: Figure] = [:], dirt: [Int: SCNNode] = [:], plys: [String: SCNMaterial] = [:]
    private let sun = SCNNode(), lamps = SCNNode(), ghost = SCNNode(), ring = SCNNode(), frame = SCNNode(), shade = SCNMaterial(), dust: SCNMaterial; private var ghostKey = "", bubbles: [Int: (Want, SCNNode)] = [:], chalk: SCNParticleSystem, puffAt: [Int: Double] = [:], shadows: [Int: SCNNode] = [:], skyKey = -1
    var tick = 0

    init() {
        holds = HoldMaker(items); dust = World.smudge(); chalk = World.chalkPuff(); scene.background.contents = UIColor(light: 0.4, 0.55, 0.75)
        let still = SCNNode(); scene.rootNode.addChildNode(still); let skip: Set<String> = ["hull", "sunbeams", "wash"]
        for f in arch.pack.head.fixed! where !skip.contains(arch.pack.head.meshes[f.mesh].mat) { let n = SCNNode(geometry: arch.shape(f.mesh)); n.castsShadow = !["bulbs", "glass", "ground", "asphalt", "lawn", "kerb", "roadPaint", "floor_concrete", "floor_tile"].contains(arch.pack.head.meshes[f.mesh].mat); still.addChildNode(n); if f.mask & 0xffff != 0xffff { hides.append((n, f.mask)) } }
        for p in arch.pack.head.places! where !skip.contains(arch.pack.head.meshes[p.mesh].mat) {
            let n = SCNNode(geometry: arch.shape(p.mesh)), a = p.at
            // Babylon keeps its axes in rows and z the other way round
            n.simdTransform = simd_float4x4(columns: (SIMD4(a[0], a[1], -a[2], 0), SIMD4(a[4], a[5], -a[6], 0), SIMD4(-a[8], -a[9], a[10], 0), SIMD4(a[12], a[13], -a[14], 1))); still.addChildNode(n); if p.mask & 0xffff != 0xffff { hides.append((n, p.mask)) }
        }
        let l = SCNLight(); l.type = .directional; l.castsShadow = true; l.shadowMode = .forward; l.shadowMapSize = CGSize(width: 2048, height: 2048); l.shadowSampleCount = 8; l.shadowRadius = 2.5; l.shadowBias = 2; l.automaticallyAdjustsShadowProjection = false; l.orthographicScale = 17; l.zNear = 5; l.zFar = 90; l.shadowColor = UIColor(white: 0, alpha: 0.82); sun.light = l; scene.rootNode.addChildNode(sun)
        let m = SCNLight(); m.type = .ambient; m.intensity = 120; lamps.light = m; scene.rootNode.addChildNode(lamps)
        scene.lightingEnvironment.contents = World.surroundings(); scene.lightingEnvironment.intensity = 1.15
        let c = SCNCamera(); c.zNear = 0.4; c.zFar = 420; c.wantsHDR = true; c.wantsExposureAdaptation = false; c.exposureOffset = 0; c.screenSpaceAmbientOcclusionIntensity = 0.6; c.screenSpaceAmbientOcclusionRadius = 0.28; c.screenSpaceAmbientOcclusionBias = 0.02; c.screenSpaceAmbientOcclusionDepthThreshold = 0.2; c.screenSpaceAmbientOcclusionNormalThreshold = 0.3; c.projectionDirection = .vertical; camera.camera = c; scene.rootNode.addChildNode(camera)
        scene.rootNode.addChildNode(ghost); scene.rootNode.addChildNode(ring); scene.rootNode.addChildNode(frame); ring.isHidden = true; frame.isHidden = true
        shade.diffuse.contents = Picture.draw(64, 64) { c in let g = CGGradient(colorsSpace: nil, colors: [UIColor(white: 0, alpha: 0.42).cgColor, UIColor(white: 0, alpha: 0.2).cgColor, UIColor(white: 0, alpha: 0).cgColor] as CFArray, locations: [0, 0.45, 1])!; c.drawRadialGradient(g, startCenter: CGPoint(x: 32, y: 32), startRadius: 0, endCenter: CGPoint(x: 32, y: 32), endRadius: 32, options: []) }; shade.lightingModel = .constant; shade.writesToDepthBuffer = false; shade.blendMode = .alpha
        let t = SCNTorus(ringRadius: 0.42, pipeRadius: 0.022), q = SCNMaterial(); q.lightingModel = .constant; q.diffuse.contents = UIColor(hex: "#6fc0ff"); t.materials = [q]; ring.geometry = t; ring.castsShadow = false
        light(720)
    }

    // ---------------------------------------------------------------- light
    /// A soft room: pale sky above, warm floor below, brighter towards the sun.
    static func surroundings() -> CGImage { let w = 64, h = 32; var px = [UInt8](repeating: 255, count: w * h * 4)
        for y in 0..<h { for x in 0..<w { let up = cos((Double(y) + 0.5) / Double(h) * .pi), a = Double(x) / Double(w) * 2 * .pi, warm = max(0, cos(a - 0.6)) * (1 - abs(up)) * 0.25; let above: V3 = V3(0.60, 0.63, 0.68) * (0.75 + 0.35 * up), glow: V3 = V3(0.3, 0.24, 0.15) * warm, below = mix(V3(0.46, 0.44, 0.42), V3(0.30, 0.26, 0.22), -up), c = up > 0 ? above + glow : below; let u = UIColor(light: c.x, c.y, c.z); var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, z: CGFloat = 0; u.getRed(&r, green: &g, blue: &b, alpha: &z); let i = (y * w + x) * 4; px[i] = UInt8(r * 255); px[i + 1] = UInt8(g * 255); px[i + 2] = UInt8(b * 255) } }
        return CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!.makeImage()!
    }
    private func light(_ minute: Double) {
        let key = Int(minute / 4); if key == skyKey { return }; skyKey = key; let low: Double = smooth((minute - 990) / 120), gone: Double = 1 - smooth((minute - 1170) / 70), golden: Double = low * gone, night: Double = smooth((minute - 1140) / 90), l = sun.light!, d = arch.pack.head.sun!.dir
        let warm = mix(V3(1, 0.93, 0.82), V3(1, 0.72, 0.45), golden), beam = mix(warm, V3(0.45, 0.58, 1), night); l.color = UIColor(light: beam.x, beam.y, beam.z); let strong: Double = 1350 * (1 - 0.12 * golden) * (1 - 0.86 * night), lamp: V3 = mix(V3(1, 0.94, 0.86), V3(1, 0.8, 0.6), night); l.intensity = CGFloat(strong); lamps.light!.color = UIColor(light: lamp.x, lamp.y, lamp.z); lamps.light!.intensity = CGFloat(mix(90, 330, night)); scene.lightingEnvironment.intensity = CGFloat(mix(1.15, 0.5, night))
        let day = mix(V3(0.34, 0.52, 0.78), V3(0.86, 0.5, 0.3), golden), sky = mix(day, V3(0.012, 0.02, 0.05), night); scene.background.contents = UIColor(light: sky.x, sky.y, sky.z); scene.fogColor = scene.background.contents!; scene.fogStartDistance = 90; scene.fogEndDistance = 230
        let b = Gym.bounds, mid = V3((b.x0 + b.x1) / 2, 0, -(b.z0 + b.z1) / 2), dir = V3(d[0], d[1], d[2]).unit; sun.position = vec(mid - dir * 45); sun.look(at: vec(mid), up: SCNVector3(0, 1, 0), localFront: SCNVector3(0, 0, -1))
    }

    // ---------------------------------------------------------------- walls and furniture
    /// Stands something with its own floor plan in the room.
    static func stand(_ n: SCNNode, _ p: Placement) { let o = p.world(0, 0), a = p.world(1, 0); n.position = SCNVector3(Float(o.x), 0, Float(-o.z)); n.eulerAngles = SCNVector3(0, Float(atan2(a.z - o.z, a.x - o.x)), 0) }
    private func ply(_ c: String) -> SCNMaterial { if let p = plys[c] { return p }; let p = shapes.paint("panel").copy() as! SCNMaterial, l = UIColor(hex: c.isEmpty ? "#c8a57a" : c).light; let k = F3(0.97, 0.96, 0.95) * l * 1.25, top = max(1, k.max()); p.multiply.contents = UIColor(light: Double(k.x / top), Double(k.y / top), Double(k.z / top)); p.diffuse.intensity = CGFloat(top); plys[c] = p; return p }
    func wallNode(_ type: String, _ width: Int, _ color: String) -> SCNNode { let n = SCNNode(); for i in shapes.pack.head.walls!["\(type)_\(width)"] ?? [] { let m = shapes.pack.head.meshes[i], q = SCNNode(geometry: shapes.shape(i)); if m.mat == "panel" { q.geometry = shapes.shape(i).copy() as? SCNGeometry; q.geometry!.materials = [ply(color)] }; q.castsShadow = m.mat != "contact"; if m.mat == "contact" { q.renderingOrder = 2 }; n.addChildNode(q) }; return n }
    func thingNode(_ type: String) -> SCNNode {
        let n = SCNNode(), d = Content.object(type); for i in items.pack.head.items![type] ?? [] { let m = items.pack.head.meshes[i]; if type == "treadwall" && m.mat != "joinery" { continue }
            // a few shop goods were left behind at the corner of the room when the models were written out
            let g = items.shape(i) { $0.x > -0.6 && $0.z < 0.6 && $0.x < Float(d.w) + 0.6 }; let q = SCNNode(geometry: g); q.castsShadow = !["glow", "cabinet glass", "sign", "sizes"].contains(m.mat); n.addChildNode(q) }; return n
    }
    private func pop(_ n: SCNNode) { n.scale = SCNVector3(0.01, 0.01, 0.01); let a = SCNAction.customAction(duration: 0.45) { n, t in let k: Double = Double(t) / 0.45 - 1, cube: Double = 2.4 * k * k * k, square: Double = 1.4 * k * k, s: Float = max(0.01, Float(1 + cube + square)); n.scale = SCNVector3(s, s, s) }; n.runAction(a) }
    func sync(_ g: Gym, quiet: Bool) {
        var keep = Set<Int>()
        for w in g.walls { keep.insert(w.id); let key = "\(w.type)/\(w.width)/\(w.color)/\(w.x)/\(w.z)/\(w.rot)", set = w.routes.map { "\($0.id)" }.joined(separator: ",")
            if walls[w.id]?.key != key { let new = walls[w.id] == nil, was = walls[w.id]; was?.node.removeFromParentNode(); let n = wallNode(w.type, w.width, w.color), h = was?.holds ?? SCNNode(); n.addChildNode(h); World.stand(n, Placement(x: Double(w.x), z: Double(w.z), rot: w.rot, w: Double(w.width), d: w.frame.depth)); scene.rootNode.addChildNode(n); walls[w.id] = (key, n, h, was?.set ?? "-"); if new && !quiet { pop(n) } }
            if walls[w.id]!.set != set { let h = walls[w.id]!.holds; h.geometry = holds.shape(w); walls[w.id]!.set = set; if !quiet { h.opacity = 0; h.runAction(.fadeIn(duration: 0.4)) } } }
        for (id, w) in walls where !keep.contains(id) { w.node.removeFromParentNode(); walls[id] = nil }
        keep = []
        for o in g.objects { keep.insert(o.id); let key = "\(o.x)/\(o.z)/\(o.rot)"
            if things[o.id]?.key != key { let new = things[o.id] == nil, n = things[o.id]?.node ?? thingNode(o.type); World.stand(n, o.place); if new { scene.rootNode.addChildNode(n); if !quiet { pop(n) } }; things[o.id] = (key, n) } }
        for (id, t) in things where !keep.contains(id) { t.node.removeFromParentNode(); things[id] = nil }
    }
    static func smudge() -> SCNMaterial { let m = SCNMaterial(); var d = Dice(5); m.lightingModel = .constant; m.diffuse.contents = Picture.draw(128, 128) { c in for _ in 0..<70 { let a = d.range(0, 6.28), r = 48 * d.roll() * d.roll() + 4, s = d.range(3, 15), v = d.range(0.55, 0.9); c.setFillColor(UIColor(white: v, alpha: 0.16).cgColor); c.fillEllipse(in: CGRect(x: 64 + cos(a) * r - s / 2, y: 64 + sin(a) * r * 0.8 - s / 2, width: s, height: s * 0.8)) } }; m.blendMode = .alpha; m.writesToDepthBuffer = false; return m }
    func syncDirt(_ g: Gym, _ nav: Nav) { var keep = Set<Int>(); for d in g.dirt { keep.insert(d.id); let n = dirt[d.id] ?? { let p = SCNPlane(width: 1.1, height: 1.1); p.materials = [dust]; let n = SCNNode(geometry: p); n.eulerAngles = SCNVector3(-Float.pi / 2, Float(d.id % 7), 0); n.castsShadow = false; n.renderingOrder = 3; n.position = SCNVector3(Float(d.x), Float((nav.floor(d.x, d.z)) + 0.014), Float(-d.z)); scene.rootNode.addChildNode(n); dirt[d.id] = n; return n }(); n.opacity = CGFloat(clamp(d.amount, 0.15, 1)) }; for (id, n) in dirt where !keep.contains(id) { n.removeFromParentNode(); dirt[id] = nil } }
    static func chalkPuff() -> SCNParticleSystem { let p = SCNParticleSystem(); p.birthRate = 160; p.emissionDuration = 0.09; p.loops = false; p.particleLifeSpan = 0.9; p.particleLifeSpanVariation = 0.4; p.particleSize = 0.05; p.particleSizeVariation = 0.04; p.particleColor = UIColor(white: 1, alpha: 0.5); p.particleVelocity = 0.35; p.particleVelocityVariation = 0.3; p.spreadingAngle = 80; p.acceleration = SCNVector3(0, -0.25, 0); p.blendMode = .alpha; p.isLightingEnabled = false; p.emitterShape = SCNSphere(radius: 0.05); p.particleImage = Picture.draw(32, 32) { c in let g = CGGradient(colorsSpace: nil, colors: [UIColor(white: 1, alpha: 0.7).cgColor, UIColor(white: 1, alpha: 0).cgColor] as CFArray, locations: [0, 1])!; c.drawRadialGradient(g, startCenter: CGPoint(x: 16, y: 16), startRadius: 0, endCenter: CGPoint(x: 16, y: 16), endRadius: 16, options: []) }; let f = CAKeyframeAnimation(); f.values = [0, 1, 0]; f.keyTimes = [0, 0.15, 1]; p.propertyControllers = [.opacity: SCNParticlePropertyController(animation: f)]; return p }

    // ---------------------------------------------------------------- every frame
    func update(_ sim: Sim, dt real: Double, gone dt: Double, size: CGSize) {
        tick += 1; orbit.update(real, size); camera.camera!.fieldOfView = CGFloat(orbit.fov * 180 / .pi); let aside = orbit.aside, eye = orbit.eye + aside, to = orbit.look + aside; camera.position = SCNVector3(Float(eye.x), Float(eye.y), Float(-eye.z)); camera.look(at: SCNVector3(Float(to.x), Float(to.y), Float(-to.z)), up: SCNVector3(0, 1, 0), localFront: SCNVector3(0, 0, -1))
        let k = Int((orbit.nowAlpha / (2 * .pi) * 16).rounded()), s = ((k % 16) + 16) % 16; if s != side { side = s; for (n, m) in hides { n.isHidden = m >> s & 1 == 0 } }
        if !sim.changed.isDisjoint(with: ["walls", "objects", "day"]) { sync(sim.gym, quiet: tick < 5) }; if sim.changed.contains("dirt") || tick < 5 { syncDirt(sim.gym, sim.nav) }; sim.changed.subtract(["walls", "objects", "dirt", "day"]); light(sim.gym.minute)
        var here = Set<Int>()
        for a in sim.agents { here.insert(a.id); let f = people[a.id] ?? { let f = Figure(cast, look: a.look, id: a.id); people[a.id] = f; scene.rootNode.addChildNode(f.root); let p = SCNPlane(width: 0.8, height: 0.8); p.materials = [shade]; let q = SCNNode(geometry: p); q.eulerAngles.x = -.pi / 2; q.castsShadow = false; q.renderingOrder = 4; f.root.addChildNode(q); shadows[a.id] = q; return f }()
            let far = (V3(a.x, 1, a.z) - eye).length; f.update(a, time: sim.time, dt: dt, far: far); if let q = shadows[a.id] { q.position = SCNVector3(0, 0.02, 0); q.isHidden = a.climb.map { ![.chalkup, .approach].contains($0.phase) } ?? false }
            if f.chalk > 0.6, sim.time > puffAt[a.id, default: 0] { puffAt[a.id] = sim.time + 0.55; scene.addParticleSystem(chalk, transform: SCNMatrix4MakeTranslation(Float(f.chest.x), Float(f.chest.y - 0.35), Float(-f.chest.z))) }
            bubble(a, f, eye) }
        for (id, f) in people where !here.contains(id) { f.root.removeFromParentNode(); people[id] = nil; shadows[id] = nil; bubbles[id]?.1.removeFromParentNode(); bubbles[id] = nil; puffAt[id] = nil }
    }
    private var faces: [Want: SCNMaterial] = [:]
    private func bubble(_ a: Agent, _ f: Figure, _ eye: V3) {
        guard let w = a.bubble else { if let b = bubbles[a.id] { b.1.removeFromParentNode(); bubbles[a.id] = nil }; return }
        if bubbles[a.id]?.0 != w { bubbles[a.id]?.1.removeFromParentNode(); let p = SCNPlane(width: 1, height: 1.16), m = faces[w] ?? World.badge(w.symbol); faces[w] = m; p.materials = [m]; let n = SCNNode(geometry: p); n.constraints = [SCNBillboardConstraint()]; n.castsShadow = false; n.renderingOrder = 50; scene.rootNode.addChildNode(n); bubbles[a.id] = (w, n) }
        let n = bubbles[a.id]!.1, d = (f.chest - eye).length, s = Float(clamp(d * 0.034, 0.3, 1.5)); n.scale = SCNVector3(s, s, s); n.position = SCNVector3(Float(f.chest.x), Float(f.chest.y + 0.62) + s * 0.62, Float(-f.chest.z))
    }
    static func badge(_ symbol: String) -> SCNMaterial {
        let m = SCNMaterial(); m.lightingModel = .constant; m.diffuse.contents = Picture.draw(192, 222) { c in c.setShadow(offset: CGSize(width: 0, height: 4), blur: 8, color: UIColor(white: 0, alpha: 0.35).cgColor); let p = UIBezierPath(ovalIn: CGRect(x: 14, y: 10, width: 164, height: 164)); p.append({ let t = UIBezierPath(); t.move(to: CGPoint(x: 70, y: 162)); t.addLine(to: CGPoint(x: 96, y: 206)); t.addLine(to: CGPoint(x: 122, y: 162)); t.close(); return t }()); UIColor.white.setFill(); p.fill(); c.setShadow(offset: .zero, blur: 0, color: nil)
            if let i = UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 74, weight: .bold))?.withTintColor(UIColor(hex: "#e2533f"), renderingMode: .alwaysOriginal) { let k = min(1, 108 / max(i.size.width, i.size.height)), w = i.size.width * k, h = i.size.height * k; i.draw(in: CGRect(x: 96 - w / 2, y: 92 - h / 2, width: w, height: h)) } }
        m.blendMode = .alpha; m.readsFromDepthBuffer = false; m.writesToDepthBuffer = false; m.isDoubleSided = true; return m
    }
    func place(of id: Int) -> V3? { people[id]?.chest }

    // ---------------------------------------------------------------- choosing and placing
    private func outline(_ x: Double, _ z: Double, _ w: Double, _ d: Double, _ c: UIColor) { frame.childNodes.forEach { $0.removeFromParentNode() }; let m = SCNMaterial(); m.lightingModel = .constant; m.diffuse.contents = c; let mx = x + w / 2, mz = z + d / 2, long = w + 0.1, bars: [(Double, Double, Double, Double)] = [(mx, z, long, 0.1), (mx, z + d, long, 0.1), (x, mz, 0.1, d), (x + w, mz, 0.1, d)]; for (cx, cz, sx, sz) in bars { let b = SCNBox(width: CGFloat(sx), height: 0.04, length: CGFloat(sz), chamferRadius: 0.015); b.materials = [m]; let n = SCNNode(geometry: b); n.castsShadow = false; n.position = SCNVector3(Float(cx), 0.03, Float(-cz)); frame.addChildNode(n) }; frame.isHidden = false }
    private var shown = ""
    func show(_ pick: Pick?, _ plan: Plan?, _ g: Gym) {
        let key: String; if let p = plan { key = "\(p)" } else if let k = pick { switch k { case let .object(i): key = "o\(i)\(things[i]?.key ?? "")"; case let .wall(i): key = "w\(i)\(walls[i]?.key ?? "")"; case let .person(i): key = "p\(i)" } } else { key = "" }
        if plan == nil, case let .person(i) = pick, let f = people[i] { ring.isHidden = false; let y = max(0.03, f.at.y + 0.03); ring.position = SCNVector3(Float(f.at.x), Float(y), Float(-f.at.z)) } else { ring.isHidden = true }
        if key == shown { return }; shown = key; frame.isHidden = true; for (_, w) in walls { w.node.isHidden = false }; for (_, t) in things { t.node.isHidden = false }
        if let p = plan { let gk = "\(p.type)/\(p.width)/\(p.color)"; if gk != ghostKey { ghostKey = gk; ghost.childNodes.forEach { $0.removeFromParentNode() }; let n = p.wall ? wallNode(p.type, p.width, p.color) : thingNode(p.type); n.enumerateChildNodes { q, _ in q.castsShadow = false }; n.name = "model"; ghost.addChildNode(n) }
            let s = p.size; World.stand(ghost, p.wall ? Placement(x: Double(p.x), z: Double(p.z), rot: p.rot, w: Double(p.width), d: WallFrame(Content.wall(p.type), x: 0, z: 0, rot: 0, width: p.width).depth) : Placement(x: Double(p.x), z: Double(p.z), rot: p.rot, w: Double(Content.object(p.type).w), d: Double(Content.object(p.type).d))); ghost.isHidden = false; ghost.opacity = p.trouble == nil ? 0.92 : 0.5; outline(Double(p.x), Double(p.z), s.w, s.d, UIColor(hex: p.trouble == nil ? "#46dd8a" : "#ff6f66")); if let m = p.moving { walls[m]?.node.isHidden = true; things[m]?.node.isHidden = true } }
        else { ghost.isHidden = true; ghostKey = ""; ghost.childNodes.forEach { $0.removeFromParentNode() }
            if case let .object(i) = pick, let o = g.objects.first(where: { $0.id == i }) { let s = o.place.size; outline(Double(o.x), Double(o.z), s.w, s.d, UIColor(hex: "#6fc0ff")) } else if case let .wall(i) = pick, let w = g.walls.first(where: { $0.id == i }) { let s = Placement(x: 0, z: 0, rot: w.rot, w: Double(w.width), d: w.frame.depth).size; outline(Double(w.x), Double(w.z), s.w, s.d, UIColor(hex: "#6fc0ff")) } }
    }
    /// What's under a finger: whoever is nearest it, or the first thing its line of sight meets.
    func pick(_ p: CGPoint, _ v: SCNView, _ sim: Sim) -> Pick? {
        var best: Int?, d = 34.0; for a in sim.agents { guard let f = people[a.id] else { continue }; let q = v.projectPoint(SCNVector3(Float(f.chest.x), Float(f.chest.y), Float(-f.chest.z))); if q.z > 1 { continue }; let ex = Double(q.x) - Double(p.x), ey = Double(q.y) - Double(p.y), e = hypot(ex, ey * 0.7); if e < d { d = e; best = a.id } }
        if let b = best { return .person(b) }; guard let (from, dir) = ray(p, v) else { return nil }; var t = max(0, (from.y - 5.6) / max(0.01, -dir.y))
        while t < 160 { let q = from + dir * t; t += 0.12; if q.y < 0 { break }
            for o in sim.gym.objects { let s = o.place.size, h = o.def.walkable == true ? 0.12 : 1.35; if q.y < h && q.x > Double(o.x) && q.x < Double(o.x) + s.w && q.z > Double(o.z) && q.z < Double(o.z) + s.d { return .object(o.id) } }
            for w in sim.gym.walls { let f = w.frame, s = Placement(x: 0, z: 0, rot: w.rot, w: Double(w.width), d: f.depth).size; guard q.x > f.x && q.x < f.x + s.w && q.z > f.z && q.z < f.z + s.d && q.y < f.shape.height + 0.2 else { continue }; let a = f.floor(0, 0), n = f.floor(0, 1), out = (q.x - a.x) * (n.x - a.x) + (q.z - a.z) * (n.z - a.z); let lean = f.shape.point(Double(w.width) / 2, min(f.shape.length, q.y / max(0.2, f.shape.height) * f.shape.length)).z; if out < f.base + lean + 0.15 || q.y < 0.36 { return .wall(w.id) } } }
        return nil
    }
    func ray(_ p: CGPoint, _ v: SCNView) -> (V3, V3)? { let a = v.unprojectPoint(SCNVector3(Float(p.x), Float(p.y), 0)), b = v.unprojectPoint(SCNVector3(Float(p.x), Float(p.y), 1)), f = V3(Double(a.x), Double(a.y), -Double(a.z)), t = V3(Double(b.x), Double(b.y), -Double(b.z)), d = (t - f).unit; return d.x.isNaN || abs(d.y) < 1e-4 ? nil : (f, d) }
    func ground(_ p: CGPoint, _ v: SCNView) -> (x: Double, z: Double)? { guard let (f, d) = ray(p, v), d.y < -0.01 else { return nil }; let t = -f.y / d.y; return (f.x + d.x * t, f.z + d.z * t) }
}

/// The camera: circles a point on the floor.
final class Orbit {
    var x = 16.0, z = 18.0, alpha = 2.32, beta = 1.02, radius = 34.0, fov = 0.5, follow: (() -> V3?)?, drift = 0.0
    /// How much of the screen a menu covers, from the right and from the bottom. What you're looking at moves over to stay in view.
    var cover = (0.0, 0.0); private var nowCover = (0.0, 0.0), nowAspect = 1.0
    var aside: V3 { let tall = 2 * nowRadius * tan(fov / 2), c = cos(nowAlpha), s = sin(nowAlpha), right = V3(-s, 0, c), up = V3(-c * cos(nowBeta), sin(nowBeta), -s * cos(nowBeta)); return right * (nowCover.0 / 2 * tall * nowAspect) - up * (nowCover.1 / 2 * tall) }
    private(set) var nowAlpha = 2.32, nowBeta = 1.02, nowRadius = 34.0, nowX = 16.0, nowZ = 18.0, nowY = 1.6; private var fling = (0.0, 0.0), aspect = 0.5, set = false
    var look: V3 { V3(nowX, nowY, nowZ) }
    var eye: V3 { look + V3(cos(nowAlpha) * sin(nowBeta), cos(nowBeta), sin(nowAlpha) * sin(nowBeta)) * nowRadius }
    /// Stand back far enough to see the whole building.
    func home(_ size: CGSize) { let b = Gym.bounds; alpha = 2.32; beta = size.width < size.height ? 0.98 : 1.1; x = (b.x0 + b.x1) / 2; z = (b.z0 + b.z1) / 2; let across = 27.0, t = tan(lens(size) / 2), a = Double(size.width / max(1, size.height)); radius = clamp(max(across / 2 / (t * a) * 0.94, across * 0.42 / t), 12, 70); follow = nil }
    private func lens(_ s: CGSize) -> Double { let a = Double(s.width / max(1, s.height)); return a >= 1 ? 0.5 : 2 * atan(tan(0.25) * min(1.75, pow(1 / a, 0.8))) }
    func pan(_ dx: Double, _ dy: Double, _ h: Double) { let k = 2 * tan(fov / 2) * radius / h, c = cos(alpha), s = sin(alpha), up = dy * k / max(0.35, cos(beta)); x += s * dx * k - c * up; z += -c * dx * k - s * up; hem(); follow = nil }
    func glide(_ dx: Double, _ dy: Double) { fling = (dx, dy) }
    private func hem() { let b = Gym.bounds; x = clamp(x, b.x0 - 8, b.x1 + 8); z = clamp(z, b.z0 - 8, b.z1 + 10) }
    func zoom(_ k: Double) { radius = clamp(radius / k, 3.2, 70) }
    func tilt(_ d: Double) { beta = clamp(beta + d, 0.2, 1.42) }
    func update(_ dt: Double, _ size: CGSize) {
        fov = lens(size); nowAspect = Double(size.width / max(1, size.height)); nowCover = (damp(nowCover.0, cover.0, 9, dt), damp(nowCover.1, cover.1, 9, dt)); if let f = follow { if let p = f() { x = p.x; z = p.z; nowY = damp(nowY, p.y, 5, dt) } else { follow = nil } } else { nowY = damp(nowY, 0.4 + clamp((radius - 8) / 12, 0, 1) * 1.6, 5, dt) }
        if abs(fling.0) + abs(fling.1) > 12 { pan(fling.0 * dt, fling.1 * dt, Double(max(1, size.height))); let e = exp(-4.2 * dt); fling = (fling.0 * e, fling.1 * e) }; alpha += drift * dt
        if !set { set = true; nowAlpha = alpha; nowBeta = beta; nowRadius = radius; nowX = x; nowZ = z }; let r = 13.0; nowAlpha = damp(nowAlpha, alpha, r, dt); nowBeta = damp(nowBeta, beta, r, dt); nowRadius = damp(nowRadius, radius, r, dt); nowX = damp(nowX, x, r, dt); nowZ = damp(nowZ, z, r, dt)
    }
    func jump() { set = false }
}
