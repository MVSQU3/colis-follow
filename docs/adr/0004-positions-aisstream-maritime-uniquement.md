# ADR 0004 — Positions : AISstream pour le maritime, aérien après le MVP

- **Statut** : Acceptée
- **Date** : 2026-11-11

## Contexte
Le client veut voir la position du navire ou de l'avion. Sources vérifiées : AISstream (gratuit, WebSocket, filtre par MMSI, en bêta sans garantie ni SLA, connexion depuis un navigateur non prévue) ; OpenSky (gratuit, positions brutes sans lien direct avec un n° de vol, quotas, usage commercial soumis à accord) ; AviationStack (recherche par n° de vol, environ 100 requêtes par mois en gratuit).

## Options envisagées
1. **Maritime AISstream, aérien après le MVP** — + tient dans la semaine, gratuit / − pas de carte pour l'aérien en v1.
2. **AISstream + OpenSky** — + deux cartes gratuites / − conversion vol → avion fragile, quotas, accord commercial requis.
3. **Services payants pour les deux** — + fiable / − coût mensuel dès le début.

## Décision
Maritime uniquement en v1 : un worker côté API garde une connexion AISstream filtrée sur les MMSI des colis maritimes actifs et stocke la dernière position. Les clients lisent la position via l'API, jamais directement depuis AISstream. Le champ n° de vol est conservé pour l'aérien (carte ultérieure).

## Conséquences
- Positives : gratuit, la clé API reste côté serveur.
- Négatives / risques : service en bêta, sans SLA ; couverture AIS faible en plein océan (position parfois ancienne) ; pas de carte aérienne au MVP.
- Évolution envisagée (décision du 2026-11-11) : le worker AISstream pourra être réécrit en Go plus tard si la charge ou le coût l'exige. Le MVP reste en TypeScript ; le worker communique avec le reste de l'API uniquement via la base (table des positions), ce qui rend ce remplacement possible sans toucher aux routes.
- Garde-fous : afficher l'heure de la dernière position ; dégradation propre (« Position indisponible ») ; accès aux positions isolé dans un module pour pouvoir changer de fournisseur.
