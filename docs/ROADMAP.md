# Roadmap — colis-follow

| Milestone | Objectif démontrable                                                                                  | Statut  |
| --------- | ----------------------------------------------------------------------------------------------------- | ------- |
| M1        | Un transitaire s'inscrit sur le web, crée un colis, le fait avancer, reporte sa date et voit les retards | terminé |
| M2        | Un client s'inscrit sur mobile, rattache un colis avec son code et suit statuts et retards, même hors connexion | en cours |
| M3        | Le client reçoit une notification à chaque changement de statut, report ou retard                      | à venir |
| M4        | Carte du navire pour les colis maritimes, et mise en production sur le VPS                             | à venir |

Couverture du PRD : M1 = US-01 (transitaire), US-02, US-03, US-04, US-09 · M2 = US-01 (client), US-05, US-06, US-10 · M3 = US-07 · M4 = US-08. Le détail de M2 à M4 sera écrit au démarrage de chaque milestone. Interface : le web utilise `ui-kit-react` (issue #8) et le mobile utilisera `ui-kit-react-native` dès le début de M2 (passage à Expo Router, thème Paper), voir l'ADR 0007.

## M1 — Socle, authentification et gestion des colis (transitaire)

### #1 — Base PostgreSQL, Prisma et modèle initial · [tech] · statut : terminé

- **US liée** : toutes (socle)
- **Contexte** : toutes les fonctions ont besoin de la base. On pose PostgreSQL en local avec Docker Compose et le modèle de données de l'architecture.
- **Critères d'acceptation** :
  - [x] `docker compose up` démarre PostgreSQL en local ; `DATABASE_URL` documentée dans `.env.example`.
  - [x] Le schéma Prisma contient User, Colis, EvenementStatut, ReportDate, ColisLien, RefreshToken (JetonPush et PositionNavire viendront avec M3 et M4).
  - [x] Une migration initiale s'applique sur une base vide ; un client Prisma unique est exposé à l'API.
  - [x] Les tests d'intégration utilisent une base de test isolée et réinitialisée.
- **Notes techniques** : ADR 0002. Migration validée par l'humain. Téléphone unique ; code de suivi unique ; date prévue initiale séparée de la date courante.
- **Dépend de** : —

### #2 — Inscription et connexion (API) · [feature] · statut : terminé

- **US liée** : US-01
- **Contexte** : créer un compte (client ou transitaire) avec téléphone et mot de passe.
- **Critères d'acceptation** :
  - [x] Inscription valide : compte créé, jeton d'accès et de renouvellement renvoyés.
  - [x] Numéro déjà utilisé, numéro invalide, mot de passe de moins de 8 caractères : refusés avec un message clair.
  - [x] « 07 12 34 56 78 » et « +225 0712345678 » désignent le même numéro (normalisation au format international).
  - [x] Mauvais mot de passe : erreur générique, sans révéler si le numéro existe.
- **Notes techniques** : ADR 0006 ; argon2id ; schémas zod dans `packages/shared`. Un transitaire fournit aussi le nom de son entreprise.
- **Dépend de** : #1

### #3 — Renouvellement, déconnexion, blocage et contrôle des rôles · [feature] · statut : terminé

- **US liée** : US-01
- **Contexte** : sécuriser les sessions et séparer les espaces client et transitaire.
- **Critères d'acceptation** :
  - [x] Le jeton d'accès expire après 15 minutes ; le jeton de renouvellement est rotatif et stocké haché.
  - [x] La déconnexion révoque le jeton de renouvellement.
  - [x] Après 5 échecs consécutifs, la connexion est bloquée temporairement.
  - [x] Un client ne peut pas appeler une route transitaire, et inversement (403).
- **Notes techniques** : garde de rôle réutilisable par toutes les routes ; cookie httpOnly pour le web. Priorité issue de l'audit de #2 : limiter le débit de `/auth/*` (chaque hachage argon2 coûte ~19 Mio de mémoire) ; purger les jetons de renouvellement expirés.
- **Dépend de** : #2
- **Livré** : limite de débit par IP sur `/auth/*` incluse. Reste à faire (avant la production) : purge des jetons de renouvellement expirés et des lignes `EchecConnexion` anciennes (tâche planifiée).

### #4 — Création de colis (API) · [feature] · statut : terminé

- **US liée** : US-02
- **Contexte** : le transitaire enregistre un colis pour un client.
- **Critères d'acceptation** :
  - [x] Avec des champs valides (nom et téléphone du client, mode, identifiant navire ou vol, date prévue), le colis est créé avec un code de suivi unique, le statut « Reçu en Chine » et un premier événement d'historique.
  - [x] La date prévue saisie devient la date initiale (figée) et la date courante.
  - [x] Champ obligatoire manquant ou date prévue dans le passé : refusé.
  - [x] L'identifiant navire ou vol peut être vide à la création et modifié plus tard (`PATCH /transitaire/colis/:id`).
- **Notes techniques** : code aléatoire cryptographique, alphabet sans caractères ambigus, au moins 8 caractères ; téléphone du client normalisé ; le colis appartient au transitaire connecté.
- **Dépend de** : #3

### #5 — Changement de statut et historique (API) · [feature] · statut : terminé

- **US liée** : US-03
- **Contexte** : faire avancer le colis dans la chaîne de statuts.
- **Critères d'acceptation** :
  - [x] Chaque changement est horodaté et enregistré dans l'historique, avec son auteur.
  - [x] Passer au statut suivant fonctionne directement ; sauter ou revenir en arrière exige une confirmation explicite.
  - [x] Un colis « Livré » n'est plus modifiable.
  - [x] Un transitaire ne peut pas modifier le colis d'un autre (test d'isolation).
- **Notes techniques** : `estTransitionNormale` existe déjà dans `packages/shared` ; mise à jour du colis et de l'événement dans une seule transaction.
- **Dépend de** : #4

### #6 — Report de la date prévue (API) · [feature] · statut : terminé

- **US liée** : US-04
- **Contexte** : la promesse de transparence sur les délais : la date initiale ne bouge jamais, chaque report est tracé.
- **Critères d'acceptation** :
  - [x] Un report enregistre l'ancienne date, la nouvelle, la raison (obligatoire) et l'horodatage ; la date initiale reste inchangée.
  - [x] Un report sans raison est refusé.
  - [x] Avancer la date est autorisé et enregistré de la même façon.
  - [x] Un colis livré ne peut plus être reporté ; test d'isolation entre transitaires.
- **Notes techniques** : RG-01. Remettre le marqueur de notification de retard à vide quand la nouvelle date est dans le futur (utilisé en M3).
- **Dépend de** : #4

### #7 — Liste, recherche et retards (API) · [feature] · statut : terminé

- **US liée** : US-09
- **Contexte** : le transitaire retrouve vite ses colis et repère ceux en retard.
- **Critères d'acceptation** :
  - [x] La liste est filtrable par statut et par mode, et recherchable par nom, téléphone ou code de suivi.
  - [x] Chaque colis indique s'il est en retard (non livré et date courante dépassée) et le retard cumulé par rapport à la date initiale.
  - [x] Seuls les colis du transitaire connecté sont renvoyés (test d'isolation).
  - [x] Pagination pour garder des réponses légères.
- **Notes techniques** : RG-02 ; calcul du retard dans `packages/shared` pour le réutiliser côté mobile.
- **Dépend de** : #4

### #8 — Intégrer le kit UI web (`ui-kit-react`) · [tech] · statut : terminé

- **US liée** : — (socle de l'interface, ADR 0007)
- **Contexte** : l'interface web doit utiliser le kit `pinpan-studio/ui-kit-react` (MUI 6, Material 3). C'est une application modèle : on en copie seulement le nécessaire.
- **Critères d'acceptation** :
  - [x] Le thème Material 3 (palettes, mode clair/sombre, polices), le layout de navigation, les composants de formulaire et de liste, et les variables de style sont copiés dans `apps/web/src`, sans pages de démonstration ni données factices.
  - [x] `apps/web` affiche une page d'exemple avec le thème, le layout et un bouton, en clair et en sombre.
  - [x] Lint, typecheck, tests et build du web restent verts.
  - [x] `docs/ui-kits.md` liste ce qui a été copié et le commit source du kit.
- **Notes techniques** : React Router 7 et MUI 6 à installer (validation de l'ajout de dépendances) ; les composants de carte (Leaflet) ne sont copiés qu'en M4. Le kit n'a pas de licence : confirmation de l'utilisateur requise avant la copie.
- **Dépend de** : —

### #9 — Web : inscription et connexion du transitaire · [feature] · statut : terminé

- **US liée** : US-01
- **Contexte** : premier écran de l'espace transitaire.
- **Critères d'acceptation** :
  - [x] Formulaires d'inscription (nom, entreprise, téléphone, mot de passe) et de connexion, en français, avec les messages d'erreur de l'API.
  - [x] La session se renouvelle automatiquement ; la déconnexion fonctionne.
  - [x] Les pages protégées redirigent vers la connexion quand l'utilisateur n'est pas connecté.
- **Notes techniques** : composants et thème du kit (#8) ; React Router ; client API typé avec les schémas partagés.
- **Dépend de** : #3, #8

### #10 — Web : liste des colis, détail, statut et report · [feature] · statut : terminé

- **US liée** : US-09, US-03, US-04
- **Contexte** : le tableau de bord du transitaire.
- **Critères d'acceptation** :
  - [x] La liste affiche filtres, recherche et colis en retard mis en évidence.
  - [x] Le détail affiche l'historique des statuts et des reports.
  - [x] Boutons pour passer au statut suivant (avec confirmation pour un saut ou un retour) et pour reporter la date avec une raison.
  - [x] États de chargement, d'erreur et de liste vide gérés.
- **Notes techniques** : appelle les routes des issues #5, #6 et #7.
- **Dépend de** : #5, #6, #7, #9

### #11 — Web : création d'un colis · [feature] · statut : terminé

- **US liée** : US-02
- **Contexte** : le formulaire de création et l'affichage du code de suivi à communiquer au client.
- **Critères d'acceptation** :
  - [x] Formulaire (nom et téléphone du client, mode, identifiant navire ou vol, date prévue) avec validation.
  - [x] Après création, le code de suivi s'affiche avec un bouton pour le copier.
  - [x] Les erreurs de l'API s'affichent sous les champs concernés.
- **Notes techniques** : le champ navire accepte du texte libre (voir PRD, questions ouvertes).
- **Dépend de** : #4, #9

### #12 — Intégration continue GitHub Actions · [tech] · statut : terminé

- **US liée** : — (qualité)
- **Contexte** : la fusion automatique exige une CI verte.
- **Critères d'acceptation** :
  - [x] Chaque PR lance installation, lint, typecheck, tests (avec PostgreSQL) et build.
  - [x] Une PR qui casse l'un de ces contrôles est marquée en échec.
- **Notes techniques** : modèle `ci-node.yml` du plugin comme point de départ ; cache pnpm.
- **Dépend de** : #1

### #13 — Test de bout en bout du parcours transitaire · [tech] · statut : terminé

- **US liée** : US-01, US-02, US-03, US-04
- **Contexte** : prouver que le démonstrable de M1 fonctionne réellement dans un navigateur.
- **Critères d'acceptation** :
  - [x] Un test Playwright : inscription → création d'un colis → passage au statut suivant → report de date → le retard apparaît quand la date est dépassée.
  - [x] Le test tourne en CI.
- **Notes techniques** : base de test dédiée ; `pnpm e2e` à ajouter à la racine.
- **Dépend de** : #10, #11, #12

## M2 — Client mobile

Démonstrable : sur un téléphone (Expo Go), un client s'inscrit, voit qu'un colis est enregistré avec son numéro, le rattache avec son code, suit son statut, son historique et son retard, puis le consulte en mode avion.

### #29 — Rattachement d'un colis par code (API) · [feature] · statut : terminé

- **US liée** : US-06
- **Contexte** : un client ne voit un colis qu'après avoir saisi son code de suivi (ADR 0003). On lui indique seulement combien de colis portent son numéro.
- **Critères d'acceptation** :
  - [x] `GET /client/colis/en-attente` renvoie `{ nombre }` : colis non rattachés dont le téléphone du client (normalisé) est celui du compte, sans aucun détail.
  - [x] `POST /client/colis/rattachement { code }` avec un code valide et libre : lien créé, le colis est renvoyé (201). Le code est accepté sans tenir compte de la casse ni des espaces.
  - [x] Code inconnu ou déjà rattaché à un autre compte : même statut et même message générique. Code déjà rattaché au compte lui-même : réponse sans erreur (idempotent).
  - [x] Deux clients qui saisissent le même code en même temps : un seul gagne (contrainte d'unicité sur `ColisLien.colisId`), l'autre reçoit le message générique.
  - [x] Après 5 codes erronés consécutifs, la saisie est bloquée 15 minutes pour ce compte (429), même avec un bon code ; une limite de débit par IP s'ajoute.
  - [x] Un transitaire ne peut pas appeler ces routes (403).
- **Notes techniques** : schémas zod dans shared ; compteur d'échecs en base sur le modèle d'`EchecConnexion` (réservation atomique de la tentative) → migration à valider. Pas de comparaison entre le téléphone du compte et celui du colis : le code suffit (ADR 0003, flux « Rattachement » de l'architecture).
- **Dépend de** : —

### #30 — Liste et détail des colis du client (API) · [feature] · statut : terminé

- **US liée** : US-05
- **Contexte** : le client lit ses colis rattachés, jamais ceux des autres.
- **Critères d'acceptation** :
  - [x] `GET /client/colis` (paginé) renvoie les colis rattachés au client : code, statut, mode, dates prévues courante et initiale, retard (`calculerRetard`), nom de l'entreprise du transitaire.
  - [x] `GET /client/colis/:id`, `/historique` et `/reports` renvoient le détail, l'historique des statuts et les reports (avec la raison).
  - [x] Colis d'un autre client, non rattaché ou id invalide : même 404 (test d'isolation sur chaque route).
  - [x] Un colis livré n'affiche plus de retard.
- **Notes techniques** : filtre par lien client dans `acces.ts` (jamais dans la route) ; reprendre les formes `ColisDto`, `EvenementStatut` et `ReportDateDto` sans exposer les identifiants internes du transitaire.
- **Dépend de** : #29 (pour rattacher dans les tests)

### #31 — Mobile : Expo Router et kit `ui-kit-react-native` · [tech] · statut : terminé

- **US liée** : — (socle de l'interface mobile, ADR 0007)
- **Contexte** : passer de l'entrée `App.tsx` à Expo Router (`src/app/`) et copier le nécessaire du kit (Paper, Material 3).
- **Critères d'acceptation** :
  - [ ] Thème Material 3 (palettes, clair/sombre, polices Inter/Outfit/Space Mono), fournisseur Paper, composants de formulaire, de liste et de retour d'erreur copiés dans `apps/mobile/src`, sans pages de démonstration ni données factices.
  - [ ] Une page d'exemple s'affiche dans Expo Go en clair et en sombre.
  - [ ] Tests mobiles en place (jest-expo + Testing Library) avec le garde-fou du kit contre les couleurs en dur ; lint, typecheck et tests verts, en CI aussi.
  - [ ] `docs/ui-kits.md` liste les fichiers copiés et le commit source du kit mobile.
- **Notes techniques** : dépendances via `npx expo install` (ajout à valider) ; confirmation de l'utilisateur pour réutiliser le kit mobile (sans licence) ; nom et icône de l'app dans `app.json`.
- **Dépend de** : —

### #32 — Mobile : client API et session · [tech] · statut : terminé

- **US liée** : US-01
- **Contexte** : appels authentifiés depuis le mobile, sans cookie (ADR 0006).
- **Critères d'acceptation** :
  - [x] Jeton d'accès en mémoire, jeton de renouvellement dans SecureStore ; la session est restaurée à l'ouverture de l'app.
  - [x] Un 401 déclenche un renouvellement puis rejoue la requête une fois ; les renouvellements passent par une file unique (sinon l'API voit un rejeu et révoque toutes les sessions).
  - [x] Toute erreur devient une erreur typée (statut, message, champs), avec un état « serveur injoignable » distinct.
  - [x] Tests unitaires du client et de la file de renouvellement.
- **Notes techniques** : URL de l'API dans `EXPO_PUBLIC_API_URL` (`.env.example`) ; en dev sur téléphone, l'API doit écouter sur le réseau local.
- **Dépend de** : #31

### #33 — Mobile : inscription, connexion et déconnexion du client · [feature] · statut : terminé

- **US liée** : US-01
- **Contexte** : premiers écrans du client.
- **Critères d'acceptation** :
  - [x] Formulaires d'inscription (nom, téléphone, mot de passe) et de connexion, en français, avec les erreurs de l'API sous les champs (numéro déjà utilisé, mot de passe trop court, blocage après 5 échecs).
  - [x] Un compte transitaire est refusé (« Cette application est réservée aux clients. ») et sa session est fermée.
  - [x] Les écrans protégés renvoient vers la connexion ; la déconnexion révoque la session et vide SecureStore.
- **Notes techniques** : validation avec les schémas zod de shared ; cibles tactiles de 48 dp.
- **Dépend de** : #32

### #34 — Mobile : rattacher un colis avec son code · [feature] · statut : terminé

- **US liée** : US-06
- **Contexte** : l'écran d'accueil invite à saisir les codes des colis enregistrés avec le numéro du client.
- **Critères d'acceptation** :
  - [x] Après connexion, l'app affiche « N colis enregistrés avec votre numéro » (sans détail) et invite à saisir leurs codes.
  - [x] Un code valide ajoute le colis à la liste ; code inconnu ou déjà pris : le message générique de l'API.
  - [x] Blocage (429) : message avec le délai d'attente, saisie désactivée.
- **Dépend de** : #29, #33

### #35 — Mobile : liste et détail des colis · [feature] · statut : terminé

- **US liée** : US-05
- **Contexte** : le cœur de l'app client.
- **Critères d'acceptation** :
  - [x] La liste affiche pour chaque colis : code, statut, date prévue et « En retard de N jours » s'il est en retard.
  - [x] Le détail affiche l'historique des statuts et des reports (avec la raison) et le retard cumulé par rapport à la date initiale ; un colis livré n'affiche plus de retard.
  - [x] Tirer pour actualiser ; états de chargement, d'erreur (« Réessayer ») et de liste vide (invitation à saisir un code).
  - [x] Dates affichées dans le fuseau du téléphone (RG-06).
- **Dépend de** : #30, #33

### #36 — Mobile : consultation hors connexion · [feature] · statut : terminé

- **US liée** : US-10
- **Contexte** : avec un réseau faible, le client doit pouvoir revoir ses derniers colis sans connexion.
- **Critères d'acceptation** :
  - [ ] Liste et détail sont mis en cache après chaque réponse réussie ; sans réseau, l'app affiche le cache avec l'heure de dernière mise à jour.
  - [ ] Un bandeau indique que les données peuvent être périmées.
  - [ ] Aucune action d'écriture hors connexion (saisie de code désactivée).
  - [ ] Le cache est propre à chaque compte et vidé à la déconnexion.
- **Notes techniques** : AsyncStorage (déjà utilisé par le kit) ; état du réseau via `expo-network`.
- **Dépend de** : #35

### #37 — Parcours client de bout en bout · [tech] · statut : en cours (démo sur appareil à faire)

- **US liée** : US-01, US-05, US-06, US-10
- **Contexte** : prouver le démonstrable de M2.
- **Critères d'acceptation** :
  - [x] Test d'intégration API du parcours : un transitaire crée un colis → un client s'inscrit avec le même numéro → voit « 1 colis en attente » → le rattache → le voit avec son retard ; un second client ne le voit pas et ne peut pas le rattacher.
  - [ ] Démonstration sur appareil (Expo Go), mode avion compris, avec une liste de vérification et des captures d'écran dans `docs/demo/M2.md`.
- **Notes techniques** : pas d'e2e mobile automatisé en v1 (Maestro ou Detox plus tard) ; le test d'intégration tourne en CI.
- **Dépend de** : #29 à #36
