export class HttpError extends Error { constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; } }
export const bad = (m, extra) => { throw new HttpError(400, m, extra); };
export const id = () => crypto.randomUUID().replaceAll('-', '').slice(0, 16);
export const utc = () => new Date().toISOString();
const prague = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague', dateStyle: 'short', timeStyle: 'short' });
export const now = () => prague.format(new Date()).replace(' ', 'T');
export const today = () => now().slice(0, 10);
export const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const validDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;

// Termíny opakované schůzky v zadaném rozmezí. Měsíční opakování drží den v měsíci, v kratším měsíci použije poslední den.
export function occurrences(a, until) {
  const out = [], end = a.last_date && a.last_date < until ? a.last_date : until;
  const [y, m, d] = a.first_date.split('-').map(Number);
  for (let i = 0; i < 400; i++) {
    let day;
    if (a.frequency === 'tyden' || a.frequency === 'ctrnact') day = addDays(a.first_date, i * (a.frequency === 'tyden' ? 7 : 14));
    else {
      const mm = m - 1 + i * (a.frequency === 'mesic' ? 1 : 3), last = new Date(Date.UTC(y, mm + 1, 0)).getUTCDate();
      day = new Date(Date.UTC(y, mm, Math.min(d, last))).toISOString().slice(0, 10);
    }
    if (day > end) break;
    out.push(day);
  }
  return out;
}

// Podíl na přepravě: jen pokud známe obě čísla za stejný rok.
export function share(total, ours) {
  if (total == null || ours == null || total <= 0) return { value: null, conflict: false };
  return ours > total ? { value: null, conflict: true } : { value: ours / total, conflict: false };
}

// Plnění měsíčního cíle k datu: skutečnost proti části cíle, která na uplynulé dny měsíce připadá.
export function perf(month, target, actual, asOf) {
  const days = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
  const due = target == null || actual == null || !asOf ? null : (target * Number(asOf.slice(8, 10))) / days;
  return { month, target, actual, as_of: actual == null ? null : asOf, due, value: due ? actual / due : null };
}
/** Aktuální měsíc firmy. Není-li cíl zadaný, platí naposledy zadaný cíl z dřívějška. */
export function currentPerf(rows, day) {
  const month = day.slice(0, 7), row = rows.find((r) => r.month === month) ?? null;
  const target = row?.target ?? rows.filter((r) => r.month < month && r.target != null).sort((a, b) => b.month.localeCompare(a.month))[0]?.target ?? null;
  return { ...perf(month, target, row?.actual ?? null, row?.actual_date), row };
}
/** Souhrn za více firem. Do plnění vstupují jen firmy, které mají cíl i skutečnost. */
export function sumPerf(list) {
  const add = (rows, k) => rows.reduce((s, p) => s + (p[k] ?? 0), 0), both = list.filter((p) => p.value != null), due = add(both, 'due');
  return { target: add(list, 'target'), actual: add(list, 'actual'), value: due ? add(both, 'actual') / due : null, missing: list.filter((p) => p.target != null && p.actual == null).length };
}

// Porovnání dvou pozorování stejného košíku.
export function compareOffers(before, after) {
  const key = (o) => fold(o.carrier) + '|' + fold(o.method), was = new Map(before.map((o) => [key(o), o])), changes = [];
  const name = (o) => o.carrier + (o.method ? ` (${o.method})` : ''), price = (o) => (o.price == null ? 'bez ceny' : `${o.price} ${o.currency}`);
  for (const o of after) {
    const p = was.get(key(o)); was.delete(key(o));
    if (!p) { changes.push({ kind: 'nova', text: `Nová možnost: ${name(o)}, ${price(o)}` }); continue; }
    if (o.ours && p.position !== o.position) changes.push({ kind: 'poradi', text: `Naše služba ${name(o)}: pořadí ${p.position}. → ${o.position}.` });
    if (p.price !== o.price || p.currency !== o.currency) changes.push({ kind: 'cena', text: `${name(o)}: cena ${price(p)} → ${price(o)}` });
  }
  for (const p of was.values()) changes.push({ kind: 'zmizela', text: `Už se nenabízí: ${name(p)}` });
  return changes;
}
