// Hügelwerk – traeger.js
// Wegabschnitte von Flagge zu Flagge, Träger und die Wegewahl der Waren (mit Stau-Umwegen).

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
    if (c) { c.sec = sec; if (c.donkey) c.donkey.sec = sec; carriers.set(key, c); old.delete(key); }
    // neuer Abschnitt: noch ohne Träger (vacant) – ein Bürger kommt aus dem Lager
    else carriers.set(key, { key, sec, u: sec.len / 2, target: sec.len / 2, state: 'idle', good: null, phase: Math.random() * 6, vacant: true, walker: 0 });
  }
  // Träger, deren Abschnitt verschwunden ist: getragene Ware zur nächsten Flagge legen
  for (const c of [...old.values()].flatMap(o => o.donkey ? [o, o.donkey] : [o])) {   // Träger und Esel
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
  for (const c of carriers.values()) for (const a of c.donkey ? [c, c.donkey] : [c]) if (!a.good && a.state !== 'idle') a.state = 'idle';
  netVersion++;
  // Träger, deren Abschnitt verschwunden ist: Liegt ihr Platz auf einem neuen Abschnitt ohne Träger
  // (z. B. weil eine Flagge den Weg geteilt hat), arbeiten sie dort weiter. Sonst gehen sie heim.
  for (const c of old.values()) {
    if (c.donkey) sendDonkeyHome(c.sec.path[Math.round(c.donkey.u)]);   // Weg weg: der Esel geht zurück in den Stall
    if (c.vacant) continue;
    const pt = c.sec.path[Math.round(c.u)];
    const nc = [...carriers.values()].find(n => n.vacant && !n.walker && n.sec.path.includes(pt));
    if (nc) { nc.vacant = false; nc.u = nc.target = nc.sec.path.indexOf(pt); nc.phase = c.phase; }
    else sendHome(pt, null, '#2f5d9e');
  }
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
  for (const g of list) for (const c of carriers.values()) for (const a of c.donkey ? [c, c.donkey] : [c])
    if (a.good === g) { a.good = null; a.state = 'idle'; a.target = a.sec.len / 2; }
  goods = goods.filter(g => !list.includes(g));
  toast(`${list.length} Ware${list.length === 1 ? '' : 'n'} verloren (Weg oder Ziel fehlt)`, false, list[0] && list[0].node);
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
// Die beiden Enden eines Abschnitts
const endA = c => c.sec.path[0], endB = c => c.sec.path[c.sec.len];
const uOf = (c, e) => e === endA(c) ? 0 : c.sec.len;
// Welche Abschnitte beginnen an einer Flagge? (neu bestimmt, sobald das Wegenetz neu aufgebaut wurde)
let secsAt = new Map(), secsFor = null;
function sectionsAt(n) {
  if (secsFor !== carriers) {
    secsAt = new Map(); secsFor = carriers;
    for (const c of carriers.values()) for (const e of new Set([endA(c), endB(c)])) {
      if (!secsAt.has(e)) secsAt.set(e, []);
      secsAt.get(e).push(c);
    }
  }
  return secsAt.get(n) || [];
}
// Wie lange braucht ein Träger für den ganzen Abschnitt (Steigungen eingerechnet)?
function secTime(c) {
  if (c.sec.time === undefined) { let t = 0; for (let k = 0; k < c.sec.len; k++) t += stepTime(c.sec.path[k], c.sec.path[k + 1]); c.sec.time = t; }
  return c.sec.time;
}
// Welchen Abschnitt nimmt eine Ware an Flagge e? Sie plant die ganze Strecke bis zum Ziel
// über das Netz aus Flaggen und rechnet mit der erwarteten Zeit: Laufzeit jedes Abschnitts
// plus Wartezeit, weil dort schon Waren auf den Träger warten (je Ware ein Hin- und Rückweg).
// Ein verstopfter kurzer Weg verliert so gegen einen freien längeren Umweg.
// Flaggen, an denen die Ware auf dieser Reise schon war, meidet sie – so läuft nichts im Kreis.
function chooseVia(e, g) {
  if (e === g.dest) return null;
  const queue = new Map();                                       // "Abschnitt|Flagge" -> wartende Waren
  for (const o of goods) if (o !== g && o.via && (o.node === o.viaAt || o.to === o.viaAt)) {
    const k = o.via + '|' + o.viaAt; queue.set(k, (queue.get(k) || 0) + 1);
  }
  const seen = g.seen || new Set();
  const plan = avoid => {
    const dist = new Map([[e, 0]]), first = new Map(), done = new Set();
    for (;;) {
      let u = -1, du = Infinity;
      for (const [n, d] of dist) if (!done.has(n) && d < du) { du = d; u = n; }
      if (u < 0) return null;
      if (u === g.dest) return first.get(u);
      done.add(u);
      for (const c of sectionsAt(u)) {
        const v = endA(c) === u ? endB(c) : endA(c);
        if (v === u || done.has(v) || (avoid && seen.has(v))) continue;
        // mit Esel tragen zwei: die Wartezeit halbiert sich
        const busy = u === e && c.good && (!c.donkey || c.donkey.good) ? 1 : 0;
        const q = ((queue.get(c.key + '|' + u) || 0) + busy) / (c.donkey ? 2 : 1);
        const nd = du + secTime(c) * (1 + 2 * q) + (c.vacant ? 30 : 0);   // ohne Träger: erst warten
        if (nd < (dist.has(v) ? dist.get(v) : Infinity)) { dist.set(v, nd); first.set(v, u === e ? c.key : first.get(u)); }
      }
    }
  };
  const r = plan(true);
  return r !== null ? r : plan(false);
}
// Muss diese Ware von Flagge e aus über diesen Abschnitt?
function wantsThis(c, e, g) {
  if (g.dest === null) return false;
  if (g.viaDest !== g.dest) g.seen = new Set();                   // neues Ziel: neue Reise
  if (g.viaAt !== e || g.viaDest !== g.dest || !carriers.has(g.via)) { g.via = chooseVia(e, g); g.viaAt = e; g.viaDest = g.dest; }
  return g.via === c.key;
}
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
  if (c.vacant) return;                                 // noch kein Träger da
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
    // mehrere Waren hier? Die mit dem höchsten Rang in der Transportreihenfolge zuerst
    let g = null;
    for (const o of goods) if (o.node === here && !o.taken && (!g || transportRank(o.type) < transportRank(g.type)) && wantsThis(c, here, o)) g = o;
    if (g) {
      const other = here === endA(c) ? endB(c) : endA(c);
      g.taken = true; g.node = null; g.to = other; g.wait = 0; (g.seen || (g.seen = new Set())).add(here);
      c.good = g; c.state = 'carry'; c.target = uOf(c, other); return;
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
