export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => (b % 36).toString(36)).join('');

export const plural = (n, one, few, many) => {
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many;
};
export const count = (n, ...words) => `${n} ${plural(n, ...words)}`;

export const low = s => (s || '').toLowerCase().replace(/ё/g, 'е');
export const sleep = ms => new Promise(r => setTimeout(r, ms));

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const midnight = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export function day(ts) {
  const d = new Date(ts), now = new Date(), ago = Math.round((midnight(now) - midnight(d)) / 864e5);
  if (ago === 0) return 'сегодня';
  if (ago === 1) return 'вчера';
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() === now.getFullYear() ? '' : ' ' + d.getFullYear()}`;
}
export const clock = ts => new Date(ts).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
export function when(ts) {
  const min = Math.round((Date.now() - ts) / 6e4);
  if (min < 1) return 'только что';
  if (min < 60) return `${min} мин назад`;
  return `${day(ts)} в ${clock(ts)}`;
}

/* ссылки из чужих данных открываем только по https */
export const safe = u => (/^https?:\/\//i.test(u || '') ? u : undefined);

/* base64 для ссылки-приглашения и файлов GitHub */
const bytes = s => new TextEncoder().encode(s);
export const to64 = text => bytes64(bytes(text));
export function bytes64(b) {
  let out = '';
  for (let i = 0; i < b.length; i += 0x8000) out += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(out);
}
export const from64 = s => new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0)));
export const toUrl64 = t => to64(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromUrl64 = s => from64(s.replace(/-/g, '+').replace(/_/g, '/'));
