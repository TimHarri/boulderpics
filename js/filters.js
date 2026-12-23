// BoulderPics – Weichzeichner für Masken und Bildebenen.
import { S } from './session.js';
export function blur(a, r) {
  const { W, H, tmp } = S;
  const d = 2 * r + 1,
    t = tmp;
  for (let y = 0; y < H; y++) {
    const o = y * W;
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += a[o + Math.min(W - 1, Math.max(0, x))];
    for (let x = 0; x < W; x++) {
      t[o + x] = sum / d | 0;
      sum += a[o + Math.min(W - 1, x + r + 1)] - a[o + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < W; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += t[Math.min(H - 1, Math.max(0, y)) * W + x];
    for (let y = 0; y < H; y++) {
      a[y * W + x] = sum / d | 0;
      sum += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x];
    }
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
