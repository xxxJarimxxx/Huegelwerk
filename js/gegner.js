// Hügelwerk – gegner.js
// Abend 15: der Computergegner „Lilaland“ – eine selbstständige KI mit denselben Regeln wie du.
// Lilaland hat ein eigenes Reich (siehe reiche.js): Hauptlager mit demselben Startvorrat, eigene
// Bürger, Träger, Wege, Waren und Arbeiter. Alles läuft durch dieselbe Spiellogik wie bei dir:
// Baustoffe werden über die Wege getragen, Bauarbeiter bauen, Holzfäller fällen, Bergleute brauchen
// Essen, Werkzeuge kommen aus der Schmiede, Soldaten aus der Rüstkammer.
// Der „Kopf“ der KI (dieser Teil) macht nur, was du auch machen kannst: Gebäude setzen, Wege bauen,
// Flaggen auf lange Wege setzen, Geologen schicken und erschöpfte Bergwerke abreißen.

// Der Computergegner spielt in Rot (du in Blau). Er heißt nach einem berühmten Eroberer aus der Geschichte;
// jede neue Karte zieht einen Namen aus der Liste (weitere Gegner später bekommen andere Namen: pickConqueror).
const FOE = { name: 'Cäsar', fact: '', color: '#d63a2a', dark: '#5c1410' };
const CONQUERORS = [
  { name: 'Alexander', fact: 'Alexander der Große eroberte als junger König ein Reich von Griechenland bis nach Indien.' },
  { name: 'Cäsar', fact: 'Julius Cäsar eroberte als römischer Feldherr ganz Gallien.' },
  { name: 'Hannibal', fact: 'Hannibal zog mit Kriegselefanten über die Alpen.' },
  { name: 'Dschingis Khan', fact: 'Dschingis Khan gründete das Mongolische Reich, das später das größte zusammenhängende Landreich der Geschichte wurde.' },
  { name: 'Attila', fact: 'Attila führte die Hunnen bis nach Gallien und Italien.' },
  { name: 'Napoleon', fact: 'Napoleon eroberte als Kaiser der Franzosen große Teile Europas.' },
  { name: 'Saladin', fact: 'Saladin eroberte im Jahr 1187 Jerusalem.' },
  { name: 'Kyros', fact: 'Kyros der Große gründete das Perserreich.' },
];
// Einen Eroberer auswählen, der noch nicht mitspielt (used: Namen, die schon vergeben sind)
function pickConqueror(used = []) {
  const free = CONQUERORS.filter(c => !used.includes(c.name));
  return (free.length ? free : CONQUERORS)[Math.floor(Math.random() * (free.length || CONQUERORS.length))];
}
function setFoeName(name) {
  const c = CONQUERORS.find(o => o.name === name) || pickConqueror();
  FOE.name = c.name; FOE.fact = c.fact;
}
const AI = {
  firstThink: 12,           // so viele Sekunden nach Spielbeginn fängt der Gegner an
  attackFrom: 900,          // erst nach so vielen Sekunden (15 Minuten) greift der Gegner an
  attackGap: 150,           // danach höchstens alle so viele Sekunden ein Angriff
  think: 4,                 // alle so viele Sekunden überlegt die KI, was sie als Nächstes tut
  maxRoad: 22,              // längster Weg, den sie für ein neues Gebäude baut
  geoGap: 90, geoMax: 4,    // Geologen: Abstand in Sekunden, höchstens so viele
};
// Was Lilaland nach und nach haben will: [Gebäudeart, Anzahl] ('mil' = Militärgebäude, 'geo' = Geologe).
// Die KI arbeitet die Liste von oben ab; was gerade nicht geht (kein Platz, kein Erz), überspringt sie.
const AI_GOALS = [
  ['woodcutter', 1], ['quarry', 1], ['sawmill', 1], ['woodcutter', 2], ['forester', 1],
  ['mil', 1], ['fisher', 1], ['hunter', 1], ['mil', 2],
  ['farm', 1], ['well', 1], ['mill', 1], ['bakery', 1], ['mil', 3],
  ['geo', 1], ['quarry', 2], ['woodcutter', 3], ['forester', 2], ['mil', 4],
  ['mineCoal', 1], ['mineIron', 1], ['smelter', 1], ['toolsmith', 1], ['mil', 5],
  ['pigfarm', 1], ['butcher', 1], ['brewery', 1], ['farm', 2], ['well', 2], ['mil', 6],
  ['weaponsmith', 1], ['armory', 1], ['mil', 7], ['storehouse', 1], ['donkeyfarm', 1], ['geo', 2],
  ['mineCoal', 2], ['mineGranite', 1], ['sawmill', 2], ['woodcutter', 4], ['mil', 9], ['fisher', 2], ['hunter', 2],
  ['mineGold', 1], ['mint', 1], ['farm', 3], ['mineIron', 2], ['mil', 12], ['storehouse', 2], ['geo', 4], ['mil', 99]
];

let ai = null;                          // Zustand der KI: { timer, geoTimer, geoSent }
let foeBorderEdges = [];                // rote Grenzlinie (rechnet militaer.js aus)
let landOrder = 0;                      // Reihenfolge, in der Gebäude Land beansprucht haben
let foeHello = '';                      // Begrüßung für eine neue Karte (wo wohnt der Gegner?)

// ---------- Startplatz ----------
// Weit weg von deinem Hauptlager (etwa 40 Schritte), auf demselben Festland, mit genug Platz ringsum.
function placeFoeHQ() {
  const hq = realmBuildings(1).find(b => b.type === 'hq');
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
    if (fit * 100 + 100 - Math.abs(d - 42) <= bestS) continue;    // kann nicht mehr gewinnen (spart Rechenzeit)
    const roomFar = Math.min(countAround(x, y, 16, j => sp[j] >= 1) / 300, 1);   // Platz zum Wachsen in der weiteren Umgebung
    const s = fit * 100 + roomFar * 100 - Math.abs(d - 42);         // genug Platz zählt am meisten, dann etwa 42 Schritte Abstand
    if (s > bestS) { bestS = s; best = [x, y]; }
  }
  if (!best) { foeHello = ''; return; }
  realms[2] = newRealm();
  withRealm(2, () => putHQ(best[0], best[1]));                      // gleicher Startvorrat wie bei dir
  ai = { timer: AI.firstThink, geoTimer: 0, geoSent: 0, milFail: 0 };
  const dx = best[0] - hq.x, dy = best[1] - hq.y;
  const dir = Math.abs(dx) > Math.abs(dy) * 1.5 ? (dx > 0 ? 'Osten' : 'Westen') : Math.abs(dy) > Math.abs(dx) * 1.5 ? (dy > 0 ? 'Süden' : 'Norden')
    : (dy > 0 ? 'Süd' : 'Nord') + (dx > 0 ? 'osten' : 'westen');
  setFoeName(pickConqueror().name);
  foeHello = `Im ${dir} wohnt dein Gegner ${FOE.name} (rot). ${FOE.fact} Er fängt genau wie du an – mit Trägern, Wegen und Lager. Wer baut schneller?`;
}

// ---------- Hilfen ----------
const OFFS = {};
function countAround(x, y, R, pred) {
  const o = (OFFS[R] || (OFFS[R] = ringOffsets(R)))[y & 1];
  let n = 0;
  for (const [dx, dy] of o) { const a = x + dx, c = y + dy; if (inMap(a, c) && pred(idx(a, c))) n++; }
  return n;
}
const dist2 = (x, y, b) => Math.hypot(x - b.x, (y - b.y) * 0.87);
const nearestOf = (x, y, list) => list.reduce((m, b) => Math.min(m, dist2(x, y, b)), Infinity);
// Wie viele Gebäude dieser Art hat das Reich (Baustellen mitgezählt)?
const aiCount = type => type === 'mil' ? buildings.filter(b => BUILDING_TYPES[b.type].military).length : buildings.filter(b => b.type === type).length;
// Was die Baustellen noch brauchen (das ist im Lager schon „verplant“)
function aiReserved() {
  const need = {};
  for (const b of buildings) if (b.site) { const T = BUILDING_TYPES[b.type]; for (const k in T.cost) need[k] = (need[k] || 0) + Math.max(0, T.cost[k] - (b.site.have[k] || 0)); }
  return need;
}
function aiAfford(type) {
  const T = BUILDING_TYPES[type], res = aiReserved();
  return Object.keys(T.cost || {}).every(k => (storeStock[k] || 0) - (res[k] || 0) >= T.cost[k]);
}

// ---------- Wege ----------
// Kürzester erlaubter Weg von Punkt 'from' zum nächsten eigenen Wegpunkt oder Eingang (wie beim Wegebau von Hand)
function aiRoute(from) {
  if (roadDeg[from]) return [];
  const prev = new Map([[from, -1]]);
  let q = [from];
  for (let d = 0; d < AI.maxRoad && q.length; d++) {
    const nq = [];
    for (const cur of q) for (const n of nbIdx(cur)) {
      if (prev.has(n) || stepProblem(cur, n)) continue;
      prev.set(n, cur);
      if (isNode(n)) { const path = []; for (let c = n; c !== -1; c = prev.get(c)) path.push(c); return path.reverse(); }
      nq.push(n);
    }
    q = nq;
  }
  return null;
}
// Weg für einen Bauplatz prüfen, als stünde das Gebäude schon da (der Weg darf nicht durchs Haus führen)
function routeFor(x, y, size) {
  const pts = footprint(x, y, size).map(([a, b]) => idx(a, b)), old = pts.map(i => occupied[i]);
  for (const i of pts) occupied[i] = -1;
  const r = aiRoute(idx(...flagOf(x, y)));
  pts.forEach((i, k) => occupied[i] = old[k]);
  return r;
}
// Weg bauen und auf langen Wegen alle drei Felder eine Flagge setzen (mehr Träger, aber jeder Träger ist ein Bürger)
function aiBuildRoad(path) {
  if (!path || path.length < 2) return;
  const d = draft, p = preview;                                  // falls du gerade selbst einen Weg zeichnest
  draft = path; commitRoad(); draft = d; preview = p;
  if (path.length >= 6) for (let k = 3; k < path.length - 2; k += 3) if (!isStop(path[k])) placeFlag(path[k]);
}

// ---------- Bauplatz wählen ----------
// Bewertung je Gebäudeart (kleiner = besser); null = dieser Platz taugt nicht
function aiScore(type, x, y, stores) {
  const d = nearestOf(x, y, stores);
  switch (type) {
    case 'woodcutter': { const t = countAround(x, y, 6, i => tree[i] >= 0.5); return t < 6 ? null : d - t * 1.5; }
    case 'forester': {
      const w = buildings.filter(b => b.type === 'woodcutter' && !b.clear);   // nicht neben Rodungs-Holzfällern pflanzen
      if (!w.length) return null;
      return nearestOf(x, y, w) * 2 - countAround(x, y, 4, i => sowable(i)) * 0.2;
    }
    case 'quarry': { const r = countAround(x, y, 6, i => rock[i] > 0); return r < 2 ? null : d - r * 3; }
    case 'fisher': { const s = countAround(x, y, 5, isShore); return s < 3 ? null : d - s; }
    case 'hunter': { const f = countAround(x, y, 8, i => tree[i] >= 1); return f < 10 ? null : d - f * 0.4; }
    case 'farm': { const f = countAround(x, y, 3, i => sowable(i)); return f < 8 ? null : d - f * 1.5; }
    case 'storehouse': return d < 7 ? null : -d;
    default: return d;
  }
}
function aiSpot(type) {
  const T = BUILDING_TYPES[type], stores = buildings.filter(isStore);
  const cands = [];
  if (T.military) {
    const wantMountain = !aiHasMountain();
    for (const maxIn of [3, 7, 12]) {                              // erst nah an der Grenze, sonst weiter innen (z. B. hinter Sumpf)
      for (const i of aiNearBorder(maxIn)) {
        const [x, y] = P(i);
        if (whyNot(x, y, T.size, 0)) continue;
        let gain = 0;
        for (const n of ringAround(i, T.radius)) if (!land[n]) gain += 1 + (wantMountain && mineGround(n) ? 2 : 0) + (tree[n] >= 1 ? 0.3 : 0);
        if (gain >= 8) cands.push({ x, y, s: -gain + nearestOf(x, y, stores) * 0.3 });
      }
      if (cands.length) break;
    }
  } else {
    for (let i = 0; i < N; i++) {
      if (land[i] !== ME) continue;
      const [x, y] = P(i);
      if (whyNot(x, y, T.size, T.ore)) continue;
      const s = aiScore(type, x, y, stores);
      if (s !== null) cands.push({ x, y, s });
    }
  }
  cands.sort((a, b) => a.s - b.s);
  let best = null;
  let found = 0;
  for (const c of cands.slice(0, 40)) {                           // die besten Plätze: der mit dem kürzesten Weg gewinnt
    const r = routeFor(c.x, c.y, T.size);
    if (!r) continue;                                              // dorthin führt kein Weg (z. B. hinter Wasser)
    const s = c.s + r.length * 0.8;
    if (!best || s < best.s) best = { ...c, s, route: r };
    if (++found >= 6) break;
  }
  return best;
}
// Eigene Punkte, höchstens 'maxIn' Schritte von der eigenen Grenze entfernt
function aiNearBorder(maxIn) {
  const dist = new Int16Array(N).fill(-1);
  let q = [];
  for (let i = 0; i < N; i++) if (land[i] === ME && nbIdx(i).some(n => land[n] !== ME)) { dist[i] = 0; q.push(i); }
  const out = q.slice();
  for (let d = 1; d <= maxIn; d++) {
    const nq = [];
    for (const c of q) for (const n of nbIdx(c)) if (land[n] === ME && dist[n] < 0) { dist[n] = d; nq.push(n); out.push(n); }
    q = nq;
  }
  return out;
}
function aiHasMountain() { for (let i = 0; i < N; i++) if (land[i] === ME && mineGround(i)) return true; return false; }
function aiMilType() {
  const n = aiCount('mil');
  if (n >= 6 && aiAfford('fortress') && (storeStock.stone || 0) >= 12) return 'fortress';
  if (n >= 3 && aiAfford('guardhouse') && (storeStock.stone || 0) >= 8) return 'guardhouse';
  if (aiAfford('watchtower') && (storeStock.stone || 0) >= 5) return 'watchtower';
  return 'barracks';
}
// Kein Platz für ein Militärgebäude erreichbar? Dann einen Holzfäller an den Waldrand der Grenze setzen,
// der den Wald lichtet – so entsteht Platz für Wege und neue Bauplätze.
function aiClearing() {
  if (buildings.some(b => b.clear && b.site)) return false;
  if (buildings.filter(b => b.clear).length >= 3) return false;
  const near = new Set(aiNearBorder(2)), cands = [];
  for (const i of aiNearBorder(7)) {
    const [x, y] = P(i);
    if (whyNot(x, y, 1, 0)) continue;
    const t = countAround(x, y, 6, j => tree[j] >= 0.5 && (near.has(j) || !land[j]));
    if (t >= 4) cands.push({ x, y, s: -t });
  }
  cands.sort((a, b) => a.s - b.s);
  for (const c of cands.slice(0, 20)) {
    const r = routeFor(c.x, c.y, 1);
    if (!r) continue;
    const n = buildings.length;
    placeBuilding(c.x, c.y, 'woodcutter');
    if (buildings.length === n) continue;
    buildings[n].clear = true;
    aiBuildRoad(routeFor(c.x, c.y, 1) || r);
    return true;
  }
  return false;
}
function aiBuild(type) {
  const spot = aiSpot(type);
  if (!spot) return false;
  const n = buildings.length;
  placeBuilding(spot.x, spot.y, type);
  if (buildings.length === n) return false;
  aiBuildRoad(routeFor(spot.x, spot.y, BUILDING_TYPES[type].size) || spot.route);
  if (!roadDeg[idx(...flagOf(spot.x, spot.y))]) { demolish(buildings[n].id); return false; }   // doch kein Anschluss
  return true;
}

// ---------- Geologe ----------
// Baut einen Weg bis an den Fuß eines noch unerforschten Berges und schickt dort einen Geologen hin
function aiGeologist() {
  const stores = buildings.filter(isStore);
  const cands = [];
  for (let i = 0; i < N; i++) {
    if (land[i] !== ME || !walkable(i) || occupied[i] || tree[i] > 0 || rock[i] > 0 || crop[i] > 0 || mineGround(i)) continue;
    const [x, y] = P(i);
    const m = countAround(x, y, 3, j => mineGround(j) && !known[j]);
    if (m >= 4) cands.push({ i, s: nearestOf(x, y, stores) - m });
  }
  cands.sort((a, b) => a.s - b.s);
  for (const c of cands.slice(0, 6)) {
    const r = roadDeg[c.i] ? [] : aiRoute(c.i);
    if (!r) continue;
    if (r.length) aiBuildRoad(r.slice().reverse());                // Weg endet am Berg mit einer Flagge
    if (!isStop(c.i)) continue;
    const before = workers.length;
    sendGeologist(c.i);
    if (workers.length > before) { ai.geoSent++; return true; }
  }
  return false;
}

// ---------- Stau ----------
// Wo die meisten Waren warten, baut die KI einen zusätzlichen Weg zu einer Flagge, die näher am
// Hauptlager liegt – eine Umgehung. Die Waren verteilen sich dann selbst auf beide Wege.
function aiRelieveJam() {
  const hq = buildings.find(b => b.type === 'hq');
  if (!hq) return false;
  const cnt = new Map();
  for (const g of goods) if (g.node !== null) cnt.set(g.node, (cnt.get(g.node) || 0) + 1);
  const spots = [...cnt].filter(([, n]) => n >= 10).sort((a, b) => b[1] - a[1]);
  const dist = distTo(flagIdx(hq));
  for (const [node] of spots.slice(0, 3)) {
    const d0 = dist.get(node);
    if (d0 === undefined) continue;
    const prev = new Map([[node, -1]]);
    let q = [node], best = null;
    for (let step = 1; step <= 10 && q.length && !best; step++) {
      const nq = [];
      for (const cur of q) for (const n of nbIdx(cur)) {
        if (prev.has(n) || stepProblem(cur, n)) continue;
        prev.set(n, cur);
        if (isNode(n)) {
          const dn = dist.get(n);
          if (dn !== undefined && dn < d0 && dn + step <= d0 + 3) { best = n; break; }   // näher am Hauptlager, kaum Umweg
          continue;
        }
        nq.push(n);
      }
      q = nq;
    }
    if (!best) continue;
    const path = []; for (let c = best; c !== -1; c = prev.get(c)) path.push(c);
    aiBuildRoad(path.reverse());
    return true;
  }
  return false;
}

// ---------- Nachdenken ----------
function aiThink() {
  ai.jamTimer = (ai.jamTimer || 0) - AI.think;
  if (ai.jamTimer <= 0 && aiRelieveJam()) { ai.jamTimer = 30; return; }
  // Angreifen (Abend 15, Teil 2): nicht zu früh, nicht zu oft, und nur wenn sie deutlich stärker ist
  if (ai.time >= AI.attackFrom && ai.attackTimer <= 0) { ai.attackTimer = 20; if (aiAttack()) { ai.attackTimer = AI.attackGap; return; } }
  if (aiConnectConquered()) return;                                 // eroberte Gebäude ans Wegenetz anschließen
  // Hauptstraße wartet auf einen Esel, aber es gibt keine Eselzucht: die kommt jetzt zuerst
  if ([...carriers.values()].some(c => c.main && !c.donkey) && !(storeStock.donkey > 0) && !aiCount('donkeyfarm') &&
      aiAfford('donkeyfarm') && citizens >= 2 && aiBuild('donkeyfarm')) return;
  // Erschöpfte Bergwerke abreißen (der Bergmann bringt die Spitzhacke zurück)
  for (const b of buildings) if (BUILDING_TYPES[b.type].ore && !b.site && !oreAmt[idx(b.x, b.y)]) { demolish(b.id); break; }
  // Steinbrüche ohne Felsen in der Nähe abreißen (der Steinmetz bringt die Spitzhacke zurück)
  for (const b of buildings) if (b.type === 'quarry' && !b.site && !countAround(b.x, b.y, 8, i => rock[i] > 0)) { demolish(b.id); break; }
  const sites = buildings.filter(b => b.site).length;
  // Bürger werden knapp (Platz für Einwohner fast voll): zuerst ein Lagerhaus, das schafft Platz für 25 mehr
  const room = popLimit() - population();
  if (room + citizens < 12 && !buildings.some(b => b.type === 'storehouse' && b.site)) {
    if (aiAfford('storehouse') && aiBuild('storehouse')) return;
    if (citizens < 3) return;                                       // die letzten Bürger für den Bauarbeiter aufheben
  }
  if (sites >= (buildings.length < 12 ? 2 : 3)) return;            // erst die Baustellen fertig werden lassen
  if (citizens < 2) return;                                         // niemand frei, der bauen oder arbeiten könnte
  // Engpässe wie ein Mensch beheben: wenig Steine → noch ein Steinbruch, wenig Holz → noch ein Holzfäller
  if ((storeStock.stone || 0) < 8 && aiCount('quarry') < 4 && aiAfford('quarry') && aiBuild('quarry')) return;
  if ((storeStock.board || 0) < 8 && !(storeStock.log > 0) && aiCount('woodcutter') < 6 && aiAfford('woodcutter') && aiBuild('woodcutter')) return;
  for (const [goal, want] of AI_GOALS) {
    if (goal === 'geo') {
      if (ai.geoSent >= Math.min(want, AI.geoMax) || ai.geoTimer > 0) continue;
      if (aiGeologist()) { ai.geoTimer = AI.geoGap; return; }
      continue;
    }
    if (aiCount(goal) >= want) continue;
    const type = goal === 'mil' ? aiMilType() : goal;
    const T = BUILDING_TYPES[type];
    if (!aiAfford(type)) {
      if (goal === 'mil' || (T.cost.board || 0) <= 3) return;       // dafür spart sie
      continue;
    }
    if (aiBuild(type)) { if (goal === 'mil') ai.milFail = 0; return; }
    if (goal === 'mil' && ++ai.milFail >= 3 && aiAfford('woodcutter') && aiClearing()) { ai.milFail = 0; return; }
    // kein Platz gefunden: weiter zum nächsten Ziel
  }
}
function updateAI(dt) {
  if (!ai) return;
  ai.milFail = ai.milFail || 0;
  ai.time = (ai.time || 0) + dt;
  ai.attackTimer = (ai.attackTimer || 0) - dt;
  ai.geoTimer -= dt;
  ai.timer -= dt;
  if (ai.timer > 0) return;
  ai.timer = AI.think;
  aiThink();
}

// ---------- Anzeige ----------
function foeSummaryHTML() {
  if (!realms[2]) return '';
  const mine = land.reduce((a, v) => a + (v === 1), 0), his = land.reduce((a, v) => a + (v === 2), 0);
  const r = withRealm(2, () => ({ n: buildings.length, s: soldierTotal(), c: [...carriers.values()].filter(c => !c.vacant).length }));
  return `<p class="stock-note"><b style="color:#f07a68">${FOE.name}</b>: ${r.n} Gebäude, ${r.c} Träger, ${r.s} Soldaten · ` +
    `Land: du ${mine}, ${FOE.name} ${his} Felder</p>` +
    `<p class="stock-note"><b>Angreifen:</b> Tippe bei „Nur ansehen“ auf ein Militärgebäude von ${FOE.name}. Deine Militärgebäude ` +
    `in der Nähe (bis ${ATTACK_RANGE} Felder) schicken alle Soldaten bis auf einen. Höherer Rang = bessere Chancen.</p>`;
}
