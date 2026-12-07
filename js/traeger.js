// Hügelwerk – traeger.js
// Wegabschnitte von Flagge zu Flagge, Träger, Routen und Testwaren.

// ---------- Wegabschnitte und Träger ----------
// Ein Wegabschnitt reicht von Flagge zu Flagge. Flaggen sind: Gebäude-Eingänge,
// Kreuzungen (3+ Wege), Wegenden und Flaggen, die du selbst setzt.
// Auf jedem Abschnitt arbeitet genau EIN Träger, der die ganze Strecke läuft.
const isStop = i => roadDeg[i] > 0 && (flagOwner[i] > 0 || userFlag[i] > 0 || roadDeg[i] !== 2);
function buildSections() {
  const res = new Map(), seen = new Set();
  for (let s = 0; s < N; s++) {
    if (!isStop(s)) continue;
    for (const n of nbIdx(s)) {
      if (!hasEdge(s, n) || seen.has(edgeKey(s, n))) continue;
      const path = [s, n]; seen.add(edgeKey(s, n));
      let prev = s, cur = n;
      while (!isStop(cur)) {
        const nxt = nbIdx(cur).find(m => m !== prev && hasEdge(cur, m) && !seen.has(edgeKey(cur, m)));
        if (nxt === undefined) break;
        seen.add(edgeKey(cur, nxt)); path.push(nxt); prev = cur; cur = nxt;
      }
      // Richtung vereinheitlichen, damit derselbe Abschnitt immer denselben Namen hat
      const L = path.length - 1;
      if (path[0] > path[L] || (path[0] === path[L] && path[1] > path[L - 1])) path.reverse();
      const key = path[0] + ':' + path[1] + ':' + path[L];
      res.set(key, { key, path, len: L });
    }
  }
  return res;
}
// Nach jeder Änderung am Wegenetz: Abschnitte neu bestimmen, Träger behalten,
// wo sich nichts geändert hat, sonst neue Träger einsetzen.
function rebuildNetwork() {
  const old = carriers;
  sections = buildSections();
  carriers = new Map();
  for (const [key, sec] of sections) {
    const c = old.get(key);
    if (c) { c.sec = sec; carriers.set(key, c); old.delete(key); }
    else carriers.set(key, { key, sec, u: sec.len / 2, target: sec.len / 2, state: 'idle', good: null, phase: Math.random() * 6 });
  }
  // Träger, deren Abschnitt verschwunden ist: getragene Ware zur nächsten Flagge legen
  for (const c of old.values()) {
    if (!c.good) continue;
    const g = c.good, p = c.sec.path, at = Math.round(c.u);
    let spot = -1;
    for (let d = 0; d < p.length && spot < 0; d++)
      for (const k of [at - d, at + d]) if (k >= 0 && k < p.length && isStop(p[k])) { spot = p[k]; break; }
    g.taken = false; g.to = null; g.node = spot >= 0 ? spot : p[at];
  }
  // Waren, die an einem Punkt liegen, der keine Flagge mehr ist: zur nächsten Flagge im Netz
  const lost = [];
  for (const g of goods) {
    if (g.node === null || isStop(g.node) || flagOwner[g.node]) continue;
    if (!roadDeg[g.node]) { lost.push(g); continue; }
    let q = [g.node], seenN = new Set(q), found = -1;
    while (q.length && found < 0) {
      const nq = [];
      for (const cur of q) for (const n of nbIdx(cur)) if (hasEdge(cur, n) && !seenN.has(n)) {
        if (isStop(n)) { found = n; break; } seenN.add(n); nq.push(n);
      }
      q = nq;
    }
    if (found >= 0) g.node = found; else lost.push(g);
  }
  if (lost.length) dropGoods(lost);
  for (const c of carriers.values()) if (!c.good && c.state !== 'idle') c.state = 'idle';
  netVersion++;
}
// Flagge auf einen Weg setzen: teilt den Abschnitt, dann arbeiten zwei Träger darauf
function placeFlag(i) {
  if (!roadDeg[i]) { toast('Flaggen kann man nur auf Wege setzen', false); return; }
  if (isStop(i)) { toast('Hier ist schon eine Flagge', false); return; }
  if (nbIdx(i).some(n => hasEdge(i, n) && isStop(n))) { toast('Zu nah an einer anderen Flagge', false); return; }
  userFlag[i] = 1;
  rebuildNetwork();
  toast('Flagge gesetzt – der Weg ist jetzt geteilt und hat einen Träger mehr', true);
}
function dropGoods(list) {
  for (const g of list) for (const c of carriers.values()) if (c.good === g) { c.good = null; c.state = 'idle'; c.target = c.sec.len / 2; }
  goods = goods.filter(g => !list.includes(g));
  toast(`${list.length} Ware${list.length === 1 ? '' : 'n'} verloren (Weg oder Ziel fehlt)`, false);
}
// Route: Wie weit ist jeder Wegpunkt vom Ziel entfernt? (Breitensuche vom Ziel aus,
// wird je Ziel zwischengespeichert, bis sich das Wegenetz ändert)
let distCache = new Map(), distVersion = -1;
function distTo(dest) {
  if (distVersion !== netVersion) { distCache = new Map(); distVersion = netVersion; }
  if (distCache.has(dest)) return distCache.get(dest);
  const dist = new Map([[dest, 0]]);
  let q = [dest];
  while (q.length) {
    const nq = [];
    for (const cur of q) for (const n of nbIdx(cur)) if (hasEdge(cur, n) && !dist.has(n)) { dist.set(n, dist.get(cur) + 1); nq.push(n); }
    q = nq;
  }
  distCache.set(dest, dist);
  return dist;
}
// Über welchen Nachbarpunkt geht es von 'node' am schnellsten zum Ziel?
function nextHop(node, dest) {
  const dist = distTo(dest), d = dist.get(node);
  if (d === undefined || d === 0) return -1;
  for (const n of nbIdx(node)) if (hasEdge(node, n) && dist.get(n) === d - 1) return n;
  return -1;
}
// Die beiden Enden eines Abschnitts und der jeweils erste Schritt von dort
const endA = c => c.sec.path[0], endB = c => c.sec.path[c.sec.len];
const firstStep = (c, e) => e === endA(c) ? c.sec.path[1] : c.sec.path[c.sec.len - 1];
const uOf = (c, e) => e === endA(c) ? 0 : c.sec.len;
// Muss diese Ware von Flagge e aus über diesen Abschnitt?
const wantsThis = (c, e, g) => g.dest !== null && nextHop(e, g.dest) === firstStep(c, e);
// Gibt es Arbeit für diesen Träger? Liefert das Ende, zu dem er laufen soll.
function findWork(c) {
  const ends = c.u <= c.sec.len / 2 ? [endA(c), endB(c)] : [endB(c), endA(c)];   // zuerst das nähere Ende
  for (const e of ends) if (goods.some(g => g.node === e && !g.taken && wantsThis(c, e, g))) return e;
  for (const e of ends) if (goods.some(g => g.to === e && wantsThis(c, e, g))) return e;   // Ware kommt gerade an -> entgegengehen
  return -1;
}
// Wie lange braucht ein Träger für ein Feld? Bergauf/bergab dauert es länger.
const stepTime = (a, b) => 0.9 + 0.35 * Math.abs(heights[a] - heights[b]);
function updateCarrier(c, dt) {
  const p = c.sec.path;
  // laufen, Feld für Feld
  if (c.u !== c.target) {
    const fwd = c.target > c.u;
    const k = fwd ? Math.min(Math.floor(c.u), c.sec.len - 1) : Math.max(Math.ceil(c.u) - 1, 0);
    const step = dt / stepTime(p[k], p[k + 1]);
    c.u = fwd ? Math.min(c.target, c.u + step) : Math.max(c.target, c.u - step);
    c.phase += dt * 10;
    if (c.u !== c.target) return;
  }
  const here = c.u === 0 ? endA(c) : c.u === c.sec.len ? endB(c) : -1;
  if (c.state === 'carry' && here >= 0) {              // Ware an der Flagge ablegen
    const g = c.good; c.good = null; g.to = null; g.node = here; g.taken = false;
    if (here === g.dest) deliverGood(g, here);         // angekommen!
    c.state = 'idle';
  }
  if (c.state === 'fetch' && here >= 0) {              // an der Flagge: Ware aufnehmen?
    const g = goods.find(o => o.node === here && !o.taken && wantsThis(c, here, o));
    if (g) {
      const other = here === endA(c) ? endB(c) : endA(c);
      g.taken = true; g.node = null; g.to = other; c.good = g; c.state = 'carry'; c.target = uOf(c, other); return;
    }
    if (goods.some(o => o.to === here && wantsThis(c, here, o))) return;   // Ware kommt gleich -> warten
    c.state = 'idle';
  }
  if (c.state === 'idle') {
    const e = findWork(c);
    if (e >= 0) { c.state = 'fetch'; c.target = uOf(c, e); }
    else c.target = c.sec.len / 2;                     // zurück in die Mitte und warten
  }
}
// Testware: aus Gebäude 'from' zum Gebäude 'to' schicken
function sendGood(fromId, toId) {
  const A = buildings.find(b => b.id === fromId), B = buildings.find(b => b.id === toId);
  const s = idx(...flagOf(A.x, A.y)), d = idx(...flagOf(B.x, B.y));
  if (s === d) return;
  if (!roadDeg[s]) { toast('Das Startgebäude ist an keinen Weg angeschlossen', false); return; }
  if (nextHop(s, d) < 0) { toast('Zwischen den Gebäuden gibt es keine Wegverbindung', false); return; }
  const colors = ['#e8452c', '#2c7be8', '#f2c230', '#9b3fd1', '#1fae6b', '#ff8a1f'];
  goods.push({ id: nextGoodId, type: 'test', node: s, dest: d, to: null, taken: false, color: colors[nextGoodId % colors.length] });
  nextGoodId++;
  toast(`Testware unterwegs (${distTo(d).get(s)} Felder weit)`, true);
}
