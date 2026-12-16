// BoulderPics: EfficientSAM-Ti im Hintergrund (Web Worker)
// Nachrichten: {type:'init'} -> {type:'loaded'}
//              {type:'encode', data(Uint8ClampedArray RGBA), w, h, job} -> {type:'encoded', job, ms}
//              {type:'decode', id, points:[[x,y,label],...]} -> {type:'mask', id, logits(Float32Array w*h), w, h, iou}
importScripts('ort.webgpu.min.js');   // WebGPU build, contains the CPU (wasm) backend too
const base = new URL('./', self.location.href).href;
ort.env.wasm.wasmPaths = base;
ort.env.wasm.numThreads = 1;
let enc = null, dec = null, emb = null, size = null, job = 0;

// model files (EfficientSAM-Ti, Apache-2.0), checked by size and SHA-256 before use
const MODELS = {
  enc: { file: 'efficientsam_ti_encoder.onnx', size: 24799761, sha: '84ed466ffcc5c1f8d08409bc34a23bb364ab2c15e402cb12d4335a42be0e0951' },
  dec: { file: 'efficientsam_ti_decoder.onnx', size: 16565728, sha: 'a62f8fa5ea080447c0689418d69e58f1e83e0b7adf9c142e2bd9bcc8045c0b11' }
};
async function fetchModel(part) {
  const M = MODELS[part], res = await fetch(base + M.file);
  if (!res.ok) throw new Error('Modell nicht gefunden: ' + M.file);
  const out = new Uint8Array(M.size); let got = 0;
  if (res.body) { const rd = res.body.getReader();
    for (;;) { const { done, value } = await rd.read(); if (done) break;
      if (got + value.length > M.size) throw new Error('Modell zu groß'); out.set(value, got); got += value.length;
      postMessage({ type: 'progress', part, got, total: M.size }); } }
  else { const b = new Uint8Array(await res.arrayBuffer()); if (b.length !== M.size) throw new Error('Modell unvollständig'); out.set(b); got = b.length }
  if (got !== M.size) throw new Error('Modell unvollständig');
  const h = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', out)), b => b.toString(16).padStart(2, '0')).join('');
  if (h !== M.sha) throw new Error('Modell beschädigt');
  return out;
}

let backend = 'cpu', encBytes = null;
const CPU = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
const GPU = { executionProviders: ['webgpu'], graphOptimizationLevel: 'all' };
async function init(d) {
  encBytes = await fetchModel('enc');
  // image analysis (the slow part) on the graphics chip when the device offers WebGPU; otherwise on the CPU
  let gpuOk = false;
  if (d.mode !== 'cpu') { try { gpuOk = !!(self.navigator && navigator.gpu && await navigator.gpu.requestAdapter()) } catch (e) { gpuOk = false } }
  if (gpuOk) { try { enc = await ort.InferenceSession.create(encBytes, GPU); backend = 'gpu' } catch (e) { enc = null } }
  if (!enc) { enc = await ort.InferenceSession.create(encBytes, CPU); backend = 'cpu' }
  dec = await ort.InferenceSession.create(await fetchModel('dec'), CPU);   // small and quick: stays on the CPU
  postMessage({ type: 'loaded', backend });
  if (backend === 'gpu' && d.verify) {
    let ok = false; try { ok = await selfTest() } catch (e) { ok = false }
    postMessage({ type: 'verified', ok });
    if (!ok) { await toCpu(); postMessage({ type: 'backend', backend }) }
  }
}
async function toCpu() { enc = await ort.InferenceSession.create(encBytes, CPU); backend = 'cpu' }
// once per device: the graphics chip must give the same result as the CPU
async function selfTest() {
  const w = 96, h = 64, n = w * h, x = new Float32Array(3 * n);
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) { const k = y * w + i;
    x[k] = (i / w); x[n + k] = (y / h); x[2 * n + k] = ((i * 7 + y * 3) % 17) / 17 }
  const t = new ort.Tensor('float32', x, [1, 3, h, w]);
  const g = await enc.run({ batched_images: t }); let a = g.image_embeddings;
  a = a.location && a.location !== 'cpu' ? await a.getData() : a.data;
  const cpu = await ort.InferenceSession.create(encBytes, CPU);
  const b = (await cpu.run({ batched_images: new ort.Tensor('float32', x, [1, 3, h, w]) })).image_embeddings.data;
  let ab = 0, aa = 0, bb = 0; for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i] }
  return ab / Math.sqrt(aa * bb) > 0.995;
}

async function encode(d) {
  const { data, w, h } = d, n = w * h, x = new Float32Array(3 * n);
  for (let i = 0, j = 0; i < n; i++, j += 4) { x[i] = data[j] / 255; x[n + i] = data[j + 1] / 255; x[2 * n + i] = data[j + 2] / 255 }
  const t = performance.now();
  let out;
  try { out = await enc.run({ batched_images: new ort.Tensor('float32', x, [1, 3, h, w]) }) }
  catch (err) {
    if (backend !== 'gpu') throw err;
    // graphics chip failed (driver, memory): fall back to the CPU for good
    await toCpu(); postMessage({ type: 'backend', backend });
    out = await enc.run({ batched_images: new ort.Tensor('float32', x, [1, 3, h, w]) });
  }
  emb = out.image_embeddings;
  if (emb.location && emb.location !== 'cpu') emb = new ort.Tensor('float32', await emb.getData(), emb.dims);
  size = [h, w];
  postMessage({ type: 'encoded', job: d.job, ms: Math.round(performance.now() - t), backend });
}

async function decode(d) {
  if (!emb) { postMessage({ type: 'mask', id: d.id, error: 'not-ready' }); return }
  const k = d.points.length, c = new Float32Array(2 * k), l = new Float32Array(k);
  d.points.forEach((p, i) => { c[2 * i] = p[0]; c[2 * i + 1] = p[1]; l[i] = p[2] });
  const out = await dec.run({
    image_embeddings: emb,
    batched_point_coords: new ort.Tensor('float32', c, [1, 1, k, 2]),
    batched_point_labels: new ort.Tensor('float32', l, [1, 1, k]),
    orig_im_size: new ort.Tensor('int64', BigInt64Array.from(size.map(BigInt)), [2])
  });
  const m = out.output_masks, iou = out.iou_predictions.data, [h, w] = size, n = h * w;
  let best = 0; for (let i = 1; i < iou.length; i++) if (iou[i] > iou[best]) best = i;
  const logits = m.data.slice(best * n, best * n + n);
  postMessage({ type: 'mask', id: d.id, logits, w, h, iou: iou[best] }, [logits.buffer]);
}

let chain = Promise.resolve();
onmessage = e => {
  const d = e.data;
  chain = chain.then(() => d.type === 'init' ? init(d) : d.type === 'encode' ? encode(d) : d.type === 'decode' ? decode(d) : null)
    .catch(err => postMessage({ type: 'error', id: d.id, message: String(err && err.message || err) }));
};
