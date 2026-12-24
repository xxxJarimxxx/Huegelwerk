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

// ---------- Wege ----------
// Feldwege: Erde mit Körnung und kleinen Kieseln, hellere ausgetretene Mitte, weicher Übergang ins Gras,
// Grasbüschel am Rand. Hauptstraßen: helles Kopfsteinpflaster, das an den Enden locker ins Erdreich ausläuft.
// Jedes Wegstück schwingt sanft und jedes ein bisschen anders; an Flaggen und Kreuzungen (den Punkten,
// zwischen denen Träger laufen) bleibt es genau am Platz – so laufen alle weiter auf dem Weg.
let roadPatterns = null;
function makeRoadPatterns() {
  const R = 2;                                                    // doppelt so fein gemalt, beim Füllen halb so groß
  const make = (size, paint) => {
    const c = document.createElement('canvas'); c.width = c.height = size * R;
    const g = c.getContext('2d'); g.scale(R, R); paint(g, size);
    const p = ctx.createPattern(c, 'repeat');
    if (p.setTransform) p.setTransform(new DOMMatrix([1 / R, 0, 0, 1 / R, 0, 0]));
    return p;
  };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const dirt = make(48, (g, S) => {
    g.fillStyle = '#cfa96c'; g.fillRect(0, 0, S, S);
    for (let k = 0; k < 260; k++) {                                // Körnung
      g.fillStyle = rnd() < 0.5 ? 'rgba(120,80,35,0.22)' : 'rgba(255,240,200,0.25)';
      g.fillRect(rnd() * S, rnd() * S, 0.7 + rnd() * 0.8, 0.5 + rnd() * 0.6);
    }
    for (let k = 0; k < 14; k++) {                                 // kleine Kiesel mit Licht oben links
      const x = rnd() * S, y = rnd() * S, r = 0.45 + rnd() * 0.5;
      g.fillStyle = ['#9a8f80', '#b6a88f', '#8a7a62'][k % 3]; g.beginPath(); g.ellipse(x, y, r * 1.3, r, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,240,0.5)'; g.beginPath(); g.arc(x - r * 0.4, y - r * 0.35, r * 0.4, 0, Math.PI * 2); g.fill();
    }
  });
  const cobble = make(24, (g, S) => {
    g.fillStyle = '#9a8f7e'; g.fillRect(0, 0, S, S);              // helle Fugen
    const rows = 6, h = S / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * 2, w = 4;
      for (let x = -w + off; x < S + w; x += w) {
        const sx = x + 0.4, sy = r * h + 0.4, sw = w - 0.8, sh = h - 0.8, c = 205 + Math.floor(rnd() * 32);
        g.fillStyle = `rgb(${c},${c - 7},${c - 22})`;               // warme, helle Steine
        g.beginPath(); g.ellipse(sx + sw / 2, sy + sh / 2, sw / 2, sh / 2, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,255,250,0.45)';                     // Licht oben links auf jedem Stein
        g.beginPath(); g.ellipse(sx + sw * 0.38, sy + sh * 0.35, sw * 0.22, sh * 0.18, 0, 0, Math.PI * 2); g.fill();
      }
    }
  });
  roadPatterns = { dirt, cobble };
}
// Einzelne Pflastersteine für den Übergang ins Erdreich
const STONES = [[2.4, 1.6], [2, 1.5], [2.8, 1.8]].map(([w, h], k) => sprite(w * 2 + 2, h * 2 + 2, w + 1, h + 1, (g, X, Y) => {
  const c = 210 + k * 9;
  g.fillStyle = 'rgba(90,75,55,0.55)'; g.beginPath(); g.ellipse(X + 0.3, Y + 0.4, w, h, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = `rgb(${c},${c - 7},${c - 22})`; g.beginPath(); g.ellipse(X, Y, w * 0.85, h * 0.8, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,250,0.5)'; g.beginPath(); g.ellipse(X - w * 0.25, Y - h * 0.25, w * 0.3, h * 0.25, 0, 0, Math.PI * 2); g.fill();
}));

// Der geschwungene Verlauf eines Wegstücks (Schlüssel = kleinerer Punkt * N + größerer): Punkte in Weltpixeln
let edgeFor = null, edgeCache = new Map();
function edgePts(k) {
  if (edgeFor !== heights) { edgeFor = heights; edgeCache = new Map(); }
  let pts = edgeCache.get(k);
  if (pts) return pts;
  const a = Math.floor(k / N), b = k % N, [ax, ay] = P(a), [bx, by] = P(b);
  const X0 = px(ax, ay), Y0 = py(ax, ay), dx = px(bx, by) - X0, dy = py(bx, by) - Y0, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len, h = k % 1000003;
  const A = (hash01(h, 50) - 0.5) * 4.4, B = (hash01(h, 51) - 0.5) * 1.8;   // Bogen und kleiner Schlenker
  pts = [];
  for (let j = 0; j <= 8; j++) {
    const s = j / 8, o = A * Math.sin(Math.PI * s) + B * Math.sin(2 * Math.PI * s);
    pts.push([X0 + dx * s + nx * o, Y0 + dy * s + ny * o]);
  }
  edgeCache.set(k, pts);
  return pts;
}
// Punkt bei Anteil s (0..1) auf dem geschwungenen Wegstück, vom Punkt „from“ aus gezählt
function edgePointAt(k, from, s) {
  const pts = edgePts(k), f = Math.floor(k / N) === from ? s : 1 - s, u = f * 8, j = Math.min(7, Math.floor(u)), t = u - j;
  return [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t];
}
// Wegstücke als geschwungene Linien zeichnen (nur sichtbare)
function strokeRoads(keys, width, style, vis) {
  ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
  for (const k of keys) {
    if (!vis(Math.floor(k / N)) && !vis(k % N)) continue;
    const pts = edgePts(k);
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
  }
  ctx.stroke();
}
function drawRoads(roads, mains, vis) {
  if (!roadPatterns) makeRoadPatterns();
  for (const r of roads) strokeRoads(r, 10, 'rgba(60,40,15,0.16)', vis);   // weicher, dunklerer Rand im Gras
  for (const r of roads) strokeRoads(r, 7, '#7a5530', vis);                  // Wegkante
  for (const r of roads) strokeRoads(r, 5.4, roadPatterns.dirt, vis);        // Erde mit Kieseln
  for (const r of roads) strokeRoads(r, 1.8, 'rgba(240,222,170,0.45)', vis); // ausgetretene Mitte
  if (mains.length) {
    strokeRoads(mains, 9.5, '#7d705e', vis);                       // Randsteine
    strokeRoads(mains, 7.4, roadPatterns.cobble, vis);             // helles Kopfsteinpflaster
    drawCobbleFade(roads, mains, vis);                             // lockerer Übergang ins Erdreich
  }
  if (cam.zoom < 0.9 || lowDetail) return;
  // Grasbüschel wachsen an den Wegrändern (feste Plätze je Wegstück, damit nichts springt)
  const t = animNow(), mk = meadowMap();
  for (const r of roads) for (const k of r) {
    const a = Math.floor(k / N), b = k % N;
    if (!vis(a) && !vis(b)) continue;
    if (mk[a] === 0 && mk[b] === 0) continue;                       // nur wo Wiese ist
    const pts = edgePts(k);
    for (let n = 0; n < 2; n++) {
      const h = hash01(k % 1000003, n + 30);
      if (h > 0.7) continue;
      const j = 1 + Math.floor(hash01(k % 1000003, n + 40) * 6), side = n ? 1 : -1;
      const [X, Y] = pts[j], dx = pts[j + 1][0] - pts[j - 1][0], dy = pts[j + 1][1] - pts[j - 1][1], len = Math.hypot(dx, dy) || 1;
      const off = side > 0 ? 4.6 : 5.6;                             // knapp neben der Wegkante
      putSprite(SPRITES.tuft[0][0][swayIdx(Math.sin(t * 1.4 + h * 20) * 0.8)], X - dy / len * off * side, Y + dx / len * off * side + 0.8);
    }
  }
}
// Wo eine Hauptstraße in einen Feldweg übergeht, liegen die Pflastersteine erst dicht, dann immer lockerer
function drawCobbleFade(roads, mains, vis) {
  const mainSet = new Set(mains), isRoad = k => roads.some(r => r.has ? r.has(k) : r.includes(k));
  const ends = new Set();
  for (const k of mains) { ends.add(Math.floor(k / N)); ends.add(k % N); }
  for (const v of ends) {
    if (!vis(v)) continue;
    const [x, y] = P(v), o = (y & 1) ? 0 : -1;
    for (const [a, b] of [[x - 1, y], [x + 1, y], [x + o, y - 1], [x + o + 1, y - 1], [x + o, y + 1], [x + o + 1, y + 1]]) {
      if (!inMap(a, b)) continue;
      const w = idx(a, b), k = Math.min(v, w) * N + Math.max(v, w);
      if (mainSet.has(k) || !isRoad(k)) continue;
      // Feldweg an einer Hauptstraße: Steine auslaufen lassen (feste Plätze, damit nichts springt)
      const pts = edgePts(k), from = v;
      for (let j = 0; j < 16; j++) {
        const s = 0.03 + j * 0.035, keep = 1 - s / 0.58;            // nach etwa der Hälfte keine Steine mehr
        if (hash01(k % 1000003, j + 60) > keep) continue;
        const [X, Y] = edgePointAt(k, from, s);
        const side = (hash01(k % 1000003, j + 80) - 0.5) * 5 * (0.4 + keep * 0.6);
        const i0 = Math.min(7, Math.floor((Math.floor(k / N) === from ? s : 1 - s) * 8));
        const dx = pts[i0 + 1][0] - pts[i0][0], dy = pts[i0 + 1][1] - pts[i0][1], len = Math.hypot(dx, dy) || 1;
        putSprite(STONES[j % 3], X - dy / len * side, Y + dx / len * side);
      }
    }
  }
}
