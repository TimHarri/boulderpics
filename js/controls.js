// BoulderPics – Knöpfe und Regler der Oberfläche.
import { $, busy, msg, stage } from './dom.js';
import { app } from './state.js';
import { saveSettings, showVals, sliders } from './settings.js';
import { P, send, sendCfg } from './engine.js';
const hints = {
  wand: '<b>Aktuelles Werkzeug – Antippen:</b> Jeden Griff des Boulders einmal antippen. Nochmal tippen entfernt ihn wieder.',
  smart: '<b>Aktuelles Werkzeug – intelligenter Pinsel:</b> Über Griffränder oder fehlende Stellen malen. Er färbt nur Stellen in der Farbe der markierten Griffe – die Wand daneben bleibt grau.',
  add: '<b>Aktuelles Werkzeug – Pinsel:</b> Malt frei alles farbig, was du überstreichst (z.B. Farbzettel auf gleichfarbiger Wand).',
  erase: '<b>Aktuelles Werkzeug – Radierer:</b> Mit einem Finger über Stellen malen, die wieder schwarzweiß werden sollen.'
};
$('modes').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  app.mode = b.dataset.m;
  for (const x of $('modes').children) x.classList.toggle('on', x === b);
  stage.className = 'stage ' + (app.mode === 'wand' ? 'wand' : 'paint');
  $('hint').innerHTML = hints[app.mode];
  $('bsRow').hidden = app.mode === 'wand';
  msg({
    wand: 'Antippen: Griffe antippen',
    smart: 'Intelligenter Pinsel: malt nur in der Griff-Farbe',
    add: 'Pinsel: malt frei',
    erase: 'Radierer: Stellen grau malen'
  }[app.mode]);
});
$('hint').innerHTML = hints.wand;
$('undo').addEventListener('click', () => send('undo'));
$('redo').addEventListener('click', () => send('redo'));
$('all').addEventListener('click', () => send('all'));
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey && !$('undo').disabled) {
    e.preventDefault();
    send('undo');
  } else if ((k === 'y' || k === 'z' && e.shiftKey) && !$('redo').disabled) {
    e.preventDefault();
    send('redo');
  }
});
$('clear').addEventListener('click', () => send('clear'));
export function showNext() {
  $('simWrap').style.display = 'none';
  $('nextWrap').style.display = 'flex';
}
$('updX').addEventListener('click', () => {
  $('upd').hidden = true;
});
$('sim').addEventListener('click', () => {
  $('simWrap').style.display = 'none';
  send('sim');
});
$('simX').addEventListener('click', () => {
  $('simWrap').style.display = 'none';
});
$('next').addEventListener('click', () => {
  send('next');
  $('nextWrap').style.display = 'none';
  $('outWrap').style.display = 'none';
  $('modes').querySelector('[data-m=wand]').click();
  window.scrollTo({
    top: 0,
    behavior: 'smooth'
  });
  msg('Auswahl geleert – jetzt die Griffe des nächsten Boulders antippen.');
});
function origOn(v) {
  app.showOrig = v;
  send('orig', { on: v });
}
const STYLES = ['Normal', 'Comic', 'Synthwave'];
$('comic').addEventListener('click', () => {
  if (!P.N) return;
  app.style = (app.style + 1) % 3;
  $('comic').classList.toggle('on', app.style > 0);
  $('styN').textContent = app.style ? STYLES[app.style] : 'Stil';
  send('style', { style: app.style });
  msg('Stil: ' + STYLES[app.style]);
});
$('orig').addEventListener('pointerdown', () => origOn(true));
$('orig').addEventListener('contextmenu', e => e.preventDefault());
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) $('orig').addEventListener(ev, () => {
  if (app.showOrig) origOn(false);
});
$('orig').addEventListener('keydown', e => {
  if (e.key === ' ' || e.key === 'Enter') origOn(true);
});
$('orig').addEventListener('keyup', () => origOn(false));
for (const k of sliders) $(k).addEventListener('input', () => {
  showVals();
  saveSettings();
  // tolerance: the engine remembers it for this colour and redoes the last tap / "Alle"
  if (k === 'tol') send('tol', { value: $('tol').value });else sendCfg(k === 'bg' || k === 'fe' || k === 'vb' || k === 'ol');
});
for (const k of ['tags', 'fullres']) $(k).addEventListener('change', () => sendCfg(false));
// photo and selection are kept on the phone (IndexedDB), so closing the app or an update loses nothing.
// The selection is stored as runs (start, length, id): a few KB instead of several MB.
