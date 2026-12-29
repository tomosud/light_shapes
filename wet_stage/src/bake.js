// 読み込み時の支度: 灯の表、箱の木、街の広がる光、撮影 (色・奥行き・番号・暗い面)、円錐の計算
import { buildScene, bvh, boxBounds, lightBounds, packLight, hitBoxes, rightOf, cross, mad, sub, norm, len, dot } from './scene.js';
import { signMips, IMAGES, FACADE } from './signs.js';
import { buildFast, EXTRA } from './fast.js';
export const CAP0 = [0, 1.0, 0.5];
const U = GPUBufferUsage, T = GPUTextureUsage;

export function layouts(dev) {
  const V = 3, C = 4, all = V | C, tex = (b, dim, type = 'float', v = all) => ({ binding: b, visibility: v, texture: { sampleType: type, viewDimension: dim } }), buf = (b, type, v = all) => ({ binding: b, visibility: v, buffer: { type } }), g = entries => dev.createBindGroupLayout({ entries });
  return {
    g0: g([buf(0, 'uniform'), tex(1, '2d', 'uint', 6), tex(2, '2d-array', 'float', 6), { binding: 3, visibility: 6, sampler: {} }, tex(4, '3d', 'float', 6), tex(5, '3d', 'float', 6), tex(6, '3d', 'float', 6), buf(7, 'uniform', 7)]),
    maps: g([0, 1, 2, 3].map(b => tex(b, '2d-array', 'float', 2))), geo: g([0, 1, 2, 3].map(b => buf(b, 'read-only-storage', b ? 6 : 7))),
    cap: g([buf(0, 'uniform', 2), buf(1, 'read-only-storage', 2)]), prep: g([...[0, 1, 2].map(b => ({ binding: b, visibility: C, storageTexture: { format: 'rgba16float', viewDimension: '3d' } })), buf(3, 'uniform', C), buf(4, 'read-only-storage', C)]),
    cone: g([tex(0, '2d-array', 'unfilterable-float', C), { binding: 1, visibility: C, storageTexture: { format: 'rgba16float', viewDimension: '2d-array' } }, buf(2, 'uniform', C), tex(3, '2d-array', 'float', C)]),
  };
}

export async function bake(dev, src, opt, uni, say) {
  const log = {}, clock = async (name, f) => { say(name); const t = performance.now(), r = await f(); await dev.queue.onSubmittedWorkDone(); log[name] = +(performance.now() - t).toFixed(0); return r; };
  if (!src.common.includes(`IMAGES = ${IMAGES}u; const FACADE = ${FACADE}u`)) throw Error('signs.js と common.wgsl の絵の数が合いません');
  const L = layouts(dev), mk = (size, usage, data) => { const b = dev.createBuffer({ size: Math.max(16, size), usage: usage | U.COPY_DST }); if (data) dev.queue.writeBuffer(b, 0, data); return b; };
  const scene = buildScene(opt.scene), { boxes } = scene; const free = scene.lights.filter(l => l.free), lights = [...scene.lights.filter(l => !l.free), ...free], nFixed = lights.length - free.length;
  // 看板の絵
  const pics = signMips(EXTRA), N = pics.size, signs = dev.createTexture({ size: [N, N, pics.layers.length], format: 'rgba8unorm-srgb', mipLevelCount: Math.log2(N) + 1, usage: T.TEXTURE_BINDING | T.COPY_DST });
  pics.layers.forEach((m, z) => m.forEach((d, i) => dev.queue.writeTexture({ texture: signs, mipLevel: i, origin: [0, 0, z] }, d, { bytesPerRow: (N >> i) * 4 }, [N >> i, N >> i])));
  const lightTex = dev.createTexture({ size: [128, Math.ceil(lights.length / 64)], format: 'rgba32uint', usage: T.TEXTURE_BINDING | T.COPY_DST });
  const writeLights = gainOf => { const b = new ArrayBuffer(128 * 16 * lightTex.height), v = { f: new Float32Array(b), u: new Uint32Array(b) }; lights.forEach((l, i) => { const [g, id] = gainOf ? gainOf(l, i) : [1, l.id]; packLight(v, i * 8, l, g, id); }); dev.queue.writeTexture({ texture: lightTex }, b, { bytesPerRow: 2048 }, [128, lightTex.height]); };
  writeLights();
  // 形の木
  const bb = bvh(boxes.map(boxBounds)), bl = bvh(lights.map(lightBounds)), bd = new Float32Array(boxes.length * 12); bb.idx.forEach((j, i) => { const b = boxes[j]; bd.set([...b.c, b.yaw, ...b.h, b.type, ...b.alb, b.s], i * 12); });
  const geo = dev.createBindGroup({ layout: L.geo, entries: [mk(bd.byteLength, U.STORAGE, bd), mk(bb.data.byteLength, U.STORAGE, bb.data), mk(bl.data.byteLength, U.STORAGE, bl.data), mk(lights.length * 4, U.STORAGE, new Uint32Array(bl.idx))].map((buffer, binding) => ({ binding, resource: { buffer } })) });
  const smp = dev.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' }), ub = mk(512, U.UNIFORM), cb = mk(120 * 16, U.UNIFORM);
  const vol = (s, usage) => dev.createTexture({ size: s, dimension: '3d', format: 'rgba16float', usage }), irr = [0, 1, 2].map(() => vol([64, 32, 126], T.TEXTURE_BINDING | T.STORAGE_BINDING)), none = vol([1, 1, 1], T.TEXTURE_BINDING);
  const g0 = v => dev.createBindGroup({ layout: L.g0, entries: [{ binding: 0, resource: { buffer: ub } }, { binding: 1, resource: lightTex.createView() }, { binding: 2, resource: signs.createView({ dimension: '2d-array' }) }, { binding: 3, resource: smp }, ...v.map((t, i) => ({ binding: 4 + i, resource: t.createView() })), { binding: 7, resource: { buffer: cb } }] });
  const main0 = g0(irr), prep0 = g0([none, none, none]), pl = (...g) => dev.createPipelineLayout({ bindGroupLayouts: g });
  // 撮影点からいちばん近い物まで (最大の軸の距離)
  const cap = [...opt.cap], cheb = b => Math.max(...b.lo.map((v, i) => Math.max(v - cap[i], cap[i] - b.hi[i], 0))), zn = Math.min(...boxes.map(b => cheb(boxBounds(b))), ...lights.map(l => cheb(lightBounds(l)))) * 0.98;
  uni.set([...cap, zn], 44); dev.queue.writeBuffer(ub, 0, uni);
  // 灯ごとの下調べ: 撮影点から見えるか、近い灯どうしを別の枚へ分ける組分け
  const avg = l => l.kind === 3 ? l.col.map((v, i) => v * pics.avg[l.id][i]) : l.col, lum = c => 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2], cls = new Float32Array(lights.length * 4), clsOld = cls, clsNew = new Float32Array(lights.length * 4), av = new Float32Array(lights.length * 4), spots = lights.map(l => { const x = l.kind < 2 ? l.dir : rightOf(l.dir), y = l.kind < 2 ? [0, 0, 0] : cross(l.dir, x), o = []; for (let i = -2; i < 3; i++) for (let j = l.kind < 2 ? 0 : -2; j < (l.kind < 2 ? 1 : 3); j++) o.push(sub(mad(mad(l.c, x, l.half * i * 0.48), y, l.size * j * 0.48), cap)); return o; });
  await clock('灯の下調べ', () => {
    lights.forEach((l, i) => { av.set(avg(l).map(v => v * 0.45), i * 4); const back = l.kind > 1 && dot(sub(cap, l.c), l.dir) <= 0; const seen = back || i >= nFixed ? 0 : spots[i].filter(v => { const d = len(v); return !hitBoxes(boxes, cap, norm(v), d - 0.12); }).length / spots[i].length; cls[i * 4] = -1; cls[i * 4 + 1] = lum(avg(l)); cls[i * 4 + 2] = seen; });
    for (const [cls, k, all] of [[clsOld, opt.layers, false], [clsNew, 4, true]]) {
    if (all) { cls.set(clsOld); for (let i = nFixed; i < lights.length; i++) cls[i * 4 + 2] = 1; for (let i = 0; i < lights.length; i++) cls[i * 4] = -1; }   // 軽い版では、宙に浮く灯も番号の絵に入れる
    const dirs = spots.map(s => s.map(norm)), done = [], pow = i => cls[i * 4 + 1] * lights[i].half * lights[i].size / dot(spots[i][0], spots[i][0]);
    // 撮影点から見えない灯も、ステージの床のどこかから見えるなら番号を残す (見えるかどうかは実行時の追跡が決める)
    const stage = [[-7, -4], [0, -5], [7, -4], [-7, 4], [0, 4], [7, 4], [-3.5, 0], [3.5, 0]].map(([x, z]) => opt.scene === 2 ? [x * 0.5, 0.05, z * 1.6 - 24] : [x, 0.05, z]), peek = i => opt.hidden && i < nFixed && stage.some(p => (lights[i].kind < 2 || dot(sub(p, lights[i].c), lights[i].dir) > 0) && spots[i].some((v, k) => { if (k % 3) return false; const w = sub(mad(v, cap, 1), p), d = len(w); return !hitBoxes(boxes, p, norm(w), d - 0.12); }));
    lights.map((_, i) => i).filter(i => cls[i * 4 + 2] > 0 || peek(i)).sort((a, b) => pow(b) - pow(a)).forEach(i => { const w = new Float64Array(k); for (const j of done) { let m = -1; for (const p of dirs[i]) for (const q of dirs[j]) { const d = p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; if (d > m) m = d; } const a = Math.acos(Math.min(1, m)); if (a < 0.6) w[cls[j * 4]] += Math.sqrt(pow(j)) / (a + 0.02) ** 1.5; } let m = 0; for (let c = 1; c < k; c++) if (w[c] < w[m]) m = c; cls[i * 4] = m; done.push(i); });
    }
  });
  const clsB = mk(cls.byteLength, U.STORAGE, cls), avB = mk(av.byteLength, U.STORAGE, av);
  await clock('街の広がる光', async () => {
    const p = await dev.createComputePipelineAsync({ layout: pl(L.g0, L.prep, L.geo), compute: { module: dev.createShaderModule({ code: src.common + src.geo + src.prep }), entryPoint: 'irr' } });
    for (let z = 0; z < 126; z += 6) { const b = dev.createBindGroup({ layout: L.prep, entries: [...irr.map((t, i) => ({ binding: i, resource: t.createView() })), { binding: 3, resource: { buffer: mk(16, U.UNIFORM, new Uint32Array([z, lights.length, 0, 0])) } }, { binding: 4, resource: { buffer: avB } }] }), e = dev.createCommandEncoder(), c = e.beginComputePass(); c.setPipeline(p); c.setBindGroup(0, prep0); c.setBindGroup(1, b); c.setBindGroup(2, geo); c.dispatchWorkgroups(16, 8, Math.min(6, 126 - z)); c.end(); dev.queue.submit([e.finish()]); if (z % 30 === 0) await dev.queue.onSubmittedWorkDone(); }
  });
  const mod = dev.createShaderModule({ code: src.common + src.geo + src.capture }), colF = dev.features.has('rg11b10ufloat-renderable') ? 'rg11b10ufloat' : 'rgba16float', pipes = {};
  for (const [k, format] of [['color', colF], ['dim', colF], ['depth', 'r32float'], ['ids', 'rgba8unorm']]) pipes[k] = await dev.createRenderPipelineAsync({ layout: pl(L.g0, L.cap, L.geo), vertex: { module: mod, entryPoint: 'vs' }, fragment: { module: mod, entryPoint: k, targets: [{ format }] } });
  const arr = (n, layers, format, mips, usage = 0) => dev.createTexture({ size: [n, n, layers], format, mipLevelCount: mips, usage: T.TEXTURE_BINDING | T.RENDER_ATTACHMENT | T.COPY_SRC | usage });
  // 1 枚を帯に分けて撮る (1 回の描画が長くなって GPU が止まるのを防ぐ)
  async function shoot(kind, tex, layer, level, face, spp, c) {
    const res = tex.width >> level, b = dev.createBindGroup({ layout: L.cap, entries: [{ binding: 0, resource: { buffer: mk(32, U.UNIFORM, new Uint32Array([face, res, spp, c, level, nFixed, +opt.wide, +opt.behind])) } }, { binding: 1, resource: { buffer: clsB } }] }), view = tex.createView({ dimension: '2d', baseArrayLayer: layer, arrayLayerCount: 1, baseMipLevel: level, mipLevelCount: 1 }), tile = 512;
    for (let y = 0; y < res; y += tile) { const e = dev.createCommandEncoder(), p = e.beginRenderPass({ colorAttachments: [{ view, loadOp: y ? 'load' : 'clear', storeOp: 'store' }] }); p.setPipeline(pipes[kind]); p.setBindGroup(0, main0); p.setBindGroup(1, b); p.setBindGroup(2, geo); p.setScissorRect(0, y, res, Math.min(tile, res - y)); p.draw(3); p.end(); dev.queue.submit([e.finish()]); if (res > 512) await dev.queue.onSubmittedWorkDone(); }
  }
  const mipM = dev.createShaderModule({ code: src.mip }), mipP = await dev.createRenderPipelineAsync({ layout: 'auto', vertex: { module: mipM }, fragment: { module: mipM, targets: [{ format: colF }] } });
  // 軽い版の奥行き: 横幅が 1 画素ほどしかない手前の物 (細い柱など) を消す。床に映ってもぼけに埋もれるのに、残すと黒い筋になる
  async function slim(from, to, n) {
    const w = opt.fThin * n / 64 | 0, bpr = Math.ceil(n * 4 / 256) * 256, b = dev.createBuffer({ size: bpr * n * 6, usage: U.MAP_READ | U.COPY_DST }), e = dev.createCommandEncoder(); e.copyTextureToBuffer({ texture: from }, { buffer: b, bytesPerRow: bpr, rowsPerImage: n }, [n, n, 6]); dev.queue.submit([e.finish()]); await b.mapAsync(1);
    const a = new Float32Array(b.getMappedRange()), k = bpr / 4, pass = (s, f) => { const o = new Float32Array(s.length); for (let y = 0; y < n * 6; y++) for (let x = 0; x < n; x++) { let m = s[y * k + x]; for (let i = Math.max(0, x - w); i <= Math.min(n - 1, x + w); i++) m = f(m, s[y * k + i]); o[y * k + x] = m; } return o; };
    dev.queue.writeTexture({ texture: to }, pass(pass(a, Math.min), Math.max), { bytesPerRow: bpr, rowsPerImage: n }, [n, n, 6]); b.destroy();
  }
  function mips(tex) { const e = dev.createCommandEncoder(); for (let z = 0; z < tex.depthOrArrayLayers; z++) for (let m = 1; m < tex.mipLevelCount; m++) { const v = l => tex.createView({ dimension: '2d', baseArrayLayer: z, arrayLayerCount: 1, baseMipLevel: l, mipLevelCount: 1 }), p = e.beginRenderPass({ colorAttachments: [{ view: v(m), loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(mipP); p.setBindGroup(0, dev.createBindGroup({ layout: mipP.getBindGroupLayout(0), entries: [{ binding: 0, resource: v(m - 1) }, { binding: 1, resource: smp }] })); p.draw(3); p.end(); } dev.queue.submit([e.finish()]); }
  const lv = n => Math.max(1, Math.log2(n) - 2), out = {};
  await clock('色の撮影', async () => { out.color = arr(opt.colorRes, 6, colF, lv(opt.colorRes)); for (let f = 0; f < 6; f++) await shoot('color', out.color, f, 0, f, 16, 0); mips(out.color); });
  await clock('暗い面の撮影', async () => { out.dim = arr(opt.dimRes, 6, colF, lv(opt.dimRes)); for (let f = 0; f < 6; f++) await shoot('dim', out.dim, f, 0, f, 16, 0); mips(out.dim); });
  await clock('番号の撮影', async () => { out.ids = arr(opt.idRes, 6 * opt.layers, 'rgba8unorm', lv(opt.idRes)); for (let c = 0; c < opt.layers; c++) for (let f = 0; f < 6; f++) for (let m = 0; m < out.ids.mipLevelCount; m++) await shoot('ids', out.ids, f + 6 * c, m, f, 1, c); });
  await clock('奥行きと円錐', async () => {
    const n = opt.depthRes, d = arr(n, 6, 'r32float', 1); for (let f = 0; f < 6; f++) await shoot('depth', d, f, 0, f, 1, 0); out.depth = d; const cone = () => dev.createTexture({ size: [n, n, 6], format: 'rgba16float', usage: T.TEXTURE_BINDING | T.STORAGE_BINDING | T.COPY_SRC }), none = dev.createTexture({ size: [1, 1, 6], format: 'rgba16float', usage: T.TEXTURE_BINDING }); out.cone = cone(); out.slim = cone(); const d2 = arr(n, 6, 'r32float', 1, T.COPY_DST); await slim(d, d2, n);
    const mod = dev.createShaderModule({ code: src.cone }), rows = Math.max(8, Math.floor(8192 / n) * 2 & ~7), v = t => t.createView({ dimension: '2d-array' });
    for (const [d_, dst] of [[d, out.cone], [d2, out.slim]]) { const raw = cone(); for (const [entryPoint, from, to] of [['main', none, raw], ['shrink', raw, dst]]) {
      const p = await dev.createComputePipelineAsync({ layout: pl(L.cone), compute: { module: mod, entryPoint } });
      for (let f = 0; f < 6; f++) for (let y = 0; y < n; y += rows) { const b = dev.createBindGroup({ layout: L.cone, entries: [{ binding: 0, resource: v(d_) }, { binding: 1, resource: v(to) }, { binding: 2, resource: { buffer: mk(16, U.UNIFORM, new Uint32Array([f, y, 96, 0])) } }, { binding: 3, resource: v(from) }] }), e = dev.createCommandEncoder(), c = e.beginComputePass(); c.setPipeline(p); c.setBindGroup(0, b); c.dispatchWorkgroups(n / 8, rows / 8); c.end(); dev.queue.submit([e.finish()]); if (y % (rows * 4) === 0) await dev.queue.onSubmittedWorkDone(); }
    } raw.destroy(); } none.destroy(); d2.destroy();
  });
  const mapsOf = c => dev.createBindGroup({ layout: L.maps, entries: [c, out.color, out.ids, out.dim].map((t, binding) => ({ binding, resource: t.createView({ dimension: '2d-array' }) })) });
  const fast = await clock('軽い版の番号', () => buildFast({ say, boxes: bb.idx.map(j => boxes[j]), dev, src, opt, L, lights, nFixed, cls: clsNew, main0, geo, pl }));
  const maps = dev.createBindGroup({ layout: L.maps, entries: [out.cone, out.color, out.ids, out.dim].map((t, binding) => ({ binding, resource: t.createView({ dimension: '2d-array' }) })) });
  const bytes = (t, bpp) => { let s = 0; for (let m = 0; m < t.mipLevelCount; m++) s += (t.width >> m) ** 2 * t.depthOrArrayLayers * bpp; return s / 1048576; }, mem = { color: bytes(out.color, colF === 'rgba16float' ? 8 : 4), ids: bytes(out.ids, 4), dim: bytes(out.dim, 4), cone: bytes(out.cone, 4), signs: N * N * 4 * 1.333 * pics.layers.length / 1048576, table: lights.length * 32 / 1048576 };
  return { L, main0, maps, geo, ub, cb, smp, pl, lights, boxes, nFixed, free: free.length, cls, zn, mem, log, writeLights(f) { writeLights(f); fast.write(f); }, fast: Object.assign(fast, { maps: mapsOf(out.slim) }), out, signs, lightTex, irr, dispose() { fast.dispose(); for (const t of [...Object.values(out), signs, lightTex, ...irr]) t.destroy(); } };
}
