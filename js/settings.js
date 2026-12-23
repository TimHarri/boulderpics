// BoulderPics – Einstellungen (Regler, Häkchen) laden, speichern, anzeigen.
import { $ } from './dom.js';
import { hooks } from './engine.js';
export const sliders = ['tol', 'bs', 'bg', 'fe', 'vb', 'ol'];
const fmt = {
  tol: v => v,
  bs: v => v + ' px',
  bg: v => v + ' %',
  fe: v => v == 0 ? 'aus' : v,
  vb: v => v == 0 ? 'aus' : v + ' %',
  ol: v => ['aus', 'dezent', 'mittel', 'kräftig'][v]
};
try {
  const st = JSON.parse(localStorage.getItem('bf-settings2') || '{}');
  for (const k of sliders) if (st[k] != null) $(k).value = st[k];
  if (st.tags != null) $('tags').checked = st.tags;
  if (st.aion != null) $('aion').checked = st.aion;
  if (st.loupe != null) $('loupeOn').checked = st.loupe;
  if (st.full != null) $('fullres').checked = st.full;
} catch (e) {}
export function saveSettings() {
  try {
    const o = {};
    for (const k of sliders) o[k] = $(k).value;
    o.tags = $('tags').checked;
    o.aion = $('aion').checked;
    o.loupe = $('loupeOn').checked;
    o.full = $('fullres').checked;
    localStorage.setItem('bf-settings2', JSON.stringify(o));
  } catch (e) {}
}
$('tags').addEventListener('change', saveSettings);
$('loupeOn').addEventListener('change', saveSettings);
$('fullres').addEventListener('change', saveSettings);
// settings the engine needs
hooks.cfg = () => {
  const c = {};
  for (const k of sliders) c[k] = $(k).value;
  for (const k of ['tags', 'fullres']) c[k] = $(k).checked;
  try { c.tolMem = JSON.parse(localStorage.getItem('bp-tolcol') || '{}'); } catch (e) { c.tolMem = {}; }
  return c;
};
// the engine moved a slider (tolerance per hold colour, restored work): show and save it
hooks.sliderSet = () => {
  showVals();
  saveSettings();
};
export function showVals() {
  for (const k of sliders) {
    const e = $(k);
    $(k + 'V').textContent = fmt[k](e.value);
    e.style.setProperty('--p', (e.value - e.min) / (e.max - e.min) * 100 + '%');
  }
}
showVals();
// version line at the end of the guide (number from version.js)
$('verLine').textContent = 'Version ' + (self.BP_VERSION || '?');
