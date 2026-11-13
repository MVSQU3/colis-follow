/**
 * URL de base de l'API (`EXPO_PUBLIC_API_URL`), sans barre finale. Lève si elle manque, ou si
 * elle n'est pas en HTTPS hors développement (mot de passe et jetons ne voyagent jamais en clair).
 */
export function urlApi(): string {
  // Accès littéral : Expo n'injecte que `process.env.EXPO_PUBLIC_…` écrit tel quel.
  const url = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!url) throw new Error('EXPO_PUBLIC_API_URL est absente : voir apps/mobile/.env.example.');
  if (!__DEV__ && !url.startsWith('https://')) {
    throw new Error('EXPO_PUBLIC_API_URL doit être en https:// hors développement.');
  }
  return url.replace(/\/+$/, '');
}
