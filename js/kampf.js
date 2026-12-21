// Hügelwerk – kampf.js
// Abend 15, Teil 2: Angreifen und Erobern – für dich und für Lilaland mit denselben Regeln.
// Angreifen kann man ein fremdes Militärgebäude (oder Hauptlager), wenn eigene Militärgebäude in der
// Nähe stehen (ATTACK_RANGE). Aus jedem davon dürfen alle Soldaten bis auf einen mit. Sie laufen
// querfeldein zur Flagge des Ziels. Dort kommt ein Verteidiger heraus, und die beiden kämpfen:
// Je höher der Rang, desto besser die Chancen. Wer verliert, fällt. Ist kein Verteidiger mehr übrig,
// zieht der Angreifer ein: Das Gebäude gehört jetzt ihm, und die Grenze verschiebt sich. Gebäude des
// Verlierers, die dann auf fremdem Land stehen, brennen nieder; seine Wege dort verschwinden.
// Fällt ein Hauptlager, wird es zerstört (erobern kann man es nicht).

const ATTACK_RANGE = 16;                 // so weit (Schritte Luftlinie) dürfen eigene Militärgebäude vom Ziel weg sein
const FIGHT_TIME = 2.4;                  // Sekunden je Zweikampf
const winChance = (a, d) => Math.max(0.12, Math.min(0.88, 0.5 + 0.13 * (a - d)));   // Rang des Angreifers gegen Verteidiger
let conquests = 0;                       // zählt Eroberungen (die jüngste Eroberung bekommt ihr Land zuerst)

const realmName = o => o === 1 ? 'du' : FOE.name;
const gridDist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 0.87);
const canBeAttacked = b => !b.site && (b.type === 'hq' || BUILDING_TYPES[b.type].military);
// Verteidiger: im Militärgebäude die Soldaten darin, im Hauptlager die Soldaten im Lager seines Reiches
function defenders(b) {
  if (b.type !== 'hq') return b.soldiers || [];
  const ss = realmOf(b.owner).storeSoldiers, out = [];
  ss.forEach((n, r) => { for (let k = 0; k < n; k++) out.push(r); });
  return out;
}
function takeDefender(b) {                                        // der Ranghöchste kommt heraus
  if (b.type === 'hq') {
    const ss = realmOf(b.owner).storeSoldiers;
    for (let r = TOP_RANK; r >= 0; r--) if (ss[r] > 0) { ss[r]--; return r; }
    return -1;
  }
  if (!b.soldiers || !b.soldiers.length) return -1;
  let k = 0; b.soldiers.forEach((r, j) => { if (r > b.soldiers[k]) k = j; });
  return b.soldiers.splice(k, 1)[0];
}
function returnDefender(b, r) { if (b.type === 'hq') realmOf(b.owner).storeSoldiers[r]++; else if (b.soldiers) b.soldiers.push(r); }

// Eigene Militärgebäude, die Soldaten für einen Angriff auf 'target' schicken können (im aktuellen Reich)
function attackSources(target) {
  return buildings.filter(b => isMilitary(b) && !b.site && b.soldiers && b.soldiers.length > 1 && gridDist(b, target) <= ATTACK_RANGE);
}
const attackAvailable = target => attackSources(target).reduce((a, b) => a + b.soldiers.length - 1, 0);

// Querfeldein-Weg von Punkt a nach Punkt b (Breitensuche über begehbare Punkte, nicht zu steil)
function marchPath(a, b) {
  const prev = new Map([[a, -1]]);
  let q = [a];
  for (let d = 0; d < 70 && q.length; d++) {
    const nq = [];
    for (const c of q) for (const n of nbIdx(c)) {
      if (prev.has(n) || !walkable(n) || Math.abs(heights[c] - heights[n]) > 3) continue;
      if (occupied[n] && n !== b && !flagOwner[n]) continue;        // nicht durch Häuser
      prev.set(n, c);
      if (n === b) { const p = []; for (let k = b; k !== -1; k = prev.get(k)) p.push(k); return p.reverse(); }
      nq.push(n);
    }
    q = nq;
  }
  return null;
}

// Angriff starten: bis zu n Soldaten (die stärksten zuerst) aus den Militärgebäuden in der Nähe
function startAttack(target, n) {
  const to = flagIdx(target);
  const pool = [];
  for (const b of attackSources(target)) {
    const sorted = b.soldiers.slice().sort((x, y) => y - x);
    for (let k = 0; k < sorted.length - 1; k++) pool.push({ b, r: sorted[k] });
  }
  pool.sort((x, y) => y.r - x.r || gridDist(x.b, target) - gridDist(y.b, target));
  let sent = 0;
  for (const { b, r } of pool) {
    if (sent >= n) break;
    const path = marchPath(flagIdx(b), to);
    if (!path || path.length < 2) continue;
    b.soldiers.splice(b.soldiers.indexOf(r), 1);
    workers.push({ id: nextWalkerId++, kind: 'attacker', soldier: r, home: b.id, target: target.id, towards: target.owner,
      state: 'march', path, u: 0, phase: Math.random() * 6, timer: 0, enemy: -1 });
    sent++;
  }
  return sent;
}

// ---------- Angreifer unterwegs ----------
function findBuilding(id) {
  for (const o of [1, 2]) { const b = realmBuildings(o).find(x => x.id === id); if (b) return b; }
  return null;
}
function updateAttacker(wk, dt) {
  if (wk.state === 'march') { if (walk(wk, dt, false)) wk.state = 'siege'; return; }
  if (wk.state === 'retreat') {
    if (!walk(wk, dt, true)) return;
    const home = buildings.find(b => b.id === wk.home);
    if (home && home.soldiers && home.soldiers.length + (home.sComing || 0) < BUILDING_TYPES[home.type].soldiers) home.soldiers.push(wk.soldier);
    else storeSoldiers[wk.soldier]++;                              // kein Platz mehr: zurück ins Lager
    wk.gone = true; return;
  }
  const t = findBuilding(wk.target);
  if (wk.state === 'fight') {
    wk.timer -= dt; wk.phase += dt * 14;
    if (wk.timer > 0) return;
    if (t) t.fight = 0;
    const att = RANKS[wk.soldier].name, def = RANKS[wk.enemy].name;
    if (Math.random() < winChance(wk.soldier, wk.enemy)) {          // Angreifer gewinnt: der Verteidiger fällt
      if (t && wk.soldier < TOP_RANK && Math.random() < 0.25) wk.soldier++;   // manchmal lernt er dabei dazu
      tell(ME, `Sieg! Dein ${att} besiegt einen ${def} von ${realmName(wk.towards)}`, true, t || wk.path[wk.path.length - 1]);
      tell(wk.towards, `Dein ${def} hat gegen einen ${att} von ${realmName(ME)} verloren`, false, t || wk.path[wk.path.length - 1]);
      wk.enemy = -1; wk.state = 'siege';
    } else {                                                        // Angreifer fällt, der Verteidiger geht zurück
      if (t) returnDefender(t, wk.enemy);
      tell(ME, `Dein ${att} ist im Kampf gegen einen ${def} gefallen`, false, t || wk.path[wk.path.length - 1]);
      tell(wk.towards, `Dein ${def} hat einen ${att} von ${realmName(ME)} besiegt!`, true, t || wk.path[wk.path.length - 1]);
      wk.gone = true;
    }
    return;
  }
  // wartet an der Flagge des Ziels
  if (!t) { wk.state = 'retreat'; return; }                         // Ziel gibt es nicht mehr: heimgehen
  if (t.owner === ME) {                                             // schon erobert: einziehen, wenn Platz ist
    if (t.soldiers && t.soldiers.length < BUILDING_TYPES[t.type].soldiers) { t.soldiers.push(wk.soldier); wk.gone = true; }
    else wk.state = 'retreat';
    return;
  }
  if (t.fight) return;                                              // dort kämpft gerade ein anderer
  const r = takeDefender(t);
  if (r >= 0) { t.fight = wk.id; wk.enemy = r; wk.state = 'fight'; wk.timer = FIGHT_TIME; return; }
  conquer(t, wk.soldier);                                           // niemand mehr da: erobert!
  wk.gone = true;
}
// Meldung nur an dich (auch wenn gerade der Gegner am Zug ist)
function tell(o, text, ok, at) { if (o === 1) { const m = ME; ME = 1; toast(text, ok, at); ME = m; } }

// ---------- Erobern ----------
function conquer(t, rank) {
  const def = t.owner, att = ME, name = BUILDING_TYPES[t.type].name;
  withRealm(def, () => {                                            // beim Verlierer: Gebäude weg (ohne Abriss-Meldung)
    buildings = buildings.filter(b => b !== t);
    for (const wk of workers) if (wk.kind === 'walker' && wk.bld === t.id) turnHome(wk);
    if (t.type === 'hq') for (let i = 0; i < N; i++) if (occupied[i] === t.id) occupied[i] = 0;
    if (t.type === 'hq') flagOwner[flagIdx(t)] = 0;
    rebuildNetwork();
  });
  if (t.type === 'hq') {                                            // Hauptlager: wird zerstört, der Soldat geht heim
    storeSoldiers[rank]++;
    tell(att, `Das Hauptlager von ${FOE.name} ist zerstört!`, true, t);
    tell(def, `${FOE.name} hat dein Hauptlager zerstört!`, false, t);
  } else {                                                          // Militärgebäude: gehört jetzt dem Sieger
    t.owner = att; t.soldiers = [rank]; t.sComing = 0; t.fight = 0; t.won = ++conquests; t.input = {};
    buildings.push(t);
    tell(att, `Erobert! ${name} gehört jetzt dir – verbinde die Flagge mit einem Weg, dann kommen mehr Soldaten`, true, t);
    tell(def, `${FOE.name} hat dein Gebäude „${name}“ erobert!`, false, t);
  }
  computeLand();
  withRealm(def, burnLostLand);                                     // was beim Verlierer jetzt auf fremdem Land steht
  withRealm(att, burnLostLand);
  computeLand();
  checkDefeat(def);
}
// Gebäude und Wege des aktuellen Reiches, die nicht mehr auf eigenem Land liegen, verschwinden
function burnLostLand() {
  const lost = buildings.filter(b => [...footprint(b.x, b.y, BUILDING_TYPES[b.type].size), flagOf(b.x, b.y)].some(([x, y]) => land[idx(x, y)] !== ME));
  for (const b of lost) {
    if (b.type === 'hq') continue;
    demolish(b.id, true);
    tell(ME, `Dein Gebäude „${BUILDING_TYPES[b.type].name}“ ist abgebrannt – das Land gehört jetzt ${FOE.name}`, false, b);
  }
  const keys = new Set([...roadEdges].filter(k => land[Math.floor(k / N)] !== ME || land[k % N] !== ME));
  if (keys.size) removeRoad(keys, true);
}
function checkDefeat(o) {
  const left = realmBuildings(o).some(b => b.type === 'hq' || (isMilitary(b) && !b.site));
  if (left) return;
  if (o === 2) tell(1, `Du hast ${FOE.name} besiegt! Das ganze Land gehört dir.`, true);
  else tell(1, `${FOE.name} hat gewonnen – dir bleibt kein Land mehr. Starte eine neue Karte und versuch es noch einmal!`, false);
}

// ---------- Dein Angriff (Dialog) ----------
const attackDlg = document.getElementById('attackDlg');
let attackTarget = null, attackCount = 1;
function openAttack(t) {
  const def = defenders(t), avail = attackAvailable(t);
  const best = def.length ? RANKS[Math.max(...def)].name : '';
  const info = `<b>${BUILDING_TYPES[t.type].name} von ${FOE.name}</b><br>` +
    (def.length ? `${def.length} Soldat${def.length === 1 ? '' : 'en'} drin (bester: ${best})` : 'Niemand verteidigt es!');
  if (!avail) {
    toast(`${FOE.name}: ${BUILDING_TYPES[t.type].name} · ${def.length} Soldaten – zum Angreifen brauchst du ein Militärgebäude mit mindestens 2 Soldaten in der Nähe (bis ${ATTACK_RANGE} Felder)`, false);
    return;
  }
  attackTarget = t; attackCount = Math.min(avail, Math.max(1, def.length + 1));
  document.getElementById('attackInfo').innerHTML = info + `<br>Du kannst bis zu ${avail} Soldaten schicken.`;
  updateAttackCount(avail);
  attackDlg.showModal();
}
function updateAttackCount(avail) {
  document.getElementById('attackN').textContent = attackCount;
  document.getElementById('attackLess').disabled = attackCount <= 1;
  document.getElementById('attackMore').disabled = attackCount >= avail;
}
document.getElementById('attackLess').onclick = () => { attackCount = Math.max(1, attackCount - 1); updateAttackCount(attackAvailable(attackTarget)); };
document.getElementById('attackMore').onclick = () => { attackCount = Math.min(attackAvailable(attackTarget), attackCount + 1); updateAttackCount(attackAvailable(attackTarget)); };
document.getElementById('attackNo').onclick = () => attackDlg.close();
document.getElementById('attackGo').onclick = () => {
  attackDlg.close();
  if (!attackTarget || !findBuilding(attackTarget.id)) return;
  const n = startAttack(attackTarget, attackCount);
  toast(n ? `${n} Soldat${n === 1 ? '' : 'en'} marschier${n === 1 ? 't' : 'en'} los zum Angriff!` : 'Kein Soldat findet einen Weg dorthin', n > 0);
};

// ---------- Angriff der KI ----------
// Lilaland greift an, wenn es deutlich stärker ist als die Verteidiger – nicht vor Minute AI.attackFrom
// und höchstens alle AI.attackGap Sekunden.
const strength = list => list.reduce((a, r) => a + 1 + r, 0);
function aiAttack() {
  let best = null;
  for (const t of realmBuildings(1)) {
    if (!canBeAttacked(t)) continue;
    const src = attackSources(t);
    if (!src.length) continue;
    const mine = []; for (const b of src) mine.push(...b.soldiers.slice().sort((x, y) => y - x).slice(0, -1));
    const def = defenders(t), att = mine.sort((x, y) => y - x).slice(0, def.length * 2 + 1);
    if (att.length < def.length + 1 || strength(att) < strength(def) * 1.5) continue;
    const score = strength(att) / Math.max(1, strength(def)) + (t.type === 'hq' ? 0.5 : 0);
    if (!best || score > best.score) best = { t, n: att.length, score };
  }
  if (!best) return false;
  const n = startAttack(best.t, best.n);
  if (n) tell(1, `Achtung! ${FOE.name} greift dein Gebäude „${BUILDING_TYPES[best.t.type].name}“ mit ${n} Soldat${n === 1 ? '' : 'en'} an!`, false, best.t);
  return n > 0;
}
// Fremd gewordene, noch nicht angeschlossene Gebäude (erobert) bekommen einen Weg
function aiConnectConquered() {
  for (const b of buildings) {
    if (b.site || !b.won || roadDeg[flagIdx(b)]) continue;
    const r = aiRoute(flagIdx(b));
    if (r && r.length > 1) { aiBuildRoad(r); return true; }
  }
  return false;
}
