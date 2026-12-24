// Hügelwerk – start.js
// Spielschleife und Spielstart.

// ---------- Spielschleife: Träger bewegen und neu zeichnen ----------
let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  ambientSounds(dt);
  trackFrame(dt);
  if (!paused) {                                          // im Startmenü und auf dem Ende-Bildschirm steht das Spiel still
    for (const c of carriers.values()) { updateCarrier(c, dt); if (c.donkey) updateCarrier(c.donkey, dt); }
    updateEconomy(dt);
    updateBirds(dt);
    autoSave(dt);
  }
  draw();
  requestAnimationFrame(loop);
}

// ---------- Start: gespeichertes Spiel laden (sonst eine neue Karte), dann das Startmenü zeigen ----------
const resumed = loadGame();
if (!resumed) { generateMap(); centerCamera(); }
resize();
updateStock();
openStartMenu(!resumed);                                 // Startmenü: weiterspielen oder neue Karte
requestAnimationFrame(loop);
// Als App offline spielbar machen (nur auf der echten Webseite, nicht als Datei oder eingebettet)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && window.top === window.self)
  navigator.serviceWorker.register('sw.js').catch(() => {});
