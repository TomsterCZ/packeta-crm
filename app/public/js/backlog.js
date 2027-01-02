// Backlog na stránce O aplikaci: dlaždice, které jdou přidat, upravit a přetáhnout.
import { h, $, $$, api, save, modal, ask, submitting } from './ui.js';

const COLORS = 6, box = $('#backlog .tiles'), err = $('#backlog .err');
let rows = [], held = null, before = [];
const order = () => $$('.tile', box).map((t) => t.dataset.id);
const fail = (e) => { err.textContent = e?.message ?? ''; err.hidden = !e; };

async function load() {
  rows = (await api('backlog')).rows;
  box.innerHTML = String(h`${rows.map((r) => h`<article class="tile c${r.color}" data-id="${r.id}" draggable="true" tabindex="0" role="button" title="Klepnutím upravíte, tažením přesunete"><h3>${r.title}</h3>${r.description && h`<p>${r.description}</p>`}</article>`)}`);
}
const show = () => load().then(() => fail(), fail);

/** Nová dlaždice dostane barvu, které je na nástěnce nejméně. */
const color = () => { const n = Array(COLORS).fill(0); rows.forEach((r) => n[r.color]++); return n.indexOf(Math.min(...n)); };
function edit(row) {
  const d = modal(h`<form><h2>${row ? 'Upravit task' : 'Nový task'}</h2><label>Název<input name="title" maxlength="300" required value="${row?.title}"></label><label>Popis<textarea name="description" rows="5">${row?.description}</textarea></label>
    <p class="err" role="alert" hidden></p><div class="foot">${row && h`<button type="button" class="btn danger">Smazat</button>`}<button type="button" class="btn" data-close>Zrušit</button><button class="btn main">Uložit</button></div></form>`);
  $('[name=title]', d).focus();
  submitting(d, async (f) => { await save('backlog', row?.id, { title: f.elements.title.value, description: f.elements.description.value, ...(row ? { version: row.version } : { color: color() }) }); await show(); });
  $('.danger', d)?.addEventListener('click', async () => {
    if (!(await ask('Smazat task', h`<b>${row.title}</b> z backlogu zmizí. Vrátit to nejde.`, { button: 'Smazat' }))) return;
    try { await api('e/backlog/' + row.id, { method: 'DELETE' }); d.close(); await show(); } catch (e) { const x = $('.err', d); x.textContent = e.message; x.hidden = false; }
  });
}
// Uložení pořadí jde za sebou, aby starší neskončilo až po novějším.
let queue = Promise.resolve();
const store = () => { const ids = order(); queue = queue.then(() => api('backlog', { body: { ids } })).then(() => fail(), async (e) => { await load().catch(() => {}); fail(e); }); };

$('#backlog .add').addEventListener('click', () => edit());
box.addEventListener('click', (e) => { const t = e.target.closest('.tile'); if (t) edit(rows.find((r) => r.id === t.dataset.id)); });
box.addEventListener('keydown', (e) => {
  const t = e.target.closest('.tile'); if (!t) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); t.click(); }
  // Přesun bez myši: Alt a šipka.
  const back = ['ArrowLeft', 'ArrowUp'].includes(e.key), to = e.altKey && (back ? t.previousElementSibling : ['ArrowRight', 'ArrowDown'].includes(e.key) && t.nextElementSibling);
  if (to) { e.preventDefault(); to[back ? 'before' : 'after'](t); t.focus(); store(); }
});
// grip: kde je tažená dlaždice uchopená a jak je velká; from: odkud se měří směr pohybu.
let grip, from;
box.addEventListener('dragstart', (e) => {
  held = e.target.closest?.('.tile'); if (!held) return; const t = held, r = t.getBoundingClientRect(); before = order();
  grip = { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; from = [e.clientX, e.clientY];
  e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', $('h3', t).textContent); setTimeout(() => t === held && t.classList.add('held'));
});
document.addEventListener('dragover', (e) => {
  if (!held) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move';
  const dx = e.clientX - from[0], dy = e.clientY - from[1]; if (Math.hypot(dx, dy) < 8) return; from = [e.clientX, e.clientY];
  // Dlaždice uhne, jakmile ji tažená překryje ze čtvrtiny. Počítají se jen ty ve směru pohybu, aby neskákaly tam a zpět.
  const x = e.clientX - grip.x, y = e.clientY - grip.y; let best = null, most = 0.25;
  for (const t of $$('.tile', box)) {
    const r = t.getBoundingClientRect(); if (t === held || dx * (r.left - x) + dy * (r.top - y) <= 0) continue;
    const over = Math.max(0, Math.min(r.right, x + grip.w) - Math.max(r.left, x)) * Math.max(0, Math.min(r.bottom, y + grip.h) - Math.max(r.top, y)) / Math.min(r.width * r.height, grip.w * grip.h);
    if (over >= most) { most = over; best = t; }
  }
  if (best) best[held.compareDocumentPosition(best) & Node.DOCUMENT_POSITION_FOLLOWING ? 'after' : 'before'](held);
});
document.addEventListener('drop', (e) => { if (held) e.preventDefault(); });
document.addEventListener('dragend', (e) => {
  if (!held) return; held.classList.remove('held'); held = null;
  if (e.dataTransfer.dropEffect === 'none') return before.forEach((id) => box.append($(`[data-id="${CSS.escape(id)}"]`, box))); // zrušeno klávesou Esc
  if (order().join() !== before.join()) store();
});
show();
