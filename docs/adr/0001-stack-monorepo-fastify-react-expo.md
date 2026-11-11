# ADR 0001 — Stack : monorepo Fastify + React (Vite) + Expo

- **Statut** : Acceptée
- **Date** : 2026-11-11

## Contexte
MVP en 1 semaine, JavaScript/TypeScript côté back et front, deux clients (web transitaire, mobile client Android + iOS).

## Options envisagées
1. **Fastify + React (Vite) + Expo, monorepo pnpm** — + rapide à mettre en place, types et schémas de validation partagés, notifications push intégrées à Expo / − Fastify demande de choisir soi-même ses briques (auth, validation).
2. **NestJS + Next.js + Expo** — + structure stricte, rendu serveur / − plus lourd à configurer, le rendu serveur ne sert pas ici (pas de référencement).
3. **Express + React (Vite) + Expo** — + très connu / − moins rapide, pas de validation native.

## Décision
Monorepo pnpm : `apps/api` (Fastify, TypeScript), `apps/web` (React + Vite), `apps/mobile` (Expo), `packages/shared` (types, schémas zod, statuts).

## Conséquences
- Positives : une seule langue, schémas partagés entre API et clients, déploiement simple.
- Négatives / risques : Expo impose ses versions de React Native ; l'équipe doit assembler elle-même auth, validation, limitation de débit.
- Garde-fous : TypeScript strict ; toute entrée API validée par un schéma zod de `packages/shared`.
