// BoulderPics Rechenkern – Speichern in Originalauflösung: die Auswahl aus der Arbeitsauflösung wird weich auf das
// Originalfoto übertragen; Griff-Farben kommen aus den Originalpixeln, der Hintergrund wird dort neu grau gerechnet.
import { $ } from './dom.js';
import { S } from './session.js';
import { QUAL, flushRender, renderPending, boostLut, boostRGB } from './render.js';

// draw a small RGBA layer onto the big canvas with smooth (high-quality) scaling and read it back
function upscale(rgba, w, h, U, uctx) {
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0);
  uctx.clearRect(0, 0, U.width, U.height);
  uctx.imageSmoothingEnabled = true;
  uctx.imageSmoothingQuality = 'high';
  uctx.drawImage(c, 0, 0, U.width, U.height);
  return uctx.getImageData(0, 0, U.width, U.height).data;
}

// bitmap: the original photo (already turned upright by the page), Wf × Hf: size to save
export async function fullResBlob(bitmap, Wf, Hf) {
  if (renderPending()) flushRender();   // selection mask and outline from a complete drawing
  const { W, H, N, alpha, olOv } = S;
  if (!N) return null;
  // layer 1 (working resolution): R = selection incl. soft edges, G = outline strength
  const m = new Uint8ClampedArray(N * 4), useOl = !!olOv && +$('ol').value > 0;
  for (let i = 0, j = 0; i < N; i++, j += 4) { m[j] = alpha[i]; m[j + 1] = useOl ? olOv[j + 3] : 0; m[j + 3] = 255; }
  // layer 2: outline colour, pre-multiplied with its strength (so scaling doesn't bleed black into the line)
  let cl = null;
  if (useOl) {
    cl = new Uint8ClampedArray(N * 4);
    for (let j = 0; j < N * 4; j += 4) { const w = olOv[j + 3] / 255; cl[j] = olOv[j] * w; cl[j + 1] = olOv[j + 1] * w; cl[j + 2] = olOv[j + 2] * w; cl[j + 3] = 255; }
  }
  const U = new OffscreenCanvas(Wf, Hf), uctx = U.getContext('2d', { willReadFrequently: true });
  const M = upscale(m, W, H, U, uctx);
  const C = cl ? upscale(cl, W, H, U, uctx) : null;
  U.width = U.height = 1;
  const F = new OffscreenCanvas(Wf, Hf), fctx = F.getContext('2d', { willReadFrequently: true });
  fctx.drawImage(bitmap, 0, 0, Wf, Hf);
  bitmap.close();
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
  const blob = await F.convertToBlob({ type: 'image/jpeg', quality: QUAL });
  F.width = F.height = 1;   // give the memory back right away
  return blob;
}
