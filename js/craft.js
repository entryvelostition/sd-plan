import { html, useState, useEffect, useRef } from '../vendor/ui.js';
import { S, edit, act } from './store.js';
import { refs, Slot, ItemIcon, Field, States, Head, Links, Note, Talk, Foot, cls } from './parts.js';
import { D, loadItems, nameOf, nsOf, find, recent, used } from './items.js';
import { Asks } from './ask.js';
import { uid } from './util.js';

/* Названия способов — как в игре. Числа — размеры сетки; без них рецепт пишется списком. */
export const WAYS = [
  ['craft', 'Верстак', 'minecraft:crafting_table', 3], ['mech', 'Механическая сборка', 'create:mechanical_crafter', 3, 5, 7, 9], ['arcane', 'Магический верстак', 'thaumaturge:arcane_workbench', 3],
  ['mix', 'Смешивание', 'create:mechanical_mixer'], ['press', 'Прессование', 'create:mechanical_press'], ['crush', 'Дробление', 'create:crushing_wheel'], ['saw', 'Распиловка', 'create:mechanical_saw'],
  ['fill', 'Наполнение дозатором', 'create:spout'], ['deploy', 'Автономное создание', 'create:deployer'], ['seq', 'Последовательная сборка', 'create:precision_mechanism'],
  ['rune', 'Рунический алтарь', 'botania:runic_altar'], ['petal', 'Лепестковая чаша', 'botania:apothecary_default'], ['mana', 'Бассейн маны', 'botania:mana_pool'],
  ['terra', 'Теллурическая агломерация', 'botania:terra_plate'], ['elven', 'Торговля с эльфами', 'botania:alfheim_portal'],
  ['crucible', 'Тигель', 'thaumaturge:crucible'], ['infuse', 'Магическая инфузия', 'thaumaturge:infusion_matrix'],
  ['matter', 'Репликатор материи', 'sdmatter:matter_replicator'], ['smelt', 'Печь', 'minecraft:furnace'], ['smith', 'Кузнечный стол', 'minecraft:smithing_table'], ['cook', 'Кухонная кастрюля', 'farmersdelight:cooking_pot'],
  ['other', 'Другой способ', 'minecraft:crafter'],
].map(([id, name, icon, ...sizes]) => ({ id, name, icon, sizes }));
export const way = c => WAYS.find(w => w.id === c.st) || WAYS[0];
const size = c => { const w = way(c); return w.sizes.length ? (w.sizes.includes(c.n) ? c.n : w.sizes[0]) : 0; };

export const parts = c => [...(size(c) ? Object.values(c.g || {}).map(i => [i, 1]) : Object.values(c.in || {}).map(x => [x.i, x.n || 1]))];
/* моды, которые крафт связывает: по предметам рецепта, кроме ванильных */
export function modsOf(c) {
  const ns = new Set([c.out?.i, ...parts(c).map(p => p[0])].map(nsOf).filter(n => n && n !== 'minecraft'));
  return [...ns].map(n => [n, Object.values(S.view.mods).find(m => m.ns?.includes(n))?.id]);
}
export const craftMods = c => [...new Set([...modsOf(c).map(m => m[1]).filter(Boolean), ...Object.keys(c.mods || {}).filter(refs)])];
export const titled = c => ({ ...c, name: nameOf(c.out?.i) || 'Новый крафт' });

const Arrow = () => html`<svg class="arrow" viewBox="0 0 22 15" aria-hidden="true"><path d="M0 6h13V5h1V4h-1V3h-1V2h-1V1h-1V0h2v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1h1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-1v1h-2v-1h1v-1h1v-1h1v-1h1v-1h1V9H0z"/></svg>`;

/* рецепт на карточке доски */
export function MiniCraft({ c }) {
  const n = size(c), list = Object.values(c.in || {}).sort((a, b) => a.o - b.o);
  return html`<span class="gui mini" style=${n > 3 ? { '--u': 1.5 * 3 / n + 'px' } : undefined}>
    ${n ? html`<span class="grid" style=${{ '--n': n }}>${Array.from({ length: n * n }, (_, k) => html`<${Slot} key=${k} i=${c.g?.[k]} />`)}</span>`
      : html`<span class="line">${(list.length ? list : [{}]).slice(0, 6).map((x, k) => html`<${Slot} key=${k} i=${x.i} n=${x.n} />`)}</span>`}
    <${Arrow} /><span class="res"><${Slot} i=${c.out?.i} n=${c.out?.n} /></span>
  </span>`;
}

export function CraftPanel({ x: c }) {
  const w = way(c), n = size(c), t = titled(c).name;
  const [slot, setSlot] = useState(c.out?.i ? null : 'out'), [hand, setHand] = useState(null), [q, setQ] = useState('');
  const paint = useRef(false), box = useRef();
  useEffect(() => { loadItems(); const up = () => { paint.current = false; }; addEventListener('pointerup', up); return () => removeEventListener('pointerup', up); }, []);

  const at = k => (k === 'out' ? c.out?.i : n ? c.g?.[k] : c.in?.[k]?.i);
  const write = (k, i) => {
    if (k === 'out') return edit('crafts', c.id, [[['out'], i ? { i, n: c.out?.n || 1 } : undefined]], `Крафт «${nameOf(i) || t}»`);
    /* то же самое ещё раз — это +1 к количеству; в последовательной сборке шаги повторяются, там строка новая */
    const twin = k === 'new' && w.id !== 'seq' && Object.entries(c.in || {}).find(e => e[1].i === i);
    if (twin) return edit('crafts', c.id, [[['in', twin[0], 'n'], (twin[1].n || 1) + 1]], `Крафт «${t}»: рецепт`);
    const key = k === 'new' ? uid() : k, order = Math.max(0, ...Object.values(c.in || {}).map(x => x.o || 0)) + 1;
    edit('crafts', c.id, [n ? [['g', String(key)], i] : [['in', key], i ? { ...(c.in?.[key] || { n: 1, o: order }), i } : undefined]], `Крафт «${t}»: рецепт`);
  };
  const press = (k, e) => {
    if (e.button === 2) return;
    if (!hand) { setSlot(k); if (matchMedia('(hover:hover)').matches) setTimeout(() => box.current?.focus()); return; }
    if (k === 'new') return write(k, hand);
    paint.current = at(k) !== hand;
    write(k, at(k) === hand ? undefined : hand); setSlot(null);
  };
  const over = k => { if (paint.current && hand && n && k !== 'out' && at(k) !== hand) write(k, hand); };
  const take = i => { used(i); setHand(i); if (slot != null) { write(slot, i); setSlot(null); } };
  const bind = k => ({
    onPointerDown: e => { e.currentTarget.releasePointerCapture?.(e.pointerId); press(k, e); }, onPointerEnter: () => over(k),
    onContextMenu: e => { e.preventDefault(); write(k, undefined); }, on: slot === k,
    onClick: e => { if (!e.detail) press(k, e); },  // нажатие с клавиатуры
    onKeyDown: e => { if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); write(k, undefined); } },
  });
  const cnt = (v, set) => html`<input class="num" type="number" min="1" max="9999" value=${v || 1} aria-label="Количество" onChange=${e => set(Math.max(1, Math.min(9999, Math.round(+e.target.value) || 1)))} />`;
  const list = Object.entries(c.in || {}).sort((a, b) => a[1].o - b[1].o), hits = q.trim() ? find(q) : [];
  const total = new Map(); for (const [i, k] of parts(c)) if (i) total.set(i, (total.get(i) || 0) + k);
  const picked = slot != null && slot !== 'new' && at(slot);

  return html`<${Head} f="crafts" x=${c}>
      <h2 class="r-title">${t}</h2>
    </${Head}>
    <${States} f="crafts" x=${c} />
    <section class="work" onKeyDown=${e => { if (e.key === 'Escape' && hand) { e.stopPropagation(); setHand(null); } }}>
      <div class="how">
        <select id="way" aria-label="Способ" value=${w.id} onChange=${e => act('crafts', c.id, { st: e.target.value }, `Крафт «${t}»: способ`)}>${WAYS.map(o => html`<option key=${o.id} value=${o.id}>${o.name}</option>`)}</select>
        ${w.sizes.length > 1 && html`<select id="size" aria-label="Размер сетки" value=${n} onChange=${e => act('crafts', c.id, { n: +e.target.value }, `Крафт «${t}»: размер`)}>${w.sizes.map(k => html`<option key=${k} value=${k}>${k} × ${k}</option>`)}</select>`}
      </div>
      <div class=${cls('gui', n > 5 && 'tall')} style=${n > 3 ? { '--u': n > 7 ? '1.75px' : '2px' } : undefined}>
        ${n ? html`<div class="grid" style=${{ '--n': n }}>${Array.from({ length: n * n }, (_, k) => html`<${Slot} key=${k} i=${c.g?.[k]} ...${bind(k)} />`)}</div>`
          : html`<div class="rows">${list.map(([k, x]) => html`<div key=${k}><${Slot} i=${x.i} ...${bind(k)} />${cnt(x.n, v => edit('crafts', c.id, [[['in', k, 'n'], v]], `Крафт «${t}»: рецепт`))}<span>${nameOf(x.i)}</span>
              <button class="x" aria-label=${'Убрать ' + nameOf(x.i)} onClick=${() => write(k, undefined)}>×</button></div>`)}
            <div><${Slot} label="Добавить ингредиент" ...${bind('new')} /><span class="dim">${list.length ? 'ещё' : 'ингредиент'}</span></div></div>`}
        <${Arrow} />
        <div class="res"><${Slot} big i=${c.out?.i} label="Что получится" ...${bind('out')} />${c.out?.i && cnt(c.out.n, v => edit('crafts', c.id, [[['out', 'n'], v]], `Крафт «${t}»: рецепт`))}</div>
      </div>
      ${n > 0 && total.size > 0 && html`<p class="sum">${[...total].map(([i, k]) => `${nameOf(i)}${k > 1 ? ' ×' + k : ''}`).join(', ')}</p>`}
      <p class="tip-line">${hand ? html`<span class="hand"><${ItemIcon} i=${hand} /></span><span>${nameOf(hand)} в руке: нажимай на ячейки. <button class="link" onClick=${() => setHand(null)}>Убрать из руки</button></span>`
        : picked ? html`<span>${nameOf(picked)}. <button class="link" onClick=${() => write(slot, undefined)}>Очистить ячейку</button></span>`
        : html`<span>${slot === 'out' ? 'Найди предмет, который получится.' : 'Нажми на ячейку и найди предмет.'}</span>`}</p>
      <div class="pick">
        <input ref=${box} id="item" type="search" value=${q} placeholder=${D.map ? 'Предмет, id или @мод' : D.bad ? 'Предметы не загрузились, пробую ещё' : 'Загружаю предметы…'} aria-label="Поиск предмета" autocomplete="off" onInput=${e => setQ(e.target.value)}
          onKeyDown=${e => { if (e.key === 'Enter' && q.trim()) { e.preventDefault(); take(hits[0]?.id || '~' + q.trim()); setQ(''); } if (e.key === 'Escape' && (q || !hand)) { e.stopPropagation(); if (q) setQ(''); else e.target.blur(); } }} />
        ${q.trim() ? html`<div class="found">
          ${hits.map(h => html`<button key=${h.id} class=${hand === h.id ? 'at' : ''} title=${h.id} onClick=${() => take(h.id)}><${ItemIcon} i=${h.id} /><span>${h.name}</span><small>${h.mod}</small></button>`)}
          ${D.map && html`<button class="own" onClick=${() => { take('~' + q.trim()); setQ(''); }}><span>${hits.length ? 'Нужного нет, вписать' : 'Такого предмета в сборке нет, вписать'} «${q.trim()}»</span></button>`}
        </div>` : recent().length > 0 && html`<div class="recent" aria-label="Недавние предметы">${recent().map(i => html`<${Slot} key=${i} i=${i} on=${hand === i} onClick=${() => (hand === i ? setHand(null) : take(i))} />`)}</div>`}
      </div>
    </section>
    <section><h3>Ещё нужно</h3><${Field} line id="extra" key=${c.id} placeholder="мана, эссенция, жидкость, нагрев" aria-label="Ещё нужно" value=${c.x} onSave=${v => act('crafts', c.id, { x: v || undefined }, `Крафт «${t}»: рецепт`)} />
      <label class="check"><input type="checkbox" checked=${!!c.rep} onChange=${e => act('crafts', c.id, { rep: e.target.checked || undefined }, `Крафт «${t}»: ${e.target.checked ? 'вместо старого рецепта' : 'старый рецепт остаётся'}`)} />Вместо старого рецепта</label></section>
    <${Links} f="crafts" x=${titled(c)} auto=${modsOf(c).map(m => m[1]).filter(Boolean)} label="Какие моды связывает" />
    <${Note} f="crafts" x=${titled(c)} hint="Зачем такой рецепт, что он закрывает или открывает" />
    <${Asks} f="crafts" x=${titled(c)} />
    <${Talk} f="crafts" x=${titled(c)} /><${Foot} f="crafts" x=${titled(c)} />`;
}
