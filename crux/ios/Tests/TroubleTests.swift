import XCTest
@testable import GymCore

extension PlayTests {
    /// A gym in the middle of a busy day, two weeks in.
    private func busy(_ seed: Int) -> Sim { let s = play(seed: seed, days: 1); s.gym.day = 14; s.gym.money = 60000; for _ in 0..<30000 where s.gym.minute < 700 || s.gym.minute > 900 || s.visitorsNow < 6 { s.tick(0.1) }; return s }
    private func run(_ s: Sim, _ secs: Double, until: () -> Bool) -> Double { var t = 0.0; while t < secs, !until() { s.tick(0.05); t += 0.05 }; return t }
    private func sane(_ s: Sim) { for a in s.agents { XCTAssertTrue(a.x.isFinite && a.z.isFinite && a.y.isFinite); XCTAssertTrue(a.flight.isEmpty || a.flight.count < 9, "\(a.flight.count) things to do in a hurry") } }

    /// Every disaster, every way it can end.
    func testTrouble() {
        // ---------- the protest: switch, or let them get bored
        var s = busy(3); XCTAssertNil(s.setOff(.oil)); XCTAssertNotNil(s.setOff(.nado)); var t = run(s, 90) { s.crisis != nil }; print("oil: card after", t, "crew", s.trouble!.crew.count, "shut", s.trouble!.shut.count); XCTAssertNotNil(s.crisis); XCTAssertEqual(s.crisis!.picks.count, 3)
        _ = run(s, 30) { s.trouble!.came >= s.trouble!.crew.count }; XCTAssertGreaterThan(s.trouble!.shut.count, 0); XCTAssertEqual(s.trouble!.came, s.trouble!.crew.count); let m = s.gym.money; XCTAssertTrue(s.pick(0)); XCTAssertLessThan(s.gym.money, m); t = run(s, 200) { s.trouble == nil }; print("oil: over after", t); XCTAssertNil(s.trouble); XCTAssertNotNil(s.gym.life.wreck.plant); XCTAssertNotNil(s.setOff(.oil)); XCTAssertFalse(s.agents.contains { $0.part != nil }); sane(s)
        s = busy(4); s.setOff(.oil); _ = run(s, 90) { s.crisis != nil }; XCTAssertTrue(s.pick(2)); t = run(s, 560) { s.trouble == nil }; print("oil: bored after", t); XCTAssertNil(s.trouble)
        // ---------- every hold leaves
        s = busy(5); let holds = s.gym.walls.reduce(0) { $0 + $1.loose([F3(1, 1, 1)]).count }; XCTAssertNil(s.setOff(.holds)); _ = run(s, 60) { !s.trouble!.runners.isEmpty }; let n = s.trouble!.runners.count; print("holds:", holds, "on the run", n, "gawping", s.agents.filter { !$0.flight.isEmpty }.count); XCTAssertEqual(n, min(holds, n)); XCTAssertGreaterThan(n, 60)
        var out = 0, far = 0.0; t = run(s, 140) { if let l = s.trouble?.runners { for q in l where q.at == .run && q.way == 0 && !s.within(q.x, q.z) && q.z < Gym.door.inside.z { out += 1 }; far = max(far, l.map { abs($0.y) }.max() ?? 0) }; return s.trouble == nil }; print("holds: away after", t, "through walls", out, "highest", far)
        XCTAssertNil(s.trouble); XCTAssertEqual(out, 0); XCTAssertEqual(s.crisis?.id, .holds); XCTAssertLessThan(t, 100); let bare = s.brokenWalls.count; XCTAssertGreaterThan(bare, 0); XCTAssertFalse(s.agents.contains { a in a.climb.map { c in s.gym.walls.first { $0.id == c.wall }?.bare == true } ?? false }); XCTAssertTrue(s.pick(0)); XCTAssertTrue(s.gym.life.wreck.mend)
        let day = s.gym.day; _ = run(s, 1200) { s.gym.day > day }; XCTAssertEqual(s.brokenWalls.count, 0); sane(s); s.gym = try! Keep.open(JSONEncoder().encode(s.saved))!
        // ---------- a chalknado
        s = busy(6); let was = s.gym.objects.filter(\.broken).count; XCTAssertNil(s.setOff(.nado)); var fled = 0; t = run(s, 200) { fled = max(fled, s.agents.filter { !$0.flight.isEmpty }.count); return s.trouble == nil }; let hurt = s.brokenWalls.count; print("nado: over after", t, "broke", s.gym.objects.filter(\.broken).count - was, "walls", hurt, "ran", fled); XCTAssertNil(s.trouble); XCTAssertGreaterThan(s.gym.objects.filter(\.broken).count, was); XCTAssertGreaterThan(hurt, 0); XCTAssertGreaterThan(fled, 0); XCTAssertEqual(s.crisis?.id, .nado)
        _ = run(s, 70) { s.agents.allSatisfy { $0.flight.isEmpty } }; XCTAssertTrue(s.agents.allSatisfy { $0.flight.isEmpty && $0.home == nil }); sane(s); let own = s.crisis!.picks[1].no == nil; XCTAssertEqual(s.pick(1), own); if own { XCTAssertGreaterThanOrEqual(s.gym.jobs.count, hurt) }
        // ---------- a smell, cleaned up; and one that waits for tomorrow
        s = busy(7); XCTAssertNil(s.setOff(.stink)); _ = run(s, 60) { s.crisis != nil }; _ = run(s, 30) { false }; let bad = s.trouble!.clouds.filter { $0.k > 0.5 }.count; XCTAssertGreaterThan(bad, 8); XCTAssertTrue(s.pick(0)); var worst = 0.0; t = run(s, 300) { worst = s.trouble?.clouds.map(\.k).max() ?? 0; return s.trouble == nil }; print("stink: patches", bad, "clean after", t); XCTAssertNil(s.trouble); XCTAssertEqual(s.gym.life.wreck.stink, 0); XCTAssertEqual(worst, 0); sane(s)
        s = busy(8); s.setOff(.stink); let d0 = s.gym.day; _ = run(s, 1000) { s.gym.day > d0 }; print("stink: left overnight", s.gym.life.wreck.stink); if s.gym.life.wreck.stink > 0 { _ = run(s, 200) { s.trouble != nil }; XCTAssertEqual(s.trouble?.kind, .stink) }
    }
    /// The same in the big gym, with people on ropes and a roof twice as high.
    func testTroubleUpstairs() {
        let s = Sim(Gym.start("local", seed: 5, name: "Test")); s.gym.money = 400000; s.gym.unlimited = true; for c in Content.shared.courses { s.gym.unlocks += c.gives }; XCTAssertTrue(s.raiseRoof())
        func put(_ t: String, _ width: Int) { let b = Gym.bounds; for rot in [0, 1, 3, 2] { for z in Int(b.z0)..<Int(b.z1) { for x in Int(b.x0)..<Int(b.x1) where s.gym.objection(type: t, wall: true, width: width, x: x, z: z, rot: rot) == nil { _ = s.build(type: t, wall: true, width: width, color: "#8b9096", x: x, z: z, rot: rot); return } } } }
        for (t, w) in [("r_vertical", 7), ("r_auto", 5), ("l_lead", 6), ("b_crack", 4), ("b_ice", 5)] where Content.shared.walls.contains(where: { $0.id == t }) { put(t, w) }; print("walls", s.gym.walls.map(\.type)); while s.gym.day < 2 { s.tick(0.1) }
        for d in [Disaster.holds, .nado, .oil, .stink] {
            for _ in 0..<60000 where s.notNow(d) != nil || s.visitorsNow < 5 || !s.agents.contains(where: { $0.climb?.kind != .free && $0.climb != nil }) { s.tick(0.1); if d == .holds, s.gym.jobs.isEmpty, s.brokenWalls.isEmpty { continue }; if s.gym.minute < 430 { for w in s.brokenWalls { s.newRoutes(w.id, by: nil, quiet: true) } } }
            XCTAssertNil(s.setOff(d)); var n = 0, long = 0.0, out = 0; let t = run(s, 900) { n = max(n, s.trouble?.runners.count ?? 0); if let q = s.trouble?.runners { for r in q where r.at == .run && r.way == 0 && !s.within(r.x, r.z) && r.z < Gym.door.inside.z { out += 1 } }; if s.crisis != nil, long == 0 { long = 1; s.pick(0) }; return s.trouble == nil }
            print(d, "over after", t, "running", n, "outside", out, "broken", s.brokenWalls.count); XCTAssertNil(s.trouble); XCTAssertLessThan(out, 40); sane(s); s.settle(); _ = run(s, 60) { false }
        }
        for a in s.agents where a.climb == nil && a.belays == nil { XCTAssertFalse(a.path.count > 400) }
    }
    /// They come round now and then by themselves, and never close together.
    func testDisasterDays() {
        let s = play(seed: 9, days: 1); var days: [Int] = []; for d in 2..<400 { s.gym.day = d; s.gym.life.wreck.minute = 0; s.planDisaster(); if s.gym.life.wreck.minute > 0 { days.append(d); s.gym.life.wreck.last = d; s.gym.life.wreck.had = Array((s.gym.life.wreck.had + [s.gym.life.wreck.next]).suffix(2)) } }
        print("disasters on", days); XCTAssertGreaterThan(days.count, 4); XCTAssertGreaterThanOrEqual(days.first!, 12); for (a, b) in zip(days, days.dropFirst()) { XCTAssertGreaterThanOrEqual(b - a, 20) }
    }
}
