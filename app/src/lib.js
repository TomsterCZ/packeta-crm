export class HttpError extends Error { constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; } }
/** Vyčerpaný denní limit Workers AI (chyba 4006) se obnoví o půlnoci UTC; zkoušet to znovu za chvíli nemá smysl. */
export const aiLimit = (e) => /\b4006\b|daily free allocation/.test(String(e?.message ?? e)) && new HttpError(503, 'Dnešní limit umělé inteligence je vyčerpaný. Obnoví se v noci.');
export const bad = (m, extra) => { throw new HttpError(400, m, extra); };
export const id = () => crypto.randomUUID().replaceAll('-', '').slice(0, 16);
export const utc = () => new Date().toISOString();
const prague = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague', dateStyle: 'short', timeStyle: 'short' });
export const now = () => prague.format(new Date()).replace(' ', 'T');
export const today = () => now().slice(0, 10);
export const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const validDate = (s) => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;

// Podíl na přepravě: jen pokud známe obě čísla za stejný rok.
export function share(total, ours) {
  if (total == null || ours == null || total <= 0) return { value: null, conflict: false };
  return ours > total ? { value: null, conflict: true } : { value: ours / total, conflict: false };
}

// Porovnání dvou pozorování stejného košíku.
export function compareOffers(before, after) {
  const key = (o) => fold(o.carrier) + '|' + fold(o.method), was = new Map(before.map((o) => [key(o), o])), changes = [];
  const name = (o) => o.carrier + (o.method ? ` (${o.method})` : ''), price = (o) => (o.price == null ? 'bez ceny' : o.price === 0 ? 'zdarma' : `${String(o.price).replace('.', ',')} ${o.currency === 'CZK' ? 'Kč' : o.currency}`);
  for (const o of after) {
    const p = was.get(key(o)); was.delete(key(o));
    if (!p) { changes.push({ kind: 'nova', text: `Nová možnost: ${name(o)}, ${price(o)}` }); continue; }
    if (o.ours && p.position !== o.position) changes.push({ kind: 'poradi', text: `Naše služba ${name(o)}: pořadí ${p.position}. → ${o.position}.` });
    if (p.price !== o.price || p.currency !== o.currency) changes.push({ kind: 'cena', text: `${name(o)}: cena ${price(p)} → ${price(o)}` });
  }
  for (const p of was.values()) changes.push({ kind: 'zmizela', text: `Už se nenabízí: ${name(p)}` });
  return changes;
}
