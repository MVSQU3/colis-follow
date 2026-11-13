import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = __dirname;
const ROOT = join(__dirname, '..');

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

const rel = (f: string) => relative(SRC, f).split('\\').join('/');
const allFiles = walk(SRC);
const isSource = (f: string) => /\.(ts|tsx)$/.test(f);
const isTest = (f: string) => /\.test\./.test(f);
const sources = allFiles.filter(isSource).filter((f) => !isTest(f));

const COULEUR =
  /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![0-9a-zA-Z-])|\b(?:rgba?|hsla?)\(/;

function lignesQuiContiennent(files: string[], re: RegExp): string[] {
  const fautes: string[] = [];
  for (const f of files) {
    readFileSync(f, 'utf8')
      .split(/\r?\n/)
      .forEach((ligne, i) => {
        if (re.test(ligne)) fautes.push(`${rel(f)}:${i + 1}`);
      });
  }
  return fautes;
}

describe('garde-fous du kit UI mobile', () => {
  it('le dossier scanné contient assez de fichiers pour que la garde ait un sens', () => {
    expect(sources.length).toBeGreaterThan(30);
  });

  it('n’utilise aucune couleur en dur hors de src/theme', () => {
    const fichiers = sources.filter((f) => !rel(f).startsWith('theme/'));
    const fautes = lignesQuiContiennent(fichiers, COULEUR);
    expect(fautes).toEqual([]);
  });

  it('ne contient ni démo, ni données factices, ni modules du kit non retenus', () => {
    for (const d of [
      'data',
      'showcase',
      'harnais',
      'shell',
      'components/map',
      'components/media',
      'components/planning',
      'components/interaction',
      'components/buttons',
    ]) {
      expect(walk(join(SRC, d)).map(rel)).toEqual([]);
    }
    const imports = lignesQuiContiennent(
      sources,
      /(?:from|require\()\s*['"][^'"]*\/(?:data|showcase|harnais)(?:\/|['"])|\bDEMO_/,
    );
    expect(imports).toEqual([]);
  });

  it('ne garde ni swatches, ni la police TT Wellingtons, ni expo-clipboard', () => {
    expect(existsSync(join(SRC, 'theme/swatches.ts'))).toBe(false);
    expect(lignesQuiContiennent(sources, /TTWellingtons/i)).toEqual([]);
    expect(lignesQuiContiennent(sources, /expo-clipboard/)).toEqual([]);
  });

  it('aucun montant ni devise en v1 (CLAUDE.md) : ni CurrencyInput ni fcfa', () => {
    expect(lignesQuiContiennent(sources, /CurrencyInput|\bfcfa\b|\bFCFA\b/)).toEqual([]);
  });

  it('utilise Expo Router : plus d’App.tsx ni d’index.ts, point d’entrée expo-router/entry', () => {
    expect(existsSync(join(ROOT, 'App.tsx'))).toBe(false);
    expect(existsSync(join(ROOT, 'index.ts'))).toBe(false);
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { main: string };
    expect(pkg.main).toBe('expo-router/entry');
  });

  it('aucun test dans src/app : Expo Router en ferait des routes embarquées dans le bundle', () => {
    const testsDansApp = allFiles
      .filter(isTest)
      .map(rel)
      .filter((f) => f.startsWith('app/'));
    expect(testsDansApp).toEqual([]);
  });

  it('app.json : thème automatique, nom, slug et schéma de l’application', () => {
    const { expo } = JSON.parse(readFileSync(join(ROOT, 'app.json'), 'utf8')) as {
      expo: Record<string, unknown>;
    };
    expect(expo.userInterfaceStyle).toBe('automatic');
    expect(expo.name).toBe('Colis Follow');
    expect(expo.slug).toBe('colis-follow');
    expect(expo.scheme).toBe('colisfollow');
  });
});
