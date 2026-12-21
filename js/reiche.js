// Hügelwerk – reiche.js
// Abend 15: Zwei Reiche mit denselben Regeln – du (1) und der Computergegner Lilaland (2).
// Jedes Reich hat sein eigenes Lager, Wegenetz, Träger, Arbeiter, Waren und Bürger.
// Der Rest des Spiels arbeitet immer mit „dem aktuellen Reich“ in den bekannten Variablen
// (buildings, storeStock, carriers, goods, workers …). withRealm(2, …) tauscht für die Dauer
// eines Aufrufs das Reich des Gegners hinein und danach wieder deins zurück.
// Gemeinsam sind die Welt (Bäume, Felsen, Tiere, Felder, Bodenschätze) und die Punkt-Felder
// occupied, roadDeg, flagOwner, userFlag und land – die Reiche liegen ja nie auf denselben Punkten.

let ME = 1;                              // welches Reich gerade „dran“ ist (1 = du, 2 = Gegner)
const realms = { 1: {}, 2: null };       // gespeicherte Zustände (das aktuelle Reich steht in den Variablen)

function newRealm() {
  return { buildings: [], storeStock: {}, storeSoldiers: [0, 0, 0, 0, 0], roadEdges: new Set(), carriers: new Map(),
    sections: new Map(), goods: [], workers: [], citizens: 0, citizenTimer: 0, dispatchTimer: 0,
    distWeights: {}, transportOrder: TRANSPORT_DEFAULT.slice(), distCache: new Map(), distVersion: -1, secsAt: new Map(), secsFor: null };
}
function realmStore(r) {
  r.buildings = buildings; r.storeStock = storeStock; r.storeSoldiers = storeSoldiers; r.roadEdges = roadEdges;
  r.carriers = carriers; r.sections = sections; r.goods = goods; r.workers = workers; r.citizens = citizens;
  r.citizenTimer = citizenTimer; r.dispatchTimer = dispatchTimer; r.distWeights = distWeights; r.transportOrder = transportOrder;
  r.distCache = distCache; r.distVersion = distVersion; r.secsAt = secsAt; r.secsFor = secsFor;
}
function realmLoad(r) {
  buildings = r.buildings; storeStock = r.storeStock; storeSoldiers = r.storeSoldiers; roadEdges = r.roadEdges;
  carriers = r.carriers; sections = r.sections; goods = r.goods; workers = r.workers; citizens = r.citizens;
  citizenTimer = r.citizenTimer; dispatchTimer = r.dispatchTimer; distWeights = r.distWeights; transportOrder = r.transportOrder;
  distCache = r.distCache; distVersion = r.distVersion; secsAt = r.secsAt; secsFor = r.secsFor;
}
// fn im Reich o ausführen (danach ist wieder das vorige Reich aktuell)
function withRealm(o, fn) {
  if (o === ME) return fn();
  if (!realms[o]) return undefined;
  const prev = ME;
  realmStore(realms[prev]); realmLoad(realms[o]); ME = o;
  try { return fn(); }
  finally { realmStore(realms[o]); realmLoad(realms[prev]); ME = prev; }
}
// Gebäude eines Reiches (auch wenn gerade das andere dran ist)
const realmBuildings = o => o === ME ? buildings : realms[o] ? realms[o].buildings : [];
const realmOf = o => { if (o === ME) realmStore(realms[o]); return realms[o]; };
