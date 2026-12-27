// BoulderPics Rechenkern – Einstieg des Hintergrundprozesses. Nimmt die Aufträge der Seite an (Foto, Tippen, Pinsel,
// Rückgängig, Stil, Einstellungen …) und schickt Bilder, Meldungen und Knopf-Zustände zurück.
import { cfg, post, msg, busy, seq } from './dom.js';
import { S } from './session.js';
import { app } from './state.js';
import { prepare } from './photo.js';
import { render, req, flushRender, tick, giveBack, QUAL, takeStats, hidden } from './render.js';
import { buildStyle } from './styles.js';
import { doWand, doAll, simOffer, queueIdle } from './actions.js';
import { undoRaw, redoRaw, clearAll, pushOp, updateButtons } from './history.js';
import { newBoulder, rememberTol } from './tolerance.js';
import { startStroke, strokeTo, endStroke, cancelStroke } from './brush.js';
import { setSamState, samMaskResult, samCancelAll } from './ai.js';
import { snapshot, restore } from './storage.js';
import { fullResBitmap } from './fullres.js';

// errors inside the worker go to the page's error log
const text = x => (x && (x.stack || x.message)) || String(x);
console.error = (...a) => post({ t: 'log', k: 'Fehler', m: a.map(text).join(' ') });
console.warn = (...a) => post({ t: 'log', k: 'Warnung', m: a.map(text).join(' ') });
self.addEventListener('error', e => post({ t: 'log', k: 'Fehler', m: `${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})` }));
self.addEventListener('unhandledrejection', e => post({ t: 'log', k: 'Fehler', m: 'Promise: ' + text(e.reason) }));

let tolT = 0;
// keep only the intermediate data of the style in use (frees up to ~25 MB)
function freeStyles() {
  if (app.style !== 1) S.cO = S.cG = null;
  if (app.style !== 2) S.sV = S.sE = S.rowM = S.ringB = S.lastNeon = null;
  if (app.style === 0) S.ringA = null;
}
const commands = {
  cfg(d) {
    Object.assign(cfg, d.cfg);
    if (d.redraw) req(false);
  },
  photo(d) {
    prepare(d.W, d.H, d.buf);
    return { W: S.W, H: S.H };
  },
  restore(d) {
    return restore(d.st);
  },
  snapshot() {
    return snapshot();
  },
  tap(d) {
    doWand(d.x, d.y, false);
  },
  all() {
    doAll();
  },
  undo() {
    if (!S.undoStack.length) return;
    undoRaw();
    msg('Rückgängig gemacht.');
    req(false);
  },
  redo() {
    if (!S.redoStack.length) return;
    redoRaw();
    msg('Wiederhergestellt.');
    req(false);
  },
  clear() {
    clearAll();
    newBoulder();
    msg('Auswahl geleert (mit „Rückgängig“ zurückholbar).');
  },
  // "Nächster Boulder auf diesem Foto": empty selection, forget the colours of the last boulder
  next() {
    clearAll();
    newBoulder();
    S.lastSeed = null;
    S.seedOf = new Map();
    S.desc = new Map();
    S.foundIds = new Set();
    updateButtons();
  },
  // "Ähnliche entfernen"
  sim() {
    const ids = new Set(simOffer);
    if (!ids.size || !S.N) return;
    const op = { idx: [], prev: [] };
    for (let i = 0; i < S.N; i++) if (ids.has(S.label[i])) {
      op.idx.push(i);
      op.prev.push(S.label[i]);
      S.label[i] = 0;
    }
    pushOp(op);
    S.lastOp = null;
    msg(`${ids.size} ähnliche Griffe entfernt (mit „Rückgängig“ zurückholbar).`);
    req(false);
  },
  style(d) {
    app.style = d.style;
    freeStyles();
    if (S.N && (app.style === 1 && !S.cO || app.style === 2 && !S.sV)) {
      busy(true);
      buildStyle();
      busy(false);
    }
    render(false);
  },
  // the current picture in several styles (for a GIF); what the page shows stays as it is
  variants(d) {
    if (!S.N) return null;
    const style = app.style, showOrig = app.showOrig, bufs = [];
    hidden.on = true;
    app.showOrig = false;
    try {
      for (const st of d.styles) {
        app.style = st;
        buildStyle();
        render(false);
        bufs.push(S.out.slice().buffer);
      }
    } finally {
      app.style = style;
      app.showOrig = showOrig;
      freeStyles();
      buildStyle();
      render(false);
      hidden.on = false;
    }
    return { bufs, W: S.W, H: S.H };
  },
  orig(d) {
    app.showOrig = d.on;
    req(false);
  },
  // the tolerance slider was moved: remember it for this colour and redo the last tap / "Alle" with it
  tol(d) {
    cfg.tol = d.value;
    S.tolTouched = true;
    rememberTol();
    clearTimeout(tolT);
    tolT = setTimeout(() => {
      if (!S.lastOp || S.undoStack.length !== S.lastOp.len) return;
      const lo = S.lastOp;
      undoRaw();
      if (lo.kind === 'wand') doWand(lo.x, lo.y, true);else doAll();
    }, 150);
  },
  strokeStart(d) {
    startStroke(d.x, d.y, d.mode, d.s);
  },
  strokeTo(d) {
    if (app.stroke) strokeTo(d.x, d.y);
  },
  strokeEnd() {
    endStroke();
  },
  strokeCancel() {
    cancelStroke();
  },
  samState(d) {
    setSamState(d.v);
    if (d.v !== 'ready') samCancelAll();
  },
  buf(d) {
    giveBack(d.buf);
  },
  samMask(d) {
    samMaskResult(d.id, d.sm);
  },
  // draw the current state completely now (the reply comes after the picture)
  flush() {
    flushRender();
    return { idle: queueIdle() };
  },
  // memory of the current photo's data (typed arrays), in MB, per item
  stats() {
    return takeStats();
  },
  mem() {
    const o = {};
    let sum = 0;
    for (const [k, v] of Object.entries(S)) if (v && v.buffer instanceof ArrayBuffer) {
      o[k] = +(v.byteLength / 1e6).toFixed(1);
      sum += v.byteLength;
    }
    o.gesamt = +(sum / 1e6).toFixed(1);
    return o;
  },
  async fullres(d) {
    const bm = await fullResBitmap(d.bitmap, d.w, d.h);
    if (!bm || d.raw) return { bitmap: bm };
    // plain picture: turned into a JPG right here
    const c = new OffscreenCanvas(bm.width, bm.height);
    c.getContext('bitmaprenderer').transferFromImageBitmap(bm);
    return { blob: await c.convertToBlob({ type: 'image/jpeg', quality: QUAL }) };
  }
};

self.onmessage = async e => {
  const d = e.data;
  if (d.seq) seq.last = d.seq;
  try {
    const fn = commands[d.t];
    if (!fn) throw new Error('unbekannter Auftrag: ' + d.t);
    const r = await fn(d);
    if (d.rid) post({ t: 'reply', rid: d.rid, r }, r && r.runs ? [r.runs.buffer] : r && r.bitmap ? [r.bitmap] : r && r.bufs ? r.bufs : []);
    if (d.seq) tick();
  } catch (err) {
    console.error(err);
    if (d.rid) post({ t: 'reply', rid: d.rid, error: String(err && err.message || err) });
  }
};
post({ t: 'up' });
