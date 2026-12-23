// BoulderPics – Ansicht: Zoom, Verschieben, Fingergesten, Pinselkreis, Lupe.
import { $, cv, stage } from './dom.js';
import { P, send, hooks } from './engine.js';
import { app } from './state.js';

export let s = 1,
  tx = 0,
  ty = 0;
// other parts of the page that sit on the photo (crop frame) follow zoom and panning
export const onView = [];
function apply() {
  cv.style.transform = `translate(${tx}px,${ty}px) scale(${s})`;
  for (const fn of onView) fn();
}
let fitted = true,
  lastSz = null;
export function fit() {
  const { W, H, N } = P;
  if (!N) return;
  const r = stage.getBoundingClientRect();
  s = Math.min(r.width / W, r.height / H);
  tx = (r.width - W * s) / 2;
  ty = (r.height - H * s) / 2;
  fitted = true;
  apply();
}
function fitS() {
  const { W, H } = P;
  const r = stage.getBoundingClientRect();
  return Math.min(r.width / W, r.height / H);
}
function zoomAt(cx, cy, f) {
  fitted = false;
  const ns = Math.min(8, Math.max(fitS() * 0.5, s * f));
  const px = (cx - tx) / s,
    py = (cy - ty) / s;
  s = ns;
  tx = cx - px * s;
  ty = cy - py * s;
  apply();
}
export function local(e) {
  const r = stage.getBoundingClientRect();
  return {
    x: e.clientX - r.left,
    y: e.clientY - r.top
  };
}
function toImg(p) {
  return {
    x: (p.x - tx) / s,
    y: (p.y - ty) / s
  };
}
const ro = new ResizeObserver(() => {
  const r = stage.getBoundingClientRect();
  if (fitted || !lastSz) fit();else {
    tx += (r.width - lastSz[0]) / 2;
    ty += (r.height - lastSz[1]) / 2;
    apply();
  }
  lastSz = [r.width, r.height];
});
ro.observe(stage);
const ptrs = new Map();
let gest = null;
// while painting with a finger, a magnified circle above the finger shows the spot the finger covers
const LS = 132,
  LZ = 2.5;
export let loupeP = null;
const lcv = $('loupe'),
  lctx = lcv.getContext('2d');
export function drawLoupe() {
  const p = loupeP,
    dpr = Math.min(3, window.devicePixelRatio || 1),
    px = Math.round(LS * dpr);
  if (lcv.width !== px) {
    lcv.width = lcv.height = px;
  }
  const r = stage.getBoundingClientRect();
  // place it above the finger; near the top edge it moves to the opposite top corner
  const rad = +$('bs').value / 2;
  let lx = p.x - LS / 2,
    ly = p.y - LS - rad - 36;
  if (ly < 62) {
    ly = 62;
    lx = p.x < r.width / 2 ? r.width - LS - 8 : 8;
  } // below the button row
  lx = Math.max(8, Math.min(r.width - LS - 8, lx));
  lcv.style.transform = `translate(${lx}px,${ly}px)`;
  const q = toImg(p),
    k = s * LZ,
    sw = LS / k;
  lctx.setTransform(1, 0, 0, 1, 0, 0);
  lctx.fillStyle = '#000';
  lctx.fillRect(0, 0, px, px);
  lctx.imageSmoothingEnabled = k < 4;
  lctx.drawImage(cv, q.x - sw / 2, q.y - sw / 2, sw, sw, 0, 0, px, px);
  // brush outline and centre point
  lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const c = LS / 2,
    br = Math.max(2, rad * LZ);
  lctx.lineWidth = 3;
  lctx.strokeStyle = 'rgba(0,0,0,.6)';
  lctx.beginPath();
  lctx.arc(c, c, br, 0, 7);
  lctx.stroke();
  lctx.lineWidth = 1.5;
  lctx.strokeStyle = app.mode === 'erase' ? '#ffd0cc' : '#fff';
  lctx.beginPath();
  lctx.arc(c, c, br, 0, 7);
  lctx.stroke();
  lctx.fillStyle = '#fff';
  lctx.beginPath();
  lctx.arc(c, c, 1.6, 0, 7);
  lctx.fill();
}
function showLoupe(p, e) {
  if (!$('loupeOn').checked || e.pointerType === 'mouse') return;
  loupeP = p;
  lcv.style.display = 'block';
  drawLoupe();
}
export function hideLoupe() {
  loupeP = null;
  lcv.style.display = 'none';
}
function showRing(p) {
  const ring = $('ring'),
    d = +$('bs').value;
  ring.style.width = ring.style.height = d + 'px';
  ring.style.left = p.x - d / 2 + 'px';
  ring.style.top = p.y - d / 2 + 'px';
  ring.style.display = 'block';
}
stage.addEventListener('pointerdown', e => {
  if (!P.N || e.target.closest('.ov,.crop,.cropbar')) return;
  $('nextWrap').style.display = 'none';
  $('simWrap').style.display = 'none';
  stage.setPointerCapture(e.pointerId);
  const p = local(e);
  ptrs.set(e.pointerId, p);
  if (ptrs.size === 1) {
    const pan = e.button !== 0 || e.shiftKey;
    gest = {
      // while the crop frame is being set, the photo can only be moved and zoomed
      type: pan || app.cropEdit ? 'pan' : app.mode === 'wand' ? 'tap' : 'paint',
      sx: p.x,
      sy: p.y,
      tx0: tx,
      ty0: ty
    };
    if (gest.type === 'paint') {
      app.stroke = { t0: performance.now() };
      const q = toImg(p);
      send('strokeStart', { x: q.x, y: q.y, mode: app.mode, s });
      showRing(p);
      showLoupe(p, e);
    }
  } else if (ptrs.size === 2) {
    // the first finger only just touched down: that was the start of a zoom gesture, not a brush stroke
    if (app.stroke) {
      send(performance.now() - app.stroke.t0 < 350 ? 'strokeCancel' : 'strokeEnd');
      endPaint();
    }
    const [a, b] = [...ptrs.values()];
    gest = {
      type: 'pinch',
      d0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      mx: (a.x + b.x) / 2,
      my: (a.y + b.y) / 2,
      s0: s,
      tx0: tx,
      ty0: ty
    };
  }
});
stage.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId) || !gest) return;
  const p = local(e);
  ptrs.set(e.pointerId, p);
  if (gest.type === 'pinch' && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y),
      mx = (a.x + b.x) / 2,
      my = (a.y + b.y) / 2;
    const ns = Math.min(8, Math.max(fitS() * 0.5, gest.s0 * d / gest.d0));
    const ix = (gest.mx - gest.tx0) / gest.s0,
      iy = (gest.my - gest.ty0) / gest.s0;
    s = ns;
    tx = mx - ix * s;
    ty = my - iy * s;
    fitted = false;
    apply();
    return;
  }
  if (gest.type === 'tap' && Math.hypot(p.x - gest.sx, p.y - gest.sy) > 8) gest.type = 'pan';
  if (gest.type === 'pan') {
    tx = gest.tx0 + p.x - gest.sx;
    ty = gest.ty0 + p.y - gest.sy;
    fitted = false;
    apply();
  } else if (gest.type === 'paint' && app.stroke) {
    const q = toImg(p);
    send('strokeTo', { x: q.x, y: q.y });
    showRing(p);
    showLoupe(p, e);
  }
});
// brush stroke over (on the page side: ring and magnifier away)
function endPaint() {
  app.stroke = null;
  $('ring').style.display = 'none';
  hideLoupe();
}
function up(e) {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if (!gest) return;
  if (gest.type === 'tap' && e.type === 'pointerup') {
    const q = toImg(local(e));
    send('tap', { x: Math.floor(q.x), y: Math.floor(q.y) });
  }
  if (gest.type === 'paint' && app.stroke) {
    send('strokeEnd');
    endPaint();
  }
  if (ptrs.size === 0) gest = null;else if (gest.type === 'pinch') gest = {
    type: 'none'
  };
}
stage.addEventListener('pointerup', up);
stage.addEventListener('pointercancel', up);
stage.addEventListener('wheel', e => {
  if (!P.N) return;
  e.preventDefault();
  const p = local(e);
  zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015));
}, {
  passive: false
});
function center() {
  const r = stage.getBoundingClientRect();
  return [r.width / 2, r.height / 2];
}
$('zin').addEventListener('click', () => zoomAt(...center(), 1.4));
$('zout').addEventListener('click', () => zoomAt(...center(), 1 / 1.4));
$('zfit').addEventListener('click', fit);
hooks.frame.push(() => {
  if (loupeP) drawLoupe();
});
