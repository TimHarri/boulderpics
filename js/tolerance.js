// BoulderPics – Toleranz pro Griff-Farbe merken und vorschlagen.
import { $ } from './dom.js';
import { S } from './session.js';
import { saveSettings, showVals } from './settings.js';
// the first tap of a boulder decides its colour; the tolerance last used for that colour is suggested
const CLS = {
  rot: 'Rot',
  orange: 'Orange',
  gelb: 'Gelb',
  hellgruen: 'Hellgrün',
  gruen: 'Grün',
  tuerkis: 'Türkis',
  blau: 'Blau',
  lila: 'Lila',
  pink: 'Pink',
  weiss: 'Weiß',
  grau: 'Grau',
  schwarz: 'Schwarz'
};
function holdClass(sc) {
  const { A0, B0 } = S;
  if (!sc.c) return sc.L > 68 ? 'weiss' : sc.L < 38 ? 'schwarz' : 'grau';
  let h = Math.atan2(sc.b - B0, sc.a - A0) * 57.29578;
  if (h < 0) h += 360;
  // limits measured on the gym's own photos (hue relative to the photo's grey); red and pink overlap, pink is lighter
  if (h < 12 || h >= 335) return 'pink';
  if (h < 24) return sc.L >= 44 ? 'pink' : 'rot';
  if (h < 38) return 'rot';
  if (h < 62) return 'orange';
  if (h < 115) return 'gelb';
  if (h < 158) return sc.L >= 50 ? 'hellgruen' : 'gruen';
  if (h < 235) return 'tuerkis';
  if (h < 290) return 'blau';
  return 'lila';
}
let tolMem = {};
try {
  tolMem = JSON.parse(localStorage.getItem('bp-tolcol') || '{}');
} catch (e) {}
const TOLDEF = 18;
export function applyTolFor(sc) {
  const cls = holdClass(sc);
  S.curCls = cls;
  window.__lastCls = cls;
  if (S.tolTouched) return '';
  const t = tolMem[cls] != null ? tolMem[cls] : TOLDEF;
  if (+$('tol').value === t) return '';
  $('tol').value = t;
  showVals();
  saveSettings();
  return tolMem[cls] != null ? ` Toleranz ${t} (zuletzt bei ${CLS[cls]}).` : ` Toleranz ${t} (Standard).`;
}
export function rememberTol() {
  if (!S.curCls) return;
  tolMem[S.curCls] = +$('tol').value;
  try {
    localStorage.setItem('bp-tolcol', JSON.stringify(tolMem));
  } catch (e) {}
}
export function newBoulder() {
  S.curCls = null;
  S.tolTouched = false;
} // ---------- colour logic ----------
