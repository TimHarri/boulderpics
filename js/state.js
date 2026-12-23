// BoulderPics – Zustand, der nicht an ein Foto gebunden ist und von mehreren Modulen geändert wird.

// state shared by several parts of the app (not tied to one photo)
export const app = {
  style: 0,
  mode: 'wand',
  showOrig: false,
  stroke: null,
  restoring: false,
  cropEdit: false
};
