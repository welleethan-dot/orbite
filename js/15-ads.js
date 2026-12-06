// Orbite · Publicités (2.9.6) — SIMULÉES pour l'instant
// Fichiers chargés dans l'ordre de leur numéro ; ils partagent les mêmes variables.

// ---------- rules ----------
// Some rewards are paid with ads: a pseudo change (3 ads, once a month) and a lost streak brought back (2 ads).
// No ad network yet (web app): each "ad" is a placeholder screen with a countdown of AD_TIME seconds. A real network
// (AdMob in the native app) will replace showOne() only; the rest of the game calls watchAds(n, why, done).
let AD_TIME = 5;                                  // seconds per ad (tests shorten it)
let adRun = null;                                 // {n, i, why, done, t, last}
function watchAds(n, why, done){
  adRun = {n, i: 0, why, done};
  showOne();
}
function showOne(){
  const r = adRun; if (!r) return;
  r.t = 0; r.last = performance.now();
  $('adNum').textContent = `${r.i + 1} / ${r.n}`;
  $('adBar').style.width = '0%'; $('adLeft').textContent = `${Math.ceil(AD_TIME)} s`;
  ui.show('ad'); requestAnimationFrame(adTick);
}
function adTick(now){
  const r = adRun; if (!r || $('ad').hidden) return;
  if (!document.hidden) r.t += Math.min(.25, (now - r.last)/1000);   // only while the ad is on screen
  r.last = now;
  const k = Math.min(1, r.t/AD_TIME);
  $('adBar').style.width = (k*100).toFixed(1) + '%';
  $('adLeft').textContent = `${Math.max(0, Math.ceil(AD_TIME - r.t))} s`;
  if (k < 1) return requestAnimationFrame(adTick);
  r.i++;
  if (r.i < r.n) return showOne();
  adEnd(true);
}
function adEnd(ok){
  const r = adRun; if (!r) return;
  adRun = null; track('view', {s: 'pub', why: r.why, n: r.n, seen: r.i, ok});
  r.done(ok);
}
$('adQuit').addEventListener('click', () => adEnd(false));
