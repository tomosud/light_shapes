// 提案の本体。1 つのピクセルシェーダーの中で、キューブマップの奥行きを追い、色または灯の番号を読む
override MODE: i32 = 4;     // 0 反射なし, 1 無限遠, 2 箱の補正, 3 色を追跡 (1 段目), 4 番号を追跡 (2・3 段目)
override LAYERS: u32 = 4u;  // 番号の絵の枚数 (1 = 依頼の形そのまま)
override GATHER: bool = false; // 1 枚のまま、隣り合う 4 画素から番号を集める (比較用)
override TAPS: u32 = 4u;    // 光の伸びに沿って調べる本数
override MULTI: bool = true;// 1 本ごとに奥行きを追う (false = 真ん中の 1 本の距離を使い回す)
override CONE: i32 = 1;     // 1 緩い円錐, 2 安全な円錐, 0 等間隔
override RAW: bool = false;  // 比較用: 看板の絵の座標を、交点から計算し直さず、追跡で当たった位置から出す
override LOST: bool = true; // 光線が物の裏へ入ったまま出てこないとき、撮影点から見えない灯は「隠れていない」とみなす
override VIS: i32 = 1;      // 灯が見えるかの決め方: 0 マスク B, 1 追跡した距離, 2 両方の大きい方, 3 両方を掛ける
override VIEW: i32 = 0;     // 1 番号, 2 奥行き, 3 歩数, 4 マスク, 5 読み取り回数
override BIN: i32 = 5;      // 当たった後の二分探索
override STEPS: u32 = 0u;    // 歩数の上限 (0 = 画面の設定に従う)
override THIN: bool = true; // 薄い物の裏を通す
@group(1) @binding(0) var coneTex: texture_2d_array<f32>;    // r = zn/z, g = 緩い円錐, b = 安全な円錐 (比較用)
@group(1) @binding(1) var colorTex: texture_2d_array<f32>;   // 1 段目の色 (粗さ用のミップつき)
@group(1) @binding(2) var idTex: texture_2d_array<f32>;      // RG 番号, B マスク。層 = 面 + 6 * 枚
@group(1) @binding(3) var dimTex: texture_2d_array<f32>;     // 灯を除いた暗い面の色 (低い解像度)
struct Hit { f: u32, u: vec2f, t: f32, D: f32 }   // 面, 面の座標, 光線の距離, 撮影点からの距離 (空は t = 1e6)
var<private> lostNow: bool; var<private> lost: array<bool, 4>;
var<private> steps: u32; var<private> reads: u32;
override NEAR: f32 = 0.0;    // 床以外: 面のすぐ前 (m) の番号も 1 か所余分に読む。0 = 読まない
override WET: bool = false;  // 床以外の面
var<private> geoN: vec3f = vec3f(0.0, 1.0, 0.0); var<private> ownTol: f32 = 0.0; var<private> ownPart: i32 = -1;   // 面の向き, 自分の面とみなす厚み, 人物の部品

fn cone(u: vec2f, f: u32) -> vec2f { steps++; let n = f32(textureDimensions(coneTex).x); let c = textureLoad(coneTex, vec2i(clamp(faceUv(u) * n, vec2f(0.0), vec2f(n - 1.0))), f, 0); return vec2f(c.r, select(c.g, c.b, CONE == 2)); }
fn lim(v: f32, dv: f32) -> f32 { return select(1e9, max(v, 0.0) / -dv, dv < -1e-9); }
fn prj(q: vec3f) -> vec3f { return vec3f(q.xy, U.cap.w) / max(q.z, 1e-6); }
// 1 面の中では (横, 縦, 1/奥行き) で考えると直線は直線のまま。普通の高さマップと同じ円錐の歩き方がそのまま使える
fn traceMap(P: vec3f, d: vec3f) -> Hit {
  lostNow = false; let o = P - U.cap.xyz; let zn = U.cap.w; var t = 0.0; var n = 0u; let maxN = select(u32(U.opt.x), STEPS, STEPS > 0u); let px = 2.0 * FACE_M / f32(textureDimensions(coneTex).x);
  var under = false; var near = Hit(0u, vec2f(0.0), -1.0, 1.0); var gapBest = 1e9; var last = Hit(faceOf(d), vec2f(0.0), 1e6, 1e6);
  for (var fi = 0; fi < 5; fi++) {
    var p = o + d * t; let m = max(abs(p.x), max(abs(p.y), abs(p.z)));
    if (m < zn) { let k = (sign(d) * zn - p) / select(d, vec3f(1e-9), abs(d) < vec3f(1e-9)); t += min(k.x, min(k.y, k.z)) + 1e-4; p = o + d * t; }   // いちばん近い物より手前は何も無い
    let f = faceOf(p + d * 1e-3); let q = toFace(o, f); let e = toFace(d, f);
    let tb = min(min(min(lim(q.z - q.x + t * (e.z - e.x), e.z - e.x), lim(q.z + q.x + t * (e.z + e.x), e.z + e.x)), min(lim(q.z - q.y + t * (e.z - e.y), e.z - e.y), lim(q.z + q.y + t * (e.z + e.y), e.z + e.y))), lim(q.z - zn + t * e.z, e.z)) + t;
    let far = tb > 1e8; let A = prj(q + e * t); let B = select(prj(q + e * min(tb, 1e8)), vec3f(e.xy / max(e.z, 1e-6), 0.0), far); let D = B - A; let H = max(length(D.xy), 1e-6); let TA = t * A.z; let TB = select(tb * B.z, zn / max(e.z, 1e-6), far);
    var s = 0.0; var s0 = 0.0; var hOut = 0.0;
    for (var i = 0; i < 128; i++) {
      if (n >= maxN) { break; } n++;
      let x = A + D * s; let c = cone(x.xy, f); let dh = x.z - c.x;
      if (dh <= 0.0 && c.x > 0.0) {
        var sh = s; var hx = c.x; var xx = x; var ho = hOut;
        if (!under) { var a = s0; for (var b = 0; b < BIN; b++) { let mid = 0.5 * (a + sh); let y = A + D * mid; let h = cone(y.xy, f).x; if (y.z <= h) { sh = mid; hx = h; xx = y; } else { a = mid; ho = h; } } }
        let gap = zn / max(xx.z, 1e-6) - zn / hx;   // 光線が表面よりどれだけ奥を通ったか (m)
        let T = (TA * (1.0 - sh) + TB * sh) / max(A.z * (1.0 - sh) + B.z * sh, 1e-7); let r = length(vec3f(xx.xy, 1.0)) * zn / hx; let H0 = Hit(f, xx.xy, T, r); if (WET && T * dot(d, geoN) < ownTol) { under = true; if (s >= 1.0) { break; } s0 = s; s = min(1.0, max(s, sh) + max(px * 1.5, 0.02) / H); continue; }   // 出発した面そのものに当たっただけ
        let zi = zn / hx; let flat = abs(zi - zn / max(ho, 1e-6)) < U.opt.y + 0.12 * zi;   // 直前の画素と面が続いているか。続いていなければ、物の縁の裏へ回り込んだだけ
        if (!THIN || gap < 0.1 + 0.01 * zi || (flat && !under)) { return H0; }
        if (gap < gapBest) { gapBest = gap; near = H0; }
        under = true; if (s >= 1.0) { break; } s0 = s; s = min(1.0, max(s, sh) + max(px * 1.5, 0.02) / H); continue;
      }
      under = false; hOut = c.x; if (s >= 1.0) { break; } s0 = s;
      if (CONE == 0) { s = min(1.0, s + 2.4 / f32(maxN) / H); }
      else { let den = H - c.y * D.z; s = select(min(1.0, s + max(c.y * dh / den, px * 0.75 / H)), 1.0, den <= 1e-9); }
    }
    last = Hit(f, (A + D * s).xy, (TA * (1.0 - s) + TB * s) / max(A.z * (1.0 - s) + B.z * s, 1e-7), 1e6); if (n >= maxN) { break; }
    if (far) { last.t = 1e6; break; } t = tb + 1e-4 * (1.0 + tb);
  }
  if (gapBest < 1e8 && (under || last.t < 1e6)) { lostNow = true; return near; } last.D = max(length(o + d * min(last.t, 1e6)), 0.1); return last;
}
fn lookup(P: vec3f, d: vec3f) -> Hit {   // 追跡なしの 2 つの方式
  var t = 1e6; if (MODE == 2) { let iv = 1.0 / select(d, vec3f(1e-9), abs(d) < vec3f(1e-9)); let k = max((U.boxA.xyz - P) * iv, (U.boxB.xyz - P) * iv); t = max(min(k.x, min(k.y, k.z)), 0.1); }
  let v = select(P - U.cap.xyz + d * t, d, MODE == 1); let f = faceOf(v); let q = toFace(v, f); return Hit(f, q.xy / q.z, t, select(length(v), 1e6, MODE == 1));
}
fn tapDir(l: Lobe, k: u32, Ng: vec3f) -> vec3f { let q = (2.0 * f32(k) + 1.0) / f32(TAPS) - 1.0; var d = normalize(l.z + l.x * (q / sqrt(1.0 - q * q) / l.sx)); let b = 0.02 - dot(d, Ng); if (b > 0.0) { d = normalize(d + Ng * b); } return d; }
// 反射のぼけの円が、撮影点から見てどれだけの角度か → ミップの段
fn footprint(l: Lobe, h: Hit) -> f32 { return max(1.0 / l.sy, 0.8 / (l.sx * f32(TAPS))) * min(h.t / h.D, 8.0); }
fn lodOf(rad: f32, res: u32, bias: f32) -> f32 { return log2(max(rad * f32(res) / FACE_M * bias, 1.0)); }

// 追跡した距離から、灯がどれだけ見えているか。灯のすぐ近くを通った線ほど重く見る
var<private> tapD: array<vec4f, 4>;
fn seen(L: Light, P: vec3f, l: Lobe, B: f32) -> f32 {
  let w = max(1.0 / l.sy, 1.0 / (l.sx * f32(TAPS))) + 0.004; var a = 0.0; var b = 1e-6;
  for (var k = 0u; k < TAPS; k++) { let d = tapD[k]; let v = nearestOn(L, P, d.xyz); let r2 = dot(v, v); let c = cross(v, d.xyz); let e = 1.0 + dot(c, c) / (r2 * w * w); let q = 1.0 / (e * e); b += q; a += q * step(sqrt(r2) * 0.97 - 0.35, select(d.w, 1e6, LOST && lost[k] && B < 0.5)); }
  return a / b;
}
// 解く前の安い見積もり (灯を球とみなした上限)
fn bound(L: Light, P: vec3f, l: Lobe) -> f32 {
  let kind = L.kind & 3u; let c = rgbe(L.color); let R = select(length(vec2f(L.half, L.size)), L.half, kind < 2u); let area = select(4.0 * L.half * L.size, f32(L.kind >> 2u) * PI * L.size * L.size, kind == 0u); let to = L.c - P; let n = max(length(to) - R, 0.1);
  let z = max(dot(to, l.z) + R, 1e-3); let x = max(abs(dot(to, l.x)) - R, 0.0) * l.sx / z; let y = max(abs(dot(to, l.y)) - R, 0.0) * l.sy / z; let q = 1.0 + x * x + y * y; return max(c.r, max(c.g, c.b)) * min(area / (n * n) * l.sx * l.sy / PI, 1.0) / (q * q);
}
override CUT: f32 = 0.004;
fn facing(L: Light, P: vec3f, l: Lobe) -> f32 { if (!WET) { return 1.0; } let v = nearestOn(L, P, l.z); return saturate(dot(v, geoN) / (0.05 * length(v) + 1e-4)); }   // 面の裏側にある灯は映らない
fn solve(id: u32, B: f32, s: Surf, l: Lobe) -> vec3f {
  let L = light(id); reads += 2u; let b = bound(L, s.P, l) * facing(L, s.P, l); if (b < CUT) { return vec3f(0.0); } var v = B; if (VIS == 1 || VIS == 3 || (VIS == 2 && B < 0.97)) {   // 撮影点から丸見えの灯は、追跡の距離まで調べない
     let q = seen(L, s.P, l, B); v = select(select(q, max(q, B), VIS == 2), q * B, VIS == 3); } if (v < 0.004 && VIS != 5) { return vec3f(0.0); }
  if (VIS == 5) { v = 1.0; }
  solved++; if ((L.kind & 3u) == 3u) { reads++; } if (RAW && (L.kind & 3u) >= 2u) { return rawOf(L, s, l) * v; } return specOf(L, s, l) * (v * saturate((b - CUT) / CUT));   // 足切りの境目はなだらかに消す
}
var<private> solved: u32;
// 比較用: 追跡で当たった点を撮影点から見た線の上で、灯の絵を引く (色を写した絵を、無限に細かくしたのと同じ)
fn rawOf(L: Light, s: Surf, l: Lobe) -> vec3f {
  var c = vec3f(0.0); let ax = oct(L.dir); let ex = rightOf(ax); let ey = cross(ax, ex); let hs = vec2f(L.half, L.size); let a = L.c - U.cap.xyz;
  for (var k = 0u; k < TAPS; k++) { if (tapD[k].w > 1e5) { continue; } let v = s.P + tapD[k].xyz * tapD[k].w - U.cap.xyz; let dn = dot(v, ax); if (dn > -1e-4) { continue; } let X = v * (dot(a, ax) / dn) - a; let uv = vec2f(dot(X, ex), dot(X, ey)) * vec2f(0.5, -0.5) / hs + 0.5; if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { continue; }
    var t = vec3f(1.0); if ((L.kind & 3u) == 3u) { t = textureSampleLevel(signs, smp, uv, L.kind >> 2u, log2(max(tapD[k].w / (l.sy * hs.x) * 0.5 * f32(textureDimensions(signs).x) * 1.4, 1.0))).rgb; } c += rgbe(L.color) * t; }
  return c / f32(TAPS) / l.gain;
}
struct Refl { c: vec3f, dbg: vec3f }
fn reflection(s: Surf, l: Lobe) -> Refl {
  var o = Refl(vec3f(0.0), vec3f(0.0)); if (MODE == 0) { return o; }
  var col = vec3f(0.0); var h0: Hit; var tex: array<vec4f, 4>; var fc: array<u32, 4>; let cr = textureDimensions(colorTex).x; let dr = textureDimensions(dimTex).x; let ir = textureDimensions(idTex).x; let il = textureNumLevels(idTex);
  if (!MULTI && MODE >= 3) { let d = tapDir(l, TAPS / 2u, geoN); h0 = traceMap(s.P, select(l.z, d, dot(l.z, geoN) < 0.02)); }
  for (var k = 0u; k < TAPS; k++) {
    let d = tapDir(l, k, geoN); var h: Hit;
    if (MODE < 3) { h = lookup(s.P, d); } else if (MULTI) { h = traceMap(s.P, d); } else { let v = select(s.P - U.cap.xyz + d * h0.t, d, h0.t >= 1e5); let f = faceOf(v); let q = toFace(v, f); h = Hit(f, q.xy / q.z, h0.t, length(v)); }
    var dn = false; if (WET && d.y < -1e-3) { let tf = -s.P.y / d.y; if (h.t > tf) { dn = true; let v = s.P - U.cap.xyz + d * tf; let f = faceOf(v); let q = toFace(v, f); h = Hit(f, q.xy / q.z, tf, length(v)); } }   // 下を向いた線は床で止まる
    let rad = footprint(l, h); let uv = faceUv(h.u); tapD[k] = vec4f(d, h.t); lost[k] = lostNow; reads++;
    if (dn) { col += floorCol(s.P + d * h.t) * select(1.0, U.opt2.w, MODE == 4); }
    if (MODE < 4) { if (!dn) { col += textureSampleLevel(colorTex, smp, uv, h.f, lodOf(rad, cr, U.opt.z)).rgb; } }
    else { if (!dn) { col += textureSampleLevel(dimTex, smp, uv, h.f, lodOf(rad, dr, U.opt.z)).rgb * U.opt2.w; } tex[k] = vec4f(uv, clamp(round(lodOf(rad, ir, U.opt.w)), 0.0, f32(il - 1u)), 0.0); fc[k] = h.f; }
    if (VIEW == 2 && k == TAPS / 2u) { o.dbg = vec3f(1.0 / (1.0 + h.t * 0.1)); }
  }
  col /= f32(TAPS);
  if (MODE == 4) {
    var nt = TAPS; if (WET && NEAR > 0.0 && TAPS < 4u) {   // 壁のすぐそばの灯 (ひさしの電球など) は、光線の行き着く先の番号には出てこない
      let v = s.P - U.cap.xyz + normalize(l.z + geoN * 0.5) * NEAR; let f = faceOf(v); let q = toFace(v, f); let e = min(TAPS, 3u); fc[e] = f; tex[e] = vec4f(faceUv(q.xy / q.z), clamp(round(lodOf(footprint(l, Hit(f, vec2f(0.0), NEAR, length(v))), ir, U.opt.w)), 0.0, f32(il - 1u)), 0.0); nt++; }
    var sum = vec3f(0.0); var ids4: array<vec4u, 4>; var b4: array<vec4f, 4>;
    let nc = select(LAYERS, 4u, GATHER);
    for (var c = 0u; c < nc; c++) {   // 灯はどれか 1 枚にしか入らないので、重複を調べるのは同じ枚の中だけでよい
      var id = vec4u(0u); var bb = vec4f(0.0);
      for (var k = 0u; k < nt; k++) {   // 番号は補間なし、マスクだけ補間して読む
        let q = tex[k]; let z = fc[k] + select(6u * c, 0u, GATHER); let lv = u32(q.z); let n = f32(ir >> lv); let r = textureLoad(idTex, vec2i(clamp(q.xy * n, vec2f(0.0), vec2f(n - 1.0))), z, lv); id[k] = u32(r.r * 255.0 + 0.5) + 256u * u32(r.g * 255.0 + 0.5); bb[k] = textureSampleLevel(idTex, smp, q.xy, z, q.z).b; reads += 2u;
        if (GATHER) { let t = textureLoad(idTex, vec2i(clamp(floor(q.xy * n - 0.5) + vec2f(f32(c & 1u), f32(c >> 1u)), vec2f(0.0), vec2f(n - 1.0))), z, lv); id[k] = u32(t.r * 255.0 + 0.5) + 256u * u32(t.g * 255.0 + 0.5); bb[k] = t.b; }
      }
      ids4[c] = id; b4[c] = bb;
      if (VIEW == 1 && c == 0u) { let i = f32(id[TAPS / 2u]); o.dbg = vec3f(h21(vec2f(i, 1.7)), h21(vec2f(i, 5.1)), h21(vec2f(i, 9.3))) * (0.25 + 0.75 * bb[TAPS / 2u]); } if (VIEW == 4 && c == 0u) { o.dbg = vec3f(bb[TAPS / 2u]); }
    }
    for (var j = 0u; j < nc * 4u; j++) { let k = j & 3u; if (k >= nt) { continue; } let id = ids4[j >> 2u]; let i = id[k]; if (i == 0u || (k > 0u && id.x == i) || (k > 1u && id.y == i) || (k > 2u && id.z == i)) { continue; } if (GATHER) { var dup = false; for (var p = 0u; p < (j >> 2u); p++) { dup = dup || any(ids4[p] == vec4u(i)); } if (dup) { continue; } }
      let m = select(vec4f(0.0), vec4f(1.0), id == vec4u(i)); sum += solve(i - 1u, dot(m, b4[j >> 2u]) / dot(m, vec4f(1.0)), s, l); }
    let fr = min(u32(U.opt2.y), 8u); let base = u32(U.jit.z);
    var best = vec3f(0.0); var bi = 0u; var be = 0.02;
    for (var j = 0u; j < fr; j++) {   // 宙に浮く灯は絵に入れず、いつも計算する。隠れは、いちばん強い 1 灯だけ、そこへ向けて追って見る
      let L = light(base + j); reads += 2u; let b = bound(L, s.P, l) * facing(L, s.P, l); if (b < CUT) { continue; } let c = specOf(L, s, l) * saturate((b - CUT) / CUT); solved++; let e = max(c.r, max(c.g, c.b)); if (e > be) { sum += best; best = c; bi = j; be = e; } else { sum += c; }
    }
    if (be > 0.02) { let v = nearestOn(light(base + bi), s.P, l.z); let r = length(v); let k = saturate((be - 0.02) / 0.02); sum += best * mix(1.0, step(r * 0.97 - 0.35, traceMap(s.P, v / r).t), k); }
    col += sum * l.gain;
  }
  if (VIEW == 3) { o.dbg = vec3f(f32(steps) / f32(TAPS) / 40.0); } if (VIEW == 5) { o.dbg = vec3f(f32(steps + reads) / 200.0); } if (VIEW == 6) { o.dbg = vec3f(f32(solved) / 20.0); }
  o.c = col; return o;
}
override SLIM_R: f32 = 0.0; override SLIM_A: f32 = 0.0; override SLIM_B: f32 = 0.0; override SPILL: f32 = 3.0;   // 人物の囲い: 0 = 球, それ以外 = 縦の柱 (半径と、腰からの下端・上端)。SPILL = ぼけの幅の何倍まで見るか
// 床に映る人物。反射のぼけの中で、カプセルが占める割合を式で出す (幅の決まった帯が GGX の裾で隠す割合)
override FOLKSET: u32 = 0x1ffffu;   // 人物の棒のうち使う物 (1 人 17 本の印)
fn people(s: Surf, l: Lobe, back: vec3f) -> vec3f {
  var c = back; let n = min(u32(U.opt2.x), 40u);
  for (var g = 0u; g < 2u; g++) {
    let w = u32(U.opt2.x) / 2u; let ctr = chars[g * w * 3u].xyz + vec3f(0.0, -0.05, 0.0); let v = ctr - s.P; let up = select(0.0, clamp((dot(v, l.z) * l.z.y - v.y) / max(1.0 - l.z.y * l.z.y, 1e-3), SLIM_A, SLIM_B), SLIM_R > 0.0); let far = length(cross(v + vec3f(0.0, up, 0.0), l.z)); if (dot(v, l.z) < -1.1 || far > select(1.15, SLIM_R, SLIM_R > 0.0) + length(v) / l.sx * SPILL) { continue; }
    for (var i = g * w; i < min((g + 1u) * w, n); i++) {
      if (((FOLKSET >> (i - g * w)) & 1u) == 0u) { continue; } if (WET && i32(i) == ownPart) { continue; } let A = chars[i * 3u]; let B = chars[i * 3u + 1u].xyz; let a = A.xyz - s.P; let ax = B - A.xyz; let b2 = dot(ax, ax); let bd = dot(ax, l.z); let den = max(b2 - bd * bd, 1e-6);
      let k = saturate((dot(a, l.z) * bd - dot(a, ax)) / den); let X = a + ax * k; let z = dot(X, l.z); if (z <= A.w * 0.5) { continue; }
      let q = vec2f(dot(X, l.x) * l.sx, dot(X, l.y) * l.sy) / z; let x = length(q); let m = X - l.z * z; let ml = length(m); var nrm = vec2f(l.sx, l.sy); if (ml > 1e-5) { let u = m / ml; nrm = vec2f(dot(u, l.x) * l.sx, dot(u, l.y) * l.sy); } else { nrm = vec2f(0.0, l.sy); }
      let r = A.w / z * length(nrm); let e0 = x + r; let e1 = x - r; let cov = 0.5 * (e0 * inverseSqrt(e0 * e0 + 1.0) - e1 * inverseSqrt(e1 * e1 + 1.0)); if (cov < 0.01) { continue; }
      let N = normalize(-l.z * sqrt(max(1.0 - min(ml / A.w, 1.0) * min(ml / A.w, 1.0), 0.05)) - m / max(ml, 1e-4) * min(ml / A.w, 1.0)); c = mix(c, chars[i * 3u + 2u].rgb * irradiance(s.P + X, N), cov);
    }
  }
  return c;
}
