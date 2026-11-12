import { describe, expect, it } from 'vitest';
import type { Statut } from './statuts.js';
import { calculerRetard, jourUtc } from './retard.js';

type EntreeColis = {
  statut: Statut;
  datePrevueInitiale: string;
  datePrevueCourante: string;
  livreLe: Date | string | null;
};

const colis = (extra: Partial<EntreeColis> = {}): EntreeColis => ({
  statut: 'EN_TRANSIT',
  datePrevueInitiale: '2026-01-10',
  datePrevueCourante: '2026-01-10',
  livreLe: null,
  ...extra,
});

describe('jourUtc', () => {
  it('renvoie le jour UTC au format AAAA-MM-JJ', () => {
    expect(jourUtc(new Date('2026-03-01T23:30:00Z'))).toBe('2026-03-01');
  });

  it('convertit en UTC avant de garder le jour (décalage horaire)', () => {
    expect(jourUtc(new Date('2026-03-01T00:00:00+02:00'))).toBe('2026-02-28');
  });
});

describe('calculerRetard', () => {
  it('colis dans les temps : pas en retard, aucun retard', () => {
    expect(calculerRetard(colis(), '2026-01-05')).toEqual({
      enRetard: false,
      joursRetard: 0,
      retardCumuleJours: 0,
    });
  });

  it('le jour même de la date prévue : pas en retard', () => {
    expect(calculerRetard(colis(), '2026-01-10')).toEqual({
      enRetard: false,
      joursRetard: 0,
      retardCumuleJours: 0,
    });
  });

  it('un jour après la date prévue : en retard de 1 jour, cumulé 1', () => {
    expect(calculerRetard(colis(), '2026-01-11')).toEqual({
      enRetard: true,
      joursRetard: 1,
      retardCumuleJours: 1,
    });
  });

  it('colis reporté et pas encore dépassé : pas en retard, mais retard cumulé de 10 jours', () => {
    const c = colis({ datePrevueCourante: '2026-01-20' });
    expect(calculerRetard(c, '2026-01-15')).toEqual({
      enRetard: false,
      joursRetard: 0,
      retardCumuleJours: 10,
    });
  });

  it('colis reporté puis dépassé : en retard de 5 jours, cumulé 15', () => {
    const c = colis({ datePrevueCourante: '2026-01-20' });
    expect(calculerRetard(c, '2026-01-25')).toEqual({
      enRetard: true,
      joursRetard: 5,
      retardCumuleJours: 15,
    });
  });

  it('colis livré en retard : pas en retard, cumulé = écart entre livraison et date initiale', () => {
    const c = colis({
      statut: 'LIVRE',
      datePrevueCourante: '2026-01-10',
      livreLe: new Date('2026-01-13T12:00:00Z'),
    });
    expect(calculerRetard(c, '2026-02-20')).toEqual({
      enRetard: false,
      joursRetard: 0,
      retardCumuleJours: 3,
    });
  });

  it('colis livré en avance : retard cumulé 0', () => {
    const c = colis({ statut: 'LIVRE', livreLe: new Date('2026-01-08T09:00:00Z') });
    expect(calculerRetard(c, '2026-02-20')).toEqual({
      enRetard: false,
      joursRetard: 0,
      retardCumuleJours: 0,
    });
  });

  it('colis livré sans date de livraison : retard cumulé figé sur la date courante', () => {
    const c = colis({ statut: 'LIVRE', datePrevueCourante: '2026-01-14', livreLe: null });
    expect(calculerRetard(c, '2026-02-20')).toEqual({
      enRetard: false,
      joursRetard: 0,
      retardCumuleJours: 4,
    });
  });

  it('accepte une date de livraison en chaîne ISO', () => {
    const c = colis({ statut: 'LIVRE', livreLe: '2026-01-13T12:00:00.000Z' });
    expect(calculerRetard(c, '2026-02-20').retardCumuleJours).toBe(3);
  });

  it('compte correctement le passage de mois et d’année (31/12 au 02/01 = 2 jours)', () => {
    const c = colis({ datePrevueInitiale: '2025-12-31', datePrevueCourante: '2025-12-31' });
    expect(calculerRetard(c, '2026-01-02')).toEqual({
      enRetard: true,
      joursRetard: 2,
      retardCumuleJours: 2,
    });
  });
});
