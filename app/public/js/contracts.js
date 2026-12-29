// Stav smlouvy firmy. Jediné místo výpočtu: používá ho server (seznam) i testy.
export const SOON = 90;
const DAY = 864e5, plus = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
export const daysTo = (day, d) => Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(day + 'T00:00:00Z')) / DAY);
/**
 * docs: smlouvy firmy {id, valid_from, valid_to}. Navazující smlouvy se počítají jako jedno krytí, takže prodloužená smlouva už nehlásí konec.
 * state: plati | konci (do 90 dní) | skoncila | budouci | chybi; end = konec krytí, null u smlouvy na dobu neurčitou.
 */
export function contractState(docs, day) {
  const list = [...docs].sort((a, b) => (a.valid_from < b.valid_from ? -1 : 1)), now = list.filter((d) => d.valid_from <= day && (!d.valid_to || d.valid_to >= day)), next = list.filter((d) => d.valid_from > day);
  if (!list.length) return { state: 'chybi', current: null, end: null, days: null };
  if (!now.length) {
    if (next.length) return { state: 'budouci', current: next[0].id, end: next[0].valid_from, days: daysTo(day, next[0].valid_from) };
    const last = list.reduce((a, b) => (b.valid_to > a.valid_to ? b : a)); return { state: 'skoncila', current: last.id, end: last.valid_to, days: daysTo(day, last.valid_to) };
  }
  let last = now.reduce((a, b) => (!a.valid_to || (b.valid_to && b.valid_to <= a.valid_to) ? a : b)), end = last.valid_to; const current = last.id;
  for (const d of next) if (end && d.valid_from <= plus(end, 1) && (!d.valid_to || d.valid_to > end)) end = d.valid_to;
  const days = end ? daysTo(day, end) : null; return { state: days != null && days <= SOON ? 'konci' : 'plati', current, end: end ?? null, days };
}
