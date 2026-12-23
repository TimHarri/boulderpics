// BoulderPics – Fehlerprotokoll: schreibt Fehler, Warnungen und wichtige Ereignisse mit (die letzten 300 Einträge,
// auf dem Gerät gespeichert). Unter „Weitere Einstellungen“ lässt es sich teilen, damit Probleme nachvollziehbar sind,
// die nur auf einem bestimmten Handy auftreten (z. B. mit dem Grafikchip).
const KEY = 'bp-log', MAX = 300;
let entries = [];
try { entries = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { entries = []; }
let saveT = 0;

function persist() {
  clearTimeout(saveT);
  saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(entries)); } catch (e) {} }, 400);
}
function showCount() {
  const el = document.getElementById('logInfo');
  if (!el) return;
  const err = entries.filter(e => e.k === 'Fehler').length;
  el.textContent = entries.length ? `${entries.length} Einträge, davon ${err} Fehler` : 'leer';
}
// kind: 'Fehler' | 'Warnung' | 'Info'
export function log(kind, text) {
  entries.push({ t: Date.now(), k: kind, m: String(text).slice(0, 600) });
  if (entries.length > MAX) entries = entries.slice(-MAX);
  persist();
  showCount();
}
const errText = x => (x && (x.stack || x.message)) || String(x);

// catch everything that goes wrong, also inside other modules and promises
window.addEventListener('error', e => log('Fehler', `${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`));
window.addEventListener('unhandledrejection', e => log('Fehler', 'Promise: ' + errText(e.reason)));
const origError = console.error.bind(console), origWarn = console.warn.bind(console);
console.error = (...a) => { log('Fehler', a.map(errText).join(' ')); origError(...a); };
console.warn = (...a) => { log('Warnung', a.map(errText).join(' ')); origWarn(...a); };

function two(n) { return String(n).padStart(2, '0'); }
function stamp(t) { const d = new Date(t); return `${two(d.getDate())}.${two(d.getMonth() + 1)}. ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`; }

// the whole report as text: device, settings, then the entries
export function reportText() {
  let settings = '', gpu = '';
  try { settings = localStorage.getItem('bf-settings2') || ''; gpu = localStorage.getItem('bp-gpu') || 'noch nicht geprüft'; } catch (e) {}
  const standalone = matchMedia('(display-mode: standalone)').matches ? 'installierte App' : 'Browser';
  const head = [
    'BoulderPics – Fehlerprotokoll',
    `Version ${self.BP_VERSION || '?'}, erstellt ${stamp(Date.now())}`,
    `Gerät: ${navigator.userAgent}`,
    `Bildschirm ${screen.width}×${screen.height} @${devicePixelRatio}, ${navigator.hardwareConcurrency || '?'} Kerne, ${navigator.deviceMemory || '?'} GB Speicher, ${standalone}`,
    `Grafikchip (WebGPU): ${'gpu' in navigator ? 'vorhanden' : 'nicht vorhanden'}, Prüfung: ${gpu}`,
    `Einstellungen: ${settings}`,
    ''
  ];
  return head.concat(entries.map(e => `${stamp(e.t)}  ${e.k}: ${e.m}`)).join('\n');
}
export function clearLog() { entries = []; persist(); showCount(); }

async function sendLog() {
  const text = reportText(), file = new File([text], 'boulderpics-protokoll.txt', { type: 'text/plain' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'BoulderPics-Protokoll' }); return; }
    if (navigator.share) { await navigator.share({ title: 'BoulderPics-Protokoll', text }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  // fallback: download as a text file
  const a = document.createElement('a'), u = URL.createObjectURL(file);
  a.href = u; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
}
document.getElementById('logSend').addEventListener('click', sendLog);
document.getElementById('logClear').addEventListener('click', clearLog);
showCount();
log('Info', `App gestartet (Version ${self.BP_VERSION || '?'})`);
