import XCTest
import Foundation
@testable import GymCore

final class PlayTests: XCTestCase {
    override class func setUp() { let u = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("../Data/content.json"); try! Content.load(Data(contentsOf: u)); Life.opening = .rain }

    func testRoutesCanBeClimbed() {
        var d = Dice(5), bad = 0, moves = 0, n = 0
        for def in Content.shared.walls { for w in def.widths { let shape = WallShape(def, width: Double(w)); var id = 0
            for r in RouteSetter.setWall(def, width: w, setter: "x", skill: 0.6, day: 0, palette: 11, mix: [3, 3, 2, 1, 0.5], dice: &d, id: { id += 1; return id }) { n += 1; var at = r.start; let rungs = def.style == "rungs"; XCTAssertTrue(at.prefix(rungs ? 2 : 4).allSatisfy { $0 >= 0 }, r.name); XCTAssertTrue(rungs || r.holds[r.moves.last!.hold].s > shape.length - 1.1, "\(def.id) stops short at \(r.holds[r.moves.last!.hold].s) of \(shape.length)")
                for h in r.holds { XCTAssertTrue(h.u > 0 && h.u < Double(w) && h.s > 0 && h.s < shape.length) }
                for m in r.moves { at[m.limb] = m.hold; moves += 1; if rungs { continue }; let p = at.map { shape.point(r.holds[$0].u, r.holds[$0].s) }, hands = (p[0] + p[1]) / 2, feet = min(p[2].y, p[3].y); if (p[0] - p[1]).length > 1.5 || hands.y - feet > 2.05 { bad += 1 } } } } }
        print("routes", n, "moves", moves, "too far", bad); XCTAssertLessThan(Double(bad), Double(moves) * 0.02)
    }
    /// Up the ice: the points of the axes and the spikes on the boots are in it whenever they're meant to be, and nobody's face is.
    func testAxesBite() {
        let folk = PlayTests.pack("people"), def = Content.wall("r_ice"); var d = Dice(3), tips: [Double] = [], toes: [Double] = [], close = 9.0, jump = 0.0, topped = 0
        for (n, who) in [0, 2, 11, 15, 27].enumerated() { let h = folk.head.people![who]; var w = PlacedWall(id: 1, type: "r_ice", x: 4, z: 6, rot: n & 3, width: 6, color: "", bought: 0), id = 0; w.routes = RouteSetter.setWall(def, width: 6, setter: "", skill: 1, day: 0, palette: 11, mix: [2, 2, 2, 1, 1], dice: &d, id: { id += 1; return id }); let f = w.frame
            func deep(_ p: V3) -> Double { let q = f.inside(p); var best = (9.0, 0.0); for k in -6...6 { let s = clamp(q.y + Double(k) * 0.05, 0.01, f.shape.length); let l = (f.point(clamp(q.x, 0.02, 5.98), s) - p).length; if l < best.0 { best = (l, s) } }; let at = f.point(clamp(q.x, 0.02, 5.98), best.1); return (p - at).dot(f.outward(q.x, best.1)) - Rock.ice(q.x, best.1) }
            let c = Climb(wall: w, route: w.routes[n % w.routes.count], ability: 30), p = ClimbPose(Body(h), c, seed: n), work = RopeWork(), a = Agent(id: 1, name: "", look: "", x: 0, z: 0); a.climb = c; c.climber = 1; c.go(.chalkup, 1); var t = 0.0, last: Posed?
            while t < 200, !c.over { t += 1.0 / 60; c.tick(1.0 / 60, chalk: false, &d); if c.over { break }; let o = p.pose(t, 1.0 / 60), A = Posed(h, o.pose, at: o.root, yaw: o.yaw); work.update([a], { _ in RopeWork.Body(A, climbing: true, hand: 0, axes: p.axes ? p.swing : nil, lid: 1) }, dt: 1.0 / 60)
                if let l = last, !c.phase.grounded, c.phase != .mount { for b in [5, 9, 13, 16, 19] { jump = max(jump, (A.p[b] - l.p[b]).length * 60) } }; last = A; guard c.phase == .pause && c.t > 0.1 || c.phase == .move && c.t > c.dur * 0.3 && c.t < c.dur * 0.9 else { continue }; let limb = c.phase == .move ? c.route.moves[c.step].limb : -1
                for i in 0..<2 where i != limb { let g = work.gear["1:axe\(i)"]!, tip = g.turn(F3(0, 0.4, 0.192)) + g.at; tips.append(deep(V3(Double(tip.x), Double(tip.y), -Double(tip.z)))) }
                for i in 0..<2 where i + 2 != limb { let g = work.gear["1:spikes\(i)"]!, tip = g.turn(F3(0, -0.013, 0.172)) + g.at; toes.append(deep(V3(Double(tip.x), Double(tip.y), -Double(tip.z)))) }
                close = min(close, deep(A.p[5] + (A.p[5] - A.p[4]).unit * 0.1)) }; if c.topped { topped += 1 } }
        tips.sort(); toes.sort(); func at(_ l: [Double], _ k: Double) -> String { String(format: "%.3f", l[Int(Double(l.count - 1) * k)]) }
        print("axes", [0.02, 0.1, 0.5, 0.9, 0.98].map { at(tips, $0) }, "toes", [0.02, 0.1, 0.5, 0.9, 0.98].map { at(toes, $0) }, "faces", close, "fastest", jump, "topped", topped)
        XCTAssertLessThan(tips[tips.count * 98 / 100], 0.004); XCTAssertGreaterThan(tips[tips.count / 50], -0.075); XCTAssertLessThan(toes[toes.count * 98 / 100], 0.02); XCTAssertGreaterThan(toes[toes.count / 50], -0.05); XCTAssertGreaterThan(close, 0.1); XCTAssertGreaterThan(topped, 2)
    }
    func testStartingGymMakesSense() {
        let g = Gym.arch(seed: 3, name: "Test"); let nav = Nav(36, 36); g.layOut(nav); let d = Gym.door; XCTAssertNotNil(nav.path(d.outside.x, d.outside.z, d.inside.x, d.inside.z))
        for w in g.walls { XCTAssertFalse(w.routes.isEmpty); let p = w.frame.stand(1); XCTAssertNotNil(nav.path(d.outside.x, d.outside.z, p.x, p.z)) }
        for o in g.objects { for i in o.def.spots.indices { let s = o.spot(i); let p = nav.path(d.inside.x, d.inside.z, s.x, s.z); XCTAssertNotNil(p, o.type); XCTAssertLessThan(hypot(p!.last!.0 - s.x, p!.last!.1 - s.z), 1.3, o.type) } }
        for z in stride(from: 31, through: 24, by: -1) { print((8..<24).flatMap { x in [0, 0.5].map { nav.open(Double(x) + $0 + 0.1, Double(z) + 0.1) ? "." : "#" } }.joined()) }
    }
    /// Plays like a sensible person would, and says how it went.
    func play(seed: Int, days: Int, careful: Bool = true) -> Sim {
        let s = Sim(Gym.arch(seed: seed, name: "Test")); var lost: [String: Int] = [:], day = -1, seen: [Int: (Double, Double, Double)] = [:], list = ["fountain", "bench", "vending", "stretch_mat", "toilet", "first_aid", "sofa", "sink", "lockers", "plant"]
        func put(_ t: String, wall: Bool, width: Int = 0) -> Bool { let b = Gym.bounds; for rot in [0, 1, 3, 2] { for z in Int(b.z0)..<Int(b.z1) { for x in Int(b.x0)..<Int(b.x1) where s.gym.objection(type: t, wall: wall, width: width, x: x, z: z, rot: rot) == nil { return s.build(type: t, wall: wall, width: width, color: "#8b9096", x: x, z: z, rot: rot) != nil } } }; return false }
        while s.gym.day < days {
            s.tick(0.1)
            if careful && Int(s.time * 10) % 600 == 0 {
                if let t = list.first, s.gym.money > Content.object(t).cost + 2500 { list.removeFirst(); _ = put(t, wall: false) }
                if !s.gym.team.contains(where: { $0.role == "cleaner" }), s.gym.money > 5000, let w = s.gym.applicants.first(where: { $0.role == "cleaner" }) { s.hire(w) }
                if s.gym.day > 2, !s.gym.team.contains(where: { $0.role == "instructor" }), s.gym.money > 6000, let w = s.gym.applicants.first(where: { $0.role == "instructor" }) { s.hire(w); s.gym.classes = true }
                if s.gym.day > 3, s.gym.team.filter({ $0.role == "reception" }).count < 2, s.gym.money > 3000, let w = s.gym.applicants.first(where: { $0.role == "reception" }) { s.hire(w) }
                if s.gym.objects.filter({ $0.type == "shoe_rack" }).count < 2, (s.gym.wants["shoes"] ?? 0) > 8, s.gym.money > 4000 { _ = put("shoe_rack", wall: false) }
                if s.gym.walls.count < 4, s.gym.money > 11000 { _ = put(["b_slab", "b_overhang"][s.gym.walls.count % 2], wall: true, width: 4) }
                if let w = s.gym.walls.max(by: { $0.age > $1.age }), s.gym.day - w.age > 14, s.gym.money > 1500 { _ = s.reset(w.id) }
                if s.inspect() { print("  day", s.gym.day, "passed the inspection") }
                if s.gym.grade > 1, s.gym.money > 6000, s.gym.bookings.isEmpty { _ = s.book(NightDef.all[1], day: s.gym.day + 2) }
            }
            if Int(s.time * 10) % 600 == 0, let l = s.lines.values.max(by: { $0.count < $1.count }), l.count > 7, s.gym.today.sends < 8, s.gym.minute > 700, (lost["long line"] ?? 0) < 6 { lost["long line", default: 0] += 1; print("  line of", l.count, "day", s.gym.day, Int(s.gym.minute), s.agents.filter { $0.worker != nil }.map { "\($0.look) \($0.task) \($0.clip) (\(Int($0.x)),\(Int($0.z))) hold \($0.hold ?? "-") \($0.speed > 0)" }, l.prefix(5).compactMap { s.agent($0) }.map { "\($0.clip) (\($0.x),\($0.z)) \($0.todo.first.map { String(describing: $0).prefix(30) } ?? "-")" }) }
            for a in s.agents where a.climb == nil && a.speed > 0.2 { if !s.nav.open(a.x, a.z) { lost["in something: " + (a.task.hasPrefix("Climbing") ? "off to climb" : a.task), default: 0] += 1 } }
            if Int(s.time * 10) % 1200 == 0 { for a in s.agents where a.person != nil { if let q = seen[a.id], hypot(q.0 - a.x, q.1 - a.z) < 0.05, a.climb == nil, a.task != "Beginners’ class" { lost["stood still: " + a.task, default: 0] += 1 }; seen[a.id] = (a.x, a.z, s.time) } }
            if s.gym.day != day { day = s.gym.day; if day > 0, day % (days > 12 ? 4 : 1) == 0, let b = s.gym.books.last { print("  day \(b.day): \(b.visitors) in, \(b.sends) topped, \(b.members) members (+\(b.joined) -\(b.left)), £\(Int(b.money)) (\(Int(b.takings)) - \(Int(b.costs))), rep \(String(format: "%.2f", b.rep)), happy \(String(format: "%.2f", b.happy)), clean \(String(format: "%.2f", s.gym.clean)), stars \(s.gym.stars.sorted())") } }
        }
        print("  wants", s.gym.wants.sorted { $0.value > $1.value }.prefix(6).map { "\($0.key) \($0.value)" }, "odd", lost); return s
    }
    func testWhereTheTimeGoes() {
        let s = Sim(Gym.arch(seed: 9, name: "Test")); var t: [String: Double] = [:], ph: [String: Int] = [:], last: [Int: Int] = [:], q: [Int] = []
        while s.gym.day < 3 { s.tick(0.1); if Int(s.time * 10) % 300 == 0 { q.append(s.lines.values.map(\.count).max() ?? 0) }; for a in s.agents where a.person != nil { let k = a.climb != nil ? "climbing" : a.task.hasPrefix("Climbing") ? "walking to wall" : a.task + (a.speed > 0 ? " (walking)" : ""); t[k, default: 0] += 0.1; if let c = a.climb, last[a.id] != c.attempt * 10 + (c.phase == .fall ? 1 : c.topped ? 2 : 0) { last[a.id] = c.attempt * 10 + (c.phase == .fall ? 1 : c.topped ? 2 : 0); ph[c.phase == .fall ? "fell at \(Int(Double(c.step) / Double(c.route.moves.count) * 4))/4" : c.topped ? "topped" : "go", default: 0] += 1 } } }
        let n = Double(s.gym.totalVisitors); print("line", q.map(String.init).joined()); print("minutes per visitor", t.sorted { $0.value > $1.value }.prefix(14).map { "\($0.key) \(String(format: "%.1f", $0.value / n))" }); print(ph, "line", s.lines.mapValues(\.count),  "routes", s.gym.walls.flatMap(\.routes).map { "\(Grade.label($0.grade)):\($0.triesToday)/\($0.moves.count)" })
    }
    func testCarefulPlayer() { for seed in [7, 21, 33] { print("careful", seed); let s = play(seed: seed, days: 26); XCTAssertGreaterThan(s.gym.members, 35); XCTAssertGreaterThan(s.gym.money, 0) } }
    func testDoingNothing() { print("nothing"); let s = play(seed: 9, days: 8, careful: false); XCTAssertGreaterThan(s.gym.totalSends, 50) }
    /// Hands on holds, feet on footholds, and no jumps from one frame to the next. Needs unpacked models: see CLAUDE.md.
    func testClimbersHoldOn() throws {
        guard let dir = ProcessInfo.processInfo.environment["GYM_RAW"] else { return }; let pack = try Pack(Data(contentsOf: URL(fileURLWithPath: dir + "/people.raw"))), moves = Moves(try Pack(Data(contentsOf: URL(fileURLWithPath: dir + "/clips.raw")))); XCTAssertGreaterThan(moves.clips.count, 40)
        var d = Dice(2); for (def, lean) in Content.shared.walls.filter({ !$0.roped }).flatMap({ d in (d.tilts ?? [.nan]).map { (d, $0) } }) { let W = def.widths.contains(4) ? 4 : def.widths[0]; var wall = PlacedWall(id: 1, type: def.id, x: 10, z: 10, rot: 1, width: W, color: "", bought: 0); wall.lean = lean.isNaN ? nil : lean; var id = 0, misses: [Double] = [], jump = 0.0, worst = "", by = [0, 0, 0, 0, 0], frames = 0, pops: [String: Int] = [:], through = [Int](repeating: 0, count: 10), deepest = [Double](repeating: 9, count: 10), stood = 9.0
            let vols = Volume.arrange(def, width: W, dice: &d); wall.volumes = vols; for r in RouteSetter.setWall(def, width: W, volumes: vols, setter: "", skill: 1, day: 0, palette: 11, mix: [2, 2, 2, 1, 1], dice: &d, id: { id += 1; return id }) { for who in def.id == "k_kids" ? [0, 16, 17] : [0, 9, 18, 27] { let c = Climb(wall: wall, route: r, ability: 30), b = Body(pack.head.people![who]), p = ClimbPose(b, c, seed: 4); var last: [V3] = []; c.go(.approach, 0.5); var t = 0.0, settle = 0
                while !c.over { t += 1 / 60; let was = c.phase; c.tick(1 / 60, chalk: true, &d); _ = p.pose(t, 1 / 60); frames += 1; settle = c.phase == was ? settle + 1 : 0; XCTAssertFalse(b.wp[5].x.isNaN); if frames % 3 == 0 { let k = p.clearances; if c.phase == .approach { stood = min(stood, k[0]) } else if c.phase != .mount { for i in 0..<10 { deepest[i] = min(deepest[i], k[i]); if k[i] < [0.1, 0.1, 0.03, 0.03, 0.03, 0.03, 0.045, 0.045, 0.04, 0.04][i] { through[i] += 1 } } } }
                    if [.pause, .move, .chalk].contains(c.phase) { misses.append(p.miss); for (q, a) in p.aims.enumerated() { if let a, (b.wp[[9, 13, 16, 19][q]] - a).length > 0.05 { by[q] += 1; if c.phase == .move { by[4] += 1 } } }; if p.miss > 0.12 { worst = "\(r.name) step \(c.step) \(c.phase) \(who)" }; if last.count == 20 && settle > 2 { for q in 0..<20 { let j = (b.wp[q] - last[q]).length; jump = max(jump, j); if j > 0.14 { pops["\(q) \(c.phase) \(c.phase == .move ? (r.moves[c.step].dyno ? "dyno" : "\(r.moves[c.step].limb)") : "")", default: 0] += 1 } } };  }
                    last = b.wp } } }
            print(def.id, "through the wall (head chest elbows forearms knees shins)", through.map { $0 * 3000 / frames }, "per 1000, deepest", deepest.map { Int($0 * 100) }, "head when standing", Int(stood * 100))
            misses.sort(); print(def.id, "frames", frames, "median miss", String(format: "%.3f 95%% %.3f worst %.3f", misses[misses.count / 2], misses[misses.count * 95 / 100], misses.last!), "biggest step", String(format: "%.3f", jump), "over 5cm (hands, feet, while moving)", by, worst, pops.sorted { $0.value > $1.value }.prefix(9).map { "\($0.key): \($0.value)" }); XCTAssertLessThan(misses[misses.count * 95 / 100], 0.1) }
    }
    /// Quick enough for a phone: checking a place for something, and running the gym.
    func testSpeed() { let g = Gym.arch(seed: 3, name: ""); var t = Date(), n = 0, fits = 0; for x in 8..<22 { for z in 8..<24 { n += 1; if g.objection(type: "bench", wall: false, width: 0, x: x, z: z, rot: 0) == nil { fits += 1 } } }
        print("a place takes", Date().timeIntervalSince(t) / Double(n) * 1000, "ms;", fits, "of", n, "fit"); let s = Sim(g); s.gym.minute = 1050; for _ in 0..<2000 { s.tick(0.034) }; t = Date(); for _ in 0..<2000 { s.tick(0.034) }; print("a tick takes", Date().timeIntervalSince(t) / 2, "ms for", s.agents.count, "people"); t = Date(); let d = try! JSONEncoder().encode(s.saved); print("saving", Date().timeIntervalSince(t) * 1000, "ms", d.count) }
    /// A save from an older version, with things missing, still opens with everything it did have.
    func testOldSavesOpen() throws {
        var g = Gym.arch(seed: 4, name: "Old one"); g.money = 1234; g.day = 9; var o = try JSONSerialization.jsonObject(with: JSONEncoder().encode(g)) as! [String: Any]; o["bigNights"] = nil; o["unlimited"] = nil
        var w = o["walls"] as! [[String: Any]]; for i in w.indices { w[i]["condition"] = nil; var r = w[i]["routes"] as! [[String: Any]]; for j in r.indices { r[j]["wear"] = nil }; w[i]["routes"] = r }; o["walls"] = w
        let d = try JSONSerialization.data(withJSONObject: o), back = Keep.open(d); XCTAssertEqual(back?.money, 1234); XCTAssertEqual(back?.day, 9); XCTAssertEqual(back?.walls.map(\.routes.count), g.walls.map(\.routes.count)); XCTAssertEqual(back?.name, "Old one"); XCTAssertEqual(back?.people.count, g.people.count)
    }
    func testSaving() throws { let s = play(seed: 4, days: 2); let data = try JSONEncoder().encode(s.saved), g = try JSONDecoder().decode(Gym.self, from: data); XCTAssertEqual(g.money, s.gym.money); XCTAssertEqual(g.walls.count, s.gym.walls.count); let t = Sim(g); for _ in 0..<3000 { t.tick(0.1) }; print("save size", data.count) }

    /// The second gym: a course, a taller roof, ropes, and people who hold each other's.
    func testLocalWall() {
        let s = Sim(Gym.start("local", seed: Int(ProcessInfo.processInfo.environment["SEED"] ?? "5")!, name: "Test")); XCTAssertEqual(Content.shared.arch.height, 6.8); XCTAssertEqual(s.gym.grade, 2); XCTAssertFalse(s.gym.steps(to: "r_vertical", wall: true).isEmpty); print(s.gym.steps(to: "r_vertical", wall: true), s.gym.steps(to: "l_lead", wall: true))
        func put(_ t: String, wall: Bool, width: Int = 0) -> Bool { let b = Gym.bounds; for rot in [0, 1, 3, 2] { for z in Int(b.z0)..<Int(b.z1) { for x in Int(b.x0)..<Int(b.x1) where s.gym.objection(type: t, wall: wall, width: width, x: x, z: z, rot: rot) == nil { return s.build(type: t, wall: wall, width: width, color: "#8b9096", x: x, z: z, rot: rot) != nil } } }; return false }
        for _ in 0..<200 where !s.gym.team.contains(where: { $0.role == "instructor" }) { if let w = s.gym.applicants.first(where: { $0.role == "instructor" }) { s.hire(w) } else { s.gym.refreshApplicants() } }
        let c = Content.shared.courses.first { $0.id == "c_rope" }!; XCTAssertNil(s.objection(c)); s.gym.money = 200000; XCTAssertTrue(s.send(s.candidates(c)[0].id, on: c)); XCTAssertTrue(s.raiseRoof()); XCTAssertEqual(Content.shared.arch.height, 10)
        var done: [String: Int] = [:], alone = 0, day = 0, t: [String: Double] = [:], odd: [String: Int] = [:], last: [Int: (Double, Double, String)] = [:]
        while s.gym.day < 12 { s.tick(0.1)
            if s.gym.day != day { day = s.gym.day; if day == 4 { XCTAssertTrue(s.gym.has("r_ropes")); for w in ["r_vertical", "r_auto"] { XCTAssertTrue(put(w, wall: true, width: w == "r_auto" ? 5 : 7), w) }; XCTAssertTrue(put("rope_store", wall: false)); s.gym.unlocks.append("r_lead") }; if day == 6 { XCTAssertTrue(put("l_feature", wall: true, width: 6)) }
                let b = s.gym.books.last!; print("day", b.day, b.visitors, "in", b.sends, "topped", b.members, "members happy", String(format: "%.2f", b.happy), "money", Int(b.takings), Int(b.costs), "ropes", done.sorted { $0.key < $1.key }); done = [:] }
            for a in s.agents { if let c = a.climb, c.kind != .free { if c.t < 0.1001 { done["\(c.kind) \(c.phase)", default: 0] += 1 }; if (c.kind == .lead || c.kind == .top) && !c.phase.grounded { if s.agents.first(where: { $0.id == c.partner })?.belays !== c { alone += 1 } } }; if day > 4, a.person != nil { t[a.climb != nil ? "climbing \(a.climb!.kind)" : a.task.hasPrefix("Belaying") ? "belaying" : a.task.hasPrefix("Going to climb") ? "going to climb" : a.task, default: 0] += 0.1 } }
            if Int(s.time * 10) % 1500 == 0 { for a in s.agents where a.person != nil { if let q = last[a.id], hypot(q.0 - a.x, q.1 - a.z) < 0.02, a.climb == nil, q.2 == a.task { odd[a.task, default: 0] += 1 }; last[a.id] = (a.x, a.z, a.task) } } }
        print("nobody on the other end:", alone, "stuck:", odd); print(t.sorted { $0.value > $1.value }.prefix(18).map { "\($0.key) \(Int($0.value))" }, s.gym.wants, "stars", s.gym.stars); XCTAssertEqual(alone, 0); XCTAssertTrue(s.gym.stars.contains(2)); _ = Gym.arch(seed: 1, name: "")
    }

    /// Training boards get used by the people they're for, and an adjustable one never moves with somebody on it.
    func testBoards() throws {
        let s = Sim(Gym.start("local", seed: 7, name: "Test")); s.gym.unlimited = true; s.gym.unlocks += ["r_boards", "r_ledboard", "r_campus", "r_spray"]
        func put(_ t: String, _ width: Int) -> Int? { let b = Gym.bounds; for rot in [0, 1, 3, 2] { for z in Int(b.z0)..<Int(b.z1) { for x in Int(b.x0)..<Int(b.x1) where s.gym.objection(type: t, wall: true, width: width, x: x, z: z, rot: rot) == nil { return s.build(type: t, wall: true, width: width, color: "#e8dcc4", x: x, z: z, rot: rot) } } }; return nil }
        let ids = try [("t_kilter", 4), ("t_board", 3), ("t_campus", 2), ("t_spray", 4)].map { try XCTUnwrap(put($0.0, $0.1), $0.0) }; var leans = Set<Int>(), moved = 0, was = 0.0, weak = 0, all = 0
        while s.gym.day < 4 { s.tick(0.1); let w = s.gym.walls.first { $0.id == ids[0] }!; if abs(w.angle - was) > 1e-9 { if s.agents.contains(where: { $0.climb?.wall == w.id }) { moved += 1 }; was = w.angle }; if w.toward == nil { leans.insert(Int(w.angle)) }
            for a in s.agents { if let c = a.climb, c.phase == .mount, c.t < 0.1001, let i = ids.firstIndex(of: c.wall) { all += 1; if c.ability < [1, 2.8, 2.6, 2.2][i] { weak += 1 }; if i == 0 { XCTAssertEqual(c.frame.shape.profile[1].angle, w.angle, accuracy: 1e-6) } } } }
        for id in ids { let w = s.gym.walls.first { $0.id == id }!; print(w.type, "tries", w.routes.map(\.tries), "topped", w.routes.map(\.sends), "now", w.routes.first!.name, w.routes.first!.label); XCTAssertGreaterThan(w.routes.reduce(0) { $0 + $1.tries }, 5, w.type) }
        print("angles used", leans.sorted(), "goes", all); XCTAssertEqual(moved, 0); XCTAssertEqual(weak, 0); XCTAssertGreaterThan(leans.count, 2)
        s.hold(ids[0], at: 25); let end = s.gym.day + 1; while s.gym.day < end { s.tick(0.1) }; XCTAssertEqual(s.gym.walls.first { $0.id == ids[0] }!.angle, 25, accuracy: 0.01)
        let back = try JSONDecoder().decode(Gym.self, from: JSONEncoder().encode(s.gym)); XCTAssertEqual(back.walls.first { $0.id == ids[0] }!.locked, 25); _ = Gym.arch(seed: 1, name: "")
    }

    /// Everything you can buy for people to train or play on gets used, and nobody is left hanging in the air afterwards.
    func testKitGetsUsed() throws {
        let s = Sim(Gym.start("local", seed: Int(ProcessInfo.processInfo.environment["SEED"] ?? "5")!, name: "Test")); s.gym.unlimited = true; s.gym.unlocks += Content.shared.improvements.map { $0.id }
        let kit = ["weights", "pullup", "fingerboard", "slackline", "treadwall", "send_bell", "resole", "hold_rack", "office_desk"]
        func put(_ t: String) -> Bool { let b = Gym.bounds; for rot in 0..<4 { for z in Int(b.z0)..<Int(b.z1) { for x in Int(b.x0)..<Int(b.x1) where s.gym.objection(type: t, wall: false, width: 0, x: x, z: z, rot: rot) == nil { return s.build(type: t, wall: false, width: 0, color: "", x: x, z: z, rot: rot) != nil } } }; return false }
        for t in kit where !s.gym.objects.contains(where: { $0.type == t }) { XCTAssertTrue(put(t), "no room for \(t)") }
        for r in ["setter", "manager"] where !s.gym.team.contains(where: { $0.role == r }) { if let c = s.gym.applicants.first(where: { $0.role == r }) { s.hire(c) } }
        var goes: [String: Int] = [:], clips: [String: Int] = [:], on: [Int: String] = [:], floating = 0, jumps = 0, was: [Int: (Double, Double)] = [:], first = s.gym.day; let days = 6
        while s.gym.day < first + days { s.tick(0.1); for a in s.agents { var now = ""; if let h = a.hold, a.speed < 0.6, let o = s.gym.objects.first(where: { h.hasPrefix("\($0.id)/") }), kit.contains(o.type) { if case .pose = a.todo.first { now = o.type } else if a.lift != nil { now = o.type } }
            if !now.isEmpty && on[a.id] != now { goes[now, default: 0] += 1 }; if now.isEmpty { if a.hold == nil { on[a.id] = nil } } else { on[a.id] = now; clips[a.clip, default: 0] += 1 }; if a.lift != nil && a.hold == nil { floating += 1 }; if a.climb == nil, let w = was[a.id], hypot(w.0 - a.x, w.1 - a.z) > 0.35, a.lift != nil || now == "slackline" || now == "treadwall" { jumps += 1 }; was[a.id] = a.climb == nil ? (a.x, a.z) : nil } }
        print("team", s.gym.team.map(\.role), "visitors", s.gym.totalVisitors); print("goes in \(days) days", goes.sorted { $0.key < $1.key }); print("clips", clips.filter { $0.value > 5 }.sorted { $0.key < $1.key }.map { "\($0.key) \($0.value / 10)s" }, "jumps", jumps); first = 0
        XCTAssertEqual(floating, 0); XCTAssertEqual(jumps, 0); for t in kit where t != "office_desk" && t != "hold_rack" { XCTAssertGreaterThan(goes[t] ?? 0, t == "resole" || t == "send_bell" ? 1 : days * 2, t) }
    }

    /// The slide, the taproom, the stand and the rest: people find them, use them properly, and get out again.
    func testTreatsGetUsed() throws {
        defer { Content.enter("arch") }; var g = Gym.start("local", seed: 9, name: "Test"); g.unlimited = true; g.grade = 5; g.rep = 3.4; g.yoga = true; g.unlocks += Content.shared.improvements.map(\.id); g.objects.removeAll { ["sofa", "beanbags", "foosball", "table", "stools"].contains($0.type) }; g.walls.remove(at: 1); let s = Sim(g)
        let kit = ["bleacher", "slide", "yoga", "taproom", "recovery", "cowork", "softplay", "trophy", "washer", "kiosk"]
        for t in kit { var id: Int?; let b = Gym.bounds; search: for rot in 0..<4 { for z in Int(b.z0)..<Int(b.z1) { for x in Int(b.x0)..<Int(b.x1) where s.gym.objection(type: t, wall: false, width: 0, x: x, z: z, rot: rot) == nil { id = s.build(type: t, wall: false, width: 0, color: "", x: x, z: z, rot: rot); break search } } }; XCTAssertNotNil(id, "no room for \(t)") }
        for r in ["instructor", "setter"] where !s.gym.team.contains(where: { $0.role == r }) { if let c = s.gym.applicants.first(where: { $0.role == r }) { s.hire(c) } }
        var goes: [String: Int] = [:], on: [Int: String] = [:], was: [Int: V3] = [:], jumps = 0, stuck = 0, still: [Int: Double] = [:], floating = 0, high = 0.0, mats = 0, took: [String: Double] = [:]; let first = s.gym.day
        while s.gym.day < first + 6 { s.tick(0.1); var yogis = 0
            for a in s.agents { var now = ""; if let h = a.hold, let o = s.gym.objects.first(where: { h.hasPrefix("\($0.id)/") }), kit.contains(o.type) { if case .pose = a.todo.first { now = o.type } else if a.lift != nil { now = o.type } }; if a.task == "Checking in", a.clip == "browse0" { now = "kiosk" }
                if a.task == "Yoga for climbers", now == "yoga" { yogis += 1 }; if let l = a.lift { high = max(high, l); if a.hold == nil { floating += 1 } }; if !now.isEmpty, on[a.id] != now { goes[now, default: 0] += 1 }; if !now.isEmpty { on[a.id] = now } else if a.hold == nil { on[a.id] = nil }
                let q = V3(a.x, a.y, a.z); if let w = was[a.id], a.climb == nil, a.speed == 0 || a.lift != nil, (q - w).length > 0.4 { jumps += 1; if jumps < 6 { print("jump", a.task, a.clip, (q - w).length, a.hold.flatMap { h in s.gym.objects.first { h.hasPrefix("\($0.id)/") } }.map { "\($0.type) \($0.x) \($0.z) \($0.rot)" } ?? "", w) } }; was[a.id] = a.climb == nil ? q : nil
                if case .walk = a.todo.first, a.speed < 0.02 { still[a.id, default: 0] += 0.1; if still[a.id]! > 15 { stuck += 1; still[a.id] = 0; print("stuck", a.name, a.task, a.x, a.z) } } else { still[a.id] = 0 } }; mats = max(mats, yogis) }
        for b in s.gym.books.suffix(4) { for (k, v) in b.income { took[k, default: 0] += v } }
        print("goes", goes.sorted { $0.key < $1.key }, "jumps", jumps, "stuck", stuck, "floating", floating, "highest", high, "at yoga", mats, "taken", took.sorted { $0.key < $1.key }.map { "\($0.key) \(Int($0.value))" }, "visitors", s.gym.totalVisitors)
        for t in kit { XCTAssertGreaterThan(goes[t] ?? 0, t == "washer" ? 0 : 3, t) }; XCTAssertEqual(jumps, 0); XCTAssertEqual(stuck, 0); XCTAssertEqual(floating, 0); XCTAssertGreaterThan(high, 1.9); XCTAssertGreaterThan(mats, 1)
    }
    /// The spa: changed behind a curtain, hot, cold, lying down, and always dressed again before going anywhere else.
    func testSpa() throws {
        defer { Content.enter("arch") }; var g = Gym.start("local", seed: 12, name: "Test"); g.unlimited = true; g.grade = 5; g.rep = 3.4; g.walls.remove(at: 1); let s = Sim(g), kit = ["spa_change", "sauna", "cold_plunge", "spa_lounger"]
        for t in kit { var id: Int?; let b = Gym.bounds; search: for rot in 0..<4 { for z in Int(b.z0)..<Int(b.z1) { for x in Int(b.x0)..<Int(b.x1) where s.gym.objection(type: t, wall: false, width: 0, x: x, z: z, rot: rot) == nil { id = s.build(type: t, wall: false, width: 0, color: "", x: x, z: z, rot: rot); break search } } }; XCTAssertNotNil(id, "no room for \(t)") }
        var goes: [String: Int] = [:], on: [Int: String] = [:], wore: [Int: Bool] = [:], seen = 0, wrong = 0, odd = 0, jumps = 0, was: [Int: V3] = [:], young = 0, sold = false; let first = s.gym.day
        while s.gym.day < first + 6 { s.tick(0.1)
            if !sold, s.gym.day == first + 4, s.agents.contains(where: { $0.hidden }) { sold = true; s.sell(s.gym.objects.first { $0.type == "spa_change" }!.id); XCTAssertFalse(s.agents.contains { $0.hidden }); XCTAssertTrue(s.drawn.isEmpty) }
            for a in s.agents { let p = a.person.flatMap { i in s.gym.people.first { $0.id == i } }; if a.swim, let p, p.age < 18 || p.friend { young += 1 }; if a.hidden { seen += 1; if !s.drawn.contains(a.hold ?? "") { odd += 1 } }; if let w = wore[a.id], w != a.swim, !sold, !s.drawn.contains(a.hold ?? "") { odd += 1 }; wore[a.id] = a.swim
                if a.swim, a.climb != nil || a.task == "Heading home" || a.task.hasPrefix("Order") { wrong += 1 }; let q = V3(a.x, a.y, a.z); if let w = was[a.id], a.climb == nil, a.swim, (q - w).length > 0.4 { jumps += 1 }; was[a.id] = q
                if ["In the sauna", "In the cold plunge", "Lying down, being warm", "Getting changed for the spa", "Getting dressed"].contains(a.task), a.hold != nil, on[a.id] != a.task { on[a.id] = a.task; goes[a.task, default: 0] += 1 } } }
        print("goes", goes.sorted { $0.key < $1.key }, "hidden", seen, "odd", odd, "in swimwear where they shouldn't be", wrong, "jumps", jumps, "young", young, "sold", sold, "spa", s.gym.books.suffix(6).map { Int($0.income["Spa"] ?? 0) })
        XCTAssertEqual(goes.count, 5); XCTAssertEqual(odd, 0); XCTAssertEqual(wrong, 0); XCTAssertEqual(jumps, 0); XCTAssertEqual(young, 0); XCTAssertTrue(sold)
    }
    /// Golden carabiners: earned, swapped once each, and there's only ever one of what they buy.
    func testPrizes() throws {
        let s = Sim(Gym.start("arch", seed: 2, name: "Test")); let p = Content.shared.prizes[0]; XCTAssertFalse(s.claim(p)); XCTAssertFalse(s.gym.steps(to: p.object, wall: false).isEmpty); s.give(p.cost + 1); XCTAssertTrue(s.claim(p)); XCTAssertEqual(s.gym.biners, 1); XCTAssertFalse(s.claim(p)); XCTAssertTrue(s.gym.steps(to: p.object, wall: false).isEmpty)
        let b = Gym.bounds; var put = 0; for z in Int(b.z0)..<Int(b.z1) { for x in Int(b.x0)..<Int(b.x1) where s.build(type: p.object, wall: false, width: 0, color: "", x: x, z: z, rot: 0) != nil { put += 1 } }; XCTAssertEqual(put, 1)
    }

    /// The walls with something soft underneath, in a working gym: people climb them, come out on the floor in front and carry on with their visit.
    func testDropWallsGetUsed() throws {
        defer { Content.enter("arch") }; Content.enter("local", raised: 1); var total: [String: Int] = [:]; let kinds = ["b_pit", "b_bag", "b_pool", "b_slab", "b_game"]
        // two gyms, since what a few dozen people fancy is partly luck
        for seed in [5, 6] { var g = Gym.start("local", seed: seed, name: "Test"); g.raised = 1; g.unlimited = true; g.grade = 5; g.unlocks += Content.shared.courses.flatMap(\.gives); g.walls = []; let s = Sim(g)
        for t in kinds { let W = Content.wall(t).widths[0], b = Gym.bounds; var id: Int?; search: for rot in 0..<4 { for z in Int(b.z0)..<Int(b.z1) { for x in Int(b.x0)..<Int(b.x1) where s.gym.objection(type: t, wall: true, width: W, x: x, z: z, rot: rot) == nil { id = s.build(type: t, wall: true, width: W, color: "", x: x, z: z, rot: rot); break search } } }; XCTAssertNotNil(id, "no room for \(t)") }
        var goes: [String: Int] = [:], drops: [String: Int] = [:], on: [Int: ObjectIdentifier] = [:], dropped = Set<Int>(), inside = 0, still: [Int: Double] = [:], stuck = 0, young = 0
        while s.gym.day < 4 { s.tick(0.1); for a in s.agents {
            if let c = a.climb { if on[a.id] != ObjectIdentifier(c) { on[a.id] = ObjectIdentifier(c); dropped.remove(a.id); goes[c.frame.def.id, default: 0] += 1; if c.frame.def.landing != nil, let i = a.person, let p = s.gym.people.first(where: { $0.id == i }), p.age < 11 { young += 1 } }; if c.drops, !dropped.contains(a.id) { dropped.insert(a.id); drops["\(c.frame.def.id) \(c.topped ? "from the top" : "fell")", default: 0] += 1 }; still[a.id] = 0; continue }
            for w in s.gym.walls where w.def.landing != nil { let q = w.frame.inside(V3(a.x, 0, a.z)); if q.x > Drop.walk + 0.3, q.x < Double(w.width) - 0.3, q.z > Drop.deck + 0.3, q.z < w.frame.reach - 0.3 { inside += 1; if inside < 6 { print("in the landing of", w.type, a.name, a.task, a.clip, q) } } }
            if case .walk = a.todo.first, a.speed < 0.02 { still[a.id, default: 0] += 0.1; if still[a.id]! > 20 { stuck += 1; still[a.id] = 0; print("stuck", a.name, a.task, a.x, a.z) } } else { still[a.id] = 0 } } }
        print("visitors", s.gym.totalVisitors, "goes", goes.sorted { $0.key < $1.key }, "drops", drops.sorted { $0.key < $1.key }, "routes", s.gym.walls.map { $0.routes.count }, "in a landing", inside, "stuck", stuck, "young", young)
        total.merge(goes, uniquingKeysWith: +); XCTAssertEqual(inside, 0); XCTAssertEqual(stuck, 0); XCTAssertEqual(young, 0) }
        for t in kinds { XCTAssertGreaterThan(total[t] ?? 0, 20, t) }
    }

    /// Cracks and ice get climbed too, by people who go in and out of the cold room through its door.
    func testWildWallsGetUsed() throws {
        defer { Content.enter("arch") }; Content.enter("local", raised: 1); var g = Gym.start("local", seed: 6, name: "Test"); g.raised = 1; g.unlimited = true; g.grade = 5; g.unlocks += Content.shared.courses.flatMap(\.gives); g.walls.removeAll { $0.id % 2 == 0 }; let s = Sim(g); let kinds = ["r_crack", "r_ice"]
        for t in kinds { let W = Content.wall(t).widths[1], b = Gym.bounds; var id: Int?; search: for rot in 0..<4 { for z in Int(b.z0)..<Int(b.z1) { for x in Int(b.x0)..<Int(b.x1) where s.gym.objection(type: t, wall: true, width: W, x: x, z: z, rot: rot) == nil { id = s.build(type: t, wall: true, width: W, color: "", x: x, z: z, rot: rot); break search } } }; XCTAssertNotNil(id, "no room for \(t)") }
        let ice = s.gym.walls.last!, f = ice.frame, front = f.depth - f.base, curtain = Curtain(f); var goes: [String: Int] = [:], on: [Int: ObjectIdentifier] = [:], was: [Int: V3] = [:], through = 0, doors = 0, still: [Int: Double] = [:], stuck = 0, most = 0.0, flick = 0.0, young = 0
        while s.gym.day < 4 { s.tick(0.1); let before = curtain.angle; for _ in 0..<6 { _ = curtain.step(1.0 / 60, s.agents.map { V3($0.x, 0, $0.z) }) }; most = max(most, curtain.angle.map { abs($0) }.max()!); flick = max(flick, zip(curtain.angle, before).map { abs($0 - $1) }.max()!)
            for a in s.agents { let q = f.inside(V3(a.x, 0, a.z)); if let p = was[a.id], (p - q).length < 2 { let w = Double(ice.width); func crosses(_ a: Double, _ b: Double, _ at: Double) -> Bool { (a - at) * (b - at) < 0 }
                    if crosses(p.z, q.z, front), q.x > 0, q.x < w { if q.x > Rock.door.from, q.x < Rock.door.from + Rock.door.width { doors += 1 } else { through += 1; if through < 6 { print("through the glass", a.name, a.task, p, q) } } }; if crosses(p.x, q.x, 0) || crosses(p.x, q.x, w), q.z > 0, q.z < front { through += 1; if through < 6 { print("through the side", a.name, a.task, p, q) } } }; was[a.id] = q
                if let c = a.climb { if on[a.id] != ObjectIdentifier(c) { on[a.id] = ObjectIdentifier(c); goes[c.frame.def.id, default: 0] += 1; if c.frame.def.ice, let i = a.person, let p = s.gym.people.first(where: { $0.id == i }), p.age < 11 { young += 1 } }; still[a.id] = 0; continue }
                if case .walk = a.todo.first, a.speed < 0.02 { still[a.id, default: 0] += 0.1; if still[a.id]! > 20 { stuck += 1; still[a.id] = 0; print("stuck", a.name, a.task, a.x, a.z) } } else { still[a.id] = 0 } } }
        print("visitors", s.gym.totalVisitors, "goes", goes.sorted { $0.key < $1.key }, "through the door", doors, "through the glass", through, "stuck", stuck, "young", young, "curtain", most, "quickest", flick, "resets wanted", s.gym.jobs, "ice routes", s.gym.walls.last!.routes.map { $0.freshness(s.gym.day) })
        for t in kinds { XCTAssertGreaterThan(goes[t] ?? 0, 6, t) }; XCTAssertGreaterThan(doors, 10); XCTAssertEqual(through, 0); XCTAssertEqual(stuck, 0); XCTAssertEqual(young, 0)
    }
    /// Everybody who lets go over foam, an airbag or a pool goes in, comes up and climbs out on to the floor, without a jump, a twist or a foot through it.
    func testDrops() {
        let folk = PlayTests.pack("people").head.people!; var d = Dice(3)
        for type in ["b_pit", "b_bag", "b_pool"] { let def = Content.wall(type)
            for W in def.widths { var w = PlacedWall(id: 1, type: type, x: 10, z: 9, rot: W % 4, width: W, color: "", bought: 0), n = 0; w.volumes = Volume.arrange(def, width: W, dice: &d); w.routes = RouteSetter.setWall(def, width: W, volumes: w.volumes ?? [], setter: "", skill: 1, day: 0, palette: 11, mix: [2, 3, 2, 1, 1], dice: &d, id: { n += 1; return n })
                XCTAssertGreaterThan(w.routes.count, 1, "\(type) \(W)"); XCTAssertTrue(w.routes.allSatisfy { $0.left >= Drop.walk - 0.01 }); let f = w.frame, land = LandingWork(f, def.drop!)
                for (k, r) in w.routes.prefix(4).enumerated() { for strong in [true, false] {
                    let c = Climb(wall: w, route: r, ability: strong ? 30 : r.grade - 1.5), h = folk[(k * 5 + W + (strong ? 0 : 3)) % folk.count], b = Body(h), p = ClimbPose(b, c, seed: k); c.go(.chalkup, 1); var t = 0.0, last: V3?, worst = 0.0, at = 0.0, low = 9.0, foot = 9.0, seen = false, o = p.pose(0, 0.02), spin = 0.0, was: Pose?, note = "", when = 0.0, where_ = 0.0
                    while t < 400 && !c.over { t += 1.0 / 60; c.tick(1.0 / 60, chalk: false, &d); if c.over { break }; o = p.pose(t, 1.0 / 60)
                        let A = Posed(h, o.pose, at: o.root, yaw: o.yaw, front: 0), hip = A.p[1]; if c.drops { seen = true; land.step(1.0 / 60, [(1, f.inside(hip))]); low = min(low, hip.y); let z = f.inside(hip).z; if z > f.reach || c.t > 3 && z < Drop.deck { let m = min(A.p[16].y, A.p[19].y); if m < foot { foot = m; when = c.t; where_ = z } } } else { land.step(1.0 / 60, []) }
                        if c.drops, let l = last { let g = (hip - l).length; if g > worst { worst = g; at = c.t }; if let q = was { for i in 1..<20 { let e = q.q[i], z = o.pose.q[i], a = 2 * acos(min(1, abs(e.x * z.x + e.y * z.y + e.z * z.z + e.w * z.w))); if a > spin { spin = a; note = "\(i) at \(String(format: "%.2f", c.t))" } } } }; last = hip; was = o.pose; XCTAssertFalse(hip.x.isNaN || hip.y.isNaN) }
                    let e = f.exit(r.at), gap = hypot(o.root.x - e.x, o.root.z - e.z)
                    print(type, W, strong ? "jump" : "fall", seen ? "" : "never dropped", String(format: "worst step %.3f at %.2f, lowest hip %.2f foot %.2f, turn %.2f of %@, ends %.2f away facing %.2f, foot at %.2f z %.2f of %.2f", worst, at, low, foot, spin, note, gap, cos(o.yaw - f.facing - .pi), when, where_, f.reach))
                    if seen { XCTAssertLessThan(worst, 0.27); XCTAssertLessThan(gap, 0.05); XCTAssertGreaterThan(cos(o.yaw - f.facing - .pi), 0.95); XCTAssertGreaterThan(foot, -0.02) } } }
                XCTAssertFalse(land.sheet.p.contains { $0.x.isNaN || $0.y.isNaN || $0.y < -0.05 || $0.y > 3 })
            } }
    }
    /// Ropes from clipping in to walking away: nothing jumps, nobody ends up in the wall or the floor, and hands reach what they should.
    func testRopeMoves() throws {
        guard ProcessInfo.processInfo.environment["GYM_RAW"] != nil else { return }; let pack = PlayTests.pack("people"); var d = Dice(2)
        for def in Content.shared.walls where def.roped { let W = def.widths[0]; var wall = PlacedWall(id: 1, type: def.id, x: 10, z: 10, rot: 1, width: W, color: "", bought: 0); let vols = Volume.arrange(def, width: W, dice: &d); wall.volumes = vols; var id = 0, pops: [String: Int] = [:], worst: [String: Double] = [:], frames: [String: Int] = [:], sunk = 0.0, inside = 9.0, where_ = "", drawMiss = 0.0, clips = 0
            let kinds: [Climb.Kind] = def.discipline == "autobelay" ? [.auto] : def.discipline == "lead" ? [.lead] : [.top]
            for r in RouteSetter.setWall(def, width: W, volumes: vols, setter: "", skill: 1, day: 0, palette: 11, mix: [2, 2, 2, 1, 1], dice: &d, id: { id += 1; return id }).prefix(3) { for kind in kinds { for (who, able) in [(0, 30.0), (9, 30.0), (18, 1.0)] {
                let c = Climb(wall: wall, route: r, ability: able), b = Body(pack.head.people![who]), p = ClimbPose(b, c, seed: 4 + who), bel = Body(pack.head.people![(who + 1) % 18]), hold = BelayPose(bel, seed: 3); c.go(kind == .auto ? .clipin : kind == .lead || kind == .top ? .tiein : .approach, kind == .auto ? 4.5 : 9)
                var last: [V3] = [], lastB: [V3] = [], t = 0.0; let f = wall.frame, me = f.stand(clamp(r.at + 0.55, 0.3, Double(W) - 0.3), 1.27), by = p.yaw
                while !c.over && t < 400 { t += 1 / 60; c.tick(1 / 60, chalk: true, &d); if c.over { break }; let o = p.pose(t, 1 / 60), q = Posed(pack.head.people![who], o.pose, at: o.root, yaw: o.yaw), k = "\(kind) \(c.phase)"; frames[k, default: 0] += 1
                    XCTAssertFalse(q.p.contains { $0.x.isNaN || $0.y.isNaN }, k); if !last.isEmpty { var j = 0.0; for z in 1..<20 { j = max(j, (q.p[z] - last[z]).length) }; if j > worst[k, default: 0] { worst[k] = j }; if j > 0.14 { pops[k, default: 0] += 1; if pops[k]! < 4 { let z = (1..<20).max { (q.p[$0] - last[$0]).length < (q.p[$1] - last[$1]).length }!; print("   jump", k, "joint", z, Int(j * 100), "t", String(format: "%.2f/%.2f", c.t, c.dur), "step", c.step, "rope", String(format: "%.2f", c.rope), "hip", String(format: "%.2f", q.p[1].y), "root", q.p[1] - last[1]) } } }; last = q.p
                    sunk = min(sunk, q.p.dropFirst().map(\.y).min()! - o.root.y); if c.phase == .hang || c.phase == .lower { for z in [1, 2, 5] { var s = clamp(q.p[z].y, 0.1, f.shape.length); let v = p.gap(q.p[z], &s).d; if v < inside { inside = v; where_ = "\(k) joint \(z)" } } }
                    if p.ropeHand != 0, c.phase == .clip, c.t / c.dur > 0.66 { clips += 1; drawMiss = max(drawMiss, (q.palm(p.ropeHand) - Rig.draw(c, r.moves[max(0, c.step - 1)].clip!)).length) }
                    if kind != .auto { let g = hold.pose(c, hip: q.p[1], me: me, yaw: by, t, 1 / 60), h = Posed(pack.head.people![(who + 1) % 18], g, at: me, yaw: by); if !lastB.isEmpty { var j = 0.0; for z in 1..<20 { j = max(j, (h.p[z] - lastB[z]).length) }; let w = "belaying \(c.phase)"; if j > worst[w, default: 0] { worst[w] = j }; if j > 0.14 { pops[w, default: 0] += 1 } }; lastB = h.p } }
                XCTAssertTrue(c.over, "\(def.id) never finished: \(c.phase)") } } }
            print(def.id, frames.sorted { $0.key < $1.key }.map { "\($0.key) \($0.value)" }); print("  biggest step", worst.sorted { $0.value > $1.value }.prefix(8).map { "\($0.key) \(Int($0.value * 100))cm" }, "pops", pops, "below the floor", String(format: "%.2f", sunk), "nearest the wall", String(format: "%.2f", inside), where_, "clip miss", String(format: "%.2f", drawMiss), clips) }
    }

    static func pack(_ n: String) -> Pack { let u = URL(fileURLWithPath: ProcessInfo.processInfo.environment["GYM_RAW"]!).appendingPathComponent(n + ".raw"); return try! Pack(try! Data(contentsOf: u)) }
    /// A number for all the light in a room, to see whether two ways of working it out agree.
    func testLightSum() {
        for site in ["arch"] { let g = Gym.arch(seed: 3, name: "Test"), t = Date(), f = LightField(g, openings: [], sun: V3(0.68, -0.61, -0.41)), h = LightField.hour(1050), s = f.sheet(h.mood); print("LIGHT", site, f.px * f.py * f.pz, "points", Int(Date().timeIntervalSince(t) * 1000), "ms", s.reduce(F4(), +)) }
    }
    /// Looking again only where something changed has to give the same light as looking everywhere.
    func testLightAgain() {
        let sun = V3(0.68, -0.61, -0.41), s = Sim(Gym.arch(seed: 3, name: "Test")); s.gym.unlimited = true; var f = LightField(s.gym, openings: [], sun: sun, later: true); while f.step() {}
        for (type, n) in [("table", 1), ("vending", 1), ("sofa", 1), ("table", 2), ("", 1)] { let t0 = Date()
            if type.isEmpty { s.gym.objects.removeLast(3) } else { for _ in 0..<n { var done = false; for x in 8..<26 where !done { for z in 8..<28 where !done { done = s.build(type: type, wall: false, width: 0, color: "", x: x, z: z, rot: 0) != nil } }; XCTAssertTrue(done, type) } }
            let t1 = Date(), g = LightField(s.gym, openings: [], sun: sun, after: f, later: true); let made = Date().timeIntervalSince(t1); var most = 0.0, sum = 0.0, k = 0, on = true; while on { let t = Date(); on = g.step(); let d = Date().timeIntervalSince(t); most = max(most, d); sum += d; k += 1 }
            let whole = LightField(s.gym, openings: [], sun: sun), h = LightField.hour(1050), a = g.sheet(h.mood), b = whole.sheet(h.mood); var worst: Float = 0; for (p, q) in zip(a, b) { let d = p - q; worst = max(worst, abs(d.x), abs(d.y), abs(d.z), abs(d.w)) }
            print("AGAIN", type.isEmpty ? "sell three" : type, String(format: "plan %.1f ms, %d pieces, longest %.1f ms, all %.0f ms, worst difference %.4f", made * 1000, k, most * 1000, sum * 1000, worst)); XCTAssertLessThan(worst, 0.004); f = g; _ = t0 }
    }
    /// Light has to get everywhere, and not come through walls.
    func testLight() {
        let g = Gym.arch(seed: 3, name: "Test"), t = Date(), f = LightField(g, openings: [], sun: V3(0.68, -0.61, -0.41)); print("light worked out in", Int(Date().timeIntervalSince(t) * 1000), "ms:", f.px, f.py, f.pz)
        for m in [420.0, 720, 1050, 1260] { let h = LightField.hour(m); var row = "\(Int(m)):"; for (x, z) in [(16.0, 18.0), (10.0, 10.0), (22.0, 26.0), (16.0, 12.0)] { let c = f.light(V3(x, 0.3, z), V3(0, 1, 0), h.mood); row += String(format: "  %.2f %.2f %.2f", c.x, c.y, c.z); XCTAssertGreaterThan(c.min(), 0.03); XCTAssertLessThan(c.max(), 3) }; print(row) }
        let u = Date(), h = LightField.hour(720); _ = f.sheet(h.mood); let a = Date(); _ = f.surroundings(h.mood); print("mixing", Int(a.timeIntervalSince(u) * 1000), "ms, reflections", Int(Date().timeIntervalSince(a) * 1000), "ms")
    }
}
