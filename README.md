# colis-follow

Suivi de colis Chine → Afrique de l'Ouest (aérien et maritime) : app mobile pour les clients, app web pour les transitaires.

Monorepo pnpm : `apps/api` (Fastify + Prisma), `apps/web` (React + Vite), `apps/mobile` (Expo), `packages/shared` (types, schémas zod, statuts). Specs : [docs/PRD.md](docs/PRD.md) · décisions : [docs/adr/](docs/adr/).

## Prérequis

- Node.js 24 et pnpm 11 (`corepack enable pnpm`)
- Docker (PostgreSQL local)

## Démarrer la base

1. **Identifiants de la base locale** : copier `.env.example` vers `.env` à la racine et choisir librement les valeurs (base locale jetable) :
   ```
   POSTGRES_USER=colis
   POSTGRES_PASSWORD=<un mot de passe>
   POSTGRES_PORT=5432
   ```
   Si le port 5432 est déjà pris (PostgreSQL installé sur la machine), choisir un autre port, par exemple 5434.
2. **Configuration de l'API** : copier `apps/api/.env.example` vers `apps/api/.env`, avec les mêmes utilisateur, mot de passe et port :
   ```
   DATABASE_URL=postgresql://colis:<mot de passe>@127.0.0.1:<port>/colis_follow
   DATABASE_URL_TEST=postgresql://colis:<mot de passe>@127.0.0.1:<port>/colis_follow_test
   ```
   Utiliser `127.0.0.1` plutôt que `localhost`.
3. **Installer et démarrer** :
   ```
   pnpm install      # génère aussi le client Prisma
   pnpm db:up        # PostgreSQL 17 dans Docker ; crée colis_follow et colis_follow_test
   pnpm db:migrate   # applique les migrations à la base de développement
   ```
   `pnpm db:down` arrête le conteneur (les données restent dans le volume `pgdata`).

## Commandes

| Commande                                      | Rôle                       |
| --------------------------------------------- | -------------------------- |
| `pnpm dev`                                    | API + web en développement |
| `pnpm --filter @colis-follow/mobile start`    | App mobile (Expo)          |
| `pnpm test`                                   | Tous les tests             |
| `pnpm lint` · `pnpm typecheck` · `pnpm build` | Qualité et build           |

En développement, le web (`http://localhost:5173`) relaie `/auth`, `/transitaire` et `/client` vers l'API (`http://localhost:3000`) : lancez les deux avec `pnpm dev`. Le transitaire crée son compte sur `/inscription`.

Mobile : copiez `apps/mobile/.env.example` vers `apps/mobile/.env` et renseignez `EXPO_PUBLIC_API_URL` avec l'adresse du PC sur le réseau local (ex. `http://192.168.1.20:3000`, pas `localhost`). L'API écoute sur `0.0.0.0` par défaut ; autorisez le port 3000 dans le pare-feu pour le profil réseau « Privé » seulement (jamais sur un Wi-Fi public), ou mettez `HOST=127.0.0.1` quand le téléphone n'est pas utilisé. Hors développement, l'URL doit être en `https://` (l'app refuse sinon). Relancez Expo après toute modification du `.env`.

## Tests de l'API

- `src/**/*.test.ts` : tests unitaires, sans base de données.
- `test/**/*.test.ts` : tests d'intégration. À chaque exécution, la base `DATABASE_URL_TEST` est entièrement vidée puis migrée (`prisma migrate deploy`). Garde-fous : hôte local, nom de base terminé par `_test`, différente de `DATABASE_URL`. En CI avec une base non locale : `ALLOW_REMOTE_TEST_DB=1`.

## Intégration continue

`.github/workflows/ci.yml` (GitHub Actions) lance, à chaque PR et à chaque push sur `main` : `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (avec un service PostgreSQL 17 et `DATABASE_URL_TEST` sur `127.0.0.1`) puis `pnpm build`. Une étape en échec marque la PR en échec. Les actions sont épinglées par SHA de commit : pour les mettre à jour, remplacer le SHA et le commentaire de version.
