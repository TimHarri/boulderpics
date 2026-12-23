// BoulderPics Rechenkern – Bild in Originalauflösung: die Auswahl aus der Arbeitsauflösung wird weich auf das
// Originalfoto übertragen; Griff-Farben kommen aus den Originalpixeln, der Hintergrund wird dort neu grau gerechnet.
// Gerechnet wird in Streifen von 256 Zeilen: so braucht nur das fertige Bild selbst viel Speicher.
import { $ } from './dom.js';
import { S } from './session.js';
import { flushRender, renderPending, boostLut, boostRGB } from './render.js';

const STRIPE = 256;

function layer(rgba, w, h) {
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0);
  return c;
}

// bitmap: the original photo (already turned upright by the page), Wf × Hf: size to produce.
// Returns the finished picture as an ImageBitmap (handed over without copying).
export async function fullResBitmap(bitmap, Wf, Hf) {
  if (renderPending()) flushRender();   // selection mask and outline from a complete drawing
  const { W, H, N, alpha, olOv } = S;
  if (!N) return null;
  // layer 1 (working resolution): R = selection incl. soft edges, G = outline strength
  const useOl = !!olOv && +$('ol').value > 0, m = new Uint8ClampedArray(N * 4);
  for (let i = 0, j = 0; i < N; i++, j += 4) { m[j] = alpha[i]; m[j + 1] = useOl ? olOv[j + 3] : 0; m[j + 3] = 255; }
  const mc = layer(m, W, H);
  // layer 2: outline colour, pre-multiplied with its strength (so scaling doesn't bleed black into the line)
  let cc = null;
  if (useOl) {
    const cl = new Uint8ClampedArray(N * 4);
    for (let j = 0; j < N * 4; j += 4) { const w = olOv[j + 3] / 255; cl[j] = olOv[j] * w; cl[j + 1] = olOv[j + 1] * w; cl[j + 2] = olOv[j + 2] * w; cl[j + 3] = 255; }
    cc = layer(cl, W, H);
  }
  const F = new OffscreenCanvas(Wf, Hf), fctx = F.getContext('2d', { willReadFrequently: true });
  fctx.drawImage(bitmap, 0, 0, Wf, Hf);
  bitmap.close();
  // the small layers are scaled up stripe by stripe; a few extra rows above and below keep the stripes seamless
  const ky = Hf / H, pad = Math.ceil(3 * ky) + 2;
  const U = new OffscreenCanvas(Wf, STRIPE + 2 * pad), uctx = U.getContext('2d', { willReadFrequently: true });
  uctx.imageSmoothingEnabled = true;
  uctx.imageSmoothingQuality = 'high';
  const scaled = (src, top, uh, y0, h) => {
    uctx.clearRect(0, 0, Wf, U.height);
    uctx.drawImage(src, 0, top / ky, W, uh / ky, 0, 0, Wf, uh);
    return uctx.getImageData(0, y0 - top, Wf, h).data;
  };
  const k = +$('bg').value / 100, { lut, sat } = boostLut(+$('vb').value / 100), o = [0, 0, 0];
  for (let y0 = 0; y0 < Hf; y0 += STRIPE) {
    const h = Math.min(STRIPE, Hf - y0), top = Math.max(0, y0 - pad), uh = Math.min(Hf, y0 + h + pad) - top;
    const M = scaled(mc, top, uh, y0, h), C = cc ? scaled(cc, top, uh, y0, h) : null;
    const fd = fctx.getImageData(0, y0, Wf, h), P = fd.data;
    for (let j = 0, n = Wf * h * 4; j < n; j += 4) {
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
    fctx.putImageData(fd, 0, y0);
  }
  return F.transferToImageBitmap();
}
