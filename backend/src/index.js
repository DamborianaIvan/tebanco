import { createApp } from './app.js';
import { createLedgerStore } from './ledger-store.js';

async function start() {
  const { PORT = '5000', MONGODB_URI, MONGODB_DB = 'tebanco', PANEL_ORIGIN, BANCA_PASSWORD, JWT_SECRET } = process.env;

  if (!MONGODB_URI || !PANEL_ORIGIN || new URL(PANEL_ORIGIN).origin !== PANEL_ORIGIN) {
    throw new Error('Configurá MONGODB_URI y PANEL_ORIGIN con el origen exacto del panel.');
  }
  if (!BANCA_PASSWORD || BANCA_PASSWORD.length < 16 || BANCA_PASSWORD.length > 256 || (JWT_SECRET?.length ?? 0) < 32) {
    throw new Error('Configurá BANCA_PASSWORD (16 a 256 caracteres) y JWT_SECRET (mínimo 32).');
  }

  const store = await createLedgerStore({ uri: MONGODB_URI, dbName: MONGODB_DB });
  const app = createApp({ store, panelOrigin: PANEL_ORIGIN, password: BANCA_PASSWORD, jwtSecret: JWT_SECRET });
  const server = app.listen(Number(PORT), '0.0.0.0', () => console.log('API de Tebanco lista.'));
  const shutdown = () => server.close(() => void store.close());
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

try {
  await start();
} catch (error) {
  console.error('No se pudo iniciar la API. Revisá la configuración y el acceso a MongoDB.', error.name);
  process.exitCode = 1;
}
