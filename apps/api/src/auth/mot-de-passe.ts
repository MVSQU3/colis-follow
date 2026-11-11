import { hash, verify } from '@node-rs/argon2';

// argon2id (algorithme par défaut de @node-rs/argon2), paramètres recommandés par l'OWASP.
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export function hacherMotDePasse(motDePasse: string): Promise<string> {
  return hash(motDePasse, OPTIONS);
}

export async function verifierMotDePasse(empreinte: string, motDePasse: string): Promise<boolean> {
  try {
    return await verify(empreinte, motDePasse);
  } catch {
    return false;
  }
}

let empreinteFactice: Promise<string> | undefined;

/**
 * Vérification factice pour un numéro inconnu : même coût qu'une vraie vérification,
 * afin que le temps de réponse ne révèle pas l'existence du numéro.
 */
export async function verificationFactice(motDePasse: string): Promise<void> {
  empreinteFactice ??= hacherMotDePasse('mot-de-passe-factice').catch((erreur: unknown) => {
    empreinteFactice = undefined; // ne pas garder un échec en cache
    throw erreur;
  });
  await verifierMotDePasse(await empreinteFactice, motDePasse);
}

/** Précalcule l'empreinte factice au démarrage pour que la première réponse ait le même coût. */
export async function preparerVerificationFactice(): Promise<void> {
  await verificationFactice('');
}
