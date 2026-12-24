// Hügelwerk – arbeiter.js
// Alle Figuren außer den Trägern: Arbeiter einstellen (Bürger + Werkzeug), Wege querfeldein,
// Bauarbeiter, Sammler (Holzfäller, Förster, Steinbruch, Fischer), Bauer, Jäger und Geologe.

// ---------- Arbeiter suchen ----------
// Arbeiter für ein fertiges Gebäude: ein freier Bürger aus dem Lager nimmt das passende
// Werkzeug mit und läuft über die Wege zum Haus. Erst wenn er dort ist, beginnt die Arbeit.
const GATHERERS = ['woodcutter', 'forester', 'quarry', 'farm', 'fisher', 'hunter'];
function hireWorker(b) {
  if (b.staffed || b.site || b.coming) return;
  const t = WORKER_TOOL[b.type], fl = flagIdx(b);
  const s = roadDeg[fl] ? nearestStore(fl) : null;
  if (!s) { b.status = 'wartet auf einen Arbeiter – kein Lager über die Wege erreichbar'; return; }
  if (citizens < 1) { b.status = 'wartet auf einen Arbeiter – im Lager ist gerade kein Bürger frei'; return; }
  if (t && !(storeStock[t] > 0)) { b.status = `wartet auf einen Arbeiter – im Lager fehlt das Werkzeug: ${GOODS[t].name}`; return; }
  const path = storeDoorPath(s, fl);
  if (!path) return;
  if (t) storeStock[t]--;
  citizens--;
  path.push(idx(b.x, b.y));                                      // zum Schluss ins Haus
  const wk = { id: nextWalkerId++, kind: 'walker', job: 'worker', bld: b.id, state: 'walk', path, u: 0,
    phase: 0, tool: t, carry: t, shirt: SHIRTS[b.type] || '#8a6a4a' };
  workers.push(wk); b.coming = wk.id; b.tool = t;
  b.status = t ? `ein Arbeiter ist mit ${GOODS[t].name} unterwegs hierher` : 'ein Arbeiter ist unterwegs hierher';
}
// Der Arbeiter ist im Haus angekommen
function startWork(b, t) {
  b.staffed = true; b.coming = 0; b.tool = t; b.status = '';
  if (GATHERERS.includes(b.type)) workers.push({ bld: b.id, kind: b.type, state: 'home', timer: 2, path: null, u: 0, carry: null, phase: 0 });
}

// ---------- Wege der Arbeiter querfeldein ----------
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
  if (BUILDING_TYPES[b.type].military || b.type === 'hq') return b.site ? null : claimArea(b);   // Militär: sein Land
  const start = flagIdx(b), area = new Set([start]);
  walkTo(start, R, i => { area.add(i); return false; });
  for (const n of nbIdx(start)) if (occupied[n] === b.id) area.add(n);   // das eigene Haus gehört dazu (kein Loch)
  for (const n of [...area]) if (occupied[n] === b.id) for (const m of nbIdx(n)) if (occupied[m] === b.id) area.add(m);
  return area;
}

// ---------- Bauarbeiter ----------
const siteReady = b => Object.keys(BUILDING_TYPES[b.type].cost).every(k => (b.site.have[k] || 0) >= BUILDING_TYPES[b.type].cost[k]);
// Bauarbeiter: läuft über die Wege zur Baustelle, baut, und geht danach zurück ins Lager
function updateBuilder(wk, dt) {
  const b = buildings.find(o => o.id === wk.bld);
  if (wk.state === 'toSite' || wk.state === 'wait' || wk.state === 'build') {
    if (!b) { wk.state = 'leave'; return; }                        // Baustelle abgerissen: zurück ins Lager
  }
  if (wk.state === 'toSite') {
    if (walk(wk, dt, false)) wk.state = 'wait';
  } else if (wk.state === 'wait' || wk.state === 'build') {
    if (!siteReady(b)) { wk.state = 'wait'; return; }
    wk.state = 'build'; wk.phase += dt * 9;
    const T = BUILDING_TYPES[b.type], units = Object.values(T.cost).reduce((a, c) => a + c, 0);
    b.site.progress = Math.min(1, b.site.progress + dt / (units * BUILD_TIME_PER_UNIT));
    if (b.site.progress >= 1) { finishBuilding(b); wk.state = 'leave'; }
  } else if (wk.state === 'leave') {
    if (walk(wk, dt, true)) { wk.gone = true; citizens++; }          // zurück im Lager
  }
}

// ---------- Arbeiter laufen und arbeiten ----------
const stepTimeW = (a, b) => 0.8 + 0.3 * Math.abs(heights[a] - heights[b]);
// Arbeiter läuft seinen Weg entlang; true, wenn er angekommen ist
// (vorwärts bis zum Ende – oder nur bis wk.stop, z. B. der Jäger vor dem Tier)
function walk(wk, dt, backwards) {
  const p = wk.path, end = backwards ? 0 : wk.stop !== undefined ? wk.stop : p.length - 1;
  if (wk.u === end) return true;
  const k = backwards ? Math.ceil(wk.u) - 1 : Math.floor(wk.u);
  const step = dt / stepTimeW(p[k], p[k + 1]);
  wk.u = backwards ? Math.max(end, wk.u - step) : Math.min(end, wk.u + step);
  wk.phase += dt * 10;
  return wk.u === end;
}
// Ufer: begehbarer Punkt direkt neben Wasser
// Ufer: ein Landpunkt, an dem direkt sichtbares Wasser beginnt (ein angrenzendes Dreieck ist Wasser)
const isShore = i => heights[i] > WATER_LEVEL && walkable(i) && !occupied[i] && trisAround(...P(i)).includes(WATER) && nbIdx(i).some(n => heights[n] <= WATER_LEVEL);
// Wohin am Ufer steht der Fischer? Mitte der Wasserpunkte daneben (für das Zeichnen)
function waterSide(i) {
  const w = nbIdx(i).filter(n => heights[n] <= WATER_LEVEL);
  if (!w.length) return null;
  const [x, y] = P(i);
  let X = 0, Y = 0;
  for (const n of w) { const [a, b] = P(n); X += px(a, b); Y += py(a, b); }
  return { dx: X / w.length - px(x, y), dy: Y / w.length - py(x, y) };
}
// Sammler: gehen zu einer Fundstelle, arbeiten dort und bringen eine Ware nach Hause
const GATHER = {
  woodcutter: { good: 'log', time: 4, find: i => tree[i] >= 1, take: i => { tree[i] = 0; computeSpots(); effectAtTile('fall', ...P(i), { dir: i % 2 ? 1 : -1, i }); },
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
// Jäger: pirscht sich an ein Wildtier in der Nähe heran (das Tier bleibt dann stehen),
// bleibt zwei Felder davor stehen, spannt den Bogen und schießt, holt dann das erlegte Tier
const HUNT = { aim: 1.4, arrow: 0.45, pickup: 0.9 };              // Sekunden: zielen, Pfeilflug, aufheben
function hunterChoose(wk, b, fl) {
  if (ownGoodsAt(b) >= 6) { b.status = 'wartet: vor der Tür liegt zu viel Ware'; return; }
  const free = new Map(animals.filter(a => !a.hunted && a.t >= 1).map(a => [a.i, a]));
  const path = walkTo(fl, BUILDING_TYPES.hunter.radius, i => free.has(i));
  if (!path) { b.status = 'findet kein Wild in der Nähe'; return; }
  const a = free.get(path[path.length - 1]);
  a.hunted = true; wk.prey = a.id; wk.job = 'hunt';
  wk.path = path; wk.u = 0; wk.goal = path[path.length - 1];
  wk.stop = Math.max(0, path.length - 3);                         // zwei Felder vor dem Tier
  wk.state = 'out'; b.status = 'pirscht sich an das Wild heran';
}
// Die Jagd, Schritt für Schritt (ab dem Moment, in dem er vor dem Tier steht)
function updateHunt(wk, b, dt) {
  const a = animals.find(o => o.id === wk.prey);
  if (wk.state === 'aim') {                                       // Bogen spannen und zielen
    wk.timer -= dt;
    if (wk.timer > 0) return;
    wk.state = 'shoot'; wk.timer = HUNT.arrow; b.status = 'schießt';
  } else if (wk.state === 'shoot') {                              // der Pfeil fliegt
    wk.timer -= dt;
    if (wk.timer > 0) return;
    if (a) a.dead = true;                                         // getroffen: das Tier fällt um
    wk.state = 'fetch'; wk.stop = undefined; b.status = 'holt das erlegte Wild';
  } else if (wk.state === 'fetch') {                              // hinlaufen
    if (!walk(wk, dt, false)) return;
    wk.state = 'pickup'; wk.timer = HUNT.pickup; b.status = 'hebt das Wild auf';
  } else if (wk.state === 'pickup') {                             // aufheben und heimtragen
    wk.timer -= dt; wk.phase += dt * 6;
    if (wk.timer > 0) return;
    if (a) { animals = animals.filter(o => o !== a); animalRespawn.push({ t: 60, near: a.i }); wk.carry = 'meat'; }
    wk.prey = 0; wk.state = 'back'; b.status = 'bringt das Fleisch nach Hause';
  }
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
  } else if (['aim', 'shoot', 'fetch', 'pickup'].includes(wk.state)) {
    updateHunt(wk, b, dt);
  } else if (wk.state === 'out') {
    if (!walk(wk, dt, false)) return;
    if (wk.job === 'hunt') { wk.state = 'aim'; wk.timer = HUNT.aim; b.status = 'spannt den Bogen und zielt'; return; }
    const G = GATHER[wk.kind];
    wk.state = 'work'; wk.timer = G ? G.time : wk.job === 'harvest' ? 3 : 2.5;
    b.status = G ? G.working : wk.job === 'harvest' ? 'erntet Getreide' : wk.job === 'sow' ? 'sät Getreide' : 'pflanzt einen Setzling';
  } else if (wk.state === 'work') {
    wk.timer -= dt; wk.phase += dt * 8;
    if (wk.timer > 0) return;
    reserved.delete(wk.goal);
    if (GATHER[wk.kind]) {
      const G = GATHER[wk.kind];
      if (G.find(wk.goal)) { G.take(wk.goal); wk.carry = G.good; }
    } else if (wk.job === 'harvest') {
      if (crop[wk.goal] >= 1) { crop[wk.goal] = 0; wk.carry = 'grain'; computeSpots(); }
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
  const road = storeDoorPath(s, i);
  if (!road) return;
  const nearMountain = (() => { let n = 0; walkTo(i, GEO_RADIUS, j => { if (mineGround(j)) n++; return false; }); return n; })();
  if (!nearMountain) { toast('In der Nähe dieser Flagge gibt es kein Bergland', false); return; }
  if (citizens < 1) { toast('Im Lager ist gerade kein Bürger frei, der Geologe werden kann', false); return; }
  citizens--;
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
    if (walk(wk, dt, true)) { wk.gone = true; citizens++; }
  }
}
