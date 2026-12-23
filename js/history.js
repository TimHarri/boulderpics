// BoulderPics – Auswahl ändern mit Rückgängig/Wiederherstellen.
import { $ } from './dom.js';
import { S } from './session.js';
import { req } from './render.js';

export function pushOp(op) {
  if (!op.idx.length) return false;
  S.undoStack.push(op);
  S.redoStack = [];
  if (S.undoStack.length > 40) S.undoStack.shift();
  updateButtons();
  return true;
}
export function undoRaw() {
  const { label } = S;
  const op = S.undoStack.pop();
  if (!op) return;
  // remember what was there, so "Wiederherstellen" can put it back
  const nx = new Int32Array(op.idx.length);
  for (let k = op.idx.length - 1; k >= 0; k--) {
    const i = op.idx[k];
    nx[k] = label[i];
    label[i] = op.prev[k];
  }
  op.next = nx;
  S.redoStack.push(op);
  if (S.redoStack.length > 40) S.redoStack.shift();
  if (S.lastOp && S.lastOp.len > S.undoStack.length) S.lastOp = null;
  updateButtons();
}
export function redoRaw() {
  const { label } = S;
  const op = S.redoStack.pop();
  if (!op) return;
  for (let k = 0; k < op.idx.length; k++) label[op.idx[k]] = op.next[k];
  S.undoStack.push(op);
  S.lastOp = op.lo ? Object.assign({}, op.lo, {
    len: S.undoStack.length
  }) : null;
  updateButtons();
}
export function updateButtons() {
  $('undo').disabled = !S.undoStack.length;
  $('redo').disabled = !S.redoStack.length;
  $('all').disabled = !S.lastSeed;
}
export function removeId(id) {
  const { N, label } = S;
  const op = {
    idx: [],
    prev: []
  };
  for (let i = 0; i < N; i++) if (label[i] === id) {
    op.idx.push(i);
    op.prev.push(id);
    label[i] = 0;
  }
  pushOp(op);
  S.lastOp = null;
}
// "Auswahl leeren" (one undo step)
export function clearAll() {
  const { N, label } = S;
  const op = {
    idx: [],
    prev: []
  };
  for (let i = 0; i < N; i++) if (label[i]) {
    op.idx.push(i);
    op.prev.push(label[i]);
    label[i] = 0;
  }
  pushOp(op);
  S.lastOp = null;
  req(false);
}
