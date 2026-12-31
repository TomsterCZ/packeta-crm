// Asistent: obchodník napíše nebo nadiktuje, co se stalo, a dostane připravené akce.
// Nic se neuloží samo, každou akci potvrdí uživatel tlačítkem.
import { h, $, $$, S, api, save, label, date, when, toast, addDays, nowLocal, MIC } from './ui.js';

const NAMES = { ukol: 'Nový úkol', interakce: 'Interakce', schuzka: 'Naplánovat', poznamka: 'Poznámka', kontakt: 'Nová osoba', stav: 'Změna stavu', zasilky: 'Všechny zásilky/m (odhad)', objem: 'Naše zásilky/m', sleva: 'Sleva', otevrit: 'Otevřít firmu' };
const EXAMPLES = ['Co mám tento týden za schůzky?', 'Připrav mě na schůzku s Knihobotem', 'Knihobot: poslat ceník do pátku', 'Volal jsem s paní Novákovou z Albatrosu, chtějí svoz až po šesté. Slíbil jsem nabídku do úterý.', 'Naplánuj schůzku v Luxoru ve čtvrtek v deset'];
const num = (n) => Number(n).toLocaleString('cs-CZ');
let log = [], items = [], ctx, box, busy = false, seq = 0;

const start = (a) => (a.type === 'schuzka' ? a.day && a.time && `${a.day}T${a.time}` : !a.time && (a.day ?? S.meta.today) === S.meta.today ? nowLocal() : `${a.day ?? S.meta.today}T${a.time ?? '12:00'}`);
/** Řádky, které uživatel před uložením vidí. */
const lines = (a) => ({
  ukol: () => [['Úkol', a.title], ['Termín', date(a.due ?? addDays(S.meta.today, 7)) + (a.due ? '' : ' (termín nezazněl)')]],
  interakce: () => [['Forma', label('activity_type', a.form)], ['Kdy', when(start(a))], ['Téma', a.topic], a.person && ['S kým', who(a)], a.outcome && ['Výsledek', a.outcome]],
  schuzka: () => [['Forma', label('activity_type', a.form)], ['Kdy', start(a) ? when(start(a)) : `${a.day ? date(a.day) + ', ' : ''}doplňte ${a.day ? 'čas' : 'termín'}`], ['Téma', a.topic], a.place && ['Místo', a.place], a.person && ['S kým', who(a)]],
  poznamka: () => [['Text', a.text]],
  kontakt: () => [['Jméno', a.name], a.position && ['Funkce', a.position], a.phone && ['Telefon', a.phone], a.email && ['E-mail', a.email]],
  stav: () => [['Stav', `${a.company ? label('status', a.company.status) + ' → ' : ''}${label('status', a.value)}`]],
  zasilky: () => [['Celkem', `${a.company?.size_month ? num(a.company.size_month) + ' → ' : ''}${num(a.value)}`], a.certainty && ['Jistota', `${a.certainty} %`]],
  objem: () => [a.usual != null && ['Naše zásilky/m', num(a.usual)], a.target != null && ['Cíl', num(a.target)], a.actual != null && ['Fakt', `${num(a.actual)} ke dni ${date(S.meta.today)}`]],
  sleva: () => [['Sleva', `${a.company?.discount != null ? num(a.company.discount) + ' % → ' : ''}${num(a.value)} %`]],
  otevrit: () => [], odpoved: () => [],
})[a.type]().filter(Boolean);
const who = (a) => (a.contact ? a.contact.name : `${a.person} (není v kontaktech)`);
// Neúplnou schůzku a neznámou osobu je potřeba doplnit ve formuláři.
const ready = (a) => a.company && !['otevrit', 'odpoved'].includes(a.type) && !(a.type === 'schuzka' && !start(a)) && !(a.person && !a.contact);

async function store(a) {
  const c = a.company.id, base = { company_id: c };
  if (a.type === 'ukol') return save('tasks', null, { ...base, title: a.title, kind: 'jine', assignee_id: S.me, due_date: a.due ?? addDays(S.meta.today, 7), activity_id: items.find((x) => x.turn === a.turn && x.saved && x.type === 'interakce' && x.company?.id === c)?.saved ?? null });
  if (['interakce', 'schuzka'].includes(a.type)) return save('activities', null, { ...base, status: a.type === 'schuzka' ? 'planovano' : 'probehlo', type: a.form, topic: a.topic, starts_at: start(a), place: a.place ?? null, outcome: a.outcome ?? null, lead_id: S.me, department: ctx.department(), contacts: a.contact ? [a.contact.id] : [] });
  if (a.type === 'poznamka') return save('notes', null, { ...base, text: a.text });
  if (a.type === 'kontakt') return save('contacts', null, { ...base, name: a.name, position: a.position, telefon: a.phone, email: a.email });
  if (a.type === 'objem') { const { perf, company } = await api('companies/' + c); if (a.usual != null) return save('companies', c, { ours_month: a.usual, version: company.version }); const v = { ...(a.target != null && { target: a.target }), ...(a.actual != null && { actual: a.actual, actual_date: S.meta.today }) }; return perf.row ? save('monthly', perf.row.id, { ...v, version: perf.row.version }) : save('monthly', null, { ...base, month: perf.month, ...v }); }
  // Verze se bere čerstvá, ať změna nepřepíše nic, co mezitím uložil někdo jiný.
  const now = (await api('companies/' + c)).company, k = { stav: 'status', zasilky: 'size_month', sleva: 'discount' }[a.type], was = a.company[k] ?? null;
  if ((now[k] ?? null) !== was) { a.company = { ...a.company, [k]: now[k] }; throw new Error('Údaj mezitím někdo změnil. Zkontrolujte ho a uložte znovu.'); }
  return save('companies', c, { [k]: a.value, ...(k === 'size_month' && { size_certainty: a.certainty }), version: now.version });
}
function edit(a) {
  const company = a.company.id, done = (id) => { a.saved = id ?? true; draw(); };
  if (a.type === 'ukol') return ctx.open('tasks', a, { title: a.title, kind: 'jine', assignee_id: S.me, due_date: a.due ?? addDays(S.meta.today, 7) }, done);
  if (['interakce', 'schuzka'].includes(a.type)) return ctx.contact({ company, plan: a.type === 'schuzka' ? 1 : '', init: { type: a.form, topic: a.topic, place: a.place, outcome: a.outcome, ...(a.type === 'schuzka' ? { starts_at: start(a) || `${a.day ?? addDays(S.meta.today, 1)}T${a.time ?? '10:00'}` } : { starts_at: start(a) }), contacts: a.contact ? [a.contact.id] : [] }, person: a.contact ? null : a.person, saved: done });
  if (a.type === 'poznamka') return ctx.open('notes', a, { text: a.text }, done);
  if (a.type === 'kontakt') return ctx.open('contacts', a, { name: a.name, position: a.position, telefon: a.phone, email: a.email }, done);
}

/** Odpověď na otázku: vše už přišlo z databáze, tady se jen vypíše. */
const link = (href, t) => (href ? h`<a href="${href}">${t}</a>` : t);
const reply = (a) => h`<div class="prop"><div class="prop-h"><b>${a.title}</b>${a.company && link('#/firma/' + a.company.id, a.company.name)}</div>${a.empty && h`<p class="muted">${a.empty}</p>`}
  ${a.company ? h`<dl>${a.rows.map((r) => h`<dt>${link(r.href, r.k)}</dt><dd>${r.v}</dd>`)}</dl>` : h`<ul class="found">${a.rows.map((r) => h`<li>${link('#/firma/' + r.firm.id, r.firm.name)}<div class="small">${link(r.href, r.v)}</div></li>`)}</ul>`}${a.foot && a.rows.length > 0 && h`<p class="small muted">${a.foot}</p>`}${a.more > 0 && h`<p class="small"><a href="${a.href}">a ${num(a.more)} dalších</a></p>`}</div>`;
const item = (a) => a.type === 'odpoved' ? reply(a) : h`<div class="prop ${a.saved && 'done'}" data-n="${a.n}"><div class="prop-h"><b>${NAMES[a.type]}</b>${a.company ? h`<a href="#/firma/${a.company.id}">${a.company.name}</a>` : h`<button type="button" class="btn small" data-do="pick">Vybrat firmu</button>`}</div>
  ${lines(a).length > 0 && h`<dl>${lines(a).map(([k, v]) => h`<dt>${k}</dt><dd>${v}</dd>`)}</dl>`}<p class="err" role="alert" ${!a.error && 'hidden'}>${a.error}</p>
  ${a.saved ? h`<p class="ok">✓ Uloženo</p>` : a.company && h`<div class="acts">${a.type === 'otevrit' ? h`<a class="btn small main" href="#/firma/${a.company.id}">Otevřít</a>` : h`${ready(a) && h`<button type="button" class="btn small main" data-do="save">Uložit</button>`}${!['stav', 'zasilky', 'objem', 'sleva'].includes(a.type) && h`<button type="button" class="btn small ${!ready(a) && 'main'}" data-do="edit">${ready(a) ? 'Upravit' : 'Doplnit a uložit'}</button>`}<button type="button" class="btn small" data-do="pick">Jiná firma</button><button type="button" class="btn small" data-do="drop">Zahodit</button>`}</div>`}</div>`;
function draw() {
  const body = $('.chat', box);
  body.innerHTML = String(h`${!log.length && h`<p class="muted">Napište nebo nadiktujte, co se má udělat nebo co chcete vědět. Nic se neuloží bez vašeho potvrzení.</p>${EXAMPLES.map((t) => h`<button type="button" class="example" data-say="${t}">${t}</button>`)}`}${log.map((m) => {
    if (m.role === 'user') return h`<div class="said">${m.text}</div>`; const mine = items.filter((a) => a.turn === m.turn && !a.dropped), todo = mine.filter((a) => !a.saved && ready(a));
    return h`${m.reply && h`<div class="reply">${m.reply}</div>`}${mine.map(item)}${todo.length > 1 && h`<button type="button" class="btn main" data-all="${m.turn}">Uložit vše (${todo.length})</button>`}`;
  })}${busy && h`<div class="reply muted">Připravuji…</div>`}`);
  body.scrollTop = body.scrollHeight;
}
async function say(text) {
  if (busy || !text.trim()) return; const me = S.me, history = log.slice(-6).map((m) => ({ role: m.role, text: m.raw ?? m.text ?? '' })).filter((m) => m.text);
  log.push({ role: 'user', text }); busy = true; draw();
  try {
    const r = await api('assistant', { body: { text, history, company: ctx.company() } }), turn = ++seq; if (S.me !== me) return;
    const found = r.actions.map((a, i) => ({ ...a, turn, n: `${turn}-${i}` })); items.push(...found);
    log.push({ role: 'assistant', turn, raw: r.raw, reply: r.reply || (!found.length && 'Tomu jsem nerozuměl. Zkuste napsat firmu a co se má udělat.') });
    if (found.length === 1 && found[0].type === 'otevrit' && found[0].company) location.hash = '#/firma/' + found[0].company.id;
  } catch (e) { if (S.me === me) { log.pop(); toast(e.message); $('textarea', box).value ||= text; } } finally { busy = false; draw(); }
}
async function keep(a) {
  if (a.busy || a.saved) return; a.busy = true; a.error = '';
  try { const r = await store(a); a.saved = r?.id ?? true; } catch (e) { a.error = e.message; } a.busy = false;
}
export function reset() { log = []; items = []; if (box) draw(); }

/** ctx: company() otevřená firma, department(), open(entita, akce, hodnoty, hotovo), contact(volby), pick(), refresh() */
export function init(c) {
  ctx = c; const fab = document.createElement('button'); fab.type = 'button'; fab.id = 'ask'; fab.className = 'btn main'; fab.textContent = 'Asistent'; fab.setAttribute('aria-expanded', 'false');
  box = document.createElement('section'); box.id = 'assist'; box.hidden = true; box.setAttribute('aria-label', 'Asistent');
  box.innerHTML = String(h`<div class="as-head"><h2>Asistent</h2><button type="button" class="btn small" data-close-assist aria-label="Zavřít asistenta">×</button></div><div class="chat" aria-live="polite"></div><form><div class="field"><textarea name="say" rows="2" maxlength="2000" aria-label="Co se má udělat" placeholder="Úkol, záznam nebo otázka"></textarea>${MIC}</div><button class="btn main">Odeslat</button></form>`);
  document.body.append(fab, box); draw(); const area = $('textarea', box);
  const show = (on) => { box.hidden = !on; fab.hidden = on; fab.setAttribute('aria-expanded', String(on)); if (on) area.focus(); else fab.focus(); };
  fab.addEventListener('click', () => show(true)); $('form', box).addEventListener('submit', (e) => { e.preventDefault(); const t = area.value; if (busy) return; area.value = ''; say(t); });
  area.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); area.form.requestSubmit(); } });
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') show(false); });
  box.addEventListener('click', async (e) => {
    const t = e.target, a = items.find((x) => x.n === t.closest('[data-n]')?.dataset.n), act = t.closest('[data-do]')?.dataset.do;
    if (t.closest('[data-close-assist]')) return show(false); if (t.closest('[data-say]')) { area.value = t.closest('[data-say]').dataset.say; return area.focus(); }
    if (t.closest('[data-all]')) { const b = t.closest('[data-all]'); b.disabled = true; const all = items.filter((x) => x.turn === +b.dataset.all && !x.dropped && !x.saved && ready(x)); for (const x of all.sort((p, q) => (q.type === 'interakce') - (p.type === 'interakce'))) await keep(x); draw(); return ctx.refresh(); }
    if (!a || !act) return;
    if (act === 'drop') { a.dropped = true; return draw(); }
    if (act === 'pick') { const id = await ctx.pick(); if (!id) return; const c = (await api('companies/' + id)).company; a.company = { id: c.id, name: c.name, status: c.status, size_month: c.size_month, discount: c.discount }; a.contact = null; if (a.said) api('aliases', { body: { said: a.said, company: c.id } }).then((r) => r.learned && toast(`Příště „${a.said}“ poznám.`)).catch(() => {}); return draw(); }
    if (act === 'edit') return edit(a);
    t.disabled = true; await keep(a); draw(); if (a.saved) ctx.refresh();
  });
}
