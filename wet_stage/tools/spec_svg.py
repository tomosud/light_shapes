"""仕様書 (docs/spec.md) の説明図を作る。使い方: python tools/spec_svg.py"""
import math, os
D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'docs')
INK, SUB, BLUE, ORG, GRN, RED, VIO = '#1c2430', '#5b6675', '#1f6fd0', '#d97706', '#138a5e', '#c8323c', '#7a3fb0'
def T(x, y, s, size=14, col=INK, a='start', w=400): return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{col}" text-anchor="{a}" font-weight="{w}">{s}</text>'
def Ln(x0, y0, x1, y1, c=SUB, w=1.5, ex=''): return f'<line x1="{x0:.1f}" y1="{y0:.1f}" x2="{x1:.1f}" y2="{y1:.1f}" stroke="{c}" stroke-width="{w}" {ex}/>'
def B(x, y, w, h, t, lines, c=BLUE, f='#fff'): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{f}" stroke="{c}" stroke-width="1.6"/>' + T(x + 12, y + 22, t, 14.5, c, w=700) + ''.join(T(x + 12, y + 42 + i * 18, l, 12.5) for i, l in enumerate(lines))
def save(n, w, h, body): open(f'{D}/{n}.svg', 'w', encoding='utf-8', newline='\n').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" font-family="Yu Gothic UI,Meiryo,sans-serif"><defs>' + ''.join(f'<marker id="m{i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="{c}"/></marker>' for i, c in enumerate((SUB, BLUE, ORG, GRN, RED))) + f'</defs><rect width="{w}" height="{h}" fill="#fff"/>{body}</svg>')
A = lambda i: f'marker-end="url(#m{i})"'

# 1. 全体の流れ
o = T(20, 28, '読み込み時に 1 回だけ (合計 約 1.2 秒)', 16, SUB, w=700) + T(350, 28, 'メモリに残るデータ', 16, SUB, w=700) + T(660, 28, '毎コマ、面のピクセルシェーダー 1 つの中で', 16, SUB, w=700)
o += B(20, 45, 270, 82, 'ステージの形と灯', ['箱 513 個、灯 344 個 (うち宙に浮く 4 個)', 'これが「本物の形」'], SUB)
o += B(20, 150, 270, 100, '撮影点から 6 方向を撮る', ['奥行き、番号 4 枚、暗い面の色', '色 (1 段目だけで使う)', '見える割合 (マスク) も同時に決める'], SUB) + B(20, 273, 270, 64, '円錐の計算', ['奥行きの絵の画素ごとに安全な幅を求める'], SUB) + B(20, 360, 270, 64, '灯の表と看板の絵', ['1 灯 32 バイト、看板はミップつき'], SUB)
o += Ln(155, 127, 155, 150, SUB, 1.5, A(0)) + Ln(155, 250, 155, 273, SUB, 1.5, A(0))
for y, t, l in ((45, '奥行き＋円錐', ['64²×6 面、RG 相当']), (125, '番号の絵', ['64²×6 面×4 枚、RG=番号 B=マスク']), (205, '暗い面の色', ['128²×6 面']), (285, '灯の表', ['344 灯×32 バイト。毎コマ書き換え可']), (365, '看板の絵', ['512²×20 種×2'])): o += B(350, y, 250, 64, t, l, ORG)
o += Ln(290, 200, 350, 157, SUB, 1.5, A(0)) + Ln(290, 190, 350, 90, SUB, 1.5, A(0)) + Ln(290, 215, 350, 237, SUB, 1.5, A(0)) + Ln(290, 392, 350, 392, SUB, 1.5, A(0)) + Ln(290, 380, 350, 322, SUB, 1.5, A(0))
S = [('① 面の状態を出す', ['位置・向き・粗さ・濡れ方']), ('② 光線を決める', ['反射の伸びに沿って 床 4 本 / ほか 2 本']), ('③ 奥行きの絵を追う', ['24 歩まで。当たった方向と距離が出る']), ('④ 番号を読む', ['本数 × 4 枚。最大 16 個の灯の候補']), ('⑤ 灯の式を解く', ['表から位置を引き、正確に計算し直す']), ('⑥ 宙に浮く灯・暗い面・人物', ['足す・隠す']), ('⑦ 反射率を掛けて足す', ['画面へ'])]
for i, (t, l) in enumerate(S): o += B(660, 45 + i * 74, 300, 58, t, l, BLUE) + (Ln(810, 103 + i * 74, 810, 119 + i * 74, BLUE, 1.5, A(1)) if i < 6 else '')
for y, k in ((77, 2), (157, 3), (317, 4), (397, 4), (237, 5)): o += Ln(600, y, 660, 45 + k * 74 + 29, ORG, 1.5, A(2))
save('flow', 980, 570, o)

# 2. 1 つの面の中の追跡。横 = 面の座標, 縦 = zn/z
W, H0 = 760, 330; X = lambda u: 60 + u * 660; Y = lambda h: 290 - h * 250
def prof(u): return 0.0 if u < .12 else .30 if u < .40 else .86 if .52 < u < .56 else .30 if u < .78 else .46
o = T(20, 26, '1 つの面の中では、光線も形も (面の座標, zn/z) の上でまっすぐに扱える', 15, w=700)
P = [(i / 600, prof(i / 600)) for i in range(601)]; o += '<path d="M' + ' L'.join(f'{X(u):.1f} {Y(h):.1f}' for u, h in P) + f' L{X(1)} {Y(0)} L{X(0)} {Y(0)}z" fill="#dfe4ea" stroke="{SUB}" stroke-width="1.4"/>'
r = lambda s: (s * .92 + .03, .97 - .60 * s)
o += Ln(X(r(0)[0]), Y(r(0)[1]), X(r(1)[0]), Y(r(1)[1]), BLUE, 2.4, A(1)); s = 0.0; pts = []
def cone(u):   # 図のための緩い円錐: 高い方の形のうち、初めて入った後の抜け口まで
    h0 = prof(u); m = 9.0
    for sg in (-1, 1):
        for i in range(1, 600):
            v = u + sg * i / 600
            if not 0 < v < 1: break
            if prof(v) > h0 + 1e-3: m = min(m, (abs(v - u)) / (prof(v) - h0)); 
    return m
for k in range(7):
    u, h = r(s); c = prof(u); pts.append((u, h, c))
    if h <= c: break
    q = cone(u); ds = max(q * (h - c) / (.92 + q * .60), .012); s = min(s + ds, 1)
for i, (u, h, c) in enumerate(pts):
    o += Ln(X(u), Y(h), X(u), Y(c), ORG, 1.2, 'stroke-dasharray="4 3"') + f'<circle cx="{X(u):.1f}" cy="{Y(h):.1f}" r="4.5" fill="{ORG}"/>'
    if i < 5: o += T(X(u), Y(h) - 10, str(i + 1), 13, ORG, 'middle', 700)
o += T(X(.54), Y(.89), '手前の細い柱', 12.5, INK, 'middle') + T(X(.9), Y(.20), '奥の壁', 13, INK, 'middle') + T(X(.23), Y(.12), '遠くの建物', 13, INK, 'middle') + T(X(.03), Y(0) + 18, '空 = 0', 12.5, SUB) + T(18, Y(1) + 4, '1', 13, SUB) + T(18, Y(0) + 4, '0', 13, SUB) + T(X(.5), Y(0) + 32, '面の座標 (横または縦) →', 13, SUB, 'middle') + T(26, Y(.55), 'zn/z', 13, SUB) + T(26, Y(.55) + 17, '近い↑', 12, SUB) + T(X(.10), Y(.97) + 4, '光線', 13.5, BLUE, w=700) + T(X(.60), Y(.66), '柱の裏へ回り込んだだけ → 当たりにせず進む', 12.5, RED) + Ln(X(.597), Y(.67), X(.555), Y(.625), RED, 1.4, A(4)) + f'<circle cx="{X(.822):.1f}" cy="{Y(.455):.1f}" r="6" fill="none" stroke="{RED}" stroke-width="2.2"/>' + T(X(.845), Y(.50), 'ここが当たり', 12.5, RED) + T(X(.60), Y(.80), '点線 = その場所の奥行きを 1 回読む。余裕が大きいほど大きく進む', 12.5, ORG, 'start')
save('cone', 800, 335, o)

# 3. 伸びが消える理由
def panel(x0, title, kind):
    o = T(x0 + 10, 26, title, 15, RED if kind == 0 else GRN, w=700); G = 250; cx, cy = x0 + 90, 130; sx0, sx1, sy = x0 + 205, x0 + 325, 70
    o += Ln(x0 + 10, G, x0 + 390, G, SUB, 2) + T(x0 + 14, G + 18, '濡れた床', 12.5, SUB) + Ln(sx0, sy, sx1, sy + 6, ORG, 6) + T(x0 + 265, sy - 14, '看板 (撮影点からは斜め)', 12.5, ORG, 'middle') + f'<circle cx="{cx}" cy="{cy}" r="6" fill="{BLUE}"/>' + T(cx - 14, cy + 24, '撮影点', 12.5, BLUE, 'middle')
    fx = x0 + 300; o += f'<circle cx="{fx}" cy="{G}" r="5" fill="{INK}"/>' + Ln(fx + 70, 150, fx, G, SUB, 1.5, A(0)) + T(fx + 72, 144, '目', 13)
    if kind == 0:
        for k in range(5): t = k / 4; o += Ln(cx, cy, sx0 + (sx1 - sx0) * t, sy + 6 * t, BLUE, .9)
        o += Ln(fx, G, x0 + 262, sy + 8, RED, 2, A(4)) + T(x0 + 20, 290, '撮影点から見ると看板は薄い帯。数画素しか写らず、', 12.5) + T(x0 + 20, 308, '別の場所から見ると、その数画素が引き伸ばされる。', 12.5)
    else:
        o += Ln(cx, cy, sx0 + 40, sy + 4, BLUE, 1, 'stroke-dasharray="4 3"') + Ln(fx, G, x0 + 262, sy + 8, GRN, 2.4, A(3)) + T(x0 + 20, 290, '絵からもらうのは「何番の灯か」だけ。', 12.5) + T(x0 + 20, 308, '看板のどこに当たるかは、床の点から計算し直す。', 12.5)
    return o
save('stretch_why', 820, 325, panel(0, '色を写した絵: 伸びる', 0) + panel(410, '番号＋灯の式: 伸びない', 1) + Ln(410, 10, 410, 315, '#d5dae1', 1))

# 4. 4 本の光線の位置
o = T(16, 26, '反射のぼけ (床を斜めに見ると、縦に長い) と、調べる方向', 15, w=700); cx, cy = 210, 195
for k, al in ((3, .10), (2, .16), (1, .26), (.5, .4)): o += f'<ellipse cx="{cx}" cy="{cy}" rx="{16*k**.8:.1f}" ry="{58*k**.8:.1f}" fill="{BLUE}" opacity="{al}"/>'
for q in (-.75, -.25, .25, .75): y = cy - 58 * q / math.sqrt(1 - q * q); o += f'<circle cx="{cx}" cy="{y:.1f}" r="5.5" fill="{ORG}"/>' + T(cx + 60, y + 5, f'{q/math.sqrt(1-q*q):+.2f} a', 13, ORG)
o += T(cx - 150, cy + 5, 'a = 2 × 粗さ²', 13, SUB) + T(cx, 372, '床: 4 本', 14, INK, 'middle', 700); cx = 560
for k, al in ((3, .10), (2, .16), (1, .26), (.5, .4)): o += f'<ellipse cx="{cx}" cy="{cy}" rx="{38*k**.8:.1f}" ry="{58*k**.8:.1f}" fill="{BLUE}" opacity="{al}"/>'
for q in (-.5, .5): y = cy - 58 * q / math.sqrt(1 - q * q); o += f'<circle cx="{cx}" cy="{y:.1f}" r="5.5" fill="{ORG}"/>' + T(cx + 100, y + 5, f'{q/math.sqrt(1-q*q):+.2f} a', 13, ORG)
o += f'<circle cx="{cx-120}" cy="{cy}" r="5.5" fill="{GRN}"/>' + T(cx - 120, cy + 24, '面の 1 m 手前', 12.5, GRN, 'middle') + T(cx - 120, cy + 40, '(番号だけ読む)', 12.5, GRN, 'middle') + T(cx, 372, '床以外: 2 本＋近く 1 か所', 14, INK, 'middle', 700)
save('taps', 760, 385, o)
