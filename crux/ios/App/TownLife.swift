import SceneKit
import UIKit

/// Everything in the gym that isn't furniture or a visitor: rain and snow going past, sponsors' boards, a hole in the roof, and animals.
final class TownLife {
    private let root: SCNNode, goods: Things; private var boards: [Int: (key: String, node: SCNNode)] = [:], prints: [String: SCNMaterial] = [:]
    /// How cloudy it is, how wet and how white, easing from one kind of day to the next.
    private(set) var sky = SIMD3<Double>(0.8, 0, 0); private var settled = false, clock = 0.0
    private let rain: SCNNode, snow: SCNNode, toys: Toys

    init(_ root: SCNNode, _ goods: Things) {
        self.root = root; self.goods = goods; toys = Toys(root, goods); rain = TownLife.falling(false); snow = TownLife.falling(true); for n in [rain, snow] { n.isHidden = true; n.castsShadow = false; n.renderingOrder = 25; root.addChildNode(n) }
    }

    // ---------------------------------------------------------------- weather
    /// Thin squares scattered round the building, never inside it. The graphics chip moves them, so they cost next to nothing.
    private static func falling(_ snow: Bool) -> SCNNode {
        let b = Gym.bounds, out = 24.0, tall: Float = 15; var d = Dice(snow ? 31 : 17), p: [F3] = [], c: [SIMD4<Float>] = [], t: [Float] = [], i: [UInt32] = []
        for _ in 0..<(snow ? 2600 : 2400) {
            var x = 0.0, z = 0.0; repeat { x = d.range(b.x0 - out, b.x1 + out); z = d.range(b.z0 - out, b.z1 + out) } while x > b.x0 - 0.7 && x < b.x1 + 0.7 && z > b.z0 - 0.7 && z < b.z1 + 0.7
            let at = F3(Float(x), Float(d.range(0, Double(tall))), Float(-z)), odd = SIMD4<Float>(Float(d.roll()), Float(d.roll()), Float(d.roll()), 1), n = UInt32(p.count)
            for (u, v) in [(0, 0), (1, 0), (1, 1), (0, 1)] as [(Float, Float)] { p.append(at); c.append(odd); t += [u, v] }; i += [n, n + 1, n + 2, n, n + 2, n + 3]
        }
        let g = SCNGeometry(sources: [Models.source(p, .vertex), Models.source4(c, .color), Models.source2(t)], elements: [Models.element(i)]), m = SCNMaterial(); m.name = snow ? "snow" : "rain"; m.lightingModel = .constant; m.blendMode = .alpha; m.transparency = 0; m.transparencyMode = .aOne; m.writesToDepthBuffer = false; m.isDoubleSided = true
        m.diffuse.contents = Picture.draw(16, 32) { q in
            let clear = UIColor(white: 1, alpha: 0).cgColor, white = UIColor.white.cgColor
            if snow { let g = CGGradient(colorsSpace: nil, colors: [white, white, clear] as CFArray, locations: [0, 0.35, 1])!; q.scaleBy(x: 1, y: 2); q.drawRadialGradient(g, startCenter: CGPoint(x: 8, y: 8), startRadius: 0, endCenter: CGPoint(x: 8, y: 8), endRadius: 7.5, options: []) }
            else { let g = CGGradient(colorsSpace: nil, colors: [clear, white, clear] as CFArray, locations: [0, 0.5, 1])!; q.clip(to: CGRect(x: 4, y: 0, width: 8, height: 32)); q.drawLinearGradient(g, start: CGPoint(x: 8, y: 0), end: CGPoint(x: 8, y: 32), options: []) }
        }
        let start = "#pragma arguments\nfloat gymClock;\n#pragma body\nfloat3 gAt = _geometry.position.xyz, gRight = scn_frame.inverseViewTransform[0].xyz, gUp = scn_frame.inverseViewTransform[1].xyz, gEye = scn_frame.inverseViewTransform[3].xyz;\nfloat4 gOdd = _geometry.color; float2 gBit = _geometry.texcoords[0] - 0.5; float gTall = \(tall);\n"
        let rainy = "float gY = gAt.y - gymClock * (9.0 + 2.5 * gOdd.x); gY -= gTall * floor(gY / gTall); gAt.y = gY;\nfloat gWide = max(0.007, length(gEye - gAt) * 0.0008);\ngAt += gRight * gBit.x * gWide * 2.0 + normalize(float3(0.05, 1.0, 0.03)) * gBit.y * (0.4 + 0.3 * gOdd.y);\n"
        let snowy = "float gY = gAt.y - gymClock * (0.75 + 0.5 * gOdd.x); gY -= gTall * floor(gY / gTall); gAt.y = gY; gAt.x += 0.3 * sin(gymClock * (0.5 + 0.6 * gOdd.z) + gOdd.y * 6.28); gAt.z += 0.25 * cos(gymClock * (0.4 + 0.5 * gOdd.x) + gOdd.z * 6.28);\nfloat gWide = max(0.03 + 0.025 * gOdd.y, length(gEye - gAt) * 0.0022);\ngAt += (gRight * gBit.x + gUp * gBit.y) * gWide;\n"
        m.shaderModifiers = [.geometry: start + (snow ? snowy : rainy) + "_geometry.position = float4(gAt, 1.0); _geometry.color = float4(1.0);\n", .fragment: Look.film]; m.setValue(NSNumber(value: Float(0)), forKey: "gymClock"); g.materials = [m]; return SCNNode(geometry: g)
    }
    private func weather(_ w: Weather, _ dt: Double, _ gone: Double, _ hour: LightField.Hour) {
        let want = SIMD3<Double>(w.cloud, w.wet, w.white); if settled { sky += (want - sky) * min(1, dt * 0.8) } else { sky = want; settled = true }
        clock = (clock + min(gone, 0.1)).truncatingRemainder(dividingBy: 900); let calm = UIAccessibility.isReduceMotionEnabled, haze = hour.haze, k = Double(max(haze.x, max(haze.y, haze.z)))
        for (n, on, much) in [(rain, w.wet > 0.9, w == .storm ? 0.62 : 0.42), (snow, w == .snow, 0.95)] {
            let m = n.geometry!.firstMaterial!, to = on && !calm ? much : 0, now = Double(m.transparency), next = now + (to - now) * min(1, dt * 1.5); m.transparency = CGFloat(min(0.999, next)); let gone = next < 0.01; if n.isHidden != gone { n.isHidden = gone }; if gone { continue }
            m.setValue(NSNumber(value: Float(clock)), forKey: "gymClock"); let v = clamp(0.1 + k * 0.95, 0.12, 0.95); m.multiply.contents = UIColor(light: v * 0.93, v * 0.97, v)
        }
    }

    // ---------------------------------------------------------------- sponsors
    private func poster(_ n: String) -> SCNMaterial {
        if let m = prints[n] { return m }; let m = SCNMaterial(); prints[n] = m; m.name = n; m.lightingModel = .physicallyBased; m.diffuse.contents = Picture.named(n); m.diffuse.mipFilter = .linear; m.diffuse.maxAnisotropy = 8; m.diffuse.wrapS = .clamp; m.diffuse.wrapT = .clamp; m.roughness.contents = NSNumber(value: 0.62); m.metalness.contents = NSNumber(value: 0); Look.dress(m, Finish(), tint: true); return m
    }
    private func banners(_ g: Gym) {
        let want = g.banners
        for w in g.walls { guard let b = want[w.id] else { continue }; let key = "\(w.type)/\(w.width)/\(w.x)/\(w.z)/\(w.rot)/\(b.id)"; if boards[w.id]?.key == key { continue }; boards[w.id]?.node.removeFromParentNode()
            let made = Banner.build(w, b.id, room: Content.shared.arch.height), n = SCNNode(); if let q = goods.kit.made(made.frame, "f_oak") { n.addChildNode(SCNNode(geometry: q)) }
            for f in made.faces { let s = f.shape, q = SCNGeometry(sources: [Models.source(s.p, .vertex), Models.source(s.n, .normal), Models.source(s.c, .color), Models.source2(s.t)], elements: [Models.element(s.i)]); q.materials = [poster(f.picture)]; let p = SCNNode(geometry: q); p.castsShadow = false; n.addChildNode(p) }
            World.stand(n, Placement(x: Double(w.x), z: Double(w.z), rot: w.rot, w: Double(w.width), d: w.frame.depth)); root.addChildNode(n); boards[w.id] = (key, n) }
        for (id, b) in boards where want[id] == nil || !g.walls.contains(where: { $0.id == id }) { b.node.removeFromParentNode(); boards[id] = nil }
    }
    /// Out of the way while its wall is being moved.
    func lift(_ id: Int?) { for (k, b) in boards { let off = k == id; if b.node.isHidden != off { b.node.isHidden = off } } }

    // ---------------------------------------------------------------- the roof
    private var leak: (key: String, node: SCNNode, drip: SCNNode)?
    private func piece(_ name: String, shadow: Bool = true) -> SCNNode { let n = SCNNode(); for (from, i) in goods.parts(name) { let c = SCNNode(geometry: from.shape(i)); c.castsShadow = shadow && from.pack.head.meshes[i].mat != "x_water"; n.addChildNode(c) }; return n }
    private func hole(_ sim: Sim) {
        guard let l = sim.gym.life.leak else { if let q = leak { q.node.removeFromParentNode(); leak = nil }; return }; let key = "\(l.x)/\(l.z)/\(l.worse)/\(l.bucket)"
        if leak?.key != key {
            leak?.node.removeFromParentNode(); let n = SCNNode(), pool = piece("leak~puddle", shadow: false), k = Float(1.1 + 0.3 * Double(l.worse)) * (l.bucket ? 0.7 : 1); pool.scale = SCNVector3(k, 1, k); pool.renderingOrder = 4; for c in pool.childNodes { c.renderingOrder = 4 }; n.addChildNode(pool); if l.bucket { n.addChildNode(piece("leak~bucket")) }
            let ball = SCNSphere(radius: 0.022), m = SCNMaterial(); ball.segmentCount = 10; m.lightingModel = .constant; m.diffuse.contents = UIColor(hex: "#bfe0ee"); ball.materials = [m]; let drip = SCNNode(geometry: ball); drip.castsShadow = false; n.addChildNode(drip); n.position = SCNVector3(Float(l.x), Float(sim.nav.floor(l.x, l.z)), Float(-l.z)); root.addChildNode(n); leak = (key, n, drip)
        }
        // each drop hangs for a moment, then goes
        let every = sim.gym.life.now.wet > 0.5 ? 0.8 : 2.6, t = (sim.time / every).truncatingRemainder(dividingBy: 1) * every, top = Content.shared.arch.height - 0.25, low = l.bucket ? 0.1 : 0.01, y = top - 4.9 * t * t; leak!.drip.isHidden = y < low; leak!.drip.position.y = Float(y); leak!.drip.scale = SCNVector3(1, Float(1 + t * 1.6), 1)
    }

    // ---------------------------------------------------------------- animals
    private var cat: SCNNode?, lamb: (walk: LambWalk, node: SCNNode, body: SCNNode, head: SCNNode, ears: [SCNNode], legs: [(SCNNode, SCNNode)], tail: SCNNode)?, bird: (walk: PenguinWalk, wall: String, node: SCNNode, body: SCNNode, wings: [SCNNode], feet: [SCNNode])?
    /// Animals are modelled facing the customer, which is the other way about on the phone.
    private func hang(_ n: SCNNode, _ on: SCNNode, _ at: V3) { n.position = SCNVector3(Float(-at.x), Float(at.y), Float(-at.z)); on.addChildNode(n) }
    private func nap(_ sim: Sim) {
        guard let c = sim.gym.life.cat else { cat?.removeFromParentNode(); cat = nil; return }; let n = cat ?? { let n = piece("gym_cat~cat"); root.addChildNode(n); cat = n; return n }()
        n.position = SCNVector3(Float(c.x), Float(sim.nav.floor(c.x, c.z)), Float(-c.z)); n.scale = SCNVector3(1, Float(Oddments.breath(sim.time)), 1)
    }
    private func woolly(_ sim: Sim, _ dt: Double, _ at: (Int) -> V3?) {
        guard sim.gym.life.lamb != nil else { lamb?.node.removeFromParentNode(); lamb = nil; return }; let ash = sim.agents.first { $0.look == "puffer" && !$0.hidden }, foot = ash.map { a in V3(a.x, at(a.id)?.y ?? 0, a.z) }
        if lamb == nil {
            let from = foot ?? V3(Gym.door.inside.x, 0, Gym.door.inside.z), n = SCNNode(), body = SCNNode(), head = piece("lamb~head"), tail = piece("lamb~tail"), ears = [piece("lamb~ear0"), piece("lamb~ear1")]; body.addChildNode(piece("lamb~body")); hang(head, body, LambWalk.neck); hang(tail, body, LambWalk.tail)
            hang(ears[0], head, LambWalk.ear); hang(ears[1], head, V3(-LambWalk.ear.x, LambWalk.ear.y, LambWalk.ear.z)); let legs = LambWalk.hips.map { h -> (SCNNode, SCNNode) in let a = piece("lamb~thigh"), b = piece("lamb~shin"); hang(a, body, h); hang(b, a, V3(0, -LambWalk.knee, 0)); return (a, b) }
            n.addChildNode(body); root.addChildNode(n); lamb = (LambWalk(from.x + 0.6, from.z + 0.6), n, body, head, ears, legs, tail)
        }
        let l = lamb!; if dt > 0, l.walk.step(min(dt, 0.1), lead: foot, climbing: ash?.climb != nil, floor: { sim.nav.floor($0, $1) }) { sim.sounds.append(("baa", l.walk.look.at.x, l.walk.look.at.z)) }
        let q = l.walk.look; l.node.position = scene(q.at); l.node.eulerAngles = SCNVector3(0, Float(-q.yaw), 0); l.body.position.y = Float(q.drop); l.body.eulerAngles = SCNVector3(Float(q.tip), 0, 0); l.head.eulerAngles = SCNVector3(Float(-q.nod), Float(q.turn), Float(q.tilt)); l.tail.eulerAngles = SCNVector3(0, 0, Float(q.wag))
        for i in 0..<4 { l.legs[i].0.eulerAngles = SCNVector3(Float(-q.hips[i] - q.tip), 0, 0); l.legs[i].1.eulerAngles = SCNVector3(Float(-q.knees[i]), 0, 0) }; l.ears[0].eulerAngles = SCNVector3(0, 0, Float(-q.ears[0])); l.ears[1].eulerAngles = SCNVector3(0, 0, Float(q.ears[1]))
    }
    private func waddle(_ sim: Sim, _ dt: Double) {
        guard sim.gym.life.penguin != nil, let w = sim.gym.walls.first(where: { $0.def.room == true }) else { bird?.node.removeFromParentNode(); bird = nil; return }; let f = w.frame, key = "\(w.id)/\(w.x)/\(w.z)/\(w.rot)/\(w.width)"
        if bird?.wall != key {
            bird?.node.removeFromParentNode(); let n = SCNNode(), body = SCNNode(), wings = [piece("penguin~wing0"), piece("penguin~wing1")], feet = [piece("penguin~foot"), piece("penguin~foot")]; body.addChildNode(piece("penguin~body")); hang(wings[0], body, PenguinWalk.shoulder); hang(wings[1], body, V3(-PenguinWalk.shoulder.x, PenguinWalk.shoulder.y, 0))
            n.addChildNode(body); for q in feet { n.addChildNode(q) }; n.scale = SCNVector3(1.1, 1.1, 1.1); root.addChildNode(n); bird = (PenguinWalk(Double(w.width), f.depth), key, n, body, wings, feet)
        }
        // the room has a floor plan of its own
        let b = bird!, o = f.floor(0, 0), u = f.floor(1, 0), v = f.floor(0, 1), ux = u.x - o.x, uz = u.z - o.z, vx = v.x - o.x, vz = v.z - o.z; var near: [(x: Double, z: Double)] = []
        for a in sim.agents where !a.hidden { let dx = a.x - o.x, dz = a.z - o.z, x = dx * ux + dz * uz, z = dx * vx + dz * vz; if x > 0 && x < Double(w.width) && z > 0 && z < f.depth { near.append((x, z)) } }
        if dt > 0 { b.walk.step(min(dt, 0.1), near) }; let q = b.walk.look, s = sin(q.yaw), c = cos(q.yaw), at = f.floor(q.at.x, q.at.z), dx = s * ux + c * vx, dz = s * uz + c * vz
        b.node.position = scene(at.x, q.at.y, at.z); b.node.eulerAngles = SCNVector3(0, Float(-atan2(dx, dz)), 0); b.body.position.y = Float(q.rise); b.body.eulerAngles = SCNVector3(Float(-q.lie), 0, Float(q.rock)); b.wings[0].eulerAngles = SCNVector3(0, 0, Float(-q.wings[0])); b.wings[1].eulerAngles = SCNVector3(0, 0, Float(q.wings[1]))
        for i in 0..<2 { let p = q.feet[i]; b.feet[i].position = SCNVector3(Float(-p.x), Float(p.y), Float(-p.z)); b.feet[i].eulerAngles = SCNVector3(Float(-q.toes), 0, 0) }
    }

    // ---------------------------------------------------------------- confetti
    private let paper: SCNParticleSystem = {
        let p = SCNParticleSystem(); p.birthRate = 420; p.emissionDuration = 0.22; p.loops = false; p.particleLifeSpan = 3.2; p.particleLifeSpanVariation = 0.8; p.particleSize = 0.045; p.particleSizeVariation = 0.02; p.particleColor = UIColor(red: 1, green: 0.35, blue: 0.3, alpha: 1); p.particleColorVariation = SCNVector4(1, 0.1, 0.1, 0)
        p.particleVelocity = 4.2; p.particleVelocityVariation = 1.8; p.spreadingAngle = 38; p.emittingDirection = SCNVector3(0, 1, 0); p.acceleration = SCNVector3(0, -3.4, 0); p.dampingFactor = 1.1; p.particleAngularVelocity = 260; p.particleAngularVelocityVariation = 300; p.blendMode = .alpha; p.isLightingEnabled = false; p.emitterShape = SCNSphere(radius: 0.12)
        p.particleImage = Picture.draw(16, 16) { c in c.setFillColor(UIColor.white.cgColor); c.fill(CGRect(x: 3, y: 1, width: 10, height: 14)) }; let f = CAKeyframeAnimation(); f.values = [1, 1, 0]; f.keyTimes = [0, 0.8, 1]; p.propertyControllers = [.opacity: SCNParticlePropertyController(animation: f)]; return p
    }()

    /// `at`: where somebody's feet are. `gone`: how much time has passed in the game, which is none at all while it's paused.
    func update(_ sim: Sim, _ stage: SCNScene, dt: Double, gone: Double, hour: LightField.Hour, at: (Int) -> V3?) {
        weather(sim.gym.life.now, dt, gone, hour); banners(sim.gym); hole(sim); nap(sim); woolly(sim, gone, at); waddle(sim, gone); toys.update(sim, dt: dt, gone: gone)
        for (x, z) in sim.parties.prefix(3) { stage.addParticleSystem(paper, transform: SCNMatrix4MakeTranslation(Float(x), Float(sim.nav.floor(x, z) + 1.4), Float(-z))) }; sim.parties = []
    }

    // ---------------------------------------------------------------- fingers
    enum Found { case cat, leak, bird, gold }
    func find(_ p: CGPoint, _ v: SCNView, _ sim: Sim) -> Found? {
        func near(_ x: Double, _ y: Double, _ z: Double) -> Bool { let q = v.projectPoint(SCNVector3(Float(x), Float(y), Float(-z))); return q.z < 1 && hypot(Double(q.x) - Double(p.x), Double(q.y) - Double(p.y)) < 30 }
        if let b = toys.birdAt, sim.pigeon?.going == false, near(b.x, b.y, b.z) { return .bird }; if let q = toys.goldAt, near(q.x, q.y, q.z) { return .gold }
        if let c = sim.gym.life.cat, near(c.x, sim.nav.floor(c.x, c.z) + 0.12, c.z) { return .cat }; if let l = sim.gym.life.leak, near(l.x, 0.1, l.z) { return .leak }; return nil
    }
}
