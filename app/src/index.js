import { Buffer } from 'node:buffer';
import { ENTITIES, ENUMS } from './schema.js';
import { aiLimit, HttpError, bad, id, utc, now, today, addDays, fold, share, compareOffers } from './lib.js';
import { currentPerf, lastPerf, monthPerf, sumPerf, monthTotal, marketShare, sumShare, BANDS } from '../public/js/perf.js';
import { contractState } from '../public/js/contracts.js';
import { register } from './register.js';
import { assist, matchPerson } from './assistant.js';
import { aboutFirm, acrossFirms, ABOUT } from './answers.js';
import { aliasKey, resolve, shortName } from './names.js';
import { profitability, readPrices } from './profit.js';
import { fileKey, guard, unlock } from './gate.js';
import { compare } from '../public/js/quality.js';
import { hashPassword, MIN, MAX } from './password.js';
import { create, update, remove, topUp, auditStmt, notifyStmt } from './entities.js';

const MAX_FILE = 8 * 1024 * 1024, MAX_TOTAL = 300 * 1024 * 1024, CHUNK = 900 * 1024;
const FILE_TARGETS = ['companies', 'activities', 'notes', 'documents', 'observations', 'tasks'];
// Web nice2meet.you běží na GitHub Pages a volá tento server z jiné adresy.
const ORIGINS = ['https://nice2meet.you', 'https://www.nice2meet.you'];
const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const all = async (st) => (await st.all()).results;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    const origin = req.headers.get('origin'), allowed = ORIGINS.includes(origin);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: allowed ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST, PATCH, DELETE', 'access-control-allow-headers': 'content-type, x-user-id, x-vstup', 'access-control-max-age': '86400', vary: 'Origin' } : {} });
    const res = await handle(req, env, url);
    if (allowed) res.headers.set('access-control-allow-origin', origin);
    res.headers.append('vary', 'Origin');
    return res;
  },
};

async function handle(req, env, url) {
  try { return await api(req, env.DB, url, env); } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message, ...e.extra }, e.status);
    console.error(e);
    return json({ error: 'Na serveru nastala chyba. Zkuste to prosím znovu.' }, 500);
  }
}

const readJson = async (req) => { const b = await req.json().catch(() => null); if (!b || typeof b !== 'object' || Array.isArray(b)) bad('Neplatný požadavek.'); return b; };

async function api(req, db, url, env) {
  const [, , r, a, b] = url.pathname.split('/'), m = req.method, q = url.searchParams;
  if (m === 'POST' && r === 'unlock') return json(await unlock(req, env));
  guard(req, env, m === 'GET' && r === 'files' && a && q.get('klic'));
  const users = (await all(db.prepare('SELECT * FROM users'))).sort((x, y) => x.name.localeCompare(y.name, 'cs'));
  // Do aplikace pustí společné heslo (gate.js). Kdo pracuje, zatím určuje jen přepínač v aplikaci.
  const wanted = req.headers.get('x-user-id') ?? q.get('as');
  const me = users.find((u) => u.id === wanted && u.active) ?? users.find((u) => u.id === env.DEFAULT_USER && u.active) ?? users.find((u) => u.role === 'obchodnik' && u.active) ?? users[0];
  if (!me) throw new HttpError(503, 'V databázi zatím nejsou žádní uživatelé.');

  // Správce spravuje všechny. Vedoucí a vedení jen své lidi a jejich podřízené.
  // Dokud správce není, zastoupí ho vedení, a než vznikne i to, je správa otevřená, aby šla aplikace vůbec nastavit.
  const has = (role) => users.some((u) => u.role === role && u.active);
  const admins = me.role === 'spravce' || (!has('spravce') && (me.role === 'vedeni' || !has('vedeni')));
  const team = admins ? null : ['vedouci', 'vedeni'].includes(me.role) ? below(users, me.id) : new Set(), manages = admins || ['vedouci', 'vedeni'].includes(me.role);
  if (r === 'admin' || r === 'password' || (r === 'e' && ['users', 'covers'].includes(a))) {
    if (!manages) throw new HttpError(403, 'Správa je jen pro manažery a admina.');
    if (team && r === 'e') await mayManage(db, req, me, users, team, a, b);
    if (r === 'password' && team && !team.has(a)) throw new HttpError(403, 'Heslo můžete nastavit jen svým lidem a jejich podřízeným.');
  }

  // Ceník s náklady vidí a mění jen CSO.
  const cso = me.role === 'vedeni', onlyCso = () => { if (!cso) throw new HttpError(403, 'Ceník spravuje jen CSO.'); };
  if (m === 'GET') {
    if (r === 'meta') return json({ entities: ENTITIES, enums: ENUMS, users: users.map(({ email, phone, ...u }) => (admins || u.id === me.id || team?.has(u.id) ? { ...u, email, phone } : u)), segments: await segmentList(db), admin: admins, manages, cso, team: team && [...team], me: me.id, today: today(), fileKey: fileKey(env) });
    if (r === 'companies' && a) { await mayOpen(db, users, me, a); return json(await companyCard(db, a)); }
    if (r === 'companies') return json(await companyList(db, users, me, q));
    if (r === 'dashboard') return json(await dashboard(db, users, me, q));
    if (r === 'activities' && a) return json(await activityDetail(db, users, me, a));
    if (r === 'activities') return json(await activityList(db, users, me, q));
    if (r === 'tasks') return json(await taskList(db, users, me, q));
    if (r === 'contracts') return json(await contracts(db, users, me, q));
    if (r === 'eshops') return json(await eshopList(db, users, me, q));
    if (r === 'market') return json(await market(db, users, me, q));
    if (r === 'notifications') return json(await notifications(db, me));
    if (r === 'admin') return json(await admin(db, me, team));
    if (r === 'pricelist') { onlyCso(); return json({ rows: [...(await readPrices(db)).values()], audit: (await all(db.prepare("SELECT * FROM audit WHERE entity='pricelist' ORDER BY id DESC LIMIT 100"))).map((x) => ({ ...x, changes: JSON.parse(x.changes) })) }); }
    if (r === 'backlog') return json({ rows: await all(db.prepare('SELECT id, title, description, color, version FROM backlog ORDER BY position, created_at')) });
    if (r === 'ares') return json(await ares(db, a, q.get('znovu')));
    if (r === 'files' && a) return getFile(db, a, q.get('nahled'));
  }
  if (r === 'e' && Object.hasOwn(ENTITIES, a ?? '')) {
    if (a === 'pricelist') { onlyCso(); if (m !== 'PATCH') throw new HttpError(405, 'Řádky ceníku jsou pevné, mění se jen čísla.'); }
    const body = m === 'POST' || m === 'PATCH' ? await readJson(req) : null;
    if (a === 'tasks' && body?.assignee_id && team && body.assignee_id !== me.id && !team.has(body.assignee_id)) {
      // Úkol, který už někdo má, jde upravit; jen ho nejde dát někomu mimo svůj tým.
      const now = b && (await db.prepare('SELECT assignee_id FROM tasks WHERE id=?').bind(b).first())?.assignee_id;
      if (now !== body.assignee_id) throw new HttpError(403, manages ? 'Úkol můžete dát jen sobě nebo lidem ve svém týmu.' : 'Úkol můžete zadat jen sobě.');
    }
    if (m === 'POST' && !b) return json({ id: await create(db, me.id, a, body) }, 201);
    if (m === 'PATCH' && b) return json({ id: await update(db, me.id, a, b, body) });
    if (m === 'DELETE' && b) { await remove(db, me.id, a, b); return json({ ok: true }); }
  }
  if (m === 'POST') {
    if (r === 'voice') { const b = await readJson(req); return json({ text: await transcribe(env, b.firms ? { ...b, hint: (await myFirms(db, users, me)).sort((x, y) => (y.status === 'zakaznik') - (x.status === 'zakaznik')).map((c) => shortName(c.name)).join(', ') } : b) }); }
    if (r === 'aliases') return json(await learnAlias(db, users, me, await readJson(req)));
    if (r === 'assistant') return json(await assistant(env, db, users, me, await readJson(req)));
    if (r === 'password' && a) return json(await setPassword(db, me, a, await readJson(req)));
    if (r === 'segments') { if (!admins) throw new HttpError(403, 'Segmenty nastavuje jen admin.'); return json(await saveSegments(db, me, await readJson(req))); }
    if (r === 'prep' && a) return json(await savePrep(db, users, me, a, await readJson(req)));
    if (r === 'backlog') return json(await orderBacklog(db, await readJson(req)));
    if (r === 'observations') return json(await addObservation(db, me, await readJson(req)), 201);
    if (r === 'handover') return json(await handover(db, users, me, await readJson(req)));
    if (r === 'files') return json(await addFile(req, db, me, q), 201);
    if (r === 'notifications' && a === 'read') { await db.prepare('UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL').bind(utc(), me.id).run(); return json({ ok: true }); }
  }
  throw new HttpError(404, 'Adresa neexistuje.');
}

/** Nové pořadí dlaždic. Dlaždice, kterou mezitím přidal někdo jiný, zůstane na konci. */
async function orderBacklog(db, { ids }) {
  if (!Array.isArray(ids) || ids.length > 1000 || ids.some((x) => typeof x !== 'string')) bad('Neplatné pořadí.');
  await db.prepare('UPDATE backlog SET position=(SELECT key FROM json_each(?1) WHERE value=backlog.id) WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify([...new Set(ids)])).run();
  return { ok: true };
}

/* ---------- správa lidí ---------- */
/** Všichni podřízení včetně podřízených jejich podřízených, bez samotného nadřízeného. */
function below(users, id) {
  const out = new Set([id]);
  for (let size = 0; size !== out.size;) { size = out.size; users.forEach((u) => out.has(u.manager_id) && out.add(u.id)); }
  out.delete(id); return out;
}
const RANK = { obchodnik: 0, podpora: 0, vedouci: 1, vedeni: 2, spravce: 3 };
/** Vedoucí mění jen lidi pod sebou, nikoho nepřesune mimo svůj tým a nikomu nedá vyšší roli, než má sám. */
async function mayManage(db, req, me, users, team, entity, id) {
  const deny = (t) => { throw new HttpError(403, t); }, body = req.method === 'DELETE' ? {} : await readJson(req.clone()), mine = (x) => x === me.id || team.has(x);
  if (entity === 'covers') {
    const old = id && await db.prepare('SELECT user_id FROM covers WHERE id=?').bind(id).first();
    if ((old && !mine(old.user_id)) || ('user_id' in body && !mine(body.user_id))) deny('Zástup můžete nastavit jen sobě a svým lidem.');
    return;
  }
  const old = id && users.find((u) => u.id === id);
  if (id && !team.has(id)) deny('Upravit můžete jen své lidi a jejich podřízené.');
  if ((!id || 'manager_id' in body) && !mine(body.manager_id)) deny('Nadřízený musíte být vy nebo někdo z vašeho týmu.');
  if (Math.max(RANK[old?.role] ?? 0, RANK[body.role] ?? 0) > RANK[me.role]) deny('Vyšší roli, než máte vy, může nastavit jen admin.');
}

/** Nastaví nebo změní heslo. Do historie jde jen to, že se změnilo. */
async function setPassword(db, me, uid, body) {
  const p = typeof body.password === 'string' ? body.password.trim() : '';
  if (p.length < MIN || p.length > MAX) bad(`Heslo musí mít aspoň ${MIN} znaků.`, { field: 'password' });
  const x = await hashPassword(p), at = utc();
  const { meta } = await db.prepare('INSERT INTO passwords (user_id, salt, hash, iterations, set_by, set_at) SELECT id, ?, ?, ?, ?, ? FROM users WHERE id=? ON CONFLICT(user_id) DO UPDATE SET salt=excluded.salt, hash=excluded.hash, iterations=excluded.iterations, set_by=excluded.set_by, set_at=excluded.set_at').bind(x.salt, x.hash, x.iterations, me.id, at, uid).run();
  if (!meta.changes) throw new HttpError(404, 'Uživatel neexistuje.');
  await auditStmt(db, 'users', uid, null, 'upraveno', me.id, { heslo: [null, 'změněno'] }).run();
  return { set_at: at };
}

/* ---------- rozsah: moje firmy / můj tým / všechny ---------- */
/** Firmy, se kterými smí uživatel pracovat. */
async function myFirms(db, users, me) {
  const { ids } = await owners(db, users, me, new URLSearchParams(me.role === 'obchodnik' ? '' : 'scope=vse')), st = db.prepare(`SELECT id, ico, name, status, size_month, discount FROM companies c WHERE archived=0 ${ids ? `AND c.owner_id ${inList}` : ''} ORDER BY name`);
  return all(ids ? st.bind(JSON.stringify(ids)) : st);
}
/** Firmy i se vším, podle čeho se dají poznat: e-shopy, osoby a naučené přezdívky. */
async function knownFirms(db, users, me) {
  const [firms, shops, people, aliases] = await Promise.all([myFirms(db, users, me), ...['SELECT company_id, name, url FROM eshops', 'SELECT company_id, name FROM contacts WHERE former=0', 'SELECT company_id, name FROM aliases'].map((s) => all(db.prepare(s)))]), [S, P, A] = [shops, people, aliases].map((x) => Map.groupBy(x, (r) => r.company_id));
  return firms.map((c) => ({ ...c, shops: S.get(c.id) ?? [], people: (P.get(c.id) ?? []).map((x) => x.name), aliases: (A.get(c.id) ?? []).map((x) => x.name) }));
}
/** Uživatel opravil firmu v návrhu: příště ji asistent pod tímto názvem pozná. Skutečný název jiné firmy se nepřeučí. */
async function learnAlias(db, users, me, { said, company }) {
  const firms = await knownFirms(db, users, me), key = aliasKey(typeof said === 'string' ? said.slice(0, 60) : ''), c = firms.find((x) => x.id === company); if (!c) throw new HttpError(404, 'Firma neexistuje.');
  const real = key && resolve(firms.map((x) => ({ ...x, aliases: [] })), said); if (!key || (real && !real.why && real.score >= 0.95)) return { learned: false };
  await db.prepare('INSERT INTO aliases (name, company_id, created_by, created_at) VALUES (?,?,?,?) ON CONFLICT(name) DO UPDATE SET company_id=excluded.company_id, created_by=excluded.created_by, created_at=excluded.created_at').bind(key, company, me.id, utc()).run(); return { learned: true };
}
/** Otázky vymění za odpovědi z databáze; uživatel se nedozví nic, co by neviděl na stránkách. */
async function answer(db, users, me, out, current) {
  const segments = await segmentList(db), load = Object.fromEntries(Object.entries({ tasks: taskList, activities: activityList, contracts, companies: companyList }).map(([k, f]) => [k, (q) => f(db, users, me, q)])); let asked = 0;
  for (const [i, a] of out.actions.entries()) {
    if (a.type !== 'dotaz') continue; const firm = a.company?.id ?? (ABOUT.includes(a.what) ? current : null);
    if (++asked > 3) { out.actions[i] = null; continue; }
    if (!firm && ABOUT.includes(a.what)) { out.actions[i] = null; out.reply ||= a.said ? `Firmu „${a.said}“ mezi vašimi firmami nevidím.` : 'O kterou firmu jde?'; continue; }
    if (a.said && !a.company) { out.actions[i] = null; out.reply ||= `Firmu „${a.said}“ mezi vašimi firmami nevidím.`; continue; }
    const owner = a.person ? matchPerson(a.person, users) : null; if (a.person && !owner && !firm) { out.actions[i] = null; out.reply ||= `Kolegu „${a.person}“ neznám.`; continue; }
    out.actions[i] = firm ? aboutFirm(a, await companyCard(db, firm), users) : await acrossFirms({ ...a, owner }, load, users, segments);
  }
  out.actions = out.actions.filter(Boolean); return out;
}
async function assistant(env, db, users, me, b) {
  const said = typeof b.text === 'string' ? b.text.trim() : ''; if (!said) bad('Napište, co se má udělat.'); if (said.length > 2000) bad('Text je příliš dlouhý, nejvýš 2 000 znaků.');
  const history = (Array.isArray(b.history) ? b.history : []).slice(-6).filter((x) => typeof x?.text === 'string').map((x) => ({ role: x.role, text: x.text.slice(0, 2000) }));
  if (!env.AI) throw new HttpError(503, 'Asistent teď není dostupný.');
  const firms = await knownFirms(db, users, me), current = firms.some((c) => c.id === b.company) ? b.company : null, out = await assist(env, db, { firms, said, history, current, segments: await segmentList(db) });
  return out ? answer(db, users, me, out, current) : bad('Asistent teď není dostupný, zkuste to za chvíli.');
}
const WORDS = 'Zásilkovna, Packeta, Z-BOX, Balíkovna, PPL, DPD, GLS, AlzaBox, e-shop, výdejní místo, dobírka, svoz, sklad, ceník, zásilky měsíčně, logistika, smlouva, termín, úkol';
/** Přepis nahrávky. Slovníček a jména z karty firmy pomáhají správně napsat názvy. */
async function transcribe(env, { audio, hint }) {
  if (typeof audio !== 'string' || !/^[A-Za-z0-9+/]+=*$/.test(audio.slice(0, 200))) bad('Nahrávka je prázdná.'); if (audio.length > 4e6) bad('Nahrávka je příliš dlouhá. Diktujte nejvýš 5 minut najednou.');
  if (!env.AI) throw new HttpError(503, 'Přepis řeči teď není dostupný.');
  try { const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio, language: 'cs', task: 'transcribe', vad_filter: true, initial_prompt: `Zápis z jednání obchodníka Zásilkovny. ${WORDS}${hint ? ', ' + String(hint).slice(0, 600) : ''}.` }); return (r.text ?? '').trim(); }
  catch (e) { console.error(e); throw aiLimit(e) || new HttpError(503, 'Přepis řeči teď není dostupný, zkuste to za chvíli.'); }
}

async function owners(db, users, me, q) {
  // Obchodník vidí vždy jen své firmy (a firmy kolegy, kterého zastupuje).
  const role = me.role, scope = (role !== 'obchodnik' && q.get('scope')) || (role === 'obchodnik' ? 'moje' : role === 'vedouci' || role === 'vedeni' ? 'tym' : 'vse');
  if (scope === 'vse') return { scope, ids: null };
  const ids = new Set([me.id]);
  if (scope === 'tym') for (let size = 0; size !== ids.size;) { size = ids.size; users.forEach((u) => ids.has(u.manager_id) && ids.add(u.id)); }
  for (const c of await all(db.prepare('SELECT user_id FROM covers WHERE cover_id=? AND date_from<=? AND date_to>=?').bind(me.id, today(), today()))) ids.add(c.user_id);
  return { scope, ids: [...ids] };
}
const inList = 'IN (SELECT value FROM json_each(?))';
/** Kartu cizí firmy obchodník otevře, jen když na ní má otevřený úkol nebo naplánované jednání. */
async function mayOpen(db, users, me, cid) {
  if (me.role !== 'obchodnik') return;
  const { ids } = await owners(db, users, me, new URLSearchParams()), J = JSON.stringify(ids);
  const c = await db.prepare(`SELECT c.owner_id ${inList} OR EXISTS (SELECT 1 FROM tasks t WHERE t.company_id=c.id AND t.status='otevreny' AND t.assignee_id ${inList}) OR EXISTS (SELECT 1 FROM activities a WHERE a.company_id=c.id AND a.status='planovano' AND a.lead_id ${inList}) mine FROM companies c WHERE c.id=?`).bind(J, J, J, cid).first();
  if (c && !c.mine) throw new HttpError(403, 'Tuto firmu má na starosti někdo jiný.');
}

/* ---------- segmenty trhu ---------- */
const segmentList = (db) => all(db.prepare('SELECT id, name, min FROM segments ORDER BY min'));
/** Uloží celé rozdělení najednou. Rozsahy tak vždy začínají nulou, navazují a nepřekrývají se. */
async function saveSegments(db, me, body) {
  const old = await segmentList(db), line = (l) => JSON.stringify(l.map((s) => [s.name, s.min]));
  if (body.before && line(body.before) !== line(old)) throw new HttpError(409, 'Segmenty mezitím změnil někdo jiný. Načtěte stránku znovu.');
  const list = (Array.isArray(body.segments) ? body.segments : []).map((s) => ({ id: old.some((o) => o.id === s?.id) ? s.id : id(), name: String(s?.name ?? '').trim().slice(0, 40), min: typeof s?.min === 'number' ? s.min : Number(String(s?.min ?? '').replace(/[\s\u00a0]/g, '') || NaN) }));
  if (!list.length || list.length > 12) bad('Zadejte jeden až dvanáct segmentů.');
  if (list.some((s) => !s.name)) bad('Každý segment musí mít název.');
  if (new Set(list.map((s) => fold(s.name))).size !== list.length || new Set(list.map((s) => s.id)).size !== list.length) bad('Názvy segmentů se nesmí opakovat.');
  if (list.some((s) => !Number.isInteger(s.min) || s.min < 0 || s.min > 1e9)) bad('Hranice musí být celá čísla.');
  if (list[0].min !== 0) bad('První segment musí začínat od 0.');
  if (list.some((s, i) => i && s.min <= list[i - 1].min)) bad('Hranice musí jít od nejmenší po největší.');
  const gone = JSON.stringify(old.filter((o) => !list.some((s) => s.id === o.id)).map((o) => o.id)), text = (l) => l.map((s) => `${s.name} od ${s.min}`).join(', ');
  if (line(list) === line(old) && gone === '[]') return { segments: old };
  await db.batch([
    db.prepare(`UPDATE companies SET segment_id=NULL, version=version+1 WHERE segment_id ${inList}`).bind(gone), db.prepare(`DELETE FROM segments WHERE id ${inList}`).bind(gone),
    ...list.map((s) => db.prepare('INSERT INTO segments (id, name, min) VALUES (?1,?2,?3) ON CONFLICT(id) DO UPDATE SET name=?2, min=?3').bind(s.id, s.name, s.min)),
    auditStmt(db, 'segments', 'segments', null, 'upraveno', me.id, { rozdeleni: [text(old), text(list)] }),
  ]);
  return { segments: list };
}

/* ---------- firmy ---------- */
/** Naše zásilky za měsíc: samostatné číslo u firmy, které přepíšou až čísla posledního měsíce (entities.js, fromMonth). */
const OURS = 'NULLIF(c.ours_month, 0)';
/** Segment podle našich zásilek; dokud pro firmu nic nevozíme, platí ručně zvolený. */
const SEGMENT = `(CASE WHEN ${OURS} IS NULL THEN c.segment_id ELSE (SELECT s.id FROM segments s WHERE s.min<=${OURS} ORDER BY s.min DESC LIMIT 1) END)`;
const LIST = `SELECT ${SEGMENT} segment, c.segment_id, ${OURS} ours, (${OURS} IS NULL AND c.segment_id IS NOT NULL AND c.segment_guess) segment_guess, c.size_certainty, c.ours_month, ${BANDS.map(([k]) => 'c.' + k)}, (SELECT group_concat(frequency, '|') FROM pickups s WHERE s.company_id=c.id) schedule, c.id, c.ico, c.name, c.status, c.owner_id, c.industry, c.size_month, c.region, c.discount, c.rating, c.status_note, c.updated_at, c.version,
  (SELECT MAX(starts_at) FROM activities x WHERE x.company_id=c.id AND x.status='probehlo' AND x.reached=1) last_contact,
  (SELECT MIN(starts_at) FROM activities x WHERE x.company_id=c.id AND x.status='planovano' AND x.starts_at>=?) next_meeting,
  (SELECT MIN(due_date) FROM tasks x WHERE x.company_id=c.id AND x.status='otevreny') next_task,
  (SELECT COUNT(*) FROM tasks x WHERE x.company_id=c.id AND x.status='otevreny') open_tasks,
  (SELECT COUNT(*) FROM tasks x WHERE x.company_id=c.id AND x.status='otevreny' AND x.due_date<?) overdue_tasks
  FROM companies c`;

// Přednost má číslo, které si člověk přeje.
const PHONE = "COALESCE(CASE WHEN p.preferred LIKE 'Telefon: %' THEN substr(p.preferred, 10) WHEN p.preferred LIKE 'WhatsApp: %' THEN substr(p.preferred, 11) END, (SELECT value FROM contact_channels h WHERE h.contact_id=p.id AND h.kind='telefon' ORDER BY h.position LIMIT 1))";
// Co u firmy chybí doplnit. Cíl, fakt a smlouva se hlídají jen u zákazníků, odmítnuté a bývalé firmy vůbec.
const live = (c) => !['odmitnuto', 'byvaly'].includes(c.status), served = (c) => c.status === 'zakaznik';
const GAPS = { osoba: [live, (c) => c.person], krok: [live, (c) => c.next_meeting || c.next_task], odhad: [live, (c) => c.size_month != null], cil: [served, (c) => c.perf.target > 0], fakt: [served, (c) => c.perf.actual != null], smlouva: [served, (c) => c.contract] };
/** Doplní k firmám, jestli mají platnou smlouvu, a u prošlé bez náhrady její konec. */
async function withContract(db, rows) {
  const by = Map.groupBy(await all(db.prepare("SELECT id, company_id, title, valid_from, valid_to FROM documents WHERE kind='smlouva'")), (x) => x.company_id);
  rows.forEach((c) => { const docs = by.get(c.id) ?? [], s = contractState(docs, today()); c.contract = ['plati', 'konci'].includes(s.state); c.expired = s.state === 'skoncila' ? { ...s, docs } : null; });
}
async function companyList(db, users, me, q) {
  const { scope, ids } = await owners(db, users, me, q), where = ['c.archived=?'], args = [today(), today(), q.get('archived') ? 1 : 0];
  if (ids) { where.push(`c.owner_id ${inList}`); args.push(JSON.stringify(ids)); }
  if (q.get('q')) for (const w of fold(q.get('q')).split(/\s+/).filter(Boolean).slice(0, 6)) { where.push('(instr(c.search, ?)>0 OR EXISTS (SELECT 1 FROM contacts p WHERE p.company_id=c.id AND instr(p.search, ?)>0) OR EXISTS (SELECT 1 FROM eshops e WHERE e.company_id=c.id AND instr(lower(e.name||\' \'||ifnull(e.url,\'\')), ?)>0))'); args.push(w, w, w); }
  for (const k of ['status', 'region', 'industry']) if (q.get(k)) { where.push(`c.${k}=?`); args.push(q.get(k)); }
  if (q.get('segment') === 'nevime') where.push(`${SEGMENT} IS NULL`); else if (q.get('segment')) { where.push(`${SEGMENT}=?`); args.push(q.get('segment')); }
  if (q.get('owner') === 'nikdo') where.push('c.owner_id IS NULL'); else if (q.get('owner')) { where.push('c.owner_id=?'); args.push(q.get('owner')); }
  if (q.get('group') === 'prilezitosti') where.push("c.status<>'zakaznik'");
  const sub = `company_id IN (SELECT c.id FROM companies c WHERE ${where.join(' AND ')})`, subArgs = args.slice(2);
  let [rows, people, months, tasks, facets, recent, prices] = await Promise.all([
    all(db.prepare(`${LIST} WHERE ${where.join(' AND ')} ORDER BY c.name COLLATE NOCASE LIMIT 2000`).bind(...args)),
    all(db.prepare(`SELECT p.id, p.company_id, p.name, p.position, p.do_not_contact, ${PHONE} phone FROM contacts p WHERE p.former=0 AND p.${sub} ORDER BY p.is_main DESC, p.name`).bind(...subArgs)),
    all(db.prepare(`SELECT * FROM monthly WHERE month<=? AND ${sub}`).bind(today().slice(0, 7), ...subArgs)),
    all(db.prepare(`SELECT id, company_id, title, kind, due_date, description FROM tasks WHERE status='otevreny' AND ${sub} ORDER BY due_date`).bind(...subArgs)),
    all(db.prepare('SELECT DISTINCT region, industry FROM companies')),
    // SQLite u MAX vrátí ostatní sloupce ze stejného, tedy nejnovějšího řádku.
    all(db.prepare(`SELECT id, company_id, type, topic, outcome, lead_id, MAX(starts_at) starts_at, (SELECT group_concat(p.name, ', ') FROM activity_contacts j JOIN contacts p ON p.id=j.contact_id WHERE j.activity_id=activities.id) people FROM activities WHERE status='probehlo' AND reached=1 AND ${sub} GROUP BY company_id`).bind(...subArgs)),
    readPrices(db),
  ]);
  const silent = Number(q.get('silent'));
  if (silent) { const limit = addDays(today(), -silent); rows = rows.filter((c) => !c.last_contact || c.last_contact.slice(0, 10) < limit); }
  const [byP, byM, byT] = [people, months, tasks].map((x) => Map.groupBy(x, (r) => r.company_id));
  const byA = new Map(recent.map((a) => [a.company_id, a]));
  rows.forEach((c) => { c.recent = byA.get(c.id) ?? null; c.contact = byP.get(c.id)?.[0] ?? null; c.person = (byP.get(c.id) ?? []).some((x) => !/\b(linka|podpora|recepce|infolinka)\b/.test(fold(x.name))); /* obecná linka není osoba */ c.perf = currentPerf(byM.get(c.id) ?? [], today()); c.last = lastPerf(byM.get(c.id) ?? [], today()); c.market = marketShare(byM.get(c.id) ?? [], today(), c.size_month, c.ours); c.tasks = byT.get(c.id) ?? []; const { rows: _, ...gain } = profitability(prices, c); c.gain = gain; });
  const gap = Object.hasOwn(GAPS, q.get('chybi') ?? '') && GAPS[q.get('chybi')]; if (q.get('chybi') === 'smlouva') await withContract(db, rows); if (gap) rows = rows.filter((c) => gap[0](c) && !gap[1](c));
  const uniq = (k) => [...new Set(facets.map((x) => x[k]).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'cs'));
  return { scope, companies: rows, regions: uniq('region'), industries: uniq('industry') };
}

async function withContacts(db, table, col, rows) {
  const links = await all(db.prepare(`SELECT j.${col} k, c.id, c.name, c.position FROM ${table} j JOIN contacts c ON c.id=j.contact_id WHERE j.${col} ${inList}`).bind(JSON.stringify(rows.map((x) => x.id))));
  rows.forEach((x) => (x.contacts = links.filter((l) => l.k === x.id).map(({ k, ...c }) => c)));
  return rows;
}

async function companyCard(db, cid) {
  const c = await db.prepare(`SELECT c.*, ${SEGMENT} segment, ${OURS} ours FROM companies c WHERE c.id=?`).bind(cid).first();
  if (!c) throw new HttpError(404, 'Firma neexistuje.');
  delete c.search;
  const by = (table, order) => db.prepare(`SELECT * FROM ${table} WHERE company_id=? ORDER BY ${order}`).bind(cid);
  const names = ['contacts', 'sites', 'pickups', 'yearly', 'carriers', 'agreements', 'activities', 'points', 'tasks', 'notes', 'documents', 'eshops', 'files', 'handovers', 'audit', 'observations', 'monthly'];
  const order = ['former, is_main DESC, name', 'name', 'frequency', 'year DESC', 'parcels DESC', 'first_date', 'starts_at DESC', 'created_at, rowid', "status='otevreny' DESC, due_date", 'created_at DESC', 'valid_from DESC', 'name', 'created_at', 'created_at DESC', 'id DESC LIMIT 200', 'observed_at DESC', 'month DESC'];
  const res = await db.batch([...names.map((n, i) => by(n, order[i])), db.prepare('SELECT h.* FROM contact_channels h JOIN contacts c ON c.id=h.contact_id WHERE c.company_id=? ORDER BY h.kind, h.position').bind(cid)]);
  const out = { company: c };
  names.forEach((n, i) => (out[n] = res[i].results));
  const channels = res[names.length].results;
  out.contacts.forEach((p) => { delete p.search; for (const h of channels) if (h.contact_id === p.id) p[h.kind] = p[h.kind] ? p[h.kind] + ', ' + h.value : h.value; });
  out.yearly.forEach((y) => (y.share = share(y.total_parcels, y.our_parcels)));
  out.tasks.forEach((t) => { t.files = out.files.filter((f) => f.target === 'tasks' && f.target_id === t.id); t.point = out.points.find((p) => p.id === t.point_id)?.text; t.activity = out.activities.find((a) => a.id === t.activity_id)?.topic; });
  const facets = await all(db.prepare('SELECT DISTINCT region, industry FROM companies'));
  out.facets = Object.fromEntries(['region', 'industry'].map((k) => [k, [...new Set(facets.map((x) => x[k]).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'cs'))]));
  out.perf = currentPerf(out.monthly, today()); out.last = lastPerf(out.monthly, today()); out.market = marketShare(out.monthly, today(), c.size_month, c.ours);
  out.gain = profitability(await readPrices(db), { ...c, schedule: out.pickups.map((p) => p.frequency).join('|') });
  const own = await all(db.prepare('SELECT * FROM quality WHERE company_id=? ORDER BY month DESC LIMIT 12').bind(cid));
  const peers = own.length ? await all(db.prepare("SELECT q.*, m.actual parcels FROM quality q JOIN companies c ON c.id=q.company_id LEFT JOIN monthly m ON m.company_id=q.company_id AND m.month=q.month WHERE q.month=? AND c.status='zakaznik' AND c.archived=0").bind(own[0].month)) : [];
  out.quality = compare(own, peers, cid);
  out.monthly.forEach((x) => (x.perf = (({ row, ...p }) => p)(monthPerf(out.monthly, x.month))));
  out.audit.forEach((x) => (x.changes = JSON.parse(x.changes)));
  await withContacts(db, 'activity_contacts', 'activity_id', out.activities);
  await withContacts(db, 'agreement_contacts', 'agreement_id', out.agreements);
  await withOffers(db, out.observations);
  return out;
}

/* ---------- jednání, úkoly, můj den ---------- */
const ACT = 'SELECT a.id, a.company_id, a.agreement_id, a.type, a.status, a.department, a.lead_id, a.starts_at, a.place, a.topic, a.reached, a.outcome, a.version, c.name company FROM activities a JOIN companies c ON c.id=a.company_id';
const TASK = `SELECT t.*, c.name company, c.ico, c.status company_status, a.topic activity, p.text point, (SELECT json_group_array(json_object('id', f.id, 'name', f.name)) FROM files f WHERE f.target='tasks' AND f.target_id=t.id) files FROM tasks t JOIN companies c ON c.id=t.company_id LEFT JOIN activities a ON a.id=t.activity_id LEFT JOIN points p ON p.id=t.point_id`;

async function activityList(db, users, me, q) {
  await topUp(db);
  const { scope, ids } = await owners(db, users, me, q), where = ['c.archived=0'], args = [];
  if (ids) { where.push(`((a.lead_id ${inList}${me.role === 'obchodnik' ? " AND a.status='planovano'" : ''}) OR c.owner_id ${inList})`); args.push(JSON.stringify(ids), JSON.stringify(ids)); }
  if (q.get('from')) { where.push('a.starts_at>=?'); args.push(q.get('from')); }
  if (q.get('to')) { where.push('a.starts_at<?'); args.push(q.get('to')); }
  for (const k of ['type', 'department']) if (q.get(k)) { where.push(`a.${k}=?`); args.push(q.get(k)); }
  const st = q.get('status'), day = today(), words = fold(q.get('q')).split(/\s+/).filter(Boolean).slice(0, 6), kdy = { dnes: [day, addDays(day, 1)], tyden: [day, addDays(day, 8)], minulych30: [addDays(day, -30), addDays(day, 1)], minulych90: [addDays(day, -90), addDays(day, 1)] }[q.get('kdy')];
  if (st === 'bezzapisu') { where.push("a.status='planovano' AND a.starts_at<?"); args.push(now()); } else if (st) { where.push('a.status=?'); args.push(st); }
  if (kdy) { where.push('a.starts_at>=? AND a.starts_at<?'); args.push(...kdy); }
  if (q.get('owner')) { where.push('a.lead_id=?'); args.push(q.get('owner')); }
  const cond = where.join(' AND ');
  let [activities, people] = await Promise.all([
    all(db.prepare(`${ACT.replace('c.name company', "c.name company, c.ico, c.status company_status, (SELECT COUNT(*) FROM tasks t WHERE t.activity_id=a.id AND t.status='otevreny') open_tasks")} WHERE ${cond} ORDER BY a.starts_at ${q.get('from') ? 'ASC' : 'DESC'} LIMIT ${words.length ? 5000 : 1000}`).bind(...args)),
    all(db.prepare(`SELECT p.id, p.company_id, p.name, p.do_not_contact, ${PHONE} phone FROM contacts p WHERE p.former=0 AND p.company_id IN (SELECT a.company_id FROM activities a JOIN companies c ON c.id=a.company_id WHERE ${cond}) ORDER BY p.is_main DESC, p.name`).bind(...args)),
  ]);
  await withContacts(db, 'activity_contacts', 'activity_id', activities);
  // Kontakt je účastník interakce; když není uvedený, hlavní osoba firmy.
  const by = Map.groupBy(people, (p) => p.company_id); activities.forEach((a) => { const all = by.get(a.company_id) ?? []; a.contact = all.find((p) => a.contacts.some((x) => x.id === p.id)) ?? a.contacts[0] ?? all[0] ?? null; });
  const name = (x) => users.find((u) => u.id === x)?.name;
  if (words.length) activities = activities.filter((a) => { const text = fold([a.topic, a.outcome, a.place, a.company, a.ico, a.contact?.name, a.contact?.phone?.replace(/\s/g, ''), ...a.contacts.map((x) => x.name), name(a.lead_id)].join(' ')); return words.every((w) => text.includes(w)); }).slice(0, 1000);
  return { scope, activities };
}

/** Části přípravy: 1–7 oddíly, 11–13 cíle, 14 body zákazníka, 15 kvalita, 16 situace zákazníka a 17 ověření údajů. Interní vidí jen ten, kdo jednání vede nebo má firmu na starosti, a vedení. */
const SECTIONS = [1, 2, 3, 4, 5, 6, 7, 11, 12, 13, 14, 15, 16, 17], INNER = [4, 7, 17], mayInner = (me, a, c) => me.role !== 'obchodnik' || [a.lead_id, c.owner_id].includes(me.id);
async function activityDetail(db, users, me, aid) {
  const a = await db.prepare('SELECT a.*, c.name company FROM activities a JOIN companies c ON c.id=a.company_id WHERE a.id=?').bind(aid).first();
  if (!a) throw new HttpError(404, 'Interakce neexistuje.');
  await mayOpen(db, users, me, a.company_id);
  const [card, prep, news] = await Promise.all([companyCard(db, a.company_id), all(db.prepare('SELECT section, text FROM prep WHERE activity_id=?').bind(aid)),
    // Novinky u nás bývají pro všechny stejné, proto se nabídnou ty, které uživatel nedávno připravil jinde.
    all(db.prepare('SELECT p.activity_id, p.text, c.name company, MAX(p.updated_at) at FROM prep p JOIN activities a ON a.id=p.activity_id JOIN companies c ON c.id=a.company_id WHERE p.updated_by=? AND p.section=5 AND p.activity_id<>? GROUP BY p.text ORDER BY at DESC LIMIT 3').bind(me.id, aid))]);
  const inner = mayInner(me, a, card.company), seen = prep.filter((p) => inner || !INNER.includes(p.section));
  return { activity: a, card, prep: Object.fromEntries(seen.map((p) => [p.section, p.text])), inner, news };
}
/** Průběžné ukládání přípravy. was = text, ze kterého psaní vyšlo; když ho mezitím změnil někdo jiný, nic se nepřepíše. */
async function savePrep(db, users, me, aid, { section, text, was }) {
  const a = await db.prepare('SELECT a.company_id, a.lead_id, c.owner_id FROM activities a JOIN companies c ON c.id=a.company_id WHERE a.id=?').bind(aid).first(); if (!a) throw new HttpError(404, 'Interakce neexistuje.');
  await mayOpen(db, users, me, a.company_id); if (INNER.includes(section) && !mayInner(me, a, a)) throw new HttpError(403, 'Interní příprava je jen pro toho, kdo má firmu na starosti.');
  if (!SECTIONS.includes(section) || typeof text !== 'string' || typeof was !== 'string') bad('Neplatná příprava.'); if (text.length > 20000) bad('Text je příliš dlouhý.');
  const ts = utc(), { meta } = was ? await (text.trim() ? db.prepare('UPDATE prep SET text=?, updated_by=?, updated_at=? WHERE activity_id=? AND section=? AND text=?').bind(text, me.id, ts, aid, section, was) : db.prepare('DELETE FROM prep WHERE activity_id=? AND section=? AND text=?').bind(aid, section, was)).run()
    : text.trim() ? await db.prepare('INSERT OR IGNORE INTO prep (activity_id, section, text, updated_by, updated_at) VALUES (?,?,?,?,?)').bind(aid, section, text, me.id, ts).run() : { meta: { changes: 1 } };
  if (!meta.changes) { const now = (await db.prepare('SELECT text FROM prep WHERE activity_id=? AND section=?').bind(aid, section).first())?.text ?? ''; if (now !== text) throw new HttpError(409, 'Text mezitím změnil někdo jiný.', { text: now }); }
  return { ok: true };
}

const withFiles = (rows) => { rows.forEach((t) => (t.files = JSON.parse(t.files))); return rows; };
async function taskList(db, users, me, q) {
  const { scope, ids } = await owners(db, users, me, q), where = ['c.archived=0'], args = [], st = q.get('status') || 'otevreny';
  if (ids) { where.push(`(t.assignee_id ${inList} OR t.created_by=?)`); args.push(JSON.stringify(ids), me.id); }
  if (st !== 'vse') { where.push('t.status=?'); args.push(st); }
  if (q.get('kind')) { where.push('t.kind=?'); args.push(q.get('kind')); }
  if (q.get('from')) { where.push('t.due_date>=?'); args.push(q.get('from')); }
  if (q.get('to')) { where.push('t.due_date<?'); args.push(q.get('to')); }
  const day = today(), words = fold(q.get('q')).split(/\s+/).filter(Boolean).slice(0, 6), due = { po: ['t.due_date<?', day], dnes: ['t.due_date=?', day], tyden: ['t.due_date>=? AND t.due_date<?', day, addDays(day, 8)] }[q.get('due')];
  if (due) { where.push(due[0]); args.push(...due.slice(1)); }
  if (q.get('by')) { where.push('t.created_by=?'); args.push(q.get('by')); }
  const cond = where.join(' AND ');
  let [tasks, people] = await Promise.all([
    all(db.prepare(`${TASK} WHERE ${cond} ORDER BY t.due_date ${st === 'otevreny' ? 'ASC' : 'DESC'} LIMIT ${words.length ? 5000 : 500}`).bind(...args)),
    all(db.prepare(`SELECT p.company_id, p.name, p.do_not_contact, ${PHONE} phone FROM contacts p WHERE p.former=0 AND p.company_id IN (SELECT t.company_id FROM tasks t JOIN companies c ON c.id=t.company_id WHERE ${cond}) ORDER BY p.is_main DESC, p.name`).bind(...args)),
  ]);
  const by = Map.groupBy(people, (p) => p.company_id); tasks.forEach((t) => (t.contact = by.get(t.company_id)?.[0] ?? null));
  // Hledá se bez diakritiky v úkolu, firmě, IČO, kontaktu, jednání i jménu zadavatele.
  const name = (x) => users.find((u) => u.id === x)?.name;
  if (words.length) tasks = tasks.filter((t) => { const text = fold([t.title, t.description, t.company, t.ico, t.activity, t.contact?.name, t.contact?.phone?.replace(/\s/g, ''), name(t.created_by), name(t.assignee_id)].join(' ')); return words.every((w) => text.includes(w)); }).slice(0, 500);
  return { scope, tasks: withFiles(tasks) };
}

/** Slevy zákazníků proti našim zásilkám za měsíc. Průměr vážený zásilkami říká, kolik slevy doopravdy rozdáváme. */
function discountsOf(companies) {
  const all = companies.filter(served), rows = all.filter((c) => c.discount != null).map((c) => ({ id: c.id, name: c.name, owner_id: c.owner_id, discount: c.discount, ours: c.ours })), sized = rows.filter((r) => r.ours > 0), volume = sized.reduce((n, r) => n + r.ours, 0);
  return { rows, missing: all.length - rows.length, average: rows.length ? rows.reduce((n, r) => n + r.discount, 0) / rows.length : null, weighted: volume ? sized.reduce((n, r) => n + r.discount * r.ours, 0) / volume : null };
}
/** Čísla pro grafy na Přehledu: za celý tým i za jednoho člověka. */
function figures(companies, day) {
  const gaps = Object.entries(GAPS).map(([key, [who, has]]) => { const some = companies.filter(who); return { key, all: some.length, done: some.filter(has).length }; });
  const statuses = Object.keys(ENUMS.status).map((k) => { const rows = companies.filter((c) => c.status === k); return { key: k, count: rows.length, size: rows.reduce((n, c) => n + (c.size_month ?? 0), 0) }; });
  return { gaps, statuses, month: monthTotal(companies.map((c) => c.perf), day), last: sumPerf(companies.map((c) => c.last)), discounts: discountsOf(companies) };
}
/** Totéž po lidech. Firmy patří obchodníkovi, úkoly řešiteli a schůzky tomu, kdo je vede, takže součet lidí dá čísla týmu. */
function byPerson(users, ids, day, { companies, tasks, meetings, unrecorded, silent }) {
  const [firms, quiet] = [companies, silent].map((x) => Map.groupBy(x, (c) => c.owner_id ?? '')), work = Map.groupBy(tasks, (t) => t.assignee_id ?? ''), [plan, open] = [meetings, unrecorded].map((x) => Map.groupBy(x, (a) => a.lead_id ?? ''));
  const reps = users.filter((u) => u.active && u.role === 'obchodnik' && (!ids || ids.includes(u.id))).map((u) => u.id), n = (map, id) => map.get(id)?.length ?? 0;
  return [...new Set([...reps, ...[firms, work, plan, open].flatMap((m) => [...m.keys()])])].map((id) => { const mine = work.get(id) ?? [], late = mine.filter((t) => t.due_date < day).length;
    return { id, companies: n(firms, id), ...figures(firms.get(id) ?? [], day), work: { late, next: mine.length - late, meetings: n(plan, id), unrecorded: n(open, id), silent: n(quiet, id) } }; });
}
async function dashboard(db, users, me, q) {
  await topUp(db);
  // Obchodník vidí své, manažer své lidi, admin všechno. Úkoly a schůzky na dva týdny dopředu.
  const { scope, ids } = await owners(db, users, me, q), day = today(), week = addDays(day, 15);
  const own = (col) => (ids ? `${col} ${inList}` : '1=1'), arg = ids ? [JSON.stringify(ids)] : [];
  const owner = q.get('owner'), belongs = (id) => !owner || (id ?? 'nikdo') === owner, picked = ['status', 'segment', 'region', 'industry'].filter((k) => q.get(k)), list = new URLSearchParams({ scope }); picked.forEach((k) => list.set(k, q.get(k)));
  let [{ companies, regions, industries }, tasks, meetings, unrecorded, docs] = await Promise.all([
    companyList(db, users, me, list),
    all(db.prepare(`${TASK} WHERE c.archived=0 AND t.status='otevreny' AND t.due_date<? AND ${own('t.assignee_id')} ORDER BY t.due_date LIMIT 1000`).bind(week, ...arg)),
    all(db.prepare(`${ACT} WHERE c.archived=0 AND a.status='planovano' AND a.starts_at>=? AND a.starts_at<? AND ${own('a.lead_id')} ORDER BY a.starts_at LIMIT 1000`).bind(now(), week, ...arg)),
    all(db.prepare(`${ACT} WHERE c.archived=0 AND a.status='planovano' AND a.starts_at<? AND ${own('a.lead_id')} ORDER BY a.starts_at LIMIT 1000`).bind(now(), ...arg)),
    all(db.prepare(`SELECT d.id, d.company_id, d.title, d.kind, d.valid_to, c.owner_id, c.name company FROM documents d JOIN companies c ON c.id=d.company_id WHERE c.archived=0 AND d.valid_to>=? AND d.valid_to<=? AND ${own('c.owner_id')} ORDER BY d.valid_to LIMIT 100`).bind(day, addDays(day, 60), ...arg)),
  ]);
  // Filtr firem platí i pro úkoly, schůzky a dokumenty. Vybraný obchodník: jeho firmy, úkoly, které řeší, a schůzky, které vede.
  if (picked.length) { const ids = new Set(companies.map((c) => c.id)), keep = (r) => ids.has(r.company_id); [tasks, meetings, unrecorded, docs] = [tasks, meetings, unrecorded, docs].map((x) => x.filter(keep)); }
  if (owner) { companies = companies.filter((c) => belongs(c.owner_id)); tasks = tasks.filter((t) => belongs(t.assignee_id)); [meetings, unrecorded] = [meetings, unrecorded].map((x) => x.filter((a) => belongs(a.lead_id))); const ids = new Set(companies.map((c) => c.id)); docs = docs.filter((x) => ids.has(x.company_id)); }
  await withContract(db, companies); const limit = addDays(day, -60);
  const silent = companies.filter((c) => !['odmitnuto', 'byvaly'].includes(c.status) && !c.next_meeting && !c.next_task && (!c.last_contact || c.last_contact.slice(0, 10) < limit))
    .sort((x, y) => (x.last_contact ?? '').localeCompare(y.last_contact ?? ''));
  const expired = companies.filter((c) => served(c) && c.expired).map((c) => ({ id: c.id, name: c.name, owner_id: c.owner_id, ours: c.ours, ...c.expired })).sort((x, y) => x.days - y.days);
  withFiles(tasks); await withContacts(db, 'activity_contacts', 'activity_id', meetings);
  // Nadřízený vidí souhrn za tým a každé číslo umí rozpadnout na lidi. S vybraným obchodníkem se dívá na jednoho člověka.
  const lead = me.role !== 'obchodnik' && !owner && (!ids || users.some((u) => u.active && u.manager_id === me.id));
  return { scope, today: day, regions, industries, tasks, meetings, unrecorded, docs, expired, silent, ...figures(companies, day), people: lead ? byPerson(users, ids, day, { companies, tasks, meetings, unrecorded, silent }) : null };
}

/* ---------- košíky e-shopů ---------- */
async function withOffers(db, obs) {
  const offers = await all(db.prepare(`SELECT * FROM offers WHERE observation_id ${inList} ORDER BY position`).bind(JSON.stringify(obs.map((o) => o.id))));
  const map = Map.groupBy(offers, (o) => o.observation_id);
  obs.forEach((o) => (o.offers = map.get(o.id) ?? []));
  obs.forEach((o) => {
    const prev = obs.filter((p) => p.eshop_id === o.eshop_id && p.country === o.country && p.observed_at < o.observed_at).sort((x, y) => y.observed_at.localeCompare(x.observed_at))[0];
    o.previous_at = prev?.observed_at ?? null; o.changes = prev ? compareOffers(prev.offers, o.offers) : [];
  });
  return obs;
}
async function eshopList(db, users, me, q) {
  const { scope, ids } = await owners(db, users, me, q);
  const eshops = await all(db.prepare(`SELECT e.*, c.name company, c.owner_id, c.status company_status FROM eshops e JOIN companies c ON c.id=e.company_id WHERE c.archived=0 ${ids ? `AND c.owner_id ${inList}` : ''} ORDER BY e.name LIMIT 500`).bind(...(ids ? [JSON.stringify(ids)] : [])));
  // Stačí dvě poslední pozorování každého košíku a země.
  const obs = await withOffers(db, await all(db.prepare(`SELECT * FROM (SELECT o.*, ROW_NUMBER() OVER (PARTITION BY eshop_id, country ORDER BY observed_at DESC) n FROM observations o WHERE eshop_id ${inList}) WHERE n<=2 ORDER BY observed_at DESC`).bind(JSON.stringify(eshops.map((e) => e.id)))));
  eshops.forEach((e) => (e.latest = obs.filter((o) => o.eshop_id === e.id && o.n === 1)));
  return { scope, eshops };
}

async function addObservation(db, me, body) {
  const e = await db.prepare('SELECT e.*, c.owner_id, c.name company FROM eshops e JOIN companies c ON c.id=e.company_id WHERE e.id=?').bind(String(body.eshop_id ?? '')).first();
  if (!e) bad('E-shop neexistuje.');
  const country = String(body.country ?? '').trim().toUpperCase(), at = String(body.observed_at ?? '');
  if (!/^[A-Z]{2}$/.test(country)) bad('Zadejte dvoupísmenný kód země, například CZ.', { field: 'country' });
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(at) || isNaN(Date.parse(at))) bad('Zadejte datum a čas kontroly.', { field: 'observed_at' });
  if (at > now()) bad('Čas kontroly nemůže být v budoucnosti.', { field: 'observed_at' });
  const offers = (Array.isArray(body.offers) ? body.offers : []).filter((o) => String(o?.carrier ?? '').trim()).slice(0, 40).map((o, i) => {
    const price = o.price === '' || o.price == null ? null : /^\s*zdarma\s*$/i.test(o.price) ? 0 : Number(String(o.price).replace(/\s/g, '').replace(',', '.'));
    if (price != null && !(price >= 0 && price < 1e6)) bad(`Cena u položky ${i + 1} není platné číslo.`);
    const cur = String(o.currency || 'CZK').toUpperCase();
    if (!/^[A-Z]{3}$/.test(cur)) bad(`Měna u položky ${i + 1} není platná.`);
    return { position: i + 1, carrier: String(o.carrier).trim().slice(0, 100), method: String(o.method ?? '').trim().slice(0, 100) || null, price, currency: cur, ours: o.ours ? 1 : 0, logo: o.logo ? 1 : 0, presentation: String(o.presentation ?? '').trim().slice(0, 300) || null };
  });
  if (!offers.length) bad('Přidejte alespoň jednu možnost dopravy.');
  const prev = await db.prepare('SELECT * FROM observations WHERE eshop_id=? AND country=? AND observed_at<? ORDER BY observed_at DESC LIMIT 1').bind(e.id, country, at).first();
  const changes = prev ? compareOffers(await all(db.prepare('SELECT * FROM offers WHERE observation_id=? ORDER BY position').bind(prev.id)), offers) : [];
  const oid = id();
  const st = [db.prepare('INSERT INTO observations (id, company_id, eshop_id, country, observed_at, note, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)').bind(oid, e.company_id, e.id, country, at, String(body.note ?? '').trim().slice(0, 5000) || null, me.id, utc())];
  for (const o of offers) st.push(db.prepare('INSERT INTO offers (observation_id, position, carrier, method, price, currency, ours, logo, presentation) VALUES (?,?,?,?,?,?,?,?,?)').bind(oid, o.position, o.carrier, o.method, o.price, o.currency, o.ours, o.logo, o.presentation));
  st.push(auditStmt(db, 'observations', oid, e.company_id, 'vytvoreno', me.id, { eshop: [null, e.name], country: [null, country], observed_at: [null, at] }));
  if (changes.length && e.owner_id) st.push(notifyStmt(db, { user_id: e.owner_id, company_id: e.company_id, kind: 'kosik', text: `Změna v košíku ${e.name} (${country}), kontrola ${at.replace('T', ' ')}: ${changes.slice(0, 5).map((c) => c.text).join('; ')}` }));
  await db.batch(st);
  return { id: oid, changes };
}

/* ---------- předání firem ---------- */
async function handover(db, users, me, body) {
  if (me.role === 'obchodnik') throw new HttpError(403, 'Firmy může předat jen manažer nebo admin.');
  const ids = [...new Set((Array.isArray(body.company_ids) ? body.company_ids : []).map(String))].slice(0, 2000), J = JSON.stringify(ids);
  const to = users.find((u) => u.id === body.to_id && u.active);
  if (!to) bad('Vyberte aktivního obchodníka, který firmy převezme.', { field: 'to_id' });
  const own = 'company_id=c.id AND';
  const companies = await all(db.prepare(`SELECT c.id, c.name, c.owner_id,
    (SELECT COUNT(*) FROM tasks t WHERE t.${own} status='otevreny' AND assignee_id=c.owner_id) tasks,
    (SELECT COUNT(*) FROM activities a WHERE a.${own} status='planovano' AND lead_id=c.owner_id) meetings
    FROM companies c WHERE c.id ${inList} AND c.owner_id IS NOT ? ORDER BY c.name`).bind(J, to.id));
  if (!companies.length) bad('Není co předat: vyberte firmy, které má někdo jiný nebo které ještě nikdo nemá.');
  if (body.preview) return { companies };
  const reason = String(body.reason ?? '').trim().slice(0, 1000);
  if (!reason) bad('Uveďte důvod předání.', { field: 'reason' });
  const K = JSON.stringify(companies.map((c) => c.id)), ts = utc();
  const oldOwner = (t) => `(SELECT owner_id FROM companies WHERE id=${t}.company_id)`;
  await db.batch([
    // Autoři minulých záznamů se nemění, přechází jen otevřená práce dosavadního obchodníka.
    db.prepare(`UPDATE tasks SET assignee_id=?, updated_by=?, updated_at=?, version=version+1 WHERE status='otevreny' AND company_id ${inList} AND assignee_id=${oldOwner('tasks')}`).bind(to.id, me.id, ts, K),
    db.prepare(`UPDATE activities SET lead_id=?, updated_by=?, updated_at=? WHERE status='planovano' AND company_id ${inList} AND lead_id=${oldOwner('activities')}`).bind(to.id, me.id, ts, K),
    db.prepare(`UPDATE agreements SET lead_id=?, updated_by=?, updated_at=? WHERE active=1 AND company_id ${inList} AND lead_id=${oldOwner('agreements')}`).bind(to.id, me.id, ts, K),
    db.prepare(`INSERT INTO handovers (id, company_id, from_id, to_id, reason, created_by, created_at) SELECT lower(hex(randomblob(8))), id, owner_id, ?, ?, ?, ? FROM companies WHERE id ${inList}`).bind(to.id, reason, me.id, ts, K),
    db.prepare(`INSERT INTO audit (entity, entity_id, company_id, action, user_id, at, changes) SELECT 'companies', id, id, 'predano', ?, ?, json_object('owner_id', json_array(owner_id, ?), 'duvod', json_array(NULL, ?)) FROM companies WHERE id ${inList}`).bind(me.id, ts, to.id, reason, K),
    db.prepare(`UPDATE companies SET owner_id=?, updated_by=?, updated_at=?, version=version+1 WHERE id ${inList}`).bind(to.id, me.id, ts, K),
    notifyStmt(db, { user_id: to.id, company_id: companies.length === 1 ? companies[0].id : null, kind: 'firma', text: companies.length === 1 ? `Převzali jste firmu ${companies[0].name}` : `Převzali jste firmy (${companies.length}): ${companies.slice(0, 5).map((c) => c.name).join(', ')}${companies.length > 5 ? '…' : ''}` }),
  ]);
  return { moved: companies.length };
}

/* ---------- trh a tým ---------- */
async function market(db, users, me, q) {
  if (!q.get('scope')) q.set('scope', 'vse');
  const { scope, companies } = await companyList(db, users, me, q), day = today(), since = addDays(day, -30), old = addDays(day, -60);
  const acts = await all(db.prepare("SELECT lead_id, COUNT(*) n FROM activities WHERE status='probehlo' AND reached=1 AND starts_at>=? GROUP BY lead_id").bind(since));
  const late = await all(db.prepare("SELECT assignee_id, COUNT(*) n FROM tasks WHERE status='otevreny' AND due_date<? GROUP BY assignee_id").bind(day));
  const sum = (rows) => {
    return { count: rows.length, customers: rows.filter((c) => c.status === 'zakaznik').length, open: rows.filter((c) => ['potencialni', 'jednani'].includes(c.status)).length,
      silent: rows.filter((c) => !c.last_contact || c.last_contact.slice(0, 10) < old).length, size: rows.reduce((s, c) => s + (c.size_month ?? 0), 0), unknown: rows.filter((c) => c.size_month == null).length, share: sumShare(rows.map((c) => c.market)), ...sumPerf(rows.map((c) => c.perf)) };
  };
  const group = (key) => [...Map.groupBy(companies, (c) => c[key] || '')].map(([k, rows]) => ({ key: k, ...sum(rows) })).sort((x, y) => y.count - x.count);
  const people = [...Map.groupBy(companies, (c) => c.owner_id ?? '')].map(([k, rows]) => ({ key: k, ...sum(rows), contacts30: acts.find((x) => x.lead_id === k)?.n ?? 0, overdue: late.find((x) => x.assignee_id === k)?.n ?? 0 })).sort((x, y) => y.count - x.count);
  return { scope, all: sum(companies), status: group('status'), region: group('region'), industry: group('industry'), segment: group('segment'), people, unassigned: companies.filter((c) => !c.owner_id) };
}

/* ---------- upozornění, hledání, správa ---------- */
async function notifications(db, me) {
  const day = today();
  const due = await all(db.prepare("SELECT t.id, t.title, t.due_date, t.remind_date, t.company_id, c.name company FROM tasks t JOIN companies c ON c.id=t.company_id WHERE t.assignee_id=?1 AND t.status='otevreny' AND (t.due_date<?2 OR t.remind_date<=?2) LIMIT 200").bind(me.id, day));
  const st = due.map((t) => t.due_date < day
    ? notifyStmt(db, { user_id: me.id, company_id: t.company_id, task_id: t.id, kind: 'termin', text: `Po termínu: ${t.title} (${t.company})`, dedupe: `late:${me.id}:${t.id}:${t.due_date}` })
    : notifyStmt(db, { user_id: me.id, company_id: t.company_id, task_id: t.id, kind: 'termin', text: `Připomínka: ${t.title} (${t.company})`, dedupe: `remind:${me.id}:${t.id}:${t.remind_date}` }));
  if (st.length) await db.batch(st);
  // Po splnění nebo předání úkolu se jeho upozornění už neukazuje.
  const rows = await all(db.prepare("SELECT n.* FROM notifications n LEFT JOIN tasks t ON t.id=n.task_id WHERE n.user_id=? AND (n.task_id IS NULL OR (t.status='otevreny' AND t.assignee_id=n.user_id)) ORDER BY n.created_at DESC LIMIT 60").bind(me.id));
  return { notifications: rows, unread: rows.filter((n) => !n.read_at).length };
}

async function admin(db, me, team) {
  // Vedoucí vidí jen to, co se týká jeho lidí.
  const T = team && JSON.stringify([me.id, ...team]), only = (sql) => (team ? sql : ''), run = (sql) => all(team ? db.prepare(sql).bind(T) : db.prepare(sql));
  const [covers, audit, handovers, load, unassigned, passwords] = await Promise.all([
    run(`SELECT * FROM covers ${only('WHERE user_id IN (SELECT value FROM json_each(?1))')} ORDER BY date_from DESC`),
    run(`SELECT a.*, c.name company FROM audit a LEFT JOIN companies c ON c.id=a.company_id WHERE a.entity<>'pricelist' ${only('AND a.user_id IN (SELECT value FROM json_each(?1))')} ORDER BY a.id DESC LIMIT 150`),
    run(`SELECT h.*, c.name company FROM handovers h JOIN companies c ON c.id=h.company_id ${only('WHERE h.from_id IN (SELECT value FROM json_each(?1)) OR h.to_id IN (SELECT value FROM json_each(?1))')} ORDER BY h.created_at DESC LIMIT 50`),
    run(`SELECT owner_id, COUNT(*) n, group_concat(id) ids FROM companies WHERE archived=0 ${only('AND owner_id IN (SELECT value FROM json_each(?1))')} GROUP BY owner_id`),
    team ? [] : all(db.prepare('SELECT id, name, region, size_month FROM companies WHERE archived=0 AND owner_id IS NULL ORDER BY size_month DESC')),
    run(`SELECT user_id, set_at FROM passwords ${only('WHERE user_id IN (SELECT value FROM json_each(?1))')}`),
  ]);
  audit.forEach((x) => (x.changes = JSON.parse(x.changes)));
  const segments = team ? null : await all(db.prepare(`SELECT ${SEGMENT} id, COUNT(*) n, SUM(${OURS} IS NULL) manual FROM companies c WHERE c.archived=0 GROUP BY 1`));
  return { covers, audit, handovers, load, unassigned, passwords, segments };
}

// Nová firma: nejdřív kontrola, zda ji už nemáme. again = znovu načíst údaje firmy, kterou máme.
async function ares(db, ico, again) {
  if (!/^\d{8}$/.test(ico ?? '')) bad('IČO musí mít 8 číslic.', { field: 'ico' });
  const dup = !again && await db.prepare('SELECT c.id, c.name, u.name owner FROM companies c LEFT JOIN users u ON u.id=c.owner_id WHERE ico=?').bind(ico).first();
  return dup ? { existing: dup } : register(ico);
}

/* ---------- soubory ---------- */
async function addFile(req, db, me, q) {
  const target = q.get('target'), tid = q.get('id') ?? '', name = (q.get('name') || 'soubor').slice(0, 200);
  if (!FILE_TARGETS.includes(target)) bad('Neplatné místo pro soubor.');
  const tooBig = () => { throw new HttpError(413, 'Soubor je větší než 8 MB. Větší nahrávky půjdou uložit po zapnutí úložiště R2.'); };
  if (Number(req.headers.get('content-length')) > MAX_FILE) tooBig();
  const row = await db.prepare(`SELECT ${target === 'companies' ? 'id' : 'company_id'} cid FROM ${target} WHERE id=?`).bind(tid).first();
  if (!row) throw new HttpError(404, 'Záznam, ke kterému soubor patří, neexistuje.');
  const { s } = await db.prepare('SELECT IFNULL(SUM(size),0) s FROM files').first();
  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length) bad('Soubor je prázdný.');
  if (buf.length > MAX_FILE) tooBig();
  if (s + buf.length > MAX_TOTAL) throw new HttpError(507, 'Úložiště souborů je plné.');
  const fid = id();
  for (let i = 0; i * CHUNK < buf.length; i++) await db.prepare('INSERT INTO file_chunks (file_id, idx, data) VALUES (?,?,?)').bind(fid, i, buf.subarray(i * CHUNK, (i + 1) * CHUNK).toString('base64')).run();
  await db.batch([
    db.prepare('INSERT INTO files (id, company_id, target, target_id, name, mime, size, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)').bind(fid, row.cid, target, tid, name, (req.headers.get('content-type') || '').slice(0, 100), buf.length, me.id, utc()),
    auditStmt(db, 'files', fid, row.cid, 'vytvoreno', me.id, { name: [null, name] }),
  ]);
  return { id: fid };
}
/** Audit smluv: zákazníci a firmy s platnou smlouvou, u každé stav krytí a její smlouvy se soubory. */
async function contracts(db, users, me, q) {
  const { scope, companies } = await companyList(db, users, me, new URLSearchParams({ scope: q.get('scope') || 'vse' })), day = today(), J = JSON.stringify(companies.map((c) => c.id));
  const [docs, files] = await Promise.all([
    all(db.prepare("SELECT id, company_id, title, valid_from, valid_to FROM documents WHERE kind='smlouva' AND company_id IN (SELECT value FROM json_each(?)) ORDER BY valid_from").bind(J)),
    all(db.prepare("SELECT f.id, f.target_id, f.name FROM files f JOIN documents d ON d.id=f.target_id WHERE f.target='documents' AND d.kind='smlouva' ORDER BY f.created_at")),
  ]);
  const byF = Map.groupBy(files, (f) => f.target_id), byC = Map.groupBy(docs, (d) => d.company_id);
  const rows = companies.map((c) => { const mine = (byC.get(c.id) ?? []).map((d) => ({ ...d, files: byF.get(d.id) ?? [] })); return { id: c.id, name: c.name, ico: c.ico, status: c.status, owner_id: c.owner_id, docs: mine, ...contractState(mine, day) }; })
    .filter((c) => c.status === 'zakaznik' || ['plati', 'konci', 'budouci'].includes(c.state));
  return { scope, today: day, rows };
}
async function getFile(db, fid, view) {
  const file = await db.prepare('SELECT * FROM files WHERE id=?').bind(fid).first();
  if (!file) throw new HttpError(404, 'Soubor neexistuje.');
  const n = Math.ceil(file.size / CHUNK), parts = [];
  for (let i = 0; i < n; i++) parts.push(Buffer.from((await db.prepare('SELECT data FROM file_chunks WHERE file_id=? AND idx=?').bind(fid, i).first()).data, 'base64'));
  // Náhled v prohlížeči jen pro skutečné PDF.
  if (view && parts[0]?.subarray(0, 5).toString('latin1') === '%PDF-') return new Response(Buffer.concat(parts), { headers: { 'content-type': 'application/pdf', 'x-content-type-options': 'nosniff', 'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`, 'cache-control': 'private, no-store' } });
  // Obrázek se ukáže v prohlížeči, jen když jím podle prvních bajtů opravdu je.
  const head = parts[0]?.subarray(0, 12).toString('latin1') ?? '', image = head.startsWith('\x89PNG') ? 'png' : head.startsWith('\xff\xd8\xff') ? 'jpeg' : /^GIF8[79]a/.test(head) ? 'gif' : /^RIFF[^]{4}WEBP/.test(head) ? 'webp' : null;
  if (view && image) return new Response(Buffer.concat(parts), { headers: { 'content-type': 'image/' + image, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'", 'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`, 'cache-control': 'private, max-age=600' } });
  // Jinak vždy jako stažení, aby se nahraný obsah nemohl spustit pod adresou aplikace.
  return new Response(Buffer.concat(parts), { headers: { 'content-type': 'application/octet-stream', 'x-content-type-options': 'nosniff', 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`, 'cache-control': 'private, no-store' } });
}
