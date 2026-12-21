// Hügelwerk – esel.js
// Abend 12: Esel und Verkehrsstau.
// Jede Sekunde wird gezählt, wie viele Waren an den Flaggen auf jeden Wegabschnitt warten.
// Staut es sich dort länger, zeigt ein Warnschild den Stau, und der Weg wird zur Hauptstraße.
// Eine Hauptstraße bekommt einen Esel aus dem Lager: Er trägt neben dem Träger mit.
// Neue Esel kommen aus der Eselzucht (Getreide + Wasser).

const JAM_WARN = 1.5;      // so viele wartende Waren im Schnitt: Stauschild
const JAM_MAIN = 2.5;      // so viele: der Weg wird zur Hauptstraße
const JAM_MAIN_TIME = 10; // … und zwar mindestens 10 Sekunden am Stück
const JAM_SMOOTH = 0.08;   // wie schnell der Schnitt der Wartenden nachzieht (je Sekunde)

// Ein Esel ist wie ein zweiter Träger auf demselben Abschnitt (gleicher Schlüssel, eigener Platz)
function newDonkey(c, u) {
  return { key: c.key, sec: c.sec, u, target: u, state: 'idle', good: null, phase: Math.random() * 6, isDonkey: true };
}

// ---------- Stau messen ----------
function updateTraffic() {
  const waiting = new Map();
  for (const g of goods) {
    if (g.taken || g.node === null || g.node === g.dest) continue;
    const cs = sectionsAt(g.node);
    if (!cs.length) continue;
    wantsThis(cs[0], g.node, g);                                 // sorgt dafür, dass die Ware ihren nächsten Abschnitt kennt
    if (g.via) waiting.set(g.via, (waiting.get(g.via) || 0) + 1);
  }
  for (const c of carriers.values()) {
    const n = c.vacant ? 0 : waiting.get(c.key) || 0;          // ohne Träger ist es kein Stau, sondern Personalmangel
    c.jam = (c.jam || 0) * (1 - JAM_SMOOTH) + n * JAM_SMOOTH;
    c.jamTime = c.jam >= JAM_MAIN ? (c.jamTime || 0) + 1 : 0;   // wie viele Sekunden schon Stau
    if (!c.main && c.jamTime >= JAM_MAIN_TIME) {
      c.main = true;
      const farm = buildings.some(b => b.type === 'donkeyfarm');
      toast(storeStock.donkey > 0 ? 'Stau! Ein Weg wird zur Hauptstraße – ein Esel kommt zum Helfen'
        : farm ? 'Stau! Ein Weg wird zur Hauptstraße – der nächste Esel aus der Eselzucht hilft dort'
        : 'Stau! Ein Weg wird zur Hauptstraße – baue eine Eselzucht, dann hilft dort ein Esel', storeStock.donkey > 0,
        c.sec.path[Math.floor(c.sec.path.length / 2)]);
    }
  }
}

// ---------- Esel auf die Hauptstraßen schicken ----------
function hireDonkeys() {
  for (const c of carriers.values()) {
    if (!c.main || c.vacant || c.donkey || c.donkeyWalker) continue;
    if (!(storeStock.donkey > 0)) return;
    const a = endA(c), b = endB(c), s = nearestStore(a);
    if (!s) continue;
    const d = distTo(flagIdx(s)), end = (d.get(b) ?? Infinity) < (d.get(a) ?? Infinity) ? b : a;
    const path = storeDoorPath(s, end);
    if (!path) continue;
    storeStock.donkey--;
    const wk = { id: nextWalkerId++, kind: 'walker', job: 'donkey', donkey: true, key: c.key, end, state: 'walk',
      path, u: 0, phase: Math.random() * 6, tool: null, carry: null };
    workers.push(wk); c.donkeyWalker = wk.id;
  }
}
// Ein Esel an Punkt 'node' geht zurück ins Lager (ohne Weg dorthin: sofort da)
function sendDonkeyHome(node) {
  const s = roadDeg[node] ? nearestStore(node) : null;
  const path = s ? storeDoorPath(s, node) : null;
  if (!path || path.length < 2) { storeStock.donkey = (storeStock.donkey || 0) + 1; return; }
  workers.push({ id: nextWalkerId++, kind: 'walker', job: 'home', donkey: true, state: 'walk', backwards: true,
    path, u: path.length - 1, phase: 0, tool: null, carry: null });
}

// ---------- Anzeige ----------
// Für die Berufsübersicht (Reiter „Leute“)
function trafficHTML() {
  const cs = [...carriers.values()];
  const mains = cs.filter(c => c.main).length, working = cs.filter(c => c.donkey).length;
  const jams = cs.filter(c => (c.jam || 0) >= JAM_WARN).length;
  const coming = workers.filter(wk => wk.donkey && wk.job === 'donkey').length;
  const line = (name, n) => `<div><span>${name}</span><b>${n}</b></div>`;
  return (mains || working || coming ? line('Esel im Einsatz', working + (coming ? ` (+${coming} unterwegs)` : '')) + line('Hauptstraßen', mains) : '') +
    (jams ? `<p class="stock-note warn">Stau auf ${jams} Weg${jams === 1 ? '' : 'en'} – Warnschild auf der Karte. Abhilfe: Esel, Flaggen setzen oder einen zweiten Weg bauen</p>` : '') +
    (cs.some(c => c.main && !c.donkey && !c.donkeyWalker) && !(storeStock.donkey > 0) ? `<p class="stock-note warn">Hauptstraße wartet auf einen Esel${buildings.some(b => b.type === 'donkeyfarm') ? ' aus der Eselzucht' : ' – baue eine Eselzucht'}</p>` : '');
}
// Wegstücke der Hauptstraßen (für das Zeichnen: gepflastert)
function mainRoadEdges() {
  const keys = [];
  for (const c of carriers.values()) if (c.main) { const p = c.sec.path; for (let k = 0; k < c.sec.len; k++) keys.push(edgeKey(p[k], p[k + 1])); }
  return keys;
}
