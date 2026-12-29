// Vytvoří .seed.sql se SMYŠLENÝMI daty. POZOR: při spuštění smaže všechna data v cílové databázi.
import { writeFileSync } from 'node:fs';
import { addDays, today, fold } from '../src/lib.js';
import { weekly, monthly } from '../public/js/recurrence.js';
import { demoMonthly } from './demo-monthly.mjs';
import { demoMix } from './demo-mix.mjs';

let s = 20261229;
const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)], int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), chance = (p) => rnd() < p;
const day = today(), year = Number(day.slice(0, 4)), out = [], n = {};
const D = (k) => addDays(day, k), key = (p) => p + String((n[p] = (n[p] ?? 0) + 1)).padStart(4, '0');
const workday = (k) => { let d = D(k); while ([0, 6].includes(new Date(d).getUTCDay())) d = addDays(d, k < 0 ? -1 : 1); return d; };
const lit = (v) => (v == null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`);
const raw = (t, o) => out.push(`INSERT INTO ${t} (${Object.keys(o).join(',')}) VALUES (${Object.values(o).map(lit).join(',')});`);
const put = (t, o, by, at) => { raw(t, { ...o, created_by: by, created_at: at + 'T08:00:00.000Z', updated_by: by, updated_at: at + 'T08:00:00.000Z' }); return o.id; };

for (const t of ['notifications', 'audit', 'handovers', 'file_chunks', 'files', 'offers', 'observations', 'eshops', 'documents', 'notes', 'tasks', 'points', 'activity_contacts', 'activities', 'agreement_contacts', 'agreements', 'carriers', 'yearly', 'monthly', 'mix', 'pickups', 'sites', 'contact_channels', 'contacts', 'companies', 'covers']) out.push(`DELETE FROM ${t};`);
out.push('UPDATE users SET manager_id=NULL;', 'DELETE FROM users;');

const users = [['dvorakova', 'Helena Dvořáková', 'vedeni', null, 'Celá ČR'], ['kral', 'Martin Král', 'vedouci', 'dvorakova', 'Čechy'], ['vesela', 'Jana Veselá', 'vedouci', 'dvorakova', 'Morava'],
  ['novakova', 'Eva Nováková', 'obchodnik', 'kral', 'Praha'], ['svoboda', 'Petr Svoboda', 'obchodnik', 'kral', 'Západní Čechy'], ['urban', 'Filip Urban', 'obchodnik', 'kral', 'Východní Čechy'],
  ['mala', 'Lucie Malá', 'obchodnik', 'vesela', 'Jižní Morava'], ['benes', 'Ondřej Beneš', 'obchodnik', 'vesela', 'Severní Morava'],
  ['dostalova', 'Klára Dostálová', 'podpora', null, 'Celá ČR'], ['riha', 'Pavel Říha', 'spravce', null, 'Celá ČR']];
users.forEach(([id, name, role, manager_id, region], i) => put('users', { id, name, role, manager_id, region, email: `${id}@firma.example`, phone: `+420 600 000 ${String(100 + i)}` }, 'riha', D(-400)));

const regionOf = { novakova: 'Praha', svoboda: 'Plzeňský kraj', urban: 'Královéhradecký kraj', mala: 'Jihomoravský kraj', benes: 'Moravskoslezský kraj', dvorakova: 'Praha' };
const names = [['Lipa obchod', 'Domácnost a zahrada', 'novakova', 'zakaznik'], ['Knihy U Mostu', 'Knihy a hračky', 'novakova', 'zakaznik'], ['Vltavín sport', 'Sport', 'novakova', 'jednani'], ['Kavárna Zrnko', 'Potraviny', 'novakova', 'potencialni'], ['Modrý šuplík', 'Nábytek', 'novakova', 'potencialni'], ['Bylinkář', 'Kosmetika a zdraví', 'novakova', 'byvaly'], ['Papír a pero', 'Kancelářské potřeby', 'novakova', 'zakaznik'],
  ['Západní dílna', 'Nářadí', 'svoboda', 'zakaznik'], ['Pivní sklo', 'Domácnost a zahrada', 'svoboda', 'zakaznik'], ['Škodílek autodíly', 'Autodíly', 'svoboda', 'jednani'], ['Radbuza móda', 'Móda', 'svoboda', 'potencialni'], ['Kolo za kolem', 'Sport', 'svoboda', 'odmitnuto'], ['Tichá zahrada', 'Domácnost a zahrada', 'svoboda', 'potencialni'],
  ['Hračky Orlík', 'Knihy a hračky', 'urban', 'zakaznik'], ['Orlická vlna', 'Móda', 'urban', 'zakaznik'], ['Elektro Labe', 'Elektronika', 'urban', 'jednani'], ['Podkrkonošské čaje', 'Potraviny', 'urban', 'potencialni'], ['Svět šroubků', 'Nářadí', 'urban', 'zakaznik'],
  ['Moravské víno domů', 'Potraviny', 'mala', 'zakaznik'], ['Brněnská optika', 'Kosmetika a zdraví', 'mala', 'zakaznik'], ['Pálava bio', 'Potraviny', 'mala', 'jednani'], ['Špilberk games', 'Elektronika', 'mala', 'jednani'], ['Látky Svratka', 'Móda', 'mala', 'potencialni'], ['Tlapka a drápek', 'Chovatelské potřeby', 'mala', 'zakaznik'], ['Dětský koutek', 'Knihy a hračky', 'mala', 'odmitnuto'],
  ['Ostravské světlo', 'Elektronika', 'benes', 'zakaznik'], ['Beskyd outdoor', 'Sport', 'benes', 'zakaznik'], ['Železná krása', 'Sport', 'benes', 'jednani'], ['Slezská pekařka', 'Potraviny', 'benes', 'potencialni'], ['Voňavá skříň', 'Kosmetika a zdraví', 'benes', 'byvaly'],
  ['Velký košík', 'Smíšené zboží', 'dvorakova', 'jednani'],
  ['Nový domov online', 'Nábytek', null, 'potencialni'], ['Zelený batoh', 'Sport', null, 'potencialni'], ['Tiskárna Písmeno', 'Kancelářské potřeby', null, 'potencialni'], ['Rychlé brýle', 'Kosmetika a zdraví', null, 'potencialni'], ['Farmářská bedýnka', 'Potraviny', null, 'potencialni']];
const first = ['Alena', 'Jakub', 'Monika', 'David', 'Zuzana', 'Radek', 'Ivana', 'Michal', 'Tereza', 'Roman'], last = ['Horák', 'Bartoš', 'Vlček', 'Kučera', 'Pokorný', 'Hájek', 'Marek', 'Fiala', 'Sedláček', 'Kolář'];
const female = (x) => (/ý$/.test(x) ? x.slice(0, -1) + 'á' : /ek$/.test(x) ? x.slice(0, -2) + 'ková' : x + 'ová');
const jobs = [['Jednatel', 'rozhoduje'], ['Vedoucí nákupu', 'vyjednava'], ['Vedoucí skladu', 'pouziva'], ['Finanční ředitel', 'posuzuje']];
const topics = ['Vyhodnocení čtvrtletí a plán objemů', 'Zavedení výdejních boxů', 'Změna času svozu', 'Podmínky vánoční sezóny', 'Nový ceník od ledna', 'Pozice naší služby v košíku', 'Reklamace poškozených zásilek', 'Doručování na Slovensko'];
const pointTexts = ['Zákazník chce posunout svoz na 17:30.', 'Zvažují přesun části zásilek od konkurence do boxů.', 'Potřebují podklady pro jednatele do konce měsíce.', 'V košíku nás přesunou na druhé místo, pokud dodáme nové logo.', 'Spokojenost s dobou doručení, výhrady k balení vratek.', 'Chtějí cenu pro objem nad 3 000 zásilek měsíčně.'];
const taskTexts = ['Poslat návrh ceny pro vyšší objem', 'Ověřit možnost pozdějšího svozu', 'Dodat logo a texty do košíku', 'Domluvit schůzku s jednatelem', 'Připravit srovnání nákladů na dopravu', 'Zaslat podklady k doručování na Slovensko'];
const rivals = ['RychloBox', 'Modrý kurýr', 'Poštovní balík', 'Expres Doma'];
const ours = 'Naše služba';

names.forEach(([name, industry, owner, status], i) => {
  const cid = key('f'), by = owner ?? 'kral', since = D(-int(200, 380)), slug = fold(name).replace(/[^a-z]+/g, '-'), region = regionOf[owner] ?? pick(Object.values(regionOf));
  const ico = '990' + String(10000 + i * 37), sum = [...ico.slice(0, 7)].reduce((x, c, k) => x + c * (8 - k), 0), ok = (11 - (sum % 11)) % 10;
  const fake = Number(ico[7]) === ok ? ico.slice(0, 7) + ((ok + 1) % 10) : ico; // úmyslně neplatná kontrolní číslice, aby nešlo o skutečnou firmu
  const web = `https://${slug}.example`;
  const big = name === 'Velký košík', total = big ? 2400000 : int(4, 160) * 1000;
  put('companies', { id: cid, ico: fake, name, status, owner_id: owner, industry, size_month: Math.round(total / 12), region, address: `${pick(['Lipová', 'Nádražní', 'Zahradní', 'Dlouhá'])} ${int(1, 90)}, ${region}`, web,
    service_level: status === 'zakaznik' ? pick(['zakladni', 'standardni', 'klicova']) : null, rating: int(2, 5), important: chance(0.3) ? pick(['Volat jen dopoledne.', 'Rozhoduje jednatel, nákup jen připravuje podklady.', 'V prosinci neplánovat schůzky, mají špičku.']) : null,
    services_note: status === 'zakaznik' ? pick(['Doručení na výdejní místa, dobírka.', 'Výdejní místa i na adresu, vratky zdarma.', 'Na adresu, večerní doručení.']) : null, destinations_note: pick(['Převážně Česko, asi 15 % Slovensko.', 'Jen Česko.', 'Česko a Slovensko, zkoušejí Polsko.']),
    status_note: status === 'odmitnuto' ? 'Zůstávají u současného dopravce, smlouva jim končí příští rok.' : status === 'byvaly' ? 'Přešli ke konkurenci kvůli ceně.' : null, return_date: status === 'odmitnuto' ? D(int(3, 60)) : null,
    search: fold([name, fake, web, region, industry].join(' ')) }, by, since);
  raw('audit', { entity: 'companies', entity_id: cid, company_id: cid, action: 'vytvoreno', user_id: by, at: since + 'T08:00:00.000Z', changes: JSON.stringify({ name: [null, name], status: [null, 'potencialni'] }) });

  const people = [];
  for (let k = 0; k < (owner ? int(1, 3) : 1); k++) {
    const f = int(0, 9), l = last[int(0, 9)], full = `${first[f]} ${f % 2 ? l : female(l)}`, [position, decision_role] = jobs[k], pid = key('k'), mail = `${fold(full).replace(' ', '.')}@${slug}.example`, tel = `+420 600 ${int(100, 999)} ${int(100, 999)}`;
    put('contacts', { id: pid, company_id: cid, name: full, position, decision_role, is_main: k ? 0 : 1, search: fold([full, position, tel, tel.replaceAll(' ', ''), mail].join(' ')) }, by, since);
    raw('contact_channels', { contact_id: pid, kind: 'telefon', value: tel, position: 0 }); raw('contact_channels', { contact_id: pid, kind: 'email', value: mail, position: 0 });
    if (chance(0.4)) raw('contact_channels', { contact_id: pid, kind: 'whatsapp', value: tel, position: 0 });
    people.push(pid);
  }
  const site = put('sites', { id: key('m'), company_id: cid, name: 'Hlavní sklad', kind: 'sklad', address: `Skladová ${int(1, 40)}, ${region}` }, by, since);
  if (status === 'zakaznik') put('pickups', { id: key('v'), company_id: cid, site_id: site, first_date: since.slice(0, 10), frequency: 'FREQ=WEEKLY;INTERVAL=1;BYDAY=' + pick(['MO,TU,WE,TH,FR', 'MO,WE,FR', 'MO,TU,WE,TH,FR,SA']), vehicle: pick(['dodavka', 'nakladni75', 'nakladni12']), time_from: '15:00', time_to: pick(['16:00', '17:30']) }, by, since);
  const now = owner ? int(15, 70) / 100 : 0;
  for (const [y, k] of [[year - 1, 0.85], [year, 1]]) if (owner || y === year) put('yearly', { id: key('r'), company_id: cid, year: y, turnover: Math.round(total * k * 900), total_parcels: Math.round(total * k), total_source: chance(0.5) ? 'zakaznik' : 'odhad', our_parcels: status === 'zakaznik' ? Math.round(total * k * now) : 0, avg_value: int(300, 2500), avg_weight: int(5, 90) / 10, avg_dimensions: pick(['30 × 20 × 15 cm', '40 × 30 × 20 cm', '25 × 18 × 8 cm']) }, by, since);
  const rival = pick(rivals);
  put('carriers', { id: key('d'), company_id: cid, carrier: rival, year, parcels: Math.round(total * (status === 'zakaznik' ? 1 - now : 0.7)), offer: `Doručení na výdejní místo za ${int(55, 75)} Kč.`, potential: 'Může nabídnout nižší cenu při celoroční smlouvě.' }, by, since);
  if (!owner) return;

  // jednání, body, úkoly
  const count = status === 'potencialni' ? int(0, 2) : status === 'zakaznik' ? int(4, 7) : int(2, 4);
  let back = chance(0.25) ? int(65, 110) : int(2, 25);
  for (let k = 0; k < count; k++) {
    const aid = key('j'), when = workday(-back), type = pick(['osobni', 'telefon', 'telefon', 'video', 'email', 'whatsapp']), topic = pick(topics), missed = type === 'telefon' && chance(0.2);
    put('activities', { id: aid, company_id: cid, type, status: 'probehlo', lead_id: owner, starts_at: `${when}T${pick(['09:00', '10:30', '13:00', '14:30'])}`, place: type === 'osobni' ? 'U zákazníka' : null, topic, reached: missed ? 0 : 1, outcome: missed ? 'Nezastižen, zkusit znovu.' : pick(['Dohodnut další postup.', 'Zájem trvá, čekají na podklady.', 'Podmínky potvrzeny.']), transcript: missed ? null : 'Smyšlený zápis pro vyzkoušení aplikace.' }, owner, when);
    raw('activity_contacts', { activity_id: aid, contact_id: pick(people) });
    if (!missed) for (let p = 0; p < int(1, 2); p++) {
      const pid = put('points', { id: key('b'), company_id: cid, activity_id: aid, text: pick(pointTexts) }, owner, when);
      if (chance(0.55)) { const done = k > 0 && chance(0.85); put('tasks', { id: key('u'), company_id: cid, activity_id: aid, point_id: pid, title: pick(taskTexts), kind: pick(['slib', 'slib', 'cekame', 'ukol']), assignee_id: owner, due_date: done ? addDays(when, 7) : workday(int(-6, 12)), status: done ? 'splneny' : 'otevreny', result: done ? 'Vyřízeno.' : null, done_at: done ? addDays(when, 6) + 'T10:00:00.000Z' : null }, owner, when); }
    }
    back += int(20, 60);
  }
  if (status === 'zakaznik' && chance(0.5)) { const when = workday(-int(1, 30)); put('activities', { id: key('j'), company_id: cid, type: 'telefon', status: 'probehlo', department: 'zakaznicka', lead_id: 'dostalova', starts_at: `${when}T11:15`, topic: 'Dotaz na opožděný svoz', outcome: 'Vyřešeno, svoz proběhl o hodinu později.' }, 'dostalova', when); }
  if (chance(0.45)) put('activities', { id: key('j'), company_id: cid, type: pick(['osobni', 'video', 'telefon']), status: 'planovano', lead_id: owner, starts_at: `${workday(int(1, 20))}T${pick(['09:00', '11:00', '14:00'])}`, topic: pick(topics) }, owner, D(-3));
  if (status === 'zakaznik' && chance(0.5)) { const g = key('p'), start = workday(int(2, 25)); put('agreements', { id: g, company_id: cid, lead_id: owner, topic: 'Pravidelná schůzka', type: pick(['osobni', 'video']), frequency: pick([monthly(start)[0], weekly(start, 2), monthly(start, 3)[0]]), first_date: start, time: '10:00', generated_until: day }, owner, since); raw('agreement_contacts', { agreement_id: g, contact_id: people[0] }); }
  if (chance(0.4)) put('notes', { id: key('n'), company_id: cid, text: pick(['Na jaře plánují nový sklad.', 'Zajímá je ekologické balení.', 'Se skladem se podařilo domluvit pozdější svoz.']) }, chance(0.3) ? 'dostalova' : owner, D(-int(1, 40)));
  if (['zakaznik', 'byvaly'].includes(status)) {
    const end = status === 'byvaly' ? D(-40) : chance(0.35) ? D(int(10, 58)) : D(int(120, 500)), doc = put('documents', { id: key('s'), company_id: cid, kind: 'smlouva', title: 'Rámcová smlouva o přepravě', valid_from: since, valid_to: end, terms: 'Smyšlené podmínky pro vyzkoušení.' }, owner, since);
    put('documents', { id: key('s'), company_id: cid, kind: 'cenik', parent_id: doc, title: `Ceník ${year - 1}`, valid_from: since, valid_to: D(-31), terms: `Výdejní místo ${int(52, 60)} Kč, na adresu ${int(85, 99)} Kč.` }, owner, since);
    if (status === 'zakaznik') { put('documents', { id: key('s'), company_id: cid, kind: 'cenik', parent_id: doc, title: `Ceník ${year}`, valid_from: D(-30), terms: `Výdejní místo ${int(49, 58)} Kč, na adresu ${int(80, 95)} Kč.` }, owner, D(-35)); if (chance(0.3)) put('documents', { id: key('s'), company_id: cid, kind: 'akce', parent_id: doc, title: 'Jarní akce na výdejní místa', valid_from: D(20), valid_to: D(80), terms: 'Sleva 5 Kč na zásilku.' }, owner, D(-5)); }
  }
  // e-shop a pozorování košíku
  if (chance(0.7) || big) {
    const eid = put('eshops', { id: key('e'), company_id: cid, name, url: web, countries: 'CZ, SK', cart_path: 'Vložit zboží do košíku → Pokračovat → krok 2 Doprava.' }, owner, since);
    const base = [[ours, 'Výdejní místo', int(59, 79), 1], [rival, 'Výdejní box', int(55, 75), 0], ['Expres Doma', 'Na adresu', int(95, 129), 0], [ours, 'Na adresu', int(89, 119), 1]].filter((o) => status === 'zakaznik' || !o[3]);
    const seen = [[-35, base], [-int(1, 6), base.map((o) => (chance(0.3) ? [o[0], o[1], o[2] + pick([-10, -6, 5, 10]), o[3]] : o))]];
    if (chance(0.5)) seen[1][1] = [seen[1][1][1], seen[1][1][0], ...seen[1][1].slice(2)].filter(Boolean);
    for (const [k, offers] of seen) {
      const oid = key('o'), at = workday(k);
      raw('observations', { id: oid, company_id: cid, eshop_id: eid, country: 'CZ', observed_at: `${at}T09:40`, created_by: owner, created_at: at + 'T08:45:00.000Z' });
      offers.forEach(([carrier, method, price, our], p) => raw('offers', { observation_id: oid, position: p + 1, carrier, method, price, ours: our, logo: chance(0.7) ? 1 : 0, presentation: p === 0 ? 'Předvybraná možnost' : null }));
    }
  }
});
put('covers', { id: 'z0001', user_id: 'svoboda', cover_id: 'novakova', date_from: D(-1), date_to: D(6), note: 'Dovolená' }, 'kral', D(-7));
out.push(...demoMonthly(day), ...demoMix(day));
writeFileSync(new URL('../.seed.sql', import.meta.url), out.join('\n') + '\n');
console.log(`Připraveno ${out.length} příkazů, ${names.length} firem.`);
