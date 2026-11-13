import { describe, expect, it } from 'vitest';
import {
  ALPHABET_CODE_SUIVI,
  LONGUEUR_CODE_SUIVI,
  PAR_PAGE_DEFAUT,
  PAGE_MAX,
  PAR_PAGE_MAX,
  normaliserCodeSuivi,
  schemaRattachement,
  schemaChangementStatut,
  schemaListeColis,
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

describe('schemaListeColis', () => {
  it('page au-delà de PAGE_MAX refusée, PAGE_MAX acceptée', () => {
    expect(PAGE_MAX).toBe(10_000);
    expect(schemaListeColis.safeParse({ page: String(PAGE_MAX) }).success).toBe(true);
    const r = schemaListeColis.safeParse({ page: String(PAGE_MAX + 1) });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('page');
  });

  it('constantes de pagination', () => {
    expect(PAR_PAGE_MAX).toBe(100);
    expect(PAR_PAGE_DEFAUT).toBe(20);
  });

  it('sans paramètre : page 1, 20 par page, aucun filtre', () => {
    const r = schemaListeColis.safeParse({});
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.page).toBe(1);
      expect(r.data.parPage).toBe(20);
      expect(r.data.statut).toBeUndefined();
      expect(r.data.mode).toBeUndefined();
      expect(r.data.q).toBeUndefined();
    }
  });

  it('accepte statut, mode et q valides', () => {
    const r = schemaListeColis.safeParse({ statut: 'EN_TRANSIT', mode: 'AERIEN', q: 'awa' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data).toMatchObject({ statut: 'EN_TRANSIT', mode: 'AERIEN', q: 'awa' });
  });

  it('convertit page et parPage reçus en chaînes (query string)', () => {
    const r = schemaListeColis.safeParse({ page: '3', parPage: '50' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data).toMatchObject({ page: 3, parPage: 50 });
  });

  it('accepte parPage = 100', () => {
    const r = schemaListeColis.safeParse({ parPage: '100' });
    expect(r.success && r.data.parPage).toBe(100);
  });

  it('retire les espaces autour de q', () => {
    const r = schemaListeColis.safeParse({ q: '  awa  ' });
    expect(r.success && r.data.q).toBe('awa');
  });

  it('une recherche vide ou faite d’espaces est traitée comme absente', () => {
    for (const q of ['', '   ']) {
      const r = schemaListeColis.safeParse({ q });
      expect(r.success).toBe(true);
      if (r.success) expect(r.data.q).toBeUndefined();
    }
  });

  it('refuse un statut inconnu sur le champ statut', () => {
    const r = schemaListeColis.safeParse({ statut: 'INCONNU' });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('statut');
  });

  it('refuse un mode inconnu sur le champ mode', () => {
    const r = schemaListeColis.safeParse({ mode: 'TERRESTRE' });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('mode');
  });

  it.each(['0', 'abc', '1.5', '-1'])('refuse la page « %s » sur le champ page', (page) => {
    const r = schemaListeColis.safeParse({ page });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('page');
  });

  it.each(['101', '0', 'abc'])('refuse parPage « %s » sur le champ parPage', (parPage) => {
    const r = schemaListeColis.safeParse({ parPage });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('parPage');
  });

  it('refuse une recherche de plus de 100 caractères sur le champ q', () => {
    const r = schemaListeColis.safeParse({ q: 'a'.repeat(101) });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('q');
  });

  it('accepte une recherche de 100 caractères', () => {
    expect(schemaListeColis.safeParse({ q: 'a'.repeat(100) }).success).toBe(true);
  });
});

describe('normalisation du code de suivi saisi', () => {
  it('met le code en majuscules', () => {
    expect(normaliserCodeSuivi('abcdefghjk')).toBe('ABCDEFGHJK');
  });

  it('retire les espaces en bord de saisie', () => {
    expect(normaliserCodeSuivi('  ABCDEFGHJK  ')).toBe('ABCDEFGHJK');
  });

  it('retire aussi les espaces à l’intérieur du code', () => {
    expect(normaliserCodeSuivi(' abc de fghjk ')).toBe('ABCDEFGHJK');
  });

  it('retire les tabulations et les retours à la ligne', () => {
    expect(normaliserCodeSuivi('ABCDE\tFGHJK\n')).toBe('ABCDEFGHJK');
  });

  it('laisse intact un code déjà normalisé', () => {
    expect(normaliserCodeSuivi('ABCDEFGHJK')).toBe('ABCDEFGHJK');
  });
});

describe('schéma de rattachement par code', () => {
  it('accepte un code valide et renvoie le code normalisé', () => {
    const r = schemaRattachement.safeParse({ code: ' abc de fghjk ' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.code).toBe('ABCDEFGHJK');
  });

  it('accepte un code de 10 caractères de l’alphabet déjà en majuscules', () => {
    expect(schemaRattachement.safeParse({ code: '23456789AB' }).success).toBe(true);
  });

  it('refuse un code de 9 caractères', () => {
    const r = schemaRattachement.safeParse({ code: 'ABCDEFGHJ' });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('code');
  });

  it('refuse un code de 11 caractères', () => {
    expect(schemaRattachement.safeParse({ code: 'ABCDEFGHJKM' }).success).toBe(false);
  });

  it('refuse un caractère hors alphabet (0, O, 1, I, L)', () => {
    for (const c of ['0', 'O', '1', 'I', 'L']) {
      expect(schemaRattachement.safeParse({ code: `ABCDEFGHJ${c}` }).success).toBe(false);
    }
  });

  it('refuse un code vide ou fait seulement d’espaces', () => {
    expect(schemaRattachement.safeParse({ code: '' }).success).toBe(false);
    expect(schemaRattachement.safeParse({ code: '          ' }).success).toBe(false);
  });

  it('refuse un code absent ou qui n’est pas du texte', () => {
    expect(schemaRattachement.safeParse({}).success).toBe(false);
    expect(schemaRattachement.safeParse({ code: 1234567890 }).success).toBe(false);
    expect(schemaRattachement.safeParse({ code: null }).success).toBe(false);
  });
});
