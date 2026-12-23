// BoulderPics – Sitzung: alle Daten des gerade bearbeiteten Fotos in einem Objekt. Ein neues Foto bekommt eine neue Sitzung;
// Abläufe, die auf etwas warten (KI), prüfen danach, ob ihre Sitzung noch die aktuelle ist.

export function newSession() {
  return {
    W: 0,
    H: 0,
    N: 0,
    orig: null,
    gray: null,
    Lc: null,
    Ac: null,
    Bc: null,
    Pa: null,
    Pb: null,
    Cn: null,
    A0: 0,
    B0: 0,
    label: null,
    alpha: null,
    tmp: null,
    stamp: null,
    queue: null,
    idata: null,
    out: null,
    olA: null,
    olR: null,
    olG: null,
    olB: null,
    cO: null,
    cG: null,
    ringA: null,
    ringB: null,
    sV: null,
    sE: null,
    rowM: null,
    lastNeon: null,
    gen: 0,
    nextId: 1,
    undoStack: [],
    redoStack: [],
    lastOp: null,
    lastSeed: null,
    seedOf: new Map(),
    desc: new Map(),
    foundIds: new Set(),
    autoTol: 0,
    curCls: null,
    tolTouched: false,
    renderVer: 0,
    ready: null,
    readyFull: null,
    olOv: null,
    src: null,
    srcW: 0,
    srcH: 0
  };
}
export let S = newSession();
export function setSession(x) {
  S = x;
}
