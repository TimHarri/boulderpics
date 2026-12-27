// BoulderPics – animiertes GIF erzeugen (eigener Hintergrundprozess). Die Bilder (z.B. Normal und Synthwave) wechseln sich ab,
// Text und Logo liegen als eigene Ebene darüber: ihre Pixel werden nur einmal geschrieben und bewegen sich nie.
// Pro Einzelbild werden nur die geänderten Pixel gespeichert, jedes mit eigener Farbpalette (bis 255 Farben).

// ---------- palette ----------
// colours are counted in 64×64×64 cells (true average per cell), then split where the error is largest
const HN = 1 << 18, hc = new Uint32Array(HN), hr = new Float64Array(HN), hg = new Float64Array(HN), hb = new Float64Array(HN);
const near = new Int16Array(HN);
function palette(px, idx, n, max) {
  hc.fill(0); hr.fill(0); hg.fill(0); hb.fill(0);
  const used = [];
  for (let q = 0; q < n; q++) {
    const j = idx[q] * 4, r = px[j], g = px[j + 1], b = px[j + 2], k = r >> 2 << 12 | g >> 2 << 6 | b >> 2;
    if (!hc[k]++) used.push(k);
    hr[k] += r; hg[k] += g; hb[k] += b;
  }
  const cells = Uint32Array.from(used), m = cells.length;
  const R = new Float32Array(m), G = new Float32Array(m), B = new Float32Array(m), C = new Float32Array(m);
  const load = () => { for (let i = 0; i < m; i++) { const k = cells[i], c = hc[k]; R[i] = hr[k] / c; G[i] = hg[k] / c; B[i] = hb[k] / c; C[i] = c; } };
  load();
  const WT = [0.3, 0.55, 0.15];
  const box = (a, e) => {
    let c = 0, r = 0, g = 0, b = 0, r2 = 0, g2 = 0, b2 = 0;
    for (let i = a; i < e; i++) { const w = C[i]; c += w; r += w * R[i]; g += w * G[i]; b += w * B[i]; r2 += w * R[i] * R[i]; g2 += w * G[i] * G[i]; b2 += w * B[i] * B[i]; }
    const v = [(r2 - r * r / c) * WT[0], (g2 - g * g / c) * WT[1], (b2 - b * b / c) * WT[2]];
    const ax = v[0] >= v[1] && v[0] >= v[2] ? 0 : v[1] >= v[2] ? 1 : 2;
    return { a, e, ax, err: e - a > 1 ? v[ax] : 0, mean: [r / c, g / c, b / c] };
  };
  const boxes = m ? [box(0, m)] : [];
  while (boxes.length < max) {
    let bi = -1, be = 0;
    for (let i = 0; i < boxes.length; i++) if (boxes[i].err > be) { be = boxes[i].err; bi = i; }
    if (bi < 0) break;
    const x = boxes[bi], ch = [R, G, B][x.ax], t = x.mean[x.ax];
    let lo = x.a, hi = x.e - 1;
    while (lo <= hi) {
      if (ch[lo] <= t) lo++; else {
        for (const A of [R, G, B, C, cells]) { const s = A[lo]; A[lo] = A[hi]; A[hi] = s; }
        hi--;
      }
    }
    if (lo === x.a || lo === x.e) { x.err = 0; continue; }
    boxes[bi] = box(x.a, lo);
    boxes.push(box(lo, x.e));
  }
  const pal = new Uint8Array(256 * 3);
  boxes.forEach((x, i) => { for (let c = 0; c < 3; c++) pal[i * 3 + c] = Math.round(x.mean[c]); });
  // nearest palette colour for every cell in use
  const K = boxes.length;
  for (let i = 0; i < m; i++) {
    let best = 1e9, bk = 0;
    for (let k = 0, p = 0; k < K; k++, p += 3) {
      const dr = R[i] - pal[p], dg = G[i] - pal[p + 1], db = B[i] - pal[p + 2], d = 0.3 * dr * dr + 0.55 * dg * dg + 0.15 * db * db;
      if (d < best) { best = d; bk = k; }
    }
    near[cells[i]] = bk;
  }
  return { pal, K };
}

// ---------- file ----------
let buf, pos;
const need = n => { if (pos + n > buf.length) { const b = new Uint8Array(Math.max(buf.length * 2, pos + n)); b.set(buf); buf = b; } };
const byte = (...v) => { need(v.length); for (const x of v) buf[pos++] = x; };
const word = v => byte(v & 255, v >> 8 & 255);
const HS = 1 << 14, hkey = new Int32Array(HS), hval = new Uint16Array(HS);
// LZW, 8 bits per pixel
function lzw(data, n) {
  byte(8);
  const CLEAR = 256, END = 257;
  let bits = 9, next = 258, acc = 0, nb = 0, blk = -1;
  const out = v => { if (blk < 0 || buf[blk] === 255) { need(260); blk = pos++; buf[blk] = 0; } buf[pos++] = v; buf[blk]++; };
  const code = c => { acc |= c << nb; nb += bits; while (nb >= 8) { out(acc & 255); acc >>>= 8; nb -= 8; } };
  hkey.fill(-1);
  code(CLEAR);
  let cur = data[0];
  for (let i = 1; i < n; i++) {
    const c = data[i], key = cur << 8 | c;
    let h = (key * 40503 >>> 4) & HS - 1;
    while (hkey[h] !== -1 && hkey[h] !== key) h = h + 1 & HS - 1;
    if (hkey[h] === key) { cur = hval[h]; continue; }
    code(cur);
    if (next === 4096) {
      code(CLEAR); hkey.fill(-1); bits = 9; next = 258;
    } else {
      if (next === 1 << bits) bits++;
      hkey[h] = key; hval[h] = next++;
    }
    cur = c;
  }
  code(cur);
  code(END);
  if (nb) out(acc & 255);
  byte(0);
}

// pics: pictures (RGBA, w×h); over: text and logo (RGBA with transparency) or null; mode: 'wipe' | 'fade' | 'cut';
// hold: how long each picture stays (ms)
function make({ w, h, pics, over, mode, hold }, progress) {
  const N = w * h, tgt = new Uint8ClampedArray(N * 4), shown = new Uint8ClampedArray(N * 4), drawn = new Uint8ClampedArray(N * 4);
  const idx = new Uint32Array(N), pix = new Uint8Array(N);
  buf = new Uint8Array(N); pos = 0;
  for (const c of 'GIF89a') byte(c.charCodeAt(0));
  word(w); word(h); byte(0x70, 0, 0);
  byte(0x21, 0xff, 11); for (const c of 'NETSCAPE2.0') byte(c.charCodeAt(0)); byte(3, 1, 0, 0, 0);
  const steps = [];
  const n = pics.length, STEPS = mode === 'wipe' ? 14 : mode === 'fade' ? 5 : 0;
  for (let p = 0; p < n; p++) {
    steps.push({ a: p, b: p, t: 0, ms: hold });
    for (let s = 1; s <= STEPS; s++) steps.push({ a: p, b: (p + 1) % n, t: s / (STEPS + 1), ms: mode === 'wipe' ? 50 : 80 });
  }
  const band = Math.max(6, w * 0.035);   // half width of the glowing line of the sweep
  steps.forEach((st, si) => {
    const A = pics[st.a], B = pics[st.b];
    if (st.a === st.b) tgt.set(A);
    else if (mode === 'fade') {
      const t = st.t, u = 1 - t;
      for (let j = 0; j < N * 4; j++) tgt[j] = A[j] * u + B[j] * t;
    } else {
      // slightly slanted line from left to right; left of it already the next picture
      const sl = w * 0.12;
      for (let y = 0, j = 0; y < h; y++) {
        const x0 = -band - sl + st.t * (w + 2 * band + 2 * sl) + sl * (1 - 2 * y / h);
        for (let x = 0; x < w; x++, j += 4) {
          const d = x - x0, S = d < 0 ? B : A;
          let r = S[j], g = S[j + 1], b = S[j + 2];
          const e = 1 - Math.abs(d) / band;
          if (e > 0) {
            const glow = e * e * 0.85, core = e > 0.86 ? (e - 0.86) / 0.14 : 0;
            r += (255 - r) * glow; g += (60 + 195 * core - g) * glow; b += (190 + 65 * core - b) * glow;
          }
          tgt[j] = r; tgt[j + 1] = g; tgt[j + 2] = b;
        }
      }
    }
    if (over) for (let j = 0; j < N * 4; j += 4) {
      const a = over[j + 3];
      if (!a) continue;
      const t = a / 255, u = 1 - t;
      tgt[j] = tgt[j] * u + over[j] * t; tgt[j + 1] = tgt[j + 1] * u + over[j + 1] * t; tgt[j + 2] = tgt[j + 2] * u + over[j + 2] * t;
    }
    // changed pixels only (shown = what a viewer displays so far, drawn = the exact colour wanted when it was drawn:
    // a pixel whose colour stays the same is never written again, so text and logo can't flicker)
    let x0 = w, x1 = -1, y0 = h, y1 = -1, c = 0;
    const tol = si ? 4 : -1;
    for (let y = 0, i = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, i++, j += 4) {
      if (Math.abs(tgt[j] - shown[j]) <= tol && Math.abs(tgt[j + 1] - shown[j + 1]) <= tol && Math.abs(tgt[j + 2] - shown[j + 2]) <= tol
        || Math.abs(tgt[j] - drawn[j]) <= tol >> 1 && Math.abs(tgt[j + 1] - drawn[j + 1]) <= tol >> 1 && Math.abs(tgt[j + 2] - drawn[j + 2]) <= tol >> 1) continue;
      idx[c++] = i;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y;
    }
    if (!c) { x0 = y0 = x1 = y1 = 0; }
    const { pal } = palette(tgt, idx, c, 255), bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    pix.fill(255, 0, bw * bh);
    for (let q = 0; q < c; q++) {
      const i = idx[q], j = i * 4, k = near[tgt[j] >> 2 << 12 | tgt[j + 1] >> 2 << 6 | tgt[j + 2] >> 2];
      pix[((i / w | 0) - y0) * bw + i % w - x0] = k;
      shown[j] = pal[k * 3]; shown[j + 1] = pal[k * 3 + 1]; shown[j + 2] = pal[k * 3 + 2];
      drawn[j] = tgt[j]; drawn[j + 1] = tgt[j + 1]; drawn[j + 2] = tgt[j + 2];
    }
    byte(0x21, 0xf9, 4, 5); word(Math.round(st.ms / 10)); byte(255, 0);
    byte(0x2c); word(x0); word(y0); word(bw); word(bh); byte(0x87);
    need(768); buf.set(pal, pos); pos += 768;
    lzw(pix, bw * bh);
    if (progress) progress((si + 1) / steps.length);
  });
  byte(0x3b);
  return { data: buf.slice(0, pos), frames: steps.length };
}

self.onmessage = e => {
  try {
    const r = make(e.data, p => self.postMessage({ p }));
    self.postMessage({ blob: new Blob([r.data], { type: 'image/gif' }), frames: r.frames });
  } catch (err) {
    self.postMessage({ error: String(err && (err.stack || err.message) || err) });
  }
};
