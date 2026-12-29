// Vlastní výběr data a času místo okna prohlížeče: čas po čtvrthodinách a velké potvrzení.
// Do políčka jde dál psát z klávesnice. Na dotykových zařízeních zůstává výběr systému.
import { h, $, $$, S, date, addDays } from './ui.js';

const TYPES = ['date', 'time', 'datetime-local'], WD = ['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'], pad = (n) => String(n).padStart(2, '0');
const dow = (d) => (new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7, monthName = (m) => new Date(m + '-01T12:00:00Z').toLocaleDateString('cs-CZ', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const shift = (m, n) => { const x = new Date(m + '-01T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 7); };
const mine = (el) => el?.matches?.('input') && TYPES.includes(el.type) && !el.readOnly && !el.disabled && matchMedia('(pointer: fine)').matches;
let close = null, field = null;

function open(el) {
  if (close && field === el) return; close?.(); field = el; const hasDay = el.type !== 'time', hasTime = el.type !== 'date', box = document.createElement('div'); let day, hour, min, month;
  const load = () => { const v = el.value, t = hasDay ? v.slice(11) : v; day = hasDay ? v.slice(0, 10) || (hasTime ? S.meta.today : '') : ''; hour = t ? t.slice(0, 2) : ''; min = t ? t.slice(3, 5) : '00'; month = (day || S.meta.today).slice(0, 7); };
  const cells = () => { const first = month + '-01', from = addDays(first, -dow(first)); return Array.from({ length: 42 }, (_, i) => addDays(from, i)); };
  const pick = (k, v, now, text) => h`<button type="button" data-p="${k}" data-v="${v}" aria-pressed="${String(v === now)}">${text ?? v}</button>`;
  const draw = () => {
    const ready = (!hasDay || day) && (!hasTime || hour), text = [day && `${WD[dow(day)]} ${date(day)}`, hour && `${+hour}:${min}`].filter(Boolean).join(', ');
    box.innerHTML = String(h`<div class="pk-body">${hasDay && h`<div class="pk-cal"><div class="pk-head"><button type="button" data-p="month" data-v="-1" aria-label="Předchozí měsíc">‹</button><b>${monthName(month)}</b><button type="button" data-p="month" data-v="1" aria-label="Další měsíc">›</button></div>
      <div class="pk-days">${WD.map((d) => h`<span>${d}</span>`)}${cells().map((d) => h`<button type="button" data-p="day" data-v="${d}" aria-pressed="${String(d === day)}" aria-label="${date(d)}" class="${d.slice(0, 7) !== month && 'out'} ${d === S.meta.today && 'today'}">${+d.slice(8)}</button>`)}</div></div>`}
      ${hasTime && h`<div class="pk-time"><span>Hodina</span><div>${Array.from({ length: 16 }, (_, i) => pad(i + 6)).map((x) => pick('hour', x, hour, String(+x)))}</div><span>Minuty</span><div>${['00', '15', '30', '45'].map((x) => pick('min', x, hour && min))}</div></div>`}</div>
      <div class="pk-foot">${!el.required && el.value && h`<button type="button" class="btn" data-p="clear">Vymazat</button>`}${hasTime ? h`<button type="button" class="btn main" data-p="ok" ${!ready && 'disabled'}>${ready ? `Potvrdit ${text}` : 'Vyberte čas'}</button>` : h`<button type="button" class="btn" data-p="day" data-v="${S.meta.today}">Dnes</button>`}</div>`);
  };
  const place = () => { const r = el.getBoundingClientRect(), w = box.offsetWidth, hh = box.offsetHeight, below = r.bottom + 6; box.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px'; box.style.top = Math.max(8, below + hh <= innerHeight - 8 ? below : r.top - hh - 6 >= 8 ? r.top - hh - 6 : innerHeight - hh - 8) + 'px'; };
  const sync = () => { load(); draw(); };
  const done = (v) => { close(); if (v === el.value) return; el.value = v; delete el.dataset.keys; for (const t of ['input', 'change']) el.dispatchEvent(new Event(t, { bubbles: true })); };
  box.id = 'picker'; box.popover = 'manual'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Výběr data a času'); load(); draw();
  (el.closest('dialog') ?? document.body).append(box); box.showPopover(); place();
  addEventListener('scroll', place, true); addEventListener('resize', place); el.addEventListener('input', sync);
  close = () => { close = null; removeEventListener('scroll', place, true); removeEventListener('resize', place); el.removeEventListener('input', sync); box.remove(); };
  box.addEventListener('mousedown', (e) => e.preventDefault()); // kurzor zůstane v políčku
  box.addEventListener('click', (e) => {
    e.stopPropagation(); const b = e.target.closest('[data-p]'); if (!b) return; const { p, v } = b.dataset;
    if (p === 'clear') return done(''); if (p === 'ok') return done([day, hour && `${hour}:${min}`].filter(Boolean).join('T'));
    if (p === 'month') month = shift(month, +v); if (p === 'hour') hour = v; if (p === 'min') { min = v; hour ||= '10'; }
    if (p === 'day') { if (!hasTime) return done(v); day = v; month = v.slice(0, 7); }
    draw(); $$(`[data-p=${p}]`, box).find((x) => x.dataset.v === v)?.focus({ preventScroll: true });
  });
}
document.addEventListener('click', (e) => { if (mine(e.target)) open(e.target); });
document.addEventListener('keydown', (e) => { if (mine(e.target) && (e.key === ' ' || e.key === 'F4' || (e.altKey && e.key === 'ArrowDown'))) { e.preventDefault(); open(e.target); } });
// Esc zavře jen výběr, ne celé okno pod ním.
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && close) { e.preventDefault(); e.stopPropagation(); close(); } }, true);
// Klepnutí vedle nebo přechod do jiného políčka výběr zavře beze změny.
for (const type of ['pointerdown', 'focusin']) document.addEventListener(type, (e) => { if (close && e.target !== field && !e.target.closest?.('#picker')) close(); }, true);
