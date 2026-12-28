// Just enough of Apple's shader language, in C++, to run the app's shaders on any computer.
#pragma once
#include <cmath>
#include <cstdint>
#include <vector>
#include <algorithm>
#include <cstring>
struct float2; struct float3; struct float4;
template <int N, class V, int... I> struct Sw { float d[N]; operator V() const { return V(d[I]...); } Sw& operator=(const V& v) { const float* p = &v.x; int k = 0; ((d[I] = p[k++]), ...); return *this; } Sw& operator=(const Sw& o) { return *this = V(o); }
  Sw& operator*=(const V& v) { return *this = V(*this) * v; } Sw& operator*=(float v) { return *this = V(*this) * v; } Sw& operator+=(const V& v) { return *this = V(*this) + v; } };
struct float2 { union { struct { float x, y; }; Sw<2, float2, 0, 1> xy; }; float2() : x(0), y(0) {} explicit float2(float a) : x(a), y(a) {} float2(float a, float b) : x(a), y(b) {} float2(const float2& o) : x(o.x), y(o.y) {} float2& operator=(const float2& o) { x = o.x; y = o.y; return *this; } };
struct float3 { union { struct { float x, y, z; }; struct { float r, g, b; }; Sw<3, float2, 0, 1> xy; Sw<3, float2, 0, 2> xz; Sw<3, float2, 1, 2> yz; Sw<3, float3, 0, 1, 2> xyz; Sw<3, float3, 0, 1, 2> rgb; };
  float3() : x(0), y(0), z(0) {} explicit float3(float a) : x(a), y(a), z(a) {} float3(float a, float b, float c) : x(a), y(b), z(c) {} float3(float2 a, float c) : x(a.x), y(a.y), z(c) {} float3(float a, float2 b) : x(a), y(b.x), z(b.y) {} float3(const float3& o) : x(o.x), y(o.y), z(o.z) {} float3& operator=(const float3& o) { x = o.x; y = o.y; z = o.z; return *this; } };
struct float4 { union { struct { float x, y, z, w; }; struct { float r, g, b, a; }; Sw<4, float2, 0, 1> xy; Sw<4, float2, 2, 3> zw; Sw<4, float3, 0, 1, 2> xyz; Sw<4, float3, 0, 1, 2> rgb; };
  float4() : x(0), y(0), z(0), w(0) {} explicit float4(float k) : x(k), y(k), z(k), w(k) {} float4(float p, float q, float s, float t) : x(p), y(q), z(s), w(t) {} float4(float3 p, float t) : x(p.x), y(p.y), z(p.z), w(t) {} float4(const float4& o) : x(o.x), y(o.y), z(o.z), w(o.w) {} float4& operator=(const float4& o) { x = o.x; y = o.y; z = o.z; w = o.w; return *this; } };
#define E2(op) inline float2 operator op(float2 a, float2 b) { return {a.x op b.x, a.y op b.y}; } inline float2 operator op(float2 a, float b) { return {a.x op b, a.y op b}; } inline float2 operator op(float a, float2 b) { return {a op b.x, a op b.y}; }
#define E3(op) inline float3 operator op(float3 a, float3 b) { return {a.x op b.x, a.y op b.y, a.z op b.z}; } inline float3 operator op(float3 a, float b) { return {a.x op b, a.y op b, a.z op b}; } inline float3 operator op(float a, float3 b) { return {a op b.x, a op b.y, a op b.z}; }
#define E4(op) inline float4 operator op(float4 a, float4 b) { return {a.x op b.x, a.y op b.y, a.z op b.z, a.w op b.w}; } inline float4 operator op(float4 a, float b) { return {a.x op b, a.y op b, a.z op b, a.w op b}; } inline float4 operator op(float a, float4 b) { return {a op b.x, a op b.y, a op b.z, a op b.w}; }
E2(+) E2(-) E2(*) E2(/) E3(+) E3(-) E3(*) E3(/) E4(+) E4(-) E4(*) E4(/)
#define A(T) inline T operator-(T a) { return a * -1.f; } inline T& operator+=(T& a, T b) { return a = a + b; } inline T& operator-=(T& a, T b) { return a = a - b; } inline T& operator*=(T& a, T b) { return a = a * b; } inline T& operator*=(T& a, float b) { return a = a * b; } inline T& operator+=(T& a, float b) { return a = a + b; } inline T& operator-=(T& a, float b) { return a = a - b; }
A(float2) A(float3) A(float4)
#undef A
#define F1(n, e) inline float n(float x) { return e; } inline float2 n(float2 v) { return {n(v.x), n(v.y)}; } inline float3 n(float3 v) { return {n(v.x), n(v.y), n(v.z)}; } inline float4 n(float4 v) { return {n(v.x), n(v.y), n(v.z), n(v.w)}; }
F1(floor, std::floor(x)) F1(fract, x - std::floor(x)) F1(abs, std::fabs(x)) F1(exp, std::exp(x)) F1(exp2, std::exp2(x)) F1(sqrt, std::sqrt(x)) F1(sin, std::sin(x)) F1(acos, std::acos(x)) F1(sign, (x > 0) - (x < 0))
#define F2(n, e) inline float n(float a, float b) { return e; } inline float2 n(float2 a, float2 b) { return {n(a.x, b.x), n(a.y, b.y)}; } inline float3 n(float3 a, float3 b) { return {n(a.x, b.x), n(a.y, b.y), n(a.z, b.z)}; } inline float4 n(float4 a, float4 b) { return {n(a.x, b.x), n(a.y, b.y), n(a.z, b.z), n(a.w, b.w)}; }
F2(max, a > b ? a : b) F2(min, a < b ? a : b) F2(pow, std::pow(a, b)) F2(step, b < a ? 0.f : 1.f)
inline float3 max(float3 a, float b) { return max(a, float3(b)); }
inline float atan2(float a, float b) { return std::atan2(a, b); }
template <class T> T clamp(T v, T a, T b) { return min(max(v, a), b); }
inline float clamp(float v, double a, double b) { return min(max(v, float(a)), float(b)); } inline float3 clamp(float3 v, double a, double b) { return min(max(v, float3(a)), float3(b)); }
inline float mix(float a, float b, float t) { return a + (b - a) * t; } inline float2 mix(float2 a, float2 b, float t) { return a + (b - a) * t; } inline float3 mix(float3 a, float3 b, float t) { return a + (b - a) * t; } inline float4 mix(float4 a, float4 b, float t) { return a + (b - a) * t; }
inline float smoothstep(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3 - 2 * t); }
inline float dot(float2 a, float2 b) { return a.x * b.x + a.y * b.y; } inline float dot(float3 a, float3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; } inline float dot(float4 a, float4 b) { return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w; }
inline float length(float2 a) { return std::sqrt(dot(a, a)); } inline float length(float3 a) { return std::sqrt(dot(a, a)); } inline float2 normalize(float2 a) { return a / length(a); } inline float3 normalize(float3 a) { return a / length(a); }
inline float3 cross(float3 a, float3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; } inline float3 reflect(float3 i, float3 n) { return i - n * (2 * dot(n, i)); }
struct float4x4 { float4 c[4]; }; inline float4 operator*(const float4x4& m, float4 v) { return m.c[0] * v.x + m.c[1] * v.y + m.c[2] * v.z + m.c[3] * v.w; }
typedef uint32_t uint; struct uint2 { uint x, y; uint2(uint a, uint b) : x(a), y(b) {} };
// ---- slopes across the screen: the same code is run at the pixel to the right and the one below first, and what it asked about is remembered
struct Slopes { float4 seen[2][64]; int n = 0, pass = 2; float4 ask(float4 v, int k) { if (pass < 2) { if (k == 0 && n < 64) seen[pass][n++] = v; return float4(1e-4f); } float4 r = n < 64 ? seen[k][n] - v : float4(0.f); return r; } };
extern thread_local Slopes slopes;
inline float4 w4(float v) { return float4(v, 0, 0, 0); } inline float4 w4(float2 v) { return float4(v.x, v.y, 0, 0); } inline float4 w4(float3 v) { return float4(v, 0); }
inline void o4(float4 v, float& o) { o = v.x; } inline void o4(float4 v, float2& o) { o = float2(v.x, v.y); } inline void o4(float4 v, float3& o) { o = v.xyz; }
template <class T> struct Bare { typedef T t; }; template <int N, class V, int... I> struct Bare<Sw<N, V, I...>> { typedef V t; };
template <class T0> auto dfdx(T0 v0) { typedef typename Bare<T0>::t T; T v = v0, o; o4(slopes.ask(w4(v), 0), o); slopes.n += slopes.pass == 2; return o; }
template <class T0> auto dfdy(T0 v0) { typedef typename Bare<T0>::t T; T v = v0, o; if (slopes.pass < 2) { o4(slopes.ask(w4(v), 0), o); return o; } o4(slopes.ask(w4(v), 1), o); slopes.n++; return o; }
template <class T0> auto fwidth(T0 v0) { typedef typename Bare<T0>::t T; T v = v0, a, b; if (slopes.pass < 2) { o4(slopes.ask(w4(v), 0), a); return a; } o4(slopes.ask(w4(v), 0), a); o4(slopes.ask(w4(v), 1), b); slopes.n++; return T(abs(a) + abs(b)); }
// ---- pictures
struct filter { enum { linear }; }; struct mip_filter { enum { linear }; }; struct address { enum { clamp_to_edge }; }; struct s_address { enum { repeat }; }; struct t_address { enum { clamp_to_edge }; };
struct sampler { bool wrap; constexpr sampler(int, int) : wrap(false) {} constexpr sampler(int, int, int, int) : wrap(true) {} }; struct level { float v; level(float a) : v(a) {} };
struct Image { int w = 0, h = 0; std::vector<float4> p; float4 at(int x, int y) const { return p[size_t(y) * w + x]; } float4 soft(float u, float v, bool wu, bool wv) const { u = u * w - 0.5f; v = v * h - 0.5f; int x = std::floor(u), y = std::floor(v); float a = u - x, b = v - y; auto fx = [&](int i) { return wu ? ((i % w) + w) % w : std::min(w - 1, std::max(0, i)); }; auto fy = [&](int i) { return wv ? ((i % h) + h) % h : std::min(h - 1, std::max(0, i)); }; return mix(mix(at(fx(x), fy(y)), at(fx(x + 1), fy(y)), a), mix(at(fx(x), fy(y + 1)), at(fx(x + 1), fy(y + 1)), a), b); } };
template <class T> struct texture2d { const std::vector<Image>* m; float4 sample(sampler s, float2 uv, level l) const { float v = clamp(l.v, 0.f, float(m->size() - 1)); int a = v, b = std::min<int>(a + 1, m->size() - 1); float4 c = (*m)[a].soft(uv.x, uv.y, s.wrap, false); return a == b || v == a ? c : mix(c, (*m)[b].soft(uv.x, uv.y, s.wrap, false), v - a); } float4 read(uint2 q) const { return (*m)[0].at(q.x, q.y); } };
#define constant static const
struct SCNShaderSurface { float3 view, position, normal, geometryNormal, tangent, bitangent; float4 ambient, diffuse, specular, emission, selfIllumination, multiply, transparent, reflective; float2 diffuseTexcoord, emissionTexcoord, multiplyTexcoord; float metalness = 0, roughness = 1, ambientOcclusion = 1; };
struct Frame { float4x4 viewTransform, inverseViewTransform; float time = 3; }; struct Output { float4 color; };
