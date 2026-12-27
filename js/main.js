// BoulderPics – Einstiegspunkt der Seite. Die Bildberechnung läuft im Rechenkern (js/engine/, eigener Hintergrundprozess).
import './log.js';   // first: catches errors of all other modules
import './dom.js';
import './state.js';
import './settings.js';
import { startEngine } from './engine.js';
import './ai.js';
import './view.js';
import './compose.js';
import './crop.js';
import './photo.js';
import './controls.js';
import './storage.js';
import './queue.js';
import './export.js';
import './gif.js';
import './update.js';
startEngine();
