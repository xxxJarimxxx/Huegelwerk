// Hügelwerk – gegner.js
// Abend 15, Teil 1: ein Computergegner („Lilaland“).
// Er hat ein eigenes Hauptlager weit weg von deinem, baut selbst Gebäude und Wege und schiebt
// mit Militärgebäuden seine lila Grenze vor. Seine Wirtschaft ist vereinfacht: Er bekommt
// Bretter und Steine in festen Abständen (mehr, je mehr Holzfäller, Sägewerke und Steinbrüche er hat),
// und seine Baustellen wachsen ohne Träger von selbst. Angreifen und Erobern kommt in Teil 2.
// Seine Gebäude stehen in einer eigenen Liste (foes), damit deine Wirtschaft sie nicht anfasst.

const FOE = {
  name: 'Lilaland', color: '#a04fe0', dark: '#3d1660',
  firstThink: 45,           // so viele Sekunden nach Spielbeginn fängt er an zu bauen
  think: 8,                 // alle so viele Sekunden überlegt er, was er baut
  income: 20,               // alle so viele Sekunden bekommt er Bretter und Steine
  perUnit: 5,               // Bauzeit je Baustoff (Sekunden)
  sites: 1,                 // so viele Baustellen gleichzeitig
  recruit: 75, train: 100,  // neuer Rekrut / ein Soldat steigt einen Rang auf (Sekunden)
  milGap: 45,               // nach dem Dorf: höchstens alle so viele Sekunden ein neues Militärgebäude
  maxBuildings: 60, maxStock: 40, minGain: 12,
  startStock: { board: 20, stone: 15 }, startSoldiers: [4, 0, 0, 0, 0]
};
// Bauplan: erst ein kleines Dorf, dazwischen Militär. Danach nur noch Militär, solange es freies Land gibt.
const FOE_PLAN = ['woodcutter', 'quarry', 'sawmill', 'barracks', 'woodcutter', 'farm', 'watchtower', 'well', 'mill',
  'bakery', 'guardhouse', 'hunter', 'brewery', 'watchtower', 'armory', 'storehouse', 'pigfarm', 'butcher', 'fortress'];
const FOE_MIL = ['watchtower', 'barracks', 'guardhouse', 'watchtower', 'fortress'];

let foes = [];                          // Gebäude des Gegners (wie buildings, aber owner: 2)
let foe = null;                         // sein Vorrat, seine Soldaten und Zeitgeber
let foeRoads = new Set();               // seine Wegstücke (edgeKey)
const foeRoad = new Uint8Array(N);      // 1 = auf diesem Punkt liegt ein Weg des Gegners
let foeBorderEdges = [];
let landOrder = 0;                      // Reihenfolge, in der Gebäude Land beansprucht haben
let foeHello = '';                      // Begrüßung für eine neue Karte (wo wohnt der Gegner?)

const foeFlags = () => new Set(foes.map(b => idx(...flagOf(b.x, b.y))));

// ---------- Startplatz ----------
// Weit weg von deinem Hauptlager (etwa 40 Schritte), auf demselben Festland, mit genug Platz ringsum.
function placeFoeHQ() {
  const hq = buildings.find(b => b.type === 'hq');
  if (!hq) return;
  const reach = new Uint8Array(N), start = idx(...flagOf(hq.x, hq.y));
  let q = [start]; reach[start] = 1;
  while (q.length) { const nq = []; for (const c of q) for (const n of nbIdx(c)) if (!reach[n] && walkable(n)) { reach[n] = 1; nq.push(n); } q = nq; }
  const saved = land.slice();
  for (let i = 0; i < N; i++) land[i] = saved[i] === 1 ? 1 : 2;      // alles außer deinem Land gilt kurz als seins
  const sp = new Uint8Array(N);
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    let best = 0;
    for (let sz = 1; sz <= 3; sz++) { if (whyNot(x, y, sz, 0, 2)) break; best = sz; }
    sp[idx(x, y)] = best;
  }
  land.set(saved);
  const near = ringOffsets(6), wide = ringOffsets(10);
  let best = null, bestS = -Infinity;
  for (let y = 8; y < MAP_H - 8; y++) for (let x = 8; x < MAP_W - 8; x++) {
    const i = idx(x, y);
    if (sp[i] < 2 || !reach[idx(...flagOf(x, y))]) continue;
    const d = Math.hypot(x - hq.x, (y - hq.y) * 0.87);
    if (d < 34) continue;
    const r = hqRoom(x, y, near, wide, sp);
    const fit = Math.min(r.free / HQ_NEED.free, 1) + Math.min(r.medium / HQ_NEED.medium, 1) + Math.min(r.trees / HQ_NEED.trees, 1);
    const s = fit * 100 - Math.abs(d - 42);                         // genug Platz zählt am meisten, dann etwa 42 Schritte Abstand
    if (s > bestS) { bestS = s; best = [x, y]; }
  }
  if (!best) { foeHello = ''; return; }
  const id = nextId++;
  foes.push({ id, type: 'hq', x: best[0], y: best[1], owner: 2, site: null, done: 0, soldiers: [] });
  for (const [a, c] of [...footprint(best[0], best[1], 2), flagOf(best[0], best[1])]) occupied[idx(a, c)] = id;
  foe = { stock: { ...FOE.startStock }, soldiers: FOE.startSoldiers.slice(), think: FOE.firstThink, income: FOE.income,
    recruit: FOE.recruit, train: FOE.train, plan: 0, mil: 0 };
  const dx = best[0] - hq.x, dy = best[1] - hq.y;
  const dir = Math.abs(dx) > Math.abs(dy) * 1.5 ? (dx > 0 ? 'Osten' : 'Westen') : Math.abs(dy) > Math.abs(dx) * 1.5 ? (dy > 0 ? 'Süden' : 'Norden')
    : (dy > 0 ? 'Süd' : 'Nord') + (dx > 0 ? 'osten' : 'westen');
  foeHello = `Im ${dir} wohnt ein Nachbar: ${FOE.name}. Er baut auch und schiebt seine lila Grenze vor – sei schneller!`;
}

// ---------- Wege des Gegners ----------
// Kürzester Weg von seiner neuen Flagge zu seinem Wegenetz (nur über sein Land)
function foeRoadPath(from) {
  const flags = foeFlags(), isNet = n => n !== from && (foeRoad[n] || flags.has(n));
  if (foeRoad[from]) return [];
  const prev = new Map([[from, -1]]);
  let queue = [from], steps = 0;
  while (queue.length && steps < 6000) {
    const next = [];
    for (const cur of queue) for (const n of nbIdx(cur)) {
      steps++;
      if (prev.has(n) || land[n] !== 2 || !walkable(n) || Math.abs(heights[cur] - heights[n]) > MAX_ROAD_SLOPE) continue;
      if (isNet(n)) { const path = [n]; for (let c = cur; c !== -1; c = prev.get(c)) path.push(c); return path; }
      if (occupied[n] || tree[n] > 0 || rock[n] > 0 || crop[n] > 0 || roadDeg[n]) continue;
      prev.set(n, cur); next.push(n);
    }
    queue = next;
  }
  return null;
}

// ---------- Bauen ----------
const foeCount = type => foes.filter(b => b.type === type && !b.site).length;
function foeAfford(T) { return Object.keys(T.cost).every(k => (foe.stock[k] || 0) >= T.cost[k]); }
// Punkte seines Landes, höchstens 'maxIn' Schritte von seiner Grenze entfernt (für Militärgebäude)
function foeNearBorder(maxIn) {
  const dist = new Int16Array(N).fill(-1);
  let q = [];
  for (let i = 0; i < N; i++) if (land[i] === 2 && nbIdx(i).some(n => land[n] !== 2)) { dist[i] = 0; q.push(i); }
  const out = q.slice();
  for (let d = 1; d <= maxIn; d++) {
    const nq = [];
    for (const c of q) for (const n of nbIdx(c)) if (land[n] === 2 && dist[n] < 0) { dist[n] = d; nq.push(n); out.push(n); }
    q = nq;
  }
  return out;
}
// Wohin mit dem neuen Gebäude? Liefert [x, y, Weg] oder null
function foeSpot(type) {
  const T = BUILDING_TYPES[type], hq = foes[0];
  let cands = [];
  if (T.military) {
    const pts = foeNearBorder(3);
    for (let k = pts.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [pts[k], pts[j]] = [pts[j], pts[k]]; }
    for (const i of pts.slice(0, 80)) {
      const [x, y] = P(i);
      if (whyNot(x, y, T.size, 0, 2)) continue;
      let gain = 0;
      for (const n of ringAround(i, T.radius)) if (!land[n]) gain++;
      if (gain >= FOE.minGain) cands.push({ x, y, s: -gain });
    }
  } else {
    for (let i = 0; i < N; i++) {
      if (land[i] !== 2) continue;
      const [x, y] = P(i);
      if (whyNot(x, y, T.size, 0, 2)) continue;
      cands.push({ x, y, s: Math.hypot(x - hq.x, (y - hq.y) * 0.87) + Math.random() * 3 });   // nah am Hauptlager
    }
  }
  cands.sort((a, b) => a.s - b.s);
  for (const c of cands.slice(0, 6)) {
    const path = foeRoadPath(idx(...flagOf(c.x, c.y)));
    if (path) return [c.x, c.y, path];
  }
  return null;
}
function foePlace(type) {
  const T = BUILDING_TYPES[type], spot = foeSpot(type);
  if (!spot) return false;
  const [x, y, path] = spot, id = nextId++;
  for (const k in T.cost) foe.stock[k] -= T.cost[k];
  foes.push({ id, type, x, y, owner: 2, site: { have: { ...T.cost }, progress: 0.01, builder: true }, busy: false });
  for (const [a, c] of [...footprint(x, y, T.size), flagOf(x, y)]) occupied[idx(a, c)] = id;
  for (let k = 0; k + 1 < path.length; k++) foeRoads.add(edgeKey(path[k], path[k + 1]));
  for (const p of path) foeRoad[p] = 1;
  computeSpots();
  return true;
}
// Was baut er als Nächstes?
function foeNextType() {
  if (foe.plan < FOE_PLAN.length) return FOE_PLAN[foe.plan];
  return FOE_MIL[foe.mil % FOE_MIL.length];
}
function foeThink() {
  if (foes.length >= FOE.maxBuildings) return;
  if (foes.filter(b => b.site).length >= FOE.sites) return;
  const type = foeNextType(), T = BUILDING_TYPES[type];
  if (!foeAfford(T)) return;                                       // spart noch
  if (foe.plan >= FOE_PLAN.length && foe.gap > 0) return;           // lässt dir etwas Zeit
  const ok = foePlace(type);
  if (foe.plan < FOE_PLAN.length) foe.plan++;                     // klappt es nicht, lässt er dieses Gebäude aus
  else { foe.mil++; foe.gap = FOE.milGap; }
}
function foeFinish(b) {
  b.site = null; b.done = ++landOrder;
  const T = BUILDING_TYPES[b.type];
  if (T.military) { b.soldiers = []; foeMan(b); computeLand(); }
  else b.busy = true;                                               // raucht, wenn es einen Schornstein hat
}
// Ein Soldat aus seinem Vorrat zieht in ein Militärgebäude mit freiem Platz
function foeMan(b) {
  if (b.soldiers.length >= BUILDING_TYPES[b.type].soldiers) return false;
  for (let r = RANKS.length - 1; r >= 0; r--) if (foe.soldiers[r] > 0) { foe.soldiers[r]--; b.soldiers.push(r); return true; }
  return false;
}

// ---------- Spieltakt ----------
function updateFoe(dt) {
  if (!foe || !foes.length) return;
  for (const b of foes) if (b.site) {
    const units = Object.values(BUILDING_TYPES[b.type].cost).reduce((a, n) => a + n, 0);
    b.site.progress += dt / (units * FOE.perUnit);
    if (b.site.progress >= 1) foeFinish(b);
  }
  foe.income -= dt;
  if (foe.income <= 0) {                                            // Einkommen: Grundbetrag + je Werkstatt
    foe.income = FOE.income;
    const wood = foeCount('sawmill') ? Math.min(foeCount('woodcutter'), 2) : 0;
    foe.stock.board = Math.min(FOE.maxStock, (foe.stock.board || 0) + 1 + wood);
    foe.stock.stone = Math.min(FOE.maxStock, (foe.stock.stone || 0) + 1 + Math.min(foeCount('quarry'), 1));
  }
  foe.recruit -= dt;
  if (foe.recruit <= 0) {                                           // mit Rüstkammer kommen Rekruten doppelt so schnell
    foe.recruit = FOE.recruit / (foeCount('armory') ? 2 : 1);
    if (foeSoldierTotal() < 4 + foes.reduce((a, b) => a + (isMilitary(b) ? BUILDING_TYPES[b.type].soldiers : 0), 0)) foe.soldiers[0]++;
  }
  foe.train -= dt;
  if (foe.train <= 0) {                                             // ein Soldat steigt auf (nur mit Bäckerei und Brauerei)
    foe.train = FOE.train;
    const list = !foeCount('bakery') || !foeCount('brewery') ? [] : foes.filter(b => b.soldiers && b.soldiers.some(r => r < RANKS.length - 1));
    if (list.length) { const b = list[Math.floor(Math.random() * list.length)], k = b.soldiers.findIndex(r => r < RANKS.length - 1); b.soldiers[k]++; }
  }
  foe.think -= dt; foe.gap = (foe.gap || 0) - dt;
  if (foe.think <= 0) {
    foe.think = FOE.think;
    for (const b of foes) if (isMilitary(b) && !b.site && foeMan(b)) break;   // freie Plätze nach und nach besetzen
    foeThink();
  }
}
const foeSoldierTotal = () => foe.soldiers.reduce((a, n) => a + n, 0) + foes.reduce((a, b) => a + (b.soldiers ? b.soldiers.length : 0), 0);

// ---------- Anzeige ----------
function foeInfo(b) {
  const T = BUILDING_TYPES[b.type];
  if (b.site) return `${FOE.name} baut hier: ${T.name} (${Math.round(b.site.progress * 100)} %)`;
  if (isMilitary(b)) return `${T.name} von ${FOE.name} · ${b.soldiers.length} von ${T.soldiers} Soldaten` +
    (b.soldiers.length ? ` (bester Rang: ${RANKS[Math.max(...b.soldiers)].name})` : '') + ' · Erobern kannst du ab Teil 2';
  return `${T.name} von ${FOE.name}`;
}
function foeSummaryHTML() {
  if (!foe) return '';
  const mine = land.reduce((a, v) => a + (v === 1), 0), his = land.reduce((a, v) => a + (v === 2), 0);
  return `<p class="stock-note"><b style="color:${FOE.color}">${FOE.name}</b>: ${foes.length} Gebäude, ${foeSoldierTotal()} Soldaten · ` +
    `Land: du ${mine}, ${FOE.name} ${his} Felder</p>`;
}
