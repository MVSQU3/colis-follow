import { describe, expect, it } from 'vitest';
import { schemaConnexion, schemaInscription } from './auth.js';

const client = {
  nom: 'Awa Traoré',
  telephone: '07 12 34 56 78',
  motDePasse: 'motdepasse123',
  role: 'CLIENT',
};

type Resultat = { success: boolean; error?: { issues: { path: PropertyKey[] }[] } };

function chemins(resultat: Resultat) {
  return (resultat.error?.issues ?? []).map((i) => i.path[0]);
}

describe('schéma d’inscription', () => {
  it('accepte un client valide et normalise le téléphone', () => {
    const r = schemaInscription.safeParse(client);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.telephone).toBe('+2250712345678');
  });

  it('accepte un transitaire avec nom d’entreprise', () => {
    const r = schemaInscription.safeParse({
      ...client,
      role: 'TRANSITAIRE',
      nomEntreprise: 'Fret Express',
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.nomEntreprise).toBe('Fret Express');
  });

  it('refuse un téléphone invalide avec le message attendu', () => {
    const r = schemaInscription.safeParse({ ...client, telephone: '123' });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('telephone');
    const issue = r.error?.issues.find((i) => i.path[0] === 'telephone');
    expect(issue?.message).toBe('Numéro de téléphone invalide.');
  });

  it('refuse un mot de passe de moins de 8 caractères avec le message attendu', () => {
    const r = schemaInscription.safeParse({ ...client, motDePasse: '1234567' });
    expect(r.success).toBe(false);
    const issue = r.error?.issues.find((i) => i.path[0] === 'motDePasse');
    expect(issue?.message).toBe('Le mot de passe doit contenir au moins 8 caractères.');
  });

  it('accepte un mot de passe de 8 caractères', () => {
    expect(schemaInscription.safeParse({ ...client, motDePasse: '12345678' }).success).toBe(true);
  });

  it.each([[''], ['   ']])('refuse un nom vide (« %s »)', (nom) => {
    const r = schemaInscription.safeParse({ ...client, nom });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('nom');
  });

  it('refuse un rôle inconnu', () => {
    const r = schemaInscription.safeParse({ ...client, role: 'ADMIN' });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('role');
  });

  it.each([[undefined], [''], ['   ']])(
    'refuse un transitaire sans nom d’entreprise (%j)',
    (nomEntreprise) => {
      const r = schemaInscription.safeParse({ ...client, role: 'TRANSITAIRE', nomEntreprise });
      expect(r.success).toBe(false);
      expect(chemins(r)).toContain('nomEntreprise');
    },
  );

  it('accepte un client sans nom d’entreprise', () => {
    expect(schemaInscription.safeParse(client).success).toBe(true);
  });
});

describe('schéma de connexion', () => {
  it('accepte des identifiants valides et normalise le téléphone', () => {
    const r = schemaConnexion.safeParse({ telephone: '+225 0712345678', motDePasse: 'x' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.telephone).toBe('+2250712345678');
  });

  it('refuse un téléphone invalide', () => {
    const r = schemaConnexion.safeParse({ telephone: 'abc', motDePasse: 'x' });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('telephone');
  });

  it('refuse un mot de passe vide', () => {
    const r = schemaConnexion.safeParse({ telephone: '0712345678', motDePasse: '' });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('motDePasse');
  });
});

describe('longueurs maximales (revue de sécurité)', () => {
  it('refuse un nom de plus de 100 caractères', () => {
    const r = schemaInscription.safeParse({ ...client, nom: 'a'.repeat(101) });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('nom');
  });

  it('refuse un nom d’entreprise de plus de 100 caractères', () => {
    const r = schemaInscription.safeParse({
      ...client,
      role: 'TRANSITAIRE',
      nomEntreprise: 'a'.repeat(101),
    });
    expect(r.success).toBe(false);
    expect(chemins(r)).toContain('nomEntreprise');
  });

  it('refuse un mot de passe de plus de 128 caractères à l’inscription et à la connexion', () => {
    const long = 'a'.repeat(129);
    expect(chemins(schemaInscription.safeParse({ ...client, motDePasse: long }))).toContain(
      'motDePasse',
    );
    expect(
      chemins(schemaConnexion.safeParse({ telephone: '0712345678', motDePasse: long })),
    ).toContain('motDePasse');
  });

  it('accepte un mot de passe de 128 caractères', () => {
    expect(schemaInscription.safeParse({ ...client, motDePasse: 'a'.repeat(128) }).success).toBe(
      true,
    );
  });
});

describe('nom d’entreprise envoyé par un client', () => {
  it('est ignoré', () => {
    const r = schemaInscription.safeParse({ ...client, nomEntreprise: 'Fret Express' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.nomEntreprise).toBeUndefined();
  });
});
