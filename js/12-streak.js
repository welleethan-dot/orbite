// Orbite · Série de jours (2.7) : un soleil qui grandit à chaque jour joué
// Fichiers chargés dans l'ordre de leur numéro ; ils partagent les mêmes variables.

// ---------- rules ----------
// A day counts once the player has finished one real run (not training, not the tutorial) of STREAK_MIN laps or more,
// by the phone's own calendar. Exactly one missed day puts the streak at risk: until the next run, the player can bring
// it back by watching 2 ads or buying a protection (each one bought doubles the price of the next). 2.9.6: one rescue (ads
// or crystals) needs RESCUE_GAP days played since the previous one (streak.since; null = never rescued). Two missed days
// or more, one missed day without a rescue available, or a run played without rescuing: the streak is lost
// (streak.lost: shown once on the home screen, the sun goes out).
// Saved in v2.streak, under its own seal (v2.seal3).
const STREAK_MIN = 10, FREEZE_BASE = 50, RESCUE_GAP = 7, RESCUE_ADS = 2;
// The sun takes the name of a real star matching its look (d: first day of each stage).
const STARS = [
  {d: 0,   name: 'Naine noire',         kind: 'une étoile éteinte'},
  {d: 1,   name: 'Proxima du Centaure', kind: 'naine rouge'},
  {d: 3,   name: 'Alpha du Centaure',   kind: 'naine jaune'},
  {d: 7,   name: 'Capella',             kind: 'géante jaune'},
  {d: 14,  name: 'Arcturus',            kind: 'géante orange'},
  {d: 30,  name: 'Canopus',             kind: 'supergéante blanche'},
  {d: 60,  name: 'Rigel',               kind: 'supergéante bleue'},
  {d: 150, name: 'Sirius',              kind: 'la plus brillante du ciel'},
  {d: 365, name: 'Régulus',             kind: '« le petit roi »'},
];
const starOf = d => STARS.filter(x => x.d <= d).pop();
// Rewards: once ever per cap (a broken streak that climbs again earns nothing new until it beats the best).
const STREAK_CAPS = [3, 7, 14, 30, 60, 150, 365].map((d, i) => ({d, name: starOf(d).name, gems: [5, 15, 30, 75, 150, 300, 1000][i]}));
let streak = Object.assign({cur: 0, best: 0, last: null, played: [], frozen: [], used: 0, buys: [], risk: false, rewarded: 0, since: null, lost: null}, store.get('v2.streak', {}));
let dayShift = 0;                                // days added to the clock (tests only)
function dayKey(offset = 0){
  const d = new Date(Date.now() + (dayShift + offset)*864e5);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const dayNum = k => Math.round(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)) / 864e5);
const freezePrice = () => FREEZE_BASE * 2 ** streak.used;
function saveStreak(){
  streak.played = streak.played.slice(-21); streak.frozen = streak.frozen.slice(-21);
  store.set('v2.streak', streak);
}
// Days missed since the last day played: one day puts the streak at risk (a protection can still save it), more ends it.
function streakCheck(){
  if (!streak.last || !streak.cur) return;
  const gap = dayNum(dayKey()) - dayNum(streak.last) - 1;         // full days missed (0: played yesterday or today)
  if (gap <= 0){ if (streak.risk){ streak.risk = false; saveStreak(); } return; }
  if (gap === 1 && rescueOk()){ if (!streak.risk){ streak.risk = true; saveStreak(); } return; }
  streakLose(gap === 1 ? 'gap7' : 'days');
}
const rescueOk = () => streak.since == null || streak.since >= RESCUE_GAP;
function streakLose(why){                        // the sun goes out; the home screen says so once
  if (streak.cur > 0) streak.lost = {n: streak.cur, why};
  streak.cur = 0; streak.last = null; streak.risk = false; saveStreak();
}
// Why a protection cannot be bought now ('' when it can).
function freezeBlock(){
  if (!streak.risk) return 'Aucun jour à protéger';
  if (wallet < freezePrice()) return `Il vous faut ${fmtN(freezePrice())} ◆`;
  return '';
}
function rescue(){                               // yesterday is covered (❄): the streak goes on
  streak.frozen.push(dayKey(-1)); streak.last = dayKey(-1); streak.risk = false; streak.since = 0;
}
function buyFreeze(){
  streakCheck();
  if (freezeBlock()) return false;
  const price = freezePrice();
  wallet -= price; store.set('v2.wallet', wallet);
  rescue(); streak.used++; streak.buys.push(dayKey()); streak.buys = streak.buys.slice(-10);
  saveStreak(); streakBadge(); sfx.piggy(); buzz(15); track('buy', {item: 'protection', price});
  return true;
}
// 2 ads instead of crystals (2.9.6). then(true) once the streak is back.
function adsRescue(then){
  streakCheck(); if (!streak.risk) return then(false);
  watchAds(RESCUE_ADS, 'serie', ok => {
    streakCheck();
    if (ok && streak.risk){ rescue(); saveStreak(); streakBadge(); sfx.equip(); buzz(15); track('buy', {item: 'protection', price: 0, ads: RESCUE_ADS}); }
    then(ok && !streak.risk);
  });
}
const playedToday = () => streak.last === dayKey();
// End of a real run of STREAK_MIN laps or more: lights today's sun. Returns what to celebrate, or null.
function streakPlay(){
  streakCheck();
  if (playedToday()) return null;
  if (streak.risk){ streak.cur = 0; streak.risk = false; }          // not rescued: it starts again
  if (streak.since != null) streak.since++;                          // days played since the last rescue (2.9.6)
  const before = streak.cur, bestBefore = streak.best;
  streak.cur++; streak.last = dayKey(); streak.played.push(streak.last);
  streak.best = Math.max(streak.best, streak.cur);
  const cap = STREAK_CAPS.find(c => c.d === streak.cur && c.d > streak.rewarded && c.d > bestBefore);
  if (cap){                                                           // the reward counts as crystals earned in game
    streak.rewarded = cap.d; wallet += cap.gems; gemsTotal += cap.gems;
    store.set('v2.wallet', wallet); store.set('v2.gems', gemsTotal);
  }
  saveStreak(); streakBadge();
  if (streak.best >= 365) unlockBonus();                            // Régulus, the crowned-sun skin (2.9)
  return {before, now: streak.cur, cap};
}

// ---------- the sun ----------
// Grows fast for the first week (to hook), then very slightly each day from 14 to 30 (largest, white-gold), then
// changes colour at 60 (blue) and 150 (white-violet), and wears a crown from 365 days.
function sunLook(d){
  const lerp = (a, b, k) => a + (b - a)*Math.max(0, Math.min(1, k));
  let size, glow, core, edge, rays = 0;
  if (d <= 0)        { size = .5;  glow = .15; core = '#9AA3D9'; edge = '#59608F'; }
  else if (d < 3)    { size = .5 + .03*d; glow = .3;  core = '#FFD9A8'; edge = '#F2994A'; }
  else if (d < 7)    { size = .62 + .02*(d - 3); glow = .45; core = '#FFF1B0'; edge = '#FFC93A'; }
  else if (d < 14)   { size = .72 + .004*(d - 7); glow = .55; core = '#FFF4C8'; edge = '#F7B32B'; rays = 1; }
  else if (d < 30)   { const k = (d - 14)/16; size = lerp(.75, 1, k); glow = lerp(.6, 1, k); core = '#FFFBEA'; edge = mixHex('#F7B32B', '#FFE9A8', k); rays = 1; }
  else if (d < 60)   { size = 1; glow = 1; core = '#FFFFFF'; edge = '#FFE9A8'; rays = 1; }
  else if (d < 150)  { size = 1; glow = 1; core = '#F2FAFF'; edge = '#5FB2FF'; rays = 1; }
  else               { size = 1; glow = 1.1; core = '#FFFFFF'; edge = '#C79BFF'; rays = 1; }
  return {size, glow, core, edge, rays, crown: d >= 365};
}
function mixHex(a, b, k){
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v)*k).toString(16).padStart(2, '0')).join('');
}
// R: the largest radius (a 30-day sun). lit = false: grey and faint (today not played yet).
function drawSun(c, x, y, R, d, lit, t = 0, alpha = 1){
  const L = sunLook(d), r = R*.42*L.size, edge = lit ? L.edge : '#59608F', core = lit ? L.core : '#9AA3D9';
  c.save(); c.globalAlpha = alpha;
  const g = c.createRadialGradient(x, y, r*.6, x, y, r*(1.6 + 1.1*L.glow));
  g.addColorStop(0, hexA(edge, (lit ? .55 : .18)*Math.min(1, L.glow))); g.addColorStop(1, hexA(edge, 0));
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r*(1.6 + 1.1*L.glow), 0, TAU); c.fill();
  if (L.rays && lit){                                                 // slowly turning rays
    c.fillStyle = hexA(edge, .55);
    for (let i = 0; i < 12; i++){
      const a = t/4000 + i/12*TAU, a1 = a - .09, a2 = a + .09, ro = r*(1.35 + .12*L.glow + (i % 2 ? .12 : 0));
      c.beginPath(); c.moveTo(x + Math.cos(a1)*r*1.05, y + Math.sin(a1)*r*1.05); c.lineTo(x + Math.cos(a)*ro, y + Math.sin(a)*ro);
      c.lineTo(x + Math.cos(a2)*r*1.05, y + Math.sin(a2)*r*1.05); c.closePath(); c.fill();
    }
  }
  const body = c.createRadialGradient(x - r*.3, y - r*.35, r*.1, x, y, r);
  body.addColorStop(0, core); body.addColorStop(.55, mixHex(core, edge, .5)); body.addColorStop(1, edge);
  c.globalAlpha = (lit ? 1 : .55)*alpha; c.fillStyle = body; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  if (L.crown && lit){                                                // a crown of five gold points above the sun
    c.fillStyle = '#FFD66B'; c.strokeStyle = '#FFF4C8'; c.lineWidth = Math.max(1, r*.04);
    const w = r*1.1, b = y - r*.95, h = r*.55;
    c.beginPath(); c.moveTo(x - w/2, b);
    for (let i = 0; i <= 4; i++){ const px = x - w/2 + i*w/4; c.lineTo(px, b - (i % 2 ? h*.55 : h)); if (i < 4) c.lineTo(px + w/8, b - h*.25); }
    c.lineTo(x + w/2, b); c.closePath(); c.fill(); c.stroke();
  }
  c.restore();
}
function sunCanvas(cvs){                                              // sizes a canvas to its box, returns its 2D context
  const dpr = Math.min(devicePixelRatio || 1, 2), w = cvs.clientWidth, h = cvs.clientHeight;
  if (!w || !h) return null;
  if (cvs.width !== Math.round(w*dpr)){ cvs.width = Math.round(w*dpr); cvs.height = Math.round(h*dpr); }
  const c = cvs.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
  return {c, w, h};
}

// ---------- home badge ----------
function streakBadge(){
  streakCheck();
  const lit = playedToday();
  $('streakNum').textContent = streak.cur;
  $('streakBtn').classList.toggle('off', !lit);
  $('streakBtn').setAttribute('aria-label', `Série : ${streak.cur} jour${streak.cur > 1 ? 's' : ''}` + (lit ? '' : ", pas encore jouée aujourd'hui"));
  const s = sunCanvas($('streakSun')); if (s) drawSun(s.c, s.w/2, s.h/2, s.w*.62, Math.max(1, streak.cur), lit, performance.now());
}

// ---------- streak screen ----------
const DAY_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
let sunRaf = 0, sunAnim = null;                  // sunAnim: {from, to, t0} while today's sun is lighting up
let sunOut = null;                               // {t0, d, back}: the sun going out (lost streak), or lighting again (rescued)
function drawSunOut(s, d, now){                  // flickers, then fades to a grey ember (back: the other way round)
  const W = Math.min(s.w, s.h)*.5, k = Math.min(1, (now - sunOut.t0)/(sunOut.back ? 900 : 2200));
  const p = sunOut.back ? 1 - k : k;
  if (p < .45){ const on = p < .05 || Math.sin(now/45) + Math.sin(now/71) > -2 + 2.6*p/.45; drawSun(s.c, s.w/2, s.h/2, W, d, on, now); return; }
  const e = (p - .45)/.55, f = e*e*(3 - 2*e);
  drawSun(s.c, s.w/2, s.h/2, W*(1 - .12*f), d, false, now, f);
  drawSun(s.c, s.w/2, s.h/2, W*(1 - .12*f), d, true, now, 1 - f);
}
function sunLoop(now){
  sunRaf = 0; let busy = false;
  for (const [ov, id] of [['streak', 'stSun'], ['streakWin', 'swSun'], ['streakRisk', 'srSun'], ['streakLost', 'slSun']]){
    if ($(ov).hidden) continue; busy = true;
    const s = sunCanvas($(id)); if (!s) continue;
    if ((ov === 'streakRisk' || ov === 'streakLost') && sunOut){ drawSunOut(s, sunOut.d, now); continue; }
    let d = Math.max(1, streak.cur), lit = playedToday();
    if (ov === 'streakWin' && sunAnim){
      const k = Math.min(1, (now - sunAnim.t0)/1400), e = 1 - (1 - k)**3;
      d = sunAnim.from + (sunAnim.to - sunAnim.from)*e; lit = k > .15;
    }
    drawSun(s.c, s.w/2, s.h/2, Math.min(s.w, s.h)*.5, d, lit, now);
  }
  if (!$('menu').hidden && streak.cur >= 7 && playedToday()) streakBadge();   // the small sun's rays turn too
  if (busy || (!$('menu').hidden && streak.cur >= 7)) sunRaf = requestAnimationFrame(sunLoop);
}
function startSun(){ if (!sunRaf) sunRaf = requestAnimationFrame(sunLoop); }
function nextCap(){ return STREAK_CAPS.find(c => c.d > streak.cur); }
function openStreak(){
  streakCheck();
  const lit = playedToday(), n = streak.cur;
  $('stTitle').textContent = n ? `${n} jour${n > 1 ? 's' : ''} d'affilée` : 'Pas encore de série';
  const star = starOf(n); $('stStar').textContent = `${star.name} · ${star.kind}`;
  $('stState').textContent = lit ? 'Soleil allumé pour aujourd’hui. À demain !'
    : streak.risk ? 'Votre série est en danger.'
    : n ? `Faites une partie de ${STREAK_MIN} tours aujourd'hui pour garder votre série.`
        : `Faites une partie de ${STREAK_MIN} tours pour allumer votre premier soleil.`;
  $('stBest').textContent = streak.best;
  const cap = nextCap();
  $('stNext').textContent = cap ? `Plus que ${cap.d - n} jour${cap.d - n > 1 ? 's' : ''} : ${cap.name}` + (cap.d > streak.rewarded && cap.d > streak.best ? ` (+${cap.gems} ◆)` : '') : 'Tous les soleils sont à vous.';
  // this week, Monday to Sunday
  const week = $('stWeek'); week.replaceChildren();
  const today = dayNum(dayKey()), monday = today - ((new Date(Date.now() + dayShift*864e5).getDay() + 6) % 7);
  for (let i = 0; i < 7; i++){
    const n2 = monday + i;
    const has = streak.played.some(p => dayNum(p) === n2), froze = streak.frozen.some(p => dayNum(p) === n2);
    const cell = document.createElement('div'); cell.className = 'stday' + (has ? ' on' : froze ? ' frozen' : '') + (n2 === today ? ' today' : '') + (n2 > today ? ' later' : '');
    const dot = document.createElement('i'); dot.textContent = has ? '' : froze ? '❄' : '';
    const lab = document.createElement('span'); lab.textContent = DAY_LETTERS[i];
    cell.append(dot, lab); week.append(cell);
  }
  // protection: only while yesterday is missed
  $('stFreeze').hidden = !streak.risk;
  if (streak.risk){
    const why = freezeBlock();
    $('stBuy').textContent = why || `Protéger · ${fmtN(freezePrice())} ◆`; $('stBuy').disabled = !!why;
    $('stFreezeNote').textContent = `Vous avez manqué hier. Rallumez votre série avant votre prochaine partie, sinon elle repart de zéro. Possible une fois tous les ${RESCUE_GAP} jours de série.`;
  }
  $('stWallet').textContent = fmtN(wallet);
  ui.show('streak'); startSun();
}
$('streakBtn').addEventListener('click', () => { openStreak(); track('view', {s: 'streak'}); });
$('stClose').addEventListener('click', () => { ui.show('menu'); ui.stats(); streakBadge(); startSun(); });
$('stBuy').addEventListener('click', () => { if (buyFreeze()) openStreak(); });
$('stAds').addEventListener('click', () => adsRescue(() => openStreak()));

// ---------- streak lost yesterday (rescue offered) or lost for good: on the home screen, once per visit ----------
let riskShown = false;
const daysTxt = n => `${n} jour${n > 1 ? 's' : ''}`;
function offerRisk(){
  streakCheck();
  if ($('menu').hidden) return;
  if (streak.lost) return showLost();
  if (!streak.risk || riskShown) return;
  riskShown = true;
  const why = freezeBlock();
  $('srTitle').textContent = `Votre série de ${daysTxt(streak.cur)} s'est éteinte`;
  $('srBuy').textContent = why || `PROTÉGER · ${fmtN(freezePrice())} ◆`; $('srBuy').disabled = !!why;
  $('srWallet').textContent = fmtN(wallet);
  sunOut = {t0: performance.now() + 300, d: Math.max(1, streak.cur)};
  ui.show('streakRisk'); startSun();
}
function rescued(){                              // the sun lights up again, then home
  sunOut = {t0: performance.now(), d: Math.max(1, streak.cur), back: true};
  ui.show('streakRisk'); startSun();
  setTimeout(() => { sunOut = null; if (!$('streakRisk').hidden){ ui.show('menu'); ui.stats(); } }, 1100);
}
$('srBuy').addEventListener('click', () => { if (buyFreeze()) rescued(); });
$('srAds').addEventListener('click', () => adsRescue(ok => { if (ok) rescued(); else { ui.show('streakRisk'); } }));
$('srNo').addEventListener('click', () => { sunOut = null; ui.show('menu'); ui.stats(); });
function showLost(){
  const l = streak.lost; streak.lost = null; saveStreak();
  $('slTitle').textContent = `Votre série de ${daysTxt(l.n)} s'est éteinte`;
  $('slNote').textContent = (l.why === 'gap7'
    ? `Vous n'avez pas joué hier, et votre série a déjà été rallumée il y a moins de ${RESCUE_GAP} jours de jeu.`
    : 'Vous n’avez pas joué depuis plusieurs jours.')
    + ` Meilleure série : ${daysTxt(streak.best)}. Une partie de ${STREAK_MIN} tours allume un nouveau soleil.`;
  sunOut = {t0: performance.now() + 300, d: Math.max(1, l.n)};
  ui.show('streakLost'); startSun(); buzz([40, 80, 25]);
}
$('slOk').addEventListener('click', () => { sunOut = null; ui.show('menu'); ui.stats(); });

// ---------- end of the day's first run ----------
function showStreakWin(w){
  sunAnim = {from: Math.max(1, w.before), to: w.now, t0: performance.now() + 250};
  $('swTitle').textContent = `${w.now} jour${w.now > 1 ? 's' : ''} d'affilée !`;
  $('swCap').hidden = !w.cap;
  if (w.cap) $('swCap').textContent = `Nouvelle étoile : ${w.cap.name} · +${w.cap.gems} ◆`;
  const star = starOf(w.now); $('swStar').textContent = `${star.name} · ${star.kind}`;
  const cap = nextCap();
  $('swNext').textContent = cap ? `Prochain soleil dans ${cap.d - w.now} jour${cap.d - w.now > 1 ? 's' : ''}` : '';
  ui.show('streakWin'); startSun();
  setTimeout(() => { sfx.equip(); buzz(w.cap ? [20, 40, 20, 40, 60] : [15, 30, 15]); }, 450);
}
$('swOk').addEventListener('click', () => { sunAnim = null; afterRunNext(); });

streakBadge(); startSun(); setTimeout(offerRisk, 600);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('menu').hidden){ streakBadge(); startSun(); setTimeout(offerRisk, 400); } });
