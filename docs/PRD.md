# PRD — colis-follow

Version : 0.1 · Date : 2026-11-11 · Statut : brouillon

## 1. Problème et objectifs
Pour un colis envoyé de Chine vers l'Afrique de l'Ouest (aérien ou maritime), le client n'a aucune visibilité hors des messages WhatsApp du transitaire, et aucune garantie que les délais annoncés seront tenus.

Objectifs : fournir un suivi par étapes, rendre les retards visibles, et afficher la position du navire ou de l'avion.
Succès : au moins **10 transitaires** et plus de **30 clients** actifs. Délai de réalisation du MVP : **1 semaine**.

## 2. Utilisateurs et rôles
| Rôle | Description | Peut… | Ne peut pas… |
|---|---|---|---|
| Client | Particulier ou commerçant importateur, app mobile (Android + iOS) | S'inscrire, voir ses colis, ajouter un colis par code, voir l'historique, la carte et les retards, recevoir des notifications push | Modifier un colis ou voir ceux d'autrui |
| Transitaire | Entreprise de transit, app web, un seul compte par transitaire | S'inscrire, créer des colis, changer le statut, reporter la date prévue (avec raison), saisir le n° navire/vol | Voir les colis d'un autre transitaire ; modifier la date initiale |

## 3. Hors périmètre (v1)
- Paiement en ligne et tout montant en FCFA (aucun montant affiché)
- Plusieurs employés par transitaire (un compte = un transitaire)
- Notifications WhatsApp ou SMS
- Suivi public sans compte
- Photos, poids et volume du colis
- Mode hors-ligne complet (seulement un cache en lecture seule)
- Intégration aux API des compagnies de transport, dédouanement
- Langues autres que le français

## 4. User stories

### US-01 — Inscription et connexion · Priorité : Must
En tant que client ou transitaire, je veux créer un compte et me connecter avec mon téléphone et un mot de passe afin d'accéder à mes colis.

**Critères d'acceptation**
- [ ] Étant donné un numéro non utilisé, quand je m'inscris (nom, téléphone, mot de passe, rôle), alors mon compte est créé et je suis connecté.
- [ ] Cas d'erreur : un numéro déjà utilisé est refusé avec un message clair.
- [ ] Cas d'erreur : un mot de passe de moins de 8 caractères ou un numéro invalide est refusé.
- [ ] Cas d'erreur : un mauvais mot de passe affiche une erreur générique (sans dire si le numéro existe) et bloque temporairement après 5 échecs consécutifs.
- [ ] Cas limite : « 07 12 34 56 78 » et « +225 0712345678 » sont reconnus comme le même numéro (format international normalisé).
- [ ] Un client ne peut pas accéder à l'espace transitaire, et inversement.

### US-02 — Créer un colis · Priorité : Must
En tant que transitaire, je veux créer un colis afin que mon client puisse le suivre.

**Critères d'acceptation**
- [ ] Étant donné des champs valides (nom du client, téléphone du client, mode aérien/maritime, n° navire ou vol, date prévue), quand je valide, alors le colis est créé avec un code de suivi unique et le statut « Reçu en Chine ».
- [ ] La date prévue saisie devient la **date initiale** (figée) et la date prévue courante.
- [ ] Cas d'erreur : un champ obligatoire manquant ou une date prévue dans le passé est refusé.
- [ ] Cas limite : le n° navire/vol est modifiable plus tard (il peut être inconnu à la création).

### US-03 — Mettre à jour le statut · Priorité : Must
En tant que transitaire, je veux faire avancer le statut d'un colis afin de tenir mon client informé.

**Critères d'acceptation**
- [ ] Chaîne de statuts : Reçu en Chine → Expédié → En transit → Arrivé au port/aéroport → Dédouané → Prêt à retirer → Livré.
- [ ] Chaque changement est horodaté et enregistré dans l'historique.
- [ ] Cas d'erreur : sauter ou revenir en arrière demande une confirmation explicite ; un colis « Livré » n'est plus modifiable.
- [ ] Un transitaire ne peut modifier que ses propres colis.

### US-04 — Reporter la date prévue · Priorité : Must
En tant que transitaire, je veux reporter la date de livraison prévue en indiquant la raison afin d'être transparent.

**Critères d'acceptation**
- [ ] Un report enregistre l'ancienne date, la nouvelle, la raison (obligatoire) et l'horodatage.
- [ ] La date initiale ne change jamais.
- [ ] Cas d'erreur : un report sans raison est refusé.
- [ ] Cas limite : avancer la date (livraison plus tôt) est autorisé et enregistré de la même façon.

### US-05 — Suivre mes colis (client) · Priorité : Must
En tant que client, je veux voir mes colis, leur statut, leur historique et leur retard afin de savoir où j'en suis.

**Critères d'acceptation**
- [ ] La liste affiche, pour chaque colis : code, statut actuel, date prévue, et un indicateur « En retard de N jours » si le colis n'est pas livré et que la date prévue courante est dépassée.
- [ ] Le détail affiche l'historique des statuts et des reports, et le retard cumulé par rapport à la date initiale.
- [ ] Cas d'erreur : un client ne voit jamais le colis d'un autre.
- [ ] Cas limite : un colis livré n'affiche plus de retard.

### US-06 — Rattacher un colis à mon compte · Priorité : Must
En tant que client, je veux ajouter mes colis à mon compte avec leur code de suivi afin de les suivre (ADR 0003).

**Critères d'acceptation**
- [ ] L'app m'indique le nombre de colis enregistrés avec mon téléphone, sans en montrer le détail, et m'invite à saisir leurs codes.
- [ ] Quand je saisis un code valide, le colis apparaît dans mon compte.
- [ ] Cas d'erreur : un code inconnu ou déjà rattaché à un autre compte affiche le même message générique.
- [ ] Cas d'erreur : trop d'essais de code consécutifs bloquent temporairement la saisie.
- [ ] Cas limite : un colis déjà rattaché à un autre compte ne peut pas être ajouté par un tiers.

### US-07 — Notifications push · Priorité : Must
En tant que client, je veux être notifié quand mon colis change de statut ou prend du retard.

**Critères d'acceptation**
- [ ] Un changement de statut envoie une notification push au client concerné.
- [ ] Un report de date envoie une notification avec la nouvelle date.
- [ ] Une notification de retard est envoyée une seule fois au passage en retard, pas à chaque vérification.
- [ ] Cas d'erreur : si le client a refusé les notifications ou n'a pas d'appareil enregistré, rien n'est envoyé et le changement de statut reste enregistré.

### US-08 — Position du navire sur une carte · Priorité : Should
En tant que client, je veux voir la position du navire de mon colis maritime sur une carte (ADR 0004). L'aérien est repoussé après le MVP.

**Critères d'acceptation**
- [ ] Un colis maritime avec un MMSI valide et statut « En transit » affiche la position et l'heure de la dernière mise à jour sur une carte.
- [ ] Un colis aérien n'affiche pas de carte en v1 (le suivi par statuts fonctionne normalement).
- [ ] Cas d'erreur : si le service de suivi est indisponible, ou le numéro introuvable, l'app affiche « Position indisponible » et le reste du suivi continue de fonctionner.
- [ ] Cas limite : sans n° navire/vol, la carte n'est pas proposée.
- [ ] Le transitaire est averti si le n° saisi est introuvable dans la source de suivi.

### US-09 — Espace transitaire : liste et recherche · Priorité : Must
En tant que transitaire, je veux lister et rechercher mes colis afin de les gérer vite.

**Critères d'acceptation**
- [ ] La liste est filtrable par statut et par mode, et recherchable par nom, téléphone ou code.
- [ ] Les colis en retard sont mis en évidence.
- [ ] Je ne vois que mes colis.

### US-10 — Consultation avec réseau faible · Priorité : Should
En tant que client, je veux consulter mes derniers colis sans connexion.

**Critères d'acceptation**
- [ ] Sans réseau, l'app affiche les dernières données connues avec l'heure de dernière mise à jour.
- [ ] Un message indique clairement que les données peuvent être périmées.
- [ ] Aucune action d'écriture n'est proposée hors-ligne.

## 5. Règles métier
- RG-01 : la **date initiale** est figée à la création ; seule la date prévue courante peut être reportée, avec raison et historique.
- RG-02 : un colis est **en retard** si son statut n'est pas « Livré » et que la date prévue courante est dépassée. Le retard cumulé se mesure par rapport à la date initiale.
- RG-03 : le code de suivi est unique et non devinable.
- RG-04 : un transitaire n'accède qu'à ses colis ; un client n'accède qu'aux colis rattachés à son compte.
- RG-05 : le téléphone est normalisé au format international avant tout rapprochement ou stockage.
- RG-06 : une même date est affichée dans le fuseau de l'utilisateur ; l'interface est en français.

## 6. Exigences non fonctionnelles
- **Réseau faible** : listes légères, cache local en lecture seule côté mobile.
- **Sécurité** : mots de passe hachés, limitation des tentatives de connexion, isolation stricte des données entre transitaires et entre clients, aucun secret dans le code.
- **Données personnelles** : seuls nom et téléphone sont collectés ; aucun partage avec des tiers hors notifications push et service de suivi (qui ne reçoit que le n° navire/vol).
- **Devise** : aucun montant en v1 (FCFA envisagé plus tard).
- **Langue** : français uniquement.
- **Technologie** : JavaScript côté back et côté front ; mobile Android et iOS avec une seule base de code.
- **Délai** : MVP en 1 semaine.

## 7. Questions ouvertes
- ~~Rattachement par téléphone~~ : tranché, code de suivi requis (ADR 0003).
- ~~Source des positions~~ : tranché, AISstream pour le maritime, aérien après le MVP (ADR 0004).
- **Inscription libre des transitaires** : sans validation, de faux transitaires peuvent se créer. Un faux transitaire ne voit que les colis qu'il crée lui-même, ce qui limite l'impact ; à surveiller.
- On ignore encore si les transitaires ont le **MMSI** (9 chiffres) du navire. En v1, le champ navire accepte du texte libre (MMSI, IMO ou nom) ; la carte ne s'affiche que si c'est un MMSI à 9 chiffres. À valider avec de vrais transitaires.
- Quelle destination (ville/pays) afficher pour un colis ? Non saisie en v1.
