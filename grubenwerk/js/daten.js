// Grubenwerk – daten.js
// Einstellungen, Blockarten und der ganze Spielzustand.

// =====================================================================
//  Übersicht der Dateien (werden in dieser Reihenfolge geladen):
//   daten.js            Einstellungen, Blockarten, Spielzustand (diese Datei)
//   welt.js             Zufall mit Samen, Abschnitte, Blöcke lesen und setzen, Weltgenerator
//   welt-zeichnen.js    Blöcke, Erze, Felswand und Abschnittsbilder zeichnen
//   ansicht.js          Kamera, Himmel, Hauptzeichnung draw(), Anzeigen
//   steuerung.js        Maus, Finger, Mausrad, Tastatur, Knöpfe
//   start.js            Spielschleife und Start
// =====================================================================
// Die Welt ist ein Raster aus quadratischen Blöcken. Die Spalte heißt x
// (0 = ganz links), die Zeile y. y = 0 ist die Grasnarbe, jede Zeile
// darunter ist ein Meter Tiefe. Über der Grasnarbe (y < 0) ist Himmel.

// ---------- Einstellungen (zum Drehen!) ----------
const BLOCK = 32;              // so viele Pixel ist ein Block breit und hoch
const WELT_BREITE = 48;        // so viele Blöcke ist die Welt breit
const ABSCHNITT_HOEHE = 32;    // so viele Zeilen hat ein Abschnitt
const HIMMEL_HOEHE = 14;       // so viele Blöcke Himmel über der Grasnarbe
const ERDE_DICKE = 3;          // so viele Zeilen Erde unter dem Gras
const ERZ_ANTEIL = {           // wie oft ein Steinblock ein Erz ist (0.04 = 4 %)
  kohle: 0.04,
  kupfer: 0.02,
  zinn: 0.02
};
const ZINN_AB = 20;            // Zinn gibt es erst ab dieser Tiefe (Meter)
const MIN_ZOOM = 0.25, MAX_ZOOM = 3;

// ---------- Blockarten ----------
// farbe:    Grundfarbe des Blocks (null = unsichtbar)
// sprenkel: Farbe der Erzkörnchen (nur bei Erzen)
// haerte:   wie hart der Block ist (ab Abend 3)
// wert:     so viele Münzen bringt er beim Händler (ab Abend 5)
// fest:     kann man hindurchlaufen? (ab Abend 2)
const LUFT = 0, ERDE = 1, STEIN = 2, KOHLE = 3, KUPFER = 4, ZINN = 5, GRAS = 6, FELSWAND = 7;
const BLOECKE = [
  { name: 'Luft',     farbe: null,      sprenkel: null,      haerte: 0,  wert: 0,  fest: false },
  { name: 'Erde',     farbe: '#7a5233', sprenkel: null,      haerte: 1,  wert: 0,  fest: true  },
  { name: 'Stein',    farbe: '#7d7b78', sprenkel: null,      haerte: 1,  wert: 1,  fest: true  },
  { name: 'Kohle',    farbe: '#7d7b78', sprenkel: '#1f1c1a', haerte: 1,  wert: 3,  fest: true  },
  { name: 'Kupfer',   farbe: '#7d7b78', sprenkel: '#e07a3c', haerte: 1,  wert: 6,  fest: true  },
  { name: 'Zinn',     farbe: '#7d7b78', sprenkel: '#cfe0ea', haerte: 1,  wert: 9,  fest: true  },
  { name: 'Gras',     farbe: '#7a5233', sprenkel: null,      haerte: 1,  wert: 0,  fest: true  },
  { name: 'Felswand', farbe: '#3d3532', sprenkel: null,      haerte: 99, wert: 0,  fest: true  }
];
// Diese Blöcke stehen in der Legende oben in der Leiste
const LEGENDE = [ERDE, STEIN, KOHLE, KUPFER, ZINN];

// ---------- Spielzustand ----------
let samen = 1 + Math.floor(Math.random() * 99999);  // die Nummer der Welt
const abschnitte = new Map();   // Abschnittsnummer -> Uint8Array mit WELT_BREITE × ABSCHNITT_HOEHE Blöcken

const canvas = document.getElementById('spiel');
const ctx = canvas.getContext('2d');
