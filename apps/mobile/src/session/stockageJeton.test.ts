import * as SecureStore from 'expo-secure-store';

import { CLE_JETON_RENOUVELLEMENT, stockageSecurise } from './stockageJeton';

beforeEach(() => (SecureStore as unknown as { __vider: () => void }).__vider());

describe('stockageSecurise', () => {
  it("renvoie null quand aucun jeton n'est stocké", async () => {
    await expect(stockageSecurise.lire()).resolves.toBeNull();
  });
  it('écrit et relit le jeton sous la clé SecureStore dédiée', async () => {
    await stockageSecurise.ecrire('r1');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(CLE_JETON_RENOUVELLEMENT, 'r1', {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    await expect(stockageSecurise.lire()).resolves.toBe('r1');
  });
  it('efface le jeton', async () => {
    await stockageSecurise.ecrire('r1');
    await stockageSecurise.effacer();
    await expect(stockageSecurise.lire()).resolves.toBeNull();
  });
});
