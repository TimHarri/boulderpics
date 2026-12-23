// BoulderPics – Foto laden und für die Bearbeitung vorbereiten (Farbwerte, Weißabgleich, neue Sitzung).
import { $, MAXS, busy, ctx, cv, msg, stage } from './dom.js';
import { S, newSession, setSession } from './session.js';
import { app } from './state.js';
import { updateButtons } from './history.js';
import { newBoulder } from './tolerance.js';
import { samEncode, samStart, showAi } from './ai.js';
import { buildStyle } from './styles.js';
import { render } from './render.js';
import { fit } from './view.js';
import { DB, saveNow } from './storage.js';
import { log } from './log.js';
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
export function load(f, after) {
  const url = URL.createObjectURL(f),
    img = new Image();
  busy(true);
  const t0 = performance.now();
  img.onload = () => {
    setTimeout(() => {
      prepare(img);
      log('Info', `Foto geladen: ${img.naturalWidth}×${img.naturalHeight}, bearbeitet in ${S.W}×${S.H}, ${Math.round(performance.now() - t0)} ms${after ? ' (fortgesetzt)' : ''}`);
      // keep the original file: "In Originalauflösung speichern" reads it again when saving
      S.src = f;
      S.srcW = img.naturalWidth;
      S.srcH = img.naturalHeight;
      URL.revokeObjectURL(url);
      busy(false);
      if (after) after();else {
        DB.put('photo', {
          blob: f,
          t: Date.now()
        }).catch(() => {});
        saveNow();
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
function prepare(img) {
  setSession(newSession()); // everything belonging to the previous photo is dropped at once
  const r = Math.min(1, MAXS / Math.max(img.naturalWidth, img.naturalHeight));
  S.W = Math.round(img.naturalWidth * r);
  S.H = Math.round(img.naturalHeight * r);
  S.N = S.W * S.H;
  cv.width = S.W;
  cv.height = S.H;
  cv.style.width = S.W + 'px';
  cv.style.height = S.H + 'px';
  ctx.drawImage(img, 0, 0, S.W, S.H);
  S.orig = new Uint8ClampedArray(ctx.getImageData(0, 0, S.W, S.H).data);
  S.gray = new Uint8Array(S.N);
  S.Lc = new Float32Array(S.N);
  S.Ac = new Float32Array(S.N);
  S.Bc = new Float32Array(S.N);
  S.Pa = new Float32Array(S.N);
  S.Pb = new Float32Array(S.N);
  S.Cn = new Float32Array(S.N);
  S.label = new Int32Array(S.N);
  S.alpha = new Uint8Array(S.N);
  S.tmp = new Uint8Array(S.N);
  S.stamp = new Uint32Array(S.N);
  S.queue = new Int32Array(S.N);
  const { N, orig, gray, Lc, Ac, Bc, Pa, Pb, Cn } = S;
  const lin = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    lin[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  for (let i = 0, j = 0; i < N; i++, j += 4) {
    const R = orig[j],
      G = orig[j + 1],
      B = orig[j + 2];
    gray[i] = Math.round(0.299 * R + 0.587 * G + 0.114 * B);
    const r1 = lin[R],
      g1 = lin[G],
      b1 = lin[B];
    const fx = f((0.4124 * r1 + 0.3576 * g1 + 0.1805 * b1) / 0.95047),
      fy = f(0.2126 * r1 + 0.7152 * g1 + 0.0722 * b1),
      fz = f((0.0193 * r1 + 0.1192 * g1 + 0.9505 * b1) / 1.08883);
    Lc[i] = 116 * fy - 16;
    Ac[i] = 500 * (fx - fy);
    Bc[i] = 200 * (fy - fz);
  }
  // white balance: what does "grey" look like in this photo (warm hall lights tint the wall)?
  {
    const sa = [],
      sb = [];
    for (let i = 0; i < N; i += 7) {
      if (Lc[i] > 25 && Lc[i] < 92 && Math.hypot(Ac[i], Bc[i]) < 15) {
        sa.push(Ac[i]);
        sb.push(Bc[i]);
      }
    }
    const med = v => {
      v.sort((p, q) => p - q);
      return v.length ? v[v.length >> 1] : 0;
    };
    S.A0 = med(sa);
    S.B0 = med(sb);
    // Cn: how colourful a pixel is compared with the photo's grey; the colour comparison itself uses the raw values
    for (let i = 0; i < N; i++) {
      const Ld = Math.max(Lc[i], 20);
      Pa[i] = Ac[i] / Ld;
      Pb[i] = Bc[i] / Ld;
      Cn[i] = Math.hypot(Ac[i] - S.A0, Bc[i] - S.B0);
    }
  }
  S.idata = ctx.createImageData(S.W, S.H);
  S.out = S.idata.data;
  S.gen = 0;
  S.nextId = 1;
  S.undoStack = [];
  S.redoStack = [];
  S.lastOp = null;
  newBoulder();
  S.lastSeed = null;
  S.seedOf = new Map();
  S.desc = new Map();
  S.foundIds = new Set();
  $('empty').style.display = 'none';
  cv.style.display = 'block';
  for (const id of ['zoom', 'acts', 'eye', 'modes']) $(id).style.display = 'flex';
  $('outWrap').style.display = 'none';
  $('nextWrap').style.display = 'none';
  $('simWrap').style.display = 'none';
  S.cO = S.cG = S.ringA = S.ringB = S.sV = S.sE = S.rowM = S.lastNeon = null;
  if (app.style) buildStyle();
  for (const id of ['orig', 'comic', 'clear', 'save', 'share']) $(id).disabled = false;
  updateButtons();
  fit();
  render(false);
  samStart();
  samEncode();
  showAi();
  msg('Tippe jetzt die Griffe des Boulders an.');
}
