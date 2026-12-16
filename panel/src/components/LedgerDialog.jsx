import { useEffect, useRef, useState } from 'react';
import { LEGACY_STAKE, calculatedPrizes, elapsed, goodInt, localDate, stakeOf, upgrade, valid, validLegacy } from '../../../shared/ledger.js';
import { cents, duration, signed, usd } from '../lib/format.js';
import { exportCsv } from '../lib/exports.js';

const maxUsd = 10000000;

function Amount({ name, label, initial, min = 0, help }) {
  return <label>{label}
    {help && <small>{help}</small>}
    <input name={name} type="number" min={min} max={maxUsd} step="0.01" defaultValue={initial} required/>
  </label>;
}

function EntryFields({ type, timing, record, stake }) {
  const movement = type === 'movement';
  const [preview, setPreview] = useState(() => record?.games ? {
    games: record.games, prizes: record.prizes, stake
  } : null);

  function updatePreview(event) {
    if (movement || !['stake', 'games', 'closing', 'cashFlow', 'bonuses', 'prizes'].includes(event.target.name)) return;
    const fields = new FormData(event.target.form);
    const games = Number(fields.get('games'));
    const entryStake = timing ? stake : cents(fields.get('stake'));
    const closing = fields.get('closing');
    const prizes = timing
      ? closing === '' ? null : calculatedPrizes({ ...timing, closing: cents(closing), cashFlow: cents(fields.get('cashFlow')) }, games, cents(fields.get('bonuses')), entryStake)
      : cents(fields.get('prizes'));
    setPreview(goodInt(games, 1, 10000) && goodInt(entryStake, 1) ? { games, prizes, stake: entryStake } : null);
  }

  return <>
    {timing && <p className="muted">Entrada {usd(stake)} · Apertura {usd(timing.opening)} · Duración {duration(elapsed(timing.startedAt, timing.endedAt))}</p>}
    <div className="fields" onInput={updatePreview}>
      {!timing && <label>Fecha<input type="date" name="date" defaultValue={record?.date ?? localDate()} required/></label>}
      {movement ? <>
        <label>Tipo<select name="type" defaultValue={record?.type ?? 'deposit'}>
          <option value="deposit">Depósito</option><option value="withdrawal">Retiro</option><option value="bonus">Bono / rakeback</option>
        </select></label>
        <Amount name="amount" label="Importe (USD)" initial={record ? record.amount / 100 : undefined} min={0.01}/>
      </> : <>
        <label>Partidas<input name="games" type="number" min={1} max={10000} defaultValue={record?.games} required/></label>
        {timing ? <>
          <Amount name="closing" label="Saldo final en PokerStars (USD)" initial={timing.closing === undefined ? undefined : timing.closing / 100}/>
          <Amount name="cashFlow" label="Depósitos menos retiros (USD)" initial={(timing.cashFlow ?? 0) / 100} min={-maxUsd} help="Ingresá un importe negativo para un retiro. Registrá estos movimientos una sola vez, acá."/>
        </> : <>
          <Amount name="stake" label="Stake de la sesión (USD)" initial={stake / 100} min={0.01}/>
          <label>Minutos jugados<input name="minutes" type="number" min={1} max={1440} defaultValue={record?.minutes} required/></label>
          <Amount name="prizes" label="Premios brutos (USD)" initial={(record?.prizes ?? 0) / 100}/>
        </>}
        <Amount name="bonuses" label="Bonos cobrados (USD)" initial={(record?.bonuses ?? 0) / 100}/>
      </>}
      <label className="full">Notas o manos para revisar<textarea name="notes" rows={3} maxLength={1200} defaultValue={record?.notes}/></label>
    </div>
    {preview && <p className="muted">
      Entradas {usd(preview.games * preview.stake)}
      {preview.prizes !== null && <> · Resultado de juego {signed(preview.prizes - preview.games * preview.stake)}</>}
      {timing && preview.prizes !== null && <> · Premios calculados {usd(preview.prizes)}</>}
    </p>}
  </>;
}

function saveEntry(fields, { type, timing, record }, ledger, stake) {
  const sessionTiming = record?.timing ?? timing;
  const base = {
    id: record?.id ?? globalThis.crypto.randomUUID(),
    date: sessionTiming ? localDate(sessionTiming.endedAt) : fields.get('date'),
    notes: fields.get('notes').trim()
  };
  let entry;
  if (type === 'movement') {
    entry = { ...base, type: fields.get('type'), amount: cents(fields.get('amount')) };
  } else {
    const games = Number(fields.get('games'));
    const bonuses = cents(fields.get('bonuses'));
    const session = { ...base, type: 'session', games, bonuses, stake: sessionTiming ? stake : cents(fields.get('stake')) };
    if (sessionTiming) {
      const { startedAt, endedAt, opening } = sessionTiming;
      const timing = { startedAt, endedAt, opening, closing: cents(fields.get('closing')), cashFlow: cents(fields.get('cashFlow')) };
      const prizes = calculatedPrizes(timing, games, bonuses, session.stake);
      if (prizes < 0) throw new Error('Los saldos y movimientos implican premios negativos. Revisá las partidas, los bonos y los importes.');
      entry = { ...session, timing, prizes };
    } else {
      entry = { ...session, minutes: Number(fields.get('minutes')), prizes: cents(fields.get('prizes')) };
    }
  }

  const records = record ? ledger.records.map(item => item.id === record.id ? entry : item) : [...ledger.records, entry];
  const closing = Boolean(timing) && !record;
  return [{ ...ledger, records, active: closing ? null : ledger.active }, record ? 'Registro actualizado.' : closing ? 'Sesión cerrada.' : 'Registro guardado.'];
}

const titles = {
  start: 'Iniciar sesión', settings: 'Configuración', delete: 'Borrar registro', discard: 'Descartar sesión'
};

export function LedgerDialog({ dialog, ledger, balance, busy, stale, apply, dismiss, exportBackup }) {
  const element = useRef(null);
  const fileInput = useRef(null);
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);
  const { kind, type, timing, record } = dialog;
  const currentStake = stakeOf(ledger);
  const entryStake = stakeOf(record ?? timing ?? ledger);
  const settings = kind === 'settings';
  const entry = kind === 'entry';
  const destructive = kind === 'delete' || kind === 'discard';
  const blocked = busy || importing;
  const title = titles[kind] ?? (record ? 'Editar registro' : timing ? 'Cerrar sesión' : type === 'manual' ? 'Registrar sesión anterior' : 'Registrar movimiento');
  const submit = kind === 'start' ? 'Empezar a contar' : timing ? 'Guardar y cerrar sesión' : destructive ? title : settings ? 'Guardar cambios' : 'Guardar registro';

  useEffect(() => {
    const modal = element.current;
    modal.showModal();
    return () => modal.close();
  }, []);

  async function onSubmit(event) {
    event.preventDefault();
    if (blocked || stale) return;
    const fields = new FormData(event.currentTarget);
    setError('');
    try {
      if (entry) await apply(...saveEntry(fields, dialog, ledger, entryStake));
      if (kind === 'start') {
        await apply({ ...ledger, active: { startedAt: Date.now(), opening: cents(fields.get('opening')), stake: currentStake } }, 'Sesión iniciada.');
      }
      if (kind === 'discard') await apply({ ...ledger, active: null }, 'Sesión descartada.');
      if (kind === 'delete') await apply({ ...ledger, records: ledger.records.filter(item => item.id !== record.id) }, 'Registro borrado.');
      if (settings) {
        const start = cents(fields.get('start'));
        const limit = cents(fields.get('limit'));
        const stake = cents(fields.get('stake'));
        if (limit > start) throw new Error('El límite de pérdida debe ser igual o menor que la banca inicial.');
        await apply({ ...ledger, start, limit, stake }, 'Configuración guardada.');
      }
    } catch (failure) {
      setError(failure.message);
    }
  }

  async function restore(event) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || blocked || stale) return;
    setImporting(true);
    setError('');
    try {
      if (file.size > 8 * 1024 * 1024) throw new Error('La copia supera el tamaño máximo admitido.');
      let backup;
      try {
        backup = upgrade(JSON.parse(await file.text()));
      } catch {
        throw new Error('El archivo no contiene una copia JSON válida.');
      }
      const legacy = validLegacy(backup);
      if (!legacy && !valid(backup)) throw new Error('La copia contiene datos incompatibles con Tebanco.');
      const question = legacy
        ? ledger.legacy ? '¿Reemplazar el archivo de GGPoker?' : '¿Importar la copia al archivo de GGPoker?'
        : '¿Reemplazar el historial, la sesión en curso y la configuración con esta copia?';
      if (!window.confirm(question)) return;
      await apply(legacy ? { ...ledger, legacy: backup } : backup, legacy ? 'Historial de GGPoker importado.' : 'Copia restaurada.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setImporting(false);
    }
  }

  return <dialog ref={element} aria-labelledby="dialog-title" onCancel={event => {
    event.preventDefault();
    if (!blocked) dismiss();
  }}>
    <h2 id="dialog-title">{title}</h2>
    <form onSubmit={onSubmit}>
      <fieldset disabled={blocked} className="dialog-body">
        {entry && <EntryFields type={type} timing={record?.timing ?? timing} record={record} stake={entryStake}/>}
        {kind === 'start' && <>
          <p className="muted">Entrada {usd(currentStake)} por partida</p>
          <Amount name="opening" label="Saldo de apertura en PokerStars (USD)" initial={Math.max(0, balance) / 100}/>
          <p className="muted">Si el saldo difiere de la banca, la diferencia se registra como ajuste al cerrar la sesión.</p>
        </>}
        {kind === 'discard' && <p>El cronómetro se reiniciará y esta sesión quedará fuera del historial.</p>}
        {kind === 'delete' && <p>Este registro se quitará del historial y se recalculará la banca.</p>}
        {settings && <>
          <div className="fields">
            <Amount name="stake" label="Stake actual (USD)" initial={currentStake / 100} min={0.01} help="Se aplica al iniciar la próxima sesión."/>
            <Amount name="start" label="Banca inicial (USD)" initial={ledger.start / 100} min={0.01}/>
            <Amount name="limit" label="Límite de pérdida (USD)" initial={ledger.limit / 100} min={0.01}/>
          </div>
          <p className="muted">El límite se compara con el resultado de juego acumulado, sin bonos ni movimientos de saldo.</p>
        </>}
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      {stale && <p className="muted">Cerrá este diálogo y actualizá la banca.</p>}
      <div className="actions dialog-actions">
        <button type="button" onClick={dismiss} disabled={blocked}>Cancelar</button>
        <button className={destructive ? 'danger' : 'primary'} disabled={blocked || stale}>
          {busy ? 'Guardando…' : submit}
        </button>
      </div>
    </form>
    {settings && <div className="backup">
      <h3>Copias de respaldo</h3>
      <div className="actions">
        <button onClick={exportBackup} disabled={blocked}>Exportar copia JSON</button>
        <button onClick={() => fileInput.current.click()} disabled={blocked || stale}>Restaurar copia</button>
        <input ref={fileInput} onChange={restore} type="file" accept=".json,application/json" hidden/>
      </div>
      {Boolean(ledger.legacy?.records.length) && <>
        <p className="muted">GGPoker · {usd(LEGACY_STAKE)} por entrada · {ledger.legacy.records.length} {ledger.legacy.records.length === 1 ? 'registro' : 'registros'}</p>
        <button disabled={blocked} onClick={() => exportCsv(ledger.legacy, 'ggpoker')}>Exportar historial de GGPoker</button>
      </>}
    </div>}
  </dialog>;
}
