// BoulderPics – Weichzeichner für Masken und Bildebenen.
import { S } from './session.js';
// box blur for 8-bit masks. Same result as a plain two-pass box blur, but faster:
// rows without any set pixel are skipped, the inner loops have no edge checks,
// and the vertical pass runs row by row (one running sum per column) instead of down each column.
let colSum = null, rowHas = null;
export function blur(a, r) {
  const { W, H, tmp: t } = S;
  const d = 2 * r + 1;
  if (!colSum || colSum.length !== W) colSum = new Int32Array(W);
  if (!rowHas || rowHas.length !== H) rowHas = new Uint8Array(H);
  // horizontal pass
  for (let y = 0; y < H; y++) {
    const o = y * W;
    let any = 0;
    for (let x = 0; x < W; x++) if (a[o + x]) { any = 1; break; }
    rowHas[y] = any;
    if (!any) { t.fill(0, o, o + W); continue; }
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += a[o + Math.min(W - 1, Math.max(0, x))];
    let x = 0;
    for (; x <= r && x < W; x++) {
      t[o + x] = sum / d | 0;
      sum += a[o + Math.min(W - 1, x + r + 1)] - a[o + Math.max(0, x - r)];
    }
    for (; x < W - r - 1; x++) {
      t[o + x] = sum / d | 0;
      sum += a[o + x + r + 1] - a[o + x - r];
    }
    for (; x < W; x++) {
      t[o + x] = sum / d | 0;
      sum += a[o + Math.min(W - 1, x + r + 1)] - a[o + Math.max(0, x - r)];
    }
  }
  // vertical pass; cnt = number of non-empty rows inside the window (0: the output row is empty)
  const col = colSum;
  col.fill(0);
  let cnt = 0;
  for (let y = -r; y <= r; y++) {
    const yy = Math.min(H - 1, Math.max(0, y)), o = yy * W;
    cnt += rowHas[yy];
    if (rowHas[yy]) for (let x = 0; x < W; x++) col[x] += t[o + x];
  }
  for (let y = 0; y < H; y++) {
    const o = y * W, ya = Math.min(H - 1, y + r + 1), ys = Math.max(0, y - r);
    if (!cnt) a.fill(0, o, o + W);
    else for (let x = 0; x < W; x++) a[o + x] = col[x] / d | 0;
    if (rowHas[ya] || rowHas[ys]) {
      const ad = ya * W, sb = ys * W;
      for (let x = 0; x < W; x++) col[x] += t[ad + x] - t[sb + x];
    }
    cnt += rowHas[ya] - rowHas[ys];
  }
}
// box blur for float layers (used three times in a row ≈ Gaussian blur)
function blurF(a, r, t) {
  const { W, H } = S;
  const d = 2 * r + 1;
  for (let y = 0; y < H; y++) {
    const o = y * W;
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += a[o + Math.min(W - 1, Math.max(0, x))];
    for (let x = 0; x < W; x++) {
      t[o + x] = sum / d;
      sum += a[o + Math.min(W - 1, x + r + 1)] - a[o + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < W; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += t[Math.min(H - 1, Math.max(0, y)) * W + x];
    for (let y = 0; y < H; y++) {
      a[y * W + x] = sum / d;
      sum += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x];
    }
  }
}
export function gauss(a, r, t) {
  blurF(a, r, t);
  blurF(a, r, t);
  blurF(a, r, t);
}
