// Hügelwerk – speichern.js
// Spielstand speichern und laden (im Speicher des Browsers, also auf dem jeweiligen Gerät).
// Gespeichert wird automatisch alle 30 Sekunden und wenn die App in den Hintergrund geht.
// Die Landschaft selbst wird nicht gespeichert, nur ihre Startzahl (mapSeed): Daraus entsteht beim
// Laden genau dieselbe Karte. Alles, was sich im Spiel verändert, wird dann darübergelegt.

const SAVE_KEY = 'huegelwerk-spielstand', SAVE_VERSION = 2, SAVE_EVERY = 30;
let saveTimer = SAVE_EVERY;

// Zahlenfelder (Typed Arrays) platzsparend als Text
function packArr(a) {
  const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
function unpackArr(text, target) {
  const s = atob(text), u = new Uint8Array(target.buffer, target.byteOffset, target.byteLength);
  if (s.length !== u.length) throw new Error('Feldgröße passt nicht');
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
}

function saveGame() {
  if (!buildings.length) return false;
  const data = {
    v: SAVE_VERSION, seed: mapSeed, time: Date.now(),
    arr: { tree: packArr(tree), rock: packArr(rock), ore: packArr(ore), oreAmt: packArr(oreAmt), known: packArr(known),
      crop: packArr(crop), occupied: packArr(occupied), flagOwner: packArr(flagOwner), roadDeg: packArr(roadDeg), userFlag: packArr(userFlag) },
    growing: [...growing], cropGrowing: [...cropGrowing], reserved: [...reserved],
    nextId, nextGoodId, nextWalkerId, nextAnimalId, animals, animalRespawn, landOrder, conquests, playTime, gameEnd, foeName: FOE.name, stats: { made, history, statEvery, nextStat },
    ...realmSnapshot(),                                         // dein Reich
    foe: withRealm(2, realmSnapshot) || null, ai,               // das Reich des Computergegners und sein „Kopf“
    cam: { x: cam.x, y: cam.y, zoom: cam.zoom }
  };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); return true; }
  catch (e) { return false; }                                   // Speicher voll oder gesperrt: dann eben nicht
}
const isStoreType = t => t === 'hq' || t === 'storehouse';
// Alles, was zu einem Reich gehört (das aktuelle Reich)
function realmSnapshot() {
  return {
    roadEdges: [...roadEdges], buildings: buildings.map(b => ({ ...b, stock: isStoreType(b.type) ? null : b.stock })),
    storeStock, storeSoldiers, citizens, citizenTimer,
    goods: goods.map(g => ({ ...g, seen: g.seen ? [...g.seen] : undefined })),
    carriers: [...carriers.values()].map(c => ({ ...c, sec: undefined, good: c.good ? c.good.id : null,
      donkey: c.donkey ? { ...c.donkey, sec: undefined, good: c.donkey.good ? c.donkey.good.id : null } : null })),
    workers
  };
}
function realmRestore(data) {
  roadEdges = new Set(data.roadEdges);
  storeStock = data.storeStock; storeSoldiers = data.storeSoldiers || START_SOLDIERS.slice();
  buildings = data.buildings.map(b => ({ ...b, owner: ME, stock: isStoreType(b.type) ? storeStock : b.stock }));
  citizens = data.citizens; citizenTimer = data.citizenTimer;
  goods = data.goods.map(g => ({ ...g, seen: g.seen ? new Set(g.seen) : undefined }));
  // Wegabschnitte neu bestimmen und die Träger wieder auf ihre Abschnitte stellen
  sections = buildSections(); carriers = new Map();
  const byId = new Map(goods.map(g => [g.id, g]));
  for (const c of data.carriers) {
    const sec = sections.get(c.key);
    if (sec) carriers.set(c.key, { ...c, sec, good: c.good !== null ? byId.get(c.good) || null : null,
      donkey: c.donkey ? { ...c.donkey, sec, good: c.donkey.good !== null ? byId.get(c.donkey.good) || null : null } : null });
  }
  for (const [key, sec] of sections) if (!carriers.has(key))  // zur Sicherheit: fehlende Abschnitte ohne Träger
    carriers.set(key, { key, sec, u: sec.len / 2, target: sec.len / 2, state: 'idle', good: null, phase: 0, vacant: true, walker: 0 });
  workers = data.workers;
}

// Liefert true, wenn ein Spielstand geladen wurde
function loadGame() {
  let data;
  try { data = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return false; }
  if (!data || (data.v !== 1 && data.v !== SAVE_VERSION)) return false;   // Version 1: noch ohne echten Gegner
  try {
    generateMap(data.seed);                                     // dieselbe Landschaft wie damals
    for (const k in data.arr) unpackArr(data.arr[k], { tree, rock, ore, oreAmt, known, crop, occupied, flagOwner, roadDeg, userFlag }[k]);
    growing = new Set(data.growing); cropGrowing = new Set(data.cropGrowing); reserved = new Set(data.reserved);
    nextId = data.nextId; nextGoodId = data.nextGoodId; nextWalkerId = data.nextWalkerId; nextAnimalId = data.nextAnimalId;
    animals = data.animals; animalRespawn = data.animalRespawn;
    playTime = data.playTime || 0; gameEnd = data.gameEnd || '';
    resetStats();
    if (data.stats) { made = data.stats.made; history = data.stats.history; statEvery = data.stats.statEvery; nextStat = data.stats.nextStat; }
    realmRestore(data);                                         // dein Reich
    netVersion++;
    if (data.v === SAVE_VERSION && data.foe) {                  // das Reich des Computergegners
      realms[2] = newRealm(); withRealm(2, () => realmRestore(data.foe));
      ai = data.ai; landOrder = data.landOrder || 0; conquests = data.conquests || 0;
      setFoeName(data.foeName);                                 // ältere Stände (noch „Lilaland“) bekommen einen Eroberer
    } else {                                                    // alter Spielstand ohne echten Gegner: jetzt einen dazusetzen
      realms[2] = null; ai = null; landOrder = nextId;
      const mineIds = new Set(buildings.map(b => b.id));        // Reste des alten, vereinfachten Gegners entfernen
      for (let i = 0; i < N; i++) if (occupied[i] && !mineIds.has(occupied[i])) occupied[i] = 0;
      computeLand(); placeFoeHQ();
    }
    netVersion++;
    computeLand();
    if (data.cam) Object.assign(cam, data.cam);
    return true;
  } catch (e) {
    console.warn('Spielstand konnte nicht geladen werden', e);
    generateMap();
    return false;
  }
}
// Automatisch speichern: im Spieltakt alle 30 Sekunden, und wenn die App verlassen wird
function autoSave(dt) {
  saveTimer -= dt;
  if (saveTimer > 0) return;
  saveTimer = SAVE_EVERY;
  saveGame();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveGame(); });
window.addEventListener('pagehide', saveGame);
