# ADR 0003 — Rattachement des colis aux clients par code de suivi

- **Statut** : Acceptée
- **Date** : 2026-11-11

## Contexte
Le client s'inscrit seul ; le transitaire crée le colis avec le nom et le téléphone du client. Sans vérification du numéro (pas de SMS en v1), un rattachement automatique par téléphone permettrait de voir les colis d'un tiers en s'inscrivant avec son numéro.

## Options envisagées
1. **Téléphone + code de suivi requis** — + sécurisé, sans coût SMS / − une saisie de code pour le client.
2. **Rattachement automatique par téléphone** — + fluide / − usurpation possible.
3. **Automatique + vérification SMS/WhatsApp** — + fluide et sûr / − coût, fiabilité des SMS, travail en plus.

## Décision
Un colis n'est visible d'un client qu'après saisie de son **code de suivi**. À l'inscription ou à l'ouverture de l'app, on indique seulement le nombre de colis enregistrés avec son téléphone (sans détail) et on l'invite à saisir les codes. Le code est aléatoire (≥ 40 bits) et les essais sont limités.

## Conséquences
- Positives : aucune fuite de colis entre clients, aucun coût SMS.
- Négatives / risques : friction à l'ajout ; un code partagé permet à son détenteur de rattacher le colis (le premier compte gagne, un colis n'a qu'un seul compte client).
- Garde-fous : limitation des essais de code par compte et par IP ; tests d'isolation obligatoires ; vérification SMS prévue plus tard (nouvel ADR).
