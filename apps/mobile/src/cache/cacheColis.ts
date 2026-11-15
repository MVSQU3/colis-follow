import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  ColisClientDto,
  EvenementStatutClient,
  ReportDateClientDto,
} from '@colis-follow/shared';

/**
 * Cache en lecture seule des colis du client (US-10), propre à chaque compte : toutes les clés
 * portent l'identifiant du compte. Il est vidé à la fermeture de session (`viderCache`).
 */
export const PREFIXE_CACHE = 'colis-follow.cache.';

export interface ListeEnCache {
  elements: ColisClientDto[];
  total: number;
}

export interface DetailEnCache {
  colis: ColisClientDto;
  historique: EvenementStatutClient[];
  reports: ReportDateClientDto[];
}

export interface EntreeCache<T> {
  donnees: T;
  /** Heure d'enregistrement (ISO), affichée comme « dernière mise à jour ». */
  enregistreLe: string;
}

const cleListe = (idCompte: string) => `${PREFIXE_CACHE}${idCompte}.liste`;
const cleDetail = (idCompte: string, idColis: string) =>
  `${PREFIXE_CACHE}${idCompte}.colis.${idColis}`;

/** Un cache illisible ou indisponible ne doit jamais empêcher l'écran de fonctionner. */
const ecrire = async <T>(cle: string, donnees: T) => {
  const entree: EntreeCache<T> = { donnees, enregistreLe: new Date().toISOString() };
  try {
    await AsyncStorage.setItem(cle, JSON.stringify(entree));
  } catch {
    // Stockage plein ou indisponible : on reste sans cache.
  }
};

const lire = async <T>(cle: string): Promise<EntreeCache<T> | null> => {
  try {
    const brut = await AsyncStorage.getItem(cle);
    if (brut === null) return null;
    const entree = JSON.parse(brut) as Partial<EntreeCache<T>> | null;
    if (!entree || typeof entree.enregistreLe !== 'string' || entree.donnees === undefined) {
      return null;
    }
    return entree as EntreeCache<T>;
  } catch {
    return null;
  }
};

export const enregistrerListe = (idCompte: string, donnees: ListeEnCache) =>
  ecrire(cleListe(idCompte), donnees);

export const lireListe = (idCompte: string) => lire<ListeEnCache>(cleListe(idCompte));

export const enregistrerDetail = (idCompte: string, idColis: string, donnees: DetailEnCache) =>
  ecrire(cleDetail(idCompte, idColis), donnees);

export const lireDetail = (idCompte: string, idColis: string) =>
  lire<DetailEnCache>(cleDetail(idCompte, idColis));

/** Supprime tous les caches de colis (tous comptes) ; les autres clés (thème) restent. */
export async function viderCache(): Promise<void> {
  try {
    const cles = (await AsyncStorage.getAllKeys()).filter((cle) => cle.startsWith(PREFIXE_CACHE));
    if (cles.length > 0) await AsyncStorage.multiRemove(cles);
  } catch {
    // Stockage indisponible : rien à vider.
  }
}
