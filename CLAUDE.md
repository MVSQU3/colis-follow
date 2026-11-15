# colis-follow

Suivi de colis Chine → Afrique de l'Ouest (aérien et maritime) : app mobile pour les clients, app web pour les transitaires.

## Commandes (pnpm)

- Installer : `pnpm install`
- Dev : `pnpm dev` (API + web) · mobile : `pnpm --filter @colis-follow/mobile start`
- Tests : `pnpm test` · un paquet : `pnpm --filter @colis-follow/api test`
- Lint / types : `pnpm lint` · `pnpm typecheck`
- Build : `pnpm build`
- E2E : `pnpm e2e` (Playwright, Chromium ; une fois : `pnpm --filter @colis-follow/e2e exec playwright install chromium`)
- À venir : `pnpm db:migrate` (Prisma, validation humaine requise)
- TypeScript reste en 6.x : typescript-eslint ne supporte pas encore la 7.
- Ne jamais lancer de tests d'intégration en parallèle (plusieurs sous-agents ou terminaux) : la base de test est partagée et vidée à chaque test, d'où de faux échecs.

## Architecture

- Monorepo pnpm : `apps/api` (Fastify), `apps/web` (React + Vite), `apps/mobile` (Expo), `packages/shared` (types, schémas zod, statuts).
- PostgreSQL + Prisma. Un seul processus API : routes + worker AISstream + tâche des retards.
- Décisions : voir `docs/adr/` — relis-les avant de proposer une alternative. Specs : `docs/PRD.md`.

## Règles du projet

- Tout colis lu ou modifié est filtré par propriétaire (transitaire) ou par lien client, dans la couche d'accès aux données. Chaque route a un test d'isolation.
- Un client ne voit un colis qu'après saisie du code de suivi. Code inconnu ou déjà pris : même message d'erreur (ADR 0003).
- La date prévue initiale ne change jamais. Tout report crée un `ReportDate` avec une raison.
- Un colis « Livré » n'est plus modifiable. Retard = non livré et date courante dépassée.
- Téléphones normalisés au format international avant stockage ou comparaison.
- Toute entrée API est validée par un schéma zod de `packages/shared`.
- Notification push : un échec d'envoi n'annule jamais un changement de statut.
- La clé AISstream reste côté API ; les apps ne l'appellent jamais. Carte seulement si l'identifiant du navire est un MMSI à 9 chiffres (aérien : pas de carte en v1).
- Interface : composants et jetons des kits `ui-kit-react` (web, MUI) et `ui-kit-react-native` (mobile, Paper), aucune couleur en dur (ADR 0007).
- Aucun montant, aucun paiement en v1. Interface en français.
- Secrets uniquement en variables d'environnement ; `.env.example` sans valeurs.

## Définition de « fini »

Tests + lint + typecheck + build verts, chaque critère d'acceptation vérifié avec une preuve, doc et `.env.example` à jour.

## Méthode

Projet piloté avec le plugin `projet` : état dans `docs/ETAT-PROJET.md`, specs dans `docs/PRD.md`.
