// ============================================================
// Verteilungsfenster (Abend 11)
// Reiter „Verteilung“: Regler je Ware, welches Gebäude wie viel bekommt.
// Reiter „Transport“: Reihenfolge, welche Waren die Träger zuerst tragen.
// Die Einstellungen werden im Browser gemerkt und gelten auch für neue Karten.
// ============================================================
const SETTINGS_KEY = 'huegelwerk-einstellungen';
const distDlg = document.getElementById('distDlg');
const distBody = document.getElementById('distBody');
let distTab = 'dist';

const keyName = key => key === 'food' ? 'Nahrung (Brot, Fisch, Fleisch)' : key === 'tools' ? 'Werkzeuge' : GOODS[key].name;
const keyColor = key => key === 'food' ? GOODS.bread.color : key === 'tools' ? GOODS.hammer.color : GOODS[key].color;

function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ dist: distWeights, order: transportOrder })); } catch (e) { /* egal */ }
}
function loadSettings() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(SETTINGS_KEY)); } catch (e) { /* kaputt: Standard */ }
  if (!s) return;
  if (s.dist && typeof s.dist === 'object') distWeights = s.dist;
  if (Array.isArray(s.order)) {
    // nur bekannte Einträge, fehlende (z. B. nach einem Update) hinten anhängen
    const order = s.order.filter(k => TRANSPORT_DEFAULT.includes(k));
    for (const k of TRANSPORT_DEFAULT) if (!order.includes(k)) order.push(k);
    transportOrder = order;
  }
}

function distHTML() {
  let h = '<p class="dist-help">Wenn eine Ware knapp ist: Wer soll wie viel bekommen? 0 = gar nichts, 10 = am meisten.</p>';
  for (const key in DIST_GROUPS) {
    h += `<fieldset class="dist-group"><legend><i style="background:${keyColor(key)}"></i>${keyName(key)}</legend>`;
    for (const t of DIST_GROUPS[key]) {
      const w = distW(key, t), id = `dw-${key}-${t}`;
      h += `<div class="dist-row"><label for="${id}">${BUILDING_TYPES[t].name}</label>` +
        `<input type="range" id="${id}" min="0" max="10" step="1" value="${w}" data-key="${key}" data-type="${t}">` +
        `<output for="${id}">${w}</output></div>`;
    }
    h += '</fieldset>';
  }
  return h + '<div class="dlg-btns"><button type="button" data-reset="dist">Alles auf Mitte</button></div>';
}
function transportHTML() {
  let h = '<p class="dist-help">Liegen an einer Flagge mehrere Waren, tragen die Träger zuerst die, die weiter oben steht.</p><ol class="prio">';
  transportOrder.forEach((key, i) => {
    h += `<li><i style="background:${keyColor(key)}"></i><span>${keyName(key)}</span>` +
      `<button type="button" data-move="${i}" data-dir="-1" aria-label="${keyName(key)} nach oben" ${i ? '' : 'disabled'}>▲</button>` +
      `<button type="button" data-move="${i}" data-dir="1" aria-label="${keyName(key)} nach unten" ${i < transportOrder.length - 1 ? '' : 'disabled'}>▼</button></li>`;
  });
  return h + '</ol><div class="dlg-btns"><button type="button" data-reset="order">Standard-Reihenfolge</button></div>';
}
function renderDist() {
  for (const b of distDlg.querySelectorAll('.dist-tabs button')) b.setAttribute('aria-selected', b.dataset.tab === distTab);
  const top = distBody.scrollTop;
  distBody.innerHTML = distTab === 'dist' ? distHTML() : transportHTML();
  distBody.scrollTop = top;
}

document.getElementById('distOpen').addEventListener('click', () => { renderDist(); distDlg.showModal(); distBody.scrollTop = 0; });
document.getElementById('distClose').addEventListener('click', () => distDlg.close());
for (const b of distDlg.querySelectorAll('.dist-tabs button'))
  b.addEventListener('click', () => { distTab = b.dataset.tab; renderDist(); distBody.scrollTop = 0; });

// Regler bewegt: sofort wirksam
distBody.addEventListener('input', e => {
  const r = e.target;
  if (r.type !== 'range') return;
  (distWeights[r.dataset.key] = distWeights[r.dataset.key] || {})[r.dataset.type] = +r.value;
  r.nextElementSibling.textContent = r.value;
  saveSettings();
});
distBody.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.move !== undefined) {
    const i = +b.dataset.move, j = i + +b.dataset.dir;
    if (j < 0 || j >= transportOrder.length) return;
    [transportOrder[i], transportOrder[j]] = [transportOrder[j], transportOrder[i]];
    saveSettings(); renderDist();
    // den Knopf an der neuen Stelle wieder in den Fokus, damit man mehrmals tippen kann
    const again = distBody.querySelector(`[data-move="${j}"][data-dir="${b.dataset.dir}"]`) || distBody.querySelector(`[data-move="${j}"]`);
    if (again) again.focus({ preventScroll: true });
  } else if (b.dataset.reset === 'dist') { distWeights = {}; saveSettings(); renderDist(); }
  else if (b.dataset.reset === 'order') { transportOrder = TRANSPORT_DEFAULT.slice(); saveSettings(); renderDist(); }
});

loadSettings();
