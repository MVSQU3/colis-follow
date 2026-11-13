# Handoff — 2026-11-13 14:02

**Objectif en cours** : aucun (#35 livrée, prochaine issue #36) · Branche : `main` (propre, à jour)

## Fait
- #35 Mobile : liste et détail des colis, PR #45 fusionnée en squash, CI verte (commit `5dd548c`).
  - Liste : code, statut, « Prévu le », badge « En retard de N jours », « Voir plus » paginé, squelette, erreur « Réessayer », liste vide avec invitation.
  - Détail `ColisDetailEcran` (route `(protege)/colis/[id]`) : dates, retard cumulé, historique, reports avec raison, 404 « Colis introuvable ».
  - Tirer pour actualiser sur l'accueil et le détail ; `src/core/dates.ts` (RG-06).
- QA PRÊT, sécurité OK, review : 3 points « Important » corrigés (tests de pagination et du colis livré, course « Voir plus » / actualisation).

## Reste à faire (dans l'ordre)
1. #36 consultation hors connexion (cache AsyncStorage par compte, bandeau « données peut-être périmées », saisie de code désactivée).
2. #37 test d'intégration du parcours client + démo Expo Go (vérifier aussi visuellement liste et détail, clair/sombre).
3. Pistes de la PR #45 : refuser un `id` de route non UUID côté mobile, valider les réponses API (zod), garder la liste visible si « Voir plus » échoue.
4. Avant la production : purge planifiée des jetons expirés et `EchecConnexion`, période de grâce du renouvellement.

## Décisions prises (et pourquoi)
- Colis livré : ni badge de retard ni retard cumulé (lecture stricte du critère US-05, validée par l'utilisateur) ; « Livré le » affiché à la place. → ADR : non.
- Retard toujours calculé par l'API (`colis.retard`) ; le mobile ne fait que masquer pour LIVRE. → ADR : non.
- Jours `AAAA-MM-JJ` formatés sans `Date` (aucun décalage) ; horodatages ISO à l'heure du téléphone.

## Pièges / hypothèses écartées
- `process.env.TZ` dans `jest.setup.js` ne change pas le fuseau sous Windows : le fixer dans `jest.global-setup.js` (déjà en place, UTC+1).
- Les fixtures de test castées `as unknown as ColisClientDto` cachent des champs manquants : compléter le DTO (dates, `retard`) sinon le rendu plante.
- Un sous-agent peut laisser un fichier modifié par ses seules fins de ligne (CRLF) : `git diff --stat` avant de commiter, `git checkout --` si vide.
- Réseau GitHub instable (`wsarecv`) : relancer `gh pr checks --watch`.
- Classifieur d'outils parfois sans verdict : relancer l'appel une fois tel quel.

## Prochaine action exacte
`/projet:feature 36`
