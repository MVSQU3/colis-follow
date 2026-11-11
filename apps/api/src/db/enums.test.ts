import { MODES, ROLES, STATUTS } from '@colis-follow/shared';
import { describe, expect, it } from 'vitest';
import { Mode, Role, Statut } from '../generated/prisma/enums.js';

describe('enums Prisma alignés sur packages/shared', () => {
  it('Statut a les mêmes valeurs que STATUTS', () => {
    expect(Object.values(Statut)).toEqual([...STATUTS]);
  });

  it('Mode a les mêmes valeurs que MODES', () => {
    expect(Object.values(Mode)).toEqual([...MODES]);
  });

  it('Role a les mêmes valeurs que ROLES', () => {
    expect(Object.values(Role)).toEqual([...ROLES]);
  });
});
