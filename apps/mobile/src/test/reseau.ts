export const URL_API = 'http://api.test';

export type Appel = {
  methode: string;
  chemin: string;
  entetes: Record<string, string>;
  corps: unknown;
  credentials?: RequestCredentials;
};
export type Reponse = {
  statut?: number;
  corps?: unknown;
  texte?: string;
  entetes?: Record<string, string>;
};
type Gestionnaire =
  Reponse | ((appel: Appel, n: number) => Reponse | 'reseau' | Promise<Reponse | 'reseau'>) | 'reseau' | 'suspendu';

export const UTILISATEUR = {
  id: 'u2',
  nom: 'Client',
  telephone: '+2250505050505',
  role: 'CLIENT' as const,
  nomEntreprise: null,
};
export const TRANSITAIRE = {
  id: 'u1',
  nom: 'Transitaire',
  telephone: '+2250101010101',
  role: 'TRANSITAIRE' as const,
  nomEntreprise: 'Trans SA',
};
export const reponseAuthTransitaire = (
  jetonAcces: string,
  jetonRenouvellement: string,
): Reponse => ({
  statut: 200,
  corps: { utilisateur: TRANSITAIRE, jetonAcces, jetonRenouvellement },
});
export const reponseAuth = (jetonAcces: string, jetonRenouvellement: string): Reponse => ({
  statut: 200,
  corps: { utilisateur: UTILISATEUR, jetonAcces, jetonRenouvellement },
});
export const erreur = (
  statut: number,
  message: string,
  champs?: Record<string, string>,
  entetes?: Record<string, string>,
): Reponse => ({
  statut,
  corps: { message, ...(champs ? { champs } : {}) },
  ...(entetes ? { entetes } : {}),
});

const fetchOrigine = global.fetch;

/** Restaure le vrai fetch (à appeler dans afterEach). */
export function restaurerReseau() {
  global.fetch = fetchOrigine;
}

/**
 * Installe un fetch simulé routé par « METHODE /chemin ». Route inconnue : 500.
 * 'reseau' : fetch lève ; 'suspendu' : ne se termine qu'en rejetant à l'abandon du signal.
 */
export function installerReseau(routes: Record<string, Gestionnaire>) {
  const journal: Appel[] = [];
  const compteurs: Record<string, number> = {};
  global.fetch = jest.fn(async (url: unknown, init: RequestInit = {}) => {
    const methode = (init.method ?? 'GET').toUpperCase();
    const entetes: Record<string, string> = {};
    new Headers(init.headers).forEach((v, k) => {
      entetes[k.toLowerCase()] = v;
    });
    const corps = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    const chemin = String(url).replace(URL_API, '');
    const appel: Appel = { methode, chemin, entetes, corps, credentials: init.credentials };
    journal.push(appel);
    const cle = `${methode} ${chemin}`;
    const g = routes[cle];
    compteurs[cle] = (compteurs[cle] ?? 0) + 1;
    if (g === 'reseau') throw new TypeError('Network request failed');
    if (g === 'suspendu') {
      return new Promise<Response>((_ok, ko) => {
        init.signal?.addEventListener('abort', () => ko(new Error('Aborted')));
      });
    }
    const resultat: Reponse | 'reseau' =
      g === undefined
        ? { statut: 500, corps: { message: `route non simulée ${cle}` } }
        : typeof g === 'function'
          ? await g(appel, compteurs[cle])
          : g;
    if (resultat === 'reseau') throw new TypeError('Network request failed');
    const rep = resultat;
    const statut = rep.statut ?? 200;
    if (statut === 204) return new Response(null, { status: 204 });
    return new Response(rep.texte ?? JSON.stringify(rep.corps ?? {}), {
      status: statut,
      headers: rep.entetes,
    });
  }) as unknown as typeof fetch;
  return {
    journal,
    appels: (cle: string) => journal.filter((a) => `${a.methode} ${a.chemin}` === cle),
  };
}
