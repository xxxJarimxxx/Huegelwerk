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
function whyNot(x, y, size) {
  const pts = footprint(x, y, size), flag = flagOf(x, y);
  for (const [a, b] of [...pts, flag]) if (!inMap(a, b)) return 'Zu nah am Kartenrand';
  for (const [a, b] of [...pts, flag]) if (occupied[idx(a, b)]) return 'Hier steht schon etwas';
  for (const [a, b] of pts) if (roadDeg[idx(a, b)]) return 'Hier verläuft ein Weg';
  for (const [a, b] of [...pts, flag]) if (tree[idx(a, b)] > 0) return 'Hier stehen Bäume im Weg';
  for (const [a, b] of pts) for (const t of trisAround(a, b))
    if (!TERRAIN[t].build) return `Auf ${TERRAIN[t].name} kann man nicht bauen`;
  if (heights[idx(...flag)] <= WATER_LEVEL || !trisAround(...flag).some(t => TERRAIN[t].walk)) return 'Der Eingang wäre nicht erreichbar';
  const h0 = heights[idx(x, y)];
  for (const [a, b] of pts) for (const [c, d] of [[a, b], ...neighbors(a, b)])
    if (inMap(c, d) && Math.abs(heights[idx(c, d)] - h0) > MAX_SLOPE[size]) return 'Zu steil für ein ' + SIZE_NAMES[size] + 'es Gebäude';
  return '';
}
// Für jeden Punkt die größte Gebäudegröße, die dort passt (für die Bauplatz-Anzeige)
function computeSpots() {
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    let best = 0;
    for (let sz = 1; sz <= 3; sz++) { if (whyNot(x, y, sz)) break; best = sz; }
    spots[idx(x, y)] = best;
  }
}
// Gebäude abreißen: Punkte und Eingang werden wieder frei
function demolish(id) {
  const b = buildings.find(b => b.id === id);
  if (!b) return;
  buildings = buildings.filter(o => o.id !== id);
  for (let i = 0; i < occupied.length; i++) if (occupied[i] === id) occupied[i] = 0;
  const fl = idx(...flagOf(b.x, b.y));
  for (let i = 0; i < flagOwner.length; i++) if (flagOwner[i] === id) flagOwner[i] = 0;  // Wege an der Flagge bleiben liegen
  // Waren auf dem Weg zu diesem Gebäude haben kein Ziel mehr
  for (const g of goods) if (g.dest === fl) g.dest = null;       // suchen sich ein neues Ziel
  for (const wk of workers) if (wk.bld === id && wk.goal !== undefined) reserved.delete(wk.goal);
  workers = workers.filter(wk => wk.bld !== id);
  if (sendFrom === id) sendFrom = null;
  if (selected === id) selected = 0;
  if (!roadDeg[fl]) { const l = goods.filter(g => g.node === fl); if (l.length) dropGoods(l); }
  rebuildNetwork();
  computeSpots();
  toast(BUILDING_TYPES[b.type].name + ' abgerissen', true);
}
// Maße des Platzhalter-Hauses je Größe (für Zeichnen und Antippen)
const HOUSE = { w: [0, 20, 30, 42], h: [0, 14, 18, 26], roof: [0, 9, 12, 16] };
// Welches Gebäude liegt an dieser Weltposition? Zuerst das gezeichnete Haus
// (vorne liegende zuerst), sonst der Punkt darunter (Grundfläche oder Flagge).
function buildingAt(wx, wy) {
  const front = buildings.slice().sort((a, b) => b.y - a.y || b.x - a.x);
  for (const b of front) {
    const sz = BUILDING_TYPES[b.type].size, bx = px(b.x, b.y), by = py(b.x, b.y);
    if (wx >= bx - HOUSE.w[sz] / 2 - 3 && wx <= bx + HOUSE.w[sz] / 2 + 3 &&
        wy >= by - HOUSE.h[sz] - HOUSE.roof[sz] && wy <= by + 4) return b.id;
  }
  const p = pickPoint(wx, wy);
  return p ? occupied[idx(p.x, p.y)] : 0;
}
function placeBuilding(x, y, type) {
  const T = BUILDING_TYPES[type], reason = whyNot(x, y, T.size);
  if (reason) { toast(reason, false); return; }
  const id = nextId++;
  buildings.push({ id, type, x, y, stock: {}, input: {}, timer: 0, busy: false, status: '' });
  if (type === 'woodcutter' || type === 'forester') workers.push({ bld: id, kind: type, state: 'home', timer: 2, path: null, u: 0, carry: null, phase: 0 });
  for (const [a, b] of [...footprint(x, y, T.size), flagOf(x, y)]) occupied[idx(a, b)] = id;
  flagOwner[idx(...flagOf(x, y))] = id;
  if (roadDeg[idx(...flagOf(x, y))]) rebuildNetwork();   // Eingang auf einem Weg = neue Flagge im Weg
  computeSpots();
  toast(T.name + ' gebaut', true);
}
