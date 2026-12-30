import SceneKit
import SwiftUI

/// One photo in a gym's scrapbook.
struct Snap: Codable, Identifiable, Equatable { var id: String, title: String, day: Int }

/// The scrapbook: the last eighteen things worth remembering, kept beside the saved gym.
enum Album {
    static let most = 18
    private static let queue = DispatchQueue(label: "album", qos: .utility)
    static func folder(_ gym: String) -> URL { let u = Shelf.folder.appendingPathComponent("Photos/" + gym, isDirectory: true); try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true); return u }
    static func file(_ gym: String, _ s: Snap) -> URL { folder(gym).appendingPathComponent(s.id + ".jpg") }
    static func all(_ gym: String) -> [Snap] { (try? Data(contentsOf: folder(gym).appendingPathComponent("album.json"))).flatMap { try? JSONDecoder().decode([Snap].self, from: $0) } ?? [] }
    private static func write(_ gym: String, _ l: [Snap]) { try? JSONEncoder().encode(l).write(to: folder(gym).appendingPathComponent("album.json"), options: .atomic) }
    /// Newest first. Calls back on the main thread with what's in the book now.
    static func add(_ gym: String, _ image: UIImage, _ s: Snap, then: @escaping ([Snap]) -> Void) {
        #if os(WASI)
        queue.async { image.keep(file(gym, s).path); var l = all(gym); l.insert(s, at: 0); for old in l.dropFirst(most) { try? FileManager.default.removeItem(at: file(gym, old)) }; l = Array(l.prefix(most)); write(gym, l); DispatchQueue.main.async { then(l) } }
        #else
        queue.async { guard let d = image.jpegData(compressionQuality: 0.86), (try? d.write(to: file(gym, s), options: .atomic)) != nil else { return }; var l = all(gym); l.insert(s, at: 0); for old in l.dropFirst(most) { try? FileManager.default.removeItem(at: file(gym, old)) }; l = Array(l.prefix(most)); write(gym, l); DispatchQueue.main.async { then(l) } }
        #endif
    }
    static func remove(_ gym: String, _ s: Snap) -> [Snap] { queue.sync { let l = all(gym).filter { $0.id != s.id }; try? FileManager.default.removeItem(at: file(gym, s)); write(gym, l); return l } }
    static func forget(_ gym: String) { queue.async { try? FileManager.default.removeItem(at: Shelf.folder.appendingPathComponent("Photos/" + gym, isDirectory: true)) } }
}

/// A second camera, for taking photos without disturbing the one you're looking through. It does its work off the main thread, so the game doesn't pause for it.
final class Shutter {
    private var lens: SCNRenderer?, busy = false; private let line = DispatchQueue(label: "shutter", qos: .utility)
    /// Somewhere inside the building with a clear view, as near as possible to the side you're watching from.
    private static func stand(_ m: Moment, _ g: Gym, _ alpha: Double) -> V3 {
        let b = Gym.bounds, walls = g.walls.map { w -> (Placement, Double) in let f = w.frame; return (Placement(x: Double(w.x), z: Double(w.z), rot: w.rot, w: Double(w.width), d: f.depth), f.shape.height) }; var best = V3(), score = -1e9
        for i in 0..<16 { let a = alpha + Double(i) / 16 * 2 * .pi, beta = 1.22; var e = m.at + V3(cos(a) * sin(beta), cos(beta), sin(a) * sin(beta)) * m.far; let was = e; e = V3(clamp(e.x, b.x0 + 0.5, b.x1 - 0.5), clamp(e.y, 1.3, Content.shared.arch.height - 0.6), clamp(e.z, b.z0 + 0.5, b.z1 - 0.5)); var s = -(was - e).length * 0.6 - (1 - cos(a - alpha)) * 0.5
            for k in 3..<24 { let q = m.at + (e - m.at) * (Double(k) / 24); for (p, h) in walls { let z = p.size; if q.y < h, q.x > p.x, q.x < p.x + z.w, q.z > p.z, q.z < p.z + z.d { s -= 0.4 } } }; if s > score { score = s; best = e } }
        return best
    }
    func take(_ w: World, _ v: SCNView, _ m: Moment, _ g: Gym, then: @escaping (UIImage) -> Void) {
        let n = SCNNode(), c = SCNCamera(), eye = Shutter.stand(m, g, w.orbit.nowAlpha); c.zNear = 0.2; c.zFar = 420; c.wantsHDR = false; c.projectionDirection = .vertical; c.fieldOfView = 42; n.camera = c
        n.position = SCNVector3(Float(eye.x), Float(eye.y), Float(-eye.z)); n.look(at: SCNVector3(Float(m.at.x), Float(m.at.y), Float(-m.at.z)), up: SCNVector3(0, 1, 0), localFront: SCNVector3(0, 0, -1)); let room = w.scene
        #if os(WASI)
        then(SCNView.photo(room, n, 900, 1080))
        #else
        guard !busy, let chip = v.device else { return }; busy = true; let r = lens ?? SCNRenderer(device: chip, options: nil); lens = r
        line.async { r.scene = room; r.pointOfView = n; let i = r.snapshot(atTime: CACurrentMediaTime(), with: CGSize(width: 900, height: 1080), antialiasingMode: .multisampling4X); r.scene = nil; DispatchQueue.main.async { [weak self] in self?.busy = false; self?.lens = nil; then(i) } }
        #endif
    }
}

/// A photo from the scrapbook, read from the phone when it's needed.
struct Print: View { var url: URL; @State private var image: UIImage?
    var body: some View { Color.clear.overlay { if let i = image { Image(uiImage: i).resizable().scaledToFill() } else { Ink.panel3 } }.clipped().task(id: url) { let u = url; image = await Task.detached(priority: .userInitiated) { () -> UIImage? in UIImage(contentsOfFile: u.path)?.preparingForDisplay() }.value } } }

struct Scrapbook: View { @Environment(Game.self) private var game; @State private var open: Snap?
    var body: some View {
        if let s = open, let u = game.photo(s) {
            Print(url: u).aspectRatio(900.0 / 1080, contentMode: .fit).clipShape(.rect(cornerRadius: 14)).accessibilityLabel(s.title); Text(s.title).font(.uiHeadline); Text("Day \(s.day + 1)").small()
            Wrap { Button("Back") { open = nil; game.tap() }.buttonStyle(.main); ShareLink(item: u) { Label("Share", systemImage: "square.and.arrow.up") }.buttonStyle(.push); Button("Throw away") { game.bin(s); open = nil }.buttonStyle(.risky) }
        } else if game.photos.isEmpty { Text("Nothing in here yet. When something worth remembering happens, a photo of it lands here by itself.").small() }
        else { LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 12) { ForEach(game.photos) { s in Button { open = s; game.tap() } label: { VStack(alignment: .leading, spacing: 4) { if let u = game.photo(s) { Print(url: u).aspectRatio(900.0 / 1080, contentMode: .fit).clipShape(.rect(cornerRadius: 12)) }; Text(s.title).font(.uiFootnote.bold()).multilineTextAlignment(.leading).lineLimit(2); Text("Day \(s.day + 1)").font(.uiCaption).foregroundStyle(Ink.text2) } }.buttonStyle(.plain).accessibilityElement(children: .combine) } } }
    }
}
/// The mood in the room. Fill it up and the mirrorball comes down.
struct BuzzChip: View { @Environment(Game.self) private var game
    var body: some View { let g = game.gym, on = g.buzzing, m = g.mood
        return Chip(toy: on ? "party" : "ball") { game.townTab = .today; game.panel = .town; game.pick = nil; game.tap() } content: { Meter(value: m, tint: on ? Ink.c(0xff8fd0) : Ink.sky).frame(width: 40) }
            .accessibilityLabel(on ? "The gym is buzzing" : "Buzz, \(Int(m * 100)) per cent").accessibilityIdentifier("buzz") }
}
