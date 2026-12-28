// Подсказка идёт за курсором, как у предмета в игре. Текст берётся из data-tip, строка поменьше — из data-sub.
const box = document.createElement('div'), name = document.createElement('b'), more = document.createElement('span');
box.className = 'tip'; box.hidden = true; box.append(name, more); document.body.append(box);
const hide = () => { box.hidden = true; };
addEventListener('pointermove', e => {
  const t = e.pointerType === 'mouse' && !e.buttons && e.target.closest?.('[data-tip]');
  if (!t) return hide();
  const { tip, sub = '' } = t.dataset;
  if (name.textContent !== tip) name.textContent = tip;
  if (more.textContent !== sub) more.textContent = sub;
  more.hidden = !sub; box.hidden = false;
  const w = box.offsetWidth, h = box.offsetHeight, x = e.clientX + 18 + w > innerWidth - 10 ? e.clientX - w - 14 : e.clientX + 18;
  box.style.transform = `translate(${Math.max(10, Math.round(x))}px, ${Math.round(Math.min(Math.max(10, e.clientY - 26), innerHeight - h - 10))}px)`;
}, { passive: true });
for (const k of ['pointerdown', 'scroll', 'keydown', 'blur']) addEventListener(k, hide, { passive: true, capture: true });
document.documentElement.addEventListener('pointerleave', hide);
