// Hügelwerk – ansicht.js
// Meldungen, Kamera (Verschieben/Zoomen), die Hauptzeichnung draw() und was unter dem Finger liegt.

const msgEl = document.getElementById('msg');
let msgTimer = 0;
// Meldung oben in der Mitte. Liegt dort die Lageranzeige (auf dem Handy fast immer), rückt die
// Meldung darunter. Lange Texte (z. B. Gebäude-Infos) bleiben länger stehen, damit man sie lesen kann.
// at (wahlweise): wo das passiert ist – ein Gebäude, {x, y} oder eine Punktnummer. Dann kann man
// die Meldung antippen, und die Karte schwenkt dorthin (ein Ring markiert kurz die Stelle).
let msgAt = null, ping = null;
function toast(text, ok, at) {
  if (ME !== 1) return;                                         // Meldungen nur für dich, nicht für den Gegner
  if (!ok && !text.startsWith('Achtung')) sfx('err', 1, 0, 0.4);   // kurzer tiefer Ton bei roten Meldungen
  msgAt = at === undefined || at === null ? null : typeof at === 'number' ? { x: P(at)[0], y: P(at)[1] } : { x: at.x, y: at.y };
  msgEl.textContent = text;
  if (msgAt) { const h = document.createElement('span'); h.className = 'msg-go'; h.textContent = '👆 Antippen: hinschauen'; msgEl.append(h); }
  msgEl.className = 'msg show' + (ok ? ' ok' : '') + (msgAt ? ' go' : '');
  placeToast();
  clearTimeout(msgTimer);
  const time = Math.min(6000, 1800 + text.length * 35) + (msgAt ? 1500 : 0);   // mit Ort etwas länger, damit man tippen kann
  msgTimer = setTimeout(hideToast, time);
}
function hideToast() { msgEl.className = msgEl.className.replace(' show', '').replace(' go', ''); msgAt = null; }
msgEl.addEventListener('click', () => {
  if (!msgAt) return;
  cam.x = px(msgAt.x, msgAt.y); cam.y = py(msgAt.x, msgAt.y); cam.zoom = Math.max(cam.zoom, 1.4);
  clampCamera();
  ping = { x: msgAt.x, y: msgAt.y, t: performance.now() };
  clearTimeout(msgTimer); hideToast();
  draw();
});
function placeToast() {
  msgEl.style.top = '';
  const m = msgEl.getBoundingClientRect(), s = document.getElementById('stock').getBoundingClientRect();
  if (s.height && m.left < s.right && m.right > s.left && m.top < s.bottom && m.bottom > s.top) msgEl.style.top = (s.bottom + 8) + 'px';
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
  const r1 = r0 + Math.ceil(MAX_DISP * HSTEP / TH) + 3;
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
  const y1 = Math.min(MAP_H - 1, Math.ceil((brc.y - TOP + MAX_DISP * HSTEP) / TH) + 1);
  const x0 = Math.max(0, Math.floor(tl.x / TW) - 1), x1 = Math.min(MAP_W - 1, Math.ceil(brc.x / TW) + 1);

  drawWater(x0, x1, y0, y1);                                        // Wellen, Schaum am Ufer, Glitzern
  drawMeadow(x0, x1, y0, y1);                                       // Gras, Blumen, Büsche
  drawDetails(x0, x1, y0, y1);                                       // Schilf, Muscheln, Kiesel, Glitzern …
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
  const foeR = realms[2] ? realms[2].roadEdges : [];               // Wege des Gegners sehen genauso aus
  const mains = mainRoadEdges().concat(withRealm(2, mainRoadEdges) || []);   // Hauptstraßen: breiter, gepflastert
  drawRoads([roadEdges, foeR], mains, vis);                  // Feldwege aus Erde, Hauptstraßen mit Kopfsteinpflaster (landschaft.js)
  if (roadTarget) strokeRoads(roadTarget, 5, '#e0281c', vis);
  drawBorder(vis);                                                 // Landesgrenze (Abend 13)
  // Flaggen auf Wegen (Kreuzungen, Wegenden, selbst gesetzte) sind gelb; Gebäude-Eingänge zeichnet das Gebäude
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, y);
    if (!isStop(i) || flagOwner[i]) continue;
    const X = px(x, y), Y = py(x, y);
    {
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X, Y - 11); ctx.stroke();
      ctx.fillStyle = land[i] === 2 ? FOE.color : '#f2c230'; ctx.beginPath(); ctx.moveTo(X, Y - 11); ctx.lineTo(X + 7, Y - 8.5); ctx.lineTo(X, Y - 6); ctx.fill();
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
  for (const g of realms[2] ? goods.concat(realms[2].goods) : goods) if (g.node !== null) { if (!waiting.has(g.node)) waiting.set(g.node, []); waiting.get(g.node).push(g); }
  for (const [node, list] of waiting) {
    const [x, y] = P(node);
    if (x < x0 - 1 || x > x1 + 1 || y < y0 - 1 || y > y1 + 1) continue;
    list.forEach((g, k) => {
      const ox = -9 + (k % 4) * 4.5, oy = 2 - Math.floor(k / 4) * 4;
      drawGoodIcon(g.type, g.color, px(x, y) + ox + 2, py(x, y) + oy, 4, 3.5);
    });
  }
  // Gebäude und Träger von hinten nach vorne zeichnen
  const ghost = isBuildTool() && hover ? { type: tool, x: hover.x, y: hover.y, ghost: true, ok: !whyNotType(hover.x, hover.y, tool) } : null;
  const list = buildings.concat(realmBuildings(2));
  if (ghost) list.push(ghost);
  const scene = list.map(b => ({ y: py(b.x, b.y), draw: () => drawBuildingAnimated(b) }));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, y);
    if (tree[i] > 0) { const X = px(x, y), Y = py(x, y); scene.push({ y: Y, draw: () => drawTree(i, X, Y) }); }
    if (rock[i] > 0) { const X = px(x, y), Y = py(x, y); scene.push({ y: Y, draw: () => drawRock(i, X, Y) }); }
    if (known[i] && !occupied[i]) { const X = px(x, y), Y = py(x, y); scene.push({ y: Y, draw: () => drawMarker(i, X, Y) }); }
  }
  for (const a of animals) {                                         // Wildtiere
    const [bx, by] = P(a.i);
    if (bx < x0 - 1 || bx > x1 + 1 || by < y0 - 1 || by > y1 + 1) continue;
    const { X, Y, dir } = animalXY(a);
    scene.push({ y: Y, draw: () => drawAnimal(a, X, Y, dir) });
  }
  const onSec = (c, u) => {                                          // Bildschirmpunkt auf einem Abschnitt (oder null)
    const p = c.sec.path, k = Math.min(Math.floor(u), c.sec.len - 1), f = u - k;
    const [ax, ay] = P(p[k]), [bx, by] = P(p[k + 1]);
    if ((ax < x0 - 1 || ax > x1 + 1 || ay < y0 - 1 || ay > y1 + 1) && (bx < x0 - 1 || bx > x1 + 1 || by < y0 - 1 || by > y1 + 1)) return null;
    const [X, Y] = edgePointAt(Math.min(p[k], p[k + 1]) * N + Math.max(p[k], p[k + 1]), p[k], f);   // folgt dem geschwungenen Weg
    return { X, Y, dx: px(bx, by) - px(ax, ay) };
  };
  // Arbeiter und Träger beider Reiche (die des Gegners laufen genauso herum)
  const actors = () => {
    for (const wk of workers) {
      if (!['out', 'work', 'back', 'toSite', 'wait', 'build', 'leave', 'pick', 'aim', 'shoot', 'fetch', 'pickup', 'walk', 'march', 'siege', 'fight', 'retreat'].includes(wk.state)) continue;
      const atSite = wk.state === 'wait' || wk.state === 'build';         // Bauarbeiter steht an der Baustelle
      const p = wk.path, u = atSite ? p.length - 2 : wk.u, k = Math.min(Math.floor(u), p.length - 2), f = u - k;
      const [ax, ay] = P(p[Math.max(0, k)]), [bx, by] = P(p[Math.min(p.length - 1, k + 1)]);
      let X = px(ax, ay) + (px(bx, by) - px(ax, ay)) * f, Y = py(ax, ay) + (py(bx, by) - py(ax, ay)) * f;
      let water = null;
      if (wk.state === 'work' && wk.kind === 'fisher' && (water = waterSide(wk.goal))) {   // Fischer: vor bis an die Wasserkante
        X += water.dx * 0.42; Y += water.dy * 0.42;
        wk.waterDir = water;
      } else if (wk.state === 'work') X -= 6;                           // steht neben dem Baum
      if (wk.state === 'pickup') { X -= 5; Y += 1; }                    // Jäger bückt sich neben das Tier
      if (atSite) { const at = builderSpot(wk); if (at) { X = at.X; Y = at.Y; } else { X -= 9; Y -= 2; } }   // läuft um die Baustelle herum
      if (wk.kind === 'hunter') {                                      // Jäger: wohin zielt er, wo fliegt der Pfeil?
        const a = wk.prey && animals.find(o => o.id === wk.prey);
        wk.aim = a ? animalXY(a) : null;
        if (wk.state === 'shoot' && wk.aim) {
          const f = 1 - Math.max(0, wk.timer) / HUNT.arrow, A = wk.aim;
          scene.push({ y: Math.max(Y, A.Y) + 1, draw: () => drawArrow(X, Y - 8, A.X, A.Y - 5, f) });
        }
      }
      if (wk.kind === 'attacker') {                                    // Angreifer: mit Fähnchen; im Kampf steht ihm ein Verteidiger gegenüber
        const side = ME, foeSide = wk.towards;
        if (wk.state === 'siege') { X -= 7 + (wk.id % 3) * 4; Y += (wk.id % 2) * 3; }   // wartet neben der Flagge
        if (wk.state === 'fight') {
          const hit = Math.sin(wk.phase) * 2;
          scene.push({ y: Y + 0.5, draw: () => { drawSoldier(wk, X - 5 + hit, Y, wk.soldier, side, 1); drawSoldier({ phase: wk.phase + 1.6 }, X + 5 - hit, Y, wk.enemy, foeSide, -1);
            if (Math.sin(wk.phase) > 0.8) { ctx.fillStyle = '#fff6a0'; ctx.beginPath(); ctx.arc(X, Y - 12, 2.2, 0, Math.PI * 2); ctx.fill(); } } });
          continue;
        }
        scene.push({ y: Y + 0.5, draw: () => drawSoldier(wk, X, Y, wk.soldier, side) }); continue;
      }
      if (wk.soldier !== undefined) { scene.push({ y: Y + 0.5, draw: () => drawSoldier(wk, X, Y) }); continue; }
      if (wk.donkey) {                                                 // Esel auf dem Weg zur Hauptstraße oder heim
        const dir = (px(bx, by) - px(ax, ay)) * (wk.backwards ? -1 : 1) >= 0 ? 1 : -1;
        scene.push({ y: Y + 0.5, draw: () => drawDonkey(X, Y, dir, null, wk.phase, true) });
        continue;
      }
      scene.push({ y: Y + 0.5, draw: () => drawWorker(wk, X, Y) });
    }
    for (const c of carriers.values()) {
      if (c.donkey) {                                                  // der Esel der Hauptstraße
        const d = c.donkey, s = onSec(c, d.u);
        if (s) {
          const dir = (d.target >= d.u ? 1 : -1) * (s.dx >= 0 ? 1 : -1);
          scene.push({ y: s.Y + 0.2, draw: () => drawDonkey(s.X + 3, s.Y + 1, dir, d.good, d.phase, d.u !== d.target) });
        }
      }
      if ((c.jam || 0) >= JAM_WARN) {                                  // Stau: Warnschild in der Wegmitte
        const s = onSec(c, c.sec.len / 2);
        if (s) scene.push({ y: s.Y + 30, draw: () => drawJamSign(s.X, s.Y - 14) });
      }
      if (c.vacant) continue;                                          // hier ist noch kein Träger
      const s = onSec(c, c.u);
      if (s) scene.push({ y: s.Y, draw: () => drawCarrier(c, s.X, s.Y) });
    }
  };
  actors(); withRealm(2, actors);
  pushEffects(scene);                                                // Staub, Sternchen, fallende Bäume
  scene.sort((a, b) => a.y - b.y);
  for (const o of scene) o.draw();
  drawCloudShadows();                                                // Wolkenschatten ziehen über das Land
  drawBirds();
  // Punkt unter der Maus
  if (ping) {                                                      // Ring an der Stelle einer angetippten Meldung
    const f = (performance.now() - ping.t) / 2000;
    if (f >= 1) ping = null;
    else {
      const X = px(ping.x, ping.y), Y = py(ping.x, ping.y) - 8;
      ctx.lineWidth = 3 / cam.zoom;
      for (const k of [0, 0.5]) {
        const g = (f * 2 + k) % 1;
        ctx.strokeStyle = `rgba(255,240,120,${1 - g})`;
        ctx.beginPath(); ctx.arc(X, Y, 10 + g * 30, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }
  if (hover) {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / cam.zoom;
    ctx.beginPath(); ctx.arc(px(hover.x, hover.y), py(hover.x, hover.y), 6, 0, Math.PI * 2); ctx.stroke();
  }
  info.textContent = `Zoom ${Math.round(cam.zoom * 100)} %` +
    (hover ? ` · Punkt ${hover.x},${hover.y} · Höhe ${heights[idx(hover.x, hover.y)]} · ` +
      [...new Set(trisAround(hover.x, hover.y))].map(t => TERRAIN[t].name).join(', ') : '') +
    ` · ${[...carriers.values()].filter(c => !c.vacant).length} Träger, ${goods.length} Waren unterwegs` +
    (tool === 'flag' ? ' · Tippe auf einen Weg, um ihn mit einer Flagge zu teilen' : '') +
    (tool === 'geologist' ? (geoPreview >= 0 ? ' · Lila = Suchbereich · noch einmal auf die Flagge tippen, um den Geologen zu schicken' : ' · Tippe auf eine Flagge am Berg, um den Suchbereich zu sehen') + ' · Schilder: schwarz Kohle, rot Eisenerz, gelb Gold, blaugrau Granit, weiß nichts' : '') +
    (isBuildTool() && BUILDING_TYPES[tool].ore ? ' · Bergwerke nur dort, wo ein passendes Schild des Geologen steht' : '') +
    (tool === 'road' ? (draft ? ` · Weg: ${draft.length - 1} Felder – tippe weiter bis zu einer Flagge oder einem Weg – oder tippe noch einmal aufs Ende, um dort mit einer Flagge aufzuhören` : ' · Tippe auf eine Flagge, um einen Weg zu beginnen') : '');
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
// ---------- Maus über der Karte ----------
// Wo steht ein Tier gerade (es kann zwischen zwei Punkten unterwegs sein), und wohin schaut es?
// Bauarbeiter an der Baustelle: hämmert ein Weilchen an einer Stelle, geht dann ein Stück weiter um das Haus herum.
// Wartet er auf Material, steht er vorne links. Hinter dem Haus verdeckt ihn das Gebäude.
const SITE_SPOTS = [[-1, 0.3], [-0.75, -0.55], [0, -0.85], [0.75, -0.55], [1, 0.3], [0.2, 0.7]];
const HAMMER_TIME = 2.6, STEP_TIME = 1.4;
function builderSpot(wk) {
  const b = buildings.find(o => o.id === wk.bld);
  if (!b) return null;
  const r = 9 + (BUILDING_TYPES[b.type].size || 1) * 3, cx = px(b.x, b.y), cy = py(b.x, b.y) - 2;
  const spot = j => { const [sx, sy] = SITE_SPOTS[j % SITE_SPOTS.length]; return [cx + sx * r, cy + sy * r * 0.55]; };
  if (wk.state !== 'build') { const [X, Y] = spot(0); wk.siteWalk = false; wk.siteFace = 1; return { X, Y }; }
  const t = animNow() + (wk.id || 0) * 1.7, cyc = HAMMER_TIME + STEP_TIME, j = Math.floor(t / cyc), f = t - j * cyc;
  const [ax, ay] = spot(j), [bx, by] = spot(j + 1);
  if (f < HAMMER_TIME) { wk.siteWalk = false; wk.siteFace = ax <= cx ? 1 : -1; return { X: ax, Y: ay }; }   // hämmert, schaut zum Haus
  const g = (f - HAMMER_TIME) / STEP_TIME, e = g * g * (3 - 2 * g);
  wk.siteWalk = true; wk.walkPhase = t * 9;
  return { X: ax + (bx - ax) * e, Y: ay + (by - ay) * e };
}
function animalXY(a) {
  const [ax, ay] = P(a.from), [bx, by] = P(a.i);
  return { X: px(ax, ay) + (px(bx, by) - px(ax, ay)) * a.t, Y: py(ax, ay) + (py(bx, by) - py(ax, ay)) * a.t,
    dir: px(bx, by) >= px(ax, ay) ? 1 : -1 };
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
