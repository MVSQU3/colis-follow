import { PALETTE_ORDER } from '../theme/generated/palettes';
import { useThemeStore } from './themeStore';

beforeEach(() => useThemeStore.setState({ paletteId: 'cyan', mode: 'system' }));

describe('préférences de thème', () => {
  it('par défaut : palette cyan et mode système', () => {
    const s = useThemeStore.getState();
    expect(s.paletteId).toBe('cyan');
    expect(s.mode).toBe('system');
  });

  it('setMode change le mode', () => {
    useThemeStore.getState().setMode('dark');
    expect(useThemeStore.getState().mode).toBe('dark');
  });

  it('setPalette change la palette', () => {
    const autre = PALETTE_ORDER.find((id) => id !== 'cyan');
    if (!autre) throw new Error('une seule palette');
    useThemeStore.getState().setPalette(autre);
    expect(useThemeStore.getState().paletteId).toBe(autre);
  });

  it('une palette inconnue enregistrée est rejetée au rechargement', () => {
    const opts = useThemeStore.persist.getOptions();
    const merged = opts.merge?.({ paletteId: 'inconnue', mode: 'dark' }, useThemeStore.getState());
    expect(merged?.paletteId).toBe('cyan');
    expect(merged?.mode).toBe('dark');
  });

  it('un mode inconnu enregistré est rejeté au rechargement', () => {
    const opts = useThemeStore.persist.getOptions();
    const merged = opts.merge?.({ mode: 'sepia' }, useThemeStore.getState());
    expect(merged?.mode).toBe('system');
  });
});
