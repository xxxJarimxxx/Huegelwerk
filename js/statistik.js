// Hügelwerk – statistik.js
// Abend 16, Teil 2: Statistik. Alle STAT_EVERY Sekunden Spielzeit merkt sich das Spiel für dich und
// für Lilaland: Einwohner, Soldaten, Land und wie viele Waren bisher hergestellt wurden. Das Fenster
// „Statistik“ (im Menü und auf dem Ende-Bildschirm) zeigt daraus Kurven über die Zeit – du gegen Lilaland.
// Wird die Liste zu lang, wird jeder zweite Wert weggelassen und der Abstand verdoppelt.

const STAT_EVERY = 20, STAT_MAX = 180;
const STAT_COLORS = { 1: '#5b9bf5', 2: '#e5533f' };   // du blau, Gegner rot – geprüft auf Farbschwäche; Gegner zusätzlich gestrichelt
let made = { 1: {}, 2: {} };            // hergestellte Waren je Reich und Art (zählt produce)
let history = [];                       // [Zeit, Einw.1, Sold.1, Land1, Waren1, Einw.2, Sold.2, Land2, Waren2, {je Ware 1}, {je Ware 2}]
let statEvery = STAT_EVERY, nextStat = 0;

function resetStats() { made = { 1: {}, 2: {} }; history = []; statEvery = STAT_EVERY; nextStat = 0; }
const madeTotal = o => Object.values(made[o] || {}).reduce((a, n) => a + n, 0);
function realmNumbers(o) {
  const r = o === 1 ? 1 : realms[2] ? 2 : 0;
  if (!r) return [null, null, null, null];
  return withRealm(r, () => [population(), soldierTotal(), land.reduce((a, v) => a + (v === r), 0), madeTotal(r)]);
}
// Ein Messpunkt: Zahlen beider Reiche plus die Zähler je Ware (für die Kurve einer einzelnen Ware)
const statRow = () => [Math.round(playTime), ...realmNumbers(1), ...realmNumbers(2), { ...made[1] }, realms[2] ? { ...made[2] } : null];
// Aus updateEconomy: zur rechten Zeit einen Messpunkt nehmen
function recordStats() {
  if (playTime < nextStat) return;
  history.push(statRow());
  if (history.length > STAT_MAX) { history = history.filter((_, k) => k % 2 === 0 || k === history.length - 1); statEvery *= 2; }
  nextStat = playTime + statEvery;
}

// ---------- Das Fenster ----------
const STAT_TABS = {
  goods: { name: 'Waren', title: 'Hergestellte Waren pro Minute', col: 4, rate: true },
  pop: { name: 'Einwohner', title: 'Einwohner', col: 1 },
  sol: { name: 'Soldaten', title: 'Soldaten', col: 2 },
  land: { name: 'Land', title: 'Land (Felder)', col: 3 },
};
const statsDlg = document.getElementById('statsDlg'), statsBody = document.getElementById('statsBody');
let statsTab = 'goods', statsGood = null;            // statsGood: gerade angetippte einzelne Ware
function openStats() { recordNow(); statsGood = null; renderStats(); statsDlg.showModal(); }
function recordNow() {                                   // den aktuellen Stand als letzten Punkt dazunehmen
  const last = history[history.length - 1];
  if (!last || playTime - last[0] >= 5) history.push(statRow());
}
// Reihe für ein Reich: [[Zeit, Wert], …]; bei Waren die Rate pro Minute zwischen zwei Messpunkten.
// good: nur diese eine Ware (aus den Zählern je Ware; ältere Messpunkte ohne sie werden übersprungen)
function series(tab, o, good) {
  const c = good ? 9 + (o === 2 ? 1 : 0) : STAT_TABS[tab].col + (o === 2 ? 4 : 0), out = [];
  const val = h => !good ? h[c] : h[c] ? h[c][good] || 0 : null;
  for (let k = 0; k < history.length; k++) {
    const h = history[k];
    if (val(h) === null || val(h) === undefined) continue;
    if (!STAT_TABS[tab].rate) { out.push([h[0], h[c]]); continue; }
    if (!k) continue;
    let j = k - 1;                                        // über etwa eine Minute mitteln, sonst ist die Kurve zu zackig
    while (j > 0 && h[0] - history[j][0] < 60) j--;
    while (good && j < k - 1 && !history[j][c]) j++;        // ältere Punkte ohne Zähler je Ware überspringen
    const p = history[j], dt = h[0] - p[0];
    if (dt > 0 && val(p) !== null && val(p) !== undefined) out.push([h[0], Math.max(0, Math.round((val(h) - val(p)) / dt * 60 * 10) / 10)]);
  }
  return out;
}
const fmt = v => v === null || v === undefined ? '–' : (Math.round(v * 10) / 10).toLocaleString('de-DE');
const minLabel = s => `${Math.round(s / 60)} Min`;

function renderStats() {
  for (const b of statsDlg.querySelectorAll('.dist-tabs button')) b.setAttribute('aria-selected', b.dataset.tab === statsTab);
  if (statsTab !== 'goods') statsGood = null;
  const T = STAT_TABS[statsTab], g = statsGood, s1 = series(statsTab, 1, g), s2 = series(statsTab, 2, g);
  const now1 = s1.length ? s1[s1.length - 1][1] : null, now2 = s2.length ? s2[s2.length - 1][1] : null;
  const title = g ? `<i class="st-good" style="background:${GOODS[g].color}"></i>${GOODS[g].name} pro Minute` : T.title;
  let html = (g ? `<button type="button" class="st-back" data-back="1">‹ Alle Waren</button>` : '') +
    `<p class="dist-help"><b>${title}</b> · Spielzeit ${minutesText(playTime)}</p>` +
    `<div class="st-legend"><span><i class="st-key"></i>Du: <b>${fmt(now1)}</b></span>` +
    (realms[2] ? `<span><i class="st-key foe"></i>${FOE.name}: <b>${fmt(now2)}</b></span>` : '') + `</div>`;
  html += s1.length >= 2 ? chartSVG(s1, s2) : `<p class="st-empty">${g ? 'Für diese Ware gibt es noch keinen Verlauf – er wird ab jetzt aufgezeichnet.' : 'Noch zu wenig Spielzeit – die Kurven erscheinen nach etwa einer Minute.'}</p>`;
  if (g) html += `<p class="st-total">Insgesamt hergestellt: <b>Du ${fmt(made[1][g] || 0)}</b>` + (realms[2] ? ` · <b>${FOE.name} ${fmt(made[2][g] || 0)}</b>` : '') + '</p>';
  else if (statsTab === 'goods') html += goodsTable();
  html += valuesTable(s1, s2);
  statsBody.innerHTML = html;
  const svg = statsBody.querySelector('svg');
  if (svg) hookHover(svg, s1, s2);
}
// Liniendiagramm als SVG: dünne Linien, leise Hilfslinien, Namen am Linienende
const CH = { w: 340, h: 190, l: 36, r: 62, t: 10, b: 24 };
let chartScale = { tMax: 60, vMax: 1 };
function chartSVG(s1, s2) {
  const all = s1.concat(s2), tMax = Math.max(60, ...all.map(p => p[0])), vMax = niceMax(Math.max(1, ...all.map(p => p[1])));
  chartScale = { tMax, vMax };
  const X = t => CH.l + t / tMax * (CH.w - CH.l - CH.r), Y = v => CH.t + (1 - v / vMax) * (CH.h - CH.t - CH.b);
  let g = '';
  for (let k = 0; k <= 4; k++) {                          // waagrechte Hilfslinien mit Zahlen
    const v = vMax * k / 4, y = Y(v);
    g += `<line x1="${CH.l}" x2="${CH.w - CH.r}" y1="${y}" y2="${y}" class="st-grid"/><text x="${CH.l - 5}" y="${y + 4}" class="st-ax" text-anchor="end">${fmt(v)}</text>`;
  }
  const step = niceMax(tMax / 60 / 4) * 60;              // Zeitachse in Minuten
  for (let t = 0; t <= tMax + 1; t += step) g += `<text x="${X(t)}" y="${CH.h - 6}" class="st-ax" text-anchor="middle">${minLabel(t)}</text>`;
  const path = s => s.map((p, k) => `${k ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
  const ends = [];
  if (s2.length >= 2) { g += `<path d="${path(s2)}" class="st-line foe" style="stroke:${STAT_COLORS[2]}"/>`; ends.push({ y: Y(s2[s2.length - 1][1]), x: X(s2[s2.length - 1][0]), name: FOE.name, c: STAT_COLORS[2] }); }
  g += `<path d="${path(s1)}" class="st-line" style="stroke:${STAT_COLORS[1]}"/>`;
  ends.push({ y: Y(s1[s1.length - 1][1]), x: X(s1[s1.length - 1][0]), name: 'Du', c: STAT_COLORS[1] });
  if (ends.length === 2 && Math.abs(ends[0].y - ends[1].y) < 14) {   // Namen nicht übereinander schreiben
    const m = (ends[0].y + ends[1].y) / 2, up = ends[0].y <= ends[1].y ? 0 : 1;
    ends[up].y = m - 7; ends[1 - up].y = m + 7;
  }
  for (const e of ends) g += `<circle cx="${e.x}" cy="${e.y}" r="3.5" fill="${e.c}" class="st-dot"/><text x="${e.x + 7}" y="${e.y + 4}" class="st-name">${e.name}</text>`;
  g += `<g class="st-hover" visibility="hidden"><line class="st-cross" y1="${CH.t}" y2="${CH.h - CH.b}"/><circle r="4" class="st-hd1" fill="${STAT_COLORS[1]}"/><circle r="4" class="st-hd2" fill="${STAT_COLORS[2]}"/></g>`;
  return `<div class="st-chart"><svg viewBox="0 0 ${CH.w} ${CH.h}" role="img" aria-label="Verlauf über die Zeit, du und ${FOE.name}">${g}` +
    `<rect x="${CH.l}" y="0" width="${CH.w - CH.l - CH.r}" height="${CH.h}" fill="transparent" class="st-hit"/></svg><div class="st-tip" hidden></div></div>`;
  function niceMax(v) { const e = 10 ** Math.floor(Math.log10(v)), f = v / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e; }
}
// Finger oder Maus über dem Diagramm: senkrechte Linie und die Werte zu dieser Zeit
function hookHover(svg, s1, s2) {
  const tip = svg.parentNode.querySelector('.st-tip'), hov = svg.querySelector('.st-hover');
  const { tMax, vMax } = chartScale;
  const X = t => CH.l + t / tMax * (CH.w - CH.l - CH.r), Y = v => CH.t + (1 - v / vMax) * (CH.h - CH.t - CH.b);
  const near = (s, t) => s.reduce((b, p) => !b || Math.abs(p[0] - t) < Math.abs(b[0] - t) ? p : b, null);
  const show = e => {
    const r = svg.getBoundingClientRect(), sx = (e.clientX - r.left) / r.width * CH.w;
    const t = Math.max(0, Math.min(tMax, (sx - CH.l) / (CH.w - CH.l - CH.r) * tMax));
    const p1 = near(s1, t), p2 = s2.length ? near(s2, t) : null;
    if (!p1) return;
    hov.setAttribute('visibility', 'visible');
    const cross = hov.querySelector('.st-cross'); cross.setAttribute('x1', X(p1[0])); cross.setAttribute('x2', X(p1[0]));
    const d1 = hov.querySelector('.st-hd1'), d2 = hov.querySelector('.st-hd2');
    d1.setAttribute('cx', X(p1[0])); d1.setAttribute('cy', Y(p1[1]));
    if (p2) { d2.setAttribute('cx', X(p2[0])); d2.setAttribute('cy', Y(p2[1])); d2.setAttribute('visibility', 'visible'); } else d2.setAttribute('visibility', 'hidden');
    tip.hidden = false;
    tip.innerHTML = `<b>${minLabel(p1[0])}</b><br><i class="st-key"></i>Du: ${fmt(p1[1])}` + (p2 ? `<br><i class="st-key foe"></i>${FOE.name}: ${fmt(p2[1])}` : '');
    const left = X(p1[0]) / CH.w * r.width;
    tip.style.left = Math.max(0, Math.min(r.width - tip.offsetWidth, left - tip.offsetWidth / 2)) + 'px';
  };
  const hide = () => { hov.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  svg.addEventListener('pointerdown', show); svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerleave', hide);
}
// Waren-Reiter: alle bisher hergestellten Waren, die meisten zuerst. Ein Tipp auf eine Ware zeigt ihre Kurve.
function goodsTable() {
  const keys = [...new Set([...Object.keys(made[1]), ...Object.keys(made[2] || {})])]
    .sort((a, b) => ((made[1][b] || 0) + (made[2][b] || 0)) - ((made[1][a] || 0) + (made[2][a] || 0)));
  if (!keys.length) return '';
  return `<table class="st-table st-goods"><caption>Insgesamt hergestellt <small>– tippe auf eine Ware für ihre Kurve</small></caption><thead><tr><th>Ware</th><th>Du</th>${realms[2] ? `<th>${FOE.name}</th>` : ''}</tr></thead><tbody>` +
    keys.map(k => `<tr data-good="${k}"><td><button type="button" class="st-goodbtn"><i class="st-good" style="background:${GOODS[k].color}"></i>${GOODS[k].name} <span aria-hidden="true">›</span></button></td><td>${fmt(made[1][k] || 0)}</td>${realms[2] ? `<td>${fmt(made[2][k] || 0)}</td>` : ''}</tr>`).join('') +
    `</tbody></table>`;
}
statsBody.addEventListener('click', e => {               // Ware antippen (ganze Zeile) oder zurück zu allen Waren
  const row = e.target.closest('[data-good]'), back = e.target.closest('[data-back]');
  if (!row && !back) return;
  statsGood = row ? row.dataset.good : null;
  renderStats(); statsBody.scrollTop = 0;
});
// Alle Werte als Tabelle (zum Nachlesen, auch ohne Farben) – höchstens 12 Zeilen, gleichmäßig verteilt
function valuesTable(s1, s2) {
  if (!s1.length) return '';
  const n = s1.length, pick = n <= 12 ? s1.map((_, k) => k) : Array.from({ length: 12 }, (_, k) => Math.round(k * (n - 1) / 11));
  const at = (s, t) => { const p = s.find(q => q[0] === t); return p ? p[1] : null; };
  return `<details class="st-more"><summary>Alle Werte als Tabelle</summary><table class="st-table"><thead><tr><th>Zeit</th><th>Du</th>${realms[2] ? `<th>${FOE.name}</th>` : ''}</tr></thead><tbody>` +
    pick.map(k => `<tr><td>${minLabel(s1[k][0])}</td><td>${fmt(s1[k][1])}</td>${realms[2] ? `<td>${fmt(at(s2, s1[k][0]))}</td>` : ''}</tr>`).join('') + `</tbody></table></details>`;
}
for (const b of statsDlg.querySelectorAll('.dist-tabs button')) b.addEventListener('click', () => { statsTab = b.dataset.tab; statsGood = null; renderStats(); });
document.getElementById('statsClose').addEventListener('click', () => statsDlg.close());
document.getElementById('startStats').addEventListener('click', openStats);
document.getElementById('endStatsBtn').addEventListener('click', openStats);
