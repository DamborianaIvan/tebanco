import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import * as m from 'motion/react-m';
import { localDate, stakeOf, summarize } from '../../../shared/ledger.js';
import { dateTime, duration, fmt, signed, usd } from '../lib/format.js';
import { download, exportCsv } from '../lib/exports.js';
import { History } from './History.jsx';
import { SessionClock } from './SessionClock.jsx';
import { LedgerDialog } from './LedgerDialog.jsx';

const PerformanceChart = lazy(() => import('./PerformanceChart.jsx'));

function Stats({ summary, stake }) {
  const { balance, play, bonuses, seconds, fees, games } = summary;
  const cards = [
    ['Banca actual', usd(balance), Math.max(0, Math.floor(balance / stake)) + ' entradas de ' + usd(stake), balance < 0 ? 'negative' : 'positive'],
    ['Resultado neto', signed(play + bonuses), 'Incluye ' + usd(bonuses) + ' en bonos', play + bonuses < 0 ? 'negative' : ''],
    ['ROI de juego', fees ? fmt.format(100 * play / fees) + '%' : '—', 'Premios menos entradas, sin bonos', play < 0 ? 'negative' : ''],
    ['Partidas', games.toLocaleString('es-AR'), duration(seconds) + ' de juego', '']
  ];

  return <section className="stats" aria-label="Resumen">
    {cards.map(([title, value, detail, tone]) => <article className="surface stat" key={title}>
      <h2>{title}</h2><strong className={tone}>{value}</strong><small>{detail}</small>
    </article>)}
  </section>;
}

function Risk({ summary, limit }) {
  const { play, seconds, drawdown, fees, prizes } = summary;
  const loss = Math.max(0, -play);
  const reached = loss >= limit;
  const rows = [
    ['Límite de pérdida', usd(limit)],
    ['Resultado de juego / hora', seconds ? signed(Math.round(play * 3600 / seconds)) : '—'],
    ['Mayor caída de juego', usd(drawdown)],
    ['Entradas acumuladas', usd(fees)],
    ['Premios acumulados', usd(prizes)]
  ];
  return <section className={'surface risk' + (reached ? ' risk-warning' : '')}>
    <h2>Control de banca</h2>
    <p className={reached ? 'negative' : 'muted'}>{reached ? 'Límite alcanzado. Pausá y revisá tus sesiones.' : usd(limit - loss) + ' hasta el límite de pérdida.'}</p>
    <meter aria-label="Porcentaje del límite de pérdida utilizado" min={0} max={1} value={Math.min(1, loss / limit)}/>
    <dl>{rows.map(([label, amount]) => <div key={label}><dt>{label}</dt><dd>{amount}</dd></div>)}</dl>
  </section>;
}

export function Dashboard({ ledger, save, busy, stale, refresh }) {
  const { start, records } = ledger;
  const stake = stakeOf(ledger);
  const summary = useMemo(() => summarize({ start, records }), [start, records]);
  const [dialog, open] = useState(null);
  const [notice, setNotice] = useState('');
  const onExport = useCallback(() => exportCsv(ledger, 'pokerstars'), [ledger]);

  async function apply(next, message) {
    await save(next);
    open(null);
    setNotice(message);
  }

  return <m.main className="dashboard" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
    <div className="page-heading">
      <div><h1>Mi banca</h1><p>PokerStars · Spin &amp; Go · {usd(stake)}</p></div>
      <div className="actions">
        <button disabled={busy} onClick={() => open({ kind: 'settings' })}>Configuración</button>
        {!ledger.active && <button className="primary" disabled={busy || stale} onClick={() => open({ kind: 'start' })}>Iniciar sesión</button>}
      </div>
    </div>
    {notice && <p className="notice" role="status">{notice}</p>}
    {stale && <div className="surface notice section-heading" role="status">
      <p>Actualizá la banca para verificar los últimos cambios.</p>
      <button onClick={refresh} disabled={busy}>Actualizar banca</button>
    </div>}
    {ledger.active && <m.section className="surface active-session" aria-labelledby="active-title" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <div>
        <h2 id="active-title">Sesión en curso</h2>
        <p className="muted">Entrada {usd(stakeOf(ledger.active))} · Apertura {usd(ledger.active.opening)} · {dateTime.format(ledger.active.startedAt)}</p>
      </div>
      <SessionClock key={ledger.active.startedAt} startedAt={ledger.active.startedAt} />
      <div className="actions">
        <button className="primary" disabled={busy || stale} onClick={() => open({
          kind: 'entry', type: 'timed', timing: { ...ledger.active, endedAt: Math.max(ledger.active.startedAt, Date.now()) }
        })}>Cerrar sesión</button>
        <button className="quiet" disabled={busy || stale} onClick={() => open({ kind: 'discard' })}>Descartar</button>
      </div>
    </m.section>}
    <Stats summary={summary} stake={stake} />
    <div className="analysis-grid">
      <Suspense fallback={<section className="surface chart-panel"><h2>Evolución</h2><p className="chart-slot empty" role="status">Cargando gráfico…</p></section>}>
        <PerformanceChart summary={summary} />
      </Suspense>
      <Risk summary={summary} limit={ledger.limit} />
    </div>
    <History summary={summary} busy={busy || stale} open={open} onExport={onExport} />
    {dialog && <LedgerDialog
      dialog={dialog} ledger={ledger} balance={summary.balance} busy={busy} stale={stale}
      apply={apply} dismiss={() => open(null)}
      exportBackup={() => download('tebanco-' + localDate() + '.json', JSON.stringify(ledger, null, 2), 'application/json')}
    />}
  </m.main>;
}
