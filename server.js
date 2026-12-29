import app from './src/app.js';
import { AUTH_ENABLED, HOST, PORT } from './src/config.js';

if (!AUTH_ENABLED) {
  console.warn('WARNUNG: AUTH_PASSWORD nicht gesetzt - die App ist OHNE Anmeldung erreichbar.');
} else if (!process.env.SESSION_SECRET) {
  console.warn('Hinweis: SESSION_SECRET nicht gesetzt - Sessions werden bei jedem Neustart ungültig.');
}

app.listen(PORT, HOST, () => {
  console.log(`Dreicount läuft auf http://${HOST}:${PORT}  (Anmeldung: ${AUTH_ENABLED ? 'aktiv' : 'AUS'})`);
});
