import { ErreurApi, MESSAGE_INJOIGNABLE, MESSAGE_RESERVE_CLIENTS } from '../api/erreurs';
import {
  erreur,
  installerReseau,
  reponseAuth,
  reponseAuthTransitaire,
  restaurerReseau,
  UTILISATEUR,
} from '../test/reseau';
import { creerGestionnaireSession } from './gestionnaireSession';
import type { StockageJeton } from './stockageJeton';

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/';
});
afterEach(restaurerReseau);

const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

function stockageMemoire(initial: string | null = null) {
  let valeur = initial;
  const ecritures: string[] = [];
  const stockage: StockageJeton = {
    lire: async () => valeur,
    ecrire: async (j) => {
      valeur = j;
      ecritures.push(j);
    },
    effacer: async () => {
      valeur = null;
    },
  };
  return { stockage, ecritures, valeur: () => valeur };
}

async function capter(p: Promise<unknown>): Promise<ErreurApi> {
  try {
    await p;
  } catch (e) {
    return e as ErreurApi;
  }
  throw new Error('aucune erreur levée');
}

describe('restaurer', () => {
  it("passe à déconnecté sans appel réseau quand aucun jeton n'est stocké", async () => {
    const r = installerReseau({});
    const g = creerGestionnaireSession({ stockage: stockageMemoire().stockage });
    expect(g.etat()).toBe('chargement');
    await expect(g.restaurer()).resolves.toBe('deconnecte');
    expect(g.etat()).toBe('deconnecte');
    expect(r.journal).toHaveLength(0);
  });

  it('renouvelle avec le jeton stocké, passe à connecté et stocke la nouvelle paire', async () => {
    const s = stockageMemoire('r0');
    const r = installerReseau({ 'POST /auth/renouvellement': reponseAuth('a1', 'r1') });
    const g = creerGestionnaireSession({ stockage: s.stockage });
    await expect(g.restaurer()).resolves.toBe('connecte');
    expect(r.journal[0]!.corps).toEqual({ jetonRenouvellement: 'r0' });
    expect(g.utilisateur()).toEqual(UTILISATEUR);
    expect(s.valeur()).toBe('r1');
  });

  it('passe à déconnecté et efface le stockage si le renouvellement répond 401', async () => {
    const s = stockageMemoire('r0');
    installerReseau({ 'POST /auth/renouvellement': erreur(401, 'Expiré') });
    const g = creerGestionnaireSession({ stockage: s.stockage });
    await expect(g.restaurer()).resolves.toBe('deconnecte');
    expect(s.valeur()).toBeNull();
  });

  it('passe à injoignable en conservant le jeton si le serveur ne répond pas', async () => {
    const s = stockageMemoire('r0');
    installerReseau({ 'POST /auth/renouvellement': 'reseau' });
    const g = creerGestionnaireSession({ stockage: s.stockage });
    await expect(g.restaurer()).resolves.toBe('injoignable');
    expect(g.etat()).toBe('injoignable');
    expect(s.valeur()).toBe('r0');
  });
});

describe('connecter / inscrire', () => {
  it("connecte : stocke le jeton de renouvellement, jamais le jeton d'accès, et notifie", async () => {
    const s = stockageMemoire();
    const r = installerReseau({ 'POST /auth/connexion': reponseAuth('acces-secret', 'r1') });
    const g = creerGestionnaireSession({ stockage: s.stockage });
    const ecouteur = jest.fn();
    g.abonner(ecouteur);
    const u = await g.connecter({ telephone: '+2250505050505', motDePasse: 'secret123' });
    expect(u).toEqual(UTILISATEUR);
    expect(r.journal[0]!.corps).toEqual({ telephone: '+2250505050505', motDePasse: 'secret123' });
    expect(g.etat()).toBe('connecte');
    expect(s.valeur()).toBe('r1');
    expect(s.ecritures).toEqual(['r1']);
    expect(ecouteur).toHaveBeenCalled();
  });

  it('inscrit avec le rôle CLIENT et ne stocke que le jeton de renouvellement', async () => {
    const s = stockageMemoire();
    const r = installerReseau({
      'POST /auth/inscription': { ...reponseAuth('acces-secret', 'r1'), statut: 201 },
    });
    const g = creerGestionnaireSession({ stockage: s.stockage });
    await g.inscrire({ nom: 'Client', telephone: '+2250505050505', motDePasse: 'secret123' });
    expect(r.journal[0]!.corps).toMatchObject({ role: 'CLIENT', nom: 'Client' });
    expect(g.etat()).toBe('connecte');
    expect(s.ecritures).toEqual(['r1']);
  });

  it('ne notifie plus un écouteur désabonné', async () => {
    installerReseau({ 'POST /auth/connexion': reponseAuth('a', 'r1') });
    const g = creerGestionnaireSession({ stockage: stockageMemoire().stockage });
    const ecouteur = jest.fn();
    g.abonner(ecouteur)();
    await g.connecter({ telephone: '+2250505050505', motDePasse: 'x' });
    expect(ecouteur).not.toHaveBeenCalled();
  });
});

async function connectee(routes: Parameters<typeof installerReseau>[0], initial = 'r0') {
  const s = stockageMemoire(initial);
  // Le 1er renouvellement (la restauration) répond toujours a0/r1 ; les suivants utilisent la surcharge.
  const surcharge = routes['POST /auth/renouvellement'];
  const r = installerReseau({
    ...routes,
    'POST /auth/renouvellement': (appel, n) =>
      n === 1 || surcharge === undefined
        ? reponseAuth('a0', 'r1')
        : typeof surcharge === 'function'
          ? surcharge(appel, n - 1)
          : surcharge === 'suspendu'
            ? new Promise<never>(() => {})
            : surcharge,
  });
  const g = creerGestionnaireSession({ stockage: s.stockage });
  await g.restaurer();
  r.journal.length = 0;
  return { s, r, g };
}

const lenteRenouvellement = async () => {
  await pause(20);
  return reponseAuth('a2', 'r2');
};
const accepteA2 = (a: { entetes: Record<string, string> }) =>
  a.entetes['authorization'] === 'Bearer a2' ? { corps: ['ok'] } : erreur(401, 'Expiré');

describe('requeteProtegee', () => {
  it("envoie le jeton d'accès en Bearer", async () => {
    const { r, g } = await connectee({ 'GET /colis': { corps: [] } });
    await g.requeteProtegee('/colis');
    expect(r.journal[0]!.entetes['authorization']).toBe('Bearer a0');
  });

  it('sur 401, renouvelle une fois puis rejoue avec le nouveau jeton', async () => {
    const { r, g } = await connectee({
      'POST /auth/renouvellement': reponseAuth('a2', 'r2'),
      'GET /colis': accepteA2,
    });
    await expect(g.requeteProtegee('/colis')).resolves.toEqual(['ok']);
    expect(r.appels('POST /auth/renouvellement')).toHaveLength(1);
    expect(r.appels('GET /colis')).toHaveLength(2);
  });

  it("écrit le nouveau jeton de renouvellement avant d'envoyer le rejeu", async () => {
    const vuAuRejeu: Array<string | null> = [];
    const ref: { s?: ReturnType<typeof stockageMemoire> } = {};
    const { s, g } = await connectee({
      'POST /auth/renouvellement': reponseAuth('a2', 'r2'),
      'GET /colis': (a) => {
        if (a.entetes['authorization'] === 'Bearer a2') {
          vuAuRejeu.push(ref.s!.valeur());
          return { corps: [] };
        }
        return erreur(401, 'Expiré');
      },
    });
    ref.s = s;
    await g.requeteProtegee('/colis');
    expect(vuAuRejeu).toEqual(['r2']);
  });

  it('ne boucle pas : un second 401 au rejeu devient une ErreurApi 401', async () => {
    const { r, g } = await connectee({ 'GET /colis': erreur(401, 'Refusé') });
    const e = await capter(g.requeteProtegee('/colis'));
    expect(e).toBeInstanceOf(ErreurApi);
    expect(e.statut).toBe(401);
    expect(r.appels('GET /colis')).toHaveLength(2);
    expect(r.appels('POST /auth/renouvellement')).toHaveLength(1);
  });

  it('fait un seul renouvellement pour trois requêtes concurrentes en 401', async () => {
    const { r, g } = await connectee({
      'POST /auth/renouvellement': lenteRenouvellement,
      'GET /colis': accepteA2,
    });
    const res = await Promise.all([
      g.requeteProtegee('/colis'),
      g.requeteProtegee('/colis'),
      g.requeteProtegee('/colis'),
    ]);
    expect(res).toEqual([['ok'], ['ok'], ['ok']]);
    expect(r.appels('POST /auth/renouvellement')).toHaveLength(1);
  });

  it('partage le renouvellement entre restaurer() et une requête concurrente', async () => {
    const s = stockageMemoire('r0');
    const r = installerReseau({
      'POST /auth/renouvellement': lenteRenouvellement,
      'GET /colis': accepteA2,
    });
    const g = creerGestionnaireSession({ stockage: s.stockage });
    const [, res] = await Promise.all([g.restaurer(), g.requeteProtegee('/colis')]);
    expect(res).toEqual(['ok']);
    expect(r.appels('POST /auth/renouvellement')).toHaveLength(1);
  });

  it('efface la session quand le renouvellement répond 401', async () => {
    const { s, g } = await connectee({
      'POST /auth/renouvellement': erreur(401, 'Révoqué'),
      'GET /colis': erreur(401, 'Expiré'),
    });
    const e = await capter(g.requeteProtegee('/colis'));
    expect(e.statut).toBe(401);
    expect(g.etat()).toBe('deconnecte');
    expect(s.valeur()).toBeNull();
  });

  it('propage une erreur injoignable du renouvellement en gardant le jeton', async () => {
    const { s, g } = await connectee({
      'POST /auth/renouvellement': 'reseau',
      'GET /colis': erreur(401, 'Expiré'),
    });
    const e = await capter(g.requeteProtegee('/colis'));
    expect(e.estInjoignable).toBe(true);
    expect(e.message).toBe(MESSAGE_INJOIGNABLE);
    expect(s.valeur()).toBe('r1');
  });

  it.each([
    [404, { code: 'Introuvable' }],
    [500, undefined],
  ])('propage telle quelle une erreur %i sans renouvellement', async (statut, champs) => {
    const { r, g } = await connectee({ 'GET /colis': erreur(statut, 'Oups', champs) });
    const e = await capter(g.requeteProtegee('/colis'));
    expect(e.statut).toBe(statut);
    expect(e.message).toBe('Oups');
    expect(e.champs).toEqual(champs);
    expect(r.appels('POST /auth/renouvellement')).toHaveLength(0);
  });
});

describe('deconnecter', () => {
  it('attend un renouvellement en cours puis envoie le jeton à jour', async () => {
    const { s, r, g } = await connectee({
      'POST /auth/renouvellement': lenteRenouvellement,
      'GET /colis': accepteA2,
      'POST /auth/deconnexion': { statut: 204 },
    });
    const requete = g.requeteProtegee('/colis');
    await pause(5);
    await g.deconnecter();
    await requete;
    expect(r.appels('POST /auth/deconnexion')[0]!.corps).toEqual({ jetonRenouvellement: 'r2' });
    expect(s.valeur()).toBeNull();
    expect(g.etat()).toBe('deconnecte');
  });

  it('vide le stockage et se déconnecte même si le serveur est injoignable', async () => {
    const { s, g } = await connectee({ 'POST /auth/deconnexion': 'reseau' });
    await expect(g.deconnecter()).resolves.toBeUndefined();
    expect(s.valeur()).toBeNull();
    expect(g.etat()).toBe('deconnecte');
    expect(g.utilisateur()).toBeNull();
  });
});

describe('revue #32 : robustesse de la rotation', () => {
  it("garde le nouveau jeton en mémoire et n'envoie jamais l'ancien si SecureStore échoue", async () => {
    let valeur: string | null = 'r0';
    const stockage: StockageJeton = {
      lire: async () => valeur,
      ecrire: async () => {
        throw new Error('trousseau verrouillé');
      },
      effacer: async () => {
        valeur = null;
      },
    };
    const r = installerReseau({
      'POST /auth/renouvellement': (_a, n) => reponseAuth(`a${n}`, `r${n}`),
      'GET /colis': (a) =>
        a.entetes['authorization'] === 'Bearer a2' ? { corps: ['ok'] } : erreur(401, 'Expiré'),
    });
    const g = creerGestionnaireSession({ stockage });
    await expect(g.restaurer()).resolves.toBe('connecte');
    expect(valeur).toBeNull();
    await expect(g.requeteProtegee('/colis')).resolves.toEqual(['ok']);
    const envoyes = r.appels('POST /auth/renouvellement').map((a) => a.corps);
    expect(envoyes).toEqual([{ jetonRenouvellement: 'r0' }, { jetonRenouvellement: 'r1' }]);
  });

  it('efface le stockage si la réponse ne contient pas de jeton de renouvellement', async () => {
    const s = stockageMemoire('r0');
    installerReseau({
      'POST /auth/renouvellement': {
        statut: 200,
        corps: { utilisateur: UTILISATEUR, jetonAcces: 'a1' },
      },
    });
    const g = creerGestionnaireSession({ stockage: s.stockage });
    await expect(g.restaurer()).resolves.toBe('connecte');
    expect(s.valeur()).toBeNull();
  });

  it('un 400 au renouvellement efface la session', async () => {
    const s = stockageMemoire('r0');
    installerReseau({ 'POST /auth/renouvellement': erreur(400, 'Jeton invalide') });
    const g = creerGestionnaireSession({ stockage: s.stockage });
    await expect(g.restaurer()).resolves.toBe('deconnecte');
    expect(s.valeur()).toBeNull();
  });

  it("un 403 (proxy) au renouvellement n'efface pas le jeton", async () => {
    const s = stockageMemoire('r0');
    installerReseau({ 'POST /auth/renouvellement': erreur(403, 'Interdit') });
    const g = creerGestionnaireSession({ stockage: s.stockage });
    await expect(g.restaurer()).resolves.toBe('injoignable');
    expect(s.valeur()).toBe('r0');
  });

  it('restaurer() sur une session connectée, réseau coupé, garde la session', async () => {
    const { g } = await connectee({});
    const r = installerReseau({ 'POST /auth/renouvellement': 'reseau' });
    await expect(g.restaurer()).resolves.toBe('connecte');
    expect(g.utilisateur()).toEqual(UTILISATEUR);
    expect(r.appels('POST /auth/renouvellement')).toHaveLength(0);
  });
});

describe('revue #32 : connexion et file', () => {
  it('une connexion pendant un renouvellement qui finit en 401 reste ouverte', async () => {
    const s = stockageMemoire('r0');
    let liberer: () => void = () => {};
    const attente = new Promise<void>((ok) => (liberer = ok));
    installerReseau({
      'POST /auth/renouvellement': async () => {
        await attente;
        return erreur(401, 'Révoqué');
      },
      'POST /auth/connexion': reponseAuth('aL', 'rL'),
    });
    const g = creerGestionnaireSession({ stockage: s.stockage });
    const restauration = g.restaurer();
    const connexion = g.connecter({ telephone: '+2250505050505', motDePasse: 'secret123' });
    await pause(5);
    liberer();
    await Promise.all([restauration, connexion]);
    expect(g.etat()).toBe('connecte');
    expect(s.valeur()).toBe('rL');
  });

  it('déconnexion puis connexion immédiate : la nouvelle session survit', async () => {
    const { s, r, g } = await connectee({
      'POST /auth/deconnexion': async () => {
        await pause(10);
        return { statut: 204 };
      },
      'POST /auth/connexion': reponseAuth('aL', 'rL'),
    });
    const deconnexion = g.deconnecter();
    const connexion = g.connecter({ telephone: '+2250505050505', motDePasse: 'secret123' });
    await Promise.all([deconnexion, connexion]);
    expect(r.appels('POST /auth/deconnexion')[0]!.corps).toEqual({ jetonRenouvellement: 'r1' });
    expect(g.etat()).toBe('connecte');
    expect(s.valeur()).toBe('rL');
  });

  it("se déconnecte même si l'effacement de SecureStore échoue, sans jamais renvoyer le jeton révoqué", async () => {
    const r = installerReseau({
      'POST /auth/renouvellement': reponseAuth('a0', 'r1'),
      'POST /auth/deconnexion': { statut: 204 },
    });
    let valeur: string | null = 'r0';
    const g = creerGestionnaireSession({
      stockage: {
        lire: async () => valeur,
        ecrire: async (j) => {
          valeur = j;
        },
        effacer: async () => {
          throw new Error('Keystore indisponible');
        },
      },
    });
    await g.restaurer();
    await expect(g.deconnecter()).resolves.toBeUndefined();
    expect(g.etat()).toBe('deconnecte');
    // Le stockage contient encore r1 (révoqué) : il ne doit plus être relu pendant l'exécution.
    const e = await capter(g.requeteProtegee('/colis'));
    expect(e.statut).toBe(401);
    expect(r.appels('POST /auth/renouvellement')).toHaveLength(1);
  });

  it("ne relit pas un ancien jeton quand l'écriture et l'effacement échouent", async () => {
    const r = installerReseau({
      'POST /auth/renouvellement': (_a, n) =>
        n === 1 ? reponseAuth('a1', 'r1') : erreur(401, 'x'),
      'GET /colis': erreur(401, 'Expiré'),
    });
    const g = creerGestionnaireSession({
      stockage: {
        lire: async () => 'r0',
        ecrire: async () => {
          throw new Error('trousseau verrouillé');
        },
        effacer: async () => {
          throw new Error('trousseau verrouillé');
        },
      },
    });
    await g.restaurer();
    await capter(g.requeteProtegee('/colis'));
    // 2e renouvellement en 401 → fermer ; un 3e ne doit pas repartir avec r0 relu du stockage.
    await capter(g.requeteProtegee('/colis'));
    const envoyes = r.appels('POST /auth/renouvellement').map((a) => a.corps);
    expect(envoyes).toEqual([{ jetonRenouvellement: 'r0' }, { jetonRenouvellement: 'r1' }]);
  });
});

describe('#33 : compte transitaire refusé', () => {
  const identifiants = { telephone: '+2250101010101', motDePasse: 'secret123' };

  it('connexion : rejette en 403 avec le message réservé aux clients', async () => {
    installerReseau({
      'POST /auth/connexion': reponseAuthTransitaire('aT', 'rT'),
      'POST /auth/deconnexion': { statut: 204 },
    });
    const g = creerGestionnaireSession({ stockage: stockageMemoire().stockage });
    const e = await capter(g.connecter(identifiants));
    expect(e).toBeInstanceOf(ErreurApi);
    expect(e.statut).toBe(403);
    expect(e.message).toBe('Cette application est réservée aux clients.');
    expect(MESSAGE_RESERVE_CLIENTS).toBe('Cette application est réservée aux clients.');
  });

  it('connexion : révoque le jeton reçu, ne le stocke jamais et reste déconnecté', async () => {
    const s = stockageMemoire();
    const r = installerReseau({
      'POST /auth/connexion': reponseAuthTransitaire('aT', 'rT'),
      'POST /auth/deconnexion': { statut: 204 },
    });
    const g = creerGestionnaireSession({ stockage: s.stockage });
    await capter(g.connecter(identifiants));
    expect(r.appels('POST /auth/deconnexion')).toHaveLength(1);
    expect(r.appels('POST /auth/deconnexion')[0]!.corps).toEqual({ jetonRenouvellement: 'rT' });
    expect(s.ecritures).toEqual([]);
    expect(s.valeur()).toBeNull();
    expect(g.etat()).toBe('deconnecte');
    expect(g.utilisateur()).toBeNull();
  });

  it('renouvellement : restaurer() résout déconnecté, révoque et vide le stockage', async () => {
    const s = stockageMemoire('r0');
    const r = installerReseau({
      'POST /auth/renouvellement': reponseAuthTransitaire('aT', 'rT'),
      'POST /auth/deconnexion': { statut: 204 },
    });
    const g = creerGestionnaireSession({ stockage: s.stockage });
    await expect(g.restaurer()).resolves.toBe('deconnecte');
    expect(g.etat()).toBe('deconnecte');
    expect(g.utilisateur()).toBeNull();
    expect(r.appels('POST /auth/deconnexion')[0]!.corps).toEqual({ jetonRenouvellement: 'rT' });
    expect(s.valeur()).toBeNull();
    expect(s.ecritures).toEqual([]);
  });
});
