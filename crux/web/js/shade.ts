// The browser's shaders. The surface part is a translation of ios/App/Look.swift: everything in there about cloth, skin, hair, vinyl, chalk, weather and bounced light holds here too.
export const common = /* wgsl */`
struct Globals { view: mat4x4f, clip: mat4x4f, inv: mat4x4f, eye: vec4f, sun: vec4f, sunCol: vec4f, fog: vec4f, range: vec4f, half: vec4f, suns: array<mat4x4f, 3>, sunR: vec4f, lamps: array<vec4f, 16>, extra: array<vec4f, 8>, page: vec4f, was: mat4x4f, more: vec4f }
struct Inst { a: vec4f, b: vec4f, c: vec4f, shade: f32, skin: i32, far: f32, mat: u32 }
struct Mat { color: vec4f, rough: f32, metal: f32, bump: f32, clock: f32, glow: vec4f, finA: vec4f, finB: vec4f, flags: vec4u }
@group(0) @binding(0) var<uniform> g: Globals;
@group(0) @binding(1) var<storage, read> insts: array<Inst>;
@group(0) @binding(2) var<storage, read> bones: array<vec4f>;
@group(0) @binding(3) var<storage, read> mats: array<Mat>;
fn oct(e: vec2f) -> vec3f { var v = vec3f(e, 1.0 - abs(e.x) - abs(e.y)); if (v.z < 0.0) { let s = select(vec2f(-1.0), vec2f(1.0), v.xy >= vec2f(0.0)); v = vec3f((1.0 - abs(v.yx)) * s, v.z); } return normalize(v); }
struct Vin { @location(0) p: vec3f, @location(1) n: vec2f, @location(2) c: vec4f, @location(3) uv: vec2f }
struct Vwide { @location(4) u1: vec2f, @location(5) u2: vec2f, @location(6) bi: vec4u, @location(7) bw: vec4f }
fn bone(i: i32, p: vec4f) -> vec3f { return vec3f(dot(bones[i * 3], p), dot(bones[i * 3 + 1], p), dot(bones[i * 3 + 2], p)); }
struct Stood { p: vec3f, n: vec3f }
fn stand(q: Inst, p: vec3f, n: vec3f) -> Stood { let v = vec4f(p, 1.0); let c0 = vec3f(q.a.x, q.b.x, q.c.x); let c1 = vec3f(q.a.y, q.b.y, q.c.y); let c2 = vec3f(q.a.z, q.b.z, q.c.z);
  // a squashed shape faces the other way about
  return Stood(vec3f(dot(q.a, v), dot(q.b, v), dot(q.c, v)), cross(c1, c2) * n.x + cross(c2, c0) * n.y + cross(c0, c1) * n.z); }
fn bent(q: Inst, p: vec3f, n: vec3f, w: Vwide) -> Stood { if (q.skin < 0) { return stand(q, p, n); } let s = max(1e-5, w.bw.x + w.bw.y + w.bw.z + w.bw.w); var o = vec3f(0.0); var m = vec3f(0.0); for (var k = 0; k < 4; k++) { let f = w.bw[k] / s; if (f > 0.0) { let i = (q.skin & 0xfffff) + i32(w.bi[k]); o += bone(i, vec4f(p, 1.0)) * f; m += bone(i, vec4f(n, 0.0)) * f; } } return Stood(o, m); }
fn hash2(p: vec2f) -> f32 { var q = fract(vec3f(p.x, p.y, p.x) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn noise(p: vec2f) -> f32 { let i = floor(p); var f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i), hash2(i + vec2f(1.0, 0.0)), f.x), mix(hash2(i + vec2f(0.0, 1.0)), hash2(i + vec2f(1.0, 1.0)), f.x), f.y); }
fn sq(v: f32) -> f32 { return v * v; }
`;

export const shadow = common + /* wgsl */`
struct Which { i: vec4u } @group(1) @binding(0) var<uniform> which: Which;
@group(2) @binding(0) var tex: texture_2d<f32>; @group(2) @binding(5) var tile: sampler;
struct Cut { @builtin(position) at: vec4f, @location(0) uv: vec2f }
@vertex fn thin(v: Vin, @builtin(instance_index) i: u32) -> @builtin(position) vec4f { let s = stand(insts[i], v.p, vec3f(0.0, 1.0, 0.0)); return g.suns[which.i.x] * vec4f(s.p, 1.0); }
@vertex fn wide(v: Vin, w: Vwide, @builtin(instance_index) i: u32) -> @builtin(position) vec4f { let s = bent(insts[i], v.p, vec3f(0.0, 1.0, 0.0), w); return g.suns[which.i.x] * vec4f(s.p, 1.0); }
@vertex fn cut(v: Vin, @builtin(instance_index) i: u32) -> Cut { let s = stand(insts[i], v.p, vec3f(0.0, 1.0, 0.0)); return Cut(g.suns[which.i.x] * vec4f(s.p, 1.0), v.uv); }
/// Sunlight through stained glass: the colours of the window, and nothing in alpha to say that something tinted it.
@fragment fn pane(v: Cut) -> @location(0) vec4f { let c = textureSample(tex, tile, v.uv).rgb; let m = max(c.r, max(c.g, c.b)); let grey = (c.r + c.g + c.b) / 3.0; return vec4f(clamp(mix(vec3f(grey), c, 1.35), vec3f(0.0), vec3f(1.0)) / max(0.35, m) * smoothstep(0.03, 0.5, m), 0.0); }
@fragment fn holes(v: Cut) { if (textureSample(tex, tile, v.uv).a < 0.4) { discard; } }
`;

/** Only how far away things are and which way they face, for the soft darkness in corners and for reflections. */
export const early = common + /* wgsl */`
struct Vout { @builtin(position) @invariant at: vec4f, @location(0) n: vec3f, @location(1) uv: vec2f, @location(2) p: vec3f, @location(3) @interpolate(flat) mat: u32 }
@group(1) @binding(0) var tex: texture_2d<f32>; @group(1) @binding(5) var tile: sampler;
fn out(s: Stood, uv: vec2f, m: u32) -> Vout { return Vout(g.clip * vec4f(s.p, 1.0), s.n, uv, s.p, m); }
@vertex fn thin(v: Vin, @builtin(instance_index) i: u32) -> Vout { return out(stand(insts[i], v.p, oct(v.n)), v.uv, insts[i].mat); }
@vertex fn wide(v: Vin, w: Vwide, @builtin(instance_index) i: u32) -> Vout { return out(bent(insts[i], v.p, oct(v.n), w), v.uv, insts[i].mat); }
override LEAF = false;
@fragment fn main(v: Vout, @builtin(front_facing) front: bool) -> @location(0) vec4f { if (LEAF) { if (textureSample(tex, tile, v.uv).a < 0.4) { discard; } } var n = normalize(v.n); if (dot(n, g.eye.xyz - v.p) < 0.0) { n = -n; } let m = mats[v.mat]; return vec4f(n * 0.5 + 0.5, m.rough); }
`;

/** What each lamp can see, all of them side by side on one sheet. Lamps shine straight down, so x and z are already across and along. */
export const lampSide = /* wgsl */`
struct Lamp { at: vec3f, power: f32, tint: vec3f, tight: f32, t: f32, far: f32, tile: vec2f }
`;
export const under = common + lampSide + /* wgsl */`
@group(1) @binding(0) var<storage, read> lampsV: array<Lamp>;
@group(2) @binding(0) var tex: texture_2d<f32>; @group(2) @binding(5) var tile: sampler;
struct Cast { @builtin(position) at: vec4f, @location(0) q: vec3f, @location(1) uv: vec2f, @location(2) @interpolate(flat) hall: f32 }
fn drop(p: vec3f, i: u32, uv: vec2f) -> Cast { let l = lampsV[u32(insts[i].far + 0.5)]; let w = l.at.y - p.y; let c = (p.xz - l.at.xz) / l.t; let n = 0.3; let R = g.extra[2].x; let mid = vec2f(-1.0 + (2.0 * l.tile.x + 1.0) / R, 1.0 - (2.0 * l.tile.y + 1.0) / R); return Cast(vec4f(mid * w + vec2f(c.x, -c.y) / R, l.far / (l.far - n) * (w - n), w), vec3f(c, w), uv, 1.0 - insts[i].shade); }
@vertex fn thin(v: Vin, @builtin(instance_index) i: u32) -> Cast { return drop(stand(insts[i], v.p, vec3f(0.0, 1.0, 0.0)).p, i, v.uv); }
@vertex fn wide(v: Vin, w: Vwide, @builtin(instance_index) i: u32) -> Cast { return drop(bent(insts[i], v.p, vec3f(0.0, 1.0, 0.0), w).p, i, v.uv); }
/// A lamp's square on the sheet, wiped clean before it's drawn again.
@vertex fn blank(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 1.0, 1.0); }
/// Lamps hang level with one another, so the building's own beams and lampshades up there are left out: only what's lower blocks the light.
@fragment fn whole(v: Cast) { if (max(abs(v.q.x), abs(v.q.y)) > v.q.z || v.q.z < v.hall * 1.4) { discard; } }
@fragment fn holes(v: Cast) { if (max(abs(v.q.x), abs(v.q.y)) > v.q.z || textureSampleLevel(tex, tile, v.uv, 1.0).a < 0.4) { discard; } }
`;
/** How much of one lamp gets to a place. Used by surfaces and by the air. */
export const lampReach = /* wgsl */`
fn cellAt(p: vec3f) -> vec4u { let q = vec2i(floor(p.xz - g.extra[1].xy)); let s = vec2i(g.extra[1].zw); if (any(q < vec2i(0)) || any(q >= s) || g.extra[0].x + g.extra[0].y <= 0.0) { return vec4u(0xffffffffu); } return cells[q.y * s.x + q.x]; }
fn hung(c: vec4u, k: u32) -> u32 { return (c[k >> 2u] >> (8u * (k & 3u))) & 255u; }
fn power(l: Lamp, d: vec3f) -> f32 { let r2 = dot(d, d); let c = clamp((d.y / sqrt(r2) - l.tight) / (0.94 - l.tight), 0.0, 1.0); let k = c * c * (3.0 - 2.0 * c); return l.power * (0.62 * k + 0.5 * k * k * k) / (r2 + 2.5); }
struct Seat { uv: vec2f, z: f32, w: f32, ok: bool }
fn seat(l: Lamp, p: vec3f) -> Seat { let w = l.at.y - p.y; let c = (p.xz - l.at.xz) / (l.t * w); let R = g.extra[2].x; return Seat((l.tile + 0.5 + c * 0.5) / R, l.far / (l.far - 0.3) * (1.0 - 0.3 / w), w, w > 0.32 && max(abs(c.x), abs(c.y)) < 0.985); }
fn depthOf(l: Lamp, z: f32) -> f32 { return 0.3 / max(1e-4, 1.0 - z * (l.far - 0.3) / l.far); }
`;

export const surface = /* wgsl */`diagnostic(off, derivative_uniformity);
` + common + lampSide + /* wgsl */`
@group(0) @binding(14) var<storage, read> lamps: array<Lamp>;
@group(0) @binding(15) var<storage, read> cells: array<vec4u>;
@group(0) @binding(16) var lampStill: texture_depth_2d;
@group(0) @binding(17) var lampStir: texture_depth_2d;
@group(0) @binding(18) var closer: sampler_comparison;
@group(0) @binding(19) var stain: texture_2d_array<f32>; @group(0) @binding(20) var thrown: texture_2d<f32>;
` + lampReach + /* wgsl */`
@group(0) @binding(4) var shadowMap: texture_depth_2d_array;
@group(0) @binding(5) var nearer: sampler_comparison;
@group(0) @binding(6) var soft: sampler;
@group(0) @binding(7) var glow: texture_3d<f32>;
@group(0) @binding(8) var around: texture_2d<f32>;
@group(0) @binding(9) var table: texture_2d<f32>;
@group(0) @binding(10) var corners: texture_2d<f32>;
@group(0) @binding(11) var roundSoft: sampler;
@group(0) @binding(12) var lastShot: texture_2d<f32>;
@group(0) @binding(13) var deep: texture_depth_multisampled_2d;
@group(1) @binding(0) var tDiff: texture_2d<f32>;
@group(1) @binding(1) var tNorm: texture_2d<f32>;
@group(1) @binding(2) var tRough: texture_2d<f32>;
@group(1) @binding(3) var tGlow: texture_2d<f32>;
@group(1) @binding(4) var tMetal: texture_2d<f32>;
@group(1) @binding(5) var tile: sampler;
override FOLK = false; override PAD = false; override MOULD = false; override LEAF = false; override LIT = true; override GLOWS = false; override CLEAR = false; override KIND = 0;
struct Vout { @builtin(position) @invariant at: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) c: vec4f, @location(3) uv: vec2f, @location(4) u1: vec2f, @location(5) u2: vec2f, @location(6) @interpolate(flat) i: u32 }
fn out(s: Stood, v: Vin, u1: vec2f, u2: vec2f, i: u32) -> Vout { return Vout(g.clip * vec4f(s.p, 1.0), s.p, s.n, v.c, v.uv, u1, u2, i); }
@vertex fn thin(v: Vin, @builtin(instance_index) i: u32) -> Vout { return out(stand(insts[i], v.p, oct(v.n)), v, vec2f(0.0), vec2f(0.0), i); }
@vertex fn wide(v: Vin, w: Vwide, @builtin(instance_index) i: u32) -> Vout { return out(bent(insts[i], v.p, oct(v.n), w), v, w.u1, w.u2, i); }
/// Rain and snow: squares that the graphics chip moves by itself.
@vertex fn fall(v: Vin, @builtin(instance_index) i: u32) -> Vout {
  let m = mats[insts[i].mat]; var p = v.p; let odd = v.c; let bit = v.uv - 0.5; let clock = m.clock; let tall = 15.0; let right = vec3f(g.view[0].x, g.view[1].x, g.view[2].x); let up = vec3f(g.view[0].y, g.view[1].y, g.view[2].y);
  if (KIND == 2) { var y = p.y - clock * (0.75 + 0.5 * odd.x); y -= tall * floor(y / tall); p.y = y; p.x += 0.3 * sin(clock * (0.5 + 0.6 * odd.z) + odd.y * 6.28); p.z += 0.25 * cos(clock * (0.4 + 0.5 * odd.x) + odd.z * 6.28); let w = max(0.03 + 0.025 * odd.y, length(g.eye.xyz - p) * 0.0022); p += (right * bit.x + up * bit.y) * w; }
  else { var y = p.y - clock * (9.0 + 2.5 * odd.x); y -= tall * floor(y / tall); p.y = y; let w = max(0.007, length(g.eye.xyz - p) * 0.0008); p += right * bit.x * w * 2.0 + normalize(vec3f(0.05, 1.0, 0.03)) * bit.y * (0.4 + 0.3 * odd.y); }
  return Vout(g.clip * vec4f(p, 1.0), p, vec3f(0.0, 1.0, 0.0), vec4f(1.0), v.uv, vec2f(0.0), vec2f(0.0), i);
}
fn facts(x: i32, y: i32) -> vec4f { return textureLoad(table, vec2i(x, y), 0); }
// one colour of the bounced light at a place in the lattice: x, y, z lean towards the light, w is how much there is
fn lightAt(N: vec3f, q: vec3f, channel: f32) -> vec4f { let c = clamp(q, vec3f(0.0), N - 1.0); return textureSampleLevel(glow, soft, vec3f(c.x + 0.5, c.y + 0.5, channel * N.z + c.z + 0.5) / vec3f(N.x, N.y, N.z * 4.0), 0.0); }
fn aroundAt(d0: vec3f, l: f32) -> vec3f { let d = normalize(d0); return textureSampleLevel(around, roundSoft, vec2f(atan2(d.z, d.x) * 0.15915494 + 1.0, acos(clamp(d.y, -1.0, 1.0)) * 0.31830989), l).rgb; }
fn follow(O: vec3f, N: vec3f, p: vec3f, d: vec3f, start: f32) -> vec4f { var got = vec4f(0.0); var far = 0.35 + 0.4 * start; var pace = 0.45; for (var i = 0; i < 16; i++) { let q = (p + d * far - O) * 2.0 - 0.5; if (min(q.x, min(q.y, q.z)) < 0.0 || q.x > N.x - 1.0 || q.y > N.y - 1.0 || q.z > N.z - 1.0) { break; } var c = lightAt(N, q, 3.0); c *= min(1.0, pace * 2.0); got += c * (1.0 - got.w); if (got.w > 0.96) { break; } far += pace; pace *= 1.13; } return got; }
fn between(p: vec3f, n: vec3f, d: vec3f, a: vec3f, b: vec3f, r: f32) -> f32 { let ba = b - a; let oa = p - a; let baba = dot(ba, ba) + 1e-4; let oad = dot(oa, d); let dba = dot(d, ba); let oaba = dot(oa, ba); var th = vec2f(-oad * baba + dba * oaba, oaba - oad * dba) / max(1e-3, baba - dba * dba); th.x = max(th.x, 0.02); th.y = clamp(th.y, 0.0, 1.0);
  let gap = length(a + ba * th.y - p - d * th.x) - r; var thrown = smoothstep(0.0, 1.0, clamp(1.5 * gap / th.x + 0.5, 0.0, 1.0)); thrown = mix(thrown, 1.0, smoothstep(1.4, 3.4, th.x)); let near = a + ba * clamp(oaba / baba, 0.0, 1.0) - p; let far = length(near) + 1e-4; let press = clamp(dot(n, near / far) * 0.5 + 0.5, 0.0, 1.0) * r * r / (far * far); return thrown * (1.0 - clamp(press * 0.8, 0.0, 0.6)); }
/// The colour the sun has picked up on its way here through a stained window.
fn stained(p: vec3f, turn: f32) -> vec3f {
  if (textureDimensions(stain).x < 8u) { return vec3f(1.0); } for (var k = 0; k < i32(g.sunCol.w); k++) { let q = g.suns[k] * vec4f(p, 1.0); let r = 0.09 / (2.0 * g.sunR[k]); if (max(abs(q.x), abs(q.y)) > 0.99) { continue; }
    let uv = vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5); var c = vec3f(0.0); for (var i = 0; i < 10; i++) { let a = f32(i) * 2.3999632 + turn; let s = textureSampleLevel(stain, soft, uv + vec2f(cos(a), sin(a)) * sqrt((f32(i) + 0.5) / 10.0) * r, k, 0.0); c += s.rgb * mix(1.9, 1.0, s.a); } return c * 0.1; }
  return vec3f(1.0);
}
/// How much of the sun reaches here. Crisp where a thing touches what it shades, and softer further off.
fn sunny(p: vec3f, n: vec3f, turn: f32) -> f32 {
  let many = i32(g.sunCol.w); if (many == 0) { return 1.0; } 
  for (var k = 0; k < many; k++) { let r = g.sunR[k]; let texel = 2.0 * r / 2048.0; let q = g.suns[k] * vec4f(p + n * (texel * 1.6 + 0.006), 1.0); let e = 1.0 - 12.0 / 2048.0; if (abs(q.x) > e || abs(q.y) > e) { continue; } let uv = vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5); let z = q.z + 0.00012; let span = max(48.0, r * 1.6) * 2.0;
    // how far off are the things in the way? The search looks as wide as the softest edge could be, so the two always agree
    let most = 0.26 / (2.0 * r); var over = 0.0; var n2 = 0.0; for (var i = 0; i < 16; i++) { let f = (f32(i) + 0.5) / 16.0; let a = f32(i) * 2.3999632 + turn; let w = vec2f(cos(a), sin(a)) * sqrt(f) * most; let d = textureLoad(shadowMap, vec2i((uv + w) * 2048.0), k, 0); if (d > z) { over += d; n2 += 1.0; } }
    if (n2 == 0.0) { return 1.0; } let gap = (over / n2 - z) * span; let wide = clamp(gap * 0.02 / (2.0 * r), 0.9 / 2048.0, most);
    var s0 = 0.0; for (var i = 0; i < 28; i++) { let f = (f32(i) + 0.5) / 28.0; let a = f32(i) * 2.3999632 + turn; s0 += textureSampleCompareLevel(shadowMap, nearer, uv + vec2f(cos(a), sin(a)) * sqrt(f) * wide, k, z); } return s0 / 28.0; }
  return 1.0;
}
/// The soft shadow of one lamp: crisp at people's feet, wider the further it falls.
fn lampShade(l: Lamp, p: vec3f, n: vec3f, turn: f32, taps: i32) -> f32 {
  let texel = 2.0 * l.t * (l.at.y - p.y) / g.extra[2].y; let s = seat(l, p + n * (texel * 1.8 + 0.012)); if (!s.ok) { return 1.0; } let R = g.extra[2].x; let z = s.z - 0.0006; let one = 1.0 / (g.extra[2].y * R); let lo = l.tile / R + one; let hi = (l.tile + 1.0) / R - one; let size = 0.13;
  // the lamp as seen from here, laid out on its own sheet: how wide to look for whatever is in the way
  let span = 1.0 / (2.0 * l.t * R); let look = size * min(0.6, (s.w - 0.3) / (0.3 * s.w) * 0.18) * span; let many = vec2f(textureDimensions(lampStill)); let fine = vec2f(textureDimensions(lampStir)); var over = 0.0; var k = 0.0;
  for (var i = 0; i < 8; i++) { let f = (f32(i) + 0.5) / 8.0; let a = f32(i) * 2.3999632 + turn; let q = clamp(s.uv + vec2f(cos(a), sin(a)) * sqrt(f) * look, lo, hi); let d1 = textureLoad(lampStill, vec2i(q * many), 0); let d2 = textureLoad(lampStir, vec2i(q * fine), 0); if (d1 < z) { over += depthOf(l, d1); k += 1.0; } if (d2 < z) { over += depthOf(l, d2); k += 1.0; } }
  if (k == 0.0) { return 1.0; } let near = over / k; let wide = clamp(size * (s.w - near) / (near * s.w) * span, one * 1.2, look); var t = 0.0;
  for (var i = 0; i < taps; i++) { let f = (f32(i) + 0.5) / f32(taps); let a = f32(i) * 2.3999632 + turn; let q = clamp(s.uv + vec2f(cos(a), sin(a)) * sqrt(f) * wide, lo, hi); t += min(textureSampleCompareLevel(lampStill, closer, q, z), textureSampleCompareLevel(lampStir, closer, q, z)); } return t / f32(taps); }
fn bumpy(n: vec3f, P: vec3f, h: f32) -> vec3f { let px = dpdx(P); let py = dpdy(P); let a = cross(py, n); let b = cross(n, px); let det = dot(px, a); return normalize(abs(det) * n - sign(det) * (dpdx(h) * a + dpdy(h) * b) + n * 1e-9); }
fn grain(v: vec2f) -> f32 { return noise(vec2f(0.8 * v.x - 0.6 * v.y, 0.6 * v.x + 0.8 * v.y)) * 0.6 + noise(vec2f(0.67 * v.x - 1.74 * v.y, 1.74 * v.x + 0.67 * v.y) + 7.3) * 0.4; }
fn dither(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p + 5.588238 * g.page.z, vec2f(0.06711056, 0.00583715)))); }
struct Lobe { d: vec3f, s: vec3f }
/// One light on one surface, the way SceneKit adds it up.
fn shine(L: vec3f, N: vec3f, V: vec3f, col: vec3f, C: vec3f, rough: f32, metal: f32) -> vec3f { let nl = clamp(dot(N, L), 0.0, 1.0); if (nl <= 0.0) { return vec3f(0.0); } let H = normalize(L + V); let r = max(rough, 0.089); let a = r * r; let nh = clamp(dot(N, H), 0.0, 1.0); let lh = clamp(dot(L, H), 0.0, 1.0); let nv = clamp(dot(N, V), 0.0, 1.0) + 1e-4; let q = (nh * a * a - nh) * nh + 1.0; let D = a * a / (q * q); let vis = 0.5 / (nl * sqrt(nv * nv * (1.0 - a * a) + a * a) + nv * sqrt(nl * nl * (1.0 - a * a) + a * a) + 1e-5); let F0 = mix(vec3f(0.04), C, metal); let F = F0 + (1.0 - F0) * pow(1.0 - lh, 5.0); return col * nl * (C * (1.0 - metal) + F * D * vis); }

@fragment fn main(v: Vout, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  let q0 = insts[v.i]; let m = mats[q0.mat]; let flags = m.flags.y;
  let O = facts(0, 3).xyz; let N3 = facts(1, 3).xyz; let A = facts(2, 3).xyz; let B = facts(3, 3).xyz; let E = facts(4, 3).xyz; let flip = vec3f(1.0, 1.0, -1.0);
  if (KIND == 3) { // the open sky
    let h = normalize(v.p - g.eye.xyz) * flip; let top = facts(3, 2).rgb; let haze = facts(4, 2).rgb; let gl = facts(5, 2).rgb; let s4 = facts(6, 2); let cloud = s4.w; let up = max(h.y, 0.0); let s = max(dot(h, s4.xyz), 0.0);
    var c = mix(haze, top, pow(up, 0.6)); c += gl * (0.35 * pow(s, 6.0) + 1.6 * pow(s, 90.0)) * smoothstep(-0.02, 0.12, h.y);
    if (h.y > 0.02) { let p = h.xz / (h.y + 0.18) * 1.7 + g.eye.w * 0.004; let f = 0.5 * noise(p) + 0.27 * noise(p * 2.1 + 7.0) + 0.15 * noise(p * 4.3 + 3.0) + 0.08 * noise(p * 8.7); let over = clamp(cloud - 1.0, 0.0, 1.0); let a = smoothstep(0.5 - 0.5 * over, 0.78 - 0.42 * over, f) * smoothstep(0.02, 0.3, h.y) * min(cloud, 1.0); c = mix(c, mix(haze * mix(1.12, 0.62, over), vec3f(1.3 - 0.32 * over) * max(haze.x, max(haze.y, haze.z)) + gl * 0.12, smoothstep(0.5 - 0.3 * over, 0.9, f)), a); }
    return vec4f(c, 1.0); }
  if (KIND == 4) { // sunlight in the air: how much bright air the view passes through on its way across a slanted box
    let c0 = vec3f(q0.a.x, q0.b.x, q0.c.x); let c1 = vec3f(q0.a.y, q0.b.y, q0.c.y); let c2 = vec3f(q0.a.z, q0.b.z, q0.c.z); let at = vec3f(q0.a.w, q0.b.w, q0.c.w); let det = dot(cross(c0, c1), c2); let r0 = cross(c1, c2) / det; let r1 = cross(c2, c0) / det; let r2 = cross(c0, c1) / det; let rel = g.eye.xyz - at; let way = normalize(v.p - g.eye.xyz);
    let o = vec3f(dot(rel, r0), dot(rel, r1), dot(rel, r2)); var d = vec3f(dot(way, r0), dot(way, r1), dot(way, r2)); d += (1.0 - step(vec3f(1e-6), abs(d))) * 1e-6; let a = -o / d; let b = (1.0 - o) / d; let lo = min(a, b); let hi = max(a, b); let t0 = max(0.0, max(lo.x, max(lo.y, lo.z))); var t1 = min(hi.x, min(hi.y, hi.z));
    // stops at whatever is in the way
    let dz = textureLoad(deep, vec2i(v.at.xy), 0); let w4 = g.inv * vec4f((v.at.x / g.page.x) * 2.0 - 1.0, 1.0 - (v.at.y / g.page.y) * 2.0, max(dz, 1e-6), 1.0); t1 = min(t1, length(w4.xyz / w4.w - g.eye.xyz)); let run = max(0.0, t1 - t0); let q = o + d * (t0 + t1) * 0.5; let e = clamp(q.xy * (1.0 - q.xy) * 5.0, vec2f(0.0), vec2f(1.0)); let w = g.eye.xyz + way * (t0 + t1) * 0.5; let t = g.eye.w;
    let dust = 0.62 + 0.76 * noise(w.xz * 0.55 + vec2f(t * 0.05 + w.y * 0.4, w.y * 0.3 - t * 0.03)); return vec4f(m.glow.rgb * (1.0 - exp(-run * 0.4)) * e.x * e.y * (1.0 - 0.6 * q.z) * dust, 1.0); }
  let P = v.p * flip; let V = normalize(g.eye.xyz * flip - P); var G = normalize(v.n) * flip; if (dot(G, V) < 0.0 && (flags & 2u) != 0u) { G = -G; } var N = G;
  var tex = textureSampleBias(tDiff, tile, v.uv, g.more.y); if (LEAF) { let a = tex.a; if (a < 0.4) { discard; } tex.a = 1.0; }
  var C = tex.rgb * m.color.rgb * v.c.rgb; var alpha = tex.a * m.color.a * v.c.a * q0.shade;
  if (!LIT) { let e = m.glow.rgb; return finish(vec4f(select(C, C + e, dot(e, e) > 0.0), alpha), P, flags); }
  if (KIND == 5) { return vec4f(C, 1.0); }
  // the picture of its bumps, stood up on the surface without needing to know which way the picture runs
  { let nm = textureSampleBias(tNorm, tile, v.uv, g.more.y).xyz * 2.0 - 1.0; if (m.flags.z != 0u) { let px = dpdx(P); let py = dpdy(P); let ux = dpdx(v.uv); let uy = dpdy(v.uv); let a = cross(py, N); let b = cross(N, px); let T = a * ux.x + b * uy.x; let S = a * ux.y + b * uy.y; let k = inverseSqrt(max(max(dot(T, T), dot(S, S)), 1e-20)); let nn = mix(vec3f(0.0, 0.0, 1.0), nm, m.bump); let way = select(-1.0, 1.0, dot(px, a) >= 0.0); N = normalize((T * nn.x + S * nn.y) * k * way + N * max(nn.z, 0.05)); } }
  var rough = m.rough; if (m.flags.w != 0u) { rough *= textureSample(tRough, tile, v.uv).g; } var metal = m.metal; let MACRO = m.finA.x; let POLISH = m.finA.y; let COAT = m.finA.z; let GRIT = m.finA.w; let THIN = m.finB.x;
  var skin = 0.0; var hair = 0.0; var hard = 0.0; var cloth = 0.0; var comb = 0.0; var strand = 0.5; var lay = vec3f(0.0, 1.0, 0.0);
  if (FOLK) {
    let dye = (insts[v.i].skin >> 20u) & 255; let R = vec3f(v.uv, v.u1.x); skin = clamp(v.u1.y, 0.0, 1.0); hair = clamp(v.u2.x, 0.0, 1.0); hard = clamp(v.u2.y, 0.0, 1.0); cloth = clamp(1.0 - skin - hair - hard, 0.0, 1.0); comb = step(1.5, v.u2.x); if (dye > 0) { C = theirs(C, f32(dye), cloth, skin, hair); } let wov = floor(max(0.0, -v.u1.y) + 0.5); let art = floor(max(0.0, -v.u2.x) + 0.5); let edge = v.u2.y; let sew0 = (1.0 - clamp(select(edge - 1.0, -edge, edge < 0.0), 0.0, 1.0)) * 0.016; var H = 0.0;
    let pix = length(fwidth(R)); let fine = 1.0 - smoothstep(0.0012, 0.003, pix); let q = vec2f(R.x * 8.0 + R.z * 5.0, R.y * 9.0 + R.x * 3.0); let w = vec2f(R.x * 0.8 + R.z * 0.6, R.y); let fold = noise(q + 3.7) * 0.65 + noise(q * 2.1 + 9.2) * 0.35; let close = 1.0 - smoothstep(0.0003, 0.0011, pix); let mid = 1.0 - smoothstep(0.0008, 0.0035, pix);
    if (art > 0.5) {
      let lum = dot(C, vec3f(0.3, 0.55, 0.15)); var so = max(0.0006, pix * 0.7); let ink = select(vec3f(0.74, 0.68, 0.56), vec3f(0.018, 0.024, 0.045), lum > 0.16); let warm = select(vec3f(0.78, 0.27, 0.05), ink, C.r > C.b * 2.2); var on = 0.0; var hot = 0.0; let body = step(abs(R.x), 0.17);
      if (art < 1.5) { let s = abs(fract(R.y / 0.036) - 0.5) * 0.036; on = 1.0 - smoothstep(0.0062 - so, 0.0062 + so, s); }
      else if (art < 2.5) { let s = abs(R.y - 1.19); on = 1.0 - smoothstep(0.03 - so, 0.03 + so, s); hot = 1.0 - smoothstep(0.0035 - so, 0.0035 + so, abs(s - 0.041)); }
      else if (art > 5.5) { on = 1.0 - smoothstep(-so, so, R.y - 1.13); hot = 1.0 - smoothstep(0.004 - so, 0.004 + so, abs(R.y - 1.138)); }
      else { let rear = art > 4.5 && R.z > 0.0; let grow = select(0.074, 0.098, rear);
        if (art < 3.5 || rear) { var p = vec2f(select(R.x, -R.x, rear), R.y - 1.215) / grow; so /= grow; if (art < 3.5 && R.z > 0.0) { p = vec2f(9.0); } let hill = max(0.62 - abs(p.x + 0.2) * 1.15, 0.3 - abs(p.x - 0.5) * 0.95); let jag = 0.07 * abs(fract(p.x * 3.2) - 0.5); on = smoothstep(-so, so, hill - p.y) * smoothstep(-so, so, p.y + 0.42); on *= 1.0 - smoothstep(-so, so, p.y - hill + 0.3 - jag * 2.0) * smoothstep(-so, so, hill - p.y - 0.07); hot = 1.0 - smoothstep(0.19 - so, 0.19 + so, length(p - vec2f(0.52, 0.55))); let word = step(abs(p.y + 0.62), 0.075) * step(abs(p.x), 0.8) * step(0.3, fract(p.x * 4.6 + 0.2)); on = max(on, word) * body; hot *= body; }
        else if (R.z < 0.0) { var p = vec2f(abs(R.x) - 0.068, R.y - 1.265); if (R.x < 0.0) { p = vec2f(9.0); } let r = length(p); let a = atan2(p.y, p.x); on = (1.0 - smoothstep(0.0026 - so, 0.0026 + so, abs(r - 0.0185))) * step(0.55, abs(a)); hot = 1.0 - smoothstep(0.0068 - so, 0.0068 + so, r); } }
      let worn = 0.9 + 0.1 * noise(w * 900.0); C = mix(C, ink, on * worn); C = mix(C, warm, hot * worn); }
    var knit = 0.0; var slub = 0.0;
    if (wov > 2.5 && wov < 3.5) { knit = sin((w.x + w.y) * 2900.0); slub = noise(vec2f(w.x * 760.0, w.y * 70.0)) * 0.6 + noise(vec2f(w.x * 90.0, w.y * 800.0)) * 0.4 - 0.5; }
    else if (wov > 3.5 && wov < 4.5) { knit = noise(w * 1300.0) * 2.0 - 1.0; slub = noise(w * 420.0) - 0.5; } else if (wov > 6.5) { knit = sin(w.x * 1700.0) * sin((w.y + R.z * 0.8) * 1700.0); } else if (wov < 5.5) { knit = sin(w.x * 2600.0) * (0.6 + 0.4 * sin(w.y * 3800.0)); slub = noise(vec2f(w.x * 240.0, w.y * 900.0)) - 0.5; }
    let weave = max(cloth, step(6.5, wov)); H = cloth * fold * 0.005 + weave * (knit * 0.00013 * close + slub * 0.00035 * mid); C *= 1.0 + weave * ((fold - 0.5) * 0.09 + knit * 0.07 * close + slub * 0.17 * mid);
    if (wov > 0.5 && sew0 < 0.0158) { let wd = max(0.0007, pix * 0.75); let join = (1.0 - smoothstep(wd, wd * 2.4, sew0)) * (1.0 - smoothstep(0.003, 0.012, pix)); let along = R.y + R.x * 0.77 + R.z * 0.63; let run = fract(along * 260.0); let row = 1.0 - smoothstep(0.0003, 0.0008, abs(sew0 - 0.0040)); let sew = row * smoothstep(0.08, 0.2, run) * (1.0 - smoothstep(0.66, 0.8, run)) * mid; let by = exp(-sew0 * 260.0); let lum = dot(C, vec3f(0.3, 0.55, 0.15));
      H += (sew * 0.0007 - join * 0.0011 - row * 0.0003 * mid + by * 0.0011 * (noise(vec2f(along * 130.0, sew0 * 200.0)) - 0.5) * mid) * weave; C *= 1.0 - 0.5 * join; if (wov > 2.5 && wov < 3.5) { C *= 1.0 + 0.3 * by * noise(w * 170.0); } C = mix(C, select(C * 1.5 + 0.035, C * 0.62, lum > 0.2), sew * 0.8); }
    let blotch = noise(R.xy * 90.0 + R.z * 60.0); let pore = noise(vec2f(R.x + R.z * 0.7, R.y - R.z * 0.4) * 900.0); C *= 1.0 + skin * ((blotch - 0.5) * 0.07 + (pore - 0.5) * 0.06 * fine); H += skin * pore * 0.00006 * fine;
    if (hair > 0.01) { if (comb > 0.5) { let away = length(fwidth(R.xy)); let s1 = mix(0.5, noise(vec2f(R.x * 620.0, R.y * 10.0)), 1.0 - smoothstep(0.0009, 0.0028, away)); let s2 = mix(0.5, noise(vec2f(R.x * 230.0 + 9.0, R.y * 6.0)), 1.0 - smoothstep(0.0025, 0.007, away)); let s3 = noise(vec2f(R.x * 80.0 + 31.0, R.y * 4.0)); strand = s1 * 0.42 + s2 * 0.36 + s3 * 0.22; H += hair * strand * 0.0021; C *= mix(1.0, 0.62 + strand * 0.8, hair);
        var al = dpdy(P) * dpdx(R.x) - dpdx(P) * dpdy(R.x); let down = normalize(vec3f(0.0, 1.0, 0.0) - N * N.y + 1e-4); al = select(down, normalize(al), length(al) > 1e-12); lay = normalize(mix(al * select(1.0, -1.0, dot(al, down) < 0.0), down, smoothstep(0.0012, 0.0045, away)) + 1e-5); }
      else { let d = normalize(R.xz + vec2f(1e-4, 0.012)); strand = mix(noise(d * 7.0 + R.y * 2.0 + 20.0), noise(d * 26.0 + R.y * 5.0 + 40.0), 0.45 * (1.0 - smoothstep(0.004, 0.012, pix))); H += hair * strand * 0.007; C *= 1.0 + hair * (strand - 0.5) * 0.75; } }
    let cheek = vec3f(abs(R.x), R.y, -R.z) - vec3f(0.071, -0.044, 0.094); let nose = vec3f(R.x, R.y, -R.z) - vec3f(0.0, -0.037, 0.13); C *= mix(vec3f(1.0), vec3f(1.12, 0.79, 0.76), 0.55 * skin * max(exp(-dot(cheek, cheek) * 1500.0), 0.6 * exp(-dot(nose, nose) * 4200.0)));
    N = bumpy(N, P, H); rough = mix(mix(mix(select(select(0.94, 0.86, wov > 2.5 && wov < 3.5), 0.62, wov > 5.5), 0.5, skin), 0.55, hair), select(0.3, 0.58, wov > 6.5), hard);
  }
  var grip = 1.0; var fineness = 95.0; let g3 = abs(G); let Q = select(select(P.xy, vec2f(P.z, P.y), g3.x > g3.z), P.xz, g3.y > 0.6);
  if (PAD) {
    let busy = v.u1.x; let flap = smoothstep(0.4, 0.6, v.u1.y); let crease = v.u2.x; let seam = v.u2.y; let q = Q; let pix = length(fwidth(q)); let fine = 1.0 - smoothstep(0.0009, 0.003, pix); let mid = 1.0 - smoothstep(0.004, 0.014, pix); let gr = noise(q * 420.0) * 0.6 + noise(q * 910.0 + 5.0) * 0.4; let weave = sin(q.x * 1900.0) * sin(q.y * 1900.0) * 0.5 + 0.5; var h = mix(gr, weave, flap) * 0.0003 * fine;
    let bend = q + 0.12 * vec2f(noise(q * 3.0 + 1.0), noise(q * 3.0 + 8.0)); let r1 = 1.0 - abs(noise(bend * vec2f(7.0, 21.0)) * 2.0 - 1.0); let r2 = 1.0 - abs(noise(bend * vec2f(19.0, 6.0) + 30.0) * 2.0 - 1.0); h += (r1 * r1 * r1 + r2 * r2 * r2) * (0.0011 * crease + 0.0003) * (1.0 - 0.8 * flap);
    let run = fract((P.x + P.y + P.z) * 105.0); let stitch = (1.0 - smoothstep(0.0007, 0.0016, seam)) * smoothstep(0.1, 0.2, run) * (1.0 - smoothstep(0.72, 0.84, run)); let groove = 1.0 - smoothstep(0.001, 0.007, seam); h += (stitch * 0.0008 - groove * 0.0012) * mid; C = mix(C * (1.0 - 0.3 * groove), vec3f(0.36, 0.37, 0.38), stitch * mid * 0.8);
    let top = smoothstep(0.55, 0.9, G.y); let cloud = noise(q * 1.1 + 3.0) * 0.5 + noise(q * 2.9 + 17.0) * 0.3 + noise(q * 8.3) * 0.2; let speck = noise(q * 60.0) * 0.6 + noise(q * 170.0) * 0.4; var dust = top * (0.05 + 0.75 * busy) * smoothstep(0.42, 0.85, cloud) * (0.5 + speck * mix(0.5, 1.0, mid)) + top * busy * 0.05; var marks = 0.0; var rubber = 0.0;
    if (top > 0.0 && pix < 0.02) { for (var k = 0; k < 2; k++) { let at = q * 2.3 + f32(k) * 7.37; let c = floor(at); let a = hash2(c + 1.7); let b = hash2(c + 9.1); let s = hash2(c + 4.3); if (s > 0.06 + busy * 0.4) { continue; } var d = (at - c - 0.5 - 0.3 * (vec2f(a, b) - 0.5)) / 2.3; let w = a * 6.2832; let cs = cos(w); let sn = sin(w); d = vec2f(cs * d.x - sn * d.y, sn * d.x + cs * d.y); let ball = (d - vec2f(0.006, 0.055)) / vec2f(0.047, 0.078); let heel = (d + vec2f(0.0, 0.075)) / vec2f(0.031, 0.042); var foot = max(1.0 - smoothstep(0.75, 1.05, length(ball)), 1.0 - smoothstep(0.7, 1.05, length(heel))); foot *= smoothstep(0.05, 0.6, noise(q * 24.0 + b * 20.0)) * (0.6 + 0.4 * sin(d.y * 420.0) * mid) * (0.25 + 0.75 * b * b); if (a > 0.45) { marks += foot; } else { rubber += foot; } } }
    dust = clamp(dust + marks * 0.34, 0.0, 0.75) * (1.0 - 0.35 * flap); C *= 1.0 - 0.45 * clamp(rubber, 0.0, 1.0); C = mix(C, vec3f(0.6, 0.62, 0.65), dust * 0.55); rough = mix(0.5 - 0.1 * busy * (1.0 - cloud), 0.88, max(flap, clamp(dust * 1.6, 0.0, 1.0))); N = bumpy(N, P, h);
  }
  if (MOULD) { let gloss = smoothstep(0.35, 0.65, clamp(v.uv.x, 0.0, 1.0)); let steel = step(0.5, v.uv.y); grip = (1.0 - gloss) * (1.0 - steel); fineness = 620.0; rough = mix(mix(0.66, 0.2, gloss), 0.34, steel); metal = steel; C *= 1.0 - 0.12 * gloss * (1.0 - steel); }
  var tone = 0.0; if (MACRO > 0.0) { tone = (noise(Q * 0.17 + 3.1) - 0.5) * 1.1 + (noise(Q * 0.61 + 11.7) - 0.5) * 0.7 + (noise(Q * 2.2) - 0.5) * 0.3; C *= 1.0 + MACRO * tone; }
  if (GRIT > 0.0) { let w = fwidth(Q * fineness); let fade = 1.0 - smoothstep(0.35, 1.0, max(w.x, w.y)); if (fade > 0.0) { let q = Q * fineness; let c0 = grain(q); let cx = grain(q + vec2f(0.45, 0.0)); let cy = grain(q + vec2f(0.0, 0.45)); let ax = select(vec3f(0.0, 0.0, 1.0), vec3f(1.0, 0.0, 0.0), g3.y > 0.6 || g3.x <= g3.z); let ay = select(vec3f(0.0, 1.0, 0.0), vec3f(0.0, 0.0, 1.0), g3.y > 0.6); N = normalize(N - GRIT * grip * fade * (ax * (cx - c0) + ay * (cy - c0))); C *= 1.0 - 0.16 * grip * fade * (0.5 - c0); } }
  let G1 = G * sign(dot(G, N) + 1e-5); var soak = 0.0; var pool = 0.0;
  if (!FOLK) { let sky = facts(7, 2); let past = max(A - P, P - B); let open = smoothstep(0.02, 0.25, max(past.y, max(past.x, past.z))) * step(P.y, 200.0);
    if (open > 0.0 && sky.x + sky.y > 0.001) { let laid = smoothstep(0.9, 0.995, G.y); let low = noise(P.xz * 0.23 + 5.3) * 0.62 + noise(P.xz * 0.9 + 1.7) * 0.28 + noise(P.xz * 3.7) * 0.1; let near = 1.0 - smoothstep(0.004, 0.03, length(fwidth(P.xz))); soak = sky.x * open * (0.45 + 0.55 * smoothstep(-0.1, 0.5, G.y)); pool = soak * laid * smoothstep(0.57, 0.68, low) * (1.0 - smoothstep(0.5, 1.2, P.y));
      let dk = 1.0 - soak * (0.42 + 0.16 * pool); C = pow(max(C, vec3f(1e-4)), vec3f(1.0 + 0.16 * soak)) * dk; rough = mix(rough, 0.3, soak * (0.5 + 0.35 * laid)); N = normalize(mix(N, G1, pool)); rough = mix(rough, 0.05, pool);
      if (pool > 0.01 && near > 0.0) { let q = P.xz * 2.6; let c = floor(q); let h = hash2(c + 3.1); let t = fract(g.eye.w * (0.7 + 0.5 * h) + h * 7.0); let d = q - c - 0.3 - 0.4 * vec2f(hash2(c + 8.8), hash2(c + 17.2)); let r = length(d) + 1e-4; let ring = sin((r - t * 0.34) * 62.0) * (1.0 - smoothstep(0.0, 0.075, abs(r - t * 0.34))) * (1.0 - t); N = normalize(N + vec3f(d.x / r, 0.0, d.y / r) * ring * 0.2 * near * pool); }
      let lie = noise(P.xz * 1.9 + 11.0) * 0.6 + noise(P.xz * 6.3 + P.y) * 0.4; var cover = open * smoothstep(1.13 - sky.y * 0.73, 1.24 - sky.y * 0.52, clamp(N.y, 0.0, 1.0) * 0.82 + lie * 0.3) * min(1.0, sky.y * 1.15); let trod = noise(P.xz * vec2f(0.31, 0.37) + 21.0) * 0.6 + noise(P.xz * 1.15 + 4.0) * 0.28 + noise(P.xz * 5.1) * 0.12; cover *= 1.0 - laid * (1.0 - smoothstep(0.12, 0.3, P.y)) * smoothstep(0.5, 0.63, trod) * 0.8;
      C = mix(C, vec3f(0.5, 0.535, 0.59) * (0.86 + 0.24 * lie), cover); rough = mix(rough, 0.72, cover); soak *= 1.0 - cover; pool *= 1.0 - cover; } }
  // ---- light that has been round the room
  let W = P + N * 0.3 - O; let L = W * 2.0; let outside = max(-W, W - (N3 - 1.0) * 0.5); var far = smoothstep(-2.5, 0.0, max(outside.x, outside.z)); let gr = lightAt(N3, L, 0.0); let gg = lightAt(N3, L, 1.0); let gb = lightAt(N3, L, 2.0); let up = facts(1, 2).rgb; let down = facts(2, 2).rgb; let W0 = vec3f(gr.w, gg.w, gb.w); let lean3 = vec3f(dot(gr.xyz, N), dot(gg.xyz, N), dot(gb.xyz, N));
  var I = max(vec3f(0.0), W0 + 0.667 * lean3); I = mix(I, mix(down, up, N.y * 0.5 + 0.5), far); let back = mix(max(vec3f(0.0), W0 - 0.667 * lean3), mix(down, up, 0.5 - N.y * 0.5), far);
  if (LEAF) { I = I * 0.75 + back * vec3f(0.5, 0.62, 0.22); } if (THIN > 0.0) { I += back * THIN * (0.4 + 0.6 * C); }
  let screen = vec2i(v.at.xy); var seen = 1.0; if (!CLEAR) { seen = textureSampleLevel(corners, soft, v.at.xy / g.page.xy, 0.0).r; } let many = i32(facts(0, 2).x);
  if (!FOLK && far < 1.0) { let shut = lightAt(N3, L + G1 * 0.75 - 0.5, 3.0).w * 0.6 + lightAt(N3, L + G1 * 2.0 - 0.5, 3.0).w * 0.3; seen *= 1.0 - 0.75 * min(1.0, shut) * (1.0 - far);
    let lean = gr.xyz * 0.3 + gg.xyz * 0.5 + gb.xyz * 0.2; let much = length(lean); let way = clamp(much / max(1e-3, gr.w * 0.3 + gg.w * 0.5 + gb.w * 0.2) * 0.9, 0.0, 0.85); var shade = 1.0; let d = normalize(lean + vec3f(0.0, 1e-3, 0.0)); for (var i = 0; i < many; i++) { let a = facts(i, 0); let off = a.xyz - P; if (dot(off, off) > 14.0) { continue; } shade *= between(P, G, d, a.xyz, facts(i, 1).xyz, a.w); } I *= mix(1.0, shade, way * (1.0 - far)); }
  // ---- what the surface mirrors
  let K = select(N, normalize(mix(G1, N, 0.22)), POLISH > 0.0); let Rf = reflect(-V, K); let nv = clamp(dot(N, V), 0.0, 1.0); var S = max(vec3f(0.0), W0 + vec3f(dot(gr.xyz, Rf), dot(gg.xyz, Rf), dot(gb.xyz, Rf))); S = mix(S, mix(down, up, smoothstep(-0.2, 0.6, Rf.y)), far); var ro = clamp(rough - POLISH * (0.16 + 0.45 * tone), 0.08, 1.0); let dx = dpdx(N); let dy = dpdy(N); ro = sqrt(min(1.0, ro * ro + min(0.6, 1.5 * (dot(dx, dx) + dot(dy, dy))))); var clear = S;
  if (!FOLK) {
    let in0 = step(max(max(A.x - P.x, P.x - B.x), max(A.z - P.z, P.z - B.z)), 0.0); let f3 = max((B - P) / Rf, (A - P) / Rf); let hit = P + Rf * max(0.01, min(min(f3.x, f3.y), f3.z)) - E; let dir = mix(Rf, hit, in0); let base = aroundAt(dir, 5.5); let keep = clamp((S + 0.02) / (base + 0.02), vec3f(0.0), vec3f(3.0));
    S = mix(aroundAt(dir, ro * 5.5) * keep, S, max(soak, smoothstep(0.75, 1.0, ro))); clear = aroundAt(dir, select(0.4, 2.6, POLISH > 0.7)) * keep; let mirrors = (ro < 0.62 && (POLISH > 0.25 || COAT > 0.25 || metal > 0.5)) || pool > 0.05;
    if (mirrors) {
      if (far < 1.0) { var met = follow(O, N3, P + G1 * 0.3, normalize(Rf + G1 * 0.04), hash2(P.xz * 61.0 + P.y * 17.0)); met *= 1.0 - far; S = S * (1.0 - met.w) + met.rgb; clear = clear * (1.0 - met.w) + met.rgb; }
      // the picture as it was a moment ago, wherever the reflection crosses something you can already see
      let ss = glance(P * flip, Rf * flip, ro, dither(v.at.xy)); S = mix(S, ss.rgb, ss.a * (1.0 - smoothstep(0.35, 0.62, ro))); clear = mix(clear, ss.rgb, ss.a);
      if (far < 1.0) { var past = 1.0; for (var i = 0; i < many; i++) { let a = facts(i, 0); let off = a.xyz - P; let along = dot(off, Rf); if (along < 0.0 || dot(off, off) > 20.0 || dot(off, off) - along * along > 1.6) { continue; } past *= mix(between(P, G, Rf, a.xyz, facts(i, 1).xyz, a.w), 1.0, 0.35); } S *= mix(past, 1.0, ss.a); clear *= mix(past, 1.0, ss.a); }
    } }
  let X = ro * vec4f(-1.0, -0.0275, -0.572, 0.022) + vec4f(1.0, 0.0425, 1.04, -0.04); let a4 = min(X.x * X.x, exp2(-9.28 * nv)) * X.x + X.y; let ab = vec2f(-1.04, 1.04) * a4 + X.zw; var sh = S * (mix(vec3f(0.04), max(C, vec3f(0.04)), metal) * ab.x + ab.y);
  if (FOLK) { let edge = pow(1.0 - nv, 3.0); sh += I * C * (skin * (vec3f(0.15, 0.075, 0.055) + edge * vec3f(0.68, 0.48, 0.42)) + cloth * edge * 0.85) + I * edge * edge * vec3f(0.05, 0.058, 0.07); let fl = normalize(V + normalize(vec3f(0.3, 1.0, 0.2)));
    if (comb > 0.5) { let j = (strand - 0.5) * 0.5; let f1 = dot(normalize(lay + N * (0.06 + j)), fl); let f2 = dot(normalize(lay - N * (0.16 - j)), fl); sh += hair * I * (pow(max(0.0, 1.0 - f1 * f1), 48.0) * (C * 0.5 + 0.035) + pow(max(0.0, 1.0 - f2 * f2), 12.0) * C * 0.75); } else { let t = normalize(vec3f(0.0, 1.0, 0.0) - N * N.y + N * (strand - 0.5) * 0.45 + 1e-4); let f = dot(t, fl); sh += hair * I * pow(max(0.0, 1.0 - f * f), 20.0) * (C * 0.6 + 0.02); }
    sh += hard * I * pow(max(0.0, dot(reflect(-V, N), normalize(vec3f(0.35, 1.0, 0.25)))), 60.0) * 0.5; }
  else { sh += S * (0.03 * soak + 0.17 * pool) * (0.35 + 0.65 * pow(1.0 - nv, 2.0)); }
  if (COAT > 0.0) { let c = min(1.0, COAT * (1.25 - grip) * select(0.045 + 0.955 * pow(1.0 - nv, 5.0), 0.1 + 0.9 * pow(1.0 - nv, 3.2), POLISH > 0.7)); I *= 1.0 - c; sh = sh * (1.0 - c) + clear * c; }
  let dee = max(vec3f(seen), ((seen * (2.0404 * C - 0.3324) + (-4.7951 * C + 0.6417)) * seen + (2.7552 * C + 0.6903)) * seen);
  var near3 = vec3f(0.0); if (!CLEAR) { near3 = thrownAt(v.at) * g.more.x; near3 /= 1.0 + 2.0 * max(near3.r, max(near3.g, near3.b)); if (LEAF) { near3 *= 0.5; } }
  var c = C * (I * dee + near3) * (1.0 - metal) + sh * seen; if (GLOWS) { c += m.glow.rgb * select(vec3f(1.0), textureSample(tGlow, tile, v.uv).rgb, (flags & 1024u) != 0u); }
  // ---- the sun, and lamps you can walk up to
  let sunDir = g.sun.xyz * flip; let Nf = N; if (dot(G1, sunDir) > -0.1 && dot(Nf, sunDir) > 0.0 && dot(g.sunCol.rgb, g.sunCol.rgb) > 0.0) { var lit = vec3f(sunny(v.p, G1 * flip, dither(v.at.xy) * 6.2832)); if (lit.x > 0.0) { lit *= stained(v.p, dither(v.at.xy) * 6.2832); } c += shine(sunDir, Nf, V, g.sunCol.rgb * lit, C, ro, metal); if (FOLK) { c += g.sunCol.rgb * lit * C * skin * vec3f(0.12, 0.04, 0.025) * (1.0 - clamp(dot(N, sunDir), 0.0, 1.0)); } }
  { let c0 = cellAt(v.p); let mood = g.extra[0].rgb; let bright = max(mood.x, max(mood.y, mood.z)); let turn = dither(v.at.xy) * 6.2832; let nw = G1 * flip; var sum = vec3f(0.0);
    for (var k = 0u; k < 16u; k++) { let j = hung(c0, k); if (j == 255u) { break; } let l = lamps[j]; let d = l.at - v.p; if (d.y < 0.05) { continue; } let e = power(l, d); if (e * bright < 0.004) { continue; } let D = normalize(d) * flip; let nl = dot(Nf, D); let wrap = select(0.0, 0.25, FOLK); if (nl <= -wrap || dot(G1, D) < -0.15) { continue; }
      let s = lampShade(l, v.p, nw, turn, i32(select(8.0, 14.0, e * bright > 0.05) * g.extra[3].x)); if (s <= 0.0) { continue; } let much = l.tint * mood * (e * s); sum += shine(D, Nf, V, much, C, max(ro, 0.16), metal); if (FOLK) { sum += much * C * skin * vec3f(0.12, 0.04, 0.025) * (1.0 - clamp(nl, 0.0, 1.0)); } if (THIN > 0.0) { sum += much * C * THIN * 0.25; } }
    c += sum * mix(1.0, seen, 0.45); }
  for (var i = 0; i < i32(g.half.w); i++) { let a = g.lamps[i * 2]; let d = a.xyz * flip - P; let l = length(d); if (l < a.w) { c += shine(d / l, Nf, V, g.lamps[i * 2 + 1].rgb * sq(1.0 - sq(l / a.w)), C, ro, metal); } }
  return finish(vec4f(c, alpha), P, flags);
}
fn thrownAt(at: vec4f) -> vec3f { let d = 1.0 / at.w; let q = at.xy / 4.0 - 0.5; let b = floor(q); let f = q - b; let s = vec2i(textureDimensions(thrown)); var t = vec3f(0.0); var k = 0.0; for (var i = 0; i < 4; i++) { let o = vec2f(f32(i & 1), f32(i >> 1)); let a = textureLoad(thrown, clamp(vec2i(b + o), vec2i(0), s - 1), 0); let w = (abs(1.0 - o.x - f.x) + 1e-3) * (abs(1.0 - o.y - f.y) + 1e-3) * max(0.003, 1.0 - abs(a.a - d) / (0.05 * d + 0.03)); t += a.rgb * w; k += w; } return t / k; }
/// Everybody's own colours: their clothes turned round the colour wheel, lighter or darker, brighter or more washed out, and a little variety in skin and hair.
fn theirs(c: vec3f, who: f32, cloth: f32, skin: f32, hair: f32) -> vec3f { let a = hash2(vec2f(who, 3.7)); let b = hash2(vec2f(who, 11.3)); let d = hash2(vec2f(who, 23.9)); let t = a * 6.2832; let k = vec3f(0.57735); let turned = max(vec3f(0.0), c * cos(t) + cross(k, c) * sin(t) + k * dot(k, c) * (1.0 - cos(t))); let lum = dot(turned, vec3f(0.2126, 0.7152, 0.0722)); let worn = mix(vec3f(lum), turned, 0.34 + 0.4 * b) * mix(0.6, 1.25, d);
  return mix(c, worn, cloth) * mix(vec3f(1.0), mix(vec3f(0.8, 0.76, 0.73), vec3f(1.1, 1.12, 1.12), b), skin) * mix(1.0, mix(0.6, 1.7, a), hair); }
fn finish(c0: vec4f, P: vec3f, flags: u32) -> vec4f { let d = length(P * vec3f(1.0, 1.0, -1.0) - g.eye.xyz); let f = clamp((d - g.range.x) / max(1.0, g.range.y - g.range.x), 0.0, 1.0); let how = (flags >> 2u) & 3u; var c = c0; if (P.y < 200.0) { if (how == 2u) { c = vec4f(c.rgb * (1.0 - f), c.a); } else if (how != 3u) { c = vec4f(mix(c.rgb, g.fog.rgb, f), c.a); } } if (how == 0u) { return vec4f(c.rgb, select(1.0, 0.5, FOLK)); } if (how == 3u) { return vec4f(mix(vec3f(1.0), c.rgb, c.a), 1.0); } return vec4f(c.rgb * c.a, select(c.a, 0.0, how == 2u)); }
/// Steps along a reflection across the picture, looking for the first thing in its way.
fn glance(p: vec3f, d: vec3f, ro: f32, odd: f32) -> vec4f {
  if (g.page.w < 0.5) { return vec4f(0.0); } let N = 20; var t = 0.05; var last = 0.0; let grow = 1.28;
  t = 0.04 + 0.05 * odd; for (var i = 0; i < N; i++) { let q = p + d * t; let s = g.clip * vec4f(q, 1.0); if (s.w <= 0.1) { break; } let uv = vec2f(s.x / s.w * 0.5 + 0.5, 0.5 - s.y / s.w * 0.5); if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { break; }
    let z = textureLoad(deep, vec2i(uv * g.page.xy), 0); let here = g.range.z * g.range.w / (z * (g.range.w - g.range.z) + g.range.z); let mine = s.w; let into = mine - here;
    if (into > 0.0 && into < 0.12 + (t - last) * 1.1) { var a = last; var b = t; for (var k = 0; k < 5; k++) { let c = (a + b) * 0.5; let e = g.clip * vec4f(p + d * c, 1.0); let u = vec2f(e.x / e.w * 0.5 + 0.5, 0.5 - e.y / e.w * 0.5); let y = textureLoad(deep, vec2i(u * g.page.xy), 0); if (e.w > g.range.z * g.range.w / (y * (g.range.w - g.range.z) + g.range.z)) { b = c; } else { a = c; } }
      let h = p + d * b; let w = g.was * vec4f(h, 1.0); let u = vec2f(w.x / w.w * 0.5 + 0.5, 0.5 - w.y / w.w * 0.5); let edge = min(u, 1.0 - u); let fade = clamp(min(edge.x, edge.y) * 12.0, 0.0, 1.0) * (1.0 - f32(i) / f32(N)); if (any(u < vec2f(0.0)) || any(u > vec2f(1.0))) { return vec4f(0.0); } return vec4f(min(textureSampleLevel(lastShot, soft, u, clamp(ro * 7.0, 0.0, 4.0)).rgb, vec3f(6.0)), fade); }
    last = t; t = t * grow + 0.05; }
  return vec4f(0.0); }
`;

export const corners = /* wgsl */`
struct Globals { view: mat4x4f, clip: mat4x4f, inv: mat4x4f, eye: vec4f, sun: vec4f, sunCol: vec4f, fog: vec4f, range: vec4f, half: vec4f, suns: array<mat4x4f, 3>, sunR: vec4f, lamps: array<vec4f, 16>, extra: array<vec4f, 8>, page: vec4f, was: mat4x4f, more: vec4f }
@group(0) @binding(0) var<uniform> g: Globals;
@group(0) @binding(1) var deep: texture_depth_multisampled_2d;
@group(0) @binding(2) var facing: texture_multisampled_2d<f32>;
@group(0) @binding(3) var into: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(4) var rough: texture_2d<f32>;
fn far(z: f32) -> f32 { return g.range.z * g.range.w / (z * (g.range.w - g.range.z) + g.range.z); }
fn place(c: vec2i) -> vec3f { let s = vec2i(g.page.xy); let q = clamp(c * 2, vec2i(0), s - 1); let d = far(textureLoad(deep, q, 0)); let u = (vec2f(q) + 0.5) / g.page.xy; return vec3f((u.x * 2.0 - 1.0) * g.half.x, (1.0 - u.y * 2.0) * g.half.y, -1.0) * vec3f(d, d, d); }
/// How much of the open hemisphere is blocked by things close by (after Jimenez's ground-truth method: two arcs each way, on three slices).
@compute @workgroup_size(8, 8) fn look(@builtin(global_invocation_id) id: vec3u) {
  let c = vec2i(id.xy); let p = place(c); if (-p.z > 120.0) { textureStore(into, c, vec4f(1.0)); return; } let w = textureLoad(facing, clamp(c * 2, vec2i(0), vec2i(g.page.xy) - 1), 0).xyz * 2.0 - 1.0; let n = normalize((g.view * vec4f(w, 0.0)).xyz); let v = normalize(-p); let reach = 0.55; let px = min(reach * g.page.y * 0.25 / (g.half.y * -p.z), 110.0);
  let odd = fract(52.9829189 * fract(dot(vec2f(c), vec2f(0.06711056, 0.00583715)))); let odd2 = fract(odd * 7.31 + 0.37); var sum = 0.0;
  for (var s = 0; s < 3; s++) { let a = (f32(s) + odd) * 1.0471976; let d = vec2f(cos(a), sin(a)); let dv = vec3f(d.x, -d.y, 0.0); let ortho = dv - v * dot(dv, v); let axis = normalize(cross(dv, v)); let pn = n - axis * dot(n, axis); let ln = length(pn) + 1e-5; let cosn = clamp(dot(pn, v) / ln, -1.0, 1.0); let nn = sign(dot(ortho, pn)) * acos(cosn); var h = vec2f(-1.0);
    for (var k = 0; k < 2; k++) { let side = f32(k) * 2.0 - 1.0; var hc = cos(nn + side * 1.5707963); for (var j = 0; j < 5; j++) { let r = pow((f32(j) + odd2) / 5.0, 1.5) * px + 1.0; let q = place(c + vec2i(round(d * side * r))) - p; let l = length(q); let fall = clamp(1.0 - l * l / (reach * reach), 0.0, 1.0); hc = max(hc, mix(-1.0, dot(q / max(l, 1e-4), v), sqrt(fall))); } h[k] = hc; }
    var h0 = -acos(clamp(h.x, -1.0, 1.0)); var h1 = acos(clamp(h.y, -1.0, 1.0)); h0 = nn + max(h0 - nn, -1.5707963); h1 = nn + min(h1 - nn, 1.5707963); let sn = sin(nn); sum += ln * 0.25 * ((cosn + 2.0 * h0 * sn - cos(2.0 * h0 - nn)) + (cosn + 2.0 * h1 * sn - cos(2.0 * h1 - nn))); }
  textureStore(into, c, vec4f(clamp(sum / 3.0, 0.0, 1.0), clamp(-p.z / 120.0, 0.0, 1.0), 0.0, 1.0)); }
@compute @workgroup_size(8, 8) fn calm(@builtin(global_invocation_id) id: vec3u) { let c = vec2i(id.xy); let s = vec2i(textureDimensions(rough)); let z0 = far(textureLoad(deep, clamp(c * 2, vec2i(0), vec2i(g.page.xy) - 1), 0)); var t = 0.0; var k = 0.0; for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) { let q = clamp(c + vec2i(x, y), vec2i(0), s - 1); let z = far(textureLoad(deep, clamp(q * 2, vec2i(0), vec2i(g.page.xy) - 1), 0)); let w = max(0.0, 1.0 - abs(z - z0) / (0.02 * z0 + 0.02)); t += textureLoad(rough, q, 0).r * w; k += w; } } textureStore(into, c, vec4f(t / max(k, 1e-3), 0.0, 0.0, 1.0)); }
`;

/** Light thrown by whatever is near: a sunlit mat warms the wall behind it, a red wall tints the floor. Read from the last picture, so light goes on bouncing from picture to picture. Worked out at a quarter of the size and gathered up over time. */
export const thrown = /* wgsl */`
struct Globals { view: mat4x4f, clip: mat4x4f, inv: mat4x4f, eye: vec4f, sun: vec4f, sunCol: vec4f, fog: vec4f, range: vec4f, half: vec4f, suns: array<mat4x4f, 3>, sunR: vec4f, lamps: array<vec4f, 16>, extra: array<vec4f, 8>, page: vec4f, was: mat4x4f, more: vec4f }
@group(0) @binding(0) var<uniform> g: Globals;
@group(0) @binding(1) var deep: texture_depth_multisampled_2d;
@group(0) @binding(2) var facing: texture_multisampled_2d<f32>;
@group(0) @binding(3) var into: texture_storage_2d<rgba16float, write>;
@group(0) @binding(4) var past: texture_2d<f32>;
@group(0) @binding(5) var lastShot: texture_2d<f32>;
@group(0) @binding(6) var soft: sampler;
fn far(z: f32) -> f32 { return g.range.z * g.range.w / (z * (g.range.w - g.range.z) + g.range.z); }
fn spot(c: vec2i) -> vec2i { return clamp(c * 4 + 2, vec2i(0), vec2i(g.page.xy) - 1); }
fn place(q: vec2i) -> vec3f { let d = far(textureLoad(deep, q, 0)); let u = (vec2f(q) + 0.5) / g.page.xy; return vec3f((u.x * 2.0 - 1.0) * g.half.x, (1.0 - u.y * 2.0) * g.half.y, -1.0) * d; }
fn out(v: vec3f) -> vec3f { return vec3f(dot(g.view[0].xyz, v), dot(g.view[1].xyz, v), dot(g.view[2].xyz, v)) + g.eye.xyz; }
fn before(p: vec3f) -> vec3f { let w = g.was * vec4f(p, 1.0); return vec3f(w.x / w.w * 0.5 + 0.5, 0.5 - w.y / w.w * 0.5, w.w); }
fn turned(q: vec2i) -> vec3f { return normalize((g.view * vec4f(textureLoad(facing, q, 0).xyz * 2.0 - 1.0, 0.0)).xyz); }
fn arc(h: f32, n: f32) -> f32 { return 0.25 * (cos(n) + 2.0 * h * sin(n) - cos(2.0 * h - n)); }
@compute @workgroup_size(8, 8) fn gather(@builtin(global_invocation_id) id: vec3u) {
  let c = vec2i(id.xy); let at = spot(c); let p = place(at); if (-p.z > 90.0 || g.page.w < 0.5) { textureStore(into, c, vec4f(0.0, 0.0, 0.0, -p.z)); return; }
  let n = turned(at); let v = normalize(-p); let reach = 3.2; let px = min(reach * g.page.y * 0.5 / (g.half.y * -p.z), g.page.y * 0.4);
  let odd = fract(52.9829189 * fract(dot(vec2f(c) + 5.588238 * g.page.z, vec2f(0.06711056, 0.00583715)))); let odd2 = fract(odd * 7.31 + g.page.z * 0.618034); var sum = vec3f(0.0);
  for (var s = 0; s < 2; s++) { let a = (f32(s) + odd) * 1.5707963; let d = vec2f(cos(a), sin(a)); let dv = vec3f(d.x, -d.y, 0.0); let ortho = dv - v * dot(dv, v); let axis = normalize(cross(dv, v)); let pn = n - axis * dot(n, axis); let ln = length(pn) + 1e-5; let nn = sign(dot(ortho, pn)) * acos(clamp(dot(pn, v) / ln, -1.0, 1.0));
    for (var k = 0; k < 2; k++) { let side = f32(k) * 2.0 - 1.0; var edge = 1.5707963; var had = arc(nn * side + edge, nn * side);
      for (var j = 0; j < 7; j++) { let r = pow((f32(j) + odd2) / 7.0, 1.8) * px + 3.0; let q = at + vec2i(round(d * side * r)); if (any(q < vec2i(0)) || any(q >= vec2i(g.page.xy))) { break; } let there = place(q); let t = there - p; let l = length(t); let fall = clamp(1.0 - l * l / (reach * reach), 0.0, 1.0); if (fall <= 0.0) { continue; }
        // how far this lifts the skyline, and so how much of what this place sees it fills
        let up = acos(clamp(dot(t / max(l, 1e-4), v), -1.0, 1.0)) - nn * side; if (up >= edge) { continue; } let now = arc(nn * side + up, nn * side); let much = max(0.0, had - now) * fall; edge = mix(edge, up, fall); had = arc(nn * side + edge, nn * side);
        let u = before(out(there)); if (u.z < 0.1 || any(u.xy < vec2f(0.0)) || any(u.xy > vec2f(1.0))) { continue; } let to = smoothstep(-0.05, 0.25, dot(turned(q), -t / max(l, 1e-4))); sum += min(textureSampleLevel(lastShot, soft, u.xy, clamp(log2(r * 0.12), 1.0, 5.0)).rgb, vec3f(3.0)) * much * to * ln; } } }
  sum = clamp(sum * 0.5, vec3f(0.0), vec3f(3.0));
  // most of it comes from the pictures before, if this place was in them
  let u = before(out(p)); var keep = 0.0; var old = vec4f(0.0); if (all(u.xy > vec2f(0.0)) && all(u.xy < vec2f(1.0))) { old = textureSampleLevel(past, soft, u.xy, 0.0); keep = 0.92 * (1.0 - smoothstep(0.02, 0.06, abs(old.a - u.z) / u.z)); }
  textureStore(into, c, vec4f(mix(sum, old.rgb, keep), -p.z)); }
@compute @workgroup_size(8, 8) fn ease(@builtin(global_invocation_id) id: vec3u) { let c = vec2i(id.xy); let s = vec2i(textureDimensions(past)); let mid = textureLoad(past, min(c, s - 1), 0); let n = turned(spot(c)); var t = mid.rgb; var k = 1.0;
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) { if (x == 0 && y == 0) { continue; } let q = clamp(c + vec2i(x, y) * 2, vec2i(0), s - 1); let a = textureLoad(past, q, 0); let w = max(0.0, 1.0 - abs(a.a - mid.a) / (0.05 * mid.a + 0.03)) * sq(max(0.0, dot(n, turned(spot(q))))); t += a.rgb * w; k += w; } } textureStore(into, c, vec4f(t / k, mid.a)); }
fn sq(x: f32) -> f32 { return x * x; }
`;

/** Light you can see in the air: sun through the rooflights and cones under the lamps, with whoever is standing in them. Worked out at a quarter of the size, then laid back over the picture without spilling past edges. */
export const air = /* wgsl */`
struct Globals { view: mat4x4f, clip: mat4x4f, inv: mat4x4f, eye: vec4f, sun: vec4f, sunCol: vec4f, fog: vec4f, range: vec4f, half: vec4f, suns: array<mat4x4f, 3>, sunR: vec4f, lamps: array<vec4f, 16>, extra: array<vec4f, 8>, page: vec4f, was: mat4x4f, more: vec4f }
@group(0) @binding(0) var<uniform> g: Globals;
@group(0) @binding(1) var deep: texture_depth_multisampled_2d;
@group(0) @binding(2) var shadowMap: texture_depth_2d_array;
@group(0) @binding(3) var nearer: sampler_comparison;
@group(0) @binding(4) var table: texture_2d<f32>;
` + lampSide + /* wgsl */`
@group(0) @binding(5) var<storage, read> lamps: array<Lamp>;
@group(0) @binding(6) var<storage, read> cells: array<vec4u>;
@group(0) @binding(7) var lampStill: texture_depth_2d;
@group(0) @binding(8) var lampStir: texture_depth_2d;
@group(0) @binding(9) var closer: sampler_comparison;
@group(0) @binding(10) var into: texture_storage_2d<rgba16float, write>;
@group(0) @binding(11) var rough: texture_2d<f32>;
@group(0) @binding(12) var stain: texture_2d_array<f32>;
` + lampReach + /* wgsl */`
fn far(z: f32) -> f32 { return g.range.z * g.range.w / (z * (g.range.w - g.range.z) + g.range.z); }
fn hash2(p: vec2f) -> f32 { var q = fract(vec3f(p.x, p.y, p.x) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn noise(p: vec2f) -> f32 { let i = floor(p); var f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i), hash2(i + vec2f(1.0, 0.0)), f.x), mix(hash2(i + vec2f(0.0, 1.0)), hash2(i + vec2f(1.0, 1.0)), f.x), f.y); }
fn sunHere(p: vec3f) -> vec3f { for (var k = 0; k < i32(g.sunCol.w); k++) { let q = g.suns[k] * vec4f(p, 1.0); if (max(abs(q.x), abs(q.y)) < 0.99) { let uv = vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5); let lit = vec3f(textureSampleCompareLevel(shadowMap, nearer, uv, k, q.z + 0.0003)); let n = textureDimensions(stain).x; if (n < 8u) { return lit; } let s = textureLoad(stain, vec2i(uv * f32(n)), k, 0); return lit * s.rgb * mix(2.6, 1.0, s.a); } } return vec3f(1.0); }
@compute @workgroup_size(8, 8) fn march(@builtin(global_invocation_id) id: vec3u) {
  let c = vec2i(id.xy); let s = vec2i(g.page.xy); let q = clamp(c * 4 + 2, vec2i(0), s - 1); let z = textureLoad(deep, q, 0); let dist = far(z); let u = (vec2f(q) + 0.5) / g.page.xy; let a = g.inv * vec4f(u.x * 2.0 - 1.0, 1.0 - u.y * 2.0, 0.5, 1.0); let way = normalize(a.xyz / a.w - g.eye.xyz); let ahead = -vec3f(g.view[0].z, g.view[1].z, g.view[2].z); let end = dist / max(0.05, dot(way, ahead));
  // only the air inside the building
  let A = textureLoad(table, vec2i(2, 3), 0).xyz; let B = textureLoad(table, vec2i(3, 3), 0).xyz; let lo = vec3f(A.x, 0.0, -B.z); let hi = vec3f(B.x, B.y - 0.6, -A.z); let inv = 1.0 / (way + vec3f(1e-6)); let t1 = (lo - g.eye.xyz) * inv; let t2 = (hi - g.eye.xyz) * inv; let n3 = min(t1, t2); let f3 = max(t1, t2); let start = max(0.3, max(n3.x, max(n3.y, n3.z))); let stop = min(end, min(f3.x, min(f3.y, f3.z)));
  var got = vec3f(0.0); if (stop > start) { let N = 22; let step = (stop - start) / f32(N); let odd = fract(52.9829189 * fract(dot(vec2f(c), vec2f(0.06711056, 0.00583715)))); let cosine = dot(way, g.sun.xyz); let phase = 0.35 + 0.65 * pow(cosine * 0.5 + 0.5, 3.0); let sunny = dot(g.sunCol.rgb, g.sunCol.rgb) > 0.0; let mood = g.extra[0].rgb;
    for (var i = 0; i < N; i++) { let p = g.eye.xyz + way * (start + (f32(i) + odd) * step); let dust = 0.7 + 0.6 * noise(p.xz * 0.6 + vec2f(g.eye.w * 0.05 + p.y * 0.5, p.y * 0.35 - g.eye.w * 0.03)); var here = vec3f(0.0); if (sunny) { here += g.sunCol.rgb * phase * sunHere(p) * 0.4; }
      let cs = cellAt(p); for (var k = 0u; k < 6u; k++) { let j = hung(cs, k); if (j == 255u) { break; } let l = lamps[j]; let d = l.at - p; if (d.y < 0.12) { continue; } let e = power(l, d); if (e < 0.02) { continue; } let t = seat(l, p); var lit = 1.0; if (t.ok) { lit = min(textureSampleCompareLevel(lampStill, closer, t.uv, t.z - 0.002), textureSampleCompareLevel(lampStir, closer, t.uv, t.z - 0.002)); } here += l.tint * mood * min(e, 4.0) * lit * 0.22; }
      got += here * dust; } got *= step * g.extra[2].w * min(1.0, 6.5 / B.y); }
  textureStore(into, c, vec4f(got, dist)); }
@compute @workgroup_size(8, 8) fn rest(@builtin(global_invocation_id) id: vec3u) { let c = vec2i(id.xy); let s = vec2i(textureDimensions(rough)); let mid = textureLoad(rough, min(c, s - 1), 0); var t = vec3f(0.0); var k = 0.0; for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) { let q = textureLoad(rough, clamp(c + vec2i(x, y), vec2i(0), s - 1), 0); let w = max(0.02, 1.0 - abs(q.a - mid.a) / (0.05 * mid.a + 0.05)); t += q.rgb * w; k += w; } } textureStore(into, c, vec4f(t / k, mid.a)); }
`;
export const airOver = /* wgsl */`
@group(0) @binding(0) var<uniform> g: array<vec4f, 64>;
@group(0) @binding(1) var deep: texture_depth_multisampled_2d;
@group(0) @binding(2) var air: texture_2d<f32>;
@vertex fn full(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); return vec4f(p * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), 0.0, 1.0); }
@fragment fn lay(@builtin(position) spot: vec4f) -> @location(0) vec4f { let r = g[16]; let at = spot.xy * g[55].xy / g[60].zw; let z = textureLoad(deep, vec2i(at.xy), 0); let d = r.z * r.w / (z * (r.w - r.z) + r.z); let q = at.xy / 4.0 - 0.5; let b = floor(q); let f = q - b; let s = vec2i(textureDimensions(air)); var t = vec3f(0.0); var k = 0.0;
  for (var i = 0; i < 4; i++) { let o = vec2f(f32(i & 1), f32(i >> 1)); let a = textureLoad(air, clamp(vec2i(b + o), vec2i(0), s - 1), 0); let w = (abs(1.0 - o.x - f.x) + 1e-3) * (abs(1.0 - o.y - f.y) + 1e-3) * max(0.004, 1.0 - abs(a.a - d) / (0.06 * d + 0.05)); t += a.rgb * w; k += w; } return vec4f(t / k, 0.0); }
`;

/** Everything after the picture has been taken: the glow round bright things, a film's curve, darker corners. */
export const film = /* wgsl */`
struct Out { @builtin(position) at: vec4f, @location(0) uv: vec2f }
@vertex fn full(@builtin(vertex_index) i: u32) -> Out { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); return Out(vec4f(p * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), 0.0, 1.0), p); }
@group(0) @binding(0) var shot: texture_multisampled_2d<f32>;
@group(0) @binding(1) var one: texture_2d<f32>;
@group(0) @binding(2) var soft: sampler;
struct How { bloom: f32, crisp: f32, time: f32, x: f32 } @group(0) @binding(3) var<uniform> how: How;
/// Four samples to one, with bright ones held back so that edges against windows stay smooth.
@fragment fn settle(v: Out) -> @location(0) vec4f { let c = vec2i(v.at.xy); var s = vec3f(0.0); var k = 0.0; var still = 1.0; for (var i = 0; i < 4; i++) { let r = textureLoad(shot, c, i); still = min(still, r.a); let q = max(r.rgb, vec3f(0.0)); let w = 1.0 / (1.0 + max(q.r, max(q.g, q.b))); s += q * w; k += w; } return vec4f(s / k, still); }
/// Each picture builds on the ones before it, wherever they saw the same place: grain and shimmer average away. Anything the old picture has that the new one's neighbours don't is let go, so nobody leaves a trail.
struct Then { inv: mat4x4f, was: mat4x4f, keep: vec4f } @group(0) @binding(6) var<uniform> then: Then; @group(0) @binding(7) var deep: texture_depth_multisampled_2d; @group(0) @binding(8) var old: texture_2d<f32>;
fn tints(c: vec3f) -> vec3f { return vec3f(dot(c, vec3f(0.25, 0.5, 0.25)), dot(c, vec3f(0.5, 0.0, -0.5)), dot(c, vec3f(-0.25, 0.5, -0.25))); }
fn plainly(c: vec3f) -> vec3f { return vec3f(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
fn hush(c: vec3f) -> vec3f { return c / (1.0 + max(c.r, max(c.g, c.b))); }
fn loud(c: vec3f) -> vec3f { return c / max(0.02, 1.0 - max(c.r, max(c.g, c.b))); }
/// Nine soft readings' worth of the old picture in five, sharp enough to stand being moved again and again.
fn sharp(uv: vec2f, size: vec2f) -> vec3f { let p = uv * size; let c = floor(p - 0.5) + 0.5; let f = p - c; let w0 = f * (-0.5 + f * (1.0 - 0.5 * f)); let w1 = 1.0 + f * f * (-2.5 + 1.5 * f); let w2 = f * (0.5 + f * (2.0 - 1.5 * f)); let w3 = f * f * (-0.5 + 0.5 * f); let w12 = w1 + w2; let t0 = (c - 1.0) / size; let t3 = (c + 2.0) / size; let t12 = (c + w2 / w12) / size;
  var s = vec4f(hush(textureSampleLevel(old, soft, vec2f(t12.x, t12.y), 0.0).rgb), 1.0) * w12.x * w12.y; s += vec4f(hush(textureSampleLevel(old, soft, vec2f(t12.x, t0.y), 0.0).rgb), 1.0) * w12.x * w0.y; s += vec4f(hush(textureSampleLevel(old, soft, vec2f(t0.x, t12.y), 0.0).rgb), 1.0) * w0.x * w12.y; s += vec4f(hush(textureSampleLevel(old, soft, vec2f(t3.x, t12.y), 0.0).rgb), 1.0) * w3.x * w12.y; s += vec4f(hush(textureSampleLevel(old, soft, vec2f(t12.x, t3.y), 0.0).rgb), 1.0) * w12.x * w3.y; return max(vec3f(0.0), s.rgb / s.a); }
/// The scene is drawn with fewer points than the page has, a little to one side each time (keep.yz says where), so a few pictures together hold all the detail.
/// Where in its square each of the four samples is taken.
const spots = array<vec2f, 4>(vec2f(0.375, 0.125), vec2f(0.875, 0.375), vec2f(0.125, 0.625), vec2f(0.625, 0.875));
@group(0) @binding(9) var shots: texture_multisampled_2d<f32>;
@fragment fn steady(v: Out) -> @location(0) vec4f { let low = vec2i(textureDimensions(one)); let size = vec2f(textureDimensions(old)); let ratio = vec2f(low) / size; let want = v.uv * vec2f(low); let c = vec2i(floor(want + then.keep.yz)); let wide = mix(0.42, 1.0, smoothstep(0.42, 0.75, ratio.x)); var got = vec3f(0.0); var sum = 0.0; var best = 0.0; var still = 1.0;
  var near = 0.0; var m1 = vec3f(0.0); var m2 = vec3f(0.0); for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let q = clamp(c + vec2i(x, y), vec2i(0), low - 1); let r = textureLoad(one, q, 0); let t = tints(hush(max(r.rgb, vec3f(0.0)))); let e = (vec2f(c + vec2i(x, y)) + 0.5 - then.keep.yz - want) / ratio; let w = exp(-2.2 * dot(e, e) * wide) + 1e-5; best = max(best, w); m1 += t; m2 += t * t; near = max(near, textureLoad(deep, q, 0)); still = min(still, r.a);
    // along edges every point holds four samples, each a little to one side: put each one back where it belongs, and outlines come out as fine as the page itself
    let split = r.a < 0.75 || x * x + y * y < 2; if (!split) { got += t * w; sum += w; continue; }
    for (var i = 0; i < 4; i++) { let u = tints(hush(max(vec3f(0.0), textureLoad(shots, q, i).rgb))); let apart = smoothstep(0.015, 0.07, length(u - t)); let d = e + (spots[i] - 0.5) * apart / ratio; let k = 0.25 * (exp(-2.2 * dot(d, d) * wide) + 1e-5); got += u * k; sum += k; } } }
  let now = got / sum; if (then.keep.x <= 0.0) { return vec4f(loud(clamp(plainly(now), vec3f(0.0), vec3f(0.98))), 1.0); }
  // whoever is nearest here decides where this came from, so that edges move as one
  let p = then.inv * vec4f(v.uv.x * 2.0 - 1.0, 1.0 - v.uv.y * 2.0, max(near, 1e-6), 1.0); let w = then.was * vec4f(p.xyz / p.w, 1.0); let uv = vec2f(w.x / w.w * 0.5 + 0.5, 0.5 - w.y / w.w * 0.5); if (w.w <= 0.0 || any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return vec4f(loud(clamp(plainly(now), vec3f(0.0), vec3f(0.98))), 1.0); }
  // people move by themselves, so the pictures before this one count for much less there
  let folk = 1.0 - smoothstep(0.5, 1.0, still); m1 /= 9.0; let spread = sqrt(max(vec3f(0.0), m2 / 9.0 - m1 * m1)) * mix(1.25, 0.9, folk) + 0.002; let was = tints(sharp(uv, size)); let off = (was - m1) / spread; let most = max(abs(off.x), max(abs(off.y), abs(off.z))); let held = m1 + (was - m1) / max(1.0, most); let moved = length((uv - v.uv) * size); let keep = mix(then.keep.x, min(then.keep.x, 0.66), folk); let k = 1.0 - (1.0 - keep * mix(1.0, 0.94, clamp(moved * 0.25, 0.0, 1.0))) * min(1.6, 0.25 + 1.35 * best);
  return vec4f(loud(clamp(plainly(mix(now, held, k)), vec3f(0.0), vec3f(0.98))), 1.0); }
@fragment fn smaller(v: Out) -> @location(0) vec4f { let t = 1.0 / vec2f(textureDimensions(one)); var s = vec3f(0.0); var k = 0.0; for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let c = textureSampleLevel(one, soft, v.uv + vec2f(f32(x), f32(y)) * t * 1.33, 0.0).rgb; let w = (2.0 - abs(f32(x))) * (2.0 - abs(f32(y))) / (1.0 + max(c.r, max(c.g, c.b)) * 0.25); s += c * w; k += w; } } return vec4f(s / k, 1.0); }
@fragment fn larger(v: Out) -> @location(0) vec4f { let t = 1.0 / vec2f(textureDimensions(one)); var s = vec3f(0.0); for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { s += textureSampleLevel(one, soft, v.uv + vec2f(f32(x), f32(y)) * t, 0.0).rgb * (2.0 - abs(f32(x))) * (2.0 - abs(f32(y))); } } return vec4f(s / 16.0, 1.0); }
@group(0) @binding(4) var spill: texture_2d<f32>;
fn curve(c0: vec3f) -> vec3f { var c = c0 * 1.3; var peak = max(c.x, max(c.y, c.z)); let low = min(c.x, min(c.y, c.z)); c -= select(0.04, low - 6.25 * low * low, low < 0.08); peak = max(c.x, max(c.y, c.z)); if (peak > 0.62) { let d = 1.0 - 0.62; let to = 1.0 - d * d / (peak + d - 0.62); c *= to / peak; let g = 1.0 - 1.0 / (0.15 * (peak - to) + 1.0); c = mix(c, vec3f(to), g); }
  c = pow(clamp(c, vec3f(0.0), vec3f(1.0)), vec3f(0.4545)); c = mix(c, c * c * (3.0 - 2.0 * c), 0.5); let l = dot(c, vec3f(0.2126, 0.7152, 0.0722)); c = mix(vec3f(l), c, 1.1) + mix(vec3f(-0.008, 0.002, 0.018), vec3f(0.012, 0.004, -0.008), smoothstep(0.08, 0.8, l)); return clamp(c, vec3f(0.0), vec3f(1.0)); }
/// How bright the picture is on the whole, the middle counting for most. Each new answer is blended gently into the last one.
@fragment fn pupil(v: Out) -> @location(0) vec4f { var s = 0.0; var k = 0.0; for (var y = 0; y < 10; y++) { for (var x = 0; x < 10; x++) { let u = (vec2f(f32(x), f32(y)) + 0.5) / 10.0; let c = textureSampleLevel(one, soft, u, 0.0).rgb; let w = 1.0 - 0.8 * smoothstep(0.1, 0.6, length(u - 0.5)); s += log2(0.004 + min(4.0, max(0.0, dot(c, vec3f(0.2126, 0.7152, 0.0722))))) * w; k += w; } } return vec4f(s / k, 0.0, 0.0, 1.0); }
@group(0) @binding(5) var used: texture_2d<f32>;
@fragment fn develop(v: Out) -> @location(0) vec4f { let here = vec2i(v.at.xy); var c = textureLoad(one, here, 0).rgb;
  // a touch of crispness, hardly past what the neighbours show
  if (how.crisp > 0.0) { let last = vec2i(textureDimensions(one)) - 1; let m = hush(c); let a = hush(textureLoad(one, clamp(here + vec2i(1, 0), vec2i(0), last), 0).rgb); let b = hush(textureLoad(one, clamp(here - vec2i(1, 0), vec2i(0), last), 0).rgb); let d = hush(textureLoad(one, clamp(here + vec2i(0, 1), vec2i(0), last), 0).rgb); let e = hush(textureLoad(one, clamp(here - vec2i(0, 1), vec2i(0), last), 0).rgb); let lo = min(m, min(min(a, b), min(d, e))); let hi = max(m, max(max(a, b), max(d, e))); let past = (hi - lo) * 0.12; c = loud(clamp(m + (m - (a + b + d + e) * 0.25) * how.crisp, max(vec3f(0.0), lo - past), min(vec3f(0.98), hi + past))); }
  c = mix(c, textureSampleLevel(spill, soft, v.uv, 0.0).rgb, how.bloom); let dim = how.x - textureLoad(used, vec2i(0), 0).r; c *= exp2(clamp(dim * 0.5, -0.25, 0.8)); c = curve(max(c, vec3f(0.0)));
  let r = length((v.uv - 0.5) / 0.72); let dark = select(select(0.16 + 0.24 * (r - 0.82) / 0.18, 0.16 * (r - 0.55) / 0.27, r < 0.82), 0.0, r < 0.55); c *= 1.0 - clamp(dark, 0.0, 0.4);
  // a grain far too fine to see, so that skies have no steps in them
  let n = fract(52.9829189 * fract(dot(v.at.xy + how.time, vec2f(0.06711056, 0.00583715)))) - 0.5; return vec4f(c + n / 255.0, 1.0); }
`;

/** Bubbles and signs that float above everything, and puffs of dust. */
export const over = common + /* wgsl */`
@group(1) @binding(0) var tex: texture_2d<f32>; @group(1) @binding(5) var tile: sampler;
struct Vout { @builtin(position) @invariant at: vec4f, @location(0) uv: vec2f, @location(1) c: vec4f }
@vertex fn thin(v: Vin, @builtin(instance_index) i: u32) -> Vout { let q = insts[i]; let m = mats[q.mat]; let s = stand(q, v.p, oct(v.n)); return Vout(g.clip * vec4f(s.p, 1.0), v.uv, m.color * v.c * vec4f(1.0, 1.0, 1.0, q.shade)); }
@vertex fn wide(v: Vin, w: Vwide, @builtin(instance_index) i: u32) -> Vout { let q = insts[i]; let m = mats[q.mat]; let s = bent(q, v.p, oct(v.n), w); return Vout(g.clip * vec4f(s.p, 1.0), v.uv, m.color * v.c * vec4f(1.0, 1.0, 1.0, q.shade)); }
fn paper(c: vec3f) -> vec3f { return select(1.055 * pow(max(c, vec3f(0.0)), vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308)); }
@fragment fn main(v: Vout) -> @location(0) vec4f { let c = textureSample(tex, tile, v.uv) * v.c; return vec4f(paper(c.rgb) * c.a, c.a); }
struct Dot { p: vec4f, c: vec4f, k: vec4f }
@group(1) @binding(6) var<storage, read> dots: array<Dot>;
struct Pout { @builtin(position) at: vec4f, @location(0) uv: vec2f, @location(1) c: vec4f, @location(2) @interpolate(flat) add: f32 }
@vertex fn puff(@builtin(vertex_index) i: u32, @builtin(instance_index) n: u32) -> Pout { let d = dots[n]; var corner = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, -1.0), vec2f(1.0, 1.0), vec2f(-1.0, 1.0)); let q = corner[i]; let cs = cos(d.k.x); let sn = sin(d.k.x); let e = vec2f(cs * q.x - sn * q.y, sn * q.x + cs * q.y) * d.p.w * 0.5; let right = vec3f(g.view[0].x, g.view[1].x, g.view[2].x); let up = vec3f(g.view[0].y, g.view[1].y, g.view[2].y); return Pout(g.clip * vec4f(d.p.xyz + right * e.x + up * e.y, 1.0), q * 0.5 + 0.5, d.c, d.k.z); }
@group(1) @binding(7) var deep: texture_depth_multisampled_2d;
/// Dust thins out where it meets the floor or somebody's leg, instead of being cut off there.
@fragment fn puffs(v: Pout) -> @location(0) vec4f { let z = textureLoad(deep, vec2i(v.at.xy), 0); let behind = g.range.z * g.range.w / (z * (g.range.w - g.range.z) + g.range.z) - 1.0 / v.at.w; var c = textureSample(tex, tile, v.uv) * v.c; c.a *= smoothstep(0.0, 0.45, behind); return vec4f(c.rgb * c.a, c.a * (1.0 - v.add)); }
`;
