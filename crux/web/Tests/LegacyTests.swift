import XCTest
@testable import GymCore

extension PlayTests {
    /// Codes from the original browser game, made by running it: point OLD_GYMS at a folder of them (`scripts/oldgyms.ts` writes one).
    func testLegacy() throws {
        defer { Content.enter("arch") }
        guard let dir = ProcessInfo.processInfo.environment["OLD_GYMS"], let files = try? FileManager.default.contentsOfDirectory(atPath: dir).filter({ $0.hasSuffix(".txt") }).sorted(), !files.isEmpty else { print("no old gyms to try"); return }
        for f in files {
            let code = try String(contentsOfFile: dir + "/" + f, encoding: .utf8), raw = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: dir + "/" + f.replacingOccurrences(of: ".txt", with: ".json")))) as! [String: Any]; let t0 = Date()
            XCTAssertTrue(Legacy.likely(code)); guard let g = Legacy.gym(code: "  " + code.prefix(300) + "\n " + code.dropFirst(300) + "\n") else { XCTFail("couldn't open " + f); continue }; let took = Date().timeIntervalSince(t0)
            func n(_ k: String) -> [[String: Any]] { raw[k] as? [[String: Any]] ?? [] }; let routes = n("walls").filter { Content.wall($0["type"] as! String).group != "Kids" }.flatMap { $0["routes"] as? [[String: Any]] ?? [] }, members = n("people").filter { ($0["membership"] as? String ?? "none") != "none" && ($0["lapsed"] as? Bool) != true }
            XCTAssertEqual(g.money, (raw["money"] as! NSNumber).doubleValue, accuracy: 0.01); XCTAssertEqual(g.day, raw["day"] as? Int); XCTAssertEqual(g.name, raw["gymName"] as? String); XCTAssertEqual(g.walls.count, n("walls").count, f); XCTAssertEqual(g.objects.count, n("objects").count, f); XCTAssertEqual(g.team.count, n("staff").count, f); XCTAssertEqual(g.members, members.count, f)
            let mine = Set(g.walls.flatMap(\.routes).map(\.name)), lost = routes.filter { !mine.contains($0["name"] as! String) }; XCTAssertLessThanOrEqual(lost.count, 0, f); var gaps: [String] = []; for w in g.walls { let old = n("walls").first { $0["id"] as? Int == w.id }?["routes"] as? [[String: Any]] ?? []; for r in w.routes { if let o = old.first(where: { $0["name"] as? String == r.name && $0["setDay"] as? Int == r.day }), case let was = (o["grade"] as! NSNumber).doubleValue, abs(was - r.grade) > 0.01 { gaps.append("\(w.type) \(was) -> \(r.grade)") } } }
            func odd(_ g: Gym) -> Set<String> { g.enter(); var l: Set<String> = []; for o in g.objects { if let m = g.objection(type: o.type, wall: false, width: 0, x: o.x, z: o.z, rot: o.rot, except: o.id) { l.insert("\(o.type): \(m)") } }; for w in g.walls { if let m = g.objection(type: w.type, wall: true, width: w.width, x: w.x, z: w.z, rot: w.rot, except: w.id) { l.insert("\(w.type): \(m)") } }; return l }
            let fresh = odd(Gym.start(g.site, seed: 1, name: "F")), bad = odd(g).subtracting(fresh); XCTAssertEqual(bad, [], f)
            let s = Sim(g); var most = 0, climbs = 0; while s.gym.day < g.day + 3 { s.tick(0.034); if s.finishedDay != nil { s.finishedDay = nil }; most = max(most, s.agents.count); climbs = max(climbs, s.agents.filter { $0.climb != nil }.count) }
            print("LEGACY", f, "opened in \(Int(took * 1000)) ms, day \(g.day) -> \(s.gym.day), £\(Int(g.money)) -> £\(Int(s.gym.money)), members \(g.members) -> \(s.gym.members), walls \(g.walls.count), routes \(routes.count) lost \(lost.count) regraded \(gaps), things \(g.objects.count), parts \(g.parts.count), floors \(g.floors.count), most in \(most), climbing \(climbs), sends \(s.gym.totalSends - g.totalSends)", "new trouble:", bad)
            XCTAssertNotNil(Keep.open(try JSONEncoder().encode(s.saved)))
        }
        // nonsense never gets through, and never brings the game down
        let good = try String(contentsOfFile: dir + "/" + files[0], encoding: .utf8); for bad in ["", "GYM1-", "hello", "GYM1-!!!!", String(good.prefix(good.count / 2)), String(good.dropLast(400)), "GYM1-" + String(good.dropFirst(305)), good.replacingOccurrences(of: "a", with: "b")] { XCTAssertNil(Legacy.gym(code: bad)) }
        var d = Dice(5); var b = Array(good.utf8); for _ in 0..<40 { let i = d.int(30, b.count - 5), was = b[i]; b[i] = UInt8(d.int(65, 90)); _ = Legacy.gym(code: String(decoding: b, as: UTF8.self)); b[i] = was }
        Content.enter("arch"); _ = Legacy.gym(code: good); XCTAssertEqual(Content.here, "arch")
    }
    /// Ropes are on the list for the third grade: the Arch can never have them, the Local Wall can once the roof goes up.
    func testTooLow() {
        defer { Content.enter("arch") }; var seen: [String: Bool] = [:]; for id in Content.shared.gyms.map(\.id) { var g = Gym.start(id, seed: 1, name: "T"); g.walls = []; g.enter(); g.grade = 2; seen[id] = g.nextGrade!.checks.contains { g.tooLow($0) } }
        XCTAssertEqual(seen.filter(\.value).map(\.key), ["arch"])
    }
}
