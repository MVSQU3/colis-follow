const ORIGINE_FICTIVE = 'http://colis-follow.invalid';

/**
 * Page où revenir après la connexion (`?retour=`). Seuls les chemins internes sont acceptés,
 * pour qu'un lien piégé ne renvoie pas vers un autre site (`//site`, `/\site`, `https://…`).
 */
export function cheminRetour(search: string): string {
  const retour = new URLSearchParams(search).get('retour');
  if (!retour?.startsWith('/')) return '/';
  const url = new URL(retour, ORIGINE_FICTIVE);
  if (url.origin !== ORIGINE_FICTIVE) return '/';
  const chemin = url.pathname + url.search + url.hash;
  // `/.//site` se normalise en `//site` : à ne jamais renvoyer, même si le routeur le corrige.
  return /^[\\/]{2}/.test(chemin) ? '/' : chemin;
}
