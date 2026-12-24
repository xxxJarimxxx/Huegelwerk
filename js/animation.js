// Hügelwerk – animation.js
// Abend 17 (Feinschliff) Teil 2: Animationen, damit die Welt lebendiger wirkt.
// - Bäume wiegen sich leicht im Wind (jeder etwas anders)
// - Wasser glitzert an einzelnen Stellen
// - Ein gefällter Baum kippt um und wirbelt Staub auf
// - Ein fertiges Gebäude hüpft kurz und es funkeln Sternchen
// - Bauplatz und Abriss machen eine Staubwolke
// - Ab und zu zieht ein kleiner Vogelschwarm über das Bild
// Alles ist nur Bild: Nichts davon ändert das Spiel oder wird gespeichert.

const animNow = () => performance.now() / 1000;
let effects = [];                       // { kind, X, Y, t0, dur, ... } in Weltpunkten (Bildpixel der Karte)
const pops = new Map();                 // Gebäude-Id → Zeitpunkt, an dem es fertig wurde (fürs Hüpfen)
let birds = null, birdTimer = 12;

function addEffect(kind, X, Y, extra = {}) {
  if (effects.length > 60) effects.shift();                      // nie zu viele auf einmal
  effects.push(Object.assign({ kind, X, Y, t0: animNow(), dur: kind === 'fall' ? 1.6 : kind === 'stars' ? 1.2 : 1.1, seed: Math.random() * 10 }, extra));
}
const effectAtTile = (kind, x, y, extra) => addEffect(kind, px(x, y), py(x, y), extra);
function popBuilding(b) {                                        // fertig: hüpfen und funkeln
  pops.set(b.id, animNow());
  effectAtTile('stars', b.x, b.y, { h: houseDims(b.type).h + houseDims(b.type).roof });
}

// ---------- Wind ----------
// Wie weit die Baumkrone gerade zur Seite geneigt ist (in Pixeln, vor der Baumgröße)
const windSway = i => Math.sin(animNow() * 1.4 + (i % 97) * 0.61) * 0.6 + Math.sin(animNow() * 0.37 + (i % 13)) * 0.5;

// ---------- Hüpfen beim Fertigwerden: Skalierung um den Fußpunkt ----------
function popScale(b) {
  const t0 = pops.get(b.id);
  if (t0 === undefined) return 1;
  const f = (animNow() - t0) / 0.7;
  if (f >= 1) { pops.delete(b.id); return 1; }
  return 1 + Math.sin(f * Math.PI * 2.5) * 0.12 * (1 - f);         // ein paar Mal nachfedern
}

// ---------- Glitzern auf dem Wasser (sichtbarer Bereich) ----------
function drawWaterGlints(x0, x1, y0, y1) {
  if (cam.zoom < 0.6) return;
  const t = animNow();
  ctx.lineWidth = 1.4; ctx.lineCap = 'round';
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, y);
    if (heights[i] > WATER_LEVEL || x < 1 || y < 1 || x >= MAP_W - 1 || y >= MAP_H - 1) continue;
    if (heights[i - 1] > WATER_LEVEL || heights[i + 1] > WATER_LEVEL || heights[i - MAP_W] > WATER_LEVEL || heights[i + MAP_W] > WATER_LEVEL) continue;   // nicht am Ufer
    const hsh = (Math.imul(i, 2654435761) >>> 0) % 1000 / 1000;
    if (hsh > 0.4) continue;                                      // nur an manchen Stellen
    const a = Math.sin(t * (0.8 + hsh * 2) + hsh * 40);
    if (a < 0.35) continue;                                       // die meiste Zeit unsichtbar
    const X = px(x, y) + (hsh * 37 % 1 - 0.5) * 12, Y = py(x, y) + (hsh * 53 % 1 - 0.5) * 6, l = 2.5 + (a - 0.35) * 7;
    ctx.strokeStyle = `rgba(235,248,255,${Math.min(0.9, (a - 0.35) * 1.6)})`;
    ctx.beginPath(); ctx.moveTo(X - l, Y); ctx.lineTo(X + l, Y); ctx.stroke();
  }
}

// ---------- Effekte in die Szene einreihen (von hinten nach vorne mitsortiert) ----------
function pushEffects(scene) {
  const t = animNow();
  effects = effects.filter(e => t - e.t0 < e.dur);
  for (const e of effects) {
    const f = (t - e.t0) / e.dur;
    if (e.kind === 'dust') scene.push({ y: e.Y + 2, draw: () => drawDust(e, f) });
    else if (e.kind === 'stars') scene.push({ y: e.Y + 3, draw: () => drawStars(e, f) });
    else if (e.kind === 'fall') scene.push({ y: e.Y + 0.1, draw: () => drawFallingTree(e, f) });
  }
}
function drawDust(e, f) {
  const n = e.big ? 9 : 6, r0 = e.big ? 7 : 4;
  for (let k = 0; k < n; k++) {
    const ang = k / n * Math.PI * 2 + e.seed, d = (e.big ? 16 : 9) * Math.sqrt(f);
    const X = e.X + Math.cos(ang) * d, Y = e.Y - 3 + Math.sin(ang) * d * 0.45 - f * (e.big ? 14 : 6);
    ctx.fillStyle = `rgba(190,170,140,${0.6 * (1 - f)})`;
    ctx.beginPath(); ctx.arc(X, Y, r0 * (0.6 + f), 0, Math.PI * 2); ctx.fill();
  }
}
function drawStars(e, f) {
  for (let k = 0; k < 6; k++) {
    const ang = k / 6 * Math.PI * 2 + e.seed, d = 10 + f * 16;
    const X = e.X + Math.cos(ang) * d, Y = e.Y - e.h * 0.6 + Math.sin(ang) * d * 0.6 - f * 10, s = 3.2 * (1 - f) + 0.6;
    ctx.fillStyle = `rgba(255,236,120,${1 - f})`;
    ctx.beginPath();                                              // kleiner vierzackiger Stern
    ctx.moveTo(X, Y - s * 1.6); ctx.lineTo(X + s * 0.4, Y - s * 0.4); ctx.lineTo(X + s * 1.6, Y); ctx.lineTo(X + s * 0.4, Y + s * 0.4);
    ctx.lineTo(X, Y + s * 1.6); ctx.lineTo(X - s * 0.4, Y + s * 0.4); ctx.lineTo(X - s * 1.6, Y); ctx.lineTo(X - s * 0.4, Y - s * 0.4);
    ctx.closePath(); ctx.fill();
  }
}
function drawFallingTree(e, f) {
  // erst kippen (beschleunigt), dann liegt er kurz und verblasst
  const tip = Math.min(1, f / 0.45), ang = tip * tip * 1.45 * e.dir, fade = f < 0.7 ? 1 : 1 - (f - 0.7) / 0.3;
  if (e.i !== undefined && picsReady) {
    const n = treeKind(e.i), h = picH(n, PIC_SCALE.tree) * treeVar(e.i);
    drawPic('stumpf', e.X, e.Y + 0.6, picH('stumpf', PIC_SCALE.tree) * 0.9, { alpha: f < 0.8 ? 1 : 1 - (f - 0.8) / 0.2 });   // Baumstumpf bleibt kurz stehen
    drawPic(n, e.X, e.Y - 1.5, h, { rot: ang, alpha: Math.max(0, fade) });
    if (f > 0.42 && !e.dusted) { e.dusted = true; addEffect('dust', e.X + h * 0.55 * e.dir, e.Y - 1); }
    return;
  }
  const s = 1.15;
  ctx.save(); ctx.globalAlpha = Math.max(0, fade);
  ctx.translate(e.X, e.Y); ctx.rotate(ang);
  ctx.fillStyle = '#5a3a1e'; ctx.fillRect(-1 * s, -7 * s, 2 * s, 7 * s);
  ctx.fillStyle = '#2f6b2a'; ctx.beginPath(); ctx.arc(0, -11 * s, 6 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4f9a3f'; ctx.beginPath(); ctx.arc(-1.8 * s, -12.5 * s, 3.4 * s, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (f > 0.42 && !e.dusted) { e.dusted = true; addEffect('dust', e.X + 12 * e.dir, e.Y - 1); }   // beim Aufschlagen Staub
}

// ---------- Vögel: ein kleiner Schwarm fliegt quer durchs Bild ----------
function updateBirds(dt) {
  if (birds) {
    birds.t += dt;
    if (birds.t > birds.life) birds = null;
    return;
  }
  birdTimer -= dt;
  if (birdTimer > 0 || cam.zoom < 0.45) return;
  birdTimer = 25 + Math.random() * 35;
  const dir = Math.random() < 0.5 ? 1 : -1, span = W / cam.zoom;
  birds = { t: 0, life: (span + 200) / 40, dir, X: cam.x - dir * (span / 2 + 60), Y: cam.y - (Math.random() * 0.5) * H / cam.zoom, n: 3 + Math.floor(Math.random() * 4), vy: (Math.random() - 0.5) * 8 };
}
function drawBirds() {
  if (!birds) return;
  const b = birds, X0 = b.X + b.dir * b.t * 40, Y0 = b.Y + b.vy * b.t;
  ctx.strokeStyle = 'rgba(30,25,20,0.75)'; ctx.lineWidth = 1.2 / Math.max(1, cam.zoom * 0.8); ctx.lineCap = 'round';
  for (let k = 0; k < b.n; k++) {                                // V-Form: einer vorne, die anderen schräg dahinter
    const row = Math.ceil(k / 2), side = k % 2 ? 1 : -1;
    const X = X0 - b.dir * row * 12, Y = Y0 + (k ? side * row * 8 : 0);
    const flap = Math.sin(b.t * 9 + k * 1.3) * 3, w = 6;
    ctx.beginPath(); ctx.moveTo(X - w, Y - flap); ctx.quadraticCurveTo(X - w / 2, Y - 1.5, X, Y); ctx.quadraticCurveTo(X + w / 2, Y - 1.5, X + w, Y - flap); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.12)';                          // Schatten weit unten auf dem Boden
    ctx.beginPath(); ctx.ellipse(X + 10, Y + 60, 2.5, 1, 0, 0, Math.PI * 2); ctx.fill();
  }
}

// Gebäude zeichnen – beim Fertigwerden kurz gestaucht und gestreckt (um den Fußpunkt)
function drawBuildingAnimated(b) {
  const s = b.ghost ? 1 : popScale(b);
  if (s === 1) return drawBuilding(b);
  const X = px(b.x, b.y), Y = py(b.x, b.y);
  ctx.save(); ctx.translate(X, Y); ctx.scale(2 - s, s); ctx.translate(-X, -Y);
  drawBuilding(b);
  ctx.restore();
}
