import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Fichier d'environnement local de l'API (apps/api/.env), facultatif.
const chemin = fileURLToPath(new URL('../.env', import.meta.url));

/** Charge apps/api/.env s'il existe, sans écraser les variables déjà définies. */
export function chargerFichierEnv(): void {
  if (existsSync(chemin)) process.loadEnvFile(chemin);
}
