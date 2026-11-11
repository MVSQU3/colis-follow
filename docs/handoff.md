# Handoff — 2026-11-11 23:45

**Objectif en cours** : aucun (issue #5 livrée) · Branche : `main` (propre, à jour)

## Fait
- #5 Changement de statut et historique (API) fusionnée, PR #18 en squash (commit `f9bb01f`), issue fermée.
  - `POST /transitaire/colis/:id/statut` `{ statut, confirmation? }` et `GET /transitaire/colis/:id/historique`.
  - Shared : `exigeConfirmation`, `schemaChangementStatut`. Tests : `apps/api/test/statut.integration.test.ts` (API 145/145, shared 70/70).
  - Doc à jour : `ARCHITECTURE.md`, `ROADMAP.md` (#5 terminée), `ETAT-PROJET.md` (5/13).

## Reste à faire (dans l'ordre)
1. #6 Report de la date prévue (API). Réutiliser le motif de `changerStatut` : `updateMany` conditionnel et transaction.
2. #7 Liste, recherche et retards (API).
3. #12 CI GitHub Actions : il n'y a toujours pas de CI, ce sont les contrôles locaux qui font foi.

## Décisions prises (et pourquoi)
- Saut ou retour sans confirmation : 409 avec `champs.confirmation`, que le web (#10) reconnaît pour afficher la confirmation. Même statut : 400 `champs.statut`. → Pas d'ADR.
- Historique ajouté dans #5 (aucune autre issue ne le prévoyait, l'écran détail #10 en a besoin). L'auteur est limité à `{ id, nom }`. → Pas d'ADR.
- Ordre de l'historique sans migration : sous le verrou de ligne pris par l'`updateMany`, la date du nouvel événement vaut `max(maintenant, dernier + 1 ms)`. → Pas d'ADR.

## Pièges / hypothèses écartées
- Test de concurrence : si les deux requêtes sont sérialisées, la seconde reçoit un 400 (même statut), pas un 409. Le test accepte les deux ; la branche « conflit » a son propre test déterministe (transaction instrumentée par un Proxy).
- Un seul critère de tri sur `date` (`Timestamptz(3)`) ne suffit pas : les UUID v4 ne départagent pas deux événements de la même milliseconde.
- Windows : un script Python qui réécrit un fichier peut passer ses fins de ligne en CRLF (Git normalise). `prettier --check` signale des CRLF sur toute la copie de travail : c'est le lint ESLint qui fait foi.
- `pnpm` direct est KO : utiliser `corepack pnpm -r --filter "@colis-follow/*" <script>`. Ne jamais lancer deux exécutions des tests d'intégration en même temps (base de test unique).

## Prochaine action exacte
`/projet:feature 6`
