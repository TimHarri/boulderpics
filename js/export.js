// BoulderPics – Speichern und Teilen.
import { $, cv, msg } from './dom.js';
import { app } from './state.js';
import { saved } from './queue.js';
import { busy } from './dom.js';
import { P, call, send, upToDate, hooks } from './engine.js';
import { log } from './log.js';
import { composing, composeBlob, opts, onOptsChange } from './compose.js';

let dl = null;
(async () => {
  try {
    if (window.claude && claude.use) dl = await claude.use('downloads');
  } catch (e) {
    dl = null;
  }
})();
// drawing times since the last save, e.g. "normal Ø 85 ms (max 120, 12×)" – shows how fast the phone is
async function logStats() {
  try {
    const st = await call('stats');
    const p = Object.entries(st || {}).map(([k, s]) => `${k} Ø ${Math.round(s.sum / s.n)} ms (max ${Math.round(s.max)}, ${s.n}×)`);
    if (p.length) log('Info', 'Zeichnen: ' + p.join(', '));
  } catch (e) {}
}
// mark: counts as "photo saved" (photo list, "Nächster Boulder"); not for a GIF
export async function deliver(b, name, info, mark = true) {
  const pid = P.pid;
  log('Info', `Gespeichert: ${info || P.W + ' × ' + P.H}, ${Math.round(b.size / 1024)} KB`);
  logStats();
  if (!dl && window.top === window) {
    const a = document.createElement('a'),
      u = URL.createObjectURL(b);
    a.href = u;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
    msg('Gespeichert' + (info ? ' (' + info + ')' : '') + ': ' + name);
    if (mark) saved(pid);
    return;
  }
  if (dl) {
    try {
      await dl.save({
        filename: name,
        data: b
      });
      msg('Gespeichert: ' + name);
      if (mark) saved(pid);
      return;
    } catch (err) {
      if (err && err.code === 'declined') {
        msg('Speichern abgebrochen.');
        return;
      }
    }
  }
  const img = $('outImg');
  if (img.src) URL.revokeObjectURL(img.src);
  img.src = URL.createObjectURL(b);
  $('outWrap').style.display = 'grid';
  $('outWrap').scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });
  msg('Fertig – Bild unten speichern.');
  if (mark) saved(pid);
}
export function fileName(ext = 'jpg') {
  const d = new Date(),
    p = n => String(n).padStart(2, '0');
  return `boulderpics-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${ext}`;
} // share the finished picture through the phone's share menu (only where the browser can share files)
export const canShareFiles = (() => {
  try {
    return window.top === window && !!navigator.canShare && navigator.canShare({
      files: [new File([new Blob(['x'], {
        type: 'image/jpeg'
      })], 't.jpg', {
        type: 'image/jpeg'
      })]
    });
  } catch (e) {
    return false;
  }
})();
if (canShareFiles) $('share').hidden = false;
export async function shareBlob(b, ext = 'jpg') {
  const pid = P.pid;
  try {
    await navigator.share({
      files: [new File([b], fileName(ext), {
        type: b.type || 'image/jpeg'
      })]
    });
    msg('Geteilt.');
    log('Info', `Geteilt: ${Math.round(b.size / 1024)} KB`);
    logStats();
    if (ext === 'jpg') saved(pid);
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    log('Warnung', 'Teilen fehlgeschlagen: ' + (err && (err.name + ' ' + err.message)));
    msg('Teilen ging nicht – bitte nochmal tippen oder „Speichern“ nutzen.', true);
    return false;
  }
}
// "In Originalauflösung speichern": prepared on demand (takes a few seconds), then kept until the picture changes
export const QUAL = 0.92;
// the finished JPG is prepared in the background after every change, so saving can start at once
// The picture on screen as JPG – with crop, format, text and logo when any of them is set.
// stamp: picture version and option version it was made for
const stamp = () => P.frameVer + ':' + opts.ver;
async function encodeScreen() {
  if (composing()) {
    const r = await composeBlob(cv, QUAL);
    return { b: r.blob, info: r.w + ' × ' + r.h };
  }
  const b = await new Promise(res => cv.toBlob(res, 'image/jpeg', QUAL));
  return b && { b, info: null };
}
let encT = 0;
export function scheduleEncode() {
  clearTimeout(encT);
  const v = stamp();
  encT = setTimeout(async () => {
    if (v !== stamp() || app.showOrig || !upToDate()) return;
    const r = await encodeScreen();
    if (r && v === stamp()) P.ready = { v, ...r };
  }, 500);
}
hooks.frame.push(fast => {
  if (!fast) scheduleEncode();
});
// new crop, format or text: prepared pictures are out of date
onOptsChange(() => {
  P.ready = P.readyFull = null;
  scheduleEncode();
});
const readyNow = () => P.ready && P.ready.v === stamp() && upToDate() && !app.showOrig;
// make sure the picture on screen is final (the engine draws everything still pending first)
async function finalPicture() {
  if (app.showOrig) {
    app.showOrig = false;
    send('orig', { on: false });
  }
  await call('flush');
}

// "In Originalauflösung speichern": size of the saved picture (null: no gain, or Comic/Synthwave)
const MAXFULL = 4096;
function fullSize() {
  if (!P.src || app.style !== 0) return null;
  const sc = Math.min(1, MAXFULL / Math.max(P.srcW, P.srcH));
  const w = Math.round(P.srcW * sc), h = Math.round(P.srcH * sc);
  return w > P.W * 1.05 ? { w, h } : null;
}
function decode(blob) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(blob), img = new Image();
    img.onload = () => { URL.revokeObjectURL(u); res(img); };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Foto konnte nicht neu gelesen werden')); };
    img.src = u;
  });
}
// prepared on demand (takes a few seconds), then kept until the picture changes
const wantFull = () => $('fullres').checked && !app.showOrig && !!fullSize();
const fullReady = () => P.readyFull && P.readyFull.v === stamp() && upToDate();
async function makeFull() {
  const src = P.src, size = fullSize();
  busy(true);
  try {
    const t0 = performance.now();
    await call('flush');
    const v = stamp(), comp = composing();
    // the page reads the original (turned upright like on screen), the engine puts the picture together;
    // with crop/format/text the engine hands back the picture itself, so it is turned into a JPG only once
    const bitmap = await createImageBitmap(await decode(src));
    const r = await call('fullres', { bitmap, w: size.w, h: size.h, raw: comp }, [bitmap]);
    if (!r || !(r.blob || r.bitmap) || src !== P.src) return null;
    let b = r.blob, info = size.w + ' × ' + size.h;
    if (comp) {
      const c = await composeBlob(r.bitmap, QUAL);
      r.bitmap.close();
      b = c.blob;
      info = c.w + ' × ' + c.h;
    }
    log('Info', `Originalauflösung ${info} erstellt in ${Math.round(performance.now() - t0)} ms`);
    P.readyFull = { v, b, info };
    return P.readyFull;
  } catch (e) {
    console.error(e);
    msg('Originalauflösung ging nicht – es wird normal gespeichert.', true);
    return null;
  } finally {
    busy(false);
  }
}
$('share').addEventListener('click', async () => {
  if (!P.N) return;
  if (wantFull()) {
    if (fullReady()) { shareBlob(P.readyFull.b); return; }   // must start inside the tap
    msg('Bild in Originalauflösung wird vorbereitet …');
    if (await makeFull()) { msg('Fertig – jetzt nochmal auf Teilen tippen.'); return; }
  }
  if (readyNow()) {
    shareBlob(P.ready.b);
    return;
  } // must start inside the tap
  msg('Bild wird vorbereitet – gleich nochmal auf Teilen tippen.');
  await finalPicture();
  const v = stamp(), r = await encodeScreen();
  if (r) P.ready = { v, ...r };
});
$('save').addEventListener('click', async () => {
  if (!P.N) return;
  const name = fileName(), src = P.src;
  if (wantFull()) {
    if (fullReady()) { deliver(P.readyFull.b, name, P.readyFull.info); return; }
    msg('Bild in Originalauflösung wird erstellt …');
    const r = await makeFull();
    if (src !== P.src) return;   // another photo was opened meanwhile
    if (r) { deliver(r.b, name, r.info); return; }
  }
  // already prepared: hand it over right inside the tap (fastest, may even skip the confirmation)
  if (readyNow()) {
    deliver(P.ready.b, name, P.ready.info);
    return;
  }
  msg('Bild wird vorbereitet …');
  await finalPicture();
  const v = stamp(), r = await encodeScreen();
  if (src !== P.src) return;
  if (!r) {
    msg('Export fehlgeschlagen.', true);
    return;
  }
  P.ready = { v, ...r };
  deliver(r.b, name, r.info);
});
// app updates: a new version is fetched in the background and offered here; reload only when the user taps
