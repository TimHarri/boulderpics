// BoulderPics – Fotos öffnen und Fotoliste: mehrere Fotos auf einmal wählen und nacheinander bearbeiten.
// Jedes Foto der Liste behält seine Auswahl (und seinen Ausschnitt); man kann vor und zurück blättern.
// Die Liste liegt in der IndexedDB: 'queue' = Reihenfolge, 'qp-<id>' = Foto, 'qs-<id>' = Stand der Bearbeitung.
import { $, busy, msg, stage } from './dom.js';
import { app } from './state.js';
import { P, call, hooks, upToDate } from './engine.js';
import { load } from './photo.js';
import { DB, saveNow } from './storage.js';
import { setCrop } from './crop.js';
import { showNext } from './controls.js';
import { log } from './log.js';

let items = [];        // {id, done, file (until stored), stored}
let switching = false;
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const at = () => items.findIndex(x => x.id === P.pid);
const active = () => items.length > 1;
const fotos = n => n + (n === 1 ? ' Foto' : ' Fotos');
hooks.inList = pid => !!pid && items.some(x => x.id === pid);

// ---------- keeping the list on the phone ----------
let writing = Promise.resolve();
function persist() {
  writing = writing.then(async () => {
    const list = active() ? items.slice() : [];
    await DB.put('queue', { items: list.map(x => ({ id: x.id, done: x.done })) });
    await DB.prune(['qp-', 'qs-'], list.map(x => x.id));
    for (const x of list) {
      if (x.stored || !items.includes(x)) continue;
      await DB.put('qp-' + x.id, { blob: x.file });
      x.stored = true;
      x.file = null;   // from now on read from the phone's storage
    }
  }).catch(e => {
    log('Warnung', 'Fotoliste nicht vollständig gesichert: ' + (e && (e.name + ' ' + e.message)));
    msg('Die Fotoliste konnte nicht gesichert werden – App bis zum Ende bitte offen lassen.', true);
  });
  return writing;
}
// everything written (needed before the page reloads itself for an update)
export const listStored = () => writing;
// "Letzte Bearbeitung fortsetzen": bring back the list that belongs to the saved photo
export async function restoreList(pid) {
  const q = await DB.get('queue');
  if (!pid || !q || !q.items.some(x => x.id === pid)) return;
  const keys = new Set(await DB.keys());
  items = q.items.filter(x => keys.has('qp-' + x.id)).map(x => ({ ...x, stored: true }));
}
export async function listInfo(pid) {
  const q = await DB.get('queue');
  const i = pid && q ? q.items.findIndex(x => x.id === pid) : -1;
  return i >= 0 ? `Foto ${i + 1} von ${q.items.length}` : '';
}

// ---------- opening photos ----------
export async function openFiles(files) {
  files = [...files].filter(f => !f.type || f.type.startsWith('image/'));
  if (!files.length) return;
  if (switching) {
    msg('Einen Moment – das vorige Foto wird noch geöffnet.', true);
    return;
  }
  const fresh = files.map(f => ({ id: newId(), done: false, file: f }));
  if (active() && items.some(x => !x.done)) {
    // photos still to do: new ones join the list, nothing gets lost
    if (fresh.length === 1) {
      const i = at() + 1;
      items.splice(i, 0, fresh[0]);
      persist();
      await goTo(i, true);
    } else {
      items.push(...fresh);
      persist();
      update();
      msg(`${fotos(fresh.length)} hinzugefügt – die Liste hat jetzt ${items.length}.`);
    }
    return;
  }
  if (fresh.length === 1) {
    switching = true;
    try {
      if (await load(files[0], { pid: fresh[0].id })) {
        const had = items.length;
        items = [];
        if (had || await DB.get('queue')) persist();
      }
    } catch (e) {
      console.error(e);
    } finally {
      switching = false;
      update();
    }
    return;
  }
  items = fresh;
  log('Info', `Fotoliste mit ${fotos(fresh.length)} begonnen`);
  persist();
  await goTo(0);
}
// show photo i of the list; photos that can't be opened are taken out of it
// (only: don't go on to the following photo in that case)
async function goTo(i, only) {
  if (switching || i < 0 || i >= items.length) return;
  switching = true;
  update();
  let skipped = 0, ok = false;
  try {
    if (P.N) {
      // let taps and drawing finish, then keep the state of the current photo
      busy(true);
      for (let k = 0; k < 300 && !upToDate(); k++) await new Promise(r => setTimeout(r, 50));
      await saveNow();
    }
    while (i < items.length && items[i].id !== P.pid) {
      const x = items[i];
      let blob = x.file, st = null;
      try {
        if (!blob) blob = (await DB.get('qp-' + x.id)).blob;
        st = await DB.get('qs-' + x.id);
      } catch (e) {}
      const after = st && st.runs ? async () => {
        await call('restore', { st });
        if (st.crop) setCrop(st.crop);
      } : null;
      ok = !!blob && await load(blob, { pid: x.id, after });
      if (ok) break;
      items.splice(i, 1);
      skipped++;
      if (only) break;
    }
  } catch (e) {
    console.error(e);
  } finally {
    switching = false;
    busy(false);
    if (skipped) persist();
    update();
  }
  if (ok) {
    $('modes').querySelector('[data-m=wand]').click();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  const bad = skipped ? `${fotos(skipped)} konnte${skipped > 1 ? 'n' : ''} nicht geöffnet werden und ${skipped > 1 ? 'wurden' : 'wurde'} übersprungen. ` : '';
  if (ok && active()) msg(`${bad}Foto ${at() + 1} von ${items.length}${items[at()].done ? ' (schon gespeichert)' : ' – jetzt die Griffe antippen.'}`, !!bad);
  else if (bad) msg(bad.trim(), true);
}

// ---------- after saving or sharing ----------
// pid: the photo the picture was made from
export function saved(pid) {
  const x = items.find(y => y.id === pid);
  if (x && !x.done) {
    x.done = true;
    if (active()) persist();
  }
  update();
  if (pid === P.pid) showNext();
}

// ---------- display ----------
let endT = 0;
function endAsk(on) {
  clearTimeout(endT);
  $('qEnd').dataset.ask = on ? '1' : '';
  $('qEnd').textContent = on ? 'Wirklich beenden?' : 'Liste beenden';
  if (on) endT = setTimeout(() => endAsk(false), 4000);
}
export function update() {
  const on = active() && P.N > 0, i = at(), n = items.length;
  $('qBar').style.display = on ? 'flex' : 'none';
  $('qEnd').hidden = !on;
  $('qInfo').hidden = !on;
  $('multi').textContent = on ? 'Fotos hinzufügen' : 'Mehrere Fotos wählen';
  $('nextPhoto').hidden = !on || i + 1 >= n;
  if (!on) return;
  const done = items.filter(x => x.done).length;
  $('qPos').textContent = `${i + 1}/${n}${items[i] && items[i].done ? ' ✓' : ''}`;
  $('qPrev').disabled = switching || i <= 0;
  $('qNext').disabled = switching || i + 1 >= n;
  $('nextPhoto').disabled = switching;
  $('nextPhotoN').textContent = `Nächstes Foto (${i + 2} von ${n})`;
  $('qInfo').textContent = `Fotoliste: Foto ${i + 1} von ${n}, ${done === n ? 'alle gespeichert' : done + ' gespeichert'}`;
}
$('qPrev').addEventListener('click', () => goTo(at() - 1));
$('qNext').addEventListener('click', () => goTo(at() + 1));
$('nextPhoto').addEventListener('click', () => goTo(at() + 1));
// ending the list keeps the current photo; asks once if other photos aren't saved yet
$('qEnd').addEventListener('click', () => {
  if (switching) return;
  if (!$('qEnd').dataset.ask && items.some(x => !x.done && x.id !== P.pid)) {
    endAsk(true);
    return;
  }
  endAsk(false);
  items = [];
  persist();
  update();
  msg('Fotoliste beendet – das aktuelle Foto bleibt offen.');
});

// ---------- choosing files ----------
for (const id of ['file', 'files']) $(id).addEventListener('change', e => {
  const f = [...e.target.files];
  e.target.value = '';
  openFiles(f);
});
$('new').addEventListener('click', () => $('file').click());
for (const id of ['multi', 'multi0']) $(id).addEventListener('click', () => $('files').click());
stage.addEventListener('dragover', e => {
  e.preventDefault();
  $('empty').classList.add('drag');
});
stage.addEventListener('dragleave', () => $('empty').classList.remove('drag'));
stage.addEventListener('drop', e => {
  e.preventDefault();
  $('empty').classList.remove('drag');
  openFiles(e.dataTransfer.files);
});
