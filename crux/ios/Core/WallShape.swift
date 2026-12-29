import Foundation

/// The surface of a climbing wall: a side profile pulled across its width, with folds and facets.
/// `u` runs to the climber's right, `s` runs up the wall. In the wall's own space x = u, y is up and z comes out towards the climber.
public struct WallShape {
    public let profile: [WallDef.Seg], fold: Double, width: Double, relief: WallDef.Relief?
    public var volumes: [Volume]
    public let length: Double, height: Double, lowest: Double, furthest: Double
    let columns: Int

    public init(_ def: WallDef, width: Double, volumes: [Volume] = []) {
        self.volumes = volumes
        profile = def.profile; fold = def.fold ?? 0; self.width = width; relief = def.relief; length = def.profile.reduce(0) { $0 + $1.len }
        columns = relief.map { max(2, Int((width / $0.tile).rounded())) } ?? 0
        var y = 0.0, z = 0.0, a = 0.0, b = 0.0, top = 0.0
        for p in def.profile { let t = p.angle * .pi / 180; y += cos(t) * p.len; z += sin(t) * p.len; a = min(a, z); b = max(b, z); top = max(top, y) }
        lowest = a; furthest = b; height = top
    }

    func along(_ s0: Double) -> (y: Double, z: Double, ty: Double, tz: Double) {
        var y = 0.0, z = 0.0, s = s0
        for (i, p) in profile.enumerated() {
            let a = p.angle * .pi / 180, ty = cos(a), tz = sin(a)
            if s <= p.len || i == profile.count - 1 { return (y + ty * s, z + tz * s, ty, tz) }
            y += ty * p.len; z += tz * p.len; s -= p.len
        }
        return (y, z, 1, 0)
    }
    /// How far the panel leans at a height, in degrees: more than 0 is overhanging.
    public func lean(_ s: Double) -> Double { let p = along(s); return atan2(p.tz, p.ty) * 180 / .pi }

    private func bulge(_ u: Double, _ s: Double) -> Double { var most = 0.0; for v in volumes { most = max(most, v.height(u, s)) }; return panel(u, s) + most }
    private func panel(_ u: Double, _ s: Double) -> Double {
        var out = fold == 0 ? 0 : fold * (1 - abs(2 * u / width - 1)); guard let r = relief else { return out }
        let w = width / Double(columns), i = max(0, min(columns - 1, Int((u / w).rounded(.down)))); var j = 0; while j < r.rows.count - 2 && s > r.rows[j + 1] { j += 1 }
        let x = clamp((u - Double(i) * w) / w, 0, 1), y = clamp((s - r.rows[j]) / (r.rows[j + 1] - r.rows[j]), 0, 1)
        func h(_ row: Int, _ c: Int) -> Double { c == 0 || c == columns ? 0 : r.h[row][(c - 1) % r.h[row].count] }
        let a = h(j, i), b = h(j, i + 1), c = h(j + 1, i + 1), d = h(j + 1, i)
        if (i + j) & 1 == 1 { out += x + y < 1 ? a + (b - a) * x + (d - a) * y : c + (d - c) * (1 - x) + (b - c) * (1 - y) }
        else { out += x > y ? a + (b - a) * x + (c - b) * y : a + (d - a) * y + (c - d) * x }
        return out
    }
    public func point(_ u: Double, _ s: Double) -> V3 { let p = along(s), f = bulge(u, s); return V3(u, p.y - p.tz * f, p.z + p.ty * f) }
    public func outward(_ u: Double, _ s: Double) -> V3 {
        let e = 0.02, n = (point(u + e, s) - point(u - e, s)).cross(point(u, s + e) - point(u, s - e)).unit, p = along(s)
        return n.y * -p.tz + n.z * p.ty < 0 ? -n : n
    }
    public func upward(_ u: Double, _ s: Double) -> V3 { (point(u, s + 0.02) - point(u, s - 0.02)).unit }
}

/// A shape standing in the gym: turns places on the wall into places in the room.
public struct WallFrame {
    public let def: WallDef, shape: WallShape, x: Double, z: Double, rot: Int, depth: Double, base: Double
    public var mat: Double { def.discipline == "autobelay" ? 0.03 : 0.34 }
    public init(_ def: WallDef, x: Int, z: Int, rot: Int, width: Int, volumes: [Volume] = [], lean: Double? = nil) {
        self.def = def; shape = WallShape(lean.map(def.leaning) ?? def, width: Double(width), volumes: volumes); self.x = Double(x); self.z = Double(z); self.rot = rot & 3
        base = max(0.6, ((-shape.lowest + 0.45) * 2).rounded(.up) / 2); depth = (base + max(0, def.tilts.map { WallShape(def.leaning($0[1]), width: 1).furthest } ?? shape.furthest) + def.fallZone).rounded(.up)
    }
    public func floor(_ fx: Double, _ fz: Double) -> (x: Double, z: Double) { Placement(x: x, z: z, rot: rot, w: shape.width, d: depth).world(fx, fz) }
    func turned(_ d: V3) -> V3 { let r = Placement.turn(rot, -d.x, d.z); return V3(r.x, d.y, r.z) }
    public func point(_ u: Double, _ s: Double) -> V3 { let p = shape.point(u, s), q = floor(shape.width - p.x, base + p.z); return V3(q.x, p.y, q.z) }
    public func outward(_ u: Double, _ s: Double) -> V3 { turned(shape.outward(u, s)) }
    /// Straight out from the panel, whatever is on it.
    func square(_ s: Double) -> V3 { let p = shape.along(s); return turned(V3(0, -p.tz, p.ty)) }
    public func upward(_ u: Double, _ s: Double) -> V3 { turned(shape.upward(u, s)) }
    /// How far the wall and what's bolted to it come out at head height and below, either side of a place.
    func front(_ u: Double) -> Double { var m = 0.0; for du in [-0.24, 0, 0.24] { let v = clamp(u + du, 0.02, shape.width - 0.02); var s = 0.2; while s < shape.length { let p = shape.point(v, s); if p.y > mat + 1.86 { break }; m = max(m, p.z); s += 0.12 } }; return m }
    /// Somewhere to stand in front of the wall, clear of it from head to toe. Nobody stands about in the pool: past the deck means out in front of it.
    public func stand(_ u: Double, _ out: Double = 0.62) -> V3 { if def.landing != nil && out > 1.3 { return place(u, 0, max(out, reach + 0.45)) }; let q = floor(shape.width - u, base + max(out, min(front(u) + 0.3, depth - base - 0.35))); return V3(q.x, mat, q.z) }
    /// Every metre of the glass round a cold room, on the floor plan. The gap is the doorway, at the start of the wall.
    var panes: [(p: (x: Double, z: Double), q: (x: Double, z: Double))] {
        let W = shape.width, D = Int(depth); var out: [(p: (x: Double, z: Double), q: (x: Double, z: Double))] = []; for i in 0..<D { for x in [0, W] { out.append((floor(x, Double(i)), floor(x, Double(i + 1)))) } }
        for i in 0..<Int(W) - 1 { out.append((floor(Double(i), depth), floor(Double(i + 1), depth))) }; return out
    }
    public var facing: Double { [.pi, .pi / 2, 0, -.pi / 2][rot] }
}

/// A rectangle on the floor, turned by quarter turns.
public struct Placement {
    public var x: Double, z: Double, rot: Int, w: Double, d: Double
    public init(x: Double, z: Double, rot: Int, w: Double, d: Double) { self.x = x; self.z = z; self.rot = rot & 3; self.w = w; self.d = d }
    public func world(_ fx: Double, _ fz: Double) -> (x: Double, z: Double) {
        switch rot { case 0: return (x + fx, z + fz); case 1: return (x + d - fz, z + fx); case 2: return (x + w - fx, z + d - fz); default: return (x + fz, z + w - fx) }
    }
    public static func turn(_ rot: Int, _ x: Double, _ z: Double) -> (x: Double, z: Double) { switch rot & 3 { case 0: return (x, z); case 1: return (-z, x); case 2: return (-x, -z); default: return (z, -x) } }
    public static func yaw(_ rot: Int) -> Double { [0, -.pi / 2, .pi, .pi / 2][rot & 3] }
    public var size: (w: Double, d: Double) { rot & 1 == 1 ? (d, w) : (w, d) }
}
