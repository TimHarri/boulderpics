// BoulderPics – Speichern und Teilen.
import { $, cv, msg } from './dom.js';
import { S } from './session.js';
import { app } from './state.js';
import { QUAL, flushRender, render, renderPending } from './render.js';
import { showNext } from './controls.js';
import { fullResBlob, fullSize } from './fullres.js';
import { busy } from './dom.js';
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
  log('Info', `Gespeichert: ${info || S.W + ' × ' + S.H}, ${Math.round(b.size / 1024)} KB`);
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
const wantFull = () => $('fullres').checked && !app.showOrig && !!fullSize();
const fullReady = () => S.readyFull && S.readyFull.v === S.renderVer && !renderPending();
async function makeFull() {
  const ss = S, v = S.renderVer;
  busy(true);
  try {
    const t0 = performance.now(), r = await fullResBlob();
    if (r) log('Info', `Originalauflösung ${r.w}×${r.h} erstellt in ${Math.round(performance.now() - t0)} ms`);
    if (r && ss === S) S.readyFull = { v, b: r.blob, info: r.w + ' × ' + r.h };
    return r && ss === S ? S.readyFull : null;
  } catch (e) {
    console.error(e);
    msg('Originalauflösung ging nicht – es wird normal gespeichert.', true);
    return null;
  } finally {
    busy(false);
  }
}
$('share').addEventListener('click', async () => {
  if (!S.N) return;
  if (wantFull()) {
    if (fullReady()) { shareBlob(S.readyFull.b); return; }   // must start inside the tap
    msg('Bild in Originalauflösung wird vorbereitet …');
    if (await makeFull()) { msg('Fertig – jetzt nochmal auf Teilen tippen.'); return; }
  }
  if (S.ready && S.ready.v === S.renderVer && !app.showOrig && !renderPending()) {
    shareBlob(S.ready.b);
    return;
  } // must start inside the tap
  if (app.showOrig) {
    app.showOrig = false;
    render(false);
  } else if (renderPending()) flushRender();
  msg('Bild wird vorbereitet – gleich nochmal auf Teilen tippen.');
  cv.toBlob(b => {
    if (b) S.ready = {
      v: S.renderVer,
      b
    };
  }, 'image/jpeg', QUAL);
});
$('save').addEventListener('click', async () => {
  if (!S.N) return;
  const name = fileName();
  if (wantFull()) {
    if (fullReady()) { deliver(S.readyFull.b, name, S.readyFull.info); return; }
    msg('Bild in Originalauflösung wird erstellt …');
    const r = await makeFull();
    if (r) { deliver(r.b, name, r.info); return; }
  }
  // already prepared: hand it over right inside the tap (fastest, may even skip the confirmation)
  if (S.ready && S.ready.v === S.renderVer && !app.showOrig && !renderPending()) {
    deliver(S.ready.b, name);
    return;
  }
  if (app.showOrig) {
    app.showOrig = false;
    render(false);
  } else if (renderPending()) flushRender();
  msg('Bild wird vorbereitet …');
  cv.toBlob(b => {
    if (!b) {
      msg('Export fehlgeschlagen.', true);
      return;
    }
    S.ready = {
      v: S.renderVer,
      b
    };
    deliver(b, name);
  }, 'image/jpeg', QUAL);
});
// app updates: a new version is fetched in the background and offered here; reload only when the user taps
