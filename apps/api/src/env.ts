import { chargerFichierEnv } from './env-fichier.js';

// Module à effet de bord, importé en premier par server.ts : les imports ESM étant
// évalués dans l'ordre, l'environnement est chargé avant tout module qui lit la config
// (ex. db/client.ts).
chargerFichierEnv();
