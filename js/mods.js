// Добавление модов: по названию, ссылке или целым списком; остальное доспрашиваем у Modrinth.
import { S, bump, create, act, fill, push } from './store.js';
import { toast, titleOf, stateName } from './nav.js';
import * as mr from './modrinth.js';
import { count } from './util.js';

/* «1. Ice and Fire — драконы https://…», имя jar-файла или просто ссылка */
export function readLine(line) {
  let x = line.replace(/^\s*(?:[-*•–—+]|\d+[.)])\s+/, '').trim(), note = '';
  const url = x.match(/https?:\/\/[^\s<>"']+/)?.[0].replace(/[).,;\]]+$/, '');
  if (url) x = x.replace(url, ' ').replace(/[\s()[\]—–:|-]+$/, '').trim();
  const cut = x.match(/^(.{2,}?)\s+[—–-]\s+(.+)$/);
  if (cut) [, x, note] = cut;
  if (/\.jar\b/i.test(x) || /^\S+[-_]v?\d\S*$/.test(x)) {
    x = x.replace(/\.jar.*$/i, '').replace(/[-_+](?:(?:neo)?forge|fabric|mc)?[-_+]?v?\d.*$/i, '').replace(/[-_](?:neoforge|forge|fabric)$/i, '').replace(/[-_]+/g, ' ').trim();
  }
  const [, site, slug] = url?.match(/(modrinth|curseforge)\.com\/(?:minecraft\/)?[\w-]+\/([\w!@$()`.+,"-]+)/i) || [];
  if (!x && slug) x = slug.replace(/[-_]+/g, ' ').replace(/^./, c => c.toUpperCase());
  if (!x && url) x = url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60);
  return x ? { t: x.slice(0, 120), note: note || undefined, url, slug: site?.toLowerCase() === 'modrinth' ? slug : undefined } : null;
}

const spot = m => (m.inst && m.s === 'done' ? 'уже в сборке' : `уже есть: ${stateName('mods', m)}`);
const same = (a, t) => mr.norm(a.t) === mr.norm(t);
export const have = (t, mid, not) => Object.values(S.view.mods).find(m => m.id !== not && (mid ? m.mid === mid : same(m, t)));

/* Мод уже есть: переносим решение на него. Установленный трогаем, только если его решили убрать. */
function merge(old, s, note) {
  if (old.inst && s !== 'no') return 'inst';
  if (old.s !== s) act('mods', old.id, { s, ...(note && !old.note ? { note } : {}) }, `${old.t} → ${stateName('mods', old, s)}`);
  return 'moved';
}

export function addText(text, s) {
  const lines = text.split(/\r?\n/).map(readLine).filter(Boolean), fresh = [], known = [];
  for (const x of lines) {
    if (fresh.some(y => mr.norm(y.t) === mr.norm(x.t))) continue;
    const old = have(x.t);
    if (old) { merge(old, s, x.note); known.push(old); } else fresh.push(x);
  }
  const ids = fresh.length ? create('mods', fresh.map(({ slug, ...x }) => ({ ...x, s, look: slug || 1 })),
    fresh.length === 1 ? `${fresh[0].t}: добавлен` : `Добавлено ${count(fresh.length, 'мод', 'мода', 'модов')}`) : [];
  if (known.length) toast(known.length === 1 ? `${known[0].t} ${spot(have(known[0].t) || known[0])}` : `Уже были в списке: ${known.map(m => m.t).join(', ')}`);
  look(ids);
  return ids;
}

/* Мод выбран из подсказки: всё о нём уже известно, осталось проверить версию. */
export async function addHit(hit, s) {
  const { hint, dl, ...x } = hit, old = have(x.t, x.mid) || have(x.t);
  if (old) { merge(old, s); toast(`${old.t} ${spot(S.view.mods[old.id])}`); return old.id; }
  const [id] = create('mods', [{ ...x, s }], `${x.t}: добавлен`);
  verify(id, x.mid);
  return id;
}
export function choose(id, hit) {
  const { hint, dl, ...x } = hit;
  fill('mods', id, { ...x, look: undefined, ask: undefined });
  verify(id, x.mid);
}
async function verify(id, mid) {
  try {
    const { comp, ver, need } = await mr.check(mid);
    const miss = need.filter(m => !Object.values(S.view.mods).some(x => x.mid === m && x.s !== 'no' && x.s !== 'idea'));
    const deps = (await mr.titles(miss)).filter(d => !Object.values(S.view.mods).some(x => x.inst && same(x, d.t)));
    if (S.view.mods[id]) fill('mods', id, { comp, ver, deps: deps.length ? deps : undefined });
  } catch { /* Modrinth молчит: проверим из карточки */ }
}
export const recheck = m => verify(m.id, m.mid);

/* ---------- очередь поиска ---------- */
export const L = { done: 0, all: 0 };
const queue = [];
let hands = 0;
export function look(ids) {
  for (const id of ids) if (!queue.includes(id)) { queue.push(id); L.all++; }
  while (hands < 3 && queue.length) { hands++; work(); }
  bump();
}
async function work() {
  while (queue.length) {
    await one(queue.shift()).catch(() => { /* сеть: останется пометка, доищем при следующем входе */ });
    L.done++; bump();
  }
  if (!--hands) { L.done = L.all = 0; bump(); }
}
async function one(id) {
  const m = S.view.mods[id];
  if (!m?.look) return;
  let hit = typeof m.look === 'string' ? await mr.project(m.look) : null;
  if (!hit) hit = mr.sure(m.t, await mr.search(m.t));
  if (!S.view.mods[id]) return;
  if (!hit) return fill('mods', id, { look: undefined, ask: 1 });
  const { hint, dl, ...x } = hit, old = have(x.t, x.mid, id) || Object.values(S.view.mods).find(o => o.id !== id && o.inst && same(o, x.t));
  if (old) {
    push('mods', [[[id], undefined]]);
    merge(old, m.s, m.note); toast(`${old.t} ${spot(S.view.mods[old.id])}`);
    return;
  }
  fill('mods', id, { ...x, url: m.url && !/modrinth/.test(m.url) ? m.url : x.url, look: undefined, ask: undefined });
  await verify(id, x.mid);
}
/* недоискали в прошлый раз (закрыли вкладку) — продолжаем */
export const resume = () => look(Object.values(S.view.mods).filter(m => m.look && m.by === S.me).map(m => m.id));

export function suggest(q) {
  const n = mr.norm(q);
  const mine = Object.values(S.view.mods).filter(m => mr.norm(m.t).includes(n)).sort((a, b) => a.t.length - b.t.length).slice(0, 3).map(m => ({ ...m, mine: true }));
  if (/^https?:/.test(q)) return Promise.resolve(mine);
  return mr.search(q).then(hits => [...mine, ...hits.filter(h => !mine.some(m => m.mid === h.mid))], () => mine);
}
export { titleOf };
