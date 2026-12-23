// BoulderPics Rechenkern – Zustand, der nicht an ein Foto gebunden ist (von der Seite mitgeteilt).
export const app = {
  style: 0,        // 0 normal, 1 Comic, 2 Synthwave
  showOrig: false, // Auge gedrückt: Original zeigen
  mode: 'wand',    // Werkzeug des laufenden Pinselstrichs
  stroke: null,    // laufender Pinselstrich
  s: 1             // Zoomfaktor der Ansicht (Pinselgröße in Bildpixeln)
};
