import { expect, test } from '@playwright/test';
import { fairePasserLeTemps, jourAffiche, jourUtc } from './base.js';

test('un transitaire suit un colis de sa création jusqu’à son retard', async ({ page }) => {
  // Numéros ivoiriens uniques par exécution : « 07 » + 8 chiffres dérivés de l'horloge.
  const chiffres = String(Date.now()).slice(-8);
  const telephone = `07${chiffres}`;
  const telephoneClient = `05${chiffres}`;
  const prevue = jourUtc(10);
  const reportee = jourUtc(20);
  let code = '';

  await test.step('Inscription du transitaire', async () => {
    await page.goto('/inscription');
    await page.getByLabel('Nom', { exact: true }).fill('Awa Transit');
    await page.getByLabel('Entreprise').fill(`Transit ${chiffres}`);
    await page.getByLabel('Téléphone').fill(telephone);
    await page.getByLabel('Mot de passe').fill('motdepasse-e2e');
    await page.getByRole('button', { name: 'Créer mon compte' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Espace transitaire' })).toBeVisible();
  });

  await test.step('Création d’un colis maritime', async () => {
    await page.getByRole('link', { name: 'Colis', exact: true }).click();
    await page.getByRole('link', { name: 'Nouveau colis' }).click();
    await page.getByLabel('Nom du client').fill('Moussa Client');
    await page.getByLabel('Téléphone du client').fill(telephoneClient);
    await expect(page.getByRole('radio', { name: 'Maritime' })).toBeChecked();
    await page.getByLabel('Date prévue').fill(prevue);
    await page.getByRole('button', { name: 'Créer le colis' }).click();

    await expect(page.getByRole('heading', { name: 'Colis créé' })).toBeVisible();
    // Le code de suivi est le seul paragraphe monospace après « Colis créé » : on le lit via le lien du détail.
    await page.getByRole('link', { name: 'Voir le colis' }).click();
    const titre = page.getByRole('heading', { level: 1, name: /^Colis \S+/ });
    await expect(titre).toBeVisible();
    code = ((await titre.textContent()) ?? '').replace(/^Colis\s+/, '').trim();
    expect(code).not.toBe('');
    await expect(page.getByText('Reçu en Chine', { exact: true }).first()).toBeVisible();
  });

  await test.step('Passage au statut suivant : Expédié', async () => {
    await page.getByRole('button', { name: 'Passer à : Expédié' }).click();
    const historique = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Historique des statuts' }) });
    await expect(historique.getByText('Expédié')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Passer à : Expédié' })).toHaveCount(0);
  });

  await test.step('Report de la date prévue', async () => {
    await page.getByRole('button', { name: 'Reporter la date' }).click();
    const dialogue = page.getByRole('dialog');
    await dialogue.getByLabel('Nouvelle date').fill(reportee);
    await dialogue.getByLabel('Raison').fill('Navire en attente au port de transbordement');
    await dialogue.getByRole('button', { name: 'Reporter', exact: true }).click();
    await expect(dialogue).toBeHidden();

    await expect(page.getByText(jourAffiche(reportee), { exact: true })).toBeVisible();
    await expect(page.getByText(jourAffiche(prevue), { exact: true })).toBeVisible();
    const reports = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Reports de date' }) });
    await expect(reports).toContainText(`${jourAffiche(prevue)} → ${jourAffiche(reportee)}`);
    await expect(reports).toContainText('Navire en attente au port de transbordement');
    await expect(page.getByText(/En retard de/)).toHaveCount(0);
  });

  await test.step('Le retard apparaît quand la date est dépassée', async () => {
    // 23 jours plus tard : la date reportée (J+20) est dépassée de 3 jours, la date initiale
    // (J+10) de 13 jours.
    await fairePasserLeTemps(code, 23);
    await page.reload();
    await expect(page.getByText('En retard de 3 j', { exact: true })).toBeVisible();
    await expect(page.getByText('13 j', { exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Colis', exact: true }).click();
    await page.getByLabel('Rechercher').fill(code);
    const ligne = page.getByRole('row', { name: new RegExp(code) });
    await expect(ligne).toBeVisible();
    await expect(ligne).toContainText('En retard de 3 j');
  });
});
