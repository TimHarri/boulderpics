// BoulderPics: EfficientSAM-Ti im Hintergrund (Web Worker)
// Nachrichten: {type:'init'} -> {type:'loaded'}
//              {type:'encode', data(Uint8ClampedArray RGBA), w, h, job} -> {type:'encoded', job, ms}
//              {type:'decode', id, points:[[x,y,label],...]} -> {type:'mask', id, logits(Float32Array w*h), w, h, iou}
importScripts('ort.wasm.min.js');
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

async function init() {
  const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  enc = await ort.InferenceSession.create(await fetchModel('enc'), opt);
  dec = await ort.InferenceSession.create(await fetchModel('dec'), opt);
  postMessage({ type: 'loaded' });
}

async function encode(d) {
  const { data, w, h } = d, n = w * h, x = new Float32Array(3 * n);
  for (let i = 0, j = 0; i < n; i++, j += 4) { x[i] = data[j] / 255; x[n + i] = data[j + 1] / 255; x[2 * n + i] = data[j + 2] / 255 }
  const t = performance.now();
  const out = await enc.run({ batched_images: new ort.Tensor('float32', x, [1, 3, h, w]) });
  emb = out.image_embeddings; size = [h, w];
  postMessage({ type: 'encoded', job: d.job, ms: Math.round(performance.now() - t) });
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
  chain = chain.then(() => d.type === 'init' ? init() : d.type === 'encode' ? encode(d) : d.type === 'decode' ? decode(d) : null)
    .catch(err => postMessage({ type: 'error', id: d.id, message: String(err && err.message || err) }));
};
