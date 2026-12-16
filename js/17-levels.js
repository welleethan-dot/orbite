// Orbite · Mode Multivers (4.0, prototype) : niveaux fixes calés sur la musique, essais, entraînement, comètes
// Fichiers chargés dans l'ordre de leur numéro ; ils partagent les mêmes variables.
//
// Design validated by the owner (16/12/2026). A level is a score: one line of text per lap, one character per step
// (an eighth note of the music). The probe's speed comes from the tempo, so every attempt is exactly the same.
//   .  nothing          e / i  rock on the outer / inner orbit          C / c  comet on the outer / inner orbit
//   <  the direction of rotation flips (warning first)                  |  checkpoint for the training mode
// A rock sits exactly where the probe will be at that step; it appears half a lap earlier (never before the last flip).
// Nothing here touches the record, the leaderboard, missions, the streak, grades or crystals (no crystal in levels).

const LVL_DIFF = {                                 // the missions' colours, already known by the players
  facile: {name: 'Facile', col: '#5BE38A', gap: 4}, moyen: {name: 'Moyen', col: '#5AA8FF', gap: 4},
  difficile: {name: 'Difficile', col: '#FFB13B', gap: 3}, tres: {name: 'Très difficile', col: '#FF4D6D', gap: 3},
  legendaire: {name: 'Légendaire', col: '#E07BFF', gap: 3},
};
const LEVELS = [
  {id: 'm1n1', nom: 'Premier envol', monde: 1, diff: 'facile', bpm: 110, pas: 16, musique: 'envol', decor: 'lune', grille: [
    '................',   // 1  intro: the music settles in
    '............e...',   // 2
    '|...i.......e...',   // 3  verse
    '....i.......e...',   // 4
    '....e.....c.i...',   // 5  comet 1: tucked just before a rock
    '....e...e...i...',   // 6
    '|...i...e...i...',   // 7  chorus
    'e...i...e...i...',   // 8
    'e.e.....i.i.....',   // 9
    'e.......i...i...',   // 10
    '|.......<...e...',   // 11 bridge: the direction flips
    '....i...e...i...',   // 12
    '|...e...i...e...',   // 13 chorus 2
    'C...i...e...i...',   // 14 comet 2: right behind a rock
    'e...i...ee......',   // 15
    'i...e...i...e...',   // 16
    '|...i...e...i.c.',   // 17 outro, comet 3: hop in just after a rock
    '....e...........',   // 18 final: the moon explodes at 100 %
  ]},
  {id: 'm1n2', monde: 1, diff: 'moyen', soon: true},
  {id: 'm1n3', monde: 1, diff: 'difficile', soon: true},
];
// Worlds: one exclusive skin per finished world, and its golden variant with every comet of the world (owner, 16/12/2026).
const WORLDS = [{n: 1, nom: 'Lune', skin: {name: 'Sélène', core: '#FFFFFF', glow: '#C9D3FF', trail: [201, 211, 255], width: 6, ring: true},
  gold: {name: 'Sélène dorée', core: '#FFF6D2', glow: '#FFD66B', trail: [255, 214, 107], width: 6, ring: true, sparks: 2}}];
// Settings: drawn by the code, painted once into cached pictures (no blur or gradient recomputed each frame).
const DECORS = {lune: {bg: ['#1B2150', '#04051A'], planet(g, r){
  const halo = g.createRadialGradient(0, 0, r*.8, 0, 0, r*2.2);
  halo.addColorStop(0, 'rgba(201,211,255,.22)'); halo.addColorStop(1, 'rgba(201,211,255,0)');
  g.fillStyle = halo; g.beginPath(); g.arc(0, 0, r*2.2, 0, TAU); g.fill();
  const pg = g.createRadialGradient(-r*.35, -r*.4, r*.1, 0, 0, r);
  pg.addColorStop(0, '#F4F6FF'); pg.addColorStop(.5, '#B9BFD3'); pg.addColorStop(1, '#5A6079');
  g.fillStyle = pg; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
  for (const [x, y, s] of [[-.35, -.2, .22], [.3, .25, .3], [.15, -.5, .13], [-.2, .5, .16], [.55, -.15, .1]]){   // craters
    g.fillStyle = 'rgba(70,76,100,.45)'; g.beginPath(); g.arc(x*r, y*r, s*r, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = r*.03; g.beginPath(); g.arc(x*r - s*r*.12, y*r - s*r*.12, s*r, Math.PI*.9, Math.PI*1.6); g.stroke();
  }
}}};

// ---------- checks (at load and in the tests): a broken level is never offered ----------
function levelProblems(L){
  const out = [], gap = LVL_DIFF[L.diff].gap, items = [];
  L.grille.forEach((line, li) => {
    if (line.length !== L.pas) out.push(`tour ${li + 1} : ${line.length} caractères au lieu de ${L.pas}`);
    [...line].forEach((ch, s) => { if (!'.eicC<|'.includes(ch)) out.push(`tour ${li + 1} : caractère inconnu « ${ch} »`); else if (ch !== '.') items.push({k: li*L.pas + s, ch}); });
  });
  const rocks = items.filter(x => x.ch === 'e' || x.ch === 'i'), flips = items.filter(x => x.ch === '<');
  for (const a of rocks) for (const b of rocks) if (a.ch !== b.ch && b.k > a.k && b.k - a.k < gap) out.push(`orbites bloquées entre les pas ${a.k} et ${b.k}`);
  for (const f of flips) for (const x of items) if (x !== f && x.ch !== '|' && Math.abs(x.k - f.k) < gap) out.push(`obstacle trop près de l'inversion (pas ${x.k})`);
  if (items.filter(x => x.ch === 'c' || x.ch === 'C').length !== 3) out.push('il faut exactement 3 comètes');
  return out;
}
const LEVELS_OK = LEVELS.filter(L => !L.soon && !levelProblems(L).length);

// ---------- save: its own sealed group (v2.seal6), nothing else is touched ----------
// v2.levels = {m1n1: {t: attempts, b: best %, d: done, f: attempts at first success, c: [comets caught in a finished run], p: best % in training}}
let lvlSave = store.get('v2.levels', {});
const lvlRec = id => lvlSave[id] || (lvlSave[id] = {t: 0, b: 0, d: false, f: 0, c: [0, 0, 0], p: 0});
const lvlStore = () => store.set('v2.levels', lvlSave);

// ---------- timeline of a level ----------
function levelTimeline(L){
  const step = 30/L.bpm, lapT = L.pas*step, omega = TAU/lapT, items = [], flips = [], cps = [];
  let comet = 0;
  L.grille.forEach((line, li) => [...line].forEach((ch, s) => {
    const t = (li*L.pas + s)*step;
    if (ch === '<') flips.push(t);
    else if (ch === '|') cps.push(t);
    else if (ch !== '.') items.push({t, lane: ch === 'e' || ch === 'C' ? 1 : 0, comet: ch === 'c' || ch === 'C', n: ch === 'c' || ch === 'C' ? comet++ : -1, seed: li*L.pas + s + 1});
  }));
  const lastFlip = t => flips.filter(f => f <= t).pop() ?? -1;
  for (const it of items){ it.spawn = Math.max(it.t - lapT/2, lastFlip(it.t)); it.a = angleAt({flips, omega}, it.t).a; }
  return {step, lapT, omega, items, flips, cps, dur: L.grille.length*lapT};
}
function angleAt(v, t){                            // where the probe is at time t (flips included), and its direction
  let a = -Math.PI/2, dir = 1, prev = 0;
  for (const f of v.flips){ if (t <= f) break; a += dir*v.omega*(f - prev); dir = -dir; prev = f; }
  return {a: a + dir*v.omega*(t - prev), dir};
}
function seeded(n){ return () => { n = (n + 0x6D2B79F5) | 0; let x = Math.imul(n ^ (n >>> 15), 1 | n); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0)/4294967296; }; }

// ---------- a level run ----------
// S.lvl = {L, tl, train, t (level time, s), wait, dead, boom, base (audio time of t = 0, or null), got (comets, this attempt), …}
function levelStart(id, train = false){
  const L = LEVELS_OK.find(x => x.id === id); if (!L) return;
  clearEvent(); $('tuto').hidden = true; resize(); audio(); testRun = null;
  S = fresh(); mode = 'play';
  S.lvl = {L, tl: levelTimeline(L), train, cps: [], reached: [], attempts: 0};
  ui.show(null); ui.hud(true); document.body.classList.add('inlvl');
  $('hint').hidden = true; $('testTag').hidden = true; $('mHud').hidden = true;
  $('lvlBar').hidden = false; $('lvlFlags').hidden = !train;
  $('lvlFill').style.background = train ? '#5BE38A' : LVL_DIFF[L.diff].col;
  const best = train ? lvlRec(id).p : lvlRec(id).b;
  $('lvlBest').style.left = best + '%'; $('lvlBest').hidden = !best;
  levelRetry(0, 1);
}
// (Re)start an attempt at time `from` (0, or the latest checkpoint in training).
function levelRetry(from = 0, wait = .35){
  const v = S.lvl, tl = v.tl;
  if (v.train && from === null){                   // latest checkpoint reached: ours or the player's
    from = Math.max(0, ...v.reached, ...v.cps.map(c => c.t));
  }
  const mine = v.cps.find(c => c.t === from);
  v.t = from; v.wait = wait; v.dead = 0; v.boom = 0; v.base = null; v.got = []; v.flipShown = -1; v.cm = [];
  v.done = new Set(tl.items.filter(it => it.t < from).map(it => it.seed));
  S.rocks = []; S.gems = []; S.dead = false; S.trail = []; S.t = from;
  const next = tl.items.find(it => !it.comet && it.t >= from);
  S.lane = mine ? mine.lane : from > 0 && next ? 1 - next.lane : 1; S.r = lanes[S.lane];
  const p = angleAt(tl, from); S.a = p.a; S.dir = p.dir; S.omega = tl.omega;
  v.attempts++;
  levelMsg(v.train ? 'Entraînement' : 'Essai ' + (lvlRec(v.L.id).t + 1), wait > .5 ? 1.1 : .9);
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
// Called every frame whatever the mode: keeps the music in step with the level (pause, background, settings).
function levelWatch(dt){
  const v = S.lvl; if (!v) return;
  const running = mode === 'play' && !(v.wait > 0) && !(v.dead > 0);
  if (!running){ if (mus && mode !== 'lvlwin') musStop(); v.base = null; }   // after a win the last notes ring out
  else {
    const a = ac && ac.state === 'running' ? ac : null;
    if (a && v.base === null){ v.base = a.currentTime + .05 - v.t; if (settings.music) musStart(v.L.musique, v.base, v.t); }
    if (!a) v.base = null;
    if (mus && !settings.music) musStop();
  }
  if (mode === 'lvlwin'){
    v.boom += dt; S.t += dt; S.a += S.dir*v.tl.omega*dt;
    const p = pos(); S.trail.push({x: p.x, y: p.y}); if (S.trail.length > 22) S.trail.shift();
    if (v.boom > .35 && !v.blown){ v.blown = true; levelBlast(); }
    if (v.boom > 2.6 && $('lvlEnd').hidden) levelEndScreen();
  }
}
function levelUpdate(dt){
  const v = S.lvl, tl = v.tl;
  if (v.dead > 0){ v.dead -= dt; if (v.dead <= 0) levelRetry(v.train ? null : 0); return; }
  if (v.wait > 0){ v.wait -= dt; S.r += (lanes[S.lane] - S.r)*Math.min(1, dt*40); return; }
  // Level clock: the audio clock when it runs (music and rocks stay together even if the display stutters), else the frames.
  let t = v.t + dt;
  if (v.base !== null && !v.frameClock){ const at = ac.currentTime - v.base; if (Math.abs(at - t) < .25) t = Math.max(v.t, at); else v.base = ac.currentTime - t; }
  // small sub-steps: a slow frame can never jump over a rock
  const n = Math.max(1, Math.ceil((t - v.t)/.02)), from = v.t;
  for (let i = 1; i <= n; i++){
    if (!levelTick(from + (t - from)*i/n, dt/n)) return;
  }
  const p = pos(); S.trail.push({x: p.x, y: p.y}); if (S.trail.length > 22) S.trail.shift();
  levelBar();
  if (v.t >= tl.dur) levelWin();
}
// One sub-step at level time t. Returns false when the probe crashed.
function levelTick(t, dt){
  const v = S.lvl, tl = v.tl;
  v.t = S.t = t;
  const p0 = angleAt(tl, t); S.a = p0.a;
  if (p0.dir !== S.dir){ S.dir = p0.dir; S.shake = .35; tone(300, 900, .25, 'sine', .1); }
  const nf = tl.flips.find(f => f > t - .05 && f - t < 1.1);   // warning before a flip
  if (nf !== undefined && v.flipShown !== nf){ v.flipShown = nf; banner('Inversion', EVENT_COL.flip, 2, Math.min(1.1, nf - t)); buzz([20, 40, 20]); }
  for (const c of tl.cps) if (c <= t && !v.reached.includes(c)) v.reached.push(c);
  S.r += (lanes[S.lane] - S.r)*Math.min(1, dt*40);
  // appear half a lap ahead
  for (const it of tl.items){
    if (v.done.has(it.seed) || t < it.spawn || t > it.t + .2) continue;
    v.done.add(it.seed);
    if (it.comet){ v.cm.push({...it, born: t, got: false}); continue; }
    const rnd = seeded(it.seed), k = 7 + (rnd()*4 | 0);
    S.rocks.push({lane: it.lane, a: it.a, meet: it.a, w: 0, lt: it.t, rot: rnd()*TAU, vr: (rnd() - .5)*2, born: t, passed: false, prev: ahead(it.a),
      shape: Array.from({length: k}, (_, j) => ({a: j/k*TAU, r: .72 + rnd()*.32})), size: 15*unit});
  }
  const p = pos();
  for (const o of S.rocks){
    o.rot += o.vr*dt;
    if (!o.passed && t > o.lt + .25) o.passed = true;
    if (o.passed) continue;
    const op = pos(o.a, lanes[o.lane]), fade = Math.min(1, (t - o.born)/.35);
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
  return true;
}
function levelCrash(){
  const v = S.lvl, p = pos(), rec = lvlRec(v.L.id), pct = Math.min(99, Math.floor(v.t/v.tl.dur*100));
  musStop(); sfx.crash(); buzz([40, 30, 60]);
  burst(p.x, p.y, COL.rock, 40, 260); burst(p.x, p.y, COL.ion, 20, 180); S.shake = calmFx() ? 0 : .6; S.dead = true;
  if (v.train) rec.p = Math.max(rec.p, pct);
  else { rec.t++; rec.b = Math.max(rec.b, pct); }
  lvlStore(); v.dead = .6; levelMsg(pct + ' %', .6);
}
function levelWin(){
  const v = S.lvl, rec = lvlRec(v.L.id);
  mode = 'lvlwin'; v.boom = 0; v.first = false; levelBar();
  $('banner').hidden = true; $('lvlFlags').hidden = true;
  for (const o of S.rocks){ const q = pos(o.a, lanes[o.lane]); burst(q.x, q.y, COL.rock, 6, 90); }
  S.rocks = []; v.cm = [];
  if (v.train) rec.p = 100;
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
  const calm = calmFx();
  burst(cx, cy, '#F4F6FF', calm ? 25 : 70, 320); burst(cx, cy, '#B9BFD3', calm ? 15 : 45, 200); burst(cx, cy, COL.shard, calm ? 8 : 30, 420);
  S.shake = calm ? 0 : 1;
  noise(1.4, .4); tone(110, 28, 1.3, 'sawtooth', .12); tone(70, 25, 1.6, 'sine', .3);
  [784, 988, 1175, 1568].forEach((f, i) => tone(f, f, .7, 'sine', .04, .45 + i*.09));
  buzz([80, 40, 120]);
}
// Hooks for draw() (js/11-game.js): the level's background, its planet (false once it has exploded), comets and the blast.
let homePage = store.get('homePage', 0);
function levelDecor(){ const v = S.lvl; return v ? DECORS[v.L.decor] : mode === 'menu' && homePage === 1 ? DECORS.lune : null; }
function levelBg(){ const d = levelDecor(); return d && d.bg; }
function levelPlanet(){
  const d = levelDecor(); if (!d) return null;
  if (S.lvl && S.lvl.boom > .35) return false;
  return glowSprite(`planet|${S.lvl ? S.lvl.L.decor : 'lune'}|${R0.toFixed(2)}`, R0*2.2, g => d.planet(g, R0));
}
function levelDraw(now){
  const v = S.lvl; if (!v) return;
  const calm = calmFx();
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
    for (const t of v.tl.cps) if (Math.abs(t - S.t) < v.tl.lapT*.45) mark(t, 'rgba(191,243,255,.35)');
    for (const c of v.cps) if (Math.abs(c.t - S.t) < v.tl.lapT*.45) mark(c.t, '#5BE38A', c.lane);
  }
  if (v.boom > 0){
    const k = v.boom;
    if (k < .35){                                   // the planet swells and turns white
      ctx.globalAlpha = k/.35*.85; ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(cx, cy, R0*(1 + k*.7), 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    } else {
      const q = k - .35;
      for (const [sp, w, col] of [[1, 5, '#FFFFFF'], [.62, 3, COL.shard]]){   // shock waves
        const a = Math.max(0, 1 - q*sp*.75); if (a <= 0) continue;
        ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = w*unit*a + .5;
        ctx.beginPath(); ctx.arc(cx, cy, R0 + q*sp*Math.max(W, H)*.55, 0, TAU); ctx.stroke();
      }
      if (!calm && q < .4){ ctx.globalAlpha = (1 - q/.4)*.55; ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H); }   // flash (none in reduced effects)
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
  mode = 'menu'; S = fresh(); ui.hud(false); ui.show('menu'); homeShow(1); ui.stats();
}

// ---------- training: the player's own checkpoints (flag button / C, remove the last one / X) ----------
function flagPut(){
  const v = S.lvl; if (!v || !v.train || mode !== 'play' || v.dead > 0 || v.wait > 0) return;
  v.cps.push({t: v.t, lane: S.lane}); sfx.ui(); levelMsg('Point de reprise', .7);
}
function flagDrop(){
  const v = S.lvl; if (!v || !v.train || !v.cps.length) return;
  v.cps.pop(); sfx.ui(); levelMsg('Point retiré', .7);
}
for (const [id, fn] of [['flagPut', flagPut], ['flagDrop', flagDrop]]){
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
  if (mode === 'lvlwin' && !$('lvlEnd').hidden && (e.code === 'Space' || e.code === 'Escape')){ e.preventDefault(); (e.code === 'Space' ? $('leAgain') : $('leBack')).click(); return; }
  if (mode === 'menu' && !$('menu').hidden && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')){ homeShow(e.code === 'ArrowRight' ? 1 : 0); return; }
  if (mode === 'menu' && !$('menu').hidden && homePage === 1 && e.code === 'Space'){   // Multivers screen: Space plays level 1 (or the focused button)
    e.stopImmediatePropagation();
    if (!(document.activeElement && document.activeElement.tagName === 'BUTTON')){ e.preventDefault(); levelStart(LEVELS_OK[0].id); }
  }
}, true);
homeShow(homePage);
