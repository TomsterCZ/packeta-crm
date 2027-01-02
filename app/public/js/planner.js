// Příprava na jednání, které teprve bude: vlevo šest oddílů k vyplnění, vpravo podklady z aplikace.
import { h, $, $$, S, api, label, num, pct, date, when, plural, fileLinks, nowLocal, MIC } from './ui.js';
import { contractState } from './contracts.js';
import { METRICS, show, edge, advice } from './quality.js';
import { tip, taskBrief, kc, mtd, firm, reach } from './views.js';

/** O tom, jestli se jednání teprve chystá, rozhoduje datum a čas. */
export const isAhead = (a) => a.status === 'planovano' && a.starts_at > nowLocal();
const SECTIONS = [
  ['Otevřené úkoly a témata', 'Dodat řešení, okomentovat, co se dělo.'],
  ['Na čem jsme se domluvili minule', 'Co z toho je hotové a co ne.'],
  ['Jak jde obchod a kvalita služby', 'Ukázat, jak jim služba funguje a co by ji zlepšilo. Zeptat se na novinky u nich.'],
  ['Naše spolupráce z našeho pohledu', 'Co se pro ně u nás mění. Kroky podle marže.'],
  ['Co je u nás nového', 'Obecné novinky, služby a síť.'],
  ['Nápady a návrhy', 'Akce, dočasné nabídky, změny a zlepšení.'],
];
const pc = (n) => `${num(n)} %`, MON = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'], cut = (s, n) => (s.length > n ? s.slice(0, n).trimEnd() + '…' : s);
const plus = (text) => h`<button type="button" class="put" data-put="${text}" title="Vložit do přípravy" aria-label="Vložit do přípravy: ${text}">+</button>`;
/** Řádek podkladů: odkaz do nového okna, náhled po najetí a tlačítko, které text vloží vlevo. */
const row = (title, { href, sub, hint, put = title, cls = '' } = {}) => h`<li class="${hint && 'has-tip'}">${hint && tip(hint)}<div class="grow">${href ? h`<a href="${href}" target="_blank" rel="noopener">${title}</a>` : h`<span class="${cls}">${title}</span>`}${sub && h`<div class="small muted">${sub}</div>`}</div>${put && plus(put)}</li>`;
const block = (title, rows, empty) => (rows.length || empty) && h`<h3>${title}</h3>${rows.length ? h`<ul class="src">${rows}</ul>` : h`<p class="small muted">${empty}</p>`}`;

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

  const two = last ? h`${block('Poslední jednání', [act(last)])}${last.outcome && h`<p class="quote">${last.outcome}</p>`}${block('Hlavní body', d.points.filter((x) => x.activity_id === last.id).map((x) => row(x.text)))}${block('Úkoly z jednání', d.tasks.filter((t) => t.activity_id === last.id).map(task))}${block('Poznámky z jednání', d.notes.filter((n) => n.activity_id === last.id).map(note))}${last.transcript && h`<details><summary class="small">Celý zápis</summary><p class="small pre">${last.transcript}</p></details>`}${fileLinks(d.files, 'activities', last.id)}` : h`<p class="small muted">S firmou zatím žádné jednání neproběhlo.</p>`;

  const name = (m) => `${MON[+m.slice(5) - 1]} ${m.slice(0, 4)}`, months = d.monthly.filter((m) => m.month <= now.slice(0, 7)).slice(0, 4), share = d.market?.value;
  const q = d.quality, fix = advice(q, d.pickups.map((p) => p.frequency).join('|'), d.company.ours), good = q && h`<table class="mini"><thead><tr><th>Kvalita služby ${+q.month.slice(5)}/${q.month.slice(0, 4)}</th><th class="num">Oni</th><th class="num">Ostatní</th><th></th></tr></thead><tbody>${METRICS.map(([k, t, , , , why]) => { const v = q.rows[0][k], e = edge(k, v, q.others[k]); return h`<tr><td title="${why}">${t}</td><td class="num"><b class="${e < 0 ? 'late' : e > 0 ? 'good' : ''}">${show(k, v)}</b></td><td class="num">${show(k, q.others[k])}</td><td>${v != null && plus(`${t}: ${show(k, v)}, ostatní zákazníci ${show(k, q.others[k])}`)}</td></tr>`; })}</tbody></table><p class="small"><a href="${home}/kvalita" target="_blank" rel="noopener">Kvalita služby</a></p>${block('Co by pomohlo', fix.map((x) => row(x.text, { sub: x.why, put: `${x.text}. ${x.why}` })))}`;
  const three = h`${good}${months.length > 0 && h`<table class="mini"><thead><tr><th>Zásilky/m</th><th class="num">Cíl</th><th class="num">Fakt</th><th class="num">Plnění</th><th></th></tr></thead><tbody>${months.map(({ month, perf: p }) => h`<tr><td>${name(month)}</td><td class="num">${num(p.target)}</td><td class="num">${num(p.actual)}</td><td class="num">${mtd(p.value)}</td><td>${p.actual != null && plus(`${name(month)}: ${num(p.actual)} zásilek${p.target != null ? ` z cíle ${num(p.target)}` : ''}${p.value != null ? `, plnění ${pct(p.value)}` : ''}`)}</td></tr>`)}</tbody></table>`}
    <p class="small"><a href="${home}/objem" target="_blank" rel="noopener">Objem prodejů</a></p>${block('Zeptat se', ['Jak se jim daří a jaký čekají vývoj objednávek?', 'Chystají akce, sezónu nebo nový sortiment?', 'Plánují nové země, sklad nebo e-shop?', 'Mění něco u ostatních dopravců?'].map((q) => row(q)))}`;

  const g = d.gain, c = d.company, four = h`<ul class="src facts">${[['Sleva', c.discount == null ? '–' : pc(c.discount)], ['Marže/m', g.total == null ? '–' : kc(Math.round(g.total))], ['Marže %', pct(g.margin)], ['Marže na zásilku', g.profit == null ? '–' : kc(g.profit)], ['Náš podíl', share == null ? '–' : pct(share)]].map(([k, v]) => h`<li><span class="grow">${k}</span><b>${v}</b></li>`)}</ul><p class="small"><a href="${home}/objem" target="_blank" rel="noopener">Marže podle hmotnosti</a></p>`;

  const five = block('Co jste připravili pro jiná jednání', news.map((n) => row(cut(n.text, 160), { href: '#/jednani/' + n.activity_id, sub: n.company, hint: n.text.length > 160 && h`<div class="tb pre">${cut(n.text, 600)}</div>`, put: n.text })), 'Co sem napíšete, nabídne se i u vašich dalších jednání.');

  const prevM = d.last, satur = d.pickups.some((p) => p.frequency.includes('SA')), ideas = [
    ['konci', 'skoncila'].includes(deal.state) && 'Nová smlouva s výhodnějšími podmínkami za vyšší objem',
    share != null && share < 0.5 && `Vozíme ${pct(share)} jejich zásilek: co by přivedlo další?`,
    prevM?.value != null && prevM.value < 0.95 && `Časově omezená akce, minulý měsíc vyšel na ${pct(prevM.value)} cíle`,
    d.pickups.length > 0 && !satur && 'Sobotní svoz',
  ].filter(Boolean), seen = new Set();
  const carts = d.observations.filter((o) => !seen.has(o.eshop_id + o.country) && seen.add(o.eshop_id + o.country)).slice(0, 3).map((o) => { const ours = o.offers.filter((x) => x.ours).sort((x, y) => x.position - y.position)[0], price = (x) => (x.price == null ? 'bez ceny' : x.price === 0 ? 'zdarma' : `${num(x.price)} ${x.currency === 'CZK' ? 'Kč' : x.currency}`), text = ours ? `V košíku jsme ${ours.position}. z ${o.offers.length}, ${price(ours)}` : 'V košíku nejsme';
    return row(text, { href: home + '/eshopy', sub: `${d.eshops.find((e) => e.id === o.eshop_id)?.name ?? ''} · ${date(o.observed_at)}`, hint: h`<div class="tb">${o.offers.map((x) => h`<div>${x.position}. ${x.carrier}${x.method && ` (${x.method})`}: ${price(x)}</div>`)}</div>` }); });
  const six = h`${block('Náměty', ideas.map((x) => row(x)))}${block('Nabídka dopravy', carts)}${block('Konkurence', d.carriers.filter((x) => x.offer || x.potential).slice(0, 5).map((x) => row(x.carrier, { href: home + '/objem', hint: h`<div class="tb pre">${[x.offer, x.potential].filter(Boolean).join('\n')}</div>`, sub: cut((x.offer ?? x.potential).replace(/\n/g, ', '), 90), put: `${x.carrier}: ${cut((x.offer ?? x.potential).replace(/\n/g, ', '), 200)}` })))}`;
  return [one, two, three, four, five, six];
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
const size = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
function changed(t) { const key = keyOf(t), d = drafts.get(key) ?? {}; d.text = t.value; drafts.set(key, d); tell(key, 'Ukládám…'); clearTimeout(d.timer); d.timer = setTimeout(() => flush(key), 1200); size(t); }
document.addEventListener('input', (e) => { if (e.target.matches?.('[data-prep]')) changed(e.target); });
document.addEventListener('focusout', (e) => { if (e.target.matches?.('[data-prep]')) flush(keyOf(e.target)); });
document.addEventListener('visibilitychange', () => { if (document.hidden) [...drafts.keys()].forEach(flush); });
globalThis.addEventListener?.('beforeunload', (e) => { if (drafts.size) { [...drafts.keys()].forEach(flush); e.preventDefault(); } });
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-put]'); if (!b) return;
  const t = $('[data-prep]', b.closest('.prepbox')); t.value = (t.value.trimEnd() ? t.value.trimEnd() + '\n' : '') + '• ' + b.dataset.put; changed(t); b.classList.add('in'); b.textContent = '✓'; setTimeout(() => { b.classList.remove('in'); b.textContent = '+'; }, 1500);
});
export const fit = (root) => $$('[data-prep]', root).forEach(size);

export function planner(a, d, prep, news, extra) {
  const src = sources(a, d, news), people = d.contacts.filter((c) => d.activities.find((x) => x.id === a.id)?.contacts.some((x) => x.id === c.id));
  return h`${people.length > 0 && h`<div class="meet">${people.map((c) => h`<div><b>${c.name}</b> <span class="small muted">${c.position}</span><div class="small">${reach(c)}</div></div>`)}</div>`}
  ${SECTIONS.map(([title, hint], i) => { const n = i + 1, key = `${a.id}:${n}`; if (!drafts.has(key)) saved.set(key, prep[n] ?? '');
    return h`<section class="card prepbox"><div><h2><i>${n}</i>${title}${n === 4 && h` <span class="tag bad">interní, neříkat zákazníkovi</span>`}</h2><p class="small muted">${hint}</p><label class="field"><textarea data-prep="${n}" data-meeting="${a.id}" rows="6" aria-label="${title}">${'\n'}${drafts.get(key)?.text ?? prep[n] ?? ''}</textarea>${MIC}</label><div class="state small muted" data-state="${key}" aria-live="polite"></div>${n === 1 && extra}</div><div class="srcs">${src[i]}</div></section>`; })}`;
}
/** Po jednání zbude z přípravy jen sbalený text, aby se dal použít při zápisu. */
export const prepared = (prep) => Object.keys(prep).length > 0 && h`<details class="card was"><summary>Příprava</summary>${SECTIONS.map(([title], i) => prep[i + 1] && h`<h3>${title}</h3><p class="pre">${prep[i + 1]}</p>`)}</details>`;
