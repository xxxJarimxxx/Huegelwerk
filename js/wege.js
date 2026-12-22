// Hügelwerk – wege.js
// Wegenetz: Wege planen, bauen, Flaggen und Abriss.

// ---------- Wegenetz: Regeln und Bauen ----------
const N = MAP_W * MAP_H;
const P = i => [i % MAP_W, Math.floor(i / MAP_W)];          // Index -> [x, y]
const edgeKey = (a, b) => a < b ? a * N + b : b * N + a;
const hasEdge = (a, b) => roadEdges.has(edgeKey(a, b));
const nbIdx = i => neighbors(...P(i)).filter(([a, b]) => inMap(a, b)).map(([a, b]) => idx(a, b));
const isNode = i => roadDeg[i] > 0 || flagOwner[i] > 0;      // Wegpunkt oder Gebäude-Eingang
// Kann man auf diesem Punkt laufen? (kein Wasser, überwiegend begehbares Gelände)
function walkable(i) {
  if (heights[i] <= WATER_LEVEL) return false;
  const around = trisAround(...P(i));
  return around.filter(t => TERRAIN[t].walk).length * 2 >= around.length;
}
// Darf ein Teilstück von a nach b gebaut werden? '' = ja, sonst der Grund
function stepProblem(a, b) {
  if (hasEdge(a, b)) return 'Hier liegt schon ein Weg';
  if (!walkable(b)) return 'Dort kann man nicht gehen';
  if (land[b] !== ME) return land[b] && ME === 1 ? `Dort ist das Land von ${FOE.name}` : 'Dort ist nicht dein Land';
  if (Math.abs(heights[a] - heights[b]) > MAX_ROAD_SLOPE) return 'Zu steil für einen Weg';
  if (occupied[b] && !flagOwner[b]) return 'Dort steht ein Gebäude';
  if (tree[b] > 0) return 'Dort steht ein Baum';
  if (rock[b] > 0) return 'Dort liegt ein Felsen';
  if (crop[b] > 0) return 'Dort ist ein Getreidefeld';
  return '';
}
// Kürzesten erlaubten Weg vom Punkt 'from' zum Punkt 'to' suchen (Breitensuche).
// Unterwegs darf der Weg keine anderen Wegpunkte berühren – nur am Ziel.
function findPath(from, to, avoid) {
  if (from === to) return null;
  const prev = new Map([[from, -1]]);
  let queue = [from], steps = 0;
  while (queue.length && steps < 8000) {
    const next = [];
    for (const cur of queue) {
      for (const n of nbIdx(cur)) {
        steps++;
        if (prev.has(n) || avoid.has(n) || stepProblem(cur, n)) continue;
        if (n !== to && isNode(n)) continue;
        prev.set(n, cur);
        if (n === to) {
          const path = [];
          for (let c = to; c !== from; c = prev.get(c)) path.push(c);
          return path.reverse();
        }
        next.push(n);
      }
    }
    queue = next;
  }
  return null;
}
// Grund, warum ein Ziel nicht erreichbar ist (für die Meldung)
function whyNoPath(from, to) {
  const near = nbIdx(from).includes(to) ? stepProblem(from, to) : '';
  return near || 'Dorthin führt kein Weg – zu steil, Wasser oder blockiert';
}
// Ein Tipp im Modus „Weg bauen“
function roadTap(i) {
  if (!draft) {
    if (!isNode(i)) { toast('Beginne den Weg an einer Flagge oder einem Weg', false); return; }
    draft = [i]; preview = null; return;
  }
  const at = draft.indexOf(i);
  if (at === 0) { draft = null; preview = null; toast('Weg abgebrochen', false); return; }
  if (at > 0 && at === draft.length - 1) {                      // noch einmal aufs Ende: Weg endet hier mit einer Flagge
    commitRoad(); toast('Weg gebaut – am Ende steht jetzt eine Flagge', true); return;
  }
  if (at > 0) { draft = draft.slice(0, at + 1); return; }      // zurück bis zu diesem Punkt
  const last = draft[draft.length - 1];
  const path = findPath(last, i, new Set(draft));
  if (!path) { toast(whyNoPath(last, i), false); return; }
  draft = draft.concat(path);
  preview = null;
  if (isNode(i)) commitRoad();                                  // an Flagge/Weg angeschlossen
}
function commitRoad() {
  for (let k = 1; k < draft.length; k++) {
    roadEdges.add(edgeKey(draft[k - 1], draft[k]));
    roadDeg[draft[k - 1]]++; roadDeg[draft[k]]++;
  }
  rebuildNetwork();
  if (ME === 1) sfx('road');
  toast(`Weg gebaut: ${draft.length - 1} Feld${draft.length - 1 === 1 ? '' : 'er'} lang`, true);
  draft = null; preview = null;
  computeSpots();
}
// Welche Teilstücke gehören zum Wegabschnitt an Punkt i? Ein Abschnitt reicht
// von Kreuzung/Flagge bis zur nächsten Kreuzung/Flagge.
function roadChainAt(i) {
  const out = new Set();
  for (const n of nbIdx(i)) {
    if (!hasEdge(i, n)) continue;
    let prev = i, cur = n;
    while (true) {
      const k = edgeKey(prev, cur);
      if (out.has(k)) break;
      out.add(k);
      if (flagOwner[cur] || userFlag[cur] || roadDeg[cur] !== 2) break;
      const nxt = nbIdx(cur).find(m => m !== prev && hasEdge(cur, m));
      if (nxt === undefined) break;
      prev = cur; cur = nxt;
    }
  }
  return out;
}
function removeRoad(keys, quiet) {
  for (const k of keys) {
    roadEdges.delete(k);
    roadDeg[Math.floor(k / N)]--; roadDeg[k % N]--;
  }
  for (let i = 0; i < N; i++) if (!roadDeg[i]) userFlag[i] = 0;
  rebuildNetwork();
  computeSpots();
  if (!quiet) toast(`Weg abgerissen: ${keys.size} Feld${keys.size === 1 ? '' : 'er'} lang`, true);
}
// Nächster Wegpunkt an dieser Weltposition (für das Abreißen)
function roadPointAt(wx, wy) {
  const p = pickPoint(wx, wy);
  return p && roadDeg[idx(p.x, p.y)] ? idx(p.x, p.y) : -1;
}
