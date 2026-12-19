// Orbite · Missions du jour et de la semaine (3.0)
// Fichiers chargés dans l'ordre de leur numéro ; ils partagent les mêmes variables.

// ---------- rules ----------
// Two missions a day and one a week, written in advance (calendar of 4 weeks, then it loops), the same for everyone,
// by the phone's calendar (like the streak). Only real runs count: not training, not the tutorial. A mission is
// credited the moment it is done (in game when it can be known during the run, otherwise at the end of the run).
// Both missions of the day: +MISSION_BONUS. Saved in v2.missions, under its own seal (v2.seal5).
const MISSION_START = '2026-12-07';               // a Monday: week 1 of the calendar
const MISSION_BONUS = 10;
const LVL = {
  F: {name: 'Facile',         col: '#5BE38A', gems: 10},
  M: {name: 'Moyen',          col: '#5AA8FF', gems: 20},
  D: {name: 'Difficile',      col: '#FFB13B', gems: 35},
  T: {name: 'Très difficile', col: '#FF4D6D', gems: 60},
  L: {name: 'Légendaire',     col: '#E07BFF', gems: 100},
};
const WEEK_GEMS = {F: 40, M: 60, D: 100, T: 150, L: 250};

// ---------- progress helpers ----------
// A mission's p(runs, w) returns [current, goal] (and an optional label). runs: today's runs, the one being played last
// (r.live). w: this week's totals. fin: only known when the run is over.
const done_ = r => !r.live;
const bestOf = (f, n) => runs => [Math.max(0, ...runs.map(f)), n];
const sumOf = (f, n) => runs => [runs.reduce((a, r) => a + f(r), 0), n];
const countOf = (pred, n) => runs => [runs.filter(pred).length, n];
function rowOf(pred, n){                          // n runs in a row (a run being played only counts once it qualifies)
  return runs => { let k = 0, m = 0; for (const r of runs){ if (r.live && !pred(r)) continue; k = pred(r) ? k + 1 : 0; m = Math.max(m, k); } return [m, n]; };
}
function growing(n, step, min){                   // n runs in a row, each one `step` laps longer than the previous one
  return runs => { let k = 0, m = 0, prev = null;
    for (const r of runs){
      const ok = prev === null ? r.l >= min : r.l >= prev + step;
      if (r.live && !ok) continue;
      if (ok) k++; else k = r.l >= min ? 1 : 0;
      prev = r.l; m = Math.max(m, k);
    }
    return [m, n]; };
}
const clock = s => Math.floor(s/60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const timeOf = n => runs => { const v = Math.max(0, ...runs.map(r => r.t)); return [v, n, `${clock(Math.min(v, n))} / ${clock(n)}`]; };
const T_ = 'Seules les vraies parties comptent : ni l’entraînement, ni le didacticiel.';
const pile = (f, n) => runs => [runs.some(r => done_(r) && f(r) === n) ? 1 : 0, 1];            // a run that ends exactly at n (3.3)
const window_ = (a, b) => runs => [runs.some(r => done_(r) && r.t >= a && r.t <= b) ? 1 : 0, 1];
function sameScore(n, min, row){                  // n runs with the same score (row: in a row)
  return runs => { const d = runs.filter(done_); let m = d.length ? 1 : 0;
    if (row){ let k = 0; d.forEach((r, i) => { k = r.l >= min && i && r.l === d[i - 1].l ? k + 1 : (r.l >= min ? 1 : 0); m = Math.max(m, k); }); }
    else { const c = {}; for (const r of d) if (r.l >= min){ c[r.l] = (c[r.l] || 0) + 1; m = Math.max(m, c[r.l]); } }
    return [Math.min(m, n), n]; };
}
const endsAt = (n) => r => (r.ends && r.ends[n]) || 0;  // chains that stopped exactly at xn

// ---------- the calendar ----------
const M_ = (lvl, text, p, info, fin) => ({lvl, text, p, info, fin});
const MISSION_WEEKS = [
  {theme: 'Découverte', week: M_('M', '1 000 tours dans la semaine', (runs, w) => [w.l, 1000], 'Tous les tours de vos parties de la semaine s’additionnent.'),
   days: [
    [M_('M', '3 parties de 30 tours ou plus', countOf(r => r.l >= 30, 3)), M_('M', 'Atteindre 60 tours', bestOf(r => r.l, 60))],
    [M_('M', '50 frôlements dans la journée', sumOf(r => r.n, 50), 'Tous les frôlements de la journée s’additionnent.'), M_('D', '17 éclats rares dans la journée', sumOf(r => r.r, 17), 'Les éclats rares sont ceux collés à un astéroïde. On compte le nombre d’éclats rares ramassés.')],
    [M_('M', 'Passer le palier de la pluie d’astéroïdes (tour 30) dans 5 parties', countOf(r => r.l >= 30, 5)), M_('D', '5 séries de frôlements d’au moins x15 dans la journée', sumOf(r => r.c15, 5), 'Chaque série qui atteint x15 compte une fois, même si elle continue au-delà.')],
    [M_('M', '30 éclats dans la journée', sumOf(r => r.s, 30), 'Un éclat rare compte pour 3.'), M_('D', '300 tours dans la journée', sumOf(r => r.l, 300))],
    [M_('M', '300 sauts dans la journée', sumOf(r => r.h, 300), 'Chaque changement d’orbite compte pour un saut.'), M_('D', '3 parties avec au moins une inversion', countOf(r => r.f >= 1, 3), 'La première inversion arrive au tour 50 : il faut la passer.')],
    [M_('M', '3 parties d’affilée, chacune d’au moins 10 tours de plus que la précédente', growing(3, 10, 10), 'Par exemple 20, puis 30, puis 40 tours. La première partie doit faire au moins 10 tours ; une partie trop courte fait repartir à zéro.'), M_('T', 'Atteindre 100 tours dans 2 parties', countOf(r => r.l >= 100, 2))],
    [M_('M', 'Finir une série de frôlements pile à x15', bestOf(r => r.x15 ? 1 : 0, 1), 'La série doit s’arrêter exactement à x15 : ni x14, ni x16. Laissez passer plus de 2,5 secondes sans frôlement pour l’arrêter.'), M_('T', '3 parties avec une série d’au moins x30', countOf(r => r.c >= 30, 3))],
  ]},
  {theme: 'Frôlements', week: M_('D', '300 frôlements dans la semaine', (runs, w) => [w.n, 300], 'Tous les frôlements de la semaine s’additionnent.'),
   days: [
    [M_('F', 'Atteindre 40 tours', bestOf(r => r.l, 40)), M_('M', 'Série de frôlements x15', bestOf(r => r.c, 15))],
    [M_('F', '120 tours dans la journée', sumOf(r => r.l, 120)), M_('M', '20 frôlements en une partie', bestOf(r => r.n, 20))],
    [M_('M', '13 parties de 13 tours ou plus', countOf(r => r.l >= 13, 13)), M_('M', 'Atteindre 60 tours', bestOf(r => r.l, 60))],
    [M_('M', 'Tenir 2 minutes en une partie', timeOf(120)), M_('T', '10 éclats normaux en une partie, sans aucun éclat rare', bestOf(r => r.no, 10), 'Ramassez 10 éclats normaux sans toucher un seul éclat rare (ceux collés à un astéroïde).')],
    [M_('M', '3 éclats rares en une partie', bestOf(r => r.r, 3)), M_('D', '33 frôlements en une partie', bestOf(r => r.n, 33))],
    [M_('M', '250 tours dans la journée', sumOf(r => r.l, 250)), M_('T', '500 tours dans la journée', sumOf(r => r.l, 500))],
    [M_('M', 'Série de frôlements x30', bestOf(r => r.c, 30)), M_('D', 'Atteindre 60 tours sans aucun frôlement', bestOf(r => r.nn, 60), 'Un seul frôlement avant le tour 60 et c’est raté pour cette partie.')],
  ]},
  {theme: 'Éclats', week: M_('D', '200 éclats dans la semaine', (runs, w) => [w.s, 200], 'Tous les éclats ramassés dans la semaine s’additionnent. Un éclat rare compte pour 3.'),
   days: [
    [M_('F', '10 éclats dans la journée', sumOf(r => r.s, 10), 'Un éclat rare compte pour 3.'), M_('M', '20 éclats en une partie', bestOf(r => r.s, 20), 'Un éclat rare compte pour 3.')],
    [M_('F', 'Jouer 3 parties', countOf(() => true, 3)), M_('M', 'Atteindre 40 tours dans 3 parties', countOf(r => r.l >= 40, 3))],
    [M_('M', 'Atteindre 30 tours sans aucun frôlement', bestOf(r => r.nn, 30)), M_('M', 'Passer une inversion', bestOf(r => r.f, 1), 'La première inversion arrive au tour 50.')],
    [M_('M', 'Atteindre 40 tours avec moins de 5 éclats', bestOf(r => r.l5, 40), 'Au tour 40, vous devez avoir 4 éclats au plus. Un éclat rare compte pour 3.'), M_('D', '5 éclats rares en une partie', bestOf(r => r.r, 5))],
    [M_('F', 'Battre le score de sa partie précédente', runs => [runs.some(r => r.l > r.prev) ? 1 : 0, 1]), M_('L', 'Être dans le top 3 de la semaine', () => [missions.top3 === dayKey() ? 1 : 0, 1], 'Dans une des catégories du classement de la semaine (tours, éclats ou série de frôlés). Il faut un pseudo et une connexion.')],
    [M_('M', '2 parties avec exactement le même score', runs => { const seen = new Set(); for (const r of runs) if (done_(r) && r.l >= 10){ if (seen.has(r.l)) return [2, 2]; seen.add(r.l); } return [runs.some(r => done_(r) && r.l >= 10) ? 1 : 0, 2]; }, 'Deux parties terminées au même nombre de tours, 10 tours ou plus.', true), M_('D', '28 éclats en une partie', bestOf(r => r.s, 28), 'Un éclat rare compte pour 3.')],
    [M_('T', 'Atteindre 100 tours 2 parties d’affilée', rowOf(r => r.l >= 100, 2)), M_('T', 'Tenir 4 minutes en une partie', timeOf(240))],
  ]},
  {theme: 'Endurance', week: M_('D', 'Réussir les 2 missions du jour 5 jours sur 7', (runs, w) => [w.full, 5]),
   days: [
    [M_('F', '200 sauts dans la journée', sumOf(r => r.h, 200), 'Chaque changement d’orbite compte pour un saut.'), M_('M', 'Atteindre 60 tours', bestOf(r => r.l, 60))],
    [M_('M', 'Passer le palier de la pluie (tour 30) 3 parties d’affilée', rowOf(r => r.l >= 30, 3)), M_('D', 'Finir une partie entre 2 min et 2 min 30', runs => [runs.some(r => done_(r) && r.t >= 120 && r.t <= 150) ? 1 : 0, 1], 'Le temps de la partie, affiché en fin de partie, doit être entre 2:00 et 2:30.', true)],
    [M_('F', '2 séries d’au moins x5 dans la même partie', bestOf(r => r.c5, 2)), M_('T', '5 éclats rares sans aucun éclat normal, dans la même partie', bestOf(r => r.ro, 5), 'Ramassez 5 éclats rares sans toucher un seul éclat normal.')],
    [M_('F', '100 tours dans la journée', sumOf(r => r.l, 100)), M_('D', '2 inversions dans la même partie', bestOf(r => r.f, 2), 'Les inversions arrivent au tour 50, puis tous les 8 tours.')],
    [M_('M', 'Frôler un astéroïde rapide', sumOf(r => r.fn, 1), 'Les astéroïdes rapides arrivent au tour 40 : on les reconnaît à leur traînée.'), M_('D', '10 frôlements dans une partie, sans aucune série', bestOf(r => r.sl, 10), 'Jamais deux frôlements à moins de 2,5 secondes d’écart : le multiplicateur x2 ne doit jamais apparaître.')],
    [M_('M', 'Atteindre 40 tours 3 parties d’affilée', rowOf(r => r.l >= 40, 3)), M_('T', 'Atteindre 100 tours dans 2 parties', countOf(r => r.l >= 100, 2))],
    [M_('D', 'Série x20 avec au moins 13 éclats, dans la même partie', bestOf(r => r.cs ? 1 : 0, 1), 'Dans une même partie : une série de frôlements d’au moins x20, et au moins 13 éclats. Un éclat rare compte pour 3.'), M_('D', 'Atteindre 60 tours en 90 sauts au plus', bestOf(r => r.h90, 60), 'Au tour 60, vous ne devez pas avoir changé d’orbite plus de 90 fois.')],
  ]},
  // ---- January (weeks 5 to 8), proposed on 13/12/2026 and accepted as is by the owner (19/12/2026) ----
  {theme: 'Précision', week: M_('D', 'Atteindre 100 tours 3 fois dans la semaine', (runs, w) => [w.c100, 3], 'Trois parties de 100 tours ou plus, n’importe quel jour de la semaine.'),
   days: [
    [M_('F', 'Finir une partie à 25 tours pile', pile(r => r.l, 25), 'La partie doit s’arrêter exactement au tour 25.', true), M_('M', 'Ramasser exactement 7 éclats dans une partie', pile(r => r.s, 7), 'Ni 6, ni 8 : exactement 7 en fin de partie. Un éclat rare compte pour 3.', true)],
    [M_('F', 'Un frôlement avant le tour 5', bestOf(r => r.n5, 1)), M_('M', 'Atteindre 60 tours en 110 sauts au plus', bestOf(r => r.h60 !== null && r.h60 <= 110 ? 1 : 0, 1), 'Au tour 60, vous ne devez pas avoir changé d’orbite plus de 110 fois.')],
    [M_('F', 'Tenir 1 minute en une partie', timeOf(60)), M_('D', 'Finir une partie entre 3 min et 3 min 30', window_(180, 210), 'Le temps de la partie, affiché en fin de partie, doit être entre 3:00 et 3:30.', true)],
    [M_('M', '3 parties d’affilée, chacune d’au moins 5 tours de plus que la précédente', growing(3, 5, 10), 'La première partie doit faire au moins 10 tours ; une partie trop courte fait repartir à zéro.'), M_('D', 'Finir une partie à 77 tours pile', pile(r => r.l, 77), 'La partie doit s’arrêter exactement au tour 77.', true)],
    [M_('F', 'Un éclat rare avant le tour 15', bestOf(r => r.r15, 1), 'Les éclats rares sont collés à un astéroïde.'), M_('D', '15 frôlements dans une partie, sans aucune série', bestOf(r => r.sl, 15), 'Jamais deux frôlements à moins de 2,5 secondes d’écart : le multiplicateur x2 ne doit jamais apparaître.')],
    [M_('M', '2 parties au même score, 30 tours ou plus', sameScore(2, 30), 'Deux parties terminées au même nombre de tours, 30 tours ou plus.', true), M_('T', 'Atteindre 60 tours en 75 sauts au plus', bestOf(r => r.h60 !== null && r.h60 <= 75 ? 1 : 0, 1), 'Au tour 60, vous ne devez pas avoir changé d’orbite plus de 75 fois.')],
    [M_('D', 'Finir une série de frôlements pile à x20', bestOf(endsAt(20), 1), 'La série doit s’arrêter exactement à x20 : ni x19, ni x21.'), M_('T', '3 parties d’affilée au même score (10 tours ou plus)', sameScore(3, 10, true), 'Trois parties de suite terminées au même nombre de tours.', true)],
  ]},
  {theme: 'Paliers', week: M_('M', 'Jouer 5 jours sur 7', (runs, w) => [w.days, 5], 'Un jour compte dès qu’une partie y est jouée.'),
   days: [
    [M_('F', 'Passer la pluie d’astéroïdes (tour 30)', bestOf(r => r.l, 30)), M_('M', 'Atteindre les astéroïdes rapides (tour 40) dans 3 parties', countOf(r => r.l >= 40, 3))],
    [M_('F', 'Atteindre 40 tours', bestOf(r => r.l, 40)), M_('D', '3 inversions dans la même partie', bestOf(r => r.f, 3), 'Les inversions arrivent au tour 50, puis tous les 8 tours.')],
    [M_('M', 'Un frôlement pendant la pluie d’astéroïdes', bestOf(r => r.nr, 1), 'La pluie d’astéroïdes dure du tour 30 au tour 60.'), M_('D', 'Frôler 3 astéroïdes rapides dans la même partie', bestOf(r => r.fn, 3), 'Les astéroïdes rapides arrivent au tour 40 : on les reconnaît à leur traînée.')],
    [M_('M', 'Passer une inversion 2 parties d’affilée', rowOf(r => r.f >= 1, 2)), M_('D', 'Un frôlement dans les 3 secondes après une inversion', bestOf(r => r.nf, 1), 'Juste après le changement de sens, frôlez un astéroïde en moins de 3 secondes.')],
    [M_('F', '150 tours dans la journée', sumOf(r => r.l, 150)), M_('D', 'Garder sa série de frôlements pendant l’annonce d’un palier', bestOf(r => r.kp, 1), 'Ayez une série d’au moins x2 quand un palier ou une inversion est annoncé, puis continuez-la juste après.')],
    [M_('M', 'Frôler un astéroïde rapide dans 3 parties', countOf(r => r.fn >= 1, 3)), M_('T', '10 inversions dans la même partie', bestOf(r => r.f, 10), 'La 10e inversion arrive vers le tour 122.')],
    [M_('T', 'Série x25 pendant la pluie d’astéroïdes', bestOf(r => r.br, 25), 'Seuls les frôlements faits pendant la pluie (tours 30 à 60) comptent dans cette série.'), M_('L', 'Atteindre les inversions folles (200 tours)', bestOf(r => r.l, 200))],
  ]},
  {theme: 'Collection', week: M_('D', '250 éclats dans la semaine', (runs, w) => [w.s, 250], 'Tous les éclats de la semaine s’additionnent. Un éclat rare compte pour 3.'),
   days: [
    [M_('F', '10 éclats en une partie', bestOf(r => r.s, 10), 'Un éclat rare compte pour 3.'), M_('M', '40 éclats dans la journée', sumOf(r => r.s, 40))],
    [M_('F', 'Atteindre 20 tours sans aucun éclat', bestOf(r => r.l0, 20)), M_('M', '4 éclats rares en une partie', bestOf(r => r.r, 4))],
    [M_('M', '5 éclats normaux sans aucun éclat rare', bestOf(r => r.no, 5), 'Ramassez 5 éclats normaux sans toucher un seul éclat rare.'), M_('D', '6 éclats rares en une partie', bestOf(r => r.r, 6))],
    [M_('F', '15 éclats dans la journée', sumOf(r => r.s, 15)), M_('D', '60 éclats dans la journée', sumOf(r => r.s, 60))],
    [M_('M', 'Atteindre 50 tours avec moins de 5 éclats', bestOf(r => r.l5, 50), 'Au tour 50, vous devez avoir 4 éclats au plus. Un éclat rare compte pour 3.'), M_('D', '20 éclats rares dans la journée', sumOf(r => r.r, 20))],
    [M_('M', '2 parties d’affilée avec au moins 15 éclats', rowOf(r => r.s >= 15, 2)), M_('T', '45 éclats en une partie', bestOf(r => r.s, 45))],
    [M_('T', 'Atteindre 80 tours sans aucun éclat', bestOf(r => r.l0, 80)), M_('L', '10 éclats rares sans aucun éclat normal, dans la même partie', bestOf(r => r.ro, 10), 'Ramassez 10 éclats rares sans toucher un seul éclat normal.')],
  ]},
  {theme: 'Maîtrise', week: M_('T', '600 frôlements dans la semaine', (runs, w) => [w.n, 600], 'Tous les frôlements de la semaine s’additionnent.'),
   days: [
    [M_('F', '5 frôlements en une partie', bestOf(r => r.n, 5)), M_('M', 'Série de frôlements x20', bestOf(r => r.c, 20))],
    [M_('F', '15 frôlements dans la journée', sumOf(r => r.n, 15)), M_('M', '2 séries d’au moins x10 dans la même partie', bestOf(r => r.c10, 2))],
    [M_('F', 'Série de frôlements x10', bestOf(r => r.c, 10)), M_('D', '100 frôlements dans la journée', sumOf(r => r.n, 100))],
    [M_('M', 'Finir une série de frôlements pile à x10', bestOf(endsAt(10), 1), 'La série doit s’arrêter exactement à x10 : ni x9, ni x11.'), M_('D', 'Série de frôlements x35', bestOf(r => r.c, 35))],
    [M_('M', 'Atteindre 30 tours sans aucun frôlement', bestOf(r => r.nn, 30)), M_('D', '40 frôlements en une partie', bestOf(r => r.n, 40))],
    [M_('M', 'Série x15 dans 2 parties', countOf(r => r.c >= 15, 2)), M_('T', '200 frôlements dans la journée', sumOf(r => r.n, 200))],
    [M_('T', 'Série de frôlements x60', bestOf(r => r.c, 60)), M_('T', 'Atteindre 100 tours sans aucun frôlement', bestOf(r => r.nn, 100))],
  ]},
];

// ---------- welcome route (3.2) ----------
// The owner's « mélange » (13/12/2026): from the day a player becomes « Cadet de l'espace », 28 days of gentle missions
// (one day of the route per calendar day, played or not), then the common calendar above, the same for everyone.
const WELCOME_DAYS = 28;
const WELCOME_WEEKS = [
  {theme: 'Premiers tours', week: M_('M', 'Jouer 4 jours sur 7', (runs, w) => [w.days, 4], 'Un jour compte dès qu’une partie y est jouée.'),
   days: [
    [M_('F', 'Jouer 3 parties', countOf(() => true, 3)), M_('F', 'Atteindre 20 tours', bestOf(r => r.l, 20))],
    [M_('F', 'Passer la pluie d’astéroïdes (tour 30)', bestOf(r => r.l, 30)), M_('M', '100 tours dans la journée', sumOf(r => r.l, 100))],
    [M_('F', 'Série de frôlements x5', bestOf(r => r.c, 5), 'Plusieurs frôlements à moins de 2,5 secondes d’écart forment une série.'), M_('M', 'Atteindre les astéroïdes rapides (tour 40)', bestOf(r => r.l, 40))],
    [M_('F', 'Tenir 1 minute en une partie', timeOf(60)), M_('M', '3 parties de 20 tours ou plus', countOf(r => r.l >= 20, 3))],
    [M_('F', '5 éclats dans la journée', sumOf(r => r.s, 5), 'Un éclat rare compte pour 3.'), M_('M', 'Atteindre 30 tours 2 parties d’affilée', rowOf(r => r.l >= 30, 2))],
    [M_('F', 'Battre le score de sa partie précédente', runs => [runs.some(r => r.l > r.prev) ? 1 : 0, 1]), M_('M', '150 tours dans la journée', sumOf(r => r.l, 150))],
    [M_('M', 'Atteindre 50 tours (la première inversion)', bestOf(r => r.l, 50)), M_('D', 'Atteindre 60 tours', bestOf(r => r.l, 60))],
  ]},
  {theme: 'Frôlements', week: M_('M', '100 frôlements dans la semaine', (runs, w) => [w.n, 100], 'Tous les frôlements de la semaine s’additionnent.'),
   days: [
    [M_('F', 'Série de frôlements x3', bestOf(r => r.c, 3)), M_('F', '10 frôlements dans la journée', sumOf(r => r.n, 10))],
    [M_('M', 'Série de frôlements x13', bestOf(r => r.c, 13)), M_('M', '10 frôlements en une partie', bestOf(r => r.n, 10))],
    [M_('F', 'Un frôlement avant le tour 5', bestOf(r => r.n5, 1)), M_('M', 'Série de frôlements x8', bestOf(r => r.c, 8))],
    [M_('F', 'Atteindre 15 tours sans aucun frôlement', bestOf(r => r.nn, 15)), M_('M', '30 frôlements dans la journée', sumOf(r => r.n, 30))],
    [M_('M', 'Série de frôlements x10', bestOf(r => r.c, 10)), M_('M', 'Frôler un astéroïde rapide', sumOf(r => r.fn, 1), 'Les astéroïdes rapides arrivent au tour 40 : on les reconnaît à leur traînée.')],
    [M_('F', '2 séries d’au moins x3 dans la même partie', bestOf(r => r.c3, 2)), M_('M', '20 frôlements en une partie', bestOf(r => r.n, 20))],
    [M_('M', 'Série de frôlements x15', bestOf(r => r.c, 15)), M_('D', 'Série x20 avant le tour 30', bestOf(r => r.b30, 20), 'La série doit atteindre x20 avant que vous ayez fait 30 tours.')],
  ]},
  {theme: 'Éclats', week: M_('M', '100 éclats dans la semaine', (runs, w) => [w.s, 100], 'Tous les éclats de la semaine s’additionnent. Un éclat rare compte pour 3.'),
   days: [
    [M_('F', '10 éclats dans la journée', sumOf(r => r.s, 10), 'Un éclat rare compte pour 3.'), M_('F', 'Un éclat rare avant le tour 15', bestOf(r => r.r15, 1), 'Les éclats rares sont collés à un astéroïde.')],
    [M_('F', '5 éclats en une partie', bestOf(r => r.s, 5)), M_('M', '2 éclats rares en une partie', bestOf(r => r.r, 2))],
    [M_('F', 'Atteindre 20 tours sans aucun éclat', bestOf(r => r.l0, 20)), M_('M', '15 éclats en une partie', bestOf(r => r.s, 15), 'Un éclat rare compte pour 3.')],
    [M_('F', '3 éclats rares dans la journée', sumOf(r => r.r, 3)), M_('M', '30 éclats dans la journée', sumOf(r => r.s, 30))],
    [M_('M', 'Atteindre 40 tours avec moins de 5 éclats', bestOf(r => r.l5, 40), 'Au tour 40, vous devez avoir 4 éclats au plus. Un éclat rare compte pour 3.'), M_('M', '3 éclats rares en une partie', bestOf(r => r.r, 3))],
    [M_('F', '2 parties avec au moins 5 éclats', countOf(r => r.s >= 5, 2)), M_('M', '20 éclats en une partie', bestOf(r => r.s, 20))],
    [M_('M', '5 éclats normaux sans aucun éclat rare', bestOf(r => r.no, 5), 'Ramassez 5 éclats normaux sans toucher un seul éclat rare.'), M_('D', '25 éclats en une partie', bestOf(r => r.s, 25))],
  ]},
  {theme: 'Vers Pilote', week: M_('D', 'Réussir les 2 missions du jour 4 jours sur 7', (runs, w) => [w.full, 4]),
   days: [
    [M_('F', 'Atteindre 40 tours dans 2 parties', countOf(r => r.l >= 40, 2)), M_('M', '200 tours dans la journée', sumOf(r => r.l, 200))],
    [M_('F', 'Passer une inversion', bestOf(r => r.f, 1), 'La première inversion arrive au tour 50.'), M_('M', 'Série de frôlements x12', bestOf(r => r.c, 12))],
    [M_('M', '3 parties de 30 tours ou plus', countOf(r => r.l >= 30, 3)), M_('M', '2 inversions dans la même partie', bestOf(r => r.f, 2), 'Les inversions arrivent au tour 50, puis tous les 8 tours.')],
    [M_('F', '150 sauts dans la journée', sumOf(r => r.h, 150), 'Chaque changement d’orbite compte pour un saut.'), M_('M', 'Tenir 2 minutes en une partie', timeOf(120))],
    [M_('M', '3 parties d’affilée, chacune plus longue que la précédente', growing(3, 1, 10), 'La première partie doit faire au moins 10 tours ; une partie plus courte fait repartir à zéro.'), M_('M', '4 éclats rares en une partie', bestOf(r => r.r, 4))],
    [M_('M', 'Atteindre 50 tours 2 parties d’affilée', rowOf(r => r.l >= 50, 2)), M_('D', '300 tours dans la journée', sumOf(r => r.l, 300))],
    [M_('D', 'Atteindre 80 tours', bestOf(r => r.l, 80)), M_('D', 'Série de frôlements x25', bestOf(r => r.c, 25))],
  ]},
];

// ---------- the save ----------
// day: runs of the day, missions done ('a', 'b', 'bonus'); week (Monday): totals, weekly mission done, full days;
// full / fullN: last full day and full days in a row; wlast / weekN: same for weekly missions (grade Légende).
const freshMissions = () => ({day: null, runs: [], done: [], wk: null, w: {l: 0, n: 0, s: 0, full: 0, days: 0, c100: 0}, wdone: false,
  full: null, fullN: 0, wlast: null, weekN: 0, lastLaps: null, top3: null});
let missions = Object.assign(freshMissions(), store.get('v2.missions', {}));
// start: the day the welcome route began; 'wait' while not a Cadet yet; 'skip' for players who were already Cadets (3.2).
if (missions.start === undefined) missions.start = ranks.rank >= 1 ? 'skip' : 'wait';
const saveMissions = () => { missions.runs = missions.runs.slice(-120); store.set('v2.missions', missions); };
const mondayKey = (offset = 0) => { const d = new Date(Date.now() + dayShift*864e5); return dayKey(offset - (d.getDay() + 6) % 7); };
let missionTestDay = TEST_TOOLS ? store.get('missionDay', null) : null;   // /beta/ only: {wi, d} chosen in the test mode
const welcomeDay = () => /^\d{4}-/.test(missions.start || '') && dayNum(dayKey()) - dayNum(missions.start) < WELCOME_DAYS
  ? Math.max(0, dayNum(dayKey()) - dayNum(missions.start)) : null;   // 0 to 27 on the welcome route, else null
function calendarDay(){
  const t = missionTestDay, n = t ? (t.acc ? t.wi*7 + t.d : null) : welcomeDay();
  if (n !== null){                                // the welcome route
    const W = WELCOME_WEEKS[Math.floor(n/7)];
    return {theme: W.theme, week: W.week, wi: Math.floor(n/7), d: n % 7, today: W.days[n % 7], welcome: true, n};
  }
  const mon = mondayKey(), w = Math.floor((dayNum(mon) - dayNum(MISSION_START))/7);
  let d = (new Date(Date.now() + dayShift*864e5).getDay() + 6) % 7;
  let wi = ((w % MISSION_WEEKS.length) + MISSION_WEEKS.length) % MISSION_WEEKS.length;
  if (t){ wi = t.wi; d = t.d; }
  const W = MISSION_WEEKS[wi];
  return {theme: W.theme, week: W.week, wi, d, today: W.days[d]};
}
// First day of the current mission week: Monday, or every 7 days from the start of the welcome route.
function weekStart(){
  const n = welcomeDay();
  return n === null ? mondayKey() : dayKey(-(n % 7));
}
function missionsRoll(){                          // a new day (and maybe a new week)
  if (missions.start === 'wait' && missionsOpen()) missions.start = dayKey();   // just became a Cadet: the welcome route begins
  const today = dayKey(), mon = weekStart();
  if (missions.wk !== mon){ missions.wk = mon; missions.w = {l: 0, n: 0, s: 0, full: 0, days: 0, c100: 0}; missions.wdone = false; }
  if (missions.day !== today){ missions.day = today; missions.runs = []; missions.done = []; }
}
const missionsShown = () => !window.__noMissions;
const missionsOpen = () => ranks.rank >= 1;          // 3.1: unlocked at the grade « Cadet de l'espace » (owner's decision)
const missionsOn = () => missionsShown() && missionsOpen();
const fullStreak = () => missions.full && dayNum(dayKey()) - dayNum(missions.full) <= 1 ? missions.fullN : 0;
const weekStreak = () => missions.wlast && dayNum(weekStart()) - dayNum(missions.wlast) <= 13 ? missions.weekN : 0;

// ---------- the run being played ----------
// S.m: what the missions need to know about this run, kept up to date during it.
function mRun(){ return S.m || (S.m = {r: 0, g: 0, no: 0, ro: 0, sl: 0, c3: 0, c5: 0, c15: 0, fn: 0, nn: 0, l5: 0, l0: 0, h90: 0, n5: 0, r15: 0, b30: 0, c10: 0, nr: 0, cr: 0, br: 0, nf: 0, kp: 0, h60: null, ends: {}, endKey: null, inEv: false, evChain: 0, watch: 0, x15: false, cs: false, lap: 0, tick: 0}); }
const mActive = () => missionsOn() && !testRun && !S.tuto && mode === 'play';
function missionGem(hard){                        // a crystal picked up
  if (!mActive()) return; const m = mRun();
  if (hard){ m.r++; if (m.g === 0) m.ro = m.r; if (S.laps < 15) m.r15++; } else { m.g++; if (m.r === 0) m.no = m.g; }
  missionsLive();
}
function missionNear(o){                          // a near miss (after the chain was updated)
  if (!mActive()) return; const m = mRun();
  if (S.nearChain === 3) m.c3++;
  if (S.nearChain === 10) m.c10++;
  const rain = S.laps >= 30 && S.laps < 60;           // the rain of asteroids (3.3)
  if (rain){ m.nr++; m.cr = S.nearChain === 1 ? 1 : m.cr + 1; m.br = Math.max(m.br, m.cr); } else m.cr = 0;
  if (S.flipT !== undefined && S.t - S.flipT <= 3) m.nf++;   // just after an inversion
  if (m.watch){ if (S.nearChain === m.watch + 1) m.kp++; m.watch = 0; }   // the chain went on after an announcement
  if (S.nearChain === 5) m.c5++;
  if (S.laps < 5) m.n5++;                       // before lap 5 (3.2)
  if (S.laps < 30) m.b30 = Math.max(m.b30, S.nearChain);   // chain reached before lap 30 (3.2)
  if (S.nearChain === 15) m.c15++;
  if (o && o.w) m.fn++;
  if ((S.bestChain || 0) < 2) m.sl = S.near;
  missionsLive();
}
function missionTick(dt){                         // every frame of a real run
  if (!mActive()){ if (!$('mHud').hidden) $('mHud').hidden = true; return; }
  const m = mRun();
  if (S.laps !== m.lap){                          // a new lap: what was still true until now
    m.lap = S.laps;
    if (!S.near) m.nn = S.laps;
    if (S.shards < 5) m.l5 = S.laps;
    if (S.shards === 0) m.l0 = S.laps;
    if ((S.hops || 0) <= 90) m.h90 = S.laps;
    if (S.laps === 60 && m.h60 === null) m.h60 = S.hops || 0;   // jumps needed to reach lap 60
  }
  if (!m.x15 && S.nearChain === 15 && S.ct - S.lastNear >= 2.5){ m.x15 = true; m.tick = 1; }   // the chain stopped right at x15
  if (S.nearChain >= 5 && S.ct - S.lastNear >= 2.5 && m.endKey !== S.lastNear){ m.endKey = S.lastNear; m.ends[S.nearChain] = (m.ends[S.nearChain] || 0) + 1; m.tick = 1; }
  const ev = S.calm > 0 || S.revWarn > 0;          // an announcement: does the chain survive it? (3.3)
  if (ev && !m.inEv){ m.inEv = true; m.evChain = S.nearChain >= 2 && S.ct - S.lastNear < 2.5 ? S.nearChain : 0; }
  if (!ev && m.inEv){ m.inEv = false; m.watch = m.evChain; }
  if (!m.cs && (S.bestChain || 0) >= 20 && S.shards >= 13){ m.cs = true; m.tick = 1; }
  m.tick += dt; if (m.tick >= .3){ m.tick = 0; missionsLive(); }
}
function endsOf(m, live){                         // chains that stopped exactly at a length (the last one ends with the run)
  const e = Object.assign({}, m.ends);
  if (!live && S.nearChain >= 5 && m.endKey !== S.lastNear) e[S.nearChain] = (e[S.nearChain] || 0) + 1;
  return e;
}
function runSummary(live){
  const m = mRun();
  return {l: S.laps, t: Math.round(S.t*10)/10, n: S.near || 0, c: S.bestChain || 0, s: S.shards, r: m.r, g: m.g, f: S.flips || 0,
    h: S.hops || 0, no: m.no, ro: m.ro, sl: m.sl, c3: m.c3, c5: m.c5, c15: m.c15, fn: m.fn, nn: m.nn, l5: m.l5, l0: m.l0, h90: m.h90, n5: m.n5, r15: m.r15, b30: m.b30, c10: m.c10, nr: m.nr, br: m.br, nf: m.nf, kp: m.kp, h60: m.h60, ends: endsOf(m, live),
    x15: m.x15 || (!live && S.nearChain === 15), cs: m.cs, prev: missions.lastLaps ?? 0, live: !!live};
}
const weekTotals = (live) => ({l: missions.w.l + (live ? live.l : 0), n: missions.w.n + (live ? live.n : 0), s: missions.w.s + (live ? live.s : 0), full: missions.w.full,
  days: (missions.w.days || 0) + (live && !missions.runs.length ? 1 : 0), c100: (missions.w.c100 || 0) + (live && live.l >= 100 ? 1 : 0)});

// ---------- checking ----------
let mJustDone = [];                               // completed during this run: shown after it
function missionsCheck(live, final){
  if (!missionsOn()) return;
  missionsRoll();
  const cal = calendarDay(), runs = live ? [...missions.runs, live] : missions.runs, w = weekTotals(live);
  cal.today.forEach((ms, i) => {
    const id = 'ab'[i];
    if (missions.done.includes(id) || (ms.fin && !final)) return;
    const [v, g] = ms.p(runs, w); if (v < g) return;
    missions.done.push(id); missionReward(ms, LVL[ms.lvl].gems, false);
  });
  if (!missions.done.includes('bonus') && missions.done.includes('a') && missions.done.includes('b')){
    missions.done.push('bonus'); giveGems(MISSION_BONUS); mJustDone.push({bonus: true}); track('view', {s: 'mission_jour'});
    const today = dayKey();
    missions.fullN = missions.full === dayKey(-1) ? missions.fullN + 1 : 1; missions.full = today; missions.w.full++;
  }
  if (!missions.wdone){
    const ms = cal.week, [v, g] = ms.p(runs, weekTotals(live));
    if (v >= g){
      missions.wdone = true; missionReward(ms, WEEK_GEMS[ms.lvl], true);
      missions.weekN = missions.wlast && dayNum(weekStart()) - dayNum(missions.wlast) <= 13 ? missions.weekN + 1 : 1; missions.wlast = weekStart();
    }
  }
  saveMissions();
  if (typeof ranksCheck === 'function') ranksCheck({});   // grade Légende: missions in a row
}
function missionReward(ms, gems, week){
  giveGems(gems);
  const item = {ms, gems, week}; mJustDone.push(item);
  track('view', {s: 'mission', lvl: ms.lvl, week, txt: ms.text.slice(0, 90), acc: !!calendarDay().welcome});
  if (mode === 'play') missionToast(item);
}
function missionsLive(){ if (!mActive()) return; const live = runSummary(true); missionsCheck(live, false); missionHud(live); }
// Under the score during a run: today's missions not done yet, with their progress.
let hudText = '';
function missionHud(live){
  if (!settings.mhud){ $('mHud').hidden = true; return; }   // turned off in the Settings
  const cal = calendarDay(), runs = [...missions.runs, live], w = weekTotals(live), rows = [];
  cal.today.forEach((ms, i) => {
    if (missions.done.includes('ab'[i])) return;
    const [v, g, label] = ms.p(runs, w);
    rows.push([LVL[ms.lvl].col, ms.text, label || `${fmtN(Math.min(v, g))}/${fmtN(g)}`]);
  });
  const key = JSON.stringify(rows), box = $('mHud');
  box.hidden = !rows.length;
  if (key === hudText) return; hudText = key; box.replaceChildren();
  for (const [col, text, prog] of rows){
    const r = document.createElement('span'); r.style.setProperty('--lv', col);
    const t = document.createElement('em'); t.textContent = text; const p = document.createElement('b'); p.textContent = prog;
    r.append(t, p); box.append(r);
  }
}

// End of a real run (from finishRun): the run is added to the day, then everything is checked. Returns the screen to
// show after the run (or null).
function missionsRunEnd(){
  if (!missionsOn() || testRun || S.tuto){ mJustDone = []; return null; }
  missionsRoll();
  const r = runSummary(false); r.live = false;
  if (!missions.runs.length) missions.w.days = (missions.w.days || 0) + 1;   // a day played this week
  missions.runs.push(r); missions.lastLaps = S.laps;
  missions.w.l += r.l; missions.w.n += r.n; missions.w.s += r.s; if (r.l >= 100) missions.w.c100 = (missions.w.c100 || 0) + 1;
  missionsCheck(null, true);
  setTimeout(checkTop3, 2500);
  const items = mJustDone.splice(0);
  return items.length ? () => showMissionWin(items) : null;
}

// ---------- top 3 of the week (checked on the server) ----------
async function checkTop3(){
  if (!missionsOn() || !pseudo || missions.top3 === dayKey()) return;
  const cal = calendarDay(), i = cal.today.findIndex(ms => ms.lvl === 'L' && ms.text.includes('top 3'));
  if (i < 0 || missions.done.includes('ab'[i])) return;
  for (const sort of ['laps', 'gems', 'chain']){
    try {
      const rows = await rpc('get_leaderboard', {p_sort: sort, p_period: 'week', p_me: playerId, p_limit: 3});
      const me = (rows || []).find(r => r.is_me);
      if (me && me.rank <= 3){ missions.top3 = dayKey(); missionsCheck(null, false); renderMissions(); if (mJustDone.length && mode === 'menu') showMissionWin(mJustDone.splice(0), true); return; }
    } catch(e){ return; }
  }
}

// ---------- sound ----------
sfx.mission = () => {                             // a bright little arpeggio and a sparkle: a mission done
  tone(880, 880, .09, 'triangle', .06); tone(1175, 1175, .09, 'triangle', .06, .08);
  tone(1568, 1568, .22, 'sine', .07, .16); tone(3136, 3520, .14, 'sine', .02, .26);
};

// ---------- in game: a small notification ----------
let toastTimer = 0;
function missionToast(item){
  const t = $('mToast'), lv = LVL[item.ms.lvl];
  t.style.setProperty('--lv', lv.col);
  $('mtKind').textContent = item.week ? 'Mission de la semaine réussie' : 'Mission réussie';
  $('mtText').textContent = item.ms.text; $('mtGems').textContent = '+' + item.gems + ' ◆';
  t.hidden = true; void t.offsetWidth; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
  sfx.mission(); buzz([12, 40, 12]);
}

// ---------- the Missions screen ----------
let missionsBack = 'menu';
function missionCard(ms, prog, done, gems, week){
  const lv = LVL[ms.lvl], [v, g, label] = prog;
  const b = document.createElement('button'); b.className = 'mcard' + (done ? ' done' : ''); b.style.setProperty('--lv', lv.col);
  b.setAttribute('aria-expanded', 'false');
  const top = document.createElement('div'); top.className = 'mtop';
  const chip = document.createElement('span'); chip.className = 'mlvl'; chip.textContent = lv.name;
  const rw = document.createElement('span'); rw.className = 'mgems'; rw.textContent = done ? '✓ +' + gems + ' ◆' : '+' + gems + ' ◆';
  top.append(chip, rw);
  const tx = document.createElement('b'); tx.textContent = ms.text;
  const bar = document.createElement('span'); bar.className = 'mbar'; const fill = document.createElement('i');
  fill.style.width = (done ? 100 : Math.min(100, v/g*100)).toFixed(1) + '%'; bar.append(fill);
  const pr = document.createElement('small'); pr.className = 'mprog';
  pr.textContent = done ? 'Réussie' : (label || `${fmtN(Math.min(v, g))} / ${fmtN(g)}`);
  const more = document.createElement('p'); more.className = 'mmore';
  more.textContent = [ms.info, week ? 'Se renouvelle chaque lundi.' : 'Se renouvelle à minuit.', T_].filter(Boolean).join(' ');
  b.append(top, tx, bar, pr, more);
  b.addEventListener('click', () => { const o = b.classList.toggle('open'); b.setAttribute('aria-expanded', String(o)); });
  return b;
}
function untilText(ms){
  const h = Math.floor(ms/36e5), m = Math.floor(ms % 36e5 / 6e4);
  return h >= 24 ? `${Math.floor(h/24)} j ${h % 24} h` : h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`;
}
function renderMissions(){
  const locked = missionsShown() && !missionsOpen();
  $('msLock').hidden = !locked; $('msBody').hidden = locked;
  if (locked){                                    // not a Cadet yet: what is left to unlock the missions
    const cadet = OBJECTIVES.filter(o => o.r === 0), n = cadet.filter(objDone).length;
    $('msWeekNum').textContent = 'Missions'; $('msTheme').textContent = 'Bientôt à vous';
    $('msLockProg').textContent = `${n} / ${cadet.length} objectifs réussis`;
    return;
  }
  if (!missionsOn()) return;
  missionsRoll();
  const cal = calendarDay(), runs = missions.runs, w = weekTotals(null);
  $('msWeekNum').textContent = cal.welcome ? `Missions d’accueil · jour ${cal.n + 1} / ${WELCOME_DAYS}` : `Missions · semaine ${cal.wi + 1}`; $('msTheme').textContent = cal.theme;
  const now = new Date(Date.now() + dayShift*864e5), midnight = new Date(now); midnight.setHours(24, 0, 0, 0);
  $('msTime').textContent = `Nouvelles missions dans ${untilText(midnight - now)}`;
  const day = $('msDay'); day.replaceChildren();
  cal.today.forEach((ms, i) => day.append(missionCard(ms, ms.p(runs, w), missions.done.includes('ab'[i]), LVL[ms.lvl].gems, false)));
  const bonus = missions.done.includes('bonus');
  $('msBonus').textContent = bonus ? `✓ Journée complète : +${MISSION_BONUS} ◆` : `Les 2 missions réussies : +${MISSION_BONUS} ◆`;
  $('msBonus').classList.toggle('done', bonus);
  const daysLeft = 7 - cal.d;
  $('msWeekLeft').textContent = daysLeft > 1 ? `encore ${daysLeft} jours` : 'dernier jour';
  const wk = $('msWeek'); wk.replaceChildren(); wk.append(missionCard(cal.week, cal.week.p(runs, w), missions.wdone, WEEK_GEMS[cal.week.lvl], true));
  const fs = fullStreak();
  $('msStreak').textContent = fs > 1 ? `Journées complètes d’affilée : ${fs}` : '';
}
function openMissions(back){
  missionsBack = back || 'menu'; renderMissions(); ui.show('missions'); track('view', {s: 'missions'}); checkTop3();
}
$('missBtn').addEventListener('click', () => openMissions('menu'));
$('msToProfile').addEventListener('click', () => $('profileBtn').click());
$('msClose').addEventListener('click', () => {
  if (missionsBack === 'over'){ ui.show('over'); } else { ui.show('menu'); ui.stats(); }
});
// Home button: how many of today's missions are left (or a tick).
function missionsBadge(){
  const b0 = $('missBadge'); b0.classList.toggle('lock', missionsShown() && !missionsOpen());
  if (missionsShown() && !missionsOpen()){ b0.hidden = false; b0.textContent = '🔒'; b0.classList.remove('ok'); return; }
  if (!missionsOn()){ b0.hidden = true; return; }
  missionsRoll();
  const left = ['a', 'b'].filter(id => !missions.done.includes(id)).length, b = $('missBadge');
  b.hidden = false; b.textContent = left ? left : '✓'; b.classList.toggle('ok', !left);
}

// ---------- end of the run: missions done ----------
function showMissionWin(items, fromMenu){
  $('mToast').hidden = true;
  const list = $('mwList'); list.replaceChildren();
  let total = 0;
  for (const x of items){
    const li = document.createElement('li');
    if (x.bonus){ li.className = 'bonus'; const t = document.createElement('span'); t.textContent = 'Les 2 missions du jour'; const g = document.createElement('b'); g.textContent = '+' + MISSION_BONUS + ' ◆'; li.append(t, g); total += MISSION_BONUS; }
    else {
      li.style.setProperty('--lv', LVL[x.ms.lvl].col);
      const c = document.createElement('i'); c.textContent = x.week ? 'Semaine' : LVL[x.ms.lvl].name;
      const t = document.createElement('span'); t.textContent = x.ms.text;
      const g = document.createElement('b'); g.textContent = '+' + x.gems + ' ◆'; li.append(c, t, g); total += x.gems;
    }
    list.append(li);
  }
  const n = items.filter(x => !x.bonus).length;
  $('mwTitle').textContent = n > 1 ? `${n} missions réussies` : 'Mission réussie';
  $('mwTotal').textContent = `+${total} ◆`;
  mwNext = fromMenu ? null : afterRunNext;
  ui.show('missionWin'); sfx.mission(); buzz([15, 40, 15, 40, 30]); ui.stats();
}
let mwNext = null;
$('mwOk').addEventListener('click', () => { const n = mwNext; mwNext = null; if (n) n(); else { ui.show('menu'); ui.stats(); } });

// ---------- game-over screen: today's progress at a glance ----------
function overMissions(){
  const box = $('overMissions');
  if (!missionsOn() || testRun){ box.hidden = true; return; }
  missionsRoll();
  const cal = calendarDay(), w = weekTotals(null); box.replaceChildren();
  cal.today.forEach((ms, i) => {
    const done = missions.done.includes('ab'[i]), [v, g, label] = ms.p(missions.runs, w);
    const row = document.createElement('span'); row.className = 'orow' + (done ? ' done' : ''); row.style.setProperty('--lv', LVL[ms.lvl].col);
    const t = document.createElement('span'); t.textContent = ms.text;
    const p = document.createElement('b'); p.textContent = done ? '✓' : (label || `${fmtN(Math.min(v, g))}/${fmtN(g)}`);
    const bar = document.createElement('i'); bar.style.width = (done ? 100 : Math.min(100, v/g*100)).toFixed(1) + '%';
    row.append(bar, t, p); box.append(row);
  });
  box.hidden = false;
}
$('overMissions').addEventListener('click', () => openMissions('over'));

// ---------- test mode (/beta/ only): choose the day of the calendar ----------
function missionTestUI(){
  const auto = !missionTestDay;
  const key = auto ? 'auto' : (missionTestDay.acc ? 'a' : '') + missionTestDay.wi;
  for (const b of document.querySelectorAll('#mtWeek .chip')) b.setAttribute('aria-pressed', String(b.dataset.w === key));
  for (const b of document.querySelectorAll('#mtDay .chip')) b.setAttribute('aria-pressed', String(!auto && +b.dataset.d === missionTestDay.d));
  const cal = calendarDay();
  $('mtNow').textContent = (cal.welcome ? `Accueil, jour ${cal.n + 1} (${cal.theme}) : ` : `Semaine ${cal.wi + 1} (${cal.theme}), ${['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'][cal.d]} : `) + cal.today.map(ms => ms.text).join(' · ');
}
function missionTestSet(v){
  missionTestDay = v; store.set('missionDay', v);
  missions.runs = []; missions.done = []; saveMissions(); missionTestUI(); missionsBadge();   // a new day of missions, from zero
}
if (TEST_TOOLS){
  $('mtWeek').addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return;
    const w = b.dataset.w, d = missionTestDay ? missionTestDay.d : calendarDay().d;
    missionTestSet(w === 'auto' ? null : w[0] === 'a' ? {wi: +w.slice(1), d, acc: true} : {wi: +w, d}); });
  $('mtDay').addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return;
    const c = calendarDay(); missionTestSet({wi: missionTestDay ? missionTestDay.wi : c.wi, d: +b.dataset.d, acc: missionTestDay ? !!missionTestDay.acc : !!c.welcome}); });
  $('mtReset').addEventListener('click', () => { missions.runs = []; missions.done = []; saveMissions(); missionsBadge(); $('mtReset').textContent = 'Missions du jour remises à zéro'; });
  new MutationObserver(() => { if (!$('test').hidden){ missionTestUI(); $('mtReset').textContent = 'Missions du jour à zéro'; } }).observe($('test'), {attributes: true, attributeFilter: ['hidden']});
}

// ---------- start ----------
if (missionsOn()){ missionsRoll(); saveMissions(); }
missionsBadge();
setTimeout(checkTop3, 4000);
