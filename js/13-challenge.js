// Orbite · Défis entre amis (2.8)
// Fichiers chargés dans l'ordre de leur numéro ; ils partagent les mêmes variables.

// ---------- rules ----------
// Sharing a run that beat the player's own record creates a challenge (server: create_challenge, record checked there).
// The link carries only a random code (?defi=xxxxxxxx). The friend gets ONE run to beat it (challenge_start, recorded
// on the server). Winning gives CHALLENGE_PRIZE crystals; the winner chooses how many to give back to the challenger
// (challenge_claim), who receives them the next time the game opens (challenge_gifts).
const CHALLENGE_PRIZE = 100, CHALLENGE_MIN = 50;   // a challenge needs a record of 50 laps or more (2.8.1, also checked on the server)
let challenge = store.get('v2.challenge', null);   // {code, from, laps, state: 'new' | 'armed' | 'done'}
let challengeArmed = false;                       // the next start() is the challenge run
const saveChallenge = () => store.set('v2.challenge', challenge);

// ---------- the link ----------
(function readLink(){
  let code = null;
  try { code = new URLSearchParams(location.search).get('defi'); } catch(e){}
  if (!code) return;
  try { history.replaceState(null, '', location.pathname); } catch(e){}   // a reload must not open it again
  code = code.toLowerCase();
  if (!/^[0-9a-f]{8}$/.test(code)) return;
  if (!challenge || challenge.code !== code) { challenge = {code, state: 'new'}; saveChallenge(); }
  setTimeout(openChallenge, 400);
})();

// ---------- invitation ----------
async function openChallenge(){
  if (!challenge) return;
  const msg = $('chMsg'), go = $('chGo');
  $('chTitle').textContent = challenge.from ? `Défi de ${challenge.from}` : 'Défi';
  $('chGoal').textContent = challenge.laps ? `Battez ${challenge.laps} tours en une seule partie` : '';
  msg.textContent = 'Chargement…'; go.hidden = true; ui.show('challenge');
  let info;
  try { info = await rpc('challenge_info', {p_code: challenge.code, p_id: playerId}); }
  catch(e){ msg.textContent = 'Connexion nécessaire pour relever le défi.'; return; }
  if (!info){ msg.textContent = 'Ce défi n’existe pas.'; challenge = null; saveChallenge(); return; }
  challenge.from = info.pseudo; challenge.laps = info.laps; saveChallenge(); challengeChip();
  $('chTitle').textContent = `Défi de ${info.pseudo}`;                     // text only: no HTML from players
  $('chGoal').textContent = `Battez ${info.laps} tours en une seule partie`;
  if (info.mine){ msg.textContent = 'C’est votre propre défi : envoyez ce lien à vos amis !'; return; }
  if (info.expired){ msg.textContent = 'Ce défi a expiré.'; challenge.state = 'done'; saveChallenge(); return; }
  if (info.tried || challenge.state === 'done'){ msg.textContent = 'Vous avez déjà joué votre partie pour ce défi.'; challenge.state = 'done'; saveChallenge(); return; }
  msg.textContent = `Une seule partie. Si vous battez ${info.laps} tours, vous gagnez ${CHALLENGE_PRIZE} ◆ et vous choisissez combien en offrir à ${info.pseudo}.`;
  go.hidden = false; go.disabled = false;
  track('view', {s: 'defi'});
}
$('chGo').addEventListener('click', async () => {
  $('chGo').disabled = true;
  try { await rpc('challenge_start', {p_code: challenge.code, p_id: playerId}); }
  catch(e){
    $('chGo').hidden = true;
    $('chMsg').textContent = e.code === 'deja_tente' ? 'Vous avez déjà joué votre partie pour ce défi.'
      : e.code === 'defi_expire' ? 'Ce défi a expiré.' : e.code === 'ton_defi' ? 'C’est votre propre défi.'
      : 'Connexion nécessaire pour relever le défi.';
    if (['deja_tente', 'defi_expire'].includes(e.code)){ challenge.state = 'done'; saveChallenge(); }
    return;
  }
  challenge.state = 'armed'; saveChallenge(); challengeArmed = true; ranksCheck({event: 'duel'});
  playPressed();                                  // a brand-new player gets the tutorial first, then the challenge run
});
$('chLater').addEventListener('click', () => { ui.show('menu'); ui.stats(); });
// On the home screen, while a challenge waits to be played.
function challengeChip(){
  const on = !!(challenge && challenge.state === 'new' && challenge.from);
  $('chChip').hidden = !on; if (on) $('chChip').textContent = `Défi de ${challenge.from} : ${challenge.laps} tours`;
}
$('chChip').addEventListener('click', openChallenge);
challengeChip();
// Called at the end of start(): marks the challenge run.
function challengeHook(){
  if (!challengeArmed || testRun || !challenge) return;
  challengeArmed = false;
  S.challenge = {code: challenge.code, laps: challenge.laps, from: challenge.from};
  $('testTag').hidden = false; $('testTag').textContent = `Défi de ${challenge.from} · ${challenge.laps} tours`;
}

// ---------- end of the challenge run ----------
// Screens shown after a run, one after the other, before the game-over screen.
let afterRun = [];
function afterRunNext(){ const f = afterRun.shift(); if (f) f(); else ui.show('over'); }
function challengeEnd(){                          // from finishRun: returns a step for afterRun, or null
  const c = S.challenge; if (!c) return null;
  challenge.state = 'done'; saveChallenge();
  const won = S.laps > c.laps;
  $('overChallenge').hidden = false;
  $('overChallenge').textContent = won ? `Défi de ${c.from} relevé : ${S.laps} tours contre ${c.laps} !` : `Défi de ${c.from} raté : ${S.laps} tours sur ${c.laps}.`;
  if (!won) return null;
  const run = {code: c.code, from: c.from, target: c.laps, laps: S.laps, dur: Math.round(S.t*10)/10};
  return () => showChallengeWin(run);
}
function giftText(){
  const g = +$('cwGift').value;
  $('cwSplit').textContent = `Vous gardez ${CHALLENGE_PRIZE - g} ◆ · ${pendingWin.from} reçoit ${g} ◆`;
}
let pendingWin = null;
function showChallengeWin(run){
  pendingWin = run;
  $('cwScore').textContent = `${run.laps} tours contre ${run.target} pour ${run.from}`;
  $('cwAsk').textContent = `Combien en offrir à ${run.from} ?`;
  $('cwGift').value = 0; giftText(); $('cwMsg').textContent = ''; $('cwOk').disabled = false;
  ui.show('challengeWin'); sfx.record(); buzz([20, 40, 20, 40, 60]);
}
$('cwGift').addEventListener('input', giftText);
async function claimWin(run){                     // returns the crystals kept, or null if it must wait for the network
  try { return await rpc('challenge_claim', {p_code: run.code, p_id: playerId, p_laps: run.laps, p_duration: run.dur, p_gift: run.gift}); }
  catch(e){ if (e.code === 'reseau') return null; return 0; }               // refused by the server: nothing to give
}
function creditWin(kept){
  if (kept > 0){ wallet += kept; gemsTotal += kept; store.set('v2.wallet', wallet); store.set('v2.gems', gemsTotal); ui.stats(); }
}
$('cwOk').addEventListener('click', async () => {
  const run = {...pendingWin, gift: +$('cwGift').value};
  $('cwOk').disabled = true; $('cwMsg').textContent = 'Envoi…';
  const kept = await claimWin(run);
  if (kept === null){                             // offline: claimed at the next start
    store.set('v2.challengeClaim', run);
    $('cwMsg').textContent = 'Pas de connexion : vos éclats arriveront dès que vous serez en ligne.';
    setTimeout(afterRunNext, 1600); return;
  }
  creditWin(kept); sfx.piggy(); track('view', {s: 'defi_gagne', gift: run.gift}); ranksCheck({event: 'duelWin'});
  afterRunNext();
});
setTimeout(async () => {                          // a win that could not be sent yet
  const run = store.get('v2.challengeClaim', null); if (!run) return;
  const kept = await claimWin(run); if (kept === null) return;
  store.set('v2.challengeClaim', null); creditWin(kept);
}, 2000);

// ---------- gifts for the challenger ----------
let gifts = [];
async function checkGifts(){
  if (!pseudo) return;
  try { gifts = gifts.concat(await rpc('challenge_gifts', {p_id: playerId}) || []); } catch(e){ return; }
  showGift();
}
function showGift(){
  if (!gifts.length || mode !== 'menu' || $('menu').hidden) return;   // only on the home screen, never over another screen
  const g = gifts[0];
  $('gfTitle').textContent = `${g.pseudo} a relevé votre défi !`;
  $('gfScore').textContent = `${g.laps} tours contre vos ${g.target}`;
  $('gfGift').textContent = g.gift > 0 ? `et vous offre ${g.gift} ◆` : 'et a gardé tous les éclats cette fois.';
  ui.show('gift');
}
$('gfOk').addEventListener('click', () => {
  const g = gifts.shift();
  if (g && g.gift > 0){ wallet += g.gift; gemsTotal += g.gift; store.set('v2.wallet', wallet); store.set('v2.gems', gemsTotal); sfx.piggy(); }
  ui.show('menu'); ui.stats();
  if (gifts.length) setTimeout(showGift, 300);
});
setTimeout(checkGifts, 3500);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(checkGifts, 1500); });

// ---------- sharing a record as a challenge ----------
async function challengeLink(laps){               // a link, or null (no pseudo, offline, record not on the server…)
  if (!pseudo || laps < CHALLENGE_MIN) return null;
  try { await flushScores(); const code = await rpc('create_challenge', {p_id: playerId, p_laps: laps}); ranksCheck({event: 'duel'}); return GAME_URL + '?defi=' + code; }
  catch(e){ return null; }
}
