// 軽い版のデータ: 灯の番号を 1〜255 に振り直し、4 つずつ RGBA 1 枚に詰めた絵と、どの種類も同じ形で持つ灯の表
import { rightOf, norm } from './scene.js';
import { IMAGES } from './signs.js';
const U = GPUBufferUsage, T = GPUTextureUsage;
export const fastLayout = dev => dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: 2, texture: { sampleType: 'uint', viewDimension: '2d-array' } }, { binding: 1, visibility: 2, texture: { sampleType: 'unfilterable-float' } }] });
// 灯 1 つ = 数 16 個。線と点の列も、絵 1 枚を貼った細い板として持つ。DOT・WHITE は看板の配列の最後に足した絵
export async function buildFast({ dev, src, opt, L, lights, nFixed, cls, main0, geo, pl }) {
  const pow = l => Math.max(...l.col) * l.half * l.size, keep = lights.map((_, i) => i).filter(i => cls[i * 4] >= 0).sort((a, b) => (b >= nFixed) - (a >= nFixed) || pow(lights[b]) - pow(lights[a])).slice(0, 255), n = keep.length, N = opt.fRes, layout = fastLayout(dev);
  const mk = (size, usage, data) => { const b = dev.createBuffer({ size, usage: usage | U.COPY_DST }); dev.queue.writeBuffer(b, 0, data); return b; };
  const ids = dev.createTexture({ size: [N, N, 6], format: 'rgba8uint', usage: T.RENDER_ATTACHMENT | T.TEXTURE_BINDING | T.COPY_SRC }), rec = dev.createTexture({ size: [5, 256], format: opt.fHalf ? 'rgba16float' : 'rgba32float', usage: T.TEXTURE_BINDING | T.COPY_DST });
  const write = gainOf => { const f = new Float32Array(5 * 4 * 256); keep.forEach((i, j) => {
    const l = lights[i], [g, id] = gainOf ? gainOf(l, i) : [1, l.id], line = l.kind < 2, ex = line ? l.dir : rightOf(l.dir), gap = 2 * l.half / Math.max(1, l.id), dots = l.kind === 0;
    const k = g * (dots ? Math.PI * l.size * l.size / (2 * l.size * gap) / DOT_MEAN : 1);   // 玉の列は、同じ太さの帯に対して玉が占める割合だけ明るい
    f.set([...l.c, dots ? 2 * IMAGES : l.kind === 3 ? id + IMAGES : 2 * IMAGES + 1, ...ex, l.half, ...(line ? [0, 0, 0] : l.dir), l.size, ...l.col.map(v => v * k), line ? -Math.max(1, dots ? l.id : 1) : 1, i, 0, 0, 0], (j + 1) * 20);
  }); dev.queue.writeTexture({ texture: rec }, opt.fHalf ? new Float16Array(f) : f, { bytesPerRow: opt.fHalf ? 40 : 80 }, [5, 256]); };
  write();
  const cb = mk(n * 16, U.STORAGE, Float32Array.from(keep.flatMap(i => [opt.fFree && i >= nFixed ? 9 : cls[i * 4], cls[i * 4 + 1], cls[i * 4 + 2], i]))), mod = dev.createShaderModule({ code: src.common + src.geo + src.fastbake }), pipe = await dev.createRenderPipelineAsync({ layout: pl(L.g0, L.cap, L.geo), vertex: { module: mod, entryPoint: 'vs' }, fragment: { module: mod, entryPoint: 'pack', targets: [{ format: 'rgba8uint' }] } });
  for (let f = 0; f < 6; f++) { const u = new ArrayBuffer(32); new Uint32Array(u).set([f, N, n, 0]); new Float32Array(u).set([opt.fTall, opt.fWide], 4); const b = dev.createBindGroup({ layout: L.cap, entries: [{ binding: 0, resource: { buffer: mk(32, U.UNIFORM, u) } }, { binding: 1, resource: { buffer: cb } }] }), e = dev.createCommandEncoder(), p = e.beginRenderPass({ colorAttachments: [{ view: ids.createView({ dimension: '2d', baseArrayLayer: f, arrayLayerCount: 1 }), loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(pipe); p.setBindGroup(0, main0); p.setBindGroup(1, b); p.setBindGroup(2, geo); p.draw(3); p.end(); dev.queue.submit([e.finish()]); await dev.queue.onSubmittedWorkDone(); }
  const group = dev.createBindGroup({ layout, entries: [{ binding: 0, resource: ids.createView({ dimension: '2d-array' }) }, { binding: 1, resource: rec.createView() }] });
  return { layout, group, write, ids, rec, keep, n, free: Math.min(8, lights.length - nFixed), mem: (N * N * 6 * 4 + 256 * 64) / 1048576, dispose() { ids.destroy(); rec.destroy(); } };
}
// 点の列の玉 1 つの絵 (丸) と、真っ白。看板の絵と同じミップの作り方で足す
export const DOT_MEAN = Math.PI / 4 * 0.36;
export const EXTRA = [c => { c.fillStyle = '#000'; c.fillRect(0, 0, 512, 512); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(256, 256, 0.18 * 512, 256, 0, 0, 7); c.fill(); }, c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 512, 512); }];
