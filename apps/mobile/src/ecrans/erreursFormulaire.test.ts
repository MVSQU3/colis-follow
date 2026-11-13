import { ErreurApi, MESSAGE_PAR_DEFAUT } from '../api/erreurs';
import { erreursDepuisApi } from './erreursFormulaire';

describe('erreursDepuisApi', () => {
  it('place le message sous le champ associé au statut', () => {
    const r = erreursDepuisApi(new ErreurApi(409, 'Numéro déjà utilisé.'), { 409: 'telephone' });
    expect(r).toEqual({ champs: { telephone: 'Numéro déjà utilisé.' }, alerte: null });
  });

  it("répartit les champs de l'API sous les champs et le message général `_` en alerte", () => {
    const r = erreursDepuisApi(
      new ErreurApi(400, 'Invalide', { nom: 'Nom requis.', _: 'Formulaire invalide.' }),
    );
    expect(r).toEqual({ champs: { nom: 'Nom requis.' }, alerte: 'Formulaire invalide.' });
  });

  it('sans champs, met le message de l’erreur en alerte', () => {
    expect(erreursDepuisApi(new ErreurApi(0, 'Impossible de joindre le serveur.'))).toEqual({
      champs: {},
      alerte: 'Impossible de joindre le serveur.',
    });
  });

  it('un statut non associé à un champ retombe sur le message en alerte', () => {
    expect(erreursDepuisApi(new ErreurApi(500, 'Oups'), { 409: 'telephone' })).toEqual({
      champs: {},
      alerte: 'Oups',
    });
  });

  it('une erreur inconnue donne le message par défaut en alerte', () => {
    expect(erreursDepuisApi(new Error('x'))).toEqual({ champs: {}, alerte: MESSAGE_PAR_DEFAUT });
  });
});
