// BoulderPics Rechenkern – Foto für die Bearbeitung vorbereiten: Farbwerte, Weißabgleich, neue Sitzung.
import { S, newSession, setSession } from './session.js';
import { app } from './state.js';
import { updateButtons } from './history.js';
import { newBoulder } from './tolerance.js';
import { buildStyle } from './styles.js';
import { render } from './render.js';
import { samCancelAll } from './ai.js';

// W × H pixels of the photo in working resolution (RGBA, drawn by the page exactly as before)
export function prepare(W, H, buf) {
  samCancelAll();
  setSession(newSession()); // everything belonging to the previous photo is dropped at once
  S.W = W;
  S.H = H;
  S.N = W * H;
  S.orig = new Uint8ClampedArray(buf);
  S.gray = new Uint8Array(S.N);
  // colour values with half precision (16 bit): halves the memory, accuracy is far more than enough
  // (lightness to about 0.03 of 100); older browsers without Float16Array use 32 bit
  const F = typeof Float16Array === 'function' ? Float16Array : Float32Array;
  S.Lc = new F(S.N);
  S.Ac = new F(S.N);
  S.Bc = new F(S.N);
  S.Pa = new F(S.N);
  S.Pb = new F(S.N);
  S.Cn = new F(S.N);
  S.label = new Int32Array(S.N);
  S.alpha = new Uint8Array(S.N);
  S.tmp = new Uint8Array(S.N);
  S.stamp = new Uint32Array(S.N);
  S.queue = new Int32Array(S.N);
  const { N, orig, gray, Lc, Ac, Bc, Pa, Pb, Cn } = S;
  const lin = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    lin[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  for (let i = 0, j = 0; i < N; i++, j += 4) {
    const R = orig[j],
      G = orig[j + 1],
      B = orig[j + 2];
    gray[i] = Math.round(0.299 * R + 0.587 * G + 0.114 * B);
    const r1 = lin[R],
      g1 = lin[G],
      b1 = lin[B];
    const fx = f((0.4124 * r1 + 0.3576 * g1 + 0.1805 * b1) / 0.95047),
      fy = f(0.2126 * r1 + 0.7152 * g1 + 0.0722 * b1),
      fz = f((0.0193 * r1 + 0.1192 * g1 + 0.9505 * b1) / 1.08883);
    Lc[i] = 116 * fy - 16;
    Ac[i] = 500 * (fx - fy);
    Bc[i] = 200 * (fy - fz);
  }
  // white balance: what does "grey" look like in this photo (warm hall lights tint the wall)?
  {
    const sa = [],
      sb = [];
    for (let i = 0; i < N; i += 7) {
      if (Lc[i] > 25 && Lc[i] < 92 && Math.hypot(Ac[i], Bc[i]) < 15) {
        sa.push(Ac[i]);
        sb.push(Bc[i]);
      }
    }
    const med = v => {
      v.sort((p, q) => p - q);
      return v.length ? v[v.length >> 1] : 0;
    };
    S.A0 = med(sa);
    S.B0 = med(sb);
    // Cn: how colourful a pixel is compared with the photo's grey; the colour comparison itself uses the raw values
    for (let i = 0; i < N; i++) {
      const Ld = Math.max(Lc[i], 20);
      Pa[i] = Ac[i] / Ld;
      Pb[i] = Bc[i] / Ld;
      Cn[i] = Math.hypot(Ac[i] - S.A0, Bc[i] - S.B0);
    }
  }
  S.idata = new ImageData(S.W, S.H);
  S.out = S.idata.data;
  S.gen = 0;
  S.nextId = 1;
  S.undoStack = [];
  S.redoStack = [];
  S.lastOp = null;
  newBoulder();
  S.lastSeed = null;
  S.seedOf = new Map();
  S.desc = new Map();
  S.foundIds = new Set();
  S.cO = S.cG = S.ringA = S.ringB = S.sV = S.sE = S.rowM = S.lastNeon = null;
  if (app.style) buildStyle();
  updateButtons();
  render(false);
}
