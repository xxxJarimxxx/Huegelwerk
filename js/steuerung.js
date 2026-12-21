// Hügelwerk – steuerung.js
// Maus, Finger, Mausrad, Tippen-Aktionen, Baumenü und Knöpfe.

// ---------- Eingabe: Maus, Finger, Mausrad ----------
const pointers = new Map();
let pinchDist = 0, pinchMid = null;
function pos(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function pinchState() {
  const [a, b] = [...pointers.values()];
  return { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
}
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, pos(e));
  canvas.classList.add('drag');
  if (pointers.size === 1) { tapStart = pos(e); tapValid = true; } else tapValid = false;
  if (pointers.size === 2) { const p = pinchState(); pinchDist = p.dist; pinchMid = p.mid; }
});
canvas.addEventListener('pointermove', e => {
  const p = pos(e);
  if (!pointers.has(e.pointerId)) {
    if (e.pointerType === 'mouse') { updateHover(p.x, p.y); draw(); }
    return;
  }
  const last = pointers.get(e.pointerId);
  pointers.set(e.pointerId, p);
  if (tapValid && Math.hypot(p.x - tapStart.x, p.y - tapStart.y) > 8) tapValid = false;
  if (pointers.size === 1) {
    cam.x -= (p.x - last.x) / cam.zoom; cam.y -= (p.y - last.y) / cam.zoom;
    clampCamera();
    if (e.pointerType === 'mouse') updateHover(p.x, p.y);
    draw();
  } else if (pointers.size === 2) {
    const s = pinchState();
    cam.x -= (s.mid.x - pinchMid.x) / cam.zoom; cam.y -= (s.mid.y - pinchMid.y) / cam.zoom;
    if (pinchDist > 0) zoomAt(s.mid.x, s.mid.y, s.dist / pinchDist);
    pinchDist = s.dist; pinchMid = s.mid;
    clampCamera(); draw();
  }
});
let tapStart = null, tapValid = false;
// Ein kurzer Klick/Tipp ohne Verschieben = Aktion an dieser Stelle
function onTap(sx, sy) {
  const w = screenToWorld(sx, sy);
  if (!tool) {                                       // Nur ansehen: Infos zum Gebäude
    const id = buildingAt(w.x, w.y), b = buildings.find(o => o.id === id) || realmBuildings(2).find(o => o.id === id);
    const m = b ? -1 : markerAt(w.x, w.y);
    if (b && b.owner === 2 && canBeAttacked(b)) openAttack(b);   // fremdes Militärgebäude: angreifen?
    else if (b) toast(b.owner === 2 ? `${FOE.name}: ` + withRealm(2, () => buildingInfo(b)) : buildingInfo(b), true);
    else if (m >= 0) toast(markerInfo(m), true);         // Tipp auf ein Schild: Rohstoff und Menge
    selected = b ? b.id : 0;                         // Tipp daneben blendet den Bereich wieder aus
    draw();
    return;
  }
  if (tool === 'demolish') {
    // Zuerst das Haus selbst, sonst ein Weg, sonst das Gebäude über Grundfläche/Flagge
    const pick = pickPoint(w.x, w.y);
    const front = buildings.slice().sort((a, b) => b.y - a.y || b.x - a.x);
    const house = front.find(b => onHouse(b, w.x, w.y));
    const r = roadPointAt(w.x, w.y);
    if (house) demolish(house.id);
    else if (r >= 0) removeRoad(roadChainAt(r));
    else if (pick && occupied[idx(pick.x, pick.y)]) demolish(occupied[idx(pick.x, pick.y)]);
    else toast('Hier steht nichts zum Abreißen', false);
    demolishTarget = 0; roadTarget = null;
    draw(); return;
  }
  if (tool === 'geologist') {
    const p = pickPoint(w.x, w.y);
    if (p) {
      let i = idx(p.x, p.y);
      if (!isStop(i)) { const b = buildings.find(o => o.id === buildingAt(w.x, w.y)); if (b) i = flagIdx(b); }
      if (!isStop(i)) { geoPreview = -1; toast('Tippe auf eine Flagge – am besten am Fuß der Berge', false); }
      else if (geoPreview === i) { sendGeologist(i); geoPreview = -1; }     // zweiter Tipp: losschicken
      else { geoPreview = i; toast('Das ist der Suchbereich – noch einmal tippen, um den Geologen zu schicken', true); }
    }
    draw(); return;
  }
  if (tool === 'flag') {
    const p = pickPoint(w.x, w.y);
    if (p) placeFlag(idx(p.x, p.y));
    draw(); return;
  }
  if (tool === 'road') {
    const p = pickPoint(w.x, w.y);
    if (p) {
      let i = idx(p.x, p.y);
      // Tipp auf ein Haus beginnt/endet an dessen Flagge
      if (!isNode(i)) { const id = buildingAt(w.x, w.y); const b = buildings.find(o => o.id === id); if (b) i = idx(...flagOf(b.x, b.y)); }
      roadTap(i);
    }
    draw(); return;
  }
  const p = pickPoint(w.x, w.y);
  if (p) placeBuilding(p.x, p.y, tool);
  draw();
}
function endPointer(e) {
  if (e.type === 'pointerup' && tapValid && pointers.size === 1) { const p = pos(e); onTap(p.x, p.y); }
  tapValid = false;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchDist = 0;
  if (pointers.size === 0) canvas.classList.remove('drag');
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { hover = null; demolishTarget = 0; draw(); } });
// iPhone/Safari: Die ganze Seite darf nicht zoomen (sonst rutscht die obere Leiste aus dem Bild
// und man kommt nicht mehr an die Knöpfe). Gezoomt wird nur die Karte, mit zwei Fingern oder + und −.
for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
let lastTouchEnd = 0;                                    // schnelles Doppeltippen (z. B. auf +) zoomt sonst die Seite
document.addEventListener('touchend', e => {
  const now = Date.now();
  if (now - lastTouchEnd < 350 && e.target !== canvas) {
    e.preventDefault();
    const b = e.target.closest && e.target.closest('button, .msg.go');
    if (b) b.click();                                    // der zweite Tipp zählt trotzdem
  }
  lastTouchEnd = now;
}, { passive: false });
// Falls die Seite doch einmal vergrößert wurde: zurück auf normale Größe
if (window.visualViewport) visualViewport.addEventListener('resize', () => {
  if (visualViewport.scale <= 1.01) return;
  const m = document.querySelector('meta[name=viewport]'), c = m.content;
  m.content = 'width=device-width, initial-scale=1, maximum-scale=1';
  setTimeout(() => { m.content = c; }, 50);
});
canvas.addEventListener('wheel', e => { e.preventDefault(); const p = pos(e); zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });

document.getElementById('zin').addEventListener('click', () => zoomAt(W / 2, H / 2, 1.25));
document.getElementById('zout').addEventListener('click', () => zoomAt(W / 2, H / 2, 0.8));
// Baumenü aufbauen
const menu = document.getElementById('menu');
const menuTools = document.getElementById('menuTools');
const menuToggle = document.getElementById('menuToggle');
const menuCurrent = document.getElementById('menuCurrent');
const smallScreen = () => matchMedia('(max-width:700px),(max-height:560px)').matches;
function setMenuOpen(open) {
  menu.classList.toggle('closed', !open);
  menuToggle.setAttribute('aria-expanded', open);
}
menuToggle.addEventListener('click', () => setMenuOpen(menu.classList.contains('closed')));
setMenuOpen(!smallScreen());   // auf dem Handy startet das Menü zugeklappt
// Werkzeuge in Gruppen: „Nur ansehen“ und „Abreißen“ stehen immer oben, darunter Reiter für die Gruppen
const GROUPS = [
  { key: 'wood',  name: 'Holz & Stein' },
  { key: 'mine',  name: 'Bergbau' },
  { key: 'food',  name: 'Nahrung' },
  { key: 'metal', name: 'Metall' },
  { key: 'roads', name: 'Wege & Lager' },
  { key: 'military', name: 'Militär' }
];
const GROUP_OF = { woodcutter: 'wood', forester: 'wood', sawmill: 'wood', quarry: 'wood',
  mineCoal: 'mine', mineIron: 'mine', mineGold: 'mine', mineGranite: 'mine', storehouse: 'roads', donkeyfarm: 'roads',
  barracks: 'military', watchtower: 'military', guardhouse: 'military', fortress: 'military', castle: 'military', armory: 'military',
  farm: 'food', well: 'food', mill: 'food', bakery: 'food',
  fisher: 'food', hunter: 'food', pigfarm: 'food', butcher: 'food', brewery: 'food',
  smelter: 'metal', mint: 'metal', toolsmith: 'metal', weaponsmith: 'metal' };
const tools = [{ key: null, name: 'Nur ansehen', col: null }, { key: 'demolish', name: 'Abreißen', col: '#c8281e' }].concat(
  [{ key: 'geologist', name: 'Geologe schicken', col: '#7a4fa0', group: 'mine' }],
  Object.entries(BUILDING_TYPES).filter(([, T]) => !T.fixed)
    .map(([key, T]) => ({ key, name: T.name, size: T.size, col: T.ore ? T.roof : T.wall, group: GROUP_OF[key] || 'wood' })),
  [{ key: 'road', name: 'Weg bauen', col: '#d8b77a', group: 'roads' }, { key: 'flag', name: 'Flagge setzen', col: '#f2c230', group: 'roads' }]);
let menuGroup = 'wood';
// Baukosten als kleine Zeichen: Brett = helles Rechteck, Stein = graue Kugel (wie auf der Baustelle)
const costChips = cost => '<span class="cost">' + Object.keys(cost).map(k =>
  `<span><em class="c-${k}" style="background:${GOODS[k].color}"></em>${cost[k]}</span>`).join('') + '</span>';
const toolButton = t => {
  const cost = t.key && BUILDING_TYPES[t.key] && BUILDING_TYPES[t.key].cost;
  const label = cost ? ` aria-label="${t.name}, ${SIZE_NAMES[t.size]}, kostet ${costText(cost)}" title="Kosten: ${costText(cost)}"` : '';
  return `<button type="button" data-tool="${t.key || ''}" aria-pressed="${t.key === tool}"${label}>` +
    (t.col ? `<i style="background:${t.col}"></i>` : '') +
    `<span class="tl"><span>${t.name}${t.size ? ` <small>${SIZE_NAMES[t.size]}</small>` : ''}</span>` +
    (cost ? costChips(cost) : '') + `</span></button>`;
};
function renderMenu() {
  menuTools.innerHTML =
    `<div class="menu-row">${tools.filter(t => !t.group).map(toolButton).join('')}</div>` +
    `<div class="menu-tabs" role="tablist" aria-label="Gruppen">` + GROUPS.map(g =>
      `<button type="button" role="tab" data-group="${g.key}" aria-selected="${g.key === menuGroup}">${g.name}</button>`).join('') + `</div>` +
    `<div class="menu-group" role="tabpanel">${tools.filter(t => t.group === menuGroup).map(toolButton).join('')}</div>`;
}
renderMenu();
function setTool(key) {
  tool = key || null;
  demolishTarget = 0; roadTarget = null; draft = null; preview = null; selected = 0; geoPreview = -1;
  const t = tools.find(t => t.key === tool);
  if (t.group && t.group !== menuGroup) { menuGroup = t.group; renderMenu(); }
  menuTools.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.tool || null) === tool));
  menuCurrent.textContent = t.name;
  draw();
}
menuTools.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.group) { menuGroup = b.dataset.group; renderMenu(); return; }   // Reiter wechseln, Menü bleibt offen
  setTool(b.dataset.tool);
  if (smallScreen()) setMenuOpen(false);   // auf dem Handy nach der Wahl zuklappen
});
window.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (draft) { draft = null; preview = null; draw(); } else setTool(null);
});
// „Neue Karte“ fragt erst nach – ein versehentlicher Tipp soll nicht das ganze Spiel löschen.
// Der Ja-Knopf reagiert erst nach einer halben Sekunde, damit ein Doppeltipp nicht durchrutscht.
const newMapDlg = document.getElementById('newMapDlg');
let newMapOpened = 0;
document.getElementById('newMap').addEventListener('click', () => { newMapOpened = Date.now(); newMapDlg.showModal(); });
document.getElementById('newMapNo').addEventListener('click', () => newMapDlg.close());
document.getElementById('newMapYes').addEventListener('click', () => {
  if (Date.now() - newMapOpened < 500) return;
  newMapDlg.close();
  generateMap(); hover = null; centerCamera(); updateStock(); draw();
  if (foeHello) setTimeout(() => toast(foeHello, true), 600);
  saveGame();                                           // der alte Spielstand wird ersetzt
  toast('Neue Karte – viel Spaß!', true);
});
// iPhone-App vom Home-Bildschirm: volle Bildschirmhöhe nutzen (sonst bleibt unten ein Balken frei).
// screen.width/height gelten auf dem iPhone immer fürs Hochformat, daher je nach Drehung tauschen.
function fitApp() {
  if (!navigator.standalone) return;
  const portrait = matchMedia('(orientation: portrait)').matches;
  const full = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
  document.documentElement.classList.add('app');
  document.documentElement.style.setProperty('--app-h', Math.max(full, window.innerHeight) + 'px');
}
fitApp();
window.addEventListener('resize', () => { fitApp(); resize(); });
// Lageranzeige und Meldungen immer unter der oberen Leiste halten (sie ist auf dem Handy höher)
const bar = document.querySelector('.bar');
const fitBar = () => document.documentElement.style.setProperty('--bar-h', bar.offsetHeight + 'px');
new ResizeObserver(fitBar).observe(bar); fitBar();
