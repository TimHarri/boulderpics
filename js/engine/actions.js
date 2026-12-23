// BoulderPics – Antippen und „Alle“ (nacheinander abgearbeitet), „Ähnliche entfernen“.
import { $, busy, msg } from './dom.js';
import { S } from './session.js';
import { ok, seedAt } from './colour.js';
import { brightEnough, colourfulEnough, commitRegion, expand, grow, morph, regDesc, regPixels, regionSeeds, restamp, standsOut } from './segment.js';
import { pushOp, removeId, updateButtons } from './history.js';
import { applyTolFor } from './tolerance.js';
import { refineWithAI, samState } from './ai.js';
import { req, tick } from './render.js';

// after tapping away a hold found by "Alle": which other finds look more like it than like the tapped holds?
function similarFinds(id) {
  const { N, label } = S;
  const dr = S.desc.get(id);
  if (!S.foundIds.has(id) || !dr) return [];
  const present = new Set();
  for (let i = 0; i < N; i++) if (label[i]) present.add(label[i]);
  const taps = [...present].filter(x => !S.foundIds.has(x) && S.desc.has(x)).map(x => S.desc.get(x));
  if (!taps.length) return [];
  const D = (p, q) => {
    let dh = Math.abs(p.h - q.h);
    if (dh > 180) dh = 360 - dh;
    dh *= Math.min(1, Math.min(p.C, q.C) / 30);
    return Math.hypot(dh * 1.5, (p.L - q.L) * 0.15, (p.C - q.C) * 0.3);
  };
  const out = [];
  for (const x of present) {
    if (!S.foundIds.has(x) || !S.desc.has(x)) continue;
    const d = S.desc.get(x);
    const toRem = D(d, dr),
      toTap = Math.min(...taps.map(t => D(d, t)));
    if (toRem < toTap * 0.8 && toRem < 12) out.push(x);
  }
  return out;
}
export let simOffer = [];
function offerSimilar(ids) {
  simOffer = ids;
  const w = $('simWrap');
  if (!ids.length) {
    w.style.display = 'none';
    return;
  }
  $('sim').textContent = `Ähnliche entfernen (${ids.length})`;
  w.style.display = 'flex';
}
let tapQ = Promise.resolve(),
  queued = 0;
// no tap or "Alle" waiting or running (the picture the page shows is final)
export function queueIdle() {
  return queued === 0;
}
function enqueue(job) {
  queued++;
  tapQ = tapQ.then(job).catch(e => console.error(e)).finally(() => {
    queued--;
    tick();
  });
}
export function doWand(x, y, rerun) {
  const ss = S; // the tap belongs to this photo
  enqueue(() => ss === S && doWandA(x, y, rerun, ss));
}
async function doWandA(x, y, rerun, ss) {
  if (x < 0 || y < 0 || x >= S.W || y >= S.H) return;
  const i0 = y * S.W + x;
  if (!rerun && S.label[i0]) {
    const id = S.label[i0];
    removeId(id);
    offerSimilar(similarFinds(id));
    msg('Bereich entfernt.');
    req(false);
    return;
  }
  const sc = seedAt(x, y);
  const tolNote = !rerun && !S.curCls ? applyTolFor(sc) : '';
  let tol = +$('tol').value;
  const starts = [];
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    const xx = x + dx,
      yy = y + dy;
    if (xx >= 0 && yy >= 0 && xx < S.W && yy < S.H) starts.push(yy * S.W + xx);
  }
  let reg = grow(starts, sc, tol * tol);
  // hold barely differs from the wall (dark navy on dark grey …): narrow the tolerance by itself
  while (reg.count > S.N * 0.03 && tol > 5) {
    tol = Math.max(5, tol * 0.75);
    reg = grow(starts, sc, tol * tol);
  }
  S.autoTol = tol < +$('tol').value ? tol : 0;
  if (!reg.count) {
    S.gen++;
    S.stamp[i0] = S.gen;
    reg = {
      count: 1,
      x0: x,
      y0: y,
      x1: x,
      y1: y,
      g: S.gen
    };
  }
  if (reg.count <= S.N * 0.2) expand(reg, [sc], tol);
  if (reg.count > S.N * 0.2) {
    if (!rerun) S.lastOp = null;
    msg('Das ist eher Wand als ein Griff – genauer auf den Griff tippen (ggf. hineinzoomen) oder Toleranz verringern.', true);
    req(false);
    return;
  }
  // colour tones for "Alle" come from the colour region only (the model's outline also contains shadow edges)
  const rs0 = regionSeeds(reg),
    d0 = regDesc(reg);
  reg = await refineWithAI(reg, x, y, [sc], tol);
  if (ss !== S) return; // a new photo was loaded meanwhile
  const op = {
    idx: [],
    prev: []
  };
  const id = S.nextId;
  commitRegion(reg, op, [sc]);
  const rs = rs0.filter(r => r.c === sc.c && (!sc.c || r.C >= sc.C * 0.6)); /* shaded parts of a hold look like shadow on the wall */
  S.seedOf.set(id, reg.hc ? [sc, reg.hc, ...rs] : [sc, ...rs]);
  if (d0) S.desc.set(id, d0);
  S.lastSeed = sc;
  if (pushOp(op)) {
    S.lastOp = {
      kind: 'wand',
      x,
      y,
      len: S.undoStack.length
    };
    op.lo = S.lastOp;
  }
  updateButtons();
  if (reg.count > S.N * 0.08) msg('Der Bereich ist recht groß – falls zu viel farbig ist: Toleranz verringern.', true);else if (reg.count < 30) msg('Nur sehr wenig erfasst – Toleranz erhöhen.', true);else if (S.autoTol) msg(`Griff markiert – er hebt sich kaum von der Wand ab, deshalb wurde die Toleranz dafür auf ${Math.round(S.autoTol)} verringert.`);else msg('Griff markiert. Weiter antippen – oder oben links auf „Alle“, um alle Griffe dieser Farbe zu finden.' + tolNote);
  req(false);
}

// "Alle": find every other region in the colour of the tapped holds
export function doAll() {
  if (!S.lastSeed) return;
  const ss = S;
  enqueue(() => ss === S && doAllA(ss));
}
function doAllA(ss) {
  return new Promise(done => {
    busy(true);
    setTimeout(async () => {
      try {
        // colours of all holds tapped so far (that are still selected)
        const present = new Set();
        for (let i = 0; i < S.N; i++) if (S.label[i]) present.add(S.label[i]);
        let seeds = [...S.seedOf].filter(([id]) => present.has(id)).flatMap(([, s]) => s);
        if (!seeds.length) seeds = [S.lastSeed];
        const sc = seeds[0],
          tol = S.autoTol || +$('tol').value,
          t2 = tol * tol;
        const okAny = i => {
          for (const s of seeds) if (ok(i, s, t2)) return true;
          return false;
        };
        let m = new Uint8Array(S.N);
        for (let i = 0; i < S.N; i++) if (S.label[i] === 0 && okAny(i)) m[i] = 1;
        // remove speckles (opening)
        const sw = S.W,
          sh = S.H;
        m = morph(morph(m, sw, sh, 1, false), sw, sh, 1, true);
        const minA = Math.max(80, Math.round(S.N * 0.00015));
        const op = {
            idx: [],
            prev: []
          },
          cands = [];
        let found = 0;
        const g0 = S.gen + 1;
        for (let i = 0; i < S.N; i++) {
          if (!m[i] || S.stamp[i] >= g0) continue;
          const reg = grow([i], sc, t2, m);
          // skip specks, and big areas at the photo's edge (mats, wall paint, ceiling)
          const edge = reg.x0 === 0 || reg.y0 === 0 || reg.x1 === S.W - 1 || reg.y1 === S.H - 1;
          const mat = edge && reg.x1 - reg.x0 > 2.5 * (reg.y1 - reg.y0) && reg.count > S.N * 0.0003;
          if (reg.count >= minA && reg.count < S.N * 0.05 && !(edge && reg.count > S.N * 0.012) && !mat && brightEnough(reg, seeds, tol) && colourfulEnough(reg, sc) && standsOut(reg, seeds, tol)) {
            const c0 = reg.count;
            expand(reg, seeds, tol);
            // after following the shading: a long flat strip at the photo's edge is a mat, not a hold
            const edge2 = reg.x0 === 0 || reg.y0 === 0 || reg.x1 === S.W - 1 || reg.y1 === S.H - 1;
            const mat2 = edge2 && reg.x1 - reg.x0 > 2.5 * (reg.y1 - reg.y0) && reg.count > S.N * 0.0003;
            if (!mat2) cands.push(regPixels(reg));
          }
        }
        // outlines by the model, one candidate after another
        let k = 0;
        for (const pix of cands) {
          k++;
          let reg = restamp(pix);
          if (samState === 'ready') {
            if (cands.length > 3) msg(`KI zeichnet Umrisse nach … ${k}/${cands.length}`);
            let cx = 0,
              cy = 0;
            for (const i of pix) {
              cx += i % S.W;
              cy += i / S.W | 0;
            }
            cx /= pix.length;
            cy /= pix.length;
            let best = pix[0],
              bd = 1e18;
            for (const i of pix) {
              const dx = i % S.W - cx,
                dy = (i / S.W | 0) - cy,
                dd = dx * dx + dy * dy;
              if (dd < bd) {
                bd = dd;
                best = i;
              }
            }
            reg = await refineWithAI(reg, best % S.W, best / S.W | 0, seeds, tol);
            if (ss !== S) return;
          }
          {
            const d = regDesc(reg),
              id = S.nextId;
            if (commitRegion(reg, op, seeds)) {
              found++;
              S.foundIds.add(id);
              if (d) S.desc.set(id, d);
            }
          }
        }
        if (pushOp(op)) {
          S.lastOp = {
            kind: 'all',
            len: S.undoStack.length
          };
          op.lo = S.lastOp;
        }
        msg(found ? `${found} weitere Bereiche markiert. Falsche einfach antippen, dann verschwinden sie.` : 'Keine weiteren Bereiche dieser Farbe gefunden – evtl. Toleranz erhöhen.', !found);
        req(false);
      } catch (e) {
        console.error(e);
        msg('Bei „Alle“ ist ein Fehler aufgetreten – bitte nochmal versuchen.', true);
      } finally {
        busy(false);
        done();
      }
    }, 20);
  });
}
