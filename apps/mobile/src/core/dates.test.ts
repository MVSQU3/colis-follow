import { formaterHorodatage, formaterJour, libelleRetard } from './dates';

describe('critère 4 : dates dans le fuseau du téléphone (RG-06)', () => {
  it('le fuseau de test est bien UTC+1 (garde-fou de la configuration Jest)', () => {
    expect(new Date('2026-11-05T23:30:00.000Z').getHours()).toBe(0);
  });

  it('un horodatage est affiché à l’heure locale du téléphone, jour compris', () => {
    expect(formaterHorodatage('2026-11-05T23:30:00.000Z')).toBe('06/11/2026 00:30');
  });

  it('un horodatage en milieu de journée garde le même jour avec l’heure décalée', () => {
    expect(formaterHorodatage('2026-11-05T10:05:00.000Z')).toBe('05/11/2026 11:05');
  });

  it('une date de jour (sans heure) n’est jamais décalée', () => {
    expect(formaterJour('2026-11-05')).toBe('05/11/2026');
    expect(formaterJour('2026-01-01')).toBe('01/01/2026');
  });
});

describe('critère 1 : libellé de retard', () => {
  it('« En retard de 3 jours » au pluriel', () => {
    expect(libelleRetard(3)).toBe('En retard de 3 jours');
  });

  it('« En retard de 1 jour » au singulier', () => {
    expect(libelleRetard(1)).toBe('En retard de 1 jour');
  });
});
