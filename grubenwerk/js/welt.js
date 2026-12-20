// Grubenwerk – welt.js
// Zufall mit Samen, Abschnitte, Blöcke lesen und setzen, Weltgenerator.

// ---------- Zufall mit Samen ----------
// Gleicher Samen = gleiche Zahlenfolge. So sieht dieselbe Welt jedes Mal gleich aus.
// (Das Verfahren heißt „mulberry32“.)
function zufallMitSamen(s) {
  return function () {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Eine feste Zufallszahl (0 bis 1) für einen Block: immer dieselbe für x, y und k.
// Gut für Dinge, die nur gut aussehen sollen, z. B. Körnchen im Stein.
function streu(x, y, k) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(k + samen, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ---------- Blöcke lesen und setzen ----------
function holeBlock(x, y) {
  if (x < 0 || x >= WELT_BREITE) return FELSWAND;   // links und rechts: unzerstörbare Felswand
  if (y < 0) return LUFT;                           // über der Grasnarbe: Himmel
  const nr = Math.floor(y / ABSCHNITT_HOEHE);
  if (!abschnitte.has(nr)) erzeugeAbschnitt(nr);   // fehlt der Abschnitt, entsteht er jetzt
  return abschnitte.get(nr)[(y % ABSCHNITT_HOEHE) * WELT_BREITE + x];
}

function setzeBlock(x, y, art) {
  if (x < 0 || x >= WELT_BREITE || y < 0) return;
  holeBlock(x, y);                                  // sorgt dafür, dass der Abschnitt da ist
  const nr = Math.floor(y / ABSCHNITT_HOEHE);
  abschnitte.get(nr)[(y % ABSCHNITT_HOEHE) * WELT_BREITE + x] = art;
  vergissAbschnittBild(nr);                         // Bild muss neu gezeichnet werden
}

// ---------- Weltgenerator ----------
// Bis zu welcher Tiefe reicht die Erde in dieser Spalte? Mal etwas tiefer, mal flacher.
function erdGrenze(x) {
  const r = streu(x, 0, 99);
  return ERDE_DICKE + (r < 0.3 ? 1 : 0) + (r < 0.08 ? 1 : 0);
}

function waehleBlock(x, y, zufall) {
  if (y === 0) return GRAS;
  if (y <= erdGrenze(x)) return ERDE;
  const r = zufall();
  if (r < ERZ_ANTEIL.kohle) return KOHLE;
  if (r < ERZ_ANTEIL.kohle + ERZ_ANTEIL.kupfer) return KUPFER;
  if (y >= ZINN_AB && r < ERZ_ANTEIL.kohle + ERZ_ANTEIL.kupfer + ERZ_ANTEIL.zinn) return ZINN;
  return STEIN;
}

// Ein Abschnitt entsteht immer gleich aus Samen und Abschnittsnummer.
function erzeugeAbschnitt(nr) {
  const zufall = zufallMitSamen(Math.imul(samen, 7919) + Math.imul(nr, 104729));
  const bloecke = new Uint8Array(WELT_BREITE * ABSCHNITT_HOEHE);
  for (let zeile = 0; zeile < ABSCHNITT_HOEHE; zeile++) {
    const y = nr * ABSCHNITT_HOEHE + zeile;
    for (let x = 0; x < WELT_BREITE; x++) bloecke[zeile * WELT_BREITE + x] = waehleBlock(x, y, zufall);
  }
  abschnitte.set(nr, bloecke);
}

// Neue Welt mit anderem Samen: alles Erzeugte vergessen
function neueWelt(neuerSamen) {
  samen = neuerSamen;
  abschnitte.clear();
  abschnittBilder.clear();
}
