// GPU 時間を厳密に測る部品 (tools/bench.py が使う)。床を描く所だけを、毎回順番を変えて、待ちを挟んで測る
// 案 = { opt: 設定, wet: 床以外も描く, grid: 床の格子を何分の 1 に, edit: [[ファイル, 元の行, 置き換え]], rep: 反射を何回繰り返すか }
const cross = (a, b) => b.reduce((s, [f, x, y]) => { if (s[f].split(x).length !== 2) throw Error(`置き換える行が見つかりません (${f}): ${x.slice(0, 80)}`); return { ...s, [f]: s[f].replace(x, () => y) }; }, a);
const OWN = /^(a|layers|taps|multi|cone|view|thin|bin|steps|vis|cutoff|gather|raw|lost|tier|fWet|fWetSee|f(Take|Hunt|Tries|See|Each|Steps|Bin|Old|Fine|Fix|Dim1|Zig|Form|All|Sharp|Soft|Blur|Melt))$/;   // 案ごとに効く設定
export async function setup(plans) {
  const { dev, bench } = window.app, { W, X, src } = bench(), list = [];
  for (const [name, p] of Object.entries(plans)) {
    let s = src; if (p.grid) s = cross(s, [['surface', 'const GX = 420u; const GZ = 320u;', `const GX = ${420 / p.grid}u; const GZ = ${320 / p.grid}u;`]]); if (p.grid) s = { ...s, surface: s.surface.replaceAll('0.055,', `${0.055 * p.grid},`) }; if (p.edit) s = cross(s, p.edit);
    for (const n in p.opt || {}) { if (!(n in window.app.opt)) throw Error(`${name}: 知らない設定 ${n}`); if (!OWN.test(n) && p.opt[n] !== window.app.opt[n]) throw Error(`${name}: ${n} は案ごとに変えられない (絵の作り直しか、全体の設定)。bake= で渡す`); }
    const o = { ...window.app.opt, ...p.opt }, c = bench().consts(o, o.a), fast = o.a === 6, files = p.files || fast && ['common', 'floor', 'lights', 'reflect', 'surface', 'fast', 'fastfloor'] || ['common', 'floor', 'lights', 'reflect', 'surface', 'material'], mod = dev.createShaderModule({ code: files.map(f => s[f]).join('') });
    const info = await mod.getCompilationInfo(), bad = info.messages.filter(m => m.type === 'error'); if (bad.length) throw Error(`${name}: ${bad[0].lineNum}:${bad[0].linePos} ${bad[0].message}`);
    const mkPl = write => dev.createRenderPipelineAsync({ layout: W.pl(W.L.g0, W.L.maps, W.L.geo, ...(fast ? [W.fast.layout] : [])), vertex: { module: mod, entryPoint: fast ? 'vsFast' : 'vsFloor' }, fragment: { module: mod, entryPoint: fast ? 'fsFast' : 'fsFloor', targets: [{ format: 'rgba16float' }], constants: p.constants ? { ...c, ...p.constants } : c }, depthStencil: { format: 'depth32float', depthWriteEnabled: write, depthCompare: 'less-equal' } }), pl = await mkPl(false);   // 奥行きを書かない = 何回描いても同じ画素を同じだけ塗る
    // 案ごとの奥行き: 街だけの奥行きに、この案の格子で床を描いておく。ほかの案の格子の奥行きを使うと、面がずれて一部の画素しか塗られず、速く見えてしまう
    const n = fast ? 104 * 80 * 6 : 420 * 320 * 6 / (p.grid || 1) ** 2, vz = dev.createTexture({ size: [X.w, X.h], format: 'depth32float', usage: 16 }).createView(), full = await mkPl(true), e = dev.createCommandEncoder(), bind = q => { q.setBindGroup(0, W.main0); q.setBindGroup(1, fast ? W.fast.maps : W.maps); q.setBindGroup(2, W.geo); q.setBindGroup(3, W.fast.group); };
    let q = e.beginRenderPass({ colorAttachments: [{ view: X.vC, loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: vz, depthLoadOp: 'clear', depthClearValue: 1, depthStoreOp: 'store' } }); q.setPipeline(bench().cityPipe()); bind(q); q.draw(3); q.end();
    q = e.beginRenderPass({ colorAttachments: [{ view: X.vF, loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: vz, depthLoadOp: 'load', depthStoreOp: 'store' } }); q.setPipeline(full); bind(q); q.draw(n); q.end(); dev.queue.submit([e.finish()]);
    list.push({ name, pl, n, vz, wet: p.wet && bench().wetDraw, m: o.a, o });
  }
  return { list, W, X };
}
export async function measure(plans, rounds = 120) {
  const { dev } = window.app, { list, W, X } = await setup(plans), K = list.length, qs = dev.createQuerySet({ type: 'timestamp', count: K * 2 }), qb = dev.createBuffer({ size: K * 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }), dummy = dev.createTexture({ size: [1, 1], format: 'rgba16float', usage: 2 }), pool = [], out = list.map(() => []), flight = [];
  const one = () => {
    const order = list.map((_, i) => i); for (let i = K - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const e = dev.createCommandEncoder(); for (const i of order) { const l = list[i], p = e.beginRenderPass({ colorAttachments: [{ view: X.vF, loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: l.vz, depthLoadOp: 'load', depthStoreOp: 'store' }, timestampWrites: { querySet: qs, beginningOfPassWriteIndex: i * 2, endOfPassWriteIndex: i * 2 + 1 } }); p.setBindGroup(0, W.main0); p.setBindGroup(1, l.m === 6 ? W.fast.maps : W.maps); p.setBindGroup(2, W.geo); p.setBindGroup(3, W.fast.group); if (l.wet) { const k = { ...window.app.opt }; Object.assign(window.app.opt, l.o); l.wet(p, l.m); Object.assign(window.app.opt, k); } p.setPipeline(l.pl); p.draw(l.n); p.end(); e.copyTextureToTexture({ texture: X.F }, { texture: dummy }, [1, 1]); }   // 写しを 1 画素取る = 前の描画が全部終わるのを待たせる
    const r = pool.pop() || dev.createBuffer({ size: K * 16, usage: 9 }); e.resolveQuerySet(qs, 0, K * 2, qb, 0); e.copyBufferToBuffer(qb, 0, r, 0, K * 16); dev.queue.submit([e.finish()]);
    return r.mapAsync(1).then(() => { const q = new BigUint64Array(r.getMappedRange()); list.forEach((_, i) => out[i].push(Number(q[i * 2 + 1] - q[i * 2]) / 1e6)); r.unmap(); pool.push(r); });
  };
  for (let r = 0; r < rounds + 15; r++) { flight.push(one()); if (flight.length > 2) await flight.shift(); } await Promise.all(flight); qs.destroy();
  return Object.fromEntries(list.map((l, i) => [l.name, out[i].slice(15)]));   // 最初の 15 回は暖機
}
// 案の絵 (線形)。床の画素だけを比べるときに使う
export async function image(plans, name) {
  const { dev } = window.app, { list, W, X } = await setup({ [name]: plans[name] }), l = list[0], e = dev.createCommandEncoder(), p = e.beginRenderPass({ colorAttachments: [{ view: X.vF, loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: l.vz, depthLoadOp: 'load', depthStoreOp: 'store' } }); p.setBindGroup(0, W.main0); p.setBindGroup(1, l.m === 6 ? W.fast.maps : W.maps); p.setBindGroup(2, W.geo); p.setBindGroup(3, W.fast.group); p.setPipeline(l.pl); p.draw(l.n); p.end(); dev.queue.submit([e.finish()]); return window.app.grab();
}
// 案ごとに、実際に塗られた画素の数 (奥行きの判定を通った数)。これが揃っていない比較は無効。絵を読み戻して数える
export async function pixels(plans) {
  const { dev } = window.app, { list, W, X } = await setup(plans), out = {}, bpr = Math.ceil(X.w * 8 / 256) * 256;
  for (const l of list) {
    const r = dev.createBuffer({ size: bpr * X.h, usage: 9 }), e = dev.createCommandEncoder(), p = e.beginRenderPass({ colorAttachments: [{ view: X.vF, loadOp: 'clear', clearValue: [0, 0, 0, 0], storeOp: 'store' }], depthStencilAttachment: { view: l.vz, depthLoadOp: 'load', depthStoreOp: 'store' } });
    p.setBindGroup(0, W.main0); p.setBindGroup(1, l.m === 6 ? W.fast.maps : W.maps); p.setBindGroup(2, W.geo); p.setBindGroup(3, W.fast.group); p.setPipeline(l.pl); p.draw(l.n); p.end(); e.copyTextureToBuffer({ texture: X.F }, { buffer: r, bytesPerRow: bpr }, [X.w, X.h]); dev.queue.submit([e.finish()]);
    await r.mapAsync(1); const q = new Uint16Array(r.getMappedRange()); let n = 0; for (let y = 0; y < X.h; y++) for (let x = 0; x < X.w; x++) if (q[(y * bpr) / 2 + x * 4 + 3]) n++; out[l.name] = n; r.destroy();
  }
  return out;
}
