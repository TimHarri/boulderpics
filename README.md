# BoulderPics

Boulder-Fotos für TopLogger: Das Foto wird schwarzweiß, nur die Griffe des gewählten Boulders bleiben farbig.
Gleichfarbige Griffe anderer Boulder werden ebenfalls grau. Ergebnis: JPG mit bis zu 2000 Pixeln an der langen Seite.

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
- **Speichern oder Teilen** (Android-Teilen-Menü), danach „Nächster Boulder auf diesem Foto“.
- **Automatisch gesichert:** Foto und Auswahl liegen laufend auf dem Gerät. Nach dem Schließen der App kann man
  mit „Letzte Bearbeitung fortsetzen“ weitermachen.
- **Offline nutzbar** nach dem ersten Laden, mit Hinweis „Neue Version verfügbar“ bei Updates.

## Installation
Die Seite im Handy-Browser (Chrome) öffnen und im Menü „App installieren“ bzw.
„Installieren und Verknüpfung erstellen“ wählen.

## Dateien
| Datei | Inhalt |
|---|---|
| `index.html` | die komplette App (Oberfläche und Bildverarbeitung) |
| `sam-worker.js` | KI-Umrisserkennung im Hintergrund (WebGPU mit Selbsttest, sonst CPU) |
| `sw.js` | Service Worker: Offline-Speicher und Updates |
| `manifest.webmanifest`, `icon-*.png` | App-Installation und Symbol |
| `efficientsam_ti_*.onnx` | KI-Modell |
| `ort.webgpu.min.js`, `ort-wasm-simd-threaded.jsep.*` | KI-Laufzeit (ONNX Runtime Web) |

## Update
Neue Dateien hochladen und in `sw.js` die Zeile `const VERSION = 'boulderpics-v…'` hochzählen,
dazu die Zeile „Version …“ am Ende der Kurzanleitung in `index.html` (zeigt, welche Version auf dem Handy läuft).
Installierte Apps zeigen dann „Neue Version verfügbar“. Eine laufende Bearbeitung bleibt beim Neuladen erhalten.
KI-Modell und KI-Bibliothek liegen in eigenen Speichern und werden bei Updates nicht neu geladen
(nur wenn `LIB` bzw. `MODELS` in `sw.js` umbenannt wird).

## Verwendete Fremd-Software
- **ONNX Runtime Web** 1.22.0 (Microsoft), WebGPU-Variante mit CPU-Rückfall – MIT-Lizenz, siehe `LICENSE-MIT-onnxruntime.txt`.
  Dateien: `ort.webgpu.min.js`, `ort-wasm-simd-threaded.jsep.mjs`, `ort-wasm-simd-threaded.jsep.wasm`.
- **EfficientSAM-Ti** (Xiong et al., „EfficientSAM: Leveraged Masked Image Pretraining for Efficient Segment
  Anything“, https://github.com/yformer/EfficientSAM), ONNX-Export aus https://huggingface.co/spaces/yunyangx/EfficientSAM –
  Apache-2.0-Lizenz, siehe `LICENSE-Apache-2.0.txt`. Dateien: `efficientsam_ti_encoder.onnx`, `efficientsam_ti_decoder.onnx` (unverändert).
