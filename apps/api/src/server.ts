import './env.js';
import { buildApp } from './app.js';

// `||` : une variable vide (copiée de .env.example) vaut la valeur par défaut.
const port = Number(process.env.PORT || 3000);
// 0.0.0.0 : l'API écoute aussi sur le réseau local (téléphone de développement).
const host = process.env.HOST || '0.0.0.0';

const app = buildApp();

app.listen({ port, host }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
