# Missions du jour et de la semaine — brouillon (en cours de correction avec le propriétaire)

Règles prévues : 2 missions par jour + 1 mission de la semaine, écrites à l'avance, les mêmes pour tout le monde,
calendrier du téléphone, vraies parties seulement (pas l'entraînement ni le didacticiel). 4 semaines pour démarrer,
puis **un calendrier pour toute l'année, sans répétition** (demande du propriétaire, 06/12/2026).
Étape suivante prévue par le propriétaire : trier toutes les missions par difficulté (grille ci-dessous), équilibrer
débutants / confirmés, puis fixer les récompenses.

## Semaine 1 (corrigée par le propriétaire)
| Jour | Mission 1 | Mission 2 |
|---|---|---|
| Lun | Jouer 3 parties de 30 tours ou plus | Atteindre 60 tours |
| Mar | 50 frôlements dans la journée | 17 éclats rares dans la journée |
| Mer | Passer la pluie d'astéroïdes 5 fois | 5 séries de frôlements x15 dans la journée |
| Jeu | 50 éclats dans la journée | 300 tours dans la journée |
| Ven | 300 sauts dans la journée | Passer une inversion 3 fois (?) |
| Sam | 10 parties avec au moins 15 éclats (5 ?) | Atteindre 100 tours 2 fois |
| Dim | 3 parties avec une série x30 (?) | Série x15 … (à préciser) |

## Semaine 2 (corrigée)
| Jour | Mission 1 | Mission 2 |
|---|---|---|
| Lun | Atteindre 40 tours | Série de frôlements x15 |
| Mar | 120 tours dans la journée | 20 frôlements en une partie |
| Mer | 13 parties de 13 tours ou plus | Atteindre 60 tours |
| Jeu | 10 éclats en une partie sans éclat rare | Tenir 2 minutes en une partie |
| Ven | 3 éclats rares en une partie | 30 frôlements en une partie |
| Sam | 250 tours dans la journée | 500 tours dans la journée |
| Dim | Série x15 dans 3 parties différentes | 60 tours sans aucun frôlement |

## Semaine 3 (corrigée)
| Jour | Mission 1 | Mission 2 |
|---|---|---|
| Lun | 10 éclats dans la journée | 15 éclats en une partie |
| Mar | Jouer 3 parties | Atteindre 40 tours 3 fois dans la journée |
| Mer | Une partie de 30 tours sans frôlement | Passer une inversion |
| Jeu | 40 tours en ramassant moins de 5 éclats | 5 éclats rares en une partie |
| Ven | Battre son score de la partie précédente | Être dans le top 3 de la semaine (une catégorie) |
| Sam | 40 tours sans aucun éclat | 20 (23 ?) éclats en une partie |
| Dim | Atteindre 100 tours 2 parties d'affilée | Tenir 4 minutes en une partie |

## Semaine 4 (corrigée)
| Jour | Mission 1 | Mission 2 |
|---|---|---|
| Lun | 200 sauts dans la journée (?) | Atteindre 60 tours |
| Mar | Passer la pluie 3 parties d'affilée | Finir une partie entre 2 min et 2 min 30 |
| Mer | Exactement 5 éclats rares (?) | 2 séries x5 dans la même partie |
| Jeu | 100 tours dans la journée | Passer 2 inversions en une partie |
| Ven | 10 frôlements en une partie sans aucune série | 500 tours dans la journée |
| Sam | 40 tours, 3 parties d'affilée | Atteindre 100 tours 2 fois dans la journée |
| Dim | Série x20 dans une partie avec au moins 13 éclats | 60 tours en changeant d'orbite 150 fois au plus (?) |

Missions de la semaine (pas encore corrigées) : 25 parties de 10 tours+ · 150 frôlements · 200 éclats · 5 jours sur 7.

## Vérification par simulation (10/12/2026)
Pilote automatique sur le vrai jeu accéléré (planification 2,5 s), 12 parties de 150 tours par comportement, puis
10 parties de 400 tours en cherchant les frôlements. Le pilote ne meurt jamais : les chiffres de tours sont des
minimums de temps, pas des taux de réussite humains.
- Sauts : 35 à 46 pour 30 tours, 63 à 87 pour 60 tours. Même en sautant le moins possible : 63 à 76 pour 60 tours.
  → « 60 tours avec 150 sauts au plus » est facile ; la vraie limite est ≈ 65. Jamais plus de 2,9 tours sans changer d'orbite
  → « 5 tours sans changer d'orbite » impossible.
- Éclats (tout ramasser) : 57 éclats (15 normaux + 14 rares) en 150 tours, 1 rare tous les 10 tours, 1 normal tous les 10 tours.
  Jeu normal sans chercher : 15 à 24 en 150 tours.
- Éclats rares : toujours esquivables (0 rare dans 12 parties sur 12).
- Éclats normaux : esquivables seulement dans les parties propres (1 sur 3) ; sinon un éclat est imposé entre les tours 15 et 55.
  → « 40 tours sans éclat » ≈ 45 % des parties pour un joueur parfait ; « 5 rares sans aucun normal » sûr seulement en partie propre.
- Frôlements : sans les chercher 100 à 120 en 150 tours (pilote) ; en les évitant, 0. En les cherchant : 213 à 237.
- Séries de frôlements (pilote parfait qui les cherche) : x30 à x62 en 150 tours ; en 400 tours : x34, 46, 52, 55, 60, 69, 75, 81, 101, 133.
- Durée : 60 tours ≈ 2 min 10, 120 tours ≈ 4 min, 150 tours ≈ 5 min (partie normale).

## Décisions du 10/12/2026
- Échelle des séries du propriétaire gardée : facile x5-x10 · moyen x15-x30 · difficile x35-x45 · très difficile x60-x80 · légendaire x80-x100+.
- « Série x15 exacte » : dans une partie, une série qui s'arrête pile à x15 (ni x14 ni x16), à n'importe quel moment.
- S4 mercredi : « 5 éclats rares et aucun éclat normal ». Top 3 de la semaine gardé (en test, S3 vendredi).

## Grille (familles × niveaux) — voir la réponse du 10/12 ; récompenses F 10 · M 20 · D 35 · TD 60 · L 100 ◆,
## +10 ◆ si les 2 missions du jour ; semaine M 60 · D 100 · TD 150 · L 250 ◆.

### Missions du jour — familles et variantes (F facile · M moyen · D difficile · TD très difficile · L légendaire)
| Famille | F | M | D | TD | L |
|---|---|---|---|---|---|
| Atteindre | 40 tours | 60 tours | 100 tours | 130 tours | 200 tours (inversions folles) |
| Tours dans la journée | 120 | 250 | 300 | 500 | 800 |
| Plusieurs parties | 3 parties | 3 parties de 30 tours+ · 13 parties de 13 tours+ | 3 parties de 50 tours+ | 100 tours, 2 parties d'affilée | 100 tours, 3 parties d'affilée |
| D'affilée | 2 parties de 20 tours d'affilée | 40 tours, 3 parties d'affilée | 60 tours, 3 parties d'affilée | 80 tours, 3 parties d'affilée | 120 tours, 2 parties d'affilée |
| Paliers | Passer la pluie | Pluie 5 fois · 3 parties d'affilée | 3 parties avec une inversion · 2 à 4 inversions en une partie | 10 inversions en une partie (≈ 122 tours) | Inversions folles |
| Temps | Tenir 1 min | Tenir 2 min | Finir entre 2 min et 2 min 30 | Tenir 4 min | Tenir 7 min |
| Éclats (partie) | 10 | 20 | 28 | 45 | 65 |
| Éclats (journée) | 10 | 30 | 50 | 100 | 200 |
| Éclats rares | 1 avant le tour 15 | 3 en une partie | 5 en une partie · 17 dans la journée | 5 rares et aucun normal | 10 rares et aucun normal |
| Peu ou pas d'éclats | 20 tours sans éclat | 40 tours, moins de 5 éclats | 40 tours sans éclat | 10 éclats sans aucun rare · 80 tours sans éclat | 150 tours sans éclat |
| Score exact | Finir à 25 tours pile | 7 éclats pile · 2 parties au même score | Finir à 77 tours pile | 3 parties d'affilée au même score | — |
| Frôlements (partie) | 5 | 20 | 30 | 60 | 100 |
| Frôlements (journée) | 15 | 50 | 100 | 200 | 400 |
| Séries | x5 · 2 séries x5 en une partie | x15 · x20 · x15 pile | x35 · x15 dans 3 parties · 5 séries x15 dans la journée | x60 · 3 parties avec x30 | x80 · x100 |
| Séries + contrainte | Un frôlement avant le tour 5 | Un frôlement pendant la pluie | x20 avec au moins 13 éclats · garder sa série pendant une annonce | x25 pendant la pluie (tours 30-60) | x45 pendant les inversions folles |
| Sans frôlement | 15 tours | 30 tours | 60 tours · 10 frôlements sans aucune série | 100 tours | 150 tours |
| Astéroïdes rapides | — | Frôler 1 rapide | Frôler 3 rapides · frôlement 3 s après une inversion | Frôler 10 rapides | — |
| Sauts | 200 dans la journée · 60 tours en 150 sauts max | 300 dans la journée · 60 tours en 110 max | 500 dans la journée · 60 tours en 90 max | 60 tours en 75 max | 60 tours en 68 max |
| Progression | Battre son score précédent | 3 parties d'affilée, chacune plus longue | 80 % de son record | Battre son record · 100 tours sans seconde chance ni rare | Battre son record 2 fois dans la journée · Top 3 de la semaine (en test) |

### Missions de la semaine
| Famille | M (60 ◆) | D (100 ◆) | TD (150 ◆) | L (250 ◆) |
|---|---|---|---|---|
| Tours | 1 000 | 1 500 | 2 000 | 3 000 |
| Jours joués | 5 jours sur 7 | 6 jours sur 7 | 7 jours sur 7 | — |
| Missions du jour | Les 2 missions 3 jours | 5 jours sur 7 | 7 jours sur 7 | — |
| Frôlements | 150 | 300 | 600 | 1 000 |
| Éclats | 100 | 200 | 400 | 700 |
| Séries | x30 · x15 pile 3 jours différents | x45 | x60 | x100 |
| Distance | 100 tours | 100 tours 3 fois | 150 tours | 200 tours |
| Record | — | — | Battre son record | 150 tours sans éclat |

## Corrections du 11/12/2026
- Éclats en une partie relevés de 5 : 10 · 20 · 28 · 45 · 65 (≈ 26 · 53 · 74 · 118 · 170 tours en ramassant tout).
- Mission de la semaine difficile « missions du jour » : les 2 missions réussies 5 jours sur 7.

## Les 4 semaines classées dans la grille (proposition du 11/12/2026)
Règle : chaque jour au moins une mission Facile ou Moyenne (sauf le dimanche ⭐). ✎ = changement proposé.

**S1 · Découverte** — semaine (M, 60 ◆) : 1 000 tours
| Jour | Mission 1 | Mission 2 |
|---|---|---|
| Lun | M · 3 parties de 30 tours+ | M · Atteindre 60 tours |
| Mar | M · 50 frôlements dans la journée | D · 17 éclats rares dans la journée |
| Mer | M · Passer la pluie 5 fois | D · 5 séries x15 dans la journée |
| Jeu | ✎ M · 30 éclats dans la journée (était 50) | D · 300 tours dans la journée |
| Ven | M · 300 sauts dans la journée | D · 3 parties avec une inversion |
| Sam | ✎ M · 3 parties d'affilée, chacune plus longue (était 10 parties à 15 éclats) | TD · Atteindre 100 tours 2 fois |
| Dim ⭐ | M · Série x15 pile | TD · 3 parties avec une série x30 |

**S2 · Frôlements** — semaine (D, 100 ◆) : 300 frôlements
| Jour | Mission 1 | Mission 2 |
|---|---|---|
| Lun | F · Atteindre 40 tours | M · Série x15 |
| Mar | F · 120 tours dans la journée | M · 20 frôlements en une partie |
| Mer | M · 13 parties de 13 tours+ | M · Atteindre 60 tours |
| Jeu | M · Tenir 2 minutes | TD · 10 éclats sans aucun rare |
| Ven | M · 3 éclats rares en une partie | D · 30 frôlements en une partie |
| Sam | M · 250 tours dans la journée | TD · 500 tours dans la journée |
| Dim ⭐ | D · Série x15 dans 3 parties différentes | D · 60 tours sans frôlement |

**S3 · Éclats** — semaine (D, 100 ◆) : 200 éclats
| Jour | Mission 1 | Mission 2 |
|---|---|---|
| Lun | F · 10 éclats dans la journée | M · 20 éclats en une partie (était 15) |
| Mar | F · Jouer 3 parties | M · Atteindre 40 tours 3 fois dans la journée |
| Mer | M · 30 tours sans frôlement | M · Passer une inversion |
| Jeu | M · 40 tours avec moins de 5 éclats | D · 5 éclats rares en une partie |
| Ven | F · Battre son score de la partie précédente | L · Top 3 de la semaine (en test) |
| Sam | ✎ M · 2 parties au même score (était 40 tours sans éclat) | D · 28 éclats en une partie (était 23) |
| Dim ⭐ | TD · Atteindre 100 tours 2 parties d'affilée | TD · Tenir 4 minutes |

**S4 · Endurance** — semaine (D, 100 ◆) : les 2 missions du jour 5 jours sur 7
| Jour | Mission 1 | Mission 2 |
|---|---|---|
| Lun | F · 200 sauts dans la journée | M · Atteindre 60 tours |
| Mar | M · Passer la pluie 3 parties d'affilée | D · Finir une partie entre 2 min et 2 min 30 |
| Mer | F · 2 séries x5 en une partie | TD · 5 éclats rares et aucun normal |
| Jeu | F · 100 tours dans la journée | D · 2 inversions en une partie |
| Ven | ✎ M · Frôler 1 astéroïde rapide (était 500 tours dans la journée) | D · 10 frôlements en une partie sans aucune série |
| Sam | M · Atteindre 40 tours 3 parties d'affilée | TD · Atteindre 100 tours 2 fois dans la journée |
| Dim ⭐ | D · Série x20 avec au moins 13 éclats | ✎ D · 60 tours en 90 sauts au plus (était 150) |

## Corrections du 11/12/2026 (fin) et construction
- S1 Mer : « Passer le palier de la pluie d'astéroïdes (tour 30) dans 5 parties » · « 5 séries d'au moins x15 dans la journée ».
- S1 Sam : 3 parties d'affilée, chacune d'au moins 10 tours de plus que la précédente (1re partie ≥ 10 tours).
- S1 Dim : « Finir une série de frôlements pile à x15 » · « 3 parties avec une série d'au moins x30 ».
- S2 Ven : 33 frôlements en une partie. S2 Dim : « Série de frôlements x30 » (au lieu de x15 dans 3 parties).
- S3 et S4 validées, missions remplacées (✎) validées.
- **Construit dans le jeu** : `js/16-missions.js` (calendrier `MISSION_WEEKS`, la source de vérité ; ce document est l'historique).

## Calendrier de l'année (proposition du 13/12/2026, à corriger mois par mois)
52 semaines à partir du lundi 07/12/2026 (semaines 1 à 4 = les 4 semaines en jeu depuis la 3.0), puis on écrit l'année suivante.
Chaque jour : une mission Facile ou Moyenne + une Difficile ou plus ; dimanche ⭐ un cran au-dessus. Un thème par semaine.
Thèmes proposés (cycle de 8, avec des variantes à chaque passage) : Découverte · Frôlements · Éclats · Endurance · Précision ·
Paliers · Collection · Maîtrise. Semaines spéciales possibles : Noël, Nouvel an, été, anniversaire du jeu.

### Janvier (semaines 5 à 8, du 04/01 au 31/01/2027) — brouillon
(voir la réponse du 13/12 ; ★ = nouveau type de mission à programmer)

## Calendrier mixte (décision du propriétaire, 13/12/2026)
- Au lancement public, tout repart de zéro.
- Dès qu'un joueur devient Cadet : **parcours d'accueil personnel de 4 semaines** (28 jours, surtout F et M), puis il rejoint le
  **calendrier commun** de l'année (mêmes missions le même jour pour tout le monde, événements datés).
- Les joueurs déjà Cadets passent directement au calendrier commun.
- Proposition des 4 semaines d'accueil : voir la réponse du 13/12 (Premiers tours · Frôlements · Éclats · Vers Pilote).

### Parcours d'accueil — version corrigée et construite (3.2)
Corrections du propriétaire : S1 J3 « Série x5 », S2 J9 « Série x13 », S2 J14 « Série x20 avant le tour 20 ».
Avancée : jour par jour du calendrier. Source de vérité : `WELCOME_WEEKS` dans `js/16-missions.js`.
Simulation « x20 avant le tour 20 » : 9 / 20 pour un pilote parfait, médiane x18.

### Janvier construit (3.3, 19/12/2026)
Accepté tel que proposé (« vasy »). Source de vérité : `MISSION_WEEKS` (semaines 5 à 8) dans `js/16-missions.js`.
