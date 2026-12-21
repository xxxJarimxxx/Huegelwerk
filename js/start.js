// Hügelwerk – start.js
// Spielschleife und Spielstart.

// ---------- Spielschleife: Träger bewegen und neu zeichnen ----------
let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  for (const c of carriers.values()) { updateCarrier(c, dt); if (c.donkey) updateCarrier(c.donkey, dt); }
  updateEconomy(dt);
  autoSave(dt);
  draw();
  requestAnimationFrame(loop);
}

// ---------- Start: gespeichertes Spiel fortsetzen, sonst eine neue Karte ----------
const resumed = loadGame();
if (!resumed) { generateMap(); centerCamera(); }
resize();
updateStock();
if (resumed) toast('Willkommen zurück – dein Spiel geht weiter', true);
else if (foeHello) toast(foeHello, true, realms[2] && realms[2].buildings[0]);   // antippen: zu Lilaland schauen
requestAnimationFrame(loop);
// Als App offline spielbar machen (nur auf der echten Webseite, nicht als Datei oder eingebettet)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && window.top === window.self)
  navigator.serviceWorker.register('sw.js').catch(() => {});
