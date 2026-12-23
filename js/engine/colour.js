// BoulderPics – Farbmodell: Farbe einer Stelle, Farbabstand zwischen Pixel und Griff-Farbe.
import { S } from './session.js';

// hue angle of a colour, measured from the photo's grey
export function hueOf(s) {
  const { A0, B0 } = S;
  let h = Math.atan2(s.b - B0, s.a - A0) * 57.29578;
  return h < 0 ? h + 360 : h;
}
export function seedAt(x, y) {
  const { W, H, Lc, Ac, Bc } = S;
  const Ls = [],
    As = [],
    Bs = [];
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const xx = x + dx,
      yy = y + dy;
    if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
    const i = yy * W + xx;
    Ls.push(Lc[i]);
    As.push(Ac[i]);
    Bs.push(Bc[i]);
  }
  const med = v => {
    v.sort((p, q) => p - q);
    return v[v.length >> 1];
  };
  return mkSeed(med(Ls), med(As), med(Bs));
}
// Colour distance. For clearly coloured holds we compare colour *relative to brightness*
// (a/L, b/L): a hold in shadow and in light then looks the same, while pale surfaces such as
// plywood stay different. Pale, white, grey and black holds use plain Lab distance.
const K = 80;
export function mkSeed(L, a, b) {
  const { A0, B0 } = S;
  const Ld = Math.max(L, 20);
  const C = Math.hypot(a - A0, b - B0);
  return {
    L,
    a,
    b,
    C,
    r: C / Ld,
    ua: (a - A0) / (C || 1),
    ub: (b - B0) / (C || 1),
    pa: a / Ld,
    pb: b / Ld,
    c: C >= 8 && C / Ld >= 0.15
  };
}
export function d2v(L, a, b, s) {
  const { A0, B0 } = S;
  if (s.c) {
    if (s.C < 25 && (a - A0) * s.ua + (b - B0) * s.ub < s.C * 0.55) return 1e9; // far paler than the hold: wall, chalk
    const Ld = Math.max(L, 20),
      x = (a / Ld - s.pa) * K,
      y = (b / Ld - s.pb) * K,
      z = (L - s.L) * 0.15;
    return x * x + y * y + z * z;
  }
  if (Math.hypot(a - A0, b - B0) > Math.max(s.C * 1.7, s.C + 6)) return 1e9; // black/white/grey hold: clearly coloured pixels never match
  const x = L - s.L,
    y = (a - s.a) * 1.5,
    z = (b - s.b) * 1.5;
  return x * x + y * y + z * z;
}
export function d2(i, s) {
  const { Lc, Ac, Bc, Pa, Pb, Cn, A0, B0 } = S;
  if (s.c) {
    if (Lc[i] < 25 && Cn[i] < Math.min(18, s.C * 0.6)) return 1e9;
    if (s.C < 25 && (Ac[i] - A0) * s.ua + (Bc[i] - B0) * s.ub < s.C * 0.55) return 1e9;
    const x = (Pa[i] - s.pa) * K,
      y = (Pb[i] - s.pb) * K,
      z = (Lc[i] - s.L) * 0.15;
    return x * x + y * y + z * z;
  }
  if (Cn[i] > Math.max(s.C * 1.7, s.C + 6)) return 1e9;
  const x = Lc[i] - s.L,
    y = (Ac[i] - s.a) * 1.5,
    z = (Bc[i] - s.b) * 1.5;
  return x * x + y * y + z * z;
}
export function ok(i, sc, t2) {
  return d2(i, sc) <= t2;
} // region grow from (x0,y0); pixels end with stamp===gen
