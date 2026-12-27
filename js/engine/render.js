// BoulderPics – Bild aus Foto, Auswahl, Stil und Einstellungen zusammensetzen; fertiges JPG im Hintergrund vorbereiten.
import { $, post, seq } from './dom.js';
import { S } from './session.js';
import { app } from './state.js';
import { blur } from './filters.js';
import { neonColor, synLUT } from './styles.js';
import { queueIdle } from './actions.js';

export const QUAL = 0.92;
// hand the finished picture to the page (a copy, so drawing the next one can start at once)
const spare = [];   // picture buffers the page has handed back
export function giveBack(buf) {
  if (spare.length < 2) spare.push(buf);
}
// how long drawing takes, per kind (for the log: shows how fast the phone is)
let T0 = 0;
const stats = {};
export function takeStats() {
  const r = { ...stats };
  for (const k in stats) delete stats[k];
  return r;
}
// on: draw without showing it on the page (used to make the pictures of a GIF)
export const hidden = { on: false };
function postFrame(fast) {
  if (hidden.on) {
    T0 = 0;
    return;
  }
  if (T0) {
    const k = fast ? 'Pinsel' : app.showOrig ? 'Original' : app.style === 1 ? 'Comic' : app.style === 2 ? 'Synthwave' : +$('ol').value > 0 ? 'mit Umriss' : 'normal';
    const ms = performance.now() - T0, s = stats[k] || (stats[k] = { n: 0, sum: 0, max: 0 });
    s.n++; s.sum += ms; s.max = Math.max(s.max, ms);
    T0 = 0;
  }
  let buf = spare.pop();
  while (buf && buf.byteLength !== S.out.byteLength) buf = spare.pop();
  if (buf) new Uint8ClampedArray(buf).set(S.out);else buf = S.out.slice().buffer;
  post({ t: 'frame', buf, W: S.W, H: S.H, fast: !!fast, upto: seq.last, idle: queueIdle() && !app.stroke }, [buf]);
}
export function render(fast) {
  T0 = performance.now();
  const { W, H, N, orig, gray, label, alpha, idata, out } = S;
  if (!N) return;
  if (app.showOrig) {
    out.set(orig);
    postFrame(fast);
    return;
  }
  for (let i = 0; i < N; i++) alpha[i] = label[i] ? 255 : 0;
  const cm = app.style === 1 && S.cO,
    sy = app.style === 2 && S.sV,
    src = cm ? S.cO : orig,
    gsrc = cm ? S.cG : gray;
  // comic: a bold black outline around the selected holds; synthwave: a neon line plus a soft halo
  let ro = 0;
  if ((cm || sy) && !fast) {
    ro = Math.max(3, Math.round(Math.max(W, H) / 300));
    S.ringA.set(alpha);
    blur(S.ringA, ro);
    if (sy) {
      S.ringB.set(alpha);
      blur(S.ringB, ro * 5);
      S.lastNeon = neonColor();
    }
  }
  const neon = S.lastNeon || [255, 42, 140],
    lut2 = sy ? synLUT(neon) : null;
  // optional outline in each hold's own colour (normal style only; Comic and Synthwave draw their own outlines)
  const olv = !fast && app.style === 0 ? +$('ol').value : 0;
  if (!fast && !olv && S.olA) S.olA = S.olR = S.olG = S.olB = S.olOv = null;   // outline off: free its layers
  let olr = 0;
  if (olv) {
    olr = Math.max(2, Math.round(Math.max(W, H) / 750 * [0, 1, 1.6, 2.3][olv]));
    if (!S.olA || S.olA.length !== N) {
      S.olA = new Uint8Array(N);
      S.olR = new Uint8Array(N);
      S.olG = new Uint8Array(N);
      S.olB = new Uint8Array(N);
    }
    const { olA, olR, olG, olB } = S;
    for (let i = 0, j = 0; i < N; i++, j += 4) {
      if (label[i]) {
        olA[i] = 255;
        olR[i] = orig[j];
        olG[i] = orig[j + 1];
        olB[i] = orig[j + 2];
      } else olA[i] = olR[i] = olG[i] = olB[i] = 0;
    }
    blur(olA, olr);
    blur(olR, olr);
    blur(olG, olr);
    blur(olB, olr);
  }
  const fe = fast ? 0 : +$('fe').value;
  if (fe) blur(alpha, fe);
  const k = +$('bg').value / 100,
    vb = app.style === 2 && S.sV ? Math.max(0.5, +$('vb').value / 100) : +$('vb').value / 100;
  const { lut, sat } = boostLut(vb), o3 = [0, 0, 0];
  const {
      ringA,
      ringB,
      sV,
      sE,
      rowM
    } = S,
    {
      olA,
      olR,
      olG,
      olB
    } = S;
  let r, gg, b;
  for (let i = 0, j = 0; i < N; i++, j += 4) {
    const a = alpha[i];
    let g0, g1, g2;
    if (sy) {
      const v = sV[i] * 3,
        m = rowM[i / W | 0],
        e = sE[i] / 255,
        T = lut2.T,
        B = lut2.B;
      g0 = (255 - (255 - (T[v] + (B[v] - T[v]) * m)) * (1 - 0.176 * e)) * k;
      g1 = (255 - (255 - (T[v + 1] + (B[v + 1] - T[v + 1]) * m)) * (1 - 0.886 * e)) * k;
      g2 = (255 - (255 - (T[v + 2] + (B[v + 2] - T[v + 2]) * m)) * (1 - 0.902 * e)) * k;
    } else g0 = g1 = g2 = gsrc[i] * k;
    if (ro && !label[i]) {
      if (cm) {
        if (ringA[i]) {
          const ik = Math.max(0, 1 - ringA[i] / 40);
          g0 *= ik;
          g1 *= ik;
          g2 *= ik;
        }
      } else if (ringB[i]) {
        const core = Math.min(1, Math.max(0, (ringA[i] - 20) / 45)),
          h = ringB[i] / 255,
          amt = Math.min(1, core + h * h * 3 + h * 0.9);
        g0 = 255 - (255 - g0) * (1 - neon[0] / 255 * amt);
        g1 = 255 - (255 - g1) * (1 - neon[1] / 255 * amt);
        g2 = 255 - (255 - g2) * (1 - neon[2] / 255 * amt);
        if (core > 0.6) {
          const w = (core - 0.6) * 1.2;
          g0 += (255 - g0) * w;
          g1 += (255 - g1) * w;
          g2 += (255 - g2) * w;
        }
      }
    }
    if (a === 0) {
      out[j] = g0;
      out[j + 1] = g1;
      out[j + 2] = g2;
      out[j + 3] = 255;
      continue;
    }
    r = src[j];
    gg = src[j + 1];
    b = src[j + 2];
    if (lut) {
      boostRGB(r, gg, b, lut, sat, o3);
      r = o3[0];
      gg = o3[1];
      b = o3[2];
    }
    if (a === 255) {
      out[j] = r;
      out[j + 1] = gg;
      out[j + 2] = b;
    } else {
      const t = a / 255,
        u = 1 - t;
      out[j] = r * t + g0 * u;
      out[j + 1] = gg * t + g1 * u;
      out[j + 2] = b * t + g2 * u;
    }
    out[j + 3] = 255;
  }
  if (olr) {
    // line just outside the hold; colour = average of the hold pixels next to it, a bit brighter and more saturated
    const op = [0, 0.7, 0.82, 0.95][olv];
    // the line is also kept as its own layer (colour + strength) for saving in original resolution
    if (!S.olOv || S.olOv.length !== N * 4) S.olOv = new Uint8ClampedArray(N * 4);else S.olOv.fill(0);
    const ov = S.olOv;
    for (let i = 0, j = 0; i < N; i++, j += 4) {
      const a = olA[i];
      if (a < 10 || label[i]) continue;
      const w = Math.min(1, (a - 10) / 50) * op,
        f = 255 / a;
      let r = olR[i] * f,
        g = olG[i] * f,
        b = olB[i] * f;
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      r = y + (r - y) * 1.35;
      g = y + (g - y) * 1.35;
      b = y + (b - y) * 1.35;
      out[j] += (r - out[j]) * w;
      out[j + 1] += (g - out[j + 1]) * w;
      out[j + 2] += (b - out[j + 2]) * w;
      ov[j] = r;
      ov[j + 1] = g;
      ov[j + 2] = b;
      ov[j + 3] = w * 255;
    }
  }
  postFrame(fast);
}
// "Farben verstärken": dark holds get a little lighter (gamma on brightness), all holds more saturated;
// the boost is limited per pixel so no channel clips and the hue stays the same
export function boostLut(vb) {
  if (!vb) return { lut: null, sat: 1 };
  const lut = new Float32Array(256), gm = 1 - 0.3 * vb;
  for (let v = 0; v < 256; v++) lut[v] = 255 * Math.pow(v / 255, gm);
  return { lut, sat: 1 + 0.9 * vb };
}
export function boostRGB(r, g, b, lut, sat, o) {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  if (y <= 0.5) { o[0] = r; o[1] = g; o[2] = b; return; }
  const yi = y | 0, y2 = lut[yi] + (lut[Math.min(255, yi + 1)] - lut[yi]) * (y - yi), m = y2 / y;
  let f = sat;
  const dr = r * m - y2, dg = g * m - y2, db = b * m - y2;
  if (dr > 0.01) f = Math.min(f, (255 - y2) / dr); else if (dr < -0.01) f = Math.min(f, y2 / -dr);
  if (dg > 0.01) f = Math.min(f, (255 - y2) / dg); else if (dg < -0.01) f = Math.min(f, y2 / -dg);
  if (db > 0.01) f = Math.min(f, (255 - y2) / db); else if (db < -0.01) f = Math.min(f, y2 / -db);
  o[0] = y2 + dr * f; o[1] = y2 + dg * f; o[2] = y2 + db * f;
}
let rq = 0,
  rqFast = false;
// a frame is still waiting to be drawn?
export function renderPending() {
  return !!rq;
}
// draw now instead of waiting for the next frame
export function flushRender() {
  if (rq) {
    clearTimeout(rq);
    rq = 0;
  }
  render(false);
}
// no picture on its way: tell the page how far the engine is (otherwise the next picture carries this)
export function tick() {
  if (!rq) post({ t: 'tick', upto: seq.last, idle: queueIdle() && !app.stroke });
}
// draw soon: requests that arrive together (e.g. several brush moves) are drawn once
export function req(fast) {
  rqFast = fast;
  if (!rq) rq = setTimeout(() => {
    rq = 0;
    render(rqFast);
  }, 0);
}
