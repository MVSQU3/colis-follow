// Configuration Metro : celle d'Expo, plus la résolution des imports `.js` de `packages/shared`.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

/**
 * `@colis-follow/shared` est consommé en source TypeScript et écrit ses imports internes au
 * style NodeNext (`./auth.js` désigne `auth.ts`). Metro ne fait pas cette correspondance : on
 * retire l'extension pour les imports relatifs venant de ce paquet.
 */
const DOSSIER_SHARED = path.resolve(__dirname, '../../packages/shared/src') + path.sep;
const IMPORT_RELATIF_JS = /^\.{1,2}\/.*\.js$/;
/** Windows : la casse du lecteur (`C:` / `c:`) peut varier selon le dossier de lancement. */
const normaliser = (chemin) => (process.platform === 'win32' ? chemin.toLowerCase() : chemin);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const depuisShared = normaliser(context.originModulePath).startsWith(normaliser(DOSSIER_SHARED));
  const nom =
    depuisShared && IMPORT_RELATIF_JS.test(moduleName)
      ? moduleName.slice(0, -'.js'.length)
      : moduleName;
  return context.resolveRequest(context, nom, platform);
};

module.exports = config;
