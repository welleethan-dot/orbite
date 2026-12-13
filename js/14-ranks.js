// Orbite · Grades et objectifs permanents (2.9)
// Fichiers chargés dans l'ordre de leur numéro ; ils partagent les mêmes variables.

// ---------- grades ----------
// A player starts as « Recrue » and works on the Cadet objectives; finishing ALL the objectives of a grade promotes
// to it and opens the next list. Only the current list is tracked (decision of the owner: everybody starts again,
// even what was done before 2.9 — except cumulative things: games, laps, current streak, skins owned).
// Saved in v2.ranks under its own seal (v2.seal4). Grades will later open levels (« Niveaux », future mode).
const RANKS = [
  {name: 'Cadet de l’espace',   icon: '🧑‍🚀', reward: 5,   promo: 45},
  {name: 'Pilote',              icon: '🚀', reward: 15,  promo: 95},
  {name: 'Commandant de bord',  icon: '🛰️', reward: 40,  promo: 300,  skin: 'commandant'},
  {name: 'Légende de l’espace', icon: '🌌', reward: 100, promo: 1000, skin: 'legende'},
];
const RECRUE = 'Recrue';
let ranks = Object.assign({rank: 0, done: [], inv3: 0, flags: {}}, store.get('v2.ranks', {}));
const saveRanks = () => store.set('v2.ranks', ranks);

// ctx: {run} at the end of a real run, {event} for things done outside a run, {} for a plain check.
const ownedBought = () => SKINS.filter(k => k.price > 0 && owned.includes(k.id)).length;
const OBJECTIVES = [
  // Cadet de l'espace
  {id: 'c1', r: 0, text: 'Terminer le didacticiel', test: c => c.event === 'tuto'},
  {id: 'c2', r: 0, text: 'Atteindre 10 tours', test: c => c.run && c.run.laps >= 10},
  {id: 'c3', r: 0, text: 'Faire son premier entraînement', test: c => c.event === 'train'},
  {id: 'c4', r: 0, text: 'Réussir une série de frôlements x5', test: c => c.run && c.run.chain >= 5},
  {id: 'c5', r: 0, text: 'Jouer 3 jours d’affilée', prog: () => [streak.cur, 3]},
  {id: 'c6', r: 0, text: 'Jouer 30 parties', prog: () => [games, 30]},
  // Pilote
  {id: 'p1', r: 1, text: 'Atteindre 50 tours', test: c => c.run && c.run.laps >= 50},
  {id: 'p2', r: 1, text: 'Tenir une série de 7 jours', prog: () => [streak.cur, 7]},
  {id: 'p3', r: 1, text: 'Réussir une série de frôlements x25', test: c => c.run && c.run.chain >= 25},
  {id: 'p4', r: 1, text: 'Acheter son premier skin', prog: () => [ownedBought(), 1]},
  {id: 'p5', r: 1, text: 'Ramasser 30 éclats en une partie', test: c => c.run && c.run.shards >= 30},
  {id: 'p6', r: 1, text: 'Jouer 200 parties', prog: () => [games, 200]},
  {id: 'p7', r: 1, text: 'Relever ou lancer un défi d’ami', test: c => c.event === 'duel'},
  {id: 'p8', r: 1, text: 'Atteindre l’inversion (50 tours) 3 parties d’affilée', prog: () => [ranks.inv3, 3]},
  // Commandant de bord
  {id: 'm1', r: 2, text: 'Atteindre 130 tours', test: c => c.run && c.run.laps >= 130},
  {id: 'm2', r: 2, text: 'Tenir une série de 30 jours', prog: () => [streak.cur, 30]},
  {id: 'm3', r: 2, text: 'Au moins 55 tours avec une série de frôlements d’exactement x10', test: c => c.run && c.run.laps >= 55 && c.run.chain10},
  {id: 'm4', r: 2, text: '10 000 tours cumulés', prog: () => [lapsTotal, 10000]},
  {id: 'm5', r: 2, text: 'Posséder 4 skins, ou 1 skin légendaire',
    prog: () => [SKINS.some(k => k.rarity === 'Légendaire' && owned.includes(k.id)) ? 4 : owned.filter(id => id !== 'sonde').length, 4]},
  {id: 'm6', r: 2, text: 'Ramasser 60 éclats en une partie', test: c => c.run && c.run.shards >= 60},
  {id: 'm7', r: 2, text: 'Gagner un défi d’ami', test: c => c.event === 'duelWin'},
  {id: 'm8', r: 2, text: 'Survivre aux inversions folles', test: c => c.run && c.run.chaos >= 1},
  // Légende de l'espace
  {id: 'l1', r: 3, text: 'Débloquer un skin Bonus', prog: () => [SKINS.filter(k => k.rarity === 'Bonus' && owned.includes(k.id)).length, 1]},
  {id: 'l2', r: 3, text: 'Réussir toutes les missions du jour pendant 3 semaines', prog: () => [typeof fullStreak === 'function' ? fullStreak() : 0, 21]},   // 21 full days in a row (3.0)
  {id: 'l3', r: 3, text: 'Réussir toutes les missions de la semaine pendant 1 mois', prog: () => [typeof weekStreak === 'function' ? weekStreak() : 0, 4]},   // 4 weeks in a row
  {id: 'l4', r: 3, text: 'Atteindre 123 tours sans ramasser un seul éclat', test: c => c.run && c.run.laps >= 123 && c.run.shards === 0},
  {id: 'l5', r: 3, text: 'Terminer premier de la semaine dans une catégorie du classement', test: c => c.event === 'weekTop'},
  {id: 'l6', r: 3, text: 'Posséder tous les skins de la boutique', prog: () => [ownedBought(), SKINS.filter(k => k.price > 0).length]},
  {id: 'l7', r: 3, text: '??? Atteindre les inversions folles… dans une partie pas comme les autres', test: c => c.run && c.run.laps >= 200 && c.run.hard},
];
const objDone = o => ranks.done.includes(o.id);
const objMet = (o, ctx) => o.soon ? false : o.prog ? (([v, g]) => v >= g)(o.prog()) : !!o.test(ctx);
const currentList = () => OBJECTIVES.filter(o => o.r === ranks.rank);
const rankLabel = () => ranks.rank === 0 ? RECRUE : RANKS[ranks.rank - 1].name;

// Checks the current list; credits each new objective and promotes when the list is complete. Returns what to show.
let rankNews = [];                                 // [{obj} | {promo: rankIndex}] waiting to be shown
function ranksCheck(ctx = {}){
  if (ranks.rank >= RANKS.length) return;
  let changed = false;
  for (const o of currentList()){
    if (objDone(o) || !objMet(o, ctx)) continue;
    ranks.done.push(o.id); changed = true;
    const g = RANKS[ranks.rank].reward; giveGems(g);
    rankNews.push({obj: o, gems: g});
  }
  if (currentList().every(objDone)){                // promotion
    const R = RANKS[ranks.rank]; ranks.rank++; changed = true;
    giveGems(R.promo);
    if (R.skin && !owned.includes(R.skin)){ owned.push(R.skin); store.set('v2.owned', owned); syncSkins(); }
    rankNews.push({promo: ranks.rank - 1, gems: R.promo, skin: R.skin}); setTimeout(syncGrade, 500);
    track('view', {s: 'grade', r: ranks.rank});
    if (ranks.rank < RANKS.length) ranksCheck({});  // the next list may already be met (cumulative objectives)
  }
  if (changed) saveRanks();
}
function giveGems(n){ wallet += n; gemsTotal += n; store.set('v2.wallet', wallet); store.set('v2.gems', gemsTotal); }

// End of a run (called from finishRun). Training only counts for « faire son premier entraînement ».
function ranksAfterRun(){
  if (testRun){ if (testRun.train) ranksCheck({event: 'train'}); return; }
  if (S.tuto) return;
  ranks.inv3 = S.laps >= 50 ? ranks.inv3 + 1 : 0; saveRanks();
  const chainEnd = S.nearChain || 0;                // the last chain ends with the run
  ranksCheck({run: {laps: S.laps, shards: S.shards, chain: S.bestChain || 0, chain10: !!S.chain10 || chainEnd === 10,
    chaos: S.chaosFlips || 0, hard: !!S.hard}});
}
const ranksEvent = ev => { ranksCheck({event: ev}); if (mode === 'menu' && $('menu') && !$('menu').hidden) showRankNews(); };

// ---------- showing it ----------
function showRankNews(next){
  if (!rankNews.length){ if (next) next(); return; }
  const items = rankNews.splice(0), promo = items.find(x => x.promo !== undefined);
  const list = $('rgList'); list.replaceChildren();
  for (const x of items.filter(x => x.obj)){
    const li = document.createElement('li'); const t = document.createElement('span'); t.textContent = x.obj.text.replace(/^\?\?\? /, '');
    const g = document.createElement('b'); g.textContent = '+' + x.gems + ' ◆'; li.append(t, g); list.append(li);
  }
  if (promo){
    const R = RANKS[promo.promo];
    $('rgEyebrow').textContent = 'Promotion'; $('rgIcon').textContent = R.icon;
    $('rgTitle').textContent = `Vous êtes promu ${R.name} !`;
    $('rgPromo').hidden = false;
    $('rgPromo').textContent = `+${fmtN(promo.gems)} ◆` + (promo.skin ? ` · skin ${SKINS.find(k => k.id === promo.skin).name} débloqué` : '') + (promo.promo === 0 ? ' · missions débloquées' : '');
    sfx.record(); buzz([30, 50, 30, 50, 90]);
  } else {
    $('rgEyebrow').textContent = 'Objectif réussi'; $('rgIcon').textContent = RANKS[Math.min(ranks.rank, RANKS.length - 1)].icon;
    $('rgTitle').textContent = items.length > 1 ? `${items.length} objectifs réussis` : 'Objectif réussi';
    $('rgPromo').hidden = true; sfx.equip(); buzz([15, 30, 15]);
  }
  rankNext = next || null;
  ui.show('rankGoal'); ui.stats();
}
let rankNext = null;
$('rgOk').addEventListener('click', () => { const n = rankNext; rankNext = null; if (n) n(); else { ui.show('menu'); ui.stats(); } });

// The « Grade » section of the profile.
function renderRanks(){
  ranksCheck({});
  const top = ranks.rank >= RANKS.length;
  $('pRankIcon').textContent = ranks.rank === 0 ? '🪐' : RANKS[ranks.rank - 1].icon;
  $('pRankName').textContent = rankLabel();
  const list = $('pRankList'); list.replaceChildren();
  if (top){ $('pRankNext').textContent = 'Tous les grades sont à vous.'; $('pRankBar').style.width = '100%'; return; }
  const cur = currentList(), n = cur.filter(objDone).length;
  $('pRankNext').textContent = `Prochain grade : ${RANKS[ranks.rank].icon} ${RANKS[ranks.rank].name} · ${n} / ${cur.length}`;
  $('pRankBar').style.width = (n/cur.length*100).toFixed(1) + '%';
  for (const o of cur){
    const li = document.createElement('li'), done = objDone(o); li.className = done ? 'done' : o.soon ? 'soon' : '';
    const t = document.createElement('span'); t.textContent = o.text;
    const p = document.createElement('small');
    if (done) p.textContent = '✓';
    else if (o.soon) p.textContent = 'bientôt';
    else if (o.prog){ const [v, g] = o.prog(); p.textContent = `${fmtN(Math.min(v, g))} / ${fmtN(g)}`; }
    li.append(t, p); list.append(li);
  }
}

// Rank skins can only come from a promotion (hand-edited saves lose them).
(function guardRankSkins(){
  if (TEST_TOOLS) return;                         // test address: « Tous les skins » keeps them
  let fixed = false;
  RANKS.forEach((R, i) => { if (R.skin && owned.includes(R.skin) && ranks.rank <= i){ owned = owned.filter(id => id !== R.skin); fixed = true; } });
  if (owned.includes('regulus') && streak.best < 365){ owned = owned.filter(id => id !== 'regulus'); fixed = true; }   // Régulus: one-year streak only
  if (fixed){ store.set('v2.owned', owned); if (!owned.includes(equipped)){ equipped = 'sonde'; store.set('v2.skin', equipped); } }
})();

// First place of a finished week in one of the leaderboard categories (checked on the server).
async function checkWeekTop(){
  if (!pseudo || ranks.rank !== 3 || objDone(OBJECTIVES.find(o => o.id === 'l5'))) return;
  try { if (await rpc('weekly_wins', {p_id: playerId}) > 0) ranksEvent('weekTop'); } catch(e){}
}
setTimeout(() => { ranksCheck({}); checkWeekTop(); if (mode === 'menu' && !$('menu').hidden) showRankNews(); }, 1200);

// The grade, shown on the public profile (2.9.1). Sent when it changes, once there is a pseudo (display only).
async function syncGrade(){
  if (!pseudo || store.get('v2.gradeSent', -1) === ranks.rank) return;
  try { await rpc('set_grade', {p_id: playerId, p_grade: ranks.rank}); store.set('v2.gradeSent', ranks.rank); } catch(e){}
}
setTimeout(syncGrade, 2600);
