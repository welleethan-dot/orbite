# Orbite — mémoire du projet

Ce fichier est la référence du projet. Il est lu automatiquement par Claude au début de chaque session
sur ce dépôt. **Consigne du propriétaire : le tenir à jour à chaque changement** (nouvelle fonction, réglage
modifié, décision prise, idée notée, version publiée), dans le même commit que le changement lui-même.

---

## 1. Le projet en bref

- **Orbite** : jeu d'arcade mobile à une touche. Une sonde tourne autour d'une planète ; un toucher la fait
  passer d'une orbite à l'autre pour éviter les astéroïdes et ramasser des éclats.
- **Mode actuel** : partie infinie, score = nombre de tours. Classement en ligne, profil, boutique de skins.
- **Public actuel** : un petit groupe de testeurs. Pas encore de diffusion publique.
- **Propriétaire** : le compte GitHub `welleethan-dot`. Toutes les décisions passent par lui.

## 2. Adresses et accès

| Quoi | Adresse | Remarque |
|---|---|---|
| Application (testeurs) | https://welleethan-dot.github.io/orbite/ | Version publiée. Installable sur l'écran d'accueil. |
| Adresse de test | https://welleethan-dot.github.io/orbite/beta/ | Version en cours. Sauvegarde séparée, outils de test actifs, **scores envoyés au vrai classement**. |
| Lien Claude | https://claude.ai/artifact/GUnGRoLMjJWHkSFiFF8LvE | Copie pour regarder sur ordinateur. Le classement n'y fonctionne pas (connexions bloquées). |
| Dépôt | https://github.com/welleethan-dot/orbite | Public. GitHub Pages publie la branche `main`. |
| Serveur (Supabase) | https://gnltdkmweifqfceapwws.supabase.co | Région Europe. Tableau de bord : supabase.com/dashboard/project/gnltdkmweifqfceapwws |

**Clés Supabase**
- La **clé publique** (`sb_publishable_…`) est dans `js/08-online.js` (`SUPA_KEY`). Elle est faite pour être visible.
- La **clé secrète / service_role** et le **mot de passe de la base** ne doivent **jamais** être demandés,
  écrits dans le code ou collés dans une conversation.
- Les changements de base se font en donnant un script SQL au propriétaire, qui le colle dans une **nouvelle feuille**
  de l'éditeur SQL (New query) puis Run. Scripts appliqués : 2.3 (profil public) le 27/11/2026, 2.6 (statistiques anonymes) et tableau de bord `stats.tableau` le 30/11/2026, 2.8 (défis + `stats.defis`) le 01/12/2026, 2.9 (grades, `weekly_wins`, skins Régulus et Supernova) le 04/12/2026, 2.9.1 (grade public, `set_grade`) le 04/12/2026 (requête enregistrée « Tableau de bord » dans le SQL Editor). 2.9.6 (pseudo : 1 changement gratuit puis pubs, `set_pseudo` à 3 paramètres, `player_info` avec `free`/`ad_ok`) le 06/12/2026. 3.1 (chiffres des missions : `stats.missions` + lignes « Missions » du tableau) le 13/12/2026 (confirmé par le propriétaire ; non vérifiable depuis le jeu, le schéma `stats` étant fermé).

## 3. Architecture technique

| Fichier | Rôle |
|---|---|
| `index.html` | Les écrans (HTML) et le chargement des fichiers ci-dessous. Aucune dépendance externe. |
| `css/style.css` | Tout le style. |
| `js/01-core.js` … `js/18-music.js` | Le code, découpé par thème : bases et sauvegarde, sons, monde (astéroïdes, éclats, paliers), interface, skins et boutique, didacticiel, nouveautés et correction 2.1.1, classement en ligne, profil et partage, réglages et mode de test, boucle du jeu, série de jours, défis, grades, publicités (simulées), missions, mode Multivers (`17-levels.js` : moteur, écrans, niveaux ; `18-music.js` : musique générée, 4.0 prototype). **Chargés dans l'ordre du numéro et partageant les mêmes variables** (pas de modules) : un fichier peut utiliser ce qu'un fichier précédent déclare au chargement, et n'importe quoi au moment de jouer. |
| `tools/build.py` | Fabrique les variantes (voir ci-dessous). |
| `tests/run.js` | Tests automatiques (voir § 6). |
| `sw.js` | Mode hors ligne. `CACHE` est réglé automatiquement par `tools/build.py` (`orbite-VERSION`). Ne met en cache que la page de l'application (jamais `/beta/`). Ne met jamais `version.json` en cache. Les fichiers css/js portent `?v=VERSION` : une nouvelle version ne mélange jamais anciens et nouveaux fichiers. |
| `version.json` | Version en ligne. Sert au bandeau « Nouvelle version disponible ». |
| `manifest.webmanifest`, `icons/` | Installation comme application. |
| `supabase/schema.sql` | Script complet de la base, relançable sans risque. **Tout changement de base passe par ce fichier.** |
| `beta/index.html` | Copie de test **fabriquée** par `tools/build.py` (ne pas la modifier à la main). |
| `build/claude.html` | Copie pour le lien Claude, **fabriquée** par `tools/build.py` (non versionnée). |

**Variantes fabriquées par `python3 tools/build.py`** (depuis la racine ; version lue dans `version.json`)
- **Application** : `STORE_PREFIX = 'orbite.'`, mode hors ligne, outils de test désactivés.
- **`/beta/`** (un seul fichier, css et js intégrés) : `STORE_PREFIX = 'orbite-beta.'` (sauvegarde séparée → `TEST_TOOLS` actif), sans manifeste
  ni service worker, eyebrow « Version de test · X.Y », `noindex`, chemins d'icônes en `../icons/`.
- **Lien Claude** (un seul fichier) : sans service worker ; `rpc()` lève immédiatement une erreur `reseau`, et les messages
  réseau sont remplacés par « Le classement en ligne fonctionne uniquement dans l'application ».

**Sauvegarde sur l'appareil (localStorage, préfixe ci-dessus)**
- Scellées, groupe 1 (`v2.seal`) : `v2.best`, `v2.games`, `v2.laps`, `v2.gems`, `v2.wallet`, `v2.owned`, `v2.near`.
- Scellées, groupe 2 (`v2.seal2`) : `v2.stats` (bestChain, bestNearRun, bestGemsRun, bestTime, timeTotal, hops, bestDate, since).
- Scellées, groupe 3 (`v2.seal3`, 2.7) : `v2.streak` (cur, best, last, played, frozen, used, buys, risk, rewarded ; depuis 2.9.6 `since` = jours joués depuis le dernier rattrapage, null = jamais, et `lost` = série perdue à annoncer).
- Scellées, groupe 4 (`v2.seal4`, 2.9) : `v2.ranks` (grade, objectifs réussis, compteur « 3 parties d'affilée à 50 tours »).
- Scellées, groupe 5 (`v2.seal5`, 3.0) : `v2.missions` (missions du jour et de la semaine).
- Scellées, groupe 6 (`v2.seal6`, 4.0 prototype) : `v2.levels` (par niveau : `t` essais, `b` meilleur %, `d` réussi, `f` essais au 1er succès, `c` comètes, `p` meilleur % en entraînement).
- Non scellées : `v2.skin`, `v2.pid` (identifiant secret du joueur), `v2.pseudo`, `v2.pending` (parties à envoyer),
  `settings`, `muted`, `seenVersion`, `tutoDone`, `boardSort`, `boardPeriod`, `test`, `v2.skinsSent` (skins déjà envoyés, 2.3), `trainLap` (2.5), `v2.aid` (numéro anonyme des statistiques, distinct de
  `v2.pid`) et `v2.events` (statistiques en attente d'envoi, 200 au plus) (2.6), `v2.challenge` et `v2.challengeClaim` (défi reçu, gain à envoyer, 2.8), `v2.gradeSent` (2.9.1), `shopSort` (tri de la boutique, 2.9.6), `homePage` (écran d'accueil affiché : 0 infini, 1 Multivers, 4.0). `settings.stats` = partage des statistiques ; `settings.music` = musique des niveaux (4.0).
- **Ne jamais ajouter une clé à un groupe de sceau existant** : ça invaliderait le sceau et effacerait la
  progression de tout le monde. Créer un nouveau groupe (`v2.seal3`…).

**Serveur (Supabase)**
- Tables `players`, `scores`, `pseudo_changes` : **aucun accès direct** depuis le jeu (RLS activé, droits retirés).
- Le jeu appelle les fonctions `create_challenge`, `challenge_info`, `challenge_start`, `challenge_claim`, `challenge_gifts`
  (défis, 2.8), et : `set_pseudo`, `submit_score`, `get_leaderboard`, `player_info`, `log_events`
  (statistiques anonymes, 2.6), et depuis la 2.3
  `set_skins` (skins débloqués + skin équipé, envoyés quand ils changent ; seuls les skins connus sont gardés, 1 envoi / 2 s)
  et `player_profile(pseudo)` (profil public : record et sa date, rang de tous les temps, meilleure série, éclats en une
  partie, parties classées, date d'arrivée, skins). Colonnes `players.skin`, `skins` (null = jamais envoyés), `skins_at`.
  Le profil public ne compte que les parties envoyées au classement (d'où « Parties classées »).
- `submit_score` vérifie : 1 envoi / 3 s, 400 / jour / joueur, tours cohérents avec la durée (bornes calculées
  sur les vitesses normale et difficile), éclats ≤ 3 × (tours / 5) + 3, série ≤ 3 × tours + 3.
- Pseudo : 3 à 16 caractères, filtre de grossièretés, unique (sans tenir compte des majuscules et accents),
  ancien pseudo réservé 30 jours et affiché « anciennement … » pendant 30 jours. **Depuis 2.9.6** (décision du propriétaire) :
  le premier choix ne compte pas ; **un seul changement gratuit, pour toujours** ; ensuite **1 changement par mois** (remise
  à zéro le 1er, heure de Paris) après **3 publicités** (`set_pseudo(p_id, p_pseudo, p_ad)`, `pseudo_changes.ad` ; erreurs
  `pseudo_pub` et `pseudo_limite` ; `player_info` renvoie `free`, `ad_ok`, `next_reset`). Le serveur ne peut pas vérifier
  que les pubs ont été vues (simulées). Les anciennes versions (2 paramètres) n'ont droit qu'au changement gratuit.

**Statistiques anonymes (2.6)**
- Le jeu appelle `track(kind, data)` (`js/08-online.js`) ; envoi par paquets de 50 via `log_events` en fin de partie, à la
  mise en arrière-plan et au démarrage. **Jamais** de pseudo ni de `v2.pid` : seulement `v2.aid` (tiré au hasard), la
  version (`-test` pour /beta/), l'appareil (`ios`/`android`/`desktop`, `-app` si installé).
- Événements : `open` (réglages, a un pseudo, parties, record), `game` (tours, durée, éclats, bonus, difficile, seconde
  chance, frôlements, série, sauts, record, `train` = tour de départ si entraînement, `grade` depuis 3.1), `tuto` (terminé ou étape quittée),
  `buy` (skin, prix), `revive` (utilisée ou refusée), `view` (écran ouvert : board, player, profile, shop, settings, train).
- Serveur : table `events` (aucun accès du jeu), types autorisés seulement, 2 000 événements / jour / appareil, dates
  bornées, **effacement automatique après 13 mois**. Coupé par le joueur → rien n'est enregistré ni envoyé.
- **Lecture par le propriétaire** dans l'éditeur SQL de Supabase (schéma `stats`, invisible du jeu ; hors /beta/ et hors
  entraînement) : `select * from stats.resume;` · `stats.jours` · `stats.paliers` · `stats.fidelite` (retours J+1 et
  semaine 2) · `stats.didacticiel` · `stats.skins` · `stats.seconde_chance` · `stats.ecrans` · `stats.parties` (détail).
  **`select * from stats.tableau;`** : tableau de bord, tous les chiffres clés en une requête (une ligne par indicateur).
  `stats.joueurs` : joueurs du classement par pseudo (parties classées, record, tours, dernière partie, skins) —
  données du classement déjà annoncées ; les statistiques anonymes restent **sans** pseudo (décision du propriétaire, 27/11/2026).
- **Effacer les données d'un joueur** qui le demande (éditeur SQL) :
  `delete from public.players where pseudo_key = public.orbite_norm('Pseudo');` (scores et historique suivent) et
  `delete from public.events where aid::text like 'xxxxxxxx%';` (8 premiers caractères du « numéro anonyme »).
- Page **Confidentialité** (Réglages) : ce qui reste sur le téléphone, le classement, les statistiques (interrupteur +
  numéro anonyme), où et combien de temps, comment effacer. Vouvoiement. Ce n'est pas un avis juridique : à faire relire
  avant le lancement public (mentions légales, contact définitif).
- Script vérifié sur un PostgreSQL 16 local avant d'être donné au propriétaire (rôles `anon`/`authenticated` simulés).

## 4. Réglages du jeu (valeurs actuelles)

**Vitesse et difficulté**
- Vitesse : `omegaAt(t)`. Normale : 1,5 → 3,25 rad/s en ~45 s. Difficile : 1,75 → 3,6 rad/s en ~40 s.
- **Partie difficile secrète** : 1 partie sur 5, jamais annoncée ni marquée dans le classement.
- Orbites : la sonde va **55 %** plus vite sur l'orbite extérieure (`lanes = [outer/1.55, outer]`).
- Astéroïdes : visent l'orbite du joueur à 60 % → 80 % (tour 40), 90 % puis 100 % s'il reste trop longtemps
  sur une orbite. Un passage reste toujours libre sur l'autre orbite.

**Paliers** (titre en haut + orbites et bords colorés ; rythme d'éclairs propre à chacun)
| Palier | Couleur | Effet |
|---|---|---|
| 30 tours : Pluie d'astéroïdes | Rouge `#FF4D6D` | Astéroïdes plus fréquents et plus proches (jusqu'au tour 60) |
| 40 tours : Astéroïdes rapides | Turquoise `#19E6D2` | Certains foncent vers la sonde (plus nombreux jusqu'au tour 70) |
| 50 tours puis tous les 8 : Inversion | Violet `#B46BFF` | 1,6 s d'alerte sans astéroïde, puis changement de sens |
| 100 tours : bonus | Or `#FFD66B` | « 100 tours · +10 ◆ » (2.4) |
| 200 tours : Inversions folles | Magenta `#FF5BD8` | Inversion tous les 3 à 6 tours au hasard (`chaosGap`), alerte 0,9 s (`CHAOS_WARN`) ; +25 ◆ (2.4) |
| Nouveau record | Or `#FFD66B` | Répit de 2 s comme les paliers + fanfare festive `sfx.record` (percussions, accords, ≈ 1,7 s ; choisie parmi 3 par le propriétaire) (2.7.1) |

- **Répit (2.4)** : aux tours 30, 40 et 200 (et au nouveau record depuis 2.7.1), les astéroïdes à l'écran disparaissent et rien n'arrive pendant 2 s
  (`CALM_TIME`, `calmSky`) le temps de lire le titre. Réglages des paliers dans `js/04-ui.js` (section « stages »).
- **Bonus de palier (2.4)** : `PALIER_BONUS = {100: 10, 200: 25}`, gardés dans `S.bonus`, ajoutés au porte-monnaie et aux
  éclats gagnés en fin de partie, **jamais** aux éclats de la partie envoyés au serveur (sinon `submit_score` refuserait
  le score : éclats ≤ 3 × tours/5 + 3). L'écran de fin affiche éclats + bonus.
- 3ᵉ anneau au tour 100 : étudié, **mis de côté** par le propriétaire (27/11/2026). Commandes envisagées : aller-retour
  (recommandé), côté de l'écran, boucle.

**Éclats et économie**
- 1 cristal tous les 5 tours. Rares (valent 3) : 2 sur 4 en partie normale, 3 sur 4 en partie difficile.
- ≈ 14 éclats par partie de 50 tours (20 au maximum).
- Prix fixés à « N parties de 50 tours » : Comète 140, Glacier 280, Nébuleuse 700, Aurore 1 400,
  Trou noir 14 000 (Glacier 280 : apparence du premier dessin de Commandant depuis 2.9.1, cœur doré, halo bleu, étincelles),
  **Supernova 22 000** (légendaire, 2.9 : cœur éclatant et ondes de choc, `drawSupernova`).
  **Mezen** : skin bonus (portrait pixel), débloqué à **92 390 tours cumulés**.
- Le joueur ne voit **jamais** l'équivalence en parties dans la boutique.

**Dessin (performances, depuis 2.2.2)**
- Aucun `shadowBlur` ni dégradé recalculé à chaque image dans la partie : halos, fond et planète sont peints une fois
  dans de petites images (`glowSprite`, `haloSprite`, `blitBackground` ; cache `glowCache`) puis copiés (`blit`).
- Halo d'astéroïde = halo rond partagé (copié sans rotation, au pixel près) + léger dégradé dans le remplissage
  (lueur intérieure). Visuellement identique à l'ancien flou (comparé image par image).
- `shadowBlur` compte en pixels d'écran, pas en unités de page : en tenir compte (÷ DPR) pour les marges.
- Mesure : scène de 8 astéroïdes, Pixel 7 simulé, processeur ralenti ×6 : 19 → 28 images/s (30 astéroïdes, ×4 : 16 → 30).
  Test « dessin allégé » : 0 flou et 0 dégradé recalculés en 30 images.
- **Bug 2.7.1** (Samsung S24, signalé par un testeur) : en arrière-plan, Android peut **vider les images mises de côté**
  (canvas hors écran) ; au retour, fond transparent → plus d'effacement → traînées partout, planète invisible.
  Corrections : chaque image commence par un remplissage de couleur pleine ; `dropCaches()` repeint tout au retour au
  premier plan (`visibilitychange`, `pageshow`, `focus`, `resize`) et sur `contextlost`/`contextrestored` ; filet de
  sécurité chaque seconde (pixel central de l'image de la planète vide → tout repeindre). Test « images effacées par Android ».

**Seconde chance (2.3)** : après une collision, écran « Seconde chance » pendant 6 s (`REVIVE_WAIT`) : reprendre au même
tour pour **100 éclats** du porte-monnaie (`REVIVE_COST`), **une fois par partie**, proposée seulement si le joueur a les
100 éclats. À la reprise : ciel vidé d'astéroïdes, sonde qui clignote et ne peut pas être touchée pendant 2 s (`REVIVE_SHIELD`).
La partie n'est comptée (stats, classement) qu'après le refus ou la fin du temps. Le score repris compte normalement au classement.

**Titre doré (3.0)** : le titre ORBITE de l'accueil en dégradé doré avec un reflet qui passe toutes les 6 s (`#title`, `titleSheen`,
arrêté si l'appareil demande moins d'animations). Fait d'abord dans le lien Claude, adopté par le propriétaire le 11/12/2026.

**Navigation (2.3)** : flèche retour en haut à gauche de chaque écran de menu (`BACK_OF` dans `js/04-ui.js`) ; elle fait
exactement comme le bouton « Retour… » du bas de l'écran (gardé). Un seul bouton `#backBtn` posé sur la page (pas dans
les écrans : leur fond flouté `backdrop-filter` ferait défiler un élément `fixed` avec le contenu), affiché tant qu'un écran de `BACK_OF` est visible.

**Profil des joueurs (2.3)** : toucher une ligne du classement ouvre « Profil du joueur » (écran `player`, `openPlayer`
dans `js/08-online.js`) : skin équipé animé, pseudo (et « anciennement »), record + date, rang de tous les temps, meilleure
série, éclats en une partie, parties classées, collection de skins, date d'arrivée. Retour : au classement.
Les skins déclarés par le jeu ne sont pas vérifiables côté serveur (affichage seulement).

**Entraînement (2.5)** : bouton sous JOUER → écran `train` (`TRAINING` dans `js/10-settings.js`) : départ au tour 28, 38,
48 ou 198, juste avant la pluie, les rapides, l'inversion ou les inversions folles. Tous les paliers sont ouverts dès le
départ (décision du propriétaire). Plus **« Tour au choix »** : n'importe quel tour de 0 à 200 (`TRAIN_MAX`, mémorisé dans `trainLap`, non scellé),
sans condition de record (demande du propriétaire). Techniquement une partie de test (`testRun` avec `train: true`) : ni record, ni stats, ni classement, ni éclats,
ni bonus de palier, ni seconde chance, pas de partage. Tirage normal de la partie difficile (jamais affiché).

**Didacticiel (2.5)** : 13 étapes : saut, esquive, **frôlement** (fenêtre élargie à 0,35 s, `TUTO_NEAR_TIME`), éclat,
éclat rare, tour, puis présentation : pluie, rapides, inversion, inversions folles (+ bonus 100/200), record, seconde
chance, prêt (mentionne l'Entraînement).

**Série de jours (2.7)** (`js/12-streak.js`, inspirée de Duolingo / chess.com)
- Un jour compte après une vraie partie (ni entraînement, ni didacticiel) de **10 tours** ou plus (`STREAK_MIN`), selon le
  calendrier du téléphone. **Un seul jour manqué** → série « en danger » (`streak.risk`) : une **protection** est proposée
  (écran `streakRisk` à l'accueil, une fois par visite, et dans l'écran Série) ; elle remplace le jour manqué (❄).
  Sans protection, la partie suivante fait repartir la série à 1. Deux jours manqués ou plus → série à 0 (la meilleure reste).
- **Rattrapage** (décisions du propriétaire) : proposé **uniquement** après un jour manqué, pas de réserve, par **2 publicités**
  (`RESCUE_ADS`, 2.9.6) **ou** une protection en éclats : prix 50 ◆ **doublé à chaque protection achetée** (`FREEZE_BASE * 2^used`).
  **Depuis 2.9.6** : un rattrapage (pubs ou éclats) n'est de nouveau possible qu'après **7 jours joués** depuis le précédent
  (`RESCUE_GAP`, `streak.since`) ; la limite « 2 par semaine » est supprimée. Ex. : série de 15 j rattrapée, reperdue moins de
  7 jours de jeu plus tard → perdue pour de bon.
- **Série perdue (2.9.6)** : écran `streakRisk` (« Série perdue hier », soleil qui vacille puis s'éteint ; après un rattrapage il
  se rallume) ; si la série est perdue pour de bon (2 jours manqués ou plus, ou rattrapage pas encore disponible) : écran
  `streakLost` une seule fois à l'accueil (soleil qui s'éteint, raison, meilleure série). Animation : `sunOut`, `drawSunOut`.
- **Soleil** (`sunLook`) : 1-2 j petit orange pâle · 3 j jaune · 7 j doré avec rayons · de 14 à 30 j grandit très
  légèrement chaque jour jusqu'à sa taille maximale, blanc-or, le plus lumineux · **60 j bleu** · **150 j blanc-violet**
  éclatant · **365 j couronne** (paliers décidés par le propriétaire). Éteint et gris tant que la partie du jour n'est pas faite.
- **Noms d'étoiles réelles** selon l'aspect (`STARS`, demande du propriétaire) : 0 Naine noire (terme réel, mais aucune n'existe
  encore) · 1 Proxima du Centaure (naine rouge) · 3 Alpha du Centaure (naine jaune) · 7 Capella (géante jaune) · 14 Arcturus
  (géante orange) · 30 Canopus (supergéante blanche) · 60 Rigel (supergéante bleue) · 150 Sirius (la plus brillante du ciel)
  · 365 Régulus (« le petit roi », d'où la couronne). Affichés dans les écrans Série et Série du jour.
- **Récompenses** (une seule fois par cap, jamais deux fois même après une série perdue) : 3 j +5 · 7 j +15 · 14 j +30 ·
  30 j +75 · 60 j +150 · 150 j +300 · 365 j +1 000 ◆, ajoutés au porte-monnaie **et** aux éclats gagnés (correction 2.1.1).
- Écrans : soleil + nombre en haut à gauche de l'accueil (`#streakBtn`) → écran `streak` (soleil, semaine L→D, meilleure
  série, prochain soleil, protection si en danger) ; après la première partie du jour : écran `streakWin` (le soleil s'allume et
  grandit), puis la fin de partie. Statistiques : `streak` dans l'événement `game`, achats `{item: 'protection'}`.
- Limites : la série vit sur le téléphone (changer la date permet de tricher) ; pas de notification de rappel (web).
- Tests : `dayShift` décale le calendrier ; par défaut les tests partent avec le soleil du jour déjà allumé.

**Défis entre amis (2.8)** (`js/13-challenge.js`, règles du propriétaire)
- Seul un partage d'**un nouveau record** (fin de partie, pseudo requis) devient un défi : `create_challenge` vérifie sur le
  serveur que ce record est bien enregistré (**≥ 50 tours** depuis 2.8.1, `CHALLENGE_MIN`, sinon « Atteignez 50 tours pour défier vos amis »), même record → même lien, 20 défis / jour au plus, valable 7 jours.
- Lien `…/orbite/?defi=xxxxxxxx` (code au hasard, jamais l'identifiant du joueur) ; le jeu le lit puis l'efface de l'adresse.
- L'ami a **une seule partie** (`challenge_start` l'enregistre ; impossible de recommencer, ni de jouer son propre défi).
  Didacticiel d'abord pour un tout nouveau joueur. La partie compte normalement (record, classement, série), mais
  **sans seconde chance** (2.8.1, décision du propriétaire).
- S'il bat le score : **100 ◆** (`CHALLENGE_PRIZE`), il choisit combien en offrir (0 à 100, curseur) ; `challenge_claim`
  vérifie score > défi, vraisemblance tours/durée et que la partie a réellement duré ce temps. Hors ligne : envoyé plus tard.
- Celui qui a lancé le défi reçoit le cadeau à sa prochaine visite (`challenge_gifts`, une fois), écran « X a relevé votre défi ».
- Éclats gagnés ajoutés au porte-monnaie **et** aux éclats gagnés (correction 2.1.1). Après une partie : écrans enchaînés
  (`afterRun` : défi, puis soleil du jour, puis fin de partie).
- Script SQL vérifié sur PostgreSQL 16 local (tables `challenges`, `challenge_runs`, aucun accès direct du jeu).
- Chiffres : `select * from stats.defis;` (créés, joués, gagnés, % gagnés, éclats offerts en moyenne, joueurs sans pseudo)
  + 2 lignes « Défis » dans `stats.tableau`. Surveiller : récompense de 100 ◆ peut-être trop forte (multi-comptes),
  défi trop dur pour un débutant (idées : lot de consolation, défi « à votre portée »).

**Grades et objectifs permanents (2.9)** (`js/14-ranks.js`, objectifs choisis par le propriétaire)
- Recrue → **Cadet de l'espace** → **Pilote** → **Commandant de bord** → **Légende de l'espace** (`RANKS`). Il faut réussir
  **tous** les objectifs d'un grade pour y être promu ; seule la liste en cours est suivie (`OBJECTIVES`, `ranksCheck`).
- **Tout le monde repart de zéro** (didacticiel compris), sauf le cumulé : parties, tours cumulés, série de jours en cours,
  skins possédés. Sauvegarde `v2.ranks` (rank, done, inv3), sceau `v2.seal4`.
- Objectifs : Cadet (didacticiel, 10 tours, 1er entraînement, série de frôlements x5, 3 jours d'affilée, 30 parties) ·
  Pilote (50 tours, 7 jours, série x25, 1er skin acheté, 30 éclats/partie (x18 → x25 et 25 → 30 en 2.9.6), 200 parties, relever ou lancer un défi,
  50 tours 3 parties d'affilée) · Commandant (130 tours, 30 jours, ≥ 55 tours avec une série d'exactement x10, 10 000
  tours cumulés, 4 skins ou 1 légendaire, 60 éclats/partie, gagner un défi, survivre aux inversions folles) · Légende
  (skin Bonus, missions du jour 3 semaines et de la semaine 1 mois (ouverts depuis la 3.0), 123 tours sans
  un éclat, 1er de la semaine dans une catégorie (`weekly_wins`, serveur), tous les skins de la boutique, inversions
  folles dans une partie difficile — texte volontairement mystérieux).
- Récompenses : par objectif 5 / 15 / 40 / 100 ◆ ; promotion 45 / 95 / 300 / 1 000 ◆ ; skins **Commandant** (rareté
  « Grade » : petit vaisseau bleu à bande dorée, réacteur, traînée bleu → or, `drawShip`) et **Galaxie** (id `legende`,
  légendaire : petite galaxie spirale qui tourne sur elle-même (un tour ≈ 3 s depuis 2.9.1), traînée « poussière d'étoiles », `drawGalaxy` ; choisie par le
  propriétaire contre la Supernova, qui est devenue un skin de boutique à 22 000 ◆) donnés à la promotion,
  jamais vendus (retirés si ajoutés à la main). Premiers dessins refusés par le propriétaire (trop proches de Glacier /
  pas assez uniques).
- **Régulus** (rareté Bonus, `unlockStreak: 365`) : le **soleil couronné** de la série d'un an (`drawLegendSun`), débloqué
  quand la **meilleure** série atteint 365 jours, gardé ensuite ; progression affichée dans la boutique ; retiré s'il est
  ajouté à la main sans cette série. Idée du propriétaire (04/12/2026) : le soleil couronné récompense la fidélité, pas un grade.
- **Grade public (2.9.1)** : envoyé au serveur (`set_grade`, colonne `players.grade`, quand il change et qu'il y a un pseudo,
  `v2.gradeSent`), affiché sous le pseudo dans « Profil du joueur » (affichage seulement, non vérifiable).
- Écrans : section « Grade » du Profil (grade, puis en petit « Prochain grade : … · n / N », liste des objectifs en cours) ; écran `rankGoal` (objectifs réussis / promotion) après la partie ou à l'accueil.
- **Futur** : les grades débloqueront des niveaux du mode « Niveaux » (idée du propriétaire, 03/12/2026).
- **Parties propres** (`S.clean`, 1 partie sur 3, `CLEAN_RATE`, **jamais annoncé**) : aucun éclat n'est placé en face d'un
  astéroïde sur l'autre orbite (`facesGem`, `facesRock`), donc chaque éclat est esquivable. Sans ça, « 123 tours sans
  éclat » était impossible (simulation : 0 / 50, premier éclat forcé dès le tour 5 à 45). Avec : 30 / 30 parties propres
  réussies par un pilote automatique (planification 2,5 s). Dans les parties normales, rien ne change.
  **Seul indice** (demande du propriétaire, comme pour la partie difficile) : au tour 7, **4 étoiles filantes** au lieu de 3
  (invisible avec « Réduire les effets lumineux », comme les autres étoiles filantes ; les Réglages préviennent sous l'option :
  « ⚠ Certains indices visuels disparaissent : quelques objectifs peuvent devenir plus difficiles à comprendre. »).

**Publicités (2.9.6, `js/15-ads.js`)** : **simulées** (décision du propriétaire en attendant le modèle économique et
l'application native) : écran `ad` « Publicité · 1 / 3 », compte à rebours de 5 s (`AD_TIME`, ne compte que si l'écran est
visible), « Abandonner » = rien n'est gagné. `watchAds(n, why, done)` : seul `showOne()` sera remplacé par une vraie régie
(AdMob dans l'application native ; prévoir l'accord RGPD). Statistique : `view` `{s: 'pub', why, n, seen, ok}`.
Utilisées pour : changement de pseudo (3 pubs), rattrapage de série (2 pubs).

**Tri de la boutique (2.9.6)** : 3 boutons Prix · Rareté · Nouveaux (`shopSort`, mémorisé), le skin équipé toujours en premier.
Prix : croissant, skins gagnés (grade, Bonus) à la fin ; Rareté : Défaut → Commun → Rare → Épique → Légendaire → Grade →
Bonus ; Nouveaux : version d'ajout (`SKIN_ADDED`, à compléter pour chaque nouveau skin).

**Missions du jour et de la semaine (3.0)** (`js/16-missions.js`, calendrier écrit avec le propriétaire, historique dans `docs/missions.md`)
- **2 missions par jour + 1 par semaine**, écrites à l'avance dans `MISSION_WEEKS` (4 semaines : Découverte, Frôlements, Éclats,
  Endurance), puis en boucle ; semaine 1 = semaine du `MISSION_START` (lundi 07/12/2026). Mêmes missions pour tout le monde,
  calendrier du téléphone (`dayKey`, `dayShift` pour les tests). **À faire ensuite : un calendrier d'un an sans répétition.**
- Seules les vraies parties comptent (ni entraînement, ni didacticiel ; défis entre amis compris).
- **Verrouillées jusqu'au grade Cadet de l'espace** (3.1, décision du propriétaire, les missions étant devenues exigeantes) :
  `missionsOpen()` = `ranks.rank >= 1` ; avant, rien n'est suivi, le bouton porte un 🔒 et l'écran Missions affiche « Bientôt à vous »,
  les objectifs du Cadet réussis (n / 6) et « Voir mes objectifs » (Profil). La promotion Cadet annonce « · missions débloquées ».
- **Niveaux et récompenses** (`LVL`, couleurs) : Facile vert 10 ◆ · Moyen bleu 20 · Difficile orange 35 · Très difficile rouge 60
  · Légendaire violet 100 ; les 2 missions du jour : +10 ◆ (`MISSION_BONUS`) ; semaine (`WEEK_GEMS`) : M 60 · D 100 · TD 150 · L 250.
  Éclats ajoutés au porte-monnaie **et** aux éclats gagnés (correction 2.1.1, `giveGems`).
- **Grille de difficulté** (familles × niveaux, validée le 10-11/12/2026) dans `docs/missions.md`, avec les mesures des simulations
  (pilote automatique) : ≈ 65 sauts au minimum pour 60 tours, jamais plus de 3 tours sur la même orbite, éclats rares toujours
  esquivables, éclats normaux seulement dans les parties propres, séries x30-x62 en 150 tours pour un joueur parfait.
  Échelle des séries du propriétaire : F x5-10 · M x15-30 · D x35-45 · TD x60-80 · L x80-100+.
- **Suivi** : chaque partie est résumée (`runSummary` : tours, temps, frôlements, série, éclats, rares, normaux, inversions `S.flips`,
  sauts, séries ≥ x5 / ≥ x15, x15 pile, frôlés rapides, tours sans frôlement / avec < 5 éclats / en ≤ 90 sauts…) ; pendant la partie,
  `S.m` est tenu à jour (`missionGem`, `missionNear`, `missionTick`) et les missions sont vérifiées toutes les 0,3 s : une mission
  réussie en jeu est **payée tout de suite** (notification). Celles qui ne se savent qu'à la fin (`fin` : même score, partie entre
  2:00 et 2:30) sont vérifiées en fin de partie (`missionsRunEnd`). Top 3 de la semaine : vérifié sur le serveur (`get_leaderboard`,
  3 catégories), en test.
- **Écrans** : bouton MISSIONS à l'accueil avec pastille (missions restantes ou ✓) ; écran `missions` (thème, temps restant,
  cartes colorées par niveau avec barre de progression, toucher = détails, bonus, mission de la semaine, journées complètes
  d'affilée) ; **notification en jeu** (`mToast`, en bas, couleur du niveau, son `sfx.mission`) ; écran `missionWin` après la partie
  (dans `afterRun` : défi, missions, soleil, grades) ; progression des 2 missions sur la fin de partie (`overMissions`, toucher = écran Missions).
- **Sauvegarde** `v2.missions` (scellée, groupe 5 `v2.seal5`) : parties du jour, missions faites, totaux de la semaine,
  journées complètes d'affilée (`full`, `fullN`) et semaines d'affilée (`wlast`, `weekN`) → objectifs Légende l2 (21 jours) et l3
  (4 semaines), qui ne sont plus « bientôt ».
- **Indicateur en jeu** (accord du propriétaire, 11/12/2026) : sous le score, en petit, les missions du jour pas encore faites avec
  leur progression et la couleur du niveau (`mHud`, `missionHud`, mis à jour toutes les 0,3 s ; caché en entraînement et didacticiel).
  Réglage « Afficher les missions en jeu » (`settings.mhud`, activé par défaut, demande du propriétaire) ; la notification de mission réussie reste.
- **Outil de test sur /beta/** (mode test, section « Missions du jour ») : choisir la semaine (1-4) et le jour (L-D) du calendrier,
  ou « Calendrier normal » (`missionDay`, non scellé, /beta/ seulement), et remettre les missions du jour à zéro.
- Tests : `open(…, {missions: true})` ; sinon les missions sont coupées (`window.__noMissions`) pour ne pas gêner les autres tests.
- **Chiffres (3.1)** : le jeu envoie `view {s: 'mission', lvl, week, txt}` à chaque mission réussie, `view {s: 'mission_jour'}` pour
  une journée complète, et le grade dans chaque événement `game` (`grade`). `select * from stats.missions;` : une ligne par mission
  (réussites, jours, % de réussite = appareils qui l'ont réussie ce jour-là / appareils qui ont joué ce jour-là avec les missions
  débloquées). Une mission jamais réussie n'apparaît pas. 6 lignes « Missions » dans `stats.tableau`.
- **Ensuite** : calendrier d'un an sans répétition.

**Mode Multivers (4.0, PROTOTYPE sur la branche `version-4.0`, jamais publié sur `main`)** (`js/17-levels.js`, `js/18-music.js`)
- Conception validée par le propriétaire le 16/12/2026 : https://claude.ai/artifact/HU9vLsHBnTyykBRiQveKbw (nom « Multivers » choisi par lui).
- **Accueil en deux écrans** : mode infini / Multivers, en glissant sur le titre ORBITE (dans un sens ou l'autre), avec les flèches ‹ › de
  part et d'autre du titre, les points dessous ou les flèches du clavier (`homeShow`, `homePage` mémorisé). Sur le Multivers, le fond
  montre la Lune. Le sélecteur ne doit presque pas ajouter de hauteur (test « mise en page » sur iPhone SE).
- **Un voyage** (refonte demandée par le propriétaire le 17/12/2026 : « que l'utilisateur ressente un voyage », mécanique du jeu
  d'inspiration adaptée à Orbite) : un niveau traverse des **zones** (`ZONES`), chacune avec son fond, sa couleur, la couleur des
  astéroïdes (toujours lisible), son **astre central** (`BODIES` : Lune, géante à anneaux, pulsar à faisceaux, Soleil) et son
  **décor qui défile** vers le bas (`DRIFT` : petites planètes, débris, nuages, braises ; étoiles en traits qui s'allongent avec la
  vitesse). Au portail de zone : titre, astre qui s'efface puis le nouveau qui grandit, accélération des étoiles, son. L'astre, les
  orbites et les braises **pulsent au rythme** (`v.beat`). Décor discret : la lisibilité des astéroïdes passe avant.
- **Grille** (`LEVELS`) : une ligne par mesure (16 pas = croches) : `.` rien, `e`/`i` astéroïde extérieur/intérieur, `E`/`I` **rapide**
  (fonce vers la sonde, la croise à son pas), `x`/`y` **sauteur** (finit sur l'orbite extérieure/intérieure, saute depuis l'autre 0,75 s
  avant ; cercle pointillé là où il va atterrir), `C`/`c` comète, `<` inversion, `|` point de reprise, `z` portail de zone,
  `p` portail **Saut ↔ Propulsion**, `+` portail de vitesse ×1,25, `-` vitesse normale, `h` poursuivant, `m` météore visant la sonde, `f` jet de feu, `o` portail **Saut ↔ Onde**, `0`…`4` mur de l'Onde (trou au niveau 0 = orbite intérieure … 4 = extérieure). Vitesse fixe tirée du tempo et des portails
  (`levelTimeline` : `segs`, `angleAt`) : chaque essai est identique. Contrôles (`levelProblems`) : longueur des lignes, caractères,
  écart minimal entre orbites (`LVL_DIFF.gap`), rien près d'une inversion ou d'un portail z/p, 3 comètes, un portail z par zone.
- **Obstacles « folie »** (demande du propriétaire, 18/12/2026) : `h` **poursuivant** (orange, arrive par derrière sur l'orbite de la
  sonde ; tant qu'il est lent il **reste sur cette orbite** ; pendant son **boost** (dernière seconde, `CHASE_BOOST`, son) il **suit la sonde
  d'une orbite à l'autre**, puis **verrouille** son orbite 0,4 s avant son pas (`CHASE_LOCK`, anneau plein) : il faut changer d'orbite au
  dernier moment (demande du propriétaire, 18/12/2026 soir, plus dur) ; après son pas il file devant ; `CHASE_FROM`, `chaseGap` : approche
  lente puis rapide la dernière seconde ; la grille interdit tout obstacle pendant la seconde avant et `gap` pas après) ·
  `m` **météore** qui **vise la sonde** (demande du propriétaire, 18/12/2026) : sa cible orange apparaît 1,1 s avant, en pointillés elle
  suit l'orbite de la sonde, puis se fixe 0,7 s avant (`METEOR_LOCK`, cible pleine, son) : il faut alors changer d'orbite ; traînée de feu,
  impact, touche seulement à son pas ; même règle de grille que le poursuivant · `f` **jet de feu** du Soleil (un trou s'ouvre dans l'orbite intérieure, rayon pointillé 1,3 s avant, puis le jet : être
  dehors) · **double inversion** (deux `<` rapprochés, autorisés l'un près de l'autre ; titre « Double inversion ») · **apesanteur** dans une
  zone `float` (la Lune) : le saut devient une poussée, la sonde flotte vers l'autre orbite (ressort, ≈ 0,3 s, léger dépassement : il faut
  sauter plus tôt) ; titre « Apesanteur ». Météores et jets vivent dans `v.fx`. Le niveau 1 passe en difficulté **Moyen**. Essai du propriétaire après la refonte : « beaucoup plus compliqué, plus dynamique, c'est ça que je voulais ».
- **Mode Onde** (proposé le 18/12/2026, option recommandée de la carte « refonte ») : maintenir = la sonde **monte** à vitesse constante
  (`ONDE_SPEED` = 2,5 écarts d'orbites / s), relâcher = elle descend, entre un peu sous l'orbite intérieure et un peu au-dessus de
  l'extérieure ; traînée plus longue qui montre le zigzag. Les **murs** de petits astéroïdes (`v.walls`) ont un trou (`ONDE_HALF`) ; les
  bords du tunnel sont tracés d'un trou à l'autre en suivant la courbe. Grille : murs seulement entre deux `o`, rien d'autre dedans, le
  trou bouge d'1 niveau par pas au plus (`levelProblems`). Niveau 1 : fin de la Nébuleuse, **raccourci et élargi** après l'essai du propriétaire
  (18/12/2026 : bloqué à 68-69 %) : 8 murs, un toutes les 2 croches, trou de 0,6 écart d'orbites (`ONDE_HALF` 0,3).
- **Propulsion** (proposée le 17/12/2026 ; gardée : le propriétaire l'a demandée dans le Soleil le 18/12/2026) : maintenir = orbite extérieure, relâcher = intérieure
  (`levelHold`, appelé par `hop()` et au relâchement du doigt ou d'Espace) ; étincelles roses derrière la sonde.
- **« Orbite joue la musique »** (proposition du 18/12/2026, le propriétaire trouvait le niveau trop facile : fini en 2 essais) :
  **tempo qui monte** (`L.tempo` = {ligne: BPM}, horloge des pas `stepClock` / `stepAt`, partagée par la musique `musStart(…, T)`) ;
  la vitesse suit le tempo (`L.tour` = tours par mesure, 1,4) ; **drops** (`L.drops`, lignes qui ouvrent une zone : section `drop` de la
  musique avec cymbale, flash, zoom de la caméra, étoiles en traits) et sections `build` avant chaque portail ; **tout l'écran bat la
  mesure** (voile de la couleur de la zone, plus fort après un drop) ; **chaque saut joue une note** de l'accord en cours (`musHop`, plus
  aigu sur l'orbite extérieure ; suit le réglage Musique) ; obstacles serrés (écart `gap` 2 pas en Moyen : zigzags, rafales, tunnels).
  **Joueur simulé** (`levelHuman` dans `tests/run.js` : erreur de timing, réaction, inattentions) : ancien niveau fini en 2 à 4 essais ;
  nouveau : joueur attentif (50 ms) 3 à 25 essais, débutant (90 ms) pas fini en 8 ; test « rythme … joueur simulé ».
- **Niveau 1 « Premier envol »** : Moyen, 24 mesures ≈ 83 s, 120 → 132 → 145 → 160 BPM : Départ de la Lune (apesanteur, météore) → Ceinture d'astéroïdes (zigzags, rapides,
  sauteurs, 2 poursuivants) → Nébuleuse (Propulsion, météores, puis tunnel en Onde) → Cap sur le Soleil (jets de feu, double inversion, puis **Propulsion jusqu'à la fin** : maintenir / relâcher en rythme entre jets de feu et rapides, ajoutée le 18/12/2026, le propriétaire trouvant le Soleil trop simple). Le Soleil explose à 100 %. Musique `envol` (24 sections) : une couleur de
  son par zone (timbre de la mélodie, transposition). Barre de % avec un repère coloré par zone.
- **Niveaux 2 et 3** (demande du propriétaire, 18/12/2026 : « chaque niveau sa personnalité, sa musique attachante, une musique originale », niveau 1
  gardé tel quel, aucune nouvelle mécanique pour l'instant). Leçons du niveau 1 appliquées : une **mécanique phare** par niveau, chaque nouveauté
  d'abord rencontrée seule dans un passage facile, puis serrée ; tempo de départ et difficulté plus hauts à chaque niveau ; Onde plus longue au niveau 2.
  - **Niveau 2 « Tempête rouge »** (Difficile, 24 mesures ≈ 84 s, 128 → 138 → 148 BPM) : Orbite de Mars → Phobos → Tempête de poussière. Phare : **Onde**
    (tôt, large et lente sur Mars ; puis un long tunnel dans la tempête, un mur par croche au milieu) ; Phobos : météores, poursuivants, sauteurs,
    rapides. Musique `tempete` : funk en ré mineur, basse syncopée, mélodie en carré sur Phobos, montée d'un ton et arpège dans la tempête.
  - **Niveau 3 « Couronne solaire »** (Très difficile, 24 mesures ≈ 71 s, 150 → 162 → 175 BPM) : Couronne solaire → Éruption → Vent solaire. Phare :
    **Propulsion** (d'abord lente, puis tunnels, jets de feu et **double inversion en maintenant**), portails de vitesse ; le cœur bleu de l'étoile
    explose à la fin. Musique `couronne` : galop épique en mi mineur, thème qui monte de zone en zone, arpèges dès l'Éruption.
  - Nouveaux astres (`mars`, `phobos`, `dusty`, `corona`, `flare`, `core`), décors (`dust`, `redrocks`, `storm`, `sparks`, `wind`), rotation de caméra par zone.
  - **Joueur simulé** (30 essais, 3 graines ; 18/12/2026) : attentif (50 ms) niveau 1 fini en 3-6 essais, niveau 2 en 1-2, niveau 3 en 3 et 23 (1 pas fini) ;
    moyen (70 ms) niveau 1 : 2 / 3 finis (7, 12), niveau 2 : 1 / 3 (22), niveau 3 : 0 / 3 (max 72-81 %). L'Onde est sans doute plus dure pour un humain
    que pour le joueur simulé. Le départ du niveau 3 a été adouci (jet seul, Propulsion lente) : les premiers essais y mouraient presque tous.
  - Prototype : les 3 niveaux sont ouverts d'emblée (la conception prévoit de les ouvrir un par un : à faire avec les mondes).
- **Horloge** : celle de l'audio quand elle tourne (musique et astéroïdes ensemble même si l'image saccade), sinon les images ;
  petits pas de 0,02 s pour ne jamais traverser un astéroïde. Pause / arrière-plan : musique coupée, reprise au même instant (`levelWatch`).
- **Caméra** (demande du propriétaire, 17/12/2026 : plus de mouvement et de désorientation) : tout le système (astre, orbites, astéroïdes,
  sonde) **tourne** à une vitesse propre à chaque zone (`CAM_SPIN`, sens inversé dans la Nébuleuse) et **avance de gauche à droite** pendant
  chaque zone, puis revient à gauche en 1,2 s après un portail (`camAt`, `CAM_BACK`, fonction du seul temps du niveau : essais identiques). Le
  décor défile donc vers la gauche. Les collisions ne dépendent pas de la caméra (simple transformation du dessin). En niveau, l'orbite
  extérieure est un peu plus petite (≤ 33 % de la largeur, `resize`) pour laisser la place d'avancer. Atténuée avec « Réduire les effets lumineux ».
- **Jeu remonté** (demande du propriétaire, 18/12/2026, le pouce cachait des astéroïdes) : en niveau, le centre du système est à 45 % de la
  hauteur (53 % en mode infini).
- **Vitesse de l'entraînement** (demande du propriétaire, 18/12/2026) : bouton « ×1 » à côté des drapeaux, ou touche V : ×0,5 · ×0,75 · ×1 ·
  ×1,25 · ×1,5 · ×2 (`LVL_RATES`, `lvlRate` mémorisé, non scellé). Le niveau et la musique (mêmes notes, tempo changé) suivent ; une vraie
  partie est toujours à ×1.
- **Barre de progression déplaçable, en entraînement seulement** (demande du propriétaire, 18/12/2026 ; dans un vrai essai la barre ne fait
  qu'afficher, classe `.lvlbar.seek`) : toucher ou glisser la barre, ou ← / → (5 %), saute à n'importe quel moment (`levelSeek`, calé sur un pas
  de la grille ; la fonction marche dans tous les modes pour les tests). Ce moment devient le point de reprise (`v.seekT`), les drapeaux posés
  après sont retirés, et le meilleur % d'entraînement n'est plus gardé pour cette séance (`v.seeked`).
- **Essais** : **compteur de la visite** (demande du propriétaire, 18/12/2026) : « Essai n » en petit sous la barre (`#lvlTry`) et en grand à chaque relance, 1 en entrant dans le niveau, +1 après chaque choc, en essai comme en entraînement (un saut sur la barre ne compte pas), remis à 1 en revenant ; le total des essais (`v2.levels`, `t`) reste sur l'écran de fin. Barre de % en haut (repère du meilleur %), choc → % affiché 0,6 s puis relance
  à 0 % (≈ 0,95 s en tout). Quitter (pause → Retour) ne compte pas l'essai. Espace saute, Échap met en pause.
- **Entraînement** : drapeaux posés par le joueur (bouton drapeau / C, retirer le dernier : bouton / X ; un toucher sur ces boutons ne fait
  jamais sauter). **Reprise** (`levelRespawn`, correction du 18/12/2026 : un point prévu passé ensuite l'emportait sur le drapeau) : dès que le
  joueur a posé un point (drapeau ou moment choisi sur la barre), seul le plus récent de ses points compte ; sinon le dernier point prévu
  dans la grille atteint. Le drapeau garde l'orbite (et la hauteur en Onde). Ne valide rien, ne donne rien (meilleur % à part, barre verte).
  **Balises automatiques** (demande du propriétaire, 20/12/2026 : « toutes les 3 s à peu près, pas sur des obstacles ») : en entraînement, dès que 3 s
  de niveau sont passées depuis le dernier point (départ, reprise, drapeau ou balise), une balise est posée au premier pas de la grille où la sonde
  peut repartir sans être sur un obstacle (`levelAutoBeacons`, `AUTO_RULES`) : sur l'orbite qui reste libre le plus longtemps, rien ne la touche
  de 0,25 s avant à 1,2 s après (passage serré : 0,8 s après 3,5 s sans balise, 0,45 s après 4 s) ; poursuivants et météores : rien pendant toute leur
  approche ; jamais dans l'Onde (murs partout), ni à moins de 0,8 s d'un portail ou d'une inversion ; en Propulsion, orbite intérieure (doigt levé).
  Posée seulement si la sonde passe ce moment en vie ; c'est un point du joueur comme un drapeau (le plus récent compte, X la retire), dessinée
  en vert plus pâle. Mesure : niveau 1 19 balises, niveau 2 14, niveau 3 15 ; écart le plus long hors Onde ≈ 7 s (fin du Soleil et Propulsion du
  niveau 3, très serrés). `window.__noAutoCp` les coupe dans les tests des drapeaux.
- **Fin** : l'astre de la dernière zone explose (flash, ondes de choc, débris, son ; sans flash avec « Réduire les effets lumineux »), puis écran « Niveau
  terminé » (essais, comètes de l'essai, progression du monde).
- **Récompenses** (décision du 16/12/2026) : **aucun éclat**. Skin exclusif par monde terminé (Lune : « Sélène ») et variante dorée avec
  toutes les comètes du monde (« Sélène dorée ») : **noms provisoires à faire valider**, affichés en aperçu seulement (pas encore dans
  `SKINS` ni la boutique : impossible à gagner tant que le monde 1 n'a qu'un niveau jouable).
- **Aucun lien** avec record, parties, éclats, classement, missions (`mActive` exclut `S.lvl`), série, grades, `recordRun` (`goHome` exclut
  `S.lvl`). Statistique : `view {s: 'niveau', id, pct, essais, fini}` en quittant ou en réussissant (hors entraînement).
- **Musique** (`SONGS`, `DRUMS`, `MELODY`, `CHORDS`) : par chanson, ligne de basse optionnelle (`bass` : r fondamentale, o octave, f quinte) ; 8ᵉ champ d'une mesure = arpège. Séquenceur Web Audio, notes programmées 0,15 s à l'avance sur un bus coupé à l'arrêt.
  Réglage **Musique** séparé du **Son** (chacun ne coupe que sa partie, le bouton haut-parleur du jeu = Son).
- Tests : pilote automatique (`levelPilot` dans `tests/run.js`, horloge des images, sans attendre) qui termine le niveau 1 avec les 3
  comètes ; niveaux 2 et 3 (grilles, zones / astres / musiques propres, difficulté et tempo qui montent, pilote qui les termine avec leurs mécaniques phares) ; vitesse de l'entraînement et jeu remonté ; mode Onde (monter / descendre, trous des murs, grilles fautives) ; nouveaux obstacles (poursuivant qui reste sur son orbite, suit la sonde pendant son boost puis verrouille, météore et jet sur la bonne orbite seulement, apesanteur, grille fautive refusée) ; caméra (rotation, avancée, place à l'écran) ; barre de progression (inactive dans un vrai essai ; en entraînement toucher, glisser, flèches, reprise au moment choisi, drapeau posé après qui l'emporte) ; voyage (4 zones, vitesse, Propulsion au doigt et à Espace, rapides, sauteurs) ; essais identiques ; entraînement et points C/X (le drapeau l'emporte sur un point prévu passé ensuite) ; balises automatiques (jamais sur un obstacle : sonde immobile non touchée après chaque balise, ≈ 3 s d'écart, reprise à la dernière, aucune dans un vrai essai) ; accueil ;
  musique/pause ; sceau 6 ; dessin allégé (explosion comprise).
- **Poids** : ≈ + 55 Ko non compressés (≈ + 18 Ko compressés) pour le lien Claude depuis le voyage (17/12/2026), au-dessus du budget estimé de 25 Ko (commentaires compris).
- **Reste à faire (étape 3)** : mondes et grades (ouverture des niveaux un par un), skins de monde dans la boutique, éditeur sur
  /beta/, section « Niveaux » du mode de test, réglage de décalage audio si besoin, vérification sur vrai téléphone (son iPhone, Bluetooth).

**Frôlement** : esquive à moins de **0,12 s** de l'impact (`NEAR_TIME`) ou passage très serré (`NEAR_GAP`).
Pas de texte en jeu, sauf le multiplicateur à partir de « x2 ». Série = frôlements à moins de 2,5 s d'écart.
**Depuis 2.9.6** (demande du propriétaire) : l'écart se mesure sur une horloge de série (`S.ct`) **arrêtée pendant les
événements** (répit des paliers et du nouveau record, alerte d'inversion) : un événement n'interrompt plus une série en cours.

## 5. Sécurité et anti-triche

- Le jeu tourne sur l'appareil du joueur : **rien de ce qui s'y passe n'est fiable à 100 %**. La vraie
  protection est côté serveur.
- Côté jeu : sauvegarde scellée (modification à la main → remise à zéro du groupe concerné), copie privée de
  `Math.hypot` pour les collisions, pseudos toujours affichés en texte (`textContent`, jamais `innerHTML`).
- **Mode de test caché** (5 touchers sur le titre) : **uniquement sur `/beta/`** depuis la 2.1.1. Boutons : départ au tour
  choisi, type de partie, +1 000 ◆, Débloquer Mezen, jour des missions (3.0), **Tous les skins** (2.9 : tous, skins de grade et Régulus compris ;
  sur /beta/ les contrôles anti-triche et de grade ne les retirent pas), remise à zéro de la boutique.
- **Correction 2.1.1** : un joueur dont « porte-monnaie + skins achetés > éclats gagnés en jeu », ou qui a
  Mezen sans 92 390 tours, perd ses skins (Sonde conservée) et garde la moitié de ses éclats gagnés ;
  message « Pris la main dans le sac », bouton « COMPRIS CHEF ».
- **Limites connues** : un tricheur déterminé peut envoyer au serveur un faux score vraisemblable sans jouer
  (→ vérification par rejeu, à faire). Aucune limite sur la création de joueurs.

## 6. Méthode de travail (à respecter)

1. Le propriétaire décrit ce qu'il veut. Claude **propose** (options + recommandation) quand c'est un choix,
   et **construit** directement quand la demande est claire.
2. Travail sur une branche `version-X.Y`.
3. `python3 tools/build.py && node tests/run.js` : **toute la série doit passer** avant de montrer quoi que ce soit
   (ajouter un test pour chaque nouvelle fonction). `node tests/run.js classement profil` ne lance que ces tests.
   Les tests simulent Supabase : ils n'écrivent jamais dans le vrai classement.
   **Durée** : ≈ 1 min 35 (tests lancés 3 à la fois ; `WORKERS=1` pour un par un). Ceux qui mesurent le temps réel
   (équité, dessin allégé) passent seuls à la fin ; les plus longs démarrent en premier (`LONG`). Un test ne doit jamais
   attendre un délai du jeu pour rien (ex. : répondre « Non merci » à la seconde chance au lieu d'attendre 6 s).
   Avant toute publication, vérifier le **code de sortie** de `node tests/run.js` (0 = tout passe), pas seulement la
   dernière ligne affichée. Un test instable se corrige (jamais ignoré) : 27/11/2026, mesure du halo trop sensible.
   Le lien Claude se met à jour **après** des tests réussis, jamais en même temps (01/12/2026 : publié pendant un échec).
   `gameOver()` ne fait rien hors partie en cours : une partie ne peut jamais être comptée deux fois (2.7.1).
4. **Mise à jour simultanée** de `/beta/` (via `main`) **et** du lien Claude pour que le propriétaire teste.
5. **Le propriétaire relit tous les textes visibles** (nouveautés, messages, boutons) avant publication.
6. Après son « OK » : fusion dans `main` → GitHub Pages publie → vérification du site en ligne.
7. À chaque version : ajouter l'entrée dans `CHANGELOG` (dans `js/07-news.js`), mettre à jour `version.json`,
   relancer `tools/build.py` (cache et numéros de fichiers suivent), mettre la date du jour de publication.
8. Ne rien publier sur `main` (donc sur le site) sans accord explicite.

**Commits** : en français, avec les lignes d'attribution Claude demandées par la session.

**Conventions de texte**
- Jeu en français. Le jeu vouvoie ; les Réglages tutoient (« Envoie-moi un message… ») — **accepté pour les
  testeurs, à harmoniser avant le public**.
- Les nouveautés sont écrites du point de vue du joueur, sans jargon. Ne jamais y révéler la partie difficile
  secrète, le mode de test ou la détection de triche.

## 7. Historique des versions

| Version | Date | Contenu principal |
|---|---|---|
| 1.0 | 16/11/2026 | Première version installable |
| 1.1 | 16/11/2026 | Plein écran mobile, record en tours, difficulté relevée |
| 1.2 – 1.4 | 19/11/2026 | Boutique de skins, éclats tous les 5 tours, prix ×1,4, Mezen |
| 1.5 – 1.7 | 22/11/2026 | Correctifs mobile, son au retour d'arrière-plan, code couleur des annonces |
| 1.8 | 22/11/2026 | Numéro de version, nouveautés, bandeau de mise à jour |
| 1.9 | 23/11/2026 | Paliers en couleur + titre, didacticiel, « Comment jouer », frôlements |
| 2.0 | 25/11/2026 | Classement en ligne (Supabase), pseudo, anti-triche, statistiques détaillées |
| 2.1 | 25/11/2026 | Profil, partage des parties et des skins |
| 2.1.1 | 25/11/2026 | Mode de test retiré de l'application, correction des tricheurs |
| 2.2 | 26/11/2026 | Réglages (son, vibrations, effets réduits, chrono…), accueil épuré |
| 2.2.1 | 26/11/2026 | Technique : jeu découpé en fichiers, script de fabrication, tests automatiques |
| 2.2.2 | 27/11/2026 | Dessin allégé : halos, fond et planète peints une fois puis copiés (≈ +50 % d'images/s sur téléphone lent simulé) |
| 2.3 | 27/11/2026 | Seconde chance (100 ◆, une fois par partie), flèche retour en haut à gauche des écrans, profil des joueurs depuis le classement |
| 2.4 | 27/11/2026 | Répit avant les paliers 30/40, bonus aux tours 100 (+10 ◆) et 200 (+25 ◆), inversions folles dès 200 |
| 2.5 | 27/11/2026 | Entraînement (départ avant un palier ou tour au choix jusqu'à 200, rien ne compte), didacticiel mis à jour (frôlements, nouveautés) |
| 2.6 | 30/11/2026 | Statistiques anonymes (avec interrupteur) et page Confidentialité dans les Réglages |
| 2.7 | 30/11/2026 | Série de jours : soleil qui grandit, protections, récompenses |
| 2.7.1 | 01/12/2026 | Correction : traînées et planète disparue après un retour dans le jeu (Android) ; répit et fanfare au nouveau record |
| 2.8 | 01/12/2026 | Défis entre amis : un record partagé devient un défi en une partie, 100 ◆ à partager |
| 2.8.1 | 01/12/2026 | Défis : record de 50 tours minimum pour en lancer un, pas de seconde chance pendant un défi |
| 2.9 | 04/12/2026 | Grades Recrue → Légende de l'espace, objectifs permanents, skins Commandant et Galaxie (grades), Régulus (série d'un an), Supernova (boutique) |
| 2.9.1 | 04/12/2026 | Nouveau look du Glacier (premier dessin du Commandant), la Galaxie tourne plus vite, grade visible dans le profil public |
| 2.9.6 | 06/12/2026 | Série de frôlements en pause pendant les événements, tri de la boutique, série perdue (soleil qui s'éteint, rattrapage par 2 pubs ou éclats, 7 jours entre deux), pseudo (1 changement gratuit puis 3 pubs par mois), pubs simulées, objectifs Pilote x25 et 30 éclats (publiée en 2.9.6 au lieu de 3.0, choix du propriétaire) |
| 3.0 | 11/12/2026 | Missions du jour et de la semaine (calendrier de 4 semaines, niveaux colorés, notification et son, indicateur en jeu désactivable, écran après la partie), objectifs Légende des missions ouverts, titre doré, outil de test du jour des missions sur /beta/ |
| 3.1 | 13/12/2026 | Missions verrouillées jusqu'au grade Cadet de l'espace ; chiffres des missions pour le propriétaire (`stats.missions`, grade et journées complètes envoyés) |

## 8. Décisions prises (et pourquoi)

- **Supabase** plutôt que Firebase ou Neon : base + API + règles d'accès sans serveur à gérer, protections
  gratuites, aucun poids ajouté au jeu, données exportables (PostgreSQL standard).
- **Application web installable** (GitHub Pages) pour les tests ; application native (Capacitor) seulement
  pour l'App Store.
  **À RAPPELER AU PROPRIÉTAIRE au passage en vraie application** (demande du 01/12/2026) : sur iPhone, un lien de défi
  s'ouvre dans Safari et non dans l'application installée (sauvegardes séparées) ; avec l'application native, configurer
  les liens universels pour que les défis s'ouvrent dans l'application.
- **Musique** : pas encore. Préférence pour une musique **générée par le code** (quelques Ko, sans droits).
- **Temps de jeu** : enregistré mais **pas affiché** au joueur.
- **Vibrations iPhone** : impossibles en application web (Apple). Astuce iOS 18 mise de côté.
- **Dépôt GitHub public** jusqu'au lancement officiel (GitHub Pages n'est gratuit qu'en public). Au lancement :
  passer en privé avec GitHub Pro, ou changer d'hébergeur en même temps que le nom de domaine.
- **Poids** : le jeu doit rester léger. Signaler toute demande qui ajoute un poids notable (fichiers audio, images).

## 9. Feuille de route

**Priorités validées (dans l'ordre)**
1. ~~Ce document~~ ✅ · ~~script de fabrication, tests automatiques, découpage en fichiers~~ ✅ (2.2.1)
2. ~~Alléger le dessin des halos lumineux~~ ✅ (2.2.2)
3. ~~Double authentification GitHub et Supabase~~ ✅ (faite par le propriétaire le 27/11/2026)
4. ~~Statistiques anonymes des joueurs pour le propriétaire + page **Confidentialité** dans les Réglages~~ ✅ (2.6)
5. Code de transfert de progression, puis sauvegarde en ligne
6. Musique générée par le code (réglage Musique séparé du Son)
7. Décider du modèle économique avant les stores

**Idées notées**
- **3ᵉ anneau** à partir du tour 100 (voir § 4, mis de côté)
- ~~Missions du jour et de la semaine~~ (3.0, en test) → ensuite : **calendrier d'un an sans répétition**
- **Skins à gagner** (dont le skin secret des frôlements) et missions secrètes — après les missions
- Partage Snapchat d'un défi : image + lien parfois refusés ensemble → deux boutons (lien / image), à faire
- Titre « Légende de l'espace » à côté du pseudo dans le classement
- Récompense du top 3 de la semaine, fantôme du record, skins saisonniers,
  skin réservé aux testeurs
- Amélioration de la partie skins de la boutique et du Profil
- **Niveaux** façon jeu de rythme → mode **Multivers**, prototype en cours (branche `version-4.0`, voir § 4)
- Vérification des scores par rejeu côté serveur
- Adresse e-mail de contact définitive, nom de domaine, forfait Supabase payant au lancement

## 10. Points de vigilance

- **Supabase gratuit** se met en pause après ~7 jours sans activité → « Restore project » dans le tableau de bord.
- **Progression uniquement sur l'appareil** : perdue en changeant de téléphone ou en vidant le navigateur.
  Sur iPhone, jouer dans Safari **sans installer** expose à un effacement par iOS.
- Les scores de `/beta/` comptent dans le vrai classement.
- Jamais vérifié sur un vrai appareil par Claude : menu de partage, vibrations Android, son après
  arrière-plan sur iPhone, bandeau de mise à jour.
- Anciennes branches GitHub non supprimables par Claude (à effacer dans l'onglet Branches si souhaité).
