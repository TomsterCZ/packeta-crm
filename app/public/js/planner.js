// Příprava na jednání, které teprve bude: vlevo oddíly k vyplnění, vpravo podklady z aplikace.
import { h, $, $$, S, api, label, num, pct, date, when, plural, fileLinks, nowLocal, toast, MIC } from './ui.js';
import { contractState } from './contracts.js';
import { METRICS, show, edge, advice } from './quality.js';
import { BANDS } from './perf.js';
import { tip, taskBrief, kc, mtd, reach, live } from './views.js';

/** O tom, jestli se jednání teprve chystá, rozhoduje datum a čas. */
export const isAhead = (a) => a.status === 'planovano' && a.starts_at > nowLocal();
/** Části přípravy: číslo v databázi, nadpis a otázky, které políčko ukazuje, dokud je prázdné. inner = jen pro nás, do podkladu pro zákazníka nikdy nejde. */
const PARTS = [
  { no: 0, title: 'Hlavní cíle jednání', parts: [{ goals: [11, 12, 13] }] },
  { no: 1, title: 'Otevřené úkoly a témata', parts: [
    { key: 1, sub: 'Co otevíráme my', ask: ['Co je otevřené a jaké máme řešení?', 'Co se od minula dělo?'] },
    { key: 14, sub: 'Co otevírá zákazník', ask: ['Jaké body chce přidat zákazník?', 'Je něco otevřené z jeho pohledu?', 'Potřebuje něco eskalovat?'] }] },
  { no: 2, title: 'Na čem jsme se domluvili minule', parts: [{ key: 2, ask: ['Co jsme splnili? Co ne a proč?', 'Co měl zajistit zákazník a jak to dopadlo?', 'Co zůstalo bez rozhodnutí nebo je potřeba znovu potvrdit?', 'Přineslo řešení očekávaný efekt?'] }] },
  { no: 3, title: 'Vývoj spolupráce', parts: [
    { key: 3, sub: '3.1 Výsledky', ask: ['Jak vyšel plán a čím jsou dané odchylky?', 'Jak se vyvíjejí objemy, služby a jednotlivé trhy?', 'Jak to vypadá do konce období?'] },
    { key: 15, sub: '3.2 Kvalita služby', ask: ['Jak zákazník hodnotí naše služby a kde vidí nedostatky?', 'Co se podařilo zlepšit a co je potřeba změnit?', 'Jaký to má dopad na jeho zákazníky?', 'Jak funguje svoz?'] },
    { key: 16, sub: '3.3 Situace zákazníka', ask: ['Jak se mu daří a jaké má priority?', 'Co chystá: trhy, sklady, kampaně, sezónu?', 'S čím se potýká a kde můžeme pomoct?'] }] },
  { no: 4, title: 'Interní příprava', inner: true, parts: [
    { key: 4, sub: 'Marže a vyjednávání', ask: ['Jak jsme spokojení s marží a co s ní uděláme?', 'Jaké změny cen potřebujeme a kdo je musí schválit?', 'Kam až můžeme ustoupit a co za to chceme?', 'Jaké námitky čekáme a co na ně odpovíme?', 'Platí zákazník včas?'] },
    { key: 17, sub: 'Údaje k doplnění a ověření', ask: ['Co o zákazníkovi nevíme a na co se zeptat?', 'Co z toho, co máme, si ověřit?'] }] },
  { no: 5, title: 'Co je u nás nového', parts: [{ key: 5, ask: ['Jaké novinky se ho týkají?', 'Co jsme mu ještě neřekli?'] }] },
  { no: 6, title: 'Návrhy a rozvoj spolupráce', parts: [{ key: 6, ask: ['Jaké služby, akce nebo nabídky mu navrhneme?', 'Co zlepšit v provozu a co vyzkoušet?', 'Čím získáme větší podíl jeho zásilek?', 'Co mu to přinese v číslech?'] }] },
  { no: 7, title: 'Rizika a budoucnost spolupráce', inner: true, parts: [{ key: 7, ask: ['Jak je spokojený a co by ho vedlo ke změně přepravce?', 'Co dělá konkurence a chystá se výběrové řízení?', 'Změnil se někdo, kdo rozhoduje?', 'Co uděláme, aby zůstal?'] }] },
];
const KEYS = PARTS.flatMap((s) => s.parts.flatMap((p) => p.goals ?? [p.key]));
const pc = (n) => `${num(n)} %`, MON = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'], cut = (s, n) => (s.length > n ? s.slice(0, n).trimEnd() + '…' : s);
const plus = (text, to) => h`<button type="button" class="put" data-put="${text}" data-to="${to}" aria-label="Přidat do programu: ${text}"><span>+</span></button>`;
/** Řádek podkladů: odkaz do nového okna, náhled po najetí a tlačítko, které text vloží vlevo. */
const row = (title, { href, sub, hint, put = title, cls = '', to } = {}) => h`<li class="${hint && 'has-tip'}">${hint && tip(hint)}<div class="grow">${href ? h`<a href="${href}" target="_blank" rel="noopener">${title}</a>` : h`<span class="${cls}">${title}</span>`}${sub && h`<div class="small muted">${sub}</div>`}</div>${put && plus(put, to)}</li>`;
const block = (title, rows, empty) => (rows.length || empty) && h`<h3>${title}</h3>${rows.length ? h`<ul class="src">${rows}</ul>` : h`<p class="small muted">${empty}</p>`}`;

/** Údaje o velikosti zákazníka, které se dají rovnou opravit v kartě firmy. */
export const potential = (c) => h`<div class="lives">${['size_month', 'size_certainty'].map((k) => live('companies', c, k))}</div>`;

function sources(a, d, news) {
  const now = S.meta.today, home = '#/firma/' + a.company_id, held = d.activities.filter((x) => x.status === 'probehlo' && x.starts_at < a.starts_at && x.id !== a.id), met = held.filter((x) => x.reached), last = met.find((x) => ['osobni', 'video'].includes(x.type)) ?? met[0];
  const from = last?.starts_at.slice(0, 10), task = (t) => row(t.title, { href: home + '/ukoly', hint: taskBrief(t), sub: t.status === 'otevreny' ? h`<span class="${t.due_date < now && 'late'}">${t.due_date < now ? 'po termínu ' : 'do '}${date(t.due_date)}</span>` : h`${label('task_status', t.status)}${t.result && `: ${cut(t.result, 120)}`}`, put: t.status === 'otevreny' ? `${t.title} (${t.due_date < now ? 'po termínu' : 'do ' + date(t.due_date)})` : `${t.title}: ${label('task_status', t.status).toLowerCase()}` });
  const act = (x) => row(x.topic, { href: '#/jednani/' + x.id, sub: `${label('activity_type', x.type)} · ${date(x.starts_at)}${x.reached ? '' : ' · bez spojení'}`, hint: h`<div class="tb"><b>${x.topic}</b><div>${label('activity_type', x.type)} · ${when(x.starts_at)}</div>${x.contacts?.length > 0 && h`<div>${x.contacts.map((c) => c.name).join(', ')}</div>`}${x.outcome && h`<div class="pre">${cut(x.outcome, 500)}</div>`}</div>`, put: x.outcome ? `${x.topic}: ${cut(x.outcome, 300)}` : x.topic });
  const note = (n) => row(cut(n.text, 140), { href: home + '/poznamky', hint: n.text.length > 140 && h`<div class="tb pre">${cut(n.text, 600)}</div>`, put: cut(n.text, 300) });
  const deals = d.documents.filter((x) => x.kind === 'smlouva'), deal = contractState(deals, now), paper = deals.find((x) => x.id === deal.current);
  const pact = { plati: ['ok', 'v pořádku', deal.end ? `platí do ${date(deal.end)}` : 'na dobu neurčitou'], konci: ['warn', 'blíží se konec', `končí ${date(deal.end)}, ${deal.days === 0 ? 'dnes' : 'za ' + plural(deal.days, 'den', 'dny', 'dní')}`], skoncila: ['bad', 'po platnosti', `skončila ${date(deal.end)}`], budouci: ['plan', 'začne platit', date(deal.end)], chybi: ['', 'žádná smlouva', ''] }[deal.state];
  const contract = h`<h3>Smlouva</h3><ul class="src"><li><div class="grow"><a href="${home}/dokumenty" target="_blank" rel="noopener">${paper?.title ?? 'Dokumenty'}</a> <span class="tag ${pact[0]}">${pact[1]}</span><div class="small muted">${pact[2]}${paper && h` ${fileLinks(d.files, 'documents', paper.id)}`}</div></div>${deal.state !== 'plati' && plus(deal.state === 'chybi' ? 'Smlouva: zatím žádnou nemáme' : `Smlouva ${pact[2]}: domluvit prodloužení`)}</li></ul>`;
  const since = last ? held.filter((x) => x.starts_at > last.starts_at) : [], open = d.tasks.filter((t) => t.status === 'otevreny'), done = d.tasks.filter((t) => t.status === 'splneny' && from && t.done_at?.slice(0, 10) >= from && t.activity_id !== last.id), notes = d.notes.filter((n) => !n.activity_id && from && n.created_at.slice(0, 10) >= from);
  const one = h`${contract}${block('Otevřené úkoly', open.map(task), 'Žádné.')}${block('Hotovo od posledního jednání', done.map(task))}${last && block(`Co se dělo od ${date(from)}`, since.map(act), 'Žádná další interakce.')}${block('Nové poznámky', notes.map(note))}`;

  const q = d.quality, rows = q?.rows ?? [], then = last && rows.find((x) => x.month === from.slice(0, 7)), moved = then && then !== rows[0] ? METRICS.map(([k, t]) => [k, t, edge(k, rows[0][k], then[k])]).filter((x) => x[2]) : [];
  const talk = (re) => held.filter((x) => re.test(`${x.topic} ${x.outcome ?? ''}`)).slice(0, 4).map(act), fault = /reklam|stížn|problém|nespokoj|poškoz|zpožd|eskal/i, weak = q ? METRICS.filter(([k]) => edge(k, rows[0][k], q.others[k]) < 0) : [];
  const theirs = h`${block('Zeptat se', ['Je z vaší strany něco otevřené?', 'Je něco, co potřebujete eskalovat?', 'Co chcete na jednání probrat vy?'].map((x) => row(x)))}${block('Co už řešili', talk(fault))}${block('Na co se mohou ptát', weak.map(([k, t]) => row(`${t}: ${show(k, rows[0][k])}`, { href: home + '/kvalita', sub: `ostatní zákazníci ${show(k, q.others[k])}` })))}`;
  const pledged = last ? d.tasks.filter((t) => t.activity_id === last.id) : [];

  const two = last ? h`${block('Poslední jednání', [act(last)])}${last.outcome && h`<p class="quote">${last.outcome}</p>`}${block('Hlavní body', d.points.filter((x) => x.activity_id === last.id).map((x) => row(x.text)))}${block('Splněné závazky', pledged.filter((t) => t.status === 'splneny').map(task))}${block('Nesplněné závazky', pledged.filter((t) => t.status !== 'splneny').map(task))}${block('Co se od té doby změnilo', moved.map(([k, t, e]) => row(`${t}: ${show(k, then[k])} → ${show(k, rows[0][k])}`, { cls: e > 0 ? 'good' : 'late', put: `${t}: dřív ${show(k, then[k])}, teď ${show(k, rows[0][k])}` })))}${block('Poznámky z jednání', d.notes.filter((n) => n.activity_id === last.id).map(note))}${last.transcript && h`<details><summary class="small">Celý zápis</summary><p class="small pre">${last.transcript}</p></details>`}${fileLinks(d.files, 'activities', last.id)}` : h`<p class="small muted">S firmou zatím žádné jednání neproběhlo.</p>`;

  const name = (m) => `${MON[+m.slice(5) - 1]} ${m.slice(0, 4)}`, known = d.monthly.filter((m) => m.month <= now.slice(0, 7)), months = known.slice(0, 6), share = d.market?.value, g = d.gain, c = d.company;
  const before = (m) => known.find((x) => x.month === (m.slice(5) === '01' ? `${m.slice(0, 4) - 1}-12` : `${m.slice(0, 5)}${String(m.slice(5) - 1).padStart(2, '0')}`)), ago = (m) => known.find((x) => x.month === `${m.slice(0, 4) - 1}${m.slice(4)}`), whole = (m) => m && m.month < now.slice(0, 7) && m.perf.actual > 0, diff = (x, y) => (whole(x) && whole(y) ? x.perf.actual / y.perf.actual - 1 : null), signed = (v) => (v == null ? '–' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${pct(Math.abs(v))}`);
  const year = known[0]?.month.slice(0, 4), sums = [...new Set(known.map((m) => m.month.slice(0, 4)))].map((y) => { const all = known.filter((m) => m.month.startsWith(y) && whole(m) && m.perf.target); return [y, all.reduce((n, m) => n + m.perf.actual, 0), all.reduce((n, m) => n + m.perf.target, 0), all.length]; }).filter((x) => x[3]);
  const cur = known[0]?.month === now.slice(0, 7) ? known[0].perf : null, pace = sums[0] && sums[0][0] === year && sums[0][3] < 12 && sums[0], outlook = [cur?.forecast && `Výhled na ${name(cur.month)}: ${num(cur.forecast)} zásilek${cur.target ? ` z cíle ${num(cur.target)}` : ''}`, pace && `Výhled na rok ${year}: ${num(Math.round((pace[1] / pace[3]) * 12))} zásilek`].filter(Boolean);
  const bands = BANDS.filter(([id]) => c[id] > 0);
  const three = h`${months.length > 0 && h`<table class="mini"><thead><tr><th>Zásilky/m</th><th class="num">Cíl</th><th class="num">Fakt</th><th class="num">Plnění</th><th class="num">Měsíčně</th>${months.some((m) => ago(m.month)) && h`<th class="num">Ročně</th>`}<th></th></tr></thead><tbody>${months.map(({ month, perf: p }, i) => { const mom = diff(months[i], before(month)); return h`<tr><td>${name(month)}</td><td class="num">${num(p.target)}</td><td class="num">${num(p.actual)}</td><td class="num">${mtd(p.value)}</td><td class="num">${signed(mom)}</td>${months.some((m) => ago(m.month)) && h`<td class="num">${signed(diff(months[i], ago(month)))}</td>`}<td>${p.actual != null && plus(`${name(month)}: ${num(p.actual)} zásilek${p.target != null ? ` z cíle ${num(p.target)}` : ''}${p.value != null ? `, plnění ${pct(p.value)}` : ''}${mom != null ? `, meziměsíčně ${signed(mom)}` : ''}`)}</td></tr>`; })}</tbody></table>`}
    <p class="small"><a href="${home}/objem" target="_blank" rel="noopener">Objem prodejů</a></p>${block('Za rok', sums.map(([y, done, goal, n]) => row(`${y}: ${num(done)} zásilek${n < 12 ? ` za ${plural(n, 'měsíc', 'měsíce', 'měsíců')}` : ''}, plnění ${pct(done / goal)}`)))}${block('Výhled', outlook.map((x) => row(x)))}${block('Obrat', g.revenue == null ? [] : [row(`${kc(Math.round(g.revenue))} měsíčně za přepravu`)])}${block('Složení zásilek', bands.length ? [row(bands.map(([id, t]) => `${t}: ${pc(c[id])}`).join(', '))] : [])}`;

  const fix = advice(q, d.pickups.map((p) => p.frequency).join('|'), c.ours), good = q ? h`<table class="mini"><thead><tr><th>${name(q.month)}</th><th class="num">Oni</th><th class="num">Ostatní</th><th></th></tr></thead><tbody>${METRICS.map(([k, t, , , , why]) => { const v = rows[0][k], e = edge(k, v, q.others[k]); return h`<tr><td title="${why}">${t}</td><td class="num"><b class="${e < 0 ? 'late' : e > 0 ? 'good' : ''}">${show(k, v)}</b></td><td class="num">${show(k, q.others[k])}</td><td>${v != null && plus(`${t}: ${show(k, v)}, ostatní zákazníci ${show(k, q.others[k])}`)}</td></tr>`; })}</tbody></table><p class="small"><a href="${home}/kvalita" target="_blank" rel="noopener">Kvalita služby</a></p>${block('Co by pomohlo', fix.map((x) => row(x.text, { sub: x.why, put: `${x.text}. ${x.why}` })))}` : h`<p class="small muted">Pro firmu zatím nejsou žádná data o kvalitě.</p>`;
  const life = h`${block('Zeptat se', ['Jak se vyvíjí váš obchod a počet objednávek?', 'Jaké jsou vaše plány a priority na další období?', 'Chystáte vstup na nové trhy?', 'Plánujete nové sklady nebo změny v logistice?', 'Připravujete kampaně?', 'Jaké čekáte sezónní výkyvy?', 'S čím se teď potýkáte?', 'Kde vám můžeme pomoct?'].map((x) => row(x)))}${c.important && block('Důležité vědět', [row(cut(c.important, 300), { put: null })])}<h3>Potenciál</h3>${potential(c)}`;

  const full = g.revenue != null && c.discount < 100 ? g.revenue / (1 - c.discount / 100) : null, fact = (list) => h`<ul class="src facts">${list.map(([k, v]) => h`<li><span class="grow">${k}</span><b>${v}</b></li>`)}</ul>`, money = (v) => (v == null ? '–' : kc(Math.round(v)));
  const four = h`${fact([['Sleva', c.discount == null ? '–' : pc(c.discount)], ['Marže/m', money(g.total)], ['Marže %', pct(g.margin)], ['Marže na zásilku', g.profit == null ? '–' : kc(g.profit)], ['Náš podíl', share == null ? '–' : pct(share)]])}
    ${g.rows.some((r) => r.share > 0 && r.price != null) && h`<table class="mini"><thead><tr><th>Hmotnost</th><th class="num">Cena po slevě</th><th class="num">Marže</th></tr></thead><tbody>${g.rows.filter((r) => r.share > 0).map((r) => h`<tr><td>${BANDS.find((b) => b[0] === r.id)[1]}</td><td class="num">${r.price == null ? '–' : kc(r.price)}</td><td class="num"><b class="${r.profit < 0 && 'late'}">${r.profit == null ? '–' : kc(r.profit)}</b></td></tr>`)}</tbody></table>`}<p class="small"><a href="${home}/objem" target="_blank" rel="noopener">Marže podle hmotnosti</a></p>
    ${full > 0 && g.total != null && h`<h3>Prostor pro ústupky</h3>${fact([['Každý další bod slevy', `−${kc(Math.round(full / 100))}/m`], ['Marže skončí při slevě', g.total > 0 ? pc(Math.round((c.discount + (g.total / full) * 100) * 10) / 10) : 'už je záporná']])}`}
    ${c.size_month > c.ours && block('Co chtít na oplátku', [row(`Víc zásilek: ${num(c.size_month - c.ours)} měsíčně vozí jiní`), g.profit > 0 && row(`Desetina z nich přinese ${kc(Math.round((c.size_month - c.ours) * 0.1 * g.profit))} marže měsíčně`)].filter(Boolean))}${block('Dřív o cenách', talk(/\bcen|slev|zdraž/i))}${block('Dřívější námitky', talk(/drah|konkuren|levněj|vadí|nespokoj|námit|stížn/i))}`;
  const boss = d.contacts.find((x) => x.decision_role === 'rozhoduje' && !x.former), head = d.contacts.find((x) => x.is_main && !x.former), person = (x) => ({ href: home, sub: x?.position });
  const gaps = [!boss && row('Kdo o nás rozhoduje?'), !head?.telefon && row(`Telefon na ${head ? head.name : 'hlavní kontakt'}`, person(head)), !head?.email && row(`E-mail na ${head ? head.name : 'hlavní kontakt'}`, person(head)), !d.sites.length && row('Odkud svážíme: adresa skladu', { href: home + '/mista' }), !d.pickups.length && row('Kdy a jak často svážíme', { href: home + '/mista' }), !d.carriers.length && row('Kdo další pro ně vozí', { href: home + '/objem' }), !d.eshops.length && row('Jejich e-shopy', { href: home + '/eshopy' }), !bands.length && row('Složení zásilek podle hmotnosti', { href: home + '/objem' })].filter(Boolean);
  const check = [boss && row(`Rozhoduje stále ${boss.name}?`, person(boss)), head && head !== boss && row(`Hlavní kontakt je stále ${head.name}?`, person(head)), d.pickups.length > 0 && row('Vyhovují dny a časy svozu?', { href: home + '/mista' }), d.carriers.length > 0 && row(`Vozí pro ně stále ${d.carriers.slice(0, 3).map((x) => x.carrier).join(', ')}?`, { href: home + '/objem' })].filter(Boolean);
  const profile = h`${block('Chybí', gaps)}${block('Ověřit', check)}<h3>Karta firmy</h3>${live('companies', c, 'important')}${['industry', 'web', 'address'].filter((k) => !c[k]).map((k) => live('companies', c, k))}`;

  const five = block('Co jste připravili pro jiná jednání', news.map((n) => row(cut(n.text, 160), { href: '#/jednani/' + n.activity_id, sub: n.company, hint: n.text.length > 160 && h`<div class="tb pre">${cut(n.text, 600)}</div>`, put: n.text })), 'Co sem napíšete, nabídne se i u vašich dalších jednání.');

  const prevM = d.last, satur = d.pickups.some((p) => p.frequency.includes('SA')), ideas = [
    ['konci', 'skoncila'].includes(deal.state) && 'Nová smlouva s výhodnějšími podmínkami za vyšší objem',
    share != null && share < 0.5 && `Vozíme ${pct(share)} jejich zásilek: co by přivedlo další?`,
    prevM?.value != null && prevM.value < 0.95 && `Časově omezená akce, minulý měsíc vyšel na ${pct(prevM.value)} cíle`,
    d.pickups.length > 0 && !satur && !fix.some((x) => x.text.includes('sobot')) && 'Zkusit sobotní svoz',
  ].filter(Boolean), seen = new Set();
  const carts = d.observations.filter((o) => !seen.has(o.eshop_id + o.country) && seen.add(o.eshop_id + o.country)).slice(0, 3).map((o) => { const ours = o.offers.filter((x) => x.ours).sort((x, y) => x.position - y.position)[0], price = (x) => (x.price == null ? 'bez ceny' : x.price === 0 ? 'zdarma' : `${num(x.price)} ${x.currency === 'CZK' ? 'Kč' : x.currency}`), text = ours ? `V košíku jsme ${ours.position}. z ${o.offers.length}, ${price(ours)}` : 'V košíku nejsme';
    return row(text, { href: home + '/eshopy', sub: `${d.eshops.find((e) => e.id === o.eshop_id)?.name ?? ''} · ${date(o.observed_at)}`, hint: h`<div class="tb">${o.offers.map((x) => h`<div>${x.position}. ${x.carrier}${x.method && ` (${x.method})`}: ${price(x)}</div>`)}</div>` }); });
  const more = c.size_month > c.ours ? [row(`${num(c.size_month - c.ours)} zásilek měsíčně vozí jiní`, { href: home + '/objem', sub: `celkem ${num(c.size_month)}, my ${num(c.ours)}`, put: null })] : [];
  const six = h`${block('Náměty', ideas.map((x) => row(x)))}${block('Přínos pro zákazníka', fix.map((x) => row(x.text, { sub: x.why, put: `${x.text}. ${x.why}` })))}${block('Potenciál', more)}${block('Nabídka dopravy', carts)}${block('Konkurence', d.carriers.filter((x) => x.offer || x.potential).slice(0, 5).map((x) => row(x.carrier, { href: home + '/objem', hint: h`<div class="tb pre">${[x.offer, x.potential].filter(Boolean).join('\n')}</div>`, sub: cut((x.offer ?? x.potential).replace(/\n/g, ', '), 90), put: `${x.carrier}: ${cut((x.offer ?? x.potential).replace(/\n/g, ', '), 200)}` })))}`;

  const run = known.filter(whole), sum3 = (i) => run.slice(i, i + 3).reduce((n, m) => n + m.perf.actual, 0), fall = run.length >= 6 ? sum3(0) / sum3(3) - 1 : null, newer = d.contacts.filter((x) => !x.former && from && x.created_at.slice(0, 10) > from), lost = d.contacts.filter((x) => x.former), quiet = held.find((x) => x.reached) ? Math.round((Date.parse(now) - Date.parse(held.find((x) => x.reached).starts_at.slice(0, 10))) / 864e5) : null;
  const signs = [fall != null && fall < -0.05 && row(`Objem za poslední tři měsíce ${signed(fall)}`, { href: home + '/objem' }), ['konci', 'skoncila', 'chybi'].includes(deal.state) && row(`Smlouva: ${pact[2] || pact[1]}`, { href: home + '/dokumenty' }), weak.length >= 4 && row(`Kvalita je horší než u ostatních v ${weak.length} z ${METRICS.length} ukazatelů`, { href: home + '/kvalita' }), share != null && share < 0.3 && row(`Vozíme jen ${pct(share)} jejich zásilek`, { href: home + '/objem' }), quiet > 45 && row(`Poslední kontakt před ${plural(quiet, 'dnem', 'dny', 'dny')}`, { href: home + '/interakce' }), !boss && row('Nevíme, kdo rozhoduje'), ...lost.map((x) => row(`${x.name} už ve firmě není`, { sub: x.position }))].filter(Boolean);
  const rivals = d.carriers.slice(0, 5).map((x) => row(x.carrier, { href: home + '/objem', sub: [x.parcels && `${num(x.parcels)} zásilek`, x.offer && cut(x.offer.replace(/\n/g, ', '), 90)].filter(Boolean).join(' · ') })), past = d.yearly.filter((y) => y.share?.value != null).slice(0, 4);
  const seven = h`${block('Signály', signs, 'Nic neukazuje na odchod.')}${block('Konkurence', rivals)}${block('Náš podíl v čase', past.length > 1 ? past.map((y) => row(`${y.year}: ${pct(y.share.value)}`)) : [])}${block('Nové kontaktní osoby', newer.map((x) => row(x.name, { href: home, sub: x.position })))}${block('Zeptat se zákazníka', ['Co bychom museli zlepšit, abyste nám svěřili více zásilek?', 'Co dnes dělá konkurence lépe než my?', 'Co by vás mohlo vést ke změně přepravce?', 'Podle čeho budete vybírat partnera v příštím období?'].map((x) => row(x, { to: 16, sub: 'vloží se do 3.3' })))}`;
  const late = open.filter((t) => t.due_date < now), zero = block('Náměty', [['konci', 'skoncila'].includes(deal.state) && `Domluvit prodloužení smlouvy, která ${pact[2]}`, deal.state === 'chybi' && 'Domluvit smlouvu', d.last?.value != null && d.last.value < 0.95 && `Vrátit objem na cíl, minulý měsíc vyšel na ${pct(d.last.value)}`, late.length > 0 && `Uzavřít úkoly po termínu (${late.length})`, fix[0]?.text, share != null && share < 0.5 && `Získat větší podíl zásilek, teď vozíme ${pct(share)}`, !boss && 'Zjistit, kdo rozhoduje'].filter(Boolean).slice(0, 6).map((x) => row(x)));
  return { 11: zero, 1: one, 14: theirs, 2: two, 3: three, 15: good, 16: life, 4: four, 17: profile, 5: five, 6: six, 7: seven };
}

/* ---------- text přípravy a jeho průběžné ukládání ---------- */
const saved = new Map(), drafts = new Map(), keyOf = (t) => `${t.dataset.meeting}:${t.dataset.prep}`;
const tell = (key, text, bad) => { const [id, n] = key.split(':'), s = $(`[data-state="${id}:${n}"]`); if (s) { s.textContent = text; s.className = 'state small ' + (bad ? 'late' : 'muted'); } };
async function flush(key) {
  const d = drafts.get(key); if (!d || d.busy) return; clearTimeout(d.timer); d.busy = true; const text = d.text, [id, section] = key.split(':');
  try {
    await api('prep/' + id, { body: { section: +section, text, was: saved.get(key) ?? '' } }); saved.set(key, text); d.busy = false;
    if (d.text === text) { drafts.delete(key); tell(key, 'Uloženo'); } else await flush(key);
  } catch (e) {
    d.busy = false;
    // Totéž mezitím upravil někdo jiný: zachová se jeho text i náš.
    if (e.status === 409 && !d.merged) { d.merged = true; saved.set(key, e.text); d.text = [e.text, d.text].filter(Boolean).join('\n\n'); const t = $(`[data-prep="${section}"][data-meeting="${id}"]`); if (t) { t.value = d.text; size(t); } return flush(key); }
    tell(key, `Neuloženo: ${e.message}`, true); d.timer = setTimeout(() => flush(key), 8000);
  }
}
const size = (t) => { if (t.tagName !== 'TEXTAREA' || t.hidden) return; t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
function changed(t) { const key = keyOf(t), d = drafts.get(key) ?? {}; d.text = t.value; drafts.set(key, d); tell(key, 'Ukládám…'); clearTimeout(d.timer); d.timer = setTimeout(() => flush(key), 1200); size(t); }
document.addEventListener('input', (e) => { if (e.target.matches?.('[data-prep]')) changed(e.target); });
document.addEventListener('focusout', (e) => { if (e.target.matches?.('[data-prep]')) flush(keyOf(e.target)); });
document.addEventListener('visibilitychange', () => { if (document.hidden) [...drafts.keys()].forEach(flush); });
globalThis.addEventListener?.('beforeunload', (e) => { if (drafts.size) { [...drafts.keys()].forEach(flush); e.preventDefault(); } });
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-put]'); if (!b) return;
  const all = b.dataset.to ? $$(`[data-prep="${b.dataset.to}"]`) : $$('[data-prep]', b.closest('.part')), t = all.find((x) => x.tagName === 'INPUT' && !x.value.trim()) ?? all[0]; if (!t) return;
  if (t.tagName === 'INPUT') { if (t.value.trim()) return toast('Všechny tři cíle už jsou vyplněné.'); t.value = b.dataset.put; } else t.value = (t.value.trimEnd() ? t.value.trimEnd() + '\n' : '') + '• ' + b.dataset.put; changed(t); b.classList.add('in'); setTimeout(() => b.classList.remove('in'), 1500);
});
/** Text přípravy tak, jak je právě na obrazovce. */
export const written = () => Object.fromEntries($$('[data-prep]').map((t) => [t.dataset.prep, t.value]));
export const fit = (root) => $$('[data-prep]', root).forEach(size);

export function planner(a, d, prep, news, extra, inner) {
  const src = sources(a, d, news), people = d.contacts.filter((c) => d.activities.find((x) => x.id === a.id)?.contacts.some((x) => x.id === c.id));
  const text = (n) => { const key = `${a.id}:${n}`; if (!drafts.has(key)) saved.set(key, prep[n] ?? ''); return drafts.get(key)?.text ?? prep[n] ?? ''; }, state = (n) => h`<div class="state small muted" data-state="${a.id}:${n}" aria-live="polite"></div>`;
  return h`${people.length > 0 && h`<div class="meet">${people.map((c) => h`<div><b>${c.name}</b> <span class="small muted">${c.position}</span><div class="small">${reach(c)}</div></div>`)}</div>`}
  ${PARTS.filter((s) => inner || !s.inner).map((s) => h`<section class="card prepbox"><h2><i>${s.no}</i>${s.title}${s.inner && h` <span class="tag bad">interní, neříkat zákazníkovi</span>`}</h2>${s.parts.map((p) => h`<div class="part"><div>${p.sub && h`<h3>${p.sub}</h3>`}${p.goals ? p.goals.map((k, i) => h`<label class="field goal"><input data-prep="${k}" data-meeting="${a.id}" value="${text(k)}" maxlength="300" placeholder="${['Čeho chceme hlavně dosáhnout?', 'Druhý cíl', 'Třetí cíl'][i]}" aria-label="${i + 1}. cíl jednání">${MIC}</label>${state(k)}`)
    : h`<label class="field"><textarea data-prep="${p.key}" data-meeting="${a.id}" rows="6" placeholder="${p.ask.join('\n')}" aria-label="${p.sub ?? s.title}">${'\n'}${text(p.key)}</textarea>${MIC}</label>${state(p.key)}`}${p.key === 1 && extra}</div><div class="srcs">${src[p.key ?? 11]}</div></div>`)}</section>`)}`;
}
/** Po jednání zbude z přípravy jen sbalený text, aby se dal použít při zápisu. */
export const prepared = (prep) => KEYS.some((k) => prep[k]) && h`<details class="card was"><summary>Původní příprava</summary>${PARTS.flatMap((s) => s.parts.map((p) => { const t = (p.goals ?? [p.key]).map((k) => prep[k]).filter(Boolean).join('\n'); return t && h`<h3>${p.sub && !/^3/.test(p.sub) ? `${s.title}: ${p.sub}` : p.sub ?? s.title}</h3><p class="pre">${t}</p>`; }))}</details>`;
