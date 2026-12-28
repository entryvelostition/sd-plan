// Что открыто на экране. Адрес держит вкладку и карточку, поэтому ссылку можно переслать, а «назад» закрывает карточку.
import { S, bump, see, act } from './store.js';

export const TABS = [['mods', 'Моды'], ['crafts', 'Крафты'], ['own', 'Свои моды'], ['plans', 'Планы'], ['bugs', 'Баги']];
export const COLS = { mods: ['idea', 'go', 'no'], crafts: ['idea', 'go', 'done'], own: ['idea', 'go', 'done'], plans: ['idea', 'go', 'done'], bugs: ['idea', 'go', 'done'] };
export const HEAD = {
  mods: { idea: 'Думаем', go: 'Берём', no: 'Не берём', done: 'В сборке' },
  crafts: { idea: 'Идеи', go: 'Делаем', done: 'Готово', no: 'Отказались' },
  own: { idea: 'Идеи', go: 'Пишем', done: 'В сборке', no: 'Отказались' },
  plans: { idea: 'Идеи', go: 'Делаем', done: 'Готово', no: 'Отказались' },
  bugs: { idea: 'Новые', go: 'Чиним', done: 'Исправлено', no: 'Не баг' },
};
export const STATE = {
  ...HEAD,
  crafts: { ...HEAD.crafts, idea: 'Идея' }, own: { ...HEAD.own, idea: 'Идея' }, plans: { ...HEAD.plans, idea: 'Идея' }, bugs: { ...HEAD.bugs, idea: 'Новый' },
  inst: { done: 'Оставляем', idea: 'Под вопросом', no: 'Убираем' },
};
export const stateName = (f, x, s = x.s) => (f === 'mods' && x.inst && STATE.inst[s]) || STATE[f][s];
export const CATS = { tech: 'Техника', magic: 'Магия', adv: 'Приключения', world: 'Мир', food: 'Еда', decor: 'Декор', util: 'Удобства', look: 'Графика и звук', opt: 'Оптимизация', lib: 'Библиотеки' };

export const U = { tab: 'mods', id: null, side: null, q: '', cat: '', only: '', pack: false, col: { mods: 'idea', crafts: 'idea', own: 'done', plans: 'idea', bugs: 'idea' }, shot: null, toast: null, drag: null, land: null };
export const set = p => { Object.assign(U, p); bump(); };

export function route() {
  if (/^#join=/.test(location.hash)) return location.reload();      // приглашение открыли в уже открытой вкладке
  const [tab, id] = location.hash.slice(1).split('/');
  if (['history', 'invite', 'questions'].includes(tab)) return set({ side: tab, id: null });
  const t = TABS.some(x => x[0] === tab) ? tab : U.tab;
  set({ tab: t, id: id || null, side: null, ...(t === U.tab ? {} : { only: '', cat: '' }) });
  if (id) see(id);
}
export const go = (tab, id) => { location.hash = id ? `${tab}/${id}` : tab; route(); };
export const close = () => go(U.tab);

let gone = 0;
/* what — запись, о которой речь: { f, x, s }, тогда сигнал показывает её значок и новое решение */
export function toast(text, undo, what) {
  clearTimeout(gone);
  gone = setTimeout(() => set({ toast: null }), undo ? 8000 : 5000);
  set({ toast: { text, undo, ...what, n: gone } });
}

export const titleOf = (f, x) => (f === 'crafts' ? x.t || x.name || 'Крафт' : x.t) || 'Без названия';
/* планы бывают на несколько абзацев: в истории, сигналах и ссылках хватает начала */
export const short = t => { const l = (t || '').trim().split(/\r?\n/)[0].trim(); return l.length > 80 ? l.slice(0, 79).trimEnd() + '…' : l; };
export const brief = (f, x) => short(titleOf(f, x));
export function move(f, x, s, title = brief(f, x)) {
  if (x.s === s) return;
  const was = x.s, to = stateName(f, x, s);
  U.land = x.id; setTimeout(() => { if (U.land === x.id) U.land = null; }, 900);      // карточка вспыхнет на новом месте
  act(f, x.id, { s }, `${title} → ${to}`);
  toast(title, () => act(f, x.id, { s: was }, `${title} → ${stateName(f, x, was)}`), { f, x, s });
}
/* всё, что ссылается на мод: крафты по предметам и явным ссылкам, свои моды, планы */
export const linked = (f, id, extra = () => false) => Object.values(S.view[f]).filter(x => x.mods?.[id] || extra(x));
