/*
 * Dates des colis (RG-06). Un jour « AAAA-MM-JJ » (date prévue, dates d'un report) est une date
 * de calendrier : il s'affiche tel quel, sans passer par `Date`, donc sans décalage de fuseau. Un
 * horodatage ISO (changement de statut, saisie d'un report) s'affiche dans le fuseau du téléphone.
 */

const deux = (n: number) => String(n).padStart(2, '0');

/** « 2026-11-05 » → « 05/11/2026 ». */
export function formaterJour(jour: string): string {
  const [annee, mois, j] = jour.split('-');
  return `${j}/${mois}/${annee}`;
}

/** Horodatage ISO → « JJ/MM/AAAA HH:MM » à l'heure locale du téléphone. */
export function formaterHorodatage(iso: string): string {
  const d = new Date(iso);
  return (
    `${deux(d.getDate())}/${deux(d.getMonth() + 1)}/${d.getFullYear()} ` +
    `${deux(d.getHours())}:${deux(d.getMinutes())}`
  );
}

/** « 1 jour », « 3 jours ». */
export const jours = (n: number): string => `${n} ${n > 1 ? 'jours' : 'jour'}`;

/** « En retard de 3 jours ». */
export const libelleRetard = (n: number): string => `En retard de ${jours(n)}`;
