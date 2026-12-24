// Hügelwerk – wirtschaft.js
// Waren und Rezepte, Verteilung an Verbraucher und Lager, Baustellen beliefern,
// Gebäude arbeiten lassen, Spieltakt der Wirtschaft, Lageranzeige und Gebäude-Infotext.

// ---------- Waren verteilen ----------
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
  donkeyfarm: { in: { grain: 1, water: 1 }, out: 'donkey', time: 20, verb: 'züchtet Esel' },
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
const NEEDS = {};                             // Gebäude: Ware -> wie viele höchstens im Vorrat
for (const k in RECIPES) if (Object.keys(RECIPES[k].in).length) {
  NEEDS[k] = {}; for (const g in RECIPES[k].in) NEEDS[k][g] = 4;
}
// Gemeinsamer Nahrungsverteiler: Brot, Fisch und Fleisch zählen zusammen als „Nahrung“.
// Bergwerke fordern einfach Nahrung an; geliefert wird, wovon im Lager am meisten da ist.
for (const k in BUILDING_TYPES) if (BUILDING_TYPES[k].ore) NEEDS[k] = { food: 3 };
const needKey = type => FOODS.includes(type) ? 'food' : type;
const hasKey = (b, key) => key === 'food' ? FOODS.reduce((a, f) => a + (b.input[f] || 0), 0) : (b.input[key] || 0);
const inboundKey = (b, key) => goods.filter(g => g.dest === flagIdx(b) && (g.type === key || (key === 'food' && FOODS.includes(g.type)))).length;
const storeHas = (s, key) => key === 'food' ? FOODS.some(f => s.stock[f] > 0) : s.stock[key] > 0;

// ---------- Verteilung einstellen (Abend 11) ----------
// Wenn mehrere Gebäudearten dieselbe Ware brauchen (z. B. Getreide: Mühle, Schweinezucht, Brauerei),
// legt ein Regler 0–10 fest, wie viel jede Art davon bekommt. 0 = bekommt nichts, 10 = am meisten.
// Je höher der Wert, desto größer der Vorrat, den das Gebäude anlegen darf, und desto öfter ist es dran.
const DIST_DEFAULT = 5;
const DIST_GROUPS = {};                       // Ware -> Gebäudearten, die sie brauchen (nur wenn mehrere)
for (const t in NEEDS) for (const key in NEEDS[t]) (DIST_GROUPS[key] = DIST_GROUPS[key] || []).push(t);
for (const key in DIST_GROUPS) if (DIST_GROUPS[key].length < 2) delete DIST_GROUPS[key];
let distWeights = {};                         // Ware -> { Gebäudeart: 0–10 } (fehlt = DIST_DEFAULT)
const distW = (key, type) => distWeights[key] && distWeights[key][type] !== undefined ? distWeights[key][type] : DIST_DEFAULT;
// Wie viele Stück darf das Gebäude höchstens im Vorrat haben (inkl. unterwegs)?
function needCap(b, key) {
  if (BUILDING_TYPES[b.type].military && !canTrain(b)) return 0;   // Militär: nur Training braucht Essen und Bier
  const w = distW(key, b.type);
  return w <= 0 ? 0 : Math.max(1, Math.round(NEEDS[b.type][key] * w / DIST_DEFAULT));
}
// Wer ist als Nächstes dran? Kleiner = eher. Wenig Vorrat und lange nichts bekommen zählt;
// ein hoher Regler macht das „gerade bekommen“ weniger schlimm, so kommt das Gebäude öfter dran.
const distScore = (b, key) => (hasKey(b, key) + inboundKey(b, key)) / needCap(b, key) +
  ((b.recent && b.recent[key]) || 0) * DIST_DEFAULT / (4 * distW(key, b.type));
const markRecent = (b, key) => { b.recent = b.recent || {}; b.recent[key] = (b.recent[key] || 0) + 1; };

// ---------- Transportreihenfolge (Abend 11) ----------
// Liegen an einer Flagge mehrere Waren, nimmt der Träger die, die in der Liste weiter oben steht.
// Alle Werkzeuge zählen als eine Gruppe.
const TRANSPORT_DEFAULT = ['board', 'stone', 'log', 'bread', 'fish', 'meat', 'grain', 'flour', 'water', 'pig',
  'coal', 'ironore', 'gold', 'iron', 'tools', 'coin', 'weapon', 'beer', 'donkey'];
let transportOrder = TRANSPORT_DEFAULT.slice();
const transportKey = type => GOODS[type] && GOODS[type].tool ? 'tools' : type;
function transportRank(type) { const r = transportOrder.indexOf(transportKey(type)); return r < 0 ? 99 : r; }

function chooseDest(type, from) {
  let best = null, bestD = Infinity, bestB = null, bestKey = null;
  const nk = needKey(type);
  for (const pass of ['site', 'use', 'store']) {
    for (const b of buildings) {
      // Bergwerke wollen „Nahrung“ (irgendeine), das Militär gezielt Brot und Fleisch
      const N = !b.site && NEEDS[b.type], key = N && !N[nk] && N[type] ? type : nk;
      const need = N && N[key];
      if (pass === 'site' && siteMissing(b, type) <= 0) continue;
      if (pass === 'use' && !(need && hasKey(b, key) + inboundKey(b, key) < needCap(b, key))) continue;
      if (pass === 'store' && !isStore(b)) continue;
      let d = distTo(flagIdx(b)).get(from);
      // Verbraucher nach den Reglern beliefern: wer wenig Vorrat hat und lange nichts bekommen hat,
      // kommt zuerst dran (siehe distScore); der Weg zählt nur wenig
      if (d !== undefined && pass === 'use') d += 1000 * distScore(b, key);
      if (d !== undefined && d < bestD) { bestD = d; best = flagIdx(b); bestB = b; bestKey = key; }
    }
    if (best !== null) {
      if (pass === 'use') markRecent(bestB, bestKey);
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
  made[ME][type] = (made[ME][type] || 0) + 1;                   // für die Statistik
  goods.push({ id: nextGoodId++, type, from: b.id, node: fl, dest: chooseDest(type, fl), to: null, taken: false, color: GOODS[type].color });
}
let dispatchTimer = 0;
function dispatch() {
  for (const g of goods) {
    if (g.node === null || g.taken) continue;
    // Wer länger an einer Flagge wartet, plant alle 3 Sekunden neu (vielleicht ist ein anderer Weg frei geworden)
    g.wait = (g.wait || 0) + 1;
    if (g.wait % 3 === 0) g.viaAt = null;
    const valid = g.dest !== null && flagOwner[g.dest] && distTo(g.dest).has(g.node);
    if (!valid) g.dest = chooseDest(g.type, g.node);
    if (g.dest !== null && g.node === g.dest) deliverGood(g, g.node);
  }
  hireCarriers();                                                // zuerst die Wege besetzen, sonst kommt nichts an
  hireDonkeys();                                                 // Hauptstraßen bekommen einen Esel dazu
  planSoldiers();                                                // Lage bestimmen, Soldaten nach vorne rücken lassen
  hireSoldiers();                                                // freie Plätze in Militärgebäuden füllen
  const wants = [];
  for (const b of buildings) if (b.site) supplySite(b); else if (b.staffed === false) hireWorker(b); else if (NEEDS[b.type]) wants.push(b);
  supplyNeeds(wants);
}
// Verarbeiter und Bergwerke holen sich, was ihnen fehlt, auch aus dem Lager. Je Sekunde ein Stück
// pro Gebäude und Ware – der Reihe nach, wie die Regler der Verteilung es wollen (wer dran ist, zuerst).
function supplyNeeds(list) {
  const asks = [];
  for (const b of list) {
    if (!roadDeg[flagIdx(b)]) continue;
    for (const key in NEEDS[b.type]) if (hasKey(b, key) + inboundKey(b, key) < needCap(b, key)) asks.push({ b, key, s: distScore(b, key) });
  }
  asks.sort((p, q) => p.s - q.s);
  for (const { b, key } of asks) {
    const fl = flagIdx(b), s = nearestStore(fl, key);
    if (!s) continue;
    // Nahrung: die Sorte nehmen, von der dieses Lager am meisten hat
    const type = key === 'food' ? FOODS.reduce((a, f) => (s.stock[f] || 0) > (s.stock[a] || 0) ? f : a) : key;
    s.stock[type]--; markRecent(b, key);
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
  if (!b.site.builder && citizens >= 1) {
    const s = nearestStore(fl), path = storeDoorPath(s, fl);
    if (path) {
      citizens--;
      path.push(idx(b.x, b.y));                                    // zum Schluss auf den Bauplatz
      workers.push({ bld: b.id, kind: 'builder', state: 'toSite', path, u: 0, phase: 0, timer: 0 });
      b.site.builder = true;
    }
  }
}
// ---------- Gebäude arbeiten ----------
// Gebäude: Baustellen, Bergwerke und Verarbeiter (Sägewerk, Brunnen, Mühle, Bäckerei)
function updateBuilding(b, dt) {
  if (b.site) {
    const have = Object.values(b.site.have).reduce((a, c) => a + c, 0);
    const need = Object.values(BUILDING_TYPES[b.type].cost).reduce((a, c) => a + c, 0);
    if (roadDeg[flagIdx(b)] && nearestStore(flagIdx(b)))
      b.status = b.site.progress > 0 ? 'wird gebaut' : have < need ? 'wartet auf Baumaterial' : b.site.builder ? 'der Bauarbeiter ist unterwegs' : citizens < 1 ? 'wartet auf einen Bauarbeiter – kein Bürger frei' : 'wartet auf den Bauarbeiter';
    return;
  }
  if (b.staffed === false) return;                               // ohne Arbeiter steht alles still
  const T = BUILDING_TYPES[b.type];
  if (T.ore) return updateMine(b, T, dt);
  if (T.military) return updateTraining(b, dt);                  // Abend 14: Soldaten trainieren
  if (b.type === 'armory') return updateArmory(b, dt);           // Abend 14: Rekruten ausrüsten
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

// ---------- Spieltakt der Wirtschaft ----------
// Ein Spieltakt: erst die Welt (Tiere, Felder, Bäume), dann deine Wirtschaft, dann die des Gegners
// mit genau denselben Regeln (seine Träger laufen hier mit; deine bewegt die Spielschleife).
function updateEconomy(dt) {
  playTime += dt;
  recordStats();
  updateWorld(dt);
  realmEconomy(dt);
  if (realms[2] && realms[2].buildings.length) withRealm(2, () => {
    for (const c of carriers.values()) { updateCarrier(c, dt); if (c.donkey) updateCarrier(c.donkey, dt); }
    realmEconomy(dt);
    updateAI(dt);                                                 // der Computergegner entscheidet, was er baut
  });
}
function updateWorld(dt) {
  updateAnimals(dt);
  for (const i of cropGrowing) {                               // Getreide wächst
    crop[i] = Math.min(1, crop[i] + dt / CROP_GROW_TIME);
    if (crop[i] >= 1) cropGrowing.delete(i);
  }
  for (const i of growing) {                                   // Setzlinge wachsen
    tree[i] = Math.min(1, tree[i] + dt / TREE_GROW_TIME);
    if (tree[i] >= 1) growing.delete(i);
  }
}
// Wirtschaft des aktuellen Reiches
function realmEconomy(dt) {
  updateCitizens(dt);
  for (const wk of workers) wk.kind === 'builder' ? updateBuilder(wk, dt) : wk.kind === 'geologist' ? updateGeologist(wk, dt) :
    wk.kind === 'walker' ? updateWalker(wk, dt) : wk.kind === 'attacker' ? updateAttacker(wk, dt) : updateWorker(wk, dt);
  if (workers.some(wk => wk.gone)) workers = workers.filter(wk => !wk.gone);
  for (const b of buildings) updateBuilding(b, dt);
  dispatchTimer -= dt;
  if (dispatchTimer <= 0) {
    dispatchTimer = 1; updateTraffic(); dispatch(); updateStock();
    for (const b of buildings) if (b.recent) for (const k in b.recent) b.recent[k] *= 0.95;   // „gerade beliefert“ verblasst langsam
  }
}
// Lageranzeige oben rechts: Summe aller Lagerhäuser
const stockEl = document.getElementById('stock');
// Die Lageranzeige lässt sich einklappen (Tipp auf die Überschrift). Auf dem Handy startet sie
// zugeklappt; zugeklappt zeigt sie nur Bretter, Steine und Nahrung in einer Zeile.
let stockOpen = null;                                            // null = beim ersten Zeichnen nach Bildschirmgröße wählen
let stockTab = 'goods';                                          // Reiter: 'goods' Waren, 'people' Leute (Berufsübersicht)
stockEl.addEventListener('click', e => {
  const tab = e.target.closest('[data-tab]');
  if (tab) { stockTab = tab.dataset.tab; updateStock(); return; }
  const pl = e.target.closest('[data-plan]');                    // Soldaten-Plan: wie voll je Lage
  if (pl) { setSoldierPlan(pl.dataset.plan, +pl.dataset.level); updateStock(); return; }
  if (!e.target.closest('.stock-toggle')) return;
  stockOpen = !stockOpen; updateStock();
});
function updateStock() {
  if (ME !== 1) return;                                          // die Anzeige zeigt nur dein Lager
  if (stockOpen === null) stockOpen = !smallScreen();
  const houses = buildings.filter(isStore).length;
  const total = houses ? storeStock : {};
  const food = FOODS.reduce((a, f) => a + (total[f] || 0), 0);
  const head = `<button type="button" class="stock-toggle" aria-expanded="${stockOpen}" aria-controls="stock">` +
    `<span>Lager${houses ? '' : ' (kein Lagerhaus)'}</span><b aria-hidden="true">▼</b></button>`;
  stockEl.classList.toggle('closed', !stockOpen);
  if (!stockOpen) {
    stockEl.innerHTML = head + `<p class="stock-sum">${row2('board')} · ${row2('stone')} · <span>Nahrung ${food}</span> · <span>Bürger ${citizens}</span></p>`;
    return;
  }
  const tabs = `<div class="stock-tabs" role="tablist">` + [['goods', 'Waren'], ['people', 'Leute'], ['army', 'Soldaten']].map(([k, n]) =>
    `<button type="button" role="tab" data-tab="${k}" aria-selected="${stockTab === k}">${n}</button>`).join('') + `</div>`;
  if (stockTab === 'people') { stockEl.innerHTML = head + tabs + peopleHTML(); return; }
  if (stockTab === 'army') { stockEl.innerHTML = head + tabs + soldiersHTML(); return; }
  stockEl.innerHTML = head + tabs +
    Object.keys(GOODS).filter(k => !GOODS[k].tool && (['log', 'board', 'stone'].includes(k) || total[k])).map(row).join('') +
    `<div class="food"><span>Nahrung gesamt</span><b>${food}</b></div>` +
    (TOOLS.some(t => total[t]) ? `<h3>Werkzeuge</h3><div class="tools">${TOOLS.filter(t => total[t]).map(row).join('')}</div>` : '');
  function row(k) { return `<div><span>${goodIconHTML(k)}${GOODS[k].name}</span><b>${total[k] || 0}</b></div>`; }
  function row2(k) { return `<span>${GOODS[k].name} ${total[k] || 0}</span>`; }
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
  else if (T.military) {
    const n = RANKS.map((R, r) => [R, (b.soldiers || []).filter(x => x === r).length]).filter(([, c]) => c);
    t += ': ' + b.status + (n.length ? ' · ' + n.map(([R, c]) => `${c} ${c === 1 ? R.name : R.plural}`).join(', ') : '');
    if (b.zone) t += ` · Lage: ${ZONES[b.zone].icon} ${ZONES[b.zone].name} (${ZONES[b.zone].hint}), soll ${wantedSoldiers(b)} von ${T.soldiers} haben`;
  }
  else if (T.ore) t += `: ${b.status || 'wartet'}` + (FOODS.some(f => b.input[f]) ? ` · Vorrat: ${FOODS.filter(f => b.input[f]).map(f => GOODS[f].name).join(', ')}` : '');
  else if (RECIPES[b.type]) {
    const inv = Object.keys(RECIPES[b.type].in).map(g => `${b.input[g] || 0} ${GOODS[g].name}`);
    t += ': ' + (inv.length ? `Vorrat ${inv.join(', ')} · ` : '') + (b.status || 'fängt gleich an');
  }
  else t += ': ' + (b.status || 'ruht sich kurz aus');
  if (!roadDeg[flagIdx(b)]) t += ' – nicht an einen Weg angeschlossen!';
  return t;
}
