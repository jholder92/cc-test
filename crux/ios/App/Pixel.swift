import SwiftUI
import SceneKit
import CoreText

/// Which look the game is in. Views read it as they're made, and all of them are made again when it changes.
enum Skin {
    nonisolated(unsafe) static var pixel = false
    static func ready() { for f in ["jersey15", "paytone"] { if let u = Bundle.main.url(forResource: f, withExtension: "ttf") { CTFontManagerRegisterFontsForURL(u as CFURL, .process, nil) } }; Toy.warm() }
    /// The round, heavy lettering of names and headings.
    static func round(_ size: CGFloat, _ like: Font.TextStyle) -> Font { .custom("PaytoneOne-Regular", size: size, relativeTo: like) }
    static func face(_ size: CGFloat, _ like: Font.TextStyle) -> Font { .custom("Jersey15-Regular", size: size, relativeTo: like) }
    /// The outline of a card or a button: rounded, or with its corners cut in steps.
    static func shape(_ r: CGFloat) -> AnyShape { pixel ? AnyShape(Stepped(step: r > 12 ? 4 : 3)) : AnyShape(RoundedRectangle(cornerRadius: r)) }
}
/// The app's lettering, in whichever look it's in.
extension Font {
    static var uiTitle: Font { Skin.pixel ? Skin.face(31, .title) : Skin.round(28, .title) }
    static var uiTitle2: Font { Skin.pixel ? Skin.face(27, .title2) : Skin.round(21, .title2) }
    static var uiTitle3: Font { Skin.pixel ? Skin.face(24, .title3) : Skin.round(18, .title3) }
    static var uiHeadline: Font { Skin.pixel ? Skin.face(21, .headline) : .system(.headline, design: .rounded).weight(.bold) }
    static var uiBody: Font { Skin.pixel ? Skin.face(20, .body) : .system(.body, design: .rounded) }
    static var uiSubheadline: Font { Skin.pixel ? Skin.face(18, .subheadline) : .system(.subheadline, design: .rounded) }
    static var uiFootnote: Font { Skin.pixel ? Skin.face(16.5, .footnote) : .system(.footnote, design: .rounded) }
    static var uiCaption: Font { Skin.pixel ? Skin.face(15.5, .caption) : .system(.caption, design: .rounded) }
    static var uiCaption2: Font { Skin.pixel ? Skin.face(14.5, .caption2) : .system(.caption2, design: .rounded) }
}
/// A rectangle with two square steps out of each corner.
struct Stepped: SwiftUI.Shape { var step: CGFloat = 4
    func path(in r: CGRect) -> Path { let s = step, x0 = r.minX, x1 = r.maxX, y0 = r.minY, y1 = r.maxY; var p = Path()
        let l: [CGPoint] = [CGPoint(x: x0 + 2 * s, y: y0), CGPoint(x: x1 - 2 * s, y: y0), CGPoint(x: x1 - 2 * s, y: y0 + s), CGPoint(x: x1 - s, y: y0 + s), CGPoint(x: x1 - s, y: y0 + 2 * s), CGPoint(x: x1, y: y0 + 2 * s), CGPoint(x: x1, y: y1 - 2 * s), CGPoint(x: x1 - s, y: y1 - 2 * s), CGPoint(x: x1 - s, y: y1 - s), CGPoint(x: x1 - 2 * s, y: y1 - s), CGPoint(x: x1 - 2 * s, y: y1), CGPoint(x: x0 + 2 * s, y: y1), CGPoint(x: x0 + 2 * s, y: y1 - s), CGPoint(x: x0 + s, y: y1 - s), CGPoint(x: x0 + s, y: y1 - 2 * s), CGPoint(x: x0, y: y1 - 2 * s), CGPoint(x: x0, y: y0 + 2 * s), CGPoint(x: x0 + s, y: y0 + 2 * s), CGPoint(x: x0 + s, y: y0 + s), CGPoint(x: x0 + 2 * s, y: y0 + s)]
        p.addLines(l); p.closeSubpath(); return p }
}
/// A card in the pixel look: a dark outline, light along the top and shade along the bottom.
struct Tile: View { var fill: Color, r: CGFloat
    var body: some View { let s: CGFloat = r > 12 ? 4 : 3, o = Stepped(step: s)
        ZStack { o.fill(Ink.c(0x0b2536)); o.fill(fill).overlay(alignment: .top) { Color.white.opacity(0.28).frame(height: 2) }.overlay(alignment: .bottom) { Color.black.opacity(0.28).frame(height: 3) }.clipShape(o).padding(2) } }
}

/// A small picture beside some words. In the pixel look it's one of the drawn ones, or else the usual sign turned into squares.
struct Sign: View { var name: String; init(_ n: String) { name = n }
    static let sheet: UIImage? = Bundle.main.url(forResource: "px_icons", withExtension: "png").flatMap { UIImage(contentsOfFile: $0.path) }
    static let drawn: [String: Int] = ["camera.fill": 0, "sparkles": 1, "banknote.fill": 2, "trash": 3, "bolt.fill": 4, "paintbrush.fill": 5, "hammer.fill": 6, "graduationcap.fill": 7, "chart.bar.fill": 8, "cloud.fill": 9, "checkmark.seal.fill": 10, "calendar": 14, "person.text.rectangle.fill": 15, "cloud.sun.fill": 16, "snowflake": 18, "flag.fill": 19, "flag.checkered": 19, "arrow.up.circle.fill": 20, "house.fill": 21, "heart.fill": 22, "thermometer.sun.fill": 23, "lock.fill": 26, "magnifyingglass": 27, "megaphone.fill": 28, "envelope.fill": 29, "moon.fill": 31, "trophy.fill": 33, "cloud.rain.fill": 34, "building.2.fill": 35, "checklist": 38, "gearshape.fill": 40, "cloud.snow.fill": 41, "star.fill": 43, "cloud.bolt.fill": 44, "cloud.bolt.rain.fill": 44, "sun.max.fill": 45, "tag.fill": 46, "person.2.fill": 47, "person.3.fill": 47, "clock.fill": 48, "bubble.left.fill": 50]
    nonisolated(unsafe) private static var kept: [String: UIImage] = [:]
    private static func cut(_ i: Int) -> UIImage? { let k = "#\(i)"; if let u = kept[k] { return u }; guard let c = sheet?.cgImage?.cropping(to: CGRect(x: i % 9 * 24, y: i / 9 * 24, width: 24, height: 24)) else { return nil }; let u = UIImage(cgImage: c); kept[k] = u; return u }
    /// Any sign, on a grid of 14 squares.
    private static func squares(_ n: String) -> UIImage? {
        #if os(WASI)
        return nil
        #else
        if let u = kept[n] { return u }; let N = 14; guard let s = UIImage(systemName: n, withConfiguration: UIImage.SymbolConfiguration(pointSize: 60, weight: .bold)) else { return nil }; let f = UIGraphicsImageRendererFormat(); f.scale = 1; f.opaque = false
        let k = CGFloat(N) / max(s.size.width, s.size.height), w = s.size.width * k, h = s.size.height * k; let small = UIGraphicsImageRenderer(size: CGSize(width: N, height: N), format: f).image { _ in s.withTintColor(.white, renderingMode: .alwaysOriginal).draw(in: CGRect(x: (CGFloat(N) - w) / 2, y: (CGFloat(N) - h) / 2, width: w, height: h)) }
        guard let c = small.cgImage, let g = CGContext(data: nil, width: N, height: N, bitsPerComponent: 8, bytesPerRow: N * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }; g.draw(c, in: CGRect(x: 0, y: 0, width: N, height: N)); guard let d = g.data?.bindMemory(to: UInt8.self, capacity: N * N * 4) else { return nil }
        for i in 0..<(N * N) { let on: UInt8 = d[i * 4 + 3] > 110 ? 255 : 0; for j in 0..<4 { d[i * 4 + j] = on } }; guard let o = g.makeImage() else { return nil }; let u = UIImage(cgImage: o).withRenderingMode(.alwaysTemplate); kept[n] = u; return u
        #endif
    }
    var body: some View { if Skin.pixel, let i = Sign.drawn[name], let u = Sign.cut(i) { Image(uiImage: u).resizable().interpolation(.none).frame(width: 24, height: 24).accessibilityHidden(true) } else if Skin.pixel, let u = Sign.squares(name) { Image(uiImage: u).resizable().interpolation(.none).frame(width: 17, height: 17).accessibilityHidden(true) } else { Image(systemName: name) } }
}

/// The gym as pixel art. It's the same gym, drawn with one pixel for each point of the screen, from straight corners and without any perspective, and then given outlines and fewer colours. So whatever is new in one look is in the other as well.
enum PixelArt {
    /// How far off the camera stands, and the nearest and furthest things it sees.
    static let away = 120.0, near = 1.0, far = 320.0
    #if os(WASI)
    static func dress(_ v: SCNView, _ on: Bool) {}
    #else
    private static let ink = """
    #include <metal_stdlib>
    using namespace metal;
    struct PxIn { float4 position [[attribute(0)]]; };
    struct PxOut { float4 position [[position]]; float2 uv; };
    vertex PxOut gymPixelVertex(PxIn in [[stage_in]]) { PxOut o; o.position = float4(in.position.xy, 0.0, 1.0); o.uv = float2((in.position.x + 1.0) * 0.5, (1.0 - in.position.y) * 0.5); return o; }
    fragment float4 gymPixelFragment(PxOut in [[stage_in]], texture2d<float> shot [[texture(0)]], depth2d<float> deep [[texture(1)]]) {
        int2 size = int2(shot.get_width(), shot.get_height()), at = clamp(int2(in.uv * float2(size)), int2(0), size - 1); uint2 here = uint2(at);
        int2 most = size - 1; uint2 l = uint2(clamp(at - int2(1, 0), int2(0), most)), r = uint2(clamp(at + int2(1, 0), int2(0), most)), u = uint2(clamp(at - int2(0, 1), int2(0), most)), d = uint2(clamp(at + int2(0, 1), int2(0), most));
        // metres from the camera; nearest is one, furthest is nought
        float span = FAR - NEAR; float z = (1.0 - deep.read(here)) * span, zl = (1.0 - deep.read(l)) * span, zr = (1.0 - deep.read(r)) * span, zu = (1.0 - deep.read(u)) * span, zd = (1.0 - deep.read(d)) * span;
        float step = max(max(zl, zr), max(zu, zd)) - z, bend = max(fabs(zl + zr - 2.0 * z), fabs(zu + zd - 2.0 * z)), curve = zl + zr + zu + zd - 4.0 * z;
        bool edge = step > 0.16 && bend > 0.12;
        float3 c = pow(clamp(shot.read(here).rgb, 0.0, 1.0), float3(1.0 / 2.2)); float grey = dot(c, float3(0.3, 0.59, 0.11)); c = clamp(float3(grey) + (c - grey) * 1.35, 0.0, 1.0); c = clamp(pow(c, float3(0.82)) * 1.06, 0.0, 1.0);
        const float bayer[16] = {0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5}; float grain = bayer[(at.y & 3) * 4 + (at.x & 3)] / 16.0 - 0.47;
        float top = max(max(c.r, c.g), max(c.b, 0.001)), flat_ = clamp(round(top * 9.0 + grain * 0.22) / 9.0, 0.06, 1.0); c = round(c / top * flat_ * 24.0) / 24.0;
        if (edge) { c = c * 0.32 + float3(0.02, 0.02, 0.06); } else if (curve > 0.035 && curve < 0.5) { c = clamp(c * 1.16 + 0.03, 0.0, 1.0); } else if (curve < -0.05 && curve > -1.0) { c *= 0.82; }
        return float4(pow(clamp(c, 0.0, 1.0), float3(2.2)), 1.0);
    }
    """
    nonisolated(unsafe) private static var made: SCNTechnique?
    static func technique(_ d: MTLDevice?) -> SCNTechnique? {
        if let m = made { return m }; guard let d else { return nil }; let src = ink.replacingOccurrences(of: "FAR", with: "\(far)").replacingOccurrences(of: "NEAR", with: "\(near)")
        let plan: [String: Any] = ["sequence": ["gym", "ink"], "symbols": [String: Any](), "targets": ["gymShot": ["type": "color"], "gymDeep": ["type": "depth"]],
            "passes": ["gym": ["draw": "DRAW_SCENE", "inputs": [String: Any](), "outputs": ["color": "gymShot", "depth": "gymDeep"], "colorStates": ["clear": true, "clearColor": "sceneBackground"], "depthStates": ["clear": true]],
                       "ink": ["draw": "DRAW_QUAD", "metalVertexShader": "gymPixelVertex", "metalFragmentShader": "gymPixelFragment", "inputs": ["shot": "gymShot", "deep": "gymDeep"], "outputs": ["color": "COLOR"]]]]
        do { let l = try d.makeLibrary(source: src, options: nil); guard let t = SCNTechnique(dictionary: plan) else { print("PIXEL no technique"); return nil }; t.library = l; made = t; return t } catch { print("PIXEL \(error)"); return nil }
    }
    static func dress(_ v: SCNView, _ on: Bool) {
        v.usesReverseZ = true; v.antialiasingMode = on ? .none : .multisampling4X; v.layer.magnificationFilter = on ? .nearest : .linear; v.contentScaleFactor = on ? 1 : (v.window?.screen.scale ?? UITraitCollection.current.displayScale); v.technique = on ? technique(v.device) : nil
    }
    #endif
    /// A menu picture with squares you can see.
    static func coarse(_ i: UIImage) -> UIImage { let k = min(1, 112 / max(i.size.width, 1)), f = UIGraphicsImageRendererFormat(); f.scale = 1; f.opaque = false; let s = CGSize(width: (i.size.width * k).rounded(), height: (i.size.height * k).rounded()); return UIGraphicsImageRenderer(size: s, format: f).image { _ in i.draw(in: CGRect(origin: .zero, size: s)) } }
}

/// 3D or pixel art.
struct LookPicker: View { @Environment(Game.self) private var game
    private func one(_ t: String, _ on: Bool, _ px: Bool) -> some View { Button { if game.pixel != px { game.pixel = px }; game.tap() } label: { Text(t).font(.uiSubheadline.bold()).foregroundStyle(on ? Ink.deep : Color.white).frame(maxWidth: .infinity, minHeight: 44).background(on ? Color.white : Ink.panel3, in: Skin.shape(14)).contentShape(.rect) }.buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : []).accessibilityIdentifier(px ? "look-pixel" : "look-3d") }
    var body: some View { HStack(spacing: 8) { one("3D", !game.pixel, false); one("Pixel art", game.pixel, true) }.padding(6).pane(20).accessibilityElement(children: .contain).accessibilityLabel("Look") }
}
