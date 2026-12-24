// Hügelwerk – landschaft.js
// Abend 17 (Feinschliff): lebendigeres Wasser und lebendigere Wiesen. Alles nur Bild, nichts wird gespeichert.
// - Wasser: Wellen ziehen über die Seen, am Ufer schwappt ein heller Schaumrand vor und zurück
//   (dazu: türkis am Ufer, tiefblau in der Mitte – das malt gelaende-zeichnen.js einmal vor)
// - Wiese: Grasbüschel wiegen sich im Wind, Wildblumen, kleine Büsche (nur wo nichts steht oder liegt)
// - Wolkenschatten ziehen langsam über das Land
// Gezeichnet wird nur, was gerade zu sehen ist; ganz weit herausgezoomt fällt das Kleinzeug weg.

// Fester Zufallswert 0..1 für einen Punkt (immer gleich, damit nichts flackert)
const hash01 = (i, salt = 0) => (Math.imul(i + salt * 7919, 2654435761) >>> 0) % 10007 / 10007;
const isWaterAt = i => heights[i] <= WATER_LEVEL;

// Automatische Bremse: Wird das Bild auf einem Gerät ruckelig (unter etwa 35 Bildern pro Sekunde),
// lässt das Spiel den bewegten Schaum und die meisten Gräser weg; läuft es wieder flüssig, kommen sie zurück.
let lowDetail = false, frameAvg = 1 / 60;
function trackFrame(dt) {
  if (dt <= 0 || dt > 0.25 || document.hidden) return;             // Pausen und Hintergrund nicht mitzählen
  frameAvg += (dt - frameAvg) * 0.02;
  if (!lowDetail && frameAvg > 1 / 35) lowDetail = true;
  else if (lowDetail && frameAvg < 1 / 52) lowDetail = false;
}

// ---------- Vorlagen (Sprites) ----------
// Gras, Blumen, Büsche, Schaum und Wellen werden einmal in kleine Bilder vorgemalt (3-fach scharf)
// und beim Zeichnen nur noch eingesetzt – das ist viel schneller als jedes Mal neu zu zeichnen.
const SPR = 3, SWAYS = [-1, -0.5, 0, 0.5, 1];          // fünf Neigungen im Wind
function sprite(w, h, ax, ay, paint) {                // ax, ay = Fußpunkt im Bild (Weltpixel)
  const c = document.createElement('canvas'); c.width = Math.ceil(w * SPR); c.height = Math.ceil(h * SPR);
  const g = c.getContext('2d'); g.scale(SPR, SPR); g.lineCap = 'round'; paint(g, ax, ay);
  return { c, w, h, ax, ay };
}
const putSprite = (sp, X, Y) => ctx.drawImage(sp.c, X - sp.ax, Y - sp.ay, sp.w, sp.h);
const FLOWER_COLORS = ['#fbfbf2', '#f6d23a', '#e8483c', '#b27ae8', '#f49ac1'];
const SPRITES = (() => {
  const tuft = (dry, hgt) => SWAYS.map(sw => sprite(12, hgt + 2, 6, hgt + 1, (g, X, Y) => {
    const sway = sw * 1.1;
    g.lineWidth = 0.9; g.strokeStyle = dry ? '#8d8a3e' : '#3e7d2b'; g.beginPath();
    for (const dx of [-1.6, 0, 1.6]) { g.moveTo(X + dx * 0.5, Y); g.quadraticCurveTo(X + dx, Y - hgt * 0.6, X + dx * 1.3 + sway, Y - hgt + Math.abs(dx) * 0.6); }
    g.stroke();
    g.strokeStyle = dry ? '#c2bb67' : '#86c45a'; g.beginPath();
    for (const dx of [-0.8, 0.8]) { g.moveTo(X + dx * 0.5, Y + 0.3); g.quadraticCurveTo(X + dx, Y - hgt * 0.5, X + dx * 1.8 + sway * 1.1, Y - hgt * 0.85); }
    g.stroke();
  }));
  const flowers = col => SWAYS.map(sw => sprite(12, 9, 6, 7.5, (g, X, Y) => {
    for (let k = 0; k < 3; k++) {
      const fx = X + (k - 1) * 2.4, h = 3 + k % 3, tx = fx + sw * 0.8;
      g.strokeStyle = '#3e7d2b'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(fx, Y); g.lineTo(tx, Y - h); g.stroke();
      g.fillStyle = col; g.beginPath(); g.arc(tx, Y - h, 1.15, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#e9b828'; g.beginPath(); g.arc(tx, Y - h, 0.4, 0, Math.PI * 2); g.fill();
    }
  }));
  const bush = berries => [-0.4, 0, 0.4].map(sw => sprite(16, 12, 8, 10, (g, X, Y) => {
    g.fillStyle = 'rgba(0,0,0,0.2)'; g.beginPath(); g.ellipse(X + 1.5, Y + 0.5, 6, 2, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2f6b2a';
    for (const [dx, dy, r] of [[-3, -2.5, 3.2], [3, -2.5, 3], [0, -4.5, 3.6]]) { g.beginPath(); g.arc(X + dx + sw, Y + dy, r, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#4f9a3f'; g.beginPath(); g.arc(X - 1.5 + sw, Y - 5.5, 1.8, 0, Math.PI * 2); g.fill();
    if (berries) { g.fillStyle = '#d2382c'; for (const [dx, dy] of [[-2.5, -3], [2, -2], [0.5, -5]]) { g.beginPath(); g.arc(X + dx + sw, Y + dy, 0.7, 0, Math.PI * 2); g.fill(); } }
  }));
  return {
    tuft: [[tuft(false, 4), tuft(false, 5.5), tuft(false, 6.5)], [tuft(true, 4), tuft(true, 5.5), tuft(true, 6.5)]],
    flowers: FLOWER_COLORS.map(flowers), bush: [bush(false), bush(true)],
    foam: sprite(12, 4, 6, 2, (g, X, Y) => {                  // weicher Schaumstreifen
      const gr = g.createRadialGradient(X, Y, 0, X, Y, 6); gr.addColorStop(0, 'rgba(245,252,255,1)'); gr.addColorStop(1, 'rgba(245,252,255,0)');
      g.fillStyle = gr; g.save(); g.translate(X, Y); g.scale(1, 0.3); g.translate(-X, -Y); g.beginPath(); g.arc(X, Y, 6, 0, Math.PI * 2); g.fill(); g.restore();
    }),
    wave: [5, 7, 9].map(w => sprite(2 * w + 2, 6, w + 1, 3, (g, X, Y) => {
      g.lineWidth = 1.1; g.strokeStyle = 'rgba(210,235,255,0.9)';
      g.beginPath(); g.moveTo(X - w, Y); g.quadraticCurveTo(X - w / 2, Y - 1.8, X, Y); g.quadraticCurveTo(X + w / 2, Y + 1.8, X + w, Y); g.stroke();
      g.strokeStyle = 'rgba(10,40,90,0.55)';
      g.beginPath(); g.moveTo(X - w, Y + 1.3); g.quadraticCurveTo(X - w / 2, Y - 0.5, X, Y + 1.3); g.stroke();
    }))
  };
})();
const swayIdx = v => Math.max(0, Math.min(4, Math.round((v + 1) * 2)));   // -1..1 → 0..4

// ---------- Wasser ----------
// Wo Schaum und Wellen hinkommen, wird einmal pro Karte ausgerechnet (je Reihe eine Liste).
// Im Spiel werden dann nur noch die kleinen Vorlagen an diese Stellen gesetzt.
let waterFor = null, foamSpots = null, waveSpots = null;
function prepareWater() {
  if (waterFor === heights) return;
  waterFor = heights; foamSpots = []; waveSpots = [];
  for (let y = 0; y < MAP_H; y++) {
    const fr = [], wr = [];
    for (let x = 1; x < MAP_W - 1 && y > 0 && y < MAP_H - 1; x++) {
      const i = idx(x, y);
      if (!isWaterAt(i)) continue;
      const X = px(x, y), Y = py(x, y), o = (y & 1) ? 0 : -1;
      let shore = false;
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x + o, y - 1], [x + o + 1, y - 1], [x + o, y + 1], [x + o + 1, y + 1]]) {
        if (isWaterAt(idx(nx, ny))) continue;
        shore = true;
        fr.push({ x, X, Y, dx: px(nx, ny) - X, dy: py(nx, ny) - Y, ph: hash01(i, nx) * 9 + nx * 0.7 + ny * 0.3 });
      }
      if (!shore && hash01(i) < 0.45) wr.push(i);
    }
    foamSpots.push(fr); waveSpots.push(wr);
  }
}
function drawWater(x0, x1, y0, y1) {
  if (cam.zoom < 0.5) return;
  prepareWater();
  const t = animNow();
  if (cam.zoom >= 0.8 && !lowDetail) for (let y = y0; y <= y1; y++) for (const f of foamSpots[y]) {   // Schaum schwappt an der Uferkante
    if (f.x < x0 || f.x > x1) continue;
    const ph = t * 1.3 + f.ph, k = 0.4 + 0.06 * Math.sin(ph);
    ctx.globalAlpha = 0.3 + 0.2 * Math.sin(ph + 1.2);
    putSprite(SPRITES.foam, f.X + f.dx * k, f.Y + f.dy * k + 0.5);
  }
  // offenes Wasser: kleine Wellen, die langsam nach rechts ziehen und auf- und abtauchen
  for (let y = y0; y <= y1; y++) for (const i of waveSpots[y]) {
    const x = i % MAP_W;
    if (x < x0 || x > x1) continue;
    const h = hash01(i), a = 0.5 + 0.5 * Math.sin(t * 0.7 + h * 31);
    if (a < 0.15) continue;
    const off = ((h * TW + t * 5) % TW) - TW / 2;
    ctx.globalAlpha = 0.38 * a;
    putSprite(SPRITES.wave[Math.floor(hash01(i, 2) * 3)], px(x, y) + off, py(x, y) + (hash01(i, 1) - 0.5) * TH * 0.8);
  }
  ctx.globalAlpha = 1;
  drawWaterGlints(x0, x1, y0, y1);
}

// ---------- Wiese: Gras, Blumen, Büsche ----------
let meadowFor = null, meadowKind = null;      // je Punkt: 0 nichts, 1 Wiese, 2 Steppe (neu berechnet für jede Karte)
function meadowMap() {
  if (meadowFor === heights) return meadowKind;
  meadowFor = heights; meadowKind = new Uint8Array(MAP_W * MAP_H);
  for (let i = 0; i < meadowKind.length; i++) {
    if (isWaterAt(i)) continue;
    const around = trisAround(...P(i));
    if (around.length === 6 && around.every(t => t === MEADOW)) meadowKind[i] = 1;
    else if (around.length === 6 && around.every(t => t === MEADOW || t === STEPPE)) meadowKind[i] = 2;
  }
  return meadowKind;
}
function drawMeadow(x0, x1, y0, y1) {
  if (cam.zoom < 0.7) return;
  const kind = meadowMap(), t = animNow(), few = cam.zoom < 1 || lowDetail;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, y), k = kind[i];
    if (!k || tree[i] > 0 || rock[i] > 0 || occupied[i] || roadDeg[i] || crop[i] > 0 || flagOwner[i]) continue;
    const X = px(x, y), Y = py(x, y);
    for (let n = 0; n < (few ? 1 : 3); n++) {                       // bis zu drei Kleinigkeiten je Punkt
      const r = hash01(i, n + 3), ox = (hash01(i, n + 10) - 0.5) * TW * 0.8, oy = (hash01(i, n + 20) - 0.5) * TH * 0.7;
      const sway = Math.sin(t * 1.4 + (i % 97) * 0.61 + ox * 0.05) * 0.9 + Math.sin(t * 0.37 + (i % 13)) * 0.25;
      if (r < (k === 1 ? 0.5 : 0.35)) putSprite(SPRITES.tuft[k - 1][Math.floor(r * 6) % 3][swayIdx(sway)], X + ox, Y + oy);
      else if (r < (k === 1 ? 0.6 : 0.38)) putSprite(SPRITES.flowers[(i + n) % 5][swayIdx(sway)], X + ox, Y + oy);
      else if (r > 0.975 && !few) putSprite(SPRITES.bush[(i + n) % 3 === 0 ? 1 : 0][Math.max(0, Math.min(2, Math.round(sway + 1)))], X + ox, Y + oy);
    }
  }
}

// ---------- Wolkenschatten ----------
// Ein weicher, dunkler Fleck wird einmal vorgemalt und dann groß und blass über die Karte geschoben.
const cloudSprite = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  for (const [x, y, r] of [[80, 70, 50], [130, 55, 60], [185, 72, 45], [120, 85, 50]]) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(20,30,40,0.55)'); gr.addColorStop(1, 'rgba(20,30,40,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  return c;
})();
const CLOUD_SPEED = 9;                 // Weltpixel pro Sekunde, von links nach rechts
let clouds = null, cloudTime = 0;
function drawCloudShadows() {
  const tn = animNow(), dt = Math.min(0.1, tn - (cloudTime || tn)); cloudTime = tn;
  if (cam.zoom < 0.4) return;
  const vw = W / cam.zoom, vh = H / cam.zoom;
  const spawn = (atStart) => ({
    X: atStart ? cam.x + (Math.random() - 0.5) * vw * 1.4 : cam.x - vw / 2 - 500,
    Y: cam.y + (Math.random() - 0.5) * vh * 1.2, s: 2.2 + Math.random() * 1.8, a: 0.13 + Math.random() * 0.07
  });
  if (!clouds) clouds = [spawn(true), spawn(true), spawn(true)];
  for (const c of clouds) {
    c.X += CLOUD_SPEED * dt;
    // weit aus dem Bild (rechts davon, oder die Kamera ist weggesprungen)? Dann links neu
    if (c.X - 128 * c.s > cam.x + vw / 2 + 200 || Math.abs(c.Y - cam.y) > vh * 1.5 || c.X < cam.x - vw / 2 - 1200) Object.assign(c, spawn(false));
    ctx.globalAlpha = c.a;
    ctx.drawImage(cloudSprite, c.X - 128 * c.s, c.Y - 64 * c.s, 256 * c.s, 128 * c.s);
  }
  ctx.globalAlpha = 1;
}
