import { vi } from 'vitest';

export type Appel = {
  methode: string;
  chemin: string;
  entetes: Record<string, string>;
  corps: unknown;
  credentials?: RequestCredentials;
};
export type Reponse = { statut?: number; corps?: unknown };
type Gestionnaire = Reponse | ((appel: Appel, n: number) => Reponse | Promise<Reponse>) | 'reseau';

export const UTILISATEUR = {
  id: 'u1',
  nom: 'Awa Diallo',
  telephone: '+2250707070707',
  role: 'TRANSITAIRE' as const,
  nomEntreprise: 'Awa Fret',
};
export const CLIENT = {
  id: 'u2',
  nom: 'Client',
  telephone: '+2250505050505',
  role: 'CLIENT' as const,
  nomEntreprise: null,
};
export const session = (utilisateur: unknown = UTILISATEUR, jetonAcces = 'jeton-1'): Reponse => ({
  statut: 200,
  corps: { utilisateur, jetonAcces },
});
export const erreur = (
  statut: number,
  message: string,
  champs?: Record<string, string>,
): Reponse => ({
  statut,
  corps: { message, ...(champs ? { champs } : {}) },
});

/** Installe un fetch simulé routé par « METHODE /chemin ». Route inconnue : 500. */
export function installerReseau(routes: Record<string, Gestionnaire>) {
  const journal: Appel[] = [];
  const compteurs: Record<string, number> = {};
  const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
    const methode = (init.method ?? 'GET').toUpperCase();
    const entetes: Record<string, string> = {};
    new Headers(init.headers).forEach((v, k) => {
      entetes[k.toLowerCase()] = v;
    });
    const corps = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    const appel: Appel = {
      methode,
      chemin: String(url),
      entetes,
      corps,
      credentials: init.credentials,
    };
    journal.push(appel);
    const cle = `${methode} ${appel.chemin}`;
    const g = routes[cle];
    compteurs[cle] = (compteurs[cle] ?? 0) + 1;
    if (g === 'reseau') throw new TypeError('Failed to fetch');
    const rep: Reponse =
      g === undefined
        ? { statut: 500, corps: { message: `route non simulée ${cle}` } }
        : typeof g === 'function'
          ? await g(appel, compteurs[cle])
          : g;
    const statut = rep.statut ?? 200;
    if (statut === 204) return new Response(null, { status: 204 });
    return new Response(JSON.stringify(rep.corps ?? {}), {
      status: statut,
      headers: { 'content-type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return {
    journal,
    appels: (cle: string) => journal.filter((a) => `${a.methode} ${a.chemin}` === cle),
  };
}
