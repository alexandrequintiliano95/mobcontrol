// Synthesized sound effects (WebAudio), no audio files.
export function createLimiter(gaps) {
  const lastAt = new Map();
  return (name, now) => {
    const gap = gaps[name];
    if (!gap) return true;
    const prev = lastAt.get(name);
    if (prev !== undefined && now - prev < gap) return false;
    lastAt.set(name, now);
    return true;
  };
}

// Bazooka rockets land all the time with a big squad: one soft boom every 2 seconds is enough.
export const GAPS = {
  shot: 0.07, hit: 0.05, zombieDown: 0.06, soldierDown: 0.08, recruit: 0.05, rocketBoom: 2,
  // Shot sounds per weapon: the gap sets how often the squad's fire is heard (fast guns rattle, heavy ones thump).
  shot_rifle: 0.09, shot_smg: 0.06, shot_ak47: 0.075, shot_minigun: 0.045, shot_flame: 0.12, shot_laser: 0.1,
  shot_sniper: 1.1, shot_shotgun: 0.28, shot_bazooka: 0.45,
};
// Recorded sounds (files in sounds/, cut and leveled from a free sound button). `gain` sets the volume, `rate` plays
// it slower/lower. Until a file is loaded (or if it fails) the synthesized version plays instead. Only the bark is
// recorded with the shotgun: the owner tried recorded gunshots and explosions and asked for the synthesized ones back,
// then wanted the shotgun recording again, one shot at a time, and moved it to the sniper (the file keeps its name).
// `solo`: one at a time; a new one cuts the one still ringing (a stream of overlapping shots sounded like many guns).
export const SAMPLES = {
  bark: { file: './sounds/bark.mp3', gain: 0.8 },
  shot_sniper: { file: './sounds/shotgun.mp3', gain: 0.4, solo: true },
};

// Sound groups the player can turn off one by one (pause screen): label and the sounds in each. Anything not listed
// belongs to "game".
export const SOUND_GROUPS = {
  weapons: { label: 'ARMAS', sounds: ['shot', 'cannon', 'rocketBoom'] },
  blasts: { label: 'EXPLOSÕES', sounds: ['explode', 'jet'] },
  creatures: { label: 'CACHORRO E ZUMBIS', sounds: ['bark', 'zombieDown', 'sizzle', 'bossRoar', 'hit'] },
  game: { label: 'JOGO', sounds: [] },
};
export function groupOf(name) {
  if (name.startsWith('shot')) return 'weapons';
  for (const [id, g] of Object.entries(SOUND_GROUPS)) if (g.sounds.includes(name)) return id;
  return 'game';
}

const SHOTS = new Set(['rifle', 'smg', 'ak47', 'minigun', 'sniper', 'shotgun', 'bazooka', 'flame', 'laser']);
// Name of the shot sound for a weapon (falls back to the generic one).
export const shotSound = (weapon) => (SHOTS.has(weapon) ? `shot_${weapon}` : 'shot');

export function createAudio() {
  let ctx = null, master = null, noiseBuf = null;
  const buffers = new Map(); // file -> decoded AudioBuffer
  const allow = createLimiter(GAPS);
  // `off`: sound groups turned off (see SOUND_GROUPS).
  const audio = { enabled: true, off: new Set() };

  audio.unlock = () => {
    try {
      if (!ctx) {
        const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        // A compressor keeps many shots at once from clipping into a harsh buzz.
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15;
        comp.connect(ctx.destination);
        master = ctx.createGain();
        master.gain.value = 0.5;
        master.connect(comp);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        loadSamples();
      }
      if (ctx.state !== 'running') ctx.resume();
    } catch { /* audio unavailable */ }
  };

  function tone(type, f0, f1, dur, vol, delay = 0) {
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // A burst of filtered noise: `type` lowpass/highpass/bandpass, the filter sliding from `freq` to `freq * slide`.
  function noise(dur, vol, freq, q = 1, delay = 0, type = 'lowpass', slide = 1 / 6, attack = 0.002) {
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf;
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + dur);
    f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  // Rising band-passed noise: something leaving fast.
  function whoosh(dur, vol) {
    const t = ctx.currentTime;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf;
    f.type = 'bandpass';
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(2200, t + dur);
    f.Q.value = 2;
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  // A gunshot the way a real one is built: a sharp high crack (the bullet and the powder), a short body of mid noise,
  // a low thump in the chest and, for big guns, an echo. No musical tones. `p` sets the weapon; `size` (0 to 1, from the
  // squad size) makes a big squad a little louder.
  function gunshot(p, size = 0) {
    const vary = () => 0.85 + Math.random() * 0.3;
    const vol = (p.gain ?? 1) * (1.1 + 0.5 * size);
    const shoot = (delay, v) => {
      noise(p.crack, p.crackVol * v * vol, p.crackHz * vary(), 0.7, delay, 'highpass', 0.6, 0.001);
      noise(p.body, p.bodyVol * v * vol, p.bodyHz * vary(), 0.9, delay, 'lowpass', 0.25, 0.002);
      if (p.thump) tone('sine', p.thumpHz * vary(), p.thumpHz * 0.45, p.thump, p.thumpVol * v * vol, delay);
    };
    // One shot only (extra shots layered on top for big squads sounded like many guns at once).
    shoot(0, 1);
    if (p.echo) noise(p.echo, p.echoVol * vol, 900 * vary(), 0.5, 0.06 + Math.random() * 0.03, 'lowpass', 0.3, 0.03);
  }
  const GUN = {
    rifle: { crack: 0.025, crackVol: 0.22, crackHz: 2600, body: 0.09, bodyVol: 0.3, bodyHz: 1600, thump: 0.07, thumpHz: 110, thumpVol: 0.18, echo: 0.18, echoVol: 0.05 },
    smg: { gain: 1.5, crack: 0.018, crackVol: 0.17, crackHz: 3000, body: 0.06, bodyVol: 0.22, bodyHz: 1900, thump: 0.045, thumpHz: 130, thumpVol: 0.12 },
    ak47: { crack: 0.03, crackVol: 0.26, crackHz: 2200, body: 0.12, bodyVol: 0.36, bodyHz: 1200, thump: 0.09, thumpHz: 90, thumpVol: 0.24, echo: 0.22, echoVol: 0.06 },
    minigun: { gain: 1.8, crack: 0.014, crackVol: 0.15, crackHz: 2400, body: 0.05, bodyVol: 0.22, bodyHz: 1300, thump: 0.04, thumpHz: 95, thumpVol: 0.14, layers: 1 },
    sniper: { crack: 0.04, crackVol: 0.4, crackHz: 3200, body: 0.16, bodyVol: 0.42, bodyHz: 1400, thump: 0.12, thumpHz: 80, thumpVol: 0.3, echo: 0.6, echoVol: 0.12, layers: 1 },
    shotgun: { crack: 0.035, crackVol: 0.3, crackHz: 1800, body: 0.22, bodyVol: 0.5, bodyHz: 900, thump: 0.16, thumpHz: 70, thumpVol: 0.36, echo: 0.4, echoVol: 0.1, layers: 1 },
  };

  // A dog bark: a rough voice whose pitch jumps up and falls, shaped by two mouth resonances, with breath noise.
  function bark(delay = 0, pitch = 1) {
    const t = ctx.currentTime + delay, dur = 0.16;
    const o = ctx.createOscillator(), g = ctx.createGain();
    const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), mix = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(260 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(560 * pitch, t + 0.03);
    o.frequency.exponentialRampToValueAtTime(230 * pitch, t + dur);
    f1.type = 'bandpass'; f1.frequency.value = 700 * pitch; f1.Q.value = 3;
    f2.type = 'bandpass'; f2.frequency.value = 1700 * pitch; f2.Q.value = 4;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(f1).connect(mix);
    o.connect(f2).connect(mix);
    mix.gain.value = 0.9;
    mix.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
    noise(0.1, 0.12, 1800 * pitch, 1.5, delay, 'bandpass', 0.7, 0.008);
  }

  // A heavy blast: a crack, a long rumbling body and a deep drop.
  function blast(vol = 1, delay = 0) {
    noise(0.05, 0.35 * vol, 2500, 0.7, delay, 'highpass', 0.5, 0.001);
    noise(0.7, 0.5 * vol, 1100, 0.6, delay, 'lowpass', 0.12, 0.004);
    tone('sine', 95, 35, 0.5, 0.35 * vol, delay);
  }

  const SOUNDS = {
    shot: (size) => gunshot(GUN.rifle, size),
    shot_rifle: (size) => gunshot(GUN.rifle, size),
    shot_smg: (size) => gunshot(GUN.smg, size),
    shot_ak47: (size) => gunshot(GUN.ak47, size),
    shot_minigun: (size) => gunshot(GUN.minigun, size),
    shot_sniper: (size) => gunshot(GUN.sniper, size),
    shot_shotgun: (size) => gunshot(GUN.shotgun, size),
    // Flamethrower: a short roaring gust of fire.
    shot_flame: (size) => { noise(0.18, 0.22 * (1 + 0.3 * size), 900, 0.6, 0, 'bandpass', 0.6, 0.02); noise(0.12, 0.1, 300, 0.8, 0, 'lowpass', 0.5, 0.01); },
    // Laser: a quick "pew", a bright tone falling fast.
    shot_laser: (size) => { tone('sawtooth', 1800, 500, 0.09, 0.07 * (1 + 0.3 * size)); tone('sine', 2400, 900, 0.07, 0.05); },
    // Bazooka: "fuup", a whoosh of the rocket leaving the tube (the blast is rocketBoom).
    shot_bazooka: () => { whoosh(0.35, 0.3); noise(0.06, 0.15, 1200, 0.8, 0, 'lowpass', 0.3); tone('sine', 110, 60, 0.14, 0.12); },
    // A bullet hitting something: a dull, quiet thud (no beep).
    hit: () => noise(0.05, 0.2, 700, 0.8, 0, 'lowpass', 0.4),
    cannon: () => { blast(0.8); tone('sine', 70, 40, 0.3, 0.25); },
    // Soft, low "tuumm": a deep drop with a muffled rumble.
    rocketBoom: () => { tone('sine', 85, 38, 0.55, 0.22); noise(0.45, 0.16, 420, 0.8); },
    explode: () => blast(1),
    // The air strike: a jet tearing past, with the bombs going off behind it.
    jet: () => { noise(0.75, 0.3, 2600, 1.2, 0, 'bandpass', 0.18, 0.12); tone('sawtooth', 420, 120, 0.7, 0.05); [0.2, 0.36, 0.52].forEach((d) => { noise(0.5, 0.3, 900, 0.8, d); tone('sine', 95, 34, 0.45, 0.24, d); }); },
    recruit: () => { tone('triangle', 660, 990, 0.09, 0.1); tone('triangle', 990, 1320, 0.09, 0.08, 0.07); },
    gateGood: () => [523, 659, 784, 1046].forEach((f, i) => tone('triangle', f, f, 0.09, 0.08, i * 0.06)),
    gateBad: () => { tone('sawtooth', 300, 90, 0.3, 0.1); noise(0.2, 0.15, 700); },
    // A soldier falls: a soft body thud.
    soldierDown: () => { noise(0.1, 0.3, 500, 0.8, 0, 'lowpass', 0.4); tone('sine', 140, 70, 0.08, 0.18); },
    // A zombie goes down: a wet splat.
    zombieDown: () => { noise(0.1, 0.3, 1400, 2, 0, 'bandpass', 0.4, 0.004); tone('sine', 160, 70, 0.08, 0.14); },
    weapon: () => { noise(0.04, 0.15, 3000, 1, 0, 'highpass', 0.8); noise(0.05, 0.12, 2200, 1, 0.09, 'highpass', 0.8); tone('triangle', 440, 880, 0.12, 0.08, 0.05); },
    bossRoar: () => { tone('sawtooth', 110, 55, 0.9, 0.2); noise(0.8, 0.2, 500, 2); },
    win: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone('triangle', f, f, 0.18, 0.12, i * 0.12)),
    lose: () => [392, 330, 262, 196].forEach((f, i) => tone('triangle', f, f * 0.97, 0.25, 0.12, i * 0.18)),
    click: () => noise(0.03, 0.35, 2500, 1, 0, 'bandpass', 0.8, 0.001),
    // Zombie dog: two angry barks ("au, au").
    bark: () => { bark(0, 1); bark(0.24, 0.92); },
    // Stepping on a radioactive puddle: a sizzling hiss.
    sizzle: () => { noise(0.35, 0.2, 5000, 0.6); tone('sine', 900, 1400, 0.2, 0.04); },
  };

  // Loads every recorded sound once; a file that fails just leaves the synthesized sound in its place.
  function loadSamples() {
    for (const file of new Set(Object.values(SAMPLES).map((s) => s.file))) {
      fetch(file).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(file))))
        .then((data) => new Promise((ok, fail) => { const p = ctx.decodeAudioData(data, ok, fail); if (p?.then) p.then(ok, fail); }))
        .then((buf) => buffers.set(file, buf))
        .catch(() => { /* keep the synthesized sound */ });
    }
  }

  // Plays a recorded sound, a little higher or lower each time so a stream of shots does not sound like a loop. A
  // bigger squad (`size` up to 1) only makes shots louder. A `solo` sound cuts its previous play (quick fade).
  const playing = new Map();
  function playSample(name, spec, buf, size) {
    const t = ctx.currentTime;
    if (spec.solo && playing.has(name)) {
      const prev = playing.get(name);
      prev.g.gain.setTargetAtTime(0, t, 0.015);
      prev.src.stop(t + 0.08);
    }
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf;
    src.playbackRate.value = (spec.rate ?? 1) * (0.95 + Math.random() * 0.1);
    g.gain.value = spec.gain * (name.startsWith('shot') ? 0.8 + 0.4 * size : 1);
    src.connect(g).connect(master);
    src.start(t);
    if (spec.solo) playing.set(name, { src, g });
  }

  // `size` (0 to 1) is how big the squad is, for the shots (fuller with more soldiers).
  audio.play = (name, size = 0) => {
    if (!audio.enabled || !ctx || ctx.state !== 'running' || audio.off.has(groupOf(name))) return;
    if (!allow(name, ctx.currentTime)) return;
    try {
      const spec = SAMPLES[name], buf = spec && buffers.get(spec.file);
      if (buf) playSample(name, spec, buf, size);
      else SOUNDS[name]?.(size);
    } catch { /* ignore */ }
  };

  return audio;
}
