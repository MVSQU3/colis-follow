# ADR 0006 — Authentification : téléphone + mot de passe, jeton court + refresh

- **Statut** : Acceptée
- **Date** : 2026-11-11

## Contexte
Connexion par téléphone et mot de passe (choix de l'utilisateur), web et mobile, pas de SMS en v1.

## Options envisagées
1. **Jeton d'accès JWT court (15 min) + refresh token rotatif stocké haché en base** — + sessions révocables, mobile sans reconnexion fréquente / − un peu plus de code.
2. **Session par cookie côté serveur** — + simple, révocable / − moins pratique pour l'app mobile.
3. **JWT long sans refresh** — + très simple / − non révocable, dangereux si volé.

## Décision
Option 1. Mots de passe hachés avec argon2id. Web : refresh token dans un cookie httpOnly ; mobile : refresh token dans le stockage sécurisé (SecureStore). Limite de tentatives (5 échecs → blocage temporaire).

## Conséquences
- Positives : déconnexion et révocation possibles, bon usage mobile.
- Négatives / risques : pas de réinitialisation de mot de passe par SMS en v1 (réinitialisation manuelle par l'administrateur).
- Garde-fous : tests d'isolation par rôle sur chaque route ; secrets uniquement en variables d'environnement.
