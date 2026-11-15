# Handoff — 2026-11-15 14:30

**Objectif en cours** : #37 — Parcours client de bout en bout · Branche : `feat/37-parcours-client` (PR #48 ouverte, CI verte, **non fusionnée** : attend la démo)

## Fait
- Test d'intégration du parcours client, liste de vérification `docs/demo/M2.md` (commits `96676ce` → `42c23fd`). API 271/271, lint/typecheck/build verts.
- Démo préparée (cette session, rien de commité) : migration `20261113080000_echec_rattachement` appliquée en dev (`db:deploy`, validée par l'utilisateur) ; `JWT_SECRET` corrigé dans `apps/api/.env` et `apps/mobile/.env` créé (`EXPO_PUBLIC_API_URL=http://192.168.169.36:3000`) par l'utilisateur ; inscription mobile OK ; comptes transitaire et client créés.
- Colis de démo : n° 1 `JVZBKKZ5ZC`, n° 2 `A3VAPYJ4KQ`. Retard simulé sur le n° 2 (validé, commité en base de dev) : initiale 10/11, courante 12/11, `ReportDate` « Escale prolongée (démo) ».

## Reste à faire (dans l'ordre)
1. L'utilisateur déroule les étapes 2 à 14 de `docs/demo/M2.md` (étape 1 : capture M2-01 si pas encore faite), dépose les captures dans `docs/demo/captures/`, donne son bilan, le modèle du téléphone et la version d'Expo Go.
2. Remplir l'en-tête et le bilan de `docs/demo/M2.md`, cocher le critère 2 de #37 dans `docs/ROADMAP.md`, mettre à jour `ETAT-PROJET.md`, commiter (avec `CLAUDE.md`, `ETAT-PROJET.md` déjà indexés), pousser, attendre la CI, fusionner la PR #48 (squash), fermer M2.
3. Démarrer M3 (notifications push) : détail des issues dans la roadmap.

## Décisions prises (et pourquoi)
- Démo faite maintenant plutôt que fusion sans démo (choix de l'utilisateur) : seul moyen de vérifier l'app sur un vrai téléphone. → ADR : non.

## Pièges / hypothèses écartées
- Claude ne peut ni lire ni écrire les `.env` (hook du plugin + règle de refus) : faire faire les modifications à l'utilisateur.
- Erreur « Une erreur est survenue » à l'inscription mobile = `apps/mobile/.env` absent (aucune requête dans les logs API). Après création, relancer Expo avec `-c` (variables `EXPO_PUBLIC_*` intégrées au build).
- Réseau : PC connecté au partage de connexion du téléphone (Galaxy S10e, profil Privé). Le mode avion coupe aussi le réseau du PC ; au retour, réactiver le partage et vérifier que l'IP est toujours `192.168.169.36` (sinon mettre à jour `apps/mobile/.env` et relancer Expo `-c`).
- Ports : un ancien Vite de ce projet occupe 5173 (PID 20072, l'utilisateur ne veut pas qu'on y touche) → web sur **5174**. Deux processus sur 3000 (PID 4556 et 4908) : l'API répond, n'en garder qu'un en cas de comportement bizarre.
- Les tâches de fond (API, web) lancées par Claude sont marquées arrêtées à la fin de la session alors que les processus tournent encore : tester avec `curl` avant de relancer (sinon port 3000 pris).
- Expo se lance dans le terminal de l'utilisateur (QR code visible) : `pnpm --filter @colis-follow/mobile start`.
- Rappels : port 5434 partagé avec `woyo-1-db-1` (arrêté) ; jamais de tests d'intégration en parallèle ; SQL de démo testé d'abord dans une transaction annulée sur `colis_follow`.

## Prochaine action exacte
Après la démo et le dépôt des captures : `/projet:feature 37` (reprise à l'étape 7 : bilan dans `docs/demo/M2.md`, commit, fusion de la PR #48).
