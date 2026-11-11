# État du projet — colis-follow

**Phase actuelle** : Mener
**Milestone courant** : M1 — Transitaire (13 issues, GitHub #1 à #13)
**Dernière mise à jour** : 2026-11-11
**Prochaine action** : `/projet:feature 4` (création de colis, API)

## Démarrer
- [x] Brief (`docs/brief.md`)
- [x] Interview + PRD (`docs/PRD.md`)
- [x] Architecture + ADR (`docs/ARCHITECTURE.md`, `docs/adr/`)
- [x] Installation (git, CLAUDE.md, `.claude/settings.json`, outillage)
- [x] Roadmap + issues M1 (`docs/ROADMAP.md` / GitHub)

## Mener
- Milestones : voir `docs/ROADMAP.md`
- Issue en cours : aucune
- Terminées (M1) : #1 base PostgreSQL, Prisma et modèle initial ; #2 inscription et connexion (API) ; #3 renouvellement, déconnexion, blocage, rôles et limite de débit (3/13)
- À planifier avant la production : purge des jetons de renouvellement expirés et des lignes `EchecConnexion` (tâche planifiée)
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
