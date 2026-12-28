// Вопросы с готовыми ответами. Живут у карточки, а всё, что ждёт ответа, собрано в одном списке.
import { html, useState } from '../vendor/ui.js';
import { S, edit } from './store.js';
import { titleOf, close } from './nav.js';
import { people } from './panel.js';
import { titled } from './craft.js';
import { uid, when } from './util.js';

const KINDS = ['bugs', 'crafts', 'mods', 'own', 'plans'];
const answers = q => Object.entries(q.a || {}).sort((a, b) => a[1].at - b[1].at);
export const open = q => !q.ok && (q.to ? !q.a?.[q.to] : !answers(q).length);
const mine = q => q.by !== S.me && (!q.to || q.to === S.me);
const list = x => Object.entries(x.q || {}).sort((a, b) => a[1].at - b[1].at);
const everywhere = () => KINDS.flatMap(f => Object.values(S.view[f]).flatMap(x => list(x).map(([id, q]) => ({ f, x: f === 'crafts' ? titled(x) : x, id, q })))).sort((a, b) => a.q.at - b.q.at);
export const forMe = () => everywhere().filter(e => open(e.q) && mine(e.q));
export const pending = x => list(x).some(([, q]) => open(q));

function Question({ f, x, id, q }) {
  const got = q.a?.[S.me]?.x, own = got && !q.o?.includes(got), [v, setV] = useState(''), [free, setFree] = useState(false), title = titleOf(f, x);
  const say = t => edit(f, x.id, [[['q', id, 'a', S.me], t === undefined ? undefined : { x: t, at: Date.now() }]], `${title}: ${t === undefined ? 'ответ убран' : `ответ «${t.slice(0, 80)}»`}`);
  const send = e => { e.preventDefault(); if (v.trim()) { say(v.trim()); setV(''); setFree(false); } };
  const others = answers(q).filter(([who]) => who !== S.me);
  return html`<div class="ask">
    <p class="aq">${q.t}</p>
    <p class="dim small">${q.by}${q.to ? ` → ${q.to}` : ' спрашивает'}, ${when(q.at)}
      ${q.by === S.me && html` <button class="link" onClick=${() => edit(f, x.id, [[['q', id], undefined]], `${title}: вопрос убран`)}>удалить</button>`}</p>
    ${q.ok ? html`<p>Решено: <b>${typeof q.ok === 'string' ? q.ok : answers(q).at(-1)?.[1].x || 'да'}</b></p>` : html`
      <div class="opts">${(q.o || []).map(o => html`<button key=${o} class=${got === o ? 'on' : ''} aria-pressed=${got === o} onClick=${() => say(got === o ? undefined : o)}>${o}</button>`)}
        ${own && html`<button class="on" aria-pressed="true" onClick=${() => say(undefined)}>${got}</button>`}
        ${!free && html`<button class="link" onClick=${() => setFree(true)}>Свой ответ</button>`}</div>
      ${free && html`<form class="send" onSubmit=${send}><input id=${'own-' + id} value=${v} placeholder="Свой ответ" aria-label="Свой ответ" maxlength="300" ref=${e => { if (e && !e.dataset.on) { e.dataset.on = 1; e.focus(); } }} onInput=${e => setV(e.target.value)}
        onKeyDown=${e => { if (e.key === 'Escape') { e.stopPropagation(); setFree(false); } }} /><button class="btn">Ответить</button></form>`}
      ${others.length > 0 && html`<ul class="said">${others.map(([who, a]) => html`<li key=${who}><b>${who}</b>: ${a.x}</li>`)}</ul>`}`}
  </div>`;
}

export function Asks({ f, x }) {
  const [on, setOn] = useState(false), [t, setT] = useState(''), [o, setO] = useState(''), [to, setTo] = useState(''), all = list(x);
  const ask = e => {
    e.preventDefault(); if (!t.trim()) return;
    const opts = [...new Set(o.split(/\r?\n/).map(l => l.trim().slice(0, 200)).filter(Boolean))];
    edit(f, x.id, [[['q', uid()], { t: t.trim(), o: opts, by: S.me, at: Date.now(), ...(to ? { to } : {}) }]], `${titleOf(f, x)}: вопрос «${t.trim().slice(0, 80)}»`);
    setOn(false); setT(''); setO(''); setTo('');
  };
  return html`<section><h3>Вопросы</h3>
    ${all.map(([id, q]) => html`<${Question} key=${id} f=${f} x=${x} id=${id} q=${q} />`)}
    ${on ? html`<form class="newask" onSubmit=${ask} onKeyDown=${e => { if (e.key === 'Escape') { e.stopPropagation(); setOn(false); } }}>
        <input id="ask-t" value=${t} placeholder="Что надо решить" aria-label="Вопрос" maxlength="300" onInput=${e => setT(e.target.value)} />
        <textarea id="ask-o" rows="3" value=${o} placeholder="Варианты, каждый с новой строки" aria-label="Варианты ответа" onInput=${e => setO(e.target.value)}></textarea>
        <div class="rbar"><select id="ask-to" aria-label="Кого спрашиваем" value=${to} onChange=${e => setTo(e.target.value)}><option value="">Всех</option>${people().filter(n => n !== S.me).map(n => html`<option key=${n} value=${n}>${n}</option>`)}</select>
          <button class="btn" disabled=${!t.trim()}>Спросить</button><button type="button" class="link" onClick=${() => setOn(false)}>Отмена</button></div></form>`
      : html`<button class="link" onClick=${() => setOn(true)}>Задать вопрос с вариантами</button>`}
  </section>`;
}

/* Отвеченное не пропадает из-под руки: список запоминаем, пока он открыт. */
export function Questions() {
  const [seen] = useState(() => new Set()), all = everywhere();
  all.forEach(e => { if (open(e.q)) seen.add(e.id); });
  const now = all.filter(e => seen.has(e.id)), me = now.filter(e => mine(e.q)), rest = now.filter(e => !mine(e.q));
  const block = (name, l) => l.length > 0 && html`<section>${name && html`<h3>${name}</h3>`}${l.map(e => html`<div class="asked" key=${e.id}><a class="link" href=${`#${e.f}/${e.x.id}`}>${titleOf(e.f, e.x)}</a><${Question} ...${e} /></div>`)}</section>`;
  return html`<header class="ph"><div class="pt"><h2>Вопросы</h2></div><button class="x" aria-label="Закрыть" onClick=${close}>×</button></header>
    ${!now.length && html`<p class="dim">Все вопросы разобраны. Новый можно задать из любой карточки.</p>`}
    ${block(rest.length ? 'Ждут тебя' : '', me)}${block('Ждут других', rest)}`;
}
