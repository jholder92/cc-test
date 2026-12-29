import SceneKit
import Metal
import UIKit

/// How a surface wears and shines beyond its pictures.
struct Finish {
    /// slow, room-sized changes of tone; how much those change the shine; a clear coat on top; a fine cast grain; a person's skin, hair and clothes; a climbing hold, rough where you grip it and glossy or steel where it says so; a fall mat; how much light soaks through it, like ice or a paper shade; leaves
    var macro = 0.0, polish = 0.0, coat = 0.0, grit = 0.0, thin = 0.0, folk = false, mould = false, pad = false, leaf = false
    static let all: [String: Finish] = ["f_gloss": Finish(coat: 0.9), "d_foam": Finish(macro: 0.1), "d_skin": Finish(macro: 0.06, coat: 0.25), "d_water": Finish(coat: 1), "d_rock": Finish(macro: 0.3), "d_ice": Finish(polish: 0.3, coat: 0.9, thin: 0.8), "x_ice": Finish(polish: 0.3, coat: 0.9, thin: 0.8), "x_water": Finish(coat: 1), "x_clear": Finish(coat: 1), "x_beer": Finish(coat: 1), "x_rock": Finish(macro: 0.3), "d_curtain": Finish(coat: 0.8, thin: 0.6), "f_paint": Finish(coat: 0.12), "f_plastic": Finish(coat: 0.2), "f_glass": Finish(coat: 1), "f_hide": Finish(coat: 0.1), "f_stone": Finish(polish: 0.4, coat: 0.35), "f_tile": Finish(polish: 0.5, coat: 0.6), "f_oak": Finish(macro: 0.08, polish: 0.4, coat: 0.08), "f_walnut": Finish(macro: 0.08, polish: 0.4), "foliage leaf": Finish(leaf: true), "floor_concrete": Finish(macro: 0.24, polish: 1, coat: 1), "floor_tile": Finish(polish: 0.9, coat: 0.7), "stock": Finish(macro: 0.26), "mat": Finish(macro: 0.16, polish: 0.35), "plaster": Finish(macro: 0.12), "dado": Finish(macro: 0.14, polish: 0.5), "slate": Finish(macro: 0.4, polish: 0.4), "asphalt": Finish(macro: 0.42, polish: 0.35), "ground": Finish(macro: 0.4, polish: 0.35), "flags": Finish(macro: 0.24, polish: 0.2), "lawn": Finish(macro: 0.5), "soil": Finish(macro: 0.4), "townBrick": Finish(macro: 0.3), "kerb": Finish(macro: 0.2), "stone": Finish(macro: 0.14), "roadPaint": Finish(macro: 0.5), "volume": Finish(macro: 0.06, grit: 0.22), "joinery": Finish(polish: 0.3), "ceramic": Finish(coat: 0.9), "townGlass": Finish(coat: 1), "carPaint": Finish(coat: 1), "carGlass": Finish(coat: 1), "glass": Finish(coat: 1), "h_block": Finish(macro: 0.1, polish: 0.15), "h_paint": Finish(macro: 0.06, coat: 0.1), "h_gloss": Finish(coat: 0.8), "panel": Finish(macro: 0.12, polish: 0.12), "fabric": Finish(folk: true), "t_red": Finish(macro: 0.3), "t_stock": Finish(macro: 0.3), "t_dark": Finish(macro: 0.3), "t_render": Finish(macro: 0.2), "t_ashlar": Finish(macro: 0.2), "t_slate": Finish(macro: 0.3, polish: 0.4), "t_clay": Finish(macro: 0.3), "t_lead": Finish(macro: 0.3), "t_gloss": Finish(coat: 0.8), "t_flat": Finish(coat: 0.1), "t_pane": Finish(coat: 1), "t_carbody": Finish(coat: 1), "t_carbody2": Finish(coat: 1), "t_tarmac": Finish(macro: 0.42, polish: 0.35), "t_paving": Finish(macro: 0.24, polish: 0.2), "t_leaf": Finish(leaf: true)]
}

/// The game's own shading, added to what SceneKit does: light that has bounced round the room, soft shadows under people, reflections, skin, hair and cloth, and a film-like finish.
/// The words between the ``` marks are Metal. tools/look draws pictures with the very same words on a computer without a Mac.
enum Look {
    static let device = MTLCreateSystemDefaultDevice()
    private static func texture(_ f: MTLPixelFormat, _ w: Int, _ h: Int, mips: Bool = false) -> MTLTexture? { let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: f, width: max(1, w), height: max(1, h), mipmapped: mips); d.usage = .shaderRead; d.storageMode = .shared; return device?.makeTexture(descriptor: d) }
    static let crowd = 40
    /// Row 0 and 1: each person's hips and chest. Row 2: how many there are, the open air, the sky's colours, how cloudy it is, and how much rain and snow is lying. Row 3: the sizes of the room.
    static let table = texture(.rgba32Float, crowd, 4), mirror = texture(.rgba16Float, LightField.around.w, LightField.around.h, mips: true)
    static private(set) var glow = room()
    private static func room() -> MTLTexture? { let g = LightField.grid; return texture(.rgba16Float, g.px * g.py, g.pz * 4) }
    /// Before anything is made for a new building, or one with a taller roof.
    static func measure() { sizes = room5(); glow = room() }
    private static func plain(_ k: UIColor) -> UIImage { Picture.draw(4, 4) { c in c.setFillColor(k.cgColor); c.fill(CGRect(x: 0, y: 0, width: 4, height: 4)) } }
    private static let white = plain(.white)
    private static func bind(_ m: SCNMaterial, _ t: MTLTexture?, _ name: String) { if let t { m.setValue(SCNMaterialProperty(contents: t), forKey: name) } }
    /// Where the lattice of light starts, how many points it has, and the room's corners and middle. They go in with the table, so that a room of any size uses the same shaders. Written into the shaders themselves, every extension meant making all of them again, which took longer than anything else.
    static private(set) var sizes = room5()
    private static func room5() -> [F4] { let g = LightField.grid, b = Gym.bounds, H = Content.shared.arch.height, e = LightField.eye; func q(_ x: Double, _ y: Double, _ z: Double) -> F4 { F4(Float(x), Float(y), Float(z), 0) }; return [q(g.x, g.y, g.z), q(Double(g.px), Double(g.py), Double(g.pz)), q(b.x0, 0, b.z0), q(b.x1, H + 1.5, b.z1), q(e.x, e.y, e.z)] }
    /// Half the size for the graphics chip. Slow enough to be worth doing away from the main thread.
    static func halves(_ p: [F4]) -> [SIMD4<Float16>] { var q = [SIMD4<Float16>](repeating: SIMD4<Float16>(), count: p.count); p.withUnsafeBufferPointer { a in q.withUnsafeMutableBufferPointer { b in for i in 0..<a.count { b[i] = SIMD4<Float16>(a[i]) } } }; return q }
    static func fill(_ t: MTLTexture?, _ q: [SIMD4<Float16>], level: Int = 0) { guard let t else { return }; let w = max(1, t.width >> level), h = max(1, t.height >> level); guard q.count >= w * h else { return }; q.withUnsafeBytes { t.replace(region: MTLRegionMake2D(0, 0, w, h), mipmapLevel: level, withBytes: $0.baseAddress!, bytesPerRow: w * 8) } }
    static func fill(_ t: MTLTexture?, _ p: [F4], level: Int = 0, half: Bool = true) { guard let t else { return }; let w = max(1, t.width >> level), h = max(1, t.height >> level), r = MTLRegionMake2D(0, 0, w, h); guard p.count >= w * h else { return }
        if half { fill(t, Look.halves(p), level: level) } else { p.withUnsafeBytes { t.replace(region: r, mipmapLevel: level, withBytes: $0.baseAddress!, bytesPerRow: w * 16) } } }

    /// `glows`: it has light of its own. `tint`: its picture is multiplied by a colour.
    static func dress(_ m: SCNMaterial, _ f: Finish, glows: Bool = false, tint: Bool = false) {
        if m.lightingModel == .constant { m.shaderModifiers = [.fragment: film]; return }
        var flags = ["#define GYM_MACRO \(Float(f.macro))", "#define GYM_POLISH \(Float(f.polish))", "#define GYM_COAT \(Float(f.coat))", "#define GYM_GRIT \(Float(f.grit))", "#define GYM_THIN \(Float(f.thin))"]
        if f.leaf { flags.append("#define GYM_LEAF") }
        if glows { flags.append("#define GYM_GLOWS") } else { m.emission.contents = UIColor(white: 0.02, alpha: 1) }
        if f.folk || f.pad { flags.append(f.pad ? "#define GYM_PAD" : "#define GYM_FOLK"); for (i, p) in [m.diffuse, m.multiply, m.emission].enumerated() { p.contents = white; p.mappingChannel = i } } else if f.mould { flags.append("#define GYM_MOULD"); m.diffuse.contents = white; m.diffuse.mappingChannel = 0 } else if tint { flags.append("#define GYM_TINT") }
        // a surface with no picture at all is not drawn once it has shading of its own, so plain colours are pictures too
        if let k = m.diffuse.contents as? UIColor { m.diffuse.contents = plain(k); m.diffuse.mappingChannel = 0 }
        // these are filled in below, but only if SceneKit thinks there is something there to begin with
        m.selfIllumination.contents = UIColor(white: 0.5, alpha: 1)
        m.shaderModifiers = [.surface: "#pragma arguments\ntexture2d<float> gymGlow;\ntexture2d<float> gymMirror;\ntexture2d<float> gymTable;\n#pragma declaration\n" + flags.joined(separator: "\n") + "\n" + noise + light + "\n#pragma body\n" + surface, .fragment: film]
        bind(m, glow, "gymGlow"); bind(m, mirror, "gymMirror"); bind(m, table, "gymTable")
    }
    static func sky() -> SCNMaterial { let m = SCNMaterial(); m.lightingModel = .constant; m.diffuse.contents = UIColor.white; m.isDoubleSided = true; m.writesToDepthBuffer = false; m.shaderModifiers = [.fragment: "#pragma arguments\ntexture2d<float> gymTable;\n#pragma declaration\n" + noise + "\n#pragma body\n" + heavens + film]; bind(m, table, "gymTable"); return m }

    static let noise = """

    float gymHash(float2 p) { float3 q = fract(float3(p.x, p.y, p.x) * 0.1031); q += dot(q, float3(q.y, q.z, q.x) + 33.33); return fract((q.x + q.y) * q.z); }
    float gymNoise(float2 p) {
      float2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(gymHash(i), gymHash(i + float2(1.0, 0.0)), f.x), mix(gymHash(i + float2(0.0, 1.0)), gymHash(i + float2(1.0, 1.0)), f.x), f.y);
    }

    """

    static let light = """

    constexpr sampler gymSoft(filter::linear, address::clamp_to_edge);
    constexpr sampler gymRound(filter::linear, mip_filter::linear, s_address::repeat, t_address::clamp_to_edge);
    /// one colour of the bounced light at a place in the lattice: x, y, z lean towards the light, w is how much there is
    float4 gymAt(texture2d<float> t, float3 gymN, float3 g, float channel) {
      g = clamp(g, float3(0.0), gymN - 1.0); float low = min(floor(g.y), gymN.y - 2.0), k = g.y - low;
      float2 size = float2(gymN.x * gymN.y, gymN.z * 4.0), at = float2(low * gymN.x + g.x + 0.5, channel * gymN.z + g.z + 0.5);
      return mix(t.sample(gymSoft, at / size, level(0.0)), t.sample(gymSoft, (at + float2(gymN.x, 0.0)) / size, level(0.0)), k);
    }
    float3 gymAround(texture2d<float> t, float3 d, float l) { d = normalize(d); return t.sample(gymRound, float2(atan2(d.z, d.x) * 0.15915494 + 1.0, acos(clamp(d.y, -1.0, 1.0)) * 0.31830989), level(l)).rgb; }
    /// Follows a reflection through the room, half a metre or so at a time: the colour of what it meets, and how much of it was met.
    float4 gymTrace(texture2d<float> t, float3 gymO, float3 gymN, float3 p, float3 d, float start) {
      float4 got = float4(0.0); float far = 0.35 + 0.4 * start, pace = 0.45;
      for (int i = 0; i < 13; i++) {
        float3 g = (p + d * far - gymO) * 2.0 - 0.5; if (min(g.x, min(g.y, g.z)) < 0.0 || g.x > gymN.x - 1.0 || g.y > gymN.y - 1.0 || g.z > gymN.z - 1.0) break;
        float4 c = gymAt(t, gymN, g, 3.0); c *= min(1.0, pace * 2.0); got += c * (1.0 - got.w); if (got.w > 0.96) break; far += pace; pace *= 1.13;
      }
      return got;
    }
    /// what somebody standing between here and the light takes away
    float gymShade(float3 p, float3 n, float3 d, float3 a, float3 b, float r) {
      float3 ba = b - a, oa = p - a; float baba = dot(ba, ba) + 1e-4, oad = dot(oa, d), dba = dot(d, ba), oaba = dot(oa, ba);
      float2 th = float2(-oad * baba + dba * oaba, oaba - oad * dba) / max(1e-3, baba - dba * dba);
      th.x = max(th.x, 0.02); th.y = clamp(th.y, 0.0, 1.0);
      float gap = length(a + ba * th.y - p - d * th.x) - r, cast = smoothstep(0.0, 1.0, clamp(1.5 * gap / th.x + 0.5, 0.0, 1.0));
      cast = mix(cast, 1.0, smoothstep(1.4, 3.4, th.x));
      // and the crowding right beside them, whichever way the light comes
      float3 near = a + ba * clamp(oaba / baba, 0.0, 1.0) - p; float far = length(near) + 1e-4;
      float press = clamp(dot(n, near / far) * 0.5 + 0.5, 0.0, 1.0) * r * r / (far * far);
      return cast * (1.0 - clamp(press * 0.8, 0.0, 0.6));
    }

    """

    static let surface = """

    float3 gymO = gymTable.read(uint2(0, 3)).xyz, gymN = gymTable.read(uint2(1, 3)).xyz, gymA = gymTable.read(uint2(2, 3)).xyz, gymB = gymTable.read(uint2(3, 3)).xyz, gymE = gymTable.read(uint2(4, 3)).xyz;
    float4x4 gI = scn_frame.inverseViewTransform; float3 gFlip = float3(1.0, 1.0, -1.0);
    // everything is worked out in the game's own floor plan, where z runs the other way
    float3 gP = (gI * float4(_surface.position, 1.0)).xyz * gFlip, gV = normalize((gI * float4(_surface.view, 0.0)).xyz * gFlip), gN = normalize((gI * float4(_surface.normal, 0.0)).xyz * gFlip), gG = normalize((gI * float4(_surface.geometryNormal, 0.0)).xyz * gFlip);
    #ifdef GYM_TINT
    _surface.diffuse.rgb *= _surface.multiply.rgb; _surface.multiply = float4(1.0);
    #endif
    #ifdef GYM_LEAF
    if (_surface.diffuse.a < 0.4) discard_fragment();
    _surface.diffuse.a = 1.0;
    #endif
    float3 gC = _surface.diffuse.rgb; float gRough = _surface.roughness;
    #ifdef GYM_FOLK
    float3 gR = float3(_surface.diffuseTexcoord, _surface.multiplyTexcoord.x); float gSkin = clamp(_surface.multiplyTexcoord.y, 0.0, 1.0), gHair = clamp(_surface.emissionTexcoord.x, 0.0, 1.0), gHard = clamp(_surface.emissionTexcoord.y, 0.0, 1.0), gCloth = clamp(1.0 - gSkin - gHair - gHard, 0.0, 1.0), gComb = step(1.5, _surface.emissionTexcoord.x);
    // below zero, the same numbers say what cloth is woven from, what is printed on it and how near a seam it is; shoes keep that above one
    float gWov = floor(max(0.0, -_surface.multiplyTexcoord.y) + 0.5), gArt = floor(max(0.0, -_surface.emissionTexcoord.x) + 0.5), gEdge = _surface.emissionTexcoord.y, gSew = (1.0 - clamp(gEdge < 0.0 ? -gEdge : gEdge - 1.0, 0.0, 1.0)) * 0.016;
    float gStrand = 0.5, gH = 0.0; float3 gLay = float3(0.0, 1.0, 0.0);
    {
      float pix = length(fwidth(gR)), fine = 1.0 - smoothstep(0.0012, 0.003, pix);
      // cloth hangs in soft folds, with a knit you only see up close
      float2 q = float2(gR.x * 8.0 + gR.z * 5.0, gR.y * 9.0 + gR.x * 3.0), w = float2(gR.x * 0.8 + gR.z * 0.6, gR.y); float fold = gymNoise(q + 3.7) * 0.65 + gymNoise(q * 2.1 + 9.2) * 0.35, close = 1.0 - smoothstep(0.0003, 0.0011, pix), mid = 1.0 - smoothstep(0.0008, 0.0035, pix);
      if (gArt > 0.5) {
        // printed tops: a dark ink on pale cloth and a pale one on dark
        float lum = dot(gC, float3(0.3, 0.55, 0.15)), soft = max(0.0006, pix * 0.7); float3 ink = lum > 0.16 ? float3(0.018, 0.024, 0.045) : float3(0.74, 0.68, 0.56), warm = gC.r > gC.b * 2.2 ? ink : float3(0.78, 0.27, 0.05); float on = 0.0, hot = 0.0, body = step(abs(gR.x), 0.17);
        if (gArt < 1.5) { float s = abs(fract(gR.y / 0.036) - 0.5) * 0.036; on = 1.0 - smoothstep(0.0062 - soft, 0.0062 + soft, s); }
        else if (gArt < 2.5) { float s = abs(gR.y - 1.19); on = 1.0 - smoothstep(0.03 - soft, 0.03 + soft, s); hot = (1.0 - smoothstep(0.0035 - soft, 0.0035 + soft, abs(s - 0.041))); }
        else if (gArt > 5.5) { on = 1.0 - smoothstep(-soft, soft, gR.y - 1.13); hot = 1.0 - smoothstep(0.004 - soft, 0.004 + soft, abs(gR.y - 1.138)); }
        else {
          bool rear = gArt > 4.5 && gR.z > 0.0; float grow = rear ? 0.098 : 0.074;
          if (gArt < 3.5 || rear) {
            float2 p = float2(rear ? -gR.x : gR.x, gR.y - 1.215) / grow; soft /= grow; if (gArt < 3.5 && gR.z > 0.0) p = float2(9.0);
            float hill = max(0.62 - abs(p.x + 0.2) * 1.15, 0.3 - abs(p.x - 0.5) * 0.95), jag = 0.07 * abs(fract(p.x * 3.2) - 0.5); on = smoothstep(-soft, soft, hill - p.y) * smoothstep(-soft, soft, p.y + 0.42);
            on *= 1.0 - smoothstep(-soft, soft, p.y - hill + 0.3 - jag * 2.0) * smoothstep(-soft, soft, hill - p.y - 0.07); hot = 1.0 - smoothstep(0.19 - soft, 0.19 + soft, length(p - float2(0.52, 0.55)));
            float word = step(abs(p.y + 0.62), 0.075) * step(abs(p.x), 0.8) * step(0.3, fract(p.x * 4.6 + 0.2)); on = max(on, word); on *= body; hot *= body;
          } else if (gR.z < 0.0) {
            float2 p = float2(abs(gR.x) - 0.068, gR.y - 1.265); if (gR.x < 0.0) p = float2(9.0); float r = length(p), a = atan2(p.y, p.x);
            on = (1.0 - smoothstep(0.0026 - soft, 0.0026 + soft, abs(r - 0.0185))) * step(0.55, abs(a)); hot = 1.0 - smoothstep(0.0068 - soft, 0.0068 + soft, r);
          }
        }
        float worn = 0.9 + 0.1 * gymNoise(w * 900.0); gC = mix(gC, ink, on * worn); gC = mix(gC, warm, hot * worn);
      }
      float knit = 0.0, slub = 0.0;
      if (gWov > 2.5 && gWov < 3.5) { knit = sin((w.x + w.y) * 2900.0); slub = gymNoise(float2(w.x * 760.0, w.y * 70.0)) * 0.6 + gymNoise(float2(w.x * 90.0, w.y * 800.0)) * 0.4 - 0.5; }
      else if (gWov > 3.5 && gWov < 4.5) { knit = gymNoise(w * 1300.0) * 2.0 - 1.0; slub = gymNoise(w * 420.0) - 0.5; }
      else if (gWov > 6.5) { knit = sin(w.x * 1700.0) * sin((w.y + gR.z * 0.8) * 1700.0); }
      else if (gWov < 5.5) { knit = sin(w.x * 2600.0) * (0.6 + 0.4 * sin(w.y * 3800.0)); slub = gymNoise(float2(w.x * 240.0, w.y * 900.0)) - 0.5; }
      float weave = max(gCloth, step(6.5, gWov)); gH = gCloth * fold * 0.005 + weave * (knit * 0.00013 * close + slub * 0.00035 * mid); gC *= 1.0 + weave * ((fold - 0.5) * 0.09 + knit * 0.07 * close + slub * 0.17 * mid);
      if (gWov > 0.5 && gSew < 0.0158) {
        // seams: the join itself, two rows of stitches beside it, and cloth that puckers and wears along them
        float wide = max(0.0007, pix * 0.75), join = (1.0 - smoothstep(wide, wide * 2.4, gSew)) * (1.0 - smoothstep(0.003, 0.012, pix)), run = fract((gR.y + gR.x * 0.77 + gR.z * 0.63) * 260.0), row = 1.0 - smoothstep(0.0003, 0.0008, abs(gSew - 0.0040));
        float sew = row * smoothstep(0.08, 0.2, run) * (1.0 - smoothstep(0.66, 0.8, run)) * mid, by = exp(-gSew * 260.0); float lum = dot(gC, float3(0.3, 0.55, 0.15));
        gH += (sew * 0.0007 - join * 0.0011 - row * 0.0003 * mid + by * 0.0011 * (gymNoise(float2((gR.y + gR.x * 0.77 + gR.z * 0.63) * 130.0, gSew * 200.0)) - 0.5) * mid) * weave;
        gC *= 1.0 - 0.5 * join; if (gWov > 2.5 && gWov < 3.5) gC *= 1.0 + 0.3 * by * gymNoise(w * 170.0); gC = mix(gC, lum > 0.2 ? gC * 0.62 : gC * 1.5 + 0.035, sew * 0.8);
      }
      // pores and small blotches
      float blotch = gymNoise(gR.xy * 90.0 + gR.z * 60.0), pore = gymNoise(float2(gR.x + gR.z * 0.7, gR.y - gR.z * 0.4) * 900.0); gC *= 1.0 + gSkin * ((blotch - 0.5) * 0.07 + (pore - 0.5) * 0.06 * fine); gH += gSkin * pore * 0.00006 * fine;
      if (gHair > 0.01) {
        if (gComb > 0.5) {
          // hair modelled lock by lock knows which way it is combed: x runs across it and y along it
          float away = length(fwidth(gR.xy)), s1 = mix(0.5, gymNoise(float2(gR.x * 620.0, gR.y * 10.0)), 1.0 - smoothstep(0.0009, 0.0028, away)), s2 = mix(0.5, gymNoise(float2(gR.x * 230.0 + 9.0, gR.y * 6.0)), 1.0 - smoothstep(0.0025, 0.007, away)), s3 = gymNoise(float2(gR.x * 80.0 + 31.0, gR.y * 4.0));
          gStrand = s1 * 0.42 + s2 * 0.36 + s3 * 0.22; gH += gHair * gStrand * 0.0021; gC *= mix(1.0, 0.62 + gStrand * 0.8, gHair);
          float3 along = dfdy(gP) * dfdx(gR.x) - dfdx(gP) * dfdy(gR.x), down = normalize(float3(0.0, 1.0, 0.0) - gN * gN.y + 1e-4); along = length(along) > 1e-12 ? normalize(along) : down;
          gLay = normalize(mix(along * (dot(along, down) < 0.0 ? -1.0 : 1.0), down, smoothstep(0.0012, 0.0045, away)) + 1e-5);
        } else {
          float2 d = normalize(gR.xz + float2(1e-4, 0.012)); gStrand = mix(gymNoise(d * 7.0 + gR.y * 2.0 + 20.0), gymNoise(d * 26.0 + gR.y * 5.0 + 40.0), 0.45 * (1.0 - smoothstep(0.004, 0.012, pix)));
          gH += gHair * gStrand * 0.007; gC *= 1.0 + gHair * (gStrand - 0.5) * 0.75;
        }
      }
      // a little warmth in the cheeks and the tip of the nose
      float3 cheek = float3(abs(gR.x), gR.y, -gR.z) - float3(0.071, -0.044, 0.094), nose = float3(gR.x, gR.y, -gR.z) - float3(0.0, -0.037, 0.13);
      gC *= mix(float3(1.0), float3(1.12, 0.79, 0.76), 0.55 * gSkin * max(exp(-dot(cheek, cheek) * 1500.0), 0.6 * exp(-dot(nose, nose) * 4200.0)));
      // tilt the surface to match
      float3 px = dfdx(gP), py = dfdy(gP), a = cross(py, gN), b = cross(gN, px); float det = dot(px, a);
      gN = normalize(abs(det) * gN - sign(det) * (dfdx(gH) * a + dfdy(gH) * b) + gN * 1e-9);
    }
    gRough = mix(mix(mix(gWov > 5.5 ? 0.62 : gWov > 2.5 && gWov < 3.5 ? 0.86 : 0.94, 0.5, gSkin), 0.55, gHair), gWov > 6.5 ? 0.58 : 0.3, gHard);
    #endif
    float gGrip = 1.0, gFine = 95.0;
    #ifdef GYM_PAD
    {
      // vinyl stretched over foam: a leathery grain, creases by the joins, stitching, and what climbers leave behind
      float2 u = _surface.diffuseTexcoord; float busy = _surface.multiplyTexcoord.x, flap = smoothstep(0.4, 0.6, _surface.multiplyTexcoord.y), crease = _surface.emissionTexcoord.x, seam = _surface.emissionTexcoord.y;
      float3 g3 = abs(gG); float2 q = g3.y > 0.6 ? gP.xz : g3.x > g3.z ? float2(gP.z, gP.y) : gP.xy; float pix = length(fwidth(q)), fine = 1.0 - smoothstep(0.0009, 0.003, pix), mid = 1.0 - smoothstep(0.004, 0.014, pix);
      float grain = gymNoise(q * 420.0) * 0.6 + gymNoise(q * 910.0 + 5.0) * 0.4, weave = sin(q.x * 1900.0) * sin(q.y * 1900.0) * 0.5 + 0.5;
      float h = mix(grain, weave, flap) * 0.0003 * fine;
      float2 bend = q + 0.12 * float2(gymNoise(q * 3.0 + 1.0), gymNoise(q * 3.0 + 8.0)); float r1 = 1.0 - abs(gymNoise(bend * float2(7.0, 21.0)) * 2.0 - 1.0), r2 = 1.0 - abs(gymNoise(bend * float2(19.0, 6.0) + 30.0) * 2.0 - 1.0);
      h += (r1 * r1 * r1 + r2 * r2 * r2) * (0.0011 * crease + 0.0003) * (1.0 - 0.8 * flap);
      // thread: short stitches in a shallow groove
      float run = fract((gP.x + gP.y + gP.z) * 105.0), stitch = (1.0 - smoothstep(0.0007, 0.0016, seam)) * smoothstep(0.1, 0.2, run) * (1.0 - smoothstep(0.72, 0.84, run)), groove = 1.0 - smoothstep(0.001, 0.007, seam);
      h += (stitch * 0.0008 - groove * 0.0012) * mid; gC = mix(gC * (1.0 - 0.3 * groove), float3(0.36, 0.37, 0.38), stitch * mid * 0.8);
      // chalk: a fine haze that settles where people land and brush off, thickest in soft patches
      float top = smoothstep(0.55, 0.9, gG.y), cloud = gymNoise(q * 1.1 + 3.0) * 0.5 + gymNoise(q * 2.9 + 17.0) * 0.3 + gymNoise(q * 8.3) * 0.2, speck = gymNoise(q * 60.0) * 0.6 + gymNoise(q * 170.0) * 0.4;
      float dust = top * (0.05 + 0.75 * busy) * smoothstep(0.42, 0.85, cloud) * (0.5 + speck * mix(0.5, 1.0, mid)); dust += top * busy * 0.05;
      // and the prints of shoes, some in chalk and some in black rubber
      float marks = 0.0, rubber = 0.0;
      if (top > 0.0 && pix < 0.02) for (int k = 0; k < 2; k++) {
        float2 at = q * 2.3 + float(k) * 7.37, c = floor(at); float a = gymHash(c + 1.7), b = gymHash(c + 9.1), s = gymHash(c + 4.3); if (s > 0.06 + busy * 0.4) continue;
        float2 d = (at - c - 0.5 - 0.3 * (float2(a, b) - 0.5)) / 2.3; float w = a * 6.2832, cs = cos(w), sn = sin(w); d = float2(cs * d.x - sn * d.y, sn * d.x + cs * d.y);
        float2 ball = (d - float2(0.006, 0.055)) / float2(0.047, 0.078), heel = (d + float2(0.0, 0.075)) / float2(0.031, 0.042); float foot = max(1.0 - smoothstep(0.75, 1.05, length(ball)), 1.0 - smoothstep(0.7, 1.05, length(heel)));
        foot *= smoothstep(0.05, 0.6, gymNoise(q * 24.0 + b * 20.0)) * (0.6 + 0.4 * sin(d.y * 420.0) * mid) * (0.25 + 0.75 * b * b); if (a > 0.45) marks += foot; else rubber += foot;
      }
      dust = clamp(dust + marks * 0.34, 0.0, 0.75) * (1.0 - 0.35 * flap); gC *= 1.0 - 0.45 * clamp(rubber, 0.0, 1.0); gC = mix(gC, float3(0.6, 0.62, 0.65), dust * 0.55);
      // the grain is pressed smooth in the busy part, and chalk is dull
      gRough = mix(0.5 - 0.1 * busy * (1.0 - cloud), 0.88, max(flap, clamp(dust * 1.6, 0.0, 1.0)));
      float3 px = dfdx(gP), py = dfdy(gP), a = cross(py, gN), b = cross(gN, px); float det = dot(px, a); gN = normalize(abs(det) * gN - sign(det) * (dfdx(h) * a + dfdy(h) * b) + gN * 1e-9);
    }
    #endif
    #ifdef GYM_MOULD
    { float gloss = clamp(_surface.diffuseTexcoord.x, 0.0, 1.0), steel = step(0.5, _surface.diffuseTexcoord.y); gloss = smoothstep(0.35, 0.65, gloss); gGrip = (1.0 - gloss) * (1.0 - steel); gFine = 620.0; gRough = mix(mix(0.66, 0.2, gloss), 0.34, steel); _surface.metalness = steel; gC *= 1.0 - 0.12 * gloss * (1.0 - steel); }
    #endif
    float3 gM = abs(gG); float2 gQ = gM.y > 0.6 ? gP.xz : gM.x > gM.z ? float2(gP.z, gP.y) : gP.xy; float gTone = 0.0;
    if (GYM_MACRO > 0.0) {
      // room-sized drift, patches and faint wear
      gTone = (gymNoise(gQ * 0.17 + 3.1) - 0.5) * 1.1 + (gymNoise(gQ * 0.61 + 11.7) - 0.5) * 0.7 + (gymNoise(gQ * 2.2) - 0.5) * 0.3; gC *= 1.0 + GYM_MACRO * gTone;
    }
    if (GYM_GRIT > 0.0) {
      float2 w = fwidth(gQ * gFine); float fade = 1.0 - smoothstep(0.35, 1.0, max(w.x, w.y));
      if (fade > 0.0) {
        float2 q = gQ * gFine, x = q + float2(0.45, 0.0), y = q + float2(0.0, 0.45);
        #define GYM_GRAIN(v) (gymNoise(float2(0.8 * v.x - 0.6 * v.y, 0.6 * v.x + 0.8 * v.y)) * 0.6 + gymNoise(float2(0.67 * v.x - 1.74 * v.y, 1.74 * v.x + 0.67 * v.y) + 7.3) * 0.4)
        float c0 = GYM_GRAIN(q), cx = GYM_GRAIN(x), cy = GYM_GRAIN(y);
        float3 ax = gM.y > 0.6 || gM.x <= gM.z ? float3(1.0, 0.0, 0.0) : float3(0.0, 0.0, 1.0), ay = gM.y > 0.6 ? float3(0.0, 0.0, 1.0) : float3(0.0, 1.0, 0.0);
        gN = normalize(gN - GYM_GRIT * gGrip * fade * (ax * (cx - c0) + ay * (cy - c0))); gC *= 1.0 - 0.16 * gGrip * fade * (0.5 - c0);
      }
    }
    #ifndef GYM_FOLK
    // ---- the weather, on whatever is out in it
    float gSoak = 0.0, gPool = 0.0;
    { float4 sky = gymTable.read(uint2(7, 2)); float3 past = max(gymA - gP, gP - gymB); float open = smoothstep(0.02, 0.25, max(past.y, max(past.x, past.z))) * step(gP.y, 200.0);
      if (open > 0.0 && sky.x + sky.y > 0.001) {
        float laid = smoothstep(0.9, 0.995, gG.y), low = gymNoise(gP.xz * 0.23 + 5.3) * 0.62 + gymNoise(gP.xz * 0.9 + 1.7) * 0.28 + gymNoise(gP.xz * 3.7) * 0.1, near = 1.0 - smoothstep(0.004, 0.03, length(fwidth(gP.xz)));
        gSoak = sky.x * open * (0.45 + 0.55 * smoothstep(-0.1, 0.5, gG.y)); gPool = gSoak * laid * smoothstep(0.57, 0.68, low) * (1.0 - smoothstep(0.5, 1.2, gP.y));
        // wet things are darker and richer; standing water is smooth, with rings where the drops land
        float deep = 1.0 - gSoak * (0.42 + 0.16 * gPool); gC = pow(max(gC, float3(1e-4)), float3(1.0 + 0.16 * gSoak)) * deep; gRough = mix(gRough, 0.3, gSoak * (0.5 + 0.35 * laid)); gN = normalize(mix(gN, gG * sign(dot(gG, gN) + 1e-5), gPool)); gRough = mix(gRough, 0.09, gPool);
        if (gPool > 0.01 && near > 0.0) { float2 q = gP.xz * 2.6, c = floor(q); float h = gymHash(c + 3.1), t = fract(scn_frame.time * (0.7 + 0.5 * h) + h * 7.0); float2 d = q - c - 0.3 - 0.4 * float2(gymHash(c + 8.8), gymHash(c + 17.2)); float r = length(d) + 1e-4, ring = sin((r - t * 0.34) * 62.0) * smoothstep(0.075, 0.0, abs(r - t * 0.34)) * (1.0 - t); gN = normalize(gN + float3(d.x / r, 0.0, d.y / r) * ring * 0.2 * near * gPool); }
        // snow lies on whatever faces up, thinner where it's steep, and frost only catches the edges of things
        float lie = gymNoise(gP.xz * 1.9 + 11.0) * 0.6 + gymNoise(gP.xz * 6.3 + gP.y) * 0.4, cover = open * smoothstep(1.13 - sky.y * 0.73, 1.24 - sky.y * 0.52, clamp(gN.y, 0.0, 1.0) * 0.82 + lie * 0.3) * min(1.0, sky.y * 1.15);
        // people and cars wear it away underfoot, and what's left is soft and a little blue
        float trod = gymNoise(gP.xz * float2(0.31, 0.37) + 21.0) * 0.6 + gymNoise(gP.xz * 1.15 + 4.0) * 0.28 + gymNoise(gP.xz * 5.1) * 0.12; cover *= 1.0 - laid * (1.0 - smoothstep(0.12, 0.3, gP.y)) * smoothstep(0.5, 0.63, trod) * 0.8;
        gC = mix(gC, float3(0.5, 0.535, 0.59) * (0.86 + 0.24 * lie), cover); gRough = mix(gRough, 0.72, cover); gSoak *= 1.0 - cover; gPool *= 1.0 - cover;
      } }
    #endif
    // ---- light that has been round the room
    float3 gW = gP + gN * 0.3 - gymO, gL = gW * 2.0, gOut = max(-gW, gW - (gymN - 1.0) * 0.5); float gFar = smoothstep(-2.5, 0.0, max(gOut.x, gOut.z));
    float4 gr = gymAt(gymGlow, gymN, gL, 0.0), gg = gymAt(gymGlow, gymN, gL, 1.0), gb = gymAt(gymGlow, gymN, gL, 2.0);
    float3 gUp = gymTable.read(uint2(1, 2)).rgb, gDown = gymTable.read(uint2(2, 2)).rgb;
    // far overhead is a photo studio, where the pictures in the menus are taken
    if (gP.y > 250.0) { gFar = 1.0; gUp = float3(0.95, 0.93, 0.9); gDown = float3(0.5, 0.46, 0.42); }
    float3 gE = max(float3(0.0), float3(gr.w, gg.w, gb.w) + 0.667 * float3(dot(gr.xyz, gN), dot(gg.xyz, gN), dot(gb.xyz, gN)));
    gE = mix(gE, mix(gDown, gUp, gN.y * 0.5 + 0.5), gFar);
    #ifdef GYM_LEAF
    // light from the other side comes through a leaf warmer and greener
    { float3 back = mix(max(float3(0.0), float3(gr.w, gg.w, gb.w) - 0.667 * float3(dot(gr.xyz, gN), dot(gg.xyz, gN), dot(gb.xyz, gN))), mix(gDown, gUp, 0.5 - gN.y * 0.5), gFar); gE = gE * 0.75 + back * float3(0.5, 0.62, 0.22); }
    #endif
    // ice, thin curtains and paper shades glow with whatever is behind them
    if (GYM_THIN > 0.0) { float3 back = mix(max(float3(0.0), float3(gr.w, gg.w, gb.w) - 0.667 * float3(dot(gr.xyz, gN), dot(gg.xyz, gN), dot(gb.xyz, gN))), mix(gDown, gUp, 0.5 - gN.y * 0.5), gFar); gE += back * GYM_THIN * (0.4 + 0.6 * gC); }
    float gSeen = _surface.ambientOcclusion;
    #ifndef GYM_FOLK
    // things close together shut the light out between them
    if (gFar < 1.0) { float3 near = gG * sign(dot(gG, gN) + 1e-5); float shut = gymAt(gymGlow, gymN, gL + near * 0.75 - 0.5, 3.0).w * 0.6 + gymAt(gymGlow, gymN, gL + near * 2.0 - 0.5, 3.0).w * 0.3; gSeen *= 1.0 - 0.75 * min(1.0, shut) * (1.0 - gFar); }
    #endif
    #ifndef GYM_FOLK
    if (gFar < 1.0) {
      // people stand between the surfaces and the light
      float3 lean = gr.xyz * 0.3 + gg.xyz * 0.5 + gb.xyz * 0.2; float much = length(lean), way = clamp(much / max(1e-3, gr.w * 0.3 + gg.w * 0.5 + gb.w * 0.2) * 0.9, 0.0, 0.85), shade = 1.0; float3 d = normalize(lean + float3(0.0, 1e-3, 0.0)); int many = int(gymTable.read(uint2(0, 2)).x);
      for (int i = 0; i < many; i++) { float4 a = gymTable.read(uint2(uint(i), 0)); float3 off = a.xyz - gP; if (dot(off, off) > 14.0) continue; float3 b = gymTable.read(uint2(uint(i), 1)).xyz; shade *= gymShade(gP, gG, d, a.xyz, b, a.w); }
      gE *= mix(1.0, shade, way * (1.0 - gFar));
    }
    #endif
    // ---- what the surface mirrors: worn-smooth things shine from the skin on top, not from every pit in the grain
    float3 gK = GYM_POLISH > 0.0 ? normalize(mix(gG * sign(dot(gG, gN) + 1e-5), gN, 0.22)) : gN, gB = reflect(-gV, gK); float gNV = clamp(dot(gN, gV), 0.0, 1.0);
    float3 gS = max(float3(0.0), float3(gr.w, gg.w, gb.w) + float3(dot(gr.xyz, gB), dot(gg.xyz, gB), dot(gb.xyz, gB))); gS = mix(gS, mix(gDown, gUp, smoothstep(-0.2, 0.6, gB.y)), gFar);
    float gRo = clamp(gRough - GYM_POLISH * (0.16 + 0.45 * gTone), 0.08, 1.0);
    // bumps too small to see blur the shine instead of sparkling
    float3 gDX = dfdx(gN), gDY = dfdy(gN); gRo = sqrt(min(1.0, gRo * gRo + min(0.6, 1.5 * (dot(gDX, gDX) + dot(gDY, gDY)))));
    float3 gClear = gS;
    #ifndef GYM_FOLK
    {
      // indoors the picture is pinned to the walls of the room, so reflections line up with windows and lamps
      float in0 = step(max(max(gymA.x - gP.x, gP.x - gymB.x), max(gymA.z - gP.z, gP.z - gymB.z)), 0.0); float3 far = max((gymB - gP) / gB, (gymA - gP) / gB), hit = gP + gB * max(0.01, min(min(far.x, far.y), far.z)) - gymE, dir = mix(gB, hit, in0);
      float3 base = gymAround(gymMirror, dir, 5.5), keep = clamp((gS + 0.02) / (base + 0.02), float3(0.0), float3(3.0));
      gS = mix(gymAround(gymMirror, dir, gRo * 5.5) * keep, gS, max(gSoak, smoothstep(0.75, 1.0, gRo))); gClear = gymAround(gymMirror, dir, GYM_POLISH > 0.7 ? 2.6 : 0.4) * keep;
      // whatever is really in the way, traced through the room
      if (gFar < 1.0 && gRo < 0.62 && (GYM_POLISH > 0.25 || GYM_COAT > 0.25)) {
        float4 met = gymTrace(gymGlow, gymO, gymN, gP + gG * sign(dot(gG, gN) + 1e-5) * 0.3, normalize(gB + gG * sign(dot(gG, gN) + 1e-5) * 0.04), gymHash(gP.xz * 61.0 + gP.y * 17.0)); met *= 1.0 - gFar;
        gS = gS * (1.0 - met.w) + met.rgb; gClear = gClear * (1.0 - met.w) + met.rgb;
        // and people stand in the reflection too
        int many = int(gymTable.read(uint2(0, 2)).x); float past = 1.0; for (int i = 0; i < many; i++) { float4 a = gymTable.read(uint2(uint(i), 0)); float3 off = a.xyz - gP; float along = dot(off, gB); if (along < 0.0 || dot(off, off) > 20.0 || dot(off, off) - along * along > 1.6) continue; float3 b = gymTable.read(uint2(uint(i), 1)).xyz; past *= mix(gymShade(gP, gG, gB, a.xyz, b, a.w), 1.0, 0.35); }
        gS *= past; gClear *= past;
      }
    }
    #endif
    float4 gX = gRo * float4(-1.0, -0.0275, -0.572, 0.022) + float4(1.0, 0.0425, 1.04, -0.04); float gA = min(gX.x * gX.x, exp2(-9.28 * gNV)) * gX.x + gX.y; float2 gAB = float2(-1.04, 1.04) * gA + gX.zw;
    float3 gShine = gS * (mix(float3(0.04), max(gC, float3(0.04)), _surface.metalness) * gAB.x + gAB.y);
    #ifdef GYM_FOLK
    {
      // light soaks into skin and glows at its edges, catches the nap of cloth, and runs in a band round hair
      float edge = pow(1.0 - gNV, 3.0);
      gShine += gE * gC * (gSkin * (float3(0.15, 0.075, 0.055) + edge * float3(0.68, 0.48, 0.42)) + gCloth * edge * 0.85) + gE * edge * edge * float3(0.05, 0.058, 0.07);
      float3 fl = normalize(gV + normalize(float3(0.3, 1.0, 0.2)));
      if (gComb > 0.5) { float j = (gStrand - 0.5) * 0.5, f1 = dot(normalize(gLay + gN * (0.06 + j)), fl), f2 = dot(normalize(gLay - gN * (0.16 - j)), fl); gShine += gHair * gE * (pow(max(0.0, 1.0 - f1 * f1), 48.0) * (gC * 0.5 + 0.035) + pow(max(0.0, 1.0 - f2 * f2), 12.0) * gC * 0.75); }
      else { float3 t = normalize(float3(0.0, 1.0, 0.0) - gN * gN.y + gN * (gStrand - 0.5) * 0.45 + 1e-4); float f = dot(t, fl); gShine += gHair * gE * pow(max(0.0, 1.0 - f * f), 20.0) * (gC * 0.6 + 0.02); }
      // eyes and buckles have a crisp light in them
      gShine += gHard * gE * pow(max(0.0, dot(reflect(-gV, gN), normalize(float3(0.35, 1.0, 0.25)))), 60.0) * 0.5;
    }
    #endif
    #ifndef GYM_FOLK
    gShine += gS * (0.03 * gSoak + 0.17 * gPool) * (0.35 + 0.65 * pow(1.0 - gNV, 2.0));
    #endif
    if (GYM_COAT > 0.0) { float c = min(1.0, GYM_COAT * (1.25 - gGrip) * (GYM_POLISH > 0.7 ? 0.1 + 0.9 * pow(1.0 - gNV, 3.2) : 0.045 + 0.955 * pow(1.0 - gNV, 5.0))); gE *= 1.0 - c; gShine = gShine * (1.0 - c) + gClear * c; }
    #ifdef GYM_GLOWS
    _surface.emission.rgb += gShine * gSeen;
    #else
    _surface.emission = float4(gShine * gSeen, 1.0);
    #endif
    #if defined(GYM_FOLK) || defined(GYM_PAD)
    _surface.multiply = float4(1.0);
    #endif
    // corners darken in the colour of what they are made of, rather than to grey
    float3 gDeep = max(float3(gSeen), ((gSeen * (2.0404 * gC - 0.3324) + (-4.7951 * gC + 0.6417)) * gSeen + (2.7552 * gC + 0.6903)) * gSeen);
    _surface.selfIllumination = float4(gE * gDeep * (1.0 - _surface.metalness), 1.0);
    _surface.diffuse.rgb = gC; _surface.roughness = gRo; _surface.normal = normalize((scn_frame.viewTransform * float4(gN * gFlip, 0.0)).xyz);

    """

    /// The open sky: a soft gradient with slow cloud, and a glow round the sun.
    static let heavens = """

    float3 hV = normalize((scn_frame.inverseViewTransform * float4(normalize(_surface.position), 0.0)).xyz) * float3(1.0, 1.0, -1.0);
    { float3 top = gymTable.read(uint2(3, 2)).rgb, haze = gymTable.read(uint2(4, 2)).rgb, glow = gymTable.read(uint2(5, 2)).rgb, sun = gymTable.read(uint2(6, 2)).xyz; float cloud = gymTable.read(uint2(6, 2)).w, up = max(hV.y, 0.0), s = max(dot(hV, sun), 0.0);
      float3 c = mix(haze, top, pow(up, 0.6)); c += glow * (0.35 * pow(s, 6.0) + 1.6 * pow(s, 90.0)) * smoothstep(-0.02, 0.12, hV.y);
      if (hV.y > 0.02) { float2 p = hV.xz / (hV.y + 0.18) * 1.7 + scn_frame.time * 0.004; float f = 0.5 * gymNoise(p) + 0.27 * gymNoise(p * 2.1 + 7.0) + 0.15 * gymNoise(p * 4.3 + 3.0) + 0.08 * gymNoise(p * 8.7), over = clamp(cloud - 1.0, 0.0, 1.0), a = smoothstep(0.5 - 0.5 * over, 0.78 - 0.42 * over, f) * smoothstep(0.02, 0.3, hV.y) * min(cloud, 1.0); c = mix(c, mix(haze * mix(1.12, 0.62, over), float3(1.3 - 0.32 * over) * max(haze.x, max(haze.y, haze.z)) + glow * 0.12, smoothstep(0.5 - 0.3 * over, 0.9, f)), a); }
      _output.color = float4(c, 1.0); }

    """

    /// A shaft of sunlight: how much bright air the view passes through on its way across a slanted box.
    static let shaft = """

    { float3 o = (scn_node.inverseModelViewTransform * float4(0.0, 0.0, 0.0, 1.0)).xyz, p = (scn_node.inverseModelViewTransform * float4(_surface.position, 1.0)).xyz; float reach = length(_surface.position); float3 d = (p - o) / reach; d += (1.0 - step(1e-6, abs(d))) * 1e-6;
      float3 a = -o / d, b = (1.0 - o) / d, lo = min(a, b), hi = max(a, b); float t0 = max(0.0, max(lo.x, max(lo.y, lo.z))), t1 = min(hi.x, min(hi.y, hi.z)), deep = max(0.0, t1 - t0); float3 q = o + d * (t0 + t1) * 0.5;
      float2 e = clamp(q.xy * (1.0 - q.xy) * 5.0, 0.0, 1.0); float3 w = (scn_frame.inverseViewTransform * float4(_surface.position / reach * (t0 + t1) * 0.5, 1.0)).xyz; float t = scn_frame.time;
      float dust = 0.62 + 0.76 * gymNoise(w.xz * 0.55 + float2(t * 0.05 + w.y * 0.4, w.y * 0.3 - t * 0.03));
      _output.color = float4(gymShaft * (1.0 - exp(-deep * 0.4)) * e.x * e.y * (1.0 - 0.6 * q.z) * dust, 1.0); }

    """
    static func beams(_ tint: F3) -> SCNMaterial { let m = SCNMaterial(); m.lightingModel = .constant; m.diffuse.contents = UIColor.black; m.blendMode = .add; m.writesToDepthBuffer = false; m.shaderModifiers = [.fragment: "#pragma arguments\nfloat3 gymShaft;\n#pragma declaration\n" + noise + "\n#pragma body\n" + shaft]; m.setValue(NSValue(scnVector3: SCNVector3(0, 0, 0)), forKey: "gymShaft"); return m }

    /// Like film: bright light rolls off softly instead of clipping, colours stay true, and the darks are deep.
    static let film = """

    { float gA = max(float(_output.color.a), 0.001); float3 c = max(_output.color.rgb, float3(0.0)) / gA * 1.3;
      float peak = max(c.x, max(c.y, c.z)), low = min(c.x, min(c.y, c.z)); c -= low < 0.08 ? low - 6.25 * low * low : 0.04; peak = max(c.x, max(c.y, c.z));
      if (peak > 0.62) { float d = 1.0 - 0.62, to = 1.0 - d * d / (peak + d - 0.62); c *= to / peak; float g = 1.0 - 1.0 / (0.15 * (peak - to) + 1.0); c = mix(c, float3(to), g); }
      // a gentle curve in the way eyes see it: deeper darks, a soft shoulder, slightly richer colour, cool shadows and warm light
      c = pow(clamp(c, 0.0, 1.0), float3(0.4545)); c = mix(c, c * c * (3.0 - 2.0 * c), 0.5); float l = dot(c, float3(0.2126, 0.7152, 0.0722)); c = mix(float3(l), c, 1.1) + mix(float3(-0.008, 0.002, 0.018), float3(0.012, 0.004, -0.008), smoothstep(0.08, 0.8, l));
      _output.color.rgb = pow(clamp(c, 0.0, 1.0), float3(2.2)) * gA; }

    """
}
