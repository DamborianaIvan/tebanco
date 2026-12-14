import { useEffect, useRef, useState } from 'react';
import { valid } from '../../../shared/ledger.js';
import * as api from '../lib/api.js';

const initialView = () => api.hasAccess() ? 'loading' : 'login';

export function useLedger() {
  const [view, setView] = useState(initialView);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const inFlight = useRef(false);

  function logout(message = '') {
    api.logout();
    setData(null);
    setStale(false);
    setError(message);
    setView('login');
  }

  async function load() {
    setError('');
    setView('loading');
    try {
      const result = await api.loadLedger();
      if (!valid(result.ledger) || !Number.isSafeInteger(result.revision) || result.revision < 0) {
        throw new Error('La API devolvió datos de banca incompatibles.');
      }
      setData(result);
      setStale(false);
      setView('dashboard');
    } catch (failure) {
      if (failure.status === 401) logout(failure.message);
      else {
        setError(failure.message);
        setView('retry');
      }
    }
  }

  useEffect(() => {
    if (api.hasAccess()) void load();
  }, []);

  async function login(password) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await api.login(password);
      await load();
    } catch (failure) {
      setError(failure.message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function save(ledger) {
    if (inFlight.current) throw new Error('Hay un guardado en curso.');
    if (stale) throw new Error('Actualizá la banca antes de guardar.');
    if (!valid(ledger)) throw new Error('Revisá los valores del registro.');

    inFlight.current = true;
    setBusy(true);
    try {
      const { revision } = await api.saveLedger(data.revision, ledger);
      if (revision !== data.revision + 1) throw new Error('Actualizá la banca para verificar el guardado.');
      setData({ ledger, revision });
    } catch (failure) {
      if (failure.status === 401) logout(failure.message);
      if (failure.status === 409 || !failure.status || failure.status >= 500) setStale(true);
      throw failure;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return { view, data, error, busy, stale, login, logout, refresh: load, save };
}
