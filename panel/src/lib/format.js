export const fmt = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const usd = cents => (cents < 0 ? '−' : '') + 'USD ' + fmt.format(Math.abs(cents / 100));
export const signed = cents => (cents > 0 ? '+' : '') + usd(cents);
export const cents = value => Math.round(Number(value) * 100);
export const dateTime = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'short', timeStyle: 'short'
});
export const duration = seconds => [
  Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60
].map(number => String(number).padStart(2, '0')).join(':');
export const displayDate = iso => iso.split('-').reverse().join('/');
