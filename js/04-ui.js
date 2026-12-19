// Orbite · Interface : écrans, début / pause / fin de partie, saut
// Fichiers chargés dans l'ordre de leur numéro ; ils partagent les mêmes variables.

// ---------- UI ----------
const ui = {
  show(id){ for (const k of ['menu','paused','over','test','shop','news','howto','board','pseudoBox','profile','unlock','sharebox','notice','settings','second','player','train','privacy','streak','streakWin','streakRisk','challenge','challengeWin','gift','rankGoal','ad','streakLost','missions','missionWin']) $(k).hidden = k !== id; 
    if (id === 'menu' && typeof streakBadge === 'function'){ streakBadge(); startSun(); }   // the day may have changed (2.7)
    if (id === 'menu' && typeof challengeChip === 'function') challengeChip();               // a challenge not played yet (2.8)
    if (id === 'menu' && typeof missionsBadge === 'function') missionsBadge();               // missions left today (3.0)
    if (id === 'menu' && typeof rankNews !== 'undefined' && rankNews.length) setTimeout(() => { if (!$('menu').hidden) showRankNews(); }, 350);   // objectives (2.9)
  },
  hud(on){ $('hud').hidden = !on; },
  score(){ $('sc').textContent = S.laps; $('hs').textContent = 'Record ' + Math.max(best, testRun || S.tuto ? 0 : S.laps); $('gm').textContent = '◆ ' + S.shards; },
  stats(){ $('menuBest').textContent = best; $('menuGames').textContent = games; $('menuGems').textContent = wallet; },
  muteIcon(){ $('wave').style.display = muted ? 'none' : ''; $('mute').setAttribute('aria-label', muted ? 'Activer le son' : 'Couper le son'); }
};
ui.stats(); ui.muteIcon();

function start(){
  clearEvent(); $('tuto').hidden = true; $('sc').classList.remove('glow'); resize();
  audio();
  S = fresh(); mode = 'play'; ui.show(null); ui.hud(true); ui.score();
  S.hard = testRun && testRun.kind !== 'random' ? testRun.kind === 'hard' : Math.random() < 0.2; // one run in five, on average
  S.omegaMax = S.hard ? 3.6 : 3.25;
  S.clean = testRun && testRun.clean !== undefined ? testRun.clean : Math.random() < CLEAN_RATE;   // 2.9, never announced
  if (testRun && testRun.lap > 0) jumpToLap(testRun.lap);
  $('testTag').hidden = !testRun;
  if (testRun) $('testTag').textContent = testRun.train ? 'Entraînement · ' + testRun.name   // the hard run stays secret here
    : 'Test · T' + testRun.lap + (S.hard ? ' · difficile' : ' · normale');
  if (typeof challengeHook === 'function') challengeHook();   // a friend's challenge (2.8)
  // hard runs are never announced: the player only feels it
  $('hint').hidden = false; $('hint').style.opacity = 1;
  setTimeout(()=>{ $('hint').style.opacity = 0; }, 2600);
}
let bannerTimer = 0;
// One colour per event, so it can be recognised out of the corner of the eye without reading it.
const EVENT_COL = {rain:'#FF4D6D', fast:'#19E6D2', flip:'#B46BFF', record:'#FFD66B', chaos:'#FF5BD8'};   // red, turquoise, violet, gold, magenta
// One word, read in a glance (full explanations are in the rules on the home screen).
// Events are shown without any text: the orbits and the screen edges light up in the event's colour.
// Each event also has its own rhythm (1 flash, 2 flashes, a longer pulse) so it reads even without the colour.
// The event's name is also shown, big and bold, at the top of the screen between the score and the orbits.
let fx = null, bannerTimer2 = 0;                 // fx: {color, pulses, dur, t}
// hold = true (tutorial): the colour and the title stay until the player moves on.
function banner(title, color, pulses = 1, dur = 1.2, hold = false){
  fx = {color, pulses, dur, t: 0, hold};
  $('hint').style.opacity = 0;
  const b = $('banner'); b.hidden = true; void b.offsetWidth;   // restart the animation
  b.textContent = title; b.style.color = color; b.style.textShadow = `0 0 18px ${hexA(color, .7)}, 0 2px 0 rgba(10,12,34,.6)`;
  // centre it in the free band between the HUD and the top of the outer orbit (rocks included)
  const hudBottom = $('hud').getBoundingClientRect().bottom, orbitTop = cy - lanes[1] - 26*unit;
  b.style.top = Math.round(orbitTop - hudBottom > 34 ? (hudBottom + orbitTop)/2 : hudBottom + 22) + 'px';
  b.classList.toggle('hold', hold); b.hidden = false;
  clearTimeout(bannerTimer2); if (!hold) bannerTimer2 = setTimeout(() => { b.hidden = true; }, 1900);
}
function fxLevel(){                              // 0..1, current brightness of the event light
  if (!fx) return 0;
  const k = fx.t / fx.dur;
  if (settings.lowfx) return k >= 1 ? (fx.hold ? .3 : 0) : .3*(1 - k);   // reduced effects: a soft, steady glow, no flashes
  if (k >= 1) return fx.hold ? .5 + .25*Math.sin((fx.t - fx.dur)*3) : 0;   // held: gentle breathing
  const phase = (k * fx.pulses) % 1;
  return Math.sin(Math.PI * phase) * (1 - .35*k);
}
const fmtTime = t => { const m = Math.floor(t/60), s = t - m*60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
function reverse(){
  S.flips = (S.flips || 0) + 1;                      // inversions passed in this run (missions, 3.0)
  S.flipT = S.t;                                     // when it happened (missions, 3.3)
  if (S.laps > CHAOS_LAP) S.chaosFlips = (S.chaosFlips || 0) + 1;   // survived a crazy reversal (2.9)
  for (const o of S.rocks){ const p = pos(o.a, lanes[o.lane]); burst(p.x, p.y, COL.rock, 6, 90); }
  S.rocks = [];
  S.dir = -S.dir;
  for (const g of S.gems) g.prev = ahead(g.a);
  S.spawnT = .5; S.shake = .35;
  tone(300, 900, .25, 'sine', .1);
}
// ---------- stages (2.4) ----------
// Before the rain (30) and the fast rocks (40), and at lap 200: the sky clears and nothing arrives for CALM_TIME
// seconds, long enough to read the title. From lap 200 (CHAOS_LAP), reversals come every 3 to 6 laps, at random,
// with a shorter warning. Laps 100 and 200 give bonus crystals: in the wallet, not in the run's crystals
// (the server checks those against the laps).
const CALM_TIME = 2, CHAOS_LAP = 200, CHAOS_WARN = .9, PALIER_BONUS = {100: 10, 200: 25};
const chaosGap = () => 3 + Math.floor(Math.random()*4);
function calmSky(secs){
  for (const o of S.rocks){ if (o.passed) continue; const p = pos(o.a, lanes[o.lane]); burst(p.x, p.y, COL.rock, 6, 90); }
  S.rocks = S.rocks.filter(o => o.passed); S.calm = secs;
}
function flipWarn(secs){ S.revWarn = secs; banner('Inversion', EVENT_COL.flip, 2, secs); buzz([20,40,20]); }
function palierBonus(n){
  if (testRun && testRun.train) return;                         // training gives nothing
  S.bonus = (S.bonus || 0) + n; const p = pos();
  popup('+' + n + ' ◆', p.x, p.y - 18*unit, COL.shard); burst(p.x, p.y, COL.shard, 30, 220); sfx.shard();
  if (S.laps !== CHAOS_LAP){ banner(S.laps + ' tours · +' + n + ' ◆', EVENT_COL.record, 1, 1.2); buzz([15, 30, 15]); }
}
function pause(){ if (mode !== 'play') return; mode = 'paused'; ui.show('paused'); }
function resume(){ if (mode !== 'paused') return; mode = 'play'; ui.show(null); last = performance.now(); }

// Back arrow (2.3) at the top left of each menu screen: does exactly what the screen's own "Retour…" button does.
// A single button on the page itself (not inside the screens, whose blurred background would make it scroll away).
const BACK_OF = {settings: 'setClose', board: 'boardClose', profile: 'profClose', shop: 'shopClose', howto: 'howClose',
  pseudoBox: 'pseudoLater', news: 'newsOk', sharebox: 'shareClose', unlock: 'unlockClose', test: 'testClose', player: 'plClose', train: 'trainClose', privacy: 'privClose', streak: 'stClose', streakRisk: 'srNo', streakLost: 'slOk', missions: 'msClose', challenge: 'chLater'};
const backBtn = document.createElement('button');
backBtn.className = 'icon back'; backBtn.id = 'backBtn'; backBtn.setAttribute('aria-label', 'Retour'); backBtn.hidden = true;
backBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
document.body.appendChild(backBtn);
const backScreen = () => Object.keys(BACK_OF).find(k => !$(k).hidden);
backBtn.addEventListener('click', () => { const k = backScreen(); if (k) $(BACK_OF[k]).click(); });   // that button plays the click sound
const syncBack = () => { backBtn.hidden = !backScreen(); };
const backWatch = new MutationObserver(syncBack);
for (const k of Object.keys(BACK_OF)) backWatch.observe($(k), {attributes: true, attributeFilter: ['hidden']});
syncBack();
