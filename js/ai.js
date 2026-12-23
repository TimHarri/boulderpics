// BoulderPics – KI-Umrisserkennung (EfficientSAM-Ti im eigenen Web Worker): laden, Foto analysieren, Umrisse liefern.
// Den Abgleich der Umrisse mit der Griff-Farbe macht der Rechenkern (js/engine/ai.js).
import { $ } from './dom.js';
import { P, send, hooks } from './engine.js';
import { saveSettings } from './settings.js';
import { log } from './log.js';
export let samBackend = '',
  sam = null,
  samState = 'off',
  samJob = 0,
  samScale = 1,
  samId = 0,
  aiProg = {
    enc: 0,
    dec: 0
  };
const samCb = new Map();
let toldEngine = '';
export function showAi() {
  const { N } = P;
  // the engine needs to know whether outlines can be asked for
  if (samState !== toldEngine) {
    toldEngine = samState;
    send('samState', { v: samState }, [], true);
  }
  const e = $('aist');
  if (samState === 'off' || !N && samState !== 'loading') {
    e.hidden = true;
    return;
  }
  e.hidden = false;
  e.classList.toggle('ok', samState === 'ready');
  e.textContent = samState === 'loading' ? `KI lädt ${Math.round((aiProg.enc * 25 + aiProg.dec * 17) / 42 * 100)} %` : samState === 'checking' ? 'KI prüft Grafikchip …' : samState === 'encoding' ? 'KI analysiert …' : samState === 'ready' ? samBackend === 'gpu' ? 'KI bereit (GPU)' : 'KI bereit' : samState === 'failed' ? 'KI nicht verfügbar' : 'KI';
}
Object.defineProperty(window, '__samState', {
  get: () => samState
});
export function samStart() {
  if (sam || !$('aion').checked) return;
  try {
    sam = new Worker('sam-worker.js');
  } catch (e) {
    sam = null;
    samState = 'failed';
    showAi();
    return;
  }
  samState = 'loading';
  sam.onmessage = onSam;
  sam.onerror = e => {
    log('Fehler', 'KI-Hintergrundprozess: ' + (e && e.message || 'unbekannter Fehler'));
    samState = 'failed';
    showAi();
  };
  let g = '';
  try {
    g = localStorage.getItem('bp-gpu') || '';
  } catch (e) {}
  samVerify = g !== 'ok';
  sam.postMessage({
    type: 'init',
    mode: g === 'bad' ? 'cpu' : 'auto',
    verify: samVerify
  });
  showAi();
}
// graphics chip watchdog: if it hangs, switch to the CPU for good
let samWd = 0,
  samVerify = false;
function gpuWatch(ms) {
  clearTimeout(samWd);
  samWd = setTimeout(() => {
    log('Warnung', `Grafikchip reagiert nicht (${ms / 1000} s) – KI wechselt dauerhaft auf den Prozessor`);
    try {
      localStorage.setItem('bp-gpu', 'bad');
    } catch (e) {}
    samStop();
    samStart();
  }, ms);
}
export function samStop() {
  clearTimeout(samWd);
  if (sam) sam.terminate();
  sam = null;
  samState = 'off';
  for (const cb of samCb.values()) cb(null);
  samCb.clear();
  showAi();
}
function onSam(e) {
  const { N } = P;
  const d = e.data;
  if (d.type === 'progress') {
    aiProg[d.part] = d.got / d.total;
    showAi();
    return;
  }
  if (d.type === 'loaded' || d.type === 'backend') {
    samBackend = d.backend || samBackend;
    if (d.type === 'loaded') {
      log('Info', 'KI geladen, rechnet auf ' + (samBackend === 'gpu' ? 'dem Grafikchip' : 'dem Prozessor'));
      samState = 'idle';
      if (samBackend === 'gpu' && samVerify) {
        samState = 'checking';
        gpuWatch(150000);
      } else if (N) samEncode();
    } else clearTimeout(samWd);
    showAi();
    return;
  }
  if (d.type === 'verified') {
    clearTimeout(samWd);
    log(d.ok ? 'Info' : 'Warnung', d.ok ? 'Grafikchip-Selbsttest bestanden' : 'Grafikchip rechnet falsch – KI nutzt künftig den Prozessor');
    try {
      localStorage.setItem('bp-gpu', d.ok ? 'ok' : 'bad');
    } catch (e) {}
    samVerify = false;
    samState = 'idle';
    if (N) samEncode();
    showAi();
    return;
  }
  if (d.type === 'encoded') {
    clearTimeout(samWd);
    samBackend = d.backend || samBackend;
    if (d.job === samJob) {
      samState = 'ready';
      window.__samMs = d.ms;
      log('Info', `KI-Analyse fertig in ${(d.ms / 1000).toFixed(1)} s (${samBackend === 'gpu' ? 'Grafikchip' : 'Prozessor'})`);
    }
    showAi();
    return;
  }
  if (d.type === 'mask' || d.id) {
    const cb = samCb.get(d.id);
    samCb.delete(d.id);
    if (cb) cb(d.type === 'mask' && !d.error ? d : null);
    return;
  }
  if (d.type === 'error') {
    log('Fehler', 'KI: ' + (d.message || d.error || 'Fehler im Hintergrundprozess'));
    samState = 'failed';
    showAi();
  }
}
export function samEncode() {
  const { W, H, N, orig } = P;
  if (!sam || samState === 'loading' || samState === 'checking' || samState === 'failed' || !N) return;
  samJob++;
  samState = 'encoding';
  const s = Math.min(1, 1024 / Math.max(W, H)),
    w = Math.round(W * s),
    h = Math.round(H * s);
  samScale = s;
  const a = document.createElement('canvas');
  a.width = W;
  a.height = H;
  a.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(orig), W, H), 0, 0);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  x.drawImage(a, 0, 0, w, h);
  const data = x.getImageData(0, 0, w, h).data;
  sam.postMessage({
    type: 'encode',
    data,
    w,
    h,
    job: samJob
  }, [data.buffer]);
  if (samBackend === 'gpu') gpuWatch(60000);
  showAi();
}
export function samMask(x, y) {
  return new Promise(res => {
    if (samState !== 'ready') return res(null);
    const id = ++samId;
    samCb.set(id, res);
    sam.postMessage({
      type: 'decode',
      id,
      points: [[(x + .5) * samScale - .5, (y + .5) * samScale - .5, 1]]
    });
  });
} // model mask (low resolution) -> region in the working image; counts how much of region prevG it covers
$('aion').addEventListener('change', () => {
  saveSettings();
  if ($('aion').checked) samStart();else samStop();
});
// the engine asks for an outline at an image point
hooks.samMask = async (x, y) => {
  const sm = await samMask(x, y);
  return sm ? { logits: sm.logits, w: sm.w, h: sm.h, scale: samScale } : null;
};
