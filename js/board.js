import { html, useState } from '../vendor/ui.js';
import { S, act, create, edit, isNew, seeAll } from './store.js';
import { U, COLS, HEAD, CATS, set, go, move, linked, short } from './nav.js';
import { ModIcon, Adder, Tags, Thing, refs, say, cls } from './parts.js';
import { MiniCraft, craftMods, modsOf, titled, way, parts } from './craft.js';
import { addText, addHit, suggest } from './mods.js';
import { loadItems, find, nameOf } from './items.js';
import { BugForm, BugLine } from './bugs.js';
import { pending } from './ask.js';
import { count, low, plain } from './util.js';

/* ---------- отбор ---------- */
function words(f, x) {
  const talk = Object.values(x.c || {}).map(c => c.x), near = Object.keys(x.mods || {}).map(id => refs(id)?.t);
  const own = f === 'mods' ? [x.d, x.sl, CATS[x.cat]] : f === 'crafts' ? [x.name, way(x).name, x.x, ...parts(x).map(p => nameOf(p[0])), ...craftMods(x).map(id => refs(id)?.t)]
    : f === 'own' ? [x.d, ...Object.values(x.todo || {}).map(t => t.t)] : [x.who, x.hot && 'мешает играть'];
  return low([x.t, x.note, ...own, ...talk, ...Object.values(x.q || {}).flatMap(q => [q.t, ...(q.o || [])]), ...near].filter(Boolean).join(' '));
}
export const all = f => (f === 'crafts' ? Object.values(S.view.crafts).map(titled) : Object.values(S.view[f]));
/* берём, но мод ещё ни с чем не связан: ни крафта, ни своего мода, ни плана */
const deco = new Set(['lib', 'opt', 'util', 'look', 'decor']);
export const loose = m => m.s === 'go' && !deco.has(m.cat) && !crafts(m.id).length && !linked('own', m.id).length && !linked('plans', m.id).length;
export const crafts = id => all('crafts').filter(c => c.s !== 'no' && craftMods(c).includes(id));

export function pick(f, bare) {
  const q = low(U.q).split(/\s+/).filter(Boolean);
  return all(f).filter(x => (!q.length || (t => q.every(w => t.includes(w)))(words(f, x)))
    && (bare || ((!U.cat || (f === 'mods' ? x.cat === U.cat : craftMods(x).includes(U.cat)))
      && (U.only !== 'new' || isNew(x)) && (U.only !== 'loose' || loose(x)))));
}

/* ---------- строки ---------- */
const NEXT = { mods: { idea: [['go', 'Берём'], ['no', 'Нет']], go: [['done', 'Поставили']], no: [['idea', 'Вернуть']] } };
const next = (f, x) => (f === 'mods' ? (x.inst ? [['done', 'Оставить']] : NEXT.mods[x.s]) : x.s === 'idea' ? [['go', HEAD[f].go]] : x.s === 'go' ? [['done', HEAD[f].done]] : x.s === 'no' ? [['idea', 'Вернуть']] : []) || [];

function ModLine({ x }) {
  const n = crafts(x.id).length, votes = Object.entries(x.v || {}), bad = x.comp === 'none' ? 'нет под 1.21.1' : x.comp === 'fabric' && 'только Fabric';
  const bits = [x.inst && x.s !== 'done' && 'уже стоит', n > 0 && count(n, 'крафт', 'крафта', 'крафтов'), ...(x.s === 'idea' ? votes.map(([who, v]) => `${who} ${v > 0 ? 'за' : 'против'}`) : [])].filter(Boolean);
  return html`<${ModIcon} m=${x} /><span class="tx"><b>${x.t}</b>
    <small class=${x.note ? 'mine' : ''}>${x.look ? 'ищу на Modrinth…' : plain(x.note) || (x.ask ? 'не нашёл точно, уточни в карточке' : x.d)}</small>
    ${bad && html`<small class="bad">${bad}</small>`}${bits.length > 0 && html`<small class="bits">${bits.join(' · ')}</small>`}</span>`;
}
function CraftLine({ x }) {
  const names = modsOf(x).map(([ns, id]) => refs(id)?.t || ns);
  return html`<${MiniCraft} c=${x} /><span class="tx"><b>${x.name}${x.out?.n > 1 ? ` ×${x.out.n}` : ''}</b><small>${way(x).name}${x.rep ? ', вместо старого' : ''}</small>
    ${names.length > 0 && html`<small class="bits">${names.join(' + ')}</small>`}${x.note && html`<small class="mine">${plain(x.note)}</small>`}</span>`;
}
/* первый абзац — заголовок, остальное уходит в пояснение */
function PlanLine({ x }) {
  const [top, ...rest] = (x.t || '').trim().split(/\r?\n\s*/), more = plain([...rest, x.note].filter(Boolean).join(' '));
  return html`<span class="tx"><b class="long">${say(top)}</b>${more && html`<small class="mine">${more}</small>`}<${Tags} x=${x} who=${x.who} /></span>`;
}
function OwnLine({ x }) {
  const todo = Object.values(x.todo || {}), done = todo.filter(t => t.x).length;
  return html`<${ModIcon} m=${x} /><span class="tx"><b>${x.t} ${x.ver && html`<i class="ver">${x.ver}</i>`}</b><small>${x.d}</small>${todo.length > 0 && html`<small class="bits">сделано ${done} из ${todo.length}</small>`}</span>`;
}
/* невыполненное видно прямо на доске и отмечается, не открывая карточку */
export function Todo({ x, limit }) {
  const list = Object.entries(x.todo || {}).sort((a, b) => (a[1].x ? 1 : 0) - (b[1].x ? 1 : 0) || a[1].at - b[1].at), open = limit ? list.filter(t => !t[1].x) : list;
  if (!open.length) return null;
  return html`<ul class="todo">${open.slice(0, limit).map(([id, t]) => html`<li key=${id}><label class="check"><input type="checkbox" checked=${!!t.x}
      onChange=${e => edit('own', x.id, [[['todo', id, 'x'], e.target.checked ? 1 : undefined]], `${x.t}: ${e.target.checked ? 'сделано' : 'снова в работе'} «${t.t}»`)} /><span class=${t.x ? 'off' : ''}>${t.t}</span></label>
      ${!limit && html`<button class="x" aria-label=${'Удалить: ' + t.t} onClick=${() => edit('own', x.id, [[['todo', id], undefined]], `${x.t}: убрано «${t.t}»`)}>×</button>`}</li>`)}
    ${limit && open.length > limit && html`<li class="more">и ещё ${open.length - limit}</li>`}</ul>`;
}
const Bubble = () => html`<svg viewBox="0 0 9 8" shape-rendering="crispEdges" aria-hidden="true"><path d="M1 0h7v1h1v4H8v1H4v1H3v1H2V6H1V5H0V1h1z"/></svg>`;
const LINE = { mods: ModLine, crafts: CraftLine, own: OwnLine, plans: PlanLine, bugs: BugLine };

export function Row({ f, x }) {
  const Line = LINE[f], talk = Object.keys(x.c || {}).length, ask = pending(x);
  return html`<li class=${cls('row', 'r-' + f, U.id === x.id && 'on', U.land === x.id && 'land')} draggable="true"
      onDragStart=${e => { e.dataTransfer.setData('text/plain', x.t || ''); e.dataTransfer.effectAllowed = 'move'; U.drag = x; }} onDragEnd=${() => { U.drag = null; }}>
    <button class="hit" onClick=${() => go(f, U.id === x.id ? null : x.id)}><${Line} x=${x} />
      ${(talk > 0 || ask || isNew(x)) && html`<span class="marks">${isNew(x) && html`<i class="new" data-tip=${'Изменения от ' + x.ub} aria-label=${'Новое: изменения от ' + x.ub}>!</i>`}${ask && html`<span class="q" data-tip="Есть вопрос без ответа" aria-label="Есть вопрос без ответа">?</span>`}${talk > 0 && html`<span data-tip="Комментарии"><${Bubble} />${talk}</span>`}</span>`}</button>
    <span class="acts">${next(f, x).map(([s, name]) => html`<button key=${s} onClick=${() => move(f, x, s)}>${name}</button>`)}</span>
    ${f === 'own' && html`<${Todo} x=${x} limit=${4} />`}
  </li>`;
}

/* ---------- добавление ---------- */
function Hit({ x }) {
  return html`<${ModIcon} m=${x} /><span class="tx"><b>${x.t}</b><small>${x.mine ? `уже есть: ${HEAD.mods[x.s].toLowerCase()}` : x.d}</small></span>
    ${!x.mine && x.hint !== 'ok' && html`<em>${x.hint === 'fabric' ? 'только Fabric' : 'нет под 1.21.1'}</em>`}`;
}
const HINT = { mods: 'Название, ссылка или список', crafts: 'Что крафтим', own: 'Название мода', plans: 'Что сделать' };

function Add({ f, s }) {
  const id = `add-${f}-${s}`;
  if (f === 'bugs') return s === 'idea' && html`<${BugForm} />`;
  if (f === 'mods') return html`<${Adder} id=${id} hint=${HINT.mods} suggest=${suggest} Row=${Hit} onText=${t => addText(t, s)} onPick=${x => (x.mine ? go('mods', x.id) : addHit(x, s))} />`;
  if (f === 'crafts') {
    const start = i => { const [c] = create('crafts', [{ s, st: 'craft', out: { i, n: 1 } }], `Крафт «${nameOf(i)}»: добавлен`); go('crafts', c); };
    return html`<${Adder} id=${id} hint=${HINT.crafts} suggest=${q => loadItems().then(() => find(q, 8))} wait=${60} Row=${Thing} onText=${t => start((find(t, 1)[0]?.name.toLowerCase() === t.toLowerCase() && find(t, 1)[0].id) || '~' + t)} onPick=${x => start(x.id)} />`;
  }
  const lines = t => t.split(/\r?\n/).map(l => l.replace(/^\s*(?:[-*•–—+]|\d+[.)]|\[.?\])\s+/, '').trim()).filter(Boolean);
  return html`<${Adder} id=${id} hint=${HINT[f]} onText=${t => {
    const list = lines(t), ids = create(f, list.map(x => ({ t: x.slice(0, 300), s })), list.length > 1 ? `Добавлено ${count(list.length, ...(f === 'own' ? ['свой мод', 'своих мода', 'своих модов'] : ['план', 'плана', 'планов']))}` : `${short(list[0])}: добавлено`);
    if (f === 'own' && ids.length === 1) go('own', ids[0]);
  }} />`;
}

const EMPTY = {
  mods: { idea: 'Вставь сюда список модов, каждый с новой строки: названия или ссылки. Значки, описания и версии подтянутся сами.', go: 'Сюда то, что точно ставим. Можно вставить список или перетащить из соседней колонки.', no: 'Отказы остаются здесь, чтобы не предлагать одно и то же второй раз.' },
  crafts: { idea: 'Напиши, что крафтим, и собери рецепт прямо в сетке: предметы сборки уже загружены.', go: 'Рецепты, которые утвердили и делаем.', done: 'Крафты, которые уже есть в игре.' },
  own: { idea: 'Название будущего мода. Что он умеет и из чего состоит, допишешь в карточке.', go: 'Моды, которые сейчас пишем.', done: 'Свои моды, которые уже стоят в сборке.' },
  plans: { idea: 'Любые мысли про обновление. Несколько строк сразу станут отдельными записями.', go: 'То, за что уже взялись.', done: 'Сделанное.' },
  bugs: { idea: 'Новых багов нет. Одной строки и скриншота хватит, остальное можно дописать потом.', go: 'Баги, которые сейчас чиним.', done: 'Исправленные баги.' },
};

function Column({ f, s, list }) {
  const [over, setOver] = useState(false), [more, setMore] = useState(1);
  const items = list.filter(x => x.s === s).sort((a, b) => (s !== 'done' && (b.hot || 0) - (a.hot || 0)) || (s === 'done' ? (b.u || 0) - (a.u || 0) : (b.at || 0) - (a.at || 0)) || (a.t || '').localeCompare(b.t || '', 'ru'));
  const drop = e => { e.preventDefault(); setOver(false); const x = U.drag; if (x && S.view[f][x.id]) move(f, S.view[f][x.id], s, f === 'crafts' ? titled(x).name : undefined); };
  const can = !(f === 'own' && s === 'done');
  return html`<section class=${cls('col', 'st-' + s, over && 'over', U.col[f] === s && 'show')} onDragOver=${e => { if (U.drag) { e.preventDefault(); setOver(true); } }} onDragLeave=${e => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); }} onDrop=${drop}>
    <h2><span class="metal">${HEAD[f][s]}</span> <i>${items.length}</i></h2>
    ${can && html`<${Add} f=${f} s=${s} />`}
    ${items.length ? html`<ul class=${'l-' + f}>${items.slice(0, more * 80).map(x => html`<${Row} key=${x.id} f=${f} x=${x} />`)}</ul>`
      : html`<p class="empty">${U.q || U.cat || U.only ? 'Под этот отбор ничего не подходит.' : EMPTY[f][s]}</p>`}
    ${items.length > more * 80 && html`<button class="btn" onClick=${() => setMore(more + 1)}>Показать ещё ${Math.min(80, items.length - more * 80)}</button>`}
  </section>`;
}

export function Board({ f }) {
  const list = pick(f);
  if (f === 'mods' && U.pack) return html`<${Pack} list=${list.filter(x => x.s === 'done')} />`;
  if (U.only === 'no') return html`<main class="one st-no"><h2><span class="metal">${HEAD[f].no}</span></h2><ul class="lots">${list.filter(x => x.s === 'no').map(x => html`<${Row} key=${x.id} f=${f} x=${x} />`)}</ul></main>`;
  return html`<main class="board"><nav class="seg" aria-label="Колонки">${COLS[f].map(s => html`<button key=${s} class=${cls('st-' + s, U.col[f] === s && 'on')} onClick=${() => set({ col: { ...U.col, [f]: s } })}>${HEAD[f][s]} <span>${list.filter(x => x.s === s).length}</span></button>`)}</nav>
    ${COLS[f].map(s => html`<${Column} key=${f + s} f=${f} s=${s} list=${list} />`)}</main>`;
}

/* то, что уже стоит: по темам, стеной ячеек, как в инвентаре */
function Pack({ list }) {
  const groups = Object.entries(CATS).map(([k, name]) => [k, name, list.filter(m => (CATS[m.cat] ? m.cat : 'util') === k).sort((a, b) => (a.off ? 1 : 0) - (b.off ? 1 : 0) || a.t.localeCompare(b.t, 'ru'))]).filter(g => g[2].length);
  return html`<main class="one st-done">${groups.map(([k, name, mods]) => html`<section key=${k}><h2><span class="metal">${name}</span> <i>${mods.length}</i></h2>
    <ul class="wall">${mods.map(x => html`<li key=${x.id}><button class=${cls('cell', U.id === x.id && 'on', x.off && 'dim')} data-tip=${x.t} data-sub=${x.off ? 'выключен в 2.0.7' : x.note || x.d} onClick=${() => go('mods', U.id === x.id ? null : x.id)}><${ModIcon} m=${x} /><span>${x.t}</span></button></li>`)}</ul></section>`)}
    ${!groups.length && html`<p class="empty">Под этот отбор ничего не подходит.</p>`}</main>`;
}

/* ---------- отбор над доской ---------- */
export function Tools({ f }) {
  const list = all(f), fresh = list.filter(isNew).length, chip = (k, name, n) => html`<button class=${cls('chip', U.only === k && 'on')} aria-pressed=${U.only === k} onClick=${() => set({ only: U.only === k ? '' : k, pack: k === 'loose' || k === 'new' ? false : U.pack })}>${name} ${n}</button>`;
  const loosen = f === 'mods' ? list.filter(loose).length : 0, no = f === 'mods' ? 0 : list.filter(x => x.s === 'no').length;
  const near = f === 'crafts' ? [...new Set(list.flatMap(craftMods))].map(refs).filter(Boolean).sort((a, b) => a.t.localeCompare(b.t)) : [];
  return html`<div class="tools">
    ${f === 'mods' && html`<div class="pair"><button class=${U.pack ? '' : 'on'} onClick=${() => set({ pack: false })}>К обновлению</button><button class=${U.pack ? 'on' : ''} onClick=${() => set({ pack: true, only: '' })}>Уже в сборке <span>${list.filter(x => x.s === 'done' && !x.off).length}</span></button></div>
      <select id="cat" aria-label="Тема" value=${U.cat} onChange=${e => set({ cat: e.target.value })}><option value="">Все темы</option>${Object.entries(CATS).map(([k, v]) => html`<option key=${k} value=${k}>${v}</option>`)}</select>`}
    ${near.length > 0 && html`<select id="cat" aria-label="Мод" value=${U.cat} onChange=${e => set({ cat: e.target.value })}><option value="">Все моды</option>${near.map(m => html`<option key=${m.id} value=${m.id}>${m.t}</option>`)}</select>`}
    ${fresh > 0 && chip('new', 'Новое', fresh)}
    ${U.only === 'new' && html`<button class="link" onClick=${() => { seeAll(); set({ only: '' }); }}>Всё просмотрено</button>`}
    ${loosen > 0 && chip('loose', 'Ни с чем не связаны', loosen)}
    ${no > 0 && chip('no', HEAD[f].no, no)}
  </div>`;
}
