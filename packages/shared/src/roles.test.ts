import { describe, expect, it } from 'vitest';
import { ROLES } from './index.js';

describe('rôles', () => {
  it('expose les rôles client et transitaire', () => {
    expect([...ROLES]).toEqual(['CLIENT', 'TRANSITAIRE']);
  });
});
