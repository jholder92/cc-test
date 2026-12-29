import XCTest
@testable import GymCore

extension PlayTests {
    /// Shouting keeps people on the wall, filling the meter brings the mirrorball down, and people can be picked up and put down anywhere.
    func testHandsOn() {
        for site in ["arch", "local"] {
            let s = Sim(Gym.start(site, seed: 12, name: "T")); var shouts = 0, saved = 0, lifts = 0, refused = 0, d = Dice(3)
            for i in 0..<60_000 { s.tick(0.05); s.finishedDay = nil; s.sounds = []; s.pops = []
                if let a = s.shaky.first, let c = a.climb { XCTAssertEqual(c.phase, .pause); XCTAssertTrue(s.shout(a)); XCTAssertFalse(s.shout(a)); shouts += 1; if c.failAt < 0 { saved += 1 } }
                if i % 900 == 0, let a = s.agents.randomElement(using: &d) { if s.pickUp(a) { lifts += 1; let b = Gym.bounds; for _ in 0..<40 { s.carry(a, x: d.range(b.x0 - 3, b.x1 + 3), z: d.range(b.z0 - 3, b.z1 + 3)); s.tick(0.05) }; s.putDown(a); XCTAssertNil(a.held); XCTAssertTrue(s.nav.open(a.x, a.z)) } else { refused += 1; XCTAssertNotNil(s.cannotLift(a)) } }
            }
            print(site, "shouts", shouts, "saved", saved, "tops", s.gym.life.fun.tops, "parties", s.gym.life.fun.parties, "lifts", lifts, "refused", refused, "buzz", s.gym.life.buzz, "day", s.gym.day); XCTAssertGreaterThan(shouts, 10); XCTAssertGreaterThan(saved * 10, shouts * 6); XCTAssertGreaterThan(lifts, 10); XCTAssertGreaterThan(s.gym.life.fun.parties, 0)
        }
    }
    /// Every kind of surprise can happen, and none of them is ever the same two days running.
    func testSurprises() {
        let s = Sim(Gym.start("arch", seed: 5, name: "T")); while s.gym.minute < 600 { s.tick(0.1) }; let clips = s.gym.biners
        s.surprise("pigeon"); XCTAssertNotNil(s.pigeon); for _ in 0..<3 { s.shooPigeon() }; XCTAssertEqual(s.gym.life.fun.pigeons, 1); s.shooPigeon(); XCTAssertEqual(s.gym.life.fun.pigeons, 1)
        s.surprise("gold"); guard let g = s.gold else { XCTFail("nowhere to hide it"); return }; XCTAssertGreaterThan(g.at.y, 0.5); s.findGold(); XCTAssertEqual(s.gym.biners, clips + 1); XCTAssertNil(s.gold); s.findGold(); XCTAssertEqual(s.gym.biners, clips + 1)
        for t in ["neon", "tash", "hats"] { s.surprise(t); XCTAssertEqual(s.gym.theme?.rawValue, t) }
        s.surprise("trip"); for _ in 0..<600 { s.tick(0.1) }; let kids = s.agents.filter { $0.pupil }.count; print("pupils", kids); XCTAssertGreaterThan(kids, 3); s.goOff(); XCTAssertTrue(s.gym.buzzing); let n = s.gym.clock; while s.gym.clock < n + 80 { s.tick(0.1) }; XCTAssertFalse(s.gym.buzzing)
        var last = "", seen = Set<String>(); for _ in 0..<40 { s.gym.day += 1; s.gym.minute = 412; s.planSurprise(); if let q = s.gym.life.fun.surprise, q.id != "none" { XCTAssertNotEqual(q.id, last); last = q.id; seen.insert(q.id) } }; print("surprises", seen.sorted()); XCTAssertGreaterThan(seen.count, 5)
    }
    /// The golden hold is never inside something, everybody dresses for the day, and the mirrorball's lights stay in the room.
    func testDressingUp() {
        let s = Sim(Gym.start("local", seed: 8, name: "T")), pack = PlayTests.pack("people"), goods = PlayTests.pack("extras"); for _ in 0..<9000 { s.tick(0.1); s.finishedDay = nil }
        for _ in 0..<200 where s.hideGold() { let g = s.gold!, w = s.gym.walls.first { $0.id == s.goldWall }!, q = w.frame.inside(g.at); for v in w.volumes ?? [] { XCTAssertLessThan(v.height(q.x, q.y), 0.02) } }
        for t in ["neon", "tash", "hats"] { s.surprise(t); for a in s.agents where a.person != nil { let c = s.costume(a); for n in [c.hat, c.tash].compactMap({ $0 }) { XCTAssertNotNil(goods.head.items![n], n) }; if t == "hats" { XCTAssertNotNil(c.hat) }; if t == "neon", s.person(a.person)?.friend != true { XCTAssertFalse(c.plain); XCTAssertNotEqual(c.top, c.bottom) } } }
        var c = Costume(); c.top = "#e8f03c"; c.bottom = "#ff5fa8"; let start = Date(); for h in pack.head.people! { let was = pack.colours(pack.head.meshes[h.mesh])!, now = pack.dyed(h, c), n = zip(was, now).filter { $0 != $1 }.count; XCTAssertEqual(was.count, now.count); XCTAssertGreaterThan(n * 100, was.count * 15, h.tag); XCTAssertLessThan(n * 100, was.count * 85, h.tag) }; print("dyeing", Date().timeIntervalSince(start) / Double(pack.head.people!.count))
        for site in ["arch", "local"] { let g = Gym.start(site, seed: 3, name: "T"); Content.enter(site); let b = Gym.bounds, at = V3((b.x0 + b.x1) / 2, Sparkle.drop(1), (b.z0 + b.z1) / 2); for k in 0..<60 { let q = Sparkle.spots(g, at, turn: Double(k) * 0.3, glow: 1); XCTAssertGreaterThan(q.p.count, 200); for i in stride(from: 0, to: q.p.count, by: 4) { let m = (q.p[i] + q.p[i + 2]) * 0.5; XCTAssertTrue(Double(m.x) > b.x0 - 0.1 && Double(m.x) < b.x1 + 0.1 && Double(-m.z) > b.z0 - 0.1 && Double(-m.z) < b.z1 + 0.1 && m.y > -0.01) } } }
    }
}
