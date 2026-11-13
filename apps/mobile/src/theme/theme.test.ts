import { buildTheme } from './buildTheme';
import { fontFamily } from './fonts';
import { PALETTE_ORDER, PALETTES } from './generated/palettes';

type Mode = 'light' | 'dark';
const MODES: Mode[] = ['light', 'dark'];
const HEX = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

describe('palettes Material 3', () => {
  it('contient 41 palettes sans doublon', () => {
    expect(PALETTE_ORDER).toHaveLength(41);
    expect(new Set(PALETTE_ORDER).size).toBe(41);
  });

  it.each(PALETTE_ORDER.flatMap((id) => MODES.map((m) => [id, m] as const)))(
    '%s / %s : mêmes rôles qu’en clair, valeurs hexadécimales',
    (id, mode) => {
      const roles = PALETTES[id][mode] as Record<string, string>;
      const ref = PALETTES[id].light as Record<string, string>;
      expect(Object.keys(roles).sort()).toEqual(Object.keys(ref).sort());
      for (const v of Object.values(roles)) expect(v).toMatch(HEX);
    },
  );
});

describe('buildTheme', () => {
  it('thème sombre : dark vrai et couleurs de la palette sombre', () => {
    const t = buildTheme('cyan', 'dark');
    expect(t.dark).toBe(true);
    expect(t.colors.background).toBe(PALETTES.cyan.dark.background);
    expect(t.colors.primary).toBe(PALETTES.cyan.dark.primary);
  });

  it('thème clair : dark faux et couleurs de la palette claire', () => {
    const t = buildTheme('cyan', 'light');
    expect(t.dark).toBe(false);
    expect(t.colors.background).toBe(PALETTES.cyan.light.background);
    expect(t.colors.primary).toBe(PALETTES.cyan.light.primary);
  });

  it('le clair et le sombre diffèrent', () => {
    expect(buildTheme('cyan', 'light').colors.background).not.toBe(
      buildTheme('cyan', 'dark').colors.background,
    );
  });

  it('le thème Paper utilise Inter pour le corps et Outfit pour les titres', () => {
    const t = buildTheme('cyan', 'light');
    expect(t.fonts.bodyLarge.fontFamily).toMatch(/^Inter_/);
    expect(t.fonts.headlineMedium.fontFamily).toMatch(/^Outfit_/);
  });
});

describe('polices', () => {
  it('body = Inter, heading = Outfit, mono = Space Mono', () => {
    for (const w of ['400', '600', '700'] as const) {
      expect(fontFamily('body', w)).toMatch(/^Inter_/);
      expect(fontFamily('heading', w)).toMatch(/^Outfit_/);
      expect(fontFamily('mono', w)).toMatch(/^SpaceMono_/);
    }
  });

  it('nom de famille par graisse (ex. Outfit_600SemiBold)', () => {
    expect(fontFamily('heading', '600')).toBe('Outfit_600SemiBold');
    expect(fontFamily('body')).toBe('Inter_400Regular');
  });
});
