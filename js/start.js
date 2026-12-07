// Hügelwerk – start.js
// Spielschleife und Spielstart.

// ---------- Spielschleife: Träger bewegen und neu zeichnen ----------
let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  for (const c of carriers.values()) updateCarrier(c, dt);
  updateEconomy(dt);
  draw();
  requestAnimationFrame(loop);
}

// ---------- Start ----------
generateMap();
centerCamera();
resize();
updateStock();
requestAnimationFrame(loop);
