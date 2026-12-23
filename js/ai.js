// BoulderPics – KI-Umrisserkennung (EfficientSAM-Ti im Web Worker) und Abgleich ihrer Umrisse mit der Griff-Farbe.
import { $ } from './dom.js';
import { S } from './session.js';
import { log } from './log.js';
import { d2, d2v, hueOf, mkSeed } from './colour.js';
import { regPixels, restamp } from './segment.js';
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
export function showAi() {
  const { N } = S;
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
  const { N } = S;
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
  const { W, H, N, orig } = S;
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
function samMask(x, y) {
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
function maskToReg(m, prevG) {
  const { W, H, stamp } = S;
  const {
    logits: L,
    w,
    h
  } = m;
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (L[y * w + x] > 0) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  if (x1 < 0) return null;
  const k = 1 / samScale;
  S.gen++;
  const g = S.gen;
  const X0 = Math.max(0, Math.floor((x0 - 1) * k)),
    X1 = Math.min(W - 1, Math.ceil((x1 + 2) * k)),
    Y0 = Math.max(0, Math.floor((y0 - 1) * k)),
    Y1 = Math.min(H - 1, Math.ceil((y1 + 2) * k));
  let n = 0,
    cov = 0,
    bx0 = W,
    by0 = H,
    bx1 = 0,
    by1 = 0;
  for (let Y = Y0; Y <= Y1; Y++) {
    const sy = Math.min(h - 1.001, Math.max(0, (Y + .5) * samScale - .5)),
      yi = sy | 0,
      fy = sy - yi;
    for (let X = X0; X <= X1; X++) {
      const sx = Math.min(w - 1.001, Math.max(0, (X + .5) * samScale - .5)),
        xi = sx | 0,
        fx = sx - xi,
        o = yi * w + xi;
      const v = (L[o] * (1 - fx) + L[o + 1] * fx) * (1 - fy) + (L[o + w] * (1 - fx) + L[o + w + 1] * fx) * fy;
      if (v > 0) {
        const i = Y * W + X;
        if (stamp[i] === prevG) cov++;
        stamp[i] = g;
        n++;
        if (X < bx0) bx0 = X;
        if (X > bx1) bx1 = X;
        if (Y < by0) by0 = Y;
        if (Y > by1) by1 = Y;
      }
    }
  }
  return n ? {
    count: n,
    x0: bx0,
    y0: by0,
    x1: bx1,
    y1: by1,
    g,
    cov
  } : null;
}
// typical colour of a region (median of its coloured pixels): used to tell neighbouring colours apart (red vs. pink)

function holdColour(mr, sc) {
  const { W, stamp } = S;
  if (!sc || !sc.c) return null;
  const P = [];
  for (let y = mr.y0; y <= mr.y1; y++) for (let x = mr.x0; x <= mr.x1; x++) {
    const i = y * W + x;
    if (stamp[i] === mr.g) P.push(i);
  }
  if (P.length < 40) return null;
  const C = i => Math.hypot(S.Ac[i] - S.A0, S.Bc[i] - S.B0);
  P.sort((p, q) => C(q) - C(p));
  const top = P.slice(0, Math.max(20, Math.round(P.length * 0.4)));
  const med = v => {
    v.sort((p, q) => p - q);
    return v[v.length >> 1];
  };
  const hc = mkSeed(med(top.map(i => S.Lc[i])), med(top.map(i => S.Ac[i])), med(top.map(i => S.Bc[i])));
  if (!hc.c) return null;
  let dh = Math.abs(hueOf(hc) - hueOf(sc));
  if (dh > 180) dh = 360 - dh;
  if (dh > 25) return null; // another colour (wall, neighbouring hold): don't use it
  if (d2v(hc.L, hc.a, hc.b, sc) < 9) return null; // practically the same colour as the tap
  return hc;
}
// combine: model outline + colour region. Accept the outline only if it covers the colour region and keeps the hold's colour.
export async function refineWithAI(reg, px, py, seeds, tol) {
  if (samState !== 'ready') return reg;
  const ss = S,
    cPix = regPixels(reg),
    sm = await samMask(px, py);
  if (ss !== S) return reg; // a new photo was loaded while the model was working: leave the new one alone
  if (!sm) return restamp(cPix);
  const mr = maskToReg(sm, reg.g);
  const fail = () => restamp(cPix);
  if (!mr || mr.count > S.N * 0.05 || mr.cov < cPix.length * 0.5 || mr.count > cPix.length * 12 + S.N * 0.0006) return fail();
  // much bigger than the colour area (chalk or a highlight was tapped): only if the outline really has the hold's colour
  const big = mr.count > cPix.length * 5 + S.N * 0.0006;
  // the tapped spot may be chalk or a highlight: the hold's main colour is the strongest typical colour inside the outline
  const hc = holdColour(mr, seeds[0]),
    sx = hc ? seeds.concat(hc) : seeds;
  const lim = (tol * 2.2) ** 2;
  let fit = 0;
  for (let y = mr.y0; y <= mr.y1; y++) for (let x = mr.x0; x <= mr.x1; x++) {
    const i = y * S.W + x;
    if (S.stamp[i] !== mr.g) continue;
    for (const s of sx) if (d2(i, s) <= lim) {
      fit++;
      break;
    }
  }
  if (fit < mr.count * (big ? 0.75 : 0.4)) return fail();
  mr.hc = hc;
  for (const i of cPix) if (S.stamp[i] !== mr.g) {
    S.stamp[i] = mr.g;
    mr.count++;
    const x = i % S.W,
      y = i / S.W | 0;
    if (x < mr.x0) mr.x0 = x;
    if (x > mr.x1) mr.x1 = x;
    if (y < mr.y0) mr.y0 = y;
    if (y > mr.y1) mr.y1 = y;
  }
  mr.ai = true;
  return mr;
}
// the first tap of a boulder decides its colour; the tolerance last used for that colour is suggested
