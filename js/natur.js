// Hügelwerk – natur.js
// Was auf der Karte wächst und lebt: Bäume, Felsen, Wildtiere und Bodenschätze im Berg.

// ---------- Bäume ----------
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
// ---------- Felsen ----------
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
// ---------- Wildtiere ----------
const animalGround = i => heights[i] > WATER_LEVEL && walkable(i) && !occupied[i] && !trisAround(...P(i)).some(t => t === MOUNTAIN || t === SNOW);
let nextAnimalId = 1;
// Wie waldig ist es hier? Zahl der Bäume (auch Setzlinge) im Umkreis von 2 Schritten (0 bis 19)
function forestAt(i) {
  const near = new Set([i, ...nbIdx(i)]);
  for (const n of [...near]) for (const m of nbIdx(n)) near.add(m);
  let c = 0;
  for (const n of near) if (tree[n] > 0) c++;
  return c;
}
// Wild lebt überwiegend im Wald und am Waldrand: Plätze ohne Wald werden nur selten genommen
const ANIMAL_FOREST = 4;                                         // ab so vielen Bäumen in der Nähe gilt ein Platz als Wald
// near: Punkt, in dessen Umgebung (bis 10 Schritte) das Tier auftauchen soll – sonst irgendwo
function spawnAnimal(rnd, near) {
  for (let tries = 0; tries < 400; tries++) {
    let i = Math.floor(rnd() * N);
    if (near !== undefined) {
      const [nx, ny] = P(near), x = nx + Math.floor(rnd() * 21) - 10, y = ny + Math.floor(rnd() * 21) - 10;
      if (!inMap(x, y)) continue;
      i = idx(x, y);
    }
    if (!animalGround(i) || buildings.some(b => Math.abs(b.x - i % MAP_W) + Math.abs(b.y - Math.floor(i / MAP_W)) < 4)) continue;
    if (forestAt(i) < ANIMAL_FOREST && rnd() > 0.1) continue;     // ohne Wald nur in einem von zehn Fällen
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
// Tiere ziehen langsam umher: alle paar Sekunden ein Schritt zu einem Nachbarpunkt –
// bevorzugt dorthin, wo mehr Bäume stehen, so bleiben sie im Wald oder kehren dorthin zurück
function updateAnimals(dt) {
  for (const a of animals) {
    if (a.t < 1) { a.t = Math.min(1, a.t + dt / 1.2); a.phase += dt * 9; continue; }
    if (a.hunted) continue;
    a.timer -= dt;
    if (a.timer > 0) continue;
    a.timer = 2 + Math.random() * 5;
    const opts = nbIdx(a.i).filter(n => animalGround(n) && !roadDeg[n] && Math.abs(heights[n] - heights[a.i]) <= 2);
    if (!opts.length) continue;
    const w = opts.map(n => 0.3 + forestAt(n) ** 1.5);
    let r = Math.random() * w.reduce((s, v) => s + v, 0), k = 0;
    while (r > w[k] && k < opts.length - 1) r -= w[k++];
    a.from = a.i; a.i = opts[k]; a.t = 0;
  }
  for (let k = animalRespawn.length - 1; k >= 0; k--) {          // erlegte Tiere: nach einer Minute wandert ein neues aus der Umgebung zu
    const r = animalRespawn[k];
    r.t -= dt;
    if (r.t <= 0) { animalRespawn.splice(k, 1); spawnAnimal(Math.random, r.near); }
  }
}

// ---------- Bodenschätze ----------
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
