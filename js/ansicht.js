// Hügelwerk – ansicht.js
// Meldungen, Kamera (Verschieben/Zoomen) und das Zeichnen von Wegen, Gebäuden, Figuren und Bäumen.

const msgEl = document.getElementById('msg');
let msgTimer = 0;
function toast(text, ok) {
  msgEl.textContent = text; msgEl.className = 'msg show' + (ok ? ' ok' : '');
  clearTimeout(msgTimer); msgTimer = setTimeout(() => msgEl.className = 'msg' + (ok ? ' ok' : ''), 1800);
}

// ---------- Kamera ----------
const cam = { x: 0, y: 0, zoom: 1 };
let W = 0, H = 0, dpr = 1;
function resize() {
  dpr = window.devicePixelRatio || 1;
  W = canvas.clientWidth; H = canvas.clientHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  draw();
}
function centerCamera() {
  const hq = buildings.find(b => b.type === 'hq');                 // auf das Hauptlager schauen
  cam.x = hq ? px(hq.x, hq.y) : WORLD_W / 2; cam.y = hq ? py(hq.x, hq.y) : WORLD_H / 2; cam.zoom = 0.8;
}
function clampCamera() {
  cam.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, cam.zoom));
  cam.x = Math.min(WORLD_W, Math.max(0, cam.x));
  cam.y = Math.min(WORLD_H, Math.max(0, cam.y));
}
const screenToWorld = (sx, sy) => ({ x: cam.x + (sx - W / 2) / cam.zoom, y: cam.y + (sy - H / 2) / cam.zoom });
function zoomAt(sx, sy, factor) {
  const before = screenToWorld(sx, sy);
  cam.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, cam.zoom * factor));
  const after = screenToWorld(sx, sy);
  cam.x += before.x - after.x; cam.y += before.y - after.y;
  clampCamera(); draw();
}

// Welcher Punkt liegt unter dieser Stelle? (Höhe verschiebt Punkte nach oben,
// darum prüfen wir mehrere Reihen und nehmen den nächstgelegenen.)
function pickPoint(wx, wy) {
  const r0 = Math.floor((wy - TOP) / TH) - 1;
  const r1 = r0 + Math.ceil(MAX_H * HSTEP / TH) + 3;
  let best = null, bestD = Infinity;
  for (let y = Math.max(0, r0); y <= Math.min(MAP_H - 1, r1); y++) {
    const cx = Math.round((wx - TW / 2 - ((y & 1) ? TW / 2 : 0)) / TW);
    for (let x = Math.max(0, cx - 1); x <= Math.min(MAP_W - 1, cx + 1); x++) {
      const dd = (px(x, y) - wx) ** 2 + ((py(x, y) - wy) * 1.6) ** 2;
      if (dd < bestD) { bestD = dd; best = { x, y }; }
    }
  }
  return bestD < (TW * 0.8) ** 2 ? best : null;
}

// ---------- Zeichnen ----------
let hover = null;
function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#1d2a1a'; ctx.fillRect(0, 0, W, H);
  ctx.setTransform(dpr * cam.zoom, 0, 0, dpr * cam.zoom,
    dpr * (W / 2 - cam.x * cam.zoom), dpr * (H / 2 - cam.y * cam.zoom));
  ctx.imageSmoothingEnabled = cam.zoom < 1.5;
  ctx.drawImage(terrain, 0, 0);

  // Sichtbarer Bereich in Punkten (für Raster und Zahlen)
  const tl = screenToWorld(0, 0), brc = screenToWorld(W, H);
  const y0 = Math.max(0, Math.floor((tl.y - TOP) / TH) - 1);
  const y1 = Math.min(MAP_H - 1, Math.ceil((brc.y - TOP + MAX_H * HSTEP) / TH) + 1);
  const x0 = Math.max(0, Math.floor(tl.x / TW) - 1), x1 = Math.min(MAP_W - 1, Math.ceil(brc.x / TW) + 1);

  if (showHeights && cam.zoom >= 0.7) {
    // Dreiecksraster als feine Linien
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1 / cam.zoom;
    ctx.beginPath();
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      for (const [a, b] of neighbors(x, y).slice(1, 2).concat(neighbors(x, y).slice(4))) {
        if (!inMap(a, b)) continue;
        ctx.moveTo(px(x, y), py(x, y)); ctx.lineTo(px(a, b), py(a, b));
      }
    }
    ctx.stroke();
    // Höhenzahl an jedem Punkt
    ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const h = heights[idx(x, y)];
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath(); ctx.arc(px(x, y), py(x, y), 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(h, px(x, y), py(x, y) + 0.5);
    }
  }
  // Getreidefelder flach auf dem Boden: jung grün, reif goldgelb, mit Furchen
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, y);
    if (crop[i] > 0) drawCrop(i, x, y);
  }
  // Arbeitsbereich des angetippten Gebäudes bzw. Suchbereich des Geologen leicht farbig unterlegen
  const selB = selected && buildings.find(b => b.id === selected);
  const area = selB && workArea(selB);
  if (area) drawArea(area, BUILDING_TYPES[selB.type].area);
  if (tool === 'geologist' && geoPreview >= 0) drawArea(geoArea(geoPreview), [190, 130, 255]);
  // Bauplätze anzeigen, solange ein Gebäude gewählt ist
  if (isBuildTool() && cam.zoom >= 0.45) {
    const need = BUILDING_TYPES[tool].size, oreType = BUILDING_TYPES[tool].ore;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const sz = oreType ? (known[idx(x, y)] && !whyNot(x, y, 1, oreType) ? 1 : 0) : spots[idx(x, y)];
      if (sz < need) continue;
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.strokeStyle = 'rgba(0,60,0,0.8)'; ctx.lineWidth = 1;
      const r = 2 + sz * 1.3;
      ctx.beginPath(); ctx.arc(px(x, y), py(x, y), r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
  // Wege zeichnen: erst ein dunkler Rand, dann der helle Sandweg
  const vis = (i) => { const [x, y] = P(i); return x >= x0 - 1 && x <= x1 + 1 && y >= y0 - 1 && y <= y1 + 1; };
  const line = (keys, width, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.beginPath();
    for (const k of keys) {
      const a = Math.floor(k / N), b = k % N;
      if (!vis(a) && !vis(b)) continue;
      const [ax, ay] = P(a), [bx, by] = P(b);
      ctx.moveTo(px(ax, ay), py(ax, ay)); ctx.lineTo(px(bx, by), py(bx, by));
    }
    ctx.stroke();
  };
  line(roadEdges, 7, 'rgba(70,45,20,0.75)');
  line(roadEdges, 4.5, '#d8b77a');
  if (roadTarget) line(roadTarget, 5, '#e0281c');
  // Flaggen auf Wegen (Kreuzungen, Wegenden, selbst gesetzte) sind gelb; Gebäude-Eingänge zeichnet das Gebäude
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, y);
    if (!isStop(i) || flagOwner[i]) continue;
    const X = px(x, y), Y = py(x, y);
    {
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X, Y - 11); ctx.stroke();
      ctx.fillStyle = '#f2c230'; ctx.beginPath(); ctx.moveTo(X, Y - 11); ctx.lineTo(X + 7, Y - 8.5); ctx.lineTo(X, Y - 6); ctx.fill();
    }
  }
  // Weg im Entwurf (gestrichelt), mit Vorschau bis zur Maus
  if (draft) {
    const pts = draft.concat(preview || []);
    ctx.setLineDash([6, 4]); ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.strokeStyle = '#fff6c0'; ctx.beginPath();
    pts.forEach((i, k) => { const [x, y] = P(i); k ? ctx.lineTo(px(x, y), py(x, y)) : ctx.moveTo(px(x, y), py(x, y)); });
    ctx.stroke(); ctx.setLineDash([]);
    const [sx0, sy0] = P(draft[0]);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px(sx0, sy0), py(sx0, sy0), 7, 0, Math.PI * 2); ctx.stroke();
  }
  // Im Wegebau-Modus alle möglichen Startpunkte (Flaggen und Wegpunkte) hervorheben
  if (tool === 'road' && !draft) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.5;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (isNode(idx(x, y))) {
      ctx.beginPath(); ctx.arc(px(x, y), py(x, y), 5, 0, Math.PI * 2); ctx.stroke();
    }
  }
  // Waren, die an Wegpunkten liegen und auf ihren Träger warten
  const waiting = new Map();
  for (const g of goods) if (g.node !== null) { if (!waiting.has(g.node)) waiting.set(g.node, []); waiting.get(g.node).push(g); }
  for (const [node, list] of waiting) {
    const [x, y] = P(node);
    if (x < x0 - 1 || x > x1 + 1 || y < y0 - 1 || y > y1 + 1) continue;
    list.forEach((g, k) => {
      const ox = -9 + (k % 4) * 4.5, oy = 2 - Math.floor(k / 4) * 4;
      ctx.fillStyle = g.color; ctx.fillRect(px(x, y) + ox, py(x, y) + oy - 3.5, 4, 3.5);
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 0.6; ctx.strokeRect(px(x, y) + ox, py(x, y) + oy - 3.5, 4, 3.5);
    });
  }
  // Gebäude und Träger von hinten nach vorne zeichnen
  const ghost = isBuildTool() && hover ? { type: tool, x: hover.x, y: hover.y, ghost: true, ok: !whyNotType(hover.x, hover.y, tool) } : null;
  const list = buildings.slice();
  if (ghost) list.push(ghost);
  const scene = list.map(b => ({ y: py(b.x, b.y), draw: () => drawBuilding(b) }));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, y);
    if (tree[i] > 0) { const X = px(x, y), Y = py(x, y); scene.push({ y: Y, draw: () => drawTree(i, X, Y) }); }
    if (rock[i] > 0) { const X = px(x, y), Y = py(x, y); scene.push({ y: Y, draw: () => drawRock(i, X, Y) }); }
    if (known[i] && !occupied[i]) { const X = px(x, y), Y = py(x, y); scene.push({ y: Y, draw: () => drawMarker(i, X, Y) }); }
  }
  for (const wk of workers) {
    if (!['out', 'work', 'back', 'toSite', 'wait', 'build', 'leave', 'pick'].includes(wk.state)) continue;
    const atSite = wk.state === 'wait' || wk.state === 'build';         // Bauarbeiter steht an der Baustelle
    const p = wk.path, u = atSite ? p.length - 2 : wk.u, k = Math.min(Math.floor(u), p.length - 2), f = u - k;
    const [ax, ay] = P(p[Math.max(0, k)]), [bx, by] = P(p[Math.min(p.length - 1, k + 1)]);
    let X = px(ax, ay) + (px(bx, by) - px(ax, ay)) * f, Y = py(ax, ay) + (py(bx, by) - py(ax, ay)) * f;
    if (wk.state === 'work') X -= 6;                                  // steht neben dem Baum
    if (atSite) { X -= 9; Y -= 2; }                                     // steht neben dem Bauplatz
    scene.push({ y: Y + 0.5, draw: () => drawWorker(wk, X, Y) });
  }
  for (const a of animals) {                                         // Wildtiere
    const [ax, ay] = P(a.from), [bx, by] = P(a.i);
    if (bx < x0 - 1 || bx > x1 + 1 || by < y0 - 1 || by > y1 + 1) continue;
    const X = px(ax, ay) + (px(bx, by) - px(ax, ay)) * a.t, Y = py(ax, ay) + (py(bx, by) - py(ax, ay)) * a.t;
    const dir = px(bx, by) >= px(ax, ay) ? 1 : -1;
    scene.push({ y: Y, draw: () => drawAnimal(a, X, Y, dir) });
  }
  for (const c of carriers.values()) {
    const p = c.sec.path, k = Math.min(Math.floor(c.u), c.sec.len - 1), f = c.u - k;
    const [ax, ay] = P(p[k]), [bx, by] = P(p[k + 1]);
    if ((ax < x0 - 1 || ax > x1 + 1 || ay < y0 - 1 || ay > y1 + 1) && (bx < x0 - 1 || bx > x1 + 1 || by < y0 - 1 || by > y1 + 1)) continue;
    const X = px(ax, ay) + (px(bx, by) - px(ax, ay)) * f, Y = py(ax, ay) + (py(bx, by) - py(ax, ay)) * f;
    scene.push({ y: Y, draw: () => drawCarrier(c, X, Y) });
  }
  scene.sort((a, b) => a.y - b.y);
  for (const o of scene) o.draw();
  // Punkt unter der Maus
  if (hover) {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / cam.zoom;
    ctx.beginPath(); ctx.arc(px(hover.x, hover.y), py(hover.x, hover.y), 6, 0, Math.PI * 2); ctx.stroke();
  }
  info.textContent = `Zoom ${Math.round(cam.zoom * 100)} %` +
    (hover ? ` · Punkt ${hover.x},${hover.y} · Höhe ${heights[idx(hover.x, hover.y)]} · ` +
      [...new Set(trisAround(hover.x, hover.y))].map(t => TERRAIN[t].name).join(', ') : '') +
    (showHeights && cam.zoom < 0.7 ? ' · zum Anzeigen der Höhen hineinzoomen' : '') +
    ` · ${carriers.size} Träger, ${goods.length} Waren unterwegs` +
    (tool === 'flag' ? ' · Tippe auf einen Weg, um ihn mit einer Flagge zu teilen' : '') +
    (tool === 'geologist' ? (geoPreview >= 0 ? ' · Lila = Suchbereich · noch einmal auf die Flagge tippen, um den Geologen zu schicken' : ' · Tippe auf eine Flagge am Berg, um den Suchbereich zu sehen') + ' · Schilder: schwarz Kohle, rot Eisenerz, gelb Gold, blaugrau Granit, weiß nichts' : '') +
    (isBuildTool() && BUILDING_TYPES[tool].ore ? ' · Bergwerke nur dort, wo ein passendes Schild des Geologen steht' : '') +
    (tool === 'road' ? (draft ? ` · Weg: ${draft.length - 1} Felder – tippe weiter bis zu einer Flagge oder einem Weg – oder tippe noch einmal aufs Ende, um dort mit einer Flagge aufzuhören` : ' · Tippe auf eine Flagge, um einen Weg zu beginnen') : '');
}
// Schild des Geologen: Pfahl mit Farbtafel (weiß = nichts gefunden), Größe nach Menge
function drawMarker(i, X, Y) {
  const o = oreAmt[i] ? ore[i] : 0, big = o ? 1 + 0.8 * oreAmt[i] / ORES[o].max : 0.8;   // volles Vorkommen = größtes Schild
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X, Y - 10 * big); ctx.stroke();
  ctx.fillStyle = ORES[o].col; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 0.8;
  ctx.fillRect(X - 3.5 * big, Y - 14 * big, 7 * big, 5 * big); ctx.strokeRect(X - 3.5 * big, Y - 14 * big, 7 * big, 5 * big);
}
function drawCrop(i, x, y) {
  const X = px(x, y), Y = py(x, y), c = crop[i];
  const order = [0, 2, 3, 1, 5, 4];                          // links, oben links, oben rechts, rechts, unten rechts, unten links
  const nb = neighbors(x, y);
  ctx.beginPath();
  order.forEach((k, n) => { const [a, b] = nb[k]; const vx = X + (px(a, b) - X) * 0.48, vy = Y + (py(a, b) - Y) * 0.48;
    n ? ctx.lineTo(vx, vy) : ctx.moveTo(vx, vy); });
  ctx.closePath();
  const g = [Math.round(110 + 116 * c), Math.round(160 + 32 * c), Math.round(60 + 19 * c)];
  ctx.fillStyle = `rgb(${g[0]},${g[1]},${g[2]})`; ctx.fill();
  ctx.strokeStyle = 'rgba(80,60,20,0.45)'; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.strokeStyle = c >= 1 ? 'rgba(150,110,30,0.7)' : 'rgba(60,100,30,0.55)'; ctx.lineWidth = 0.7;
  ctx.beginPath();                                               // Furchen / Halme
  for (let k = -2; k <= 2; k++) { ctx.moveTo(X - 7 + k * 1.5, Y + k * 1.6); ctx.lineTo(X + 7 + k * 1.5, Y + k * 1.6 - 2.5); }
  ctx.stroke();
}
// Bereich (Menge von Punkten) halbtransparent füllen und mit einer Randlinie umziehen
function drawArea(area, [r, g, b]) {
  const edges = new Map(), fill = new Path2D();
  for (const i of area) {
    const [x, y] = P(i);
    for (let k = 0; k < 2; k++) {                 // jedes Dreieck gehört genau einem Punkt (seiner linken oberen Ecke)
      const v = triVerts(x, y, k);
      if (!v || !v.every(([a, c]) => area.has(idx(a, c)))) continue;
      fill.moveTo(px(...v[0]), py(...v[0])); fill.lineTo(px(...v[1]), py(...v[1])); fill.lineTo(px(...v[2]), py(...v[2])); fill.closePath();
      for (let e = 0; e < 3; e++) {               // Kanten zählen: nur einmal vorkommende Kanten bilden den Rand
        const p = idx(...v[e]), q = idx(...v[(e + 1) % 3]), key = Math.min(p, q) * N + Math.max(p, q);
        edges.set(key, (edges.get(key) || 0) + 1);
      }
    }
  }
  ctx.fillStyle = `rgba(${r},${g},${b},0.22)`; ctx.fill(fill);
  ctx.strokeStyle = `rgba(${r},${g},${b},0.8)`; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.beginPath();
  for (const [key, n] of edges) {
    if (n !== 1) continue;
    const [ax, ay] = P(Math.floor(key / N)), [bx, by] = P(key % N);
    ctx.moveTo(px(ax, ay), py(ax, ay)); ctx.lineTo(px(bx, by), py(bx, by));
  }
  ctx.stroke();
}
// Wildtier: brauner Körper, heller Bauch, Kopf mit kleinem Geweih
function drawAnimal(a, X, Y, dir) {
  const leg = a.t < 1 ? Math.sin(a.phase) * 1.5 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(X, Y, 5, 1.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a2f18'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(X - 3, Y - 4); ctx.lineTo(X - 3 - leg, Y); ctx.moveTo(X + 3, Y - 4); ctx.lineTo(X + 3 + leg, Y); ctx.stroke();
  ctx.fillStyle = '#8a5a30'; ctx.beginPath(); ctx.ellipse(X, Y - 5.5, 4.8, 2.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d8b48a'; ctx.beginPath(); ctx.ellipse(X, Y - 4.4, 3, 0.9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a4c26'; ctx.beginPath(); ctx.ellipse(X + dir * 5, Y - 8.2, 1.9, 1.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(X + dir * 3.5, Y - 6.5); ctx.lineTo(X + dir * 4.5, Y - 8.5); ctx.lineTo(X + dir * 3, Y - 6); ctx.fill();
  ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(X + dir * 5, Y - 9.5); ctx.lineTo(X + dir * 4, Y - 12); ctx.moveTo(X + dir * 5.4, Y - 9.5); ctx.lineTo(X + dir * 7, Y - 11.5); ctx.stroke();
}
// Welches Geologen-Schild liegt an dieser Weltposition? (Die Tafel steht über dem Punkt.)
function markerAt(wx, wy) {
  const p = pickPoint(wx, wy);
  if (!p) return -1;
  const cand = [idx(p.x, p.y), ...nbIdx(idx(p.x, p.y))];
  for (const i of cand) {
    if (!known[i] || occupied[i]) continue;
    const [x, y] = P(i), X = px(x, y), Y = py(x, y);
    if (wx >= X - 7 && wx <= X + 7 && wy >= Y - 20 && wy <= Y + 3) return i;
  }
  return -1;
}
// Text zu einem Schild
function markerInfo(i) {
  if (!ore[i] || !oreAmt[i]) return 'Schild des Geologen: Hier hat er nichts gefunden';
  return `Schild des Geologen: ${ORES[ore[i]].name} – noch ${oreAmt[i]} Ladungen im Berg`;
}
// Felsen: zwei, drei graue Brocken; je weniger Steine übrig sind, desto kleiner
function drawRock(i, X, Y) {
  const s = (0.75 + rock[i] * 0.09) * treeVar(i), flip = (i % 2) ? 1 : -1;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(X + 2 * s, Y + 0.5, 8 * s, 2.8 * s, 0, 0, Math.PI * 2); ctx.fill();
  const lump = (dx, dy, r, c1, c2) => {
    ctx.fillStyle = c1; ctx.beginPath();
    ctx.moveTo(X + dx - r, Y + dy); ctx.lineTo(X + dx - r * 0.7, Y + dy - r * 0.9); ctx.lineTo(X + dx + r * 0.1, Y + dy - r * 1.25);
    ctx.lineTo(X + dx + r * 0.8, Y + dy - r * 0.7); ctx.lineTo(X + dx + r, Y + dy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c2; ctx.beginPath();                                  // helle Kante oben links
    ctx.moveTo(X + dx - r * 0.7, Y + dy - r * 0.9); ctx.lineTo(X + dx + r * 0.1, Y + dy - r * 1.25); ctx.lineTo(X + dx, Y + dy - r * 0.5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(30,30,30,0.5)'; ctx.lineWidth = 0.6; ctx.beginPath();
    ctx.moveTo(X + dx - r, Y + dy); ctx.lineTo(X + dx - r * 0.7, Y + dy - r * 0.9); ctx.lineTo(X + dx + r * 0.1, Y + dy - r * 1.25);
    ctx.lineTo(X + dx + r * 0.8, Y + dy - r * 0.7); ctx.lineTo(X + dx + r, Y + dy); ctx.stroke();
  };
  lump(-3 * s * flip, -0.5, 5 * s, '#8d8a84', '#b9b5ad');
  if (rock[i] > 2) lump(3.5 * s * flip, 0.5, 4 * s, '#7c7973', '#a8a49c');
  if (rock[i] > 5) lump(0, 1.5, 3 * s, '#96938c', '#c4c0b7');
}
// Baum: Stamm und zwei Kronen; Setzlinge sind kleiner
function drawTree(i, X, Y) {
  const s = (0.3 + 0.7 * tree[i]) * treeVar(i), dark = (i % 3) === 0;
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(X + 2 * s, Y, 6 * s, 2.2 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5a3a1e'; ctx.fillRect(X - 1 * s, Y - 7 * s, 2 * s, 7 * s);
  ctx.fillStyle = dark ? '#24561f' : '#2f6b2a';
  ctx.beginPath(); ctx.arc(X, Y - 11 * s, 6 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = dark ? '#3b7a2e' : '#4f9a3f';
  ctx.beginPath(); ctx.arc(X - 1.8 * s, Y - 12.5 * s, 3.4 * s, 0, Math.PI * 2); ctx.fill();
}
// Arbeiter: wie ein Träger, aber mit eigener Farbe; der Holzfäller schwingt die Axt
const SHIRTS = { woodcutter: '#9c3d2a', forester: '#3f7a35', builder: '#d9a21b', quarry: '#6d6a78', geologist: '#7a4fa0', farm: '#c9a33a', fisher: '#3a6ea5', hunter: '#55602a' };
function drawWorker(wk, X, Y) {
  const moving = !['work', 'wait', 'build'].includes(wk.state);
  const fake = { u: moving ? 0 : 1, target: moving ? 1 : 1, phase: wk.phase, good: wk.carry ? { color: GOODS[wk.carry].color } : null };
  drawCarrier(fake, X, Y, SHIRTS[wk.kind]);
  if (wk.state === 'build') {                                          // Hammer schwingen
    const a = Math.sin(wk.phase) * 0.9 - 0.4;
    ctx.strokeStyle = '#4a3020'; ctx.lineWidth = 1.2;
    const hx = X + 2 + Math.cos(a) * 5, hy = Y - 7 + Math.sin(a) * 5;
    ctx.beginPath(); ctx.moveTo(X + 2, Y - 7); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.fillStyle = '#555'; ctx.fillRect(hx - 1.2, hy - 1.2, 2.4, 2.4);
  }
  if (wk.state === 'work') {
    const a = Math.sin(wk.phase) * 0.9;
    ctx.strokeStyle = '#4a3020'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(X + 2, Y - 7); ctx.lineTo(X + 2 + Math.cos(a - 0.6) * 6, Y - 7 + Math.sin(a - 0.6) * 6); ctx.stroke();
  }
}
// Träger als kleine Figur: Beine, Körper, Kopf; beim Laufen wippt er
function drawCarrier(c, X, Y, shirt) {
  const moving = c.u !== c.target, bob = moving ? Math.abs(Math.sin(c.phase)) * 1.2 : 0;
  const leg = moving ? Math.sin(c.phase) * 1.6 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(X, Y, 3.5, 1.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3b2a1c'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(X - 0.8, Y - 4 - bob); ctx.lineTo(X - 0.8 - leg, Y); ctx.moveTo(X + 0.8, Y - 4 - bob); ctx.lineTo(X + 0.8 + leg, Y); ctx.stroke();
  ctx.fillStyle = shirt || '#2f5d9e'; ctx.fillRect(X - 2.2, Y - 8.5 - bob, 4.4, 5);   // Kittel
  ctx.fillStyle = '#f0c9a0'; ctx.beginPath(); ctx.arc(X, Y - 10.3 - bob, 1.9, 0, Math.PI * 2); ctx.fill();   // Kopf
  if (c.good) {                                                                        // Ware auf dem Kopf
    ctx.fillStyle = c.good.color; ctx.fillRect(X - 2.5, Y - 16 - bob, 5, 3.8);
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 0.6; ctx.strokeRect(X - 2.5, Y - 16 - bob, 5, 3.8);
  }
}
// Platzhalter-Gebäude: ein Kasten mit Dach, darunter die Flagge am Eingang
function drawBuilding(b) {
  const T = BUILDING_TYPES[b.type], sz = T.size;
  const w = HOUSE.w[sz], h = HOUSE.h[sz], roofH = HOUSE.roof[sz];
  const doom = tool === 'demolish' && b.id === demolishTarget;  // zum Abriss markiert
  const bx = px(b.x, b.y), by = py(b.x, b.y);
  ctx.globalAlpha = b.ghost ? 0.6 : 1;
  // Flagge am Eingang
  const [fx, fy] = flagOf(b.x, b.y);
  const fpx = px(fx, fy), fpy = py(fx, fy);
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(fpx, fpy); ctx.lineTo(fpx, fpy - 12); ctx.stroke();
  ctx.fillStyle = '#c8281e'; ctx.beginPath(); ctx.moveTo(fpx, fpy - 12); ctx.lineTo(fpx + 8, fpy - 9.5); ctx.lineTo(fpx, fpy - 7); ctx.fill();
  // Schatten
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(bx + 3, by, w * 0.6, 4 + sz, 0, 0, Math.PI * 2); ctx.fill();
  const site = b.site, prog = site ? site.progress : 1;
  if (site) {
    // Baustelle: Erdfläche, vier Pfosten und das gelieferte Material daneben
    ctx.fillStyle = '#8a6a44';
    ctx.beginPath(); ctx.ellipse(bx, by - 1, w * 0.62, 4.5 + sz, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = 1.5;
    for (const [dx, dy] of [[-w / 2, -2], [w / 2, -2], [-w / 2 + 3, 2], [w / 2 - 3, 2]]) {
      ctx.beginPath(); ctx.moveTo(bx + dx, by + dy); ctx.lineTo(bx + dx, by + dy - 6); ctx.stroke();
    }
    drawMaterial(b, bx - w / 2 - 6, by + 2);
  }
  if (prog > 0) {
    // Das Haus wächst von unten nach oben: alles über der aktuellen Bauhöhe wird abgeschnitten
    ctx.save();
    if (prog < 1) { ctx.beginPath(); ctx.rect(bx - w, by - (h + roofH) * prog, w * 2, (h + roofH) * prog + 6); ctx.clip(); }
    drawHouseBody(b, T, bx, by, w, h, roofH);
    ctx.restore();
    if (prog < 1) {                                                   // Baugerüst
      ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 1;
      ctx.strokeRect(bx - w / 2 - 2, by - h - 2, w + 4, h + 2);
      ctx.beginPath(); ctx.moveTo(bx - w / 2 - 2, by - h / 2); ctx.lineTo(bx + w / 2 + 2, by - h / 2); ctx.stroke();
    }
  }
  if (site) drawProgressBar(b, bx, by - h - roofH - 7, w);
  if (doom) {   // rot einfärben und ein X darüber
    ctx.fillStyle = 'rgba(220,30,20,0.45)';
    ctx.fillRect(bx - w / 2 - 3, by - h - roofH, w + 6, h + roofH);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
    const c = by - (h + roofH) / 2, d = Math.min(w, h + roofH) * 0.35;
    ctx.beginPath(); ctx.moveTo(bx - d, c - d); ctx.lineTo(bx + d, c + d); ctx.moveTo(bx + d, c - d); ctx.lineTo(bx - d, c + d); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
// Brunnen: runder Steinrand, zwei Pfosten, kleines Dach
function drawWell(b, X, Y) {
  ctx.fillStyle = b.ghost && !b.ok ? '#c33' : '#9a958c';
  ctx.beginPath(); ctx.ellipse(X, Y - 3, 8, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(X - 8, Y - 9, 16, 6);
  ctx.fillStyle = '#b8b3aa'; ctx.beginPath(); ctx.ellipse(X, Y - 9, 8, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2a5d8f'; ctx.beginPath(); ctx.ellipse(X, Y - 9, 5.5, 2.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(X - 6, Y - 8); ctx.lineTo(X - 6, Y - 20); ctx.moveTo(X + 6, Y - 8); ctx.lineTo(X + 6, Y - 20); ctx.stroke();
  ctx.fillStyle = '#6b4423';
  ctx.beginPath(); ctx.moveTo(X - 10, Y - 19); ctx.lineTo(X, Y - 25); ctx.lineTo(X + 10, Y - 19); ctx.closePath(); ctx.fill();
}
// Gelieferte Baustoffe als kleine Stapel (Bretter hell, Steine grau)
function drawMaterial(b, X, Y) {
  let k = 0;
  for (const type of ['board', 'stone']) for (let n = 0; n < (b.site.have[type] || 0); n++, k++) {
    const x = X - (k % 3) * 5, y = Y - Math.floor(k / 3) * 3;
    ctx.fillStyle = GOODS[type].color; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 0.6;
    if (type === 'stone') { ctx.beginPath(); ctx.arc(x, y - 1.5, 2.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    else { ctx.fillRect(x - 2.4, y - 3, 4.8, 2.2); ctx.strokeRect(x - 2.4, y - 3, 4.8, 2.2); }
  }
}
// Fortschrittsbalken: erst gelb = Material geliefert, dann grün = Baufortschritt
function drawProgressBar(b, X, Y, w) {
  const T = BUILDING_TYPES[b.type], need = Object.values(T.cost).reduce((a, c) => a + c, 0);
  const have = Object.keys(T.cost).reduce((a, k) => a + Math.min(T.cost[k], b.site.have[k] || 0), 0);
  const bw = Math.max(24, w), bh = 4;
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(X - bw / 2 - 1, Y - 1, bw + 2, bh + 2);
  if (b.site.progress > 0) { ctx.fillStyle = '#5fd14a'; ctx.fillRect(X - bw / 2, Y, bw * b.site.progress, bh); }
  else { ctx.fillStyle = '#e9b44c'; ctx.fillRect(X - bw / 2, Y, bw * have / need, bh); }
}
// Wand, Dach und Tür eines Gebäudes
function drawHouseBody(b, T, bx, by, w, h, roofH) {
  if (b.type === 'well') return drawWell(b, bx, by);
  ctx.fillStyle = b.ghost && !b.ok ? '#c33' : T.wall;
  ctx.fillRect(bx - w / 2, by - h, w, h);
  ctx.fillStyle = b.ghost && !b.ok ? '#811' : T.roof;
  ctx.beginPath(); ctx.moveTo(bx - w / 2 - 3, by - h); ctx.lineTo(bx, by - h - roofH); ctx.lineTo(bx + w / 2 + 3, by - h); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1;
  ctx.strokeRect(bx - w / 2, by - h, w, h);
  // Tür (beim Bergwerk ein Stollen mit Holzrahmen)
  if (T.ore) {
    ctx.fillStyle = '#5a3a1e'; ctx.fillRect(bx - 5, by - 10, 10, 10);
    ctx.fillStyle = '#120c08'; ctx.fillRect(bx - 3.5, by - 8.5, 7, 8.5);
  } else { ctx.fillStyle = 'rgba(40,20,5,0.8)'; ctx.fillRect(bx - 2.5, by - 7, 5, 7); }
  if (b.type === 'mill' && !b.site && !b.ghost) {                     // Windmühlenflügel drehen sich
    const cx = bx + w / 2 - 4, cy = by - h - 2, a = performance.now() / 900;
    ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = 1.5; ctx.fillStyle = 'rgba(245,240,225,0.9)';
    for (let k = 0; k < 4; k++) {
      const ang = a + k * Math.PI / 2, ex = cx + Math.cos(ang) * 15, ey = cy + Math.sin(ang) * 15;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
      const nx = -Math.sin(ang) * 3, ny = Math.cos(ang) * 3;
      ctx.beginPath(); ctx.moveTo(cx + (ex - cx) * 0.35, cy + (ey - cy) * 0.35); ctx.lineTo(ex, ey); ctx.lineTo(ex + nx, ey + ny);
      ctx.lineTo(cx + (ex - cx) * 0.35 + nx, cy + (ey - cy) * 0.35 + ny); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#3a2a1a'; ctx.beginPath(); ctx.arc(cx, cy, 2, 0, Math.PI * 2); ctx.fill();
  }
  if (T.smoke && !b.site) {                                            // Schornstein, raucht während der Arbeit
    const cx = bx + w / 2 - 6, top = by - h - roofH * 0.55;
    ctx.fillStyle = '#5a4a44'; ctx.fillRect(cx - 2.5, top - 8, 5, 10);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.strokeRect(cx - 2.5, top - 8, 5, 10);
    if (b.busy && !b.ghost) {
      const t = performance.now() / 1000;
      for (let k = 0; k < 3; k++) {
        const f = (t * 0.6 + k / 3) % 1;
        ctx.fillStyle = `rgba(200,200,200,${0.55 * (1 - f)})`;
        ctx.beginPath(); ctx.arc(cx + Math.sin(f * 4 + k) * 3 + f * 4, top - 10 - f * 16, 2 + f * 4, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  if (b.staffed === false && !b.ghost) {                               // Sprechblase: hier fehlt ein Arbeiter (Werkzeug)
    const t = WORKER_TOOL[b.type], X = bx + w / 2, Y = by - h - roofH - 4;
    ctx.fillStyle = '#fff8e8'; ctx.strokeStyle = '#7a1e14'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(X, Y, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (t) { ctx.fillStyle = GOODS[t].color; ctx.fillRect(X - 3.5, Y - 3.5, 7, 7); ctx.strokeStyle = '#0008'; ctx.lineWidth = 1; ctx.strokeRect(X - 3.5, Y - 3.5, 7, 7); }
    else { ctx.fillStyle = '#7a1e14'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('?', X, Y + 3.5); }
  }
  if (b.type === 'hq') {                                               // Wimpel auf dem Hauptlager
    ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(bx, by - h - roofH); ctx.lineTo(bx, by - h - roofH - 10); ctx.stroke();
    ctx.fillStyle = '#e9b44c'; ctx.beginPath(); ctx.moveTo(bx, by - h - roofH - 10); ctx.lineTo(bx + 8, by - h - roofH - 8); ctx.lineTo(bx, by - h - roofH - 6); ctx.fill();
  }
}
function updateHover(sx, sy) {
  const w = screenToWorld(sx, sy); hover = pickPoint(w.x, w.y);
  demolishTarget = tool === 'demolish' ? buildingAt(w.x, w.y) : 0;
  roadTarget = null;
  if (tool === 'demolish' && !demolishTarget) { const r = roadPointAt(w.x, w.y); if (r >= 0) roadTarget = roadChainAt(r); }
  // Vorschau des Weges bis zur Maus
  preview = null;
  if (tool === 'road' && draft && hover) {
    const i = idx(hover.x, hover.y), last = draft[draft.length - 1];
    if (!draft.includes(i)) preview = findPath(last, i, new Set(draft));
  }
}
