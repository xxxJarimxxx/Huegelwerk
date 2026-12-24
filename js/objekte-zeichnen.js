// Hügelwerk – objekte-zeichnen.js
// Zeichenfunktionen für alles, was auf dem Gelände steht und läuft: Schilder, Felder,
// Arbeitsbereiche, Tiere, Felsen, Bäume, Figuren, Träger und Gebäude (mit Baustelle).
// Aufgerufen werden sie aus draw() in ansicht.js.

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
const DEER = ['hirsch', 'hirschkuh', 'hirschkuh', 'kitz'];
function drawAnimal(a, X, Y, dir) {
  const kind = DEER[a.id % 4];
  if (picsReady) {
    let pose = kind;
    if (a.dead) pose = kind + '_liegt';
    else if (a.t >= 1) {                                               // steht still: grast, schaut sich um oder ruht
      const slot = Math.floor(animNow() / 5000 + a.id * 0.37), h = hash01(a.id * 31 + slot, 7);
      pose = h < 0.55 ? kind + '_grast' : h < 0.88 ? kind : kind + '_liegt';
    }
    const bob = a.t < 1 ? Math.abs(Math.sin(a.phase)) * 0.8 : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(X, Y, kind === 'kitz' ? 3.6 : 5, 1.6, 0, 0, Math.PI * 2); ctx.fill();
    drawPic(pose, X, Y + 0.5 - bob, picH(pose, PIC_SCALE.deer) * (kind === 'kitz' ? 0.8 : 1), { flip: dir < 0 });
    if (a.dead) {                                                      // der Pfeil steckt noch
      ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(X - dir * 1, Y - 3.5); ctx.lineTo(X - dir * 4, Y - 7.5); ctx.stroke();
    }
    return;
  }
  if (a.dead) {                                                        // erlegt: liegt auf der Seite
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(X, Y, 6, 1.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4a2f18'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X - 2, Y - 2); ctx.lineTo(X - 5 * dir, Y + 1); ctx.moveTo(X + 2, Y - 2); ctx.lineTo(X - 1 * dir, Y + 1.5); ctx.stroke();
    ctx.fillStyle = '#8a5a30'; ctx.beginPath(); ctx.ellipse(X, Y - 2.6, 5, 2.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4c26'; ctx.beginPath(); ctx.ellipse(X + dir * 5.6, Y - 1.6, 1.9, 1.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 0.8;                  // der Pfeil steckt noch
    ctx.beginPath(); ctx.moveTo(X - dir * 1, Y - 4.5); ctx.lineTo(X - dir * 4, Y - 8); ctx.stroke();
    return;
  }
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
// Felsen: zwei, drei graue Brocken; je weniger Steine übrig sind, desto kleiner
function drawRock(i, X, Y) {
  if (picsReady) {
    const n = (rock[i] > 5 ? 'fels3' : rock[i] > 2 ? 'fels2' : 'fels1') + (i % 2 ? 'a' : 'b'), h = picH(n, PIC_SCALE.rock) * treeVar(i);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(X + 1, Y + 0.3, h * 0.62, h * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    drawPic(n, X, Y + 1, h);
    return;
  }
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
// Welche Baumart steht hier? Oben in den Bergen Tannen, sonst meist Laubbäume
function treeKind(i) {
  const h = hash01(i, 21);
  return heights[i] >= 6 || h < 0.22 ? 'tanne' : h < 0.61 ? 'baum1' : 'baum2';
}
function treePic(i, g) {                                             // Bildname und Höhe je nach Wachstum
  if (g < 0.35) return ['setzling', picH('setzling', PIC_SCALE.tree) * (0.5 + g * 1.4)];
  if (g < 1) return ['jungbaum', picH('jungbaum', PIC_SCALE.tree) * (0.75 + (g - 0.35) * 0.6)];
  const n = treeKind(i);
  return [n, picH(n, PIC_SCALE.tree) * treeVar(i)];
}
function drawTree(i, X, Y) {
  if (picsReady) {
    const [n, h] = treePic(i, tree[i]);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(X + h * 0.1, Y, h * 0.32, h * 0.11, 0, 0, Math.PI * 2); ctx.fill();
    drawPic(n, X, Y + 0.5, h, { shear: -windSway(i) * 1.3 / h });     // die Krone wiegt sich im Wind, der Fuß bleibt stehen
    return;
  }
  const s = (0.3 + 0.7 * tree[i]) * treeVar(i), dark = (i % 3) === 0;
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(X + 2 * s, Y, 6 * s, 2.2 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5a3a1e'; ctx.fillRect(X - 1 * s, Y - 7 * s, 2 * s, 7 * s);
  const sway = windSway(i) * s;                                       // die Krone wiegt sich im Wind
  ctx.fillStyle = dark ? '#24561f' : '#2f6b2a';
  ctx.beginPath(); ctx.arc(X + sway, Y - 11 * s, 6 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = dark ? '#3b7a2e' : '#4f9a3f';
  ctx.beginPath(); ctx.arc(X - 1.8 * s + sway * 1.3, Y - 12.5 * s, 3.4 * s, 0, Math.PI * 2); ctx.fill();
}
// Arbeiter: wie ein Träger, aber mit eigener Farbe; der Holzfäller schwingt die Axt
const SHIRTS = { woodcutter: '#9c3d2a', forester: '#3f7a35', builder: '#d9a21b', quarry: '#6d6a78', geologist: '#7a4fa0', farm: '#c9a33a', fisher: '#3a6ea5', hunter: '#55602a' };
function drawWorker(wk, X, Y) {
  const pic = JOB_PIC[wk.kind] || (wk.id % 2 ? 'buerger' : 'buergerin');
  if (picsReady) {
    const walkSite = wk.state === 'build' && wk.siteWalk;                  // Bauarbeiter geht gerade um die Baustelle
    const moving = walkSite || !['work', 'wait', 'build', 'aim', 'shoot', 'pickup'].includes(wk.state);
    let dir = facing(wk, X);
    if (wk.state === 'work' && wk.kind === 'fisher' && wk.waterDir) dir = wk.waterDir.dx < 0 ? -1 : 1;   // schaut aufs Wasser
    if (wk.kind === 'hunter' && wk.aim && !moving) dir = wk.aim.X >= X ? 1 : -1;                      // schaut zum Tier
    if ((wk.state === 'build' && !walkSite) || wk.state === 'wait') dir = wk.siteFace || 1;              // zum Bauplatz hin
    wk._dir = dir;
    const working = wk.state === 'work' || wk.state === 'build' || wk.state === 'pickup';
    drawFigure(pic, X, Y, dir, walkSite ? wk.walkPhase : wk.phase, moving, working && !walkSite && !(wk.kind === 'fisher'));
    if (wk.carry && moving) drawGoodIcon(wk.carry, null, X, Y - FIG_H - 1 - Math.abs(Math.sin(wk.phase)) * 1.1, 4.5, 3.5);   // trägt etwas über dem Kopf
    if (wk.state === 'work' && wk.kind === 'fisher' && wk.waterDir) {   // Schnur mit Schwimmer ins Wasser
      const tx = X + dir * 6.5, ty = Y - 13.5, bob = Math.sin(wk.phase * 0.5) * 0.8, fx = tx + dir * 6, fy = Y + 3 + bob;
      ctx.strokeStyle = 'rgba(240,240,240,0.85)'; ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx + dir * 4, ty + 3, fx, fy); ctx.stroke();
      ctx.fillStyle = '#d33'; ctx.beginPath(); ctx.arc(fx, fy, 1.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(fx, fy - 0.5, 0.7, Math.PI, 0); ctx.fill();
    }
    return;
  }
  const moving = !['work', 'wait', 'build', 'aim', 'shoot', 'pickup'].includes(wk.state);
  const fake = { u: moving ? 0 : 1, target: moving ? 1 : 1, phase: wk.phase, good: wk.carry ? { type: wk.carry, color: GOODS[wk.carry].color } : null };
  drawCarrier(fake, X, Y, wk.shirt || SHIRTS[wk.kind]);
  if (wk.state === 'build') {                                          // Hammer schwingen
    const a = Math.sin(wk.phase) * 0.9 - 0.4;
    ctx.strokeStyle = '#4a3020'; ctx.lineWidth = 1.2;
    const hx = X + 2 + Math.cos(a) * 5, hy = Y - 7 + Math.sin(a) * 5;
    ctx.beginPath(); ctx.moveTo(X + 2, Y - 7); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.fillStyle = '#555'; ctx.fillRect(hx - 1.2, hy - 1.2, 2.4, 2.4);
  }
  if (wk.kind === 'hunter') return drawHunterBow(wk, X, Y);
  if (wk.state === 'work' && wk.kind === 'fisher' && wk.waterDir) {   // Angel zum Wasser hin, Schnur mit Schwimmer
    const s = wk.waterDir.dx < 0 ? -1 : 1, bob = Math.sin(wk.phase * 0.5) * 0.8;
    const tx = X + s * 11, ty = Y - 13;                                // Spitze der Angel
    ctx.strokeStyle = '#4a3020'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(X + s * 2, Y - 7); ctx.lineTo(tx, ty); ctx.stroke();
    const fx = tx + s * 4, fy = Y + 3 + bob;                           // Schwimmer im Wasser
    ctx.strokeStyle = 'rgba(240,240,240,0.8)'; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.fillStyle = '#d33'; ctx.beginPath(); ctx.arc(fx, fy, 1.4, 0, Math.PI * 2); ctx.fill();
  } else if (wk.state === 'work') {
    const a = Math.sin(wk.phase) * 0.9;
    ctx.strokeStyle = '#4a3020'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(X + 2, Y - 7); ctx.lineTo(X + 2 + Math.cos(a - 0.6) * 6, Y - 7 + Math.sin(a - 0.6) * 6); ctx.stroke();
  }
}
// Bogen des Jägers: beim Laufen über der Schulter, beim Zielen gespannt mit Pfeil, nach dem Schuss entspannt
function drawHunterBow(wk, X, Y) {
  const aiming = (wk.state === 'aim' || wk.state === 'shoot') && wk.aim;
  ctx.strokeStyle = '#6b3f1c'; ctx.lineWidth = 1.3;
  if (!aiming) {                                                       // über der Schulter
    ctx.beginPath(); ctx.arc(X - 2.5, Y - 8.5, 4.5, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = 'rgba(235,225,200,0.9)'; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(X - 2.5 + Math.cos(-1.2) * 4.5, Y - 8.5 + Math.sin(-1.2) * 4.5); ctx.lineTo(X - 2.5 + Math.cos(1.2) * 4.5, Y - 8.5 + Math.sin(1.2) * 4.5); ctx.stroke();
    return;
  }
  const s = wk.aim.X >= X ? 1 : -1, cx = X + s * 2.5, cy = Y - 8, r = 5.5, a0 = s > 0 ? -1.15 : Math.PI - 1.15, a1 = s > 0 ? 1.15 : Math.PI + 1.15;
  const ex0 = cx + Math.cos(a0) * r, ey0 = cy + Math.sin(a0) * r, ex1 = cx + Math.cos(a1) * r, ey1 = cy + Math.sin(a1) * r;
  ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); ctx.stroke();
  const pull = wk.state === 'aim' ? Math.min(1, (HUNT.aim - wk.timer) / 0.6) : 0;   // Sehne langsam spannen
  const nx = (ex0 + ex1) / 2 - s * 3.5 * pull, ny = cy;              // Mitte der Sehne
  ctx.strokeStyle = 'rgba(235,225,200,0.95)'; ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.moveTo(ex0, ey0); ctx.lineTo(nx, ny); ctx.lineTo(ex1, ey1); ctx.stroke();
  if (wk.state === 'aim') { ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(nx + s * 10, ny); ctx.stroke(); }
}
// Fliegender Pfeil: f = 0 beim Jäger, 1 beim Tier (leichter Bogen nach oben)
function drawArrow(x0, y0, x1, y1, f) {
  const x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f - Math.sin(f * Math.PI) * 6;
  const ang = Math.atan2((y1 - y0) - Math.cos(f * Math.PI) * 6 * Math.PI, x1 - x0);
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x - Math.cos(ang) * 4, y - Math.sin(ang) * 4); ctx.lineTo(x + Math.cos(ang) * 4, y + Math.sin(ang) * 4); ctx.stroke();
  ctx.fillStyle = '#eee'; ctx.fillRect(x - Math.cos(ang) * 4 - 1, y - Math.sin(ang) * 4 - 1, 2, 2);
}
// Träger als kleine Figur: Beine, Körper, Kopf; beim Laufen wippt er
function drawCarrier(c, X, Y, shirt) {
  const pic = 'traeger';                                             // immer derselbe Träger in Blau, mit seiner Kiste
  if (!shirt && picsReady) {
    const moving = c.u !== c.target, dir = facing(c, X), bob = moving ? Math.abs(Math.sin(c.phase)) * 1.1 : 0;
    drawFigure(pic, X, Y, dir, c.phase, moving, false);
    if (c.good) drawGoodIcon(c.good.type, c.good.color, X + dir * 2.4, Y - bob - 5.6, 5, 4);   // die Ware in der Kiste vor dem Bauch
    return;
  }
  const moving = c.u !== c.target, bob = moving ? Math.abs(Math.sin(c.phase)) * 1.2 : 0;
  const leg = moving ? Math.sin(c.phase) * 1.6 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(X, Y, 3.5, 1.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3b2a1c'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(X - 0.8, Y - 4 - bob); ctx.lineTo(X - 0.8 - leg, Y); ctx.moveTo(X + 0.8, Y - 4 - bob); ctx.lineTo(X + 0.8 + leg, Y); ctx.stroke();
  ctx.fillStyle = shirt || '#2f5d9e'; ctx.fillRect(X - 2.2, Y - 8.5 - bob, 4.4, 5);   // Kittel
  ctx.fillStyle = '#f0c9a0'; ctx.beginPath(); ctx.arc(X, Y - 10.3 - bob, 1.9, 0, Math.PI * 2); ctx.fill();   // Kopf
  if (c.good) {                                                                        // Ware auf dem Kopf
    drawGoodIcon(c.good.type, c.good.color, X, Y - 12.2 - bob, 5, 3.8);
  }
}
// Esel (Abend 12): graubraun, lange Ohren, trägt eine Ware als Packen auf dem Rücken
function drawDonkey(X, Y, dir, good, phase, moving) {
  if (picsReady) {
    const bob = moving ? Math.abs(Math.sin(phase)) * 0.7 : 0, h = 13;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(X, Y, 5.5, 1.6, 0, 0, Math.PI * 2); ctx.fill();
    drawPic('donkey', X, Y + 1.3 - bob, h, { flip: dir > 0, rot: moving ? Math.sin(phase) * 0.04 : 0 });   // das Bild schaut nach links
    if (good) drawGoodIcon(good.type, good.color, X - dir * 1.6, Y - bob - 6.4, 4.8, 3.6);              // Packen auf dem Sattel
    return;
  }
  const leg = moving ? Math.sin(phase) * 1.4 : 0, bob = moving ? Math.abs(Math.sin(phase)) * 0.6 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(X, Y, 5.5, 1.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a4038'; ctx.lineWidth = 1.1;                    // Beine
  ctx.beginPath(); ctx.moveTo(X - 3, Y - 3.5 - bob); ctx.lineTo(X - 3 - leg, Y); ctx.moveTo(X + 3, Y - 3.5 - bob); ctx.lineTo(X + 3 + leg, Y); ctx.stroke();
  ctx.fillStyle = '#8f8578'; ctx.beginPath(); ctx.ellipse(X, Y - 5 - bob, 4.6, 2.3, 0, 0, Math.PI * 2); ctx.fill();   // Körper
  ctx.fillStyle = '#d9d2c6'; ctx.beginPath(); ctx.ellipse(X, Y - 3.9 - bob, 3, 0.8, 0, 0, Math.PI * 2); ctx.fill();   // heller Bauch
  ctx.fillStyle = '#867c70'; ctx.beginPath(); ctx.ellipse(X + dir * 5.2, Y - 7.6 - bob, 2.1, 1.5, dir * 0.5, 0, Math.PI * 2); ctx.fill();   // Kopf
  ctx.fillStyle = '#3a332e'; ctx.beginPath(); ctx.arc(X + dir * 6.8, Y - 7.1 - bob, 0.7, 0, Math.PI * 2); ctx.fill();   // Maul
  ctx.strokeStyle = '#6e655b'; ctx.lineWidth = 1.1;                    // lange Ohren
  ctx.beginPath(); ctx.moveTo(X + dir * 4.6, Y - 8.8 - bob); ctx.lineTo(X + dir * 3.8, Y - 12.5 - bob);
  ctx.moveTo(X + dir * 5.2, Y - 8.8 - bob); ctx.lineTo(X + dir * 5.6, Y - 12.6 - bob); ctx.stroke();
  ctx.strokeStyle = '#4a4038'; ctx.lineWidth = 0.8;                    // Schwanz
  ctx.beginPath(); ctx.moveTo(X - dir * 4.5, Y - 5.5 - bob); ctx.lineTo(X - dir * 6, Y - 3 - bob); ctx.stroke();
  if (good) {                                                          // Packen auf dem Rücken
    drawGoodIcon(good.type, good.color, X, Y - 6.8 - bob, 5.6, 3.6);
  }
}
// Stau-Warnschild: gelbes Dreieck mit Ausrufezeichen, pulsiert leicht
function drawJamSign(X, Y) {
  const s = 1 + 0.08 * Math.sin(performance.now() / 200);
  ctx.save(); ctx.translate(X, Y); ctx.scale(s, s);
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 12); ctx.stroke();   // Pfahl
  ctx.fillStyle = '#f2c230'; ctx.strokeStyle = '#b8321f'; ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(7, 4); ctx.lineTo(-7, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#2a1a10'; ctx.fillRect(-0.8, -4, 1.6, 4.6); ctx.fillRect(-0.8, 1.6, 1.6, 1.4);
  ctx.restore();
}
// Platzhalter-Gebäude: ein Kasten mit Dach, darunter die Flagge am Eingang
function drawBuilding(b) {
  const T = BUILDING_TYPES[b.type], sz = T.size;
  const D = houseDims(b.type), w = D.w, h = D.h, roofH = D.roof;
  const doom = tool === 'demolish' && b.id === demolishTarget;  // zum Abriss markiert
  const bx = px(b.x, b.y), by = py(b.x, b.y);
  ctx.globalAlpha = b.ghost ? 0.6 : 1;
  // Flagge am Eingang
  const [fx, fy] = flagOf(b.x, b.y);
  const fpx = px(fx, fy), fpy = py(fx, fy);
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(fpx, fpy); ctx.lineTo(fpx, fpy - 12); ctx.stroke();
  // Flagge in der Farbe des Reiches: du blau, Gegner rot
  ctx.fillStyle = b.owner === 2 ? FOE.color : '#2f6fe0'; ctx.beginPath(); ctx.moveTo(fpx, fpy - 12); ctx.lineTo(fpx + 8, fpy - 9.5); ctx.lineTo(fpx, fpy - 7); ctx.fill();
  // Schatten (gemalte Bilder bringen ihren eigenen Boden mit)
  if (!D.img) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(bx + 3, by, w * 0.6, 4 + sz, 0, 0, Math.PI * 2); ctx.fill();
  }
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
  if (b.owner === 2 && prog >= 1) {                                    // Gebäude des Gegners: rotes Banner am Mast
    const X = bx - w / 2 + 2, Y = by - h - roofH * 0.35, wave = Math.sin(performance.now() / 300 + b.id) * 1.2;
    ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(X, Y + 6); ctx.lineTo(X, Y - 10); ctx.stroke();
    ctx.fillStyle = FOE.color; ctx.strokeStyle = FOE.dark; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(X, Y - 10); ctx.lineTo(X + 9, Y - 9 + wave); ctx.lineTo(X + 7, Y - 6 + wave); ctx.lineTo(X + 9, Y - 3 + wave); ctx.lineTo(X, Y - 3); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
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
    if (goodImg[type]) { drawGoodIcon(type, null, x, y, 4.5, 3.5); continue; }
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
  if (b.type === 'well' && !sprites.well) return drawWell(b, bx, by);
  if (T.military && !sprites[b.type]) { drawMilitary(b, T, bx, by, w, h, roofH); return drawHouseExtras(b, T, bx, by, w, h, roofH, false); }
  const img = sprites[b.type];
  if (img && !(b.ghost && !b.ok)) {                                   // gemaltes Bild statt Kasten mit Dach
    ctx.drawImage(img, bx - w / 2, by - h - roofH + 3, w, h + roofH);
    return drawHouseExtras(b, T, bx, by, w, h, roofH, true);
  }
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
  drawHouseExtras(b, T, bx, by, w, h, roofH, false);
}
// Was zu jedem Haus dazukommt – ob gemalt oder einfach gezeichnet: Rauch, Sprechblase, Wimpel
function drawHouseExtras(b, T, bx, by, w, h, roofH, painted) {
  if (T.military) drawSoldierSlots(b, bx, by, h, roofH);              // Plätze für Soldaten (Farbe = Rang)
  if (T.smoke && !b.site) {                                            // Schornstein, raucht während der Arbeit
    // Bei gemalten Bildern sitzt der Schornstein oben links im Bild: dort nur Rauch zeichnen
    const cx = painted ? bx - w * 0.3 : bx + w / 2 - 6, top = painted ? by - h - roofH * 0.75 : by - h - roofH * 0.55;
    if (!painted) {
      ctx.fillStyle = '#5a4a44'; ctx.fillRect(cx - 2.5, top - 8, 5, 10);
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.strokeRect(cx - 2.5, top - 8, 5, 10);
    }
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
    if (t) drawGoodIcon(t, null, X, Y + (goodImg[t] ? 4.5 : 3.5), goodImg[t] ? 5.8 : 7, goodImg[t] ? 5.8 : 7);   // das fehlende Werkzeug
    else { ctx.fillStyle = '#7a1e14'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('?', X, Y + 3.5); }
  }
  if (b.type === 'hq' && !painted) {                                   // Wimpel auf dem Hauptlager (das Bild hat eine Wetterfahne)
    ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(bx, by - h - roofH); ctx.lineTo(bx, by - h - roofH - 10); ctx.stroke();
    ctx.fillStyle = '#e9b44c'; ctx.beginPath(); ctx.moveTo(bx, by - h - roofH - 10); ctx.lineTo(bx + 8, by - h - roofH - 8); ctx.lineTo(bx, by - h - roofH - 6); ctx.fill();
  }
}
