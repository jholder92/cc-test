import SwiftUI
import SceneKit
import Observation

enum Panel: String, Identifiable { case build, team, wants, goals, money, nights, news, settings; var id: String { rawValue } }

/// Gyms on this phone. Each has its own file and its own spare copy, and both are part of the phone's backup.
enum Shelf {
    struct Entry: Identifiable { var id: String, name: String, day: Int, members: Int, stars: Int, money: Double, saved: Date }
    static var folder: URL { let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Gyms", isDirectory: true); try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true); return u }
    static func file(_ id: String) -> URL { folder.appendingPathComponent(id + ".gymsave") }
    private static let queue = DispatchQueue(label: "saving")
    static func save(_ g: Gym, _ id: String, wait: Bool = false) {
        let job = { guard let d = try? JSONEncoder().encode(g) else { return }; let f = file(id), spare = f.appendingPathExtension("spare"); if FileManager.default.fileExists(atPath: f.path) { try? FileManager.default.removeItem(at: spare); try? FileManager.default.copyItem(at: f, to: spare) }; try? d.write(to: f, options: .atomic) }
        if wait { queue.sync(execute: job) } else { queue.async(execute: job) }
    }
    static func open(_ id: String) -> Gym? { let f = file(id); return read(f) ?? read(f.appendingPathExtension("spare")) }
    static func read(_ u: URL) -> Gym? { (try? Data(contentsOf: u)).flatMap(Keep.open) }
    static func all() -> [Entry] { let l = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.contentModificationDateKey])) ?? []
        return l.filter { $0.pathExtension == "gymsave" }.compactMap { u in let id = u.deletingPathExtension().lastPathComponent; guard let g = open(id) else { return nil }; return Entry(id: id, name: g.name, day: g.day + 1, members: g.members, stars: g.stars.count, money: g.money, saved: (try? u.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast) }.sorted { $0.saved > $1.saved } }
    static func delete(_ id: String) { let f = file(id); try? FileManager.default.removeItem(at: f); try? FileManager.default.removeItem(at: f.appendingPathExtension("spare")) }
}

@Observable final class Game {
    /// Made in `init`, once the content has loaded: the lights and camera ask how big the gym is.
    @ObservationIgnored let world: World
    @ObservationIgnored let sound = Sound()
    @ObservationIgnored var sim: Sim
    @ObservationIgnored weak var view: SCNView?
    @ObservationIgnored var overlay: UIView?
    @ObservationIgnored private var id: String?
    @ObservationIgnored private var sinceBeat = 0.0
    @ObservationIgnored private var sinceSave = 0.0
    @ObservationIgnored private var lastPlan: Plan?
    /// Goes up a few times a second, so menus know to look again.
    var beat = 0
    var playing = false
    var speed = 1
    var paused = false
    var panel: Panel?
    var pick: Pick?
    var plan: Plan?
    var follow = false
    var day: DayBook?
    var news: [Note] = []
    var gyms: [Shelf.Entry] = []
    var celebrate: String?
    /// How tall the card about a person or thing would like to be.
    var tall = 260.0
    /// The height a menu or card gets on a screen this size, standing up.
    func sheet(_ h: Double) -> Double { panel == nil ? min(tall + 58, h * 0.46) : h * 0.6 }
    var soundOn = UserDefaults.standard.object(forKey: "sound") as? Bool ?? true { didSet { UserDefaults.standard.set(soundOn, forKey: "sound"); sound.on = soundOn } }
    var hapticsOn = UserDefaults.standard.object(forKey: "haptics") as? Bool ?? true { didSet { UserDefaults.standard.set(hapticsOn, forKey: "haptics") } }

    init() { try! Content.load(try! Data(contentsOf: Bundle.main.url(forResource: "content", withExtension: "json")!)); world = World(); var g = Gym.arch(seed: 7, name: "Demo"); g.minute = 1080; sim = Sim(g); sound.on = soundOn; gyms = Shelf.all(); for _ in 0..<1200 { sim.tick(0.05) }; sim.sounds = []; sim.pops = []; world.orbit.drift = 0.035 }
    var gym: Gym { _ = beat; return sim.gym }

    // ---------------------------------------------------------------- starting and stopping
    func start(name: String) { let n = name.trimmingCharacters(in: .whitespaces), g = Gym.arch(seed: Int.random(in: 1...999_999), name: n.isEmpty ? "The Railway Arch" : n); open(g, id: UUID().uuidString); keep(); sim.tell(.goal, "Welcome to \(sim.gym.name)", "Two walls, a desk and a few regulars. Doors open at seven.") }
    func resume(_ e: Shelf.Entry) { if let g = Shelf.open(e.id) { open(g, id: e.id) } }
    private func open(_ g: Gym, id: String) { self.id = id; sim = Sim(g); sim.changed.formUnion(["walls", "objects", "dirt"]); playing = true; paused = false; speed = 1; panel = nil; pick = nil; plan = nil; news = []; day = nil; world.orbit.drift = 0; world.orbit.home(view?.bounds.size ?? CGSize(width: 390, height: 844)); beat += 1; tap() }
    func keep(wait: Bool = false) { guard playing, let id else { return }; sinceSave = 0; Shelf.save(sim.saved, id, wait: wait) }
    func quit() { keep(wait: true); playing = false; panel = nil; pick = nil; plan = nil; gyms = Shelf.all(); world.orbit.home(view?.bounds.size ?? CGSize(width: 390, height: 844)); world.orbit.drift = 0.035 }
    func delete(_ e: Shelf.Entry) { Shelf.delete(e.id); gyms = Shelf.all() }
    /// Take in a gym sent from another phone.
    func bring(_ u: URL) { let ok = u.startAccessingSecurityScopedResource(); defer { if ok { u.stopAccessingSecurityScopedResource() } }; if let g = Shelf.read(u) { let id = UUID().uuidString; Shelf.save(g, id, wait: true); gyms = Shelf.all() } }
    func copyToSend() -> URL { keep(wait: true); let safe = sim.gym.name.filter { $0.isLetter || $0.isNumber || $0 == " " }, u = FileManager.default.temporaryDirectory.appendingPathComponent((safe.isEmpty ? "Gym" : safe) + ".gymsave"); try? FileManager.default.removeItem(at: u); try? JSONEncoder().encode(sim.saved).write(to: u); return u }

    // ---------------------------------------------------------------- every frame
    func frame(_ real: Double, _ size: CGSize) {
        let dt = min(0.1, real), go = paused || day != nil || celebrate != nil ? 0 : dt * Double(playing ? [1, 2, 4][speed - 1] : 1)
        if go > 0 { var left = go; while left > 1e-6 { let h = min(left, 0.034); sim.tick(h); left -= h } }
        let open = playing && plan == nil && (panel != nil || pick != nil), w = Double(max(1, size.width)), h = Double(max(1, size.height)); world.orbit.cover = !open ? (0, 0) : w > h ? (392 / w, 0) : (0, min(0.62, (sheet(h) + 30) / h)); if playing { hear(); settle(dt) } else { sim.sounds = []; sim.pops = []; sim.finishedDay = nil }
        SCNTransaction.animationDuration = 0; world.update(sim, dt: dt, gone: go, size: size); world.show(playing ? pick : nil, playing ? plan : nil, sim.gym)
    }
    private func hear() {
        for p in sim.pops { rise(p) }; sim.pops = []; let eye = world.orbit.look; for (s, x, z) in sim.sounds { sound.play(s, away: hypot(x - eye.x, z - eye.z) + world.orbit.radius * 0.4) }; sim.sounds = []
        if let d = sim.finishedDay { sim.finishedDay = nil; day = d; panel = nil; keep(); sound.play("day") }
        if !sim.changed.isDisjoint(with: ["star", "won", "grade"]) { if sim.changed.contains("won") { celebrate = "The Railway Arch has all five stars" } else if sim.changed.contains("grade") { celebrate = "You’re a \(Content.shared.grades.first { $0.n == sim.gym.grade }?.name ?? "bigger gym") now" }; sound.play("star"); buzz(.success); sim.changed.subtract(["star", "won", "grade"]) }
        if sim.changed.contains("notes") { sim.changed.remove("notes"); if let n = sim.gym.notes.last, n.id != news.last?.id { news = Array((news + [n]).suffix(2)); let id = n.id; DispatchQueue.main.asyncAfter(deadline: .now() + 7) { [weak self] in self?.news.removeAll { $0.id == id } }; if n.kind == .goal { sound.play("goal") } } }
        sim.changed.remove("team")
    }
    private func settle(_ dt: Double) {
        sinceBeat += dt; sinceSave += dt; if sinceBeat > 0.25 { sinceBeat = 0; beat += 1; tidy() }; if sinceSave > 45 { keep() }
        if let p = plan, p != lastPlan { var q = p; q.trouble = sim.gym.objection(type: p.type, wall: p.wall, width: p.width, x: p.x, z: p.z, rot: p.rot, except: p.moving); if q.trouble == nil, p.moving == nil, !sim.can(sim.gym.cost(type: p.type, wall: p.wall, width: p.width)) { q.trouble = "You can’t afford it yet" }; lastPlan = q; plan = q }
    }
    private func tidy() { switch pick { case let .person(i): if sim.agent(i) == nil { pick = nil }; case let .object(i): if !sim.gym.objects.contains(where: { $0.id == i }) { pick = nil }; case let .wall(i): if !sim.gym.walls.contains(where: { $0.id == i }) { pick = nil }; case nil: break } }
    /// Money and good news float up from where they happened.
    private func rise(_ p: (Double, Double, Double, String)) {
        guard let v = view, let o = overlay, speed < 3 || !p.3.hasPrefix("+") else { return }; let q = v.projectPoint(SCNVector3(Float(p.0), Float(p.1), Float(-p.2))); guard q.z < 1, o.subviews.count < 14 else { return }
        let l = UILabel(); l.text = p.3; l.font = .systemFont(ofSize: 15, weight: .heavy).rounded; l.textColor = p.3.hasPrefix("+") ? UIColor(hex: "#8df5bb") : UIColor(hex: "#ffd36b"); l.shadowColor = UIColor(white: 0, alpha: 0.6); l.shadowOffset = CGSize(width: 0, height: 1.5); l.sizeToFit(); l.center = CGPoint(x: CGFloat(q.x), y: CGFloat(q.y)); o.addSubview(l)
        UIView.animate(withDuration: 1.5, delay: 0, options: .curveEaseOut) { l.center.y -= UIAccessibility.isReduceMotionEnabled ? 6 : 46 } completion: { _ in UIView.animate(withDuration: 0.3) { l.alpha = 0 } completion: { _ in l.removeFromSuperview() } }
    }

    // ---------------------------------------------------------------- fingers
    func touch(_ p: CGPoint) {
        guard playing, let v = view else { return }; if var q = plan { if let g = world.ground(p, v) { q = centred(q, g.x, g.z); plan = q; tick() }; return }
        let k = world.pick(p, v, sim); if panel != nil && k == nil { panel = nil; return }; pick = k; follow = false; world.orbit.follow = nil; if k != nil { panel = nil; tap() }
    }
    func centred(_ p: Plan, _ x: Double, _ z: Double) -> Plan { var q = p; let s = p.size; q.x = Int((x - s.w / 2).rounded()); q.z = Int((z - s.d / 2).rounded()); return q }
    /// Did this drag begin on the thing being placed?
    func onPlan(_ p: CGPoint) -> Bool { guard let q = plan, let v = view, let g = world.ground(p, v) else { return false }; let s = q.size; return g.x > Double(q.x) - 1 && g.x < Double(q.x) + s.w + 1 && g.z > Double(q.z) - 1 && g.z < Double(q.z) + s.d + 1 }
    func dragPlan(_ p: CGPoint) { guard let q = plan, let v = view, let g = world.ground(p, v) else { return }; let n = centred(q, g.x, g.z); if n.x != q.x || n.z != q.z { plan = n; tick() } }

    // ---------------------------------------------------------------- building
    func begin(_ type: String, wall: Bool) {
        let w = wall ? Content.wall(type) : nil, width = w.map { d in d.widths.contains(4) ? 4 : d.widths.first ?? 4 } ?? 0; var p = Plan(type: type, wall: wall, width: width, color: wall ? "#c8a57a" : "", x: 0, z: 0, rot: 0, moving: nil); p = room(for: p); plan = p; panel = nil; pick = nil; lastPlan = nil; tap()
        let s = p.size; world.orbit.follow = nil; world.orbit.x = Double(p.x) + s.w / 2; world.orbit.z = Double(p.z) + s.d / 2
    }
    /// The nearest place to the middle of the screen where it would fit.
    private func room(for p: Plan) -> Plan {
        let b = Gym.bounds, cx = clamp(world.orbit.x, b.x0 + 1, b.x1 - 1), cz = clamp(world.orbit.z, b.z0 + 1, b.z1 - 1); var spots: [(Double, Plan)] = []
        for r in 0..<4 { var q = p; q.rot = r; let s = q.size; for x in stride(from: Int(b.x0), through: Int(b.x1 - s.w), by: 1) { for z in stride(from: Int(b.z0), through: Int(b.z1 - s.d), by: 1) { q.x = x; q.z = z; let mx = Double(x) + s.w / 2, mz = Double(z) + s.d / 2
            // furniture and walls look right with their backs to the building's own walls
            let back = Placement(x: Double(x), z: Double(z), rot: r, w: p.wall ? Double(p.width) : Double(Content.object(p.type).w), d: r & 1 == 1 ? s.w : s.d).world(0, -0.5), against = back.x < b.x0 || back.x > b.x1 || back.z < b.z0 || back.z > b.z1; spots.append((hypot(mx - cx, mz - cz) + (against ? 0 : 6), q)) } } }
        spots.sort { $0.0 < $1.0 }; for (_, q) in spots.prefix(420) where sim.gym.objection(type: q.type, wall: q.wall, width: q.width, x: q.x, z: q.z, rot: q.rot) == nil { return q }
        return centred(p, cx, cz)
    }
    func shift(_ id: Int) { if let o = sim.gym.objects.first(where: { $0.id == id }) { plan = Plan(type: o.type, wall: false, width: 0, color: "", x: o.x, z: o.z, rot: o.rot, moving: id) } else if let w = sim.gym.walls.first(where: { $0.id == id }) { plan = Plan(type: w.type, wall: true, width: w.width, color: w.color, x: w.x, z: w.z, rot: w.rot, moving: id) }; lastPlan = nil; pick = nil; panel = nil; tap() }
    func turn() { guard var p = plan else { return }; let s = p.size, cx = Double(p.x) + s.w / 2, cz = Double(p.z) + s.d / 2; p.rot = (p.rot + 1) & 3; plan = centred(p, cx, cz); tap() }
    func widen(_ n: Int) { guard var p = plan, p.wall else { return }; let w = Content.wall(p.type).widths; guard let i = w.firstIndex(of: p.width), w.indices.contains(i + n) else { return }; p.width = w[i + n]; plan = p; tap() }
    func place() {
        guard let p = plan, p.trouble == nil else { buzz(.error); return }
        if let m = p.moving { if sim.move(m, x: p.x, z: p.z, rot: p.rot) { sound.play("build"); buzz(.success); plan = nil } } else if sim.build(type: p.type, wall: p.wall, width: p.width, color: p.color, x: p.x, z: p.z, rot: p.rot) != nil { sound.play("build"); buzz(.success); plan = nil } else { buzz(.error) }
        beat += 1
    }

    func tap() { sound.play("tap"); if hapticsOn { UIImpactFeedbackGenerator(style: .light).impactOccurred() } }
    func tick() { if hapticsOn { UISelectionFeedbackGenerator().selectionChanged() } }
    func buzz(_ t: UINotificationFeedbackGenerator.FeedbackType) { if hapticsOn { UINotificationFeedbackGenerator().notificationOccurred(t) } }
}
extension UIFont { var rounded: UIFont { fontDescriptor.withDesign(.rounded).map { UIFont(descriptor: $0, size: pointSize) } ?? self } }

/// Small pictures of the real models, taken once each and kept.
final class Photos {
    static let shared = Photos(); private var kept: [String: UIImage] = [:]; private let cam = SCNRenderer(device: MTLCreateSystemDefaultDevice(), options: nil)
    private func shoot(_ n: SCNNode, middle: SCNVector3, from: SCNVector3, fov: CGFloat, _ size: CGSize) -> UIImage {
        // high up, where the shading knows it is a studio
        let high = SCNNode(), up = Float(500), from = SCNVector3(from.x, from.y + up, from.z), middle = SCNVector3(middle.x, middle.y + up, middle.z); high.position.y = up; high.addChildNode(n)
        let s = SCNScene(); s.background.contents = UIColor.clear; s.rootNode.addChildNode(high); let c = SCNNode(), k = SCNCamera(); k.fieldOfView = fov; k.zNear = 0.05; k.wantsHDR = false; c.camera = k; c.position = from; c.look(at: middle); s.rootNode.addChildNode(c)
        let l = SCNNode(); l.light = SCNLight(); l.light!.type = .directional; l.light!.intensity = 700; l.light!.color = UIColor(light: 1, 0.95, 0.87); l.position = SCNVector3(from.x + 3, from.y + 6, from.z + 1); l.look(at: middle); s.rootNode.addChildNode(l);
        cam.scene = s; cam.pointOfView = c; return cam.snapshot(atTime: 0, with: size, antialiasingMode: .multisampling4X)
    }
    func thing(_ type: String, wall: Bool, _ w: World) -> UIImage { if let i = kept[type] { return i }
        let n = SCNNode(), m = wall ? w.wallNode(type, Content.wall(type).widths.contains(4) ? 4 : Content.wall(type).widths[0], "#c8a57a") : w.thingNode(type); n.addChildNode(m); if wall { m.childNodes.filter { $0.geometry?.firstMaterial?.name == "contact" }.forEach { $0.isHidden = true } }
        var lo = SIMD3<Float>(repeating: 1e9), hi = -lo; for q in m.childNodes where !q.isHidden { let b = q.boundingBox; lo = simd_min(lo, SIMD3(b.min.x, b.min.y, b.min.z)); hi = simd_max(hi, SIMD3(b.max.x, b.max.y, b.max.z)) }
        if !wall { let d = Content.object(type); lo.x = max(lo.x, -0.4); hi.z = min(hi.z, 0.4); hi.x = min(hi.x, Float(d.w) + 0.4) }
        // things face away from their back edge, which is towards -z here
        let c = (lo + hi) / 2, r = simd_length(hi - lo) / 2, d = r / sin(Float(12) * .pi / 180) * 0.98, v = simd_normalize(SIMD3<Float>(-0.62, 0.5, -1)), e = c + v * d; let i = shoot(n, middle: SCNVector3(c.x, c.y, c.z), from: SCNVector3(e.x, e.y, e.z), fov: 24, CGSize(width: 300, height: 220)); kept[type] = i; return i }
    func face(_ look: String, _ w: World) -> UIImage { if let i = kept[look] { return i }
        let f = Figure(w.cast, look: look, id: 3); f.still("idle0", at: 20); let y = Float(f.headHeight) * 0.905; let i = shoot(f.root, middle: SCNVector3(0, y, 0), from: SCNVector3(-0.42, y + 0.1, -1.55), fov: 17, CGSize(width: 180, height: 180)); kept[look] = i; return i }
}
