import Foundation

/// The bits of furniture that move by themselves. Places are in an object's own metres as its model was made: x from its left as you face it, y up, z towards you from the back.
public enum Oddments {
    /// Every moving part of a kind of thing: which model, which one of several, and where it starts.
    public static func parts(_ type: String) -> [(name: String, n: Int, at: V3)] {
        switch type {
        case "gym_cat": [("gym_cat~cat", 0, V3(0.5, 0.1, 0.5))]
        case "mirrorball": [("mirrorball~ball", 0, V3(0.5, 1.96, 0.6))]
        case "reef": (0..<11).map { ("reef~fish\($0 % 4)", $0, fish($0, 0).at) }
        case "spa_change": [("spa_change~curtain", 0, V3(1.03, 1.99, 1.46)), ("spa_change~curtain", 1, V3(0.105, 1.99, 1.46))]
        default: [] }
    }
    /// Round and round the tank, each at its own pace and depth, slowing now and then to look out.
    public static func fish(_ k: Int, _ time: Double) -> (at: V3, yaw: Double) {
        func place(_ t: Double) -> V3 { let s = Double(k) * 1.7, w: Double = 0.22 + 0.05 * Double(k * 5 % 4), a: Double = t * w + s + 0.5 * sin(t * w * 0.7 + s)
            let x: Double = 1 + (0.55 + 0.05 * Double(k % 4)) * cos(a), z: Double = 0.5 + (0.12 + 0.04 * Double(k % 3)) * sin(a), y: Double = 1.0 + 0.033 * Double(k * 7 % 11) + 0.03 * sin(t * 0.6 + s); return V3(x, y, z) }
        let p = place(time), q = place(time + 0.05); return (p, atan2(q.x - p.x, q.z - p.z))
    }
    /// How far a cat's side has risen.
    public static func breath(_ time: Double) -> Double { 1 + 0.022 * sin(time * 1.9) + 0.006 * sin(time * 0.53) }
}
