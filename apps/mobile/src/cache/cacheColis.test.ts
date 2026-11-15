import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ColisClientDto } from '@colis-follow/shared';

import {
  enregistrerDetail,
  enregistrerListe,
  lireDetail,
  lireListe,
  viderCache,
} from './cacheColis';

const colis = (codeSuivi: string): ColisClientDto =>
  ({ id: `id-${codeSuivi}`, codeSuivi, statut: 'EN_TRANSIT' }) as unknown as ColisClientDto;
const liste = (...codes: string[]) => ({ elements: codes.map(colis), total: codes.length });
const detail = (code: string) => ({
  colis: colis(code),
  historique: [{ statut: 'EXPEDIE' as const, date: '2026-11-05T23:30:00.000Z' }],
  reports: [],
});

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('cache de la liste', () => {
  it('ne renvoie rien tant que rien n’a été enregistré', async () => {
    await expect(lireListe('u1')).resolves.toBeNull();
  });

  it('relit la liste et le total enregistrés, avec l’heure d’enregistrement en ISO', async () => {
    const avant = Date.now();
    await enregistrerListe('u1', liste('AAAAAAAA22', 'BBBBBBBB33'));
    const apres = Date.now();
    const lu = await lireListe('u1');
    expect(lu!.donnees).toEqual(liste('AAAAAAAA22', 'BBBBBBBB33'));
    expect(new Date(lu!.enregistreLe).toISOString()).toBe(lu!.enregistreLe);
    expect(Date.parse(lu!.enregistreLe)).toBeGreaterThanOrEqual(avant);
    expect(Date.parse(lu!.enregistreLe)).toBeLessThanOrEqual(apres);
  });

  it('un nouvel enregistrement remplace le précédent', async () => {
    await enregistrerListe('u1', liste('AAAAAAAA22'));
    await enregistrerListe('u1', liste('BBBBBBBB33'));
    expect((await lireListe('u1'))!.donnees.elements.map((c) => c.codeSuivi)).toEqual([
      'BBBBBBBB33',
    ]);
  });

  it('est rangé sous la clé « colis-follow.cache.<compte>.liste »', async () => {
    await enregistrerListe('u1', liste('AAAAAAAA22'));
    expect(await AsyncStorage.getItem('colis-follow.cache.u1.liste')).not.toBeNull();
  });

  it('une valeur illisible est ignorée : rien n’est renvoyé', async () => {
    await AsyncStorage.setItem('colis-follow.cache.u1.liste', '{pas du json');
    await expect(lireListe('u1')).resolves.toBeNull();
  });
});

describe('cache du détail', () => {
  it('ne renvoie rien tant que rien n’a été enregistré', async () => {
    await expect(lireDetail('u1', 'c1')).resolves.toBeNull();
  });

  it('relit le colis, son historique et ses reports, avec l’heure d’enregistrement', async () => {
    await enregistrerDetail('u1', 'c1', detail('AAAAAAAA22'));
    const lu = await lireDetail('u1', 'c1');
    expect(lu!.donnees).toEqual(detail('AAAAAAAA22'));
    expect(new Date(lu!.enregistreLe).toISOString()).toBe(lu!.enregistreLe);
  });

  it('chaque colis a son propre cache', async () => {
    await enregistrerDetail('u1', 'c1', detail('AAAAAAAA22'));
    await enregistrerDetail('u1', 'c2', detail('BBBBBBBB33'));
    expect((await lireDetail('u1', 'c1'))!.donnees.colis.codeSuivi).toBe('AAAAAAAA22');
    expect((await lireDetail('u1', 'c2'))!.donnees.colis.codeSuivi).toBe('BBBBBBBB33');
    await expect(lireDetail('u1', 'c3')).resolves.toBeNull();
  });

  it('est rangé sous la clé « colis-follow.cache.<compte>.colis.<colis> »', async () => {
    await enregistrerDetail('u1', 'c1', detail('AAAAAAAA22'));
    expect(await AsyncStorage.getItem('colis-follow.cache.u1.colis.c1')).not.toBeNull();
  });

  it('une valeur illisible est ignorée : rien n’est renvoyé', async () => {
    await AsyncStorage.setItem('colis-follow.cache.u1.colis.c1', 'pas du json');
    await expect(lireDetail('u1', 'c1')).resolves.toBeNull();
  });
});

describe('isolation par compte', () => {
  it('le cache de la liste du compte A n’est jamais lu par le compte B', async () => {
    await enregistrerListe('A', liste('AAAAAAAA22'));
    await expect(lireListe('B')).resolves.toBeNull();
    expect((await lireListe('A'))!.donnees.total).toBe(1);
  });

  it('le cache du détail du compte A n’est jamais lu par le compte B', async () => {
    await enregistrerDetail('A', 'c1', detail('AAAAAAAA22'));
    await expect(lireDetail('B', 'c1')).resolves.toBeNull();
  });

  it('deux comptes gardent chacun leur propre liste', async () => {
    await enregistrerListe('A', liste('AAAAAAAA22'));
    await enregistrerListe('B', liste('BBBBBBBB33', 'CCCCCCCC44'));
    expect((await lireListe('A'))!.donnees.total).toBe(1);
    expect((await lireListe('B'))!.donnees.total).toBe(2);
  });
});

describe('viderCache', () => {
  it('supprime les listes et les détails de tous les comptes', async () => {
    await enregistrerListe('A', liste('AAAAAAAA22'));
    await enregistrerDetail('A', 'c1', detail('AAAAAAAA22'));
    await enregistrerListe('B', liste('BBBBBBBB33'));
    await enregistrerDetail('B', 'c2', detail('BBBBBBBB33'));
    await viderCache();
    await expect(lireListe('A')).resolves.toBeNull();
    await expect(lireDetail('A', 'c1')).resolves.toBeNull();
    await expect(lireListe('B')).resolves.toBeNull();
    await expect(lireDetail('B', 'c2')).resolves.toBeNull();
    const restantes = (await AsyncStorage.getAllKeys()).filter((c) =>
      c.startsWith('colis-follow.cache.'),
    );
    expect(restantes).toEqual([]);
  });

  it('ne touche pas aux autres clés (ex. le thème choisi)', async () => {
    await AsyncStorage.setItem('ui-kit-theme', '{"mode":"dark"}');
    await enregistrerListe('A', liste('AAAAAAAA22'));
    await viderCache();
    expect(await AsyncStorage.getItem('ui-kit-theme')).toBe('{"mode":"dark"}');
  });

  it('ne plante pas quand il n’y a rien à vider', async () => {
    await expect(viderCache()).resolves.toBeUndefined();
  });
});
