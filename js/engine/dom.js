// BoulderPics Rechenkern – Ersatz für die Oberfläche im Hintergrundprozess.
// $('tol').value liest die von der Seite mitgeschickte Einstellung; Änderungen an Elementen (Knopf sperren,
// Text setzen, Regler verstellen) gehen als Nachricht an die Seite, die sie dort ausführt.
export const MAXS = 2000;
export const cfg = {};   // tol, bs, bg, fe, vb, ol (Regler), tags, fullres (Häkchen), tolMem, samState
export function post(m, transfer) {
  self.postMessage(m, transfer || []);
}
const proxies = {};
function element(id) {
  const style = new Proxy({}, {
    set(_, k, v) { post({ t: 'dom', id, prop: 'style.' + k, value: v }); return true; },
    get() { return ''; }
  });
  return new Proxy({}, {
    get(_, k) {
      if (k === 'value' || k === 'checked') return cfg[id];
      if (k === 'style') return style;
      return undefined;
    },
    set(_, k, v) {
      if (k === 'value' || k === 'checked') cfg[id] = v;
      post({ t: 'dom', id, prop: k, value: v });
      return true;
    }
  });
}
export function $(id) {
  return proxies[id] || (proxies[id] = element(id));
}
export function msg(text, warn) {
  post({ t: 'msg', text, warn: !!warn });
}
export function busy(on) {
  post({ t: 'busy', on: !!on });
}
// number of the last message from the page that has been handled (sent along with every picture, so the
// page knows whether the picture it shows is up to date)
export const seq = { last: 0 };
