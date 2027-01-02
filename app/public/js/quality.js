// Kvalita služby: co se sleduje, srovnání s ostatními zákazníky a doporučení. Používá server, karta firmy i příprava na jednání.
import { PICKUP_DAYS, pickupsPerMonth } from './perf.js';
/** [sloupec, název, jednotka, co je lepší (1 = víc), desetinná místa, vysvětlení] */
export const METRICS = [
  ['next_day', 'Doručeno do druhého dne', '%', 1, 1, 'Podíl zásilek doručených nejpozději druhý den po svozu'],
  ['delivery_hours', 'Od svozu k doručení', 'h', -1, 0, 'Obvyklá doba od svozu po doručení na výdejní místo nebo adresu'],
  ['delivery_p90', '9 z 10 zásilek doručeno do', 'h', -1, 0, 'Čím dál je od obvyklé doby, tím je doručení méně vyrovnané'],
  ['wait_hours', 'Čekání na svoz', 'h', -1, 0, 'Od podání zásilky do našeho svozu, včetně víkendu'],
  ['pickup_on_time', 'Svoz v domluveném čase', '%', 1, 1, 'Podíl svozů, při kterých auto přijelo v domluveném čase'],
  ['returned', 'Nevyzvednuté zásilky', '%', -1, 1, 'Podíl zásilek, které si příjemce nevyzvedl a vracejí se'],
  ['damaged', 'Poškozené a ztracené', '‰', -1, 1, 'Z tisíce zásilek'],
  ['claim_days', 'Vyřízení reklamace', 'dne', -1, 1, 'Od nahlášení po uzavření'],
];
export const show = (key, v) => { if (v == null) return '–'; const [, , unit, , digits] = METRICS.find((m) => m[0] === key); return `${v.toLocaleString('cs-CZ', { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${unit}`; };
/** 1 = zákazník je na tom lépe než ostatní, -1 = hůř, 0 = zhruba stejně. Rozdíl musí stát za řeč: aspoň bod u podílů, kde je víc lepší, jinak pět procent. */
export const edge = (key, own, rest) => { const better = METRICS.find((m) => m[0] === key)[3]; return own == null || rest == null || Math.abs(own - rest) < (better > 0 ? 1 : Math.abs(rest) * 0.05) ? 0 : Math.sign(own - rest) * better; };

/** Poslední měsíc firmy proti ostatním zákazníkům. peers: řádky všech zákazníků za stejný měsíc s počtem zásilek; průměr ostatních je vážený zásilkami. */
export function compare(own, peers, id) {
  if (!own.length) return null; const rest = peers.filter((p) => p.company_id !== id), others = {}, rank = {};
  for (const [k, , , better] of METRICS) {
    const known = rest.filter((p) => p[k] != null && p.parcels > 0), n = known.reduce((s, p) => s + p.parcels, 0);
    others[k] = n ? known.reduce((s, p) => s + p[k] * p.parcels, 0) / n : null; rank[k] = own[0][k] == null ? null : 1 + rest.filter((p) => p[k] != null && (p[k] - own[0][k]) * better > 0).length;
  }
  return { month: own[0].month, rows: own, others, rank, count: rest.length + 1 };
}

const WEEK = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
/** Kolik hodin v průměru čeká zásilka na svoz, když se podávají rovnoměrně celý týden. twice = druhý svoz o šest hodin dřív. */
export function waiting(days, twice) {
  const at = WEEK.flatMap((d, i) => (days.includes(d) ? (twice ? [i - 0.25, i] : [i]) : [])); if (!at.length) return null;
  return at.reduce((s, x, i) => s + ((i ? x - at[i - 1] : x + 7 - at.at(-1)) ** 2), 0) / 14 * 24;
}
const DAY = { MO: 'pondělí', TU: 'úterý', WE: 'středu', TH: 'čtvrtek', FR: 'pátek', SA: 'sobotu' };
/** Doporučení podle čísel: co udělat, proč a jaký to má účinek. */
export function advice(q, schedule, ours) {
  if (!q) return []; const o = q.rows[0], r = q.others, worse = (k) => edge(k, o[k], r[k]) < 0, out = [], put = (text, why) => out.push({ text, why });
  const days = [...new Set((schedule ?? '').split('|').flatMap((x) => x.split('BYDAY=')[1]?.split(',') ?? []))], base = waiting(days), each = ours ? ours / (pickupsPerMonth(schedule) || PICKUP_DAYS) : 0;
  const shorter = (next) => `Zásilka čeká na svoz ${show('wait_hours', o.wait_hours)}, po změně asi ${show('wait_hours', (o.wait_hours * next) / base)}.`;
  if (worse('wait_hours') && base) {
    const missing = WEEK.slice(0, 5).filter((d) => !days.includes(d));
    if (missing.length) { const [best] = missing.map((d) => [d, waiting([...days, d])]).sort((a, b) => a[1] - b[1]); put(`Přidat svoz v ${DAY[best[0]]}`, shorter(best[1])); }
    else if (!days.includes('SA')) put('Přidat sobotní svoz', shorter(waiting([...days, 'SA'])));
    if (!missing.length && each >= 1000) put('Jezdit dvakrát denně', shorter(waiting(days, true)));
  }
  if (worse('pickup_on_time')) put('Posunout čas svozu nebo změnit trasu', `V domluveném čase přijelo ${show('pickup_on_time', o.pickup_on_time)} svozů, u ostatních ${show('pickup_on_time', r.pickup_on_time)}.`);
  if (worse('delivery_p90') && o.delivery_p90 / o.delivery_hours > r.delivery_p90 / r.delivery_hours) put('Třídit zásilky podle dep už při balení', `Obvykle doručíme za ${show('delivery_hours', o.delivery_hours)}, ale 9 z 10 zásilek až do ${show('delivery_p90', o.delivery_p90)}.`);
  else if (worse('next_day')) put('Svážet dřív, aby zásilky stihly noční třídění', `Do druhého dne doručíme ${show('next_day', o.next_day)}, u ostatních ${show('next_day', r.next_day)}.`);
  if (worse('returned')) put('Připomenout příjemci vyzvednutí zprávou před koncem uložení', `Nevyzvednutých je ${show('returned', o.returned)}, u ostatních ${show('returned', r.returned)}.`);
  if (worse('damaged')) put('Projít spolu balení zásilek', `Poškozených a ztracených je ${show('damaged', o.damaged)}, u ostatních ${show('damaged', r.damaged)}.`);
  if (worse('claim_days')) put('Určit na reklamace jednu kontaktní osobu na obou stranách', `Reklamace trvá ${show('claim_days', o.claim_days)}, u ostatních ${show('claim_days', r.claim_days)}.`);
  return out;
}
