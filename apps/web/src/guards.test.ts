import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = dirname(fileURLToPath(import.meta.url));

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}

const rel = (f: string) => relative(SRC, f).split('\\').join('/');
const allFiles = walk(SRC);
const isSource = (f: string) => /\.(ts|tsx|css|scss)$/.test(f);
const isTest = (f: string) => /\.test\./.test(f) || rel(f).startsWith('test/');

const COULEUR =
  /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![0-9a-zA-Z-])|\b(?:rgba?|hsla?)\(/;

describe('garde-fous du kit UI', () => {
  it('le dossier scanné contient assez de fichiers pour que la garde ait un sens', () => {
    const scannes = allFiles.filter(isSource).filter((f) => !isTest(f));
    expect(scannes.length).toBeGreaterThan(30);
  });

  it('n’utilise aucune couleur en dur hors de src/theme', () => {
    const fautes: string[] = [];
    for (const f of allFiles.filter(isSource)) {
      if (isTest(f) || rel(f).startsWith('theme/')) continue;
      readFileSync(f, 'utf8')
        .split(/\r?\n/)
        .forEach((ligne, i) => {
          if (COULEUR.test(ligne)) fautes.push(`${rel(f)}:${i + 1}`);
        });
    }
    expect(fautes, `Couleurs en dur :\n${fautes.join('\n')}`).toEqual([]);
  });

  it('ne contient ni features, ni données statiques, ni interactions, ni cartes du kit', () => {
    for (const d of ['features', 'data', 'components/interaction', 'components/map']) {
      expect(walk(join(SRC, d)).map(rel), `dossier src/${d} à retirer`).toEqual([]);
    }
    const fautes: string[] = [];
    for (const f of allFiles.filter(isSource)) {
      if (isTest(f)) continue;
      readFileSync(f, 'utf8')
        .split(/\r?\n/)
        .forEach((ligne, i) => {
          if (/(?:features\/|\/data\/static|interaction\/)/.test(ligne)) {
            fautes.push(`${rel(f)}:${i + 1}`);
          }
        });
    }
    expect(fautes, `Imports interdits :\n${fautes.join('\n')}`).toEqual([]);
  });

  it('ne garde pas le thème personnalisé ni material-color-utilities', () => {
    expect(existsSync(join(SRC, 'theme/customTheme.ts'))).toBe(false);
    const fautes = allFiles
      .filter(isSource)
      .filter((f) => !isTest(f))
      .filter((f) => readFileSync(f, 'utf8').includes('@material/material-color-utilities'))
      .map(rel);
    expect(fautes).toEqual([]);
  });
});
