import { describe, expect, it } from 'vitest';
import {
  ALPHABET_CODE_SUIVI,
  LONGUEUR_CODE_SUIVI,
  schemaChangementStatut,
  schemaCreationColis,
  schemaModificationIdentifiant,
  schemaReportDate,
} from './colis.js';

const valide = {
  nomClient: 'Awa Traoré',
  telephoneClient: '07 12 34 56 78',
  mode: 'MARITIME',
  identifiantTransport: '227123456',
  datePrevue: '2026-12-11',
};

type Resultat = { success: boolean; error?: { issues: { path: PropertyKey[] }[] } };

function chemins(resultat: Resultat) {
  return (resultat.error?.issues ?? []).map((i) => i.path[0]);
}

describe('constantes du code de suivi', () => {
  it('l’alphabet exclut les caractères ambigus 0 O 1 I L', () => {
    expect(ALPHABET_CODE_SUIVI).toBe('23456789ABCDEFGHJKMNPQRSTUVWXYZ');
    for (const c of ['0', 'O', '1', 'I', 'L']) expect(ALPHABET_CODE_SUIVI).not.toContain(c);
  });

  it('la longueur du code est de 10 caractères', () => {
    expect(LONGUEUR_CODE_SUIVI).toBe(10);
  });
});

describe('schéma de création de colis', () => {
  it('accepte des champs valides et normalise le téléphone du client', () => {
    const r = schemaCreationColis.safeParse(valide);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.telephoneClient).toBe('+2250712345678');
      expect(r.data.nomClient).toBe('Awa Traoré');
      expect(r.data.mode).toBe('MARITIME');
      expect(r.data.identifiantTransport).toBe('227123456');
      expect(r.data.datePrevue).toBe('2026-12-11');
    }
  });

  it('accepte le mode AERIEN', () => {
    expect(schemaCreationColis.safeParse({ ...valide, mode: 'AERIEN' }).success).toBe(true);
  });

  it('supprime les espaces autour du nom et de l’identifiant', () => {
    const r = schemaCreationColis.safeParse({
      ...valide,
      nomClient: '  Awa  ',
      identifiantTransport: ' 227123456 ',
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.nomClient).toBe('Awa');
      expect(r.data.identifiantTransport).toBe('227123456');
    }
  });

  it.each(['nomClient', 'telephoneClient', 'mode', 'datePrevue'])(
    'refuse l’absence du champ obligatoire %s',
    (champ) => {
      const corps: Record<string, unknown> = { ...valide };
      delete corps[champ];
      const r = schemaCreationColis.safeParse(corps);
      expect(r.success).toBe(false);
      expect(chemins(r)).toContain(champ);
    },
  );

  it('refuse un nom vide ou composé d’espaces', () => {
    const r = schemaCreationColis.safeParse({ ...valide, nomClient: '   ' });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('nomClient');
  });

  it('refuse un nom de plus de 100 caractères', () => {
    const r = schemaCreationColis.safeParse({ ...valide, nomClient: 'a'.repeat(101) });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('nomClient');
  });

  it('refuse un téléphone invalide', () => {
    const r = schemaCreationColis.safeParse({ ...valide, telephoneClient: '123' });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('telephoneClient');
  });

  it('refuse un mode inconnu', () => {
    const r = schemaCreationColis.safeParse({ ...valide, mode: 'TERRESTRE' });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('mode');
  });

  it.each(['2026-02-30', '11/12/2026', '2026-13-01', 'demain', ''])(
    'refuse la date prévue invalide « %s »',
    (datePrevue) => {
      const r = schemaCreationColis.safeParse({ ...valide, datePrevue });
      expect(r.success).toBe(false);
      expect(chemins(r)).toContain('datePrevue');
    },
  );

  it('ne refuse pas une date passée (contrôle fait côté API)', () => {
    expect(schemaCreationColis.safeParse({ ...valide, datePrevue: '2020-01-01' }).success).toBe(
      true,
    );
  });

  it('identifiant de transport absent, vide ou null devient null', () => {
    const sans: Record<string, unknown> = { ...valide };
    delete sans.identifiantTransport;
    for (const corps of [
      sans,
      { ...valide, identifiantTransport: '' },
      { ...valide, identifiantTransport: '   ' },
      { ...valide, identifiantTransport: null },
    ]) {
      const r = schemaCreationColis.safeParse(corps);
      expect(r.success).toBe(true);
      if (r.success) expect(r.data.identifiantTransport).toBeNull();
    }
  });

  it('refuse un identifiant de transport de plus de 100 caractères', () => {
    const r = schemaCreationColis.safeParse({ ...valide, identifiantTransport: 'a'.repeat(101) });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('identifiantTransport');
  });
});

describe('schéma de modification de l’identifiant', () => {
  it('accepte un identifiant et le nettoie', () => {
    const r = schemaModificationIdentifiant.safeParse({ identifiantTransport: ' 227123456 ' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.identifiantTransport).toBe('227123456');
  });

  it('accepte null et la chaîne vide (devient null)', () => {
    for (const v of [null, '', '  ']) {
      const r = schemaModificationIdentifiant.safeParse({ identifiantTransport: v });
      expect(r.success).toBe(true);
      if (r.success) expect(r.data.identifiantTransport).toBeNull();
    }
  });

  it('refuse un corps sans le champ identifiantTransport', () => {
    const r = schemaModificationIdentifiant.safeParse({});
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('identifiantTransport');
  });

  it('refuse plus de 100 caractères', () => {
    const r = schemaModificationIdentifiant.safeParse({ identifiantTransport: 'a'.repeat(101) });
    expect(r.success).toBe(false);
  });

  it.each([123, ['a'], { a: 1 }])(
    'refuse un identifiant non texte (%j) avec un message en français',
    (v) => {
      const r = schemaModificationIdentifiant.safeParse({ identifiantTransport: v });
      expect(r.success).toBe(false);
      if (!r.success) {
        expect(r.error.issues[0]?.path).toEqual(['identifiantTransport']);
        expect(r.error.issues[0]?.message).toBe(
          'L’identifiant du navire ou du vol doit être un texte.',
        );
      }
    },
  );
});

describe('schemaChangementStatut', () => {
  it('accepte un statut valide et met la confirmation à faux par défaut', () => {
    const r = schemaChangementStatut.safeParse({ statut: 'EXPEDIE' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data).toEqual({ statut: 'EXPEDIE', confirmation: false });
  });

  it('conserve une confirmation explicite', () => {
    const r = schemaChangementStatut.safeParse({ statut: 'EXPEDIE', confirmation: true });
    expect(r.success && r.data.confirmation).toBe(true);
  });

  it('refuse un statut inconnu avec un message en français sur le champ statut', () => {
    const r = schemaChangementStatut.safeParse({ statut: 'INCONNU' });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('statut');
    const message = r.error?.issues[0]?.message ?? '';
    expect(message).not.toMatch(/Invalid/i);
  });

  it('refuse un statut absent', () => {
    const r = schemaChangementStatut.safeParse({});
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('statut');
  });

  it('refuse une confirmation non booléenne', () => {
    const r = schemaChangementStatut.safeParse({ statut: 'EXPEDIE', confirmation: 'oui' });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('confirmation');
  });
});

describe('schemaReportDate', () => {
  const report = { nouvelleDate: '2026-12-20', raison: 'Retard au port de départ' };

  it('accepte une nouvelle date et une raison valides', () => {
    const r = schemaReportDate.safeParse(report);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data).toEqual(report);
  });

  it('retire les espaces autour de la raison', () => {
    const r = schemaReportDate.safeParse({ ...report, raison: '  Grève au port  ' });
    expect(r.success && r.data.raison).toBe('Grève au port');
  });

  it.each([
    ['absente', undefined],
    ['vide', ''],
    ['faite d’espaces', '   '],
  ])('refuse une raison %s sur le champ raison', (_nom, raison) => {
    const r = schemaReportDate.safeParse({ nouvelleDate: report.nouvelleDate, raison });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('raison');
  });

  it('refuse une raison de plus de 500 caractères', () => {
    const r = schemaReportDate.safeParse({ ...report, raison: 'a'.repeat(501) });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('raison');
  });

  it('accepte une raison de 500 caractères', () => {
    expect(schemaReportDate.safeParse({ ...report, raison: 'a'.repeat(500) }).success).toBe(true);
  });

  it.each(['', '20/12/2026', '2026-13-01', '2026-02-30', 'demain'])(
    'refuse la nouvelle date invalide « %s » sur le champ nouvelleDate',
    (nouvelleDate) => {
      const r = schemaReportDate.safeParse({ ...report, nouvelleDate });
      expect(r.success).toBe(false);
      expect(chemins(r)).toContain('nouvelleDate');
    },
  );

  it('refuse une nouvelle date absente', () => {
    const r = schemaReportDate.safeParse({ raison: report.raison });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('nouvelleDate');
  });
});
