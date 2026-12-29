import Foundation

/// A skeleton that can be told where its hands, feet and hips go. Works in the game's own space, facing +z with the feet at the origin.
public final class Body {
    enum B { static let root = 0, pelvis = 1, spine = 2, chest = 3, neck = 4, head = 5, clavL = 6, clavR = 10, thighL = 14, thighR = 17 }
    static let parent = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 1, 14, 15, 1, 17, 18], deg = Double.pi / 180
    let scale: Double, joints: [V3]; var off: [V3] = [], dir: [V3] = [], front: [V3] = [], back: [Quat] = [], len: [Double] = []
    var local = Array(repeating: Quat(), count: 20), wr = Array(repeating: Quat(), count: 20), wp = Array(repeating: V3(), count: 20), hips = V3(), dt = 0.0, bent = Array(repeating: V3(), count: 20), neutral = [Double.pi / 2, .pi / 2]
    var restHips: V3 { off[1] }; var arm: Double { len[7] + len[8] }; var leg: Double { len[14] + len[15] }
    public init(_ h: Pack.Human) {
        func v(_ a: [Double]) -> V3 { V3(a[0], a[1], -a[2]) }; scale = h.scale; joints = h.joints.map(v); let tips = h.tips.map(v), child: [V3] = [joints[1], joints[2], joints[3], joints[4], joints[5], tips[4], joints[7], joints[8], joints[9], tips[0], joints[11], joints[12], joints[13], tips[1], joints[15], joints[16], tips[2], joints[18], joints[19], tips[3]]
        for b in 0..<20 { let p = Body.parent[b]; off.append(p < 0 ? joints[b] : joints[b] - joints[p]); let d = child[b] - joints[b]; len.append(d.length); let u = d.unit; dir.append(u)
            let f: V3 = b == 9 ? V3(1, 0, 0) : b == 13 ? V3(-1, 0, 0) : [16, 19, 6, 10].contains(b) ? .up : V3(0, 0, 1), g = f.without(u).unit; front.append(g); back.append(Quat(basis: u, g, u.cross(g)).back) }
        hips = off[1]; neutral = [acos(clamp(dir[15].dot(dir[16]), -1, 1)), acos(clamp(dir[18].dot(dir[19]), -1, 1))]; fk()
    }
    func fk() { for b in 0..<20 { bone(b) } }
    func bone(_ b: Int) { let p = Body.parent[b]; if p < 0 { wr[b] = local[b]; wp[b] = off[b]; return }; wr[b] = wr[p] * local[b]; wp[b] = wp[p] + wr[p] * (b == 1 ? hips : off[b]) }
    private func aimed(_ b: Int, _ d: V3, _ hint: V3) -> Quat { let u = d.unit; var f = hint.without(u); if f.dot(f) < 1e-8 { f = front[b].without(u) }; f = f.unit; return Quat(basis: u, f, u.cross(f)) * back[b] }
    private func set(_ b: Int, _ q: Quat) { local[b] = (wr[Body.parent[b]].back * q).unit; bone(b) }
    func aim(_ b: Int, _ d: V3, _ hint: V3) { set(b, aimed(b, d, hint)) }
    func torso(_ at: V3, up: V3, front f: V3, chestUp: V3, chestFront: V3) {
        hips = at; local[0] = Quat(); bone(0); let p = aimed(1, up, f); local[1] = p; bone(1); var c = aimed(3, chestUp, chestFront); let r = p.back * c, a = 2 * acos(clamp(abs(r.w), 0, 1)); if a > 55 * Body.deg { c = p.eased(to: c, 55 * Body.deg / a) }
        set(2, p.eased(to: c, 0.5)); set(3, c); for b in 4..<20 { local[b] = Quat(); bone(b) }
    }
    func look(_ to: V3, up hint: V3? = nil) {
        let f = wr[3] * V3(0, 0, 1), up = hint ?? wr[3] * .up; var d = to.unit; let k = d.dot(f); if k < 0.15 { d = (d + f * (0.15 - k)).unit }; aim(4, up + d * 0.08, d); aim(5, up.without(d), d)
    }
    private static func cone(_ axis: V3, _ d: V3, _ most: Double, least: Bool = false) -> V3 { let u = d.unit, c = clamp(u.dot(axis), -1, 1), a = acos(c); if least ? a >= most : a <= most { return u }; var p = u - axis * c; if p.dot(p) < 1e-8 { p = V3(0, 0, 1).without(axis) }; return axis * cos(most) + p.unit * sin(most) }
    /// Which way a knee or elbow can point for a limb in this direction.
    private func pole(_ d: V3, _ want: V3, _ frame: Quat, _ side: Double, leg: Bool) -> V3 {
        let f = frame * V3(0, 0, 1), up = frame * .up, out = frame * V3(side, 0, 0), th = atan2(d.dot(f), -d.dot(up)); var n = ((f * cos(th) + up * sin(th)) * (leg ? 1 : -1)).without(d); if n.dot(n) < 1e-6 { n = (leg ? f : -up).without(d) }; n = n.unit
        var l = d.cross(n).unit; if l.dot(leg ? out : out - up * 0.5) < 0 { l = -l }; let p = want.without(d); if p.dot(p) < 1e-8 { return n }; let a = clamp(atan2(p.dot(l), p.dot(n)), -(leg ? 35 : 40) * Body.deg, (leg ? 80 : 110) * Body.deg); return n * cos(a) + l * sin(a)
    }
    private func bend(_ b: Int, _ to: V3, _ pole: V3, leg: Bool) {
        let s = wp[b], a = len[b], c = len[b + 1], v = to - s, inner = (leg ? 32 : 28) * Body.deg, d = clamp(v.length, (a * a + c * c - 2 * a * c * cos(inner)).squareRoot(), (a + c) * 0.9995), u = v.unit, k = clamp((a * a + d * d - c * c) / (2 * a * d), -1, 1)
        var p = pole.without(u); if p.dot(p) < 1e-8 { p = V3(0, 0, 1).without(u) }; p = p.unit; if dt > 0, bent[b].dot(bent[b]) > 0.5 { let m = mix(bent[b], p, 1 - exp(-13 * dt)).without(u); if m.dot(m) > 0.02 { p = m.unit } }; bent[b] = p; let e = s + u * (a * k) + p * (a * (1 - k * k).squareRoot()), t = s + u * d, d1 = (e - s).unit, d2 = (t - e).unit, inside = (-p).without(d1).unit, up1 = leg ? -inside : inside
        aim(b, d1, up1); let q = (s - e).without(d2); aim(b + 1, d2, q.dot(q) < 1e-6 ? up1 : (leg ? -q : q))
    }
    func reach(_ side: Double, to: V3, pole want: V3, fingers: V3, palm: V3) {
        let c = side < 0 ? 6 : 10, up = wr[3] * .up, f = wr[3] * V3(0, 0, 1), v = to - wp[c], rest = wr[3] * dir[c]; var d = (rest + up * (clamp(v.unit.dot(up), 0, 1) * 0.35)).unit; d = (d + f * clamp(v.dot(f) * 0.12, -0.05, 0.12)).unit; aim(c, d, up); local[c + 1] = Quat(); bone(c + 1)
        let u = (to - wp[c + 1]).unit; bend(c + 1, to, pole(u, want, wr[3], side, leg: false), leg: false); aim(c + 3, Body.cone(wr[c + 2] * dir[c + 2], fingers, 75 * Body.deg), palm)
    }
    func stand(_ side: Double, on target: V3, pole want: V3, toe: V3, up footUp: V3) {
        let t = side < 0 ? 14 : 17, h = wr[1], f = h * V3(0, 0, 1), up = h * .up, out = h * V3(side, 0, 0), v = target - wp[t]; var d = v.unit, to = target; let fl = atan2(d.dot(f), -d.dot(up)), ab = asin(clamp(d.dot(out), -1, 1)), fl2 = clamp(fl, -25 * Body.deg, 135 * Body.deg), ab2 = clamp(ab, -30 * Body.deg, 85 * Body.deg)
        if fl != fl2 || ab != ab2 { d = (f * (sin(fl2) * cos(ab2)) - up * (cos(fl2) * cos(ab2)) + out * sin(ab2)).unit; to = wp[t] + d * v.length }
        bend(t, to, pole(d, want, h, side, leg: true), leg: true); let shin = wr[t + 1] * dir[t + 1], n = neutral[side < 0 ? 0 : 1], a = acos(clamp(shin.dot(toe.unit), -1, 1)), lo = n - 25 * Body.deg, hi = n + 50 * Body.deg; aim(t + 2, a < lo ? Body.cone(shin, toe, lo, least: true) : a > hi ? Body.cone(shin, toe, hi) : toe, footUp)
    }
    /// Turned round for the phone's graphics, where z runs the other way.
    var pose: Pose { var p = Pose(); for b in 0..<20 { let q = local[b]; p.q[b] = Quat(-q.x, -q.y, q.z, q.w) }; p.pelvis = V3(hips.x, hips.y, -hips.z); return p }
}

/// Something that eases after a moving target without ever jumping.
struct Follow { var p = V3(), v = V3(), on = false
    mutating func to(_ t: V3, _ rate: Double, _ dt: Double) -> V3 { if !on { p = t; v = V3(); on = true; return t }; let w = 2 * rate, x = p - t, e = exp(-w * dt), j = (v + x * w) * dt; p = t + (x + j) * e; v = (v - j * w) * e; return p }
}

/// Puts a climber's hands and feet on the actual holds, and works out what the rest of the body does about it.
public final class ClimbPose {
    let body: Body, climb: Climb, f: WallFrame, r: Route, hp: [V3], hn: [V3], hu: [V3], seed: Double; var root: V3, yaw: Double
    // on a rope
    var steps = Steps(), dang = [Follow(), Follow()], swinging = false, hangT = 0.0, ceiling = 0.0, fallen = 0.0, speed = V3()
    /// Which hand has the rope in it while it's being clipped: -1 left, 1 right.
    public private(set) var ropeHand = 0
    private var before: Pose?, last = Pose(), lastPhase: Climb.Phase?, change = 1.0
    var pel = Follow(), hands = Follow(), nn = Follow(), uu = Follow(), gaze = Follow(); private var fing = [Follow(), Follow()], palm = [Follow(), Follow()]; var toe = [Follow(), Follow()], hipS = 1.0, at = V3(); private var headS = 1.6, released = V3(), falling = false, standing: Pose?, bow = [0.0, 0.0, 0.0, 0.0]
    /// Where hands and feet ended up, to check they are where they should be.
    var aims: [V3?] = [nil, nil, nil, nil]
    public private(set) var chalking = 0.0
    public init(_ b: Body, _ c: Climb, seed: Int) { body = b; climb = c; f = c.frame; r = c.route; self.seed = Double(seed % 97); hn = r.holds.map { c.frame.outward($0.u, $0.s) }; hu = r.holds.map { c.frame.upward($0.u, $0.s) }; let n = hn; hp = r.holds.enumerated().map { c.frame.point($1.u, $1.s) + ($1.isVolume ? n[$0] * (0.05 * $1.size) : V3()) + (c.frame.def.style == "ice" ? n[$0] * Rock.ice($1.u, $1.s) : V3()) }; root = c.frame.stand(c.route.at); yaw = c.frame.facing }
    func local(_ p: V3) -> V3 { turn(p - root) }
    func world(_ p: V3) -> V3 { let c = cos(yaw), s = sin(yaw); return root + V3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) }
    func turn(_ d: V3) -> V3 { let c = cos(yaw), s = sin(yaw); return V3(d.x * c - d.z * s, d.y, d.x * s + d.z * c) }
    /// How far each axe is cocked back, for whoever's holding one.
    public private(set) var swing = [0.0, 0.0]
    public var axes: Bool { ices && swinging == false && ![.clipin, .clipout, .approach].contains(climb.phase) }
    private var ices: Bool { f.def.style == "ice" }
    /// No holds: hands go into a crack.
    private var jams: Bool { f.def.style == "crack" }
    func hand(_ i: Int) -> V3 { if jams { return hp[i] + hn[i] * (0.03 * body.scale) - hu[i] * (0.02 * body.scale) }; if ices { return hp[i] + hn[i] * (Rock.axe.out - Rock.axe.bite - 0.082 + 0.072 * body.scale) - hu[i] * (Rock.axe.up + 0.02 * body.scale) }; let h = r.holds[i], q = h.reach, s = body.scale, over = h.shape == .sloper ? 0.3 : h.shape == .pinch ? 0.1 : 0.62; return hp[i] + hn[i] * (q.out * (h.shape == .pinch ? 0.7 : 0.94) + 0.036 * s) + hu[i] * (q.up * over - 0.074 * s) }
    func foot(_ i: Int) -> V3 { if ices { return hp[i] + hn[i] * (0.215 * body.scale) + hu[i] * (0.02 * body.scale) }; if jams { return hp[i] + hn[i] * (0.115 * body.scale) + hu[i] * (0.02 * body.scale) }; let q = r.holds[i].reach, s = body.scale; return hp[i] + hn[i] * max(0.125 * s, q.out * 0.45 + 0.1 * s) + hu[i] * (q.up * 0.8 + 0.066 * s) + V3(0, 0.008, 0) }
    /// How far a point is from the panel, and which way is out.
    func gap(_ p: V3, _ hint: inout Double) -> (d: Double, n: V3) {
        let u = clamp(uAlong(p), 0.05, f.shape.width - 0.05), L = f.shape.length; var best = 1e9, s = hint; for k in -4...4 { let q = clamp(hint + Double(k) * 0.12, 0.02, L), d = (f.point(u, q) - p).length; if d < best { best = d; s = q } }
        for k in [-0.06, 0.06, -0.03, 0.03, -0.015, 0.015, -0.007, 0.007] { let q = clamp(s + k, 0.02, L), d = (f.point(u, q) - p).length; if d < best { best = d; s = q } }; hint = s; let v = p - f.point(u, s), side = v.dot(f.square(s)) < 0 ? -1.0 : 1.0; return (best * side, best > 0.04 ? v * (side / best) : f.outward(u, s))
    }
    /// Roughly how far up the panel somewhere is. On most walls that's its height; under a roof it has to be looked for.
    private func along(_ p: V3) -> Double {
        let L = f.shape.length; if !roofed { return clamp(p.y, 0.1, L) }; let u = clamp(uAlong(p), 0.05, f.shape.width - 0.05); var best = 1e9, s = 0.1, q = 0.1
        while q < L { let d = (f.point(u, q) - p).length; if d < best { best = d; s = q }; q += 0.2 }; return s
    }
    private lazy var roofed: Bool = f.shape.profile.contains { $0.angle > 60 }
    private func uAlong(_ p: V3) -> Double { let a = f.point(0, 0.3), b = f.point(f.shape.width, 0.3), d = (b - a).unit; return (p - a).dot(d) }

    public func pose(_ time: Double, _ dt: Double) -> (pose: Pose, root: V3, yaw: Double) {
        if climb.kind == .free { return move(time, dt) }; let ph = climb.phase; ropeHand = 0
        // an auto belay's gate folds down where you'd stand, so they back off to give it room and then walk in over it
        if climb.kind == .auto { let k = clamp(climb.t / max(0.05, climb.dur), 0, 1), G = Rig.Gate.self, out: Double = ph == .clipin ? mix(G.near, G.clear, Rig.ramp(k, 0.22, 0.44)) : ph == .chalkup ? G.clear : ph == .approach ? (climb.attempt == 0 ? mix(G.clear, 0.62, smooth(k)) : 0.62) : ph == .clipout ? mix(mix(0.62, G.clear + 0.05, Rig.ramp(k, 0, 0.22)), G.near, Rig.ramp(k, 0.38, 0.58)) : 0.62; root = f.stand(r.at, out) }
        if let l = lastPhase, l != ph, l.grounded || l.loaded || ph.loaded || ph.grounded, ph != .mount { before = last; change = 0 }; lastPhase = ph; change += dt
        var o: (pose: Pose, root: V3, yaw: Double); switch ph {
        case .clipin, .clipout, .tiein, .check, .untie: swinging = false; pel.on = false; body.dt = dt; aims = [nil, nil, nil, nil]; chalking = 0; let g = ritual(time, dt); var p = body.pose; p.grip = g; standing = p; o = (p, root, yaw)
        case .hang, .take, .lower, .touch: body.dt = dt; aims = [nil, nil, nil, nil]; chalking = 0; let g = dangle(time, dt); var p = body.pose; p.grip = g; standing = p; o = (p, root, yaw)
        default: if swinging { swinging = false; pel.on = false }; o = move(time, dt) }
        if let b = before, change < 0.38 { o.pose.ease(from: b, smoother(change / 0.38)) } else { before = nil }; last = o.pose; return o
    }
    private func move(_ time: Double, _ dt: Double) -> (pose: Pose, root: V3, yaw: Double) {
        let s = body.scale, ph = climb.phase; chalking = 0; body.dt = dt; aims = [nil, nil, nil, nil]
        if climb.drops, ph == .fall || ph == .jump, let d = f.def.drop { drop(d); return (body.pose, root, yaw) }
        if ph == .fall || ph == .jump { fall(time); var p = body.pose; p.grip = (0.3, 0.3); return (p, root, yaw) }
        if ph == .chalkup || ph == .approach { falling = false; pel.on = false; chalk(time, dt); standing = body.pose; return (body.pose, root, yaw) }
        falling = false; if climb.rungs { campus(time, dt); let p = body.pose; if ph == .mount, let q = standing { var e = p; e.ease(from: q, smoother(climb.t / max(0.3, climb.dur * 0.6))); return (e, root, yaw) }; standing = nil; return (p, root, yaw) }; let from = r.contacts(climb.step), moving = ph == .move && climb.step < r.moves.count ? r.moves[climb.step] : nil, l = moving?.limb ?? -1, mt = clamp(climb.t / max(0.05, climb.dur), 0, 1), dyn = moving?.dyno == true, live = pel.on
        var P = from.enumerated().map { $0 < 2 ? hand($1) : ($1 >= 0 ? foot($1) : V3()) }; let free = from.map { $0 < 0 }
        var n = V3(), up = V3(); for h in from where h >= 0 { n += hn[h]; up += hu[h] }; n = n.unit; up = up.unit; let over = clamp(-n.y, -0.5, 1)
        let thick = ices ? 0.13 : 0
        // the limb on the move: hips go first, then the hand or foot follows in a small arc
        let failing = climb.failAt == climb.step
        if let m = moving { let a = free[l] ? (l < 2 ? hand(m.hold) : foot(m.hold)) - up * 0.4 : P[l], b = l < 2 ? hand(m.hold) : foot(m.hold); var k = dyn ? (mt < 0.45 ? 0 : smoother((mt - 0.4) / 0.52)) : smoother((mt - 0.16) / 0.72); if failing { k = min(k, 0.82 + sin(time * 30) * 0.03) }; let arc = sin(.pi * k); P[l] = mix(a, b, k) + n * ((l < 2 ? 0.1 : 0.12) * s * arc * (dyn ? 0.4 : 1)) + (l < 2 && !dyn ? up * (0.035 * arc * s) : V3())
            // pluck the axe out, reach past the mark, then swing it (or a boot) back in
            if ices { let hand = l < 2, back = smooth(mt / 0.24) * (1 - smooth((mt - 0.74) / 0.1)), q = failing ? min(0.8, smoother((mt - 0.12) / 0.5)) : smoother((mt - 0.12) / 0.5); P[l] = mix(a, b, q) + n * ((hand ? 0.13 : 0.17) * back * s) + up * ((hand ? 0.05 : -0.06) * back * s); if hand { let bite: Double = 0.05 * exp(-pow((mt - 0.86) / 0.03, 2)); swing[l] = (0.24 * smooth(mt / 0.2) + 0.75 * smooth((mt - 0.35) / 0.3)) * (1 - smoother((mt - 0.72) / 0.12)) - bite } } }
        for i in 0..<2 where i != l && swing[i] != 0 { swing[i] = abs(swing[i]) < 0.01 ? 0 : swing[i] * exp(-12 * dt) }
        if l >= 0 { var s0 = along(P[l]); let g = gap(P[l], &s0), need = (l < 2 ? 0.075 : 0.1) * s + thick; if g.d < need { P[l] += g.n * ((need - g.d) * sin(.pi * clamp((mt - 0.05) / 0.9, 0, 1)).squareRoot()) } }
        var right = up.cross(-n).unit, offK = 0.0, off = -1, offDir = V3()
        if ph == .chalk { let k = mt, next = climb.step < r.moves.count ? r.moves[climb.step].limb : 0; off = next < 2 ? next : 0; let sd = off == 1 ? 1.0 : -1.0, inBag = smooth((k - 0.2) / 0.1) * (1 - smooth((k - 0.56) / 0.1)), bag = pel.p + n * (0.17 * s) + right * (sd * 0.012 * sin(climb.t * 15) * inBag) + V3(0, (0.07 - 0.12 * inBag) * s, 0), wide = pel.p + right * (sd * 0.34 * s) + n * 0.16 + V3(0, 0.12 * s, 0), to = k < 0.2 ? mix(wide, bag, smooth((k - 0.06) / 0.14)) : k > 0.62 ? mix(bag, wide, smooth((k - 0.62) / 0.1)) : bag
            offK = smoother(k / 0.16) * (1 - smoother((k - 0.8) / 0.18)); P[off] = mix(P[off], to, offK); offDir = mix((V3(0, -0.5, 0) + right * sd).unit, V3(0, -1, 0) + n * 0.1, inBag).unit; chalking = inBag }
        if ph == .clip, climb.step > 0, let q = r.moves[climb.step - 1].clip {
            // reach down for the rope, draw it up past the face, push it through the gate
            off = r.holds[max(0, from[0])].s <= r.holds[max(0, from[1])].s ? 0 : 1; let k = mt, sd = off == 1 ? 1.0 : -1.0, loop = pel.p - n * (0.17 * s) + V3(0, 0.02, 0), by = pel.p - n * (0.13 * s) + V3(0, 0.5 * s, 0) + right * (sd * 0.27 * s), u = clamp((k - 0.26) / 0.4, 0, 1), snap = exp(-pow((k - 0.72) / 0.035, 2)) * 0.03, d = Rig.draw(climb, q) + n * (0.04 - snap) - V3(0, 0.06, 0), a = smooth(u), low = mix(loop, by, a), high = mix(by, d, a)
            offK = smoother(k / 0.2) * (1 - smoother((k - 0.78) / 0.2)); P[off] = mix(P[off], mix(low, high, a), offK); offDir = (mix(V3(0, -1, 0) - n * 0.3, up - n * 0.2, smooth((u - 0.2) / 0.4)) + right * 0.05).unit; if k > 0.2 && k < 0.74 { ropeHand = off == 1 ? 1 : -1 }
        }
        // two hands on one hold sit side by side
        do { let d = P[1] - P[0], w = d.dot(right), room = 0.118 * s * (1 - smooth((abs(d.dot(up)) - 0.05 * s) / (0.1 * s))) * (1 - smooth((abs(d.dot(n)) - 0.1 * s) / (0.12 * s))); if w < room { let k = w > -0.12 * s ? 1 : 1 - smooth((-w - 0.12 * s) / (0.1 * s)); P[0] -= right * ((room - w) / 2 * k); P[1] += right * ((room - w) / 2 * k) } }
        // hips, between the hands and the feet
        var hc = 0.0, h = V3(); for i in 0..<2 { let w = i == l ? 1 - 0.55 * sin(.pi * mt) : i == off ? 1 - 0.88 * offK : 1; h += P[i] * w; hc += w }; h /= hc
        var fc = 0.0, ft = V3(); for i in 2..<4 where !free[i] { let w = i == l ? 1 - 0.7 * sin(.pi * mt) : 1; ft += P[i] * w; fc += w }; ft = fc > 0 ? ft / fc : h - V3(0, 1.45 * s, 0)
        h = hands.to(h, 9, dt); n = nn.to(n, 7, dt).unit; up = uu.to(up, 7, dt).unit; right = up.cross(-n).unit
        var c = mix(ft, h, over > 0.5 ? 0.52 : over > 0.15 ? 0.44 : over < -0.1 ? 0.34 : 0.4) + n * ((over < -0.1 ? 0.4 : over > 0.5 ? 0.3 : over > 0.15 ? 0.29 : jams ? 0.36 : ices ? 0.42 : 0.3) * s)
        if let m = moving, l < 2 { let b = hand(m.hold); c += right * ((b - c).dot(right) * 0.24 * smooth(mt * 1.35)); if dyn { let pump = mt < 0.45 ? -sin(mt / 0.45 * .pi / 2) * 0.14 : -0.14 + smooth((mt - 0.45) / 0.25) * 0.38 - smooth((mt - 0.7) / 0.3) * 0.12; c += up * (pump * s) + n * (mt < 0.45 ? -0.05 : 0.04) } else { c += up * (0.09 * s * sin(.pi * min(1, mt * 1.1))) } }
        if l >= 2 { c += n * (0.06 * sin(.pi * mt)) }; if ph == .clip, off >= 0 { let k = smooth(mt / 0.45) * (1 - smooth((mt - 0.78) / 0.22)), sd = off == 1 ? 1.0 : -1.0, to = P[off] - (c + up * (body.joints[7].y - body.joints[1].y) + right * (sd * abs(body.joints[7].x))), q = to.length, far = q - body.arm * 0.97; if far > 0 { c += to * (min(0.3, far) / q * k) } }; c += n * (sin(time * 2.2 + seed) * 0.006)
        let J = body.joints, shH = J[7].y - J[1].y, shW = abs(J[7].x), reach = body.arm * 0.985, legR = body.leg * 0.97; var bu = up
        for _ in 0..<4 { bu = mix((h - c).unit, up, 0.45).unit
            for i in 0..<2 { let sd = i == 0 ? -1.0 : 1.0, d = P[i] - (c + bu * shH + right * (sd * shW)), q = d.length, w = i == off ? 1 - offK : 1; if q > reach { c += d * ((q - reach) / q * (i == l ? 0.85 : 1) * w) }; let straight = reach * (over > 0.15 ? 0.93 : 0.86) * (0.92 + clamp(climb.ability / 12, 0, 1) * 0.08); if i != l && q < straight { c -= d * ((straight - q) / max(0.05, q) * 0.45 * w) } }
            for i in 2..<4 where !free[i] { let d = P[i] - (c + right * ((i == 2 ? -1 : 1) * 0.09 * s) - bu * (0.05 * s)), q = d.length; if q > legR { c += d * ((q - legR) / q * 0.6) }; if q < 0.3 * s { c += n * 0.03 } } }
        c = pel.to(c, dyn ? 20 : 11, dt); if !live { let q = r.holds[max(0, from[0])].s; hipS = max(0.5, q - 0.3); headS = q }
        // about to come off: legs going like a sewing machine
        if climb.shaky { let k: Double = smooth(climb.t / 0.5) * s, fast: Double = sin(time * 41 + seed) * 0.011 * k, slow: Double = sin(time * 5.3 + seed) * 0.02 * k; c += up * fast; c += right * slow }
        // never let easing pull a gripping hand off its hold, and keep hips and head this side of the panel
        func held(_ i: Int) -> Double { free[i] || i == off ? 0 : i != l ? 1 : failing ? 1 - smooth(mt / 0.2) : max(1 - smooth(mt / 0.2), smooth((mt - 0.6) / 0.38)) }
        for _ in 0..<4 { for _ in 0..<3 { for i in [2, 3, 0, 1] { let w = held(i); if w == 0 { continue }; let leg = i > 1, sd = i & 1 == 1 ? 1.0 : -1.0, a = leg ? c + right * (sd * 0.09 * s) - bu * (0.045 * s) : c + bu * shH + right * (sd * shW), d = P[i] - a, q = d.length, most = leg ? body.leg * 0.985 : body.arm * 0.995; if q > most { c += d * ((q - most) / q * (leg ? 0.8 : 1) * w) } } }
            bu = mix((h - c).unit, up, 0.5).unit; let a = gap(c, &hipS); if a.d < 0.175 * s + thick { c += a.n * ((0.175 * s + thick - a.d) * 0.9) }; let b = gap(c + bu * (0.68 * s), &headS); if b.d < 0.235 * s + thick { c += b.n * ((0.235 * s + thick - b.d) * 0.9) } }
        // nobody moves faster than this, however far apart their hands and feet are
        if live, dt > 0 { let go = c - at, q = go.length, most = 6 * dt; if q > most { c = at + go * (most / q) } }
        at = c; let chest = mix((h - c).unit, up, 0.5).unit, twist = over > 0.3 && l >= 0 && l < 2 ? (l == 0 ? 1.0 : -1.0) * 0.28 * sin(.pi * mt) : 0
        body.torso(local(c), up: turn(mix(chest, up, 0.5)), front: turn(right * twist - n), chestUp: turn(chest), chestFront: turn(-n - right * (twist * 0.5)))
        for i in 0..<2 { let sd = i == 0 ? -1.0 : 1.0; var fi = (up - n * 0.62).unit, pa = -n; if i == off { let k = smooth((offK - 0.1) / 0.6); fi = (mix(fi, offDir, k) + right * (sd * 0.9 * sin(.pi * k))).unit } else if ices { fi = (up * 0.25 - n).unit; pa = right * -sd } else if jams { fi = (up * 0.2 - n).unit; pa = right * -sd } else if i != l, from[i] >= 0 { let g = r.holds[from[i]]; if g.shape == .pinch { fi = (fi - right * (sd * 0.7)).unit } else if g.shape == .sloper { fi = (fi + n * 0.3).unit }; fi = (fi + right * (sin(g.rot) * 0.4)).unit }
            fi = fing[i].to(fi, 15, dt).unit; pa = palm[i].to(pa, 15, dt).unit; body.reach(sd, to: local(P[i]), pole: turn(right * (sd * (0.55 + over * 0.3)) - up * 0.8 + n * (0.35 - over * 0.2 + bow[i])), fingers: turn(fi), palm: turn(pa)); if i != l && i != off { aims[i] = local(P[i]) } }
        for i in 2..<4 { let sd = i == 2 ? -1.0 : 1.0; var to = P[i], t = (up * (jams || ices ? 0.1 : -0.35) - n * 0.85).unit; if free[i] && i != l { let w = sin(time * 2.1 + Double(i) + seed) * 0.05 * s; to = c - V3(0, legR * 0.88, 0) + right * (sd * 0.12 * s + w * 0.3) + n * (0.12 * s + w); t = (V3(0, -0.6, 0) - n * 0.4).unit } else if i != l { aims[i] = local(to) }
            t = toe[i - 2].to(t, 15, dt).unit; body.stand(sd, on: local(to), pole: turn(right * (sd * 0.9) + n * (bow[i] - 0.3) + up * (0.3 + over * 0.3)), toe: turn(t), up: turn((up + n * 0.4).unit)) }
        // elbows and knees swing out from whatever they would otherwise go through
        for i in 0..<4 { let b = [7, 11, 14, 17][i], a = world(body.wp[b]), e = world(body.wp[b + 1]), w = world(body.wp[b + 2]); var d = 9.0; for (p, need) in [(e, i < 2 ? 0.06 : 0.09), (mix(e, w, 0.5), i < 2 ? 0.055 : 0.07), (mix(a, e, 0.6), i < 2 ? 0.06 : 0.09)] { var q = along(p); d = min(d, gap(p, &q).d - need * s) }; bow[i] = clamp(bow[i] + (d < 0 ? min(-d, 0.1) * 90 : -min(d, 0.1) * 12) * dt, 0, 3) }
        let see: V3; if let m = moving { see = l < 2 ? hand(m.hold) : foot(m.hold) } else if ph == .top { see = c + n * 2 + V3(0, -1 + sin(time) * 0.5, 0) + right * (sin(time * 0.7) * 2) } else if climb.step < r.moves.count { see = hp[r.moves[climb.step].hold] } else { see = c + n * 0.6 - V3(0, 1.5, 0) }
        body.look(turn(gaze.to((see - c - chest * (0.62 * s)).unit, 8, dt)), up: turn(chest)); var p = body.pose; if ph == .mount, let q = standing { p.ease(from: q, smoother(climb.t / max(0.3, climb.dur * 0.85))) } else { standing = nil }; p.grip = (l == 0 ? 0.3 + 0.35 * abs(1 - 2 * mt) : off == 0 ? 0.35 : 0.65, l == 1 ? 0.3 + 0.35 * abs(1 - 2 * mt) : off == 1 ? 0.35 : 0.65); return (p, root, yaw)
    }
    /// Standing at the bottom, clapping some chalk on and looking up the route.
    private func chalk(_ time: Double, _ dt: Double) {
        let s = body.scale, k = climb.phase == .chalkup ? smooth(climb.t / 0.4) * (1 - smooth((climb.t - climb.dur + 0.4) / 0.4)) : 0, clap = abs(sin(time * 7)) * 0.05, h = body.restHips; body.torso(h + V3(sin(time * 1.1) * 0.012, sin(time * 2) * 0.003, 0), up: .up, front: V3(0, 0, 1), chestUp: V3(0, 1, -0.02), chestFront: V3(0, 0, 1))
        var feet: [V3] = []; for (i, sd) in [-1.0, 1.0].enumerated() { let rest = h + V3(sd * 0.25 * s, -0.09 * s, 0.05 * s), up = h + V3(sd * (0.035 + clap) * s, 0.2 * s, 0.3 * s); body.reach(sd, to: mix(rest, up, k), pole: V3(sd * 0.7, -0.6, -0.5), fingers: mix(V3(0, -1, 0.1), V3(-sd * 0.15, 0.35, 0.9), k).unit, palm: V3(-sd, 0, 0)); feet.append(V3(sd * 0.105 * s, 0.085 * s, i == 0 ? 0.02 : -0.03)) }; if climb.kind == .auto { feet = steps.to(feet.map(world), dt).map(self.local) }; for (i, sd) in [-1.0, 1.0].enumerated() { body.stand(sd, on: feet[i], pole: V3(sd * 0.25, 0, 1), toe: V3(sd * 0.2, -0.08, 1), up: .up) }
        let to = local(f.point(clamp(r.at, 0.1, f.shape.width - 0.1), f.shape.length * (0.55 + 0.3 * sin(time * 0.6)))) - (h + V3(0, 0.6 * s, 0)); body.look(k > 0.5 ? V3(0, -0.45, 1) : V3(to.x * 0.5, min(to.y, 1.2), max(0.8, to.z)))
    }
    /// Up the rungs with the feet off: sink a little, pull, and let go as the body goes light.
    private func campus(_ time: Double, _ dt: Double) {
        let s = body.scale, ph = climb.phase, shH = body.joints[7].y - body.joints[1].y, arm = body.arm * 0.985, flat = f.turned(V3(0, 0, 1)), fwd = -flat, right = V3.up.cross(fwd).unit, now = r.contacts(climb.step), st = ph == .move && climb.step < r.moves.count ? r.moves[climb.step] : nil, mt = clamp(climb.t / max(0.05, climb.dur), 0, 1)
        var P = [hand(now[0]), hand(now[1])], mover = -1
        // the shoulders sit under the higher hand, unless both hands are level
        func under(_ a: V3, _ b: V3) -> Double { let hi = max(a.y, b.y), lo = min(a.y, b.y); return min(hi - arm * (hi - lo > 0.1 ? 0.9 : 0.955), lo + 0.08 * s) }
        func over(_ p: V3) -> Double { (p - root).dot(right) }
        var sh = under(P[0], P[1]), lat = (over(P[0]) + over(P[1])) / 2
        if let st { mover = st.limb; let to = hand(st.hold), other = P[1 - mover], a = P[mover], after = under(to, other), slip = climb.failAt == climb.step, rise = smoother((mt - 0.12) / 0.62), dip = sin(.pi * clamp(mt / 0.24, 0, 1)) * 0.035 * s, float = sin(.pi * clamp((mt - 0.42) / 0.5, 0, 1)) * 0.05 * s
            sh = mix(sh, after, slip ? rise * 0.8 : rise) - dip + float; let k = smoother((mt - 0.4) / 0.42) * (slip ? 0.86 : 1), arc = sin(.pi * k)
            P[mover] = mix(a, to, k) + flat * (arc * 0.13 * s) + right * ((mover == 1 ? 1 : -1) * arc * 0.05); lat += (over(other) - lat) * sin(.pi * clamp(mt * 1.1, 0, 1)) * 0.7 }
        let mount = ph == .mount ? smoother((mt - 0.3) / 0.6) : 1, reach = ph == .mount ? smoother(mt / 0.42) : 1, out = ((P[0] + P[1]) * 0.5 - root).dot(flat), from = root + V3(0, body.restHips.y - (ph == .mount ? sin(.pi * clamp(mt / 0.42, 0, 1)) * 0.05 * s : 0), 0)
        var c = root + right * lat + flat * (out + 0.17 * s); c.y = sh - shH + sin(time * 2.4 + seed) * 0.004; c = mix(from, c, mount)
        if !pel.on { for (i, sd) in [-1.0, 1.0].enumerated() { toe[i] = Follow(); _ = toe[i].to(root + V3(0, 0.085 * s, 0) + right * (sd * 0.1 * s), 1, 0) } }
        c = pel.to(c, 19, dt); at = c; let push = clamp(pel.v.y, -1, 1.4), tilt = mover < 0 ? 0 : (mover == 1 ? -1.0 : 1) * sin(.pi * mt), lean = (V3.up + flat * ((0.05 + 0.1 * max(0, push)) * mount) + right * (tilt * 0.12)).unit
        body.torso(local(c), up: turn((V3.up - right * (tilt * 0.06)).unit), front: turn((fwd - right * (tilt * 0.12)).unit), chestUp: turn(lean), chestFront: turn((fwd + right * (tilt * 0.24)).unit))
        for i in 0..<2 { let sd = i == 0 ? -1.0 : 1.0; var to = P[i]; if reach < 1 { to = mix(c + right * (sd * 0.24 * s) - V3(0, 0.05 * s, 0) + fwd * (0.08 * s), to, reach) + flat * (sin(.pi * reach) * 0.05) }
            body.reach(sd, to: local(to), pole: turn(V3(0, -0.75, 0) + right * (sd * 0.75) + flat * 0.3), fingers: turn((reach < 0.5 ? fwd + V3(0, 0.3, 0) : V3.up - flat * 0.45).unit), palm: turn(fwd)); if i != mover && reach == 1 && mount == 1 { aims[i] = local(to) } }
        // knees bent and shins trailing; they kick through a little on every pull
        let thigh = body.len[14], shin = body.len[15]
        for i in 0..<2 { let sd = i == 0 ? -1.0 : 1.0, late = Double(i) * 0.03 * s, air = c + right * (sd * 0.05 * s) - V3(0, thigh * 0.9 + shin * 0.32 + late, 0) + flat * (shin * 0.78 + late - clamp(push, -0.6, 1) * 0.16 * s), floor = root + V3(0, 0.085 * s, 0) + right * (sd * 0.1 * s)
            var p = toe[i].to(mix(floor, air, smooth(mount * 1.4)), 11, dt); p.y = max(p.y, root.y + 0.07 * s); body.stand(sd, on: local(p), pole: turn(fwd + right * (sd * 0.14)), toe: turn(mix(fwd, V3(0, -1, 0) + flat * 0.35, mount).unit), up: turn(mix(V3.up, fwd * -1, mount).unit)) }
        let eyes = c + lean * (0.62 * s), see = st.map { hand($0.hold) } ?? (P[0].y > P[1].y ? P[0] : P[1]) + V3(0, 0.25, 0); body.look(turn(gaze.to((see - eyes).unit, 8, dt)))
    }
    private func fall(_ time: Double) {
        let s = body.scale, t = climb.t, isFall = climb.phase == .fall; if !falling { falling = true; released = pel.on ? at : root + V3(0, 1.5, 0) }; var n = f.outward(clamp(r.at, 0.1, f.shape.width - 0.1), 1); n.y = 0; n = n.unit; let fw = -n, right = V3.up.cross(fw).unit, floor = root.y, stand = floor + body.restHips.y
        var c: V3, crouch = 0.0, back = 0.0, air = false, up = 1.0, touch = 1.0; let h = max(0, released.y - stand + 0.18 * s), T = (2 * h / 9.81).squareRoot() + 0.01, sits = isFall && h > 0.5, away = (isFall ? 0.62 : 0.5) * (T > 0.4 ? min(1, t / T) : smooth(t / 0.45))
        if t < T { air = true; c = released + V3(0, -4.905 * t * t, 0) + n * away; up = clamp(t / T, 0, 1) }
        else { let q = t - T; touch = smooth(q / 0.34); func sink(_ d: Double) -> Double { let u = clamp(q / d, 0, 1); return u * (2 - u) }; c = released + n * away
            if sits { crouch = sink(0.2) * (1 - smooth((q - 1.15) / 0.55)); back = smooth((q - 0.12) / 0.4) * (1 - smooth((q - 0.8) / 0.4)); c += n * (back * 0.34 * s); c.y = mix(stand - crouch * 0.46 * s, floor + 0.13 * s, back) } else { crouch = sink(0.16) * (1 - smooth((q - 0.24) / 0.55)) * clamp(h / 2, 0.35, 1); c.y = stand - crouch * 0.42 * s }
            let was = released.y - 4.905 * T * T; if was < c.y { c.y = mix(was, c.y, smooth(q / 0.55)) } }
        for (dy, room) in [(-0.42, 0.2), (0.0, 0.22), (0.6, 0.2)] { var hint = clamp(c.y + dy - floor, 0.2, f.shape.length); let q = c + V3(0, dy * s, 0), w = clamp((q.y - floor - 0.05) / 0.3, 0, 1), e = gap(q, &hint); if e.d < room * s && w > 0 { c += n * (w * (room * s - e.d) / max(0.35, e.n.dot(n))) } }
        at = c; pel.on = false; let lean = crouch * 0.55 * (1 - back) - back * 0.85; body.torso(local(c), up: turn(V3.up + fw * (lean * 0.7 - (air ? 0.06 : 0))), front: turn(fw + V3(0, back * 0.6, 0)), chestUp: turn(V3.up + fw * lean), chestFront: turn(fw + V3(0, back * 0.4, 0)))
        for sd in [-1.0, 1.0] { var ft: V3; if air { ft = c - V3(0, body.leg * mix(0.8, 0.93, up), 0) + right * (sd * 0.15 * s) + fw * (mix(0.16, 0.02, up) + sd * 0.05 * (1 - up)) } else { ft = V3(c.x, floor + 0.085 * s, c.z) - n * (back * 0.34 * s) + right * (sd * 0.16 * s) + fw * ((0.05 + 0.1 * crouch) * s + back * 0.14 * s); ft.y += back * (0.05 + (sd > 0 ? 0.05 : 0)) * s }
            body.stand(sd, on: local(ft), pole: turn(fw + right * (sd * 0.45) + V3(0, back, 0)), toe: turn((fw + V3(0, air ? -0.5 : back * 0.5 - 0.1, 0)).unit), up: .up)
            let wind = sin(t * 9 + sd) * 0.12; var hd = c + V3(0, (0.62 + wind) * s, 0) + right * (sd * (0.5 + wind * 0.3) * s) + n * (0.05 - wind); if !air { let rest = c + right * (sd * 0.24 * s) - V3(0, 0.06 * s, 0) + fw * (0.06 * s), soak = c + right * (sd * 0.3 * s) + V3(0, 0.2 * s, 0) + fw * (0.36 * s), cross = c + right * (sd * 0.12 * s) + V3(0, 0.42 * s, 0) + fw * (0.32 * s); hd = mix(hd, mix(mix(rest, soak, crouch), cross, back), touch) }
            body.reach(sd, to: local(hd), pole: turn(right * sd - V3.up), fingers: turn(mix(right * sd + V3(0, 0.5, 0), fw + V3(0, -0.6 + crouch, 0), air ? 0 : touch).unit), palm: turn(right * -sd)) }
        body.look(turn(fw + V3(0, air ? -0.7 : back * 0.5, 0)))
    }
    private var letGo: Pose?, turned = 0.0, wrists: [Quat] = []
    /// Off the top: a proper drop into foam, on to the bag or under the water, then to the side and out over the edge.
    private func drop(_ kind: Drop) {
        let s = body.scale, S = kind.surface, E = kind.edge, (tA, tB, tC) = kind.stages, D = f.reach, stand = body.restHips.y, face = f.facing
        if !falling { falling = true; released = pel.on ? at : root + V3(0, 1.5, 0); letGo = body.pose; wrists = []; turned = seed.truncatingRemainder(dividingBy: 2) < 1 ? 1 : -1; for i in 0..<20 { body.bent[i] = V3() } }
        let n = V3(-sin(face), 0, -cos(face)), from = f.inside(released), ru = from.x, rz = from.z, to = (u: f.dropTo(r.at, 0).u, z: f.dropTo(ru, rz).z); func P(_ u: Double, _ y: Double, _ z: Double) -> V3 { f.place(u, y, z) }
        // a little hop outwards, then gravity
        let hitY = S + (kind == .bag ? 0.34 : 0.8) * s, h = max(0.2, released.y - hitY), away = hypot(to.z - rz, to.u - ru), T = max((2 * h / 9.81).squareRoot(), away / 2.7), v0 = 4.905 * T - h / T, vy = v0 - 9.81 * T, t = climb.t, lt = t - T
        var c = V3(), F = -n, lean = 0.0, feet = [V3(), V3()], hands = [V3(), V3()], eyes = 0.1, spun = 0.0
        func spin(_ k: Double) { spun = smooth(k) * .pi * turned; F = V3(sin(face + spun), 0, cos(face + spun)) }
        func limb(_ l: inout [V3], _ sd: Double, _ x: Double, _ y: Double, _ z: Double) { let R = V3.up.cross(F).unit; l[sd < 0 ? 0 : 1] = c + R * (sd * x * s) + V3(0, y * s, 0) + F * (z * s) }
        if lt < 0 {
            let k = t / T, w = climb.phase == .fall ? 1 : 0.55, a = t * 11 + seed; c = P(ru + (to.u - ru) * k, released.y + v0 * t - 4.905 * t * t, rz + (to.z - rz) * k); lean = kind == .bag ? -1.25 * smooth(k * 1.15) : -0.12 * k
            for sd in [-1.0, 1.0] { let q = sin(a + sd * 1.3) * w, open = smooth(k * 3)
                if kind == .bag { let e = smooth(k * 1.2); limb(&feet, sd, 0.17, mix(-0.8, 0.12, e), mix(0.05, 0.72, e)); limb(&hands, sd, 0.3 + 0.45 * open, 0.5 + 0.12 * q, 0.1) }
                else { limb(&feet, sd, 0.13, mix(-0.84, kind == .pool ? -0.88 : -0.74, k), 0.06 + 0.16 * q * (1 - k * 0.5)); limb(&hands, sd, 0.28 + 0.36 * open, 0.55 + 0.4 * open + 0.2 * q * (1 - k), 0.12 * q) } }; eyes = -0.8
        } else if kind == .bag {
            // sprung: down into it, up again, and a wobble
            let rest = S + 0.12 * s, vv = max(-6.5, vy), z = 0.3, w0 = 6.2, wd = w0 * (1 - z * z).squareRoot(), x0 = hitY - rest, e = exp(-z * w0 * lt), swing: Double = x0 * cos(wd * lt) + (vv + z * w0 * x0) / wd * sin(wd * lt), spring = max(-0.62, e * swing)
            let sit = smooth((lt - tA * 0.62) / (tA * 0.3)), k = clamp((lt - tA) / tB, 0, 1), o = clamp((lt - tA - tB) / tC, 0, 1); spin((lt - tA * 0.55) / (tA * 0.42))
            // bottom-shuffling to the edge, and off it
            let g = (k * 5).rounded(.down), shuffle = k * 5 - g, zz = mix(to.z, D - 0.34, (g + smooth(shuffle)) / 5); c = P(to.u, rest + spring + (k > 0 && k < 1 ? sin(shuffle * .pi) * 0.06 : 0), zz)
            if o > 0 { let q = smooth(o * 1.15); c = P(to.u, mix(rest, stand, q) + sin(q * .pi) * 0.12, mix(D - 0.34, D + 0.45, smooth(o * 1.5))) }; lean = mix(-1.3, 0.1, sit) * (1 - o)
            for sd in [-1.0, 1.0] { let flop = e * sin(lt * 9 + sd) * 0.18, i = sd < 0 ? 0 : 1
                limb(&feet, sd, 0.18, mix(0.05 + flop, mix(-0.02, -0.88, o), sit), mix(0.76, mix(0.7 - 0.12 * sin(shuffle * .pi), 0.04, smooth(o * 1.3)), sit))
                limb(&hands, sd, mix(0.72, 0.3, sit), mix(0.42 + flop, mix(0.02, -0.05, o), sit), mix(0.05, mix(-0.1, 0.03, o), sit)); if o > 0 { feet[i].y = max(0.085 * s, feet[i].y) } }
        } else {
            let pool = kind == .pool, deep = pool ? S - 1.55 * s : S - 0.52 * s, level = pool ? S - 0.42 * s : S - 0.12 * s, kk = max(3, -vy / (hitY - deep)), sink = deep + (hitY - deep) * exp(-kk * lt), up = smooth((lt - tA * 0.36) / (tA * 0.5)), k = clamp((lt - tA) / tB, 0, 1), o = clamp((lt - tA - tB) / tC, 0, 1)
            let cyc = k * (pool ? 3 : 6), stroke = cyc - cyc.rounded(.down), going = pool ? (cyc.rounded(.down) + smooth(stroke * 1.3)) / 3 : k; spin((lt - tA * 0.6) / (tA * 0.4))
            let bob = sin(lt * 3.1) * 0.025 * up, inner = D - Drop.rim - 0.34, wade = k > 0 && k < 1 && !pool ? sin(cyc * .pi * 2) * 0.05 : 0; c = P(to.u, mix(sink, level, up) + bob + wade, mix(to.z, inner, min(1, going)))
            let go = smooth(k * 6) * (1 - smooth((k - 0.86) / 0.14)); lean = pool ? 0.15 + go * 0.85 : 0.1 + go * 0.36; eyes = pool ? 0.35 * go : 0
            for sd in [-1.0, 1.0] { let i = sd < 0 ? 0 : 1
                if pool { // breaststroke, or treading water
                    let r = smooth(stroke * 2.2), pull = smooth((stroke - 0.4) / 0.6); limb(&feet, sd, 0.2 + 0.1 * sin(stroke * 6), mix(-0.72, -0.35, go), mix(0.05, -0.55, go))
                    limb(&hands, sd, mix(0.5, mix(0.12, 0.5, pull), go), mix(0.42 + 0.06 * sin(lt * 5 + sd), 0.42, go), mix(0.2, mix(0.4 + 0.42 * r, 0.28, pull), go)); hands[i].y = mix(hands[i].y, S - 0.02, go)
                } else { let a = sin(cyc * .pi + (sd > 0 ? 0 : .pi)), high = exp(-lt * 2.5); limb(&feet, sd, 0.14, -0.78, 0.22 * a * go); limb(&hands, sd, 0.42 - 0.1 * go, 0.3 + 0.7 * high + 0.14 * max(0, a) * go, 0.16 + 0.34 * a * go); hands[i].y = max(S + 0.05, hands[i].y) } }
            if o > 0 {
                // hands on the edge, knee up, over and down the other side
                let lift = smooth(o / 0.42), over = smooth((o - 0.5) / 0.42), rim = D - Drop.rim * 0.5; c = P(to.u, mix(mix(level, E + 0.42 * s, lift), stand, over) + sin(over * .pi) * 0.05, mix(mix(inner, rim - 0.06, lift), D + 0.45, over)); lean = 0.75 * sin(min(1, o * 1.25) * .pi) + 0.05; eyes = -0.35 * (1 - over)
                let R = V3.up.cross(F).unit
                for sd in [-1.0, 1.0] { let i = sd < 0 ? 0 : 1, on = smooth((o - (sd > 0 ? 0.12 : 0.34)) / 0.24), off = smooth((o - (sd > 0 ? 0.68 : 0.52)) / 0.26), below = c + V3(0, -0.72 * s, 0) + R * (sd * 0.13 * s), top = P(to.u, E + 0.085 * s, rim) + R * (sd * 0.13 * s), out = P(to.u, 0.085 * s, D + 0.47) + R * (sd * 0.11 * s)
                    feet[i] = mix(mix(below, top, on), out, off); feet[i].y += sin(on * .pi) * 0.1 + sin(off * .pi) * 0.12
                    let grip = P(to.u, E + 0.03, rim) + R * (sd * 0.3 * s), side = c + R * (sd * 0.25 * s) - V3(0, 0.04 * s, 0) + F * 0.05; hands[i] = mix(mix(hands[i], grip, smooth(o / 0.1)), side, smooth((o - 0.55) / 0.3)) }
            }
        }
        at = c; pel.on = false; aims = [nil, nil, nil, nil]; root = V3(c.x, 0, c.z); yaw = face + spun
        let R = V3.up.cross(F).unit, hip = lean * 0.8; body.torso(local(c), up: turn(V3.up * cos(hip) + F * sin(hip)), front: turn(F * cos(hip) - V3.up * sin(hip)), chestUp: turn(V3.up * cos(lean) + F * sin(lean)), chestFront: turn(F * cos(lean) - V3.up * sin(lean)))
        for sd in [-1.0, 1.0] { let i = sd < 0 ? 0 : 1; body.stand(sd, on: local(feet[i]), pole: turn((F + R * (sd * 0.4) + V3(0, 0.35, 0)).unit), toe: turn((F + V3(0, -0.25, 0)).unit), up: .up)
            body.reach(sd, to: local(hands[i]), pole: turn((V3(0, -1, 0) + R * (sd * 0.8)).unit), fingers: turn((F + R * (sd * 0.4) + V3(0, 0.2, 0)).unit), palm: turn((R * -sd + V3(0, -0.4, 0)).unit)) }
        body.look(turn(F + V3(0, eyes, 0)))
        // the body leaves the wall in the shape it was holding it in
        if let l = letGo, t < 0.32 { let hips = body.pose.pelvis; var p = body.pose; p.ease(from: l, smoother(t / 0.32)); p.pelvis = hips; for b in 0..<20 { let q = p.q[b]; body.local[b] = Quat(-q.x, -q.y, q.z, q.w) } }
        // head and arms turn over in their own time, however suddenly there's somewhere else for them to be
        if wrists.isEmpty { wrists = letGo.map { l in (0..<20).map { let q = l.q[$0]; return Quat(-q.x, -q.y, q.z, q.w) } } ?? body.local }
        for b in 4..<14 { let q = body.local[b], w = wrists[b], a = 2 * acos(min(1, abs(w.x * q.x + w.y * q.y + w.z * q.z + w.w * q.w))), most = (b < 6 ? 7.0 : 13) * max(0.001, body.dt); wrists[b] = a > most ? w.eased(to: q, most / a) : q; body.local[b] = wrists[b] }; body.fk()
    }
    /// How far the middles of the head, chest, elbows, forearms, knees and shins are from the wall, for checking nobody goes through it.
    var clearances: [Double] { let w = body.wp.map(world); return [mix(w[5], w[4], -1), w[3], w[8], w[12], mix(w[8], w[9], 0.5), mix(w[12], w[13], 0.5), w[15], w[18], mix(w[15], w[16], 0.5), mix(w[18], w[19], 0.5)].map { p in var q = along(p); return gap(p, &q).d } }
    /// How far the worst gripping hand or standing foot is from where it should be.
    var miss: Double { var m = 0.0; for (i, a) in aims.enumerated() { if let a { m = max(m, (body.wp[[9, 13, 16, 19][i]] - a).length) } }; return m }
}
