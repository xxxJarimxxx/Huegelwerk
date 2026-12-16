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
// ---------- Wirtschaft: Felsen ----------
// Felsen liegen in Gruppen, gern am Fuß der Berge. Jeder Felsen enthält 4–8 Steine.
function placeRocks(seed) {
  rock.fill(0);
  const f = makeNoise(seed + 91, 10), patch = field((u, v) => f(u, v));
  let s2 = seed + 5;
  const rnd = () => (s2 = (s2 * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < N; i++) {
    if (!rockGround(i)) continue;
    const nearMountain = trisAround(...P(i)).some(t => t === MOUNTAIN);
    const chance = patch[i] > 0.72 ? 0.4 : nearMountain ? 0.08 : 0.004;
    if (rnd() < chance) rock[i] = 4 + Math.floor(rnd() * 5);
  }
}
const rockGround = i => heights[i] > WATER_LEVEL && walkable(i) && tree[i] === 0 && !occupied[i] && !roadDeg[i];
// Damit man gleich Steine abbauen kann: ein paar Felsen nicht weit vom Hauptlager
function rocksNearHQ(seed) {
  const hq = buildings.find(b => b.type === 'hq');
  if (!hq) return;
  const start = flagIdx(hq), dist = new Map([[start, 0]]);
  let q = [start], near = 0;
  const ring = [];
  while (q.length) {                                     // Punkte im Abstand 3–7 sammeln
    const nq = [];
    for (const c of q) for (const n of nbIdx(c)) {
      if (dist.has(n) || !walkable(n)) continue;
      dist.set(n, dist.get(c) + 1);
      if (dist.get(n) > 7) continue;
      if (rock[n]) near++;
      if (dist.get(n) >= 3 && rockGround(n)) ring.push(n);
      nq.push(n);
    }
    q = nq;
  }
  if (near >= 3 || !ring.length) return;
  let s2 = seed + 13;
  const rnd = () => (s2 = (s2 * 1664525 + 1013904223) >>> 0) / 4294967296;
  const c = ring[Math.floor(rnd() * ring.length)];
  for (const n of [c, ...nbIdx(c)]) if (rockGround(n) && !nbIdx(n).some(m => occupied[m]) && rnd() < 0.75) rock[n] = 4 + Math.floor(rnd() * 5);
}
// ---------- Wirtschaft: Wildtiere ----------
const animalGround = i => heights[i] > WATER_LEVEL && walkable(i) && !occupied[i] && !trisAround(...P(i)).some(t => t === MOUNTAIN || t === SNOW);
let nextAnimalId = 1;
// near: Punkt, in dessen Umgebung (bis 10 Schritte) das Tier auftauchen soll – sonst irgendwo
function spawnAnimal(rnd, near) {
  for (let tries = 0; tries < 200; tries++) {
    let i = Math.floor(rnd() * N);
    if (near !== undefined) {
      const [nx, ny] = P(near), x = nx + Math.floor(rnd() * 21) - 10, y = ny + Math.floor(rnd() * 21) - 10;
      if (!inMap(x, y)) continue;
      i = idx(x, y);
    }
    if (!animalGround(i) || buildings.some(b => Math.abs(b.x - i % MAP_W) + Math.abs(b.y - Math.floor(i / MAP_W)) < 4)) continue;
    animals.push({ id: nextAnimalId++, i, from: i, t: 1, timer: 1 + rnd() * 4, hunted: false, phase: 0 });
    return;
  }
}
function placeAnimals(seed) {
  animals = []; animalRespawn = [];
  let s2 = seed + 501;
  const rnd = () => (s2 = (s2 * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let k = 0; k < ANIMAL_COUNT; k++) spawnAnimal(rnd);
}
// Tiere ziehen langsam umher: alle paar Sekunden ein Schritt zu einem Nachbarpunkt
function updateAnimals(dt) {
  for (const a of animals) {
    if (a.t < 1) { a.t = Math.min(1, a.t + dt / 1.2); a.phase += dt * 9; continue; }
    if (a.hunted) continue;
    a.timer -= dt;
    if (a.timer > 0) continue;
    a.timer = 2 + Math.random() * 5;
    const opts = nbIdx(a.i).filter(n => animalGround(n) && !roadDeg[n] && Math.abs(heights[n] - heights[a.i]) <= 2);
    if (opts.length) { a.from = a.i; a.i = opts[Math.floor(Math.random() * opts.length)]; a.t = 0; }
  }
  for (let k = animalRespawn.length - 1; k >= 0; k--) {          // erlegte Tiere: nach einer Minute wandert ein neues aus der Umgebung zu
    const r = animalRespawn[k];
    r.t -= dt;
    if (r.t <= 0) { animalRespawn.splice(k, 1); spawnAnimal(Math.random, r.near); }
  }
}

// ---------- Wirtschaft: Bodenschätze ----------
// Nur im Bergland (alle 6 Dreiecke rund um den Punkt). Jede Rohstoffart liegt in eigenen Adern.
const mineGround = i => { const a = trisAround(...P(i)); return a.length === 6 && a.every(t => TERRAIN[t].mine); };
function placeOres(seed) {
  ore.fill(0); oreAmt.fill(0);
  const fs = [1, 2, 3, 4].map(k => makeNoise(seed + 300 + k * 17, 9));
  const weight = [0, 1.0, 0.95, 0.82, 0.92];             // Gold ist am seltensten
  let s2 = seed + 77;
  const rnd = () => (s2 = (s2 * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < N; i++) {
    if (!mineGround(i)) continue;
    const [x, y] = P(i), u = x / MAP_W, v = y / MAP_H;
    let best = 0, bestV = 0.6;
    for (let k = 1; k <= 4; k++) { const val = fs[k - 1](u, v) * weight[k]; if (val > bestV) { bestV = val; best = k; } }
    if (best) { const O = ORES[best]; ore[i] = best; oreAmt[i] = O.min + Math.floor(rnd() * (O.max - O.min + 1)); }
  }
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
// Verarbeiter: aus den Zutaten (in) wird nach 'time' Sekunden eine Ware (out). Ohne Zutaten = Brunnen.
const RECIPES = {
  sawmill: { in: { log: 1 },              out: 'board', time: 5, verb: 'sägt Bretter' },
  well:    { in: {},                      out: 'water', time: 8, verb: 'schöpft Wasser' },
  mill:    { in: { grain: 1 },            out: 'flour', time: 6, verb: 'mahlt Mehl' },
  bakery:  { in: { flour: 1, water: 1 },  out: 'bread', time: 7, verb: 'backt Brot' },
  pigfarm: { in: { grain: 1, water: 1 },  out: 'pig',   time: 10, verb: 'zieht Schweine auf' },
  butcher: { in: { pig: 1 },              out: 'meat',  time: 6, verb: 'schlachtet' },
  brewery: { in: { grain: 1, water: 1 },  out: 'beer',  time: 8, verb: 'braut Bier' },
  smelter: { in: { ironore: 1, coal: 1 }, out: 'iron',  time: 8, verb: 'schmilzt Eisen' },
  mint:    { in: { gold: 1, coal: 1 },    out: 'coin',  time: 10, verb: 'prägt Münzen' },
  toolsmith:   { in: { iron: 1, coal: 1 }, out: b => pickTool(), time: 10, verb: 'schmiedet' },
  weaponsmith: { in: { iron: 1, coal: 1 }, out: 'weapon', time: 10, verb: 'schmiedet Waffen' }
};
// Die Schmiede macht zuerst Werkzeug, auf das ein Gebäude wartet; sonst das, von dem es
// gerade am wenigsten gibt (im Lager und unterwegs)
function pickTool() {
  const score = {};
  for (const t of TOOLS) score[t] = storeStock[t] || 0;
  for (const g of goods) if (g.type in score) score[g.type]++;
  for (const b of buildings) if (b.staffed === false && WORKER_TOOL[b.type]) score[WORKER_TOOL[b.type]] -= 10;
  return TOOLS.reduce((a, t) => score[t] < score[a] ? t : a);
}
// Arbeiter für ein fertiges Gebäude: kommt nur, wenn das passende Werkzeug im Lager liegt
const GATHERERS = ['woodcutter', 'forester', 'quarry', 'farm', 'fisher', 'hunter'];
function hireWorker(b) {
  if (b.staffed || b.site) return;
  const t = WORKER_TOOL[b.type], fl = flagIdx(b);
  if (!roadDeg[fl] || !nearestStore(fl)) { b.status = 'wartet auf einen Arbeiter – kein Lager über die Wege erreichbar'; return; }
  if (t) {
    if (!(storeStock[t] > 0)) { b.status = `wartet auf einen Arbeiter – im Lager fehlt das Werkzeug: ${GOODS[t].name}`; return; }
    storeStock[t]--;
  }
  b.staffed = true; b.tool = t; b.status = '';
  if (GATHERERS.includes(b.type)) workers.push({ bld: b.id, kind: b.type, state: 'home', timer: 2, path: null, u: 0, carry: null, phase: 0 });
}
const NEEDS = {};                             // Gebäude: Ware -> wie viele höchstens im Vorrat
for (const k in RECIPES) if (Object.keys(RECIPES[k].in).length) {
  NEEDS[k] = {}; for (const g in RECIPES[k].in) NEEDS[k][g] = 4;
}
// Gemeinsamer Nahrungsverteiler: Brot, Fisch und Fleisch zählen zusammen als „Nahrung“.
// Bergwerke fordern einfach Nahrung an; geliefert wird, wovon im Lager am meisten da ist.
for (const k in BUILDING_TYPES) if (BUILDING_TYPES[k].ore) NEEDS[k] = { food: 3 };
const needKey = type => FOODS.includes(type) ? 'food' : type;
const hasKey = (b, key) => key === 'food' ? FOODS.reduce((a, f) => a + (b.input[f] || 0), 0) : (b.input[key] || 0);
const inboundKey = (b, key) => goods.filter(g => g.dest === flagIdx(b) && needKey(g.type) === key).length;
const storeHas = (s, key) => key === 'food' ? FOODS.some(f => s.stock[f] > 0) : s.stock[key] > 0;
function chooseDest(type, from) {
  let best = null, bestD = Infinity, bestB = null;
  const key = needKey(type);
  for (const pass of ['site', 'use', 'store']) {
    for (const b of buildings) {
      const need = !b.site && NEEDS[b.type] && NEEDS[b.type][key];
      if (pass === 'site' && siteMissing(b, type) <= 0) continue;
      if (pass === 'use' && !(need && hasKey(b, key) + inboundKey(b, key) < need)) continue;
      if (pass === 'store' && !isStore(b)) continue;
      let d = distTo(flagIdx(b)).get(from);
      // Verbraucher gerecht beliefern: wer weniger Vorrat hat, kommt zuerst dran
      // und wer gerade erst etwas bekommen hat, stellt sich kurz hinten an (abwechselnd beliefern)
      if (d !== undefined && pass === 'use') d += 1000 * (hasKey(b, key) + inboundKey(b, key)) / need + 60 * ((b.recent && b.recent[key]) || 0);
      if (d !== undefined && d < bestD) { bestD = d; best = flagIdx(b); bestB = b; }
    }
    if (best !== null) {
      if (pass === 'use') { bestB.recent = bestB.recent || {}; bestB.recent[key] = (bestB.recent[key] || 0) + 1; }
      return best;
    }
  }
  return null;
}
// Ware ist am Ziel angekommen
function deliverGood(g, here) {
  goods = goods.filter(o => o !== g);
  const b = buildings.find(o => o.id === flagOwner[here]);
  if (!b) return;
  if (b.site) b.site.have[g.type] = (b.site.have[g.type] || 0) + 1;
  else if (isStore(b)) b.stock[g.type] = (b.stock[g.type] || 0) + 1;
  else b.input[g.type] = (b.input[g.type] || 0) + 1;
}
// Neue Ware an der Flagge eines Gebäudes ablegen
// Eigene fertige Waren, die noch vor der Tür liegen (durchreisende Waren anderer Gebäude zählen nicht)
const ownGoodsAt = b => { const fl = flagIdx(b); return goods.filter(g => g.from === b.id && g.node === fl).length; };
function produce(b, type) {
  const fl = flagIdx(b);
  goods.push({ id: nextGoodId++, type, from: b.id, node: fl, dest: chooseDest(type, fl), to: null, taken: false, color: GOODS[type].color });
}
let dispatchTimer = 0;
function dispatch() {
  for (const g of goods) {
    if (g.node === null || g.taken) continue;
    // Wer länger an einer Flagge wartet, plant alle 3 Sekunden neu (vielleicht ist ein anderer Weg frei geworden)
    g.wait = (g.wait || 0) + 1;
    if (g.wait % 3 === 0) g.viaAt = null;
    const valid = g.dest !== null && flagOwner[g.dest] && (g.node === g.dest || nextHop(g.node, g.dest) >= 0);
    if (!valid) g.dest = chooseDest(g.type, g.node);
    if (g.dest !== null && g.node === g.dest) deliverGood(g, g.node);
  }
  for (const b of buildings) if (b.site) supplySite(b); else if (b.staffed === false) hireWorker(b); else if (NEEDS[b.type]) supplyNeeds(b);
}
// Verarbeiter und Bergwerke holen sich, was ihnen fehlt, auch aus dem Lager
function supplyNeeds(b) {
  const fl = flagIdx(b), need = NEEDS[b.type];
  if (!roadDeg[fl]) return;
  for (const key in need) {
    if (hasKey(b, key) + inboundKey(b, key) >= need[key]) continue;
    const s = nearestStore(fl, key);
    if (!s) continue;
    // Nahrung: die Sorte nehmen, von der dieses Lager am meisten hat
    const type = key === 'food' ? FOODS.reduce((a, f) => (s.stock[f] || 0) > (s.stock[a] || 0) ? f : a) : key;
    s.stock[type]--;
    goods.push({ id: nextGoodId++, type, node: flagIdx(s), dest: fl, to: null, taken: false, color: GOODS[type].color });
  }
}

// ---------- Baustellen ----------
// Nächstes Lager, das über Wege mit dieser Flagge verbunden ist (optional: mit Vorrat an 'type')
function nearestStore(fl, type) {
  let best = null, bestD = Infinity;
  const dist = distTo(fl);
  for (const s of buildings) {
    if (!isStore(s) || (type && !storeHas(s, type))) continue;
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
// Ufer: begehbarer Punkt direkt neben Wasser
const isShore = i => heights[i] > WATER_LEVEL && walkable(i) && !occupied[i] && nbIdx(i).some(n => heights[n] <= WATER_LEVEL);
// Sammler: gehen zu einer Fundstelle, arbeiten dort und bringen eine Ware nach Hause
const GATHER = {
  woodcutter: { good: 'log', time: 4, find: i => tree[i] >= 1, take: i => { tree[i] = 0; computeSpots(); },
    going: 'geht zu einem Baum', working: 'fällt einen Baum', none: 'findet keine ausgewachsenen Bäume in der Nähe' },
  fisher: { good: 'fish', time: 6, find: i => isShore(i), take: () => {},
    going: 'geht ans Wasser', working: 'angelt', none: 'findet kein Ufer in der Nähe' },
  quarry: { good: 'stone', time: 5, find: i => rock[i] > 0, take: i => { if (--rock[i] === 0) computeSpots(); },
    going: 'geht zu einem Felsen', working: 'schlägt Steine', none: 'findet keine Felsen in der Nähe' }
};
// Bauer: erntet reife Felder; gibt es keins, sät er ein neues Feld in der Nähe des Hofes
const sowable = i => treeGround(i) && tree[i] === 0 && !rock[i] && !crop[i] && !occupied[i] && !roadDeg[i] &&
  !nbIdx(i).some(n => flagOwner[n] || roadDeg[n]);
function farmerChoose(wk, b, fl) {
  const R = BUILDING_TYPES.farm.radius;
  let path = ownGoodsAt(b) < 6 ? walkTo(fl, R, i => crop[i] >= 1 && !reserved.has(i)) : null;
  wk.job = 'harvest';
  if (!path) { path = walkTo(fl, R, i => sowable(i) && !reserved.has(i)); wk.job = 'sow'; }
  if (!path) { b.status = [...cropGrowing].length ? 'wartet, bis das Getreide reif ist' : 'findet keinen freien Platz für Felder'; return; }
  wk.path = path; wk.u = 0; wk.goal = path[path.length - 1]; reserved.add(wk.goal);
  wk.state = 'out'; b.status = wk.job === 'harvest' ? 'geht ernten' : 'geht säen';
}
// Jäger: pirscht sich an ein Wildtier in der Nähe heran (das Tier bleibt dann stehen)
function hunterChoose(wk, b, fl) {
  if (ownGoodsAt(b) >= 6) { b.status = 'wartet: vor der Tür liegt zu viel Ware'; return; }
  const free = new Map(animals.filter(a => !a.hunted && a.t >= 1).map(a => [a.i, a]));
  const path = walkTo(fl, BUILDING_TYPES.hunter.radius, i => free.has(i));
  if (!path) { b.status = 'findet kein Wild in der Nähe'; return; }
  const a = free.get(path[path.length - 1]);
  a.hunted = true; wk.prey = a.id; wk.job = 'hunt';
  wk.path = path; wk.u = 0; wk.goal = path[path.length - 1];
  wk.state = 'out'; b.status = 'geht auf die Jagd';
}
function updateWorker(wk, dt) {
  const b = buildings.find(o => o.id === wk.bld);
  if (!b) return;
  const fl = flagIdx(b);
  if (wk.state === 'home') {
    wk.timer -= dt;
    if (wk.timer > 0) return;
    wk.timer = 3;
    if (wk.kind === 'farm') return farmerChoose(wk, b, fl);
    if (wk.kind === 'hunter') return hunterChoose(wk, b, fl);
    const G = GATHER[wk.kind];
    if (G) {
      if (ownGoodsAt(b) >= 6) { b.status = 'wartet: vor der Tür liegt zu viel Ware'; return; }
      const path = walkTo(fl, BUILDING_TYPES[wk.kind].radius, i => G.find(i) && !reserved.has(i));
      if (!path) { b.status = G.none; return; }
      wk.path = path; wk.u = 0; wk.goal = path[path.length - 1]; reserved.add(wk.goal);
      wk.state = 'out'; b.status = G.going;
    } else {
      const path = walkTo(fl, BUILDING_TYPES.forester.radius, i => tree[i] === 0 && !rock[i] && !crop[i] && treeGround(i) && !reserved.has(i) && !occupied[i] && !roadDeg[i] &&
        !nbIdx(i).some(n => occupied[n] || roadDeg[n]));
      if (!path) { b.status = 'findet keinen freien Platz zum Pflanzen'; return; }
      wk.path = path; wk.u = 0; wk.goal = path[path.length - 1]; reserved.add(wk.goal);
      wk.state = 'out'; b.status = 'geht pflanzen';
    }
  } else if (wk.state === 'out') {
    if (!walk(wk, dt, false)) return;
    const G = GATHER[wk.kind];
    wk.state = 'work'; wk.timer = G ? G.time : wk.job === 'harvest' ? 3 : wk.job === 'hunt' ? 2 : 2.5;
    b.status = G ? G.working : wk.job === 'harvest' ? 'erntet Getreide' : wk.job === 'sow' ? 'sät Getreide' : wk.job === 'hunt' ? 'legt an' : 'pflanzt einen Setzling';
  } else if (wk.state === 'work') {
    wk.timer -= dt; wk.phase += dt * 8;
    if (wk.timer > 0) return;
    reserved.delete(wk.goal);
    if (GATHER[wk.kind]) {
      const G = GATHER[wk.kind];
      if (G.find(wk.goal)) { G.take(wk.goal); wk.carry = G.good; }
    } else if (wk.job === 'harvest') {
      if (crop[wk.goal] >= 1) { crop[wk.goal] = 0; wk.carry = 'grain'; computeSpots(); }
    } else if (wk.job === 'hunt') {
      const a = animals.find(o => o.id === wk.prey);
      if (a) { animals = animals.filter(o => o !== a); animalRespawn.push({ t: 60, near: a.i }); wk.carry = 'meat'; }
    } else if (wk.job === 'sow') {
      if (sowable(wk.goal)) { crop[wk.goal] = 0.02; cropGrowing.add(wk.goal); computeSpots(); }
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
    wk.state = 'home'; wk.timer = GATHER[wk.kind] || wk.kind === 'farm' || wk.kind === 'hunter' ? 2 : 4; b.status = 'ruht sich kurz aus';
  }
}
// Gebäude: Baustellen, Bergwerke und Verarbeiter (Sägewerk, Brunnen, Mühle, Bäckerei)
function updateBuilding(b, dt) {
  if (b.site) {
    const have = Object.values(b.site.have).reduce((a, c) => a + c, 0);
    const need = Object.values(BUILDING_TYPES[b.type].cost).reduce((a, c) => a + c, 0);
    if (roadDeg[flagIdx(b)] && nearestStore(flagIdx(b)))
      b.status = b.site.progress > 0 ? 'wird gebaut' : have < need ? 'wartet auf Baumaterial' : 'wartet auf den Bauarbeiter';
    return;
  }
  if (b.staffed === false) return;                               // ohne Arbeiter steht alles still
  const T = BUILDING_TYPES[b.type];
  if (T.ore) return updateMine(b, T, dt);
  const R = RECIPES[b.type];
  if (!R) return;
  if (b.busy) {
    b.timer -= dt;
    if (b.timer > 0) return;
    if (ownGoodsAt(b) >= 6) { b.status = 'wartet: vor der Tür liegt zu viel Ware'; return; }
    produce(b, b.making || R.out); b.busy = false; b.making = null;
  }
  const missing = Object.keys(R.in).filter(g => (b.input[g] || 0) < R.in[g]);
  if (missing.length) { b.status = 'wartet auf ' + missing.map(g => GOODS[g].name).join(' und '); return; }
  for (const g in R.in) b.input[g] -= R.in[g];
  b.busy = true; b.timer = R.time; b.status = R.verb;
  if (typeof R.out === 'function') { b.making = R.out(b); b.status = `${R.verb} ${GOODS[b.making].name}`; }
}
// Bergwerk: Jede Mahlzeit (Brot, Fisch oder Fleisch) gibt Kraft für eine Ladung Rohstoff
function updateMine(b, T, dt) {
  const i = idx(b.x, b.y);
  if (b.busy) {
    b.timer -= dt;
    if (b.timer > 0) return;
    if (ownGoodsAt(b) >= 6) { b.status = 'wartet: vor der Tür liegt zu viel Ware'; return; }
    produce(b, T.good); b.busy = false;
    if (oreAmt[i] > 0) oreAmt[i]--;
  }
  if (!oreAmt[i]) { b.status = 'erschöpft – hier ist nichts mehr zu holen'; return; }
  const food = FOODS.find(f => (b.input[f] || 0) > 0);
  if (!food) { b.status = 'wartet auf Nahrung (Brot, Fisch oder Fleisch) – ohne Essen arbeiten die Bergleute nicht'; return; }
  b.input[food]--; b.busy = true; b.timer = 8; b.status = `fördert ${GOODS[T.good].name} (noch ${oreAmt[i]} im Berg)`;
}

// ---------- Geologe ----------
// Suchbereich: alle Punkte, die er von der Flagge aus in GEO_RADIUS Schritten erreicht
function geoArea(i) {
  const area = new Set([i]);
  walkTo(i, GEO_RADIUS, j => { area.add(j); return false; });
  return area;
}
// Er geht über die Wege zu einer Flagge, untersucht ringsum bis zu 8 Stellen im Bergland
// und stellt dort Schilder auf. Danach geht er zurück ins Lager.
function sendGeologist(i) {
  if (!isStop(i)) { toast('Tippe auf eine Flagge – am besten am Fuß der Berge', false); return; }
  const s = nearestStore(i);
  if (!s) { toast('Diese Flagge ist über die Wege mit keinem Lager verbunden', false); return; }
  const road = s ? roadPath(flagIdx(s), i) : null;
  if (!road) return;
  const nearMountain = (() => { let n = 0; walkTo(i, GEO_RADIUS, j => { if (mineGround(j)) n++; return false; }); return n; })();
  if (!nearMountain) { toast('In der Nähe dieser Flagge gibt es kein Bergland', false); return; }
  workers.push({ kind: 'geologist', state: 'toSite', road, path: road, u: 0, phase: 0, timer: 0, base: i, left: 8 });
  toast('Ein Geologe ist unterwegs', true);
}
function updateGeologist(wk, dt) {
  if (wk.state === 'toSite') {
    if (walk(wk, dt, false)) { wk.state = 'pick'; wk.path = [wk.base, wk.base]; wk.u = 0; }
  } else if (wk.state === 'pick') {
    const path = wk.left > 0 ? walkTo(wk.base, GEO_RADIUS, j => mineGround(j) && !known[j] && !reserved.has(j) && !occupied[j]) : null;
    if (!path) { wk.state = 'leave'; wk.path = wk.road; wk.u = wk.road.length - 1; return; }
    wk.left--; wk.path = [wk.base, ...path]; wk.u = 0; wk.goal = path[path.length - 1]; reserved.add(wk.goal);
    wk.state = 'out';
  } else if (wk.state === 'out') {
    if (walk(wk, dt, false)) { wk.state = 'work'; wk.timer = 3; }
  } else if (wk.state === 'work') {
    wk.timer -= dt; wk.phase += dt * 8;
    if (wk.timer > 0) return;
    known[wk.goal] = 1; reserved.delete(wk.goal);
    wk.state = 'back';
  } else if (wk.state === 'back') {
    if (walk(wk, dt, true)) { wk.state = 'pick'; wk.path = [wk.base, wk.base]; wk.u = 0; }
  } else if (wk.state === 'leave') {
    if (walk(wk, dt, true)) wk.gone = true;
  }
}
function updateEconomy(dt) {
  updateAnimals(dt);
  for (const i of cropGrowing) {                               // Getreide wächst
    crop[i] = Math.min(1, crop[i] + dt / CROP_GROW_TIME);
    if (crop[i] >= 1) cropGrowing.delete(i);
  }
  for (const i of growing) {                                   // Setzlinge wachsen
    tree[i] = Math.min(1, tree[i] + dt / TREE_GROW_TIME);
    if (tree[i] >= 1) growing.delete(i);
  }
  for (const wk of workers) wk.kind === 'builder' ? updateBuilder(wk, dt) : wk.kind === 'geologist' ? updateGeologist(wk, dt) : updateWorker(wk, dt);
  if (workers.some(wk => wk.gone)) workers = workers.filter(wk => !wk.gone);
  for (const b of buildings) updateBuilding(b, dt);
  dispatchTimer -= dt;
  if (dispatchTimer <= 0) {
    dispatchTimer = 1; dispatch(); updateStock();
    for (const b of buildings) if (b.recent) for (const k in b.recent) b.recent[k] *= 0.95;   // „gerade beliefert“ verblasst langsam
  }
}
// Lageranzeige oben rechts: Summe aller Lagerhäuser
const stockEl = document.getElementById('stock');
function updateStock() {
  const houses = buildings.filter(isStore).length;
  const total = houses ? storeStock : {};
  stockEl.innerHTML = `<h2>Lager${houses ? '' : ' (kein Lagerhaus)'}</h2>` +
    Object.keys(GOODS).filter(k => !GOODS[k].tool && (['log', 'board', 'stone'].includes(k) || total[k])).map(row).join('') +
    `<div class="food"><span>Nahrung gesamt</span><b>${FOODS.reduce((a, f) => a + (total[f] || 0), 0)}</b></div>` +
    (TOOLS.some(t => total[t]) ? `<h3>Werkzeuge</h3><div class="tools">${TOOLS.filter(t => total[t]).map(row).join('')}</div>` : '');
  function row(k) { return `<div><span><i style="background:${GOODS[k].color}"></i>${GOODS[k].name}</span><b>${total[k] || 0}</b></div>`; }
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
  if (isStore(b)) t += b.site ? '' : ': teilt sich den Bestand mit allen anderen Lagern (siehe Lageranzeige)';
  else if (T.ore) t += `: ${b.status || 'wartet'}` + (FOODS.some(f => b.input[f]) ? ` · Vorrat: ${FOODS.filter(f => b.input[f]).map(f => GOODS[f].name).join(', ')}` : '');
  else if (RECIPES[b.type]) {
    const inv = Object.keys(RECIPES[b.type].in).map(g => `${b.input[g] || 0} ${GOODS[g].name}`);
    t += ': ' + (inv.length ? `Vorrat ${inv.join(', ')} · ` : '') + (b.status || 'fängt gleich an');
  }
  else t += ': ' + (b.status || 'ruht sich kurz aus');
  if (!roadDeg[flagIdx(b)]) t += ' – nicht an einen Weg angeschlossen!';
  return t;
}
