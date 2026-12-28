// 光の形の式。点の列・ライン・面・絵つきの面を、どれも繰り返しなしで計算する。
// 考え方: つやの反射は「反射の向きのまわりのぼけ」。ぼけを光の面に写し、面の内側に入る割合を求める。
//         GGX の傾きの分布は、1 方向に足し込むと x/sqrt(x*x+w*w) という軽い式で積分できる。

struct Light { c: vec3f, half: f32,   // 中心, 半分の長さ (面では半分の幅)
               dir: u32,              // 点の列・ライン = 伸びる向き, 面 = 表の向き
               size: f32,             // 半径 (面では半分の高さ)
               kind: u32,             // 下 2 bit: 0 点の列, 1 ライン, 2 面, 3 絵つきの面。上: 点の数 / 絵の番号
               color: u32 }           // 明るさ (rgb9e5)
struct Surf { P: vec3f, N: vec3f, V: vec3f, rough: f32, F0: vec3f }
struct Lit { diff: vec3f, spec: vec3f }

const PI = 3.14159265;
fn oct(p: u32) -> vec3f {
  let e = unpack2x16snorm(p); var v = vec3f(e, 1.0 - abs(e.x) - abs(e.y));
  let t = max(-v.z, 0.0); v = vec3f(v.xy - select(vec2f(-t), vec2f(t), v.xy >= vec2f(0.0)), v.z);
  return normalize(v);
}
fn rgbe(p: u32) -> vec3f { return vec3f(f32(p & 511u), f32((p >> 9u) & 511u), f32((p >> 18u) & 511u)) * exp2(f32(p >> 27u) - 24.0); }
// 面の横の向き。上の辺はいつも水平とみなし、数を増やさない
fn rightOf(n: vec3f) -> vec3f { return normalize(select(cross(vec3f(0.0, 1.0, 0.0), n), vec3f(1.0, 0.0, 0.0), abs(n.y) > 0.99)); }

// 間隔 1 で並ぶ点が、ならした線の何倍に見えるか。b = 離れ (ぼけの幅), x = 点からのずれ。点の数に関係なく 1 回
// k = 1 は 1/r^4 の列 (つや) で厳密、0.5708 は 1/r^3 の列 (広がる光) の近似
fn beads(b: f32, x: f32, k: f32) -> f32 {
  let u = clamp(2.0 * PI * b, 0.02, 12.0); let c = cos(2.0 * PI * x);
  let e = exp(u); let ch = 0.5 * (e + 1.0 / e); let sh = 0.5 * (e - 1.0 / e); let i = 1.0 / (ch - c);
  return max(i * (sh - k * u * (1.0 - ch * c) * i), 0.0);
}
// つやのぼけ。GGX の傾きの分布は、反射の向きを軸に縦 2a・横 2a cos で割った座標では、ただの「余弦の分布」になる。
// 光の形をこの座標へ移せば、面・線・点の積分がどれも表 (LUT) なしの式で書ける
struct Lobe { x: vec3f, y: vec3f, z: vec3f, sx: f32, sy: f32, gain: f32 }
fn lobeOf(s: Surf) -> Lobe {
  var l: Lobe; let nv = max(dot(s.N, s.V), 0.02); l.z = reflect(-s.V, s.N); let a = 2.0 * s.rough * s.rough;
  let e = s.N - l.z * dot(s.N, l.z); let e2 = dot(e, e); l.x = select(e * inverseSqrt(e2), rightOf(l.z), e2 < 1e-6); l.y = cross(l.z, l.x);
  l.sx = 1.0 / a; l.sy = 1.0 / (a * nv);
  l.gain = 2.0 / (1.0 + nv * inverseSqrt(nv * nv + a * a * (1.0 - nv * nv)));   // 面の下へもぐった分は明るさに数えない
  return l;
}
fn toLobe(l: Lobe, v: vec3f) -> vec3f { return vec3f(dot(v, l.x) * l.sx, dot(v, l.y) * l.sy, dot(v, l.z)); }
fn smithV(nl: f32, nv: f32, a2: f32) -> f32 { return 2.0 * nl * nv / (nv * sqrt(a2 + (1.0 - a2) * nl * nl) + nl * sqrt(a2 + (1.0 - a2) * nv * nv)); }
// 余弦の分布で置きかえた誤差の補正。光の中の代表の向き 1 つで、本来の GGX の式との比を取る (反射の向きでは 1)
fn fix(s: Surf, l: Lobe, v: vec3f) -> vec3f {
  let L = normalize(v); let nl = dot(s.N, L); if (nl <= 1e-3) { return vec3f(0.0); }
  let H = normalize(L + s.V); let nh = dot(s.N, H); let nv = max(dot(s.N, s.V), 0.02); let a = s.rough * s.rough; let a2 = a * a;
  let q = toLobe(l, L); let qq = dot(q, q); let m = nh * nh * (a2 - 1.0) + 1.0;
  let D = a2 * a2 * qq * qq / (m * m * max(q.z, 0.05)) * smithV(nl, nv, a2) / smithV(nv, nv, a2);
  let f0 = pow(1.0 - nv, 5.0); let f1 = pow(1.0 - saturate(dot(s.V, H)), 5.0);
  return clamp(D * (s.F0 + (1.0 - s.F0) * f1) / (s.F0 + (1.0 - s.F0) * f0), vec3f(0.0), vec3f(4.0));
}
fn edge(a: vec3f, b: vec3f) -> vec3f {
  let x = dot(a, b); let y = abs(x);
  let v = (0.8543985 + (0.4965155 + 0.0145206 * y) * y) / (3.4175940 + (4.1616724 + y) * y);
  return cross(a, b) * select(0.5 * inverseSqrt(max(1.0 - x * x, 1e-7)) - v, v, x > 0.0);
}
fn envBRDF(F0: vec3f, rough: f32, nv: f32) -> vec3f {
  let r = rough * vec4f(-1.0, -0.0275, -0.572, 0.022) + vec4f(1.0, 0.0425, 1.04, -0.04);
  let a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; return F0 * (-1.04 * a + r.z) + 1.04 * a + r.w;
}
// 光の列とライン。P から見た中心 c, 向き ax, 半分の長さ h, 半径 r。gap = 点の間隔 (ラインは 0)
fn glossLine(l: Lobe, c: vec3f, ax: vec3f, h: f32, r: f32, gap: f32) -> f32 {
  let q = toLobe(l, c); let g = toLobe(l, ax); let A = dot(g, g); let x0 = -dot(q, g) / A; let p = q + g * x0;   // p = 軸にいちばん近い所
  var t = vec2f(-h, h) - x0; if (abs(g.z) > 1e-5) { let z = -p.z / g.z; t = select(min(t, vec2f(z)), max(t, vec2f(z)), g.z > 0.0); } else if (p.z <= 0.0) { return 0.0; }
  let xm = clamp(x0, -h, h); let L = c + ax * xm; let det = l.sx * l.sy;
  let across = length(cross(c, ax)); let k = select(2.0 * r * across / PI, r * r * length(L) / gap, gap > 0.0) * det / (A * A);   // 長さ 1 あたりの光
  let b2 = dot(p, p) / A + 1e-7; let b = sqrt(b2); let w = b2 + t * t;
  let I = p.z * (t.y / w.y - t.x / w.x + (atan(t.y / b) - atan(t.x / b)) / b) / (2.0 * b2) - g.z * 0.5 * (1.0 / w.y - 1.0 / w.x);
  var o = k * max(I, 0.0); if (gap > 0.0) { let e = clamp(x0, 0.5 * gap - h, h - 0.5 * gap); o *= beads(sqrt(b2 + (x0 - e) * (x0 - e)) / gap, (e + h) / gap - 0.5, 1.0); }
  return select(o * inverseSqrt(1.0 + o * o), o / (1.0 + o), gap > 0.0);   // 光の太さより細かいぼけでは、光そのものの明るさで頭打ち
}
fn glossRect(l: Lobe, c: vec3f, x: vec3f, y: vec3f) -> f32 {
  let a = normalize(toLobe(l, c - x - y)); let b = normalize(toLobe(l, c + x - y)); let d = normalize(toLobe(l, c + x + y)); let e = normalize(toLobe(l, c - x + y));
  let F = edge(a, b) + edge(b, d) + edge(d, e) + edge(e, a); let m = length(F); return max((m * m + abs(F.z) * sign(dot(F, a + b + d + e)) * sign(F.z)) / (m + 1.0), 0.0);
}

// 縦に伸ばしたぼけを先に作ってあるミップから引く。w = ぼけの幅 (絵に対する割合)。横の幅で段を、縦横の比で層を選ぶ
fn tallMip(uv: vec2f, id: u32, w: vec2f) -> vec3f {
  let t = max(w * f32(textureDimensions(tex).x), vec2f(1.0)); let k = clamp(log2(t.y / t.x), 0.0, 4.0); let lod = select(log2(t.x), log2(t.y) - 4.0, k >= 4.0); let i = u32(k); let c = clamp(uv, vec2f(0.0), vec2f(1.0));
  return mix(textureSampleLevel(tex, smp, c, id + 6u * i, lod).rgb, textureSampleLevel(tex, smp, c, id + 6u * min(i + 1u, 4u), lod).rgb, fract(k));
}

fn evalLight(L: Light, s: Surf, l: Lobe) -> Lit {
  var o: Lit; let kind = L.kind & 3u; let id = L.kind >> 2u; let col = rgbe(L.color); let ax = oct(L.dir); let to = L.c - s.P;
  if (kind < 2u) {   // ---- 点の列・ライン
    let gap = select(0.0, 2.0 * L.half / f32(max(id, 1u)), kind == 0u);
    let tc = dot(to, ax); let D = to - ax * tc; let d2 = max(dot(D, D), L.size * L.size); let t = vec2f(tc - L.half, tc + L.half); let i = inverseSqrt(d2 + t * t);
    let e = max(dot(s.N, D) * (t.y * i.y - t.x * i.x) / d2 - dot(s.N, ax) * (i.y - i.x), 0.0);   // 広がる光は、一様な線からの光で代用
    if (kind == 0u) { let over = max(abs(tc) - L.half, 0.0); o.diff = col * e * L.size * L.size / gap * beads(sqrt(d2 + over * over) / gap, (L.half - tc) / gap - 0.5, 0.5708); }
    else { o.diff = col * e * L.size * 0.55; }
    o.spec = col * glossLine(l, to, ax, L.half, L.size, gap);
  } else {           // ---- 面・絵つきの面
    let n = ax; let ex = rightOf(n); let ey = cross(n, ex); let hs = vec2f(L.half, L.size); let h = -dot(to, n); if (h <= 0.0) { return o; }
    let p = -vec2f(dot(to, ex), dot(to, ey)); let q = clamp(p, -hs, hs) * 0.6; let r = to + ex * q.x + ey * q.y; let r2 = dot(r, r); let A = 4.0 * hs.x * hs.y / PI;
    var dc = col; var sc = col;
    let dn = min(dot(l.z, n), -0.03); let k = -h / dn; let X = p + k * vec2f(dot(l.z, ex), dot(l.z, ey));   // 反射の向きが光の面に当たる所
    if (kind == 3u) {   // 絵を引くのは、広がる光で 1 回、つやで 1 回
      let res = f32(textureDimensions(tex).x);
      let m = vec2f(0.5, -0.5) / hs; dc *= textureSampleLevel(tex, smp, q * m + 0.5, id, clamp(log2(h * 0.5 * res / max(hs.x, hs.y)), log2(res) - 4.0, 9.0)).rgb;
      let uv = X * m + 0.5;
      if (U.tex.x == 1.0) {          // 単なるぼけ: 距離と粗さだけで段を選び、1 回引く
        sc *= textureSampleLevel(tex, smp, clamp(uv, vec2f(0.0), vec2f(1.0)), id, log2(max(k * inverseSqrt(l.sx * l.sy) * inverseSqrt(hs.x * hs.y) * 0.5 * res * U.tex.y, 1.0))).rgb;
      } else if (U.tex.x == 3.0) {   // 縦に 4 倍伸ばした絵を、単なるぼけで 1 回引く
        sc *= textureSampleLevel(tex, smp, clamp(uv, vec2f(0.0), vec2f(1.0)), id + 12u, log2(max(k / (l.sy * hs.x) * 0.5 * res * U.tex.y, 1.0))).rgb;
      } else {
        let d1 = l.x * (k / l.sx); let d2 = l.y * (k / l.sy); let g1 = d1 - l.z * (dot(d1, n) / dn); let g2 = d2 - l.z * (dot(d2, n) / dn);
        let u1 = vec2f(dot(g1, ex), dot(g1, ey)) * m * U.tex.y; let u2 = vec2f(dot(g2, ex), dot(g2, ey)) * m * U.tex.y;
        if (U.tex.x == 2.0) { sc *= tallMip(uv, id, sqrt(vec2f(u1.x * u1.x + u2.x * u2.x, u1.y * u1.y + u2.y * u2.y))); }
        else { sc *= textureSampleGrad(tex, smp, clamp(uv, vec2f(0.0), vec2f(1.0)), id, u1, u2).rgb; }
      }
    }
    o.diff = dc * max(dot(s.N, r), 0.0) * h * A / (r2 * (r2 + A));   // 広がる光は 1 点で近似 (同じ広さの円を正面から見た式)
    o.spec = sc * glossRect(l, to, ex * hs.x, ey * hs.y); let c = clamp(X, -hs, hs); o.spec *= fix(s, l, to + ex * c.x + ey * c.y);
  }
  return o;
}
