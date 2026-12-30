import SceneKit

/// Everybody's bodies: loaded once, shared by everyone who looks the same.
final class Cast {
    let models: Models, moves: Moves, props: Models; private var belts: [Int: Belt] = [:], skins: [Int: Skin] = [:], coats: [Coat: Skin] = [:], inverse: [Int: [NSValue]] = [:], byTag: [String: [Int]] = [:], home: Cast?
    typealias Cut = (g: SCNGeometry, weights: SCNGeometrySource, which: SCNGeometrySource)
    typealias Points = (sources: [SCNGeometrySource], weights: SCNGeometrySource, which: SCNGeometrySource)
    /// A body in a shape for each pair of shoes, near and far. The far ones are small and are kept. The near ones have seven times as many points, so they're worked out when somebody comes close and let go of afterwards.
    final class Skin {
        private let work: () -> Points; private var whole: Points?; var plain: [Int: Cut] = [:], fine: [Int: Cut] = [:], seen = CACurrentMediaTime()
        init(_ w: @escaping () -> Points) { work = w }
        var points: Points { if let w = whole { return w }; let w = work(); whole = w; return w }
        func rest() { fine = [:]; whole = nil }
        /// Only worth keeping every point while there's a near shape using them.
        func slim() { if fine.isEmpty { whole = nil } }
    }
    /// `like`: another cast, whose movements and materials this one shares.
    init(_ name: String = "people", like: Cast? = nil) {
        models = Models(name); props = like?.props ?? Models("clips"); moves = like?.moves ?? Moves(props.pack); home = like; for (i, h) in models.pack.head.people!.enumerated() { byTag[h.tag, default: []].append(i) }
    }
    /// Which body goes with a name like "woman3" or "reception/1".
    func index(_ look: String) -> Int {
        if let s = look.firstIndex(of: "/") { let r = String(look[..<s]), n = Int(look[look.index(after: s)...]) ?? 0; if let l = byTag[r] { return l[n % l.count] }; let l = byTag[["cafe": "reception", "chef": "maintenance", "retail": "instructor"][r] ?? "reception"]!; return l[n % l.count] }
        if let l = byTag[look] { return l[0] }; let word = look.prefix { $0.isLetter }, n = Int(look.dropFirst(word.count)) ?? 0, l = byTag[String(word)] ?? byTag["man"] ?? [0]; return l[n % l.count]
    }
    func has(_ look: String) -> Bool { byTag[look] != nil }
    func human(_ i: Int) -> Pack.Human { models.pack.head.people![i] }
    /// How big a helmet has to be to go over somebody's hair, if any would.
    func lid(_ i: Int) -> Double? { if let l = lids[i] { return l > 0 ? l : nil }; let l = models.pack.lid(human(i)) ?? 0; lids[i] = l; return l > 0 ? l : nil }
    private var lids: [Int: Double] = [:]
    private func skin(_ i: Int) -> Skin {
        if let s = skins[i] { return s }; let s = Skin { [unowned self] in points(i) }; skins[i] = s; return s
    }
    private func points(_ i: Int) -> Points {
        let m = models.pack.head.meshes[human(i).mesh], p = models.pack
        let bw = p.numbers(m.bw!, m.n * 4, UInt8.self), bi = p.numbers(m.bi!, m.n * 4, UInt8.self); var w: [SIMD4<Float>] = []; w.reserveCapacity(m.n)
        for v in 0..<m.n { let q = SIMD4(Float(bw[4 * v]), Float(bw[4 * v + 1]), Float(bw[4 * v + 2]), Float(bw[4 * v + 3])); w.append(q / max(1, q.sum())) }
        let wide = bi.map(UInt16.init), which = wide.withUnsafeBufferPointer { SCNGeometrySource(data: Data(buffer: $0), semantic: .boneIndices, vectorCount: m.n, usesFloatComponents: false, componentsPerVector: 4, bytesPerComponent: 2, dataOffset: 0, dataStride: 8) }
        return (models.sources(m), Models.source4(w, .boneWeights), which)
    }
    /// The same body in clothes of another colour. Dyeing takes a moment, so it's done to one side.
    struct Coat: Hashable { var who: Int, colours: Costume }
    func coat(_ i: Int, _ c: Costume, then: @escaping (Skin) -> Void) {
        let k = Coat(who: i, colours: c.dyed); if let s = coats[k] { then(s); return }; let was = skin(i), p = models.pack, h = human(i)
        tailor.async { let q = p.dyed(h, c); DispatchQueue.main.async { [self] in if let s = coats[k] { then(s); return }; let s = Skin { let a = was.points; was.slim(); return (a.sources.filter { $0.semantic != .color } + [Models.source4(q, .color)], a.weights, a.which) }; coats[k] = s; then(s) } }
    }
    func undress() { coats = [:] }
    /// Let go of bodies nobody here is using. They're made again if they're wanted.
    func lighten() { skins.values.forEach { $0.rest() }; coats.values.forEach { $0.rest() } }
    func empty() { skins = [:]; coats = [:]; belts = [:] }
    private func shape(_ i: Int, _ s: Skin, climbing: Bool, full: Bool) -> Cut {
        let key = climbing ? 1 : 0; if let q = full ? s.fine[key] : s.plain[key] { return q }; let m = models.pack.head.meshes[human(i).mesh], a = s.points, n = a.sources.count
        func cut(_ second: Bool) -> Cut {
            let q = Models.thin(a.sources + [a.weights, a.which], models.pack.triangles(m, second: second, full: full))
            let g = SCNGeometry(sources: Array(q.sources[0..<n]), elements: [Models.element(q.triangles)]); g.materials = [(home?.models ?? models).paint(m.mat)]; return (g, q.sources[n], q.sources[n + 1])
        }
        // both pairs of shoes at once for the small ones, so that all those points are only read the once
        if full { s.fine[key] = cut(climbing) } else { s.plain[0] = cut(false); s.plain[1] = cut(true); s.slim() }; return (full ? s.fine[key] : s.plain[key])!
    }
    /// Every couple of seconds: let go of near shapes nobody has needed for a while, and of clothes nobody is wearing.
    func tidy(_ most: Int) {
        let now = CACurrentMediaTime(), fine = (Array(skins.values) + Array(coats.values)).filter { !$0.fine.isEmpty }; var spare = fine.count - most
        for s in fine.sorted(by: { $0.seen < $1.seen }) where spare > 0 && now - s.seen > 4 { s.rest(); spare -= 1 }; if coats.count > 24 { coats = coats.filter { now - $0.value.seen < 30 } }
    }
    func mark(_ i: Int, _ coat: Skin?) { (coat ?? skin(i)).seen = CACurrentMediaTime() }
    /// A harness cut to fit one body. Working one out takes a moment, so that happens to one side the first time somebody needs it.
    final class Belt { var front = 0.185, cut: Harness?, made: Cut? }
    private let tailor = DispatchQueue(label: "harness", qos: .userInitiated)
    func belt(_ i: Int) -> Belt {
        if let b = belts[i] { return b }; let b = Belt(), p = models.pack, h = human(i); belts[i] = b
        tailor.async { let c = Harness(p, h, kit: i); DispatchQueue.main.async { b.front = c.front; b.cut = c } }; return b
    }
    func wear(_ c: Harness, _ i: Int, bones: [SCNNode], paint: SCNMaterial) -> SCNNode {
        let b = belt(i), n = SCNNode(), q = b.made ?? strap(c, paint); b.made = q; n.geometry = q.g
        let inv = Cast.spots(human(i)).map { NSValue(scnMatrix4: SCNMatrix4MakeTranslation(Float(-$0.x), Float(-$0.y), Float(-$0.z))) }
        let k = SCNSkinner(baseGeometry: q.g, bones: bones, boneInverseBindTransforms: inv, boneWeights: q.weights, boneIndices: q.which); k.skeleton = bones[0]; n.skinner = k; return n
    }
    private func strap(_ c: Harness, _ paint: SCNMaterial) -> Cut {
        let s = c.shape, which = c.bones.withUnsafeBufferPointer { SCNGeometrySource(data: Data(buffer: $0), semantic: .boneIndices, vectorCount: c.bones.count, usesFloatComponents: false, componentsPerVector: 4, bytesPerComponent: 2, dataOffset: 0, dataStride: 8) }
        let g = SCNGeometry(sources: [Models.source(s.p, .vertex), Models.source(s.n, .normal), Models.source(s.c, .color), Models.source2(s.t)], elements: [Models.element(s.i)]); g.materials = [paint]; return (g, Models.source4(c.weights, .boneWeights), which)
    }
    static func spots(_ h: Pack.Human) -> [V3] { h.joints.map { V3($0[0], $0[1], $0[2]) } + h.extra.map { V3($0.pos[0], $0.pos[1], $0.pos[2]) } }
    /// A node with a body in it, and the bones that move it.
    func dress(_ i: Int, bones: [SCNNode], climbing: Bool, full: Bool, coat: Skin? = nil) -> SCNNode {
        let s = coat ?? skin(i), n = SCNNode(), q = shape(i, s, climbing: climbing, full: full), g = q.g; n.geometry = g
        let inv = inverse[i] ?? Cast.spots(human(i)).map { NSValue(scnMatrix4: SCNMatrix4MakeTranslation(Float(-$0.x), Float(-$0.y), Float(-$0.z))) }; inverse[i] = inv
        let k = SCNSkinner(baseGeometry: g, bones: bones, boneInverseBindTransforms: inv, boneWeights: q.weights, boneIndices: q.which); k.skeleton = bones[0]; n.skinner = k; return n
    }
}

/// One person in the room.
final class Figure {
    let root = SCNNode(), cast: Cast, look: String, who: Int, human: Pack.Human, seed: Double, swim: Bool; private(set) var bones: [SCNNode] = []; private var bodies: [Int: SCNNode] = [:], worn = -1, held: [SCNNode] = [], heldClip = ""
    private var now = Pose(), old = Pose(), blend = 1.0, clip = "", frame = 0.0, climb: ClimbPose?, climbing: Climb?, belay: BelayPose?, belaying: Climb?, harness: SCNNode?, slide = V3(), yaw = 0.0, first = true, brow = V3(), blinkAt = 1.0, mouth = 0.0, wantY = 0.0
    private(set) var at = V3(), hip = V3(), chest = V3(), chalk = 0.0
    init(_ c: Cast, look: String, id: Int, swim: Bool = false) {
        cast = c; self.look = look; self.swim = swim; who = c.index(look); human = c.human(who); seed = Double(id % 97) + 0.31; let p = Cast.spots(human)
        for b in 0..<p.count { let n = SCNNode(); bones.append(n); let up = b == 0 ? -1 : b < 20 ? Body.parent[b] : human.extra[b - 20].parent; let q = up < 0 ? p[b] : p[b] - p[up]; n.position = vec(q); if up < 0 { root.addChildNode(n) } else { bones[up].addChildNode(n) } }
        brow = spot(bones[28].position); if bones.count > 31 { bones[31].scale = SCNVector3(0.001, 0.001, 0.001) }; blinkAt = 1 + seed.truncatingRemainder(dividingBy: 3); wear(false, full: false)
    }
    /// Street or climbing shoes, and all the detail or enough for far away.
    func wear(_ climbing: Bool, full: Bool) {
        let k = (climbing ? 1 : 0) + (full ? 2 : 0); if k == worn { return }; worn = k; rested = 0; if bodies[k] == nil { let n = cast.dress(who, bones: bones, climbing: climbing, full: full, coat: coat); tint(n); bodies[k] = n; root.addChildNode(n) }; for (i, n) in bodies { n.isHidden = i != k }
        if k > 1 { shed(5 - k) }
    }
    /// Each detailed body takes several megabytes of its own to move about, so nobody keeps one they aren't using.
    private func shed(_ i: Int) { guard let n = bodies.removeValue(forKey: i) else { return }; Figure.off(n) }
    private static func off(_ n: SCNNode) { n.removeFromParentNode(); n.skinner = nil; n.geometry = nil }
    /// Everybody in their own colours, so that nobody meets their double in the queue.
    var hue = 0 { didSet { bodies.values.forEach(tint) } }
    private func tint(_ n: SCNNode) {
        #if os(WASI)
        n.dye = outfit.plain ? Int32(hue) : 0
        #endif
    }
    private var rested = 0
    /// Gone home.
    func leave() { root.removeFromParentNode(); bodies.values.forEach(Figure.off); bodies = [:]; if let h = harness { Figure.off(h); harness = nil }; worn = -1; coat = nil }
    private var goods: Things?
    private var outfit = Costume(), coat: Cast.Skin?, worns: [SCNNode] = [], hat: SCNNode?
    /// Dressing up: something on their head, something on their lip, or everything they own in neon.
    func change(_ c: Costume, _ goods: Things) {
        self.goods = goods
        guard c != outfit else { return }; let same = c.dyed == outfit.dyed; outfit = c; worns.forEach { $0.removeFromParentNode() }; worns = []; hat = nil; let p = cast.models.pack
        func put(_ name: String, _ on: (at: V3, k: V3)) -> SCNNode { let n = SCNNode(); for (from, i) in goods.parts(name) { n.addChildNode(SCNNode(geometry: from.shape(i))) }; n.position = vec(on.at); n.scale = vec(on.k); bones[5].addChildNode(n); worns.append(n); return n }
        if let h = c.hat { hat = put(h, h.contains("band") ? p.band(human) : p.hat(human)) }; if let t = c.tash { _ = put(t, p.tash(human)) }; if same { return }
        if c.plain { coat = nil; again() } else { cast.coat(who, c) { [weak self] s in guard let self, self.outfit.dyed == c.dyed else { return }; self.coat = s; self.again() } }
    }
    private func again() { let k = max(0, worn); bodies.values.forEach(Figure.off); bodies = [:]; worn = -1; wear(k & 1 == 1, full: k & 2 == 2) }
    /// What a rope needs to know: where every joint is, and which hand is busy with it.
    /// Both palms, in the game's own space.
    func palms() -> [V3] { let q = Posed(human, now, at: at, yaw: yaw, front: 0); return [q.palm(-1), q.palm(1)] }
    func body() -> RopeWork.Body { RopeWork.Body(Posed(human, now, at: at, yaw: yaw, front: cast.belt(who).front), climbing: climbing.map { !$0.phase.grounded } ?? false, hand: climb?.ropeHand ?? 0, axes: climb.flatMap { $0.axes ? $0.swing : nil }, lid: climbing?.frame.def.ice == true ? cast.lid(who) : nil) }
    func buckle(_ on: Bool, _ paint: SCNMaterial) {
        if on, harness == nil, let c = cast.belt(who).cut { let n = cast.wear(c, who, bones: bones, paint: paint); root.addChildNode(n); harness = n }
        if let h = harness, h.isHidden == on { h.isHidden = !on }
    }
    /// Bring the body up to date with what this person is doing. `mate`: the hips of whoever they're holding the rope for.
    /// `fine`: near enough for every detail.
    func update(_ a: Agent, time: Double, dt: Double, far: Double, fine: Bool, mate: V3?) {
        let near = far < 26; wear(a.climbing, full: fine); if fine || rested % 60 == 1 { cast.mark(who, coat) }
        // kept for a few seconds after you look away, in case you look straight back
        if !fine { rested += 1; if rested == 240 { shed(2); shed(3) } }
        var to = Pose(), place: V3, face: Double; chalk = 0; if let h = hat { let off = a.climb?.frame.def.ice == true; if h.isHidden != off { h.isHidden = off } }
        let holding = a.climb == nil && a.speed < 0.05 ? a.belays : nil; if belaying != nil, holding !== belaying { belaying = nil; belay = nil; old = now; blend = 0; clip = "" }
        if let c = a.climb {
            if climbing !== c { climbing = c; climb = ClimbPose(Body(human), c, seed: Int(seed)); old = now; blend = 0; clip = "" }
            let r = climb!.pose(time, max(dt, 1e-4)); to = r.pose; place = r.root; face = r.yaw; chalk = climb!.chalking
        } else if let c = holding {
            if climbing != nil { climbing = nil; climb = nil; slideFrom = true; old = now; blend = 0 }
            if belaying !== c { belaying = c; belay = BelayPose(Body(human), seed: Int(seed)); old = now; blend = 0; clip = ""; hold("") }
            place = V3(a.x, a.y, a.z); face = a.yaw; to = belay!.pose(c, hip: mate ?? V3(c.frame.stand(c.route.middle, 0.4).x, 1, c.frame.stand(c.route.middle, 0.4).z), me: place, yaw: face, time, max(dt, 1e-4))
        } else if a.clip == "pizza0", a.speed < 0.05 {
            if clip != "pizza0" { clip = "pizza0"; climbing = nil; climb = nil; old = now; blend = 0; hold(""); chef = ChefPose(human, seed: seed) }
            let (p, d) = chef!.pose(time, max(dt, 1e-4)); to = p; place = V3(a.x, a.y, a.z); face = a.yaw; roll(d)
        } else {
            if climbing != nil { climbing = nil; climb = nil; old = now; blend = 0; first = false; slideFrom = true }
            let name = a.speed > 0.05 ? a.gait ?? (a.speed > 0.85 ? "walk" : "stroll") : a.clip == "walk" ? "idle0" : a.clip
            if name != clip { old = now; blend = 0; if name != "walk" && name != "stroll" || !(clip == "walk" || clip == "stroll") { frame = name == "walk" || name == "stroll" ? 0 : seed * 7 }; if cast.moves.clips[name]?.loop == false { frame = 0 }; clip = name; hold(name, a.variant) }
            if let c = cast.moves.clips[name] { frame += c.stride.map { a.speed * dt / ($0 * human.scale) * Double(c.frames) } ?? c.fps * dt }
            if let b = a.beat, let c = cast.moves.clips[name] { frame = b * c.fps }
            cast.moves.pose(name, at: frame, into: &to); to.pelvis = to.pelvis * human.scale; if name.hasPrefix("sit") || name == "shoes0" || name == "eat0" || name == "strength2" || name == "desk0" || name == "recover0" || name == "plunge0" || name == "drums0" { to.pelvis.y += a.seat - 0.45 * human.scale }
            to.grip = Figure.grips[String(name.prefix { !$0.isNumber })] ?? (0.32, 0.32); place = V3(a.x, a.y, a.z); face = a.yaw
        }
        if clip != "pizza0", chef != nil { chef = nil; roll(nil) }
        // turning and changing activity both take a moment
        yaw = first ? face : yaw + turnBetween(yaw, face) * (1 - exp(-(a.climb != nil ? 10 : 16) * dt))
        if slideFrom || (!first && (place - at).length > 0.5 && a.climb == nil) { slideFrom = false; let was = world(now.pelvis), next = place + turned(to.pelvis); slide = V3(was.x - next.x, 0, was.z - next.z); if slide.length > 2.5 { slide = V3() } }
        slide = slide * exp(-6 * dt); first = false; at = place + slide; blend = min(1, blend + dt / 0.28); if blend < 1 { to.ease(from: old, smoother(blend)) }; now = to
        root.position = scene(at); root.eulerAngles = SCNVector3(0, Float(-yaw), 0); hip = world(now.pelvis); chest = world(V3(now.pelvis.x, now.pelvis.y + 0.45 * human.scale, now.pelvis.z))
        for b in 1..<20 { let q = now.q[b]; bones[b].orientation = SCNQuaternion(Float(q.x), Float(q.y), Float(q.z), Float(q.w)) }; bones[1].position = vec(now.pelvis)
        if near { express(a, time, dt) }; if !held.isEmpty { carry() }
    }
    private var slideFrom = false
    private var chef: ChefPose?, dough: SCNNode?
    private static let floury: SCNMaterial = { let m = SCNMaterial(); m.lightingModel = .physicallyBased; m.diffuse.contents = UIColor(hex: "#ecdcb9"); m.roughness.contents = 0.85; m.metalness.contents = 0.0; return m }()
    /// The pizza chef's dough, wherever it is just now.
    private func roll(_ d: ChefPose.Dough?) {
        guard let d else { dough?.isHidden = true; return }; if dough == nil { let ball = SCNSphere(radius: 1); ball.segmentCount = 28; ball.materials = [Figure.floury]; let n = SCNNode(geometry: ball); root.addChildNode(n); dough = n }
        let n = dough!, thick = 0.00055 / (d.wide * d.wide) * 0.75; n.isHidden = false; n.position = scene(d.at); n.scale = SCNVector3(Float(d.wide), Float(min(0.05, thick)), Float(d.wide * 0.97)); n.simdOrientation = simd_quatf(from: SIMD3(0, 1, 0), to: simd_normalize(SIMD3(Float(d.up.x), Float(d.up.y), Float(-d.up.z)))) * simd_quatf(angle: Float(d.turn), axis: SIMD3(0, 1, 0))
    }
    /// Head first, on the way down. Everything above the waist is already out of sight, so it's tucked away.
    func swallowed(_ s: LizardShow.Spot) { let p = s.phone, k = Float(s.size); root.position = vec(p.at); root.orientation = SCNQuaternion(Float(p.turn.x), Float(p.turn.y), Float(p.turn.z), Float(p.turn.w)); root.scale = SCNVector3(k, k, k); bones[2].scale = SCNVector3(0.001, 0.001, 0.001) }
    private func turned(_ p: V3) -> V3 { let c = cos(yaw), s = sin(yaw), z = -p.z; return V3(p.x * c + z * s, p.y, -p.x * s + z * c) }
    private func world(_ p: V3) -> V3 { at + turned(p) }
    static let grips: [String: (Double, Double)] = ["walk": (0.42, 0.42), "stroll": (0.42, 0.42), "sit": (0.3, 0.3), "talk": (0.22, 0.22), "phone": (0.3, 0.62), "drink": (0.34, 0.66), "hang": (0.62, 0.62), "pullup": (0.95, 0.95), "strength": (0.9, 0.9), "slack": (0.1, 0.1), "tread": (0.6, 0.6), "ring": (0.3, 0.9), "clean": (0.95, 0.95), "instruct": (0.12, 0.12), "cheer": (0.5, 0.5), "setting": (0.4, 0.9), "inspect": (0.7, 0.55), "eat": (0.4, 0.6), "shoes": (0.6, 0.6), "wave": (0.3, 0.02), "dangle": (0.12, 0.12), "chant": (0.86, 0.86), "march": (0.86, 0.86), "floorsit": (0.86, 0.4), "spray": (0.8, 0.8), "suitidle": (0.8, 0.8), "suitwalk": (0.8, 0.8), "aim": (0.75, 0.75), "gunidle": (0.75, 0.75), "gunwalk": (0.75, 0.75), "run": (0.35, 0.35), "cower": (0.4, 0.4), "haul": (0.95, 0.95), "sing": (0.3, 0.95), "bow": (0.4, 0.4), "bowmic": (0.4, 0.95), "guitar": (0.62, 0.5), "bowaxe": (0.62, 0.5), "axeidle": (0.8, 0.8), "axewalk": (0.8, 0.8), "axewave": (0.8, 0.2), "bigsuit": (0.35, 0.35), "routine": (0.2, 0.2), "drums": (0.92, 0.92), "dance": (0.45, 0.45), "podium": (0.7, 0.7), "sign": (0.6, 0.75), "selfie": (0.3, 0.62), "film": (0.75, 0.75), "filmwalk": (0.75, 0.75), "boom": (0.95, 0.95), "boomwalk": (0.95, 0.95), "highfive": (0.05, 0.05)]

    /// Blinking, glancing, talking and fingers: only worth doing when you're close enough to see.
    private func express(_ a: Agent, _ time: Double, _ dt: Double) {
        func turn(_ b: Int, _ x: Double, _ y: Double, _ z: Double, _ ang: Double) { let s = sin(ang / 2), l = (x * x + y * y + z * z).squareRoot(); bones[b].orientation = SCNQuaternion(Float(-x / l * s), Float(-y / l * s), Float(z / l * s), Float(cos(ang / 2))) }
        for i in 0..<2 { let g = i == 0 ? now.grip.0 : now.grip.1, d = i == 0 ? 1.0 : -1.0; turn(20 + 2 * i, 0, 0, 1, d * (g * 1.35 - 0.04)); turn(21 + 2 * i, 0, 0, 1, d * (0.08 + g * 1.45)); turn(24 + i, 0.35, 0, 0.94, d * (g * 0.75 - 0.1)) }
        if time > blinkAt { blinkAt = time + 1.6 + (seed * 7.3 + time * 1.7).truncatingRemainder(dividingBy: 1) * 3.8 }; let since = blinkAt - time, open = since < 0.18 ? smooth(abs(since - 0.07) / 0.09) : 1
        turn(26, 1, 0, 0, (1 - open) * 1.02 + 0.02); let gx = sin(time * 0.37 + seed * 3) * sin(time * 0.83 + seed) * 0.3, gy = sin(time * 0.29 + seed * 5) * 0.09; for b in [29, 30] { bones[b].eulerAngles = SCNVector3(Float(-gy), Float(-gx), 0) }
        let singing = clip == "sing0" || clip == "guitar2" || clip == "bigsuit0", speaking = singing || clip.hasPrefix("talk") && Int(time / 2.4 + seed) % 2 == 0 || clip == "instruct0" || clip == "present0", glad = a.cheer > 0 || clip == "cheer0" || clip == "podium0" || clip.hasPrefix("dance"), m = singing ? max(0, sin((a.beat ?? 0) * 6.2832) * 0.45 + sin((a.beat ?? 0) * 2.3) * 0.35 + 0.35) : speaking ? max(0, sin(time * 13 + seed) * 0.5 + sin(time * 8.3) * 0.4 + 0.2) : glad ? 0.95 : 0; mouth = damp(mouth, m, 18, dt)
        let wide = mouth > 0.1, o = min(1, mouth); bones[27].scale = wide ? SCNVector3(0.001, 0.001, 0.001) : SCNVector3(1, Float(1 + o), 1); bones[31].scale = wide ? SCNVector3(Float(speaking ? 0.62 + o * 0.12 : 0.72 + o * 0.28), Float(0.16 + 0.84 * o), 1) : SCNVector3(0.001, 0.001, 0.001)
        bones[28].position = vec(brow + V3(0, glad ? 0.004 : speaking ? sin(time * 1.3) * 0.003 : 0, 0))
    }
    /// Phones, mugs, mops and drills, following the hand as they were animated.
    private func hold(_ name: String, _ which: Int = 0) {
        held.forEach { $0.removeFromParentNode() }; held = []; heldClip = name; guard let c = cast.moves.clips[name] else { return }
        for h in c.held { let n: SCNNode; if let l = goods?.parts("held~" + Pack.held(h.src, which)), !l.isEmpty { n = SCNNode(); for (from, i) in l { n.addChildNode(SCNNode(geometry: from.shape(i))) } } else if let i = cast.props.pack.head.props?[Pack.held(h.src, which)] ?? cast.props.pack.head.props?[h.src] { n = SCNNode(geometry: cast.props.shape(i)) } else { continue }; n.scale = SCNVector3(h.size[0], h.size[1], h.size[2]); root.addChildNode(n); held.append(n) }; carry()
    }
    private func carry() {
        guard let c = cast.moves.clips[heldClip] else { return }; let n = Double(c.frames), t = c.loop ? frame - (frame / n).rounded(.down) * n : min(frame, n - 1.001), i = max(0, min(c.frames - 1, Int(t))) * 7, j = (Int(t) + 1) % c.frames * 7, k = Float(t - t.rounded(.down)), s = Float(human.scale)
        for (h, node) in zip(c.held, held) { let a = h.track; guard j + 6 < a.count else { continue }; func l(_ o: Int) -> Float { a[i + o] + (a[j + o] - a[i + o]) * k }; node.position = SCNVector3(l(0) * s, l(1) * s, l(2) * s); let q0 = simd_quatf(ix: a[i + 3], iy: a[i + 4], iz: a[i + 5], r: a[i + 6]), q1 = simd_quatf(ix: a[j + 3], iy: a[j + 4], iz: a[j + 5], r: a[j + 6]); node.simdOrientation = simd_slerp(q0, q1, k); node.opacity = CGFloat(smooth(blend * 2 - 1)) }
    }
}
