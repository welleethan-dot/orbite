// Orbite · Musique générée par le code (mode Multivers, 4.0)
// Fichiers chargés dans l'ordre de leur numéro ; ils partagent les mêmes variables.
//
// A small step sequencer on the Web Audio clock: no audio file, no rights, a few hundred bytes per song.
// One step = one eighth note (30 / BPM s), 16 steps = one measure (one line of the level). A song is a list of sections, one per measure.
// Notes are scheduled MUSIC_AHEAD seconds in advance. Stopping cuts the music bus: notes already scheduled go silent.
// The « Musique » setting is separate from « Son » (sound effects): each one cuts only its own part.

if (settings.music === undefined) settings.music = true;
const MUSIC_AHEAD = .15;
const midi = n => 440*Math.pow(2, (n - 69)/12);
// Chords (MIDI notes) and the bass root under each one.
const CHORDS = {Am: [57, 60, 64], F: [53, 57, 60], C: [55, 60, 64], G: [55, 59, 62]};
const ROOT = {Am: 45, F: 41, C: 48, G: 43};
// Drum patterns, one character per step: k kick, s snare, h hi-hat, o open hi-hat (several letters per step allowed via 3 lines).
const DRUMS = {
  calm:  {k: '................', s: '................', h: '..h...h...h...h.'},
  beat:  {k: 'k.......k.......', s: '....s.......s...', h: 'h.h.h.h.h.h.h.h.'},
  drive: {k: 'k...k...k...k...', s: '....s.......s...', h: 'hhhhhhohhhhhhhho'},
  fill:  {k: 'k...k...k...k...', s: '....s.......s.ss', h: 'hhhhhhhhhhhhhhhh'},
  build: {k: 'k...k...k...k.k.', s: '....s...s.s.ssss', h: 'h.h.h.h.hhhhhhhh'},          // tension before a portal
  drop:  {k: 'k...k...k...k...', s: '....s.......s...', h: 'ohohohohohohohoh', c: 'c...............'},   // the zone opens: crash, full drums
};
// Melodies: [step, MIDI note, length in steps], A minor pentatonic.
const MELODY = {
  m1: [[0, 76, 2], [2, 74, 1], [3, 72, 1], [4, 69, 4], [8, 72, 2], [10, 69, 1], [11, 67, 1], [12, 69, 4]],
  m2: [[0, 76, 2], [2, 79, 2], [4, 76, 2], [6, 74, 2], [8, 74, 2], [10, 72, 1], [11, 71, 1], [12, 67, 4]],
  m3: [[0, 81, 3], [3, 79, 1], [4, 76, 2], [6, 74, 2], [8, 76, 3], [11, 72, 1], [12, 74, 4]],
  m4: [[0, 72, 2], [2, 76, 2], [4, 79, 4], [8, 79, 2], [10, 81, 1], [11, 79, 1], [12, 74, 4]],
  end: [[0, 76, 4], [4, 72, 4], [8, 69, 8]],
};
// Songs: tempo + one section per measure (16 steps): drums, two chords (one per half), bass on/off, melody,
// lead sound and transposition (semitones). Each zone of the journey has its own colour of sound.
const SONGS = {
  // « Premier envol » (level 1): moderate tempo (owner's wish, 16/12/2026), from the Moon to the Sun.
  envol: {bpm: 120, laps: [   // 24 measures; the tempo comes from the level (120 → 132 → 145 → 160 BPM)
    ['calm', 'Am', 'F', 0, 0], ['beat', 'C', 'G', 1, 0], ['beat', 'Am', 'F', 1, 'm1'], ['drive', 'C', 'G', 1, 'm2'],   // the Moon
    ['drive', 'Am', 'F', 1, 'm1'], ['build', 'C', 'G', 1, 0],
    ['drop', 'Am', 'F', 1, 'm3', 'triangle'], ['drive', 'C', 'G', 1, 'm4', 'triangle'], ['drive', 'Am', 'F', 1, 'm3', 'triangle'],   // asteroid belt
    ['drive', 'C', 'G', 1, 'm4', 'triangle'], ['fill', 'Am', 'F', 1, 'm2', 'triangle'], ['build', 'C', 'G', 1, 0, 'triangle'],
    ['drop', 'F', 'G', 1, 'm1', 'square', 3], ['drive', 'Am', 'G', 1, 'm2', 'square', 3], ['drive', 'F', 'G', 1, 'm3', 'square', 3],   // nebula
    ['drive', 'Am', 'G', 1, 'm4', 'square', 3], ['fill', 'F', 'G', 1, 'm2', 'square', 3], ['build', 'Am', 'G', 1, 0, 'square', 3],
    ['drop', 'Am', 'F', 1, 'm3', 'sawtooth', 5], ['drive', 'C', 'G', 1, 'm4', 'sawtooth', 5], ['drive', 'Am', 'F', 1, 'm3', 'sawtooth', 5],   // the Sun
    ['drive', 'C', 'G', 1, 'm4', 'sawtooth', 5], ['fill', 'Am', 'F', 1, 'm1', 'sawtooth', 5], ['calm', 'Am', 'Am', 1, 'end', 'sawtooth', 5],
  ]},
};
const LEAD_VOL = {sine: .07, triangle: .075, square: .028, sawtooth: .026};

let mus = null;                                  // {song, a, bus, t0 (audio time of step 0), next (next step), timer}
let noiseBuf = null;
function musNoise(a){
  if (!noiseBuf || noiseBuf.sampleRate !== a.sampleRate){
    noiseBuf = a.createBuffer(1, a.sampleRate*.5 | 0, a.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2 - 1;
  }
  return noiseBuf;
}
function musEnv(a, t, vol, attack, dur){        // a gain with a short attack and an exponential release
  const g = a.createGain(); g.gain.setValueAtTime(.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  g.connect(mus.bus); return g;
}
function musOsc(a, type, f, t, dur, vol, attack = .01){
  const o = a.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  o.connect(musEnv(a, t, vol, attack, dur)); o.start(t); o.stop(t + dur + .02);
  return o;
}
function musHit(a, t, dur, vol, type, freq){   // filtered noise: snare and hi-hats
  const s = a.createBufferSource(), f = a.createBiquadFilter();
  s.buffer = musNoise(a); f.type = type; f.frequency.value = freq;
  s.connect(f).connect(musEnv(a, t, vol, .002, dur)); s.start(t, Math.random()*.3); s.stop(t + dur + .02);
}
const VOICE = {
  k(a, t){ const o = musOsc(a, 'sine', 150, t, .22, .55, .003); o.frequency.exponentialRampToValueAtTime(42, t + .16); },
  s(a, t){ musHit(a, t, .16, .2, 'bandpass', 1900); musOsc(a, 'triangle', 190, t, .08, .08, .002); },
  h(a, t){ musHit(a, t, .035, .05, 'highpass', 7500); },
  o(a, t){ musHit(a, t, .18, .045, 'highpass', 7000); },
  c(a, t){ musHit(a, t, 1.2, .09, 'highpass', 4500); musOsc(a, 'sine', 55, t, .6, .35, .005); },   // crash + sub boom (drops)
};
function musStep(i, t){                          // everything that starts on step i, at audio time t
  const a = mus.a, song = mus.song, step = mus.T && mus.T[i + 1] ? mus.T[i + 1] - mus.T[i] : 30/song.bpm, lap = song.laps[Math.floor(i/16)], s = i % 16;
  if (!lap) return;
  const [dr, c1, c2, bass, mel] = lap, tr = lap[6] || 0, chord = s < 8 ? c1 : c2, d = DRUMS[dr];
  for (const v of ['k', 's']) if (d[v][s] !== '.') VOICE[v](a, t);
  if (d.h[s] !== '.') VOICE[d.h[s]](a, t);
  if (d.c && d.c[s] !== '.') VOICE.c(a, t);
  if (s === 0 || s === 8){                       // soft chord, held for half a lap
    for (const n of CHORDS[chord]) musOsc(a, 'triangle', midi(n + tr), t, step*8, .028, .25);
  }
  if (bass && (s % 8 === 0 || s % 8 === 3 || s % 8 === 6)){
    const n = ROOT[chord] + tr + (s % 8 === 6 ? 12 : 0);
    musOsc(a, 'triangle', midi(n), t, step*1.6, .2, .01);
  }
  if (mel) for (const [at, n, len] of MELODY[mel]) if (at === s){
    const lead = lap[5] || 'sine';
    musOsc(a, lead, midi(n + tr), t, step*len*.95, LEAD_VOL[lead], .015);
    musOsc(a, 'triangle', midi(n + tr + 12), t, step*len*.6, .012, .015);   // a little shine on top
  }
}
function musTick(){
  if (!mus || !mus.bus) return;
  const end = mus.song.laps.length*16, at = k => mus.T ? mus.T[Math.min(k, mus.T.length - 1)] : k*30/mus.song.bpm;
  while (mus.next < end && mus.t0 + at(mus.next) < mus.a.currentTime + MUSIC_AHEAD){
    const t = mus.t0 + at(mus.next);
    if (t >= mus.a.currentTime - .01) musStep(mus.next, t);   // a step already gone (late timer) is skipped, never played late
    mus.next++;
  }
}
// Start the song at `from` seconds (0, or a checkpoint). `t0` = audio time of the song's step 0.
// `T` (optional): time of each step, when the tempo changes during the song (the level's step clock).
function musStart(name, t0, from, T){
  musStop();
  const a = audio(); if (!a || !settings.music) return;
  const song = SONGS[name], step = 30/song.bpm;
  const bus = a.createGain(); bus.gain.value = .8; bus.connect(a.destination);
  let next = Math.max(0, Math.ceil(from/step - 1e-6));
  if (T){ next = 0; while (next < T.length - 1 && T[next] < from - 1e-6) next++; }
  mus = {song, a, bus, t0, T, next};
  musTick(); mus.timer = setInterval(musTick, 25);
}
// In a level, a hop plays a note of the current chord, higher on the outer orbit: when the player gets it right, they play along.
function musHop(up){
  if (!mus || !mus.T || !settings.music) return false;            // part of the music: follows « Musique », not « Son »
  const a = mus.a, now = a.currentTime, k = Math.floor(stepAt(mus.T, now - mus.t0)), lap = mus.song.laps[Math.floor(k/16)];
  if (!lap) return false;
  const tr = lap[6] || 0, chord = CHORDS[k % 16 < 8 ? lap[1] : lap[2]], lead = lap[5] || 'sine';
  mus.hopN = (mus.hopN || 0) + 1;
  const n = chord[mus.hopN % 3] + tr + (up ? 24 : 12);
  musOsc(a, lead, midi(n), now, .22, LEAD_VOL[lead]*1.4, .005);
  musOsc(a, 'triangle', midi(n + 12), now, .12, .02, .005);
  return true;
}
function musStop(){
  if (!mus) return;
  clearInterval(mus.timer);
  const {bus, a} = mus; mus = null;
  try { bus.gain.setTargetAtTime(0, a.currentTime, .015); setTimeout(() => { try { bus.disconnect(); } catch(e){} }, 120); } catch(e){}
}
