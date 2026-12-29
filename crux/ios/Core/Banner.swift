import Foundation

/// A sponsor's name along the top of a wall, on a timber frame, the way competitions do it. In the wall's own space, as the phone draws it: x along the wall, y up, and z running away from whoever is looking.
public enum Banner {
    /// `room`: how high the building is. The board gets smaller where the wall nearly fills it.
    public static func build(_ w: PlacedWall, _ brand: String, room: Double) -> (frame: Shape, faces: [(picture: String, shape: Shape)]) {
        let f = w.frame, W = Double(w.width), top = f.shape.point(W / 2, f.shape.length), left = room - top.y - 0.15, h = clamp(left, 0.36, 0.66), k = h / 0.66, wide = min(W - 0.24, 9), y0 = top.y + 0.09, z = f.base + top.z
        var frame = Shape(); func box(_ x0: Double, _ x1: Double, _ y0: Double, _ y1: Double, _ z0: Double, _ z1: Double, _ c: F3) {
            let lo = F3(Float(x0), Float(y0), Float(-z1)), hi = F3(Float(x1), Float(y1), Float(-z0)); for ax in 0..<3 { for side in [Float(-1), 1] { let u = (ax + 1) % 3, v = (ax + 2) % 3; var n = F3(); n[ax] = side; let at = UInt32(frame.p.count)
                for (a, b) in [(0, 0), (1, 0), (1, 1), (0, 1)] { var p = F3(); p[ax] = side > 0 ? hi[ax] : lo[ax]; p[u] = a == 1 ? hi[u] : lo[u]; p[v] = b == 1 ? hi[v] : lo[v]; frame.p.append(p); frame.n.append(n); frame.c.append(c); frame.t += [p[u] * 0.8, p[v] * 0.8] }; frame.i += side > 0 ? [at, at + 1, at + 2, at, at + 2, at + 3] : [at, at + 2, at + 1, at, at + 3, at + 2] } } }
        let pine = F3(0.72, 0.56, 0.38), dark = F3(0.5, 0.37, 0.24), x0 = (W - wide) / 2, posts = Int((wide / 2).rounded(.up))
        box(x0 - 0.04, x0 + wide + 0.04, y0 - 0.04, y0 + h + 0.04, z - 0.08, z - 0.03, pine); for i in 0...posts { let x = x0 + 0.115 + (wide - 0.3) * Double(i) / Double(posts); box(x, x + 0.07, y0 - 0.3, y0 + h - 0.06, z - 0.16, z - 0.08, dark) }
        // name, slogan, name, slogan: each picture keeps its own shape, and the board is as long as it needs to be
        let many = max(1, Int((wide / (2.9 * k)).rounded())), each = wide / Double(many), ratio = 1056.0 / 240; var faces: [(picture: String, shape: Shape)] = []
        for j in 0..<many {
            var s = Shape(); let from = W / 2 + wide / 2 - each * Double(j), to = from - each, slack = Float(clamp((1 - each / h / ratio) / 2, -0.2, 0.3)), zf = Float(-(z - 0.024))
            for (x, y, u, v) in [(from, y0, slack, Float(1)), (to, y0, 1 - slack, 1), (to, y0 + h, 1 - slack, 0), (from, y0 + h, slack, 0)] { s.p.append(F3(Float(x), Float(y), zf)); s.n.append(F3(0, 0, -1)); s.c.append(F3(1, 1, 1)); s.t += [u, v] }; s.i = [0, 1, 2, 0, 2, 3]
            faces.append(((many > 2 && j % 2 == 1 ? "slogan_" : "brand_") + brand, s))
        }
        return (frame, faces)
    }
}
