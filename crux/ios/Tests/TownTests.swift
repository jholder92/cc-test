import XCTest
@testable import GymCore

/// Life around the gym: weather, sponsors, challenges, reviews, awards and the odd penguin.
extension PlayTests {
    private func neighbourly(_ s: Sim) {
        if let c = s.gym.life.choice { let affordable = c.options.filter { !$0.detail.hasPrefix("£") }; s.answer((affordable.first ?? c.options[0]).key) }
        if s.gym.life.challenge?.state == "offer" { s.answer(challenge: true) }; for o in s.gym.life.offers { _ = s.sign(o.brand) }
    }
    func testTown() {
        var won = 0, lost = 0, reviews = 0, awards = 0, sponsors = 0.0, regulars = 0, leaks = 0, asked = Set<String>(), sky: [String: Int] = [:]; let begun = Date()
        for seed in [11, 12] {
            let s = play(seed: seed, days: 1); var was = -1, first = [String: Int]()
            while s.gym.day < 31 { s.tick(0.1); neighbourly(s); if s.gym.day != was { was = s.gym.day; sky[s.gym.life.now.rawValue, default: 0] += 1; if was % 9 == 0 { for w in s.gym.walls { _ = s.reset(w.id) } }; if s.gym.life.leak != nil { leaks += 1 }; if was == 3, let r = s.gym.applicants.first(where: { $0.role == "cleaner" }) { s.hire(r) } }; if s.finishedDay != nil { s.finishedDay = nil }; for n in s.gym.notes.suffix(3) where first[n.title] == nil { first[n.title] = n.day } }
            let l = s.gym.life; won += l.past.filter { $0.state == "won" }.count; lost += l.past.filter { $0.state == "lost" }.count; reviews += l.reviews.count; awards += l.awards.count; regulars += l.regulars.filter { $0.done != nil }.count; sponsors += s.gym.books.reduce(0) { $0 + ($1.income["Sponsors"] ?? 0) }; asked.formUnion(l.asked.keys)
            print("seed", seed, "money", Int(s.gym.money), "rep", s.gym.rep, "members", s.gym.members, "biners", s.gym.biners, "past", l.past.map { "\($0.kind) \($0.done)/\($0.need) of \($0.n)" }, "reviews", l.reviews.map { "\($0.overall) \($0.scores.map(\.value))" }, "awards", l.awards.map { a in a.results.map { r in "\(r.id) \((r.list.firstIndex { $0.you } ?? 9) + 1)" } }, "deals", l.deals.map(\.brand), "threat", s.gym.threat, "posts", l.feed.count, "regulars", l.regulars.map { "\($0.goal) \($0.n)/\($0.target)" }, "cat", l.cat.map { "\($0.name) \($0.x) \($0.z)" } ?? "none"); print("  ", l.feed.suffix(12).map { "\($0.who): \($0.text)" })
            XCTAssertGreaterThan(s.gym.members, 30)
        }
        print("won", won, "lost", lost, "reviews", reviews, "awards", awards, "sponsors", sponsors, "regulars", regulars, "leaky days", leaks, "asked", asked.sorted(), sky, Date().timeIntervalSince(begun))
        XCTAssertGreaterThan(won, 0); XCTAssertGreaterThan(reviews, 1); XCTAssertEqual(awards, 4); XCTAssertGreaterThan(sponsors, 500); XCTAssertGreaterThan(asked.count, 5)
    }
    /// A year of weather: some of everything, in the right seasons.
    func testWeather() {
        var d = Dice(5), n: [Weather: Int] = [:], last: Weather?; for day in 0..<11_200 { let w = Weather.roll(day, after: last, &d); n[w, default: 0] += 1; last = w; if w == .snow || w == .frost { XCTAssertLessThan(Weather.warmth(day), 0.999) }; if w == .heat { XCTAssertGreaterThan(Weather.warmth(day), 0.001) } }
        print(n.map { "\($0.key.rawValue) \($0.value / 112)%" }.sorted()); XCTAssertEqual(n.count, 8); let pull: Double = n.reduce(0) { $0 + Double($1.value) * $1.key.demand } / 11_200; XCTAssertEqual(pull, 1, accuracy: 0.04); XCTAssertLessThan(LightField.hour(720, .storm).strong, LightField.hour(720).strong * 0.4)
    }
    /// Every question has an answer that works, whichever you pick.
    func testChoices() throws {
        let s = play(seed: 3, days: 2); while !(s.gym.minute > 1050 && s.visitorsNow > 6) { s.tick(0.1) }; var seen = 0
        for h in Happening.light + Happening.business { for i in 0..<3 {
            s.gym.life.choice = nil; s.gym.life.deals = [Deal(brand: "southface", since: 1, until: 40, pay: 100), Deal(brand: "pantagonia", since: 1, until: 40, pay: 100)]; guard var c = h.ask(s) else { continue }; guard i < c.options.count else { continue }; c.kind = h.id; c.id = 900 + seen; s.gym.life.choice = c; seen += 1
            XCTAssertGreaterThan(c.options.count, 1); XCTAssertEqual(Set(c.options.map(\.key)).count, c.options.count); XCTAssertNotNil(Happening.of(h.id)); s.answer(c.options[i].key); XCTAssertNil(s.gym.life.choice, h.id); XCTAssertTrue((0...5).contains(s.gym.rep)); for _ in 0..<20 { s.tick(0.1) } } }
        print("answers tried", seen); XCTAssertGreaterThan(seen, 70); XCTAssertNotNil(s.gym.life.cat); let back = try XCTUnwrap(Keep.open(JSONEncoder().encode(s.saved))); XCTAssertEqual(back.life.feed.count, s.gym.life.feed.count); XCTAssertEqual(back.life.boosts.count, s.gym.life.boosts.count)
        // only one of two companies that can't stand each other
        s.gym.life.deals = []; s.gym.life.offers = [Offer(brand: "southface", until: 99), Offer(brand: "pantagonia", until: 99)]; XCTAssertNil(s.sign("southface")); XCTAssertNil(s.sign("pantagonia")); XCTAssertEqual(s.gym.life.deals.map(\.brand), ["pantagonia"]); XCTAssertGreaterThan(s.gym.banners.count, 0)
        XCTAssertNil(s.toggleRule("brush")); XCTAssertNil(s.toggleRule("liquid")); XCTAssertNotNil(s.toggleRule("quiet")); XCTAssertNil(s.toggleRule("brush"))
    }
    /// A leak drips, gets worse, and can be mended.
    func testLeak() {
        let s = play(seed: 6, days: 6); s.gym.life.weather = [.storm, .storm, .storm, .storm]; var n = 0; while s.gym.life.leak == nil && n < 400_000 { s.tick(0.1); s.finishedDay = nil; if s.gym.life.now != .storm { s.gym.life.weather = [.storm, .storm, .storm, .storm] }; if s.gym.life.choice != nil && s.gym.life.choice?.kind != "leak" { s.gym.life.choice = nil }; n += 1 }
        guard let l = s.gym.life.leak else { XCTFail("never leaked"); return }; print("leak on day", s.gym.day, l.x, l.z, s.gym.roofCosts); XCTAssertEqual(s.gym.life.choice?.kind, "leak"); XCTAssertTrue(s.nav.open(l.x, l.z)); s.answer("bucket"); XCTAssertEqual(s.gym.life.leak?.bucket, true); let dear = s.gym.roofCosts.repair, day = s.gym.day; while s.gym.day == day { s.tick(0.1) }; XCTAssertGreaterThan(s.gym.roofCosts.repair, dear); s.gym.money = 50_000; XCTAssertNil(s.fixRoof("repair")); XCTAssertNil(s.gym.life.leak); XCTAssertGreaterThan(s.gym.life.sound, s.gym.day + 50)
    }
}
