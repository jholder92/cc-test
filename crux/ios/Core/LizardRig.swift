import Foundation

/// The T. rex in numbers: where each bone starts in the pose it is modelled in. blender/rex.py holds the same list, in the same order.
enum Beast {
    static let head = 1.2, pivot = V3(0, 2.72, 1.86)
    /// The head is modelled life size and then made a size bigger, from the back of the skull forwards.
    static func big(_ x: Double, _ y: Double, _ z: Double) -> V3 { pivot + (V3(x, y, z) - pivot) * head }
    static let rest: [V3] = {
        var l = [V3(0, 1.8, 0), V3(0, 1.92, 0.72), V3(0, 2.12, 1.25), V3(0, 2.46, 1.58), big(0, 2.76, 1.86), big(0, 2.6, 1.98), big(0, 2.5, 2.16), V3(0, 1.8, -0.55), V3(0, 1.82, -1.05), V3(0, 1.86, -1.55), V3(0, 1.91, -2.05), V3(0, 1.96, -2.5), V3(0, 2, -2.95)]
        for s in [-1.0, 1] { l += [V3(s * 0.36, 1.7, 0.02), V3(s * 0.42, 1.1, 0.42), V3(s * 0.42, 0.52, -0.12), V3(s * 0.42, 0.13, 0.16), V3(s * 0.33, 1.78, 1.12), V3(s * 0.43, 1.55, 1.12), big(s * 0.235, 2.955, 2.2)] }; return l
    }()
    static let hips = 0, chest = 1, neck = 2, nape = 3, skull = 4, jaw = 5, tongue = 6, tail = 7
    /// The first bone of a side: thigh, shin, shank, foot, arm, hand, eyelid.
    static func side(_ i: Int) -> Int { 13 + i * 7 }
    /// The body as a line on the floor, from the tip of the tail to the nose: the length of each stretch, and which point is the hips.
    static let links = [0.5, 0.45, 0.45, 0.5, 0.5, 0.5, 0.55, 1.25, 0.61, 1.35], hip = 7, nose = 3.2, reach = 3.45
    /// How wide it is lying down, at each point from the tip of the tail.
    static let girth = [0.1, 0.15, 0.2, 0.28, 0.35, 0.42, 0.6, 0.75, 0.55, 0.42, 0.3]
    /// Good places for a dart, on the side facing the gun: the bone, and where on it.
    static let flank: [(Int, V3)] = [(0, V3(0.47, 1.98, 0.02)), (1, V3(0.44, 1.98, 0.62)), (7, V3(0.35, 1.92, -0.72)), (0, V3(0.36, 2.2, -0.12)), (1, V3(0.4, 1.74, 0.78))]
    /// The neck as it's modelled: which way it leaves the chest, and which way it meets the skull.
    static let long = (rest[skull] - rest[chest]).length, out = V3(0, 0.42, 0.9).unit * long, into = V3(0, 0.5, 0.87).unit * long, rings = 16
}
public extension Quat {
    /// Turned to face, then tipped, then rolled.
    init(tip x: Double, yaw y: Double, roll z: Double) { self = Quat(axis: V3(0, 1, 0), angle: y) * Quat(axis: V3(1, 0, 0), angle: x) * Quat(axis: V3(0, 0, 1), angle: z) }
    /// The shortest turn from one direction to another.
    init(from a: V3, to b: V3) { let r = a.dot(b) + 1; if r < 1e-6 { self = abs(a.x) > abs(a.z) ? Quat(-a.y, a.x, 0, 0).unit : Quat(0, -a.z, a.y, 0).unit } else { let c = a.cross(b); self = Quat(c.x, c.y, c.z, r).unit } }
}
/// A slow wander between -1 and 1.
func wander(_ t: Double, _ seed: Int) -> Double {
    func h(_ i: Int) -> Double { var v = UInt32(truncatingIfNeeded: i) &* 374761393 &+ UInt32(truncatingIfNeeded: seed) &* 668265263; v = (v ^ (v >> 13)) &* 1274126177; return Double(v ^ (v >> 16)) / 4294967296 }
    let i = t.rounded(.down), f = t - i, a = h(Int(i)), b = h(Int(i) + 1); return mix(a, b, f * f * (3 - 2 * f)) * 2 - 1
}

/// How it moves. The gym says where it is, what it's doing and what it's looking at; this works out every bone from that.
public final class LizardRig {
    /// A value that eases to where it's wanted without a jolt at either end.
    private struct Ease { var v = 0.0, d = 0.0, on = false; mutating func to(_ t: Double, _ freq: Double, _ dt: Double) -> Double { if !on { v = t; on = true; return t }; var left = min(dt, 0.1); while left > 1e-5 { let h = min(left, 1.0 / 90); d += ((t - v) * freq * freq - d * 2 * freq) * h; v += d * h; left -= 1.0 / 90 }; return v } }
    private struct Foot { var x = 0.0, y = 0.0, z = 0.0, fx = 0.0, fz = 0.0, up = false, k = 0.0, yaw = 0.0, u = 0.0, beats = 0.0 }
    private enum K: Int { case hipY, pitch, roll, look, tilt, nod, Hy, Hz, jaw, lick, lid, bend, side, lean }
    /// Where every bone is and which way it's turned, in the gym's own floor plan, and how much each has swelled.
    public private(set) var pos = Beast.rest, rot = [Quat](repeating: Quat(), count: Beast.rest.count), fat = [Double](repeating: 1, count: Beast.rest.count)
    private var e = [Ease](repeating: Ease(), count: 14), swing = [Double](repeating: 0, count: 6), feet = [Foot(), Foot()], placed = false, was = (x: 0.0, z: 0.0, gait: 0.0), v = (x: 0.0, z: 0.0), rate = 0.0, still = 0.0, t = 0.0, blink = 2.0, lump = -9.0, floorY = 0.0
    /// how thick the tail is at each joint, for when it's lying on the floor
    private static let thick = [0.4, 0.33, 0.25, 0.18, 0.12, 0.08, 0.04]
    public init() {}
    private func q(_ k: K, _ to: Double, _ f: Double, _ dt: Double) -> Double { e[k.rawValue].to(to, f, dt) }
    private func rel(_ a: Int, _ b: Int) -> V3 { Beast.rest[a] - Beast.rest[b] }
    private func hang(_ a: Int, _ b: Int) { pos[a] = pos[b] + rot[b] * (rel(a, b) * fat[b]) }
    private static func rx(_ a: Double) -> Quat { Quat(axis: V3(1, 0, 0), angle: a) }
    private static func ry(_ a: Double) -> Quat { Quat(axis: V3(0, 1, 0), angle: a) }
    private static func rz(_ a: Double) -> Quat { Quat(axis: V3(0, 0, 1), angle: a) }

    /// `ground`: how high the floor, pavement or road is somewhere. `foothold`: whether a foot could go there.
    public func update(_ dt: Double, _ r: Lizard, ground: @escaping (Double, Double) -> Double, foothold: (Double, Double) -> Bool) {
        t += dt; let T = r.actT, s = sin(r.yaw), c = cos(r.yaw), act = r.act, near = act == .bite || act == .snap, down = r.down, B = r.body, hip = Beast.hip, R = LizardRig.self
        let F: Double = { switch act { case .bite: 15; case .snap: 17; case .roar: 9; case .sting: 14; case .burp: 11; case .gulp: 8; case .sniff: 4.5; case .fall: 9; case .sleep: 5; default: 5.5 } }()
        // the floor under it, or the ramp and the bed of the lorry
        let aboard = down == 1 && r.rope != .none || r.stage == .away
        func g(_ x: Double, _ z: Double) -> Double { if !aboard { return ground(x, z) }; var b = B[0], d = 1e9; for p in B { let e = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z); if e < d { d = e; b = p } }; return ground(x, z) + b.y }
        let run = smooth((r.speed - 3) / 2.4), on = smooth(r.speed / 0.7), gait = r.gait * .pi
        if dt > 1e-5 { let k = min(1, dt * 9); v.x += ((r.x - was.x) / dt - v.x) * k; v.z += ((r.z - was.z) / dt - v.z) * k; rate += ((r.gait - was.gait) / dt - rate) * k }; was = (r.x, r.z, r.gait)
        floorY = placed && down <= 0.98 ? damp(floorY, g(r.x, r.z), 7, dt) : g(r.x, r.z)

        // ---------- what the body, the neck and the face are doing
        var hipY: Double = 1.8 - 0.05 * on - 0.1 * run - 0.045 * cos(gait * 2) * on * (1 + run), pitch: Double = 0.03 + 0.09 * run + 0.02 * sin(gait * 2 + 0.7) * on, roll: Double = 0.055 * sin(gait) * on
        var Hy: Double = hipY + 0.95 + 0.035 * cos(gait * 2 + 0.9) * on - 0.22 * run, Hz: Double = 1.82 + 0.06 * sin(gait * 2 + 0.6) * on + 0.06 * run, look = 0.0, nod = 0.05, tilt = 0.0, jaw: Double = 0.06 + 0.35 * run, lick = 0.0, lid = 0.0, bend = 0.5
        if r.aim == nil && !near && down == 0 { let q = t * 0.42; look = wander(q, 5) * (on > 0 ? 0.22 : 0.62); nod += wander(q * 0.8, 9) * 0.12; tilt = wander(q * 1.1, 3) * 0.1 }
        if let a = r.aim, !near { let dx = a.x - r.x, dz = a.z - r.z; look = clamp(turnBetween(r.yaw, atan2(dx, dz)), -1, 1); nod = clamp(atan2(2.6 - a.y, max(1, hypot(dx, dz) - 1.8)), -0.4, 0.75) }
        // no poking its nose through a wall: it draws its head back and up instead
        if !near && down == 0 && r.duck < 0.5 { let z = r.ahead - 1.4; if Hz > z { Hy += min(0.12, (Hz - z) * 0.2); Hz = max(1, z); if z < 1.15 { look = look * 0.3 + r.veer * min(1, (1.15 - z) * 1.6) } } }
        if r.duck > 0.01 { let d = r.duck; hipY = mix(hipY, 1.44, d); Hy = mix(Hy, 1.5, d); Hz = mix(Hz, 2.08, d); pitch = mix(pitch, 0.36, d); nod = mix(nod, 0.05, d); look *= 1 - d * 0.8 }
        if act == .roar {
            let a = smooth(T / 0.4), b = smooth((T - 0.4) / 0.16), z = smooth((T - 1.95) / 0.45), k = b * (1 - z), w = a * (1 - b)
            Hy += 0.08 * w - 0.1 * k; Hz += -0.3 * w + 0.16 * k; nod += -0.3 * w - 0.16 * k; pitch += -0.13 * w + 0.05 * k; hipY -= 0.1 * a * (1 - z)
            jaw = 0.05 + 1.2 * k; look = look * 0.5 + 0.17 * sin(T * 14) * k; tilt = 0.13 * sin(T * 10.5) * k; lick = 0.55 * k; lid = 0.3 * k
        } else if near, let h0 = r.hit {
            let hold = act == .bite, back = hold ? 0.42 : 0.33, at = hold ? 0.62 : 0.52, end = hold ? 1.2 : 0.8, a = smooth(T / back), b = smooth((T - back) / (at - back)), z = smooth((T - end) / 0.4), dx = h0.x - r.x, dz = h0.z - r.z, D = hypot(dx, dz), h = h0.y - floorY
            let dive = clamp((2.35 - h) * 0.5, -0.35, 0.95), my: Double = h + sin(dive) * 1.12 + 0.16, mz: Double = D - cos(dive) * 1.12, k = b * (1 - z)
            look = clamp(turnBetween(r.yaw, atan2(dx, dz)), -1, 1); let Y0 = mix(Hy, my, 0.45), Z0 = 1.42
            Hy = mix(mix(Hy, Y0, a), my, k); Hz = mix(mix(Hz, Z0, a), mz + 0.1, k); nod = mix(mix(nod, dive * 0.35, a), dive, k); jaw = T < at - 0.03 ? mix(0.06, 1.15, a) : hold ? 0.16 : 0.3
            if hold && T > at && T < end { tilt = 0.36 * sin((T - at) * 21); look += 0.13 * sin((T - at) * 21 + 1); Hz -= 0.12 * abs(sin((T - at) * 10.5)) }; if T > end { jaw = 0.12 + 0.22 * abs(sin((T - end) * 11)) }; lid = 0.35 * k; hipY -= 0.06 * a
        } else if act == .gulp {
            // up it goes; two tosses of the head, and down
            let a = smooth(T / 0.5), z = smooth((T - 2.35) / 0.55), k = a * (1 - z), toss: Double = T > 0.75 && T < 2.05 ? max(0, sin((T - 0.75) * 7.2)) : 0
            Hy += 0.02 * k; Hz -= 0.26 * k; nod = -0.62 * k - 0.32 * toss; pitch -= 0.12 * k; look *= 1 - k; jaw = T < 2.1 ? 0.34 + 0.5 * toss : 0.04 + 0.16 * abs(sin((T - 2.1) * 9)); lid = T > 2 ? 0.75 * (1 - smooth((T - 2.7) / 0.3)) : 0.2; lick = T > 2.45 ? sin((T - 2.45) / 0.65 * .pi) : 0
        } else if act == .burp { let k = sin(clamp((T - 0.36) / 0.42, 0, 1) * .pi); jaw = 0.05 + 0.6 * k; Hy += 0.02 * k - 0.08 * smooth(T / 0.3) * (1 - smooth((T - 0.36) / 0.1)); nod = -0.2 * k + 0.1; lid = 0.6 * (1 - smooth((T - 0.9) / 0.2)) }
        else if act == .sniff { let k = smooth(T / 0.45) * (1 - smooth((T - 1.4) / 0.4)); Hy = mix(Hy, 1.38, k); Hz = mix(Hz, 1.98, k); nod = mix(nod, 0.62, k); look = mix(look, 0.6 * sin(T * 3.4), k); jaw = 0.05 + 0.03 * sin(T * 26) * k; pitch += 0.1 * k; hipY -= 0.1 * k }
        else if act == .sting { let k = sin(clamp(T / 0.5, 0, 1) * .pi), d: Double = r.darts.count % 2 == 1 ? 1 : -1; Hy += 0.05 * k; Hz -= 0.22 * k; nod = -0.45 * k; roll += 0.14 * k * d; jaw = 0.75 * k; look = 0.5 * k * d }
        // for anything low down it tips forward at the hips, like a see-saw, instead of folding its neck in half
        if near, let h = r.hit { let k = smooth(T / 0.45) * (1 - smooth((T - (act == .bite ? 1.2 : 0.8)) / 0.4)), low = clamp((2 - (h.y - floorY)) * 0.42, 0, 0.42) * k; pitch += low; hipY -= low * 0.3 } else if act == .sniff { let k = smooth(T / 0.45) * (1 - smooth((T - 1.4) / 0.4)); pitch += 0.36 * k; hipY -= 0.06 * k }
        if r.dozy > 0 && down == 0 { let d = r.dozy, w = sin(t * 2.1), w2 = sin(t * 1.3 + 1); hipY -= 0.12 * d + 0.05 * d * w2; roll += 0.13 * d * w; pitch += 0.07 * d * w2; Hy -= 0.45 * d + 0.12 * d * w; Hz += 0.05 * d; look += 0.34 * d * w2; tilt += 0.3 * d * w; nod += 0.22 * d; jaw = max(jaw, 0.25 * d); lick = max(lick, 0.7 * d); lid = max(lid, 0.35 + 0.45 * d) }
        if down > 0 {
            let late = act == .fall ? smooth((T - 0.45) / 0.85) : 1, hd = B[hip + 2], ns = B[hip + 3], br = sin(t * 1.5), bounce: Double = act == .fall && T > 1.3 ? 0.16 * exp(-(T - 1.3) * 7) * abs(sin((T - 1.3) * 13)) : 0
            hipY = mix(hipY, 0.63 + 0.018 * br, down); pitch = mix(pitch, 0.3, down); roll = mix(roll, 0.07, down); let yw = turnBetween(r.yaw, atan2(ns.x - hd.x, ns.z - hd.z)), lx = (hd.x - r.x) * c - (hd.z - r.z) * s, lz = (hd.x - r.x) * s + (hd.z - r.z) * c
            Hy = mix(Hy, 0.5 + bounce + (hd.y - B[hip].y) + 0.012 * br, late); Hz = mix(Hz, min(lz + 0.26, 2.2), late); look = mix(look, yw, late); bend = mix(bend, 0, late); _ = q(.side, lx * late, 9, dt); nod = mix(nod, -0.03 + atan2(hd.y - ns.y, 1.35), late); tilt = mix(tilt, 0.09, late); jaw = mix(jaw, 0.26 + 0.05 * br, late); lick = mix(lick, 1, late); lid = mix(lid, 1, smooth(down * 1.6))
        }
        blink -= dt; if blink < 0 { blink = 3.4 + wander(t, 2) }; if blink < 0.16 { lid = max(lid, 1) }
        let sideways = down > 0 ? e[K.side.rawValue].v : q(.side, 0, 6, dt), sharp = near || act == .roar
        hipY = q(.hipY, hipY, down > 0 && act == .fall ? 16 : 8, dt); pitch = q(.pitch, pitch, 8, dt); roll = q(.roll, roll, 7, dt); look = q(.look, look, sharp ? 16 : 4.6, dt); tilt = q(.tilt, tilt, sharp ? 24 : 5, dt); nod = q(.nod, nod, F, dt); Hy = q(.Hy, Hy, F, dt); Hz = q(.Hz, Hz, F, dt); jaw = q(.jaw, jaw, near ? 30 : 13, dt); lick = q(.lick, lick, 7, dt); lid = q(.lid, lid, 22, dt); bend = q(.bend, bend, 6, dt)

        // ---------- hips and chest. If the mouth has to reach further than the neck does, the whole body leans in after it
        func world(_ x: Double, _ y: Double, _ z: Double) -> V3 { V3(r.x + x * c + z * s, floorY + y, r.z - x * s + z * c) }
        let hx: Double = sin(look * 0.62) * Hz * 0.52 + sideways, reachY: Double = hipY + 0.32 - sin(pitch) * 1.25, a0 = Hy - reachY, a1 = Hz - 1.25, a2 = hx * 0.6, far = (a0 * a0 + a1 * a1 + a2 * a2).squareRoot() - 0.87, lean = q(.lean, near ? clamp(far, 0, 0.55) : 0, 13, dt)
        pos[0] = world(sideways * 0.08, hipY, lean + 0.02 * sin(t * 1.7)); rot[0] = Quat(tip: pitch, yaw: r.yaw + look * 0.05, roll: roll); fat[0] = 1 + 0.016 * sin(t * (down > 0 ? 1.5 : 2.6)); fat[1] = fat[0]
        hang(1, 0); rot[1] = Quat(tip: pitch * 1.25 + 0.02, yaw: r.yaw + look * 0.2 + sideways * 0.18, roll: roll * 0.6)
        // ---------- the neck, as two links with the bend at the top
        hang(2, 1); do {
            var h = world(hx, Hy, Hz); let A = pos[2], l1 = 0.4738, l2 = 0.42, d = (h - A).length, m = clamp(d, 0.3, (l1 + l2) * 0.995), u = (h - A) / max(d, 1e-9); h = A + u * m
            let x = (l1 * l1 - l2 * l2 + m * m) / (2 * m), y = max(0, l1 * l1 - x * x).squareRoot(); var n = V3(0, 1, 0).without(u); n = n.length < 1e-6 ? V3(-s, 0, -c) : n.unit; pos[3] = A + u * x + n * (y * (bend > 0.02 ? 1 : 0.4)); pos[4] = h }
        for i in [2, 3] { let u = rel(i + 1, i).unit, w = (pos[i + 1] - pos[i]).unit, base = Quat(tip: 0, yaw: r.yaw + look * (i == 2 ? 0.42 : 0.72) + sideways * 0.2, roll: roll * 0.3 + tilt * (i == 2 ? 0.15 : 0.45)); rot[i] = Quat(from: base * u, to: w) * base }
        rot[4] = Quat(tip: nod, yaw: r.yaw + look, roll: tilt); hang(5, 4); rot[5] = rot[4] * R.rx(-0.43 * (1 - jaw)); hang(6, 5); pos[6] += rot[5] * V3(0.05 * lick, 0.02 * lick, 0.13 * lick); rot[6] = rot[5] * R.ry(0.42 * lick * (down > 0 ? 1 : 0.4)) * R.rx(0.3 * lick * (1 - jaw * 0.6))
        for (k, d) in [(0, 1.0), (1, -1.0)] { let i = Beast.side(k) + 6; hang(i, 4); rot[i] = rot[4] * R.rz(d * 1.25 * clamp(lid, 0, 1)) }
        // somebody on the way down
        lump = act == .gulp && T > 1.9 ? 1.1 - (T - 1.95) * 1.45 : -9

        // ---------- the tail follows the line of the body, swinging a little against the stride
        do { let j = Beast.tail; hang(j, 0); var prev = pos[j]; for k in 0..<6 {
            let i = j + k, a = B[hip - 1 - k], b = B[hip - 2 - k], L = Beast.links[hip - 2 - k], kk = Double(k), ease: Double = placed && down < 0.5 ? 1 - exp(-11 * dt) : 1
            swing[k] = turnBetween(0, swing[k] + turnBetween(r.yaw + swing[k], atan2(b.x - a.x, b.z - a.z)) * ease); let yaw: Double = r.yaw + swing[k] + (0.05 + 0.02 * kk) * sin(gait - kk * 0.55) * on + (down > 0 ? 0 : (0.02 + 0.022 * kk) * sin(t * 1.25 - kk * 0.6))
            let height = k < 5 ? Beast.rest[j + k + 1].y : 2.03, nextUp: Double = height - 1.8 + 0.03 * sin(gait * 2 - (kk + 1) * 0.7) * on - pitch * 0.5 * (0.55 + (kk + 1) * 0.48), flat: Double = R.thick[k + 1] + (b.y - B[hip].y) + (g(b.x, b.z) - g(B[hip].x, B[hip].z))
            let lie = mix(hipY + nextUp, flat, down) + floorY, dy = clamp(lie - prev.y, -L * 0.7, L * 0.7), f = (L * L - dy * dy).squareRoot(), n = V3(prev.x + sin(yaw) * f, prev.y + dy, prev.z + cos(yaw) * f), rest = (k < 5 ? rel(j + k + 1, i) : V3(0, 0.03, -0.5)).unit
            let base = Quat(tip: 0, yaw: yaw + .pi, roll: roll * (0.7 - kk * 0.12)); rot[i] = Quat(from: base * rest, to: (n - prev).unit) * base; if k < 5 { pos[j + k + 1] = n; prev = n }
        } }

        // ---------- legs: each foot stays put until it's time to step
        let moving = rate > 0.12; still = moving ? 0 : still + dt
        for i in [0, 1] {
            var f = feet[i]; let sd: Double = i == 1 ? 1 : -1, u: Double = { let q = (r.gait + (i == 1 ? 1 : 0)).truncatingRemainder(dividingBy: 2); return q < 0 ? q + 2 : q }(), D = mix(1.18, 0.92, run), wide = mix(0.42, 0.34, run)
            func want(_ ahead: Double) -> (x: Double, z: Double) { for w in [wide, wide * 0.6, wide * 0.25] { let x = r.x + c * sd * w + s * (0.16 + ahead), z = r.z - s * sd * w + c * (0.16 + ahead); if w < wide * 0.3 || foothold(x, z) { return (x, z) } }; return (r.x, r.z) }
            if !placed { let p = want(0); f.x = p.x; f.fx = p.x; f.z = p.z; f.fz = p.z; f.y = g(p.x, p.z); f.yaw = r.yaw; f.up = false }
            // how far it goes for each beat, and so how far ahead a foot has to come down to end up as far behind
            let sp = v.x * s + v.z * c, reach: Double = clamp(sp / max(0.2, rate), -0.6, 1.8) * D * 0.5 * smooth(abs(sp) / 1.6), home = want(0), ahead = (f.x - home.x) * s + (f.z - home.z) * c, off = hypot(home.x - f.x, home.z - f.z), turned = abs(turnBetween(f.yaw, r.yaw))
            if down < 0.05 {
                if off > 2.4 { f.x = home.x; f.z = home.z; f.up = false; f.yaw = r.yaw } // it has been moved, not walked
                if !f.up {
                    let due = moving && u >= D && u < D + (2 - D) * 0.6, settle = still > 0.2 && (off > 0.2 || turned > 0.35) && !feet[1 - i].up, left = ahead < -1.05 || ahead > 1.05 || turned > 0.9
                    if due || settle || left { f.up = true; f.k = 0; f.fx = f.x; f.fz = f.z; f.beats = due ? 2 - u : 0 }
                }
                if f.up {
                    // in time with the stride when it's walking; a step out of turn, or one it stops in the middle of, takes as long as it takes
                    let slow = mix(0.5, 0.3, run), pace = max(1 / slow, f.beats > 0 ? rate / f.beats : 0), left = max(0, 1 - f.k) / pace; f.k = min(1, f.k + dt * pace)
                    let land = want(clamp(sp * max(0, left - dt) + reach, -0.9, 2.2)), w = smooth(f.k); f.x = f.fx + (land.x - f.fx) * w; f.z = f.fz + (land.z - f.fz) * w; f.y = g(f.x, f.z) + pow(max(0, sin(f.k * .pi)), 0.9) * mix(0.3, 0.5, run) * (1 - r.dozy * 0.5); f.yaw += turnBetween(f.yaw, r.yaw) * min(1, dt * 10); if f.k >= 1 { f.up = false; f.y = g(f.x, f.z) }
                } else { f.y = damp(f.y, g(f.x, f.z), 14, dt) }
            } else { let x = r.x + c * sd * 0.6 + s * 0.2, z = r.z - s * sd * 0.6 + c * 0.2, k = r.rope == .none && down < 1 ? smooth(down * 1.3) : 1; f.x = mix(f.x, x, k); f.z = mix(f.z, z, k); f.y = mix(f.y, g(r.x, r.z), k); f.yaw = r.yaw; f.up = false }
            f.u = u; feet[i] = f
            let T0 = Beast.side(i), behind = (r.x - f.x) * s + (r.z - f.z) * c, w = f.up ? min(1, f.k) : 0, peel: Double = down > 0.05 ? 0 : f.up ? mix(0.75, -0.18, smooth(w * 1.15)) : clamp((behind - 0.28) * 1.05, 0, 0.85)
            var foot = V3(f.x, f.y + 0.13 + (f.up ? 0 : sin(peel) * 0.12), f.z); rot[T0 + 3] = Quat(tip: peel, yaw: f.yaw, roll: 0); hang(T0, 0)
            let back = mix(peel * 0.62 + run * 0.12, -0.74, smooth(down * 1.4)); var an = foot + Quat(tip: back, yaw: f.yaw, roll: 0) * rel(T0 + 2, T0 + 3); let hp = pos[T0], L1 = 0.7246, L2 = 0.7925, d = (an - hp).length, m = clamp(d, 0.25, (L1 + L2) * 0.998), a = (an - hp) / max(d, 1e-9)
            if d > m { an = hp + a * m; foot += a * (m - d) } // the foot comes with the leg: it never stretches
            pos[T0 + 3] = foot; pos[T0 + 2] = an; let x = (L1 * L1 - L2 * L2 + m * m) / (2 * m), y = max(0, L1 * L1 - x * x).squareRoot(), o = sd * (0.12 + 0.55 * down), pole = V3(s + c * o, 0.35 * down, c - s * o).without(a).unit; pos[T0 + 1] = hp + a * x + pole * y
            for j in T0...T0 + 2 { let e = (pos[j + 1] - pos[j]).unit, base = Quat(tip: 0, yaw: r.yaw + turnBetween(r.yaw, f.yaw) * Double(j - T0) * 0.5, roll: 0); rot[j] = Quat(from: base * rel(j + 1, j).unit, to: e) * base }
            // ---------- those little arms
            let A2 = T0 + 4, ii = Double(i), roar: Double = 0.35 * sin(T * 17 + ii) * smooth((T - 0.4) / 0.2) * (1 - smooth((T - 1.9) / 0.3)), idle: Double = 0.16 * sin(gait * 2 + ii * 2.4) * on + 0.07 * sin(t * 1.9 + ii), fl = act == .roar ? roar : idle
            hang(A2, 1); rot[A2] = rot[1] * R.rx(fl - run * 0.3 - down * 0.5) * R.rz(sd * (0.1 + 0.25 * down)); hang(A2 + 1, A2); rot[A2 + 1] = rot[A2] * R.rx(fl * 1.4 + 0.1)
        }
        placed = true
    }
    /// A point fixed to a bone, given where it is in the model.
    public func point(_ b: Int, _ p: V3) -> V3 { pos[b] + rot[b] * ((p - Beast.rest[b]) * fat[b]) }
    /// Where somebody half eaten is: head first, further down as it swallows, and which ways their feet and their front point.
    public func morsel(_ r: Lizard) -> (at: V3, out: V3, up: V3, into: Double) { let into: Double = r.act == .gulp ? smooth((r.actT - 0.55) / 1.55) * 1.15 : 0; return (point(4, V3(0, 2.5, 2.95 - into)), rot[4] * V3(0, 0.05, 1).unit, rot[4] * V3(0, 1, 0), into) }

    private static func hose(_ a: V3, _ da: V3, _ b: V3, _ db: V3, _ s: Double) -> (V3, V3) {
        let s2 = s * s, s3 = s2 * s; var p = a * (2 * s3 - 3 * s2 + 1); p += da * (s3 - 2 * s2 + s); p += b * (3 * s2 - 2 * s3); p += db * (s3 - s2)
        var d = a * (6 * s2 - 6 * s); d += da * (3 * s2 - 4 * s + 1); d += b * (6 * s - 6 * s2); d += db * (3 * s2 - 2 * s); return (p, d.unit)
    }
    /// Where each of the skin's bones starts: the skeleton's own, then the rings that make the neck one smooth bend.
    public static let spots: [V3] = Beast.rest + (0...Beast.rings).map { hose(Beast.rest[1], Beast.out, Beast.rest[4], Beast.into, Double($0) / Double(Beast.rings)).0 }
    /// The same bones as they are now, in the phone's own space: where, which way, and how much bigger.
    public var bones: [(at: V3, turn: Quat, size: Double)] {
        func flip(_ p: V3, _ q: Quat, _ k: Double) -> (at: V3, turn: Quat, size: Double) { (V3(p.x, p.y, -p.z), Quat(-q.x, -q.y, q.z, q.w), k) }
        var l = pos.indices.map { flip(pos[$0], rot[$0], fat[$0]) }; let stretch = (pos[1] - pos[4]).length / Beast.long, o = rot[1] * Beast.out * stretch, n = rot[4] * Beast.into * stretch, a = rot[1] * V3(1, 0, 0), b = rot[4] * V3(1, 0, 0)
        for k in 0...Beast.rings { let s = Double(k) / Double(Beast.rings), d0 = LizardRig.hose(Beast.rest[1], Beast.out, Beast.rest[4], Beast.into, s).1, (p, d) = LizardRig.hose(pos[1], o, pos[4], n, s), x = mix(a, b, s).without(d).unit, y = d.cross(x), was = Quat(basis: V3(1, 0, 0), V3(0, d0.z, -d0.y), d0), z = (s - lump) / 0.14, f: Double = mix(fat[1], 1, s) + 0.2 * exp(-z * z)
            l.append(flip(p, Quat(basis: x, y, d) * was.back, f)) }
        return l
    }
}
