import SwiftUI

// The look of the menus: chunky, colourful pieces with a little shine on them, and toy models for icons (blender/icons.py and blender/toys.py).

/// One of the toy models.
struct Toy: View { var name: String, size: CGFloat, dim: Bool
    init(_ n: String, _ size: CGFloat = 40, dim: Bool = false) { name = n; self.size = size; self.dim = dim }
    nonisolated(unsafe) private static var kept: [String: UIImage] = [:]
    nonisolated static func image(_ n: String) -> UIImage? {
        #if os(WASI)
        if let i = kept[n] { return i }; let i = UIImage(named: "toy_" + n); kept[n] = i; return i
        #else
        if let i = kept[n] { return i }; guard let u = Bundle.main.url(forResource: "toy_" + n, withExtension: "webp"), let d = try? Data(contentsOf: u), let raw = UIImage(data: d) else { return nil }
        let i = raw.preparingForDisplay() ?? raw; kept[n] = i; return i
        #endif
    }
    /// Reads them all in the background when the app starts, so that no menu has to wait for them.
    nonisolated static func warm() {
        #if !os(WASI)
        DispatchQueue.global(qos: .utility).async {
            var l: [String: UIImage] = [:]; for u in Bundle.main.urls(forResourcesWithExtension: "webp", subdirectory: nil) ?? [] { let n = u.deletingPathExtension().lastPathComponent; if n.hasPrefix("toy_"), let d = try? Data(contentsOf: u), let i = UIImage(data: d) { l[String(n.dropFirst(4))] = i.preparingForDisplay() ?? i } }
            let all = l; DispatchQueue.main.async { kept.merge(all) { a, _ in a } }
        }
        #endif
    }
    var body: some View { Group { if let i = Toy.image(name) { Image(uiImage: i).resizable().interpolation(.medium).scaledToFit() } else { Color.clear } }.frame(width: size, height: size).saturation(dim ? 0.15 : 1).opacity(dim ? 0.55 : 1).accessibilityHidden(true) }

    /// Which toy stands for one of Apple's signs.
    nonisolated static func of(_ sign: String) -> String? { signs[sign] }
    nonisolated private static let signs: [String: String] = [
        "sterlingsign.circle.fill": "money", "banknote.fill": "money", "tag.fill": "tag", "bubble.left.fill": "wants", "quote.bubble.fill": "feed", "heart.fill": "heart", "list.bullet.clipboard.fill": "rules",
        "arrow.up.to.line": "roof", "square.dashed": "land", "graduationcap.fill": "cap", "wrench.and.screwdriver.fill": "tools", "key.fill": "key", "signature": "sponsors", "building.2.fill": "rivals",
        "photo.on.rectangle.angled": "album", "newspaper.fill": "news", "gearshape.fill": "settings", "calendar.badge.clock": "today", "speaker.wave.2.fill": "sound", "hand.tap.fill": "touch", "infinity": "endless",
        "arrow.up.left.and.arrow.down.right": "view", "square.and.arrow.up": "messages", "square.and.arrow.down": "messages", "door.left.hand.open": "door", "person.fill": "team", "person.2.fill": "team", "person.3.fill": "team",
        "sun.max.fill": "sun", "cloud.sun.fill": "fair", "cloud.fill": "cloudy", "cloud.rain.fill": "rain", "cloud.bolt.rain.fill": "storm", "thermometer.sun.fill": "heat", "thermometer.snowflake": "frost", "cloud.snow.fill": "snow",
        "drop.fill": "drop", "toilet.fill": "toilet", "shoe.fill": "shoe", "chair.fill": "chair", "takeoutbag.and.cup.and.straw.fill": "coffee", "arrow.triangle.2.circlepath": "fresh", "sparkles": "clean", "hourglass": "queue", "flame.fill": "flame", "tortoise.fill": "tortoise", "figure.climbing": "harness",
        "lizard.fill": "rex", "megaphone.fill": "megaphone", "figure.run": "runaway", "tornado": "tornado", "nose.fill": "stink",
        "music.mic": "mic", "party.popper.fill": "party", "trophy.fill": "prizes", "stopwatch.fill": "stopwatch", "star.fill": "star", "video.fill": "film", "calendar.badge.checkmark": "events", "calendar": "events", "gift.fill": "gift", "link": "carabiner",
        "flag.fill": "goals", "flag.2.crossed.fill": "goals", "house.fill": "gym", "hammer.fill": "build", "waveform": "buzz", "lock.fill": "lock", "hand.raised.fill": "bell", "exclamationmark.triangle.fill": "warn", "checkmark.seal.fill": "tick"]
}
/// A few words with a toy in front of them.
struct ToyLabel: View { var text: String, toy: String, size: CGFloat
    init(_ t: String, _ toy: String, _ size: CGFloat = 32) { text = t; self.toy = toy; self.size = size }
    var body: some View { HStack(spacing: 8) { Toy(toy, size); Text(text) } } }

// ---------------------------------------------------------------- pieces
/// Something you could pick up: rounded, lit from above, with a darker edge along the bottom that it stands on.
struct Chunk: View { var fill: Color, r: CGFloat, lip: CGFloat = 3, shine = 1.0
    private static let light = LinearGradient(colors: [Color.white.opacity(0.17), Color.white.opacity(0.02), Color.black.opacity(0.1)], startPoint: .top, endPoint: .bottom)
    private static let rim = LinearGradient(colors: [Color.white.opacity(0.5), Color.white.opacity(0.08)], startPoint: .top, endPoint: .center)
    var body: some View { let s = RoundedRectangle(cornerRadius: r, style: .continuous)
        if Skin.pixel { Tile(fill: fill, r: r) } else { ZStack { s.fill(fill); s.fill(Color.black.opacity(0.36)); ZStack { s.fill(fill); s.fill(Chunk.light); s.strokeBorder(Chunk.rim, lineWidth: 1.2).opacity(shine) }.padding(.bottom, lip) } } }
}
/// Rows of small dots, very faint, like the bolt holes in a climbing wall.
struct Dots: View {
    private static let one: Image = { let f = UIGraphicsImageRendererFormat(); f.opaque = false; f.scale = 3; let i = UIGraphicsImageRenderer(size: CGSize(width: 26, height: 26), format: f).image { c in UIColor(white: 0, alpha: 0.2).setFill(); c.cgContext.fillEllipse(in: CGRect(x: 11.2, y: 11.2, width: 3.6, height: 3.6)) }; return Image(uiImage: i).resizable(resizingMode: .tile) }()
    var body: some View { Dots.one.allowsHitTesting(false).accessibilityHidden(true) } }
/// What the menus are printed on.
struct Paper: View { var body: some View { if Skin.pixel { Ink.deep } else { ZStack { LinearGradient(colors: [Ink.c(0x2b3869), Ink.c(0x182142)], startPoint: .top, endPoint: .bottom); Dots() } } } }
/// Gives a little when it's pressed.
struct Squash: ButtonStyle { func makeBody(configuration c: Configuration) -> some View { c.label.contentShape(.rect).scaleEffect(c.isPressed ? 0.94 : 1).animation(.spring(response: 0.22, dampingFraction: 0.55), value: c.isPressed) } }
extension ButtonStyle where Self == Squash { static var squash: Squash { Squash() } }
/// An amount of money, or a word, on something bright.
struct Pill: View { var text: String, fill = Ink.go, ink = Ink.dark
    init(_ t: String, _ fill: Color = Ink.go, _ ink: Color = Ink.dark) { text = t; self.fill = fill; self.ink = ink }
    var body: some View { Text(text).font(.uiFootnote.bold()).monospacedDigit().lineLimit(1).foregroundStyle(ink).padding(.horizontal, 10).padding(.top, 5).padding(.bottom, 7).background { Chunk(fill: fill, r: 10, lip: 2) } } }

// ---------------------------------------------------------------- where you are
/// The colour and the toy at the top of a page, and whether there's a page to go back to.
struct Marquee { var hue = Ink.navy, toy = "gym", back = false }
private struct MarqueeKey: EnvironmentKey { static var defaultValue: Marquee { Marquee() } }
extension EnvironmentValues { var banner: Marquee { get { self[MarqueeKey.self] } set { self[MarqueeKey.self] = newValue } } }

extension Panel {
    var banner: Marquee { switch self { case .build: Marquee(hue: Ink.sea, toy: "build"); case .team: Marquee(hue: Ink.grape, toy: "team"); case .gym: Marquee(hue: Ink.ocean, toy: "gym"); case .grow: Marquee(hue: Ink.ocean, toy: "roof"); case .wants: Marquee(hue: Ink.rose, toy: "wants"); case .goals: Marquee(hue: Ink.leaf, toy: "goals"); case .money: Marquee(hue: Ink.leaf, toy: "money"); case .nights: Marquee(hue: Ink.tangerine, toy: "events"); case .news: Marquee(hue: Ink.navy, toy: "news"); case .town: Marquee(hue: Ink.ocean, toy: "fair"); case .settings: Marquee(hue: Ink.navy, toy: "settings") } }
}
extension TownTab { var banner: Marquee { switch self { case .today: Marquee(hue: Ink.ocean, toy: "fair"); case .talk: Marquee(hue: Ink.rose, toy: "feed"); case .sponsors: Marquee(hue: Ink.leaf, toy: "sponsors"); case .rules: Marquee(hue: Ink.sea, toy: "rules"); case .rivals: Marquee(hue: Ink.tangerine, toy: "rivals"); case .regulars: Marquee(hue: Ink.rose, toy: "heart"); case .photos: Marquee(hue: Ink.grape, toy: "album") } } }
extension Page {
    var banner: Marquee { var b: Marquee
        switch self { case .money: b = Panel.money.banner; case .prices: b = Marquee(hue: Ink.leaf, toy: "tag"); case .wants: b = Panel.wants.banner; case .headroom: b = Panel.grow.banner; case .courses: b = Marquee(hue: Ink.grape, toy: "cap"); case .better: b = Marquee(hue: Ink.sea, toy: "tools"); case .prizes: b = Marquee(hue: Ink.tangerine, toy: "carabiner"); case .news: b = Panel.news.banner
        case .timetable: b = Marquee(hue: Ink.grape, toy: "today"); case .hire: b = Marquee(hue: Ink.grape, toy: "faces"); case .worker: b = Panel.team.banner; case let .town(t): b = t.banner; case .settings: b = Panel.settings.banner; case .land: b = Marquee(hue: Ink.sea, toy: "land") }
        b.back = true; return b }
}
extension Pick { var banner: Marquee { switch self { case .person: Marquee(hue: Ink.grape, toy: "team"); case .object: Marquee(hue: Ink.sea, toy: "sofa"); case .wall: Marquee(hue: Ink.tangerine, toy: "wall") } } }

/// The top of a page: what it's called, the way back, and the way out.
struct PanelHead: View { @Environment(Game.self) private var game; @Environment(\.banner) private var banner; @Environment(\.dismiss) private var dismiss; var title: String; var sub: String?
    var body: some View {
        HStack(spacing: 10) {
            if banner.back { round("chevron.left", "Back") { game.tap(); dismiss() }.accessibilityIdentifier("back") }
            Toy(banner.toy, 50).padding(.vertical, -5)
            VStack(alignment: .leading, spacing: 1) { Text(title).font(.uiTitle2).lineLimit(2).minimumScaleFactor(0.65).accessibilityAddTraits(.isHeader); if let sub { Text(sub).font(.uiFootnote.weight(.medium)).opacity(0.95).lineLimit(3).fixedSize(horizontal: false, vertical: true) } }
            Spacer(minLength: 4)
            round("xmark", "Close") { game.shut() }.accessibilityIdentifier("close")
        }.foregroundStyle(.white).padding(.horizontal, 12).padding(.top, 18).padding(.bottom, 11).frame(maxWidth: .infinity, alignment: .leading).background { back.ignoresSafeArea(edges: [.top, .horizontal]) }.padding(.bottom, 8) }
    private func round(_ i: String, _ t: String, _ go: @escaping () -> Void) -> some View { Button(action: go) { Sign(i).font(.system(size: 17, weight: .heavy)).frame(width: 40, height: 40).background { Chunk(fill: Ink.deep.opacity(0.55), r: 14, lip: 2, shine: 0.5) }.frame(width: 44, height: 44) }.buttonStyle(.squash).accessibilityLabel(t) }
    private var back: some View { ZStack(alignment: .bottom) { banner.hue; LinearGradient(colors: [Color.white.opacity(0.2), Color.clear, Color.black.opacity(0.1)], startPoint: .top, endPoint: .bottom); Glint().fill(Color.white.opacity(0.1)); Color.black.opacity(0.28).frame(height: 3) } }
}
/// Two slanting bands of light, the way they cross something glossy.
struct Glint: SwiftUI.Shape {
    func path(in r: CGRect) -> Path { var p = Path(); let h: CGFloat = r.height * 0.5, bands: [(CGFloat, CGFloat)] = [(0.58, 0.16), (0.8, 0.05)]; for (a, w) in bands { let x = r.minX + r.width * a, d = r.width * w; p.move(to: CGPoint(x: x + h, y: r.minY)); p.addLine(to: CGPoint(x: x + h + d, y: r.minY)); p.addLine(to: CGPoint(x: x - h + d, y: r.maxY)); p.addLine(to: CGPoint(x: x - h, y: r.maxY)); p.closeSubpath() }; return p } }

// ---------------------------------------------------------------- big buttons that lead somewhere
/// One place to go, as a big picture with its name under it.
struct Tablet: View { var to: Page, icon: String, title: String, value: String = "", wants = 0
    init(_ to: Page, _ icon: String, _ title: String, _ value: String = "", wants: Int = 0) { self.to = to; self.icon = icon; self.title = title; self.value = value; self.wants = wants }
    var body: some View {
        NavigationLink(value: to) { VStack(spacing: 2) { Toy(icon, 52); Text(title).font(.uiFootnote.bold()).multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.8).frame(minHeight: 32); Text(value.isEmpty ? " " : value).font(.uiCaption2.weight(.medium)).foregroundStyle(Ink.text2).lineLimit(1).minimumScaleFactor(0.7).monospacedDigit() }.padding(.horizontal, 5).padding(.top, 9).padding(.bottom, 9).frame(maxWidth: .infinity).card(to.banner.hue, r: 20).overlay(alignment: .topTrailing) { Count(n: wants).offset(x: 4, y: -5) } }
            .buttonStyle(.squash).accessibilityElement(children: .combine).accessibilityIdentifier("go-\(title)") }
}
/// Three to a row.
struct Tablets: View { var title: String, all: [Tablet]
    init(_ t: String, _ l: [Tablet]) { title = t; all = l }
    var body: some View { VStack(alignment: .leading, spacing: 10) { Heading(title); ForEach(Array(stride(from: 0, to: all.count, by: 3)), id: \.self) { i in HStack(alignment: .top, spacing: 10) { ForEach(i..<(i + 3), id: \.self) { j in if j < all.count { all[j] } else { Color.clear.frame(maxWidth: .infinity).frame(height: 1) } } } } } }
}
/// A wide button that leads to another page.
struct Signpost: View { var to: Page, toy: String, title: String, value = ""
    init(_ to: Page, _ toy: String, _ title: String, _ value: String = "") { self.to = to; self.toy = toy; self.title = title; self.value = value }
    var body: some View { NavigationLink(value: to) { HStack(spacing: 12) { Toy(toy, 40); Text(title).font(.uiHeadline); Spacer(minLength: 6); if !value.isEmpty { Text(value).font(.uiSubheadline.bold()).monospacedDigit().foregroundStyle(Ink.go) }; Sign("chevron.right").font(.uiFootnote.bold()).foregroundStyle(Ink.text2) }.padding(.horizontal, 12).padding(.vertical, 8).card(Ink.panel2, r: 18) }.buttonStyle(.squash) }
}
/// Somewhere to type what you're looking for.
struct Finder: View { @Binding var text: String; var hint: String; @FocusState private var typing: Bool
    var body: some View {
        HStack(spacing: 8) { Toy("look", 28); TextField("", text: $text, prompt: Text(hint).foregroundColor(Ink.text2)).font(.uiBody).focused($typing).submitLabel(.search).autocorrectionDisabled().accessibilityLabel("Search")
            if !text.isEmpty { Button { text = ""; typing = false } label: { Sign("xmark").font(.uiFootnote.bold()).frame(width: 40, height: 40) }.buttonStyle(.squash).accessibilityLabel("Clear") } }
            .padding(.leading, 10).padding(.trailing, 4).frame(minHeight: 46).background { RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Ink.c(0x0f1631).opacity(0.75)) }.contentShape(.rect).onTapGesture { typing = true } }
}
