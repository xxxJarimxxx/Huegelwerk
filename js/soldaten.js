// Hügelwerk – soldaten.js
// Abend 14: Soldaten und Ränge.
// - Die Rüstkammer macht aus einem freien Bürger und einer Waffe (aus der Schlosserei) einen Rekruten.
//   Er läuft ins Lager; dort warten Soldaten (storeSoldiers, je Rang gezählt) auf einen Platz.
// - Militärgebäude holen sich Soldaten aus dem Lager, bis alle Plätze voll sind (das leerste zuerst,
//   die ranghöchsten Soldaten zuerst). Die Soldaten laufen selbst über die Wege hin.
// - Training: Ein Militärgebäude mit Soldaten unter dem höchsten Rang bekommt Bier, Fleisch und Brot.
//   Je ein Bier + Fleisch + Brot hebt nach TRAIN_TIME Sekunden den Soldaten mit dem niedrigsten Rang um eins.

const RANKS = [
  { name: 'Rekrut',        plural: 'Rekruten',        color: '#d4d0c8' },
  { name: 'Gefreiter',     plural: 'Gefreite',        color: '#5aa04a' },
  { name: 'Unteroffizier', plural: 'Unteroffiziere',  color: '#3d7be0' },
  { name: 'Hauptmann',     plural: 'Hauptleute',      color: '#c8401e' },
  { name: 'General',       plural: 'Generäle',        color: '#f2c230' }
];
const TOP_RANK = RANKS.length - 1;
const TRAIN_TIME = 12;       // Sekunden je Rangstufe
const ARM_TIME = 8;          // Sekunden, bis die Rüstkammer einen Rekruten fertig ausgerüstet hat
const TRAIN_FOOD = ['beer', 'meat', 'bread'];

// Was Militärgebäude und Rüstkammer geliefert haben wollen
for (const k in BUILDING_TYPES) if (BUILDING_TYPES[k].military) NEEDS[k] = { beer: 2, meat: 2, bread: 2 };
NEEDS.armory = { weapon: 4 };

const isMilitary = b => BUILDING_TYPES[b.type].military;
const canTrain = b => !!(b.soldiers && b.soldiers.some(r => r < TOP_RANK));
const soldierTotal = () => storeSoldiers.reduce((a, n) => a + n, 0) +
  buildings.reduce((a, b) => a + (b.soldiers ? b.soldiers.length : 0), 0) +
  workers.filter(wk => wk.soldier !== undefined).length;

// ---------- Rüstkammer ----------
function updateArmory(b, dt) {
  if (b.busy) {
    b.timer -= dt;
    if (b.timer > 0) return;
    b.busy = false;
    sendSoldierHome(flagIdx(b), 0);                               // der neue Rekrut läuft ins Lager
  }
  if (!(b.input.weapon > 0)) { b.status = 'wartet auf Waffen (aus der Schlosserei)'; return; }
  if (citizens < 1) { b.status = 'wartet auf einen freien Bürger'; return; }
  b.input.weapon--; citizens--;
  b.busy = true; b.timer = ARM_TIME; b.status = 'rüstet einen Rekruten aus';
}

// ---------- Training im Militärgebäude ----------
function updateTraining(b, dt) {
  if (!b.soldiers) { b.soldiers = []; b.sComing = 0; }
  const cap = BUILDING_TYPES[b.type].soldiers, n = b.soldiers.length;
  if (b.busy) {
    b.timer -= dt;
    if (b.timer > 0) return;
    b.busy = false;
    let low = -1;                                                  // der Soldat mit dem niedrigsten Rang lernt dazu
    b.soldiers.forEach((r, k) => { if (r < TOP_RANK && (low < 0 || r < b.soldiers[low])) low = k; });
    if (low >= 0) b.soldiers[low]++;
  }
  const crew = `${n}/${cap} Soldaten`;
  if (!n) { b.status = `${crew} – wartet auf Soldaten` + (b.sComing ? ` (${b.sComing} unterwegs)` : ''); return; }
  if (!canTrain(b)) { b.status = `${crew} – alle sind Generäle`; return; }
  const missing = TRAIN_FOOD.filter(f => !(b.input[f] > 0));
  if (missing.length) { b.status = `${crew} – Training wartet auf ${missing.map(f => GOODS[f].name).join(', ')}`; return; }
  for (const f of TRAIN_FOOD) b.input[f]--;
  b.busy = true; b.timer = TRAIN_TIME;
  const r = Math.min(...b.soldiers);
  b.status = `${crew} – trainiert: ein ${RANKS[r].name} wird ${RANKS[r + 1].name}`;
}

// ---------- Wo stehen die Soldaten? (Lage jedes Militärgebäudes) ----------
// Front: ein Gebäude des Gegners ist in Angriffsreichweite. Grenze: sein Gebiet stößt an fremdes oder freies Land.
// Hinterland: sonst. Wie voll jede Lage sein soll, stellst du im Lager-Reiter „Soldaten“ ein
// (1 = eine Wache, 2 = halb voll, 3 = voll). Die Front wird zuerst besetzt, mit den ranghöchsten Soldaten;
// Gebäude mit mehr Soldaten als gewünscht schicken die übrigen ins Lager, von wo sie nach vorne rücken.
const ZONES = { front: { name: 'Front', icon: '⚔️', hint: 'Gegner in Angriffsreichweite' },
  border: { name: 'Grenze', icon: '🚧', hint: 'am Rand deines Landes' },
  inner: { name: 'Hinterland', icon: '🏠', hint: 'tief in deinem Land' } };
const ZONE_ORDER = ['front', 'border', 'inner'];
const PLAN_LEVELS = { 1: '1 Wache', 2: 'Hälfte', 3: 'Voll' };
const PLAN_KEY = 'huegelwerk-soldaten';
let soldierPlan = { front: 3, border: 2, inner: 1 };
try { Object.assign(soldierPlan, JSON.parse(localStorage.getItem(PLAN_KEY)) || {}); } catch (e) { /* egal */ }
function setSoldierPlan(zone, level) {
  soldierPlan[zone] = level;
  try { localStorage.setItem(PLAN_KEY, JSON.stringify(soldierPlan)); } catch (e) { /* egal */ }
}
function militaryZone(b) {
  const foe = ME === 1 ? 2 : 1;
  if (realmBuildings(foe).some(e => canBeAttacked(e) && gridDist(b, e) <= ATTACK_RANGE)) return 'front';
  for (const n of ringAround(idx(b.x, b.y), BUILDING_TYPES[b.type].radius + 1)) if (land[n] !== ME) return 'border';
  return 'inner';
}
// So viele Soldaten soll ein Gebäude haben (der Gegner füllt wie bisher alles auf)
function wantedSoldiers(b) {
  const cap = BUILDING_TYPES[b.type].soldiers;
  if (ME !== 1) return cap;
  const lv = soldierPlan[b.zone || 'border'];
  return lv >= 3 ? cap : lv === 2 ? Math.max(1, Math.ceil(cap / 2)) : 1;
}
let planTimer = 0;
// Alle paar Sekunden: Lage neu bestimmen, überzählige Soldaten ins Lager schicken, an der Front stärkere einwechseln
function planSoldiers() {
  if (++planTimer % 3) return;
  const mil = buildings.filter(b => isMilitary(b) && !b.site);
  for (const b of mil) b.zone = militaryZone(b);
  // der schwächste Soldat an der Front (wer weiter hinten stärker ist, rückt nach vorne)
  let frontLow = TOP_RANK + 1;
  for (const b of mil) if (b.zone === 'front' && b.soldiers) for (const r of b.soldiers) frontLow = Math.min(frontLow, r);
  for (const b of mil) {
    if (ME !== 1 || !b.soldiers || b.fight || b.sComing) continue;
    const want = wantedSoldiers(b);
    if (b.zone !== 'front' && b.soldiers.length && Math.max(...b.soldiers) > frontLow && !storeSoldiers.some((n, r) => n > 0 && r > frontLow)) {
      const k = b.soldiers.indexOf(Math.max(...b.soldiers));          // ein Starker von hinten geht nach vorne (über das Lager)
      sendSoldierHome(flagIdx(b), b.soldiers.splice(k, 1)[0]);
      frontLow = TOP_RANK + 1;                                         // nur einer je Runde, dann neu schauen
    } else if (b.soldiers.length > want) {                                // zu viele: einer geht (der Ranghöchste, er wird vorne gebraucht)
      let k = 0; b.soldiers.forEach((r, j) => { if (r > b.soldiers[k]) k = j; });
      if (b.zone === 'front') b.soldiers.forEach((r, j) => { if (r < b.soldiers[k]) k = j; });   // an der Front geht der Schwächste
      sendSoldierHome(flagIdx(b), b.soldiers.splice(k, 1)[0]);
    } else if (b.zone === 'front' && b.soldiers.length >= want) {   // Front: Schwächsten gegen einen Stärkeren aus dem Lager tauschen
      const low = Math.min(...b.soldiers);
      if (storeSoldiers.some((n, r) => n > 0 && r > low)) sendSoldierHome(flagIdx(b), b.soldiers.splice(b.soldiers.indexOf(low), 1)[0]);
    }
  }
}

// ---------- Soldaten in die Militärgebäude schicken ----------
function hireSoldiers() {
  const tried = new Set();
  for (;;) {
    let best = null, fill = 9;                                     // Front zuerst, dann Grenze, dann Hinterland; je Lage das leerste
    for (const b of buildings) {
      if (!isMilitary(b) || b.site || tried.has(b.id)) continue;
      if (!b.soldiers) { b.soldiers = []; b.sComing = 0; }
      if (!b.zone) b.zone = militaryZone(b);
      const want = wantedSoldiers(b), have = b.soldiers.length + b.sComing;
      const f = ZONE_ORDER.indexOf(b.zone) * 2 + have / want;
      if (have < want && f < fill) { fill = f; best = b; }
    }
    if (!best) return;
    let rank = TOP_RANK;
    while (rank >= 0 && !(storeSoldiers[rank] > 0)) rank--;
    if (rank < 0) return;                                          // keine Soldaten im Lager
    const fl = flagIdx(best), s = roadDeg[fl] ? nearestStore(fl) : null;
    const path = s && storeDoorPath(s, fl);
    if (!path) { tried.add(best.id); continue; }                   // nicht mit einem Lager verbunden
    storeSoldiers[rank]--; best.sComing++;
    workers.push({ id: nextWalkerId++, kind: 'walker', job: 'soldier', soldier: rank, bld: best.id, state: 'walk',
      path, u: 0, phase: Math.random() * 6, tool: null, carry: null, shirt: RANKS[rank].color });
  }
}
// Ein Soldat am Weg-Punkt 'node' geht ins Lager (ohne Weg dorthin: sofort da)
function sendSoldierHome(node, rank) {
  const s = roadDeg[node] ? nearestStore(node) : null;
  const path = s ? storeDoorPath(s, node) : null;
  if (!path || path.length < 2) { storeSoldiers[rank]++; return; }
  workers.push({ id: nextWalkerId++, kind: 'walker', job: 'home', soldier: rank, state: 'walk', backwards: true,
    path, u: path.length - 1, phase: 0, tool: null, carry: null, shirt: RANKS[rank].color });
}
// Läufer-Soldat ist angekommen (aus updateWalker). Liefert true, wenn er versorgt ist.
function soldierArrived(wk) {
  if (wk.job === 'home') { storeSoldiers[wk.soldier]++; wk.gone = true; return true; }
  const b = buildings.find(o => o.id === wk.bld);
  if (b && b.soldiers) {
    b.sComing = Math.max(0, (b.sComing || 0) - 1);
    if (b.soldiers.length < BUILDING_TYPES[b.type].soldiers) { b.soldiers.push(wk.soldier); wk.gone = true; return true; }
  }
  return false;                                                  // kein Platz mehr: zurück ins Lager
}

// ---------- Übersicht (Lageranzeige, Reiter „Soldaten“) ----------
function soldiersHTML() {
  const inStore = storeSoldiers.slice(), inHouse = RANKS.map(() => 0), walking = RANKS.map(() => 0);
  let places = 0, used = 0, houses = 0;
  for (const b of buildings) if (isMilitary(b) && !b.site) {
    houses++; places += BUILDING_TYPES[b.type].soldiers;
    for (const r of b.soldiers || []) { inHouse[r]++; used++; }
  }
  for (const wk of workers) if (wk.soldier !== undefined) walking[wk.soldier]++;
  const total = RANKS.map((_, r) => inStore[r] + inHouse[r] + walking[r]);
  const sum = total.reduce((a, n) => a + n, 0);
  const rows = RANKS.map((R, r) => `<div><span><i style="background:${R.color}"></i>${R.plural}</span><b>${total[r]}</b></div>` +
    (total[r] ? `<p class="stock-note">im Lager ${inStore[r]} · in Gebäuden ${inHouse[r]}${walking[r] ? ` · unterwegs ${walking[r]}` : ''}</p>` : '')).join('');
  const arm = buildings.some(b => b.type === 'armory' && !b.site);
  const zoneCount = { front: 0, border: 0, inner: 0 };
  for (const b of buildings) if (isMilitary(b) && !b.site) zoneCount[b.zone || militaryZone(b)]++;
  const plan = `<h3>Wo sollen die Soldaten stehen?</h3>` + ZONE_ORDER.map(z =>
    `<div class="plan-row"><span>${ZONES[z].icon} ${ZONES[z].name} <small>(${zoneCount[z]})</small></span><span class="plan-btns">` +
    [1, 2, 3].map(l => `<button type="button" data-plan="${z}" data-level="${l}" aria-pressed="${soldierPlan[z] === l}">${PLAN_LEVELS[l]}</button>`).join('') +
    `</span></div>`).join('') +
    `<p class="stock-note">Die Front wird zuerst besetzt, mit den stärksten Soldaten. Was im Hinterland zu viel ist, rückt nach vorne.</p>`;
  return `<div><span>Soldaten gesamt</span><b>${sum}</b></div>` + rows + plan +
    `<div><span>Plätze belegt</span><b>${used} / ${places}</b></div>` +
    `<div><span>Waffen im Lager</span><b>${storeStock.weapon || 0}</b></div>` +
    (!houses ? `<p class="stock-note">Baue ein Militärgebäude – dann ziehen Soldaten ein.</p>` : '') +
    (houses && used + workers.filter(wk => wk.job === 'soldier').length < places && !storeSoldiers.some(n => n) ?
      `<p class="stock-note warn">Freie Plätze, aber keine Soldaten im Lager${arm ? '' : ' – baue eine Rüstkammer'}</p>` : '') +
    `<p class="stock-note">Training im Militärgebäude: je 1 Bier + Fleisch + Brot hebt einen Soldaten um einen Rang.</p>` + foeSummaryHTML();
}

// ---------- Zeichnen: Plätze über dem Militärgebäude (Punkt je Platz, Farbe = Rang) ----------
function drawSoldierSlots(b, bx, by, h, roofH) {
  if (!b.soldiers || b.site || b.ghost) return;
  const cap = BUILDING_TYPES[b.type].soldiers, per = Math.min(cap, 6), rows = Math.ceil(cap / per);
  const ranks = b.soldiers.slice().sort((a, c) => c - a);
  const top = by - h - roofH - 9 - (rows - 1) * 4.5;
  for (let k = 0; k < cap; k++) {
    const row = Math.floor(k / per), col = k % per, inRow = Math.min(per, cap - row * per);
    const X = bx + (col - (inRow - 1) / 2) * 4.6, Y = top + row * 4.5;
    ctx.beginPath(); ctx.arc(X, Y, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = k < ranks.length ? RANKS[ranks[k]].color : 'rgba(0,0,0,0.35)'; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 0.6; ctx.stroke();
  }
}
// Soldat unterwegs: Kittel in Rangfarbe, Helm und Speer
function drawSoldier(wk, X, Y, rank, side, look) {
  if (rank === undefined) rank = wk.soldier;
  if (picsReady) {
    const dir = look || facing(wk, X), moving = !look && wk.state !== 'siege', bob = moving ? Math.abs(Math.sin(wk.phase)) * 1.1 : 0;
    if (side) {                                                      // Fähnchen hinter dem Rücken: zu welchem Reich er gehört
      const fx = X - dir * 3.2, top = Y - bob - 21;
      ctx.strokeStyle = '#4a3020'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(fx, Y - bob - 6); ctx.lineTo(fx, top); ctx.stroke();
      ctx.fillStyle = side === 2 ? FOE.color : '#2f6fe0';
      ctx.beginPath(); ctx.moveTo(fx, top); ctx.lineTo(fx - dir * 5, top + 1.6); ctx.lineTo(fx, top + 3.4); ctx.fill();
    }
    drawFigure('soldat' + rank, X, Y, dir, wk.phase, moving, !!look);
    return;
  }
  drawCarrier({ u: 0, target: 1, phase: wk.phase, good: null }, X, Y, RANKS[rank].color);
  const bob = Math.abs(Math.sin(wk.phase)) * 1.2;
  ctx.fillStyle = '#8a9098'; ctx.beginPath(); ctx.arc(X, Y - 11 - bob, 2.2, Math.PI, 0); ctx.fill();   // Helm
  ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = 0.9;                                                     // Speer
  ctx.beginPath(); ctx.moveTo(X + 3, Y - 2 - bob); ctx.lineTo(X + 3, Y - 17 - bob); ctx.stroke();
  ctx.fillStyle = '#c8ccd2'; ctx.beginPath(); ctx.moveTo(X + 3, Y - 19.5 - bob); ctx.lineTo(X + 4.3, Y - 16.5 - bob); ctx.lineTo(X + 1.7, Y - 16.5 - bob); ctx.fill();
  if (side) {                                                       // Fähnchen am Speer: zu welchem Reich er gehört
    ctx.fillStyle = side === 2 ? FOE.color : '#2f6fe0';
    ctx.beginPath(); ctx.moveTo(X + 3, Y - 16 - bob); ctx.lineTo(X + 7.5, Y - 14.5 - bob); ctx.lineTo(X + 3, Y - 13 - bob); ctx.fill();
  }
}
