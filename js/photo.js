// BoulderPics – Foto öffnen: lesen, in Arbeitsauflösung zeichnen und an den Rechenkern geben.
import { $, MAXS, busy, ctx, cv, msg, stage } from './dom.js';
import { app } from './state.js';
import { samEncode, samStart, showAi } from './ai.js';
import { fit } from './view.js';
import { DB, saveNow } from './storage.js';
import { log } from './log.js';
import { P, call } from './engine.js';

$('file').addEventListener('change', e => {
  const f = e.target.files[0];
  if (f) load(f);
  e.target.value = '';
});
$('new').addEventListener('click', () => $('file').click());
stage.addEventListener('dragover', e => {
  e.preventDefault();
  $('empty').classList.add('drag');
});
stage.addEventListener('dragleave', () => $('empty').classList.remove('drag'));
stage.addEventListener('drop', e => {
  e.preventDefault();
  $('empty').classList.remove('drag');
  const f = e.dataTransfer.files[0];
  if (f && f.type.startsWith('image/')) load(f);
});
let loading = 0;
// after: called once the engine has prepared the photo (used by "Letzte Bearbeitung fortsetzen")
export function load(f, after) {
  const url = URL.createObjectURL(f),
    img = new Image(),
    t0 = performance.now(),
    my = ++loading;
  busy(true);
  img.onload = () => {
    setTimeout(async () => {
      URL.revokeObjectURL(url);
      if (my !== loading) return;   // another photo was chosen meanwhile
      try {
        const { W, H } = show(img, f);
        // the engine works on its own copy; the page keeps one for the AI model
        const buf = P.orig.slice().buffer;
        await call('photo', { W, H, buf }, [buf]);
        if (my !== loading) return;
        log('Info', `Foto geladen: ${img.naturalWidth}×${img.naturalHeight}, bearbeitet in ${W}×${H}, ${Math.round(performance.now() - t0)} ms${after ? ' (fortgesetzt)' : ''}`);
        busy(false);
        msg('Tippe jetzt die Griffe des Boulders an.');
        if (after) await after();else {
          DB.put('photo', { blob: f, t: Date.now() }).catch(() => {});
          saveNow();
        }
      } catch (err) {
        console.error(err);
        busy(false);
        app.restoring = false;
        msg('Das Bild konnte nicht verarbeitet werden.', true);
      }
    }, 20);
  };
  img.onerror = () => {
    busy(false);
    URL.revokeObjectURL(url);
    app.restoring = false;
    log('Warnung', `Foto konnte nicht geöffnet werden (${f.type || 'unbekannter Typ'}, ${Math.round(f.size / 1024)} KB)`);
    msg('Das Bild konnte nicht geöffnet werden.', true);
  };
  img.src = url;
}
// draw the photo in working resolution (exactly as before the engine moved into the background) and set up the view
function show(img, f) {
  const r = Math.min(1, MAXS / Math.max(img.naturalWidth, img.naturalHeight));
  const W = Math.round(img.naturalWidth * r),
    H = Math.round(img.naturalHeight * r);
  cv.width = W;
  cv.height = H;
  cv.style.width = W + 'px';
  cv.style.height = H + 'px';
  ctx.drawImage(img, 0, 0, W, H);
  Object.assign(P, {
    W, H, N: W * H,
    orig: new Uint8ClampedArray(ctx.getImageData(0, 0, W, H).data),
    // keep the original file: "In Originalauflösung speichern" reads it again when saving
    src: f, srcW: img.naturalWidth, srcH: img.naturalHeight,
    ready: null, readyFull: null, upto: 0, idle: false, fast: false
  });
  $('empty').style.display = 'none';
  cv.style.display = 'block';
  for (const id of ['zoom', 'acts', 'eye', 'modes']) $(id).style.display = 'flex';
  $('outWrap').style.display = 'none';
  $('nextWrap').style.display = 'none';
  $('simWrap').style.display = 'none';
  for (const id of ['orig', 'comic', 'clear', 'save', 'share']) $(id).disabled = false;
  fit();
  samStart();
  samEncode();
  showAi();
  return { W, H };
}
