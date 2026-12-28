// Предметы сборки: названия и иконки. Лежат рядом с планом, скачиваются один раз и живут в кэше браузера.
import * as gh from './github.js';
import { S, bump, mem } from './store.js';
import { low } from './util.js';

export const D = { map: null, all: [], bad: false, v: '' };
const COLS = 32, sheets = {};
const version = () => S.view.meta?.cfg?.assets || '0';

async function asset(path, type) {
  const label = new URL(`_assets/${path}?v=${version()}`, location.origin + location.pathname).href; // метка в кэше, по сети не запрашивается
  let box = null;
  try { box = await caches.open('sdplan'); const hit = await box.match(label); if (hit) return new Blob([await hit.arrayBuffer()], { type }); } catch { /* кэш недоступен */ }
  const b = new Blob([await (await gh.blob('assets/' + path)).arrayBuffer()], { type });
  try { await box?.put(label, new Response(b)); } catch { /* нет места */ }
  return b;
}

let loading = null;
export const loadItems = () => loading ||= load().finally(() => { loading = null; });
async function load() {
  const v = version();
  if (!S.view.meta?.cfg || D.v === v) return;
  D.bad = false;
  try {
    const { ns } = JSON.parse(await (await asset('items.json', 'application/json')).text()), map = {}, all = [];
    for (const [k, { t, i }] of Object.entries(ns)) {
      i.forEach(([path, name, en, ok], n) => {
        const x = { id: `${k}:${path}`, name, en: en || '', ns: k, mod: t, c: ok === 0 ? -1 : n % COLS, r: Math.floor(n / COLS) };
        x.key = low(`${name} ${x.en} ${path.replace(/_/g, ' ')}`); x.at = low(`${k} ${t}`).replace(/[^a-zа-я0-9]+/g, '');
        map[x.id] = x; all.push(x);
      });
    }
    Object.keys(sheets).forEach(k => delete sheets[k]);
    D.map = map; D.all = all; D.v = v;
    /* прошлая версия предметов в кэше больше не нужна */
    caches.open('sdplan').then(async b => { for (const r of await b.keys()) if (!r.url.endsWith('?v=' + v)) b.delete(r); }).catch(() => {});
  } catch { D.bad = true; setTimeout(loadItems, 20000); }
  bump();
}

/* адрес картинки со всеми иконками мода; пока её нет — null, экран перерисуется сам */
export function sheet(ns) {
  if (sheets[ns]) return sheets[ns].url || null;
  sheets[ns] = {};
  asset(`icons/${ns}.webp`, 'image/webp').then(b => { sheets[ns].url = URL.createObjectURL(b); bump(); }, () => setTimeout(() => { delete sheets[ns]; bump(); }, 15000));
  return null;
}

/* предмет — это id игры, «~свой текст» для того, чего ещё нет, или «#тег» */
export const nameOf = i => (!i ? '' : i[0] === '~' ? i.slice(1) : D.map?.[i]?.name || (i[0] === '#' ? i : i.split(':').pop().replace(/_/g, ' ')));
export const nsOf = i => (i && i[0] !== '~' && i[0] !== '#' ? i.split(':')[0] : null);

/* как в JEI: слова ищутся в названии и id, @мод оставляет предметы одного мода */
export function find(q, limit = 60) {
  const parts = low(q).split(/\s+/).filter(Boolean), at = parts.filter(p => p[0] === '@').map(p => p.slice(1)), words = parts.filter(p => p[0] !== '@');
  if (!words.length && !at.some(Boolean)) return [];
  const scan = (words, miss) => {
    const whole = words.join(' '), out = [];
    for (const x of D.all) {
      if (at.some(a => !x.at.includes(a)) || words.some(w => miss(x, w))) continue;
      const name = low(x.name), en = low(x.en);
      const score = name === whole || en === whole ? 0 : name.startsWith(whole) || en.startsWith(whole) ? 1 : (' ' + x.key).includes(' ' + whole) ? 2 : 3;
      out.push([score * 100 + Math.min(name.length, 99) - (x.ns === 'minecraft' ? 3 : 0), x]);
    }
    return out.sort((a, b) => a[0] - b[0]).slice(0, limit).map(x => x[1]);
  };
  const hits = scan(words, (x, w) => !x.key.includes(w) && !x.id.includes(w));
  /* «точный механизм» — это «Механизм точности»: дословно не нашлось, сравниваем начала слов */
  return hits.length ? hits : scan(words.map(w => (w.length > 4 ? w.slice(0, Math.max(4, w.length - 3)) : w)), (x, w) => !(' ' + x.key).includes(' ' + w));
}

export const recent = () => mem.get('recent', []);
export function used(i) { mem.set('recent', [i, ...recent().filter(x => x !== i)].slice(0, 27)); }
