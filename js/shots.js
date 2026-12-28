// Скриншоты. Картинка лежит отдельным файлом рядом с планом, в самой записи только её адрес и крошечный снимок для доски.
import { html, useState, useEffect, useRef } from '../vendor/ui.js';
import * as gh from './github.js';
import { S, edit, bump } from './store.js';
import { U, set, toast, brief } from './nav.js';
import { uid, sleep } from './util.js';

const SIDE = 1920, MINI = 128;
export const FILE = 'Файл скриншота';      // служебная запись, в «Истории» её не видно

/* ---------- подготовка: большие снимки уменьшаем до 1920, текст на них ещё читается ---------- */
function paint(img, side) {
  const k = Math.min(1, side / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
const toBlob = (c, type, q) => new Promise(r => c.toBlob(r, type, q));
async function shrink(file) {
  const img = await createImageBitmap(file), big = paint(img, SIDE), mini = paint(img, MINI);
  img.close();
  /* Safari не умеет сохранять в webp и молча отдаёт png */
  let blob = await toBlob(big, 'image/webp', 0.86);
  if (blob?.type !== 'image/webp') blob = await toBlob(big, 'image/jpeg', 0.86);
  let m = mini.toDataURL('image/webp', 0.55);
  if (!m.startsWith('data:image/webp')) m = mini.toDataURL('image/jpeg', 0.55);
  return { blob, m, w: big.width, h: big.height, url: URL.createObjectURL(blob) };
}
/* из списка файлов готовит картинки; что не открылось, говорит вслух */
export async function ready(files) {
  const out = [];
  let bad = 0;
  for (const f of files) try { out.push(await shrink(f)); } catch { bad++; }
  if (bad) toast(bad > 1 ? 'Часть файлов не картинки, их пропустил' : 'Этот файл не открылся как картинка');
  return out;
}

/* ---------- отправка: по одной, с повтором; пока не ушло, вкладка предупредит о закрытии ---------- */
const up = {};
let line = Promise.resolve();
export const waiting = id => Object.entries(up).filter(e => e[1].id === id);
export function send(f, id, p) {
  const k = uid();
  up[k] = { f, id, p, at: Date.now() }; bump();
  again(k);
}
function again(k) { delete up[k].bad; bump(); line = line.then(() => put(k)); }
async function put(k) {
  const x = up[k], { blob, m, w, h, url } = x.p;
  for (let i = 0; i < 6; i++) {
    /* имя каждый раз новое: после обрыва связи не узнать, дошёл ли прошлый файл */
    const path = `shots/${uid()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`, name = brief(x.f, S.view[x.f][x.id] || {});
    try {
      while (S.busy) await sleep(150);
      await gh.upload(path, blob, FILE, S.me);
      urls[path] = { url }; keep(path, blob);
      delete up[k];
      return edit(x.f, x.id, [[['sh', k], { p: path, m, w, h, at: x.at, by: S.me }]], `${name}: скриншот`);
    } catch (e) {
      if (['key', 'denied', 'missing'].includes(e.kind)) break;
      if (!e.kind) console.error(e);
      await sleep(e.kind === 'limit' ? Math.min(e.wait || 60000, 60000) : 600 * (i + 1) + Math.random() * 600);
    }
  }
  x.bad = true; bump();
  toast('Скриншот не ушёл. Открой карточку, там можно повторить');
}
addEventListener('beforeunload', e => { if (Object.keys(up).length) e.preventDefault(); });

/* ---------- показ: скачанное живёт в кэше браузера ---------- */
const urls = {}, BOX = 'sdplan-shots';
const label = path => new URL('_shots/' + path, location.origin + location.pathname).href;
const type = path => (path.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
const keep = async (path, b) => { try { await (await caches.open(BOX)).put(label(path), new Response(b)); } catch { /* нет места */ } };
async function load(path) {
  try { const hit = await (await caches.open(BOX)).match(label(path)); if (hit) return new Blob([await hit.arrayBuffer()], { type: type(path) }); } catch { /* кэш недоступен */ }
  const b = new Blob([await (await gh.blob(path)).arrayBuffer()], { type: type(path) });
  keep(path, b);
  return b;
}
function pic(path) {
  if (!/^shots\/[\w-]+\.(webp|jpg)$/.test(path)) return null;
  if (urls[path]) return urls[path].url || null;
  urls[path] = {};
  load(path).then(b => { urls[path].url = URL.createObjectURL(b); bump(); }, () => setTimeout(() => { delete urls[path]; bump(); }, 15000));
  return null;
}
const mini = m => (/^data:image\/(webp|jpeg);base64,/.test(m || '') ? m : undefined);
export const shots = x => Object.entries(x.sh || {}).sort((a, b) => a[1].at - b[1].at);
export const Mini = ({ x }) => { const s = shots(x)[0]; return s ? html`<img class="snap" src=${mini(s[1].m)} alt="" width="104" height="65" />` : null; };

/* ---------- откуда берутся: вставка, перетаскивание, выбор файла ---------- */
/* Принимает тот, кто открылся последним: карточка поверх формы на доске. */
const takers = [];
export function useTake(fn) {
  const st = useRef({}).current; st.fn = fn;
  useEffect(() => { const t = l => st.fn(l); takers.push(t); return () => { takers.splice(takers.indexOf(t), 1); }; }, []);
}
export const images = data => [...(data?.files || [])].filter(f => f.type.startsWith('image/'));
addEventListener('paste', e => { const l = images(e.clipboardData), t = takers.at(-1); if (!e.defaultPrevented && l.length && t) { e.preventDefault(); t(l); } });
const files = e => e.dataTransfer?.types.includes('Files');
addEventListener('dragover', e => { if (files(e) && takers.length) e.preventDefault(); });
addEventListener('drop', e => { if (!files(e) || !takers.length) return; e.preventDefault(); const l = images(e.dataTransfer); l.length ? takers.at(-1)(l) : toast('Сюда можно только картинки'); });

export const PickFile = ({ onFiles, name = 'Скриншот' }) => html`<label class="file">${name}<input type="file" accept="image/*" multiple
  onChange=${e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) onFiles(l); }} /></label>`;

export function Shots({ f, x }) {
  const title = brief(f, x), list = shots(x), wait = waiting(x.id);
  const add = async l => (await ready(l)).forEach(p => send(f, x.id, p));
  useTake(add);
  const drop = (k, s) => { edit(f, x.id, [[['sh', k], undefined]], `${title}: скриншот убран`); toast('Скриншот убран', () => edit(f, x.id, [[['sh', k], s]], `${title}: скриншот вернули`)); };
  return html`<section><h3>Скриншоты</h3>
    ${(list.length > 0 || wait.length > 0) && html`<div class="shots">
      ${list.map(([k, s], i) => html`<div class="shot" key=${k}><button onClick=${() => set({ shot: { f, id: x.id, k } })} aria-label=${`Открыть скриншот ${i + 1}`}><img src=${pic(s.p) || mini(s.m)} alt="" /></button>
        <button class="x" aria-label=${`Убрать скриншот ${i + 1}`} onClick=${() => drop(k, s)}>×</button></div>`)}
      ${wait.map(([k, w]) => html`<div class="shot wait" key=${k}><img src=${w.p.url} alt="" />${w.bad ? html`<button class="retry" onClick=${() => again(k)}>Не ушёл, повторить</button>` : html`<span>Отправляю…</span>`}</div>`)}
    </div>`}
    <div class="addshot"><${PickFile} onFiles=${add} name="Добавить скриншот" /><span class="dim keys">или вставь через Ctrl+V</span></div>
  </section>`;
}

/* ---------- во весь экран ---------- */
export function Look() {
  const { f, id, k } = U.shot, x = S.view[f][id], list = x ? shots(x) : [], at = list.findIndex(s => s[0] === k), box = useRef();
  const step = d => { if (list.length > 1) set({ shot: { f, id, k: list[(at + d + list.length) % list.length][0] } }); }, off = () => set({ shot: null });
  const st = useRef({}).current; st.step = step;
  useEffect(() => { const was = document.activeElement; box.current?.focus(); return () => was?.focus?.(); }, []);
  useEffect(() => {
    const on = e => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (e.key === 'Escape') off(); else if (d) st.step(d); else return;
      e.preventDefault(); e.stopPropagation();
    };
    addEventListener('keydown', on, true); return () => removeEventListener('keydown', on, true);
  }, []);
  useEffect(() => { if (at < 0) off(); }, [at]);
  if (at < 0) return null;
  const s = list[at][1];
  return html`<div class="look" role="dialog" aria-modal="true" aria-label="Скриншот" onClick=${off}>
    <img src=${pic(s.p) || mini(s.m)} width=${s.w} height=${s.h} alt=${`Скриншот ${at + 1} из ${list.length}`} />
    <button ref=${box} class="x" aria-label="Закрыть" onClick=${off}>×</button>
    ${list.length > 1 && html`<button class="turn" aria-label="Предыдущий" onClick=${e => { e.stopPropagation(); step(-1); }}>‹</button><button class="turn next" aria-label="Следующий" onClick=${e => { e.stopPropagation(); step(1); }}>›</button>`}
  </div>`;
}
