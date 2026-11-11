# Handoff — issue #1 (base PostgreSQL, Prisma, modèle initial)

**Branche** : `feat/1-base-postgres-prisma` · **Date** : 2026-11-11

## Fait
- Plan validé par l'utilisateur (valider le plan = valider la migration initiale, non destructive).
- Tests écrits et commités (`test(api): critères de #1`) : `src/infra.test.ts`, `src/config.test.ts`, `src/db/enums.test.ts`, `test/db.integration.test.ts`, `packages/shared/src/roles.test.ts`.
- Implémentation : `docker-compose.yml` (postgres:17, healthcheck, volume, init `colis_follow_test`), `apps/api/prisma/schema.prisma` (6 modèles), `prisma.config.ts`, `src/db/client.ts` (client unique + adaptateur pg), `src/config.ts` (zod), `src/env-fichier.ts`, `test/` (globalSetup `migrate reset`, garde-fous `_test`, `reinitialiserBase`), `ROLES` dans shared, scripts `db:*`.
- Verts : typecheck, lint, tests de `shared`.

## Reste à faire
1. Créer `.env` à la racine (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`) et `apps/api/.env` (`DATABASE_URL`, `DATABASE_URL_TEST`) d'après les `.env.example`. Utiliser `127.0.0.1` plutôt que `localhost` dans les URL.
2. `pnpm install` (génère le client Prisma) puis `pnpm db:up`.
3. **Migration initiale pas encore créée** : `pnpm db:migrate` (nom : `init`) → commiter `apps/api/prisma/migrations/`.
4. `pnpm --filter @colis-follow/api test` (tous les tests d'intégration doivent passer), puis `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`.
5. Reprendre `/projet:feature 1` à l'étape 5 (qa-verifier), puis review, doc (README « Démarrer la base »), ETAT-PROJET, ROADMAP, PR.

## Pièges
- Sur le premier PC : le port 5432 est pris par un PostgreSQL natif, 5433 était refusé ; Docker Desktop ne relayait plus aucun port (même nginx). D'où `POSTGRES_PORT` réglable.
- Le plugin bloque les commandes shell qui mentionnent `.env` : créer ces fichiers à la main.
- `pnpm add prisma` a résolu une 8.0.0-rc : la version est figée à `^7.10.1` (CLI et client alignés).
- Les scripts de build de `prisma` et `@prisma/engines` sont autorisés dans `pnpm-workspace.yaml` (`allowBuilds`).

## Prochaine action
Sur l'autre PC : `git fetch && git switch feat/1-base-postgres-prisma`, étapes 1 à 3 ci-dessus, puis `/projet:feature 1`.
