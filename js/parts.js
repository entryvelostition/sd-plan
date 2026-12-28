import { html, useState, useEffect, useRef, useLayoutEffect } from '../vendor/ui.js';
import { S, edit, act, remove } from './store.js';
import { close, toast, move, stateName, titleOf, brief } from './nav.js';
import { D, sheet, nameOf, nsOf } from './items.js';
import { uid, when, links } from './util.js';
import { norm } from './modrinth.js';

export const cls = (...a) => a.filter(Boolean).join(' ');
export const say = s => (s || '').charAt(0).toUpperCase() + (s || '').slice(1);

/* ---------- картинки ---------- */
export function ModIcon({ m, big }) {
  const [bad, setBad] = useState(null);
  if (m.ic) return html`<span class=${cls('mi', 'item', big && 'big')}><${ItemIcon} i=${m.ic} /></span>`;      // значок своего мода — предмет из игры
  return m.i && bad !== m.i
    ? html`<img class=${cls('mi', big && 'big')} src=${m.i} alt="" loading="lazy" decoding="async" onError=${() => setBad(m.i)} />`
    : html`<span class=${cls('mi', 'letter', big && 'big')} aria-hidden="true">${(m.t || '?').replace(/^SD[\s-]+(?=\S)/i, '').replace(/^[^\p{L}\p{N}]+/u, '').slice(0, 1).toUpperCase()}</span>`;
}

/* Иконка предмета из атласа. Размер берётся из --u: в одной «точке» майнкрафта столько пикселей экрана. */
export function ItemIcon({ i }) {
  const x = D.map?.[i], url = x && x.c >= 0 ? sheet(x.ns) : null;
  if (url) return html`<span class="ii" style=${{ backgroundImage: `url(${url})`, '--c': x.c, '--r': x.r }}></span>`;
  if (x && x.c >= 0 || !D.map && nsOf(i)) return html`<span class="ii wait"></span>`;
  return html`<span class="ii word">${nameOf(i).slice(0, 14)}</span>`;
}
export function Slot({ i, n, on, big, label, ...p }) {
  const tag = p.onClick || p.onPointerDown ? 'button' : 'span', name = i ? nameOf(i) + (n > 1 ? ` ×${n}` : '') : label;
  return html`<${tag} class=${cls('slot', big && 'big', on && 'on')} data-tip=${name} aria-label=${tag === 'button' ? name || 'Пустая ячейка' : undefined} ...${p}>
    ${i && html`<${ItemIcon} i=${i} />`}${n > 1 && html`<b class="n">${n}</b>`}
  </${tag}>`;
}

/* ---------- ввод ---------- */
/* Текст сохраняется сам: через секунду после паузы, при уходе из поля и когда вкладку закрывают или сворачивают. */
const typing = new Set(), settle = () => typing.forEach(f => f());
addEventListener('pagehide', settle);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') settle(); });
export function Field({ value = '', onSave, line, ...p }) {
  const [v, setV] = useState(value), ref = useRef(), st = useRef({}).current;
  st.v = v; st.save = onSave;
  useEffect(() => { if (!st.dirty) setV(value); }, [value]);
  const flush = () => { clearTimeout(st.t); if (st.dirty) { st.dirty = false; st.save(st.v.trim()); } };
  useLayoutEffect(() => { typing.add(flush); return () => { typing.delete(flush); flush(); }; }, []);
  useLayoutEffect(() => { const e = ref.current; if (line) return; e.style.height = 'auto'; e.style.height = e.scrollHeight + 2 + 'px'; }, [v]);
  const on = e => { setV(st.v = e.target.value); st.dirty = true; clearTimeout(st.t); st.t = setTimeout(flush, 1200); };
  const keys = e => { if (e.key === 'Enter' && (line || e.ctrlKey || e.metaKey || p.single)) { e.preventDefault(); e.target.blur(); } };
  const { single, ...rest } = p;
  return line ? html`<input ref=${ref} value=${v} onInput=${on} onBlur=${flush} onKeyDown=${keys} ...${rest} />`
    : html`<textarea ref=${ref} rows="1" value=${v} onInput=${on} onBlur=${flush} onKeyDown=${keys} ...${rest}></textarea>`;
}

/* Поле «добавить» с подсказками. Enter добавляет как есть, стрелки выбирают подсказку, вставка нескольких строк добавляет всё сразу. */
export function Adder({ id, hint, suggest, onPick, onText, Row, wait = 280, clear = true }) {
  const [v, setV] = useState(''), [list, setList] = useState([]), [at, setAt] = useState(-1), [show, setShow] = useState(false), [busy, setBusy] = useState(false);
  const st = useRef({ n: 0 }).current, box = useRef();
  const ask = t => {
    clearTimeout(st.t); const n = ++st.n; setAt(-1);
    if (!suggest || t.trim().length < 2) { setBusy(false); return setList([]); }
    setBusy(true);
    st.t = setTimeout(async () => {
      const r = await Promise.resolve(suggest(t.trim())).catch(() => []);
      if (n === st.n) { setList(r); setBusy(false); }
    }, wait);
  };
  const reset = () => { st.n++; clearTimeout(st.t); setBusy(false); setList([]); setAt(-1); if (clear) setV(''); };
  const pick = x => { onPick(x); reset(); box.current?.focus(); };
  const text = t => { if (onText && t.trim()) { onText(t.trim()); reset(); } };
  const keys = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((at + (e.key === 'ArrowDown' ? 2 : list.length + 1)) % (list.length + 1) - 1); }
    else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (list[at]) pick(list[at]); else if (onText) text(v); else if (list[0]) pick(list[0]); }
    else if (e.key === 'Escape') { e.stopPropagation(); if (v) reset(); else e.target.blur(); }
  };
  const paste = e => { const t = e.clipboardData.getData('text'); if (onText && /\n/.test(t.trim())) { e.preventDefault(); text(t); } };
  return html`<div class="adder" onFocusIn=${() => setShow(true)} onFocusOut=${e => { if (!e.currentTarget.contains(e.relatedTarget)) setShow(false); }}>
    <input ref=${box} id=${id} value=${v} placeholder=${hint} aria-label=${hint} autocomplete="off" enterkeyhint="done"
      onInput=${e => { setV(e.target.value); ask(e.target.value); }} onKeyDown=${keys} onPaste=${paste} />
    ${v.trim() && onText && html`<button class="btn put" onClick=${() => text(v)}>Добавить</button>`}
    ${show && v.trim() && (list.length > 0 || busy) && html`<div class="drop" onMouseDown=${e => e.preventDefault()}>
      ${list.map((x, i) => html`<button key=${x.id || x.mid} class=${i === at ? 'at' : ''} onClick=${() => pick(x)}><${Row} x=${x} /></button>`)}
      ${busy && !list.length && html`<p>Ищу…</p>`}
    </div>`}
  </div>`;
}

/* ---------- части карточки ---------- */
export function States({ f, x }) {
  const list = f === 'mods' ? (x.inst ? ['done', 'idea', 'no'] : ['idea', 'go', 'no']) : ['idea', 'go', 'done', 'no'];
  return html`<div class="states" role="group" aria-label="Решение">
    ${list.map(s => html`<button key=${s} class=${cls('st-' + s, x.s === s && 'on')} aria-pressed=${x.s === s} onClick=${() => move(f, x, s)}>${stateName(f, x, s)}</button>`)}
  </div>`;
}

export function Head({ f, x, icon, children }) {
  return html`<header class="ph">
    ${icon}<div class="pt">${children}</div>
    <button class="x" aria-label="Закрыть" onClick=${close}>×</button>
  </header>`;
}

export const refs = id => S.view.mods[id] || S.view.own[id];
/* значок любой записи: у мода свой, у крафта то, что получится, у плана и бага — мод, к которому они относятся */
export function Face({ f, x }) {
  if (f === 'crafts') return html`<${Slot} i=${x.out?.i} />`;
  const m = f === 'mods' || f === 'own' ? x : Object.keys(x.mods || {}).map(refs).find(Boolean);
  return m ? html`<${ModIcon} m=${m} />` : null;
}
export const Tags = ({ x, who }) => { const l = Object.keys(x.mods || {}).map(refs).filter(Boolean);
  return (l.length > 0 || who) && html`<span class="tags">${who && html`<span>делает ${who}</span>`}${l.slice(0, 9).map(m => html`<span key=${m.id}><${ModIcon} m=${m} />${l.length < 4 && m.t}</span>`)}</span>`; };
/* строка предмета в поиске */
export const Thing = ({ x }) => html`<${ItemIcon} i=${x.id} /><span class="tx"><b>${x.name}</b><small>${x.mod}</small></span>`;
const allMods = () => [...Object.values(S.view.own), ...Object.values(S.view.mods)];
export function ModRow({ x }) {
  return html`<${ModIcon} m=${x} /><span class="tx"><b>${x.t}</b><small>${stateName(S.view.own[x.id] ? 'own' : 'mods', x)}</small></span>`;
}
export function Links({ f, x, auto = [], label = 'С какими модами связано' }) {
  const ids = Object.keys(x.mods || {}).filter(refs), title = brief(f, x);
  const find = q => { const n = norm(q); return allMods().filter(m => m.id !== x.id && !x.mods?.[m.id] && !auto.includes(m.id) && norm(m.t).includes(n)).sort((a, b) => a.t.length - b.t.length).slice(0, 7); };
  return html`<section><h3>${label}</h3>
    ${(ids.length > 0 || auto.length > 0) && html`<div class="chips">
      ${auto.map(refs).filter(Boolean).map(m => html`<span class="chip" key=${m.id}><a href=${`#mods/${m.id}`}><${ModIcon} m=${m} />${m.t}</a></span>`)}
      ${ids.map(refs).map(m => html`<span class="chip" key=${m.id}><a href=${`#${S.view.own[m.id] ? 'own' : 'mods'}/${m.id}`}><${ModIcon} m=${m} />${m.t}</a>
        <button aria-label=${'Отвязать ' + m.t} onClick=${() => edit(f, x.id, [[['mods', m.id], undefined]], `${title}: отвязан ${m.t}`)}>×</button></span>`)}
    </div>`}
    <${Adder} id="link-mod" hint="Добавить мод" suggest=${find} wait=${0} Row=${ModRow} onPick=${m => edit(f, x.id, [[['mods', m.id], 1]], `${title}: связь с ${m.t}`)} />
  </section>`;
}

export function Note({ f, x, hint, label = 'Заметка' }) {
  const urls = links(x.note).slice(0, 12);
  return html`<section><h3>${label}</h3><${Field} key=${x.id} id="note" class="note" placeholder=${hint} aria-label=${label} value=${x.note} onSave=${note => act(f, x.id, { note: note || undefined }, `${brief(f, x)}: заметка`)} />
    ${urls.length > 0 && html`<p class="urls">${urls.map(u => html`<a class="link" key=${u} href=${u} target="_blank" rel="noreferrer">${u.replace(/^https?:\/\/(www\.)?/, '')}</a>`)}</p>`}</section>`;
}

/* недописанный комментарий ждёт у своей карточки */
const drafts = {};
export function Talk({ f, x }) {
  const [v, setText] = useState(drafts[x.id] || ''), setV = t => { drafts[x.id] = t; setText(t); }, title = brief(f, x), list = Object.entries(x.c || {}).sort((a, b) => a[1].at - b[1].at);
  const send = () => { if (v.trim()) { edit(f, x.id, [[['c', uid()], { by: S.me, at: Date.now(), x: v.trim() }]], `${title}: «${v.trim().slice(0, 80)}»`); setV(''); } };
  return html`<section class="talk"><h3>Обсуждение</h3>
    ${list.map(([id, c]) => html`<div class="say" key=${id}><p><b>${c.by}</b> <time>${when(c.at)}</time>
      ${c.by === S.me && html`<button class="link" onClick=${() => edit(f, x.id, [[['c', id], undefined]], `${title}: удалён комментарий`)}>удалить</button>`}</p><p class="words">${c.x}</p></div>`)}
    <div class="send"><textarea id="say" rows="1" value=${v} placeholder="Написать" aria-label="Написать комментарий" onInput=${e => { setV(e.target.value); e.target.style.height = 'auto'; e.target.style.height = e.target.scrollHeight + 2 + 'px'; }}
      onKeyDown=${e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); e.target.style.height = ''; } }}></textarea>
      ${v.trim() && html`<button class="btn" onClick=${send}>Отправить</button>`}</div>
  </section>`;
}

export function Foot({ f, x }) {
  const title = brief(f, x);
  const kill = () => { const undo = remove(f, x.id, `${title}: удалено`); close(); toast(`Удалено: ${title}`, undo, { f, x }); };
  return html`<footer class="pf"><p>${x.by && `Добавил ${x.by} ${when(x.at)}`}${x.ub && x.u - x.at > 60000 && html`<br />Последним менял ${x.ub} ${when(x.u)}`}</p>
    ${!(f === 'mods' && x.inst) && html`<button class="link" onClick=${kill}>Удалить</button>`}</footer>`;
}
