import { lireColis, lireHistorique, lireReports, listerMesColis } from './api';

const requete = jest.fn();
beforeEach(() => {
  requete.mockReset().mockResolvedValue({ elements: [] });
});

describe('critère 3 : appels de l’API des colis du client', () => {
  it('listerMesColis demande la page 1 par défaut et renvoie la page entière', async () => {
    const reponse = { elements: [], total: 0, page: 1, parPage: 20 };
    requete.mockResolvedValue(reponse);
    await expect(listerMesColis(requete)).resolves.toEqual(reponse);
    expect(requete).toHaveBeenCalledWith('/client/colis?page=1');
  });

  it('listerMesColis demande la page indiquée', async () => {
    await listerMesColis(requete, 2);
    expect(requete).toHaveBeenCalledWith('/client/colis?page=2');
  });

  it('lireColis, lireHistorique et lireReports appellent les bonnes routes', async () => {
    await lireColis(requete, 'c1');
    await lireHistorique(requete, 'c1');
    await lireReports(requete, 'c1');
    expect(requete.mock.calls.map((a) => a[0])).toEqual([
      '/client/colis/c1',
      '/client/colis/c1/historique',
      '/client/colis/c1/reports',
    ]);
  });
});
