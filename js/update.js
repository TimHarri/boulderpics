// BoulderPics – Offline-Speicher (Service Worker) und Hinweis „Neue Version verfügbar“.
import { $ } from './dom.js';
import { P } from './engine.js';
import { saveNow } from './storage.js';
import { log } from './log.js';
import { listStored } from './queue.js';

// app updates: a new version is fetched in the background and offered here; reload only when the user taps
if ('serviceWorker' in navigator) window.addEventListener('load', async () => {
  try {
    const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    let want = false;
    const offer = w => {
      if (!w || !navigator.serviceWorker.controller) return;
      $('updTxt').textContent = P.N ? 'Neue Version verfügbar – deine Bearbeitung bleibt erhalten.' : 'Neue Version von BoulderPics verfügbar.';
      $('upd').hidden = false;
      $('updGo').onclick = async () => {
        want = true;
        log('Info', 'Update auf neue Version gestartet');
        $('updGo').disabled = true;
        if (P.N) {
          try {
            sessionStorage.setItem('bp-resume', '1');
          } catch (e) {}
          await saveNow();
          await listStored();
        }
        w.postMessage('skip');
      };
    };
    if (reg.waiting) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (w) w.addEventListener('statechange', () => {
        if (w.state === 'installed') offer(w);
      });
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (want) location.reload();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  } catch (e) {}
});
