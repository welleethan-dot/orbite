#!/usr/bin/env node
// Tests automatiques d'Orbite : rejouent tout le jeu sur téléphones simulés avant chaque publication.
//
//   python3 tools/build.py && node tests/run.js          (depuis la racine du dépôt)
//   node tests/run.js classement profil                  (seulement les tests dont le nom contient ces mots)
//
// - Le serveur Supabase est SIMULÉ (aucun score n'est écrit dans le vrai classement).
// - Les fichiers servis reçoivent un petit accès de test (window.__t) : il n'existe jamais dans le jeu publié.
// - Nécessite Playwright (require('playwright')) avec Chromium installé.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const {chromium, devices} = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')).version;
const SUPA = 'https://gnltdkmweifqfceapwws.supabase.co/**';
const HOOK = `window.__t = {get S(){ return S; }, get lanes(){ return lanes; }, get unit(){ return unit; }, get best(){ return best; },
  hop: () => hop(), seal: () => seal(), fx: () => fxLevel(), tutoEnter: i => tutoEnter(i)};`;

// ---------- petit serveur de fichiers (avec l'accès de test injecté) ----------
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json'};
function serve(){
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end('404'); }
    let body = fs.readFileSync(file);
    const ext = path.extname(file);
    if (ext === '.html' || ext === '.js'){
      const txt = body.toString('utf8');
      if (/^S = fresh\(\);$/m.test(txt)) body = Buffer.from(txt.replace(/^S = fresh\(\);$/m, 'S = fresh();\n' + HOOK));
    }
    res.writeHead(200, {'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'no-store'});
    res.end(body);
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}

// ---------- serveur Supabase simulé ----------
function fakeSupabase(){
  const db = {players: {}, changes: {}, scores: [], skins: {}, grades: {}, events: [], challenges: {}, runs: {}, offline: false, calls: []};
  db.handler = async route => {
    if (db.offline) return route.abort('internetdisconnected');
    const fn = route.request().url().split('/rpc/')[1], a = JSON.parse(route.request().postData() || '{}');
    db.calls.push(fn);
    const ok = x => route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(x)});
    const ko = m => route.fulfill({status: 400, contentType: 'application/json', body: JSON.stringify({message: m})});
    if (fn === 'set_pseudo'){
      if (/connard/i.test(a.p_pseudo)) return ko('pseudo_interdit');
      if (Object.entries(db.players).some(([k, v]) => k !== a.p_id && v.toLowerCase() === a.p_pseudo.toLowerCase())) return ko('pseudo_pris');
      const ch = db.changes[a.p_id] = db.changes[a.p_id] || {free: false, ad: false};   // 2.9.6: 1 free change, then 1 a month for ads
      if (db.players[a.p_id] && db.players[a.p_id] !== a.p_pseudo){
        if (!ch.free) ch.free = true;
        else if (!a.p_ad) return ko('pseudo_pub');
        else if (ch.ad) return ko('pseudo_limite');
        else ch.ad = true;
      }
      db.players[a.p_id] = a.p_pseudo; return ok(a.p_pseudo);
    }
    if (fn === 'player_info'){ const ch = db.changes[a.p_id] || {}; return ok(db.players[a.p_id] ? {pseudo: db.players[a.p_id], free: !ch.free, ad_ok: !ch.ad, changes_left: ch.free ? 0 : 1, next_reset: '2027-01-01'} : null); }
    if (fn === 'log_events'){ for (const e of a.p_events) db.events.push({...e, aid: a.p_aid, platform: a.p_platform, version: a.p_version}); return ok(a.p_events.length); }
    if (fn === 'create_challenge'){
      const mine = db.scores.filter(s => s.p_id === a.p_id).map(s => s.p_laps);
      if (!db.players[a.p_id]) return ko('joueur_inconnu'); if (a.p_laps < 50 || a.p_laps > Math.max(0, ...mine)) return ko('record_inconnu');
      const code = Object.keys(db.challenges).find(k => db.challenges[k].creator === a.p_id && db.challenges[k].laps === a.p_laps)
        || Math.random().toString(16).slice(2, 10).padEnd(8, '0');
      db.challenges[code] = {creator: a.p_id, laps: a.p_laps}; return ok(code);
    }
    if (fn === 'challenge_info'){ const c = db.challenges[a.p_code]; if (!c) return ok(null);
      return ok({pseudo: db.players[c.creator], laps: c.laps, expired: false, mine: c.creator === a.p_id, tried: !!db.runs[a.p_code + a.p_id]}); }
    if (fn === 'challenge_start'){ const c = db.challenges[a.p_code]; if (!c) return ko('defi_inconnu'); if (c.creator === a.p_id) return ko('ton_defi');
      if (db.runs[a.p_code + a.p_id]) return ko('deja_tente'); db.runs[a.p_code + a.p_id] = {code: a.p_code, player: a.p_id}; return ok(true); }
    if (fn === 'challenge_claim'){ const c = db.challenges[a.p_code], r = db.runs[a.p_code + a.p_id];
      if (!r) return ko('pas_commence'); if (r.won) return ko('deja_gagne'); if (a.p_laps <= c.laps) return ko('score_impossible');
      Object.assign(r, {won: true, laps: a.p_laps, gift: a.p_gift}); return ok(100 - a.p_gift); }
    if (fn === 'challenge_gifts'){ const out = [];
      for (const r of Object.values(db.runs)){ const c = db.challenges[r.code]; if (c.creator === a.p_id && r.won && !r.collected){ r.collected = true; out.push({pseudo: db.players[r.player] || 'Un ami', laps: r.laps, target: c.laps, gift: r.gift}); } }
      return ok(out); }
    if (fn === 'weekly_wins') return ok(db.weekWins || 0);
    if (fn === 'set_grade'){ if (!db.players[a.p_id]) return ko('joueur_inconnu'); db.grades[a.p_id] = a.p_grade; return ok(true); }
    if (fn === 'set_skins'){ if (!db.players[a.p_id]) return ko('joueur_inconnu'); db.skins[a.p_id] = {skin: a.p_skin, skins: a.p_skins}; return ok(true); }
    if (fn === 'player_profile'){
      const id = Object.keys(db.players).find(k => db.players[k].toLowerCase() === String(a.p_pseudo).toLowerCase()); if (!id) return ok(null);
      const mine = db.scores.filter(s => s.p_id === id), max = k => Math.max(0, ...mine.map(s => s[k]));
      const bests = {}; for (const s of db.scores) bests[s.p_id] = Math.max(bests[s.p_id] || 0, s.p_laps);
      return ok({pseudo: db.players[id], old_pseudo: null, since: '2026-11-25', games: mine.length, laps_total: mine.reduce((x, s) => x + s.p_laps, 0),
        best: max('p_laps'), best_date: '2026-11-26', best_gems: max('p_gems'), best_chain: max('p_best_chain'),
        rank: 1 + Object.values(bests).filter(v => v > max('p_laps')).length, skin: (db.skins[id] || {}).skin || null, skins: (db.skins[id] || {}).skins || null, grade: db.grades[id] ?? null});
    }
    if (fn === 'submit_score'){ if (!db.players[a.p_id]) return ko('joueur_inconnu'); db.scores.push({...a}); return ok(true); }
    if (fn === 'get_leaderboard'){
      const key = {laps: 'p_laps', gems: 'p_gems', chain: 'p_best_chain'}[a.p_sort], bestOf = {};
      for (const s of db.scores) if (!bestOf[s.p_id] || s[key] > bestOf[s.p_id][key]) bestOf[s.p_id] = s;
      const rows = Object.values(bestOf).filter(s => s[key] > 0).sort((x, y) => y[key] - x[key])
        .map((s, i) => ({rank: i + 1, pseudo: db.players[s.p_id], old_pseudo: null, laps: s.p_laps, duration: s.p_duration, gems: s.p_gems, best_chain: s.p_best_chain, is_me: s.p_id === a.p_me}));
      return ok(rows.filter(r => r.rank <= a.p_limit || r.is_me));
    }
    return ko('inconnu');
  };
  return db;
}

// ---------- outils ----------
let BASE, browser;
const URL_OF = {app: () => BASE + '/', beta: () => BASE + '/beta/', claude: () => BASE + '/build/claude.html'};
const PREFIX = {app: 'orbite.', beta: 'orbite-beta.', claude: 'orbite.'};
function check(cond, msg){ if (!cond) throw new Error(msg); }
const wait = ms => new Promise(r => setTimeout(r, ms));

// Ouvre une variante sur un téléphone simulé. opts.store : sauvegarde de départ (scellée via le jeu si opts.seal).
async function open(variant = 'app', opts = {}){
  const ctx = await browser.newContext({...devices[opts.device || 'iPhone 13'], serviceWorkers: opts.sw ? 'allow' : 'block'});
  const db = opts.db || fakeSupabase(); await ctx.route(SUPA, db.handler);
  if (!opts.missions) await ctx.addInitScript(() => { window.__noMissions = true; });   // missions (3.0) only in their own tests
  if (opts.vibrate) await ctx.addInitScript(() => { window.__vib = []; navigator.vibrate = x => { window.__vib.push(x); return true; }; });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const pre = PREFIX[variant];
  await page.goto(URL_OF[variant]());
  const store = Object.assign({tutoDone: true, seenVersion: VERSION}, opts.store || {});
  await page.evaluate(([pre, store, doSeal]) => {
    localStorage.clear();
    if (!('v2.streak' in store)){                 // by default today's sun is already lit: the day's first run does not stop on the streak screen
      const d = new Date(), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      store['v2.streak'] = {cur: 1, best: 1, last: k, played: [k]};
    }
    if (!('v2.ranks' in store)) store['v2.ranks'] = {rank: 4, done: [], inv3: 0};   // by default every grade is earned: objectives never interrupt other tests
    for (const [k, v] of Object.entries(store)) if (v !== undefined) localStorage.setItem(pre + k, JSON.stringify(v));
    if (doSeal) window.__t.seal();
  }, [pre, store, !!opts.seal]);
  await page.reload(); await wait(300);
  return {ctx, page, db, errors, pre, close: () => ctx.close()};
}
async function playUntilOver(page, setup){
  if (await page.isVisible('#again')) await page.tap('#again'); else await page.tap('#play');
  await wait(300);
  if (setup) await page.evaluate(setup);
  await page.waitForSelector('#over:not([hidden])', {timeout: 60000}); await wait(300);
}
const ls = (page, pre, k) => page.evaluate(([pre, k]) => JSON.parse(localStorage.getItem(pre + k)), [pre, k]);

// Mode Multivers (4.0) : pilote automatique. Joue le niveau en cours image par image sur l'horloge des images
// (pas celle de l'audio), sans attendre le temps réel. opts.hops = false : ne touche jamais l'écran.
// En « Propulsion », il maintient ou relâche (levelHold) au lieu de toucher.
async function levelPilot(page, opts = {}){
  return page.evaluate(o => {
    const v = S.lvl; v.frameClock = true; settings.music = false;
    const fixed = v.tl.items.filter(it => !it.chase && !it.aim && it.wall === undefined && (o.comets !== false || !it.comet)).map(it => ({t: it.t, lane: it.comet ? it.lane : 1 - it.lane}));
    const walls = v.tl.items.filter(it => it.wall !== undefined);
    let need = fixed;
    const kinds = new Set();
    const crashes = [], seen = new Set(), zones = new Set(), speeds = new Set(); let wasDead = false;
    for (let i = 0; i < 60*(o.secs || 200); i++){
      if (mode !== 'play' && mode !== 'lvlwin') break;
      if (mode === 'lvlwin' && !document.getElementById('lvlEnd').hidden) break;
      // a chaser, once it has locked an orbit, must find the probe on the other one
      const ch = [...S.rocks.filter(r => r.chase && r.locked && !r.passed).map(r => ({t: r.lt, lane: 1 - r.lane})),
        ...(v.fx || []).filter(f => f.aim && f.locked).map(f => ({t: f.t, lane: 1 - f.lane}))];
      need = ch.length ? [...fixed, ...ch].sort((a, b) => a.t - b.t) : fixed;
      if (mode === 'play' && !(v.wait > 0) && !(v.dead > 0) && o.hops !== false && !(o.until && v.t >= o.until) && v.onde){   // « Onde »: aim at the next gap
        const w = walls.find(w => w.t > v.t - .01); if (w) levelHold(S.r < wallR(w.wall)); kinds.add('onde');
      } else if (mode === 'play' && !(v.wait > 0) && !(v.dead > 0) && o.hops !== false && !(o.until && v.t >= o.until)){
        const t = v.t, next = need.find(n => n.t > t - .03), prev = [...need].reverse().find(n => n.t <= t - .03);
        if (next && S.lane !== next.lane && (!prev || prev.lane === next.lane || t > prev.t + .22)){ if (v.prop) levelHold(next.lane === 1); else hop(); }
      }
      update(1/60);
      for (const r of S.rocks){ seen.add(r.lt.toFixed(3) + '|' + r.lane + '|' + r.a.toFixed(4) + '|' + r.size.toFixed(2)); if (r.w && r.a !== r.A) kinds.add('rapide'); if (r.jump && r.lane === r.to && r.rr) kinds.add('sauteur'); }
      zones.add(v.zone); speeds.add(S.omega.toFixed(3)); if (v.prop) kinds.add('propulsion'); if (v.float) kinds.add('apesanteur');
      for (const r of S.rocks) if (r.chase && r.locked) kinds.add('poursuivant');
      for (const f of v.fx || []) if (f.fx === 'meteor' && f.hit) kinds.add('météore'); else if (f.fx === 'flare' && v.t > f.t - .1) kinds.add('jet');
      if (/Double inversion/.test(document.getElementById('banner').textContent) && !document.getElementById('banner').hidden) kinds.add('double inversion');
      if (v.dead > 0 && !wasDead) crashes.push(+v.t.toFixed(4));
      wasDead = v.dead > 0;
      if (o.stopAfterCrash && crashes.length >= o.stopAfterCrash && !(v.dead > 0) && v.wait > 0) break;
    }
    return {mode, t: v.t, crashes, rocks: [...seen].sort(), got: v.got.slice(), lane: S.lane, end: !document.getElementById('lvlEnd').hidden,
      zones: [...zones], speeds: [...speeds], kinds: [...kinds]};
  }, opts);
}
// Mode Multivers : joueur simulé. Comme le pilote, mais avec les erreurs d'un humain : il saute à un moment choisi dans la fenêtre
// libre, avec une erreur de timing (écart type `sigma` s), un temps de réaction (`react` s, avant de connaître un obstacle jamais vu)
// et de rares inattentions (`lapse`, probabilité par changement d'orbite). Rejoue jusqu'à `tries` essais ; renvoie les % atteints.
async function levelHuman(page, o = {}){
  return page.evaluate(o => {
    const v = S.lvl; v.frameClock = true; settings.music = false;
    let seed = ((o.seed || 7)*7919 + 104729) % 2147483647; const rnd = () => { seed = (seed*16807) % 2147483647; return seed/2147483647; };
    for (let i = 0; i < 5; i++) rnd();                                                  // the first values of a small seed are tiny
    const gauss = () => Math.sqrt(-2*Math.log(rnd() + 1e-9))*Math.cos(TAU*rnd());
    const fixed = v.tl.items.filter(it => !it.chase && !it.aim && it.wall === undefined).map(it => ({t: it.t, lane: it.comet ? it.lane : 1 - it.lane, comet: it.comet}))
      .filter(n => !n.comet || o.comets);
    const walls = v.tl.items.filter(it => it.wall !== undefined), aim = new Map();   // « Onde »: a target per wall, off by the timing error
    const seen = new Set(), pcts = []; let plan = null, wasDead = false, done = false;
    for (let i = 0; i < 60*60*(o.minutes || 20) && pcts.length < (o.tries || 30); i++){
      if (mode === 'lvlwin'){ pcts.push(100); done = true; break; }
      if (mode === 'play' && !(v.wait > 0) && !(v.dead > 0) && v.onde){
        const w = walls.find(w => w.t > v.t - .01);
        if (w){ if (!aim.has(w.t)) aim.set(w.t, wallR(w.wall) + gauss()*(o.sigma || .06)*ONDE_SPEED*(lanes[1] - lanes[0])*.6); levelHold(S.r < aim.get(w.t)); }
      } else if (mode === 'play' && !(v.wait > 0) && !(v.dead > 0)){
        const t = v.t, ch = [...S.rocks.filter(r => r.chase && r.locked && !r.passed).map(r => ({t: r.lt, lane: 1 - r.lane})),
          ...(v.fx || []).filter(f => f.aim && f.locked).map(f => ({t: f.t, lane: 1 - f.lane}))];
        const need = ch.length ? [...fixed, ...ch].sort((a, b) => a.t - b.t) : fixed;
        const next = need.find(n => n.t > t - .03), prev = [...need].reverse().find(n => n.t <= t - .03);
        if (next && S.lane !== next.lane){
          if (!plan || plan.next !== next.t){
            const start = Math.max(t, prev && prev.lane !== next.lane ? prev.t + .2 : t), end = next.t - .08;
            const known = o.memory !== false && seen.has(next.t.toFixed(3));            // already met in an earlier attempt
            const earliest = known ? start : Math.max(start, next.t - Math.max(.6, (o.see || 1.2)) + (o.react || .3));
            plan = {next: next.t, at: rnd() < (o.lapse || 0) ? 1e9 : Math.min(end + .2, Math.max(start, earliest + (end - earliest)*.35) + gauss()*(o.sigma || .06))};
          }
          if (t >= plan.at){ if (v.prop) levelHold(next.lane === 1); else hop(); plan = null; }
        } else plan = null;
        for (const n of need) if (n.t < t) seen.add(n.t.toFixed(3));
      }
      update(1/60);
      if (v.dead > 0 && !wasDead){ pcts.push(Math.floor(v.t/v.tl.dur*100)); plan = null; aim.clear(); }
      wasDead = v.dead > 0;
    }
    return {pcts, done, tries: pcts.length};
  }, o);
}
async function openLevel(t, train = false){
  await t.page.tap('#pgNext'); await wait(200);
  await t.page.tap(train ? '[data-train=m1n1]' : '[data-go=m1n1]'); await wait(200);
}
const UNTOUCHED = ['v2.best', 'v2.games', 'v2.laps', 'v2.gems', 'v2.wallet', 'v2.stats', 'v2.streak', 'v2.ranks', 'v2.missions'];
const snapshot = (page, pre) => page.evaluate(([pre, keys]) => keys.map(k => localStorage.getItem(pre + k)), [pre, UNTOUCHED]);

// ---------- les tests ----------
const TESTS = {
  async 'chargement des 3 variantes'(){
    for (const v of ['app', 'beta', 'claude']){
      const t = await open(v);
      check(t.errors.length === 0, `${v} : erreurs ${t.errors}`);
      check(await t.page.isVisible('#menu'), `${v} : accueil invisible`);
      if (v !== 'claude') check((await t.page.textContent('#verLabel')) === VERSION, `${v} : numéro de version ≠ ${VERSION}`);
      if (v === 'beta') check((await t.page.textContent('#menu .eyebrow')).includes('Version de test'), 'beta : mention « Version de test » absente');
      await t.close();
    }
  },
  async 'mise en page sur 3 téléphones'(){
    for (const device of ['iPhone SE', 'iPhone 13', 'Pixel 7']){
      const t = await open('app', {device});
      const r = await t.page.evaluate(() => ({hscroll: document.documentElement.scrollWidth > innerWidth,
        gear: document.getElementById('setBtn').getBoundingClientRect().bottom, text: document.querySelector('#menu .eyebrow').getBoundingClientRect().top}));
      check(!r.hscroll, `${device} : défilement horizontal`);
      check(r.gear < r.text, `${device} : la roue dentée chevauche le texte ${JSON.stringify(r)}`);
      await t.close();
    }
  },
  async 'partie, fin de partie et statistiques'(){
    const t = await open('app');
    await playUntilOver(t.page, () => { __t.S.laps = 7; __t.S.shards = 4; });
    check(await t.page.isVisible('#newBest'), 'pas de « Nouveau record » à la première partie');
    check((await ls(t.page, t.pre, 'v2.games')) === 1, 'partie non comptée');
    check((await ls(t.page, t.pre, 'v2.best')) >= 7, 'record non enregistré');
    check((await ls(t.page, t.pre, 'v2.wallet')) >= 4, 'éclats non ajoutés');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'nouveau record en cours de partie (titre + vibration)'(){
    const t = await open('app', {device: 'Pixel 7', vibrate: true});
    await playUntilOver(t.page, () => { __t.S.laps = 5; });
    const best = await t.page.evaluate(() => __t.best);
    await t.page.tap('#again'); await wait(300);
    await t.page.evaluate(b => { window.__vib = []; window.__fanfare = 0; const f = sfx.record; sfx.record = () => { window.__fanfare++; f(); }; const S = __t.S; S.laps = b; S.lapAcc = Math.PI*2 - .02; }, best); await wait(400);
    check(await t.page.evaluate(() => window.__fanfare === 1), 'son de victoire absent');
    check((await t.page.textContent('#banner')).includes('Nouveau record'), 'titre « Nouveau record » absent');
    check(await t.page.evaluate(() => window.__vib.some(v => JSON.stringify(v) === '[70,50,15,40,15]')), 'vibration du record absente');
    const r = await t.page.evaluate(() => ({calm: __t.S.calm, rocks: __t.S.rocks.filter(o => !o.passed).length}));
    check(r.calm > 1.2 && r.rocks === 0, 'pas de répit au nouveau record ' + JSON.stringify(r));
    await t.close();
  },
  async 'paliers 30 / 40 / 50 (titres et inversion)'(){
    const t = await open('app');
    await t.page.tap('#play'); await wait(300);
    await t.page.evaluate(() => setInterval(() => { __t.S.rocks = []; }, 30));   // no collision during this test
    for (const [lap, title] of [[29, 'Pluie'], [39, 'rapides'], [49, 'Inversion']]){
      await t.page.evaluate(l => { const S = __t.S; S.laps = l; S.lapAcc = Math.PI*2 - .02; S.rocks = []; }, lap); await wait(350);
      check((await t.page.textContent('#banner')).includes(title), `palier ${lap + 1} : titre « ${title} » absent`);
      await wait(1800);
    }
    check(await t.page.evaluate(() => __t.S.dir === -1), "l'inversion n'a pas changé le sens");
    await t.close();
  },
  async 'répit avant les paliers, bonus 100 / 200, inversions folles'(){
    const t = await open('app');
    await t.page.tap('#play'); await wait(300);
    // lap 30: the sky clears and nothing new arrives for 2 s
    const r30 = await t.page.evaluate(() => new Promise(res => { const S = __t.S;
      S.t = 60; S.laps = 29; S.lapAcc = Math.PI*2 - .01; S.rocks = []; for (let i = 0; i < 4; i++){ const o = makeRock(i % 2, S.a + 1.5 + i*.6); o.born = -9; S.rocks.push(o); }
      setTimeout(() => { const a = {laps: S.laps, rocks: S.rocks.filter(o => !o.passed).length, calm: S.calm};
        setTimeout(() => { a.rocksLater = S.rocks.filter(o => !o.passed).length; res(a); }, 1500); }, 150); }));
    check(r30.laps === 30 && r30.rocks === 0 && r30.calm > 1.5, `tour 30 : pas de répit (${JSON.stringify(r30)})`);
    check(r30.rocksLater === 0, `tour 30 : astéroïdes pendant le répit (${r30.rocksLater})`);
    await t.page.evaluate(() => setInterval(() => { __t.S.rocks = []; }, 30));   // no collision from here on
    await t.page.evaluate(() => { const S = __t.S; S.laps = 99; S.lapAcc = Math.PI*2 - .01; }); await wait(300);
    check((await t.page.textContent('#banner')).includes('+10'), 'tour 100 : pas d’annonce du bonus');
    check(await t.page.evaluate(() => __t.S.bonus === 10), 'tour 100 : bonus non compté');
    await wait(1800);
    await t.page.evaluate(() => { const S = __t.S; S.laps = 199; S.lapAcc = Math.PI*2 - .01; }); await wait(300);
    check((await t.page.textContent('#banner')).includes('Inversions folles'), 'tour 200 : titre absent');
    const r200 = await t.page.evaluate(() => ({bonus: __t.S.bonus, next: __t.S.nextFlip, calm: __t.S.calm}));
    check(r200.bonus === 35 && r200.next >= 203 && r200.next <= 206 && r200.calm > 1.5, `tour 200 : ${JSON.stringify(r200)}`);
    // chaos: reversals every 3 to 6 laps, 0.9 s warning
    const flips = await t.page.evaluate(() => new Promise(res => { const S = __t.S, seen = [];
      const iv = setInterval(() => {
        if (S.revWarn > 0 && !seen.find(x => x.lap === S.laps)) seen.push({lap: S.laps, warn: S.revWarn});
        if (S.revWarn <= 0 && !(S.calm > 0)){ S.lapAcc = Math.PI*2 - .01; }
        if (S.laps >= 240){ clearInterval(iv); res(seen); }
      }, 20); }));
    const gaps = flips.slice(1).map((f, i) => f.lap - flips[i].lap);
    check(flips.length >= 7 && gaps.every(g => g >= 3 && g <= 6), `inversions folles : ${JSON.stringify(flips.map(f => f.lap))}`);
    check(flips.every(f => f.warn <= .9), 'alerte d’inversion trop longue après 200');
    check(new Set(gaps).size > 1, 'inversions pas aléatoires');
    // the bonus goes to the wallet, not to the run's crystals (checked by the server)
    const before = await ls(t.page, t.pre, 'v2.wallet') || 0, shards = await t.page.evaluate(() => __t.S.shards);
    await t.page.evaluate(() => { const S = __t.S; S.rocks = []; gameOver(); gameOver(); }); await wait(1200);   // called twice: counted once
    const shardsEnd = await t.page.evaluate(() => __t.S.shards);   // a crystal may be picked up just before the end
    check((await ls(t.page, t.pre, 'v2.wallet')) === before + shardsEnd + 35, 'bonus non ajouté au porte-monnaie : ' + JSON.stringify({before, shardsEnd, now: await ls(t.page, t.pre, 'v2.wallet'), mode: await t.page.evaluate(() => mode)}));
    check((await ls(t.page, t.pre, 'v2.pending'))[0].g === shardsEnd || t.db.scores.length === 0, 'bonus envoyé au classement comme éclats de la partie');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'didacticiel complet'(){
    const t = await open('app', {store: {tutoDone: undefined}});
    await t.page.tap('#play'); await wait(400);
    check(await t.page.isVisible('#tuto'), 'le didacticiel ne démarre pas pour un nouveau joueur');
    await t.page.evaluate(() => {
      const TAU = 2*Math.PI, md = x => ((x % TAU) + TAU) % TAU;
      window.__bot = setInterval(() => { const S = __t.S; if (!S.tuto) return;
        const near = (lane, o) => o.lane === lane && !o.passed && !o.ghost && md(S.dir*(o.a - S.a)) < (S.tuto.step === 2 ? .38 : .55);   // step 2: frôlement, jump late
        if (S.tuto.step === 0){ __t.hop(); return; }
        if (S.rocks.some(o => near(S.lane, o)) && !S.rocks.some(o => near(1 - S.lane, o))){ __t.hop(); return; }
        if (S.gems.length){ const g = S.gems[0]; if (g.lane !== S.lane && md(S.dir*(g.a - S.a)) < 1.2 && !S.rocks.some(o => near(1 - S.lane, o))) __t.hop(); }
      }, 120);
    });
    for (let i = 0; i < 500 && (await t.page.evaluate(() => __t.S.tuto && __t.S.tuto.step)) < 6; i++) await wait(150);
    check((await t.page.evaluate(() => __t.S.tuto.step)) === 6, 'les étapes jouables du didacticiel ne se terminent pas (étape ' + (await t.page.evaluate(() => __t.S.tuto.step)) + ')');
    check(await t.page.evaluate(() => __t.S.near >= 1), 'étape du frôlement validée sans frôlement');
    for (let i = 0; i < 6; i++){ await t.page.tap('#tutoNext'); await wait(250); }
    check((await t.page.textContent('#tutoNext')) === 'JOUER', 'dernière étape sans bouton JOUER');
    await t.page.tap('#tutoNext'); await wait(300);
    check(await t.page.evaluate(() => !__t.S.tuto), 'JOUER ne lance pas une vraie partie');
    check((await ls(t.page, t.pre, 'tutoDone')) === true, 'didacticiel non marqué comme fait');
    check((await ls(t.page, t.pre, 'v2.games')) === null, 'le didacticiel a compté une partie');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'entraînement : paliers débloqués, rien ne compte'(){
    let t = await open('app');
    await t.page.tap('#trainBtn'); await wait(150);
    check(await t.page.$$eval('#trainList button', l => l.length === 4 && l.every(b => !b.disabled)), 'paliers pas tous ouverts pour un nouveau joueur');
    await t.close();
    t = await open('app', {store: {'v2.best': 60, 'v2.games': 5, 'v2.gems': 500, 'v2.wallet': 500}, seal: true});
    await t.page.tap('#trainBtn'); await wait(150);
    const st = await t.page.$$eval('#trainList button', l => l.map(b => b.disabled ? 0 : 1).join(''));
    check(st === '1111', 'paliers pas tous ouverts : ' + st);
    await t.page.tap('#trainList button:nth-child(2)'); await wait(300);
    check(await t.page.evaluate(() => mode === 'play' && __t.S.laps === 38), 'l’entraînement ne commence pas au tour 38');
    check((await t.page.textContent('#testTag')).includes('Astéroïdes rapides'), 'mention « Entraînement » absente');
    await t.page.evaluate(() => { const S = __t.S; S.shards = 9; const o = makeRock(S.lane, S.a + .05); o.born = -9; S.rocks.push(o); });
    await t.page.waitForSelector('#over:not([hidden])', {timeout: 5000});
    check(await t.page.isHidden('#second'), 'seconde chance proposée à l’entraînement');
    check((await t.page.textContent('#overTitle')) === 'Entraînement' && await t.page.isHidden('#shareRun'), 'fin d’entraînement mal affichée');
    check((await ls(t.page, t.pre, 'v2.games')) === 5 && (await ls(t.page, t.pre, 'v2.wallet')) === 500 && (await ls(t.page, t.pre, 'v2.best')) === 60, 'l’entraînement a compté');
    check(t.db.scores.length === 0, 'entraînement envoyé au classement');
    await t.page.tap('#again'); await wait(300);
    check(await t.page.evaluate(() => __t.S.laps === 38), 'REJOUER ne relance pas le même entraînement');
    await t.page.tap('#pauseBtn'); await t.page.tap('#homeFromPause'); await wait(200);
    // any starting lap, 0 to 200
    await t.page.tap('#trainBtn'); await t.page.fill('#trLap', '500'); await t.page.press('#trLap', 'Enter'); await t.page.dispatchEvent('#trLap', 'change');
    check((await t.page.inputValue('#trLap')) === '200', 'tour au choix non plafonné à 200');
    await t.page.fill('#trLap', '120'); await t.page.dispatchEvent('#trLap', 'change'); await t.page.tap('#trPlus'); await t.page.tap('#trGo'); await wait(300);
    check(await t.page.evaluate(() => mode === 'play' && __t.S.laps === 121 && __t.S.storm), 'départ au tour choisi (121) raté');
    check((await t.page.textContent('#testTag')).includes('Tour 121'), 'mention du tour choisi absente');
    await t.page.tap('#pauseBtn'); await t.page.tap('#homeFromPause'); await wait(200);
    await t.page.tap('#trainBtn'); await wait(100);
    check((await t.page.inputValue('#trLap')) === '121', 'tour au choix non mémorisé');
    await t.page.tap('#backBtn'); await wait(100);
    await t.page.tap('#play'); await wait(300);
    check(await t.page.evaluate(() => __t.S.laps === 0) && await t.page.isHidden('#testTag'), 'JOUER après un entraînement ne lance pas une vraie partie');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'statistiques anonymes et confidentialité'(){
    const t = await open('app', {store: {'v2.pseudo': 'Moi_42'}});
    await playUntilOver(t.page, () => { __t.S.laps = 14; __t.S.shards = 2; }); await wait(1800);
    const kinds = t.db.events.map(e => e.k);
    check(kinds.includes('open') && kinds.includes('game'), 'événements non envoyés : ' + kinds);
    const g = t.db.events.find(e => e.k === 'game'), pid = await ls(t.page, t.pre, 'v2.pid');
    const shown = +(await t.page.textContent('#finalScore'));
    check(g.d.laps === shown && shown >= 14 && g.d.gems >= 2 && g.d.train === null, 'partie mal décrite : ' + JSON.stringify(g.d));
    check(!JSON.stringify(t.db.events).includes('Moi_42') && !JSON.stringify(t.db.events).includes(pid), 'pseudo ou identifiant du joueur dans les statistiques');
    check(g.aid !== pid && /^(ios|android|desktop)/.test(g.platform) && !g.version.includes('-test'), 'numéro anonyme / appareil / version faux');
    check((await ls(t.page, t.pre, 'v2.events')).length === 0, 'événements envoyés restés en attente');
    // Confidentialité : page, numéro anonyme, interrupteur
    await t.page.tap('#homeFromOver'); await t.page.tap('#setBtn'); await t.page.tap('#privBtn'); await wait(150);
    check(await t.page.isVisible('#privacy') && (await t.page.textContent('#statsNote')).includes(g.aid.slice(0, 8)), 'page Confidentialité ou numéro anonyme absent');
    check((await t.page.getAttribute('#swStats', 'aria-checked')) === 'true', 'statistiques coupées par défaut');
    await t.page.tap('#swStats');
    check((await ls(t.page, t.pre, 'settings')).stats === false, 'choix non mémorisé');
    await t.page.tap('#backBtn'); await wait(100);
    check(await t.page.isVisible('#settings'), 'la flèche ne ramène pas aux réglages');
    const n = t.db.events.length;
    await t.page.tap('#setClose'); await playUntilOver(t.page, () => { __t.S.laps = 3; }); await wait(1800);
    await t.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(300);
    check(t.db.events.length === n && ((await ls(t.page, t.pre, 'v2.events')) || []).length === 0, 'statistiques envoyées ou gardées alors qu’elles sont coupées');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'série de jours : soleil, récompense, protections'(){
    const t = await open('app', {store: {'v2.streak': undefined, 'v2.gems': 500, 'v2.wallet': 500, 'v2.games': 3}, seal: true});
    const st = () => t.page.evaluate(() => ({...streak, w: wallet, g: gemsTotal, num: $('streakNum').textContent, off: $('streakBtn').classList.contains('off')}));
    const run = async (laps, expectWin) => {
      if (await t.page.isVisible('#again')) await t.page.tap('#again'); else await t.page.tap('#play');
      await wait(300);
      await t.page.evaluate(l => { const S = __t.S; S.laps = l; S.t = Math.max(S.t, l*2.2); const o = makeRock(S.lane, S.a + .05); o.born = -9; S.rocks.push(o); }, laps);
      await t.page.waitForSelector('#over:not([hidden]), #streakWin:not([hidden]), #second:not([hidden])', {timeout: 8000});
      if (await t.page.isVisible('#second')){ await t.page.tap('#secondNo'); await t.page.waitForSelector('#over:not([hidden]), #streakWin:not([hidden])'); }   // no time lost on the second chance
      await wait(200);
      const win = await t.page.isVisible('#streakWin');
      check(win === expectWin, `partie de ${laps} tours : écran de série ${win ? 'affiché' : 'absent'} (attendu : ${expectWin ? 'affiché' : 'absent'})`);
      let cap = null;
      if (win){ cap = await t.page.isVisible('#swCap') ? await t.page.textContent('#swCap') : null;
        await t.page.tap('#swOk'); await wait(150); check(await t.page.isVisible('#over'), 'CONTINUER ne mène pas à la fin de partie'); }
      return cap;
    };
    let s = await st();
    check(s.cur === 0 && s.num === '0' && s.off, 'nouveau joueur : soleil pas éteint à 0');
    await t.page.tap('#streakBtn'); await wait(100); check((await t.page.textContent('#stStar')).startsWith('Naine noire'), 'série à 0 : pas « Naine noire »'); await t.page.tap('#backBtn'); await wait(100);
    await run(8, false);
    await run(12, true);
    await run(15, false);
    s = await st(); check(s.cur === 1 && !s.off, 'soleil du jour pas allumé');
    await t.page.evaluate(() => { dayShift = 1; }); await t.page.tap('#homeFromOver'); await wait(100);
    s = await st(); check(s.cur === 1 && s.off, 'le lendemain : soleil pas éteint en attendant la partie');
    await run(10, true);
    await t.page.evaluate(() => { dayShift = 2; });
    const cap = await run(11, true);
    s = await st();
    check(s.cur === 3 && s.w === 505 && s.g === 505 && cap && cap.includes('+5'), 'jour 3 : série ou récompense fausse ' + JSON.stringify(s) + ' ' + cap);
    await t.page.tap('#homeFromOver'); await t.page.tap('#streakBtn'); await wait(200);
    check((await t.page.textContent('#stTitle')).startsWith('3 jours') && (await t.page.$$('#stWeek .stday')).length === 7, 'écran Série incomplet');
    check(await t.page.isHidden('#stFreeze'), 'protection proposée sans jour manqué');
    check((await t.page.textContent('#stStar')).startsWith('Alpha du Centaure'), 'nom d’étoile du 3e jour faux : ' + await t.page.textContent('#stStar'));
    await t.page.tap('#backBtn'); await wait(100);
    // one missed day: the streak is at risk, a protection is offered on the home screen
    const risk = async shift => { await t.page.evaluate(x => { dayShift = x; riskShown = false; offerRisk(); }, shift); await wait(150); };
    await risk(4);
    check(await t.page.isVisible('#streakRisk') && (await t.page.textContent('#srTitle')).includes('3 jours'), 'série en danger non proposée');
    check((await t.page.textContent('#srBuy')).includes('50'), 'prix de la 1re protection faux');
    await t.page.tap('#srBuy'); await wait(1300);           // the sun lights up again, then home
    s = await st(); check(await t.page.isVisible('#menu') && s.cur === 3 && !s.risk && s.frozen.length === 1 && s.used === 1 && s.w === 455, 'protection non appliquée ' + JSON.stringify(s));
    await run(10, true); s = await st(); check(s.cur === 4, 'série non continuée après la protection');
    // 2.9.6: another rescue needs 7 days played since the last one: lost at once, with the message and the sun going out
    await t.page.tap('#homeFromOver'); await risk(6);
    check(await t.page.isVisible('#streakLost') && (await t.page.textContent('#slTitle')).includes('4 jours') && (await t.page.textContent('#slNote')).includes('moins de 7'), 'série perdue (rattrapage trop récent) : pas de message');
    s = await st(); check(s.cur === 0 && !s.risk && !s.lost, 'série perdue mal enregistrée ' + JSON.stringify(s));
    await t.page.tap('#slOk'); await wait(100); check(await t.page.isVisible('#menu'), 'COMPRIS ne ramène pas à l’accueil');
    await risk(6); check(await t.page.isHidden('#streakLost'), 'message de série perdue affiché deux fois');
    for (const d of [6, 7, 8, 9, 10, 11]){ await t.page.evaluate(x => { dayShift = x; }, d); await run(10, true); }
    await t.page.tap('#homeFromOver'); await risk(13);
    check(await t.page.isVisible('#streakRisk') && (await t.page.textContent('#srTitle')).includes('6 jours') && await t.page.isVisible('#srAds'), 'rattrapage non proposé après 7 jours de série');
    check((await t.page.textContent('#srBuy')).includes('100'), 'prix doublé absent');
    // ads: giving up changes nothing; watching both brings the streak back (from the Série screen too)
    await t.page.evaluate(() => { AD_TIME = .3; });
    await t.page.tap('#srAds'); await wait(100);
    check(await t.page.isVisible('#ad') && (await t.page.textContent('#adNum')) === '1 / 2', 'pas d’écran de publicité');
    await t.page.tap('#adQuit'); await wait(100);
    s = await st(); check(await t.page.isVisible('#streakRisk') && s.risk, 'publicité abandonnée : série rallumée quand même');
    await t.page.tap('#srNo'); await t.page.tap('#streakBtn'); await wait(150);
    check(await t.page.isVisible('#stFreeze') && await t.page.isVisible('#stAds') && (await t.page.textContent('#stBuy')).includes('100'), 'écran Série : rattrapage absent');
    await t.page.tap('#stAds'); await t.page.waitForSelector('#streak:not([hidden])', {timeout: 5000}); await wait(100);
    s = await st(); check(s.cur === 6 && !s.risk && s.since === 0 && s.used === 1 && s.frozen.length === 2 && s.w === 455 && await t.page.isHidden('#stFreeze'), 'rattrapage par publicités raté ' + JSON.stringify(s));
    // not rescued: the next run starts the streak again
    await t.page.tap('#backBtn'); await t.page.evaluate(() => { streak.since = 7; saveStreak(); }); await risk(14); await t.page.tap('#srNo');
    await run(10, true); s = await st();
    check(s.cur === 1 && s.best === 6 && !s.risk, 'série non repartie de zéro sans rattrapage ' + JSON.stringify(s));
    // two missed days: no offer, the streak is gone (message once)
    await t.page.tap('#homeFromOver'); await risk(17);
    s = await st(); check(s.cur === 0 && await t.page.isHidden('#streakRisk') && await t.page.isVisible('#streakLost') && (await t.page.textContent('#slNote')).includes('plusieurs jours'), 'deux jours manqués : série pas perdue ' + JSON.stringify(s));
    await t.page.tap('#slOk');
    await t.page.evaluate(() => { dayShift = 18; });
    await t.page.tap('#trainBtn'); await t.page.tap('#trainList button:nth-child(1)'); await wait(300);
    await t.page.evaluate(() => { const S = __t.S, o = makeRock(S.lane, S.a + .05); o.born = -9; S.rocks.push(o); });
    await t.page.waitForSelector('#over:not([hidden]), #streakWin:not([hidden])'); check(await t.page.isHidden('#streakWin'), 'l’entraînement allume le soleil');
    await t.page.tap('#homeFromOver');
    for (const d of [18, 19, 20]){ await t.page.evaluate(x => { dayShift = x; }, d); await run(10, true); }
    s = await st(); check(s.cur === 3 && s.w === 455, 'récompense des 3 jours payée deux fois ' + JSON.stringify(s));
    await t.page.evaluate(pre => { const v = JSON.parse(localStorage.getItem(pre + 'v2.streak')); v.cur = 400; localStorage.setItem(pre + 'v2.streak', JSON.stringify(v)); }, t.pre);
    await t.page.reload(); await wait(300);
    check((await ls(t.page, t.pre, 'v2.streak')) === null, 'série modifiée à la main non effacée');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'défi entre amis : partage, une partie, récompense partagée'(){
    // the challenger beats his record and shares it
    const A = await open('app', {store: {'v2.pseudo': 'Kenpachi'}});
    const db = A.db, aId = await ls(A.page, A.pre, 'v2.pid'); db.players[aId] = 'Kenpachi';
    await A.page.evaluate(() => { best = 10; });
    await playUntilOver(A.page, () => { __t.S.laps = 20; __t.S.t = 50; }); await wait(800);
    await A.page.tap('#shareRun'); await wait(1500);
    check(!(await A.page.evaluate(() => shareText)).includes('defi=') && (await A.page.textContent('#shareHint')).includes('50 tours'), 'défi créé sous 50 tours');
    await A.page.tap('#shareClose'); await A.page.tap('#again'); await wait(300);
    await A.page.evaluate(() => { const S = __t.S; S.laps = 55; S.t = 130; const o = makeRock(S.lane, S.a + .05); o.born = -9; S.rocks.push(o); });
    await A.page.waitForSelector('#over:not([hidden])'); await wait(800);
    const target = await A.page.evaluate(() => __t.S.laps);
    check(await A.page.isVisible('#newBest'), 'pas de nouveau record');
    await A.page.tap('#shareRun'); await wait(1800);
    const text = await A.page.evaluate(() => shareText);
    const code = (text.match(/\?defi=([0-9a-f]{8})/) || [])[1];
    check(code && text.includes('une seule partie') && text.includes('100'), 'pas de lien de défi : ' + text);
    // the friend opens the link
    const B = await open('app', {db, store: {'v2.gems': 500, 'v2.wallet': 500}, seal: true});
    const bId = await ls(B.page, B.pre, 'v2.pid');
    await B.page.goto(B.page.url().split('?')[0] + '?defi=' + code); await wait(900);
    check(await B.page.isVisible('#challenge') && (await B.page.textContent('#chTitle')) === 'Défi de Kenpachi', 'invitation au défi absente');
    check((await B.page.textContent('#chGoal')).includes(String(target)), 'objectif du défi absent');
    check(!(await B.page.evaluate(() => location.search)), 'le code reste dans l’adresse');
    await B.page.tap('#chLater'); await wait(150);
    check(await B.page.isVisible('#chChip') && (await B.page.textContent('#chChip')).includes('Kenpachi'), 'défi pas rappelé sur l’accueil après « Plus tard »');
    await B.page.tap('#chChip'); await wait(600);
    await B.page.tap('#chGo'); await wait(400);
    check(await B.page.evaluate(() => mode === 'play' && !!__t.S.challenge) && (await B.page.textContent('#testTag')).includes('Défi de Kenpachi'), 'la partie du défi ne démarre pas');
    await B.page.evaluate(l => { const S = __t.S; S.laps = l + 2; S.t = l*2.4; S.rocks = []; gameOver(); }, target);
    await B.page.waitForSelector('#challengeWin:not([hidden]), #second:not([hidden])', {timeout: 5000});
    check(await B.page.isHidden('#second'), 'seconde chance proposée pendant un défi');
    await B.page.fill('#cwGift', '30'); await B.page.dispatchEvent('#cwGift', 'input');
    check((await B.page.textContent('#cwSplit')).includes('70') && (await B.page.textContent('#cwSplit')).includes('30'), 'partage des éclats mal affiché');
    await B.page.tap('#cwOk'); await wait(500);
    check(await B.page.isVisible('#over') && (await B.page.textContent('#overChallenge')).includes('relevé'), 'fin de partie du défi absente');
    check((await ls(B.page, B.pre, 'v2.wallet')) === 500 + 70 + (await B.page.evaluate(() => __t.S.shards)), 'l’ami n’a pas reçu 70 ◆');
    // only one run: the link is spent
    await B.page.goto(B.page.url().split('?')[0] + '?defi=' + code); await wait(900);
    check(await B.page.isHidden('#chGo') && (await B.page.textContent('#chMsg')).includes('déjà joué'), 'seconde partie de défi possible');
    // the challenger gets the gift at his next visit
    const before = await ls(A.page, A.pre, 'v2.wallet');
    await A.page.tap('#shareClose'); await A.page.tap('#homeFromOver'); await A.page.evaluate(() => checkGifts()); await wait(400);
    check(await A.page.isVisible('#gift') && (await A.page.textContent('#gfGift')).includes('30'), 'cadeau du défi non annoncé');
    await A.page.tap('#gfOk'); await wait(200);
    check((await ls(A.page, A.pre, 'v2.wallet')) === before + 30, 'cadeau du défi non ajouté');
    // his own link: nothing to play
    await A.page.goto(A.page.url().split('?')[0] + '?defi=' + code); await wait(900);
    check((await A.page.textContent('#chMsg')).includes('propre défi') && await A.page.isHidden('#chGo'), 'son propre défi jouable');
    check(A.errors.length === 0 && B.errors.length === 0, `erreurs ${A.errors} ${B.errors}`); await A.close(); await B.close();
  },
  async 'grades : objectifs, promotion, skins de grade, parties propres'(){
    const t = await open('app', {store: {'v2.games': 29, 'v2.gems': 0, 'v2.wallet': 0, 'v2.ranks': undefined}, seal: true});
    const P = t.page, R = () => P.evaluate(() => ({rank: ranks.rank, done: [...ranks.done], w: wallet, g: gemsTotal, inv3: ranks.inv3}));
    // a new player is a « Recrue » working on the Cadet objectives
    await P.tap('#profileBtn'); await wait(200);
    check((await P.textContent('#pRankName')) === 'Recrue' && (await P.$$('#pRankList li')).length === 6, 'grade de départ faux');
    check((await P.textContent('#pRankNext')).startsWith('Prochain grade') && (await P.textContent('#pRankNext')).includes('Cadet') && (await P.textContent('#pRankNext')).includes('0 / 6'), 'prochain grade absent');
    await P.tap('#backBtn'); await wait(100);
    // tutorial, training, a run of 12 laps with a x5 chain, a 3-day streak, the 30th game
    await P.evaluate(() => { streak.cur = 3; saveStreak(); ranksCheck({event: 'tuto'}); ranksCheck({event: 'train'}); rankNews = []; });
    let r = await R(); check([...r.done].sort().join() === 'c1,c3,c5' && r.w === 15, 'objectifs hors partie mal comptés ' + JSON.stringify(r));
    await P.tap('#play'); await wait(300);
    await P.evaluate(() => { const S = __t.S; S.laps = 12; S.bestChain = 5; S.t = 30; S.rocks = []; gameOver(); });
    await P.waitForSelector('#rankGoal:not([hidden])', {timeout: 5000});
    check((await P.textContent('#rgTitle')).includes('Cadet'), 'pas d’écran de promotion : ' + await P.textContent('#rgTitle'));
    r = await R();
    check(r.rank === 1 && r.done.length === 6, 'promotion Cadet ratée ' + JSON.stringify(r));
    const shards = await P.evaluate(() => __t.S.shards);
    check(r.w === shards + 6*5 + 45 && r.g === r.w, 'récompenses du Cadet fausses ' + JSON.stringify(r));
    await P.tap('#rgOk'); await wait(200);
    check(await P.isVisible('#over'), 'la fin de partie ne suit pas la promotion');
    // Pilote: 3 runs in a row at 50 laps or more; a shorter run starts again
    for (const l of [52, 30, 51, 55, 60]){
      await P.tap('#again'); await wait(250);
      await P.evaluate(l => { const S = __t.S; S.laps = l; S.t = l*2.3; S.rocks = []; gameOver(); }, l);
      await P.waitForSelector('#over:not([hidden]), #rankGoal:not([hidden])'); await wait(100);
      while (await P.isVisible('#rankGoal')){ await P.tap('#rgOk'); await wait(150); }
    }
    r = await R(); check(r.done.includes('p1') && r.done.includes('p8') && r.inv3 === 3, 'objectifs du Pilote (50 tours, 3 d’affilée) ' + JSON.stringify(r));
    // grade skins: locked in the shop, removed if added by hand
    await P.tap('#homeFromOver'); await P.tap('#shopBtn'); await wait(200);
    check((await P.textContent('#skins')).includes('Grade Commandant de bord requis'), 'skin de grade pas verrouillé');
    await P.evaluate(() => { owned.push('commandant'); store.set('v2.owned', owned); });   // as if added by hand (sealed, so only the grade check can catch it)
    await P.reload(); await wait(400);
    check(!(await ls(P, t.pre, 'v2.owned')).includes('commandant'), 'skin de grade obtenu sans promotion');
    // exactly x10: a chain that stops at 10 counts, one that goes on to 11 does not
    const c10 = await P.evaluate(() => { start(); const o = {a: 0, lane: 0}; const near = n => { for (let i = 0; i < n; i++){ S.ct += 1; nearMiss(o); } S.ct += 5; };
      near(11); const a = !!S.chain10; near(10); near(1); return [a, !!S.chain10]; });
    check(!c10[0] && c10[1], 'série « exactement x10 » mal comptée ' + c10);
    // 2.9.6: an event (respite, inversion alert) pauses the chain clock; normal play does not
    const pause = await P.evaluate(() => { start(); const o = {a: 0, lane: 0}; const run = secs => { for (let i = 0; i < secs*120; i++){ S.rocks = []; update(1/120); } };
      nearMiss(o); calmSky(2); run(2.6); nearMiss(o); const a = S.nearChain;
      flipWarn(1.6); run(1.6 + .4); nearMiss(o); const b = S.nearChain;
      run(2.7); nearMiss(o); const c = S.nearChain; mode = 'menu'; return [a, b, c]; });
    check(pause.join() === '2,3,1', 'pause de la série de frôlements pendant les événements fausse ' + pause);
    // clean runs: a rock can never face a crystal on the other orbit (and the other way round)
    const clean = await P.evaluate(() => { start(); S.clean = true; S.gems = []; S.rocks = []; addGem(0, S.a + 2, false, .3);
      const g = S.gems[0], a = facesGem(1, g.a), b = facesGem(0, g.a), far = facesGem(1, g.a + 2);
      S.clean = false; const off = facesGem(1, g.a); mode = 'menu'; return [a, b, far, off]; });
    check(clean.join() === 'true,false,false,false', 'parties propres : contrôle faux ' + clean);
    // the only hint: 4 shooting stars at lap 7 in a clean run, 3 otherwise
    const stars = await P.evaluate(() => [true, false].map(c => { start(); S.clean = c; S.laps = 7; S.meteors = []; shootingStars(); const n = S.meteors.length; mode = 'menu'; return n; }));
    check(stars.join() === '4,3', 'étoiles filantes du tour 7 : ' + stars);
    // the grade skins draw without error (ship, crowned sun)
    await P.evaluate(() => { const c = document.createElement('canvas').getContext('2d'), tr = [{x: 40, y: 50}, {x: 45, y: 50}, {x: 50, y: 50}];
      for (const id of ['commandant', 'legende', 'regulus']) drawProbe(c, 50, 50, tr, SKINS.find(k => k.id === id), 1000, 1.2);
      drawProbe(c, 50, 50, tr, {...SKINS.find(k => k.id === 'legende'), draw: 'supernova'}, 1000, 1.2); });
    // Régulus: unlocked by a one-year streak (best), kept; removed if added by hand without it
    const reg = await P.evaluate(() => { streak.best = 364; saveStreak(); unlockBonus(); const a = owned.includes('regulus'); streak.best = 365; saveStreak(); unlockBonus(); return [a, owned.includes('regulus')]; });
    check(reg.join() === 'false,true', 'Régulus mal débloqué ' + reg);
    await P.evaluate(() => { streak.best = 12; saveStreak(); }); await P.reload(); await wait(400);
    check(!(await ls(P, t.pre, 'v2.owned')).includes('regulus'), 'Régulus gardé sans série d’un an');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'missions du jour et de la semaine'(){
    const t = await open('app', {missions: true, store: {'v2.gems': 0, 'v2.wallet': 0, 'v2.games': 5}, seal: true});
    const P = t.page;
    const goDay = (wi, d) => P.evaluate(([wi, d]) => { for (let k = -40; k <= 40; k++){ dayShift = k; const c = calendarDay(); if (c.wi === wi && c.d === d) break; } missionsRoll(); ui.show('menu'); }, [wi, d]);
    const st = () => P.evaluate(() => ({done: [...missions.done], runs: missions.runs.length, w: wallet, g: gemsTotal, wk: {...missions.w}, full: fullStreak()}));
    const wins = [];
    const run = async setup => {                   // one real run, then through the screens that follow it
      if (await P.isVisible('#again')) await P.tap('#again'); else { if (!(await P.isVisible('#menu'))) await P.evaluate(() => ui.show('menu')); await P.tap('#play'); }
      await wait(250); await P.evaluate(setup); await wait(250);
      await P.evaluate(() => { S.rocks = []; gameOver(); });
      for (let i = 0; i < 40; i++){
        await wait(150);
        if (await P.isVisible('#missionWin')){ wins.push(await P.textContent('#mwList')); await P.tap('#mwOk'); continue; }
        if (await P.isVisible('#second')){ await P.tap('#secondNo'); continue; }
        if (await P.isVisible('#streakWin')){ await P.tap('#swOk'); continue; }
        if (await P.isVisible('#rankGoal')){ await P.tap('#rgOk'); continue; }
        if (await P.isVisible('#over')) return;
      }
      throw new Error('la fin de partie n’arrive pas');
    };
    // week 1, Monday: « 3 parties de 30 tours ou plus » and « Atteindre 60 tours »
    await goDay(0, 0);
    check((await P.textContent('#missBadge')) === '2', 'pastille des missions absente');
    await P.tap('#missBtn'); await wait(150);
    check((await P.textContent('#msDay')).includes('3 parties de 30 tours ou plus') && (await P.textContent('#msDay')).includes('Atteindre 60 tours'), 'missions du lundi absentes : ' + await P.textContent('#msDay'));
    check((await P.textContent('#msTheme')) === 'Découverte' && (await P.textContent('#msWeek')).includes('1 000 tours'), 'semaine 1 absente');
    await P.tap('#msDay .mcard:nth-child(2)'); await wait(100);
    check(await P.evaluate(() => document.querySelector('#msDay .mcard:nth-child(2)').classList.contains('open')), 'détail d’une mission ne s’ouvre pas');
    await P.tap('#msClose'); await wait(100);
    // reaching 60 laps: done during the run (notification, crystals at once)
    await P.tap('#play'); await wait(250);
    await P.evaluate(() => { S.laps = 59; S.lapAcc = 6.25; }); await wait(400);
    check(await P.isVisible('#mToast') && (await P.textContent('#mtText')) === 'Atteindre 60 tours' && (await P.textContent('#mtGems')) === '+20 ◆', 'notification en jeu absente');
    let s = await st(); check(s.done.join() === 'b' && s.w === 20 && s.g === 20, 'mission en jeu mal payée ' + JSON.stringify(s));
    const hud = await P.textContent('#mHud');
    check(await P.isVisible('#mHud') && hud.includes('3 parties de 30 tours ou plus') && hud.includes('1/3') && !hud.includes('Atteindre 60'), 'indicateur des missions en jeu faux : ' + hud);
    await P.evaluate(() => { settings.mhud = false; }); await wait(400);
    check(await P.isHidden('#mHud'), 'indicateur des missions affiché malgré le réglage');
    await P.evaluate(() => { settings.mhud = true; });
    await P.evaluate(() => { S.rocks = []; gameOver(); });
    for (let i = 0; i < 30 && !(await P.isVisible('#over')); i++){ await wait(150); if (await P.isVisible('#missionWin')){ wins.push(await P.textContent('#mwList')); await P.tap('#mwOk'); } else if (await P.isVisible('#streakWin')) await P.tap('#swOk'); }
    check(wins.pop().includes('Atteindre 60 tours'), 'écran des missions réussies absent après la partie');
    check(await P.isVisible('#overMissions') && (await P.textContent('#overMissions')).includes('1/3'), 'progression des missions absente de la fin de partie : ' + await P.textContent('#overMissions'));
    // training never counts
    await P.tap('#homeFromOver'); await P.tap('#trainBtn'); await P.tap('#trainList button:nth-child(1)'); await wait(250);
    await P.evaluate(() => { S.rocks = []; gameOver(); }); await P.waitForSelector('#over:not([hidden])');
    s = await st(); check(s.runs === 1, 'l’entraînement compte pour les missions');
    await P.tap('#homeFromOver');
    // two more runs of 30 laps: mission done at the end of the run, then the bonus of the day
    await run(() => { __t.S.laps = 31; __t.S.t = 70; });
    await run(() => { __t.S.laps = 32; __t.S.t = 72; });
    s = await st();
    check(s.done.includes('a') && s.done.includes('bonus') && s.w === 50 && s.g === 50 && s.full === 1, 'mission du jour ou bonus mal comptés ' + JSON.stringify(s));
    check(wins.pop().includes('Les 2 missions du jour'), 'bonus absent de l’écran des missions');
    check(s.wk.l === 123, 'tours de la semaine faux ' + JSON.stringify(s.wk));
    await P.tap('#homeFromOver'); await wait(100);
    check((await P.textContent('#missBadge')) === '✓', 'pastille pas cochée');
    // Sunday: a chain that stops right at x15 (not x16)
    await goDay(0, 6);
    await P.tap('#play'); await wait(200);
    const x = await P.evaluate(() => { const o = {a: 0, lane: 0};
      for (let i = 0; i < 16; i++){ S.ct += 1; nearMiss(o); } S.ct += 3; missionTick(0); const a = !!S.m.x15;
      S.nearChain = 0; for (let i = 0; i < 15; i++){ S.ct += 1; nearMiss(o); } S.ct += 3; missionTick(0); return [a, !!S.m.x15, missions.done.join()]; });
    check(!x[0] && x[1] && x[2] === 'a', 'série « pile x15 » mal comptée ' + x);
    await P.evaluate(() => { S.rocks = []; gameOver(); }); await wait(300);
    for (let i = 0; i < 30 && !(await P.isVisible('#over')); i++){ await wait(150); if (await P.isVisible('#missionWin')) await P.tap('#mwOk'); else if (await P.isVisible('#streakWin')) await P.tap('#swOk'); }
    await P.tap('#homeFromOver');
    // week 3, Saturday: « 2 parties avec exactement le même score » is only known when the run is over
    await goDay(2, 5);
    await run(() => { __t.S.laps = 12; __t.S.t = 30; });
    s = await st(); check(!s.done.includes('a'), 'même score réussi avec une seule partie');
    await run(() => { __t.S.laps = 12; __t.S.t = 31; });
    s = await st(); check(s.done.includes('a'), 'deux parties au même score non comptées ' + JSON.stringify(s));
    // a new day: new missions; the save is sealed
    await P.tap('#homeFromOver');
    await goDay(2, 6); await P.evaluate(() => missionsBadge());
    check((await P.textContent('#missBadge')) === '2' && (await st()).done.length === 0, 'missions pas renouvelées le lendemain');
    await P.evaluate(pre => { const v = JSON.parse(localStorage.getItem(pre + 'v2.missions')); v.done = ['a', 'b', 'bonus']; localStorage.setItem(pre + 'v2.missions', JSON.stringify(v)); }, t.pre);
    await P.reload(); await wait(300);
    check((await ls(P, t.pre, 'v2.missions')) === null || !(await ls(P, t.pre, 'v2.missions')).done.length, 'missions modifiées à la main non effacées');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'missions verrouillées avant le grade Cadet'(){
    const t = await open('app', {missions: true, store: {'v2.ranks': {rank: 0, done: ['c1', 'c2'], inv3: 0}}}), P = t.page;
    check((await P.textContent('#missBadge')) === '🔒', 'pastille de verrou absente');
    await P.tap('#missBtn'); await wait(150);
    check(await P.isVisible('#msLock') && await P.isHidden('#msBody') && (await P.textContent('#msLockProg')).includes('2 / 6'), 'écran des missions verrouillées faux');
    await P.tap('#msClose');
    await playUntilOver(P, () => { __t.S.laps = 70; });
    check((await P.evaluate(() => missions.runs.length)) === 0 && await P.isHidden('#overMissions'), 'missions comptées avant le grade Cadet');
    await P.evaluate(() => { ranks.rank = 1; saveRanks(); }); await P.tap('#homeFromOver'); await wait(150);
    check((await P.textContent('#missBadge')) === '2', 'missions pas ouvertes au grade Cadet');
    await P.tap('#missBtn'); await wait(150);
    check(await P.isHidden('#msLock') && await P.isVisible('#msBody'), 'écran des missions toujours verrouillé');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'missions : choix du jour sur /beta/'(){
    const t = await open('beta', {missions: true}), P = t.page;
    for (let i = 0; i < 5; i++) await P.tap('#title');
    await P.tap('#mtWeek [data-w="1"]'); await P.tap('#mtDay [data-d="4"]');
    check((await P.textContent('#mtNow')).includes('33 frôlements en une partie'), 'jour choisi non appliqué : ' + await P.textContent('#mtNow'));
    await P.tap('#testClose'); await P.tap('#missBtn'); await wait(150);
    check((await P.textContent('#msDay')).includes('33 frôlements en une partie') && (await P.textContent('#msTheme')) === 'Frôlements', 'écran Missions pas au jour choisi');
    await P.reload(); await wait(300); await P.tap('#missBtn'); await wait(150);
    check((await P.textContent('#msDay')).includes('33 frôlements'), 'jour choisi oublié après relance');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'boutique : achat, célébration, équipement'(){
    const t = await open('beta');
    for (let i = 0; i < 5; i++) await t.page.tap('#title');
    await t.page.tap('#addGems'); await t.page.tap('#testClose');
    await t.page.tap('#shopBtn'); await t.page.tap('[data-buy=comete]'); await t.page.tap('#confirmYes'); await wait(1100);
    check(await t.page.isVisible('#unlock'), 'pas d’écran « Nouveau skin »');
    await t.page.tap('#unlockClose');
    check((await ls(t.page, t.pre, 'v2.wallet')) === 860, 'prix mal déduit');
    await t.page.reload(); await wait(300);
    check((await ls(t.page, t.pre, 'v2.owned')).includes('comete'), 'skin perdu après relance (sceau ?)');
    await t.page.tap('#shopBtn'); await t.page.tap('[data-equip=sonde]');
    check((await ls(t.page, t.pre, 'v2.skin')) === 'sonde', 'équipement non pris en compte');
    // 2.9.6: sorting (the equipped skin first), remembered
    const order = () => t.page.$$eval('#skins canvas', l => l.map(c => c.dataset.skin).join());
    check((await order()) === 'sonde,comete,glacier,nebuleuse,aurore,trounoir,supernova,mezen,commandant,legende,regulus', 'tri par prix faux : ' + await order());
    await t.page.tap('#shopSort [data-s=rarity]');
    check((await order()) === 'sonde,comete,glacier,nebuleuse,aurore,legende,trounoir,supernova,commandant,mezen,regulus', 'tri par rareté faux : ' + await order());
    await t.page.tap('#shopSort [data-s=new]'); await t.page.tap('[data-equip=comete]');
    check((await order()).startsWith('comete,regulus,legende,commandant,supernova,mezen'), 'tri « Nouveaux » faux : ' + await order());
    await t.page.reload(); await wait(300); await t.page.tap('#shopBtn');
    check((await t.page.getAttribute('#shopSort [data-s=new]', 'aria-pressed')) === 'true', 'tri non mémorisé');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'flèche retour sur chaque écran (fixe au défilement)'(){
    const t = await open('app', {device: 'iPhone SE'});
    check(await t.page.isHidden('#backBtn'), 'flèche visible sur l’accueil');
    for (const [btn, screen] of [['#setBtn', 'settings'], ['#boardBtn', 'board'], ['#profileBtn', 'profile'], ['#shopBtn', 'shop']]){
      await t.page.tap(btn); await wait(150);
      check(await t.page.isVisible('#backBtn'), `${screen} : pas de flèche retour visible`);
      await t.page.evaluate(id => { document.getElementById(id).scrollTop = 99999; }, screen); await wait(100);
      const r = await t.page.evaluate(() => { const b = document.getElementById('backBtn').getBoundingClientRect(); return {top: b.top, left: b.left}; });
      check(r.top >= 0 && r.top < 80 && r.left < 60, `${screen} : flèche pas en haut à gauche après défilement (${r.top}, ${r.left})`);
      await t.page.tap('#backBtn'); await wait(150);
      check(await t.page.isVisible('#menu'), `${screen} : la flèche ne ramène pas à l’accueil`);
      check(await t.page.isHidden('#backBtn'), `${screen} : flèche restée sur l’accueil`);
    }
    await t.page.tap('#setBtn'); await t.page.tap('#howBtn'); await t.page.tap('#backBtn'); await wait(150);
    check(await t.page.isVisible('#settings'), '« Comment jouer » : la flèche ne ramène pas aux réglages');
    await t.page.tap('#backBtn'); await wait(150); await t.page.tap('#play'); await wait(200);
    check(await t.page.isHidden('#backBtn'), 'flèche visible pendant la partie');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'seconde chance : 100 éclats, une fois par partie'(){
    const t = await open('app', {store: {'v2.gems': 250, 'v2.wallet': 250, 'v2.games': 3}, seal: true});
    await t.page.tap('#play'); await wait(300);
    const crash = () => t.page.evaluate(() => { const S = __t.S; S.laps = 17; S.rocks.length = 0;
      const o = makeRock(S.lane, S.a + .05); o.born = -9; S.rocks.push(o); });
    await crash(); await t.page.waitForSelector('#second:not([hidden])', {timeout: 5000});
    check((await t.page.textContent('#secondLaps')) === '17', 'mauvais nombre de tours affiché');
    check((await ls(t.page, t.pre, 'v2.games')) === 3, 'partie comptée avant le choix');
    await t.page.tap('#secondYes'); await wait(300);
    check(await t.page.evaluate(() => mode === 'play' && __t.S.laps === 17 && __t.S.rocks.length === 0), 'la partie ne reprend pas au même tour');
    check((await ls(t.page, t.pre, 'v2.wallet')) === 150, 'les 100 éclats ne sont pas déduits');
    await t.page.evaluate(() => { const S = __t.S, o = makeRock(S.lane, S.a + .05); o.born = -9; S.rocks.push(o); });
    await wait(400);
    check(await t.page.evaluate(() => mode === 'play'), 'pas de protection juste après la reprise');
    await t.page.evaluate(() => { __t.S.shield = 0; }); await crash();
    await t.page.waitForSelector('#over:not([hidden])', {timeout: 5000});
    check(await t.page.isHidden('#second'), 'seconde chance proposée deux fois');
    check((await ls(t.page, t.pre, 'v2.games')) === 4 && (await t.page.textContent('#finalScore')) === '17', 'partie mal comptée après la reprise');
    check((await ls(t.page, t.pre, 'v2.wallet')) === 150, 'porte-monnaie faux');
    // refus (temps écoulé) et porte-monnaie insuffisant
    await t.page.tap('#again'); await wait(300); await crash();
    await t.page.waitForSelector('#second:not([hidden])', {timeout: 5000});
    await t.page.waitForSelector('#over:not([hidden])', {timeout: 9000});
    check((await ls(t.page, t.pre, 'v2.wallet')) === 150, 'éclats déduits sans accord');
    await t.page.evaluate(() => { wallet = 50; });
    await t.page.tap('#again'); await wait(300); await crash();
    await t.page.waitForSelector('#over:not([hidden])', {timeout: 5000});
    check(await t.page.isHidden('#second'), 'proposée sans assez d’éclats');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'sceau : modification à la main remise à zéro'(){
    const t = await open('app', {store: {'v2.gems': 50, 'v2.wallet': 50, 'v2.best': 20}, seal: true});
    check((await t.page.textContent('#menuBest')) === '20', 'progression légitime perdue');
    await t.page.evaluate(pre => localStorage.setItem(pre + 'v2.wallet', '999999'), t.pre);
    await t.page.reload(); await wait(300);
    check((await t.page.textContent('#menuGems')) === '0', 'la triche à la main n’est pas remise à zéro');
    await t.close();
  },
  async 'correction des tricheurs (2.1.1)'(){
    const cheat = await open('app', {store: {'v2.gems': 40, 'v2.wallet': 1500, 'v2.owned': ['sonde', 'comete', 'trounoir'], 'v2.skin': 'trounoir', 'v2.laps': 120}, seal: true});
    check(await cheat.page.isVisible('#notice'), 'tricheur non repéré');
    check((await ls(cheat.page, cheat.pre, 'v2.wallet')) === 20, 'porte-monnaie ≠ moitié des éclats gagnés');
    check(JSON.stringify(await ls(cheat.page, cheat.pre, 'v2.owned')) === '["sonde"]', 'skins non retirés');
    await cheat.close();
    const honest = await open('app', {store: {'v2.gems': 500, 'v2.wallet': 80, 'v2.owned': ['sonde', 'comete', 'glacier'], 'v2.laps': 900}, seal: true});
    check(!(await honest.page.isVisible('#notice')), 'joueur honnête puni à tort');
    await honest.close();
  },
  async 'mode caché : absent de l’application, présent sur /beta/'(){
    for (const [v, expected] of [['app', false], ['beta', true]]){
      const t = await open(v);
      for (let i = 0; i < 5; i++) await t.page.tap('#title');
      await wait(200);
      check((await t.page.isVisible('#test')) === expected, `${v} : mode caché ${expected ? 'absent' : 'accessible'}`);
      if (expected){                               // /beta/: every skin, kept after a reload (grade skins included)
        await t.page.tap('#allSkins'); await t.page.reload(); await wait(400);
        check(await t.page.evaluate(() => SKINS.every(k => owned.includes(k.id))), '/beta/ : « Tous les skins » ne débloque pas tout');
      }
      await t.close();
    }
  },
  async 'classement : pseudo, envoi, rang, file hors connexion'(){
    const t = await open('app');
    await playUntilOver(t.page, () => { __t.S.laps = 9; });
    check(await t.page.isVisible('#overPseudo'), 'pas d’invitation à choisir un pseudo');
    await t.page.tap('#overPseudo');
    await t.page.fill('#pseudoInput', 'gros connard'); await t.page.tap('#pseudoOk'); await wait(300);
    check((await t.page.textContent('#pseudoErr')).includes('pas autorisé'), 'pseudo grossier accepté');
    await t.page.fill('#pseudoInput', 'Testeur_1'); await t.page.tap('#pseudoOk'); await wait(1200);
    check((await t.page.textContent('#overRank')).includes('1er'), 'rang absent en fin de partie');
    // 2.9.6: one free change, then 3 ads, once a month
    const P = t.page;
    await P.evaluate(() => { AD_TIME = .2; openPseudo('over'); }); await wait(100);
    check((await P.textContent('#pseudoInfo')).includes('1 changement de pseudo gratuit'), 'changement gratuit non annoncé : ' + await P.textContent('#pseudoInfo'));
    await P.fill('#pseudoInput', 'Testeur_2'); await P.tap('#pseudoOk'); await wait(100);
    check((await P.textContent('#pseudoOk')) === 'CONFIRMER' && (await P.textContent('#pseudoInfo')).includes('seul changement gratuit'), 'pas de confirmation du changement gratuit');
    await P.tap('#pseudoOk'); await wait(600);
    check(t.db.players[Object.keys(t.db.players)[0]] === 'Testeur_2', 'changement gratuit refusé');
    await P.evaluate(() => openPseudo('over')); await wait(100);
    check((await P.textContent('#pseudoInfo')).includes('3 publicités'), 'publicités non annoncées : ' + await P.textContent('#pseudoInfo'));
    await P.fill('#pseudoInput', 'Testeur_3'); await P.tap('#pseudoOk'); await wait(100);
    check((await P.textContent('#pseudoOk')) === 'REGARDER 3 PUBS', 'bouton des publicités absent');
    await P.tap('#pseudoOk'); await wait(100); check(await P.isVisible('#ad') && (await P.textContent('#adNum')) === '1 / 3', 'pas de publicité');
    await P.tap('#adQuit'); await wait(200);
    check(await P.isVisible('#pseudoBox') && t.db.players[Object.keys(t.db.players)[0]] === 'Testeur_2', 'publicité abandonnée : pseudo changé quand même');
    await P.tap('#pseudoOk'); await wait(100); await P.tap('#pseudoOk');
    await P.waitForSelector('#over:not([hidden])', {timeout: 5000}); await wait(300);
    check(t.db.players[Object.keys(t.db.players)[0]] === 'Testeur_3', 'changement après 3 publicités refusé');
    await P.evaluate(() => openPseudo('over')); await wait(100);
    check((await P.textContent('#pseudoInfo')).includes('Prochain changement possible le 1er janvier'), 'date du prochain changement absente : ' + await P.textContent('#pseudoInfo'));
    await P.fill('#pseudoInput', 'Testeur_4'); await P.tap('#pseudoOk'); await wait(100);
    check((await P.textContent('#pseudoErr')).includes('déjà changé de pseudo ce mois-ci'), 'deuxième changement du mois accepté');
    await P.tap('#pseudoLater'); await wait(100);
    t.db.offline = true;
    await playUntilOver(t.page, () => { __t.S.laps = 3; }); await wait(800);
    check((await ls(t.page, t.pre, 'v2.pending')).length === 1, 'partie hors connexion non gardée');
    t.db.offline = false; await t.page.evaluate(() => dispatchEvent(new Event('online'))); await wait(1500);
    check((await ls(t.page, t.pre, 'v2.pending')).length === 0, 'partie en attente non envoyée au retour du réseau');
    t.db.players.x = '<img src=x onerror=alert(1)>'; t.db.scores.push({p_id: 'x', p_laps: 80, p_duration: 160, p_gems: 30, p_best_chain: 12});
    await t.page.tap('#homeFromOver'); await t.page.tap('#boardBtn'); await wait(800);
    check((await t.page.$$('#boardList li')).length === 2, 'classement incomplet');
    check(await t.page.evaluate(() => !document.querySelector('#boardList img')), 'pseudo interprété comme du code');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'profil d’un joueur depuis le classement'(){
    const t = await open('app', {store: {'v2.pseudo': 'Moi_42', 'v2.owned': ['sonde', 'comete', 'aurore'], 'v2.skin': 'aurore', 'v2.gems': 2000, 'v2.wallet': 0}, seal: true});
    const me = await t.page.evaluate(pre => JSON.parse(localStorage.getItem(pre + 'v2.pid')), t.pre);
    t.db.players[me] = 'Moi_42'; t.db.players.x = 'Rival<b>'; t.db.skins.x = {skin: 'glacier', skins: ['sonde', 'glacier', 'mezen']}; t.db.grades.x = 3;
    t.db.scores.push({p_id: 'x', p_laps: 80, p_duration: 160, p_gems: 30, p_best_chain: 12}, {p_id: 'x', p_laps: 40, p_duration: 90, p_gems: 9, p_best_chain: 4},
                     {p_id: me, p_laps: 20, p_duration: 50, p_gems: 3, p_best_chain: 1});
    t.db.players.y = 'Ancien'; t.db.scores.push({p_id: 'y', p_laps: 10, p_duration: 30, p_gems: 1, p_best_chain: 0});
    await wait(4500);                                          // sent shortly after start (not to slow the start down)
    check(JSON.stringify(t.db.skins[me]) === JSON.stringify({skin: 'aurore', skins: ['sonde', 'comete', 'aurore']}), 'mes skins ne sont pas envoyés : ' + JSON.stringify(t.db.skins[me]) + ' ' + t.db.calls + ' ' + JSON.stringify(await t.page.evaluate(() => [pseudo, owned, equipped])));
    await t.page.tap('#boardBtn'); await wait(800);
    await t.page.tap('#boardList li:first-child'); await wait(600);
    check(await t.page.isVisible('#player'), 'le profil du joueur ne s’ouvre pas');
    check((await t.page.textContent('#plName')) === 'Rival<b>', 'pseudo mal affiché');
    check((await t.page.textContent('#plGrade')) === '🛰️ Commandant de bord', 'grade du joueur absent : ' + await t.page.textContent('#plGrade'));
    check(t.db.grades[me] === 4, 'mon grade n’est pas envoyé : ' + t.db.grades[me]);
    check(await t.page.evaluate(() => !document.querySelector('#player .pname b')), 'pseudo interprété comme du code');
    check((await t.page.textContent('#plBest')).startsWith('80') && (await t.page.textContent('#plRank')) === '1er', 'record ou rang faux');
    check((await t.page.textContent('#plChain')) === 'x12' && (await t.page.textContent('#plGames')) === '2', 'série ou parties fausses');
    const off = await t.page.$$eval('#plSkins canvas', l => l.map(c => c.className === 'off' ? 0 : 1).join(''));
    const SKINS_ORDER = await t.page.evaluate(() => SKINS.map(k => ['sonde', 'glacier', 'mezen'].includes(k.id) ? 1 : 0).join(''));
    check(off === SKINS_ORDER, 'skins débloqués faux : ' + off);
    check((await t.page.textContent('#plSkinCount')).includes('Glacier'), 'skin équipé absent');
    await t.page.tap('#backBtn'); await wait(300);
    check(await t.page.isVisible('#board'), 'la flèche ne ramène pas au classement');
    await t.page.tap('#boardList li:nth-child(3)'); await wait(600);
    check((await t.page.textContent('#plSkinCount')).includes('mise à jour'), 'joueur sans skins envoyés : pas de message');
    await t.page.tap('#plClose'); await wait(200);
    t.db.offline = true; await t.page.tap('#boardList li:first-child'); await wait(600);
    check((await t.page.textContent('#plMsg')).includes('indisponible'), 'pas de message sans connexion');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'profil et partage'(){
    const t = await open('app', {store: {'v2.pseudo': 'Testeur_1'}});
    t.db.players[await t.page.evaluate(pre => JSON.parse(localStorage.getItem(pre + 'v2.pid')), t.pre)] = 'Testeur_1';
    await playUntilOver(t.page, () => { __t.S.laps = 12; __t.S.bestChain = 3; }); await wait(800);
    await t.page.tap('#shareRun'); await wait(1500);
    const size = await t.page.evaluate(() => { const i = document.getElementById('shareImg'); return i.naturalWidth + 'x' + i.naturalHeight; });
    check(size === '1080x1350', `image de partage : ${size}`);
    await t.page.tap('#shareClose'); await t.page.tap('#homeFromOver'); await t.page.tap('#profileBtn'); await wait(1200);
    const bestNow = await t.page.evaluate(() => __t.best), shown = await t.page.textContent('#pBest');
    check(bestNow >= 12 && shown.startsWith(String(bestNow)), `record du profil « ${shown} » ≠ ${bestNow}`);
    check((await t.page.textContent('#profRanks')).includes('1er'), 'rang absent du profil');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'réglages : mémorisés, chrono, effets réduits'(){
    const t = await open('app');
    await t.page.tap('#setBtn'); await t.page.tap('#swClock'); await t.page.tap('#swFx'); await t.page.tap('#swSound');
    await t.page.reload(); await wait(300); await t.page.tap('#setBtn');
    const st = await t.page.evaluate(() => ['swSound', 'swFx', 'swClock'].map(i => document.getElementById(i).getAttribute('aria-checked')).join());
    check(st === 'false,true,false', `réglages non mémorisés (${st})`);
    await t.page.tap('#setClose'); await t.page.tap('#play'); await wait(300);
    check(await t.page.isHidden('#clock'), 'chrono toujours affiché');
    await t.page.evaluate(() => { const S = __t.S; S.laps = 29; S.lapAcc = Math.PI*2 - .02; });
    let mx = 0; for (let i = 0; i < 10; i++){ await wait(100); mx = Math.max(mx, await t.page.evaluate(() => __t.fx())); }
    check(mx > 0 && mx <= .35, `éclair non adouci (${mx.toFixed(2)})`);
    await t.close();
  },
  async 'lien Claude : message sans connexion'(){
    const t = await open('claude');
    await t.page.tap('#boardBtn'); await wait(400);
    check((await t.page.textContent('#boardMsg')).includes("uniquement dans l'application"), 'message du lien Claude absent');
    check(t.db.calls.length === 0, 'le lien Claude a tenté de joindre le serveur');
    await t.close();
  },
  async 'mode hors ligne de l’application'(){
    const t = await open('app', {sw: true});
    await t.page.evaluate(() => navigator.serviceWorker.ready); await t.page.reload(); await wait(800);
    await t.ctx.setOffline(true); await t.page.reload(); await wait(800);
    check(await t.page.isVisible('#menu'), 'le jeu ne s’ouvre pas hors connexion');
    await t.page.tap('#play'); await wait(800);
    check(await t.page.evaluate(() => __t.S.t > 0), 'la partie ne démarre pas hors connexion');
    await t.close();
  },
  async 'équité : un passage toujours libre (pilote, 25 s dès le tour 29)'(){
    const t = await open('app');
    await t.page.tap('#play'); await wait(300);
    await t.page.evaluate(() => {
      const S0 = __t.S; S0.laps = 29; S0.t = 70; S0.storm = true; window.__hits = 0;
      const TAU = 2*Math.PI, md = x => ((x % TAU) + TAU) % TAU;
      setInterval(() => { const S = __t.S, L = __t.lanes, u = __t.unit;
        const danger = (lane, T) => S.rocks.some(o => { if (o.passed || o.lane !== lane) return false;
          const ah = md(S.dir*(o.a - S.a)), half = (o.size*.8 + 9*u)/L[lane]; return ah < (S.omega + (o.w || 0))*T + half || ah > TAU - half; });
        if (danger(S.lane, .12) && !danger(1 - S.lane, .12)) __t.hop();
      }, 8);
    });
    await wait(25000);
    check(!(await t.page.isVisible('#over')), 'le pilote s’est fait toucher : passage bloqué ?');
    await t.close();
  },
  async 'images effacées par Android (bug 2.7.1) : rien ne reste à l’écran'(){
    const t = await open('app', {device: 'Galaxy S9+'});
    await t.page.tap('#play'); await wait(800);
    const look = () => t.page.evaluate(() => { const d = DPR, px = (x, y) => [...ctx.getImageData(Math.round(x*d), Math.round(y*d), 1, 1).data];
      return {planet: px(cx + R0*.3, cy + R0*.3), corner: px(6, H - 6)}; });
    const wipe = () => t.page.evaluate(() => { if (bgCache) bgCache.img.width = bgCache.img.width; for (const sp of glowCache.values()) sp.img.width = sp.img.width; });
    const ok = (p, what) => { check(p.planet[0] > 120 && p.planet[0] > p.planet[2], `${what} : planète absente ${p.planet}`); check(p.corner[0] < 40 && p.corner[3] === 255, `${what} : fond pas repeint ${p.corner}`); };
    // 1. emptied while away, then the app comes back
    await wipe(); await t.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(300);
    ok(await look(), 'retour au premier plan');
    // 2. emptied without any warning: the safety net repaints within a second, and nothing smears meanwhile
    await wipe(); await wait(120);
    check((await look()).corner[3] === 255, 'traînées : écran pas effacé entre deux images');
    await wait(1300); ok(await look(), 'sans avertissement');
    check(t.errors.length === 0, `erreurs ${t.errors}`); await t.close();
  },
  async 'dessin allégé : halos copiés, pas recalculés'(){
    const t = await open('app', {device: 'Pixel 7'});
    await t.page.tap('#play'); await wait(300);
    const r = await t.page.evaluate(() => new Promise(res => {
      mode = 'paused'; document.getElementById('paused').hidden = true;
      S.rocks = []; for (let i = 0; i < 8; i++){ const o = makeRock(i % 2, S.a + .6 + i*.7); o.born = -9; S.rocks.push(o); }
      S.gems = []; addGem(0, S.a + 1.2, true, 0); S.gems[0].born = -9;
      let frames = 0;
      setTimeout(() => {                                       // the pictures are painted during the first frames
        let blur = 0, grad = 0;
        const sb = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'shadowBlur');
        Object.defineProperty(ctx, 'shadowBlur', {configurable: true, get(){ return sb.get.call(this); }, set(v){ if (v > 0) blur++; sb.set.call(this, v); }});
        const cr = ctx.createRadialGradient.bind(ctx); ctx.createRadialGradient = (...a) => { grad++; return cr(...a); };
        const tick = () => { if (++frames < 30) requestAnimationFrame(tick); else {
          delete ctx.shadowBlur; delete ctx.createRadialGradient;
          const o = S.rocks[3], p = pos(o.a, lanes[o.lane]), d = DPR, px = (x, y) => ctx.getImageData(Math.round(x*d), Math.round(y*d), 1, 1).data;
          const near = px(p.x + o.size*1.15, p.y), far = px(p.x + o.size*4, p.y);   // just outside the rock (its edge is at .72 to 1.04 x size) / open space
          res({blur, grad, near: near[0], far: far[0], cache: glowCache.size});
        } };
        requestAnimationFrame(tick);
      }, 400);
    }));
    check(r.blur === 0, `${r.blur} flous recalculés en 30 images (attendu : 0)`);
    check(r.grad === 0, `${r.grad} dégradés recalculés en 30 images (attendu : 0)`);
    check(r.near > r.far + 15, `halo rouge des astéroïdes absent (${r.near} contre ${r.far} dans le vide)`);
    check(r.cache < 40, `trop d'images en mémoire : ${r.cache}`);
    check(t.errors.length === 0, `erreurs : ${t.errors}`);
    await t.close();
  },

  async 'multivers : niveau 1 valide, terminé par le pilote automatique, rien d’autre ne bouge'(){
    const t = await open('app', {store: {'v2.best': 12, 'v2.games': 3, 'v2.wallet': 50, 'v2.gems': 50}, seal: true});
    const before = await snapshot(t.page, t.pre);
    check((await t.page.evaluate(() => LEVELS.filter(L => !L.soon).map(L => levelProblems(L).join(', ')))).every(x => x === ''), 'niveau invalide');
    await openLevel(t);
    check(await t.page.evaluate(() => mode === 'play' && !!S.lvl && document.getElementById('lvlMsg').textContent === 'Essai 1'), '« Essai 1 » absent');
    const r = await levelPilot(t.page);
    check(r.crashes.length === 0, 'le pilote a heurté un astéroïde à ' + r.crashes);
    check(r.end, 'écran « Niveau terminé » absent ' + JSON.stringify({mode: r.mode, t: r.t}));
    const dur = await t.page.evaluate(() => S.lvl.tl.dur);
    check(dur >= 60 && dur <= 90, `durée du niveau ${dur} s (attendu : 60 à 90 s)`);
    check(r.got.length === 3, `comètes attrapées : ${r.got.length} / 3`);
    const rec = (await ls(t.page, t.pre, 'v2.levels')).m1n1;
    check(rec.d && rec.f === 1 && rec.t === 1 && rec.b === 100 && rec.c.join() === '1,1,1', 'sauvegarde du niveau ' + JSON.stringify(rec));
    check((await t.page.textContent('#leTries')) === '1', 'essais affichés');
    check((await t.page.$$('#leComets i.now')).length === 3, 'comètes affichées');
    check((await t.page.textContent('#leReward')).includes('1 / 3'), 'récompense : progression du monde absente');
    check(JSON.stringify(await snapshot(t.page, t.pre)) === JSON.stringify(before), 'record, parties, éclats, stats, série, grades ou missions ont changé');
    check((await ls(t.page, t.pre, 'v2.events') || []).some(e => e.k === 'view' && e.d.s === 'niveau' && e.d.fini), 'statistique « niveau » absente');
    check(await t.page.evaluate(() => !!localStorage.getItem('orbite.v2.seal6')), 'sceau 6 absent');
    await t.page.tap('#leBack'); await wait(200);
    check(await t.page.isVisible('#home2') && !(await t.page.isVisible('#home1')), 'retour : pas sur l’écran Multivers');
    check((await t.page.textContent('#mvLevels')).includes('réussi'), 'niveau non marqué « réussi »');
    check(t.errors.length === 0, `erreurs : ${t.errors}`); await t.close();
  },
  async 'multivers : niveaux 2 et 3 (personnalité, musique, terminés par le pilote)'(){
    const t = await open('app');
    // each level: a valid grid, its own zones, bodies and song, one section of music per measure, a rising tempo, harder than the last
    const info = await t.page.evaluate(() => LEVELS.map(L => ({id: L.id, ok: !levelProblems(L).length, zones: L.zones, bodies: L.zones.map(z => ZONES[z].body), song: L.musique,
      laps: SONGS[L.musique].laps.length, lines: L.grille.length, bpm: [L.bpm, ...Object.values(L.tempo)], diff: Object.keys(LVL_DIFF).indexOf(L.diff), dur: levelTimeline(L).dur,
      chords: SONGS[L.musique].laps.every(l => CHORDS[l[1]] && CHORDS[l[2]] && DRUMS[l[0]] && (!l[4] || MELODY[l[4]]))})));
    check(info.length === 3 && info.every(x => x.ok && x.laps === x.lines && x.chords && x.dur >= 60 && x.dur <= 90), 'niveaux : ' + JSON.stringify(info));
    check(new Set(info.flatMap(x => x.zones)).size === 10 && new Set(info.flatMap(x => x.bodies)).size === 10 && new Set(info.map(x => x.song)).size === 3, 'zones, astres ou musiques partagés');
    check(info[1].diff > info[0].diff && info[2].diff > info[1].diff && info.every(x => x.bpm.every((b, i) => !i || b > x.bpm[i - 1])), 'difficulté ou tempo qui ne montent pas');
    check(info[1].bpm[0] > info[0].bpm[0] && info[2].bpm[0] > info[1].bpm[0], 'tempo de départ des niveaux 2 et 3');
    for (const [id, sig] of [['m1n2', ['onde', 'météore', 'poursuivant']], ['m1n3', ['propulsion', 'jet', 'double inversion']]]){
      await t.page.evaluate(id => { levelQuit(); levelStart(id); }, id); await wait(100);
      const r = await levelPilot(t.page);
      check(r.end && r.crashes.length === 0 && r.got.length === 3, `${id} : pilote ${JSON.stringify({end: r.end, c: r.crashes, got: r.got})}`);
      check(sig.every(k => r.kinds.includes(k)), `${id} : mécaniques phares absentes (${r.kinds})`);
      check(r.zones.length === 3, `${id} : zones traversées ${r.zones}`);
      check((await ls(t.page, t.pre, 'v2.levels'))[id].d, `${id} : pas validé`);
    }
    check(t.errors.length === 0, `erreurs : ${t.errors}`); await t.close();
  },
  async 'multivers : voyage (4 zones, tempo qui monte, Propulsion, astéroïdes rapides et sauteurs)'(){
    const t = await open('app');
    await openLevel(t);
    const r = await levelPilot(t.page, {secs: 47.5, until: 46.5});
    check(r.crashes.length === 0, 'choc du pilote à ' + r.crashes);
    check(r.zones.join() === 'lune,ceinture,nebuleuse', 'zones traversées : ' + r.zones);
    check(r.speeds.length === 3 && r.speeds.map(Number).every((x, i, l) => !i || x > l[i - 1]), 'le tempo ne fait pas monter la vitesse : ' + r.speeds);
    check(['rapide', 'sauteur', 'propulsion'].every(k => r.kinds.includes(k)), 'nouveautés absentes : ' + r.kinds);
    const body = await t.page.evaluate(() => ZONES[S.lvl.zone].body);
    check(body === 'pulsar', 'astre de la nébuleuse : ' + body);
    // Propulsion with a real finger: hold = outer orbit, let go = inner orbit
    const lanes2 = await t.page.evaluate(() => { const c = document.getElementById('c'), out = [];
      c.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, clientX: 50, clientY: 300})); out.push(S.lane);
      window.dispatchEvent(new PointerEvent('pointerup', {bubbles: true})); out.push(S.lane);
      c.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true, clientX: 50, clientY: 300})); out.push(S.lane); return out; });
    check(lanes2.join() === '1,0,1', 'Propulsion : maintenir / relâcher ' + lanes2);
    await t.page.keyboard.up('Space');
    check(await t.page.evaluate(() => S.lane === 0), 'Propulsion : relâcher Espace ne redescend pas');
    const end = await levelPilot(t.page);
    check(end.end && end.crashes.length === 0 && end.zones.includes('soleil'), 'fin du voyage ' + JSON.stringify({end: end.end, c: end.crashes, z: end.zones}));
    check(['apesanteur', 'poursuivant', 'météore'].every(k => r.kinds.includes(k)) && ['onde', 'jet', 'double inversion'].every(k => end.kinds.includes(k)), 'obstacles absents : ' + r.kinds + ' / ' + end.kinds);
    check(await t.page.evaluate(() => S.lvl.zone === 'soleil' && S.lvl.prop), 'arrivée : pas au Soleil, ou plus en Propulsion (le Soleil finit en Propulsion depuis le 18/12/2026)');
    check(t.errors.length === 0, `erreurs : ${t.errors}`); await t.close();
  },
  async 'multivers : essais identiques, relance rapide, essais comptés'(){
    const t = await open('app');
    await openLevel(t);
    const a = await levelPilot(t.page, {hops: false, stopAfterCrash: 1});
    const b = await levelPilot(t.page, {hops: false, stopAfterCrash: 1});
    check(a.crashes.length === 1 && b.crashes.length === 1, 'pas de choc sans toucher l’écran');
    check(a.crashes[0] === b.crashes[0], `deux essais différents : choc à ${a.crashes[0]} puis ${b.crashes[0]} s`);
    check(JSON.stringify(a.rocks) === JSON.stringify(b.rocks), 'astéroïdes différents d’un essai à l’autre');
    const rec = (await ls(t.page, t.pre, 'v2.levels')).m1n1;
    check(rec.t === 2 && !rec.d && rec.b > 0 && rec.b < 20, 'essais / meilleur % ' + JSON.stringify(rec));
    const r = await t.page.evaluate(() => ({msg: document.getElementById('lvlMsg').textContent, t: S.lvl.t, wait: S.lvl.wait}));
    check(r.msg === 'Essai 3' && r.t === 0, 'relance : ' + JSON.stringify(r));
    check(await t.page.evaluate(() => { const e = document.getElementById('lvlTry'), b = e.getBoundingClientRect(); return e.textContent === 'Essai 3' && b.height > 0 && b.top > document.querySelector('.lvltrack').getBoundingClientRect().bottom; }), 'compteur d’essais absent sous la barre');
    check(await t.page.evaluate(() => { let n = 0; while (S.lvl.wait > 0 && n < 120){ update(1/60); n++; } return n/60 + .6 < 1; }), 'relance en plus d’une seconde');
    // a third attempt, played well up to 30 s, then left from the pause screen: not counted as a failure
    await levelPilot(t.page, {secs: 32, until: 30, stopAfterCrash: 1});
    await t.page.keyboard.press('Escape'); await wait(150);
    check(await t.page.isVisible('#paused'), 'Échap ne met pas en pause');
    await t.page.tap('#homeFromPause'); await wait(200);
    check(await t.page.isVisible('#home2'), 'Quitter : pas de retour au Multivers');
    check((await ls(t.page, t.pre, 'v2.games')) === null, 'un niveau a été compté comme partie');
    // coming back: the counter starts again at 1 (attempts of this visit), the total stays saved
    await t.page.tap('[data-go=m1n1]'); await wait(200);
    check(await t.page.evaluate(() => document.getElementById('lvlTry').textContent === 'Essai 1' && document.getElementById('lvlMsg').textContent === 'Essai 1'), 'compteur pas remis à 1 en revenant');
    check(t.errors.length === 0, `erreurs : ${t.errors}`); await t.close();
  },
  async 'multivers : entraînement, points de reprise prévus et posés (C / X)'(){
    const t = await open('app');
    await openLevel(t, true);
    await t.page.evaluate(() => { window.__noAutoCp = true; });              // automatic beacons: their own test
    check(await t.page.isVisible('#flagPut') && await t.page.isVisible('#flagDrop'), 'boutons de points de reprise absents');
    const cps = await t.page.evaluate(() => S.lvl.tl.cps);
    const a = await levelPilot(t.page, {until: 30, stopAfterCrash: 1});      // plays well until 30 s, then lets go
    check(await t.page.evaluate(() => document.getElementById('lvlTry').textContent) === 'Essai 2', 'compteur d’essais de l’entraînement');
    const from = await t.page.evaluate(() => S.lvl.t);
    check(a.crashes.length === 1 && Math.abs(from - Math.max(...cps.filter(c => c <= a.crashes[0]))) < 1e-6, `reprise à ${from} s au lieu du dernier point prévu`);
    await t.page.evaluate(() => { while (S.lvl.wait > 0) update(1/60); });
    await levelPilot(t.page, {secs: 2});                                      // a little further, then a flag (C)
    await t.page.keyboard.press('KeyC');
    check(await t.page.evaluate(() => S.lvl.cps.length === 1), 'C ne pose pas de point');
    const flagT = await t.page.evaluate(() => S.lvl.cps[0].t);              // read back: real frames run between two calls
    const tapped = await t.page.evaluate(() => S.lane);
    await t.page.tap('#flagPut');                                             // the button never makes the probe hop
    check(await t.page.evaluate(l => S.lane === l && S.lvl.cps.length === 2, tapped), 'le bouton drapeau a fait sauter la sonde');
    await t.page.keyboard.press('KeyX');
    check(await t.page.evaluate(() => S.lvl.cps.length === 1), 'X ne retire pas le dernier point');
    await levelPilot(t.page, {hops: false, stopAfterCrash: 1});
    check(Math.abs(await t.page.evaluate(() => S.lvl.t) - flagT) < 1e-6, 'reprise pas au point posé');
    // the flag still wins once the probe has passed a planned checkpoint further on (owner, 18/12/2026)
    const later = await t.page.evaluate(f => S.lvl.tl.cps.find(c => c > f + .5), flagT);
    check(later > flagT, 'pas de point prévu après le drapeau');
    await t.page.evaluate(() => { while (S.lvl.wait > 0) update(1/60); });
    const b = await levelPilot(t.page, {until: later + 1, stopAfterCrash: 1});
    const back2 = await t.page.evaluate(() => ({t: S.lvl.t, reached: S.lvl.reached}));
    check(b.crashes.length === 1 && b.crashes[0] > later && back2.reached.includes(later) && Math.abs(back2.t - flagT) < 1e-6, 'drapeau ignoré après un point prévu : ' + JSON.stringify({later, flagT, ...back2, c: b.crashes}));
    const r = await levelPilot(t.page);                                       // the end, from the flag
    check(r.end && (await t.page.textContent('#leTitle')) === 'Entraînement terminé', 'fin de l’entraînement');
    const rec = (await ls(t.page, t.pre, 'v2.levels')).m1n1;
    check(!rec.d && rec.t === 0 && rec.p === 100 && rec.c.join() === '0,0,0', 'l’entraînement a validé quelque chose ' + JSON.stringify(rec));
    check(t.errors.length === 0, `erreurs : ${t.errors}`); await t.close();
  },
  async 'multivers : balises automatiques de l’entraînement (≈ 3 s, jamais sur un obstacle)'(){
    const t = await open('app');
    await t.page.tap('#pgNext'); await wait(200);
    for (const id of ['m1n1', 'm1n2', 'm1n3']){
      await t.page.evaluate(id => levelStart(id, true), id); await wait(100);
      // the steps where a beacon may go: on its orbit, nothing hits just before nor during its free time; never in the Onde
      const info = await t.page.evaluate(() => {
        const v = S.lvl, a = v.autoT;
        const bad = a.filter(b => ondeAt(v, b.t) || (propAt(v, b.t) && b.lane) || b.free < .45 || v.tl.items.some(it => !it.comet && it.wall === undefined
          && it.t > b.t - AUTO_BEFORE && it.t < b.t + Math.min(b.free, 1.2) && (it.chase || it.aim || it.lane === b.lane)));
        return {n: a.length, bad: bad.map(b => b.t), a};
      });
      check(info.n > 0 && info.bad.length === 0, id + ' balises mal placées : ' + JSON.stringify(info.bad));
      // a probe that starts again on any of them, without touching anything, is not hit for a while (≥ 0.35 s)
      const hit = await t.page.evaluate(a => a.filter(b => {
        const v = S.lvl; v.frameClock = true; settings.music = false; v.held = false;
        v.cps = [{t: b.t, lane: b.lane, auto: true}]; levelRetry(null, .01);
        const n = Math.round(Math.min(b.free, 1.2)*60) - 6;
        for (let i = 0; i < n && mode === 'play'; i++){ update(1/60); if (v.dead > 0) return true; }
        return false;
      }).map(b => b.t), info.a);
      check(hit.length === 0, id + ' touché juste après une balise : ' + hit);
      // set while playing: about every 3 s (never less), up to the end (none in the Onde)
      await t.page.evaluate(() => { const v = S.lvl; v.cps = []; levelRetry(0, .01); }); 
      const run = await levelPilot(t.page);
      check(run.end, id + ' pas fini par le pilote');
      const placed = await t.page.evaluate(() => [S.lvl.from, ...S.lvl.cps.filter(c => c.auto).map(c => c.t)]);
      const gaps = placed.slice(1).map((x, i) => x - placed[i]), dur = await t.page.evaluate(() => S.lvl.tl.dur);
      const ondeT = await t.page.evaluate(() => S.lvl.tl.ondeT), inOnde = (a, b) => ondeT.some(o => o > a && o < b);
      check(Math.min(...gaps) >= 3 - 1e-9 && gaps.every((g, i) => g < 7.5 || inOnde(placed[i], placed[i + 1])) && placed[placed.length - 1] > dur - 8, id + ' balises posées : ' + JSON.stringify({placed, dur}));
      console.log('      ' + id + ' : ' + (placed.length - 1) + ' balises, écart max ' + Math.max(...gaps).toFixed(1) + ' s');
      await t.page.evaluate(() => levelQuit()); await wait(150);
    }
    // in play: passed alive, a beacon is set; after a crash the probe starts again at the last one
    await t.page.tap('[data-train=m1n1]'); await wait(200);
    const r = await levelPilot(t.page, {until: 30, stopAfterCrash: 1});
    const s = await t.page.evaluate(() => ({t: S.lvl.t, auto: S.lvl.cps.filter(c => c.auto).map(c => c.t)}));
    const want = Math.max(...s.auto);
    check(r.crashes.length === 1 && s.auto.length >= 6 && want <= r.crashes[0] && r.crashes[0] - want < 6 && Math.abs(s.t - want) < 1e-6, 'reprise pas à la dernière balise : ' + JSON.stringify({c: r.crashes, ...s, want}));
    const end = await levelPilot(t.page);
    check(end.end, 'pas fini depuis une balise');
    // a real attempt has none
    await t.page.tap('#leBack').catch(() => {}); await wait(200);
    await t.page.evaluate(() => levelStart('m1n1', false)); await wait(100);
    await levelPilot(t.page, {secs: 20});
    check(await t.page.evaluate(() => S.lvl.autoT.length === 0 && S.lvl.cps.length === 0), 'balises dans un vrai essai');
    check(t.errors.length === 0, `erreurs : ${t.errors}`); await t.close();
  },
  async 'multivers : accueil en deux écrans (glisser sur le titre, flèches, clavier)'(){
    const t = await open('app');
    check(await t.page.isVisible('#home1') && !(await t.page.isVisible('#home2')), 'premier écran : mode infini attendu');
    const swipe = dx => t.page.evaluate(dx => { const r = document.getElementById('title').getBoundingClientRect(), y = r.top + r.height/2, x = r.left + r.width/2;
      document.getElementById('title').dispatchEvent(new PointerEvent('pointerdown', {clientX: x, clientY: y, bubbles: true}));
      window.dispatchEvent(new PointerEvent('pointerup', {clientX: x + dx, clientY: y, bubbles: true})); }, dx);
    await swipe(120); await wait(100);
    check(await t.page.isVisible('#home2'), 'glisser de gauche à droite ne montre pas le Multivers');
    { const txt = await t.page.textContent('#mvLevels');
      check(['Premier envol', 'Tempête rouge', 'Couronne solaire'].every(n => txt.includes(n)) && (await t.page.$$('#mvLevels [data-go]')).length === 3, 'liste des niveaux : ' + txt); }
    await swipe(-120); await wait(100);
    check(await t.page.isVisible('#home1'), 'glisser à nouveau ne revient pas au mode infini');
    await t.page.tap('#pgNext'); await wait(100);
    check(await t.page.isVisible('#home2'), 'flèche › sans effet');
    await t.page.keyboard.press('ArrowLeft'); await wait(100);
    check(await t.page.isVisible('#home1'), 'flèche gauche du clavier sans effet');
    await t.page.reload(); await wait(300);
    check(await t.page.isVisible('#home1'), 'écran non mémorisé');
    await t.page.keyboard.press('ArrowRight'); await wait(100);
    await t.page.evaluate(() => document.activeElement && document.activeElement.blur());
    await t.page.keyboard.press('Space'); await wait(200);
    check(await t.page.evaluate(() => mode === 'play' && S.lvl && S.lvl.L.id === 'm1n1'), 'Espace ne lance pas le niveau 1 depuis le Multivers');
    check(await t.page.evaluate(() => document.body.classList.contains('inlvl')) && await t.page.isVisible('#lvlBar'), 'barre de % absente');
    check(t.errors.length === 0, `erreurs : ${t.errors}`); await t.close();
  },
  async 'multivers : musique séparée du son, pause sans décalage'(){
    const t = await open('app');
    await openLevel(t); await wait(1600);
    const r = await t.page.evaluate(() => ({mus: !!mus, ac: ac && ac.state, music: settings.music}));
    if (r.ac === 'running') check(r.mus, 'musique absente ' + JSON.stringify(r));
    await t.page.tap('#mute'); await wait(100);                               // Son coupé : la musique continue
    if (r.ac === 'running') check(await t.page.evaluate(() => muted && !!mus), 'couper le son a coupé la musique');
    const t1 = await t.page.evaluate(() => S.lvl.t);
    await t.page.tap('#pauseBtn'); await wait(700);
    check(await t.page.evaluate(() => mode === 'paused' && !mus), 'la musique continue pendant la pause');
    const t2 = await t.page.evaluate(() => S.lvl.t);
    check(t2 - t1 < .2, 'le niveau avance pendant la pause');
    await t.page.tap('#resume'); await wait(500);
    const t3 = await t.page.evaluate(() => S.lvl.t);
    check(t3 > t2 && t3 - t2 < .9, `reprise décalée : ${t2} → ${t3} s`);
    if (r.ac === 'running') check(await t.page.evaluate(() => !!mus && Math.abs((ac.currentTime - mus.t0) - S.lvl.t) < .2), 'musique et niveau décalés après la reprise');
    if (r.ac === 'running'){                                                   // the music follows the level's step clock; a hop plays a note of it
      const h = await t.page.evaluate(() => { let fx = 0; const old = sfx.hop; sfx.hop = () => { fx++; }; const T = mus.T === S.lvl.tl.T; hop(); sfx.hop = old; return {T, fx}; });
      check(h.T && h.fx === 0, 'tempo de la musique ou note du saut : ' + JSON.stringify(h));
    }
    await t.page.evaluate(() => { document.getElementById('pauseBtn').click(); document.getElementById('homeFromPause').click(); });
    await t.page.tap('#setBtn'); await t.page.tap('#swMusic');                // Musique coupée : plus de musique, le son reste
    check(await t.page.evaluate(() => !settings.music && JSON.parse(localStorage.getItem('orbite.settings')).music === false), 'réglage Musique non mémorisé');
    await t.page.tap('#setClose'); await wait(100);
    await t.page.tap('[data-go=m1n1]'); await wait(1600);
    check(await t.page.evaluate(() => !mus && S.lvl.t > .3), 'musique jouée alors qu’elle est coupée');
    check(t.errors.length === 0, `erreurs : ${t.errors}`); await t.close();
  },
  async 'multivers : sauvegarde scellée à part (sceau 6)'(){
    const t = await open('app', {store: {'v2.best': 40, 'v2.levels': {m1n1: {t: 5, b: 60, d: false, f: 0, c: [0, 0, 0], p: 0}}}, seal: true});
    check((await ls(t.page, t.pre, 'v2.levels')).m1n1.t === 5, 'progression perdue au chargement');
    await t.page.evaluate(pre => localStorage.setItem(pre + 'v2.levels', JSON.stringify({m1n1: {t: 5, b: 100, d: true, f: 1, c: [1, 1, 1], p: 0}})), t.pre);
    await t.page.reload(); await wait(300);
    check((await ls(t.page, t.pre, 'v2.levels')) === null, 'niveaux modifiés à la main : non effacés');
    check((await ls(t.page, t.pre, 'v2.best')) === 40, 'le record a été effacé avec les niveaux');
    await t.close();
  },
  async 'multivers : nouveaux obstacles (poursuivant, météore, jet de feu, apesanteur, double inversion)'(){
    const t = await open('app');
    await openLevel(t);
    const tl = await t.page.evaluate(() => { const tl = S.lvl.tl; return {h: tl.items.filter(i => i.chase).map(i => i.t), m: tl.items.filter(i => i.fx === 'meteor').map(i => [i.t, i.lane]),
      f: tl.items.filter(i => i.fx === 'flare').map(i => i.t), flips: tl.flips}; });
    check(tl.h.length === 2 && tl.m.length === 2 && tl.f.length === 8 && tl.flips.length === 2 && tl.flips[1] - tl.flips[0] < 1, 'grille : ' + JSON.stringify(tl));
    // a broken grid is refused: something right next to a chaser
    const bad = await t.page.evaluate(() => levelProblems({...LEVELS[0], grille: LEVELS[0].grille.map((l, i) => i === 6 ? '....y......eh...' : l)}));
    check(bad.some(x => x.includes('poursuivant')), 'grille fautive acceptée : ' + bad);
    // apesanteur: a hop takes longer than elsewhere, with a little overshoot
    const fl = await t.page.evaluate(() => { const v = S.lvl; v.frameClock = true; while (v.wait > 0) update(1/60);
      const from = S.r, to = lanes[1 - S.lane]; hop(); let n = 0, over = 0; while (Math.abs(S.r - to) > Math.abs(to - from)*.1 && n < 120){ update(1/60); n++; }
      for (let i = 0; i < 30; i++){ update(1/60); over = Math.max(over, (S.r - to)*Math.sign(to - from)); }
      return {float: v.float, secs: n/60, over}; });
    check(fl.float && fl.secs > .15 && fl.secs < .5 && fl.over > 0, 'apesanteur : ' + JSON.stringify(fl));
    // chaser (owner, 18/12/2026): slow, it stays on its orbit; its boost (last second) follows the probe from orbit to orbit, then it
    // locks 0.4 s before its step and keeps it; staying on it is a crash, leaving it is safe
    const ch = await t.page.evaluate(h => { const v = S.lvl; levelSeek(h - 2.6); v.wait = 0; S.lane = 1; S.r = lanes[1];
      const step = () => { S.rocks = S.rocks.filter(r => r.chase); v.fx = []; update(1/60); };              // only the chaser
      let seen = null; while (v.t < h - 1.8){ step(); seen = S.rocks.find(r => r.chase) || seen; }
      const before = seen && seen.lane; hop(); for (let i = 0; i < 10; i++) step(); const slow = seen.lane, boost0 = !!seen.boost;   // slow: it stays
      while (v.t < h - .8) step(); const boost = !!seen.boost, follow = seen.lane, r0 = seen.rr;                 // boost: it comes onto the probe's orbit
      hop(); for (let i = 0; i < 8; i++) step(); const follow2 = seen.lane, moved = Math.abs(seen.rr - lanes[seen.lane]) < Math.abs(r0 - lanes[seen.lane]);
      while (v.t < h - .35) step(); const locked = seen.locked, lane = seen.lane;
      hop(); while (v.t < h - .1) step(); const kept = seen.lane;                                      // it keeps its orbit
      return {before, slow, boost0, boost, follow, follow2, moved, locked, lane, kept, probe: S.lane}; }, tl.h[0]);
    check(ch.before === 1 && ch.slow === 1 && !ch.boost0 && ch.boost && ch.follow === 0 && ch.follow2 === 1 && ch.moved && ch.locked && ch.kept === ch.lane && ch.probe !== ch.lane, 'poursuivant : ' + JSON.stringify(ch));
    const hit = await t.page.evaluate(h => { const v = S.lvl; levelSeek(h - 2.6); v.wait = 0;
      while (!(v.dead > 0) && v.t < h + .5){ S.rocks = S.rocks.filter(r => r.chase); v.fx = []; update(1/60); } return {dead: v.dead > 0, t: v.t}; }, tl.h[0]);
    check(hit.dead && Math.abs(hit.t - tl.h[0]) < .15, 'poursuivant sans esquive : ' + JSON.stringify(hit));
    // meteor: its target follows the probe's orbit, then locks; staying there is a crash, leaving it after the lock is safe
    for (const leave of [false, true]){
      const at = tl.m[1][0];
      const r = await t.page.evaluate(([at, leave]) => { const v = S.lvl; levelSeek(at - 1.3); v.wait = 0; let l = 1, follow = null, lockLane = null;
        while (!(v.dead > 0) && v.t < at + .3){
          const m = (v.fx || []).find(f => f.aim && Math.abs(f.t - at) < .01);
          if (m && follow === null && v.t > at - 1){ l = 0; follow = 'wait'; }                       // the probe changes orbit before the lock…
          if (m && follow === 'wait' && v.t > at - .95) follow = m.lane;                              // …and the target follows it
          if (m && m.locked && lockLane === null){ lockLane = m.lane; if (leave) l = 1 - l; }       // after the lock: leave or stay
          if (v.prop) v.held = l === 1; S.lane = l; S.r = lanes[l]; S.rocks = []; update(1/60);
        } return {dead: v.dead > 0, t: v.t, follow, lockLane}; }, [at, leave]);
      check(r.follow === 0 && r.lockLane === 0 && r.dead === !leave && (!r.dead || Math.abs(r.t - at) < .12), `météore ${leave ? 'esquivé' : 'reçu'} : ${JSON.stringify(r)}`);
    }
    // flare: a crash on the inner orbit at its step, nothing on the outer one
    for (const l of [0, 1]){
      const at = tl.f[0];
      const r = await t.page.evaluate(([at, l]) => { const v = S.lvl; levelSeek(at - 1.3); v.wait = 0; S.lane = l; S.r = lanes[l]; S.vr = 0;
        while (!(v.dead > 0) && v.t < at + .3){ S.lane = l; S.rocks = []; update(1/60); } return {dead: v.dead > 0, t: v.t}; }, [at, l]);
      check(r.dead === (l === 0) && (!r.dead || Math.abs(r.t - at) < .15), `jet de feu orbite ${l} : ${JSON.stringify(r)}`);
    }
    check(t.errors.length === 0, `erreurs : ${t.errors}`); await t.close();
  },
  async 'multivers : rythme (tempo qui monte, drops) et difficulté mesurée par un joueur simulé'(){
    const t = await open('app');
    await openLevel(t);
    const r = await t.page.evaluate(() => { const tl = S.lvl.tl, L = S.lvl.L, step = li => tl.T[li*16 + 1] - tl.T[li*16];
      return {steps: [0, 6, 12, 18].map(step), drops: tl.drops.length, dur: tl.dur, gap: LVL_DIFF[L.diff].gap}; });
    check(r.steps.every((x, i, l) => !i || x < l[i - 1]) && Math.abs(r.steps[3] - 30/160) < 1e-9, 'le tempo ne monte pas : ' + r.steps);
    check(r.drops === 3 && r.dur > 70 && r.dur < 100 && r.gap === 2, 'niveau : ' + JSON.stringify(r));
    const d = await t.page.evaluate(() => { const v = S.lvl; v.frameClock = true; levelSeek(v.tl.drops[0] - .5); v.wait = 0; S.rocks = [];
      while (v.t < v.tl.drops[0] + .05){ update(1/60); S.rocks = []; } return {drop: v.drop, zone: v.zone}; });
    check(d.drop > .9 && d.zone === 'ceinture', 'drop : ' + JSON.stringify(d));
    await t.close();
    // Simulated players (results vary from one run to the next, so several of them): a careful one (timing error 50 ms) finishes
    // within 25 attempts and goes far; nobody finishes at the first attempt; a beginner (90 ms) does not finish in 8.
    const runs = [];
    for (const [sigma, lapse, seed, tries] of [[.05, .01, 1, 25], [.05, .01, 2, 25], [.05, .01, 3, 25], [.09, .02, 5, 8], [.09, .02, 6, 8]]){
      const u = await open('app'); await openLevel(u);
      const h = await levelHuman(u.page, {sigma, lapse, seed, tries, minutes: 40});
      runs.push({sigma, done: h.done, tries: h.tries, best: Math.max(...h.pcts), first: h.pcts[0]});
      check(u.errors.length === 0, `erreurs : ${u.errors}`); await u.close();
    }
    const good = runs.filter(r => r.sigma === .05), weak = runs.filter(r => r.sigma === .09), txt = JSON.stringify(runs);
    check(good.some(r => r.done) && good.every(r => r.best >= 80), 'joueur attentif : ' + txt);
    check(runs.every(r => r.first < 100) && weak.every(r => !r.done), 'trop facile : ' + txt);
  },
  async 'multivers : mode Onde (maintenir pour monter, passer par les trous des murs)'(){
    const t = await open('app');
    await openLevel(t);
    const w = await t.page.evaluate(() => { const tl = S.lvl.tl; return {walls: tl.items.filter(i => i.wall !== undefined).map(i => [i.t, i.wall]), onde: tl.ondeT}; });
    check(w.walls.length >= 6 && w.onde.length === 2, 'grille Onde : ' + JSON.stringify(w));
    // broken grids are refused: a wall outside « Onde », an impossible jump between two walls
    const bad = await t.page.evaluate(() => [levelProblems({...LEVELS[0], grille: LEVELS[0].grille.map((l, i) => i === 1 ? '....e...3...i...' : l)}),
      levelProblems({...LEVELS[0], grille: LEVELS[0].grille.map((l, i) => i === 16 ? '|o..224344332211' : l)})]);
    check(bad[0].some(x => x.includes('hors')) && bad[1].some(x => x.includes('impossible')), 'grilles fautives acceptées : ' + JSON.stringify(bad));
    // holding climbs at a steady speed, letting go comes down; the banner says so
    const m = await t.page.evaluate(o => { const v = S.lvl; v.frameClock = true; levelSeek(o - .3); v.wait = 0;
      while (v.t < o + .05) update(1/60);
      const on = v.onde, msg = document.getElementById('banner').textContent; levelHold(true); const r0 = S.r; for (let i = 0; i < 6; i++) update(1/60); const up = S.r - r0;
      levelHold(false); const r1 = S.r; for (let i = 0; i < 6; i++) update(1/60); return {on, msg, up, down: r1 - S.r}; }, w.onde[0]);
    check(m.on && /Onde/.test(m.msg) && m.up > 10 && m.down > 10 && Math.abs(m.up - m.down) < 3, 'Onde : ' + JSON.stringify(m));
    // a wall: through the gap is safe, off the gap is a crash
    for (const inGap of [true, false]){
      const r = await t.page.evaluate(([wt, n, inGap]) => { const v = S.lvl; levelSeek(wt - .5); v.wait = 0;
        const ws = v.tl.items.filter(i => i.wall !== undefined);
        while (!(v.dead > 0) && v.t < wt + .1){ const nx = ws.find(i => i.t >= v.t - 1e-9) || ws[ws.length - 1]; v.held = false;
          S.r = wallR(nx.wall) + (inGap || nx.t !== wt ? 0 : (n >= 2 ? -.4 : .4)*(lanes[1] - lanes[0])); update(1/60); } return {dead: v.dead > 0, t: v.t}; }, [...w.walls[2], inGap]);
      check(r.dead === !inGap && (inGap || Math.abs(r.t - w.walls[2][0]) < .05), `mur ${inGap ? 'par le trou' : 'à côté du trou'} : ${JSON.stringify(r)}`);
    }
    check(t.errors.length === 0, `erreurs : ${t.errors}`); await t.close();
  },
  async 'multivers : vitesse de l’entraînement (×0,5 à ×2) et jeu remonté'(){
    const t = await open('app');
    await openLevel(t, true);
    const r = await t.page.evaluate(() => { const v = S.lvl; v.frameClock = true; while (v.wait > 0) update(1/60);
      const out = {cy: cy/H, label: document.getElementById('lvlRate').textContent, visible: !document.getElementById('lvlRate').hidden && !document.getElementById('lvlFlags').hidden};
      const t0 = v.t; for (let i = 0; i < 30; i++) update(1/60); out.d1 = v.t - t0; return out; });
    check(r.cy < .47 && r.cy > .4 && r.visible && r.label === '×1' && Math.abs(r.d1 - .5) < .02, 'entraînement : ' + JSON.stringify(r));
    await t.page.tap('#lvlRate'); await t.page.tap('#lvlRate'); await t.page.tap('#lvlRate'); await t.page.tap('#lvlRate'); await wait(50);   // ×1 → ×1,25 → ×1,5 → ×2 → ×0,5
    const s1 = await t.page.evaluate(() => { const v = S.lvl, t0 = v.t; for (let i = 0; i < 30; i++) update(1/60);
      return {label: document.getElementById('lvlRate').textContent, d: v.t - t0, saved: JSON.parse(localStorage.getItem('orbite.lvlRate')), dead: v.dead > 0}; });
    check(s1.label === '×0,5' && s1.saved === .5 && (s1.dead || Math.abs(s1.d - .25) < .02), 'vitesse ×0,5 : ' + JSON.stringify(s1));
    await t.page.keyboard.press('KeyV'); await t.page.keyboard.press('KeyV'); await t.page.keyboard.press('KeyV'); await t.page.keyboard.press('KeyV');   // → ×1,5
    check((await t.page.textContent('#lvlRate')) === '×1,5', 'touche V : ' + await t.page.textContent('#lvlRate'));
    // a real run always plays at ×1, and the button is not there
    await t.page.evaluate(() => { levelQuit(); levelStart('m1n1'); });
    const n = await t.page.evaluate(() => { const v = S.lvl; v.frameClock = true; while (v.wait > 0) update(1/60); const t0 = v.t; for (let i = 0; i < 30; i++) update(1/60);
      return {d: v.t - t0, hidden: document.getElementById('lvlFlags').hidden}; });
    check(n.hidden && Math.abs(n.d - .5) < .02, 'partie normale : ' + JSON.stringify(n));
    check(t.errors.length === 0, `erreurs : ${t.errors}`); await t.close();
  },
  async 'multivers : caméra (le système tourne et avance vers la droite, pareil à chaque essai)'(){
    const t = await open('app', {device: 'iPhone SE'});
    const before = await t.page.evaluate(() => lanes[1]);
    await openLevel(t);
    const r = await t.page.evaluate(() => {
      const v = S.lvl, z = v.tl.zoneT, out = {lanes: lanes[1], W, room: camRoom(), cx};
      const c = x => camAt(v, x);
      out.start = c(0); out.mid1 = c(z[0]/2); out.end1 = c(z[0] - .01); out.after = c(z[0] + .01); out.back = c(z[0] + 1.3);
      out.same = JSON.stringify(c(33.3)) === JSON.stringify(c(33.3));
      let prev = c(0).rot, smooth = true;                               // the turn never jumps
      for (let x = .05; x < v.tl.dur; x += .05){ const k = c(x).rot; if (Math.abs(k - prev) > .05) smooth = false; prev = k; }
      out.smooth = smooth; out.turns = new Set(v.L.zones.map(n => Math.sign(CAM_SPIN[n]))).size;
      return out;
    });
    check(r.lanes < before, `orbites pas réduites en niveau : ${r.lanes} / ${before}`);
    check(r.room > 15 && r.cx + r.lanes + r.room < r.W, `place pour avancer : ${JSON.stringify(r)}`);
    check(r.start.x === -1 && Math.abs(r.mid1.x) < .01 && r.end1.x > .99, `la planète n’avance pas vers la droite : ${JSON.stringify(r)}`);
    check(r.after.x > .99 && r.back.x < -.8, `pas de retour à gauche après le portail : ${JSON.stringify([r.after, r.back])}`);
    check(r.smooth && r.turns === 2 && r.mid1.rot !== 0, 'rotation : ' + JSON.stringify(r));
    check(r.same, 'caméra différente au même instant');
    // the collisions do not depend on the camera: the pilot still finishes the level, and it draws without error
    const p = await levelPilot(t.page);
    check(p.end && p.crashes.length === 0, 'pilote : ' + JSON.stringify(p.crashes));
    await t.page.tap('#leBack'); await wait(200);
    check(await t.page.evaluate(() => lanes[1]) === before, 'orbites pas rendues après le niveau');
    check(t.errors.length === 0, `erreurs : ${t.errors}`); await t.close();
  },
  async 'multivers : barre de progression (en entraînement seulement, reprise au moment choisi)'(){
    const t = await open('app');
    // a real attempt: the bar is display only, a touch does not move the level
    await openLevel(t);
    await levelPilot(t.page, {secs: 6, until: 5});
    let box = await t.page.evaluate(() => { const r = document.querySelector('.lvltrack').getBoundingClientRect(); return {x: r.left, y: r.top + r.height/2, w: r.width}; });
    const t0 = await t.page.evaluate(() => S.lvl.t);
    await t.page.mouse.click(box.x + box.w*.5, box.y); await t.page.keyboard.press('ArrowRight'); await wait(50);
    let r = await t.page.evaluate(() => ({t: S.lvl.t, pe: getComputedStyle(document.querySelector('.lvltrack')).pointerEvents}));
    check(r.t < t0 + 1 && r.pe === 'none', 'barre active dans un vrai essai : ' + JSON.stringify({t0, ...r}));
    await t.page.evaluate(() => levelQuit()); await wait(200);
    // training: touch, ← →, drag
    await t.page.tap('[data-train=m1n1]'); await wait(200);
    await t.page.evaluate(() => { window.__noAutoCp = true; });              // automatic beacons: their own test
    await levelPilot(t.page, {secs: 8, until: 6});
    await t.page.keyboard.press('KeyC');                                      // a flag at ≈ 6 s, kept (before the moment chosen)
    await levelPilot(t.page, {secs: 1});
    box = await t.page.evaluate(() => { const r = document.querySelector('.lvltrack').getBoundingClientRect(); return {x: r.left, y: r.top + r.height/2, w: r.width}; });
    await t.page.tap('#lvlBar .lvltrack', {position: {x: box.w*.5, y: 4}}); await wait(100);
    r = await t.page.evaluate(() => ({t: S.lvl.t, seekT: S.lvl.seekT, dur: S.lvl.tl.dur, mode, cps: S.lvl.cps.length, msg: document.getElementById('lvlMsg').textContent}));
    check(r.mode === 'play' && Math.abs(r.t - r.dur/2) < .5 && r.seekT === r.t && r.cps === 1, 'toucher le milieu de la barre : ' + JSON.stringify(r));
    check(/^Entraînement · (49|50) %$/.test(r.msg), 'message : ' + r.msg);
    await t.page.keyboard.press('ArrowLeft'); await wait(50);
    const back = await t.page.evaluate(() => S.lvl.t);
    check(Math.abs(back - (r.t - r.dur*.05)) < .3, `← ne recule pas de 5 % : ${back}`);
    await t.page.keyboard.press('ArrowRight'); await t.page.keyboard.press('ArrowRight'); await wait(50);
    const fwd = await t.page.evaluate(() => S.lvl.t);
    check(Math.abs(fwd - (r.t + r.dur*.05)) < .3, `→ n’avance pas de 5 % : ${fwd}`);
    await t.page.mouse.move(box.x + box.w*.8, box.y); await t.page.mouse.down(); await t.page.mouse.move(box.x + box.w*.3, box.y, {steps: 5}); await t.page.mouse.up(); await wait(50);
    const drag = await t.page.evaluate(() => ({k: S.lvl.t/S.lvl.tl.dur, t: S.lvl.t, cps: S.lvl.cps.length}));
    check(Math.abs(drag.k - .3) < .02 && drag.cps === 1, `glisser sur la barre : ${JSON.stringify(drag)}`);
    // a crash: back to the moment chosen (later than the flag), not to a planned checkpoint
    await t.page.evaluate(() => { while (S.lvl.wait > 0) update(1/60); });
    const c = await levelPilot(t.page, {until: drag.t + 6, stopAfterCrash: 1});
    r = await t.page.evaluate(() => ({t: S.lvl.t, seekT: S.lvl.seekT}));
    check(c.crashes.length === 1 && r.t === drag.t && r.seekT === drag.t, 'après un choc : ' + JSON.stringify({c: c.crashes, ...r}));
    // a flag placed after it wins; going back on the bar before a flag removes that flag
    await t.page.evaluate(() => { while (S.lvl.wait > 0) update(1/60); });
    await levelPilot(t.page, {secs: 2}); await t.page.keyboard.press('KeyC');
    const f = await t.page.evaluate(() => S.lvl.cps[S.lvl.cps.length - 1].t);
    await levelPilot(t.page, {hops: false, stopAfterCrash: 1});
    check(Math.abs(await t.page.evaluate(() => S.lvl.t) - f) < 1e-6, 'drapeau posé après la barre ignoré');
    await t.page.evaluate(() => levelSeek(S.lvl.tl.dur*.2));
    check(await t.page.evaluate(() => S.lvl.cps.length === 1 && S.lvl.cps[0].t < S.lvl.seekT), 'drapeaux après le moment choisi gardés');
    // nothing is validated, and the training best is not kept after a jump
    await t.page.evaluate(() => levelSeek(S.lvl.tl.dur - 6));
    await levelPilot(t.page);
    check((await t.page.textContent('#leTitle')) === 'Entraînement terminé', 'fin : ' + await t.page.textContent('#leTitle'));
    const rec = (await ls(t.page, t.pre, 'v2.levels') || {}).m1n1 || {};
    check(!rec.d && !rec.p, 'compté après un saut dans le niveau : ' + JSON.stringify(rec));
    check(t.errors.length === 0, `erreurs : ${t.errors}`); await t.close();
  },
  async 'multivers : dessin allégé (rien recalculé en niveau, explosion comprise)'(){
    const t = await open('app', {device: 'Pixel 7'});
    await openLevel(t);
    await levelPilot(t.page, {secs: 40, until: 35});
    const r = await t.page.evaluate(() => new Promise(res => {
      S.lvl.frameClock = true;
      let blur = 0, grad = 0, frames = 0;
      const sb = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'shadowBlur');
      Object.defineProperty(ctx, 'shadowBlur', {configurable: true, get(){ return sb.get.call(this); }, set(v){ if (v > 0) blur++; sb.set.call(this, v); }});
      const cr = ctx.createRadialGradient.bind(ctx); ctx.createRadialGradient = (...a) => { grad++; return cr(...a); };
      let win = null;
      const tick = () => { if (++frames < 30) requestAnimationFrame(tick);
        else if (!win){ win = {blur, grad, rocks: S.rocks.length}; blur = grad = frames = 0; S.lvl.t = S.lvl.tl.dur; levelWin(); requestAnimationFrame(tick); }   // then the explosion
        else { delete ctx.shadowBlur; delete ctx.createRadialGradient; res({...win, blur2: blur, grad2: grad, boom: S.lvl.boom}); } };
      requestAnimationFrame(tick);
    }));
    check(r.blur === 0 && r.grad === 0, `en niveau : ${r.blur} flous, ${r.grad} dégradés recalculés en 30 images`);
    check(r.boom > .35 && r.blur2 === 0 && r.grad2 === 0, `explosion : ${r.blur2} flous, ${r.grad2} dégradés recalculés (${r.boom} s)`);
    check(r.rocks < 16, `${r.rocks} astéroïdes à l’écran`);
    check(t.errors.length === 0, `erreurs : ${t.errors}`); await t.close();
  },
};

// ---------- lancement ----------
(async () => {
  const filters = process.argv.slice(2).map(s => s.toLowerCase());
  const chosen = Object.entries(TESTS).filter(([name]) => !filters.length || filters.some(f => name.toLowerCase().includes(f)));
  const server = await serve(); BASE = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch();
  console.log(`Orbite ${VERSION} — ${chosen.length} test(s)\n`);
  // Tests run 3 at a time (WORKERS=1 for one by one). Those that measure real time (pilot, frame rate) run alone, at the end.
  const SOLO = ['équité', 'dessin allégé', 'images effacées'], isSolo = ([name]) => SOLO.some(k => name.includes(k));
  const workers = Math.max(1, +process.env.WORKERS || 3), group = chosen.filter(t => !isSolo(t)), alone = chosen.filter(isSolo);
  const LONG = ['joueur simulé', 'missions', 'didacticiel', 'série de jours', 'défi entre amis', 'grades', 'répit', 'classement', 'statistiques', 'seconde chance'], rank = ([n]) => { const i = LONG.findIndex(k => n.includes(k)); return i < 0 ? 99 : i; };
  group.sort((a, b) => rank(a) - rank(b));                     // the longest ones start first
  let failed = 0; const t0 = Date.now();
  const runOne = async ([name, fn]) => {
    const s = Date.now();
    try { await fn(); console.log(`  ✓ ${name}  (${((Date.now() - s)/1000).toFixed(1)} s)`); }
    catch(e){ failed++; console.log(`  ✗ ${name}\n      → ${e.message.split('\n').slice(0, process.env.DEBUG ? 30 : 1).join('\n')}`); }
  };
  let next = 0;
  await Promise.all(Array.from({length: workers}, async () => { while (next < group.length) await runOne(group[next++]); }));
  for (const t of alone) await runOne(t);
  await browser.close(); server.close();
  console.log(`\n${chosen.length - failed}/${chosen.length} réussis en ${((Date.now() - t0)/1000).toFixed(0)} s`);
  process.exit(failed ? 1 : 0);
})();
