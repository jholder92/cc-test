#if DEBUG
import SceneKit

/// The game plays itself, for taking pictures on GitHub's Macs. Start the app with `-tour`; it says SHOT and a name each time there is something to photograph.
/// Never part of the copy that goes on a phone.
enum Tour {
    static var wanted: Bool { ProcessInfo.processInfo.arguments.contains("-tour") }
    @MainActor static func run(_ g: Game) async {
        func wait(_ s: Double) async { let t = g.world.tick; try? await Task.sleep(for: .seconds(s)); for _ in 0..<40 where g.world.tick < t + 4 { try? await Task.sleep(for: .seconds(0.5)) } }
        // the picture is taken from outside; wait until it has been, so that each one shows what it says
        let into = ProcessInfo.processInfo.environment["SHOTS"]
        func shot(_ n: String) async { print("SHOT \(n)"); fflush(stdout); guard let into else { await wait(5); return }; for _ in 0..<120 where !FileManager.default.fileExists(atPath: "\(into)/\(n).png") { try? await Task.sleep(for: .seconds(0.5)) }; try? await Task.sleep(for: .seconds(0.7)) }
        let o = g.world.orbit; await wait(5); await shot("01-front"); g.start(name: "The Railway Arch"); await wait(4); await shot("02-morning")
        // most of a day at once, so that there are people to look at
        for _ in 0..<16 { for _ in 0..<600 { g.sim.tick(0.034) }; await wait(0.02) }; g.day = nil; g.sim.finishedDay = nil; await wait(3); await shot("03-busy")
        let up = { g.sim.agents.first { $0.climb != nil } }
        if let a = up() ?? g.sim.agents.first { o.x = a.x; o.z = a.z; o.radius = 13; await wait(3); await shot("04-wall"); g.pick = .person(a.id); await wait(1); await shot("05-person"); g.pick = nil }
        if let a = up() { o.x = a.x; o.z = a.z; o.radius = 5; o.beta = 1.3; await wait(3); await shot("06-climber"); await shot("07-climber") }
        if let w = g.sim.gym.objects.first(where: { $0.type.contains("desk") }) { let p = w.place.size; o.x = Double(w.x) + p.w / 2; o.z = Double(w.z) + p.d / 2; o.radius = 7; o.beta = 1.15; await wait(3); await shot("08-desk") }
        o.x = 12.5; o.z = 11; o.radius = 9; o.beta = 1.2; o.alpha = 1.9; await wait(3); await shot("09-mats"); o.x = 30; o.z = 32; o.radius = 24; o.beta = 1.2; await wait(3); await shot("09-street")
        o.home(g.view?.bounds.size ?? .zero); await wait(2)
        for p in [Panel.build, .team, .wants, .goals, .money, .nights, .settings] { g.panel = p; await wait(3); await shot("10-\(p.rawValue)") }; g.panel = nil
        g.begin("bench", wall: false); await wait(2); await shot("11-placing"); g.plan = nil
        if let w = g.sim.gym.walls.first { g.pick = .wall(w.id); await wait(1); await shot("12-wallcard"); g.pick = nil }
        for k in 1...3 { o.alpha += .pi / 2; await wait(2.5); await shot("13-side\(k)") }
        print("SHOT done"); fflush(stdout)
    }
}
#endif
