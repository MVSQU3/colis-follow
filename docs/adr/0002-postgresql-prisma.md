# ADR 0002 — Base de données : PostgreSQL + Prisma

- **Statut** : Acceptée
- **Date** : 2026-11-11

## Contexte
Données très relationnelles : transitaire → colis → historiques de statuts et de reports ; client → colis. Intégrité et historique ordonné nécessaires.

## Options envisagées
1. **PostgreSQL + Prisma** — + contraintes et jointures, types TypeScript générés, migrations simples / − SQL très spécifique via requêtes brutes.
2. **PostgreSQL + TypeORM** — + flexible (Active Record / Data Mapper) / − types moins sûrs, migrations plus fragiles, maintenance moins régulière.
3. **MongoDB** — + sans schéma / − intégrité et relations à gérer à la main.
4. **SQLite** — + zéro serveur / − mal adapté à une API hébergée en croissance.

## Décision
PostgreSQL avec Prisma (choix de l'utilisateur, 2026-11-11).

## Conséquences
- Positives : intégrité garantie, types générés, migrations versionnées.
- Négatives / risques : migrations destructives à valider par l'humain.
- Garde-fous : toute migration passe par `prisma migrate` et demande validation ; pas de SQL brut sans raison documentée.
