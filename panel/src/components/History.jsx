import { memo, useState } from 'react';
import { bonus, categories, cost, delta, sessionSeconds, stakeOf } from '../../../shared/ledger.js';
import { dateTime, displayDate, duration, signed, usd } from '../lib/format.js';

const pageSize = 15;

export const History = memo(function History({ summary, busy, open, onExport }) {
  const [page, setPage] = useState(0);
  const count = summary.ordered.length;
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const current = Math.min(page, pages - 1);
  const end = count - current * pageSize;
  const start = Math.max(0, end - pageSize);
  const entries = summary.ordered.slice(start, end).reverse();

  return <section className="surface history" aria-labelledby="history-title">
    <div className="section-heading">
      <div><h2 id="history-title">Historial</h2><p className="muted">{count} {count === 1 ? 'registro' : 'registros'}</p></div>
      <div className="actions">
        <button disabled={busy} onClick={() => open({ kind: 'entry', type: 'manual' })}>Registrar sesión anterior</button>
        <button disabled={busy} onClick={() => open({ kind: 'entry', type: 'movement' })}>+ Movimiento</button>
        <button className="quiet" onClick={onExport}>Exportar CSV</button>
      </div>
    </div>
    {count === 0 ? <p className="empty">Todavía no registraste sesiones ni movimientos.</p> : <>
      <div className="table-scroll" role="region" aria-label="Registros de banca" tabIndex={0}>
        <table>
          <thead><tr>{['Fecha', 'Registro', 'Partidas', 'Duración', 'Entradas', 'Premios', 'Bonos', 'Neto', 'Notas', 'Acciones'].map(column =>
            <th scope="col" key={column}>{column}</th>
          )}</tr></thead>
          <tbody>
            {entries.map((record, index) => {
              const session = record.type === 'session';
              const timing = record.timing;
              const adjustment = timing ? timing.opening - summary.balances[end - index - 1] : 0;
              const total = delta(record);
              return <tr key={record.id}>
                <td>{displayDate(record.date)}</td>
                <td>
                  <strong>{categories[record.type]}</strong>
                  {timing && <small className="record-details">
                    {dateTime.format(timing.startedAt)} — {dateTime.format(timing.endedAt)}<br/>
                    Apertura {usd(timing.opening)} · Cierre {usd(timing.closing)}
                    {Boolean(adjustment) && <><br/>Ajuste de apertura {signed(adjustment)}</>}
                    {Boolean(timing.cashFlow) && <><br/>Depósitos / retiros {signed(timing.cashFlow)}</>}
                  </small>}
                </td>
                <td>{session ? record.games : '—'}</td>
                <td>{session ? duration(sessionSeconds(record)) : '—'}</td>
                <td>{session ? <>{usd(cost(record))}<small className="record-details">{usd(stakeOf(record))} por partida</small></> : '—'}</td>
                <td>{session ? usd(record.prizes) : '—'}</td>
                <td>{session || record.type === 'bonus' ? usd(bonus(record)) : '—'}</td>
                <td className={total < 0 ? 'negative' : total > 0 ? 'positive' : ''}>{signed(total)}</td>
                <td className="notes">{record.notes || '—'}</td>
                <td><div className="actions">
                  <button className="quiet" disabled={busy} onClick={() => open({ kind: 'entry', type: timing ? 'timed' : session ? 'manual' : 'movement', record })}>Editar</button>
                  <button className="quiet negative" disabled={busy} onClick={() => open({ kind: 'delete', record })}>Borrar</button>
                </div></td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      {pages > 1 && <div className="pagination" aria-label="Páginas del historial">
        <button disabled={current === 0} onClick={() => setPage(current - 1)}>Anterior</button>
        <span aria-live="polite">{current + 1} / {pages}</span>
        <button disabled={current + 1 === pages} onClick={() => setPage(current + 1)}>Siguiente</button>
      </div>}
    </>}
  </section>;
});
