// BoulderPics – Zugriff auf die Seite: Elemente, Meldungen, Ladeanzeige.

export function $(id) {
  return document.getElementById(id);
}
export const stage = $('stage'),
  cv = $('cv'),
  ctx = cv.getContext('2d');
export const MAXS = 2000;
let msgT = 0;
export function msg(t, warn) {
  const m = $('msg');
  m.textContent = t || '';
  m.classList.toggle('warn', !!warn);
  m.classList.toggle('show', !!t);
  clearTimeout(msgT);
  if (t) msgT = setTimeout(() => m.classList.remove('show'), warn ? 6000 : 3500);
}
export function busy(on) {
  $('busy').style.display = on ? 'block' : 'none';
} // ---------- settings ----------
