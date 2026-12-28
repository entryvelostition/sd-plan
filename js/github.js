// Файлы плана в закрытом репозитории через GitHub API. Каждое сохранение — коммит.
import { CFG } from './config.js';
import { to64, from64, bytes64 } from './util.js';

let key = '';
export const setKey = k => { key = k; };

/* kind: net | key | denied | missing | conflict | limit */
export class GhError extends Error {
  constructor(kind, wait = 0) { super(kind); this.kind = kind; this.wait = wait; }
}

async function call(method, path, { body, etag, as = 'json', slow } = {}) {
  const headers = {
    Accept: as === 'blob' ? 'application/vnd.github.raw' : 'application/vnd.github+json',
    Authorization: 'Bearer ' + key,
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (etag) headers['If-None-Match'] = etag;
  if (body) headers['Content-Type'] = 'application/json';
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), as === 'blob' || slow ? 120000 : 30000);
  try {
    const r = await fetch(`${CFG.api}/repos/${CFG.owner}/${CFG.repo}${path}`, {
      method, headers, body: body && JSON.stringify(body), cache: 'no-store', signal: stop.signal,
    });
    if (r.status === 304) return null;
    if (r.ok) return { etag: r.headers.get('etag'), data: await r[as]() };
    if (r.status === 401) throw new GhError('key');
    if (r.status === 404) throw new GhError('missing');
    if (r.status === 409 || r.status === 422) throw new GhError('conflict');
    if (r.status === 403 || r.status === 429) {
      const text = await r.text().catch(() => '');
      const left = r.headers.get('x-ratelimit-remaining'), reset = +r.headers.get('x-ratelimit-reset') * 1000 - Date.now();
      if (r.status === 429 || left === '0' || /rate limit/i.test(text)) {
        throw new GhError('limit', +r.headers.get('retry-after') * 1000 || (left === '0' && reset > 0 ? reset : 60000));
      }
      throw new GhError('denied');
    }
    throw new GhError('net');
  } catch (e) {
    throw e instanceof GhError ? e : new GhError('net');
  } finally {
    clearTimeout(timer);
  }
}

/* что лежит в папке: { etag, files: { имя: sha } } или null, если ничего не изменилось */
export async function list(dir, etag) {
  const r = await call('GET', `/contents/${dir}`, { etag });
  return r && { etag: r.etag, files: Object.fromEntries(r.data.map(x => [x.name, x.sha])) };
}

/* { sha, text } или null, если файла ещё нет */
export async function read(path) {
  try {
    const { data } = await call('GET', `/contents/${path}`);
    return { sha: data.sha, text: from64(data.content) };
  } catch (e) {
    if (e.kind === 'missing') return null;
    throw e;
  }
}

/* sha — версия, поверх которой пишем: если файл успели поменять, GitHub ответит conflict */
export async function write(path, text, sha, message, name) {
  const who = { name, email: 'plan@example.invalid' };
  const { data } = await call('PUT', `/contents/${path}`, { body: { message, content: to64(text), sha, author: who, committer: who } });
  return data.content.sha;
}

/* новый файл с картинкой */
export async function upload(path, blob, message, name) {
  const who = { name, email: 'plan@example.invalid' }, content = bytes64(new Uint8Array(await blob.arrayBuffer()));
  await call('PUT', `/contents/${path}`, { slow: true, body: { message, content, author: who, committer: who } });
}

/* Запись с заведомо чужим sha ничего не меняет, зато показывает, пускает ли ключ писать. */
export async function canWrite() {
  try {
    await call('PUT', '/contents/data/meta.json', { body: { message: 'проверка доступа', content: to64('{}'), sha: '0'.repeat(40) } });
  } catch (e) {
    if (e.kind === 'conflict') return true;
    if (e.kind === 'denied' || e.kind === 'missing') return false;
    throw e;
  }
  return true;
}

export const blob = async path => (await call('GET', `/contents/${path}`, { as: 'blob' })).data;

export async function log(page = 1) {
  const { data } = await call('GET', `/commits?per_page=60&page=${page}`);
  return data.map(c => ({ id: c.sha, by: c.commit.author.name, at: Date.parse(c.commit.author.date), text: c.commit.message }));
}
