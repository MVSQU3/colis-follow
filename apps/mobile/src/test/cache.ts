import AsyncStorage from '@react-native-async-storage/async-storage';

/** Horodatage d'enregistrement des caches semés, affiché « 10/11/2026 10:05 » (UTC+1). */
export const ENREGISTRE_LE = '2026-11-10T09:05:00.000Z';
export const HEURE_AFFICHEE = '10/11/2026 10:05';
export const PREFIXE_CACHE = 'colis-follow.cache.';

/** Écrit directement dans AsyncStorage un cache de liste (format : { donnees, enregistreLe }). */
export const semerListe = (idCompte: string, elements: unknown[], total = elements.length) =>
  AsyncStorage.setItem(
    `${PREFIXE_CACHE}${idCompte}.liste`,
    JSON.stringify({ donnees: { elements, total }, enregistreLe: ENREGISTRE_LE }),
  );

/** Écrit directement dans AsyncStorage un cache de détail. */
export const semerDetail = (idCompte: string, idColis: string, donnees: unknown) =>
  AsyncStorage.setItem(
    `${PREFIXE_CACHE}${idCompte}.colis.${idColis}`,
    JSON.stringify({ donnees, enregistreLe: ENREGISTRE_LE }),
  );

export const lireBrut = async (cle: string) => {
  const brut = await AsyncStorage.getItem(cle);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return brut === null ? null : (JSON.parse(brut) as { donnees: any; enregistreLe: string });
};

export const clesDuCache = async () =>
  (await AsyncStorage.getAllKeys()).filter((cle) => cle.startsWith(PREFIXE_CACHE));
