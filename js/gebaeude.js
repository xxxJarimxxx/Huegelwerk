// Hügelwerk – gebaeude.js
// Bauregeln, Bauplätze, Gebäude bauen und abreißen.

// ---------- Bauregeln ----------
const nb = (x, y, d) => neighbors(x, y)[d];          // d: 0 links, 1 rechts, 2 oben l., 3 oben r., 4 unten l., 5 unten r.
// Welche Punkte belegt ein Gebäude dieser Größe? (der Eingang kommt extra dazu)
function footprint(x, y, size) {
  const pts = [[x, y]];
  if (size >= 2) pts.push(nb(x, y, 0), nb(x, y, 2), nb(x, y, 3));
  if (size >= 3) { const ul = nb(x, y, 2), ur = nb(x, y, 3), l = nb(x, y, 0);
    pts.push(nb(...ul, 2), nb(...ul, 3), nb(...ur, 3), nb(...l, 2)); }
  return pts;
}
const flagOf = (x, y) => nb(x, y, 5);
// Prüft, ob ein Gebäude der Größe hier stehen darf. Liefert '' (ja) oder den Grund (nein).
function whyNot(x, y, size, oreType, owner = ME) {   // owner: wessen Land (1 du, 2 Gegner)
  const pts = footprint(x, y, size), flag = flagOf(x, y);
  for (const [a, b] of [...pts, flag]) if (!inMap(a, b)) return 'Zu nah am Kartenrand';
  for (const [a, b] of [...pts, flag]) if (land[idx(a, b)] !== owner)
    return land[idx(a, b)] && owner === 1 ? `Das ist das Land von ${FOE.name}` : 'Das ist nicht dein Land – baue ein Militärgebäude, um die Grenze zu erweitern';
  for (const [a, b] of [...pts, flag]) if (occupied[idx(a, b)]) return 'Hier steht schon etwas';
  for (const [a, b] of pts) if (roadDeg[idx(a, b)]) return 'Hier verläuft ein Weg';
  for (const [a, b] of [...pts, flag]) if (tree[idx(a, b)] > 0) return 'Hier stehen Bäume im Weg';
  for (const [a, b] of [...pts, flag]) if (rock[idx(a, b)] > 0) return 'Hier liegen Felsen im Weg';
  for (const [a, b] of [...pts, flag]) if (crop[idx(a, b)] > 0) return 'Hier ist ein Getreidefeld';
  if (oreType) {                                     // Bergwerk: nur im Bergland und nur auf dem passenden Rohstoff
    for (const [a, b] of pts) for (const t of trisAround(a, b))
      if (!TERRAIN[t].mine) return 'Bergwerke gehören ins Bergland';
    const i = idx(x, y);
    if (!known[i]) return 'Hier wurde noch nicht erkundet – schick zuerst einen Geologen';
    if (ore[i] !== oreType || !oreAmt[i]) return `Hier hat der Geologe ${['', 'keine', 'kein', 'kein', 'keinen'][oreType]} ${ORES[oreType].name} gefunden`;
  } else for (const [a, b] of pts) for (const t of trisAround(a, b))
    if (!TERRAIN[t].build) return `Auf ${TERRAIN[t].name} kann man nicht bauen`;
  if (heights[idx(...flag)] <= WATER_LEVEL || !trisAround(...flag).some(t => TERRAIN[t].walk)) return 'Der Eingang wäre nicht erreichbar';
  const h0 = heights[idx(x, y)];
  for (const [a, b] of pts) for (const [c, d] of [[a, b], ...neighbors(a, b)])
    if (inMap(c, d) && Math.abs(heights[idx(c, d)] - h0) > MAX_SLOPE[size]) return 'Zu steil für ein ' + SIZE_NAMES[size] + 'es Gebäude';
  return '';
}
const whyNotType = (x, y, type) => whyNot(x, y, BUILDING_TYPES[type].size, BUILDING_TYPES[type].ore);
// Für jeden Punkt die größte Gebäudegröße, die dort passt (für die Bauplatz-Anzeige)
function computeSpots() {
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    let best = 0;
    for (let sz = 1; sz <= 3; sz++) { if (whyNot(x, y, sz, 0, 1)) break; best = sz; }   // die Anzeige gilt immer für dich
    spots[idx(x, y)] = best;
  }
}
// Gebäude abreißen: Punkte und Eingang werden wieder frei
function demolish(id, quiet) {   // quiet: ohne Meldung (beim Abbrennen nach einer Eroberung)
  const b = buildings.find(b => b.id === id);
  if (!b) { if (realmBuildings(2).some(f => f.id === id)) toast(`Das gehört ${FOE.name} – abreißen kannst du nur deine eigenen Gebäude`, false); return; }
  if (b.type === 'hq') { toast('Das Hauptlager kann nicht abgerissen werden', false); return; }
  buildings = buildings.filter(o => o.id !== id);
  if (ME === 1 && !quiet) sfx('demolish');
  effectAtTile('dust', b.x, b.y, { big: true });       // Staubwolke beim Abriss
  for (let i = 0; i < occupied.length; i++) if (occupied[i] === id) occupied[i] = 0;
  if (BUILDING_TYPES[b.type].military && !b.site) {
    for (const r of b.soldiers || []) sendSoldierHome(idx(...flagOf(b.x, b.y)), r);   // die Soldaten gehen ins Lager zurück
    computeLand();                                                 // die Grenze zieht sich zurück
  }
  const fl = idx(...flagOf(b.x, b.y));
  for (let i = 0; i < flagOwner.length; i++) if (flagOwner[i] === id) flagOwner[i] = 0;  // Wege an der Flagge bleiben liegen
  // Waren auf dem Weg zu diesem Gebäude haben kein Ziel mehr
  for (const g of goods) if (g.dest === fl) g.dest = null;       // suchen sich ein neues Ziel
  for (const wk of workers) if (wk.bld === id && wk.goal !== undefined) reserved.delete(wk.goal);
  for (const wk of workers) if (wk.bld === id && wk.prey) {        // gejagtes Tier wird frei, ein erlegtes bleibt nicht liegen
    const a = animals.find(o => o.id === wk.prey);
    if (a && a.dead) { animals = animals.filter(o => o !== a); animalRespawn.push({ t: 60, near: a.i }); }
    else if (a) a.hunted = false;
  }
  for (const wk of workers) if (wk.kind === 'walker' && wk.bld === id) turnHome(wk);   // war auf dem Weg hierher: kehrt um
  workers = workers.filter(wk => wk.bld !== id || wk.kind === 'builder');     // der Bauarbeiter geht selbst heim
  if (b.staffed && b.type in WORKER_TOOL) sendHome(fl, b.tool, SHIRTS[b.type]);  // der Arbeiter geht mit Werkzeug zurück ins Lager
  if (selected === id) selected = 0;
  // Schon gelieferte Baustoffe einer Baustelle gehen zurück ins Lager
  if (b.site && roadDeg[fl]) for (const k in b.site.have) for (let n = 0; n < b.site.have[k]; n++)
    goods.push({ id: nextGoodId++, type: k, node: fl, dest: null, to: null, taken: false, color: GOODS[k].color });
  if (!roadDeg[fl]) { const l = goods.filter(g => g.node === fl); if (l.length) dropGoods(l); }
  rebuildNetwork();
  computeSpots();
  if (!quiet) toast((b.site ? 'Baustelle ' : '') + BUILDING_TYPES[b.type].name + ' abgerissen', true);
}
// Maße des Platzhalter-Hauses je Größe (für Zeichnen und Antippen)
const HOUSE = { w: [0, 20, 30, 42], h: [0, 14, 18, 26], roof: [0, 9, 12, 16] };
// Gemalte Gebäudebilder (Ordner bilder/, Dateiname = Gebäudetyp). Gebäude ohne Bild
// behalten das einfache gezeichnete Haus. Neue Bilder hier in die Liste eintragen.
const SPRITE_TYPES = ['hq', 'woodcutter', 'forester', 'sawmill', 'quarry', 'mineCoal', 'mineIron', 'mineGold', 'mineGranite',
  'farm', 'well', 'mill', 'bakery', 'fisher', 'hunter', 'pigfarm', 'butcher', 'brewery', 'smelter', 'mint', 'toolsmith',
  'weaponsmith', 'donkeyfarm', 'barracks', 'watchtower', 'guardhouse', 'fortress', 'castle', 'storehouse', 'armory'];
const SPRITE_SCALE = 1.5;                            // Bild ist so viel breiter als das einfache Haus
const sprites = {};
for (const t of SPRITE_TYPES) {
  const img = new Image();
  img.onload = () => { sprites[t] = img; };   // die Spielschleife zeichnet ohnehin ständig neu
  img.src = `bilder/${t}.png`;
}
// Breite und Höhe eines Gebäudes in der Welt: mit Bild die Bildmaße, sonst das einfache Haus
// (h = Wand, roof = Dach; beim Bild einfach 60 % / 40 % der Bildhöhe)
function houseDims(type) {
  const sz = BUILDING_TYPES[type].size, img = sprites[type];
  if (!img) return { w: HOUSE.w[sz], h: HOUSE.h[sz], roof: HOUSE.roof[sz], img: null };
  const w = HOUSE.w[sz] * SPRITE_SCALE, H = w * img.naturalHeight / img.naturalWidth;
  return { w, h: H * 0.6, roof: H * 0.4, img };
}
// Liegt die Weltposition (wx, wy) auf dem gezeichneten Haus?
function onHouse(b, wx, wy) {
  const d = houseDims(b.type), bx = px(b.x, b.y), by = py(b.x, b.y);
  return wx >= bx - d.w / 2 - 3 && wx <= bx + d.w / 2 + 3 && wy >= by - d.h - d.roof && wy <= by + 4;
}
// Welches Gebäude liegt an dieser Weltposition? Zuerst das gezeichnete Haus
// (vorne liegende zuerst), sonst der Punkt darunter (Grundfläche oder Flagge).
function buildingAt(wx, wy) {
  const front = buildings.concat(realmBuildings(2)).sort((a, b) => b.y - a.y || b.x - a.x);
  for (const b of front) if (onHouse(b, wx, wy)) return b.id;
  const p = pickPoint(wx, wy);
  return p ? occupied[idx(p.x, p.y)] : 0;
}
function placeBuilding(x, y, type) {
  const T = BUILDING_TYPES[type], reason = whyNotType(x, y, type);
  if (reason) { toast(reason, false); return; }
  const id = nextId++;
  // Neue Gebäude beginnen als Baustelle: Material wird geliefert, dann baut der Bauarbeiter
  const site = T.cost ? { have: {}, progress: 0, builder: false } : null;
  const b = { id, type, x, y, owner: ME, stock: type === 'storehouse' ? storeStock : {}, input: {}, timer: 0, busy: false, status: '', site };
  buildings.push(b);
  for (const [a, c] of [...footprint(x, y, T.size), flagOf(x, y)]) occupied[idx(a, c)] = id;
  flagOwner[idx(...flagOf(x, y))] = id;
  if (roadDeg[idx(...flagOf(x, y))]) rebuildNetwork();   // Eingang auf einem Weg = neue Flagge im Weg
  computeSpots();
  if (ME === 1) sfx('place');
  effectAtTile('dust', x, y);                           // etwas Staub auf dem Bauplatz
  if (site) toast(`Baustelle: ${T.name} – ${costText(T.cost)} werden geliefert`, true);
  else finishBuilding(b, true);
}
const costText = cost => Object.keys(cost).map(k => `${cost[k]} ${GOODS[k].name}`).join(' und ');
// Die Baustelle ist fertig: Das Gebäude beginnt zu arbeiten
function finishBuilding(b, quiet) {
  b.site = null;
  b.staffed = !(b.type in WORKER_TOOL);                  // Lager brauchen keinen Arbeiter
  hireWorker(b);
  if (ME === 1 && !quiet) sfx('done');                  // kleine Fanfare: fertig!
  if (!quiet) popBuilding(b);                           // hüpft kurz, Sternchen funkeln
  const T = BUILDING_TYPES[b.type];
  if (T.military) {                                     // Militärgebäude: die Grenze rückt nach außen
    const mine = () => land.reduce((a, v) => a + (v === ME), 0);
    const before = mine();
    b.done = ++landOrder;                               // wer zuerst fertig ist, bekommt das Land
    computeLand();
    const gain = mine() - before;
    b.soldiers = []; b.sComing = 0;                     // Ränge der Soldaten im Gebäude, Soldaten auf dem Weg hierher
    b.status = `hält die Grenze (Umkreis ${T.radius}) · wartet auf Soldaten`;
    if (!quiet) toast(`${T.name} ist fertig – ${gain > 0 ? `die Grenze rückt vor, ${gain} Felder neues Land` : 'hier war schon dein Land'}`, true, b);
    return;
  }
  if (!quiet) toast(T.name + ' ist fertig gebaut', true, b);
}
// Zu Spielbeginn: das Hauptlager mit Startvorrat. Es kommt an eine Stelle, an der ringsum
// (bis 6 Schritte) genug Bauplatz für die ersten Gebäude ist und in der Nähe (bis 10 Schritte)
// Bäume für den Holzfäller stehen – unter diesen Stellen die, die der Kartenmitte am nächsten liegt.
const HQ_NEED = { free: 60, medium: 30, trees: 15 };   // freie Bauplätze, davon mittelgroße, Bäume
// Alle Punkte bis R Schritte um einen Punkt, als Verschiebung (getrennt für gerade/ungerade Reihen)
function ringOffsets(R) {
  return [0, 1].map(par => {
    const cx = MAP_W >> 1, cy = (MAP_H >> 1) + par, c0 = idx(cx, cy), seen = new Set([c0]);
    let q = [c0];
    for (let d = 0; d < R; d++) { const nq = []; for (const c of q) for (const n of nbIdx(c)) if (!seen.has(n)) { seen.add(n); nq.push(n); } q = nq; }
    return [...seen].map(i => { const [x, y] = P(i); return [x - cx, y - cy]; });
  });
}
function hqRoom(x, y, near, wide, sp = spots) {
  let free = 0, medium = 0, trees = 0;
  for (const [dx, dy] of near[y & 1]) {
    const a = x + dx, c = y + dy;
    if (!inMap(a, c)) continue;
    const i = idx(a, c);
    if (sp[i] >= 1) free++;
    if (sp[i] >= 2) medium++;
  }
  for (const [dx, dy] of wide[y & 1]) { const a = x + dx, c = y + dy; if (inMap(a, c) && tree[idx(a, c)] >= 1) trees++; }
  return { free, medium, trees };
}
function placeHQ() {
  const spot = chooseHQSpot();
  if (spot) putHQ(spot[0], spot[1]);
}
function chooseHQSpot() {
  const cx = MAP_W >> 1, cy = MAP_H >> 1, near = ringOffsets(6), wide = ringOffsets(10);
  let best = null, bestD = Infinity, fallback = null, fallbackScore = -1;
  for (let y = 8; y < MAP_H - 8; y++) for (let x = 8; x < MAP_W - 8; x++) {   // nicht direkt am Kartenrand
    if (spots[idx(x, y)] < 2) continue;
    const d = (x - cx) ** 2 + (y - cy) ** 2;
    if (d >= bestD) continue;
    const r = hqRoom(x, y, near, wide);
    if (r.free >= HQ_NEED.free && r.medium >= HQ_NEED.medium && r.trees >= HQ_NEED.trees) { bestD = d; best = [x, y]; }
    else {                                                // falls keine Stelle alles erfüllt: die geräumigste
      const s = Math.min(r.free / HQ_NEED.free, 1) + Math.min(r.medium / HQ_NEED.medium, 1) + Math.min(r.trees / HQ_NEED.trees, 1);
      if (s > fallbackScore) { fallbackScore = s; fallback = [x, y]; }
    }
  }
  return best || fallback;
}
// Hauptlager des aktuellen Reiches mit Startvorrat, Startsoldaten und Bürgern aufstellen
function putHQ(x, y) {
  const id = nextId++;
  storeStock = { ...START_STOCK }; storeSoldiers = START_SOLDIERS.slice();
  citizens = START_CITIZENS; citizenTimer = 0;                // Bürger zu Spielbeginn
  buildings.push({ id, type: 'hq', x, y, owner: ME, stock: storeStock, input: {}, timer: 0, busy: false, status: '', site: null });
  for (const [a, c] of [...footprint(x, y, 2), flagOf(x, y)]) occupied[idx(a, c)] = id;
  flagOwner[idx(...flagOf(x, y))] = id;
  computeSpots();
}
