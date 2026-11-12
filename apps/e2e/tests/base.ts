import pg from 'pg';

/** Jour UTC « AAAA-MM-JJ » décalé de `decalageJours` jours (négatif = passé). */
export function jourUtc(decalageJours: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + decalageJours);
  return date.toISOString().slice(0, 10);
}

/** « AAAA-MM-JJ » → « JJ/MM/AAAA », comme l'affiche l'interface. */
export function jourAffiche(jour: string): string {
  const [annee, mois, j] = jour.split('-');
  return `${j}/${mois}/${annee}`;
}

/**
 * Simule `jours` jours écoulés pour un colis : recule d'autant toutes ses dates prévues
 * (initiale, courante et celles de ses reports), directement en base.
 *
 * Écriture SQL directe assumée : l'API refuse toute date passée et le retard est calculé avec
 * l'horloge réelle du serveur, qu'on ne peut pas avancer. Reculer toutes les dates d'un même
 * nombre de jours garde le colis cohérent (la date initiale reste la première, les reports gardent
 * leur écart). Les colonnes sont des `date` : `date - entier` ne dépend d'aucun fuseau.
 */
export async function fairePasserLeTemps(codeSuivi: string, jours: number): Promise<void> {
  const url = process.env.DATABASE_URL_E2E;
  if (!url) {
    throw new Error('DATABASE_URL_E2E est absente : impossible de simuler le temps qui passe.');
  }
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('BEGIN');
    const colis = await client.query(
      `UPDATE "Colis"
          SET "datePrevueInitiale" = "datePrevueInitiale" - $2::int,
              "datePrevueCourante" = "datePrevueCourante" - $2::int
        WHERE "codeSuivi" = $1
        RETURNING "id"`,
      [codeSuivi, jours],
    );
    if (colis.rowCount !== 1) {
      throw new Error(
        `Colis ${codeSuivi} introuvable en base (lignes modifiées : ${colis.rowCount}).`,
      );
    }
    await client.query(
      `UPDATE "ReportDate"
          SET "ancienneDate" = "ancienneDate" - $2::int,
              "nouvelleDate" = "nouvelleDate" - $2::int
        WHERE "colisId" = $1`,
      [colis.rows[0].id, jours],
    );
    await client.query('COMMIT');
  } catch (erreur) {
    await client.query('ROLLBACK');
    throw erreur;
  } finally {
    await client.end();
  }
}
