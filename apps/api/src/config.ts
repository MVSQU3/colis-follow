import { z } from 'zod';

const schemaConfig = z.object({
  DATABASE_URL: z
    .string({ error: 'DATABASE_URL est obligatoire (voir apps/api/.env.example)' })
    .min(1, 'DATABASE_URL est obligatoire (voir apps/api/.env.example)'),
  JWT_SECRET: z
    .string({ error: 'JWT_SECRET est obligatoire (voir apps/api/.env.example)' })
    .min(32, 'JWT_SECRET doit contenir au moins 32 caractères'),
  /**
   * Nombre de proxys de confiance devant l'API (1 derrière Caddy) : l'IP du client est lue
   * dans X-Forwarded-For. Vide ou absent : aucun proxy, l'IP de la connexion fait foi.
   */
  TRUST_PROXY: z
    .string()
    .regex(/^\d*$/, 'TRUST_PROXY doit être un nombre de proxys (ex. 1) ou vide')
    .optional()
    .transform((v) => (v ? Number(v) : false)),
  /** Requêtes par minute et par IP sur chaque route /auth/* (10 par défaut). */
  AUTH_LIMITE_PAR_MINUTE: z
    .string()
    .regex(/^\d*$/, 'AUTH_LIMITE_PAR_MINUTE doit être un entier positif')
    .optional()
    .transform((v) => (v ? Number(v) : 10))
    .refine((n) => n > 0, 'AUTH_LIMITE_PAR_MINUTE doit être un entier positif'),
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
