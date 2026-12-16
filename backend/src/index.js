import { createApp } from './app.js';
import { createLedgerStore } from './ledger-store.js';

function mongoStartupMessage(error) {
  if (error.code === 18 || (error.code === 8000 && /auth/i.test(error.message))) {
    return 'MongoDB rechazó la autenticación. Revisá el usuario y la contraseña de base de datos en MONGODB_URI.';
  }
  if (error.code === 13) {
    return 'El usuario de MongoDB no tiene permisos suficientes. Dale acceso de lectura y escritura a MONGODB_DB.';
  }
  if (error.name === 'MongoParseError' || error.name === 'MongoInvalidArgumentError') {
    return 'MONGODB_URI tiene un formato inválido. Revisá la URI y la codificación de los caracteres reservados de la contraseña.';
  }
  if (['ENOTFOUND', 'ENODATA', 'EAI_AGAIN', 'ESERVFAIL'].includes(error.code)) {
    return 'No se pudo resolver el host de MongoDB. Revisá el nombre del clúster en MONGODB_URI y la resolución DNS.';
  }
  if (error.name === 'MongooseServerSelectionError' || error.name === 'MongoServerSelectionError') {
    return 'MongoDB no respondió a tiempo. Revisá el host, el estado del clúster y, si usás Atlas, la lista de IP permitidas.';
  }
  return 'Falló la inicialización de MongoDB. Revisá MONGODB_URI, MONGODB_DB y los permisos del usuario.';
}

async function start() {
  const { PORT = '5000', MONGODB_URI, MONGODB_DB = 'tebanco', PANEL_ORIGIN, BANCA_PASSWORD, JWT_SECRET } = process.env;

  const issues = [];
  if (!MONGODB_URI?.trim()) issues.push('Falta MONGODB_URI. Completala con la URI de MongoDB.');
  if (!PANEL_ORIGIN || URL.parse(PANEL_ORIGIN)?.origin !== PANEL_ORIGIN) {
    issues.push('Configurá PANEL_ORIGIN con el origen exacto del panel, por ejemplo http://localhost:5173, sin barra final.');
  }
  if (!BANCA_PASSWORD || BANCA_PASSWORD.length < 8 || BANCA_PASSWORD.length > 256) {
    issues.push('Configurá BANCA_PASSWORD, la contraseña del panel, con entre 8 y 256 caracteres.');
  }
  if (!JWT_SECRET || JWT_SECRET.length < 32) {
    issues.push('Configurá JWT_SECRET con al menos 32 caracteres.');
  }
  if (issues.length > 0) {
    console.error('No se pudo iniciar la API. Revisá la configuración:\n' + issues.map(issue => `- ${issue}`).join('\n'));
    process.exitCode = 1;
    return;
  }

  let store;
  try {
    store = await createLedgerStore({ uri: MONGODB_URI, dbName: MONGODB_DB });
  } catch (error) {
    console.error('No se pudo iniciar la API. ' + mongoStartupMessage(error));
    process.exitCode = 1;
    return;
  }

  const app = createApp({ store, panelOrigin: PANEL_ORIGIN, password: BANCA_PASSWORD, jwtSecret: JWT_SECRET });
  const server = app.listen(Number(PORT), '0.0.0.0', () => console.log('API de Tebanco lista.'));
  const shutdown = () => server.close(() => void store.close());
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

try {
  await start();
} catch (error) {
  console.error('No se pudo iniciar la API por un error inesperado.', error.name);
  process.exitCode = 1;
}
