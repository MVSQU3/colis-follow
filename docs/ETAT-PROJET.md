# État du projet — colis-follow

**Phase actuelle** : Mener
**Milestone courant** : M1 — Transitaire (13 issues, GitHub #1 à #13)
**Dernière mise à jour** : 2026-11-12
**Prochaine action** : `/projet:feature 8` (intégrer le kit UI web `ui-kit-react`)

## Démarrer
- [x] Brief (`docs/brief.md`)
- [x] Interview + PRD (`docs/PRD.md`)
- [x] Architecture + ADR (`docs/ARCHITECTURE.md`, `docs/adr/`)
- [x] Installation (git, CLAUDE.md, `.claude/settings.json`, outillage)
- [x] Roadmap + issues M1 (`docs/ROADMAP.md` / GitHub)

## Mener
- Milestones : voir `docs/ROADMAP.md`
- Issue en cours : aucune
- Terminées (M1) : #1 base PostgreSQL, Prisma et modèle initial ; #2 inscription et connexion (API) ; #3 renouvellement, déconnexion, blocage, rôles et limite de débit ; #4 création de colis et modification de l'identifiant navire/vol (API) ; #5 changement de statut et historique (API) ; #6 report de la date prévue (API) ; #7 liste, recherche et retards (API) (7/13)
- À planifier avant la production : purge des jetons de renouvellement expirés et des lignes `EchecConnexion` (tâche planifiée)
- Pistes (review #4) : borne haute de la date prévue ; limite de débit par transitaire sur la création ; 401 plutôt que 500 si le compte du jeton a été supprimé ; règle « date passée » exposée dans shared pour le web (#11)
- Pistes (review #7) : index `(transitaireId, creeLe desc, id)` et index trigramme (`pg_trgm`) pour la recherche si les volumes grossissent ; limite de débit large sur l'espace `/transitaire` ; ne journaliser que `code`/`name` des erreurs Prisma (les arguments peuvent contenir la recherche) ; vérifier `retard` et `livreLe` dans les réponses statut/report ; figer l'horloge des tests de retard (`vi.setSystemTime`) contre un échec à minuit UTC
- Pistes (review #5) : limite de débit par transitaire sur les écritures (statut, report) ; pagination de l'historique ; future route client d'historique sans `auteur.id`
- Note tests : `test/setup-env.ts` impose `AUTH_LIMITE_PAR_MINUTE` (le `.env` local, chargé avant, ne s'applique plus aux tests)
- Note machine : Docker Desktop ne publie aucun port si `.wslconfig` contient `networkingMode=mirrored` ; en attendant, la base locale est le PostgreSQL 18 natif (port 5432)
- Note tests : ne pas lancer deux exécutions des tests d'intégration en même temps (base de test unique, réinitialisée à chaque exécution)
- Note machine : les scripts racine `pnpm typecheck` / `pnpm build` appellent `pnpm` imbriqué ; sans `corepack enable pnpm`, utiliser `corepack pnpm -r --filter "@colis-follow/*" <script>`
- Manque : aucune CI (lint, typecheck, tests, build) — à proposer via `/projet:ship`
- Note machine : si `pnpm.exe` répond « CommandNotFound », lancer `corepack enable pnpm` (admin)

## Finaliser
- [ ] Audit pré-prod (`docs/audits/`)
- [ ] Bloquants corrigés
- [ ] CI/CD + plan de déploiement (`docs/deploy.md`)
- [ ] Staging validé
- [ ] Production — version : — le —
- [ ] README + runbook
- [ ] Rétro (`docs/retros/`)
