import XCTest
import Foundation
@testable import GymCore

/// Writes the gym out as plain triangles, with everybody in the middle of what they were doing, for tools/look to draw. Only runs when asked to.
final class PictureTests: XCTestCase {
    override class func setUp() { PlayTests.setUp() }
    private var out = Data(), count: UInt32 = 0
    private func add<T>(_ v: [T]) { v.withUnsafeBytes { out.append(contentsOf: $0) } }
    private func write(_ name: String, _ p: [F3], _ n: [F3], _ c: [F4]?, _ uv: [Float]?, _ t: [[Float]]?, _ i: [UInt32], mask: Int = 0xffff) {
        count += 1; let s = Array(name.utf8); add([UInt32(s.count)]); add(s); add([UInt32(p.count), UInt32(i.count), UInt32(c == nil ? 0 : 1), UInt32(uv == nil ? 0 : 1), UInt32(t == nil ? 0 : 1), UInt32(mask)])
        add(p.flatMap { [$0.x, $0.y, $0.z] }); add(n.flatMap { [$0.x, $0.y, $0.z] }); if let c { add(c.flatMap { [$0.x, $0.y, $0.z, $0.w] }) }; if let uv { add(uv) }; if let t { for q in t { add(q) } }; add(i)
    }
    private func write(_ k: Pack, _ i: Int, mask: Int = 0xffff, paint: String? = nil, keep: ((F3) -> Bool)? = nil, second: Bool = false, full: Bool = true, _ at: ((F3) -> F3)? = nil, _ turn: ((F3) -> F3)? = nil) {
        let m = k.head.meshes[i]; var p = k.points(m), n = k.normals(m), t = k.triangles(m, second: second, full: full); if let keep { var o: [UInt32] = []; for f in stride(from: 0, to: t.count, by: 3) where keep(p[Int(t[f])]) { o += t[f..<f + 3] }; t = o }; if let at { p = p.map(at) }; if let turn { n = n.map(turn) }
        write(paint ?? m.mat, p, n, k.colours(m), m.uv.map { k.numbers($0, m.n * 2, Float.self) }, nil, t, mask: mask)
    }
    private func stand(_ p: Placement) -> ((F3) -> F3, (F3) -> F3) { let o = p.world(0, 0), a = p.world(1, 0), y = atan2(a.z - o.z, a.x - o.x), c = Float(cos(y)), s = Float(sin(y)), at = F3(Float(o.x), 0, Float(-o.z)); func r(_ v: F3) -> F3 { F3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c) }; return ({ r($0) + at }, r) }

    /// somebody, bent into a pose
    @discardableResult private func person(_ folk: Pack, _ h: Pack.Human, _ pose: Pose, _ place: V3, _ yaw: Double, climbing: Bool, full: Bool) -> ([V3], [Quat]) {
        let m = folk.head.meshes[h.mesh]
        let rest = h.joints.map { V3($0[0], $0[1], $0[2]) } + h.extra.map { V3($0.pos[0], $0.pos[1], $0.pos[2]) }; var P = rest, Q = [Quat](repeating: Quat(), count: rest.count), big = [Double](repeating: 1, count: rest.count); let base = Quat(axis: V3.up, angle: -yaw), root = V3(place.x, place.y, -place.z)
        for b in 0..<rest.count { let up = b == 0 ? -1 : b < 20 ? Body.parent[b] : h.extra[b - 20].parent; if up < 0 { P[b] = root + base * rest[b]; Q[b] = base; continue }; let off = b == 1 ? pose.pelvis : rest[b] - rest[up]; P[b] = P[up] + Q[up] * off; Q[b] = b < 20 ? Q[up] * pose.q[b] : Q[up]; if b == 31 { big[b] = 0.001 } }
        let v = folk.points(m), nn = folk.normals(m), bi = folk.numbers(m.bi!, m.n * 4, UInt8.self), bw = folk.numbers(m.bw!, m.n * 4, UInt8.self); var p = v, n = nn
        for i in 0..<m.n { var q = V3(), d = V3(), all = 0.0; let x = V3(Double(v[i].x), Double(v[i].y), Double(v[i].z)), y = V3(Double(nn[i].x), Double(nn[i].y), Double(nn[i].z)); for k in 0..<4 { let w = Double(bw[4 * i + k]); if w == 0 { continue }; let b = Int(bi[4 * i + k]); all += w; q += (P[b] + Q[b] * ((x - rest[b]) * big[b])) * w; d += (Q[b] * y) * w }; q /= max(1, all); d = d.unit; p[i] = F3(Float(q.x), Float(q.y), Float(q.z)); n[i] = F3(Float(d.x), Float(d.y), Float(d.z)) }
        write("fabric", p, n, folk.colours(m), nil, folk.makings(m), folk.triangles(m, second: climbing, full: full)); return (P, Q)
    }
    /// People on their own in a row, for looking at closely: GYM_FOLK=0,4,9 or a tag, GYM_CLIP, GYM_FEW for the far copies.
    func testPeople() throws {
        let env = ProcessInfo.processInfo.environment; guard let to = env["GYM_PEOPLE"] else { return }; let folk = PlayTests.pack(env["GYM_PACK"] ?? "people"), moves = Moves(PlayTests.pack("clips")), all = folk.head.people!, turn = Double(env["GYM_TURN"] ?? "0")!
        let who = (env["GYM_FOLK"] ?? "0,9").split(separator: ",").compactMap { q in Int(q) ?? all.firstIndex { $0.tag == q } }
        write("floor_concrete", [F3(2, 0, -6), F3(26, 0, -6), F3(26, 0, -28), F3(2, 0, -28)], [F3](repeating: F3(0, 1, 0), count: 4), nil, [0, 0, 8, 0, 8, 7, 0, 7], nil, [0, 1, 2, 0, 2, 3])
        for (k, i) in who.enumerated() { let h = all[i]; var pose = Pose(); moves.pose(env["GYM_CLIP"] ?? "idle0", at: 1.3 + Double(k) * 2.1, into: &pose); pose.pelvis = pose.pelvis * h.scale; person(folk, h, pose, V3(12 + Double(k) * 0.8, 0, 16), turn, climbing: env["GYM_CLIMB"] != nil, full: env["GYM_FEW"] == nil); print("who", i, h.tag, h.height) }
        var d = Data(); d.append(contentsOf: withUnsafeBytes(of: count) { Array($0) }); d.append(out); try d.write(to: URL(fileURLWithPath: to + "/scene.bin"))
    }

    func testPicture() throws {
        guard let to = ProcessInfo.processInfo.environment["GYM_LOOK"] else { return }; let env = ProcessInfo.processInfo.environment, minute = Double(env["GYM_MINUTE"] ?? "") ?? 1080
        let arch = PlayTests.pack("arch"), fitout = PlayTests.pack("fitout"), scans = PlayTests.pack("scans"), walls = PlayTests.pack("walls"), folk = PlayTests.pack("people"), clips = PlayTests.pack("clips"), moves = Moves(clips), s = Sim(Gym.arch(seed: 3, name: "Test"))
        for (t, x, z, r) in [("sofa", 12, 25, 0), ("fountain", 21, 26, 0), ("plant", 11, 18, 0), ("tree", 12, 18, 0), ("planter", 13, 26, 0), ("vending", 22, 16, 0)] { for q in [r, 1, 2, 3] where s.gym.objection(type: t, wall: false, width: 0, x: x, z: z, rot: q) == nil { s.gym.objects.append(PlacedObject(id: s.gym.id(), type: t, x: x, z: z, rot: q, bought: -1)); break } }
        while s.gym.minute < minute || s.agents.filter({ $0.climb != nil }).count < 3 && s.gym.minute < minute + 60 { s.tick(0.034) }
        let skip: Set<String> = ["hull", "sunbeams", "wash"]
        for f in arch.head.fixed! where !skip.contains(arch.head.meshes[f.mesh].mat) { write(arch, f.mesh, mask: f.mask & 0xffff) }
        let look = (env["GYM_EYE"] ?? "16 20 8").split(separator: " ").compactMap { Double($0) }, eye = V3(look[0], look[2], look[1])
        for p in arch.head.places! where !skip.contains(arch.head.meshes[p.mesh].mat) { let a = p.at, X = F3(a[0], a[1], -a[2]), Y = F3(a[4], a[5], -a[6]), Z = F3(-a[8], -a[9], a[10]), T = F3(a[12], a[13], -a[14]); func turn(_ v: F3) -> F3 { X * v.x + Y * v.y + Z * v.z }; let ex = Double(T.x) - eye.x, ez = Double(-T.z) - eye.z, d: Double = (ex * ex + ez * ez + eye.y * eye.y).squareRoot(); write(arch, p.mesh, mask: p.mask & 0xffff, second: d >= Town.leaves.0 && d < Town.leaves.1, full: d < Town.leaves.0, { turn($0) + T }, turn) }
        // out of doors
        let town = PlayTests.pack("town"), all0 = arch.head.town ?? []
        let l = Town.pools(all0); write(l.mat, l.p, l.n, l.c, l.uv, nil, l.i)
        for j in Town.joined(all0.filter { $0.still == true }, town) { write(j.mat, j.p, j.n, j.c, j.uv, nil, j.i, mask: j.mask) }
        for s in all0 where s.still != true { let (at, turn) = Town.stand(s), dx = s.at[0] - eye.x, dz = s.at[2] - eye.z, near = (dx * dx + dz * dz + eye.y * eye.y * 0.6).squareRoot() < Town.close(s.i); for i in town.head.items![near ? s.i : s.i + "~"] ?? [] { let m = town.head.meshes[i]; write(m.mat, town.points(m).map(at), town.normals(m).map(turn), Town.colours(m, town, tint: s.tint), m.uv.map { town.numbers($0, m.n * 2, Float.self) }, nil, town.triangles(m), mask: s.mask ?? 0xffff) } }
        let tints = Content.shared.holdColors.map { (h) -> F3 in let v = UInt32(h.value.dropFirst(), radix: 16)!; func l(_ b: UInt32) -> Float { Float(pow(Double(b & 255) / 255, 2.2)) }; return F3(l(v >> 16), l(v >> 8), l(v)) }, moulds = Moulds(PlayTests.pack("moulds"))
        for w in s.gym.walls { let (at, turn) = stand(Placement(x: Double(w.x), z: Double(w.z), rot: w.rot, w: Double(w.width), d: w.frame.depth)); for i in walls.head.walls!["\(w.type)_\(w.width)"] ?? [] { let m = walls.head.meshes[i]; if m.mat == "mat" || m.mat == "webbing" { continue }; write(walls, i, paint: m.mat == "panel" ? "panel" + (w.color.isEmpty ? "#c8a57a" : w.color) : nil, at, turn) }; let pad = Flooring.under(w.type, w.width, seed: w.width * 5 + w.type.count); write("pad", pad.p.map(at), pad.n.map(turn), pad.c.map { F4($0, 1) }, nil, pad.t, pad.i); if let h = moulds.shape(w, tints: tints, small: env["GYM_FAR"] != nil, today: 9) { let none = [Float](repeating: 0, count: h.t.count); print(w.type, "holds", h.i.count / 3, "triangles"); write("hold", h.p.map(at), h.n.map(turn), h.c.map { F4($0, 1) }, nil, [h.t, none, none], h.i) } }
        for o in s.gym.objects { let (at, turn) = stand(o.place); let from = fitout.head.items![o.type] != nil ? fitout : scans; for i in from.head.items![o.type] ?? [] { write(from, i, at, turn) } }
        // people
        var crowd: [[Float]] = []; var tags: [String: [Int]] = [:]; for (i, h) in folk.head.people!.enumerated() { tags[h.tag, default: []].append(i) }
        for a in s.agents {
            let look = a.look, who: Int; if let q = look.firstIndex(of: "/") { let l = tags[String(look[..<q])] ?? tags["reception"]!; who = l[(Int(look[look.index(after: q)...]) ?? 0) % l.count] } else if let l = tags[look] { who = l[0] } else { let w = String(look.prefix { $0.isLetter }), l = tags[w] ?? tags["man"]!; who = l[(Int(look.dropFirst(w.count)) ?? 0) % l.count] }
            let h = folk.head.people![who], m = folk.head.meshes[h.mesh], seed = Double(a.id % 97) + 0.31; var pose = Pose(), place = V3(a.x, a.y, a.z), yaw = a.yaw
            if let c = a.climb { let p = ClimbPose(Body(h), c, seed: Int(seed)); var r = p.pose(s.time - 0.5, 0.02); for k in 0..<25 { r = p.pose(s.time - 0.48 + Double(k) * 0.02, 0.02) }; pose = r.pose; place = r.root; yaw = r.yaw } else { let n = a.speed > 0.05 ? "walk" : a.clip == "walk" ? "idle0" : a.clip; moves.pose(n, at: seed * 7, into: &pose); pose.pelvis = pose.pelvis * h.scale; if n.hasPrefix("sit") || n == "shoes0" || n == "eat0" { pose.pelvis.y += a.seat - 0.45 * h.scale } }
            let (P, Q) = person(folk, h, pose, place, yaw, climbing: a.climbing, full: true); let hip = P[1], chest = P[1] + Q[1] * V3(0, 0.45 * h.scale, 0); crowd.append([Float(hip.x), Float(a.climb == nil && a.speed >= 0 ? max(0.25, hip.y - 0.6) : hip.y), Float(-hip.z), 0.2, Float(chest.x), Float(chest.y), Float(-chest.z), 0]); print("person", look, a.climb == nil ? a.clip : "climbing", chest.x, chest.y, chest.z)
        }
        var all = Data(); all.append(contentsOf: withUnsafeBytes(of: count) { Array($0) }); all.append(out); try all.write(to: URL(fileURLWithPath: to + "/scene.bin"))
        // light
        let glass = arch.head.fixed!.filter { arch.head.meshes[$0.mesh].mat == "glass" }.flatMap { arch.panes(arch.head.meshes[$0.mesh]) }, dir = arch.head.sun!.dir, f = LightField(s.gym, openings: glass, sun: V3(dir[0], dir[1], dir[2])); print("panes", glass.count, "lamps", f.lamps.count)
        for (name, mins) in [("day", 720.0), ("gold", 1050), ("night", 1290)] {
            let h = LightField.hour(mins), sheet = f.sheet(h.mood); var pics = [f.surroundings(h.mood)], w = LightField.around.w, y = LightField.around.h; while w > 1 { pics.append(LightField.softer(pics.last!, w, y)); w = max(1, w / 2); y = max(1, y / 2) }
            out = Data(); add([Int32(f.sheet.w), Int32(f.sheet.h), Int32(LightField.around.w), Int32(LightField.around.h), Int32(pics.count), Int32(crowd.count)]); add(sheet); for p in pics { add(p) }; for c in crowd { add(c) }
            func three(_ v: F3) { add([v.x, v.y, v.z]) }; three(h.mood.up); three(h.mood.down); three(h.top); three(h.haze); three(h.glow); three(h.beam * Float(h.strong)); add(dir.map(Float.init)); try out.write(to: URL(fileURLWithPath: to + "/light_\(name).bin"))
        }
        let e = f.eye, b = Gym.bounds; try "\(f.x0) \(f.y0) \(f.z0) \(f.px) \(f.py) \(f.pz) \(b.x0) 0 \(b.z0) \(b.x1) \(Content.shared.arch.height + 1.5) \(b.z1) \(e.x) \(e.y) \(e.z)".write(toFile: to + "/space.txt", atomically: true, encoding: .utf8)
    }
}
