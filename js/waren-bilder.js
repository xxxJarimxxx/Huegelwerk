// Hügelwerk – waren-bilder.js
// Bilder für Waren und Werkzeuge (gemalt mit ChatGPT, freigestellt, je 128×128 Pixel in bilder/waren/).
// Für jede Ware in GOOD_PICS gibt es ein Bild; alle anderen werden wie bisher als farbiges Kästchen gezeichnet.
// Die Bilder werden einmal verkleinert (scharf und schnell beim Zeichnen) und dann überall benutzt:
// auf dem Kopf der Träger, auf dem Esel, an den Flaggen, auf der Baustelle, in der Sprechblase
// „Werkzeug fehlt“ und in Lager, Baukosten und Statistik.

const GOOD_PICS = Object.keys(GOODS);      // Waren mit Bild (Schlüssel aus GOODS) – inzwischen alle
const goodImg = {};                        // Schlüssel → verkleinertes Bild (Canvas), sobald geladen
for (const k of GOOD_PICS) {
  const im = new Image();
  im.onload = () => {                                   // auf 48 Pixel verkleinern: schärfer und schneller
    const c = document.createElement('canvas'); c.width = c.height = 48;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, 48, 48);
    goodImg[k] = c;
  };
  im.src = `bilder/waren/${k}.png`;
}

// Eine Ware auf der Karte zeichnen. X, Y = Mitte unten; w, h = Größe des bisherigen Kästchens
function drawGoodIcon(type, color, X, Y, w, h) {
  const im = type && goodImg[type];
  if (im) { const s = Math.max(w, h) * 1.6; ctx.drawImage(im, X - s / 2, Y - s, s, s); return; }
  ctx.fillStyle = color || (GOODS[type] && GOODS[type].color) || '#999';
  ctx.fillRect(X - w / 2, Y - h, w, h);
  ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 0.6; ctx.strokeRect(X - w / 2, Y - h, w, h);
}
// Dasselbe als HTML (Lager, Baukosten, Statistik): Bild oder farbiges Kästchen
const hasGoodPic = k => GOOD_PICS.includes(k);
function goodIconHTML(k, cls = '') {
  return hasGoodPic(k) ? `<img class="gicon ${cls}" src="bilder/waren/${k}.png" alt="">`
    : `<i class="${cls}" style="background:${GOODS[k].color}"></i>`;
}
