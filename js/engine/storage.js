// BoulderPics Rechenkern – Stand der Bearbeitung für „automatisch sichern“ liefern und wiederherstellen.
// Die Auswahl wird als Läufe (Start, Länge, Nummer) gespeichert: wenige KB statt mehrerer MB.
import { $, msg } from './dom.js';
import { S } from './session.js';
import { updateButtons } from './history.js';
import { render } from './render.js';

export function snapshot() {
  const { W, H, N, label } = S;
  if (!N) return null;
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
export function restore(st) {
  if (!st || st.W !== S.W || st.H !== S.H) return false;
  const r = st.runs;
  for (let k = 0; k < r.length; k += 3) S.label.fill(r[k + 2], r[k], r[k] + r[k + 1]);
  S.nextId = st.nextId;
  S.seedOf = new Map(st.seedOf);
  S.desc = new Map(st.desc);
  S.foundIds = new Set(st.foundIds);
  S.lastSeed = st.lastSeed;
  S.curCls = st.curCls || null;
  if (st.tol) $('tol').value = st.tol;
  updateButtons();
  render(false);
  msg('Letzte Bearbeitung wiederhergestellt.');
  return true;
}
