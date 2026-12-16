import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { createApp } from '../src/app.js';
import { createLedgerStore } from '../src/ledger-store.js';
import { calculatedPrizes, cleanLedger, defaults, localDate, stakeOf, summarize, upgrade, valid, validLegacy } from '../../shared/ledger.js';

const legacy = {
  version: 1, start: 1_000, limit: 500,
  records: [{ id: 'gg-1', type: 'session', date: '2026-11-15', notes: '', games: 4, prizes: 150, bonuses: 0, minutes: 30 }]
};
const active = { startedAt: Date.parse('2026-12-12T01:00:00Z'), opening: 2000 };
const timing = { ...active, endedAt: active.startedAt + 1_800_000, closing: 2250, cashFlow: 200 };
const session = {
  id: 'ps-1', type: 'session', date: '2026-12-11', notes: 'Sesión de prueba',
  games: 10, bonuses: 100, prizes: 450, timing
};
const ledger = { ...defaults(), legacy, active };

test('conserva el archivo v1 y actualiza una copia v2', () => {
  const v2 = { version: 2, start: 2150, limit: 500, records: [], legacy };
  assert.ok(validLegacy(legacy));
  assert.deepEqual(upgrade(v2), { ...v2, version: 3, active: null });
  assert.deepEqual(cleanLedger(ledger), ledger);
});

test('conserva centavos, fecha argentina y cálculo de una sesión cronometrada', () => {
  assert.equal(localDate(timing.endedAt), session.date);
  assert.equal(calculatedPrizes(timing, 10, 100), 450);
  const closed = { ...ledger, records: [session], active: null };
  assert.ok(valid(closed));
  assert.equal(summarize(closed).balance, 2250);
  assert.equal(summarize(closed).seconds, 1800);
  assert.equal(summarize(closed).play, -50);
  assert.equal(valid({ ...closed, records: [{ ...session, prizes: 1 }] }), false);
  assert.equal(valid({ ...closed, records: [session, session] }), false);
});

test('conserva el stake de cada sesión al cambiar el stake actual', () => {
  const higherStake = {
    ...session, id: 'ps-2', stake: 100,
    prizes: calculatedPrizes(timing, session.games, session.bonuses, 100)
  };
  const manual = {
    id: 'ps-3', type: 'session', date: session.date, notes: '',
    stake: 25, games: 4, prizes: 150, bonuses: 0, minutes: 30
  };
  const updated = { ...ledger, stake: 200, active: { ...active, stake: 100 }, records: [session, higherStake, manual] };

  assert.ok(valid(updated));
  assert.deepEqual(cleanLedger(updated), updated);
  assert.equal(stakeOf(updated), 200);
  assert.equal(stakeOf(updated.active), 100);
  assert.equal(stakeOf(active), 50);
  assert.equal(higherStake.prizes, 950);
  assert.equal(summarize(updated).fees, 1600);
  assert.equal(summarize(updated).play, -50);
  assert.equal(summarize(legacy).fees, 100);
  assert.equal(valid({ ...updated, stake: 0 }), false);
  assert.equal(valid({ ...updated, active: { ...active, stake: 1.5 } }), false);
  assert.equal(valid({ ...updated, records: [{ ...higherStake, stake: 50 }] }), false);
});

const config = {
  panelOrigin: 'http://localhost:5173',
  password: 'test-password-only',
  jwtSecret: 'test-key-with-at-least-32-characters'
};

async function startApi(t, store) {
  const server = createApp({ ...config, store }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return (path, { method = 'GET', body, token } = {}) => {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch('http://127.0.0.1:' + server.address().port + '/api' + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body)
    });
  };
}

async function login(request) {
  const response = await request('/auth/login', { method: 'POST', body: { password: config.password } });
  assert.equal(response.status, 200);
  return (await response.json()).token;
}

test('la API protege los datos y rechaza copias inválidas antes de escribir', async t => {
  const request = await startApi(t, {
    get: () => ({ revision: 0, ledger: defaults() }),
    replace: () => assert.fail('Un pedido inválido no debe llegar a MongoDB'),
    health: async () => { throw new Error('DB de prueba desconectada'); }
  });
  assert.equal((await request('/health')).status, 503);
  assert.equal((await request('/ledger')).status, 401);
  assert.equal((await request('/ledger', { token: 'invalido' })).status, 401);
  assert.equal((await request('/ledger', { method: 'PUT', body: { revision: 0, ledger } })).status, 401);
  assert.equal((await request('/auth/login', { method: 'POST', body: { password: 'incorrecta' } })).status, 401);
  const token = await login(request);
  const response = await request('/ledger', { token });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { revision: 0, ledger: defaults() });
  assert.equal((await request('/ledger', { method: 'PUT', token, body: { revision: 0, ledger: { ...ledger, limit: 9999 } } })).status, 400);
});

test('MongoDB conserva la banca y resuelve dos guardados simultáneos', {
  skip: !process.env.TEST_MONGODB_URI && 'Requiere TEST_MONGODB_URI con una instancia de prueba.'
}, async t => {
  const options = {
    uri: process.env.TEST_MONGODB_URI,
    dbName: 'banca_test_' + randomUUID().replaceAll('-', '')
  };
  const first = await createLedgerStore(options);
  const second = await createLedgerStore(options);
  t.after(() => first.close());
  t.after(() => second.close());
  const request = await startApi(t, first);
  assert.equal((await request('/health')).status, 200);
  const token = await login(request);

  const open = await request('/ledger', { method: 'PUT', token, body: { revision: 0, ledger } });
  assert.equal(open.status, 200);
  assert.deepEqual(await second.get(), { revision: 1, ledger });

  const closed = { ...ledger, records: [session], active: null };
  const simultaneous = await Promise.all([1, 1].map(revision =>
    request('/ledger', { method: 'PUT', token, body: { revision, ledger: closed } })));
  assert.deepEqual(simultaneous.map(response => response.status).sort(), [200, 409]);
  const reopened = await createLedgerStore(options);
  t.after(() => reopened.close());
  assert.deepEqual(await reopened.get(), { revision: 2, ledger: closed });
});
