// BoulderPics – Foto öffnen: lesen, in Arbeitsauflösung zeichnen und an den Rechenkern geben.
import { $, MAXS, busy, ctx, cv, msg } from './dom.js';
import { app } from './state.js';
import { samEncode, samStart, showAi } from './ai.js';
import { fit } from './view.js';
import { DB, saveNow } from './storage.js';
import { log } from './log.js';
import { P, call } from './engine.js';

let loading = 0;
// pid: the photo's own number (photo and saved state must belong together);
// after: called once the engine has prepared the photo, to bring back a saved state;
// keep: the photo is already the stored one, no need to write it again.
// Resolves to true when the photo is shown, false when it couldn't be opened or another one was chosen meanwhile.
export function load(f, { pid, after, keep } = {}) {
  const url = URL.createObjectURL(f),
    img = new Image(),
    t0 = performance.now(),
    my = ++loading;
  app.restoring = !!after;   // nothing is saved while an old state is being brought back
  busy(true);
  return new Promise(done => {
    const fail = text => {
      if (my === loading) {
        busy(false);
        app.restoring = false;
        msg(text, true);
      }
      done(false);
    };
    img.onload = () => {
      setTimeout(async () => {
        URL.revokeObjectURL(url);
        if (my !== loading) return done(false);   // another photo was chosen meanwhile
        try {
          const { W, H } = show(img, f, pid);
          // the engine works on its own copy; the page keeps one for the AI model
          const buf = P.orig.slice().buffer;
          await call('photo', { W, H, buf }, [buf]);
          if (my !== loading) return done(false);
          log('Info', `Foto geladen: ${img.naturalWidth}×${img.naturalHeight}, bearbeitet in ${W}×${H}, ${Math.round(performance.now() - t0)} ms${after ? ' (fortgesetzt)' : ''}`);
          busy(false);
          msg('Tippe jetzt die Griffe des Boulders an.');
          if (after) {
            await after();
            if (my !== loading) return done(false);
            app.restoring = false;
          }
          if (!keep) {
            DB.put('photo', { blob: f, pid, t: Date.now() }).catch(() => {});
            saveNow();
          }
          done(true);
        } catch (err) {
          console.error(err);
          fail('Das Bild konnte nicht verarbeitet werden.');
        }
      }, 20);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      log('Warnung', `Foto konnte nicht geöffnet werden (${f.type || 'unbekannter Typ'}, ${Math.round(f.size / 1024)} KB)`);
      fail('Das Bild konnte nicht geöffnet werden.');
    };
    img.src = url;
  });
}
// draw the photo in working resolution (exactly as before the engine moved into the background) and set up the view
function show(img, f, pid) {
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
    src: f, pid, crop: null, srcW: img.naturalWidth, srcH: img.naturalHeight,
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
