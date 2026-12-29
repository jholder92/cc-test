import SwiftUI

enum Ink { static var deep: Color { Skin.pixel ? c(0x0f3b52) : c(0x131a31) }
    static var panel: Color { Skin.pixel ? c(0x17506a) : c(0x2a3766) }
    static var panel2: Color { Skin.pixel ? c(0x1f6683) : c(0x394982) }
    static var panel3: Color { Skin.pixel ? c(0x2c7f9d) : c(0x5065a8) }
    static var text2: Color { Skin.pixel ? c(0xd3edf5) : c(0xcbd5f5) }
    static var text3: Color { Skin.pixel ? c(0xb4dbe8) : c(0xa9b6e2) }
    static let line = Color.white.opacity(0.13), accent = c(0x2f86f0), badge = c(0xe5352b), sky = c(0x6fc0ff), good = c(0x46dd8a), warn = c(0xffbe3b), bad = c(0xff6f66), violet = c(0xb39bff)
    /// The bright yellow of anything that gets things done, and what's written on it.
    static let go = c(0xffc72e), dark = c(0x2b1c00)
    /// One colour for each part of the menus.
    static let tangerine = c(0xe2620d), leaf = c(0x1c9251), rose = c(0xdb3a7a), ocean = c(0x1f78dc), grape = c(0x7850ea), sea = c(0x0c8b80), navy = c(0x4a5b9a)
    static func c(_ v: UInt32) -> Color { Color(red: Double(v >> 16 & 255) / 255, green: Double(v >> 8 & 255) / 255, blue: Double(v & 255) / 255) }
    static func mood(_ v: Double) -> Color { v < 0.4 ? bad : v < 0.6 ? warn : good } }
extension Color { init(hex: String) { self.init(uiColor: UIColor(hex: hex)) } }
func pounds(_ n: Double) -> String { (n < 0 ? "−£" : "£") + abs(n.rounded()).formatted(.number.precision(.fractionLength(0))) }
func clock(_ m: Double) -> String { String(format: "%02d:%02d", Int(m) / 60 % 24, Int(m) % 60) }
let weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

extension View { @ViewBuilder func card(_ fill: Color = Ink.panel, r: Double = 16) -> some View { if Skin.pixel { background { Tile(fill: fill, r: r) } } else { background { Chunk(fill: fill, r: r, lip: 2.5) } } }
    func small() -> some View { font(.uiFootnote).foregroundStyle(Ink.text2) } }

/// The one button style, in a few strengths.
struct Push: ButtonStyle { var fill = Ink.panel3, ink = Color.white, wide = false; @Environment(\.isEnabled) private var on
    func makeBody(configuration c: Configuration) -> some View { c.label.font(.uiSubheadline.bold()).foregroundStyle(ink).padding(.horizontal, 14).padding(.bottom, 3).frame(maxWidth: wide ? .infinity : nil, minHeight: 46).background { Chunk(fill: fill, r: 15, lip: c.isPressed ? 1 : 3.5) }.saturation(on ? 1 : 0.4).opacity(on ? 1 : 0.5).offset(y: c.isPressed ? 2 : 0).scaleEffect(c.isPressed ? 0.97 : 1).animation(.spring(response: 0.2, dampingFraction: 0.6), value: c.isPressed) } }
extension ButtonStyle where Self == Push { static var push: Push { Push() }; static var main: Push { Push(fill: Ink.accent) }; static var go: Push { Push(fill: Ink.go, ink: Ink.dark) }; static var risky: Push { Push(fill: Ink.c(0xb03350)) } }

struct Meter: View { var value: Double, tint = Ink.accent; var body: some View { GeometryReader { g in ZStack(alignment: .leading) { Capsule().fill(Ink.c(0x0f1631).opacity(0.6)); Capsule().fill(tint).overlay(alignment: .top) { Capsule().fill(Color.white.opacity(0.35)).frame(height: 2.5).padding(.horizontal, 4).padding(.top, 1.5) }.frame(width: max(10, g.size.width * clamp(value, 0, 1))) } }.frame(height: 10).accessibilityHidden(true) } }
struct Stars: View { var value: Double; var body: some View { HStack(spacing: 1) { ForEach(0..<5, id: \.self) { i in Sign(value >= Double(i) + 0.75 ? "star.fill" : value >= Double(i) + 0.25 ? "star.leadinghalf.filled" : "star").foregroundStyle(value >= Double(i) + 0.25 ? Ink.warn : Ink.text3.opacity(0.6)) } }.font(.uiCaption2).accessibilityElement().accessibilityLabel("Reputation \(value.formatted(.number.precision(.fractionLength(1)))) of 5") } }

/// Pictures of the real models, drawn before the app was built (tools/look/shelf.py), so that opening a menu is only a matter of reading small files. Never on the main thread.
@MainActor enum Shots {
    private static var kept: [String: UIImage] = [:]
    static func ready(_ n: String) -> UIImage? { kept[n] }
    static func forget() { kept = [:] }
    static func load(_ n: String) async -> UIImage? {
        if let i = kept[n] { return i }
        #if os(WASI)
        let i = UIImage(named: n)
        #else
        guard let u = Bundle.main.url(forResource: n, withExtension: "webp") else { return nil }
        let i = await Task.detached(priority: .userInitiated) { () -> UIImage? in guard let d = try? Data(contentsOf: u), let raw = UIImage(data: d) else { return nil }; return raw.preparingForDisplay() ?? raw }.value
        #endif
        kept[n] = i; return i
    }
}
struct Photo: View { var name: String; @State private var image: UIImage?
    var body: some View { ZStack { if let i = image ?? Shots.ready(name) { Image(uiImage: Skin.pixel ? PixelArt.coarse(i) : i).resizable().interpolation(Skin.pixel ? .none : .medium).scaledToFit() } else { Color.clear } }.task(id: name) { image = await Shots.load(name) }.accessibilityHidden(true) } }
struct Face: View { @Environment(Game.self) private var game; var look: String, size = 52.0; var body: some View { Photo(name: "face_\(game.world.cast.index(look))").frame(width: size, height: size).background(Ink.panel3).clipShape(.circle) } }

struct Line: View { var label: String, value: String, tint = Color.white, toy: String? = nil; var body: some View { HStack { if let toy { Toy(toy, 26) }; Text(label).foregroundStyle(Ink.text2); Spacer(); Text(value).fontWeight(.bold).monospacedDigit().foregroundStyle(tint) }.font(.uiSubheadline).padding(.vertical, 3).accessibilityElement(children: .combine) } }
struct Heading: View { var text: String; init(_ t: String) { text = t }; var body: some View { Text(text).font(.uiTitle3).padding(.top, 8).accessibilityAddTraits(.isHeader) } }

/// Rows of buttons that wrap on to the next line.
struct Wrap: Layout { var gap = 8.0
    private func rows(_ w: CGFloat, _ s: Subviews) -> [(CGPoint, CGSize)] { var x = 0.0, y = 0.0, h = 0.0, o: [(CGPoint, CGSize)] = []; for v in s { let q = v.sizeThatFits(.unspecified); if x > 0 && x + q.width > w { x = 0; y += h + gap; h = 0 }; o.append((CGPoint(x: x, y: y), q)); x += q.width + gap; h = max(h, q.height) }; return o }
    func sizeThatFits(proposal p: ProposedViewSize, subviews s: Subviews, cache: inout ()) -> CGSize { let w = p.width ?? 320, r = rows(w, s); return CGSize(width: w, height: r.map { $0.0.y + $0.1.height }.max() ?? 0) }
    func placeSubviews(in b: CGRect, proposal p: ProposedViewSize, subviews s: Subviews, cache: inout ()) { for (v, r) in zip(s, rows(b.width, s)) { v.place(at: CGPoint(x: b.minX + r.0.x, y: b.minY + r.0.y), proposal: .unspecified) } } }
struct Chips<T: Hashable>: View { var items: [(T, String)]; @Binding var pick: T
    var body: some View { ScrollView(.horizontal) { HStack(spacing: 6) { ForEach(items, id: \.0) { i in Button(i.1) { pick = i.0 }.buttonStyle(Push(fill: pick == i.0 ? Ink.accent : Ink.panel2)).accessibilityAddTraits(pick == i.0 ? .isSelected : []) } } }.scrollIndicators(.hidden) } }
