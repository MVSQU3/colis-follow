import { describe, expect, it } from 'vitest';
import { estDatePassee, MESSAGE_DATE_PASSEE } from './index.js';

const MAINTENANT = new Date('2026-06-15T23:30:00Z');

describe('estDatePassee', () => {
  it('le message de date passée est celui attendu', () => {
    expect(MESSAGE_DATE_PASSEE).toBe('La date prévue ne peut pas être dans le passé.');
  });
  it('hier est une date passée', () => {
    expect(estDatePassee('2026-06-14', MAINTENANT)).toBe(true);
  });
  it('aujourd’hui (jour UTC) n’est pas passé, même tard le soir', () => {
    expect(estDatePassee('2026-06-15', MAINTENANT)).toBe(false);
  });
  it('demain n’est pas passé', () => {
    expect(estDatePassee('2026-06-16', MAINTENANT)).toBe(false);
  });
  it('le jour se juge en UTC : à 00:30 UTC le 16, le 15 est passé', () => {
    expect(estDatePassee('2026-06-15', new Date('2026-06-16T00:30:00Z'))).toBe(true);
  });
});
