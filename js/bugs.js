// Баги: быстрая запись прямо над колонкой «Новые», строка на доске и карточка.
import { html, useState, useRef, useLayoutEffect } from '../vendor/ui.js';
import { S, act, create, mem } from './store.js';
import { toast, brief, short } from './nav.js';
import { Head, States, Note, Links, Talk, Foot, Tags, say } from './parts.js';
import { Name } from './panel.js';
import { Asks } from './ask.js';
import { Shots, Mini, PickFile, ready, send, shots, waiting, images, useTake } from './shots.js';
import { count, plain } from './util.js';

/* недописанный баг переживает переход на другую вкладку, текст — и закрытие страницы */
const draft = { pics: [], hot: false };
export function BugForm() {
  const [v, setV] = useState(() => mem.get('bug', '')), [pics, setPics] = useState(draft.pics), [hot, setHot] = useState(draft.hot), box = useRef();
  const text = t => { setV(t); mem.set('bug', t || undefined); }, keep = l => setPics(draft.pics = l), mark = h => setHot(draft.hot = h);
  const add = async files => keep([...draft.pics, ...await ready(files)]);
  useTake(add);
  useLayoutEffect(() => { const e = box.current; e.style.height = 'auto'; e.style.height = e.scrollHeight + 2 + 'px'; }, [v]);
  const go = e => {
    e?.preventDefault();
    if (!v.trim() && !pics.length) return box.current.focus();
    const [first, ...rest] = v.trim().split(/\r?\n/), t = first.trim().slice(0, 300) || 'Баг со скриншота';
    const [id] = create('bugs', [{ t, note: rest.join('\n').trim() || undefined, hot: hot ? 1 : undefined, s: 'idea' }], `Баг: ${short(t)}`);
    pics.forEach(p => send('bugs', id, p));
    text(''); keep([]); mark(false); toast('Баг записан');
  };
  return html`<form class="report" onSubmit=${go}>
    <textarea ref=${box} id="bug" rows="2" value=${v} placeholder="Что сломалось и где" aria-label="Что сломалось и где" onInput=${e => text(e.target.value)}
      onPaste=${e => { const l = images(e.clipboardData); if (l.length) { e.preventDefault(); add(l); } }}
      onKeyDown=${e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) go(e); }}></textarea>
    ${pics.length > 0 && html`<div class="shots">${pics.map((p, i) => html`<div class="shot" key=${p.url}><img src=${p.url} alt="" /><button type="button" class="x" aria-label=${`Убрать скриншот ${i + 1}`} onClick=${() => keep(pics.filter(y => y !== p))}>×</button></div>`)}</div>`}
    <div class="rbar"><${PickFile} onFiles=${add} /><label class="check"><input type="checkbox" checked=${hot} onChange=${e => mark(e.target.checked)} /><span>Мешает играть</span></label>
      <button class="btn">Записать</button></div>
    <p class="keys">Скриншот можно вставить через Ctrl+V или перетащить.</p>
  </form>`;
}

export function BugLine({ x }) {
  const n = shots(x).length, bits = [waiting(x.id).length > 0 && 'скриншот отправляется', n > 1 && count(n, 'скриншот', 'скриншота', 'скриншотов')].filter(Boolean);
  return html`<span class="tx">${x.hot && html`<small class="hot">Мешает играть</small>`}<b class="long">${say(x.t)}</b>${x.note && html`<small class="mine">${plain(x.note)}</small>`}
    ${bits.length > 0 && html`<small class="bits">${bits.join(' · ')}</small>`}<${Tags} x=${x} /></span><${Mini} x=${x} />`;
}

export function BugPanel({ x }) {
  return html`<${Head} f="bugs" x=${x}><${Name} f="bugs" x=${x} /></${Head}>
    <${States} f="bugs" x=${x} />
    <label class="check"><input type="checkbox" checked=${!!x.hot} onChange=${e => act('bugs', x.id, { hot: e.target.checked ? 1 : undefined }, `${brief('bugs', x)}: ${e.target.checked ? 'мешает играть' : 'играть не мешает'}`)} /><span>Мешает играть</span></label>
    <${Shots} f="bugs" x=${x} />
    <${Note} f="bugs" x=${x} label="Подробности" hint="Что делал перед этим, как повторить" />
    <${Asks} f="bugs" x=${x} />
    <${Links} f="bugs" x=${x} />
    <${Talk} f="bugs" x=${x} /><${Foot} f="bugs" x=${x} />`;
}
