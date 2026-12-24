// Hügelwerk – figuren-bilder.js
// Gemalte Bilder (mit ChatGPT, freigestellt) für Leute, Soldaten, Bäume, Felsen und Wildtiere.
// Jedes Bild wird beim Laden in mehreren Größen vorbereitet (wie eine Bildpyramide). Beim Zeichnen
// nimmt das Spiel die kleinste Größe, die noch scharf genug ist – das sieht ruhig aus und geht schnell.
// Solange ein Bild noch lädt, zeichnet das Spiel die alte, einfache Form.

const PICS = {};                                                     // Name → [große … kleine Fassung]
let picsWanted = 0, picsReady = false;                                // erst wenn alle Bilder da sind, wird umgeschaltet
function loadPics(folder, names) {
  for (const n of names) {
    picsWanted++;
    const im = new Image();
    im.onload = () => {
      const levels = [];
      let src = im, w = im.width, h = im.height;
      while (true) {                                                  // jede Stufe halb so groß, bis etwa 12 Pixel
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
        levels.push(c);
        if (h < 24) break;
        src = c; w = Math.max(1, Math.round(w / 2)); h = Math.max(1, Math.round(h / 2));
      }
      PICS[n] = levels;
      if (Object.keys(PICS).length === picsWanted) picsReady = true;
    };
    im.src = `bilder/${folder}/${n}.png`;
  }
}
loadPics('figuren', ['traeger', 'bauarbeiter', 'holzfaeller', 'foerster', 'steinmetz', 'geologe', 'bauer', 'fischer', 'jaeger',
  'soldat0', 'soldat1', 'soldat2', 'soldat3', 'soldat4', 'saegewerker', 'bergmann', 'brunnenbauer', 'mueller', 'baecker',
  'schweinehirt', 'metzger', 'brauer', 'eselzuechter', 'schmelzer', 'muenzpraeger', 'schmied', 'waffenschmied', 'ruestmeister',
  'buerger', 'buergerin']);
loadPics('natur', ['baum1', 'baum2', 'tanne', 'jungbaum', 'setzling', 'stumpf', 'fels3a', 'fels3b', 'fels2a', 'fels2b', 'fels1a', 'fels1b',
  'hirsch', 'hirsch_grast', 'hirsch_liegt', 'hirschkuh', 'hirschkuh_grast', 'hirschkuh_liegt', 'kitz', 'kitz_grast', 'kitz_liegt']);
loadPics('waren', ['donkey']);                                        // der Esel läuft auch als Bild herum

const hasPic = () => picsReady;
// Bild zeichnen: Fußpunkt X, Y (Mitte unten), Höhe h in Weltpixeln.
// opt: flip (spiegeln, schaut nach links), rot (kippen um den Fußpunkt), shear (oben zur Seite schieben), alpha
function drawPic(n, X, Y, h, opt) {
  const lv = PICS[n];
  if (!lv) return false;
  const need = h * cam.zoom * dpr;                                    // so viele Bildschirmpunkte hoch
  let c = lv[0];
  for (const l of lv) { if (l.height >= need) c = l; else break; }
  const w = h * c.width / c.height;
  if (!opt) { ctx.drawImage(c, X - w / 2, Y - h, w, h); return true; }
  ctx.save();
  ctx.translate(X, Y);
  if (opt.alpha !== undefined) ctx.globalAlpha *= opt.alpha;
  if (opt.rot) ctx.rotate(opt.rot);
  if (opt.shear) ctx.transform(1, 0, opt.shear, 1, 0, 0);
  if (opt.flip) ctx.scale(-1, 1);
  ctx.drawImage(c, -w / 2, -h, w, h);
  ctx.restore();
  return true;
}
// In welche Richtung schaut jemand? Aus der letzten Bewegung gemerkt (1 = rechts, -1 = links)
function facing(o, X) {
  if (o._lx !== undefined && Math.abs(X - o._lx) > 0.02) o._dir = X > o._lx ? 1 : -1;
  o._lx = X;
  return o._dir || 1;
}
// Bild für jeden Beruf (Schlüssel = Gebäudeart bzw. Art des Arbeiters)
const JOB_PIC = {
  woodcutter: 'holzfaeller', forester: 'foerster', sawmill: 'saegewerker', quarry: 'steinmetz',
  mineCoal: 'bergmann', mineIron: 'bergmann', mineGold: 'bergmann', mineGranite: 'bergmann',
  farm: 'bauer', well: 'brunnenbauer', mill: 'mueller', bakery: 'baecker', fisher: 'fischer', hunter: 'jaeger',
  pigfarm: 'schweinehirt', butcher: 'metzger', brewery: 'brauer', donkeyfarm: 'eselzuechter', armory: 'ruestmeister',
  smelter: 'schmelzer', mint: 'muenzpraeger', toolsmith: 'schmied', weaponsmith: 'waffenschmied',
  builder: 'bauarbeiter', geologist: 'geologe'
};
const FIG_H = 15;                                                     // so hoch ist eine Figur (Weltpixel)
// Eine Person zeichnen: wippt beim Laufen und wiegt sich leicht; bei der Arbeit beugt sie sich vor
function drawFigure(n, X, Y, dir, phase, moving, working) {
  if (!PICS[n]) return false;
  const bob = moving ? Math.abs(Math.sin(phase)) * 1.1 : 0;
  const rot = moving ? Math.sin(phase) * 0.06 : working ? (Math.sin(phase) * 0.5 + 0.5) * 0.22 * dir : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(X, Y, 4, 1.5, 0, 0, Math.PI * 2); ctx.fill();
  return drawPic(n, X, Y - bob, FIG_H, { flip: dir < 0, rot });
}
// Bäume, Felsen und Tiere: alle Teile eines Blattes haben denselben Maßstab, so bleiben die Größen zueinander stimmig
const PIC_SCALE = { tree: 22 / 198, rock: 16 / 150, deer: 16 / 160 };
const picH = (n, k) => PICS[n][0].height * k;
