// Grubenwerk – steuerung.js
// Maus, Finger, Mausrad, Tastatur und die Knöpfe in der Leiste.

// ---------- Ziehen mit Maus oder Finger, Zoomen mit zwei Fingern ----------
const finger = new Map();
let pinchAbstand = 0, pinchMitte = null, tippStart = null, tippGueltig = false;
function lage(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function pinch() {
  const [a, b] = [...finger.values()];
  return { abstand: Math.hypot(a.x - b.x, a.y - b.y), mitte: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
}
function zeigerAuf(sx, sy) {
  const w = bildschirmZuWelt(sx, sy);
  zeiger = { x: Math.floor(w.x / BLOCK), y: Math.floor(w.y / BLOCK) };
  zeigeInfo();
}

canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  finger.set(e.pointerId, lage(e));
  canvas.classList.add('ziehen');
  if (finger.size === 1) { tippStart = lage(e); tippGueltig = true; } else tippGueltig = false;
  if (finger.size === 2) { const p = pinch(); pinchAbstand = p.abstand; pinchMitte = p.mitte; }
});
canvas.addEventListener('pointermove', e => {
  const p = lage(e);
  if (!finger.has(e.pointerId)) {                         // Maus nur bewegt: Block anzeigen
    if (e.pointerType === 'mouse') zeigerAuf(p.x, p.y);
    return;
  }
  const vorher = finger.get(e.pointerId);
  finger.set(e.pointerId, p);
  if (tippGueltig && Math.hypot(p.x - tippStart.x, p.y - tippStart.y) > 8) tippGueltig = false;
  if (finger.size === 1) {
    cam.x -= (p.x - vorher.x) / cam.zoom; cam.y -= (p.y - vorher.y) / cam.zoom;
    kameraBegrenzen();
  } else if (finger.size === 2) {
    const s = pinch();
    cam.x -= (s.mitte.x - pinchMitte.x) / cam.zoom; cam.y -= (s.mitte.y - pinchMitte.y) / cam.zoom;
    if (pinchAbstand > 0) zoomeBei(s.mitte.x, s.mitte.y, s.abstand / pinchAbstand);
    pinchAbstand = s.abstand; pinchMitte = s.mitte;
    kameraBegrenzen();
  }
});
function fingerWeg(e) {
  if (tippGueltig && finger.size === 1) { const p = lage(e); zeigerAuf(p.x, p.y); }   // Antippen: Block anzeigen
  finger.delete(e.pointerId);
  if (finger.size < 2) pinchAbstand = 0;
  if (finger.size === 0) canvas.classList.remove('ziehen');
}
canvas.addEventListener('pointerup', fingerWeg);
canvas.addEventListener('pointercancel', fingerWeg);
canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !finger.size) { zeiger = null; zeigeInfo(); } });

canvas.addEventListener('wheel', e => {
  e.preventDefault();
  const p = lage(e);
  if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) * 2) zoomeBei(p.x, p.y, Math.exp(-e.deltaY * 0.01));
  else if (e.shiftKey) zoomeBei(p.x, p.y, Math.exp(-e.deltaY * 0.0015));
  else { cam.y += e.deltaY / cam.zoom; kameraBegrenzen(); }      // Mausrad: nach unten und oben
}, { passive: false });

// ---------- Tastatur: Pfeiltasten oder WASD schieben die Kamera ----------
const tasten = new Set();
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { tasten.add(k); e.preventDefault(); }
  if (k === 'pagedown') { cam.y += H / cam.zoom * 0.8; kameraBegrenzen(); }
  if (k === 'pageup') { cam.y -= H / cam.zoom * 0.8; kameraBegrenzen(); }
  if (k === 'home') zurOberflaeche();
  if (k === '+') zoomeBei(W / 2, H / 2, 1.25);
  if (k === '-') zoomeBei(W / 2, H / 2, 0.8);
});
addEventListener('keyup', e => tasten.delete(e.key.toLowerCase()));
addEventListener('blur', () => tasten.clear());

const KAMERA_TEMPO = 700;   // Pixel pro Sekunde (bei Zoom 1)
function bewegeKamera(dt) {
  let dx = 0, dy = 0;
  if (tasten.has('arrowleft') || tasten.has('a')) dx -= 1;
  if (tasten.has('arrowright') || tasten.has('d')) dx += 1;
  if (tasten.has('arrowup') || tasten.has('w')) dy -= 1;
  if (tasten.has('arrowdown') || tasten.has('s')) dy += 1;
  if (!dx && !dy) return;
  cam.x += dx * KAMERA_TEMPO * dt / cam.zoom;
  cam.y += dy * KAMERA_TEMPO * dt / cam.zoom;
  kameraBegrenzen();
}

// ---------- Knöpfe ----------
const samenEl = document.getElementById('samen');
function zurOberflaeche() { kameraStart(); kameraBegrenzen(); }
function startNeueWelt(nr) {
  neueWelt(nr);
  samenEl.value = nr;
  tiefsterBlick = 0; letzteTiefe = -1;
  zeigeInfo();
}
document.getElementById('neueWelt').onclick = () => startNeueWelt(1 + Math.floor(Math.random() * 99999));
document.getElementById('oben').onclick = zurOberflaeche;
document.getElementById('zin').onclick = () => zoomeBei(W / 2, H / 2, 1.25);
document.getElementById('zout').onclick = () => zoomeBei(W / 2, H / 2, 0.8);
// Eigene Weltnummer eintippen: gleiche Nummer = gleiche Welt
samenEl.addEventListener('change', () => {
  const nr = Math.floor(Number(samenEl.value));
  if (nr >= 1 && nr <= 999999999) startNeueWelt(nr); else samenEl.value = samen;
});
