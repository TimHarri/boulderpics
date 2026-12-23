// BoulderPics – Speichern und Teilen.
import { $, cv, msg } from './dom.js';
import { S } from './session.js';
import { app } from './state.js';
import { QUAL, flushRender, render, renderPending } from './render.js';
import { showNext } from './controls.js';

let dl = null;
(async () => {
  try {
    if (window.claude && claude.use) dl = await claude.use('downloads');
  } catch (e) {
    dl = null;
  }
})();
async function deliver(b, name) {
  if (!dl && window.top === window) {
    const a = document.createElement('a'),
      u = URL.createObjectURL(b);
    a.href = u;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
    msg('Gespeichert: ' + name);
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
    showNext();
  } catch (err) {
    if (err && err.name === 'AbortError') return;
    msg('Teilen ging nicht – bitte nochmal tippen oder „Speichern“ nutzen.', true);
  }
}
$('share').addEventListener('click', () => {
  if (!S.N) return;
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
$('save').addEventListener('click', () => {
  if (!S.N) return;
  const name = fileName();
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
