import { jourUtc, type Statut } from '@colis-follow/shared';
import { aujourdhuiUtc, formaterColis } from '../colis/format.js';

/** Colis lu avec `champsColisClient`. */
type ColisClientLu = {
  statut: Statut;
  datePrevueInitiale: Date;
  datePrevueCourante: Date;
  livreLe: Date | null;
  transitaire: { nomEntreprise: string | null };
};

/** Forme ColisClientDto : dates de jour, retard, et nom de l'entreprise mis à plat. */
export function formaterColisClient<C extends ColisClientLu>(
  { transitaire, ...colis }: C,
  aujourdhui = aujourdhuiUtc(),
) {
  return {
    ...formaterColis(colis, aujourdhui),
    entrepriseTransitaire: transitaire.nomEntreprise,
  };
}

/** Report vu par le client : dates de jour au format « AAAA-MM-JJ ». */
export function formaterReportClient<
  R extends { ancienneDate: Date; nouvelleDate: Date; raison: string; date: Date },
>(report: R) {
  return {
    ...report,
    ancienneDate: jourUtc(report.ancienneDate),
    nouvelleDate: jourUtc(report.nouvelleDate),
  };
}
