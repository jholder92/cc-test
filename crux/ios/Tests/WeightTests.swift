import XCTest
@testable import GymCore

extension PlayTests {
    /// What each gym puts in the phone's memory, before anybody walks in. The phone gives a game about 3.3 GB in all.
    func testWeight() {
        defer { Content.enter("arch") }; let moulds = Moulds(PlayTests.pack("moulds")), fitout = PlayTests.pack("fitout"), walls = PlayTests.pack("walls"); let tints = [F3](repeating: F3(1, 1, 1), count: 12)
        func mb(_ s: Shape) -> Double { let points: Int = s.p.count * 44, corners: Int = s.i.count * 4; return Double(points + corners) / 1e6 }
        for site in ["arch", "local", "hackney", "sandbox"] {
            Content.enter(site); let g = Gym.start(site, seed: 5, name: "Test"); var a = 0.0, b = 0.0, c = 0.0, d = 0.0, n = 0
            for w in g.walls {
                let near = moulds.shape(w, tints: tints), far = moulds.shape(w, tints: tints, small: true); a += near.map(mb) ?? 0; b += far.map(mb) ?? 0; n += near?.i.count ?? 0
                c += fitout.gather(Hung.fixed(w), few: false).values.map(mb).reduce(0, +); d += fitout.gather(Hung.fixed(w), few: true).values.map(mb).reduce(0, +)
                print("  ", w.type, w.width, "routes", w.routes.count, "holds MB", Int(near.map(mb) ?? 0), Int(far.map(mb) ?? 0), "points", near?.p.count ?? 0, "metal", Int(fitout.gather(Hung.fixed(w), few: false).values.map(mb).reduce(0, +)))
            }
            print("WEIGHT", site, g.walls.count, "walls, holds", Int(a), "MB near", Int(b), "far; metalwork", Int(c), "near", Int(d), "far; triangles", n / 3)
        }
        func pack(_ p: Pack) -> Double { var t: Int = 0; for m in p.head.meshes { t += m.n * 44; t += m.k * 4 }; return Double(t) / 1e6 }
        print("WEIGHT packs: fitout", Int(pack(fitout)), "walls", Int(pack(walls)))
    }
}
