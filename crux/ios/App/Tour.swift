#if DEBUG
import SceneKit

/// The game plays itself, for taking pictures on GitHub's Macs. Start the app with `-tour`, or `-tour local` for the second building alone, or `-tour fun` for its stranger walls, or `-tour extras` for the slide, the spa, the prizes and so on, or `-tour play` for cheering, parties and dressing up, or `-tour town` for the weather, the animals and everything you can be asked; it says SHOT and a name each time there is something to photograph.
/// Never part of the copy that goes on a phone.
enum Tour {
    static var wanted: Bool { ProcessInfo.processInfo.arguments.contains("-tour") }
    /// One look round every building.
    @MainActor private static func sites(_ g: Game, _ wait: (Double) async -> Void, _ shot: (String) async -> Void) async {
        for (i, s) in Content.shared.gyms.enumerated() where s.id != "arch" { g.start(name: "", site: s.id); for _ in 0..<60 where g.busy != nil { await wait(0.5) }; await wait(3); for _ in 0..<8 { for _ in 0..<600 { g.sim.tick(0.034) }; await wait(0.02) }; g.news = []; let o = g.world.orbit; await wait(3); await shot("18\(i)-\(s.id)"); o.radius = 20; o.beta = 1.15; o.alpha += 0.7; await wait(3); await shot("18\(i)-\(s.id)-close") }
    }
    /// What makes memory climb: the same few seconds over and over, with one thing left out each time.
    @MainActor private static func memory(_ g: Game, _ wait: (Double) async -> Void, _ shot: (String) async -> Void) async {
        func say(_ n: String) { print("WEIGHT \(n): \(Weight.line(g)), \(World.standing) worlds"); fflush(stdout) }
        func tidy() { g.day = nil; g.sim.finishedDay = nil; g.celebrate = nil; g.sim.gym.life.choice = nil; g.asking = false; g.facing = false; g.sim.gym.life.show = false; g.panel = nil }
        func on(_ most: Int, _ ok: () -> Bool = { false }) async { for _ in 0..<most where !ok() { for _ in 0..<600 where !ok() { g.sim.tick(0.034) }; await wait(0.01) }; tidy() }
        // lists everything in memory, from outside
        func count(_ n: String) async { print("HEAP \(n)"); fflush(stdout); guard let into = ProcessInfo.processInfo.environment["SHOTS"] else { return }; for _ in 0..<180 where !FileManager.default.fileExists(atPath: "\(into)/heap-\(n).txt") { try? await Task.sleep(for: .seconds(0.5)) } }
        func trial(_ n: String, _ how: String, without: Set<String> = [], still: Bool = false, secs: Double = 14) async {
            tidy(); World.skip = without; g.paused = still; let o = g.world.orbit, was = (o.x, o.z, o.radius, o.alpha); await wait(1.5); let a = Weight.now, c = Weight.chip, t = g.world.tick, from = Date(); var k = 0.0
            while Date().timeIntervalSince(from) < secs { k += 0.05; tidy(); if how == "pan" { o.x = was.0 + 7 * sin(k * 2.1); o.z = was.1 + 6 * cos(k * 1.7) } else if how == "zoom" { o.radius = 15 + 10 * sin(k * 2.4) } else if how == "turn" { o.alpha = was.3 + k }; try? await Task.sleep(for: .seconds(0.05)) }
            let frames = max(1, g.world.tick - t), b = Weight.now, d = Weight.chip; print("TRIAL \(n) \(how)\(still ? " paused" : "")\(without.isEmpty ? "" : " without \(without.sorted().joined(separator: "+"))"): \(a) to \(b) MB, graphics \(c) to \(d) MB, \(frames) frames, \((b - a) * 1000 / frames) KB a frame, \(g.world.crowd) people, \(g.world.nearby) in detail"); fflush(stdout)
            o.x = was.0; o.z = was.1; o.radius = was.2; o.alpha = was.3; World.skip = []; g.paused = false
        }
        say("front menu"); await shot("188-front"); g.start(name: "Test", site: "sandbox"); await wait(1); for _ in 0..<60 where g.busy != nil { await wait(0.5) }; await wait(3); say("empty sandbox"); await shot("189-sandbox"); let s = g.sim, o = g.world.orbit
        // look at every corner, so that everything has been drawn at least once
        let b = Gym.bounds; for r in [30.0, 14, 7] { for u in [0.15, 0.5, 0.85] { for v in [0.2, 0.8] { o.radius = r; o.x = b.x0 + (b.x1 - b.x0) * u; o.z = b.z0 + (b.z1 - b.z0) * v; o.alpha += 1.1; await wait(0.8) } } }; say("seen all of it"); await count("empty")
        await on(16); await wait(4); say("busy"); o.radius = 11; await wait(2); await shot("190-busy"); o.radius = 5; await wait(3); await shot("191-close"); await count("busy"); for how in ["pan", "zoom", "turn"] { await trial("sandbox", how, secs: 25) }
        BuildPanel.last = "Suggested"; g.panel = .build; await wait(4); say("suggested"); await shot("194-suggested"); await wait(8); say("suggested, a while later"); tidy(); await wait(2)
        if let d = NightDef.find("pop_act") { await on(150) { s.gym.minute > 430 && s.gym.minute < d.starts - 100 }; print("SHOT night", s.book(d, day: s.gym.day) ?? "booked"); await on(60) { s.show?.playing == true || s.show?.over == true }; say("pop act on"); g.watchShow(); await wait(6); say("watching"); await shot("192-watching"); await trial("show", "zoom"); await trial("show", "pan"); await count("show") }
        for i in ["local", "arch"] { g.start(name: "", site: i); await wait(1); for _ in 0..<60 where g.busy != nil { await wait(0.5) }; await on(5); await wait(4); say(i) }; await shot("193-last"); await count("end")
    }
    /// Every menu, the lines that appear while something's on, and buying a lot of land at once.
    @MainActor private static func menus(_ g: Game, _ wait: (Double) async -> Void, _ shot: (String) async -> Void) async {
        func ready() async { await wait(1); for _ in 0..<60 where g.busy != nil { await wait(0.5) }; await wait(3) }
        func on(_ most: Int, _ ok: () -> Bool = { false }) async { for _ in 0..<most where !ok() { for _ in 0..<600 where !ok() { g.sim.tick(0.034) }; g.day = nil; g.sim.finishedDay = nil; g.celebrate = nil; g.sim.gym.life.show = false; await wait(0.01) } }
        await shot("20-front"); g.start(name: "Test", site: "arch"); await ready(); await on(16); await wait(3); await shot("20-hud")
        for p in [Panel.build, .team, .gym, .goals, .nights, .money, .wants, .settings] { g.panel = p; await wait(3); await shot("21-\(p.rawValue)") }
        for t in [TownTab.today, .rules] { g.townTab = t; g.panel = .town; await wait(3); await shot("22-\(t)") }; g.panel = nil; await wait(1)
        for k in ["Walls", "Food", "Decor"] { BuildPanel.last = k; g.panel = .build; await wait(3); await shot("23-\(k)"); g.panel = nil; await wait(1) }
        g.begin("bench", wall: false); await wait(2); await shot("24-placing"); g.plan = nil; if let a = g.sim.agents.first { g.pick = .person(a.id); await wait(2); await shot("24-person"); g.pick = nil }; if let w = g.sim.gym.walls.first { g.pick = .wall(w.id); await wait(2); await shot("24-wall"); g.pick = nil }
        g.day = DayBook(day: 3, visitors: 84, joined: 5, left: 1, sends: 212, income: ["Day passes": 1840], spent: ["Wages": 760], happy: 0.74); await wait(2); await shot("25-day"); g.day = nil; g.celebrate = Cheers(title: "One star!", text: "Everybody is talking about this place."); await wait(2); await shot("25-star"); g.celebrate = nil
        g.start(name: "Big", site: "sandbox"); await ready(); let s = g.sim, o = g.world.orbit; s.gym.unlimited = true; o.radius = 34; await wait(2); await shot("26-floors")
        if let d = NightDef.find("pop_act") { await on(150) { s.gym.minute > 430 && s.gym.minute < d.starts - 100 }; print("SHOT night", s.book(d, day: s.gym.day) ?? "booked"); await on(60) { s.show?.playing == true || s.show?.over == true }; await wait(1); await shot("27-on"); await wait(16); await shot("27-later"); s.gym.life.weather[0] = .rain; s.gym.minute = max(s.gym.minute, 1180); await wait(5); await shot("27-wet-evening"); g.panel = .nights; await wait(2); await shot("27-events"); g.panel = nil }
        let l = Set(s.gym.everyPlot.map(\.i)); print("PLOTS \(l.count)"); let from = Date(); g.extend(l); await ready(); print("EXTENDED in \(Date().timeIntervalSince(from)) s"); fflush(stdout); o.home(g.view?.bounds.size ?? .zero); await wait(3); await shot("28-bigger")
    }
    /// The same room at noon and on a wet evening, with everything lit by its own lamps.
    @MainActor static func evening(_ g: Game, _ wait: @escaping (Double) async -> Void, _ shot: @escaping (String) async -> Void) async {
        for (i, site) in ["sandbox", "local"].enumerated() { g.start(name: "Evening", site: site); for _ in 0..<120 where !g.playing || g.world.tick < 30 { await wait(0.5) }; let s = g.sim; s.gym.unlimited = true; g.world.orbit.radius = 20
            s.gym.life.weather[0] = .sunny; s.gym.minute = 720; await wait(4); await shot("30-noon-\(i)"); s.gym.life.weather[0] = .rain; s.gym.minute = 1180; await wait(8); await shot("30-wet-evening-\(i)"); s.gym.minute = 1290; await wait(6); await shot("30-late-\(i)") }
    }
    @MainActor static func run(_ g: Game) async {
        func wait(_ s: Double) async { let t = g.world.tick; try? await Task.sleep(for: .seconds(s)); for _ in 0..<40 where g.world.tick < t + 4 { try? await Task.sleep(for: .seconds(0.5)) } }
        // the picture is taken from outside; wait until it has been, so that each one shows what it says
        let into = ProcessInfo.processInfo.environment["SHOTS"]
        func shot(_ n: String) async { print("SHOT \(n)"); fflush(stdout); guard let into else { await wait(5); return }; for _ in 0..<120 where !FileManager.default.fileExists(atPath: "\(into)/\(n).png") { try? await Task.sleep(for: .seconds(0.5)) }; try? await Task.sleep(for: .seconds(0.7)) }
        if ProcessInfo.processInfo.arguments.contains("local") { await wait(5); await local(g, wait, shot); print("SHOT done"); fflush(stdout); return }
        if ProcessInfo.processInfo.arguments.contains("fun") { await wait(5); await fun(g, wait, shot); print("SHOT done"); fflush(stdout); return }
        if ProcessInfo.processInfo.arguments.contains("extras") { await wait(5); await extras(g, wait, shot); print("SHOT done"); fflush(stdout); return }
        if ProcessInfo.processInfo.arguments.contains("town") { await wait(5); await town(g, wait, shot); print("SHOT done"); fflush(stdout); return }
        if ProcessInfo.processInfo.arguments.contains("rex") { await wait(5); await rex(g, wait, shot); print("SHOT done"); fflush(stdout); return }
        if ProcessInfo.processInfo.arguments.contains("gigs") { await wait(5); await gigs(g, wait, shot); print("SHOT done"); fflush(stdout); return }
        if ProcessInfo.processInfo.arguments.contains("menus") { await wait(5); await menus(g, wait, shot); print("SHOT done"); fflush(stdout); return }
        if ProcessInfo.processInfo.arguments.contains("evening") { await wait(5); await evening(g, wait, shot); print("SHOT done"); fflush(stdout); return }
        if ProcessInfo.processInfo.arguments.contains("memory") { await wait(5); await memory(g, wait, shot); print("SHOT done"); fflush(stdout); return }
        if ProcessInfo.processInfo.arguments.contains("sites") { await wait(5); await sites(g, wait, shot); print("SHOT done"); fflush(stdout); return }
        if ProcessInfo.processInfo.arguments.contains("rooms") { await wait(5); await rooms(g, wait, shot); print("SHOT done"); fflush(stdout); return }
        if ProcessInfo.processInfo.arguments.contains("havoc") { await wait(5); await havoc(g, wait, shot); print("SHOT done"); fflush(stdout); return }
        if ProcessInfo.processInfo.arguments.contains("play") { await wait(5); await play(g, wait, shot); print("SHOT done"); fflush(stdout); return }
        let o = g.world.orbit; await wait(5); await shot("01-front"); g.start(name: "The Railway Arch"); await wait(4); await shot("02-morning")
        // most of a day at once, so that there are people to look at
        for _ in 0..<16 { for _ in 0..<600 { g.sim.tick(0.034) }; await wait(0.02) }; g.day = nil; g.sim.finishedDay = nil; await wait(3); await shot("03-busy")
        let up = { g.sim.agents.first { $0.climb != nil } }
        if let a = up() ?? g.sim.agents.first { o.x = a.x; o.z = a.z; o.radius = 13; await wait(3); await shot("04-wall"); g.pick = .person(a.id); await wait(1); await shot("05-person"); g.pick = nil }
        if let a = up() { o.x = a.x; o.z = a.z; o.radius = 5; o.beta = 1.3; await wait(3); await shot("06-climber"); await shot("07-climber") }
        if let w = g.sim.gym.objects.first(where: { $0.type.contains("desk") }) { let p = w.place.size; o.x = Double(w.x) + p.w / 2; o.z = Double(w.z) + p.d / 2; o.radius = 7; o.beta = 1.15; await wait(3); await shot("08-desk") }
        o.x = 12.5; o.z = 11; o.radius = 9; o.beta = 1.2; o.alpha = 1.9; await wait(3); await shot("09-mats"); o.x = 30; o.z = 32; o.radius = 24; o.beta = 1.2; await wait(3); await shot("09-street")
        o.home(g.view?.bounds.size ?? .zero); await wait(2)
        for p in [Panel.build, .team, .gym, .wants, .goals, .money, .nights, .settings] { g.panel = p; await wait(3); await shot("10-\(p.rawValue)") }; g.panel = nil
        g.begin("bench", wall: false); await wait(2); await shot("11-placing"); g.plan = nil
        if let w = g.sim.gym.walls.first { g.pick = .wall(w.id); await wait(1); await shot("12-wallcard"); g.pick = nil }
        for k in 1...3 { o.alpha += .pi / 2; await wait(2.5); await shot("13-side\(k)") }
        print("SHOT done"); fflush(stdout)
    }
    /// Floors, inside walls, a whole room and an extension out the back.
    @MainActor private static func rooms(_ g: Game, _ wait: (Double) async -> Void, _ shot: (String) async -> Void) async {
        func settled() async { for _ in 0..<80 where g.busy != nil { try? await Task.sleep(for: .seconds(0.5)) }; await wait(3) }
        let o = g.world.orbit; g.start(name: "The Railway Arch"); await wait(4); g.sim.gym.unlimited = true; BuildPanel.last = "Rooms"; g.panel = .build; await wait(3); await shot("150-menu"); g.panel = nil
        _ = g.sim.lay("oak", x0: 9, z0: 20, x1: 14, z1: 26); _ = g.sim.lay("check", x0: 18, z0: 20, x1: 22, z1: 25); _ = g.sim.draw(Edge.line((19, 20), (22, 20), .window), .window); _ = g.sim.draw(Edge.line((17, 20), (19, 20), .door), .door); o.x = 16; o.z = 21; o.radius = 20; o.beta = 0.9; await wait(4); await shot("151-floors")
        g.draw(.part(.wall)); g.sketch?.a = (12, 16); g.sketch?.b = (17, 16); await wait(3); await shot("152-drawing"); g.sketch = nil
        if let r = Content.shared.rooms.first(where: { $0.id == "bp_social" }) { g.draw(.room(r)); g.aim(15, 17); await wait(3); await shot("153-room"); g.placeRoom(); g.sketch = nil }
        g.panel = nil; if let p = g.sim.gym.forSale.last { g.extend(p.i) }; await settled(); let q = g.world.orbit; q.x = 19; q.z = 8; q.radius = 20; q.beta = 1.1; q.alpha = 5.4; await wait(4); await shot("154-extension"); q.alpha = 1.6; q.radius = 14; await wait(4); await shot("155-inside")
        for p in [Panel.build, .team, .gym, .nights, .goals, .settings] { if p == .build { BuildPanel.last = "Suggested" }; g.panel = p; await wait(4); await shot("170-\(p.rawValue)") }; g.panel = nil; await wait(2); await shot("171-screen"); if let t = g.sim.gym.team.first, let a = g.sim.agents.first(where: { $0.worker == t.id }) { g.pick = .person(a.id); await wait(3); await shot("172-person"); g.pick = nil; await wait(1) }
        // the same gym as pixel art
        g.pixel = true; q.home(g.view?.bounds.size ?? .zero); await wait(5); await shot("160-pixel"); q.x = 14; q.z = 16; q.radius = 16; await wait(4); await shot("161-pixelnear"); g.panel = .build; await wait(3); await shot("162-pixelmenu"); g.panel = nil; q.alpha += .pi / 2; g.sim.gym.minute = 1290; await wait(4); await shot("163-pixelnight"); g.quit(); await wait(3); await shot("164-pixelfront"); g.pixel = false
    }
    /// The second building: as you find it, then with its roof up and its ropes busy.
    @MainActor private static func local(_ g: Game, _ wait: (Double) async -> Void, _ shot: (String) async -> Void) async {
        func settled() async { for _ in 0..<80 where g.busy != nil { try? await Task.sleep(for: .seconds(0.5)) }; await wait(3) }
        g.start(name: "", site: "local"); await settled(); await shot("20-local"); g.panel = .grow; await wait(2); await shot("21-grow"); g.panel = nil; await wait(1)
        g.sim.gym.unlimited = true; for c in Content.shared.courses { for u in c.gives { g.sim.gym.unlocks.append(u) } }; g.raise(); await settled(); await shot("22-raised")
        for (t, wall, wide) in [("r_vertical", true, 6), ("r_auto8", true, 5), ("rope_store", false, 0)] { put(g.sim, t, wall, wide) }
        BuildPanel.last = "Ropes"; g.panel = .build; await wait(3); await shot("23-ropes"); g.panel = nil
        func roped() -> Agent? { g.sim.agents.first { a in guard let c = a.climb else { return false }; return c.kind == .top && !c.phase.grounded && c.step > 6 } }
        for _ in 0..<60 { for _ in 0..<600 where roped() == nil { g.sim.tick(0.034) }; await wait(0.02); if roped() != nil { break } }; g.day = nil; g.sim.finishedDay = nil; g.celebrate = nil; g.paused = false; await wait(2); await shot("24-busy"); let o = g.world.orbit
        if let a = roped() ?? g.sim.agents.first(where: { $0.climb != nil }) {
            o.x = a.x; o.z = a.z; o.radius = 13; o.beta = 1.2; await wait(3); await shot("25-roped"); o.radius = 6; await wait(2); await shot("26-near")
            if let c = a.climb, let b = g.sim.agents.first(where: { $0.belays === c }) { o.x = b.x; o.z = b.z; o.radius = 4.5; o.beta = 1.35; await wait(2); await shot("27-belayer") }
        }
        o.home(g.view?.bounds.size ?? .zero); for k in 1...3 { o.alpha += .pi / 2; await wait(2.5); await shot("28-side\(k)") }
        // the training corner, in place of the rope walls
        for w in g.sim.gym.walls where w.def.roped { g.sim.sell(w.id) }
        for (t, wide) in [("t_kilter", 4), ("t_board", 3), ("t_campus", 2)] { put(g.sim, t, true, wide) }
        BuildPanel.last = "Training"; g.panel = .build; await wait(3); await shot("30-training"); g.panel = nil
        for (k, t) in ["t_kilter", "t_board", "t_campus"].enumerated() {
            guard let w = g.sim.gym.walls.first(where: { $0.type == t }) else { continue }; if t == "t_kilter" { g.sim.hold(w.id, at: 45) }
            func busy() -> Agent? { g.sim.agents.first { $0.climb?.wall == w.id && $0.climb?.phase.grounded == false } }
            for _ in 0..<40 { for _ in 0..<600 where busy() == nil { g.sim.tick(0.034) }; await wait(0.02); if busy() != nil { break } }; g.day = nil; g.sim.finishedDay = nil; g.celebrate = nil
            let p = w.frame.stand(Double(w.width) / 2, 1.5); o.x = p.x; o.z = p.z; o.radius = 9; o.beta = 1.2; o.alpha = -.pi / 2 - w.frame.facing; await wait(3); await shot("\(31 + k)-\(t)")
            if t == "t_kilter" { g.pick = .wall(w.id); await wait(2); await shot("34-angles"); g.pick = nil }
        }
    }
    /// Foam, airbag, pool and projector, with people on them.
    @MainActor private static func fun(_ g: Game, _ wait: (Double) async -> Void, _ shot: (String) async -> Void) async {
        func settled() async { for _ in 0..<80 where g.busy != nil { try? await Task.sleep(for: .seconds(0.5)) }; await wait(3) }
        g.start(name: "", site: "local"); await settled(); g.sim.gym.unlimited = true; for c in Content.shared.courses { for u in c.gives { g.sim.gym.unlocks.append(u) } }; g.raise(); await settled()
        for w in g.sim.gym.walls { g.sim.sell(w.id) }; let kinds: [(String, Int)] = [("b_pool", 8), ("b_bag", 8), ("b_pit", 7), ("b_game", 5)]; for (t, wide) in kinds { put(g.sim, t, true, wide) }; await wait(3)
        let o = g.world.orbit; func look(_ w: PlacedWall, _ out: Double, _ far: Double) { let p = w.frame.stand(Double(w.width) / 2, out); o.x = p.x; o.z = p.z; o.radius = far; o.beta = 1.15; o.alpha = -.pi / 2 - w.frame.facing }
        await shot("40-all"); for (k, q) in kinds.enumerated() { if let w = g.sim.gym.walls.first(where: { $0.type == q.0 }) { look(w, 1.2, 12); await wait(2.5); await shot("\(41 + k)-\(q.0)") } }
        BuildPanel.last = "Walls"; g.panel = .build; await wait(3); await shot("45-menu"); g.panel = nil
        func falling() -> Agent? { g.sim.agents.first { $0.climb?.drops == true } }; g.paused = true
        for k in 0..<4 { for _ in 0..<30 { for _ in 0..<400 where falling() == nil { g.sim.tick(0.034) }; await wait(0.02); if falling() != nil { break } }; g.day = nil; g.sim.finishedDay = nil; g.celebrate = nil
            if let a = falling(), let c = a.climb, let w = g.sim.gym.walls.first(where: { $0.id == c.wall }) { look(w, 1.2, 9); g.paused = false; await wait(1.5); await shot("\(46 + k)-\(w.type)-drop"); for _ in 0..<400 where falling() != nil { g.sim.tick(0.034) }; g.paused = true } }
        for w in g.sim.gym.walls { g.sim.sell(w.id) }; for (t, wide) in [("r_ice", 8), ("r_crack", 6)] { put(g.sim, t, true, wide) }; await wait(2)
        for (k, t) in ["r_ice", "r_crack"].enumerated() { func up() -> Agent? { g.sim.agents.first { $0.climb?.frame.def.id == t && $0.climb?.phase == .move && ($0.climb?.step ?? 0) > 5 } }
            for _ in 0..<40 { for _ in 0..<400 where up() == nil { g.sim.tick(0.034) }; await wait(0.02); if up() != nil { break } }; g.day = nil; g.sim.finishedDay = nil; g.celebrate = nil
            if let w = g.sim.gym.walls.first(where: { $0.type == t }) { look(w, 1.2, 13); g.paused = false; await wait(1.5); await shot("\(50 + 2 * k)-\(t)"); if let a = up() { o.x = a.x; o.z = a.z; o.radius = 5; await wait(1.5); await shot("\(51 + 2 * k)-\(t)-close") }; g.paused = true } }
        g.paused = false
    }
    /// Everything there is besides climbing, with people making use of it.
    @MainActor private static func extras(_ g: Game, _ wait: (Double) async -> Void, _ shot: (String) async -> Void) async {
        func settled() async { for _ in 0..<80 where g.busy != nil { try? await Task.sleep(for: .seconds(0.5)) }; await wait(3) }
        g.start(name: "", site: "local"); await settled(); g.sim.gym.unlimited = true; g.sim.gym.unlocks += Content.shared.improvements.map(\.id); g.sim.give(40); g.panel = .goals; await wait(3); await shot("60-goals"); g.panel = nil
        for p in Content.shared.prizes { _ = g.sim.claim(p) }
        let kinds = ["slide", "yoga", "bleacher", "softplay", "spa_change", "sauna", "spa_lounger", "cold_plunge", "taproom", "cowork", "recovery", "old_boulder", "washer", "neon", "mural", "trophy", "reef", "gold_biner", "kiosk", "mirrorball", "gym_cat"]
        for t in kinds where !put(g.sim, t, false, 0) { print("no room for \(t)") }; g.sim.gym.yoga = true; await wait(4); let o = g.world.orbit; await shot("61-all")
        BuildPanel.last = "Comforts"; g.panel = .build; await wait(3); await shot("62-menu"); g.panel = nil
        for (k, t) in kinds.enumerated() { guard let q = g.sim.gym.objects.first(where: { $0.type == t }) else { continue }; let used = !q.def.spots.isEmpty
            func here() -> Bool { g.sim.agents.contains { $0.hold?.hasPrefix("\(q.id)/") == true && !$0.hidden && $0.speed < 0.02 } }
            g.paused = true; if used { for _ in 0..<20 { for _ in 0..<400 where !here() { g.sim.tick(0.034) }; await wait(0.02); if here() { break } } }; g.day = nil; g.sim.finishedDay = nil; g.celebrate = nil
            let p = q.place.size, turn = Placement.yaw(q.rot); o.x = Double(q.x) + p.w / 2; o.z = Double(q.z) + p.d / 2; o.radius = 3 + 1.5 * max(p.w, p.d); o.beta = 1.15; o.alpha = .pi / 2 - turn + 0.35; g.paused = false; await wait(1.5); await shot("\(63 + k)-\(t)") }
    }
    /// The weather, sponsors, animals, a leak, a decision and an awards night.
    @MainActor private static func town(_ g: Game, _ wait: (Double) async -> Void, _ shot: (String) async -> Void) async {
        func settled() async { for _ in 0..<80 where g.busy != nil { try? await Task.sleep(for: .seconds(0.5)) }; await wait(3) }
        g.start(name: "", site: "local"); await settled(); g.sim.gym.unlimited = true; for c in Content.shared.courses { for u in c.gives { g.sim.gym.unlocks.append(u) } }; g.raise(); await settled(); let o = g.world.orbit, s = g.sim
        for w in s.gym.walls.suffix(1) { s.sell(w.id) }; put(s, "r_ice", true, 8); s.gym.grade = 4; for b in ["southface", "tamebull", "pretzl"] { s.gym.life.offers.append(Offer(brand: b, until: 9)) }; _ = s.sign("southface"); _ = s.sign("tamebull"); s.gym.life.cat = Cat(name: "Smear", since: 0, x: 12, z: 26); s.gym.life.lamb = 30; s.gym.life.penguin = 30; s.gym.life.leak = Leak(x: 16, z: 26, since: 0, worse: 1, bucket: true)
        for _ in 0..<12 { for _ in 0..<600 { s.tick(0.034) }; await wait(0.02) }; g.day = nil; s.finishedDay = nil; g.celebrate = nil; s.gym.life.choice = nil
        for w in [Weather.rain, .snow, .frost, .sunny] { s.gym.life.weather[0] = w; await wait(5); await shot("70-\(w.rawValue)"); if w == .rain || w == .snow { o.x = 14; o.z = 34; o.radius = 13; o.beta = 1.25; await wait(3); await shot("71-\(w.rawValue)-street"); o.home(g.view?.bounds.size ?? .zero); await wait(1) } }
        o.x = 14; o.z = 26; o.radius = 7; o.beta = 1.15; await wait(2); await shot("72-leak-cat-lamb")
        if let w = s.gym.walls.first(where: { $0.type == "r_ice" }) { let p = w.frame.stand(4, 2); o.x = p.x; o.z = p.z; o.radius = 9; o.alpha = -.pi / 2 - w.frame.facing; await wait(3); await shot("73-penguin") }
        o.home(g.view?.bounds.size ?? .zero); g.panel = .town; for (n, t) in [("today", TownTab.today), ("talk", .talk), ("sponsors", .sponsors), ("rules", .rules), ("rivals", .rivals), ("regulars", .regulars)] { g.townTab = t; await wait(2); await shot("74-\(n)") }; g.panel = nil
        s.raiseChoice("mystery"); await wait(2); await shot("75-asking"); g.ask(); await wait(2); await shot("76-choice"); if let k = s.gym.life.choice?.options.first?.key { g.decide(k) }; s.parties.append((o.x, o.z)); await wait(1); await shot("77-after")
        s.gym.life.awards = [AwardNight(day: 14, season: "Spring", results: Papers.awards.enumerated().map { i, a in Award(id: a.id, list: [AwardEntry(name: i < 2 ? s.gym.name : "Slab Happy", score: 0.9, you: i < 2), AwardEntry(name: i < 2 ? "Slab Happy" : s.gym.name, score: 0.7, you: i >= 2)]) }, biners: 2, money: 800)]; s.gym.life.show = true; await wait(2); await shot("78-awards"); s.gym.life.show = false
    }
    /// Cheering, the mirrorball, dressing up, a pigeon, a golden hold, somebody in mid-air, and the scrapbook.
    @MainActor private static func play(_ g: Game, _ wait: (Double) async -> Void, _ shot: (String) async -> Void) async {
        g.start(name: "The Railway Arch"); await wait(4); let o = g.world.orbit, s = g.sim; s.gym.unlimited = true; func tidy() { g.day = nil; s.finishedDay = nil; g.celebrate = nil; s.gym.life.choice = nil }
        g.paused = true; for _ in 0..<12 { for _ in 0..<600 { s.tick(0.034) }; await wait(0.02) }; tidy()
        for (k, t) in ["neon", "hats", "tash"].enumerated() { s.surprise(t); await wait(2); o.home(g.view?.bounds.size ?? .zero); await wait(2); await shot("80-\(t)"); if let a = s.agents.filter({ !$0.hidden && $0.person != nil && $0.climb == nil }).dropFirst(k).first { o.x = a.x; o.z = a.z; o.radius = 4.5; o.beta = 1.35; o.alpha = .pi / 2 - a.yaw; await wait(3); await shot("81-\(t)-close") } }
        s.gym.life.fun.surprise = nil; s.surprise("trip"); for _ in 0..<5 { for _ in 0..<300 { s.tick(0.034) }; await wait(0.02) }; tidy(); let d = Gym.door.inside; o.x = d.x; o.z = d.z; o.radius = 12; o.beta = 1.15; await wait(3); await shot("82-school")
        s.sendPigeon(); s.hideGold(); g.paused = false; await wait(4); if let p = s.pigeon { o.x = p.at.x; o.z = p.at.z; o.radius = 7; o.beta = 1.15; await wait(3); await shot("83-pigeon") }; if let q = s.gold { o.x = q.at.x; o.z = q.at.z; o.radius = 6; o.beta = 1.3; o.alpha = atan2(q.out.z, q.out.x); await wait(3); await shot("84-gold") }
        g.paused = true; for _ in 0..<60 { for _ in 0..<400 where s.shaky.isEmpty { s.tick(0.034) }; await wait(0.02); if !s.shaky.isEmpty { break } }; tidy(); if let a = s.shaky.first { o.x = a.x; o.z = a.z; o.radius = 9; o.beta = 1.2; await wait(2); await shot("85-cheer"); g.paused = false; g.cheer(a.id); await wait(1); await shot("86-cheered") }
        s.goOff(); await wait(4); o.home(g.view?.bounds.size ?? .zero); await wait(3); await shot("87-party"); o.radius = 14; o.beta = 1.25; await wait(2); await shot("88-party-close")
        if let a = s.agents.first(where: { s.cannotLift($0) == nil }) { o.x = a.x; o.z = a.z; o.radius = 7; await wait(2); s.pickUp(a); await wait(1.5); await shot("89-carried"); s.putDown(a); await wait(1); await shot("90-down") }
        g.townTab = .photos; g.panel = .town; await wait(3); await shot("91-photos"); g.townTab = .today; await wait(1); await shot("92-buzz"); g.panel = nil
    }
    /// Each disaster, close up and with the question it asks.
    @MainActor private static func havoc(_ g: Game, _ wait: (Double) async -> Void, _ shot: (String) async -> Void) async {
        g.start(name: "The Railway Arch"); await wait(4); let o = g.world.orbit, s = g.sim; s.gym.unlimited = true; func tidy() { g.day = nil; s.finishedDay = nil; g.celebrate = nil; s.gym.life.choice = nil; g.asking = false }
        func run(_ t: Double) async { g.paused = true; for _ in 0..<Int(t / 6.8) + 1 { for _ in 0..<200 { s.tick(0.034) }; await wait(0.02) }; tidy() }
        func look(_ x: Double, _ z: Double, _ r: Double, _ b: Double, _ a: Double = -1.2) { o.follow = nil; o.x = x; o.z = z; o.radius = r; o.beta = b; o.alpha = a }
        for (n, d) in Disaster.ready.filter({ $0 != .rex }).enumerated() {
            for _ in 0..<40 { if s.notNow(d) == nil, s.visitorsNow > 4 { break }; await run(60) }; for i in s.gym.objects.indices { s.gym.objects[i].broken = false }; for w in s.gym.walls where w.routes.contains(where: { $0.broken != nil }) { s.newRoutes(w.id, by: nil, quiet: true) }
            print("SHOT trouble", d.rawValue, s.setOff(d) ?? "started"); await run(d == .holds ? 17 : d == .nado ? 13 : 36); guard let t = s.trouble else { continue }; g.facing = false; look(t.x, t.z, 9, 1.15); g.paused = false; await wait(1.5); g.facing = false; await wait(1.5); await shot("\(100 + n * 4)-\(d.rawValue)"); look(t.x, t.z, 4.5, 1.25, 1.9); await wait(2); await shot("\(101 + n * 4)-\(d.rawValue)-close")
            for _ in 0..<40 where s.crisis == nil { await run(6) }; if s.crisis != nil { g.face(); await wait(2); await shot("\(102 + n * 4)-\(d.rawValue)-card"); g.settle(0); if d == .stink { await run(16); if let a = s.agents.first(where: { $0.part == "suit" }) { look(a.x, a.z, 5, 1.25); g.paused = false; await wait(2); await shot("\(103 + n * 4)-stink-crew") } } }; for _ in 0..<40 where s.trouble != nil { await run(20) }
        }
        g.panel = .settings; await wait(2); await shot("119-buttons"); g.panel = nil
    }
    /// The T. rex from the road to the back of a lorry.
    @MainActor private static func rex(_ g: Game, _ wait: (Double) async -> Void, _ shot: (String) async -> Void) async {
        g.start(name: "The Railway Arch"); await wait(4); let o = g.world.orbit, s = g.sim; s.gym.unlimited = true; func tidy() { g.day = nil; s.finishedDay = nil; g.celebrate = nil; s.gym.life.choice = nil; g.asking = false; g.facing = false }
        func until(_ most: Double, _ ok: () -> Bool) async { g.paused = true; var t = 0.0; while t < most, !ok() { for _ in 0..<300 where !ok() { s.tick(0.034); t += 0.034 }; await wait(0.004) }; tidy() }
        func see(_ x: Double, _ z: Double, _ y: Double, _ r: Double, _ b: Double, _ a: Double, _ name: String, _ secs: Double = 0.9) async { o.follow = nil; o.x = x; o.z = z; o.radius = r; o.beta = b; o.alpha = a; _ = y; g.paused = true; await wait(1.4); g.paused = false; await wait(secs); tidy(); await shot(name) }
        for _ in 0..<30 { if s.notNow(.rex) == nil, s.visitorsNow > 7 { break }; await until(60) { false } }; print("SHOT trouble", s.setOff(.rex) ?? "started"); guard let r = s.trouble?.rex else { return }; await wait(2)
        await until(9) { r.speed > 4 }; await see(r.x - 3, r.z, 1, 9, 1.2, -0.9, "120-road"); await until(30) { r.act == .roar }; await see(r.x, r.z - 2, 1, 7, 1.25, -1.1, "121-roar"); await until(30) { r.duck > 0.6 }; await see(r.x, r.z - 1, 1, 7, 1.15, -1.2, "122-door", 0.4)
        await until(40) { s.crisis != nil }; g.face(); await wait(2); await shot("123-card"); g.facing = false; await until(60) { r.act == .gulp }; await see(r.x + sin(r.yaw) * 1.5, r.z + cos(r.yaw) * 1.5, 2, 6, 1.35, atan2(cos(r.yaw), sin(r.yaw)) + 0.8, "124-gulp", 0.5)
        await until(60) { r.act == .bite && r.actT > 0.3 }; await see(r.x + sin(r.yaw) * 1.5, r.z + cos(r.yaw) * 1.5, 2, 6, 1.2, atan2(cos(r.yaw), sin(r.yaw)) + 2.4, "125-bite", 0.6); if s.crisis != nil { g.settle(0) }
        await until(60) { r.lorry.map { $0.v == 0 } ?? false }; if let l = r.lorry { await see(l.x + 2, l.z - 1, 1, 11, 1.15, 0.9, "126-lorry") }; await until(60) { r.darts.count > 2 }; await see(r.x, r.z, 1, 7, 1.2, atan2(cos(r.yaw), sin(r.yaw)) + 0.9, "127-darts", 0.3)
        await until(90) { r.stage == .haul && r.z > 30 }; await see(r.x, r.z + 2, 1, 9, 1.1, -0.6, "128-haul"); await until(90) { r.stage == .load }; await until(6) { false }; await see(r.x - 2, r.z + 1, 1, 10, 1.1, 0.9, "129-ramp"); await until(120) { r.stage == .away }; await see(r.x, r.z, 1, 11, 1.15, 0.9, "130-away")
        await until(60) { s.trouble == nil }; if let w = s.brokenWalls.first { await see(Double(w.x) + 1, Double(w.z) + 1, 1, 7, 1.2, 1.2, "131-holes") }
    }
    /// The big nights: a band, a well-known climber, a competition and a speed knock-out, and the menu they're booked from.
    @MainActor private static func gigs(_ g: Game, _ wait: (Double) async -> Void, _ shot: (String) async -> Void) async {
        g.start(name: "The Railway Arch"); await wait(4); let o = g.world.orbit, s = g.sim; s.gym.unlimited = true; for c in Content.shared.courses { s.gym.unlocks += c.gives }; for q in Content.shared.grades { s.gym.unlocks += q.gives }; s.gym.grade = 5
        func tidy() { g.day = nil; s.finishedDay = nil; g.celebrate = nil; s.gym.life.choice = nil; g.asking = false; g.facing = false; s.gym.life.show = false }
        func until(_ most: Double, _ ok: () -> Bool) async { g.paused = true; var t = 0.0; while t < most, !ok() { for _ in 0..<400 where !ok() { s.tick(0.034); t += 0.034 }; await wait(0.004) }; tidy() }
        await wait(3); await shot("132-opening-day"); o.follow = nil; o.x = Gym.door.outside.x; o.z = Gym.door.outside.z; o.radius = 9; o.beta = 1.3; await wait(2); await shot("133-balloons")
        g.panel = .nights; await wait(2); await shot("134-menu"); g.panel = nil
        let nights: [(String, String, String?, Double)] = [("pop_act", "songs", "squirrels", 9), ("guest_topbo", "photos", nil, 8), ("bloc_local", "podium", nil, 12), ("speed_night", "race", nil, 4)]
        for (n, q) in nights.enumerated() { guard let d = NightDef.find(q.0) else { continue }; await until(1500) { s.gym.minute > 430 && s.gym.minute < d.starts - 100 }; s.nextAct = q.2; print("SHOT night", s.book(d, day: s.gym.day) ?? "booked"); await until(1200) { s.show?.phase == q.1 || s.show?.over == true }; await until(q.3) { false }; if s.show?.playing == true { await wait(4) }
            g.watchShow(); g.paused = false; await wait(2.5); await shot("\(135 + n * 3)-\(q.0)"); if let S = s.show, let v = S.venue { let p = v.at(0, 0.3); o.x = p.x; o.z = p.z; o.radius = 5.5; o.beta = 1.25; o.alpha = atan2(v.nz, v.nx) - 0.3; await wait(2.5); await shot("\(136 + n * 3)-\(q.0)-close") }; if n == 0 { g.panel = .nights; await wait(1.5); await shot("137-on-now"); g.panel = nil }; await until(400) { s.show == nil } }
    }
    @discardableResult private static func put(_ s: Sim, _ t: String, _ wall: Bool, _ wide: Int) -> Bool {
        let b = Gym.bounds
        for r in [0, 1, 3, 2] { for z in Int(b.z0)..<Int(b.z1) { for x in Int(b.x0)..<Int(b.x1) where s.gym.objection(type: t, wall: wall, width: wide, x: x, z: z, rot: r) == nil { return s.build(type: t, wall: wall, width: wide, color: "#8b9096", x: x, z: z, rot: r) != nil } } }
        return false
    }
}
#endif
