// Hügelwerk – militaer.js
// Abend 13: Militärgebäude und Landesgrenze.
// Das Hauptlager und jedes fertige Militärgebäude beanspruchen das Land im Umkreis ihres
// Radius (gezählt in Schritten über das Punktraster). Nur auf eigenem Land darf gebaut werden.
// Die Grenze wird als blaue Linie gezeichnet. Soldaten kommen an Abend 14 dazu.

// Alle Punkte bis R Schritte um den Punkt i (ohne Rücksicht auf Gelände)
function ringAround(i, R) {
  const seen = new Set([i]);
  let q = [i];
  for (let d = 0; d < R; d++) {
    const nq = [];
    for (const c of q) for (const n of nbIdx(c)) if (!seen.has(n)) { seen.add(n); nq.push(n); }
    q = nq;
  }
  return seen;
}
// Das Land, das ein Gebäude beansprucht
const claimArea = b => ringAround(idx(b.x, b.y), BUILDING_TYPES[b.type].radius);
const claims = b => !b.site && (b.type === 'hq' || BUILDING_TYPES[b.type].military);

// Eigenes Land neu bestimmen (nach Fertigstellen oder Abriss eines Militärgebäudes, beim Laden)
// land[i]: 0 = niemandes Land, 1 = deins, 2 = des Gegners (Abend 15).
// Wer zuerst da war, behält das Land: Gebäude in der Reihenfolge ihrer Fertigstellung (b.done).
// Wer zuerst Land beansprucht, behält es: Hauptlager zuerst, dann die jüngste Eroberung, dann nach Fertigstellung
const landKey = b => b.type === 'hq' ? -1e9 : b.won ? -1e6 - b.won : b.done !== undefined ? b.done : b.id;
function computeLand() {
  land.fill(0);
  const all = realmBuildings(1).concat(realmBuildings(2)).filter(claims).sort((a, b) => landKey(a) - landKey(b));
  for (const b of all) {                                         // das Gebäude selbst und seine Flagge gehören immer dem Besitzer
    const o = b.owner || 1;
    for (const [x, y] of [...footprint(b.x, b.y, BUILDING_TYPES[b.type].size), flagOf(b.x, b.y)]) if (inMap(x, y) && !land[idx(x, y)]) land[idx(x, y)] = o;
  }
  for (const b of all) { const o = b.owner || 1; for (const i of claimArea(b)) if (!land[i]) land[i] = o; }
  borderEdges = borderOf(1); foeBorderEdges = borderOf(2);
  computeSpots();
}
// Grenzlinie: ein Kantenstück zwischen zwei Punkten des Besitzers o, das sein Land von fremdem trennt
// (von den beiden Dreiecken an der Kante gehört genau eines ganz zu seinem Land)
function borderOf(o) {
  const out = [];
  for (let i = 0; i < land.length; i++) {
    if (land[i] !== o) continue;
    const ni = nbIdx(i);
    if (ni.length === 6 && ni.every(n => land[n] === o)) continue;   // mitten im Land
    for (const n of ni) {
      if (n < i || land[n] !== o) continue;
      const common = nbIdx(n).filter(m => ni.includes(m));       // die dritten Ecken der zwei Dreiecke
      const own = common.filter(m => land[m] === o).length;
      if (own < 2) out.push(i, n);
    }
  }
  return out;
}

// ---------- Zeichnen ----------
// Grenze: dunkler Rand, blaue Linie, darauf weiße Striche
function drawBorder(vis) {
  drawBorderLine(vis, borderEdges, 'rgba(10,20,50,0.55)', '#3d8bfd');
  drawBorderLine(vis, foeBorderEdges, 'rgba(40,10,60,0.6)', FOE.color);   // Grenze des Gegners: lila
}
function drawBorderLine(vis, edges, dark, color) {
  if (!edges.length) return;
  const path = () => {
    ctx.beginPath();
    for (let k = 0; k < edges.length; k += 2) {
      const a = edges[k], b = edges[k + 1];
      if (!vis(a) && !vis(b)) continue;
      const [ax, ay] = P(a), [bx, by] = P(b);
      ctx.moveTo(px(ax, ay), py(ax, ay)); ctx.lineTo(px(bx, by), py(bx, by));
    }
  };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  path(); ctx.strokeStyle = dark; ctx.lineWidth = 5; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.stroke();
  ctx.setLineDash([3, 5]); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
}
// Militärgebäude: Steinbau mit Zinnen, je nach Größe Türme, oben eine blaue Fahne
function drawMilitary(b, T, bx, by, w, h, roofH) {
  const bad = b.ghost && !b.ok, wall = bad ? '#c33' : T.wall, roof = bad ? '#811' : T.roof;
  const merlons = (x0, top, width, ww) => {                     // Zinnen auf einer Mauer
    const n = Math.max(2, Math.round(width / 5)), cw = width / (2 * n - 1);
    ctx.fillStyle = ww;
    for (let k = 0; k < n; k++) ctx.fillRect(x0 + k * 2 * cw, top - 3, cw, 3);
  };
  const stones = (x0, y0, width, height) => {                   // Steinfugen
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 0.6; ctx.beginPath();
    for (let y = y0 + 4; y < y0 + height; y += 4) { ctx.moveTo(x0, y); ctx.lineTo(x0 + width, y); }
    ctx.stroke();
  };
  const tall = T.towers.length === 1 && T.size === 1;           // Wachturm: ein hoher schmaler Turm
  const mh = tall ? h * 0.55 : h;                               // Höhe der Mauer
  ctx.fillStyle = wall; ctx.fillRect(bx - w / 2, by - mh, w, mh);
  stones(bx - w / 2, by - mh, w, mh);
  merlons(bx - w / 2, by - mh, w, wall);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(bx - w / 2, by - mh, w, mh);
  let flagX = bx, flagY = by - mh - 3;
  for (const f of T.towers) {                                   // Türme mit spitzem Dach
    const tw = tall ? w * 0.62 : w * 0.28, tx = bx + f * w - tw / 2;
    const th = tall ? h + roofH * 0.3 : h + roofH * 0.35 + (f === 0 && T.towers.length === 3 ? 5 : 0);
    ctx.fillStyle = wall; ctx.fillRect(tx, by - th, tw, th);
    stones(tx, by - th, tw, th);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(tx, by - th, tw, th);
    ctx.fillStyle = '#2a1e14'; ctx.fillRect(tx + tw / 2 - 1, by - th + 4, 2, 3.5);   // Schießscharte
    ctx.fillStyle = roof;
    ctx.beginPath(); ctx.moveTo(tx - 1.5, by - th); ctx.lineTo(tx + tw / 2, by - th - roofH * 0.7); ctx.lineTo(tx + tw + 1.5, by - th); ctx.fill();
    if (by - th - roofH * 0.7 < flagY) { flagX = tx + tw / 2; flagY = by - th - roofH * 0.7; }
  }
  // Tor mit Rundbogen
  const gw = Math.min(8, w * 0.28), gh = Math.min(9, mh * 0.6);
  ctx.fillStyle = '#2a1e14';
  ctx.beginPath(); ctx.moveTo(bx - gw / 2, by); ctx.lineTo(bx - gw / 2, by - gh + gw / 2);
  ctx.arc(bx, by - gh + gw / 2, gw / 2, Math.PI, 0); ctx.lineTo(bx + gw / 2, by); ctx.fill();
  // Fahne
  if (!b.site || b.site.progress >= 1) {
    const t = performance.now() / 300, wave = Math.sin(t + b.id) * 1.2;
    ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(flagX, flagY); ctx.lineTo(flagX, flagY - 9); ctx.stroke();
    ctx.fillStyle = bad ? '#811' : b.owner === 2 ? FOE.color : '#2f6fe0';
    ctx.beginPath(); ctx.moveTo(flagX, flagY - 9); ctx.quadraticCurveTo(flagX + 4, flagY - 9.5 + wave, flagX + 8, flagY - 7.5 + wave);
    ctx.lineTo(flagX, flagY - 5.5); ctx.fill();
  }
}
