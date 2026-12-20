// Orbite · Mode Multivers (4.0, prototype) : niveaux fixes calés sur la musique, voyage à travers des zones
// Fichiers chargés dans l'ordre de leur numéro ; ils partagent les mêmes variables.
//
// Design validated by the owner (16/12/2026), reworked as a journey (17/12/2026): a level crosses several zones, each with
// its own scenery that scrolls past, its own central body, colours and music. Portals change the zone, the speed or the
// controls. A level is a score: one line of text per measure (16 steps), one character per step (an eighth note).
//   .  nothing            e / i  rock on the outer / inner orbit        E / I  fast rock (rushes toward the probe)
//   x / y  jumping rock: ends on the outer (x) / inner (y) orbit, jumps from the other one 0.75 s before
//   C / c  comet on the outer / inner orbit        <  the direction flips        |  checkpoint (training)
//   z  portal to the next zone        p  portal: switch « Saut » / « Propulsion » (hold = outer orbit)
//   +  portal: speed x1.25            -  portal: back to normal speed
//   h  chaser: comes from behind on the probe's orbit and stays on it; its boost (last second) follows the probe from orbit to orbit,
//      then it locks 0.4 s before its step: change orbit at the last moment to dodge it
//   m  meteor aimed at the probe: its target follows the probe's orbit, locks 0.7 s before the crash: change orbit        f  flare: the Sun's fire bursts through the inner orbit
//   o  portal: switch « Saut » / « Onde » (hold = the probe climbs steadily, let go = it comes down: a zigzag through tunnels)
//   0 … 4  (in « Onde » only) a wall of rocks across the orbits with a gap: 0 at the inner orbit … 4 at the outer one
//   Two « < » close together make a double flip. A zone can have no gravity (« float »: the probe drifts slowly from one orbit to the other).
// The speed of the probe comes from the tempo and the portals, so every attempt is exactly the same.
// Nothing here touches the record, the leaderboard, missions, the streak, grades or crystals (no crystal in levels).

const LVL_DIFF = {                                 // the missions' colours, already known by the players
  facile: {name: 'Facile', col: '#5BE38A', gap: 3}, moyen: {name: 'Moyen', col: '#5AA8FF', gap: 2},
  difficile: {name: 'Difficile', col: '#FFB13B', gap: 2}, tres: {name: 'Très difficile', col: '#FF4D6D', gap: 2},
  legendaire: {name: 'Légendaire', col: '#E07BFF', gap: 2},
};
// Zones of the journey: background, accent colour, rocks' colour (always readable on the background), central body, scenery.
const ZONES = {
  lune:      {nom: 'Départ de la Lune',      bg: ['#1B2150', '#04051A'], acc: '#C9D3FF', rock: '#FF4D6D', body: 'moon',   drift: 'far', float: true},
  ceinture:  {nom: 'Ceinture d’astéroïdes',  bg: ['#3A2618', '#0D0705'], acc: '#FFB86B', rock: '#FF4D6D', body: 'giant',  drift: 'debris'},
  nebuleuse: {nom: 'Nébuleuse',              bg: ['#2C1352', '#090318'], acc: '#E07BFF', rock: '#FF6B8E', body: 'pulsar', drift: 'clouds'},
  soleil:    {nom: 'Cap sur le Soleil',      bg: ['#45160A', '#120402'], acc: '#FFD66B', rock: '#7FE8FF', body: 'sun',    drift: 'embers'},
  // level 2 « Tempête rouge »: Mars, its moon Phobos, then a dust storm
  mars:      {nom: 'Orbite de Mars',         bg: ['#4A1A12', '#120504'], acc: '#FF8A5A', rock: '#7FE8FF', body: 'mars',   drift: 'dust'},
  phobos:    {nom: 'Phobos',                 bg: ['#2C2428', '#08060A'], acc: '#D8C2B0', rock: '#FF5BD8', body: 'phobos', drift: 'redrocks'},
  tempete:   {nom: 'Tempête de poussière',   bg: ['#5A2A12', '#150804'], acc: '#FFB86B', rock: '#7FE8FF', body: 'dusty',  drift: 'storm'},
  // level 3 « Couronne solaire »: inside the Sun's atmosphere, its eruptions, then the solar wind
  couronne:  {nom: 'Couronne solaire',       bg: ['#5A2A08', '#160802'], acc: '#FFD66B', rock: '#7FE8FF', body: 'corona', drift: 'embers'},
  eruption:  {nom: 'Éruption',               bg: ['#5A0E0A', '#180302'], acc: '#FF6B3D', rock: '#5BFFE0', body: 'flare',  drift: 'sparks'},
  vent:      {nom: 'Vent solaire',           bg: ['#0E2A5A', '#020818'], acc: '#8FD8FF', rock: '#FFD66B', body: 'core',   drift: 'wind'},
};
const LEVELS = [
  // « Orbite joue la musique » (owner, 18/12/2026): the hops fall on the music, the tempo rises zone after zone (120 → 160 BPM),
  // each zone opens on a drop. Patterns: zigzags every 2 steps, rafales, tunnels in « Propulsion ».
  {id: 'm1n1', nom: 'Premier envol', monde: 1, diff: 'moyen', bpm: 120, tempo: {6: 132, 12: 145, 18: 160}, drops: [6, 12, 18], tour: 1.4, pas: 16,
   musique: 'envol', zones: ['lune', 'ceinture', 'nebuleuse', 'soleil'], grille: [
    '................',   // 1  the Moon, no gravity: the probe drifts from one orbit to the other, hop early
    '....e.......i...',   // 2
    '|...e...i...e...',   // 3
    '..i...e...i...e.',   // 4
    '....m...i...e...',   // 5  a meteor aimed at the probe
    '|.......E...z...',   // 6  build-up… portal to the asteroid belt
    '..e.i.e.i...y...',   // 7  DROP · 132 BPM: zigzag
    '|.x.........h...',   // 8  a chaser
    '....E.I.E...e.i.',   // 9  fast rocks
    '..C.i.e.i.e.....',   // 10 comet 1
    '|...h.......y.x.',   // 11 a chaser, then jumping rocks
    '..e.e...i.i.z...',   // 12 build-up… portal to the nebula
    '|.p.............',   // 13 DROP · 145 BPM: « Propulsion » (hold = outer orbit)
    'e.e.i.i.e.e.i.i.',   // 14 tunnels
    '....m...ee..ii..',   // 15 a meteor
    '..c.e.i.e.i.p...',   // 16 comet 2, back to « Saut »
    '|o..2.2.3.3.2.2.',   // 17 « Onde »: hold to climb, zigzag through a short tunnel
    '1.1...o...e...z.',   // 18 back to « Saut », build-up… portal to the Sun
    '|...f...e.i.f...',   // 19 DROP · 160 BPM: the Sun's fire
    'E.I.E...<.<.....',   // 20 a double flip
    '.p..f.e.i.e.f.C.',   // 21 « Propulsion » in the Sun (owner, 18/12/2026: the Sun was too easy) · comet 3
    'e.i.ee.f.i.e.f.e',   // 22 hold and let go to the beat, fire jets on the inner orbit
    '.i.e.f.E.I.f.e.i',   // 23 fast rocks
    '..e...i.........',   // 24 the Sun explodes at 100 %
  ]},
  // Level 2 (owner, 18/12/2026: « chaque niveau sa personnalité, sa musique ») · Mars, a funk groove in D minor (128 → 148 BPM).
  // Its signature: « Onde », met early and wide, then a long storm tunnel (the owner wanted longer tunnels after level 1);
  // Phobos throws its meteors, chasers and jumping rocks. New things come one at a time, each first met in an easy spot.
  {id: 'm1n2', nom: 'Tempête rouge', monde: 1, diff: 'difficile', bpm: 128, tempo: {8: 138, 16: 148}, drops: [8, 16], tour: 1.4, pas: 16,
   musique: 'tempete', zones: ['mars', 'phobos', 'tempete'], grille: [
    '................',   // 1  Mars: the groove starts
    '..e...i...e...i.',   // 2
    '|...e.i...e.i...',   // 3
    '..o...2...2...2.',   // 4  « Onde » right away, wide and slow: hold to climb
    '..2...3...3...2.',   // 5
    '..1...1...2...3.',   // 6
    '..3.2.1.2.3.2.o.',   // 7  a little faster, back to « Saut »
    '|.e...i.....z...',   // 8  portal to Phobos
    '|.e.i.e.i...E.I.',   // 9  DROP · 138 BPM
    '..x..y....m.....',   // 10 jumping rocks, Phobos' first meteor
    '|.C.e.i.e.i.....',   // 11 comet 1
    'h.......I.E.I...',   // 12 a chaser: change orbit at the very last moment
    '|.e.i.e.e.i.i.e.',   // 13
    '..y.x.y.x.E.....',   // 14 jumping rocks, then a fast one
    'm.......e.i.e...',   // 15
    '|..h........z...',   // 16 a chaser, portal to the storm
    '|.e.i.e.i...o...',   // 17 DROP · 148 BPM: into the storm, « Onde »
    '2.2.3.3.4.4.3.2.',   // 18 the long tunnel
    '1001234321012343',   // 19 a wall on every step: the storm thickens
    '|210123432101234',   // 20
    '4.3.4..o..c.e.i.',   // 21 out of the tunnel · comet 2
    '|.E.I.E.I.<.....',   // 22 a flip
    '..e.i.e.i.C.i.e.',   // 23 comet 3
    'i...............',   // 24 Mars disappears in the storm
  ]},
  // Level 3 · inside the Sun's atmosphere, an epic gallop in E minor (150 → 175 BPM). Its signature: « Propulsion » with speed
  // portals, fire jets and double flips while holding; the solar wind closes it at full speed.
  {id: 'm1n3', nom: 'Couronne solaire', monde: 1, diff: 'tres', bpm: 150, tempo: {8: 162, 16: 175}, drops: [8, 16], tour: 1.4, pas: 16,
   musique: 'couronne', zones: ['couronne', 'eruption', 'vent'], grille: [
    '................',   // 1  the corona
    '....e.......i...',   // 2
    '|.......f.......',   // 3  a fire jet alone: be outside
    '..e.i...p.......',   // 4  « Propulsion »: hold = outer orbit
    'e...i...e...i...',   // 5  slow first
    'e.e.i.i.f...e.e.',   // 6  then tunnels and a jet while holding
    '|.C.i.e.i.e.p...',   // 7  comet 1, back to « Saut »
    '..e...i.+...z...',   // 8  speed portal, portal to the eruption
    '|...f...e.i.f...',   // 9  DROP · 162 BPM
    'E.I.E...<.......',   // 10 a flip
    '..i.e.i.e.f...c.',   // 11 comet 2
    '-...m.....e.i...',   // 12 back to normal speed, a meteor
    '|.p.............',   // 13 « Propulsion »
    'e.i.e.i.f.f.e.e.',   // 14
    'i.e.e.i.<.<.i.e.',   // 15 a double flip while holding
    '|.e.i.p.....z...',   // 16 back to « Saut », portal to the solar wind
    '|...e...i...E.I.',   // 17 DROP · 175 BPM
    '..x.y.x.y.......',   // 18
    '.....h..........',   // 19 a chaser
    '|.e.i.e.i...+...',   // 20 speed portal
    '..p.....C.......',   // 21 « Propulsion » at full speed · comet 3
    'e.i.e.f.e.i.f.e.',   // 22
    'i.e.i.e.<.<.e.i.',   // 23 double flip
    '..e...i.........',   // 24 the star's heart explodes
  ]},
];
// Worlds: one exclusive skin per finished world, and its golden variant with every comet of the world (owner, 16/12/2026).
const WORLDS = [{n: 1, nom: 'Lune', skin: {name: 'Sélène', core: '#FFFFFF', glow: '#C9D3FF', trail: [201, 211, 255], width: 6, ring: true},
  gold: {name: 'Sélène dorée', core: '#FFF6D2', glow: '#FFD66B', trail: [255, 214, 107], width: 6, ring: true, sparks: 2}}];

// ---------- central bodies and scenery: drawn by the code, painted once into cached pictures ----------
function sphere(g, r, c0, c1, c2){ const pg = g.createRadialGradient(-r*.35, -r*.4, r*.1, 0, 0, r); pg.addColorStop(0, c0); pg.addColorStop(.5, c1); pg.addColorStop(1, c2); g.fillStyle = pg; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); }
function haloPaint(g, r, rgb, a, out = 2.2){ const h = g.createRadialGradient(0, 0, r*.8, 0, 0, r*out); h.addColorStop(0, `rgba(${rgb},${a})`); h.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = h; g.beginPath(); g.arc(0, 0, r*out, 0, TAU); g.fill(); }
const BODIES = {
  moon(g, r){
    haloPaint(g, r, '201,211,255', .22); sphere(g, r, '#F4F6FF', '#B9BFD3', '#5A6079');
    for (const [x, y, s] of [[-.35, -.2, .22], [.3, .25, .3], [.15, -.5, .13], [-.2, .5, .16], [.55, -.15, .1]]){   // craters
      g.fillStyle = 'rgba(70,76,100,.45)'; g.beginPath(); g.arc(x*r, y*r, s*r, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = r*.03; g.beginPath(); g.arc(x*r - s*r*.12, y*r - s*r*.12, s*r, Math.PI*.9, Math.PI*1.6); g.stroke();
    }
  },
  giant(g, r){                                     // a ringed gas giant
    haloPaint(g, r, '255,184,107', .2);
    const ring = (back) => { g.save(); g.rotate(-.35); g.strokeStyle = back ? 'rgba(255,214,160,.35)' : 'rgba(255,224,180,.8)'; g.lineWidth = r*.16;
      g.beginPath(); g.ellipse(0, 0, r*1.75, r*.42, 0, back ? Math.PI : 0, back ? TAU : Math.PI); g.stroke(); g.restore(); };
    ring(true); sphere(g, r, '#FFE3B8', '#D9894A', '#6E3416');
    g.save(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip(); g.rotate(-.35);
    for (const [y, w, c] of [[-.5, .14, 'rgba(120,52,22,.45)'], [-.15, .1, 'rgba(255,230,200,.35)'], [.2, .18, 'rgba(120,52,22,.4)'], [.55, .1, 'rgba(255,230,200,.3)']]){ g.fillStyle = c; g.fillRect(-r*1.2, y*r, r*2.4, w*r); }
    g.restore(); ring(false);
  },
  pulsar(g, r){                                    // a small, very bright star at the heart of the nebula (its beams turn: drawn live)
    haloPaint(g, r, '224,123,255', .35, 2.2); haloPaint(g, r*.55, '255,255,255', .5, 2); sphere(g, r*.55, '#FFFFFF', '#F2D6FF', '#B46BFF');
  },
  sun(g, r){
    haloPaint(g, r, '255,190,90', .45, 2.2); sphere(g, r, '#FFFBE0', '#FFC23B', '#E85A1A');
    for (const [x, y, s] of [[-.3, .2, .12], [.35, -.3, .09], [.1, .45, .07]]){ g.fillStyle = 'rgba(200,70,20,.35)'; g.beginPath(); g.arc(x*r, y*r, s*r, 0, TAU); g.fill(); }
  },
  mars(g, r){                                      // the red planet, its white polar cap and dark plains
    haloPaint(g, r, '255,120,80', .22); sphere(g, r, '#FFC2A0', '#D2552E', '#4A140A');
    g.save(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip();
    for (const [x, y, w, h] of [[-.25, .1, .45, .18], [.3, .35, .35, .12], [.1, -.2, .3, .1]]){ g.fillStyle = 'rgba(90,25,12,.4)'; g.beginPath(); g.ellipse(x*r, y*r, w*r, h*r, .3, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(255,245,240,.85)'; g.beginPath(); g.ellipse(-.1*r, -.92*r, .38*r, .16*r, 0, 0, TAU); g.fill();
    g.restore();
  },
  phobos(g, r){                                    // a small lumpy moon, full of craters
    haloPaint(g, r*.8, '216,194,176', .18, 2);
    const rnd = seeded(77), n = 14; g.beginPath();
    for (let j = 0; j < n; j++){ const a = j/n*TAU, rr = r*(.62 + rnd()*.14)*(1 + .25*Math.cos(a)*Math.cos(a)); j ? g.lineTo(Math.cos(a)*rr, Math.sin(a)*rr) : g.moveTo(Math.cos(a)*rr, Math.sin(a)*rr); }
    g.closePath(); const pg = g.createRadialGradient(-r*.25, -r*.3, r*.05, 0, 0, r); pg.addColorStop(0, '#E8D8CC'); pg.addColorStop(.6, '#8A7466'); pg.addColorStop(1, '#3A2C26'); g.fillStyle = pg; g.fill();
    for (const [x, y, s] of [[-.3, -.05, .16], [.25, .15, .12], [.05, -.3, .08], [.45, -.1, .07], [-.05, .3, .09]]){ g.fillStyle = 'rgba(40,28,22,.45)'; g.beginPath(); g.arc(x*r, y*r, s*r, 0, TAU); g.fill(); }
  },
  dusty(g, r){                                     // Mars inside its storm: veiled, bands of dust
    haloPaint(g, r, '255,150,80', .4, 2.3); sphere(g, r, '#FFD2A8', '#C8642E', '#3A1408');
    g.save(); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip(); g.rotate(.25);
    for (const [y, w] of [[-.55, .16], [-.15, .2], [.3, .14], [.65, .12]]){ g.fillStyle = 'rgba(255,200,140,.35)'; g.fillRect(-r*1.2, y*r, r*2.4, w*r); }
    g.restore();
  },
  corona(g, r){                                    // the Sun seen from inside its corona: long soft rays all around
    haloPaint(g, r, '255,200,90', .5, 2.2);
    const rnd = seeded(31); g.fillStyle = 'rgba(255,214,120,.28)';
    for (let j = 0; j < 18; j++){ const a = j/18*TAU + rnd()*.2, l = r*(1.35 + rnd()*.6), w = .07 + rnd()*.05;
      g.beginPath(); g.moveTo(Math.cos(a - w)*r*.9, Math.sin(a - w)*r*.9); g.lineTo(Math.cos(a)*l, Math.sin(a)*l); g.lineTo(Math.cos(a + w)*r*.9, Math.sin(a + w)*r*.9); g.fill(); }
    sphere(g, r*.9, '#FFFFFF', '#FFE07A', '#FF8A1A');
  },
  flare(g, r){                                     // an angry red star throwing loops of fire
    haloPaint(g, r, '255,110,60', .45, 2.2);
    g.lineCap = 'round';
    for (const [a, s] of [[-.6, .5], [1.9, .38], [3.6, .45]]){ g.strokeStyle = 'rgba(255,120,60,.75)'; g.lineWidth = r*.1;
      g.beginPath(); g.arc(Math.cos(a)*r*(1 + s*.4), Math.sin(a)*r*(1 + s*.4), r*s, a + Math.PI*.75, a - Math.PI*.75 + TAU); g.stroke(); }
    sphere(g, r, '#FFF0C0', '#FF7A2A', '#9A1A08');
  },
  core(g, r){                                      // the star's blue-white heart, with a cross of light
    haloPaint(g, r, '127,200,255', .5, 2.2); g.fillStyle = 'rgba(200,235,255,.35)';
    for (const a of [0, Math.PI/2]){ g.save(); g.rotate(a + .4); g.beginPath(); g.ellipse(0, 0, r*2, r*.07, 0, 0, TAU); g.fill(); g.restore(); }
    sphere(g, r*.85, '#FFFFFF', '#CDEBFF', '#3A7BFF');
  },
};
const bodySprite = name => glowSprite(`body|${name}|${R0.toFixed(2)}`, R0*2.2, g => BODIES[name](g, R0));
// Scenery that scrolls down the screen (the probe's system travels up through space), at a speed that follows the probe's.
const DRIFT = {
  far: {rate: .3, make: () => ({k: 'planet', c: ['#5AA8FF', '#2E7D4F', '#E8C39A', '#B46BFF'][Math.random()*4 | 0], s: 4 + Math.random()*10, d: .25 + Math.random()*.2})},
  debris: {rate: 2.5, make: () => ({k: 'rock', c: Math.random()*3 | 0, s: 3 + Math.random()*11, d: .5 + Math.random()*1.1, rot: Math.random()*TAU, vr: (Math.random() - .5)*1.5})},
  clouds: {rate: 1.1, make: () => ({k: 'cloud', c: Math.random()*3 | 0, s: 60 + Math.random()*90, d: .3 + Math.random()*.35})},
  embers: {rate: 7, make: () => ({k: 'ember', c: 0, s: 1.5 + Math.random()*3, d: .8 + Math.random()*1.4})},
  dust: {rate: 6, make: () => ({k: 'ember', c: 1, s: 1.2 + Math.random()*2.2, d: .9 + Math.random()*1.3})},
  redrocks: {rate: 2.5, make: () => ({k: 'rock', c: 3 + (Math.random()*3 | 0), s: 3 + Math.random()*11, d: .5 + Math.random()*1.1, rot: Math.random()*TAU, vr: (Math.random() - .5)*1.5})},
  storm: {rate: 2.2, make: () => ({k: 'cloud', c: 3 + (Math.random()*3 | 0), s: 70 + Math.random()*100, d: .9 + Math.random()*.8})},
  sparks: {rate: 11, make: () => ({k: 'ember', c: 0, s: 1.2 + Math.random()*2.5, d: 1.2 + Math.random()*1.8})},
  wind: {rate: 9, make: () => ({k: 'ember', c: 2, s: 1 + Math.random()*2, d: 2 + Math.random()*2.5})},
};
function driftSprite(o){
  if (o.k === 'planet') return glowSprite(`dp|${o.c}`, 34, g => { haloPaint(g, 22, '191,243,255', .12, 1.5); sphere(g, 22, '#FFFFFF', o.c, '#0A0C22'); });
  if (o.k === 'rock') return glowSprite(`dr|${o.c}`, 22, g => {
    const n = 7 + o.c % 3, rnd = seeded(o.c + 9); g.fillStyle = ['#4A3626', '#5C4430', '#3B2A1E', '#6A2A1A', '#7A3420', '#55201A'][o.c]; g.strokeStyle = 'rgba(255,200,150,.25)'; g.lineWidth = 1.5; g.beginPath();
    for (let j = 0; j < n; j++){ const a = j/n*TAU, rr = 20*(.7 + rnd()*.3); j ? g.lineTo(Math.cos(a)*rr, Math.sin(a)*rr) : g.moveTo(Math.cos(a)*rr, Math.sin(a)*rr); }
    g.closePath(); g.fill(); g.stroke(); });
  if (o.k === 'cloud') return glowSprite(`dc|${o.c}`, 64, g => {
    const rgb = ['224,123,255', '25,230,210', '255,91,216', '255,140,80', '200,90,50', '255,190,120'][o.c];
    for (const [x, y, s] of [[0, 0, 40], [-22, 10, 28], [24, -8, 30], [6, 18, 24]]){ const h = g.createRadialGradient(x, y, 0, x, y, s); h.addColorStop(0, `rgba(${rgb},.32)`); h.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = h; g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); } });
  const [rgb, core] = [['255,180,80', '#FFE2A0'], ['216,138,90', '#F2B48A'], ['143,216,255', '#E6F6FF']][o.c];   // embers, Martian dust, solar wind
  return glowSprite('de' + o.c, 10, g => { haloPaint(g, 3, rgb, .7, 3); g.fillStyle = core; g.beginPath(); g.arc(0, 0, 3, 0, TAU); g.fill(); });
}

// ---------- checks (at load and in the tests): a broken level is never offered ----------
const ROCK_CH = {e: 1, E: 1, x: 1, i: 0, I: 0, y: 0, f: 0};   // the orbit each obstacle blocks at its step
const ONDE_SPEED = 2.5, ONDE_HALF = .3;                           // « Onde »: climbing speed (spans/s), half of a gap (span)
const ondeSpan = () => lanes[1] - lanes[0];
const wallR = n => lanes[0] + n/4*ondeSpan();                     // centre of the gap of a wall
const CHASE_BOOST = 1, CHASE_LOCK = .4, CHASE_FROM = 2.4, METEOR_LOCK = .7;   // owner, 18/12/2026: slow = stays on its orbit, boost = follows the probe (s before its step)
// how far behind the probe a chaser is, τ s before its step: slowly closing in, then fast over the last second (a short, fair hit window)
const chaseGap = tau => tau <= 1 ? 2.2*tau : 2.2 + .4*(tau - 1);
function levelProblems(L){
  const out = [], gap = LVL_DIFF[L.diff].gap, items = [];
  L.grille.forEach((line, li) => {
    if (line.length !== L.pas) out.push(`ligne ${li + 1} : ${line.length} caractères au lieu de ${L.pas}`);
    [...line].forEach((ch, s) => { if (!'.eEiIxycC<|zp+-hmfo01234'.includes(ch)) out.push(`ligne ${li + 1} : caractère inconnu « ${ch} »`); else if (ch !== '.') items.push({k: li*L.pas + s, ch}); });
  });
  const rocks = items.filter(x => x.ch in ROCK_CH), calm = items.filter(x => '<zpo'.includes(x.ch));
  // « Onde »: walls only inside an Onde section, nothing else there; from one wall to the next the gap moves 1 level per step at most
  let onde = false, last = null;
  for (const x of items){
    if (x.ch === 'o'){ onde = !onde; last = null; continue; }
    const wall = '01234'.includes(x.ch);
    if (wall !== onde && !'|cC'.includes(x.ch)) out.push(`pas ${x.k} : « ${x.ch} » ${onde ? 'interdit en Onde' : 'hors d’une section Onde'}`);
    if (wall){ if (last && Math.abs(+x.ch - +last.ch) > x.k - last.k) out.push(`Onde : écart impossible entre les pas ${last.k} et ${x.k}`); last = x; }
  }
  if (onde) out.push('section Onde jamais refermée');
  for (const a of rocks) for (const b of rocks) if (ROCK_CH[a.ch] !== ROCK_CH[b.ch] && b.k > a.k && b.k - a.k < gap) out.push(`orbites bloquées entre les pas ${a.k} et ${b.k}`);
  for (const f of calm) for (const x of items) if (x !== f && x.ch !== '|' && !'+-'.includes(x.ch) && !(f.ch === '<' && x.ch === '<') && Math.abs(x.k - f.k) < gap) out.push(`obstacle trop près du pas ${f.k} (pas ${x.k})`);
  // a chaser: nothing on either orbit from 4 steps before it (time to change orbit once it has locked) to `gap` steps after
  // chasers and meteors aim at the probe: nothing on either orbit from their lock to `gap` steps after (time to change orbit)
  const fast = 30/Math.max(L.bpm, ...Object.values(L.tempo || {}));
  for (const h of items.filter(x => x.ch === 'h' || x.ch === 'm')){
    const lock = Math.ceil((h.ch === 'h' ? CHASE_BOOST : METEOR_LOCK)/fast);
    for (const x of items) if (x !== h && !'|+-'.includes(x.ch) && x.k >= h.k - lock && x.k < h.k + gap) out.push(`${h.ch === 'h' ? 'poursuivant' : 'météore'} du pas ${h.k} : rien autour (pas ${x.k})`);
  }
  if (items.filter(x => x.ch === 'c' || x.ch === 'C').length !== 3) out.push('il faut exactement 3 comètes');
  if (items.filter(x => x.ch === 'z').length !== L.zones.length - 1) out.push('nombre de portails de zone ≠ nombre de zones - 1');
  return out;
}
const LEVELS_OK = LEVELS.filter(L => !L.soon && !levelProblems(L).length);

// ---------- save: its own sealed group (v2.seal6), nothing else is touched ----------
// v2.levels = {m1n1: {t: attempts, b: best %, d: done, f: attempts at first success, c: [comets caught in a finished run], p: best % in training}}
let lvlSave = store.get('v2.levels', {});
const lvlRec = id => lvlSave[id] || (lvlSave[id] = {t: 0, b: 0, d: false, f: 0, c: [0, 0, 0], p: 0});
const lvlStore = () => store.set('v2.levels', lvlSave);

// ---------- step clock: the tempo can change at the start of a line (L.tempo = {line index: BPM}) ----------
// T[k] = time of step k (k = line*16 + step); the music and the probe follow the same clock.
function stepClock(L){
  const n = L.grille.length*L.pas, T = new Float64Array(n + 1), bpm = [];
  let b = L.bpm;
  for (let li = 0; li < L.grille.length; li++){
    if (L.tempo && L.tempo[li]) b = L.tempo[li];
    bpm.push(b);
    for (let s = 0; s < L.pas; s++){ const k = li*L.pas + s; T[k + 1] = T[k] + 30/b; }
  }
  return {T, bpm};
}
function stepAt(T, t){                             // fractional step at time t
  if (t <= 0) return t/(T[1] || 1);
  let lo = 0, hi = T.length - 1; if (t >= T[hi]) return hi + (t - T[hi])/(T[hi] - T[hi - 1]);
  while (hi - lo > 1){ const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; }
  return lo + (t - T[lo])/(T[lo + 1] - T[lo]);
}

// ---------- timeline of a level ----------
// segs: from each flip or speed portal on, the probe turns at `omega` in direction `dir`, starting from angle `a`.
function levelTimeline(L){
  // the probe makes L.tour laps per measure (faster when the tempo rises)
  const {T, bpm} = stepClock(L), lapOf = b => TAU/(L.pas*30/b)*(L.tour || 1), base = lapOf(L.bpm), items = [], portals = [], cps = [], marks = [];
  let comet = 0;
  bpm.forEach((b, li) => { if (li && b !== bpm[li - 1]) marks.push({t: T[li*L.pas], ch: 'T', b, seed: -li}); });
  L.grille.forEach((line, li) => [...line].forEach((ch, s) => {
    const t = T[li*L.pas + s], seed = li*L.pas + s + 1;
    if (ch === '|') cps.push(t);
    else if ('<zpo+-'.includes(ch)) marks.push({t, ch, seed});
    else if (ch === 'c' || ch === 'C') items.push({t, lane: ch === 'C' ? 1 : 0, comet: true, n: comet++, seed});
    else if (ch === 'h') items.push({t, chase: true, seed});
    else if ('01234'.includes(ch)) items.push({t, wall: +ch, seed});
    else if (ch === 'm') items.push({t, fx: 'meteor', aim: true, seed});
    else if (ch === 'f') items.push({t, lane: 0, fx: 'flare', seed});
    else if (ch in ROCK_CH) items.push({t, lane: ROCK_CH[ch], fast: ch === 'E' || ch === 'I', jump: ch === 'x' || ch === 'y', seed});
  }));
  marks.sort((a, b) => a.t - b.t);
  const segs = [{t: 0, a: -Math.PI/2, omega: base, dir: 1}]; let cur = L.bpm;
  for (const m of marks){
    if (!'<+-T'.includes(m.ch)) continue;
    const p = segs[segs.length - 1], a = p.a + p.dir*p.omega*(m.t - p.t);
    const omega = m.ch === '+' ? p.omega*1.25 : m.ch === '-' ? lapOf(cur) : m.ch === 'T' ? p.omega*m.b/cur : p.omega;
    if (m.ch === 'T') cur = m.b;
    segs.push({t: m.t, a, omega, dir: m.ch === '<' ? -p.dir : p.dir});
  }
  for (let i = marks.length - 1; i >= 0; i--) if (marks[i].ch === 'T') marks.splice(i, 1);   // tempo changes are not portals
  const tl = {T, base, segs, items, cps, dur: T[T.length - 1], drops: (L.drops || []).map(li => T[li*L.pas]),
    flips: marks.filter(m => m.ch === '<').map(m => m.t), zoneT: marks.filter(m => m.ch === 'z').map(m => m.t), propT: marks.filter(m => m.ch === 'p').map(m => m.t), ondeT: marks.filter(m => m.ch === 'o').map(m => m.t)};
  const lastFlip = t => Math.max(-1, ...tl.flips.filter(f => f <= t));   // nothing appears before the last flip

  for (const it of items){
    const p = angleAt(tl, it.t); it.a = p.a; it.dir = p.dir;
    it.w = it.fast ? p.omega*.9 : 0;                                   // a fast rock's own speed, toward the probe
    const lead = it.chase ? CHASE_FROM : it.fx === 'meteor' ? 1.1 : it.fx === 'flare' ? 1.3 : Math.PI*.9/(p.omega + it.w);
    it.spawn = Math.max(it.t - lead, lastFlip(it.t));
  }
  portals.push(...marks.filter(m => m.ch !== '<').map(m => ({...m, a: angleAt(tl, m.t).a, spawn: Math.max(m.t - Math.PI*.9/angleAt(tl, m.t).omega, lastFlip(m.t))})));
  tl.portals = portals;
  return tl;
}
function angleAt(tl, t){                           // where the probe is at time t (flips and speed portals included)
  let g = tl.segs[0]; for (const s of tl.segs) if (s.t <= t) g = s; else break;
  return {a: g.a + g.dir*g.omega*(t - g.t), dir: g.dir, omega: g.omega};
}
const countUpTo = (list, t) => list.filter(x => x <= t).length;
const zoneAt = (v, t) => v.L.zones[countUpTo(v.tl.zoneT, t)];
const propAt = (v, t) => countUpTo(v.tl.propT, t) % 2 === 1;
const ondeAt = (v, t) => countUpTo(v.tl.ondeT, t) % 2 === 1;
function seeded(n){ return () => { n = (n + 0x6D2B79F5) | 0; let x = Math.imul(n ^ (n >>> 15), 1 | n); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0)/4294967296; }; }

// ---------- camera (owner's wish, 17/12/2026: more motion, a little disorientation) ----------
// The whole system (body, orbits, rocks, probe) turns, at a speed of its own in each zone, and travels from left to right across
// each zone; after a zone portal it glides back to the left. A function of the level time only: every attempt is the same.
const CAM_SPIN = {lune: .06, ceinture: .16, nebuleuse: -.28, soleil: .4, mars: .1, phobos: -.22, tempete: .32, couronne: .3, eruption: -.42, vent: .55};   // rad/s, sign = direction
const CAM_BACK = 1.2;                                                         // s to glide back after a zone portal
function camAt(v, t){
  const zt = [0, ...v.tl.zoneT, v.tl.dur], zs = v.L.zones; let rot = 0, i = 0;
  for (; i < zs.length; i++){ rot += (CAM_SPIN[zs[i]] || 0)*(Math.min(t, zt[i + 1]) - zt[i]); if (t < zt[i + 1]) break; }
  i = Math.min(i, zs.length - 1);
  if (t > v.tl.dur) rot += (CAM_SPIN[zs[i]] || 0)*(t - v.tl.dur);
  const a = zt[i], b = zt[i + 1], k = Math.max(0, Math.min(1, (t - a)/(b - a)));
  let x = -1 + 2*k;                                                           // -1 = left, 1 = right
  if (i > 0 && t - a < CAM_BACK){ const e = (t - a)/CAM_BACK; x = 1 + (x - 1)*e*e*(3 - 2*e); }
  return {rot, x};
}
// Room left on each side of the outer orbit (levels draw it a little smaller: js/03-world.js).
const camRoom = () => Math.max(0, Math.min(W/2 - lanes[1] - 24*unit, 70*unit));

// ---------- a level run ----------
// S.lvl = {L, tl, train, t (level time, s), wait, dead, boom, base (audio time of t = 0, or null), got (comets, this attempt), zone, prop, held, …}
function levelStart(id, train = false){
  const L = LEVELS_OK.find(x => x.id === id); if (!L) return;
  clearEvent(); $('tuto').hidden = true; audio(); testRun = null;
  S = fresh(); mode = 'play';
  S.lvl = {L, tl: levelTimeline(L), train, cps: [], reached: [], attempts: 0, tries: 1, held: false, drift: [], far: [], beat: 0, seekT: null, seeked: false};
  resize();                                                                   // after S.lvl: the orbits leave room to travel
  ui.show(null); ui.hud(true); document.body.classList.add('inlvl');
  $('hint').hidden = true; $('testTag').hidden = true; $('mHud').hidden = true;
  $('lvlBar').hidden = false; $('lvlBar').classList.toggle('seek', train); $('lvlFlags').hidden = !train; rateSet(lvlRate);
  $('lvlFill').style.background = train ? '#5BE38A' : LVL_DIFF[L.diff].col;
  const best = train ? lvlRec(id).p : lvlRec(id).b;
  $('lvlBest').style.left = best + '%'; $('lvlBest').hidden = !best;
  for (const e of $('lvlBar').querySelectorAll('em')) e.remove();             // a mark for each zone on the bar
  S.lvl.tl.zoneT.forEach((t, i) => { const e = document.createElement('em'); e.style.left = (t/S.lvl.tl.dur*100) + '%'; e.style.background = ZONES[L.zones[i + 1]].acc; $('lvlFill').parentNode.appendChild(e); });
  S.lvl.autoT = train ? levelAutoBeacons(S.lvl.tl) : [];
  levelRetry(0, 1);
}
// Automatic beacons in training (owner, 20/12/2026: « des balises automatiques toutes les 3 s à peu près, pas sur des obstacles »):
// once 3 s of level time have passed since the last point, a beacon is set on the first step of the grid where the probe can start
// again without being on an obstacle: on the orbit that stays free the longest, nothing hits it from a little before to 1.2 s after
// (in a dense passage, after 3.5 s without a beacon: 0.8 s; after 4 s: 0.45 s). Chasers and meteors aim at the probe: nothing during
// their whole approach. Never in the Onde (walls everywhere), never near a portal or a flip. In Propulsion the probe starts again
// finger lifted, on the inner orbit.
const AUTO_BEFORE = .25, AUTO_RULES = [[3, 1.2], [3.5, .8], [4, .45]];      // [s since the last point, free time needed on the orbit]
function levelAutoBeacons(tl){
  const marks = [...tl.flips, ...tl.zoneT, ...tl.propT, ...tl.ondeT, ...tl.portals.filter(m => '+-'.includes(m.ch)).map(m => m.t)];
  const freeFor = (t, lane) => {                                // s before something hits this orbit (0 = something just hit it)
    let f = 9;
    for (const it of tl.items){
      if (it.comet || it.wall !== undefined || it.t <= t - AUTO_BEFORE) continue;
      if (it.chase || it.aim) f = Math.min(f, Math.max(0, it.t - t - (it.chase ? CHASE_FROM + .3 : 1.4) + 1.2)); // their approach counts
      else if (it.lane === lane) f = Math.min(f, Math.max(0, it.t - t - (it.fx === 'flare' ? .4 : 0)));
    }
    return f;
  };
  const out = [];
  for (let k = 0; k < tl.T.length; k++){
    const t = tl.T[k];
    if (t < 1.5 || t > tl.dur - 2 || countUpTo(tl.ondeT, t) % 2 === 1 || marks.some(m => Math.abs(m - t) < .8)) continue;
    const f = [freeFor(t, 0), countUpTo(tl.propT, t) % 2 === 1 ? 0 : freeFor(t, 1)];
    const lane = f[1] > f[0] ? 1 : 0;
    if (f[lane] >= AUTO_RULES[AUTO_RULES.length - 1][1]) out.push({t, lane, free: f[lane]});
  }
  return out;
}
// Where training starts again after a crash (owner, 18/12/2026: « réapparaître au moment où on le met »): once the player has set
// a point (a flag, or a moment chosen on the bar), only the player's points count, the latest one; otherwise the grid's checkpoints.
function levelRespawn(v){
  const mine = [...v.cps.map(c => c.t), ...(v.seekT !== null ? [v.seekT] : [])];
  return mine.length ? Math.max(...mine) : Math.max(0, ...v.reached);
}
// (Re)start an attempt at time `from` (0, or null = the respawn point in training).
function levelRetry(from = 0, wait = .35){
  const v = S.lvl, tl = v.tl;
  if (v.train && from === null) from = levelRespawn(v);
  const mine = v.cps.find(c => c.t === from);
  v.t = v.from = from; v.wait = wait; v.dead = 0; v.boom = 0; v.base = null; v.got = []; v.cm = []; v.flipShown = -1; v.zoneK = 9; v.swap = null;
  v.done = new Set([...tl.items, ...tl.portals].filter(it => it.t < from).map(it => it.seed));
  v.zone = zoneAt(v, from); v.prop = propAt(v, from); v.onde = ondeAt(v, from); v.walls = []; v.gates = []; v.fx = []; v.drop = 0; v.floatShown = false; S.vr = 0;
  S.rocks = []; S.gems = []; S.dead = false; S.trail = []; S.t = from;
  const next = tl.items.find(it => !it.comet && it.lane !== undefined && it.t >= from);
  S.lane = v.prop ? (v.held ? 1 : 0) : mine ? mine.lane : from > 0 && next ? 1 - next.lane : 1; S.r = lanes[S.lane];
  if (v.onde){ const w = tl.items.find(it => it.wall !== undefined && it.t >= from); S.r = mine && mine.r !== undefined ? mine.r : w ? wallR(w.wall) : S.r; }
  const p = angleAt(tl, from); S.a = p.a; S.dir = p.dir; S.omega = p.omega;
  v.attempts++; bgCache = null;
  // attempt counter of this visit (owner, 18/12/2026): 1 on entering the level, +1 after each crash, in training too; a jump on the bar is not one
  $('lvlTry').textContent = 'Essai ' + v.tries;
  levelMsg(v.train ? 'Entraînement' + (from > 0 ? ' · ' + Math.floor(from/tl.dur*100) + ' %' : '') : 'Essai ' + v.tries, wait > .5 ? 1.1 : .9);
  levelBar();
}
function levelMsg(text, secs){
  const m = $('lvlMsg'); m.hidden = true; void m.offsetWidth; m.textContent = text; m.hidden = false;
  clearTimeout(levelMsg.timer); levelMsg.timer = setTimeout(() => { m.hidden = true; }, secs*1000);
}
function levelBar(){
  const v = S.lvl, pct = Math.min(100, Math.floor(S.t/v.tl.dur*100));
  if (pct === v.shownPct) return; v.shownPct = pct;
  $('lvlFill').style.width = pct + '%'; $('lvlPct').textContent = pct + ' %';
}
// « Propulsion »: hold = outer orbit, let go = inner orbit. Called by hop() (touch, Space) and on release.
function levelHold(on){
  const v = S.lvl; if (!v) return;
  v.held = on;
  if (v.onde && on && mode === 'play' && !(v.dead > 0) && !(v.wait > 0) && !musHop(true)) tone(520, 700, .08, 'sine', .05);
  if (!v.prop || mode !== 'play' || v.dead > 0) return;
  const lane = on ? 1 : 0; if (S.lane === lane) return;
  S.lane = lane; S.r += (lanes[lane] - S.r)*.4; if (!musHop(lane === 1)) sfx.hop(lane === 1); buzz(6);
}
cv.addEventListener('pointerdown', () => { if (S.lvl) S.lvl.held = true; });
for (const ev of ['pointerup', 'pointercancel', 'blur']) addEventListener(ev, () => { if (S.lvl) levelHold(false); });
addEventListener('keyup', e => { if (S.lvl && (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown')) levelHold(false); });
// Called every frame whatever the mode: keeps the music in step with the level (pause, background, settings).
// Training speed (owner, 18/12/2026): the level runs at `rate` × real time; the music follows (same notes, slower or faster).
const LVL_RATES = [.5, .75, 1, 1.25, 1.5, 2];
let lvlRate = store.get('lvlRate', 1);
const levelRate = () => S.lvl && S.lvl.train ? lvlRate : 1;
function rateSet(r){
  lvlRate = r; store.set('lvlRate', r); $('lvlRate').textContent = '×' + String(r).replace('.', ',');
  if (S.lvl){ S.lvl.base = null; musStop(); }                       // the music starts again at the new speed
}
function levelWatch(dt){
  const v = S.lvl; if (!v) return;
  const running = mode === 'play' && !(v.wait > 0) && !(v.dead > 0);
  if (!running){ if (mus && mode !== 'lvlwin') musStop(); v.base = null; }   // after a win the last notes ring out
  else {
    const a = ac && ac.state === 'running' ? ac : null;
    const r = levelRate();
    if (a && v.base === null){ v.base = a.currentTime + .05 - v.t/r; if (settings.music) musStart(v.L.musique, v.base, v.t/r, r === 1 ? v.tl.T : v.tl.T.map(x => x/r)); }
    if (!a) v.base = null;
    if (mus && !settings.music) musStop();
  }
  // beat: 1 on each beat (2 steps), fading quickly; it makes the body, the orbits and the scenery pulse
  const bt = (stepAt(v.tl.T, S.t)/2) % 1; v.beat = mode === 'play' && !(v.wait > 0) ? Math.exp(-bt*5) : v.beat*.9;
  if (mode !== 'paused') levelDriftUpdate(dt);
  v.drop = Math.max(0, (v.drop || 0) - dt/1.6);
  if (v.swap) v.swap.k += dt;
  if (mode === 'lvlwin'){
    const w = angleAt(v.tl, v.tl.dur);
    v.boom += dt; S.t += dt; S.a += w.dir*w.omega*dt;
    const p = pos(); S.trail.push({x: p.x, y: p.y}); if (S.trail.length > 22) S.trail.shift();
    if (v.boom > .35 && !v.blown){ v.blown = true; levelBlast(); }
    if (v.boom > 2.6 && $('lvlEnd').hidden) levelEndScreen();
  }
}
function levelUpdate(dt){
  const v = S.lvl, tl = v.tl;
  if (v.dead > 0){ v.dead -= dt; if (v.dead <= 0) levelRetry(v.train ? null : 0); return; }
  if (v.wait > 0){ v.wait -= dt; if (!v.onde) S.r += (lanes[S.lane] - S.r)*Math.min(1, dt*40); if (v.wait <= 0 && v.prop) levelHold(v.held); return; }
  // Level clock: the audio clock when it runs (music and rocks stay together even if the display stutters), else the frames.
  const rate = levelRate();
  let t = v.t + dt*rate;
  if (v.base !== null && !v.frameClock){ const at = (ac.currentTime - v.base)*rate; if (Math.abs(at - t) < .25) t = Math.max(v.t, at); else v.base = ac.currentTime - t/rate; }
  // small sub-steps: a slow frame can never jump over a rock
  const n = Math.max(1, Math.ceil((t - v.t)/.02)), from = v.t;
  for (let i = 1; i <= n; i++){
    if (!levelTick(from + (t - from)*i/n, dt/n)) return;
  }
  const p = pos(); S.trail.push({x: p.x, y: p.y}); while (S.trail.length > (v.onde ? 46 : 22)) S.trail.shift();   // a longer trail shows the zigzag
  if (v.prop && !calmFx() && Math.random() < .6) burst(p.x, p.y, Math.random() < .5 ? '#FF5BD8' : '#FFB13B', 1, 50);   // thruster sparks
  levelBar();
  if (v.t >= tl.dur) levelWin();
}
// One sub-step at level time t. Returns false when the probe crashed.
function levelTick(t, dt){
  const v = S.lvl, tl = v.tl;
  if (v.train && !window.__noAutoCp) for (const a of v.autoT){                    // an automatic beacon, passed alive
    if (a.t <= v.t || a.t > t) continue;
    const gap = a.t - Math.max(v.from, ...v.cps.map(c => c.t).filter(c => c <= a.t));
    if (AUTO_RULES.some(([g, f]) => gap >= g && a.free >= f)) v.cps.push({t: a.t, lane: a.lane, auto: true});
  }
  v.t = S.t = t;
  const p0 = angleAt(tl, t); S.a = p0.a; S.omega = p0.omega;
  if (p0.dir !== S.dir){ S.dir = p0.dir; S.shake = calmFx() ? 0 : .35; tone(300, 900, .25, 'sine', .1); }
  const nf = tl.flips.find(f => f > t - .05 && f - t < 1.1);   // warning before a flip
  if (nf !== undefined && v.flipShown !== nf){
    v.flipShown = nf;
    const first = !tl.flips.some(f => f < nf && nf - f < 1.6), dbl = tl.flips.some(f => f > nf && f - nf < 1.6);
    if (first){ banner(dbl ? 'Double inversion' : 'Inversion', EVENT_COL.flip, 2, Math.min(1.1, nf - t) + (dbl ? .8 : 0)); buzz([20, 40, 20]); }
  }
  for (const c of tl.cps) if (c <= t && !v.reached.includes(c)) v.reached.push(c);
  // portals crossed: zone, controls
  const z = zoneAt(v, t);
  if (z !== v.zone){ v.swap = {from: v.zone, k: 0}; v.zone = z; v.warp = 1.4; bgCache = null; const Z = ZONES[z];
    banner(Z.nom, Z.acc, 1, 1.4); buzz([20, 30, 60]); noise(.9, .18); tone(220, 880, .8, 'sine', .07); }
  const pr = propAt(v, t);
  if (pr !== v.prop){ v.prop = pr; banner(pr ? 'Propulsion · maintenez' : 'Saut · touchez', pr ? '#FF5BD8' : '#19E6D2', 2, 1.4); tone(pr ? 330 : 660, pr ? 660 : 330, .3, 'triangle', .08);
    if (pr) levelHold(v.held); }
  const on = ondeAt(v, t);
  if (on !== v.onde){ v.onde = on; banner(on ? 'Onde · maintenez pour monter' : 'Saut · touchez', on ? '#7CF27C' : '#19E6D2', 2, 1.4); tone(on ? 440 : 660, on ? 880 : 330, .3, 'triangle', .08);
    if (!on){ S.lane = S.r > (lanes[0] + lanes[1])/2 ? 1 : 0; } }
  // a drop: the music bursts, the camera zooms in, a flash (none with « Réduire les effets lumineux »)
  const dr = tl.drops.find(d => d <= t && d > t - dt - 1e-9);
  if (dr !== undefined){ v.drop = 1; v.warp = Math.max(v.warp || 0, 1); buzz([30, 20, 50]); }
  v.float = !!ZONES[v.zone].float && !v.prop && !v.onde;
  if (v.onde){                                                       // « Onde »: climbs while held, comes down when let go, at a steady speed
    const sp = ondeSpan(), lo = lanes[0] - .12*sp, hi = lanes[1] + .12*sp;
    S.r = Math.max(lo, Math.min(hi, S.r + (v.held ? 1 : -1)*ONDE_SPEED*sp*dt)); S.lane = S.r > (lanes[0] + lanes[1])/2 ? 1 : 0; S.vr = 0;
  } else if (v.float){                                                     // no gravity: a soft spring, it drifts and overshoots a little
    if (!v.floatShown){ v.floatShown = true; banner('Apesanteur', '#7FA8FF', 1, 1.4); }
    S.vr = (S.vr || 0) + ((lanes[S.lane] - S.r)*60 - (S.vr || 0)*9)*dt; S.r += S.vr*dt;
  } else { S.vr = 0; if (S.r !== lanes[S.lane]) S.r += (lanes[S.lane] - S.r)*Math.min(1, dt*40); }
  // things appear ahead of the probe
  for (const it of tl.items){
    if (v.done.has(it.seed) || t < it.spawn || t > it.t + .2) continue;
    v.done.add(it.seed);
    if (it.comet){ v.cm.push({...it, born: t, got: false}); continue; }
    if (it.fx){                                                      // meteor or flare: lives in v.fx, hits only at its step
      const rnd = seeded(it.seed), out = it.a + (rnd() - .5)*2.1;      // a meteor comes from outside, up to 60° off the radius
      v.fx.push({...it, lane: it.aim ? S.lane : it.lane, locked: !it.aim, born: t, ux: Math.cos(out), uy: Math.sin(out), hit: false}); continue;
    }
    if (it.wall !== undefined){ v.walls.push({...it, born: t}); continue; }
    if (it.chase){                                                   // chaser: behind the probe, on its orbit
      const rnd = seeded(it.seed), k = 8;
      S.rocks.push({chase: true, lane: S.lane, to: S.lane, rr: S.r, a: S.a - S.dir*chaseGap(it.t - t), lt: it.t, rot: 0, vr: 2.5, born: t, passed: false, locked: false,
        prev: 0, col: '#FF8A3D', shape: Array.from({length: k}, (_, j) => ({a: j/k*TAU, r: .8 + rnd()*.25})), size: 15*unit});
      continue;
    }
    const rnd = seeded(it.seed), k = 7 + (rnd()*4 | 0);
    S.rocks.push({lane: it.jump ? 1 - it.lane : it.lane, to: it.lane, a: it.a, A: it.a, meet: it.a, w: it.w, d: it.dir, jump: it.jump, lt: it.t, rot: rnd()*TAU, vr: (rnd() - .5)*2, born: t, passed: false,
      prev: ahead(it.a), col: ZONES[v.zone].rock, shape: Array.from({length: k}, (_, j) => ({a: j/k*TAU, r: .72 + rnd()*.32})), size: 15*unit});
  }
  for (const g of tl.portals) if (!v.done.has(g.seed) && t >= g.spawn && t < g.t + .3){ v.done.add(g.seed); v.gates.push({...g, born: t}); }
  v.gates = v.gates.filter(g => t < g.t + .5);
  const p = pos();
  for (const o of S.rocks){
    o.rot += o.vr*dt;
    if (o.w) o.a = o.A + o.d*o.w*(o.lt - t);                          // fast rock: comes toward the probe, meets it at its step
    if (o.chase){                                                    // chaser: gains on the probe, meets it at its step
      o.a = S.a - S.dir*(t < o.lt ? chaseGap(o.lt - t) : 3*(o.lt - t));   // after its step it shoots ahead: the orbit is free again quickly
      const boost = t >= o.lt - CHASE_BOOST;
      if (boost && !o.boost){ o.boost = true; tone(330, 660, .2, 'sawtooth', .04); }   // its boost: from now on it follows the probe…
      if (boost && !o.locked && t < o.lt - CHASE_LOCK && o.lane !== S.lane) o.lane = o.to = S.lane;   // …from orbit to orbit
      if (!o.locked && t >= o.lt - CHASE_LOCK){ o.locked = true; tone(880, 440, .25, 'square', .05); buzz(15); }   // …then locks it
      o.rr += (lanes[o.lane] - o.rr)*Math.min(1, dt*(o.boost ? 16 : 8));
    }
    if (o.jump){                                                     // jumping rock: changes orbit 0.75 s before its step
      const k = Math.max(0, Math.min(1, (t - (o.lt - .75))/.22)), e = k*k*(3 - 2*k);
      o.rr = lanes[1 - o.to] + (lanes[o.to] - lanes[1 - o.to])*e; if (k >= .5) o.lane = o.to;
    }
    if (!o.passed && t > o.lt + .25) o.passed = true;
    if (o.passed) continue;
    const op = pos(o.a, o.rr || lanes[o.lane]), fade = Math.min(1, (t - o.born)/.35);
    if (fade > .6 && hypot(op.x - p.x, op.y - p.y) < o.size*.8 + 6*unit){ levelCrash(); return false; }
  }
  S.rocks = S.rocks.filter(o => t < o.lt + .7);
  for (const c of v.cm){
    const cp = pos(c.a, lanes[c.lane]);
    if (!c.got && hypot(cp.x - p.x, cp.y - p.y) < 18*unit){
      c.got = true; v.got.push(c.n); sfx.shard(); buzz(12); burst(cp.x, cp.y, '#8FE9FF', 22, 170);
    }
  }
  v.cm = v.cm.filter(c => !c.got && t < c.t + .3);
  for (const f of v.fx){
    if (f.fx === 'meteor'){
      if (!f.locked){ if (t < f.t - METEOR_LOCK) f.lane = S.lane; else { f.locked = true; tone(990, 520, .2, 'square', .045); buzz(10); } }   // aims at the probe, then locks
      const q = pos(f.a, lanes[f.lane]);
      if (!f.hit && t >= f.t){ f.hit = true; burst(q.x, q.y, '#FFB13B', 24, 220); burst(q.x, q.y, '#FFFFFF', 8, 120); noise(.35, .12); S.shake = calmFx() ? 0 : Math.max(S.shake, .25); }
      if (t > f.t - .05 && t < f.t + .1 && hypot(q.x - p.x, q.y - p.y) < 18*unit){ levelCrash(); return false; }
    } else if (t > f.t - .12 && t < f.t + .2 && S.r < lanes[0] + 16*unit){   // flare: the jet crosses the inner orbit
      let d = Math.abs(((S.a - f.a) % TAU + TAU*1.5) % TAU - Math.PI);
      if (d*S.r < 14*unit){ levelCrash(); return false; }
    }
    if (f.fx === 'flare' && !f.roar && t > f.t - .2){ f.roar = true; noise(.5, .1); tone(160, 60, .5, 'sawtooth', .05); }
  }
  v.fx = v.fx.filter(f => t < f.t + .8);
  for (const w of v.walls) if (!w.crossed && t >= w.t){             // a wall: the probe must go through its gap
    w.crossed = true;
    if (Math.abs(S.r - wallR(w.wall)) > ONDE_HALF*ondeSpan() - 2*unit){ levelCrash(); return false; }
  }
  v.walls = v.walls.filter(w => t < w.t + .6);
  return true;
}
function levelCrash(){
  const v = S.lvl, p = pos(), rec = lvlRec(v.L.id), pct = Math.min(99, Math.floor(v.t/v.tl.dur*100));
  musStop(); sfx.crash(); buzz([40, 30, 60]);
  burst(p.x, p.y, COL.rock, 40, 260); burst(p.x, p.y, COL.ion, 20, 180); S.shake = calmFx() ? 0 : .6; S.dead = true;
  if (v.train){ if (!v.seeked) rec.p = Math.max(rec.p, pct); }   // after a jump on the bar, the training best is not kept
  else { rec.t++; rec.b = Math.max(rec.b, pct); }
  lvlStore(); v.dead = .6; v.tries++; levelMsg(pct + ' %', .6);
}
function levelWin(){
  const v = S.lvl, rec = lvlRec(v.L.id);
  mode = 'lvlwin'; v.boom = 0; v.first = false; levelBar();
  $('banner').hidden = true; $('lvlFlags').hidden = true;
  for (const o of S.rocks){ const q = pos(o.a, lanes[o.lane]); burst(q.x, q.y, o.col || COL.rock, 6, 90); }
  S.rocks = []; v.cm = []; v.gates = []; v.fx = []; v.walls = [];
  if (v.train){ if (!v.seeked) rec.p = 100; }
  else {
    rec.t++; rec.b = 100;
    if (!rec.d){ rec.d = true; rec.f = rec.t; v.first = true; }
    for (const n of v.got) rec.c[n] = 1;
  }
  lvlStore();
  if (!v.train && typeof track === 'function') track('view', {s: 'niveau', id: v.L.id, pct: 100, essais: rec.t, fini: true});
}
// The central body explodes (owner's wish, 16/12/2026): flash, shock wave, debris. Softer with « Réduire les effets lumineux ».
function levelBlast(){
  const calm = calmFx(), Z = ZONES[S.lvl.zone];
  burst(cx, cy, '#FFFFFF', calm ? 25 : 70, 320); burst(cx, cy, Z.acc, calm ? 15 : 45, 200); burst(cx, cy, COL.shard, calm ? 8 : 30, 420);
  S.shake = calm ? 0 : 1;
  noise(1.4, .4); tone(110, 28, 1.3, 'sawtooth', .12); tone(70, 25, 1.6, 'sine', .3);
  [784, 988, 1175, 1568].forEach((f, i) => tone(f, f, .7, 'sine', .04, .45 + i*.09));
  buzz([80, 40, 120]);
}

// ---------- drawing hooks for draw() (js/11-game.js) ----------
let homePage = store.get('homePage', 0);
function levelBg(){ return S.lvl ? ZONES[S.lvl.zone].bg : mode === 'menu' && homePage === 1 ? ZONES.lune.bg : null; }
function levelPlanet(){ return S.lvl ? false : mode === 'menu' && homePage === 1 ? bodySprite('moon') : null; }   // in a level the body is drawn by levelDrawBack
// Scenery: far stars streaking down (longer streaks when the probe goes faster or crosses a zone portal), then the zone's objects.
function levelDriftUpdate(dt){
  const v = S.lvl, Z = ZONES[v.zone], D = DRIFT[Z.drift];
  v.warp = Math.max(0, (v.warp || 0) - dt);
  const speed = (S.omega/v.tl.base)*(1 + 5*Math.min(1, v.warp))*(mode === 'play' && !(v.wait > 0) && !(v.dead > 0) || mode === 'lvlwin' ? 1 : .15);
  v.speed = speed;
  if (!v.far.length) v.far = Array.from({length: 45}, () => ({x: Math.random(), y: Math.random(), d: .3 + Math.random()*1.2}));
  // the system travels to the right: the scenery streams to the left
  for (const s of v.far){ s.x -= s.d*speed*dt*.18*H/W; if (s.x < -.05){ s.x += 1.1; s.y = Math.random(); } }
  if (!v.filled){ v.filled = true; for (let i = 0; i < D.rate*8; i++){ const o = D.make(); o.zone = v.zone; o.x = Math.random()*W; o.y = Math.random()*H; v.drift.push(o); } }
  v.emit = (v.emit || 0) + D.rate*dt*Math.min(3, speed)*W/H;
  while (v.emit >= 1){ v.emit--; const o = D.make(); o.zone = v.zone; o.x = W + o.s*2; o.y = Math.random()*H; v.drift.push(o); }
  for (const o of v.drift){ o.x -= o.d*speed*70*unit*dt; if (o.vr) o.rot += o.vr*dt; }
  v.drift = v.drift.filter(o => o.x > -o.s*2);
  if (v.drift.length > 80) v.drift.splice(0, v.drift.length - 80);
}
function levelDrawBack(now){
  const v = S.lvl, Z = ZONES[v.zone], calm = calmFx();
  if (v.swap && v.swap.k < 1.2){                                    // the previous zone's colours fade out
    ctx.globalAlpha = 1 - v.swap.k/1.2; ctx.fillStyle = ZONES[v.swap.from].bg[1]; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = '#E8ECFF'; ctx.lineCap = 'round';
  for (const s of v.far){                                           // far stars, streaking with the speed
    const x = s.x*W, y = s.y*H, len = Math.min(60, 1 + s.d*(v.speed < 1.6 ? v.speed*2 : v.speed*(calm ? 2 : 7)));
    ctx.globalAlpha = .25 + .35*s.d/1.5; ctx.lineWidth = s.d*1.2; ctx.beginPath(); ctx.moveTo(x + len, y); ctx.lineTo(x, y); ctx.stroke();
  }
  ctx.lineCap = 'butt';
  for (const o of v.drift){
    const sp = driftSprite(o), k = o.s/(sp.half*.6);
    ctx.globalAlpha = (o.k === 'cloud' ? .9 : o.k === 'ember' ? .5 + .5*v.beat : .5)*(o.zone === v.zone ? 1 : .6);   // scenery stays discreet: the rocks must read first
    if (o.rot){ ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.rot); ctx.drawImage(sp.img, -sp.half*k, -sp.half*k, sp.half*2*k, sp.half*2*k); ctx.restore(); }
    else ctx.drawImage(sp.img, o.x - sp.half*k, o.y - sp.half*k, sp.half*2*k, sp.half*2*k);
  }
  ctx.globalAlpha = 1;
  // camera: everything drawn from here on (body, orbits, rocks, probe, particles) turns and travels; draw() restores it
  // the whole screen beats with the music, harder just after a drop
  const inDrop = v.drop > 0, pulse0 = v.beat*(calm ? .02 : inDrop ? .05 + .1*v.drop : .035);
  if (pulse0 > .002){ ctx.globalAlpha = pulse0; ctx.fillStyle = Z.acc; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  if (!calm && v.drop > .8){ ctx.globalAlpha = (v.drop - .8)/.2*.45; ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  const cam = camAt(v, S.t), calmK = calm ? .25 : 1, zoom = 1 + (calm ? .03 : .1)*v.drop*v.drop + (calm ? 0 : .012*v.beat); v.cam = cam;
  ctx.translate(cx + cam.x*camRoom()*(calm ? .5 : 1), cy); ctx.rotate(cam.rot*calmK); ctx.scale(zoom, zoom); ctx.translate(-cx, -cy);
  // the central body: it pulses with the beat; at a zone portal the old one shrinks away and the new one grows in
  if (v.boom > .35) return;
  const pulse = 1 + (calm ? .01 : .045)*v.beat;
  if (v.swap && v.swap.k < .6){ const k = v.swap.k/.6; ctx.globalAlpha = 1 - k; blit(bodySprite(ZONES[v.swap.from].body), cx, cy, 1 - .6*k); ctx.globalAlpha = 1; }
  const grow = v.swap ? Math.min(1, Math.max(0, (v.swap.k - .2)/.6)) : 1, g2 = grow < 1 ? (1 - Math.pow(1 - grow, 3))*(1 + .15*Math.sin(grow*Math.PI)) : 1;
  if (g2 > 0) blit(bodySprite(Z.body), cx, cy, pulse*g2);
  if (Z.body === 'pulsar' && g2 > 0){                               // the pulsar's two beams turn
    const a = now/900, L = Math.max(W, H);
    ctx.strokeStyle = '#F2D6FF'; ctx.lineCap = 'round';
    for (const [w, al] of [[10, .08], [4, .18]]){ ctx.lineWidth = w*unit; ctx.globalAlpha = al*g2*(calm ? .5 : 1);
      ctx.beginPath(); ctx.moveTo(cx - Math.cos(a)*L, cy - Math.sin(a)*L); ctx.lineTo(cx + Math.cos(a)*L, cy + Math.sin(a)*L); ctx.stroke(); }
    ctx.globalAlpha = 1; ctx.lineCap = 'butt';
  }
}
function levelDraw(now){
  const v = S.lvl; if (!v) return;
  const calm = calmFx(), Z = ZONES[v.zone];
  if (mode === 'play' && !(v.wait > 0)){                            // the orbits light up with the beat, in the zone's colour
    ctx.strokeStyle = Z.acc;
    for (let i = 0; i < 2; i++){ ctx.globalAlpha = (calm ? .06 : .1) + (calm ? .05 : .22)*v.beat*(v.prop && i === 1 ? 1.4 : 1); ctx.lineWidth = (1.5 + 2*v.beat)*unit;
      ctx.beginPath(); ctx.arc(cx, cy, lanes[i], 0, TAU); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  for (const g of v.gates){                                         // portals: a gate across both orbits
    const f = Math.min(1, (S.t - g.born)/.4)*(S.t > g.t ? Math.max(0, 1 - (S.t - g.t)/.5) : 1), r0 = lanes[0] - 16*unit, r1 = lanes[1] + 16*unit;
    const col = g.ch === 'z' ? ZONES[v.L.zones[countUpTo(v.tl.zoneT, g.t)]].acc : g.ch === 'p' ? (propAt(v, g.t) ? '#FF5BD8' : '#19E6D2') : g.ch === 'o' ? (ondeAt(v, g.t) ? '#7CF27C' : '#19E6D2') : '#FFD66B';
    const c = Math.cos(g.a), s = Math.sin(g.a), wob = calm ? 0 : 3*Math.sin(now/120);
    ctx.strokeStyle = col; ctx.lineCap = 'round';
    for (const [w, al] of [[12, .18], [5, .5], [2, 1]]){ ctx.globalAlpha = al*f; ctx.lineWidth = (w + (w > 2 ? wob : 0))*unit;
      ctx.beginPath(); ctx.moveTo(cx + c*r0, cy + s*r0); ctx.lineTo(cx + c*r1, cy + s*r1); ctx.stroke(); }
    ctx.globalAlpha = f; ctx.fillStyle = col; ctx.font = `800 ${Math.round(12*unit)}px Unbounded, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(g.ch === '+' ? '»' : g.ch === '-' ? '«' : g.ch === 'p' ? (propAt(v, g.t) ? '▲' : '●') : g.ch === 'o' ? (ondeAt(v, g.t) ? '∿' : '●') : '✦', cx + c*(r1 + 12*unit), cy + s*(r1 + 12*unit));
    ctx.globalAlpha = 1; ctx.lineCap = 'butt';
  }
  if (v.walls.length){                                              // « Onde »: walls of small rocks, and the tunnel's edges from gap to gap
    const sp = ondeSpan(), half = ONDE_HALF*sp, r0 = lanes[0] - .35*sp, r1 = lanes[1] + .35*sp, Z = ZONES[v.zone], st = 13*unit;
    const pebble = glowSprite(`pebble|${Z.rock}|${unit.toFixed(3)}`, 9*unit, g => { haloPaint(g, 4.5*unit, '255,77,109', .25, 1.9); g.fillStyle = '#4B1B3A'; g.strokeStyle = Z.rock; g.lineWidth = 1.6*unit;
      g.beginPath(); for (let j = 0; j < 7; j++){ const a = j/7*TAU, rr = 4.8*unit*(.8 + .2*((j*37) % 5)/4); j ? g.lineTo(Math.cos(a)*rr, Math.sin(a)*rr) : g.moveTo(Math.cos(a)*rr, Math.sin(a)*rr); } g.closePath(); g.fill(); g.stroke(); });
    const ws = v.walls.slice().sort((a, b) => a.t - b.t);
    ctx.strokeStyle = '#7CF27C'; ctx.lineWidth = 1.5*unit;
    for (const sgn of [-1, 1]){ ctx.globalAlpha = .45; ctx.beginPath();                 // follows the orbit's curve from one wall to the next
      ws.forEach((w, i) => { const q = pos(w.a, wallR(w.wall) + sgn*half); if (!i){ ctx.moveTo(q.x, q.y); return; }
        const u = ws[i - 1]; for (let k = 1; k <= 6; k++){ const f = k/6, e = pos(u.a + (w.a - u.a)*f, wallR(u.wall + (w.wall - u.wall)*f) + sgn*half); ctx.lineTo(e.x, e.y); } });
      ctx.stroke(); }
    ctx.globalAlpha = 1;
    for (const w of ws){
      const f = Math.min(1, (S.t - w.born)/.3)*(S.t > w.t ? Math.max(0, 1 - (S.t - w.t)/.6) : 1), c0 = wallR(w.wall);
      ctx.globalAlpha = f;
      for (let r = r0; r <= r1; r += st) if (Math.abs(r - c0) > half + 2*unit) blit(pebble, cx + Math.cos(w.a)*r, cy + Math.sin(w.a)*r, 1);
    }
    ctx.globalAlpha = 1;
  }
  for (const o of S.rocks) if (o.chase && !o.passed){               // chaser: a ring that pulses faster as it closes in, solid once locked
    const q = pos(o.a, o.rr), k = Math.max(0, o.lt - S.t);
    ctx.strokeStyle = o.col; ctx.lineWidth = (o.locked ? 2.5 : 1.5)*unit; ctx.globalAlpha = o.locked ? .9 : .4 + .3*Math.sin(now/(60 + 80*k));
    if (!o.locked) ctx.setLineDash([4*unit, 4*unit]);
    ctx.beginPath(); ctx.arc(q.x, q.y, o.size*(1.15 + (calm ? 0 : .12*Math.sin(now/90))), 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  for (const f of v.fx){
    const k = S.t - f.t;                                             // < 0 before its step
    if (f.fx === 'meteor'){
      const q = pos(f.a, lanes[f.lane]);
      if (k < .3){                                                   // the target where it will crash
        ctx.strokeStyle = '#FFB13B'; ctx.lineWidth = 2.2*unit; ctx.globalAlpha = Math.min(1, (S.t - f.born)/.3)*(.6 + .4*Math.sin(now/70))*(k > 0 ? 1 - k/.3 : 1);
        const r = 16*unit*(1 + Math.max(0, -k)*.6);
        if (!f.locked) ctx.setLineDash([4*unit, 4*unit]);                  // dashed while it still follows the probe, solid once locked
        ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        for (let j = 0; j < 4; j++){ const a = j*Math.PI/2; ctx.beginPath(); ctx.moveTo(q.x + Math.cos(a)*r*.6, q.y + Math.sin(a)*r*.6); ctx.lineTo(q.x + Math.cos(a)*r*1.3, q.y + Math.sin(a)*r*1.3); ctx.stroke(); }
        ctx.globalAlpha = 1;
      }
      if (k < 0 && k > -.8){                                         // the meteor itself: a burning streak
        const D = Math.max(W, H)*.9*(-k/.8), hx = q.x + f.ux*D, hy = q.y + f.uy*D, L = 70*unit;
        ctx.lineCap = 'round';
        for (const [w, al, col] of [[10, .15, '#FF6B2B'], [5, .45, '#FFB13B'], [2, .9, '#FFF2C8']]){ ctx.globalAlpha = al; ctx.strokeStyle = col; ctx.lineWidth = w*unit;
          ctx.beginPath(); ctx.moveTo(hx + f.ux*L, hy + f.uy*L); ctx.lineTo(hx, hy); ctx.stroke(); }
        ctx.globalAlpha = 1; ctx.lineCap = 'butt';
        blit(glowSprite(`meteor|${unit.toFixed(3)}`, 26*unit, g => { haloPaint(g, 7*unit, '255,177,59', .6, 3); g.fillStyle = '#FFF6DC'; g.beginPath(); g.arc(0, 0, 6*unit, 0, TAU); g.fill(); }), hx, hy, 1);
      }
      if (k > 0 && k < .8){ ctx.globalAlpha = (1 - k/.8)*.6; ctx.strokeStyle = '#FFB13B'; ctx.lineWidth = 3*unit; ctx.beginPath(); ctx.arc(q.x, q.y, (10 + k*60)*unit, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
    } else {                                                         // flare: a hole opens in the inner orbit, then the Sun's fire bursts through it
      const c = Math.cos(f.a), sn = Math.sin(f.a), r0 = R0*.9, r1 = lanes[0] + 16*unit, half = .2;
      ctx.globalAlpha = Math.min(1, (S.t - f.born)/.3)*(k > .3 ? Math.max(0, 1 - (k - .3)/.5) : 1);
      ctx.strokeStyle = ZONES[v.zone].bg[1]; ctx.lineWidth = 6*unit;                 // the hole
      ctx.beginPath(); ctx.arc(cx, cy, lanes[0], f.a - half, f.a + half); ctx.stroke();
      ctx.fillStyle = '#FF6B2B';
      for (const e of [-half, half]){ ctx.beginPath(); ctx.arc(cx + Math.cos(f.a + e)*lanes[0], cy + Math.sin(f.a + e)*lanes[0], 3.5*unit, 0, TAU); ctx.fill(); }
      if (k < -.2){                                                  // warning: a dotted ray
        const al = ctx.globalAlpha*(.65 + .35*Math.sin(now/(calm ? 160 : 55)));
        ctx.globalAlpha = al*.25; ctx.strokeStyle = '#FF6B2B'; ctx.lineWidth = 12*unit; ctx.lineCap = 'round';   // a glow where it will burst out
        ctx.beginPath(); ctx.moveTo(cx + c*r0, cy + sn*r0); ctx.lineTo(cx + c*(r0 + 10*unit), cy + sn*(r0 + 10*unit)); ctx.stroke(); ctx.lineCap = 'butt';
        ctx.globalAlpha = al; ctx.strokeStyle = '#FFB13B'; ctx.lineWidth = 2.5*unit; ctx.setLineDash([4*unit, 5*unit]);
        ctx.beginPath(); ctx.moveTo(cx + c*r0, cy + sn*r0); ctx.lineTo(cx + c*r1, cy + sn*r1); ctx.stroke(); ctx.setLineDash([]);
      } else if (k < .3){                                            // the jet
        const len = r0 + (r1 - r0)*Math.min(1, (k + .2)/.08)*(1 + (calm ? 0 : .06*Math.sin(now/25))); ctx.lineCap = 'round';
        for (const [w, al, col] of [[22, .2, '#FF4D1A'], [12, .5, '#FF9A2B'], [5, .95, '#FFF2C8']]){ ctx.globalAlpha = al*(k > .2 ? 1 - (k - .2)/.1 : 1); ctx.strokeStyle = col; ctx.lineWidth = w*unit;
          ctx.beginPath(); ctx.moveTo(cx + c*r0, cy + sn*r0); ctx.lineTo(cx + c*len, cy + sn*len); ctx.stroke(); }
        ctx.lineCap = 'butt';
      }
      ctx.globalAlpha = 1;
    }
  }
  for (const o of S.rocks) if (o.jump && o.rr === undefined || o.jump && o.lane !== o.to){   // where a jumping rock will land
    const q = pos(o.a, lanes[o.to]); ctx.strokeStyle = o.col; ctx.globalAlpha = .35 + .25*Math.sin(now/90); ctx.lineWidth = 1.5*unit; ctx.setLineDash([3*unit, 4*unit]);
    ctx.beginPath(); ctx.arc(q.x, q.y, o.size*.8, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }
  for (const c of v.cm){                           // comets: an icy head, its tail pointing away from the planet
    const p = pos(c.a, lanes[c.lane]), f = Math.min(1, (S.t - c.born)/.4), dx = Math.cos(c.a), dy = Math.sin(c.a);
    for (let i = 4; i >= 1; i--){ ctx.globalAlpha = f*(.5 - i*.1); ctx.fillStyle = '#8FE9FF'; ctx.beginPath(); ctx.arc(p.x + dx*i*6*unit, p.y + dy*i*6*unit, (6 - i)*unit, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
    const head = glowSprite(`comet|${unit.toFixed(3)}`, 7*unit + 14*unit*1.5/DPR + 1, g => {
      g.shadowColor = '#8FE9FF'; g.shadowBlur = 14*unit; g.fillStyle = '#F2FDFF'; g.beginPath(); g.arc(0, 0, 6*unit, 0, TAU); g.fill();
    });
    blit(head, p.x, p.y, f*(1 + (calm ? 0 : .08*Math.sin(now/160))));
  }
  if (v.train && mode === 'play'){                 // checkpoints: ours (small marks across the orbits), the player's (green)
    const mark = (t, col, lane) => { const a = angleAt(v.tl, t).a, r0 = lane === undefined ? lanes[0] - 8*unit : lanes[lane] - 9*unit, r1 = lane === undefined ? lanes[1] + 8*unit : lanes[lane] + 9*unit;
      ctx.strokeStyle = col; ctx.lineWidth = 2.5*unit; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a)*r0, cy + Math.sin(a)*r0); ctx.lineTo(cx + Math.cos(a)*r1, cy + Math.sin(a)*r1); ctx.stroke(); };
    const lap = TAU/S.omega;
    for (const t of v.tl.cps) if (Math.abs(t - S.t) < lap*.45) mark(t, 'rgba(191,243,255,.35)');
    for (const c of v.cps) if (Math.abs(c.t - S.t) < lap*.45) mark(c.t, c.auto ? 'rgba(91,227,138,.55)' : '#5BE38A', c.lane);
  }
  if (v.boom > 0){
    const k = v.boom;
    if (k < .35){                                   // the body swells and turns white
      ctx.globalAlpha = k/.35*.85; ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(cx, cy, R0*(1 + k*.7), 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    } else {
      const q = k - .35;
      for (const [sp, w, col] of [[1, 5, '#FFFFFF'], [.62, 3, Z.acc]]){   // shock waves
        const a = Math.max(0, 1 - q*sp*.75); if (a <= 0) continue;
        ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = w*unit*a + .5;
        ctx.beginPath(); ctx.arc(cx, cy, R0 + q*sp*Math.max(W, H)*.55, 0, TAU); ctx.stroke();
      }
      if (!calm && q < .4){ ctx.globalAlpha = (1 - q/.4)*.55; ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-W, -H, W*3, H*3); }   // flash (larger: the camera may have turned) (none in reduced effects)
      ctx.globalAlpha = 1;
    }
  }
}

// ---------- end of a level ----------
function levelEndScreen(){
  const v = S.lvl, L = v.L, rec = lvlRec(L.id), w = WORLDS.find(x => x.n === L.monde);
  const inWorld = LEVELS.filter(x => x.monde === L.monde), doneN = inWorld.filter(x => lvlSave[x.id] && lvlSave[x.id].d).length;
  $('leEye').textContent = 'Multivers · ' + w.nom;
  $('leTitle').textContent = v.train ? 'Entraînement terminé' : 'Niveau terminé';
  $('leTries').textContent = v.train ? '—' : String(rec.t);
  $('leComets').innerHTML = [0, 1, 2].map(n => `<i class="${v.got.includes(n) ? 'now' : rec.c[n] ? 'had' : ''}" aria-hidden="true"></i>`).join('');
  $('leComets').setAttribute('aria-label', `${v.got.length} comète${v.got.length > 1 ? 's' : ''} sur 3 dans cet essai`);
  $('leReward').textContent = v.train ? 'L’entraînement ne valide pas le niveau : réussissez-le d’une traite.'
    : (v.first ? 'Niveau réussi pour la première fois. ' : '') + `${w.nom} : ${doneN} / ${inWorld.length} niveaux. Terminez-les tous pour gagner le skin ${w.skin.name}.`;
  $('lvlBar').hidden = true; ui.hud(false); ui.show('lvlEnd');
}
function levelQuit(){
  const v = S.lvl;
  if (v && mode !== 'lvlwin' && !v.train && v.attempts && typeof track === 'function')
    track('view', {s: 'niveau', id: v.L.id, pct: lvlRec(v.L.id).b, essais: lvlRec(v.L.id).t, fini: false});
  musStop(); clearEvent(); clearTimeout(levelMsg.timer);
  for (const id of ['lvlBar', 'lvlFlags', 'lvlMsg']) $(id).hidden = true;
  document.body.classList.remove('inlvl');
  mode = 'menu'; S = fresh(); resize(); ui.hud(false); ui.show('menu'); homeShow(1); ui.stats();
}

// ---------- training: move through the level with the progress bar (owner, 17/12/2026; training only since 18/12/2026) ----------
// Touch or drag the bar (or ← → on a keyboard) to jump to any moment: it becomes the respawn point (flags placed after it are removed)
// until the player places a new flag. The training best % is no longer kept for this session. In a real attempt the bar is display only.
// levelSeek itself works in any mode: the tests use it to put a run at a given moment.
function levelSeek(t){
  const v = S.lvl; if (!v || mode !== 'play') return;
  t = v.tl.T[Math.max(0, Math.min(v.tl.T.length - 8, Math.round(stepAt(v.tl.T, t))))];     // on a step of the grid
  if (t === v.seekT && v.wait > 0) return;
  if (v.train){ v.seekT = t; v.seeked = true; v.cps = v.cps.filter(c => c.t <= t); }
  musStop(); levelRetry(t, .6);
}
{
  const track = $('lvlBar').querySelector('.lvltrack');
  const at = e => { const r = track.getBoundingClientRect(); return (e.clientX - r.left)/r.width*S.lvl.tl.dur; };
  track.addEventListener('pointerdown', e => { if (!S.lvl || !S.lvl.train) return; e.stopPropagation(); e.preventDefault(); try { track.setPointerCapture(e.pointerId); } catch(_){} levelSeek(at(e)); });
  track.addEventListener('pointermove', e => { if (S.lvl && S.lvl.train && track.hasPointerCapture && track.hasPointerCapture(e.pointerId)) levelSeek(at(e)); });
}

// ---------- training: the player's own checkpoints (flag button / C, remove the last one / X) ----------
function flagPut(){
  const v = S.lvl; if (!v || !v.train || mode !== 'play' || v.dead > 0 || v.wait > 0) return;
  v.cps.push({t: v.t, lane: S.lane, r: v.onde ? S.r : undefined}); sfx.ui(); levelMsg('Point de reprise', .7);
}
function flagDrop(){
  const v = S.lvl; if (!v || !v.train || !v.cps.length) return;
  v.cps.pop(); sfx.ui(); levelMsg('Point retiré', .7);
}
function rateNext(){ if (!S.lvl || !S.lvl.train) return; rateSet(LVL_RATES[(LVL_RATES.indexOf(lvlRate) + 1) % LVL_RATES.length] || 1); sfx.ui(); levelMsg('Vitesse ' + $('lvlRate').textContent, .7); }
for (const [id, fn] of [['flagPut', flagPut], ['flagDrop', flagDrop], ['lvlRate', rateNext]]){
  $(id).addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); fn(); });   // never a hop
  $(id).addEventListener('click', e => { if (e.detail === 0) fn(); });                              // keyboard
}

// ---------- home: two screens, endless and Multivers (swipe on the ORBITE title, or arrows / dots) ----------
function homeShow(n){
  homePage = n; store.set('homePage', n);
  $('home1').hidden = n !== 0; $('home2').hidden = n !== 1;
  $('pgDots').dataset.p = n; $('pgPrev').disabled = n === 0; $('pgNext').disabled = n === 1;
  for (const [i, b] of [...$('pgDots').children].entries()) b.setAttribute('aria-pressed', String(i === n));
  bgCache = null;                                  // the background follows the screen
  if (n === 1) multiversRender();
}
function multiversRender(){
  const box = $('mvLevels'); box.textContent = '';
  const w = WORLDS[0], lv = LEVELS.filter(x => x.monde === w.n);
  $('mvWorld').textContent = `Monde ${w.n} · ${w.nom}`;
  const doneN = lv.filter(x => lvlSave[x.id] && lvlSave[x.id].d).length, comets = lv.reduce((s, x) => s + (lvlSave[x.id] ? lvlSave[x.id].c.filter(Boolean).length : 0), 0);
  $('mvSkin').textContent = '';
  for (const txt of [`${w.skin.name} : ${doneN} / ${lv.length} niveaux`, `${w.gold.name} : ${comets} / ${lv.length*3} comètes`]){
    const sp = document.createElement('span'); sp.textContent = txt; $('mvSkin').appendChild(sp);
  }
  lv.forEach((L, i) => {
    const d = LVL_DIFF[L.diff], row = document.createElement('div'); row.className = 'lvrow' + (L.soon ? ' soon' : '');
    row.style.setProperty('--dc', d.col);
    if (L.soon){ row.innerHTML = `<span class="lvn">${i + 1}</span><div><b>Bientôt</b><small>${d.name}</small></div><span class="lock" aria-hidden="true">🔒</span>`; box.appendChild(row); return; }
    const r = lvlRec(L.id), c = r.c.map(x => `<i class="${x ? 'had' : ''}"></i>`).join('');
    row.innerHTML = `<span class="lvn">${i + 1}</span><div><b></b><small>${d.name} · ${r.d ? 'réussi' : 'meilleur ' + r.b + ' %'} · ${r.t} essai${r.t > 1 ? 's' : ''}</small>
      <span class="lvbar"><i style="width:${r.b}%"></i></span><span class="lvbar tr"><i style="width:${r.p}%"></i></span></div>
      <span class="cmt" aria-label="${r.c.filter(Boolean).length} comètes sur 3">${c}</span>
      <div class="lvbtns"><button class="cta" data-go="${L.id}">JOUER</button><button class="cta ghost" data-train="${L.id}">ENTRAÎNEMENT</button></div>`;
    row.querySelector('b').textContent = L.nom;
    box.appendChild(row);
  });
  drawSkinPreview($('mvSkinCv'), w.skin); drawSkinPreview($('mvGoldCv'), w.gold);
}
function drawSkinPreview(c, sk){
  const d = Math.min(window.devicePixelRatio || 1, 2), s = 56; c.width = s*d; c.height = s*d;
  const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, s, s);
  const trail = Array.from({length: 14}, (_, i) => { const a = Math.PI*.95 + i*.11; return {x: s/2 + Math.cos(a)*20, y: s/2 + 6 + Math.sin(a)*20}; });
  const last = trail[trail.length - 1]; drawProbe(g, last.x, last.y, trail, sk, 0, .8);
}
$('mvLevels').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; sfx.go();
  if (b.dataset.go) levelStart(b.dataset.go); else if (b.dataset.train) levelStart(b.dataset.train, true);
});
$('pgPrev').addEventListener('click', () => { sfx.ui(); homeShow(0); });
$('pgNext').addEventListener('click', () => { sfx.ui(); homeShow(1); });
[...$('pgDots').children].forEach((b, i) => b.addEventListener('click', () => { sfx.ui(); homeShow(i); }));
{ let x0 = null;                                   // swipe on the title, either way, switches the screen
  $('title').addEventListener('pointerdown', e => { x0 = e.clientX; });
  addEventListener('pointerup', e => { if (x0 !== null && Math.abs(e.clientX - x0) > 40 && !$('menu').hidden){ sfx.ui(); homeShow(1 - homePage); } x0 = null; });
  addEventListener('pointercancel', () => { x0 = null; });
}
$('leAgain').addEventListener('click', () => { const v = S.lvl; sfx.go(); levelStart(v.L.id, v.train); });
$('leBack').addEventListener('click', () => { sfx.ui(); levelQuit(); });
// Leaving from the pause screen: back to the Multivers screen, nothing is counted (an attempt left is not a failure).
$('homeFromPause').addEventListener('click', e => { if (S.lvl){ e.stopImmediatePropagation(); levelQuit(); } }, true);
addEventListener('keydown', e => {
  if (S.lvl && mode === 'play' && e.code === 'KeyC'){ flagPut(); return; }
  if (S.lvl && mode === 'play' && e.code === 'KeyX'){ flagDrop(); return; }
  if (S.lvl && mode === 'play' && e.code === 'KeyV'){ rateNext(); return; }
  if (S.lvl && S.lvl.train && mode === 'play' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')){   // training: 5 % back or forward
    e.preventDefault(); levelSeek((S.lvl.seekT !== null && S.lvl.wait > 0 ? S.lvl.seekT : S.t) + (e.code === 'ArrowRight' ? 1 : -1)*S.lvl.tl.dur*.05); return; }
  if (mode === 'lvlwin' && !$('lvlEnd').hidden && (e.code === 'Space' || e.code === 'Escape')){ e.preventDefault(); (e.code === 'Space' ? $('leAgain') : $('leBack')).click(); return; }
  if (mode === 'menu' && !$('menu').hidden && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')){ homeShow(e.code === 'ArrowRight' ? 1 : 0); return; }
  if (mode === 'menu' && !$('menu').hidden && homePage === 1 && e.code === 'Space'){   // Multivers screen: Space plays level 1 (or the focused button)
    e.stopImmediatePropagation();
    if (!(document.activeElement && document.activeElement.tagName === 'BUTTON')){ e.preventDefault(); levelStart(LEVELS_OK[0].id); }
  }
}, true);
homeShow(homePage);
