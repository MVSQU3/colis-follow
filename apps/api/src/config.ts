import { z } from 'zod';

const schemaConfig = z.object({
  DATABASE_URL: z
    .string({ error: 'DATABASE_URL est obligatoire (voir apps/api/.env.example)' })
    .min(1, 'DATABASE_URL est obligatoire (voir apps/api/.env.example)'),
});

export type Config = z.infer<typeof schemaConfig>;

/** Lit et valide la configuration de l'API depuis l'environnement. */
export function lireConfig(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): Config {
  const resultat = schemaConfig.safeParse(env);
  if (!resultat.success) {
    const details = resultat.error.issues.map((i) => i.message).join(' ; ');
    throw new Error(`Configuration invalide : ${details}`);
  }
  return resultat.data;
}
