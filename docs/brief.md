# Brief — colis-follow

> 10 lignes maximum. Écrit (ou validé) par l'humain : c'est lui qui décide du QUOI.

- **Problème** : pour un colis envoyé de Chine vers l'Afrique de l'Ouest, le client n'a aucune visibilité en dehors des messages WhatsApp du transitaire, et aucune garantie que les délais annoncés seront tenus.
- **Pour qui** : les clients, particuliers et commerçants importateurs (app mobile), et les transitaires (app web).
- **Valeur** : le client suit son colis étape par étape et voit si le délai annoncé est respecté. Le transitaire met à jour les statuts à un seul endroit, au lieu d'écrire à chaque client sur WhatsApp.
- **Périmètre v1** : le transitaire crée un colis et met à jour ses statuts · le client suit ses colis sur mobile · la date annoncée est comparée à la réalité (retard visible) · fret aérien et maritime · notifications de changement de statut · position du navire ou de l'avion sur une carte.
- **Hors périmètre v1** : paiement en ligne, intégration automatique aux API des compagnies, dédouanement.
- **Contraintes** : MVP fonctionnel en **1 semaine** · JavaScript côté back et côté front · Afrique de l'Ouest, montants en **FCFA** · réseau mobile parfois faible.
- **Succès mesuré par** : au moins **10 transitaires** et plus de **30 clients** actifs.
