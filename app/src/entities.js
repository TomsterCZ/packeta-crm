// Obecné zakládání, úpravy a mazání záznamů s validací a historií změn.
import { perf } from '../public/js/perf.js';
import { ENTITIES, ENUMS } from './schema.js';
import { HttpError, bad, id, utc, today, addDays, fold, validDate } from './lib.js';
import { parse, occurrences, pickupError, DAILY } from '../public/js/recurrence.js';

const JUNCTION = { agreements: ['agreement_contacts', 'agreement_id'], activities: ['activity_contacts', 'activity_id'] };
const HORIZON = 180;
// Budoucí termíny, se kterými zatím nikdo nepracoval. Termín s úkolem, přípravou, poznámkou, bodem nebo souborem se při změně dohody nemaže.
const UNTOUCHED = `DELETE FROM activities WHERE agreement_id=? AND status='planovano' AND version=1 AND starts_at>=? AND NOT EXISTS (SELECT 1 FROM tasks x WHERE x.activity_id=activities.id) AND NOT EXISTS (SELECT 1 FROM notes x WHERE x.activity_id=activities.id) AND NOT EXISTS (SELECT 1 FROM points x WHERE x.activity_id=activities.id) AND NOT EXISTS (SELECT 1 FROM prep x WHERE x.activity_id=activities.id) AND NOT EXISTS (SELECT 1 FROM files x WHERE x.target='activities' AND x.target_id=activities.id)`;

function clean(name, spec, v) {
  if (spec.type === 'bool') return v === true || v === 1 || v === '1' ? 1 : 0;
  if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) return null;
  const err = (m) => bad(`${spec.label}: ${m}`, { field: name });
  if (spec.type === 'int' || spec.type === 'number') {
    const n = typeof v === 'number' ? v : Number(String(v).replace(/[\s\u00a0]/g, '').replace(',', '.'));
    if (!Number.isFinite(n) || (spec.type === 'int' && !Number.isInteger(n))) err('zadejte číslo.');
    if (n < (spec.min ?? 0) || n > (spec.max ?? 1e13)) err('číslo je mimo povolený rozsah.');
    return n;
  }
  const s = String(v).trim();
  if (s.length > (spec.type === 'textarea' ? 50000 : 300)) err('text je příliš dlouhý.');
  if (spec.type === 'enum' && !Object.hasOwn(ENUMS[spec.options], s)) err('vyberte hodnotu ze seznamu.');
  if (spec.type === 'date' && !validDate(s)) err('zadejte platné datum.');
  if (spec.type === 'recurrence' && !parse(s)) err('zadejte platné opakování.');
  if (spec.type === 'month' && !validDate(s + '-01')) err('zadejte měsíc ve tvaru RRRR-MM.');
  if (spec.type === 'time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) err('zadejte platný čas.');
  if (spec.type === 'datetime' && !(/^.{10}T([01]\d|2[0-3]):[0-5]\d$/.test(s) && validDate(s.slice(0, 10)))) err('zadejte platné datum a čas.');
  return s;
}

const split = (v) => [...new Set(String(v ?? '').split(/[,;\n]/).map((s) => s.trim()).filter(Boolean))].slice(0, 20);
/** Telefon po třech číslicích: 777 888 999, +420 777 888 999. Co nevypadá jako číslo, zůstane, jak je. */
export function phone(v) {
  const s = v.replace(/[\s().\/-]/g, '').replace(/^00/, '+'), three = (x) => x.replace(/(\d{3})(?=\d)/g, '$1 ');
  if (/^\d{9}$/.test(s)) return three(s);
  if (/^(\+?420|\+?421)\d{9}$/.test(s)) return '+' + three(s.replace('+', ''));
  const m = /^\+(1|7|2[07]|3[0-469]|4[013-9]|5[1-8]|6[0-6]|8[1246]|9[0-58]|\d{3})(\d{6,12})$/.exec(s); return m ? `+${m[1]} ${three(m[2])}` : v;
}
const channel = (k, v) => (k === 'telefon' || k === 'whatsapp' ? [...new Set(split(v).map(phone))] : split(v));
const isReal = (spec) => !spec.channel && !spec.virtual && spec.type !== 'contacts';

export function auditStmt(db, entity, entityId, companyId, action, userId, changes) {
  return db.prepare('INSERT INTO audit (entity, entity_id, company_id, action, user_id, at, changes) VALUES (?,?,?,?,?,?,?)')
    .bind(entity, entityId, companyId ?? null, action, userId, utc(), JSON.stringify(changes));
}
export function notifyStmt(db, n) {
  return db.prepare('INSERT OR IGNORE INTO notifications (id, user_id, company_id, task_id, kind, text, dedupe, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .bind(id(), n.user_id, n.company_id ?? null, n.task_id ?? null, n.kind, n.text, n.dedupe ?? null, utc());
}

async function checkRefs(db, spec, row, changed) {
  for (const [k, fs] of Object.entries(spec.fields)) {
    if (row[k] == null || !changed.includes(k)) continue;
    if (fs.type === 'user') {
      const u = await db.prepare('SELECT active FROM users WHERE id=?').bind(row[k]).first();
      if (!u) bad(`${fs.label}: uživatel neexistuje.`, { field: k });
      if (!u.active) bad(`${fs.label}: uživatel už není aktivní.`, { field: k });
    } else if (fs.type === 'segment') {
      if (!(await db.prepare('SELECT 1 FROM segments WHERE id=?').bind(row[k]).first())) bad('Segment neexistuje.', { field: k });
    } else if (fs.type === 'ref') {
      const own = fs.table === 'companies' ? 'id AS company_id' : 'company_id';
      const r = await db.prepare(`SELECT ${own} FROM ${fs.table} WHERE id=?`).bind(row[k]).first();
      if (!r || (row.company_id && r.company_id !== row.company_id)) bad(`${fs.label}: záznam u této firmy neexistuje.`, { field: k });
    }
  }
}

/** Každý zákazník má rozvrh svozu. Nový začíná na každém pracovním dni. */
const ensurePickup = (db, companyId, userId) => db.prepare(`INSERT INTO pickups (id, company_id, site_id, first_date, frequency, created_by, created_at, updated_by, updated_at)
  SELECT ?1, ?2, (SELECT id FROM sites WHERE company_id=?2 ORDER BY created_at LIMIT 1), ?3, ?4, ?5, ?6, ?5, ?6 WHERE NOT EXISTS (SELECT 1 FROM pickups WHERE company_id=?2)`).bind(id(), companyId, today(), DAILY, userId, utc());
function rules(name, r) {
  const range = (a, b) => { if (r[a] && r[b] && r[b] < r[a]) bad('Konec nesmí být před začátkem.', { field: b }); };
  if (name === 'companies') {
    // Firma bez českého IČO má zkratku státu a číslo z tamního rejstříku, např. IE723548.
    r.ico = r.ico.replace(/\s/g, '').toUpperCase();
    if (!/^(\d{8}|[A-Z]{2}(?=[A-Z0-9]*\d)[A-Z0-9]{4,14})$/.test(r.ico)) bad('IČO musí mít 8 číslic. U zahraniční firmy zadejte zkratku státu a číslo z rejstříku, např. IE723548.', { field: 'ico' });
    if (r.web && !/^https?:\/\//i.test(r.web)) r.web = 'https://' + r.web;
    r.search = fold([r.name, r.ico, r.web, r.region, r.industry].join(' '));
  }
  if (name === 'eshops' && r.url && !/^https?:\/\//i.test(r.url)) r.url = 'https://' + r.url;
  if (name === 'documents') { range('valid_from', 'valid_to'); if (r.kind === 'akce' && !r.valid_to) bad('U dočasné akce vyplňte i konec platnosti.', { field: 'valid_to' }); }
  if (name === 'covers') { range('date_from', 'date_to'); if (r.user_id === r.cover_id) bad('Zastupovat musí někdo jiný.', { field: 'cover_id' }); }
  if (name === 'pickups') { range('time_from', 'time_to'); const e = pickupError(r.frequency); if (e) bad(e, { field: 'frequency' }); }
  if (name === 'monthly') {
    if (r.target == null && r.actual == null) bad('Vyplňte cíl nebo skutečnost.', { field: 'target' });
    if (r.actual == null) r.actual_date = null;
    else {
      const [y, m] = r.month.split('-'), end = new Date(Date.UTC(+y, +m, 0)).toISOString().slice(0, 10);
      if (r.month > today().slice(0, 7)) bad('Fakt nejde zadat pro budoucí měsíc.', { field: 'actual' });
      r.actual_date ??= end < today() ? end : today();
      if (r.actual_date.slice(0, 7) !== r.month || r.actual_date > today()) bad('Datum faktu musí být v daném měsíci a ne v budoucnosti.', { field: 'actual_date' });
    }
  }
  if (name === 'yearly' && r.total_parcels != null && !r.total_source) bad('Uveďte, zda celkový počet sdělil zákazník, nebo jde o odhad.', { field: 'total_source' });
}

async function contactIds(db, value, companyId) {
  const ids = [...new Set((Array.isArray(value) ? value : []).map(String))].slice(0, 50);
  if (!ids.length) return ids;
  const { n } = await db.prepare('SELECT COUNT(*) n FROM contacts WHERE company_id=? AND id IN (SELECT value FROM json_each(?))').bind(companyId, JSON.stringify(ids)).first();
  if (n !== ids.length) bad('Některá kontaktní osoba k firmě nepatří.', { field: 'contacts' });
  return ids;
}

async function managerLoop(db, userId, managerId) {
  for (let m = managerId, i = 0; m && i < 50; i++) {
    if (m === userId) bad('Nadřízený nemůže být zároveň podřízený.', { field: 'manager_id' });
    m = (await db.prepare('SELECT manager_id FROM users WHERE id=?').bind(m).first())?.manager_id;
  }
}

function friendly(e) {
  if (e instanceof HttpError) throw e;
  const m = String(e?.message);
  if (m.includes('UNIQUE') && m.includes('yearly')) bad('Údaje za tento rok už existují. Upravte je.', { field: 'year' });
  if (m.includes('UNIQUE') && m.includes('monthly')) bad('Tento měsíc už je zadaný. Upravte ho.', { field: 'month' });
  if (m.includes('UNIQUE') && m.includes('companies')) throw new HttpError(409, 'Firma s tímto IČO už v aplikaci existuje.');
  if (m.includes('FOREIGN KEY')) throw new HttpError(409, 'Záznam nelze smazat, protože na něj navazují další údaje.');
  throw e;
}

function childStmts(db, name, rowId, row, body, contacts) {
  const st = [];
  // Hlavní kontakt má firma nejvýš jeden.
  if (name === 'contacts' && row.is_main) st.push(db.prepare('UPDATE contacts SET is_main=0, version=version+1 WHERE company_id=? AND id<>? AND is_main=1').bind(row.company_id, rowId));
  if (name === 'contacts') for (const [k, fs] of Object.entries(ENTITIES.contacts.fields)) {
    if (!fs.channel || !(k in body)) continue;
    st.push(db.prepare('DELETE FROM contact_channels WHERE contact_id=? AND kind=?').bind(rowId, k));
    channel(k, body[k]).forEach((v, i) => st.push(db.prepare('INSERT INTO contact_channels (contact_id, kind, value, position) VALUES (?,?,?,?)').bind(rowId, k, v.slice(0, 200), i)));
  }
  if (contacts) {
    const [table, col] = JUNCTION[name];
    st.push(db.prepare(`DELETE FROM ${table} WHERE ${col}=?`).bind(rowId));
    contacts.forEach((c) => st.push(db.prepare(`INSERT INTO ${table} (${col}, contact_id) VALUES (?,?)`).bind(rowId, c)));
  }
  return st;
}

export async function channelsText(db, contactId) {
  const { results } = await db.prepare('SELECT kind, value FROM contact_channels WHERE contact_id=? ORDER BY kind, position').bind(contactId).all();
  const out = {};
  for (const c of results) out[c.kind] = out[c.kind] ? out[c.kind] + ', ' + c.value : c.value;
  return out;
}

/** Nejlepší spojení musí být jedno z těch, která u osoby máme. Po opravě čísla se opraví také, po smazání zmizí. */
async function checkPreferred(db, row, body, rowId) {
  if (!row.preferred) return;
  const old = rowId ? await channelsText(db, rowId) : {}, list = (from) => { const c = (k) => channel(k, from(k)), nums = c('telefon'), wa = c('whatsapp'); return { Telefon: nums, WhatsApp: [...wa, ...nums], 'E-mail': c('email'), Jiné: c('jine') }; };
  const i = row.preferred.indexOf(': '), kind = row.preferred.slice(0, i), value = row.preferred.slice(i + 2), now = list((k) => (k in body ? body[k] : old[k]))[kind], was = list((k) => old[k])[kind];
  if (now?.includes(value)) return;
  if ('preferred' in body) bad('Vyberte spojení, které u osoby je.', { field: 'preferred' });
  const at = was?.indexOf(value); row.preferred = at >= 0 && was.length === now.length ? `${kind}: ${now[at]}` : null;
}

async function contactSearch(db, row, body, rowId) {
  const old = rowId ? await channelsText(db, rowId) : {};
  const ch = ['telefon', 'email', 'whatsapp', 'jine'].map((k) => (k in body ? body[k] : old[k]) ?? '');
  return fold([row.name, row.position, ...ch, ...ch.map((c) => String(c).replace(/\s/g, ''))].join(' '));
}

/** Čísla posledního měsíce přepíšou obecný počet našich zásilek: fakt přepočtený na celý měsíc, bez faktu cíl. Opačně se nepíše nic. */
async function fromMonth(db, userId, row) {
  const now = today().slice(0, 7); if (row.month > now || row.month < addDays(today(), -366).slice(0, 7)) return;
  const later = (await db.prepare('SELECT target, actual FROM monthly WHERE company_id=? AND month>? AND month<=?').bind(row.company_id, row.month, now).all()).results;
  if (later.some((r) => r.actual != null || (row.actual == null && r.target != null))) return;
  const value = perf(row.month, row.target, row.actual, row.actual_date).forecast || row.target, old = await db.prepare('SELECT ours_month FROM companies WHERE id=?').bind(row.company_id).first();
  if (!value || value === old.ours_month) return;
  await db.batch([db.prepare('UPDATE companies SET ours_month=?, updated_by=?, updated_at=?, version=version+1 WHERE id=?').bind(value, userId, utc(), row.company_id), auditStmt(db, 'companies', row.company_id, row.company_id, 'upraveno', userId, { ours_month: [old.ours_month, value] })]);
}

export async function create(db, userId, name, body) {
  const spec = ENTITIES[name], row = {};
  for (const [k, fs] of Object.entries(spec.fields)) {
    if (!isReal(fs)) continue;
    row[k] = clean(k, fs, body[k] === undefined ? fs.default : body[k]);
    if (fs.required && row[k] == null) bad(`Vyplňte: ${fs.label}.`, { field: k });
  }
  rules(name, row);
  if (name === 'companies') {
    const dup = await db.prepare('SELECT c.id, c.name, u.name owner FROM companies c LEFT JOIN users u ON u.id=c.owner_id WHERE ico=?').bind(row.ico).first();
    if (dup) throw new HttpError(409, `Firma s tímto IČO už existuje: ${dup.name} (${dup.owner ?? 'bez obchodníka'}).`, { existing: dup.id });
  }
  await checkRefs(db, spec, row, Object.keys(row));
  const contacts = JUNCTION[name] ? await contactIds(db, body.contacts, row.company_id) : null;
  // První osoba u firmy je hlavní kontakt sama od sebe.
  if (name === 'contacts' && !row.former && !(await db.prepare('SELECT 1 FROM contacts WHERE company_id=? AND former=0').bind(row.company_id).first())) row.is_main = 1;
  if (name === 'contacts') row.search = await contactSearch(db, row, body);
  if (name === 'tasks' && row.status !== 'otevreny') row.done_at = utc();
  const ts = utc(), rowId = id(), full = { id: rowId, ...row, created_by: userId, created_at: ts, updated_by: userId, updated_at: ts };
  const cols = Object.keys(full);
  const st = [db.prepare(`INSERT INTO ${name} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).bind(...Object.values(full))];
  st.push(...childStmts(db, name, rowId, row, body, contacts));
  if (name === 'activities') for (const text of String(body.points_text ?? '').split('\n').map((s) => s.replace(/^[-•*]\s*/, '').trim()).filter(Boolean).slice(0, 50))
    st.push(db.prepare('INSERT INTO points (id, company_id, activity_id, text, created_by, created_at, updated_by, updated_at) VALUES (?,?,?,?,?,?,?,?)').bind(id(), row.company_id, rowId, text, userId, ts, userId, ts));
  const { search, ...logged } = row;
  st.push(auditStmt(db, name, rowId, name === 'companies' ? rowId : row.company_id, 'vytvoreno', userId, Object.fromEntries(Object.entries(logged).filter(([, v]) => v != null).map(([k, v]) => [k, [null, v]]))));
  if (name === 'tasks' && row.assignee_id !== userId) st.push(notifyStmt(db, { user_id: row.assignee_id, company_id: row.company_id, task_id: rowId, kind: 'ukol', text: `Nový úkol: ${row.title}` }));
  if (name === 'companies' && row.owner_id && row.owner_id !== userId) st.push(notifyStmt(db, { user_id: row.owner_id, company_id: rowId, kind: 'firma', text: `Přidělená firma: ${row.name}` }));
  try { await db.batch(st); } catch (e) { friendly(e); }
  if (name === 'monthly') await fromMonth(db, userId, row);
  if (name === 'companies' && row.status === 'zakaznik') await ensurePickup(db, rowId, userId).run();
  if (name === 'agreements') await generate(db, userId, { ...full });
  return rowId;
}

export async function update(db, userId, name, rowId, body) {
  const spec = ENTITIES[name], old = await db.prepare(`SELECT * FROM ${name} WHERE id=?`).bind(rowId).first();
  if (!old) throw new HttpError(404, 'Záznam neexistuje.');
  if (body.version != null && Number(body.version) !== old.version) throw new HttpError(409, 'Záznam mezitím změnil někdo jiný. Načtěte ho znovu a změnu zopakujte.');
  const row = { ...old };
  for (const [k, fs] of Object.entries(spec.fields)) {
    if (!isReal(fs) || fs.fixed || fs.createOnly || !(k in body)) continue;
    row[k] = clean(k, fs, body[k]);
    if (fs.required && row[k] == null) bad(`Vyplňte: ${fs.label}.`, { field: k });
  }
  rules(name, row);
  if (name === 'users') {
    await managerLoop(db, rowId, row.manager_id);
    if (old.active && !row.active) {
      const n = await db.prepare("SELECT (SELECT COUNT(*) FROM companies WHERE owner_id=?1 AND archived=0) + (SELECT COUNT(*) FROM tasks WHERE assignee_id=?1 AND status='otevreny') n").bind(rowId).first();
      if (n.n) throw new HttpError(409, 'Uživatel má ještě přidělené firmy nebo otevřené úkoly. Nejdřív je předejte.');
    }
  }
  // Ručně zvolený jiný segment už není původní odhad.
  if (name === 'companies' && row.segment_id !== old.segment_id && !('segment_guess' in body)) row.segment_guess = 0;
  // Jistota patří ke konkrétnímu odhadu, u nového čísla se zadává znovu.
  if (name === 'companies' && (row.size_month == null || (row.size_month !== old.size_month && !('size_certainty' in body)))) row.size_certainty = null;
  // Bod patří k původnímu jednání, po přepojení úkolu jinam by neplatil.
  if (name === 'tasks' && row.activity_id !== old.activity_id && !('point_id' in body)) row.point_id = null;
  if (name === 'tasks' && row.status !== old.status) row.done_at = row.status === 'otevreny' ? null : utc();
  if (name === 'contacts') await checkPreferred(db, row, body, rowId);
  const changed = Object.keys(row).filter((k) => row[k] !== old[k]);
  await checkRefs(db, spec, row, changed);
  const contacts = JUNCTION[name] && 'contacts' in body ? await contactIds(db, body.contacts, row.company_id) : null;
  const changes = Object.fromEntries(changed.filter((k) => k !== 'search').map((k) => [k, [old[k], row[k]]]));
  if (name === 'contacts') {
    row.search = await contactSearch(db, row, body, rowId);
    const was = await channelsText(db, rowId);
    for (const [k, fs] of Object.entries(spec.fields)) if (fs.channel && k in body) { const v = channel(k, body[k]).join(', '); if (v !== (was[k] ?? '')) changes[k] = [was[k] ?? null, v || null]; }
  }
  if (contacts) {
    const [table, col] = JUNCTION[name];
    const names = async (ids) => (await db.prepare('SELECT name FROM contacts WHERE id IN (SELECT value FROM json_each(?)) ORDER BY name').bind(JSON.stringify(ids)).all()).results.map((c) => c.name).join(', ') || null;
    const was = (await db.prepare(`SELECT contact_id FROM ${table} WHERE ${col}=?`).bind(rowId).all()).results.map((r) => r.contact_id);
    const [a, b] = [await names(was), await names(contacts)];
    if (a !== b) changes.contacts = [a, b];
  }
  if (!Object.keys(changes).length) return rowId;
  const cols = [...new Set([...changed, ...(name === 'contacts' ? ['search'] : [])])], set = cols.map((k) => `${k}=?`).concat('updated_by=?', 'updated_at=?', 'version=version+1').join(',');
  // Podmínka na verzi brání tichému přepsání při souběžné úpravě.
  const res = await db.prepare(`UPDATE ${name} SET ${set} WHERE id=? AND version=?`).bind(...cols.map((k) => row[k]), userId, utc(), rowId, old.version).run().catch(friendly);
  if (!res.meta.changes) throw new HttpError(409, 'Záznam mezitím změnil někdo jiný. Načtěte ho znovu a změnu zopakujte.');
  const st = [...childStmts(db, name, rowId, row, body, contacts), auditStmt(db, name, rowId, name === 'companies' ? rowId : row.company_id, 'upraveno', userId, changes)];
  if (name === 'tasks' && row.assignee_id !== old.assignee_id && row.assignee_id !== userId) st.push(notifyStmt(db, { user_id: row.assignee_id, company_id: row.company_id, task_id: rowId, kind: 'ukol', text: `Nový úkol: ${row.title}` }));
  await db.batch(st);
  if (name === 'companies' && row.status === 'zakaznik') await ensurePickup(db, rowId, userId).run();
  if (name === 'monthly' && ['target', 'actual', 'actual_date'].some((k) => changed.includes(k))) await fromMonth(db, userId, row);
  if (name === 'agreements') {
    // Nedotčené budoucí termíny se vytvoří znovu podle nové dohody; upravené zůstávají.
    await db.prepare(UNTOUCHED).bind(rowId, today()).run();
    await generate(db, userId, row);
  }
  return rowId;
}

export async function remove(db, userId, name, rowId) {
  const spec = ENTITIES[name];
  if (!spec.canDelete) throw new HttpError(405, 'Tento záznam nelze smazat.');
  const old = await db.prepare(`SELECT * FROM ${name} WHERE id=?`).bind(rowId).first();
  if (!old) throw new HttpError(404, 'Záznam neexistuje.');
  if (name === 'pickups' && (await db.prepare("SELECT 1 FROM companies c WHERE c.id=? AND c.status='zakaznik' AND (SELECT COUNT(*) FROM pickups p WHERE p.company_id=c.id)=1").bind(old.company_id).first())) bad('Zákazník musí mít aspoň jeden rozvrh svozu. Upravte ho, mazat nejde.');
  const { search, ...keep } = old, st = [];
  if (name === 'sites') st.push(db.prepare('UPDATE pickups SET site_id=NULL, version=version+1 WHERE site_id=?').bind(rowId)); // rozvrh zůstává i bez místa
  if (name === 'agreements') st.push(db.prepare(UNTOUCHED).bind(rowId, today()));
  st.push(db.prepare('DELETE FROM file_chunks WHERE file_id IN (SELECT id FROM files WHERE target=? AND target_id=?)').bind(name, rowId),
    db.prepare('DELETE FROM files WHERE target=? AND target_id=?').bind(name, rowId),
    db.prepare(`DELETE FROM ${name} WHERE id=?`).bind(rowId),
    auditStmt(db, name, rowId, old.company_id, 'smazano', userId, Object.fromEntries(Object.entries(keep).filter(([, v]) => v != null).map(([k, v]) => [k, [v, null]]))));
  try { await db.batch(st); } catch (e) { friendly(e); }
}

// Z dohody o pravidelných schůzkách vytvoří jednotlivé termíny na půl roku dopředu.
export async function generate(db, userId, a) {
  const until = addDays(today(), HORIZON);
  const st = [db.prepare('UPDATE agreements SET generated_until=? WHERE id=?').bind(until, a.id)];
  if (a.active !== 0) for (const day of occurrences(a.frequency, a.first_date, until)) {
    if (day < today()) continue;
    const aid = id(), ts = utc();
    st.push(db.prepare("INSERT OR IGNORE INTO activities (id, company_id, agreement_id, occurrence, type, status, lead_id, starts_at, place, topic, created_by, created_at, updated_by, updated_at) VALUES (?,?,?,?,?,'planovano',?,?,?,?,?,?,?,?)")
      .bind(aid, a.company_id, a.id, day, a.type, a.lead_id, `${day}T${a.time}`, a.place ?? null, a.topic, userId, ts, userId, ts),
    db.prepare('INSERT INTO activity_contacts SELECT ?1, contact_id FROM agreement_contacts WHERE agreement_id=?2 AND EXISTS (SELECT 1 FROM activities WHERE id=?1)').bind(aid, a.id));
  }
  await db.batch(st);
}
export async function topUp(db) {
  const { results } = await db.prepare('SELECT * FROM agreements WHERE active=1 AND generated_until < ? AND (last_date IS NULL OR last_date > generated_until) LIMIT 20').bind(addDays(today(), HORIZON - 30)).all();
  for (const a of results) await generate(db, a.created_by, a);
}
