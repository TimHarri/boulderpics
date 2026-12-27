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
- **Ausschnitt, Format & Beschriftung (freiwillig):** Ausschnitt mit festem Seitenverhältnis (frei, 4:5, 1:1, 9:16, 3:4, wie Foto),
  Social-Media-Format mit unscharfem Rand statt Beschnitt, zwei Textzeilen und ein eigenes Logo in wählbarer Ecke, Vorschau.
  Wirkt nur auf das gespeicherte bzw. geteilte Bild, auch in Originalauflösung.
- **GIF mit Stil-Wechsel (freiwillig):** Normal ↔ Synthwave, Normal ↔ Comic oder alle drei; Übergang als Neonlinie, weich oder direkt.
  Text und Logo stehen pixelgenau fest darüber.
- **Mehrere Fotos nacheinander:** Fotoliste mit Blättern, „Nächstes Foto“ nach dem Speichern und Häkchen für gespeicherte Fotos.
  Jedes Foto behält Auswahl und Ausschnitt, auch nach dem Schließen der App.
- **Automatisch gesichert:** Foto und Auswahl liegen laufend auf dem Gerät. Nach dem Schließen der App kann man
  mit „Letzte Bearbeitung fortsetzen“ weitermachen.
- **Offline nutzbar** nach dem ersten Laden, mit Hinweis „Neue Version verfügbar“ bei Updates.

## Installation
Die Seite im Handy-Browser (Chrome) öffnen und im Menü „App installieren“ bzw.
„Installieren und Verknüpfung erstellen“ wählen.

## Aufbau
Reines HTML/JavaScript ohne Build-Schritt. `index.html` enthält nur Oberfläche und Gestaltung.

**Zwei Teile, zwei Threads:**
- **Seite** (`js/`, Einstieg `js/main.js`): Oberfläche, Gesten, Lupe, Speichern/Teilen, automatisches Sichern, KI-Steuerung.
  Sie zeigt die Bilder an, die der Rechenkern schickt, und bleibt dadurch auch während langer Berechnungen bedienbar.
- **Rechenkern** (`js/engine/`, Einstieg `js/engine/worker.js`): läuft als eigener Hintergrundprozess (Web Worker) und
  erledigt die gesamte Bildberechnung: Farbwerte, Griff-Erkennung, Verlauf, Pinsel, Stile, Zusammensetzen des Bildes,
  Originalauflösung.

Die Seite schickt Aufträge (`send`/`call` in `js/engine.js`), der Rechenkern antwortet mit Bildern, Meldungen und
Knopf-Zuständen. Damit die Rechenkern-Module wie gewohnt `$('tol').value` lesen oder Knöpfe sperren können,
gibt es im Rechenkern eine Ersatz-Oberfläche (`js/engine/dom.js`): Lesen liefert die mitgeschickten Einstellungen,
Ändern wird als Nachricht an die Seite weitergereicht. Jedes Bild trägt die Nummer des letzten erledigten Auftrags;
so weiß die Seite, ob das angezeigte Bild aktuell ist (wichtig für Speichern und Teilen).

**Sitzung:** Im Rechenkern liegen alle Daten des gerade bearbeiteten Fotos in einem Objekt `S` (`js/engine/session.js`).
Ein neues Foto bekommt eine neue Sitzung. Abläufe, die auf etwas warten (KI-Umriss, „Alle“), merken sich ihre Sitzung
und brechen ab, wenn inzwischen ein anderes Foto geladen wurde.

| Seite (`js/`) | Aufgabe |
|---|---|
| `log.js` | Fehlerprotokoll (auch für Fehler aus dem Rechenkern) |
| `dom.js`, `state.js` | Seitenelemente, Meldungen; Zustand der Oberfläche (Werkzeug, Stil, Original-Ansicht) |
| `settings.js` | Regler und Häkchen laden, speichern, anzeigen, an den Rechenkern geben |
| `engine.js` | Verbindung zum Rechenkern: Aufträge, Antworten, Bilder anzeigen |
| `photo.js` | Foto laden, in Arbeitsauflösung zeichnen, an den Rechenkern geben |
| `queue.js` | Fotos auswählen, Fotoliste (mehrere Fotos nacheinander) |
| `ai.js` | KI-Modell (EfficientSAM-Ti in `sam-worker.js`) laden, Foto analysieren, Umrisse liefern |
| `view.js` | Zoom, Gesten, Pinselkreis, Lupe |
| `controls.js` | Knöpfe und Regler |
| `storage.js` | Automatisch sichern / Fortsetzen (IndexedDB) |
| `export.js` | Speichern, Teilen, Originalauflösung anstoßen |
| `compose.js` | Fertiges Bild zusammensetzen: Ausschnitt, Format, Text, Logo; Vorschau |
| `gif.js`, `gif-worker.js` | GIF mit Stil-Wechsel: Ablauf und Encoder (eigener Hintergrundprozess) |
| `crop.js` | Ausschnitt-Rahmen auf dem Foto |
| `update.js` | Service Worker und Update-Hinweis |

| Rechenkern (`js/engine/`) | Aufgabe |
|---|---|
| `worker.js` | Einstieg: Aufträge der Seite annehmen |
| `dom.js`, `state.js` | Ersatz-Oberfläche (Einstellungen lesen, Änderungen melden); Zustand (Stil, Pinselstrich) |
| `session.js` | Sitzung pro Foto |
| `photo.js` | Farbwerte und Weißabgleich berechnen, neue Sitzung |
| `colour.js` | Farbmodell und Farbabstand |
| `segment.js` | Griff-Erkennung (Flächenwachstum, Glätten, Farbzettel, Prüfungen gegen Wand/Volumen) |
| `ai.js` | KI-Umrisse anfragen und mit der Griff-Farbe abgleichen |
| `actions.js` | Antippen, „Alle“, „Ähnliche entfernen“ (nacheinander abgearbeitet) |
| `history.js` | Rückgängig / Wiederherstellen, Auswahl leeren |
| `tolerance.js` | Toleranz pro Griff-Farbe |
| `brush.js` | Pinsel, intelligenter Pinsel, Radierer |
| `filters.js`, `styles.js` | Weichzeichner; Bildstile Comic und Synthwave |
| `render.js` | Bild zusammensetzen und an die Seite schicken |
| `fullres.js` | Bild in Originalauflösung (in Streifen gerechnet, spart Speicher) |
| `storage.js` | Stand für „automatisch sichern“ liefern und wiederherstellen |

## Dateien
| Datei | Inhalt |
|---|---|
| `index.html` | Oberfläche und Gestaltung |
| `version.js` | Versionsnummer (einzige Stelle) |
| `js/*.js` | Seite (siehe oben) |
| `js/engine/*.js` | Rechenkern (siehe oben) |
| `sam-worker.js` | KI-Umrisserkennung im Hintergrund (WebGPU mit Selbsttest, sonst CPU) |
| `sw.js` | Service Worker: Offline-Speicher und Updates |
| `manifest.webmanifest`, `icon-*.png` | App-Installation und Symbol |
| `efficientsam_ti_*.onnx` | KI-Modell |
| `ort.webgpu.min.js`, `ort-wasm-simd-threaded.jsep.*` | KI-Laufzeit (ONNX Runtime Web) |

## Update
Neue Dateien hochladen und in `version.js` die Versionsnummer hochzählen (die einzige Stelle; Seite und Service Worker lesen sie dort).
Kommt ein neues Modul in `js/` oder `js/engine/` dazu, muss es auch in die Liste `SHELL` in `sw.js`, sonst fehlt es offline.
Installierte Apps zeigen dann „Neue Version verfügbar“. Eine laufende Bearbeitung bleibt beim Neuladen erhalten.
KI-Modell und KI-Bibliothek liegen in eigenen Speichern und werden bei Updates nicht neu geladen
(nur wenn `LIB` bzw. `MODELS` in `sw.js` umbenannt wird).

## Verwendete Fremd-Software
- **ONNX Runtime Web** 1.22.0 (Microsoft), WebGPU-Variante mit CPU-Rückfall – MIT-Lizenz, siehe `LICENSE-MIT-onnxruntime.txt`.
  Dateien: `ort.webgpu.min.js`, `ort-wasm-simd-threaded.jsep.mjs`, `ort-wasm-simd-threaded.jsep.wasm`.
- **EfficientSAM-Ti** (Xiong et al., „EfficientSAM: Leveraged Masked Image Pretraining for Efficient Segment
  Anything“, https://github.com/yformer/EfficientSAM), ONNX-Export aus https://huggingface.co/spaces/yunyangx/EfficientSAM –
  Apache-2.0-Lizenz, siehe `LICENSE-Apache-2.0.txt`. Dateien: `efficientsam_ti_encoder.onnx`, `efficientsam_ti_decoder.onnx` (unverändert).
