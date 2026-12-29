import Foundation

/// Where every joint of somebody is in the room, for hanging gear on and keeping ropes off.
public struct Posed {
    public let p: [V3], q: [Quat], scale: Double, front: Double; private let ends: [V3]
    /// `front`: how far the belay loop hangs in front of the hips, which depends on who's wearing the harness.
    public init(_ h: Pack.Human, _ pose: Pose, at: V3, yaw: Double, front: Double = 0.185) { self.front = front;
        let rest = h.joints.map { V3($0[0], $0[1], -$0[2]) }; var P = [V3](repeating: V3(), count: 20), Q = [Quat](repeating: Quat(), count: 20); P[0] = at; Q[0] = Quat(axis: .up, angle: yaw); scale = h.scale
        for b in 1..<20 { let up = Body.parent[b], off = b == 1 ? V3(pose.pelvis.x, pose.pelvis.y, -pose.pelvis.z) : rest[b] - rest[up], r = pose.q[b]; P[b] = P[up] + Q[up] * off; Q[b] = Q[up] * Quat(-r.x, -r.y, r.z, r.w) }
        p = P; q = Q; ends = [(0, 9), (1, 13)].map { t, b in (V3(h.tips[t][0], h.tips[t][1], -h.tips[t][2]) - rest[b]).unit }
    }
    /// A place on a bone: x to their right, y up, z forwards.
    public func on(_ b: Int, _ x: Double, _ y: Double, _ z: Double) -> V3 { p[b] + q[b] * (V3(x, y, z) * scale) }
    /// Which way a hand points: 0 left, 1 right.
    func fingers(_ i: Int) -> V3 { q[i == 0 ? 9 : 13] * ends[i] }
    /// The belay loop at the front of the harness.
    public var loop: V3 { on(1, 0, -0.045, front) }
    public func palm(_ side: Int) -> V3 { let e = side < 0 ? 8 : 12, h = side < 0 ? 9 : 13; return p[h] + (p[h] - p[e]).unit * (0.075 * scale) }
}

/// Where the ropes run and the metal hangs on a wall.
public enum Rig {
    /// The gate at the foot of an auto belay: held up by the auto belay's own carabiner, so nobody can set off without clipping in.
    public enum Gate { static let z = 0.2, low = 0.72, high = 0.76, loop = 0.1, up = 1.44, near = 0.86, clear = 1.95 }
    static let off = 0.2, down = 0.5, on = 0.66, lift = 0.3, stood = 0.6, unclip = 0.7, back = 0.86
    static func ramp(_ k: Double, _ a: Double, _ b: Double) -> Double { smooth((k - a) / (b - a)) }
    public static func anchor(_ f: WallFrame, _ u: Double) -> V3 { let s = f.shape.length - 0.15; return f.point(u, s) + f.outward(u, s) * (f.shape.relief != nil ? 0.42 : 0.1) }
    /// Where the webbing leaves the auto belay's drum.
    public static func drum(_ f: WallFrame, _ u: Double) -> V3 { let q = f.floor(f.shape.width - u, f.base + max(0, f.shape.along(f.shape.length - 0.5).z) + 0.32); return V3(q.x, f.shape.height - 0.76, q.z) }
    /// A bolt: where it is, which way is out, where the quickdraw swings from, and where the rope runs through the bottom.
    public static func bolt(_ f: WallFrame, _ u: Double, _ s: Double) -> (at: V3, out: V3, eye: V3, rope: V3) {
        let s = min(s + 0.14, f.shape.length - 0.2), n = f.outward(u, s), at = f.point(u, s), eye = at - f.upward(u, s) * 0.036 + n * 0.012, flat = V3(n.x, 0, n.z) / max(0.2, hypot(n.x, n.z)); return (at, n, eye, V3(eye.x, eye.y - 0.2505, eye.z) + flat * 0.006)
    }
    public static let drawAside = 0.18
    static func draw(_ c: Climb, _ i: Int) -> V3 { bolt(c.frame, min(c.route.middle + drawAside, c.frame.shape.width - 0.1), c.draws[max(0, min(i, c.draws.count - 1))]).rope }
    /// What's taking the climber's weight.
    static func top(_ c: Climb) -> V3 { c.kind == .auto ? drum(c.frame, c.route.middle) : c.kind == .lead && !c.topped && c.clips > 0 ? draw(c, c.clips - 1) : anchor(c.frame, c.route.middle) }
    /// The angle of each half of the gate, from flat on the floor to standing up.
    public static func gate(_ c: Climb?) -> (low: Double, high: Double) {
        guard let c else { return (Gate.up, Gate.up) }; let k = clamp(c.t / max(0.05, c.dur), 0, 1)
        if c.phase == .clipin { let a = ramp(k, off + 0.02, 0.38), b = ramp(k, 0.27, down), low = Gate.up * (1 - b), floor = -asin(clamp(Gate.low * sin(low) / Gate.high, 0, 1)) * 0.96; return (low, max(floor, mix(Gate.up, -0.95, a)) * (1 - ramp(k, 0.4, down))) }
        if c.phase == .clipout { return (Gate.up * ramp(k, lift + 0.05, stood), Gate.up * ramp(k, lift, stood - 0.06)) }
        return (0, 0)
    }
    /// The bottom edge, the crease and the loop at the top: out from the wall, and up.
    public static func profile(_ g: (low: Double, high: Double)) -> (foot: (z: Double, y: Double), crease: (z: Double, y: Double), loop: (z: Double, y: Double)) {
        let y0 = 0.03 * cos(g.low) + 0.004, cz = Gate.z + cos(g.low) * Gate.low, cy = y0 + sin(g.low) * Gate.low, L = Gate.high + Gate.loop; return ((Gate.z, y0), (cz, cy), (cz + cos(g.high) * L, max(0.03, cy + sin(g.high) * L)))
    }
    public static func out(_ f: WallFrame, _ u: Double, _ z: Double, _ y: Double) -> V3 { let q = f.floor(f.shape.width - u, f.base + z); return V3(q.x, y, q.z) }
    static func gateLoop(_ c: Climb) -> V3 { let l = profile(gate(c)).loop; return out(c.frame, c.route.middle, l.z, l.y) }
    /// Is the auto belay's carabiner holding the gate up, rather than in somebody's hand or on their harness?
    public static func onGate(_ c: Climb?) -> Bool { guard let c else { return true }; let k = c.t / max(0.05, c.dur); return c.phase == .clipin && k < off || c.phase == .clipout && k > back || c.over }
    public static func inHand(_ c: Climb) -> Bool { let k = c.t / max(0.05, c.dur); return c.phase == .clipin && k >= off && k <= on || c.phase == .clipout && k >= unclip && k <= back }
}

/// Feet that stay where they're put until the body has moved far enough to need a step.
struct Steps {
    private var at: [V3] = [], from = [V3(), V3()], t = [1.0, 1.0]
    mutating func to(_ want: [V3], _ dt: Double) -> [V3] {
        if at.isEmpty || (at[0] - want[0]).length > 1 { at = want; from = want; t = [1, 1] }
        for i in 0..<2 { let far = V3(at[i].x - want[i].x, 0, at[i].z - want[i].z).length; if t[i] >= 1, t[1 - i] >= 0.75, far > (t[1 - i] < 1 ? 0.05 : 0.11) { t[i] = 0; from[i] = at[i] }
            if t[i] < 1 { t[i] = min(1, t[i] + dt / 0.3); at[i] = mix(from[i], want[i], smooth(t[i])); at[i].y = want[i].y + sin(.pi * t[i]) * 0.055 } else { at[i].y = want[i].y } }
        return at
    }
}

typealias Key = (t: Double, x: Double, y: Double, z: Double)
/// A smooth path through a few places, so hands never stop dead between them.
func track(_ k: Double, _ keys: [Key]) -> V3 {
    var i = 0; while i < keys.count - 2 && k > keys[i + 1].t { i += 1 }; let a = keys[max(0, i - 1)], b = keys[i], c = keys[i + 1], d = keys[min(keys.count - 1, i + 2)], span = c.t - b.t, u = clamp((k - b.t) / max(1e-4, span), 0, 1), u2 = u * u, u3 = u2 * u
    let w0: Double = 0.8 * span / max(1e-3, c.t - a.t), w1: Double = 0.8 * span / max(1e-3, d.t - b.t), h0: Double = 2 * u3 - 3 * u2 + 1, h1: Double = u3 - 2 * u2 + u, h2: Double = 3 * u2 - 2 * u3, h3: Double = u3 - u2
    func go(_ a: Double, _ b: Double, _ c: Double, _ d: Double) -> Double { let m0 = (c - a) * w0, m1 = (d - b) * w1; return h0 * b + h1 * m0 + h2 * c + h3 * m1 }
    return V3(go(a.x, b.x, c.x, d.x), go(a.y, b.y, c.y, d.y), go(a.z, b.z, c.z, d.z))
}
/// 1 between two moments, easing in and out either side.
private func during(_ k: Double, _ a: Double, _ b: Double, _ e: Double = 0.05) -> Double { smooth((k - a + e) / (2 * e)) * (1 - smooth((k - b + e) / (2 * e))) }

extension Body {
    /// Standing about: weight shifting a little, leaning this far forward.
    func rest(_ time: Double, lean: Double = 0, crouch: Double = 0, sway: Double = 0.4, turn: Double = 0, bow: Double = 0, back: Double = 0) {
        let s = scale, h = restHips + V3(sin(time * 0.9) * 0.02 * sway, -crouch * s, -back * s), f = V3(sin(turn), 0, cos(turn)); torso(h, up: V3(0, 1, lean * 0.4 + bow * 0.5).unit, front: V3(0, -bow * 0.4, 1).unit, chestUp: V3(0, 1, lean + bow).unit, chestFront: (f - V3(0, lean + bow, 0)).unit)
    }
    func feet(_ at: [V3], toes: Double = 0.2) { for i in 0..<2 { let sd = i == 0 ? -1.0 : 1.0; stand(sd, on: at[i], pole: V3(sd * 0.3, 0, 1), toe: V3(sd * toes, -0.1, 1).unit, up: .up) } }
    func plant(_ wide: Double = 1, _ stagger: Double = 0.02) -> [V3] { [V3(-0.105 * wide * scale, 0.085 * scale, stagger), V3(0.105 * wide * scale, 0.085 * scale, -stagger)] }
    /// A hand, measured from the hips of somebody 1.75 m tall.
    func hand(_ side: Double, _ p: V3, fingers: V3 = V3(0, 0.15, 1), palm: V3? = nil, pole: V3? = nil) { reach(side, to: V3(p.x * scale, restHips.y + p.y * scale, p.z * scale), pole: pole ?? V3(side, -0.7, -0.45), fingers: fingers.unit, palm: (palm ?? V3(-side, 0.1, 0)).unit) }
}

extension ClimbPose {
    /// Everything done on the ground with a rope in your hands. Returns how tightly each hand is closed.
    func ritual(_ time: Double, _ dt: Double) -> (Double, Double) {
        let c = climb, k = clamp(c.t / max(0.05, c.dur), 0, 1), b = body, w = sin(time * 7) * 0.016
        switch c.phase {
        case .tiein:
            b.rest(time, lean: 0.1 + 0.08 * sin(k * .pi)); let fid = sin(c.t * 5.5) * 0.008
            var R = track(k, [(0, 0.2, -0.02, 0.1), (0.07, 0.3, 0.2, 0.42), (0.14, 0.1, 0.2, 0.3), (0.2, -0.06, 0.27, 0.3), (0.25, -0.03, 0.14, 0.33), (0.3, 0.12, 0.2, 0.28), (0.35, 0.02, 0.27, 0.27), (0.4, 0.13, 0.17, 0.3), (0.46, 0.05, -0.1, 0.24), (0.52, 0.03, 0, 0.16), (0.57, 0.05, 0.1, 0.24), (0.63, -0.04, 0.12, 0.27), (0.68, 0.09, 0.03, 0.27), (0.73, -0.03, 0.02, 0.26), (0.79, 0.11, 0.12, 0.27), (0.85, 0.05, 0.05, 0.22), (0.9, 0.2, 0.1, 0.32), (0.94, 0.05, 0.05, 0.22), (0.98, 0.17, 0.16, 0.34), (1, 0.14, 0.02, 0.16)])
            var L = track(k, [(0, -0.18, -0.03, 0.08), (0.1, -0.08, 0.16, 0.3), (0.2, -0.05, 0.2, 0.31), (0.3, -0.07, 0.19, 0.3), (0.4, -0.06, 0.18, 0.3), (0.47, -0.07, 0.02, 0.2), (0.55, -0.05, 0.06, 0.2), (0.65, -0.05, 0.07, 0.24), (0.8, -0.05, 0.07, 0.24), (0.9, -0.08, -0.02, 0.2), (0.94, -0.05, 0.05, 0.22), (0.98, -0.1, -0.06, 0.2), (1, -0.16, 0, 0.12)])
            R.y += fid; L.y -= fid; b.hand(1, R, fingers: V3(-0.55, -0.15, 0.8), palm: V3(-0.6, -0.5, -0.3)); b.hand(-1, L, fingers: V3(0.55, -0.1, 0.8), palm: V3(0.6, -0.4, -0.3)); b.feet(b.plant(1.15)); b.look(V3(0.03 + (R.x - 0.03) * 0.6, k < 0.08 ? -0.2 : -0.95, 0.75)); return (0.72, 0.72)
        case .untie:
            b.rest(time, lean: 0.09); let u = w * during(k, -1, 0.6)
            let R = track(k, [(0, 0.16, 0, 0.14), (0.12, 0.05, 0.06, 0.22), (0.25, 0.08, 0.1, 0.27), (0.38, 0.02, 0.05, 0.24), (0.5, 0.13, 0.14, 0.31), (0.62, 0.04, 0.02, 0.2), (0.74, 0.2, 0.12, 0.42), (0.84, 0.34, -0.02, 0.4), (1, 0.2, -0.04, 0.06)]), L = track(k, [(0, -0.16, 0, 0.12), (0.12, -0.05, 0.05, 0.21), (0.55, -0.06, 0.06, 0.22), (0.7, -0.05, 0, 0.18), (1, -0.18, -0.03, 0.06)])
            b.hand(1, R + V3(u, u, 0), fingers: V3(-0.5, -0.1, 0.85)); b.hand(-1, L - V3(u, 0, 0), fingers: V3(0.5, -0.1, 0.85)); b.feet(b.plant(1.1)); b.look(V3(k > 0.72 ? 0.5 : 0.04, -0.9, 0.8)); return (0.7, k > 0.84 ? 0.25 : 0.72)
        case .check:
            b.rest(time, lean: 0.04, sway: 0.6); let tug = during(k, 0.12, 0.45) * (0.5 - 0.5 * cos((k - 0.12) * 30)) * 0.05
            b.hand(1, track(k, [(0, 0.15, 0, 0.12), (0.12, 0.04, 0.06, 0.24), (0.45, 0.04, 0.07, 0.25), (0.58, 0.24, 0.24, 0.3), (0.78, 0.23, 0.22, 0.3), (0.9, 0.1, 0.34, 0.3), (1, 0.2, -0.02, 0.08)]) + V3(0, tug, tug)); b.hand(-1, track(k, [(0, -0.16, 0, 0.1), (0.2, -0.13, -0.02, 0.15), (0.7, -0.13, -0.02, 0.15), (1, -0.18, -0.04, 0.05)])); b.feet(b.plant()); b.look(k < 0.42 ? V3(0, -0.9, 0.8) : V3(0.75, -0.15, 0.7)); return (0.4, 0.65)
        default: return gate(time, dt, k)
        }
    }
    /// Working the gate. In: carabiner off the top, walk it down as it folds, clip the belay loop, two good tugs. Out: pick it up by its loop, walk it upright, and hand the carabiner back.
    private func gate(_ time: Double, _ dt: Double, _ k: Double) -> (Double, Double) {
        let c = climb, out = c.phase == .clipout, b = body, s = b.scale, loop = local(Rig.gateLoop(c)); func ramp(_ a: Double, _ z: Double) -> Double { Rig.ramp(k, a, z) }
        let left = out ? ramp(0.2, 0.3) * (1 - ramp(0.88, 0.97)) : ramp(0.02, 0.12) * (1 - ramp(0.33, 0.41)), right = out ? ramp(0.72, 0.8) * (1 - ramp(0.88, 0.96)) : ramp(0.03, 0.13) * (1 - ramp(0.2, 0.27))
        let bend = smooth(clamp((1.02 * s - loop.y) / (0.85 * s), 0, 1) * left); b.rest(time, lean: 0.05, crouch: 0.36 * bend, sway: 0.3 * (1 - bend), bow: 0.75 * bend, back: 0.17 * bend)
        b.feet(steps.to(b.plant(1.1 + bend * 0.2, 0.02 + 0.09 * bend).map(world), dt).map(local))
        let tug = out ? 0 : ramp(0.76, 0.8) * (1 - ramp(0.95, 1)) * max(0, sin((k - 0.76) * 58)) * 0.075
        let R = out ? track(k, [(0, 0.22, -0.02, 0.06), (0.2, 0.2, 0.02, 0.1), (0.54, 0.16, 0.02, 0.16), (0.61, 0.04, 0, 0.19), (0.7, 0.04, 0.02, 0.2), (0.76, 0.1, 0.2, 0.3), (0.95, 0.2, 0.02, 0.12), (1, 0.2, -0.02, 0.07)]) : track(k, [(0, 0.2, -0.02, 0.06), (0.26, 0.2, 0.34, 0.36), (0.44, 0.17, 0.26, 0.3), (0.58, 0.05, 0.06, 0.22), (0.66, 0.03, 0, 0.18), (0.73, 0.04, 0.02, 0.19), (0.79, 0.03, 0.3, 0.25), (0.95, 0.03, 0.3, 0.25), (1, 0.19, 0, 0.08)])
        let L = out ? track(k, [(0, -0.2, -0.02, 0.06), (0.95, -0.2, 0, 0.1), (1, -0.2, -0.02, 0.06)]) : track(k, [(0, -0.2, -0.02, 0.06), (0.42, -0.2, 0.02, 0.12), (0.56, -0.07, 0.02, 0.19), (0.7, -0.05, 0, 0.18), (0.78, -0.12, -0.02, 0.14), (1, -0.2, -0.02, 0.06)])
        for (sd, q, w) in [(1.0, R, right), (-1.0, L, left)] { let own = V3(q.x * s, b.restHips.y + (q.y - (sd > 0 ? tug : 0)) * s - 0.3 * bend * s * (1 - w), q.z * s), on = V3(loop.x + sd * 0.035, max(0.09, loop.y + 0.015), loop.z - 0.075), f: V3 = w > 0.5 ? V3(-sd * 0.25, mix(0.35, -0.85, bend), 0.9) : V3(0, 0.15, 1); b.reach(sd, to: mix(own, on, w), pole: V3(sd, mix(-0.7, -0.35, bend), -0.45), fingers: f.unit, palm: V3(-sd, 0.1, 0).unit) }
        b.look(left > 0.3 || right > 0.3 ? V3(loop.x, loop.y - 1.5 * s + 0.4 * bend * s, max(0.25, loop.z)).unit : V3(0.03, !out && k > 0.8 ? 0.75 : -0.85, 0.8)); return (0.3 + 0.45 * left, 0.35 + 0.4 * max(right, k > 0.2 && k < 0.9 ? 1 : 0))
    }

    /// On the rope: a real weight on a spring. Falls run out and catch, swings meet the wall feet first.
    func dangle(_ time: Double, _ dt: Double) -> (Double, Double) {
        let c = climb, b = body, s = b.scale, lead = c.kind == .lead, ph = c.phase, L = f.shape.length, u = clamp(r.at, 0.1, f.shape.width - 0.1), up = V3.up
        if !swinging { swinging = true; hangT = 0; fallen = 0; if !pel.on { at = f.point(u, max(1, c.rope)) + f.outward(u, 1) * 0.7 }; ceiling = at.y - (ph == .hang ? (lead ? 0.1 : 0.28) : 0.12); speed = ph == .hang ? f.outward(u, clamp(at.y, 0.3, L)) * (lead ? 1.1 : 0.6) : V3(); hipS = clamp(at.y, 0.3, L) }
        hangT += dt; let top = Rig.top(c), stand = root.y + b.restHips.y, want = f.point(u, clamp(ph == .take ? L - 0.35 : c.rope, 0.3, L)).y, ty = max(stand * 0.98, min(want, ceiling, top.y - 0.55 * s)), near = ph == .touch ? 1 : smooth((stand + 1.4 - ty) / 1.4)
        let w = c.kind == .auto ? 8.5 : lead && ph == .hang ? 5.4 : 7, z = c.kind == .auto ? 0.9 : lead ? 0.34 : 0.45, rope = max(0.3, top.y - ty) - 9.81 / (w * w); var left = min(dt, 0.1), off = 1.0, n = f.outward(u, clamp(hipS, 0.1, L))
        while left > 1e-5 { let h = min(left, 1.0 / 120); left -= h; var a = V3(0, -9.81, 0); let v = top - at, q = v.length, d = v / max(1e-6, q)
            if q > rope { let out: Double = speed.dot(d), hold: Double = w * w * (q - rope) - 2 * z * w * out; a += d * max(0, hold) }
            let g = gap(at, &hipS); n = g.n; off = g.d; let arm = 0.62 * s; if off < arm { let vn: Double = speed.dot(n), soak: Double = vn < 0 ? vn * 9 : vn * 3, push: Double = (arm - off) * 60 - soak; a += n * push }
            a.x -= speed.x * 0.9; a.z -= speed.z * 0.9; if near > 0 { a.x += ((root.x - at.x) * 14 - speed.x * 6) * near; a.z += ((root.z - at.z) * 14 - speed.z * 6) * near }
            speed += a * h; at += speed * h; let floor = root.y + b.restHips.y * 0.97; if at.y < floor { at.y = floor; speed.y = max(0, speed.y) } }
        let p = at, flat = V3(n.x, 0, n.z).unit, fw = -flat, right = up.cross(fw).unit, rush = ph == .hang ? smooth((-speed.y - 1.2) / 3.5) : 0, drop: Double = { fallen = damp(fallen, rush, 14, dt); return fallen }(), idle = walking0(c), sit = clamp(hangT / 0.5, 0, 1) * (1 - near * 0.9), swing = clamp(speed.dot(flat), -1.5, 1.5)
        let tip: Double = 0.34 * sit - swing * 0.12 * (1 - near) - drop * 0.15, chest = (up + flat * tip + right * (sin(time * 0.8 + seed) * 0.03 * (1 - near))).unit
        b.torso(local(p), up: turn((up + flat * (0.6 * sit)).unit), front: turn((fw + up * (0.4 * sit)).unit), chestUp: turn(chest), chestFront: turn(fw))
        let walking = ph == .lower, legs = b.leg * 0.96, onWall = 1 - smooth((off - 0.85 * s) / (0.35 * s)), upWall = f.upward(u, clamp(hipS, 0.1, L)), pull = (top - p).unit
        for (i, sd) in [-1.0, 1.0].enumerated() {
            let q = c.rope * 2.1 + (sd > 0 ? 0.5 : 0), cyc = q - q.rounded(.down), st = walking ? 1 - cyc * 2 : sd * 0.25, lift = walking ? max(0, sin(cyc * .pi * 2 + .pi)) : 0, fs = clamp(hipS - 0.42 * s - st * 0.13 * s, 0.05, L), fu = clamp(u + sd * 0.15, 0.05, f.shape.width - 0.05), clear: Double = (0.1 + lift * 0.09) * s, foot: V3 = f.point(fu, fs) + f.outward(fu, fs) * clear
            let wave = sin(time * 1.7 + sd + seed) * 0.05, drop0: Double = legs * (0.8 + sd * 0.05), behind: Double = -0.2 * s - swing * 0.16 + wave, air0: V3 = p - up * drop0, air: V3 = air0 + right * (sd * 0.12 * s) + flat * behind; var goal = mix(air, foot, onWall * mix(1, 0.3, smooth((drop - 0.3) / 0.4)))
            let ground = V3(root.x, root.y + 0.085 * s, root.z) + right * (sd * 0.105 * s); goal = mix(goal, ground, smooth((near - 0.35) / 0.6)); goal.y = max(goal.y, root.y + 0.085 * s); if hangT <= dt { toe[i] = Follow(); dang[i] = Follow(); _ = dang[i].to(world(b.wp[i == 0 ? 16 : 19]), 10, dt) }
            let to = dang[i].to(goal, walking ? 15 : 10, dt); b.stand(sd, on: local(to), pole: turn(up * (1 - near) + fw * (0.5 + near) + right * (sd * 0.35)), toe: turn((fw + upWall * mix(-0.15, 0.45, onWall * (1 - near))).unit), up: .up)
            let high: Double = (0.44 + (sd < 0 ? 0.13 : 0)) * s, grip0: V3 = p + pull * high, grip: V3 = grip0 + fw * (0.19 * s) + right * (sd * 0.03), loose0: V3 = p + right * (sd * 0.24 * s), loose: V3 = loose0 - up * (0.06 * s) + fw * (0.08 * s); var h = grip, fi = up
            h = mix(h, p + up * (0.68 * s) + right * (sd * 0.42 * s) + fw * (0.22 * s), drop); fi = (fi + right * (sd * 0.5 * drop)).unit; if idle > 0, sd > 0 { h = mix(h, p + right * (0.34 * s) + up * ((0.02 + sin(time * 1.4) * 0.05) * s) + fw * (0.12 * s), idle); fi = mix(fi, (fw - up * 0.6).unit, idle).unit }
            let k = ph == .touch ? smooth(c.t / c.dur) * 0.7 : 0; h = mix(h, loose, k); fi = mix(fi.unit, (fw - up).unit, k); b.reach(sd, to: local(h), pole: turn(right * sd - up), fingers: turn(fi.unit), palm: turn(right * -sd))
        }
        let eyes = walking ? flat - up * 0.7 : ph == .take ? flat - up * 0.5 : ph == .touch ? fw : fw + up * 0.55; b.look(turn(gaze.to((eyes + right * (sin(time * 0.5 + seed) * 0.4)).unit, 6, dt))); pel = Follow(); return (0.75, 0.75 - 0.45 * idle)
    }
    /// Some people let go of the rope with one hand on the way down.
    private func walking0(_ c: Climb) -> Double { c.phase == .lower && Int(seed) % 3 == 1 ? smooth((c.rope - 1.5) / 1) * smooth((c.t - 0.3) / 0.7) : 0 }
}

/// Holding somebody's rope. The hands work as much rope as the climber has actually moved, and otherwise hold still and watch.
public final class BelayPose {
    let body: Body, seed: Double; private var steps = Steps(), y = 0.0, owed = 0.0, u = 0.0, idle = 0.0, on = 0.0, at = 0.0, lock = 0.0, lean = 0.0, slip = 0.0, clipped = -1, eyes = Follow(), first = true, was: Pose?, since = 1.0, mode = -1
    public init(_ b: Body, seed: Int) { body = b; self.seed = Double(seed % 97) }
    private static func along(_ k: Double, _ l: [(t: Double, y: Double, z: Double, x: Double)]) -> V3 { var i = 0; while i < l.count - 2 && k > l[i + 1].t { i += 1 }; let a = l[i], b = l[i + 1], u = smooth((k - a.t) / max(1e-4, b.t - a.t)); return V3(mix(a.x, b.x, u), mix(a.y, b.y, u), mix(a.z, b.z, u)) }
    private static let hold = V3(-0.05, 0.34, 0.27), brake = V3(0.17, -0.12, 0.13)
    // leading: the brake hand feeds rope up and the other draws out an arm's length. On a top rope: pull down, brake up and out, lock off, hand under, slide.
    private static let payG = [(0.0, 0.34, 0.27, -0.05), (0.24, 0.13, 0.25, -0.03), (0.62, 0.6, 0.36, -0.04), (0.76, 0.56, 0.34, -0.05), (1, 0.34, 0.27, -0.05)].map { (t: $0.0, y: $0.1, z: $0.2, x: $0.3) }, payB = [(0.0, -0.12, 0.13, 0.17), (0.24, -0.16, 0.12, 0.18), (0.62, 0, 0.23, 0.09), (0.74, 0, 0.23, 0.09), (1, -0.12, 0.13, 0.17)].map { (t: $0.0, y: $0.1, z: $0.2, x: $0.3) }
    private static let takeG = [(0.0, 0.34, 0.27, -0.05), (0.12, 0.52, 0.3, -0.04), (0.42, 0.18, 0.25, -0.03), (0.56, 0.16, 0.24, -0.02), (0.7, -0.06, 0.18, 0.1), (0.86, -0.06, 0.18, 0.1), (1, 0.34, 0.27, -0.05)].map { (t: $0.0, y: $0.1, z: $0.2, x: $0.3) }, takeB = [(0.0, -0.12, 0.13, 0.17), (0.12, -0.02, 0.22, 0.12), (0.42, 0.3, 0.37, 0.15), (0.56, -0.2, 0.1, 0.2), (0.72, -0.2, 0.1, 0.2), (0.86, -0.03, 0.2, 0.12), (1, -0.12, 0.13, 0.17)].map { (t: $0.0, y: $0.1, z: $0.2, x: $0.3) }

    /// `hip`: where the climber is. `me` and `yaw`: where whoever's holding the rope is standing.
    public func pose(_ c: Climb, hip: V3, me: V3, yaw: Double, _ time: Double, _ dt: Double) -> Pose {
        body.dt = dt; let lead = c.kind == .lead, wall = !c.phase.loaded && !c.phase.grounded, low = c.phase == .lower, loaded = c.phase == .hang || c.phase == .take, s = body.scale, cs = cos(yaw), sn = sin(yaw); func local(_ p: V3) -> V3 { let d = p - me; return V3(d.x * cs - d.z * sn, d.y, d.x * sn + d.z * cs) }; func world(_ p: V3) -> V3 { me + V3(p.x * cs + p.z * sn, p.y, -p.x * sn + p.z * cs) }
        if first { first = false; y = hip.y }; if !wall { y = hip.y; owed = 0; u = 0 } else if hip.y > y + 0.03 { owed += hip.y - y; y = hip.y } else if hip.y < y - 0.25 { y = hip.y }
        // an armful all at once for a clip, which comes back in as they climb past
        let pulling = lead && c.phase == .clip && c.t > c.dur * 0.24; if pulling && clipped != c.step { clipped = c.step; owed += 0.62 }; let r0 = lead ? 0.24 : 0.12, r1 = lead ? 0.62 : 0.42
        if wall { if u == 0 { if owed > 0.07 { u = 0.001; idle = 0 } } else if u < r0 || u >= r1 { u += dt * (pulling ? 1.9 : 1.15); if u >= 1 { u = 0 } else if u > r0 && u < r1 { u = r0 } } else { let run = min(owed, min(pulling ? 1.7 : 1.05, 0.04 + owed * 5.5) * dt); owed -= run; u += run / 0.46 * (r1 - r0); idle = run > dt * 0.05 ? 0 : idle + dt; if idle > 0.35 { u = 0 } } }
        on = damp(on, u > 0 ? 1 : 0, u > 0 ? 12 : 6, dt); if on < 0.06 { at = u } else if u > 0 { var d = u - at; d -= d.rounded(); at += d * (1 - exp(-16 * dt)); at -= at.rounded(.down) }; lock = damp(lock, loaded ? 1 : low ? 0.55 : 0, loaded ? 9 : 4, dt); lean = damp(lean, pulling ? 1 : 0, 3.5, dt); slip = damp(slip, low ? 1 : 0, 6, dt)
        let task = c.phase == .tiein || c.phase == .untie ? 1 : c.phase == .check ? 2 : c.phase == .chalkup || c.phase == .touch || c.phase == .approach ? 3 : 0; if task != mode { was = mode < 0 ? nil : body.pose; since = 0; mode = task }; since += dt
        var G = BelayPose.hold, B = BelayPose.brake, grip = (0.5, 0.72)
        if task == 1 { body.rest(time, lean: 0.09, sway: 0.5); let f = time * 2.2; G = V3(-0.06 + cos(f * 0.8) * 0.02, 0.04, 0.22); B = V3(0.06 + sin(f) * 0.04, 0.06 + cos(f * 1.3) * 0.03, 0.23) }
        else if task == 2 { let k = clamp(c.t / c.dur, 0, 1), tug = (0.5 - 0.5 * cos(k * 26)) * 0.03 * during(k, 0.25, 0.6); body.rest(time, lean: 0.12, turn: -0.35); G = V3(-0.1, 0, 0.18); B = track(k, [(0, 0.1, 0, 0.18), (0.25, 0, 0.05, 0.42), (0.6, 0, 0.05, 0.42), (0.8, 0.12, 0.42, 0.32), (1, 0.14, 0, 0.16)]) + V3(0, tug, 0) }
        else {
            let jolt = loaded ? exp(-c.t * 3) * smooth(c.t / 0.12) : 0; body.rest(time, lean: -0.05 - jolt * 0.12 - lock * 0.07 + lean * 0.1, crouch: 0.012 + lock * 0.045 - jolt * 0.02, sway: 0.5 * (1 - lock), turn: -0.1)
            do { G = mix(G, BelayPose.along(at, lead ? BelayPose.payG : BelayPose.takeG), on); B = mix(B, BelayPose.along(at, lead ? BelayPose.payB : BelayPose.takeB), on); let k = max(lock, jolt); G = mix(G, V3(-0.05, 0.42 + jolt * 0.16, 0.28), k); B = mix(B, V3(0.21, -0.21, 0.05), k) }
            if slip > 0.001 { let q = time * 0.55 + seed, r = q - q.rounded(.down), creep = smooth(r < 0.72 ? r / 0.72 : 1 - (r - 0.72) / 0.28); G = mix(G, V3(-0.045, 0.07, 0.235), slip); B = mix(B, V3(0.2 - creep * 0.05, -0.2 + creep * 0.12, 0.08 + creep * 0.07), slip); grip = (mix(0.5, 0.7, slip), mix(0.72, 0.62, slip)) }
            let breathe = sin(time * 1.6 + seed) * 0.005; G.y += breathe; B.y += breathe
        }
        let far = clamp((G.y - 0.3) * 2, -0.4, 1); body.hand(-1, G, fingers: V3(0.35, 0.55 + far * 0.35, 0.6 - far * 0.3), palm: V3(0.75, -0.1, -0.35), pole: V3(-1, -0.7, -0.35)); body.hand(1, B, fingers: V3(-0.35, -0.45 + (B.y + 0.12) * 1.8, 0.75), palm: V3(-0.8, -0.35, 0), pole: V3(1, -0.2, -0.75))
        var feet = body.plant(1.15 + lock * 0.35, 0.05 + lock * 0.06); if lean > 0.02 { feet[0].z += lean * 0.12 * s }; body.feet(steps.to(feet.map(world), dt).map(local))
        let head = V3(0, 1.55 * s, 0), see: V3 = task == 1 ? V3(0, sin(time * 0.5) > 0.85 ? -0.1 : -0.95, 0.8) : task == 2 ? V3(-0.6, -0.35, 0.8) : (local(hip) + V3(0, 0.35, 0) - head).unit; body.look(eyes.to(see.unit, 5, dt))
        var p = body.pose; if let q = was, since < 0.4 { p.ease(from: q, smoother(since / 0.4)) } else { was = nil }; p.grip = grip; return p
    }
}
