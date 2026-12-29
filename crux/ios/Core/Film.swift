import Foundation

/// People with a camera: what they're pointing it at, and where they're standing to do it.
final class Shoot {
    let tv: Bool; var x: Double, z: Double, fx: Double, fz: Double, star = -1, over = false, shots = 0, until = 0.0, seen = Set<Int>(), at: (Double, Double)
    init(tv: Bool, x: Double, z: Double, fx: Double, fz: Double) { self.tv = tv; self.x = x; self.z = z; self.fx = fx; self.fz = fz; at = (x, z) }
}
/// A nature programme that wants to spend a day here.
public struct Programme: Codable { public var day: Int, fee: Double, done = false }

extension Sim {
    static let channel = "Irrational Geographic"
    /// What a day's filming is worth to a place this well known.
    var filmFee: Double { round50(600 + gym.rep * 420) }

    // ---------------------------------------------------------------- putting them somewhere
    private func gap(_ x: Double, _ z: Double, _ most: Double) -> (Double, Double)? {
        var d = 0.0; while d <= most { let n = d > 0 ? 10 : 1; for k in 0..<n { let a = Double(k) / 10 * 2 * .pi, px = x + cos(a) * d, pz = z + sin(a) * d; if within(px, pz), nav.open(px, pz), nav.floor(px, pz) < 0.1, let i = nav.at(px, pz), nav.cost[i] < 4, [(0.35, 0.0), (-0.35, 0), (0, 0.35), (0, -0.35)].allSatisfy({ nav.open(px + $0.0, pz + $0.1) }) { return (px, pz) } }; d += 0.4 }; return nil
    }
    private func gather(_ s: Shoot) {
        shoot?.over = true; shoot = s; var jobs: [String] = ["film", "boom"]; if s.tv { jobs.append("host") }
        for i in 0..<jobs.count { let job: String = jobs[i]
            let a = perform(["man5", "woman4", "man7"][i], ["Camera operator", "Sound recordist", "The presenter"][i], "film"); a.kit = job == "host" ? nil : job; a.variant = i; var c = Costume(); c.top = ["#2e3a34", "#3a3f4a", "#8a7a52"][i]; c.bottom = "#2b2c33"; a.outfit = c; let d = Gym.door
            let wait: Double = Double(i) * 1.1, z: Double = d.outside.z - 0.6; a.todo.removeAll(); a.todo.append(.pose("idle0", wait)); a.todo.append(.walk(d.outside.x, z, 0.5)); a.todo.append(.walk(d.inside.x, d.inside.z, 0.5)); a.todo.append(.run { (q: Sim, a: Agent) in q.follow(a, job) })
        }
    }
    /// Keep up with whatever's being filmed: the camera, the sound beside it, and somebody whispering in front.
    private func follow(_ a: Agent, _ job: String) {
        guard let s = shoot, !s.over, gym.minute < Sim.shut - 40 else { a.beat = nil; a.todo = off(a); return }; let d = max(0.5, hypot(s.fx - s.x, s.fz - s.z)), ux = (s.fx - s.x) / d, uz = (s.fz - s.z) / d, x0 = s.x, z0 = s.z
        let want = job == "film" ? (s.x, s.z) : job == "boom" ? boom(s) : (s.x - uz * 0.75 + ux * 1.7, s.z + ux * 0.75 + uz * 1.7), to = gap(want.0, want.1, 2.4) ?? (a.x, a.z); a.task = job == "film" ? "Filming" : job == "boom" ? "Recording sound" : "Whispering to the camera"
        a.todo = [.walk(to.0, to.1, 0.25), .lead { [weak s] q, a in
            guard let s, !s.over, q.gym.minute < Sim.shut - 40, hypot(s.x - x0, s.z - z0) < 0.6 else { a.todo.insert(.run { q, a in q.follow(a, job) }, at: 1); return true }
            a.speed = 0; q.strike(a, job == "host" ? "present0" : job + "0"); var t = (s.fx, s.fz); if job == "host" { t = (s.x, s.z) } else if let b = q.agent(s.star) { t = (b.x, b.z) }; a.yaw += turnBetween(a.yaw, atan2(t.0 - a.x, t.1 - a.z)) * 0.08; return false
        }]
    }
    /// A famous guest brings the cameras with them, some of the time.
    func cameras(_ S: Show) -> Shoot? {
        guard let v = S.venue else { return nil }; let sight = Sight(gym)
        for (a, out) in [(3.0, 1.6), (-3, 1.6), (2.3, 2.6), (-2.3, 2.6), (1.8, 1.8), (-1.8, 1.8), (0, 4)] { let w = v.at(a, out); guard let q = gap(w.x, w.z, 1.2), sight.clear(q.0, q.1, v.x, v.z) else { continue }
            let s = Shoot(tv: false, x: q.0, z: q.1, fx: v.x, fz: v.z), b = boom(s), to = gap(b.0, b.1, 2.4) ?? q; S.seats.removeAll { hypot($0.x - q.0, $0.z - q.1) < 0.75 || hypot($0.x - to.0, $0.z - to.1) < 0.7 }; return s }
        return nil
    }
    private func boom(_ s: Shoot) -> (Double, Double) { let d = max(0.5, hypot(s.fx - s.x, s.fz - s.z)), ux = (s.fx - s.x) / d, uz = (s.fz - s.z) / d; return (s.x + uz * 1.15 + ux * 0.3, s.z - ux * 1.15 + uz * 0.3) }
    func filmGuest(_ S: Show) {
        guard let s = S.shoot else { return }; s.star = S.guest; gather(s); guard let i = gym.bookings.firstIndex(where: { $0.id == S.booking }), !gym.bookings[i].filmed else { return }; gym.bookings[i].filmed = true
        let fee = round50(filmFee * 0.6); earn("Nights", fee); give(1); boost("filmed", "Guest night on film", 7, 1.12); tell(.good, "A film crew has turned up", "Word got out about tonight’s guest. They’ve paid £\(Int(fee)) to film it, and you earned a golden carabiner.", x: s.x, z: s.z)
    }
    /// The day the programme said they'd come.
    func filmTick() {
        guard let p = gym.life.tv, !p.done, p.day <= gym.day, shoot == nil else { return }; if p.day < gym.day || gym.minute > 1080 { gym.life.tv = nil; return }
        guard gym.minute > 720, trouble == nil, show == nil, agents.contains(where: { $0.climb != nil }) else { return }; let d = Gym.door.inside, s = Shoot(tv: true, x: d.x, z: d.z - 4, fx: d.x, fz: d.z - 7); s.until = gym.minute + 12; gather(s); tell(.good, "\(Sim.channel) have arrived", "They’d like everyone to act naturally. Nobody is acting naturally.", x: d.x, z: d.z - 3)
    }
    func stepShoot() {
        guard let s = shoot else { return }; if s.over { if !agents.contains(where: { $0.part == "film" }) { shoot = nil }; return }
        if !s.tv { if show == nil || show?.phase == "open" || agent(s.star) == nil { s.over = true }; return }
        let lost = s.star >= 0 && agent(s.star)?.climb == nil && gym.minute > s.until - 14; guard gym.minute >= s.until || lost else { return }
        if s.shots < 5, gym.minute < 1080 {
            for b in agents.shuffled(using: &dice) where b.person != nil && !s.seen.contains(b.id) { guard let c = b.climb, !c.phase.grounded else { continue }; let f = c.frame.stand(c.route.at, 0.6), a = c.frame.facing + .pi; guard let q = gap(f.x + sin(a) * 4.2, f.z + cos(a) * 4.2, 2.4) else { continue }
                s.x = q.0; s.z = q.1; s.fx = f.x; s.fz = f.z; s.star = b.id; s.seen.insert(b.id); s.shots += 1; s.until = gym.minute + 28; pops.append((b.x, b.y + 2, b.z, "On camera!")); return }
            s.until = gym.minute + 8; if gym.minute < 1020 { return }
        }
        s.over = true; guard var p = gym.life.tv, !p.done else { return }; p.done = true; gym.life.tv = p; let fee = (p.fee * clamp(0.5 + Double(s.shots) * 0.1, 0.5, 1) / 10).rounded() * 10; earn("Filming", fee); give(1); fame(0.1); boost("tv", "On \(Sim.channel) this week", 9, 1.18)
        tell(.good, "That’s a wrap", "\(Sim.channel) filmed \(s.shots) of your climbers and paid £\(Int(fee)). The episode is on tonight. You earned a golden carabiner."); post(Sim.channel, "Tonight: the indoor climber. Chalky, sociable, and rarely seen before eleven in the morning.", likes: 1200)
    }
}

extension Happening {
    static let tv = Happening(id: "tv", weight: { s in s.gym.rep > 1.8 && s.gym.day > 7 && s.gym.walls.count > 1 && s.gym.life.tv.map({ $0.done && s.gym.day - $0.day > 25 }) ?? true && !s.gym.bookings.contains { !$0.done && $0.day == s.gym.day + 1 } ? 1.2 : 0 }, ask: { s in
        let fee = s.filmFee; var c = q("A nature channel would like to film here", "\(Sim.channel) are making a programme about people who climb indoors, in what they keep calling their natural habitat. They’d come tomorrow at midday, with a camera, a very long microphone and somebody who whispers.", ("yes", "Welcome them in", "+£\(Int(fee)) if they get enough footage, and a lot of new faces"), ("ask", "Ask for more", "£\(Int(round50(fee * 1.6))), or they might film a badger instead"), ("no", "Not this time", "Free. Your climbers can go on not acting naturally.")); c.sum = fee; return c
    }, answer: { s, how, c in
        if how == "no" { s.tell(.info, "They understood", "They whispered goodbye and backed slowly out of the door."); return }; if how == "ask", s.dice.chance(0.5) { s.tell(.info, "They went with the badger", "It asked for less."); return }
        let fee = how == "ask" ? round50(c.sum * 1.6) : c.sum; s.gym.life.tv = Programme(day: s.gym.day + 1, fee: fee); s.tell(.good, "They’re coming tomorrow", "Midday, for £\(Int(fee)). It will help if a few people are on the walls.")
    })
}
