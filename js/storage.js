// BoulderPics – Automatisch sichern und „Letzte Bearbeitung fortsetzen“ (IndexedDB).
import { $, msg } from './dom.js';
import { S } from './session.js';
import { app } from './state.js';
import { showVals } from './settings.js';
import { updateButtons } from './history.js';
import { render } from './render.js';
import { load } from './photo.js';
// photo and selection are kept on the phone (IndexedDB), so closing the app or an update loses nothing.
// The selection is stored as runs (start, length, id): a few KB instead of several MB.
export const DB = (() => {
  let p = null;
  const open = () => p || (p = new Promise((res, rej) => {
    const r = indexedDB.open('boulderpics', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const tx = (m, f) => open().then(db => new Promise((res, rej) => {
    const t = db.transaction('kv', m),
      q = f(t.objectStore('kv'));
    t.oncomplete = () => res(q.result);
    t.onerror = t.onabort = () => rej(t.error);
  }));
  return {
    get: k => tx('readonly', st => st.get(k)),
    put: (k, v) => tx('readwrite', st => st.put(v, k))
  };
})();
let saveT = 0;
function snapshot() {
  const { W, H, N, label } = S;
  const runs = [];
  for (let i = 0; i < N;) {
    const v = label[i];
    if (!v) {
      i++;
      continue;
    }
    let j = i + 1;
    while (j < N && label[j] === v) j++;
    runs.push(i, j - i, v);
    i = j;
  }
  return {
    W,
    H,
    runs: Int32Array.from(runs),
    nextId: S.nextId,
    seedOf: [...S.seedOf],
    desc: [...S.desc],
    foundIds: [...S.foundIds],
    lastSeed: S.lastSeed,
    curCls: S.curCls,
    tol: +$('tol').value,
    t: Date.now()
  };
}
export function saveNow() {
  const { N } = S;
  clearTimeout(saveT);
  saveT = 0;
  if (!N || app.restoring) return Promise.resolve();
  try {
    return DB.put('state', snapshot()).catch(() => {});
  } catch (e) {
    return Promise.resolve();
  }
}
export function scheduleSave() {
  const { N } = S;
  if (!N || app.restoring) return;
  clearTimeout(saveT);
  saveT = setTimeout(saveNow, 1200);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && saveT) saveNow();
});
window.addEventListener('pagehide', () => {
  if (saveT) saveNow();
});
async function resume() {
  let ph, st;
  try {
    ph = await DB.get('photo');
    st = await DB.get('state');
  } catch (e) {}
  if (!ph || !ph.blob) {
    msg('Keine gespeicherte Bearbeitung gefunden.', true);
    return;
  }
  app.restoring = true;
  load(ph.blob, () => {
    if (st && st.W === S.W && st.H === S.H) {
      const r = st.runs;
      for (let k = 0; k < r.length; k += 3) S.label.fill(r[k + 2], r[k], r[k] + r[k + 1]);
      S.nextId = st.nextId;
      S.seedOf = new Map(st.seedOf);
      S.desc = new Map(st.desc);
      S.foundIds = new Set(st.foundIds);
      S.lastSeed = st.lastSeed;
      S.curCls = st.curCls || null;
      if (st.tol) {
        $('tol').value = st.tol;
        showVals();
      }
      updateButtons();
      render(false);
      msg('Letzte Bearbeitung wiederhergestellt.');
    }
    app.restoring = false;
  });
}
$('resume').addEventListener('click', resume);
(async () => {
  try {
    if (sessionStorage.getItem('bp-resume')) {
      sessionStorage.removeItem('bp-resume');
      resume();
      return;
    }
    const st = await DB.get('state'),
      ph = await DB.get('photo');
    if (S.N || !ph || !st || !st.runs || !st.runs.length) return;
    const d = new Date(st.t),
      p2 = n => String(n).padStart(2, '0');
    $('resumeT').textContent = `vom ${p2(d.getDate())}.${p2(d.getMonth() + 1)}. um ${p2(d.getHours())}:${p2(d.getMinutes())} Uhr`;
    $('resume').hidden = false;
  } catch (e) {}
})();
