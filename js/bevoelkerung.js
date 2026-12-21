// Hügelwerk – bevoelkerung.js
// Bevölkerung (Abend 10): Bürger im Lager, Neuzugänge, Bürger laufen zu ihrer Arbeit
// (als Träger auf einen Weg, als Arbeiter in ein Haus) und wieder zurück, Berufsübersicht.

// ---------- Unterwegs: Bürger, die zur Arbeit oder zurück ins Lager laufen ----------
// Sie kommen aus dem Lagerhaus, laufen über die Wege und tragen ihr Werkzeug auf dem Kopf.
// job: 'carrier' (wird Träger auf Abschnitt key), 'worker' (Arbeiter für Gebäude bld) oder 'home'.
function storeDoorPath(s, to) {                                   // vom Lagerhaus über die Wege bis 'to'
  const road = roadPath(flagIdx(s), to);
  return road ? [idx(s.x, s.y), ...road] : null;
}
function updateWalker(wk, dt) {
  if (!walk(wk, dt, !!wk.backwards)) return;
  if (wk.soldier !== undefined) { if (!soldierArrived(wk)) turnHome(wk); return; }   // Soldat (Abend 14)
  if (wk.job === 'home') {                                       // zurück im Lager
    wk.gone = true;
    if (wk.donkey) { storeStock.donkey = (storeStock.donkey || 0) + 1; return; }   // ein Esel kommt zurück in den Stall
    citizens++;
    if (wk.tool) storeStock[wk.tool] = (storeStock[wk.tool] || 0) + 1;
    return;
  }
  if (wk.job === 'carrier') {                                    // am Weg angekommen: wird Träger
    const c = carriers.get(wk.key);
    if (c && c.vacant && c.walker === wk.id) {
      c.vacant = false; c.walker = 0; c.u = c.target = uOf(c, wk.end); c.state = 'idle';
      wk.gone = true; return;
    }
  } else if (wk.job === 'donkey') {                              // Esel am Weg angekommen: hilft dem Träger
    const c = carriers.get(wk.key);
    if (c && !c.vacant && c.main && !c.donkey && c.donkeyWalker === wk.id) {
      c.donkey = newDonkey(c, uOf(c, wk.end)); c.donkeyWalker = 0; wk.gone = true; return;
    }
  } else if (wk.job === 'worker') {                              // am Haus angekommen: fängt an zu arbeiten
    const b = buildings.find(o => o.id === wk.bld);
    if (b && b.coming === wk.id) { startWork(b, wk.tool); wk.gone = true; return; }
  }
  turnHome(wk);                                                  // keine Arbeit mehr da: umkehren
}
// Umkehren und denselben Weg zurück ins Lager laufen
function turnHome(wk) {
  wk.job = 'home'; wk.backwards = true; wk.bld = undefined; wk.state = 'walk';
}
// Ein Bürger an Punkt 'node' geht nach Hause (mit Werkzeug 'tool'). Ohne Weg zum Lager
// ist er sofort wieder dort (er findet querfeldein heim).
function sendHome(node, tool, shirt) {
  const s = roadDeg[node] ? nearestStore(node) : null;
  const path = s ? storeDoorPath(s, node) : null;
  if (!path || path.length < 2) {
    citizens++;
    if (tool) storeStock[tool] = (storeStock[tool] || 0) + 1;
    return;
  }
  workers.push({ id: nextWalkerId++, kind: 'walker', job: 'home', state: 'walk', backwards: true,
    path, u: path.length - 1, phase: 0, tool, carry: tool || null, shirt });
}

// ---------- Träger einstellen ----------
// Jeder Wegabschnitt braucht einen Träger. Ein freier Bürger läuft vom nächsten Lager hin.
function hireCarriers() {
  for (const c of carriers.values()) {
    if (!c.vacant || c.walker) continue;
    if (citizens < 1) return;
    const a = endA(c), b = endB(c), s = nearestStore(a);
    if (!s) continue;                                            // Weg ist mit keinem Lager verbunden
    const d = distTo(flagIdx(s)), end = (d.get(b) ?? Infinity) < (d.get(a) ?? Infinity) ? b : a;
    const path = storeDoorPath(s, end);
    if (!path) continue;
    citizens--;
    const wk = { id: nextWalkerId++, kind: 'walker', job: 'carrier', key: c.key, end, state: 'walk',
      path, u: 0, phase: Math.random() * 6, tool: null, carry: null, shirt: '#2f5d9e' };
    workers.push(wk); c.walker = wk.id;
  }
}

// ---------- Neue Bürger ----------
// Einwohner: freie Bürger + alle, die arbeiten oder unterwegs sind
function population() {
  let n = citizens;
  for (const c of carriers.values()) if (!c.vacant) n++;
  for (const wk of workers) if (['walker', 'builder', 'geologist', 'attacker'].includes(wk.kind) && !wk.donkey) n++;   // unterwegs (Esel zählen nicht)
  for (const b of buildings) if (b.staffed && b.type in WORKER_TOOL) n++;                  // arbeitet im Haus
  n += storeSoldiers.reduce((a, c) => a + c, 0);                                          // Soldaten im Lager …
  for (const b of buildings) if (b.soldiers) n += b.soldiers.length;                      // … und in Militärgebäuden
  return n;
}
const popLimit = () => POP_BASE + POP_PER_STORE * buildings.filter(b => b.type === 'storehouse' && !b.site).length;
function updateCitizens(dt) {
  citizenTimer += dt;
  if (citizenTimer < CITIZEN_TIME) return;
  citizenTimer = 0;
  const stores = buildings.filter(isStore).length, room = popLimit() - population();
  if (room > 0) citizens += Math.min(stores, room);              // je Lager ein Neuer, solange Platz ist
}

// ---------- Berufsübersicht (in der Lageranzeige, Reiter „Leute“) ----------
function peopleHTML() {
  const pop = population(), lim = popLimit();
  const carrierCount = [...carriers.values()].filter(c => !c.vacant).length;
  const vacant = [...carriers.values()].filter(c => c.vacant).length;
  const walkers = workers.filter(wk => wk.kind === 'walker' && !wk.donkey);
  const jobs = {};
  for (const b of buildings) if (b.staffed && JOB_NAMES[b.type]) jobs[JOB_NAMES[b.type]] = (jobs[JOB_NAMES[b.type]] || 0) + 1;
  const builders = workers.filter(wk => wk.kind === 'builder').length, geos = workers.filter(wk => wk.kind === 'geologist').length;
  if (builders) jobs['Bauarbeiter'] = builders;
  if (geos) jobs['Geologen'] = geos;
  const sol = soldierTotal();
  if (sol) jobs['Soldaten'] = sol;
  const waiting = buildings.filter(b => b.staffed === false && !b.coming && !b.site).length;
  const line = (name, n) => `<div><span>${name}</span><b>${n}</b></div>`;
  const next = Math.ceil(CITIZEN_TIME - citizenTimer);
  return line('Einwohner', `${pop} / ${lim}`) + line('frei im Lager', citizens) +
    `<p class="stock-note">${pop >= lim ? 'Kein Platz mehr – ein Lagerhaus bietet Platz für 25 weitere' : `Nächster Neuzugang in ${next} s`}</p>` +
    `<h3>Berufe</h3>` + line('Träger', carrierCount) +
    `<div class="tools">${Object.keys(jobs).sort().map(k => line(k, jobs[k])).join('')}</div>` +
    (walkers.length ? line('unterwegs', walkers.length) : '') + trafficHTML() +
    (vacant || waiting ? `<p class="stock-note warn">${[vacant ? `${vacant} Weg${vacant === 1 ? '' : 'e'} ohne Träger` : '',
      waiting ? `${waiting} Haus${waiting === 1 ? '' : 'häuser'} ohne Arbeiter` : ''].filter(Boolean).join(' · ')}</p>` : '');
}
