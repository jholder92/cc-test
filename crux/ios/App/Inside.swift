import SwiftUI
import SceneKit

/// What's being drawn on the floor with a finger.
enum Tool: Equatable { case part(Part), floor(String), mark, room(RoomPlan)
    var drawn: Bool { if case .room = self { return false }; return true }
}
struct Sketch: Equatable {
    var tool: Tool, a: (x: Double, z: Double)?, b: (x: Double, z: Double)?, rot = 0, looking = false, trouble: String?, cost = 0.0, laid: Laid?, name = ""
    init(_ t: Tool) { tool = t }
    static func == (p: Sketch, q: Sketch) -> Bool { p.tool == q.tool && p.a?.x == q.a?.x && p.a?.z == q.a?.z && p.b?.x == q.b?.x && p.b?.z == q.b?.z && p.rot == q.rot && p.looking == q.looking && p.trouble == q.trouble && p.cost == q.cost && p.laid?.x == q.laid?.x && p.laid?.z == q.laid?.z && p.name == q.name }
    /// The inside walls it would make.
    var edges: [Edge] { guard case let .part(k) = tool, let a, let b else { return [] }; return Edge.line(a, b, k) }
    /// The square metres it covers.
    var box: (x0: Int, z0: Int, x1: Int, z1: Int)? { guard let a, let b else { return nil }; return (Int(min(a.x, b.x).rounded(.down)), Int(min(a.z, b.z).rounded(.down)), Int(max(a.x, b.x).rounded(.down)) + 1, Int(max(a.z, b.z).rounded(.down)) + 1) }
}

/// Rooms you've copied, kept on the phone for every gym.
enum Copies { private static let key = "rooms"
    static func all() -> [RoomPlan] { UserDefaults.standard.data(forKey: key).flatMap { try? JSONDecoder().decode([RoomPlan].self, from: $0) } ?? [] }
    static func keep(_ l: [RoomPlan]) { if let d = try? JSONEncoder().encode(l) { UserDefaults.standard.set(d, forKey: key) } }
}

/// Inside walls and floors as they stand, any extension out the back, and the ghost of whatever's being drawn.
final class Inside {
    private let root = SCNNode(), ghost = SCNNode(), goods = Models("rooms"), ground: SCNMaterial; private var key = "", shown = ""
    private var plain: [String: SCNMaterial] = [:]
    init(_ scene: SCNNode, floor: SCNMaterial) { ground = floor; scene.addChildNode(root); scene.addChildNode(ghost) }

    private static func shape(_ s: Shape, _ m: SCNMaterial) -> SCNNode { let g = SCNGeometry(sources: [Models.source(s.p, .vertex), Models.source(s.n, .normal), Models.source(s.c, .color), Models.source2(s.t)], elements: [Models.element(s.i)]); g.materials = [m]; let n = SCNNode(geometry: g); n.castsShadow = false; return n }
    private func pieces(_ l: [RoomWork.Piece], shadows: Bool) -> SCNNode {
        let n = SCNNode(); for j in Joint.up(l, goods.pack) { let g = SCNGeometry(sources: [Models.source(j.p, .vertex), Models.source(j.n, .normal), Models.source4(j.c, .color), Models.source2(j.uv)], elements: [Models.element(j.i)]); g.materials = [goods.paint(j.mat)]; let q = SCNNode(geometry: g); q.castsShadow = shadows && j.mat != "glass"; n.addChildNode(q) }; return n
    }
    func sync(_ g: Gym) {
        root.childNodes.forEach { $0.removeFromParentNode() }; root.addChildNode(pieces(RoomWork.pieces(g.parts), shadows: true)); let f = RoomWork.floors(g)
        for (k, s) in f.sheets { root.addChildNode(Inside.shape(s, goods.paint("r_" + k))) }; if !f.trim.i.isEmpty { root.addChildNode(Inside.shape(f.trim, goods.paint("f_metal"))) }
    }
    /// The extension. `hide`: told about anything that gets out of the way when you look from behind it.
    func extend(_ a: Annex, _ rim: SCNMaterial, hide: (SCNNode, Int) -> Void) {
        if a.empty { return }; root.parent?.addChildNode(Inside.shape(a.floor, ground)); root.parent?.addChildNode(Inside.shape(a.rim, rim))
        for q in a.pieces { for i in goods.pack.head.items?[q.item] ?? [] { let mat = goods.pack.head.meshes[i].mat, n = SCNNode(geometry: goods.shape(i)); n.position = SCNVector3(Float(q.x), 0, Float(-q.z)); n.eulerAngles = SCNVector3(0, Float(q.turn), 0); n.castsShadow = !["glass", "glow_"].contains(mat); root.parent?.addChildNode(n); if q.mask & 0xffff != 0xffff { hide(n, q.mask) } } }
    }

    // ---------------------------------------------------------------- while it's being drawn
    private func flat(_ hex: String, _ a: Double) -> SCNMaterial { let k = hex + "\(a)"; if let m = plain[k] { return m }; let m = SCNMaterial(); m.lightingModel = .constant; m.diffuse.contents = UIColor(hex: hex); m.transparency = CGFloat(a); m.blendMode = .alpha; m.writesToDepthBuffer = false; m.isDoubleSided = true; plain[k] = m; return m }
    private func sheet(_ x0: Double, _ z0: Double, _ x1: Double, _ z1: Double, _ m: SCNMaterial, y: Double = 0.03) { let p = SCNPlane(width: CGFloat(x1 - x0), height: CGFloat(z1 - z0)); p.materials = [m]; let n = SCNNode(geometry: p); n.castsShadow = false; n.eulerAngles = SCNVector3(-Float.pi / 2, 0, 0); n.position = SCNVector3(Float((x0 + x1) / 2), Float(y), Float(-(z0 + z1) / 2)); n.renderingOrder = 6; ghost.addChildNode(n) }
    private func frame(_ x0: Double, _ z0: Double, _ x1: Double, _ z1: Double, _ m: SCNMaterial) { let t = 0.05; sheet(x0 - t, z0 - t, x1 + t, z0 + t, m, y: 0.04); sheet(x0 - t, z1 - t, x1 + t, z1 + t, m, y: 0.04); sheet(x0 - t, z0 + t, x0 + t, z1 - t, m, y: 0.04); sheet(x1 - t, z0 + t, x1 + t, z1 - t, m, y: 0.04) }
    /// `wall` and `thing`: how the rest of the game puts those together.
    func show(_ s: Sketch?, _ g: Gym, wall: (String, Int, String) -> SCNNode, thing: (String) -> SCNNode) {
        guard let s else { if !shown.isEmpty { shown = ""; ghost.childNodes.forEach { $0.removeFromParentNode() } }; return }
        let ok = s.trouble == nil, line = flat(ok ? "#46dd8a" : "#ff6f66", 0.95)
        if case let .room(r) = s.tool { // the same room is only moved about, not made again
            let k = "room" + r.id + r.name; if k != shown { shown = k; ghost.childNodes.forEach { $0.removeFromParentNode() }; let n = SCNNode(); n.name = "room"
                for w in r.walls { let q = wall(w.t, w.w, w.c ?? ""), f = WallFrame(Content.wall(w.t), x: 0, z: 0, rot: 0, width: w.w); World.stand(q, Placement(x: Double(w.x), z: Double(w.z), rot: w.r, w: Double(w.w), d: f.depth)); n.addChildNode(q) }
                for o in r.objs { let d = Content.object(o.t), q = thing(o.t); World.stand(q, Placement(x: Double(o.x), z: Double(o.z), rot: o.r, w: Double(d.w), d: Double(d.d))); n.addChildNode(q) }
                n.addChildNode(pieces(RoomWork.pieces(r.parts), shadows: false)); n.enumerateChildNodes { q, _ in q.castsShadow = false }; ghost.addChildNode(n) }
            ghost.childNodes.filter { $0.name != "room" }.forEach { $0.removeFromParentNode() }
            if let l = s.laid, let n = ghost.childNode(withName: "room", recursively: false) { World.stand(n, Placement(x: Double(l.x), z: Double(l.z), rot: s.rot, w: Double(r.w), d: Double(r.d))); n.opacity = ok ? 0.92 : 0.5; frame(Double(l.x), Double(l.z), Double(l.x + l.w), Double(l.z + l.d), line) }; return }
        let k = "\(s.a?.x ?? -1)/\(s.a?.z ?? -1)/\(s.b?.x ?? -1)/\(s.b?.z ?? -1)/\(ok)\(s.tool)"; if k == shown { return }; shown = k; ghost.childNodes.forEach { $0.removeFromParentNode() }
        switch s.tool {
        case let .part(p): let l = s.edges; if p != .rub, !l.isEmpty { let n = pieces(RoomWork.pieces(l), shadows: false); n.opacity = ok ? 0.9 : 0.45; ghost.addChildNode(n) }
            for e in l { let x = Double(e.x), z = Double(e.z), t = p == .rub ? 0.16 : 0.09; sheet(e.dir == 0 ? x : x - t, e.dir == 0 ? z - t : z, e.dir == 0 ? x + 1 : x + t, e.dir == 0 ? z + t : z + 1, p == .rub ? flat("#ff6f66", 0.9) : line, y: 0.045) }
        case let .floor(f): if let b = s.box { let m = f == "bare" ? flat("#ffffff", 0.3) : goods.paint("r_" + f); if f == "bare" { sheet(Double(b.x0), Double(b.z0), Double(b.x1), Double(b.z1), m) } else { var t = Shape(); t.p = [F3(Float(b.x0), 0.022, Float(-b.z0)), F3(Float(b.x1), 0.022, Float(-b.z0)), F3(Float(b.x1), 0.022, Float(-b.z1)), F3(Float(b.x0), 0.022, Float(-b.z1))]; t.n = [F3](repeating: F3(0, 1, 0), count: 4); t.c = [F3](repeating: F3(1, 1, 1), count: 4); t.t = t.p.flatMap { [$0.x / 2, -$0.z / 2] }; t.i = [0, 1, 2, 0, 2, 3]; ghost.addChildNode(Inside.shape(t, m)) }; frame(Double(b.x0), Double(b.z0), Double(b.x1), Double(b.z1), line) }
        case .mark: if let b = s.box { sheet(Double(b.x0), Double(b.z0), Double(b.x1), Double(b.z1), flat("#6fc0ff", 0.25)); frame(Double(b.x0), Double(b.z0), Double(b.x1), Double(b.z1), flat("#6fc0ff", 0.95)) }
        case .room: break }
    }
}

extension Game {
    var making: Bool { plan != nil || sketch != nil }
    func draw(_ t: Tool) {
        plan = nil; pick = nil; panel = nil; follow = false; world.orbit.follow = nil; var s = Sketch(t); if case .room = t { sketch = s; aim(world.orbit.x, world.orbit.z) } else { s.looking = false; sketch = s }; tap()
    }
    func stopDrawing() { sketch = nil; tap() }
    /// A whole room goes where the finger is, or as near as it will fit.
    func aim(_ x: Double, _ z: Double) {
        guard var s = sketch, case let .room(r) = s.tool else { return }; let l = sim.gym.lay(r, x: x, z: z, rot: s.rot); s.a = (x, z); s.laid = l; s.cost = l.cost; s.trouble = l.trouble ?? (sim.can(l.cost) ? nil : "You can’t afford it yet"); if s != sketch { let moved = sketch?.laid?.x != l.x || sketch?.laid?.z != l.z; sketch = s; if moved { tick() } }
    }
    func turnRoom() { guard var s = sketch, let a = s.a else { return }; s.rot = (s.rot + 1) & 3; sketch = s; aim(a.x, a.z); tap() }
    func placeRoom() { guard let s = sketch, case let .room(r) = s.tool, let l = s.laid else { return }; if let no = s.trouble ?? sim.place(l, name: r.name) { say(no); buzz(.error); return }; sketch = nil; beat += 1; sound.play("build"); buzz(.success); keep() }
    /// A finger on the floor while something's being drawn. `first`: it has only just come down. Returns false if the finger should move the view instead.
    func sketching(_ p: CGPoint, first: Bool) -> Bool {
        guard var s = sketch, !s.looking, let v = view, let g = world.ground(p, v) else { return false }
        if case .room = s.tool { aim(g.x, g.z); return true }
        if first { s.a = g }; s.b = g; let was = sketch?.edges.count ?? 0, old = sketch?.box; check(&s); sketch = s; let now = s.box; if s.edges.count != was || old?.x0 != now?.x0 || old?.x1 != now?.x1 || old?.z0 != now?.z0 || old?.z1 != now?.z1 { tick() }; return true
    }
    private func check(_ s: inout Sketch) {
        switch s.tool {
        case let .part(k): let l = s.edges, have = sim.gym.parts, new = l.filter { e in !have.contains { $0.same(e) && $0.kind == k } }; s.cost = Double(new.count) * k.cost
            if k == .rub { let gone = l.filter { e in have.contains { $0.same(e) } }; s.trouble = gone.isEmpty ? "There’s no inside wall there" : nil } else { s.trouble = new.isEmpty ? "There’s already one there" : !sim.can(s.cost) ? "You can’t afford that yet" : sim.gym.objection(new) }
        case let .floor(k): guard let b = s.box else { return }; var n = 0; let w = Content.shared.lot.w; for z in b.z0..<b.z1 { for x in b.x0..<b.x1 where Gym.owns(x, z) && (sim.gym.floors[z * w + x] ?? "bare") != k { n += 1 } }; s.cost = k == "bare" ? 0 : Double(n) * Floor.price; s.trouble = n == 0 ? "It’s like that already" : sim.can(s.cost) ? nil : "You can’t afford that yet"
        default: s.trouble = nil }
    }
    /// The finger has come up: build it.
    func finish() {
        guard var s = sketch, s.a != nil, let b = s.box else { return }; var no: String?
        switch s.tool { case let .part(k): no = sim.draw(s.edges, k); case let .floor(k): no = sim.lay(k, x0: b.x0, z0: b.z0, x1: b.x1 - 1, z1: b.z1 - 1); case .mark, .room: return }
        s.a = nil; s.b = nil; s.trouble = nil; s.cost = 0; sketch = s; if let no { say(no); buzz(.warning) } else { sound.play("build"); buzz(.success) }; beat += 1
    }
    /// Keep a copy of what's inside the box that was marked out.
    func copyRoom() {
        guard let s = sketch, let b = s.box else { return }; let n = s.name.trimmingCharacters(in: .whitespaces); guard let r = sim.gym.copy(x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1, name: n.isEmpty ? "Room \(rooms.count + 1)" : n, id: UUID().uuidString) else { say("There’s nothing in that box yet"); buzz(.warning); return }
        rooms.append(r); sketch = nil; BuildPanel.last = "Rooms"; panel = .build; buzz(.success)
    }
    func undo() { if let no = sim.undo() { say(no); buzz(.warning) } else { sound.play("build"); buzz(.success) }; beat += 1 }
    func say(_ s: String) { suggest(s) }
    /// The builders come in: the back wall is opened up and the view is made again round it.
    func extend(_ i: Int) { extend([i]) }
    func extend(_ l: Set<Int>) {
        let cost: Double = sim.gym.onSale(with: l).filter { l.contains($0.i) }.reduce(0) { $0 + $1.cost }; guard !l.isEmpty, sim.can(cost) else { buzz(.error); return }
        rebuild(World.address(sim.gym.site, sim.gym.raised, sim.gym.land.count + l.count), "Building the extension") { [self] in sim.extend(l) }
    }
}

// ---------------------------------------------------------------- the menu
struct RoomsShelf: View { @Environment(Game.self) private var game; @State private var renaming: RoomPlan?; @State private var name = ""
    private let grid = [GridItem(.adaptive(minimum: 104), spacing: 8)]
    var body: some View { let g = game.gym
        Heading("Inside walls"); Text("Pick one, then draw along the floor with a finger.").small()
        LazyVGrid(columns: grid, spacing: 8) { ForEach(Part.allCases, id: \.self) { k in tile("shop_part_" + k.rawValue, k.title, k == .rub ? "Free" : "\(pounds(k.cost)) a metre", k == .rub ? "eraser.fill" : nil) { game.draw(.part(k)) } } }
        Heading("Floors"); Text("Drag out a box. \(pounds(Floor.price)) a square metre.").small()
        LazyVGrid(columns: grid, spacing: 8) { ForEach(Floor.all) { f in tile(f.id == "bare" ? "" : "r_" + f.id, f.name, f.id == "bare" ? "Free" : nil, f.id == "bare" ? "arrow.uturn.backward" : nil, fill: true) { game.draw(.floor(f.id)) } } }
        Heading("Your rooms"); Text("Copy a part of your gym you’re pleased with, and put it down again here or in the next one.").small()
        Button { game.draw(.mark) } label: { Label("Copy a room", systemImage: "square.dashed") }.buttonStyle(.main).accessibilityIdentifier("copyroom")
        ForEach(game.rooms) { r in VStack(alignment: .leading, spacing: 8) { room(r); HStack { Button("Rename") { name = r.name; renaming = r }.buttonStyle(.push); Button("Delete") { game.rooms.removeAll { $0.id == r.id }; game.tap() }.buttonStyle(.risky) } } }
        Heading("Ready-made rooms"); ForEach(Content.shared.rooms) { r in room(r) }
        Heading("More space"); if g.forSale.isEmpty { Text("You own everything out the back.").small() } else { Text("Buy land behind the gym and the builders will put up an extension on it.").small(); Land() }
        Color.clear.frame(height: 0).alert("Rename this room", isPresented: Binding { renaming != nil } set: { if !$0 { renaming = nil } }) { TextField("Name", text: $name); Button("Save") { if let r = renaming, let i = game.rooms.firstIndex(where: { $0.id == r.id }) { let n = name.trimmingCharacters(in: .whitespaces); if !n.isEmpty { game.rooms[i].name = n } }; renaming = nil }; Button("Cancel", role: .cancel) { renaming = nil } }
    }
    private func tile(_ pic: String, _ t: String, _ price: String?, _ symbol: String?, fill: Bool = false, _ go: @escaping () -> Void) -> some View {
        Button(action: go) { VStack(alignment: .leading, spacing: 4) {
            ZStack { if let symbol { Sign(symbol).font(.uiTitle2).foregroundStyle(Ink.text2) } else if fill { Swatch(name: pic) } else { Photo(name: pic) } }.frame(maxWidth: .infinity).frame(height: 58).background(fill || symbol != nil ? Ink.panel3 : .clear).clipShape(.rect(cornerRadius: 10))
            Text(t).font(.uiCaption.bold()).lineLimit(2).multilineTextAlignment(.leading); if let price { Text(price).font(.uiCaption).foregroundStyle(Ink.good) } }.padding(8).frame(maxWidth: .infinity, alignment: .leading).card(Ink.panel2, r: 14) }.buttonStyle(.plain).accessibilityIdentifier("draw-\(t)")
    }
    private func room(_ r: RoomPlan) -> some View { let g = game.gym, l = r.walls.compactMap { g.steps(to: $0.t, wall: true).first }.first ?? r.objs.compactMap { g.steps(to: $0.t, wall: false).first }.first, cost = r.cost(g)
        return Button { game.draw(.room(r)) } label: { HStack(alignment: .top, spacing: 12) { Drawing(room: r).frame(width: 104, height: 78)
            VStack(alignment: .leading, spacing: 3) { Text(r.name).font(.uiSubheadline.bold()); Text(r.desc).small().multilineTextAlignment(.leading); if let l { Label(l, systemImage: "lock.fill").font(.uiCaption.bold()).foregroundStyle(Ink.text2).multilineTextAlignment(.leading) } else { Text("\(pounds(cost)), \(r.w) by \(r.d) m").font(.uiSubheadline.bold()).foregroundStyle(game.sim.can(cost) ? Ink.good : Ink.warn) } }; Spacer(minLength: 0) }.padding(10).card(Ink.panel2) }.buttonStyle(.plain).disabled(l != nil).accessibilityIdentifier("room-\(r.id)")
    }
}
/// A floor filling its tile.
struct Swatch: View { var name: String; @State private var image: UIImage?
    var body: some View { GeometryReader { g in if let i = image ?? Shots.ready(name) { Image(uiImage: i).resizable().scaledToFill().frame(width: g.size.width, height: g.size.height).clipped() } }.task(id: name) { image = await Shots.load(name) }.accessibilityHidden(true) } }
/// A room from above, the way a builder would draw it.
struct Drawing: View { var room: RoomPlan
    var body: some View { Canvas { c, size in let W = Double(size.width), H = Double(size.height), rw = Double(room.w), rd = Double(room.d), k: Double = min(W / rw, H / rd) * 0.92, ox: Double = (W - rw * k) / 2, oy: Double = (H - rd * k) / 2
        func box(_ x: Double, _ z: Double, _ w: Double, _ d: Double) -> CGRect { CGRect(x: ox + x * k, y: oy + z * k, width: w * k, height: d * k) }
        c.fill(Path(box(0, 0, Double(room.w), Double(room.d))), with: .color(Ink.panel3)); let tones: [String: UInt32] = ["oak": 0xa9845c, "walnut": 0x5d4433, "rubber": 0x34363a, "carpet": 0x5d686c, "tile": 0xd9d7cf, "check": 0x8d8b86, "slate": 0x636562, "terrazzo": 0xcfc8b8]
        for f in room.floors { c.fill(Path(box(Double(f.x0), Double(f.z0), Double(f.x1 - f.x0), Double(f.z1 - f.z0))), with: .color(Ink.c(tones[f.k] ?? 0x3b4a7e))) }
        for w in room.walls { let f = WallFrame(Content.wall(w.t), x: 0, z: 0, rot: 0, width: w.w), s = Placement(x: 0, z: 0, rot: w.r, w: Double(w.w), d: f.depth).size, r = box(Double(w.x), Double(w.z), s.w, s.d).insetBy(dx: 1, dy: 1); c.fill(Path(roundedRect: r, cornerRadius: 3), with: .color(Ink.c(0x2f4f86))); c.stroke(Path(roundedRect: r, cornerRadius: 3), with: .color(Color(hex: w.c ?? "#c8a57a")), lineWidth: 2) }
        for o in room.objs { let d = Content.object(o.t), s = Placement(x: 0, z: 0, rot: o.r, w: Double(d.w), d: Double(d.d)).size; c.fill(Path(roundedRect: box(Double(o.x), Double(o.z), s.w, s.d).insetBy(dx: 1.5, dy: 1.5), cornerRadius: 3), with: .color(["plant", "tree", "planter"].contains(o.t) ? Ink.c(0x4fa06a) : Ink.c(0xf0b46a))) }
        for e in room.parts where e.kind != .door { let ex: Double = ox + Double(e.x) * k, ey: Double = oy + Double(e.z) * k, tx: Double = e.dir == 0 ? ex + k : ex, ty: Double = e.dir == 1 ? ey + k : ey; var p = Path(); p.move(to: CGPoint(x: ex, y: ey)); p.addLine(to: CGPoint(x: tx, y: ty)); c.stroke(p, with: .color(e.kind == .window ? Ink.sky : .white), lineWidth: 2.5) }
    }.accessibilityHidden(true) }
}
/// The plots, seen from above with the street at the bottom. Tap as many as you like, or slide a finger across them, then build them all in one go.
struct Land: View { @Environment(Game.self) private var game; @State private var picked: Set<Int> = []; @State private var adding: Bool?; @State private var wide: CGFloat = 0
    private static let gap: CGFloat = 4, tall: CGFloat = 44
    /// Which columns and rows are worth showing.
    private struct Plan { var across: [Int], down: [Int], n: Int, open: [Int: Double], cost: Double }
    private var plan: Plan {
        let g = game.gym, l = Content.shared.lot, n: Int = l.w / l.plot, every = g.everyPlot; let seen: [Int] = l.owned.indices.filter { l.owned[$0] } + every.map(\.i), xs: [Int] = seen.map { $0 % n }, zs: [Int] = every.map { $0.i / n }
        var open: [Int: Double] = [:]; for p in every { open[p.i] = p.cost }; let cost: Double = picked.reduce(0) { $0 + (open[$1] ?? 0) }
        return Plan(across: Array((xs.min() ?? 0)...(xs.max() ?? 0)), down: Array((zs.min() ?? 0)...((zs.max() ?? 0) + 1)), n: n, open: open, cost: cost)
    }
    var body: some View { let p = plan, side = Content.shared.lot.plot, room: Int = picked.count * side * side
        VStack(alignment: .leading, spacing: 12) {
            VStack(spacing: Land.gap) { ForEach(p.down, id: \.self) { z in HStack(spacing: Land.gap) { ForEach(p.across, id: \.self) { x in square(z * p.n + x, p) } } } }
                .background { GeometryReader { q in Color.clear.onAppear { wide = q.size.width }.onChange(of: q.size.width) { _, w in wide = w } } }
                .contentShape(.rect).gesture(DragGesture(minimumDistance: 12).onChanged { d in slide(d.startLocation, p); slide(d.location, p) }.onEnded { _ in adding = nil })
            HStack(spacing: 6) { Sign("door.left.hand.open"); Text("Your gym, then the street") }.font(.uiCaption).foregroundStyle(Ink.text2).frame(maxWidth: .infinity)
            HStack(spacing: 8) {
                Button("As much as I can afford") { most() }.buttonStyle(.push).accessibilityIdentifier("allplots"); Spacer(minLength: 0)
                if !picked.isEmpty { Button("Clear") { picked = []; game.tap() }.buttonStyle(.push) }
            }
            Button(picked.isEmpty ? "Tap the plots you want" : "Build \(room) m² for \(pounds(p.cost))") { let l = picked; picked = []; game.extend(l) }.buttonStyle(Push(fill: Ink.go, ink: Ink.dark, wide: true)).disabled(picked.isEmpty || !game.sim.can(p.cost)).accessibilityIdentifier("buyland")
            if !picked.isEmpty, !game.sim.can(p.cost) { Text("That’s more than you have at the moment.").small() }
        }.padding(12).card(Ink.panel2) }
    @ViewBuilder private func square(_ i: Int, _ p: Plan) -> some View {
        if let cost = p.open[i] { plot(i, cost) } else { RoundedRectangle(cornerRadius: 8).fill(mine(i) ? Ink.accent.opacity(0.55) : Color.clear).frame(maxWidth: .infinity).frame(height: Land.tall) }
    }
    private func mine(_ i: Int) -> Bool { let o = Content.shared.lot.owned; return o.indices.contains(i) && o[i] }
    private func plot(_ i: Int, _ cost: Double) -> some View { let on = picked.contains(i)
        return Button { choose(i, !on); game.tap() } label: { Group { if on { Image(systemName: "checkmark").font(.uiCaption.bold()) } else { Text(pounds(cost)).font(.uiCaption.bold()).minimumScaleFactor(0.5).lineLimit(1) } }.foregroundStyle(on ? Ink.deep : Ink.good).frame(maxWidth: .infinity, minHeight: Land.tall).background(on ? Ink.good : Ink.panel3, in: .rect(cornerRadius: 8)).overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(Ink.good.opacity(0.6), style: StrokeStyle(lineWidth: 1.5, dash: [5, 4]))) }.buttonStyle(.plain).accessibilityLabel("Plot for \(pounds(cost))").accessibilityAddTraits(on ? .isSelected : []).accessibilityIdentifier("plot-\(i)")
    }
    /// A plot at the back brings along whatever lies between it and the gym. Leaving one out leaves out what was behind it.
    private func choose(_ i: Int, _ on: Bool) {
        let o = Content.shared.lot.owned, n = Content.shared.lot.w / Content.shared.lot.plot; if on { var k = i; while o.indices.contains(k), !o[k] { picked.insert(k); k += n } } else { picked.remove(i); picked = game.gym.joined(picked) }
    }
    private func slide(_ at: CGPoint, _ p: Plan) {
        if wide <= 0 || at.x < 0 || at.y < 0 { return }; let step: CGFloat = (wide + Land.gap) / CGFloat(max(1, p.across.count)), x = Int(at.x / step), z = Int(at.y / (Land.tall + Land.gap)); guard p.across.indices.contains(x), p.down.indices.contains(z) else { return }
        let i = p.down[z] * p.n + p.across[x]; if p.open[i] == nil { return }; let on = adding ?? !picked.contains(i); if adding == nil { adding = on }; if picked.contains(i) != on { choose(i, on); game.tap() }
    }
    /// Nearest and cheapest first.
    private func most() {
        var l: Set<Int> = [], cost = 0.0; while let q = game.gym.onSale(with: l).filter({ !l.contains($0.i) }).min(by: { $0.cost < $1.cost || $0.cost == $1.cost && $0.i > $1.i }), game.sim.can(cost + q.cost) { l.insert(q.i); cost += q.cost }; picked = l; game.tap()
    }
}
/// Controls while something is being drawn on the floor.
struct Sketcher: View { @Environment(Game.self) private var game
    private func title(_ t: Tool) -> (String, String) { switch t { case let .part(k): (k.title, k == .rub ? "Draw along the walls you want gone" : k == .wall ? "Draw along the floor to put walls up" : "Tap a line on the floor, or draw along it"); case let .floor(f): (Floor.all.first { $0.id == f }?.name ?? "Floor", "Drag out a box on the floor"); case .mark: ("Copy a room", "Drag a box round everything you want in it"); case let .room(r): (r.name, "Drag it, or tap where you’d like it") } }
    var body: some View { if let s = game.sketch { let t = title(s.tool); let _ = game.beat
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) { Text(t.0).font(.uiHeadline); Spacer(); if s.cost > 0 { Text(pounds(s.cost)).font(.uiHeadline).monospacedDigit() } }
            Label(s.trouble ?? game.hint ?? (s.looking ? "Drag to look around" : t.1), systemImage: s.trouble != nil ? "exclamationmark.triangle.fill" : "hand.draw.fill").font(.uiFootnote).foregroundStyle(s.trouble != nil ? Ink.bad : Ink.text2)
            if s.tool == .mark, s.a != nil { TextField("Name it", text: Binding { game.sketch?.name ?? "" } set: { game.sketch?.name = $0 }).font(.uiBody).padding(.horizontal, 12).frame(minHeight: 44).background(Ink.panel2, in: .rect(cornerRadius: 12)).submitLabel(.done) }
            HStack(spacing: 8) {
                Button(s.tool.drawn ? "Done" : "Cancel") { game.stopDrawing() }.buttonStyle(.push).accessibilityIdentifier("donedrawing")
                if case .room = s.tool { Button { game.turnRoom() } label: { Label("Turn", systemImage: "rotate.right.fill") }.buttonStyle(.push); Button("Build") { game.placeRoom() }.buttonStyle(Push(fill: Ink.go, ink: Ink.dark, wide: true)).disabled(s.trouble != nil).accessibilityIdentifier("placeroom") }
                else { Button { game.sketch?.looking.toggle(); game.tap() } label: { Label(s.looking ? "Draw" : "Move view", systemImage: s.looking ? "pencil" : "hand.raised.fill") }.buttonStyle(Push(fill: s.looking ? Ink.accent : Ink.panel3)).accessibilityIdentifier("look"); Spacer(minLength: 0)
                    if s.tool == .mark { Button("Save it") { game.copyRoom() }.buttonStyle(.go).disabled(s.a == nil) } else { Button { game.undo() } label: { Label("Undo", systemImage: "arrow.uturn.backward") }.buttonStyle(.push).disabled(game.sim.canUndo == nil).accessibilityIdentifier("undo") } }
            }
        }.padding(14).pane(22) } }
}
/// Takes back the last thing you did.
struct UndoRow: View { @Environment(Game.self) private var game
    var body: some View { _ = game.beat; return Group { if let l = game.sim.canUndo { Button { game.undo() } label: { Label("Undo: \(l.lowercased())", systemImage: "arrow.uturn.backward").lineLimit(1) }.buttonStyle(.push).accessibilityIdentifier("undo") } } }
}
