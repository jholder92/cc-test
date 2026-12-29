import XCTest
@testable import GymCore

extension PlayTests {
    private func rich(_ site: String = "arch", _ seed: Int = 3) -> Sim { var g = Gym.start(site, seed: seed, name: "T"); g.money = 200000; g.grade = 5; g.rep = 4; for c in Content.shared.courses { g.unlocks += c.gives }; for q in Content.shared.grades { g.unlocks += q.gives }; return Sim(g) }
    private func same(_ a: Gym, _ b: Gym) { XCTAssertEqual(a.money, b.money); XCTAssertEqual(a.objects.map { [$0.id, $0.x, $0.z, $0.rot] }.sorted { $0[0] < $1[0] }, b.objects.map { [$0.id, $0.x, $0.z, $0.rot] }.sorted { $0[0] < $1[0] }); XCTAssertEqual(a.walls.map(\.id).sorted(), b.walls.map(\.id).sorted()); XCTAssertEqual(Set(a.parts), Set(b.parts)); XCTAssertEqual(a.floors, b.floors) }
    func testUndo() {
        let s = rich(), start = s.gym; XCTAssertNil(s.canUndo); XCTAssertNotNil(s.undo())
        var spot: (Int, Int)?; for z in 9..<26 { for x in 9..<23 where spot == nil && s.gym.objection(type: "sofa", wall: false, width: 0, x: x, z: z, rot: 0) == nil { spot = (x, z) } }
        let id = s.build(type: "sofa", wall: false, width: 0, color: "", x: spot!.0, z: spot!.1, rot: 0)!; let built = s.gym
        var to: (Int, Int)?; for z in 9..<26 { for x in 9..<23 where to == nil && (x, z) != spot! && s.gym.objection(type: "sofa", wall: false, width: 0, x: x, z: z, rot: 1, except: id) == nil { to = (x, z) } }
        XCTAssertTrue(s.move(id, x: to!.0, z: to!.1, rot: 1)); let moved = s.gym; s.sell(id); XCTAssertNil(s.lay("oak", x0: 14, z0: 14, x1: 17, z1: 16)); XCTAssertEqual(s.gym.floors.count, 12)
        XCTAssertNil(s.undo()); XCTAssertEqual(s.gym.floors.count, 0); XCTAssertNil(s.undo()); same(s.gym, moved); XCTAssertNil(s.undo()); same(s.gym, built); XCTAssertNil(s.undo()); same(s.gym, start); XCTAssertNotNil(s.undo())
    }
    func testInsideWalls() {
        let s = rich(); let start = s.gym; XCTAssertEqual(Content.shared.partitions.count, 7)
        XCTAssertNotNil(s.draw([Edge.made(8, 15, 1, .wall)], .wall), "along the outer wall"); XCTAssertNotNil(s.draw([Edge.made(16, 26, 0, .wall)], .wall), "front door")
        // a little room in the middle of the floor, with a doorway and a window
        let n = s.gym.rects(except: nil); var at: (Int, Int)?; for z in 10..<22 { for x in 10..<20 where at == nil && !n.contains(where: { Double(x) - 1 < $0.x1 && Double(x) + 4 > $0.x0 && Double(z) - 1 < $0.z1 && Double(z) + 4 > $0.z0 }) { at = (x, z) } }
        guard let (x, z) = at else { return XCTFail("no floor free") }; let l = Edge.line((Double(x), Double(z)), (Double(x) + 3, Double(z)), .wall) + Edge.line((Double(x), Double(z)), (Double(x), Double(z) + 3), .wall) + Edge.line((Double(x) + 3, Double(z)), (Double(x) + 3, Double(z) + 3), .window) + Edge.line((Double(x), Double(z) + 3), (Double(x) + 2, Double(z) + 3), .wall); XCTAssertEqual(l.count, 11)
        s.tick(0.034); XCTAssertNil(s.draw(l.filter { $0.kind == .wall }, .wall)); XCTAssertNil(s.draw(l.filter { $0.kind == .window }, .window)); XCTAssertNil(s.draw([Edge.made(x + 2, z + 3, 0, .door)], .door)); XCTAssertEqual(s.gym.parts.count, 19)
        XCTAssertEqual(s.gym.objection(type: "sofa", wall: false, width: 0, x: x + 2, z: z + 1, rot: 0), "There’s a wall in the way"); XCTAssertNil(s.gym.objection(type: "plant", wall: false, width: 0, x: x, z: z, rot: 0)); XCTAssertNotNil(s.nav.path(Double(x) + 1.5, Double(z) + 1.5, Gym.door.inside.x, Gym.door.inside.z))
        let b = s.gym.copy(x0: x, z0: z, x1: x + 3, z1: z + 3, name: "Nook", id: "n"); XCTAssertNil(b, "nothing in it yet"); _ = s.build(type: "plant", wall: false, width: 0, color: "", x: x, z: z, rot: 0); let r = s.gym.copy(x0: x, z0: z, x1: x + 3, z1: z + 3, name: "Nook", id: "n"); XCTAssertEqual(r?.parts.count, 12)
        // it's there after saving, and in a different gym it isn't
        let g = Keep.open(try! JSONEncoder().encode(s.gym))!; XCTAssertEqual(Set(g.parts), Set(s.gym.parts)); _ = Gym.start("local", seed: 1, name: "L"); XCTAssertNotEqual(Content.shared.partitions.count, 19); Content.enter("arch"); s.gym.enter(); XCTAssertEqual(Content.shared.partitions.count, 19)
        var left = s.gym.parts.count; for _ in 0..<40000 { s.tick(0.034) }; left -= s.gym.parts.count; XCTAssertEqual(left, 0); XCTAssertNil(s.draw([Edge.made(x, z, 0, .rub)], .rub)); XCTAssertEqual(s.gym.parts.count, 18); _ = start
    }
    /// Every ready-made room goes somewhere, in at least one of the first two gyms, and can be taken back.
    func testRooms() {
        defer { Content.enter("arch") }; var placed: Set<String> = [], where_: [String] = []
        for site in ["arch", "local"] { let s = rich(site); if site == "local" { s.gym.raised = 1; s.gym.enter() }; let b = Gym.bounds; for w in s.gym.walls { s.sell(w.id) }; for o in s.gym.objects where !["desk", "toilet", "sink"].contains(o.type) { s.sell(o.id) }
            for r in Content.shared.rooms { let was = s.gym; var ok = false, why = ""; let t0 = Date(); search: for rot in 0..<4 { for z in stride(from: b.z0 + 2, to: b.z1, by: 3) { for x in stride(from: b.x0 + 2, to: b.x1, by: 3) { let l = s.gym.lay(r, x: x, z: z, rot: rot); if let t = l.trouble { why = t; continue }; let n = s.gym.objects.count; XCTAssertNil(s.place(l, name: r.name)); XCTAssertEqual(s.gym.objects.count, n + r.objs.count); ok = true; break search } } }; _ = t0
                if ok { placed.insert(r.id); where_.append("\(site)/\(r.id)"); XCTAssertNil(s.undo()); same(s.gym, was) } else { print("no room", site, r.id, why) } } }
        print("placed", where_.count); XCTAssertEqual(Content.shared.rooms.map(\.id).filter { !placed.contains($0) }, [])
    }
    /// Several plots at once, including ones that only join on to each other.
    func testLandTogether() {
        defer { Content.enter("arch") }
        for site in Content.shared.gyms.map(\.id) { let s = rich(site), every = Set(s.gym.everyPlot.map(\.i)); if every.isEmpty { print(site, "no land"); continue }; let near = Set(s.gym.forSale.map(\.i)), far = every.subtracting(near), a = Gym.area; s.gym.money = 1e7
            XCTAssertEqual(s.gym.joined(every), every); if let f = far.first { XCTAssertFalse(s.extend([f])); XCTAssertEqual(s.gym.joined([f]), []) }; XCTAssertFalse(s.extend([]))
            let price: Double = s.gym.everyPlot.reduce(0) { $0 + $1.cost }, m = s.gym.money; XCTAssertTrue(s.extend(every)); XCTAssertEqual(m - s.gym.money, price, accuracy: 0.01); XCTAssertTrue(s.gym.forSale.isEmpty); XCTAssertGreaterThan(Gym.area, a)
            for _ in 0..<3000 { s.tick(0.034) }; let g = Keep.open(try! JSONEncoder().encode(s.gym))!; Content.enter("arch"); let t = Sim(g); XCTAssertEqual(Set(t.gym.land), every); XCTAssertTrue(t.gym.forSale.isEmpty); print(site, "plots", every.count, "price", price) }
    }
    func testMoreLand() {
        defer { Content.enter("arch") }
        for site in ["arch", "local"] { let s = rich(site), b = Gym.bounds, a = Gym.area, rent = s.gym.forSale; XCTAssertFalse(rent.isEmpty); let p = rent[1], m = s.gym.money; XCTAssertTrue(s.extend(p.i)); XCTAssertEqual(m - s.gym.money, p.cost); XCTAssertEqual(Gym.area, a + Double(p.size * p.size)); XCTAssertEqual(Gym.bounds.z0, b.z0 - Double(p.size)); XCTAssertTrue(Gym.owns(p.x, p.z)); XCTAssertNil(s.gym.objection(type: "sofa", wall: false, width: 0, x: p.x + 1, z: p.z + 1, rot: 0)); XCTAssertNotNil(s.nav.path(Double(p.x) + 1.5, Double(p.z) + 1.5, Gym.door.inside.x, Gym.door.inside.z))
            for _ in 0..<30000 { s.tick(0.034) }; let g = Keep.open(try! JSONEncoder().encode(s.gym))!; Content.enter("arch"); let t = Sim(g); XCTAssertTrue(Gym.owns(p.x, p.z)); XCTAssertEqual(t.gym.land, [p.i]); var n = 0; while let q = t.gym.forSale.first, n < 20 { t.gym.money = 1e6; XCTAssertTrue(t.extend(q.i)); n += 1 }; print(site, "bought", n + 1, "area", Gym.area, "from", a) }
    }
}
