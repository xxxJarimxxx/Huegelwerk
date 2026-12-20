// Grubenwerk – ansicht.js
// Kamera, Himmel mit Sonne, Hügeln und Wolken, die Hauptzeichnung draw() und die Anzeigen.

// ---------- Kamera ----------
// cam.x / cam.y = der Weltpunkt (in Pixeln), der in der Bildmitte liegt
const cam = { x: WELT_BREITE * BLOCK / 2, y: 4 * BLOCK, zoom: 1 };
let W = 0, H = 0, dpr = 1;
let tiefsterBlick = 0;         // Rekord: so tief haben wir schon geschaut (Meter)

function resize() {
  dpr = window.devicePixelRatio || 1;
  W = canvas.clientWidth; H = canvas.clientHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
}
function kameraStart() {
  cam.zoom = Math.min(1.2, Math.max(0.5, W / ((WELT_BREITE + 9) * BLOCK)));   // links etwas Felswand mit Tiefenmarken
  cam.x = (WELT_BREITE - 2) * BLOCK / 2;
  cam.y = -BLOCK * 2 + H * 0.15 / cam.zoom;   // Grasnarbe etwas oberhalb der Mitte
}
function kameraBegrenzen() {
  cam.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, cam.zoom));
  cam.x = Math.min(WELT_BREITE * BLOCK, Math.max(0, cam.x));
  cam.y = Math.min(100000 * BLOCK, Math.max(-HIMMEL_HOEHE * BLOCK / 2, cam.y));
}
const bildschirmZuWelt = (sx, sy) => ({ x: cam.x + (sx - W / 2) / cam.zoom, y: cam.y + (sy - H / 2) / cam.zoom });
function zoomeBei(sx, sy, faktor) {
  const vorher = bildschirmZuWelt(sx, sy);
  cam.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, cam.zoom * faktor));
  const nachher = bildschirmZuWelt(sx, sy);
  cam.x += vorher.x - nachher.x; cam.y += vorher.y - nachher.y;
  kameraBegrenzen();
}

// ---------- Himmel ----------
function zeichneHimmel(links, rechts, oben, zeit) {
  const himmelOben = -HIMMEL_HOEHE * BLOCK;
  const verlauf = ctx.createLinearGradient(0, himmelOben, 0, 0);
  verlauf.addColorStop(0, '#5aa7e0'); verlauf.addColorStop(0.75, '#a9d8f2'); verlauf.addColorStop(1, '#e4f3e8');
  ctx.fillStyle = '#5aa7e0';
  ctx.fillRect(links, Math.min(oben, himmelOben), rechts - links, Math.max(0, himmelOben - oben));
  ctx.fillStyle = verlauf;
  ctx.fillRect(links, himmelOben, rechts - links, -himmelOben);

  // Sonne
  const sx = WELT_BREITE * BLOCK * 0.8, sy = himmelOben * 0.68;
  ctx.fillStyle = 'rgba(255,236,150,0.35)';
  ctx.beginPath(); ctx.arc(sx, sy, 58, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe58a';
  ctx.beginPath(); ctx.arc(sx, sy, 38, 0, Math.PI * 2); ctx.fill();

  // Zwei Reihen Hügel in der Ferne
  zeichneHuegel(links, rechts, 0.004, 110, 46, '#9cc3a6', 1);
  zeichneHuegel(links, rechts, 0.007, 60, 30, '#7fae78', 2);

  // Wolken ziehen langsam nach rechts
  const spanne = (WELT_BREITE + 60) * BLOCK, start = -30 * BLOCK;
  for (let i = 0; i < 7; i++) {
    const wx = start + ((streu(i, 0, 300) * spanne + zeit * (8 + i * 2)) % spanne);
    const wy = himmelOben * (0.45 + streu(i, 1, 301) * 0.4);
    zeichneWolke(wx, wy, 0.7 + streu(i, 2, 302) * 0.6);
  }
}
function zeichneHuegel(links, rechts, welle, hoehe, grund, farbe, k) {
  ctx.fillStyle = farbe;
  ctx.beginPath(); ctx.moveTo(links, 0);
  for (let x = links; x <= rechts + 16; x += 16) {
    const h = grund + hoehe * (0.5 + 0.3 * Math.sin(x * welle + samen * k) + 0.2 * Math.sin(x * welle * 2.7 + k));
    ctx.lineTo(x, -h);
  }
  ctx.lineTo(rechts + 16, 0); ctx.closePath(); ctx.fill();
}
function zeichneWolke(x, y, g) {
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.ellipse(x, y, 46 * g, 18 * g, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 26 * g, y + 4 * g, 26 * g, 14 * g, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 18 * g, y - 12 * g, 28 * g, 20 * g, 0, 0, Math.PI * 2);
  ctx.fill();
}

// Grashalme über der Grasnarbe und das Schild „Glück auf!“
function zeichneOberflaeche(links, rechts) {
  ctx.fillStyle = '#5ea03e';
  for (let x = Math.floor(links / 6) * 6; x < rechts; x += 6) {
    const h = 2 + streu(x, 7, 400) * 6;
    ctx.fillRect(x, -h, 2, h);
  }
  const px = 21.5 * BLOCK;                               // das Schild steht bei Spalte 21
  ctx.fillStyle = '#5a3a22'; ctx.fillRect(px - 4, -58, 8, 58);
  ctx.fillStyle = '#8a5a32'; ctx.fillRect(px - 62, -86, 124, 36);
  ctx.strokeStyle = '#4a2e18'; ctx.lineWidth = 3; ctx.strokeRect(px - 62, -86, 124, 36);
  ctx.fillStyle = '#f6ecd9'; ctx.font = '800 18px "Alegreya Sans", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('Glück auf!', px, -67);
}

// ---------- Hauptzeichnung ----------
function draw(zeit) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#241c18'; ctx.fillRect(0, 0, W, H);
  ctx.setTransform(dpr * cam.zoom, 0, 0, dpr * cam.zoom,
    dpr * (W / 2 - cam.x * cam.zoom), dpr * (H / 2 - cam.y * cam.zoom));
  ctx.imageSmoothingEnabled = false;

  const lo = bildschirmZuWelt(0, 0), ru = bildschirmZuWelt(W, H);
  const links = lo.x - BLOCK, rechts = ru.x + BLOCK, oben = lo.y - BLOCK, unten = ru.y + BLOCK;
  const weltRechts = WELT_BREITE * BLOCK;

  if (oben < 0) { zeichneHimmel(links, rechts, oben, zeit); }

  // Die Abschnitte, die gerade zu sehen sind
  const hoeheAbschnitt = ABSCHNITT_HOEHE * BLOCK;
  const nr0 = Math.max(0, Math.floor(oben / hoeheAbschnitt)), nr1 = Math.floor(unten / hoeheAbschnitt);
  for (let nr = nr0; nr <= nr1; nr++) ctx.drawImage(abschnittBild(nr), 0, nr * hoeheAbschnitt);

  // Links und rechts: oben Gras und Erde, darunter Felswand
  const randUnten = (ERDE_DICKE + 1) * BLOCK, y0 = Math.max(oben, 0);
  if (unten > 0) {
    if (oben < randUnten) {
      ctx.fillStyle = randMuster;
      if (links < 0) ctx.fillRect(links, 0, -links, randUnten);
      if (rechts > weltRechts) ctx.fillRect(weltRechts, 0, rechts - weltRechts, randUnten);
    }
    const wy = Math.max(y0, randUnten);
    if (unten > wy) {
      ctx.fillStyle = wandMuster;
      if (links < 0) ctx.fillRect(links, wy, -links, unten - wy);
      if (rechts > weltRechts) ctx.fillRect(weltRechts, wy, rechts - weltRechts, unten - wy);
      // dunkle Kante, wo die Felswand anfängt
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(-4, wy, 4, unten - wy); ctx.fillRect(weltRechts, wy, 4, unten - wy);
    }
  }
  if (oben < 8) zeichneOberflaeche(links, rechts);
  zeichneTiefenmarken(oben, unten);
  if (zeiger) zeichneZeiger();
  zeigeTiefe();
}

// Alle 10 Meter eine Marke an der linken Felswand
function zeichneTiefenmarken(oben, unten) {
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  const m0 = Math.max(10, Math.ceil(oben / BLOCK / 10) * 10);
  for (let m = m0; m * BLOCK < unten; m += 10) {
    const y = m * BLOCK, gross = m % 50 === 0;
    ctx.fillStyle = gross ? '#e9b44c' : 'rgba(246,236,217,0.7)';
    ctx.fillRect(gross ? -44 : -24, y - 1, gross ? 40 : 20, 2);
    ctx.font = (gross ? '800 22px' : '600 16px') + ' "Alegreya Sans", sans-serif';
    ctx.fillText(m + ' m', gross ? -50 : -30, y);
  }
}

// Rahmen um den Block unter Maus oder Finger
let zeiger = null;
function zeichneZeiger() {
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / cam.zoom;
  ctx.strokeRect(zeiger.x * BLOCK + 1, zeiger.y * BLOCK + 1, BLOCK - 2, BLOCK - 2);
}

// ---------- Anzeigen ----------
const tiefeEl = document.getElementById('tiefe');
const infoEl = document.getElementById('info');
let letzteTiefe = -1;
function zeigeTiefe() {
  const m = Math.max(0, Math.floor(cam.y / BLOCK));
  if (m === letzteTiefe) return;
  letzteTiefe = m;
  tiefsterBlick = Math.max(tiefsterBlick, m);
  tiefeEl.innerHTML = `<b>${m} m</b> <small>tiefster Blick ${tiefsterBlick} m</small>`;
}
function zeigeInfo() {
  let text = `Welt Nr. ${samen} · ${abschnitte.size} Abschnitte erzeugt`;
  if (zeiger) {
    const art = holeBlock(zeiger.x, zeiger.y);
    if (art !== LUFT) text = `${BLOECKE[art].name} in ${Math.max(0, zeiger.y)} m Tiefe · ` + text;
  }
  infoEl.textContent = text;
}
function zeigeLegende() {
  document.getElementById('legende').innerHTML = LEGENDE.map(a => {
    const b = BLOECKE[a];
    return `<span><i style="background:${b.farbe}">${b.sprenkel ? `<em style="background:${b.sprenkel}"></em>` : ''}</i>${b.name}</span>`;
  }).join('');
}
