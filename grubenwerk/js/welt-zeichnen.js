// Grubenwerk – welt-zeichnen.js
// Blöcke, Erze, Gras und Felswand zeichnen. Jeder Abschnitt wird einmal als Bild vorgezeichnet.

// ---------- Farbhilfen ----------
const hexZuRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const rgbText = (r, g, b) => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
BLOECKE.forEach(b => { if (b.farbe) b.rgb = hexZuRgb(b.farbe); });

// ---------- Einen Block zeichnen ----------
// c = worauf gezeichnet wird, bx/by = linke obere Ecke in Pixeln, x/y = Lage in der Welt
function zeichneBlock(c, art, bx, by, x, y) {
  const b = BLOECKE[art];
  if (!b.farbe) return;                                     // Luft: nichts zeichnen
  // Stein wird mit der Tiefe langsam dunkler
  const tiefe = art === ERDE || art === GRAS || art === FELSWAND ? 0 : Math.max(0, y);
  const f = (1 - Math.min(0.3, tiefe / 700)) * (0.95 + streu(x, y, 1) * 0.1);
  const [r, g, bl] = b.rgb;
  c.fillStyle = rgbText(r * f, g * f, bl * f);
  c.fillRect(bx, by, BLOCK, BLOCK);

  // Körnchen, damit der Block nicht wie eine glatte Fläche aussieht
  for (let k = 0; k < 7; k++) {
    const sx = bx + 2 + Math.floor(streu(x, y, 10 + k) * (BLOCK - 7));
    const sy = by + 2 + Math.floor(streu(x, y, 20 + k) * (BLOCK - 6));
    c.fillStyle = streu(x, y, 30 + k) < 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.16)';
    c.fillRect(sx, sy, 3 + Math.floor(streu(x, y, 40 + k) * 3), 2);
  }

  // Kanten: oben und links etwas heller, unten und rechts dunkler
  c.fillStyle = 'rgba(255,255,255,0.05)';
  c.fillRect(bx, by, BLOCK, 2); c.fillRect(bx, by, 2, BLOCK);
  c.fillStyle = 'rgba(0,0,0,0.13)';
  c.fillRect(bx, by + BLOCK - 2, BLOCK, 2); c.fillRect(bx + BLOCK - 2, by, 2, BLOCK);

  if (b.sprenkel) zeichneErz(c, b, bx, by, x, y);
  if (art === GRAS) zeichneGrasnarbe(c, bx, by, x);
}

// Erzkörnchen: kleine Klumpen mit Glanzpunkt und Schatten
function zeichneErz(c, b, bx, by, x, y) {
  const n = 4 + Math.floor(streu(x, y, 50) * 3);
  for (let k = 0; k < n; k++) {
    const g = 5 + Math.floor(streu(x, y, 60 + k) * 4);      // Größe des Klumpens
    const sx = bx + 3 + Math.floor(streu(x, y, 70 + k) * (BLOCK - g - 6));
    const sy = by + 3 + Math.floor(streu(x, y, 80 + k) * (BLOCK - g - 6));
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.fillRect(sx + 1, sy + 1, g, g);                        // Schatten
    c.fillStyle = b.sprenkel;
    c.fillRect(sx, sy, g, g);
    c.fillStyle = 'rgba(255,255,255,0.45)';
    c.fillRect(sx + 1, sy + 1, 2, 2);                        // Glanzpunkt
  }
}

// Grünes Gras oben auf dem Erdblock, mit gezackter Unterkante
function zeichneGrasnarbe(c, bx, by, x) {
  c.fillStyle = '#4f8f34';
  c.fillRect(bx, by, BLOCK, 7);
  for (let i = 0; i < BLOCK; i += 4) {
    const t = 2 + Math.floor(streu(x, i, 5) * 5);
    c.fillRect(bx + i, by + 7, 4, t);
  }
  c.fillStyle = '#6cb446';
  c.fillRect(bx, by, BLOCK, 3);
}

// ---------- Abschnittsbilder ----------
// Jeder Abschnitt wird einmal auf ein eigenes kleines Canvas gemalt. Beim Zeichnen
// des Spiels kopieren wir nur noch diese Bilder – das geht sehr schnell.
const abschnittBilder = new Map();
function abschnittBild(nr) {
  let bild = abschnittBilder.get(nr);
  if (bild) return bild;
  bild = document.createElement('canvas');
  bild.width = WELT_BREITE * BLOCK; bild.height = ABSCHNITT_HOEHE * BLOCK;
  const c = bild.getContext('2d');
  for (let zeile = 0; zeile < ABSCHNITT_HOEHE; zeile++) {
    const y = nr * ABSCHNITT_HOEHE + zeile;
    for (let x = 0; x < WELT_BREITE; x++) zeichneBlock(c, holeBlock(x, y), x * BLOCK, zeile * BLOCK, x, y);
  }
  abschnittBilder.set(nr, bild);
  return bild;
}
function vergissAbschnittBild(nr) { abschnittBilder.delete(nr); }

// ---------- Felswand links und rechts ----------
// Die Felswand ist überall gleich, darum ein Muster aus 4 × 4 Blöcken, das sich wiederholt.
// Das Randmuster zeigt Gras und Erde neben der Welt, damit die Landschaft weitergeht.
let wandMuster = null, randMuster = null;
function macheMuster() {
  const kachel = (zeilen, artFuer) => {
    const k = document.createElement('canvas');
    k.width = 4 * BLOCK; k.height = zeilen * BLOCK;
    const c = k.getContext('2d');
    for (let y = 0; y < zeilen; y++) for (let x = 0; x < 4; x++) zeichneBlock(c, artFuer(y), x * BLOCK, y * BLOCK, x - 10, y);
    return k;
  };
  wandMuster = ctx.createPattern(kachel(4, () => FELSWAND), 'repeat');
  randMuster = ctx.createPattern(kachel(ERDE_DICKE + 1, y => (y === 0 ? GRAS : ERDE)), 'repeat-x');
}
