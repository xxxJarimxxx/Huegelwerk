// Hügelwerk – wirtschaft.js
// Bäume, Arbeiter (Holzfäller, Förster), Sägewerk, Warenverteilung und Lageranzeige.

// ---------- Wirtschaft: Bäume ----------
function placeTrees(seed) {
  tree.fill(0); growing.clear();
  const f1 = makeNoise(seed + 71, 8), f2 = makeNoise(seed + 77, 21);
  const forest = field((u, v) => f1(u, v) * 0.7 + f2(u, v) * 0.3);
  let s2 = seed;
  const rnd = () => (s2 = (s2 * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < N; i++) {
    if (!treeGround(i)) continue;
    const chance = forest[i] > 0.56 ? 0.7 : 0.03;      // Wälder und einzelne Bäume
    if (rnd() < chance) tree[i] = 1;
  }
}
// Darf hier ein Baum wachsen? Nur auf Wiese und Steppe, nicht am Wasser
function treeGround(i) {
  if (heights[i] <= WATER_LEVEL + 0) return false;
  const around = trisAround(...P(i));
  return around.length === 6 && around.every(t => t === MEADOW || t === STEPPE);
}
// Leichte Größenunterschiede je Baum (immer gleich für denselben Punkt)
const treeVar = i => 0.85 + ((i * 2654435761) >>> 0) % 1000 / 1000 * 0.35;

// ---------- Wirtschaft: Wege der Arbeiter querfeldein ----------
// Breitensuche von 'start' aus bis höchstens 'maxD' Schritte; liefert den Weg zum
// ersten Punkt, für den goal(i) zutrifft (ohne den Startpunkt).
function walkTo(start, maxD, goal) {
  const prev = new Map([[start, -1]]);
  let q = [start];
  for (let d = 0; d < maxD && q.length; d++) {
    const nq = [];
    for (const cur of q) for (const n of nbIdx(cur)) {
      if (prev.has(n) || !walkable(n) || Math.abs(heights[cur] - heights[n]) > 3) continue;
      if (occupied[n] && !flagOwner[n]) continue;            // nicht durch Häuser laufen
      prev.set(n, cur);
      if (goal(n)) { const path = []; for (let c = n; c !== -1; c = prev.get(c)) path.push(c); return path.reverse(); }
      nq.push(n);
    }
    q = nq;
  }
  return null;
}
// Arbeitsbereich: alle Punkte, die der Arbeiter von seiner Tür aus erreichen kann
// (dieselbe Suche wie beim echten Losgehen, nur ohne Ziel)
function workArea(b) {
  const R = BUILDING_TYPES[b.type].radius;
  if (!R) return null;
  const start = flagIdx(b), area = new Set([start]);
  walkTo(start, R, i => { area.add(i); return false; });
  for (const n of nbIdx(start)) if (occupied[n] === b.id) area.add(n);   // das eigene Haus gehört dazu (kein Loch)
  for (const n of [...area]) if (occupied[n] === b.id) for (const m of nbIdx(n)) if (occupied[m] === b.id) area.add(m);
  return area;
}

// ---------- Wirtschaft: Waren verteilen ----------
const flagIdx = b => idx(...flagOf(b.x, b.y));
const inbound = (b, type) => goods.filter(g => g.dest === flagIdx(b) && g.type === type).length;
const isStore = b => (b.type === 'storehouse' || b.type === 'hq') && !b.site;
// Wie viele Stück dieser Ware fehlen der Baustelle noch (geliefert + unterwegs abgezogen)?
const siteMissing = (b, type) => b.site ? (BUILDING_TYPES[b.type].cost[type] || 0) - (b.site.have[type] || 0) - inbound(b, type) : 0;
// Wer nimmt diese Ware? Zuerst Baustellen, dann Verarbeiter, die noch Platz haben, sonst das nächste Lager.
const NEEDS = { sawmill: { log: 4 } };       // Gebäude: Ware -> wie viele höchstens im Vorrat
function chooseDest(type, from) {
  let best = null, bestD = Infinity;
  for (const pass of ['site', 'use', 'store']) {
    for (const b of buildings) {
      const need = !b.site && NEEDS[b.type] && NEEDS[b.type][type];
      if (pass === 'site' && siteMissing(b, type) <= 0) continue;
      if (pass === 'use' && !(need && (b.input[type] || 0) + inbound(b, type) < need)) continue;
      if (pass === 'store' && !isStore(b)) continue;
      const d = distTo(flagIdx(b)).get(from);
      if (d !== undefined && d < bestD) { bestD = d; best = flagIdx(b); }
    }
    if (best !== null) return best;
  }
  return null;
}
// Ware ist am Ziel angekommen
function deliverGood(g, here) {
  goods = goods.filter(o => o !== g);
  const b = buildings.find(o => o.id === flagOwner[here]);
  if (g.type === 'test') {
    delivered++;
    toast(`Testware angekommen${b ? ' im ' + BUILDING_TYPES[b.type].name : ''} (insgesamt ${delivered})`, true);
    return;
  }
  if (!b) return;
  if (b.site) b.site.have[g.type] = (b.site.have[g.type] || 0) + 1;
  else if (isStore(b)) b.stock[g.type] = (b.stock[g.type] || 0) + 1;
  else b.input[g.type] = (b.input[g.type] || 0) + 1;
}
// Neue Ware an der Flagge eines Gebäudes ablegen
const goodsAt = node => goods.filter(g => g.node === node).length;
function produce(b, type) {
  const fl = flagIdx(b);
  goods.push({ id: nextGoodId++, type, node: fl, dest: chooseDest(type, fl), to: null, taken: false, color: GOODS[type].color });
}
let dispatchTimer = 0;
function dispatch() {
  for (const g of goods) {
    if (g.node === null || g.taken || g.type === 'test') continue;
    const valid = g.dest !== null && flagOwner[g.dest] && (g.node === g.dest || nextHop(g.node, g.dest) >= 0);
    if (!valid) g.dest = chooseDest(g.type, g.node);
    if (g.dest !== null && g.node === g.dest) deliverGood(g, g.node);
  }
  for (const b of buildings) if (b.site) supplySite(b);
}

// ---------- Baustellen ----------
// Nächstes Lager, das über Wege mit dieser Flagge verbunden ist (optional: mit Vorrat an 'type')
function nearestStore(fl, type) {
  let best = null, bestD = Infinity;
  const dist = distTo(fl);
  for (const s of buildings) {
    if (!isStore(s) || (type && !(s.stock[type] > 0))) continue;
    const d = dist.get(flagIdx(s));
    if (d !== undefined && d < bestD) { bestD = d; best = s; }
  }
  return best;
}
// Punkte entlang der Wege von 'from' nach 'to' (für den Bauarbeiter)
function roadPath(from, to) {
  const dist = distTo(to);
  if (!dist.has(from)) return null;
  const path = [from];
  for (let cur = from; cur !== to;) {
    cur = nbIdx(cur).find(n => hasEdge(cur, n) && dist.get(n) === dist.get(cur) - 1);
    path.push(cur);
  }
  return path;
}
// Baustelle: fehlendes Material aus dem Lager anfordern und einen Bauarbeiter schicken
function supplySite(b) {
  const fl = flagIdx(b), T = BUILDING_TYPES[b.type];
  if (!roadDeg[fl]) { b.status = 'nicht an einen Weg angeschlossen – bitte einen Weg zum Lager bauen'; return; }
  if (!nearestStore(fl)) { b.status = 'kein Lager über die Wege erreichbar'; return; }
  for (const type in T.cost) {
    for (let n = 0; n < 2 && siteMissing(b, type) > 0; n++) {   // höchstens 2 Stück je Sekunde anfordern
      const s = nearestStore(fl, type);
      if (!s) break;
      s.stock[type]--;
      goods.push({ id: nextGoodId++, type, node: flagIdx(s), dest: fl, to: null, taken: false, color: GOODS[type].color });
    }
  }
  if (!b.site.builder) {
    const s = nearestStore(fl), path = roadPath(flagIdx(s), fl);
    if (path) {
      path.push(idx(b.x, b.y));                                    // zum Schluss auf den Bauplatz
      workers.push({ bld: b.id, kind: 'builder', state: 'toSite', path, u: 0, phase: 0, timer: 0 });
      b.site.builder = true;
    }
  }
}
const siteReady = b => Object.keys(BUILDING_TYPES[b.type].cost).every(k => (b.site.have[k] || 0) >= BUILDING_TYPES[b.type].cost[k]);
// Bauarbeiter: läuft über die Wege zur Baustelle, baut, und geht danach zurück ins Lager
function updateBuilder(wk, dt) {
  const b = buildings.find(o => o.id === wk.bld);
  if (wk.state === 'toSite') {
    if (!b) { wk.gone = true; return; }
    if (walk(wk, dt, false)) wk.state = 'wait';
  } else if (wk.state === 'wait' || wk.state === 'build') {
    if (!b) { wk.gone = true; return; }
    if (!siteReady(b)) { wk.state = 'wait'; return; }
    wk.state = 'build'; wk.phase += dt * 9;
    const T = BUILDING_TYPES[b.type], units = Object.values(T.cost).reduce((a, c) => a + c, 0);
    b.site.progress = Math.min(1, b.site.progress + dt / (units * BUILD_TIME_PER_UNIT));
    if (b.site.progress >= 1) { finishBuilding(b); wk.state = 'leave'; }
  } else if (wk.state === 'leave') {
    if (walk(wk, dt, true)) wk.gone = true;                          // zurück im Lager
  }
}

// ---------- Wirtschaft: Arbeiter und Gebäude ----------
const stepTimeW = (a, b) => 0.8 + 0.3 * Math.abs(heights[a] - heights[b]);
// Arbeiter läuft seinen Weg entlang; true, wenn er angekommen ist
function walk(wk, dt, backwards) {
  const p = wk.path, end = backwards ? 0 : p.length - 1;
  if (wk.u === end) return true;
  const k = backwards ? Math.ceil(wk.u) - 1 : Math.floor(wk.u);
  const step = dt / stepTimeW(p[k], p[k + 1]);
  wk.u = backwards ? Math.max(end, wk.u - step) : Math.min(end, wk.u + step);
  wk.phase += dt * 10;
  return wk.u === end;
}
function updateWorker(wk, dt) {
  const b = buildings.find(o => o.id === wk.bld);
  if (!b) return;
  const fl = flagIdx(b);
  if (wk.state === 'home') {
    wk.timer -= dt;
    if (wk.timer > 0) return;
    wk.timer = 3;
    if (wk.kind === 'woodcutter') {
      if (goodsAt(fl) >= 6) { b.status = 'wartet: vor der Tür liegen zu viele Stämme'; return; }
      const path = walkTo(fl, BUILDING_TYPES.woodcutter.radius, i => tree[i] >= 1 && !reserved.has(i));
      if (!path) { b.status = 'findet keine ausgewachsenen Bäume in der Nähe'; return; }
      wk.path = path; wk.u = 0; wk.goal = path[path.length - 1]; reserved.add(wk.goal);
      wk.state = 'out'; b.status = 'geht zu einem Baum';
    } else {
      const path = walkTo(fl, BUILDING_TYPES.forester.radius, i => tree[i] === 0 && treeGround(i) && !reserved.has(i) && !occupied[i] && !roadDeg[i] &&
        !nbIdx(i).some(n => occupied[n] || roadDeg[n]));
      if (!path) { b.status = 'findet keinen freien Platz zum Pflanzen'; return; }
      wk.path = path; wk.u = 0; wk.goal = path[path.length - 1]; reserved.add(wk.goal);
      wk.state = 'out'; b.status = 'geht pflanzen';
    }
  } else if (wk.state === 'out') {
    if (!walk(wk, dt, false)) return;
    wk.state = 'work'; wk.timer = wk.kind === 'woodcutter' ? 4 : 2.5;
    b.status = wk.kind === 'woodcutter' ? 'fällt einen Baum' : 'pflanzt einen Setzling';
  } else if (wk.state === 'work') {
    wk.timer -= dt; wk.phase += dt * 8;
    if (wk.timer > 0) return;
    reserved.delete(wk.goal);
    if (wk.kind === 'woodcutter') {
      if (tree[wk.goal] >= 1) { tree[wk.goal] = 0; wk.carry = 'log'; computeSpots(); }
    } else if (tree[wk.goal] === 0 && !occupied[wk.goal] && !roadDeg[wk.goal]) {
      tree[wk.goal] = 0.02; growing.add(wk.goal); computeSpots();
    }
    wk.state = 'back'; b.status = 'geht zurück';
  } else if (wk.state === 'back') {
    if (!walk(wk, dt, true)) return;
    wk.state = 'inside'; wk.timer = 1.5;
  } else if (wk.state === 'inside') {
    wk.timer -= dt;
    if (wk.timer > 0) return;
    if (wk.carry) { produce(b, wk.carry); wk.carry = null; }
    wk.state = 'home'; wk.timer = wk.kind === 'woodcutter' ? 2 : 4; b.status = 'ruht sich kurz aus';
  }
}
// Sägewerk: macht aus einem Baumstamm ein Brett
function updateBuilding(b, dt) {
  if (b.site) {
    const have = Object.values(b.site.have).reduce((a, c) => a + c, 0);
    const need = Object.values(BUILDING_TYPES[b.type].cost).reduce((a, c) => a + c, 0);
    if (roadDeg[flagIdx(b)] && nearestStore(flagIdx(b)))
      b.status = b.site.progress > 0 ? 'wird gebaut' : have < need ? 'wartet auf Baumaterial' : 'wartet auf den Bauarbeiter';
    return;
  }
  if (b.type !== 'sawmill') return;
  if (b.busy) {
    b.timer -= dt;
    if (b.timer > 0) return;
    if (goodsAt(flagIdx(b)) >= 6) { b.status = 'wartet: vor der Tür liegen zu viele Bretter'; return; }
    produce(b, 'board'); b.busy = false;
  }
  if ((b.input.log || 0) > 0) { b.input.log--; b.busy = true; b.timer = 5; b.status = 'sägt Bretter'; }
  else b.status = 'wartet auf Baumstämme';
}
function updateEconomy(dt) {
  for (const i of growing) {                                   // Setzlinge wachsen
    tree[i] = Math.min(1, tree[i] + dt / TREE_GROW_TIME);
    if (tree[i] >= 1) growing.delete(i);
  }
  for (const wk of workers) wk.kind === 'builder' ? updateBuilder(wk, dt) : updateWorker(wk, dt);
  if (workers.some(wk => wk.gone)) workers = workers.filter(wk => !wk.gone);
  for (const b of buildings) updateBuilding(b, dt);
  dispatchTimer -= dt;
  if (dispatchTimer <= 0) { dispatchTimer = 1; dispatch(); updateStock(); }
}
// Lageranzeige oben rechts: Summe aller Lagerhäuser
const stockEl = document.getElementById('stock');
function updateStock() {
  const total = {};
  for (const b of buildings) if (isStore(b)) for (const k in b.stock) total[k] = (total[k] || 0) + b.stock[k];
  const houses = buildings.filter(isStore).length;
  stockEl.innerHTML = `<h2>Lager${houses ? '' : ' (kein Lagerhaus)'}</h2>` +
    ['log', 'board', 'stone'].map(k => `<div><span><i style="background:${GOODS[k].color}"></i>${GOODS[k].name}</span><b>${total[k] || 0}</b></div>`).join('') +
    (delivered ? `<div><span><i style="background:${GOODS.test.color}"></i>Testwaren</span><b>${delivered}</b></div>` : '');
}
// Infotext zu einem Gebäude (bei Tipp im Modus „Nur ansehen“)
function buildingInfo(b) {
  const T = BUILDING_TYPES[b.type];
  let t = T.name;
  if (b.site) {
    const parts = Object.keys(T.cost).map(k => `${GOODS[k].name} ${b.site.have[k] || 0}/${T.cost[k]}`);
    t = `Baustelle ${T.name}: ${parts.join(', ')} · ${b.status}` + (b.site.progress > 0 ? ` (${Math.round(b.site.progress * 100)} %)` : '');
    return t;
  }
  if (isStore(b)) t += ': ' + (Object.keys(b.stock).map(k => `${b.stock[k]} ${GOODS[k].name}`).join(', ') || 'noch leer');
  else if (b.type === 'sawmill') t += `: ${b.input.log || 0} Stämme im Vorrat, ${b.status}`;
  else t += ': ' + (b.status || 'ruht sich kurz aus');
  if (!roadDeg[flagIdx(b)]) t += ' – nicht an einen Weg angeschlossen!';
  return t;
}
