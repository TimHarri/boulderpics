// BoulderPics – fertiges Bild zusammensetzen: Ausschnitt, Social-Media-Format (unscharfer Rand statt Beschnitt),
// Beschriftung und Logo. Alles freiwillig; wirkt nur auf das gespeicherte bzw. geteilte Bild.
import { $ } from './dom.js';
import { P } from './engine.js';
import { log } from './log.js';

const KEY = 'bp-out', LOGOKEY = 'bp-logo';
const FIELDS = ['cropRatio', 'outFmt', 'txt1', 'txt2', 'txtPos', 'txtSize', 'logoPos', 'logoSize'];
let logoImg = null;
// counts changes of these options: a prepared JPG is only valid for the options it was made with
export const opts = { ver: 0 };
const listeners = [];
export function onOptsChange(fn) {
  listeners.push(fn);
}
export function optsChanged() {
  opts.ver++;
  save();
  summary();
  for (const fn of listeners) fn();
}

// ---------- settings ----------
function save() {
  const o = {};
  for (const k of FIELDS) o[k] = $(k).value;
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
}
function restore() {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || '{}');
    for (const k of FIELDS) if (o[k] != null) $(k).value = o[k];
  } catch (e) {}
  try {
    const d = localStorage.getItem(LOGOKEY);
    if (d) setLogo(d, false);
  } catch (e) {}
  sizeLabel();
}
function sizeLabel() {
  const e = $('logoSize');
  $('logoSizeV').textContent = e.value + ' %';
  e.style.setProperty('--p', (e.value - e.min) / (e.max - e.min) * 100 + '%');
}
function setLogo(dataUrl, store) {
  const img = new Image();
  img.onload = () => {
    logoImg = img;
    $('logoPrev').src = dataUrl;
    $('logoPrev').hidden = false;
    $('logoDel').disabled = false;
    if (store) {
      try { localStorage.setItem(LOGOKEY, dataUrl); } catch (e) { log('Warnung', 'Logo zu groß zum Speichern'); }
      optsChanged();
    }
  };
  img.src = dataUrl;
}
// the logo is kept on the phone, scaled down to at most 800 px (PNG keeps transparency)
$('logoPick').addEventListener('click', () => $('logoFile').click());
$('logoFile').addEventListener('change', e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  const u = URL.createObjectURL(f), img = new Image();
  img.onload = () => {
    const r = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * r);
    c.height = Math.round(img.naturalHeight * r);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(u);
    setLogo(c.toDataURL('image/png'), true);
  };
  img.onerror = () => URL.revokeObjectURL(u);
  img.src = u;
});
$('logoDel').addEventListener('click', () => {
  logoImg = null;
  $('logoPrev').hidden = true;
  $('logoDel').disabled = true;
  try { localStorage.removeItem(LOGOKEY); } catch (e) {}
  optsChanged();
});
for (const k of ['outFmt', 'txtPos', 'txtSize', 'logoPos']) $(k).addEventListener('change', optsChanged);
for (const k of ['txt1', 'txt2']) $(k).addEventListener('input', optsChanged);
$('logoSize').addEventListener('input', () => {
  sizeLabel();
  optsChanged();
});

// short summary next to the heading, so it's visible when collapsed
export function summary() {
  const p = [];
  if (P.crop) p.push('Ausschnitt');
  if ($('outFmt').value) p.push($('outFmt').selectedOptions[0].textContent.split(' ')[0]);
  if ($('txt1').value.trim() || $('txt2').value.trim()) p.push('Text');
  if (logoImg) p.push('Logo');
  $('ooSum').textContent = p.length ? '· ' + p.join(', ') : '';
}
// anything to do beyond the plain picture?
export function composing() {
  return !!(P.crop || $('outFmt').value || $('txt1').value.trim() || $('txt2').value.trim() || logoImg);
}

// ---------- putting the picture together ----------
// what to take from the photo and how big the result gets; sw × sh: size of the source picture
function geometry(sw, sh) {
  const k = sw / P.W;
  // crop (stored in working-resolution coordinates)
  let cx = 0, cy = 0, cw = sw, ch = sh;
  if (P.crop) {
    cx = Math.round(P.crop.x * k); cy = Math.round(P.crop.y * k);
    cw = Math.min(sw - cx, Math.round(P.crop.w * k)); ch = Math.min(sh - cy, Math.round(P.crop.h * k));
  }
  // format: the box with the wanted aspect ratio around the picture
  const fr = +$('outFmt').value || 0;
  let ow = cw, oh = ch;
  if (fr) { if (cw / ch > fr) oh = Math.round(cw / fr); else ow = Math.round(ch * fr); }
  return { cx, cy, cw, ch, ow, oh };
}
// the picture itself: crop and format; r: scale of the canvas g belongs to
function drawPicture(g, src, { cx, cy, cw, ch, ow, oh }, r = 1) {
  if (ow !== cw || oh !== ch) {
    // background: the same picture, enlarged to fill, blurred and darkened
    const sc = Math.max(ow / cw, oh / ch) * 1.08, bw = cw * sc, bh = ch * sc;
    g.filter = `blur(${Math.round(Math.max(ow, oh) / 45 * r)}px) brightness(0.55)`;
    g.drawImage(src, cx, cy, cw, ch, (ow - bw) / 2, (oh - bh) / 2, bw, bh);
    g.filter = 'none';
  }
  const px = Math.round((ow - cw) / 2), py = Math.round((oh - ch) / 2);
  g.drawImage(src, cx, cy, cw, ch, px, py, cw, ch);
}
// text and logo on top; ow × oh: size of the finished picture
async function drawOverlay(g, ow, oh, logoAlpha = 0.95) {
  // text and logo are sized relative to the short side of the finished picture
  const short = Math.min(ow, oh), margin = Math.round(short * 0.04);
  const t1 = $('txt1').value.trim(), t2 = $('txt2').value.trim();
  const tPos = $('txtPos').value, lPos = $('logoPos').value;
  let textBox = null;
  if (t1 || t2) {
    try { await document.fonts.load('700 40px "Barlow Condensed"'); } catch (e) {}
    const f1 = Math.round(short * { s: 0.034, m: 0.048, l: 0.068 }[$('txtSize').value]), f2 = Math.round(f1 * 0.68);
    const lines = [];
    if (t1) lines.push({ text: t1, font: `700 ${f1}px "Barlow Condensed", "Arial Narrow", sans-serif`, size: f1 });
    if (t2) lines.push({ text: t2, font: `600 ${f2}px "Barlow", Arial, sans-serif`, size: f2 });
    const gap = Math.round(f1 * 0.18), blockH = lines.reduce((a, l) => a + l.size, 0) + gap * (lines.length - 1);
    const bottom = tPos[0] === 'u', right = tPos[1] === 'r';
    // a soft dark band behind the text keeps it readable on any wall
    const bandH = blockH + margin * 2.2, by = bottom ? oh - bandH : 0;
    const grad = g.createLinearGradient(0, bottom ? oh : 0, 0, by + (bottom ? 0 : bandH));
    grad.addColorStop(0, 'rgba(0,0,0,0.55)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, by, ow, bandH);
    g.fillStyle = '#fff';
    g.textAlign = right ? 'right' : 'left';
    g.textBaseline = 'top';
    g.shadowColor = 'rgba(0,0,0,0.6)';
    g.shadowBlur = Math.round(f1 * 0.15);
    let y = bottom ? oh - margin - blockH : margin;
    const x = right ? ow - margin : margin;
    for (const l of lines) {
      g.font = l.font;
      g.fillText(l.text, x, y, ow - 2 * margin);
      y += l.size + gap;
    }
    g.shadowBlur = 0;
    textBox = { bottom, right, h: blockH };
  }
  if (logoImg) {
    const lw = Math.round(ow * +$('logoSize').value / 100), lh = Math.round(lw * logoImg.naturalHeight / logoImg.naturalWidth);
    const bottom = lPos[0] === 'u', right = lPos[1] === 'r';
    let ly = bottom ? oh - margin - lh : margin;
    // same corner as the text: the logo goes next to the text block, not on top of it
    if (textBox && textBox.bottom === bottom && textBox.right === right) ly += (bottom ? -1 : 1) * (textBox.h + margin * 0.6);
    g.globalAlpha = logoAlpha;
    g.drawImage(logoImg, right ? ow - margin - lw : margin, ly, lw, lh);
    g.globalAlpha = 1;
  }
}
// src: canvas (working resolution) or ImageBitmap (original resolution); returns {blob, w, h}
export async function composeBlob(src, quality) {
  const geo = geometry(src.width, src.height), { ow, oh } = geo;
  const out = new OffscreenCanvas(ow, oh), g = out.getContext('2d');
  drawPicture(g, src, geo);
  await drawOverlay(g, ow, oh);
  const blob = await out.convertToBlob({ type: 'image/jpeg', quality });
  out.width = out.height = 1;
  return { blob, w: ow, h: oh };
}

// for a GIF: every picture with crop and format, text and logo as a separate layer (null: none).
// srcs: ImageData in working resolution; maxLong: longest side of the result (0: as it is)
export async function composeLayers(srcs, maxLong) {
  const geo = geometry(srcs[0].width, srcs[0].height), { ow, oh } = geo;
  const r = maxLong ? Math.min(1, maxLong / Math.max(ow, oh)) : 1, w = Math.round(ow * r), h = Math.round(oh * r);
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
  const s = new OffscreenCanvas(srcs[0].width, srcs[0].height), sg = s.getContext('2d');
  g.imageSmoothingQuality = 'high';
  const pics = [];
  for (const d of srcs) {
    sg.putImageData(d, 0, 0);
    g.setTransform(w / ow, 0, 0, h / oh, 0, 0);
    drawPicture(g, s, geo, r);
    pics.push(g.getImageData(0, 0, w, h).data);
  }
  let over = null;
  if ($('txt1').value.trim() || $('txt2').value.trim() || logoImg) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    await drawOverlay(g, w, h, 1);
    over = g.getImageData(0, 0, w, h).data;
  }
  s.width = s.height = c.width = c.height = 1;
  return { w, h, pics, over };
}

// ---------- preview ----------
let pvUrl = null;
// gif: the picture can be saved and shared from here
export function showPreview(blob, info, gif) {
  if (pvUrl) URL.revokeObjectURL(pvUrl);
  pvUrl = URL.createObjectURL(blob);
  $('pvImg').src = pvUrl;
  $('pvInfo').textContent = info;
  $('pv').classList.toggle('gif', !!gif);
  $('pv').classList.add('on');
}
$('ooPreview').addEventListener('click', async () => {
  if (!P.N) return;
  const { blob, w, h } = await composeBlob($('cv'), 0.85);
  showPreview(blob, `Vorschau ${w} × ${h} (Arbeitsauflösung)`);
});
$('pvClose').addEventListener('click', () => $('pv').classList.remove('on'));
restore();
summary();
