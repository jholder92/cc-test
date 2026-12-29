import Foundation

/// Where people can walk: half-metre squares, with thin walls between some of them.
public final class Nav {
    public let w: Int, h: Int
    var solid: [Bool], cost: [Float], east: [Bool], north: [Bool], tight: [Bool]
    public private(set) var height: [Float]
    private var g: [Float], came: [Int32], seen: [UInt32], shut: [UInt32], round: UInt32 = 0
    init(_ lotW: Int, _ lotH: Int) { w = lotW * 2; h = lotH * 2; let n = w * h; solid = Array(repeating: false, count: n); cost = Array(repeating: 0, count: n); east = solid; north = solid; tight = solid; height = cost; g = cost; came = Array(repeating: -1, count: n); seen = Array(repeating: 0, count: n); shut = seen }
    func clear() { for i in 0..<w * h { solid[i] = false; cost[i] = 0; east[i] = false; north[i] = false; height[i] = 0; tight[i] = false } }
    @inline(__always) func at(_ x: Double, _ z: Double) -> Int? { let i = Int((x * 2).rounded(.down)), j = Int((z * 2).rounded(.down)); return i >= 0 && j >= 0 && i < w && j < h ? j * w + i : nil }
    func rect(_ x0: Double, _ z0: Double, _ x1: Double, _ z1: Double, _ f: (Int) -> Void) {
        let a = min(x0, x1), b = max(x0, x1), c = min(z0, z1), d = max(z0, z1); guard b > a, d > c else { return }
        for j in max(0, Int((c * 2 + 0.02).rounded(.down)))...max(0, min(h - 1, Int((d * 2 - 0.02).rounded(.down)))) { for i in max(0, Int((a * 2 + 0.02).rounded(.down)))...max(0, min(w - 1, Int((b * 2 - 0.02).rounded(.down)))) { f(j * w + i) } }
    }
    func raise(_ i: Int, _ y: Double) { height[i] = Float(y) }
    /// A metre of thin wall on the edge of a square.
    func fence(_ e: Edge) { for k in 0..<2 { if e.dir == 0 { let i = (e.z * 2 - 1) * w + e.x * 2 + k; if i >= 0 && i < w * h { north[i] = true } } else { let i = (e.z * 2 + k) * w + e.x * 2 - 1; if i >= 0 && i < w * h && e.x > 0 { east[i] = true } } } }
    /// Squares right beside something solid are dearer, so people don't brush along walls.
    func settle() { for j in 1..<h - 1 { for i in 1..<w - 1 { let k = j * w + i; tight[k] = solid[k - 1] || solid[k + 1] || solid[k - w] || solid[k + w] || east[k] || east[k - 1] || north[k] || north[k - w] } } }
    public func open(_ x: Double, _ z: Double) -> Bool { at(x, z).map { !solid[$0] } ?? false }
    public func floor(_ x: Double, _ z: Double) -> Double { at(x, z).map { Double(height[$0]) } ?? 0 }

    private func step(_ a: Int, _ b: Int) -> Bool { if solid[b] { return false }; if b == a + 1 { return !east[a] }; if b == a - 1 { return !east[b] }; if b == a + w { return !north[a] }; if b == a - w { return !north[b] }; return true }
    private func corner(_ a: Int, _ dx: Int, _ dz: Int) -> Bool { let i = a + dx, j = a + dz * w, b = i + dz * w; return step(a, i) && step(i, b) && step(a, j) && step(j, b) }

    /// Is the straight line clear, with room for shoulders?
    public func clear(_ x0: Double, _ z0: Double, _ x1: Double, _ z1: Double, wide: Double = 0.22) -> Bool {
        let dx = x1 - x0, dz = z1 - z0, l = hypot(dx, dz); if l < 1e-6 { return true }; let nx = -dz / l * wide, nz = dx / l * wide, n = max(1, Int((l / 0.12).rounded(.up)))
        for s in wide > 0 ? [-1.0, 0, 1.0] : [0.0] {
            guard var k = at(x0 + nx * s, z0 + nz * s) else { return false }; if s != 0 && solid[k] { continue }
            for i in 1...n { let t = Double(i) / Double(n); guard let q = at(x0 + dx * t + nx * s, z0 + dz * t + nz * s) else { return false }; if q == k { continue }
                let ddx = q % w - k % w, ddz = q / w - k / w; if ddx != 0 && ddz != 0 { if abs(ddx) > 1 || abs(ddz) > 1 || !corner(k, ddx, ddz) { return false } } else if !step(k, q) { return false }; k = q }
        }
        return true
    }
    /// Is there glass, or a thin wall, between two places? What stands on the floor doesn't count.
    func parted(_ x0: Double, _ z0: Double, _ x1: Double, _ z1: Double) -> Bool {
        let n = max(1, Int((hypot(x1 - x0, z1 - z0) / 0.06).rounded(.up))); guard var k = at(x0, z0) else { return true }
        for i in 1...n { let t = Double(i) / Double(n); guard let q = at(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t) else { return true }; let dx = q % w - k % w, dz = q / w - k / w; if dx == 0 && dz == 0 { continue }
            func side(_ a: Int) -> Bool { dx == 0 ? false : dx > 0 ? east[a] : east[a - 1] }; func end(_ a: Int) -> Bool { dz == 0 ? false : dz > 0 ? north[a] : north[a - w] }
            if side(k) || end(k) || (dx != 0 && dz != 0 && (side(k + dz * w) || end(k + dx))) { return true }; k = q }
        return false
    }
    func nearest(_ x: Double, _ z: Double) -> Int? {
        guard let k = at(x, z) else { return nil }; if !solid[k] { return k }; var best: Int?, d = 1e9
        for dz in -3...3 { for dx in -3...3 { let i = k % w + dx, j = k / w + dz; if i < 0 || j < 0 || i >= w || j >= h || solid[j * w + i] { continue }; let q = hypot(Double(i) * 0.5 + 0.25 - x, Double(j) * 0.5 + 0.25 - z); if q < d { d = q; best = j * w + i } } }
        return best
    }
    public func path(_ x0: Double, _ z0: Double, _ x1: Double, _ z1: Double) -> [(Double, Double)]? {
        guard let a = nearest(x0, z0), let b = nearest(x1, z1) else { return nil }; let end = solid[at(x1, z1) ?? b] ? mid(b) : (x1, z1); if a == b { return [end] }
        round &+= 1; var heap = Heap(); g[a] = 0; came[a] = -1; seen[a] = round; heap.push(a, 0); let bx = b % w, bz = b / w
        while let k = heap.pop() {
            if k == b { break }; if shut[k] == round { continue }; shut[k] = round; let i = k % w, j = k / w
            for dz in -1...1 { for dx in -1...1 where dx != 0 || dz != 0 {
                let ni = i + dx, nj = j + dz; if ni < 0 || nj < 0 || ni >= w || nj >= h { continue }; let q = nj * w + ni; if shut[q] == round || solid[q] { continue }
                if dx != 0 && dz != 0 { if !corner(k, dx, dz) { continue } } else if !step(k, q) { continue }
                let c = g[k] + (dx != 0 && dz != 0 ? 1.4142 : 1) * (1 + cost[q] + (tight[q] ? 0.5 : 0)); if seen[q] == round && c >= g[q] { continue }
                g[q] = c; came[q] = Int32(k); seen[q] = round; let ex = Float(abs(ni - bx)), ez = Float(abs(nj - bz)); heap.push(q, c + max(ex, ez) + 0.4142 * min(ex, ez))
            } }
        }
        guard seen[b] == round else { return nil }
        var pts = [end], k = b; while came[k] >= 0 && seen[k] == round { k = Int(came[k]); if k == a { break }; pts.append(mid(k)) }; pts.reverse()
        // pull it straight
        var out: [(Double, Double)] = [], here = (x0, z0), i = 0
        while i < pts.count { var j = min(pts.count - 1, i + 40); while j > i && !(clear(here.0, here.1, pts[j].0, pts[j].1) && !dearer(here, pts, i, j)) { j -= 1 }; here = pts[j]; out.append(here); i = j + 1 }
        return out
    }
    /// Would going straight cross mats that the longer way round avoided?
    private func dearer(_ a: (Double, Double), _ p: [(Double, Double)], _ i: Int, _ j: Int) -> Bool { var top: Float = 0; for q in p[i...j] { if let k = at(q.0, q.1) { top = max(top, cost[k]) } }; let n = max(1, Int(hypot(p[j].0 - a.0, p[j].1 - a.1) * 2)); for s in 0...n { let t = Double(s) / Double(n); if let k = at(a.0 + (p[j].0 - a.0) * t, a.1 + (p[j].1 - a.1) * t), cost[k] > top + 0.05 { return true } }; return false }
    func mid(_ k: Int) -> (Double, Double) { (Double(k % w) * 0.5 + 0.25, Double(k / w) * 0.5 + 0.25) }
    /// Everywhere you can get to from here.
    /// Which square to go to next, from every square of the floor, to end up at the door. Anything with no way round is let through the furniture.
    func wayOut(_ x: Double, _ z: Double) -> [Int32] {
        var to = Array(repeating: Int32(-1), count: w * h); guard let s = nearest(x, z) else { return to }; to[s] = Int32(s); var l = [s]
        for free in [false, true] { var n = 0; while n < l.count { let k = l[n]; n += 1; for q in [k - 1, k + 1, k - w, k + w] where q >= 0 && q < w * h && to[q] < 0 && abs(q % w - k % w) <= 1 && (free ? Gym.owns(q % w / 2, q / w / 2) : step(k, q)) { to[q] = Int32(k); l.append(q) } } }; return to
    }
    /// Every square people can get to from here, nearest first.
    func spread(_ s: Int) -> [Int] { var seen = Array(repeating: false, count: w * h), l = [s], n = 0; seen[s] = true; while n < l.count { let k = l[n]; n += 1; for q in [k - 1, k + 1, k - w, k + w] where q >= 0 && q < w * h && !seen[q] && abs(q % w - k % w) <= 1 && step(k, q) { seen[q] = true; l.append(q) } }; return l }
    func reach(_ x: Double, _ z: Double) -> [Bool] { var out = Array(repeating: false, count: w * h); guard let a = nearest(x, z) else { return out }; var todo = [a]; out[a] = true; while let k = todo.popLast() { for q in [k - 1, k + 1, k - w, k + w] where q >= 0 && q < w * h && !out[q] && abs(q % w - k % w) <= 1 && step(k, q) { out[q] = true; todo.append(q) } }; return out }

    private struct Heap { var a: [(Int, Float)] = []
        mutating func push(_ k: Int, _ f: Float) { a.append((k, f)); var i = a.count - 1; while i > 0 { let p = (i - 1) >> 1; if a[p].1 <= a[i].1 { break }; a.swapAt(p, i); i = p } }
        mutating func pop() -> Int? { guard let top = a.first else { return nil }; let last = a.removeLast(); if !a.isEmpty { a[0] = last; var i = 0; while true { let l = 2 * i + 1; if l >= a.count { break }; let m = l + 1 < a.count && a[l + 1].1 < a[l].1 ? l + 1 : l; if a[m].1 >= a[i].1 { break }; a.swapAt(m, i); i = m } }; return top.0 }
    }
}
