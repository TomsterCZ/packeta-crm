import { keepKey, h, $, $$, S, api, save, diff, confirmChange, label, person, date, when, toast, modal, ask, openForm, submitting, upload, nowLocal, addDays, plural, stamp, control, read, recurrenceDialog, MIC } from './ui.js';
import * as V from './views.js';
import * as R from './recurrence.js';
import './picker.js';
import { monthEnd, BANDS } from './perf.js';
import { hint } from './voice.js';
import { fit, written } from './planner.js';
import { content, sheet, docx, pptx, MIME } from './handout.js';
import * as assistant from './assistant.js';

const MENU = [['den', 'Přehled'], ['firmy', 'Firmy'], ['prilezitosti', 'Příležitosti'], ['kalendar', 'Kalendář'], ['jednani', 'Interakce'], ['ukoly', 'Úkoly'], ['smlouvy', 'Smlouvy'], ['trh', 'Výkon'], ['cenik', 'Ceník'], ['sprava', 'Správa'], ['o-aplikaci', 'O aplikaci']];
const VIEWS = { ...V, 'o-aplikaci': V.oAplikaci }, main = $('#main');
let turn = 0, lastPath = '';
const LISTS = ['firmy', 'prilezitosti'];

const route = () => { const [path, q] = location.hash.replace(/^#\/?/, '').split('?'); const [page = 'den', ...args] = path.split('/'); return { page: page || 'den', args, params: Object.fromEntries(new URLSearchParams(q)), path }; };
async function render() {
  // Starší odkazy na kapitoly původního webu (např. #cast-2) dál fungují.
  const old = location.hash.match(/^#((?:cast|kapitola|krok)-\d+|about)$/); if (old) return location.replace('#/o-aplikaci/' + old[1]);
  const r = route(), mine = ++turn, view = VIEWS[r.page], known = ['firma', 'kosiky', 'tym'].includes(r.page) || MENU.some(([k]) => k === r.page);
  $$('#nav a').forEach((a) => (a.dataset.k === ({ firma: 'firmy', tym: 'den' }[r.page] ?? r.page) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  $('#side').classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false');
  let out; try { out = known ? await view(r.params, ...r.args) : h`<h1>Stránka neexistuje</h1><p><a href="#/den">Přejít na Přehled</a></p>`; } catch (e) { out = h`<div class="card"><h1>Nepodařilo se načíst</h1><p>${e.message}</p><button class="btn" data-act="reload">Zkusit znovu</button></div>`; }
  if (mine !== turn) return;
  const typing = r.path === lastPath && document.activeElement?.matches?.('.filters [name=q]') ? document.activeElement : null, text = typing?.value, caret = typing?.selectionStart;
  const opened = r.path === lastPath ? $$('details', main).map((d) => [(d.dataset.key ?? d.querySelector('summary').textContent.replace(/\d+/g, '')), d.open]) : [];
  showTip(null); const y = r.path === lastPath ? scrollY : 0; main.className = r.page === 'o-aplikaci' ? 'full' : ''; main.innerHTML = String(out); $$('details', main).forEach((d) => { const i = opened.findIndex(([t]) => t === (d.dataset.key ?? d.querySelector('summary').textContent.replace(/\d+/g, ''))); if (i >= 0) d.open = opened.splice(i, 1)[0][1]; }); $$('.live textarea', main).forEach(grow); fit(main); scrollTo(0, y);
  if (r.path !== lastPath) { lastPath = r.path; if (r.page === 'firma' && r.args[1] && !V.tabOf(r.args[1])) $('#s-' + CSS.escape(r.args[1]), main)?.scrollIntoView(); document.title = `${$('h1', main)?.textContent ?? 'O aplikaci'} — nice2meet.you`; if (mine > 1 && document.activeElement !== $('#q')) main.focus({ preventScroll: true }); }
  // Uvnitř aplikace se vlastní menu původní stránky skryje, obsah zůstává beze změny.
  const f = $('iframe', main); f?.addEventListener('load', () => { const s = f.contentDocument.createElement('style'); s.textContent = 'aside.sidebar{display:none!important}main{margin-left:0!important}main .page{margin:0!important;padding-left:28px!important}@media(max-width:700px){main .page{padding-left:14px!important}}'; f.contentDocument.head.append(s); });
  // Hledání patří jen k seznamům, zakládání firmy jen k seznamu všech firem.
  $('#top').hidden = !LISTS.includes(r.path); $('#top .new').hidden = r.path !== 'firmy';
  if (document.activeElement !== $('#q')) $('#q').value = (LISTS.includes(r.path) && r.params.q) || '';
  $$('table[data-sort]', main).forEach(sortTable); segFill();
  const box = typing && $('.filters [name=q]', main); if (box) { box.value = text; box.focus({ preventScroll: true }); box.setSelectionRange(caret, caret); }
}
const drawMenu = () => { $('#nav').innerHTML = String(h`${MENU.filter(([k]) => (k !== 'sprava' || S.meta.manages) && (k !== 'cenik' || S.meta.cso)).map(([k, t]) => h`<a href="#/${k}" data-k="${k}">${t}</a>`)}`); };
/** Kdo nemá tým, zadává úkoly jen sobě. */
const alone = () => S.meta.team?.length === 0;
async function loadMeta() { S.meta = await api('meta'); S.me = S.meta.me; $('#who').innerHTML = String(h`${S.meta.users.filter((u) => u.active).map((u) => h`<option value="${u.id}" ${u.id === S.me && 'selected'}>${u.name} – ${S.meta.enums.role[u.role]}</option>`)}`);
  // Vybraný člověk ve dvou řádcích: jméno a pod ním role. Samotný výběr je průhledný přes ně.
  const me = S.meta.users.find((u) => u.id === S.me); $('#who-now').innerHTML = String(h`<b>${me.name}</b><i>${S.meta.enums.role[me.role]}</i>`); drawMenu(); }

/** Vybere firmu, pokud akce nezačala na její kartě, a načte její kontakty a místa. */
async function card(id) { if (V.store.card?.company.id === id && route().page !== 'firmy') return V.store.card; return api('companies/' + id); }
const chooseCompany = () => new Promise((done) => {
  let out = null; const d = modal(h`<div class="body"><h2>Které firmy se to týká?</h2><input type="search" aria-label="Hledat firmu" placeholder="Začněte psát název nebo IČO" autofocus><ul class="list firms"></ul><div class="foot"><button class="btn" type="button" data-close>Zrušit</button></div></div>`);
  const ul = $('ul', d), show = (rows) => (ul.innerHTML = String(rows.length ? rows.map((c) => String(h`<li><button type="button" class="link" data-id="${c.id}">${c.name}</button> <span class="muted small">${c.ico}</span></li>`)).join('') : h`<li class="muted">Nic nenalezeno.</li>`));
  let n = 0; const load = async (q) => { const mine = ++n; try { const r = await api('companies?' + new URLSearchParams(q ? { q } : {})); if (mine === n) { show(r.companies); ul.scrollTop = 0; } } catch (e) { toast(e.message); } };
  load(''); $('input', d).addEventListener('input', (e) => load(e.target.value.trim()));
  ul.addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) { out = b.dataset.id; d.close(); } }); d.addEventListener('close', () => done(out));
});
/** Osoby a úkoly přímo ve formuláři interakce: přidat novou osobu, připojit otevřené úkoly firmy a založit nové. */
const interPart = (c, id, done) => { // done: { id, result } úkol, který se uložením interakce splní
  const open = c.tasks.filter((t) => t.status === 'otevreny'), row = () => h`<div class="newtask"><input type="text" maxlength="300" placeholder="Co je potřeba udělat" aria-label="Nový úkol"><input type="date" value="${addDays(S.meta.today, 7)}" aria-label="Termín"><button type="button" class="btn small" data-less aria-label="Odebrat úkol">×</button></div>`;
  return {
    html: h`<fieldset class="field wide tasklink"><legend>Úkoly</legend>${open.length > 0 && h`<div class="picks">${open.map((t) => h`<label><input type="checkbox" data-task="${t.id}" ${(done?.id === t.id || (id && t.activity_id === id)) && 'checked'}><span>${t.title} <span class="muted">${done?.id === t.id ? 'uložením se označí jako splněný' : `do ${date(t.due_date)}`}${t.activity_id && t.activity_id !== id && ', zatím u jiné interakce'}</span></span></label>`)}</div>`}<button type="button" class="btn small" data-more>+ Nový úkol</button></fieldset>`,
    ready(d) {
      const who = $('.picks', d), more = h`<div class="newpeople"></div><button type="button" class="btn small" data-person>+ Nová osoba</button>`; who.insertAdjacentHTML('afterend', String(more));
      who.parentElement.addEventListener('click', (e) => { if (e.target.closest('[data-person]')) { $('.newpeople', d).insertAdjacentHTML('beforeend', String(h`<div class="newperson"><input type="text" placeholder="Jméno" aria-label="Jméno nové osoby"><input type="tel" placeholder="Telefon" aria-label="Telefon"><input type="text" inputmode="email" placeholder="E-mail" aria-label="E-mail"><button type="button" class="btn small" data-less aria-label="Odebrat osobu">×</button></div>`)); $$('.newperson input[type=text]', d).at(-2).focus(); } e.target.closest('[data-less]')?.closest('.newperson')?.remove(); });
      $('.tasklink', d).addEventListener('click', (e) => { if (e.target.closest('[data-more]')) { e.target.closest('[data-more]').insertAdjacentHTML('beforebegin', String(row())); $$('.newtask input[type=text]', d).at(-1).focus(); } e.target.closest('[data-less]')?.closest('.newtask').remove(); });
    },
    // Nová osoba se uloží dřív než interakce, aby u ní rovnou byla jako účastník.
    async before(d) {
      for (const r of $$('.newperson', d)) {
        const [name, telefon, email] = $$('input', r).map((i) => i.value.trim()); if (!name && !telefon && !email) continue; if (!name) throw new Error('Vyplňte jméno nové osoby.');
        const pid = (await save('contacts', null, { company_id: c.company.id, name, telefon, email })).id; $('.picks', d).insertAdjacentHTML('beforeend', String(h`<label><input type="checkbox" name="contacts" value="${pid}" checked>${name}</label>`)); r.remove();
      }
    },
    // Co se uložilo, se při opakovaném uložení po chybě neukládá znovu.
    async save(aid, d) {
      for (const box of $$('[data-task]', d)) { const t = open.find((o) => o.id === box.dataset.task), on = !!id && t.activity_id === id, end = done?.id === t.id; if ((box.checked === on && !end) || box.sent) continue; await save('tasks', t.id, { ...((box.checked || on) && { activity_id: box.checked ? aid : null }), ...(end && { status: 'splneny', result: done.result }), version: t.version }); box.sent = true; }
      for (const r of $$('.newtask', d)) { const [title, due] = $$('input', r).map((i) => i.value.trim()); if (!title) continue; await save('tasks', null, { company_id: c.company.id, activity_id: aid, title, kind: 'jine', assignee_id: S.me, due_date: due || addDays(S.meta.today, 7) }); r.remove(); }
    },
  };
};
hint.words = () => { const c = V.store.card; return c && ['firma', 'jednani'].includes(route().page) ? [c.company.name, ...c.contacts.map((p) => p.name)].join(', ') : ''; };
const department = () => (S.meta.users.find((u) => u.id === S.me)?.role === 'podpora' ? 'zakaznicka' : 'obchod');
const forCompany = async (x) => { const id = x.company || (await chooseCompany()); return id ? { id, c: await card(id) } : null; };
const lists = async () => { const f = V.store.facets ?? (await api('companies?scope=moje')); return { region: f.regions, industry: f.industries }; };

function find(entity, id) { const c = V.store.card; if (entity === 'monthly' && id.startsWith('new')) return id === 'new' ? c.current : c.blank[id]; return { pricelist: V.store.prices, users: S.meta.users, covers: V.store.admin?.covers, companies: c && [c.company] }[entity]?.find((r) => r.id === id) ?? c?.[entity]?.find((r) => r.id === id) ?? V.store.tasks?.find((r) => r.id === id) ?? (entity === 'activities' ? V.store.acts?.find((r) => r.id === id) : undefined); }
/** V seznamu interakcí karta firmy načtená není, formulář z ní ale bere osoby a celý záznam. */
const needCard = async (x) => { if (x.company && V.store.card?.company.id !== x.company) V.store.card = await card(x.company); };
/* Řazení tabulek klepnutím na záhlaví; volba zůstává i po uložení změny. Prázdné hodnoty jsou vždy na konci. */
const sorts = {};
function sortTable(t) {
  const by = sorts[t.dataset.sort], heads = $$('th', t); if (!by) return;
  const num = heads[by.i].classList.contains('num'), val = (r) => { const c = r.cells[by.i]; return (c.dataset.s ?? c.textContent).trim(); };
  const rows = $$('tbody tr', t).map((r) => [val(r), r]).sort(([a], [b]) => (a === '' || b === '' ? (a === '') - (b === '') : by.dir * (num ? a - b : a.localeCompare(b, 'cs', { numeric: true }))));
  t.tBodies[0].append(...rows.map(([, r]) => r)); heads.forEach((h, i) => (i === by.i ? h.setAttribute('aria-sort', by.dir > 0 ? 'ascending' : 'descending') : h.removeAttribute('aria-sort')));
}
main.addEventListener('click', (e) => {
  const b = e.target.closest('.sort'); if (!b) return; const t = b.closest('table'), th = b.parentElement, key = t.dataset.sort, i = th.cellIndex, first = th.classList.contains('num') ? -1 : 1;
  sorts[key] = { i, dir: sorts[key]?.i === i ? -sorts[key].dir : first }; sortTable(t);
});

/* Živá políčka: změna → potvrzení → uložení. Zrušení nebo Esc vrátí původní hodnotu. */
const grow = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
const DATES = ['date', 'time', 'datetime-local'];
async function commitLive(box, el) {
  if (box.dataset.busy) return; const { live: entity, id, k } = box.dataset, row = find(entity, id), f = S.meta.entities[entity].fields[k], form = { elements: { [k]: el } };
  const old = { ...row, ...(f.type === 'contacts' && { contacts: row.contacts.map((c) => c.id) }) };
  const body = { [k]: f.type === 'contacts' ? $$('input:checked', box).map((i) => i.value) : f.type === 'bool' ? el.checked : el.value };
  const undo = () => { if (f.type === 'contacts') $$('input', box).forEach((i) => (i.checked = old.contacts.includes(i.value))); else if (f.type === 'bool') el.checked = !!old[k]; else { el.value = el.tagName === 'SELECT' ? old[k] ?? '' : el.defaultValue; if (el.tagName === 'TEXTAREA') grow(el); } };
  if (f.type !== 'contacts' && f.type !== 'bool' && el.validity?.badInput) return;
  const rows = diff(f.type === 'contacts' ? box : form, { [k]: f }, old, body); if (!rows.length) return;
  box.dataset.busy = 1;
  try {
    if (f.required && body[k] === '') { undo(); return toast(`${f.label}: pole nemůže být prázdné.`); }
    // Nový fakt platí ke dnešku, u uzavřeného měsíce k jeho poslednímu dni.
    const today = S.meta.today; if (entity === 'monthly' && k === 'actual' && body.actual) { const to = row.month === today.slice(0, 7) ? today : monthEnd(row.month); if (row.actual_date !== to) { body.actual_date = to; rows.push(['Fakt je ke dni', date(row.actual_date) || '–', date(to)]); } }
    if (k === 'first_date') { const v = R.rebase(row.frequency, row.first_date, body.first_date); if (v !== row.frequency) { body.frequency = v; rows.push(['Opakování', R.text(row.frequency), R.text(v)]); } }
    if (!(await confirmChange(rows, (k !== 'name' && row.name) || (k !== 'title' && row.title) || (entity === 'monthly' && `${V.store.card.company.name}, ${+row.month.slice(5)}/${row.month.slice(0, 4)}`) || null))) return undo();
    const at = `[data-live=${entity}][data-id="${id}"][data-k=${k}]`, nth = $$(at, main).indexOf(box);
    let to = at; if (id.startsWith('new')) to = at.replace(id, (await save(entity, null, { company_id: row.company_id, month: row.month, ...body })).id); else await save(entity, id, { ...body, version: row.version });
    toast('Uloženo.'); await render(); $(':is(input,select,textarea)', $$(to, main)[nth] ?? $(to, main) ?? document.createElement('i'))?.focus({ preventScroll: true });
  } catch (e) { undo(); toast(e.message); } finally { delete box.dataset.busy; }
}
main.addEventListener('focusin', (e) => { if (e.target.closest('[data-live]')) delete e.target.dataset.keys; });
main.addEventListener('keydown', (e) => {
  const box = e.target.closest('[data-live]'), el = e.target; if (!box) return; el.dataset.keys = 1;
  if (e.key === 'Escape') { if (el.tagName !== 'SELECT' && el.type !== 'checkbox') { el.value = el.defaultValue; if (el.tagName === 'TEXTAREA') grow(el); } }
  if (e.key === 'Enter' && (el.tagName === 'INPUT' || e.metaKey || e.ctrlKey)) { e.preventDefault(); el.blur(); }
});
main.addEventListener('input', (e) => { if (e.target.matches('.live textarea')) grow(e.target); });
// Datum psané z klávesnice je hotové až po opuštění pole, vybrané z kalendáře hned.
main.addEventListener('focusout', (e) => { const box = e.target.closest('[data-live]'); if (box && DATES.includes(e.target.type)) commitLive(box, e.target); });

/* Bublinka se stručným obsahem úkolu. */
const tipBox = Object.assign(document.createElement('div'), { id: 'tip', hidden: true }); tipBox.setAttribute('role', 'tooltip'); document.body.append(tipBox);
let tipFor = null;
function showTip(el) {
  if (el === tipFor) return; tipFor = el; placeTip(el);
}
function placeTip(el) {
  const src = el && $('template.tipsrc', el); tipBox.hidden = !src; if (!src) return;
  // Bublinka míří přímo na číslo, název nebo sloupec, ne na celou buňku či řádek; u grafu je nad ním.
  tipBox.replaceChildren(src.content.cloneNode(true)); const pic = $('img', tipBox); tipBox.classList.toggle('pic', !!pic);
  // Velikost obrázku je známá až po načtení, pak se bublinka umístí znovu.
  if (pic && !pic.complete) { tipBox.hidden = true; pic.onload = () => tipFor === el && (tipBox.hidden = false, setTip(el)); pic.onerror = () => (tipBox.hidden = true); return; }
  setTip(el);
}
function setTip(el) {
  const chart = el.matches('.vcol'), marks = chart ? $$('.plot i', el).map((x) => x.getBoundingClientRect()).sort((a, b) => a.top - b.top) : [], r = marks[0] ?? ($('a, .ed, .track i', el) ?? el).getBoundingClientRect(), w = tipBox.offsetWidth, H = tipBox.offsetHeight;
  const mid = r.left + Math.min(r.width, 320) / 2, left = Math.max(8, Math.min(mid - w / 2, innerWidth - w - 8)), up = chart ? r.top - H - 9 > 0 : r.bottom + H + 9 > innerHeight;
  tipBox.classList.toggle('up', up); tipBox.style.setProperty('--x', Math.max(12, Math.min(mid - left, w - 12)) + 'px');
  tipBox.style.left = left + 'px'; tipBox.style.top = (up ? r.top - H - 7 : r.bottom + 7) + 'px';
}
main.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') showTip(e.target.closest('.has-tip')); });
main.addEventListener('pointerleave', () => showTip(null));
main.addEventListener('focusin', (e) => showTip(e.target.matches('.btn') ? null : e.target.closest('.has-tip')));
main.addEventListener('focusout', () => showTip(null)); addEventListener('scroll', () => showTip(null), { capture: true, passive: true }); addEventListener('keydown', (e) => e.key === 'Escape' && showTip(null));

/** Vytiskne stránku mimo aplikaci; prohlížeč ji uloží jako PDF pod daným názvem. */
function printed(html, name) {
  const page = Object.assign(document.createElement('div'), { id: 'print' }), title = document.title; page.innerHTML = String(html); document.body.append(page); document.body.classList.add('printing'); document.title = name;
  addEventListener('afterprint', () => { page.remove(); document.body.classList.remove('printing'); document.title = title; }, { once: true });
  setTimeout(() => print(), 150);
}
const meetings = (c, current) => c.activities.filter((a) => a.id === current || (a.status !== 'zruseno' && a.starts_at.slice(0, 10) <= addDays(S.meta.today, 60)));
const refresh = async () => { await loadMeta(); await render(); };

const ACTS = {
  // Znovu načte údaje z rejstříku a nabídne k potvrzení jen to, co se liší.
  async register(x) {
    const c = V.store.card.company; toast('Načítám z rejstříku…'); const r = await api(`ares/${c.ico}?znovu=1`);
    if (!r.found) return toast(r.found === false ? 'Toto IČO v rejstříku není.' : 'Rejstřík teď neodpovídá. Zkuste to později.');
    const next = Object.fromEntries(REGISTER.filter((k) => r[k] != null).map((k) => [k, r[k]])), all = S.meta.entities.companies.fields, rows = diff({ elements: {} }, Object.fromEntries(REGISTER.map((k) => [k, all[k]])), c, next);
    if (!rows.length) return toast('Údaje souhlasí s rejstříkem.'); if (!(await confirmChange(rows, c.name))) return;
    await save('companies', c.id, { ...next, version: c.version }); toast('Uloženo.'); await render();
  },
  reload: render,
  async company() { companyForm(); },
  async month(x) {
    const c = V.store.card?.company.id === x.company && route().page === 'firma' ? { ...V.store.card.company, perf: V.store.card.perf } : V.store.companies.find((r) => r.id === x.company), p = c.perf, [y, m] = p.month.split('-');
    openForm('monthly', { title: `${c.name}: objem za ${+m}/${y}`, row: p.row, fixed: p.row ? {} : { company_id: c.id, month: p.month }, init: { target: p.target, actual_date: S.meta.today }, after: render });
  },
  async size(x) { const c = V.store.companies.find((r) => r.id === x.company); openForm('companies', { title: `${c.name}: všechny zásilky/m (odhad)`, row: c, only: ['size_month', 'size_certainty'], after: render }); },
  /** Segment plyne z počtu našich zásilek. Ručně se vybírá, jen dokud počet chybí. */
  segment(x) { const c = V.store.companies.find((r) => r.id === x.company); openForm('companies', { title: `${c.name}: segment`, row: c, only: ['ours_month', ...(c.ours == null ? ['segment_id'] : [])], after: render }); },
  shares() { const c = V.store.card.company; openForm('companies', { title: `${c.name}: podíly podle hmotnosti`, row: c, only: BANDS.map(([k]) => k), after: render }); },
  discount(x) { const c = V.store.companies.find((r) => r.id === x.company); openForm('companies', { title: `${c.name}: sleva`, row: c, only: ['discount'], after: render }); },
  password(x) {
    const make = () => { const A = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint32Array(16)); return [...r].map((n, i) => (i && i % 4 === 0 ? '-' : '') + A[n % A.length]).join(''); };
    const d = modal(h`<form autocomplete="off"><h2>Heslo: ${person(x.id)}</h2><div class="fields"><label class="field wide"><span>Nové heslo <em>*</em></span><input name="password" minlength="10" maxlength="200" required autocomplete="off" spellcheck="false" autocapitalize="off"></label></div><p class="small muted">Aspoň 10 znaků. Po uložení už heslo nejde zobrazit, jen nastavit nové. <button type="button" class="btn small gen">Vymyslet heslo</button></p><p class="err" role="alert" hidden></p><div class="foot"><button type="button" class="btn" data-close>Zrušit</button><button class="btn main">Uložit</button></div></form>`);
    $('.gen', d).addEventListener('click', () => { $('[name=password]', d).value = make(); });
    submitting(d, async (f) => { await api('password/' + x.id, { method: 'POST', body: { password: f.password.value } }); toast('Heslo je nastavené.'); await render(); });
  },
  'seg-add'() { $('#segments tbody').insertAdjacentHTML('beforeend', String(V.segRow())); segFill(); $('#segments tr:last-child input').focus(); },
  'seg-del'(x, b) { b.closest('tr').remove(); segFill(); },
  async 'seg-save'() {
    const err = $('#segments .err'), rows = $$('#segments tbody tr'), segments = rows.map((r) => ({ id: r.dataset.id || null, name: $('[name=name]', r).value, min: $('[name=min]', r).value })), gone = V.store.admin.segments.filter((s) => s.id && s.manual && !segments.some((x) => x.id === s.id)).reduce((n, s) => n + s.manual, 0);
    if (gone && !(await ask('Odebrat segment?', `U ${plural(gone, 'firmy', 'firem', 'firem')} byl segment zvolený ručně, zůstane u nich neurčený.`, { button: 'Uložit' }))) return;
    try { await api('segments', { method: 'POST', body: { segments, before: S.meta.segments } }); await loadMeta(); toast('Segmenty jsou uložené.'); await render(); } catch (e) { err.textContent = e.message; err.hidden = false; }
  },
  /** Jedna interakce pro všechno. Zda už proběhla, nebo se teprve plánuje, plyne z data a času. */
  async contact(x) {
    const f = await forCompany(x); if (!f) return; const part = interPart(f.c, null, x.done), base = part.ready, START = x.plan ? { starts_at: addDays(S.meta.today, 1) + 'T10:00', type: 'osobni' } : { starts_at: nowLocal(), type: 'telefon' };
    let el; const later = () => el.starts_at.value > nowLocal();
    part.ready = (d) => {
      base(d); el = $('form', d).elements; if (x.person) { $('[data-person]', d).click(); $('.newperson input', d).value = x.person; }
      // Zápis průběhu se u budoucího termínu nenabízí; co už je napsané, zůstane vidět a uloží se.
      let was = null; const show = () => { const plan = later(); if (plan === was) return; for (const k of ['department', 'outcome', 'points_text', 'transcript']) el[k].closest('.field').hidden = plan && (k === 'department' || !el[k].value.trim()); $('.foot .main', d).textContent = plan ? 'Naplánovat' : 'Uložit'; if (was != null && !x.init?.type && el.type.value === (plan ? 'telefon' : 'osobni')) el.type.value = plan ? 'osobni' : 'telefon'; was = plan; };
      for (const e of ['input', 'change']) el.starts_at.addEventListener(e, show); show();
    };
    const people = part.before; part.before = async (d) => { await people(d); return { status: later() ? 'planovano' : 'probehlo' }; };
    openForm('activities', { extra: part, title: `Nová interakce: ${f.c.company.name}`, fixed: { company_id: f.id, status: 'probehlo' }, init: { ...START, lead_id: S.me, department: department(), ...x.init }, ctx: { ...f.c, reach: V.reach }, files: true, after: (id) => { x.saved?.(id); if (later() || x.saved || x.done) return render(); location.hash = '#/jednani/' + id; } });
  },
  plan: (x) => ACTS.contact({ ...x, plan: 1 }),
  async record(x) { await needCard(x); const a = find('activities', x.id); openForm('activities', { extra: interPart(V.store.card, a.id), title: 'Zapsat průběh', row: { ...a, status: 'probehlo' }, sure: false, hide: ['department'], ctx: { ...V.store.card, reach: V.reach }, files: true, after: render }); },
  async task(x) { const f = await forCompany(x); if (f) openForm('tasks', { title: `Nový úkol: ${f.c.company.name}`, fixed: { company_id: f.id, ...(alone() && { assignee_id: S.me }), ...(x.activity && { activity_id: x.activity }), ...(x.point && { point_id: x.point }) }, hide: ['status', 'result'], ctx: { activities: meetings(f.c) }, files: true, init: { title: x.title?.slice(0, 300), assignee_id: S.me, due_date: addDays(S.meta.today, 7) }, after: render }); },
  async 'task-edit'(x) { const t = find('tasks', x.id), c = V.store.card?.company.id === t.company_id ? V.store.card : await api('companies/' + t.company_id); openForm('tasks', { row: t, hide: alone() ? ['assignee_id'] : [], ctx: { activities: meetings(c, t.activity_id) }, files: true, after: render }); },
  async 'task-link'(x) {
    const open = V.store.card.tasks.filter((t) => t.activity_id !== x.activity && t.status === 'otevreny');
    const d = modal(h`<form><h2>Připojit úkol k interakci</h2><label class="field">Otevřený úkol firmy<select name="task" required><option value="">–</option>${open.map((t) => h`<option value="${t.id}">${t.title} (do ${date(t.due_date)}${t.activity && `, dosud ${t.activity}`})</option>`)}</select></label><p class="err" role="alert" hidden></p><div class="foot"><button type="button" class="btn" data-close>Zrušit</button><button class="btn main">Připojit</button></div></form>`);
    submitting(d, async (f) => { const t = open.find((o) => o.id === f.task.value); await save('tasks', t.id, { activity_id: x.activity, version: t.version }); toast('Úkol je připojený.'); await render(); });
  },
  /** Úprava jedné hodnoty přímo na místě; před uložením se vždy potvrzuje. */
  async inline(x, b) {
    const row = find(x.entity, x.id), k = x.k, f = S.meta.entities[x.entity].fields[k], box = b.closest('.ed'), was = [...box.childNodes];
    const form = document.createElement('form'); form.className = 'inl'; form.innerHTML = String(control(k, f, row[k], f.suggest ? await lists() : f.type === 'ref' ? V.store.card : {}));
    box.replaceChildren(form); const el = form.elements[k]; el.focus(); if (el.select && f.type !== 'date') el.select();
    let busy = false; const back = () => { busy = true; box.replaceChildren(...was); $('button', box)?.focus(); };
    const commit = async () => {
      if (busy) return; const body = { [k]: el.value }, rows = diff(form, { [k]: f }, row, body); if (!rows.length) return back();
      if (!form.reportValidity()) return; busy = true;
      if (x.entity === 'monthly' && k === 'actual' && body.actual && row.month === S.meta.today.slice(0, 7) && row.actual_date !== S.meta.today) { body.actual_date = S.meta.today; rows.push(['Skutečnost je ke dni', date(row.actual_date) || '–', date(S.meta.today)]); }
      if (!(await confirmChange(rows, row.name && k !== 'name' ? row.name : row.title && k !== 'title' ? row.title : null))) return back();
      try { await save(x.entity, x.id, { ...body, version: row.version }); toast('Uloženo.'); await refresh(); } catch (e) { toast(e.message); busy = false; el.focus(); }
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); commit(); });
    form.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); back(); } else if (e.key === 'Enter' && el.tagName === 'TEXTAREA' && (e.metaKey || e.ctrlKey)) commit(); });
    el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'blur', commit); if (el.tagName === 'SELECT') el.addEventListener('blur', () => { if (!busy) back(); });
  },
  async del(x) {
    if (!(await ask('Smazat záznam?', 'Záznam zmizí z aplikace. Jeho původní obsah zůstane v historii změn, přiložené soubory se smažou.', { button: 'Smazat' }))) return;
    await api(`e/${x.entity}/${x.id}`, { method: 'DELETE' }); toast('Smazáno.'); await render();
  },
  /** Podklad pro zákazníka z právě rozepsané přípravy. */
  handout(x) {
    const d = V.store.card, a = d.activities.find((r) => r.id === x.id), c = content(a, d, written()), name = `${c.title} ${d.company.name} ${a.starts_at.slice(0, 10)}`.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ');
    if (c.left) toast(`Vynecháno: ${plural(c.left, 'řádek', 'řádky', 'řádků')} o marži.`);
    if (x.kind === 'pdf') return printed(sheet(c), name);
    const url = URL.createObjectURL(new Blob([{ docx, pptx }[x.kind](c)], { type: MIME[x.kind] })), link = Object.assign(document.createElement('a'), { href: url, download: `${name}.${x.kind}` }); document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  },
  export() {
    const rows = [...$$('tbody tr', main)].map((r) => V.store.companies.find((c) => r.querySelector(`a[href="#/firma/${c.id}"]`))).filter(Boolean); // v pořadí, jak je seznam seřazený
    if (!rows.length) return toast('Seznam je prázdný.');
    printed(V.firmyPdf(rows), `Firmy ${V.initials(S.me)} ${S.meta.today}`);
  },
  async recurrence(x) {
    const row = find(x.entity, x.id), v = await recurrenceDialog(row.frequency, row.first_date, x.entity === 'pickups'); if (!v || v === row.frequency) return;
    if (!(await confirmChange([[x.entity === 'pickups' ? 'Svoz jezdí' : 'Opakování', R.text(row.frequency, row.first_date), R.text(v, row.first_date)]], row.topic ?? V.store.card.company.name))) return;
    await save(x.entity, x.id, { frequency: v, version: row.version }); toast('Uloženo.'); await render();
  },
  async 'contact-del'(x) {
    const c = find('contacts', x.id), d = V.store.card, n = d.activities.filter((a) => a.contacts.some((p) => p.id === c.id)).length, tied = n || d.agreements.some((g) => g.contacts.some((p) => p.id === c.id));
    if (!(await ask(`Smazat: ${c.name}?`, tied ? `Osoba zmizí z kontaktů firmy. V historii zůstane uvedená u svých jednání (${n}).` : 'Osoba se smaže. Původní údaje zůstanou v historii změn.', { button: 'Smazat' }))) return;
    if (tied) await save('contacts', c.id, { former: true, is_main: false, version: c.version }); else await api('e/contacts/' + c.id, { method: 'DELETE' }); toast('Smazáno.'); await render();
  },
  async 'contact-back'(x) { const c = find('contacts', x.id); if (!(await confirmChange([['Stav osoby', 'bývalý kontakt', 'současný kontakt']], c.name))) return; await save('contacts', c.id, { former: false, version: c.version }); toast('Uloženo.'); await render(); },
  /** Splnění úkolu. Rovnou z něj jde zapsat interakci s předvyplněnými údaji, nebo ho připojit k některé z posledních. */
  async 'task-done'(x) {
    const t = find('tasks', x.id), c = await card(t.company_id), title = V.plain(t.title), form = [[/\b(mail|email|e-mail)|\b(napsat|napis|poslat|posli|odeslat|zaslat)/, 'email'], [/\b(volat|zavol|telefon|hovor|prozvon)/, 'telefon'], [/\b(schuz|sejit|navstiv|jednani|potkat)/, 'osobni']].find(([re]) => re.test(title))?.[1];
    const recent = c.activities.filter((a) => a.id === t.activity_id || (a.status === 'probehlo' && a.starts_at.slice(0, 10) >= addDays(S.meta.today, -30))).sort((a, b) => (a.starts_at < b.starts_at ? 1 : -1)).slice(0, 12), DO = (v) => (v === 'nova' ? 'Pokračovat k interakci' : 'Označit jako splněné'), pre = form ? 'nova' : t.activity_id ?? '';
    const d = modal(h`<form><h2>Splněno</h2><p>${t.title}</p><div class="fields"><label class="field wide">Výsledek (nepovinné)<textarea name="result" autofocus></textarea>${MIC}</label>
      <label class="field wide">Interakce<select name="act"><option value="nova" ${pre === 'nova' && 'selected'}>Zapsat novou, údaje se předvyplní</option><option value="" ${pre === '' && 'selected'}>Bez interakce</option>${recent.map((a) => h`<option value="${a.id}" ${pre === a.id && 'selected'}>${date(a.starts_at.slice(0, 10))} ${a.topic}</option>`)}</select></label></div><p class="err" role="alert" hidden></p><div class="foot"><button type="button" class="btn" data-close>Zrušit</button><button class="btn main">${DO(pre)}</button></div></form>`);
    const act = $('[name=act]', d); act.addEventListener('change', () => ($('.foot .main', d).textContent = DO(act.value)));
    submitting(d, async (f) => {
      const result = f.result.value.trim() || null, to = f.act.value;
      if (to === 'nova') { const who = c.contacts.filter((p) => !p.former && V.plain(p.name).split(/\s+/).some((w) => w.length > 2 && title.split(/[^a-z0-9]+/).some((q) => q.length > 2 && q.startsWith(w.slice(0, Math.max(3, w.length - 2)))))); return void ACTS.contact({ company: t.company_id, init: { type: form ?? 'telefon', topic: t.title, outcome: result, contacts: who.length === 1 ? [who[0].id] : [] }, done: { id: t.id, result } }); }
      await save('tasks', t.id, { status: 'splneny', result, ...((to || null) !== t.activity_id && to && { activity_id: to }), version: t.version }); toast('Úkol je splněný.'); await render();
    });
  },
  async note(x) { const f = await forCompany(x); if (f) { const d = openForm('notes', { title: `Poznámka: ${f.c.company.name}`, fixed: { company_id: f.id, activity_id: x.activity ?? null }, files: true, after: render }), t = $('[name=text]', d); t.rows = 7; } },
  async point(x) { openForm('points', { fixed: { company_id: x.company, activity_id: x.activity }, after: render }); },
  async add(x) {
    const fixed = x.company ? { company_id: x.company } : {}, ctx = { ...V.store.card, documents: V.store.card?.documents.filter((d) => d.kind === 'smlouva'), carrier: [...new Set(V.store.card?.observations.flatMap((o) => o.offers.map((f) => f.carrier)) ?? [])] };
    openForm(x.entity, { fixed, ctx, files: x.entity === 'documents', init: { year: +S.meta.today.slice(0, 4), month: S.meta.today.slice(0, 7), actual_date: S.meta.today, first_date: addDays(S.meta.today, 7), frequency: x.entity === 'pickups' ? R.DAILY : R.weekly(addDays(S.meta.today, 7)), valid_from: S.meta.today, lead_id: S.me, manager_id: S.meta.team ? S.me : null, date_from: S.meta.today, site_id: ctx.sites?.length === 1 ? ctx.sites[0].id : null, name: x.entity === 'eshops' ? ctx.company?.name : null, url: x.entity === 'eshops' ? ctx.company?.web : null }, after: refresh });
  },
  /** Nová nebo navazující smlouva přímo z přehledu smluv. */
  async contract(x) {
    const c = V.store.contracts.find((r) => r.id === x.company), last = c.docs.find((d) => d.id === c.current), from = c.end && c.state !== 'budouci' && c.end >= S.meta.today ? addDays(c.end, 1) : S.meta.today;
    openForm('documents', { title: `${last ? 'Navazující smlouva' : 'Nová smlouva'}: ${c.name}`, fixed: { company_id: c.id }, hide: ['parent_id'], init: { kind: 'smlouva', title: last?.title.replace(' (ukázka)', '') ?? 'Smlouva o spolupráci', valid_from: from, valid_to: addDays(`${+from.slice(0, 4) + 1}${from.slice(4)}`, -1) }, files: true, after: render });
  },
  async edit(x) {
    await needCard(x);
    const row = find(x.entity, x.id), ctx = { ...V.store.card, ...(x.entity === 'companies' ? await lists() : {}), documents: V.store.card?.documents.filter((d) => d.kind === 'smlouva' && d.id !== x.id) };
    const d = openForm(x.entity, { row, ctx, after: refresh });
    if (S.meta.entities[x.entity].canDelete) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn danger'; b.style.marginRight = 'auto'; b.textContent = 'Smazat'; $('.foot', d).prepend(b);
      b.addEventListener('click', async () => { if (!(await ask('Smazat záznam?', 'Záznam zmizí z aplikace. Jeho původní obsah zůstane v historii změn, přiložené soubory se smažou.', { button: 'Smazat' }))) return; try { await api(`e/${x.entity}/${x.id}`, { method: 'DELETE' }); d.close(); toast('Smazáno.'); if (x.entity === 'activities') location.hash = `#/firma/${row.company_id}/historie`; else await refresh(); } catch (e) { const er = $('.err', d); er.textContent = e.message; er.hidden = false; } }); }
  },
  async archive(x) { const c = V.store.card.company; if (!(await ask(c.archived ? 'Obnovit firmu?' : 'Archivovat firmu?', c.archived ? 'Firma se vrátí do seznamu aktivních firem.' : 'Firma zmizí ze seznamů, historie zůstane zachovaná a lze ji kdykoli obnovit.'))) return; await save('companies', c.id, { archived: !c.archived, version: c.version }); toast('Uloženo.'); await render(); },
  async attach(x) { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.onchange = async () => { try { toast('Nahrávám…'); for (const f of i.files) await upload(x.target, x.id, f); toast('Soubor je uložený.'); await render(); } catch (e) { toast(e.message); } }; i.click(); },
  async 'handover-all'(x) { await ACTS.handover({ ids: V.store.admin.load.find((l) => l.owner_id === x.owner).ids }); },
  async handover(x) {
    const ids = x.ids ? x.ids.split(',') : $$('input[name=pick]:checked', main).map((i) => i.value); if (!ids.length) return toast('Nejdřív vyberte firmy v seznamu.');
    const d = modal(h`<form><h2>Předat ${plural(ids.length, 'firmu', 'firmy', 'firem')}</h2><div class="fields">${control('to_id', { type: 'user', label: 'Kdo firmy převezme', required: true })}${control('reason', { type: 'text', label: 'Důvod', required: true })}</div><div class="preview"></div><p class="small muted">Nový obchodník převezme i otevřené úkoly a plánovaná jednání předchůdce. Celá historie a její autoři zůstanou beze změny.</p><p class="err" role="alert" hidden></p><div class="foot"><button type="button" class="btn" data-close>Zrušit</button><button class="btn main">Předat</button></div></form>`);
    const box = $('.preview', d); $('select', d).addEventListener('change', async (e) => { box.innerHTML = ''; if (!e.target.value) return; try { const p = await api('handover', { body: { company_ids: ids, to_id: e.target.value, preview: true } }); box.innerHTML = String(h`<h3>Co se předá</h3><ul class="list">${p.companies.map((c) => h`<li><div class="grow"><b>${c.name}</b><div class="small muted">dosud ${person(c.owner_id) || 'nikdo'} · úkoly: ${c.tasks} · jednání: ${c.meetings}</div></div></li>`)}</ul>`); } catch (er) { box.textContent = er.message; } });
    submitting(d, async (f) => { const r = await api('handover', { body: { company_ids: ids, to_id: f.to_id.value, reason: f.reason.value } }); toast(`Předáno: ${plural(r.moved, 'firma', 'firmy', 'firem')}.`); if (route().page === 'firma' && isRep()) location.hash = '#/firmy'; else await render(); });
  },
  async observe(x) {
    const known = [...new Set(['Zásilkovna', 'Balíkovna', 'PPL', 'DPD', 'GLS', 'AlzaBox', 'Česká pošta', 'Osobní odběr', ...$$('.cart .grow>b', main).map((t) => t.textContent.trim())])];
    const line = (i) => h`<div class="offer"><b>${i + 1}.</b><input name="carrier" aria-label="Dopravce" placeholder="Dopravce" list="carriers"><input name="method" aria-label="Způsob doručení" placeholder="Způsob" list="methods"><input name="price" aria-label="Cena" placeholder="Cena / zdarma"><label><input type="checkbox" name="ours">my</label><label><input type="checkbox" name="logo">logo</label><input name="presentation" aria-label="Prezentace" placeholder="Zvýraznění"><button type="button" class="btn small" data-up aria-label="Posunout výš">↑</button></div>`;
    const d = modal(h`<form><h2>Kontrola košíku: ${x.name}</h2><div class="fields">${control('country', { type: 'text', label: 'Země (CZ, SK…)', required: true }, (x.countries || 'CZ').split(/[,; ]/)[0])}${control('observed_at', { type: 'datetime', label: 'Kdy jste košík viděli', required: true }, nowLocal())}${control('currency', { type: 'text', label: 'Měna', required: true }, 'CZK')}</div><h3>Možnosti dopravy v pořadí, jak je vidí kupující</h3><div class="offers">${[0, 1, 2, 3].map(line)}</div><datalist id="carriers">${known.map((k) => h`<option value="${k}">`)}</datalist><datalist id="methods">${['Výdejní místo / box', 'Na adresu', 'Box', 'Balík Do ruky', 'Prodejna'].map((k) => h`<option value="${k}">`)}</datalist><p><button type="button" class="btn small" data-more>Přidat řádek</button></p>${control('note', { type: 'textarea', label: 'Poznámka' })}<label class="field wide" style="margin-top:10px">Snímek obrazovky<input type="file" name="_files" accept="image/*"></label><p class="err" role="alert" hidden></p><div class="foot"><button type="button" class="btn" data-close>Zrušit</button><button class="btn main">Uložit</button></div></form>`);
    d.style.width = 'min(900px,calc(100vw - 24px))'; const box = $('.offers', d), renum = () => $$('.offer>b', box).forEach((b, i) => (b.textContent = i + 1 + '.'));
    d.addEventListener('click', (e) => { if (e.target.closest('[data-more]')) box.insertAdjacentHTML('beforeend', String(line(box.children.length))); const up = e.target.closest('[data-up]')?.parentElement; if (up?.previousElementSibling) { up.previousElementSibling.before(up); renum(); } });
    d.addEventListener('change', (e) => { if (e.target.name === 'carrier' && e.target.value.trim() === 'Zásilkovna') $('[name=ours]', e.target.closest('.offer')).checked = true; });
    let saved; submitting(d, async (f) => {
      const offers = $$('.offer', box).map((o) => Object.fromEntries($$('input', o).map((i) => [i.name, i.type === 'checkbox' ? i.checked : i.value]))).map((o) => ({ ...o, currency: f.currency.value }));
      saved ??= await api('observations', { body: { eshop_id: x.eshop, country: f.country.value, observed_at: f.observed_at.value, note: f.note.value, offers } });
      if (f._files.files[0]) await upload('observations', saved.id, f._files.files[0]);
      toast(saved.changes.length ? `Uloženo. Změny proti minulé kontrole: ${saved.changes.length}.` : 'Uloženo, beze změny.'); await render();
    });
  },
};

const isRep = () => S.meta.users.find((u) => u.id === S.me)?.role === 'obchodnik';
const REGISTER = ['name', 'dic', 'address', 'region'];
/** Nová firma: po osmé číslici IČO se načte rejstřík. Doplněné údaje jde před uložením změnit. */
async function companyForm() {
  const fixed = isRep() ? { owner_id: S.me } : {}, ctx = await lists(); let people = [];
  const d = openForm('companies', { title: 'Zadat novou firmu', ctx, fixed, only: ['ico', 'name', 'dic', 'status', 'owner_id', 'industry', 'size_month', 'size_certainty', 'ours_month', 'segment_id', 'region', 'address', 'web', 'important'], after: async (id) => {
    const chosen = $$('[name=_person]:checked', box).map((i) => people[i.value]); let failed = 0;
    for (const x of chosen) await save('contacts', null, { company_id: id, ...x }).catch(() => failed++);
    if (failed) toast(`Firma je uložená, ale ${plural(failed, 'osobu', 'osoby', 'osob')} se nepodařilo přidat.`); location.hash = '#/firma/' + id;
  } });
  const f = $('form', d), box = document.createElement('div'), filled = {}; box.className = 'register small'; box.setAttribute('aria-live', 'polite'); const say = (x) => (box.innerHTML = String(x));
  say('Zadejte IČO. Ověříme, zda firmu už nemáme, a načteme údaje z obchodního rejstříku. U zahraniční firmy zadejte zkratku státu a číslo, např. IE723548.'); f.ico.closest('.field').after(box); let asked = '';
  const look = async () => {
    const ico = f.ico.value.replace(/\s/g, ''); if (ico === asked) return; asked = ico; people = [];
    // Údaje načtené pro předchozí IČO nesmí zůstat u jiné firmy.
    for (const [k, v] of Object.entries(filled)) { if (f[k].value === v) f[k].value = ''; delete filled[k]; }
    if (/^[a-z]{2}(?=[a-z0-9]*\d)[a-z0-9]{4,14}$/i.test(ico)) return say('Zahraniční firma, údaje vyplňte ručně.');
    if (!/^\d{8}$/.test(ico)) return say(ico ? 'IČO musí mít 8 číslic.' : 'Zadejte IČO.'); f.ico.value = ico; say('Načítám z rejstříku…');
    let r; try { r = await api('ares/' + ico); } catch (e) { return asked === ico && say(e.message); } if (asked !== ico) return;
    if (r.existing) return say(h`<b class="late">Tuto firmu už máme:</b> <a href="#/firma/${r.existing.id}" data-close>${r.existing.name}</a> (${r.existing.owner ?? 'bez obchodníka'}).`);
    if (!r.found) { if (r.found === null) asked = ''; return say(r.found === false ? 'Toto IČO v rejstříku není. Údaje můžete vyplnit ručně.' : 'Rejstřík teď neodpovídá. Údaje vyplňte ručně, později je načtete na kartě firmy.'); }
    for (const k of REGISTER) { if (r[k] == null) continue; if (!f[k].value) filled[k] = f[k].value = r[k]; }
    people = r.people;
    say(h`<b>Načteno z rejstříku</b> · ${V.justice(ico)}${r.ended && h`<div class="late"><b>Firma zanikla ${date(r.ended)}.</b></div>`}${r.insolvency && h`<div class="late"><b>Firma má záznam v insolvenčním rejstříku.</b></div>`}
      ${r.partial && h`<div>Zápis v obchodním rejstříku se nepodařilo načíst, chybí zástupci.</div>`}
      ${people.length > 0 && h`<div class="people"><b>Přidat jako kontaktní osoby:</b>${people.map((p, i) => h`<label><input type="checkbox" name="_person" value="${i}">${p.name} <span class="muted">${p.position}</span></label>`)}</div>`}`);
  };
  f.ico.addEventListener('input', () => { if (f.ico.value.replace(/\s/g, '').length === 8) look(); }); f.ico.addEventListener('change', look);
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; b.disabled = true;
  try { await ACTS[b.dataset.act](b.dataset, b); } catch (x) { toast(x.message); } finally { b.disabled = false; }
});
main.addEventListener('submit', (e) => { if (e.target.matches('.filters')) e.preventDefault(); });
/** Horní hranice segmentu je začátek dalšího. První začíná vždy nulou. */
function segFill() { const rows = $$('#segments tbody tr', main); rows.forEach((r, i) => { const a = $('[name=min]', r), n = rows[i + 1] && $('[name=min]', rows[i + 1]).value.trim(); if (!i) a.value = '0'; a.readOnly = !i; $('.to', r).textContent = rows[i + 1] ? n || '?' : 'bez omezení'; }); }
main.addEventListener('input', (e) => { if (e.target.closest('#segments')) segFill(); });
// Hledání v seznamu filtruje už při psaní.
let typed; main.addEventListener('input', (e) => { const f = e.target.closest('.filters'); if (!f || e.target.name !== 'q') return; clearTimeout(typed); typed = setTimeout(() => {
  if (!f.isConnected) return; history.replaceState(null, '', `#/${route().path}?${new URLSearchParams([...new FormData(f)].filter(([, v]) => v))}`); render();
}, 250); });
main.addEventListener('change', async (e) => {
  const box = e.target.closest('[data-live]'); if (box) { if (!(DATES.includes(e.target.type) && e.target.dataset.keys)) commitLive(box, e.target); return; }
  if (e.target.matches('[data-all]')) return $$('input[name=pick]', main).forEach((i) => (i.checked = e.target.checked));
  const st = e.target.dataset.status; if (st) { const c = V.store.card?.company.id === st && route().page === 'firma' ? V.store.card.company : V.store.companies.find((r) => r.id === st); if (!(await confirmChange([['Stav', label('status', c.status), label('status', e.target.value)]], c.name))) { e.target.value = c.status; return; } try { await save('companies', st, { status: e.target.value, version: c.version }); toast('Stav firmy je změněný.'); } catch (x) { toast(x.message); } return render(); }
  const f = e.target.closest('.filters'); if (!f || e.target.name === 'q') return;
  const q = new URLSearchParams([...new FormData(f)].filter(([, v]) => v)), to = `#/${route().path || 'den'}?${q}`; if (location.hash === to) render(); else location.hash = to;
});
// Horní pole hledá rovnou v seznamu firem nebo příležitostí.
let st; $('#q').addEventListener('input', () => { clearTimeout(st); st = setTimeout(() => {
  const r = route(), q = $('#q').value.trim(), p = new URLSearchParams(r.params); if (!LISTS.includes(r.path)) return;
  if (q) p.set('q', q); else p.delete('q'); history.replaceState(null, '', `#/${r.path}${p.size ? '?' + p : ''}`); render();
}, 200); });
// Enter otevře firmu, pokud zbyla jediná.
$('#search').addEventListener('submit', (e) => { e.preventDefault(); const c = V.store.companies; if (LISTS.includes(route().path) && c?.length === 1 && route().params.q === $('#q').value.trim()) { $('#q').blur(); location.hash = '#/firma/' + c[0].id; } });
$('#burger').addEventListener('click', (e) => e.currentTarget.setAttribute('aria-expanded', String($('#side').classList.toggle('open'))));
// Práva, tým i menu patří k člověku, proto se po přepnutí načtou znovu. Ze stránky, kterou nový člověk nemá v menu, se jde na Přehled.
$('#who').addEventListener('change', async (e) => {
  const before = S.me; S.me = e.target.value; assistant.reset();
  try { await loadMeta(); } catch (err) { S.me = before; e.target.value = before; return toast(err.message); }
  localStorage.setItem('crm-kdo', S.me); toast(`Pracujete jako ${person(S.me)}.`);
  const { page } = route(); if (MENU.some(([k]) => k === page) && !$(`#nav [data-k="${page}"]`)) location.hash = '#/den'; else render();
});

/** Vstupní obrazovka. Po zadání hesla se začíná jako výchozí uživatel. */
const gate = () => new Promise((done) => {
  const f = $('#gate'), i = f.password, err = $('p', f); let busy; f.hidden = false; i.focus();
  f.addEventListener('submit', async (e) => {
    e.preventDefault(); if (busy) return; busy = true; err.textContent = '';
    try {
      const { key } = await api('unlock', { body: { password: i.value } });
      S.key = key; S.me = null; keepKey(key); localStorage.removeItem('crm-kdo'); f.remove(); done();
    } catch (x) { err.textContent = x.message; i.select(); } finally { busy = false; }
  });
});
if (S.key) keepKey(S.key); else await gate(); // každá návštěva platnost prodlouží
document.body.classList.remove('locked');
addEventListener('hashchange', render);


try { await loadMeta(); await render(); assistant.init({
  company: () => (['firma', 'jednani'].includes(route().page) && route().args.length ? V.store.card?.company.id ?? null : null), department, pick: chooseCompany, refresh, contact: (x) => ACTS.contact(x),
  async open(entity, a, init, done) { const c = await card(a.company.id); openForm(entity, { title: `${S.meta.entities[entity].label}: ${c.company.name}`, fixed: { company_id: a.company.id, ...(entity === 'tasks' && alone() && { assignee_id: S.me }) }, hide: entity === 'tasks' ? ['status', 'result'] : [], ctx: { activities: meetings(c) }, init, after: async (id) => { done(id); await render(); } }); },
}); } catch (e) { main.innerHTML = String(h`<div class="card"><h1>Aplikaci se nepodařilo načíst</h1><p>${e.message}</p></div>`); }
