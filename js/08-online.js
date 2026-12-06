// Orbite · Classement en ligne (Supabase), pseudo
// Fichiers chargés dans l'ordre de leur numéro ; ils partagent les mêmes variables.

// ---------- online leaderboard (Supabase) ----------
// The game only calls 3 server functions; every check is done on the server (see supabase/schema.sql).
// The publishable key is public by design: the tables themselves are closed to it.
const SUPA_URL = 'https://gnltdkmweifqfceapwws.supabase.co', SUPA_KEY = 'sb_publishable_EUpYNzgX8BLXItnegCevXw_oPxFBuIz';
async function rpc(fn, args){
  let r;
  try { r = await fetch(`${SUPA_URL}/rest/v1/rpc/${fn}`, {method: 'POST', headers: {apikey: SUPA_KEY, 'Content-Type': 'application/json'}, body: JSON.stringify(args)}); }
  catch(e){ const err = new Error('reseau'); err.code = 'reseau'; throw err; }
  const j = await r.json().catch(() => null);
  if (!r.ok){ const err = new Error('erreur'); err.code = (j && j.message) || 'reseau'; throw err; }
  return j;
}
function newId(){
  try { return crypto.randomUUID(); } catch(e){}
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}
let playerId = store.get('v2.pid', null); if (!playerId){ playerId = newId(); store.set('v2.pid', playerId); }
let pseudo = store.get('v2.pseudo', null);
let pending = store.get('v2.pending', []);      // runs not sent yet (no pseudo yet, or no connection)
let flushing = null;

function queueScore(){
  pending.push({l: S.laps, d: Math.round(S.t*10)/10, g: S.shards, c: S.bestChain || 0});
  pending = pending.slice(-20); store.set('v2.pending', pending);
  flushScores();
}
// Send waiting runs one by one (the server accepts one run every 3 s per player).
function flushScores(){
  if (flushing) return flushing;
  if (!pseudo || !pending.length) return Promise.resolve();
  flushing = (async () => {
    while (pending.length){
      const s = pending[0];
      try { await rpc('submit_score', {p_id: playerId, p_laps: s.l, p_duration: s.d, p_gems: s.g, p_best_chain: s.c, p_version: APP_VERSION}); }
      catch(e){
        if (e.code === 'reseau'){ break; }                                   // offline: retry later
        if (e.code === 'trop_rapide'){ await new Promise(r => setTimeout(r, 3300)); continue; }
        if (e.code === 'joueur_inconnu'){ pseudo = null; store.set('v2.pseudo', null); break; }
        // score_impossible or anything else: this run is dropped
      }
      pending.shift(); store.set('v2.pending', pending);
      if (pending.length) await new Promise(r => setTimeout(r, 3300));
    }
  })().finally(() => { flushing = null; });
  return flushing;
}
addEventListener('online', () => flushScores());
document.addEventListener('visibilitychange', () => { if (!document.hidden) flushScores(); });
setTimeout(flushScores, 1500);

// End of a run: rank of the week, or an invitation to pick a pseudo.
let lastRunRank = null;
async function showOverRank(){
  lastRunRank = null;
  const out = $('overRank'), ask = $('overPseudo');
  out.hidden = true; ask.hidden = true;
  if (testRun) return;
  if (!pseudo){ ask.hidden = false; return; }
  await flushScores();
  if (pending.length){ out.textContent = 'Partie enregistrée : elle sera envoyée au classement dès que vous serez en ligne.'; out.hidden = false; return; }
  try {
    const rows = await rpc('get_leaderboard', {p_sort: 'laps', p_period: 'week', p_me: playerId, p_limit: 1});
    const me = rows.find(r => r.is_me);
    if (me) lastRunRank = me.rank;
    if (me && mode === 'over'){ out.textContent = `${me.rank}${me.rank == 1 ? 'er' : 'e'} du classement cette semaine`; out.hidden = false; }
  } catch(e){}
}

// ----- pseudo -----
let pseudoBack = 'menu', pinfo = null, pseudoConfirm = false;   // pinfo: {pseudo, free, ad_ok, next_reset}
const MONTHS = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const fmtReset = iso => { const [y, m, d] = iso.split('-').map(Number); return (d === 1 ? '1er' : d) + ' ' + MONTHS[m - 1]; };
// 2.9.6: one free change, for good; after that, one change a month for 3 ads (checked on the server).
const pFree = i => !!i && (i.free ?? i.changes_left > 0), pAd = i => !!i && !pFree(i) && !!i.ad_ok;
const pseudoShort = i => !i ? '' : pFree(i) ? '1 changement gratuit' : pAd(i) ? 'Changement suivant : 3 pubs' : `Prochain changement le ${fmtReset(i.next_reset)}`;
const pseudoLong = i => !i ? '' : pFree(i) ? 'Il vous reste 1 changement de pseudo gratuit.'
  : pAd(i) ? 'Changement suivant : 3 publicités, une fois par mois.' : `Prochain changement possible le ${fmtReset(i.next_reset)}.`;
async function loadPlayerInfo(){ if (!pseudo) return null; try { pinfo = await rpc('player_info', {p_id: playerId}); } catch(e){} return pinfo; }
const PSEUDO_ERR = {
  pseudo_invalide: "De 3 à 16 caractères : lettres, chiffres, espace, point, tiret ou _.",
  pseudo_interdit: "Ce pseudo n'est pas autorisé. Choisissez-en un autre.",
  pseudo_pris: "Ce pseudo est déjà pris. Choisissez-en un autre.",
  pseudo_limite: "Vous avez déjà changé de pseudo ce mois-ci.",
  pseudo_pub: "Votre changement gratuit est déjà utilisé.",
  reseau: "Pas de connexion. Réessayez quand vous serez en ligne.",
};
function pseudoReset(){ pseudoConfirm = false; $('pseudoOk').textContent = 'VALIDER'; }
function openPseudo(back){
  pseudoBack = back; $('pseudoInput').value = pseudo || ''; $('pseudoErr').textContent = '';
  pseudoReset(); $('pseudoInfo').textContent = pseudo ? pseudoLong(pinfo) : '';
  ui.show('pseudoBox'); setTimeout(() => { try { $('pseudoInput').focus(); } catch(e){} }, 50);
}
async function submitPseudo(){
  const v = $('pseudoInput').value.replace(/\s+/g, ' ').trim();
  if (!/^[A-Za-z0-9À-ÖØ-öø-ÿ _.\-]{3,16}$/.test(v)){ $('pseudoErr').textContent = PSEUDO_ERR.pseudo_invalide; return; }
  if (!pseudo || v === pseudo) return sendPseudo(v, false);
  // Changing an existing pseudo: say what it costs first, then confirm.
  if (!pseudoConfirm){
    const old = `« ${pseudo} » s'affichera comme ancien pseudo pendant 30 jours.`;
    if (pFree(pinfo) || !pinfo){ pseudoConfirm = 'free'; $('pseudoOk').textContent = 'CONFIRMER';
      $('pseudoInfo').textContent = `Changer de pseudo ? C'est votre seul changement gratuit. ${old}`; return; }
    if (pAd(pinfo)){ pseudoConfirm = 'ad'; $('pseudoOk').textContent = 'REGARDER 3 PUBS';
      $('pseudoInfo').textContent = `Votre changement gratuit est déjà utilisé. Regardez 3 publicités pour changer de pseudo (une fois par mois). ${old}`; return; }
    $('pseudoErr').textContent = PSEUDO_ERR.pseudo_limite + ' ' + pseudoLong(pinfo); return;
  }
  if (pseudoConfirm === 'ad'){
    watchAds(3, 'pseudo', ok => {
      ui.show('pseudoBox');
      if (ok) sendPseudo(v, true);
      else { pseudoReset(); $('pseudoInfo').textContent = 'Publicités interrompues : votre pseudo n’a pas changé.'; }
    });
    return;
  }
  return sendPseudo(v, false);
}
async function sendPseudo(v, ad){
  $('pseudoOk').disabled = true; $('pseudoErr').textContent = '';
  try {
    pseudo = await rpc('set_pseudo', ad ? {p_id: playerId, p_pseudo: v, p_ad: true} : {p_id: playerId, p_pseudo: v}); store.set('v2.pseudo', pseudo); await loadPlayerInfo(); syncSkins(); if (typeof syncGrade === 'function') syncGrade();
    sfx.go(); flushScores();
    if (pseudoBack === 'board') openBoard(); else if (pseudoBack === 'over'){ ui.show('over'); showOverRank(); } else if (pseudoBack === 'settings') openSettings(); else ui.show('menu');
  } catch(e){
    let m = PSEUDO_ERR[e.code] || "Une erreur est survenue. Réessayez.";
    if (e.code === 'pseudo_limite' || e.code === 'pseudo_pub'){ await loadPlayerInfo(); m += ' ' + pseudoLong(pinfo); }
    $('pseudoErr').textContent = m; pseudoReset();
  }
  $('pseudoOk').disabled = false;
}
$('pseudoOk').addEventListener('click', submitPseudo);
$('pseudoInput').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') submitPseudo(); });
$('pseudoInput').addEventListener('input', () => { pseudoReset(); $('pseudoErr').textContent = ''; $('pseudoInfo').textContent = pseudo ? pseudoLong(pinfo) : ''; });
$('pseudoLater').addEventListener('click', () => { if (pseudoBack === 'board') openBoard(); else if (pseudoBack === 'settings') openSettings(); else ui.show(pseudoBack === 'over' ? 'over' : 'menu'); });
$('overPseudo').addEventListener('click', () => openPseudo('over'));

// ----- leaderboard screen -----
let boardSort = store.get('boardSort', 'laps'), boardPeriod = store.get('boardPeriod', 'week'), boardReq = 0;
function boardTabs(){
  for (const b of document.querySelectorAll('#boardPeriod button')) b.setAttribute('aria-pressed', String(b.dataset.p === boardPeriod));
  for (const b of document.querySelectorAll('#boardSort .chip')) b.setAttribute('aria-pressed', String(b.dataset.s === boardSort));
  $('boardNote').textContent = boardPeriod === 'week' ? 'Remis à zéro chaque lundi' : 'Depuis le lancement du classement';
}
function boardMe(){
  const box = $('boardMe'); box.replaceChildren();
  if (pseudo){
    const t = document.createElement('span'); t.append('Vous jouez en tant que '); const b = document.createElement('b'); b.textContent = pseudo; t.append(b);
    const c = document.createElement('button'); c.className = 'link'; c.textContent = 'Changer'; c.addEventListener('click', () => openPseudo('board'));
    const n = document.createElement('small'); n.className = 'lbn';
    if (pinfo) n.textContent = pseudoShort(pinfo);
    box.append(t, c, n);
  } else {
    const c = document.createElement('button'); c.className = 'pill buy'; c.textContent = 'Choisir un pseudo pour apparaître';
    c.addEventListener('click', () => openPseudo('board')); box.append(c);
  }
}
async function loadBoard(){
  const id = ++boardReq, list = $('boardList'), msg = $('boardMsg');
  boardTabs(); list.replaceChildren(); msg.textContent = 'Chargement…';
  try {
    await flushScores();
    const rows = await rpc('get_leaderboard', {p_sort: boardSort, p_period: boardPeriod, p_me: playerId, p_limit: 50});
    if (id !== boardReq) return;
    msg.textContent = rows.length ? '' : (boardPeriod === 'week' ? 'Aucune partie cette semaine. Soyez le premier !' : 'Aucune partie pour l\'instant. Soyez le premier !');
    let prev = 0;
    for (const r of rows){
      const li = document.createElement('li');
      li.className = (r.is_me ? 'me ' : '') + (r.rank <= 3 ? 'r' + r.rank : '') + (r.rank > prev + 1 && prev ? ' sep' : '');
      prev = r.rank;
      const rk = document.createElement('span'); rk.className = 'rk'; rk.textContent = r.rank;
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = r.pseudo;           // text only: no HTML from players
      const val = document.createElement('span'); val.className = 'val';
      val.textContent = boardSort === 'gems' ? r.gems + ' ◆' : boardSort === 'chain' ? 'x' + r.best_chain : r.laps;
      const sm = document.createElement('small');
      const parts = [];
      if (r.old_pseudo){ const w = document.createElement('span'); w.className = 'was'; w.textContent = 'anciennement ' + r.old_pseudo; sm.append(w); }
      if (boardSort !== 'laps') parts.push(r.laps + ' tours');
      parts.push(fmtTime(r.duration));
      if (boardSort !== 'gems') parts.push(r.gems + ' ◆');
      if (boardSort !== 'chain' && r.best_chain) parts.push('série x' + r.best_chain);
      sm.append(parts.join(' · '));
      li.append(rk, nm, val, sm); list.append(li);
      li.setAttribute('role', 'button'); li.tabIndex = 0; li.setAttribute('aria-label', 'Voir le profil de ' + r.pseudo);
      const go = () => { sfx.ui(); openPlayer(r.pseudo); };
      li.addEventListener('click', go); li.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); go(); } });
    }
  } catch(e){ if (id === boardReq) msg.textContent = 'Impossible de charger le classement. Vérifiez votre connexion.'; }
}
function openBoard(){ track('view', {s: 'board'}); syncSkins(); boardMe(); ui.show('board'); loadBoard(); loadPlayerInfo().then(() => { if (!$('board').hidden) boardMe(); }); }
$('boardBtn').addEventListener('click', openBoard);
$('boardClose').addEventListener('click', () => { ui.show('menu'); ui.stats(); });
$('boardPeriod').addEventListener('click', e => { const b = e.target.closest('button'); if (b){ boardPeriod = b.dataset.p; store.set('boardPeriod', boardPeriod); loadBoard(); } });
$('boardSort').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b){ boardSort = b.dataset.s; store.set('boardSort', boardSort); loadBoard(); } });

// ----- skins shared with the other players (2.3) -----
// Sent when they change (and once a pseudo exists). The server keeps only known skins.
let skinsTimer = 0;
function syncSkins(){
  clearTimeout(skinsTimer);
  skinsTimer = setTimeout(async () => {
    if (!pseudo) return;
    const list = SKINS.map(k => k.id).filter(id => owned.includes(id)), sig = equipped + '|' + list.join(',');
    if (store.get('v2.skinsSent', '') === sig) return;
    try { await rpc('set_skins', {p_id: playerId, p_skin: equipped, p_skins: list}); store.set('v2.skinsSent', sig); }
    catch(e){ if (e.code === 'trop_rapide') syncSkins(); }               // otherwise: next time
  }, 1200);
}
setTimeout(syncSkins, 2500);

// ----- another player's profile, opened from the leaderboard (2.3) -----
let plSkin = null, plReq = 0;
async function openPlayer(name){
  track('view', {s: 'player'});
  const id = ++plReq;
  plSkin = null; $('plName').textContent = name; $('plWas').textContent = ''; $('plSince').textContent = '';
  $('plPerf').hidden = $('plColl').hidden = true; $('plMsg').textContent = 'Chargement…';
  ui.show('player'); startAnim();
  let p;
  try { p = await rpc('player_profile', {p_pseudo: name}); }
  catch(e){ if (id === plReq) $('plMsg').textContent = 'Profil indisponible pour le moment. Vérifiez votre connexion.'; return; }
  if (id !== plReq) return;
  if (!p){ $('plMsg').textContent = 'Ce joueur a changé de pseudo.'; return; }
  $('plMsg').textContent = '';
  $('plName').textContent = p.pseudo;                                    // text only: no HTML from players
  $('plWas').textContent = p.old_pseudo ? 'anciennement ' + p.old_pseudo : '';
  const g = Number.isInteger(p.grade) ? p.grade : null;                  // grade (2.9.1), null until the player updates
  $('plGrade').hidden = g === null;
  if (g !== null) $('plGrade').textContent = g === 0 ? '🪐 Recrue' : RANKS[g - 1].icon + ' ' + RANKS[g - 1].name;
  $('plBest').textContent = fmtInt(p.best) + ' tours';
  $('plBestDate').textContent = p.best_date ? 'le ' + fmtDate(p.best_date) : '';
  $('plRank').textContent = p.best ? p.rank + (p.rank == 1 ? 'er' : 'e') : '—';
  $('plChain').textContent = 'x' + (p.best_chain || 0);
  $('plGems').textContent = fmtInt(p.best_gems) + ' ◆';
  $('plGames').textContent = fmtInt(p.games);
  $('plPerf').hidden = false;
  const box = $('plSkins'); box.replaceChildren();
  const has = Array.isArray(p.skins) ? p.skins : null;
  plSkin = has && SKINS.some(k => k.id === p.skin) ? p.skin : 'sonde';
  startAnim();                                                            // his skin, turning around the avatar
  if (has){
    for (const sk of SKINS){ const cv = document.createElement('canvas'); cv.title = sk.name; if (!has.includes(sk.id)) cv.className = 'off'; box.append(cv); drawSkinBadge(cv, sk); }
    const cur = SKINS.find(k => k.id === plSkin);
    $('plSkinCount').textContent = `Skins : ${has.filter(id => SKINS.some(k => k.id === id)).length} / ${SKINS.length} · équipé : ${cur.name}`;
  } else $('plSkinCount').textContent = 'Ses skins s\'afficheront après sa prochaine mise à jour du jeu.';
  $('plColl').hidden = false;
  $('plSince').textContent = p.since ? 'Dans le classement depuis le ' + fmtDate(p.since) : '';
}
$('plClose').addEventListener('click', () => ui.show('board'));

// ----- anonymous statistics (2.6) -----
// No pseudo, no player id: a separate random number (anonId) only links a device's events together.
// Events wait on the device (v2.events) and are sent in small batches: at the end of a run, when the app is put
// away, and at start. Nothing is recorded or sent when the player turns statistics off (Confidentialité).
let anonId = store.get('v2.aid', null); if (!anonId){ anonId = newId(); store.set('v2.aid', anonId); }
let events = store.get('v2.events', []), sendingEvents = null;
const PLATFORM = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios'
  : /Android/.test(navigator.userAgent) ? 'android' : 'desktop';
const INSTALLED = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
function track(kind, data = {}){
  if (!settings.stats) return;
  events.push({k: kind, d: data, at: new Date().toISOString()});
  events = events.slice(-200); store.set('v2.events', events);
}
function sendEvents(){
  if (sendingEvents || !settings.stats || !events.length) return sendingEvents || Promise.resolve();
  const batch = events.slice(0, 50);
  sendingEvents = rpc('log_events', {p_aid: anonId, p_version: APP_VERSION + (STORE_PREFIX === 'orbite.' ? '' : '-test'),
      p_platform: PLATFORM + (INSTALLED ? '-app' : ''), p_events: batch})
    .then(() => { events = events.slice(batch.length); store.set('v2.events', events); })
    .catch(e => { if (e.code !== 'reseau' && e.code !== 'trop_rapide'){ events = events.slice(batch.length); store.set('v2.events', events); } })   // refused: dropped
    .finally(() => { sendingEvents = null; });
  return sendingEvents;
}
track('open', {sound: !muted, vib: settings.vib, lowfx: settings.lowfx, clock: settings.clock, pseudo: !!pseudo, games, best});
document.addEventListener('visibilitychange', () => { if (document.hidden) sendEvents(); });
setTimeout(sendEvents, 3000);
