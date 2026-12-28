import { html, render, useState, useEffect, useRef } from '../vendor/ui.js';
import { S, subscribe, boot, login, logout, rename, poll, push, mem } from './store.js';
import { fromUrl64 } from './util.js';
import { U, TABS, set, route, go, close } from './nav.js';
import { Board, Tools, pick } from './board.js';
import { Panel, people } from './panel.js';
import { L, resume } from './mods.js';
import { Look } from './shots.js';
import { forMe } from './ask.js';
import { loadItems } from './items.js';
import { CFG } from './config.js';

/* ---------- вход ---------- */
const WRONG = {
  key: 'Ключ не подошёл: он устарел или скопирован не целиком.', denied: 'По этому ключу план можно только читать. Нужен ключ с правом Contents: Read and write.',
  missing: `Этот ключ наш план не открывает. Если тебя позвали, свой ключ создавать не нужно: попроси ссылку из меню «Позвать друга» и вставь её сюда. Если план твой, выбери у ключа в Repository access репозиторий ${CFG.repo}.`,
  plain: 'Это просто адрес сайта. Нужна ссылка из меню «Позвать друга»: она длинная, и в ней есть #join=.', net: 'Не получилось связаться с GitHub. Проверь интернет и попробуй ещё раз.',
  limit: 'GitHub просит подождать минуту.', badlink: 'Ссылка-приглашение повреждена. Попроси прислать её ещё раз.',
};
/* ключ пришёл из приглашения: сам гость ничего не исправит, дело в ключе владельца */
const GUEST = {
  key: 'Ключ из приглашения больше не действует. Попроси прислать новую ссылку.', denied: 'По ключу из приглашения план можно только читать. Владельцу нужно дать ключу право Contents: Read and write.',
  missing: `Ключ из приглашения не открывает план. Владельцу нужно выбрать у ключа в Repository access репозиторий ${CFG.repo}.`,
};
const why = (r, via) => (via && GUEST[r]) || WRONG[r];
/* в одно поле годится и приглашение целиком, и сам ключ */
function unpack(text) {
  const t = text.trim(), m = t.match(/#join=([\w-]+)/);
  if (m) try { const j = JSON.parse(fromUrl64(m[1])); return { key: j.k, name: j.n || '', via: true }; } catch { return { err: 'badlink' }; }
  return /^https?:|github\.io/i.test(t) ? { err: 'plain' } : { key: t };
}
const NEWKEY = `https://github.com/settings/personal-access-tokens/new?name=sd-plan&description=${encodeURIComponent('План сборки: доступ к одному репозиторию')}&target_name=${CFG.owner}&expires_in=366&contents=write`;

const Cover = ({ children }) => html`<div class="cover"><img class="cat" src="img/cat.webp" alt="" /><div class="gate"><img class="px" src="img/logo.png" width="228" height="52" alt="СД Create" />${children}</div></div>`;

function Login() {
  const [k, setK] = useState(''), [err, setErr] = useState(why(S.net, S.via) || ''), [busy, setBusy] = useState(false);
  const enter = async e => { e.preventDefault(); if (!k.trim()) return;
    const x = unpack(k); if (x.err) return setErr(WRONG[x.err]);
    setBusy(true); if (x.name) S.invited = x.name;
    const r = await login(x.key); setBusy(false); setErr(r ? why(r, x.via) || WRONG.net : '');
    if (!r) { S.via = !!x.via; mem.set('via', x.via ? 1 : undefined); set({ relogin: false }); }
  };
  return html`<${Cover}><h1>План сборки</h1>
    <p>Вход по приглашению. Открой ссылку, которую тебе прислали, или вставь её сюда. Свой ключ создавать не нужно.</p>
    <form onSubmit=${enter}><label for="key">Ссылка-приглашение или ключ</label><input id="key" type="password" value=${k} autocomplete="off" spellcheck="false" onInput=${e => setK(e.target.value)} />
      <button class="btn wide" disabled=${busy}>${busy ? 'Проверяю…' : 'Открыть план'}</button></form>
    ${err && html`<p class="err" role="alert">${err}</p>`}
    <details><summary>Я владелец, где взять ключ</summary><ol>
      <li><a href=${NEWKEY} target="_blank" rel="noreferrer">Открой создание ключа на GitHub</a>, название и права там уже заполнены.</li>
      <li>В Repository access выбери Only select repositories, затем ${CFG.repo}.</li>
      <li>Нажми Generate token, скопируй ключ и вставь его в поле выше.</li></ol></details></${Cover}>`;
}
function Hello() {
  const [n, setN] = useState(S.invited), known = people();
  const enter = e => { e.preventDefault(); if (n.trim()) { rename(n); if (!known.includes(S.me)) push('meta', [[['people', S.me], Date.now()]], `${S.me} теперь в плане`); } };
  return html`<${Cover}><h1>План сборки</h1><p>Имя будет стоять у твоих правок и комментариев.</p>
    <form onSubmit=${enter}><label for="who">Как тебя подписывать</label><input id="who" value=${n} maxlength="24" autocomplete="nickname" onInput=${e => setN(e.target.value)} />
      ${known.length > 0 && html`<div class="vote">${known.map(p => html`<button type="button" key=${p} class=${n === p ? 'on' : ''} onClick=${() => setN(p)}>${p}</button>`)}</div>`}
      <button class="btn wide" disabled=${!n.trim()}>Войти</button></form></${Cover}>`;
}

/* ---------- шапка ---------- */
function Net() {
  const n = S.ops.length;
  if (S.net === 'key' || S.net === 'denied' || S.net === 'missing') return html`<button class="net bad" onClick=${() => set({ relogin: true })}>Ключ не работает</button>`;
  if (S.net === 'limit') return html`<span class="net bad">GitHub просит паузу</span>`;
  if (S.net !== 'ok') return html`<span class="net bad" title="Всё, что ты сделал, сохранено в этом браузере и отправится само">${n ? 'Нет связи, правки ждут' : 'Нет связи'}</span>`;
  if (L.all) return html`<span class="net">Ищу моды: ${L.done} из ${L.all}</span>`;
  return html`<span class="net">${n || S.busy ? 'Сохраняю…' : S.syncing ? 'Обновляю…' : 'Сохранено'}</span>`;
}
function Me() {
  const [open, setOpen] = useState(false), [ed, setEd] = useState(false), [n, setN] = useState(S.me);
  useEffect(() => { if (!open) return setEd(false); const f = e => { if (!e.target.closest('.me')) setOpen(false); }; addEventListener('pointerdown', f); return () => removeEventListener('pointerdown', f); }, [open]);
  const to = side => () => { setOpen(false); location.hash = side; };
  return html`<div class="me"><button class="who" aria-expanded=${open} onClick=${() => { setN(S.me); setOpen(!open); }}>${S.me}</button>
    ${open && html`<div class="menu">${ed
      ? html`<form onSubmit=${e => { e.preventDefault(); if (n.trim()) { rename(n); if (!people().includes(S.me)) push('meta', [[['people', S.me], Date.now()]], `${S.me} теперь в плане`); setOpen(false); } }}><input id="rename" value=${n} maxlength="24" aria-label="Имя" onInput=${e => setN(e.target.value)} /><button class="btn">Сохранить</button></form>`
      : html`<button onClick=${to('questions')}>Вопросы</button><button onClick=${to('invite')}>Позвать друга</button><button onClick=${to('history')}>История</button><button onClick=${() => setEd(true)}>Сменить имя</button><button onClick=${logout}>Выйти на этом устройстве</button>`}</div>`}</div>`;
}
/* высоту шапки знает только она сама: карточка справа начинается ровно под ней */
function Bar() {
  const box = useRef(), ask = forMe().length, bugs = Object.values(S.view.bugs).filter(x => x.s === 'idea' || x.s === 'go').length;
  useEffect(() => { const o = new ResizeObserver(() => document.documentElement.style.setProperty('--top', box.current.offsetHeight + 'px')); o.observe(box.current); return () => o.disconnect(); }, []);
  return html`<header class="bar" ref=${box}><div class="top">
      <a class="logo" href="#mods"><img class="px" src="img/goggles.png" width="48" height="27" alt="" /><span>План сборки</span></a>
      <nav class="tabs">${TABS.map(([k, name]) => html`<a key=${k} href=${'#' + k} aria-current=${U.tab === k ? 'page' : undefined}>${name}${U.q ? html` <span>${pick(k, true).length}</span>` : k === 'bugs' && bugs > 0 && html` <span>${bugs}</span>`}</a>`)}</nav>
      <input id="find" class="find" type="search" value=${U.q} placeholder="Найти" aria-label="Найти в плане" autocomplete="off" onInput=${e => set({ q: e.target.value, ...(e.target.value && U.tab === 'mods' && U.only ? { only: '' } : {}) })} onKeyDown=${e => { if (e.key === 'Escape') { e.stopPropagation(); if (U.q) set({ q: '' }); else e.target.blur(); } }} />
      <${Net} />${ask > 0 && html`<a class="asks" href="#questions">Вопросы ${ask}</a>`}<${Me} /></div>
    <${Tools} f=${U.tab} /></header>`;
}

/* ---------- всё вместе ---------- */
let resumed = false;
function App() {
  const [, draw] = useState(0);
  useEffect(() => subscribe(() => draw(n => n + 1)), []);
  useEffect(() => { document.title = (TABS.find(t => t[0] === U.tab) || TABS[0])[1] + ' — План сборки'; }, [U.tab]);
  useEffect(() => { if (S.ready && (U.tab === 'crafts' || U.tab === 'mods')) loadItems(); }, [S.ready, U.tab, S.view.meta?.cfg?.assets]);
  useEffect(() => { if (S.ready && S.me && !resumed) { resumed = true; resume(); } }, [S.ready, S.me]);
  if (!S.key || U.relogin || (!S.ready && ['key', 'denied', 'missing', 'badlink'].includes(S.net))) return html`<${Login} />`;
  if (!S.ready) return html`<${Cover}><h1>План сборки</h1><p>${S.net === 'ok' ? 'Открываю…' : WRONG[S.net] || WRONG.net}</p>${S.net !== 'ok' && html`<button class="btn wide" onClick=${poll}>Попробовать ещё раз</button>`}</${Cover}>`;
  if (!S.me) return html`<${Hello} />`;
  return html`<${Bar} /><div class="body"><${Board} key=${U.tab} f=${U.tab} /><${Panel} /></div>
    ${U.shot && html`<${Look} />`}
    ${U.toast && html`<div class="toast" role="status"><span>${U.toast.text}</span>${U.toast.undo && html`<button onClick=${() => { U.toast.undo(); set({ toast: null }); }}>Отменить</button>`}</div>`}`;
}

addEventListener('hashchange', route);
addEventListener('keydown', e => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  if (e.key === 'Escape' && !typing && (U.id || U.side)) close();
  if ((e.key === '/' || e.key === '.' && e.code === 'Slash') && !typing && !e.ctrlKey && !e.metaKey) { const f = document.getElementById('find'); if (f) { e.preventDefault(); f.focus(); } }
});
boot();
route();
render(html`<${App} />`, document.getElementById('app'));
