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
const CHORDS = {Am: [57, 60, 64], F: [53, 57, 60], C: [55, 60, 64], G: [55, 59, 62],
  Dm: [57, 62, 65], Bb: [58, 62, 65], A: [57, 61, 64], Gm: [55, 58, 62], Em: [55, 59, 64], D: [57, 62, 66]};
const ROOT = {Am: 45, F: 41, C: 48, G: 43, Dm: 38, Bb: 46, A: 45, Gm: 43, Em: 40, D: 38};
// Drum patterns, one character per step: k kick, s snare, h hi-hat, o open hi-hat (several letters per step allowed via 3 lines).
const DRUMS = {
  calm:  {k: '................', s: '................', h: '..h...h...h...h.'},
  beat:  {k: 'k.......k.......', s: '....s.......s...', h: 'h.h.h.h.h.h.h.h.'},
  drive: {k: 'k...k...k...k...', s: '....s.......s...', h: 'hhhhhhohhhhhhhho'},
  fill:  {k: 'k...k...k...k...', s: '....s.......s.ss', h: 'hhhhhhhhhhhhhhhh'},
  build: {k: 'k...k...k...k.k.', s: '....s...s.s.ssss', h: 'h.h.h.h.hhhhhhhh'},          // tension before a portal
  drop:  {k: 'k...k...k...k...', s: '....s.......s...', h: 'ohohohohohohohoh', c: 'c...............'},   // the zone opens: crash, full drums
  funk:  {k: 'k..k..k...k..k..', s: '....s..s....s...', h: 'h.hhh.hhh.hhh.hh'},          // level 2: a syncopated groove
  half:  {k: 'k.........k.....', s: '........s.......', h: 'h.h.h.h.h.h.h.h.'},          // half time: tension before something new
  gallop: {k: 'k.kk..k.k.kk..k.', s: '....s.......s...', h: 'hhhhhhhhhhhhhhhh'},         // level 3: a gallop
};
// Melodies: [step, MIDI note, length in steps], A minor pentatonic.
const MELODY = {
  m1: [[0, 76, 2], [2, 74, 1], [3, 72, 1], [4, 69, 4], [8, 72, 2], [10, 69, 1], [11, 67, 1], [12, 69, 4]],
  m2: [[0, 76, 2], [2, 79, 2], [4, 76, 2], [6, 74, 2], [8, 74, 2], [10, 72, 1], [11, 71, 1], [12, 67, 4]],
  m3: [[0, 81, 3], [3, 79, 1], [4, 76, 2], [6, 74, 2], [8, 76, 3], [11, 72, 1], [12, 74, 4]],
  m4: [[0, 72, 2], [2, 76, 2], [4, 79, 4], [8, 79, 2], [10, 81, 1], [11, 79, 1], [12, 74, 4]],
  end: [[0, 76, 4], [4, 72, 4], [8, 69, 8]],
  // « Tempête rouge »: a funk riff in D dorian, answered higher in the storm
  r1: [[0, 74, 1], [1, 77, 1], [3, 74, 1], [4, 79, 2], [7, 77, 1], [8, 74, 1], [10, 72, 1], [11, 74, 2], [14, 69, 2]],
  r2: [[0, 81, 2], [3, 79, 1], [4, 77, 1], [6, 79, 2], [8, 77, 1], [9, 76, 1], [10, 74, 2], [12, 72, 1], [13, 74, 3]],
  r3: [[0, 86, 1], [2, 86, 1], [3, 84, 1], [4, 81, 2], [6, 84, 2], [8, 86, 1], [10, 84, 1], [11, 81, 1], [12, 79, 2], [14, 77, 2]],
  r4: [[0, 77, 2], [2, 79, 2], [4, 81, 3], [7, 79, 1], [8, 77, 2], [10, 76, 2], [12, 74, 4]],
  rend: [[0, 74, 4], [4, 69, 4], [8, 74, 8]],
  // « Couronne solaire »: an epic theme in E minor, rising to a high climax
  s1: [[0, 76, 2], [2, 79, 2], [4, 83, 4], [8, 81, 2], [10, 79, 2], [12, 78, 4]],
  s2: [[0, 83, 1], [1, 81, 1], [2, 79, 1], [3, 78, 1], [4, 76, 4], [8, 79, 2], [10, 81, 2], [12, 83, 4]],
  s3: [[0, 88, 3], [3, 86, 1], [4, 83, 2], [6, 86, 2], [8, 88, 2], [10, 90, 2], [12, 91, 4]],
  s4: [[0, 79, 2], [2, 78, 2], [4, 76, 2], [6, 74, 2], [8, 76, 4], [12, 71, 4]],
  send: [[0, 76, 4], [4, 83, 4], [8, 88, 8]],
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
  // « Tempête rouge » (level 2): funk in D minor, a syncopated bass; Phobos in square waves; in the storm the riff goes up a tone
  // and an arpeggio (8th field) runs under it. 128 → 138 → 148 BPM (from the level).
  tempete: {bpm: 128, bass: 'r..r..o.r..f.o..', laps: [
    ['half', 'Dm', 'Dm', 0, 0, 'triangle'], ['funk', 'Dm', 'G', 1, 0, 'triangle'], ['funk', 'Dm', 'G', 1, 'r1', 'triangle'], ['funk', 'Bb', 'A', 1, 'r2', 'triangle'],   // Mars
    ['funk', 'Dm', 'G', 1, 'r1', 'triangle'], ['funk', 'Bb', 'A', 1, 'r2', 'triangle'], ['fill', 'Dm', 'G', 1, 'r4', 'triangle'], ['build', 'Bb', 'A', 1, 0, 'triangle'],
    ['drop', 'Dm', 'G', 1, 'r3', 'square'], ['funk', 'Bb', 'C', 1, 'r1', 'square'], ['funk', 'Dm', 'G', 1, 'r2', 'square'], ['half', 'Bb', 'A', 1, 'r4', 'square'],   // Phobos
    ['funk', 'Dm', 'G', 1, 'r3', 'square'], ['fill', 'Bb', 'C', 1, 'r1', 'square'], ['funk', 'Gm', 'A', 1, 'r2', 'square'], ['build', 'Bb', 'A', 1, 0, 'square'],
    ['drop', 'Dm', 'G', 1, 'r3', 'sawtooth', 2, 1], ['drive', 'Bb', 'C', 1, 'r1', 'sawtooth', 2, 1], ['drive', 'Dm', 'G', 1, 'r4', 'sawtooth', 2, 1],   // the storm
    ['drive', 'Gm', 'A', 1, 'r2', 'sawtooth', 2, 1], ['fill', 'Bb', 'C', 1, 'r3', 'sawtooth', 2, 1], ['build', 'Gm', 'A', 1, 'r1', 'sawtooth', 2, 1],
    ['funk', 'Dm', 'G', 1, 'r4', 'sawtooth', 2, 1], ['calm', 'Dm', 'Dm', 1, 'rend', 'sawtooth', 2],
  ]},
  // « Couronne solaire » (level 3): an epic gallop in E minor, the theme climbs zone after zone; arpeggios from the eruption on.
  // 150 → 162 → 175 BPM (from the level).
  couronne: {bpm: 150, bass: 'r.r.o.r.r.r.o.rf', laps: [
    ['calm', 'Em', 'C', 0, 0, 'triangle'], ['beat', 'Em', 'C', 1, 's1', 'triangle'], ['drive', 'G', 'D', 1, 's2', 'triangle'], ['gallop', 'Em', 'C', 1, 's1', 'triangle'],   // the corona
    ['gallop', 'G', 'D', 1, 's2', 'triangle'], ['gallop', 'Em', 'C', 1, 's4', 'triangle'], ['fill', 'G', 'D', 1, 's2', 'triangle'], ['build', 'C', 'D', 1, 0, 'triangle'],
    ['drop', 'Em', 'C', 1, 's3', 'square', 0, 1], ['gallop', 'G', 'D', 1, 's1', 'square', 0, 1], ['gallop', 'Em', 'C', 1, 's2', 'square', 0, 1], ['half', 'C', 'D', 1, 's4', 'square', 0, 1],   // the eruption
    ['gallop', 'Em', 'C', 1, 's3', 'square', 0, 1], ['gallop', 'G', 'D', 1, 's1', 'square', 0, 1], ['fill', 'C', 'D', 1, 's2', 'square', 0, 1], ['build', 'C', 'D', 1, 0, 'square', 0, 1],
    ['drop', 'Em', 'C', 1, 's3', 'sawtooth', 2, 1], ['gallop', 'G', 'D', 1, 's1', 'sawtooth', 2, 1], ['half', 'Em', 'C', 1, 's4', 'sawtooth', 2, 1], ['fill', 'C', 'D', 1, 's2', 'sawtooth', 2, 1],   // solar wind
    ['drop', 'Em', 'C', 1, 's3', 'sawtooth', 2, 1], ['gallop', 'G', 'D', 1, 's1', 'sawtooth', 2, 1], ['fill', 'C', 'D', 1, 's2', 'sawtooth', 2, 1], ['calm', 'Em', 'Em', 1, 'send', 'sawtooth', 2],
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
  const bl = song.bass, bc = bl ? bl[s] : (s % 8 === 0 || s % 8 === 3) ? 'r' : s % 8 === 6 ? 'o' : '.';   // r root, o octave, f fifth
  if (bass && bc !== '.'){
    const n = ROOT[chord] + tr + (bc === 'o' ? 12 : bc === 'f' ? 7 : 0);
    musOsc(a, 'triangle', midi(n), t, step*1.6, .2, .01);
  }
  if (lap[7]){                                   // arpeggio: a chord tone on every step, two octaves up, very soft
    const ns = CHORDS[chord]; musOsc(a, 'sine', midi(ns[s % ns.length] + tr + 24), t, step*.8, .016, .004);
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
