export const ROLES = ['CLIENT', 'TRANSITAIRE'] as const;

export type Role = (typeof ROLES)[number];
