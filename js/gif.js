// BoulderPics – GIF mit Stil-Wechsel (freiwillig): holt das Bild in mehreren Stilen vom Rechenkern, setzt Ausschnitt, Format,
// Text und Logo zusammen und lässt das GIF im Hintergrund (gif-worker.js) erzeugen. Danach Vorschau mit Speichern/Teilen.
import { $, msg } from './dom.js';
import { P, call, hooks, upToDate } from './engine.js';
import { composeLayers, showPreview } from './compose.js';
import { deliver, shareBlob, canShareFiles, fileName } from './export.js';
import { log } from './log.js';

const KEY = 'bp-gif', FIELDS = ['gifStyles', 'gifMode', 'gifHold', 'gifSize'];
try {
  const o = JSON.parse(localStorage.getItem(KEY) || '{}');
  for (const k of FIELDS) if (o[k] != null && [...$(k).options].some(x => x.value === o[k])) $(k).value = o[k];
} catch (e) {}
for (const k of FIELDS) $(k).addEventListener('change', () => {
  try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(FIELDS.map(f => [f, $(f).value])))); } catch (e) {}
});

let working = false, result = null;
function encode(data, progress) {
  return new Promise((res, rej) => {
    const w = new Worker(new URL('./gif-worker.js', import.meta.url));
    const end = (f, v) => { w.terminate(); f(v); };   // frees all its memory
    w.onmessage = e => {
      if (e.data.p) progress(e.data.p);
      else if (e.data.error) end(rej, new Error(e.data.error));
      else end(res, e.data);
    };
    w.onerror = e => end(rej, new Error(e.message || 'GIF-Prozess konnte nicht starten'));
    w.postMessage(data, [...data.pics.map(p => p.buffer), ...(data.over ? [data.over.buffer] : [])]);
  });
}
$('gifMake').addEventListener('click', async () => {
  if (!P.N || working) return;
  working = true;
  const btn = $('gifMake'), src = P.src, t0 = performance.now();
  btn.disabled = true;
  btn.textContent = 'GIF wird erstellt …';
  try {
    for (let k = 0; k < 300 && !upToDate(); k++) await new Promise(r => setTimeout(r, 50));   // pending taps first
    const v = await call('variants', { styles: $('gifStyles').value.split(',').map(Number) });
    if (!v || src !== P.src) return;
    const pics = v.bufs.map(b => new ImageData(new Uint8ClampedArray(b), v.W, v.H));
    const layers = await composeLayers(pics, +$('gifSize').value);
    const r = await encode({ ...layers, mode: $('gifMode').value, hold: +$('gifHold').value }, p => {
      btn.textContent = `GIF wird erstellt … ${Math.round(p * 100)} %`;
    });
    if (src !== P.src) return;   // another photo was opened meanwhile
    const mb = (r.blob.size / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' MB';
    result = { b: r.blob, info: `${layers.w} × ${layers.h}, ${mb}` };
    log('Info', `GIF ${result.info}, ${r.frames} Einzelbilder, erstellt in ${Math.round(performance.now() - t0)} ms`);
    showPreview(r.blob, 'GIF ' + result.info, true);
  } catch (e) {
    console.error(e);
    msg('Das GIF konnte nicht erstellt werden – bitte eine kleinere Größe probieren.', true);
  } finally {
    working = false;
    btn.disabled = !P.N;
    btn.textContent = 'GIF erstellen';
  }
});
$('pvShare').hidden = !canShareFiles;
$('pvSave').addEventListener('click', () => {
  if (!result) return;
  deliver(result.b, fileName('gif'), result.info, false);
  $('pvInfo').textContent = `GIF ${result.info} – gespeichert`;
});
$('pvShare').addEventListener('click', async () => {
  if (result && await shareBlob(result.b, 'gif') === false) $('pvInfo').textContent = 'Teilen ging nicht – bitte „Speichern“ nutzen.';
});
hooks.frame.push(() => {
  if (!working) $('gifMake').disabled = !P.N;
});
