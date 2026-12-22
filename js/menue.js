// Hügelwerk – menue.js
// Abend 16, Teil 1: Startmenü und Spielziel.
// Beim Öffnen und über den Knopf „Menü“ erscheint das Startmenü: „Weiterspielen“ mit dem
// gespeicherten Stand oder „Neue Karte“ (Zufallskarte). Solange ein Menü offen ist, steht das Spiel still.
// Spielziel: Wer das Hauptlager des anderen zerstört, gewinnt. Fällt dein Hauptlager, hast du verloren.
// Danach darf man auf derselben Karte weiterspielen oder eine neue beginnen.

let playTime = 0;                        // gespielte Sekunden auf dieser Karte (ohne Pausen)
let gameEnd = '';                        // '' = läuft, 'won' = gewonnen, 'lost' = verloren
let paused = false;                      // true, solange Startmenü oder Ende-Bildschirm offen sind

const startDlg = document.getElementById('startDlg'), endDlg = document.getElementById('endDlg');
const minutesText = s => { const m = Math.floor(s / 60); return m < 1 ? 'weniger als 1 Minute' : m === 1 ? '1 Minute' : m < 120 ? `${m} Minuten` : `${Math.floor(m / 60)} Std. ${m % 60} Min.`; };

// ---------- Startmenü ----------
// fresh: Es gibt noch keinen Spielstand (allererster Start) – dann nur „Los geht's!“
function openStartMenu(fresh) {
  const info = document.getElementById('startInfo'), go = document.getElementById('startGo');
  if (fresh) {
    info.textContent = 'Eine neue Zufallskarte wartet auf dich. Baue Wege, Häuser und Warenketten – und pass auf deinen Gegner auf!';
    go.textContent = 'Los geht’s!';
  } else {
    const land1 = land.reduce((a, v) => a + (v === 1), 0);
    info.textContent = `Dein Spiel: ${buildings.length} Gebäude · ${land1} Felder Land · ${minutesText(playTime)} gespielt` +
      (gameEnd === 'won' ? ' · 🏆 gewonnen' : gameEnd === 'lost' ? ' · Hauptlager verloren' : '');
    go.textContent = 'Weiterspielen';
  }
  document.getElementById('startNew').hidden = fresh;
  startFresh = fresh;
  paused = true;
  startDlg.showModal();
}
let startFresh = false;
function closeStartMenu() {
  if (startDlg.open) startDlg.close();
}
startDlg.addEventListener('close', () => {               // auch Esc schließt das Menü: dann geht es weiter
  paused = endDlg.open;
  lastTime = performance.now();                          // die Pause nicht als Spielzeit nachholen
  if (startFresh && foeHello) setTimeout(() => toast(foeHello, true, realms[2] && realms[2].buildings[0]), 300);   // antippen: zum Gegner schauen
  startFresh = false;
});
document.getElementById('startGo').addEventListener('click', closeStartMenu);
document.getElementById('startNew').addEventListener('click', () => { newMapOpened = Date.now(); newMapDlg.showModal(); });
document.getElementById('menuOpen').addEventListener('click', () => openStartMenu(false));

// „Neue Karte“ fragt erst nach – ein versehentlicher Tipp soll nicht das ganze Spiel löschen.
// Der Ja-Knopf reagiert erst nach einer halben Sekunde, damit ein Doppeltipp nicht durchrutscht.
const newMapDlg = document.getElementById('newMapDlg');
let newMapOpened = 0;
document.getElementById('newMapNo').addEventListener('click', () => newMapDlg.close());
document.getElementById('newMapYes').addEventListener('click', () => {
  if (Date.now() - newMapOpened < 500) return;
  newMapDlg.close();
  startNewMap();
});
function startNewMap() {
  generateMap(); hover = null; centerCamera(); updateStock();
  saveGame();                                            // der alte Spielstand wird ersetzt
  if (endDlg.open) endDlg.close();
  closeStartMenu();
  paused = false; lastTime = performance.now();
  draw();
  toast('Neue Karte – viel Spaß!', true);
  if (foeHello) setTimeout(() => toast(foeHello, true, realms[2] && realms[2].buildings[0]), 2500);
}

// ---------- Sieg und Niederlage ----------
// Aufgerufen, wenn ein Hauptlager fällt (kampf.js). Der Bildschirm kommt kurz danach, damit man
// die Meldung noch sieht.
function endGame(result) {
  if (gameEnd) return;                                   // nur einmal pro Karte
  gameEnd = result;
  setTimeout(showEnd, 1500);
}
function showEnd() {
  const won = gameEnd === 'won';
  sfx(won ? 'victory' : 'defeat');
  const mine = buildings.filter(b => !b.site);
  const stats = [
    ['Spielzeit', minutesText(playTime)],
    ['Gebäude', mine.length],
    ['Land', land.reduce((a, v) => a + (v === 1), 0) + ' Felder'],
    ['Soldaten', soldierTotal()],
    ['Erobert', buildings.filter(b => b.won).length + ' Militärgebäude'],
    ['Einwohner', population()],
  ];
  document.getElementById('endIcon').textContent = won ? '🏆' : '🏚️';
  document.getElementById('endTitle').textContent = won ? 'Gewonnen!' : 'Verloren …';
  document.getElementById('endText').textContent = won
    ? `Das Hauptlager von ${FOE.name} ist zerstört. Du hast ${FOE.name} besiegt!`
    : `${FOE.name} hat dein Hauptlager zerstört. Du kannst mit deinen Lagerhäusern weiterspielen oder eine neue Karte beginnen.`;
  const list = document.getElementById('endStats');
  list.replaceChildren(...stats.map(([k, v]) => { const d = document.createElement('div'); d.innerHTML = '<dt></dt><dd></dd>'; d.firstChild.textContent = k; d.lastChild.textContent = v; return d; }));
  endDlg.classList.toggle('won', won);
  paused = true;
  if (startDlg.open) startDlg.close();
  endDlg.showModal();
}
document.getElementById('endGo').addEventListener('click', () => endDlg.close());
document.getElementById('endNew').addEventListener('click', startNewMap);
endDlg.addEventListener('close', () => { paused = startDlg.open; lastTime = performance.now(); });
