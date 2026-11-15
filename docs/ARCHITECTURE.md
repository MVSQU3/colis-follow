# Architecture — colis-follow

## Vue d'ensemble
```mermaid
flowchart LR
  M[App mobile Expo - client] -->|HTTPS + JWT| A[API Fastify]
  W[App web React - transitaire] -->|HTTPS + JWT| A
  A --> DB[(PostgreSQL)]
  A -->|worker WebSocket, filtre MMSI| AIS[AISstream]
  A -->|push| EXPO[Expo Push Service]
  EXPO --> M
  CRON[Tâche planifiée : détection des retards] --> A
```
Un seul processus API (monolithe modulaire) contient : les routes, le worker AISstream et la tâche planifiée de détection des retards.

## Stack
| Couche | Choix | ADR |
|---|---|---|
| Monorepo | pnpm workspaces : `apps/api`, `apps/web`, `apps/mobile`, `packages/shared` | 0001 |
| API | Node.js, Fastify, TypeScript, validation zod | 0001 |
| Web transitaire | React + Vite (page unique) ; interface : kit `ui-kit-react` (MUI 6, Material 3) | 0001, 0007 |
| Mobile client | Expo (React Native), Android + iOS ; interface : kit `ui-kit-react-native` (Paper, Expo Router) | 0001, 0007 |
| Base | PostgreSQL + Prisma | 0002 |
| Rattachement colis | code de suivi requis | 0003 |
| Positions | AISstream (maritime uniquement en v1) | 0004 |
| Hébergement | API + base sur VPS (Docker Compose + Caddy) ; web statique possible sur Vercel | 0005 |
| Auth | JWT 15 min + refresh rotatif, argon2id | 0006 |
| Notifications | Expo Push (pas de SMS ni WhatsApp) | — |

## Modules (apps/api)
- `auth` : inscription (`POST /auth/inscription`), connexion (`POST /auth/connexion`), renouvellement (`POST /auth/renouvellement`), déconnexion (`POST /auth/deconnexion`, idempotente, 204). Erreurs au format `{ message, champs? }`.
  - Jeton d'accès JWT HS256 de 15 min (`sub`, `role`) ; jeton de renouvellement de 30 jours stocké haché (SHA-256), **rotatif** : chaque renouvellement révoque l'ancien. Rejeu d'un jeton déjà révoqué → toutes les sessions de l'utilisateur sont révoquées (401). Conséquence : deux renouvellements simultanés du même jeton sont traités comme un rejeu ; **les clients doivent sérialiser leurs renouvellements** (web : une promesse partagée ou `navigator.locks` entre onglets ; mobile : une file unique).
  - Blocage : 5 échecs consécutifs → 429 pendant 15 min, même avec le bon mot de passe. Compteur par numéro normalisé (table `EchecConnexion`), y compris pour un numéro inconnu, afin de ne pas révéler l'existence d'un compte. La tentative est réservée de façon atomique avant la vérification argon2, si bien que des requêtes parallèles ne dépassent pas 5 essais par fenêtre. Une connexion réussie remet le compteur à zéro.
  - Web (en-tête `X-Client: web`) : le jeton de renouvellement est placé dans un cookie `jetonRenouvellement` httpOnly, `SameSite=Strict`, `Path=/auth`, `Secure` en production, et retiré du corps ; renouvellement et déconnexion lisent ce cookie. L'en-tête personnalisé impose un preflight CORS (protection CSRF). Mobile (sans l'en-tête) : jeton dans le corps, stocké dans SecureStore.
  - Limite de débit par IP (`@fastify/rate-limit`) sur chaque route `/auth/*` : `AUTH_LIMITE_PAR_MINUTE` requêtes par minute (10 par défaut), vérifiée avant la lecture du corps (protège du « password spraying » et du coût d'argon2). Au-delà : 429 `{ message }` avec `Retry-After`. Derrière Caddy, `TRUST_PROXY` liste l'IP ou le sous-réseau du proxy (ex. réseau Docker) : seule une connexion venant de ce proxy peut fixer l'IP du client via `X-Forwarded-For`. Le port de l'API ne doit pas être publié hors du réseau interne.
- **Espaces et garde de rôle** : `exigerRole(role)` (`apps/api/src/auth/garde.ts`) vérifie le jeton d'accès (401) puis le rôle (403). Elle est posée en hook sur tout l'espace `/transitaire/*` ou `/client/*` (`apps/api/src/espaces.ts`) : toute nouvelle route d'un espace est protégée d'office. Routes communes : `GET /<espace>/moi` (profil). Les routes propres à un espace lui sont passées à sa création (`espace(role, [routes])`) et héritent de la garde.
- `colis` (`apps/api/src/colis/`) : création, liste, détail, changement de statut, report de date, code de suivi.
  - Accès aux données dans `acces.ts` uniquement : chaque requête filtre par `transitaireId`, qui vient toujours du jeton (jamais du corps).
  - `POST /transitaire/colis` → 201 : colis au statut `RECU_EN_CHINE` et premier `EvenementStatut`, dans une transaction. La date prévue saisie (`AAAA-MM-JJ`) remplit `datePrevueInitiale` (figée) et `datePrevueCourante`. Une date antérieure au **jour UTC courant** est refusée (400 `champs.datePrevue`) : à la frontière du jour, un transitaire hors UTC peut voir « aujourd'hui » accepté ou refusé avec un jour de décalage.
  - Code de suivi : 10 caractères tirés par `crypto.randomInt` dans `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (sans 0, O, 1, I, L), soit environ 2^49 combinaisons (ADR 0003). En cas de collision (contrainte unique), nouveau tirage, 5 essais au plus.
  - `GET /transitaire/colis?statut=&mode=&q=&page=&parPage=` → 200 `{ elements, total, page, parPage }` : colis du transitaire du jeton seulement (liste **et** total), du plus récent au plus ancien (`creeLe`, puis `id`). Pagination par page : `parPage` 20 par défaut, 100 au plus, `page` 10 000 au plus ; une page au-delà de la fin renvoie une liste vide. `statut` et `mode` filtrent ; `q` (100 caractères au plus) cherche, en « OU », le nom (partiel, sans casse), le code de suivi (partiel) ou le téléphone, seulement si `q` ressemble à un numéro (chiffres, espaces, `+().-`), pour qu'un code de suivi contenant des chiffres ne remonte pas des téléphones : égalité avec le numéro normalisé, ou au moins 4 chiffres contenus dans le numéro stocké (fin de numéro). Prisma n'échappant pas les jokers de `contains`, `%`, `_` et `\` sont échappés (`echapperLike`). Paramètre invalide → 400 avec `champs.<paramètre>` (`schemaListeColis` dans shared). La recherche par `contains` parcourt les colis du transitaire (un index trigramme sera à prévoir si les volumes grossissent).
  - Toute réponse colis contient `livreLe` et `retard: { enRetard, joursRetard, retardCumuleJours }`, calculé par `calculerRetard` (shared, réutilisé par le mobile) au jour UTC courant (RG-02) : en retard = non livré et date prévue courante strictement antérieure à aujourd'hui ; `joursRetard` = jours depuis la date courante (0 sinon) ; `retardCumuleJours` = écart avec la date initiale jusqu'à la livraison (colis livré ; à défaut de `livreLe`, la date courante) ou jusqu'à la plus tardive de la date courante et d'aujourd'hui, jamais négatif.
  - `PATCH /transitaire/colis/:id` `{ identifiantTransport }` → 200 : ne modifie que l'identifiant navire/vol (`null` ou `""` l'efface). Colis livré → 409. Colis inexistant, d'un autre transitaire ou id non UUID → même 404.
  - `POST /transitaire/colis/:id/statut` `{ statut, confirmation? }` → 200 (colis) : mise à jour du statut et `EvenementStatut` (date, auteur = transitaire du jeton) dans une transaction ; passage à `LIVRE` → `livreLe` rempli. Le statut suivant passe directement ; un saut ou un retour en arrière sans `confirmation: true` → 409 avec `champs.confirmation` (le client affiche alors la demande de confirmation, cf. `exigeConfirmation` dans shared). Même statut → 400 `champs.statut`. Colis livré → 409. Mise à jour conditionnée sur le statut lu : une requête concurrente qui l'a déjà changé → 409. Même 404 que ci-dessus.
  - `POST /transitaire/colis/:id/report` `{ nouvelleDate, raison }` → 200 (colis) : reporte ou avance la `datePrevueCourante` et crée un `ReportDate` (ancienne date, nouvelle date, raison, auteur, horodatage) dans une transaction ; `datePrevueInitiale` ne change jamais. La nouvelle date n'étant jamais passée, `retardNotifieLe` est remis à vide. Raison absente ou vide (après `trim`, 500 caractères au plus) → 400 `champs.raison` ; date invalide, antérieure au jour UTC courant ou identique à la date actuelle → 400 `champs.nouvelleDate`. Colis livré → 409. Mise à jour conditionnée sur la date lue : un report concurrent → 409. Même 404 que ci-dessus.
  - `GET /transitaire/colis/:id` → 200 : le colis (même forme que la liste, avec `retard`). Colis inexistant, d'un autre transitaire ou id non UUID → même 404 « Colis introuvable. ».
  - `GET /transitaire/colis/:id/reports` → 200 : `[{ ancienneDate, nouvelleDate, raison, date, auteur: { id, nom } }]` par date croissante, tableau vide sans report (même 404).
  - `GET /transitaire/colis/:id/historique` → 200 : `[{ statut, date, auteur: { id, nom } }]` par date croissante (même 404). La date d'un nouvel événement est rendue strictement postérieure au précédent (écrite sous le verrou de ligne du colis), pour un tri sûr même à la milliseconde près.
- `rattachement` (`apps/api/src/rattachement/`, espace client) : lier un colis à un client par code, compter les colis par téléphone (ADR 0003). Accès aux données dans `acces.ts` : le client ne lit un colis qu'à travers son lien (`ColisLien.clientId` = client du jeton).
  - `GET /client/colis/en-attente` → 200 `{ nombre }` : colis sans lien dont `telephoneClient` est le téléphone du compte (les deux sont normalisés), tous statuts, sans aucun détail.
  - `POST /client/colis/rattachement` `{ code }` → 201 (`ColisClientDto` : le colis sans `nomClient` ni `telephoneClient`, avec `entrepriseTransitaire`, champs listés un à un dans `champsColisClient`) quand le lien est créé, 200 si le colis est déjà rattaché à ce compte (idempotent). Le code est normalisé (`normaliserCodeSuivi` : espaces retirés, majuscules) puis validé (`schemaRattachement`) ; un format invalide → 400 et ne consomme pas d'essai. Code inconnu ou colis rattaché à un autre compte → même 404 `{ message: "Code invalide ou déjà utilisé." }`, avec le même nombre de requêtes SQL (pas d'écart de durée). Le premier compte gagne : deux rattachements simultanés sont départagés par la contrainte unique `ColisLien.colisId`, le perdant reçoit le 404 générique.
  - Blocage par compte (`rattachement/blocage.ts`, table `EchecRattachement`, même algorithme que la connexion) : la tentative est réservée de façon atomique avant la recherche du code ; 5 codes refusés consécutifs → 429 pendant 15 min, même avec un bon code ; seul un **nouveau** rattachement remet le compteur à zéro, sans effacer un blocage en cours ; un rattachement idempotent rend la tentative mais n'efface pas les échecs (sinon ressaisir son propre code relancerait sans fin la série d'essais). S'y ajoute une limite par IP : `RATTACHEMENT_LIMITE_PAR_MINUTE` requêtes par minute (10 par défaut), 429 avec `Retry-After` ; les adresses IPv6 sont regroupées par /64 (comportement par défaut de `@fastify/rate-limit` 11, fixé par un test).
- `client` (`apps/api/src/client/`, espace client) : lecture des colis rattachés au client. Accès aux données dans `acces.ts` : chaque lecture est filtrée par `lien: { is: { clientId } }` (client du jeton) ; `champsColisClient` (aussi utilisé par le rattachement) liste les champs un à un, sans `nomClient`, `telephoneClient` ni identifiant du transitaire, avec `transitaire.nomEntreprise` mis à plat en `entrepriseTransitaire`.
  - `GET /client/colis?page&parPage` → 200 `{ elements: ColisClientDto[], total, page, parPage }` (`schemaListeColisClient` : pagination seule, mêmes bornes que la liste transitaire), du dernier rattaché au premier (`ColisLien.rattacheLe` desc, puis id desc), avec `retard`.
  - `GET /client/colis/:id` → 200 : `ColisClientDto`. Colis inexistant, non rattaché, rattaché à un autre client ou id non UUID → même 404 « Colis introuvable. ».
  - `GET /client/colis/:id/historique` → 200 : `[{ statut, date }]` par date croissante, sans auteur (même 404).
  - `GET /client/colis/:id/reports` → 200 : `[{ ancienneDate, nouvelleDate, raison, date }]` par date croissante, sans auteur (même 404).
- Les espaces reçoivent `{ prisma, config }` et les transmettent à leurs routes.
- `notifications` : enregistrement des jetons push, envoi via Expo Push.
- `retards` : tâche planifiée (toutes les 15 min) qui détecte les nouveaux retards et notifie une seule fois.
- `positions` : worker AISstream, stockage de la dernière position, lecture par l'API. Interface isolée pour changer de fournisseur.
- `shared` (package) : statuts et libellés français (`LIBELLES_STATUT`, `LIBELLES_MODE`, `statutSuivant`), schémas zod, types (dont `UtilisateurPublic`, `ReponseAuth`, `ReponseErreurApi`, et les réponses colis `ColisDto`, `PageColis`, `EvenementStatut`, `ReportDateDto`) et `erreursParChamp` (même regroupement des erreurs zod par champ côté API et côté formulaires).

### App web (`apps/web`)
- **Appels API** (`src/api/client.ts`) : URL relatives, en-tête `X-Client: web`, `credentials: 'include'` ; toute erreur devient une `ErreurApi { statut, message, champs }` (statut 0 = serveur injoignable). En dev, le serveur Vite relaie `/auth`, `/transitaire` et `/client` vers l'API (`localhost:3000`) : le web et l'API sont de **même origine**, le cookie httpOnly du renouvellement fonctionne sans CORS. En production, servir le web et l'API sous le même domaine (Caddy) ; une API sur un autre sous-domaine demanderait CORS avec `credentials` (non configuré).
- **Session** (`src/session/`) : le jeton d'accès reste **en mémoire** (jamais dans `localStorage`) ; au chargement, la session est restaurée par `POST /auth/renouvellement` (cookie). Un 401 sur une route protégée déclenche un renouvellement puis rejoue la requête une fois. Les renouvellements sont **sérialisés** : une promesse partagée dans l'onglet et `navigator.locks` entre onglets (sinon l'API verrait un rejeu et révoquerait toutes les sessions). La déconnexion attend la fin d'un renouvellement en cours et passe sous le même verrou. Si le serveur ne la confirme pas (réseau, 429), un marqueur non secret (`localStorage`) force la prochaine restauration à terminer la déconnexion au lieu de rouvrir la session (poste partagé). Un compte CLIENT est refusé (« Cet espace est réservé aux transitaires. ») et sa session est aussitôt fermée.
- **Routes** : `/connexion` et `/inscription` (publiques, `StandaloneLayout`) ; le reste passe par `RouteProtegee`, qui attend la restauration puis renvoie vers `/connexion?retour=<page>`. `retour` n'accepte que des chemins internes (pas de redirection vers un autre site).
- **Colis** (`src/pages/ColisListePage.tsx`, `ColisDetailPage.tsx`, `src/api/colis.ts`) : `/colis` liste les colis avec pagination serveur ; filtres (statut, mode) et recherche (anti-rebond 300 ms) sont gardés dans l'URL, si bien que le retour depuis le détail les conserve. Un colis en retard a sa ligne surlignée (`--warning-color-light`) et un badge « En retard de N j ». `/colis/:id` affiche le colis, l'historique des statuts et celui des reports ; « Passer à : <suivant> » envoie le statut suivant, « Changer le statut… » demande une confirmation pour un saut ou un retour (et la redemande si l'API répond 409 `champs.confirmation`), « Reporter la date » ouvre un dialogue (date, raison obligatoire). Un colis livré n'a plus d'action. Chaque vue gère chargement (`aria-busy`), erreur avec « Réessayer » et liste vide.
- **Formulaires** : validés d'abord avec les schémas zod de shared ; les `champs` de l'API s'affichent sous les champs, un numéro déjà utilisé (409) sous « Téléphone », le reste dans un bandeau d'alerte.

## Modèle de données
```mermaid
erDiagram
  USER ||--o{ COLIS : "crée (transitaire)"
  USER ||--o| COLIS_LIEN : "rattache (client)"
  COLIS ||--o| COLIS_LIEN : ""
  COLIS ||--o{ EVENEMENT_STATUT : ""
  COLIS ||--o{ REPORT_DATE : ""
  USER ||--o{ JETON_PUSH : ""
  USER ||--o{ REFRESH_TOKEN : ""
  COLIS }o--o| POSITION_NAVIRE : "via mmsi"
```
Entités principales :
- **User** : id, rôle (CLIENT | TRANSITAIRE), nom, téléphone (unique, format international), mot de passe haché, nom d'entreprise (transitaire).
- **Colis** : id, code de suivi (unique), transitaire, nom client, téléphone client, mode (AERIEN | MARITIME), identifiant du navire (maritime : MMSI, IMO ou nom, texte libre) ou numéro de vol (aérien) ; la carte n'est proposée que si l'identifiant est un MMSI valide à 9 chiffres, date prévue initiale (figée), date prévue courante, statut courant, retardNotifieLe, livreLe.
- **EvenementStatut** : colis, statut, date, auteur.
- **ReportDate** : colis, ancienne date, nouvelle date, raison, date, auteur.
- **ColisLien** : colis (unique), client, date de rattachement.
- **JetonPush** : utilisateur, jeton Expo, plateforme.
- **RefreshToken** : utilisateur, empreinte, expiration, révocation.
- **EchecConnexion** : téléphone normalisé, nombre d'échecs consécutifs, blocage jusqu'à, dernier échec.
- **EchecRattachement** : client (clé, supprimé avec le compte), nombre de codes refusés consécutifs, blocage jusqu'à, dernier échec.
- **PositionNavire** : mmsi, latitude, longitude, vitesse, cap, date du message.

Invariants :
- La date prévue initiale ne change jamais ; tout changement de la date courante crée un ReportDate avec raison.
- Un colis a au plus un client rattaché ; un colis « Livré » n'est plus modifiable.
- Le téléphone est normalisé avant stockage et comparaison.
- Un transitaire n'accède qu'aux colis dont il est propriétaire ; un client qu'aux colis qu'il a rattachés.

## Flux critiques
**Rattachement (ADR 0003)** : le client saisit un code → l'API cherche le colis (essais limités) → si le colis n'a pas encore de client, crée le lien et renvoie le colis ; sinon répond « code invalide ou déjà utilisé » (même message qu'un code inconnu, pour ne rien révéler).

**Changement de statut / report** : le transitaire appelle l'API → transaction (mise à jour du colis + événement) → envoi push au client rattaché, hors transaction. Un échec d'envoi n'annule jamais le changement ; il est journalisé.

**Détection des retards** : toutes les 15 minutes, sélectionner les colis non livrés dont la date courante est dépassée et `retardNotifieLe` est vide → notifier → renseigner `retardNotifieLe`. Un report de date vers le futur remet `retardNotifieLe` à vide.

**Position maritime** : le worker ouvre une connexion AISstream avec la liste des MMSI des colis maritimes actifs (rafraîchie quand la liste change), enregistre la dernière position par MMSI. L'API renvoie la position avec son horodatage ; si elle est absente ou trop ancienne, le client affiche « Position indisponible ». Reconnexion automatique avec attente progressive.

**Réseau faible (mobile)** : la liste et le détail sont mis en cache localement après chaque réponse réussie ; hors connexion, affichage du cache avec l'heure de dernière mise à jour, sans actions d'écriture.
- Cache AsyncStorage (`apps/mobile/src/cache/cacheColis.ts`), propre au compte : clés `colis-follow.cache.<idCompte>.liste` (liste chargée cumulée et total) et `….colis.<idColis>` (colis, historique, reports), chaque entrée avec son heure d'enregistrement. Il ne contient que la réponse client (ni nom ni téléphone du destinataire).
- « Hors connexion » : `expo-network` signale l'absence de réseau ou d'Internet, ou la dernière requête a échoué faute de joindre le serveur (`ErreurApi.estInjoignable`), ou la session n'a pas pu être vérifiée au démarrage. Bandeau « Hors connexion · Données peut-être périmées » avec l'heure ; saisie du code de suivi désactivée ; « Voir plus » masqué.
- Ouverture sans réseau : le dernier compte connecté (profil public) est gardé dans SecureStore (`colis-follow.utilisateur`) ; la session reste `injoignable` (non vérifiée) mais l'accueil et le détail s'ouvrent en lecture seule sur le cache de ce compte. Toute fermeture de session (déconnexion, session perdue, compte refusé) efface le compte gardé et tout le cache.

## Sécurité
- Authentification : ADR 0006. Chaque route vérifie le rôle puis la propriété de la ressource (autorisation par objet).
- Isolation : toute requête de colis est filtrée par transitaire ou par lien client dans la couche d'accès aux données, pas seulement dans les routes.
- Codes de suivi générés avec un générateur cryptographique, alphabet sans caractères ambigus, ≥ 8 caractères.
- Limitation de débit sur la connexion, l'inscription et la saisie de code.
- Réponses d'erreur génériques (pas de fuite sur l'existence d'un numéro ou d'un code).
- Secrets (clé AISstream, clés JWT) uniquement en variables d'environnement ; `.env.example` sans valeurs.
- Données personnelles minimales : nom et téléphone. Seul le n° MMSI est envoyé à AISstream.
- Web et API servis sous la même origine (proxy Vite en dev, Caddy en production) : aucun CORS ouvert. Si l'API passe un jour sur une autre origine, CORS limité à l'origine de l'app web, avec `credentials`. HTTPS obligatoire.

## Stratégie de tests
- **Unitaires** (Vitest) : règles métier (retard, report de date, chaîne de statuts, normalisation du téléphone, génération du code).
- **Intégration API** (Vitest + `fastify.inject` + PostgreSQL de test) : chaque critère d'acceptation du PRD ; **tests d'isolation** obligatoires (un transitaire / un client ne voit jamais les données d'un autre).
- **Worker AIS** : testé avec une source simulée ; aucun appel réel en test.
- **Web** : composants clés (Vitest + Testing Library).
- **E2E** (Playwright, `apps/e2e`, `pnpm e2e`) : parcours transitaire inscription → création → statut suivant → report → retard, dans Chromium. Playwright lance l'API (port 3100) et le web (port 5174, proxy vers cette API via `API_PROXY_CIBLE`) sur une base dédiée `colis_follow_e2e_test` (`DATABASE_URL_E2E`, déduite par défaut de `DATABASE_URL_TEST`), créée au besoin, vidée et migrée à chaque exécution. Le retard est simulé en reculant les dates du colis directement en base : l'API refuse les dates passées et calcule le retard avec l'horloge réelle.
- **Mobile** : tests de composants et de la logique de cache ; vérification manuelle sur appareil pour les notifications push.
- **CI** (`.github/workflows/ci.yml`) : à chaque PR et à chaque push sur `main`, installation (`--frozen-lockfile`), lint, typecheck, tests (service PostgreSQL 17, base `colis_follow_test` sur `127.0.0.1`) et build ; un job `e2e` parallèle lance Playwright sur sa propre base (rapport et traces en artefact en cas d'échec). Une étape en échec marque la PR en échec (contrôle rouge) ; sans protection de branche (dépôt privé, offre gratuite), la fusion n'est pas bloquée techniquement : ne jamais fusionner une PR rouge. Actions épinglées par SHA de commit.

## Déploiement et environnements
- **dev** : Docker Compose local (PostgreSQL), API et web en mode développement, mobile via Expo Go ou client de développement.
- **staging** : même composition que la production sur le VPS (ou un second conteneur), données factices.
- **prod** : VPS, Docker Compose (API, PostgreSQL, Caddy en HTTPS), sauvegarde quotidienne de la base conservée hors du serveur, journaux de l'API.
- **CI/CD** : GitHub Actions (tests, build), déploiement validé par l'humain (règle d'or n° 9).
- **Mobile** : builds EAS ; mises à jour de l'API compatibles avec les anciennes versions de l'app.
