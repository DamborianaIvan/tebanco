import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { cleanLedger, valid } from '../../shared/ledger.js';
import { createAuth } from './auth.js';

export function createApp({ store, panelOrigin, password, jwtSecret }) {
  const app = express();
  const auth = createAuth({ password, jwtSecret });

  app.use(helmet());
  app.use(cors({ origin: panelOrigin, methods: ['GET', 'POST', 'PUT'] }));
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', async (_req, res) => {
    try {
      await store.health();
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'degraded' });
    }
  });
  app.post('/api/auth/login', express.json({ limit: '4kb' }), auth.login);

  app.get('/api/ledger', auth.requireSession, async (_req, res) => {
    res.json(await store.get());
  });
  app.put('/api/ledger', auth.requireSession, express.json({ limit: '8mb' }), async (req, res) => {
    const { revision, ledger } = req.body ?? {};
    if (!Number.isSafeInteger(revision) || revision < 0 || !valid(ledger)) {
      return res.status(400).json({ error: 'Los datos de banca no son válidos.' });
    }
    const saved = await store.replace(revision, cleanLedger(ledger));
    if (!saved) {
      return res.status(409).json({ error: 'La banca cambió en otro dispositivo. Actualizá los datos antes de guardar.' });
    }
    res.json({ revision: revision + 1 });
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Ruta inexistente.' }));
  app.use((error, _req, res, _next) => {
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: 'La copia supera el tamaño máximo admitido.' });
    }
    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'La solicitud no contiene JSON válido.' });
    }
    console.error('Error de API:', error.name);
    res.status(500).json({ error: 'No pudimos acceder a la banca. Volvé a intentar.' });
  });
  return app;
}
