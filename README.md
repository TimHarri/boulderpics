# BoulderPics

Boulder-Fotos schwarzweiß machen – nur die Griffe des Boulders bleiben farbig. Fertig als JPG für TopLogger.

Läuft komplett im Browser bzw. als installierte App auf dem Handy. Fotos verlassen das Gerät nicht.

## Installation
Die App wird über GitHub Pages bereitgestellt. Danach im Handy-Browser (Chrome) die Seite öffnen und
im Menü „App installieren“ bzw. „Zum Startbildschirm hinzufügen“ wählen.

## Update
Neue Dateien hochladen und in `sw.js` die Zeile `const VERSION = 'boulderpics-v1'` hochzählen (v2, v3 …),
damit installierte Apps die neue Version laden.

## Verwendete Fremd-Software
- **ONNX Runtime Web** 1.22.0 (Microsoft) – MIT-Lizenz, siehe `LICENSE-MIT-onnxruntime.txt`.
  Dateien: `ort.wasm.min.js`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm`.
- **EfficientSAM-Ti** (Xiong et al., „EfficientSAM: Leveraged Masked Image Pretraining for Efficient Segment
  Anything“, https://github.com/yformer/EfficientSAM), ONNX-Export aus https://huggingface.co/spaces/yunyangx/EfficientSAM –
  Apache-2.0-Lizenz, siehe `LICENSE-Apache-2.0.txt`. Dateien: `efficientsam_ti_encoder.onnx`, `efficientsam_ti_decoder.onnx` (unverändert).
