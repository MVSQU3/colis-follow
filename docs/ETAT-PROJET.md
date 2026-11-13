# État du projet — colis-follow

**Phase actuelle** : Mener
**Milestone courant** : M2 — Client mobile (9 issues, GitHub #29 à #37)
**Dernière mise à jour** : 2026-11-13
**Prochaine action** : `/projet:feature 32` (client API et session mobile)

## Démarrer
- [x] Brief (`docs/brief.md`)
- [x] Interview + PRD (`docs/PRD.md`)
- [x] Architecture + ADR (`docs/ARCHITECTURE.md`, `docs/adr/`)
- [x] Installation (git, CLAUDE.md, `.claude/settings.json`, outillage)
- [x] Roadmap + issues M1 (`docs/ROADMAP.md` / GitHub)

## Mener
- Milestones : voir `docs/ROADMAP.md`
- Issue en cours : aucune
- Décisions de cadrage M2 (validées le 2026-11-12) : le code de suivi suffit pour rattacher un colis, sans comparer le téléphone du compte à celui du colis (ADR 0003) ; pas d'e2e mobile automatisé en v1 (test d'intégration API du parcours client + démonstration sur Expo Go, #37) ; réutilisation du kit `ui-kit-react-native` (sans licence) confirmée par l'utilisateur.
- Terminées (M1) : #1 base PostgreSQL, Prisma et modèle initial ; #2 inscription et connexion (API) ; #3 renouvellement, déconnexion, blocage, rôles et limite de débit ; #4 création de colis et modification de l'identifiant navire/vol (API) ; #5 changement de statut et historique (API) ; #6 report de la date prévue (API) ; #7 liste, recherche et retards (API) ; #8 kit UI web `ui-kit-react` ; #9 web : inscription, connexion et session du transitaire ; #10 web : liste des colis, détail, statut et report ; #11 web : création d'un colis ; #12 intégration continue GitHub Actions ; #13 test e2e Playwright du parcours transitaire (13/13 : M1 terminé, démonstration e2e du 2026-11-12 : `1 passed (8.3s)`, milestone GitHub fermé)
- À planifier avant la production : purge des jetons de renouvellement expirés et des lignes `EchecConnexion` (tâche planifiée)
- Terminées (M2) : #29 rattachement d'un colis par code (API) : `GET /client/colis/en-attente`, `POST /client/colis/rattachement`, blocage par compte (table `EchecRattachement`, migration additive `20261113080000_echec_rattachement` : à appliquer en dev avec `pnpm db:migrate`), limite par IP `RATTACHEMENT_LIMITE_PAR_MINUTE`, réponse client `ColisClientDto` sans nom ni téléphone du destinataire ; #30 liste et détail des colis du client (API) : `GET /client/colis` (paginé, tri par date de rattachement), `/client/colis/:id`, `/historique`, `/reports`, module `apps/api/src/client/` (filtre par lien dans `acces.ts`), champ `entrepriseTransitaire` (aussi dans la réponse du rattachement), historique et reports sans auteur ; #31 Expo Router et kit `ui-kit-react-native` (mobile) : thème M3 (41 palettes, clair/sombre/système, cyan), polices Inter/Outfit/Space Mono, Paper, composants formulaire/liste/retours copiés (commit kit `bdf596e`, voir `docs/ui-kits.md`), page d'exemple « Accueil », jest-expo + garde-fou couleurs/démo/montants, mobile couvert par le lint racine ; vérification visuelle sur Expo Go (clair/sombre) restant à faire sur téléphone (ou démo #37)
- Pistes (audit sécurité #30) : schéma de réponse Fastify (ou construction champ par champ) plutôt que `...colis` dans les formateurs, pour qu'un `select` élargi ne fuie rien ; `raison` du report visible par le client : le signaler dans l'interface web ; limite de débit large sur l'espace client ; `.strict()` sur `schemaListeColisClient` pour refuser les paramètres inconnus ; `schemaParametresColis` (id UUID) à déplacer dans shared (déjà noté en #10), avec `MESSAGE_COLIS_INTROUVABLE` (aujourd'hui importé par `client/routes.ts` depuis `colis/routes.ts`) ; typer les sorties des routes client avec les DTO partagés (`satisfies` sur les formes sérialisées) ; index `ColisLien(clientId, rattacheLe)` pour le tri de la liste (migration, à valider)
- Pistes (review #29) : même course que corrigée ici dans `auth/blocage.ts` (`effacerEchecs` d'une connexion réussie peut effacer un blocage posé en parallèle) ; 401 plutôt que 500 (violation de clé étrangère) si le compte du jeton a été supprimé, sur `POST /client/colis/rattachement` ; annoter la réponse du rattachement avec `ColisClientDto` (dates sérialisées) ; test « compare les numéros normalisés » : assertion `expect(tid).toBeDefined()` inutile ; inscription libre en rôle TRANSITAIRE et multi-comptes : seule la limite par IP borne l'essai de codes en masse (vérification SMS prévue, ADR 0003) ; un faux transitaire peut gonfler le décompte « en attente » d'un numéro ; `ColisLien.client` en `onDelete: Restrict` bloque la suppression d'un compte (droit à l'effacement)
- Pistes (review #4) : borne haute de la date prévue ; limite de débit par transitaire sur la création ; 401 plutôt que 500 si le compte du jeton a été supprimé
- Pistes (review #8) : bundle web de 685 kB (MUI + 41 palettes) → `React.lazy` sur les pages ou palettes chargées à la demande ; garde des couleurs à étendre (couleurs nommées, `oklch()`/`lab()`) ; retirer `--passWithNoTests` du script de test web ; l'assertion « pas de Rechercher » de `App.test.tsx` ne lit que le texte ; plugin ESLint react-hooks quand il supportera ESLint 10
- Pistes (review #9) : renouvellement préventif avant l'expiration du jeton d'accès (aujourd'hui : au chargement et sur 401) ; état « serveur injoignable » distinct de « déconnecté » au chargement ; afficher le chargement plutôt que le formulaire pendant la restauration ; diffuser la déconnexion aux autres onglets (`BroadcastChannel`) ; délai d'expiration sur `fetch` (`AbortSignal.timeout`) ; champs d'erreur API inconnus du formulaire → bandeau ; proxy Vite : ne pas relayer les navigations HTML (ou préfixe `/api`) ; exclure `/auth/deconnexion` de la limite par IP ; ADR 0005 : fixer une origine unique web + API (Caddy)
- Pistes (review #10) : bundle web à 1 060 kB → découpage par page (`React.lazy` retiré : l'import dynamique faisait perdre les matchers jest-dom en test, à régler côté config Vitest) ; filtre « en retard seulement » (API) ; confirmation avant « Passer à : Livré » (irréversible) ; page au-delà de la fin (`?page=99`) affichée comme « Aucun colis » ; paginateur masqué si `parPage` > total ; détail : annuler une réponse arrivée après changement d'id, et un rechargement silencieux en échec → bandeau plutôt qu'écran d'erreur ; `schemaParametresColis` à déplacer dans shared ; tests 403 (jeton CLIENT) sur les routes détail et reports ; vérifier l'id (UUID) côté web avant l'appel ; clé React des reports (exposer l'`id`)
- Note tests web : lancer Vitest via `corepack pnpm -r --filter "@colis-follow/web" test` ; `npx vitest` depuis `apps/web` prend une autre copie de Vitest et les matchers jest-dom disparaissent (« Invalid Chai property »)
- Note web : session sans `navigator.locks` hors contexte sécurisé (dev ouvert sur `http://192.168.x.x`) : deux onglets restaurés en même temps peuvent déclencher la détection de rejeu ; tester en `localhost` ou HTTPS
- Note web : kit copié depuis `ui-kit-react@a0c21d9`, détail et resynchronisation dans `docs/ui-kits.md` ; aucune couleur en dur hors `apps/web/src/theme` (`guards.test.ts`)
- Pistes (review #11) : effacer l'erreur d'un champ dès qu'il est modifié ; focus sur « Colis créé » (ou zone `role="status"`) après création ; tester « Maritime coché par défaut » et corriger le commentaire de contrat du test ; déplacer `estDatePassee` de `retard.ts` vers un `dates.ts` ; le `min` du champ date n'est qu'une aide au sélecteur (`noValidate`) ; copie du code non vérifiée en vrai navigateur (pas d'e2e)
- Pistes (review #13) : extraire les garde-fous de base jetable communs à `apps/api/test/base-de-test.ts` et `apps/e2e/base-e2e.ts` ; e2e à cheval sur minuit UTC (« 4 j » au lieu de « 3 j ») : relire `jourUtc(0)` avant le rechargement ; `retries: 1` en CI peut masquer un test instable (surveiller les « flaky ») ; cache de `~/.cache/ms-playwright` en CI ; message clair si `CREATE DATABASE` est refusé (droit `CREATEDB`)
- Note e2e : `pnpm e2e` lance sa propre API (port 3100) et son web (5174) sur `colis_follow_e2e_test` ; une seule fois par machine : `corepack pnpm --filter @colis-follow/e2e exec playwright install chromium`
- Pistes (review #7) : index `(transitaireId, creeLe desc, id)` et index trigramme (`pg_trgm`) pour la recherche si les volumes grossissent ; limite de débit large sur l'espace `/transitaire` ; ne journaliser que `code`/`name` des erreurs Prisma (les arguments peuvent contenir la recherche) ; vérifier `retard` et `livreLe` dans les réponses statut/report ; figer l'horloge des tests de retard (`vi.setSystemTime`) contre un échec à minuit UTC
- Pistes (review #5) : limite de débit par transitaire sur les écritures (statut, report) ; pagination de l'historique ; future route client d'historique sans `auteur.id`
- Note tests : `test/setup-env.ts` impose `AUTH_LIMITE_PAR_MINUTE` (le `.env` local, chargé avant, ne s'applique plus aux tests)
- Note machine : Docker Desktop ne publie aucun port si `.wslconfig` contient `networkingMode=mirrored` ; en attendant, la base locale est le PostgreSQL 18 natif (port 5432)
- Note tests : ne pas lancer deux exécutions des tests d'intégration en même temps (base de test unique, réinitialisée à chaque exécution)
- Note machine : les scripts racine `pnpm typecheck` / `pnpm build` appellent `pnpm` imbriqué ; sans `corepack enable pnpm`, utiliser `corepack pnpm -r --filter "@colis-follow/*" <script>`
- CI : `.github/workflows/ci.yml` (lint, typecheck, tests avec PostgreSQL, build) sur chaque PR ; dépôt privé sur offre gratuite → pas de protection de branche, une PR rouge reste fusionnable à la main
- Note machine : si `pnpm.exe` répond « CommandNotFound », lancer `corepack enable pnpm` (admin)

## Finaliser
- [ ] Audit pré-prod (`docs/audits/`)
- [ ] Bloquants corrigés
- [ ] CI/CD + plan de déploiement (`docs/deploy.md`)
- [ ] Staging validé
- [ ] Production — version : — le —
- [ ] README + runbook
- [ ] Rétro (`docs/retros/`)
