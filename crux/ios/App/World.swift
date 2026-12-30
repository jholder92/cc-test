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
    let scene = SCNScene(), camera = SCNNode(), orbit: Orbit, address = World.address(Content.here, Content.risen, Content.shared.lot.owned.filter { $0 }.count - Content.site(Content.here).lot.owned.filter { $0 }.count), arch = Models(Content.here), shell: Models?, goods = Things(), shapes = Models("walls"), cast = Cast(), holds: HoldMaker
    private var street: Street!; private(set) var life: TownLife!, havoc: Havoc!, rampage: Rampage!, gig: Gig!
    private var hides: [(node: SCNNode, twin: SCNNode?, mask: Int)] = [], side = -1, walls: [Int: (key: String, node: SCNNode, holds: SCNNode, set: String)] = [:], things: [Int: (key: String, node: SCNNode)] = [:], people: [Int: Figure] = [:], dirt: [Int: SCNNode] = [:], plys: [String: SCNMaterial] = [:]
    private let sun = SCNNode(), ghost = SCNNode(), ring = SCNNode(), frame = SCNNode(), heavens = SCNNode(), dust: SCNMaterial; private var ghostKey = "", bubbles: [Int: (Want, SCNNode)] = [:], chalk: SCNParticleSystem, puffAt: [Int: Double] = [:], skyKey = -1
    /// A building as it stands: which one, how high, and how much has been built on.
    static func address(_ site: String, _ raised: Int, _ land: Int) -> String { "\(site)/\(raised)/\(land)" }
    private var inside: Inside!
    /// Drawn as pixel art: from one of four corners, and without perspective.
    var pixel = false
    var tick = 0
    /// What hangs on each roped wall, and the ropes waiting on its empty lanes. Everything that moves is made afresh as it goes.
    private var rigs: [Int: (key: String, node: SCNNode, lanes: [Int: SCNNode])] = [:], loose: [String: (item: String, node: SCNNode)] = [:], lines: [Cord.Kind: SCNNode] = [:]; private let ropeWork = RopeWork()
    private var over = false, full = 17.0
    /// Foam, airbags and water under the tallest walls.
    private var landings: [Int: (key: String, work: LandingWork, node: SCNNode, duck: SCNNode?, shown: Int, still: [SCNGeometrySource], order: SCNGeometryElement)] = [:]; private let drops = Models("drops"), light2D: SCNMaterial = { let m = SCNMaterial(); m.name = "arcade"; m.lightingModel = .constant; m.diffuse.contents = UIColor.white; m.blendMode = .alpha; m.transparency = 0.999; m.transparencyMode = .aOne; m.writesToDepthBuffer = false; m.isDoubleSided = true; Look.dress(m, Finish()); return m }(); private var arcades: [Int: (key: String, game: Arcade, node: SCNNode, shown: Int)] = [:]

    /// `orbit`: carry on looking from the same place.
    init(orbit o: Orbit = Orbit()) {
        #if DEBUG
        World.standing += 1
        #endif
        Look.measure(); orbit = o; shell = Content.shell(Content.here).map { Models($0) }; holds = HoldMaker(); let rise = Content.risen, room = Gym.bounds; full = max(17, hypot(room.x1 - room.x0, room.z1 - room.z0) / 2 + 2.5)
        func panesOf(_ m: Models) -> [LightField.Box] { var l: [LightField.Box] = []; for f in m.pack.head.fixed! where (f.tall ?? rise) == rise { let q = m.pack.head.meshes[f.mesh]; if q.mat == "glass" { l += m.pack.panes(q) } }; return l }
        dust = World.smudge(); chalk = World.chalkPuff(); scene.background.contents = UIColor.black; let pack = arch.pack, d = pack.head.sun!.dir; toFloor = V3(d[0], d[1], d[2]); panes = panesOf(arch) + (shell.map(panesOf) ?? [])
        let still = SCNNode(); scene.rootNode.addChildNode(still); let skip: Set<String> = ["hull", "sunbeams", "wash"]
        let flat: Set<String> = ["bulbs", "glass", "ground", "asphalt", "lawn", "kerb", "flags", "soil", "roadPaint", "floor_concrete", "floor_tile", "h_lamp", "h_print", "h_sticker", "h_stain", "h_screen"], more = Annex()
        #if os(WASI)
        SCNView.panes = []
        #endif
        for m in [arch, shell].compactMap({ $0 }) { for f in m.pack.head.fixed! where (f.tall ?? rise) == rise { let mat = m.pack.head.meshes[f.mesh].mat; if skip.contains(mat) { continue }
            let through = more.through(m.pack.head.meshes[f.mesh]), n = SCNNode(geometry: through.isEmpty ? m.shape(f.mesh) : m.cut(f.mesh, through)); n.castsShadow = !flat.contains(mat); still.addChildNode(n)
            #if os(WASI)
            if mat == "h_stain" { SCNView.panes.append(n) }
            #endif
            if f.mask & 0xffff != 0xffff { hides.append((n, World.twin(n), f.mask)) } } }
        for p in arch.pack.head.places! where !skip.contains(arch.pack.head.meshes[p.mesh].mat) && !more.clears(Double(p.at[12]), Double(p.at[14])) {
            let n = SCNNode(geometry: arch.shape(p.mesh)), a = p.at
            // Babylon keeps its axes in rows and z the other way round
            n.simdTransform = simd_float4x4(columns: (SIMD4(a[0], a[1], -a[2], 0), SIMD4(a[4], a[5], -a[6], 0), SIMD4(-a[8], -a[9], a[10], 0), SIMD4(a[12], a[13], -a[14], 1))); still.addChildNode(n); if p.mask & 0xffff != 0xffff { hides.append((n, World.twin(n), p.mask)) }
        }
        inside = Inside(scene.rootNode, floor: arch.paint("floor_concrete")); inside.extend(more, arch.paint("slabEdge")) { n, m in self.hides.append((n, World.twin(n), m)) }
        street = Street(arch.pack.head, more) { n, m in self.hides.append((n, nil, m)) }; scene.rootNode.addChildNode(street.root); life = TownLife(scene.rootNode, goods); havoc = Havoc(scene.rootNode, goods, holds); rampage = Rampage(scene.rootNode, goods); gig = Gig(scene.rootNode)
        let l = SCNLight(); l.type = .directional; l.castsShadow = true; l.shadowMode = .forward; l.shadowMapSize = CGSize(width: 4096, height: 4096); l.shadowSampleCount = 16; l.shadowRadius = 2.5; l.shadowBias = 1.5; l.automaticallyAdjustsShadowProjection = false; l.orthographicScale = 17; l.zNear = 5; l.zFar = 90; l.shadowColor = UIColor.black; sun.light = l; scene.rootNode.addChildNode(sun)
        let air = SCNSphere(radius: 380); air.segmentCount = 48; air.materials = [Look.sky()]; heavens.geometry = air; heavens.castsShadow = false; heavens.renderingOrder = -100; scene.rootNode.addChildNode(heavens); scene.fogStartDistance = 90; scene.fogEndDistance = 230
        let c = SCNCamera(); c.zNear = 0.4; c.zFar = 420; c.wantsHDR = false; c.projectionDirection = .vertical; camera.camera = c; scene.rootNode.addChildNode(camera)
        scene.rootNode.addChildNode(ghost); scene.rootNode.addChildNode(ring); scene.rootNode.addChildNode(frame); ring.isHidden = true; frame.isHidden = true
        for k in Cord.Kind.allCases { let n = SCNNode(); lines[k] = n; scene.rootNode.addChildNode(n) }
        roofOver()
        let t = SCNTorus(ringRadius: 0.42, pipeRadius: 0.022), q = SCNMaterial(); q.lightingModel = .constant; q.diffuse.contents = UIColor(hex: "#6fc0ff"); t.materials = [q]; ring.geometry = t; ring.castsShadow = false
    }

    /// Before the building changes: let any light still being worked out finish, and take no more notice of it.
    func retire() { over = true; orbit.follow = nil; bench.sync {} }
    /// Then let go of everything in it, so that there are never two whole buildings in memory at once.
    func empty() {
        scene.removeAllParticleSystems(); scene.rootNode.enumerateHierarchy { n, _ in n.removeAllActions(); n.removeAllParticleSystems() }; scene.rootNode.childNodes.forEach { $0.removeFromParentNode() }
        hides = []; walls = [:]; things = [:]; dirt = [:]; rigs = [:]; loose = [:]; lines = [:]; landings = [:]; arcades = [:]; curtains = [:]; boards = [:]; movers = [:]; bubbles = [:]; floors = [:]; halos = []; plys = [:]; beams = []; motes = nil; bathers = nil; stars = nil; street = nil; field = nil
        for f in people.values { f.leave() }; people = [:]; cast.empty(); for m in [arch, shapes, drops] + [shell].compactMap({ $0 }) { m.clear() }; goods.clear()
    }
    /// The phone is short of memory.
    func lighten() { cast.lighten(); bathers?.lighten(); stars?.lighten() }
    var crowd: Int { people.count }
    var nearby: Int { closeUp.count }
    #if DEBUG
    static var standing = 0
    /// Things left out, to see what each one costs.
    static var skip = Set<String>()
    deinit { World.standing -= 1 }
    #endif

    // ---------------------------------------------------------------- light
    private var field: LightField?, hour = LightField.hour(720), working = false, stale = false, mixing = false, halos: [SCNNode] = []
    private let bench = DispatchQueue(label: "light", qos: .utility), panes: [LightField.Box], toFloor: V3
    /// Work out how light bounces round the room again. It takes about a third of a second, so only the first time is waited for.
    private func relight(_ g: Gym) {
        if field == nil { shine(LightField(g, openings: panes, sun: toFloor), g); return }
        if working { stale = true; return }; working = true
        #if os(WASI)
        // a page does everything in one place, so this goes in tiny pieces between pictures
        bench.async { [self] in let f = LightField(g, openings: panes, sun: toFloor, after: field, later: true); func on() { if over { return }; if f.step() { bench.async(execute: on) } else { working = false; shine(f, g) } }; on() }; return
        #endif
        bench.async { [self] in let f = LightField(g, openings: panes, sun: toFloor); DispatchQueue.main.async { self.working = false; self.shine(f, g) } }
    }
    private func shine(_ f: LightField, _ g: Gym) {
        #if os(WASI)
        if over { return }; field = f; skyKey = -1; Look.lamps(f.lamps)
        #else
        if over { return }; field = f; skyKey = -1; while halos.count > f.lamps.count { halos.removeLast().removeFromParentNode() }
        while halos.count < f.lamps.count { let n = SCNNode(geometry: haloShape); n.constraints = [SCNBillboardConstraint()]; n.castsShadow = false; n.renderingOrder = 30; scene.rootNode.addChildNode(n); halos.append(n) }
        for (n, l) in zip(halos, f.lamps) { n.position = SCNVector3(Float(l.at.x), Float(l.at.y), Float(-l.at.z)) }
        #endif
    }
    /// A soft warm glow that fades to nothing at all, so the square it's drawn on can never show.
    private let haloPaint: SCNMaterial = { let m = SCNMaterial(); m.lightingModel = .constant; m.blendMode = .alpha; m.writesToDepthBuffer = false; m.diffuse.contents = Picture.draw(64, 64) { c in let warm = { (a: CGFloat) in UIColor(red: 1, green: 0.85, blue: 0.6, alpha: a).cgColor }; let g = CGGradient(colorsSpace: nil, colors: [warm(0.55), warm(0.2), warm(0.06), warm(0)] as CFArray, locations: [0, 0.18, 0.5, 1])!; c.drawRadialGradient(g, startCenter: CGPoint(x: 32, y: 32), startRadius: 0, endCenter: CGPoint(x: 32, y: 32), endRadius: 31, options: []) }; return m }()
    static let haze: Float = 0.16
    /// Sunbeams you can see in the air. Off: they cost a lot of drawing for how little they showed.
    static let shafts = false
    private lazy var haloShape: SCNPlane = { let p = SCNPlane(width: 1.05, height: 1.05); p.materials = [haloPaint]; return p }()
    /// Sunlight you can see in the air under every rooflight and window, with dust drifting in it, and the part of the roof that keeps the rest of the sun out.
    private var beams: [(paint: SCNMaterial, tint: F3)] = [], motes: SCNNode?, rays = SCNNode()
    private func roofOver() {
        let s = Lid.sheet(), g = SCNGeometry(sources: [Models.source(s.p, .vertex)], elements: [Models.element(s.i)]); g.materials = [World.unseen]; let lid = SCNNode(geometry: g); scene.rootNode.addChildNode(lid); scene.rootNode.addChildNode(rays)
        var specks: [F3] = [], dice = Dice(7)
        for b in World.shafts ? Beam.all(panes, sun: toFloor) : [] {
            func f(_ v: V3) -> F3 { F3(Float(v.x), Float(v.y), Float(-v.z)) }; let o = f(b.o), c = f(b.c); var u = f(b.a), v = f(b.b); let cx: Float = u.y * v.z - u.z * v.y, cy: Float = u.z * v.x - u.x * v.z, cz: Float = u.x * v.y - u.y * v.x, turn: Float = cx * c.x + cy * c.y + cz * c.z; if turn < 0 { swap(&u, &v) }
            let paint: SCNMaterial; if let p = beams.first(where: { $0.tint == b.tint }) { paint = p.paint } else { paint = Look.beams(b.tint); beams.append((paint, b.tint)) }
            let k = World.crate(); k.materials = [paint]; let n = SCNNode(geometry: k); n.simdTransform = simd_float4x4(columns: (F4(u, 0), F4(v, 0), F4(c, 0), F4(o, 1))); n.castsShadow = false; n.renderingOrder = 25; rays.addChildNode(n)
            for _ in 0..<26 { let i = Float(dice.roll()), j = Float(dice.roll()), l = Float(dice.roll()); var q: F3 = o + u * i; q += v * j; q += c * l; specks.append(q) }
        }
        if specks.isEmpty { return }; let e = SCNGeometryElement(indices: Array(0..<UInt32(specks.count)), primitiveType: .point); e.pointSize = 0.014; e.minimumPointScreenSpaceRadius = 0.6; e.maximumPointScreenSpaceRadius = 2.2
        let d = SCNGeometry(sources: [Models.source(specks, .vertex)], elements: [e]), m = SCNMaterial(); m.lightingModel = .constant; m.diffuse.contents = UIColor(red: 1, green: 0.92, blue: 0.78, alpha: 1); m.blendMode = .add; m.writesToDepthBuffer = false; d.materials = [m]
        let n = SCNNode(geometry: d); n.castsShadow = false; n.renderingOrder = 26; rays.addChildNode(n); motes = n
        if !UIAccessibility.isReduceMotionEnabled { let a = SCNAction.moveBy(x: 0.35, y: -0.3, z: 0.2, duration: 9), b = SCNAction.moveBy(x: -0.2, y: 0.12, z: 0.3, duration: 8), c = SCNAction.moveBy(x: -0.15, y: 0.18, z: -0.5, duration: 10); for q in [a, b, c] { q.timingMode = .easeInEaseOut }; n.runAction(.repeatForever(.sequence([a, b, c]))) }
    }
    /// A box from 0 to 1 each way, seen from outside.
    private static func crate() -> SCNGeometry {
        var p: [F3] = []; for k in 0..<8 { p.append(F3(Float(k & 1), Float(k >> 1 & 1), Float(k >> 2 & 1))) }
        let i: [UInt32] = [0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5]; return SCNGeometry(sources: [Models.source(p, .vertex)], elements: [Models.element(i)])
    }
    private static let unseen: SCNMaterial = { let m = SCNMaterial(); m.lightingModel = .constant; m.colorBufferWriteMask = []; m.writesToDepthBuffer = false; m.isDoubleSided = true; return m }()
    /// Mix the light for the time of day.
    private func light(_ minute: Double, _ air: Weather) {
        var key = Int(minute / 4) * 10 + (Weather.allCases.firstIndex(of: air) ?? 0)
        #if os(WASI)
        if Look.hushed { key += 1_000_000 }
        #endif
        if key == skyKey || mixing { return }; skyKey = key; hour = LightField.hour(minute, air)
        #if os(WASI)
        if Look.hushed { hour.mood.lamps *= 0.45 }
        #endif
        let h = hour, l = sun.light!
        l.color = UIColor(light: Double(h.beam.x), Double(h.beam.y), Double(h.beam.z)); l.intensity = CGFloat(1000 * LightField.sunny * h.strong); scene.fogColor = UIColor(light: Double(h.haze.x), Double(h.haze.y), Double(h.haze.z)); street.dark(max(h.night, h.golden * 0.35)); haloPaint.transparency = CGFloat(0.12 + 0.3 * max(h.night, h.golden * 0.6))
        let glare = Float(h.strong) * World.haze; rays.isHidden = glare < 0.01 || pixel; for b in beams { let c: F3 = h.beam * b.tint * glare; b.paint.setValue(NSValue(scnVector3: SCNVector3(c.x, c.y, c.z)), forKey: "gymShaft") }; motes?.opacity = CGFloat(min(0.75, h.strong))
        #if os(WASI)
        Look.lit(Look.hushed ? h.mood.lamps / 0.45 : h.mood.lamps)
        #endif
        guard let f = field else { return }; mixing = true
        let mix = { () -> [[Look.Half]] in var w = LightField.around.w, y = LightField.around.h, out = [f.sheet(h.mood), f.surroundings(h.mood)]; while w > 1 { out.append(LightField.softer(out.last!, w, y)); w = max(1, w / 2); y = max(1, y / 2) }; return out.map(Look.halves) }
        let show = { [self] (p: [[Look.Half]]) in if over { return }; mixing = false; Look.fill(Look.glow, p[0]); for (i, q) in p.dropFirst().enumerated() { Look.fill(Look.mirror, q, level: i) } }
        #if os(WASI)
        // a page does everything in one place, so this is shared out over a dozen pictures
        if tick >= 5 { let W = LightField.around.w, H = LightField.around.h; var out: [[F4]] = [], all: [F4] = []; bench.async { out.append(f.sheet(h.mood)) }
            for y in stride(from: 0, to: H, by: 12) { bench.async { all += f.surroundings(h.mood, y..<min(H, y + 12)) } }
            bench.async { out.append(all); all = []; var w = W, y = H; while w > 1 { out.append(LightField.softer(out.last!, w, y)); w = max(1, w / 2); y = max(1, y / 2) } }
            bench.async { let p = out.map(Look.halves); DispatchQueue.main.async { show(p) } }; return }
        #endif
        if tick < 5 { show(mix()) } else { bench.async { let p = mix(); DispatchQueue.main.async { show(p) } } }
    }
    /// Where people are, for the soft shadows under them, and the colours of the open air.
    private func tell(_ sim: Sim, _ eye: V3) {
        var rows = [F4](repeating: F4(), count: Look.crowd * 4), near = sim.agents.compactMap { a in a.hidden ? nil : people[a.id].map { (a, $0) } }, crowd = 0; if near.count > Look.crowd { near.sort { ($0.1.at - orbit.look).length < ($1.1.at - orbit.look).length }; near = Array(near.prefix(Look.crowd)) }
        for (i, (a, f)) in near.enumerated() { let low = a.climb == nil ? max(0.25, f.hip.y - 0.6) : f.hip.y; rows[i] = F4(Float(f.hip.x), Float(low), Float(f.hip.z), 0.2); rows[Look.crowd + i] = F4(Float(f.chest.x), Float(f.chest.y), Float(f.chest.z), 0) }
        let big = rampage.bulk; if !big.isEmpty { let from = min(near.count, Look.crowd - big.count); for (i, q) in big.enumerated() { rows[from + i] = F4(Float(q.a.x), Float(q.a.y), Float(q.a.z), Float(q.r)); rows[Look.crowd + from + i] = F4(Float(q.b.x), Float(q.b.y), Float(q.b.z), 0) }; crowd = from + big.count } else { crowd = near.count }
        let s = -toFloor.unit, o = Look.crowd * 2; rows[o].x = Float(crowd); for (i, c) in [hour.mood.up, hour.mood.down, hour.top, hour.haze, hour.glow].enumerated() { rows[o + 1 + i] = F4(c, 1) }; rows[o + 6] = F4(Float(s.x), Float(s.y), Float(s.z), Float(life.sky.x)); rows[o + 7] = F4(Float(life.sky.y), Float(life.sky.z), 0, 0); for (i, q) in Look.sizes.enumerated() { rows[Look.crowd * 3 + i] = q }; Look.fill(Look.table, rows, half: false)
    }
    /// The sun's shadows cover what you're looking at, so they get sharper as you come closer. They move in whole steps to keep their edges still.
    private func aim() {
        let near: Double = orbit.nowRadius * 0.75, size: Double = near < 7 ? 7 : near < 9 ? 9 : near < 12 ? 12 : near < 17 ? min(17, full) : full, b = Gym.bounds, d: V3 = V3(toFloor.x, toFloor.y, -toFloor.z).unit, z: V3 = d * -1, x: V3 = V3(z.z, 0, -z.x).unit
        let yx: Double = z.y * x.z - z.z * x.y, yy: Double = z.z * x.x - z.x * x.z, yz: Double = z.x * x.y - z.y * x.x, y = V3(yx, yy, yz)
        let all = V3((b.x0 + b.x1) / 2, 0, -(b.z0 + b.z1) / 2), at: V3 = size < full ? V3(orbit.look.x, 1, -orbit.look.z) : all, step: Double = size / 128, u: Double = (at.dot(x) / step).rounded() * step, v: Double = (at.dot(y) / step).rounded() * step
        var mid: V3 = x * u; mid += y * v; mid += z * at.dot(z); let from: V3 = mid - d * 45
        if sun.light!.orthographicScale != CGFloat(size) { sun.light!.orthographicScale = CGFloat(size) }; sun.position = vec(from); sun.look(at: vec(mid), up: SCNVector3(0, 1, 0), localFront: SCNVector3(0, 0, -1))
    }

    // ---------------------------------------------------------------- walls and furniture
    /// Parts of the building you're looking through still keep the sun out: this stands in for them, drawing nothing but a shadow.
    private static func twin(_ n: SCNNode) -> SCNNode? { guard n.castsShadow, let whole = n.geometry, let g = whole.copy() as? SCNGeometry else { return nil }; g.boundingBox = whole.boundingBox; let m = SCNMaterial(); m.lightingModel = .constant; m.colorBufferWriteMask = []; m.writesToDepthBuffer = false; m.isDoubleSided = true; g.materials = [m]; g.levelsOfDetail = g.levelsOfDetail?.compactMap { l in guard let h = l.geometry, let q = h.copy() as? SCNGeometry else { return nil }; q.boundingBox = h.boundingBox; q.materials = [m]; return SCNLevelOfDetail(geometry: q, worldSpaceDistance: l.worldSpaceDistance) }; let t = SCNNode(geometry: g); t.simdTransform = n.simdTransform; t.isHidden = true; n.parent?.addChildNode(t); return t }
    /// Stands something with its own floor plan in the room.
    static func stand(_ n: SCNNode, _ p: Placement) { let o = p.world(0, 0), a = p.world(1, 0); n.position = SCNVector3(Float(o.x), 0, Float(-o.z)); n.eulerAngles = SCNVector3(0, Float(atan2(a.z - o.z, a.x - o.x)), 0) }
    private func ply(_ c: String) -> SCNMaterial { if let p = plys[c] { return p }; let p = shapes.paint("panel").copy() as! SCNMaterial, l = UIColor(hex: c.isEmpty ? "#c8a57a" : c).light; let k = F3(0.97, 0.96, 0.95) * l * 1.25, top = max(1, k.max()); p.multiply.contents = UIColor(light: Double(k.x / top), Double(k.y / top), Double(k.z / top)); p.diffuse.intensity = CGFloat(top); Look.dress(p, Finish.all["panel"]!, tint: true); plys[c] = p; return p }
    private lazy var pad: SCNMaterial = { let m = SCNMaterial(); m.name = "pad"; m.lightingModel = .physicallyBased; m.diffuse.contents = UIColor.white; m.roughness.contents = NSNumber(value: 0.5); m.metalness.contents = NSNumber(value: 0); Look.dress(m, Finish(macro: 0.1, pad: true)); return m }()
    private var floors: [String: SCNGeometry] = [:], curtains: [Int: (key: String, nodes: [SCNNode], work: Curtain)] = [:]
    private func flooring(_ type: String, _ width: Int) -> SCNNode {
        let key = "\(type)/\(width)"; if let g = floors[key] { return SCNNode(geometry: g) }; let s = Flooring.under(type, width, seed: width * 5 + type.count); var from = [Models.source(s.p, .vertex), Models.source(s.n, .normal), Models.source(s.c, .color)]; for t in s.t { from.append(Models.source2(t)) }
        let g = Models.settled(from, Models.element(s.i)); g.materials = [pad]; floors[key] = g; return SCNNode(geometry: g)
    }
    /// An adjustable board comes in pieces, each hung from a node that can turn. What's bolted to the panel goes in the one called "swing".
    func wallNode(_ type: String, _ width: Int, _ color: String, lean: Double? = nil) -> SCNNode {
        var w = PlacedWall(id: 0, type: type, x: 0, z: 0, rot: 0, width: width, color: color, bought: 0); w.lean = lean; let n = SCNNode(); n.addChildNode(flooring(type, width))
        for (k, q) in Boards.pieces(w).enumerated() { if k == 0 { dress(n, q.name, color); continue }; let hinge = SCNNode(), inside = SCNNode(); hinge.name = "piece\(k)"; inside.name = k == 1 ? "swing" : nil; inside.position = SCNVector3(Float(q.slide.x), Float(q.slide.y), Float(q.slide.z)); hinge.addChildNode(inside); n.addChildNode(hinge); dress(inside, q.name, color) }
        World.tip(n, w); if let d = w.def.drop {
            for i in drops.pack.head.items!["drop_\(d.rawValue)_\(width)"] ?? [] { let m = drops.pack.head.meshes[i], q = SCNNode(geometry: drops.shape(i)); q.castsShadow = m.mat != "d_sticker" && m.mat != "d_print"; n.addChildNode(q) }
            let l = LandingWork(w.frame, d), top = SCNNode(geometry: surface(l.sheet, d)); top.name = "landing"; top.castsShadow = d != .pool; n.addChildNode(top); if let u = l.under { let q = SCNNode(geometry: surface(u, d)); q.castsShadow = false; n.addChildNode(q) }
            if let at = l.duckAt { let q = SCNNode(); q.name = "duck"; q.position = SCNVector3(at.x, at.y, at.z); for i in drops.pack.head.items!["duck"]! { q.addChildNode(SCNNode(geometry: drops.shape(i))) }; n.addChildNode(q) }
        }
        if w.def.style == "crack" { let key = "rock/\(type)/\(width)", g = floors[key] ?? { let g = rock(Rock.face(w.def, width)); g.levelsOfDetail = [SCNLevelOfDetail(geometry: rock(Rock.face(w.def, width, fine: false)), worldSpaceDistance: 24)]; floors[key] = g; return g }(); n.addChildNode(SCNNode(geometry: g)) }
        if w.def.ice {
            let key = "ice/\(width)", g = floors[key] ?? { let g = rock(Rock.frozen(w.def, width), "d_ice"); g.levelsOfDetail = [SCNLevelOfDetail(geometry: rock(Rock.frozen(w.def, width, fine: false), "d_ice"), worldSpaceDistance: 24)]; floors[key] = g; return g }(); n.addChildNode(SCNNode(geometry: g))
            for i in drops.pack.head.items!["freezer_\(width)"] ?? [] { let m = drops.pack.head.meshes[i].mat, q = SCNNode(geometry: drops.shape(i)); q.castsShadow = !["d_frost", "d_sticker", "d_print", "d_coldlight"].contains(m); if m == "d_frost" { q.renderingOrder = 12 }; n.addChildNode(q) }
            for k in 0..<Rock.strips { let at = Rock.strip(k, w.frame), q = SCNNode(); q.name = "strip"; q.position = SCNVector3(at.x, at.y, at.z); for i in drops.pack.head.items!["freezer_strip"] ?? [] { let p = SCNNode(geometry: drops.shape(i)); p.castsShadow = false; p.renderingOrder = 11; q.addChildNode(p) }; n.addChildNode(q) }
        }
        if w.def.game == true {
            let top = SCNNode(geometry: glow(Arcade(w).sheet())); top.name = "arcade"; top.castsShadow = false; top.renderingOrder = 20; n.addChildNode(top)
            let q = SCNNode(); q.position = SCNVector3(Float(width) / 2, Float(w.frame.shape.height), Float(-w.frame.base)); for i in drops.pack.head.items!["projector"] ?? [] { q.addChildNode(SCNNode(geometry: drops.shape(i))) }; n.addChildNode(q)
        }
        return n
    }
    private func rock(_ s: Shape, _ mat: String = "d_rock") -> SCNGeometry { let g = SCNGeometry(sources: [Models.source(s.p, .vertex), Models.source(s.n, .normal), Models.source(s.c, .color), Models.source2(s.t)], elements: [Models.element(s.i)]); g.materials = [drops.paint(mat)]; return g }
    /// The curtain in the freezer's doorway parts for whoever walks through.
    private func part(_ sim: Sim, _ dt: Double) {
        for w in sim.gym.walls where w.def.room == true { guard let n = walls[w.id] else { continue }
            if curtains[w.id]?.key != n.key { curtains[w.id] = (n.key, n.node.childNodes.filter { $0.name == "strip" }, Curtain(w.frame)) }; guard let c = curtains[w.id] else { continue }
            if c.work.step(min(dt, 0.1), sim.agents.map { V3($0.x, 0, $0.z) }) { for (q, a) in zip(c.nodes, c.work.angle) { q.eulerAngles = SCNVector3(Float(a), 0, 0) } }
        }
        for id in curtains.keys where walls[id] == nil { curtains[id] = nil }
    }
    private func glow(_ s: Arcade.Sheet) -> SCNGeometry { let g = SCNGeometry(sources: [Models.source(s.p, .vertex), Models.source4(s.c, .color)], elements: [Models.element(s.i)]); g.materials = [light2D]; return g }
    /// The projector wall plays on, and whoever's climbing it scores with whatever their hands come near.
    private func play(_ sim: Sim, _ dt: Double, _ eye: V3) {
        for w in sim.gym.walls where w.def.game == true { guard let n = walls[w.id] else { continue }; let key = n.key + n.set
            if arcades[w.id]?.key != key { if let top = n.node.childNode(withName: "arcade", recursively: false) { arcades[w.id] = (key, Arcade(w), top, -1) } }; guard let l = arcades[w.id] else { continue }
            var hands: [(u: Double, s: Double)] = []; for a in sim.agents { if let c = a.climb, c.wall == w.id, !c.phase.grounded, let p = people[a.id] { for q in p.palms() { let v = w.frame.inside(q); if v.z < 0.4 { hands.append((v.x, v.y)) } } } }
            l.game.step(min(dt, 0.1), hands); if l.game.version == l.shown || (V3(Double(w.x), 0, Double(w.z)) - eye).length > 45 && tick % 6 != 0 { continue }
            l.node.geometry = glow(l.game.sheet()); arcades[w.id]!.shown = l.game.version
        }
        for id in arcades.keys where walls[id] == nil { arcades[id] = nil }
    }
    private func surface(_ s: LandingWork.Sheet, _ d: Drop, still: [SCNGeometrySource]? = nil, order: SCNGeometryElement? = nil) -> SCNGeometry {
        var from = [Models.source(s.p, .vertex), Models.source(s.n, .normal)]; from += still ?? World.colours(s); if d == .pool { from.append(Models.source2(s.uv)) }
        let g = SCNGeometry(sources: from, elements: [order ?? Models.element(s.i)]); g.materials = [drops.paint(d == .pit ? "d_foam" : d == .bag ? "d_skin" : "d_water")]; return g
    }
    /// The parts of a landing that never change: its colours, and where its picture goes, except on water.
    private static func colours(_ s: LandingWork.Sheet) -> [SCNGeometrySource] { var l = [Models.source(s.c, .color)]; if s.uv.isEmpty { l.append(Models.source2([Float](repeating: 0, count: s.p.count * 2))) } else if s.uv.count == s.p.count * 2 { l.append(Models.source2(s.uv)) }; return l }
    /// Foam scatters, the airbag folds and springs, and the water never quite settles.
    private func land(_ sim: Sim, _ dt: Double, _ eye: V3) {
        for w in sim.gym.walls { guard let d = w.def.drop, let n = walls[w.id] else { continue }; let f = w.frame
            if landings[w.id]?.key != n.key { let work = LandingWork(f, d), all = World.colours(work.sheet); if let top = n.node.childNode(withName: "landing", recursively: false) { landings[w.id] = (n.key, work, top, n.node.childNode(withName: "duck", recursively: false), work.version, d == .pool ? [all[0]] : all, Models.element(work.sheet.i)) } }
            guard let l = landings[w.id] else { continue }; var who: [(id: Int, at: V3)] = []; for a in sim.agents { if let c = a.climb, c.drops, c.wall == w.id, let p = people[a.id] { who.append((a.id, f.inside(p.hip))) } }
            // nothing going on and nobody near enough to see ripples
            if who.isEmpty && (V3(Double(w.x), 0, Double(w.z)) - eye).length > 45 && tick % 4 != 0 { continue }
            l.work.step(min(dt, 0.1), who); if l.work.version == l.shown { continue }; l.node.geometry = surface(l.work.sheet, d, still: l.still, order: l.order); landings[w.id]!.shown = l.work.version
            if let q = l.duck, let at = l.work.duckAt, let k = l.work.duck { q.position = SCNVector3(at.x, at.y, at.z); q.eulerAngles = SCNVector3(Float(k.tip), Float(k.turn), Float(k.roll)) }
        }
        for id in landings.keys where walls[id] == nil { landings[id] = nil }
    }
    /// Lean an adjustable board, and push its rams out to meet it.
    private static func tip(_ n: SCNNode, _ w: PlacedWall) { for (k, q) in Boards.pieces(w).enumerated() where k > 0 { guard let h = n.childNode(withName: "piece\(k)", recursively: false) else { continue }; h.position = SCNVector3(Float(q.at.x), Float(q.at.y), Float(q.at.z)); h.eulerAngles = SCNVector3(Float(q.turn), 0, 0) } }
    private func dress(_ n: SCNNode, _ name: String, _ color: String) { for i in shapes.pack.head.walls![name] ?? [] { let m = shapes.pack.head.meshes[i]; if m.mat == "mat" || m.mat == "webbing" { continue }; let q = SCNNode(geometry: shapes.shape(i)); if m.mat == "panel" { let whole = shapes.shape(i); q.geometry = whole.copy() as? SCNGeometry; q.geometry!.boundingBox = whole.boundingBox; q.geometry!.materials = [ply(color)] }; q.castsShadow = m.mat != "contact"; if m.mat == "contact" { q.renderingOrder = 2 }; n.addChildNode(q) } }
    /// Boards: how far over each is drawn, and whose problem is lit up on it.
    private var boards: [Int: (lean: Double, lit: String, lights: SCNNode)] = [:]
    private lazy var bulbs: SCNMaterial = { let m = SCNMaterial(); m.name = "board light"; m.lightingModel = .constant; m.diffuse.contents = UIColor.white; return m }()
    private func train(_ g: Gym) {
        for w in g.walls where w.def.fixed && w.def.style == "board" {
            guard let q = walls[w.id] else { continue }; let was = boards[w.id], home = q.node.childNode(withName: "swing", recursively: true) ?? q.node, l = was?.lights ?? SCNNode(); if l.parent !== home { l.removeFromParentNode(); home.addChildNode(l) }
            if w.def.tilts != nil && was?.lean != w.angle { World.tip(q.node, w) }
            let r = w.routes.first, lit = r.map { "\($0.name) \($0.grade)" } ?? ""; if was?.lit != lit { l.castsShadow = false; if let r { let s = Boards.lights(w, r), g = SCNGeometry(sources: [Models.source(s.p, .vertex), Models.source(s.n, .normal), Models.source(s.c, .color)], elements: [Models.element(s.i)]); g.materials = [bulbs]; l.geometry = g } else { l.geometry = nil } }
            boards[w.id] = (w.angle, lit, l)
        }
        if boards.count > 0 { for id in boards.keys where walls[id] == nil { boards[id] = nil } }
    }
    /// People in swimming things, fetched once there's somewhere to wear them.
    private var bathers: Cast?, fetching = false, stars: Cast?, calling = false, movers: [Int: [(node: SCNNode, name: String, n: Int)]] = [:]
    /// Fish swim, the cat breathes, the mirrorball turns, and curtains are pulled across and back.
    private func stir(_ sim: Sim, _ dt: Double, _ eye: V3) {
        for (id, l) in movers { guard let first = l.first, let home = things[id]?.node else { movers[id] = nil; continue }; let near = (spot(home.position) - V3(eye.x, eye.y, -eye.z)).length < 34, kind = first.name; if !near && kind != "spa_change~curtain" { continue }
            for (node, name, n) in l { switch name {
                case "gym_cat~cat": node.scale = SCNVector3(1, Float(Oddments.breath(sim.time)), 1)
                case "mirrorball~ball": node.eulerAngles.y = Float((sim.time * 0.45).truncatingRemainder(dividingBy: 2 * .pi))
                case "spa_change~curtain": let to: Float = sim.drawn.contains("\(id)/\(n)") ? 1 : 0.17, k = Float(min(1, dt * 6)); if abs(node.scale.x - to) > 0.001 { node.scale.x += (to - node.scale.x) * k }
                default: let f = Oddments.fish(n, sim.time), w = Float(Content.object("reef").w); node.position = SCNVector3(w - Float(f.at.x), Float(f.at.y), -Float(f.at.z)); node.eulerAngles = SCNVector3(0, Float(f.yaw), 0) } } }
    }
    func thingNode(_ type: String, moving: ((SCNNode, String, Int) -> Void)? = nil) -> SCNNode {
        let n = SCNNode()
        for q in Oddments.parts(type) { let p = SCNNode(), w = Double(Content.object(type).w); for (from, i) in goods.parts(q.name) { let c = SCNNode(geometry: from.shape(i)); c.castsShadow = !q.name.hasPrefix("reef"); p.addChildNode(c) }; p.position = SCNVector3(Float(w - q.at.x), Float(q.at.y), Float(-q.at.z)); if q.name.hasSuffix("curtain") { p.scale.x = 0.17 }; n.addChildNode(p); moving?(p, q.name, q.n) }
        for (from, i) in goods.parts(type) { let m = from.pack.head.meshes[i]
            let q = SCNNode(geometry: from.shape(i)); q.castsShadow = !["f_glow", "f_glass", "f_sticker", "f_screen", "f_print", "contact", "x_print", "x_sticker", "x_screen", "x_rug", "x_clear", "x_water", "x_beer", "x_pink", "x_teal", "x_amber", "x_aqua"].contains(m.mat); n.addChildNode(q) }; return n
    }
    private func pop(_ n: SCNNode) { n.scale = SCNVector3(0.01, 0.01, 0.01); let a = SCNAction.customAction(duration: 0.45) { n, t in let k: Double = Double(t) / 0.45 - 1, cube: Double = 2.4 * k * k * k, square: Double = 1.4 * k * k, s: Float = max(0.01, Float(1 + cube + square)); n.scale = SCNVector3(s, s, s) }; n.runAction(a) }
    func sync(_ g: Gym, quiet: Bool) {
        var keep = Set<Int>()
        for w in g.walls { keep.insert(w.id); let key = "\(w.type)/\(w.width)/\(w.color)/\(w.x)/\(w.z)/\(w.rot)", ids = w.routes.map { "\($0.id)" }.joined(separator: ","), lost = w.routes.map { "\($0.broken?.count ?? 0)" }.joined(separator: ","), set = ids + "|" + lost + (w.bare == true ? "|bare" : "") + "|\(w.bites?.count ?? 0)"
            if walls[w.id]?.key != key { let new = walls[w.id] == nil, was = walls[w.id]; was?.node.removeFromParentNode(); let n = wallNode(w.type, w.width, w.color, lean: w.lean); let h = was?.holds ?? SCNNode(); (n.childNode(withName: "swing", recursively: true) ?? n).addChildNode(h); World.stand(n, Placement(x: Double(w.x), z: Double(w.z), rot: w.rot, w: Double(w.width), d: w.frame.depth)); scene.rootNode.addChildNode(n); walls[w.id] = (key, n, h, was?.set ?? "-"); if new && !quiet { pop(n) } }
            if walls[w.id]!.set != set { let h = walls[w.id]!.holds; h.geometry = holds.shape(w, today: g.day); h.childNodes.forEach { $0.removeFromParentNode() }; if let b = Rampage.bitten(w) { h.addChildNode(SCNNode(geometry: b)) }; let fresh = !walls[w.id]!.set.hasPrefix(ids + "|"); walls[w.id]!.set = set; if !quiet, fresh { h.opacity = 0; h.runAction(.fadeIn(duration: 0.4)) } } }
        for (id, w) in walls where !keep.contains(id) { w.node.removeFromParentNode(); walls[id] = nil; rigs[id]?.node.removeFromParentNode(); rigs[id] = nil }
        for w in g.walls where w.def.roped { rig(w, walls[w.id]!.key + walls[w.id]!.set) }
        keep = []
        for o in g.objects { keep.insert(o.id); let key = "\(o.x)/\(o.z)/\(o.rot)"
            if things[o.id]?.key != key { let new = things[o.id] == nil, n = things[o.id]?.node ?? thingNode(o.type) { self.movers[o.id, default: []].append(($0, $1, $2)) }; World.stand(n, o.place); if new { scene.rootNode.addChildNode(n); if !quiet { pop(n) } }; things[o.id] = (key, n) } }
        for (id, t) in things where !keep.contains(id) { t.node.removeFromParentNode(); things[id] = nil; movers[id] = nil }
        if bathers == nil, !fetching, g.objects.contains(where: { $0.type == "spa_change" }) { fetching = true; Models.fetch("swim") { [weak self] in guard let self else { return }; self.bathers = Cast("swim", like: self.cast) } }
    }
    /// Bolts, quickdraws, anchors, auto belays, and a rope or a gate on every line that's free.
    private func rig(_ w: PlacedWall, _ key: String) {
        if rigs[w.id]?.key == key { return }; rigs[w.id]?.node.removeFromParentNode()
        let kit = goods.kit, f = w.frame, half: Double = Double(w.width) / 2, m = f.point(half, f.shape.length / 2), mid = F3(Float(m.x), Float(m.y), Float(-m.z)), root = SCNNode(), eye = m + V3(0, 0, 18), auto = w.def.discipline == "autobelay"; var lanes: [Int: SCNNode] = [:]
        root.addChildNode(kit.rigging(Hung.fixed(w), mid: mid))
        for r in w.routes where lanes[r.lane] == nil {
            let l = Hung.idle(w, r), n = SCNNode(); lanes[r.lane] = n; root.addChildNode(n)
            for (_, g) in kit.ropes(l, eye: eye) { n.addChildNode(SCNNode(geometry: g)) }
            if auto, let first = l.first {
                let gate = Hung.gate(f, r.middle, (Rig.Gate.up, Rig.Gate.up), odd: r.lane & 1 == 1), krab = Hung("gear_krab", first.pts[0], right: f.turned(V3(1, 0, 0)), up: .up, out: f.turned(V3(0, 0, 1)))
                n.addChildNode(kit.rigging(gate + [krab], mid: mid))
            }
        }
        scene.rootNode.addChildNode(root); rigs[w.id] = (key, root, lanes)
    }
    /// Ropes in use, with everything that moves on them.
    private func ropes(_ sim: Sim, _ dt: Double, _ eye: V3) {
        if rigs.isEmpty && loose.isEmpty { return }
        ropeWork.update(sim.agents, { [self] a in people[a.id]?.body() }, dt: dt); let made = goods.kit.ropes(ropeWork.cords, eye: eye); for (k, n) in lines { n.geometry = made.first { $0.0 == k }?.1 }
        for (id, r) in rigs { for (lane, n) in r.lanes { let busy = ropeWork.busy.contains("\(id)/\(lane)"); if n.isHidden != busy { n.isHidden = busy } } }
        for (k, h) in ropeWork.gear {
            if loose[k]?.item != h.item { loose[k]?.node.removeFromParentNode(); let n = thingNode(h.item); scene.rootNode.addChildNode(n); loose[k] = (h.item, n) }
            loose[k]!.node.simdTransform = simd_float4x4(columns: (SIMD4(h.x.x, h.x.y, h.x.z, 0), SIMD4(h.y.x, h.y.y, h.y.z, 0), SIMD4(h.z.x, h.z.y, h.z.z, 0), SIMD4(h.at.x, h.at.y, h.at.z, 1)))
        }
        for (k, q) in loose where ropeWork.gear[k] == nil { q.node.removeFromParentNode(); loose[k] = nil }
    }
    static func smudge() -> SCNMaterial { let m = SCNMaterial(); var d = Dice(5); m.lightingModel = .constant; m.diffuse.contents = Picture.draw(128, 128) { c in for _ in 0..<70 { let a = d.range(0, 6.28), r = 48 * d.roll() * d.roll() + 4, s = d.range(3, 15), v = d.range(0.55, 0.9); c.setFillColor(UIColor(white: v, alpha: 0.16).cgColor); c.fillEllipse(in: CGRect(x: 64 + cos(a) * r - s / 2, y: 64 + sin(a) * r * 0.8 - s / 2, width: s, height: s * 0.8)) } }; m.blendMode = .alpha; m.writesToDepthBuffer = false; return m }
    func syncDirt(_ g: Gym, _ nav: Nav) { var keep = Set<Int>(); for d in g.dirt { keep.insert(d.id); let n = dirt[d.id] ?? { let p = SCNPlane(width: 1.1, height: 1.1); p.materials = [dust]; let n = SCNNode(geometry: p); n.eulerAngles = SCNVector3(-Float.pi / 2, Float(d.id % 7), 0); n.castsShadow = false; n.renderingOrder = 3; n.position = SCNVector3(Float(d.x), Float((nav.floor(d.x, d.z)) + 0.014), Float(-d.z)); scene.rootNode.addChildNode(n); dirt[d.id] = n; return n }(); n.opacity = CGFloat(clamp(d.amount, 0.15, 1)) }; for (id, n) in dirt where !keep.contains(id) { n.removeFromParentNode(); dirt[id] = nil } }
    static func chalkPuff() -> SCNParticleSystem { let p = SCNParticleSystem(); p.birthRate = 160; p.emissionDuration = 0.09; p.loops = false; p.particleLifeSpan = 0.9; p.particleLifeSpanVariation = 0.4; p.particleSize = 0.05; p.particleSizeVariation = 0.04; p.particleColor = UIColor(white: 1, alpha: 0.5); p.particleVelocity = 0.35; p.particleVelocityVariation = 0.3; p.spreadingAngle = 80; p.acceleration = SCNVector3(0, -0.25, 0); p.blendMode = .alpha; p.isLightingEnabled = false; p.emitterShape = SCNSphere(radius: 0.05); p.particleImage = Picture.draw(32, 32) { c in let g = CGGradient(colorsSpace: nil, colors: [UIColor(white: 1, alpha: 0.7).cgColor, UIColor(white: 1, alpha: 0).cgColor] as CFArray, locations: [0, 1])!; c.drawRadialGradient(g, startCenter: CGPoint(x: 16, y: 16), startRadius: 0, endCenter: CGPoint(x: 16, y: 16), endRadius: 16, options: []) }; let f = CAKeyframeAnimation(); f.values = [0, 1, 0]; f.keyTimes = [0, 0.15, 1]; p.propertyControllers = [.opacity: SCNParticlePropertyController(animation: f)]; return p }

    // ---------------------------------------------------------------- every frame
    func update(_ sim: Sim, dt real: Double, gone dt: Double, size: CGSize) {
        tick += 1; orbit.pixel = pixel; orbit.update(real, size); let lens = camera.camera!, aside = orbit.aside, eye = orbit.eye + aside; var to = orbit.look + aside, from = eye
        if pixel { let half = orbit.nowRadius * tan(orbit.fov / 2); to = orbit.whole(to, 2 * half / Double(max(1, size.height))); from = to + (orbit.eye - orbit.look).unit * PixelArt.away; if !lens.usesOrthographicProjection { lens.usesOrthographicProjection = true; lens.zNear = PixelArt.near; lens.zFar = PixelArt.far; scene.fogStartDistance = 5000; scene.fogEndDistance = 6000 }; lens.orthographicScale = half }
        else { if lens.usesOrthographicProjection { lens.usesOrthographicProjection = false; lens.zNear = 0.4; lens.zFar = 420; scene.fogStartDistance = 90; scene.fogEndDistance = 230 }; lens.fieldOfView = CGFloat(orbit.fov * 180 / .pi) }
        camera.position = SCNVector3(Float(from.x), Float(from.y), Float(-from.z)); camera.look(at: SCNVector3(Float(to.x), Float(to.y), Float(-to.z)), up: SCNVector3(0, 1, 0), localFront: SCNVector3(0, 0, -1)); jolt(eye, real)
        let k = Int((orbit.nowAlpha / (2 * .pi) * 16).rounded()), s = ((k % 16) + 16) % 16; if s != side { side = s; for (n, t, m) in hides { let gone = m >> s & 1 == 0; n.isHidden = gone; t?.isHidden = !gone } }
        if tick == 1 || sim.changed.contains("parts") { inside.sync(sim.gym) }; if field == nil || !sim.changed.isDisjoint(with: ["walls", "objects", "parts"]) || stale && !working { stale = false; relight(sim.gym) }; if !sim.changed.isDisjoint(with: ["walls", "objects", "day"]) { sync(sim.gym, quiet: tick < 5) }; if sim.changed.contains("dirt") || tick < 5 { syncDirt(sim.gym, sim.nav) }; sim.changed.subtract(["walls", "objects", "dirt", "day", "parts"]); light(sim.gym.minute, sim.gym.life.now); aim(); heavens.position = camera.position; street.road(LizardShow.road(sim)); street.update(real, eye); train(sim.gym)
        if today != sim.gym.theme { today = sim.gym.theme; for a in sim.agents { people[a.id]?.change(sim.costume(a), goods) }; if today == nil { cast.undress() } }
        choose(sim, eye, to - from, size); var here = Set<Int>(), made = 0
        for a in sim.agents { here.insert(a.id); let wet = a.swim ? bathers : nil, famous = stars?.has(a.look) == true ? stars : nil, from: Cast = wet ?? famous ?? cast, look = wet == nil ? a.look : "swim" + a.look; if let f = people[a.id], f.cast !== from || f.look != look { f.leave(); people[a.id] = nil }
            // a crowd coming in together is spread over a few pictures, so that none of them takes too long
            if people[a.id] == nil, tick > 5 { made += 1; if made > 2 { continue } }
            let f = people[a.id] ?? { let f = Figure(from, look: look, id: a.id, swim: wet != nil); people[a.id] = f; scene.rootNode.addChildNode(f.root); f.change(sim.costume(a), goods); if !a.look.contains("/"), ["woman", "man", "girl", "boy", "older"].contains(where: a.look.hasPrefix) { let n = a.person ?? a.id; f.hue = n % 6 == 0 ? 0 : n * 37 % 251 + 1 }; return f }(); if f.root.isHidden != a.hidden { f.root.isHidden = a.hidden }
            let far = (V3(a.x, 1, a.z) - eye).length; let mate = a.belays.flatMap { c in sim.agents.first { $0.climb === c } }.flatMap { people[$0.id]?.hip }; f.update(a, time: sim.time, dt: dt, far: far, fine: closeUp.contains(a.id), mate: mate); f.buckle(a.harness && far < 40, goods.kit.paint("f_canvas"));
            if f.chalk > 0.6, sim.time > puffAt[a.id, default: 0] { puffAt[a.id] = sim.time + 0.55; scene.addParticleSystem(chalk, transform: SCNMatrix4MakeTranslation(Float(f.chest.x), Float(f.chest.y - 0.35), Float(-f.chest.z))) }
            bubble(a, f, eye) }
        for (id, f) in people where !here.contains(id) { f.leave(); people[id] = nil; bubbles[id]?.1.removeFromParentNode(); bubbles[id] = nil; puffAt[id] = nil }
        #if DEBUG
        if World.skip.contains("people") { for f in people.values { f.root.isHidden = true } }; sun.castsShadow = true; sun.light!.castsShadow = !World.skip.contains("shadow"); street.root.isHidden = World.skip.contains("street"); if World.skip.contains("moving") { return }
        #endif
        ropes(sim, dt, eye); land(sim, dt, eye); play(sim, dt, eye); part(sim, dt); stir(sim, dt, eye); life.update(sim, scene, dt: real, gone: dt, hour: hour) { [self] in people[$0]?.at }; havoc.update(sim, scene, gone: dt); rampage.update(sim, dt, people); famous(sim); gig.update(sim, goods, real, dt) { [self] in people[$0].map { $0.chest } }; tell(sim, eye)
    }
    /// Whoever is close enough to be drawn in every detail and is in the picture, one more at a time so that moving about stays smooth. Performers come first, from further off.
    private var closeUp = Set<Int>()
    /// How near somebody has to be to be drawn in full detail, and how many can be at once.
    #if os(WASI)
    private static let nearby = 9.5, nearest = 20
    #else
    private static let nearby = 13.5, nearest = 40
    #endif
    private func choose(_ sim: Sim, _ eye: V3, _ ahead: V3, _ size: CGSize) {
        if tick % 3 != 0 { return }; let left = Weight.left, short = left > 0 && left < 500, most = short ? 16 : World.nearest, way = ahead.unit, right = V3(way.z, 0, -way.x).unit, up = way.cross(right), tall = tan(orbit.fov / 2), wide = tall * Double(size.width / max(1, size.height)); var l: [(id: Int, far: Double)] = []
        for a in sim.agents where !a.hidden { let was = closeUp.contains(a.id), d = V3(a.x, a.y + 1, a.z) - eye, far = d.length, star = a.part == "star" || a.part == "band", reach = star ? 26.0 : World.nearby; if far > (was ? reach + 1.5 : reach) { continue }; let along = d.dot(way), room = was ? 2.4 : 1.6; if abs(d.dot(right)) > along * wide + room || abs(d.dot(up)) > along * tall + room { continue }; l.append((a.id, star ? 0 : was ? far - 1.5 : far)) }
        l.sort { $0.far < $1.far }; var next = Set<Int>(), fresh = 0; for q in l.prefix(most) { if !closeUp.contains(q.id) { if fresh > 0 { continue }; fresh += 1 }; next.insert(q.id) }; closeUp = next
        if tick % 120 == 0 { for c in [cast, bathers, stars].compactMap({ $0 }) { c.tidy(short ? 4 : 10) } }
    }
    /// Well-known faces are read a while before they're due, and let go of afterwards.
    private func famous(_ sim: Sim) {
        let g = sim.gym, soon = sim.show != nil || g.bookings.contains { b in !b.done && b.day == g.day && (NightDef.find(b.night).map { ($0.guest != nil || $0.format == "pop") && g.minute > $0.starts - 90 } ?? false) }
        if soon, !calling { calling = true; Models.fetch("stars") { [weak self] in guard let self else { return }; self.stars = Cast("stars", like: self.cast) } } else if !soon, stars != nil, !sim.agents.contains(where: { $0.part == "star" || $0.part == "band" }) { stars = nil; calling = false; Models.forget("stars") }
    }
    /// Something heavy has just put its foot down.
    private var shook = 0.0
    private func jolt(_ eye: V3, _ dt: Double) {
        let k = rampage.shake * clamp(1.25 - (rampage.at - eye).length / 45, 0, 1); if k < 0.01 || UIAccessibility.isReduceMotionEnabled { return }; shook += dt
        let a = Float(k * 0.0045 * sin(shook * 71)), b = Float(k * 0.0055 * sin(shook * 53 + 1)); camera.eulerAngles.x += a; camera.eulerAngles.y += b
    }
    /// What everybody has come dressed as.
    private var today: Theme?
    private var faces: [Want: SCNMaterial] = [:]
    private func bubble(_ a: Agent, _ f: Figure, _ eye: V3) {
        guard let w = a.bubble else { if let b = bubbles[a.id] { b.1.removeFromParentNode(); bubbles[a.id] = nil }; return }
        if bubbles[a.id]?.0 != w { bubbles[a.id]?.1.removeFromParentNode(); let p = SCNPlane(width: 1, height: 1.16), m = faces[w] ?? World.badge(w.symbol); faces[w] = m; p.materials = [m]; let n = SCNNode(geometry: p); n.constraints = [SCNBillboardConstraint()]; n.castsShadow = false; n.renderingOrder = 50; scene.rootNode.addChildNode(n); bubbles[a.id] = (w, n) }
        let n = bubbles[a.id]!.1, d = (f.chest - eye).length, s = Float(clamp(d * 0.034, 0.3, 1.5)); n.scale = SCNVector3(s, s, s); n.position = SCNVector3(Float(f.chest.x), Float(f.chest.y + 0.62) + s * 0.62, Float(-f.chest.z))
    }
    static func badge(_ symbol: String) -> SCNMaterial {
        let m = SCNMaterial(); m.lightingModel = .constant; m.diffuse.contents = Picture.draw(192, 222) { c in c.setShadow(offset: CGSize(width: 0, height: 4), blur: 8, color: UIColor(white: 0, alpha: 0.35).cgColor); let p = UIBezierPath(ovalIn: CGRect(x: 14, y: 10, width: 164, height: 164)); p.append({ let t = UIBezierPath(); t.move(to: CGPoint(x: 70, y: 162)); t.addLine(to: CGPoint(x: 96, y: 206)); t.addLine(to: CGPoint(x: 122, y: 162)); t.close(); return t }()); UIColor.white.setFill(); p.fill(); c.setShadow(offset: .zero, blur: 0, color: nil)
            if !Skin.pixel, let n = Toy.of(symbol), let i = Toy.image(n) { i.draw(in: CGRect(x: 32, y: 28, width: 128, height: 128)) } else if let i = UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 74, weight: .bold))?.withTintColor(UIColor(hex: "#e2533f"), renderingMode: .alwaysOriginal) { let k = min(1, 108 / max(i.size.width, i.size.height)), w = i.size.width * k, h = i.size.height * k; i.draw(in: CGRect(x: 96 - w / 2, y: 92 - h / 2, width: w, height: h)) } }
        m.blendMode = .alpha; m.readsFromDepthBuffer = false; m.writesToDepthBuffer = false; m.isDoubleSided = true; return m
    }
    func place(of id: Int) -> V3? { people[id]?.chest }

    // ---------------------------------------------------------------- choosing and placing
    private func outline(_ x: Double, _ z: Double, _ w: Double, _ d: Double, _ c: UIColor) { frame.childNodes.forEach { $0.removeFromParentNode() }; let m = SCNMaterial(); m.lightingModel = .constant; m.diffuse.contents = c; let mx = x + w / 2, mz = z + d / 2, long = w + 0.1, bars: [(Double, Double, Double, Double)] = [(mx, z, long, 0.1), (mx, z + d, long, 0.1), (x, mz, 0.1, d), (x + w, mz, 0.1, d)]; for (cx, cz, sx, sz) in bars { let b = SCNBox(width: CGFloat(sx), height: 0.04, length: CGFloat(sz), chamferRadius: 0.015); b.materials = [m]; let n = SCNNode(geometry: b); n.castsShadow = false; n.position = SCNVector3(Float(cx), 0.03, Float(-cz)); frame.addChildNode(n) }; frame.isHidden = false }
    func sketch(_ s: Sketch?, _ g: Gym) { inside.show(s, g, wall: { wallNode($0, $1, $2) }, thing: { thingNode($0) }) }
    private var shown = ""
    func show(_ pick: Pick?, _ plan: Plan?, _ g: Gym) {
        let key: String; if let p = plan { key = "\(p)" } else if let k = pick { switch k { case let .object(i): key = "o\(i)\(things[i]?.key ?? "")"; case let .wall(i): key = "w\(i)\(walls[i]?.key ?? "")"; case let .person(i): key = "p\(i)" } } else { key = "" }
        if plan == nil, case let .person(i) = pick, let f = people[i] { ring.isHidden = false; let y = max(0.03, f.at.y + 0.03); ring.position = SCNVector3(Float(f.at.x), Float(y), Float(-f.at.z)) } else { ring.isHidden = true }
        if key == shown { return }; shown = key; frame.isHidden = true; for (_, w) in walls { w.node.isHidden = false }; for (_, r) in rigs { r.node.isHidden = false }; for (_, t) in things { t.node.isHidden = false }
        if let p = plan { let gk = "\(p.type)/\(p.width)/\(p.color)"; if gk != ghostKey { ghostKey = gk; ghost.childNodes.forEach { $0.removeFromParentNode() }; let n = p.wall ? wallNode(p.type, p.width, p.color) : thingNode(p.type); n.enumerateChildNodes { q, _ in q.castsShadow = false }; n.name = "model"; ghost.addChildNode(n) }
            let s = p.size; World.stand(ghost, p.wall ? Placement(x: Double(p.x), z: Double(p.z), rot: p.rot, w: Double(p.width), d: WallFrame(Content.wall(p.type), x: 0, z: 0, rot: 0, width: p.width).depth) : Placement(x: Double(p.x), z: Double(p.z), rot: p.rot, w: Double(Content.object(p.type).w), d: Double(Content.object(p.type).d))); ghost.isHidden = false; ghost.opacity = p.trouble == nil ? 0.92 : 0.5; outline(Double(p.x), Double(p.z), s.w, s.d, UIColor(hex: p.trouble == nil ? "#46dd8a" : "#ff6f66")); if let m = p.moving { walls[m]?.node.isHidden = true; rigs[m]?.node.isHidden = true; things[m]?.node.isHidden = true }; life.lift(p.moving) }
        else { life.lift(nil); ghost.isHidden = true; ghostKey = ""; ghost.childNodes.forEach { $0.removeFromParentNode() }
            if case let .object(i) = pick, let o = g.objects.first(where: { $0.id == i }) { let s = o.place.size; outline(Double(o.x), Double(o.z), s.w, s.d, UIColor(hex: "#6fc0ff")) } else if case let .wall(i) = pick, let w = g.walls.first(where: { $0.id == i }) { let s = Placement(x: 0, z: 0, rot: w.rot, w: Double(w.width), d: w.frame.depth).size; outline(Double(w.x), Double(w.z), s.w, s.d, UIColor(hex: "#6fc0ff")) } }
    }
    /// What's under a finger: whoever is nearest it, or the first thing its line of sight meets.
    func pick(_ p: CGPoint, _ v: SCNView, _ sim: Sim) -> Pick? {
        var best: Int?, d = 34.0; for a in sim.agents { guard let f = people[a.id] else { continue }; let q = v.projectPoint(SCNVector3(Float(f.chest.x), Float(f.chest.y), Float(-f.chest.z))); if q.z > 1 { continue }; let ex = Double(q.x) - Double(p.x), ey = Double(q.y) - Double(p.y), e = hypot(ex, ey * 0.7); if e < d { d = e; best = a.id } }
        if let b = best { return .person(b) }; guard let (from, dir) = ray(p, v) else { return nil }; var t = max(0, (from.y - Content.shared.arch.height) / max(0.01, -dir.y))
        while t < 160 { let q = from + dir * t; t += 0.12; if q.y < 0 { break }
            for o in sim.gym.objects { let s = o.place.size, h = o.def.walkable == true ? 0.12 : 1.35; if q.y < h && q.x > Double(o.x) && q.x < Double(o.x) + s.w && q.z > Double(o.z) && q.z < Double(o.z) + s.d { return .object(o.id) } }
            for w in sim.gym.walls { let f = w.frame, s = Placement(x: 0, z: 0, rot: w.rot, w: Double(w.width), d: f.depth).size; guard q.x > f.x && q.x < f.x + s.w && q.z > f.z && q.z < f.z + s.d && q.y < f.shape.height + 0.2 else { continue }; let a = f.floor(0, 0), n = f.floor(0, 1), out = (q.x - a.x) * (n.x - a.x) + (q.z - a.z) * (n.z - a.z); let lean = f.shape.point(Double(w.width) / 2, min(f.shape.length, q.y / max(0.2, f.shape.height) * f.shape.length)).z; if out < f.base + lean + 0.15 || q.y < max(0.36, w.def.drop?.edge ?? 0) { return .wall(w.id) } } }
        return nil
    }
    func ray(_ p: CGPoint, _ v: SCNView) -> (V3, V3)? { let a = v.unprojectPoint(SCNVector3(Float(p.x), Float(p.y), 0)), b = v.unprojectPoint(SCNVector3(Float(p.x), Float(p.y), 1)), f = V3(Double(a.x), Double(a.y), -Double(a.z)), t = V3(Double(b.x), Double(b.y), -Double(b.z)), d = (t - f).unit; return d.x.isNaN || abs(d.y) < 1e-4 ? nil : (f, d) }
    func ground(_ p: CGPoint, _ v: SCNView) -> (x: Double, z: Double)? { guard let (f, d) = ray(p, v), d.y < -0.01 else { return nil }; let t = -f.y / d.y; return (f.x + d.x * t, f.z + d.z * t) }
}

/// The camera: circles a point on the floor.
final class Orbit {
    /// How closely the view keeps up with your hand. A mouse shows up any lag more than a finger does.
    #if os(WASI)
    private static let quick = 22.0
    #else
    private static let quick = 13.0
    #endif
    var x = 16.0, z = 18.0, alpha = 2.32, beta = 1.02, radius = 34.0, fov = 0.5, follow: (() -> V3?)?, drift = 0.0
    /// How much of the screen a menu covers, from the right and from the bottom. What you're looking at moves over to stay in view.
    var cover = (0.0, 0.0); private var nowCover = (0.0, 0.0), nowAspect = 1.0
    var aside: V3 { let tall = 2 * nowRadius * tan(fov / 2), c = cos(nowAlpha), s = sin(nowAlpha), right = V3(-s, 0, c), up = V3(-c * cos(nowBeta), sin(nowBeta), -s * cos(nowBeta)); return right * (nowCover.0 / 2 * tall * nowAspect) - up * (nowCover.1 / 2 * tall) }
    private(set) var nowAlpha = 2.32, nowBeta = 1.02, nowRadius = 34.0, nowX = 16.0, nowZ = 18.0, nowY = 1.6; private var fling = (0.0, 0.0), aspect = 0.5, set = false
    var look: V3 { V3(nowX, nowY, nowZ) }
    var eye: V3 { look + V3(cos(nowAlpha) * sin(nowBeta), cos(nowBeta), sin(nowAlpha) * sin(nowBeta)) * nowRadius }
    /// Stand back far enough to see the whole building.
    func home(_ size: CGSize) { let b = Gym.bounds; alpha = 2.32; beta = size.width < size.height ? 0.98 : 1.1; x = (b.x0 + b.x1) / 2; z = (b.z0 + b.z1) / 2; let across = max(27, hypot(b.x1 - b.x0, b.z1 - b.z0) * 0.9), t = tan(lens(size) / 2), a = Double(size.width / max(1, size.height)); radius = clamp(max(across / 2 / (t * a) * 0.94, across * 0.42 / t), 12, 70); follow = nil }
    private func lens(_ s: CGSize) -> Double { let a = Double(s.width / max(1, s.height)); return a >= 1 ? 0.5 : 2 * atan(tan(0.25) * min(1.75, pow(1 / a, 0.8))) }
    func pan(_ dx: Double, _ dy: Double, _ h: Double) { let k = 2 * tan(fov / 2) * radius / h, c = cos(alpha), s = sin(alpha), up = dy * k / max(0.35, cos(beta)); x += s * dx * k - c * up; z += -c * dx * k - s * up; hem(); follow = nil }
    func glide(_ dx: Double, _ dy: Double) { fling = (dx, dy) }
    private func hem() { let b = Gym.bounds; x = clamp(x, b.x0 - 8, b.x1 + 8); z = clamp(z, b.z0 - 8, b.z1 + 10) }
    func zoom(_ k: Double) { radius = clamp(radius / k, 3.2, 70) }
    func tilt(_ d: Double) { beta = clamp(beta + d, 0.2, 1.42) }
    func update(_ dt: Double, _ size: CGSize) {
        // from far off, the middle of the room; closer, the floor in front of you; right up close, faces
        fov = lens(size); nowAspect = Double(size.width / max(1, size.height)); nowCover = (damp(nowCover.0, cover.0, 9, dt), damp(nowCover.1, cover.1, 9, dt)); if let f = follow { if let p = f() { x = p.x; z = p.z; nowY = damp(nowY, p.y, 5, dt) } else { follow = nil } } else { nowY = damp(nowY, 0.4 + clamp((radius - 8) / 12, 0, 1) * 1.6 + clamp((7 - radius) / 3.2, 0, 1) * 0.95, 5, dt) }
        if abs(fling.0) + abs(fling.1) > 12 { pan(fling.0 * dt, fling.1 * dt, Double(max(1, size.height))); let e = exp(-4.2 * dt); fling = (fling.0 * e, fling.1 * e) }; if !pixel { alpha += drift * dt }; let turned = pixel ? corner : alpha, leant = pixel ? Double.pi / 3 : beta
        if !set { set = true; nowAlpha = turned; nowBeta = leant; nowRadius = radius; nowX = x; nowZ = z }; nowAlpha = damp(nowAlpha, turned, Orbit.quick, dt); nowBeta = damp(nowBeta, leant, Orbit.quick, dt); nowRadius = damp(nowRadius, radius, Orbit.quick, dt); nowX = damp(nowX, x, follow == nil ? Orbit.quick : 13, dt); nowZ = damp(nowZ, z, follow == nil ? Orbit.quick : 13, dt)
    }
    func jump() { set = false }
    /// Pixel art is only ever seen from the corners.
    var pixel = false
    private var corner: Double { ((alpha - .pi / 4) / (.pi / 2)).rounded() * (.pi / 2) + .pi / 4 }
    func square() { if pixel { alpha = corner } }
    /// The nearest place that's a whole number of pixels along, so that nothing shimmers as you move about.
    func whole(_ p: V3, _ step: Double) -> V3 { let c = cos(nowAlpha), s = sin(nowAlpha), right = V3(-s, 0, c), up = V3(-c * cos(nowBeta), sin(nowBeta), -s * cos(nowBeta)), a = p.dot(right), b = p.dot(up); return p + right * ((a / step).rounded() * step - a) + up * ((b / step).rounded() * step - b) }
}
