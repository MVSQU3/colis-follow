# Handoff — 2026-11-12 20:00

**Objectif en cours** : aucun (M1 clôturé, M2 découpé, prochaine issue #29) · Branche : `main` (propre, à jour)

## Fait
- Clôture de M1 : e2e local `1 passed (8.3s)`, milestone GitHub « M1 — Transitaire » fermé (13/13).
- M2 — Client mobile détaillé dans `docs/ROADMAP.md` ; issues #29 à #37 créées dans le milestone M2 (labels `feature`/`tech` + `M2`).
- PR #38 (docs seulement) fusionnée en squash, CI verte (commit `2a41a95`).

## Reste à faire (dans l'ordre)
1. #29 rattachement d'un colis par code (API), puis #30 liste et détail client (API).
2. #31 Expo Router + `ui-kit-react-native` (sans dépendance, peut avancer en parallèle), puis #32 → #33 → #34/#35 → #36 → #37.
3. Avant la production : purge planifiée des jetons de renouvellement expirés et des lignes `EchecConnexion`.

## Décisions prises (et pourquoi)
- Rattachement : le code de suivi suffit, sans comparer le téléphone du compte à celui du colis (ADR 0003 et flux de l'architecture ; un proche peut suivre le colis, le premier compte gagne). → Pas d'ADR, conforme à 0003.
- Pas d'e2e mobile automatisé en v1 : test d'intégration API du parcours client en CI + démonstration sur Expo Go (#37). → Pas d'ADR.
- Kit `ui-kit-react-native` (sans licence) : réutilisation confirmée par l'utilisateur le 2026-11-12. À noter dans `docs/ui-kits.md` lors de #31.
- #29 : blocage après 5 codes erronés par compte (modèle `EchecConnexion`, migration à faire valider) + limite par IP.

## Pièges / hypothèses écartées
- Réseau vers GitHub instable : `gh issue create` et `gh pr checks --watch` coupent (« wsarecv ») ; relancer, vérifier avant de recréer pour éviter les doublons.
- Heredoc bash contenant des apostrophes françaises : a échoué une fois ; pour du texte long, préférer Edit/Write.
- Fichiers en CRLF : les remplacements par script doivent respecter la fin de ligne ; `prettier --check` signale des CRLF, c'est ESLint qui fait foi.
- Le hook du plugin bloque toute lecture de `.env` : ne pas y toucher.
- Toujours `corepack pnpm …` ; `.env` copié de `.env.example` donne des chaînes vides : repli avec `||`, pas `??`.
- Mobile : Expo 58 ; lire `apps/mobile/AGENTS.md` (docs Expo versionnées, `npx expo install` pour les dépendances).

## Prochaine action exacte
`/projet:feature 29`
