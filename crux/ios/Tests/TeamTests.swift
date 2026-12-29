import XCTest
@testable import GymCore

/// The people who work here.
extension PlayTests {
    func testTeam() throws {
        let s = play(seed: 21, days: 1); s.gym.money = 60_000; for r in ["cleaner", "instructor", "manager"] { if let w = s.gym.applicants.first(where: { $0.role == r }) { s.hire(w) } }; XCTAssertGreaterThan(s.gym.team.count, 3)
        // nowhere to sit, and paid too little: it shows, and it can be put right
        var tasks: [String: Int] = [:]; let cheap = s.gym.team[0].id; s.pay(cheap, s.gym.team[0].hopes * 0.8); let was = s.gym.team[0].mood
        func run(_ days: Int) { let end = s.gym.day + days; while s.gym.day < end { s.tick(0.1); if s.gym.life.choice != nil { s.answer(s.gym.life.choice!.options.last!.key) }; if Int(s.time * 10) % 10 == 0 { for a in s.agents where a.worker != nil { tasks[a.task, default: 0] += 1; if a.resting { XCTAssertTrue(a.task.hasPrefix("On a break") || a.task == "Locking up", a.task) } } } } }
        run(3); print(tasks.sorted { $0.value > $1.value }.prefix(14)); XCTAssertGreaterThan(tasks["On a break, standing up"] ?? 0, 10); let w = try XCTUnwrap(s.gym.team.first { $0.id == cheap }); XCTAssertLessThan(w.mood, was); XCTAssertEqual(s.gym.asks(w)?.ask, .pay); try XCTUnwrap(s.remedy(w)).go(); XCTAssertNotEqual(s.gym.asks(s.gym.team.first { $0.id == cheap }!)?.ask, .pay)
        let b = Gym.bounds; put: for z in Int(b.z0)..<Int(b.z1) { for x in Int(b.x0)..<Int(b.x1) where s.build(type: "staff_table", wall: false, width: 0, color: "", x: x, z: z, rot: 0) != nil { print("table", x, z); break put } }; XCTAssertGreaterThan(s.gym.staffSeats, 0); tasks = [:]; run(3); print(tasks["On a break"] ?? 0, s.gym.team.map { "\($0.role) \($0.mood) \($0.tired) sat \($0.sat) stood \($0.stood) worn \($0.worn) \($0.traits)" }); XCTAssertGreaterThan(tasks["On a break"] ?? 0, 10); XCTAssertGreaterThan(s.gym.team.map(\.mood).reduce(0, +) / Double(s.gym.team.count), 0.6)
        // part days
        let c = try XCTUnwrap(s.gym.team.first { $0.role == "cleaner" }), i = try XCTUnwrap(s.gym.team.first { $0.role == "instructor" }); s.shift(c.id, "early"); s.shift(i.id, "late"); run(1); while s.gym.minute < 700 { s.tick(0.1) }; XCTAssertTrue(s.agents.contains { $0.worker == c.id }); XCTAssertFalse(s.agents.contains { $0.worker == i.id }); while s.gym.minute < 1000 { s.tick(0.1) }; XCTAssertFalse(s.agents.contains { $0.worker == c.id }); XCTAssertTrue(s.agents.contains { $0.worker == i.id })
        // a course
        let before = s.gym.team.first { $0.id == c.id }!.skill; XCTAssertTrue(s.train(c.id)); XCTAssertFalse(s.train(c.id)); run(1); XCTAssertFalse(s.agents.contains { $0.worker == c.id }); run(1); XCTAssertGreaterThan(s.gym.team.first { $0.id == c.id }!.skill, before + 0.08); XCTAssertTrue(s.agents.contains { $0.worker == c.id })
        // falling out, and making up
        let (p, q) = (s.gym.team[0].id, s.gym.team[1].id); s.setBond(p, q, -0.8); XCTAssertNotNil(s.gym.worstPair); XCTAssertTrue(s.gym.feelings(s.gym.team[0]).contains { $0.id == "clash" }); for how in ["talk", "split", "leave"] { s.setBond(p, q, -0.8); s.shift(p, "all"); s.shift(q, "all"); var x = try XCTUnwrap(Happening.clash.ask(s)); x.kind = "clash"; x.id = 5; s.gym.life.choice = x; s.answer(how); if how == "split" { XCTAssertNil(s.gym.worstPair) } }
        let back = try XCTUnwrap(Keep.open(JSONEncoder().encode(s.saved))); XCTAssertEqual(back.team.map(\.traits), s.gym.team.map(\.traits)); XCTAssertEqual(back.life.bonds.count, s.gym.life.bonds.count)
    }
}
