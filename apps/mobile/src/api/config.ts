/** URL de base de l'API (`EXPO_PUBLIC_API_URL`), sans barre finale. Lève si elle manque. */
export function urlApi(): string {
  // Accès littéral : Expo n'injecte que `process.env.EXPO_PUBLIC_…` écrit tel quel.
  const url = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!url) throw new Error('EXPO_PUBLIC_API_URL est absente : voir apps/mobile/.env.example.');
  return url.replace(/\/+$/, '');
}
