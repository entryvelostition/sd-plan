// Поиск модов на Modrinth: значок, описание, есть ли версия под нашу игру.
import { CFG } from './config.js';

const enc = x => encodeURIComponent(typeof x === 'string' ? x : JSON.stringify(x));

async function get(path) {
  for (let i = 0; ; i++) {
    const r = await fetch(CFG.modrinth + path, { signal: AbortSignal.timeout(15000) });
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    if (r.status !== 429 || i > 2) throw new Error('modrinth ' + r.status);
    await new Promise(ok => setTimeout(ok, (+r.headers.get('x-ratelimit-reset') || 10) * 1000 + 500));
  }
}

const CAT = [['magic', 'magic'], ['technology', 'tech'], ['food', 'food'], ['mobs', 'adv'], ['equipment', 'adv'], ['worldgen', 'world'], ['adventure', 'adv'], ['decoration', 'decor']];
export const catOf = p => {
  const has = k => p.categories?.includes(k);
  if (!p.categories?.length) return undefined;                 // автор мода тему не указал, выберут в карточке
  return has('library') ? 'lib' : has('optimization') ? 'opt' : p.server_side === 'unsupported' ? 'look' : (CAT.find(([k]) => has(k)) || [0, 'util'])[1];
};

const brief = p => ({
  mid: p.id || p.project_id, sl: p.slug, t: p.title, d: p.description, i: p.icon_url || undefined,
  cat: catOf(p), url: 'https://modrinth.com/mod/' + p.slug,
});

/* Подсказка по списку версий из поиска; точный ответ даёт check(). */
const guess = h => (!h.versions.includes(CFG.mc) ? 'none' : h.categories.includes(CFG.loader) ? 'ok' : h.categories.includes('fabric') ? 'fabric' : 'none');

export async function search(q, n = 7) {
  const r = await get(`/search?query=${enc(q)}&limit=${n}&facets=${enc([['project_type:mod']])}`);
  return r.hits.map(h => ({ ...brief(h), hint: guess(h), dl: h.downloads }));
}
export const project = async id => { const p = await get(`/project/${enc(id)}`); return p && brief(p); };

const bare = s => s.toLowerCase().replace(/ё/g, 'е').replace(/['’`]/g, '').replace(/[[(][^\])]*[\])]/g, ' ').replace(/^\s*the\s+/, '')
  .replace(/\b(neoforge|forge|fabric|quilt|mod)\b/g, ' ').replace(/&/g, ' and ').replace(/[^a-zа-я0-9]+/g, '');
export const norm = s => bare(s || '') || (s || '').toLowerCase().trim();

/* Берём находку сами, только если совпало название: по похожим легко попасть в чужой аддон. */
export function sure(q, hits) {
  const n = norm(q);
  return hits.find(h => norm(h.t) === n) || hits.find(h => norm(h.sl) === n) || null;
}

/* Есть ли файл под нашу версию игры и что он требует. */
export async function check(mid) {
  const ask = loader => get(`/project/${enc(mid)}/version?loaders=${enc([loader])}&game_versions=${enc([CFG.mc])}&include_changelog=false`);
  let list = await ask(CFG.loader), comp = 'ok';
  if (!list?.length) { list = await ask('fabric'); comp = list?.length ? 'fabric' : 'none'; }
  if (comp === 'none') return { comp, ver: undefined, need: [] };
  const need = [...new Set((list[0].dependencies || []).filter(d => d.dependency_type === 'required' && d.project_id).map(d => d.project_id))];
  return { comp, ver: list[0].version_number, need };
}
export async function titles(ids) {
  if (!ids.length) return [];
  return ((await get(`/projects?ids=${enc(ids)}`)) || []).map(p => ({ mid: p.id, t: p.title }));
}
