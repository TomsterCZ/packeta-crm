import * as R from './recurrence.js';
// Společné nástroje: bezpečné HTML, volání serveru, formátování, okna a formuláře.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const part = (v) => (v instanceof Safe ? v.s : Array.isArray(v) ? v.map(part).join('') : v == null || v === false || v === true ? '' : String(v).replace(/[&<>"']/g, (c) => ESC[c]));
/** Šablona HTML: všechny vložené hodnoty se automaticky ošetří. */
export const h = (s, ...v) => new Safe(s.reduce((a, x, i) => a + x + (i < v.length ? part(v[i]) : ''), ''));
export const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
// Vstup si pamatuje cookie. Není v ní heslo, jen klíč od serveru, který přestane platit změnou hesla.
export const keepKey = (key) => { document.cookie = `crm-vstup=${key ?? ''}; path=/; max-age=${key ? 400 * 86400 : 0}; samesite=strict; secure`; };
export const S = { meta: null, me: localStorage.getItem('crm-kdo'), key: document.cookie?.match(/(?:^|; )crm-vstup=(\w+)/)?.[1] ?? null };

// Na webu nice2meet.you (GitHub Pages) je server s databází na jiné adrese.
export const API = /(^|\.)nice2meet\.you$/.test(location.hostname) ? 'https://nice2meet-crm.antidote2.workers.dev/api/' : '/api/';
export async function api(path, o = {}) {
  const headers = { ...o.headers, 'x-vstup': S.key ?? '', 'x-user-id': S.me ?? '' };
  if (o.body && !o.raw) { headers['content-type'] = 'application/json'; o.body = JSON.stringify(o.body); }
  let r; try { r = await fetch(API + path, { method: o.method ?? (o.body ? 'POST' : 'GET'), headers, body: o.body }); } catch { throw new Error('Server neodpovídá. Zkontrolujte připojení, vyplněné údaje zůstaly zachované.'); }
  const d = await r.json().catch(() => ({}));
  // Heslo se změnilo: klíč už neplatí, stránka se znovu zeptá.
  if (r.status === 401 && S.key) { S.key = null; keepKey(null); location.reload(); }
  if (!r.ok) throw Object.assign(new Error(d.error ?? 'Požadavek se nepodařil.'), d, { status: r.status });
  return d;
}
export const save = (entity, id, body) => api(`e/${entity}${id ? '/' + id : ''}`, { method: id ? 'PATCH' : 'POST', body });

export const label = (list, k) => (k == null || k === '' ? '' : S.meta.enums[list]?.[k] ?? k);
export const person = (id) => S.meta.users.find((u) => u.id === id)?.name ?? '';
export const num = (n) => (n == null ? '–' : n.toLocaleString('cs-CZ'));
export const pct = (n) => (n == null ? '–' : (n * 100).toLocaleString('cs-CZ', { maximumFractionDigits: 0 }) + ' %');
export const date = (d) => { if (!d) return ''; const [y, m, x] = d.slice(0, 10).split('-'); return `${+x}. ${+m}. ${y}`; };
export const when = (d) => (d ? `${date(d)} ${d.slice(11, 16)}` : '');
/** Čas uložený v UTC (vznik a úprava záznamu) v místním čase. */
export const stamp = (d) => (d ? new Date(d).toLocaleString('cs-CZ', { timeZone: 'Europe/Prague', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
export const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const ago = (d) => { if (!d) return '–'; const n = Math.round((Date.parse(S.meta.today) - Date.parse(d.slice(0, 10))) / 864e5); return plural(Math.max(0, n), 'den', 'dny', 'dní'); };
export const nowLocal = () => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Prague' }).slice(0, 16).replace(' ', 'T');
export const status = (s) => h`<span class="tag ${s}">${label('status', s)}</span>`;
export const url = (u, text) => (/^https?:\/\//i.test(u ?? '') ? h`<a href="${u}" target="_blank" rel="noopener noreferrer">${text ?? u}</a>` : u);
/** Rozsah segmentu slovy, například „1 000 až 10 000“. */
export const segmentRange = (id) => { const l = S.meta.segments, i = l.findIndex((s) => s.id === id), s = l[i], n = l[i + 1]; return !s ? '' : !n ? `od ${num(s.min)}` : s.min ? `${num(s.min)} až ${num(n.min)}` : `pod ${num(n.min)}`; };
export const segmentName = (id) => S.meta.segments.find((s) => s.id === id)?.name ?? '';
export const plural = (n, a, b, c) => `${num(n)} ${n === 1 ? a : n > 1 && n < 5 ? b : c}`;

let timer;
export function toast(text) { const t = $('#toast'); t.textContent = text; t.className = 'on'; clearTimeout(timer); timer = setTimeout(() => (t.className = ''), 3500); }

export function modal(content) {
  const d = document.createElement('dialog'); d.innerHTML = String(content); document.body.append(d);
  d.addEventListener('close', () => d.remove()); d.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) d.close(); });
  d.showModal(); return d;
}
const foot = (text) => h`<p class="err" role="alert" hidden></p><div class="foot"><button type="button" class="btn" data-close>Zrušit</button><button class="btn main">${text}</button></div>`;

/** Okno s potvrzením; vrací text (nebo true), při zrušení null. */
export const ask = (title, text, { button = 'Potvrdit', input, required, go } = {}) => new Promise((done) => {
  const d = modal(h`<form><h2>${title}</h2><p>${text}</p>${input && h`<label class="field">${input}<textarea name="t" ${required && 'required'}></textarea>${MIC}</label>`}${foot(button)}</form>`);
  // U běžné změny stačí znovu Enter. Přidržený Enter se nepočítá, aby se nic neuložilo omylem.
  if (go) { $('.main', d).focus(); d.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.repeat) e.preventDefault(); }); }
  let out = null; d.addEventListener('close', () => done(out));
  $('form', d).addEventListener('submit', (e) => { e.preventDefault(); out = input ? e.target.t.value : true; d.close(); });
});

/* ---------- opakování ---------- */
const DAY_NAMES = ['pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota', 'neděle'], UNITS = { DAILY: ['dni', 'dnech'], WEEKLY: ['týdnu', 'týdnech'], MONTHLY: ['měsíci', 'měsících'], YEARLY: ['roce', 'letech'] };
/** Opakování jako v kalendáři Google: po kolika týdnech a ve kterých dnech. Hotové pravidlo je ve skrytém poli. */
const recInner = (rule, first, name, only) => {
  const r = R.parse(rule) ?? R.parse(R.weekly(first)), days = r.days ?? R.parse(R.weekly(first)).days, month = [...new Set([...(r.freq === 'MONTHLY' ? [R.build({ ...r, n: 1 })] : []), ...R.monthly(first)])];
  return h`<input type="hidden" name="${name}" value="${R.build({ ...r, days })}"><div class="rec-row" ${only && 'hidden'}><span>Opakovat po</span><input type="number" data-r="n" min="1" max="99" value="${only ? 1 : r.n}" ${!only && 'required'} aria-label="Počet"><select data-r="freq" aria-label="Jednotka">${(only ? ['WEEKLY'] : Object.keys(UNITS)).map((k) => h`<option value="${k}" ${k === r.freq && 'selected'}></option>`)}</select></div>
    <fieldset data-for="WEEKLY"><legend>Ve dnech</legend><div class="rec-days">${R.DAYS.slice(0, only ? 6 : 7).map((k, i) => h`<label title="${DAY_NAMES[i]}"><input type="checkbox" data-r="day" value="${k}" ${days.includes(k) && 'checked'} aria-label="${DAY_NAMES[i]}"><span>${['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'][i]}</span></label>`)}</div></fieldset>
    <label class="field" data-for="MONTHLY">Kdy v měsíci<select data-r="month">${month.map((m) => h`<option value="${m}">${R.text(m).replace('Každý měsíc ', '')}</option>`)}</select></label>
    <p class="rec-sum" aria-live="polite"></p>`; };
/** only: svoz, vybírají se jen dny pondělí až sobota. */
const recBox = (rule, first, name, only) => h`<div class="recbox" data-first="${first}" data-name="${name}" data-only="${only ? 1 : ''}">${recInner(rule, first, name, only)}</div>`;
function recDraw(box) {
  const part = (k) => $(`[data-r=${k}]`, box), num = part('n'), n = Math.trunc(+num.value), freq = part('freq').value, days = $$('[data-r=day]:checked', box).map((x) => x.value), first = box.dataset.first;
  const err = !(n >= 1 && n <= 99) ? 'Zadejte číslo od 1 do 99.' : freq === 'WEEKLY' && !days.length ? 'Vyberte aspoň jeden den.' : box.dataset.only && R.tooRare(days) ? 'Svoz musí jezdit aspoň každý druhý pracovní den.' : '', v = err ? '' : R.build(freq === 'MONTHLY' ? { ...R.parse(part('month').value), n } : { freq, n, days });
  [...part('freq').options].forEach((o) => (o.text = UNITS[o.value][n === 1 ? 0 : 1])); $$('[data-for]', box).forEach((x) => (x.hidden = x.dataset.for !== freq));
  (box.dataset.only ? part('day') : num).setCustomValidity(err); $('input[type=hidden]', box).value = v; const from = first > S.meta.today ? first : S.meta.today;
  $('.rec-sum', box).innerHTML = String(v ? h`<b>${R.text(v, first)}</b><br><span class="muted">Nejbližší termíny: ${R.occurrences(v, first, addDays(from, freq === 'YEARLY' ? 366 * 3 * n : freq === 'MONTHLY' ? 100 * n : 28 * n)).filter((x) => x >= S.meta.today).slice(0, 3).map(date).join(', ')}</span>` : h`<span class="late">${err}</span>`);
}
/** Úprava opakování u uloženého záznamu; vrací pravidlo, při zrušení null. */
export const recurrenceDialog = (rule, first, only) => new Promise((done) => {
  const d = modal(h`<form class="rec-form"><h2>${only ? 'Kdy jezdí svoz' : 'Opakování'}</h2>${recBox(rule, first, 'rule', only)}<div class="foot"><button type="button" class="btn" data-close>Zrušit</button><button class="btn main">Hotovo</button></div></form>`), f = $('form', d); let out = null; recDraw($('.recbox', d));
  f.addEventListener('submit', (e) => { e.preventDefault(); out = f.elements.rule.value || null; if (out) d.close(); }); d.addEventListener('close', () => done(out));
});
document.addEventListener('input', (e) => { const box = e.target.closest?.('.recbox'); if (box) recDraw(box); });
// Nový první termín posune i den v pravidle.
document.addEventListener('change', (e) => {
  const s = e.target, box = s.name === 'first_date' && s.value && s.form && $('.recbox', s.form); if (!box) return;
  const { first, name } = box.dataset, v = R.rebase($('input[type=hidden]', box).value, first, s.value); box.dataset.first = s.value; box.innerHTML = String(recInner(v, s.value, name, box.dataset.only)); recDraw(box);
}, true);

/** Nabízejí se čtyři role; manažer jen do své úrovně. */
const mayGive = (k) => ['obchodnik', 'vedouci', 'vedeni', 'spravce'].includes(k) && giveable(k), giveable = (k) => !S.meta.team || k !== 'spravce' && (k !== 'vedeni' || S.meta.users.find((u) => u.id === S.me)?.role === 'vedeni');

/** Mikrofon v rohu většího textového pole; obsluhuje ho voice.js. */
export const MIC = h`<button type="button" class="mic" data-mic title="Nadiktovat" aria-label="Nadiktovat"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg><i></i></button>`;
export function control(name, f, v, ctx = {}) {
  const req = f.required && 'required', opt = (list) => h`<option value="">–</option>${list.map(([k, t]) => h`<option value="${k}" ${String(k) === String(v ?? '') && 'selected'}>${f.options === 'status' ? status(k) : t}</option>`)}`;
  if (f.type === 'bool') return h`<label class="field check"><input type="checkbox" name="${name}" ${v && 'checked'}>${f.label}</label>`;
  if (f.type === 'contacts') return h`<div class="field wide">${f.label}<div class="picks">${ctx.contacts?.length ? ctx.contacts.filter((c) => !c.former || v?.includes(c.id)).map((c) => h`<label><input type="checkbox" name="contacts" value="${c.id}" ${v?.includes(c.id) && 'checked'}><span>${c.name}${c.do_not_contact ? ' (nepřeje si kontakt)' : ''}${ctx.reach && h` <span class="small muted">${c.position}</span><span class="small line">${ctx.reach(c)}</span>`}</span></label>`) : h`<span class="muted">Firma zatím nemá kontaktní osoby.</span>`}</div></div>`;
  if (f.type === 'recurrence') return h`<div class="field wide"><span>${f.label}</span>${recBox(v, ctx.first_date ?? S.meta.today, name, f.days)}</div>`;
  let el;
  if (f.type === 'textarea') el = h`<textarea name="${name}" rows="1" ${ctx.empty && h`placeholder="${ctx.empty}"`} ${req}>${v}</textarea>${MIC}`;
  else if (f.type === 'enum') el = h`<select name="${name}" ${f.options === 'status' && 'data-state'} ${req}>${opt(Object.entries(S.meta.enums[f.options]).filter(([k]) => f.options !== 'role' || k === v || mayGive(k)))}</select>`;
  else if (f.pick) el = h`<select name="${name}">${opt((ctx.picks ?? []).map((x) => [x, x]))}</select>`;
  else if (f.type === 'segment') el = h`<select name="${name}" ${req}>${opt(S.meta.segments.map((s) => [s.id, `${s.name} (${segmentRange(s.id)})`]))}</select>`;
  else if (f.type === 'user') el = h`<select name="${name}" ${req}>${opt(S.meta.users.filter((u) => u.id === v || (u.active && (!f.own || !S.meta.team || u.id === S.me || S.meta.team.includes(u.id)))).map((u) => [u.id, u.name]))}</select>`;
  else if (f.type === 'ref') el = h`<select name="${name}" ${req}>${opt((ctx[f.table] ?? []).map((r) => [r.id, r.name ?? r.title ?? `${date(r.starts_at)} – ${r.topic}`]))}</select>`;
  else { const type = { date: 'date', time: 'time', datetime: 'datetime-local', month: 'month' }[f.type] ?? 'text', list = f.suggest && ctx[f.suggest]?.length ? 'dl-' + name : null;
    el = h`<input type="${type}" name="${name}" value="${v}" ${req} ${['int', 'number'].includes(f.type) && 'inputmode="decimal"'} ${ctx.hint ? h`placeholder="${ctx.hint}" title="Převzato z dřívějšího měsíce"` : ctx.empty && h`placeholder="${ctx.empty}"`} ${list && h`list="${list}"`}>${list && h`<datalist id="${list}">${ctx[f.suggest].map((x) => h`<option value="${x}">`)}</datalist>`}`; }
  return h`<label class="field ${f.type === 'textarea' ? 'wide' : ''}"><span>${f.label}${f.required && h` <em>*</em>`}</span>${el}</label>`;
}

export function read(form, fields) {
  const b = {};
  for (const [k, f] of Object.entries(fields)) {
    if (f.type === 'contacts') { if ($('.picks', form)) b[k] = $$('input[name=contacts]:checked', form).map((x) => x.value); continue; }
    const el = form.elements[k]; if (el) b[k] = f.type === 'bool' ? el.checked : el.value;
  }
  return b;
}

export function submitting(d, fn) {
  $('form', d).addEventListener('submit', async (e) => {
    e.preventDefault(); const b = $('.btn.main', d), er = $('.err', d); b.disabled = true; er.hidden = true;
    try { if ((await fn(e.target)) === false) { b.disabled = false; return; } d.close(); } catch (x) {
      er.textContent = x.message; if (x.existing) er.insertAdjacentHTML('beforeend', String(h` <a href="#/firma/${x.existing}" data-close>Otevřít její kartu</a>`));
      er.hidden = false; b.disabled = false; const f = x.field && e.target.elements[x.field]; f?.focus?.();
    }
  });
}

/** Přehled „původní → nová hodnota“ pro potvrzení změny. */
const pretty = (f, v, el) => {
  if (f.type === 'contacts') return $$('.picks label', el).filter((l) => v?.includes($('input', l).value)).map((l) => l.textContent.trim()).join(', ') || '–';
  if (f.type === 'bool') return v ? 'ano' : 'ne'; if (v == null || v === '') return '–';
  if (f.type === 'recurrence') return R.text(v);
  if (el?.tagName === 'SELECT') return [...el.options].find((o) => o.value === String(v))?.text ?? v;
  return f.type === 'date' ? date(v) : f.type === 'datetime' ? when(v) : ['int', 'number'].includes(f.type) && !isNaN(plain(v)) ? num(plain(v)) : v;
};
const plain = (v) => Number(String(v).replace(/[\s\u00a0]/g, '').replace(',', '.'));
const same = (f, a, b) => (f.type === 'contacts' ? String([...(a ?? [])].sort()) === String([...b].sort()) : f.type === 'bool' ? !!a === !!b : ['int', 'number'].includes(f.type) && a != null && a !== '' && b !== '' ? Number(a) === plain(b) : String(a ?? '').trim().replace(/\r/g, '') === String(b ?? '').trim().replace(/\r/g, ''));
export function diff(form, fields, old, next) {
  return Object.entries(fields).filter(([k, f]) => k in next && !same(f, old[k], next[k])).map(([k, f]) => { const el = f.type === 'contacts' ? form : form.elements[k]; return [f.label, pretty(f, old[k], el), pretty(f, next[k], el)]; });
}
export const confirmChange = (rows, name) => ask('Potvrdit změnu', h`${name && h`<b>${name}</b>`}${rows.map(([l, a, b]) => h`<span class="chg"><span class="muted">${l}</span><span><s>${a}</s> → <b class="pre">${b}</b></span></span>`)}`, { button: 'Uložit změnu', go: true });

/** Formulář podle popisu ze serveru. only/hide omezí pole, fixed se odešle beze změny. */
export function openForm(entity, { row, init = {}, fixed = {}, only, hide = [], ctx = {}, title, files, after, extra, sure = true }) {
  const spec = S.meta.entities[entity], edit = !!row, vals = { ...init, ...row };
  const fields = Object.fromEntries(Object.entries(spec.fields).filter(([k, f]) => !f.hidden && !(k in fixed) && !hide.includes(k) && (!only || only.includes(k)) && !(edit && (f.fixed || f.createOnly))));
  const val = (k, f) => (k in vals ? (f.type === 'contacts' ? vals[k]?.map((c) => c.id ?? c) : vals[k]) : edit ? null : f.default);
  const d = modal(h`<form><h2>${title ?? (edit ? 'Upravit: ' : 'Přidat: ') + spec.label.toLowerCase()}</h2><div class="fields">${extra?.top}${Object.entries(fields).map(([k, f]) => control(k, f, val(k, f), { ...ctx, first_date: vals.first_date }))}${extra?.html}
    ${files && h`<label class="field wide">Přiložit soubory (nejvýš 8 MB každý)<input type="file" name="_files" multiple></label>`}</div>${foot('Uložit')}</form>`);
  $$('.recbox', d).forEach(recDraw); extra?.ready(d);
  // Předvyplněné téma stačí začít přepisovat.
  if (!edit && fields.topic?.default) d.querySelector('[name=topic]').select();
  // Nová skutečnost aktuálního měsíce platí k dnešku, pokud uživatel nezvolí jiné datum.
  if (entity === 'monthly') $('[name=actual]', d).addEventListener('input', () => { if ((d.querySelector('[name=month]')?.value ?? row?.month ?? fixed.month) === S.meta.today.slice(0, 7)) $('[name=actual_date]', d).value = S.meta.today; });
  let id = row?.id; // při chybě nahrávání se záznam nezaloží podruhé
  submitting(d, async (form) => {
    const more = await extra?.before?.(d), body = { ...read(form, fields), ...fixed, ...more };
    if (edit && sure) { const old = { ...row, contacts: row.contacts?.map((c) => c.id ?? c) }, rows = diff(form, fields, old, body); if (rows.length && !(await confirmChange(rows))) return false; }
    if (edit) body.version = row.version;
    if (edit || !id) id = (await save(entity, edit ? id : null, body)).id;
    await extra?.save(id, d);
    const left = [...(form.elements._files?.files ?? [])];
    for (const f of left) if (!f.sent) { await upload(entity, id, f); f.sent = true; }
    toast('Uloženo.'); await after?.(id);
  });
  return d;
}
export async function upload(target, id, f) {
  if (f.size > 8 * 1024 * 1024) throw new Error(`${f.name}: soubor je větší než 8 MB. Ostatní údaje jsou uložené.`);
  return api(`files?target=${target}&id=${id}&name=${encodeURIComponent(f.name)}`, { method: 'POST', raw: true, body: f, headers: { 'content-type': f.type || 'application/octet-stream' } });
}
export const fileUrl = (f, view) => `${API}files/${f.id}?klic=${S.meta.fileKey}${view ? '&nahled=1' : ''}`;
/** PDF a obrázek se otevřou v novém okně, ostatní se stáhne. Obrázek se ukáže už po najetí myší. */
export const fileLinks = (files, target, id) => files.filter((f) => f.target === target && f.target_id === id).map((f) => { const pic = /\.(png|jpe?g|gif|webp)$/i.test(f.name), see = pic || /\.pdf$/i.test(f.name);
  return h`<span class="${pic && 'has-tip'}"><a class="small" href="${fileUrl(f, see)}" ${see ? h`target="_blank" rel="noopener"` : 'download'}>📎 ${f.name}</a>${pic && h`<template class="tipsrc"><img src="${fileUrl(f, true)}" alt=""></template>`}</span> `; });
