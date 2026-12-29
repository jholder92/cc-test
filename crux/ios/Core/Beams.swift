import Foundation

/// The part of the roof you look through. You never see it, but it keeps the sun out: daylight only comes in by the windows and by long rooflights, in bars that lie across the floor.
public enum Lid {
    /// How far in the roof you do see reaches, how high the rest sits above the walls, and how the rooflights are spaced.
    private static var plan: (inset: Double, rise: Double, every: Double, wide: Double) { switch Content.here { case "arch": return (4.2, 2.3, 5, 1.5); case "urban": return (1.1, 0.35, 6, 1.0); case "hackney": return (1.1, 0.35, 4.8, 1.3); case "community": return (1.1, 0.35, 4, 1.2); case "mega", "comp": return (1.1, 0.35, 6, 1.9); default: return (1.1, 0.35, 5.6, 1.5) } }
    /// Rooflights and the roof between them, as flat boxes in the game's own floor plan.
    public static var parts: (open: [LightField.Box], solid: [LightField.Box]) {
        let b = Annex.hall, p = plan, y: Double = Content.shared.arch.height + p.rise, x0 = b.x0 + p.inset, x1 = b.x1 - p.inset, z0 = b.z0 + p.inset, z1 = b.z1 - p.inset, wide = x1 - x0 >= z1 - z0, from = wide ? x0 : z0, to = wide ? x1 : z1, a = wide ? z0 : x0, c = wide ? z1 : x1
        func box(_ l0: Double, _ l1: Double, _ s0: Double, _ s1: Double) -> LightField.Box { wide ? LightField.Box(V3(l0, y, s0), V3(l1, y + 0.25, s1)) : LightField.Box(V3(s0, y, l0), V3(s1, y + 0.25, l1)) }
        let n = max(1, Int(((to - from) / p.every).rounded())), step: Double = (to - from) / Double(n), mid: Double = (a + c) / 2, end = 0.9; var open: [LightField.Box] = [], solid: [LightField.Box] = [], at = from
        for i in 0..<n { let m: Double = from + (Double(i) + 0.5) * step, l0 = m - p.wide / 2, l1 = m + p.wide / 2; solid.append(box(at, l0, a, c)); at = l1; solid.append(box(l0, l1, a, a + end)); solid.append(box(l0, l1, c - end, c)); solid.append(box(l0, l1, mid - 0.2, mid + 0.2)); open.append(box(l0, l1, a + end, mid - 0.2)); open.append(box(l0, l1, mid + 0.2, c - end)) }
        solid.append(box(at, to, a, c)); return (open, solid)
    }
    /// A sheet that does nothing but cast a shadow, where the graphics have z the other way.
    public static func sheet() -> (p: [F3], i: [UInt32]) {
        var p: [F3] = [], i: [UInt32] = []; for b in parts.solid { let k = UInt32(p.count), y = Float(b.lo.y); for (x, z) in [(b.lo.x, b.lo.z), (b.hi.x, b.lo.z), (b.hi.x, b.hi.z), (b.lo.x, b.hi.z)] { p.append(F3(Float(x), y, Float(-z))) }; i += [k, k + 1, k + 2, k, k + 2, k + 3] }; return (p, i)
    }
}

/// A shaft of sunlight you can see: a slanted box from an opening down to the floor. `o` is a corner; `a` and `b` go along two sides of the opening, `c` along the light.
public struct Beam {
    public var o: V3, a: V3, b: V3, c: V3, tint: F3
    /// Everywhere the sun gets in. `sun`: which way its light travels.
    public static func all(_ panes: [LightField.Box], sun: V3) -> [Beam] {
        func thin(_ long: Double) -> Float { Float((min(1, 8 / long) * 10).rounded() / 10) }; guard sun.y < -0.05 else { return [] }; var out: [Beam] = []
        for q in Lid.parts.open { let s: Double = (q.lo.y - 0.05) / -sun.y; out.append(Beam(o: q.lo, a: V3(q.hi.x - q.lo.x, 0, 0), b: V3(0, 0, q.hi.z - q.lo.z), c: sun * s, tint: F3(repeating: thin(s)))) }
        // small panes in one frame let in one beam between them
        let hall = Annex.hall; var l: [LightField.Box] = []; for p in panes where p.hi.y > 1.2 { let along = p.hi.x - p.lo.x > p.hi.z - p.lo.z; if min(p.hi.x - p.lo.x, p.hi.z - p.lo.z) > 0.4 { continue }; let edge = along ? min(abs(p.lo.z - hall.z0), abs(p.hi.z - hall.z1)) : min(abs(p.lo.x - hall.x0), abs(p.hi.x - hall.x1)); if edge < 0.7 { l.append(p) } }
        var more = true; while more { more = false; search: for i in l.indices { for j in l.indices where j > i { let g = 0.3, A = l[i], B = l[j]; if A.lo.x - g < B.hi.x && B.lo.x - g < A.hi.x && A.lo.y - g < B.hi.y && B.lo.y - g < A.hi.y && A.lo.z - g < B.hi.z && B.lo.z - g < A.hi.z { l[i] = LightField.Box(V3(min(A.lo.x, B.lo.x), min(A.lo.y, B.lo.y), min(A.lo.z, B.lo.z)), V3(max(A.hi.x, B.hi.x), max(A.hi.y, B.hi.y), max(A.hi.z, B.hi.z))); l.remove(at: j); more = true; break search } } } }
        let glass: [F3] = [F3(1, 0.62, 0.34), F3(0.42, 0.62, 1), F3(1, 0.42, 0.3)]
        for (k, w) in l.enumerated() { let along = w.hi.x - w.lo.x > w.hi.z - w.lo.z, mid = (w.lo + w.hi) * 0.5, into = along ? V3(0, 0, mid.z < (hall.z0 + hall.z1) / 2 ? 1 : -1) : V3(mid.x < (hall.x0 + hall.x1) / 2 ? 1 : -1, 0, 0); if into.dot(sun) < 0.12 || w.hi.y - w.lo.y < 0.5 { continue }
            // a wall of glass is broken up by its frames
            let size = along ? w.hi.x - w.lo.x : w.hi.z - w.lo.z, n = max(1, Int((size / 5).rounded())), wide = size / Double(n), s: Double = mid.y / -sun.y, side = along ? V3(1, 0, 0) : V3(0, 0, 1)
            for i in 0..<n { let gap = n > 1 ? 0.25 : 0.0; out.append(Beam(o: w.lo + side * (Double(i) * wide + gap), a: side * (wide - 2 * gap), b: V3(0, w.hi.y - w.lo.y, 0), c: sun * s, tint: (Content.here == "urban" ? glass[k % 3] * 1.5 : F3(1, 1, 1)) * thin(s))) } }
        return Array(out.prefix(48))
    }
}
