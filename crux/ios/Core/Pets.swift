import Foundation

/// The lamb. It walks exactly where Ash walked, a little way behind, so it never cuts through anything, and waits at the edge of the mat while they climb.
public final class LambWalk {
    public struct Look { public var at = V3(), yaw = 0.0, drop = 0.0, tip = 0.0, hips = [0.0, 0, 0, 0], knees = [0.0, 0, 0, 0], nod = 0.0, turn = 0.0, tilt = 0.0, ears = [0.0, 0], wag = 0.0 }
    /// Where each leg joins the body: front left, front right, back left, back right.
    public static let hips = [V3(-0.068, 0.31, 0.132), V3(0.068, 0.31, 0.132), V3(-0.068, 0.31, -0.132), V3(0.068, 0.31, -0.132)], knee = 0.149, neck = V3(0, 0.55, 0.2), tail = V3(0, 0.455, -0.2), ear = V3(0.05, 0.078, 0.012)
    public private(set) var look = Look(), speed = 0.0; private var trail: [V3] = [], t = 0.0, hop = 0.0, sit = 0.0, bleat = 6.0, dice = Dice(4)
    public init(_ x: Double, _ z: Double) { look.at = V3(x, 0, z) }
    /// Returns true when it has something to say.
    public func step(_ dt: Double, lead: V3?, climbing: Bool, floor: (Double, Double) -> Double) -> Bool {
        t += dt; let mat = 0.06; if let l = lead, !climbing { let p = trail.last; if p == nil || hypot(p!.x - l.x, p!.z - l.z) > 0.18 { if let p, hypot(p.x - l.x, p.z - l.z) > 3 { trail = [] }; trail.append(V3(l.x, floor(l.x, l.z), l.z)); if trail.count > 400 { trail.removeFirst() } } }
        let up = lead.map { floor($0.x, $0.z) > mat } ?? false; var left = 0.0; for (a, b) in zip(trail, trail.dropFirst()) { left += hypot(a.x - b.x, a.z - b.z) }; var at = look.at, yaw = look.yaw
        func face(_ to: Double, _ k: Double) { let q = to - yaw; yaw += atan2(sin(q), cos(q)) * min(1, dt * k) }
        if let n = trail.first, left > 0.95, !(up && n.y > mat && at.y < mat) {
            let dx = n.x - at.x, dz = n.z - at.z, d = hypot(dx, dz), want = left > 4 ? 2.6 : left > 1.8 ? 1.5 : 1.05; speed += (want - speed) * min(1, dt * 4); let go = speed * dt
            if d <= go + 0.05 { trail.removeFirst() }; if d > 1e-3 { let m = min(d, go); at.x += dx / d * m; at.z += dz / d * m; face(atan2(dx, dz), 7) }
        } else { speed -= speed * min(1, dt * 8); if let l = lead { face(atan2(l.x - at.x, l.z - at.z), 2.5) } }
        let moving = speed > 0.3, go: Double = moving ? 1 : 0; sit = clamp(sit + (moving ? -dt * 3 : dt * 0.35), -1, 1); let down = max(0, sit), S: Double = down * down * (3 - 2 * down); if moving, hop <= 0, sin(t * 0.9) > 0.985 { hop = 1 }; hop = max(0, hop - dt * 1.8)
        at.y += (floor(at.x, at.z) - at.y) * min(1, dt * 9); let k: Double = t * (speed > 1.3 ? 15 : 11), boing: Double = sin(hop * .pi) * 0.16, amp = speed > 1.3 ? 0.5 : 0.36, g = min(1, speed / 0.6)
        look.at = at; look.yaw = yaw; look.drop = boing - S * 0.19 + go * abs(sin(k)) * 0.018; look.tip = boing * 0.8 - go * 0.03 * sin(k * 2)
        // diagonal pairs swing together, each knee folding as its leg comes forward; lying down, the front legs reach out and the back ones tuck in
        for i in 0..<4 { let a: Double = k + (i == 0 || i == 3 ? 0 : .pi), front = i < 2, fold: Double = pow(max(0, -cos(a)), 1.5), swing: Double = g * sin(a) * amp, lie: Double = S * (front ? -1.2 : -1.05); look.hips[i] = swing + lie - boing * (front ? 3 : -3); look.knees[i] = g * fold * (speed > 1.3 ? 1.1 : 0.8) + S * (front ? 0 : 1.95) + boing * (front ? 2.5 : 1.5) }
        let high = lead.map { moving ? 0.1 : clamp(($0.y + 0.8) / max(0.9, hypot($0.x - at.x, $0.z - at.z)), -0.2, 1) } ?? 0.1; look.nod += (-high * 0.48 + sin(t * 0.7) * 0.06 - look.nod) * min(1, dt * 3); look.turn = moving ? 0 : sin(t * 0.45) * 0.32; look.tilt = moving ? 0 : sin(t * 0.31) * 0.16
        for i in 0..<2 { let flick: Double = sin(t * 1.3 + Double(i) * 2) > 0.95 ? sin(t * 34) * 0.3 : 0; look.ears[i] = -0.28 + go * sin(k * 2) * 0.14 + flick }; look.wag = sin(t * 22) * (sin(t * 0.8) > 0.2 || moving ? 0.5 : 0.05)
        bleat -= dt; if bleat < 0 { bleat = dice.range(14, 36); return true }; return false
    }
}

/// Ice Tee. Walks about the freezer room, has a look at people, and now and then goes for a slide. Places are in the room's own floor plan: along the wall, and out from it.
public final class PenguinWalk {
    public struct Look { public var at = V3(), yaw = 0.0, lie = 0.0, rock = 0.0, rise = 0.0, wings = [0.0, 0], feet = [V3(), V3()], toes = 0.0 }
    public static let shoulder = V3(0.158, 0.39, 0)
    public private(set) var look = Look(); private let W: Double, D: Double; private var to: (Double, Double), wait = 2.0, slide = false, t = 0.0, lie = 0.0, dice = Dice(8)
    public init(_ W: Double, _ D: Double) { self.W = W; self.D = D; to = (W * 0.35, D * 0.62); look.at = V3(to.0, 0.045, to.1) }
    public func step(_ dt: Double, _ people: [(x: Double, z: Double)]) {
        t += dt; var x = look.at.x, z = look.at.z, yaw = look.yaw; let dx = to.0 - x, dz = to.1 - z, d = hypot(dx, dz); var sp = 0.0; wait -= dt
        func face(_ want: Double, _ k: Double) -> Double { let q = want - yaw, r = atan2(sin(q), cos(q)); yaw += clamp(r, -k * dt, k * dt); return r }
        if wait < 0, d < 0.05 {
            for _ in 0..<12 { let a = dice.range(0.5, max(0.6, W - 1.4)), b = 1.05 + dice.range(0, max(0.1, D - 1.75)); if people.allSatisfy({ hypot($0.x - a, $0.z - b) > 0.7 }) { to = (a, b); break } }; wait = dice.range(2, 7); slide = dice.chance(0.3)
        } else if d >= 0.05 {
            let q = face(atan2(dx, dz), 3), ax = x + sin(yaw) * 0.35, az = z + cos(yaw) * 0.35
            if people.contains(where: { hypot($0.x - ax, $0.z - az) < 0.4 }) { to = (x, z) } else if abs(q) < 0.6 { sp = slide ? 1.05 : 0.27; let m = min(d, sp * dt); x += dx / d * m; z += dz / d * m }
        } else { let p = people.min { hypot($0.x - x, $0.z - z) < hypot($1.x - x, $1.z - z) }; _ = face(p.map { atan2($0.x - x, $0.z - z) } ?? sin(t * 0.3) * 0.6, 1.4); slide = false }
        lie += ((slide && d > 0.12 ? 1 : 0) - lie) * min(1, dt * 7); let L = lie, gait = t * 9.5, walk: Double = sp > 0 && !slide ? 1 : 0, flap: Double = walk == 0 && sin(t * 0.9) > 0.93 ? 0.6 + 0.4 * sin(t * 24) : 0
        look.at = V3(x, 0.045, z); look.yaw = yaw; look.lie = L * 1.24; look.rock = walk * 0.16 * sin(gait) * (1 - L); look.rise = 0.004 + L * 0.13 + walk * 0.012 * abs(sin(gait)); look.toes = L * 1.3
        for i in 0..<2 { look.wings[i] = 0.14 + walk * 0.35 + L * 0.8 + flap; let k = sin(gait + (i == 0 ? .pi : 0)) * walk; look.feet[i] = V3((i == 0 ? -1 : 1) * 0.075, max(0, k) * 0.03 + L * 0.1, 0.03 + k * 0.03 - L * 0.07) }
    }
}
