// Hügelwerk – klang.js
// Abend 17 (Feinschliff): Geräusche und Musik. Alle Klänge werden hier per Web Audio berechnet –
// keine fremden Sounddateien, keine Rechte anderer. Geräusche: Axt, Spitzhacke, Hammer, Säge,
// Bogen, Bauen, Fertig, Fehler, Abriss, Kampf, Warnhorn, Eroberung, Sieg, Niederlage.
// Arbeitsgeräusche hört man nur von dem, was gerade auf dem Bildschirm ist (näher = lauter,
// links/rechts verteilt). Dazu eine ruhige, immer etwas anders gespielte Hintergrundmusik.
// Geräusche und Musik lassen sich im Menü getrennt ein- und ausschalten (gespeichert).
// iPhone: Ton gibt es erst nach dem ersten Antippen; er spielt auch bei eingeschaltetem Stumm-Schalter.

const SOUND_KEY = 'huegelwerk-klang';
const sound = Object.assign({ sfx: true, music: true }, (() => { try { return JSON.parse(localStorage.getItem(SOUND_KEY)) || {}; } catch (e) { return {}; } })());
const VOL = { master: 0.8, sfx: 0.55, music: 0.16 };
let actx = null, master, sfxBus, musicBus, noiseBuf;

// Beim ersten Antippen einschalten (Browser erlauben Ton erst nach einer Berührung).
// iPhone: Safari zählt nur ein Loslassen (touchend/click) als Erlaubnis, und berechnete Töne gehorchen
// sonst dem Stumm-Schalter. Deshalb: Ton-Art „Wiedergabe“ wählen (wie ein Musik-Player) und
// beim Antippen einmal eine winzige stille Tonspur abspielen – danach ist der Ton frei.
const SILENT_WAV = 'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
let silentEl = null;
function unlockAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !(sound.sfx || sound.music)) return;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }
  if (!silentEl) {                                             // ältere iPhones: stille Tonspur schaltet den Stumm-Schalter ab
    silentEl = document.createElement('audio');
    silentEl.setAttribute('playsinline', ''); silentEl.src = SILENT_WAV; silentEl.volume = 0.01;
    const pr = silentEl.play(); if (pr) pr.catch(() => { silentEl = null; });   // klappt es nicht, beim nächsten Antippen wieder
  }
  if (!actx) {
    actx = new AC();
    master = actx.createGain(); master.gain.value = VOL.master; master.connect(actx.destination);
    sfxBus = actx.createGain(); sfxBus.gain.value = sound.sfx ? VOL.sfx : 0; sfxBus.connect(master);
    musicBus = actx.createGain(); musicBus.gain.value = sound.music ? VOL.music : 0; musicBus.connect(master);
    noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (actx.state !== 'running') {                              // „suspended“ oder auf dem iPhone „interrupted“
    actx.resume();
    const s = actx.createBufferSource(); s.buffer = actx.createBuffer(1, 1, 22050); s.connect(actx.destination); s.start(0);   // alter Safari-Trick
  }
  if (sound.music) startMusic();
}
for (const ev of ['touchend', 'click', 'pointerup', 'keydown']) document.addEventListener(ev, unlockAudio, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => {   // im Hintergrund still
  if (!actx) return;
  if (document.visibilityState === 'hidden') actx.suspend(); else if (sound.sfx || sound.music) actx.resume();
});
function setSound(kind, on) {
  sound[kind] = on;
  try { localStorage.setItem(SOUND_KEY, JSON.stringify(sound)); } catch (e) { }
  if (!actx) return;
  const bus = kind === 'sfx' ? sfxBus : musicBus;
  bus.gain.setTargetAtTime(on ? VOL[kind] : 0, actx.currentTime, 0.05);
  if (on) unlockAudio();
  if (kind === 'music' && on) startMusic();
}

// ---------- Bausteine ----------
// Ton mit Hüllkurve; glide: Zielfrequenz; out: Ausgang (Standard: Geräusche)
function tone(freq, t, dur, { type = 'sine', vol = 0.3, attack = 0.005, glide = 0, out = sfxBus, pan = 0, filter = 0 } = {}) {
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node = o;
  if (filter) { const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; o.connect(f); node = f; }
  node.connect(g); g.connect(panned(pan, out));
  o.start(t); o.stop(t + dur + 0.02);
}
// Rauschen durch einen Filter (Holz, Stein, Schritte, Staub)
function noise(t, dur, { vol = 0.3, type = 'bandpass', freq = 1000, q = 1, attack = 0.003, sweep = 0, pan = 0 } = {}) {
  const s = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
  s.buffer = noiseBuf; s.loop = true;
  f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(panned(pan, sfxBus));
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
function panned(pan, out) {
  if (!pan || !actx.createStereoPanner) return out;
  const p = actx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(out); return p;
}
const note = n => 440 * 2 ** ((n - 69) / 12);         // MIDI-Nummer → Frequenz

// ---------- Die Geräusche ----------
const SFX = {
  chop: (t, v, p) => { noise(t, 0.07, { vol: 0.5 * v, freq: 1600, q: 2, pan: p }); tone(150, t, 0.1, { vol: 0.35 * v, glide: 80, pan: p }); },
  pick: (t, v, p) => { tone(2300, t, 0.05, { type: 'square', vol: 0.06 * v, pan: p, filter: 4000 }); noise(t, 0.05, { vol: 0.25 * v, type: 'highpass', freq: 2500, pan: p }); },
  hammer: (t, v, p) => { tone(1150, t, 0.09, { type: 'triangle', vol: 0.22 * v, pan: p }); tone(2470, t, 0.05, { type: 'triangle', vol: 0.08 * v, pan: p }); noise(t, 0.03, { vol: 0.2 * v, freq: 3000, pan: p }); },
  saw: (t, v, p) => { for (let k = 0; k < 3; k++) noise(t + k * 0.13, 0.11, { vol: 0.5 * v, freq: 2200, q: 4, sweep: 3200, attack: 0.03, pan: p }); },
  twang: (t, v, p) => { tone(330, t, 0.25, { type: 'triangle', vol: 0.2 * v, glide: 220, pan: p }); noise(t + 0.02, 0.15, { vol: 0.08 * v, type: 'highpass', freq: 4000, sweep: 1500, pan: p }); },
  place: t => { tone(190, t, 0.18, { vol: 0.4, glide: 110 }); noise(t, 0.12, { vol: 0.25, type: 'lowpass', freq: 500 }); },
  road: t => { noise(t, 0.09, { vol: 0.6, freq: 700, q: 1.5 }); noise(t + 0.12, 0.09, { vol: 0.5, freq: 600, q: 1.5 }); },
  done: t => { [72, 76, 79, 84].forEach((n, k) => tone(note(n), t + k * 0.08, 0.35, { type: 'triangle', vol: 0.16 })); },
  ok: t => { tone(note(84), t, 0.15, { type: 'sine', vol: 0.08 }); },
  err: t => { tone(196, t, 0.12, { type: 'square', vol: 0.08, filter: 1200 }); tone(165, t + 0.12, 0.18, { type: 'square', vol: 0.08, filter: 1200 }); },
  demolish: t => { noise(t, 0.6, { vol: 0.45, type: 'lowpass', freq: 900, sweep: 150 }); tone(90, t, 0.35, { vol: 0.35, glide: 45 }); },
  clash: (t, v, p) => { noise(t, 0.08, { vol: 0.35 * v, type: 'highpass', freq: 3500, pan: p }); tone(2637, t, 0.2, { type: 'triangle', vol: 0.1 * v, pan: p }); tone(3520, t, 0.15, { type: 'triangle', vol: 0.06 * v, pan: p }); },
  horn: t => { tone(note(57), t, 0.45, { type: 'sawtooth', vol: 0.12, attack: 0.05, filter: 1100 }); tone(note(62), t + 0.4, 0.7, { type: 'sawtooth', vol: 0.12, attack: 0.05, filter: 1100 }); },
  conquer: t => { [67, 72, 76].forEach((n, k) => tone(note(n), t + k * 0.12, 0.3, { type: 'square', vol: 0.12, filter: 2500 })); tone(note(79), t + 0.36, 0.6, { type: 'square', vol: 0.14, filter: 2500 }); },
  victory: t => { [60, 64, 67, 72, 67, 72, 76, 79].forEach((n, k) => tone(note(n), t + k * 0.15, k === 7 ? 1.2 : 0.3, { type: 'square', vol: 0.07, filter: 2600 })); [48, 55].forEach(n => tone(note(n), t + 1.05, 1.3, { type: 'triangle', vol: 0.15 })); },
  defeat: t => { [67, 63, 60, 55].forEach((n, k) => tone(note(n), t + k * 0.3, k === 3 ? 1.2 : 0.35, { type: 'triangle', vol: 0.14 })); },
};
// Ein Geräusch abspielen. v: Lautstärke 0–1, p: links (−1) bis rechts (1)
const lastSfx = {};
function sfx(name, v = 1, p = 0, gap = 0.08) {
  if (!actx || !sound.sfx || actx.state !== 'running') return;
  const now = actx.currentTime;
  if (now - (lastSfx[name] || -1) < gap) return;             // nicht dasselbe Geräusch zehnmal auf einmal
  lastSfx[name] = now;
  SFX[name](now + 0.01, v, p);
}

// ---------- Arbeitsgeräusche aus dem Bild ----------
// Wer arbeitet gerade sichtbar? Holzfäller hackt, Steinmetz schlägt, Bauarbeiter hämmert, Sägewerk sägt,
// Schmieden hämmern, Jäger schießt. Etwa dreimal pro Sekunde klingt einer davon (näher = lauter).
const WORK_SOUND = { woodcutter: 'chop', quarry: 'pick' };
const BUSY_SOUND = { sawmill: 'saw', toolsmith: 'hammer', weaponsmith: 'hammer', armory: 'hammer' };
let ambientTimer = 0;
function ambientSounds(dt) {
  if (!actx || !sound.sfx || paused || cam.zoom < 0.45) return;
  ambientTimer -= dt;
  if (ambientTimer > 0) return;
  ambientTimer = 0.3;
  const list = [];
  const onScreen = (x, y) => {
    const sx = (px(x, y) - cam.x) * cam.zoom + W / 2, sy = (py(x, y) - cam.y) * cam.zoom + H / 2;
    return sx > -40 && sx < W + 40 && sy > -40 && sy < H + 40 ? sx : null;
  };
  const collect = () => {
    for (const wk of workers) {
      const name = wk.state === 'work' ? WORK_SOUND[wk.kind] : wk.state === 'build' ? 'hammer' : wk.state === 'shoot' ? 'twang' : wk.state === 'fight' ? 'clash' : null;
      if (!name || !wk.path) continue;
      const i = wk.path[Math.max(0, Math.min(wk.path.length - 1, wk.state === 'build' ? wk.path.length - 2 : Math.round(wk.u)))];
      const sx = onScreen(...P(i));
      if (sx !== null) list.push([name, sx]);
    }
    for (const b of buildings) if (b.busy && BUSY_SOUND[b.type]) { const sx = onScreen(b.x, b.y); if (sx !== null) list.push([BUSY_SOUND[b.type], sx]); }
  };
  collect(); withRealm(2, collect);
  if (!list.length) return;
  const [name, sx] = list[Math.floor(Math.random() * list.length)];
  const v = Math.min(1, 0.25 + (cam.zoom - 0.45) * 0.6) * (0.7 + Math.random() * 0.3);
  sfx(name, v, (sx / W - 0.5) * 1.2, 0.05);
}

// ---------- Hintergrundmusik ----------
// Ruhige Laute-Musik in C-Dur, Akkorde C – a – F – G, darüber eine zufällige Melodie aus fünf Tönen.
// Ein kleiner Taktgeber plant die Noten immer etwas im Voraus.
const MUSIC = { bpm: 76, chords: [[48, 60, 64, 67], [45, 57, 60, 64], [41, 57, 60, 65], [43, 55, 59, 62]], scale: [72, 74, 76, 79, 81, 84] };
let musicTimer = 0, musicNext = 0, musicStep = 0, melodyNote = 2;
function startMusic() {
  if (musicTimer || !actx) return;
  musicNext = actx.currentTime + 0.3; musicStep = 0;
  musicTimer = setInterval(scheduleMusic, 200);
}
function scheduleMusic() {
  if (!sound.music) { clearInterval(musicTimer); musicTimer = 0; return; }
  if (actx.state !== 'running') return;
  const eighth = 60 / MUSIC.bpm / 2;
  while (musicNext < actx.currentTime + 0.6) {
    const t = musicNext, bar = Math.floor(musicStep / 8) % 4, beat = musicStep % 8, ch = MUSIC.chords[bar];
    if (beat === 0) {                                          // Bass und gezupfter Akkord
      tone(note(ch[0]), t, eighth * 7, { type: 'triangle', vol: 0.35, attack: 0.02, out: musicBus });
      ch.slice(1).forEach((n, k) => tone(note(n), t + k * 0.05, eighth * 5, { type: 'triangle', vol: 0.12, out: musicBus, filter: 1800 }));
    }
    if (beat === 4) tone(note(ch[0] + 7), t, eighth * 3, { type: 'triangle', vol: 0.2, out: musicBus });
    // Melodie: nicht auf jeder Achtel, kleine Schritte, im letzten Takt Ruhe
    if (bar !== 3 || beat < 4) if (Math.random() < (beat % 2 ? 0.25 : 0.55)) {
      melodyNote = Math.max(0, Math.min(MUSIC.scale.length - 1, melodyNote + [-1, -1, 0, 1, 1, 2, -2][Math.floor(Math.random() * 7)]));
      tone(note(MUSIC.scale[melodyNote]), t, eighth * (beat % 2 ? 1.5 : 2.5), { type: 'triangle', vol: 0.16, out: musicBus, filter: 2400 });
    }
    musicNext += eighth; musicStep++;
  }
}

// ---------- Schalter im Menü ----------
function renderSoundButtons() {
  for (const kind of ['sfx', 'music']) {
    const b = document.getElementById(kind === 'sfx' ? 'soundSfx' : 'soundMusic');
    b.textContent = (kind === 'sfx' ? (sound.sfx ? '🔊 Ton an' : '🔇 Ton aus') : (sound.music ? '🎵 Musik an' : '🎵 Musik aus'));
    b.setAttribute('aria-pressed', sound[kind]);
  }
}
document.getElementById('soundSfx').addEventListener('click', () => { setSound('sfx', !sound.sfx); renderSoundButtons(); sfx('ok'); });
document.getElementById('soundMusic').addEventListener('click', () => { setSound('music', !sound.music); renderSoundButtons(); });
renderSoundButtons();
