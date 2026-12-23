// BoulderPics – Griff-Erkennung: Flächenwachstum, Glätten, Löcher füllen, Farbzettel, Prüfungen gegen Wand und Volumen.
import { $ } from './dom.js';
import { S } from './session.js';
import { d2, d2v, mkSeed, ok } from './colour.js';

// typical colour of a region (median of its coloured pixels): used to tell neighbouring colours apart (red vs. pink)
export function regDesc(reg) {
  const { W, Lc, Ac, Bc, Cn, stamp } = S;
  const l = [],
    a = [],
    b = [];
  for (let y = reg.y0; y <= reg.y1; y++) for (let x = reg.x0; x <= reg.x1; x++) {
    const i = y * W + x;
    if (stamp[i] === reg.g && Cn[i] > 15) {
      l.push(Lc[i]);
      a.push(Ac[i]);
      b.push(Bc[i]);
    }
  }
  if (l.length < 20) return null;
  const med = v => {
    v.sort((p, q) => p - q);
    return v[v.length >> 1];
  };
  const L = med(l),
    A = med(a),
    B = med(b);
  return {
    L,
    C: Math.hypot(A, B),
    h: Math.atan2(B, A) * 57.29578
  };
}
function descD(p, q) {
  let dh = Math.abs(p.h - q.h);
  if (dh > 180) dh = 360 - dh;
  dh *= Math.min(1, Math.min(p.C, q.C) / 30);
  return Math.hypot(dh * 1.5, (p.L - q.L) * 0.4, (p.C - q.C) * 0.4);
}
export function regPixels(reg) {
  const { W, stamp } = S;
  const a = [];
  for (let y = reg.y0; y <= reg.y1; y++) for (let x = reg.x0; x <= reg.x1; x++) {
    const i = y * W + x;
    if (stamp[i] === reg.g) a.push(i);
  }
  return a;
}
export function restamp(pix) {
  const { W, H, stamp } = S;
  S.gen++;
  let x0 = W,
    y0 = H,
    x1 = 0,
    y1 = 0;
  for (const i of pix) {
    stamp[i] = S.gen;
    const x = i % W,
      y = i / W | 0;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return {
    count: pix.length,
    x0,
    y0,
    x1,
    y1,
    g: S.gen
  };
}
// combine: model outline + colour region. Accept the outline only if it covers the colour region and keeps the hold's colour.

// region grow from (x0,y0); pixels end with stamp===gen
export function grow(starts, sc, t2, maskOnly) {
  const { W, H, stamp, queue } = S;
  S.gen++;
  let h = 0,
    t = 0,
    x0 = W,
    y0 = H,
    x1 = 0,
    y1 = 0;
  for (const i of starts) if (stamp[i] !== S.gen && (maskOnly ? maskOnly[i] : ok(i, sc, t2))) {
    stamp[i] = S.gen;
    queue[t++] = i;
  }
  while (h < t) {
    const i = queue[h++],
      x = i % W,
      y = i / W | 0;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
    for (const j of nb) {
      if (j < 0 || stamp[j] === S.gen) continue;
      if (maskOnly ? maskOnly[j] : ok(j, sc, t2)) {
        stamp[j] = S.gen;
        queue[t++] = j;
      }
    }
  }
  return {
    count: t,
    x0,
    y0,
    x1,
    y1,
    g: S.gen
  };
}

// second pass: follow smooth shading (glossy highlights, shaded sides) from the region outwards,
// but stop at sharp colour edges and never drift too far from the hold's colours
export function expand(reg, seeds, tol) {
  const { W, H, N, Lc, Ac, Bc, stamp, queue } = S;
  seeds = seeds.filter(s => s.c);
  if (!seeds.length) return reg; // pale/white/black: chalk would lead it astray
  const g = reg.g,
    LT = Math.max(3, tol * 0.3),
    lt2 = LT * LT,
    guard = (tol * 1.4) ** 2;
  let h = 0,
    t = 0;
  for (let y = reg.y0; y <= reg.y1; y++) for (let x = reg.x0; x <= reg.x1; x++) {
    const i = y * W + x;
    if (stamp[i] === g) queue[t++] = i;
  }
  const lim = Math.min(N, t * 4 + 5000);
  // colour of the wall right around the hold: never grow into pixels that look more like that wall than like the hold
  let wall = null;
  {
    const d = Math.max(4, Math.round(Math.max(W, H) / 250)),
      wl = [],
      wa = [],
      wb = [];
    const x0 = Math.max(0, reg.x0 - 2 * d),
      x1 = Math.min(W - 1, reg.x1 + 2 * d),
      y0 = Math.max(0, reg.y0 - 2 * d),
      y1 = Math.min(H - 1, reg.y1 + 2 * d);
    for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) {
      const i = y * W + x;
      if (stamp[i] === g) continue;
      if (x >= reg.x0 - d && x <= reg.x1 + d && y >= reg.y0 - d && y <= reg.y1 + d && !(x < reg.x0 || x > reg.x1 || y < reg.y0 || y > reg.y1)) continue;
      wl.push(Lc[i]);
      wa.push(Ac[i]);
      wb.push(Bc[i]);
    }
    if (wl.length > 30) {
      const med = v => {
        v.sort((p, q) => p - q);
        return v[v.length >> 1];
      };
      const w = mkSeed(med(wl), med(wa), med(wb));
      if (w.c) wall = w;
    }
  }
  while (h < t && t < lim) {
    const i = queue[h++],
      x = i % W,
      y = i / W | 0;
    const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
    for (const j of nb) {
      if (j < 0 || stamp[j] === g) continue;
      const dl = (Lc[j] - Lc[i]) * 0.5,
        da = Ac[j] - Ac[i],
        db = Bc[j] - Bc[i];
      if (dl * dl + da * da + db * db > lt2) continue;
      let okg = false,
        best = 1e9;
      for (const s of seeds) {
        const dd = d2(j, s);
        if (dd < best) best = dd;
        if (dd <= guard) okg = true;
      }
      if (!okg) continue;
      if (wall) {
        const dw = wall.c ? d2(j, wall) : 1e9;
        if (dw < best) continue;
      }
      stamp[j] = g;
      queue[t++] = j;
      const jx = j % W,
        jy = j / W | 0;
      if (jx < reg.x0) reg.x0 = jx;
      if (jx > reg.x1) reg.x1 = jx;
      if (jy < reg.y0) reg.y0 = jy;
      if (jy > reg.y1) reg.y1 = jy;
    }
  }
  reg.count = t;
  return reg;
}
// a few representative colours of a selected region (dark, middle, light part)
export function regionSeeds(reg) {
  const { W, stamp } = S;
  const px = [];
  for (let y = reg.y0; y <= reg.y1; y++) for (let x = reg.x0; x <= reg.x1; x++) {
    const i = y * W + x;
    if (stamp[i] === reg.g) px.push(i);
  }
  if (px.length < 30) return [];
  px.sort((p, q) => S.Lc[p] - S.Lc[q]);
  const med = v => {
    v.sort((p, q) => p - q);
    return v[v.length >> 1];
  };
  const out = [],
    n = px.length;
  for (const [a, b] of [[0.1, 0.4], [0.35, 0.65], [0.6, 0.9]]) {
    const part = px.slice(Math.floor(n * a), Math.floor(n * b));
    out.push(mkSeed(med(part.map(i => S.Lc[i])), med(part.map(i => S.Ac[i])), med(part.map(i => S.Bc[i]))));
  }
  return out;
}
export function morph(m, w, h, r, isMax) {
  const t = new Uint8Array(w * h),
    o2 = new Uint8Array(w * h),
    hit = isMax ? 1 : 0;
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = 0; x < w; x++) {
      let v = 1 - hit;
      for (let k = -r; k <= r; k++) {
        const xx = x + k;
        const val = xx < 0 || xx >= w ? 0 : m[o + xx];
        if (val === hit) {
          v = hit;
          break;
        }
      }
      t[o + x] = v;
    }
  }
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    let v = 1 - hit;
    for (let k = -r; k <= r; k++) {
      const yy = y + k;
      const val = yy < 0 || yy >= h ? 0 : t[yy * w + x];
      if (val === hit) {
        v = hit;
        break;
      }
    }
    o2[y * w + x] = v;
  }
  return o2;
}
function fillHoles(m, w, h, lx, ly, seeds) {
  const { W, H, Cn } = S;
  const hl = seeds && seeds.length ? (+$('tol').value * 2) ** 2 : 0;
  const seen = new Uint8Array(w * h),
    q = new Int32Array(w * h);
  let qh = 0,
    qt = 0;
  const push = i => {
    if (!m[i] && !seen[i]) {
      seen[i] = 1;
      q[qt++] = i;
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (qh < qt) {
    const i = q[qh++],
      x = i % w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < w * (h - 1)) push(i + w);
  }
  // only fill small holes (chalk, bolt holes) – keep the hole of donut-shaped holds grey
  let area = 0;
  for (let i = 0; i < w * h; i++) area += m[i];
  const maxHole = Math.max(40, area * 0.06);
  for (let s0 = 0; s0 < w * h; s0++) {
    if (m[s0] || seen[s0]) continue;
    qh = 0;
    qt = 0;
    seen[s0] = 1;
    q[qt++] = s0;
    while (qh < qt) {
      const i = q[qh++],
        x = i % w;
      const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i >= w ? i - w : -1, i < w * (h - 1) ? i + w : -1];
      for (const j of nb) if (j >= 0 && !m[j] && !seen[j]) {
        seen[j] = 1;
        q[qt++] = j;
      }
    }
    // a hole full of colour is another hold sitting on this one (e.g. holds on a volume), not chalk
    let col = 0;
    if (lx != null) for (let k = 0; k < qt; k++) {
      const x = q[k] % w + lx,
        y = (q[k] / w | 0) + ly;
      if (x >= 0 && y >= 0 && x < W && y < H && Cn[y * W + x] > 20) {
        const i = y * W + x;
        let same = false;
        if (hl) for (const sd of seeds) if (d2(i, sd) <= hl) {
          same = true;
          break;
        }
        if (!same) col++;
      }
    }
    if (qt <= maxHole && col < qt * 0.3) for (let k = 0; k < qt; k++) m[q[k]] = 1;
  }
}
// smooth a grown region and write it into the label map
export function commitRegion(reg, op, seeds) {
  const { W, H, Lc, Ac, Bc, Cn, label, stamp } = S;
  const rc = Math.max(1, Math.round(Math.max(W, H) / 700));
  const rb = Math.max(rc + 1, Math.min(rc * 5, Math.round(Math.sqrt(reg.count) * 0.1))),
    pad = 2 * rb + 2;
  const lx = reg.x0 - pad,
    ly = reg.y0 - pad,
    w = reg.x1 - reg.x0 + 1 + 2 * pad,
    h = reg.y1 - reg.y0 + 1 + 2 * pad;
  let m = new Uint8Array(w * h);
  for (let y = reg.y0; y <= reg.y1; y++) for (let x = reg.x0; x <= reg.x1; x++) {
    const i = y * W + x;
    if (stamp[i] === reg.g) m[(y - ly) * w + (x - lx)] = 1;
  }
  m = morph(morph(m, w, h, rc, true), w, h, rc, false);
  fillHoles(m, w, h, lx, ly, seeds);
  // chalk patches and shaded edges inside the hold's outline: close more widely, but never take pixels that look like the wall
  {
    const big = morph(morph(m, w, h, rb, true), w, h, rb, false);
    const ring = morph(m, w, h, rb + 2, true),
      wl = [],
      wa = [],
      wb = [];
    for (let y = 0; y < h; y += 2) {
      const gy = y + ly;
      if (gy < 0 || gy >= H) continue;
      for (let x = 0; x < w; x += 2) {
        const gx = x + lx,
          k = y * w + x;
        if (gx < 0 || gx >= W || !ring[k] || big[k]) continue;
        const i = gy * W + gx;
        wl.push(Lc[i]);
        wa.push(Ac[i]);
        wb.push(Bc[i]);
      }
    }
    if (wl.length > 20) {
      const med = v => {
        v.sort((p, q) => p - q);
        return v[v.length >> 1];
      };
      const L0 = med(wl),
        a0 = med(wa),
        b0 = med(wb);
      for (let y = 0; y < h; y++) {
        const gy = y + ly;
        if (gy < 0 || gy >= H) continue;
        for (let x = 0; x < w; x++) {
          const gx = x + lx,
            k = y * w + x;
          if (gx < 0 || gx >= W || m[k] || !big[k]) continue;
          const i = gy * W + gx;
          if (Math.hypot(Lc[i] - L0, (Ac[i] - a0) * 1.5, (Bc[i] - b0) * 1.5) > 15) m[k] = 1;
        }
      }
      fillHoles(m, w, h, lx, ly, seeds);
    }
  }
  // smoothing must not pull in neighbouring colour (e.g. plywood around the hold edge → yellow rim)
  if (seeds && seeds.length) {
    const lim = (+$('tol').value * 2) ** 2;
    for (let y = 0; y < h; y++) {
      const gy = y + ly;
      if (gy < 0 || gy >= H) continue;
      for (let x = 0; x < w; x++) {
        const k = y * w + x,
          gx = x + lx;
        if (!m[k] || gx < 0 || gx >= W) continue;
        const i = gy * W + gx;
        if (stamp[i] === reg.g || Cn[i] < 15) continue;
        let near = false;
        for (const sd of seeds) if (d2(i, sd) <= lim) {
          near = true;
          break;
        }
        if (!near) m[k] = 0;
      }
    }
  }
  const id = S.nextId++;
  let n = 0;
  for (let y = 0; y < h; y++) {
    const gy = y + ly;
    if (gy < 0 || gy >= H) continue;
    for (let x = 0; x < w; x++) {
      const gx = x + lx;
      if (gx < 0 || gx >= W || !m[y * w + x]) continue;
      const gi = gy * W + gx;
      if (label[gi] === 0) {
        op.idx.push(gi);
        op.prev.push(0);
        label[gi] = id;
        n++;
      }
    }
  }
  if (n && seeds && $('tags').checked) n += addTags(m, w, h, lx, ly, id, op, seeds);
  return n;
}
// grade tags: small, strongly coloured paper strips stuck right at the hold stay in colour with it
function addTags(m, w, h, lx, ly, id, op, seeds) {
  const { W, H, N, Lc, Ac, Bc, Pa, Pb, Cn, A0, B0, label } = S;
  const sim = (+$('tol').value * 1.6) ** 2;
  const SZ = Math.max(W, H),
    D = Math.round(SZ * 0.02),
    dd = Math.max(3, Math.round(SZ * 0.006));
  const bx = lx - D,
    by = ly - D,
    bw = w + 2 * D,
    bh = h + 2 * D,
    n2 = bw * bh;
  const rm = new Uint8Array(n2);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) rm[(y + D) * bw + x + D] = 1;
  const near = morph(rm, bw, bh, dd, true),
    cand = new Uint8Array(n2);
  // the wall right around the hold (grey panel, plywood …): a tag must differ clearly from it
  let bgA = A0,
    bgB = B0;
  {
    const ba = [],
      bb = [];
    for (let y = 0; y < bh; y += 2) {
      const gy = y + by;
      if (gy < 0 || gy >= H) continue;
      for (let x = 0; x < bw; x += 2) {
        const gx = x + bx;
        if (gx < 0 || gx >= W) continue;
        const k = y * bw + x;
        if (rm[k]) continue;
        const i = gy * W + gx;
        if (label[i]) continue;
        ba.push(Ac[i]);
        bb.push(Bc[i]);
      }
    }
    if (ba.length > 20) {
      ba.sort((p, q) => p - q);
      bb.sort((p, q) => p - q);
      bgA = ba[ba.length >> 1];
      bgB = bb[bb.length >> 1];
    }
  }
  for (let y = 0; y < bh; y++) {
    const gy = y + by;
    if (gy < 0 || gy >= H) continue;
    for (let x = 0; x < bw; x++) {
      const gx = x + bx;
      if (gx < 0 || gx >= W) continue;
      const i = gy * W + gx;
      if (label[i]) continue;
      const C = Cn[i];
      if (Lc[i] < 30 || C < 22 || C / Math.max(Lc[i], 20) < 0.3 || Math.hypot(Ac[i] - bgA, Bc[i] - bgB) < 22) continue;
      let same = false;
      for (const sd of seeds) if (d2(i, sd) <= sim) {
        same = true;
        break;
      } // unselected bits of the hold itself
      if (!same) cand[y * bw + x] = 1;
    }
  }
  const seen = new Uint8Array(n2),
    q = new Int32Array(n2);
  const minA = Math.max(12, Math.round(N * 0.000006)),
    maxA = Math.round(N * 0.00015); // a tag is much smaller than even small holds
  let added = 0;
  for (let s0 = 0; s0 < n2; s0++) {
    if (!cand[s0] || seen[s0]) continue;
    let qh = 0,
      qt = 0,
      touch = false,
      x0 = bw,
      y0 = bh,
      x1 = 0,
      y1 = 0;
    seen[s0] = 1;
    q[qt++] = s0;
    while (qh < qt) {
      const k = q[qh++],
        x = k % bw,
        y = k / bw | 0;
      if (near[k]) touch = true;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      const nb = [x > 0 ? k - 1 : -1, x < bw - 1 ? k + 1 : -1, k >= bw ? k - bw : -1, k < n2 - bw ? k + bw : -1];
      for (const j of nb) if (j >= 0 && cand[j] && !seen[j]) {
        seen[j] = 1;
        q[qt++] = j;
      }
    }
    if (!touch || qt < minA || qt > maxA) continue;
    // a paper tag stands out from what lies around it; a bright patch of plywood does not
    {
      let sa = 0,
        sb = 0;
      for (let k = 0; k < qt; k++) {
        const kk = q[k],
          gi = ((kk / bw | 0) + by) * W + kk % bw + bx;
        sa += Pa[gi];
        sb += Pb[gi];
      }
      sa /= qt;
      sb /= qt;
      const ra = [],
        rb = [];
      for (let y = Math.max(0, y0 - 6); y <= Math.min(bh - 1, y1 + 6); y++) for (let x = Math.max(0, x0 - 6); x <= Math.min(bw - 1, x1 + 6); x++) {
        const k = y * bw + x;
        if (seen[k] && cand[k]) continue;
        const gx = x + bx,
          gy = y + by;
        if (gx < 0 || gy < 0 || gx >= W || gy >= H) continue;
        const gi = gy * W + gx;
        if (label[gi] || rm[k]) continue;
        ra.push(Pa[gi]);
        rb.push(Pb[gi]);
      }
      if (ra.length > 10) {
        ra.sort((p, q) => p - q);
        rb.sort((p, q) => p - q);
        if (Math.hypot(sa - ra[ra.length >> 1], sb - rb[rb.length >> 1]) < 0.35) {
          // the ring can be tinted by the tag's own blurred edge: then judge by the distance from the wall colour
          let ma = 0,
            mb = 0;
          for (let k = 0; k < qt; k++) {
            const kk = q[k],
              gi = ((kk / bw | 0) + by) * W + kk % bw + bx;
            ma += Ac[gi];
            mb += Bc[gi];
          }
          if (Math.hypot(ma / qt - bgA, mb / qt - bgB) < 25) continue;
        }
      }
    }
    for (let k = 0; k < qt; k++) {
      const kk = q[k],
        gi = ((kk / bw | 0) + by) * W + kk % bw + bx;
      if (!label[gi]) {
        op.idx.push(gi);
        op.prev.push(0);
        label[gi] = id;
        added++;
      }
    }
  }
  return added;
}
// a real hold differs clearly from what surrounds it; a patch of a similar-coloured volume does not
export function standsOut(reg, seeds, tol) {
  const { W, H, Lc, Ac, Bc, stamp } = S;
  const d = Math.max(4, Math.round(Math.max(W, H) / 250)),
    D = 2 * d;
  const lx = reg.x0 - D,
    ly = reg.y0 - D,
    w = reg.x1 - reg.x0 + 1 + 2 * D,
    h = reg.y1 - reg.y0 + 1 + 2 * D;
  const m = new Uint8Array(w * h);
  for (let y = reg.y0; y <= reg.y1; y++) for (let x = reg.x0; x <= reg.x1; x++) if (stamp[y * W + x] === reg.g) m[(y - ly) * w + (x - lx)] = 1;
  // look at a band a little away from the hold, so its own edge and shadow don't count
  const inner = morph(m, w, h, d, true),
    dm = morph(m, w, h, D, true),
    lim = (tol * 1.25) ** 2;
  let ring = 0,
    near = 0;
  const rL = [],
    rA = [],
    rB = [];
  let cL = 0,
    cA = 0,
    cB = 0,
    cn = 0;
  for (let y = reg.y0; y <= reg.y1; y++) for (let x = reg.x0; x <= reg.x1; x++) {
    const i = y * W + x;
    if (stamp[i] === reg.g) {
      cL += Lc[i];
      cA += Ac[i];
      cB += Bc[i];
      cn++;
    }
  }
  cL /= cn;
  cA /= cn;
  cB /= cn;
  for (let y = 0; y < h; y++) {
    const gy = y + ly;
    if (gy < 0 || gy >= H) continue;
    for (let x = 0; x < w; x++) {
      const gx = x + lx;
      if (gx < 0 || gx >= W) continue;
      const k = y * w + x;
      if (!dm[k] || inner[k]) continue;
      const i = gy * W + gx;
      ring++;
      rL.push(Lc[i]);
      rA.push(Ac[i]);
      rB.push(Bc[i]);
      for (const s of seeds) {
        if (d2(i, s) <= lim) {
          near++;
          break;
        }
      }
    }
  }
  if (!ring) return true;
  if (near / ring >= 0.5) return false;
  const med = v => {
    v.sort((p, q) => p - q);
    return v[v.length >> 1];
  };
  return Math.sqrt(d2v(med(rL), med(rA), med(rB), mkSeed(cL, cA, cB))) >= tol * 0.9;
}
// white/cream holds: a grey volume or panel has similar colour, but never the bright highlights of a white hold
export function brightEnough(reg, seeds, tol) {
  const { W, Lc, stamp } = S;
  const pale = seeds.filter(s => !s.c && s.L > 65);
  if (!pale.length) return true;
  let top = 0;
  for (const s of pale) top = Math.max(top, s.L);
  const v = [];
  for (let y = reg.y0; y <= reg.y1; y++) for (let x = reg.x0; x <= reg.x1; x++) {
    const i = y * W + x;
    if (stamp[i] === reg.g) v.push(Lc[i]);
  }
  if (v.length < 20) return true;
  v.sort((p, q) => p - q);
  return v[Math.floor(v.length * 0.9)] >= top - tol * 0.5;
}
// a shaded wall can carry a faint tint of the hold's colour; a real hold is clearly coloured on average
export function colourfulEnough(reg, sc) {
  const { W, Cn, stamp } = S;
  if (!sc.c) return true;
  let sum = 0,
    n = 0;
  for (let y = reg.y0; y <= reg.y1; y++) for (let x = reg.x0; x <= reg.x1; x++) {
    const i = y * W + x;
    if (stamp[i] === reg.g) {
      sum += Cn[i];
      n++;
    }
  }
  return !n || sum / n >= sc.C * 0.45;
}
