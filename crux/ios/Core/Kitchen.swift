import Foundation

/// The pizza chef: stretches a piece of dough, spins it up in the air a couple of times, lays it down, tops it and stands back to admire it. Then the next one.
public final class ChefPose {
    /// The dough, while there's some about: where it is, how wide, which way up and how far round.
    public struct Dough { public let at: V3, wide: Double, up: V3, turn: Double }
    let body: Body, seed: Double; static let long = 13.0, top = 1.045
    public init(_ h: Pack.Human, seed: Double) { body = Body(h); self.seed = seed }
    /// Facing the worktop, which starts a third of a metre in front.
    public func pose(_ time: Double, _ dt: Double) -> (Pose, Dough?) {
        let s = body.scale, t = (time + seed * 1.7).truncatingRemainder(dividingBy: ChefPose.long); body.dt = dt; let F = V3(0, 0, 1), R = V3(1, 0, 0)
        // where in the job: stretching, two throws, laying it down, topping, a look
        let chest = V3(0, 1.2 * s, 0.36), laid = V3(0, ChefPose.top + 0.02, 0.68); var hands = [V3(), V3()], palms = [V3(), V3()], fingers = [V3(), V3()], lean = 0.06, side = 0.0, eyes = V3(0, -0.55, 1), dough: Dough?
        let over = t < 3.6 ? 0 : t < 7.2 ? 1 : t < 8.2 ? 2 : t < 12 ? 3 : 4
        switch over {
        case 0: // hand over hand, turning it as it grows
            let k = t / 3.6, r = mix(0.075, 0.15, smooth(k)), a = t * 4.2, start = smooth(t / 0.5), at = mix(laid - V3(0.0, 0, 0.12), chest + V3(0, 0.02 * sin(a), 0), start), tip = mix(V3.up, (V3.up + F * -0.55).unit, start)
            for (i, sd) in [-1.0, 1.0].enumerated() { let q = sin(a + (sd > 0 ? 0 : .pi)); hands[i] = at + R * (sd * (r + 0.015 + 0.02 * q)) + V3(0, -0.03 + 0.035 * q, 0.01 * q); palms[i] = (V3.up * 0.7 - R * (sd * 0.7)).unit; fingers[i] = (F + V3(0, 0.25, 0) - R * (sd * 0.35)).unit }
            lean = mix(0.26, 0.05, start); side = 0.04 * sin(a); dough = Dough(at: at, wide: r, up: tip, turn: a * 0.8)
        case 1: // up it goes
            let u = (t - 3.6) / 1.8, k = u - u.rounded(.down), wind = 0.3, r = 0.15 + 0.022 * u, down = smooth(k / 0.16) * (1 - smooth((k - 0.16) / 0.14)), free = clamp((k - wind) / (1 - wind - 0.06), 0, 1), high = 4 * free * (1 - free), y = chest.y + 0.02 - 0.16 * down + (0.12 + 0.62 * high) * (free > 0 && free < 1 ? 1 : 0) - (free > 0 && free < 1 ? 0.12 * (1 - min(1, high * 3)) : 0)
            let push = smooth((k - 0.2) / 0.14) * (1 - smooth((k - 0.4) / 0.3)), ready = smooth((k - 0.7) / 0.2)
            for (i, sd) in [-1.0, 1.0].enumerated() { hands[i] = V3(sd * mix(0.11, 0.17, max(push, ready * 0.6)), chest.y - 0.02 - 0.16 * down + 0.26 * push + 0.03 * ready, 0.36 + 0.02 * push); palms[i] = (V3.up - R * (sd * 0.25)).unit; fingers[i] = (F * 0.7 + V3(0, 0.35, 0) + R * (sd * 0.35)).unit }
            lean = 0.05 + 0.06 * down - 0.07 * high; eyes = V3(0, -0.5 + 1.25 * high, 1); dough = Dough(at: V3(0, y, 0.37), wide: r, up: (V3.up + V3(0.12 * sin(t * 9), 0, 0.12 * cos(t * 9)) * high).unit, turn: t * 3 + (u + 0) * 9)
        case 2: // down on the board
            let k = smooth((t - 7.2) / 0.75), at = mix(V3(0, chest.y + 0.02, 0.37), laid, k); for (i, sd) in [-1.0, 1.0].enumerated() { hands[i] = at + R * (sd * 0.15) + V3(0, mix(-0.03, 0.03, k), 0); palms[i] = (V3.up * (1 - 2 * k) - R * (sd * 0.4)).unit; fingers[i] = (F + V3(0, -0.2 * k, 0)).unit }; lean = mix(0.05, 0.3, k); dough = Dough(at: at, wide: 0.185, up: .up, turn: 0)
        case 3: // a handful at a time from the tubs, shaken out over the top
            let u = (t - 8.2) / 1.26, k = u - u.rounded(.down), left = Int(u) % 2 == 1, go = smooth(k / 0.3) * (1 - smooth((k - 0.8) / 0.2)), shake = go * sin(t * 21), round = u * 2.3
            for (i, sd) in [-1.0, 1.0].enumerated() { let busy = (sd < 0) == left, home = V3(sd * 0.3, ChefPose.top + 0.06, 0.5), over = V3(0.075 * cos(round) + 0.02 * shake, ChefPose.top + 0.17 + 0.012 * shake, 0.66 + 0.06 * sin(round)); hands[i] = busy ? mix(home, over, go) + V3(0, 0.1 * sin(smooth(k / 0.3) * .pi), 0) : home; palms[i] = V3(0, -1, 0); fingers[i] = busy ? (F * 0.7 + V3(0, mix(-0.3, -0.75, go), 0)).unit : (F + V3(0, -0.2, 0) - R * (sd * 0.4)).unit }
            lean = 0.27; side = (left ? -0.05 : 0.05) * go; eyes = V3(0, -0.85, 1); if u < 0.9 { dough = Dough(at: laid, wide: 0.185, up: .up, turn: 0) }
        default: // happy with that
            let k = smooth((t - 12) / 0.35) * (1 - smooth((t - 12.75) / 0.25)); for (i, sd) in [-1.0, 1.0].enumerated() { hands[i] = mix(V3(sd * 0.3, ChefPose.top + 0.06, 0.5), V3(sd * 0.27, body.restHips.y + 0.06, 0.05), k); palms[i] = mix(V3(0, -1, 0), R * -sd, k).unit; fingers[i] = mix(F, (F * 0.4 - R * (sd * 0.8)).unit, k).unit }; lean = mix(0.27, -0.03, k); eyes = V3(0.12, -0.6, 1)
        }
        let hips = V3(side * 0.6, body.restHips.y - 0.012 - 0.05 * max(0, lean), -0.05 * lean), hip = lean * 0.45; body.torso(hips, up: V3(side * 0.3, cos(hip), sin(hip)).unit, front: F, chestUp: V3(-side, cos(lean), sin(lean)).unit, chestFront: (F - V3(0, sin(lean), 0)).unit)
        for (i, sd) in [-1.0, 1.0].enumerated() { body.stand(sd, on: V3(sd * 0.13 * s, 0.085 * s, sd * 0.03), pole: (F + R * (sd * 0.2)).unit, toe: (F + R * (sd * 0.22) + V3(0, -0.25, 0)).unit, up: .up); body.reach(sd, to: hands[i], pole: (V3(0, -1, 0) + R * (sd * 0.75)).unit, fingers: fingers[i], palm: palms[i]) }
        body.look(eyes); var p = body.pose; p.grip = over == 3 ? (0.55, 0.55) : (0.2, 0.2); return (p, dough)
    }
}
