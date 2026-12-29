import { h, $, $$, S, api, save, person, date, when, toast, modal, ask, openForm, submitting, upload, nowLocal, addDays, plural, stamp, control, read } from './ui.js';
import * as V from './views.js';

const MENU = [['den', 'Můj den'], ['firmy', 'Firmy'], ['prilezitosti', 'Příležitosti'], ['kalendar', 'Kalendář'], ['jednani', 'Jednání'], ['ukoly', 'Úkoly'], ['kosiky', 'Košíky e-shopů'], ['trh', 'Trh a tým'], ['sprava', 'Správa'], ['o-aplikaci', 'O aplikaci']];
const VIEWS = { ...V, 'o-aplikaci': V.oAplikaci }, main = $('#main');
let turn = 0, lastPath = '';

const route = () => { const [path, q] = location.hash.replace(/^#\/?/, '').split('?'); const [page = 'den', ...args] = path.split('/'); return { page: page || 'den', args, params: Object.fromEntries(new URLSearchParams(q)), path }; };
async function render() {
  // Starší odkazy na kapitoly původního webu (např. #cast-2) dál fungují.
  const old = location.hash.match(/^#((?:cast|kapitola|krok)-\d+|about)$/); if (old) return location.replace('#/o-aplikaci/' + old[1]);
  const r = route(), mine = ++turn, view = VIEWS[r.page], known = r.page === 'firma' || MENU.some(([k]) => k === r.page);
  $$('#nav a').forEach((a) => (a.dataset.k === (r.page === 'firma' ? 'firmy' : r.page) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  $('#side').classList.remove('open'); $('#burger').setAttribute('aria-expanded', 'false');
  let out; try { out = known ? await view(r.params, ...r.args) : h`<h1>Stránka neexistuje</h1><p><a href="#/den">Přejít na Můj den</a></p>`; } catch (e) { out = h`<div class="card"><h1>Nepodařilo se načíst</h1><p>${e.message}</p><button class="btn" data-act="reload">Zkusit znovu</button></div>`; }
  if (mine !== turn) return;
  const y = r.path === lastPath ? scrollY : 0; main.className = r.page === 'o-aplikaci' ? 'full' : ''; main.innerHTML = String(out); scrollTo(0, y);
  if (r.path !== lastPath) { lastPath = r.path; document.title = `${$('h1', main)?.textContent ?? 'O aplikaci'} — nice2meet.you`; if (mine > 1) main.focus({ preventScroll: true }); }
  // Uvnitř aplikace se vlastní menu původní stránky skryje, obsah zůstává beze změny.
  const f = $('iframe', main); f?.addEventListener('load', () => { const s = f.contentDocument.createElement('style'); s.textContent = 'aside.sidebar{display:none!important}main{margin-left:0!important}'; f.contentDocument.head.append(s); });
  bell();
}
async function bell() { try { const n = await api('notifications'); S.notes = n; $('#bell').textContent = n.unread ? `Upozornění (${n.unread})` : 'Upozornění'; } catch { /* upozornění nejsou nutná pro práci */ } }
async function loadMeta() { S.meta = await api('meta'); S.me = S.meta.me; $('#who').innerHTML = String(h`${S.meta.users.filter((u) => u.active).map((u) => h`<option value="${u.id}" ${u.id === S.me && 'selected'}>${u.name} – ${S.meta.enums.role[u.role]}</option>`)}`); }

/** Vybere firmu, pokud akce nezačala na její kartě, a načte její kontakty a místa. */
async function card(id) { if (V.store.card?.company.id === id && route().page !== 'firmy') return V.store.card; return api('companies/' + id); }
const chooseCompany = () => new Promise((done) => {
  let out = null; const d = modal(h`<div class="body"><h2>Které firmy se to týká?</h2><input type="search" aria-label="Hledat firmu" placeholder="Začněte psát název nebo IČO" autofocus><ul class="list" style="min-height:220px"></ul><div class="foot"><button class="btn" type="button" data-close>Zrušit</button></div></div>`);
  const ul = $('ul', d), show = (rows) => (ul.innerHTML = String(rows.length ? rows.slice(0, 8).map((c) => String(h`<li><button type="button" class="link" data-id="${c.id}">${c.name}</button> <span class="muted small">${c.ico}</span></li>`)).join('') : h`<li class="muted">Nic nenalezeno.</li>`));
  let n = 0; const load = async (q) => { const mine = ++n; try { const r = await api('companies?' + new URLSearchParams(q ? { q, scope: 'vse' } : { scope: 'moje' })); if (mine === n) show(r.companies); } catch (e) { toast(e.message); } };
  load(''); $('input', d).addEventListener('input', (e) => load(e.target.value.trim()));
  ul.addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) { out = b.dataset.id; d.close(); } }); d.addEventListener('close', () => done(out));
});
const forCompany = async (x) => { const id = x.company || (await chooseCompany()); return id ? { id, c: await card(id) } : null; };
const lists = async () => { const f = V.store.facets ?? (await api('companies?scope=moje')); return { region: f.regions, industry: f.industries }; };

function find(entity, id) { const c = V.store.card; return { users: S.meta.users, covers: V.store.admin?.covers, companies: c && [c.company] }[entity]?.find((r) => r.id === id) ?? c?.[entity]?.find((r) => r.id === id) ?? V.store.tasks?.find((r) => r.id === id); }
const refresh = async () => { await loadMeta(); await render(); };

const ACTS = {
  reload: render,
  async bell() {
    const n = S.notes ?? (await api('notifications'));
    modal(h`<div class="body"><h2>Upozornění</h2>${n.notifications.length ? h`<ul class="list">${n.notifications.map((x) => h`<li><div class="grow">${x.read_at ? x.text : h`<b>${x.text}</b>`}<div class="small muted">${stamp(x.created_at)}</div></div>${x.company_id && h`<a class="btn small" data-close href="#/firma/${x.company_id}${x.kind === 'kosik' ? '/eshopy' : ''}">Otevřít</a>`}</li>`)}</ul>` : h`<p class="muted">Nic nového.</p>`}<div class="foot"><button class="btn" type="button" data-close>Zavřít</button></div></div>`);
    if (n.unread) { await api('notifications/read', { method: 'POST' }); bell(); }
  },
  async company() { companyForm(); },
  async contact(x) { const f = await forCompany(x); if (f) openForm('activities', { title: `Zapsat kontakt: ${f.c.company.name}`, fixed: { company_id: f.id, status: 'probehlo' }, init: { type: 'telefon', starts_at: nowLocal(), lead_id: S.me, department: S.meta.users.find((u) => u.id === S.me)?.role === 'podpora' ? 'zakaznicka' : 'obchod' }, ctx: f.c, files: true, after: (id) => { location.hash = '#/jednani/' + id; } }); },
  async plan(x) { const f = await forCompany(x); if (f) openForm('activities', { title: `Naplánovat jednání: ${f.c.company.name}`, fixed: { company_id: f.id, status: 'planovano' }, hide: ['reached', 'outcome', 'points_text', 'transcript', 'department'], init: { starts_at: addDays(S.meta.today, 1) + 'T10:00', lead_id: S.me }, ctx: f.c, after: render }); },
  async record(x) { const a = find('activities', x.id); openForm('activities', { title: 'Zapsat průběh jednání', row: { ...a, status: 'probehlo', reached: 1 }, hide: ['department'], ctx: V.store.card, files: true, after: render }); },
  async task(x) { const f = await forCompany(x); if (f) openForm('tasks', { title: `Nový úkol: ${f.c.company.name}`, fixed: { company_id: f.id, activity_id: x.activity ?? null, point_id: x.point ?? null }, hide: ['status', 'result'], init: { title: x.title?.slice(0, 300), assignee_id: S.me, due_date: addDays(S.meta.today, 7) }, after: render }); },
  async 'task-edit'(x) { openForm('tasks', { row: find('tasks', x.id), after: render }); },
  async 'task-done'(x) { const t = find('tasks', x.id), result = await ask('Splněno', t.title, { button: 'Označit jako splněné', input: 'Výsledek (nepovinné)' }); if (result === null) return; await save('tasks', t.id, { status: 'splneny', result, version: t.version }); toast('Úkol je splněný.'); await render(); },
  async note(x) { const f = await forCompany(x); if (f) openForm('notes', { title: `Poznámka: ${f.c.company.name}`, fixed: { company_id: f.id, activity_id: x.activity ?? null }, files: true, after: render }); },
  async point(x) { openForm('points', { fixed: { company_id: x.company, activity_id: x.activity }, after: render }); },
  async add(x) {
    const fixed = x.company ? { company_id: x.company } : {}, ctx = { ...V.store.card, documents: V.store.card?.documents.filter((d) => d.kind === 'smlouva'), carrier: [...new Set(V.store.card?.observations.flatMap((o) => o.offers.map((f) => f.carrier)) ?? [])] };
    openForm(x.entity, { fixed, ctx, files: x.entity === 'documents', init: { year: +S.meta.today.slice(0, 4), first_date: addDays(S.meta.today, 7), valid_from: S.meta.today, lead_id: S.me, date_from: S.meta.today, site_id: ctx.sites?.length === 1 ? ctx.sites[0].id : null, name: x.entity === 'eshops' ? ctx.company?.name : null, url: x.entity === 'eshops' ? ctx.company?.web : null }, after: refresh });
  },
  async edit(x) {
    const row = find(x.entity, x.id), ctx = { ...V.store.card, ...(x.entity === 'companies' ? await lists() : {}), documents: V.store.card?.documents.filter((d) => d.kind === 'smlouva' && d.id !== x.id) };
    const d = openForm(x.entity, { row, ctx, after: refresh });
    if (S.meta.entities[x.entity].canDelete) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn danger'; b.style.marginRight = 'auto'; b.textContent = 'Smazat'; $('.foot', d).prepend(b);
      b.addEventListener('click', async () => { if (!(await ask('Smazat záznam?', 'Záznam zmizí z aplikace. Jeho původní obsah zůstane v historii změn, přiložené soubory se smažou.', { button: 'Smazat' }))) return; try { await api(`e/${x.entity}/${x.id}`, { method: 'DELETE' }); d.close(); toast('Smazáno.'); if (x.entity === 'activities') location.hash = `#/firma/${row.company_id}/historie`; else await refresh(); } catch (e) { const er = $('.err', d); er.textContent = e.message; er.hidden = false; } }); }
  },
  async archive(x) { const c = V.store.card.company; if (!(await ask(c.archived ? 'Obnovit firmu?' : 'Archivovat firmu?', c.archived ? 'Firma se vrátí do seznamů.' : 'Firma zmizí ze seznamů, historie zůstane zachovaná a lze ji kdykoli obnovit.'))) return; await save('companies', c.id, { archived: !c.archived, version: c.version }); toast('Uloženo.'); await render(); },
  async attach(x) { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.onchange = async () => { try { toast('Nahrávám…'); for (const f of i.files) await upload(x.target, x.id, f); toast('Soubor je uložený.'); await render(); } catch (e) { toast(e.message); } }; i.click(); },
  async 'handover-all'(x) { const r = await api('companies?' + new URLSearchParams({ scope: 'vse', owner: x.owner })); await ACTS.handover({ ids: r.companies.map((c) => c.id).join(',') }); },
  async handover(x) {
    const ids = x.ids ? x.ids.split(',') : $$('input[name=pick]:checked', main).map((i) => i.value); if (!ids.length) return toast('Nejdřív vyberte firmy v seznamu.');
    const d = modal(h`<form><h2>Předat ${plural(ids.length, 'firmu', 'firmy', 'firem')}</h2><div class="fields">${control('to_id', { type: 'user', label: 'Kdo firmy převezme', required: true })}${control('reason', { type: 'text', label: 'Důvod', required: true })}</div><div class="preview"></div><p class="small muted">Nový obchodník převezme i otevřené úkoly a plánovaná jednání předchůdce. Celá historie a její autoři zůstanou beze změny.</p><p class="err" role="alert" hidden></p><div class="foot"><button type="button" class="btn" data-close>Zrušit</button><button class="btn main">Předat</button></div></form>`);
    const box = $('.preview', d); $('select', d).addEventListener('change', async (e) => { box.innerHTML = ''; if (!e.target.value) return; try { const p = await api('handover', { body: { company_ids: ids, to_id: e.target.value, preview: true } }); box.innerHTML = String(h`<h3>Co se předá</h3><ul class="list">${p.companies.map((c) => h`<li><div class="grow"><b>${c.name}</b><div class="small muted">dosud ${person(c.owner_id) || 'nikdo'} · úkoly: ${c.tasks}, z toho sliby: ${c.promises} · jednání: ${c.meetings}</div></div></li>`)}</ul>`); } catch (er) { box.textContent = er.message; } });
    submitting(d, async (f) => { const r = await api('handover', { body: { company_ids: ids, to_id: f.to_id.value, reason: f.reason.value } }); toast(`Předáno: ${plural(r.moved, 'firma', 'firmy', 'firem')}.`); await render(); });
  },
  async observe(x) {
    const known = [...new Set(['Naše služba', ...$$('td:nth-child(2)', main).map((t) => t.firstChild?.textContent.trim()).filter(Boolean)])];
    const line = (i) => h`<div class="offer"><b>${i + 1}.</b><input name="carrier" aria-label="Dopravce" placeholder="Dopravce" list="carriers"><input name="method" aria-label="Způsob doručení" placeholder="Způsob"><input name="price" aria-label="Cena" placeholder="Cena" inputmode="decimal"><label><input type="checkbox" name="ours">my</label><label><input type="checkbox" name="logo">logo</label><input name="presentation" aria-label="Prezentace" placeholder="Zvýraznění"><button type="button" class="btn small" data-up aria-label="Posunout výš">↑</button></div>`;
    const d = modal(h`<form><h2>Kontrola košíku: ${x.name}</h2><div class="fields">${control('country', { type: 'text', label: 'Země (CZ, SK…)', required: true }, (x.countries || 'CZ').split(/[,; ]/)[0])}${control('observed_at', { type: 'datetime', label: 'Kdy jste košík viděli', required: true }, nowLocal())}${control('currency', { type: 'text', label: 'Měna', required: true }, 'CZK')}</div><h3>Možnosti dopravy v pořadí, jak je vidí kupující</h3><div class="offers">${[0, 1, 2, 3].map(line)}</div><datalist id="carriers">${known.map((k) => h`<option value="${k}">`)}</datalist><p><button type="button" class="btn small" data-more>Přidat řádek</button></p>${control('note', { type: 'textarea', label: 'Poznámka' })}<label class="field wide" style="margin-top:10px">Snímek obrazovky<input type="file" name="_files" accept="image/*"></label><p class="err" role="alert" hidden></p><div class="foot"><button type="button" class="btn" data-close>Zrušit</button><button class="btn main">Uložit</button></div></form>`);
    d.style.width = 'min(900px,calc(100vw - 24px))'; const box = $('.offers', d), renum = () => $$('.offer>b', box).forEach((b, i) => (b.textContent = i + 1 + '.'));
    d.addEventListener('click', (e) => { if (e.target.closest('[data-more]')) box.insertAdjacentHTML('beforeend', String(line(box.children.length))); const up = e.target.closest('[data-up]')?.parentElement; if (up?.previousElementSibling) { up.previousElementSibling.before(up); renum(); } });
    let saved; submitting(d, async (f) => {
      const offers = $$('.offer', box).map((o) => Object.fromEntries($$('input', o).map((i) => [i.name, i.type === 'checkbox' ? i.checked : i.value]))).map((o) => ({ ...o, currency: f.currency.value }));
      saved ??= await api('observations', { body: { eshop_id: x.eshop, country: f.country.value, observed_at: f.observed_at.value, note: f.note.value, offers } });
      if (f._files.files[0]) await upload('observations', saved.id, f._files.files[0]);
      toast(saved.changes.length ? `Uloženo. Změny proti minulé kontrole: ${saved.changes.length}.` : 'Uloženo, beze změny.'); await render();
    });
  },
};

async function companyForm() {
  const ctx = await lists(), d = openForm('companies', { title: 'Založit firmu', ctx, init: { owner_id: S.meta.users.find((u) => u.id === S.me)?.role === 'obchodnik' ? S.me : null }, only: ['ico', 'name', 'dic', 'status', 'owner_id', 'industry', 'size', 'region', 'address', 'web', 'important'], after: (id) => { location.hash = '#/firma/' + id; } });
  const f = $('form', d), hint = document.createElement('p'); hint.className = 'small muted'; hint.setAttribute('aria-live', 'polite'); hint.textContent = 'Po zadání IČO ověříme, zda firmu už nemáme, a doplníme údaje z rejstříku.'; $('.fields', d).before(hint);
  f.ico.addEventListener('change', async () => {
    const ico = f.ico.value.replace(/\s/g, ''); f.ico.value = ico; if (!/^\d{8}$/.test(ico)) return (hint.textContent = 'IČO musí mít 8 číslic.'); hint.textContent = 'Ověřuji…';
    try { const r = await api('ares/' + ico);
      if (r.existing) return (hint.innerHTML = String(h`<b class="late">Tuto firmu už máme:</b> <a href="#/firma/${r.existing.id}" data-close>${r.existing.name}</a> (${r.existing.owner ?? 'bez obchodníka'}).`));
      hint.textContent = r.found ? 'Údaje jsou doplněné z rejstříku ARES. Zkontrolujte je.' : r.found === false ? 'IČO v rejstříku není. Údaje můžete vyplnit ručně.' : 'Rejstřík teď neodpovídá. Údaje vyplňte ručně.';
      if (r.found) for (const k of ['name', 'dic', 'address', 'region']) if (r[k] && !f[k].value) f[k].value = r[k];
    } catch (e) { hint.textContent = e.message; }
  });
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; b.disabled = true;
  try { await ACTS[b.dataset.act](b.dataset); } catch (x) { toast(x.message); } finally { b.disabled = false; }
});
main.addEventListener('submit', (e) => { if (e.target.matches('.filters')) e.preventDefault(); });
main.addEventListener('change', async (e) => {
  if (e.target.matches('[data-all]')) return $$('input[name=pick]', main).forEach((i) => (i.checked = e.target.checked));
  const st = e.target.dataset.status; if (st) { try { await save('companies', st, { status: e.target.value }); toast('Stav firmy je změněný.'); } catch (x) { toast(x.message); } return render(); }
  const f = e.target.closest('.filters'); if (!f) return;
  const q = new URLSearchParams([...new FormData(f)].filter(([, v]) => v)), to = `#/${route().path || 'den'}?${q}`; if (location.hash === to) render(); else location.hash = to;
});
let st; $('#q').addEventListener('input', (e) => { clearTimeout(st); st = setTimeout(async () => {
  const q = e.target.value.trim(), box = $('#hits'); if (q.length < 2) return (box.hidden = true);
  try { const r = await api('search?q=' + encodeURIComponent(q)); if (e.target.value.trim() !== q) return; box.innerHTML = String(h`${r.companies.map((c) => h`<a href="#/firma/${c.id}"><b>${c.name}</b> <span class="muted small">${c.ico}</span></a>`)}${r.contacts.map((c) => h`<a href="#/firma/${c.company_id}/kontakty">${c.name} <span class="muted small">${c.position ?? ''} · ${c.company}</span></a>`)}${!r.companies.length && !r.contacts.length && h`<a class="muted" href="#/firmy?scope=vse">Nic nenalezeno. Zobrazit všechny firmy</a>`}`); box.hidden = false; } catch (x) { toast(x.message); }
}, 200); });
$('#search').addEventListener('submit', (e) => { e.preventDefault(); $('#hits a')?.click(); });
document.addEventListener('click', (e) => { if (!e.target.closest('#search') || e.target.closest('#hits a')) $('#hits').hidden = true; });
$('#burger').addEventListener('click', (e) => e.currentTarget.setAttribute('aria-expanded', String($('#side').classList.toggle('open'))));
$('#who').addEventListener('change', (e) => { S.me = e.target.value; localStorage.setItem('crm-kdo', S.me); toast(`Pracujete jako ${person(S.me)}.`); render(); });
addEventListener('hashchange', render);

$('#nav').innerHTML = String(h`${MENU.map(([k, t]) => h`<a href="#/${k}" data-k="${k}">${t}</a>`)}`);
try { await loadMeta(); await render(); } catch (e) { main.innerHTML = String(h`<div class="card"><h1>Aplikaci se nepodařilo načíst</h1><p>${e.message}</p></div>`); }
