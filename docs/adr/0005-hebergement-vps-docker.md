# ADR 0005 — Hébergement : VPS avec Docker (offres gratuites pour la démo)

- **Statut** : Acceptée
- **Date** : 2026-11-11

## Contexte
L'utilisateur veut soit un VPS, soit une solution entièrement gratuite. L'API doit garder une connexion permanente à AISstream et lancer des vérifications de retard régulières.

## Options envisagées
1. **VPS (ex. Hetzner, quelques € par mois) + Docker Compose** — + processus toujours actif, contrôle total, coût fixe faible / − administration (HTTPS, sauvegardes, mises à jour).
2. **Offres gratuites (Render, Neon, Vercel…)** — + 0 € / − mise en veille de l'API (connexion AIS coupée, vérifications de retard manquées), limites de stockage, offres qui changent.
3. **Service géré payant (Railway, Render)** — + aucune administration / − quelques dizaines de dollars par mois.

## Décision
VPS avec Docker Compose (API, PostgreSQL, reverse proxy Caddy en HTTPS, sauvegarde quotidienne de la base). Les offres gratuites ne servent qu'à des démos sans besoin de temps réel.

Précision (2026-11-11) : Vercel ne convient pas à l'API (fonctions éphémères : pas de connexion permanente à AISstream, tâches planifiées trop limitées). Il peut en revanche héberger gratuitement l'**app web statique** (React + Vite). Dans ce cas, le web et l'API doivent partager le même domaine principal (ex. `app.exemple.com` et `api.exemple.com`) pour que le cookie du refresh token fonctionne.

## Conséquences
- Positives : processus permanent, coût faible.
- Négatives / risques : administration à notre charge ; une panne du VPS = panne du service.
- Garde-fous : sauvegardes testées, accès SSH par clé, déploiement documenté dans `docs/deploy.md` (étape /projet:ship).
