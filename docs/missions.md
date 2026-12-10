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
