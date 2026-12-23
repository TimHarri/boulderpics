// BoulderPics – Pinsel, intelligenter Pinsel, Radierer.
import { $, msg } from './dom.js';
import { S } from './session.js';
import { app } from './state.js';
import { d2, seedAt } from './colour.js';
import { pushOp } from './history.js';
import { req } from './render.js';

function paintAt(x, y) {
  const { W, H, label } = S;
  const r = Math.max(1, +$('bs').value / 2 / app.s),
    r2 = r * r,
    add = app.mode !== 'erase';
  const xa = Math.max(0, Math.floor(x - r)),
    xb = Math.min(W - 1, Math.ceil(x + r)),
    ya = Math.max(0, Math.floor(y - r)),
    yb = Math.min(H - 1, Math.ceil(y + r));
  for (let yy = ya; yy <= yb; yy++) for (let xx = xa; xx <= xb; xx++) {
    const dx = xx - x,
      dy = yy - y;
    if (dx * dx + dy * dy > r2) continue;
    const i = yy * W + xx,
      v = label[i];
    if (add && v === 0) {
      if (app.stroke.seeds) {
        let hit = false;
        for (const sd of app.stroke.seeds) if (d2(i, sd) <= app.stroke.lim) {
          hit = true;
          break;
        }
        if (!hit) {
          app.stroke.skip++;
          continue;
        }
      }
      app.stroke.op.idx.push(i);
      app.stroke.op.prev.push(0);
      label[i] = app.stroke.id;
    } else if (!add && v !== 0) {
      app.stroke.op.idx.push(i);
      app.stroke.op.prev.push(v);
      label[i] = 0;
    }
  }
}
// smart brush: paint only pixels in the colour of the holds already selected (or of the spot where the stroke starts)
export function setBrushSeeds(q) {
  const { W, H, N, label } = S;
  const present = new Set();
  for (let i = 0; i < N; i++) if (label[i]) present.add(label[i]);
  let seeds = [...S.seedOf].filter(([id]) => present.has(id)).flatMap(([, v]) => v);
  if (!seeds.length) {
    const x = Math.max(0, Math.min(W - 1, Math.round(q.x))),
      y = Math.max(0, Math.min(H - 1, Math.round(q.y)));
    seeds = [seedAt(x, y)];
  }
  app.stroke.seeds = seeds;
  app.stroke.lim = (+$('tol').value * 1.8) ** 2;
}
export function strokeTo(x, y) {
  const r = Math.max(1, +$('bs').value / 2 / app.s);
  if (app.stroke.lx == null) paintAt(x, y);else {
    const d = Math.hypot(x - app.stroke.lx, y - app.stroke.ly),
      n = Math.max(1, Math.ceil(d / (r / 2)));
    for (let k = 1; k <= n; k++) paintAt(app.stroke.lx + (x - app.stroke.lx) * k / n, app.stroke.ly + (y - app.stroke.ly) * k / n);
  }
  app.stroke.lx = x;
  app.stroke.ly = y;
  req(true);
}
export function endStroke() {
  if (!app.stroke) return;
  if (app.stroke.seeds && !app.stroke.op.idx.length && app.stroke.skip > 50) msg('Der intelligente Pinsel malt nur in der Griff-Farbe. Zum freien Malen den normalen Pinsel nehmen.');
  if (pushOp(app.stroke.op)) S.lastOp = null;
  app.stroke = null;
  req(false);
}
// a finger touches down with a brush tool (x, y in image coordinates)
export function startStroke(x, y, mode, scale) {
  if (!S.N) return;
  if (app.stroke) endStroke();
  app.mode = mode;
  app.s = scale;
  app.stroke = { id: S.nextId++, op: { idx: [], prev: [] }, lx: null, ly: null, skip: 0 };
  if (mode === 'smart') setBrushSeeds({ x, y });
  strokeTo(x, y);
}
// a second finger came down right away: that was the start of a zoom gesture, so undo the dot
export function cancelStroke() {
  if (!app.stroke) return;
  const o = app.stroke.op;
  for (let k = o.idx.length - 1; k >= 0; k--) S.label[o.idx[k]] = o.prev[k];
  app.stroke = null;
  req(false);
}
