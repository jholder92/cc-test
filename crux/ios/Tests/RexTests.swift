import XCTest
@testable import GymCore

extension PlayTests {
    private func full(_ site: String, _ seed: Int) -> Sim {
        let s = Sim(site == "arch" ? Gym.arch(seed: seed, name: "Test") : Gym.start(site, seed: seed, name: "Test")); s.gym.money = 90000
        for _ in 0..<30000 where s.visitorsNow < 9 || s.notNow(.rex) != nil { s.tick(0.1) }; return s
    }
    /// The whole visit: what it eats and bites, whether any of it goes through a wall, and whether everybody gets away afterwards.
    private func visit(_ site: String, _ seed: Int, pay: Bool) {
        let s = full(site, seed), kids = Set(s.gym.people.filter { $0.age < 18 || $0.friend }.map(\.id)), staff = s.gym.team.count, here = s.visitorsNow, start = s.gym.money; XCTAssertNil(s.setOff(.rex)); let r = s.trouble!.rex!, rig = LizardRig(), dt = 0.034
        var t = 0.0, seen: [Lizard.Stage] = [], deep = 0.0, deepAt = "", cards = 0, slow = 0.0, jump = 0.0, last = r.body, steps = 0, folded = 0, high = 0.0, stretched = 0.0, cost = 0.0
        while s.trouble != nil, t < 1100 {
            let a = Date(); s.tick(dt); slow = max(slow, Date().timeIntervalSince(a)); t += dt; steps += 1; if seen.last != r.stage { seen.append(r.stage); print(site, seed, pay ? "pay" : "wait", Int(t), r.stage, "eaten", r.eaten.count, "bitten", r.bitten.count, "at", (r.x * 10).rounded() / 10, (r.z * 10).rounded() / 10) }
            if s.crisis != nil { cards += 1; s.pick(pay ? 0 : 1) }
            if steps % 3 == 0 { let b = Date(); rig.update(dt * 3, r, ground: s.ground) { !s.within($0, $1) || s.nav.open($0, $1) }; cost += Date().timeIntervalSince(b); for (p, q) in zip(rig.pos, rig.rot) { XCTAssertTrue(p.x.isFinite && p.y.isFinite && p.z.isFinite && q.w.isFinite) }; high = max(high, rig.pos[4].y); let n = (rig.pos[4] - rig.pos[2]).length; stretched = max(stretched, n); for b in rig.bones { XCTAssertTrue(b.at.x.isFinite && b.size.isFinite) } }
            for (p, q) in zip(r.body, last) { jump = max(jump, hypot(p.x - q.x, p.z - q.z) / dt) }; last = r.body
            // how far its hips and shoulders get into something solid
            if let f = s.trouble?.clearance { for i in 6...8 where s.within(r.body[i].x, r.body[i].z) && f.inWall(r.body[i].x, r.body[i].z) { folded += 1 }; let c = f.room(r.x, r.z); if s.within(r.x, r.z), r.down == 0, 0.5 - c > deep { deep = 0.5 - c; deepAt = "\(r.stage) \(r.x) \(r.z)" } }
        }
        print(site, seed, pay ? "pay" : "wait", "over", Int(t), "cards", cards, "eaten", r.eaten.count, "of", here, "bitten", r.bitten.count, "holes", s.gym.walls.reduce(0) { $0 + ($1.bites?.count ?? 0) }, "deep", deep, deepAt, "in walls", folded, "fastest", jump, "slowest tick", slow, "neck", stretched, "head", high, "rig", cost / Double(max(1, steps / 3)))
        XCTAssertNil(s.trouble); XCTAssertNil(s.crisis); XCTAssertFalse(s.agents.contains { $0.part != nil }); XCTAssertGreaterThan(r.eaten.count, 0); XCTAssertLessThan(r.eaten.count, 10); XCTAssertGreaterThan(r.bitten.count, 0); XCTAssertEqual(s.gym.team.count, staff); XCTAssertLessThan(jump, 14); XCTAssertLessThan(slow, 0.12)
        XCTAssertTrue(kids.allSatisfy { id in s.gym.people.contains { $0.id == id } }, "it ate somebody it shouldn't have"); if pay { XCTAssertLessThan(s.gym.money, start); XCTAssertEqual(r.darts.count, Sim.darts); XCTAssertTrue(seen.contains(.away)) } else { XCTAssertTrue(seen.contains(.off)) }
        // life goes on, the walls can be mended, and it's all still there after a save
        for _ in 0..<900 { s.tick(0.1) }; for a in s.agents { XCTAssertTrue(a.x.isFinite && a.z.isFinite); XCTAssertNotEqual(a.clip, "munched0"); XCTAssertTrue(a.flight.isEmpty, "\(a.name) still running") }
        let again = Keep.open(try! JSONEncoder().encode(s.saved)); XCTAssertEqual(again?.walls.compactMap(\.bites).count, s.gym.walls.compactMap(\.bites).count); for w in s.brokenWalls { s.newRoutes(w.id, by: nil, quiet: true) }; XCTAssertTrue(s.gym.walls.allSatisfy { $0.bites == nil })
    }
    func testRexArchPay() { visit("arch", 3, pay: true) }
    func testRexArchWait() { visit("arch", 5, pay: false) }
    func testRexLocalPay() { defer { Content.enter("arch") }; visit("local", 4, pay: true) }
    func testRexLocalWait() { defer { Content.enter("arch") }; visit("local", 6, pay: false) }
}
