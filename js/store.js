// Состояние плана: последняя версия с GitHub + свои правки, которые ещё не ушли.
// Правка — это запись в одну ячейку («у мода такого-то статус такой-то»), поэтому
// двое могут править один файл одновременно: чужое подтягивается, своё ложится сверху.
import * as gh from './github.js';
import { uid, fromUrl64, toUrl64, sleep } from './util.js';

const FILES = ['pack', 'mods', 'crafts', 'own', 'plans', 'bugs', 'meta'];
const POLL = 8000;

export const S = {
  key: '', me: '', invited: '', via: false,      // via: ключ пришёл из приглашения
  ready: false, net: 'ok', busy: false, syncing: false,
  base: {}, ops: [], raw: {}, view: { mods: {}, crafts: {}, own: {}, plans: {}, bugs: {}, meta: {} },
  seen: { all: 0, ids: {} },
};

const subs = new Set();
export const bump = () => subs.forEach(f => f());
export const subscribe = f => { subs.add(f); return () => subs.delete(f); };

/* ---------- память браузера ---------- */
export const mem = {
  get(k, or) { try { return JSON.parse(localStorage.getItem('sdplan.' + k)) ?? or; } catch { return or; } },
  set(k, v) { try { v === undefined ? localStorage.removeItem('sdplan.' + k) : localStorage.setItem('sdplan.' + k, JSON.stringify(v)); } catch { /* нет места или приватный режим */ } },
};

/* ---------- правки ---------- */
function put(o, [k, ...rest], v) {
  const n = { ...o };
  if (rest.length) n[k] = put(n[k] && typeof n[k] === 'object' ? n[k] : {}, rest, v);
  else if (v === undefined) delete n[k];
  else n[k] = v;
  return n;
}
/* правка поля у записи, которую уже удалили, не должна оживлять её обломок */
const step = (items, o) => (o.p.length > 1 && !items[o.p[0]] ? items : put(items, o.p, o.v));
const applied = f => S.ops.reduce((it, o) => (o.f === f ? step(it, o) : it), S.base[f]?.items || {});
const named = items => Object.fromEntries(Object.entries(items).map(([id, x]) => [id, { ...x, id }]));

/* Моды: установленные приходят из pack.json, решения и заметки по ним лежат в mods.json. */
function mergeMods(pack, mods) {
  const out = {}, taken = new Set();
  for (const [id, m] of Object.entries(mods)) {
    const at = pack[id] ? id : m.mid && pack[m.mid] ? m.mid : null;
    if (at) taken.add(at);
    out[id] = at ? { ...pack[at], ...m, id, inst: true } : { ...m, id };
  }
  for (const [id, p] of Object.entries(pack)) if (!taken.has(id)) out[id] = { s: 'done', ...p, id, inst: true };
  return out;
}
function derive(f) {
  S.raw[f] = applied(f);
  if (f === 'mods' || f === 'pack') S.view.mods = mergeMods(S.raw.pack || {}, S.raw.mods || {});
  else S.view[f] = named(S.raw[f]);
}

/* list: [[путь, значение], …]; note — строка для истории */
export function push(f, list, note) {
  note = note?.replace(/\s+/g, ' ');
  for (const [p, v] of list) {
    const same = p.join('/');
    S.ops = S.ops.filter(o => o.busy || o.f !== f || o.p.join('/') !== same);
    S.ops.push({ f, p, v, m: note });
  }
  keepOps(); derive(f); bump(); later();
}
export function edit(f, id, list, note) {
  const stamp = [[[id, 'u'], Date.now()], [[id, 'ub'], S.me]];
  const own = list.map(([p, v]) => [[id, ...p], v]);
  if (f === 'mods' && !S.raw.mods[id]) {
    /* установленный мод ещё никто не трогал: заводим для него запись в mods.json */
    const { t, d, i, sl, url, cat, mid, s } = S.view.mods[id];
    push(f, [[[id], { t, d, i, sl, url, cat, mid, s }], ...own, ...stamp], note);
  } else push(f, [...own, ...stamp], note);
}
export const act = (f, id, patch, note) => edit(f, id, Object.entries(patch).map(([k, v]) => [[k], v]), note);
/* тихая правка: справочные данные с Modrinth, никого не отмечаем автором */
export const fill = (f, id, patch) => push(f, Object.entries(patch).map(([k, v]) => [[id, k], v]));

export function create(f, list, note) {
  const now = Date.now(), ids = [];
  push(f, list.map((x, i) => {
    const id = x.id || uid(), { id: _, ...rest } = x;
    ids.push(id);
    return [[id], { at: now - i, by: S.me, u: now, ub: S.me, ...rest }];
  }), note);
  return ids;
}
export function remove(f, id, note) {
  const old = S.raw[f][id];
  push(f, [[[id], undefined]], note);
  return () => push(f, [[[id], old]], note + ' (вернули)');
}

/* ---------- «новое»: что поменял другой после моего последнего взгляда ---------- */
export const isNew = x => !!x.ub && x.ub !== S.me && x.u > Math.max(S.seen.all, S.seen.ids[x.id] || 0);
export function see(id) { S.seen.ids[id] = Date.now(); mem.set('seen', S.seen); }
export function seeAll() { S.seen = { all: Date.now(), ids: {} }; mem.set('seen', S.seen); bump(); }

/* ---------- очередь в памяти: закрытая вкладка не теряет правок ---------- */
const tab = uid();
const keepOps = () => mem.set('ops.' + tab, S.ops.length ? S.ops.map(({ busy, ...o }) => o) : undefined);
navigator.locks?.request('sdplan-' + tab, () => new Promise(() => {}));
async function adoptOps() {
  const others = Object.keys(localStorage).map(k => k.match(/^sdplan\.ops\.(.+)$/)?.[1]).filter(t => t && t !== tab);
  if (!others.length || !navigator.locks) return;
  const live = new Set((await navigator.locks.query()).held.map(l => l.name));
  const left = others.filter(t => !live.has('sdplan-' + t));
  if (!left.length) return;
  for (const t of left) { S.ops = [...mem.get('ops.' + t, []), ...S.ops]; mem.set('ops.' + t); }
  keepOps(); FILES.forEach(derive); bump(); later();
}

/* ---------- обмен с GitHub ---------- */
const dump = d => `{"rev":${d.rev},"items":{\n${Object.entries(d.items).map(([k, v]) => JSON.stringify(k) + ':' + JSON.stringify(v)).join(',\n')}\n}}\n`;
const keepBase = () => mem.set('base', S.base);
let etag = null, polling = false, flushing = false, timer = 0, back = 0;
const sent = [];

async function pull(f) {
  const r = await gh.read(`data/${f}.json`);
  const d = r ? JSON.parse(r.text) : { rev: 0, items: {} };
  const b = S.base[f];
  /* сразу после записи GitHub может отдать копию старше нашей; если она старше и позже, план откатили нарочно */
  if (b && d.rev < b.rev && Date.now() - (b.at || 0) < 30000) return false;
  S.base[f] = { sha: r?.sha, rev: d.rev, items: d.items, at: Date.now() };
  derive(f);
  return true;
}

export async function poll() {
  if (polling || !S.key) return;
  polling = true;
  try {
    const l = await gh.list('data', etag);
    if (l) {
      const stale = FILES.filter(f => l.files[f + '.json'] !== S.base[f]?.sha || !S.base[f]);
      let all = true;
      if (stale.length) { S.syncing = true; bump(); all = (await Promise.all(stale.map(pull))).every(Boolean); keepBase(); }
      etag = all ? l.etag : null;      // что-то отложили — в следующий раз спросим заново
    }
    if (S.net !== 'ok') { S.net = 'ok'; later(); }
    S.ready = true;
  } catch (e) { fail(e); }
  polling = S.syncing = false;
  bump();
}

/* GitHub не любит больше 500 записей в час: при долгой серии пишем пачками покрупнее */
function later(ms) {
  clearTimeout(timer);
  const hour = sent.filter(t => t > Date.now() - 6e5).length;
  timer = setTimeout(flush, ms ?? (hour > 60 ? 9000 : 1200));
}
function words(batch) {
  const m = [...new Set(batch.map(o => o.m).filter(Boolean))];
  return m.length > 1 ? `${m[0]} и ещё ${m.length - 1}\n\n${m.join('\n')}` : m[0] || 'Справка по модам';
}
export async function flush() {
  if (flushing || !S.key || !S.ops.length) return;
  flushing = S.busy = true; bump();
  try {
    while (S.ops.length) {
      const f = S.ops[0].f, batch = S.ops.filter(o => o.f === f);
      batch.forEach(o => { o.busy = true; });
      for (let i = 0; ; i++) {
        if (!S.base[f]) await pull(f);
        const b = S.base[f], next = { rev: b.rev + 1, items: batch.reduce(step, b.items), at: Date.now() };
        try {
          next.sha = await gh.write(`data/${f}.json`, dump(next), b.sha, words(batch), S.me);
          S.base[f] = next; sent.push(Date.now()); etag = null;      // метка была про файлы до нашей записи
          break;
        } catch (e) {
          if (e.kind !== 'conflict' || i > 7) throw e;
          await sleep(150 + Math.random() * 500 * (i + 1));
          await pull(f);
        }
      }
      S.ops = S.ops.filter(o => !batch.includes(o));
      keepOps(); keepBase(); derive(f); bump();
    }
    S.net = 'ok'; back = 0;
  } catch (e) {
    S.ops.forEach(o => { delete o.busy; });
    fail(e);
  }
  flushing = S.busy = false; bump();
}
function fail(e) {
  S.net = e.kind || 'net';
  if (!e.kind) console.error(e);
  if (S.net === 'conflict') S.net = 'net';
  back = Math.min(60000, Math.max(5000, back * 2));
  if (S.net === 'net' || S.net === 'limit') later(e.wait || back);
}

/* ---------- вход ---------- */
export const inviteLink = name => `${location.origin}${location.pathname}#join=${toUrl64(JSON.stringify({ k: S.key, n: name || undefined }))}`;

export async function login(key) {
  const k = key.trim();
  gh.setKey(k);
  try {
    await gh.list('data');
    if (!await gh.canWrite()) return 'denied';
  } catch (e) { gh.setKey(S.key); return e.kind || 'net'; }
  S.key = k; S.net = 'ok'; etag = null; mem.set('key', k);
  bump(); poll(); later();
  return null;
}
export function rename(name) { S.me = name.trim().slice(0, 24); mem.set('me', S.me); bump(); }
export function logout() {
  for (const k of ['key', 'me', 'via', 'base', 'seen']) mem.set(k);
  globalThis.caches?.delete('sdplan-shots');
  location.replace(location.pathname);
}

export async function boot() {
  const join = location.hash.match(/^#join=([\w-]+)/);
  S.key = mem.get('key', ''); S.me = mem.get('me', '');
  S.seen = mem.get('seen') || { all: Date.now(), ids: {} };
  mem.set('seen', S.seen);
  if (join) {
    history.replaceState(null, '', location.pathname);
    try { const j = JSON.parse(fromUrl64(join[1])); S.key = j.k; S.invited = j.n || ''; mem.set('key', S.key); mem.set('via', 1); } catch { S.net = 'badlink'; }
  }
  S.via = !!mem.get('via');
  const base = mem.get('base');
  if (base && S.key) { S.base = base; FILES.forEach(derive); S.ready = FILES.every(f => base[f]); }
  gh.setKey(S.key);
  bump();
  await adoptOps();
  poll();
  setInterval(() => { if (document.visibilityState === 'visible') { poll(); adoptOps(); } }, POLL);
  addEventListener('online', () => { poll(); later(0); });
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'visible' ? poll() : flush()));
}
