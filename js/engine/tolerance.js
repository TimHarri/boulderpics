// BoulderPics – Toleranz pro Griff-Farbe merken und vorschlagen.
import { $, cfg, post } from './dom.js';
import { S } from './session.js';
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
// remembered tolerance per colour: kept by the page (localStorage), sent along in cfg.tolMem
const tolMem = () => cfg.tolMem || (cfg.tolMem = {});
const TOLDEF = 18;
export function applyTolFor(sc) {
  const cls = holdClass(sc);
  S.curCls = cls;
  post({ t: 'cls', cls });
  if (S.tolTouched) return '';
  const m = tolMem(), t = m[cls] != null ? m[cls] : TOLDEF;
  if (+$('tol').value === t) return '';
  $('tol').value = t;   // the page moves the slider and saves the setting
  return m[cls] != null ? ` Toleranz ${t} (zuletzt bei ${CLS[cls]}).` : ` Toleranz ${t} (Standard).`;
}
export function rememberTol() {
  if (!S.curCls) return;
  tolMem()[S.curCls] = +$('tol').value;
  post({ t: 'tolMem', mem: tolMem() });
}
export function newBoulder() {
  S.curCls = null;
  S.tolTouched = false;
}
