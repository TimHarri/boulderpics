// BoulderPics – Verbindung zum Rechenkern. Der Rechenkern (js/engine/) läuft als eigener Hintergrundprozess,
// damit die Bedienung auch während längerer Berechnungen flüssig bleibt. Die Seite schickt Aufträge und zeigt
// die fertigen Bilder an; Meldungen und Knopf-Zustände kommen vom Rechenkern zurück.
import { $, cv, ctx, msg, busy } from './dom.js';
import { log } from './log.js';

// other parts of the page register here what should happen on events of the engine
// (keeps this module free of imports of the page's modules, so they can be loaded in any order)
export const hooks = {
  frame: [],            // fn(fast) after a picture was drawn
  sliderSet: null,      // fn(id) when the engine moved a slider
  samMask: null,        // async fn(x, y) -> {logits, w, h, scale} | null
  cfg: null,            // fn() -> current settings of the page
  inList: null          // fn(pid) -> photo belongs to the photo list
};

// what the page knows about the current photo
export const P = {
  N: 0, W: 0, H: 0,       // working resolution
  pid: undefined, crop: null, // the photo's own number, crop frame
  src: null, srcW: 0, srcH: 0, // original file (for "In Originalauflösung speichern")
  orig: null,             // working-resolution pixels (for the AI model)
  frameVer: 0,            // counts the pictures received
  upto: 0, idle: true, fast: false, // state of the last picture
  ready: null, readyFull: null // finished JPGs for this picture
};

const worker = new Worker(new URL('./engine/worker.js', import.meta.url), { type: 'module' });
let seq = 0, rid = 0;
const waiting = new Map();

// a job for the engine; quiet = doesn't change the picture
export function send(t, data = {}, transfer = [], quiet = false) {
  worker.postMessage({ t, seq: quiet ? 0 : ++seq, ...data }, transfer);
}
// a job with an answer
export function call(t, data = {}, transfer = []) {
  return new Promise((res, rej) => {
    const id = ++rid;
    waiting.set(id, { res, rej });
    worker.postMessage({ t, seq: ++seq, rid: id, ...data }, transfer);
  });
}
// the picture on screen shows everything that was asked for, completely drawn
export function upToDate() {
  return P.upto >= seq && P.idle && !P.fast;
}
// for automatic tests: nothing is waiting or being calculated
window.__bp = { idle: () => upToDate() && waiting.size === 0 };

// all settings the engine needs (collected by settings.js)
export function sendCfg(redraw) {
  if (hooks.cfg) send('cfg', { cfg: hooks.cfg(), redraw: !!redraw }, [], !redraw);
}

worker.onmessage = async e => {
  const d = e.data;
  switch (d.t) {
    case 'frame': {
      if (cv.width !== d.W || cv.height !== d.H) { cv.width = d.W; cv.height = d.H; }
      ctx.putImageData(new ImageData(new Uint8ClampedArray(d.buf), d.W, d.H), 0, 0);
      send('buf', { buf: d.buf }, [d.buf], true);   // the canvas has copied it: the engine may reuse the buffer
      P.frameVer++;
      P.upto = d.upto; P.idle = d.idle; P.fast = d.fast;
      for (const fn of hooks.frame) fn(d.fast);
      break;
    }
    case 'dom': {
      const el = document.getElementById(d.id);
      if (!el) break;
      if (d.prop.startsWith('style.')) el.style[d.prop.slice(6)] = d.value;else el[d.prop] = d.value;
      if (d.prop === 'value' && hooks.sliderSet) hooks.sliderSet(d.id);
      break;
    }
    case 'msg': msg(d.text, d.warn); break;
    case 'busy': busy(d.on); break;
    case 'reply': {
      const w = waiting.get(d.rid);
      waiting.delete(d.rid);
      if (w) d.error ? w.rej(new Error(d.error)) : w.res(d.r);
      break;
    }
    // the engine needs an outline from the AI model (which the page runs)
    case 'samMask': {
      const out = hooks.samMask ? await hooks.samMask(d.x, d.y) : null;
      send('samMask', { id: d.id, sm: out }, out ? [out.logits.buffer] : [], true);
      break;
    }
    case 'cls': window.__lastCls = d.cls; break;
    case 'tolMem': try { localStorage.setItem('bp-tolcol', JSON.stringify(d.mem)); } catch (err) {} break;
    case 'log': log(d.k, 'Rechenkern: ' + d.m); break;
    case 'tick': P.upto = d.upto; P.idle = d.idle; break;
    case 'up': break;
  }
};
worker.onerror = e => {
  log('Fehler', 'Rechenkern konnte nicht starten: ' + (e.message || 'unbekannter Fehler'));
  msg('Die Bildberechnung konnte nicht starten – bitte die App neu laden.', true);
};
// called once all modules are loaded (settings are read from the page then)
export function startEngine() {
  sendCfg(false);
}
