import { useEffect, useState } from 'react';
import { elapsed } from '../../../shared/ledger.js';
import { duration } from '../lib/format.js';

export function SessionClock({ startedAt }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  return <strong className="timer" role="timer" aria-label="Tiempo de sesión">{duration(elapsed(startedAt, now))}</strong>;
}
