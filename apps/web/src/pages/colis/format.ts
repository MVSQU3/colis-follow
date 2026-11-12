/** « AAAA-MM-JJ » → « JJ/MM/AAAA » (sans passer par Date : aucun décalage de fuseau). */
export function formaterJour(jour: string): string {
  const [annee, mois, j] = jour.split('-');
  return `${j}/${mois}/${annee}`;
}

/** Horodatage ISO → « JJ/MM/AAAA HH:MM » dans le fuseau du navigateur. */
export function formaterHorodatage(iso: string): string {
  return new Date(iso).toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const libelleRetard = (jours: number) => `En retard de ${jours} j`;
