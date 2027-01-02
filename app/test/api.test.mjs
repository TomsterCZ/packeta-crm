// Spustí skutečný lokální server s čistou databází a ověří pravidla ze zadání.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { weekly } from '../public/js/recurrence.js';
import { pbkdf2Sync } from 'node:crypto';
import { hashPassword } from '../src/password.js';
import { addDays, today, now } from '../src/lib.js';

const cwd = new URL('..', import.meta.url).pathname.replaceAll('%20', ' '), dir = mkdtempSync(join(tmpdir(), 'crm-test-')), port = 8797, bin = join(cwd, 'node_modules/.bin/wrangler');
const run = (...a) => execFileSync(bin, [...a, '--local', '--persist-to', dir], { cwd, stdio: 'pipe', env: { ...process.env, CI: '1' } });
let server, key;
const unlock = (password) => fetch(`http://127.0.0.1:${port}/api/unlock`, { method: 'POST', body: JSON.stringify({ password }) });
async function call(path, { me = 'novakova', body, method, raw } = {}) {
  const r = await fetch(`http://127.0.0.1:${port}/api/${path}`, { method: method ?? (body || raw ? 'POST' : 'GET'), headers: { 'x-user-id': me, 'x-vstup': key, ...(body && { 'content-type': 'application/json' }) }, body: raw ?? (body && JSON.stringify(body)) });
  return { status: r.status, res: r, data: r.headers.get('content-type')?.includes('json') ? await r.json() : null };
}
const ok = async (...a) => { const r = await call(...a); assert.ok(r.status < 300, `${a[0]} → ${r.status} ${JSON.stringify(r.data)}`); return r.data; };
let k = 0; const firm = async (o = {}, me) => (await ok('e/companies', { me, body: { ico: String(98000000 + ++k), name: 'Zkušební ' + k, status: 'jednani', owner_id: 'novakova', ...o } })).id;
const activity = (company_id, o = {}) => ok('e/activities', { body: { company_id, type: 'telefon', status: 'probehlo', starts_at: now(), topic: 'Test', lead_id: 'novakova', ...o } });

before(async () => {
  run('d1', 'migrations', 'apply', 'nice2meet-crm');
  execFileSync('node', ['scripts/seed.mjs'], { cwd }); run('d1', 'execute', 'nice2meet-crm', '--file', '.seed.sql');
  server = spawn(bin, ['dev', '--port', String(port), '--persist-to', dir, '--var', 'SITE_PASSWORD:tajné heslo', '--var', 'GATE_KEY:klic', '--var', 'DEFAULT_USER:kral'], { cwd, stdio: 'ignore', detached: true });
  for (let i = 0; i < 80; i++) { try { const r = await unlock('tajné heslo'); if (r.ok) { key = (await r.json()).key; return; } } catch {} await new Promise((r) => setTimeout(r, 500)); }
  throw new Error('Server se nespustil.');
}, { timeout: 120000 });
after(() => { try { process.kill(-server.pid); } catch {} rmSync(dir, { recursive: true, force: true }); });

test('všechny přehledy se načtou pro každou roli', async () => {
  for (const me of ['novakova', 'kral', 'dvorakova', 'dostalova', 'riha']) for (const p of ['meta', 'dashboard', 'companies', 'companies?group=prilezitosti&silent=30', 'activities', `activities?from=${today()}&to=${addDays(today(), 30)}`, 'tasks?status=vse', 'eshops', 'market', 'notifications', ...(me === 'riha' ? ['admin'] : []), ...(me === 'dvorakova' ? ['pricelist'] : []), 'companies?q=lipa']) await ok(p, { me });
});
test('IČO: druhá firma nevznikne a odkáže na existující (IV.5)', async () => {
  const id = await firm({ ico: '97000001' }), r = await call('e/companies', { body: { ico: '97000001', name: 'Jiný název', status: 'potencialni' } });
  assert.equal(r.status, 409); assert.equal(r.data.existing, id);
  assert.equal((await ok('ares/97000001')).existing.id, id);
  assert.equal((await call('e/companies', { body: { ico: '123', name: 'X', status: 'potencialni' } })).status, 400);
  for (const ico of ['IEABCDEF', 'I7235480', 'IE12']) assert.equal((await call('e/companies', { body: { ico, name: 'X', status: 'potencialni' } })).status, 400, ico);
  const abroad = await firm({ ico: 'ie 723000' }); assert.equal((await ok('companies/' + abroad)).company.ico, 'IE723000'); await ok('e/companies/' + abroad, { method: 'PATCH', body: { region: 'Irsko' } });
});
test('rozsah: obchodník své, vedoucí tým, ředitelka celou strukturu (III.1)', async () => {
  const own = async (me, s) => new Set((await ok('companies' + (s ? '?scope=' + s : ''), { me })).companies.map((c) => c.owner_id));
  assert.ok(!(await own('mala')).has('benes')); assert.deepEqual([...(await own('kral'))].sort(), ['novakova', 'svoboda', 'urban']);
  assert.ok((await own('dvorakova')).has('benes')); assert.deepEqual([...(await own('mala', 'vse'))], ['mala'], 'obchodník cizí firmy nezobrazí');
  const other = (await ok('companies?owner=benes', { me: 'kral' })).companies.length === 0 && (await ok('companies?scope=vse&owner=benes', { me: 'kral' })).companies[0];
  assert.equal((await call('companies/' + other.id, { me: 'mala' })).status, 403); assert.equal((await ok('companies?q=' + encodeURIComponent(other.name), { me: 'mala' })).companies.length, 0);
  assert.ok((await own('novakova')).has('svoboda'), 'zástup vidí firmy zastupovaného');
});
test('poslední kontakt: nezastižení a starší zápis ho neposunou', async () => {
  const id = await firm(), at = addDays(today(), -5) + 'T10:00';
  await activity(id, { starts_at: at }); await activity(id, { starts_at: now(), reached: false }); await activity(id, { starts_at: addDays(today(), -9) + 'T10:00' });
  assert.equal((await ok('companies?scope=vse&q=' + (await ok('companies/' + id)).company.ico)).companies[0].last_contact, at);
});
test('z bodu jednání vznikne úkol s dohledatelným původem (II.8)', async () => {
  const id = await firm(), a = await activity(id, { points_text: '- První bod\n- Druhý bod' }), c = await ok('companies/' + id);
  assert.deepEqual(c.points.map((p) => p.text), ['První bod', 'Druhý bod']);
  const t = await ok('e/tasks', { body: { company_id: id, activity_id: a.id, point_id: c.points[0].id, title: 'Splnit', kind: 'aktivita', assignee_id: 'novakova', due_date: addDays(today(), -1) } });
  assert.ok((await ok('notifications')).notifications.some((n) => n.task_id === t.id));
  await ok('e/tasks/' + t.id, { method: 'PATCH', body: { status: 'splneny', result: 'Hotovo' } });
  assert.ok(!(await ok('notifications')).notifications.some((n) => n.task_id === t.id), 'po splnění upomínka zmizí');
  assert.equal((await ok('companies/' + id)).tasks[0].point_id, c.points[0].id);
});
test('úkol: přepojení na jiné jednání, příloha a mazání osoby s historií', async () => {
  const id = await firm(), [a, b] = [await activity(id, { points_text: 'Bod' }), await activity(id)], foreign = await activity(await firm()), p = (await ok('companies/' + id)).points[0];
  const t = await ok('e/tasks', { body: { company_id: id, activity_id: a.id, point_id: p.id, title: 'Ú', kind: 'aktivita', assignee_id: 'novakova', due_date: today() } }), patch = (x) => call('e/tasks/' + t.id, { method: 'PATCH', body: x });
  assert.equal((await patch({ title: 'Ú2' })).status, 200); assert.equal((await ok('companies/' + id)).tasks[0].point_id, p.id, 'běžná úprava vazbu nemění');
  assert.equal((await patch({ activity_id: foreign.id })).status, 400); assert.equal((await patch({ activity_id: b.id })).status, 200);
  await ok(`files?target=tasks&id=${t.id}&name=podklad.txt`, { raw: new Uint8Array([1, 2]) });
  const x = (await ok('companies/' + id)).tasks[0]; assert.deepEqual([x.activity_id, x.point_id, x.files[0].name], [b.id, null, 'podklad.txt']);
  assert.equal((await ok('tasks?status=vse')).tasks.find((y) => y.id === t.id).files[0].name, 'podklad.txt');
  const [c, free] = [await ok('e/contacts', { body: { company_id: id, name: 'Účastník' } }), await ok('e/contacts', { body: { company_id: id, name: 'Omyl', telefon: '600' } })]; await activity(id, { contacts: [c.id] });
  assert.equal((await call('e/contacts/' + c.id, { method: 'DELETE' })).status, 409); assert.equal((await call('e/contacts/' + free.id, { method: 'DELETE' })).status, 200);
});
test('pravidelná schůzka vytvoří termíny a změna zachová upravené (IV.2)', async () => {
  const id = await firm(), first = addDays(today(), 3), g = await ok('e/agreements', { body: { company_id: id, lead_id: 'novakova', topic: 'Porada', type: 'video', frequency: weekly(first), first_date: first, time: '10:00' } });
  let a = (await ok('companies/' + id)).activities; assert.ok(a.length > 20 && a.every((x) => x.status === 'planovano'));
  const one = a.at(-1); assert.equal(one.starts_at, first + 'T10:00'); await ok('e/activities/' + one.id, { method: 'PATCH', body: { starts_at: first + 'T15:00' } });
  await ok('e/agreements/' + g.id, { method: 'PATCH', body: { time: '09:00' } });
  a = (await ok('companies/' + id)).activities; assert.equal(a.at(-1).starts_at, first + 'T15:00'); assert.equal(a.at(-2).starts_at.slice(11), '09:00'); assert.equal(new Set(a.map((x) => x.occurrence)).size, a.length);
  const linked = a.at(-4); await ok('e/tasks', { body: { company_id: id, activity_id: linked.id, title: 'Připravit', kind: 'jine', assignee_id: 'novakova', due_date: first } }); await ok('e/agreements/' + g.id, { method: 'PATCH', body: { frequency: 'FREQ=DAILY;INTERVAL=1' } });
  a = (await ok('companies/' + id)).activities; assert.ok(a.length > 170); assert.ok(a.some((x) => x.id === linked.id), 'termín s úkolem se při změně nesmaže'); assert.equal(new Set(a.map((x) => x.occurrence)).size, a.length);
  assert.equal((await call('e/agreements/' + g.id, { method: 'PATCH', body: { frequency: 'tyden' } })).status, 400);
});
test('předání převede otevřenou práci a zachová autory (II.9, IV.10)', async () => {
  const id = await firm(), a = await activity(id), task = (assignee_id, status) => ok('e/tasks', { me: 'riha', body: { company_id: id, title: 'Ú', kind: 'aktivita', assignee_id, due_date: today(), status } });
  const [open, done, other] = [await task('novakova'), await task('novakova', 'splneny'), await task('dostalova')], body = { company_ids: [id], to_id: 'urban', reason: 'Změna regionu' };
  const p = await ok('handover', { me: 'kral', body: { ...body, preview: true } }); assert.equal(p.companies[0].tasks, 1); assert.equal((await ok('companies/' + id)).company.owner_id, 'novakova');
  assert.equal((await call('handover', { body })).status, 403, 'obchodník firmy nepředává'); assert.equal((await call('handover', { me: 'kral', body: { ...body, reason: '' } })).status, 400);
  await ok('handover', { me: 'kral', body }); const c = await ok('companies/' + id, { me: 'kral' }), who = (x) => c.tasks.find((t) => t.id === x.id).assignee_id;
  assert.equal(c.company.owner_id, 'urban'); assert.deepEqual([who(open), who(done), who(other)], ['urban', 'novakova', 'dostalova']);
  assert.equal(c.activities.find((x) => x.id === a.id).lead_id, 'novakova'); assert.equal(c.handovers[0].from_id, 'novakova'); assert.ok(c.audit.some((x) => x.action === 'predano'));
});
test('košík: změna pořadí a ceny upozorní obchodníka s původní a novou hodnotou (IV.9)', async () => {
  const id = await firm(), e = await ok('e/eshops', { body: { company_id: id, name: 'Shop', countries: 'CZ' } });
  const obs = (d, offers, country = 'CZ') => ok('observations', { me: 'kral', body: { eshop_id: e.id, country, observed_at: addDays(today(), d) + 'T08:00', offers } }), my = { carrier: 'My', ours: true, price: 60 }, a = { carrier: 'A', price: '70,5' };
  assert.equal((await obs(-9, [my, a])).changes.length, 0); assert.equal((await obs(-8, [a, my], 'SK')).changes.length, 0, 'jiná země se neporovnává');
  assert.equal((await obs(-2, [{ ...a, price: 65 }, my])).changes.length, 2);
  assert.ok((await ok('notifications')).notifications.some((n) => n.kind === 'kosik' && n.text.includes('70,5 Kč → 65 Kč') && n.text.includes('1. → 2.')));
});
test('údaje po letech, podíl a povinný zdroj celkového počtu (III.2)', async () => {
  const id = await firm(), y = (o) => call('e/yearly', { body: { company_id: id, year: 2025, ...o } });
  assert.equal((await y({ total_parcels: 1000 })).data.field, 'total_source'); assert.equal((await y({ total_parcels: '10 000', total_source: 'odhad', our_parcels: 3500 })).status, 201); assert.equal((await y({})).status, 400);
  assert.equal((await y({ year: 2026, turnover: 5 })).status, 201); const c = await ok('companies/' + id); assert.equal(c.yearly.length, 2); assert.equal(c.yearly[1].share.value, 0.35);
});
test('balíky za měsíc: cíl, skutečnost a plnění k datu', async () => {
  const id = await firm({ size_month: '4 000' }), day = today(), month = day.slice(0, 7), one = async () => (await ok('companies?q=' + (await ok('companies/' + id)).company.ico)).companies[0];
  const prev = addDays(month + '-01', -1), put = (o) => call('e/monthly', { body: { company_id: id, ...o } });
  assert.equal((await put({ month: prev.slice(0, 7), target: 900, actual: 990 })).status, 201);
  let c = await one(); assert.equal(c.size_month, 4000); assert.equal(c.perf.target, 900, 'cíl se přenáší z minulého měsíce'); assert.equal(c.perf.value, null);
  assert.equal((await ok('companies/' + id)).monthly[0].perf.value, 1.1, 'uzavřený měsíc se měří proti celému cíli');
  const days = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate();
  assert.equal((await put({ month, target: days * 100, actual: 50, actual_date: month + '-01' })).status, 201); c = await one(); assert.equal(c.perf.value, 0.5);
  assert.equal((await put({ month, target: 1 })).status, 400); assert.equal((await put({ month: '2026-13', target: 1 })).status, 400); assert.equal((await put({ month: '2025-01' })).status, 400);
  assert.equal((await put({ month: '2025-02', actual: 5, actual_date: '2025-03-01' })).status, 400);
});
test('úkol jinému zadá jen manažer svým lidem', async () => {
  const id = await firm(), add = (me, assignee_id) => call('e/tasks', { me, body: { company_id: id, title: 'Ú', kind: 'jine', assignee_id, due_date: today() } });
  assert.deepEqual([(await add('novakova', 'svoboda')).status, (await add('novakova', 'kral')).status, (await add('novakova', 'novakova')).status, (await add('kral', 'vesela')).status, (await add('kral', 'kral')).status, (await add('dvorakova', 'vesela')).status], [403, 403, 201, 403, 201, 201]);
  const t = (await add('kral', 'novakova')).data.id, patch = (body) => call('e/tasks/' + t, { method: 'PATCH', body }); assert.ok(t);
  assert.equal((await patch({ assignee_id: 'svoboda' })).status, 403); assert.equal((await patch({ title: 'Upraveno', assignee_id: 'novakova' })).status, 200);
});

test('osoba má nejlepší spojení a telefony jsou po třech číslicích', async () => {
  const id = await firm(), p = await ok('e/contacts', { body: { company_id: id, name: 'Spojka', telefon: '777888999, +420601222333, 00421905123456, linka 12', email: 'a@b.cz', is_main: true } });
  const get = async () => (await ok('companies/' + id)).contacts[0], set = (body) => call('e/contacts/' + p.id, { method: 'PATCH', body });
  assert.equal((await get()).telefon, '777 888 999, +420 601 222 333, +421 905 123 456, linka 12');
  assert.equal((await set({ preferred: 'WhatsApp: +420 601 222 333' })).status, 200); assert.equal((await ok('companies?scope=vse')).companies.find((c) => c.id === id).contact.phone, '+420 601 222 333');
  assert.equal((await set({ preferred: 'Telefon: 111 222 333' })).status, 400);
  await set({ telefon: '777888999, 602 000 111, 00421905123456, linka 12' }); assert.equal((await get()).preferred, 'WhatsApp: 602 000 111');
  await set({ telefon: '777888999' }); assert.equal((await get()).preferred, null);
});

test('seznam a hledání ukazují kontakt s telefonem, seznam jde filtrovat podle osoby', async () => {
  const id = await firm(); await ok('e/contacts', { body: { company_id: id, name: 'Božena Testovací', telefon: '+420 601 222 333', is_main: true } });
  for (const q of ['bozena', '601 222', '601222333']) { const r = (await ok('companies?q=' + encodeURIComponent(q))).companies; assert.deepEqual(r.map((c) => c.id), [id], q); assert.equal(r[0].contact.phone, '+420 601 222 333'); }
  assert.equal((await ok('companies?q=bozena')).companies[0].contact.phone, '+420 601 222 333');
});
test('historie změn a ochrana proti tichému přepsání (III.8)', async () => {
  const id = await firm(), p = (b) => call('e/companies/' + id, { method: 'PATCH', me: 'kral', body: b });
  assert.equal((await p({ name: 'Nové', version: 1 })).status, 200); assert.equal((await p({ name: 'Další', version: 1 })).status, 409);
  const a = (await ok('companies/' + id)).audit[0]; assert.equal(a.user_id, 'kral'); assert.equal(a.changes.name[1], 'Nové');
});
test('záznam nejde navázat na jinou firmu', async () => {
  const [a, b] = [await firm(), await firm()], j = await activity(a), c = await ok('e/contacts', { body: { company_id: a, name: 'Jan Test', telefon: '+420 600 111 222, 600 333 444' } });
  assert.equal((await call('e/notes', { body: { company_id: b, activity_id: j.id, text: 'x' } })).status, 400);
  assert.equal((await call('e/activities', { body: { company_id: b, type: 'telefon', status: 'probehlo', starts_at: now(), topic: 'T', lead_id: 'novakova', contacts: [c.id] } })).status, 400);
  assert.ok((await ok('companies?q=' + encodeURIComponent('600 333 444'))).companies.some((x) => x.id === a));
});
test('soubor se vrátí beze změny a vždy jako stažení, velký se odmítne', async () => {
  const id = await firm(), bytes = crypto.getRandomValues(new Uint8Array(65536)), big = new Uint8Array(2_000_000).map((_, i) => bytes[i % 65536] ^ (i >> 16));
  const f = await ok(`files?target=companies&id=${id}&name=${encodeURIComponent('Smlouva č. 1.html')}`, { raw: big }), r = await call('files/' + f.id);
  assert.deepEqual(new Uint8Array(await r.res.arrayBuffer()), big); assert.match(r.res.headers.get('content-disposition'), /^attachment/);
  assert.equal((await call(`files?target=companies&id=${id}&name=x`, { raw: new Uint8Array(8 * 1024 * 1024 + 1) })).status, 413);
});
test('platnost dokumentů, smyčka nadřízených a neznámé adresy', async () => {
  const id = await firm(), doc = (o) => call('e/documents', { body: { company_id: id, kind: 'cenik', title: 'C', valid_from: '2027-01-01', ...o } });
  assert.equal((await doc({ valid_to: '2026-01-01' })).status, 400); assert.equal((await doc({ kind: 'akce' })).status, 400); assert.equal((await doc({ valid_from: '2027-02-30' })).status, 400); assert.equal((await doc()).status, 201);
  assert.equal((await call('e/users/dvorakova', { me: 'riha', method: 'PATCH', body: { manager_id: 'novakova' } })).status, 400); assert.equal((await call('e/users/mala', { me: 'riha', method: 'PATCH', body: { active: false } })).status, 409);
  assert.equal((await call('e/audit', { body: {} })).status, 404); assert.equal((await call('e/companies/' + id, { method: 'DELETE' })).status, 405);
});
test('server pustí čtení i zápis z nice2meet.you, z cizích webů ne', async () => {
  const f = (origin, o = {}) => fetch(`http://127.0.0.1:${port}/api/meta?as=kral`, { ...o, headers: { origin, 'x-vstup': key, ...o.headers } }), web = 'https://nice2meet.you';
  const r = await f(web); assert.equal(r.headers.get('access-control-allow-origin'), web); assert.equal((await r.json()).me, 'kral');
  const p = await f(web, { method: 'OPTIONS' }); assert.equal(p.status, 204); assert.match(p.headers.get('access-control-allow-headers'), /x-user-id, x-vstup/);
  assert.equal((await f('https://cizi.example')).headers.get('access-control-allow-origin'), null);
});

test('svoz má opakování a velikost auta', async () => {
  const id = await firm(), site = await ok('e/sites', { body: { company_id: id, name: 'Sklad', kind: Object.keys((await ok('meta')).enums.site_kind)[0], address: 'Brno' } }), body = { company_id: id, site_id: site.id, first_date: today(), frequency: 'FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE,FR', vehicle: 'dodavka' };
  await ok('e/pickups', { body }); const p = (await ok('companies/' + id)).pickups[0]; assert.equal(p.vehicle, 'dodavka'); assert.equal(p.frequency, body.frequency);
  assert.equal((await call('e/pickups', { body: { ...body, frequency: 'po–pá' } })).status, 400); assert.equal((await call('e/pickups', { body: { ...body, vehicle: 'raketa' } })).status, 400);
});

test('ceník mění a vidí jen CSO, u firmy je cena a zisk bez nákladů', async () => {
  for (const me of ['novakova', 'kral', 'riha']) { assert.equal((await call('pricelist', { me })).status, 403); assert.equal((await call('e/pricelist/share_1', { me, method: 'PATCH', body: { price: 1 } })).status, 403); }
  const cso = 'dvorakova', set = (k, body) => call('e/pricelist/' + k, { me: cso, method: 'PATCH', body }); assert.equal((await ok('meta', { me: cso })).cso, true); assert.equal((await ok('meta')).cso, false);
  assert.equal((await call('e/pricelist', { me: cso, body: { price: 1 } })).status, 405); assert.equal((await call('e/pricelist/share_1', { me: cso, method: 'DELETE' })).status, 405); assert.equal((await set('share_1', { price: -1 })).status, 400);
  assert.equal((await set('share_1', { price: '100,5', cost: 20 })).status, 200); assert.equal((await set('pickup', { cost: 5 })).status, 200); assert.equal((await set('point', { cost: 15 })).status, 200);
  const list = await ok('pricelist', { me: cso }); assert.equal(list.rows.length, 10); assert.equal(list.rows.find((r) => r.id === 'share_1').price, 100.5); assert.ok(list.audit.length >= 3); assert.ok(!(await ok('admin', { me: 'riha' })).audit.some((a) => a.entity === 'pricelist'));
  assert.equal((await set('pickup', { capacity: 0 })).status, 400); assert.equal((await set('pickup', { capacity: 400 })).status, 200);
  const id = await firm({ discount: 0, share_1: 100, ours_month: 10 }), d = await ok('companies/' + id); assert.deepEqual([d.gain.profit, d.gain.total, d.gain.price], [55, 550, 100.5]); assert.doesNotMatch(JSON.stringify(d.gain), /cost|naklad/);
  const c = (await ok('companies?q=' + d.company.ico)).companies[0]; assert.equal(c.gain.total, 550); await ok('e/pickups', { body: { company_id: id, first_date: today(), frequency: 'FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE,FR' } }); assert.equal((await ok('companies/' + id)).gain.profit.toFixed(4), '59.2000'); assert.equal((await ok('companies?q=' + d.company.ico)).companies[0].gain.profit.toFixed(4), '59.2000'); assert.equal((await call('e/companies/' + id, { method: 'PATCH', body: { share_1: 101 } })).status, 400);
});

test('preferovaný kontakt je u firmy jen jeden', async () => {
  const id = await firm(), add = (name) => ok('e/contacts', { body: { company_id: id, name, is_main: true } }), a = await add('První'), b = await add('Druhá'), main = async () => (await ok('companies/' + id)).contacts.filter((c) => c.is_main).map((c) => c.id);
  assert.deepEqual(await main(), [b.id]); await ok('e/contacts/' + a.id, { method: 'PATCH', body: { is_main: true } }); assert.deepEqual(await main(), [a.id]); assert.equal((await ok('companies/' + id)).contacts[0].id, a.id, 'hlavní je první');
  const other = await firm(), x = await ok('e/contacts', { body: { company_id: other, name: 'Žofie' } }); await ok('e/contacts', { body: { company_id: other, name: 'Adam' } }); assert.deepEqual((await ok('companies/' + other)).contacts.map((c) => [c.id === x.id, c.is_main]), [[true, 1], [false, 0]], 'první osoba je hlavní sama');
});

test('seznam úkolů: hledání bez diakritiky, termín a zadavatel', async () => {
  const id = await firm(), add = (o) => ok('e/tasks', { body: { company_id: id, kind: 'jine', assignee_id: 'novakova', ...o } }), a = await add({ title: 'Žluťoučký kůň', due_date: addDays(today(), -2) }), b = await add({ title: 'Něco jiného', due_date: addDays(today(), 3) });
  const list = async (q) => (await ok('tasks?' + q)).tasks.filter((t) => t.company_id === id).map((t) => t.id);
  assert.deepEqual(await list('q=zlutoucky'), [a.id]); assert.deepEqual(await list('q=' + (await ok('companies/' + id)).company.ico), [a.id, b.id]); assert.deepEqual(await list('due=po'), [a.id]); assert.deepEqual(await list('due=tyden'), [b.id]); assert.deepEqual(await list('by=kral'), []); assert.equal((await list('by=novakova')).length, 2);
});

test('segmenty: podle našich zásilek, ručně jen když nic nevozíme, rozsahy vždy úplné', async () => {
  const seg = async (id) => (await ok('companies/' + id)).company.segment, set = (segments, me = 'riha', before) => call('segments', { me, body: { segments, before } });
  const month = today().slice(0, 7), ours = async (target, id) => { id ??= await firm(); await ok('e/monthly', { body: { company_id: id, month, target } }); return id; }, row = async (id) => (await ok('companies/' + id)).monthly[0].id;
  for (const [size_month, want] of [[1, 'mikro'], [299, 'mikro'], [300, 'mala'], [999, 'mala'], [1000, 'stredni'], [9999, 'stredni'], [10000, 'velka'], [99999, 'velka'], [100000, 'nejvetsi']]) assert.equal(await seg(await ours(size_month)), want, String(size_month)); assert.equal(await seg(await firm({ size_month: 500000 })), null);
  const half = await firm(); await ok('e/monthly', { body: { company_id: half, month, actual: 600, actual_date: month + '-01' } }); assert.equal(await seg(half), 'velka'); /* rozjetý měsíc se přepočte na celý */
  const id = await firm(), patch = (body) => call('e/companies/' + id, { method: 'PATCH', body }); assert.equal(await seg(id), null);
  assert.equal((await patch({ segment_id: 'velka' })).status, 200); assert.equal(await seg(id), 'velka'); assert.equal((await patch({ segment_id: 'neni' })).status, 400);
  const guess = async () => (await ok('companies?segment=velka')).companies.find((c) => c.id === id)?.segment_guess;
  await patch({ segment_guess: true }); assert.equal(await guess(), 1); await patch({ segment_id: 'mala' }); await patch({ segment_id: 'velka' }); assert.equal(await guess(), 0); await patch({ segment_id: 'velka', segment_guess: true }); await ours(20000, id); assert.equal(await guess(), 0); await call('e/monthly/' + (await row(id)), { method: 'DELETE' }); await patch({ segment_guess: false, ours_month: null });
  const list = async (s) => (await ok('companies?segment=' + s)).companies.map((c) => c.id); assert.ok((await list('velka')).includes(id)); assert.ok(!(await list('nevime')).includes(id));
  await ours(500, id); assert.equal(await seg(id), 'mala'); await call('e/monthly/' + (await row(id)), { method: 'DELETE' }); assert.equal(await seg(id), 'mala'); await patch({ ours_month: null }); assert.equal(await seg(id), 'velka');
  const all = (await ok('meta')).segments, cut = all.filter((s) => s.id !== 'velka');
  for (const me of ['novakova', 'kral', 'dvorakova']) assert.equal((await set(all, me)).status, 403);
  for (const bad of [[], [{ name: 'A', min: 5 }], [{ name: 'A', min: 0 }, { name: 'B', min: 0 }], [{ name: 'A', min: 0 }, { name: 'B', min: 50 }, { name: 'C', min: 20 }], [{ name: 'A', min: 0 }, { name: 'a', min: 5 }], [{ name: '', min: 0 }], [{ name: 'A', min: 0 }, { name: 'B', min: '' }]]) assert.equal((await set(bad)).status, 400, JSON.stringify(bad));
  assert.equal((await set(cut, 'riha', cut)).status, 409); assert.equal((await set(cut, 'riha', all)).status, 200); assert.equal(await seg(id), null);
  assert.equal((await set([...cut.map((s) => ({ ...s, min: s.id === 'mala' ? '1 200' : s.min === 1000 ? 2000 : s.min })), { name: 'Obří', min: 500000 }])).status, 200);
  assert.deepEqual((await ok('meta')).segments.map((s) => s.min), [0, 1200, 2000, 100000, 500000]); await set(all); assert.equal((await ok('market', { me: 'riha' })).segment.reduce((n, s) => n + s.count, 0), (await ok('market', { me: 'riha' })).all.count);
});

test('Správa: správce všechny, vedoucí jen své lidi a jejich podřízené', async () => {
  const users = (await ok('meta')).users, post = (me, body) => call('e/users', { me, body }), patch = (me, id, body) => call('e/users/' + id, { me, method: 'PATCH', body }), boss = (id) => users.find((u) => u.id === id).manager_id;
  assert.equal(boss('novakova'), 'kral'); assert.equal(boss('kral'), 'dvorakova'); const other = users.find((u) => u.role === 'obchodnik' && u.manager_id !== 'kral').id;
  // obchodník nic
  assert.equal((await call('admin', { me: 'novakova' })).status, 403); assert.equal((await post('novakova', { name: 'X', role: 'obchodnik', manager_id: 'novakova' })).status, 403); assert.equal((await ok('meta', { me: 'novakova' })).manages, false);
  // vedoucí svého člověka ano, cizího, sebe ani nadřízeného ne
  assert.equal((await patch('kral', 'novakova', { phone: '1' })).status, 200);
  for (const id of [other, 'dvorakova', 'dostalova', 'kral', 'riha']) assert.equal((await patch('kral', id, { phone: '1' })).status, 403, id);
  assert.equal((await patch('kral', 'novakova', { manager_id: 'dvorakova' })).status, 403); assert.equal((await patch('kral', 'novakova', { manager_id: null })).status, 403);
  for (const role of ['vedeni', 'spravce']) { assert.equal((await patch('kral', 'novakova', { role })).status, 403); assert.equal((await post('kral', { name: 'X', role, manager_id: 'kral' })).status, 403); }
  // vedení i podřízené svých podřízených
  assert.equal((await patch('dvorakova', 'novakova', { phone: '2' })).status, 200); assert.equal((await patch('dvorakova', other, { phone: '2' })).status, 200); assert.equal((await post('dvorakova', { name: 'X', role: 'spravce', manager_id: 'dvorakova' })).status, 403);
  // nový člověk jen do vlastního týmu, zástup jen pro své
  assert.equal((await post('kral', { name: 'Nový', role: 'obchodnik' })).status, 403); assert.equal((await post('kral', { name: 'Nový', role: 'obchodnik', manager_id: 'dvorakova' })).status, 403); assert.equal((await post('kral', { name: 'Nový', role: 'obchodnik', manager_id: 'kral' })).status, 201);
  const cover = (me, user_id) => call('e/covers', { me, body: { user_id, cover_id: 'kral', date_from: '2020-01-01', date_to: '2020-01-02' } });
  assert.equal((await cover('kral', other)).status, 403); const c = await cover('kral', 'novakova'); assert.equal(c.status, 201); assert.equal((await call('e/covers/' + c.data.id, { me: 'vesela', method: 'DELETE' })).status, 403); assert.equal((await call('e/covers/' + c.data.id, { me: 'kral', method: 'DELETE' })).status, 200);
  // přehled správy ukazuje vedoucímu jen jeho lidi
  const load = (await ok('admin', { me: 'kral' })).load.map((l) => l.owner_id); assert.ok(load.includes('novakova') && !load.includes(other) && !load.includes(null));
  assert.equal((await ok('meta', { me: 'kral' })).admin, false); assert.equal((await ok('meta', { me: 'riha' })).admin, true);
});

test('interakce: hledání, období, obchodník a kontakt', async () => {
  const id = await firm({ name: 'Žlutá interakce s.r.o.' }), c = await ok('e/contacts', { body: { company_id: id, name: 'Šárka Účastná', telefon: '600 111 333' } }), old = await activity(id, { topic: 'Dávný hovor', starts_at: addDays(today(), -60) + 'T10:00' }), a = await activity(id, { topic: 'Čerstvý hovor', starts_at: addDays(today(), -3) + 'T10:00', contacts: [c.id] });
  await ok('e/tasks', { body: { company_id: id, activity_id: a.id, title: 'Ú', kind: 'jine', assignee_id: 'novakova', due_date: today() } });
  const get = async (o, me) => (await ok('activities?' + new URLSearchParams(o), { me })).activities.map((x) => x.id), both = [a.id, old.id];
  assert.deepEqual(await get({ q: 'zluta' }), both); assert.deepEqual(await get({ q: 'zluta cerstvy' }), [a.id]); assert.deepEqual(await get({ q: 'sarka 600111333', kdy: 'minulych30' }), [a.id]); assert.deepEqual(await get({ q: 'zluta', kdy: 'tyden' }), []); assert.deepEqual(await get({ q: 'zluta', status: 'bezzapisu' }), []);
  assert.deepEqual(await get({ q: 'zluta', owner: 'novakova' }, 'riha'), both); assert.deepEqual(await get({ q: 'zluta', owner: 'kral' }, 'riha'), []);
  const x = (await ok('activities?q=cerstvy')).activities[0]; assert.deepEqual([x.contact.name, x.open_tasks, x.company_status], ['Šárka Účastná', 1, 'jednani']);
});

test('hesla: jen pro lidi pod sebou, ukládá se otisk a nikde se nevrací', async () => {
  const set = (me, id, password) => call('password/' + id, { me, body: { password } }), good = 'dlouhe-heslo-1', other = (await ok('meta', { me: 'riha' })).users.find((u) => u.role === 'obchodnik' && u.manager_id !== 'kral').id;
  for (const id of ['novakova', other, 'kral']) assert.equal((await set('novakova', id, good)).status, 403); for (const id of [other, 'kral', 'dvorakova', 'riha']) assert.equal((await set('kral', id, good)).status, 403, id);
  assert.equal((await set('kral', 'novakova', 'kratke')).status, 400); assert.equal((await set('kral', 'novakova', 123)).status, 400); assert.equal((await set('kral', 'novakova', good)).status, 200); assert.equal((await set('dvorakova', 'novakova', good)).status, 200); assert.equal((await set('riha', 'neni', good)).status, 404); assert.equal((await set('riha', 'dvorakova', good)).status, 200);
  const a = await ok('admin', { me: 'kral' }), all = JSON.stringify([a, await ok('admin', { me: 'riha' }), await ok('meta', { me: 'riha' })]); assert.deepEqual(a.passwords.map((x) => x.user_id), ['novakova']); assert.ok(!all.includes(good) && !all.includes('"hash"') && !all.includes('"salt"')); assert.ok(a.audit.some((x) => x.changes.heslo && x.entity_id === 'novakova'));
  // otisk odpovídá běžnému PBKDF2 a pro stejné heslo je pokaždé jiný
  const x = await hashPassword('Žluťoučký kůň'), y = await hashPassword('Žluťoučký kůň'); assert.notEqual(x.hash, y.hash); assert.equal(x.hash, pbkdf2Sync('Žluťoučký kůň', Buffer.from(x.salt, 'hex'), x.iterations, 32, 'sha256').toString('hex'));
  // e-mail a telefon kolegy vidí jen jeho nadřízení
  await ok('e/users/novakova', { me: 'kral', method: 'PATCH', body: { email: 'n@example.com' } }); const mail = async (me) => (await ok('meta', { me })).users.find((u) => u.id === 'novakova').email; assert.equal(await mail('kral'), 'n@example.com'); assert.equal(await mail('novakova'), 'n@example.com'); assert.equal(await mail(other), undefined);
});

test('přepis řeči odmítne prázdnou a příliš dlouhou nahrávku', async () => {
  for (const audio of [undefined, '', 'ahoj světe', 'A'.repeat(4e6 + 4)]) assert.equal((await call('voice', { body: { audio } })).status, 400);
});

test('odhad celé firmy má jistotu 30, 60, 90 nebo 100 %, nové číslo ji vynuluje', async () => {
  const id = await firm({ size_month: 4000, size_certainty: '60' }), get = async () => (await ok('companies/' + id)).company, patch = (body) => call('e/companies/' + id, { method: 'PATCH', body }); assert.equal((await get()).size_certainty, '60');
  assert.equal((await patch({ size_certainty: '45' })).status, 400); assert.equal((await patch({ size_month: 5000 })).status, 200); assert.equal((await get()).size_certainty, null);
  assert.equal((await patch({ size_month: 6000, size_certainty: '100' })).status, 200); assert.equal((await get()).size_certainty, '100'); await patch({ size_month: null }); assert.equal((await get()).size_certainty, null);
});

test('smlouvy: stav krytí, chybějící soubor a jen vlastní firmy obchodníka', async () => {
  const id = await firm({ status: 'zakaznik' }), lead = await firm(), row = async (me) => (await ok('contracts', { me })).rows.find((r) => r.id === id); assert.equal((await row()).state, 'chybi'); assert.ok(!(await ok('contracts')).rows.some((r) => r.id === lead));
  const d = await ok('e/documents', { body: { company_id: id, kind: 'smlouva', title: 'S', valid_from: addDays(today(), -300), valid_to: addDays(today(), 20) } }); let r = await row(); assert.deepEqual([r.state, r.days, r.current, r.docs[0].files.length], ['konci', 20, d.id, 0]);
  await ok('e/documents', { body: { company_id: id, kind: 'cenik', title: 'C', valid_from: addDays(today(), 21) } }); assert.equal((await row()).state, 'konci'); await ok('e/documents', { body: { company_id: id, kind: 'smlouva', title: 'S2', valid_from: addDays(today(), 21), valid_to: addDays(today(), 400) } }); assert.equal((await row()).state, 'plati');
  const put = async (name, body) => { const f = await (await fetch(`http://127.0.0.1:${port}/api/files?target=documents&id=${d.id}&name=${name}`, { method: 'POST', headers: { 'x-user-id': 'novakova', 'x-vstup': key }, body })).json(); return (await fetch(`http://127.0.0.1:${port}/api/files/${f.id}?nahled=1&klic=${(await ok('meta')).fileKey}`)).headers; };
  assert.equal((await put('a.pdf', '%PDF-1.4 x')).get('content-type'), 'application/pdf'); assert.match((await put('b.pdf', '<script>1</script>')).get('content-disposition'), /^attachment/); assert.equal((await row()).docs[0].files.length, 2);
});

test('doplnění údajů: obecná linka není osoba, počty sedí se seznamem', async () => {
  const id = await firm({ status: 'zakaznik' }), list = async (k) => (await ok('companies?chybi=' + k)).companies.map((c) => c.id); await ok('e/contacts', { body: { company_id: id, name: 'Zákaznická linka', telefon: '600111222' } });
  for (const k of ['osoba', 'krok', 'odhad', 'cil', 'fakt']) assert.ok((await list(k)).includes(id), k);
  await ok('e/contacts', { body: { company_id: id, name: 'Jan Novák' } }); assert.ok(!(await list('osoba')).includes(id));
  const d = await ok('dashboard'); for (const g of d.gaps) assert.equal(g.all - g.done, (await list(g.key)).length, g.key);
  assert.equal(d.statuses.reduce((n, x) => n + x.count, 0), (await ok('companies')).companies.length); const boss = await ok('dashboard', { me: 'riha' }); assert.equal(boss.statuses.reduce((n, x) => n + x.count, 0), (await ok('companies?scope=vse', { me: 'riha' })).companies.length);
  await firm({ region: 'Zkušební kraj', status: 'jednani' }); const f = await ok('dashboard?' + new URLSearchParams({ region: 'Zkušební kraj' })); assert.deepEqual(f.statuses.filter((x) => x.count).map((x) => [x.key, x.count]), [['jednani', 1]]); assert.deepEqual([f.tasks.length, f.meetings.length, f.silent.length], [0, 0, 1]);
});

test('přehled po lidech: jen pro nadřízené a součet lidí sedí s týmem', async () => {
  assert.equal((await ok('dashboard')).people, null); const sum = (rows, f) => rows.reduce((n, x) => n + f(x), 0);
  for (const me of ['kral', 'riha']) for (const f of ['', '?status=zakaznik']) { const d = await ok('dashboard' + f, { me }), P = d.people, late = d.tasks.filter((t) => t.due_date < d.today).length; assert.ok(P.length > 1, me);
    d.statuses.forEach((s, i) => assert.equal(sum(P, (x) => x.statuses[i].count), s.count, s.key)); d.gaps.forEach((g, i) => assert.deepEqual([sum(P, (x) => x.gaps[i].done), sum(P, (x) => x.gaps[i].all)], [g.done, g.all], g.key));
    assert.deepEqual([sum(P, (x) => x.month.actual), sum(P, (x) => x.month.target)], [d.month.actual, d.month.target]);
    assert.deepEqual(['late', 'next', 'meetings', 'unrecorded', 'silent'].map((k) => sum(P, (x) => x.work[k])), [late, d.tasks.length - late, d.meetings.length, d.unrecorded.length, d.silent.length]);
    const x = P.find((y) => y.id && y.companies), one = await ok(`dashboard?owner=${x.id}${f.replace('?', '&')}`, { me }); assert.equal(one.people, null); assert.deepEqual([one.gaps, one.month, one.tasks.length, one.meetings.length], [x.gaps, x.month, x.work.late + x.work.next, x.work.meetings]); }
});

test('asistent odmítne prázdný a příliš dlouhý text', async () => {
  for (const text of [undefined, '  ', 'a'.repeat(2001)]) assert.equal((await call('assistant', { body: { text } })).status, 400);
});

test('každá stránka se vykreslí pro každou roli', async () => {
  const real = globalThis.fetch; let V, U;
  Object.assign(globalThis, { localStorage: { getItem: () => null }, location: { hostname: 'localhost' }, document: { addEventListener() {}, cookie: 'jine=1; crm-vstup=' + key } });
  globalThis.fetch = (u, o) => real(String(u).startsWith('/') ? `http://127.0.0.1:${port}${u}` : u, o);
  try {
    [V, U] = [await import('../public/js/views.js'), await import('../public/js/ui.js')];
    const id = await firm(), c = await ok('e/contacts', { body: { company_id: id, name: 'Účastník', telefon: '600111222, 600333444', email: 'u@firma.example' } }); await ok('e/contacts/' + c.id, { method: 'PATCH', body: { preferred: 'WhatsApp: 600 333 444' } });
    const a = await activity(id, { contacts: [c.id], points_text: 'Bod' }), first = addDays(today(), 3); await ok('e/tasks', { body: { company_id: id, activity_id: a.id, title: 'Ú', kind: 'aktivita', assignee_id: 'novakova', due_date: today() } });
    await ok('e/agreements', { body: { company_id: id, lead_id: 'novakova', topic: 'Porada', type: 'video', frequency: weekly(first), first_date: first, time: '10:00' } });
    const plan = (await ok('companies/' + id)).activities.find((x) => x.status === 'planovano'), rich = (await ok('companies?scope=vse&status=zakaznik', { me: 'riha' })).companies[0].id;
    for (const me of ['novakova', 'kral', 'riha']) {
      U.S.me = me; U.S.meta = await U.api('meta');
      const pages = [['den', {}], ...['doplneni', 'struktura', 'mesic', 'prace'].flatMap((v) => [['tym', {}, v], ['tym', { rad: 'nejlepsi', co: 'late', status: 'zakaznik' }, v]]), ['firmy', {}], ['prilezitosti', {}], ['kalendar', {}], ['jednani', {}], ['jednani', { status: 'planovano' }], ['jednani', { status: 'bezzapisu', kdy: 'tyden', q: 'x' }], ['jednani', { kdy: 'minulych30', owner: 'novakova' }], ['jednani', {}, a.id], ['jednani', {}, plan.id], ['ukoly', {}], ['smlouvy', {}], ['smlouvy', { stav: 'plati' }], ['kosiky', {}], ['trh', {}], ...(me === 'novakova' ? [] : [['sprava', {}]])];
      for (const firma of me === 'riha' ? [id, rich] : [id]) for (const tab of ['', 'objem', 'kvalita', 'interakce', 'dokumenty', 'mista', 'eshopy', 'poznamky', 'historie']) pages.push(['firma', {}, firma, tab]);
      for (const [name, ...args] of pages) { const html = String(await V[name](...args).catch((e) => assert.fail(`${me} ${name} ${args.slice(1)}: ${e.stack}`))); assert.ok(html.length > 50); assert.doesNotMatch(html, /undefined|NaN|\[object/, `${me} ${name} ${args.slice(1)}`); }
      assert.ok(String(V.firmyPdf(V.store.companies)).length > 50);
    }
  } finally { globalThis.fetch = real; for (const k of ['localStorage', 'location', 'document']) delete globalThis[k]; }
});

test('asistent se učí přezdívky jen u svých firem a skutečný název nepřeučí', async () => {
  const a = await firm({ name: 'Zelená Želva s.r.o.' }), b = await firm({ name: 'Modrý Mamut s.r.o.' }), other = await firm({ name: 'Cizí Cibule', owner_id: 'riha' }, 'riha'), learn = (said, company) => call('aliases', { body: { said, company } });
  assert.equal((await learn('pancíř', a)).data.learned, true); assert.equal((await learn('Pancíř', b)).data.learned, true);
  for (const said of ['Zelená Želva', 'firma', '', null]) assert.equal((await learn(said, b)).data.learned, false, String(said)); assert.equal((await learn('cibulka', other)).status, 404);
});

test('odpovědi asistenta sedí se stránkami a nepřekročí práva', async () => {
  const { acrossFirms, aboutFirm } = await import('../src/answers.js'), segments = (await ok('meta')).segments;
  for (const me of ['novakova', 'kral', 'riha']) { const users = (await ok('meta', { me })).users, get = (p) => (q) => ok(`${p}?${q}`, { me }), load = { tasks: get('tasks'), activities: get('activities'), contracts: get('contracts'), companies: get('companies') };
    const c = (await ok('companies', { me })).companies, all = await acrossFirms({ what: 'firmy' }, load, users, segments); assert.match(all.title, new RegExp(`^${c.length}\\D`)); assert.equal(all.rows.length + all.more, c.length);
    const t = (await ok('tasks', { me })).tasks, r = await acrossFirms({ what: 'ukoly', late: true }, load, users, segments); assert.equal(r.rows.length + r.more, t.filter((x) => x.due_date < today()).length);
    for (const what of ['schuzky', 'interakce', 'smlouvy', 'bez_kontaktu', 'plneni']) { const x = await acrossFirms({ what, from: null, to: null }, load, users, segments); assert.ok(x.title && !/undefined|null|NaN/.test([x.title, x.foot ?? '', ...x.rows.map((r) => r.v + r.firm.name)].join()), what); }
    for (const what of ['souhrn', 'kontakt', 'smlouva', 'zasilky', 'kosik', 'ukoly', 'schuzky', 'interakce']) assert.ok(!/undefined|NaN|"null/.test(JSON.stringify(aboutFirm({ what }, await ok('companies/' + c[0].id, { me }), users))), what); }
});

test('seznam firem nese poslední proběhlou interakci', async () => {
  const id = await firm(), p = await ok('e/contacts', { body: { company_id: id, name: 'Pan Poslední' } }), row = async () => (await ok('companies')).companies.find((c) => c.id === id); assert.equal((await row()).recent, null);
  await activity(id, { starts_at: addDays(today(), -9) + 'T10:00', topic: 'Starší' }); const a = await activity(id, { starts_at: addDays(today(), -2) + 'T10:00', topic: 'Novější', outcome: 'Domluveno', contacts: [p.id] }); await activity(id, { starts_at: addDays(today(), 3) + 'T10:00', topic: 'Budoucí', status: 'planovano' });
  const c = await row(); assert.deepEqual([c.recent.id, c.recent.topic, c.recent.outcome, c.recent.people, c.recent.starts_at], [a.id, 'Novější', 'Domluveno', 'Pan Poslední', c.last_contact]);
});

test('sleva: jen 0 až 100 %, v seznamu i na Přehledu a součet lidí sedí s týmem', async () => {
  const id = await firm({ status: 'zakaznik' }), patch = (discount) => call('e/companies/' + id, { method: 'PATCH', body: { discount } }); for (const bad of [-1, 101, 'abc']) assert.equal((await patch(bad)).status, 400, String(bad));
  assert.equal((await patch('32,5')).status, 200); assert.equal((await ok('companies')).companies.find((c) => c.id === id).discount, 32.5);
  const d = await ok('dashboard', { me: 'riha' }); assert.ok(d.discounts.rows.some((r) => r.id === id)); assert.equal(d.people.reduce((n, x) => n + x.discounts.rows.length, 0), d.discounts.rows.length); assert.ok(d.discounts.average > 0 && d.discounts.average <= 60);
});

test('bez hesla server nevydá nic, klíč k souborům otevře jen soubory a pokusy jsou omezené', async () => {
  const get = (path, headers = {}, o = {}) => fetch(`http://127.0.0.1:${port}/api/${path}`, { headers, ...o }), id = await firm();
  for (const p of ['meta', 'companies', 'companies/' + id, 'dashboard', 'files/x', 'neznama']) assert.equal((await get(p)).status, 401, p);
  assert.equal((await get('e/companies/' + id, { 'x-user-id': 'riha' }, { method: 'PATCH', body: '{"name":"X"}' })).status, 401); assert.equal((await get('meta', { 'x-vstup': 'spatny' })).status, 401);
  const meta = await (await get('meta', { 'x-vstup': key })).json(); assert.equal(meta.me, 'kral');
  assert.equal((await get('files/x?klic=' + meta.fileKey)).status, 404); assert.equal((await get('files/x?klic=spatny')).status, 401); assert.equal((await get('companies?klic=' + meta.fileKey)).status, 401); assert.equal((await get('meta', { 'x-vstup': meta.fileKey })).status, 401);
  assert.equal((await unlock('')).status, 403); const s = []; for (let i = 0; i < 14; i++) s.push((await unlock('špatné')).status); assert.equal(s[0], 403); assert.equal(s.at(-1), 429);
});

test('naše zásilky/m: určují segment, do měsíce nic nezapíšou a přepíšou je až čísla posledního měsíce', async () => {
  const seg = (min) => segs.find((s) => s.min === min).id, segs = (await ok('meta')).segments, id = await firm(), get = () => ok('companies/' + id), patch = (body) => ok('e/companies/' + id, { method: 'PATCH', body }), month = today().slice(0, 7), prev = addDays(month + '-01', -1).slice(0, 7), next = addDays(month + '-28', 5).slice(0, 7);
  await patch({ segment_id: seg(10000) }); let d = await get(); assert.deepEqual([d.company.segment, d.company.ours, d.monthly.length], [seg(10000), null, 0]);
  await patch({ ours_month: '5 000', size_month: 10000 }); d = await get(); assert.deepEqual([d.company.segment, d.company.ours, d.monthly.length, d.perf.actual, d.perf.target, d.market.value], [seg(1000), 5000, 0, null, null, 0.5]);
  await ok('e/monthly', { body: { company_id: id, month: prev, target: 700, actual: 650 } }); assert.equal((await get()).company.ours, 650);
  await patch({ ours_month: 5000 }); const m = await ok('e/monthly', { body: { company_id: id, month, target: 20000 } }); d = await get(); assert.deepEqual([d.company.ours, d.company.segment], [20000, seg(10000)]); assert.deepEqual(d.audit.find((a) => a.entity === 'companies').changes.ours_month, [5000, 20000]);
  await ok('e/monthly/' + m.id, { method: 'PATCH', body: { actual: 10, actual_date: month + '-01' } }); const n = (await get()).company.ours; assert.ok(n >= 280 && n <= 310);
  await patch({ ours_month: 4000 }); await ok('e/monthly/' + m.id, { method: 'PATCH', body: { note: 'jen poznámka' } }); await ok('e/monthly', { body: { company_id: id, month: next, target: 99 } }); await ok('e/monthly/' + (await get()).monthly.find((x) => x.month === prev).id, { method: 'PATCH', body: { actual: 1 } }); assert.equal((await get()).company.ours, 4000);
});

test('přehled hlásí smlouvu po platnosti, dokud nemá navazující', async () => {
  const id = await firm({ status: 'zakaznik' }), other = await firm({ status: 'jednani' }), doc = (company_id, valid_from, valid_to) => ok('e/documents', { body: { company_id, kind: 'smlouva', title: 'Rámcová smlouva', valid_from, valid_to } }), mine = async (q = '', o) => (await ok('dashboard' + q, o)).expired.filter((x) => [id, other].includes(x.id));
  assert.equal((await mine()).length, 0, 'bez smlouvy není co prodlužovat'); await doc(id, addDays(today(), -400), addDays(today(), -36)); await doc(other, addDays(today(), -400), addDays(today(), -36));
  const [x, ...rest] = await mine(); assert.equal(rest.length, 0, 'jen zákazníci'); assert.deepEqual([x.id, x.end, x.days, x.docs.length], [id, addDays(today(), -36), -36, 1]); assert.equal((await mine('', { me: 'riha' })).length, 1); assert.equal((await mine('?status=jednani')).length, 0, 'řídí se filtrem');
  const days = (await ok('dashboard', { me: 'riha' })).expired.map((r) => r.days); assert.deepEqual(days, [...days].sort((a, b) => a - b));
  await doc(id, today(), addDays(today(), 364)); assert.equal((await mine()).length, 0, 'navazující smlouva upozornění zruší');
});

test('rozvrh svozu má každý zákazník a nejde smazat ani zředit', async () => {
  const id = await firm({ status: 'jednani' }), all = async (x) => (await ok('companies/' + x)).pickups, week = (d) => `FREQ=WEEKLY;INTERVAL=1;BYDAY=${d}`; assert.equal((await all(id)).length, 0);
  await ok('e/companies/' + id, { method: 'PATCH', body: { status: 'zakaznik' } }); const [p, ...rest] = await all(id); assert.equal(rest.length, 0); assert.equal(p.frequency, week('MO,TU,WE,TH,FR')); assert.equal((await all(await firm({ status: 'zakaznik' }))).length, 1, 'i u nově založeného');
  assert.equal((await call('e/pickups/' + p.id, { method: 'DELETE' })).status, 400); assert.equal((await call('e/pickups/' + p.id, { method: 'PATCH', body: { frequency: week('MO,WE') } })).status, 400); await ok('e/pickups/' + p.id, { method: 'PATCH', body: { frequency: week('MO,WE,FR,SA') } });
  const site = await ok('e/sites', { body: { company_id: id, name: 'Sklad', kind: 'sklad' } }); await ok('e/pickups/' + p.id, { method: 'PATCH', body: { site_id: site.id } }); assert.equal((await call('e/sites/' + site.id, { method: 'DELETE' })).status, 200); assert.equal((await all(id))[0].site_id, null, 'bez místa rozvrh zůstane');
  const more = await ok('e/pickups', { body: { company_id: id, first_date: today(), frequency: week('TU,TH,SA') } }); assert.equal((await call('e/pickups/' + more.id, { method: 'DELETE' })).status, 200);
});

test('obrázek jde zobrazit, jiný obsah se jen stáhne', async () => {
  const id = await firm(), fileKey = (await ok('meta')).fileKey, put = async (name, bytes) => { const r = await fetch(`http://127.0.0.1:${port}/api/files?target=companies&id=${id}&name=${name}`, { method: 'POST', headers: { 'x-vstup': key, 'x-user-id': 'riha', 'content-type': 'application/octet-stream' }, body: Buffer.from(bytes, 'latin1') }); assert.equal(r.status, 201, await r.clone().text()); return (await ok('companies/' + id)).files.find((f) => f.name === name).id; };
  const see = async (f) => (await fetch(`http://127.0.0.1:${port}/api/files/${f}?klic=${fileKey}&nahled=1`)).headers, a = await see(await put('foto.png', '\x89PNG\r\n\x1a\n0000')), b = await see(await put('podvrh.png', '<script>1</script>'));
  assert.equal(a.get('content-type'), 'image/png'); assert.match(a.get('content-disposition'), /^inline/); assert.equal(b.get('content-type'), 'application/octet-stream'); assert.match(b.get('content-disposition'), /^attachment/);
});

test('backlog: nová dlaždice je na konci a pořadí jde změnit', async () => {
  const ids = async () => (await ok('backlog')).rows.map((r) => r.id), old = await ids(); assert.ok(old.length >= 4);
  assert.equal((await call('e/backlog', { body: { title: ' ' } })).status, 400); const { id } = await ok('e/backlog', { body: { title: 'Nápad', description: 'Popis', color: 4 } }); assert.deepEqual(await ids(), [...old, id]);
  await ok('backlog', { body: { ids: [id, ...old] } }); assert.deepEqual(await ids(), [id, ...old]); const late = (await ok('e/backlog', { body: { title: 'Pozdější' } })).id; await ok('backlog', { body: { ids: [...old, id] } }); assert.deepEqual(await ids(), [...old, id, late], 'cizí nová zůstane na konci');
  await ok('e/backlog/' + id, { method: 'PATCH', body: { title: 'Jiný nápad', version: 1 } }); assert.equal((await call('e/backlog/' + id, { method: 'PATCH', body: { title: 'X', version: 1 } })).status, 409); assert.equal((await call('backlog', { body: { ids: 'x' } })).status, 400);
  for (const x of [id, late]) await ok('e/backlog/' + x, { method: 'DELETE' }); assert.deepEqual(await ids(), old);
});

test('příprava na jednání se ukládá po oddílech a cizí text nepřepíše', async () => {
  const id = await firm(), plan = (o = {}) => activity(id, { type: 'osobni', status: 'planovano', starts_at: addDays(today(), 3) + 'T10:00', ...o }), a = (await plan()).id, b = (await plan({ starts_at: addDays(today(), 9) + 'T10:00' })).id, put = (x, body, me) => call('prep/' + x, { me, body }), get = async (x) => (await ok('activities/' + x));
  assert.deepEqual((await get(a)).prep, {}); for (const body of [{ section: 8, text: 'x', was: '' }, { section: 1, text: 5, was: '' }, { section: 1, text: 'x' }]) assert.equal((await put(a, body)).status, 400); assert.equal((await put('neni', { section: 1, text: 'x', was: '' })).status, 404);
  assert.equal((await put(a, { section: 1, text: 'První', was: '' })).status, 200); assert.equal((await put(a, { section: 1, text: 'První', was: '' })).status, 200, 'opakované uložení nevadí'); assert.equal((await put(a, { section: 1, text: 'Druhý', was: 'První' })).status, 200);
  const late = await put(a, { section: 1, text: 'Cizí', was: 'První' }); assert.deepEqual([late.status, late.data.text], [409, 'Druhý']); assert.deepEqual((await get(a)).prep, { 1: 'Druhý' });
  await put(a, { section: 5, text: 'Nové boxy', was: '' }); assert.deepEqual((await get(b)).news.map((n) => [n.text, n.activity_id]), [['Nové boxy', a]]); assert.equal((await get(a)).news.length, 0);
  await put(a, { section: 1, text: ' ', was: 'Druhý' }); assert.deepEqual((await get(a)).prep, { 5: 'Nové boxy' }); assert.equal((await call('e/activities/' + a, { method: 'DELETE' })).status, 200); assert.equal((await get(b)).news.length, 0, 's jednáním zmizí i příprava');
  await put(b, { section: 4, text: 'Marže', was: '' }); await put(b, { section: 11, text: 'Cíl', was: '' }); await ok('e/tasks', { me: 'kral', body: { company_id: id, title: 'Pomoc', kind: 'jine', assignee_id: 'svoboda', due_date: today() } });
  const other = await ok('activities/' + b, { me: 'svoboda' }); assert.deepEqual([other.inner, other.prep], [false, { 11: 'Cíl' }], 'kolega nevidí interní přípravu'); assert.equal((await put(b, { section: 4, text: 'x', was: 'Marže' }, 'svoboda')).status, 403); assert.equal((await ok('activities/' + b, { me: 'kral' })).prep[4], 'Marže');
});
