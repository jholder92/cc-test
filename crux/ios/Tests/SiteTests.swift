import XCTest
@testable import GymCore

/// The bigger gyms: do people come, climb and go home happy in every one, and can every goal be reached?
extension PlayTests {
    private func week(_ site: String, days: Int = 3) {
        defer { Content.enter("arch") }; let s = Sim(Gym.start(site, seed: 4, name: "T")), here = Content.site(site); XCTAssertEqual(Content.here, site); XCTAssertFalse(here.hello.isEmpty)
        for w in s.gym.walls { XCTAssertTrue(w.def.tall <= Content.shared.arch.height + 1e-6, "\(site): \(w.type) is taller than the room") }
        if s.gym.walls.isEmpty { s.gym.unlimited = true; var d = Dice(5); for r in ["setter", "reception"] where !s.gym.team.contains(where: { $0.role == r }) { let w = Gym.worker(&s.gym, &d, role: r, skill: 0.6); s.gym.team.append(w) }; if s.gym.providing("checkin").isEmpty { let q = Content.shared.lot.entrance; XCTAssertNotNil(s.build(type: "desk", wall: false, width: 0, color: "", x: q.x + 4, z: q.z - 5, rot: 0)) }; XCTAssertNotNil(s.build(type: "shoe_rack", wall: false, width: 0, color: "", x: Content.shared.lot.entrance.x + 8, z: Content.shared.lot.entrance.z - 5, rot: 0)); let b = Gym.bounds; for (t, w) in [("b_vertical", 5), ("b_slab", 5)] { var done = false; for x in Int(b.x0)...Int(b.x1) where !done { for z in Int(b.z0)...Int(b.z1) where !done && s.gym.objection(type: t, wall: true, width: w, x: x, z: z, rot: 0) == nil { XCTAssertNotNil(s.build(type: t, wall: true, width: w, color: "#c8a57a", x: x, z: z, rot: 0)); done = true } }; XCTAssertTrue(done, "\(site): nowhere for \(t)") } }
        for _ in 0..<days * 12_000 { s.tick(0.1); s.finishedDay = nil; if s.gym.day > days { break } }
        let b = s.gym.books, seen = b.reduce(0) { $0 + $1.visitors }, happy = b.isEmpty ? 0 : b.reduce(0) { $0 + $1.happy } / Double(b.count); print("site", site, "days", b.count, "visitors", seen, "tops", s.gym.totalSends, "happy", (happy * 100).rounded(), "money", Int(s.gym.money), "members", s.gym.members)
        XCTAssertGreaterThan(seen, 15, site); XCTAssertGreaterThan(s.gym.totalSends, 10, site)
        for o in here.arch.objectives { let p = s.gym.progress(o); XCTAssertTrue(p.isFinite); print("  ", o.label, p, "/", o.target) }
        // a saved copy opens again as it was
        let g = Keep.open(try! JSONEncoder().encode(s.gym))!; XCTAssertEqual(g.site, site); XCTAssertEqual(g.tally, s.gym.tally)
        let t0 = Date(), l = LightField(s.gym, openings: [], sun: V3(0.68, -0.61, -0.41)); print("  light", String(format: "%.2f s", Date().timeIntervalSince(t0))); _ = l
    }
    func testSiteHackney() { week("hackney") }
    func testSiteChurch() { week("urban") }
    func testSiteMega() { week("mega") }
    func testSiteComp() { week("comp") }
    func testSiteCommunity() { week("community") }
    func testSiteSandbox() { week("sandbox") }
    func testSiteEmpty() { week("sandbox_empty") }
    /// Every kind of goal has something that counts towards it, and coaches earn their keep.
    func testSiteGoals() {
        defer { Content.enter("arch") }; let known: Set<String> = ["walls_disc", "members", "objects", "cleanliness", "grade", "bigEvents", "walls_roped", "profitWeeks", "staff", "stars", "disciplines", "satisfaction", "routes_band", "staff_role", "cafe_total", "proVisits", "groups", "event", "classesRun"]
        for g in Content.shared.gyms { for o in g.arch.objectives { XCTAssertTrue(known.contains(o.kind), "\(g.id): \(o.kind)"); if o.kind == "event" { XCTAssertTrue(Content.shared.nights.contains { $0.id == o.param }, o.param ?? "") } } }
        for g in Content.shared.grades { for o in g.checks { XCTAssertTrue(known.contains(o.kind), "grade \(g.n): \(o.kind)") } }
        XCTAssertEqual(Content.shared.gyms.filter { $0.open(0) }.map(\.id), ["arch", "sandbox_empty", "sandbox"].sorted { a, b in let l = Content.shared.gyms.map(\.id); return l.firstIndex(of: a)! < l.firstIndex(of: b)! }); XCTAssertEqual(Content.shared.gyms.filter { $0.open(9) }.count, Content.shared.gyms.count)
        let s = Sim(Gym.start("comp", seed: 2, name: "C")); XCTAssertTrue(s.gym.roles.contains { $0.id == "coach" }); XCTAssertNil(s.gym.nextSite); var d = Dice(3); let w = Gym.worker(&s.gym, &d, role: "coach", skill: 0.8); s.gym.team.append(w)
        for _ in 0..<30_000 { s.tick(0.1); s.finishedDay = nil }; let paid = s.gym.books.reduce(0.0) { $0 + ($1.income["Coaching"] ?? 0) } + (s.gym.today.income["Coaching"] ?? 0); print("coaching", paid); XCTAssertGreaterThan(paid, 0)
    }
}
