import { isIP } from 'node:net';
import { z } from 'zod';

const MOTS_CLES_PROXY = ['loopback', 'linklocal', 'uniquelocal'];

/** IP, plage CIDR (préfixe dans les bornes de la famille) ou mot-clé reconnu par Fastify. */
function estProxyValide(proxy: string): boolean {
  if (MOTS_CLES_PROXY.includes(proxy)) return true;
  const [adresse = '', prefixe, ...reste] = proxy.split('/');
  const famille = isIP(adresse);
  if (famille === 0 || reste.length > 0) return false;
  if (prefixe === undefined) return true;
  const max = famille === 4 ? 32 : 128;
  return /^\d+$/.test(prefixe) && Number(prefixe) <= max;
}

const schemaConfig = z.object({
  DATABASE_URL: z
    .string({ error: 'DATABASE_URL est obligatoire (voir apps/api/.env.example)' })
    .min(1, 'DATABASE_URL est obligatoire (voir apps/api/.env.example)'),
  JWT_SECRET: z
    .string({ error: 'JWT_SECRET est obligatoire (voir apps/api/.env.example)' })
    .min(32, 'JWT_SECRET doit contenir au moins 32 caractères'),
  /**
   * Proxys de confiance devant l'API (IP ou plages CIDR séparées par des virgules, ex. l'IP
   * de Caddy ou le sous-réseau Docker, ou les mots-clés loopback / linklocal / uniquelocal).
   * Seule une connexion venant de l'un d'eux peut fixer l'IP du client via X-Forwarded-For.
   * Vide ou absent : aucun proxy, l'IP de la connexion fait foi.
   */
  TRUST_PROXY: z
    .string()
    .optional()
    .transform((v) =>
      (v ?? '')
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean),
    )
    .refine(
      (proxys) => proxys.every(estProxyValide),
      'TRUST_PROXY doit être une liste d’IP ou de plages CIDR séparées par des virgules, ou vide',
    )
    .transform((proxys) => (proxys.length > 0 ? proxys : false)),
  /** Requêtes par minute et par IP sur chaque route /auth/* (10 par défaut). */
  AUTH_LIMITE_PAR_MINUTE: z
    .string()
    .regex(/^\d*$/, 'AUTH_LIMITE_PAR_MINUTE doit être un entier positif')
    .optional()
    .transform((v) => (v ? Number(v) : 10))
    .refine((n) => n > 0, 'AUTH_LIMITE_PAR_MINUTE doit être un entier positif'),
  /** Requêtes par minute et par IP sur POST /client/colis/rattachement (10 par défaut). */
  RATTACHEMENT_LIMITE_PAR_MINUTE: z
    .string()
    .regex(/^\d*$/, 'RATTACHEMENT_LIMITE_PAR_MINUTE doit être un entier positif')
    .optional()
    .transform((v) => (v ? Number(v) : 10))
    .refine((n) => n > 0, 'RATTACHEMENT_LIMITE_PAR_MINUTE doit être un entier positif'),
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
