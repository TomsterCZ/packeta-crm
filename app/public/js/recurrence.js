// Opakování pravidelných schůzek. Pravidlo se ukládá ve standardním tvaru kalendářů (RRULE), například
// FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,FR nebo FREQ=MONTHLY;INTERVAL=1;BYDAY=-1TU (poslední úterý). Používá ho server i prohlížeč.
export const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const ON = ['pondělí', 'úterý', 'středu', 'čtvrtek', 'pátek', 'sobotu', 'neděli'], GENDER = 'nnfmmff';
const ORD = { 1: ['první', 'první', 'první'], 2: ['druhé', 'druhou', 'druhý'], 3: ['třetí', 'třetí', 'třetí'], 4: ['čtvrté', 'čtvrtou', 'čtvrtý'], '-1': ['poslední', 'poslední', 'poslední'] };
const iso = (x) => x.toISOString().slice(0, 10), utc = (d) => new Date(d + 'T00:00:00Z'), add = (d, n) => { const x = utc(d); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
const dow = (d) => (utc(d).getUTCDay() + 6) % 7, lastOf = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), ymd = (d) => { const [y, m, x] = d.split('-').map(Number); return [y, m - 1, x]; };

export function parse(rule) {
  const m = /^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY);INTERVAL=([1-9]\d?)(?:;(BYDAY|BYMONTHDAY)=([A-Z0-9,-]+))?$/.exec(rule ?? ''); if (!m) return null;
  const r = { freq: m[1], n: Number(m[2]) }, v = m[4];
  if (r.freq === 'WEEKLY') { r.days = m[3] === 'BYDAY' ? v.split(',') : []; return r.days.length && r.days.every((d) => DAYS.includes(d)) && new Set(r.days).size === r.days.length ? r : null; }
  if (r.freq === 'MONTHLY') {
    if (m[3] === 'BYMONTHDAY') { r.day = Number(v); return /^\d+$/.test(v) && r.day >= 1 && r.day <= 31 ? r : null; }
    const p = /^(-1|[1-4])(MO|TU|WE|TH|FR|SA|SU)$/.exec(v ?? ''); if (!p) return null; r.nth = Number(p[1]); r.wd = p[2]; return r;
  }
  return m[3] ? null : r;
}
export const build = (r) => `FREQ=${r.freq};INTERVAL=${r.n}` + (r.freq === 'WEEKLY' ? `;BYDAY=${DAYS.filter((d) => r.days.includes(d)).join(',')}` : r.freq === 'MONTHLY' ? (r.day ? `;BYMONTHDAY=${r.day}` : `;BYDAY=${r.nth}${r.wd}`) : '');

/** Termíny od prvního dne do daného data včetně. */
export function occurrences(rule, first, until) {
  const r = parse(rule), out = []; if (!r) return out; const [y, m, d] = ymd(first), monday = add(first, -dow(first));
  for (let i = 0; i < 20000; i += r.n) {
    let start, days;
    if (r.freq === 'DAILY') days = [(start = add(first, i))];
    else if (r.freq === 'WEEKLY') { start = add(monday, i * 7); days = DAYS.flatMap((x, k) => (r.days.includes(x) ? [add(start, k)] : [])); }
    else {
      const a = new Date(Date.UTC(y, m + (r.freq === 'YEARLY' ? i * 12 : i), 1)), Y = a.getUTCFullYear(), M = a.getUTCMonth(), last = lastOf(Y, M); start = iso(a);
      let day = Math.min(r.freq === 'YEARLY' ? d : r.day ?? 0, last); // 31. den je v kratším měsíci poslední den
      if (r.nth) { const w = DAYS.indexOf(r.wd); day = r.nth > 0 ? 1 + ((w - dow(start) + 7) % 7) + (r.nth - 1) * 7 : last - ((dow(add(start, last - 1)) - w + 7) % 7); }
      days = [add(start, day - 1)];
    }
    if (start > until) break; out.push(...days.filter((x) => x >= first && x <= until));
  }
  return out;
}

/** Svoz nesmí vynechat dva pracovní dny po sobě; mezi pátkem a pondělím stačí sobota. */
export const DAILY = 'FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,TU,WE,TH,FR';
export const tooRare = (days) => { const no = (d) => !days.includes(d); return [0, 1, 2, 3].some((i) => no(DAYS[i]) && no(DAYS[i + 1])) || (no('FR') && no('MO') && no('SA')); };
/** Proč rozvrh svozu neplatí, nebo prázdný text. */
export const pickupError = (rule) => { const r = parse(rule); return r?.freq !== 'WEEKLY' || r.n !== 1 || r.days.includes('SU') ? 'Vyberte dny svozu od pondělí do soboty.' : tooRare(r.days) ? 'Svoz musí jezdit aspoň každý druhý pracovní den.' : ''; };

const nthOf = (d) => Math.ceil(ymd(d)[2] / 7), isLast = (d) => { const [y, m, x] = ymd(d); return x + 7 > lastOf(y, m); };
/** Měsíční možnosti odvozené z data: 29. den / čtvrté úterý / poslední úterý. */
export const monthly = (d, n = 1) => { const wd = DAYS[dow(d)], r = { freq: 'MONTHLY', n }; return [...(nthOf(d) < 5 ? [{ ...r, nth: nthOf(d), wd }] : []), ...(isLast(d) ? [{ ...r, nth: -1, wd }] : []), { ...r, day: ymd(d)[2] }].map(build); };
export const weekly = (d, n = 1) => build({ freq: 'WEEKLY', n, days: [DAYS[dow(d)]] });

/** Po změně prvního termínu se posune i den v pravidle, pokud z původního termínu vycházel. */
export function rebase(rule, from, to) {
  const r = parse(rule); if (!r || !from || !to) return rule;
  if (r.freq === 'WEEKLY' && r.days.length === 1 && r.days[0] === DAYS[dow(from)]) return weekly(to, r.n);
  if (r.freq === 'MONTHLY' && monthly(from, r.n).includes(rule)) { const o = monthly(to, r.n), last = o.find((x) => x.includes('=-1')); return r.day ? o.at(-1) : (r.nth === -1 && last) || o[0]; }
  return rule;
}
const every = (n, one, few, many) => (n === 1 ? one : n < 5 ? `Každé ${n} ${few}` : `Každých ${n} ${many}`);
export function text(rule, first) {
  const r = parse(rule); if (!r) return { tyden: 'Každý týden', ctrnact: 'Jednou za 14 dní', mesic: 'Každý měsíc', ctvrtleti: 'Každé čtvrtletí' }[rule] ?? rule ?? '';
  if (r.freq === 'DAILY') return every(r.n, 'Každý den', 'dny', 'dní');
  if (r.freq === 'WEEKLY') {
    const k = DAYS.map((_, i) => i).filter((i) => r.days.includes(DAYS[i])), work = k.join() === '0,1,2,3,4', run = k.length > 3 && k.at(-1) - k[0] === k.length - 1, names = k.map((i) => ON[i]);
    if (work && r.n === 1) return 'Každý pracovní den';
    return `${every(r.n, 'Každý týden', 'týdny', 'týdnů')} ${work ? 'v pracovní dny' : `${[2, 3].includes(k[0]) ? 've' : 'v'} ${run ? `${names[0]} až ${names.at(-1)}` : names.length > 1 ? names.slice(0, -1).join(', ') + ' a ' + names.at(-1) : names[0]}`}`;
  }
  if (r.freq === 'MONTHLY') { const i = DAYS.indexOf(r.wd); return `${every(r.n, 'Každý měsíc', 'měsíce', 'měsíců')} ${r.day ? `${r.day}. den` : `${ORD[r.nth]['nfm'.indexOf(GENDER[i])]} ${ON[i]}`}`; }
  return every(r.n, 'Každý rok', 'roky', 'let') + (first ? ` ${ymd(first)[2]}. ${ymd(first)[1] + 1}.` : '');
}
