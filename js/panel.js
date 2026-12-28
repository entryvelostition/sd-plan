import { html, useState, useEffect, useRef } from '../vendor/ui.js';
import { S, act, edit, create, inviteLink, isNew, see, bump } from './store.js';
import { U, CATS, close, go, linked, stateName, brief, short } from './nav.js';
import { ModIcon, Slot, Field, Adder, States, Head, Links, Note, Talk, Foot, Thing, cls } from './parts.js';
import { CraftPanel, titled, craftMods } from './craft.js';
import { Todo, crafts } from './board.js';
import { choose, recheck } from './mods.js';
import { search } from './modrinth.js';
import { log } from './github.js';
import { Asks, Questions } from './ask.js';
import { BugPanel } from './bugs.js';
import { loadItems, find } from './items.js';
import { FILE } from './shots.js';
import { uid, safe, day, clock } from './util.js';

export const Name = ({ f, x, hint }) => html`<${Field} key=${x.id} single class=${cls('name', x.t?.length > 110 && 'much')} id="name" aria-label="Название" placeholder=${hint} value=${x.t} onSave=${t => t && act(f, x.id, { t }, `${short(x.t)} теперь «${short(t)}»`)} />`;
const Near = ({ title, list, f, add }) => html`<section><h3>${title}</h3>${list.length > 0 && html`<ul class="near">${list.map(x => html`<li key=${x.id}><a href=${`#${f}/${x.id}`}>${f === 'crafts' && html`<${Slot} i=${x.out?.i} />`}<span>${brief(f, x)}</span><small class=${'st-' + x.s}>${stateName(f, x)}</small></a></li>`)}</ul>`}${add}</section>`;

function Which({ x }) {
  const [list, setList] = useState(null);
  useEffect(() => { let on = true; search(x.t, 6).then(r => on && setList(r), () => on && setList([])); return () => { on = false; }; }, [x.id, x.t]);
  return html`<section class="which"><h3>Какой это мод?</h3>
    ${!list ? html`<p class="dim">Ищу на Modrinth…</p>` : list.length ? html`<div class="picks">${list.map(h => html`<button key=${h.mid} onClick=${() => choose(x.id, h)}><${ModIcon} m=${h} /><span class="tx"><b>${h.t}</b><small>${h.d}</small></span></button>`)}</div>`
      : html`<p class="dim">На Modrinth похожего нет. Можно оставить как есть и вписать ссылку.</p>`}
    <button class="link" onClick=${() => act('mods', x.id, { ask: undefined }, `${x.t}: оставлен как есть`)}>Оставить как есть</button></section>`;
}

const COMP = { ok: 'есть под NeoForge 1.21.1', fabric: 'под 1.21.1 только Fabric, пойдёт через Connector', none: 'под 1.21.1 пока нет' };
function ModPanel({ x }) {
  const [wait, setWait] = useState(false), title = x.t, link = safe(x.url);
  const vote = v => edit('mods', x.id, [[['v', S.me], x.v?.[S.me] === v ? undefined : v]], `${title}: ${S.me} ${v > 0 ? 'за' : 'против'}`);
  const again = async () => { setWait(true); await recheck(x); setWait(false); };
  const votes = Object.entries(x.v || {});
  return html`<${Head} f="mods" x=${x} icon=${html`<${ModIcon} m=${x} big />`}><${Name} f="mods" x=${x} />
      <p class="dim">${link && html`<a href=${link} target="_blank" rel="noreferrer">${link.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]}</a>`}${x.ver && html`${link && ', '}${x.ver}`}</p></${Head}>
    <${States} f="mods" x=${x} />
    ${x.s === 'go' && !x.inst && html`<button class="btn wide" onClick=${() => act('mods', x.id, { s: 'done' }, `${title}: поставили в сборку`)}>Поставили в сборку</button>`}
    ${x.d && html`<p>${x.d}</p>`}
    ${x.ask && html`<${Which} x=${x} />`}
    ${!x.inst && (x.comp || x.mid) && html`<p class=${cls('comp', x.comp !== 'ok' && 'warn')}>${wait ? 'Проверяю…' : COMP[x.comp] || 'Версия ещё не проверена'}. <button class="link" onClick=${again}>Проверить</button></p>`}
    ${x.deps?.length > 0 && html`<p class="comp">Потянет за собой: ${x.deps.map(d => d.t).join(', ')}.</p>`}
    ${x.off && html`<p class="comp">В профиле 2.0.7 лежит выключенным.</p>`}
    <${Note} f="mods" x=${x} hint="Зачем нужен, что с ним делаем, что из него убрать" />
    ${x.s === 'idea' && html`<section><h3>Кто за</h3><div class="vote"><button class=${x.v?.[S.me] > 0 ? 'on' : ''} onClick=${() => vote(1)}>Я за</button><button class=${x.v?.[S.me] < 0 ? 'on' : ''} onClick=${() => vote(-1)}>Я против</button><span>${votes.map(([n, v]) => `${n} ${v > 0 ? 'за' : 'против'}`).join(', ')}</span></div></section>`}
    <${Near} title="Крафты с этим модом" f="crafts" list=${crafts(x.id)} add=${html`<button class="link" onClick=${() => { const [id] = create('crafts', [{ s: 'idea', st: 'craft', mods: { [x.id]: 1 } }], `Новый крафт с ${title}`); go('crafts', id); }}>Придумать крафт</button>`} />
    <${Near} title="Планы" f="plans" list=${linked('plans', x.id)} add=${html`<${Adder} id="near-plan" hint="Что сделать с этим модом" onText=${t => create('plans', [{ t, s: 'idea', mods: { [x.id]: 1 } }], `${short(t)}: добавлено`)} />`} />
    ${linked('bugs', x.id).length > 0 && html`<${Near} title="Баги" f="bugs" list=${linked('bugs', x.id)} />`}
    <${Asks} f="mods" x=${x} />
    ${linked('own', x.id).length > 0 && html`<${Near} title="Свои моды" f="own" list=${linked('own', x.id)} />`}
    <section><h3>Тема</h3><select id="mod-cat" aria-label="Тема" value=${x.cat || ''} onChange=${e => act('mods', x.id, { cat: e.target.value || undefined }, `${title}: тема`)}><option value="">Не выбрана</option>${Object.entries(CATS).map(([k, v]) => html`<option key=${k} value=${k}>${v}</option>`)}</select></section>
    ${!x.mid && html`<section><h3>Ссылка</h3><${Field} line key=${x.id} id="url" type="url" placeholder="https://" aria-label="Ссылка" value=${x.url} onSave=${url => act('mods', x.id, { url: safe(url) }, `${title}: ссылка`)} /></section>`}
    <${Talk} f="mods" x=${x} /><${Foot} f="mods" x=${x} />`;
}

function OwnPanel({ x }) {
  const add = t => { const now = Date.now(), list = t.split(/\r?\n/).map(l => l.replace(/^\s*(?:[-*•–—+]|\d+[.)]|\[.?\])\s+/, '').trim()).filter(Boolean); edit('own', x.id, list.map((t, i) => [['todo', uid()], { t, at: now + i, by: S.me }]), `${x.t}: ${list.length > 1 ? 'дополнен список' : `добавлено «${list[0]}»`}`); };
  return html`<${Head} f="own" x=${x} icon=${html`<${ModIcon} m=${x} big />`}><${Name} f="own" x=${x} />${x.ver && html`<p class="dim">версия ${x.ver}</p>`}</${Head}>
    <${States} f="own" x=${x} />
    <section><h3>Что делает</h3><${Field} key=${x.id} id="about" class="note" placeholder="Одна-две фразы: что это и зачем игроку" aria-label="Что делает" value=${x.d} onSave=${d => act('own', x.id, { d: d || undefined }, `${x.t}: описание`)} /></section>
    <section><h3>Что сделать</h3><${Todo} x=${x} /><${Adder} id="todo" hint="Добавить пункт" onText=${add} /></section>
    <${Links} f="own" x=${x} />
    ${crafts(x.id).length > 0 && html`<${Near} title="Крафты" f="crafts" list=${crafts(x.id)} />`}
    ${linked('plans', x.id).length > 0 && html`<${Near} title="Планы" f="plans" list=${linked('plans', x.id)} />`}
    <section><h3>Значок</h3><div class="face"><${Slot} i=${x.ic} label="Значка нет" /><${Adder} id="own-ic" hint="Предмет из игры" suggest=${q => loadItems().then(() => find(q, 8))} wait=${60} Row=${Thing} onPick=${i => act('own', x.id, { ic: i.id }, `${x.t}: значок «${i.name}»`)} />
      ${x.ic && html`<button class="link" onClick=${() => act('own', x.id, { ic: undefined }, `${x.t}: без значка`)}>Убрать</button>`}</div></section>
    <section><h3>Версия</h3><${Field} line key=${x.id} id="ver" placeholder="ещё нет" aria-label="Версия" value=${x.ver} onSave=${ver => act('own', x.id, { ver: ver || undefined }, `${x.t}: версия ${ver}`)} /></section>
    <${Note} f="own" x=${x} hint="Механики, предметы, спорные места" />
    <${Asks} f="own" x=${x} />
    ${linked('bugs', x.id).length > 0 && html`<${Near} title="Баги" f="bugs" list=${linked('bugs', x.id)} />`}
    <${Talk} f="own" x=${x} /><${Foot} f="own" x=${x} />`;
}

export const people = () => Object.keys(S.view.meta.people || {}).filter(k => k !== 'id');
function PlanPanel({ x }) {
  return html`<${Head} f="plans" x=${x}><${Name} f="plans" x=${x} /></${Head}>
    <${States} f="plans" x=${x} />
    <section><h3>Кто делает</h3><div class="vote">${people().map(n => html`<button key=${n} class=${x.who === n ? 'on' : ''} onClick=${() => act('plans', x.id, { who: x.who === n ? undefined : n }, `${brief('plans', x)}: ${x.who === n ? 'никто не взял' : 'делает ' + n}`)}>${n}</button>`)}</div></section>
    <${Note} f="plans" x=${x} hint="Подробности" />
    <${Asks} f="plans" x=${x} />
    <${Links} f="plans" x=${x} />
    <${Talk} f="plans" x=${x} /><${Foot} f="plans" x=${x} />`;
}

function History() {
  const [list, setList] = useState(null), [page, setPage] = useState(1), [end, setEnd] = useState(false), [bad, setBad] = useState(false);
  useEffect(() => { let on = true; log(page).then(r => { if (on) { setList(l => [...(page > 1 && l || []), ...r]); setEnd(r.length < 60); setBad(false); } }, () => on && setBad(true)); return () => { on = false; }; }, [page]);
  let last = '';
  return html`<header class="ph"><div class="pt"><h2>История</h2></div><button class="x" aria-label="Закрыть" onClick=${close}>×</button></header>
    ${bad && html`<p class="comp warn">История не загрузилась, проверь связь.</p>`}${!list && !bad && html`<p class="dim">Загружаю…</p>`}
    <div class="log">${(list || []).filter(c => c.text !== FILE).map(c => { const d = day(c.at), [top, ...rest] = c.text.split('\n').filter(l => l && !/^co-authored-by:/i.test(l)), lines = / и ещё \d+$/.test(top) ? rest : [[top, ...rest].join(' ')], head = d !== last && html`<h3>${d}</h3>`; last = d;
      return html`<div key=${c.id}>${head}<p><time>${clock(c.at)}</time><span><b>${c.by}</b> ${lines.map(l => html`<span class="ln">${l}</span>`)}</span></p></div>`; })}</div>
    ${list && !end && html`<button class="btn" onClick=${() => setPage(page + 1)}>Раньше</button>`}`;
}

function Invite() {
  const [name, setName] = useState(''), [ok, setOk] = useState(false), link = inviteLink(name.trim()), box = useRef();
  const copy = async () => { try { await navigator.clipboard.writeText(link); } catch { box.current.select(); document.execCommand('copy'); } setOk(true); setTimeout(() => setOk(false), 4000); };
  return html`<header class="ph"><div class="pt"><h2>Позвать друга</h2></div><button class="x" aria-label="Закрыть" onClick=${close}>×</button></header>
    <p>Другу хватит ссылки: регистрироваться нигде не нужно. По ней он сможет менять всё то же, что и ты.</p>
    <section><h3>Как его подписывать</h3><input id="friend" value=${name} placeholder="Имя, можно оставить пустым" aria-label="Имя друга" autocomplete="off" onInput=${e => { setName(e.target.value); setOk(false); }} /></section>
    <button class="btn wide" onClick=${copy}>${ok ? 'Скопировано' : 'Скопировать ссылку'}</button>
    <input ref=${box} class="ghost" readonly tabindex="-1" aria-hidden="true" value=${link} />
    <p class="dim">Внутри ссылки ключ от плана, поэтому отправляй её лично, а не в общий чат. Просто адрес сайта другу не подойдёт. Себе на телефон можно открыть такую же.</p>`;
}

const VIEW = { mods: ModPanel, own: OwnPanel, plans: PlanPanel, crafts: CraftPanel, bugs: BugPanel };
export function Panel() {
  const x = U.id && S.view[U.tab][U.id], View = U.side === 'history' ? History : U.side === 'invite' ? Invite : U.side === 'questions' ? Questions : x && VIEW[U.tab], box = useRef();
  useEffect(() => { if (box.current) { box.current.scrollTop = 0; } }, [U.id, U.side, U.tab]);
  useEffect(() => { if (x && isNew(x)) { see(x.id); bump(); } }, [x?.u]);
  if (!View) return null;
  return html`<aside class="panel" ref=${box} aria-label="Карточка"><${View} key=${U.side || U.tab + '/' + U.id} x=${x} /></aside>`;
}
