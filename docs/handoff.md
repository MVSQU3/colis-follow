# Handoff — 2026-11-12 18:30

**Objectif en cours** : aucun (issue #13 livrée, M1 terminé 13/13) · Branche : `main` (propre, à jour)

## Fait
- #13 test e2e du parcours transitaire : PR #28 fusionnée en squash (commit `f8ca03e`), issue fermée.
  - Paquet `apps/e2e` (Playwright 1.65.0, Chromium) ; `pnpm e2e` à la racine ; un test, 5 `test.step`.
  - Job CI `e2e` parallèle à `qualite` (PostgreSQL 17, `playwright install --with-deps chromium`, rapport en artefact si échec). CI verte : `1 passed (12.4s)`.
  - Doc à jour : `CLAUDE.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `ETAT-PROJET.md`, `apps/api/.env.example`.
- Depuis le handoff précédent (#5) : #6 à #12 livrées (voir `ETAT-PROJET.md`).

## Reste à faire (dans l'ordre)
1. ~~Clôturer M1~~ : fait le 2026-11-12 (e2e local `1 passed (8.3s)`, milestone GitHub fermé).
2. ~~Détailler M2~~ : fait, issues #29 à #37 dans le milestone M2 (`docs/ROADMAP.md`). Commencer par #29 (API) ; #31 (Expo Router + `ui-kit-react-native`) peut avancer en parallèle.
3. Avant la production : purge planifiée des jetons de renouvellement expirés et des lignes `EchecConnexion`.

## Décisions prises (et pourquoi)
- Retard simulé en reculant de N jours toutes les dates du colis et de ses reports, en SQL direct : l'API refuse les dates passées et l'horloge n'est pas injectable ; une horloge réglable par variable d'environnement aurait ajouté en production un moyen de fausser les retards. → Pas d'ADR.
- Base e2e dédiée `colis_follow_e2e_test` (déduite de `DATABASE_URL_TEST` si `DATABASE_URL_E2E` est vide), créée au besoin : e2e et intégration ne se marchent plus dessus. → Pas d'ADR.
- Ports dédiés (API 3100, web 5174) et `reuseExistingServer: false` : jamais un serveur de dev branché sur la base de dev. `vite.config.ts` lit `API_PROXY_CIBLE`. → Pas d'ADR.

## Pièges / hypothèses écartées
- `.env` copié de `.env.example` donne `DATABASE_URL_E2E=""` : utiliser `||` et non `??` pour le repli.
- Garde-fou de base : comparer les noms de base, pas les URL (`localhost` ≠ `127.0.0.1` en chaîne).
- Le hook du plugin bloque toute lecture de `.env` (même un `ls`/`grep`) : ne pas y toucher.
- Fichiers en CRLF : les remplacements de texte par script doivent respecter la fin de ligne du fichier ; `prettier --check` signale des CRLF, c'est ESLint qui fait foi.
- `gh pr checks --watch` peut couper sur une erreur réseau : relancer.
- Toujours `corepack pnpm …` ; une installation unique de Chromium par machine : `corepack pnpm --filter @colis-follow/e2e exec playwright install chromium`.

## Prochaine action exacte
`/projet:feature 29`
