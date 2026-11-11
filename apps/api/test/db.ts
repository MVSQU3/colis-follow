import { prisma } from '../src/db/client.js';

/**
 * Vide toutes les tables métier de la base de test (hors historique des migrations).
 * SQL brut justifié : TRUNCATE … CASCADE n'existe pas dans l'API Prisma, et la liste
 * des tables vient du catalogue PostgreSQL (aucune entrée utilisateur).
 */
export async function reinitialiserBase(): Promise<void> {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const liste = tables.map((t) => `"public"."${t.tablename.replace(/"/g, '""')}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${liste} RESTART IDENTITY CASCADE`);
}
