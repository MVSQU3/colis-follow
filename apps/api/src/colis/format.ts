import { calculerRetard, jourUtc, type Statut } from '@colis-follow/shared';

/** Jour courant en UTC (« AAAA-MM-JJ ») : référence des dates prévues et du retard. */
export function aujourdhuiUtc(): string {
  return jourUtc(new Date());
}

/** Dates @db.Date renvoyées au format « AAAA-MM-JJ », avec le retard calculé (RG-02). */
export function formaterColis<
  C extends {
    statut: Statut;
    datePrevueInitiale: Date;
    datePrevueCourante: Date;
    livreLe: Date | null;
  },
>(colis: C, aujourdhui = aujourdhuiUtc()) {
  const dates = {
    datePrevueInitiale: jourUtc(colis.datePrevueInitiale),
    datePrevueCourante: jourUtc(colis.datePrevueCourante),
  };
  return {
    ...colis,
    ...dates,
    retard: calculerRetard({ ...dates, statut: colis.statut, livreLe: colis.livreLe }, aujourdhui),
  };
}
