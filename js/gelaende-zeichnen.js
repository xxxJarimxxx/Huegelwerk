// Hügelwerk – gelaende-zeichnen.js
// Malt das Gelände einmal Pixel für Pixel in ein unsichtbares Bild (Licht, Grenzen, Strände).

// ---------- Gelände einmal vorzeichnen ----------
// Das Gelände wird beim Erzeugen der Karte einmal Pixel für Pixel in ein
// unsichtbares Bild gemalt. Beim Verschieben/Zoomen wird nur dieses Bild
// gezeigt – das ist schnell, auch auf dem iPad.
const terrain = document.createElement('canvas');
terrain.width = WORLD_W; terrain.height = WORLD_H;
const tctx = terrain.getContext('2d');

// Zufallsmuster für eine leichte „gemalte“ Struktur im Boden
const GRAIN = new Float32Array(256 * 256);
for (let i = 0; i < GRAIN.length; i++) GRAIN[i] = Math.random() - 0.5;
// Weiches, sich wiederholendes Wellenmuster: lässt die Grenzlinien natürlich schwingen
const WOBBLE = new Float32Array(256 * 256);
{
  const G = 16, cell = 256 / G, grid = [];
  for (let i = 0; i < G * G; i++) grid.push(Math.random() - 0.5);
  const sm = t => t * t * (3 - 2 * t);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const gx = x / cell, gy = y / cell, x0 = Math.floor(gx), y0 = Math.floor(gy);
    const tx = sm(gx - x0), ty = sm(gy - y0), at = (a, b) => grid[(b % G) * G + (a % G)];
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
    const bot = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
    WOBBLE[y * 256 + x] = top + (bot - top) * ty;
  }
}

// Weiches Rauschen an einer Stelle, Maßstab als Zweierpotenz (sh = 1: fein … 4: sehr grob)
const wob = (xx, yy, sh, ox = 0, oy = 0) => WOBBLE[(((yy >> sh) + oy) & 255) * 256 + (((xx >> sh) + ox) & 255)];
// Eigene gemalte Oberfläche je Geländeart. Rückgabe: k (heller/dunkler) und
// entweder tint (Farbe verschieben) oder mix + f (zu einer Farbe hin mischen); null = wie bisher
const SWAMP_POOL = [52, 78, 74], SWAMP_MUD = [74, 70, 46], SNOW_SHADE = [196, 210, 232];
function groundLook(t, xx, yy) {
  if (t === SWAMP) {                                               // Sumpf: dunkle Wasserlöcher, Schlamm, Moospolster
    const pool = wob(xx, yy, 2, 17, 5) + 0.55 * wob(xx, yy, 1, 3, 41);
    if (pool > 0.2) {
      const edge = pool < 0.26;                                    // dunkler Rand ums Wasserloch
      const glint = !edge && wob(xx, yy, 1, 90, 7) > 0.33 ? 1.18 : 1;   // ein paar helle Spiegelungen
      return { k: (edge ? 0.78 : 0.95) * glint, mix: SWAMP_POOL, f: edge ? 0.55 : 0.9 };
    }
    if (pool > 0.08) return { k: 0.96, mix: SWAMP_MUD, f: (pool - 0.08) * 3.5 };   // nasser Schlamm um die Löcher
    const moss = wob(xx, yy, 3, 51, 9);
    return { k: 1, tint: [moss * -14, moss * 22, moss * -10] };
  }
  if (t === DESERT) {                                              // Wüste: vom Wind gezeichnete Sandrippeln, Dünenschatten
    const ripple = Math.sin(xx * 0.3 + yy * 0.95 + wob(xx, yy, 3, 7, 3) * 30 + wob(xx, yy, 2, 19, 4) * 8) * (0.5 + wob(xx, yy, 4, 3, 90));
    const dune = wob(xx, yy, 4, 33, 61);
    return { k: 1 + ripple * 0.045 + dune * 0.22, tint: [dune * 16, dune * 4, dune * -10] };
  }
  if (t === MOUNTAIN) {                                            // Bergland: Gesteinsflächen, feine Risse, helle Körner
    const slab = wob(xx, yy, 3, 11, 23), crack = Math.abs(wob(xx, yy, 1, 71, 13) + slab * 0.2);
    const k = (crack < 0.007 && slab > -0.05) ? 0.84 : 1 + slab * 0.18;   // nur hier und da ein feiner Riss
    const speck = GRAIN[((yy * 3) & 255) * 256 + ((xx * 5) & 255)] > 0.46 ? 1.18 : 1;
    return { k: k * speck, tint: [slab * 14, slab * 6, slab * -8] };
  }
  if (t === SNOW) {                                                // Schnee: bläuliche Mulden, vom Wind geformte Wehen
    const drift = wob(xx, yy, 3, 41, 77) + 0.4 * Math.sin(xx * 0.18 + yy * 0.6 + wob(xx, yy, 4, 5, 5) * 9);
    const sparkle = GRAIN[((yy * 7) & 255) * 256 + ((xx * 3) & 255)] > 0.493 ? 1.06 : 1;
    return { k: sparkle, mix: SNOW_SHADE, f: Math.max(0, drift) * 0.55 };
  }
  if (t === BEACH) {                                               // Strand: hellere und dunklere Sandflecken, kleine Kiesel
    const p = wob(xx, yy, 2, 23, 29) + 0.5 * wob(xx, yy, 3, 9, 9);
    const peb = GRAIN[((yy * 3) & 255) * 256 + ((xx * 7) & 255)] > 0.485 ? 0.8 : 1;
    return { k: (1 + p * 0.1) * peb, tint: [p * 10, p * 6, p * -4] };
  }
  return null;
}
const PATCH_TINT = [-30, -2, 9];   // Farbflecken in der Wiese (je Farbkanal, mal Stärke)
// Licht und Mischfarbe an einem Punkt
function vertexInfo(x, y) {
  const h = heights[idx(x, y)];
  // Mischfarbe: Durchschnitt der angrenzenden Dreiecke -> weiche Übergänge
  const around = trisAround(x, y).filter(t => t !== WATER);
  const blend = [0, 0, 0];
  if (around.length) around.forEach(t => TERRAIN[t].rgb.forEach((c, i) => blend[i] += c / around.length));
  else WATER_RGB[2].forEach((c, i) => blend[i] = c);
  const water = WATER_RGB[Math.min(WATER_LEVEL, h)];
  if (h <= WATER_LEVEL) return { blend, water, light: 1, lift: 0 };
  // Licht kommt von oben links: Hänge, die nach links/oben schauen, werden heller
  const dx = dispH(x + 1, y) - dispH(x - 1, y);
  const o = (y & 1) ? 0 : -1;
  const dy = (dispH(x + o, y + 1) + dispH(x + o + 1, y + 1)) / 2 - (dispH(x + o, y - 1) + dispH(x + o + 1, y - 1)) / 2;
  const light = Math.max(0.45, Math.min(1.5, 1 + 0.09 * dx + 0.13 * dy));
  return { blend, water, light, lift: lift[idx(x, y)] };
}

function renderTerrain() {
  computeLift();                                                    // Berge anheben (karte.js)
  const img = tctx.createImageData(WORLD_W, WORLD_H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) { d[i] = 29; d[i + 1] = 42; d[i + 2] = 26; d[i + 3] = 255; }
  const vi = [];
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) vi.push(vertexInfo(x, y));
  // Wasser am Ufer heller und türkis, zur Mitte hin tiefblau: Abstand jedes Wasserpunkts zum Land
  const shoreD = new Uint8Array(MAP_W * MAP_H).fill(9), front = [];
  for (let i = 0; i < shoreD.length; i++) if (heights[i] > WATER_LEVEL) { shoreD[i] = 0; front.push(i); }
  while (front.length) {
    const i = front.shift(), [x, y] = P(i);
    for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (!inMap(a, b)) continue;
      const n = idx(a, b);
      if (shoreD[n] > shoreD[i] + 1) { shoreD[n] = shoreD[i] + 1; if (shoreD[n] < 4) front.push(n); }
    }
  }
  const SHALLOW = [86, 176, 196];
  for (let i = 0; i < vi.length; i++) {
    const f = [0.85, 0.6, 0.3, 0.12][shoreD[i]] || 0;
    if (f) vi[i] = Object.assign({}, vi[i], { water: vi[i].water.map((c, ch) => c + (SHALLOW[ch] - c) * f) });
  }

  // Anteil jeder Geländeart an jedem Punkt (aus den bis zu sechs Dreiecken ringsum)
  const NT = TERRAIN.length, vw = new Float32Array(MAP_W * MAP_H * NT);
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const around = trisAround(x, y);
    for (const t of around) vw[idx(x, y) * NT + t] += 1 / around.length;
  }
  const EDGE = 0.06;     // wie breit die Grenzlinie ist
  const WOB = 0.22;      // wie stark die Grenze schwingt

  // Ein Dreieck malen. Für jedes Pixel wird ausgerechnet, welche Geländeart hier
  // „am stärksten“ ist (weich gemischt aus den drei Ecken plus etwas Schwingung).
  // Wo zwei Arten fast gleich stark sind, liegt die Grenze -> dort eine Linie.
  function tri(verts) {
    const P = verts.map(([x, y]) => ({ x: px(x, y), y: py(x, y), v: vi[idx(x, y)], i: idx(x, y) * NT }));
    const minX = Math.max(0, Math.floor(Math.min(P[0].x, P[1].x, P[2].x)));
    const maxX = Math.min(WORLD_W - 1, Math.ceil(Math.max(P[0].x, P[1].x, P[2].x)));
    const minY = Math.max(0, Math.floor(Math.min(P[0].y, P[1].y, P[2].y)));
    const maxY = Math.min(WORLD_H - 1, Math.ceil(Math.max(P[0].y, P[1].y, P[2].y)));
    const area = (P[1].x - P[0].x) * (P[2].y - P[0].y) - (P[2].x - P[0].x) * (P[1].y - P[0].y);
    if (Math.abs(area) < 0.01) return;
    // Welche Geländearten kommen an diesen drei Ecken überhaupt vor?
    const cand = [];
    for (let t = 0; t < NT; t++) if (vw[P[0].i + t] + vw[P[1].i + t] + vw[P[2].i + t] > 0) cand.push(t);
    for (let yy = minY; yy <= maxY; yy++) {
      for (let xx = minX; xx <= maxX; xx++) {
        const sx = xx + 0.5, sy = yy + 0.5;
        const w0 = ((P[1].x - sx) * (P[2].y - sy) - (P[2].x - sx) * (P[1].y - sy)) / area;
        const w1 = ((P[2].x - sx) * (P[0].y - sy) - (P[0].x - sx) * (P[2].y - sy)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
        // stärkste und zweitstärkste Geländeart an diesem Pixel
        let best = cand[0], bestS = -9, second = -1, secondS = -9;
        for (const t of cand) {
          const sc = vw[P[0].i + t] * w0 + vw[P[1].i + t] * w1 + vw[P[2].i + t] * w2
                   + WOBBLE[((yy + t * 61) & 255) * 256 + ((xx + t * 97) & 255)] * WOB;
          if (sc > bestS) { second = best; secondS = bestS; best = t; bestS = sc; }
          else if (sc > secondS) { second = t; secondS = sc; }
        }
        const T = TERRAIN[best], isWater = best === WATER;
        const light = isWater ? 1 : P[0].v.light * w0 + P[1].v.light * w1 + P[2].v.light * w2;
        const g = isWater ? GRAIN[(yy & 255) * 256 + ((xx >> 3) & 255)]
                : GRAIN[(yy & 255) * 256 + (xx & 255)];
        let k = light * (1 + g * T.grain);
        // Grenzlinie: am Wasser hell (Schaum), sonst dunkel
        let foam = 0;
        if (second >= 0 && bestS - secondS < EDGE) {
          if (best === WATER || second === WATER) foam = 0.4; else k *= 0.68;   // der bewegte Schaum kommt dazu (landschaft.js)
        }
        const o = (yy * WORLD_W + xx) * 4;
        const patch = best === MEADOW || best === STEPPE ? WOBBLE[((yy >> 2) & 255) * 256 + ((xx >> 2) & 255)] + 0.6 * WOBBLE[((yy >> 3) + 97 & 255) * 256 + ((xx >> 3) + 31 & 255)] : 0;
        const look = foam ? null : groundLook(best, xx, yy);       // eigene Oberfläche je Geländeart (Sumpf, Wüste …)
        // Hohe Berge: oben Schneekappen (mit ausgefranstem Rand), darunter kahler, kühler Fels
        const L = isWater ? 0 : P[0].v.lift * w0 + P[1].v.lift * w1 + P[2].v.lift * w2;
        let cap = 0;
        if (L > 3) {
          const edgeN = wob(xx, yy, 1, 13, 57) * 2.2 + wob(xx, yy, 3, 5, 3) * 2;
          cap = Math.max(0, Math.min(1, (L - 11.5 + edgeN) / 1.3));
          if (light < 0.85) cap *= 0.85;                                // im Schatten bleibt der Schnee bläulich-grau
        }
        if (look) k *= look.k;
        if (cap) k += (light * (1 + g * 0.04) - k) * cap * 0.85;     // Schnee: glatt, ohne grobe Steinkörner

        for (let ch = 0; ch < 3; ch++) {
          let col = isWater ? P[0].v.water[ch] * w0 + P[1].v.water[ch] * w1 + P[2].v.water[ch] * w2 : T.rgb[ch];
          if (patch) col += patch * PATCH_TINT[ch];                 // Wiese: mal satter grün, mal sonniger gelblich
          if (look) col = look.mix ? col + (look.mix[ch] - col) * look.f : col + look.tint[ch];
          if (L > 3 && !cap) col += [-6, -3, 4][ch] * Math.min(1, (L - 3) / 4);   // je höher, desto kühler der Fels
          if (cap) col = col + ([238, 242, 250][ch] - col) * cap;
          col = col * k;
          if (foam) col = col + (245 - col) * foam;
          d[o + ch] = Math.max(0, Math.min(255, col));
        }
      }
    }
  }
  // Von hinten (oben) nach vorne (unten) malen, damit vordere Hügel hintere verdecken
  for (let y = 0; y < MAP_H - 1; y++) for (let x = 0; x < MAP_W; x++) for (let k = 0; k < 2; k++) {
    const t = tris[tIdx(x, y, k)];
    if (t !== 255) tri(triVerts(x, y, k));
  }
  tctx.putImageData(img, 0, 0);
}
