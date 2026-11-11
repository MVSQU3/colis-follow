# ADR 0007 — Interface : kits UI pinpan-studio (React Native Paper et MUI, Material 3)

- **Statut** : Acceptée
- **Date** : 2026-11-11

## Contexte

L'utilisateur impose deux kits d'interface de `pinpan-studio` : `ui-kit-react-native` pour le mobile et `ui-kit-react` pour le web. Ce sont des applications de démonstration (catalogue de composants, thème Material 3 en 41 palettes clair/sombre), pas des paquets npm publiés. Ils partagent la même identité visuelle (polices Inter, Outfit, Space Mono). Le kit mobile repose sur Expo 58, Expo Router, React Native Paper 5, zustand et AsyncStorage ; le kit web sur MUI 6 (Emotion), React Router 7 et Leaflet (composants de carte). Aucun des deux dépôts ne déclare de licence.

## Options envisagées

1. **Copier le thème et les composants utiles du kit dans chaque app** — + identité visuelle cohérente, aucune dépendance externe, composants de carte déjà présents (utiles à la carte du navire, M4) / − code copié à maintenir, ne reçoit pas automatiquement les évolutions du kit.
2. **Garder les kits comme sous-modules git et les importer** — + mises à jour faciles / − ce ne sont pas des bibliothèques (applications avec routes et pages de démonstration), couplage fort, builds plus lourds.
3. **Ignorer les kits (composants maison)** — + liberté totale / − contredit la demande de l'utilisateur, plus de travail pour la semaine.

## Décision

Option 1. On copie dans `apps/web/src` et `apps/mobile/src` uniquement ce dont on a besoin (thème, jetons, layout, composants de formulaire, liste, retour d'erreur, carte), sans les pages de démonstration, galeries ni données factices. Les écrans de colis-follow utilisent exclusivement les composants et les jetons du kit : aucune couleur en dur.

## Conséquences

- Positives : cohérence entre web et mobile, mode clair/sombre et palettes déjà gérés, composants accessibles (cibles tactiles de 48 dp côté mobile), composants de carte réutilisables pour M4.
- Négatives / risques : le code copié diverge du kit avec le temps ; les kits n'ont pas de licence, il faut donc que l'utilisateur confirme qu'il a le droit de les réutiliser ; le web passe à MUI et Emotion, le mobile à React Native Paper (poids du bundle à surveiller). Le kit mobile utilise Expo Router : `apps/mobile` doit migrer de l'entrée `App.tsx` vers `src/app/`.
- Garde-fous : le garde-fou du kit mobile contre les couleurs en dur (test) est repris ; règle dans CLAUDE.md ; la liste des fichiers copiés et leur commit source sont notés dans `docs/ui-kits.md` pour pouvoir resynchroniser plus tard.
