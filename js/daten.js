// Hügelwerk – daten.js
// Einstellungen, Geländearten, Gebäude- und Warenarten sowie der ganze Spielzustand.

// =====================================================================
//  Übersicht der Dateien (werden in dieser Reihenfolge geladen):
//   daten.js             Einstellungen und Spielzustand (diese Datei)
//   karte.js             Raster, Höhen, Geländearten, Kartengenerator
//   gelaende-zeichnen.js Gelände einmal vorzeichnen
//   gebaeude.js          Bauregeln, bauen, abreißen
//   wege.js              Wegenetz
//   traeger.js           Wegabschnitte, Träger, Routen
//   natur.js             Bäume, Felsen, Wildtiere, Bodenschätze
//   wirtschaft.js        Waren, Rezepte, Verteilung, Lager, Baustellen, Gebäude
//   arbeiter.js          Arbeiter mit Werkzeug, Bauarbeiter, Sammler, Bauer, Jäger, Geologe
//   bevoelkerung.js      Bürger, Neuzugänge, Wege zur Arbeit und zurück, Berufsübersicht
//   ansicht.js           Meldungen, Kamera, Hauptzeichnung draw()
//   objekte-zeichnen.js  Bäume, Felsen, Tiere, Figuren, Gebäude zeichnen
//   steuerung.js         Maus, Finger, Menü
//   speichern.js         Spielstand automatisch speichern und laden
//   start.js             Spielschleife und Start
// =====================================================================
// Die Karte besteht aus PUNKTEN (MAP_W × MAP_H). Jede zweite Reihe ist um
// eine halbe Breite nach rechts versetzt, so entstehen Dreiecke. Jeder
// Punkt hat eine Höhe. Später stehen Gebäude, Flaggen und Wege auf Punkten.

// ---------- Einstellungen ----------
const MAP_W = 96, MAP_H = 96;   // Anzahl Punkte
const TW = 32;                  // Abstand zweier Punkte waagerecht (Pixel)
const TH = 16;                  // Abstand zweier Reihen senkrecht (Pixel) – flach = Schrägansicht
const HSTEP = 5;                // so viele Pixel hebt eine Höhenstufe einen Punkt an
const MAX_H = 9;
const WATER_LEVEL = 2;          // Punkte mit Höhe 0–2 liegen unter Wasser
const MIN_ZOOM = 0.25, MAX_ZOOM = 3;
const LIFT_MAX = 15;            // so viele Stufen heben sich Berge zusätzlich in den Himmel (nur Anzeige, siehe karte.js)
const MAX_DISP = MAX_H + LIFT_MAX;
const TOP = MAX_DISP * HSTEP + 8;  // Rand oben, damit hohe Berge nicht abgeschnitten werden
const WORLD_W = MAP_W * TW + TW, WORLD_H = TOP + MAP_H * TH + 8;

// ---------- Geländearten ----------
// Jedes DREIECK der Karte hat eine Geländeart – unabhängig von seiner Höhe.
// build: darf man hier Häuser bauen?  walk: können Figuren hier laufen?
// mine: liegen hier Bodenschätze für Bergwerke?  (wird ab Abend 2/7 benutzt)
const WATER = 0, MEADOW = 1, STEPPE = 2, SWAMP = 3, DESERT = 4, MOUNTAIN = 5, SNOW = 6, BEACH = 7;
const TERRAIN = [
  { name: 'Wasser',   col: '#3a7cbf', grain: 0.05, build: false, walk: false, mine: false },
  { name: 'Wiese',    col: '#5ea03e', grain: 0.13, build: true,  walk: true,  mine: false },
  { name: 'Steppe',   col: '#a6a65a', grain: 0.15, build: true,  walk: true,  mine: false },
  { name: 'Sumpf',    col: '#4d6a47', grain: 0.1,  build: false, walk: true,  mine: false },
  { name: 'Wüste',    col: '#e3b06a', grain: 0.08, build: false, walk: true,  mine: false },
  { name: 'Bergland', col: '#8a8178', grain: 0.13, build: false, walk: true,  mine: true  },
  { name: 'Schnee',   col: '#eeece8', grain: 0.05, build: false, walk: false, mine: false },
  { name: 'Strand',   col: '#d3bf82', grain: 0.10, build: true,  walk: true,  mine: false }
];
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
TERRAIN.forEach(t => t.rgb = rgb(t.col));
// Wasserfarbe nach Tiefe (Höhe 0 = tief, 2 = seicht)
const WATER_RGB = ['#1d4c86', '#2a63a3', '#3a7cbf'].map(rgb);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const info = document.getElementById('info');

// ---------- Kartendaten ----------
let heights = [];   // Höhe je Punkt (0–9)
let tris = new Uint8Array(MAP_W * MAP_H * 2);  // Geländeart je Dreieck (255 = kein Dreieck)
let map = [];       // häufigste Geländeart rund um einen Punkt (zur Anzeige)
let mapSeed = 0;   // Startzahl der Karte – daraus entsteht die Landschaft (wird beim Speichern gemerkt)

// ---------- Gebäude ----------
// Ein Gebäude steht auf einem Punkt. Unten rechts davor liegt sein Eingang
// (die Flagge) – dort docken ab Abend 3 die Wege an.
// Größe: 1 = klein, 2 = mittel, 3 = groß
const SIZE_NAMES = ['', 'klein', 'mittel', 'groß'];
const MAX_SLOPE = [0, 3, 2, 1];   // so viele Höhenstufen Unterschied verträgt die Größe
// cost = Baumaterial, das auf die Baustelle geliefert werden muss
const BUILDING_TYPES = {
  woodcutter: { name: 'Holzfällerhaus', size: 1, wall: '#9a6a3a', roof: '#5a3418', radius: 8, area: [255, 170, 60], cost: { board: 2, stone: 1 } },
  forester:   { name: 'Försterhaus',    size: 1, wall: '#5f8f4a', roof: '#2f5a26', radius: 6, area: [120, 240, 90], cost: { board: 2, stone: 1 } },
  sawmill:    { name: 'Sägewerk',       size: 2, wall: '#c49a6c', roof: '#6b4423', cost: { board: 3, stone: 2 } },
  quarry:     { name: 'Steinbruch',     size: 1, wall: '#9a958c', roof: '#4f4a44', radius: 8, area: [215, 215, 225], cost: { board: 3 } },
  // Bergwerke: nur auf Bergland, wo der Geologe den passenden Rohstoff gefunden hat; brauchen Nahrung
  mineCoal:    { name: 'Kohlebergwerk',   size: 1, wall: '#77716a', roof: '#2b2926', ore: 1, good: 'coal',    cost: { board: 3, stone: 1 } },
  mineIron:    { name: 'Eisenbergwerk',   size: 1, wall: '#77716a', roof: '#8a3b22', ore: 2, good: 'ironore', cost: { board: 3, stone: 1 } },
  mineGold:    { name: 'Goldbergwerk',    size: 1, wall: '#77716a', roof: '#c9a227', ore: 3, good: 'gold',    cost: { board: 3, stone: 1 } },
  mineGranite: { name: 'Granitbergwerk',  size: 1, wall: '#77716a', roof: '#b9b5ad', ore: 4, good: 'stone',   cost: { board: 3, stone: 1 } },
  // Nahrung, Teil 1: Getreide -> Mehl, Mehl + Wasser -> Brot
  farm:       { name: 'Bauernhof',      size: 2, wall: '#d9c48f', roof: '#9a3b2a', radius: 3, area: [250, 220, 90], cost: { board: 3, stone: 2 } },
  well:       { name: 'Brunnen',        size: 1, wall: '#a9a39a', roof: '#6b4423', cost: { board: 2 } },
  mill:       { name: 'Mühle',          size: 2, wall: '#e6dcc4', roof: '#7a5a3a', cost: { board: 3, stone: 3 } },
  bakery:     { name: 'Bäckerei',       size: 2, wall: '#e0b98a', roof: '#a0522d', cost: { board: 3, stone: 3 } },
  // Nahrung, Teil 2
  fisher:     { name: 'Fischerhütte',   size: 1, wall: '#7d9fb3', roof: '#3d5a6e', radius: 7,  area: [90, 170, 255], cost: { board: 2 } },
  hunter:     { name: 'Jägerhütte',     size: 1, wall: '#8a7a52', roof: '#4a4a22', radius: 14, area: [170, 200, 90], cost: { board: 2 } },
  pigfarm:    { name: 'Schweinezucht',  size: 2, wall: '#e3c3b0', roof: '#8a4a3a', cost: { board: 3, stone: 2 } },
  butcher:    { name: 'Schlachterei',   size: 1, wall: '#d6b4a6', roof: '#7a2a22', cost: { board: 2, stone: 1 } },
  brewery:    { name: 'Brauerei',       size: 2, wall: '#c9a46a', roof: '#5a3a1e', cost: { board: 3, stone: 2 } },
  // Metall und Werkzeug (Abend 9): Erz + Kohle -> Eisen, Gold + Kohle -> Münzen, Eisen + Kohle -> Werkzeug bzw. Waffen
  smelter:     { name: 'Eisenschmelze',  size: 2, wall: '#8c7f74', roof: '#4a3530', smoke: true, cost: { board: 3, stone: 3 } },
  mint:        { name: 'Münzprägerei',   size: 2, wall: '#cfc29a', roof: '#8a6a1a', smoke: true, cost: { board: 3, stone: 3 } },
  toolsmith:   { name: 'Schmiede',       size: 2, wall: '#a58a6a', roof: '#3d3d46', smoke: true, cost: { board: 3, stone: 2 } },
  weaponsmith: { name: 'Schlosserei',    size: 2, wall: '#9a8f8f', roof: '#5a2222', smoke: true, cost: { board: 3, stone: 3 } },
  donkeyfarm: { name: 'Eselzucht',     size: 2, wall: '#cbbd9e', roof: '#5e5446', cost: { board: 3, stone: 2 } },   // Abend 12
  // Militär (Abend 13): radius = so viele Schritte Land ringsum, soldiers = Plätze für Soldaten
  barracks:   { name: 'Baracke',        size: 1, wall: '#b9ad97', roof: '#6b5a44', military: true, area: [70, 130, 255], radius: 6,  soldiers: 2,  towers: [],               cost: { board: 2, stone: 1 } },
  watchtower: { name: 'Wachturm',       size: 1, wall: '#a9a49a', roof: '#3d5a8a', military: true, area: [70, 130, 255], radius: 7,  soldiers: 3,  towers: [0],              cost: { board: 2, stone: 2 } },
  guardhouse: { name: 'Wachstube',      size: 2, wall: '#aaa499', roof: '#3d5a8a', military: true, area: [70, 130, 255], radius: 8,  soldiers: 5,  towers: [0.3],            cost: { board: 3, stone: 3 } },
  fortress:   { name: 'Festung',        size: 2, wall: '#9e988c', roof: '#2f4a78', military: true, area: [70, 130, 255], radius: 10, soldiers: 8,  towers: [-0.36, 0.36],    cost: { board: 4, stone: 5 } },
  castle:     { name: 'Burg',           size: 3, wall: '#a39d90', roof: '#2a4370', military: true, area: [70, 130, 255], radius: 12, soldiers: 12, towers: [-0.38, 0, 0.38], cost: { board: 6, stone: 8 } },
  armory:     { name: 'Rüstkammer',     size: 2, wall: '#9a8f84', roof: '#4a3a5a', cost: { board: 3, stone: 3 } },   // Abend 14: Bürger + Waffe = Rekrut
  storehouse: { name: 'Lagerhaus',      size: 2, wall: '#d9973f', roof: '#8a4a1a', cost: { board: 4, stone: 3 } },
  hq:         { name: 'Hauptlager',     size: 2, wall: '#d8b98a', roof: '#7a2e22', fixed: true, radius: 9, area: [70, 130, 255] }   // steht zu Spielbeginn, nicht im Baumenü
};
const START_STOCK = { board: 30, stone: 20, bread: 6, fish: 6, meat: 4, donkey: 2, weapon: 2, beer: 2,
  axe: 3, saw: 2, shovel: 2, pick: 4, hammer: 2, scythe: 2, rod: 2, bow: 1, cleaver: 1, rollpin: 1, tongs: 2 };   // + Startwerkzeug   // Vorrat im Hauptlager zu Spielbeginn (Nahrung, bis es ab Abend 8 eigene gibt)
const BUILD_TIME_PER_UNIT = 3;                  // Sekunden Bauzeit je geliefertem Material
let buildings = [];                         // { id, type, x, y, stock, input, site } – site: Baustelle oder null
// Ein gemeinsames Warenlager: Alle Lagerhäuser und das Hauptlager teilen sich diesen einen Bestand
// (b.stock eines Lagers zeigt auf genau dieses Objekt). Abgeholt wird beim nächstgelegenen Lager.
let storeStock = {};
// Eigenes Land (Abend 13): 1 = gehört mir. Hauptlager und fertige Militärgebäude beanspruchen
// das Land im Umkreis ihres Radius; nur dort darf gebaut und ein Weg angelegt werden.
let land = new Uint8Array(MAP_W * MAP_H);
let borderEdges = [];
// Soldaten (Abend 14): Anzahl je Rang, die im Lager auf einen Platz warten (Rang 0 = Rekrut … 4 = General)
const START_SOLDIERS = [4, 0, 0, 0, 0];
let storeSoldiers = [0, 0, 0, 0, 0];                         // Wegstücke der Grenzlinie (Paare von Punkten), zum Zeichnen
let occupied = new Int32Array(MAP_W * MAP_H); // 0 = frei, sonst id des Gebäudes
let nextId = 1;
let tool = null;                            // gewählter Gebäudetyp, 'demolish' oder null
const isBuildTool = () => !!(tool && BUILDING_TYPES[tool]);
let selected = 0;                          // id des angetippten Gebäudes (zeigt seinen Arbeitsbereich)
let demolishTarget = 0;                     // id des Gebäudes, das gerade rot markiert ist
let spots = new Uint8Array(MAP_W * MAP_H);  // größte mögliche Gebäudegröße je Punkt

// ---------- Wege ----------
// Ein Weg besteht aus Teilstücken von genau einem Feld Länge: jeweils von einem
// Punkt zu einem Nachbarpunkt. Jeder Punkt, an dem ein Weg liegt, ist ein
// Wegpunkt (Knoten). Treffen sich dort 3 oder mehr Teilstücke, ist es eine Kreuzung.
// Flaggen teilen die Wege in Abschnitte; auf jedem Abschnitt arbeitet ein Träger.
const MAX_ROAD_SLOPE = 2;                    // mehr Höhenunterschied pro Feld ist zu steil
let roadEdges = new Set();                   // Teilstücke als Zahl (kleinerer Punkt * N + größerer)
let roadDeg = new Uint8Array(MAP_W * MAP_H); // Anzahl Teilstücke je Punkt
let flagOwner = new Int32Array(MAP_W * MAP_H); // Gebäude-id, wenn hier der Eingang eines Gebäudes liegt
let draft = null;                            // Weg, der gerade gezeichnet wird: Liste von Punkt-Indizes
let preview = null;                          // Vorschau (Maus) vom Ende des Entwurfs bis zum Zeiger
let roadTarget = null;                       // Teilstücke, die beim Abreißen rot markiert sind

// ---------- Träger und Waren ----------
// Auf jedem Wegabschnitt (Flagge bis Flagge) arbeitet genau ein Träger. Er wartet in der Mitte, holt
// eine Ware an einem Ende ab und bringt sie zum anderen Ende. Dort legt er sie
// ab, und der Träger des nächsten Abschnitts übernimmt.
let carriers = new Map();   // Wegabschnitt -> Träger { key, sec, u, target, state, good, phase }
let sections = new Map();   // Wegabschnitte von Flagge zu Flagge: key -> { key, path: [Punkte], len }
let userFlag = new Uint8Array(MAP_W * MAP_H); // vom Spieler gesetzte Flaggen auf Wegen
let goods = [];             // Waren { id, node, dest, to, color }   node = liegt an diesem Punkt, to = wird dorthin getragen
let nextGoodId = 1;
let netVersion = 0;         // ändert sich, wenn das Wegenetz sich ändert (für die Routenberechnung)

// ---------- Bäume und Arbeiter ----------
// tree[i] = 0: kein Baum, 0..1: wachsender Setzling, 1: ausgewachsen (fällbar)
let tree = new Float32Array(MAP_W * MAP_H);
let growing = new Set();     // Punkte mit Setzlingen, die noch wachsen
let reserved = new Set();    // Punkte, zu denen gerade ein Arbeiter unterwegs ist
let workers = [];            // Arbeiter, die draußen herumlaufen
// rock[i] = so viele Steine stecken noch im Felsen an diesem Punkt (0 = kein Felsen)
let rock = new Uint8Array(MAP_W * MAP_H);
// Bodenschätze im Bergland: ore[i] = 0 nichts, 1 Kohle, 2 Eisenerz, 3 Gold, 4 Granit; oreAmt[i] = wie viel noch drin ist
const ORES = [
  { name: 'nichts',   col: '#ffffff' },
  { name: 'Kohle',    col: '#1e1e1e', min: 50,  max: 100 },    // min/max: Ladungen je Vorkommen
  { name: 'Eisenerz', col: '#b5502c', min: 50,  max: 100 },
  { name: 'Gold',     col: '#f2c230', min: 50,  max: 100 },
  { name: 'Granit',   col: '#7d8794', min: 500, max: 1000 }
];
let ore = new Uint8Array(MAP_W * MAP_H), oreAmt = new Uint16Array(MAP_W * MAP_H);
let known = new Uint8Array(MAP_W * MAP_H);   // 1 = vom Geologen erkundet (Schild steht dort)
const FOODS = ['bread', 'fish', 'meat'];
const GEO_RADIUS = 8;                        // so viele Schritte weit sucht der Geologe um seine Flagge
let geoPreview = -1;                         // Flagge, deren Suchbereich gerade angezeigt wird
const TREE_GROW_TIME = 60;   // Sekunden, bis ein Setzling ausgewachsen ist
// Getreidefelder: crop[i] = 0 kein Feld, 0..1 wächst, 1 reif (erntebereit)
let crop = new Float32Array(MAP_W * MAP_H);
let cropGrowing = new Set();
const CROP_GROW_TIME = 45;   // Sekunden, bis ein Feld reif ist
// Wildtiere für den Jäger: { i: Punkt, from: vorheriger Punkt, t: 0..1 Laufanteil, timer, hunted }
let animals = [];
let animalRespawn = [];      // erlegte Tiere: { t: Sekunden bis Nachschub, near: wo es erlegt wurde }
const ANIMAL_COUNT = 90;
// Warenarten
const GOODS = {
  log:   { name: 'Baumstämme', color: '#8b5a2b' },
  board: { name: 'Bretter',    color: '#e6c88e' },
  stone: { name: 'Steine',     color: '#a3a3a3' },
  coal:    { name: 'Kohle',      color: '#2b2b2b' },
  ironore: { name: 'Eisenerz',   color: '#9a4b2e' },
  gold:    { name: 'Gold',       color: '#e8c234' },
  grain:   { name: 'Getreide',   color: '#e3c65a' },
  flour:   { name: 'Mehl',       color: '#f4f0e6' },
  water:   { name: 'Wasser',     color: '#4a90d9' },
  bread:   { name: 'Brot',       color: '#c98a3c' },
  pig:     { name: 'Schweine',   color: '#eaa8a2' },
  beer:    { name: 'Bier',       color: '#d9952b' },
  fish:    { name: 'Fisch',      color: '#86b8cc' },
  meat:    { name: 'Fleisch',    color: '#b5473a' },
  iron:    { name: 'Eisen',      color: '#6f7d8c' },
  coin:    { name: 'Münzen',     color: '#f0d050' },
  weapon:  { name: 'Waffen',     color: '#c0c8d0' },
  donkey:  { name: 'Esel',       color: '#8f8578' },   // Abend 12: hilft auf Hauptstraßen beim Tragen
  // Werkzeuge (tool: true) – jede Berufsgruppe braucht ihr eigenes (ab Abend 9, Teil 2)
  axe:     { name: 'Axt',        color: '#b07040', tool: true },
  saw:     { name: 'Säge',       color: '#d0d4d8', tool: true },
  shovel:  { name: 'Schaufel',   color: '#8a6a4a', tool: true },
  pick:    { name: 'Spitzhacke', color: '#7a8088', tool: true },
  hammer:  { name: 'Hammer',     color: '#5a4a3a', tool: true },
  scythe:  { name: 'Sense',      color: '#c8c0a0', tool: true },
  rod:     { name: 'Angel',      color: '#7aa0b0', tool: true },
  bow:     { name: 'Bogen',      color: '#8a5a2a', tool: true },
  cleaver: { name: 'Beil',       color: '#a04030', tool: true },
  rollpin: { name: 'Nudelholz',  color: '#e0c090', tool: true },
  tongs:   { name: 'Zange',      color: '#505860', tool: true }
};
const TOOLS = Object.keys(GOODS).filter(k => GOODS[k].tool);
// Welches Werkzeug braucht der Arbeiter eines Gebäudes? (null = keins, er fängt einfach an)
// Ein neuer Arbeiter kommt nur, wenn sein Werkzeug im Lager liegt – es wird dabei verbraucht.
const WORKER_TOOL = {
  woodcutter: 'axe', forester: 'shovel', sawmill: 'saw', quarry: 'pick',
  mineCoal: 'pick', mineIron: 'pick', mineGold: 'pick', mineGranite: 'pick',
  farm: 'scythe', well: null, mill: null, bakery: 'rollpin',
  fisher: 'rod', hunter: 'bow', pigfarm: null, butcher: 'cleaver', brewery: null, donkeyfarm: null, armory: null,
  smelter: 'tongs', mint: 'tongs', toolsmith: 'hammer', weaponsmith: 'hammer'
};
// ---------- Bevölkerung (Abend 10) ----------
// Bürger wohnen im Lager. Jeder Träger, Arbeiter, Bauarbeiter und Geologe ist einer von ihnen.
// Ein Arbeiter = ein freier Bürger + das passende Werkzeug; er läuft über die Wege zu seinem Haus.
const START_CITIZENS = 30;                   // freie Bürger zu Spielbeginn
const CITIZEN_TIME = 20;                     // alle 20 Sekunden zieht je Lager ein neuer Bürger ein …
const POP_BASE = 50, POP_PER_STORE = 25;     // … bis höchstens 50 Einwohner, +25 je Lagerhaus
let citizens = 0;                            // freie Bürger im (gemeinsamen) Lager
let citizenTimer = 0;
let nextWalkerId = 1;
// So heißt der Beruf in jedem Gebäude (für die Berufsübersicht)
const JOB_NAMES = {
  woodcutter: 'Holzfäller', forester: 'Förster', sawmill: 'Säger', quarry: 'Steinmetze',
  mineCoal: 'Bergleute', mineIron: 'Bergleute', mineGold: 'Bergleute', mineGranite: 'Bergleute',
  farm: 'Bauern', well: 'Brunnenwärter', mill: 'Müller', bakery: 'Bäcker', fisher: 'Fischer', hunter: 'Jäger',
  pigfarm: 'Schweinezüchter', butcher: 'Schlachter', brewery: 'Brauer', donkeyfarm: 'Eselzüchter', armory: 'Waffenmeister',
  smelter: 'Schmelzer', mint: 'Münzpräger', toolsmith: 'Schmiede', weaponsmith: 'Schlosser'
};
const idx = (x, y) => y * MAP_W + x;
const inMap = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;
