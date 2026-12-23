// BoulderPics – Automatisch sichern und „Letzte Bearbeitung fortsetzen“ (IndexedDB).
import { $, msg } from './dom.js';
import { app } from './state.js';
import { load } from './photo.js';
import { P, call, hooks } from './engine.js';
import { setCrop } from './crop.js';
import { onOptsChange } from './compose.js';
import { restoreList, listInfo, update as showList } from './queue.js';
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
    put: (k, v) => tx('readwrite', st => st.put(v, k)),
    keys: () => tx('readonly', st => st.getAllKeys()),
    // delete entries whose key starts with one of the prefixes, except those of the given ids
    prune: async (prefixes, ids) => {
      const old = (await tx('readonly', st => st.getAllKeys())).filter(k => prefixes.some(p => k.startsWith(p) && !ids.includes(k.slice(p.length))));
      for (const k of old) await tx('readwrite', st => st.delete(k));
    }
  };
})();
let saveT = 0;
// the engine hands over the current state of the selection; it is written to the phone's storage
export async function saveNow() {
  clearTimeout(saveT);
  saveT = 0;
  if (!P.N || app.restoring) return;
  const pid = P.pid, crop = P.crop || null;
  try {
    const st = await call('snapshot');
    if (!st) return;
    st.pid = pid;
    st.crop = crop;
    await DB.put('state', st);
    if (hooks.inList && hooks.inList(pid)) await DB.put('qs-' + pid, st);   // photo list: every photo keeps its own state
  } catch (e) {}
}
export function scheduleSave() {
  if (!P.N || app.restoring) return;
  clearTimeout(saveT);
  saveT = setTimeout(saveNow, 1200);
}
// the crop frame is saved with the selection
onOptsChange(scheduleSave);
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
    // closed in the middle of changing photos: take the state that belongs to this photo
    if (ph && st && st.pid !== ph.pid) st = await DB.get('qs-' + ph.pid);
    if (ph) await restoreList(ph.pid);
  } catch (e) {}
  if (!ph || !ph.blob) {
    msg('Keine gespeicherte Bearbeitung gefunden.', true);
    return;
  }
  await load(ph.blob, { pid: ph.pid, keep: true, after: async () => {
    if (st) await call('restore', { st });
    if (st && st.crop) setCrop(st.crop);
  } });
  showList();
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
    const list = ph ? await listInfo(ph.pid) : '';
    if (P.N || !ph || !st || !list && (!st.runs || !st.runs.length || st.pid !== ph.pid)) return;
    const d = new Date(st.t),
      p2 = n => String(n).padStart(2, '0');
    $('resumeT').textContent = `vom ${p2(d.getDate())}.${p2(d.getMonth() + 1)}. um ${p2(d.getHours())}:${p2(d.getMinutes())} Uhr${list ? ' · ' + list : ''}`;
    $('resume').hidden = false;
  } catch (e) {}
})();
hooks.frame.push(fast => {
  if (!fast) scheduleSave();
});
