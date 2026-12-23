# BoulderPics

Boulder-Fotos für TopLogger: Das Foto wird schwarzweiß, nur die Griffe des gewählten Boulders bleiben farbig.
Gleichfarbige Griffe anderer Boulder werden ebenfalls grau. Ergebnis: JPG mit bis zu 2000 Pixeln an der langen Seite,
wahlweise in Originalauflösung (bis 4096 Pixel).

Läuft komplett im Browser bzw. als installierte App auf dem Handy. Fotos verlassen das Gerät nicht.

**App:** https://timharri.github.io/boulderpics/

## Funktionen
- **Griffe antippen:** Die App erkennt den Griff über seine Farbe. Optional verfeinert eine KI-Umrisserkennung
  (EfficientSAM-Ti, einmalig ca. 63 MB) die Kanten. Wenn das Gerät es unterstützt, rechnet die KI auf dem Grafikchip (WebGPU),
  sonst automatisch auf dem Prozessor.
- **„Alle“:** findet alle Griffe dieser Farbe im Foto. **„Ähnliche entfernen“** nimmt Griffe einer ähnlichen, aber anderen Farbe wieder heraus.
- **Werkzeuge:** Antippen, intelligenter Pinsel, normaler Pinsel, Radierer (mit Lupe beim Malen per Finger), Zoom, Vorher-Ansicht (Auge).
- **Rückgängig / Wiederherstellen** (auch Strg+Z / Strg+Y).
- **Toleranz pro Griff-Farbe:** Die zuletzt bei einer Farbe genutzte Toleranz wird beim nächsten Boulder dieser Farbe wieder genommen.
- **Farbzettel** (Schwierigkeitsgrad) am Griff bleiben auf Wunsch farbig.
- **Bildstile:** Normal, Comic, Synthwave.
- **Einstellungen:** Farben verstärken, Umrisslinie in Griff-Farbe (dezent/mittel/kräftig), Helligkeit des Hintergrunds, weiche Kanten.
- **Speichern oder Teilen** (Android-Teilen-Menü), wahlweise in Originalauflösung, danach „Nächster Boulder auf diesem Foto“.
- **Automatisch gesichert:** Foto und Auswahl liegen laufend auf dem Gerät. Nach dem Schließen der App kann man
  mit „Letzte Bearbeitung fortsetzen“ weitermachen.
- **Offline nutzbar** nach dem ersten Laden, mit Hinweis „Neue Version verfügbar“ bei Updates.

## Installation
Die Seite im Handy-Browser (Chrome) öffnen und im Menü „App installieren“ bzw.
„Installieren und Verknüpfung erstellen“ wählen.

## Aufbau
Reines HTML/JavaScript ohne Build-Schritt. `index.html` enthält nur Oberfläche und Gestaltung,
das Programm liegt als ES-Module in `js/` (Einstieg: `js/main.js`).

**Sitzung:** Alle Daten des gerade bearbeiteten Fotos (Pixel, Farbwerte, Auswahl, Verlauf, Zwischenspeicher der Stile)
liegen in einem Objekt `S` (`js/session.js`). Ein neues Foto bekommt eine neue Sitzung, die alte wird komplett verworfen.
Abläufe, die auf etwas warten (KI-Umriss, „Alle“), merken sich ihre Sitzung und brechen ab, wenn inzwischen ein anderes Foto geladen wurde.
Zustand, der nicht an ein Foto gebunden ist (Werkzeug, Stil, Original-Ansicht, laufender Pinselstrich), liegt in `app` (`js/state.js`).

| Modul | Aufgabe |
|---|---|
| `log.js` | Fehlerprotokoll (Fehler, Warnungen, wichtige Ereignisse; unter „Weitere Einstellungen“ teilbar) |
| `dom.js` | Zugriff auf Seitenelemente, Meldungen, Ladeanzeige |
| `session.js`, `state.js` | Sitzung pro Foto, gemeinsamer Zustand |
| `settings.js` | Regler und Häkchen laden, speichern, anzeigen |
| `photo.js` | Foto laden, Farbwerte und Weißabgleich berechnen, neue Sitzung |
| `colour.js` | Farbmodell und Farbabstand |
| `segment.js` | Griff-Erkennung (Flächenwachstum, Glätten, Farbzettel, Prüfungen gegen Wand/Volumen) |
| `ai.js` | KI-Umrisserkennung im Web Worker und Abgleich mit der Griff-Farbe |
| `actions.js` | Antippen, „Alle“, „Ähnliche entfernen“ |
| `history.js` | Rückgängig / Wiederherstellen, Auswahl leeren |
| `tolerance.js` | Toleranz pro Griff-Farbe |
| `brush.js` | Pinsel, intelligenter Pinsel, Radierer |
| `filters.js` | Weichzeichner |
| `styles.js` | Bildstile Comic und Synthwave |
| `render.js` | Bild zusammensetzen, JPG im Hintergrund vorbereiten |
| `view.js` | Zoom, Gesten, Pinselkreis, Lupe |
| `controls.js` | Knöpfe und Regler |
| `storage.js` | Automatisch sichern / Fortsetzen (IndexedDB) |
| `export.js` | Speichern und Teilen |
| `fullres.js` | Speichern in Originalauflösung (Auswahl wird weich auf das Originalfoto übertragen) |
| `update.js` | Service Worker und Update-Hinweis |

## Dateien
| Datei | Inhalt |
|---|---|
| `index.html` | Oberfläche und Gestaltung |
| `version.js` | Versionsnummer (einzige Stelle) |
| `js/*.js` | das Programm (siehe oben) |
| `sam-worker.js` | KI-Umrisserkennung im Hintergrund (WebGPU mit Selbsttest, sonst CPU) |
| `sw.js` | Service Worker: Offline-Speicher und Updates |
| `manifest.webmanifest`, `icon-*.png` | App-Installation und Symbol |
| `efficientsam_ti_*.onnx` | KI-Modell |
| `ort.webgpu.min.js`, `ort-wasm-simd-threaded.jsep.*` | KI-Laufzeit (ONNX Runtime Web) |

## Update
Neue Dateien hochladen und in `version.js` die Versionsnummer hochzählen (die einzige Stelle; Seite und Service Worker lesen sie dort).
Kommt ein neues Modul in `js/` dazu, muss es auch in die Liste `SHELL` in `sw.js`, sonst fehlt es offline.
Installierte Apps zeigen dann „Neue Version verfügbar“. Eine laufende Bearbeitung bleibt beim Neuladen erhalten.
KI-Modell und KI-Bibliothek liegen in eigenen Speichern und werden bei Updates nicht neu geladen
(nur wenn `LIB` bzw. `MODELS` in `sw.js` umbenannt wird).

## Verwendete Fremd-Software
- **ONNX Runtime Web** 1.22.0 (Microsoft), WebGPU-Variante mit CPU-Rückfall – MIT-Lizenz, siehe `LICENSE-MIT-onnxruntime.txt`.
  Dateien: `ort.webgpu.min.js`, `ort-wasm-simd-threaded.jsep.mjs`, `ort-wasm-simd-threaded.jsep.wasm`.
- **EfficientSAM-Ti** (Xiong et al., „EfficientSAM: Leveraged Masked Image Pretraining for Efficient Segment
  Anything“, https://github.com/yformer/EfficientSAM), ONNX-Export aus https://huggingface.co/spaces/yunyangx/EfficientSAM –
  Apache-2.0-Lizenz, siehe `LICENSE-Apache-2.0.txt`. Dateien: `efficientsam_ti_encoder.onnx`, `efficientsam_ti_decoder.onnx` (unverändert).
