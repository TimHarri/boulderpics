// BoulderPics – Ausschnitt festlegen (freiwillig): Rahmen auf dem Foto verschieben und an den Ecken ziehen.
// Der Ausschnitt wirkt nur auf das gespeicherte bzw. geteilte Bild; Griffe wählen geht weiter auf dem ganzen Foto.
import { $ } from './dom.js';
import { P, hooks } from './engine.js';
import { app } from './state.js';
import { s, tx, ty, onView, local } from './view.js';
import { optsChanged, summary } from './compose.js';

const box = $('cropBox'), bar = $('cropBar');
const MIN = 40;   // smallest frame, in working-resolution pixels
let before = null, drag = null;

function ratio() {
  const v = $('cropRatio').value;
  return v === 'free' ? 0 : v === 'orig' ? P.W / P.H : +v;
}
// largest frame with ratio r, centred on (cx, cy) and no bigger than w × h, kept inside the photo
function fitRect(r, cx, cy, w, h) {
  if (r) { if (w / h > r) w = h * r; else h = w / r; }
  w = Math.min(w, P.W); h = Math.min(h, P.H);
  if (r) { if (w / h > r) w = h * r; else h = w / r; }
  const x = Math.min(Math.max(0, cx - w / 2), P.W - w), y = Math.min(Math.max(0, cy - h / 2), P.H - h);
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}
function show() {
  const c = P.crop;
  box.hidden = !c || !P.N;
  if (box.hidden) return;
  box.style.transform = `translate(${tx + c.x * s}px,${ty + c.y * s}px)`;
  box.style.width = c.w * s + 'px';
  box.style.height = c.h * s + 'px';
}
onView.push(show);

function startEdit() {
  if (!P.N) return;
  before = P.crop && { ...P.crop };
  if (!P.crop) P.crop = fitRect(ratio(), P.W / 2, P.H / 2, P.W * 0.9, P.H * 0.9);
  app.cropEdit = true;
  box.classList.add('edit');
  $('stage').classList.add('cropping');   // tool bars away while the frame is set
  bar.classList.add('on');
  $('stage').scrollIntoView({ behavior: 'smooth', block: 'center' });
  show();
}
function endEdit(keep) {
  if (!app.cropEdit) return;
  if (!keep) P.crop = before;
  app.cropEdit = false;
  drag = null;
  box.classList.remove('edit');
  $('stage').classList.remove('cropping');
  bar.classList.remove('on');
  show();
  buttons();
  optsChanged();
}
function buttons() {
  $('cropEdit').disabled = !P.N;
  $('cropEdit').textContent = P.crop ? 'Ausschnitt ändern' : 'Ausschnitt festlegen';
  $('cropReset').disabled = !P.crop;
  $('ooPreview').disabled = !P.N;
}
$('cropEdit').addEventListener('click', startEdit);
$('cropDone').addEventListener('click', () => endEdit(true));
$('cropCancel').addEventListener('click', () => endEdit(false));
$('cropReset').addEventListener('click', () => {
  if (app.cropEdit) endEdit(true);
  P.crop = null;
  show();
  buttons();
  optsChanged();
});
// a new ratio reshapes the existing frame around its centre
$('cropRatio').addEventListener('change', () => {
  if (P.crop) {
    const c = P.crop;
    P.crop = fitRect(ratio(), c.x + c.w / 2, c.y + c.h / 2, c.w, c.h);
    show();
  }
  optsChanged();
});

// dragging: inside the frame moves it, a corner resizes it (the opposite corner stays put)
box.addEventListener('pointerdown', e => {
  if (!app.cropEdit) return;
  e.stopPropagation();
  box.setPointerCapture(e.pointerId);
  const p = local(e), corner = e.target.dataset ? e.target.dataset.c : null;
  drag = { id: e.pointerId, corner, px: p.x, py: p.y, c0: { ...P.crop } };
});
box.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const p = local(e), dx = (p.x - drag.px) / s, dy = (p.y - drag.py) / s, c0 = drag.c0;
  if (!drag.corner) {
    P.crop = { ...c0, x: Math.round(Math.min(Math.max(0, c0.x + dx), P.W - c0.w)), y: Math.round(Math.min(Math.max(0, c0.y + dy), P.H - c0.h)) };
  } else {
    const L = drag.corner[1] === 'l', T = drag.corner[0] === 't';
    // fixed corner and the dragged corner's new position (inside the photo)
    const fx = L ? c0.x + c0.w : c0.x, fy = T ? c0.y + c0.h : c0.y;
    const mx = Math.min(Math.max(0, (L ? c0.x : c0.x + c0.w) + dx), P.W), my = Math.min(Math.max(0, (T ? c0.y : c0.y + c0.h) + dy), P.H);
    let w = Math.max(MIN, L ? fx - mx : mx - fx), h = Math.max(MIN, T ? fy - my : my - fy);
    const r = ratio();
    if (r) {
      // follow the larger movement, then shrink until it fits between the fixed corner and the photo edge
      if (w / h > r) h = w / r; else w = h * r;
      const maxW = L ? fx : P.W - fx, maxH = T ? fy : P.H - fy;
      if (w > maxW) { w = maxW; h = w / r; }
      if (h > maxH) { h = maxH; w = h * r; }
    } else {
      w = Math.min(w, L ? fx : P.W - fx);
      h = Math.min(h, T ? fy : P.H - fy);
    }
    P.crop = { x: Math.round(L ? fx - w : fx), y: Math.round(T ? fy - h : fy), w: Math.round(w), h: Math.round(h) };
  }
  show();
});
const stop = e => { if (drag && e.pointerId === drag.id) drag = null; };
box.addEventListener('pointerup', stop);
box.addEventListener('pointercancel', stop);

// a new photo starts without a frame
let lastSrc = null;
// continuing a saved edit brings its frame back
export function setCrop(c) {
  lastSrc = P.src;
  P.crop = c.x + c.w <= P.W && c.y + c.h <= P.H ? c : null;
  show();
  buttons();
  summary();
}
hooks.frame.push(() => {
  if (P.src !== lastSrc) {
    lastSrc = P.src;
    if (app.cropEdit) endEdit(false);
    if (P.crop) { P.crop = null; summary(); }
    show();
  }
  buttons();
});
buttons();
