const STAKE = 50;
const LEGACY_STAKE = 25;
const defaults = () => ({version: 3, start: 2000, limit: 500, records: [], legacy: null, active: null});
const goodInt = (value, min, max = 1e9) => Number.isSafeInteger(value) && value >= min && value <= max;
const stakeOf = (entry, fallback = STAKE) => entry.stake ?? fallback;
const validStake = stake => stake === undefined || goodInt(stake, 1);
const categories = {deposit: 'Depósito', withdrawal: 'Retiro', bonus: 'Bono / rakeback', session: 'Sesión'};
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const timeZone = 'America/Argentina/Buenos_Aires';
const dateFormat = new Intl.DateTimeFormat('en-CA', {timeZone, year:'numeric', month:'2-digit', day:'2-digit'});
const localDate = (at = Date.now()) => dateFormat.format(at);
const elapsed = (start, end) => Math.max(0, Math.floor((end - start) / 1000));
const sessionSeconds = r => r.timing ? elapsed(r.timing.startedAt, r.timing.endedAt) : r.minutes * 60;
const cost = (r, stake = STAKE) => r.type === 'session' ? r.games * stakeOf(r, stake) : 0;
const gameNet = (r, stake = STAKE) => r.type === 'session' ? r.prizes - cost(r, stake) : 0;
const bonus = r => r.type === 'session' ? r.bonuses : r.type === 'bonus' ? r.amount : 0;
const delta = (r, stake = STAKE) => r.type === 'deposit' ? r.amount : r.type === 'withdrawal' ? -r.amount : gameNet(r, stake) + bonus(r);
const calculatedPrizes = (timing, games, bonuses, stake = STAKE) => timing.closing - timing.opening - timing.cashFlow - bonuses + games * stake;
const validOpening = timing => timing && goodInt(timing.startedAt, 1, 253402300799999) && goodInt(timing.opening, 0);

function validLedger(data, timed = false) {
  if (!data || !goodInt(data.start, 1) || !goodInt(data.limit, 1, data.start) || !Array.isArray(data.records)) return false;
  const ids = new Set();
  return data.records.every(r => {
    if (!r || !Object.hasOwn(categories, r.type) || !isDate(r.date) ||
        typeof r.id !== 'string' || !r.id || ids.has(r.id) ||
        typeof r.notes !== 'string' || r.notes.length > 1200) return false;
    ids.add(r.id);
    if (r.type !== 'session') return r.timing === undefined && goodInt(r.amount, 1);
    if (timed ? !validStake(r.stake) : r.stake !== undefined) return false;
    if (!goodInt(r.games, 1, 10000) || !goodInt(r.bonuses, 0)) return false;
    if (r.timing === undefined) return goodInt(r.minutes, 1, 1440) && goodInt(r.prizes, 0);
    const t = r.timing;
    return timed && validOpening(t) && goodInt(t.endedAt, t.startedAt, 253402300799999) &&
      goodInt(t.closing, 0) && goodInt(t.cashFlow, -1e9) && r.date === localDate(t.endedAt) &&
      goodInt(r.prizes, 0, Number.MAX_SAFE_INTEGER) && r.prizes === calculatedPrizes(t, r.games, r.bonuses, stakeOf(r));
  });
}
const validLegacy = data => data?.version === 1 && validLedger(data);
const hasValidArchive = data => data.legacy === null || validLegacy(data.legacy);
const valid = data => data?.version === 3 && validStake(data.stake) && validLedger(data, true) && hasValidArchive(data) &&
  (data.active === null || (validOpening(data.active) && validStake(data.active.stake)));
function upgrade(data) {
  if (data?.version === 2 && validLedger(data) && hasValidArchive(data)) return {...data, version: 3, active: null};
  return data;
}

function summarize(data, stake = data.version === 1 ? LEGACY_STAKE : STAKE) {
  const ordered = data.records.slice().sort((a, b) => a.date.localeCompare(b.date));
  let balance = data.start, play = 0, peak = 0, drawdown = 0, games = 0, seconds = 0, fees = 0, prizes = 0, bonuses = 0;
  const balances = [balance];
  for (const r of ordered) {
    balance = r.timing ? r.timing.closing : balance + delta(r, stake);
    play += gameNet(r, stake);
    peak = Math.max(peak, play);
    drawdown = Math.max(drawdown, peak - play);
    fees += cost(r, stake);
    bonuses += bonus(r);
    if (r.type === 'session') {
      games += r.games;
      seconds += sessionSeconds(r);
      prizes += r.prizes;
    }
    balances.push(balance);
  }
  return {ordered, balance, play, drawdown, games, seconds, fees, prizes, bonuses, balances};
}


export { STAKE, LEGACY_STAKE, defaults, goodInt, stakeOf, categories, localDate, elapsed, sessionSeconds, cost, gameNet, bonus, delta, calculatedPrizes, validLegacy, valid, upgrade, summarize };


// Keep the original backup format while storing only fields the ledger uses.
export function cleanLedger(data) {
  const { version, start, limit } = data;
  const records = data.records.map(record => {
    const { id, type, date, notes, amount, games, prizes, bonuses, minutes, timing, stake } = record;
    const base = { id, type, date, notes };
    if (type !== 'session') return { ...base, amount };
    const session = { ...base, games, prizes, bonuses };
    if (version !== 1 && stake !== undefined) session.stake = stake;
    if (!timing) return { ...session, minutes };
    const { startedAt, endedAt, opening, closing, cashFlow } = timing;
    return { ...session, timing: { startedAt, endedAt, opening, closing, cashFlow } };
  });

  if (version === 1) return { version, start, limit, records };
  const active = data.active ? { startedAt: data.active.startedAt, opening: data.active.opening } : null;
  if (active && data.active.stake !== undefined) active.stake = data.active.stake;
  const cleaned = { version, start, limit, records, active, legacy: data.legacy ? cleanLedger(data.legacy) : null };
  if (data.stake !== undefined) cleaned.stake = data.stake;
  return cleaned;
}
