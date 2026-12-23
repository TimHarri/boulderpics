// BoulderPics – Speichern und Teilen.
import { $, cv, msg } from './dom.js';
import { app } from './state.js';
import { showNext } from './controls.js';
import { busy } from './dom.js';
import { P, call, send, upToDate, hooks } from './engine.js';
import { log } from './log.js';

let dl = null;
(async () => {
  try {
    if (window.claude && claude.use) dl = await claude.use('downloads');
  } catch (e) {
    dl = null;
  }
})();
async function deliver(b, name, info) {
  log('Info', `Gespeichert: ${info || P.W + ' × ' + P.H}, ${Math.round(b.size / 1024)} KB`);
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
    showNext();
    return;
  }
  if (dl) {
    try {
      await dl.save({
        filename: name,
        data: b
      });
      msg('Gespeichert: ' + name);
      showNext();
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
  showNext();
}
function fileName() {
  const d = new Date(),
    p = n => String(n).padStart(2, '0');
  return `boulderpics-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.jpg`;
} // share the finished picture through the phone's share menu (only where the browser can share files)
const canShareFiles = (() => {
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
async function shareBlob(b) {
  try {
    await navigator.share({
      files: [new File([b], fileName(), {
        type: 'image/jpeg'
      })]
    });
    msg('Geteilt.');
    log('Info', `Geteilt: ${Math.round(b.size / 1024)} KB`);
    showNext();
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    log('Warnung', 'Teilen fehlgeschlagen: ' + (err && (err.name + ' ' + err.message)));
    msg('Teilen ging nicht – bitte nochmal tippen oder „Speichern“ nutzen.', true);
  }
}
// "In Originalauflösung speichern": prepared on demand (takes a few seconds), then kept until the picture changes
export const QUAL = 0.92;
// the finished JPG is prepared in the background after every change, so saving can start at once
let encT = 0;
export function scheduleEncode() {
  clearTimeout(encT);
  const v = P.frameVer;
  encT = setTimeout(() => {
    if (v !== P.frameVer || app.showOrig || !upToDate()) return;
    cv.toBlob(b => {
      if (b && v === P.frameVer) P.ready = { v, b };
    }, 'image/jpeg', QUAL);
  }, 500);
}
hooks.frame.push(fast => {
  if (!fast) scheduleEncode();
});
const readyNow = () => P.ready && P.ready.v === P.frameVer && upToDate() && !app.showOrig;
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
const fullReady = () => P.readyFull && P.readyFull.v === P.frameVer && upToDate();
async function makeFull() {
  const src = P.src, size = fullSize();
  busy(true);
  try {
    const t0 = performance.now();
    await call('flush');
    const v = P.frameVer;
    // the page reads the original (turned upright like on screen), the engine puts the picture together
    const bitmap = await createImageBitmap(await decode(src));
    const r = await call('fullres', { bitmap, w: size.w, h: size.h }, [bitmap]);
    if (!r || !r.blob || src !== P.src) return null;
    log('Info', `Originalauflösung ${size.w}×${size.h} erstellt in ${Math.round(performance.now() - t0)} ms`);
    P.readyFull = { v, b: r.blob, info: size.w + ' × ' + size.h };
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
  const v = P.frameVer;
  cv.toBlob(b => {
    if (b) P.ready = { v, b };
  }, 'image/jpeg', QUAL);
});
$('save').addEventListener('click', async () => {
  if (!P.N) return;
  const name = fileName();
  if (wantFull()) {
    if (fullReady()) { deliver(P.readyFull.b, name, P.readyFull.info); return; }
    msg('Bild in Originalauflösung wird erstellt …');
    const r = await makeFull();
    if (r) { deliver(r.b, name, r.info); return; }
  }
  // already prepared: hand it over right inside the tap (fastest, may even skip the confirmation)
  if (readyNow()) {
    deliver(P.ready.b, name);
    return;
  }
  msg('Bild wird vorbereitet …');
  await finalPicture();
  const v = P.frameVer;
  cv.toBlob(b => {
    if (!b) {
      msg('Export fehlgeschlagen.', true);
      return;
    }
    P.ready = { v, b };
    deliver(b, name);
  }, 'image/jpeg', QUAL);
});
// app updates: a new version is fetched in the background and offered here; reload only when the user taps
