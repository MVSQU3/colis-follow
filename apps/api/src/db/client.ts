import { PrismaPg } from '@prisma/adapter-pg';
import { lireConfig } from '../config.js';
import { PrismaClient } from '../generated/prisma/client.js';

const { DATABASE_URL } = lireConfig();

/** Client Prisma unique de l'API : toutes les requêtes passent par cette instance. */
export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: DATABASE_URL }),
});

export async function fermerPrisma(): Promise<void> {
  await prisma.$disconnect();
}
