// BoulderPics – Speichern in Originalauflösung: die Auswahl aus der Arbeitsauflösung wird weich auf das Originalfoto
// übertragen; Griff-Farben kommen aus den Originalpixeln, der Hintergrund wird dort neu grau gerechnet.
import { $ } from './dom.js';
import { S } from './session.js';
import { app } from './state.js';
import { QUAL, flushRender, renderPending, boostLut, boostRGB } from './render.js';

// upper limit for the long side: keeps memory use safe on phones (a 12-MP photo, 4000 × 3000, fits completely)
export const MAXFULL = 4096;

// size the saved picture would have (null: no gain over the working resolution, or not possible)
export function fullSize() {
  if (!S.src || app.style !== 0) return null;
  const sc = Math.min(1, MAXFULL / Math.max(S.srcW, S.srcH));
  const w = Math.round(S.srcW * sc), h = Math.round(S.srcH * sc);
  return w > S.W * 1.05 ? { w, h } : null;
}

function decode(blob) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(blob), img = new Image();
    img.onload = () => { URL.revokeObjectURL(u); res(img); };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Foto konnte nicht neu gelesen werden')); };
    img.src = u;
  });
}

// draw a small RGBA layer onto a big canvas with smooth (high-quality) scaling and read it back
function upscale(rgba, w, h, U, uctx) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0);
  uctx.clearRect(0, 0, U.width, U.height);
  uctx.imageSmoothingEnabled = true;
  uctx.imageSmoothingQuality = 'high';
  uctx.drawImage(c, 0, 0, U.width, U.height);
  c.width = c.height = 0;
  return uctx.getImageData(0, 0, U.width, U.height).data;
}

// the finished picture in original resolution as JPG (null: not possible or no gain -> caller saves normally)
export async function fullResBlob() {
  const ss = S, size = fullSize();
  if (!size) return null;
  if (renderPending()) flushRender();   // selection mask and outline from a complete drawing
  const { W, H, N, alpha, label, olOv } = ss;
  const { w: Wf, h: Hf } = size;
  // layer 1 (working resolution): R = selection incl. soft edges, G = outline strength
  const m = new Uint8ClampedArray(N * 4), useOl = !!olOv && +$('ol').value > 0;
  for (let i = 0, j = 0; i < N; i++, j += 4) { m[j] = alpha[i]; m[j + 1] = useOl ? olOv[j + 3] : 0; m[j + 3] = 255; }
  // layer 2: outline colour, pre-multiplied with its strength (so scaling doesn't bleed black into the line)
  let cl = null;
  if (useOl) {
    cl = new Uint8ClampedArray(N * 4);
    for (let j = 0; j < N * 4; j += 4) { const w = olOv[j + 3] / 255; cl[j] = olOv[j] * w; cl[j + 1] = olOv[j + 1] * w; cl[j + 2] = olOv[j + 2] * w; cl[j + 3] = 255; }
  }
  const img = await decode(ss.src);
  if (ss !== S) return null;   // another photo was loaded meanwhile
  const F = document.createElement('canvas'); F.width = Wf; F.height = Hf;
  const fctx = F.getContext('2d', { willReadFrequently: true });
  const U = document.createElement('canvas'); U.width = Wf; U.height = Hf;
  const uctx = U.getContext('2d', { willReadFrequently: true });
  try {
    const M = upscale(m, W, H, U, uctx);
    const C = cl ? upscale(cl, W, H, U, uctx) : null;
    U.width = U.height = 0;
    fctx.drawImage(img, 0, 0, Wf, Hf);
    const fd = fctx.getImageData(0, 0, Wf, Hf), P = fd.data;
    const k = +$('bg').value / 100, { lut, sat } = boostLut(+$('vb').value / 100), o = [0, 0, 0];
    for (let j = 0, n = Wf * Hf * 4; j < n; j += 4) {
      let r = P[j], g = P[j + 1], b = P[j + 2];
      const bg = Math.round(0.299 * r + 0.587 * g + 0.114 * b) * k;
      const a = M[j] / 255;
      if (a > 0) {
        if (lut) { boostRGB(r, g, b, lut, sat, o); r = o[0]; g = o[1]; b = o[2]; }
        r = r * a + bg * (1 - a); g = g * a + bg * (1 - a); b = b * a + bg * (1 - a);
      } else r = g = b = bg;
      if (C) {
        const w = M[j + 1] / 255;
        if (w > 0.004) { r += (C[j] / w - r) * w; g += (C[j + 1] / w - g) * w; b += (C[j + 2] / w - b) * w; }
      }
      P[j] = r; P[j + 1] = g; P[j + 2] = b; P[j + 3] = 255;
    }
    fctx.putImageData(fd, 0, 0);
    const blob = await new Promise(res => F.toBlob(res, 'image/jpeg', QUAL));
    return blob ? { blob, w: Wf, h: Hf } : null;
  } finally {
    F.width = F.height = 0;   // give the memory back right away
  }
}
