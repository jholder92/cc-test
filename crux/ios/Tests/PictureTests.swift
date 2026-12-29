import XCTest
import Foundation
@testable import GymCore

/// Writes the gym out as plain triangles, with everybody in the middle of what they were doing, for tools/look to draw. Only runs when asked to.
final class PictureTests: XCTestCase {
    override class func setUp() { PlayTests.setUp() }
    private var out = Data(), count: UInt32 = 0, late: [() -> Void] = []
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

    private func landing(_ w: PlacedWall, _ l: LandingWork, _ at: @escaping (F3) -> F3, _ turn: @escaping (F3) -> F3, seen: ([F3]) -> Void = { _ in }) {
        let k = PlayTests.pack("drops"), mat = l.kind == .pit ? "d_foam" : l.kind == .bag ? "d_skin" : "d_water"; for i in k.head.items!["drop_\(l.kind.rawValue)_\(w.width)"]! { write(k, i, at, turn); seen(k.points(k.head.meshes[i]).map(at)) }
        for s in [l.sheet] + (l.under.map { [$0] } ?? []) { write(mat, s.p.map(at), s.n.map(turn), s.c.map { F4($0, 1) }, s.uv.isEmpty ? nil : s.uv, nil, s.i) }
        if let p = l.duckAt, let q = l.duck { let c = Float(cos(q.turn)), s = Float(sin(q.turn)); func r(_ v: F3) -> F3 { F3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c) }; for i in k.head.items!["duck"]! { write(k, i, { at(r($0) + p) }, { turn(r($0)) }) } }
    }

    /// A whole wall with its holds: `at` and `turn` stand it in the room.
    private func wall(_ walls: Pack, _ w: PlacedWall, _ holds: Shape?, _ at: @escaping (F3) -> F3, _ turn: @escaping (F3) -> F3, shadows: Bool = true, bare: Bool = false, seen: ([F3]) -> Void = { _ in }) {
        if w.def.style == "crack" { let s = Rock.face(w.def, w.width); write("d_rock", s.p.map(at), s.n.map(turn), s.c.map { F4($0, 1) }, s.t, nil, s.i); seen(s.p.map(at)) }
        if w.def.ice { let k = PlayTests.pack("drops"), s = Rock.frozen(w.def, w.width); write("d_ice", s.p.map(at), s.n.map(turn), s.c.map { F4($0, 1) }, s.t, nil, s.i); seen(s.p.map(at)); let open = ProcessInfo.processInfo.environment["GYM_OPEN"] != nil
            for i in k.head.items!["freezer_\(w.width)"] ?? [] { let m = k.head.meshes[i].mat; if m == "d_frost" { if !open { late.append { [self] in write(k, i, at, turn) } } } else if !(open && ["d_sticker", "f_metal", "f_oak", "f_paint"].contains(m)) { write(k, i, at, turn) } }
            for q in 0..<Rock.strips { let o = Rock.strip(q, w.frame), a = Float(sin(Double(q) * 1.3) * 0.12); for i in k.head.items!["freezer_strip"] ?? [] { late.append { [self] in write(k, i, { v in at(F3(v.x, v.y * cos(a) - v.z * sin(a), v.y * sin(a) + v.z * cos(a)) + o) }, turn) } } } }
        if w.def.game == true { let k = PlayTests.pack("drops"), g = Arcade(w), to = F3(Float(w.width) / 2, Float(w.frame.shape.height), Float(-w.frame.base)); for i in k.head.items!["projector"] ?? [] { write(k, i, { at($0 + to) }, turn) }; if ProcessInfo.processInfo.environment["GYM_GHOSTS"] != nil { g.step(46, []); for _ in 0..<40 { g.step(0.05, []) } } else { g.step(0.3, [(2, 2.4)]); g.step(0.3, []) }; late.append { [self] in let s = g.sheet(); write("arcade", s.p.map(at), s.p.map { _ in turn(F3(0, 0, -1)) }, s.c, nil, nil, s.i) } }
        if let d = w.def.drop, !bare { landing(w, LandingWork(w.frame, d), at, turn, seen: seen) }
        for q in Boards.pieces(w) { let c = Float(cos(q.turn)), s = Float(sin(q.turn)), a = F3(Float(q.at.x), Float(q.at.y), Float(q.at.z)), b = F3(Float(q.slide.x), Float(q.slide.y), Float(q.slide.z)); func tip(_ v: F3) -> F3 { F3(v.x, v.y * c - v.z * s, v.y * s + v.z * c) }; let put: (F3) -> F3 = { at(tip($0 + b) + a) }, face: (F3) -> F3 = { turn(tip($0)) }
            for i in walls.head.walls![q.name] ?? [] { let m = walls.head.meshes[i]; if m.mat == "mat" || m.mat == "webbing" || m.mat == "contact" && !shadows { continue }; write(walls, i, paint: m.mat == "panel" ? "panel" + (w.color.isEmpty ? "#c8a57a" : w.color) : nil, put, face); seen(walls.points(m).map(put)) }
            if q.name.hasSuffix("~") || w.def.tilts == nil { for (k, h) in [("hold", holds), ("board light", w.def.style == "board" ? w.routes.first.map { Boards.lights(w, $0) } : nil)] { if let h { let none = [Float](repeating: 0, count: h.t.count); write(k, h.p.map(put), h.n.map(face), h.c.map { F4($0, 1) }, nil, [h.t, none, none], h.i) } } } }
    }

    /// somebody, bent into a pose
    @discardableResult private func person(_ folk: Pack, _ h: Pack.Human, _ pose: Pose, _ place: V3, _ yaw: Double, climbing: Bool, full: Bool, on c: Costume = Costume(), mouth: LizardShow.Spot? = nil) -> ([V3], [Quat]) {
        let m = folk.head.meshes[h.mesh]
        let rest = h.joints.map { V3($0[0], $0[1], $0[2]) } + h.extra.map { V3($0.pos[0], $0.pos[1], $0.pos[2]) }; var P = rest, Q = [Quat](repeating: Quat(), count: rest.count), big = [Double](repeating: 1, count: rest.count); let base = Quat(axis: V3.up, angle: -yaw), root = V3(place.x, place.y, -place.z)
        for b in 0..<rest.count { let up = b == 0 ? -1 : b < 20 ? Body.parent[b] : h.extra[b - 20].parent; if up < 0 { P[b] = root + base * rest[b]; Q[b] = base; continue }; let off = b == 1 ? pose.pelvis : rest[b] - rest[up]; P[b] = P[up] + Q[up] * off; Q[b] = b < 20 ? Q[up] * pose.q[b] : Q[up]; if b == 31 { big[b] = 0.001 } }
        if let q = mouth { let to = q.phone; for b in P.indices { P[b] = to.at + to.turn * (base.back * (P[b] - root)) * q.size; Q[b] = to.turn * base.back * Q[b]; big[b] *= q.size }; for b in 2..<P.count { var u = b; while u > 2 { u = u < 20 ? Body.parent[u] : h.extra[u - 20].parent }; if u == 2 { P[b] = P[2]; big[b] = 0.001 } } }
        let v = folk.points(m), nn = folk.normals(m), bi = folk.numbers(m.bi!, m.n * 4, UInt8.self), bw = folk.numbers(m.bw!, m.n * 4, UInt8.self); var p = v, n = nn
        for i in 0..<m.n { var q = V3(), d = V3(), all = 0.0; let x = V3(Double(v[i].x), Double(v[i].y), Double(v[i].z)), y = V3(Double(nn[i].x), Double(nn[i].y), Double(nn[i].z)); for k in 0..<4 { let w = Double(bw[4 * i + k]); if w == 0 { continue }; let b = Int(bi[4 * i + k]); all += w; q += (P[b] + Q[b] * ((x - rest[b]) * big[b])) * w; d += (Q[b] * y) * w }; q /= max(1, all); d = d.unit; p[i] = F3(Float(q.x), Float(q.y), Float(q.z)); n[i] = F3(Float(d.x), Float(d.y), Float(d.z)) }
        write("fabric", p, n, c.plain ? folk.colours(m) : folk.dyed(h, c), nil, folk.makings(m), folk.triangles(m, second: climbing, full: full)); let k = PlayTests.pack("extras")
        for (name, a) in [(c.hat, c.hat?.contains("band") == true ? folk.band(h) : folk.hat(h)), (c.tash, folk.tash(h))] { guard let name else { continue }; func v(_ q: V3) -> F3 { F3(Float(q.x), Float(q.y), Float(q.z)) }; for i in k.head.items![name]! { write(k, i, { v(P[5] + Q[5] * (a.at + V3(Double($0.x) * a.k.x, Double($0.y) * a.k.y, Double($0.z) * a.k.z))) }, { v(Q[5] * V3(Double($0.x), Double($0.y), Double($0.z))) }) } }
        return (P, Q)
    }
    func testLids() { let k = PlayTests.pack("people"); for (i, h) in k.head.people!.enumerated() { print("lid", i, h.tag, k.lid(h) ?? 0, h.joints[5], h.extra.count > 9 ? h.extra[9].pos : []) } }
    /// Whatever the animation has in their hands.
    private func carry(_ moves: Moves, _ clip: String, _ frame: Double, _ h: Pack.Human, _ me: V3, _ yaw: Double, _ n: Int) {
        guard let c = moves.clips[clip] else { return }; let pack = PlayTests.pack("clips"), kit = PlayTests.pack("extras"), base = Quat(axis: V3.up, angle: -yaw)
        for g in c.held { let o = Int(frame) % c.frames * 7, t = g.track.map(Double.init), r = base * Quat(t[o + 3], t[o + 4], t[o + 5], t[o + 6]), at = V3(me.x, me.y, -me.z) + base * (V3(t[o], t[o + 1], t[o + 2]) * h.scale); func v(_ k: V3) -> F3 { F3(Float(k.x), Float(k.y), Float(k.z)) }
            func one(_ from: Pack, _ i: Int) { write(from, i, { p in v(at + r * V3(Double(p.x * g.size[0]), Double(p.y * g.size[1]), Double(p.z * g.size[2]))) }, { n in v(r * V3(Double(n.x), Double(n.y), Double(n.z))) }) }
            let name = Pack.held(g.src, n), gig = PictureTests.kits[3]; if let l = kit.head.items!["held~" + name] { for i in l { one(kit, i) } } else if let l = gig.head.items!["held~" + name] { for i in l { one(gig, i) } } else if let i = pack.head.props![name] ?? pack.head.props![g.src] { one(pack, i) } }
    }
    private static func outfit(_ kind: String, _ n: Int) -> Costume { var c = Costume(); let q = Costume.neon; switch kind { case "neon": c.top = q[n % 5]; c.bottom = q[(n / 5 % 4 + n + 1) % 5]; if n % 2 == 0 { c.hat = "wear~band\((n / 2 + 2) % 5)" }; case "tash": c.tash = "wear~tash\(n % 3)"; case "hats": c.hat = "wear~hat\(n % 6)"; case "suit": c = .suit; case "recovery": c = .recovery; case "trip": c.top = "#d9ef2e"; c.strips = true; default: break }; return c }
    /// People on their own in a row, for looking at closely: GYM_FOLK=0,4,9 or a tag, GYM_CLIP, GYM_FEW for the far copies.
    func testPeople() throws {
        let env = ProcessInfo.processInfo.environment; guard let to = env["GYM_PEOPLE"] else { return }; let folk = PlayTests.pack(env["GYM_PACK"] ?? "people"), moves = Moves(PlayTests.pack("clips")), all = folk.head.people!, turn = Double(env["GYM_TURN"] ?? "0")!
        let who = (env["GYM_FOLK"] ?? "0,9").split(separator: ",").compactMap { q in Int(q) ?? all.firstIndex { $0.tag == q } }
        write("floor_concrete", [F3(2, 0, -6), F3(26, 0, -6), F3(26, 0, -28), F3(2, 0, -28)], [F3](repeating: F3(0, 1, 0), count: 4), nil, [0, 0, 8, 0, 8, 7, 0, 7], nil, [0, 1, 2, 0, 2, 3])
        for (k, i) in who.enumerated() { let h = all[i]; var pose = Pose(); moves.pose(env["GYM_CLIP"] ?? "idle0", at: 1.3 + Double(k) * 2.1, into: &pose); pose.pelvis = pose.pelvis * h.scale; person(folk, h, pose, V3(12 + Double(k) * 0.8, 0, 16), turn, climbing: env["GYM_CLIMB"] != nil, full: env["GYM_FEW"] == nil, on: PictureTests.outfit(env["GYM_WEAR"] ?? "", k)); carry(moves, env["GYM_CLIP"] ?? "idle0", 1.3 + Double(k) * 2.1, h, V3(12 + Double(k) * 0.8, 0, 16), turn, k); print("who", i, h.tag, h.height) }
        var d = Data(); d.append(contentsOf: withUnsafeBytes(of: count) { Array($0) }); d.append(out); try d.write(to: URL(fileURLWithPath: to + "/scene.bin"))
    }

    /// People in the middle of using things: GYM_USE=object:who:clip:local x:local z:height:facing[:seconds in], one after another, "+" first to share the last object.
    func testUse() throws {
        let env = ProcessInfo.processInfo.environment; guard let to = env["GYM_KIT"] else { return }; let folk = PlayTests.pack("people"), pack = PlayTests.pack("clips"), moves = Moves(pack); var x = 8, last = Placement(x: 0, z: 0, rot: 0, w: 1, d: 1)
        write("floor_concrete", [F3(2, 0, -2), F3(40, 0, -2), F3(40, 0, -30), F3(2, 0, -30)], [F3](repeating: F3(0, 1, 0), count: 4), nil, [0, 0, 12, 0, 12, 9, 0, 9], nil, [0, 1, 2, 0, 2, 3])
        for q in env["GYM_USE"]!.split(separator: ",") { var a = q.split(separator: ":").map(String.init); if a[0] != "+" { let o = PlacedObject(id: x, type: a[0], x: x, z: 9, rot: 0, bought: 0); last = o.place; let (at, turn) = stand(last); let from = PictureTests.from(a[0]); for i in from.head.items![a[0]] ?? from.head.items![a[0] + "0"] ?? [] { write(from, i, at, turn) }; print(a[0], "at", x); x += Int(o.place.w) + 1 }; a += ["1.5"]
            let bare = a[1].hasPrefix("s"), folk = bare ? PlayTests.pack("swim") : folk, h = folk.head.people![Int(a[1].drop { $0 == "s" })!]; var pose = Pose(); let c = moves.clips[a[2]]!, f = Double(a[7])! * c.fps; moves.pose(a[2], at: f, into: &pose); pose.pelvis = pose.pelvis * h.scale; let high = Double(a[5])!, sits = a[2].hasPrefix("sit") || a[2] == "strength2" || a[2] == "desk0" || a[2] == "recover0" || a[2] == "plunge0"; if sits { pose.pelvis.y += high - 0.45 * h.scale }
            let w = last.world(Double(a[3])!, Double(a[4])!), me = V3(w.x, sits ? 0 : high, w.z), yaw = Double(a[6])!; person(folk, h, pose, me, yaw, climbing: true, full: true); let base = Quat(axis: V3.up, angle: -yaw)
            for g in c.held { let i = pack.head.props![g.src]!, o = Int(f) % c.frames * 7, t = g.track.map(Double.init), r = base * Quat(t[o + 3], t[o + 4], t[o + 5], t[o + 6]), at = V3(me.x, me.y, -me.z) + base * (V3(t[o], t[o + 1], t[o + 2]) * h.scale); func v(_ k: V3) -> F3 { F3(Float(k.x), Float(k.y), Float(k.z)) }
                write(pack, i, { p in v(at + r * V3(Double(p.x * g.size[0]), Double(p.y * g.size[1]), Double(p.z * g.size[2]))) }, { n in v(r * V3(Double(n.x), Double(n.y), Double(n.z))) }) } }
        var d = Data(); d.append(contentsOf: withUnsafeBytes(of: count) { Array($0) }); d.append(out); try d.write(to: URL(fileURLWithPath: to + "/scene.bin"))
    }

    private static let kits = ["fitout", "extras", "scans", "gig"].map { PlayTests.pack($0) }
    /// The file a piece of furniture is in.
    static func from(_ id: String) -> Pack { kits.first { $0.head.items![id] != nil } ?? kits[0] }
    /// Everything there's a picture of in the menus, each on its own high up where the shading knows it's a studio. tools/look/shelf.py does the rest.
    func testShelf() throws {
        guard let to = ProcessInfo.processInfo.environment["GYM_SHELF"] else { return }; let up = 500.0, walls = PlayTests.pack("walls"), moulds = Moulds(PlayTests.pack("moulds")), fitout = PlayTests.pack("fitout"), scans = PlayTests.pack("scans"), folk = PlayTests.pack("people"), moves = Moves(PlayTests.pack("clips")); defer { Content.enter("arch") }; var list: [String] = []
        let tints = Content.shared.holdColors.map { (h) -> F3 in let v = UInt32(h.value.dropFirst(), radix: 16)!; func l(_ b: UInt32) -> Float { Float(pow(Double(b & 255) / 255, 2.2)) }; return F3(l(v >> 16), l(v >> 8), l(v)) }
        var lo = V3(1e9, 1e9, 1e9), hi = V3(-1e9, -1e9, -1e9)
        func reach(_ l: [F3]) { for p in l { lo = V3(min(lo.x, Double(p.x)), min(lo.y, Double(p.y)), min(lo.z, Double(p.z))); hi = V3(max(hi.x, Double(p.x)), max(hi.y, Double(p.y)), max(hi.z, Double(p.z))) } }
        func keep(_ name: String) throws { for q in late { q() }; late = []; let dir = to + "/" + name; try FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true); var d = Data(); d.append(contentsOf: withUnsafeBytes(of: count) { Array($0) }); d.append(out); try d.write(to: URL(fileURLWithPath: dir + "/scene.bin")); out = Data(); count = 0; list.append("\(name) \(lo.x) \(lo.y) \(lo.z) \(hi.x) \(hi.y) \(hi.z)"); lo = V3(1e9, 1e9, 1e9); hi = V3(-1e9, -1e9, -1e9) }
        func lift(_ f: @escaping (F3) -> F3) -> (F3) -> F3 { { let q = f($0); return F3(q.x, q.y + Float(up), q.z) } }
        for w in Content.shared.walls {
            Content.enter("local", raised: 1); var g = Gym.start("local", seed: 5, name: "Test"); g.raised = 1; g.unlimited = true; g.grade = 5; g.walls = []; g.objects = []; let s = Sim(g); for u in Content.shared.courses.flatMap(\.gives) { s.gym.unlocks.append(u) }; Content.shared.arch.height = 20; let width = w.widths.contains(4) ? 4 : w.widths[0]
            guard s.build(type: w.id, wall: true, width: width, color: "#e8dcc4", x: 20, z: 18, rot: 0) != nil, var q = s.gym.walls.first else { print("missing", w.id); continue }
            var dice = Dice(11), n = 900; let vols = Volume.arrange(w, width: width, dice: &dice); q.volumes = vols; q.routes = RouteSetter.setWall(w, width: width, volumes: vols, setter: "", skill: 1, day: 0, palette: 11, mix: [2, 3, 2, 1, 1], dice: &dice, id: { n += 1; return n })
            let (a, turn) = stand(Placement(x: 20, z: 18, rot: 0, w: Double(q.width), d: q.frame.depth)), at = lift(a)
            wall(walls, q, moulds.shape(q, tints: tints, small: false, today: 9), at, turn, shadows: false) { reach($0) }
            let pad = Flooring.under(q.type, q.width, seed: 3), spots = pad.p.map(at); reach(spots); write("pad", spots, pad.n.map(turn), pad.c.map { F4($0, 1) }, nil, pad.t, pad.i)
            if w.roped { let all = Hung.fixed(q) + (w.discipline == "autobelay" ? Set(q.routes.map(\.lane)).flatMap { l in Hung.gate(q.frame, q.routes.first { $0.lane == l }!.middle, (Rig.Gate.up, Rig.Gate.up), odd: l & 1 == 1) } : []); for (m, g) in fitout.gather(all, few: false) { var g = g; g.p = g.p.map { F3($0.x, $0.y + Float(up), $0.z) }; write(m, g) }
                for l in Set(q.routes.map(\.lane)) { var g = Shape(), kind = Cord.Kind.red; for c in Hung.idle(q, q.routes.first { $0.lane == l }!) { kind = c.kind; c.tube(into: &g, eye: V3(22, 3, 26)) }; g.p = g.p.map { F3($0.x, $0.y + Float(up), $0.z) }; write(PictureTests.cloth[kind]!, g) } }
            try keep("wall_" + w.id)
        }
        for k in ["wall", "door", "window", "rub"] { let l: [Edge] = [.made(0, 0, 0, .wall), .made(1, 0, 0, k == "wall" ? .wall : k == "window" ? .window : .door), .made(2, 0, 0, .wall)]; if k != "rub" { for j in Joint.up(RoomWork.pieces(l), PlayTests.pack("rooms")) { let p = j.p.map { F3($0.x + 20, $0.y + Float(up), $0.z - 18) }; reach(p); write(j.mat, p, j.n, j.c, j.uv, nil, j.i) }; try keep("shop_part_" + k) } }
        for o in Content.shared.objects { let from = PictureTests.from(o.id), at = lift { F3($0.x + 20, $0.y, $0.z - 18) }
            for q in Oddments.parts(o.id) { let far = q.name.hasSuffix("curtain") ? F3(0.17, 1, 1) : F3(1, 1, 1), to = F3(Float(Double(o.w) - q.at.x), Float(q.at.y), Float(-q.at.z)); for i in from.head.items![q.name]! { write(from, i, { at($0 * far + to) }, { $0 }) } }
            for i in from.head.items![o.id] ?? [] { let m = from.head.meshes[i]; write(from, i, at, { $0 }); if m.mat != "contact" { reach(from.points(m).map(at)) } }
            if hi.x < lo.x { print("missing", o.id) } else { try keep("shop_" + o.id) } }
        for (i, h) in folk.head.people!.enumerated() { var pose = Pose(); moves.pose("idle0", at: 1.3 + Double(i) * 2.1, into: &pose); pose.pelvis = pose.pelvis * h.scale; let (P, _) = person(folk, h, pose, V3(20, up, 18), 0, climbing: false, full: true), top = P.max { $0.y < $1.y }!; reach([F3(Float(top.x), Float(top.y), Float(top.z))]); print("face", i, h.tag, h.height, top.y - up); try keep("face_\(i)") }
        try list.joined(separator: "\n").write(toFile: to + "/list.txt", atomically: true, encoding: .utf8)
    }

    /// Cloth, straps and ropes: a shape with its own colours and places on a picture.
    private func write(_ m: String, _ s: Shape, _ at: ((F3) -> F3)? = nil, _ turn: ((F3) -> F3)? = nil) { if s.i.isEmpty { return }; write(m, at.map { s.p.map($0) } ?? s.p, turn.map { s.n.map($0) } ?? s.n, s.c.map { F4($0, 1) }, s.t, nil, s.i) }
    static let cloth: [Cord.Kind: String] = [.red: "f_cordred", .blue: "f_cordblue", .tape: "f_cordtape"]
    private func ropes(_ all: [Cord], _ eye: V3) { for k in Cord.Kind.allCases { var s = Shape(); for c in all where c.kind == k { c.tube(into: &s, eye: eye) }; write(PictureTests.cloth[k]!, s) } }
    private static var cut: [Int: Harness] = [:]
    private func harness(_ folk: Pack, _ who: Int, _ P: [V3], _ Q: [Quat]) {
        let h = folk.head.people![who], g = PictureTests.cut[who] ?? Harness(folk, h, kit: who); PictureTests.cut[who] = g; let rest = h.joints.map { V3($0[0], $0[1], $0[2]) }; var s = g.shape
        for i in s.p.indices { let v = V3(Double(s.p[i].x), Double(s.p[i].y), Double(s.p[i].z)), n = V3(Double(s.n[i].x), Double(s.n[i].y), Double(s.n[i].z)); var a = V3(), d = V3(); for k in 0..<4 { let w = Double(g.weights[i][k]), b = Int(g.bones[i][k]); if w == 0 { continue }; a += (P[b] + Q[b] * (v - rest[b])) * w; d += (Q[b] * n) * w }; s.p[i] = F3(Float(a.x), Float(a.y), Float(a.z)); s.n[i] = F3(Float(d.unit.x), Float(d.unit.y), Float(d.unit.z)) }; write("f_canvas", s)
    }
    /// Walls with ropes on them and somebody partway through something on each. GYM_STAGE=wall:width:phase:height:body,...
    func testRopes() throws {
        let env = ProcessInfo.processInfo.environment; guard let to = env["GYM_ROPE"] else { return }; let folk = PlayTests.pack("people"), walls = PlayTests.pack("walls"), kit = PlayTests.pack("fitout"), moulds = Moulds(PlayTests.pack("moulds")); var d = Dice(5), x = 8, crowd: [[Float]] = []
        let tints = Content.shared.holdColors.map { (h) -> F3 in let v = UInt32(h.value.dropFirst(), radix: 16)!; func l(_ b: UInt32) -> Float { Float(pow(Double(b & 255) / 255, 2.2)) }; return F3(l(v >> 16), l(v >> 8), l(v)) }
        write("floor_concrete", [F3(2, 0, -2), F3(40, 0, -2), F3(40, 0, -30), F3(2, 0, -30)], [F3](repeating: F3(0, 1, 0), count: 4), nil, [0, 0, 12, 0, 12, 9, 0, 9], nil, [0, 1, 2, 0, 2, 3])
        for q in (env["GYM_STAGE"] ?? "l_lead:8:clip:2:0").split(separator: ",") { var a = q.split(separator: ":").map(String.init); let part = a[0].split(separator: "@").map(String.init); a[0] = part[0]; let W = Int(a[1])!, def = Content.wall(a[0]), who = Int(a[4])!; var w = PlacedWall(id: x, type: def.id, x: x, z: 9, rot: 0, width: W, color: "#e8dcc4", bought: 0), id = 0; w.lean = part.count > 1 ? Double(part[1]) : nil; w.volumes = Volume.arrange(def, width: W, dice: &d); w.routes = RouteSetter.setWall(def, width: W, volumes: w.volumes ?? [], setter: "", skill: 1, day: 0, palette: 11, mix: [2, 2, 2, 1, 1], dice: &d, id: { id += 1; return id })
            let f = w.frame, (at, turn) = stand(Placement(x: Double(w.x), z: Double(w.z), rot: 0, w: Double(W), d: f.depth)); let pad = Flooring.under(w.type, W, seed: 3); write("pad", pad.p.map(at), pad.n.map(turn), pad.c.map { F4($0, 1) }, nil, pad.t, pad.i); wall(walls, w, moulds.shape(w, tints: tints, today: 9), at, turn, bare: true); let land = def.drop.map { LandingWork(f, $0) }
            if def.roped { for (m, s) in kit.gather(Hung.fixed(w), few: false) { write(m, s) } }
            // act it out until the moment that was asked for
            let r = w.routes[min(w.routes.count - 1, Int(env["GYM_ROUTE"] ?? "1")!)], c = Climb(wall: w, route: r, ability: 30), climber = Agent(id: 1, name: "A", look: "", x: 0, z: 0), mate = Agent(id: 2, name: "B", look: "", x: 0, z: 0), high = Double(a[3])!, h1 = folk.head.people![who], w2 = (who + 9) % 18, h2 = folk.head.people![w2], p = ClimbPose(Body(h1), c, seed: 4), hold = BelayPose(Body(h2), seed: 3), work = RopeWork()
            climber.climb = c; let auto = c.kind == .auto || c.kind == .free; if !auto { mate.belays = c }; c.climber = 1; c.go(c.kind == .free ? .chalkup : auto ? .clipin : .tiein, auto ? 6 : 8); let u = clamp(r.middle + 0.62, 0.35, Double(W) - 0.3), me = f.stand(u, f.front(u) + (c.kind == .lead ? 1.5 : 1.15)); mate.x = me.x; mate.y = me.y; mate.z = me.z; mate.yaw = f.facing; var t = 0.0, o = p.pose(0, 0.02), g = Pose(), hit = false, spent = 0.0, k1 = Harness(folk, h1, kit: who).front, k2 = Harness(folk, h2, kit: w2).front, frames = 0, through = 0.0, worst = "", deep = 0
            while t < 300 && !hit { t += 1.0 / 60; c.tick(1.0 / 60, chalk: false, &d); if c.over { break }; o = p.pose(t, 1.0 / 60); let A = Posed(h1, o.pose, at: o.root, yaw: o.yaw, front: k1); land?.step(1.0 / 60, c.drops ? [(1, f.inside(A.p[1]))] : []); if !auto { g = hold.pose(c, hip: A.p[1], me: me, yaw: f.facing, t, 1.0 / 60) }; let B = Posed(h2, g, at: me, yaw: f.facing, front: k2), one = RopeWork.Body(A, climbing: !c.phase.grounded, hand: p.ropeHand, axes: p.axes ? p.swing : nil, lid: def.ice ? folk.lid(h1) : nil), two = RopeWork.Body(B, climbing: false, hand: 0)
                if env["GYM_SAY"] != nil && frames % 30 == 0 { print("say", c.phase, c.step, String(format: "%.2f %.2f miss %.3f", A.p[1].y, c.t, p.miss)) }
                var now = 0.0, spot = ""; let t0 = Date(); work.update([climber, mate], { $0.id == 1 ? one : two }, dt: 1.0 / 60); spent += Date().timeIntervalSince(t0); frames += 1
                for s in [one.solid, two.solid] { for b in s.bars where b.core { for k in work.cords.prefix(1) { for (n, v) in k.pts.enumerated().dropFirst(4) { let e = b.b - b.a, y = clamp((v - b.a).dot(e) / e.dot(e), 0, 1), l = b.r - (v - b.a - e * y).length; if l > now { now = l; spot = "point \(n) of \(k.pts.count)" } } } } }; if now > 0.02 { deep += 1 }; if now > through { through = now; worst = "\(c.phase) \(String(format: "%.2f of %.2f", c.t, c.dur)) hand \(p.ropeHand) \(spot)" }
                hit = a[2] == "drop" && c.drops && c.t >= high || "\(c.phase)" == a[2] && A.p[1].y >= high && c.t > c.dur * (Double(env["GYM_WHEN"] ?? "0.5")!) || a[2] == "lower" && c.phase == .lower && A.p[1].y < high }
            print(a[0], c.phase, "frames", frames, "ropes take", String(format: "%.3f", spent / Double(max(1, frames)) * 1000), "ms, deepest into anybody", String(format: "%.3f", through), "in", worst, "frames over 2 cm", deep, "loops", k1, k2, "hip", chestOf(o.root)); let eye = V3(16, 2, 14)
            if let l = land { landing(w, l, at, turn) }
            for lane in Set(w.routes.map(\.lane)) where def.roped && !work.busy.contains("\(w.id)/\(lane)") { let r = w.routes.first { $0.lane == lane }!; ropes(Hung.idle(w, r), eye); if auto { for (m, s) in kit.gather(Hung.gate(f, r.middle, (Rig.Gate.up, Rig.Gate.up), odd: lane & 1 == 1) + [Hung("gear_krab", Hung.idle(w, r)[0].pts[0], right: f.turned(V3(1, 0, 0)), up: .up, out: f.turned(V3(0, 0, 1)))], few: false) { write(m, s) } } }
            ropes(work.cords, eye); for (m, s) in kit.gather(Array(work.gear.values), few: false) { write(m, s) }
            for (k, h, ps, pl, y, up) in [(who, h1, o.pose, o.root, o.yaw, true)] + (auto ? [] : [(w2, h2, g, me, f.facing, false)]) { let (P, Q) = person(folk, h, ps, pl, y, climbing: up, full: true); if def.roped { harness(folk, k, P, Q) }; let c = P[1] + Q[1] * V3(0, 0.45, 0); crowd.append([Float(P[1].x), Float(up ? P[1].y : 0.5), Float(-P[1].z), 0.2, Float(c.x), Float(c.y), Float(-c.z), 0]); print("  at", P[1].x, P[1].y, -P[1].z) }
            x += W + 1 }
        do { let s = Lid.sheet(); write("lid", s.p, s.p.map { _ in F3(0, 1, 0) }, nil, nil, nil, s.i) }
        for q in late { q() }; late = []; var all = Data(); all.append(contentsOf: withUnsafeBytes(of: count) { Array($0) }); all.append(out); try all.write(to: URL(fileURLWithPath: to + "/scene.bin"))
    }
    /// One joint after another, the way the phone hangs them.
    private struct Hang { var x = F3(1, 0, 0), y = F3(0, 1, 0), z = F3(0, 0, 1), at = F3()
        func p(_ v: F3) -> F3 { x * v.x + y * v.y + z * v.z + at }; func n(_ v: F3) -> F3 { x * v.x + y * v.y + z * v.z }
        /// SceneKit turns about z first, then y, then x.
        func on(_ a: F3, _ e: (Double, Double, Double) = (0, 0, 0), _ k: Float = 1) -> Hang {
            func r(_ v: F3) -> F3 { let cz = Float(cos(e.2)), sz = Float(sin(e.2)), cy = Float(cos(e.1)), sy = Float(sin(e.1)), cx = Float(cos(e.0)), sx = Float(sin(e.0)); var q = F3(v.x * cz - v.y * sz, v.x * sz + v.y * cz, v.z); q = F3(q.x * cy + q.z * sy, q.y, -q.x * sy + q.z * cy); return F3(q.x, q.y * cx - q.z * sx, q.y * sx + q.z * cx) }
            return Hang(x: n(r(F3(1, 0, 0))) * k, y: n(r(F3(0, 1, 0))) * k, z: n(r(F3(0, 0, 1))) * k, at: p(a)) } }
    private func pets() {
        let k = PlayTests.pack("extras"); func draw(_ s: String, _ h: Hang) { for i in k.head.items![s] ?? [] { write(k, i, { h.p($0) }, { h.n($0) }) } }; func neg(_ v: V3) -> F3 { F3(Float(-v.x), Float(v.y), Float(-v.z)) }
        for j in 0..<2 {
            let w = PigeonFlight(V3(14 + Double(j) * 0.9, 0, 22)); var q = Pigeon(at: V3(14 + Double(j) * 0.9, 0, 22), until: 0), t = 0.0; while t < 4 { t += 1.0 / 60; w.step(1.0 / 60, q) }; if j == 1 { q.n = 2; q.at = V3(18, 3, 20); for _ in 0..<44 { w.step(1.0 / 60, q) } }
            let l = w.look, n = Hang().on(F3(Float(l.at.x), Float(l.at.y), Float(-l.at.z)), (-l.tip, -l.yaw, -l.lean), Float(PigeonFlight.size)); print("pigeon", l); draw("pigeon~body", n); draw("pigeon~head", n.on(neg(PigeonFlight.neck + V3(0, 0, l.poke)), (-l.nod, l.turn, 0)))
            for i in 0..<2 { let a = PigeonFlight.shoulder, s = i == 0 ? 1.0 : -1.0; var h = n.on(neg(V3(a.x * s, a.y, a.z)), (0, 0, -s * l.wing)); h.y = h.y * Float(l.spread); draw("pigeon~wing\(i)", h) }
        }
        for (j, stop) in [2.3, 30.0].enumerated() {
            let l = LambWalk(10, 20); var t = 0.0; while t < stop { t += 1.0 / 60; let x = 10 + Double(j) * 2.2 + min(t, 2.6) * 1.0; _ = l.step(1.0 / 60, lead: V3(x, 0, 20 + t * 0.02), climbing: false, floor: { _, _ in 0 }) }
            let q = l.look, n = Hang().on(F3(Float(15 + Double(j) * 1.3), 0, -18), (0, -0.7, 0)), b = n.on(F3(0, Float(q.drop), 0), (q.tip, 0, 0)), h = b.on(neg(LambWalk.neck), (-q.nod, q.turn, q.tilt)); print("lamb", q); draw("lamb~body", b); draw("lamb~head", h); draw("lamb~tail", b.on(neg(LambWalk.tail), (0, 0, q.wag)))
            draw("lamb~ear0", h.on(neg(LambWalk.ear), (0, 0, -q.ears[0]))); draw("lamb~ear1", h.on(neg(V3(-LambWalk.ear.x, LambWalk.ear.y, LambWalk.ear.z)), (0, 0, q.ears[1])))
            for i in 0..<4 { let a = b.on(neg(LambWalk.hips[i]), (-q.hips[i] - q.tip, 0, 0)); draw("lamb~thigh", a); draw("lamb~shin", a.on(F3(0, Float(-LambWalk.knee), 0), (-q.knees[i], 0, 0))) }
        }
        for j in 0..<3 {
            let w = PenguinWalk(8, 5); var t = 0.0; while t < 200 { t += 1.0 / 60; w.step(1.0 / 60, []); if j == 1 && w.look.rock > 0.12 || j == 2 && w.look.lie > 1.3 || j == 0 && t > 0.5 { break } }
            let q = w.look, n = Hang().on(F3(Float(14.8 + Double(j) * 1.1), Float(q.at.y), -20), (0, -0.5, 0), 1.1), b = n.on(F3(0, Float(q.rise), 0), (-q.lie, 0, q.rock)); print("penguin", q); draw("penguin~body", b); draw("penguin~wing0", b.on(neg(PenguinWalk.shoulder), (0, 0, -q.wings[0]))); draw("penguin~wing1", b.on(neg(V3(-PenguinWalk.shoulder.x, PenguinWalk.shoulder.y, 0)), (0, 0, q.wings[1])))
            for i in 0..<2 { draw("penguin~foot", n.on(neg(q.feet[i]), (-q.toes, 0, 0))) }
        }
        draw("leak~puddle", Hang().on(F3(18.4, 0, -20), (0, 0, 0), 1.1)); draw("leak~bucket", Hang().on(F3(18.4, 0, -20))); draw("gym_cat~cat", Hang().on(F3(19.6, 0, -20)))
    }
    private func chestOf(_ v: V3) -> String { String(format: "%.2f %.2f %.2f", v.x, v.y, v.z) }

    /// Start a disaster and let it run: GYM_TROUBLE="holds 30", how many seconds in to look.
    private func setOff(_ s: Sim, _ q: String) {
        let a = q.split(separator: " "), d = Disaster(rawValue: String(a[0]))!; s.gym.money = 90000; print("trouble", s.setOff(d) ?? "started"); var t = 0.0; while t < Double(a[1])! { s.tick(0.034); t += 0.034; if let r = s.trouble?.rex { if "\(r.act)" != seen { seen = "\(r.act)"; print("act", (t * 10).rounded() / 10, r.stage, seen) }; show.update(s, r, 0.034) { id in s.agents.first { $0.id == id }.map { V3($0.x, $0.y + 1.05, $0.z) } } }; if a.count > 2, s.crisis != nil { s.pick(Int(a[2])!) } }
        if let T = s.trouble { print("at", T.note, T.x, T.z, "crew", T.crew.count, "runners", T.runners.filter { $0.at == .run }.count, "clouds", T.clouds.filter { $0.k > 0.5 }.count) }; for a in s.agents where a.part != nil || !a.flight.isEmpty { print("who", a.name, a.part ?? "", a.clip, a.x, a.z) }
    }
    private func trouble(_ s: Sim, _ q: String, _ moulds: Moulds) {
        let c = Calamity(moulds), k = PlayTests.pack("extras"); _ = c.fresh(s, 3.3); func sheet(_ m: String, _ q: Calamity.Sheet) { if !q.i.isEmpty { write(m, q.p, q.n, q.c.map { F4($0, 1) }, q.uv, nil, q.i) } }
        for z in Calamity.cones(s) { for i in k.head.items!["cone"]! { let p = k.head.meshes[i]; if p.mat != "contact" { write(k, i, { $0 + F3(Float(z.x) - 0.5, Float(z.y), Float(-z.z) + 0.5) }, { $0 }) } } }
        guard let T = s.trouble else { return }; beast(s, T); if let h = c.run(T.runners) { print("herd", h.p.count, h.i.count / 3); let t0 = Date(); for _ in 0..<20 { _ = c.run(T.runners) }; print("each time", Date().timeIntervalSince(t0) / 20); hold(h) }; if let h = c.debris(T.twister) { hold(h) }
        late.append { [self] in if let w = T.twister { let day = F3(1, 1, 1); sheet("streaks", c.funnel(w, inner: true, hour: day)); sheet("streaks", c.funnel(w, inner: false, hour: day)) }; let l = c.smell(T.clouds, hour: F3(1, 1, 1)); sheet("haze", l.haze) }; let l = c.smell(T.clouds, hour: F3(1, 1, 1)); sheet("stink", l.lines)
    }
    private static let stars = PlayTests.pack("stars"); private var rig: GigRig?
    /// Put something on and let it run: GYM_NIGHT="pop_act songs 20 woodworker", which night, which part of it, how long into that and who.
    private func night(_ s: Sim, _ q: String) {
        let a = q.split(separator: " ").map(String.init), d = NightDef.find(a[0])!; s.gym.money = 400000; s.gym.unlimited = true; for c in Content.shared.courses { s.gym.unlocks += c.gives }; for g in Content.shared.grades { s.gym.unlocks += g.gives }; s.gym.grade = 5; s.nextAct = a.count > 3 ? a[3] : nil; while s.gym.minute > d.starts - 70 { s.tick(0.05) }; print("night", s.book(d, day: s.gym.day) ?? "booked"); var t = 0.0, got = false
        while t < Double(a[2])!, s.gym.minute < 1330 { s.tick(1.0 / 30); if s.show?.phase == a[1] { got = true }; if got { t += 1.0 / 30 }; if let S = s.show { if rig == nil { rig = GigRig(S, s) }; rig!.step(S, s, 1.0 / 30, calm: false) { id in s.agents.first { $0.id == id }.map { V3($0.x, $0.y + 1.25, $0.z) } } } }
        if let S = s.show, let v = S.venue { print("stage", v.x, v.z, v.facing, S.phase, S.song, "at", s.gym.minute, "sides", S.sides) }
    }
    private func stage(_ s: Sim) {
        guard let r = rig else { return }; let k = PlayTests.pack("gig"); for p in r.pieces where p.size > 0.01 { for i in k.head.items!["gig~" + p.item] ?? [] { func v(_ q: V3) -> F3 { F3(Float(q.x), Float(q.y), Float(q.z)) }; write(k, i, { q in v(p.at + p.turn * (V3(Double(q.x), Double(q.y) * p.tall, Double(q.z)) * p.size)) }, { q in v(p.turn * V3(Double(q.x), Double(q.y), Double(q.z))) }) } }; write("bunting", r.bunting)
        late.append { [self] in for (n, q) in [("glint", r.pools), ("beam", r.haze)] { write(n, q.p, q.n, q.c.map { c in let m = max(1e-4, c.max()); return F4(c / m, min(1, m)) }, q.t, nil, q.i) } }
    }
    private var show = LizardShow(), seen = ""
    /// The T. rex, and whatever the people who've come for it brought along.
    private func beast(_ s: Sim, _ T: Trouble) {
        guard let r = T.rex else { return }; let k = PlayTests.pack("lizard"), B = show.rig.bones, R = LizardRig.spots.map { V3($0.x, $0.y, -$0.z) }; func f(_ v: V3) -> F3 { F3(Float(v.x), Float(v.y), Float(v.z)) }; func d(_ v: F3) -> V3 { V3(Double(v.x), Double(v.y), Double(v.z)) }
        for i in k.head.items!["lizard"]! { let m = k.head.meshes[i], v = k.points(m), nn = k.normals(m), bi = k.numbers(m.bi!, m.n * 4, UInt8.self), bw = k.numbers(m.bw!, m.n * 4, UInt8.self); var p = v, n = nn
            for j in 0..<m.n { var q = V3(), e = V3(), all = 0.0; for l in 0..<4 { let w = Double(bw[4 * j + l]); if w == 0 { continue }; let b = Int(bi[4 * j + l]); all += w; q += (B[b].at + B[b].turn * ((d(v[j]) - R[b]) * B[b].size)) * w; e += (B[b].turn * d(nn[j])) * w }; p[j] = f(q / max(1, all)); n[j] = f(e.unit) }
            write(m.mat, p, n, k.colours(m), m.uv.map { k.numbers($0, m.n * 2, Float.self) }, nil, k.triangles(m)) }
        func thing(_ n: String, _ s: LizardShow.Spot?) { guard let q = s?.phone, let z = s?.size else { return }; for i in k.head.items![n]! { write(k, i, { f(q.at + q.turn * (d($0) * z)) }, { f(q.turn * d($0)) }) } }
        thing("lorry", show.lorry); thing("lorry_ramp", show.ramp); show.wheels.forEach { thing("lorry_wheel", $0) }; (show.darts + show.flying).forEach { thing("dart", $0) }; let c = show.cords(); if !c.i.isEmpty { write("cord", c.p, c.n, nil, c.uv, nil, c.i) }
        print("rex", r.stage, r.act, r.x, r.z, "yaw", r.yaw, "eaten", r.eaten, "ropes", show.ropes.count, "lorry", r.lorry?.x ?? 0, r.lorry?.z ?? 0)
    }
    private func hold(_ h: Shape) { let none = [Float](repeating: 0, count: h.t.count); write("hold", h.p, h.n, h.c.map { F4($0, 1) }, none, [h.t, none, none], h.i) }

    /// More walls and furniture, for a look at a gym that's been played for a while: type:x:z:rot[:width], ...
    private func extra(_ s: Sim, _ list: String) { for q in list.split(separator: ",") { let a = q.split(separator: ":").map(String.init), wall = a.count > 4, x = Int(a[1])!, z = Int(a[2])!, r = Int(a[3])!; s.gym.unlimited = true; for u in Content.shared.courses.flatMap(\.gives) where !s.gym.unlocks.contains(u) { s.gym.unlocks.append(u) }; s.gym.grade = 3; let id = s.build(type: a[0], wall: wall, width: wall ? Int(a[4])! : 0, color: wall ? "#e8dcc4" : "", x: x, z: z, rot: r); print("built", a[0], id ?? -1, s.gym.objection(type: a[0], wall: wall, width: wall ? Int(a[4])! : 0, x: x, z: z, rot: r) ?? "") } }
    /// Ready-made rooms, floors and land: room:id:x:z:rot, floor:kind:x0:z0:x1:z1, wall|door|window|rub:x0:z0:x1:z1, land:n
    private func decorate(_ s: Sim, _ list: String) { s.gym.unlimited = true; for u in Content.shared.courses.flatMap(\.gives) where !s.gym.unlocks.contains(u) { s.gym.unlocks.append(u) }; s.gym.grade = 5
        for q in list.split(separator: ",") { let a = q.split(separator: ":").map(String.init), n = a.compactMap(Int.init); switch a[0] {
            case "room": let r = Content.shared.rooms.first { $0.id == a[1] }!, l = s.gym.lay(r, x: Double(n[0]), z: Double(n[1]), rot: n[2]); print("room", a[1], l.x, l.z, s.place(l, name: r.name) ?? "built")
            case "floor": print("floor", s.lay(a[1], x0: n[0], z0: n[1], x1: n[2], z1: n[3]) ?? "laid")
            case "land": print("land", s.extend(n[0]))
            default: let k = Part(rawValue: a[0])!; print(a[0], s.draw(Edge.line((Double(n[0]), Double(n[1])), (Double(n[2]), Double(n[3])), k), k) ?? "drawn") } } }
    private func inside(_ g: Gym) { let k = PlayTests.pack("rooms"), f = RoomWork.floors(g); for (n, q) in f.sheets { write("r_" + n, q) }; write("f_metal", f.trim)
        for q in RoomWork.pieces(g.parts) { let to = F3(Float(q.x), 0, Float(-q.z)); for i in k.head.items![q.item]! { write(k, i, { v in (q.along ? v : F3(v.z, v.y, -v.x)) + to }, { v in q.along ? v : F3(v.z, v.y, -v.x) }) } } }
    func testPicture() throws {
        guard let to = ProcessInfo.processInfo.environment["GYM_LOOK"] else { return }; let env = ProcessInfo.processInfo.environment, minute = Double(env["GYM_MINUTE"] ?? "") ?? 1080
        let place = env["GYM_PLACE"] ?? "arch", tall = Int(env["GYM_RAISED"] ?? "0")!; defer { Content.enter("arch") }; Content.enter(place, raised: tall); let shell = Content.shell(place).map { PlayTests.pack($0) }
        let arch = PlayTests.pack(place), fitout = PlayTests.pack("fitout"), scans = PlayTests.pack("scans"), walls = PlayTests.pack("walls"), folk = PlayTests.pack("people"), clips = PlayTests.pack("clips"), moves = Moves(clips), s = Sim(place == "arch" ? Gym.arch(seed: 3, name: "Test") : { var g = Gym.start(place, seed: 3, name: "Test"); g.raised = tall; return g }())
        if place == "arch" { for (t, x, z, r) in [("sofa", 12, 25, 0), ("fountain", 21, 26, 0), ("plant", 11, 18, 0), ("tree", 12, 18, 0), ("planter", 13, 26, 0), ("vending", 22, 16, 0)] { for q in [r, 1, 2, 3] where s.gym.objection(type: t, wall: false, width: 0, x: x, z: z, rot: q) == nil { s.gym.objects.append(PlacedObject(id: s.gym.id(), type: t, x: x, z: z, rot: q, bought: -1)); break } } } else { extra(s, env["GYM_EXTRA"] ?? "") }
        while s.gym.minute < minute || s.agents.filter({ $0.climb != nil }).count < 3 && s.gym.minute < minute + 60 { s.tick(0.034) }
        if let q = env["GYM_TROUBLE"] { setOff(s, q) }
        if let q = env["GYM_NIGHT"] { night(s, q) }
        if let q = env["GYM_ROOMS"] { decorate(s, q) }; let more = Annex(), skip: Set<String> = ["hull", "sunbeams", "wash"]
        func solid(_ k: Pack, _ i: Int, _ mask: Int) { let m = k.head.meshes[i], h = more.through(m); if h.isEmpty { write(k, i, mask: mask); return }; if m.k3 != nil || m.k2 != nil { write(k, i, mask: mask, keep: { v in !h.contains { b in Double(v.x) > b.lo.x && Double(v.x) < b.hi.x && Double(v.y) > b.lo.y && Double(v.y) < b.hi.y && Double(-v.z) > b.lo.z && Double(-v.z) < b.hi.z } }); return }; let c = Cut(k, m, h); write(m.mat, c.p, c.n, c.c, c.uv, nil, c.i, mask: mask) }
        for f in arch.head.fixed! where !skip.contains(arch.head.meshes[f.mesh].mat) { solid(arch, f.mesh, f.mask & 0xffff) }
        if let k = shell { for f in k.head.fixed! where (f.tall ?? tall) == tall { solid(k, f.mesh, f.mask & 0xffff) } }
        let rooms = PlayTests.pack("rooms"); for q in more.pieces where !q.item.contains("roof") { let c = Float(cos(q.turn)), n = Float(sin(q.turn)), to = F3(Float(q.x), 0, Float(-q.z)); func r(_ v: F3) -> F3 { F3(v.x * c + v.z * n, v.y, -v.x * n + v.z * c) }; for i in rooms.head.items![q.item]! { write(rooms, i, mask: q.mask, { r($0) + to }, r) } }
        write("floor_concrete", more.floor); write("slabEdge", more.rim); print("annex", more.pieces.count, "holes", more.holes.count)
        let look = (env["GYM_EYE"] ?? "16 20 8").split(separator: " ").compactMap { Double($0) }, eye = V3(look[0], look[2], look[1])
        for p in arch.head.places! where !skip.contains(arch.head.meshes[p.mesh].mat) && !more.clears(Double(p.at[12]), Double(p.at[14])) { let a = p.at, X = F3(a[0], a[1], -a[2]), Y = F3(a[4], a[5], -a[6]), Z = F3(-a[8], -a[9], a[10]), T = F3(a[12], a[13], -a[14]); func turn(_ v: F3) -> F3 { X * v.x + Y * v.y + Z * v.z }; let ex = Double(T.x) - eye.x, ez = Double(-T.z) - eye.z, d: Double = (ex * ex + ez * ez + eye.y * eye.y).squareRoot(); write(arch, p.mesh, mask: p.mask & 0xffff, second: d >= Town.leaves.0 && d < Town.leaves.1, full: d < Town.leaves.0, { turn($0) + T }, turn) }
        // out of doors
        let town = PlayTests.pack("town"), all0 = arch.head.town ?? []
        let l = Town.pools(all0); write(l.mat, l.p, l.n, l.c, l.uv, nil, l.i)
        for j in Town.joined(all0.filter { $0.still == true }, town) { write(j.mat, j.p, j.n, j.c, j.uv, nil, j.i, mask: j.mask) }
        for s in all0 where s.still != true { let (at, turn) = Town.stand(s), dx = s.at[0] - eye.x, dz = s.at[2] - eye.z, near = (dx * dx + dz * dz + eye.y * eye.y * 0.6).squareRoot() < Town.close(s.i); for i in town.head.items![near ? s.i : s.i + "~"] ?? [] { let m = town.head.meshes[i]; write(m.mat, town.points(m).map(at), town.normals(m).map(turn), Town.colours(m, town, tint: s.tint), m.uv.map { town.numbers($0, m.n * 2, Float.self) }, nil, town.triangles(m), mask: s.mask ?? 0xffff) } }
        let tints = Content.shared.holdColors.map { (h) -> F3 in let v = UInt32(h.value.dropFirst(), radix: 16)!; func l(_ b: UInt32) -> Float { Float(pow(Double(b & 255) / 255, 2.2)) }; return F3(l(v >> 16), l(v >> 8), l(v)) }, moulds = Moulds(PlayTests.pack("moulds"))
        for w in s.gym.walls { let (at, turn) = stand(Placement(x: Double(w.x), z: Double(w.z), rot: w.rot, w: Double(w.width), d: w.frame.depth)); let pad = Flooring.under(w.type, w.width, seed: w.width * 5 + w.type.count); write("pad", pad.p.map(at), pad.n.map(turn), pad.c.map { F4($0, 1) }, nil, pad.t, pad.i); let h = moulds.shape(w, tints: tints, small: env["GYM_FAR"] != nil, today: 9); print(w.type, "holds", (h?.i.count ?? 0) / 3, "triangles"); wall(walls, w, h, at, turn); if let b = w.holes() { let none = [Float](repeating: 0, count: b.t.count); write("ply", b.p.map(at), b.n.map(turn), b.c.map { F4($0, 1) }, none, nil, b.i) } }
        if env["GYM_PETS"] != nil { pets() }; if let q = env["GYM_TROUBLE"] { trouble(s, q, moulds) }; stage(s); if env["GYM_OPENING"] != nil { let o = GigRig.opening(); write("bunting", o.flags); write("balloon", o.balloons) }
        if env["GYM_PARTY"] != nil { let b = Gym.bounds, at = V3((b.x0 + b.x1) / 2, Sparkle.drop(1), (b.z0 + b.z1) / 2), k = PlayTests.pack("extras"); for i in k.head.items!["mirrorball~ball"]! { write(k, i, { $0 * 1.5 + F3(Float(at.x), Float(at.y), Float(-at.z)) }, { $0 }) }; late.append { [self] in let t = Date(), q = Sparkle.spots(s.gym, at, turn: 0.4, glow: 1); print("lights", q.p.count / 4, Date().timeIntervalSince(t)); write("glint", q.p, q.n, q.c.map { F4($0, 1) }, q.t, nil, q.i) }; s.hideGold(); s.sendPigeon()
            if let g = s.gold { let z = g.out, x = V3.up.cross(z).unit, y = z.cross(x); print("gold", g.at); for i in k.head.items!["gold~hold"]! { write(k, i, { v in let q = g.at + (x * Double(-v.x) + y * Double(v.y) + z * Double(-v.z)) * 1.3; return F3(Float(q.x), Float(q.y), Float(-q.z)) }, { v in let q = x * Double(-v.x) + y * Double(v.y) + z * Double(-v.z); return F3(Float(q.x), Float(q.y), Float(-q.z)) }) } }; if let p = s.pigeon { print("perch", p.at) } }
        inside(s.gym)
        for (i, id) in (env["GYM_BRANDS"] ?? "").split(separator: ",").enumerated() { s.gym.life.deals.append(Deal(brand: String(id), since: i, until: 99, pay: 1)) }
        for (id, b) in s.gym.banners { let w = s.gym.walls.first { $0.id == id }!, (at, turn) = stand(Placement(x: Double(w.x), z: Double(w.z), rot: w.rot, w: Double(w.width), d: w.frame.depth)), q = Banner.build(w, b.id, room: Content.shared.arch.height); write("f_oak", q.frame, at, turn); for f in q.faces { write(f.picture, f.shape, at, turn) } }
        for o in s.gym.objects { let (at, turn) = stand(o.place); let from = PictureTests.from(o.type); for i in from.head.items![o.type] ?? [] { write(from, i, at, turn) }
            for q in Oddments.parts(o.type) { let far = q.name.hasSuffix("curtain") ? F3(0.17, 1, 1) : F3(1, 1, 1), to = F3(Float(Double(o.def.w) - q.at.x), Float(q.at.y), Float(-q.at.z)); for i in from.head.items![q.name]! { write(from, i, { at($0 * far + to) }, turn) } } }
        // people
        var crowd: [[Float]] = []; var tags: [String: [Int]] = [:]; for (i, h) in folk.head.people!.enumerated() { tags[h.tag, default: []].append(i) }
        var bodies: [Int: RopeWork.Body] = [:]; func front(_ i: Int) -> Double { Harness(folk, folk.head.people![i], kit: i).front }
        let main = folk; for a in s.agents {
            let look = a.look, usual: Int; if let q = look.firstIndex(of: "/") { let l = tags[String(look[..<q])] ?? tags["reception"]!; usual = l[(Int(look[look.index(after: q)...]) ?? 0) % l.count] } else if let l = tags[look] { usual = l[0] } else { let w = String(look.prefix { $0.isLetter }), l = tags[w] ?? tags["man"]!; usual = l[(Int(look.dropFirst(w.count)) ?? 0) % l.count] }
            let stars = PictureTests.stars, star = stars.head.people!.firstIndex { $0.tag == look }, folk = star == nil ? main : stars, who = star ?? usual, h = folk.head.people![who], m = folk.head.meshes[h.mesh], seed = Double(a.id % 97) + 0.31; var pose = Pose(), place = V3(a.x, a.y, a.z), yaw = a.yaw
            if let c = a.climb { let p = ClimbPose(Body(h), c, seed: Int(seed)); var r = p.pose(s.time - 0.5, 0.02); for k in 0..<25 { r = p.pose(s.time - 0.48 + Double(k) * 0.02, 0.02) }; pose = r.pose; place = r.root; yaw = r.yaw; bodies[a.id] = RopeWork.Body(Posed(h, pose, at: place, yaw: yaw, front: front(who)), climbing: !c.phase.grounded, hand: p.ropeHand, axes: p.axes ? p.swing : nil, lid: c.frame.def.ice ? folk.lid(h) : nil) }
            else if let c = a.belays, a.speed < 0.05 { let up = s.agents.first { $0.climb === c }, p = BelayPose(Body(h), seed: Int(seed)); for k in 0..<25 { pose = p.pose(c, hip: V3(up?.x ?? a.x, (up?.climb == nil ? 1 : max(1, c.rope)), up?.z ?? a.z), me: V3(a.x, a.y, a.z), yaw: yaw, s.time - 0.48 + Double(k) * 0.02, 0.02) }; bodies[a.id] = RopeWork.Body(Posed(h, pose, at: place, yaw: yaw, front: front(who)), climbing: false, hand: 0) }
            else { let n = a.speed > 0.05 ? a.gait ?? "walk" : a.clip == "walk" ? "idle0" : a.clip; let t = a.beat.map { $0 * (moves.clips[n]?.fps ?? 20) } ?? seed * 7; moves.pose(n, at: t, into: &pose); pose.pelvis = pose.pelvis * h.scale; if n.hasPrefix("sit") || n == "shoes0" || n == "eat0" { pose.pelvis.y += a.seat - 0.45 * h.scale }; if n == "drums0" { pose.pelvis.y += a.seat - 0.45 * h.scale }; carry(moves, n, t, h, place, yaw, a.variant) }
            let (P, Q) = person(folk, h, pose, place, yaw, climbing: a.climbing, full: true, on: s.costume(a), mouth: s.trouble?.rex.flatMap { $0.mouth === a ? show.mouthful($0, hip: h.joints[1][1]) : nil }); if a.harness { harness(folk, who, P, Q) }; let hip = P[1], chest = P[1] + Q[1] * V3(0, 0.45 * h.scale, 0); crowd.append([Float(hip.x), Float(a.climb == nil && a.speed >= 0 ? max(0.25, hip.y - 0.6) : hip.y), Float(-hip.z), 0.2, Float(chest.x), Float(chest.y), Float(-chest.z), 0]); print("person", look, a.climb == nil ? a.clip : "climbing", chest.x, chest.y, chest.z)
        }
        if s.trouble?.rex != nil { let B = show.rig.pos; for (a, b, r) in [(B[0], B[1], 0.5), (B[7], B[8], 0.38), (B[10], B[11], 0.24)] { crowd.append([Float(a.x), Float(max(0.3, a.y - 0.5)), Float(-a.z), Float(r), Float(b.x), Float(b.y), Float(-b.z), 0]) } }
        // ropes and metalwork
        let work = RopeWork(); for _ in 0..<90 { work.update(s.agents, { bodies[$0.id] }, dt: 1.0 / 60) }; ropes(work.cords, eye); for (m, q) in fitout.gather(Array(work.gear.values), few: false) { write(m, q) }
        for w in s.gym.walls where w.def.roped { for (m, q) in fitout.gather(Hung.fixed(w), few: false) { write(m, q) }; let f = w.frame, auto = w.def.discipline == "autobelay"; for lane in Set(w.routes.map(\.lane)) where !work.busy.contains("\(w.id)/\(lane)") { let r = w.routes.first { $0.lane == lane }!, l = Hung.idle(w, r); ropes(l, eye); if auto { for (m, q) in fitout.gather(Hung.gate(f, r.middle, (Rig.Gate.up, Rig.Gate.up), odd: lane & 1 == 1) + [Hung("gear_krab", l[0].pts[0], right: f.turned(V3(1, 0, 0)), up: .up, out: f.turned(V3(0, 0, 1)))], few: false) { write(m, q) } } } }
        do { let s = Lid.sheet(); write("lid", s.p, s.p.map { _ in F3(0, 1, 0) }, nil, nil, nil, s.i) }
        for q in late { q() }; late = []; var all = Data(); all.append(contentsOf: withUnsafeBytes(of: count) { Array($0) }); all.append(out); try all.write(to: URL(fileURLWithPath: to + "/scene.bin"))
        // light
        func windows(_ k: Pack) -> [LightField.Box] { var l: [LightField.Box] = []; for q in k.head.fixed! where (q.tall ?? tall) == tall { let m = k.head.meshes[q.mesh]; if m.mat == "glass" { l += k.panes(m) } }; return l }
        let glass: [LightField.Box] = windows(arch) + (shell.map(windows) ?? []), dir = arch.head.sun!.dir, f = LightField(s.gym, openings: glass, sun: V3(dir[0], dir[1], dir[2])); print("panes", glass.count, "lamps", f.lamps.count)
        for (name, mins) in [("day", 720.0), ("gold", 1050), ("night", 1290)] {
            let air = Weather(rawValue: env["GYM_SKY"] ?? "") ?? .fair, h = LightField.hour(mins, air), sheet = f.sheet(h.mood); var pics = [f.surroundings(h.mood)], w = LightField.around.w, y = LightField.around.h; while w > 1 { pics.append(LightField.softer(pics.last!, w, y)); w = max(1, w / 2); y = max(1, y / 2) }
            out = Data(); add([Int32(f.sheet.w), Int32(f.sheet.h), Int32(LightField.around.w), Int32(LightField.around.h), Int32(pics.count), Int32(crowd.count)]); add(sheet); for p in pics { add(p) }; for c in crowd { add(c) }
            func three(_ v: F3) { add([v.x, v.y, v.z]) }; three(h.mood.up); three(h.mood.down); three(h.top); three(h.haze); three(h.glow); three(h.beam * Float(h.strong)); add(dir.map(Float.init)); add([Float(air.cloud), Float(air.wet), Float(air.white)]); try out.write(to: URL(fileURLWithPath: to + "/light_\(name).bin"))
        }
        try Beam.all(glass, sun: V3(dir[0], dir[1], dir[2])).map { q in [q.o, q.a, q.b, q.c].map { "\($0.x) \($0.y) \(-$0.z)" }.joined(separator: " ") + " \(q.tint.x) \(q.tint.y) \(q.tint.z)" }.joined(separator: "\n").write(toFile: to + "/shafts.txt", atomically: true, encoding: .utf8)
        let e = f.eye, b = Gym.bounds; try "\(f.x0) \(f.y0) \(f.z0) \(f.px) \(f.py) \(f.pz) \(b.x0) 0 \(b.z0) \(b.x1) \(Content.shared.arch.height + 1.5) \(b.z1) \(e.x) \(e.y) \(e.z)".write(toFile: to + "/space.txt", atomically: true, encoding: .utf8)
    }
}
