// Hügelwerk – karte.js
// Dreiecksraster, Höhen, Geländearten und der Zufalls-Kartengenerator.

// Die sechs Nachbarn eines Punktes im Dreiecksraster
function neighbors(x, y) {
  const o = (y & 1) ? 0 : -1;  // gerade Reihen liegen eine halbe Breite weiter links
  return [
    [x - 1, y], [x + 1, y],                 // links, rechts
    [x + o, y - 1], [x + o + 1, y - 1],     // oben links, oben rechts
    [x + o, y + 1], [x + o + 1, y + 1]      // unten links, unten rechts
  ];
}
// Höhe, wie sie gezeichnet wird: Wasser ist immer eine flache Fläche.
// Berge wachsen dazu kräftig in den Himmel (lift): je tiefer ein Punkt im Bergland liegt, desto höher,
// mit schroffen Spitzen. Das ist nur fürs Auge – Bauen, Wege und Steigungen rechnen mit heights.
let lift = new Float32Array(MAP_W * MAP_H);
const dispH = (x, y) => {
  x = Math.max(0, Math.min(MAP_W - 1, x)); y = Math.max(0, Math.min(MAP_H - 1, y));
  const i = idx(x, y);
  return Math.max(WATER_LEVEL, heights[i]) + lift[i];
};
function computeLift() {
  lift = new Float32Array(MAP_W * MAP_H);
  const rocky = i => { const a = trisAround(...P(i)); return a.length > 0 && a.every(t => t === MOUNTAIN || t === SNOW); };
  const dist = new Uint8Array(MAP_W * MAP_H).fill(255), front = [];
  for (let i = 0; i < dist.length; i++) if (!rocky(i)) { dist[i] = 0; front.push(i); }
  for (let q = 0; q < front.length; q++) {                       // Abstand zum Rand des Berglands
    const i = front[q], [x, y] = P(i);
    for (const [a, b] of neighbors(x, y)) {
      if (!inMap(a, b)) continue;
      const n = idx(a, b);
      if (dist[n] > dist[i] + 1) { dist[n] = dist[i] + 1; front.push(n); }
    }
  }
  const crag = (i, s) => (Math.imul(i + s * 7919, 2654435761) >>> 0) % 1000 / 1000;   // fester Zufall je Punkt
  // Grate: ein weiches Rauschen, dessen Mittellinie zu scharfen Kämmen wird; dort sitzen die Gipfel
  const n1 = makeNoise(mapSeed + 101, 13), n2 = makeNoise(mapSeed + 113, 29);
  const raw = new Float32Array(MAP_W * MAP_H);
  for (let i = 0; i < raw.length; i++) {
    const d = Math.min(dist[i], 5) / 5;
    if (!d) continue;
    const [x, y] = P(i), u = x / MAP_W, v = y / MAP_H;
    const r1 = 1 - Math.abs(n1(u, v) * 2 - 1), r2 = 1 - Math.abs(n2(u, v) * 2 - 1);
    const ridge = Math.pow(r1, 2.2) * 0.75 + Math.pow(r2, 3) * 0.35;   // 0 = Tal zwischen den Gipfeln, ~1 = Kamm
    const base = d * d * (3 - 2 * d);                                // am Rand sanft anlaufen
    raw[i] = LIFT_MAX * base * (0.22 + 0.85 * ridge) * (0.9 + 0.2 * crag(i, 3));
  }
  for (let i = 0; i < raw.length; i++) {                           // ein wenig glätten, damit Grate entstehen statt Nadeln
    if (!raw[i]) continue;
    const [x, y] = P(i); let sum = raw[i] * 2, n = 2;
    for (const [a, b] of neighbors(x, y)) if (inMap(a, b)) { sum += raw[idx(a, b)]; n++; }
    lift[i] = Math.min(LIFT_MAX, raw[i] * 0.7 + (sum / n) * 0.3);
  }
}
// Bildschirmposition eines Punktes in der Welt (vor Kamera)
const px = (x, y) => TW / 2 + x * TW + ((y & 1) ? TW / 2 : 0);
const py = (x, y) => TOP + y * TH - dispH(x, y) * HSTEP;

// ---------- Kartengenerator ----------
function makeNoise(seed, G) {
  let s = seed;
  const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  const grid = [];
  for (let i = 0; i < (G + 1) * (G + 1); i++) grid.push(rnd());
  const at = (x, y) => grid[y * (G + 1) + x];
  const smooth = t => t * t * (3 - 2 * t);
  return (u, v) => {
    const gx = u * G, gy = v * G, x0 = Math.floor(gx), y0 = Math.floor(gy);
    const tx = smooth(gx - x0), ty = smooth(gy - y0);
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
    const bot = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
    return top + (bot - top) * ty;
  };
}
// ---------- Dreiecke ----------
// Zu jedem Punkt (x,y) gehören zwei Dreiecke nach unten:
//   k = 0: Spitze unten  (Punkt, rechter Nachbar, unten rechts)
//   k = 1: Spitze oben   (Punkt, unten rechts, unten links)
const tIdx = (x, y, k) => (y * MAP_W + x) * 2 + k;
function triVerts(x, y, k) {
  if (y >= MAP_H - 1) return null;
  const o = (y & 1) ? 0 : -1;
  const br = [x + o + 1, y + 1], bl = [x + o, y + 1];
  const v = k === 0 ? [[x, y], [x + 1, y], br] : [[x, y], br, bl];
  return v.every(([a, b]) => inMap(a, b)) ? v : null;
}
// Die (bis zu) sechs Dreiecke, die an einem Punkt zusammenstoßen
function trisAround(x, y) {
  const out = [[x, y, 0], [x, y, 1], [x - 1, y, 0]];
  if (y > 0) {
    const o = ((y - 1) & 1) ? 0 : -1;
    out.push([x - o - 1, y - 1, 0], [x - o - 1, y - 1, 1], [x - o, y - 1, 1]);
  }
  return out.filter(([a, b, k]) => inMap(a, b) && tris[tIdx(a, b, k)] !== 255).map(([a, b, k]) => tris[tIdx(a, b, k)]);
}

// ---------- Kartengenerator ----------
// Drei unabhängige Zufallslandschaften: Höhe, Feuchtigkeit und Felsigkeit.
// Aus Feuchtigkeit und Felsigkeit (plus etwas Höhe) ergibt sich die Geländeart.
function field(fn) {
  const out = []; let lo = Infinity, hi = -Infinity;
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const v = fn(x / MAP_W, y / MAP_H); out.push(v); lo = Math.min(lo, v); hi = Math.max(hi, v);
  }
  return out.map(v => (v - lo) / (hi - lo));   // auf 0…1 strecken
}
// seedIn: Startzahl der Karte (gleiche Zahl = gleiche Landschaft). Ohne Angabe: eine neue zufällige.
function generateMap(seedIn) {
  const seed = seedIn !== undefined ? seedIn : Math.floor(Math.random() * 1e9);
  mapSeed = seed;
  const n1 = makeNoise(seed, 5), n2 = makeNoise(seed + 7, 11), n3 = makeNoise(seed + 13, 23);
  const m1 = makeNoise(seed + 21, 4), m2 = makeNoise(seed + 27, 13);
  const r1 = makeNoise(seed + 33, 7), r2 = makeNoise(seed + 41, 19);
  const moist = field((u, v) => m1(u, v) * 0.75 + m2(u, v) * 0.25);
  const rock = field((u, v) => r1(u, v) * 0.7 + r2(u, v) * 0.3);
  // Sandigkeit: bestimmt, wie breit der Strand an einer Stelle ist
  const s1 = makeNoise(seed + 51, 9), s2 = makeNoise(seed + 57, 23);
  const sand = field((u, v) => s1(u, v) * 0.65 + s2(u, v) * 0.35);
  // Höhe: Grundrelief, felsige Gegenden werden zusätzlich angehoben
  const base = field((u, v) => n1(u, v) * 0.6 + n2(u, v) * 0.28 + n3(u, v) * 0.12);
  const lifted = field((u, v) => {
    const i = Math.min(MAP_H - 1, Math.round(v * MAP_H)) * MAP_W + Math.min(MAP_W - 1, Math.round(u * MAP_W));
    return base[i] + Math.max(0, rock[i] - 0.55) * 1.4;
  });
  heights = lifted.map(h => Math.max(0, Math.min(MAX_H, Math.round(h * MAX_H))));

  // Abstand jedes Punktes zum nächsten Wasserpunkt (in Schritten, höchstens 4)
  const wdist = new Uint8Array(MAP_W * MAP_H).fill(9);
  let front = [];
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++)
    if (heights[idx(x, y)] <= WATER_LEVEL) { wdist[idx(x, y)] = 0; front.push([x, y]); }
  for (let d = 1; d <= 4; d++) {
    const nextFront = [];
    for (const [x, y] of front) for (const [a, b] of neighbors(x, y))
      if (inMap(a, b) && wdist[idx(a, b)] > d) { wdist[idx(a, b)] = d; nextFront.push([a, b]); }
    front = nextFront;
  }

  // Geländeart je Dreieck bestimmen
  tris.fill(255);
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) for (let k = 0; k < 2; k++) {
    const v = triVerts(x, y, k);
    if (!v) continue;
    const hs = v.map(([a, b]) => heights[idx(a, b)]);
    const wet = hs.filter(h => h <= WATER_LEVEL).length;
    const avg = (hs[0] + hs[1] + hs[2]) / 3;
    const i = idx(x, y), rr = rock[i] + (avg - 5) * 0.03, m = moist[i];
    let t;
    // Strandbreite schwankt mit der Sandigkeit: 0 = kein Strand (Wiese reicht bis ans Wasser),
    // 1 = schmaler Saum, 2 = normal, 3–4 = breite Sandbucht. Steile Ufer bekommen weniger Sand.
    const sd = sand[i], width = sd < 0.18 ? 0 : sd < 0.42 ? 1 : sd < 0.68 ? 2 : sd < 0.86 ? 3 : 4;
    const near = Math.min(...v.map(([a, b]) => wdist[idx(a, b)]));
    if (wet >= 2) t = WATER;
    else if (near < width && Math.min(...hs) <= WATER_LEVEL + width && Math.max(...hs) <= WATER_LEVEL + width + 1) t = BEACH;
    else if (avg >= 8.7 || (rr > 0.7 && avg >= 7.7)) t = SNOW;
    else if (rr > 0.68) t = MOUNTAIN;
    else if (m > 0.72 && avg < 5.5) t = SWAMP;
    else if (m < 0.17) t = DESERT;
    else if (m < 0.33) t = STEPPE;
    else t = MEADOW;
    tris[tIdx(x, y, k)] = t;
  }
  // Glätten: Ein Dreieck übernimmt die Geländeart, die an seinen drei Ecken
  // am häufigsten vorkommt. So verschwinden einzelne „verirrte“ Dreiecke.
  // Wasser und Strand bleiben, wie sie sind (sie hängen an der Höhe).
  for (let pass = 0; pass < 2; pass++) {
    const next = tris.slice();
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) for (let k = 0; k < 2; k++) {
      const t = tris[tIdx(x, y, k)];
      if (t === 255 || t === WATER || t === BEACH) continue;
      const votes = {};
      for (const [a, b] of triVerts(x, y, k)) for (const u of trisAround(a, b)) votes[u] = (votes[u] || 0) + 1;
      let best = t;
      for (const u in votes) if (+u !== WATER && +u !== BEACH && votes[u] > votes[best]) best = +u;
      next[tIdx(x, y, k)] = best;
    }
    tris = next;
  }
  // Für die Anzeige: häufigste Geländeart rund um jeden Punkt
  map = [];
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const around = trisAround(x, y), count = {};
    around.forEach(t => count[t] = (count[t] || 0) + 1);
    map.push(around.length ? +Object.keys(count).sort((a, b) => count[b] - count[a])[0] : WATER);
  }
  renderTerrain();
  buildings = []; occupied.fill(0); flagOwner.fill(0);
  roadEdges = new Set(); roadDeg.fill(0); draft = null; preview = null;
  carriers = new Map(); sections = new Map(); userFlag.fill(0); goods = []; netVersion++; geoPreview = -1;
  realms[2] = null; ai = null; landOrder = 0; conquests = 0; playTime = 0; gameEnd = ''; resetStats();     // noch kein Gegner
  workers = []; reserved.clear(); crop.fill(0); cropGrowing.clear(); placeTrees(seed); placeRocks(seed);
  land.fill(1);                               // beim Suchen des Hauptlager-Platzes zählt noch die ganze Karte
  computeSpots();
  placeHQ();
  computeLand();                              // erst nur dein Land, damit der Gegner weit weg davon startet
  placeFoeHQ();                                // der Computergegner (Abend 15)
  rocksNearHQ(seed);
  withRealm(2, () => rocksNearHQ(seed + 7));    // auch beim Gegner liegen Felsen in der Nähe
  placeOres(seed); known.fill(0); placeAnimals(seed);
  computeLand();                              // jetzt gehört nur das Land ums Hauptlager mir (rechnet auch die Bauplätze neu)
}
