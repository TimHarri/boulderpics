// BoulderPics – Bildstile Comic und Synthwave.
import { S } from './session.js';
import { app } from './state.js';
import { gauss } from './filters.js';

const F16 = typeof Float16Array === 'function' ? Float16Array : Float32Array;

// Comic: smoothed colours with a few flat brightness steps (cel shading) plus black ink lines from a difference of
// two blurs (XDoG). Computed once per photo; the selection is drawn on top of it in render().
function buildComic() {
  const { W, H, N, orig, gray } = S;
  const sc = Math.max(1, Math.round(Math.max(W, H) / 1000)),
    t = new Float32Array(N);
  // smoothed colours with half precision (plenty for 0…255); the two layers for the ink lines stay exact
  const R = new F16(N),
    G = new F16(N),
    B = new F16(N),
    Y1 = new Float32Array(N),
    Y2 = new Float32Array(N),
    Y3 = new F16(N);
  for (let i = 0, j = 0; i < N; i++, j += 4) {
    R[i] = orig[j];
    G[i] = orig[j + 1];
    B[i] = orig[j + 2];
    Y1[i] = Y2[i] = Y3[i] = gray[i];
  }
  const rc = sc;
  gauss(R, rc, t);
  gauss(G, rc, t);
  gauss(B, rc, t);
  const r1 = Math.max(1, Math.round(0.7 * sc));
  gauss(Y1, r1, t);
  gauss(Y2, r1 + sc, t);
  gauss(Y3, 3 * sc, t); // Y3: calmer wall areas
  const cO = S.cO = new Uint8ClampedArray(N * 4);
  const cG = S.cG = new Uint8Array(N);
  const LV = 5,
    step = 255 / LV;
  const q = y => {
    const k = y / step,
      f = Math.floor(k),
      fr = k - f;
    return (f + (fr < 0.42 ? 0 : fr > 0.58 ? 1 : (fr - 0.42) / 0.16)) * step + step * 0.15;
  }; // soft steps, no jaggies
  for (let i = 0, j = 0; i < N; i++, j += 4) {
    // ink: dark where the narrow blur is darker than the wide one (edges, outlines, deep shadows)
    const D = Y1[i] - Y2[i],
      ink = D > -3.5 ? 1 : D < -8.5 ? 0 : 1 - (-3.5 - D) / 5;
    const y = 0.299 * R[i] + 0.587 * G[i] + 0.114 * B[i];
    const yq = Math.min(255, q(y));
    cG[i] = Math.min(255, q(Y3[i])) * ink;
    if (y > 0.5) {
      let m = yq / y,
        f = 1.35;
      const dr = R[i] * m - yq,
        dg = G[i] * m - yq,
        db = B[i] * m - yq;
      if (dr > 0.01) f = Math.min(f, (255 - yq) / dr);else if (dr < -0.01) f = Math.min(f, yq / -dr);
      if (dg > 0.01) f = Math.min(f, (255 - yq) / dg);else if (dg < -0.01) f = Math.min(f, yq / -dg);
      if (db > 0.01) f = Math.min(f, (255 - yq) / db);else if (db < -0.01) f = Math.min(f, yq / -db);
      cO[j] = (yq + dr * f) * ink;
      cO[j + 1] = (yq + dg * f) * ink;
      cO[j + 2] = (yq + db * f) * ink;
    }
    cO[j + 3] = 255;
  }
  S.ringA = new Uint8Array(N);
}
// wall: dark violet/blue gradient (cooler at the top, pinker at the bottom) from the photo's brightness,
// its contours as cyan neon lines with glow. The holds keep their real colours and get a neon halo in render().
function buildSynth() {
  const { W, H, N, gray } = S;
  const sc = Math.max(1, Math.round(Math.max(W, H) / 1000)),
    t = new Float32Array(N),
    Y = new Float32Array(N),   // exact: the neon lines come from its gradient
    E = new F16(N);
  for (let i = 0; i < N; i++) Y[i] = gray[i];
  gauss(Y, 2 * sc, t);
  // contrast stretch between the 2 % and 98 % brightness
  const hist = new Uint32Array(256);
  for (let i = 0; i < N; i++) hist[Y[i] | 0]++;
  let lo = 0,
    hi = 255,
    acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc < N * 0.02) lo = v;
    if (acc < N * 0.98) hi = v;
  }
  hi = Math.max(hi, lo + 20);
  // edges: gradient of the smoothed brightness
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    const gx = Y[i + 1] - Y[i - 1],
      gy = Y[i + W] - Y[i - W];
    E[i] = Math.min(1, Math.max(0, (Math.hypot(gx, gy) * sc - 10) / 18));
  }
  const G = E.slice();
  gauss(G, 2 * sc, t);
  // store brightness step and edge strength; the colours are chosen in render() to suit the selected holds
  const sV = S.sV = new Uint8Array(N);
  const sE = S.sE = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    let v = (Y[i] - lo) / (hi - lo);
    v = Math.min(1, Math.max(0, v));
    sV[i] = Math.round(Math.pow(v, 1.7) * 0.62 * 255);
    sE[i] = Math.round(Math.min(0.5, E[i] * 0.38 + G[i] * 0.45) * 255);
  }
  const rowM = S.rowM = new Float32Array(H);
  for (let y = 0; y < H; y++) {
    const m = y / (H - 1);
    rowM[y] = m * m * (3 - 2 * m);
  }
  S.ringA = new Uint8Array(N);
  S.ringB = new Uint8Array(N);
}
export function buildStyle() {
  if (app.style === 1 && !S.cO) buildComic();
  if (app.style === 2 && !S.sV) buildSynth();
}
// two looks: violet/pink (classic) and, for violet/pink holds that would vanish in it, night blue
const SYN = {
  warm: {
    top: [[8, 3, 30], [26, 10, 74], [70, 26, 140], [140, 70, 210]],
    bot: [[16, 2, 26], [58, 7, 80], [150, 26, 120], [255, 90, 160]]
  },
  cool: {
    top: [[2, 6, 22], [6, 20, 58], [16, 52, 118], [40, 120, 200]],
    bot: [[3, 8, 30], [10, 30, 84], [24, 70, 150], [60, 150, 230]]
  }
};
export function synLUT(neon) {
  const [r, g, b, fb] = neon,
    mx = Math.max(r, g, b),
    mn = Math.min(r, g, b);
  let h = 0;
  if (mx > mn) {
    h = mx === r ? ((g - b) / (mx - mn) + 6) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4;
    h *= 60;
  }
  const P = !fb && h >= 250 && h <= 345 ? SYN.cool : SYN.warm;
  const pal = (Q, v) => {
    const x = v * 3,
      k = Math.min(2, x | 0),
      f = x - k;
    return [0, 1, 2].map(c => Q[k][c] + (Q[k + 1][c] - Q[k][c]) * f);
  };
  const T = new Float32Array(768),
    B = new Float32Array(768);
  for (let v = 0; v < 256; v++) {
    const a = pal(P.top, v / 255),
      c = pal(P.bot, v / 255);
    for (let q = 0; q < 3; q++) {
      T[v * 3 + q] = a[q];
      B[v * 3 + q] = c[q];
    }
  }
  return {
    T,
    B
  };
}
// neon colour for the halo: the selected holds' own colour, made bright and saturated (pink for white/black/grey holds)
export function neonColor() {
  const { N, orig, label } = S;
  let sr = 0,
    sg = 0,
    sb = 0,
    n = 0;
  for (let i = 0, j = 0; i < N; i += 3, j += 12) if (label[i]) {
    sr += orig[j];
    sg += orig[j + 1];
    sb += orig[j + 2];
    n++;
  }
  if (!n) return [255, 42, 140, 1];
  const r = sr / n,
    g = sg / n,
    b = sb / n,
    mx = Math.max(r, g, b),
    mn = Math.min(r, g, b);
  if (mx < 30 || (mx - mn) / mx < 0.13) return [255, 42, 140, 1]; // white, grey, black: pink neon
  const f = x => Math.round(255 * Math.pow((x - mn) / (mx - mn), 1.6) * 0.85 + 40);
  return [f(r), f(g), f(b)];
}
// the finished JPG is prepared in the background after every change, so saving can start at once
