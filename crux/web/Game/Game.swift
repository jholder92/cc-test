import SwiftUI
import SceneKit
import Observation

enum Panel: String, Identifiable { case build, team, gym, grow, wants, goals, money, nights, news, town, settings; var id: String { rawValue } }

/// Gyms on this phone. Each has its own file and its own spare copy, and both are part of the phone's backup.
enum Shelf {
    struct Entry: Identifiable { var id: String, name: String, site: String, day: Int, members: Int, stars: Int, money: Double, saved: Date }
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
        return l.filter { $0.pathExtension == "gymsave" }.compactMap { u in let id = u.deletingPathExtension().lastPathComponent; guard let g = open(id) else { return nil }; return Entry(id: id, name: g.name, site: g.site, day: g.day + 1, members: g.members, stars: g.stars.count, money: g.money, saved: (try? u.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast) }.sorted { $0.saved > $1.saved } }
    static func delete(_ id: String) { let f = file(id); try? FileManager.default.removeItem(at: f); try? FileManager.default.removeItem(at: f.appendingPathExtension("spare")) }
}

struct Cheers { var title: String, text: String }

@Observable final class Game {
    /// Made once the content has loaded, and made again for each building: the lights and camera ask how big the gym is.
    @ObservationIgnored private(set) var world: World
    @ObservationIgnored let sound = Sound()
    @ObservationIgnored var sim: Sim
    @ObservationIgnored weak var view: SCNView?
    @ObservationIgnored var overlay: UIView?
    @ObservationIgnored var calls: Calls?
    /// Whoever is being carried, and the finger carrying them.
    @ObservationIgnored private(set) var lifted: Int?
    @ObservationIgnored var finger = CGPoint.zero
    @ObservationIgnored private let shutter = Shutter()
    @ObservationIgnored private var hints = 0
    /// A few words about why something can't be done.
    var hint: String?
    /// The scrapbook, newest first.
    var photos: [Snap] = []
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
    /// Inside walls, floors or a whole room on their way in.
    var sketch: Sketch?
    /// Rooms copied from any of your gyms.
    var rooms: [RoomPlan] = Copies.all() { didSet { Copies.keep(rooms) } }
    var follow = false
    var day: DayBook?
    var news: [Note] = []
    var gyms: [Shelf.Entry] = []
    var celebrate: Cheers?
    /// What to say while the next building is being put together.
    var busy: String?
    @ObservationIgnored private var arrived = false
    @ObservationIgnored private var warming = 0
    /// Between two buildings, when there is nothing to draw.
    @ObservationIgnored private var leaving = false
    /// Nothing is drawn while another app is in front.
    @ObservationIgnored var asleep = false { didSet { if asleep != oldValue { view?.isPlaying = !asleep; view?.rendersContinuously = !asleep } } }
    /// How far through the list of buildings you've got. A star in one opens the next.
    var reached = UserDefaults.standard.integer(forKey: "reached") { didSet { UserDefaults.standard.set(reached, forKey: "reached") } }
    /// The height a menu or card gets on a screen this size, standing up.
    func sheet(_ h: Double) -> Double { h * (panel == nil ? 0.42 : 0.6) }
    var soundOn = UserDefaults.standard.object(forKey: "sound") as? Bool ?? true { didSet { UserDefaults.standard.set(soundOn, forKey: "sound"); sound.on = soundOn } }
    var hapticsOn = UserDefaults.standard.object(forKey: "haptics") as? Bool ?? true { didSet { UserDefaults.standard.set(hapticsOn, forKey: "haptics") } }

    /// The gym and its menus as pixel art, or in 3D. Put away for now: nothing in the game switches it on.
    var pixel = false { didSet { Skin.pixel = pixel; world.pixel = pixel; if let v = view { PixelArt.dress(v, pixel) } } }
    init() { Skin.ready(); Skin.pixel = false; try! Content.load(try! Data(contentsOf: Bundle.main.url(forResource: "content", withExtension: "json")!)); Keep.warm(); world = World(); var g = Gym.arch(seed: 7, name: "Demo"); g.minute = 1080; sim = Sim(g); sound.on = soundOn; gyms = Shelf.all(); for _ in 0..<1200 { sim.tick(0.05) }; sim.sounds = []; sim.pops = []; world.orbit.drift = 0.035; for e in gyms { reach(e.site, e.stars) } }
    var gym: Gym { _ = beat; return sim.gym }
    var crisis: Crisis? { _ = beat; return sim.crisis }
    var trouble: Trouble? { _ = beat; return sim.trouble }
    /// The disaster's question is on the screen.
    var facing = false
    func face() { guard sim.crisis != nil else { return }; panel = nil; pick = nil; facing = true; tap() }
    func settle(_ i: Int) { let was = sim.crisis?.id; guard sim.pick(i) else { buzz(.error); return }; facing = sim.crisis != nil && sim.crisis?.id != was; beat += 1; sound.play("build"); buzz(.success); keep() }
    func visit(_ x: Double, _ z: Double) { panel = nil; pick = nil; world.orbit.follow = nil; world.orbit.x = x; world.orbit.z = z; world.orbit.radius = min(13, world.orbit.radius); tap() }
    /// Which part of town you were last looking at, whether a decision is open in front of you, and what the loudspeaker is saying.
    var townTab = TownTab.today
    var asking = false
    /// The show whose line has been put away, and the next thing to do that has.
    var hushShow: Int?
    var hushStep = ""
    var said: String?
    @ObservationIgnored private var words = 0
    func ask() { guard sim.gym.life.choice != nil else { return }; panel = nil; pick = nil; world.orbit.follow = nil; asking = true; tap() }
    func decide(_ key: String) { sim.answer(key); asking = false; beat += 1; sound.play("build"); buzz(.success); keep() }
    private func speak() {
        if let s = sim.speaker { sim.speaker = nil; words += 1; let n = words; said = s; UIAccessibility.post(notification: .announcement, argument: s); DispatchQueue.main.asyncAfter(deadline: .now() + 6.5) { [weak self] in if self?.words == n { self?.said = nil } } }
        if sim.changed.contains("choice") { sim.changed.remove("choice"); sound.play("chime"); buzz(.warning); beat += 1 }; if asking, sim.gym.life.choice == nil { asking = false }; sim.changed.remove("life")
        if sim.changed.contains("crisis") { sim.changed.remove("crisis"); beat += 1; if sim.crisis != nil { sound.play("chime"); buzz(.warning); facing = panel == nil && !making } else { facing = false } }; if sim.changed.contains("trouble") { sim.changed.remove("trouble"); beat += 1 }
    }

    // ---------------------------------------------------------------- starting and stopping
    /// Going to another building takes a moment, so say so before getting on with it.
    func rebuild(_ address: String, _ say: String, _ go: @escaping () -> Void) { travel(address, say) { [self] in go(); sim.changed.remove("roof"); sim.changed.formUnion(["walls", "objects", "dirt", "parts"]); beat += 1; sound.play("build"); buzz(.success); keep() } }
    private func travel(_ address: String, _ say: String, _ go: @escaping () -> Void) {
        if world.address == address { go(); return }; if busy != nil { return }; busy = say; arrived = false; panel = nil; pick = nil; plan = nil; sketch = nil
        #if os(WASI)
        // the page fetches a building's files the first time you go there
        let site = String(address.prefix { $0 != "/" }); if !Bundle.arrived([site, Content.shell(site)].compactMap { $0 }) { busy = nil; waiting(address, say, go); return }
        #endif
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { [self] in
            let was = world.orbit, same = address.hasPrefix(Content.here + "/"); leaving = true; warming += 1; world.retire(); view?.pointOfView = nil; view?.scene = nil; world.empty(); if !same { Picture.forget() }; SCNTransaction.flush()
            // the old building is only really gone once the graphics have caught up
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { [self] in
                go(); let from = CACurrentMediaTime(); world = same ? World(orbit: was) : World(); print("READY building after \(String(format: "%.1f", CACurrentMediaTime() - from)) s"); world.pixel = pixel; view?.scene = world.scene; view?.pointOfView = world.camera; leaving = false
                if !same { look() }; arrived = true
            }
        }
    }
    #if os(WASI)
    private func waiting(_ address: String, _ say: String, _ go: @escaping () -> Void) { busy = say; let site = String(address.prefix { $0 != "/" }); DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [self] in if Bundle.arrived([site, Content.shell(site)].compactMap { $0 }) { busy = nil; travel(address, say, go) } else { waiting(address, say, go) } } }
    #endif
    /// Have the graphics chip get everything ready while the notice is still up, so that nothing catches the first time you look round.
    private func warm() {
        guard let v = view else { busy = nil; return }; let w = world; warming += 1; let turn = warming; let done = { [weak self] in guard let self, self.warming == turn else { return }; self.warming += 1; self.busy = nil }
        let from = CACurrentMediaTime(); v.prepare([w.scene]) { _ in DispatchQueue.main.async { print("READY graphics after \(String(format: "%.1f", CACurrentMediaTime() - from)) s"); done() } }; DispatchQueue.main.asyncAfter(deadline: .now() + 15) { done() }
    }
    /// The phone is running short of memory: let go of anything that can be made again.
    func lighten() { print("MEMORY short: \(Weight.line(self))"); if !leaving { world.lighten() }; MainActor.assumeIsolated { Shots.forget() } }
    @ObservationIgnored private var weighed = 0.0
    #if DEBUG
    private func weigh(_ dt: Double) { weighed -= dt; if weighed > 0 { return }; weighed = 20; print("MEMORY \(Weight.line(self))") }
    #else
    private func weigh(_ dt: Double) {}
    #endif
    private func look() { world.orbit.drift = 0; world.orbit.home(view?.bounds.size ?? CGSize(width: 390, height: 844)) }
    /// `extra`: what the stars from your last gym are worth.
    func start(name: String, site: String = "arch", extra: Double = 0) {
        let n = name.trimmingCharacters(in: .whitespaces), here = Content.site(site)
        travel(World.address(site, 0, 0), "Getting the keys to \(here.arch.name)") { [self] in
            let g = Gym.start(site, seed: Int.random(in: 1...999_999), name: n.isEmpty ? here.arch.name : n, extra: extra); open(g, id: UUID().uuidString); keep()
            sim.tell(.goal, "Welcome to \(sim.gym.name)", here.hello)
        }
    }
    func resume(_ e: Shelf.Entry) { guard let g = Shelf.open(e.id) else { return }; travel(World.address(g.site, g.raised, g.land.count), "Opening \(g.name)") { [self] in open(g, id: e.id) } }
    private func open(_ g: Gym, id: String) { self.id = id; photos = Album.all(id); hint = nil; lifted = nil; sim = Sim(g); sim.changed.formUnion(["walls", "objects", "dirt", "parts"]); playing = true; paused = false; speed = 1; panel = nil; pick = nil; plan = nil; sketch = nil; news = []; day = nil; celebrate = nil; asking = false; facing = false; said = nil; townTab = .today; look(); beat += 1; tap() }
    /// The roof goes up, and the room is made again with it.
    func raise() {
        guard let r = sim.gym.nextRoof, sim.can(r.cost) else { buzz(.error); return }
        rebuild(World.address(sim.gym.site, sim.gym.raised + 1, sim.gym.land.count), "Raising the roof") { [self] in sim.raiseRoof() }
    }
    /// On to the next building. This one stays saved.
    func moveOn() { guard let n = sim.gym.nextSite, n.deposit > 0 else { return }; keep(wait: true); start(name: "", site: n.site.id, extra: n.deposit) }
    private func reach(_ site: String, _ stars: Int) { guard stars > 0, case let l = Content.shared.gyms.filter({ !$0.side }), let i = l.firstIndex(where: { $0.id == site }) else { return }; let n = min(i + 1, l.count - 1); if n > reached { reached = n } }
    func keep(wait: Bool = false) { guard playing, let id else { return }; sinceSave = 0; Shelf.save(sim.saved, id, wait: wait) }
    func quit() { drop(); sound.band(-1, going: false, away: 0, at: 0); keep(wait: true); playing = false; panel = nil; pick = nil; plan = nil; sketch = nil; gyms = Shelf.all(); world.orbit.home(view?.bounds.size ?? CGSize(width: 390, height: 844)); world.orbit.drift = 0.035 }
    func delete(_ e: Shelf.Entry) { Shelf.delete(e.id); Album.forget(e.id); gyms = Shelf.all() }
    /// Take in a gym sent from another phone.
    func bring(_ u: URL) { let ok = u.startAccessingSecurityScopedResource(); defer { if ok { u.stopAccessingSecurityScopedResource() } }; if let g = Shelf.read(u) { let id = UUID().uuidString; Shelf.save(g, id, wait: true); gyms = Shelf.all() } }
    /// A gym from the original browser game. It's saved here as a gym of its own, and opens straight away.
    func bring(code: String) -> Bool {
        guard let g = Legacy.gym(code: code) else { buzz(.error); return false }; let id = UUID().uuidString, l = Content.shared.gyms.filter { !$0.side }; Shelf.save(g, id, wait: true); gyms = Shelf.all(); reach(g.site, g.stars.count); if let i = l.firstIndex(where: { $0.id == g.site }), i > reached { reached = i }
        if let e = gyms.first(where: { $0.id == id }) { resume(e) }; return true
    }
    func copyToSend() -> URL { keep(wait: true); let safe = sim.gym.name.filter { $0.isLetter || $0.isNumber || $0 == " " }, u = FileManager.default.temporaryDirectory.appendingPathComponent((safe.isEmpty ? "Gym" : safe) + ".gymsave"); try? FileManager.default.removeItem(at: u); try? JSONEncoder().encode(sim.saved).write(to: u); return u }

    // ---------------------------------------------------------------- every frame
    func frame(_ real: Double, _ size: CGSize) { if leaving || asleep { return }; weigh(real); if world.pixel != pixel { world.pixel = pixel };
        let dt = min(0.1, real), go = paused || day != nil || celebrate != nil || busy != nil || asking || playing && sim.gym.life.show ? 0 : dt * Double(playing ? [1, 2, 4][speed - 1] : 1)
        if go > 0 { var left = go; while left > 1e-6 { let h = min(left, 0.034); sim.tick(h); left -= h } }
        let open = playing && !making && (panel != nil || pick != nil), w = Double(max(1, size.width)), h = Double(max(1, size.height)); world.orbit.cover = !open ? (0, 0) : w > h ? (392 / w, 0) : (0, min(0.62, (sheet(h) + 30) / h)); if playing { carry(dt, size); hear(); settle(dt) } else { sim.moment = nil; sim.sounds = []; sim.pops = []; sim.finishedDay = nil; sim.speaker = nil }
        SCNTransaction.animationDuration = 0; world.update(sim, dt: dt, gone: go, size: size); world.show(playing ? pick : nil, playing ? plan : nil, sim.gym); world.sketch(playing ? sketch : nil, sim.gym); if let v = view { calls?.update(sim, v, show: playing && !open && !making && day == nil && celebrate == nil && busy == nil && !asking) { [world] in world.place(of: $0) } }; if arrived, world.tick > 3 { arrived = false; warm() }
    }
    private func hear() {
        for p in sim.pops { rise(p) }; sim.pops = []; let eye = world.orbit.look; for (s, x, z) in sim.sounds { sound.play(s, away: hypot(x - eye.x, z - eye.z) + world.orbit.radius * 0.4) }; sim.sounds = []
        if let d = sim.finishedDay { sim.finishedDay = nil; day = d; panel = nil; keep(); sound.play("day") }
        if !sim.changed.isDisjoint(with: ["star", "won", "grade"]) { reach(sim.gym.site, sim.gym.stars.count)
            if sim.changed.contains("won") { celebrate = won() } else if sim.changed.contains("grade") { celebrate = graded() }; sound.play("star"); buzz(.success); sim.changed.subtract(["star", "won", "grade"]) }
        if sim.changed.contains("notes") { sim.changed.remove("notes"); if let n = sim.gym.notes.last, n.id != news.last?.id { news = Array((news + [n]).suffix(2)); let id = n.id; DispatchQueue.main.asyncAfter(deadline: .now() + 7) { [weak self] in self?.news.removeAll { $0.id == id } }; if n.kind == .goal { sound.play("goal") } } }
        sim.changed.remove("team"); perform(); speak(); if let m = sim.moment { sim.moment = nil; remember(m) }
    }
    /// Whatever the band is playing, as loud as it would be from here.
    private func perform() {
        if sim.changed.contains("show") { sim.changed.remove("show"); beat += 1 }; sim.changed.remove("song"); sim.changed.remove("look"); guard let s = sim.show, let a = s.act, let v = s.venue else { sound.band(-1, going: false, away: 0, at: 0); return }
        if s.phase == "doors" || s.phase == "welcome" || s.phase == "songs" { sound.rehearse(a) }; let eye = world.orbit.look, still = paused || day != nil || celebrate != nil || busy != nil || asking || sim.gym.life.show
        sound.band(s.playing ? s.song : -1, going: !still, away: hypot(v.x - eye.x, v.z - eye.z) + world.orbit.radius * 0.5, at: s.beat)
    }
    private func won() -> Cheers {
        var t = "Thank you for playing. You can carry on here for as long as you like; more gyms are on their way to the app."
        if let n = sim.gym.nextSite { t = "\(n.site.arch.name) is yours whenever you’re ready. Open Gym to take the keys, or carry on here for as long as you like." }
        return Cheers(title: "\(Content.shared.arch.name) has all five stars", text: t)
    }
    private func graded() -> Cheers? {
        guard let n = Content.shared.grades.first(where: { $0.n == sim.gym.grade }) else { return nil }; let l = n.opens.joined(separator: ", ")
        return Cheers(title: "You’re a \(n.name) now", text: l.isEmpty ? "Well done to everybody." : "Now open to you: \(l).")
    }
    private func settle(_ dt: Double) {
        sinceBeat += dt; sinceSave += dt; if sinceBeat > 0.25 { sinceBeat = 0; beat += 1; tidy() }; if sinceSave > 45 { keep() }
        if let p = plan, p != lastPlan { var q = p; q.trouble = sim.gym.objection(type: p.type, wall: p.wall, width: p.width, x: p.x, z: p.z, rot: p.rot, except: p.moving); if q.trouble == nil, p.moving == nil, !sim.can(sim.gym.cost(type: p.type, wall: p.wall, width: p.width)) { q.trouble = "You can’t afford it yet" }; lastPlan = q; plan = q }
    }
    private func tidy() { switch pick { case let .person(i): if sim.agent(i) == nil { pick = nil }; case let .object(i): if !sim.gym.objects.contains(where: { $0.id == i }) { pick = nil }; case let .wall(i): if !sim.gym.walls.contains(where: { $0.id == i }) { pick = nil }; case nil: break } }
    /// Money and good news float up from where they happened.
    private func rise(_ p: (Double, Double, Double, String)) {
        guard let v = view, let o = overlay, speed < 3 || !p.3.hasPrefix("+") else { return }; let q = v.projectPoint(SCNVector3(Float(p.0), Float(p.1), Float(-p.2))); guard q.z < 1, o.subviews.count < 14 else { return }
        #if os(WASI)
        o.floats(p.3, Double(q.x), Double(q.y))
        #else
        let l = UILabel(); l.text = p.3; l.font = .systemFont(ofSize: 15, weight: .heavy).rounded; l.textColor = p.3.hasPrefix("+") ? UIColor(hex: "#8df5bb") : UIColor(hex: "#ffd36b"); l.shadowColor = UIColor(white: 0, alpha: 0.6); l.shadowOffset = CGSize(width: 0, height: 1.5); l.sizeToFit(); l.center = CGPoint(x: CGFloat(q.x), y: CGFloat(q.y)); o.addSubview(l)
        UIView.animate(withDuration: 1.5, delay: 0, options: .curveEaseOut) { l.center.y -= UIAccessibility.isReduceMotionEnabled ? 6 : 46 } completion: { _ in UIView.animate(withDuration: 0.3) { l.alpha = 0 } completion: { _ in l.removeFromSuperview() } }
        #endif
    }

    // ---------------------------------------------------------------- fingers
    func touch(_ p: CGPoint) {
        guard playing, let v = view else { return }; if sketch != nil { if sketching(p, first: true) { finish() }; return }; if var q = plan { if let g = world.ground(p, v) { q = centred(q, g.x, g.z); plan = q; tick() }; return }
        if panel != nil { shut(); return }; if let f = world.life.find(p, v, sim) { switch f { case .bird: sim.shooPigeon(); buzz(.success); case .gold: sim.findGold(); sound.play("star"); buzz(.success); case .cat: sim.pet(); buzz(.success); case .leak: if sim.gym.life.choice?.kind == "leak" { ask() } else { townTab = .today; panel = .town; tap() } }; return }; let k = world.pick(p, v, sim); pick = k; follow = false; world.orbit.follow = nil; if k != nil { tap() }
    }
    // ---------------------------------------------------------------- lending a hand
    func cheer(_ id: Int) { guard let a = sim.agent(id), sim.shout(a) else { return }; if hapticsOn { UIImpactFeedbackGenerator(style: .medium).impactOccurred() } }
    func lift(_ p: CGPoint) {
        guard playing, !making, busy == nil, let v = view, case let .person(i)? = world.pick(p, v, sim), let a = sim.agent(i) else { return }; if panel != nil || pick != nil { shut() }
        if let no = sim.cannotLift(a) { suggest(no); buzz(.warning); return }; guard sim.pickUp(a) else { return }; world.orbit.follow = nil; follow = false; world.orbit.glide(0, 0); lifted = i; finger = p; if hapticsOn { UIImpactFeedbackGenerator(style: .rigid).impactOccurred() }
    }
    func drop() { guard let i = lifted else { return }; lifted = nil; if let a = sim.agent(i) { sim.putDown(a); if hapticsOn { UIImpactFeedbackGenerator(style: .medium).impactOccurred() } } }
    /// They hang from the finger. Near the edge of the screen, the view moves along.
    private func carry(_ dt: Double, _ size: CGSize) {
        guard let i = lifted, let v = view else { return }; guard let a = sim.agent(i), a.held != nil else { lifted = nil; return }; let m = 56.0, w = Double(size.width), h = Double(size.height), x = Double(finger.x), y = Double(finger.y)
        func push(_ at: Double, _ all: Double) -> Double { at < m ? 1 - at / m : at > all - m ? -(1 - (all - at) / m) : 0 }; let px = push(x, w), py = push(y - 60, h - 150); if px != 0 || py != 0 { world.orbit.pan(px * 420 * dt, py * 420 * dt, h) }
        if let (from, d) = world.ray(finger, v), d.y < -0.02 { let t = (sim.nav.floor(a.x, a.z) + 2.1 - from.y) / d.y; sim.carry(a, x: from.x + d.x * t, z: from.z + d.z * t) }
    }
    func suggest(_ s: String) { hints += 1; let n = hints; hint = s; UIAccessibility.post(notification: .announcement, argument: s); DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [weak self] in if self?.hints == n { self?.hint = nil } } }
    /// Something worth keeping has just happened.
    private func remember(_ m: Moment) {
        guard let id, let v = view else { return }; let day = sim.gym.day; shutter.take(world, v, m, sim.gym) { [weak self] i in Album.add(id, i, Snap(id: UUID().uuidString, title: m.title, day: day)) { l in guard let self, self.id == id else { return }; self.photos = l } }
    }
    func photo(_ s: Snap) -> URL? { id.map { Album.file($0, s) } }
    func bin(_ s: Snap) { if let id { photos = Album.remove(id, s); tap() } }

    /// Put away whichever menu or card is open.
    func shut() { panel = nil; pick = nil; follow = false; world.orbit.follow = nil; tap() }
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
#if !os(WASI)
extension UIFont { var rounded: UIFont { fontDescriptor.withDesign(.rounded).map { UIFont(descriptor: $0, size: pointSize) } ?? self } }
#endif
