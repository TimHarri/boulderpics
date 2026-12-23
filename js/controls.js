// BoulderPics – Knöpfe und Regler der Oberfläche.
import { $, busy, msg, stage } from './dom.js';
import { S } from './session.js';
import { app } from './state.js';
import { saveSettings, showVals, sliders } from './settings.js';
import { clearAll, pushOp, redoRaw, undoRaw, updateButtons } from './history.js';
import { newBoulder, rememberTol } from './tolerance.js';
import { buildStyle } from './styles.js';
import { render, req } from './render.js';
import { doAll, doWand, simOffer } from './actions.js';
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
$('undo').addEventListener('click', () => {
  undoRaw();
  msg('Rückgängig gemacht.');
  req(false);
});
$('redo').addEventListener('click', () => {
  redoRaw();
  msg('Wiederhergestellt.');
  req(false);
});
$('all').addEventListener('click', doAll);
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey)) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey && S.undoStack.length) {
    e.preventDefault();
    undoRaw();
    msg('Rückgängig gemacht.');
    req(false);
  } else if ((k === 'y' || k === 'z' && e.shiftKey) && S.redoStack.length) {
    e.preventDefault();
    redoRaw();
    msg('Wiederhergestellt.');
    req(false);
  }
});
$('clear').addEventListener('click', () => {
  clearAll();
  newBoulder();
  msg('Auswahl geleert (mit „Rückgängig“ zurückholbar).');
});
export function showNext() {
  $('simWrap').style.display = 'none';
  $('nextWrap').style.display = 'flex';
}
$('updX').addEventListener('click', () => {
  $('upd').hidden = true;
});
$('sim').addEventListener('click', () => {
  const ids = new Set(simOffer);
  $('simWrap').style.display = 'none';
  if (!ids.size) return;
  const op = {
    idx: [],
    prev: []
  };
  for (let i = 0; i < S.N; i++) if (ids.has(S.label[i])) {
    op.idx.push(i);
    op.prev.push(S.label[i]);
    S.label[i] = 0;
  }
  pushOp(op);
  S.lastOp = null;
  msg(`${ids.size} ähnliche Griffe entfernt (mit „Rückgängig“ zurückholbar).`);
  req(false);
});
$('simX').addEventListener('click', () => {
  $('simWrap').style.display = 'none';
});
$('next').addEventListener('click', () => {
  clearAll();
  newBoulder();
  S.lastSeed = null;
  S.seedOf = new Map();
  S.desc = new Map();
  S.foundIds = new Set();
  updateButtons();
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
  req(false);
}
const STYLES = ['Normal', 'Comic', 'Synthwave'];
$('comic').addEventListener('click', () => {
  if (!S.N) return;
  app.style = (app.style + 1) % 3;
  $('comic').classList.toggle('on', app.style > 0);
  $('styN').textContent = app.style ? STYLES[app.style] : 'Stil';
  const done = () => {
    render(false);
    msg('Stil: ' + STYLES[app.style]);
  };
  if (app.style === 1 && !S.cO || app.style === 2 && !S.sV) {
    busy(true);
    setTimeout(() => {
      buildStyle();
      busy(false);
      done();
    }, 30);
  } else done();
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
let tolT = 0;
for (const k of sliders) $(k).addEventListener('input', () => {
  showVals();
  saveSettings();
  if (k === 'bg' || k === 'fe' || k === 'vb' || k === 'ol') req(false);
  if (k === 'tol') {
    S.tolTouched = true;
    rememberTol();
    clearTimeout(tolT);
    tolT = setTimeout(() => {
      if (!S.lastOp || S.undoStack.length !== S.lastOp.len) return;
      const lo = S.lastOp;
      undoRaw();
      if (lo.kind === 'wand') doWand(lo.x, lo.y, true);else doAll();
    }, 150);
  }
});
// photo and selection are kept on the phone (IndexedDB), so closing the app or an update loses nothing.
// The selection is stored as runs (start, length, id): a few KB instead of several MB.
