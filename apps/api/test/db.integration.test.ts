import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { fermerPrisma, prisma } from '../src/db/client.js';
import { prisma as prismaReimporte } from '../src/db/client.js';
import { Mode, Role } from '../src/generated/prisma/enums.js';
import { reinitialiserBase } from './db.js';

beforeEach(async () => {
  await reinitialiserBase();
});

afterAll(async () => {
  await fermerPrisma();
});

let compteur = 0;
const suffixe = (): string => String(++compteur).padStart(6, '0');

async function creerUser(role: Role, telephone?: string) {
  return prisma.user.create({
    data: {
      role,
      nom: `Nom ${suffixe()}`,
      telephone: telephone ?? `+22507${suffixe()}`,
      motDePasseHash: 'hash',
    },
  });
}

async function creerColis(transitaireId: string, codeSuivi = `CODE${suffixe()}`) {
  return prisma.colis.create({
    data: {
      codeSuivi,
      transitaireId,
      nomClient: 'Awa',
      telephoneClient: '+2250700000000',
      mode: Mode.MARITIME,
      identifiantTransport: '227123456',
      datePrevueInitiale: new Date('2026-12-01'),
      datePrevueCourante: new Date('2026-12-01'),
    },
  });
}

describe('schéma et migration', () => {
  it('crée les tables des six modèles', async () => {
    const lignes = await prisma.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`;
    const noms = lignes.map((l) => l.table_name.replace(/_/g, '').toLowerCase());
    for (const attendu of [
      'user',
      'colis',
      'evenementstatut',
      'reportdate',
      'colislien',
      'refreshtoken',
    ]) {
      expect(noms).toContain(attendu);
    }
  });

  it('enregistre la migration initiale comme appliquée', async () => {
    const lignes = await prisma.$queryRaw<{ migration_name: string; finished_at: Date | null }[]>`
      SELECT migration_name, finished_at FROM _prisma_migrations`;
    expect(lignes.length).toBeGreaterThanOrEqual(1);
    expect(lignes.every((l) => l.finished_at !== null)).toBe(true);
  });
});

describe('base de test isolée', () => {
  it('tourne sur une base dont le nom se termine par _test', async () => {
    const lignes = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`;
    expect(lignes[0]?.db).toMatch(/_test$/);
  });

  it('reinitialiserBase vide les tables (étape 1 : écrit des données)', async () => {
    await creerUser(Role.TRANSITAIRE);
    expect(await prisma.user.count()).toBe(1);
  });

  it('reinitialiserBase vide les tables (étape 2 : ne voit pas les données précédentes)', async () => {
    expect(await prisma.user.count()).toBe(0);
    expect(await prisma.colis.count()).toBe(0);
  });
});

describe('client Prisma unique', () => {
  it('renvoie la même instance quand le module est réimporté', () => {
    expect(prismaReimporte).toBe(prisma);
  });
});

describe('graphe complet', () => {
  it('enregistre transitaire, client, colis, événement, report, lien et refresh token', async () => {
    const transitaire = await creerUser(Role.TRANSITAIRE);
    const client = await creerUser(Role.CLIENT);
    const colis = await creerColis(transitaire.id);

    expect(colis.statut).toBe('RECU_EN_CHINE');
    expect(colis.retardNotifieLe).toBeNull();
    expect(colis.livreLe).toBeNull();

    const evenement = await prisma.evenementStatut.create({
      data: { colisId: colis.id, statut: 'RECU_EN_CHINE', auteurId: transitaire.id },
    });
    expect(evenement.date).toBeInstanceOf(Date);

    const report = await prisma.reportDate.create({
      data: {
        colisId: colis.id,
        ancienneDate: new Date('2026-12-01'),
        nouvelleDate: new Date('2026-12-10'),
        raison: 'Retard de la douane',
        date: new Date(),
        auteurId: transitaire.id,
      },
    });
    expect(report.raison).toBe('Retard de la douane');

    const lien = await prisma.colisLien.create({
      data: { colisId: colis.id, clientId: client.id },
    });
    expect(lien.rattacheLe).toBeInstanceOf(Date);

    const jeton = await prisma.refreshToken.create({
      data: {
        userId: client.id,
        empreinte: 'empreinte-1',
        expireLe: new Date(Date.now() + 86_400_000),
      },
    });
    expect(jeton.revoqueLe).toBeNull();
  });
});

describe('contraintes', () => {
  it('refuse deux comptes avec le même téléphone', async () => {
    await creerUser(Role.CLIENT, '+2250700000001');
    await expect(creerUser(Role.CLIENT, '+2250700000001')).rejects.toMatchObject({ code: 'P2002' });
  });

  it('refuse deux colis avec le même code de suivi', async () => {
    const t = await creerUser(Role.TRANSITAIRE);
    await creerColis(t.id, 'DOUBLON1');
    await expect(creerColis(t.id, 'DOUBLON1')).rejects.toMatchObject({ code: 'P2002' });
  });

  it('refuse un deuxième lien client sur le même colis', async () => {
    const t = await creerUser(Role.TRANSITAIRE);
    const c1 = await creerUser(Role.CLIENT);
    const c2 = await creerUser(Role.CLIENT);
    const colis = await creerColis(t.id);
    await prisma.colisLien.create({ data: { colisId: colis.id, clientId: c1.id } });
    await expect(
      prisma.colisLien.create({ data: { colisId: colis.id, clientId: c2.id } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('refuse deux refresh tokens avec la même empreinte', async () => {
    const u = await creerUser(Role.CLIENT);
    const data = {
      userId: u.id,
      empreinte: 'meme-empreinte',
      expireLe: new Date(Date.now() + 1000),
    };
    await prisma.refreshToken.create({ data });
    await expect(prisma.refreshToken.create({ data })).rejects.toMatchObject({ code: 'P2002' });
  });
});

describe('suppressions', () => {
  it('supprimer un colis supprime ses événements, reports et lien', async () => {
    const t = await creerUser(Role.TRANSITAIRE);
    const c = await creerUser(Role.CLIENT);
    const colis = await creerColis(t.id);
    await prisma.evenementStatut.create({
      data: { colisId: colis.id, statut: 'EXPEDIE', auteurId: t.id },
    });
    await prisma.reportDate.create({
      data: {
        colisId: colis.id,
        ancienneDate: new Date('2026-12-01'),
        nouvelleDate: new Date('2026-12-05'),
        raison: 'Météo',
        date: new Date(),
        auteurId: t.id,
      },
    });
    await prisma.colisLien.create({ data: { colisId: colis.id, clientId: c.id } });

    await prisma.colis.delete({ where: { id: colis.id } });

    expect(await prisma.evenementStatut.count()).toBe(0);
    expect(await prisma.reportDate.count()).toBe(0);
    expect(await prisma.colisLien.count()).toBe(0);
    expect(await prisma.user.count()).toBe(2);
  });

  it('refuse de supprimer un transitaire qui possède des colis', async () => {
    const t = await creerUser(Role.TRANSITAIRE);
    await creerColis(t.id);
    await expect(prisma.user.delete({ where: { id: t.id } })).rejects.toThrow();
    expect(await prisma.user.count({ where: { id: t.id } })).toBe(1);
  });
});
