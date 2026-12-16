import { LEGACY_STAKE, STAKE, bonus, categories, cost, gameNet, localDate, sessionSeconds, stakeOf, summarize } from '../../../shared/ledger.js';
import { dateTime } from './format.js';

export function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], {type}));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const decimal = n => (n / 100).toFixed(2).replace('.', ',');
const csvCell = value => '"' + String(value).replaceAll('"', '""') + '"';
export function exportCsv(data, room) {
  const columns = ['Fecha', 'Tipo', 'Partidas', 'Minutos', 'Buy-in USD', 'Entradas USD', 'Premios USD', 'Bonos USD', 'Resultado de juego USD', 'Movimiento de banca USD', 'Banca USD', 'Notas', 'Inicio', 'Fin', 'Duración (segundos)', 'Apertura USD', 'Cierre USD', 'Depósitos netos de sesión USD', 'Ajuste de apertura USD'];
  const summary = summarize(data);
  const defaultStake = data.version === 1 ? LEGACY_STAKE : STAKE;
  const rows = summary.ordered.map((r, i) => {
    const session = r.type === 'session';
    const notes = /^\s*[=+@\-\t\r\n]/.test(r.notes) ? "'" + r.notes : r.notes;
    const t = r.timing;
    const stake = stakeOf(r, defaultStake);
    return [r.date, categories[r.type], session ? r.games : '', session ? (sessionSeconds(r) / 60).toFixed(2).replace('.', ',') : '', session ? decimal(stake) : '',
      decimal(cost(r, stake)), session ? decimal(r.prizes) : '', decimal(bonus(r)), decimal(gameNet(r, stake)),
      decimal(summary.balances[i + 1] - summary.balances[i]), decimal(summary.balances[i + 1]), notes,
      ...(t ? [dateTime.format(t.startedAt), dateTime.format(t.endedAt), sessionSeconds(r), decimal(t.opening),
        decimal(t.closing), decimal(t.cashFlow), decimal(t.opening - summary.balances[i])] : ['', '', '', '', '', '', ''])];
  });
  download('poker-' + room + '-' + localDate() + '.csv', '\ufeff' + [columns, ...rows].map(row => row.map(csvCell).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
}
