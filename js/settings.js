// BoulderPics – Einstellungen (Regler, Häkchen) laden, speichern, anzeigen.
import { $ } from './dom.js';
import { samStart, samStop } from './ai.js';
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
$('aion').addEventListener('change', () => {
  saveSettings();
  if ($('aion').checked) {
    samStart();
  } else samStop();
});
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
